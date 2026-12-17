use crate::auth::client_ip;
use crate::state::AuthUser;
use crate::error::ApiError;
use crate::state::AppState;
use axum::body::Body;
use axum::extract::{Multipart, Path, Query, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use chrono::{DateTime, Utc};
use image::{imageops::FilterType, GenericImageView};
use percent_encoding::{utf8_percent_encode, AsciiSet, NON_ALPHANUMERIC};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path as FsPath, PathBuf};
use tokio_util::io::ReaderStream;
use uuid::Uuid;

const BOOK_EXTS: &[&str] = &[
    "pdf", "epub", "cbz", "cbr", "mobi", "azw3", "azw", "fb2", "djvu", "txt", "md",
];
const IMG_EXTS: &[&str] = &["jpg", "jpeg", "png", "webp", "gif"];
const FOLDER_COVER_BASES: &[&str] = &["frontp", "cover", "folder", "poster"];

const PATH_ENC: &AsciiSet = &NON_ALPHANUMERIC
    .remove(b'/')
    .remove(b'-')
    .remove(b'_')
    .remove(b'.')
    .remove(b'~');

// ---------------------------------------------------------------- file system

#[derive(Debug, Clone)]
struct ScanEntry {
    rel: String,
    name: String,
    is_dir: bool,
    size: i64,
    cover_rel: Option<String>,
    cover_mtime: Option<i64>,
    format: Option<String>,
}

fn sanitize_rel(raw: &str) -> Result<String, ApiError> {
    let mut parts: Vec<&str> = Vec::new();
    for seg in raw.split('/') {
        match seg {
            "" | "." => continue,
            ".." => return Err(ApiError::bad("invalid_path")),
            s if s.contains('\\') || s.contains('\0') => return Err(ApiError::bad("invalid_path")),
            s => parts.push(s),
        }
    }
    Ok(parts.join("/"))
}

fn safe_component(name: &str) -> Result<String, ApiError> {
    let name = name.trim();
    if name.is_empty() || name.len() > 180 {
        return Err(ApiError::bad("invalid_name"));
    }
    if name == "." || name == ".." || name.contains('/') || name.contains('\\') || name.contains('\0')
    {
        return Err(ApiError::bad("invalid_name"));
    }
    Ok(name.to_string())
}

fn join_rel(parent: &str, name: &str) -> String {
    if parent.is_empty() {
        name.to_string()
    } else {
        format!("{parent}/{name}")
    }
}

fn parent_rel(rel: &str) -> String {
    match rel.rsplit_once('/') {
        Some((p, _)) => p.to_string(),
        None => String::new(),
    }
}

fn rel_from_path(root: &FsPath, path: &FsPath) -> Option<String> {
    let rel = path.strip_prefix(root).ok()?;
    let parts: Vec<String> = rel
        .components()
        .map(|c| c.as_os_str().to_string_lossy().to_string())
        .collect();
    Some(parts.join("/"))
}

fn mtime_secs(path: &FsPath) -> Option<i64> {
    std::fs::metadata(path)
        .ok()
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs() as i64)
}

fn is_book(name: &str) -> Option<String> {
    let ext = FsPath::new(name).extension()?.to_str()?.to_lowercase();
    BOOK_EXTS.contains(&ext.as_str()).then_some(ext)
}

fn detect_folder_cover(dir: &FsPath, root: &FsPath) -> Option<(String, i64)> {
    for base in FOLDER_COVER_BASES {
        for ext in IMG_EXTS {
            let candidate = dir.join(format!("{base}.{ext}"));
            if candidate.is_file() {
                if let (Some(rel), Some(mt)) =
                    (rel_from_path(root, &candidate), mtime_secs(&candidate))
                {
                    return Some((rel, mt));
                }
            }
        }
    }
    None
}

fn detect_book_cover(book: &FsPath, root: &FsPath) -> Option<(String, i64)> {
    let stem = book.file_stem()?.to_string_lossy().to_string();
    let bases = [stem.clone(), format!("{stem}-cover"), format!("{stem}_cover")];
    for base in bases {
        for ext in IMG_EXTS {
            let candidate = book.with_file_name(format!("{base}.{ext}"));
            if candidate != book && candidate.is_file() {
                if let (Some(rel), Some(mt)) =
                    (rel_from_path(root, &candidate), mtime_secs(&candidate))
                {
                    return Some((rel, mt));
                }
            }
        }
    }
    None
}

async fn scan_dir(root: PathBuf, rel: String) -> Result<Vec<ScanEntry>, ApiError> {
    tokio::task::spawn_blocking(move || -> anyhow::Result<Vec<ScanEntry>> {
        let full = if rel.is_empty() {
            root.clone()
        } else {
            root.join(&rel)
        };
        let full = full.canonicalize()?;
        if !full.starts_with(&root) {
            anyhow::bail!("path outside library");
        }
        if !full.is_dir() {
            anyhow::bail!("not a directory");
        }

        let mut entries = Vec::new();
        for entry in std::fs::read_dir(&full)? {
            let entry = entry?;
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with('.') {
                continue;
            }
            let path = entry.path();
            let meta = match std::fs::metadata(&path) {
                Ok(m) => m,
                Err(_) => continue,
            };
            let child_rel = join_rel(&rel, &name);
            if meta.is_dir() {
                let cover = detect_folder_cover(&path, &root);
                entries.push(ScanEntry {
                    rel: child_rel,
                    name,
                    is_dir: true,
                    size: 0,
                    cover_rel: cover.as_ref().map(|c| c.0.clone()),
                    cover_mtime: cover.map(|c| c.1),
                    format: None,
                });
            } else if meta.is_file() {
                if let Some(format) = is_book(&name) {
                    let cover = detect_book_cover(&path, &root);
                    entries.push(ScanEntry {
                        rel: child_rel,
                        name,
                        is_dir: false,
                        size: meta.len() as i64,
                        cover_rel: cover.as_ref().map(|c| c.0.clone()),
                        cover_mtime: cover.map(|c| c.1),
                        format: Some(format),
                    });
                }
            }
        }
        entries.sort_by(|a, b| {
            b.is_dir
                .cmp(&a.is_dir)
                .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
        });
        Ok(entries)
    })
    .await?
    .map_err(|e| {
        let msg = format!("{e:#}");
        if msg.contains("not a directory") || msg.contains("path outside") {
            ApiError::not_found("folder_not_found")
        } else {
            ApiError::Internal(e)
        }
    })
}

// ---------------------------------------------------------------- palette

#[derive(Debug, Clone)]
struct Palette {
    dominant: String,
    text: String,
}

async fn analyze_cover(path: PathBuf) -> Result<Palette, ApiError> {
    tokio::task::spawn_blocking(move || -> anyhow::Result<Palette> {
        let bytes = std::fs::read(&path)?;
        let img = image::load_from_memory(&bytes)?;
        let (w, h) = img.dimensions();
        if w == 0 || h == 0 {
            anyhow::bail!("empty image");
        }
        let small = img.resize_exact(48, 48, FilterType::Triangle).to_rgba8();

        // Histograma 16x16x16: el bucket con más peso (alpha) es el color dominante.
        let mut counts = [0u64; 4096];
        let mut sums = [[0u64; 3]; 4096];
        for px in small.pixels() {
            let [r, g, b, a] = px.0;
            if a < 24 {
                continue;
            }
            let bucket = (((r >> 4) as usize) << 8) | (((g >> 4) as usize) << 4) | ((b >> 4) as usize);
            counts[bucket] += a as u64;
            sums[bucket][0] += r as u64 * a as u64;
            sums[bucket][1] += g as u64 * a as u64;
            sums[bucket][2] += b as u64 * a as u64;
        }
        let bucket = counts
            .iter()
            .enumerate()
            .max_by_key(|(_, c)| **c)
            .map(|(i, _)| i)
            .unwrap_or(0);
        let total = counts[bucket].max(1);
        let r = (sums[bucket][0] / total) as u8;
        let g = (sums[bucket][1] / total) as u8;
        let b = (sums[bucket][2] / total) as u8;

        let lin = |c: u8| {
            let c = c as f64 / 255.0;
            if c <= 0.03928 {
                c / 12.92
            } else {
                ((c + 0.055) / 1.055).powf(2.4)
            }
        };
        let luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
        let text = if luminance > 0.5 { "#0b0b12" } else { "#ffffff" };
        Ok(Palette {
            dominant: format!("#{r:02x}{g:02x}{b:02x}"),
            text: text.to_string(),
        })
    })
    .await?
    .map_err(|e| ApiError::BadRequest(format!("invalid_image: {e:#}")))
}

