import type { PrintPaperFormat } from '@retail-erp/types';

export interface ReceiptPrintPayload {
  companyName: string;
  gstin?: string | null;
  storeName: string;
  storeAddress?: string | null;
  invoiceNo: string;
  createdAt: string;
  customerName?: string | null;
  customerGstin?: string | null;
  items: Array<{
    name: string;
    sku: string;
    hsn?: string | null;
    qty: number;
    unitPriceMajor: string;
    discountMajor: string;
    taxMajor: string;
    lineTotalMajor: string;
  }>;
  subtotalMajor: string;
  discountMajor: string;
  cgstMajor: string;
  sgstMajor: string;
  igstMajor: string;
  roundOffMajor: string;
  grandTotalMajor: string;
  payments: Array<{ method: string; amountMajor: string }>;
}

export interface HardwareDeviceCapability {
  type: 'thermal_printer' | 'barcode_scanner' | 'cash_drawer' | 'weighing_scale' | 'edc_terminal';
  transport: 'USB' | 'Serial' | 'HID' | 'TCP';
  requiresPhysicalDeviceTesting: boolean;
  notes: string;
}

export const HARDWARE_CAPABILITIES: HardwareDeviceCapability[] = [
  {
    type: 'thermal_printer',
    transport: 'USB',
    requiresPhysicalDeviceTesting: true,
    notes: 'ESC/POS 58mm & 80mm byte commands generated; physical USB/Serial spooling requires attached thermal printer.',
  },
  {
    type: 'barcode_scanner',
    transport: 'HID',
    requiresPhysicalDeviceTesting: true,
    notes: 'Keyboard-wedge USB HID scanner supported in POS & Stock Audit; physical scanner timing testable with device.',
  },
  {
    type: 'cash_drawer',
    transport: 'Serial',
    requiresPhysicalDeviceTesting: true,
    notes: 'RJ11/RJ12 kick pulse via ESC/POS printer drawer command (ESC p 0 25 250).',
  },
  {
    type: 'weighing_scale',
    transport: 'Serial',
    requiresPhysicalDeviceTesting: true,
    notes: 'RS-232 serial weight frame parser stubbed; requires vendor-specific baud/protocol verification on site.',
  },
  {
    type: 'edc_terminal',
    transport: 'TCP',
    requiresPhysicalDeviceTesting: true,
    notes: 'Pine Labs / Worldline / Paytm / Razorpay / BharatPe EDC adapter protocol; physical terminal pairing required for LIVE mode.',
  },
];

export function buildCashDrawerKickCommand(): Uint8Array {
  // Standard ESC/POS command: ESC p m t1 t2
  return new Uint8Array([0x1b, 0x70, 0x00, 0x19, 0xfa]);
}

export function formatReceiptText(payload: ReceiptPrintPayload, width: 32 | 48 = 48): string {
  const hr = '-'.repeat(width);
  const center = (text: string) => {
    const trimmed = text.slice(0, width);
    const pad = Math.max(0, Math.floor((width - trimmed.length) / 2));
    return ' '.repeat(pad) + trimmed;
  };
  const lines: string[] = [
    center(payload.companyName),
    ...(payload.gstin ? [center(`GSTIN: ${payload.gstin}`)] : []),
    center(payload.storeName),
    hr,
    `Inv: ${payload.invoiceNo}`,
    `Date: ${payload.createdAt}`,
    ...(payload.customerName ? [`Customer: ${payload.customerName}`] : []),
    hr,
  ];

  for (const item of payload.items) {
    lines.push(`${item.name} (${item.sku})`);
    lines.push(`  ${item.qty} x ${item.unitPriceMajor} = ${item.lineTotalMajor}`);
  }

  lines.push(
    hr,
    `Subtotal:    ${payload.subtotalMajor}`,
    `Discount:    ${payload.discountMajor}`,
    `CGST:        ${payload.cgstMajor}`,
    `SGST:        ${payload.sgstMajor}`,
    `IGST:        ${payload.igstMajor}`,
    `Round Off:   ${payload.roundOffMajor}`,
    `GRAND TOTAL: ${payload.grandTotalMajor}`,
    hr,
    ...payload.payments.map((p) => `Paid (${p.method}): ${p.amountMajor}`),
    hr,
    center('Thank you for shopping with us!'),
  );
  return lines.join('\n');
}

export function buildPrintableInvoiceHtml(
  payload: ReceiptPrintPayload,
  format: PrintPaperFormat,
): string {
  const esc = (v: string) =>
    v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const maxWidth = format === '58mm' ? '58mm' : format === '80mm' ? '80mm' : '210mm';

  return `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${esc(payload.invoiceNo)}</title>
<style>
  @page { size: ${format === 'A4' ? 'A4' : `${maxWidth} auto`}; margin: ${format === 'A4' ? '12mm' : '3mm'}; }
  body { font-family: ${format === 'A4' ? 'Inter,sans-serif' : 'monospace'}; width: ${maxWidth}; margin: 0 auto; font-size: ${format === '58mm' ? '11px' : '12px'}; color: #0F172A; }
  .center { text-align: center; }
  table { width: 100%; border-collapse: collapse; margin: 8px 0; }
  th, td { border-bottom: 1px dashed #CBD5E1; padding: 4px 2px; text-align: left; }
  .right { text-align: right; }
</style></head><body>
  <div class="center"><strong>${esc(payload.companyName)}</strong><br/>${payload.gstin ? `GSTIN: ${esc(payload.gstin)}<br/>` : ''}${esc(payload.storeName)}</div>
  <hr/>
  <div>Invoice: <strong>${esc(payload.invoiceNo)}</strong></div>
  <div>Date: ${esc(payload.createdAt)}</div>
  ${payload.customerName ? `<div>Customer: ${esc(payload.customerName)}</div>` : ''}
  <table><thead><tr><th>Item</th><th class="right">Qty</th><th class="right">Total</th></tr></thead>
  <tbody>
    ${payload.items
      .map(
        (i) =>
          `<tr><td>${esc(i.name)}<br/><small>${esc(i.sku)}${i.hsn ? ` • HSN ${esc(i.hsn)}` : ''}</small></td><td class="right">${i.qty}</td><td class="right">${esc(i.lineTotalMajor)}</td></tr>`,
      )
      .join('')}
  </tbody></table>
  <table>
    <tr><td>Subtotal</td><td class="right">${esc(payload.subtotalMajor)}</td></tr>
    <tr><td>Discount</td><td class="right">${esc(payload.discountMajor)}</td></tr>
    <tr><td>CGST</td><td class="right">${esc(payload.cgstMajor)}</td></tr>
    <tr><td>SGST</td><td class="right">${esc(payload.sgstMajor)}</td></tr>
    <tr><td>IGST</td><td class="right">${esc(payload.igstMajor)}</td></tr>
    <tr><td><strong>Grand Total</strong></td><td class="right"><strong>${esc(payload.grandTotalMajor)}</strong></td></tr>
  </table>
  <div>${payload.payments.map((p) => `${esc(p.method.toUpperCase())}: ${esc(p.amountMajor)}`).join(' | ')}</div>
</body></html>`;
}
