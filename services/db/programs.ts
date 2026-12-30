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
import { addDoc, updateDoc, deleteDoc, setDoc, activeTenantScope, filterByActiveTenant, handleFirestoreError, logAction, deepSanitize, STBM_COL, SOCIAL_AID_COL } from "./core";


export const subscribeToSTBMRecords = (callback: (records: STBMRecord[]) => void) => {
  if (!db) {
    const cached = localStorage.getItem(`${activeTenantScope}_stbm_records`);
    if (cached) {
      try {
        callback(JSON.parse(cached));
      } catch (e) {}
    }
    return () => {};
  }

  const q = query(collection(db, STBM_COL));
  return onSnapshot(q, (snapshot) => {
    const records = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as STBMRecord[];
    try {
      localStorage.setItem(`${activeTenantScope}_stbm_records`, JSON.stringify(records));
    } catch (e) {}
    const filtered = filterByActiveTenant(records);
    callback(filtered);
  }, (error) => {
    console.warn("STBM Firestore sync error, using local fallback:", error);
    const cached = localStorage.getItem(`${activeTenantScope}_stbm_records`);
    if (cached) {
      try {
        callback(JSON.parse(cached));
      } catch (e) {}
    }
  });
};


export const saveSTBMRecord = async (record: STBMRecord) => {
  const docId = record.id || `stbm_${record.houseId}`;
  const cleanData = deepSanitize({
    ...record,
    id: docId,
    tenantId: record.tenantId || activeTenantScope,
    updatedAt: new Date().toISOString()
  });

  // Update local cache immediately
  try {
    const cached = localStorage.getItem(`${activeTenantScope}_stbm_records`);
    const list: STBMRecord[] = cached ? JSON.parse(cached) : [];
    const idx = list.findIndex(r => r.id === docId || r.houseId === record.houseId);
    if (idx >= 0) {
      list[idx] = cleanData;
    } else {
      list.push(cleanData);
    }
    localStorage.setItem(`${activeTenantScope}_stbm_records`, JSON.stringify(list));
  } catch (e) {}

  if (!db) return;
  try {
    await setDoc(doc(db, STBM_COL, docId), cleanData, { merge: true });
  } catch (error) {
    console.error("Error saving STBM record to Firestore:", error);
    handleFirestoreError(error, OperationType.UPDATE, `${STBM_COL}/${docId}`);
  }
};


export const batchSaveSTBMRecords = async (records: STBMRecord[]) => {
  const cleanList = records.map(r => {
    const docId = r.id || `stbm_${r.houseId}`;
    return deepSanitize({
      ...r,
      id: docId,
      tenantId: r.tenantId || activeTenantScope,
      updatedAt: new Date().toISOString()
    }) as STBMRecord;
  });

  // Save to local cache
  try {
    const cached = localStorage.getItem(`${activeTenantScope}_stbm_records`);
    const list: STBMRecord[] = cached ? JSON.parse(cached) : [];
    const map = new Map<string, STBMRecord>();
    list.forEach(item => map.set(item.houseId, item));
    cleanList.forEach(item => map.set(item.houseId, item));
    const merged = Array.from(map.values());
    localStorage.setItem(`${activeTenantScope}_stbm_records`, JSON.stringify(merged));
  } catch (e) {}

  if (!db) return;
  try {
    const batch = writeBatch(db);
    cleanList.forEach(rec => {
      const docRef = doc(db, STBM_COL, rec.id);
      batch.set(docRef, rec, { merge: true });
    });
    await batch.commit();
  } catch (error) {
    console.error("Error batch saving STBM records:", error);
  }
};


export const subscribeToSocialAid = (callback: (data: SocialAidItem[]) => void) => {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }
  try {
    const q = query(collection(db, SOCIAL_AID_COL));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(docSnap => ({ ...docSnap.data(), id: docSnap.id } as SocialAidItem));
      const filtered = filterByActiveTenant(data).sort((a, b) => new Date(b.distributionDate || b.createdAt).getTime() - new Date(a.distributionDate || a.createdAt).getTime());
      callback(filtered);
    }, (error) => {
      if (error?.code !== 'permission-denied') {
        console.warn("Firestore social aid subscription fallback:", error);
      }
      callback([]);
    });
    return () => {
      try { unsubscribe(); } catch (e) {}
    };
  } catch (err) {
    console.warn("Firestore social aid setup error:", err);
    callback([]);
    return () => {};
  }
};


