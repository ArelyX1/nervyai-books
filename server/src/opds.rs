use crate::auth::{basic_auth_user, current_user};
use crate::error::ApiError;
use crate::state::{AppState, AuthUser};
use axum::extract::{Path, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use chrono::Utc;
use percent_encoding::{utf8_percent_encode, AsciiSet, NON_ALPHANUMERIC};
use serde_json::Value;
use std::path::{Path as FsPath, PathBuf};
use uuid::Uuid;

const PATH_ENC: &AsciiSet = &NON_ALPHANUMERIC
    .remove(b'/')
    .remove(b'-')
    .remove(b'_')
    .remove(b'.')
    .remove(b'~');

const NAV_TYPE: &str = "application/atom+xml;profile=opds-catalog;kind=navigation";
const ACQ_TYPE: &str = "application/atom+xml;profile=opds-catalog;kind=acquisition";

const BOOK_EXTS: &[&str] = &[
    "pdf", "epub", "cbz", "cbr", "mobi", "azw3", "azw", "fb2", "djvu", "txt", "md",
];

// ---------------------------------------------------------------- auth

async fn authenticate(state: &AppState, headers: &HeaderMap) -> Option<AuthUser> {
    if let Some(user) = current_user(&state.pool, &state.cfg, headers).await {
        return Some(user);
    }
    basic_auth_user(&state.pool, &state.nai_pool, headers).await
}

fn unauthorized() -> Response {
    let mut res = (StatusCode::UNAUTHORIZED, "Authentication required").into_response();
    res.headers_mut().insert(
        header::WWW_AUTHENTICATE,
        HeaderValue::from_static("Basic realm=\"Nervy Books\""),
    );
    res
}

// ---------------------------------------------------------------- helpers

fn esc(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

fn encode_path(path: &str) -> String {
    path.split('/')
        .map(|seg| utf8_percent_encode(seg, PATH_ENC).to_string())
        .collect::<Vec<_>>()
        .join("/")
}

fn sanitize_rel(raw: &str) -> String {
    raw.split('/')
        .filter(|s| !s.is_empty() && *s != ".")
        .filter(|s| *s != "..")
        .collect::<Vec<_>>()
        .join("/")
}

fn parent_rel(rel: &str) -> String {
    rel.rsplit_once('/').map(|(p, _)| p.to_string()).unwrap_or_default()
}

fn book_mime(ext: &str) -> &'static str {
    match ext {
        "pdf" => "application/pdf",
        "epub" => "application/epub+zip",
        "cbz" => "application/vnd.comicbook+zip",
        "cbr" => "application/vnd.comicbook-rar",
        "mobi" => "application/x-mobipocket-ebook",
        "azw3" | "azw" => "application/vnd.amazon.ebook",
        "fb2" => "application/x-fictionbook+xml",
        "djvu" => "image/vnd.djvu",
        "txt" => "text/plain",
        "md" => "text/markdown",
        _ => "application/octet-stream",
    }
}

fn meta_str(metadata: &Value, key: &str) -> Option<String> {
    match metadata.get(key)? {
        Value::String(s) if !s.is_empty() => Some(s.clone()),
        Value::Array(items) => {
            let joined = items
                .iter()
                .filter_map(|v| v.as_str())
                .collect::<Vec<_>>()
                .join(", ");
            (!joined.is_empty()).then_some(joined)
        }
        Value::Number(n) => Some(n.to_string()),
        _ => None,
    }
}

struct Scanned {
    folders: Vec<(String, String)>,           // rel, name
    books: Vec<(String, String, String, i64)>, // rel, title, format, size
}

fn scan(root: PathBuf, rel: String) -> anyhow::Result<Scanned> {
    let dir = if rel.is_empty() {
        root.clone()
    } else {
        root.join(&rel)
    };
    let dir = dir.canonicalize()?;
    if !dir.starts_with(&root) || !dir.is_dir() {
        anyhow::bail!("folder not found");
    }

    let mut folders = Vec::new();
    let mut books = Vec::new();
    for entry in std::fs::read_dir(&dir)? {
        let entry = entry?;
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }
        let path = entry.path();
        let Ok(meta) = std::fs::metadata(&path) else {
            continue;
        };
        let child = if rel.is_empty() {
            name.clone()
        } else {
            format!("{rel}/{name}")
        };
        if meta.is_dir() {
            folders.push((child, name));
        } else if meta.is_file() {
            let ext = FsPath::new(&name)
                .extension()
                .map(|e| e.to_string_lossy().to_lowercase())
                .unwrap_or_default();
            if BOOK_EXTS.contains(&ext.as_str()) {
                let title = FsPath::new(&name)
                    .file_stem()
                    .map(|s| s.to_string_lossy().to_string())
                    .unwrap_or_else(|| name.clone());
                books.push((child, title, ext, meta.len() as i64));
            }
        }
    }
    folders.sort_by(|a, b| a.1.to_lowercase().cmp(&b.1.to_lowercase()));
    books.sort_by(|a, b| a.1.to_lowercase().cmp(&b.1.to_lowercase()));
    Ok(Scanned { folders, books })
}

