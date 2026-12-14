use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;

/// Escribe una entrada en activity_log. Nunca falla el request por un fallo de log.
pub async fn log(
    pool: &PgPool,
    user_id: Option<Uuid>,
    username: Option<&str>,
    action: &str,
    target_path: Option<&str>,
    detail: Value,
    ip: Option<&str>,
) {
    if let Err(err) = sqlx::query(
        r#"INSERT INTO activity_log (user_id, username, action, target_path, detail, ip)
           VALUES ($1, $2, $3, $4, $5, $6)"#,
    )
    .bind(user_id)
    .bind(username)
    .bind(action)
    .bind(target_path)
    .bind(detail)
    .bind(ip)
    .execute(pool)
    .await
    {
        tracing::warn!("could not write activity log: {err}");
    }
}
