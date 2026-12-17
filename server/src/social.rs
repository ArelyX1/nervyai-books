use crate::auth::client_ip;
use crate::error::ApiError;
use crate::library::cover_url;
use crate::state::{AppState, AuthUser};
use axum::extract::{Path, State};
use axum::http::HeaderMap;
use axum::Json;
use chrono::{DateTime, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

#[derive(Deserialize)]
pub struct CommentBody {
    body: String,
    #[serde(default, rename = "parentId")]
    parent_id: Option<Uuid>,
}

pub async fn list_comments(
    State(state): State<AppState>,
    Path(book_id): Path<Uuid>,
) -> Result<Json<Value>, ApiError> {
    let rows = sqlx::query_as::<_, (Uuid, Option<Uuid>, String, DateTime<Utc>, String, Uuid, i32)>(
        "SELECT c.id, c.parent_id, c.body, c.created_at, coalesce(u.display_name, u.username), c.user_id, c.depth
         FROM book_comments c
         JOIN users u ON u.id = c.user_id
         WHERE c.book_id = $1
         ORDER BY c.path ASC NULLS LAST, c.created_at ASC",
    )
    .bind(book_id)
    .fetch_all(&state.pool)
    .await?;

    let comments: Vec<Value> = rows
        .into_iter()
        .map(|(id, parent_id, body, created_at, username, user_id, depth)| {
            json!({
                "id": id,
                "parentId": parent_id,
                "body": body,
                "createdAt": created_at,
                "username": username,
                "userId": user_id,
                "depth": depth
            })
        })
        .collect();

    Ok(Json(json!({ "ok": true, "comments": comments })))
}

pub async fn add_comment(
    State(state): State<AppState>,
    axum::Extension(user): axum::Extension<AuthUser>,
    headers: HeaderMap,
    Path(book_id): Path<Uuid>,
    Json(payload): Json<CommentBody>,
) -> Result<Json<Value>, ApiError> {
    let body = payload.body.trim().to_string();
    if body.is_empty() {
        return Err(ApiError::bad("empty_comment"));
    }
    if body.chars().count() > 4000 {
        return Err(ApiError::bad("comment_too_long"));
    }

    let book_path = sqlx::query_scalar::<_, String>("SELECT path FROM books WHERE id = $1")
        .bind(book_id)
        .fetch_optional(&state.pool)
        .await?
        .ok_or_else(|| ApiError::not_found("book_not_found"))?;

    if let Some(parent) = payload.parent_id {
        let valid: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM book_comments WHERE id = $1 AND book_id = $2)",
        )
        .bind(parent)
        .bind(book_id)
        .fetch_one(&state.pool)
        .await?;
        if !valid {
            return Err(ApiError::bad("invalid_parent"));
        }
    }

    let id = Uuid::new_v4();
    sqlx::query(
        "INSERT INTO book_comments (id, book_id, user_id, parent_id, body)
         VALUES ($1, $2, $3, $4, $5)",
    )
    .bind(id)
    .bind(book_id)
    .bind(user.id)
    .bind(payload.parent_id)
    .bind(&body)
    .execute(&state.pool)
    .await?;

    crate::log::log(
        &state.pool,
        Some(user.id),
        Some(&user.username),
        "comment",
        Some(&book_path),
        json!({ "comment_id": id, "parent_id": payload.parent_id }),
        Some(&client_ip(&headers)),
    )
    .await;

    Ok(Json(json!({
        "ok": true,
        "comment": {
            "id": id,
            "parentId": payload.parent_id,
            "body": body,
            "username": user.username,
            "userId": user.id,
            "createdAt": Utc::now()
        }
    })))
}

pub async fn delete_comment(
    State(state): State<AppState>,
    axum::Extension(user): axum::Extension<AuthUser>,
    Path(id): Path<Uuid>,
) -> Result<Json<Value>, ApiError> {
    let owner = sqlx::query_scalar::<_, Uuid>("SELECT user_id FROM book_comments WHERE id = $1")
        .bind(id)
        .fetch_optional(&state.pool)
        .await?
        .ok_or_else(|| ApiError::not_found("comment_not_found"))?;

    if owner != user.id && user.role != "admin" {
        return Err(ApiError::Forbidden("not_comment_owner".into()));
    }

    sqlx::query("DELETE FROM book_comments WHERE id = $1")
        .bind(id)
        .execute(&state.pool)
        .await?;
    Ok(Json(json!({ "ok": true })))
}

/// Libros recomendados usando el grafo: comparten autor, área, keywords, serie…
pub async fn related_books(
    State(state): State<AppState>,
    Path(book_id): Path<Uuid>,
) -> Result<Json<Value>, ApiError> {
    let path = sqlx::query_scalar::<_, String>("SELECT path FROM books WHERE id = $1")
        .bind(book_id)
        .fetch_optional(&state.pool)
        .await?
        .ok_or_else(|| ApiError::not_found("book_not_found"))?;

    let rows = sqlx::query_as::<_, (Uuid, String, String, Option<String>, Option<i64>, i64)>(
        r#"WITH start AS (
             SELECT id FROM knowledge_nodes WHERE kind = 'book' AND label = $1
           ), entities AS (
             SELECT e.target_id AS id FROM knowledge_edges e JOIN start s ON e.source_id = s.id
             UNION
             SELECT e.source_id FROM knowledge_edges e JOIN start s ON e.target_id = s.id
           ), other_books AS (
             SELECT e.source_id AS book_node
             FROM knowledge_edges e JOIN entities en ON en.id = e.target_id
             UNION ALL
             SELECT e.target_id
             FROM knowledge_edges e JOIN entities en ON en.id = e.source_id
           )
           SELECT b.id, b.path, b.title, b.cover_path, b.cover_mtime, count(*)::bigint AS weight
           FROM other_books ob
           JOIN knowledge_nodes n ON n.id = ob.book_node AND n.kind = 'book'
           JOIN books b ON b.path = n.label AND b.is_active AND b.is_present
           WHERE b.path <> $1
           GROUP BY b.id, b.path, b.title, b.cover_path, b.cover_mtime
           ORDER BY weight DESC, lower(b.title)
           LIMIT 8"#,
    )
    .bind(&path)
    .fetch_all(&state.pool)
    .await?;

    let books: Vec<Value> = rows
        .into_iter()
        .map(|(id, path, title, cover, mtime, weight)| {
            json!({
                "id": id,
                "path": path,
                "title": title,
                "coverUrl": cover_url(cover.as_deref(), mtime),
                "weight": weight
            })
        })
        .collect();

    Ok(Json(json!({ "ok": true, "books": books })))
}
