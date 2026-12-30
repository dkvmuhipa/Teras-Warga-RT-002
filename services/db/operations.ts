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
import { addDoc, updateDoc, deleteDoc, setDoc, activeTenantScope, filterByActiveTenant, handleFirestoreError, HOUSES_COL, CASHFLOW_COL, OFFICIALS_COL, RONDA_COL, REPORTS_COL, LETTERS_COL, INVENTORY_COL, UMKM_COL, RONDA_LOGS_COL, BILLS_COL, CHECKPOINTS_COL, MAP_POINTS_COL, DOCUMENTS_COL, GUEST_REPORTS_COL, INVENTORY_LOGS_COL, AUDIT_LOGS_COL, FAQ_COL, EVENTS_COL, WASTE_DEPOSITS_COL, INCOMING_MAILS_COL, WASTE_PRICES_COL, WASTE_BALANCES_COL, DONATION_CAMPAIGNS_COL, DONATION_RECORDS_COL, PANIC_ALERTS_COL, UPDATE_REQUESTS_COL, OFFICIAL_LETTERS_COL, FCM_TOKENS_COL, CONFIGS_COL, WATER_METER_READINGS_COL, logAction, safeJsonStringify, deepSanitize, addNotificationToDb, VEHICLES_COL, BORROWS_COL, COMMUNITY_WORKS_COL, MONTHLY_ACTIVITY_REPORTS_COL, ANNUAL_LPJ_REPORTS_COL, TENANTS_COL } from "./core";
import { compressBase64Image } from "./storage";
import { resetHouseData, addTransactionToDb } from "./residents";


// --- FCM TOKEN SERVICES ---
export const saveFCMToken = async (userId: string, token: string) => {
    try {
        const docRef = doc(db, FCM_TOKENS_COL, userId);
        return await setDoc(docRef, {
            token,
            updatedAt: new Date().toISOString()
        }, { merge: true });
    } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `${FCM_TOKENS_COL}/${userId}`);
    }
};


export const getFCMTokens = async () => {
    try {
        const snapshot = await getDocs(collection(db, FCM_TOKENS_COL));
        return snapshot.docs.map(doc => doc.data().token);
    } catch (error) {
        handleFirestoreError(error, OperationType.GET, FCM_TOKENS_COL);
    }
};

export const subscribeToSettings = (callback: (data: any) => void) => {
    if (!isFirebaseConfigured || !db) return () => {};
    const docRef = doc(db, CONFIGS_COL, "system");
    return onSnapshot(docRef, (snapshot) => {
        if (snapshot.exists()) {
            callback(snapshot.data().data);
        } else {
            // Default settings if not exists
            callback({ airFee: 10000, sampahFee: 5000 });
        }
    }, (error) => {
        handleFirestoreError(error, OperationType.GET, `${CONFIGS_COL}/system`);
    });
};


export const updateSettings = async (settings: any) => {
    try {
        const docRef = doc(db, CONFIGS_COL, "system");
        await setDoc(docRef, {
            type: "system",
            data: settings,
            updatedAt: new Date().toISOString()
        });

        // Two-way fee sync: Keep active tenant document & in-memory cache synchronized with system settings
        if (activeTenantScope) {
            const feeUpdates: Partial<TenantFeeConfig> = {};
            if (settings.sampahTiers?.umum !== undefined || settings.sampahFee !== undefined) {
                feeUpdates.sampahUmum = Number(settings.sampahTiers?.umum ?? settings.sampahFee);
            }
            if (settings.sampahTiers?.pkh !== undefined) {
                feeUpdates.sampahPkh = Number(settings.sampahTiers.pkh);
            }
            if (settings.sampahTiers?.pns !== undefined) {
                feeUpdates.sampahPns = Number(settings.sampahTiers.pns);
            }
            if (settings.airFee !== undefined) {
                feeUpdates.airFee = Number(settings.airFee);
            }
            if (settings.kasFee !== undefined) {
                feeUpdates.kasFee = Number(settings.kasFee);
            }

            if (Object.keys(feeUpdates).length > 0) {
                try {
                    const tenantDocRef = doc(db, TENANTS_COL, activeTenantScope);
                    await setDoc(tenantDocRef, {
                        fees: feeUpdates,
                        updatedAt: new Date().toISOString()
                    }, { merge: true });
                    updateTenantInMemory(activeTenantScope, { fees: feeUpdates });
                } catch (tErr) {
                    console.warn("Non-fatal: Failed to sync fee updates to tenant doc:", tErr);
                }
            }
        }
    } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `${CONFIGS_COL}/system`);
    }
};


export const subscribeToPdfConfig = (callback: (data: any) => void) => {
    if (!isFirebaseConfigured || !db) return () => {};
    const docRef = doc(db, CONFIGS_COL, "pdf");
    return onSnapshot(docRef, (snapshot) => {
        if (snapshot.exists()) {
            callback(snapshot.data().data);
        } else {
            callback(null);
        }
    }, (error) => {
        handleFirestoreError(error, OperationType.GET, `${CONFIGS_COL}/pdf`);
    });
};


export const updatePdfConfig = async (config: any) => {
    try {
        const docRef = doc(db, CONFIGS_COL, "pdf");
        
        // Ensure we have a clean, plain object without circular references or complex types
        let cleanData: any = {};
        try {
            cleanData = JSON.parse(safeJsonStringify(config));
        } catch (e) {
            console.error("Error sanitizing PDF config:", e);
            cleanData = { error: "Sanitization failed", timestamp: new Date().toISOString() };
        }

        // Kompresi otomatis field gambar jika ada gambar lama yang besar
        if (cleanData.logo && cleanData.logo.length > 120000) {
            cleanData.logo = await compressBase64Image(cleanData.logo, 400);
        }
        if (cleanData.stamp && cleanData.stamp.length > 120000) {
            cleanData.stamp = await compressBase64Image(cleanData.stamp, 400);
        }
        if (cleanData.signature && cleanData.signature.length > 120000) {
            cleanData.signature = await compressBase64Image(cleanData.signature, 400);
        }

        await setDoc(docRef, {
            type: "pdf",
            data: cleanData,
            updatedAt: new Date().toISOString()
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `${CONFIGS_COL}/pdf`);
    }
};


// --- DONATIONS SERVICES ---
export const subscribeToDonationCampaigns = (callback: (data: any[]) => void) => {
    const q = query(collection(db, DONATION_CAMPAIGNS_COL), orderBy("startDate", "desc"));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(filterByActiveTenant(data));
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, DONATION_CAMPAIGNS_COL);
    });
};


export const subscribeToIncomingMails = (callback: (data: any[]) => void) => {
    if (!isFirebaseConfigured || !db) return () => {};
    const q = query(collection(db, INCOMING_MAILS_COL), orderBy("receivedDate", "desc"));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(filterByActiveTenant(data));
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, INCOMING_MAILS_COL);
    });
};


