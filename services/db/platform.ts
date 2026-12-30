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
import { addDoc, updateDoc, deleteDoc, setDoc, activeTenantScope, handleFirestoreError, HOUSES_COL, CASHFLOW_COL, OFFICIALS_COL, REPORTS_COL, LETTERS_COL, CONFIGS_COL, SYSTEM_BROADCASTS_COL, SYSTEM_AUDIT_LOGS_COL, GLOBAL_LETTER_TEMPLATES_COL, deepSanitize, TENANTS_COL, SUPPORT_TICKETS_COL, PLATFORM_ADMINS_COL } from "./core";


export const subscribeToTenants = (callback: (tenants: Tenant[]) => void) => {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }
  const q = query(collection(db, TENANTS_COL));
  return onSnapshot(q, (snapshot) => {
    const data = snapshot.docs.map(docSnap => ({ ...docSnap.data(), id: docSnap.id } as Tenant));
    callback(data);
  }, (error) => {
    if (error?.code === 'permission-denied') {
      console.info("Firestore Tenants: Menggunakan konfigurasi tenant lokal (Cloud rules belum dideploy).");
    } else {
      console.warn("Firestore Tenants subscription fallback:", error);
    }
    callback([]);
  });
};


export const addTenantToDb = async (tenantData: Tenant): Promise<string> => {
  if (!isFirebaseConfigured || !db) return tenantData.id;
  try {
    const { id, ...data } = tenantData;
    const clean = deepSanitize(data);
    const docRef = doc(db, TENANTS_COL, id);
    await setDoc(docRef, clean, { merge: true });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, TENANTS_COL);
    throw error;
  }
};


export const updateTenantInDb = async (tenantId: string, updates: Partial<Tenant>): Promise<void> => {
  if (!isFirebaseConfigured || !db) return;
  try {
    const clean = deepSanitize(updates);
    const docRef = doc(db, TENANTS_COL, tenantId);
    await setDoc(docRef, clean, { merge: true });

    // Bidirectional sync: if this updated tenant is the active RT scope and has fee updates, sync to configs/system
    if (tenantId === activeTenantScope && updates.fees) {
      try {
        const configDocRef = doc(db, CONFIGS_COL, "system");
        const currentConfigSnap = await getDoc(configDocRef);
        const existingData = currentConfigSnap.exists() ? currentConfigSnap.data().data || {} : {};

        await setDoc(configDocRef, {
          type: "system",
          data: {
            ...existingData,
            sampahFee: updates.fees.sampahUmum ?? existingData.sampahFee,
            airFee: updates.fees.airFee ?? existingData.airFee,
            kasFee: updates.fees.kasFee ?? existingData.kasFee,
            sampahTiers: {
              umum: updates.fees.sampahUmum ?? existingData.sampahTiers?.umum ?? 20000,
              pkh: updates.fees.sampahPkh ?? existingData.sampahTiers?.pkh ?? 10000,
              pns: updates.fees.sampahPns ?? existingData.sampahTiers?.pns ?? 35000,
            }
          },
          updatedAt: new Date().toISOString()
        }, { merge: true });
      } catch (cErr) {
        console.warn("Non-fatal: Failed to sync fee updates to configs/system:", cErr);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${TENANTS_COL}/${tenantId}`);
    throw error;
  }
};


export const deleteTenantFromDb = async (tenantId: string): Promise<void> => {
  if (!isFirebaseConfigured || !db) return;
  try {
    const docRef = doc(db, TENANTS_COL, tenantId);
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${TENANTS_COL}/${tenantId}`);
    throw error;
  }
};

// --- FLEET LEVEL SUBSCRIPTIONS (SUPER ADMIN REALTIME RADAR) ---


export const subscribeToAllHouses = (callback: (houses: House[]) => void) => {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }
  try {
    const q = query(collection(db, HOUSES_COL));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(docSnap => ({
        ...docSnap.data(),
        id: docSnap.id
      } as House));
      callback(data);
    }, (error) => {
      console.warn("Firestore all houses subscription error:", error);
      callback([]);
    });
    return () => {
      try { unsubscribe(); } catch (e) { /* ignore teardown assertion */ }
    };
  } catch (err) {
    console.warn("Firestore all houses setup error:", err);
    callback([]);
    return () => {};
  }
};


