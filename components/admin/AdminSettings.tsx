import React, { useState } from 'react';
import { User, Lock, Eye, EyeOff, Database, Download, Upload, AlertTriangle, Trash, Wallet, ShieldCheck, CheckCircle2, MessageSquare, Radio, RefreshCw, Key, ShieldAlert, Droplets, Trash2 } from 'lucide-react';
import { updatePassword } from 'firebase/auth';
import { auth } from '../../services/firebaseConfig';
import { Role, House, Announcement, CashFlow, Official, Report, LetterRequest, RondaSchedule, InventoryItem, UMKM, RondaCheckLog, AppNotification } from '../../types';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { seedDatabase, deepSanitize, safeJsonStringify, handleFirestoreError, OperationType } from '../../services/databaseService';
import { DEFAULT_SAMPAH_TIERS, WATER_PROVIDER_NAME } from '../../constants';
import { toast } from 'sonner';
import { useConfirm, usePrompt } from '../../context/ConfirmContext';

interface AdminSettingsProps {
  houses: House[];
  announcements: Announcement[];
  cashFlow: CashFlow[];
  officials: Official[];
  reports: Report[];
  letters: LetterRequest[];
  ronda: RondaSchedule[];
  inventory: InventoryItem[];
  umkm: UMKM[];
  rondaLogs: RondaCheckLog[];
  notifications: AppNotification[];
  settings: any;
  onUpdateSettings: (settings: any) => void;
  role?: Role;
}