export const addIncomingMailToDb = async (data: any) => {
    try {
        return await addDoc(collection(db, INCOMING_MAILS_COL), {
            tenantId: data.tenantId || activeTenantScope,
            ...data,
            createdAt: new Date().toISOString()
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, INCOMING_MAILS_COL);
    }
};


export const updateIncomingMailInDb = async (id: string, data: any) => {
    try {
        const docRef = doc(db, INCOMING_MAILS_COL, id);
        return await updateDoc(docRef, {
            ...data,
            updatedAt: new Date().toISOString()
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${INCOMING_MAILS_COL}/${id}`);
    }
};


export const deleteIncomingMailFromDb = async (id: string) => {
    try {
        const docRef = doc(db, INCOMING_MAILS_COL, id);
        return await deleteDoc(docRef);
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${INCOMING_MAILS_COL}/${id}`);
    }
};


export const subscribeToDonationRecords = (campaignId: string, callback: (data: any[]) => void) => {
    const q = query(
        collection(db, DONATION_RECORDS_COL), 
        where("campaignId", "==", campaignId),
        orderBy("date", "desc")
    );
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(data);
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, DONATION_RECORDS_COL);
    });
};


export const addDonationCampaign = async (data: any) => {
    try {
        return await addDoc(collection(db, DONATION_CAMPAIGNS_COL), {
            ...data,
            currentAmount: 0,
            startDate: new Date().toISOString(),
            status: 'Aktif'
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, DONATION_CAMPAIGNS_COL);
    }
};


export const addDonationRecord = async (data: any) => {
    try {
        const batch = writeBatch(db);
        
        // Add record
        const recordRef = doc(collection(db, DONATION_RECORDS_COL));
        batch.set(recordRef, {
            ...data,
            date: new Date().toISOString()
        });
        
        // Update campaign amount
        const campaignRef = doc(db, DONATION_CAMPAIGNS_COL, data.campaignId);
        batch.update(campaignRef, {
            currentAmount: increment(data.amount)
        });
        
        return await batch.commit();
    } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, DONATION_RECORDS_COL);
    }
};


// --- INVENTORY LOGS SERVICES ---
export const subscribeToInventoryLogs = (callback: (data: any[]) => void) => {
    const q = query(collection(db, INVENTORY_LOGS_COL), orderBy("date", "desc"));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(data);
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, INVENTORY_LOGS_COL);
    });
};


export const addInventoryLogToDb = async (log: any) => {
    try {
        await addDoc(collection(db, INVENTORY_LOGS_COL), deepSanitize(log));
        
        // AUTOMATED FINANCE INTEGRATION: If it's a maintenance log with cost, add to cash flow
        if (log.type === 'Maintenance' && log.cost && log.cost > 0) {
            const transaction = {
                date: log.date || new Date().toISOString().split('T')[0],
                amount: log.cost,
                type: 'Expense',
                category: 'Pemeliharaan Aset',
                description: `Biaya Pemeliharaan: ${log.description || log.itemName}`,
                houseId: 'RT-SYSTEM',
                status: 'Lunas'
            };
            await addTransactionToDb(transaction);
        }
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, INVENTORY_LOGS_COL);
    }
};


export const updateInventoryLogStatus = async (id: string, status: 'Borrowed' | 'Returned') => {
    try {
        await updateDoc(doc(db, INVENTORY_LOGS_COL, id), { status });
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${INVENTORY_LOGS_COL}/${id}`);
    }
};


export const deleteInventoryLogFromDb = async (id: string) => {
    try {
        await deleteDoc(doc(db, INVENTORY_LOGS_COL, id));
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${INVENTORY_LOGS_COL}/${id}`);
    }
};


// --- GUEST REPORTS SERVICES ---
export const subscribeToGuestReports = (callback: (data: any[]) => void) => {
    const q = query(collection(db, GUEST_REPORTS_COL), orderBy("createdAt", "desc"));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(filterByActiveTenant(data));
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, GUEST_REPORTS_COL);
    });
};


export const addGuestReportToDb = async (data: any) => {
    try {
        const clean = deepSanitize(data);
        if (!clean.tenantId) clean.tenantId = activeTenantScope;
        await addDoc(collection(db, GUEST_REPORTS_COL), clean);
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, GUEST_REPORTS_COL);
    }
};


export const updateGuestReportStatus = async (id: string, status: 'Active' | 'Departed') => {
    try {
        await updateDoc(doc(db, GUEST_REPORTS_COL, id), { status });
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${GUEST_REPORTS_COL}/${id}`);
    }
};


export const updateGuestReportInDb = async (id: string, updates: any) => {
    try {
        await updateDoc(doc(db, GUEST_REPORTS_COL, id), deepSanitize(updates));
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${GUEST_REPORTS_COL}/${id}`);
    }
};


export const deleteGuestReportFromDb = async (id: string) => {
    try {
        await deleteDoc(doc(db, GUEST_REPORTS_COL, id));
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${GUEST_REPORTS_COL}/${id}`);
    }
};


// --- DOCUMENTS SERVICES ---
export const subscribeToDocuments = (callback: (data: any[]) => void) => {
    if (!isFirebaseConfigured || !db) return () => {};
    const q = query(collection(db, DOCUMENTS_COL), orderBy("uploadDate", "desc"));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(filterByActiveTenant(data));
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, DOCUMENTS_COL);
    });
};


export const addDocumentToDb = async (docData: any) => {
    try {
        const { id, ...data } = docData;
        const clean = deepSanitize(data);
        if (!clean.tenantId) clean.tenantId = activeTenantScope;
        await addDoc(collection(db, DOCUMENTS_COL), clean);
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, DOCUMENTS_COL);
    }
};


export const deleteDocumentFromDb = async (id: string) => {
    try {
        await deleteDoc(doc(db, DOCUMENTS_COL, id));
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${DOCUMENTS_COL}/${id}`);
    }
};


// --- CHECKPOINTS SERVICES ---
export const subscribeToCheckpoints = (callback: (data: Checkpoint[]) => void) => {
    if (!isFirebaseConfigured || !db) {
        callback([]);
        return () => {};
    }
    const q = query(collection(db, CHECKPOINTS_COL));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as Checkpoint));
        callback(data);
    }, (error) => {
        console.warn("Firestore Checkpoints error fallback:", error);
        callback([]);
    });
};


export const addCheckpointToDb = async (checkpoint: Omit<Checkpoint, 'id'>) => {
    if (!isFirebaseConfigured || !db) return null;
    try {
        const docRef = await addDoc(collection(db, CHECKPOINTS_COL), deepSanitize(checkpoint));
        return docRef.id;
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, CHECKPOINTS_COL);
        return null;
    }
};