export const subscribeToAllCashFlow = (callback: (cashFlow: CashFlow[]) => void) => {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }
  try {
    const q = query(collection(db, CASHFLOW_COL));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(docSnap => ({
        ...docSnap.data(),
        id: docSnap.id
      } as CashFlow));
      callback(data);
    }, (error) => {
      console.warn("Firestore all cashflow subscription error:", error);
      callback([]);
    });
    return () => {
      try { unsubscribe(); } catch (e) { /* ignore teardown assertion */ }
    };
  } catch (err) {
    console.warn("Firestore all cashflow setup error:", err);
    callback([]);
    return () => {};
  }
};


export const subscribeToAllOfficials = (callback: (officials: Official[]) => void) => {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }
  try {
    const q = query(collection(db, OFFICIALS_COL));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(docSnap => ({
        ...docSnap.data(),
        id: docSnap.id
      } as Official));
      callback(data);
    }, (error) => {
      console.warn("Firestore all officials subscription error:", error);
      callback([]);
    });
    return () => {
      try { unsubscribe(); } catch (e) { /* ignore teardown assertion */ }
    };
  } catch (err) {
    console.warn("Firestore all officials setup error:", err);
    callback([]);
    return () => {};
  }
};


export const subscribeToSupportTickets = (
  callback: (tickets: HelpdeskTicket[]) => void,
  tenantIdFilter?: string
) => {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }
  try {
    const q = query(collection(db, SUPPORT_TICKETS_COL));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      let data = snapshot.docs.map(docSnap => ({
        ...docSnap.data(),
        id: docSnap.id
      } as HelpdeskTicket));
      
      // Sort descending by createdAt
      data.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

      if (tenantIdFilter) {
        data = data.filter(t => matchesTenant(t.tenantId, tenantIdFilter));
      }
      callback(data);
    }, (error) => {
      console.warn("Firestore support tickets subscription error:", error);
      callback([]);
    });
    return () => {
      try { unsubscribe(); } catch (e) { /* ignore teardown assertion */ }
    };
  } catch (err) {
    console.warn("Firestore support tickets setup error:", err);
    callback([]);
    return () => {};
  }
};


export const createSupportTicket = async (ticketData: Omit<HelpdeskTicket, 'id'> & { id?: string }): Promise<string> => {
  if (!isFirebaseConfigured || !db) return ticketData.id || `TCK-${Date.now()}`;
  try {
    const clean = deepSanitize({
      ...ticketData,
      status: ticketData.status || 'open',
      createdAt: ticketData.createdAt || new Date().toISOString()
    });
    if (ticketData.id) {
      const docRef = doc(db, SUPPORT_TICKETS_COL, ticketData.id);
      await setDoc(docRef, clean, { merge: true });
      return ticketData.id;
    } else {
      const docRef = await addDoc(collection(db, SUPPORT_TICKETS_COL), clean);
      return docRef.id;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, SUPPORT_TICKETS_COL);
    throw error;
  }
};


export const updateSupportTicket = async (ticketId: string, updates: Partial<HelpdeskTicket>): Promise<void> => {
  if (!isFirebaseConfigured || !db) return;
  try {
    const clean = deepSanitize(updates);
    const docRef = doc(db, SUPPORT_TICKETS_COL, ticketId);
    await updateDoc(docRef, clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${SUPPORT_TICKETS_COL}/${ticketId}`);
    throw error;
  }
};


export const deleteSupportTicket = async (ticketId: string): Promise<void> => {
  if (!isFirebaseConfigured || !db) return;
  try {
    const docRef = doc(db, SUPPORT_TICKETS_COL, ticketId);
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${SUPPORT_TICKETS_COL}/${ticketId}`);
    throw error;
  }
};


