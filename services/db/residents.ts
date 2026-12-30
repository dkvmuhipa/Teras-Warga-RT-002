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
import { addDoc, updateDoc, deleteDoc, setDoc, activeTenantScope, filterByActiveTenant, handleFirestoreError, HOUSES_COL, ANNOUNCEMENTS_COL, CASHFLOW_COL, OFFICIALS_COL, RONDA_COL, REPORTS_COL, LETTERS_COL, INVENTORY_COL, UMKM_COL, UMKM_ORDERS_COL, RONDA_LOGS_COL, PATROL_SESSIONS_COL, NEWS_COL, POPULATION_LOGS_COL, IURAN_PAYMENTS_COL, RESIDENT_REGISTRATIONS_COL, GUEST_REPORTS_COL, ACTIVITIES_COL, ATTENDANCE_COL, HEALTH_RECORDS_COL, FAQ_COL, EVENTS_COL, logAction, deepSanitize, addNotificationToDb, formatHouseId, GALLERY_COL } from "./core";


// --- 1. HOUSES (WARGA) ---
export const addHouse = async (houseData: any) => {
  try {
    const cleanData = deepSanitize(houseData);
    if (!cleanData) return;
    if (!cleanData.tenantId) cleanData.tenantId = activeTenantScope;

    const now = new Date().toISOString();
    if (!cleanData.createdAt) cleanData.createdAt = now;
    cleanData.updatedAt = now;

    if (cleanData.id) {
       await setDoc(doc(db, HOUSES_COL, cleanData.id), cleanData, { merge: true });
    } else {
       await addDoc(collection(db, HOUSES_COL), cleanData);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, HOUSES_COL);
  }
};


export const updateHouseData = async (id: string, updates: any) => {
    try {
      const cleanUpdates = deepSanitize(updates);
      cleanUpdates.updatedAt = new Date().toISOString();
      
      // 1. Direct doc reference check
      const directRef = doc(db, HOUSES_COL, id);
      const directSnap = await getDoc(directRef);
      if (directSnap.exists()) {
        await setDoc(directRef, cleanUpdates, { merge: true });
        return;
      }

      // 2. If direct doc does not exist, try resolving by block and number (e.g. C10-16)
      const parts = id.split('-');
      if (parts.length >= 2) {
        const block = parts[0].trim().toUpperCase();
        const number = parts[1].trim();
        const numClean = number.replace(/^0+/, '');
        const numPadded = number.padStart(2, '0');

        const q = query(collection(db, HOUSES_COL), where("block", "==", block));
        const qSnap = await getDocs(q);
        const match = qSnap.docs.find(d => {
          const dNum = (d.data().number || '').toString();
          return dNum === number || dNum === numClean || dNum === numPadded;
        });

        if (match) {
          await setDoc(doc(db, HOUSES_COL, match.id), cleanUpdates, { merge: true });
          return;
        }
      }

      // 3. Fallback: write to directRef
      await setDoc(directRef, cleanUpdates, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${HOUSES_COL}/${id}`);
    }
};


export const deleteHouseFromDb = async (id: string) => {
  try {
    await deleteDoc(doc(db, HOUSES_COL, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${HOUSES_COL}/${id}`);
  }
};


/**
 * Mendapatkan label tampilan rumah yang ramah pengguna (misal: Blok C10 No. 08)
 */
export const getHouseDisplayLabel = (houseId: string, houses?: any[]): string => {
    if (!houseId) return '-';
    const formattedId = formatHouseId(houseId);
    
    if (houses) {
        const house = houses.find(h => formatHouseId(h.id) === formattedId);
        if (house && house.block && house.number) {
            return `Blok ${house.block} No. ${house.number}`;
        }
    }

    // Fallback: Parse from ID string (e.g. C10-08)
    const parts = formattedId.split('-');
    if (parts.length === 2) {
        return `Blok ${parts[0]} No. ${parts[1]}`;
    }
    
    return `Blok ${formattedId}`;
};


export const isHouseTrulyOccupied = (house?: any | null): boolean => {
    if (!house) return false;
    // Status eksplisit Empty atau Vacant
    if (house.status === 'Empty' || house.status === 'Vacant') return false;

    // Jika rumah berstatus 'Visiting' (Rumah Singgah / Rutin Dikunjungi Pemilik)
    // Meskipun penghuni harian 0 jiwa, rumah ini SUDAH ADA PEMILIKNYA & BUKAN kavling kosong terlantar.
    if (house.status === 'Visiting') {
        const owner = (house.headOfFamily || house.ownerName || '').trim().toLowerCase();
        if (owner && owner !== '-' && owner !== 'kosong' && owner !== 'belum ada') {
            return true;
        }
    }

    const head = (house.headOfFamily || house.ownerName || '').trim().toLowerCase();
    // Jika nama kepala keluarga kosong atau bernilai placeholder
    if (!head || head === '-' || head === 'kosong' || head === 'belum ada' || head === 'belum berpenghuni' || head === 'tidak ada' || head === 'n/a') {
        return false;
    }

    // Tempat usaha aktif
    if (house.status === 'Business') {
        return true;
    }

    // Jika jumlah penghuni 0 dan bukan tempat usaha atau visiting -> KOSONG
    if (house.occupants === 0) {
        return false;
    }

    return house.status === 'Occupied';
};


export const checkHouseOccupied = async (houseId: string): Promise<boolean> => {
    try {
        const formattedHouseId = formatHouseId(houseId);
        const docRef = doc(db, HOUSES_COL, formattedHouseId);
        const snapshot = await getDoc(docRef);
        if (snapshot.exists()) {
            const data = snapshot.data();
            return isHouseTrulyOccupied(data);
        }
        return false;
    } catch (error) {
        handleFirestoreError(error, OperationType.GET, `${HOUSES_COL}/${formatHouseId(houseId)}`);
        return false;
    }
};


export const checkHouseExists = async (houseId: string): Promise<boolean> => {
    try {
        const formattedHouseId = formatHouseId(houseId);
        const docRef = doc(db, HOUSES_COL, formattedHouseId);
        const snapshot = await getDoc(docRef);
        return snapshot.exists();
    } catch (error) {
        handleFirestoreError(error, OperationType.GET, `${HOUSES_COL}/${formatHouseId(houseId)}`);
        return false;
    }
};


