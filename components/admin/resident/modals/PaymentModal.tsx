import React, { useState, useMemo } from 'react';
import { Modal } from '../../../ui/Modal';
import {
  Home, Activity, Users, User, Phone, DollarSign, CheckCircle, ChevronRight, X, UserPlus,
  CreditCard, AlertCircle, Calendar, FileText, Shield, Send, History, Edit2, Heart, ShieldCheck,
  Bike, Car, CheckCircle2, Droplets, Trash2, ArrowRight, Wallet, QrCode, Building2, Receipt,
  Sparkles, RefreshCw, AlertTriangle, BadgeCheck, Clock, Check, Info, Calculator, MessageSquare, Store
} from 'lucide-react';
import { House } from '../../../../types';
import { useFinancial } from '../../../../context/FinancialContext';
import { generateMonthOptions, isMonthMatch, INDONESIAN_MONTHS } from '../../../../src/utils/dateUtils';
import { DEFAULT_SAMPAH_TIERS, getHouseWasteTier, getHouseWasteFee, WATER_PROVIDER_NAME, WATER_MANAGED_BY } from '../../../../constants';
import { toast } from 'sonner';
import { getWhatsAppLink, isValidWhatsAppNumber, openWhatsApp } from '../../../../services/whatsappService';
interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  payHouse: House | null;
  payType: 'Air' | 'Sampah' | 'Both';
  setPayType: (type: 'Air' | 'Sampah' | 'Both') => void;
  payAmount: string;
  setPayAmount: (amount: string) => void;
  payDate: string;
  setPayDate: (date: string) => void;
  targetMonths: string[];
  setTargetMonths: (months: string[]) => void;
  payNotes: string;
  setPayNotes: (notes: string) => void;
  payerName: string;
  setPayerName: (name: string) => void;
  handleSavePayment: (e: React.FormEvent) => void;
  getIndonesianMonthYear: (date: Date) => string;
}

