use crate::config::Config;
use sqlx::PgPool;
use std::sync::Arc;
use uuid::Uuid;

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub nai_pool: PgPool,
    pub cfg: Arc<Config>,
}

#[derive(Clone, Debug)]
pub struct AuthUser {
    pub id: Uuid,
    pub nai_user_id: Option<Uuid>,
    pub username: String,
    pub role: String,
}