export const validateResidentAccess = async (houseId: string, code: string): Promise<boolean> => {
    try {
        const formattedHouseId = formatHouseId(houseId);
        console.log(`Validating access for houseId: ${houseId} -> formatted: ${formattedHouseId}`);
        console.log(`Input code: ${code}`);

        let data: any = null;

        // Try direct document ID first
        const docRef = doc(db, HOUSES_COL, formattedHouseId);
        const snapshot = await getDoc(docRef);
        
        if (snapshot.exists()) {
            data = snapshot.data();
        } else {
            // If not found by ID, try finding by block and number (handles case and padding differences)
            const parts = formattedHouseId.split('-');
            if (parts.length >= 2) {
                const block = parts[0].toUpperCase();
                const number = parts[1];
                
                // Targeted query by block rather than scanning the entire collection
                const q = query(collection(db, HOUSES_COL), where('block', '==', block));
                const querySnapshot = await getDocs(q);
                let candidates = querySnapshot.docs.map(doc => doc.data());

                if (candidates.length === 0) {
                    const fallbackQ = query(collection(db, HOUSES_COL), where('number', '==', number));
                    const fallbackSnap = await getDocs(fallbackQ);
                    candidates = fallbackSnap.docs.map(doc => doc.data());
                }
                
                data = candidates.find(h => {
                    const hBlock = String(h.block || '').toUpperCase().trim();
                    const hNum = String(h.number || '').toUpperCase().trim();
                    const hNumPadded = hNum.length === 1 ? `0${hNum}` : hNum;
                    return hBlock === block && (hNum === number || hNumPadded === number);
                });
            }
        }

        if (data) {
            console.log(`Found house data:`, data);
            
            if (!data.accessCode) return false;

            const dbCodeClean = String(data.accessCode).toUpperCase().replace(/[\s-]+/g, '');
            const inputCodeClean = String(code).toUpperCase().replace(/[\s-]+/g, '');
            
            // Handle both legacy format (C10-08-SHEA) and new format (123456)
            const parts = String(data.accessCode).split('-');
            const suffix = parts.length > 1 ? parts[parts.length - 1] : String(data.accessCode);
            const suffixClean = suffix.toUpperCase().replace(/[\s-]+/g, '');

            // Allow exact match OR if the user only typed the suffix
            // This works for both "123456" === "123456" and "SHEA" === "SHEA"
            const isValid = inputCodeClean.length > 0 && (dbCodeClean === inputCodeClean || suffixClean === inputCodeClean);
            
            console.log(`Validation result: ${isValid}`);
            return isValid;
        } else {
            console.log(`House document not found for ${formattedHouseId}`);
        }
        return false;
    } catch (error) {
        handleFirestoreError(error, OperationType.GET, HOUSES_COL);
        return false;
    }
};


export const validateOfficerAccessByName = async (name: string, code: string): Promise<boolean> => {
    try {
        if (!name || !code) return false;
        
        // Query house document where headOfFamily matches (case-insensitive done via clean match or simple equal)
        const q = query(collection(db, HOUSES_COL), where("headOfFamily", "==", name));
        const querySnapshot = await getDocs(q);
        
        if (querySnapshot.empty) {
            // Try matching with case-insensitive search if direct exact match fails
            const allSnap = await getDocs(collection(db, HOUSES_COL));
            const foundDoc = allSnap.docs.find(d => {
                const data = d.data();
                return String(data.headOfFamily || '').trim().toLowerCase() === name.trim().toLowerCase();
            });
            
            if (foundDoc) {
                const data = foundDoc.data();
                if (!data.accessCode) return false;
                const dbCodeClean = String(data.accessCode).toUpperCase().replace(/[\s-]+/g, '');
                const inputCodeClean = String(code).toUpperCase().replace(/[\s-]+/g, '');
                return dbCodeClean === inputCodeClean;
            }
            return false;
        }
        
        const data = querySnapshot.docs[0].data();
        if (!data.accessCode) return false;
        
        const dbCodeClean = String(data.accessCode).toUpperCase().replace(/[\s-]+/g, '');
        const inputCodeClean = String(code).toUpperCase().replace(/[\s-]+/g, '');
        return dbCodeClean === inputCodeClean;
    } catch (error) {
        handleFirestoreError(error, OperationType.GET, HOUSES_COL);
        return false;
    }
};


export const generateAllAccessCodes = async (houses: any[]) => {
  try {
    console.log(`Mulai generate PIN untuk ${houses.length} data warga...`);
    const MAX_BATCH_SIZE = 400; 
    let batch = writeBatch(db);
    let operationCount = 0;
    let generatedCount = 0;

    const commitBatch = async () => {
        await batch.commit();
        batch = writeBatch(db);
        operationCount = 0;
    };

    for (const house of houses) {
       // Hanya generate jika belum ada accessCode, atau accessCode hanya berisi spasi/strip
       if (house.accessCode && house.accessCode.trim() !== '' && house.accessCode.trim() !== '-') continue;

       const newCode = Math.floor(100000 + Math.random() * 900000).toString();
       const ref = doc(db, HOUSES_COL, house.id);
       batch.update(ref, { accessCode: newCode });
       
       operationCount++;
       generatedCount++;
       if (operationCount >= MAX_BATCH_SIZE) await commitBatch();
    }

    if (operationCount > 0) {
      await batch.commit();
    }
    console.log(`Generate PIN massal selesai. ${generatedCount} PIN dibuat.`);
    return generatedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, HOUSES_COL);
    throw error;
  }
};


export const batchUpdateHouses = async (housesData: any[]) => {
  try {
    console.log(`Mulai import ${housesData.length} data warga...`);
    const MAX_BATCH_SIZE = 400; 
    let batch = writeBatch(db);
    let operationCount = 0;

    const commitBatch = async () => {
        await batch.commit();
        batch = writeBatch(db);
        operationCount = 0;
    };

    for (const house of housesData) {
       const cleanData = deepSanitize(house);
       if (!cleanData || !cleanData.id) continue;
       if (!cleanData.tenantId) cleanData.tenantId = activeTenantScope;
       cleanData.updatedAt = new Date().toISOString();
       
       const ref = doc(db, HOUSES_COL, cleanData.id);
       batch.set(ref, cleanData, { merge: true });
       
       operationCount++;
       if (operationCount >= MAX_BATCH_SIZE) await commitBatch();
    }

    if (operationCount > 0) {
      await batch.commit();
    }
    console.log("Import data warga selesai.");
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, HOUSES_COL);
    throw error;
  }
};


