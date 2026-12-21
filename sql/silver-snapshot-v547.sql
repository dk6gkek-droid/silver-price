-- Separate table only. Existing metal, copper and FX tables are not modified.
CREATE TABLE IF NOT EXISTS silver_snapshot_v547 (
 resource TEXT PRIMARY KEY CHECK(resource IN ('current','premium-actual','premium-estimate','longterm')),
 payload TEXT NOT NULL,
 asof INTEGER NOT NULL,
 fetched INTEGER NOT NULL,
 quality INTEGER NOT NULL DEFAULT 0
);

-- Cold refresh coordination; failure cooldown expires automatically.
CREATE TABLE IF NOT EXISTS silver_refresh_v547 (
 resource TEXT PRIMARY KEY CHECK(resource='longterm'),
 until_at INTEGER NOT NULL
);