// Helper to convert "Month Year" string to numeric sort key (year * 12 + monthIndex)
const getMonthSortKey = (monthStr: string): number => {
  if (!monthStr) return 0;
  const parts = monthStr.trim().split(' ');
  if (parts.length >= 2) {
    const monthName = parts[0].toLowerCase();
    const year = parseInt(parts[1], 10) || 2026;
    const monthIdx = INDONESIAN_MONTHS.findIndex(m => m.toLowerCase() === monthName);
    if (monthIdx !== -1) {
      return year * 12 + monthIdx;
    }
  }
  return 0;
};

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  payHouse,
  payType,
  setPayType,
  payAmount,
  setPayAmount,
  payDate,
  setPayDate,
  targetMonths,
  setTargetMonths,
  payNotes,
  setPayNotes,
  payerName,
  setPayerName,
  handleSavePayment,
  getIndonesianMonthYear
}) => {
  const { getArrearsForHouse, settings } = useFinancial();

  // Modern payment administration state
  const [paymentMethod, setPaymentMethod] = useState<'Tunai' | 'Transfer Bank' | 'QRIS' | 'Saldo Kas'>('Tunai');
  const [bankName, setBankName] = useState('BRI');
  const [refNumber, setRefNumber] = useState('');
  const [cashGiven, setCashGiven] = useState('');
  const [monthFilterTab, setMonthFilterTab] = useState<'all' | 'arrears' | 'forward'>('all');
  const [showManualAdd, setShowManualAdd] = useState(false);
  const [manualMonthSelect, setManualMonthSelect] = useState('');
  const [sendWaReceipt, setSendWaReceipt] = useState(true);

  if (!payHouse) return null;

  // Auto-detect tier based on PKH status or job category
  const detectedTier = useMemo(() => getHouseWasteTier(payHouse), [payHouse]);
  const [wasteTier, setWasteTier] = useState<'Umum' | 'PKH' | 'PNS'>(detectedTier);

  React.useEffect(() => {
    if (payHouse) {
      setWasteTier(getHouseWasteTier(payHouse));
    }
  }, [payHouse]);

  const currentMonthStr = getIndonesianMonthYear(new Date());
  const arrears = getArrearsForHouse(payHouse);

  // Tarif Retribusi Sampah TPS3R Mandiri Huntap Tondo 2 (Aturan Kota Palu)
  const customTiers = settings?.sampahTiers || DEFAULT_SAMPAH_TIERS;
  const currentWasteFee = wasteTier === 'PKH' 
    ? (customTiers.pkh || 10000) 
    : wasteTier === 'PNS' 
      ? (customTiers.pns || 35000) 
      : (customTiers.umum || 20000);

  // Pengelolaan Air Bersih kini resmi oleh PDAM Kota Palu (skema titip tagihan atau meteran PDAM)
  const airFee = settings?.airFee || 0; 
  const unitFee = payType === 'Air' 
    ? (airFee || 35000) 
    : payType === 'Sampah' 
      ? currentWasteFee 
      : (currentWasteFee + (airFee || 0));

  // Generate candidate months (arrears + current month + next 11 future months)
  const allCandidateMonths = useMemo(() => {
    const set = new Set<string>();
    arrears.forEach(m => set.add(m));
    set.add(currentMonthStr);
    for (let i = 1; i <= 11; i++) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() + i);
      set.add(getIndonesianMonthYear(d));
    }
    return Array.from(set).sort((a, b) => getMonthSortKey(a) - getMonthSortKey(b));
  }, [arrears, currentMonthStr]);

  // Synchronize months and amount
  const updateMonths = (
    newMonths: string[], 
    currentType: 'Air' | 'Sampah' | 'Both' = payType,
    currentTier: 'Umum' | 'PKH' | 'PNS' = wasteTier
  ) => {
    const sorted = [...newMonths].sort((a, b) => getMonthSortKey(a) - getMonthSortKey(b));
    const tierFee = currentTier === 'PKH' 
      ? (customTiers.pkh || 10000) 
      : currentTier === 'PNS' 
        ? (customTiers.pns || 35000) 
        : (customTiers.umum || 20000);
    const fee = currentType === 'Air' 
      ? (airFee || 35000) 
      : currentType === 'Sampah' 
        ? tierFee 
        : (tierFee + (airFee || 0));
    setTargetMonths(sorted);
    setPayAmount((sorted.length * fee).toString());
  };

  const toggleMonth = (month: string) => {
    let updated: string[];
    if (targetMonths.some(m => isMonthMatch(m, month))) {
      updated = targetMonths.filter(m => !isMonthMatch(m, month));
    } else {
      updated = [...targetMonths, month];
    }
    updateMonths(updated, payType, wasteTier);
  };

  const handlePayTypeChange = (newType: 'Air' | 'Sampah' | 'Both') => {
    setPayType(newType);
    updateMonths(targetMonths, newType, wasteTier);
  };

  const handleWasteTierChange = (newTier: 'Umum' | 'PKH' | 'PNS') => {
    setWasteTier(newTier);
    updateMonths(targetMonths, payType, newTier);
  };

  // Quick Preset Actions
  const handleSelectAllArrears = () => {
    if (arrears.length > 0) {
      updateMonths(arrears, payType, wasteTier);
      toast.info(`Memilih seluruh ${arrears.length} bulan tunggakan.`);
    } else {
      toast.info('Tidak ada tunggakan iuran lampau.');
    }
  };

  const handleSelectCurrentMonthOnly = () => {
    updateMonths([currentMonthStr], payType, wasteTier);
    toast.info(`Memilih bulan berjalan (${currentMonthStr}).`);
  };

  const handleSelectPackageMonths = (count: number) => {
    // Start from first unpaid month (or current month if all paid)
    const startIndex = allCandidateMonths.findIndex(m => arrears.includes(m) || isMonthMatch(m, currentMonthStr));
    const start = startIndex >= 0 ? startIndex : 0;
    const selected = allCandidateMonths.slice(start, start + count);
    if (selected.length < count) {
      const last = selected[selected.length - 1] || currentMonthStr;
      const lastKey = getMonthSortKey(last);
      const additional: string[] = [];
      for (let i = 1; i <= count - selected.length; i++) {
        const nextMonthIndex = (lastKey % 12) + i;
        const nextYear = Math.floor((lastKey + i) / 12);
        additional.push(`${INDONESIAN_MONTHS[nextMonthIndex % 12]} ${nextYear}`);
      }
      selected.push(...additional);
    }
    updateMonths(selected, payType, wasteTier);
    toast.info(`Memilih paket ${count} bulan.`);
  };

  // Calculations
  const totalSuggested = targetMonths.length * unitFee;
  const numPayAmount = parseInt(payAmount, 10) || 0;
  const numCashGiven = parseInt(cashGiven, 10) || 0;
  const cashChange = numCashGiven > numPayAmount ? numCashGiven - numPayAmount : 0;

  // Filtered month list for matrix display
  const displayedMonths = useMemo(() => {
    if (monthFilterTab === 'arrears') {
      return allCandidateMonths.filter(m => arrears.some(a => isMonthMatch(a, m)));
    }
    if (monthFilterTab === 'forward') {
      return allCandidateMonths.filter(m => !arrears.some(a => isMonthMatch(a, m)));
    }
    return allCandidateMonths;
  }, [allCandidateMonths, monthFilterTab, arrears]);

  // Send WhatsApp confirmation receipt
  const sendReceiptWhatsApp = () => {
    if (!payHouse.phone || payHouse.phone === '-') {
      toast.error('Nomor WhatsApp warga tidak terdaftar.');
      return;
    }
    let targetPhone = payHouse.phone.replace(/[^0-9]/g, '');
    if (targetPhone.startsWith('0')) targetPhone = '62' + targetPhone.substring(1);

    const typeLabel = payType === 'Both' 
      ? 'Paket Retribusi Sampah TPS3R & Air PDAM' 
      : payType === 'Air' 
        ? 'Air Bersih PDAM Kota Palu' 
        : `Retribusi Sampah TPS3R Mandiri Huntap Tondo 2 (${wasteTier})`;
    const monthsLabel = targetMonths.length > 0 ? targetMonths.join(', ') : currentMonthStr;
    const amountStr = numPayAmount.toLocaleString('id-ID');
    const dateStr = payDate ? new Date(payDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    const methodStr = paymentMethod === 'Transfer Bank' ? `Transfer Bank ${bankName}${refNumber ? ` (Ref: ${refNumber})` : ''}` : paymentMethod;

    const message = 
`*BUKTI PEMBAYARAN IURAN & RETRIBUSI RT 002*
_Kawasan Huntap Tondo 2, Kel. Tondo, Kec. Mantikulore, Kota Palu_
━━━━━━━━━━━━━━━━━━━━━
Kepada Yth:
👤 *${payerName || payHouse.headOfFamily}*
🏠 *Kavling: Blok ${payHouse.block}-${payHouse.number}*
━━━━━━━━━━━━━━━━━━━━━
Rincian Transaksi Pembayaran:
• Layanan: *${typeLabel}*
• Kategori Sampah: *TPS3R ${wasteTier} (Rp ${currentWasteFee.toLocaleString('id-ID')}/bln)*
• Status Air Bersih: *Dikelola Resmi oleh PDAM Kota Palu*
• Periode: *${monthsLabel}* (${targetMonths.length} Bulan)
• Total Biaya: *Rp ${amountStr}*
• Metode: *${methodStr}*
• Tanggal: *${dateStr}*
• Catatan: *${payNotes || 'Retribusi tervalidasi lunas'}*

Status: *LUNAS & TERCATAT RESMI DI SISTEM RT 02*
━━━━━━━━━━━━━━━━━━━━━
_Tarif retribusi sampah TPS3R mengacu pada aturan resmi Kota Palu untuk unit pengelolaan mandiri Huntap Tondo 2 (Umum Rp 20rb, PKH Rp 10rb, PNS Rp 35rb)._

_Salam Hormat,_
*Pengurus RT 002 / RW 020 Huntap Tondo 2*`;

    openWhatsApp(targetPhone, message);
  };

  const onFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (targetMonths.length === 0) {
      toast.error('Pilih minimal 1 bulan periode pembayaran.');
      return;
    }

    // Embed payment method details into notes if not yet included
    if (paymentMethod !== 'Tunai' && !payNotes.includes(paymentMethod)) {
      const methodTag = `[${paymentMethod}${paymentMethod === 'Transfer Bank' ? ` ${bankName}` : ''}${refNumber ? ` Ref:${refNumber}` : ''}]`;
      setPayNotes(payNotes ? `${methodTag} ${payNotes}` : methodTag);
    }

    handleSavePayment(e);

    if (sendWaReceipt && payHouse.phone && payHouse.phone !== '-') {
      setTimeout(() => {
        toast.success('Pembayaran sukses disimpan! Klik di bawah untuk kirim tanda terima WA ke warga:', {
          action: {
            label: 'Kirim WA',
            onClick: () => sendReceiptWhatsApp()
          },
          duration: 12000
        });
      }, 500);
    }
  };

  return (
    <Modal 
      isOpen={isOpen} 
      onClose={onClose} 
      title="Sistem Pembayaran Terpadu RT 002" 
      maxWidth="max-w-6xl"
    >
      <div className="space-y-6 py-2 text-left">
        {/* Top Resident Profile Banner */}
        <div className="bg-white rounded-3xl border border-slate-100 p-5 sm:p-6 relative overflow-hidden shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
            {/* Identity */}
            <div className="flex items-center gap-3.5 sm:gap-4">
              <div className="w-14 h-14 sm:w-16 sm:h-16 bg-[#f0f2fe] text-indigo-700 border border-indigo-100/80 rounded-2xl flex flex-col items-center justify-center font-mono shadow-xs shrink-0">
                <span className="text-[9px] font-bold text-indigo-400 uppercase tracking-wider">KAVLING</span>
                <span className="text-base sm:text-lg font-semibold tracking-tight leading-none mt-0.5 text-indigo-800">{payHouse.block}-{payHouse.number}</span>
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2.5 py-0.5 bg-[#f0f2fe] text-indigo-700 rounded-xl text-[9px] font-semibold uppercase tracking-wider border border-indigo-100/80 shadow-2xs">
                    {payHouse.residenceType || 'Tetap'}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-xl text-[9px] font-semibold uppercase tracking-wider border shadow-2xs ${
                    payHouse.status === 'Occupied' ? 'bg-[#e8faf0] text-[#059669] border-emerald-100' : 'bg-slate-100 text-slate-500 border-slate-200'
                  }`}>
                    {payHouse.status === 'Occupied' ? 'Dihuni' : 'Kosong'}
                  </span>
                  <span className="px-2.5 py-0.5 bg-[#e8faf0] text-[#059669] rounded-xl text-[9px] font-semibold uppercase tracking-wider border border-emerald-100 shadow-2xs">
                    ♻️ TPS3R: {wasteTier} (Rp {currentWasteFee.toLocaleString('id-ID')})
                  </span>
                  <span className="px-2.5 py-0.5 bg-[#edf7ff] text-[#0284c7] rounded-xl text-[9px] font-bold uppercase tracking-wider border border-sky-100 shadow-2xs">💧 PDAM Palu
                  </span>
                  {payHouse.pbbStatus && (
                    <span className={`px-2.5 py-0.5 rounded-xl text-[9px] font-bold uppercase tracking-wider border shadow-2xs ${
                      payHouse.pbbStatus === 'Sudah Diambil' ? 'bg-[#edf7ff] text-[#0284c7] border-sky-100' : 'bg-[#fff4eb] text-[#ea580c] border-amber-100'
                    }`}>
                      SPPT PBB: {payHouse.pbbStatus}
                    </span>
                  )}
                </div>
                <h3 className="text-base sm:text-lg font-semibold text-slate-800 truncate flex items-center gap-1.5 tracking-tight">
                  {payHouse.headOfFamily || (payHouse.ownerName ? `Hunian: ${payHouse.ownerName}` : 'Rumah Kosong')}
                  {payHouse.isVerified && <ShieldCheck size={16} className="text-[#059669] shrink-0" />}
                </h3>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 font-medium">
                  {payHouse.ownerName && payHouse.ownerName !== payHouse.headOfFamily && (
                    <span>Pemilik: <strong className="text-slate-700">{payHouse.ownerName}</strong></span>
                  )}
                  <span>Penghuni: <strong className="text-slate-700">{payHouse.occupants || 1} Jiwa</strong></span>
                  {payHouse.phone && payHouse.phone !== '-' && (
                    <span className="flex items-center gap-1">
                      <Phone size={11} className="text-slate-400" />
                      <strong className="text-slate-700">{payHouse.phone}</strong>
                      <button
                        type="button"
                        onClick={() => {
                          if (!openWhatsApp(payHouse.phone)) {
                            toast.error('Nomor WhatsApp warga tidak valid');
                          }
                        }}
                        className="text-[10px] text-emerald-600 hover:text-emerald-700 font-bold ml-1 inline-flex items-center gap-0.5 underline cursor-pointer"
                      >
                        <MessageSquare size={10} /> Chat WA
                      </button>
                    </span>
                  )}
                  {((payHouse.twoWheelCount || 0) + (payHouse.fourWheelCount || 0) > 0 || (payHouse.vehicleCount || 0) > 0) && (
                    <span className="text-slate-600">
                      Kendaraan: <strong className="text-amber-700">{payHouse.twoWheelCount || 0} Motor</strong> • <strong className="text-blue-700">{payHouse.fourWheelCount || 0} Mobil</strong>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Arrears Badge Card */}
            <div className={`p-4 sm:p-5 rounded-2xl border flex flex-col items-start md:items-end justify-center shrink-0 min-w-[200px] shadow-2xs ${
              arrears.length === 0 
                ? 'bg-[#e8faf0]/70 border-emerald-100 text-emerald-950' 
                : 'bg-[#fff1f2]/70 border-rose-100 text-rose-950'
            }`}>
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider mb-0.5">
                {arrears.length === 0 ? (
                  <>
                    <CheckCircle2 size={13} className="text-[#059669] stroke-[2.5]" />
                    <span className="text-[#059669]">Tervalidasi Lunas</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle size={13} className="text-[#e11d48] stroke-[2.5]" />
                    <span className="text-[#e11d48]">Tunggakan Tertagih</span>
                  </>
                )}
              </div>
              <div className="text-base sm:text-xl font-semibold tracking-tight">
                {arrears.length === 0 ? 'Nihil Tunggakan' : `${arrears.length} Bulan Lampau`}
              </div>
              <p className="text-[10px] opacity-75 font-semibold mt-0.5">
                {arrears.length === 0 
                  ? 'Siap untuk pembayaran iuran bulan berjalan / di muka' 
                  : `Estimasi Nilai: Rp ${(arrears.length * unitFee).toLocaleString('id-ID')}`}
              </p>
            </div>
          </div>
        </div>

        {/* Main 2-Column Responsive Layout */}
        <form onSubmit={onFormSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Left Column: Services & Period Selection (7 cols) */}
          <div className="lg:col-span-7 space-y-5">
            
            {/* 1. Service Type Selector */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                  <Sparkles size={14} className="text-indigo-600" />
                  1. Pilih Komponen Layanan Iuran
                </label>
                <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                  TPS3R & PDAM
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  {
                    id: 'Sampah' as const,
                    title: 'Retribusi Sampah',
                    subtitle: 'TPS3R Mandiri Huntap Tondo 2',
                    fee: currentWasteFee,
                    icon: Trash2,
                    color: 'emerald',
                    badge: `Tier ${wasteTier}`
                  },
                  {
                    id: 'Air' as const,
                    title: 'Air Bersih (PDAM)',
                    subtitle: 'Dikelola Resmi PDAM Palu',
                    fee: airFee || 35000,
                    icon: Droplets,
                    color: 'sky',
                    badge: 'PDAM Palu'
                  },
                  {
                    id: 'Both' as const,
                    title: 'Paket Terpadu',
                    subtitle: 'Sampah TPS3R + PDAM',
                    fee: currentWasteFee + (airFee || 0),
                    icon: Sparkles,
                    color: 'indigo',
                    badge: 'Terpadu'
                  }
                ].map((item) => {
                  const isSelected = payType === item.id;
                  const IconComponent = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handlePayTypeChange(item.id)}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer relative overflow-hidden flex flex-col justify-between ${
                        isSelected 
                          ? 'bg-indigo-50/80 border-indigo-600 ring-2 ring-indigo-500/20 text-slate-900 shadow-sm' 
                          : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60 text-slate-600'
                      }`}
                    >
                      {isSelected && (
                        <div className="absolute top-2 right-2 w-4 h-4 bg-indigo-600 text-white rounded-full flex items-center justify-center">
                          <Check size={10} strokeWidth={3} />
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-1.5 mb-1">
                          <IconComponent size={13} className={isSelected ? 'text-indigo-600' : 'text-slate-400'} />
                          <span className="text-xs font-semibold">{item.title}</span>
                        </div>
                        <p className="text-[10px] text-slate-500 leading-tight">{item.subtitle}</p>
                      </div>
                      <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-[8px] font-semibold uppercase text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                          {item.badge}
                        </span>
                        <span className="text-xs font-semibold text-slate-900">Rp {item.fee.toLocaleString('id-ID')}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* TPS3R Waste Tier Selector (Aturan Retribusi Sampah Kota Palu) */}
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-800 flex items-center gap-1">
                      <Trash2 size={12} className="text-emerald-600" />
                      Tarif Retribusi Sampah TPS3R (Aturan Kota Palu)
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                    {detectedTier === 'PKH' ? '⭐ Terdeteksi PKH' : detectedTier === 'PNS' ? '⭐ Terdeteksi ASN / PNS' : '⭐ Terdeteksi Warga Umum'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    {
                      tier: 'Umum' as const,
                      title: 'Warga Umum',
                      fee: customTiers.umum || 20000,
                      desc: 'Masyarakat umum, swasta, wiraswasta',
                      badge: 'Standar'
                    },
                    {
                      tier: 'PKH' as const,
                      title: 'Penerima PKH',
                      fee: customTiers.pkh || 10000,
                      desc: 'Warga prasejahtera / penerima PKH',
                      badge: 'Subsidi'
                    },
                    {
                      tier: 'PNS' as const,
                      title: 'ASN / PNS',
                      fee: customTiers.pns || 35000,
                      desc: 'Pegawai Negeri Sipil Kota Palu',
                      badge: 'Regulasi ASN'
                    }
                  ].map((item) => {
                    const isTierSelected = wasteTier === item.tier;
                    return (
                      <button
                        key={item.tier}
                        type="button"
                        onClick={() => handleWasteTierChange(item.tier)}
                        className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between ${
                          isTierSelected
                            ? 'bg-emerald-50/90 border-emerald-600 ring-2 ring-emerald-500/20 shadow-xs'
                            : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-slate-50/60'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-xs font-semibold ${isTierSelected ? 'text-emerald-950 font-bold' : 'text-slate-800'}`}>
                            {item.title}
                          </span>
                          <span className={`text-[8px] font-semibold uppercase px-1.5 py-0.2 rounded ${
                            isTierSelected ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                          }`}>
                            {item.badge}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-emerald-700 my-1">
                          Rp {item.fee.toLocaleString('id-ID')} <span className="text-[9px] font-normal text-slate-500">/ bln</span>
                        </div>
                        <p className="text-[9px] text-slate-400 leading-tight truncate">
                          {item.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* PDAM Notice Alert */}
              <div className="p-3 bg-sky-50/80 border border-sky-200/80 rounded-xl flex items-center justify-between text-xs text-sky-950">
                <div className="flex items-center gap-2">
                  <Droplets size={16} className="text-sky-600 shrink-0" />
                  <div>
                    <span className="font-bold text-[11px]">Air Bersih Dikelola Resmi oleh PDAM Kota Palu</span>
                    <p className="text-[10px] text-sky-800 leading-tight mt-0.5">
                      Pencatatan meteran mandiri dan pembayaran tagihan air mengacu pada skema resmi PDAM.
                    </p>
                  </div>
                </div>
                <span className="text-[9px] font-semibold text-sky-700 bg-white px-2 py-0.5 rounded border border-sky-200 shrink-0">
                  PDAM Palu
                </span>
              </div>
            </div>

            {/* 2. Interactive Period Selector */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-slate-100">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <Calendar size={14} className="text-indigo-600" />
                    2. Pilih Periode Pembayaran
                  </h4>
                  <p className="text-[10px] text-slate-400 font-medium mt-0.5">
                    Klik kartu bulan untuk memilih, atau gunakan tombol cepat di bawah
                  </p>
                </div>

                {targetMonths.length > 0 && (
                  <button
                    type="button"
                    onClick={() => updateMonths([])}
                    className="text-[10px] font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/70 px-2.5 py-1 rounded-lg transition-colors cursor-pointer self-start sm:self-auto"
                  >
                    ✕ Bersihkan ({targetMonths.length})
                  </button>
                )}
              </div>

              {/* Quick Preset Buttons Bar */}
              <div className="space-y-1.5">
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Pilihan Cepat:</span>
                <div className="flex flex-wrap gap-1.5">
                  {arrears.length > 0 && (
                    <button
                      type="button"
                      onClick={handleSelectAllArrears}
                      className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1"
                    >
                      <AlertTriangle size={11} /> Semua Tunggakan ({arrears.length} Bln)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSelectCurrentMonthOnly}
                    className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer"
                  >📍 Bulan Ini ({currentMonthStr.split(' ')[0]})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectPackageMonths(3)}
                    className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-[10px] font-bold transition-colors cursor-pointer"
                  >
                    ⚡ Paket 3 Bulan
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectPackageMonths(6)}
                    className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-[10px] font-bold transition-colors cursor-pointer"
                  >
                    ⚡ 6 Bulan (Semester)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectPackageMonths(12)}
                    className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-[10px] font-bold transition-colors cursor-pointer"
                  >🌟 1 Tahun (12 Bulan)
                  </button>
                </div>
              </div>

              {/* Filter Tabs */}
              <div className="flex items-center gap-1 bg-slate-100/80 p-1 rounded-xl border border-slate-200/60 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setMonthFilterTab('all')}
                  className={`flex-1 py-1.5 rounded-lg text-center transition-colors cursor-pointer ${
                    monthFilterTab === 'all' ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Semua Periode ({allCandidateMonths.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMonthFilterTab('arrears')}
                  className={`flex-1 py-1.5 rounded-lg text-center transition-colors cursor-pointer ${
                    monthFilterTab === 'arrears' ? 'bg-white text-rose-700 shadow-xs font-semibold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Tunggakan ({arrears.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMonthFilterTab('forward')}
                  className={`flex-1 py-1.5 rounded-lg text-center transition-colors cursor-pointer ${
                    monthFilterTab === 'forward' ? 'bg-white text-indigo-700 shadow-xs font-semibold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Bulan Berjalan &amp; Di Muka ({allCandidateMonths.length - arrears.length})
                </button>
              </div>

              {/* Month Cards Matrix Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5 max-h-[300px] overflow-y-auto pr-1 custom-scrollbar">
                {displayedMonths.map((month) => {
                  const isSelected = targetMonths.some(m => isMonthMatch(m, month));
                  const isArrear = arrears.some(a => isMonthMatch(a, month));
                  const isCurrent = isMonthMatch(month, currentMonthStr);

                  return (
                    <button
                      key={month}
                      type="button"
                      onClick={() => toggleMonth(month)}
                      className={`relative p-3 rounded-xl border text-left transition-colors duration-150 cursor-pointer flex flex-col justify-between gap-1.5 ${
                        isSelected 
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-2xs scale-[1.01]'
                          : isArrear 
                          ? 'bg-rose-50/70 border-rose-200/90 text-rose-950 hover:bg-rose-100/70'
                          : isCurrent 
                          ? 'bg-indigo-50/50 border-indigo-200 text-indigo-950 hover:bg-indigo-100/50'
                          : 'bg-slate-50/60 border-slate-200/80 text-slate-800 hover:bg-slate-100/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <span className={`text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                          isSelected 
                            ? 'bg-white/20 text-white' 
                            : isArrear 
                            ? 'bg-rose-100 text-rose-800' 
                            : isCurrent 
                            ? 'bg-indigo-100 text-indigo-800' 
                            : 'bg-slate-200/70 text-slate-600'
                        }`}>
                          {isArrear ? 'Tunggakan' : isCurrent ? 'Bulan Ini' : 'Di Muka'}
                        </span>
                        <div className={`w-4 h-4 rounded-full flex items-center justify-center ${
                          isSelected ? 'bg-white text-indigo-600' : 'border border-slate-300'
                        }`}>
                          {isSelected && <Check size={10} strokeWidth={3} />}
                        </div>
                      </div>

                      <div>
                        <p className={`text-xs font-semibold truncate leading-tight ${isSelected ? 'text-white' : 'text-slate-900'}`}>
                          {month}
                        </p>
                        <p className={`text-[10px] font-bold mt-0.5 ${isSelected ? 'text-white/80' : 'text-indigo-700'}`}>
                          Rp {unitFee.toLocaleString('id-ID')}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Manual Month Addition Toggle */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => setShowManualAdd(!showManualAdd)}
                  className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
                >
                  <span>{showManualAdd ? '▲ Sembunyikan Pemilih Manual' : '▼ Tambah Bulan Spesifik Lainnya'}</span>
                </button>
                <span className="text-[10px] font-semibold text-slate-500">
                  {targetMonths.length} Bulan Terpilih
                </span>
              </div>

              {showManualAdd && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center gap-2">
                  <select
                    className="flex-1 bg-white p-2 rounded-lg text-xs font-bold text-slate-700 border border-slate-200 outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                    value={manualMonthSelect}
                    onChange={(e) => setManualMonthSelect(e.target.value)}
                  >
                    <option value="">Pilih bulan dari daftar sistem...</option>
                    {generateMonthOptions(24, 48).map((m: string) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!manualMonthSelect}
                    onClick={() => {
                      if (manualMonthSelect) {
                        toggleMonth(manualMonthSelect);
                        setManualMonthSelect('');
                        toast.success(`Bulan ${manualMonthSelect} ditambahkan ke pilihan.`);
                      }
                    }}
                    className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    + Tambah
                  </button>
                </div>
              )}
            </div>

          </div>

          {/* Right Column: Invoice Summary, Payment Details & Submission (5 cols) */}
          <div className="lg:col-span-5 space-y-5">
            
            {/* Invoice & Calculation Card */}
            <div className="bg-slate-900 text-white p-5 rounded-2xl border border-slate-800 shadow-xl space-y-4 relative overflow-hidden">
              
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 bg-indigo-600 rounded-lg flex items-center justify-center text-white">
                    <Receipt size={14} />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider">Ringkasan Tagihan</h4>
                    <p className="text-[9px] text-white/50 font-bold uppercase tracking-widest">Kwitansi Transaksi RT 02</p>
                  </div>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 bg-indigo-500/20 text-indigo-300 rounded-md border border-indigo-400/30">
                  {targetMonths.length} Bulan
                </span>
              </div>

              {/* Itemized Calculation */}
              <div className="space-y-2 text-xs">
                {(payType === 'Both' || payType === 'Sampah') && (
                  <div className="flex items-center justify-between text-white/80">
                    <span className="flex items-center gap-1.5 text-[11px]">
                      <Trash2 size={12} className="text-emerald-400" /> Retribusi TPS3R ({wasteTier}) • {targetMonths.length} bln
                    </span>
                    <span className="font-bold text-white">
                      Rp {(targetMonths.length * currentWasteFee).toLocaleString('id-ID')}
                    </span>
                  </div>
                )}

                {(payType === 'Both' || payType === 'Air') && (
                  <div className="flex items-center justify-between text-white/80">
                    <span className="flex items-center gap-1.5 text-[11px]">
                      <Droplets size={12} className="text-sky-400" /> Air Bersih PDAM • {targetMonths.length} bln
                    </span>
                    <span className="font-bold text-white">
                      Rp {(targetMonths.length * airFee).toLocaleString('id-ID')}
                    </span>
                  </div>
                )}

                <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                  <span className="text-white/60 font-bold uppercase tracking-wider text-[10px]">Total Tagihan</span>
                  <span className="text-sm font-semibold text-emerald-400">
                    Rp {totalSuggested.toLocaleString('id-ID')}
                  </span>
                </div>

                <div className="p-2.5 bg-white/5 rounded-xl border border-white/10 text-[9px] text-white/70 space-y-0.5">
                  <p className="flex items-center gap-1 font-bold text-white/90">
                    <ShieldCheck size={11} className="text-emerald-400" />
                    Aturan Retribusi Sampah Kota Palu (TPS3R Huntap 2)
                  </p>
                  <p className="leading-relaxed opacity-80">
                    Kategori {wasteTier}: Rp {currentWasteFee.toLocaleString('id-ID')}/bln. Utilitas air bersih dikelola langsung oleh PDAM Kota Palu.
                  </p>
                </div>
              </div>

              {/* Editable Actual Payment Amount */}
              <div className="pt-2 border-t border-white/10 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold text-white/60 uppercase tracking-wider">
                    Nominal Disetor (Rp)
                  </label>
                  {numPayAmount !== totalSuggested && (
                    <button
                      type="button"
                      onClick={() => setPayAmount(totalSuggested.toString())}
                      className="text-[9px] font-bold text-indigo-400 hover:text-indigo-300 underline cursor-pointer"
                    >
                      Gunakan Total Pas
                    </button>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40 font-bold text-sm">Rp</span>
                  <input
                    type="number"
                    min={0}
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-white/10 border border-white/20 rounded-xl text-lg font-semibold text-white outline-none focus:ring-2 focus:ring-indigo-400 transition-colors font-mono"
                  />
                </div>
              </div>

              {/* Payment Method Selector */}
              <div className="pt-2 border-t border-white/10 space-y-2">
                <label className="text-[10px] font-bold text-white/60 uppercase tracking-wider block">
                  Metode Pembayaran
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'Tunai' as const, label: '💵 Tunai (Cash)' },
                    { id: 'Transfer Bank' as const, label: '🏦 Transfer Bank' },
                    { id: 'QRIS' as const, label: '📱 QRIS' },
                    { id: 'Saldo Kas' as const, label: '🪙 Saldo Kas RT' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id)}
                      className={`p-2 rounded-xl text-[11px] font-bold text-left transition-colors border cursor-pointer ${
                        paymentMethod === m.id
                          ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                          : 'bg-white/5 text-white/70 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {/* Sub-inputs for Transfer Bank */}
                {paymentMethod === 'Transfer Bank' && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <label className="text-[9px] font-bold text-white/50 uppercase block mb-1">Bank Tujuan</label>
                      <select
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        className="w-full p-2 bg-white/10 border border-white/20 rounded-lg text-xs font-bold text-white outline-none focus:ring-1 focus:ring-indigo-400 cursor-pointer"
                      >
                        <option value="BRI" className="bg-slate-900">Bank BRI</option>
                        <option value="BCA" className="bg-slate-900">Bank BCA</option>
                        <option value="Mandiri" className="bg-slate-900">Bank Mandiri</option>
                        <option value="BNI" className="bg-slate-900">Bank BNI</option>
                        <option value="BSI" className="bg-slate-900">Bank BSI</option>
                        <option value="Lainnya" className="bg-slate-900">Bank Lainnya</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[9px] font-bold text-white/50 uppercase block mb-1">No. Ref / Pengirim</label>
                      <input
                        type="text"
                        placeholder="Opsional (misal: 4819)"
                        value={refNumber}
                        onChange={(e) => setRefNumber(e.target.value)}
                        className="w-full p-2 bg-white/10 border border-white/20 rounded-lg text-xs font-medium text-white outline-none focus:ring-1 focus:ring-indigo-400 placeholder:text-white/20"
                      />
                    </div>
                  </div>
                )}

                {/* Sub-inputs for Cash (Uang Diterima & Kembalian) */}
                {paymentMethod === 'Tunai' && (
                  <div className="p-3 bg-white/5 rounded-xl border border-white/10 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-bold text-white/70 uppercase tracking-wider">
                        Kalkulator Kembalian Tunai
                      </label>
                      <span className="text-[10px] text-emerald-400 font-bold">
                        {cashChange > 0 ? `Kembalian: Rp ${cashChange.toLocaleString('id-ID')}` : 'Uang Pas'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        placeholder="Nominal uang tunai..."
                        value={cashGiven}
                        onChange={(e) => setCashGiven(e.target.value)}
                        className="flex-1 p-2 bg-white/10 border border-white/20 rounded-lg text-xs font-bold text-white outline-none focus:ring-1 focus:ring-indigo-400 placeholder:text-white/20"
                      />
                      <button
                        type="button"
                        onClick={() => setCashGiven(numPayAmount.toString())}
                        className="px-2 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Pas
                      </button>
                      <button
                        type="button"
                        onClick={() => setCashGiven('50000')}
                        className="px-2 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        50rb
                      </button>
                      <button
                        type="button"
                        onClick={() => setCashGiven('100000')}
                        className="px-2 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        100rb
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Administrative Details: Payer & Date */}
              <div className="pt-2 border-t border-white/10 space-y-3">
                {/* Penyetor */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-bold text-white/60 uppercase tracking-wider">
                      Nama Penyetor
                    </label>
                    <div className="flex gap-1">
                      {payHouse.headOfFamily && (
                        <button
                          type="button"
                          onClick={() => setPayerName(payHouse.headOfFamily)}
                          className="text-[9px] text-indigo-400 hover:text-indigo-300 underline cursor-pointer"
                        >
                          KK: {payHouse.headOfFamily.split(' ')[0]}
                        </button>
                      )}
                      {payHouse.ownerName && payHouse.ownerName !== payHouse.headOfFamily && (
                        <button
                          type="button"
                          onClick={() => setPayerName(payHouse.ownerName || '')}
                          className="text-[9px] text-emerald-400 hover:text-emerald-300 underline cursor-pointer ml-1"
                        >
                          Pemilik
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    required
                    placeholder={`Nama penyetor (misal: ${payHouse.headOfFamily})`}
                    value={payerName}
                    onChange={(e) => setPayerName(e.target.value)}
                    className="w-full p-2.5 bg-white/10 border border-white/20 rounded-xl text-xs font-bold text-white outline-none focus:ring-1 focus:ring-indigo-400 placeholder:text-white/20"
                  />
                </div>

                {/* Tanggal Bayar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-bold text-white/60 uppercase tracking-wider">
                      Tanggal Pembayaran
                    </label>
                    <button
                      type="button"
                      onClick={() => setPayDate(new Date().toISOString().split('T')[0])}
                      className="text-[9px] text-indigo-400 hover:text-indigo-300 underline cursor-pointer"
                    >
                      Set Hari Ini
                    </button>
                  </div>
                  <input
                    type="date"
                    required
                    value={payDate ?? ''}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full p-2.5 bg-white/10 border border-white/20 rounded-xl text-xs font-bold text-white outline-none focus:ring-1 focus:ring-indigo-400 font-mono"
                  />
                </div>

                {/* Catatan Transaksi */}
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-white/60 uppercase tracking-wider block">
                    Catatan Khusus (Opsional)
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Titip pos ronda / lunas penuh"
                    value={payNotes ?? ''}
                    onChange={(e) => setPayNotes(e.target.value)}
                    className="w-full p-2 bg-white/10 border border-white/20 rounded-xl text-xs font-medium text-white outline-none focus:ring-1 focus:ring-indigo-400 placeholder:text-white/20"
                  />
                </div>

                {/* WhatsApp Receipt Toggle & Preview */}
                {payHouse.phone && payHouse.phone !== '-' && (
                  <div className="pt-2 border-t border-white/10 flex items-center justify-between">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sendWaReceipt}
                        onChange={(e) => setSendWaReceipt(e.target.checked)}
                        className="rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                      <span className="text-[11px] text-white/80 font-medium">
                        Siapkan kirim nota WhatsApp
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={sendReceiptWhatsApp}
                      className="text-[10px] font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
                    >
                      <MessageSquare size={11} /> Pratinjau Pesan
                    </button>
                  </div>
                )}

              </div>

            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer active:scale-95"
              >
                Batalkan
              </button>
              <button
                type="submit"
                disabled={targetMonths.length === 0}
                className="flex-[2] py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors shadow-md active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <CheckCircle2 size={16} />
                <span>Konfirmasi Bayar (Rp {numPayAmount.toLocaleString('id-ID')})</span>
              </button>
            </div>

          </div>

        </form>
      </div>
    </Modal>
  );
};
