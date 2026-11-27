CREATE TABLE IF NOT EXISTS auth_rate_limits (
    bucket_hash TEXT PRIMARY KEY,
    window_start INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0
);