export const resetHouseData = async (newHouses: any[]) => {
  try {
    console.log("Mulai migrasi data warga...");
    const snapshot = await getDocs(collection(db, HOUSES_COL));
    
    const MAX_BATCH_SIZE = 400; 
    let batch = writeBatch(db);
    let operationCount = 0;

    const commitBatch = async () => {
        await batch.commit();
        batch = writeBatch(db);
        operationCount = 0;
    };

    for (const doc of snapshot.docs) {
      batch.delete(doc.ref);
      operationCount++;
      if (operationCount >= MAX_BATCH_SIZE) await commitBatch();
    }

    for (const house of newHouses) {
       const cleanData = deepSanitize(house);
       if (!cleanData) continue;
       
       const ref = doc(db, HOUSES_COL, house.id); 
       batch.set(ref, cleanData);
       
       operationCount++;
       if (operationCount >= MAX_BATCH_SIZE) await commitBatch();
    }

    if (operationCount > 0) {
      await batch.commit();
    }
    console.log("Migrasi data warga selesai.");
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, HOUSES_COL);
    throw error;
  }
};


// --- 2. ANNOUNCEMENTS ---
export const addAnnouncementToDb = async (announcement: any) => {
  try {
    const { id, ...data } = announcement; 
    const clean = deepSanitize(data);
    if (!clean.tenantId) clean.tenantId = activeTenantScope;
    await addDoc(collection(db, ANNOUNCEMENTS_COL), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ANNOUNCEMENTS_COL);
  }
};


export const deleteAnnouncementFromDb = async (id: string) => {
  try {
    await deleteDoc(doc(db, ANNOUNCEMENTS_COL, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${ANNOUNCEMENTS_COL}/${id}`);
  }
};


export const updateAnnouncementInDb = async (id: string, updates: any) => {
  try {
    await updateDoc(doc(db, ANNOUNCEMENTS_COL, id), deepSanitize(updates));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${ANNOUNCEMENTS_COL}/${id}`);
  }
};


export const addIuranPaymentToDb = async (payment: any) => {
    try {
        const clean = deepSanitize(payment);
        if (!clean.tenantId) clean.tenantId = activeTenantScope;
        await addDoc(collection(db, IURAN_PAYMENTS_COL), clean);
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, IURAN_PAYMENTS_COL);
    }
};


export const subscribeToIuranPayments = (callback: (data: any[]) => void) => {
    if (!isFirebaseConfigured || !db) return () => {};
    const q = query(collection(db, IURAN_PAYMENTS_COL), orderBy("date", "desc"));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(filterByActiveTenant(data));
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, IURAN_PAYMENTS_COL);
    });
};


export const deleteIuranPaymentFromDb = async (id: string) => {
    try {
        await deleteDoc(doc(db, IURAN_PAYMENTS_COL, id));
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${IURAN_PAYMENTS_COL}/${id}`);
    }
};


export const checkWasteRetribution = async (houseId: string): Promise<{ paid: boolean; month: string; isMandatory: boolean; dayOfMonth: number }> => {
    try {
        const now = new Date();
        const dayOfMonth = now.getDate();
        const currentMonth = now.toLocaleString('id-ID', { month: 'long', year: 'numeric' });
        // Mandatory check starts from the 20th of the month
        const isMandatory = dayOfMonth >= 20;

        // Simplify query to avoid composite index requirement
        const q = query(
            collection(db, IURAN_PAYMENTS_COL), 
            where("houseId", "==", houseId)
        );
        const snapshot = await getDocs(q);
        const payments = snapshot.docs.map(doc => doc.data());
        // Filter by month on client side
        const currentMonthPayments = payments.filter((p: any) => p.month === currentMonth);
        
        const hasPaidSampah = currentMonthPayments.some((p: any) => p.type === 'Sampah' || p.type === 'Both');
        const hasPaidAir = currentMonthPayments.some((p: any) => p.type === 'Air' || p.type === 'Both');
        
        const isPaid = hasPaidSampah && hasPaidAir;
        
        return { 
            paid: isPaid, 
            month: currentMonth, 
            isMandatory, 
            dayOfMonth 
        };
    } catch (error) {
        handleFirestoreError(error, OperationType.GET, IURAN_PAYMENTS_COL);
        return { paid: false, month: '', isMandatory: false, dayOfMonth: 1 };
    }
};


export const updateIuranPaymentInDb = async (id: string, updates: any) => {
    try {
        await updateDoc(doc(db, IURAN_PAYMENTS_COL, id), deepSanitize(updates));
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${IURAN_PAYMENTS_COL}/${id}`);
    }
};


// --- RESIDENT REGISTRATIONS ---
export const addResidentRegistrationToDb = async (registration: any) => {
    try {
        const clean = deepSanitize(registration);
        if (!clean.tenantId) clean.tenantId = activeTenantScope;
        await addDoc(collection(db, RESIDENT_REGISTRATIONS_COL), clean);
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, RESIDENT_REGISTRATIONS_COL);
    }
};


export const subscribeToResidentRegistrations = (callback: (data: ResidentRegistration[]) => void) => {
    if (!isFirebaseConfigured || !db) return () => {};
    const q = query(collection(db, RESIDENT_REGISTRATIONS_COL), orderBy("date", "desc"));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })) as ResidentRegistration[];
        callback(filterByActiveTenant(data));
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, RESIDENT_REGISTRATIONS_COL);
    });
};


export const updateResidentRegistrationInDb = async (id: string, updates: any) => {
    try {
        await updateDoc(doc(db, RESIDENT_REGISTRATIONS_COL, id), deepSanitize(updates));
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${RESIDENT_REGISTRATIONS_COL}/${id}`);
    }
};


export const deleteResidentRegistrationFromDb = async (id: string) => {
    try {
        await deleteDoc(doc(db, RESIDENT_REGISTRATIONS_COL, id));
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${RESIDENT_REGISTRATIONS_COL}/${id}`);
    }
};


// --- ACTIVITIES SERVICES ---
export const subscribeToActivities = (callback: (data: any[]) => void) => {
    if (!isFirebaseConfigured || !db) return () => {};
    const q = query(collection(db, ACTIVITIES_COL), orderBy("date", "desc"));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(data);
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, ACTIVITIES_COL);
    });
};


export const addActivityToDb = async (activity: any) => {
    try {
        const { id, ...data } = activity;
        await addDoc(collection(db, ACTIVITIES_COL), deepSanitize(data));
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, ACTIVITIES_COL);
    }
};


