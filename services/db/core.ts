import { db, auth, isFirebaseConfigured } from "../firebaseConfig";
import {
  collection,
  addDoc as fbAddDoc,
  updateDoc as fbUpdateDoc,
  deleteDoc as fbDeleteDoc,
  doc,
  onSnapshot,
  query,
  getDocs,
  getDoc,
  setDoc as fbSetDoc,
  writeBatch,
  orderBy,
  limit,
  where,
  increment,
  arrayUnion,
  startAt,
  endAt,
  startAfter
} from "firebase/firestore";
import { signInWithEmailAndPassword, signOut, updatePassword } from "firebase/auth";
import {
  MapPoint, Checkpoint, LetterRequest, ResidentRegistration,
  RondaSchedule, RondaAttendance, RondaCheckLog, UMKM,
  OperationType, FirestoreErrorInfo, OfficialLetter,
  WaterMeterReading, WaterUtilitySettings, STBMRecord,
  Tenant, House, CashFlow, Official, HelpdeskTicket,
  FleetTenantMetrics, FleetAggregates, TenantFeeConfig,
  Report, SystemBroadcast, PlatformAuditEvent, LetterTemplate, SocialAidItem, SocialAidRecipient
} from "../../types";
import { toast } from "sonner";
import { DEFAULT_TENANT_ID, matchesTenant, updateTenantInMemory } from "../tenantService";

export { OperationType, isFirebaseConfigured };

export const SUPERADMIN_ALLOWED_WRITE_COLS = new Set([
  "tenants",
  "systemBroadcasts",
  "system_broadcasts",
  "systemAuditLogs",
  "system_audit_events",
  "globalLetterTemplates",
  "letter_templates",
  "letterTemplates",
  "platform_admins",
  "platformAdmins",
  "supportTickets",
  "support_tickets",
  "fcmTokens"
]);


export let supervisionReadOnlyActive = false;


export const setSupervisionReadOnlyMode = (active: boolean) => {
  supervisionReadOnlyActive = active;
};


export const isSupervisionReadOnlyMode = (): boolean => supervisionReadOnlyActive;


export const assertSupervisionWritable = (ref: any) => {
  if (!supervisionReadOnlyActive) return;
  const path: string = ref?.path || "";
  const colName = path.split("/")[0] || "";
  if (SUPERADMIN_ALLOWED_WRITE_COLS.has(colName)) return;
  toast.warning("Aksi Diblokir: Mode Supervisi Read-Only", {
    description: "Sesi inspeksi Super Admin dikunci agar tidak mengubah atau menghapus data internal RT."
  });
  throw new Error("SUPERVISION_READ_ONLY: Mutasi data RT diblokir dalam Mode Supervisi.");
};


export const addDoc: typeof fbAddDoc = ((ref: any, data: any) => {
  assertSupervisionWritable(ref);
  return fbAddDoc(ref, data);
}) as any;


export const updateDoc: typeof fbUpdateDoc = ((ref: any, ...args: any[]) => {
  assertSupervisionWritable(ref);
  return (fbUpdateDoc as any)(ref, ...args);
}) as any;


export const deleteDoc: typeof fbDeleteDoc = ((ref: any) => {
  assertSupervisionWritable(ref);
  return fbDeleteDoc(ref);
}) as any;


export const setDoc: typeof fbSetDoc = ((ref: any, data: any, options?: any) => {
  assertSupervisionWritable(ref);
  return options !== undefined ? fbSetDoc(ref, data, options) : fbSetDoc(ref, data);
}) as any;


// Multi-Tenant Active Scope & Filter
export let activeTenantScope: string = DEFAULT_TENANT_ID;


export const setActiveTenantScope = (tenantId: string) => {
  if (tenantId) {
    activeTenantScope = tenantId;
  }
};


export const getActiveTenantScope = (): string => {
  return activeTenantScope;
};


export const filterByActiveTenant = <T = any>(items: T[]): T[] => {
  return items.filter(item => matchesTenant((item as any)?.tenantId, activeTenantScope));
};