export const updateCheckpointInDb = async (id: string, data: Partial<Checkpoint>) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        const { id: _, ...cleanData } = data;
        await updateDoc(doc(db, CHECKPOINTS_COL, id), deepSanitize(cleanData));
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${CHECKPOINTS_COL}/${id}`);
    }
};


export const deleteCheckpointFromDb = async (id: string) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        await deleteDoc(doc(db, CHECKPOINTS_COL, id));
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${CHECKPOINTS_COL}/${id}`);
    }
};


export const updateCheckpointPosition = async (id: string, x: number, y: number) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        await setDoc(doc(db, CHECKPOINTS_COL, id), { x, y }, { merge: true });
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${CHECKPOINTS_COL}/${id}`);
    }
};


// --- MAP POINTS SERVICES ---
export const subscribeToMapPoints = (callback: (data: MapPoint[]) => void) => {
    if (!isFirebaseConfigured || !db) {
        callback([]);
        return () => {};
    }
    const q = query(collection(db, MAP_POINTS_COL));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as MapPoint));
        callback(data);
    }, (error) => {
        console.warn("Firestore MapPoints fallback:", error);
        callback([]);
    });
};


export const addMapPointToDb = async (point: Partial<MapPoint>) => {
    if (!isFirebaseConfigured || !db) return null;
    try {
        const docRef = await addDoc(collection(db, MAP_POINTS_COL), deepSanitize(point));
        return docRef.id;
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, MAP_POINTS_COL);
        return null;
    }
};


export const updateMapPointInDb = async (id: string, point: Partial<MapPoint>) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        const { id: _, ...data } = point;
        await setDoc(doc(db, MAP_POINTS_COL, id), deepSanitize(data), { merge: true });
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${MAP_POINTS_COL}/${id}`);
    }
};


export const deleteMapPointFromDb = async (id: string) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        await deleteDoc(doc(db, MAP_POINTS_COL, id));
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${MAP_POINTS_COL}/${id}`);
    }
};



// --- BILLS SERVICES ---
export const addBillToDb = async (bill: any) => {
    try {
        const { id, ...data } = bill;
        const clean = deepSanitize(data);
        if (!clean.tenantId) clean.tenantId = activeTenantScope;
        await addDoc(collection(db, BILLS_COL), clean);
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, BILLS_COL);
    }
};


export const updateBillInDb = async (id: string, updates: any) => {
    try {
        await updateDoc(doc(db, BILLS_COL, id), deepSanitize(updates));
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${BILLS_COL}/${id}`);
    }
};


export const deleteBillFromDb = async (id: string) => {
    try {
        await deleteDoc(doc(db, BILLS_COL, id));
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${BILLS_COL}/${id}`);
    }
};


export const subscribeToBills = (callback: (data: any[]) => void) => {
    const q = query(collection(db, BILLS_COL));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(data);
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, BILLS_COL);
    });
};


export const generateMonthlyBills = async (month: string, dueDate: string, items: any[]) => {
    try {
        const housesSnap = await getDocs(collection(db, HOUSES_COL));
        const batch = writeBatch(db);
        
        housesSnap.docs.forEach(houseDoc => {
            const house = houseDoc.data();
            if (house.status === 'Occupied') {
                const billRef = doc(collection(db, BILLS_COL));
                const total = items.reduce((acc, item) => acc + item.amount, 0);
                
                batch.set(billRef, deepSanitize({
                    houseId: houseDoc.id,
                    month,
                    dueDate,
                    items: items.map(item => ({ ...item, status: 'Unpaid' })),
                    total,
                    createdAt: new Date().toISOString()
                }));
            }
        });
        
        await batch.commit();
        return true;
    } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, BILLS_COL);
        return false;
    }
};

export const loginAdmin = (email: string, pass: string) => {
  return signInWithEmailAndPassword(auth, email, pass);
};


export const logoutAdmin = () => {
  return signOut(auth);
};


export const updateAdminPassword = async (newPass: string) => {
    if (auth.currentUser) {
        await updatePassword(auth.currentUser, newPass);
    } else {
        throw new Error("No user logged in");
    }
};

// --- UTILS ---


// --- OFFICIAL LETTERS SERVICES ---
export const subscribeToOfficialLetters = (callback: (data: OfficialLetter[]) => void) => {
    if (!isFirebaseConfigured || !db) return () => {};
    const q = query(collection(db, OFFICIAL_LETTERS_COL), orderBy("createdAt", "desc"));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as OfficialLetter));
        callback(data);
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, OFFICIAL_LETTERS_COL);
    });
};


export const addOfficialLetterToDb = async (data: Omit<OfficialLetter, 'id'>) => {
    try {
        return await addDoc(collection(db, OFFICIAL_LETTERS_COL), deepSanitize(data));
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, OFFICIAL_LETTERS_COL);
    }
};


export const updateOfficialLetterInDb = async (id: string, data: Partial<OfficialLetter>) => {
    try {
        return await updateDoc(doc(db, OFFICIAL_LETTERS_COL, id), deepSanitize({ ...data, updatedAt: new Date().toISOString() }));
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${OFFICIAL_LETTERS_COL}/${id}`);
    }
};


