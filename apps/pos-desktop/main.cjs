const { app, BrowserWindow, ipcMain, session } = require('electron');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { openOfflineSqlite } = require('./offline-db.cjs');

const POS_URL = process.env.POS_DESKTOP_URL || 'http://localhost:3000';
const ALLOWED_ORIGIN = new URL(POS_URL).origin;
const KIOSK_MODE = process.env.POS_KIOSK === 'true';

let offlineDb;

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    fullscreen: KIOSK_MODE,
    kiosk: KIOSK_MODE,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  // Enforce restricted navigation to approved POS origin only
  win.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      const origin = new URL(targetUrl).origin;
      if (origin !== ALLOWED_ORIGIN) {
        event.preventDefault();
      }
    } catch {
      event.preventDefault();
    }
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  win.loadURL(POS_URL);
  return win;
}

function registerIpcHandlers() {
  ipcMain.handle('erp:get-device-info', () => ({
    platform: process.platform,
    arch: process.arch,
    electronVersion: process.versions.electron,
    kioskMode: KIOSK_MODE,
    offlineDbReady: Boolean(offlineDb),
  }));

  ipcMain.handle('erp:offline-status', () => {
    const row = offlineDb
      .prepare("SELECT COUNT(*) as pending FROM offline_outbox WHERE status IN ('queued','failed')")
      .get();
    return { pendingCount: row ? row.pending : 0 };
  });

  ipcMain.handle('erp:offline-save-bill', (_event, bill) => {
    if (!bill || typeof bill !== 'object' || !Array.isArray(bill.items) || bill.items.length === 0) {
      throw new Error('Invalid offline bill payload');
    }
    const payments = Array.isArray(bill.payments) ? bill.payments : [];
    if (payments.some((p) => p.method !== 'cash')) {
      throw new Error('Offline desktop billing only permits cash payments');
    }
    const eventKey = bill.eventKey || `offline:${randomUUID()}`;
    const localId = bill.localId || randomUUID();
    offlineDb
      .prepare(
        'INSERT OR IGNORE INTO offline_outbox(event_key, local_id, operation, payload_json, status) VALUES(?,?,?,?,?)',
      )
      .run(eventKey, localId, 'offline_cash_sale', JSON.stringify(bill), 'queued');
    return { ok: true, eventKey, localId };
  });

  ipcMain.handle('erp:offline-list-outbox', () => {
    return offlineDb
      .prepare('SELECT event_key, local_id, operation, payload_json, status, attempts, error_message, created_at FROM offline_outbox ORDER BY created_at DESC LIMIT 100')
      .all();
  });

  ipcMain.handle('erp:offline-mark-synced', (_event, args) => {
    if (!args || typeof args.eventKey !== 'string') {
      throw new Error('eventKey is required');
    }
    offlineDb.prepare("UPDATE offline_outbox SET status = 'synced' WHERE event_key = ?").run(args.eventKey);
    return { ok: true };
  });

  ipcMain.handle('erp:print-receipt', (_event, receiptPayload) => {
    if (!receiptPayload || typeof receiptPayload !== 'object') {
      throw new Error('Invalid receipt payload');
    }
    // Thermal printer physical spooling requires attached ESC/POS USB/Serial device
    return {
      queued: true,
      requiresPhysicalPrinter: true,
      invoiceNo: receiptPayload.invoiceNo || null,
    };
  });

  ipcMain.handle('erp:kick-cash-drawer', () => {
    // ESC p 0 25 250 pulse sequence
    return {
      commandHex: '1b700019fa',
      requiresPhysicalDrawer: true,
    };
  });
}

app.whenReady().then(() => {
  const userDataDb = path.join(app.getPath('userData'), 'pos-offline.sqlite');
  offlineDb = openOfflineSqlite(userDataDb);

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self' http://localhost:* https://*.supabase.co; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self' http://localhost:* https://*.supabase.co wss://*.supabase.co;",
        ],
      },
    });
  });

  registerIpcHandlers();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
