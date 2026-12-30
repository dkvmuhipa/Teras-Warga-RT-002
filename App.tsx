
import React, { useState, useEffect, useRef } from 'react';
import * as ReactRouterDOM from 'react-router-dom';
import { Toaster, toast } from 'sonner';
import { AlertTriangle, Loader2, Home, FileText, MapPin, Phone, Clock, ShieldCheck, Compass, Share2 } from 'lucide-react';
import { CAMPAIGN_ROUTE_MAP, sharePortalSocial } from './src/utils/shareUtils';
import { getRouteSubscriptionFlags } from './src/utils/routeSubscriptions';

// Destructure React Router DOM components
const { HashRouter, Routes, Route, useNavigate, useLocation, useSearchParams, Navigate } = ReactRouterDOM;

const ROUTE_SEO_META: Record<string, { title: string; description: string; noindex?: boolean }> = {
  '/': {
    title: 'TERAS Warga RT 002 RW 020 Huntap Tondo 2 Palu — Layanan Mandiri & Transparansi Digital',
    description: 'Portal Resmi Rukun Tetangga 002 / RW 020 Hunian Tetap (Huntap) Tondo 2, Kelurahan Tondo, Kota Palu. Layanan surat pengantar mandiri, transparansi kas, siskamling, bank sampah, dan mitigasi bencana.'
  },
  '/info': {
    title: 'Pusat Informasi, Transparansi Kas & Siskamling — TERAS Warga RT 002 Palu',
    description: 'Pengumuman resmi pengurus, laporan transparansi kas masuk/keluar real-time, jadwal ronda malam siskamling, dan agenda warga RT 002 RW 020 Huntap Tondo 2.'
  },
  '/services': {
    title: 'Layanan Administrasi Surat & Pengaduan Mandiri — TERAS Warga RT 002 Palu',
    description: 'Ajukan surat pengantar RT secara online, lapor keluhan/kerusakan fasilitas lingkungan, lapor tamu menginap 1x24 jam, dan lapor mutasi warga RT 002 Huntap Tondo 2.'
  },
  '/about': {
    title: 'Profil Resmi & Struktur Pengurus RT 002 RW 020 Huntap Tondo 2 Palu',
    description: 'Mengenal nilai TERAS (Teknologi, Ekraf, Rukun, Aman, Sinergi), statistik demografi Blok C5-C12, struktur pengurus, dan lokasi Sekretariat RT 002 RW 020 Huntap Tondo 2.'
  },
  '/peta': {
    title: 'Peta Kavling Interaktif, Jalur Evakuasi & Monitor Gempa BMKG — RT 002 Huntap Tondo 2',
    description: 'Peta geospasial kavling Blok C5-C12, simulasi rute evakuasi mandiri, pemantauan gempa bumi Sesar Palu-Koro via BMKG, dan daftar tas siaga bencana RT 002.'
  },
  '/rules': {
    title: 'Peraturan Lingkungan & Arsip Notula Musyawarah — RT 002 Huntap Tondo 2',
    description: 'Pedoman tata tertib warga, penghuni kontrakan, keamanan parkir, kebersihan lingkungan, serta arsip hasil kesepakatan musyawarah RT 002 RW 020.'
  },
  '/umkm': {
    title: 'Pasar Kreatif UMKM & Direktori Jasa Keahlian Warga — RT 002 Huntap Tondo 2',
    description: 'Dukung ekonomi lokal warga Huntap Tondo 2. Katalog kuliner, warung kelontong, kerajinan, serta direktori tukang dan keahlian warga RT 002.'
  },
  '/sampah': {
    title: 'Bank Sampah Digital & Tabungan Lingkungan — RT 002 Huntap Tondo 2',
    description: 'Ubah sampah anorganik terpilah menjadi saldo tabungan dan pembayar iuran bulanan di Bank Sampah Digital RT 002 RW 020 Huntap Tondo 2.'
  },
  '/kesehatan': {
    title: 'Posyandu Digital & Pemantauan 5 Pilar STBM — RT 002 Huntap Tondo 2',
    description: 'Layanan kesehatan masyarakat, grafik tumbuh kembang balita, pemantauan lansia/ibu hamil, serta sanitasi total berbasis masyarakat (STBM) RT 002.'
  },
  '/donasi': {
    title: 'Donasi Sosial & Kas Solidaritas Warga — RT 002 Huntap Tondo 2',
    description: 'Wadah gotong royong, santunan duka, dan penggalangan dana sosial kemanusiaan warga RT 002 RW 020 Huntap Tondo 2.'
  },
  '/dokumen': {
    title: 'Arsip Dokumen Publik, SK & Formulir Resmi — RT 002 Huntap Tondo 2',
    description: 'Unduh dokumen publik, Surat Keputusan (SK) RT, aturan lingkungan, formulir administrasi, dan notulensi rapat RT 002.'
  },
  '/kegiatan': {
    title: 'Agenda & Presensi QR Kegiatan Warga — RT 002 Huntap Tondo 2',
    description: 'Jadwal kerja bakti, rapat warga, dan sistem presensi QR Code digital kegiatan kemasyarakatan RT 002 RW 020.'
  },
  '/welcome': {
    title: 'Buku Saku & Panduan Warga Baru — RT 002 RW 020 Huntap Tondo 2',
    description: 'Panduan lengkap lapor diri 1x24 jam, alur layanan, jadwal kebersihan, dan kontak penting bagi warga atau penghuni baru di RT 002 Huntap Tondo 2.'
  },
  '/faq': {
    title: 'Pusat Bantuan & Tanya Jawab (FAQ) — TERAS Warga RT 002 Palu',
    description: 'Jawaban resmi atas pertanyaan seputar pengurusan surat pengantar, pembayaran iuran kas, giliran ronda, dan layanan RT 002.'
  },
  '/resident': {
    title: 'Portal Warga & Kartu E-ID Digital — TERAS Warga RT 002',
    description: 'Dasbor pribadi warga untuk cek iuran bulanan, lapor meteran air PDAM, unduh surat pengantar, dan pembaruan data KK mandiri.',
    noindex: true
  },
  '/admin': {
    title: 'Dasbor Eksekutif Pengurus RT 002 — TERAS Warga',
    description: 'Panel kendali administrasi kependudukan, keuangan, dan layanan pengurus RT 002.',
    noindex: true
  },
  '/master': {
    title: 'Master Panel RW — TERAS Warga',
    description: 'Panel agregasi dan monitoring tingkat RW.',
    noindex: true
  },
  '/superadmin': {
    title: 'Super Admin Portal — TERAS Warga',
    description: 'Panel manajemen multi-tenant dan konfigurasi sistem.',
    noindex: true
  }
};

