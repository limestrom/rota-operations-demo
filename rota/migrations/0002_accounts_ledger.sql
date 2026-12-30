-- Aşama 1: kişisel hesaplar, oturumlar, grup finansı ve değişiklik geçmişi. rota_objects tablosuna dokunmaz.
CREATE TABLE IF NOT EXISTS rota_accounts (
  email TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  hash TEXT NOT NULL,
  must_change INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS rota_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL,
  stamp TEXT NOT NULL,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS rota_sessions_email ON rota_sessions(email);
CREATE TABLE IF NOT EXISTS rota_fin_entries (
  id TEXT PRIMARY KEY NOT NULL,
  group_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('income','expense','staff')),
  category TEXT NOT NULL,
  stage TEXT NOT NULL CHECK (stage IN ('planned','actual')),
  item TEXT NOT NULL,
  date TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL,
  minor INTEGER NOT NULL CHECK (minor > 0),
  digits INTEGER NOT NULL,
  draft TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL,
  added_at TEXT NOT NULL,
  void_id TEXT, void_note TEXT, void_at TEXT, void_actor TEXT
) STRICT;
CREATE INDEX IF NOT EXISTS rota_fin_entries_group ON rota_fin_entries(group_id);
CREATE UNIQUE INDEX IF NOT EXISTS rota_fin_entries_draft ON rota_fin_entries(group_id, draft) WHERE draft <> '' AND void_id IS NULL;
CREATE TABLE IF NOT EXISTS rota_fin_settlements (
  id TEXT PRIMARY KEY NOT NULL,
  entry_id TEXT NOT NULL REFERENCES rota_fin_entries(id),
  group_id INTEGER NOT NULL,
  currency TEXT NOT NULL,
  minor INTEGER NOT NULL CHECK (minor > 0),
  digits INTEGER NOT NULL,
  date TEXT NOT NULL,
  source TEXT NOT NULL,
  actor TEXT NOT NULL,
  added_at TEXT NOT NULL,
  void_id TEXT, void_note TEXT, void_at TEXT, void_actor TEXT
) STRICT;
CREATE INDEX IF NOT EXISTS rota_fin_settlements_group ON rota_fin_settlements(group_id);
CREATE INDEX IF NOT EXISTS rota_fin_settlements_entry ON rota_fin_settlements(entry_id);
CREATE TABLE IF NOT EXISTS rota_fin_counts (
  group_id INTEGER PRIMARY KEY NOT NULL,
  rev TEXT NOT NULL,
  pax INTEGER, balloon INTEGER,
  source TEXT NOT NULL,
  actor TEXT NOT NULL,
  added_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS rota_fin_imports (
  group_id INTEGER PRIMARY KEY NOT NULL,
  imported_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS rota_audit (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  area TEXT NOT NULL,
  group_id INTEGER,
  record_id TEXT NOT NULL DEFAULT '',
  event TEXT NOT NULL,
  actor TEXT NOT NULL,
  at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS rota_audit_area ON rota_audit(area, group_id);
