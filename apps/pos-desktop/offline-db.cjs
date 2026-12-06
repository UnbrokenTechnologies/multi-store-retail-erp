const { mkdirSync } = require('node:fs');
const { dirname, resolve } = require('node:path');
const { DatabaseSync } = require('node:sqlite');

function openOfflineSqlite(dbPath = resolve(process.cwd(), 'data', 'pos-offline.sqlite')) {
  mkdirSync(dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS offline_catalog (
      variant_id TEXT PRIMARY KEY,
      sku TEXT NOT NULL,
      barcode TEXT,
      name TEXT NOT NULL,
      hsn TEXT,
      selling_price_minor INTEGER NOT NULL,
      tax_rate_percent REAL NOT NULL DEFAULT 0,
      tax_inclusive INTEGER NOT NULL DEFAULT 1,
      available_qty REAL NOT NULL DEFAULT 0,
      allocated_offline_qty REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS offline_outbox (
      event_key TEXT PRIMARY KEY,
      local_id TEXT NOT NULL,
      operation TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      attempts INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS offline_session (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      device_id TEXT NOT NULL,
      employee_id TEXT NOT NULL,
      company_id TEXT NOT NULL,
      location_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    );
  `);
  return db;
}

module.exports = { openOfflineSqlite };