export const deleteOfficialLetterFromDb = async (id: string) => {
    try {
        return await deleteDoc(doc(db, OFFICIAL_LETTERS_COL, id));
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${OFFICIAL_LETTERS_COL}/${id}`);
    }
};


export const sendPanicAlert = async (houseId: string, residentName: string, location: string, locationCoords?: { x: number, y: number }) => {
    if (!isFirebaseConfigured) {
        return "Firebase belum terkonfigurasi dengan benar. Hubungi admin.";
    }
    try {
        const timestamp = new Date().toISOString();
        const notification = {
            title: "🚨 DARURAT (PANIC BUTTON)",
            message: `Warga ${residentName} (Blok ${location}) menekan tombol darurat! Segera cek lokasi!`,
            date: timestamp,
            type: 'Alert',
            target: 'All',
            isRead: false
        };
        await addNotificationToDb(notification);
        
        // Add to panic alerts collection for real-time tracking
        const alertRef = await addDoc(collection(db, PANIC_ALERTS_COL), {
            houseId,
            residentName,
            location,
            locationCoords,
            timestamp,
            status: 'Active'
        });
        
        // Also log it to reports for record
        await addDoc(collection(db, REPORTS_COL), {
            type: 'Keamanan',
            description: `[PANIC BUTTON] Warga menekan tombol darurat dari Blok ${location}`,
            reporterName: residentName,
            reporterHouseId: houseId,
            date: timestamp,
            status: 'Baru'
        });

        // Trigger Push Notifications (Broadcast to all devices server-side, verified via panicAlertId)
        try {
            fetch('/api/push/broadcast', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    panicAlertId: alertRef.id
                })
            }).catch(err => {
                // Non-critical error, just log
                console.warn("Push API broadcast error:", err);
            });
        } catch (error) {
            // Non-critical error, just log
            console.warn("Error triggering push notifications:", error);
        }
        
        return true;
    } catch (error: any) {
        handleFirestoreError(error, OperationType.WRITE, PANIC_ALERTS_COL);
        return error.message || "Gagal mengirim sinyal darurat.";
    }
};


export const subscribeToActivePanicAlerts = (callback: (data: any[]) => void) => {
    if (!db) return () => {};
    try {
        const q = query(collection(db, PANIC_ALERTS_COL), where("status", "in", ["Active", "Responding"]));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
            callback(filterByActiveTenant(data));
        }, (error) => {
            handleFirestoreError(error, OperationType.LIST, PANIC_ALERTS_COL);
        });
        return () => {
            try { unsubscribe(); } catch (e) { /* ignore teardown assertion */ }
        };
    } catch (e) {
        return () => {};
    }
};


export const subscribeToAllPanicAlerts = (callback: (data: any[]) => void) => {
    if (!db) return () => {};
    try {
        const q = query(collection(db, PANIC_ALERTS_COL), orderBy("timestamp", "desc"), limit(100));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
            callback(filterByActiveTenant(data));
        }, (error) => {
            handleFirestoreError(error, OperationType.LIST, PANIC_ALERTS_COL);
        });
        return () => {
            try { unsubscribe(); } catch (e) { /* ignore teardown assertion */ }
        };
    } catch (e) {
        return () => {};
    }
};


export const subscribeToFleetPanicAlerts = (callback: (data: any[]) => void) => {
    if (!db) return () => {};
    try {
        const q = query(collection(db, PANIC_ALERTS_COL), where("status", "in", ["Active", "Responding"]));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
            callback(data);
        }, (error) => {
            handleFirestoreError(error, OperationType.LIST, PANIC_ALERTS_COL);
            callback([]);
        });
        return () => {
            try { unsubscribe(); } catch (e) { /* ignore teardown assertion */ }
        };
    } catch (e) {
        return () => {};
    }
};



export const updatePanicAlertStatus = async (id: string, status: string, responderName?: string) => {
    try {
        const updateData: any = { status };
        if (responderName) updateData.responderName = responderName;
        if (status === 'Resolved') updateData.resolvedAt = new Date().toISOString();
        await updateDoc(doc(db, PANIC_ALERTS_COL, id), updateData);
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${PANIC_ALERTS_COL}/${id}`);
    }
};


// --- UPDATE REQUESTS SERVICES ---
export const subscribeToUpdateRequests = (callback: (data: any[]) => void) => {
    const q = query(collection(db, UPDATE_REQUESTS_COL), orderBy("createdAt", "desc"));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(filterByActiveTenant(data));
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, UPDATE_REQUESTS_COL);
    });
};


export const subscribeToHouseUpdateRequests = (houseId: string, callback: (data: any[]) => void) => {
    const q = query(
        collection(db, UPDATE_REQUESTS_COL), 
        where("houseId", "==", houseId)
    );
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        data.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        callback(data);
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, UPDATE_REQUESTS_COL);
    });
};


export const subscribeToHouseLetters = (houseId: string, callback: (data: LetterRequest[]) => void) => {
    if (!isFirebaseConfigured || !db) return () => {};
    const q = query(collection(db, LETTERS_COL), where("houseId", "==", houseId));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as LetterRequest));
        data.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        callback(data);
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, LETTERS_COL);
    });
};


export const addUpdateRequest = async (data: any) => {
    try {
        return await addDoc(collection(db, UPDATE_REQUESTS_COL), {
            ...deepSanitize(data),
            status: 'Menunggu',
            createdAt: new Date().toISOString()
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, UPDATE_REQUESTS_COL);
    }
};


export const updateRequestStatus = async (id: string, status: 'Disetujui' | 'Ditolak', notes?: string) => {
    try {
        const docRef = doc(db, UPDATE_REQUESTS_COL, id);
        return await updateDoc(docRef, { 
            status, 
            notes,
            updatedAt: new Date().toISOString()
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${UPDATE_REQUESTS_COL}/${id}`);
    }
};


// --- GUEST REPORTS FOR RESIDENT ---
export const subscribeToHouseGuestReports = (houseId: string, callback: (data: any[]) => void) => {
    const q = query(
        collection(db, GUEST_REPORTS_COL), 
        where("residentHouseId", "==", houseId)
    );
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        // Sort on client side to avoid composite index requirement
        data.sort((a: any, b: any) => {
            const dateA = new Date(a.createdAt || 0).getTime();
            const dateB = new Date(b.createdAt || 0).getTime();
            return dateB - dateA;
        });
        callback(data);
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, GUEST_REPORTS_COL);
    });
};



// --- SEEDING & AUTO-MIGRATION ---
// --- WASTE BANK SERVICES ---
export const subscribeToUMKM = (callback: (data: UMKM[]) => void) => {
    if (!isFirebaseConfigured || !db) return () => {};
    return onSnapshot(collection(db, UMKM_COL), (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as UMKM));
        callback(filterByActiveTenant(data));
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, UMKM_COL);
    });
};


export const subscribeToWasteDeposits = (callback: (data: any[]) => void) => {
    if (!isFirebaseConfigured || !db) return () => {};
    const q = query(collection(db, WASTE_DEPOSITS_COL), orderBy("date", "desc"));
    return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(filterByActiveTenant(data));
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, WASTE_DEPOSITS_COL);
    });
};


export const addWasteDepositToDb = async (deposit: any) => {
    try {
        await addDoc(collection(db, WASTE_DEPOSITS_COL), deepSanitize(deposit));
        await logAction("Waste Deposit Created", `Resident: ${deposit.residentName}, Type: ${deposit.type}`);
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, WASTE_DEPOSITS_COL);
    }
};


export const updateWasteDepositStatus = async (id: string, status: 'Confirmed', totalValue: number, houseId: string, weight?: number, pricePerUnit?: number) => {
    try {
        const batch = writeBatch(db);
        
        // Update deposit status and values if provided
        const depositRef = doc(db, WASTE_DEPOSITS_COL, id);
        const updates: any = { status, totalValue };
        if (weight !== undefined) updates.weight = weight;
        if (pricePerUnit !== undefined) updates.pricePerUnit = pricePerUnit;
        
        batch.update(depositRef, updates);

        // Update house balance
        const balanceRef = doc(db, WASTE_BALANCES_COL, houseId);
        const balanceSnap = await getDoc(balanceRef);
        
        if (balanceSnap.exists()) {
            batch.update(balanceRef, {
                totalBalance: increment(totalValue),
                lastUpdated: new Date().toISOString()
            });
        } else {
            batch.set(balanceRef, {
                houseId,
                totalBalance: totalValue,
                lastUpdated: new Date().toISOString()
            });
        }

        await batch.commit();
        await logAction("Waste Deposit Confirmed", `ID: ${id}, Value: ${totalValue}`);
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${WASTE_DEPOSITS_COL}/${id}`);
    }
};


export const deleteWasteDepositFromDb = async (id: string) => {
    try {
        await deleteDoc(doc(db, WASTE_DEPOSITS_COL, id));
        await logAction("Waste Deposit Deleted", `ID: ${id}`);
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${WASTE_DEPOSITS_COL}/${id}`);
    }
};


export const subscribeToWastePrices = (callback: (data: any[]) => void) => {
    return onSnapshot(collection(db, WASTE_PRICES_COL), (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        callback(data);
    }, (error) => {
        handleFirestoreError(error, OperationType.LIST, WASTE_PRICES_COL);
    });
};


export const updateWastePriceInDb = async (id: string, pricePerUnit: number) => {
    try {
        await updateDoc(doc(db, WASTE_PRICES_COL, id), { pricePerUnit });
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${WASTE_PRICES_COL}/${id}`);
    }
};


export const addWastePriceToDb = async (price: any) => {
    try {
        const { id, ...data } = price;
        await addDoc(collection(db, WASTE_PRICES_COL), deepSanitize(data));
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, WASTE_PRICES_COL);
    }
};