const ScrollToTop: React.FC<{ onPathChange?: (path: string) => void }> = ({ onPathChange }) => {
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();

  // SEM & QR Code Clean Landing Parameter Redirect (?go=surat, ?go=umkm, ?target=peta, etc.)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const goTarget = (params.get('go') || params.get('target') || params.get('menu') || '').toLowerCase().trim();
    if (goTarget && CAMPAIGN_ROUTE_MAP[goTarget]) {
      const targetRoute = CAMPAIGN_ROUTE_MAP[goTarget];
      // Clean ?go= from query string while preserving hash navigation
      params.delete('go');
      params.delete('target');
      params.delete('menu');
      const remainingSearch = params.toString();
      const cleanUrl = `${window.location.pathname}${remainingSearch ? `?${remainingSearch}` : ''}#${targetRoute}`;
      window.history.replaceState(null, '', cleanUrl);
      navigate(targetRoute, { replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    const cleanPath = pathname === '' ? '/' : pathname;
    onPathChange?.(cleanPath);

    if (!hash) {
      window.scrollTo(0, 0);
    } else {
      const id = hash.replace('#', '');
      const element = document.getElementById(id);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
      }
    }

    // Dynamic SEO Title, Meta Description & Robots update per route
    const matchedKey = Object.keys(ROUTE_SEO_META).find(k => k !== '/' && cleanPath.startsWith(k)) || '/';
    const seo = ROUTE_SEO_META[matchedKey] || ROUTE_SEO_META['/'];

    document.title = seo.title;

    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };

    setMeta('meta[name="description"]', seo.description);
    setMeta('meta[property="og:title"]', seo.title);
    setMeta('meta[property="og:description"]', seo.description);
    setMeta('meta[name="twitter:title"]', seo.title);
    setMeta('meta[name="twitter:description"]', seo.description);
    setMeta(
      'meta[name="robots"]',
      seo.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1'
    );
  }, [pathname, hash]);

  return null;
};

