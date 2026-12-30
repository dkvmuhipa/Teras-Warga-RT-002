export interface RouteSubscriptionFlags {
  adminOnly: boolean;
  financial: boolean;
  umkm: boolean;
  documents: boolean;
  faq: boolean;
  donations: boolean;
  infoExtras: boolean;
}

export function getRouteSubscriptionFlags(
  activeHash: string,
  isAdmin: boolean
): RouteSubscriptionFlags {
  const p = (activeHash || '/').split('?')[0].toLowerCase();
  const isInfo = p.startsWith('/info') || p.startsWith('/siskamling');
  const isAbout = p.startsWith('/about') || p.startsWith('/tentang');

  return {
    adminOnly: isAdmin,
    financial:
      isAdmin ||
      p.startsWith('/peta') ||
      isInfo ||
      p.startsWith('/resident') ||
      isAbout ||
      p.startsWith('/master'),
    umkm: isAdmin || p.startsWith('/umkm') || isInfo || isAbout,
    documents: isAdmin || p.startsWith('/dokumen') || isInfo,
    faq: isAdmin || p.startsWith('/faq') || p.startsWith('/bantuan') || isInfo,
    donations: isAdmin || p.startsWith('/donasi') || isInfo,
    infoExtras: isAdmin || isInfo,
  };
}