export const deleteWastePriceFromDb = async (id: string) => {
    try {
        await deleteDoc(doc(db, WASTE_PRICES_COL, id));
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${WASTE_PRICES_COL}/${id}`);
    }
};


export const subscribeToWasteBalance = (houseId: string, callback: (data: any) => void) => {
    return onSnapshot(doc(db, WASTE_BALANCES_COL, houseId), (doc) => {
        if (doc.exists()) {
            callback({ ...doc.data(), id: doc.id });
        } else {
            callback(null);
        }
    }, (error) => {
        handleFirestoreError(error, OperationType.GET, `${WASTE_BALANCES_COL}/${houseId}`);
    });
};


export const ensureMosqueExists = async () => {
    try {
        const q = query(collection(db, MAP_POINTS_COL), where("label", "==", "Masjid Al-Ikhlas"));
        const snapshot = await getDocs(q);
        if (snapshot.empty) {
            const mosquePoint = {
                label: 'Masjid Al-Ikhlas',
                type: 'Facility',
                x: 85,
                y: 85,
                icon: 'MapPin',
                facilityInfo: 'Masjid utama warga RT 02, berlokasi di sisi timur jalur alternatif. Digunakan untuk shalat berjamaah dan kegiatan keagamaan warga.'
            };
            await addDoc(collection(db, MAP_POINTS_COL), deepSanitize(mosquePoint));
            console.log("Mosque added to Firestore.");
        }

        // Also check checkpoint
        const qcp = query(collection(db, CHECKPOINTS_COL), where("name", "==", "Masjid Al-Ikhlas"));
        const snapshotcp = await getDocs(qcp);
        if (snapshotcp.empty) {
            const mosqueCheckpoint = {
                name: 'Masjid Al-Ikhlas',
                qrCode: 'MASJID_RT02',
                x: 85,
                y: 85
            };
            await addDoc(collection(db, CHECKPOINTS_COL), deepSanitize(mosqueCheckpoint));
            console.log("Mosque checkpoint added to Firestore.");
        }
    } catch (error) {
        console.error("Error ensuring mosque exists:", error);
    }
};


export const seedDatabase = async (initialData?: any) => {
    try {
      // If no initialData provided, use dummy data or fetch from a source
      // For now, we'll just log a warning if it's missing and return
      if (!initialData) {
          console.warn("No initial data provided for seeding.");
          return;
      }

      const housesSnap = await getDocs(collection(db, HOUSES_COL));
      
      const hasOldData = housesSnap.docs.some(doc => {
          const data = doc.data();
          return ['C1', 'C2', 'C3', 'C4'].includes(data.block);
      });

      if (housesSnap.empty || hasOldData) {
          console.log("Sinkronisasi data awal (Seeding)...");
          await resetHouseData(initialData.houses);
      }

      const officialsSnap = await getDocs(collection(db, OFFICIALS_COL));
      if (officialsSnap.empty && initialData.officials.length > 0) {
          for (const o of initialData.officials) {
            const { id, ...data } = o;
            await addDoc(collection(db, OFFICIALS_COL), deepSanitize(data));
          }
      }
      
      const rondaSnap = await getDocs(collection(db, RONDA_COL));
      if (rondaSnap.empty && initialData.ronda.length > 0) {
          for (const r of initialData.ronda) {
             const { id, ...data } = r;
             await addDoc(collection(db, RONDA_COL), deepSanitize(data));
          }
      }
      
      const inventorySnap = await getDocs(collection(db, INVENTORY_COL));
      if (inventorySnap.empty && initialData.inventory.length > 0) {
          for (const i of initialData.inventory) {
             const { id, ...data } = i;
             await addDoc(collection(db, INVENTORY_COL), deepSanitize(data));
          }
      }

      const umkmSnap = await getDocs(collection(db, UMKM_COL));
      if (umkmSnap.empty && initialData.umkm && initialData.umkm.length > 0) {
          for (const u of initialData.umkm) {
             const { id, ...data } = u;
             await addDoc(collection(db, UMKM_COL), deepSanitize(data));
          }
      }
      
      // Seed Data Dummy untuk Laporan & Transaksi agar tidak kosong
      const reportsSnap = await getDocs(collection(db, REPORTS_COL));
      if (reportsSnap.empty && initialData.reports && initialData.reports.length > 0) {
          for (const r of initialData.reports) {
              const { id, ...data } = r;
              await addDoc(collection(db, REPORTS_COL), deepSanitize(data));
          }
      }

      const cashSnap = await getDocs(collection(db, CASHFLOW_COL));
      if (cashSnap.empty && initialData.cashFlow && initialData.cashFlow.length > 0) {
          for (const c of initialData.cashFlow) {
              const { id, ...data } = c;
              await addDoc(collection(db, CASHFLOW_COL), deepSanitize(data));
          }
      }

      // Seed Ronda Logs
      const logsSnap = await getDocs(collection(db, RONDA_LOGS_COL));
      if (logsSnap.empty && initialData.rondaLogs && initialData.rondaLogs.length > 0) {
          for (const l of initialData.rondaLogs) {
              const { id, ...data } = l;
              await addDoc(collection(db, RONDA_LOGS_COL), deepSanitize(data));
          }
      }

      // Seed Checkpoints
      const checkpointsSnap = await getDocs(collection(db, CHECKPOINTS_COL));
      if (checkpointsSnap.empty && initialData.checkpoints && initialData.checkpoints.length > 0) {
          for (const cp of initialData.checkpoints) {
              const { id, ...data } = cp;
              if (id) {
                  await setDoc(doc(db, CHECKPOINTS_COL, id), deepSanitize(data));
              } else {
                  await addDoc(collection(db, CHECKPOINTS_COL), deepSanitize(data));
              }
          }
      }

      // Seed Map Points
      const mapPointsSnap = await getDocs(collection(db, MAP_POINTS_COL));
      if (mapPointsSnap.empty && initialData.mapPoints && initialData.mapPoints.length > 0) {
          for (const mp of initialData.mapPoints) {
              const { id, ...data } = mp;
              await addDoc(collection(db, MAP_POINTS_COL), deepSanitize(data));
          }
      }

      // Seed Bills (New)
      const billsSnap = await getDocs(collection(db, BILLS_COL));
      if (billsSnap.empty && initialData.bills && initialData.bills.length > 0) {
          for (const b of initialData.bills) {
              const { id, ...data } = b;
              await addDoc(collection(db, BILLS_COL), deepSanitize(data));
          }
      }

      // Seed FAQ
      const faqSnap = await getDocs(collection(db, FAQ_COL));
      if (faqSnap.empty && initialData.faq && initialData.faq.length > 0) {
          for (const f of initialData.faq) {
              const { id, ...data } = f;
              await addDoc(collection(db, FAQ_COL), deepSanitize(data));
          }
      }

      // Seed Events
      const eventsSnap = await getDocs(collection(db, EVENTS_COL));
      if (eventsSnap.empty && initialData.events && initialData.events.length > 0) {
          for (const ev of initialData.events) {
              const { id, ...data } = ev;
              await addDoc(collection(db, EVENTS_COL), deepSanitize(data));
          }
      }

      // Seed Waste Prices
      const wastePricesSnap = await getDocs(collection(db, WASTE_PRICES_COL));
      if (wastePricesSnap.empty && initialData.wastePrices && initialData.wastePrices.length > 0) {
          for (const wp of initialData.wastePrices) {
              const { id, ...data } = wp;
              await addDoc(collection(db, WASTE_PRICES_COL), deepSanitize(data));
          }
      }

    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "seeding");
      throw error;
    }
};

// --- PAGINATED AND SCALABLE FIRESTORE QUERIES ---


export const getPaginatedAuditLogs = async (pageSize: number = 15, lastVisibleDoc: any = null) => {
    try {
        if (!isFirebaseConfigured || !db) return { logs: [], lastDoc: null, hasMore: false };
        
        let q = query(
            collection(db, AUDIT_LOGS_COL), 
            orderBy("timestamp", "desc"), 
            limit(pageSize)
        );
        
        if (lastVisibleDoc) {
            q = query(
                collection(db, AUDIT_LOGS_COL), 
                orderBy("timestamp", "desc"), 
                startAfter(lastVisibleDoc),
                limit(pageSize)
            );
        }
        
        const snapshot = await getDocs(q);
        const logs = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        const lastDoc = snapshot.docs[snapshot.docs.length - 1] || null;
        const hasMore = snapshot.docs.length === pageSize;
        
        return { logs, lastDoc, hasMore };
    } catch (error) {
        handleFirestoreError(error, OperationType.LIST, AUDIT_LOGS_COL);
        return { logs: [], lastDoc: null, hasMore: false };
    }
};


export const getPaginatedCashFlow = async (pageSize: number = 15, lastVisibleDoc: any = null, filterType: 'All' | 'Income' | 'Expense' = 'All') => {
    try {
        if (!isFirebaseConfigured || !db) return { transactions: [], lastDoc: null, hasMore: false };
        
        let constraints: any[] = [];
        
        if (filterType !== 'All') {
            constraints.push(where("type", "==", filterType));
        }
        
        constraints.push(orderBy("date", "desc"));
        constraints.push(limit(pageSize));
        
        let q = query(collection(db, CASHFLOW_COL), ...constraints);
        
        if (lastVisibleDoc) {
            // Need to insert startAfter before limit
            const constraintsWithPage = [...constraints.slice(0, -1), startAfter(lastVisibleDoc), limit(pageSize)];
            q = query(collection(db, CASHFLOW_COL), ...constraintsWithPage);
        }
        
        const snapshot = await getDocs(q);
        const transactions = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        const lastDoc = snapshot.docs[snapshot.docs.length - 1] || null;
        const hasMore = snapshot.docs.length === pageSize;
        
        return { transactions, lastDoc, hasMore };
    } catch (error) {
        handleFirestoreError(error, OperationType.LIST, CASHFLOW_COL);
        return { transactions: [], lastDoc: null, hasMore: false };
    }
};


export const subscribeToResidentVehicles = (callback: (data: any[]) => void) => {
    if (!isFirebaseConfigured || !db) {
        console.warn(`Firebase not configured, skipping subscription to ${VEHICLES_COL}`);
        callback([]);
        return () => {};
    }
    const q = collection(db, VEHICLES_COL);
    return onSnapshot(q, (snapshot) => {
        const vehicles = snapshot.docs.map(doc => ({
            ...doc.data(),
            id: doc.id
        }));
        // Sort in memory by createdAt descending
        vehicles.sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        callback(vehicles);
    }, (error) => {
        console.warn("Firestore subscription error for residentVehicles:", error);
        callback([]);
    });
};


export const addResidentVehicleToDb = async (vehicleData: any) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        await addDoc(collection(db, VEHICLES_COL), {
            ...vehicleData,
            createdAt: new Date().toISOString()
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, VEHICLES_COL);
    }
};


export const updateResidentVehicleInDb = async (id: string, updates: any) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        const docRef = doc(db, VEHICLES_COL, id);
        await updateDoc(docRef, updates);
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${VEHICLES_COL}/${id}`);
    }
};