export const addSocialAidToDb = async (data: Partial<SocialAidItem>): Promise<string> => {
  if (!isFirebaseConfigured || !db) return Date.now().toString();
  try {
    const payload = {
      ...data,
      tenantId: activeTenantScope,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    const clean = deepSanitize(payload);
    const docRef = await addDoc(collection(db, SOCIAL_AID_COL), clean);
    logAction('Bantuan Sosial', `Menambahkan program bantuan sosial: ${data.title}`);
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, SOCIAL_AID_COL);
    throw error;
  }
};


export const updateSocialAidInDb = async (id: string, updates: Partial<SocialAidItem>): Promise<void> => {
  if (!isFirebaseConfigured || !db) return;
  try {
    const payload = {
      ...updates,
      updatedAt: new Date().toISOString()
    };
    const clean = deepSanitize(payload);
    await updateDoc(doc(db, SOCIAL_AID_COL, id), clean);
    logAction('Bantuan Sosial', `Memperbarui program bantuan sosial: ${updates.title || id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${SOCIAL_AID_COL}/${id}`);
    throw error;
  }
};


export const deleteSocialAidFromDb = async (id: string): Promise<void> => {
  if (!isFirebaseConfigured || !db) return;
  try {
    await deleteDoc(doc(db, SOCIAL_AID_COL, id));
    logAction('Bantuan Sosial', `Menghapus program bantuan sosial ID: ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${SOCIAL_AID_COL}/${id}`);
    throw error;
  }
};


const normalizeAidUnitKey = (block?: string, number?: string | number) => {
  return `${(block || '').trim().toUpperCase()}-${String(number ?? '').trim().padStart(2, '0')}`;
};


export const syncHouseToSocialAidPrograms = async (
  houseData: Partial<House> & { id: string },
  oldHouseId?: string
): Promise<void> => {
  if (!isFirebaseConfigured || !db) return;
  try {
    const targetUnitKey = normalizeAidUnitKey(houseData.block, houseData.number);
    const snap = await getDocs(collection(db, SOCIAL_AID_COL));
    if (snap.empty) return;

    for (const docSnap of snap.docs) {
      const aidData = docSnap.data() as SocialAidItem;
      const recipients = aidData.recipients || [];
      let hasChanges = false;

      const updatedRecipients = recipients.map(r => {
        const rUnitKey = normalizeAidUnitKey(r.block, r.number);
        const isMatch =
          r.houseId === houseData.id ||
          (oldHouseId && r.houseId === oldHouseId) ||
          (targetUnitKey !== '-00' && rUnitKey === targetUnitKey);

        if (!isMatch) return r;

        const nextHead = (houseData.headOfFamily && houseData.headOfFamily.trim() !== '' && houseData.headOfFamily !== 'Rumah Kosong')
          ? houseData.headOfFamily.trim()
          : r.headOfFamily;
        const nextReceivedBy = (r.status === 'Diterima' && (!r.receivedBy || r.receivedBy === r.headOfFamily))
          ? nextHead
          : r.receivedBy;
        const nextPhone = houseData.phone !== undefined ? (houseData.phone || '') : (r.phone || '');
        const nextPra = houseData.economicStatus !== undefined ? (houseData.economicStatus === 'Pra-Sejahtera') : Boolean(r.isPraSejahtera);
        const nextPKH = houseData.isPKH !== undefined ? Boolean(houseData.isPKH) : Boolean(r.isPKH);
        const nextBLT = houseData.isBLT !== undefined ? Boolean(houseData.isBLT) : Boolean(r.isBLT);
        const nextBPNT = houseData.isBPNT !== undefined ? Boolean(houseData.isBPNT) : Boolean(r.isBPNT);

        if (
          r.houseId !== houseData.id ||
          r.headOfFamily !== nextHead ||
          (r.receivedBy || '') !== (nextReceivedBy || '') ||
          (r.phone || '') !== nextPhone ||
          Boolean(r.isPraSejahtera) !== nextPra ||
          Boolean(r.isPKH) !== nextPKH ||
          Boolean(r.isBLT) !== nextBLT ||
          Boolean(r.isBPNT) !== nextBPNT
        ) {
          hasChanges = true;
          return {
            ...r,
            houseId: houseData.id,
            headOfFamily: nextHead,
            ...(nextReceivedBy ? { receivedBy: nextReceivedBy } : {}),
            block: houseData.block || r.block,
            number: houseData.number || r.number,
            phone: nextPhone,
            isPraSejahtera: nextPra,
            isPKH: nextPKH,
            isBLT: nextBLT,
            isBPNT: nextBPNT
          };
        }
        return r;
      });

      if (hasChanges) {
        await updateDoc(doc(db, SOCIAL_AID_COL, docSnap.id), deepSanitize({
          recipients: updatedRecipients,
          updatedAt: new Date().toISOString()
        }));
      }
    }
  } catch (error) {
    console.warn('Warning syncing house to social_aid programs:', error);
  }
};