export const AdminSettings: React.FC<AdminSettingsProps> = ({ 
  houses, announcements, cashFlow, officials, 
  reports, letters, ronda, inventory, umkm, rondaLogs, notifications,
  settings, onUpdateSettings, role
}) => {
  const canResetDatabase = role === Role.ADMIN || role === Role.SUPER_ADMIN;
  const confirm = useConfirm();
  const prompt = usePrompt();
  const [activeTab, setActiveTab] = useState<'profile' | 'fees' | 'cleanliness' | 'gateway' | 'system'>('profile');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Fee Settings State (TPS3R Mandiri Huntap Tondo 2 & PDAM)
  const [airFee, setAirFee] = React.useState(settings?.airFee ?? 0);
  const [sampahUmum, setSampahUmum] = React.useState(settings?.sampahTiers?.umum ?? (settings?.sampahFee || DEFAULT_SAMPAH_TIERS.umum));
  const [sampahPkh, setSampahPkh] = React.useState(settings?.sampahTiers?.pkh ?? DEFAULT_SAMPAH_TIERS.pkh);
  const [sampahPns, setSampahPns] = React.useState(settings?.sampahTiers?.pns ?? DEFAULT_SAMPAH_TIERS.pns);

  // Cleanliness Settings State
  const [cleanestBlock, setCleanestBlock] = React.useState(settings?.cleanestBlock || 'BLOK C5 (Kavling 1-12)');
  const [cleanestScore, setCleanestScore] = React.useState(settings?.cleanestScore || 98);
  const [cleanestMonth, setCleanestMonth] = React.useState(settings?.cleanestMonth || 'Agustus 2026');
  
  const [cleanestRankings, setCleanestRankings] = React.useState<Array<{ rank: number; block: string; score: number; status: string }>>(
    settings?.cleanestRankings || [
      { rank: 1, block: 'BLOK C5 (Kavling 1-12)', score: 98, status: 'Sangat Asri & Bebas Sampah' },
      { rank: 2, block: 'BLOK A2 (Kavling 13-24)', score: 95, status: 'Saluran Drainase Sangat Bersih' },
      { rank: 3, block: 'BLOK B1 (Kavling 25-36)', score: 91, status: 'Kerapian Pekarangan Baik' },
      { rank: 4, block: 'BLOK D4 (Kavling 37-48)', score: 87, status: 'Pekarangan Rapi' },
      { rank: 5, block: 'BLOK E3 (Kavling 49-60)', score: 84, status: 'Cukup Rapi' },
    ]
  );

  // Gateway Settings State (saved to settings doc; live dispatch uses server env vars)
  const [waGatewayUrl, setWaGatewayUrl] = React.useState(settings?.waGatewayUrl || '');
  const [waApiKey, setWaApiKey] = React.useState(settings?.waApiKey || '');

  React.useEffect(() => {
    if (settings) {
      if (settings.airFee !== undefined) setAirFee(settings.airFee);
      if (settings.sampahTiers) {
        setSampahUmum(settings.sampahTiers.umum ?? DEFAULT_SAMPAH_TIERS.umum);
        setSampahPkh(settings.sampahTiers.pkh ?? DEFAULT_SAMPAH_TIERS.pkh);
        setSampahPns(settings.sampahTiers.pns ?? DEFAULT_SAMPAH_TIERS.pns);
      } else if (settings.sampahFee) {
        setSampahUmum(settings.sampahFee);
      }
      if (settings.cleanestBlock) setCleanestBlock(settings.cleanestBlock);
      if (settings.cleanestScore) setCleanestScore(settings.cleanestScore);
      if (settings.cleanestMonth) setCleanestMonth(settings.cleanestMonth);
      if (settings.cleanestRankings) setCleanestRankings(settings.cleanestRankings);
      if (settings.waGatewayUrl) setWaGatewayUrl(settings.waGatewayUrl);
      if (settings.waApiKey) setWaApiKey(settings.waApiKey);
    }
  }, [settings]);

  const handleUpdateCleanliness = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      // Sync rank 1 to cleanestBlock and cleanestScore
      const rank1 = cleanestRankings[0];
      await onUpdateSettings({
        ...settings,
        cleanestBlock: rank1?.block || cleanestBlock,
        cleanestScore: Number(rank1?.score || cleanestScore),
        cleanestMonth,
        cleanestRankings
      });
      toast.success('Pengaturan Peringkat Kebersihan 5 Blok berhasil diperbarui!');
    } catch (error) {
      toast.error('Gagal memperbarui pengaturan kebersihan.');
    }
  };

  const handleUpdateFees = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await onUpdateSettings({
        ...settings,
        airFee: Number(airFee),
        sampahFee: Number(sampahUmum),
        sampahTiers: {
          umum: Number(sampahUmum),
          pkh: Number(sampahPkh),
          pns: Number(sampahPns)
        }
      });
      toast.success('Tarif retribusi sampah TPS3R (Aturan Palu) & utilitas air berhasil diperbarui!');
    } catch (error) {
      toast.error('Gagal memperbarui tarif.');
    }
  };

  const handleUpdateGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await onUpdateSettings({
        ...settings,
        waGatewayUrl,
        waApiKey
      });
      toast.success('Konfigurasi WA Gateway & API berhasil disimpan!');
    } catch (error) {
      toast.error('Gagal menyimpan konfigurasi gateway.');
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('Password baru dan konfirmasi tidak cocok!');
      return;
    }
    setIsChangingPassword(true);
    try {
      if (auth.currentUser) {
        await updatePassword(auth.currentUser, newPassword);
        toast.success('Password admin berhasil diubah!');
        setNewPassword('');
        setConfirmPassword('');
      }
    } catch (error) {
      console.error(error);
      toast.error('Gagal mengubah password. Login ulang mungkin diperlukan.');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleExportData = () => {
    try {
      const data = {
        houses, announcements, cashFlow, officials, reports, letters, 
        ronda, inventory, umkm, rondaLogs, notifications
      };
      const blob = new Blob([safeJsonStringify(data, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `teras-backup-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      toast.success('Cadangan data database JSON berhasil diunduh!');
    } catch (e) {
      console.error("Error exporting data:", e);
      toast.error('Gagal mengekspor data: ' + (e instanceof Error ? e.message : 'Circular structure detected'));
    }
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const jsonText = event.target?.result as string;
        const parsed = JSON.parse(jsonText);
        if (parsed && typeof parsed === 'object') {
          const summaryParts: string[] = [];
          if (Array.isArray(parsed.houses)) summaryParts.push(`${parsed.houses.length} rumah`);
          if (Array.isArray(parsed.cashFlow)) summaryParts.push(`${parsed.cashFlow.length} kas`);
          if (Array.isArray(parsed.reports)) summaryParts.push(`${parsed.reports.length} laporan`);
          if (Array.isArray(parsed.letters)) summaryParts.push(`${parsed.letters.length} surat`);
          const detail = summaryParts.length > 0 ? ` (${summaryParts.join(', ')})` : '';
          toast.info(`Format JSON valid${detail}. Pemulihan otomatis belum diaktifkan demi keamanan data.`);
        }
      } catch (err) {
        toast.error('Format file JSON tidak valid.');
      }
    };
    reader.readAsText(file);
  };

  const handleResetSystem = async () => {
    if (!canResetDatabase) {
      toast.error('Hanya Admin atau Super Admin yang dapat mereset database.');
      return;
    }
    const isConfirmed = await confirm({
      title: 'Reset Database',
      message: 'PERINGATAN: Semua data akan dihapus secara permanen dan diganti dengan data dummy awal. Apakah Anda yakin ingin melanjutkan tindakan berisiko ini?',
      confirmLabel: 'Ya, Saya Yakin',
      isDanger: true
    });

    if (isConfirmed) {
      const verification = await prompt({
        title: 'Konfirmasi Keamanan',
        message: 'Ketik "RESET" untuk mengonfirmasi reset database secara permanen:',
        confirmLabel: 'Reset Sekarang',
        placeholder: 'Ketik RESET di sini',
        isDanger: true
      });

      if (verification !== 'RESET') {
        if (verification !== null) toast.error('Verifikasi gagal. Kata kunci tidak cocok.');
        return;
      }
      try {
        await seedDatabase();
        toast.success('Database berhasil di-reset!');
        window.location.reload();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, "seedDatabase");
        toast.error('Gagal reset database.');
      }
    }
  };

  // Password Strength Calculator
  const getPasswordStrength = () => {
    if (!newPassword) return null;
    if (newPassword.length < 6) return { label: 'Lemah', color: 'bg-rose-500 text-rose-600', width: 'w-1/3' };
    if (newPassword.length < 10) return { label: 'Sedang', color: 'bg-amber-500 text-amber-600', width: 'w-2/3' };
    return { label: 'Kuat & Aman ✓', color: 'bg-emerald-500 text-emerald-600', width: 'w-full' };
  };

  const passwordStrength = getPasswordStrength();

  return (
    <div className="space-y-8 animate-fade-in pb-20">
      {/* Title Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 bg-white p-8 rounded-[3rem] border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="w-2.5 h-6 bg-indigo-600 rounded-full"></div>
            <span className="text-[10px] font-semibold text-indigo-600 uppercase tracking-widest">Sistem & Keamanan</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-semibold text-slate-900 tracking-tight">Pengaturan Admin Digital</h2>
          <p className="text-slate-500 font-medium text-xs md:text-sm mt-0.5">Kelola akun administrator, integrasi WA Gateway, tarif iuran bulanan warga, dan cadangan database.</p>
        </div>

        {/* Tabs Header */}
        <div className="flex bg-slate-100/80 p-1.5 rounded-[2rem] border border-slate-200/80 shrink-0 w-full md:w-auto overflow-x-auto no-scrollbar">
          {[
            { id: 'profile', label: 'Profil Admin', icon: User },
            { id: 'fees', label: 'Tarif Iuran', icon: Wallet },
            { id: 'cleanliness', label: 'Kebersihan Blok', icon: ShieldCheck },
            { id: 'gateway', label: 'WA Gateway API', icon: MessageSquare },
            { id: 'system', label: 'Sistem & Backup', icon: Database },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl text-xs font-semibold transition-colors shrink-0 whitespace-nowrap ${
                activeTab === tab.id 
                  ? 'bg-white text-indigo-600 shadow-xs border border-indigo-100 font-semibold' 
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <tab.icon size={15} />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Grid (Balanced 2-Column Layout) */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Form Left Side */}
          <div className="lg:col-span-7">
            <Card title="Profil Admin Utama" icon={User} className="border-slate-200/80 rounded-[2.5rem] p-6 md:p-8">
              <div className="flex items-center gap-4 mb-6 p-4 bg-indigo-50/60 rounded-2xl border border-indigo-100">
                <div className="w-14 h-14 bg-indigo-600 text-white rounded-2xl flex items-center justify-center font-semibold text-xl shadow-md">
                  A
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base">Administrator Utama RT 02</h3>
                  <p className="text-xs text-slate-500 font-semibold">{auth.currentUser?.email || 'admin@teras.id'}</p>
                  <span className="inline-flex items-center gap-1 mt-1 text-[9px] font-semibold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-md uppercase tracking-wider">
                    <ShieldCheck size={10} /> Status: Verified Super Admin
                  </span>
                </div>
              </div>

              <form onSubmit={handlePasswordChange} className="space-y-4">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest mb-1">Pembaruan Password Akun</p>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Password Baru</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input 
                      type={showPassword ? "text" : "password"} 
                      className="w-full pl-11 pr-10 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-bold text-slate-800 focus:bg-white focus:border-indigo-500 outline-none transition-colors" 
                      placeholder="Masukkan minimal 6 karakter..." 
                      value={newPassword} 
                      onChange={e => setNewPassword(e.target.value)} 
                      minLength={6}
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                      {showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}
                    </button>
                  </div>
                </div>

                {passwordStrength && (
                  <div className="space-y-1 pt-1">
                    <div className="flex justify-between items-center text-[10px] font-semibold uppercase">
                      <span className="text-slate-400">Kekuatan Password:</span>
                      <span className={passwordStrength.color.split(' ')[1]}>{passwordStrength.label}</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full ${passwordStrength.color.split(' ')[0]} transition-colors duration-300 ${passwordStrength.width}`} />
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Konfirmasi Password Baru</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input 
                      type={showPassword ? "text" : "password"} 
                      className="w-full pl-11 pr-10 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-bold text-slate-800 focus:bg-white focus:border-indigo-500 outline-none transition-colors" 
                      placeholder="Ketik ulang password baru..." 
                      value={confirmPassword} 
                      onChange={e => setConfirmPassword(e.target.value)} 
                      minLength={6}
                    />
                  </div>
                </div>

                <Button 
                  type="submit" 
                  className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs uppercase tracking-wider rounded-2xl shadow-lg shadow-2xs transition-colors mt-2" 
                  disabled={!newPassword || isChangingPassword}
                >
                  {isChangingPassword ? 'Memproses Keamanan...' : 'Simpan Password Baru'}
                </Button>
              </form>
            </Card>
          </div>

          {/* Right Side Security Dashboard Card */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-slate-900 rounded-[2.5rem] p-6 text-white border border-slate-800 shadow-xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-indigo-500/20 text-indigo-400 rounded-2xl border border-indigo-500/30">
                    <ShieldCheck size={22} />
                  </div>
                  <div>
                    <h4 className="font-semibold text-base text-slate-100">Hak Akses & Lisensi</h4>
                    <p className="text-[10px] font-mono text-indigo-400 uppercase tracking-widest mt-0.5">ADMIN PRIVILEGE CONTROL</p>
                  </div>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-3.5 bg-slate-800/80 rounded-2xl border border-slate-700/60 flex items-center justify-between">
                  <span className="text-slate-400 font-medium">Verifikasi Surat Warga</span>
                  <span className="font-semibold text-emerald-400 flex items-center gap-1"><CheckCircle2 size={12} /> FULL ACCESS</span>
                </div>

                <div className="p-3.5 bg-slate-800/80 rounded-2xl border border-slate-700/60 flex items-center justify-between">
                  <span className="text-slate-400 font-medium">Pencatatan Keuangan Kas RT</span>
                  <span className="font-semibold text-emerald-400 flex items-center gap-1"><CheckCircle2 size={12} /> FULL ACCESS</span>
                </div>

                <div className="p-3.5 bg-slate-800/80 rounded-2xl border border-slate-700/60 flex items-center justify-between">
                  <span className="text-slate-400 font-medium">Manajemen Presensi Siskamling</span>
                  <span className="font-semibold text-emerald-400 flex items-center gap-1"><CheckCircle2 size={12} /> FULL ACCESS</span>
                </div>

                <div className="p-3.5 bg-slate-800/80 rounded-2xl border border-slate-700/60 flex items-center justify-between">
                  <span className="text-slate-400 font-medium">Siaran WhatsApp Direct</span>
                  <span className="font-semibold text-emerald-400 flex items-center gap-1"><CheckCircle2 size={12} /> FULL ACCESS</span>
                </div>
              </div>

              <div className="p-4 bg-indigo-950/40 rounded-2xl border border-indigo-800/50 text-[10.5px] text-indigo-200 leading-relaxed font-medium">🔒 Sesi administrator terlindungi enkripsi SSL/TLS 256-bit dengan proteksi ganda Firestore Security Rules.
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'fees' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7">
            <Card title="Konfigurasi Tarif Retribusi TPS3R & Air Bersih" icon={Wallet} className="border-slate-200/80 rounded-[2.5rem] p-6 md:p-8">
              <p className="text-xs text-slate-500 font-semibold mb-6 leading-relaxed">
                Retribusi persampahan dikelola mandiri oleh unit <strong>TPS3R Kawasan Huntap Tondo 2</strong> dengan 3 kategori tarif resmi berdasarkan Peraturan Retribusi Sampah Kota Palu. Pengelolaan air bersih dikelola secara resmi oleh <strong>PDAM Kota Palu</strong>.
              </p>
              
              <form onSubmit={handleUpdateFees} className="space-y-6">
                {/* Bagian 1: Retribusi Sampah TPS3R */}
                <div className="p-5 bg-emerald-50/50 border border-emerald-200/80 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between border-b border-emerald-200/60 pb-2.5">
                    <div className="flex items-center gap-2">
                      <Trash2 size={16} className="text-emerald-700" />
                      <span className="text-xs font-semibold uppercase tracking-wider text-emerald-950">
                        Tarif Retribusi Sampah TPS3R (Aturan Kota Palu)
                      </span>
                    </div>
                    <span className="text-[9px] font-semibold uppercase px-2 py-0.5 bg-emerald-600 text-white rounded-md">
                      Huntap Tondo 2
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] font-semibold mb-1 text-slate-700 uppercase tracking-widest">
                        Warga Umum (Rp)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-semibold text-xs">Rp</span>
                        <input 
                          type="number"
                          className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:border-emerald-500 outline-none transition-colors font-mono"
                          value={sampahUmum}
                          onChange={(e) => setSampahUmum(Number(e.target.value))}
                        />
                      </div>
                      <p className="text-[9px] text-slate-400 mt-1">Standar Warga</p>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold mb-1 text-slate-700 uppercase tracking-widest">
                        Penerima PKH (Rp)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-semibold text-xs">Rp</span>
                        <input 
                          type="number"
                          className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:border-emerald-500 outline-none transition-colors font-mono"
                          value={sampahPkh}
                          onChange={(e) => setSampahPkh(Number(e.target.value))}
                        />
                      </div>
                      <p className="text-[9px] text-slate-400 mt-1">Subsidi Bansos</p>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold mb-1 text-slate-700 uppercase tracking-widest">
                        ASN / PNS (Rp)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-semibold text-xs">Rp</span>
                        <input 
                          type="number"
                          className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:border-emerald-500 outline-none transition-colors font-mono"
                          value={sampahPns}
                          onChange={(e) => setSampahPns(Number(e.target.value))}
                        />
                      </div>
                      <p className="text-[9px] text-slate-400 mt-1">Pegawai Negeri</p>
                    </div>
                  </div>
                </div>

                {/* Bagian 2: Utilitas Air Bersih PDAM */}
                <div className="p-5 bg-sky-50/50 border border-sky-200/80 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between border-b border-sky-200/60 pb-2">
                    <div className="flex items-center gap-2">
                      <Droplets size={16} className="text-sky-700" />
                      <span className="text-xs font-semibold uppercase tracking-wider text-sky-950">
                        Pengelolaan Air Bersih PDAM Kota Palu
                      </span>
                    </div>
                    <span className="text-[9px] font-semibold uppercase px-2 py-0.5 bg-sky-600 text-white rounded-md">
                      PDAM Palu
                    </span>
                  </div>
                  
                  <p className="text-[11px] text-sky-900 leading-relaxed">
                    Saat ini fasilitas air bersih telah resmi dikelola oleh <strong>PDAM Kota Palu</strong> dengan skema pencatatan meteran mandiri (tarif dasar Rp 35.000 / 10 m³ pertama).
                  </p>

                  <div>
                    <label className="block text-[10px] font-semibold mb-1.5 text-slate-700 uppercase tracking-widest">
                      Tarif Titip / Cadangan Iuran Air RT (Rp, Opsional)
                    </label>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-semibold text-xs">Rp</span>
                      <input 
                        type="number"
                        className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:border-sky-500 outline-none transition-colors font-mono"
                        value={airFee}
                        onChange={(e) => setAirFee(Number(e.target.value))}
                      />
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1">Diisi 0 jika warga membayar tagihan PDAM secara langsung ke loket/rekening PDAM.</p>
                  </div>
                </div>

                <Button type="submit" className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs uppercase tracking-wider rounded-2xl shadow-lg shadow-2xs">
                  Simpan Konfigurasi Tarif Lingkungan
                </Button>
              </form>
            </Card>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-indigo-950 rounded-[2.5rem] p-6 text-white border border-indigo-900 shadow-xl space-y-4">
              <div className="flex items-center gap-3 border-b border-indigo-800 pb-3">
                <Wallet className="text-emerald-400" size={24} />
                <div>
                  <h4 className="font-semibold text-base">Matriks Tarif Resmi Lingkungan</h4>
                  <p className="text-[10px] font-mono text-indigo-300 uppercase">TPS3R HUNTAP TONDO 2 & PDAM</p>
                </div>
              </div>
              
              <div className="p-4 bg-indigo-900/60 rounded-2xl border border-indigo-800/80 space-y-2.5 text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-indigo-200">Retribusi Sampah (Umum):</span>
                  <span className="font-bold text-white font-mono">Rp {Number(sampahUmum).toLocaleString()} / KK</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-indigo-200">Retribusi Sampah (PKH):</span>
                  <span className="font-bold text-emerald-400 font-mono">Rp {Number(sampahPkh).toLocaleString()} / KK</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-indigo-200">Retribusi Sampah (PNS):</span>
                  <span className="font-bold text-amber-300 font-mono">Rp {Number(sampahPns).toLocaleString()} / KK</span>
                </div>
                <div className="pt-2 border-t border-indigo-800/60 flex justify-between items-center">
                  <span className="text-sky-300">Air Bersih (PDAM):</span>
                  <span className="font-bold text-sky-400">Dikelola PDAM Palu</span>
                </div>
              </div>

              <div className="p-3 bg-emerald-950/40 rounded-xl border border-emerald-800/40 text-[10px] text-emerald-200 leading-relaxed">🏛️ <strong>Dasar Regulasi:</strong> Penetapan tarif retribusi persampahan ini disesuaikan dengan aturan retribusi sampah Pemerintah Kota Palu untuk unit pengelolaan TPS3R mandiri di lingkungan Huntap Tondo 2.
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'cleanliness' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7">
            <Card title="Manajemen Papan Peringkat Kebersihan 5 Blok" icon={ShieldCheck} className="border-slate-200/80 rounded-[2.5rem] p-6 md:p-8">
              <p className="text-xs text-slate-500 font-semibold mb-6 leading-relaxed">
                Kelola urutan peringkat 1 sampai 5 kebersihan blok bulanan, nilai evaluasi (1-100), dan status deskripsi untuk ditampilkan di Beranda & Modal Peta Warga.
              </p>
              <form onSubmit={handleUpdateCleanliness} className="space-y-6">
                <div>
                  <label className="block text-xs font-semibold mb-2 text-slate-700 uppercase tracking-widest">Periode Bulan & Tahun Evaluation</label>
                  <input 
                    type="text"
                    className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-semibold text-slate-800 focus:bg-white focus:border-indigo-500 outline-none transition-colors"
                    value={cleanestMonth}
                    onChange={(e) => setCleanestMonth(e.target.value)}
                    placeholder="Contoh: Agustus 2026"
                    required
                  />
                </div>

                <div className="space-y-4 pt-2 border-t border-slate-100">
                  <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wider">Input Peringkat Blok (Juara 1 - 5)</h4>
                  
                  {cleanestRankings.map((rankItem, index) => (
                    <div key={rankItem.rank} className="p-4 bg-slate-50/80 border border-slate-200 rounded-2xl space-y-3">
                      <div className="flex items-center justify-between">
                        <span className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold uppercase tracking-wider ${
                          index === 0 ? 'bg-amber-500 text-white' : index === 1 ? 'bg-slate-300 text-slate-800' : index === 2 ? 'bg-amber-700 text-white' : 'bg-slate-200 text-slate-700'
                        }`}>
                          {index === 0 ? 'Juara 1 (Emas)' : index === 1 ? 'Juara 2 (Perak)' : index === 2 ? 'Juara 3 (Perunggu)' : `Peringkat ${rankItem.rank}`}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400">Rank #{rankItem.rank}</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        <div className="md:col-span-8">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Nama Blok & Kavling</label>
                          <input 
                            type="text"
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:border-indigo-500 outline-none"
                            value={rankItem.block}
                            onChange={(e) => {
                              const newRankings = [...cleanestRankings];
                              newRankings[index].block = e.target.value;
                              setCleanestRankings(newRankings);
                              if (index === 0) setCleanestBlock(e.target.value);
                            }}
                            placeholder="Contoh: BLOK C5 (Kavling 1-12)"
                            required
                          />
                        </div>
                        <div className="md:col-span-4">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Score (1-100)</label>
                          <input 
                            type="number"
                            max={100}
                            min={0}
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:border-indigo-500 outline-none"
                            value={rankItem.score}
                            onChange={(e) => {
                              const newRankings = [...cleanestRankings];
                              newRankings[index].score = Number(e.target.value);
                              setCleanestRankings(newRankings);
                              if (index === 0) setCleanestScore(Number(e.target.value));
                            }}
                            required
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Catatan Evaluasi Lingkungan</label>
                        <input 
                          type="text"
                          className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:border-indigo-500 outline-none"
                          value={rankItem.status}
                          onChange={(e) => {
                            const newRankings = [...cleanestRankings];
                            newRankings[index].status = e.target.value;
                            setCleanestRankings(newRankings);
                          }}
                          placeholder="Contoh: Sangat Asri & Bebas Sampah"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <Button type="submit" className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs uppercase tracking-wider rounded-2xl shadow-lg shadow-2xs">
                  Simpan Pengaturan Peringkat Kebersihan
                </Button>
              </form>
            </Card>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-slate-900 rounded-3xl p-6 text-white border border-slate-800 shadow-sm space-y-4">
              <div className="flex items-center gap-3 border-b border-amber-500/20 pb-3">
                <ShieldCheck className="text-amber-400" size={24} />
                <div>
                  <h4 className="font-semibold text-base text-amber-300">Preview Papan Kebersihan</h4>
                  <p className="text-[10px] font-mono text-amber-200/70 uppercase">LIVE DISPLAY HOMEPAGE</p>
                </div>
              </div>
              <div className="p-4 bg-slate-950/80 rounded-2xl border border-amber-500/30 space-y-3 text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 font-medium">Juara Terbersih:</span>
                  <span className="font-semibold text-amber-300">{cleanestBlock}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 font-medium">Nilai Score:</span>
                  <span className="font-semibold text-emerald-400">{cleanestScore} / 100</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 font-medium">Periode Evaluasi:</span>
                  <span className="font-semibold text-indigo-300">{cleanestMonth}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* WA Gateway API Tab */}
      {activeTab === 'gateway' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7">
            <Card title="Integrasi WhatsApp Gateway & API" icon={MessageSquare} className="border-slate-200/80 rounded-[2.5rem] p-6 md:p-8">
              <p className="text-xs text-slate-500 font-semibold mb-6 leading-relaxed">
                Kelola endpoint API dan kunci autentikasi untuk pengiriman pesan WhatsApp siaran warga secara otomatis.
              </p>

              <form onSubmit={handleUpdateGateway} className="space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-widest mb-1">URL Endpoint WA Gateway</label>
                  <input 
                    type="text"
                    className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-bold text-slate-800 focus:bg-white focus:border-indigo-500 outline-none"
                    value={waGatewayUrl}
                    onChange={(e) => setWaGatewayUrl(e.target.value)}
                    placeholder="https://api.whatsapp-gateway.com/v1"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-widest mb-1">API Key / Secret Token</label>
                  <div className="relative">
                    <Key className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input 
                      type="password"
                      className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-bold text-slate-800 focus:bg-white focus:border-indigo-500 outline-none"
                      value={waApiKey}
                      onChange={(e) => setWaApiKey(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <Button type="submit" className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs uppercase tracking-wider rounded-2xl shadow-lg shadow-2xs">
                  Simpan Konfigurasi WA Gateway
                </Button>
              </form>
            </Card>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-emerald-950 rounded-[2.5rem] p-6 text-white border border-emerald-800 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-emerald-800/80 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 bg-emerald-400 rounded-full" />
                  <span className="text-[10px] font-mono text-emerald-400 font-bold uppercase tracking-widest">GATEWAY STATUS</span>
                </div>
                <Radio size={16} className="text-emerald-400" />
              </div>

              <div className="p-4 bg-[#0b141a] rounded-2xl border border-emerald-900/60 space-y-2 text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 font-medium">Sumber Konfigurasi Aktif:</span>
                  <span className="font-semibold text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded-md border border-amber-500/30">Environment Server</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 font-medium">Cek Status Langsung:</span>
                  <span className="font-mono font-bold text-slate-300">Belum Terhubung</span>
                </div>
              </div>

              <p className="text-[10px] text-emerald-300/80 font-medium leading-relaxed">
                Catatan: form ini menyimpan referensi catatan di pengaturan RT. Pengiriman WhatsApp otomatis dari server tetap membaca environment variable Vercel (bukan kunci dari browser ini).
              </p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'system' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7">
            <Card title="Manajemen & Pemeliharaan Database" icon={Database} className="border-slate-200/80 rounded-[2.5rem] p-6 md:p-8">
              <div className="space-y-4">
                <div className="p-5 bg-indigo-50/50 rounded-2xl border border-indigo-100 flex items-center justify-between">
                  <div>
                    <h4 className="font-extrabold text-sm text-slate-800">Cadangkan Data (JSON)</h4>
                    <p className="text-xs text-slate-500 font-semibold mt-0.5">Unduh seluruh arsip data RT 02 ke file JSON lokal.</p>
                  </div>
                  <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-xl" onClick={handleExportData}>
                    <Download size={14} className="mr-1" /> Ekspor JSON
                  </Button>
                </div>

                <div className="p-5 bg-emerald-50/50 rounded-2xl border border-emerald-100 flex items-center justify-between">
                  <div>
                    <h4 className="font-extrabold text-sm text-slate-800">Validasi Arsip Cadangan (JSON)</h4>
                    <p className="text-xs text-slate-500 font-semibold mt-0.5">Periksa kevalidan format file JSON. Pemulihan otomatis belum diaktifkan demi keamanan data.</p>
                  </div>
                  <label className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl px-3 py-2 cursor-pointer transition-colors flex items-center gap-1">
                    <Upload size={14} /> Impor JSON
                    <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
                  </label>
                </div>

                {canResetDatabase && (
                <div className="p-5 bg-rose-50/60 rounded-2xl border border-rose-100">
                  <div className="flex items-start gap-3 mb-4">
                    <div className="p-2.5 bg-rose-100 text-rose-600 rounded-xl"><AlertTriangle size={20}/></div>
                    <div>
                      <h4 className="font-extrabold text-sm text-rose-900">Reset Database (Awal)</h4>
                      <p className="text-xs text-rose-700 font-medium leading-relaxed mt-0.5">Tindakan ini akan menghapus data dan mengembalikannya ke data sampel awal.</p>
                    </div>
                  </div>
                  <Button onClick={handleResetSystem} className="w-full py-3 bg-white text-rose-600 border border-rose-200 hover:bg-rose-600 hover:text-white font-semibold text-xs rounded-xl shadow-xs transition-colors">
                    <Trash size={16} className="mr-1.5" /> Reset Database Ke Awal
                  </Button>
                </div>
                )}
              </div>
            </Card>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-slate-900 rounded-[2.5rem] p-6 text-white border border-slate-800 shadow-xl space-y-4">
              <h4 className="font-semibold text-base text-slate-100">Informasi Pemeliharaan System</h4>
              <p className="text-xs text-slate-400 leading-relaxed font-medium">
                Pencadangan rutin JSON disarankan dilakukan sebulan sekali oleh administrator RT untuk pengamanan arsip fisik independen.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