// ---------------------------------------------------------------- dto

#[derive(Debug, sqlx::FromRow)]
struct FolderRow {
    id: Uuid,
    path: String,
    name: String,
    description: Option<String>,
    cover_path: Option<String>,
    cover_mtime: Option<i64>,
    dominant_color: Option<String>,
    text_color: Option<String>,
    metadata: Value,
    is_active: bool,
}

#[derive(Debug, sqlx::FromRow)]
struct BookRow {
    id: Uuid,
    path: String,
    folder_path: String,
    title: String,
    description: Option<String>,
    cover_path: Option<String>,
    cover_mtime: Option<i64>,
    dominant_color: Option<String>,
    text_color: Option<String>,
    format: Option<String>,
    size_bytes: Option<i64>,
    metadata: Value,
    is_active: bool,
}

#[derive(Serialize)]
struct FolderDto {
    kind: &'static str,
    id: Uuid,
    path: String,
    name: String,
    description: Option<String>,
    #[serde(rename = "coverUrl")]
    cover_url: Option<String>,
    #[serde(rename = "dominantColor")]
    dominant_color: Option<String>,
    #[serde(rename = "textColor")]
    text_color: Option<String>,
    metadata: Value,
    #[serde(rename = "isActive")]
    is_active: bool,
}

#[derive(Serialize)]
struct BookDto {
    kind: &'static str,
    id: Uuid,
    path: String,
    #[serde(rename = "folderPath")]
    folder_path: String,
    title: String,
    description: Option<String>,
    #[serde(rename = "coverUrl")]
    cover_url: Option<String>,
    #[serde(rename = "dominantColor")]
    dominant_color: Option<String>,
    #[serde(rename = "textColor")]
    text_color: Option<String>,
    format: Option<String>,
    #[serde(rename = "sizeBytes")]
    size_bytes: Option<i64>,
    metadata: Value,
    #[serde(rename = "myRating")]
    my_rating: Option<i16>,
    #[serde(rename = "ratingAvg")]
    rating_avg: Option<f64>,
    #[serde(rename = "ratingCount")]
    rating_count: i64,
    #[serde(rename = "isActive")]
    is_active: bool,
}

#[derive(Serialize)]
struct Breadcrumb {
    name: String,
    path: String,
}

#[derive(Serialize)]
pub struct LibraryResponse {
    path: String,
    breadcrumbs: Vec<Breadcrumb>,
    current: Option<FolderDto>,
    folders: Vec<FolderDto>,
    books: Vec<BookDto>,
}

fn encode_path(path: &str) -> String {
    path.split('/')
        .map(|seg| utf8_percent_encode(seg, PATH_ENC).to_string())
        .collect::<Vec<_>>()
        .join("/")
}

pub(crate) fn cover_url(path: Option<&str>, mtime: Option<i64>) -> Option<String> {
    path.map(|p| format!("/api/media/{}?v={}", encode_path(p), mtime.unwrap_or(0)))
}

fn breadcrumbs_for(rel: &str) -> Vec<Breadcrumb> {
    let mut out = Vec::new();
    let mut acc = String::new();
    for seg in rel.split('/').filter(|s| !s.is_empty()) {
        if !acc.is_empty() {
            acc.push('/');
        }
        acc.push_str(seg);
        out.push(Breadcrumb {
            name: seg.to_string(),
            path: acc.clone(),
        });
    }
    out
}

// ---------------------------------------------------------------- library

#[derive(Deserialize)]
pub struct LibraryQuery {
    #[serde(default)]
    path: String,
    #[serde(default)]
    include_hidden: bool,
}