export const deleteResidentVehicleFromDb = async (id: string) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        const docRef = doc(db, VEHICLES_COL, id);
        await deleteDoc(docRef);
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${VEHICLES_COL}/${id}`);
    }
};


export const subscribeToAssetBorrowRequests = (callback: (data: any[]) => void) => {
    if (!isFirebaseConfigured || !db) {
        console.warn(`Firebase not configured, skipping subscription to ${BORROWS_COL}`);
        callback([]);
        return () => {};
    }
    const q = collection(db, BORROWS_COL);
    return onSnapshot(q, (snapshot) => {
        const requests = snapshot.docs.map(doc => ({
            ...doc.data(),
            id: doc.id
        }));
        // Sort in memory by createdAt descending
        requests.sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        callback(requests);
    }, (error) => {
        console.warn("Firestore subscription error for assetBorrowRequests:", error);
        callback([]);
    });
};


export const addAssetBorrowRequestToDb = async (requestData: any) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        await addDoc(collection(db, BORROWS_COL), {
            ...requestData,
            createdAt: new Date().toISOString()
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, BORROWS_COL);
    }
};


export const updateAssetBorrowRequestInDb = async (id: string, updates: any) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        const docRef = doc(db, BORROWS_COL, id);
        await updateDoc(docRef, updates);
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${BORROWS_COL}/${id}`);
    }
};


