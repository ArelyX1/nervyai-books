use crate::config::Config;
use crate::error::ApiError;
use crate::state::{AppState, AuthUser};
use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use argon2::password_hash::{rand_core::OsRng, PasswordHasher, SaltString};
use argon2::Argon2;
use base64::{engine::general_purpose::STANDARD, Engine as _};
use axum::extract::State;
use axum::http::{header, HeaderMap, StatusCode};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Extension, Json, Router};
use chrono::{DateTime, Duration, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use uuid::Uuid;

const MAX_ATTEMPTS: i32 = 5;
const COOLDOWN_MS: i64 = 3 * 60 * 1000;
const WINDOW_MS: i64 = 3 * 60 * 1000;

// ------------------------------------------------------------------ password

pub async fn hash_password(password: String) -> Result<String, ApiError> {
    tokio::task::spawn_blocking(move || {
        let salt = SaltString::generate(&mut OsRng);
        Argon2::default()
            .hash_password(password.as_bytes(), &salt)
            .map(|h| h.to_string())
            .map_err(|e| ApiError::Internal(anyhow::anyhow!("hash password: {e}")))
    })
    .await?
}

/// nai-usr stores Argon2id(password, salt) -> AES-256-GCM ciphertext.
async fn verify_nai_password(
    encrypted: Vec<u8>,
    salt: String,
    password: String,
) -> Result<bool, ApiError> {
    tokio::task::spawn_blocking(move || {
        if encrypted.len() < 12 {
            return Ok::<bool, ApiError>(false);
        }
        let mut key = [0u8; 32];
        if Argon2::default()
            .hash_password_into(password.as_bytes(), salt.as_bytes(), &mut key)
            .is_err()
        {
            return Ok(false);
        }
        let cipher = Aes256Gcm::new_from_slice(&key)
            .map_err(|e| ApiError::Internal(anyhow::anyhow!("nai aes key: {e}")))?;
        let (nonce, ciphertext) = encrypted.split_at(12);
        let Ok(plaintext) = cipher.decrypt(Nonce::from_slice(nonce), ciphertext) else {
            return Ok(false);
        };
        Ok(plaintext == password.as_bytes())
    })
    .await?
}

/// Creates or updates the local shadow row used by sessions and activity_log.
async fn ensure_shadow_user(
    pool: &PgPool,
    nai_user_id: Uuid,
    username: &str,
    role: &str,
) -> Result<Uuid, sqlx::Error> {
    // The local username is synthetic to avoid colliding with the legacy
    // admin/guest rows. The real nai-usr username is kept in display_name.
    let shadow_username = format!("nai:{nai_user_id}");
    sqlx::query_scalar::<_, Uuid>(
        r#"INSERT INTO users
               (nai_user_id, username, password_hash, role, is_active, display_name)
           VALUES ($1, $2, '!', $3, true, $4)
           ON CONFLICT (nai_user_id) WHERE nai_user_id IS NOT NULL DO UPDATE
           SET role = EXCLUDED.role,
               is_active = true,
               display_name = EXCLUDED.display_name
           RETURNING id"#,
    )
    .bind(nai_user_id)
    .bind(shadow_username)
    .bind(role)
    .bind(username)
    .fetch_one(pool)
    .await
}

async fn mbooks_authorized(pool: &PgPool, user_id: Uuid) -> Result<bool, sqlx::Error> {
    sqlx::query_scalar::<_, bool>(
        r#"
        SELECT EXISTS (
            SELECT 1 FROM identity.user_account u
            WHERE u.id = $1 AND u.kind = 'papu'
        ) OR EXISTS (
            SELECT 1
            FROM access.user_role ur
            JOIN access.role r ON r.id = ur.role_id AND r.is_active
            LEFT JOIN access.app a ON a.id = ur.app_id
            LEFT JOIN access.app ra ON ra.id = r.app_id
            WHERE ur.user_id = $1
              AND ur.revoked_at IS NULL
              AND (ur.expires_at IS NULL OR ur.expires_at > now())
              AND (r.is_superuser OR r.rank <= 20)
              AND (a.code = 'mbooks' OR ra.code = 'mbooks'
                   OR (a.id IS NULL AND ra.id IS NULL))
        )
        "#,
    )
    .bind(user_id)
    .fetch_one(pool)
    .await
}

// ------------------------------------------------------------------ sessions

pub fn hash_token(token: &str) -> String {
    hex::encode(Sha256::digest(token.as_bytes()))
}

fn new_token() -> String {
    format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple())
}

