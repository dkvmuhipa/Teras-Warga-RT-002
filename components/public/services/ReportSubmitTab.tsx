import React, { useState, useEffect } from 'react';
import {
  AlertTriangle, Send, User, MapPin, Home, Lock, Eye, EyeOff, Camera,
  ShieldAlert, ShieldCheck, Shield, Wrench, Trash2, Building, Phone, Info, Sparkles, Users
} from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { PdfConfig, Report, House } from '../../../types';
import { generateReportReceiptPDF } from '../../../services/pdfService';
import {
  addReportToDb, validateResidentAccess, formatHouseId,
  handleFirestoreError, OperationType
} from '../../../services/databaseService';
import { HouseMap } from '../../HouseMap';
import { Button } from '../../ui/Button';

interface ReportSubmitTabProps {
  pdfConfig: PdfConfig;
  houses: House[];
  initialHouseId: string;
  accessCode: string;
  setAccessCode: (v: string) => void;
  onSaveHistory: (item: any) => void;
}

export const ReportSubmitTab: React.FC<ReportSubmitTabProps> = ({
  pdfConfig,
  houses,
  initialHouseId,
  accessCode,
  setAccessCode,
  onSaveHistory,
}) => {
  const saveToHistory = onSaveHistory;
  const [showPin, setShowPin] = useState(false);
  // Form States
  const [reportType, setReportType] = useState<Report['type']>('Fasilitas');
  const [reportDesc, setReportDesc] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [reporterPhone, setReporterPhone] = useState(''); // NEW: Reporter's phone number
  const [reportHouseId, setReportHouseId] = useState(initialHouseId); 
  const [reporterHouseId, setReporterHouseId] = useState(''); 
  const [reportPhoto, setReportPhoto] = useState<string | null>(null);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setReportPhoto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  useEffect(() => {
    if (initialHouseId) setReportHouseId(initialHouseId);
  }, [initialHouseId]);

  const handleSubmitLapor = async (e?: React.FormEvent | React.MouseEvent) => { 
    if (e) e.preventDefault(); 
    try {
      const isValid = await validateResidentAccess(reporterHouseId, accessCode);
      if (!isValid) {
        toast.error("Verifikasi Gagal!", {
          description: "Kode Akses Rumah tidak valid."
        });
        return;
      }

      const formattedReporterHouseId = formatHouseId(reporterHouseId);
      const formattedReportHouseId = reportHouseId ? formatHouseId(reportHouseId) : '';

      const reportData: Report = { 
        id: Date.now().toString(), 
        type: reportType, 
        description: reportDesc, 
        reporterName, 
        reporterPhone, // NEW: Include reporter phone
        houseId: formattedReportHouseId, 
        reporterHouseId: formattedReporterHouseId, 
        status: 'Baru', 
        date: new Date().toISOString(),
        photoUrl: reportPhoto || undefined
      };
      
      generateReportReceiptPDF(reportData, pdfConfig);
      await addReportToDb(reportData);
      const historyItem = {...reportData, category: 'Laporan', title: `Laporan ${reportType}`};
      saveToHistory(historyItem);
      
      toast.success("Laporan Berhasil Terkirim!", {
        description: `ID: #${reportData.id.slice(-8)} | Kategori: ${reportType}`,
        action: {
          label: "WhatsApp RT",
          onClick: () => window.open(`https://wa.me/${(pdfConfig.rtPhone || '6285961194621').toString().replace(/^0/, '62').replace(/\D/g, '')}?text=Halo%20Pak%20RT,%20saya%20telah%20mengajukan%20Laporan%20${reportType}%20dengan%20ID%20${reportData.id.slice(-8)}.%20Mohon%20bantuannya%20untuk%20verifikasi.`, '_blank')
        },
        duration: 10000
      });
      
      // Reset form
      setReportDesc(''); setReporterName(''); setReporterPhone(''); setReportHouseId(''); setReporterHouseId(''); setAccessCode('');
      setReportPhoto(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, "reports");
      toast.error("Gagal mengirim laporan.");
    }
  };

  return (
          <motion.div 
            key="lapor"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="bg-white p-8 md:p-14 rounded-[3rem] border border-slate-150 shadow-2xl shadow-2xs"
          >
            {/* Header section */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10 pb-8 border-b border-slate-100">
              <div className="flex items-center gap-5">
                <div className="p-4 bg-rose-500 text-white rounded-2xl shadow-lg shadow-2xs">
                  <AlertTriangle size={32} strokeWidth={2.5} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-rose-50 text-rose-600 rounded-md text-[9px] font-semibold uppercase tracking-wider">Public Service</span>
                  </div>
                  <h2 className="text-2xl font-semibold text-slate-950 tracking-tight mt-1">Laporan & Pengaduan Warga</h2>
                  <p className="text-slate-500 text-xs font-semibold">Saluran aspirasi dan pengaduan insiden lingkungan RT 02 yang aman dan terkawal.</p>
                </div>
              </div>
            </div>

            {/* Quick Informative Info Boxes - Premium Layout */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10">
              {[
                { title: "Verifikasi Keamanan PIN", desc: "Setiap laporan diverifikasi dengan PIN Akses Rumah untuk menjamin laporan riil, bebas spam, dan jaminan valid.", icon: ShieldCheck, colorClass: "text-emerald-600 bg-emerald-50/50 border-emerald-100" },
                { title: "Kerahasiaan Dijamin", desc: "Identitas pelapor dilindungi dengan aman dan hanya dipergunakan untuk koordinasi klarifikasi internal pengurus.", icon: Lock, colorClass: "text-indigo-600 bg-indigo-50/50 border-indigo-100" },
                { title: "Koordinasi Cepat RT", desc: "Laporan diteruskan langsung ke sistem kendali Ketua RT dan grup keamanan warga untuk tindak lanjut responsif.", icon: Sparkles, colorClass: "text-rose-600 bg-rose-50/50 border-rose-100" },
              ].map((item, idx) => {
                const Icon = item.icon;
                return (
                  <div key={idx} className={`p-5 rounded-2xl border ${item.colorClass} flex gap-4 transition-colors hover:scale-[1.01]`}>
                    <div className="p-2.5 bg-white rounded-xl shadow-xs self-start shrink-0">
                      <Icon size={18} />
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wide mb-1">{item.title}</h4>
                      <p className="text-[11px] text-slate-500 font-medium leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                )
              })}
            </div>

            <form onSubmit={handleSubmitLapor} className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8.5">
                
                {/* Left Side: Report Details (7 Cols) */}
                <div className="lg:col-span-7 space-y-7">
                  <div className="flex items-center gap-3.5 pb-2.5 border-b border-slate-100">
                    <div className="w-6.5 h-6.5 bg-slate-900 text-white rounded-lg flex items-center justify-center text-[10px] font-semibold">1</div>
                    <h3 className="text-[10.5px] font-semibold text-slate-850 uppercase tracking-widest">Detail & Kronologi Kejadian</h3>
                  </div>
                  
                  <div className="space-y-6">
                    {/* Category Selection Option */}
                    <div className="space-y-2">
                      <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest ml-1">Kategori Permasalahan / Kejadian <span className="text-rose-500">*</span></label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {[
                          { id: 'Keamanan', title: 'Keamanan Domestik', desc: 'Sengketa, keributan, kecurigaan', icon: Shield, color: 'text-rose-600', activeBg: 'bg-rose-50/70 border-rose-500 text-rose-950 ring-2 ring-rose-500/10' },
                          { id: 'Kebersihan', title: 'Kebersihan & Sanitasi', desc: 'Saluran air pampat, pembuangan liar', icon: Trash2, color: 'text-emerald-600', activeBg: 'bg-emerald-50/70 border-emerald-500 text-emerald-950 ring-2 ring-emerald-500/10' },
                          { id: 'Fasilitas', title: 'Prasarana & Fasilitas', desc: 'Lampu jalan malfungsi, trotoar rusak', icon: Wrench, color: 'text-blue-600', activeBg: 'bg-blue-50/70 border-blue-500 text-blue-950 ring-2 ring-blue-500/10' },
                          { id: 'Sosial', title: 'Ketertiban Sosial', desc: 'Kebisingan malam, izin acara massal', icon: Users, color: 'text-amber-600', activeBg: 'bg-amber-50/70 border-amber-500 text-amber-950 ring-2 ring-amber-500/10' },
                          { id: 'Lainnya', title: 'Umum & Lainnya', desc: 'Hal-hal umum diluar kategori primer', icon: AlertTriangle, color: 'text-slate-600', activeBg: 'bg-slate-100 border-slate-500 text-slate-950 ring-2 ring-slate-500/15' },
                        ].map(item => {
                          const Icon = item.icon;
                          const isSelected = reportType === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setReportType(item.id as any)}
                              className={`
                                p-4.5 rounded-xl border text-left flex gap-3.5 transition-colors duration-250 cursor-pointer w-full
                                ${isSelected 
                                  ? `${item.activeBg} shadow-sm` 
                                  : 'bg-slate-50 hover:bg-slate-100/75 text-slate-650 border-slate-200/85'
                                }
                              `}
                            >
                              <div className={`p-2.5 bg-white rounded-xl shadow-xs self-start shrink-0 ${item.color} ${isSelected ? 'scale-110' : ''} transition-colors`}>
                                <Icon size={16} />
                              </div>
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wider">{item.title}</p>
                                <p className="text-[10px] text-slate-450 font-semibold mt-1 leading-normal">{item.desc}</p>
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                    
                    {/* Location Block */}
                    <div className="space-y-2">
                      <div className="flex justify-between items-center ml-1">
                        <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest">Lokasi Lapangan Kejadian <span className="text-rose-500">*</span></label>
                        <span className="text-[8.5px] text-slate-500 font-bold uppercase tracking-wider bg-slate-100 px-2 py-0.5 rounded">Koordinat Riil</span>
                      </div>
                      <div className="relative">
                        <MapPin size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input 
                          className="w-full pl-11 pr-5 py-4 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:border-slate-900 outline-none hover:border-slate-350 focus:ring-4 focus:ring-slate-900/5 transition-colors uppercase placeholder:normal-case shadow-xs" 
                          value={reportHouseId} 
                          onChange={e=>setReportHouseId(e.target.value)} 
                          placeholder="Cth: Blok C7-02 atau Depan Lapangan RT"
                          required
                        />
                      </div>
                    </div>

                    {/* Description Textarea */}
                    <div className="space-y-2">
                      <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest ml-1">Deskripsi Kronologis Insiden <span className="text-rose-500">*</span></label>
                      <textarea 
                        className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:border-slate-900 outline-none hover:border-slate-350 focus:ring-4 focus:ring-slate-900/5 transition-colors min-h-[148px] resize-none leading-relaxed placeholder:font-medium shadow-xs" 
                        value={reportDesc} 
                        onChange={e=>setReportDesc(e.target.value)} 
                        required 
                        placeholder="Uraikan detail laporan: sebutkan perkiraan waktu kejadian, pelaku jika ada, kronologi singkat, dampak yang diakibatkan..."
                      />
                    </div>

                    {/* Photo Upload Area */}
                    <div className="space-y-2">
                      <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest ml-1">Unggah Lampiran Visual / Foto Bukti <span className="text-slate-450 font-medium">(Opsional)</span></label>
                      <div className="relative">
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={handlePhotoChange}
                          className="hidden" 
                          id="report-photo"
                        />
                        {reportPhoto ? (
                          <div className="relative w-full aspect-video rounded-2xl overflow-hidden border border-slate-200 shadow-sm group">
                            <img src={reportPhoto} alt="Preview" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                            <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity gap-2.5">
                              <label htmlFor="report-photo" className="px-4 py-2 bg-white text-slate-900 rounded-lg text-[10px] font-semibold uppercase tracking-wider cursor-pointer shadow-md hover:bg-slate-50 transition-colors">
                                Ubah Lampiran Foto
                              </label>
                              <button 
                                type="button"
                                onClick={() => setReportPhoto(null)}
                                className="px-4 py-2 bg-rose-600 text-white rounded-lg text-[10px] font-semibold uppercase tracking-wider shadow-md hover:bg-rose-700 transition-colors flex items-center gap-1.5 cursor-pointer"
                              >
                                <Trash2 size={12} /> Hapus Lampiran
                              </button>
                            </div>
                          </div>
                        ) : (
                          <label 
                            htmlFor="report-photo"
                            className="flex flex-col items-center justify-center w-full p-6 border border-dashed border-slate-250 hover:border-slate-950 rounded-xl bg-slate-50/50 hover:bg-slate-100/40 transition-colors cursor-pointer group"
                          >
                            <div className="p-2.5 bg-white rounded-lg shadow-sm text-slate-400 mb-2 group-hover:text-slate-900 transition-colors">
                              <Camera size={18} />
                            </div>
                            <p className="text-[11px] font-semibold text-slate-750">Pilih atau Seret Foto File Bukti</p>
                            <p className="text-[9px] text-slate-400 font-bold mt-1 uppercase tracking-widest">JPG, PNG (Format Digital Maksimal 5MB)</p>
                          </label>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Side: Identity of Reporter (5 Cols) */}
                <div className="lg:col-span-5 space-y-7">
                  <div className="flex items-center gap-3 pb-2.5 border-b border-slate-100">
                    <div className="w-6.5 h-6.5 bg-slate-900 text-white rounded-lg flex items-center justify-center text-[10px] font-semibold">2</div>
                    <h3 className="text-[10.5px] font-semibold text-slate-850 uppercase tracking-widest">Identitas Akuntabel Pelapor</h3>
                  </div>
                  
                  <div className="space-y-5">
                    <div className="space-y-2">
                      <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest ml-1">Nama Lengkap Sesuai KTP <span className="text-rose-500">*</span></label>
                      <div className="relative">
                        <User size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input 
                          className="w-full pl-11 pr-5 py-4 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:border-slate-900 outline-none hover:border-slate-350 focus:ring-4 focus:ring-slate-900/5 transition-colors shadow-xs" 
                          value={reporterName} 
                          onChange={e=>setReporterName(e.target.value)} 
                          required 
                          placeholder="Ketik nama lengkap Anda sesuai KTP"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-[10.5px] font-semibold text-slate-455 uppercase tracking-widest ml-1">Nomor WhatsApp Aktif <span className="text-rose-500">*</span></label>
                      <div className="relative">
                        <Phone size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input 
                          className="w-full pl-11 pr-5 py-4 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:border-slate-900 outline-none hover:border-slate-350 focus:ring-4 focus:ring-slate-900/5 transition-colors shadow-xs" 
                          value={reporterPhone} 
                          onChange={e=>setReporterPhone(e.target.value)} 
                          required 
                          placeholder="Contoh: 08123456789"
                        />
                      </div>
                    </div>

                    {/* Premium Verification Box */}
                    <div className="p-5 bg-rose-50/45 border border-rose-100 rounded-2xl space-y-4 shadow-sm relative overflow-hidden">
                      <div className="absolute right-0 top-0 translate-x-1/4 -translate-y-1/4 w-12 h-12 bg-rose-500/5 rounded-full blur-xl" />
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-slate-905 text-white bg-slate-900 rounded-xl shadow-md shrink-0">
                          <Lock size={14} />
                        </div>
                        <div>
                          <h4 className="text-[11.5px] font-semibold text-rose-955 uppercase tracking-wide">Validasi Otoritas Rumah</h4>
                          <p className="text-[9.5px] text-rose-700/70 font-semibold uppercase tracking-wider">Verifikasi Keaslian Laporan</p>
                        </div>
                      </div>
                      
                      <div className="space-y-3 pt-1">
                        <div className="space-y-1.5">
                          <label className="block text-[9.5px] font-semibold text-rose-900 uppercase tracking-widest ml-1">Blok Rumah Anda <span className="text-rose-500">*</span></label>
                          <input 
                            className="w-full p-3.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:border-rose-500 hover:border-slate-300 outline-none transition-colors text-center uppercase shadow-xs" 
                            placeholder="Cth: C7-02" 
                            value={reporterHouseId} 
                            onChange={e=>setReporterHouseId(e.target.value)} 
                            required
                          />
                        </div>
                        
                        <div className="space-y-1.5">
                          <label className="block text-[9.5px] font-semibold text-rose-900 uppercase tracking-widest ml-1">PIN Akses Rumah Anda <span className="text-rose-500">*</span></label>
                          <div className="relative">
                            <input 
                              type={showPin ? "text" : "password"} 
                              placeholder="Ketik 6 digit PIN rumah Anda" 
                              className="w-full p-3.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:border-rose-500 hover:border-slate-300 outline-none transition-colors text-center tracking-widest shadow-xs" 
                              value={accessCode} 
                              onChange={e=>setAccessCode(e.target.value.replace(/\D/g, ''))} 
                              required
                            />
                            <button
                              type="button"
                              onClick={() => setShowPin(!showPin)}
                              className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                            >
                              {showPin ? <EyeOff size={15} /> : <Eye size={15} />}
                            </button>
                          </div>
                          <p className="text-[9.5px] text-slate-450 font-semibold mt-1.5 leading-relaxed text-center">PIN terdaftar saat sensus warga pertama kali. Jika lupa, silakan hubungi Ketua RT.</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Form submit with explicit ID target and neat layout */}
              <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
                <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest text-center sm:text-left">
                  Setiap laporan didokumentasikan resmi dan dilindungi kerahasiaannya.
                </p>
                <Button 
                  id="submit-public-citizens-report"
                  type="submit" 
                  variant="danger" 
                  size="lg" 
                  onClick={handleSubmitLapor}
                  className="w-full sm:w-auto px-7 py-3.5 rounded-xl text-xs font-semibold uppercase tracking-widest shadow-md hover:-translate-y-0.5 transition-colors duration-200 cursor-pointer text-white"
                >
                  <Send size={13} className="mr-2" /> Kirim Laporan Resmi
                </Button>
              </div>
            </form>
          </motion.div>
  );
};
