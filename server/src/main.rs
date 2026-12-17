mod auth;
mod config;
mod db;
mod error;
mod graph;
mod library;
mod log;
mod opds;
mod social;
mod state;

use axum::extract::DefaultBodyLimit;
use axum::routing::{delete, get, patch, post, put};
use axum::Router;
use config::Config;
use state::AppState;
use std::sync::Arc;
use tower_http::services::{ServeDir, ServeFile};
use tower_http::trace::TraceLayer;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "nervy_books_server=info,tower_http=warn,sqlx=warn".into()),
        )
        .init();

    let cfg = Config::from_env()?;
    let pool = db::connect(&cfg).await?;
    let nai_pool = db::connect_nai_usr(&cfg).await?;
    db::bootstrap(&pool, &cfg).await?;

    tracing::info!("books root: {}", cfg.books_root.display());
    tracing::info!("web dist:   {}", cfg.web_dist.display());
    tracing::info!(
        "nai-usr db: {}",
        config::redact_database_url(&cfg.nai_usr_database_url)
    );

    let state = AppState {
        pool,
        nai_pool,
        cfg: Arc::new(cfg.clone()),
    };

    // Limpieza automática: reconcilia la DB con el disco al arrancar y cada 6h.
    {
        let state = state.clone();
        tokio::spawn(async move {
            loop {
                if let Err(err) = library::rescan_all(&state).await {
                    tracing::warn!("automatic rescan failed: {err:?}");
                }
                tokio::time::sleep(std::time::Duration::from_secs(6 * 60 * 60)).await;
            }
        });
    }

    let public_api = Router::new()
        .route("/health", get(library::health))
        .merge(auth::public_routes());

    let protected_api = Router::new()
        .merge(auth::protected_routes())
        .route("/library", get(library::library))
        .route("/search", get(library::search))
        .route("/search/facets", get(library::search_facets))
        .route("/graph/related", get(graph::related))
        .route("/graph/rebuild", post(graph::rebuild_route))
        .route("/media/{*path}", get(library::media))
        .route("/covers", post(library::upload_cover))
        .route("/rename", patch(library::rename))
        .route("/books/{id}", get(library::get_book))
        .route("/books/replace", post(library::replace_book))
        .route("/books/{id}/rating", put(library::rate_book))
        .route("/books/{id}/comments", get(social::list_comments).post(social::add_comment))
        .route("/books/{id}/related", get(social::related_books))
        .route("/comments/{id}", delete(social::delete_comment))
        .route("/visibility", patch(library::visibility))
        .route("/activity", get(library::activity))
        .route("/metadata-fields", get(library::metadata_fields))
        .route("/item", get(library::get_item))
        .route("/metadata", patch(library::update_metadata))
        .route("/rescan", post(library::rescan))
        .route_layer(axum::middleware::from_fn_with_state(
            state.clone(),
            auth::require_auth,
        ));

    let opds_routes = Router::new()
        .route("/opds", get(opds::opds_root))
        .route("/opds/", get(opds::opds_root))
        .route("/opds/folder/{*path}", get(opds::opds_folder));

    let api = Router::new()
        .nest("/api", public_api.merge(protected_api))
        .merge(opds_routes)
        .with_state(state);

    let mut app = api
        .layer(DefaultBodyLimit::max(cfg.max_upload_bytes))
        .layer(TraceLayer::new_for_http());

    let index = cfg.web_dist.join("index.html");
    if index.is_file() {
        let spa = ServeDir::new(&cfg.web_dist).fallback(ServeFile::new(&index));
        app = app.fallback_service(spa);
        tracing::info!("serving SPA from {}", cfg.web_dist.display());
    } else {
        tracing::warn!(
            "no SPA build at {} (run `npm run build` in web/)",
            index.display()
        );
        app = app.fallback(|| async {
            (
                axum::http::StatusCode::OK,
                axum::Json(serde_json::json!({
                    "ok": false,
                    "error": "frontend_not_built",
                    "hint": "cd web && npm install && npm run build"
                })),
            )
        });
    }

    let listener = tokio::net::TcpListener::bind(&cfg.bind).await?;
    tracing::info!("listening on http://{}", cfg.bind);
    axum::serve(listener, app).await?;
    Ok(())
}
