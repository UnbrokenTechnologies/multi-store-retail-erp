import { formatInrFromMinor } from '@retail-erp/utils';

export function formatMoney(minor: number): string {
  return formatInrFromMinor(minor);
}
