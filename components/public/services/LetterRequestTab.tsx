import React, { useState, useEffect } from 'react';
import {
  FileText, Send, User, MapPin, Calendar, Briefcase, Heart, Flag, Home, Lock,
  CheckCircle2, Clock, Eye, EyeOff, Users, Info, ArrowRight, Phone, ShieldCheck,
  Shield, ShieldAlert, ChevronDown, Sparkles, Building, RefreshCw, Check, UserCheck, MessageCircle, ExternalLink
} from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { PdfConfig, LetterRequest } from '../../../types';
import {
  addLetterToDb, validateResidentAccess, formatHouseId, checkWasteRetribution,
  handleFirestoreError, OperationType
} from '../../../services/databaseService';
import { Button } from '../../ui/Button';

interface LetterRequestTabProps {
  pdfConfig: PdfConfig;
  initialHouseId: string;
  initialRequestType?: string;
  accessCode: string;
  setAccessCode: (v: string) => void;
  onSaveHistory: (item: any) => void;
}

export const LetterRequestTab: React.FC<LetterRequestTabProps> = ({
  pdfConfig,
  initialHouseId,
  initialRequestType,
  accessCode,
  setAccessCode,
  onSaveHistory,
}) => {
  const saveToHistory = onSaveHistory;
  const [showPin, setShowPin] = useState(false);

  const [requestType, setRequestType] = useState<string>('Surat Pengantar');
  const [customRequestType, setCustomRequestType] = useState('');
  const [applicantName, setApplicantName] = useState('');
  const [nik, setNik] = useState('');
  const [familyHeadName, setFamilyHeadName] = useState(''); 
  const [birthPlace, setBirthPlace] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState<'Laki-laki' | 'Perempuan'>('Laki-laki');
  const [religion, setReligion] = useState('Islam');
  const [job, setJob] = useState('');
  const [maritalStatus, setMaritalStatus] = useState<LetterRequest['maritalStatus']>('Kawin');
  const [nationality, setNationality] = useState('Indonesia'); 
  const [addressKtp, setAddressKtp] = useState('');
  const [currentAddress, setCurrentAddress] = useState('');
  const [isSameAddress, setIsSameAddress] = useState(false);
  const [houseId, setHouseId] = useState(initialHouseId);
  const [purposeDetail, setPurposeDetail] = useState(''); 
  const [letterStep, setLetterStep] = useState(1); // NEW: Step for letter request
  
  const dynamicTemplates = pdfConfig.letterTemplates?.reduce((acc, curr) => {
    acc[curr.type] = curr.suggestion;
    return acc;
  }, {} as Record<string, string>) || {
    'Surat Rekomendasi Bantuan Beras (Bulog)': 'Surat rekomendasi resmi Ketua RT sebagai prasyarat kuota pengganti penerima bantuan pangan beras cadangan pemerintah (Bulog) di Kantor Kelurahan Tondo.',
    'Surat Pengantar': 'Surat pengantar umum untuk berbagai keperluan administratif.',
    'Surat Pengantar KTP': 'Persyaratan permohonan pembuatan KTP baru / perpanjangan KTP di Kantor Kelurahan.',
    'Surat Pengantar KK': 'Persyaratan perubahan data Kartu Keluarga / penambahan anggota keluarga baru.',
    'Surat Keterangan Domisili': 'Keterangan domisili untuk keperluan melamar pekerjaan / pembukaan rekening bank.',
    'Surat Keterangan Domisili Usaha (SKDU)': 'Persyaratan penerbitan Surat Izin Usaha Perdagangan (NIB/SIUP), pengajuan legalitas UMKM, pembuatan NPWP Badan, serta pembukaan rekening operasional usaha di wilayah Kelurahan Tondo.',
    'Surat Keterangan Tidak Mampu (SKTM)': 'Persyaratan pengajuan bantuan sosial (PKH/BPNT/PBI-JK), beasiswa pendidikan KIP Kuliah, atau keringanan biaya pengobatan medis di Rumah Sakit.',
    'Surat Izin Keramaian': 'Permohonan izin penyelenggaraan acara syukuran/hajatan warga pada lingkungan RT 02.',
    'Surat Keterangan Usaha': 'Persyaratan pengajuan modal usaha perbankan (KUR) atau legalitas usaha mikro warga.',
    'Surat Keterangan Berkelakuan Baik': 'Persyaratan rekomendasi pengurusan SKCK di Kepolisian / pendaftaran seleksi kerja.',
    'Surat Keterangan Kematian': 'Persyaratan permohonan akta kematian / pelaporan warga meninggal dunia ke Kantor Kelurahan Tondo.',
    'Surat Keterangan Kelahiran': 'Persyaratan pembuatan akta kelahiran anak baru / pendaftaran ke dalam Kartu Keluarga.',
    'Surat Keterangan Waris / Ahli Waris': 'Persyaratan administrasi pengurusan hak waris / pembagian harta waris keluarga.',
    'Surat Keterangan Pindah / Datang': 'Persyaratan pengurusan surat pindah domisili keluar daerah atau pelaporan kedatangan warga baru.',
    'Surat Pengantar Nikah (Model N1 - N4)': 'Persyaratan rekomendasi pernikahan untuk pengurusan blanko Model N1 (Keterangan Untuk Nikah), N2 (Asal-Usul), N4 (Izin Orang Tua), dan rekomendasi KUA di Kantor Kelurahan Tondo.',
  };

  const letterRequirements: Record<string, string[]> = {
    'Surat Rekomendasi Bantuan Beras (Bulog)': ['Fotokopi Kartu Keluarga (KK)', 'KTP Asli Pemohon/Kepala Keluarga'],
    'Surat Pengantar': ['Fotokopi KTP', 'Fotokopi KK'],
    'Surat Pengantar KTP': ['Fotokopi Kartu Keluarga (KK)', 'KTP Lama (jika perpanjangan)', 'Pas Foto 3x4 (2 lembar)'],
    'Surat Pengantar KK': ['KK Asli', 'Surat Pindah (jika warga baru)', 'Akta Kelahiran/Nikah (jika tambah anggota)'],
    'Surat Keterangan Domisili': ['Fotokopi KTP', 'Fotokopi KK', 'Surat Keterangan Kerja (jika untuk melamar)'],
    'Surat Keterangan Domisili Usaha (SKDU)': ['Fotokopi KTP & KK Pemilik Usaha', 'Foto Lokasi Tempat Usaha / Toko', 'Surat Perjanjian Sewa / Bukti Kepemilikan Tempat', 'Bukti Lunas PBB Tahun Berjalan (jika ada)'],
    'Surat Keterangan Tidak Mampu (SKTM)': ['Fotokopi KK & KTP Pemohon', 'Foto Rumah Tampak Depan', 'Surat Pernyataan Tidak Mampu Bermaterai Rp 10.000'],
    'Surat Keterangan Usaha': ['Fotokopi KTP Pemilik Usaha', 'Foto Tempat Usaha', 'Surat Pernyataan Usaha Mandiri'],
    'Surat Keterangan Berkelakuan Baik': ['Fotokopi KTP & KK', 'Pas Foto 4x6 Latar Merah (2 lembar)'],
    'Surat Keterangan Kematian': ['Surat Kematian dari RS / RT lama', 'Fotokopi KTP Alm/Almh', 'Fotokopi KK Terkait'],
    'Surat Keterangan Kelahiran': ['Surat Keterangan Lahir dari Bidan/Rumah Sakit', 'Fotokopi Buku Nikah Orang Tua', 'Fotokopi KK Orang Tua'],
    'Surat Keterangan Waris / Ahli Waris': ['Surat Kematian Pewaris', 'Fotokopi KTP Semua Ahli Waris', 'Fotokopi KK Semua Ahli Waris', 'Pernyataan Silsilah Keluarga Ahli Waris'],
    'Surat Keterangan Pindah / Datang': ['Surat Pindah Resmi dari daerah asal (untuk datang)', 'Fotokopi KTP & KK Pemohon'],
    'Surat Pengantar Nikah (Model N1 - N4)': ['Fotokopi KTP & KK Calon Pengantin', 'Fotokopi Akta Kelahiran / Ijazah', 'Fotokopi KTP & KK Orang Tua / Wali', 'Pas Foto Latar Biru (2x3 = 4 lbr, 3x4 = 2 lbr)', 'Surat Pernyataan Belum Pernah Menikah (Bermaterai)'],
  };

  const [isSubmittingLetter, setIsSubmittingLetter] = useState(false);
  const [checkedRequirements, setCheckedRequirements] = useState<Record<string, boolean>>({});
  const [lastLetterSubmissionTime, setLastLetterSubmissionTime] = useState<number>(0);

  const estimatedTimes: Record<string, string> = {
    'Surat Rekomendasi Bantuan Beras (Bulog)': 'Prioritas (Hari Ini s.d. 17.00)',
    'Surat Pengantar': '1x24 Jam',
    'Surat Pengantar KTP': '1x24 Jam',
    'Surat Pengantar KK': '1-2 Hari Kerja',
    'Surat Keterangan Domisili': '1x24 Jam',
    'Surat Keterangan Domisili Usaha (SKDU)': '1-2 Hari Kerja',
    'Surat Keterangan Tidak Mampu (SKTM)': '1-2 Hari Kerja',
    'Surat Izin Keramaian': '1x24 Jam',
    'Surat Keterangan Usaha': '1-2 Hari Kerja',
    'Surat Keterangan Berkelakuan Baik': '1x24 Jam',
    'Surat Keterangan Kematian': '1x24 Jam',
    'Surat Keterangan Kelahiran': '1x24 Jam',
    'Surat Keterangan Waris / Ahli Waris': '1-2 Hari Kerja',
    'Surat Keterangan Pindah / Datang': '1-2 Hari Kerja',
    'Surat Pengantar Nikah (Model N1 - N4)': '1x24 Jam',
    'Lainnya': 'Menunggu Konfirmasi RT'
  };

  const handleUseTemplate = () => {
    const template = dynamicTemplates[requestType];
    if (template) setPurposeDetail(template);
  };
  
  // New Fields State
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [education, setEducation] = useState('SMA/Sederajat');
  const [familyStatus, setFamilyStatus] = useState<LetterRequest['familyStatus']>('Kepala Keluarga');
  const [bloodType, setBloodType] = useState<LetterRequest['bloodType']>('-');

  useEffect(() => {
    if (initialHouseId) setHouseId(initialHouseId);
  }, [initialHouseId]);

  useEffect(() => {
    if (initialRequestType) setRequestType(initialRequestType);
  }, [initialRequestType]);

  const handleNextToStep2 = () => {
    if (!applicantName.trim()) {
      toast.error("Validasi Gagal", { description: "Nama Lengkap wajib diisi sesuai KTP." });
      return;
    }
    if (!nik.trim()) {
      toast.error("Validasi Gagal", { description: "NIK (16 Digit) wajib diisi." });
      return;
    }
    if (!/^\d{16}$/.test(nik.trim())) {
      toast.error("Validasi Gagal", { description: "NIK harus terdiri dari 16 digit angka." });
      return;
    }
    if (!familyHeadName.trim()) {
      toast.error("Validasi Gagal", { description: "Nama Kepala Keluarga / Penghuni wajib diisi." });
      return;
    }
    if (!birthPlace.trim()) {
      toast.error("Validasi Gagal", { description: "Tempat Lahir wajib diisi." });
      return;
    }
    if (!birthDate) {
      toast.error("Validasi Gagal", { description: "Tanggal Lahir wajib diisi." });
      return;
    }
    if (!nationality.trim()) {
      toast.error("Validasi Gagal", { description: "Kewarganegaraan wajib diisi." });
      return;
    }
    if (!job.trim()) {
      toast.error("Validasi Gagal", { description: "Pekerjaan wajib diisi." });
      return;
    }
    if (!addressKtp.trim()) {
      toast.error("Validasi Gagal", { description: "Alamat Sesuai KTP wajib diisi." });
      return;
    }
    if (!isSameAddress && !currentAddress.trim()) {
      toast.error("Validasi Gagal", { description: "Alamat Domisili Saat Ini wajib diisi karena berbeda dengan KTP." });
      return;
    }
    setLetterStep(2);
  };

  const handleNextToStep3 = () => {
    const cleanPhone = phone.trim().replace(/[^0-9+]/g, '');
    if (!cleanPhone) {
      toast.error("Validasi Gagal", { description: "Nomor HP / WhatsApp wajib diisi." });
      return;
    }
    if (!/^(0|62|\+62)/.test(cleanPhone) || cleanPhone.replace(/\D/g, '').length < 9 || cleanPhone.replace(/\D/g, '').length > 15) {
      toast.error("Validasi Gagal", { description: "Format nomor HP / WhatsApp tidak valid. Masukkan nomor yang benar (contoh: 08123456789 atau +628123456789)." });
      return;
    }
    if (requestType === 'Lainnya' && !customRequestType.trim()) {
      toast.error("Validasi Gagal", { description: "Silakan sebutkan jenis surat lainnya secara spesifik." });
      return;
    }
    if (!purposeDetail.trim()) {
      toast.error("Validasi Gagal", { description: "Tujuan / Keperluan Surat wajib diisi." });
      return;
    }
    setLetterStep(3);
  };

  const handleSubmitSurat = async (e?: React.FormEvent | React.MouseEvent) => { 
    if (e) e.preventDefault(); 
    if (isSubmittingLetter) return;

    const now = Date.now();
    if (now - lastLetterSubmissionTime < 15000) {
      toast.warning("Pengajuan Sedang Diproses", {
        description: "Mohon tunggu sejenak, permohonan Anda sedang disimpan ke sistem rukun tetangga."
      });
      return;
    }

    setIsSubmittingLetter(true);
    try {
      // Re-validate All Steps
      if (!applicantName.trim() || !nik.trim() || !/^\d{16}$/.test(nik.trim()) || !familyHeadName.trim() || !birthPlace.trim() || !birthDate || !nationality.trim() || !job.trim() || !addressKtp.trim() || (!isSameAddress && !currentAddress.trim())) {
        toast.error("Validasi Gagal", { description: "Tolong lengkapi semua data identitas diri di Step 1 dengan benar." });
        setLetterStep(1);
        setIsSubmittingLetter(false);
        return;
      }
      const cleanPhone = phone.trim().replace(/[^0-9+]/g, '');
      if (!cleanPhone || !/^(0|62|\+62)/.test(cleanPhone) || cleanPhone.replace(/\D/g, '').length < 9 || cleanPhone.replace(/\D/g, '').length > 15) {
        toast.error("Validasi Gagal", { description: "Nomor HP / WhatsApp wajib diisi dengan format yang benar." });
        setLetterStep(2);
        return;
      }
      if (requestType === 'Lainnya' && !customRequestType.trim()) {
        toast.error("Validasi Gagal", { description: "Silakan sebutkan jenis surat lainnya di Step 2." });
        setLetterStep(2);
        return;
      }
      if (!purposeDetail.trim()) {
        toast.error("Validasi Gagal", { description: "Tujuan / Keperluan Surat wajib diisi pada Step 2." });
        setLetterStep(2);
        return;
      }
      if (!houseId.trim()) {
        toast.error("Validasi Gagal", { description: "Blok Rumah wajib diisi pada Step 3." });
        setLetterStep(3);
        return;
      }
      if (!accessCode.trim()) {
        toast.error("Validasi Gagal", { description: "PIN Akses wajib diisi pada Step 3." });
        setLetterStep(3);
        return;
      }

      const isValid = await validateResidentAccess(houseId, accessCode);
      if (!isValid) {
        toast.error("Verifikasi Gagal!", {
          description: "Kode Akses Rumah tidak valid. Silakan hubungi Ketua RT jika lupa kode."
        });
        return;
      }

      const formattedHouseId = formatHouseId(houseId);
      
      // Check Waste Retribution (Informative reminder without blocking citizen public services)
      const retribution = await checkWasteRetribution(formattedHouseId);
      if (!retribution.paid) {
        toast.info("INFORMASI IURAN LINGKUNGAN", {
          description: `Tagihan Iuran Sampah & Air untuk bulan ${retribution.month || 'berjalan'} belum tercatat. Pengajuan surat Anda tetap diproses. Mohon luangkan waktu untuk menyelesaikan iuran lingkungan.`,
          duration: 8000
        });
      }

      const finalRequestType = requestType === 'Lainnya' ? customRequestType : requestType;

      const letterData: LetterRequest = { 
        id: Date.now().toString(), 
        type: finalRequestType, 
        applicantName, 
        nik, 
        familyHeadName, 
        birthPlace, 
        birthDate, 
        gender, 
        religion, 
        job, 
        maritalStatus, 
        nationality, 
        addressKtp, 
        currentAddress: isSameAddress ? addressKtp : currentAddress,
        houseId: formattedHouseId, 
        purposeDetail, 
        phone,
        email,
        education,
        familyStatus,
        bloodType,
        status: 'Menunggu', 
        date: new Date().toISOString(),
        estimatedTime: estimatedTimes[finalRequestType] || estimatedTimes['Lainnya']
      }; 
      
      await addLetterToDb(letterData); 
      const historyItem = {...letterData, category: 'Surat', title: `Surat ${finalRequestType}`};
      saveToHistory(historyItem); 
      
      toast.success("Surat Berhasil Diajukan!", {
        description: `ID: #${letterData.id.slice(-8)} | Estimasi: ${letterData.estimatedTime}`,
        action: {
          label: "WhatsApp RT",
          onClick: () => window.open(`https://wa.me/${(pdfConfig.rtPhone || '6285961194621').toString().replace(/^0/, '62').replace(/\D/g, '')}?text=Halo%20Pak%20RT,%20saya%20telah%20mengajukan%20${finalRequestType}%20dengan%20ID%20${letterData.id.slice(-8)}.%20Mohon%20bantuannya%20untuk%20verifikasi.`, '_blank')
        },
        duration: 10000
      });
      
      setLastLetterSubmissionTime(Date.now());
      // Reset form
      setApplicantName(''); setNik(''); setFamilyHeadName(''); setBirthPlace(''); setBirthDate(''); setJob(''); setAddressKtp(''); setHouseId(''); setPurposeDetail(''); setAccessCode('');
      setNationality('Indonesia'); setMaritalStatus('Kawin'); setPhone(''); setEmail(''); setCustomRequestType('');
      setLetterStep(1); // Reset step
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, "letters");
      toast.error("Gagal mengajukan surat.");
    } finally {
      setIsSubmittingLetter(false);
    }
  };

  return (
          <motion.div 
            key="surat"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="bg-white p-6 md:p-12 rounded-[2.5rem] border border-slate-200/80 shadow-sm overflow-hidden"
          >
            {/* Header Area */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10 pb-6 border-b border-slate-100">
              <div className="flex items-center gap-4">
                <div className="p-3.5 bg-indigo-50 text-indigo-600 rounded-2xl border border-indigo-100 shrink-0">
                  <FileText size={28} strokeWidth={2} />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-indigo-600 uppercase tracking-[0.2em] block mb-0.5">Pelayanan Administrasi Warga</span>
                  <h2 className="text-xl md:text-2xl font-semibold text-slate-900 tracking-tight">Permohonan Surat Pengantar</h2>
                  <p className="text-slate-500 text-xs font-medium mt-0.5">Dapatkan pengantar resmi RT 02 ke Kelurahan Tondo secara instan dan digital.</p>
                </div>
              </div>
            </div>

            {/* Palu City Regulation Notice - Modernized Banner */}
            <div className="mb-10 p-6 bg-gradient-to-r from-amber-50 to-orange-50/70 border border-amber-200/70 rounded-[2rem] flex items-start gap-4 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 left-0 w-1.5 h-full bg-amber-500" />
              <div className="p-3 bg-white text-amber-600 rounded-2xl shadow-sm shrink-0">
                <ShieldAlert size={22} className="animate-bounce" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-amber-900 uppercase tracking-widest">Aturan Pemerintah Kota Palu</p>
                <p className="text-[13px] font-medium text-amber-800 mt-1 leading-relaxed">
                  Berdasarkan peraturan daerah, pembayaran <b>Retribusi Sampah</b> wajib dilunasi sebelum mengurus surat administrasi warga. Sistem kami terintegrasi untuk mengecek pelunasan iuran secara otomatis saat data dikirimkan.
                </p>
              </div>
            </div>

            {/* Stepper Progress Block */}
            <div className="flex items-center justify-center mb-16 px-2 md:px-0">
              <div className="flex items-center w-full max-w-2xl justify-between">
                {[
                  { step: 1, label: 'Identitas', icon: User },
                  { step: 2, label: 'Keperluan', icon: Briefcase },
                  { step: 3, label: 'Verifikasi', icon: Lock }
                ].map((s, i) => {
                  const Icon = s.icon;
                  const isActive = letterStep >= s.step;
                  const isCompleted = letterStep > s.step;
                  return (
                    <React.Fragment key={s.step}>
                      <div className="flex flex-col items-center relative z-10">
                        <motion.div 
                          animate={{ 
                            scale: letterStep === s.step ? 1.08 : 1,
                            backgroundColor: isCompleted ? 'rgb(16, 185, 129)' : isActive ? 'rgb(79, 70, 229)' : 'rgb(241, 245, 249)',
                            color: isActive ? 'rgb(255, 255, 255)' : 'rgb(148, 163, 184)',
                            boxShadow: isActive ? '0 10px 15px -3px rgba(79, 70, 229, 0.3)' : 'none'
                          }}
                          className={`w-12 h-12 md:w-14 md:h-14 rounded-2xl flex items-center justify-center text-sm font-semibold`}
                        >
                          {isCompleted ? <CheckCircle2 size={22} className="text-white" /> : <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />}
                        </motion.div>
                        <span className={`absolute -bottom-7 text-[9px] md:text-[10px] font-semibold uppercase tracking-widest whitespace-nowrap transition-colors duration-300 ${isActive ? 'text-indigo-600' : 'text-slate-400'}`}>
                          {s.label}
                        </span>
                      </div>
                      {i < 2 && (
                        <div className="flex-1 h-[3px] mx-2 bg-slate-100 rounded-full overflow-hidden relative">
                          <motion.div 
                            initial={false}
                            animate={{ width: letterStep > s.step ? '100%' : '0%' }}
                            className="h-full bg-indigo-600"
                            transition={{ duration: 0.4 }}
                          />
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            <form onSubmit={handleSubmitSurat} className="space-y-12">
              {/* STEP 1: IDENTITAS DIRI */}
              {letterStep === 1 && (
                <motion.div 
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="space-y-12"
                >
                  <div className="flex items-center gap-4 border-b border-slate-100 pb-4">
                    <div className="w-10 h-10 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center font-semibold shadow-sm">01</div>
                    <div>
                      <h3 className="text-lg font-semibold text-slate-800 tracking-tight">Identitas Diri Pemohon</h3>
                      <p className="text-xs text-slate-400 font-bold">Pastikan data yang Anda masukkan sesuai dengan KTP & Kartu Keluarga (KK).</p>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-7">
                    {/* SECTION A: Identitas Utama */}
                    <div className="md:col-span-2">
                      <span className="text-[10px] font-semibold text-indigo-600 uppercase tracking-widest block mb-4">A. Informasi Kependudukan Utama</span>
                    </div>

                    <div className="md:col-span-2 group">
                      <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2 ml-1">Nama Lengkap Sesuai KTP</label>
                      <div className="relative">
                        <input 
                          className="w-full p-4.5 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-colors placeholder:text-slate-300" 
                          value={applicantName} 
                          onChange={e=>setApplicantName(e.target.value)} 
                          required 
                          placeholder="Masukkan nama lengkap Anda"
                        />
                        <User className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors" size={18} />
                      </div>
                    </div>

                    <div className="group">
                      <div className="flex justify-between items-center mb-2 ml-1">
                        <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest">NIK (16 Digit)</label>
                        <span className={`text-[10px] font-semibold transition-colors ${nik.length === 16 ? 'text-emerald-600' : 'text-slate-400'}`}>
                          {nik.length}/16 Digit
                        </span>
                      </div>
                      <input 
                        maxLength={16}
                        className={`w-full p-4.5 bg-slate-50/50 hover:bg-slate-50 border rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-colors ${nik.length > 0 && nik.length < 16 ? 'border-amber-300 focus:border-amber-500 focus:ring-amber-500/10' : nik.length === 16 ? 'border-emerald-400 focus:border-emerald-500 focus:ring-emerald-500/10' : 'border-slate-200'}`} 
                        value={nik} 
                        onChange={e=>setNik(e.target.value.replace(/\D/g, ''))} 
                        required 
                        placeholder="Contoh: 720102XXXXXXXXXX"
                      />
                    </div>

                    <div className="group">
                      <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2 ml-1">Nama Kepala Keluarga (di KK)</label>
                      <input 
                        className="w-full p-4.5 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-colors" 
                        value={familyHeadName} 
                        onChange={e=>setFamilyHeadName(e.target.value)} 
                        required 
                        placeholder="Contoh: Budi Santoso"
                      />
                    </div>

                    {/* SECTION B: Biodata Lahir */}
                    <div className="md:col-span-2 mt-4">
                      <span className="text-[10px] font-semibold text-indigo-600 uppercase tracking-widest block mb-4">B. Tempat & Tanggal Lahir</span>
                    </div>

                    <div className="group">
                      <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2 ml-1">Tempat Lahir</label>
                      <input 
                        className="w-full p-4.5 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-colors" 
                        value={birthPlace} 
                        onChange={e=>setBirthPlace(e.target.value)} 
                        required
                        placeholder="Contoh: Palu"
                      />
                    </div>

                    <div className="group">
                      <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2 ml-1">Tanggal Lahir</label>
                      <input 
                        type="date" 
                        className="w-full p-4.5 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-colors" 
                        value={birthDate} 
                        onChange={e=>setBirthDate(e.target.value)} 
                        required
                      />
                    </div>

                    {/* SECTION C: Detail Personal */}
                    <div className="md:col-span-2 mt-4">
                      <span className="text-[10px] font-semibold text-indigo-600 uppercase tracking-widest block mb-4">C. Profil Sosial & Kependudukan</span>
                    </div>

                    <div className="group">
                      <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2 ml-1">Jenis Kelamin</label>
                      <div className="relative">
                        <select 
                          className="w-full p-4.5 pr-12 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-colors appearance-none cursor-pointer" 
                          value={gender} 
                          onChange={e=>setGender(e.target.value as any)}
                        >
                          <option>Laki-laki</option>
                          <option>Perempuan</option>
                        </select>
                        <ChevronDown className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none group-focus-within:text-indigo-600 transition-colors" size={18} />
                      </div>
                    </div>

                    <div className="group">
                      <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2 ml-1">Agama</label>
                      <div className="relative">
                        <select 
                          className="w-full p-4.5 pr-12 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-colors appearance-none cursor-pointer" 
                          value={religion} 
                          onChange={e=>setReligion(e.target.value)}
                        >
                          <option>Islam</option>
                          <option>Kristen</option>
                          <option>Katolik</option>
                          <option>Hindu</option>
                          <option>Buddha</option>
                          <option>Konghucu</option>
                        </select>
                        <ChevronDown className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none group-focus-within:text-indigo-600 transition-colors" size={18} />
                      </div>
                    </div>

                    <div className="group">
                      <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2 ml-1">Status Perkawinan</label>
                      <div className="relative">
                        <select 
                          className="w-full p-4.5 pr-12 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-colors appearance-none cursor-pointer" 
                          value={maritalStatus} 
                          onChange={e=>setMaritalStatus(e.target.value as any)}
                        >
                          <option>Belum Kawin</option>
                          <option>Kawin</option>
                          <option>Cerai Hidup</option>
                          <option>Cerai Mati</option>
                        </select>
                        <ChevronDown className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none group-focus-within:text-indigo-600 transition-colors" size={18} />
                      </div>
                    </div>

                    <div className="group">
                      <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2 ml-1">Kewarganegaraan</label>
                      <input 
                        className="w-full p-4.5 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-colors" 
                        value={nationality} 
                        onChange={e=>setNationality(e.target.value)} 
                        required 
                        placeholder="Contoh: WNI"
                      />
                    </div>

                    <div className="group">
                      <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2 ml-1">Pekerjaan</label>
                      <input 
                        className="w-full p-4.5 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-colors" 
                        value={job} 
                        onChange={e=>setJob(e.target.value)} 
                        required
                        placeholder="Contoh: Karyawan Swasta"
                      />
                    </div>

                    <div className="group">
                      <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2 ml-1">Golongan Darah</label>
                      <div className="relative">
                        <select 
                          className="w-full p-4.5 pr-12 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-colors appearance-none cursor-pointer" 
                          value={bloodType} 
                          onChange={e=>setBloodType(e.target.value as any)}
                        >
                          <option>-</option>
                          <option>A</option>
                          <option>B</option>
                          <option>AB</option>
                          <option>O</option>
                        </select>
                        <ChevronDown className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none group-focus-within:text-indigo-600 transition-colors" size={18} />
                      </div>
                    </div>

                    <div className="group">
                      <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2 ml-1">Pendidikan Terakhir</label>
                      <div className="relative">
                        <select 
                          className="w-full p-4.5 pr-12 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-colors appearance-none cursor-pointer" 
                          value={education} 
                          onChange={e=>setEducation(e.target.value)}
                        >
                          <option>SD/Sederajat</option>
                          <option>SMP/Sederajat</option>
                          <option>SMA/Sederajat</option>
                          <option>D3</option>
                          <option>S1</option>
                          <option>S2</option>
                          <option>S3</option>
                          <option>Tidak Sekolah</option>
                        </select>
                        <ChevronDown className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none group-focus-within:text-indigo-600 transition-colors" size={18} />
                      </div>
                    </div>

                    <div className="group">
                      <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2 ml-1">Hubungan Keluarga</label>
                      <div className="relative">
                        <select 
                          className="w-full p-4.5 pr-12 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-colors appearance-none cursor-pointer" 
                          value={familyStatus} 
                          onChange={e=>setFamilyStatus(e.target.value as any)}
                        >
                          <option>Kepala Keluarga</option>
                          <option>Suami</option>
                          <option>Istri</option>
                          <option>Anak</option>
                          <option>Menantu</option>
                          <option>Cucu</option>
                          <option>Orang Tua</option>
                          <option>Mertua</option>
                          <option>Saudara/Adik/Kakak</option>
                          <option>Famili Lain</option>
                          <option>Pembantu</option>
                          <option>Lainnya</option>
                        </select>
                        <ChevronDown className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none group-focus-within:text-indigo-600 transition-colors" size={18} />
                      </div>
                    </div>

                    {/* SECTION D: Alamat & Domisili */}
                    <div className="md:col-span-2 mt-4">
                      <span className="text-[10px] font-semibold text-indigo-600 uppercase tracking-widest block mb-4">D. Alamat & Status Tempat Tinggal</span>
                    </div>

                    <div className="md:col-span-2 group">
                      <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2 ml-1">Alamat Sesuai KTP</label>
                      <textarea 
                        className="w-full p-4.5 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-colors resize-none h-20 leading-relaxed" 
                        value={addressKtp} 
                        onChange={e=>setAddressKtp(e.target.value)} 
                        required 
                        placeholder="Tuliskan alamat lengkap Anda sesuai dokumen KTP"
                      />
                    </div>

                    <div className="md:col-span-2 group">
                      <div className="flex items-center justify-between mb-3 ml-1">
                        <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest">Alamat Domisili Saat Ini</label>
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input 
                            type="checkbox" 
                            className="w-4.5 h-4.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                            checked={isSameAddress}
                            onChange={(e) => setIsSameAddress(e.target.checked)}
                          />
                          <span className="text-[10px] font-semibold text-indigo-600 uppercase tracking-widest">Sama dengan KTP</span>
                        </label>
                      </div>
                      {!isSameAddress && (
                        <textarea 
                          className="w-full p-4.5 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-colors resize-none h-20 leading-relaxed" 
                          value={currentAddress} 
                          onChange={e=>setCurrentAddress(e.target.value)} 
                          required={!isSameAddress}
                          placeholder="Tuliskan alamat tempat tinggal saat ini di wilayah RT 02..."
                        />
                      )}
                      {isSameAddress && (
                        <div className="w-full p-4.5 bg-slate-100/55 border border-slate-200 rounded-2xl text-xs font-bold text-slate-400 italic flex items-center gap-2">
                          <CheckCircle2 size={16} className="text-emerald-500 shrink-0" /> Alamat tinggal sekarang sesuai dengan alamat KTP Anda.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Step Buttons */}
                  <div className="flex justify-end pt-8 border-t border-slate-100">
                    <button 
                      type="button"
                      onClick={handleNextToStep2}
                      className="px-8 py-4.5 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white rounded-2xl text-xs font-semibold uppercase tracking-widest shadow-xl shadow-2xs hover:shadow-indigo-200 transition-colors flex items-center gap-2.5 duration-200"
                    >
                      Lanjut ke Keperluan <ArrowRight size={16} strokeWidth={2.5} />
                    </button>
                  </div>
                </motion.div>
              )}

              {/* STEP 2: KONTAK & KEPERLUAN */}
              {letterStep === 2 && (
                <motion.div 
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="space-y-12"
                >
                  <div className="flex items-center gap-4 border-b border-slate-100 pb-4">
                    <div className="w-10 h-10 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center font-semibold shadow-sm">02</div>
                    <div>
                      <h3 className="text-lg font-semibold text-slate-800 tracking-tight">Detail Kontak & Keperluan Surat</h3>
                      <p className="text-xs text-slate-400 font-bold">Pilih jenis surat dan isikan alasan keperluan administratif Anda secara jelas.</p>
                    </div>
                  </div>

                  <div className="space-y-8">
                    {/* Phone & Email Fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
                      <div className="group">
                        <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2 ml-1">No. HP / WhatsApp (Aktif)</label>
                        <div className="relative">
                          <input 
                            className="w-full p-4.5 pr-12 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-colors placeholder:text-slate-300" 
                            value={phone} 
                            onChange={e=>setPhone(e.target.value)} 
                            required 
                            placeholder="Contoh: 081234567890"
                          />
                          <Phone className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors pointer-events-none" size={18} />
                        </div>
                      </div>
                      <div className="group">
                        <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2 ml-1">Alamat Email (Opsional)</label>
                        <input 
                          type="email" 
                          className="w-full p-4.5 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 outline-none transition-colors placeholder:text-slate-300" 
                          value={email} 
                          onChange={e=>setEmail(e.target.value)} 
                          placeholder="alamat.email@contoh.com"
                        />
                      </div>
                    </div>

                    {/* Integrated Letter Type Selector & Estimated Timing Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 bg-slate-50/50 p-6 rounded-[2rem] border border-slate-100">
                      <div className="md:col-span-2">
                        <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2 ml-1">Jenis Surat Pengantar</label>
                        <div className="relative">
                          <select 
                            className="w-full p-4.5 pr-12 bg-white border border-slate-200 rounded-2xl text-sm font-bold focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-colors appearance-none cursor-pointer shadow-sm" 
                            value={requestType} 
                            onChange={e=>setRequestType(e.target.value)}
                          >
                            {Object.keys(dynamicTemplates).map(type => (
                              <option key={type} value={type}>{type}</option>
                            ))}
                            <option value="Lainnya">Lainnya</option>
                          </select>
                          <ChevronDown className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={18} />
                        </div>
                      </div>
                      <div className="bg-white border border-slate-100 rounded-[1.8rem] p-4 flex flex-col justify-center shadow-sm">
                        <div className="flex items-center gap-1.5 mb-1 text-indigo-600">
                          <Clock size={14} strokeWidth={2.5} />
                          <span className="text-[9px] font-semibold uppercase tracking-wider">Durasi Pengurusan</span>
                        </div>
                        <span className="text-base font-semibold text-indigo-600 transition-colors">
                          {estimatedTimes[requestType] || '1x24 Jam'}
                        </span>
                        <span className="text-[8px] text-slate-400 font-bold uppercase tracking-tighter mt-0.5">Sejak RT menyetujui</span>
                      </div>
                    </div>

                    {/* If Custom chosen */}
                    {requestType === 'Lainnya' && (
                      <div className="group">
                        <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2 ml-1">Sebutkan Jenis Surat Lainnya <span className="text-red-500">*</span></label>
                        <input 
                          className="w-full p-4.5 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 outline-none transition-colors placeholder:text-slate-300" 
                          value={customRequestType} 
                          onChange={e => setCustomRequestType(e.target.value)} 
                          placeholder="Tuliskan jenis surat pengantar (Contoh: Surat Keterangan Usaha)" 
                          required 
                        />
                      </div>
                    )}

                    {/* Letter Physical Requirements & Smart Interactive Checklist */}
                    {letterRequirements[requestType] && (
                      <motion.div 
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="p-6 bg-gradient-to-br from-indigo-50/70 via-slate-50 to-emerald-50/40 border-2 border-indigo-100 rounded-[2rem] space-y-4 shadow-xs"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-indigo-100/80 pb-3">
                          <div className="flex items-center gap-2.5">
                            <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-xs">
                              <CheckCircle2 size={16} />
                            </div>
                            <div>
                              <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wider">
                                Checklist Mandiri Persyaratan Berkas
                              </h4>
                              <p className="text-[10px] text-slate-500 font-medium">
                                Centang berkas yang sudah Anda siapkan sebelum permohonan diproses
                              </p>
                            </div>
                          </div>
                          {/* Readiness badge */}
                          {(() => {
                            const reqs = letterRequirements[requestType];
                            const readyCount = reqs.filter(r => checkedRequirements[`${requestType}-${r}`]).length;
                            const isAllReady = readyCount === reqs.length;
                            return (
                              <span className={`px-3 py-1 rounded-xl text-[10px] font-semibold uppercase tracking-wider self-start sm:self-auto flex items-center gap-1.5 shadow-xs transition-colors ${
                                isAllReady 
                                  ? 'bg-emerald-500 text-white shadow-2xs' 
                                  : 'bg-amber-100 text-amber-900 border border-amber-300'
                              }`}>
                                <span>{readyCount}/{reqs.length} Berkas Siap</span>
                                {isAllReady && <span>✓</span>}
                              </span>
                            );
                          })()}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                          {letterRequirements[requestType].map((req, i) => {
                            const key = `${requestType}-${req}`;
                            const isChecked = !!checkedRequirements[key];
                            return (
                              <label 
                                key={i} 
                                className={`flex items-start gap-3 p-3 rounded-xl border transition-colors cursor-pointer select-none ${
                                  isChecked 
                                    ? 'bg-emerald-50/90 border-emerald-300 text-slate-900 shadow-xs ring-1 ring-emerald-400/20' 
                                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                                }`}
                              >
                                <input 
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) => {
                                    setCheckedRequirements(prev => ({
                                      ...prev,
                                      [key]: e.target.checked
                                    }));
                                  }}
                                  className="mt-0.5 h-4 w-4 rounded-md border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0 accent-indigo-600"
                                />
                                <div className="space-y-0.5">
                                  <span className={`text-xs font-bold block ${isChecked ? 'text-emerald-950 font-semibold' : 'text-slate-800'}`}>
                                    {req}
                                  </span>
                                  <span className="text-[9px] text-slate-400 font-medium block">
                                    {isChecked ? 'Sudah disiapkan' : 'Klik kotak untuk menandai siap'}
                                  </span>
                                </div>
                              </label>
                            );
                          })}
                        </div>

                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pt-2 border-t border-indigo-100/60 text-[10px] text-slate-500 font-medium">
                          <span className="flex items-center gap-1.5 text-indigo-700 font-bold">
                            <Clock size={12} className="text-indigo-600" />
                            <span>Estimasi Verifikasi RT: <strong className="text-slate-900 font-semibold">{estimatedTimes[requestType] || '1x24 Jam'}</strong></span>
                          </span>
                          <span className="italic text-slate-400 text-[9px]">
                            * Serahkan berkas fisik asli saat verifikasi/pengambilan dokumen cetak di kediaman RT
                          </span>
                        </div>
                      </motion.div>
                    )}

                    {/* Purpose Text area & Suggester Button */}
                    <div className="group">
                      <div className="flex justify-between items-center mb-2.5 ml-1">
                        <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest">Tujuan / Keperluan Surat</label>
                        {dynamicTemplates[requestType] && (
                          <button 
                            type="button"
                            onClick={handleUseTemplate}
                            className="bg-indigo-50 hover:bg-indigo-100 text-[10px] font-semibold text-indigo-600 uppercase tracking-widest px-4 py-2 rounded-2xl transition-colors flex items-center gap-1.5 shadow-sm active:scale-95 duration-150"
                          >
                            <Sparkles size={11} className="" /> Gunakan Draf Otomatis
                          </button>
                        )}
                      </div>
                      <textarea 
                        className="w-full p-4.5 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold focus:bg-white focus:border-indigo-500 outline-none transition-colors min-h-[120px] resize-none leading-relaxed" 
                        value={purposeDetail} 
                        onChange={e=>setPurposeDetail(e.target.value)} 
                        required 
                        placeholder="Jelaskan secara rinci detail keperluan surat ini (Paling sedikit 5 kata)..."
                      />
                    </div>
                  </div>

                  {/* Step Buttons */}
                  <div className="flex items-center justify-between pt-8 border-t border-slate-100">
                    <button 
                      type="button"
                      onClick={() => setLetterStep(1)}
                      className="px-6 py-4 text-slate-400 hover:text-slate-600 font-semibold uppercase tracking-widest transition-colors text-xs"
                    >
                      Sebelumnya
                    </button>
                    <button 
                      type="button"
                      onClick={handleNextToStep3}
                      className="px-8 py-4.5 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white rounded-2xl text-xs font-semibold uppercase tracking-widest shadow-xl shadow-2xs hover:shadow-indigo-200 transition-colors flex items-center gap-2.5 duration-200"
                    >
                      Lanjut ke Verifikasi <ArrowRight size={16} strokeWidth={2.5} />
                    </button>
                  </div>
                </motion.div>
              )}

              {/* STEP 3: VERIFIKASI WARGA */}
              {letterStep === 3 && (
                <motion.div 
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="space-y-12"
                >
                  <div className="flex items-center gap-4 border-b border-slate-100 pb-4">
                    <div className="w-10 h-10 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center font-semibold shadow-sm">03</div>
                    <div>
                      <h3 className="text-lg font-semibold text-slate-800 tracking-tight">Verifikasi & Pengiriman</h3>
                      <p className="text-xs text-slate-400 font-bold">Lakukan verifikasi keamanan menggunakan PIN Akses Rumah yang sah dari RT.</p>
                    </div>
                  </div>

                  {/* High Contrast Secure Verification Card */}
                  <div className="bg-gradient-to-b from-indigo-50/50 to-indigo-100/10 border border-indigo-100 p-8 md:p-10 rounded-[2.5rem] space-y-8">
                    <div className="flex items-center gap-4.5">
                      <div className="p-4 bg-indigo-600 text-white rounded-2xl shadow-lg shadow-indigo-150">
                        <ShieldCheck size={28} />
                      </div>
                      <div>
                        <h4 className="text-lg font-semibold text-indigo-900 tracking-tight">Autentikasi Hak Akses</h4>
                        <span className="text-[9px] font-semibold text-indigo-600 uppercase tracking-widest bg-indigo-100/80 px-2.5 py-1 rounded-full inline-block mt-1">Keamanan Enkripsi</span>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      <div className="group">
                        <label className="block text-[10px] font-semibold text-indigo-900/60 uppercase tracking-widest mb-3 text-center">Blok & No. Rumah</label>
                        <input 
                          className="w-full p-5 bg-white border border-indigo-100 rounded-2xl text-lg font-semibold focus:border-indigo-500 outline-none transition-colors text-center uppercase shadow-sm placeholder:text-slate-300" 
                          placeholder="A-12 atau B3-01" 
                          value={houseId} 
                          onChange={e=>setHouseId(e.target.value)} 
                          required
                        />
                      </div>
                      <div className="group">
                        <label className="block text-[10px] font-semibold text-indigo-900/60 uppercase tracking-widest mb-3 text-center">PIN Akses Rumah</label>
                        <div className="relative">
                          <input 
                            type={showPin ? "text" : "password"} 
                            placeholder="6 Digit PIN" 
                            className="w-full p-5 bg-white border border-indigo-100 rounded-2xl text-lg font-semibold focus:border-indigo-500 outline-none transition-colors text-center shadow-sm tracking-[0.4em] placeholder:text-slate-300" 
                            value={accessCode} 
                            onChange={e=>setAccessCode(e.target.value)} 
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowPin(!showPin)}
                            className="absolute right-5 top-1/2 -translate-y-1/2 text-indigo-400 hover:text-indigo-600 transition-colors"
                          >
                            {showPin ? <EyeOff size={20} /> : <Eye size={20} />}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="p-5 bg-white border border-indigo-100/50 rounded-2xl flex items-start gap-4">
                      <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl shrink-0">
                        <Info size={16} />
                      </div>
                      <div>
                        <p className="text-xs text-indigo-800/85 font-medium leading-relaxed">
                          PIN Akses adalah kode otentikasi unik 6 digit yang terdaftar di database pengurus RT untuk nomor rumah Anda. Jika belum terdaftar atau lupa, silakan hubungi Ketua RT untuk mendapatkan PIN Anda.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Submission Row with Assurances Checklist */}
                  <div className="flex flex-col lg:flex-row items-center justify-between gap-6 pt-8 border-t border-slate-100">
                    <button 
                      type="button"
                      onClick={() => setLetterStep(2)}
                      className="px-6 py-4 text-slate-400 hover:text-slate-600 font-semibold uppercase tracking-widest transition-colors text-xs self-start lg:self-auto"
                    >
                      Sebelumnya
                    </button>
                    
                    <div className="flex flex-col sm:flex-row items-center gap-6 w-full lg:w-auto">
                      <div className="hidden sm:flex flex-col text-right">
                        <p className="text-[10px] font-semibold text-emerald-600 uppercase tracking-widest">Sistem Validasi Aktif</p>
                        <p className="text-[9px] text-slate-400 font-bold mt-0.5">Seksi Kependudukan & Administrasi RT 02</p>
                      </div>
                      
                      <Button 
                        type="submit" 
                        size="lg" 
                        disabled={isSubmittingLetter}
                        onClick={handleSubmitSurat}
                        className="w-full sm:w-auto px-12 py-5 rounded-2xl text-xs font-semibold uppercase tracking-widest shadow-2xl shadow-2xs hover:shadow-2xs hover:-translate-y-1 transition-colors duration-300 flex items-center justify-center disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0"
                      >
                        {isSubmittingLetter ? (
                          <>
                            <RefreshCw size={15} className="mr-2 animate-spin" /> Sedang Mengirim...
                          </>
                        ) : (
                          <>
                            <Send size={15} strokeWidth={2.5} className="mr-2" /> Kirim Pengajuan Surat
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </motion.div>
              )}
            </form>
          </motion.div>
  );
};
