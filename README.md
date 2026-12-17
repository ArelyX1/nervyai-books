# Nervy Books

Librería de libros auto-hospedada, local. Reemplaza el Kavita mal desplegado del servidor.

- **Backend:** Rust (axum + sqlx) sobre PostgreSQL
- **Frontend:** Vite + React + Motion
- **Jerarquía:** viene del filesystem (`books/`), como Kavita. No se guarda en la DB.
- **Metadatos:** descripciones, portadas, colores, visibilidad (`is_active`), usuarios y actividad sí viven en la DB.

## Estructura

```
books/                  # raíz de la librería (BOOKS_ROOT)
  neuro/                # nivel 1 -> galería horizontal
    frontp.jpg          # portada de la carpeta
    terapia/            # siguiente nivel -> vista estilo App Store
      terapia-1.pdf
       terapia-1.jpg     # portada del libro (opcional)
db/schema.sql           # esquema PostgreSQL (tablas, vistas, triggers)
server/                 # API Rust
web/                    # frontend Vite/React
app/                    # app vieja (no se toca)
```

Convención de portadas:

- Carpeta: `frontp.jpg|png|webp|gif` (también vale `cover.*`, `folder.*`, `poster.*`).
- Libro: `<nombre-del-libro>.<ext>` junto al libro (también `<nombre>-cover.*`).
- Sin portada, la tarjeta se pinta de blanco puro.

## Puesta en marcha

### 1. Base de datos

```bash
createdb nervy_books
psql -d nervy_books -f db/schema.sql
```

Si tu psql usa socket local, basta con eso. Si necesitas password:

```bash
export DATABASE_URL=postgres://user:pass@localhost:5432/nervy_books
```

### 2. Backend

```bash
cd server
cp .env.example .env    # ajusta DATABASE_URL si hace falta
cargo run
```

Arranca en `http://127.0.0.1:8787`. La primera vez crea el admin (`admin` / `admin1234` por defecto, cámbialo con `ADMIN_PASSWORD`).

### 3. Frontend

```bash
cd web
npm install
npm run dev      # http://127.0.0.1:5173 (proxy /api al backend)
# o para producción:
npm run build    # genera web/dist, que el backend sirve en el mismo puerto
```

Con `npm run build`, el backend sirve todo en `http://127.0.0.1:8787`.

## Uso

1. Login con un usuario de la librería.
2. Bienvenida con scramble text.
3. Galería horizontal de colecciones (nivel 1). Cada tarjeta toma el color
   dominante de su portada para decidir letra blanca o negra.
4. Al elegir una colección, la portada se expande a pantalla completa, la letra
   hace scramble y se difumina para dar paso a la vista estilo App Store:
   subcarpetas con parallax y libros con layout animation.
5. El botón de puntos (abajo a la derecha, siempre visible) abre la configuración:
   cambiar nombre/descripción, subir portada, ocultar/mostrar, gestionar usuarios
   y reescanear la librería.

## API

| Método | Ruta | Descripción |
| ------ | ---- | ----------- |
| POST | `/api/login` | Login contra `nai-usr` (`app=mbooks` exige Papu/admin; `books` acepta cualquier rol) |
| POST | `/api/logout` | Cerrar sesión |
| GET | `/api/me` | Usuario actual |
| GET | `/api/library?path=&include_hidden=` | Listado de una carpeta (sincroniza DB desde disco) |
| GET | `/api/media/*path` | Sirve portadas/libros (requiere sesión) |
| POST | `/api/covers` | Subir portada (multipart: `kind`, `path`, `file`) |
| PATCH | `/api/rename` | Renombrar carpeta/libro y descripción |
| PATCH | `/api/visibility` | Ocultar/mostrar (`is_active`) |
| POST | `/api/rescan` | Re-escanear la raíz (admin) |
| GET | `/api/activity` | Últimas entradas del log |
| GET | `/api/users` | Lista de solo lectura de usuarios de `nai-usr` relacionados con `mbooks` (admin) |

## Notas de implementación

- Las vistas `visible_folders` / `visible_books` filtran `is_active`; el front
  nunca ve elementos ocultos salvo en configuración (`include_hidden=true`).
- Un trigger registra cada cambio de visibilidad en `activity_log`.
- `is_active` es la visibilidad elegida por el usuario; `is_present` indica si la
  ruta existe en disco. El rescan solo actualiza `is_present`, así no pisa lo que
  el usuario ocultó o restauró.
- Los colores dominantes se calculan en Rust al vuelo y se cachean en la DB
  (histograma 16×16×16 + luminancia para elegir letra blanca/negra).
- Las contraseñas usan Argon2. Las sesiones son tokens aleatorios guardados
  hasheados (SHA-256) en la DB y enviados en cookie HttpOnly.

## Identidad central: nai-usr

La autenticación de usuarios ahora se resuelve contra la base central
`nai-usr` (`identity.user_account`), no contra la tabla local `users`.

- `NAI_USR_DATABASE_URL` apunta a `nai-usr`.
- `mbooks` exige rol Papu o administrador/manager del app `mbooks`
  (`rank <= 20`). `books` acepta cualquier usuario activo.
- El botón de invitado sigue usando el usuario local `guest` de solo lectura.
- La tabla local `users` se conserva únicamente como sombra para
  `sessions` y `activity_log`. Se agregó `users.nai_user_id` (uuid, único)
  apuntando a `identity.user_account.id`. El cambio está documentado en
  `db/schema.sql`.
- `/api/users` es ahora de solo lectura y lista los usuarios de `nai-usr`
  relacionados con el app `mbooks`. Los endpoints de crear/editar/eliminar
  usuario se eliminaron del backend.
- El frontend no se modificó.

## Despliegue

Archivos en `deploy/`:

- `deploy/Dockerfile`: build multi-stage (web Vite + backend Rust) y runtime Debian mínimo.
- `deploy/docker-compose.yml`: PostgreSQL + app, expuesto en el puerto **32012**.
- `deploy/k8s/`: manifiestos (namespace, secret, Postgres, PVC de libros, app y Ingress para `books.nervyai.xyz`, Service en **32012**). Render con `kubectl kustomize deploy/k8s`.

```bash
# Docker
cp deploy/.env.example deploy/.env
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d --build

# Kubernetes
kubectl apply -k deploy/k8s
```

La librería se monta como volumen (`/books`); las portadas y metadatos viven ahí y en PostgreSQL.

## OPDS (KyBook y otros lectores)

El catálogo XML está en `/opds` (Atom/OPDS 1.2) y el `index.html` lo anuncia con
`<link rel="alternate" type="application/atom+xml;profile=opds-catalog">`.

- En KyBook: agregar catálogo OPDS → URL `https://books.nervyai.xyz/opds` (o `https://books.nervyai.xyz` si el lector lee el link del HTML), con usuario y contraseña de la librería.
- La autenticación es HTTP Basic contra la misma tabla `users` (también válida para las descargas `/api/media/...`).