export const toggleRecipientReceiptStatus = async (
  aidId: string, 
  houseId: string, 
  isReceived: boolean, 
  receivedBy?: string
): Promise<void> => {
  if (!isFirebaseConfigured || !db) return;
  try {
    const docRef = doc(db, SOCIAL_AID_COL, aidId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return;
    const currentData = snap.data() as SocialAidItem;
    const normalizedTarget = houseId.trim().toUpperCase();
    const updatedRecipients = (currentData.recipients || []).map(r => {
      const rUnitKey = normalizeAidUnitKey(r.block, r.number);
      if (r.houseId === houseId || rUnitKey === normalizedTarget) {
        return {
          ...r,
          houseId: houseId,
          status: (isReceived ? 'Diterima' : 'Menunggu') as any,
          receivedAt: isReceived ? new Date().toISOString() : undefined,
          receivedBy: isReceived ? (receivedBy || r.headOfFamily) : undefined
        };
      }
      return r;
    });
    
    // Auto complete status if all recipients have received
    const allReceived = updatedRecipients.length > 0 && updatedRecipients.every(r => r.status === 'Diterima');
    const newStatus = allReceived ? 'Selesai' : currentData.status === 'Draft' ? 'Berjalan' : currentData.status;

    await updateDoc(docRef, deepSanitize({
      recipients: updatedRecipients,
      status: newStatus,
      updatedAt: new Date().toISOString()
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${SOCIAL_AID_COL}/${aidId}/recipients`);
    throw error;
  }
};


export const updateRecipientPaymentAndReceipt = async (
  aidId: string,
  houseId: string,
  updates: {
    status?: 'Menunggu' | 'Diterima';
    receivedBy?: string;
    paymentStatus?: 'Lunas' | 'Belum Bayar' | 'Gratis';
    paidAmount?: number;
    paymentMethod?: 'Tunai' | 'QRIS' | 'Kas RT';
  }
): Promise<void> => {
  if (!isFirebaseConfigured || !db) return;
  try {
    const docRef = doc(db, SOCIAL_AID_COL, aidId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return;
    const currentData = snap.data() as SocialAidItem;
    const normalizedTarget = houseId.trim().toUpperCase();
    const updatedRecipients = (currentData.recipients || []).map(r => {
      const rUnitKey = normalizeAidUnitKey(r.block, r.number);
      if (r.houseId === houseId || rUnitKey === normalizedTarget) {
        const nextStatus = updates.status !== undefined ? updates.status : r.status;
        const nextPaymentStatus = updates.paymentStatus !== undefined ? updates.paymentStatus : r.paymentStatus;
        return {
          ...r,
          ...updates,
          houseId: houseId,
          status: nextStatus,
          paymentStatus: nextPaymentStatus,
          receivedAt: nextStatus === 'Diterima' ? (r.receivedAt || new Date().toISOString()) : undefined,
          paidAt: nextPaymentStatus === 'Lunas' ? (r.paidAt || new Date().toISOString()) : undefined
        };
      }
      return r;
    });

    const allReceived = updatedRecipients.length > 0 && updatedRecipients.every(r => r.status === 'Diterima');
    const newStatus = allReceived ? 'Selesai' : currentData.status === 'Draft' ? 'Berjalan' : currentData.status;

    await updateDoc(docRef, deepSanitize({
      recipients: updatedRecipients,
      status: newStatus,
      updatedAt: new Date().toISOString()
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${SOCIAL_AID_COL}/${aidId}/recipients`);
    throw error;
  }
};

