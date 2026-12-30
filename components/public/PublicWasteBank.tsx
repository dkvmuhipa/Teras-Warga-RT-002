import React, { useState, useEffect } from 'react';
import { Package, History, DollarSign, TrendingUp, Info, ArrowRight, ArrowLeft, Wallet, Calendar, Clock, CheckCircle, AlertCircle, Shield, Trophy, Award, Send } from 'lucide-react';
import { WasteDeposit, WasteBalance, WastePrice, House } from '../../types';
import { Card } from '../ui/Card';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { 
  subscribeToWasteDeposits, 
  subscribeToWastePrices,
  subscribeToWasteBalance,
  addWasteDepositToDb,
  handleFirestoreError,
  OperationType,
  validateResidentAccess
} from '../../services/databaseService';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';

interface PublicWasteBankProps {
  houseId: string;
  houses: House[];
}

export const PublicWasteBank: React.FC<PublicWasteBankProps> = ({ houseId, houses }) => {
  const [deposits, setDeposits] = useState<WasteDeposit[]>([]);
  const [allDeposits, setAllDeposits] = useState<WasteDeposit[]>([]);
  const [prices, setPrices] = useState<WastePrice[]>([]);
  const [balance, setBalance] = useState<WasteBalance | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'history' | 'prices' | 'leaderboard'>('overview');
  const [selectedHouseId, setSelectedHouseId] = useState(houseId);

  useEffect(() => {
    const unsubAll = subscribeToWasteDeposits((all) => {
      setAllDeposits(all);
      if (selectedHouseId) {
        setDeposits(all.filter(d => d.houseId === selectedHouseId));
      }
    });
    const unsubPrices = subscribeToWastePrices(setPrices);
    let unsubBalance = () => {};
    if (selectedHouseId) {
      unsubBalance = subscribeToWasteBalance(selectedHouseId, setBalance);
    }
    
    return () => {
      unsubAll();
      unsubPrices();
      unsubBalance();
    };
  }, [selectedHouseId]);

  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false);
  const [isRedeemModalOpen, setIsRedeemModalOpen] = useState(false);
  const [redeemType, setRedeemType] = useState<'Iuran' | 'Tunai' | 'UMKM'>('Iuran');
  const [redeemAmount, setRedeemAmount] = useState(0);

  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [tempHouseId, setTempHouseId] = useState('');
  const [pinError, setPinError] = useState(false);

  const [depositForm, setDepositForm] = useState({
    type: '',
    weight: 0
  });

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isValid = await validateResidentAccess(tempHouseId, pinInput);
    if (isValid) {
      handleSetHouse(tempHouseId);
      setIsPinModalOpen(false);
      setPinInput('');
      setPinError(false);
    } else {
      setPinError(true);
      setTimeout(() => setPinError(false), 2000);
    }
  };

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const selectedPrice = prices.find(p => p.type === depositForm.type);
      if (!selectedPrice) return;

      await addWasteDepositToDb({
        houseId: selectedHouseId,
        type: depositForm.type,
        weight: depositForm.weight,
        pricePerUnit: selectedPrice.pricePerUnit,
        totalValue: depositForm.weight * selectedPrice.pricePerUnit,
        status: 'Pending',
        date: new Date().toISOString()
      });

      setIsDepositModalOpen(false);
      setDepositForm({ type: '', weight: 0 });
      toast.success('Setoran berhasil diajukan!', {
        description: 'Silakan serahkan sampah ke petugas untuk dikonfirmasi.'
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, "wasteDeposits");
      toast.error('Gagal mengajukan setoran.');
    }
  };

  const handleRedeemSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (redeemAmount <= 0) {
      toast.error('Masukkan jumlah nominal yang valid.');
      return;
    }
    if (redeemAmount > (balance?.totalBalance || 0)) {
      toast.error('Saldo tabungan Anda tidak mencukupi.');
      return;
    }

    const currentHouse = houses.find(h => h.id === selectedHouseId);
    const houseName = currentHouse ? `Blok ${currentHouse.block}-${currentHouse.number} (${currentHouse.headOfFamily})` : selectedHouseId;
    const message = `Halo Bendahara RT 02,%0ASaya dari *${houseName}* ingin mengajukan penukaran saldo Bank Sampah sebesar *Rp ${redeemAmount.toLocaleString()}* untuk keperluan *${redeemType}*. Mohon proses pengajuan ini. Terima kasih!`;
    
    window.open(`https://wa.me/?text=${message}`, '_blank', 'noopener,noreferrer');
    setIsRedeemModalOpen(false);
    toast.success('Permintaan penukaran telah dibuat.', {
      description: 'Dialihkan ke WhatsApp Bendahara RT...'
    });
  };

  const handleSetHouse = (id: string) => {
    setSelectedHouseId(id);
    localStorage.setItem('resident_house_id', id);
  };

  // Compute Leaderboard Eco Champions
  const leaderboardData = React.useMemo(() => {
    const houseTotals: { [houseId: string]: { weight: number; value: number } } = {};
    allDeposits
      .filter(d => d.status === 'Confirmed')
      .forEach(d => {
        if (!houseTotals[d.houseId]) {
          houseTotals[d.houseId] = { weight: 0, value: 0 };
        }
        houseTotals[d.houseId].weight += d.weight;
        houseTotals[d.houseId].value += d.totalValue;
      });

    return Object.entries(houseTotals)
      .map(([hId, data]) => {
        const h = houses.find(house => house.id === hId);
        return {
          houseId: hId,
          block: h ? `${h.block}-${h.number}` : hId,
          headOfFamily: h ? h.headOfFamily : 'Warga RT 02',
          weight: data.weight,
          value: data.value
        };
      })
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 5);
  }, [allDeposits, houses]);

  if (!selectedHouseId) {
    const sortedHouses = [...houses]
      .filter(h => h.status === 'Occupied')
      .sort((a, b) => {
        const getBlockPriority = (block: string) => {
          const b = block.toUpperCase();
          if (b >= 'C') return 0;
          return 1;
        };
        
        const pA = getBlockPriority(a.block);
        const pB = getBlockPriority(b.block);
        
        if (pA !== pB) return pA - pB;
        if (a.block !== b.block) return a.block.localeCompare(b.block, undefined, { numeric: true });
        return (a.number || '').localeCompare(b.number || '', undefined, { numeric: true });
      });

    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
        <motion.div 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-white border border-slate-200/80 rounded-[2.5rem] p-8 sm:p-10 shadow-xl shadow-2xs text-center"
        >
          <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-3xl flex items-center justify-center mx-auto mb-5 border border-emerald-100">
            <Package size={32} />
          </div>

          <span className="px-3 py-1 bg-emerald-50 text-emerald-700 rounded-full text-[10px] font-semibold uppercase tracking-widest border border-emerald-100/80 mb-3 inline-block">
            Bank Sampah RT 02
          </span>

          <h2 className="text-2xl font-semibold text-slate-900 tracking-tight mb-2">Pilih Nomor Rumah</h2>
          <p className="text-slate-500 text-xs sm:text-sm font-medium mb-8 leading-relaxed">
            Silakan pilih nomor rumah Anda untuk melihat saldo tabungan, riwayat setoran, dan katalog harga.
          </p>

          <div className="space-y-4">
            <select 
              className="w-full px-5 py-4 bg-slate-50 border border-slate-200/80 rounded-2xl text-xs sm:text-sm font-bold text-slate-800 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-colors"
              value={tempHouseId}
              onChange={(e) => {
                setTempHouseId(e.target.value);
                if (e.target.value) setIsPinModalOpen(true);
              }}
            >
              <option value="" className="text-slate-400">Pilih Nomor Rumah Warga...</option>
              {sortedHouses.map(h => (
                <option key={h.id} value={h.id}>
                  Blok {h.block}-{h.number} • {h.headOfFamily}
                </option>
              ))}
            </select>
            
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
              Akses akan otomatis tersimpan aman di browser Anda
            </p>
          </div>

          {/* PIN Verification Modal */}
          <Modal isOpen={isPinModalOpen} onClose={() => {
            setIsPinModalOpen(false);
            setTempHouseId('');
            setPinInput('');
          }} title="Verifikasi PIN Akses" variant="popup">
            <form onSubmit={handlePinSubmit} className="space-y-6">
              <div className="text-center">
                <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto mb-3 border border-emerald-100">
                  <Shield size={28} />
                </div>
                <h3 className="text-lg font-semibold text-slate-900">Masukkan PIN Rumah</h3>
                <p className="text-xs text-slate-500 font-medium mt-1">
                  Otorisasi untuk <span className="font-semibold text-emerald-600">Blok {houses.find(h => h.id === tempHouseId)?.block}-{houses.find(h => h.id === tempHouseId)?.number}</span>
                </p>
              </div>

              <div>
                <input 
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  required
                  autoFocus
                  className={`w-full px-6 py-4 bg-slate-50 border ${pinError ? 'border-rose-500 ring-4 ring-rose-500/10' : 'border-slate-200 focus:bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10'} rounded-2xl text-center text-2xl font-semibold tracking-[0.8em] text-slate-800 outline-none transition-colors`}
                  value={pinInput}
                  onChange={e => setPinInput(e.target.value)}
                  placeholder="••••••"
                />
                {pinError && (
                  <p className="text-center text-rose-500 text-[10px] font-bold uppercase tracking-widest mt-2">
                    PIN yang Anda masukkan tidak tepat
                  </p>
                )}
              </div>

              <Button type="submit" className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold uppercase text-xs tracking-wider rounded-2xl shadow-lg shadow-2xs">
                Verifikasi & Lanjutkan
              </Button>
            </form>
          </Modal>
        </motion.div>
      </div>
    );
  }

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.08 } }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    visible: { opacity: 1, y: 0 }
  };

  const totalWeight = deposits
    .filter(d => d.status === 'Confirmed')
    .reduce((acc, curr) => acc + curr.weight, 0);

  const getHouseLabel = (id: string) => {
    const house = houses.find(h => h.id === id);
    return house ? `${house.block}-${house.number}` : id;
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-10 mb-24 space-y-10">
      {/* Apple-style Ultra-Modern Hero Banner */}
      <div className="relative bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 text-white rounded-[2.5rem] p-8 md:p-12 shadow-2xl border border-slate-800/80 overflow-hidden">
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-emerald-500/20 rounded-full blur-[100px] pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-teal-500/20 rounded-full blur-[100px] pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-8">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="px-3.5 py-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full text-[10px] font-mono font-semibold uppercase tracking-widest backdrop-blur-md">
                Bank Sampah RT 02
              </span>
              <span className="px-3.5 py-1 bg-slate-800/80 text-slate-300 border border-slate-700/60 rounded-full text-[10px] font-mono font-semibold uppercase tracking-widest">
                BLOK {getHouseLabel(selectedHouseId)}
              </span>
            </div>
            
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-white">
              Tabungan Sampah Warga
            </h2>
            <p className="text-slate-400 text-xs sm:text-sm font-medium max-w-xl leading-relaxed">
              Konversikan sampah anorganik menjadi saldo bernilai ekonomi secara real-time untuk iuran bulanan & lingkungan bersih.
            </p>
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto">
            <button 
              onClick={() => {
                setSelectedHouseId('');
                localStorage.removeItem('resident_house_id');
                localStorage.removeItem('resident_name');
                localStorage.removeItem('resident_location');
                sessionStorage.removeItem('resident_house_id');
                sessionStorage.removeItem('resident_name');
                sessionStorage.removeItem('resident_location');
                toast.info('Sesi hunian Bank Sampah telah dibersihkan.');
              }}
              className="flex-1 md:flex-none px-5 py-3.5 bg-slate-800/80 hover:bg-slate-800 text-slate-300 border border-slate-700/80 rounded-2xl text-xs font-semibold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 backdrop-blur-md"
            >
              <ArrowLeft size={14} /> Ganti Rumah
            </button>
            <Button onClick={() => setIsDepositModalOpen(true)} className="flex-1 md:flex-none bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-semibold shadow-xl shadow-2xs py-3.5 px-6 rounded-2xl uppercase tracking-wider text-xs border border-emerald-400/30">
              <Package size={16} className="mr-2 stroke-[2.5]" /> Setorkan Sampah
            </Button>
          </div>
        </div>
      </div>

      {/* Banner Operational Schedule Status */}
      <div className="bg-emerald-950 text-white rounded-3xl p-4 sm:p-5 border border-emerald-800/80 shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 rounded-full bg-emerald-400 shrink-0" />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-semibold text-emerald-400 uppercase tracking-widest">Jadwal Penimbangan Aktif</span>
              <span className="px-2 py-0.5 bg-emerald-900 text-emerald-300 rounded text-[9px] font-mono font-bold">POS RONDA RT 02</span>
            </div>
            <p className="text-xs text-slate-300 font-medium mt-0.5">
              Setiap hari Sabtu Pagi Pukul <span className="font-bold text-white">08:00 - 11:00 WIB</span>. Petugas siap melayani di Pos Ronda.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono font-bold text-emerald-300 bg-emerald-900/60 px-3 py-1.5 rounded-xl border border-emerald-800 shrink-0">
          <Clock size={14} /> Jam Layanan: 08:00 - 11:00 WIB
        </div>
      </div>

      {/* Floating Segmented Control */}
      <div className="flex items-center gap-1.5 bg-slate-200/50 backdrop-blur-md p-1.5 rounded-2xl border border-slate-300/40 w-full sm:w-fit overflow-x-auto no-scrollbar shadow-inner">
        {[
          { id: 'overview', label: 'Ringkasan Saldo', icon: Wallet },
          { id: 'history', label: 'Riwayat Setoran', icon: History },
          { id: 'prices', label: 'Katalog Harga', icon: DollarSign },
          { id: 'leaderboard', label: 'Top Eco Champions', icon: Trophy }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors whitespace-nowrap ${
              activeTab === tab.id 
              ? 'bg-white text-emerald-700 shadow-md shadow-2xs border border-slate-200/80' 
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/40'
            }`}
          >
            <tab.icon size={16} className={activeTab === tab.id ? 'text-emerald-600' : 'text-slate-400'} />
            {tab.label}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'overview' && (
          <motion.div 
            key="overview"
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="space-y-8"
          >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Luxury Glass Balance Card */}
              <div className="lg:col-span-2 bg-gradient-to-br from-emerald-600 via-teal-700 to-emerald-800 rounded-[2.5rem] p-8 md:p-10 text-white shadow-2xl shadow-2xs border border-emerald-400/20 flex flex-col justify-between relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full blur-3xl pointer-events-none group-hover:scale-125 transition-transform duration-700" />

                <div className="flex justify-between items-start mb-8 relative z-10">
                  <div className="flex items-center gap-3.5">
                    <div className="p-3.5 bg-white/15 backdrop-blur-md rounded-2xl border border-white/20">
                      <Wallet size={26} />
                    </div>
                    <div>
                      <span className="text-[10px] font-mono font-semibold uppercase tracking-widest text-emerald-200 block">TOTAL SALDO AKTIF</span>
                      <p className="text-xs text-white/80 font-medium">Bisa dicarikan atau digunakan iuran</p>
                    </div>
                  </div>
                  <span className="px-3.5 py-1.5 bg-white/15 backdrop-blur-md border border-white/20 rounded-full text-[9px] font-mono font-semibold uppercase tracking-widest text-white">
                    ✓ TERDEDIKASI
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-6 relative z-10">
                  <div>
                    <h3 className="text-4xl sm:text-6xl font-semibold tracking-tight text-white mb-2">
                      Rp {(balance?.totalBalance || 0).toLocaleString()}
                    </h3>
                    <p className="text-xs font-mono text-emerald-100/80">
                      Pembaruan terakhir: {balance ? new Date(balance.lastUpdated).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '-'}
                    </p>
                  </div>

                  <button 
                    onClick={() => {
                      setRedeemAmount(balance?.totalBalance || 0);
                      setIsRedeemModalOpen(true);
                    }}
                    className="px-6 py-3.5 bg-white text-emerald-900 hover:bg-emerald-50 rounded-2xl text-xs font-semibold uppercase tracking-wider transition-colors shadow-xl flex items-center gap-2 shrink-0 border border-white/40"
                  >
                    <Send size={15} /> Gunakan Saldo
                  </button>
                </div>
              </div>

              {/* High-End Sub Metrics */}
              <div className="grid grid-cols-2 lg:grid-cols-1 gap-4">
                <div className="bg-white border border-slate-200/80 p-6 rounded-[2rem] shadow-sm hover:shadow-md transition-shadow flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-mono font-semibold text-slate-400 uppercase tracking-widest mb-1">TOTAL TERKUMPUL</p>
                    <p className="text-2xl font-semibold text-slate-900">{totalWeight.toFixed(1)} <span className="text-xs font-bold text-slate-400">kg</span></p>
                    <p className="text-[10px] text-emerald-600 font-bold mt-1">✓ Terverifikasi</p>
                  </div>
                  <div className="p-4 bg-emerald-50 text-emerald-600 rounded-2xl border border-emerald-100">
                    <Package size={26} />
                  </div>
                </div>

                <div className="bg-white border border-slate-200/80 p-6 rounded-[2rem] shadow-sm hover:shadow-md transition-shadow flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-mono font-semibold text-slate-400 uppercase tracking-widest mb-1">TOTAL AKTIVITAS</p>
                    <p className="text-2xl font-semibold text-slate-900">{deposits.length} <span className="text-xs font-bold text-slate-400">Kali</span></p>
                    <p className="text-[10px] text-indigo-600 font-bold mt-1">Sesi Penyetoran</p>
                  </div>
                  <div className="p-4 bg-indigo-50 text-indigo-600 rounded-2xl border border-indigo-100">
                    <TrendingUp size={26} />
                  </div>
                </div>
              </div>
            </div>

            {/* Eco Education Guide Minimal */}
            <div className="bg-emerald-50/50 border border-emerald-100 rounded-[2.5rem] p-8 shadow-sm">
              <div className="flex items-center gap-3 mb-6 pb-4 border-b border-emerald-200/60">
                <div className="p-3 bg-emerald-600 text-white rounded-2xl shadow-md">
                  <Info size={22} />
                </div>
                <div>
                  <h4 className="font-semibold text-slate-900 text-lg tracking-tight">Panduan Cepat Pemilahan Sampah</h4>
                  <p className="text-xs text-slate-500 font-medium">Tips agar nilai timbangan sampah Anda maksimal & mempercepat penimbangan</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                {[
                  { tag: 'PLASTIK PET', tips: 'Kosongkan isi cairan, bilas singkat, dan pipihkan botol.', color: 'border-blue-200 bg-blue-50/60 text-blue-800' },
                  { tag: 'KARDUS & KERTAS', tips: 'Lipat kardus hingga pipih dan ikat rapi agar hemat tempat.', color: 'border-amber-200 bg-amber-50/60 text-amber-800' },
                  { tag: 'LOGAM / KALENG', tips: 'Pastikan bebas dari sisa minyak atau bahan kimia berbahaya.', color: 'border-slate-200 bg-slate-100/60 text-slate-800' },
                  { tag: 'BOTOL KACA', tips: 'Pisahkan tutup botol dan pastikan botol utuh tidak pecah.', color: 'border-emerald-200 bg-emerald-100/60 text-emerald-800' }
                ].map((guide, idx) => (
                  <div key={idx} className={`p-4 rounded-2xl border ${guide.color} space-y-1.5`}>
                    <span className="text-[9px] font-mono font-semibold uppercase tracking-widest">{guide.tag}</span>
                    <p className="text-xs font-medium leading-relaxed opacity-90">{guide.tips}</p>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'leaderboard' && (
          <motion.div 
            key="leaderboard"
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="space-y-6"
          >
            <div className="bg-white border border-slate-200/80 rounded-[2.5rem] p-6 sm:p-8 shadow-sm">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-3 bg-amber-50 text-amber-600 rounded-2xl border border-amber-100">
                  <Trophy size={24} />
                </div>
                <div>
                  <h4 className="font-semibold text-slate-900 text-lg">Podium Warga Peduli Lingkungan (Top 5)</h4>
                  <p className="text-xs text-slate-500 font-medium">Peringkat warga paling aktif dan paling banyak menyetorkan sampah di RT 02</p>
                </div>
              </div>

              <div className="space-y-3">
                {leaderboardData.map((item, idx) => {
                  const rankColors = [
                    'bg-amber-100 text-amber-800 border-amber-300',
                    'bg-slate-200 text-slate-800 border-slate-300',
                    'bg-amber-700/20 text-amber-900 border-amber-700/30',
                    'bg-slate-100 text-slate-700 border-slate-200',
                    'bg-slate-100 text-slate-700 border-slate-200'
                  ];
                  return (
                    <motion.div 
                      key={item.houseId} 
                      variants={itemVariants}
                      className="p-4 bg-slate-50/70 rounded-2xl border border-slate-200/70 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-4">
                        <div className={`w-9 h-9 rounded-xl border flex items-center justify-center font-semibold text-xs shrink-0 ${rankColors[idx]}`}>
                          #{idx + 1}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900 text-sm">Blok {item.block} • {item.headOfFamily}</p>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Hasil: Rp {item.value.toLocaleString()}</p>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-xs font-semibold">
                          {item.weight.toFixed(1)} kg
                        </span>
                      </div>
                    </motion.div>
                  );
                })}

                {leaderboardData.length === 0 && (
                  <p className="text-center py-8 text-xs text-slate-400 font-bold">Belum ada data akumulasi peringkat.</p>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'history' && (
          <motion.div 
            key="history"
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="space-y-3"
          >
            {deposits.length > 0 ? (
              deposits.map((deposit) => (
                <motion.div 
                  key={deposit.id} 
                  variants={itemVariants}
                  className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:border-emerald-300 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <div className={`p-3.5 rounded-2xl border ${
                      deposit.status === 'Confirmed' 
                        ? 'bg-emerald-50 text-emerald-600 border-emerald-100' 
                        : 'bg-amber-50 text-amber-600 border-amber-100'
                    }`}>
                      <Package size={22} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-0.5">
                        <h4 className="font-semibold text-slate-900 text-sm">{deposit.type}</h4>
                        <span className={`px-2 py-0.5 rounded-md text-[8px] font-semibold uppercase tracking-widest ${
                          deposit.status === 'Confirmed' 
                            ? 'bg-emerald-100 text-emerald-700' 
                            : 'bg-amber-100 text-amber-700'
                        }`}>
                          {deposit.status === 'Confirmed' ? 'Selesai' : 'Menunggu Ditingbang'}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        <span className="flex items-center gap-1"><Calendar size={12} /> {new Date(deposit.date).toLocaleDateString('id-ID')}</span>
                        <span className="flex items-center gap-1"><TrendingUp size={12} /> {deposit.weight} kg</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-left sm:text-right border-t sm:border-t-0 border-slate-100 pt-2 sm:pt-0 w-full sm:w-auto">
                    <p className="text-base font-semibold text-emerald-600 mb-0.5">
                      + Rp {deposit.totalValue.toLocaleString()}
                    </p>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      @ Rp {deposit.pricePerUnit.toLocaleString()}/kg
                    </p>
                  </div>
                </motion.div>
              ))
            ) : (
              <div className="py-16 text-center bg-white rounded-[2.5rem] border border-slate-200/80">
                <div className="w-16 h-16 bg-slate-50 text-slate-300 rounded-3xl flex items-center justify-center mx-auto mb-3 border border-slate-100">
                  <History size={32} />
                </div>
                <h4 className="text-base font-semibold text-slate-800 mb-1">Belum Ada Riwayat Setoran</h4>
                <p className="text-xs text-slate-400 max-w-xs mx-auto">
                  Setorkan sampah anorganik Anda ke petugas Bank Sampah RT 02 untuk mulai mencatat riwayat.
                </p>
              </div>
            )}
          </motion.div>
        )}

        {activeTab === 'prices' && (
          <motion.div 
            key="prices"
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {prices.map((price) => (
                <motion.div 
                  key={price.id} 
                  variants={itemVariants}
                  className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between hover:border-emerald-300 transition-colors"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl border border-emerald-100">
                      <DollarSign size={20} />
                    </div>
                    <div>
                      <h4 className="font-semibold text-slate-900 text-sm">{price.type}</h4>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Satuan: {price.unit}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-semibold text-slate-900">Rp {price.pricePerUnit.toLocaleString()}</p>
                    <p className="text-[9px] font-bold text-emerald-600 uppercase tracking-widest">Per {price.unit}</p>
                  </div>
                </motion.div>
              ))}
            </div>

            <div className="p-5 bg-amber-50/60 border border-amber-200/60 rounded-2xl flex items-start gap-3">
              <AlertCircle className="text-amber-500 mt-0.5 shrink-0" size={20} />
              <div>
                <h4 className="text-xs font-semibold text-amber-800 uppercase mb-0.5">Syarat Penimbangan Sampah</h4>
                <p className="text-xs text-amber-700 font-medium leading-relaxed">
                  Harga sampah mengikuti patokan pasar pengepul. Sampah yang disetorkan harus dalam kondisi bersih dan telah terpilah sesuai jenisnya.
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Gunakan / Tarik Saldo */}
      <Modal isOpen={isRedeemModalOpen} onClose={() => setIsRedeemModalOpen(false)} title="Pengajuan Penukaran Saldo">
        <form onSubmit={handleRedeemSubmit} className="space-y-4">
          <div>
            <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-1.5 pl-1">Keperluan Penukaran</label>
            <select 
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-colors"
              value={redeemType}
              onChange={e => setRedeemType(e.target.value as any)}
            >
              <option value="Iuran">Potong Iuran Bulanan RT</option>
              <option value="Tunai">Pencairan Tunai</option>
              <option value="UMKM">Voucher Belanja UMKM Warga</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-1.5 pl-1">Nominal (Rp)</label>
            <input 
              type="number" 
              required
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-colors"
              value={redeemAmount || ''}
              onChange={e => setRedeemAmount(parseInt(e.target.value) || 0)}
              placeholder="0"
            />
            <p className="text-[10px] text-slate-400 font-medium mt-1">Saldo Maksimal: Rp {(balance?.totalBalance || 0).toLocaleString()}</p>
          </div>

          <Button type="submit" className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold uppercase text-xs tracking-wider rounded-xl shadow-lg shadow-2xs mt-2 flex items-center justify-center gap-2">
            <Send size={14} /> Ajukan via WhatsApp Bendahara
          </Button>
        </form>
      </Modal>

      {/* Modal Ajukan Setoran Sampah */}
      <Modal isOpen={isDepositModalOpen} onClose={() => setIsDepositModalOpen(false)} title="Setorkan Sampah Anorganik">
        <form onSubmit={handleDepositSubmit} className="space-y-4">
          <div>
            <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-1.5 pl-1">Pilih Jenis Sampah</label>
            <select 
              required
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-colors"
              value={depositForm.type}
              onChange={e => setDepositForm({...depositForm, type: e.target.value})}
            >
              <option value="">-- Pilih Kategori --</option>
              {prices.map(p => (
                <option key={p.id} value={p.type}>{p.type} (Rp {p.pricePerUnit.toLocaleString()}/{p.unit})</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-1.5 pl-1">Estimasi Berat (kg)</label>
            <input 
              type="number" 
              step="0.1"
              required
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-colors"
              value={depositForm.weight || ''}
              onChange={e => setDepositForm({...depositForm, weight: parseFloat(e.target.value) || 0})}
              placeholder="0.0"
            />
          </div>

          <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100">
            <div className="flex justify-between items-center mb-1">
              <span className="text-[9px] font-semibold text-emerald-700 uppercase tracking-widest">Estimasi Hasil</span>
              <span className="text-lg font-semibold text-emerald-700">
                Rp {((prices.find(p => p.type === depositForm.type)?.pricePerUnit || 0) * depositForm.weight).toLocaleString()}
              </span>
            </div>
            <p className="text-[10px] text-emerald-600 font-medium italic">* Nilai tepat akan ditentukan saat penimbangan fisik oleh petugas.</p>
          </div>

          <Button type="submit" className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold uppercase text-xs tracking-wider rounded-xl shadow-lg shadow-2xs mt-2">
            Ajukan Setoran Sekarang
          </Button>
        </form>
      </Modal>
    </div>
  );
};
