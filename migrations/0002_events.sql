CREATE TABLE IF NOT EXISTS venues(id TEXT PRIMARY KEY,name TEXT NOT NULL,address TEXT NOT NULL DEFAULT '',map_url TEXT NOT NULL DEFAULT '',active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY,venue_id TEXT NOT NULL REFERENCES venues(id),name TEXT NOT NULL,geometry_json TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS rooms_venue ON rooms(venue_id);
CREATE TABLE IF NOT EXISTS providers(id TEXT PRIMARY KEY,name TEXT NOT NULL,contact TEXT NOT NULL DEFAULT '',category TEXT NOT NULL DEFAULT '',active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS venue_providers(venue_id TEXT NOT NULL REFERENCES venues(id),provider_id TEXT NOT NULL REFERENCES providers(id),PRIMARY KEY(venue_id,provider_id));
CREATE TABLE IF NOT EXISTS furniture_catalogs(id TEXT PRIMARY KEY,venue_id TEXT NOT NULL UNIQUE REFERENCES venues(id),catalog_json TEXT NOT NULL,updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS event_plans(event_id TEXT PRIMARY KEY REFERENCES events(id),room_id TEXT REFERENCES rooms(id),snapshot_json TEXT NOT NULL,state_json TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL,updated_by TEXT NOT NULL REFERENCES users(id),is_demo INTEGER NOT NULL DEFAULT 0 CHECK(is_demo IN (0,1)));
CREATE INDEX IF NOT EXISTS events_owner ON events(owner_id);
CREATE INDEX IF NOT EXISTS members_user ON event_members(user_id);