export const handleFirestoreError = (error: unknown, operationType: OperationType, path: string | null) => {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map((provider: any) => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', safeJsonStringify(errInfo));
  throw new Error(safeJsonStringify(errInfo));
};


// Collection References
export const HOUSES_COL = "houses";

export const ANNOUNCEMENTS_COL = "announcements";

export const CASHFLOW_COL = "cashFlow";

export const OFFICIALS_COL = "officials";

export const RONDA_COL = "ronda";

export const REPORTS_COL = "reports"; 

export const LETTERS_COL = "letters"; 

export const INVENTORY_COL = "inventory";

export const UMKM_COL = "umkm"; 

export const UMKM_ORDERS_COL = "umkmOrders";

export const NOTIFICATIONS_COL = "notifications";

export const RONDA_LOGS_COL = "rondaLogs";

export const PATROL_SESSIONS_COL = "patrolSessions";

export const BILLS_COL = "bills";

export const NEWS_COL = "news";

export const CHECKPOINTS_COL = "checkpoints";

export const MAP_POINTS_COL = "mapPoints";

export const DOCUMENTS_COL = "documents";

export const POPULATION_LOGS_COL = "populationLogs";

export const IURAN_PAYMENTS_COL = "iuranPayments";

export const RESIDENT_REGISTRATIONS_COL = "residentRegistrations";

export const GUEST_REPORTS_COL = "guestReports";

export const INVENTORY_LOGS_COL = "inventoryLogs";

export const AUDIT_LOGS_COL = "auditLogs";

export const ACTIVITIES_COL = "activities";

export const ATTENDANCE_COL = "attendance";

export const HEALTH_RECORDS_COL = "healthRecords";

export const FAQ_COL = "faq";

export const EVENTS_COL = "events";

export const WASTE_DEPOSITS_COL = "wasteDeposits";

export const INCOMING_MAILS_COL = "incomingMails";

export const PENDING_DEPOSITS_COL = "pendingDeposits";

export const WASTE_PRICES_COL = "wastePrices";

export const WASTE_BALANCES_COL = "wasteBalances";

export const DONATION_CAMPAIGNS_COL = "donationCampaigns";

export const DONATION_RECORDS_COL = "donationRecords";

export const PANIC_ALERTS_COL = "panicAlerts";

export const UPDATE_REQUESTS_COL = "updateRequests";

export const OFFICIAL_LETTERS_COL = "officialLetters";

export const FCM_TOKENS_COL = "fcmTokens";

export const CONFIGS_COL = "configs";

export const WATER_METER_READINGS_COL = "waterMeterReadings";

export const SYSTEM_BROADCASTS_COL = "systemBroadcasts";

export const SYSTEM_AUDIT_LOGS_COL = "systemAuditLogs";

export const GLOBAL_LETTER_TEMPLATES_COL = "globalLetterTemplates";


// --- AUDIT LOGS SERVICES ---
export const logAction = async (action: string, details: string) => {
    try {
        const user = auth.currentUser;
        await addDoc(collection(db, AUDIT_LOGS_COL), {
            adminEmail: user?.email || 'System',
            action,
            details,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, AUDIT_LOGS_COL);
    }
};


export const subscribeToAuditLogs = (callback: (data: any[]) => void) => {
    if (!isFirebaseConfigured || !db) return () => {};
    const q = query(collection(db, AUDIT_LOGS_COL), orderBy("timestamp", "desc"), limit(100));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(data);
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, AUDIT_LOGS_COL);
    });
};


