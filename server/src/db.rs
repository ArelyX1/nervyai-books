use crate::auth::hash_password;
use crate::config::{redact_database_url, Config};
use anyhow::{Context, Result};
use sqlx::PgPool;

const SCHEMA: &str = include_str!("../../db/schema.sql");

pub async fn connect(cfg: &Config) -> Result<PgPool> {
    connect_url(&cfg.database_url, 10).await
}

pub async fn connect_nai_usr(cfg: &Config) -> Result<PgPool> {
    connect_url(&cfg.nai_usr_database_url, 6).await
}

async fn connect_url(url: &str, max_connections: u32) -> Result<PgPool> {
    let pool = sqlx::postgres::PgPoolOptions::new()
        .max_connections(max_connections)
        .min_connections(1)
        .acquire_timeout(std::time::Duration::from_secs(8))
        .connect(url)
        .await
        .with_context(|| format!("connecting to {}", redact_database_url(url)))?;
    Ok(pool)
}

pub async fn bootstrap(pool: &PgPool, cfg: &Config) -> Result<()> {
    sqlx::raw_sql(SCHEMA)
        .execute(pool)
        .await
        .context("applying schema")?;

    let count: i64 = sqlx::query_scalar("SELECT count(*) FROM users")
        .fetch_one(pool)
        .await?;

    if count == 0 {
        let hash = hash_password(cfg.admin_password.clone())
            .await
            .map_err(|e| anyhow::anyhow!("{e:?}"))?;
        sqlx::query(
            r#"INSERT INTO users (username, password_hash, role, display_name)
               VALUES ($1, $2, 'admin', 'Administrator')
               ON CONFLICT (username) DO NOTHING"#,
        )
        .bind(&cfg.admin_user)
        .bind(hash)
        .execute(pool)
        .await?;
        tracing::info!(
            "seeded first admin user '{}' (password from ADMIN_PASSWORD, default 'admin1234')",
            cfg.admin_user
        );
    }

    // Usuario invitado (solo lectura, sin contraseña utilizable).
    sqlx::query(
        "INSERT INTO users (username, password_hash, role, display_name)
         VALUES ('guest', '!', 'guest', 'Guest')
         ON CONFLICT (username) DO NOTHING",
    )
    .execute(pool)
    .await?;

    // Base del grafo de conocimiento: se llena una vez desde los metadatos.
    let graph_nodes: i64 = sqlx::query_scalar("SELECT count(*) FROM knowledge_nodes")
        .fetch_one(pool)
        .await?;
    if graph_nodes == 0 {
        match crate::graph::rebuild(pool).await {
            Ok((nodes, edges)) => tracing::info!("knowledge graph: {nodes} nodes, {edges} edges"),
            Err(err) => tracing::warn!("could not build knowledge graph: {err}"),
        }
    }

    Ok(())
}