fn cookie_value(headers: &HeaderMap, name: &str) -> Option<String> {
    let raw = headers.get(header::COOKIE)?.to_str().ok()?;
    for part in raw.split(';') {
        let part = part.trim();
        if let Some((k, v)) = part.split_once('=') {
            if k.trim() == name {
                return Some(v.trim().to_string());
            }
        }
    }
    None
}

fn is_secure(cfg: &Config, headers: &HeaderMap) -> bool {
    if let Some(v) = cfg.cookie_secure {
        return v;
    }
    headers
        .get("x-forwarded-proto")
        .and_then(|v| v.to_str().ok())
        .map(|v| v.split(',').next().unwrap_or("").trim() == "https")
        .unwrap_or(false)
}

fn session_cookie(cfg: &Config, headers: &HeaderMap, token: &str) -> String {
    let max_age = cfg.session_hours * 3600;
    let mut c = format!(
        "{}={}; Path=/; HttpOnly; SameSite=Lax; Max-Age={}",
        cfg.cookie_name, token, max_age
    );
    if is_secure(cfg, headers) {
        c.push_str("; Secure");
    }
    c
}

fn clear_cookie(cfg: &Config) -> String {
    format!(
        "{}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
        cfg.cookie_name
    )
}

pub fn client_ip(headers: &HeaderMap) -> String {
    headers
        .get("x-forwarded-for")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.split(',').next())
        .map(|v| v.trim().to_string())
        .or_else(|| {
            headers
                .get("x-real-ip")
                .and_then(|v| v.to_str().ok())
                .map(|v| v.trim().to_string())
        })
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| "local".to_string())
}

pub async fn current_user(pool: &PgPool, cfg: &Config, headers: &HeaderMap) -> Option<AuthUser> {
    let token = cookie_value(headers, &cfg.cookie_name)?;
    let token_hash = hash_token(&token);
    sqlx::query_as::<_, (Uuid, Option<Uuid>, String, String)>(
        r#"SELECT u.id, u.nai_user_id, coalesce(u.display_name, u.username), u.role
           FROM sessions s
           JOIN users u ON u.id = s.user_id
           WHERE s.token_hash = $1
             AND s.revoked_at IS NULL
             AND s.expires_at > now()
             AND u.is_active"#,
    )
    .bind(token_hash)
    .fetch_optional(pool)
    .await
    .ok()
    .flatten()
    .map(|(id, nai_user_id, username, role)| AuthUser {
        id,
        nai_user_id,
        username,
        role,
    })
}

/// HTTP Basic (usado por lectores OPDS como KyBook).
pub async fn basic_auth_user(
    pool: &PgPool,
    nai_pool: &PgPool,
    headers: &HeaderMap,
) -> Option<AuthUser> {
    let raw = headers.get(header::AUTHORIZATION)?.to_str().ok()?;
    let encoded = raw
        .strip_prefix("Basic ")
        .or_else(|| raw.strip_prefix("basic "))?;
    let decoded = STANDARD.decode(encoded.trim()).ok()?;
    let text = String::from_utf8(decoded).ok()?;
    let (username, password) = text.split_once(':')?;

    let (nai_id, db_username, kind, password_enc, password_salt, is_active) =
        sqlx::query_as::<_, (Uuid, String, String, Option<Vec<u8>>, Option<String>, bool)>(
            r#"SELECT id, username, kind, password_enc, password_salt, is_active
               FROM identity.user_account
               WHERE lower(username) = lower($1) OR lower(email) = lower($1)
               LIMIT 1"#,
        )
        .bind(username)
        .fetch_optional(nai_pool)
        .await
        .ok()??;

    if !is_active {
        return None;
    }
    let (enc, salt) = (password_enc?, password_salt?);
    if !verify_nai_password(enc, salt, password.to_string()).await.ok()? {
        return None;
    }

    let role = if kind == "papu" { "admin" } else { "member" };
    let local_id = ensure_shadow_user(pool, nai_id, &db_username, role)
        .await
        .ok()?;
    Some(AuthUser {
        id: local_id,
        nai_user_id: Some(nai_id),
        username: db_username,
        role: role.to_string(),
    })
}