export const updateActivityInDb = async (id: string, updates: any) => {
    try {
        await updateDoc(doc(db, ACTIVITIES_COL, id), deepSanitize(updates));
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${ACTIVITIES_COL}/${id}`);
    }
};


export const deleteActivityFromDb = async (id: string) => {
    try {
        await deleteDoc(doc(db, ACTIVITIES_COL, id));
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${ACTIVITIES_COL}/${id}`);
    }
};


// --- ATTENDANCE SERVICES ---
export const subscribeToAttendance = (activityId: string, callback: (data: any[]) => void) => {
    // Simplify query to avoid composite index requirement (where + orderBy)
    const q = query(collection(db, ATTENDANCE_COL), where("activityId", "==", activityId));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        // Sort on client side
        data.sort((a: any, b: any) => {
            const dateA = new Date(a.timestamp || 0).getTime();
            const dateB = new Date(b.timestamp || 0).getTime();
            return dateB - dateA;
        });
        callback(data);
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, ATTENDANCE_COL);
    });
};


export const addAttendanceToDb = async (attendance: any) => {
    try {
        const { id, ...data } = attendance;
        await addDoc(collection(db, ATTENDANCE_COL), deepSanitize(data));
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, ATTENDANCE_COL);
    }
};


export const deleteAttendanceFromDb = async (id: string) => {
    try {
        await deleteDoc(doc(db, ATTENDANCE_COL, id));
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${ATTENDANCE_COL}/${id}`);
    }
};


// --- HEALTH RECORDS SERVICES ---
export const subscribeToHealthRecords = (callback: (data: any[]) => void) => {
    if (!isFirebaseConfigured || !db) return () => {};
    const q = query(collection(db, HEALTH_RECORDS_COL), orderBy("date", "desc"));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(data);
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, HEALTH_RECORDS_COL);
    });
};


export const addHealthRecordToDb = async (record: any) => {
    try {
        const { id, ...data } = record;
        await addDoc(collection(db, HEALTH_RECORDS_COL), deepSanitize(data));
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, HEALTH_RECORDS_COL);
    }
};


export const updateHealthRecordInDb = async (id: string, updates: any) => {
    try {
        await updateDoc(doc(db, HEALTH_RECORDS_COL, id), deepSanitize(updates));
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${HEALTH_RECORDS_COL}/${id}`);
    }
};


export const deleteHealthRecordFromDb = async (id: string) => {
    try {
        await deleteDoc(doc(db, HEALTH_RECORDS_COL, id));
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${HEALTH_RECORDS_COL}/${id}`);
    }
};


// --- FAQ SERVICES ---
export const subscribeToFAQ = (callback: (data: any[]) => void) => {
    const q = query(collection(db, FAQ_COL));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(data);
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, FAQ_COL);
    });
};


export const addFAQToDb = async (faq: any) => {
    try {
        const { id, ...data } = faq;
        await addDoc(collection(db, FAQ_COL), deepSanitize(data));
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, FAQ_COL);
    }
};


export const updateFAQInDb = async (id: string, updates: any) => {
    try {
        await updateDoc(doc(db, FAQ_COL, id), deepSanitize(updates));
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${FAQ_COL}/${id}`);
    }
};


export const deleteFAQFromDb = async (id: string) => {
    try {
        await deleteDoc(doc(db, FAQ_COL, id));
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${FAQ_COL}/${id}`);
    }
};


// --- EVENTS SERVICES ---
export const subscribeToEvents = (callback: (data: any[]) => void) => {
    if (!isFirebaseConfigured || !db) return () => {};
    const q = query(collection(db, EVENTS_COL), orderBy("date", "asc"));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(filterByActiveTenant(data));
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, EVENTS_COL);
    });
};


export const addEventToDb = async (event: any) => {
    try {
        const { id, ...data } = event;
        const clean = deepSanitize(data);
        if (!clean.tenantId) clean.tenantId = activeTenantScope;
        await addDoc(collection(db, EVENTS_COL), clean);
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, EVENTS_COL);
    }
};


export const updateEventInDb = async (id: string, updates: any) => {
    try {
        await updateDoc(doc(db, EVENTS_COL, id), deepSanitize(updates));
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${EVENTS_COL}/${id}`);
    }
};


export const deleteEventFromDb = async (id: string) => {
    try {
        await deleteDoc(doc(db, EVENTS_COL, id));
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${EVENTS_COL}/${id}`);
    }
};


// --- 3. CASHFLOW ---
export const addTransactionToDb = async (transaction: any) => {
  try {
    const { id, ...data } = transaction;
    const clean = deepSanitize(data);
    if (!clean.tenantId) clean.tenantId = activeTenantScope;
    await addDoc(collection(db, CASHFLOW_COL), clean);
    await logAction('Catat Keuangan', `${data.type}: ${data.description} - Rp ${data.amount.toLocaleString()}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, CASHFLOW_COL);
  }
};


export const updateTransactionInDb = async (id: string, updates: any) => {
  try { 
    await updateDoc(doc(db, CASHFLOW_COL, id), deepSanitize(updates)); 
    await logAction('Update Keuangan', `Mengubah transaksi ID: ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${CASHFLOW_COL}/${id}`);
  }
};


export const deleteTransactionFromDb = async (id: string) => {
  try { 
    await deleteDoc(doc(db, CASHFLOW_COL, id)); 
    await logAction('Hapus Keuangan', `Menghapus transaksi ID: ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${CASHFLOW_COL}/${id}`);
  }
};


// --- 4. OFFICIALS ---
export const addOfficialToDb = async (official: any) => {
  try {
    const { id, ...data } = official;
    const clean = deepSanitize(data);
    if (!clean.tenantId) clean.tenantId = activeTenantScope;
    await addDoc(collection(db, OFFICIALS_COL), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, OFFICIALS_COL);
  }
};


export const updateOfficialInDb = async (id: string, updates: any) => {
  try {
    await updateDoc(doc(db, OFFICIALS_COL, id), deepSanitize(updates));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${OFFICIALS_COL}/${id}`);
  }
};


export const deleteOfficialFromDb = async (id: string) => {
  try {
    await deleteDoc(doc(db, OFFICIALS_COL, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${OFFICIALS_COL}/${id}`);
  }
};


// --- 5. REPORTS ---
export const subscribeToHouseReports = (houseId: string, callback: (data: any[]) => void) => {
    // Simplify query to avoid composite index requirement (where + orderBy)
    const q = query(
        collection(db, REPORTS_COL), 
        where("reporterHouseId", "==", houseId)
    );
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        // Sort on client side
        data.sort((a: any, b: any) => {
            const dateA = new Date(a.date || 0).getTime();
            const dateB = new Date(b.date || 0).getTime();
            return dateB - dateA;
        });
        callback(data);
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, REPORTS_COL);
    });
};


