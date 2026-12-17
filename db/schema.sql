-- Nervy Books - esquema PostgreSQL
-- Jerarquía NO se guarda en DB: se deriva del filesystem (BOOKS_ROOT).
-- La DB guarda metadatos por ruta, usuarios, sesiones, actividad y visibilidad.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
-- Búsqueda difusa (tolera letras cambiadas/faltantes) y acentos.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS ltree;

-- ---------------------------------------------------------------- usuarios
CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username      text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  display_name  text,
  role          text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member', 'guest')),
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'member', 'guest'));

-- nai-usr is the central identity database. This local row is a shadow used by
-- sessions and activity_log foreign keys; nai_user_id points to
-- identity.user_account.id in nai-usr.
ALTER TABLE users ADD COLUMN IF NOT EXISTS nai_user_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS users_nai_user_idx
  ON users (nai_user_id) WHERE nai_user_id IS NOT NULL;
COMMENT ON COLUMN users.nai_user_id IS 'identity.user_account.id in nai-usr';

-- ---------------------------------------------------------------- sesiones
CREATE TABLE IF NOT EXISTS sessions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ip         text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS sessions_token_idx ON sessions (token_hash) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS sessions_user_idx  ON sessions (user_id);

-- ---------------------------------------------------------------- carpetas
-- path relativo a BOOKS_ROOT, siempre con '/' y sin barra inicial. Ej: "neuro/terapia"
CREATE TABLE IF NOT EXISTS folders (
  id              uuid NOT NULL DEFAULT gen_random_uuid(),
  path            text PRIMARY KEY,
  name            text NOT NULL,
  description     text,
  cover_path      text,
  cover_mtime     bigint,
  dominant_color  text,
  text_color      text,
  is_active       boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- Bases ya existentes: agrega id uuid si falta.
ALTER TABLE folders ADD COLUMN IF NOT EXISTS id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE folders ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;
-- is_active = user visibility. is_present = the path exists on disk right now.
ALTER TABLE folders ADD COLUMN IF NOT EXISTS is_present boolean NOT NULL DEFAULT true;
CREATE UNIQUE INDEX IF NOT EXISTS folders_id_idx ON folders (id);
CREATE INDEX IF NOT EXISTS folders_metadata_idx ON folders USING gin (metadata);

-- ---------------------------------------------------------------- libros
CREATE TABLE IF NOT EXISTS books (
  id              uuid NOT NULL DEFAULT gen_random_uuid(),
  path            text PRIMARY KEY,
  folder_path     text NOT NULL DEFAULT '',
  title           text NOT NULL,
  description     text,
  cover_path      text,
  cover_mtime     bigint,
  dominant_color  text,
  text_color      text,
  format          text,
  size_bytes      bigint,
  -- metadatos enriquecidos y dinámicos (clave -> valor)
  metadata        jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active       boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE books ADD COLUMN IF NOT EXISTS id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE books ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;
-- is_active = user visibility. is_present = the path exists on disk right now.
ALTER TABLE books ADD COLUMN IF NOT EXISTS is_present boolean NOT NULL DEFAULT true;
CREATE UNIQUE INDEX IF NOT EXISTS books_id_idx ON books (id);
CREATE INDEX IF NOT EXISTS books_folder_idx ON books (folder_path);
CREATE INDEX IF NOT EXISTS books_metadata_idx ON books USING gin (metadata);
CREATE INDEX IF NOT EXISTS books_title_trgm_idx ON books USING gin (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS books_metadata_trgm_idx ON books USING gin ((metadata::text) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS books_active_idx ON books (is_active) WHERE is_active;

-- ---------------------------------------------------------------- comentarios (hilos)
-- Analizado: Postgres alcanza de sobra (ya es la DB principal, tiene FKs a books/users,
-- ACID y consultas recursivas). MongoDB solo sumaria otro servicio a mantener.
CREATE TABLE IF NOT EXISTS book_comments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id    uuid NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_id  uuid REFERENCES book_comments(id) ON DELETE CASCADE,
  -- materialized path (patrón ltree): permite ordenar el hilo completo y
  -- cargar subárboles con path <@ 'raiz' usando índice GiST.
  path       ltree,
  depth      integer NOT NULL DEFAULT 0,
  body       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE book_comments ADD COLUMN IF NOT EXISTS path ltree;
ALTER TABLE book_comments ADD COLUMN IF NOT EXISTS depth integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS book_comments_book_idx ON book_comments (book_id, created_at);
CREATE INDEX IF NOT EXISTS book_comments_parent_idx ON book_comments (parent_id);
CREATE INDEX IF NOT EXISTS book_comments_path_idx ON book_comments USING gist (path);
CREATE INDEX IF NOT EXISTS book_comments_book_path_idx ON book_comments (book_id, path);

-- ---------------------------------------------------------------- grafo de conocimiento
CREATE TABLE IF NOT EXISTS knowledge_nodes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind       text NOT NULL,
  label      text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, label)
);
CREATE TABLE IF NOT EXISTS knowledge_edges (
  source_id uuid NOT NULL REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
  relation  text NOT NULL,
  target_id uuid NOT NULL REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
  weight    real NOT NULL DEFAULT 1,
  PRIMARY KEY (source_id, relation, target_id)
);
CREATE INDEX IF NOT EXISTS knowledge_edges_target_idx ON knowledge_edges (target_id);

-- ---------------------------------------------------------------- ratings por usuario
CREATE TABLE IF NOT EXISTS book_ratings (
  book_id    uuid NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating     smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (book_id, user_id)
);
CREATE INDEX IF NOT EXISTS book_ratings_book_idx ON book_ratings (book_id);

-- ---------------------------------------------------------------- catálogo de metadatos
-- Define qué claves existen, cómo se llaman y cómo se muestran. Agregar un
-- campo nuevo es solo un INSERT aquí (o desde la API), sin migrar el esquema.
CREATE TABLE IF NOT EXISTS metadata_fields (
  key         text PRIMARY KEY,
  label       text NOT NULL,
  value_type  text NOT NULL DEFAULT 'text' CHECK (value_type IN ('text', 'number', 'date', 'list', 'url', 'boolean')),
  -- facet: input con búsqueda | range: min/max | hidden: no se muestra
  filter_mode text NOT NULL DEFAULT 'facet' CHECK (filter_mode IN ('facet', 'range', 'hidden')),
  sort_order  integer NOT NULL DEFAULT 100,
  created_at  timestamptz NOT NULL DEFAULT now()
);

INSERT INTO metadata_fields (key, label, value_type, sort_order) VALUES
  ('author',       'Author',      'text',   10),
  ('coauthors',    'Co-authors',  'list',   11),
  ('series',       'Series',      'text',   20),
  ('series_index', 'Volume',      'number', 21),
  ('published_at', 'Published',   'date',   22),
  ('edition',      'Edition',     'text',   23),
  ('publisher',    'Publisher',   'text',   24),
  ('language',     'Language',    'text',   25),
  ('book_type',    'Type',        'text',   30),
  ('area',         'Area',        'text',   31),
  ('doi',          'DOI',         'text',   32),
  ('isbn',         'ISBN',        'text',   33),
  ('keywords',     'Keywords',    'list',   34),
  ('tags',         'Tags',        'list',   35),
  ('pages',        'Pages',       'number', 36),
  ('translator',   'Translator',  'text',   40),
  ('illustrator',  'Illustrator', 'text',   41),
  ('editor',       'Editor',      'text',   42),
  ('collection',   'Collection',  'text',   43),
  ('source',       'Source',      'url',    50),
  ('license',      'License',     'text',   51),
  ('copyright',    'Copyright',   'text',   52),
  ('mime',         'MIME type',   'text',   60),
  ('file_hash',    'File hash',   'text',   61),
  ('added_at',     'Added',       'date',   62),
  ('orcid',        'ORCID',       'text',   63),
  ('references',   'References',  'list',   64),
  ('citations',    'Citations',   'number', 65),
  ('bibtex',       'BibTeX',      'text',   66)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE metadata_fields ADD COLUMN IF NOT EXISTS filter_mode text NOT NULL DEFAULT 'facet';
ALTER TABLE metadata_fields DROP CONSTRAINT IF EXISTS metadata_fields_filter_mode_check;
ALTER TABLE metadata_fields ADD CONSTRAINT metadata_fields_filter_mode_check
  CHECK (filter_mode IN ('facet', 'range', 'text', 'hidden'));
UPDATE metadata_fields SET filter_mode = 'range' WHERE key = 'published_at';
UPDATE metadata_fields SET filter_mode = 'text' WHERE key IN ('doi', 'isbn', 'orcid');
UPDATE metadata_fields SET filter_mode = 'hidden' WHERE key IN ('series_index', 'pages', 'mime', 'file_hash', 'added_at', 'copyright', 'license');

-- ---------------------------------------------------------------- actividad
CREATE TABLE IF NOT EXISTS activity_log (
  id          bigserial PRIMARY KEY,
  user_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  username    text,
  action      text NOT NULL,
  target_path text,
  detail      jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip          text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS activity_created_idx ON activity_log (created_at DESC);
CREATE INDEX IF NOT EXISTS activity_action_idx  ON activity_log (action);

-- ---------------------------------------------------------------- login rate limit
CREATE TABLE IF NOT EXISTS login_attempts (
  key           text PRIMARY KEY,
  attempts      integer NOT NULL DEFAULT 0,
  first_at      timestamptz NOT NULL DEFAULT now(),
  blocked_until timestamptz
);

-- ---------------------------------------------------------------- ajustes
CREATE TABLE IF NOT EXISTS settings (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO settings (key, value)
VALUES ('library', '{"name":"Nervy Books","tagline":"Your local library"}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- ================================================================ triggers
CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS users_touch ON users;
CREATE TRIGGER users_touch BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

DROP TRIGGER IF EXISTS folders_touch ON folders;
CREATE TRIGGER folders_touch BEFORE UPDATE ON folders
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

DROP TRIGGER IF EXISTS books_touch ON books;
CREATE TRIGGER books_touch BEFORE UPDATE ON books
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- Rellena path/depth del hilo (recursivo) y los mantiene en cada INSERT.
CREATE OR REPLACE FUNCTION book_comment_set_path() RETURNS trigger AS $$
DECLARE parent_path ltree;
BEGIN
  IF NEW.parent_id IS NULL THEN
    NEW.path := replace(NEW.id::text, '-', '_')::ltree;
  ELSE
    SELECT path INTO parent_path FROM book_comments WHERE id = NEW.parent_id;
    IF parent_path IS NULL THEN
      RAISE EXCEPTION 'parent comment without path';
    END IF;
    NEW.path := parent_path || replace(NEW.id::text, '-', '_')::ltree;
  END IF;
  NEW.depth := nlevel(NEW.path) - 1;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

WITH RECURSIVE t AS (
  SELECT id, replace(id::text, '-', '_')::ltree AS path
  FROM book_comments WHERE parent_id IS NULL AND path IS NULL
  UNION ALL
  SELECT c.id, t.path || replace(c.id::text, '-', '_')::ltree
  FROM book_comments c JOIN t ON c.parent_id = t.id
  WHERE c.path IS NULL
)
UPDATE book_comments c SET path = t.path, depth = nlevel(t.path) - 1
FROM t WHERE c.id = t.id;

DROP TRIGGER IF EXISTS book_comments_path ON book_comments;
CREATE TRIGGER book_comments_path BEFORE INSERT ON book_comments
  FOR EACH ROW EXECUTE FUNCTION book_comment_set_path();

DROP TRIGGER IF EXISTS book_comments_touch ON book_comments;
CREATE TRIGGER book_comments_touch BEFORE UPDATE ON book_comments
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

DROP TRIGGER IF EXISTS book_ratings_touch ON book_ratings;
CREATE TRIGGER book_ratings_touch BEFORE UPDATE ON book_ratings
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

DROP TRIGGER IF EXISTS settings_touch ON settings;
CREATE TRIGGER settings_touch BEFORE UPDATE ON settings
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- Registra cada cambio de visibilidad (is_active) en el log.
CREATE OR REPLACE FUNCTION log_visibility_change() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.is_active IS DISTINCT FROM NEW.is_active THEN
    INSERT INTO activity_log (action, target_path, detail)
    VALUES (
      CASE WHEN NEW.is_active THEN 'restore' ELSE 'hide' END,
      NEW.path,
      jsonb_build_object('table', TG_TABLE_NAME, 'is_active', NEW.is_active)
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS folders_visibility ON folders;
CREATE TRIGGER folders_visibility AFTER UPDATE OF is_active ON folders
  FOR EACH ROW EXECUTE FUNCTION log_visibility_change();

DROP TRIGGER IF EXISTS books_visibility ON books;
CREATE TRIGGER books_visibility AFTER UPDATE OF is_active ON books
  FOR EACH ROW EXECUTE FUNCTION log_visibility_change();

-- Las vistas son la única puerta de lectura del front: ocultan lo inactivo
-- (visibility) y lo que ya no existe en disco (presence).
CREATE OR REPLACE VIEW visible_folders AS
  SELECT * FROM folders WHERE is_active AND is_present;

CREATE OR REPLACE VIEW visible_books AS
  SELECT * FROM books WHERE is_active AND is_present;
