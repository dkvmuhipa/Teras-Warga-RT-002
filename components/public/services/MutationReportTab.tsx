import React, { useState, useEffect } from 'react';
import {
  Send, User, MapPin, Calendar, Home, Lock, CheckCircle2, Eye, EyeOff,
  Users, UserPlus, ShieldAlert, Info, ArrowRight, Phone, ShieldCheck,
  Heart, Trash2, Check, Building, Flag, Briefcase, AlertTriangle, RefreshCw, Share2
} from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { PdfConfig } from '../../../types';
import {
  addPopulationLogToDb, validateResidentAccess, formatHouseId, checkWasteRetribution,
  handleFirestoreError, OperationType
} from '../../../services/databaseService';
import { Button } from '../../ui/Button';

interface MutationReportTabProps {
  pdfConfig: PdfConfig;
  initialHouseId: string;
  accessCode: string;
  setAccessCode: (v: string) => void;
  onSaveHistory: (item: any) => void;
}

export const MutationReportTab: React.FC<MutationReportTabProps> = ({
  pdfConfig,
  initialHouseId,
  accessCode,
  setAccessCode,
  onSaveHistory,
}) => {
  const saveToHistory = onSaveHistory;
  const [showPin, setShowPin] = useState(false);
  // Mutasi States
  const [mutationType, setMutationType] = useState<'Newcomer' | 'MovedOut' | 'Birth' | 'Death'>('Newcomer');
  const [mutationName, setMutationName] = useState('');
  const [mutationPhone, setMutationPhone] = useState('');
  const [mutationDate, setMutationDate] = useState(new Date().toISOString().split('T')[0]);
  const [mutationDesc, setMutationDesc] = useState('');
  const [mutationHouseId, setMutationHouseId] = useState(initialHouseId);
  const [mutationStep, setMutationStep] = useState(1);

  // Mutation Details States
  const [prevAddress, setPrevAddress] = useState('');
  const [moveReason, setMoveReason] = useState('');
  const [familyCount, setFamilyCount] = useState(1);
  const [newAddress, setNewAddress] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [mutationGender, setMutationGender] = useState<'Laki-laki' | 'Perempuan'>('Laki-laki');
  const [deathCause, setDeathCause] = useState('');
  const [deathPlace, setDeathPlace] = useState('');
  const [familyMembers, setFamilyMembers] = useState<{name: string, relationship: string, nik?: string}[]>([]);
  const [mutationResidenceType, setMutationResidenceType] = useState<'Tetap' | 'Sewa' | 'Rumah Keluarga'>('Tetap');
  const [mutationReligion, setMutationReligion] = useState('Islam');
  const [mutationVulnerability, setMutationVulnerability] = useState<string[]>([]);
  useEffect(() => {
    if (initialHouseId) setMutationHouseId(initialHouseId);
  }, [initialHouseId]);

  const handleSubmitMutasi = async (e?: React.FormEvent | React.MouseEvent) => {
    if (e) e.preventDefault();
    try {
    // As per guidance, Mutasi is for active houses which must have a PIN.
    const isValid = await validateResidentAccess(mutationHouseId, accessCode);
    if (!isValid) {
      toast.error("Verifikasi Gagal!", {
        description: "Kode Akses Rumah tidak valid."
      });
      return;
    }

    const formattedMutationHouseId = formatHouseId(mutationHouseId);
    
    // Check Waste Retribution (Informative reminder without blocking citizen mutation reports)
    const retribution = await checkWasteRetribution(formattedMutationHouseId);
    if (!retribution.paid) {
      toast.info("INFORMASI IURAN LINGKUNGAN", {
        description: `Tagihan Iuran Sampah & Air untuk bulan ${retribution.month || 'berjalan'} belum tercatat. Laporan mutasi Anda tetap diproses. Mohon luangkan waktu untuk menyelesaikan iuran lingkungan.`,
        duration: 8000
      });
    }

    const mutationData = {
      id: Date.now().toString(),
      type: mutationType,
      name: mutationName,
      phone: mutationPhone,
      date: mutationDate,
      description: mutationDesc,
      houseId: formattedMutationHouseId,
      status: 'Pending',
      details: {
        previousAddress: mutationType === 'Newcomer' ? prevAddress : undefined,
        reasonForMoving: (mutationType === 'Newcomer' || mutationType === 'MovedOut') ? moveReason : undefined,
        familyCount: mutationType === 'Newcomer' ? familyCount : undefined,
        familyMembers: mutationType === 'Newcomer' && familyCount > 1 ? familyMembers : undefined,
        residenceType: mutationType === 'Newcomer' ? mutationResidenceType : undefined,
        religion: mutationType === 'Newcomer' ? mutationReligion : undefined,
        vulnerability: mutationType === 'Newcomer' ? mutationVulnerability : undefined,
        newAddress: mutationType === 'MovedOut' ? newAddress : undefined,
        fatherName: mutationType === 'Birth' ? fatherName : undefined,
        motherName: mutationType === 'Birth' ? motherName : undefined,
        gender: mutationType === 'Birth' ? mutationGender : undefined,
        causeOfDeath: mutationType === 'Death' ? deathCause : undefined,
        placeOfDeath: mutationType === 'Death' ? deathPlace : undefined,
      }
    };

    await addPopulationLogToDb(mutationData);

    // In a real app, we would add this to a database
    saveToHistory({
      ...mutationData, 
      category: 'Mutasi', 
      title: `${mutationType === 'Newcomer' ? 'Warga Baru' : mutationType === 'MovedOut' ? 'Warga Pindah' : mutationType === 'Birth' ? 'Kelahiran' : 'Kematian'}: ${mutationName}`
    });
    
    toast.success("Laporan Mutasi Berhasil!", {
      description: `ID: #${mutationData.id.slice(-8)} | Jenis: ${mutationType}`,
      action: {
        label: "WhatsApp RT",
        onClick: () => window.open(`https://wa.me/${(pdfConfig.rtPhone || '6285961194621').toString().replace(/^0/, '62').replace(/\D/g, '')}?text=Halo%20Pak%20RT,%20saya%20telah%20mengajukan%20Laporan%20Mutasi%20${mutationType}%20dengan%20ID%20${mutationData.id.slice(-8)}.%20Mohon%20bantuannya%20untuk%20verifikasi.`, '_blank')
      },
      duration: 10000
    });

    // Reset form
    setMutationStep(1);
    setMutationName('');
    setMutationPhone('');
    setMutationDesc('');
    setAccessCode('');
    setPrevAddress('');
    setMoveReason('');
    setFamilyCount(1);
    setNewAddress('');
    setFatherName('');
    setMotherName('');
    setDeathCause('');
    setDeathPlace('');
    setFamilyMembers([]);
    setMutationVulnerability([]);
    setMutationResidenceType('Tetap');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, "mutation");
      toast.error("Gagal mengirim laporan mutasi.");
    }
  };

  return (
          <motion.div 
            key="mutasi"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="bg-white p-6 md:p-12 rounded-[3.5rem] border border-slate-150 shadow-2xl shadow-2xs"
          >
            {/* Header section with step badges and indicators */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8 pb-8 border-b border-slate-100">
              <div className="flex items-center gap-4.5">
                <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center shadow-sm border border-emerald-100 shrink-0">
                  <UserPlus size={30} strokeWidth={2.5} />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 bg-emerald-50 text-emerald-600 rounded-md text-[9px] font-semibold uppercase tracking-widest border border-emerald-100/50">Kependudukan</span>
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                  </div>
                  <h2 className="text-2xl font-semibold text-slate-900 tracking-tight mt-0.5">Laporan Mutasi Warga</h2>
                  <p className="text-xs text-slate-500 font-semibold">Prosedur pelaporan penambahan atau pengurangan anggota keluarga RT 02.</p>
                </div>
              </div>

              {/* Progress Stepper Pills */}
              <div className="flex items-center gap-2.5 bg-slate-50 p-2 rounded-xl border border-slate-200/50 self-start md:self-center">
                {[
                  { step: 1, title: 'Kategori' },
                  { step: 2, title: 'Identitas' },
                  { step: 3, title: 'Detail' }
                ].map(s => {
                  const isActive = mutationStep === s.step;
                  const isCompleted = mutationStep > s.step;
                  return (
                    <div 
                      key={s.step} 
                      className={`
                        px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors duration-300
                        ${isActive 
                          ? 'bg-emerald-600 text-white shadow-xs' 
                          : isCompleted 
                            ? 'bg-emerald-100 text-emerald-800' 
                            : 'text-slate-400 hover:text-slate-600'}
                      `}
                    >
                      <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-semibold ${isActive ? 'bg-white text-emerald-600' : 'bg-slate-200 text-slate-500'}`}>{s.step}</span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider">{s.title}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Explanation of Registration vs Mutation */}
            <div className="mb-6 p-4 bg-indigo-50/40 border border-indigo-100/60 rounded-2xl flex items-start gap-4">
              <div className="p-2 bg-white text-indigo-600 rounded-xl shadow-xs shrink-0 border border-indigo-50">
                <Info size={18} />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-indigo-900 uppercase tracking-widest">Panduan Kependudukan RT 02</p>
                <p className="text-[11px] font-semibold text-slate-500 mt-0.5 leading-relaxed">
                  Gunakan menu <b>Mutasi</b> ini jika hunian Anda sudah aktif dan terdaftar di sistem. Jika Anda penghuni baru pertama kali yang ingin meregistrasikan alamat unit baru, harap gunakan menu <b>Registrasi Penghuni</b> di beranda utama.
                </p>
              </div>
            </div>

            {/* Palu City Regulation Notice */}
            <div className="mb-8 p-4 bg-amber-50/50 border border-amber-100 rounded-2xl flex items-start gap-4">
              <div className="p-2 bg-white text-amber-600 rounded-xl shadow-xs shrink-0 border border-amber-50">
                <ShieldAlert size={18} />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-amber-900 uppercase tracking-widest">Ketentuan Retribusi Kota Palu</p>
                <p className="text-[11px] font-semibold text-slate-500 mt-0.5 leading-relaxed">
                  Sesuai Perda Kota Palu, pemenuhan iuran <b>Retribusi Sampah & Kebersihan</b> wajib dilunasi untuk setiap pengurusan kelengkapan mutasi administrasi. Sistem akan melakukan autocheck tagihan rumah Anda.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmitMutasi} className="space-y-8">
              {mutationStep === 1 && (
                <motion.div 
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="space-y-6"
                >
                  {/* Banner Pendaftaran Warga Baru Resmi */}
                  <div className="p-4 bg-gradient-to-r from-indigo-50 to-sky-50 border border-indigo-200/80 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-indigo-600 text-white rounded-xl shadow-xs shrink-0">
                        <Home size={18} />
                      </div>
                      <div>
                        <h4 className="text-xs font-semibold text-indigo-950 uppercase tracking-wider">Warga Baru Menempati Rumah / Kavling?</h4>
                        <p className="text-[11px] text-indigo-700/80 font-medium">Jika Anda baru pindah dan ingin mendaftarkan unit rumah pada denah RT 02, silakan gunakan Formulir Registrasi Resmi.</p>
                      </div>
                    </div>
                    <a 
                      href="/register" 
                      className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors shrink-0 flex items-center gap-1.5 shadow-xs"
                    >
                      <span>Daftar Rumah Baru</span>
                      <ArrowRight size={13} />
                    </a>
                  </div>

                  <div className="flex items-center gap-3 pb-2 border-b border-slate-100">
                    <div className="w-7 h-7 bg-slate-900 text-white rounded-lg flex items-center justify-center text-xs font-semibold">1</div>
                    <div>
                      <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-widest">Pilih Kategori Mutasi</h3>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Pilih tipe kejadian administrasi yang terjadi di rumah Anda</p>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {[
                      { id: 'Newcomer', label: 'Tambah Anggota Keluarga', icon: UserPlus, desc: 'Pernikahan, tumpangan keluarga, atau pindah masuk ke hunian siber RT 02 yang sudah aktif', color: 'text-emerald-600', activeBg: 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/10' },
                      { id: 'MovedOut', label: 'Warga Pindah Keluar', icon: Share2, desc: 'Laporan perpindahan keluar atau domisili baru di luar wilayah administratif RT 02', color: 'text-blue-500', activeBg: 'bg-blue-50 border-blue-500 ring-2 ring-blue-500/10' },
                      { id: 'Birth', label: 'Kelahiran Baru', icon: Heart, desc: 'Pemberitahuan resmi kelahiran buah hati atau kelahiran baru di dalam wilayah keluarga RT 02', color: 'text-rose-500', activeBg: 'bg-rose-50 border-rose-500 ring-2 ring-rose-500/10' },
                      { id: 'Death', label: 'Kematian / Kedukaan', icon: Flag, desc: 'Berita duka pelaporan wafatnya anggota keluarga resmi demi ketertiban data kependudukan', color: 'text-slate-600', activeBg: 'bg-slate-100 border-slate-500 ring-2 ring-slate-500/10' }
                    ].map(type => {
                      const Icon = type.icon;
                      const isSelected = mutationType === type.id;
                      return (
                        <button
                          key={type.id}
                          type="button"
                          onClick={() => {
                            setMutationType(type.id as any);
                            setMutationStep(2);
                          }}
                          className={`
                            p-6 rounded-2xl flex items-start gap-4.5 border transition-colors duration-300 text-left cursor-pointer w-full group
                            ${isSelected 
                              ? `${type.activeBg} text-slate-900 shadow-md` 
                              : 'bg-slate-50/50 text-slate-600 border-slate-200/80 hover:bg-slate-50 hover:border-slate-300'}
                          `}
                        >
                          <div className={`p-3.5 rounded-xl transition-colors shadow-xs shrink-0 ${isSelected ? 'bg-white ' + type.color : 'bg-white border border-slate-200/80 text-slate-400 group-hover:text-emerald-600'}`}>
                            <Icon size={22} />
                          </div>
                          <div>
                            <span className="text-[11px] font-semibold uppercase tracking-widest block">{type.label}</span>
                            <p className={`text-[10px] font-medium leading-relaxed mt-1 ${isSelected ? 'text-slate-500' : 'text-slate-400'}`}>{type.desc}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {mutationStep === 2 && (
                <motion.div 
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="space-y-6"
                >
                  <div className="flex items-center gap-3 pb-2 border-b border-slate-100">
                    <div className="w-7 h-7 bg-slate-900 text-white rounded-lg flex items-center justify-center text-xs font-semibold">2</div>
                    <div>
                      <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-widest">Informasi Dasar Kependudukan</h3>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Identifikasi identitas warga siber kependudukan RT 02</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5.5">
                    <div className="space-y-2">
                      <label className="block text-[10.5px] font-semibold text-slate-450 uppercase tracking-widest ml-1">Nama Warga Terkait <span className="text-rose-500">*</span></label>
                      <div className="relative">
                        <User className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                        <input 
                          className="w-full pl-11 pr-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-bold focus:bg-white focus:border-emerald-500 hover:border-slate-300 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-colors shadow-xs" 
                          value={mutationName} 
                          onChange={e=>setMutationName(e.target.value)} 
                          required 
                          placeholder="Ketik nama lengkap warga bersangkutan"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-[10.5px] font-semibold text-slate-450 uppercase tracking-widest ml-1">No. HP / WhatsApp <span className="text-rose-500">*</span></label>
                      <div className="relative">
                        <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                        <input 
                          className="w-full pl-11 pr-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-bold focus:bg-white focus:border-emerald-500 hover:border-slate-300 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-colors shadow-xs" 
                          value={mutationPhone} 
                          onChange={e=>setMutationPhone(e.target.value)} 
                          required 
                          placeholder="WhatsApp aktif pelaku/pelapor (Contoh: 08123...)"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-[10.5px] font-semibold text-slate-450 uppercase tracking-widest ml-1">Tanggal Kejadian <span className="text-rose-500">*</span></label>
                      <div className="relative">
                        <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                        <input 
                          type="date"
                          className="w-full pl-11 pr-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-bold focus:bg-white focus:border-emerald-500 hover:border-slate-300 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-colors shadow-xs" 
                          value={mutationDate} 
                          onChange={e=>setMutationDate(e.target.value)} 
                          required 
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-[10.5px] font-semibold text-slate-450 uppercase tracking-widest ml-1">Blok & No. Rumah Keluarga <span className="text-rose-500">*</span></label>
                      <div className="relative">
                        <Building className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                        <input 
                          className="w-full pl-11 pr-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-bold focus:bg-white focus:border-emerald-500 hover:border-slate-300 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-colors uppercase shadow-xs" 
                          value={mutationHouseId} 
                          onChange={e=>setMutationHouseId(e.target.value.toUpperCase())} 
                          required 
                          placeholder="Contoh: C7-02"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-4 pt-4">
                    <button 
                      type="button"
                      onClick={() => setMutationStep(1)}
                      className="flex-1 py-4.5 bg-slate-100 text-slate-600 rounded-2xl font-semibold text-xs uppercase tracking-widest hover:bg-slate-200 transition-colors cursor-pointer border border-slate-200/50"
                    >
                      Batal / Kembali
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        if (!mutationName || !mutationPhone || !mutationDate || !mutationHouseId) {
                          toast.error("Wajib melengkapi semua kolom dengan tanda bintang (*)");
                          return;
                        }
                        setMutationStep(3);
                      }}
                      className="flex-[2] py-4.5 bg-slate-900 text-white rounded-2xl font-semibold text-xs uppercase tracking-widest hover:bg-slate-800 transition-colors shadow-md cursor-pointer"
                    >
                      Lanjut ke Detail Mutasi
                    </button>
                  </div>
                </motion.div>
              )}

              {mutationStep === 3 && (
                <motion.div 
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="space-y-8"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-slate-900 text-white rounded-2xl flex items-center justify-center text-lg font-semibold shadow-lg shadow-slate-200">03</div>
                    <div>
                      <h3 className="text-lg font-semibold text-slate-900 uppercase tracking-widest">Detail Khusus</h3>
                      <p className="text-xs text-slate-400 font-bold">Lengkapi informasi spesifik mutasi</p>
                    </div>
                  </div>

                  <div className="space-y-6">
                    {/* Dynamic Fields based on Mutation Type */}
                    {mutationType === 'Newcomer' && (
                      <div className="space-y-6 animate-in fade-in slide-in-from-top-2 duration-300">
                        <div className="space-y-2">
                          <label className="block text-[10.5px] font-semibold text-slate-450 uppercase tracking-widest ml-1">Alamat Asal Domisili Sebelumnya <span className="text-rose-500">*</span></label>
                          <div className="relative">
                            <MapPin className="absolute left-4 top-4 text-slate-400" size={15} />
                            <textarea 
                              className="w-full pl-11 pr-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-[11px] font-bold focus:bg-white focus:border-emerald-500 hover:border-slate-300 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-colors shadow-xs min-h-[85px] resize-none" 
                              value={prevAddress} 
                              onChange={e=>setPrevAddress(e.target.value)} 
                              required 
                              placeholder="Ketik alamat asal lengkap sebelumnya (Kabupaten, Provinsi, RT/RW, dsb)"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5.5">
                          <div className="space-y-2">
                            <label className="block text-[10.5px] font-semibold text-slate-450 uppercase tracking-widest ml-1">Alasan Kepindahan <span className="text-rose-500">*</span></label>
                            <input 
                              className="w-full px-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-[11px] font-bold focus:bg-white focus:border-emerald-500 hover:border-slate-300 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-colors shadow-xs" 
                              value={moveReason} 
                              onChange={e=>setMoveReason(e.target.value)} 
                              required 
                              placeholder="Cek kerjaan, ikut orang tua, dinas dll"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest ml-1">Jumlah Anggota Keluarga Baru <span className="text-rose-500">*</span></label>
                            <input 
                              type="number"
                              className="w-full px-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-[11px] font-bold focus:bg-white focus:border-emerald-500 hover:border-slate-300 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-colors shadow-xs" 
                              value={familyCount} 
                              onChange={e=>{
                                const count = parseInt(e.target.value) || 1;
                                setFamilyCount(count);
                                if (count > 1) {
                                  const newMembers = Array(count - 1).fill(null).map((_, i) => familyMembers[i] || { name: '', relationship: '', nik: '' });
                                  setFamilyMembers(newMembers);
                                } else {
                                  setFamilyMembers([]);
                                }
                              }} 
                              required 
                              min="1"
                            />
                          </div>
                        </div>

                        {familyCount > 1 && (
                          <div className="space-y-4 p-5 md:p-8 bg-slate-50 rounded-[2.5rem] border border-slate-200/85">
                            <div className="flex items-center gap-2 mb-2">
                              <Users size={16} className="text-emerald-605" />
                              <h4 className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest">Identitas Pengikut Anggota Keluarga Lainnya</h4>
                            </div>
                            <div className="grid grid-cols-1 gap-4">
                              {familyMembers.map((member, idx) => (
                                <div key={idx} className="space-y-4 p-5 bg-white rounded-2xl border border-slate-100 shadow-sm animate-in fade-in slide-in-from-bottom-2 duration-300">
                                  <p className="text-[10px] font-semibold text-emerald-650 uppercase tracking-widest">Anggota Keluarga #{idx + 2}</p>
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <input 
                                      placeholder="Nama Lengkap Sesuai KTP"
                                      className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500 transition-colors"
                                      value={member.name}
                                      onChange={e => {
                                        const updated = [...familyMembers];
                                        updated[idx].name = e.target.value;
                                        setFamilyMembers(updated);
                                      }}
                                      required
                                    />
                                    <input 
                                      placeholder="Kekerabatan (Istri/Anak/Orang tua)"
                                      className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500 transition-colors"
                                      value={member.relationship}
                                      onChange={e => {
                                        const updated = [...familyMembers];
                                        updated[idx].relationship = e.target.value;
                                        setFamilyMembers(updated);
                                      }}
                                      required
                                    />
                                    <input 
                                      placeholder="Nomor NIK KTP (16 Digit)"
                                      maxLength={16}
                                      className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500 transition-colors md:col-span-2"
                                      value={member.nik}
                                      onChange={e => {
                                        const updated = [...familyMembers];
                                        updated[idx].nik = e.target.value.replace(/\D/g, '');
                                        setFamilyMembers(updated);
                                      }}
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5.5">
                          <div className="space-y-2">
                            <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest ml-1">Status Kepemilikan Hunian <span className="text-rose-500">*</span></label>
                            <div className="flex gap-2.5">
                              {['Tetap', 'Sewa', 'Rumah Keluarga'].map((type) => (
                                <button
                                  key={type}
                                  type="button"
                                  onClick={() => setMutationResidenceType(type as any)}
                                  className={`
                                    flex-1 py-4 rounded-xl text-[10px] font-semibold uppercase tracking-widest border transition-colors cursor-pointer
                                    ${mutationResidenceType === type 
                                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-md ring-2 ring-emerald-500/10' 
                                      : 'bg-slate-50 hover:bg-slate-100 text-slate-500 border-slate-200/85'}
                                  `}
                                >
                                  {type}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-2">
                            <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest ml-1">Keyakinan / Agama <span className="text-rose-500">*</span></label>
                            <div className="relative">
                              <select 
                                className="w-full px-4 py-4 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:border-emerald-500 outline-none transition-colors appearance-none cursor-pointer"
                                value={mutationReligion}
                                onChange={e => setMutationReligion(e.target.value)}
                              >
                                <option value="Islam">Islam</option>
                                <option value="Kristen">Kristen</option>
                                <option value="Katolik">Katolik</option>
                                <option value="Hindu">Hindu</option>
                                <option value="Budha">Budha</option>
                                <option value="Konghucu">Konghucu</option>
                              </select>
                              <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                                <Building size={12} />
                              </div>
                            </div>
                          </div>

                          <div className="md:col-span-2 space-y-2">
                            <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest ml-1">Klasifikasi Kerentanan Sosial / Medis <span className="text-slate-450 font-medium">(Bisa Pilih Lebih Dari Satu)</span></label>
                            <div className="flex flex-wrap gap-2">
                              {['Ibu Hamil', 'Bayi', 'Balita', 'Lansia', 'Disabilitas', 'Janda/Duda'].map((v) => {
                                const isSelected = mutationVulnerability.includes(v);
                                return (
                                  <button
                                    key={v}
                                    type="button"
                                    onClick={() => {
                                      if (mutationVulnerability.includes(v)) {
                                        setMutationVulnerability(mutationVulnerability.filter(item => item !== v));
                                      } else {
                                        setMutationVulnerability([...mutationVulnerability, v]);
                                      }
                                    }}
                                    className={`
                                      px-4 py-2.5 rounded-xl text-[10px] font-semibold uppercase tracking-wider border transition-colors cursor-pointer
                                      ${isSelected 
                                        ? 'bg-rose-600 text-white border-rose-600 shadow-sm ring-2 ring-rose-500/10' 
                                        : 'bg-slate-50 hover:bg-slate-100 text-slate-500 border-slate-200/85'}
                                    `}
                                  >
                                    {v}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {mutationType === 'MovedOut' && (
                      <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                        <div className="space-y-2">
                          <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest ml-1">Alamat Tujuan Kepindahan <span className="text-rose-500">*</span></label>
                          <div className="relative">
                            <MapPin className="absolute left-4 top-4 text-slate-400" size={15} />
                            <textarea 
                              className="w-full pl-11 pr-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-[11px] font-bold focus:bg-white focus:border-emerald-500 hover:border-slate-300 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-colors shadow-xs min-h-[85px] resize-none" 
                              value={newAddress} 
                              onChange={e=>setNewAddress(e.target.value)} 
                              required 
                              placeholder="Ketik alamat tujuan mutasi lengkap baru Anda"
                            />
                          </div>
                        </div>
                        <div className="space-y-2">
                          <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest ml-1">Alasan Pindah Keluar <span className="text-rose-500">*</span></label>
                          <input 
                            className="w-full px-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-[11px] font-bold focus:bg-white focus:border-emerald-500 hover:border-slate-300 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-colors shadow-xs" 
                            value={moveReason} 
                            onChange={e=>setMoveReason(e.target.value)} 
                            required 
                            placeholder="Cth: Ikut Orang Tua, Pekerjaan Baru, dsb"
                          />
                        </div>
                      </div>
                    )}

                    {mutationType === 'Birth' && (
                      <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest ml-1">Nama Ayah Kandung <span className="text-rose-500">*</span></label>
                            <input 
                              className="w-full px-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-[11px] font-bold focus:bg-white focus:border-emerald-500 hover:border-slate-300 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-colors shadow-xs" 
                              value={fatherName} 
                              onChange={e=>setFatherName(e.target.value)} 
                              required 
                              placeholder="Ketik nama ayah"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest ml-1">Nama Ibu Kandung <span className="text-rose-500">*</span></label>
                            <input 
                              className="w-full px-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-[11px] font-bold focus:bg-white focus:border-emerald-500 hover:border-slate-300 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-colors shadow-xs" 
                              value={motherName} 
                              onChange={e=>setMotherName(e.target.value)} 
                              required 
                              placeholder="Ketik nama ibu"
                            />
                          </div>
                        </div>
                        <div className="space-y-2">
                          <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest ml-1">Jenis Kelamin Bayi <span className="text-rose-500">*</span></label>
                          <div className="flex gap-4">
                            {['Laki-laki', 'Perempuan'].map((g) => (
                              <button
                                key={g}
                                type="button"
                                onClick={() => setMutationGender(g as any)}
                                className={`flex-1 py-4 rounded-xl text-[10px] font-semibold uppercase tracking-widest border transition-colors cursor-pointer ${mutationGender === g ? 'bg-emerald-600 text-white border-emerald-600 shadow-md ring-2 ring-emerald-500/10' : 'bg-slate-50 hover:bg-slate-100 text-slate-500 border-slate-200'}`}
                              >
                                {g}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {mutationType === 'Death' && (
                      <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest ml-1">Penyebab Wafat <span className="text-rose-500">*</span></label>
                            <input 
                              className="w-full px-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-[11px] font-bold focus:bg-white focus:border-emerald-500 hover:border-slate-300 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-colors shadow-xs" 
                              value={deathCause} 
                              onChange={e=>setDeathCause(e.target.value)} 
                              required 
                              placeholder="Sakit, lanjut usia, kecelakaan, dsb"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest ml-1">Lokasi Wafat / Berpulang <span className="text-rose-500">*</span></label>
                            <input 
                              className="w-full px-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-[11px] font-bold focus:bg-white focus:border-emerald-500 hover:border-slate-300 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-colors shadow-xs" 
                              value={deathPlace} 
                              onChange={e=>setDeathPlace(e.target.value)} 
                              required 
                              placeholder="Rumah duka, RSUD Undata, dsb"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest ml-1">
                        {mutationType === 'Newcomer' ? 'Catatan Tambahan Kedatangan' : 
                         mutationType === 'MovedOut' ? 'Catatan Tambahan Kepindahan' : 
                         mutationType === 'Birth' ? 'Catatan Tambahan Kelahiran' : 
                         'Catatan Tambahan Kedukaan'}
                      </label>
                      <textarea 
                        className="w-full px-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-[11px] font-bold focus:bg-white focus:border-emerald-500 hover:border-slate-300 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-colors min-h-[92px] resize-none shadow-xs" 
                        value={mutationDesc} 
                        onChange={e=>setMutationDesc(e.target.value)} 
                        placeholder={
                          mutationType === 'Newcomer' ? 'Ketik keterangan tambahan mengenai kepindahan masuk...' : 
                          mutationType === 'MovedOut' ? 'Ketik keterangan tambahan mengenai kepindahan keluar...' : 
                          mutationType === 'Birth' ? 'Ketik rincian persalinan atau info bayi...' : 
                          'Ketik keterangan tambahan terkait pemakaman / kedukaan...'
                        }
                      />
                    </div>

                    <div className="p-5 md:p-7 bg-emerald-50/55 border border-emerald-100 rounded-2xl space-y-4 shadow-xs">
                      <div className="flex items-center gap-3.5">
                        <div className="p-3 bg-slate-900 text-white rounded-xl shadow-md">
                          {mutationType === 'Newcomer' ? <Users size={16} /> : <Lock size={16} />}
                        </div>
                        <div>
                          <h4 className="text-[12px] font-semibold text-slate-900 uppercase tracking-wider">
                            {mutationType === 'Newcomer' ? 'Otoritas Verifikasi Warga Baru' : 'Otoritas Verifikasi Pelapor'}
                          </h4>
                          <p className="text-[10px] text-slate-500 font-semibold leading-relaxed">
                            {mutationType === 'Newcomer' 
                              ? 'Demi validasi siber kependudukan RT 02, masukkan PIN rumah yang dituju.' 
                              : 'Untuk menyetujui transaksi ini, gunakan PIN rumah aktif Anda.'}
                          </p>
                        </div>
                      </div>
                      
                      <div className="space-y-1.5 pt-1">
                        <label className="block text-[9px] font-semibold text-emerald-700 uppercase tracking-widest ml-1">
                          Kredit PIN Rumah <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <input 
                            type={showPin ? "text" : "password"} 
                            placeholder="Maksimal 6 Digit Angka PIN" 
                            maxLength={6}
                            className="w-full px-4 py-3.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:border-emerald-500 outline-none transition-colors text-center tracking-widest shadow-xs" 
                            value={accessCode} 
                            onChange={e=>setAccessCode(e.target.value.replace(/\D/g, ''))} 
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowPin(!showPin)}
                            className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-650 transition-colors cursor-pointer"
                          >
                            {showPin ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 pt-6 border-t border-slate-100">
                    <button 
                      type="button"
                      onClick={() => setMutationStep(2)}
                      className="flex-1 py-4 bg-slate-100 text-slate-600 rounded-xl font-semibold text-xs uppercase tracking-widest hover:bg-slate-200 transition-colors cursor-pointer border border-slate-200"
                    >
                      Kembali ke Langkah 2
                    </button>
                    <Button 
                      type="submit" 
                      onClick={handleSubmitMutasi}
                      className="flex-[2] py-4 rounded-xl text-xs font-semibold uppercase tracking-widest shadow-md hover:-translate-y-0.5 transition-colors duration-300 bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Send size={14} /> Kirim Form Mutasi RT 02
                    </Button>
                  </div>
                </motion.div>
              )}
            </form>
          </motion.div>
  );
};