export const addReportToDb = async (report: any) => {
  try {
    const { id, ...data } = report;
    const clean = deepSanitize(data);
    if (!clean.tenantId) clean.tenantId = activeTenantScope;
    await addDoc(collection(db, REPORTS_COL), clean);
    
    // Add notification for admin
    await addNotificationToDb({
      title: 'Laporan Warga Baru',
      message: `Ada laporan baru dari ${data.reporterName} (Rumah ${data.reporterHouseId}): ${data.type}`,
      type: 'Report',
      date: new Date().toISOString(),
      isRead: false
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, REPORTS_COL);
  }
};


export const updateReportStatus = async (id: string, status: string) => {
  try {
    await updateDoc(doc(db, REPORTS_COL, id), { status });
    await logAction('Update Laporan', `Mengubah status laporan ID: ${id} menjadi ${status}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${REPORTS_COL}/${id}`);
  }
};


export const archiveOldReports = async (days: number = 30) => {
  try {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);
    const cutoffStr = cutoffDate.toISOString();

    // Simplify query to avoid composite index requirement
    const q = query(collection(db, REPORTS_COL), where("status", "==", "Selesai"));
    const snapshot = await getDocs(q);
    
    const batch = writeBatch(db);
    let count = 0;
    snapshot.docs.forEach(doc => {
      const data = doc.data();
      if ((data.date || '') < cutoffStr && !data.archived) {
        batch.update(doc.ref, { archived: true });
        count++;
      }
    });
    
    if (count > 0) {
      await batch.commit();
    }
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, REPORTS_COL);
    return 0;
  }
};


export const deleteReportFromDb = async (id: string) => {
  try {
    await deleteDoc(doc(db, REPORTS_COL, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${REPORTS_COL}/${id}`);
  }
};


// --- 6. LETTERS ---
export const addLetterToDb = async (letter: any) => {
  try {
    const { id, ...data } = letter;
    const clean = deepSanitize(data);
    if (!clean.tenantId) clean.tenantId = activeTenantScope;
    await addDoc(collection(db, LETTERS_COL), clean);

    // Add notification for admin
    await addNotificationToDb({
      title: 'Permohonan Surat Baru',
      message: `Ada permohonan surat ${data.type} baru dari ${data.applicantName || data.name || 'Warga'} (Rumah ${data.houseId})`,
      type: 'Letter',
      date: new Date().toISOString(),
      isRead: false
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, LETTERS_COL);
  }
};


export const updateLetterStatus = async (id: string, status: string, letterNumber?: string) => {
  try { 
    const updates: any = { status };
    if (letterNumber) updates.letterNumber = letterNumber;
    await updateDoc(doc(db, LETTERS_COL, id), updates); 
    await logAction('Update Surat', `Mengubah status surat ID: ${id} menjadi ${status}${letterNumber ? ' (No: ' + letterNumber + ')' : ''}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${LETTERS_COL}/${id}`);
  }
};


export const updateLetterInDb = async (id: string, updates: Partial<LetterRequest>) => {
  try {
    await updateDoc(doc(db, LETTERS_COL, id), deepSanitize(updates));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${LETTERS_COL}/${id}`);
  }
};


export const archiveOldLetters = async (days: number = 30) => {
  try {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);
    const cutoffStr = cutoffDate.toISOString();

    // Simplify query to avoid composite index requirement
    const q = query(collection(db, LETTERS_COL), where("status", "in", ["Disetujui", "Ditolak"]));
    const snapshot = await getDocs(q);
    
    const batch = writeBatch(db);
    let count = 0;
    snapshot.docs.forEach(doc => {
      const data = doc.data();
      if ((data.date || '') < cutoffStr && !data.archived) {
        batch.update(doc.ref, { archived: true });
        count++;
      }
    });
    
    if (count > 0) {
      await batch.commit();
    }
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, LETTERS_COL);
    return 0;
  }
};


export const deleteLetterFromDb = async (id: string) => {
  try {
    await deleteDoc(doc(db, LETTERS_COL, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${LETTERS_COL}/${id}`);
  }
};


export const getLetterById = async (id: string) => {
  try {
    const docRef = doc(db, LETTERS_COL, id);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return { ...docSnap.data(), id: docSnap.id };
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${LETTERS_COL}/${id}`);
    return null;
  }
};


export const getReportById = async (id: string) => {
  try {
    // Also support checking in REPORTS_COL
    const docRef = doc(db, REPORTS_COL, id);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return { ...docSnap.data(), id: docSnap.id };
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${REPORTS_COL}/${id}`);
    return null;
  }
};


export const getGuestReportById = async (id: string) => {
  try {
    const docRef = doc(db, GUEST_REPORTS_COL, id);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return { ...docSnap.data(), id: docSnap.id };
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${GUEST_REPORTS_COL}/${id}`);
    return null;
  }
};