pub async fn require_auth(
    State(state): State<AppState>,
    mut req: axum::extract::Request,
    next: Next,
) -> Response {
    let authenticated = match current_user(&state.pool, &state.cfg, req.headers()).await {
        Some(user) => Some(user),
        None => basic_auth_user(&state.pool, &state.nai_pool, req.headers()).await,
    };
    match authenticated {
        Some(user) => {
            let is_read = matches!(
                req.method(),
                &axum::http::Method::GET | &axum::http::Method::HEAD | &axum::http::Method::OPTIONS
            );
            let is_logout = req.uri().path().ends_with("/logout");
            if user.role == "guest" && !is_read && !is_logout {
                return (
                    StatusCode::FORBIDDEN,
                    Json(json!({ "ok": false, "error": "guest_read_only" })),
                )
                    .into_response();
            }
            req.extensions_mut().insert(user);
            next.run(req).await
        }
        None => (
            StatusCode::UNAUTHORIZED,
            [(
                header::WWW_AUTHENTICATE,
                "Basic realm=\"Nervy Books\"",
            )],
            Json(json!({ "ok": false, "error": "unauthorized" })),
        )
            .into_response(),
    }
}

// ------------------------------------------------------------------ login

#[derive(Deserialize)]
pub struct LoginBody {
    username: String,
    password: String,
    #[serde(default)]
    app: Option<String>,
}

struct AttemptRow {
    attempts: i32,
    first_at: DateTime<Utc>,
    blocked_until: Option<DateTime<Utc>>,
}

async fn load_attempt(pool: &PgPool, key: &str) -> Result<Option<AttemptRow>, sqlx::Error> {
    let row = sqlx::query_as::<_, (i32, DateTime<Utc>, Option<DateTime<Utc>>)>(
        "SELECT attempts, first_at, blocked_until FROM login_attempts WHERE key = $1",
    )
    .bind(key)
    .fetch_optional(pool)
    .await?;
    Ok(row.map(|(attempts, first_at, blocked_until)| AttemptRow {
        attempts,
        first_at,
        blocked_until,
    }))
}

async fn record_failure(pool: &PgPool, key: &str) -> Result<(i32, i64), sqlx::Error> {
    let now = Utc::now();
    let existing = load_attempt(pool, key).await?;
    let (attempts, first_at) = match existing {
        Some(row) if now - row.first_at < Duration::milliseconds(WINDOW_MS) => {
            (row.attempts + 1, row.first_at)
        }
        _ => (1, now),
    };
    let blocked_until = if attempts >= MAX_ATTEMPTS {
        Some(now + Duration::milliseconds(COOLDOWN_MS))
    } else {
        None
    };
    sqlx::query(
        r#"INSERT INTO login_attempts (key, attempts, first_at, blocked_until)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (key) DO UPDATE
           SET attempts = $2, first_at = $3, blocked_until = $4"#,
    )
    .bind(key)
    .bind(attempts)
    .bind(first_at)
    .bind(blocked_until)
    .execute(pool)
    .await?;
    let retry = blocked_until
        .map(|b| (b - now).num_milliseconds().max(0))
        .unwrap_or(0);
    Ok((attempts, retry))
}

