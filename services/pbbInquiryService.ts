import { auth } from './firebaseConfig';

export interface PpobConfigStatus {
  configured: boolean;
  testingMode: boolean;
  configuredSku: string;
  hasCustomBaseUrl: boolean;
  usernamePreview: string;
}

export interface PpobSkuItem {
  productName: string;
  skuCode: string;
  category: string;
  brand: string;
  adminFee: number;
  commission: number;
  buyerActive: boolean;
  sellerActive: boolean;
  desc?: string;
}

export interface PbbInquiryResult {
  ok: boolean;
  configured: boolean;
  billStatus: 'unpaid' | 'paid_or_unavailable' | 'error';
  rc?: string;
  message: string;
  nop: string;
  year: string;
  skuUsed?: string;
  refId?: string;
  taxpayerName?: string;
  period?: string;
  billAmount?: number;
  adminFee?: number;
  penalty?: number;
  totalAmount?: number;
  testingMode?: boolean;
}

async function callPbbInquiryApi<T>(body: Record<string, any>): Promise<T> {
  const token = auth?.currentUser ? await auth.currentUser.getIdToken().catch(() => null) : null;
  if (!token) {
    throw new Error('Sesi login admin tidak ditemukan. Silakan login ulang sebagai Admin RT.');
  }

  const res = await fetch('/api/pbb/inquiry', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(body)
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || data?.message || `Request gagal (HTTP ${res.status})`);
  }
  return data as T;
}

export function getPpobStatus(): Promise<PpobConfigStatus> {
  return callPbbInquiryApi<PpobConfigStatus>({ action: 'status' });
}

export function fetchPpobPbbSkus(forceRefresh = false): Promise<{
  ok: boolean;
  configured: boolean;
  items: PpobSkuItem[];
  recommendedSku: string;
  message?: string;
}> {
  return callPbbInquiryApi({ action: 'pricelist', forceRefresh });
}

export function inquirePbbByNop(params: {
  nop: string;
  year: string;
  skuCode?: string;
}): Promise<PbbInquiryResult> {
  return callPbbInquiryApi<PbbInquiryResult>({ action: 'inquiry', ...params });
}