pub async fn library(
    State(state): State<AppState>,
    axum::Extension(user): axum::Extension<AuthUser>,
    Query(q): Query<LibraryQuery>,
) -> Result<Json<LibraryResponse>, ApiError> {
    let rel = sanitize_rel(&q.path)?;
    let entries = scan_dir(state.cfg.books_root.clone(), rel.clone()).await?;

    let folders: Vec<&ScanEntry> = entries.iter().filter(|e| e.is_dir).collect();
    let books: Vec<&ScanEntry> = entries.iter().filter(|e| !e.is_dir).collect();

    let mut tx = state.pool.begin().await?;

    if !folders.is_empty() {
        sqlx::query(
            r#"INSERT INTO folders (path, name, cover_path, cover_mtime)
               SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[], $4::bigint[])
               ON CONFLICT (path) DO UPDATE SET
                 is_present = true,
                 name = EXCLUDED.name,
                 cover_path = EXCLUDED.cover_path,
                 cover_mtime = EXCLUDED.cover_mtime,
                 dominant_color = CASE
                   WHEN folders.cover_path IS DISTINCT FROM EXCLUDED.cover_path
                     OR folders.cover_mtime IS DISTINCT FROM EXCLUDED.cover_mtime
                   THEN NULL ELSE folders.dominant_color END,
                 text_color = CASE
                   WHEN folders.cover_path IS DISTINCT FROM EXCLUDED.cover_path
                     OR folders.cover_mtime IS DISTINCT FROM EXCLUDED.cover_mtime
                   THEN NULL ELSE folders.text_color END"#,
        )
        .bind(folders.iter().map(|e| e.rel.clone()).collect::<Vec<_>>())
        .bind(folders.iter().map(|e| e.name.clone()).collect::<Vec<_>>())
        .bind(folders.iter().map(|e| e.cover_rel.clone()).collect::<Vec<_>>())
        .bind(folders.iter().map(|e| e.cover_mtime).collect::<Vec<_>>())
        .execute(&mut *tx)
        .await?;
    }

    if !books.is_empty() {
        sqlx::query(
            r#"INSERT INTO books (path, folder_path, title, cover_path, cover_mtime, format, size_bytes)
               SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[], $4::text[], $5::bigint[], $6::text[], $7::bigint[])
               ON CONFLICT (path) DO UPDATE SET
                 is_present = true,
                 folder_path = EXCLUDED.folder_path,
                 cover_path = EXCLUDED.cover_path,
                 cover_mtime = EXCLUDED.cover_mtime,
                 format = EXCLUDED.format,
                 size_bytes = EXCLUDED.size_bytes,
                 dominant_color = CASE
                   WHEN books.cover_path IS DISTINCT FROM EXCLUDED.cover_path
                     OR books.cover_mtime IS DISTINCT FROM EXCLUDED.cover_mtime
                   THEN NULL ELSE books.dominant_color END,
                 text_color = CASE
                   WHEN books.cover_path IS DISTINCT FROM EXCLUDED.cover_path
                     OR books.cover_mtime IS DISTINCT FROM EXCLUDED.cover_mtime
                   THEN NULL ELSE books.text_color END"#,
        )
        .bind(books.iter().map(|e| e.rel.clone()).collect::<Vec<_>>())
        .bind(
            books
                .iter()
                .map(|e| parent_rel(&e.rel))
                .collect::<Vec<_>>(),
        )
        .bind(
            books
                .iter()
                .map(|e| {
                    FsPath::new(&e.name)
                        .file_stem()
                        .map(|s| s.to_string_lossy().to_string())
                        .unwrap_or_else(|| e.name.clone())
                })
                .collect::<Vec<_>>(),
        )
        .bind(books.iter().map(|e| e.cover_rel.clone()).collect::<Vec<_>>())
        .bind(books.iter().map(|e| e.cover_mtime).collect::<Vec<_>>())
        .bind(books.iter().map(|e| e.format.clone()).collect::<Vec<_>>())
        .bind(books.iter().map(|e| e.size).collect::<Vec<_>>())
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;

    let folder_paths: Vec<String> = folders.iter().map(|e| e.rel.clone()).collect();
    let book_paths: Vec<String> = books.iter().map(|e| e.rel.clone()).collect();

    let folder_source = if q.include_hidden { "folders" } else { "visible_folders" };
    let book_source = if q.include_hidden { "books" } else { "visible_books" };

    let mut folder_rows = if folder_paths.is_empty() {
        Vec::new()
    } else {
        sqlx::query_as::<_, FolderRow>(&format!(
            "SELECT id, path, name, description, cover_path, cover_mtime, dominant_color, text_color, metadata, is_active
             FROM {folder_source} WHERE path = ANY($1::text[])"
        ))
        .bind(&folder_paths)
        .fetch_all(&state.pool)
        .await?
    };
    let mut book_rows = if book_paths.is_empty() {
        Vec::new()
    } else {
        sqlx::query_as::<_, BookRow>(&format!(
            "SELECT id, path, folder_path, title, description, cover_path, cover_mtime,
                    dominant_color, text_color, format, size_bytes, metadata, is_active
             FROM {book_source} WHERE path = ANY($1::text[])"
        ))
        .bind(&book_paths)
        .fetch_all(&state.pool)
        .await?
    };

    let current_row = if rel.is_empty() {
        None
    } else {
        sqlx::query_as::<_, FolderRow>(
            "SELECT id, path, name, description, cover_path, cover_mtime, dominant_color, text_color, metadata, is_active
             FROM folders WHERE path = $1",
        )
        .bind(&rel)
        .fetch_optional(&state.pool)
        .await?
    };

    // Calcula (y cachea en DB) el color dominante que falte.
    for row in folder_rows.iter_mut() {
        if let Some(cover) = row.cover_path.clone() {
            if row.dominant_color.is_none() || row.text_color.is_none() {
                if let Ok(pal) = analyze_cover(state.cfg.books_root.join(&cover)).await {
                    if sqlx::query(
                        "UPDATE folders SET dominant_color=$2, text_color=$3 WHERE path=$1",
                    )
                    .bind(&row.path)
                    .bind(&pal.dominant)
                    .bind(&pal.text)
                    .execute(&state.pool)
                    .await
                    .is_ok()
                    {
                        row.dominant_color = Some(pal.dominant);
                        row.text_color = Some(pal.text);
                    }
                }
            }
        }
    }
    for row in book_rows.iter_mut() {
        if let Some(cover) = row.cover_path.clone() {
            if row.dominant_color.is_none() || row.text_color.is_none() {
                if let Ok(pal) = analyze_cover(state.cfg.books_root.join(&cover)).await {
                    if sqlx::query(
                        "UPDATE books SET dominant_color=$2, text_color=$3 WHERE path=$1",
                    )
                    .bind(&row.path)
                    .bind(&pal.dominant)
                    .bind(&pal.text)
                    .execute(&state.pool)
                    .await
                    .is_ok()
                    {
                        row.dominant_color = Some(pal.dominant);
                        row.text_color = Some(pal.text);
                    }
                }
            }
        }
    }

    let book_ids: Vec<Uuid> = book_rows.iter().map(|r| r.id).collect();
    let ratings: HashMap<Uuid, i16> = if book_ids.is_empty() {
        HashMap::new()
    } else {
        sqlx::query_as::<_, (Uuid, i16)>(
            "SELECT book_id, rating FROM book_ratings WHERE user_id = $1 AND book_id = ANY($2::uuid[])",
        )
        .bind(user.id)
        .bind(&book_ids)
        .fetch_all(&state.pool)
        .await?
        .into_iter()
        .collect()
    };

    let rating_stats: HashMap<Uuid, (f64, i64)> = if book_ids.is_empty() {
        HashMap::new()
    } else {
        sqlx::query_as::<_, (Uuid, f64, i64)>(
            "SELECT book_id, avg(rating)::float8, count(*)::bigint
             FROM book_ratings WHERE book_id = ANY($1::uuid[]) GROUP BY book_id",
        )
        .bind(&book_ids)
        .fetch_all(&state.pool)
        .await?
        .into_iter()
        .map(|(id, avg, count)| (id, (avg, count)))
        .collect()
    };

    let folder_map: HashMap<String, FolderRow> =
        folder_rows.into_iter().map(|r| (r.path.clone(), r)).collect();
    let book_map: HashMap<String, BookRow> =
        book_rows.into_iter().map(|r| (r.path.clone(), r)).collect();

    let folder_dtos = folders
        .iter()
        .filter_map(|entry| {
            let row = folder_map.get(&entry.rel)?;
            Some(FolderDto {
                kind: "folder",
                id: row.id,
                path: row.path.clone(),
                name: row.name.clone(),
                description: row.description.clone(),
                cover_url: cover_url(row.cover_path.as_deref(), row.cover_mtime),
                dominant_color: row.dominant_color.clone(),
                text_color: row.text_color.clone(),
                metadata: row.metadata.clone(),
                is_active: row.is_active,
            })
        })
        .collect();

    let book_dtos = books
        .iter()
        .filter_map(|entry| {
            let row = book_map.get(&entry.rel)?;
            Some(BookDto {
                kind: "book",
                id: row.id,
                path: row.path.clone(),
                folder_path: row.folder_path.clone(),
                title: row.title.clone(),
                description: row.description.clone(),
                cover_url: cover_url(row.cover_path.as_deref(), row.cover_mtime),
                dominant_color: row.dominant_color.clone(),
                text_color: row.text_color.clone(),
                format: row.format.clone(),
                size_bytes: row.size_bytes,
                metadata: row.metadata.clone(),
                my_rating: ratings.get(&row.id).copied(),
                rating_avg: rating_stats.get(&row.id).map(|s| s.0),
                rating_count: rating_stats.get(&row.id).map(|s| s.1).unwrap_or(0),
                is_active: row.is_active,
            })
        })
        .collect();

    let breadcrumbs = breadcrumbs_for(&rel);
    let current = current_row.map(|row| FolderDto {
        kind: "folder",
        id: row.id,
        path: row.path,
        name: row.name,
        description: row.description,
        cover_url: cover_url(row.cover_path.as_deref(), row.cover_mtime),
        dominant_color: row.dominant_color,
        text_color: row.text_color,
        metadata: row.metadata,
        is_active: row.is_active,
    });
    Ok(Json(LibraryResponse {
        path: rel,
        breadcrumbs,
        current,
        folders: folder_dtos,
        books: book_dtos,
    }))
}

// ---------------------------------------------------------------- single book

pub async fn get_book(
    State(state): State<AppState>,
    axum::Extension(user): axum::Extension<AuthUser>,
    Path(id): Path<Uuid>,
) -> Result<Json<Value>, ApiError> {
    let row = sqlx::query_as::<_, BookRow>(
        "SELECT id, path, folder_path, title, description, cover_path, cover_mtime,
                dominant_color, text_color, format, size_bytes, metadata, is_active
         FROM books WHERE id = $1",
    )
    .bind(id)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| ApiError::not_found("book_not_found"))?;

    let my_rating = sqlx::query_scalar::<_, i16>(
        "SELECT rating FROM book_ratings WHERE book_id = $1 AND user_id = $2",
    )
    .bind(id)
    .bind(user.id)
    .fetch_optional(&state.pool)
    .await?;
    let (avg, count) = sqlx::query_as::<_, (Option<f64>, i64)>(
        "SELECT avg(rating)::float8, count(*)::bigint FROM book_ratings WHERE book_id = $1",
    )
    .bind(id)
    .fetch_one(&state.pool)
    .await?;

    let book = BookDto {
        kind: "book",
        id: row.id,
        path: row.path,
        folder_path: row.folder_path,
        title: row.title,
        description: row.description,
        cover_url: cover_url(row.cover_path.as_deref(), row.cover_mtime),
        dominant_color: row.dominant_color,
        text_color: row.text_color,
        format: row.format,
        size_bytes: row.size_bytes,
        metadata: row.metadata,
        my_rating,
        rating_avg: avg,
        rating_count: count,
        is_active: row.is_active,
    };
    Ok(Json(json!({ "ok": true, "book": book })))
}

// ---------------------------------------------------------------- ratings

#[derive(Deserialize)]
pub struct RatingBody {
    rating: Option<i16>,
}