pub async fn login(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<LoginBody>,
) -> Result<Response, ApiError> {
    let username = body.username.trim().to_string();
    let password = body.password;
    if username.is_empty() || password.is_empty() {
        return Err(ApiError::bad("missing_credentials"));
    }

    let ip = client_ip(&headers);
    let key = format!("{}::{}", ip, username.to_lowercase());
    let now = Utc::now();

    if let Some(row) = load_attempt(&state.pool, &key).await? {
        if let Some(blocked) = row.blocked_until {
            if blocked > now {
                let retry = (blocked - now).num_milliseconds();
                return Err(ApiError::TooMany("cooldown".into(), retry));
            }
        }
        if now - row.first_at >= Duration::milliseconds(WINDOW_MS)
            && row.blocked_until.map(|b| b <= now).unwrap_or(true)
        {
            sqlx::query("DELETE FROM login_attempts WHERE key = $1")
                .bind(&key)
                .execute(&state.pool)
                .await?;
        }
    }

    let app = body.app.as_deref().unwrap_or("books");

    let user = sqlx::query_as::<_, (Uuid, String, String, Option<Vec<u8>>, Option<String>, bool)>(
        r#"SELECT id, username, kind, password_enc, password_salt, is_active
           FROM identity.user_account
           WHERE lower(username) = lower($1) OR lower(email) = lower($1)
           LIMIT 1"#,
    )
    .bind(&username)
    .fetch_optional(&state.nai_pool)
    .await?;

    let Some((nai_id, db_username, kind, password_enc, password_salt, is_active)) = user else {
        let (remaining, retry) = record_failure(&state.pool, &key).await?;
        if retry > 0 {
            return Err(ApiError::TooMany("cooldown".into(), retry));
        }
        let _ = remaining;
        return Err(ApiError::Unauthorized);
    };

    let password_ok = match (password_enc, password_salt) {
        (Some(enc), Some(salt)) => verify_nai_password(enc, salt, password).await?,
        _ => false,
    };

    if !is_active || !password_ok {
        let (_attempts, retry) = record_failure(&state.pool, &key).await?;
        if retry > 0 {
            return Err(ApiError::TooMany("cooldown".into(), retry));
        }
        return Err(ApiError::Unauthorized);
    }

    let is_manager = mbooks_authorized(&state.nai_pool, nai_id)
        .await
        .unwrap_or(false);
    if app == "mbooks" && kind != "papu" && !is_manager {
        return Err(ApiError::Forbidden("admin_required".into()));
    }
    let local_role = if kind == "papu" || is_manager {
        "admin"
    } else {
        "member"
    };

    sqlx::query("DELETE FROM login_attempts WHERE key = $1")
        .bind(&key)
        .execute(&state.pool)
        .await?;
    sqlx::query("DELETE FROM sessions WHERE expires_at < now()")
        .execute(&state.pool)
        .await?;

    let id = ensure_shadow_user(&state.pool, nai_id, &db_username, local_role).await?;

    let token = new_token();
    let expires_at = now + Duration::hours(state.cfg.session_hours);
    let ua = headers
        .get(header::USER_AGENT)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");

    sqlx::query(
        r#"INSERT INTO sessions (token_hash, user_id, ip, user_agent, expires_at)
           VALUES ($1, $2, $3, $4, $5)"#,
    )
    .bind(hash_token(&token))
    .bind(id)
    .bind(&ip)
    .bind(ua)
    .bind(expires_at)
    .execute(&state.pool)
    .await?;

    crate::log::log(
        &state.pool,
        Some(id),
        Some(&db_username),
        "login",
        None,
        json!({ "role": local_role, "app": app, "kind": kind }),
        Some(&ip),
    )
    .await;

    let cookie = session_cookie(&state.cfg, &headers, &token);
    let body = json!({
        "ok": true,
        "user": { "username": db_username, "role": local_role, "kind": kind, "app": app }
    });
    Ok((
        StatusCode::OK,
        [(header::SET_COOKIE, cookie), (header::CONTENT_TYPE, "application/json".into())],
        body.to_string(),
    )
        .into_response())
}

/// Entra como invitado: sesión de solo lectura, sin cuenta.
pub async fn guest(State(state): State<AppState>, headers: HeaderMap) -> Result<Response, ApiError> {
    let (id, username, role) = sqlx::query_as::<_, (Uuid, String, String)>(
        "SELECT id, username, role FROM users WHERE username = 'guest' AND is_active",
    )
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| ApiError::not_found("guest_disabled"))?;

    sqlx::query("DELETE FROM sessions WHERE expires_at < now()")
        .execute(&state.pool)
        .await?;
    let token = new_token();
    let expires_at = Utc::now() + Duration::hours(state.cfg.session_hours);
    let ip = client_ip(&headers);
    sqlx::query(
        "INSERT INTO sessions (token_hash, user_id, ip, user_agent, expires_at)
         VALUES ($1, $2, $3, $4, $5)",
    )
    .bind(hash_token(&token))
    .bind(id)
    .bind(&ip)
    .bind(
        headers
            .get(header::USER_AGENT)
            .and_then(|v| v.to_str().ok())
            .unwrap_or(""),
    )
    .bind(expires_at)
    .execute(&state.pool)
    .await?;

    let cookie = session_cookie(&state.cfg, &headers, &token);
    let body = json!({ "ok": true, "user": { "username": username, "role": role } });
    Ok((
        StatusCode::OK,
        [
            (header::SET_COOKIE, cookie),
            (header::CONTENT_TYPE, "application/json".into()),
        ],
        body.to_string(),
    )
        .into_response())
}