export const deleteAssetBorrowRequestFromDb = async (id: string) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        const docRef = doc(db, BORROWS_COL, id);
        await deleteDoc(docRef);
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${BORROWS_COL}/${id}`);
    }
};


export const deletePanicAlertFromDb = async (id: string) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        const docRef = doc(db, "panicAlerts", id);
        await deleteDoc(docRef);
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `panicAlerts/${id}`);
    }
};


export const subscribeToCommunityWorks = (callback: (data: any[]) => void) => {
    if (!isFirebaseConfigured || !db) {
        console.warn(`Firebase not configured, skipping subscription to ${COMMUNITY_WORKS_COL}`);
        callback([]);
        return () => {};
    }
    const q = collection(db, COMMUNITY_WORKS_COL);
    return onSnapshot(q, (snapshot) => {
        const works = snapshot.docs.map(doc => ({
            ...doc.data(),
            id: doc.id
        }));
        // Sort in memory by date descending
        works.sort((a: any, b: any) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
        callback(filterByActiveTenant(works));
    }, (error) => {
        console.warn("Firestore subscription error for communityWorks:", error);
        callback([]);
    });
};


export const addCommunityWorkToDb = async (workData: any) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        await addDoc(collection(db, COMMUNITY_WORKS_COL), {
            tenantId: workData.tenantId || activeTenantScope,
            ...workData,
            createdAt: new Date().toISOString()
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, COMMUNITY_WORKS_COL);
    }
};


export const updateCommunityWorkInDb = async (id: string, updates: any) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        const docRef = doc(db, COMMUNITY_WORKS_COL, id);
        await updateDoc(docRef, updates);
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${COMMUNITY_WORKS_COL}/${id}`);
    }
};


export const deleteCommunityWorkFromDb = async (id: string) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        const docRef = doc(db, COMMUNITY_WORKS_COL, id);
        await deleteDoc(docRef);
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${COMMUNITY_WORKS_COL}/${id}`);
    }
};


export const subscribeToMonthlyActivityReports = (callback: (data: any[]) => void) => {
    if (!isFirebaseConfigured || !db) {
        console.warn(`Firebase not configured, skipping subscription to ${MONTHLY_ACTIVITY_REPORTS_COL}`);
        callback([]);
        return () => {};
    }
    const q = collection(db, MONTHLY_ACTIVITY_REPORTS_COL);
    return onSnapshot(q, (snapshot) => {
        const reps = snapshot.docs.map(doc => ({
            ...doc.data(),
            id: doc.id
        }));
        reps.sort((a: any, b: any) => (b.month || '').localeCompare(a.month || ''));
        callback(reps);
    }, (error) => {
        console.warn("Firestore subscription error for monthlyActivityReports:", error);
        callback([]);
    });
};


export const addMonthlyActivityReportToDb = async (reportData: any) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        await addDoc(collection(db, MONTHLY_ACTIVITY_REPORTS_COL), {
            ...reportData,
            createdAt: new Date().toISOString()
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, MONTHLY_ACTIVITY_REPORTS_COL);
    }
};


export const updateMonthlyActivityReportInDb = async (id: string, updates: any) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        const docRef = doc(db, MONTHLY_ACTIVITY_REPORTS_COL, id);
        await updateDoc(docRef, {
            ...updates,
            updatedAt: new Date().toISOString()
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${MONTHLY_ACTIVITY_REPORTS_COL}/${id}`);
    }
};


export const deleteMonthlyActivityReportFromDb = async (id: string) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        const docRef = doc(db, MONTHLY_ACTIVITY_REPORTS_COL, id);
        await deleteDoc(docRef);
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${MONTHLY_ACTIVITY_REPORTS_COL}/${id}`);
    }
};


export const subscribeToAnnualLPJReports = (callback: (data: any[]) => void) => {
    if (!isFirebaseConfigured || !db) {
        console.warn(`Firebase not configured, skipping subscription to ${ANNUAL_LPJ_REPORTS_COL}`);
        callback([]);
        return () => {};
    }
    const q = collection(db, ANNUAL_LPJ_REPORTS_COL);
    return onSnapshot(q, (snapshot) => {
        const reps = snapshot.docs.map(doc => ({
            ...doc.data(),
            id: doc.id
        }));
        reps.sort((a: any, b: any) => (b.year || 0) - (a.year || 0));
        callback(reps);
    }, (error) => {
        console.warn("Firestore subscription error for annualLPJReports:", error);
        callback([]);
    });
};


export const addAnnualLPJReportToDb = async (reportData: any) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        await addDoc(collection(db, ANNUAL_LPJ_REPORTS_COL), {
            ...reportData,
            createdAt: new Date().toISOString()
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, ANNUAL_LPJ_REPORTS_COL);
    }
};


export const updateAnnualLPJReportInDb = async (id: string, updates: any) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        const docRef = doc(db, ANNUAL_LPJ_REPORTS_COL, id);
        await updateDoc(docRef, {
            ...updates,
            updatedAt: new Date().toISOString()
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${ANNUAL_LPJ_REPORTS_COL}/${id}`);
    }
};


export const deleteAnnualLPJReportFromDb = async (id: string) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        const docRef = doc(db, ANNUAL_LPJ_REPORTS_COL, id);
        await deleteDoc(docRef);
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${ANNUAL_LPJ_REPORTS_COL}/${id}`);
    }
};


export const updateDocumentInCollection = async (collectionName: string, id: string, updates: any) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        const docRef = doc(db, collectionName, id);
        return await updateDoc(docRef, {
            ...updates,
            updatedAt: new Date().toISOString()
        });
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${collectionName}/${id}`);
    }
};


export const deleteDocumentFromCollection = async (collectionName: string, id: string) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        const docRef = doc(db, collectionName, id);
        return await deleteDoc(docRef);
    } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${id}`);
    }
};


export const setDocumentInCollection = async (collectionName: string, id: string, data: any, merge: boolean = true) => {
    if (!isFirebaseConfigured || !db) return;
    try {
        const docRef = doc(db, collectionName, id);
        return await setDoc(docRef, {
            ...data,
            updatedAt: new Date().toISOString()
        }, { merge });
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${collectionName}/${id}`);
    }
};

// ==========================================
// WATER METER & UTILITY BILLING SERVICES
// ==========================================


