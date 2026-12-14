use crate::error::ApiError;
use crate::state::{AppState, AuthUser};
use axum::extract::{Query, State};
use axum::Json;
use serde_json::{json, Value};
use sqlx::PgPool;
use std::collections::HashMap;
use uuid::Uuid;

/// Reconstruye el grafo desde los metadatos: libro -> (clave, valor).
/// Las "claves" del grafo son dinámicas: cualquier campo de metadata crea nodos.
pub async fn rebuild(pool: &PgPool) -> Result<(i64, i64), sqlx::Error> {
    sqlx::query("DELETE FROM knowledge_edges")
        .execute(pool)
        .await?;

    let books = sqlx::query_as::<_, (String, Value)>(
        "SELECT path, metadata FROM books WHERE is_active",
    )
    .fetch_all(pool)
    .await?;

    let mut edges = 0i64;
    for (path, metadata) in books {
        let book = ensure_node(pool, "book", &path).await?;
        let Value::Object(map) = metadata else {
            continue;
        };
        for (key, value) in map {
            let items: Vec<String> = match value {
                Value::String(s) => vec![s],
                Value::Array(items) => items
                    .into_iter()
                    .filter_map(|v| match v {
                        Value::String(s) => Some(s),
                        Value::Number(n) => Some(n.to_string()),
                        Value::Bool(b) => Some(b.to_string()),
                        _ => None,
                    })
                    .collect(),
                Value::Number(n) => vec![n.to_string()],
                Value::Bool(b) => vec![b.to_string()],
                _ => Vec::new(),
            };
            for item in items {
                let item = item.trim();
                if item.is_empty() || item == "null" {
                    continue;
                }
                let target = ensure_node(pool, &key, item).await?;
                edges += sqlx::query(
                    "INSERT INTO knowledge_edges (source_id, relation, target_id)
                     VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
                )
                .bind(book)
                .bind(format!("has_{key}"))
                .bind(target)
                .execute(pool)
                .await?
                .rows_affected() as i64;
            }
        }
    }

    sqlx::query(
        "DELETE FROM knowledge_nodes n
         WHERE NOT EXISTS (
           SELECT 1 FROM knowledge_edges e WHERE e.source_id = n.id OR e.target_id = n.id
         )",
    )
    .execute(pool)
    .await?;

    let nodes: i64 = sqlx::query_scalar("SELECT count(*) FROM knowledge_nodes")
        .fetch_one(pool)
        .await?;
    Ok((nodes, edges))
}

async fn ensure_node(pool: &PgPool, kind: &str, label: &str) -> Result<Uuid, sqlx::Error> {
    sqlx::query_scalar(
        "INSERT INTO knowledge_nodes (kind, label) VALUES ($1, $2)
         ON CONFLICT (kind, label) DO UPDATE SET label = EXCLUDED.label
         RETURNING id",
    )
    .bind(kind)
    .bind(label)
    .fetch_one(pool)
    .await
}

pub async fn related(
    State(state): State<AppState>,
    Query(params): Query<HashMap<String, String>>,
) -> Result<Json<Value>, ApiError> {
    let kind = params.get("kind").cloned().unwrap_or_default();
    let label = params.get("label").cloned().unwrap_or_default();
    if kind.is_empty() || label.is_empty() {
        return Err(ApiError::bad("missing_kind_or_label"));
    }

    let rows = sqlx::query_as::<_, (String, String, i64)>(
        r#"SELECT n.kind, n.label, count(*)::bigint
           FROM knowledge_nodes start
           JOIN knowledge_edges e ON e.source_id = start.id OR e.target_id = start.id
           JOIN knowledge_nodes n ON n.id = CASE WHEN e.source_id = start.id THEN e.target_id ELSE e.source_id END
           WHERE start.kind = $1 AND lower(start.label) = lower($2)
           GROUP BY 1, 2
           ORDER BY 3 DESC, 2
           LIMIT 100"#,
    )
    .bind(&kind)
    .bind(&label)
    .fetch_all(&state.pool)
    .await?;

    let items: Vec<Value> = rows
        .into_iter()
        .map(|(kind, label, weight)| json!({ "kind": kind, "label": label, "weight": weight }))
        .collect();
    Ok(Json(json!({ "ok": true, "kind": kind, "label": label, "related": items })))
}

pub async fn rebuild_route(
    State(state): State<AppState>,
    axum::Extension(user): axum::Extension<AuthUser>,
) -> Result<Json<Value>, ApiError> {
    if user.role != "admin" {
        return Err(ApiError::Forbidden("admin_required".into()));
    }
    let (nodes, edges) = rebuild(&state.pool).await?;
    Ok(Json(json!({ "ok": true, "nodes": nodes, "edges": edges })))
}