// ---------------------------------------------------------------- render

async fn render_feed(state: &AppState, rel: &str) -> Result<String, ApiError> {
    let root = state.cfg.books_root.clone();
    let rel_for_scan = rel.to_string();
    let scanned = tokio::task::spawn_blocking(move || scan(root, rel_for_scan))
        .await?
        .map_err(ApiError::Internal)?;

    // Registra lo que aún no exista en la DB sin tocar visibilidad ni metadatos.
    if !scanned.folders.is_empty() {
        sqlx::query(
            "INSERT INTO folders (path, name)
             SELECT * FROM UNNEST($1::text[], $2::text[])
             ON CONFLICT (path) DO NOTHING",
        )
        .bind(scanned.folders.iter().map(|f| f.0.clone()).collect::<Vec<_>>())
        .bind(scanned.folders.iter().map(|f| f.1.clone()).collect::<Vec<_>>())
        .execute(&state.pool)
        .await?;
    }
    if !scanned.books.is_empty() {
        sqlx::query(
            "INSERT INTO books (path, folder_path, title, format, size_bytes)
             SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[], $4::text[], $5::bigint[])
             ON CONFLICT (path) DO NOTHING",
        )
        .bind(scanned.books.iter().map(|b| b.0.clone()).collect::<Vec<_>>())
        .bind(scanned.books.iter().map(|b| parent_rel(&b.0)).collect::<Vec<_>>())
        .bind(scanned.books.iter().map(|b| b.1.clone()).collect::<Vec<_>>())
        .bind(scanned.books.iter().map(|b| b.2.clone()).collect::<Vec<_>>())
        .bind(scanned.books.iter().map(|b| b.3).collect::<Vec<_>>())
        .execute(&state.pool)
        .await?;
    }

    let folder_paths: Vec<String> = scanned.folders.iter().map(|f| f.0.clone()).collect();
    let book_paths: Vec<String> = scanned.books.iter().map(|b| b.0.clone()).collect();

    let folder_rows = if folder_paths.is_empty() {
        Vec::new()
    } else {
        sqlx::query_as::<_, (String, Uuid, String, Option<String>, Option<String>)>(
            "SELECT path, id, name, description, cover_path FROM folders
             WHERE path = ANY($1::text[]) AND is_active",
        )
        .bind(&folder_paths)
        .fetch_all(&state.pool)
        .await?
    };
    let book_rows = if book_paths.is_empty() {
        Vec::new()
    } else {
        sqlx::query_as::<_, (String, Uuid, String, Option<String>, Option<String>, Value)>(
            "SELECT path, id, title, description, cover_path, metadata FROM books
             WHERE path = ANY($1::text[]) AND is_active",
        )
        .bind(&book_paths)
        .fetch_all(&state.pool)
        .await?
    };

    let now = Utc::now().to_rfc3339();
    let is_root = rel.is_empty();
    let self_href = if is_root {
        "/opds".to_string()
    } else {
        format!("/opds/folder/{}", encode_path(rel))
    };
    let feed_title = if is_root {
        "Nervy Books".to_string()
    } else {
        rel.rsplit('/').next().unwrap_or(rel).to_string()
    };
    let feed_id = if is_root {
        "urn:nervy:books".to_string()
    } else {
        format!("urn:nervy:books:{}", rel)
    };
    let kind = if scanned.books.is_empty() && scanned.folders.is_empty() {
        NAV_TYPE
    } else if scanned.folders.is_empty() {
        ACQ_TYPE
    } else {
        NAV_TYPE
    };

    let mut xml = String::with_capacity(4096);
    xml.push_str("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n");
    xml.push_str(
        "<feed xmlns=\"http://www.w3.org/2005/Atom\" xmlns:dc=\"http://purl.org/dc/terms/\" xmlns:opds=\"http://opds-spec.org/2010/catalog\">\n",
    );
    xml.push_str(&format!("  <id>{}</id>\n", esc(&feed_id)));
    xml.push_str(&format!("  <title>{}</title>\n", esc(&feed_title)));
    xml.push_str(&format!("  <updated>{now}</updated>\n"));
    xml.push_str("  <author><name>Nervy Books</name><uri>https://books.nervyai.xyz</uri></author>\n");
    xml.push_str(&format!(
        "  <link rel=\"self\" href=\"{}\" type=\"{}\"/>\n",
        esc(&self_href),
        kind
    ));
    xml.push_str(&format!(
        "  <link rel=\"start\" href=\"/opds\" type=\"{NAV_TYPE}\"/>\n"
    ));
    if !is_root {
        let up = parent_rel(rel);
        let up_href = if up.is_empty() {
            "/opds".to_string()
        } else {
            format!("/opds/folder/{}", encode_path(&up))
        };
        xml.push_str(&format!(
            "  <link rel=\"up\" href=\"{}\" type=\"{NAV_TYPE}\"/>\n",
            esc(&up_href)
        ));
    }

    for (path, id, name, description, cover) in &folder_rows {
        let href = format!("/opds/folder/{}", encode_path(path));
        xml.push_str("  <entry>\n");
        xml.push_str(&format!("    <title>{}</title>\n", esc(name)));
        xml.push_str(&format!("    <id>urn:uuid:{id}</id>\n"));
        xml.push_str(&format!("    <updated>{now}</updated>\n"));
        if let Some(desc) = description {
            xml.push_str(&format!(
                "    <content type=\"text\">{}</content>\n",
                esc(desc)
            ));
        }
        xml.push_str(&format!(
            "    <link rel=\"subsection\" href=\"{}\" type=\"{NAV_TYPE}\"/>\n",
            esc(&href)
        ));
        if let Some(cover) = cover {
            let mime = mime_guess::from_path(cover)
                .first_or_octet_stream()
                .to_string();
            xml.push_str(&format!(
                "    <link rel=\"http://opds-spec.org/image\" href=\"/api/media/{}\" type=\"{}\"/>\n",
                encode_path(cover),
                mime
            ));
        }
        xml.push_str("  </entry>\n");
    }

    for (path, id, title, description, cover, metadata) in &book_rows {
        xml.push_str("  <entry>\n");
        xml.push_str(&format!("    <title>{}</title>\n", esc(title)));
        xml.push_str(&format!("    <id>urn:uuid:{id}</id>\n"));
        xml.push_str(&format!("    <updated>{now}</updated>\n"));
        if let Some(author) = meta_str(metadata, "author") {
            xml.push_str(&format!(
                "    <author><name>{}</name></author>\n",
                esc(&author)
            ));
        }
        if let Some(summary) = description.clone().or_else(|| meta_str(metadata, "description")) {
            xml.push_str(&format!("    <summary>{}</summary>\n", esc(&summary)));
        }
        if let Some(isbn) = meta_str(metadata, "isbn") {
            xml.push_str(&format!(
                "    <dc:identifier>urn:isbn:{}</dc:identifier>\n",
                esc(&isbn)
            ));
        }
        if let Some(lang) = meta_str(metadata, "language") {
            xml.push_str(&format!("    <dc:language>{}</dc:language>\n", esc(&lang)));
        }
        if let Some(published) = meta_str(metadata, "published_at") {
            xml.push_str(&format!("    <dc:issued>{}</dc:issued>\n", esc(&published)));
        }
        if let Some(publisher) = meta_str(metadata, "publisher") {
            xml.push_str(&format!(
                "    <dc:publisher>{}</dc:publisher>\n",
                esc(&publisher)
            ));
        }
        if let Some(area) = meta_str(metadata, "area") {
            xml.push_str(&format!(
                "    <category term=\"{}\" label=\"{}\"/>\n",
                esc(&area),
                esc(&area)
            ));
        }
        if let Some(keywords) = meta_str(metadata, "keywords") {
            for keyword in keywords.split(',').map(|k| k.trim()).filter(|k| !k.is_empty()) {
                xml.push_str(&format!("    <category term=\"{}\"/>\n", esc(keyword)));
            }
        }
        if let Some(cover) = cover {
            let mime = mime_guess::from_path(cover)
                .first_or_octet_stream()
                .to_string();
            xml.push_str(&format!(
                "    <link rel=\"http://opds-spec.org/image\" href=\"/api/media/{}\" type=\"{}\"/>\n",
                encode_path(cover),
                mime
            ));
        }
        let ext = FsPath::new(path)
            .extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        xml.push_str(&format!(
            "    <link rel=\"http://opds-spec.org/acquisition\" href=\"/api/media/{}\" type=\"{}\"/>\n",
            encode_path(path),
            book_mime(&ext)
        ));
        xml.push_str("  </entry>\n");
    }

    xml.push_str("</feed>\n");
    Ok(xml)
}

fn xml_response(xml: String) -> Response {
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "application/atom+xml; charset=utf-8")],
        xml,
    )
        .into_response()
}

// ---------------------------------------------------------------- handlers

pub async fn opds_root(State(state): State<AppState>, headers: HeaderMap) -> Response {
    if authenticate(&state, &headers).await.is_none() {
        return unauthorized();
    }
    match render_feed(&state, "").await {
        Ok(xml) => xml_response(xml),
        Err(err) => err.into_response(),
    }
}

pub async fn opds_folder(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(rel): Path<String>,
) -> Response {
    if authenticate(&state, &headers).await.is_none() {
        return unauthorized();
    }
    let rel = sanitize_rel(&rel);
    match render_feed(&state, &rel).await {
        Ok(xml) => xml_response(xml),
        Err(err) => err.into_response(),
    }
}