pub async fn logout(
    State(state): State<AppState>,
    Extension(user): Extension<AuthUser>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    if let Some(token) = cookie_value(&headers, &state.cfg.cookie_name) {
        sqlx::query("UPDATE sessions SET revoked_at = now() WHERE token_hash = $1")
            .bind(hash_token(&token))
            .execute(&state.pool)
            .await?;
    }
    crate::log::log(
        &state.pool,
        Some(user.id),
        Some(&user.username),
        "logout",
        None,
        json!({}),
        Some(&client_ip(&headers)),
    )
    .await;

    Ok((
        StatusCode::OK,
        [
            (header::SET_COOKIE, clear_cookie(&state.cfg)),
            (header::CONTENT_TYPE, "application/json".into()),
        ],
        json!({ "ok": true }).to_string(),
    )
        .into_response())
}

pub async fn me(
    State(state): State<AppState>,
    Extension(user): Extension<AuthUser>,
) -> Json<Value> {
    let settings = sqlx::query_scalar::<_, Value>("SELECT value FROM settings WHERE key = 'library'")
        .fetch_optional(&state.pool)
        .await
        .ok()
        .flatten()
        .unwrap_or_else(|| json!({}));
    Json(json!({
        "ok": true,
        "user": {
            "id": user.id,
            "naiUserId": user.nai_user_id,
            "username": user.username,
            "role": user.role
        },
        "library": settings
    }))
}

// ------------------------------------------------------------------ users

fn ensure_admin(user: &AuthUser) -> Result<(), ApiError> {
    if user.role == "admin" {
        Ok(())
    } else {
        Err(ApiError::Forbidden("admin_required".into()))
    }
}

pub async fn list_users(
    State(state): State<AppState>,
    Extension(user): Extension<AuthUser>,
) -> Result<Json<Value>, ApiError> {
    ensure_admin(&user)?;
    let rows = sqlx::query_as::<_, (Uuid, String, String, String, bool, DateTime<Utc>)>(
        r#"
        SELECT u.id, u.username, coalesce(p.display_name, u.username),
               u.kind, u.is_active, u.created_at
        FROM identity.user_account u
        JOIN identity.person p ON p.id = u.person_id
        WHERE u.kind = 'papu'
           OR EXISTS (
                SELECT 1
                FROM access.user_role ur
                JOIN access.role r ON r.id = ur.role_id AND r.is_active
                LEFT JOIN access.app a ON a.id = ur.app_id
                LEFT JOIN access.app ra ON ra.id = r.app_id
                WHERE ur.user_id = u.id
                  AND ur.revoked_at IS NULL
                  AND (ur.expires_at IS NULL OR ur.expires_at > now())
                  AND (a.code = 'mbooks' OR ra.code = 'mbooks'
                       OR (a.id IS NULL AND ra.id IS NULL AND r.rank <= 20))
           )
        ORDER BY u.created_at ASC
        "#,
    )
    .fetch_all(&state.nai_pool)
    .await?;
    let users: Vec<Value> = rows
        .into_iter()
        .map(|(id, username, display_name, role, is_active, created_at)| {
            json!({
                "id": id,
                "username": username,
                "displayName": display_name,
                "role": role,
                "isActive": is_active,
                "createdAt": created_at
            })
        })
        .collect();
    Ok(Json(json!({ "ok": true, "users": users })))
}

pub fn public_routes() -> Router<AppState> {
    Router::new()
        .route("/login", post(login))
        .route("/guest", post(guest))
}

pub fn protected_routes() -> Router<AppState> {
    Router::new()
        .route("/logout", post(logout))
        .route("/me", get(me))
        // The manager's user module is read-only: identities live in nai-usr.
        .route("/users", get(list_users))
}