pub async fn rate_book(
    State(state): State<AppState>,
    axum::Extension(user): axum::Extension<AuthUser>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(body): Json<RatingBody>,
) -> Result<Json<Value>, ApiError> {
    if let Some(rating) = body.rating {
        if !(1..=5).contains(&rating) {
            return Err(ApiError::bad("invalid_rating"));
        }
    }
    let path = sqlx::query_scalar::<_, String>("SELECT path FROM books WHERE id = $1")
        .bind(id)
        .fetch_optional(&state.pool)
        .await?
        .ok_or_else(|| ApiError::not_found("book_not_found"))?;

    match body.rating {
        Some(rating) => {
            sqlx::query(
                r#"INSERT INTO book_ratings (book_id, user_id, rating)
                   VALUES ($1, $2, $3)
                   ON CONFLICT (book_id, user_id) DO UPDATE SET rating = EXCLUDED.rating"#,
            )
            .bind(id)
            .bind(user.id)
            .bind(rating)
            .execute(&state.pool)
            .await?;
        }
        None => {
            sqlx::query("DELETE FROM book_ratings WHERE book_id = $1 AND user_id = $2")
                .bind(id)
                .bind(user.id)
                .execute(&state.pool)
                .await?;
        }
    }

    crate::log::log(
        &state.pool,
        Some(user.id),
        Some(&user.username),
        "rate",
        Some(&path),
        json!({ "rating": body.rating }),
        Some(&client_ip(&headers)),
    )
    .await;

    let (avg, count) = sqlx::query_as::<_, (Option<f64>, i64)>(
        "SELECT avg(rating)::float8, count(*)::bigint FROM book_ratings WHERE book_id = $1",
    )
    .bind(id)
    .fetch_one(&state.pool)
    .await?;

    Ok(Json(json!({ "ok": true, "rating": body.rating, "avg": avg, "count": count })))
}

// ---------------------------------------------------------------- media

pub async fn media(
    State(state): State<AppState>,
    Path(rel): Path<String>,
) -> Result<Response, ApiError> {
    let rel = sanitize_rel(&rel)?;
    if rel.is_empty() {
        return Err(ApiError::not_found("not_found"));
    }
    let full = tokio::fs::canonicalize(state.cfg.books_root.join(&rel))
        .await
        .map_err(|_| ApiError::not_found("not_found"))?;
    if !full.starts_with(&state.cfg.books_root) || !full.is_file() {
        return Err(ApiError::not_found("not_found"));
    }
    let file = tokio::fs::File::open(&full)
        .await
        .map_err(|_| ApiError::not_found("not_found"))?;
    let len = file.metadata().await.map(|m| m.len()).ok();
    let mime = mime_guess::from_path(&full).first_or_octet_stream();
    let stream = ReaderStream::new(file);
    let body = Body::from_stream(stream);

    let mut resp = Response::new(body);
    resp.headers_mut().insert(
        header::CONTENT_TYPE,
        mime.to_string().parse().unwrap_or_else(|_| {
            header::HeaderValue::from_static("application/octet-stream")
        }),
    );
    if let Some(len) = len {
        if let Ok(v) = len.to_string().parse() {
            resp.headers_mut().insert(header::CONTENT_LENGTH, v);
        }
    }
    resp.headers_mut().insert(
        header::CACHE_CONTROL,
        header::HeaderValue::from_static("private, max-age=3600"),
    );
    Ok(resp)
}

// ---------------------------------------------------------------- covers

fn image_ext(filename: Option<&str>, content_type: Option<&str>) -> Option<&'static str> {
    let from_name = filename
        .and_then(|f| FsPath::new(f).extension())
        .and_then(|e| e.to_str())
        .map(|e| e.to_lowercase());
    let from_ct = content_type.map(|c| match c {
        "image/jpeg" => "jpg".to_string(),
        "image/png" => "png".to_string(),
        "image/webp" => "webp".to_string(),
        "image/gif" => "gif".to_string(),
        _ => String::new(),
    });
    let ext = from_name.or(from_ct).unwrap_or_default();
    IMG_EXTS
        .iter()
        .find(|e| **e == ext)
        .copied()
        .map(|e| if e == "jpeg" { "jpg" } else { e })
}

pub async fn upload_cover(
    State(state): State<AppState>,
    axum::Extension(user): axum::Extension<AuthUser>,
    headers: HeaderMap,
    mut multipart: Multipart,
) -> Result<Json<Value>, ApiError> {
    let mut kind = String::new();
    let mut target = String::new();
    let mut file_bytes: Option<Vec<u8>> = None;
    let mut filename: Option<String> = None;
    let mut content_type: Option<String> = None;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| ApiError::bad(format!("multipart: {e}")))?
    {
        match field.name().unwrap_or("").to_string().as_str() {
            "kind" => kind = field.text().await.unwrap_or_default(),
            "path" => target = field.text().await.unwrap_or_default(),
            "file" => {
                filename = field.file_name().map(|s| s.to_string());
                content_type = field.content_type().map(|s| s.to_string());
                file_bytes = Some(field.bytes().await.map_err(|e| ApiError::bad(e.to_string()))?.to_vec());
            }
            _ => {}
        }
    }

    let bytes = file_bytes.ok_or_else(|| ApiError::bad("missing_file"))?;
    if bytes.is_empty() {
        return Err(ApiError::bad("empty_file"));
    }
    let ext = image_ext(filename.as_deref(), content_type.as_deref())
        .ok_or_else(|| ApiError::bad("unsupported_image"))?;
    let target = sanitize_rel(&target)?;
    if target.is_empty() {
        return Err(ApiError::bad("invalid_target"));
    }

    let full = tokio::fs::canonicalize(state.cfg.books_root.join(&target))
        .await
        .map_err(|_| ApiError::not_found("target_not_found"))?;
    if !full.starts_with(&state.cfg.books_root) {
        return Err(ApiError::bad("invalid_target"));
    }

    let (dir, stem, is_folder) = match kind.as_str() {
        "folder" => {
            if !full.is_dir() {
                return Err(ApiError::bad("target_is_not_folder"));
            }
            (full.clone(), "frontp".to_string(), true)
        }
        "book" => {
            if !full.is_file() {
                return Err(ApiError::bad("target_is_not_book"));
            }
            let stem = full
                .file_stem()
                .map(|s| s.to_string_lossy().to_string())
                .ok_or_else(|| ApiError::bad("invalid_target"))?;
            let dir = full
                .parent()
                .map(|p| p.to_path_buf())
                .ok_or_else(|| ApiError::bad("invalid_target"))?;
            (dir, stem, false)
        }
        _ => return Err(ApiError::bad("invalid_kind")),
    };

    let tmp = dir.join(format!(".nervy-cover-{}", uuid::Uuid::new_v4()));
    tokio::fs::write(&tmp, &bytes)
        .await
        .map_err(|e| ApiError::Internal(e.into()))?;

    let palette = match analyze_cover(tmp.clone()).await {
        Ok(p) => p,
        Err(e) => {
            let _ = tokio::fs::remove_file(&tmp).await;
            return Err(e);
        }
    };

    // Limpia portadas anteriores para no dejar imágenes huérfanas.
    let bases: Vec<String> = if is_folder {
        FOLDER_COVER_BASES.iter().map(|s| s.to_string()).collect()
    } else {
        vec![stem.clone(), format!("{stem}-cover"), format!("{stem}_cover")]
    };
    for base in &bases {
        for ext in IMG_EXTS {
            let candidate = dir.join(format!("{base}.{ext}"));
            if candidate != full {
                let _ = tokio::fs::remove_file(&candidate).await;
            }
        }
    }

    let dest_name = if is_folder {
        format!("frontp.{ext}")
    } else {
        format!("{stem}.{ext}")
    };
    let dest = dir.join(&dest_name);
    if !is_folder && dest == full {
        return Err(ApiError::bad("invalid_target"));
    }
    tokio::fs::rename(&tmp, &dest)
        .await
        .map_err(|e| ApiError::Internal(e.into()))?;

    let cover_rel = rel_from_path(&state.cfg.books_root, &dest)
        .ok_or_else(|| ApiError::Internal(anyhow::anyhow!("cover outside root")))?;
    let mt = mtime_secs(&dest).unwrap_or(0);

    if is_folder {
        let res = sqlx::query(
            "UPDATE folders SET cover_path=$2, cover_mtime=$3, dominant_color=$4, text_color=$5, is_present=true WHERE path=$1",
        )
        .bind(&target)
        .bind(&cover_rel)
        .bind(mt)
        .bind(&palette.dominant)
        .bind(&palette.text)
        .execute(&state.pool)
        .await?;
        if res.rows_affected() == 0 {
            let name = target.rsplit('/').next().unwrap_or(&target);
            sqlx::query(
                "INSERT INTO folders (path, name, cover_path, cover_mtime, dominant_color, text_color)
                 VALUES ($1,$2,$3,$4,$5,$6)",
            )
            .bind(&target)
            .bind(name)
            .bind(&cover_rel)
            .bind(mt)
            .bind(&palette.dominant)
            .bind(&palette.text)
            .execute(&state.pool)
            .await?;
        }
    } else {
        let folder_path = parent_rel(&target);
        let title = full
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| target.clone());
        let format = full
            .extension()
            .map(|e| e.to_string_lossy().to_lowercase());
        sqlx::query(
            r#"INSERT INTO books (path, folder_path, title, cover_path, cover_mtime, dominant_color, text_color, format)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
               ON CONFLICT (path) DO UPDATE SET
                 is_present=true,
                 cover_path=EXCLUDED.cover_path, cover_mtime=EXCLUDED.cover_mtime,
                 dominant_color=EXCLUDED.dominant_color, text_color=EXCLUDED.text_color"#,
        )
        .bind(&target)
        .bind(folder_path)
        .bind(title)
        .bind(&cover_rel)
        .bind(mt)
        .bind(&palette.dominant)
        .bind(&palette.text)
        .bind(format)
        .execute(&state.pool)
        .await?;
    }

    crate::log::log(
        &state.pool,
        Some(user.id),
        Some(&user.username),
        "cover_upload",
        Some(&target),
        json!({ "kind": kind, "cover": cover_rel, "dominant": palette.dominant }),
        Some(&client_ip(&headers)),
    )
    .await;

    Ok(Json(json!({
        "ok": true,
        "coverUrl": cover_url(Some(&cover_rel), Some(mt)),
        "dominantColor": palette.dominant,
        "textColor": palette.text
    })))
}