export const getPopulationLogById = async (id: string) => {
  try {
    const docRef = doc(db, POPULATION_LOGS_COL, id);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return { ...docSnap.data(), id: docSnap.id };
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${POPULATION_LOGS_COL}/${id}`);
    return null;
  }
};


export const getRequestsByPhoneOrHouse = async (phone?: string, houseId?: string) => {
  try {
    const results: any[] = [];
    const cleanPhone = phone ? phone.trim().replace(/\D/g, '') : '';
    const cleanHouse = houseId ? houseId.trim().toLowerCase() : '';

    if (!cleanPhone && !cleanHouse) return [];

    // Let's fetch all 4 collections in parallel
    const [lettersSnap, reportsSnap, guestReportsSnap, populationLogsSnap] = await Promise.all([
      getDocs(collection(db, LETTERS_COL)),
      getDocs(collection(db, REPORTS_COL)),
      getDocs(collection(db, GUEST_REPORTS_COL)),
      getDocs(collection(db, POPULATION_LOGS_COL))
    ]);

    // Helper to match phone suffix (to match 0812... with 62812... or +62812...)
    const phoneMatches = (val: any) => {
      if (!val || !cleanPhone) return false;
      const valStr = String(val).replace(/\D/g, '');
      if (valStr === cleanPhone) return true;
      if (cleanPhone.length >= 9 && valStr.endsWith(cleanPhone.slice(-9))) return true;
      if (valStr.length >= 9 && cleanPhone.endsWith(valStr.slice(-9))) return true;
      return false;
    };

    // Helper to match houseId
    const houseMatches = (val: any) => {
      if (!val || !cleanHouse) return false;
      const valStr = String(val).trim().toLowerCase();
      return valStr === cleanHouse || 
             valStr.replace(/\D/g, '') === cleanHouse.replace(/\D/g, '') ||
             valStr.includes(cleanHouse) ||
             cleanHouse.includes(valStr);
    };

    // 1. Letters
    lettersSnap.forEach(d => {
      const data = d.data();
      const matchPhone = cleanPhone && (phoneMatches(data.phone) || phoneMatches(data.applicantPhone) || phoneMatches(data.whatsapp));
      const matchHouse = cleanHouse && (houseMatches(data.houseId) || houseMatches(data.reporterHouseId));
      
      const isMatch = (cleanPhone && cleanHouse) ? (matchPhone && matchHouse) : (matchPhone || matchHouse);
      
      if (isMatch) {
        results.push({
          ...data,
          id: d.id,
          category: 'Surat',
          title: data.title || `Surat ${data.type || data.requestType || 'Pengantar'}`
        });
      }
    });

    // 2. Reports
    reportsSnap.forEach(d => {
      const data = d.data();
      const matchPhone = cleanPhone && (phoneMatches(data.phone) || phoneMatches(data.reporterPhone) || phoneMatches(data.whatsapp));
      const matchHouse = cleanHouse && (houseMatches(data.houseId) || houseMatches(data.reporterHouseId) || houseMatches(data.hostHouseId) || houseMatches(data.reporterHouseId));
      
      const isMatch = (cleanPhone && cleanHouse) ? (matchPhone && matchHouse) : (matchPhone || matchHouse);
      
      if (isMatch) {
        results.push({
          ...data,
          id: d.id,
          category: 'Laporan',
          title: data.title || `Laporan ${data.type || 'Aduan'}`
        });
      }
    });

    // 3. Guest Reports
    guestReportsSnap.forEach(d => {
      const data = d.data();
      const matchPhone = cleanPhone && (phoneMatches(data.phone) || phoneMatches(data.reporterPhone) || phoneMatches(data.whatsapp) || phoneMatches(data.hostPhone));
      const matchHouse = cleanHouse && (houseMatches(data.houseId) || houseMatches(data.reporterHouseId) || houseMatches(data.hostHouseId));
      
      const isMatch = (cleanPhone && cleanHouse) ? (matchPhone && matchHouse) : (matchPhone || matchHouse);
      
      if (isMatch) {
        results.push({
          ...data,
          id: d.id,
          category: 'Tamu',
          title: data.title || `Lapor Tamu: ${data.guestName || 'Tamu Bermalam'}`
        });
      }
    });

    // 4. Population Logs
    populationLogsSnap.forEach(d => {
      const data = d.data();
      const matchPhone = cleanPhone && phoneMatches(data.phone);
      const matchHouse = cleanHouse && (houseMatches(data.houseId) || houseMatches(data.reporterHouseId));
      
      const isMatch = (cleanPhone && cleanHouse) ? (matchPhone && matchHouse) : (matchPhone || matchHouse);
      
      if (isMatch) {
        results.push({
          ...data,
          id: d.id,
          category: 'Mutasi',
          title: data.title || `${data.type === 'Newcomer' ? 'Warga Baru' : 'Mutasi Warga'}: ${data.name || data.reporterName || 'Sensus'}`
        });
      }
    });

    // Sort by Date descending
    results.sort((a, b) => {
      const dateA = new Date(a.date || a.createdAt || 0).getTime();
      const dateB = new Date(b.date || b.createdAt || 0).getTime();
      return dateB - dateA;
    });

    return results;
  } catch (error) {
    console.error("Error searching requests:", error);
    return [];
  }
};


// --- 6.5 MUTATIONS ---
export const addPopulationLogToDb = async (log: any) => {
  try {
    const { id, ...data } = log;
    await addDoc(collection(db, POPULATION_LOGS_COL), deepSanitize({
      ...data,
      isGenerated: data.isGenerated ?? false
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, POPULATION_LOGS_COL);
  }
};


export const updatePopulationLogToDb = async (id: string, updates: any) => {
  try {
    const { id: _, ...data } = updates;
    await updateDoc(doc(db, POPULATION_LOGS_COL, id), deepSanitize(data));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${POPULATION_LOGS_COL}/${id}`);
  }
};


