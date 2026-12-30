-- Grup maliyet ve satış satırları. Birim fiyat saklanır; toplam, miktar ve grubun kişi sayısından hesaplanır.
CREATE TABLE IF NOT EXISTS rota_grp_services (
  id TEXT PRIMARY KEY NOT NULL,
  group_id INTEGER NOT NULL,
  rev TEXT NOT NULL,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  supplier TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL DEFAULT '',
  basis TEXT NOT NULL CHECK (basis IN ('person','group','unit')),
  qty INTEGER NOT NULL CHECK (qty > 0),
  cost INTEGER NOT NULL DEFAULT 0 CHECK (cost >= 0),
  cost_currency TEXT NOT NULL,
  sale INTEGER NOT NULL DEFAULT 0 CHECK (sale >= 0),
  sale_currency TEXT NOT NULL,
  turnover INTEGER NOT NULL DEFAULT 0 CHECK (turnover >= 0),
  guide_paid INTEGER NOT NULL DEFAULT 0 CHECK (guide_paid IN (0,1)),
  guide TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('planned','confirmed','cancelled','payable')),
  note TEXT NOT NULL DEFAULT '',
  source_key TEXT NOT NULL DEFAULT '',
  cost_invoice_id TEXT REFERENCES rota_acc_invoices(id),
  sale_invoice_id TEXT REFERENCES rota_acc_invoices(id),
  actor TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS rota_grp_services_group ON rota_grp_services(group_id);
CREATE UNIQUE INDEX IF NOT EXISTS rota_grp_services_source ON rota_grp_services(group_id, source_key) WHERE source_key <> '';