// ---------------------------------------------------------------- rename / description

#[derive(Deserialize)]
pub struct RenameBody {
    kind: String,
    path: String,
    name: String,
    #[serde(default)]
    description: Option<String>,
}

pub async fn rename(
    State(state): State<AppState>,
    axum::Extension(user): axum::Extension<AuthUser>,
    headers: HeaderMap,
    Json(body): Json<RenameBody>,
) -> Result<Json<Value>, ApiError> {
    let old_rel = sanitize_rel(&body.path)?;
    if old_rel.is_empty() {
        return Err(ApiError::bad("cannot_rename_root"));
    }
    let new_name = safe_component(&body.name)?;
    let old_full = tokio::fs::canonicalize(state.cfg.books_root.join(&old_rel))
        .await
        .map_err(|_| ApiError::not_found("target_not_found"))?;
    if !old_full.starts_with(&state.cfg.books_root) {
        return Err(ApiError::bad("invalid_path"));
    }

    let new_rel;

    if body.kind == "folder" {
        if !old_full.is_dir() {
            return Err(ApiError::bad("target_is_not_folder"));
        }
        let parent = parent_rel(&old_rel);
        new_rel = join_rel(&parent, &new_name);
        if new_rel != old_rel {
            let new_full = state.cfg.books_root.join(&new_rel);
            if tokio::fs::try_exists(&new_full).await.unwrap_or(false) {
                return Err(ApiError::conflict("name_exists"));
            }
            tokio::fs::rename(&old_full, &new_full)
                .await
                .map_err(|e| ApiError::Internal(e.into()))?;
        }

        let mut tx = state.pool.begin().await?;
        sqlx::query("UPDATE folders SET path=$2, name=$3, description=$4 WHERE path=$1")
            .bind(&old_rel)
            .bind(&new_rel)
            .bind(&new_name)
            .bind(body.description.as_deref())
            .execute(&mut *tx)
            .await?;
        if new_rel != old_rel {
            sqlx::query(
                "UPDATE folders SET path = $2 || substr(path, char_length($1) + 1)
                 WHERE path LIKE $1 || '/%'",
            )
            .bind(&old_rel)
            .bind(&new_rel)
            .execute(&mut *tx)
            .await?;
            sqlx::query(
                "UPDATE folders SET cover_path = $2 || substr(cover_path, char_length($1) + 1)
                 WHERE cover_path LIKE $1 || '/%'",
            )
            .bind(&old_rel)
            .bind(&new_rel)
            .execute(&mut *tx)
            .await?;
            sqlx::query(
                r#"UPDATE books SET
                     path = CASE WHEN path LIKE $1 || '/%'
                                 THEN $2 || substr(path, char_length($1) + 1) ELSE path END,
                     folder_path = CASE WHEN folder_path = $1 THEN $2
                                 WHEN folder_path LIKE $1 || '/%'
                                 THEN $2 || substr(folder_path, char_length($1) + 1)
                                 ELSE folder_path END,
                     cover_path = CASE WHEN cover_path LIKE $1 || '/%'
                                 THEN $2 || substr(cover_path, char_length($1) + 1)
                                 ELSE cover_path END
                   WHERE path LIKE $1 || '/%'
                      OR folder_path = $1
                      OR folder_path LIKE $1 || '/%'"#,
            )
            .bind(&old_rel)
            .bind(&new_rel)
            .execute(&mut *tx)
            .await?;
        }
        tx.commit().await?;
    } else if body.kind == "book" {
        if !old_full.is_file() {
            return Err(ApiError::bad("target_is_not_book"));
        }
        let ext = old_full
            .extension()
            .map(|e| e.to_string_lossy().to_string())
            .ok_or_else(|| ApiError::bad("invalid_target"))?;
        let mut title = new_name.clone();
        if title.to_lowercase().ends_with(&format!(".{}", ext.to_lowercase())) {
            title.truncate(title.len() - ext.len() - 1);
        }
        let parent = parent_rel(&old_rel);
        new_rel = join_rel(&parent, &format!("{title}.{ext}"));
        let new_full = state.cfg.books_root.join(&new_rel);
        // Detecta la portada antes de renombrar el libro (usa el stem viejo).
        let old_cover = detect_book_cover(&old_full, &state.cfg.books_root);

        if new_rel != old_rel {
            if tokio::fs::try_exists(&new_full).await.unwrap_or(false) {
                return Err(ApiError::conflict("name_exists"));
            }
            tokio::fs::rename(&old_full, &new_full)
                .await
                .map_err(|e| ApiError::Internal(e.into()))?;
        }

        // Renombra también la portada para que siga asociada al libro.
        if let Some(old_cover) = old_cover {
            let old_cover_path = state.cfg.books_root.join(&old_cover.0);
            if let Some(imgext) = old_cover_path
                .extension()
                .map(|e| e.to_string_lossy().to_string())
            {
                let suffix = if old_cover_path
                    .file_stem()
                    .map(|s| s.to_string_lossy().ends_with("-cover"))
                    .unwrap_or(false)
                {
                    "-cover"
                } else {
                    ""
                };
                let new_cover_path = new_full.with_file_name(format!("{title}{suffix}.{imgext}"));
                if tokio::fs::rename(&old_cover_path, &new_cover_path)
                    .await
                    .is_ok()
                {
                    let mt = mtime_secs(&new_cover_path).unwrap_or(0);
                    if let Ok(pal) = analyze_cover(new_cover_path.clone()).await {
                        if let Some(rel) = rel_from_path(&state.cfg.books_root, &new_cover_path) {
                            let _ = sqlx::query(
                                "UPDATE books SET cover_path=$2, cover_mtime=$3, dominant_color=$4, text_color=$5 WHERE path=$1",
                            )
                            .bind(&old_rel)
                            .bind(&rel)
                            .bind(mt)
                            .bind(&pal.dominant)
                            .bind(&pal.text)
                            .execute(&state.pool)
                            .await;
                        }
                    }
                }
            }
        }

        sqlx::query(
            "UPDATE books SET path=$2, folder_path=$3, title=$4, description=$5 WHERE path=$1",
        )
        .bind(&old_rel)
        .bind(&new_rel)
        .bind(&parent)
        .bind(&title)
        .bind(body.description.as_deref())
        .execute(&state.pool)
        .await?;
    } else {
        return Err(ApiError::bad("invalid_kind"));
    }

    crate::log::log(
        &state.pool,
        Some(user.id),
        Some(&user.username),
        "rename",
        Some(&old_rel),
        json!({ "kind": body.kind, "new_path": new_rel, "name": new_name, "description": body.description }),
        Some(&client_ip(&headers)),
    )
    .await;

    Ok(Json(json!({ "ok": true, "path": new_rel })))
}

