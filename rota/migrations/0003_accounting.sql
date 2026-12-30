-- Muhasebe: cariler, faturalar, ödemeler, tahsis, dekont, kayıttan düşme ve kurlar.
-- Tutarlar para biriminin en küçük birimiyle (kuruş, sent) tam sayı tutulur.
CREATE TABLE IF NOT EXISTS rota_acc_parties (
  id TEXT PRIMARY KEY NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('customer','vendor')),
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  tax_no TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  term_days INTEGER NOT NULL DEFAULT 30,
  note TEXT NOT NULL DEFAULT '',
  UNIQUE (side, name_key)
) STRICT;
CREATE TABLE IF NOT EXISTS rota_acc_counters (k TEXT PRIMARY KEY NOT NULL, n INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS rota_acc_invoices (
  id TEXT PRIMARY KEY NOT NULL,
  no TEXT NOT NULL UNIQUE,
  rev TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('customer','vendor')),
  party_id TEXT NOT NULL REFERENCES rota_acc_parties(id),
  group_id INTEGER,
  entry_id TEXT,
  external_no TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,
  due TEXT NOT NULL,
  currency TEXT NOT NULL,
  digits INTEGER NOT NULL,
  tax_mode TEXT NOT NULL CHECK (tax_mode IN ('included','excluded')),
  tax_bp INTEGER NOT NULL CHECK (tax_bp BETWEEN 0 AND 10000),
  tax_note TEXT NOT NULL DEFAULT '',
  subtotal INTEGER NOT NULL,
  tax INTEGER NOT NULL,
  total INTEGER NOT NULL CHECK (total > 0),
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('draft','confirmed','cancelled')),
  status_note TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS rota_acc_invoices_group ON rota_acc_invoices(group_id);
CREATE INDEX IF NOT EXISTS rota_acc_invoices_party ON rota_acc_invoices(party_id);
CREATE UNIQUE INDEX IF NOT EXISTS rota_acc_invoices_entry ON rota_acc_invoices(entry_id) WHERE entry_id IS NOT NULL AND status <> 'cancelled';
CREATE UNIQUE INDEX IF NOT EXISTS rota_acc_invoices_external ON rota_acc_invoices(party_id, external_no) WHERE side = 'vendor' AND external_no <> '' AND status <> 'cancelled';
CREATE TABLE IF NOT EXISTS rota_acc_lines (
  invoice_id TEXT NOT NULL REFERENCES rota_acc_invoices(id),
  pos INTEGER NOT NULL,
  item TEXT NOT NULL,
  category TEXT NOT NULL,
  account TEXT NOT NULL,
  qty INTEGER NOT NULL,
  price INTEGER NOT NULL,
  discount_bp INTEGER NOT NULL,
  total INTEGER NOT NULL,
  PRIMARY KEY (invoice_id, pos)
) STRICT;
CREATE TABLE IF NOT EXISTS rota_acc_payments (
  id TEXT PRIMARY KEY NOT NULL,
  no TEXT NOT NULL UNIQUE,
  side TEXT NOT NULL CHECK (side IN ('customer','vendor')),
  kind TEXT NOT NULL CHECK (kind IN ('payment','refund')),
  party_id TEXT NOT NULL REFERENCES rota_acc_parties(id),
  date TEXT NOT NULL,
  method TEXT NOT NULL,
  currency TEXT NOT NULL,
  digits INTEGER NOT NULL,
  minor INTEGER NOT NULL CHECK (minor > 0),
  note TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL,
  void_at TEXT, void_note TEXT, void_actor TEXT
) STRICT;
CREATE INDEX IF NOT EXISTS rota_acc_payments_party ON rota_acc_payments(party_id, currency);
CREATE TABLE IF NOT EXISTS rota_acc_allocations (
  id TEXT PRIMARY KEY NOT NULL,
  payment_id TEXT NOT NULL REFERENCES rota_acc_payments(id),
  invoice_id TEXT NOT NULL REFERENCES rota_acc_invoices(id),
  minor INTEGER NOT NULL CHECK (minor > 0),
  created_at TEXT NOT NULL,
  void_at TEXT
) STRICT;
CREATE INDEX IF NOT EXISTS rota_acc_allocations_payment ON rota_acc_allocations(payment_id);
CREATE INDEX IF NOT EXISTS rota_acc_allocations_invoice ON rota_acc_allocations(invoice_id);
CREATE TABLE IF NOT EXISTS rota_acc_credits (
  id TEXT PRIMARY KEY NOT NULL,
  no TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('credit','writeoff')),
  invoice_id TEXT NOT NULL REFERENCES rota_acc_invoices(id),
  date TEXT NOT NULL,
  minor INTEGER NOT NULL CHECK (minor > 0),
  reason TEXT NOT NULL,
  external_no TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('pending','confirmed','rejected','cancelled')),
  status_note TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL,
  decided_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS rota_acc_credits_invoice ON rota_acc_credits(invoice_id);
CREATE TABLE IF NOT EXISTS rota_acc_rates (
  date TEXT NOT NULL,
  currency TEXT NOT NULL,
  try_rate REAL NOT NULL CHECK (try_rate > 0),
  source TEXT NOT NULL,
  PRIMARY KEY (date, currency)
) STRICT;
CREATE TABLE IF NOT EXISTS rota_acc_settings (k TEXT PRIMARY KEY NOT NULL, v TEXT NOT NULL) STRICT;
-- A failed CHECK here aborts the whole batch. It always stays empty.
CREATE TABLE IF NOT EXISTS rota_acc_guard (ok INTEGER NOT NULL CHECK (ok = 1)) STRICT;
