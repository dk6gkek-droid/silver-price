CREATE TABLE IF NOT EXISTS metal_fx_cache_v5313 (
 resource TEXT PRIMARY KEY CHECK(resource IN ('fx-history-365','fx-history-1826','fx-history-3652','fx-history-7305')),
 payload TEXT,
 due INTEGER NOT NULL DEFAULT 0,
 lock_until INTEGER NOT NULL DEFAULT 0,
 token TEXT NOT NULL DEFAULT '',
 diagnostic TEXT
);
INSERT OR IGNORE INTO metal_fx_cache_v5313(resource) VALUES
 ('fx-history-365'),('fx-history-1826'),('fx-history-3652'),('fx-history-7305');