export const deletePopulationLogFromDb = async (id: string) => {
  try {
    await deleteDoc(doc(db, POPULATION_LOGS_COL, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${POPULATION_LOGS_COL}/${id}`);
  }
};


export const markPopulationLogsAsGenerated = async (month: string) => {
    try {
        // Fetch all logs within the month that are not yet marked as generated
        const q = query(
            collection(db, POPULATION_LOGS_COL),
            orderBy("date"),
            startAt(month),
            endAt(month + "\uf8ff")
        );
        const snapshot = await getDocs(q);
        const batch = writeBatch(db);
        let count = 0;

        snapshot.docs.forEach((doc) => {
            const data = doc.data();
            if (!data.isGenerated) {
                batch.update(doc.ref, { isGenerated: true });
                count++;
            }
        });

        if (count > 0) {
            await batch.commit();
        }
        return count;
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, POPULATION_LOGS_COL);
        return 0;
    }
};


export const unmarkPopulationLogsAsGenerated = async (month: string) => {
    try {
        const q = query(
            collection(db, POPULATION_LOGS_COL),
            orderBy("date"),
            startAt(month),
            endAt(month + "\uf8ff")
        );
        const snapshot = await getDocs(q);
        const batch = writeBatch(db);
        let count = 0;

        snapshot.docs.forEach((doc) => {
            const data = doc.data();
            if (data.isGenerated) {
                batch.update(doc.ref, { isGenerated: false });
                count++;
            }
        });

        if (count > 0) {
            await batch.commit();
        }
        return count;
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, POPULATION_LOGS_COL);
        return 0;
    }
};


export const markAllLogsBeforeDateAsGenerated = async (beforeDate: string) => {
    try {
        const q = query(
            collection(db, POPULATION_LOGS_COL),
            orderBy("date"),
            endAt(beforeDate)
        );
        const snapshot = await getDocs(q);
        const batch = writeBatch(db);
        let count = 0;

        snapshot.docs.forEach((doc) => {
            const data = doc.data();
            if (!data.isGenerated) {
                batch.update(doc.ref, { isGenerated: true });
                count++;
            }
        });

        if (count > 0) {
            await batch.commit();
        }
        return count;
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, POPULATION_LOGS_COL);
        return 0;
    }
};


export const unmarkAllLogsBeforeDateAsGenerated = async (beforeDate: string) => {
    try {
        const q = query(
            collection(db, POPULATION_LOGS_COL),
            orderBy("date"),
            endAt(beforeDate)
        );
        const snapshot = await getDocs(q);
        const batch = writeBatch(db);
        let count = 0;

        snapshot.docs.forEach((doc) => {
            const data = doc.data();
            if (data.isGenerated) {
                batch.update(doc.ref, { isGenerated: false });
                count++;
            }
        });

        if (count > 0) {
            await batch.commit();
        }
        return count;
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, POPULATION_LOGS_COL);
        return 0;
    }
};


export const addPopulationReportToDb = async (report: any) => {
  try {
    const { id, ...data } = report;
    await addDoc(collection(db, "populationReports"), deepSanitize(data));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, "populationReports");
  }
};


export const updatePopulationReportToDb = async (id: string, updates: any) => {
  try {
    const { id: _, ...data } = updates;
    await updateDoc(doc(db, "populationReports", id), deepSanitize(data));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `populationReports/${id}`);
  }
};


export const deletePopulationReportFromDb = async (id: string) => {
  try {
    await deleteDoc(doc(db, "populationReports", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `populationReports/${id}`);
  }
};


export const subscribeToPopulationLogs = (callback: (data: any[]) => void) => {
  const q = query(collection(db, POPULATION_LOGS_COL), orderBy("date", "desc"));
  return onSnapshot(q, (snapshot) => {
    const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
    callback(data);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, POPULATION_LOGS_COL);
  });
};


// --- 7. INVENTORY ---
export const addInventoryToDb = async (item: any) => {
    try {
        const { id, ...data } = item;
        const clean = deepSanitize(data);
        if (!clean.tenantId) clean.tenantId = activeTenantScope;
        await addDoc(collection(db, INVENTORY_COL), clean);
        await logAction('Tambah Inventaris', `Menambahkan barang: ${data.name}`);
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, INVENTORY_COL);
    }
};


export const updateInventoryInDb = async (id: string, updates: any) => {
    try { 
      await updateDoc(doc(db, INVENTORY_COL, id), deepSanitize(updates)); 
      await logAction('Update Inventaris', `Mengubah data barang ID: ${id}`);
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${INVENTORY_COL}/${id}`);
    }
};


export const deleteInventoryFromDb = async (id: string) => {
    try { 
      await deleteDoc(doc(db, INVENTORY_COL, id)); 
      await logAction('Hapus Inventaris', `Menghapus barang ID: ${id}`);
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${INVENTORY_COL}/${id}`);
    }
};


// --- 8. RONDA ---
export const updateRondaSchedule = async (id: string, members: string[]) => {
    try {
        await updateDoc(doc(db, RONDA_COL, id), { members });
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${RONDA_COL}/${id}`);
    }
};


export const updateRondaScheduleFull = async (id: string, data: Partial<RondaSchedule>) => {
    try {
        const { id: _, ...cleanData } = data;
        await updateDoc(doc(db, RONDA_COL, id), deepSanitize(cleanData));
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${RONDA_COL}/${id}`);
    }
};


export const addRondaAttendance = async (data: Omit<RondaAttendance, 'id'>) => {
    try {
        const docRef = await addDoc(collection(db, "rondaAttendance"), deepSanitize(data));
        return docRef.id;
    } catch (error) { 
        handleFirestoreError(error, OperationType.CREATE, "rondaAttendance");
        return null;
    }
};


export const updateRondaAttendance = async (id: string, data: Partial<RondaAttendance>) => {
    try {
        const { id: _, ...cleanData } = data;
        await updateDoc(doc(db, "rondaAttendance", id), deepSanitize(cleanData));
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `rondaAttendance/${id}`);
    }
};


export const getRondaAttendance = (callback: (data: RondaAttendance[]) => void) => {
    const q = query(collection(db, "rondaAttendance"), orderBy('date', 'desc'), limit(100));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as RondaAttendance));
        callback(data);
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, "rondaAttendance");
    });
};


export const updateRondaShifts = async (id: string, shifts: any[]) => {
    try {
        await updateDoc(doc(db, RONDA_COL, id), { shifts });
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${RONDA_COL}/${id}`);
    }
};


export const addRondaSwapRequest = async (request: any) => {
    try {
        await addDoc(collection(db, "rondaSwapRequests"), deepSanitize(request));
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, "rondaSwapRequests");
    }
};


export const updateRondaSwapRequestStatus = async (id: string, status: string) => {
    try {
        await updateDoc(doc(db, "rondaSwapRequests", id), { status });
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `rondaSwapRequests/${id}`);
    }
};


export const subscribeToRondaSwapRequests = (callback: (data: any[]) => void) => {
    const q = query(collection(db, "rondaSwapRequests"), orderBy("timestamp", "desc"));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(data);
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, "rondaSwapRequests");
    });
};


// --- 9. UMKM ---
export const addUMKMToDb = async (umkm: any) => {
  try {
    const { id, ...data } = umkm;
    const clean = deepSanitize(data);
    if (!clean.tenantId) clean.tenantId = activeTenantScope;
    await addDoc(collection(db, UMKM_COL), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, UMKM_COL);
  }
};


export const updateUMKMInDb = async (id: string, updates: any) => {
  try {
    await updateDoc(doc(db, UMKM_COL, id), deepSanitize(updates));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${UMKM_COL}/${id}`);
  }
};


export const deleteUMKMFromDb = async (id: string) => {
  try {
    await deleteDoc(doc(db, UMKM_COL, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${UMKM_COL}/${id}`);
  }
};


export const addUMKMOrderToDb = async (order: any) => {
  try {
    const { id, ...data } = order;
    await addDoc(collection(db, UMKM_ORDERS_COL), deepSanitize(data));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, UMKM_ORDERS_COL);
  }
};


