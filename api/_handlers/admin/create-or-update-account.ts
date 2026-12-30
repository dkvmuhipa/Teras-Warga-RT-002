import type { VercelRequest, VercelResponse } from '@vercel/node';
import admin from 'firebase-admin';
import {
  applyCors,
  getFirebaseAdmin,
  isTargetSuperAdmin,
  verifyAdminRequest,
} from '../../_lib/firebaseAdmin.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res, 'OPTIONS,POST')) return;

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const fbAdmin = getFirebaseAdmin();
  const authCheck = await verifyAdminRequest(req, fbAdmin);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const { email, password, name, phone, role, tenantId, officialId, houseId } = req.body || {};

  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ error: 'Alamat email tidak valid' });
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanPassword = typeof password === 'string' ? password.trim() : '';
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
  const assignedRole = typeof role === 'string' && role.trim() ? role.trim() : 'Admin';
  const targetTenantId = typeof tenantId === 'string' ? tenantId.trim() : '';

  if (!authCheck.isSuperAdmin) {
    if (assignedRole.toLowerCase().includes('super')) {
      return res.status(403).json({ error: 'Forbidden: Hanya Super Admin yang dapat menetapkan peran Super Admin.' });
    }
    if (await isTargetSuperAdmin(fbAdmin, cleanEmail)) {
      return res.status(403).json({ error: 'Forbidden: Tidak dapat mengubah akun Super Admin.' });
    }
    if (!authCheck.tenantId || authCheck.tenantId === 'all' || targetTenantId !== authCheck.tenantId) {
      return res.status(403).json({ error: 'Forbidden: Admin RT hanya dapat mengelola akun pada wilayah RT sendiri.' });
    }
  }

  try {
    let uid: string | undefined;
    let isExisting = false;

    try {
      const existingUser = await fbAdmin.auth().getUserByEmail(cleanEmail);
      uid = existingUser.uid;
      isExisting = true;
    } catch (err: any) {
      if (err.code !== 'auth/user-not-found') {
        throw err;
      }
    }

    if (!authCheck.isSuperAdmin && isExisting) {
      const existingAdminDoc = await fbAdmin.firestore().collection('admins').doc(cleanEmail).get().catch(() => null);
      const existingTenant = existingAdminDoc?.data()?.tenantId;
      if (existingTenant && existingTenant !== authCheck.tenantId) {
        return res.status(403).json({ error: 'Forbidden: Akun tersebut terdaftar di wilayah RT lain.' });
      }
    }

    if (!isExisting && (!cleanPassword || cleanPassword.length < 6)) {
      return res.status(400).json({ error: 'Password sementara minimal 6 karakter untuk akun baru.' });
    }
    if (isExisting && cleanPassword && cleanPassword.length < 6) {
      return res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
    }

    if (isExisting && uid) {
      const updatePayload: admin.auth.UpdateRequest = {};
      if (cleanName) updatePayload.displayName = cleanName;
      if (cleanPassword) updatePayload.password = cleanPassword;
      if (Object.keys(updatePayload).length > 0) {
        await fbAdmin.auth().updateUser(uid, updatePayload);
      }
    } else {
      const newUser = await fbAdmin.auth().createUser({
        email: cleanEmail,
        password: cleanPassword,
        displayName: cleanName || undefined,
      });
      uid = newUser.uid;
    }

    const firestore = fbAdmin.firestore();
    let resolvedOfficialId = typeof officialId === 'string' ? officialId : undefined;

    if (
      resolvedOfficialId &&
      !resolvedOfficialId.includes('-chairman') &&
      !resolvedOfficialId.includes('-secretary') &&
      !resolvedOfficialId.includes('-treasurer')
    ) {
      await firestore.collection('officials').doc(resolvedOfficialId).set(
        {
          email: cleanEmail,
          role: assignedRole,
          phone: cleanPhone || undefined,
          name: cleanName || undefined,
          tenantId: targetTenantId,
        },
        { merge: true }
      );
    } else {
      const snap = await firestore.collection('officials').where('tenantId', '==', targetTenantId).get();
      const normTarget = cleanName.toLowerCase().replace(/^(bpk\.|bapak|ibu|sdr\.|sdri\.)\s*/i, '').trim();
      let targetDocId: string | null = null;
      for (const docItem of snap.docs) {
        const dName = (docItem.data().name || '')
          .toLowerCase()
          .replace(/^(bpk\.|bapak|ibu|sdr\.|sdri\.)\s*/i, '')
          .trim();
        if (normTarget && dName === normTarget) {
          targetDocId = docItem.id;
          break;
        }
      }

      if (targetDocId) {
        await firestore.collection('officials').doc(targetDocId).update({
          email: cleanEmail,
          role: assignedRole,
          phone: cleanPhone || undefined,
        });
        resolvedOfficialId = targetDocId;
      } else {
        const newDoc = await firestore.collection('officials').add({
          name: cleanName,
          role: assignedRole,
          email: cleanEmail,
          phone: cleanPhone,
          tenantId: targetTenantId,
          houseId: houseId || 'Kantor RT',
          duties: [
            'Pengelolaan data kependudukan dan sensus warga',
            'Pencatatan dan verifikasi pembayaran iuran lingkungan',
            'Penerbitan surat pengantar dan administrasi digital',
            'Manajemen jadwal ronda dan keamanan lingkungan',
          ],
        });
        resolvedOfficialId = newDoc.id;
      }
    }

    if (uid) {
      const claims: Record<string, any> = {
        admin: true,
        role: assignedRole,
        tenantId: targetTenantId,
      };
      if (authCheck.isSuperAdmin && assignedRole.toLowerCase().includes('super')) {
        claims.superAdmin = true;
      }
      await fbAdmin.auth().setCustomUserClaims(uid, claims);
    }

    await firestore.collection('admins').doc(cleanEmail).set(
      {
        email: cleanEmail,
        uid: uid || '',
        name: cleanName,
        role: assignedRole,
        tenantId: targetTenantId,
        officialId: resolvedOfficialId || '',
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    await firestore
      .collection('auditLogs')
      .add({
        action: isExisting ? 'UPDATE_OFFICIAL_ACCOUNT' : 'CREATE_OFFICIAL_ACCOUNT',
        title: isExisting ? 'Perbarui Akun Pengurus' : 'Buat Akun Pengurus',
        description: `${isExisting ? 'Memperbarui' : 'Membuat'} akun login untuk ${cleanName || cleanEmail} sebagai ${assignedRole} (${targetTenantId})`,
        targetEmail: cleanEmail,
        targetName: cleanName,
        role: assignedRole,
        tenantId: targetTenantId,
        officialId: resolvedOfficialId || '',
        performedBy: authCheck.email || authCheck.uid,
        timestamp: new Date().toISOString(),
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      })
      .catch(() => {});

    return res.status(200).json({
      success: true,
      uid,
      email: cleanEmail,
      officialId: resolvedOfficialId,
      isExisting,
      message: isExisting
        ? `Akun ${cleanEmail} sudah ada dan berhasil ditautkan sebagai ${assignedRole} dengan kredensial yang diperbarui.`
        : `Akun login baru ${cleanEmail} berhasil dibuat di sistem.`,
    });
  } catch (err: any) {
    console.error('❌ [Vercel API] create-or-update-account error:', err?.message || err);
    return res.status(500).json({
      success: false,
      error: 'Gagal memproses akun pengurus di server.',
    });
  }
}