// --- REALTIME FLEET AGGREGATES COMPUTATION ---
export const calculateFleetAggregates = (
  tenants: Tenant[],
  houses: House[],
  cashFlows: CashFlow[],
  tickets: HelpdeskTicket[] = [],
  officials: Official[] = [],
  reports: Report[] = [],
  letters: LetterRequest[] = []
): FleetAggregates => {
  const tenantMetrics: Record<string, FleetTenantMetrics> = {};

  let totalRegisteredDoors = 0;
  let totalOccupiedDoors = 0;
  let totalEmptyDoors = 0;
  let totalPopulation = 0;
  let totalFleetBalance = 0;
  let totalFleetIncome = 0;
  let totalFleetExpense = 0;
  let totalPaidDoors = 0;
  const totalReports = reports.length;
  const totalPendingReports = reports.filter(r => r.status === 'Baru' || r.status === 'Diproses').length;
  const totalLetters = letters.length;
  const totalPendingLetters = letters.filter(l => l.status === 'Menunggu' || (l.status as any) === 'Diproses').length;

  tenants.forEach(tenant => {
    const tHouses = houses.filter(h => matchesTenant(h.tenantId, tenant.id));
    const tCash = cashFlows.filter(c => matchesTenant(c.tenantId, tenant.id));
    const tOfficials = officials.filter(o => matchesTenant(o.tenantId, tenant.id));
    const tTickets = tickets.filter(t => matchesTenant(t.tenantId, tenant.id));
    const tReports = reports.filter(r => matchesTenant(r.tenantId, tenant.id));
    const tLetters = letters.filter(l => matchesTenant(l.tenantId, tenant.id));

    const realDoors = tHouses.length;
    const occupiedDoors = tHouses.filter(h => h.status === 'Occupied' || h.status === 'Business').length;
    const emptyDoors = tHouses.filter(h => h.status === 'Empty').length;

    const realResidents = tHouses.reduce((sum, h) => {
      const occ = Number(h.occupants);
      return sum + (occ > 0 ? occ : (h.headOfFamily ? 1 : 0));
    }, 0);

    const paidDoors = tHouses.filter(h => h.paymentStatus === 'Lunas').length;
    const complianceRate = realDoors > 0 ? Math.round((paidDoors / realDoors) * 100) : 0;

    const totalIncome = tCash
      .filter(c => c.type === 'Income' || (c.type as any) === 'income')
      .reduce((sum, c) => sum + (Number(c.amount) || 0), 0);

    const totalExpense = tCash
      .filter(c => c.type === 'Expense' || (c.type as any) === 'expense')
      .reduce((sum, c) => sum + (Number(c.amount) || 0), 0);

    const liveBalance = totalIncome - totalExpense;
    
    // Accurate official count (prefer real Firestore collection, avoid placeholder counting)
    let officialsCount = tOfficials.length;
    if (officialsCount === 0) {
      const isPlaceholder = (name?: string) => {
        const lower = (name || '').toLowerCase().trim();
        return !lower || lower.includes('sekretaris rt') || lower.includes('bendahara rt') || lower === 'belum ada' || lower === '-';
      };
      if (tenant.chairmanName && !isPlaceholder(tenant.chairmanName)) officialsCount++;
      if (tenant.secretaryName && !isPlaceholder(tenant.secretaryName)) officialsCount++;
      if (tenant.treasurerName && !isPlaceholder(tenant.treasurerName)) officialsCount++;
    }

    const openTicketsCount = tTickets.filter(t => t.status === 'open' || t.status === 'in_progress').length;
    const reportsCount = tReports.length;
    const pendingReportsCount = tReports.filter(r => r.status === 'Baru' || r.status === 'Diproses').length;
    const lettersCount = tLetters.length;
    const pendingLettersCount = tLetters.filter(l => l.status === 'Menunggu' || (l.status as any) === 'Diproses').length;

    tenantMetrics[tenant.id] = {
      tenantId: tenant.id,
      realDoors,
      occupiedDoors,
      emptyDoors,
      realResidents,
      paidDoors,
      complianceRate,
      liveBalance,
      totalIncome,
      totalExpense,
      officialsCount,
      openTicketsCount,
      reportsCount,
      pendingReportsCount,
      lettersCount,
      pendingLettersCount
    };

    totalRegisteredDoors += realDoors;
    totalOccupiedDoors += occupiedDoors;
    totalEmptyDoors += emptyDoors;
    totalPopulation += realResidents;
    totalFleetIncome += totalIncome;
    totalFleetExpense += totalExpense;
    totalFleetBalance += liveBalance;
    totalPaidDoors += paidDoors;
  });

  const averageCompliance = totalRegisteredDoors > 0
    ? Math.round((totalPaidDoors / totalRegisteredDoors) * 100)
    : 0;

  return {
    totalTenants: tenants.length,
    totalRegisteredDoors,
    totalOccupiedDoors,
    totalEmptyDoors,
    totalPopulation,
    totalFleetBalance,
    totalFleetIncome,
    totalFleetExpense,
    averageCompliance,
    totalReports,
    totalPendingReports,
    totalLetters,
    totalPendingLetters,
    tenantMetrics
  };
};


// --- REALTIME ALL-FLEET CIVIC SERVICES (REPORTS & LETTERS) ---
export const subscribeToAllReports = (callback: (reports: Report[]) => void) => {
  if (!isFirebaseConfigured || !db) return () => {};
  try {
    const q = query(collection(db, REPORTS_COL));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(docSnap => ({
        ...docSnap.data(),
        id: docSnap.id
      } as Report));
      data.sort((a, b) => new Date(b.date || (b as any).createdAt || 0).getTime() - new Date(a.date || (a as any).createdAt || 0).getTime());
      callback(data);
    }, (error) => {
      console.warn("Firestore all reports subscription error:", error);
      callback([]);
    });
    return () => {
      try { unsubscribe(); } catch (e) { /* ignore teardown assertion */ }
    };
  } catch (err) {
    console.warn("Firestore all reports setup error:", err);
    callback([]);
    return () => {};
  }
};