export const subscribeToWaterMeterReadings = (
  callback: (readings: WaterMeterReading[]) => void,
  period?: string
) => {
  if (!isFirebaseConfigured || !db) return () => {};
  try {
    const q = period
      ? query(
          collection(db, WATER_METER_READINGS_COL),
          where("period", "==", period)
        )
      : collection(db, WATER_METER_READINGS_COL);

    return onSnapshot(
      q,
      (snapshot) => {
        const readings: WaterMeterReading[] = [];
        snapshot.forEach((doc) => {
          readings.push({ id: doc.id, ...doc.data() } as WaterMeterReading);
        });
        readings.sort((a, b) => {
          if (a.period !== b.period) {
            return (b.period || '').localeCompare(a.period || '');
          }
          return (a.houseId || '').localeCompare(b.houseId || '', undefined, { numeric: true, sensitivity: 'base' });
        });
        callback(readings);
      },
      (error) => {
        console.error("Error subscribing to water meter readings:", error);
        callback([]);
      }
    );
  } catch (error) {
    console.error("Error setting up water meter subscription:", error);
    return () => {};
  }
};


export const subscribeToHouseWaterMeterReadings = (
  houseId: string,
  callback: (readings: WaterMeterReading[]) => void
) => {
  if (!isFirebaseConfigured || !db) return () => {};
  try {
    const q = query(
      collection(db, WATER_METER_READINGS_COL),
      where("houseId", "==", houseId)
    );

    return onSnapshot(
      q,
      (snapshot) => {
        const readings: WaterMeterReading[] = [];
        snapshot.forEach((doc) => {
          readings.push({ id: doc.id, ...doc.data() } as WaterMeterReading);
        });
        readings.sort((a, b) => (b.period || '').localeCompare(a.period || ''));
        callback(readings);
      },
      (error) => {
        console.error(`Error subscribing to water meter readings for house ${houseId}:`, error);
        callback([]);
      }
    );
  } catch (error) {
    console.error("Error setting up house water meter subscription:", error);
    return () => {};
  }
};


export const getLatestWaterMeterReading = async (houseId: string): Promise<WaterMeterReading | null> => {
  if (!isFirebaseConfigured || !db) return null;
  try {
    const q = query(
      collection(db, WATER_METER_READINGS_COL),
      where("houseId", "==", houseId)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const readings = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() } as WaterMeterReading));
    readings.sort((a, b) => (b.period || '').localeCompare(a.period || ''));
    return readings[0] || null;
  } catch (error) {
    console.error("Error getting latest water meter reading:", error);
    return null;
  }
};


export const addWaterMeterReading = async (reading: Omit<WaterMeterReading, "id">) => {
  if (!isFirebaseConfigured || !db) return;
  try {
    const existingQ = query(
      collection(db, WATER_METER_READINGS_COL),
      where("houseId", "==", reading.houseId),
      where("period", "==", reading.period),
      limit(1)
    );
    const existingSnap = await getDocs(existingQ);

    if (!existingSnap.empty) {
      const existingDoc = existingSnap.docs[0];
      await updateDoc(doc(db, WATER_METER_READINGS_COL, existingDoc.id), {
        ...reading,
        updatedAt: new Date().toISOString()
      });
      return existingDoc.id;
    }

    const docRef = await addDoc(collection(db, WATER_METER_READINGS_COL), {
      ...reading,
      createdAt: new Date().toISOString()
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, WATER_METER_READINGS_COL);
  }
};


export const updateWaterMeterReading = async (id: string, updates: Partial<WaterMeterReading>) => {
  if (!isFirebaseConfigured || !db) return;
  try {
    const docRef = doc(db, WATER_METER_READINGS_COL, id);
    await updateDoc(docRef, {
      ...updates,
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${WATER_METER_READINGS_COL}/${id}`);
  }
};


export const deleteWaterMeterReading = async (id: string) => {
  if (!isFirebaseConfigured || !db) return;
  try {
    const docRef = doc(db, WATER_METER_READINGS_COL, id);
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${WATER_METER_READINGS_COL}/${id}`);
  }
};


export const verifyWaterMeterReading = async (
  id: string,
  status: 'Terverifikasi' | 'Ditolak',
  adminNotes?: string,
  verifiedBy?: string
) => {
  if (!isFirebaseConfigured || !db) return;
  try {
    const docRef = doc(db, WATER_METER_READINGS_COL, id);
    await updateDoc(docRef, {
      status,
      adminNotes: adminNotes || "",
      verifiedBy: verifiedBy || auth.currentUser?.email || "Pengurus RT",
      verifiedAt: new Date().toISOString()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${WATER_METER_READINGS_COL}/${id}`);
  }
};


export const batchSaveWaterMeterReadings = async (readings: Omit<WaterMeterReading, "id">[]) => {
  if (!isFirebaseConfigured || !db || readings.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const r of readings) {
      const existingQ = query(
        collection(db, WATER_METER_READINGS_COL),
        where("houseId", "==", r.houseId),
        where("period", "==", r.period),
        limit(1)
      );
      const snap = await getDocs(existingQ);
      if (!snap.empty) {
        const docRef = doc(db, WATER_METER_READINGS_COL, snap.docs[0].id);
        batch.update(docRef, {
          ...r,
          updatedAt: new Date().toISOString()
        });
      } else {
        const newDocRef = doc(collection(db, WATER_METER_READINGS_COL));
        batch.set(newDocRef, {
          ...r,
          createdAt: new Date().toISOString()
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, WATER_METER_READINGS_COL);
  }
};


export const calculateWaterUtilityBill = (
  usage: number,
  config?: Partial<WaterUtilitySettings>
) => {
  const mode = config?.billingMode || 'pdam';
  const baseQuota = config?.baseQuotaM3 ?? 10;
  const baseFee = config?.baseFee ?? 35000;
  const ratePerM3 = config?.ratePerM3 ?? 3500;
  const maintenance = config?.maintenanceFee ?? 0;

  if (mode === 'flat') {
    return {
      totalAmount: baseFee + maintenance,
      baseFee,
      excessUsage: 0,
      excessFee: 0,
      ratePerM3,
      maintenanceFee: maintenance
    };
  }

  if (mode === 'pdam') {
    // Skema PDAM: Rp 35.000 untuk 10 m³ pertama
    const excessUsage = Math.max(0, usage - baseQuota);
    const excessFee = excessUsage * ratePerM3;
    const totalAmount = baseFee + excessFee + maintenance;
    return {
      totalAmount,
      baseFee,
      excessUsage,
      excessFee,
      ratePerM3,
      maintenanceFee: maintenance
    };
  }

  // Mode metered standar
  const totalAmount = (usage * ratePerM3) + maintenance;
  return {
    totalAmount,
    baseFee: 0,
    excessUsage: usage,
    excessFee: usage * ratePerM3,
    ratePerM3,
    maintenanceFee: maintenance
  };
};