// ---------------------------------------------------------------- visibility

#[derive(Deserialize)]
pub struct VisibilityBody {
    kind: String,
    path: String,
    #[serde(rename = "isActive")]
    is_active: bool,
}

pub async fn visibility(
    State(state): State<AppState>,
    axum::Extension(user): axum::Extension<AuthUser>,
    headers: HeaderMap,
    Json(body): Json<VisibilityBody>,
) -> Result<Json<Value>, ApiError> {
    let rel = sanitize_rel(&body.path)?;
    if rel.is_empty() {
        return Err(ApiError::bad("invalid_path"));
    }
    let query = match body.kind.as_str() {
        "folder" => "UPDATE folders SET is_active=$2 WHERE path=$1",
        "book" => "UPDATE books SET is_active=$2 WHERE path=$1",
        _ => return Err(ApiError::bad("invalid_kind")),
    };
    let mut res = sqlx::query(query)
        .bind(&rel)
        .bind(body.is_active)
        .execute(&state.pool)
        .await?;

    // Si el item aún no está registrado (nunca listado), lo registra desde el disco.
    if res.rows_affected() == 0 {
        let full = state.cfg.books_root.join(&rel);
        match (body.kind.as_str(), tokio::fs::metadata(&full).await) {
            ("folder", Ok(m)) if m.is_dir() => {
                let name = rel.rsplit('/').next().unwrap_or(&rel);
                sqlx::query("INSERT INTO folders (path, name) VALUES ($1,$2) ON CONFLICT (path) DO UPDATE SET is_present = true")
                    .bind(&rel)
                    .bind(name)
                    .execute(&state.pool)
                    .await?;
            }
            ("book", Ok(m)) if m.is_file() => {
                let title = FsPath::new(&rel)
                    .file_stem()
                    .map(|s| s.to_string_lossy().to_string())
                    .unwrap_or_else(|| rel.clone());
                let format = FsPath::new(&rel)
                    .extension()
                    .map(|e| e.to_string_lossy().to_lowercase());
                sqlx::query(
                    "INSERT INTO books (path, folder_path, title, format, size_bytes)
                     VALUES ($1,$2,$3,$4,$5) ON CONFLICT (path) DO UPDATE SET is_present = true",
                )
                .bind(&rel)
                .bind(parent_rel(&rel))
                .bind(title)
                .bind(format)
                .bind(m.len() as i64)
                .execute(&state.pool)
                .await?;
            }
            _ => return Err(ApiError::not_found("target_not_found")),
        }
        res = sqlx::query(query)
            .bind(&rel)
            .bind(body.is_active)
            .execute(&state.pool)
            .await?;
    }
    if res.rows_affected() == 0 {
        return Err(ApiError::not_found("target_not_found"));
    }
    crate::log::log(
        &state.pool,
        Some(user.id),
        Some(&user.username),
        "visibility",
        Some(&rel),
        json!({ "kind": body.kind, "is_active": body.is_active }),
        Some(&client_ip(&headers)),
    )
    .await;
    Ok(Json(json!({ "ok": true })))
}

// ---------------------------------------------------------------- search

pub async fn search(
    State(state): State<AppState>,
    axum::Extension(user): axum::Extension<AuthUser>,
    Query(params): Query<HashMap<String, String>>,
) -> Result<Json<Value>, ApiError> {
    let q = params.get("q").map(|s| s.trim().to_string()).unwrap_or_default();

    let mut sql = String::from(
        "SELECT id, path, folder_path, title, description, cover_path, cover_mtime,
                dominant_color, text_color, format, size_bytes, metadata, is_active
         FROM visible_books WHERE true",
    );
    let mut binds: Vec<String> = Vec::new();

    let mut order = String::from(" ORDER BY lower(title)");

    if !q.is_empty() {
        binds.push(q.clone());
        let raw = binds.len();
        binds.push(format!("%{q}%"));
        let like = binds.len();
        // ILIKE + trigramas: tolera letras cambiadas o faltantes.
        sql.push_str(&format!(
            " AND (unaccent(title) ILIKE unaccent(${like})
                   OR unaccent(coalesce(description, '')) ILIKE unaccent(${like})
                   OR unaccent(metadata::text) ILIKE unaccent(${like})
                   OR word_similarity(unaccent(${raw}), unaccent(title)) > 0.45
                   OR word_similarity(unaccent(${raw}), unaccent(metadata::text)) > 0.4)"
        ));
        order = format!(
            " ORDER BY GREATEST(word_similarity(unaccent(${raw}), unaccent(title)),
                                word_similarity(unaccent(${raw}), unaccent(metadata::text))) DESC, lower(title)"
        );
    }

    // Rangos genéricos: <clave>_min / <clave>_max (años, páginas, lo que sea).
    for (key, value) in &params {
        let value = value.trim();
        let (base, op) = if let Some(base) = key.strip_suffix("_min") {
            (base, ">=")
        } else if let Some(base) = key.strip_suffix("_max") {
            (base, "<=")
        } else {
            continue;
        };
        if value.is_empty()
            || !base.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
        {
            continue;
        }
        binds.push(value.to_string());
        let n = binds.len();
        sql.push_str(&format!(
            " AND CASE WHEN (metadata->>'{base}') ~ '^[0-9]+([.][0-9]+)?$' AND ${n} ~ '^[0-9]+([.][0-9]+)?$'
                       THEN (metadata->>'{base}')::numeric {op} ${n}::numeric
                       ELSE metadata->>'{base}' {op} ${n} END"
        ));
    }

    for (key, value) in &params {
        let value = value.trim();
        if value.is_empty()
            || key == "q"
            || key.ends_with("_min")
            || key.ends_with("_max")
        {
            continue;
        }
        if !key.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-') {
            continue;
        }
        binds.push(value.to_string());
        let raw = binds.len();
        binds.push(format!("%{value}%"));
        let like = binds.len();
        sql.push_str(&format!(
            " AND (metadata->>'{key}' ILIKE ${like}
                   OR (metadata->'{key}')::text ILIKE ${like}
                   OR word_similarity(${raw}, metadata->>'{key}') > 0.5)"
        ));
    }
    sql.push_str(&order);
    sql.push_str(" LIMIT 200");

    let mut query = sqlx::query_as::<_, BookRow>(&sql);
    for bind in &binds {
        query = query.bind(bind);
    }
    let rows = query.fetch_all(&state.pool).await?;

    let ids: Vec<Uuid> = rows.iter().map(|r| r.id).collect();
    let my_ratings: HashMap<Uuid, i16> = if ids.is_empty() {
        HashMap::new()
    } else {
        sqlx::query_as::<_, (Uuid, i16)>(
            "SELECT book_id, rating FROM book_ratings WHERE user_id = $1 AND book_id = ANY($2::uuid[])",
        )
        .bind(user.id)
        .bind(&ids)
        .fetch_all(&state.pool)
        .await?
        .into_iter()
        .collect()
    };
    let stats: HashMap<Uuid, (f64, i64)> = if ids.is_empty() {
        HashMap::new()
    } else {
        sqlx::query_as::<_, (Uuid, f64, i64)>(
            "SELECT book_id, avg(rating)::float8, count(*)::bigint
             FROM book_ratings WHERE book_id = ANY($1::uuid[]) GROUP BY book_id",
        )
        .bind(&ids)
        .fetch_all(&state.pool)
        .await?
        .into_iter()
        .map(|(id, avg, count)| (id, (avg, count)))
        .collect()
    };

    let books: Vec<BookDto> = rows
        .iter()
        .map(|row| BookDto {
            kind: "book",
            id: row.id,
            path: row.path.clone(),
            folder_path: row.folder_path.clone(),
            title: row.title.clone(),
            description: row.description.clone(),
            cover_url: cover_url(row.cover_path.as_deref(), row.cover_mtime),
            dominant_color: row.dominant_color.clone(),
            text_color: row.text_color.clone(),
            format: row.format.clone(),
            size_bytes: row.size_bytes,
            metadata: row.metadata.clone(),
            my_rating: my_ratings.get(&row.id).copied(),
            rating_avg: stats.get(&row.id).map(|s| s.0),
            rating_count: stats.get(&row.id).map(|s| s.1).unwrap_or(0),
            is_active: row.is_active,
        })
        .collect();

    Ok(Json(json!({ "ok": true, "count": books.len(), "books": books })))
}

