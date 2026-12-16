CREATE TABLE IF NOT EXISTS copper_gate_v1 (
 id INTEGER PRIMARY KEY CHECK(id=1),
 month TEXT NOT NULL DEFAULT '',
 used INTEGER NOT NULL DEFAULT 0 CHECK(used>=0),
 lock_token TEXT NOT NULL DEFAULT '',
 lock_until INTEGER NOT NULL DEFAULT 0,
 cooldown_until INTEGER NOT NULL DEFAULT 0,
 spot_due INTEGER NOT NULL DEFAULT 0,
 spot_json TEXT,
 spot_http INTEGER,
 spot_state TEXT NOT NULL DEFAULT 'pending',
 history_due INTEGER NOT NULL DEFAULT 0,
 history_json TEXT,
 history_http INTEGER,
 history_state TEXT NOT NULL DEFAULT 'pending'
);
INSERT OR IGNORE INTO copper_gate_v1(id) VALUES(1);