export const safeJsonStringify = (data: any, space?: number): string => {
  try {
    return JSON.stringify(deepSanitize(data), null, space);
  } catch (e) {
    console.error("Safe JSON stringify failed:", e);
    const errMsg = e instanceof Error ? e.message : String(e);
    const sanitizedErrMsg = errMsg.replace(/"/g, '\\"').replace(/\n/g, '\\n');
    return `{"error": "Circular structure or complex object detected", "message": "${sanitizedErrMsg}"}`;
  }
};


export const deepSanitize = (data: any, seen = new WeakSet(), depth = 0): any => {
  // Prevent infinite recursion with a safety depth limit
  if (depth > 20) return "[Depth Limit]";
  
  if (data === null || data === undefined) return data;

  // Handle Firestore Timestamps beautifully by checking typical Timestamp members
  if (typeof data === 'object') {
    if (typeof data.toDate === 'function') {
      try {
        return data.toDate().toISOString();
      } catch (err) {
        // Fallback
      }
    }
    if (data.seconds !== undefined && data.nanoseconds !== undefined && typeof data.seconds === 'number' && typeof data.nanoseconds === 'number') {
      try {
        return new Date(data.seconds * 1000 + data.nanoseconds / 1000000).toISOString();
      } catch (err) {
        // Fallback
      }
    }
  }
  
  // Handle non-objects
  if (typeof data !== 'object') return data;
  
  // Handle Dates
  if (data instanceof Date) return data.toISOString();

  // Handle circular references
  if (seen.has(data)) return "[Circular]";
  
  // Avoid complex objects like Google Maps, DOM elements, or React elements
  try {
    const constructor = data.constructor;
    const constructorName = constructor?.name;
    
    // Check if it's a custom class instance
    const proto = Object.getPrototypeOf(data);
    const isCustomClass = proto !== null && proto !== Object.prototype && !Array.isArray(data) && !(data instanceof Date);
    
    // Detect internal/complex objects
    const isComplex = 
      isCustomClass ||
      data.nodeType || 
      data instanceof Element ||
      (typeof window !== 'undefined' && (
        data instanceof window.Node || 
        data instanceof window.Window || 
        data instanceof window.Document ||
        (window.Image && data instanceof window.Image)
      )) ||
      data.$$typeof || // React element
      (typeof constructorName === 'string' && (
        /^(Y2|Ka|Map|Marker|google|HTML|Window|Document|__)/i.test(constructorName) ||
        // Minified classes are often 1-2 chars
        (constructorName.length <= 2 && /^[A-Z]/.test(constructorName))
      )) ||
      data.gm_bindings_ || 
      data.gm_accessors_ ||
      data.__gm ||
      (typeof constructor === 'function' && (
        constructor.toString().includes('google.maps') ||
        constructor.toString().includes('gm_')
      )) ||
      data instanceof Promise ||
      typeof data.then === 'function' ||
      data instanceof Error ||
      data instanceof Map ||
      data instanceof Set ||
      data instanceof File ||
      data instanceof Blob ||
      data instanceof ArrayBuffer ||
      ArrayBuffer.isView(data);

    if (isComplex) return "[Complex Object]";
  } catch (e) {
    return "[Error Accessing]";
  }

  // Mark as seen BEFORE recursing
  seen.add(data);

  if (Array.isArray(data)) {
    return data
      .map(item => deepSanitize(item, seen, depth + 1))
      .filter(i => i !== undefined);
  }

  const clean: any = {};
  try {
    // For objects, we only want plain objects
    const keys = Object.keys(data);
    for (const key of keys) {
      // Skip internal properties
      if (key.startsWith('_') || key.startsWith('__') || key.startsWith('$')) continue;
      
      try {
        const value = data[key];
        if (value === undefined || typeof value === 'function') continue;
        
        // Extra check for 'src' property which often causes circularity in DOM/Image objects
        if (key === 'src' && (typeof value === 'object' || typeof value === 'function')) continue;

        const sanitized = deepSanitize(value, seen, depth + 1);
        if (sanitized !== undefined) {
          clean[key] = sanitized;
        }
      } catch (e) {
        // Skip properties that throw on access
      }
    }
  } catch (e) {
    return "[Complex Object]";
  }
  
  return clean;
};


// --- GENERIC SUBSCRIBE ---
export const subscribeToCollection = (
  colName: string, 
  callback: (data: any[]) => void, 
  onError?: (error: any) => void
) => {
  if (!isFirebaseConfigured || !db) {
    console.warn(`Firebase not configured, skipping subscription to ${colName}`);
    return () => {};
  }
  try {
    const q = query(collection(db, colName));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        ...doc.data(), 
        id: doc.id 
      }));
      callback(filterByActiveTenant(data));
    }, (error) => {
      if (onError) {
        onError(error);
      } else {
        console.warn(`Firestore subscription warning on ${colName}:`, error?.message || error);
        callback([]);
      }
    });
    return () => {
      try { unsubscribe(); } catch (err) { /* ignore teardown assertion */ }
    };
  } catch (err) {
    console.warn(`Firestore subscription setup error on ${colName}:`, err);
    return () => {};
  }
};


// --- OPTIMIZED REPORT SUBSCRIBE ---
export const subscribeToActiveReports = (callback: (data: any[]) => void) => {
  if (!isFirebaseConfigured || !db) return () => {};
  // Query only 'Baru' or 'Diproses' status
  const q = query(collection(db, REPORTS_COL), where('status', 'in', ['Baru', 'Diproses']));
  return onSnapshot(q, (snapshot) => {
    const data = snapshot.docs.map(doc => ({
      ...doc.data(),
      id: doc.id
    }));
    callback(data);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, REPORTS_COL);
  });
};


// --- NOTIFICATIONS (NEW) ---
export const subscribeToNotifications = (callback: (data: any[]) => void) => {
  // Order by date descending, limit to last 20 to avoid overload
  const q = query(collection(db, NOTIFICATIONS_COL), orderBy("date", "desc"), limit(20));
  return onSnapshot(q, (snapshot) => {
    const data = snapshot.docs.map(doc => ({
      ...doc.data(), 
      id: doc.id 
    }));
    callback(data);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, NOTIFICATIONS_COL);
  });
};


export const addNotificationToDb = async (notification: any) => {
    try {
        const { id, ...data } = notification;
        await addDoc(collection(db, NOTIFICATIONS_COL), deepSanitize(data));
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, NOTIFICATIONS_COL);
    }
};


