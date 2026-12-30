# Laporan Audit Keamanan (Security Audit Report)

**Tanggal Audit Terakhir**: 30 Desember 2026  
**Ruang Lingkup**: Konfigurasi Build (`vite.config.ts`), Endpoint Serverless API (`api/`), Server Lokal (`server.ts`), Aturan Firestore & Storage (`firestore.rules`, `storage.rules`), dan Modul Admin/Publik  
**Status Audit**: 🟡 **Seluruh Temuan Kritis di Kode Sudah Ditutup — Rotasi `GEMINI_API_KEY` Diperlukan**

---

## 1. Perbaikan Keamanan yang Diterapkan

| Kategori OWASP | Tingkat | Status | Tindakan Remediasi |
| :--- | :---: | :---: | :--- |
| **A02: Exposed Server Secret** | 🔴 Kritis | ✅ Diperbaiki (wajib rotasi) | Menghapus `API_KEY` dan `GEMINI_API_KEY` dari `safeClientEnv` dan `define:` di `vite.config.ts` sehingga kunci Gemini tidak lagi ikut tercetak ke bundle publik `dist/assets/*.js`. **Tindakan manual:** rotasi `GEMINI_API_KEY` di Google AI Studio & Vercel. |
| **A01: Broken Access Control (Rules)** | 🔴 Kritis | ✅ Deployed | Menghapus `sign_in_provider == "password"` dari `isAdmin()`, mengunci tulis `admins` ke `isSuperAdmin()`, tulis `social_aid`/`socialAid` ke `isAdmin()`, baca/ubah/hapus `rentalContracts` ke `isAdmin()`, mengunci `allow update` pada 8 koleksi operasional (`umkmOrders`, `patrolSessions`, `attendance`, `rondaAttendance`, `rondaSwapRequests`, `assetBorrowRequests`, `communityWorks`, `waterMeterReadings`) ke `isAdmin()`, menambahkan `isResidentOwner(houseId)` pada `updateRequests` read, dan mengunci `storage.rules` (`allow write: if false`). |
| **A01: Privilege Escalation API** | 🔴 Kritis | ✅ Diperbaiki | `api/_lib/firebaseAdmin.ts` + `api/admin/*` membatasi admin RT hanya pada `tenantId` miliknya dan memblokir modifikasi/penghapusan akun Super Admin. Error Firebase Auth tidak lagi ditelan sebagai `200 OK`. |
| **A01: Endpoint Tanpa Auth** | 🔴 Kritis | ✅ Diperbaiki | `api/push/send.ts`, `api/whatsapp/*`, `api/gemini/generate-broadcast.ts`, dan `api/gemini/fleet-summary.ts` mewajibkan token admin/superadmin. `api/push/broadcast.ts` menerima token admin **atau** `panicAlertId` valid yang baru dibuat (`status == 'Active'`, sekali siar). `api/gemini/ask-rit.ts` mengunci `systemInstruction` di server dengan rate-limit. |
| **A07: Resident Auth Foundation** | 🟡 Sedang | ✅ Diperbaiki | Endpoint `POST /api/resident/login` menukar `houseId + accessCode` (dengan `safeEqualSecret` constant-time & rate limit per IP/rumah) menjadi Firebase Custom Token `{ resident: true, houseId, tenantId }`. `App.tsx` dan `PublicHealth.tsx` menolak klaim `resident: true` agar tidak pernah diperlakukan sebagai admin. |
| **A03: Injection, XSS & SSRF** | 🔴 Tinggi | ✅ Diperbaiki | `CheckpointQRGenerator.tsx` meng-escape `cp.name`, `ResidentRegistrationList.tsx` memvalidasi `data:image/*;base64,` dan memakai DOM API, `api/upload.ts` menolak URL remote (anti-SSRF) & SVG/HTML. |
| **A05: CORS & Tabnabbing** | 🟡 Sedang | ✅ Diperbaiki | Seluruh endpoint API (termasuk `api/aqi.ts` dan `api/weather.ts`) kini memakai `applyCors()`. Panggilan `window.open(..., '_blank')` eksternal memakai `'noopener,noreferrer'`. |
| **A06: Vulnerable Components** | 🟡 Sedang | ✅ Sebagian | Menghapus dependensi tak terpakai (`classnames`, `trim-canvas`, `socket.io`, `socket.io-client`, `multer`, `react-hot-toast`, `react-qr-code`) dan menjalankan `npm audit fix`. Advisory transien yang tersisa membutuhkan major upgrade (`firebase`, `firebase-admin`, `@vercel/node`, `exceljs`). |

---

## 2. Catatan Arsitektur & Langkah Lanjutan

1. **Deploy Aturan Firebase**: `firestore.rules` dan `storage.rules` sudah di-deploy ke proyek `teras-warga` via Firebase Rules API.
2. **Rotasi `GEMINI_API_KEY`**: Segera buat kunci baru di Google AI Studio dan perbarui `GEMINI_API_KEY` di Vercel Environment Variables karena kunci lama pernah terbawa ke bundle build sebelumnya.
3. **Migrasi Baca Privat `houses` (Tahap 2)**: Setelah seluruh warga beralih ke sesi custom token (`api/resident/login.ts`), pisahkan proyeksi publik (`housesPublic` tanpa NIK/KK/PIN/HP) agar `houses` dan `iuranPayments` dapat dikunci ke `isAdmin() || isResidentOwner(houseId)`.
4. **Rate Limiting Serverless**: Limiter di `api/_lib/firebaseAdmin.ts` bersifat in-memory per instance (ditandai `shortcut:`). Untuk skala tinggi lintas instance, tingkatkan ke Redis/Upstash.

## 3. Verifikasi

- Static type check: `npm run lint` (`tsc --noEmit`)
- Smoke tests: `npm test` (`tsx --test scripts/smoke.test.ts`)
- Production build: `npm run build`