pub async fn search_facets(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let rows = sqlx::query_as::<_, (String, String, i64)>(
        r#"SELECT e.key, v.value, count(*)::bigint
           FROM visible_books b
           CROSS JOIN LATERAL jsonb_each(b.metadata) AS e(key, val)
           CROSS JOIN LATERAL jsonb_array_elements_text(
             CASE WHEN jsonb_typeof(e.val) = 'array' THEN e.val ELSE jsonb_build_array(e.val) END
           ) AS v(value)
           WHERE jsonb_typeof(b.metadata) = 'object'
             AND jsonb_typeof(e.val) <> 'object'
             AND v.value <> ''
           GROUP BY 1, 2
           ORDER BY 1, 3 DESC"#,
    )
    .fetch_all(&state.pool)
    .await?;

    let catalog = sqlx::query_as::<_, (String, String, String, String, i32)>(
        "SELECT key, label, value_type, filter_mode, sort_order FROM metadata_fields",
    )
    .fetch_all(&state.pool)
    .await?;
    let meta: HashMap<String, (String, String, String, i32)> = catalog
        .into_iter()
        .map(|(key, label, value_type, filter_mode, order)| (key, (label, value_type, filter_mode, order)))
        .collect();

    let mut values: HashMap<String, Vec<Value>> = HashMap::new();
    for (key, value, count) in rows {
        values
            .entry(key)
            .or_default()
            .push(json!({ "value": value, "count": count }));
    }

    let mut order: Vec<(i32, String)> = meta
        .iter()
        .map(|(key, (_, _, _, order))| (*order, key.clone()))
        .collect();
    order.sort();

    let mut fields: Vec<Value> = Vec::new();
    for (_, key) in order {
        let Some(vals) = values.remove(&key) else { continue };
        let (label, value_type, filter_mode, _) = &meta[&key];
        fields.push(json!({
            "key": key,
            "label": label,
            "valueType": value_type,
            "filterMode": filter_mode,
            "values": vals.into_iter().take(200).collect::<Vec<_>>()
        }));
    }
    for (key, vals) in values {
        fields.push(json!({
            "key": key,
            "label": key,
            "valueType": "text",
            "filterMode": "facet",
            "values": vals.into_iter().take(200).collect::<Vec<_>>()
        }));
    }
    Ok(Json(json!({ "ok": true, "fields": fields })))
}

// ---------------------------------------------------------------- item metadata

#[derive(Deserialize)]
pub struct ItemQuery {
    kind: String,
    #[serde(default)]
    path: String,
}

pub async fn get_item(
    State(state): State<AppState>,
    Query(q): Query<ItemQuery>,
) -> Result<Json<Value>, ApiError> {
    let rel = sanitize_rel(&q.path)?;
    let body = match q.kind.as_str() {
        "folder" => {
            let (id, path, name, description, cover_path, cover_mtime, dominant_color, text_color, metadata, is_active) =
                sqlx::query_as::<_, (Uuid, String, String, Option<String>, Option<String>, Option<i64>, Option<String>, Option<String>, Value, bool)>(
                    "SELECT id, path, name, description, cover_path, cover_mtime, dominant_color, text_color, metadata, is_active
                     FROM folders WHERE path = $1",
                )
                .bind(&rel)
                .fetch_optional(&state.pool)
                .await?
                .ok_or_else(|| ApiError::not_found("item_not_found"))?;
            json!({
                "kind": "folder", "id": id, "path": path, "name": name,
                "description": description, "coverUrl": cover_url(cover_path.as_deref(), cover_mtime),
                "dominantColor": dominant_color, "textColor": text_color,
                "metadata": metadata, "isActive": is_active
            })
        }
        "book" => {
            let (id, path, title, description, cover_path, cover_mtime, dominant_color, text_color, format, size_bytes, metadata, is_active) =
                sqlx::query_as::<_, (Uuid, String, String, Option<String>, Option<String>, Option<i64>, Option<String>, Option<String>, Option<String>, Option<i64>, Value, bool)>(
                    "SELECT id, path, title, description, cover_path, cover_mtime, dominant_color, text_color, format, size_bytes, metadata, is_active
                     FROM books WHERE path = $1",
                )
                .bind(&rel)
                .fetch_optional(&state.pool)
                .await?
                .ok_or_else(|| ApiError::not_found("item_not_found"))?;
            json!({
                "kind": "book", "id": id, "path": path, "title": title,
                "description": description, "coverUrl": cover_url(cover_path.as_deref(), cover_mtime),
                "dominantColor": dominant_color, "textColor": text_color,
                "format": format, "sizeBytes": size_bytes,
                "metadata": metadata, "isActive": is_active
            })
        }
        _ => return Err(ApiError::bad("invalid_kind")),
    };
    Ok(Json(body))
}

#[derive(Deserialize)]
pub struct MetadataBody {
    kind: String,
    path: String,
    #[serde(default)]
    description: Option<String>,
    #[serde(default)]
    metadata: Option<Value>,
    #[serde(default)]
    remove: Option<Vec<String>>,
}

pub async fn update_metadata(
    State(state): State<AppState>,
    axum::Extension(user): axum::Extension<AuthUser>,
    headers: HeaderMap,
    Json(body): Json<MetadataBody>,
) -> Result<Json<Value>, ApiError> {
    let rel = sanitize_rel(&body.path)?;
    if rel.is_empty() {
        return Err(ApiError::bad("cannot_edit_root"));
    }
    let table = match body.kind.as_str() {
        "folder" => "folders",
        "book" => "books",
        _ => return Err(ApiError::bad("invalid_kind")),
    };

    let current: Option<Value> =
        sqlx::query_scalar(&format!("SELECT metadata FROM {table} WHERE path = $1"))
            .bind(&rel)
            .fetch_optional(&state.pool)
            .await?;
    let Some(mut metadata) = current else {
        return Err(ApiError::not_found("item_not_found"));
    };

    if let Some(Value::Object(patch)) = &body.metadata {
        let slot = metadata.as_object_mut().expect("metadata is object");
        for (key, value) in patch {
            if value.is_null() {
                slot.remove(key);
            } else {
                slot.insert(key.clone(), value.clone());
            }
        }
    }
    if let Some(remove) = &body.remove {
        let slot = metadata.as_object_mut().expect("metadata is object");
        for key in remove {
            slot.remove(key);
        }
    }

    sqlx::query(&format!(
        "UPDATE {table} SET metadata = $2, description = COALESCE($3, description) WHERE path = $1"
    ))
    .bind(&rel)
    .bind(&metadata)
    .bind(body.description.as_deref())
    .execute(&state.pool)
    .await?;

    if let Err(err) = crate::graph::rebuild(&state.pool).await {
        tracing::warn!("could not refresh knowledge graph: {err}");
    }

    crate::log::log(
        &state.pool,
        Some(user.id),
        Some(&user.username),
        "metadata_update",
        Some(&rel),
        json!({ "kind": body.kind, "metadata": metadata, "description": body.description }),
        Some(&client_ip(&headers)),
    )
    .await;

    Ok(Json(json!({ "ok": true, "metadata": metadata })))
}

// ---------------------------------------------------------------- activity

pub async fn activity(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let rows = sqlx::query_as::<_, (i64, Option<String>, String, Option<String>, Value, DateTime<Utc>)>(
        "SELECT id, username, action, target_path, detail, created_at
         FROM activity_log ORDER BY id DESC LIMIT 80",
    )
    .fetch_all(&state.pool)
    .await?;
    let items: Vec<Value> = rows
        .into_iter()
        .map(|(id, username, action, target_path, detail, created_at)| {
            json!({
                "id": id,
                "username": username,
                "action": action,
                "targetPath": target_path,
                "detail": detail,
                "createdAt": created_at
            })
        })
        .collect();
    Ok(Json(json!({ "ok": true, "items": items })))
}

// ---------------------------------------------------------------- metadata fields

