'use client';

import { create } from 'zustand';
import type { InvoiceType, PrintPaperFormat } from '@retail-erp/types';
import type { PosCartItem, PosCatalogProduct, PosSplitTender } from '../types/pos';

interface PosStoreState {
  items: PosCartItem[];
  customerId: string | null;
  customerName: string;
  invoiceType: InvoiceType;
  placeOfSupply: string;
  cartDiscountMinor: number;
  couponCode: string;
  paperFormat: PrintPaperFormat;
  tenders: PosSplitTender[];
  addItem: (product: PosCatalogProduct, quantity?: number) => void;
  updateQty: (variantId: string, quantity: number) => void;
  removeItem: (variantId: string) => void;
  setItemDiscount: (variantId: string, discountMinor: number) => void;
  setCustomer: (customerId: string | null, customerName: string) => void;
  setInvoiceType: (type: InvoiceType) => void;
  setPlaceOfSupply: (stateCode: string) => void;
  setCartDiscountMinor: (minor: number) => void;
  setCouponCode: (code: string) => void;
  setPaperFormat: (format: PrintPaperFormat) => void;
  setTenders: (tenders: PosSplitTender[]) => void;
  clearCart: () => void;
}

export const usePosCart = create<PosStoreState>((set) => ({
  items: [],
  customerId: null,
  customerName: 'Walk-in Customer',
  invoiceType: 'B2C',
  placeOfSupply: '27',
  cartDiscountMinor: 0,
  couponCode: '',
  paperFormat: '80mm',
  tenders: [{ id: 'cash-default', method: 'cash', amountMinor: 0 }],
  addItem: (product, quantity = 1) =>
    set((state) => {
      const existing = state.items.find((i) => i.variantId === product.variantId);
      if (existing) {
        return {
          items: state.items.map((i) =>
            i.variantId === product.variantId ? { ...i, quantity: i.quantity + quantity } : i,
          ),
        };
      }
      return {
        items: [...state.items, { ...product, quantity, manualDiscountMinor: 0 }],
      };
    }),
  updateQty: (variantId, quantity) =>
    set((state) => ({
      items:
        quantity <= 0
          ? state.items.filter((i) => i.variantId !== variantId)
          : state.items.map((i) => (i.variantId === variantId ? { ...i, quantity } : i)),
    })),
  removeItem: (variantId) =>
    set((state) => ({
      items: state.items.filter((i) => i.variantId !== variantId),
    })),
  setItemDiscount: (variantId, discountMinor) =>
    set((state) => ({
      items: state.items.map((i) =>
        i.variantId === variantId ? { ...i, manualDiscountMinor: Math.max(0, discountMinor) } : i,
      ),
    })),
  setCustomer: (customerId, customerName) => set({ customerId, customerName }),
  setInvoiceType: (invoiceType) => set({ invoiceType }),
  setPlaceOfSupply: (placeOfSupply) => set({ placeOfSupply }),
  setCartDiscountMinor: (cartDiscountMinor) => set({ cartDiscountMinor }),
  setCouponCode: (couponCode) => set({ couponCode }),
  setPaperFormat: (paperFormat) => set({ paperFormat }),
  setTenders: (tenders) => set({ tenders }),
  clearCart: () =>
    set({
      items: [],
      cartDiscountMinor: 0,
      couponCode: '',
      tenders: [{ id: 'cash-default', method: 'cash', amountMinor: 0 }],
    }),
}));
