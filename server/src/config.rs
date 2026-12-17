use anyhow::{Context, Result};
use std::path::PathBuf;

#[derive(Clone, Debug)]
pub struct Config {
    pub database_url: String,
    pub nai_usr_database_url: String,
    pub bind: String,
    pub books_root: PathBuf,
    pub web_dist: PathBuf,
    pub cookie_name: String,
    pub session_hours: i64,
    pub cookie_secure: Option<bool>,
    pub admin_user: String,
    pub admin_password: String,
    pub max_upload_bytes: usize,
}

impl Config {
    pub fn from_env() -> Result<Self> {        let _ = dotenvy::dotenv();

        let database_url = std::env::var("DATABASE_URL")
            .unwrap_or_else(|_| "postgresql:///nervy_books?host=/var/run/postgresql".into());
        let nai_usr_database_url = std::env::var("NAI_USR_DATABASE_URL")
            .unwrap_or_else(|_| "postgresql:///nai-usr?host=/var/run/postgresql".into());

        let books_root = PathBuf::from(
            std::env::var("BOOKS_ROOT").unwrap_or_else(|_| "../books".into()),
        );
        std::fs::create_dir_all(&books_root)
            .with_context(|| format!("creating BOOKS_ROOT at {}", books_root.display()))?;
        let books_root = books_root
            .canonicalize()
            .context("canonicalizing BOOKS_ROOT")?;

        let web_dist = PathBuf::from(
            std::env::var("WEB_DIST").unwrap_or_else(|_| "../web/dist".into()),
        );

        let cookie_secure = match std::env::var("COOKIE_SECURE").ok().as_deref() {
            Some("true") | Some("1") => Some(true),
            Some("false") | Some("0") => Some(false),
            _ => None,
        };

        Ok(Self {
            database_url,
            nai_usr_database_url,
            bind: std::env::var("BIND").unwrap_or_else(|_| "127.0.0.1:8787".into()),
            books_root,
            web_dist,
            cookie_name: std::env::var("COOKIE_NAME").unwrap_or_else(|_| "nvmgr".into()),
            session_hours: std::env::var("SESSION_HOURS")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(12),
            cookie_secure,
            admin_user: std::env::var("ADMIN_USER").unwrap_or_else(|_| "admin".into()),
            admin_password: std::env::var("ADMIN_PASSWORD")
                .unwrap_or_else(|_| "admin1234".into()),
            max_upload_bytes: std::env::var("MAX_UPLOAD_MB")
                .ok()
                .and_then(|v| v.parse::<usize>().ok())
                .unwrap_or(20)
                * 1024
                * 1024,
        })
    }
}

/// Hide the password before a database URL reaches logs or error messages.
pub fn redact_database_url(url: &str) -> String {
    if let Some((scheme, rest)) = url.split_once("://") {
        if let Some((credentials, tail)) = rest.split_once('@') {
            let user = credentials.split(':').next().unwrap_or("");
            return format!("{scheme}://{user}:****@{tail}");
        }
    }
    url.to_string()
}
