CREATE TABLE IF NOT EXISTS metal_cache_v531 (
 resource TEXT PRIMARY KEY CHECK(resource IN ('history-XAU','history-XPT','history-XPD','spot-XAU','spot-XPT','spot-XPD','fx-usd-krw')),
 payload TEXT,
 due INTEGER NOT NULL DEFAULT 0,
 lock_until INTEGER NOT NULL DEFAULT 0,
 token TEXT NOT NULL DEFAULT '',
 diagnostic TEXT
);
INSERT OR IGNORE INTO metal_cache_v531(resource) VALUES
 ('history-XAU'),('history-XPT'),('history-XPD'),
 ('spot-XAU'),('spot-XPT'),('spot-XPD'),('fx-usd-krw');