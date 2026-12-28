# Laporan Audit Keamanan (Security Audit Report)

**Tanggal Audit Terakhir**: 28 Desember 2026  
**Ruang Lingkup**: Endpoint Serverless API (`api/`), Server Lokal (`server.ts`), Aturan Firestore & Storage (`firestore.rules`, `storage.rules`), dan Modul Admin (`components/admin/`)  
**Status Audit**: 🟡 **Perbaikan Kritis Diterapkan — Deploy Rules & Review Lanjutan Diperlukan**

---

## 1. Perbaikan Keamanan yang Diterapkan

| Kategori OWASP | Tingkat | Status | Tindakan Remediasi |
| :--- | :---: | :---: | :--- |
| **A01: Broken Access Control** | 🔴 Kritis | ✅ Diperbaiki di kode | Menghapus syarat `sign_in_provider == "password"` dari `isAdmin()` di `firestore.rules`. Mengetatkan tulis `admins` ke `isSuperAdmin()`, tulis `social_aid`/`socialAid` ke `isAdmin()`, baca/tulis `rentalContracts` (create publik, read/update/delete admin), serta validasi `fcmTokens`. Mengunci `storage.rules` (tulis nonaktif karena upload menggunakan Cloudinary). |
| **A01: Privilege Escalation API** | 🔴 Kritis | ✅ Diperbaiki | `api/_lib/firebaseAdmin.ts` + `api/admin/create-or-update-account.ts` & `delete-account.ts` (serta `server.ts`) membatasi admin RT hanya pada `tenantId` miliknya dan memblokir modifikasi/penghapusan akun Super Admin. Error Firebase Auth tidak lagi ditelan sebagai `200 OK`. |
| **A01: Endpoint Tanpa Auth** | 🔴 Kritis | ✅ Diperbaiki | `api/push/send.ts`, `api/whatsapp/*`, `api/gemini/generate-broadcast.ts`, `api/gemini/fleet-summary.ts` kini mewajibkan token admin/superadmin. `api/push/broadcast.ts` menerima token admin **atau** `panicAlertId` valid yang baru dibuat (`status == 'Active'`, sekali siar). `api/gemini/ask-rit.ts` mengunci `systemInstruction` di server, membatasi panjang pertanyaan (500 karakter), dan menambahkan rate-limit. |
| **A03: Injection, XSS & SSRF** | 🔴 Tinggi | ✅ Diperbaiki | `CheckpointQRGenerator.tsx` meng-escape `cp.name` sebelum cetak HTML. `ResidentRegistrationList.tsx` memvalidasi `data:image/(png|jpeg|jpg|webp|gif);base64,` dan merender `<img>` via DOM API (tanpa `document.write`). `api/upload.ts` & `server.ts` menolak URL remote (mitigasi SSRF), memvalidasi MIME base64, mengunci `folder`, dan menghapus file sementara Multer. |
| **A05: CORS & Misconfiguration** | 🟡 Sedang | ✅ Diperbaiki | `applyCors()` di `api/_lib/firebaseAdmin.ts` mengganti wildcard `*` + credentials dengan allowlist origin (`terasrt02.vercel.app`, `localhost`, `ALLOWED_ORIGINS`) dan mengizinkan header `Authorization`. |
| **A06: Vulnerable Components** | 🔴 Tinggi | ✅ Diperbarui | Menghapus dependensi tak terpakai/duplikat (`classnames`, `trim-canvas`, `socket.io-client`, `react-hot-toast`, `react-qr-code`) dan menjalankan `npm audit fix`. |

---

## 2. Catatan Arsitektur & Trade-off yang Masih Terbuka

1. **Deploy Aturan Firebase**: `firestore.rules` (ruleset `54c59572-bee1-44b2-b684-a748e13e32c1` → `cloud.firestore`) dan `storage.rules` (ruleset `41a94cea-e129-4523-86fd-b2d23ae6f727` → `firebase.storage/teras-warga.firebasestorage.app`) **sudah di-deploy** ke proyek `teras-warga` pada 28 Desember 2026 dan diverifikasi langsung via Firebase Rules API.
2. **Koleksi Baca Publik (Kebutuhan Portal Warga Saat Ini)**: Koleksi seperti `houses`, `iuranPayments`, dan `healthRecords` masih `allow read: if true` karena portal warga (`App.tsx`, `PublicHealth.tsx`, `PublicResidentDashboard.tsx`) belum menggunakan sesi Firebase Auth per-warga. Rencana lanjutan: migrasikan autentikasi warga ke Firebase Auth dan batasi baca berdasarkan UID/`houseId`.
3. **Rate Limiting Serverless**: Limiter di `api/_lib/firebaseAdmin.ts` berjalan in-memory per instance (ditandai `shortcut:`). Untuk trafik tinggi/serangan lintas instance, tingkatkan ke Redis/Upstash.

---

## 3. Verifikasi & Pengujian

- Static type check: `npm run lint` (`tsc --noEmit`)
- Smoke test helper keamanan & utilitas: `npm test` (`tsx --test scripts/smoke.test.ts`)
- Production build: `npm run build`

## 4. Pelaporan Kerentanan

Laporkan temuan keamanan ke `admin@teras.id` dan jangan mempublikasikan eksploitasi sebelum patch dirilis.