export const deleteNotificationFromDb = async (id: string) => {
    try {
        await deleteDoc(doc(db, NOTIFICATIONS_COL, id));
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${NOTIFICATIONS_COL}/${id}`);
    }
};


export const deleteAllNotificationsFromDb = async () => {
    try {
        const q = query(collection(db, NOTIFICATIONS_COL));
        const snapshot = await getDocs(q);
        const deletePromises = snapshot.docs.map(docSnap => deleteDoc(doc(db, NOTIFICATIONS_COL, docSnap.id)).catch(err => {
            console.warn("Could not delete notification doc from Firestore:", err);
        }));
        await Promise.all(deletePromises);
    } catch (error) {
        console.warn("Handled firestore error during notification deletion:", error);
    }
};


export const markNotificationAsRead = async (id: string) => {
    try {
        await updateDoc(doc(db, NOTIFICATIONS_COL, id), { isRead: true });
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${NOTIFICATIONS_COL}/${id}`);
    }
};


export const formatHouseId = (houseId: string): string => {
    if (!houseId) return '';
    
    // Remove spaces and convert to uppercase
    let formatted = houseId.toUpperCase().replace(/\s+/g, '');
    
    // If it doesn't have a hyphen, try to insert one between block and number
    if (!formatted.includes('-')) {
        // Match pattern like C108 or C1008 or C18
        // We assume block is [A-Z]+ followed by some digits, and number is the last 1 or 2 digits
        const match = formatted.match(/^([A-Z]+\d+?)(\d{1,2})$/);
        if (match) {
            formatted = `${match[1]}-${match[2]}`;
        } else {
            // Fallback for simple patterns like C8
            const match2 = formatted.match(/^([A-Z]+)(\d+)$/);
            if (match2) {
                formatted = `${match2[1]}-${match2[2]}`;
            } else {
                // Another fallback for patterns like C10-08A (ignoring suffix for matching)
                const match3 = formatted.match(/^([A-Z]+\d+?)(\d{1,2})([A-Z]+)$/);
                if (match3) {
                    formatted = `${match3[1]}-${match3[2]}`;
                }
            }
        }
    }

    const parts = formatted.split('-');
    if (parts.length >= 2) {
        const block = parts[0];
        let num = parts[1];
        // Ensure number is 2 digits
        if (num.length === 1) {
            num = `0${num}`;
        } else if (num.length > 2) {
            // If someone entered C10-008, take last 2 digits
            num = num.slice(-2);
        }
        return `${block}-${num}`;
    }
    
    return formatted;
};


// --- 13. GALLERY ---
export const GALLERY_COL = "gallery";


// ==========================================
// RESIDENT VEHICLE MANAGEMENT (E-STIKER SATPAM)
// ==========================================
export const VEHICLES_COL = "residentVehicles";


// ==========================================
// ASSET BORROW REQUESTS (PEMINJAMAN INVENTARIS RT)
// ==========================================
export const BORROWS_COL = "assetBorrowRequests";


// ==========================================
// AGENDA KERJA BAKTI & GOTONG ROYONG RT 02
// ==========================================
export const COMMUNITY_WORKS_COL = "communityWorks";


// ==========================================
// LAPORAN BULANAN KEGIATAN & PROGRAM KERJA RT
// ==========================================
export const MONTHLY_ACTIVITY_REPORTS_COL = "monthlyActivityReports";


// ===================================================
// LAPORAN PERTANGGUNGJAWABAN (LPJ) TAHUNAN / SEMESTERAN RT
// ===================================================
export const ANNUAL_LPJ_REPORTS_COL = "annualLPJReports";


// ==========================================
// GENERIC FIRESTORE HELPERS
// ==========================================
export const addToCollection = async (collectionName: string, data: any) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        return await addDoc(collection(db, collectionName), {
            ...data,
            createdAt: new Date().toISOString()
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, collectionName);
    }
};


// --- 5 PILAR STBM DATA SERVICE ---
export const STBM_COL = "stbm_records";


// --- TENANTS SERVICES (MULTI-TENANT REGISTRATION) ---
export const TENANTS_COL = "tenants";


// --- SUPPORT TICKETS SERVICES (RT HELPDESK & SUPER ADMIN TRIAGE) ---
export const SUPPORT_TICKETS_COL = "supportTickets";


// --- SOCIAL AID & LOGISTICS DISTRIBUTION SERVICES (BANTUAN SOSIAL & SEMBAKO) ---
export const SOCIAL_AID_COL = "social_aid";


// --- DYNAMIC PLATFORM ADMINS (KELURAHAN & SUPER ADMIN RBAC) ---
export const PLATFORM_ADMINS_COL = "platform_admins";

