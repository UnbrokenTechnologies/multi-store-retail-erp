const { contextBridge, ipcRenderer } = require('electron');

const ALLOWED_CHANNELS = new Set([
  'erp:get-device-info',
  'erp:offline-status',
  'erp:offline-save-bill',
  'erp:offline-list-outbox',
  'erp:offline-mark-synced',
  'erp:print-receipt',
  'erp:kick-cash-drawer',
]);

function safeInvoke(channel, payload) {
  if (!ALLOWED_CHANNELS.has(channel)) {
    return Promise.reject(new Error(`Blocked IPC channel: ${channel}`));
  }
  return ipcRenderer.invoke(channel, payload);
}

contextBridge.exposeInMainWorld('retailErpDesktop', {
  getDeviceInfo: () => safeInvoke('erp:get-device-info'),
  getOfflineStatus: () => safeInvoke('erp:offline-status'),
  saveOfflineBill: (bill) => safeInvoke('erp:offline-save-bill', bill),
  listOutbox: () => safeInvoke('erp:offline-list-outbox'),
  markSynced: (eventKey) => safeInvoke('erp:offline-mark-synced', { eventKey }),
  printReceipt: (receiptPayload) => safeInvoke('erp:print-receipt', receiptPayload),
  kickCashDrawer: () => safeInvoke('erp:kick-cash-drawer'),
});
