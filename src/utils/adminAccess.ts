import { Role, TenantModules } from '../../types';

const TAB_ALIASES: Record<string, string> = {
  'waste-bank': 'finance',
  'official-letters': 'services',
  'incoming_mails': 'services',
  guests: 'reports-warga',
  'kerja-bakti': 'activities',
  'laporan-kegiatan': 'reports-lpj',
  'lpj-tahunan': 'reports-lpj',
};

const TREASURER_TABS = new Set([
  'overview',
  'analytics',
  'finance',
  'pbb',
  'water-meter',
  'reports-lpj',
  'bansos',
  'settings',
  'notifications',
]);

const SECRETARY_TABS = new Set([
  'overview',
  'analytics',
  'residents',
  'pbb',
  'mutations',
  'rentals',
  'bansos',
  'health',
  'stbm',
  'officials',
  'services',
  'meeting-minutes',
  'reports-lpj',
  'reports-warga',
  'documents',
  'activities',
  'assets',
  'content',
  'water-meter',
  'audit',
  'notifications',
  'settings',
]);

export function normalizeAdminTabId(tabId: string): string {
  const key = (tabId || 'overview').toLowerCase().trim();
  return TAB_ALIASES[key] || key;
}

export function isAdminTabAllowed(
  tabId: string,
  role: Role | string,
  modules?: Partial<TenantModules> | null
): boolean {
  const normalized = normalizeAdminTabId(tabId);

  if (modules) {
    if (normalized === 'water-meter' && modules.waterMeter === false) return false;
    if (normalized === 'assets' && modules.assetRental === false) return false;
    if (normalized === 'services' && modules.letters === false) return false;
    if (normalized === 'panic-logs' && modules.panicButton === false) return false;
    if (normalized === 'stbm' && modules.stbmSanitation === false) return false;
  }

  const roleStr = String(role || '').toLowerCase();
  if (role === Role.TREASURER || roleStr.includes('bendahara')) {
    return TREASURER_TABS.has(normalized);
  }
  if (role === Role.SECRETARY || roleStr.includes('sekretaris')) {
    return SECRETARY_TABS.has(normalized);
  }

  return true;
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