pub async fn metadata_fields(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    let rows = sqlx::query_as::<_, (String, String, String, i32)>(
        "SELECT key, label, value_type, sort_order FROM metadata_fields ORDER BY sort_order, key",
    )
    .fetch_all(&state.pool)
    .await?;
    let fields: Vec<Value> = rows
        .into_iter()
        .map(|(key, label, value_type, sort_order)| {
            json!({ "key": key, "label": label, "valueType": value_type, "sortOrder": sort_order })
        })
        .collect();
    Ok(Json(json!({ "ok": true, "fields": fields })))
}

// ---------------------------------------------------------------- rescan

/// Reconcilia la DB con el disco: marca inactivo lo que ya no existe.
/// Se ejecuta al arrancar, cada 6 horas y al borrar desde el manager.
pub async fn rescan_all(state: &AppState) -> Result<(usize, usize, u64, u64), ApiError> {
    let root = state.cfg.books_root.clone();
    let (folders, books) = tokio::task::spawn_blocking(move || {
        let mut folders = Vec::new();
        let mut books = Vec::new();
        fn walk(
            dir: &FsPath,
            root: &FsPath,
            folders: &mut Vec<String>,
            books: &mut Vec<String>,
        ) {
            let Ok(rd) = std::fs::read_dir(dir) else {
                return;
            };
            for entry in rd.flatten() {
                let name = entry.file_name().to_string_lossy().to_string();
                if name.starts_with('.') {
                    continue;
                }
                let path = entry.path();
                let Ok(meta) = std::fs::metadata(&path) else {
                    continue;
                };
                if meta.is_dir() {
                    if let Some(rel) = rel_from_path(root, &path) {
                        folders.push(rel);
                    }
                    walk(&path, root, folders, books);
                } else if is_book(&name).is_some() {
                    if let Some(rel) = rel_from_path(root, &path) {
                        books.push(rel);
                    }
                }
            }
        }
        walk(&root, &root, &mut folders, &mut books);
        (folders, books)
    })
    .await?;

    let mut tx = state.pool.begin().await?;
    let hidden_folders = sqlx::query(
        "UPDATE folders SET is_present = false WHERE NOT (path = ANY($1::text[])) AND is_present",
    )
    .bind(&folders)
    .execute(&mut *tx)
    .await?
    .rows_affected();
    sqlx::query(
        "UPDATE folders SET is_present = true WHERE path = ANY($1::text[]) AND NOT is_present",
    )
    .bind(&folders)
    .execute(&mut *tx)
    .await?;
    let hidden_books = sqlx::query(
        "UPDATE books SET is_present = false WHERE NOT (path = ANY($1::text[])) AND is_present",
    )
    .bind(&books)
    .execute(&mut *tx)
    .await?
    .rows_affected();
    sqlx::query(
        "UPDATE books SET is_present = true WHERE path = ANY($1::text[]) AND NOT is_present",
    )
    .bind(&books)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok((folders.len(), books.len(), hidden_folders, hidden_books))
}

pub async fn rescan(
    State(state): State<AppState>,
    axum::Extension(user): axum::Extension<AuthUser>,
    headers: HeaderMap,
) -> Result<Json<Value>, ApiError> {
    if user.role != "admin" {
        return Err(ApiError::Forbidden("admin_required".into()));
    }
    let (folders, books, hidden_folders, hidden_books) = rescan_all(&state).await?;

    crate::log::log(
        &state.pool,
        Some(user.id),
        Some(&user.username),
        "rescan",
        None,
        json!({ "folders": folders, "books": books, "hidden_folders": hidden_folders, "hidden_books": hidden_books }),
        Some(&client_ip(&headers)),
    )
    .await;

    Ok(Json(json!({
        "ok": true,
        "folders": folders,
        "books": books,
        "hiddenFolders": hidden_folders,
        "hiddenBooks": hidden_books
    })))
}

// ---------------------------------------------------------------- book replacement

#[derive(Deserialize)]
pub struct ReplaceBookBody {
    old_path: String,
    new_path: String,
}

/// Moves a book row (and its comments/ratings) from old_path to new_path after
/// an in-place format conversion. If a row already exists for new_path, they
/// are merged.
pub async fn replace_book(
    State(state): State<AppState>,
    axum::Extension(user): axum::Extension<AuthUser>,
    headers: HeaderMap,
    Json(body): Json<ReplaceBookBody>,
) -> Result<Json<Value>, ApiError> {
    if user.role != "admin" {
        return Err(ApiError::Forbidden("admin_required".into()));
    }
    let old_path = sanitize_rel(&body.old_path)?;
    let new_path = sanitize_rel(&body.new_path)?;
    if old_path == new_path {
        return Err(ApiError::bad("same_path"));
    }

    let full = state.cfg.books_root.join(&new_path);
    let metadata = tokio::fs::metadata(&full)
        .await
        .map_err(|_| ApiError::not_found("new_file_not_found"))?;
    let format = FsPath::new(&new_path)
        .extension()
        .map(|ext| ext.to_string_lossy().to_lowercase());
    let folder_path = parent_rel(&new_path);
    let size_bytes = metadata.len() as i64;

    let mut tx = state.pool.begin().await?;
    let old_id: Option<Uuid> = sqlx::query_scalar("SELECT id FROM books WHERE path = $1")
        .bind(&old_path)
        .fetch_optional(&mut *tx)
        .await?;
    let Some(old_id) = old_id else {
        tx.commit().await?;
        return Ok(Json(json!({
            "ok": true, "moved": false, "reason": "old_not_found"
        })));
    };
    let new_id: Option<Uuid> = sqlx::query_scalar("SELECT id FROM books WHERE path = $1")
        .bind(&new_path)
        .fetch_optional(&mut *tx)
        .await?;

    let (book_id, merged) = if let Some(new_id) = new_id {
        sqlx::query(
            r#"UPDATE books n SET
                 description = COALESCE(n.description, o.description),
                 metadata = o.metadata || n.metadata,
                 cover_path = COALESCE(n.cover_path, o.cover_path),
                 cover_mtime = COALESCE(n.cover_mtime, o.cover_mtime),
                 dominant_color = COALESCE(n.dominant_color, o.dominant_color),
                 text_color = COALESCE(n.text_color, o.text_color)
               FROM books o
               WHERE n.id = $1 AND o.id = $2"#,
        )
        .bind(new_id)
        .bind(old_id)
        .execute(&mut *tx)
        .await?;
        sqlx::query("UPDATE book_comments SET book_id = $1 WHERE book_id = $2")
            .bind(new_id)
            .bind(old_id)
            .execute(&mut *tx)
            .await?;
        sqlx::query(
            "DELETE FROM book_ratings o USING book_ratings n
             WHERE o.book_id = $2 AND n.book_id = $1 AND o.user_id = n.user_id",
        )
        .bind(new_id)
        .bind(old_id)
        .execute(&mut *tx)
        .await?;
        sqlx::query("UPDATE book_ratings SET book_id = $1 WHERE book_id = $2")
            .bind(new_id)
            .bind(old_id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM books WHERE id = $1")
            .bind(old_id)
            .execute(&mut *tx)
            .await?;
        (new_id, true)
    } else {
        sqlx::query(
            "UPDATE books
             SET path = $2, folder_path = $3, format = $4, size_bytes = $5,
                 is_present = true, updated_at = now()
             WHERE id = $1",
        )
        .bind(old_id)
        .bind(&new_path)
        .bind(&folder_path)
        .bind(&format)
        .bind(size_bytes)
        .execute(&mut *tx)
        .await?;
        (old_id, false)
    };
    tx.commit().await?;

    crate::log::log(
        &state.pool,
        Some(user.id),
        Some(&user.username),
        "book_replace",
        Some(&old_path),
        json!({ "old": old_path, "new": new_path, "merged": merged, "book_id": book_id }),
        Some(&client_ip(&headers)),
    )
    .await;

    Ok(Json(json!({
        "ok": true,
        "moved": true,
        "merged": merged,
        "bookId": book_id
    })))
}

// ---------------------------------------------------------------- health

pub async fn health(State(state): State<AppState>) -> Response {
    let db_ok = sqlx::query_scalar::<_, i32>("SELECT 1")
        .fetch_one(&state.pool)
        .await
        .is_ok();
    let status = if db_ok {
        StatusCode::OK
    } else {
        StatusCode::SERVICE_UNAVAILABLE
    };
    (
        status,
        Json(json!({
            "ok": db_ok,
            "db": db_ok,
            "booksRoot": state.cfg.books_root.display().to_string()
        })),
    )
        .into_response()
}