export const subscribeToAllLetters = (callback: (letters: LetterRequest[]) => void) => {
  if (!isFirebaseConfigured || !db) return () => {};
  try {
    const q = query(collection(db, LETTERS_COL));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(docSnap => ({
        ...docSnap.data(),
        id: docSnap.id
      } as LetterRequest));
      data.sort((a, b) => new Date(b.date || (b as any).createdAt || 0).getTime() - new Date(a.date || (a as any).createdAt || 0).getTime());
      callback(data);
    }, (error) => {
      console.warn("Firestore all letters subscription error:", error);
      callback([]);
    });
    return () => {
      try { unsubscribe(); } catch (e) { /* ignore teardown assertion */ }
    };
  } catch (err) {
    console.warn("Firestore all letters setup error:", err);
    callback([]);
    return () => {};
  }
};


// --- REALTIME SYSTEM BROADCASTS ---
export const subscribeToSystemBroadcasts = (callback: (broadcasts: SystemBroadcast[]) => void) => {
  if (!isFirebaseConfigured || !db) return () => {};
  try {
    const q = query(collection(db, SYSTEM_BROADCASTS_COL));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(docSnap => ({
        ...docSnap.data(),
        id: docSnap.id
      } as SystemBroadcast));
      data.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      callback(data);
    }, (error) => {
      if (error?.code === 'permission-denied') {
        console.info("Firestore Broadcasts: Sistem siaran cloud belum aktif (Cloud rules belum dideploy).");
      } else {
        console.warn("Firestore system broadcasts subscription error:", error);
      }
      callback([]);
    });
    return () => {
      try { unsubscribe(); } catch (e) { /* ignore teardown assertion */ }
    };
  } catch (err) {
    console.warn("Firestore system broadcasts setup error:", err);
    callback([]);
    return () => {};
  }
};


export const createSystemBroadcast = async (broadcast: Omit<SystemBroadcast, 'id'> & { id?: string }): Promise<string> => {
  if (!isFirebaseConfigured || !db) return broadcast.id || `bc-${Date.now()}`;
  try {
    const clean = deepSanitize({
      ...broadcast,
      createdAt: broadcast.createdAt || new Date().toISOString(),
      isActive: broadcast.isActive ?? true
    });
    if (broadcast.id) {
      await setDoc(doc(db, SYSTEM_BROADCASTS_COL, broadcast.id), clean, { merge: true });
      return broadcast.id;
    } else {
      const docRef = await addDoc(collection(db, SYSTEM_BROADCASTS_COL), clean);
      return docRef.id;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, SYSTEM_BROADCASTS_COL);
    throw error;
  }
};


export const updateSystemBroadcast = async (id: string, updates: Partial<SystemBroadcast>): Promise<void> => {
  if (!isFirebaseConfigured || !db) return;
  try {
    const clean = deepSanitize(updates);
    await updateDoc(doc(db, SYSTEM_BROADCASTS_COL, id), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${SYSTEM_BROADCASTS_COL}/${id}`);
    throw error;
  }
};


export const deleteSystemBroadcast = async (id: string): Promise<void> => {
  if (!isFirebaseConfigured || !db) return;
  try {
    await deleteDoc(doc(db, SYSTEM_BROADCASTS_COL, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${SYSTEM_BROADCASTS_COL}/${id}`);
    throw error;
  }
};


// --- REALTIME SYSTEM AUDIT LOGS ---
export const subscribeToSystemAuditLogs = (callback: (logs: PlatformAuditEvent[]) => void, limitCount: number = 100) => {
  if (!isFirebaseConfigured || !db) return () => {};
  try {
    const q = query(collection(db, SYSTEM_AUDIT_LOGS_COL), limit(limitCount));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(docSnap => ({
        ...docSnap.data(),
        id: docSnap.id
      } as PlatformAuditEvent));
      data.sort((a, b) => new Date(b.timestamp || (b as any).createdAt || 0).getTime() - new Date(a.timestamp || (a as any).createdAt || 0).getTime());
      callback(data);
    }, (error) => {
      console.warn("Firestore system audit logs subscription error:", error);
      callback([]);
    });
    return () => {
      try { unsubscribe(); } catch (e) { /* ignore teardown assertion */ }
    };
  } catch (err) {
    console.warn("Firestore system audit logs setup error:", err);
    callback([]);
    return () => {};
  }
};