import { ErrorBoundary } from './components/ErrorBoundary';
import { lazyWithRetry } from './components/ui/GlobalErrorBoundary';
import { Logo, generateHouses, MOCK_ANNOUNCEMENTS, MOCK_UMKM, MOCK_RONDA, MOCK_CASHFLOW, MOCK_GALLERY, MOCK_FAQ, MOCK_DOCUMENTS, INITIAL_OFFICIALS, DEFAULT_PDF_CONFIG, MOCK_INVENTORY, INITIAL_REPORTS, MOCK_RONDA_LOGS, MOCK_BILLS, MOCK_EVENTS, CHECKPOINTS, MOCK_MAP_POINTS, isSuperAdminEmail } from '@/constants';
import { House, Announcement, News, Report, LetterRequest, PaymentStatus, UMKM, CashFlow, Official, RondaSchedule, PdfConfig, InventoryItem, AppNotification, RondaCheckLog, GalleryItem, FAQItem, Document, Bill, PopulationReport, PopulationChangeLog, RondaSwapRequest, AppEvent, MapPoint, PatrolSession, ResidentRegistration, DonationCampaign, UpdateRequest, RondaAttendance, Role } from './types';
import { AdminRouteWrapper } from './components/AdminComponents';
const AdminDashboard = lazyWithRetry(() => import('./components/admin/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const MasterDashboard = lazyWithRetry(() => import('./components/master/MasterDashboard').then(m => ({ default: m.MasterDashboard })));
const SuperAdminPortal = lazyWithRetry(() => import('./components/superadmin/SuperAdminPortal').then(m => ({ default: m.SuperAdminPortal })));
import { FinancialProvider } from './context/FinancialContext';
import { useConfirm } from './context/ConfirmContext';
import { useTenant } from './context/TenantContext';
import { getPdfConfigForTenant } from './services/tenantService';
const ResidentRegistrationForm = lazyWithRetry(() => import('./components/ResidentRegistrationForm').then(m => ({ default: m.ResidentRegistrationForm })));
const ChatBot = lazyWithRetry(() => import('./components/ChatBot').then(m => ({ default: m.ChatBot })));
import { PWAInstallPrompt } from './components/PWAInstallPrompt';
import { PWAStatusHandler } from './components/PWAStatusHandler';
import { SystemBroadcastBanner } from './components/common/SystemBroadcastBanner';
import { PublicHeader } from './components/PublicHeader';
import { PublicHome } from './components/public/PublicHome';
const PublicServices = lazyWithRetry(() => import('./components/public/PublicServices').then(m => ({ default: m.PublicServices })));
const PublicVerification = lazyWithRetry(() => import('./components/public/PublicVerification').then(m => ({ default: m.PublicVerification })));
const PublicLetterDownload = lazyWithRetry(() => import('./components/public/PublicLetterDownload').then(m => ({ default: m.PublicLetterDownload })));
const PublicUMKM = lazyWithRetry(() => import('./components/public/PublicUMKM').then(m => ({ default: m.PublicUMKM })));
const PublicInfo = lazyWithRetry(() => import('./components/public/PublicInfo').then(m => ({ default: m.PublicInfo })));
const PublicMap = lazyWithRetry(() => import('./components/public/PublicMap').then(m => ({ default: m.PublicMap })));
const PublicResidentDashboard = lazyWithRetry(() => import('./components/public/PublicResidentDashboard').then(m => ({ default: m.PublicResidentDashboard })));
const PublicDocuments = lazyWithRetry(() => import('./components/public/PublicDocuments').then(m => ({ default: m.PublicDocuments })));
const PublicActivity = lazyWithRetry(() => import('./components/public/PublicActivity').then(m => ({ default: m.PublicActivity })));
const PublicWasteBank = lazyWithRetry(() => import('./components/public/PublicWasteBank').then(m => ({ default: m.PublicWasteBank })));
const PublicHealth = lazyWithRetry(() => import('./components/public/PublicHealth').then(m => ({ default: m.PublicHealth })));
const PublicDonations = lazyWithRetry(() => import('./components/public/PublicDonations'));
const PublicFAQ = lazyWithRetry(() => import('./components/public/PublicFAQ').then(m => ({ default: m.PublicFAQ })));
const PublicRules = lazyWithRetry(() => import('./components/public/PublicRules').then(m => ({ default: m.PublicRules })));
const PublicAbout = lazyWithRetry(() => import('./components/public/PublicAbout').then(m => ({ default: m.PublicAbout })));
const PublicWelcomeKit = lazyWithRetry(() => import('./components/public/PublicWelcomeKit').then(m => ({ default: m.PublicWelcomeKit })));
import { NotificationToast } from './components/NotificationToast';
import { PanicButton } from './components/PanicButton';
import { PushNotificationManager } from './components/PushNotificationManager';
import { MobileBottomNav } from './components/MobileBottomNav';
import { Button } from './components/ui/Button';
import { Modal } from './components/ui/Modal';

// Firebase imports
import { auth, messaging, db } from './services/firebaseConfig';
import { onAuthStateChanged } from "firebase/auth";
import { collection, query, where, getDocs } from "firebase/firestore";
import { subscribeToMapPoints, subscribeToCollection, 
  subscribeToNotifications,
  subscribeToGallery,
  subscribeToDocuments,
  checkIsPlatformAdminInDb,
  subscribeToDonationCampaigns,
  subscribeToUpdateRequests,
  subscribeToWasteDeposits,
  subscribeToNews,
  subscribeToEvents,
  subscribeToUMKM,
  subscribeToPdfConfig,
  updatePdfConfig,
  subscribeToIncomingMails,
  subscribeToSettings,
  updateSettings,
  deepSanitize,
  safeJsonStringify,
  addAnnouncementToDb, 
  deleteAnnouncementFromDb, 
  addTransactionToDb, 
  updateTransactionInDb, 
  deleteTransactionFromDb,
  addOfficialToDb,
  updateOfficialInDb,
  deleteOfficialFromDb,
  addReportToDb,
  updateReportStatus,
  deleteReportFromDb,
  addLetterToDb,
  updateLetterStatus,
  deleteLetterFromDb,
  updateHouseData,
  deleteHouseFromDb,
  addInventoryToDb,
  updateInventoryInDb,
  deleteInventoryFromDb,
  updateRondaSchedule,
  addRondaAttendance,
  getRondaAttendance,
  addUMKMToDb,
  updateUMKMInDb,
  deleteUMKMFromDb,
  batchUpdateHouses,
  logoutAdmin,
  seedDatabase,
  ensureMosqueExists,
  updateAdminPassword,
  addNotificationToDb,
  saveFCMToken,
  getFCMTokens,
  addRondaLog,
  subscribeToRondaLogs,
  subscribeToRondaSwapRequests,
  validateResidentAccess,
  subscribeToBills,
  addBillToDb,
  updateBillInDb,
  deleteBillFromDb,
  addNewsToDb,
  updateNewsInDb,
  deleteNewsFromDb,
  subscribeToPopulationLogs,
  subscribeToActivePatrols,
  subscribeToResidentRegistrations,
  subscribeToGuestReports,
  updateGuestReportStatus,
  deleteGuestReportFromDb,
  subscribeToAuditLogs,
  subscribeToFAQ,
  addFAQToDb,
  updateFAQInDb,
  deleteFAQFromDb,
  addEventToDb,
  updateEventInDb,
  deleteEventFromDb,
  markNotificationAsRead,
  deleteNotificationFromDb,
  deleteAllNotificationsFromDb,
  handleFirestoreError,
  OperationType
} from './services/databaseService';

// --- Shared Components ---
// Removed inline components in favor of imported ones from components/ui


// --- NOTIFICATION COMPONENTS ---
// Removed inline components in favor of imported ones


// Removed inline PublicHeader component


// Removed inline HeroSection component


// Removed inline PublicHome component


// Removed inline PublicVoting component


// Removed inline PublicMarket component


// Removed inline PublicServices component


// Removed inline PublicUMKM and PublicInfo components



// --- Admin Dashboard (RECONSTRUCTED) ---


export const App = () => {
  const confirm = useConfirm();
  const { currentTenant, tenantId, isSupervising, supervisingTenant, stopSupervision, isSuperAdmin } = useTenant();
  const [houses, setHouses] = useState<House[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [news, setNews] = useState<News[]>([]);
  const [cashFlow, setCashFlow] = useState<CashFlow[]>([]);
  const [officials, setOfficials] = useState<Official[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [letters, setLetters] = useState<LetterRequest[]>([]);
  const [ronda, setRonda] = useState<RondaSchedule[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [umkm, setUmkm] = useState<UMKM[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [rondaLogs, setRondaLogs] = useState<RondaCheckLog[]>([]);
  const [rondaAttendance, setRondaAttendance] = useState<RondaAttendance[]>([]);
  const [rondaSwapRequests, setRondaSwapRequests] = useState<RondaSwapRequest[]>([]);
  const [mapPoints, setMapPoints] = useState<MapPoint[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [faqItems, setFaqItems] = useState<FAQItem[]>([]);
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [populationReports, setPopulationReports] = useState<PopulationReport[]>([]);
  const [populationLogs, setPopulationLogs] = useState<PopulationChangeLog[]>([]);
  const [iuranPayments, setIuranPayments] = useState<any[]>([]);
  const [residentRegistrations, setResidentRegistrations] = useState<ResidentRegistration[]>([]);
  const [guestReports, setGuestReports] = useState<any[]>([]);
  const [inventoryLogs, setInventoryLogs] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [activePatrol, setActivePatrol] = useState<PatrolSession | null>(null);
  const [activeNotification, setActiveNotification] = useState<AppNotification | null>(null);
  const [wasteDeposits, setWasteDeposits] = useState<any[]>([]);
  const [donationCampaigns, setDonationCampaigns] = useState<DonationCampaign[]>([]);
  const [updateRequests, setUpdateRequests] = useState<UpdateRequest[]>([]);
  const [incomingMails, setIncomingMails] = useState<any[]>([]);
  const [settings, setSettings] = useState({ airFee: 10000, sampahFee: 5000 });
  const [isOnline, setIsOnline] = useState(() => typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleOnline = () => {
      setIsOnline(true);
      toast.success("Koneksi Internet Pulih! Data RT disinkronkan otomatis.", {
        description: "Semua perubahan lokal yang tertunda telah diunggah.",
        duration: 5000
      });
    };

    const handleOffline = () => {
      setIsOnline(false);
      toast.error("Mode Offline RT Aktif", {
        description: "Koneksi terputus. Data disimpan di perangkat & disinkronkan saat online.",
        duration: 5000
      });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const unsub = subscribeToSettings((data) => {
      if (data) setSettings(data);
    });
    return () => unsub();
  }, []);

  const handleUpdateSettings = async (newSettings: any) => {
    try {
      await updateSettings(newSettings);
    } catch (error) {
      console.error("Failed to update settings:", error);
    }
  };

  const [pdfConfig, setPdfConfigState] = useState<PdfConfig>(() => {
    try {
      const saved = localStorage.getItem(`pdf_config_${tenantId}`);
      if (saved) return JSON.parse(saved);
      const legacy = localStorage.getItem('pdf_config');
      if (tenantId === 'tondo-rw20-rt02' && legacy) return JSON.parse(legacy);
      return getPdfConfigForTenant(currentTenant);
    } catch {
      return getPdfConfigForTenant(currentTenant);
    }
  });

  // Sync pdfConfig dynamically whenever active tenant changes
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`pdf_config_${tenantId}`);
      if (saved) {
        setPdfConfigState(JSON.parse(saved));
      } else {
        const legacy = localStorage.getItem('pdf_config');
        if (tenantId === 'tondo-rw20-rt02' && legacy) {
          setPdfConfigState(JSON.parse(legacy));
        } else {
          setPdfConfigState(getPdfConfigForTenant(currentTenant));
        }
      }
    } catch {
      setPdfConfigState(getPdfConfigForTenant(currentTenant));
    }
  }, [tenantId, currentTenant]);

  const setPdfConfig = (newConfig: PdfConfig | ((prev: PdfConfig) => PdfConfig)) => {
    setPdfConfigState(prev => {
      const next = typeof newConfig === 'function' ? newConfig(prev) : newConfig;
      try {
        localStorage.setItem(`pdf_config_${tenantId}`, safeJsonStringify(next));
      } catch (e) {
        console.warn("Failed to save PDF config to localStorage:", e);
      }
      return next;
    });
  };

  const [isAdmin, setIsAdmin] = useState(false);
  const [adminRole, setAdminRole] = useState<Role | null>(null);
  const [activeHash, setActiveHash] = useState<string>(() =>
    typeof window !== 'undefined' ? (window.location.hash.replace(/^#/, '').split('?')[0] || '/') : '/'
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleHashChange = () => {
      setActiveHash(window.location.hash.replace(/^#/, '').split('?')[0] || '/');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Core Public Subscriptions (Needed on Home '/' and Global Header)
  useEffect(() => {
    const unsubHouses = subscribeToCollection('houses', (data) => {
      if (Array.isArray(data)) {
        const map = new Map<string, House>();
        data.forEach((h: House) => {
          const key = (h.block && h.number)
            ? `${h.block.toUpperCase()}-${h.number.toString().padStart(2, '0')}`
            : (h.id || '').toUpperCase();
          const existing = map.get(key);
          if (!existing) {
            map.set(key, h);
          } else {
            const existingScore = (existing.accessCode ? 10 : 0) + 
                                  (existing.familyMembers && existing.familyMembers.length > 0 ? 5 : 0) + 
                                  (existing.residenceType === 'Rumah Keluarga' ? 20 : 0) + 
                                  Object.keys(existing).length;
            const currentScore = (h.accessCode ? 10 : 0) + 
                                 (h.familyMembers && h.familyMembers.length > 0 ? 5 : 0) + 
                                 (h.residenceType === 'Rumah Keluarga' ? 20 : 0) + 
                                 Object.keys(h).length;
            if (currentScore > existingScore) {
              map.set(key, h);
            }
          }
        });
        setHouses(Array.from(map.values()));
      } else {
        setHouses(data || []);
      }
    });
    const unsubAnnouncements = subscribeToCollection('announcements', (data) => setAnnouncements(data));
    const unsubOfficials = subscribeToCollection('officials', (data) => setOfficials(data));
    const unsubReports = subscribeToCollection('reports', (data) => setReports(data));
    const unsubLetters = subscribeToCollection('letters', (data) => setLetters(data));
    const unsubRonda = subscribeToCollection('ronda', (data) => setRonda(data));
    const unsubMapPoints = subscribeToMapPoints((data) => setMapPoints(data));
    const unsubGallery = subscribeToGallery((data) => setGallery(data));
    const unsubActivePatrol = subscribeToActivePatrols((data) => {
        if (data.length > 0) setActivePatrol(data[0]);
        else setActivePatrol(null);
    });
    const unsubNotifs = subscribeToNotifications((data) => {
        setNotifications(data);
        const unread = data.filter(n => !n.isRead);
        if (unread.length > 0 && unread[0].date > new Date(Date.now() - 5000).toISOString()) {
            setActiveNotification(unread[0]);
        }
    });
    const unsubPdfConfig = subscribeToPdfConfig((data) => {
        if (data) {
            setPdfConfigState(data);
            localStorage.setItem('pdf_config', safeJsonStringify(data));
        }
    });

    return () => {
      unsubHouses(); unsubAnnouncements(); unsubOfficials(); 
      unsubReports(); unsubLetters(); unsubRonda(); unsubMapPoints();
      unsubGallery(); unsubActivePatrol(); unsubNotifs(); unsubPdfConfig();
    };
  }, [tenantId]);

  // Route-Scoped Secondary Subscriptions (only open listeners needed by the active route)
  const routeFlags = getRouteSubscriptionFlags(activeHash, isAdmin);

  useEffect(() => {
    if (!routeFlags.financial) return;
    const unsubIuranPayments = subscribeToCollection('iuranPayments', (data) => setIuranPayments(data));
    const unsubCash = subscribeToCollection('cashFlow', (data) => setCashFlow(data));
    const unsubBills = subscribeToCollection('bills', (data) => setBills(data));
    return () => {
      unsubIuranPayments();
      unsubCash();
      unsubBills();
    };
  }, [tenantId, routeFlags.financial]);

  useEffect(() => {
    if (!routeFlags.umkm) return;
    const unsubUmkm = subscribeToCollection('umkm', (data) => setUmkm(data));
    return () => {
      unsubUmkm();
    };
  }, [tenantId, routeFlags.umkm]);

  useEffect(() => {
    if (!routeFlags.documents) return;
    const unsubDocuments = subscribeToDocuments((data) => setDocuments(data));
    return () => {
      unsubDocuments();
    };
  }, [tenantId, routeFlags.documents]);

  useEffect(() => {
    if (!routeFlags.faq) return;
    const unsubFAQ = subscribeToFAQ((data) => setFaqItems(data));
    return () => {
      unsubFAQ();
    };
  }, [tenantId, routeFlags.faq]);

  useEffect(() => {
    if (!routeFlags.donations) return;
    const unsubDonations = subscribeToDonationCampaigns((data) => setDonationCampaigns(data));
    return () => {
      unsubDonations();
    };
  }, [tenantId, routeFlags.donations]);

  useEffect(() => {
    if (!routeFlags.infoExtras) return;
    const unsubNews = subscribeToNews((data) => setNews(data));
    const unsubEvents = subscribeToEvents((data) => setEvents(data));
    const unsubWasteDeposits = subscribeToWasteDeposits((data) => setWasteDeposits(data));
    const unsubRondaLogs = subscribeToRondaLogs((data) => setRondaLogs(data));
    const unsubSwapRequests = subscribeToRondaSwapRequests((data) => setRondaSwapRequests(data));
    return () => {
      unsubNews();
      unsubEvents();
      unsubWasteDeposits();
      unsubRondaLogs();
      unsubSwapRequests();
    };
  }, [tenantId, routeFlags.infoExtras]);

  // Admin-Only/Restricted Subscriptions
  useEffect(() => {
    if (!isAdmin) {
      setResidentRegistrations([]);
      setPopulationLogs([]);
      setUpdateRequests([]);
      setIncomingMails([]);
      setInventory([]);
      setInventoryLogs([]);
      setPopulationReports([]);
      setGuestReports([]);
      setRondaAttendance([]);
      return;
    }

    const unsubResidentRegistrations = subscribeToResidentRegistrations((data) => setResidentRegistrations(data));
    const unsubPopulationLogs = subscribeToPopulationLogs((data) => setPopulationLogs(data));
    const unsubUpdateRequests = subscribeToUpdateRequests(setUpdateRequests);
    const unsubIncomingMails = subscribeToIncomingMails(setIncomingMails);
    const unsubInventory = subscribeToCollection('inventory', (data) => setInventory(data));
    const unsubInventoryLogs = subscribeToCollection('inventoryLogs', (data) => setInventoryLogs(data));
    const unsubPopulationReports = subscribeToCollection('populationReports', (data) => setPopulationReports(data));
    const unsubGuestReports = subscribeToGuestReports((data) => setGuestReports(data));
    const unsubRondaAttendance = getRondaAttendance((data) => setRondaAttendance(data));

    return () => {
      unsubResidentRegistrations();
      unsubPopulationLogs();
      unsubUpdateRequests();
      unsubIncomingMails();
      unsubInventory();
      unsubInventoryLogs();
      unsubPopulationReports();
      unsubGuestReports();
      unsubRondaAttendance();
    };
  }, [isAdmin, tenantId]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      const tokenResult = user ? await user.getIdTokenResult().catch(() => null) : null;
      if (!user || tokenResult?.claims?.resident === true) {
        setIsAdmin(false);
        setAdminRole(null);
        return;
      }
      setIsAdmin(true);
      if (user.email) {
        try {
          // Check if Super Admin first (hardcoded root emails or Dynamic RBAC in platform_admins)
          if (isSuperAdminEmail(user.email)) {
            setAdminRole(Role.SUPER_ADMIN);
            return;
          }
          const dynPlatformAdmin = await checkIsPlatformAdminInDb(user.email);
          if (dynPlatformAdmin) {
            setAdminRole(Role.SUPER_ADMIN);
            return;
          }

          // Fetch role from officials
          const q = query(collection(db, "officials"), where("email", "==", user.email));
          const snapshot = await getDocs(q);
          if (!snapshot.empty) {
            const officialData = snapshot.docs[0].data() as Official;
            const rawRole = (officialData.role || '').toLowerCase().trim();
            if (rawRole.includes('bendahara') || rawRole.includes('keuangan')) {
              setAdminRole(Role.TREASURER);
            } else if (rawRole.includes('sekretaris')) {
              setAdminRole(Role.SECRETARY);
            } else {
              setAdminRole(Role.ADMIN);
            }
          } else {
            // Default to ADMIN if not found in officials (for the main admin account)
            setAdminRole(Role.ADMIN);
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, "officials");
          setAdminRole(Role.ADMIN); // Fallback to ADMIN if error
        }
      } else {
        setAdminRole(null);
      }
    });
    return () => unsubscribe();
  }, []);

    const adminElement = (
    <AdminRouteWrapper isAdmin={isAdmin} onLogin={() => setIsAdmin(true)}>
                            {adminRole === Role.SUPER_ADMIN && !isSupervising ? (
                                <Navigate to="/superadmin" replace />
                            ) : (
                                <ErrorBoundary>
                                    <React.Suspense fallback={
                                        <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-8 font-sans">
                                            <div className="relative flex items-center justify-center mb-4">
                                                <div className="w-16 h-16 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin"></div>
                                                <Loader2 className="absolute text-indigo-600 animate-pulse" size={24} />
                                            </div>
                                            <h3 className="text-slate-800 font-black text-sm tracking-wide uppercase">Memuat Dasbor Admin</h3>
                                            <p className="text-slate-400 text-xs mt-1">Mengoptimalkan bundle aplikasi...</p>
                                        </div>
                                    }>
                                        <AdminDashboard 
                                            role={adminRole || Role.ADMIN}
                                            houses={houses} 
                                            announcements={announcements} 
                                            news={news} 
                                            cashFlow={cashFlow} 
                                            officials={officials} 
                                            reports={reports} 
                                            letters={letters} 
                                            ronda={ronda} 
                                            rondaAttendance={rondaAttendance}
                                            inventory={inventory} 
                                            umkm={umkm} 
                                            bills={bills} 
                                            rondaLogs={rondaLogs} 
                                            rondaSwapRequests={rondaSwapRequests} 
                                            gallery={gallery} 
                                            pdfConfig={pdfConfig} 
                                            setPdfConfig={setPdfConfig} 
                                            notifications={notifications} 
                                            documents={documents} 
                                            populationReports={populationReports} 
                                            setPopulationReports={setPopulationReports} 
                                            populationLogs={populationLogs} 
                                            setPopulationLogs={setPopulationLogs} 
                                            events={events} 
                                            updateRequests={updateRequests}
                                            incomingMails={incomingMails}
                                            mapPoints={mapPoints} 
                                            activePatrol={activePatrol} 
                                            iuranPayments={iuranPayments} 
                                            residentRegistrations={residentRegistrations} 
                                            guestReports={guestReports} 
                                            inventoryLogs={inventoryLogs} 
                                            auditLogs={auditLogs} 
                                            faqItems={faqItems} 
                                            settings={settings}
                                            onUpdateSettings={handleUpdateSettings}
                                        />
                                    </React.Suspense>
                                </ErrorBoundary>
                            )}
                        </AdminRouteWrapper>
  );

return (
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ScrollToTop onPathChange={setActiveHash} />
        <Toaster position="top-right" richColors />

        {/* Real-time System Broadcast Banner from Super Admin Fleet Command */}
        <SystemBroadcastBanner currentTenantId={currentTenant?.id} />
        
        {/* Persistent Sticky Supervision Mode Banner for Super Admin */}
        {isSupervising && (
          <div className="sticky top-0 z-[100] bg-gradient-to-r from-amber-400 via-amber-300 to-amber-400 text-slate-950 px-3 sm:px-4 py-2 sm:py-2.5 text-xs font-bold flex flex-wrap items-center justify-between gap-2 shadow-md border-b border-amber-500 min-w-0">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-slate-950 text-amber-300 font-mono text-[10px] uppercase font-black tracking-wider">
                MODE SUPERVISI READ-ONLY
              </span>
              <span>
                Anda sedang menginspeksi data wilayah <strong>{currentTenant.name}</strong> sebagai Super Admin
              </span>
            </div>
            <button
              onClick={() => {
                stopSupervision();
                window.location.hash = '#/superadmin';
              }}
              className="px-3 py-1 bg-slate-950 hover:bg-slate-900 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-xs"
            >
              <span>Kembali ke Control Tower Super Admin</span>
            </button>
          </div>
        )}

        {/* Suspended Tenant Guard Screen for Non-Superadmin Visitors */}
        {!isSuperAdmin && currentTenant.status === 'suspended' && (
          <div className="fixed inset-0 z-[99] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-6 text-center text-slate-900 font-sans">
            <div className="max-w-md w-full bg-white p-8 rounded-3xl shadow-2xl border border-slate-200">
              <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4 border border-rose-200">
                <AlertTriangle size={32} />
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-mono font-bold uppercase">
                Layanan Ditangguhkan
              </span>
              <h2 className="text-xl font-black mt-3 mb-2 text-slate-900">
                {currentTenant.name}
              </h2>
              <p className="text-xs text-slate-600 mb-6 leading-relaxed">
                Akses portal untuk wilayah RT ini sedang ditangguhkan sementara oleh pengelola platform. Untuk keperluan mendesak, silakan hubungi pengurus RT Anda secara langsung.
              </p>
              <button
                onClick={() => {
                  window.location.href = window.location.origin + window.location.pathname;
                }}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm"
              >
                Kembali ke Beranda Utama
              </button>
            </div>
          </div>
        )}

        {activeNotification && <NotificationToast notification={activeNotification} onClose={() => setActiveNotification(null)} />}
        <FinancialProvider 
            houses={houses}
            iuranPayments={iuranPayments}
            cashFlow={cashFlow}
            bills={bills}
            settings={settings}
        >
            <Routes>
                <Route path="/admin" element={adminElement} />
                <Route path="/admin/*" element={adminElement} />
                <Route path="/master" element={
                    <AdminRouteWrapper isAdmin={isAdmin} onLogin={() => setIsAdmin(true)}>
                        <ErrorBoundary>
                            <React.Suspense fallback={
                                <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-8 font-sans">
                                    <div className="relative flex items-center justify-center mb-4">
                                        <div className="w-16 h-16 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin"></div>
                                        <Loader2 className="absolute text-indigo-600 animate-pulse" size={24} />
                                    </div>
                                    <h3 className="text-slate-800 font-black text-sm tracking-wide uppercase">Memuat Portal Master RW</h3>
                                    <p className="text-slate-400 text-xs mt-1">Mengoptimalkan akses super admin...</p>
                                </div>
                            }>
                                <MasterDashboard 
                                    houses={houses} 
                                    cashFlow={cashFlow} 
                                    announcements={announcements} 
                                    reports={reports} 
                                />
                            </React.Suspense>
                        </ErrorBoundary>
                    </AdminRouteWrapper>
                }/>
                <Route path="/rw-admin" element={<Navigate to="/master" replace />} />
                <Route path="/superadmin" element={
                    <AdminRouteWrapper isAdmin={isAdmin} onLogin={() => setIsAdmin(true)}>
                        {adminRole !== Role.SUPER_ADMIN ? (
                            <Navigate to="/admin" replace />
                        ) : (
                            <ErrorBoundary>
                                <React.Suspense fallback={
                                    <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-8 font-sans">
                                        <div className="relative flex items-center justify-center mb-4">
                                            <div className="w-16 h-16 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin"></div>
                                            <Loader2 className="absolute text-indigo-600 animate-pulse" size={24} />
                                        </div>
                                        <h3 className="text-slate-800 font-black text-sm tracking-wide uppercase">Memuat Super Admin Portal</h3>
                                        <p className="text-slate-500 text-xs mt-1">Mengautentikasi otorisasi root platform...</p>
                                    </div>
                                }>
                                    <SuperAdminPortal 
                                        role={adminRole}
                                    />
                                </React.Suspense>
                            </ErrorBoundary>
                        )}
                    </AdminRouteWrapper>
                }/>
                <Route path="*" element={
                    <>
                        <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:px-4 focus:py-2.5 focus:bg-slate-900 focus:text-white focus:rounded-xl focus:text-xs focus:font-bold focus:shadow-lg">Langsung ke Konten Utama</a>
                        <PublicHeader 
                            notifications={notifications} 
                            onMarkRead={markNotificationAsRead} 
                            onDeleteNotification={async (id) => {
                                const isConfirmed = await confirm({
                                    title: 'Hapus Notifikasi',
                                    message: 'Apakah Anda yakin ingin menghapus notifikasi ini?',
                                    confirmLabel: 'Hapus',
                                    isDanger: true
                                });
                                if (isConfirmed) {
                                  await deleteNotificationFromDb(id);
                                }
                            }}
                            onDeleteAllNotifications={async () => {
                                const isConfirmed = await confirm({
                                    title: 'Hapus Semua Notifikasi',
                                    message: 'Apakah Anda yakin ingin menghapus semua notifikasi?',
                                    confirmLabel: 'Hapus Semua',
                                    isDanger: true
                                });
                                if (isConfirmed) {
                                  await deleteAllNotificationsFromDb();
                                }
                            }}
                        />
                        <main id="main-content" className="pb-24 md:pb-0">
                            <React.Suspense fallback={
                                <div className="min-h-[50vh] flex flex-col items-center justify-center p-8 font-sans">
                                    <div className="w-10 h-10 border-3 border-indigo-100 border-t-indigo-600 rounded-full animate-spin mb-3"></div>
                                    <p className="text-slate-400 text-xs font-medium">Memuat halaman...</p>
                                </div>
                            }>
                                <Routes>
                                <Route path="/" element={<PublicHome houses={houses} announcements={announcements} ronda={ronda} reports={reports} letters={letters} officials={officials} gallery={gallery} activePatrol={activePatrol} mapPoints={mapPoints} />} />
                                <Route path="/register" element={<div className="py-12 px-4"><ResidentRegistrationForm houses={houses} onClose={() => window.history.back()} /></div>} />
                                <Route path="/dokumen" element={<PublicDocuments documents={documents} />} />
                                <Route path="/services" element={<PublicServices pdfConfig={pdfConfig} houses={houses} />} />
                                <Route path="/layanan" element={<PublicServices pdfConfig={pdfConfig} houses={houses} />} />
                                <Route path="/verify/:id" element={<PublicVerification />} />
                                <Route path="/surat/:id" element={<PublicLetterDownload pdfConfig={pdfConfig} />} />
                                <Route path="/surat" element={<PublicLetterDownload pdfConfig={pdfConfig} />} />
                                <Route path="/download/:id" element={<PublicLetterDownload pdfConfig={pdfConfig} />} />
                                <Route path="/download" element={<PublicLetterDownload pdfConfig={pdfConfig} />} />
                                <Route path="/umkm" element={<PublicUMKM umkmData={umkm} />} />
                                <Route path="/peta" element={<PublicMap houses={houses} reports={reports} officials={officials} mapPoints={mapPoints} iuranPayments={iuranPayments} />} />
                                <Route path="/info" element={<PublicInfo 
                                    officials={officials} 
                                    cashFlow={cashFlow} 
                                    ronda={ronda} 
                                    rondaLogs={rondaLogs} 
                                    rondaSwapRequests={rondaSwapRequests} 
                                    houses={houses} 
                                    announcements={announcements} 
                                    galleryItems={gallery} 
                                    faqItems={faqItems} 
                                    activePatrol={activePatrol} 
                                    events={events}
                                    news={news}
                                    umkmData={umkm}
                                    documents={documents}
                                    donationCampaigns={donationCampaigns}
                                    wasteDeposits={wasteDeposits}
                                />} />
                                <Route path="/kegiatan" element={<PublicActivity />} />
                                <Route path="/sampah" element={<PublicWasteBank houseId={localStorage.getItem('resident_house_id') || ''} houses={houses} />} />
                                <Route path="/kesehatan" element={<PublicHealth />} />
                                <Route path="/health" element={<Navigate to="/kesehatan" replace />} />
                                <Route path="/donasi" element={<PublicDonations campaigns={donationCampaigns} houses={houses} />} />
                                <Route path="/resident" element={<PublicResidentDashboard houses={houses} />} />
                                <Route path="/faq" element={<PublicFAQ faqItems={faqItems} />} />
                                <Route path="/rules" element={<PublicRules pdfConfig={pdfConfig} />} />
                                <Route path="/welcome" element={<PublicWelcomeKit />} />
                                <Route path="/panduan-warga" element={<PublicWelcomeKit />} />
                                <Route path="/about" element={
                                    <PublicAbout 
                                        officials={officials} 
                                        houses={houses} 
                                        umkm={umkm} 
                                        cashFlow={cashFlow} 
                                        reports={reports}
                                        letters={letters}
                                    />
                                } />
                                {/* Route Aliases */}
                                <Route path="/tentang" element={<Navigate to="/about" replace />} />
                                <Route path="/aturan" element={<Navigate to="/rules" replace />} />
                                <Route path="/bantuan" element={<Navigate to="/faq" replace />} />
                                <Route path="/bank-sampah" element={<Navigate to="/sampah" replace />} />
                                <Route path="/siskamling" element={<Navigate to="/info" replace />} />
                                {/* 404 Catch-All Route */}
                                <Route path="*" element={
                                    <div className="max-w-xl mx-auto px-4 py-16 sm:py-24 text-center font-sans">
                                        <div className="w-16 h-16 rounded-3xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-5 shadow-2xs">
                                            <Compass size={32} />
                                        </div>
                                        <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-600 font-mono text-[11px] font-bold uppercase tracking-wider">
                                            404 • Halaman Tidak Ditemukan
                                        </span>
                                        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-3 mb-2 tracking-tight">
                                            Alamat Halaman Tidak Tersedia
                                        </h1>
                                        <p className="text-xs sm:text-sm text-slate-500 font-medium leading-relaxed mb-6">
                                            Halaman yang Anda tuju mungkin telah dipindahkan atau alamat tautan kurang tepat. Silakan kembali ke Beranda atau pilih layanan utama di bawah ini.
                                        </p>
                                        <div className="flex flex-wrap items-center justify-center gap-3">
                                            <a
                                                href="#/"
                                                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-2 shadow-xs"
                                            >
                                                <Home size={14} />
                                                <span>Kembali ke Beranda</span>
                                            </a>
                                            <a
                                                href="#/services"
                                                className="px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-2"
                                            >
                                                <FileText size={14} className="text-indigo-600" />
                                                <span>Layanan Surat &amp; Aduan</span>
                                            </a>
                                        </div>
                                    </div>
                                } />
                            </Routes>
                            </React.Suspense>

                            {/* Global Public Footer */}
                            <footer className="mt-16 border-t border-slate-200/80 bg-white/90 backdrop-blur-xs text-slate-600 font-sans">
                                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
                                        <div className="space-y-2.5">
                                            <div className="inline-flex items-center gap-2 text-slate-900 font-black text-sm tracking-tight">
                                                <ShieldCheck size={18} className="text-indigo-600" />
                                                <span>TERAS Warga RT 002 / RW 020</span>
                                            </div>
                                            <p className="text-xs text-slate-500 leading-relaxed">
                                                Sistem Informasi &amp; Pelayanan Mandiri Warga Kawasan Hunian Tetap (Huntap) Tondo 2, Blok C5 s/d C12, Kelurahan Tondo, Kecamatan Mantikulore, Kota Palu.
                                            </p>
                                        </div>

                                        <div className="space-y-2">
                                            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-900 font-mono">
                                                Akses Cepat Warga
                                            </h4>
                                            <div className="grid grid-cols-2 gap-1.5 text-xs font-semibold text-slate-600">
                                                <a href="#/services" className="hover:text-indigo-600 transition-colors">Layanan Surat</a>
                                                <a href="#/info" className="hover:text-indigo-600 transition-colors">Transparansi Kas</a>
                                                <a href="#/peta" className="hover:text-indigo-600 transition-colors">Peta &amp; Gempa</a>
                                                <a href="#/rules" className="hover:text-indigo-600 transition-colors">Peraturan RT</a>
                                                <a href="#/umkm" className="hover:text-indigo-600 transition-colors">UMKM Warga</a>
                                                <a href="#/faq" className="hover:text-indigo-600 transition-colors">Pusat Bantuan</a>
                                            </div>
                                        </div>

                                        <div className="space-y-2 text-xs text-slate-500">
                                            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-900 font-mono">
                                                Sekretariat RT 002
                                            </h4>
                                            <a
                                                href="https://www.google.com/maps?q=-0.851176,119.904426"
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="flex items-start gap-2 hover:text-indigo-600 transition-colors"
                                            >
                                                <MapPin size={14} className="text-rose-500 shrink-0 mt-0.5" />
                                                <span>Jl. Pue Lombe Blok C10 No. 8, Huntap Tondo 2, Kel. Tondo, Kota Palu</span>
                                            </a>
                                            <a
                                                href="https://wa.me/6285961194621"
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="flex items-center gap-2 font-mono hover:text-emerald-600 transition-colors"
                                            >
                                                <Phone size={14} className="text-emerald-600 shrink-0" />
                                                <span>+62 859-6119-4621 (Bpk. Irfan Arianto)</span>
                                            </a>
                                            <p className="flex items-center gap-2">
                                                <Clock size={14} className="text-indigo-600 shrink-0" />
                                                <span>Senin – Jumat, 19.00 – 21.00 WITA</span>
                                            </p>
                                            <div className="pt-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => sharePortalSocial('beranda')}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 text-[11px] font-bold transition-colors cursor-pointer"
                                                >
                                                    <Share2 size={13} />
                                                    <span>Bagikan Portal ke WhatsApp</span>
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="mt-8 pt-5 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400 font-medium">
                                        <span>&copy; {new Date().getFullYear()} Pengurus RT 002 / RW 020 Huntap Tondo 2 Palu. Teknologi &bull; Ekraf &bull; Rukun &bull; Aman &bull; Sinergi.</span>
                                        <a href="#/welcome" className="text-indigo-600 hover:underline font-semibold">Buku Saku Warga Baru &rarr;</a>
                                    </div>
                                </div>
                            </footer>
                        </main>
                        <React.Suspense fallback={null}>
                            <ChatBot announcements={announcements} ronda={ronda} officials={officials} houses={houses} cashFlow={cashFlow} reports={reports} settings={settings} />
                        </React.Suspense>
                        <PanicButton houses={houses} />
                        <PushNotificationManager userId={localStorage.getItem('resident_house_id') || 'guest_user'} />
                        <PWAInstallPrompt />
                        <PWAStatusHandler />
                        <MobileBottomNav 
                            currentTab={
                              window.location.hash.includes('/rules') ? 'rules' :
                              window.location.hash.includes('/services') ? 'services' :
                              window.location.hash.includes('/admin') ? 'admin' :
                              'info'
                            }
                            onTabChange={(tab) => {
                              if (tab === 'admin') {
                                window.location.hash = '#/admin';
                              } else if (tab === 'services') {
                                window.location.hash = '#/services';
                              } else if (tab === 'rules') {
                                window.location.hash = '#/rules';
                              } else {
                                window.location.hash = '#/';
                              }
                            }}
                            onOpenPanicModal={() => {
                              const panicBtn = document.getElementById('panic-button-trigger');
                              if (panicBtn) {
                                panicBtn.click();
                              } else {
                                const sosBtn = document.getElementById('btn-sos-floating');
                                if (sosBtn) sosBtn.click();
                              }
                            }}
                            isAdmin={isAdmin}
                        />
                    </>
                } />
            </Routes>
        </FinancialProvider>
    </HashRouter>
  );
};
