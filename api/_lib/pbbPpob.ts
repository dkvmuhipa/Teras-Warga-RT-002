import crypto from 'crypto';

export interface DigiflazzConfig {
  username: string;
  apiKey: string;
  skuCode: string;
  baseUrl: string;
  testing: boolean;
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

export interface PbbInquiryResponse {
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

const TEST_NOPS = new Set([
  '329801092375999991',
  '329801092375999992',
  '329801092375999993',
  '329801092375999994'
]);

let cachedPaluSku: { sku: string; expiresAt: number } | null = null;
let cachedPbbList: { items: PpobSkuItem[]; expiresAt: number } | null = null;

export function getDigiflazzConfig(): DigiflazzConfig {
  return {
    username: (process.env.DIGIFLAZZ_USERNAME || '').trim(),
    apiKey: (process.env.DIGIFLAZZ_API_KEY || '').trim(),
    skuCode: (process.env.DIGIFLAZZ_PBB_SKU || '').trim(),
    baseUrl: (process.env.DIGIFLAZZ_BASE_URL || 'https://api.digiflazz.com/v1').replace(/\/+$/, ''),
    testing: String(process.env.DIGIFLAZZ_TESTING || '').toLowerCase() === 'true'
  };
}

export function getPublicPpobStatus() {
  const cfg = getDigiflazzConfig();
  return {
    configured: Boolean(cfg.username && cfg.apiKey),
    testingMode: cfg.testing,
    configuredSku: cfg.skuCode || cachedPaluSku?.sku || '',
    hasCustomBaseUrl: cfg.baseUrl !== 'https://api.digiflazz.com/v1',
    usernamePreview: cfg.username
      ? `${cfg.username.slice(0, 3)}***${cfg.username.length > 4 ? cfg.username.slice(-2) : ''}`
      : ''
  };
}

function md5(input: string): string {
  return crypto.createHash('md5').update(input).digest('hex');
}

async function postDigiflazz<T>(url: string, body: Record<string, any>, timeoutMs = 15000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    const data = await res.json().catch(() => null);
    if (!data) {
      throw new Error(`Digiflazz HTTP ${res.status}: Respons tidak valid`);
    }
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchDigiflazzPbbSkus(forceRefresh = false): Promise<{
  ok: boolean;
  configured: boolean;
  items: PpobSkuItem[];
  recommendedSku: string;
  message?: string;
}> {
  const cfg = getDigiflazzConfig();
  if (!cfg.username || !cfg.apiKey) {
    return {
      ok: false,
      configured: false,
      items: [],
      recommendedSku: '',
      message: 'DIGIFLAZZ_USERNAME dan DIGIFLAZZ_API_KEY belum diisi di environment server.'
    };
  }

  if (!forceRefresh && cachedPbbList && Date.now() < cachedPbbList.expiresAt) {
    const paluMatch = findRecommendedPaluSku(cachedPbbList.items);
    return {
      ok: true,
      configured: true,
      items: cachedPbbList.items,
      recommendedSku: cfg.skuCode || paluMatch
    };
  }

  const sign = md5(`${cfg.username}${cfg.apiKey}pricelist`);
  const payload = await postDigiflazz<{ data?: any[] | { rc?: string; message?: string } }>(
    `${cfg.baseUrl}/price-list`,
    {
      cmd: 'pasca',
      username: cfg.username,
      sign
    }
  );

  if (!Array.isArray(payload?.data)) {
    const errMsg = (payload?.data as any)?.message || 'Gagal mengambil daftar produk pascabayar dari Digiflazz.';
    return {
      ok: false,
      configured: true,
      items: [],
      recommendedSku: cfg.skuCode || '',
      message: errMsg
    };
  }

  const pbbItems: PpobSkuItem[] = payload.data
    .filter((item: any) => {
      const cat = String(item.category || '').toUpperCase();
      const brand = String(item.brand || '').toUpperCase();
      const name = String(item.product_name || '').toUpperCase();
      return cat.includes('PBB') || brand.includes('PBB') || name.includes('PBB');
    })
    .map((item: any) => ({
      productName: String(item.product_name || ''),
      skuCode: String(item.buyer_sku_code || ''),
      category: String(item.category || ''),
      brand: String(item.brand || ''),
      adminFee: Number(item.admin || 0),
      commission: Number(item.commission || 0),
      buyerActive: Boolean(item.buyer_product_status),
      sellerActive: Boolean(item.seller_product_status),
      desc: String(item.desc || '')
    }))
    .sort((a, b) => {
      const aPalu = /palu|sulteng/i.test(`${a.productName} ${a.skuCode} ${a.brand}`) ? 0 : 1;
      const bPalu = /palu|sulteng/i.test(`${b.productName} ${b.skuCode} ${b.brand}`) ? 0 : 1;
      if (aPalu !== bPalu) return aPalu - bPalu;
      return a.productName.localeCompare(b.productName);
    });

  cachedPbbList = {
    items: pbbItems,
    expiresAt: Date.now() + 15 * 60 * 1000
  };

  const recommended = findRecommendedPaluSku(pbbItems);
  if (recommended) {
    cachedPaluSku = { sku: recommended, expiresAt: Date.now() + 15 * 60 * 1000 };
  }

  return {
    ok: true,
    configured: true,
    items: pbbItems,
    recommendedSku: cfg.skuCode || recommended
  };
}

function findRecommendedPaluSku(items: PpobSkuItem[]): string {
  const activePalu = items.find(
    i => i.buyerActive && i.sellerActive && /palu/i.test(`${i.productName} ${i.skuCode} ${i.brand}`)
  );
  if (activePalu) return activePalu.skuCode;
  const anyPalu = items.find(i => /palu/i.test(`${i.productName} ${i.skuCode} ${i.brand}`));
  return anyPalu ? anyPalu.skuCode : '';
}

function extractPenalty(desc: any): number {
  if (!desc || typeof desc !== 'object') return 0;
  if (typeof desc.denda === 'number' || typeof desc.denda === 'string') {
    return Number(desc.denda) || 0;
  }
  const detail = desc?.detail;
  if (Array.isArray(detail)) {
    return detail.reduce((sum, d) => sum + (Number(d?.denda) || 0), 0);
  }
  return 0;
}

export async function runDigiflazzPbbInquiry(params: {
  nop: string;
  year?: string;
  skuCode?: string;
}): Promise<PbbInquiryResponse> {
  const cleanNop = String(params.nop || '').replace(/\D/g, '');
  const year = String(params.year || new Date().getFullYear()).replace(/\D/g, '') || String(new Date().getFullYear());

  if (cleanNop.length !== 18) {
    return {
      ok: false,
      configured: true,
      billStatus: 'error',
      nop: cleanNop,
      year,
      message: 'NOP harus tepat 18 digit angka.'
    };
  }

  const cfg = getDigiflazzConfig();
  if (!cfg.username || !cfg.apiKey) {
    return {
      ok: false,
      configured: false,
      billStatus: 'error',
      nop: cleanNop,
      year,
      message: 'Kredensial PPOB Digiflazz (DIGIFLAZZ_USERNAME & DIGIFLAZZ_API_KEY) belum dikonfigurasi di server.'
    };
  }

  let skuUsed = (params.skuCode || cfg.skuCode || '').trim();
  if (!skuUsed) {
    if (cachedPaluSku && Date.now() < cachedPaluSku.expiresAt) {
      skuUsed = cachedPaluSku.sku;
    } else {
      const list = await fetchDigiflazzPbbSkus();
      skuUsed = list.recommendedSku;
    }
  }

  if (!skuUsed) {
    return {
      ok: false,
      configured: true,
      billStatus: 'error',
      nop: cleanNop,
      year,
      message: 'Kode SKU PBB Kota Palu belum ditemukan di daftar harga Digiflazz. Silakan pilih SKU manual atau isi DIGIFLAZZ_PBB_SKU.'
    };
  }

  const refId = `PBB-${year}-${cleanNop.slice(-6)}-${Date.now().toString(36)}`;
  const sign = md5(`${cfg.username}${cfg.apiKey}${refId}`);
  const useTesting = cfg.testing || TEST_NOPS.has(cleanNop);

  const reqBody: Record<string, any> = {
    commands: 'inq-pasca',
    username: cfg.username,
    buyer_sku_code: skuUsed,
    customer_no: cleanNop,
    ref_id: refId,
    year,
    sign
  };
  if (useTesting) {
    reqBody.testing = true;
  }

  const raw = await postDigiflazz<{ data?: any }>(`${cfg.baseUrl}/transaction`, reqBody);
  const d = raw?.data;

  if (!d) {
    return {
      ok: false,
      configured: true,
      billStatus: 'error',
      nop: cleanNop,
      year,
      skuUsed,
      refId,
      testingMode: useTesting,
      message: 'Server PPOB tidak mengembalikan data tagihan.'
    };
  }

  const rc = String(d.rc || '');
  const msg = String(d.message || '');

  // RC 00 = Inquiry sukses & terdapat tagihan aktif (Belum Lunas)
  if (rc === '00') {
    const adminFee = Number(d.admin || 0);
    const totalAmount = Number(d.selling_price || d.price || 0);
    const penalty = extractPenalty(d.desc);
    const billAmount = totalAmount > adminFee ? totalAmount - adminFee : totalAmount;

    return {
      ok: true,
      configured: true,
      billStatus: 'unpaid',
      rc,
      message: msg || 'Tagihan PBB aktif ditemukan (Belum Lunas).',
      nop: cleanNop,
      year,
      skuUsed,
      refId,
      testingMode: useTesting,
      taxpayerName: String(d.customer_name || d.tr_name || '').trim(),
      period: String(d.desc?.periode || d.period || year),
      billAmount,
      adminFee,
      penalty,
      totalAmount
    };
  }

  // RC 60 = Tagihan belum tersedia / sudah terbayar
  const isPaidMsg =
    rc === '60' ||
    /sudah\s*(ter)?bayar|lunas|already\s*paid|tidak\s*ada\s*tagihan|tagihan\s*belum\s*tersedia/i.test(msg);

  if (isPaidMsg) {
    return {
      ok: true,
      configured: true,
      billStatus: 'paid_or_unavailable',
      rc,
      message: msg || 'Tagihan tidak tersedia (kemungkinan sudah lunas atau SPPT tahun ini belum terbit).',
      nop: cleanNop,
      year,
      skuUsed,
      refId,
      testingMode: useTesting
    };
  }

  // Map common Digiflazz RC errors to actionable Indonesian messages
  let friendlyMsg = msg || `Inquiry gagal (RC ${rc || 'unknown'})`;
  if (rc === '45') {
    friendlyMsg = 'IP server belum masuk whitelist di akun Digiflazz Anda (RC 45). Tambahkan IP server atau gunakan DIGIFLAZZ_BASE_URL proxy ber-IP statis.';
  } else if (rc === '41') {
    friendlyMsg = 'Signature Digiflazz tidak valid (RC 41). Periksa DIGIFLAZZ_USERNAME dan DIGIFLAZZ_API_KEY (Development vs Production).';
  } else if (rc === '43') {
    friendlyMsg = `SKU "${skuUsed}" tidak ditemukan atau sedang nonaktif di Digiflazz (RC 43).`;
  } else if (rc === '55' || rc === '58') {
    friendlyMsg = `Layanan PBB dari Biller sedang gangguan atau cut-off (RC ${rc}). Coba beberapa saat lagi.`;
  }

  return {
    ok: false,
    configured: true,
    billStatus: 'error',
    rc,
    message: friendlyMsg,
    nop: cleanNop,
    year,
    skuUsed,
    refId,
    testingMode: useTesting
  };
}