export const logPlatformAuditEvent = async (event: Omit<PlatformAuditEvent, 'id'> & { id?: string }): Promise<string> => {
  if (!isFirebaseConfigured || !db) return event.id || `audit-${Date.now()}`;
  try {
    const clean = deepSanitize({
      ...event,
      timestamp: event.timestamp || new Date().toISOString()
    });
    if (event.id) {
      await setDoc(doc(db, SYSTEM_AUDIT_LOGS_COL, event.id), clean, { merge: true });
      return event.id;
    } else {
      const docRef = await addDoc(collection(db, SYSTEM_AUDIT_LOGS_COL), clean);
      return docRef.id;
    }
  } catch (error) {
    console.warn("Failed to write platform audit event to Firestore:", error);
    return event.id || '';
  }
};


export const clearSystemAuditLogs = async (): Promise<void> => {
  if (!isFirebaseConfigured || !db) return;
  try {
    const snap = await getDocs(query(collection(db, SYSTEM_AUDIT_LOGS_COL), limit(100)));
    const batch = writeBatch(db);
    snap.docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    console.warn("Failed to clear audit logs:", error);
  }
};


// --- REALTIME GLOBAL LETTER TEMPLATES ---
export const subscribeToGlobalLetterTemplates = (callback: (templates: LetterTemplate[]) => void) => {
  if (!isFirebaseConfigured || !db) return () => {};
  try {
    const q = query(collection(db, GLOBAL_LETTER_TEMPLATES_COL));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(docSnap => ({
        ...docSnap.data(),
        id: docSnap.id
      } as LetterTemplate));
      callback(data);
    }, (error) => {
      console.warn("Firestore global letter templates subscription error:", error);
      callback([]);
    });
    return () => {
      try { unsubscribe(); } catch (e) { /* ignore teardown assertion */ }
    };
  } catch (err) {
    console.warn("Firestore global letter templates setup error:", err);
    callback([]);
    return () => {};
  }
};


export const deployGlobalLetterTemplates = async (templates: LetterTemplate[]): Promise<void> => {
  if (!isFirebaseConfigured || !db) return;
  try {
    const batch = writeBatch(db);
    templates.forEach(tpl => {
      const docRef = doc(db, GLOBAL_LETTER_TEMPLATES_COL, tpl.id);
      batch.set(docRef, deepSanitize(tpl), { merge: true });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, GLOBAL_LETTER_TEMPLATES_COL);
    throw error;
  }
};




export interface PlatformAdminEntry {
  email: string;
  role: 'super_admin' | 'kelurahan_officer' | 'support_agent';
  name: string;
  addedAt: string;
}


export const subscribeToPlatformAdmins = (callback: (admins: PlatformAdminEntry[]) => void) => {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }
  try {
    const q = query(collection(db, PLATFORM_ADMINS_COL));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(docSnap => ({
        ...docSnap.data(),
        email: docSnap.data().email || docSnap.id
      } as PlatformAdminEntry));
      callback(data);
    }, (error) => {
      if (error?.code !== 'permission-denied') {
        console.warn("Firestore platform_admins subscription notice:", error);
      }
      callback([]);
    });
    return () => {
      try { unsubscribe(); } catch (e) {}
    };
  } catch (err) {
    callback([]);
    return () => {};
  }
};


export const savePlatformAdminToDb = async (entry: PlatformAdminEntry): Promise<void> => {
  if (!isFirebaseConfigured || !db) return;
  const cleanEmail = entry.email.trim().toLowerCase();
  const docRef = doc(db, PLATFORM_ADMINS_COL, cleanEmail);
  await setDoc(docRef, deepSanitize({
    ...entry,
    email: cleanEmail,
    updatedAt: new Date().toISOString()
  }), { merge: true });
};


export const deletePlatformAdminFromDb = async (email: string): Promise<void> => {
  if (!isFirebaseConfigured || !db) return;
  const cleanEmail = email.trim().toLowerCase();
  await deleteDoc(doc(db, PLATFORM_ADMINS_COL, cleanEmail));
};


export const checkIsPlatformAdminInDb = async (email?: string | null): Promise<PlatformAdminEntry | null> => {
  if (!email || !isFirebaseConfigured || !db) return null;
  try {
    const cleanEmail = email.trim().toLowerCase();
    const docSnap = await getDoc(doc(db, PLATFORM_ADMINS_COL, cleanEmail));
    if (docSnap.exists()) {
      return docSnap.data() as PlatformAdminEntry;
    }
    return null;
  } catch {
    return null;
  }
};

