import type { VercelRequest, VercelResponse } from '@vercel/node';
import admin from 'firebase-admin';
import {
  applyCors,
  getFirebaseAdmin,
  isTargetSuperAdmin,
  verifyAdminRequest,
} from '../../_lib/firebaseAdmin.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res, 'OPTIONS,POST,DELETE')) return;

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const fbAdmin = getFirebaseAdmin();
  const authCheck = await verifyAdminRequest(req, fbAdmin);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const { email, officialId, tenantId } = req.body || {};

  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ error: 'Email wajib disertakan' });
  }

  const cleanEmail = email.trim().toLowerCase();
  const targetTenantId = typeof tenantId === 'string' ? tenantId.trim() : '';

  if (!authCheck.isSuperAdmin) {
    if (await isTargetSuperAdmin(fbAdmin, cleanEmail)) {
      return res.status(403).json({ error: 'Forbidden: Tidak dapat menghapus akun Super Admin.' });
    }
    const existingAdminDoc = await fbAdmin.firestore().collection('admins').doc(cleanEmail).get().catch(() => null);
    const existingTenant = existingAdminDoc?.data()?.tenantId;
    if (
      !authCheck.tenantId ||
      authCheck.tenantId === 'all' ||
      (existingTenant && existingTenant !== authCheck.tenantId) ||
      (targetTenantId && targetTenantId !== authCheck.tenantId)
    ) {
      return res.status(403).json({ error: 'Forbidden: Admin RT hanya dapat menghapus akun pada wilayah RT sendiri.' });
    }
  }

  try {
    let authUserDeleted = false;
    let uidDeleted: string | null = null;

    try {
      const userRecord = await fbAdmin.auth().getUserByEmail(cleanEmail);
      if (userRecord?.uid) {
        await fbAdmin.auth().deleteUser(userRecord.uid);
        authUserDeleted = true;
        uidDeleted = userRecord.uid;
      }
    } catch (authError: any) {
      if (authError.code === 'auth/user-not-found') {
        authUserDeleted = true;
      } else {
        throw authError;
      }
    }

    const firestore = fbAdmin.firestore();

    if (
      typeof officialId === 'string' &&
      officialId &&
      !officialId.includes('-chairman') &&
      !officialId.includes('-secretary') &&
      !officialId.includes('-treasurer')
    ) {
      await firestore.collection('officials').doc(officialId).update({ email: '' }).catch(() => {});
    }

    const querySnap = await firestore.collection('officials').where('email', '==', cleanEmail).get();
    for (const docSnap of querySnap.docs) {
      await docSnap.ref.update({ email: '' });
    }

    await firestore.collection('admins').doc(cleanEmail).delete().catch(() => {});

    await firestore
      .collection('auditLogs')
      .add({
        action: 'DELETE_OFFICIAL_ACCOUNT',
        title: 'Hapus Akun Pengurus',
        description: `Mencabut & menghapus akun login untuk ${cleanEmail} (${targetTenantId || 'Semua RT'})`,
        targetEmail: cleanEmail,
        tenantId: targetTenantId,
        officialId: typeof officialId === 'string' ? officialId : '',
        performedBy: authCheck.email || authCheck.uid,
        timestamp: new Date().toISOString(),
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      })
      .catch(() => {});

    return res.status(200).json({
      success: true,
      message: `Akun login ${cleanEmail} berhasil dicabut dari sistem.`,
      authUserDeleted,
      uid: uidDeleted,
    });
  } catch (err: any) {
    console.error('❌ [Vercel API] delete-account error:', err?.message || err);
    return res.status(500).json({
      success: false,
      error: 'Gagal menghapus akun pengurus di server.',
    });
  }
}