export const updateUMKMOrderStatus = async (id: string, status: string) => {
  try {
    await updateDoc(doc(db, UMKM_ORDERS_COL, id), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${UMKM_ORDERS_COL}/${id}`);
  }
};


export const subscribeToUMKMOrders = (callback: (data: any[]) => void) => {
  const q = query(collection(db, UMKM_ORDERS_COL), orderBy("orderDate", "desc"));
  return onSnapshot(q, (snapshot) => {
    const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
    callback(data);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, UMKM_ORDERS_COL);
  });
};


// --- 11. RONDA LOGS (DIGITAL SISKAMLING) ---
export const addRondaLog = async (log: any) => {
  try {
    const { id, ...data } = log;
    await addDoc(collection(db, RONDA_LOGS_COL), deepSanitize(data));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, RONDA_LOGS_COL);
  }
};


export const subscribeToRondaLogs = (callback: (data: any[]) => void) => {
  // Order by timestamp descending, limit to recent logs
  const q = query(collection(db, RONDA_LOGS_COL), orderBy("timestamp", "desc"), limit(50));
  return onSnapshot(q, (snapshot) => {
    const data = snapshot.docs.map(doc => ({
      ...doc.data(), 
      id: doc.id 
    }));
    callback(data);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, RONDA_LOGS_COL);
  });
};


// --- 11.5 PATROL SESSIONS ---
export const startPatrolSession = async (officerName: string) => {
    try {
        const session = {
            officerName,
            startTime: new Date().toISOString(),
            visitedCheckpoints: [],
            status: 'Ongoing'
        };
        const docRef = await addDoc(collection(db, PATROL_SESSIONS_COL), deepSanitize(session));
        return docRef.id;
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, PATROL_SESSIONS_COL);
    }
};


export const visitCheckpoint = async (sessionId: string, checkpointId: string) => {
    try {
        const sessionRef = doc(db, PATROL_SESSIONS_COL, sessionId);
        const sessionSnap = await getDoc(sessionRef);
        if (sessionSnap.exists()) {
            const data = sessionSnap.data();
            const visited = data.visitedCheckpoints || [];
            if (!visited.includes(checkpointId)) {
                await updateDoc(sessionRef, { visitedCheckpoints: [...visited, checkpointId] });
            }
        }
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${PATROL_SESSIONS_COL}/${sessionId}`);
    }
};


export const finishPatrolSession = async (sessionId: string) => {
    try {
        await updateDoc(doc(db, PATROL_SESSIONS_COL, sessionId), { 
            endTime: new Date().toISOString(),
            status: 'Completed' 
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${PATROL_SESSIONS_COL}/${sessionId}`);
    }
};


export const updatePatrolLocation = async (sessionId: string, x: number, y: number) => {
    try {
        await updateDoc(doc(db, PATROL_SESSIONS_COL, sessionId), { 
            currentLocation: { x, y }
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${PATROL_SESSIONS_COL}/${sessionId}`);
    }
};


export const subscribeToActivePatrols = (callback: (data: any[]) => void) => {
    const q = query(collection(db, PATROL_SESSIONS_COL), where("status", "==", "Ongoing"));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(data);
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, PATROL_SESSIONS_COL);
    });
};


export const addGalleryItemToDb = async (item: any) => {
  try {
    const { id, ...data } = item;
    await addDoc(collection(db, GALLERY_COL), deepSanitize(data));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, GALLERY_COL);
  }
};


export const deleteGalleryItemFromDb = async (id: string) => {
  try {
    await deleteDoc(doc(db, GALLERY_COL, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${GALLERY_COL}/${id}`);
  }
};


export const subscribeToGallery = (callback: (data: any[]) => void) => {
  if (!isFirebaseConfigured || !db) return () => {};
  const q = query(collection(db, GALLERY_COL), orderBy("date", "desc"));
  return onSnapshot(q, (snapshot) => {
    const data = snapshot.docs.map(doc => ({
      ...doc.data(), 
      id: doc.id 
    }));
    callback(data);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, GALLERY_COL);
  });
};


// --- 14. NEWS ---
export const addNewsToDb = async (news: any) => {
  try {
    const { id, ...data } = news;
    await addDoc(collection(db, NEWS_COL), deepSanitize(data));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, NEWS_COL);
  }
};


export const updateNewsInDb = async (id: string, updates: any) => {
  try {
    await updateDoc(doc(db, NEWS_COL, id), deepSanitize(updates));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${NEWS_COL}/${id}`);
  }
};


export const deleteNewsFromDb = async (id: string) => {
  try {
    await deleteDoc(doc(db, NEWS_COL, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${NEWS_COL}/${id}`);
  }
};


export const subscribeToNews = (callback: (data: any[]) => void) => {
  if (!isFirebaseConfigured || !db) return () => {};
  const q = query(collection(db, NEWS_COL), orderBy("date", "desc"));
  return onSnapshot(q, (snapshot) => {
    const data = snapshot.docs.map(doc => ({
      ...doc.data(), 
      id: doc.id 
    }));
    callback(filterByActiveTenant(data));
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, NEWS_COL);
  });
};



// --- VALIDASI ANTI-DUPLIKASI NIK ---
export interface NikDuplicateResult {
  isDuplicate: boolean;
  houseId?: string;
  residentName?: string;
  role?: string;
}


/**
 * Memeriksa apakah NIK sudah digunakan oleh warga lain (Kepala Keluarga atau Anggota Keluarga)
 */
export const checkNikDuplicate = (
  nik: string,
  currentHouseId?: string,
  houses?: any[]
): NikDuplicateResult => {
  const cleanNik = (nik || "").toString().trim().replace(/[^0-9]/g, '');
  if (!cleanNik || cleanNik.length < 10 || cleanNik === '0000000000000000' || !houses || !Array.isArray(houses)) {
    return { isDuplicate: false };
  }

  const currentFormatted = currentHouseId ? formatHouseId(currentHouseId) : null;

  for (const house of houses) {
    const houseFormatted = formatHouseId(house.id);
    const isSameHouse = Boolean(currentFormatted && houseFormatted === currentFormatted);

    // 1. Cek NIK Kepala Keluarga (hanya jika bukan rumah yang sama yang sedang diedit)
    if (!isSameHouse) {
      const headNik = (house.nik || "").toString().trim().replace(/[^0-9]/g, '');
      if (headNik && headNik === cleanNik) {
        return {
          isDuplicate: true,
          houseId: houseFormatted,
          residentName: house.headOfFamily || 'Warga',
          role: 'Kepala Keluarga'
        };
      }
    }

    // 2. Cek Anggota Keluarga
    if (Array.isArray(house.familyMembers)) {
      for (const member of house.familyMembers) {
        const mNik = (member.nik || "").toString().trim().replace(/[^0-9]/g, '');
        if (mNik && mNik === cleanNik) {
          return {
            isDuplicate: true,
            houseId: houseFormatted,
            residentName: member.name || 'Anggota Keluarga',
            role: member.relation || member.relationship || 'Anggota Keluarga'
          };
        }
      }
    }
  }

  return { isDuplicate: false };
};

