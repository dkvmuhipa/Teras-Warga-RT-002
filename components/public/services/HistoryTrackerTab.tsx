import React, { useState, useEffect } from 'react';
import {
  FileText, AlertTriangle, History, User, MapPin, Calendar, Home,
  CheckCircle2, Clock, XCircle, Eye, MessageCircle, ExternalLink, Share2,
  Users, UserPlus, ShieldAlert, Info, ArrowRight, Phone, ChevronDown,
  ShieldCheck, Shield, Trash2, Building, Download, Search, RefreshCw, Check, UserCheck
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';
import { PdfConfig } from '../../../types';
import { generateSuratPengantar, generateReportReceiptPDF } from '../../../services/pdfService';
import {
  deepSanitize, safeJsonStringify, getLetterById, getReportById,
  getGuestReportById, getPopulationLogById, getRequestsByPhoneOrHouse
} from '../../../services/databaseService';
import { Button } from '../../ui/Button';
import { Modal } from '../../ui/Modal';

interface HistoryTrackerTabProps {
  pdfConfig: PdfConfig;
  localHistory: any[];
  setLocalHistory: React.Dispatch<React.SetStateAction<any[]>>;
  initialTrackId?: string;
}

export const HistoryTrackerTab: React.FC<HistoryTrackerTabProps> = ({
  pdfConfig,
  localHistory,
  setLocalHistory,
  initialTrackId,
}) => {
  const [statusSearchId, setStatusSearchId] = useState('');
  const [searchResult, setSearchResult] = useState<any>(null);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'Surat' | 'Laporan' | 'Tamu' | 'Mutasi'>('all');
  const [historySearchTerm, setHistorySearchTerm] = useState('');
  const [isSearchingDb, setIsSearchingDb] = useState(false);
  const [searchMode, setSearchMode] = useState<'id' | 'phone_house'>('id');
  const [searchPhone, setSearchPhone] = useState('');
  const [searchHouseId, setSearchHouseId] = useState('');
  const [phoneSearchResults, setPhoneSearchResults] = useState<any[] | null>(null);
  const [previewPdfBlobUrl, setPreviewPdfBlobUrl] = useState<string | null>(null);
  const [showPdfPreviewModal, setShowPdfPreviewModal] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);

  const handleOpenPdfPreview = async (letterData: any) => {
    try {
      setPreviewLoading(true);
      setShowPdfPreviewModal(true);
      const { jsPDF } = await import('jspdf');
      const originalSave = jsPDF.prototype.save;
      let blobUrl = '';

      jsPDF.prototype.save = function(this: any) {
        const blob = this.output('blob');
        blobUrl = URL.createObjectURL(blob);
        return this;
      } as any;

      await generateSuratPengantar(letterData, pdfConfig, false);
      jsPDF.prototype.save = originalSave;

      if (blobUrl) {
        setPreviewPdfBlobUrl(blobUrl);
      }
    } catch (e) {
      console.error("Gagal memuat pratinjau surat:", e);
      toast.error("Gagal memuat pratinjau surat.");
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSearchByPhoneOrHouse = async () => {
    if (!searchPhone.trim() && !searchHouseId.trim()) {
      toast.error('Masukkan Nomor WhatsApp atau Nomor Rumah.');
      return;
    }
    setIsSearchingDb(true);
    setPhoneSearchResults(null);
    setSearchResult(null);
    const toastId = toast.loading('Mencari berkas layanan Anda dari sistem...');

    try {
      const results = await getRequestsByPhoneOrHouse(searchPhone, searchHouseId);
      setPhoneSearchResults(results);
      toast.dismiss(toastId);
      if (results.length > 0) {
        toast.success(`Berhasil! Ditemukan ${results.length} berkas layanan.`);
      } else {
        toast.error('Tidak ada berkas yang cocok dengan nomor WA atau Rumah tersebut.', {
          description: 'Coba isi salah satu atau periksa kembali isian Anda.'
        });
      }
    } catch (error) {
      console.error("Error searching by phone or house:", error);
      toast.dismiss(toastId);
      toast.error('Gagal memuat berkas. Coba lagi dalam beberapa saat.');
    } finally {
      setIsSearchingDb(false);
    }
  };
  
  const syncLocalHistoryWithDb = async (currentHistoryList?: any[]) => {
    const listToCheck = currentHistoryList || localHistory;
    if (!listToCheck || listToCheck.length === 0) return;
    try {
      const updatedHistory = [...listToCheck];
      let changed = false;
      
      await Promise.all(listToCheck.map(async (item) => {
        try {
          let exists = false;
          if (item.category === 'Surat') {
            const res = await getLetterById(item.id);
            if (res) exists = true;
          } else if (item.category === 'Laporan') {
            const res = await getReportById(item.id);
            if (res) exists = true;
          } else if (item.category === 'Tamu') {
            const res = await getGuestReportById(item.id);
            if (res) exists = true;
          } else if (item.category === 'Mutasi') {
            const res = await getPopulationLogById(item.id);
            if (res) exists = true;
          }
          
          if (!exists) {
            const index = updatedHistory.findIndex(h => h.id === item.id);
            if (index !== -1) {
              updatedHistory.splice(index, 1);
              changed = true;
            }
          }
        } catch (e) {
          // Keep it on network/transient error, do not prune.
        }
      }));

      if (changed) {
        setLocalHistory(updatedHistory);
        localStorage.setItem('userRequestHistory', safeJsonStringify(deepSanitize(updatedHistory)));
        toast.info('Riwayat Diperbarui', {
          description: 'Beberapa berkas yang telah dihapus oleh Admin disinkronkan dan dihapus dari perangkat Anda.'
        });
      }
    } catch (err) {
      console.error("Error during history sync:", err);
    }
  };

  const handleSearchById = async (id: string) => {
    if (!id || !id.trim()) {
      toast.error('Masukkan ID Lacak terlebih dahulu.');
      return;
    }
    const cleanId = id.trim();
    setIsSearchingDb(true);
    setSearchResult(null);
    const toastId = toast.loading('Mencari data layanan dari sistem...');

    try {
      // 1. Check if category is known from local history
      const foundLocal = localHistory.find(h => h.id === cleanId);
      let foundCategory = foundLocal?.category;
      
      let fetchedData: any = null;
      
      // If found local category, prioritize checking that collection first
      if (foundCategory === 'Surat') {
        fetchedData = await getLetterById(cleanId);
        if (fetchedData) fetchedData.category = 'Surat';
      } else if (foundCategory === 'Laporan') {
        fetchedData = await getReportById(cleanId);
        if (fetchedData) fetchedData.category = 'Laporan';
      } else if (foundCategory === 'Tamu') {
        fetchedData = await getGuestReportById(cleanId);
        if (fetchedData) fetchedData.category = 'Tamu';
      } else if (foundCategory === 'Mutasi') {
        fetchedData = await getPopulationLogById(cleanId);
        if (fetchedData) fetchedData.category = 'Mutasi';
      }

      // 2. If not found, run comprehensive parallel check across all collections
      if (!fetchedData) {
        const [letterRes, reportRes, guestRes, mutationRes] = await Promise.all([
          getLetterById(cleanId).catch(() => null),
          getReportById(cleanId).catch(() => null),
          getGuestReportById(cleanId).catch(() => null),
          getPopulationLogById(cleanId).catch(() => null)
        ]);
        
        if (letterRes) {
          fetchedData = { ...letterRes, category: 'Surat' };
        } else if (reportRes) {
          fetchedData = { ...reportRes, category: 'Laporan' };
        } else if (guestRes) {
          fetchedData = { ...guestRes, category: 'Tamu' };
        } else if (mutationRes) {
          fetchedData = { ...mutationRes, category: 'Mutasi' };
        }
      }

      if (fetchedData) {
        setSearchResult(fetchedData);
        toast.dismiss(toastId);
        toast.success('Lacak Data Berhasil!', {
          description: `Ditemukan data kategori: ${fetchedData.category || 'Layanan'}.`
        });
        setTimeout(() => {
          const el = document.getElementById('search-details-node');
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }, 200);
      } else if (foundLocal) {
        // It was found locally, but NOT on the server database. This means it has been deleted by the admin!
        const updatedHistory = localHistory.filter(h => h.id !== cleanId);
        setLocalHistory(updatedHistory);
        localStorage.setItem('userRequestHistory', safeJsonStringify(deepSanitize(updatedHistory)));
        setSearchResult('not_found');
        toast.dismiss(toastId);
        toast.error('Berkas Telah Dihapus', {
          description: 'Aduan/Surat ini tidak lagi terdaftar di server database rukun tetangga (telah dihapus oleh admin). Riwayat pelacakan lokal berhasil dibersihkan.'
        });
      } else {
        setSearchResult('not_found');
        toast.dismiss(toastId);
        toast.error('Lacak Gagal', {
          description: 'ID tidak terdaftar di server database RT 02.'
        });
      }
    } catch (error) {
      console.error("Error searching letter/report status:", error);
      toast.dismiss(toastId);
      const foundLocal = localHistory.find(h => h.id === cleanId);
      if (foundLocal) {
        setSearchResult(foundLocal);
        toast.info('Menampilkan Riwayat Lokal', {
          description: 'Koneksi database terganggu. Menggunakan arsip lokal.'
        });
      } else {
        setSearchResult('not_found');
        toast.error('Koneksi bermasalah dengan server database.');
      }
    } finally {
      setIsSearchingDb(false);
    }
  };

  useEffect(() => {
    let currentHistory = localHistory;
    if (currentHistory.length === 0) {
      try {
        const stored = localStorage.getItem('userRequestHistory');
        if (stored) currentHistory = JSON.parse(stored);
      } catch (e) {
        console.error(e);
      }
    }
    syncLocalHistoryWithDb(currentHistory);
  }, []);

  useEffect(() => {
    if (initialTrackId) {
      setStatusSearchId(initialTrackId);
      handleSearchById(initialTrackId);
    }
  }, [initialTrackId]);

  return (
    <>
      {(() => {
          // Calculate filtered history list inside an IIFE to isolate scope
          const filteredHistory = localHistory.filter(item => {
            if (historyFilter !== 'all' && item.category !== historyFilter) return false;
            if (historySearchTerm.trim()) {
              const queryStr = historySearchTerm.toLowerCase();
              const idMatch = (item.id || '').toLowerCase().includes(queryStr);
              const titleMatch = (item.title || '').toLowerCase().includes(queryStr);
              const nameMatch = (item.applicantName || item.reporterName || item.guestName || item.name || '').toLowerCase().includes(queryStr);
              return idMatch || titleMatch || nameMatch;
            }
            return true;
          });

          // Helper to map statuses into a 3-step timeline
          const getStatusStepInfo = (category: string, status: string) => {
            const rawStatus = (status || '').toLowerCase().trim();
            let currentStep = 1;
            let statusColor = "amber"; // amber, indigo, emerald, rose
            let statusLabel = "Menunggu Antrean";
            let statusDesc = "Permohonan Anda telah terdaftar dan mengantre di sistem RT 02. Menunggu peninjauan pengurus.";
            
            if (category === 'Surat') {
              if (['disetujui', 'approved', 'selesai', 'issued', 'aktif'].includes(rawStatus)) {
                currentStep = 3;
                statusColor = "emerald";
                statusLabel = "Surat Resmi Terbit";
                statusDesc = "Surat pengantar digital selesai diverifikasi, ditandatangani Ketua RT, dan diterbitkan resmi.";
              } else if (['diproses', 'review', 'ditinjau', 'pemeriksaan'].includes(rawStatus)) {
                currentStep = 2;
                statusColor = "indigo";
                statusLabel = "Pemeriksaan Dokumen";
                statusDesc = "Pengurus RT sedang memverifikasi rujukan kependudukan dan memvalidasi silsilah KK.";
              } else if (['ditolak', 'rejected', 'batal'].includes(rawStatus)) {
                currentStep = 3;
                statusColor = "rose";
                statusLabel = "Pengajuan Ditolak";
                statusDesc = "Mohon maaf, pengajuan Anda tidak dapat diterbitkan. Hubungi Ketua RT untuk petunjuk lanjut.";
              }
            } else if (category === 'Laporan') {
              if (['selesai', 'completed', 'sukses', 'tuntas'].includes(rawStatus)) {
                currentStep = 3;
                statusColor = "emerald";
                statusLabel = "Laporan Selesai";
                statusDesc = "Keluhan Anda telah diproses, dituntaskan, dan diarsipkan oleh petugas RT 02.";
              } else if (['diproses', 'peninjauan', 'perbaikan', 'investigasi', 'action'].includes(rawStatus)) {
                currentStep = 2;
                statusColor = "indigo";
                statusLabel = "Sedang Ditangani";
                statusDesc = "Laporan sedang diproses dan petugas ditunjuk dikoordinasikan untuk investigasi lapangan.";
              } else if (['ditolak', 'ditangguhkan'].includes(rawStatus)) {
                currentStep = 3;
                statusColor = "rose";
                statusLabel = "Laporan Ditangguhkan";
                statusDesc = "Penyidikan dihentikan karena rujukan lapangan tidak cocok dengan deskripsi laporan.";
              }
            } else if (category === 'Tamu') {
              if (['completed', 'selesai'].includes(rawStatus)) {
                currentStep = 3;
                statusColor = "emerald";
                statusLabel = "Kunjungan Berakhir";
                statusDesc = "Masa singgah tamu telah berakhir sepenuhnya dan pelaporan resmi diarsipkan.";
              } else if (['active', 'berjalan', 'aktif', 'tinggal'].includes(rawStatus) || !rawStatus) {
                currentStep = 2;
                statusColor = "indigo";
                statusLabel = "Tamu Bermalam Aktif";
                statusDesc = "Tamu terdaftar aktif mendiami rukun tetangga dengan pengawasan ketertiban lingkungan.";
              }
            } else if (category === 'Mutasi') {
              if (['approved', 'disetujui', 'selesai'].includes(rawStatus)) {
                currentStep = 3;
                statusColor = "emerald";
                statusLabel = "Sensus Diperbarui";
                statusDesc = "Data sensus mutasi kependudukan Anda selesai diarsipkan di Buku Registrasi Induk RT.";
              } else if (['pending', 'baru', 'proses'].includes(rawStatus) || !rawStatus) {
                currentStep = 2;
                statusColor = "indigo";
                statusLabel = "Verifikasi Kependudukan";
                statusDesc = "Petugas mencocokkan kelengkapan mutasi serta sinkronisasi alamat domisili rujukan.";
              } else if (['ditolak', 'rejected'].includes(rawStatus)) {
                currentStep = 3;
                statusColor = "rose";
                statusLabel = "Berkas Ditolak";
                statusDesc = "Data gagal diverifikasi karena berkas mutasi kependudukan rujukan tidak cocok.";
              }
            } else if (category === 'Sewa') {
              if (['terverifikasi', 'disetujui', 'aktif'].includes(rawStatus)) {
                currentStep = 3;
                statusColor = "emerald";
                statusLabel = "Terverifikasi Sah";
                statusDesc = "Data hunian sewa Anda telah diverifikasi dan dicatatkan resmi di Buku Kontrakan RT 02.";
              } else if (['menunggu verifikasi', 'pending', 'baru'].includes(rawStatus) || !rawStatus) {
                currentStep = 2;
                statusColor = "indigo";
                statusLabel = "Verifikasi Pengurus RT";
                statusDesc = "Pengurus RT sedang memeriksa kesesuaian data penyewa dan induk semang.";
              } else if (['ditolak', 'rejected'].includes(rawStatus)) {
                currentStep = 3;
                statusColor = "rose";
                statusLabel = "Laporan Ditolak";
                statusDesc = "Data hunian sewa tidak lolos verifikasi. Silakan hubungi Ketua RT / Sekretaris.";
              }
            }
            
            return { currentStep, statusColor, statusLabel, statusDesc };
          };

          const handleClearHistory = () => {
            if (window.confirm("Apakah Anda yakin ingin menghapus seluruh riwayat pelacakan lokal di perangkat ini?")) {
              localStorage.removeItem('userRequestHistory');
              setLocalHistory([]);
              toast.success("Riwayat lokal berhasil dibersihkan");
            }
          };

          const handleDeleteHistoryItem = (idToDelete: string, e: React.MouseEvent) => {
            e.stopPropagation(); // Prevent triggering search parent click
            const updated = localHistory.filter(h => h.id !== idToDelete);
            setLocalHistory(updated);
            const sanitized = deepSanitize(updated);
            localStorage.setItem('userRequestHistory', safeJsonStringify(sanitized));
            toast.success("Item riwayat berhasil dihapus dari perangkat.");
          };

          const handleQuickTrack = (idToTrack: string) => {
            setStatusSearchId(idToTrack);
            handleSearchById(idToTrack);
            // Scroll smooth to top of tracking element
            const trackerElem = document.getElementById('status-tracker-header');
            if (trackerElem) {
              trackerElem.scrollIntoView({ behavior: 'smooth' });
            }
          };

          return (
            <motion.div 
              key="history"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="space-y-12"
            >
              {/* Status Tracker Search */}
              <div id="status-tracker-header" className="bg-white p-8 md:p-12 rounded-[3.5rem] border border-slate-100 shadow-2xl shadow-2xs relative overflow-hidden">
                <div className="absolute -top-12 -right-12 w-64 h-64 bg-slate-50 rounded-full opacity-50 pointer-events-none" />
                
                <div className="relative z-10">
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 mb-10 pb-8 border-b border-slate-100">
                    <div className="flex items-center gap-5">
                      <div className="p-4 bg-indigo-600 text-white rounded-2xl shadow-xl shadow-indigo-100">
                        <Clock size={28} />
                      </div>
                      <div>
                        <h3 className="text-2xl font-semibold text-slate-900 tracking-tight">Pusat Lacak Status Layanan</h3>
                        <p className="text-sm font-medium text-slate-500 mt-1">Lacak status verifikasi surat rujukan, aduan warga, laporan tamu, atau mutasi secara real-time.</p>
                      </div>
                    </div>
                    {localHistory.length > 0 && (
                      <button 
                        onClick={handleClearHistory}
                        className="flex items-center gap-2 px-5 py-2.5 bg-rose-50 text-rose-600 font-bold text-xs uppercase tracking-wider rounded-xl hover:bg-rose-100 transition-colors border border-rose-100/60 cursor-pointer"
                      >
                        <Trash2 size={14} /> Hapus Semua Riwayat
                      </button>
                    )}
                  </div>

                  {/* Dual Mode Switcher Tabs */}
                  <div className="flex flex-wrap p-1.5 bg-slate-100/80 rounded-2xl w-fit mb-8 border border-slate-200/50">
                    <button
                      type="button"
                      onClick={() => {
                        setSearchMode('id');
                        setSearchResult(null);
                        setPhoneSearchResults(null);
                      }}
                      className={`px-6 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                        searchMode === 'id'
                          ? 'bg-white text-indigo-600 shadow-sm'
                          : 'text-slate-400 hover:text-slate-600'
                      }`}
                    >
                      Cari dengan ID Unik
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchMode('phone_house');
                        setSearchResult(null);
                        setPhoneSearchResults(null);
                      }}
                      className={`px-6 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-2 ${
                        searchMode === 'phone_house'
                          ? 'bg-white text-indigo-600 shadow-sm'
                          : 'text-slate-400 hover:text-slate-600'
                      }`}
                    >
                      No. WhatsApp / Rumah
                      <span className="bg-emerald-100 text-emerald-700 text-[9px] px-2 py-0.5 rounded-full font-semibold uppercase tracking-wider">Lebih Mudah</span>
                    </button>
                  </div>
                  
                  {searchMode === 'id' ? (
                    <div className="flex flex-col md:flex-row gap-4">
                      <div className="flex-1 relative">
                        <input 
                          className="w-full p-5 bg-slate-50/80 border border-slate-200 rounded-2xl text-sm font-semibold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 outline-none transition-colors pl-14"
                          placeholder="Masukkan ID Unik Lacak (Format: 17xxxxxx atau hash ID)..."
                          value={statusSearchId}
                          onChange={e => setStatusSearchId(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Enter') handleSearchById(statusSearchId); }}
                        />
                        <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                      </div>
                      <Button 
                        onClick={() => handleSearchById(statusSearchId)}
                        disabled={isSearchingDb}
                        className="px-10 py-5 rounded-2xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white uppercase tracking-widest shadow-lg shadow-indigo-200 active:scale-95 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {isSearchingDb ? (
                          <>
                            <RefreshCw size={16} className="animate-spin" /> Menghubungkan...
                          </>
                        ) : (
                          <>
                            Lacak Berkas <ArrowRight size={16} />
                          </>
                        )}
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex flex-col md:flex-row gap-4">
                        <div className="flex-1 relative">
                          <input 
                            className="w-full p-5 bg-slate-50/80 border border-slate-200 rounded-2xl text-sm font-semibold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 outline-none transition-colors pl-14"
                            placeholder="Contoh: 08123456789 (WhatsApp)..."
                            value={searchPhone}
                            onChange={e => setSearchPhone(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') handleSearchByPhoneOrHouse(); }}
                          />
                          <Phone className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                        </div>
                        <div className="md:w-64 relative">
                          <input 
                            className="w-full p-5 bg-slate-50/80 border border-slate-200 rounded-2xl text-sm font-semibold focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 outline-none transition-colors pl-14"
                            placeholder="No. Rumah (Contoh: 04, B12)"
                            value={searchHouseId}
                            onChange={e => setSearchHouseId(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') handleSearchByPhoneOrHouse(); }}
                          />
                          <Building className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                        </div>
                        <Button 
                          onClick={handleSearchByPhoneOrHouse}
                          disabled={isSearchingDb}
                          className="px-10 py-5 rounded-2xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white uppercase tracking-widest shadow-lg shadow-indigo-200 active:scale-95 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                        >
                          {isSearchingDb ? (
                            <>
                              <RefreshCw size={16} className="animate-spin" /> Menganalisis...
                            </>
                          ) : (
                            <>
                              Cari Berkas <ArrowRight size={16} />
                            </>
                          )}
                        </Button>
                      </div>
                      <p className="text-[11px] text-slate-400 font-semibold flex items-center gap-1.5 pl-1">
                        <Info size={14} className="text-slate-400 flex-shrink-0" />
                        <span>Sistem akan mencocokkan nomor WhatsApp / nomor rumah Anda untuk memunculkan riwayat permohonan surat, aduan, lapor tamu, & mutasi secara instan.</span>
                      </p>
                    </div>
                  )}

                  {/* Multi results from WhatsApp/House Lookup */}
                  {phoneSearchResults !== null && (
                    <motion.div 
                      initial={{ opacity: 0, y: 15 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="mt-8 space-y-4 border-t border-slate-100 pt-8"
                    >
                      <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-100/80 flex flex-col md:flex-row justify-between items-start md:items-center gap-2">
                        <div>
                          <p className="text-xs font-semibold text-slate-700 uppercase tracking-widest">Ditemukan {phoneSearchResults.length} Berkas Layanan:</p>
                          <p className="text-[10px] text-slate-400 font-medium mt-0.5">Daftar arsip Anda terdaftar di Pengurus RT 02 yang cocok dengan kriteria pencarian Anda.</p>
                        </div>
                        <span className="text-[10px] bg-indigo-50 text-indigo-600 px-3 py-1 rounded-full font-semibold uppercase tracking-wider">Klik Berkas Untuk Status Detail</span>
                      </div>
                      
                      {phoneSearchResults.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {phoneSearchResults.map((item) => {
                            const rawStatus = (item.status || '').toLowerCase().trim();
                            let badgeColor = "bg-amber-100 text-amber-700";
                            if (['disetujui', 'approved', 'selesai', 'issued', 'aktif', 'tuntas', 'completed', 'active'].includes(rawStatus)) {
                              badgeColor = "bg-emerald-100 text-emerald-700";
                            } else if (['diproses', 'review', 'ditinjau', 'pemeriksaan', 'tinggal'].includes(rawStatus)) {
                              badgeColor = "bg-indigo-100 text-indigo-700";
                            } else if (['ditolak', 'rejected', 'batal', 'ditangguhkan'].includes(rawStatus)) {
                              badgeColor = "bg-rose-100 text-rose-700";
                            }

                            return (
                              <motion.div
                                key={item.id}
                                whileHover={{ y: -3, scale: 1.01 }}
                                onClick={() => {
                                  setSearchResult(item);
                                  setTimeout(() => {
                                    const detElem = document.getElementById('search-details-node');
                                    if (detElem) {
                                      detElem.scrollIntoView({ behavior: 'smooth' });
                                    }
                                  }, 100);
                                }}
                                className="p-5 bg-white border border-slate-100 hover:border-indigo-150 rounded-2.5xl shadow-sm hover:shadow-md transition-colors cursor-pointer flex flex-col justify-between group relative overflow-hidden"
                              >
                                <div className="relative z-10 space-y-3 w-full">
                                  <div className="flex justify-between items-center w-full">
                                    <span className="px-2.5 py-1 bg-slate-50 text-slate-500 rounded-xl text-[10px] font-semibold uppercase tracking-widest">
                                      {item.category === 'Surat' ? '📄 Surat' : item.category === 'Laporan' ? '🚨 Aduan' : item.category === 'Tamu' ? '👥 Tamu' : '🔄 Mutasi'}
                                    </span>
                                    <span className={`px-2.5 py-1 ${badgeColor} rounded-xl text-[10px] font-semibold uppercase tracking-widest`}>
                                      {item.status || 'Terkirim'}
                                    </span>
                                  </div>
                                  
                                  <div>
                                    <h4 className="font-extrabold text-slate-800 text-sm group-hover:text-indigo-600 transition-colors line-clamp-1">
                                      {item.title || item.requestType || `Layanan ${item.category}`}
                                    </h4>
                                    <p className="text-[11px] text-slate-400 font-bold mt-1">
                                      Sandi: <span className="font-mono text-slate-500">{item.id.slice(0, 8)}...</span> | Pemohon: {item.applicantName || item.reporterName || item.guestName || item.name || 'Warga'}
                                    </p>
                                  </div>

                                  <div className="pt-3 border-t border-slate-50 flex justify-between items-center text-[10px] text-slate-400">
                                    <span>{new Date(item.date || item.createdAt || Date.now()).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                                    <span className="font-mono text-[10px] text-indigo-500 font-semibold group-hover:translate-x-1 transition-transform flex items-center gap-1">
                                      Pilih & Lacak <ArrowRight size={12} />
                                    </span>
                                  </div>
                                </div>
                              </motion.div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-center py-10 bg-slate-50/50 rounded-3xl border border-dashed border-slate-200">
                          <p className="text-slate-400 text-xs font-semibold">Tidak ditemukan berkas kependudukan yang cocok dengan nomor WA atau Rumah tersebut.</p>
                        </div>
                      )}
                    </motion.div>
                  )}
                </div>

                {/* Live Search Result Component */}
                <AnimatePresence mode="wait">
                  {searchResult && (
                    <motion.div 
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -20 }}
                      className="mt-10 pt-10 border-t border-slate-100"
                    >
                      {searchResult === 'not_found' ? (
                        <div className="flex flex-col md:flex-row items-center gap-5 text-rose-600 bg-rose-50/60 p-6 md:p-8 rounded-[2rem] border border-rose-100/80">
                          <XCircle size={36} className="text-rose-500 flex-shrink-0" />
                          <div className="text-center md:text-left">
                            <p className="text-base font-semibold">ID Layanan Tidak Ditemukan</p>
                            <p className="text-xs text-rose-700/80 mt-1 font-medium">Sistem tidak mendeteksi ID ini di database Surat, Laporan, Tamu, maupun Mutasi RT 02. Harap periksa kembali penulisan huruf atau angka ID Anda.</p>
                          </div>
                        </div>
                      ) : (() => {
                        const { currentStep, statusColor, statusLabel, statusDesc } = getStatusStepInfo(searchResult.category, searchResult.status);
                        
                        return (
                          <div id="search-details-node" className="bg-white p-6 md:p-10 rounded-[2.5rem] border-2 border-slate-100 shadow-xl relative overflow-hidden">
                            {/* Color Bar Indent on top */}
                            <div className={`absolute top-0 left-0 right-0 h-2 ${
                              statusColor === 'emerald' ? 'bg-emerald-500' :
                              statusColor === 'indigo' ? 'bg-indigo-500' :
                              statusColor === 'rose' ? 'bg-rose-500' : 'bg-amber-500'
                            }`} />
                            
                            <div className="relative z-10 space-y-8">
                              {/* Header details bar */}
                              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 pb-6 border-b border-slate-50">
                                <div>
                                  <div className="flex items-center gap-2 mb-2">
                                    <span className="px-3 py-1 bg-slate-100 text-slate-600 rounded-full text-[10px] font-semibold uppercase tracking-widest">{searchResult.category || 'Berkas'}</span>
                                    <span className="text-xs font-mono font-bold text-slate-400">ID: {searchResult.id}</span>
                                  </div>
                                  <h4 className="text-2xl font-semibold text-slate-900 leading-tight">
                                    {searchResult.title || searchResult.requestType || `Laporan ${searchResult.type || 'Layanan'}`}
                                  </h4>
                                </div>
                                <div className={`px-6 py-3 rounded-2xl border flex items-center gap-2 ${
                                  statusColor === 'emerald' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' :
                                  statusColor === 'indigo' ? 'bg-indigo-50 text-indigo-600 border-indigo-100' :
                                  statusColor === 'rose' ? 'bg-rose-50 text-rose-600 border-rose-100' : 'bg-amber-50 text-amber-600 border-amber-100'
                                }`}>
                                  <div className={`w-2.5 h-2.5 rounded-full ${
                                    statusColor === 'emerald' ? 'bg-emerald-500 ' :
                                    statusColor === 'indigo' ? 'bg-indigo-500 ' :
                                    statusColor === 'rose' ? 'bg-rose-500' : 'bg-amber-500 '
                                  }`} />
                                  <span className="text-xs font-semibold uppercase tracking-widest">{statusLabel}</span>
                                </div>
                              </div>

                              {/* PARCEL-STYLE INTERACTIVE PROGRESS TRACK TIMELINE */}
                              <div className="py-6 bg-slate-50/50 p-6 rounded-3xl border border-slate-100/60">
                                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-6">Alur Pemprosesan Berkas</p>
                                
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
                                  {/* Line Track on desktop */}
                                  <div className="hidden md:block absolute top-[1.35rem] left-[15%] right-[15%] h-0.5 bg-slate-200 pointer-events-none z-0">
                                    <div 
                                      className={`h-full transition-colors duration-700 ${
                                        currentStep === 1 ? 'w-[0%]' :
                                        currentStep === 2 ? 'w-[50%] bg-indigo-500' :
                                        statusColor === 'rose' ? 'w-[100%] bg-rose-500' : 'w-[100%] bg-emerald-500'
                                      }`}
                                    />
                                  </div>

                                  {/* Step 1: Registrasi */}
                                  <div className="flex md:flex-col items-center md:text-center gap-4 relative z-10">
                                    <div className="w-12 h-12 rounded-full flex items-center justify-center bg-emerald-500 text-white shadow-lg shadow-2xs">
                                      <Check size={20} />
                                    </div>
                                    <div>
                                      <h5 className="font-extrabold text-slate-800 text-sm">Registrasi Berhasil</h5>
                                      <p className="text-[11px] text-slate-400 font-medium">Validasi sistem & antrean masuk.</p>
                                    </div>
                                  </div>

                                  {/* Step 2: Pemeriksaan */}
                                  <div className="flex md:flex-col items-center md:text-center gap-4 relative z-10">
                                    <div className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors duration-500 ${
                                      currentStep >= 2 
                                        ? (statusColor === 'rose' ? 'bg-rose-500 text-white shadow-lg shadow-2xs' : 'bg-indigo-600 text-white shadow-lg shadow-2xs')
                                        : 'bg-white border-2 border-slate-200 text-slate-400'
                                    }`}>
                                      {currentStep > 2 ? <Check size={20} /> : <FileText size={18} className={currentStep === 2 ? "" : ""} />}
                                    </div>
                                    <div>
                                      <h5 className={`font-extrabold text-sm ${currentStep >= 2 ? 'text-slate-800' : 'text-slate-400'}`}>Verifikasi Pengurus</h5>
                                      <p className="text-[11px] text-slate-400 font-medium">Pemeriksaan database kependudukan.</p>
                                    </div>
                                  </div>

                                  {/* Step 3: Selesai */}
                                  <div className="flex md:flex-col items-center md:text-center gap-4 relative z-10">
                                    <div className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors duration-500 ${
                                      currentStep === 3
                                        ? (statusColor === 'rose' ? 'bg-rose-500 text-white shadow-lg shadow-2xs' : 'bg-emerald-500 text-white shadow-lg shadow-2xs')
                                        : 'bg-white border-2 border-slate-200 text-slate-400'
                                    }`}>
                                      {statusColor === 'rose' ? <XCircle size={20} /> : (currentStep === 3 ? <CheckCircle2 size={20} /> : <ShieldCheck size={20} />)}
                                    </div>
                                    <div>
                                      <h5 className={`font-extrabold text-sm ${currentStep === 3 ? 'text-slate-800' : 'text-slate-400'}`}>
                                        {statusColor === 'rose' ? 'Pengajuan Ditolak' : 'Pengarsipan Selesai'}
                                      </h5>
                                      <p className="text-[11px] text-slate-400 font-medium">Arsip diterbitkan dan dimutakhirkan.</p>
                                    </div>
                                  </div>
                                </div>

                                <div className="mt-6 pt-5 border-t border-slate-100 flex items-start gap-4">
                                  <div className={`p-2 rounded-xl h-fit ${
                                    statusColor === 'emerald' ? 'bg-emerald-100/50 text-emerald-600' :
                                    statusColor === 'indigo' ? 'bg-indigo-100/50 text-indigo-600' :
                                    statusColor === 'rose' ? 'bg-rose-100/50 text-rose-600' : 'bg-amber-100/50 text-amber-600'
                                  }`}>
                                    <Info size={16} />
                                  </div>
                                  <p className="text-xs font-semibold text-slate-500 leading-relaxed">{statusDesc}</p>
                                </div>
                              </div>

                              {/* Prominent Download Banner for Approved Letters */}
                              {(searchResult.category === 'Surat' || searchResult.applicantName || searchResult.requestType || searchResult.letterNumber) && 
                               (searchResult.status === 'Disetujui' || searchResult.status === 'Approved' || searchResult.status === 'Selesai' || searchResult.status === 'Completed') && (
                                <div className="p-6 md:p-8 bg-gradient-to-r from-emerald-600 to-teal-700 rounded-[2rem] text-white shadow-xl flex flex-col md:flex-row items-center justify-between gap-6 border border-emerald-400/30">
                                  <div className="flex items-center gap-4 text-left">
                                    <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white shrink-0 border border-white/30">
                                      <FileText size={28} />
                                    </div>
                                    <div>
                                      <span className="px-3 py-1 bg-white/20 rounded-full text-[10px] font-semibold uppercase tracking-widest inline-block mb-1 text-emerald-100">
                                        Dokumen Digital Resmi
                                      </span>
                                      <h4 className="text-lg md:text-xl font-semibold tracking-tight">Surat Pengantar Telah Siap</h4>
                                      <p className="text-xs text-emerald-100 font-medium">Lengkap dengan Tanda Tangan Digital &amp; Stempel Sah RT 02.</p>
                                    </div>
                                  </div>
                                   <div className="flex flex-wrap gap-2.5 w-full md:w-auto shrink-0">
                                     <>
                                       <button 
                                         onClick={() => handleOpenPdfPreview(searchResult)}
                                         className="flex items-center gap-2 px-6 py-4 bg-slate-800 hover:bg-slate-900 text-white font-semibold text-xs uppercase tracking-widest rounded-2xl transition-colors shadow-md active:scale-95 cursor-pointer"
                                       >
                                         <Eye size={16} /> Pratinjau Dokumen
                                       </button>
                                       <button 
                                         onClick={async () => {
                                           try {
                                             toast.info('Menyiapkan berkas PDF resmi...');
                                             await generateSuratPengantar(searchResult, pdfConfig, false);
                                             toast.success('Surat digital berhasil diunduh.');
                                           } catch (err) {
                                             console.error(err);
                                             toast.error('Gagal mengunduh dokumen.');
                                           }
                                         }}
                                         className="flex items-center gap-2 px-6 py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs uppercase tracking-widest rounded-2xl transition-colors shadow-lg shadow-2xs active:scale-95 cursor-pointer"
                                       >
                                         <Download size={16} /> Unduh Surat Resmi (PDF)
                                       </button>
                                     </>
                                   </div>
                                 </div>
                               )}

                              {/* BENTO GRID DETAILS */}
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                                <div className="space-y-4">
                                  <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest">Informasi Berkas</p>
                                  <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100/60 space-y-4">
                                    <div className="flex justify-between pb-3 border-b border-slate-200/50">
                                      <span className="text-xs font-bold text-slate-400">Pemohon / Pelapor</span>
                                      <span className="text-xs font-semibold text-slate-800">{searchResult.applicantName || searchResult.reporterName || searchResult.guestName || searchResult.name || 'Warga RT 02'}</span>
                                    </div>
                                    
                                    {searchResult.nik && (
                                      <div className="flex justify-between pb-3 border-b border-slate-200/50">
                                        <span className="text-xs font-bold text-slate-400">NIK (Sandi Kependudukan)</span>
                                        <span className="text-xs font-bold font-mono text-slate-800">{searchResult.nik.replace(/(\d{4})\d+(\d{4})/, '$1-******-$2')}</span>
                                      </div>
                                    )}

                                    {searchResult.houseId && (
                                      <div className="flex justify-between pb-3 border-b border-slate-200/50">
                                        <span className="text-xs font-bold text-slate-400">Nomor Rumah</span>
                                        <span className="text-xs font-mono font-semibold text-indigo-600">Rumah {searchResult.houseId}</span>
                                      </div>
                                    )}

                                    <div className="flex justify-between">
                                      <span className="text-xs font-bold text-slate-400">Tanggal Pengajuan</span>
                                      <span className="text-xs font-bold text-slate-800">
                                        {new Date(searchResult.date || searchResult.createdAt || Date.now()).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div className="space-y-4">
                                  <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest">Keterangan / Rincian</p>
                                  <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100/60 h-[calc(100%-2rem)] flex flex-col justify-between">
                                    <div className="space-y-3">
                                      {searchResult.category === 'Surat' && (
                                        <p className="text-xs font-medium text-slate-600">
                                          Permohonan pembuatan <b>{searchResult.requestType || 'Surat Pengantar RT'}</b> untuk keperluan tertulis yang disetujui pengurus. Kode referansi sistem terlampir aman.
                                        </p>
                                      )}
                                      {searchResult.category === 'Laporan' && (
                                        <p className="text-xs font-medium text-slate-600">
                                          Laporan/Aduan kategori <b>{searchResult.type || 'Fasilitas umum'}</b>: 
                                          <span className="block mt-2 p-3 bg-white rounded-xl border border-slate-200/50 italic font-medium">"{searchResult.description || 'Tidak ada uraian.'}"</span>
                                        </p>
                                      )}
                                      {searchResult.category === 'Tamu' && (
                                        <p className="text-xs font-medium text-slate-600">
                                          Tamu berkunjung bernama <b>{searchResult.guestName}</b> tinggal selama <b>{searchResult.stayDuration || '1 Hari'}</b> untuk tujuan <b>"{searchResult.purpose || 'Silaturahmi'}"</b>.
                                        </p>
                                      )}
                                      {searchResult.category === 'Mutasi' && (
                                        <p className="text-xs font-medium text-slate-600">
                                          Laporaan mutasi kependudukan tipe <b>{searchResult.type === 'Newcomer' ? 'Warga Baru' : searchResult.type === 'MovedOut' ? 'Warga Pindah' : searchResult.type === 'Birth' ? 'Kelahiran' : 'Kematian'}</b> untuk memperbarui struktur Buku Sensus Warga.
                                        </p>
                                      )}
                                    </div>

                                    {/* Warnings / Terms */}
                                    <div className="flex items-center gap-2 mt-4 text-[10px] text-slate-400 font-bold leading-normal">
                                      <Shield size={14} className="text-slate-300 flex-shrink-0" />
                                      Autentisitas sistem dijamin menggunakan sandi kriptografis validasi RT 02.
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* ACTIONS TOOLBAR */}
                              <div className="pt-6 border-t border-slate-100 flex flex-wrap gap-4 justify-between items-center">
                                <div className="flex flex-wrap gap-3">
                                  {/* Re-download PDF of Letter if approved */}
                                  {(searchResult.category === 'Surat' || searchResult.applicantName || searchResult.requestType || searchResult.letterNumber) && 
                                   (searchResult.status === 'Disetujui' || searchResult.status === 'Approved' || searchResult.status === 'Selesai' || searchResult.status === 'Completed') && (
                                    <button 
                                      onClick={async () => {
                                        try {
                                          toast.info('Menyiapkan berkas PDF resmi...');
                                          await generateSuratPengantar(searchResult, pdfConfig, false);
                                          toast.success('Surat digital berhasil diunduh.');
                                        } catch (err) {
                                          console.error(err);
                                          toast.error('Gagal mengunduh dokumen.');
                                        }
                                      }}
                                      className="flex items-center gap-2 px-6 py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs uppercase tracking-widest rounded-2xl transition-colors shadow-lg shadow-2xs active:scale-95 cursor-pointer"
                                    >
                                      <Download size={16} /> Unduh Surat Resmi (PDF)
                                    </button>
                                  )}

                                  {/* Report Receipt PDF */}
                                  {searchResult.category === 'Laporan' && (
                                    <button 
                                      onClick={() => {
                                        try {
                                          generateReportReceiptPDF(searchResult, pdfConfig);
                                          toast.success('Tanda terima laporan berhasil diunduh.');
                                        } catch (err) {
                                          console.error(err);
                                          toast.error('Gagal membuat cetak struk.');
                                        }
                                      }}
                                      className="flex items-center gap-2 px-6 py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs uppercase tracking-widest rounded-2xl transition-colors shadow-md active:scale-95 cursor-pointer"
                                    >
                                      <Download size={14} /> Unduh Tanda Terima (PDF)
                                    </button>
                                  )}

                                  {/* Contact RT on WhatsApp */}
                                  <button 
                                    onClick={() => {
                                      const text = `Halo Pak RT, saya ingin menanyakan status pendaftaran dengan ID: *${searchResult.id}* berkategori *${searchResult.category || 'Berkas'}* atas nama *${searchResult.applicantName || searchResult.reporterName || searchResult.guestName || searchResult.name || 'Warga'}*. Mohon bantuannya untuk diperiksa. Terima kasih.`;
                                      window.open(`https://wa.me/${(pdfConfig.rtPhone || '6285961194621').toString().replace(/^0/, '62').replace(/\D/g, '')}?text=${encodeURIComponent(text)}`, '_blank');
                                    }}
                                    className="flex items-center gap-2 px-6 py-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs uppercase tracking-widest rounded-2xl transition-colors cursor-pointer border border-slate-200"
                                  >
                                    <MessageCircle size={14} className="text-emerald-500" /> Hubungi Ketua RT
                                  </button>
                                </div>

                                <button 
                                  onClick={() => setSearchResult(null)}
                                  className="px-5 py-3 text-xs font-semibold text-slate-400 hover:text-slate-600 uppercase tracking-wider transition-colors cursor-pointer"
                                >
                                  Tutup Detail
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Informative Bento Feature Cards for Public Usability */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="bg-amber-50/50 p-8 md:p-10 rounded-[3rem] border border-amber-100/80 flex items-start gap-6 shadow-sm">
                  <div className="p-4 bg-white text-amber-600 rounded-2xl shadow-md shadow-2xs h-fit">
                    <ShieldAlert size={28} />
                  </div>
                  <div>
                    <h4 className="text-lg font-semibold text-amber-900 tracking-tight">Otentikasi Aman & Validasi QR</h4>
                    <p className="text-sm text-amber-800/80 mt-2 font-medium leading-relaxed">
                      Sistem pelayanan berkas dilengkapi <b>kode autentikasi pengaman</b> eksklusif. Lembaga publik rujukan luar (seperti Kelurahan, Bank, atau KUA) dapat memverifikasi keabsahan dokumen warga dengan mengetik kode ID di portal ini secara langsung.
                    </p>
                  </div>
                </div>

                <div className="bg-indigo-50/50 p-8 md:p-10 rounded-[3rem] border border-indigo-100/80 flex items-start gap-6 shadow-sm">
                  <div className="p-4 bg-white text-indigo-600 rounded-2xl shadow-md shadow-2xs h-fit">
                    <History size={28} />
                  </div>
                  <div>
                    <h4 className="text-lg font-semibold text-indigo-900 tracking-tight">Pencatatan Seluler Mandiri</h4>
                    <p className="text-sm text-indigo-800/80 mt-2 font-medium leading-relaxed">
                      Untuk menjamin privasi kedaulatan data kependudukan luar, seluruh transaksi Anda terekam otomatis di memori lokal seluler Anda. Tidak dipasarkan secara komersial dan dilindungi enkripsi Firestore internal rukun tetangga.
                    </p>
                  </div>
                </div>
              </div>

              {/* LOCAL SERVICE HISTORY LIST BLOCK */}
              <div className="bg-white p-8 md:p-12 rounded-[3.5rem] border border-slate-100 shadow-2xl shadow-2xs space-y-8">
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6 pb-6 border-b border-slate-100">
                  <div>
                    <h3 className="text-xl font-semibold text-slate-900 tracking-tight">Riwayat Log Lokal Anda ({localHistory.length})</h3>
                    <p className="text-xs font-medium text-slate-400 mt-1">Daftar berkas atau pengajuan yang diajukan dari perangkat browser ini.</p>
                  </div>

                  {localHistory.length > 0 && (
                    <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-center w-full xl:w-auto">
                      {/* FILTER LOCAL SEARCH PILLS */}
                      <div className="relative flex-1 sm:w-64">
                        <input 
                          className="w-full py-2.5 pl-10 pr-4 bg-slate-100 border border-slate-200/80 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-indigo-500 transition-colors"
                          placeholder="Cari riwayat lokal..."
                          value={historySearchTerm}
                          onChange={e => setHistorySearchTerm(e.target.value)}
                        />
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                      </div>

                      {/* Filter pill tabs row */}
                      <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-2xl w-fit">
                        {([
                          { id: 'all', label: 'Semua' },
                          { id: 'Surat', label: 'Surat' },
                          { id: 'Laporan', label: 'Aduan' },
                          { id: 'Tamu', label: 'Tamu' },
                          { id: 'Mutasi', label: 'Mutasi' },
                          { id: 'Sewa', label: 'Sewa' }
                        ] as const).map(tabOpt => (
                          <button
                            key={tabOpt.id}
                            onClick={() => setHistoryFilter(tabOpt.id as any)}
                            className={`px-3 py-1.5 rounded-xl text-[10px] font-semibold uppercase transition-colors tracking-wider ${
                              historyFilter === tabOpt.id 
                                ? 'bg-white text-indigo-600 shadow-sm' 
                                : 'text-slate-400 hover:text-slate-600'
                            }`}
                          >
                            {tabOpt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {filteredHistory.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {filteredHistory.map((item, idx) => {
                      const isProcessed = ['disetujui', 'selesai', 'approved', 'tuntas', 'completed', 'terverifikasi', 'aktif'].includes((item.status || '').toLowerCase().trim());
                      const isRejected = ['ditolak', 'rejected', 'ditangguhkan'].includes((item.status || '').toLowerCase().trim());
                      
                      return (
                        <motion.div 
                          key={idx} 
                          whileHover={{ y: -5, boxShadow: "0 20px 25px -5px rgb(0 0 0 / 0.05)" }}
                          onClick={() => handleQuickTrack(item.id)}
                          className="bg-white p-6 rounded-[2.5rem] border border-slate-100 hover:border-indigo-100 shadow-xl shadow-2xs cursor-pointer transition-colors group relative overflow-hidden flex flex-col justify-between"
                        >
                          {/* Inner rounded glow inside element */}
                          <div className="absolute top-0 right-0 w-24 h-24 bg-slate-50 rounded-full -mr-12 -mt-12 group-hover:bg-indigo-50/50 transition-colors duration-500" />
                          
                          <div className="relative z-10 space-y-4">
                            <div className="flex justify-between items-start">
                              <div className={`p-3.5 rounded-2xl shadow-sm ${
                                item.category === 'Surat' ? 'bg-indigo-600 text-white' :
                                item.category === 'Laporan' ? 'bg-amber-600 text-white' :
                                item.category === 'Tamu' ? 'bg-emerald-600 text-white' :
                                item.category === 'Sewa' ? 'bg-teal-600 text-white' : 'bg-pink-600 text-white'
                              }`}>
                                {item.category === 'Surat' && <FileText size={20}/>}
                                {item.category === 'Laporan' && <AlertTriangle size={20}/>}
                                {item.category === 'Tamu' && <UserCheck size={20}/>}
                                {item.category === 'Mutasi' && <Users size={20}/>}
                                {item.category === 'Sewa' && <Building size={20}/>}
                              </div>
                              <div className="flex flex-col items-end gap-1.5">
                                <span className={`px-3.5 py-1 rounded-full text-[9px] font-semibold uppercase tracking-widest ${
                                  isProcessed ? 'bg-emerald-100 text-emerald-600' :
                                  isRejected ? 'bg-rose-100 text-rose-600' :
                                  'bg-amber-100 text-amber-600'
                                }`}>
                                  {item.status || 'Terkirim'}
                                </span>
                                <span className="text-[10px] font-mono font-bold text-slate-300 uppercase tracking-widest">#{item.id.slice(-6)}</span>
                              </div>
                            </div>
                            
                            <div>
                              <h3 className="text-lg font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors tracking-tight leading-snug">{item.title}</h3>
                              <p className="text-[11px] font-bold text-slate-400 mt-2 flex items-center gap-1.5">
                                <Calendar size={12} />
                                {new Date(item.date || item.createdAt || Date.now()).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                              </p>
                            </div>
                          </div>

                          <div className="relative z-10 pt-4 mt-4 border-t border-slate-100/80 flex justify-between items-center text-slate-400">
                            <div className="flex items-center gap-1.5">
                              <div className={`w-2 h-2 rounded-full ${
                                isProcessed ? 'bg-emerald-500' :
                                isRejected ? 'bg-rose-500' : 'bg-amber-500 '
                              }`} />
                              <span className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">Log: {item.category}</span>
                            </div>
                            
                            <div className="flex items-center gap-1">
                              <span className="text-[9px] font-semibold uppercase tracking-wider text-indigo-600 opacity-0 group-hover:opacity-100 transition-opacity pr-2">Lacak Detail</span>
                              <button 
                                onClick={(e) => handleDeleteHistoryItem(item.id, e)}
                                className="p-2 text-slate-300 hover:text-rose-500 bg-slate-50 hover:bg-rose-50 rounded-lg transition-colors"
                                title="Hapus dari daftar lokal"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-20 bg-slate-50/50 rounded-[2.5rem] border-2 border-dashed border-slate-200/50">
                    <div className="w-20 h-20 bg-white shadow-xl shadow-slate-100 rounded-[2rem] flex items-center justify-center text-slate-300 mx-auto mb-6">
                      <History size={36} />
                    </div>
                    {localHistory.length > 0 ? (
                      <>
                        <h4 className="text-xl font-bold text-slate-700 mb-1">Hasil Pencarian Nihil</h4>
                        <p className="text-slate-400 font-medium max-w-sm mx-auto text-sm">Tidak ada riwayat lokal yang sesuai dengan kata kuncinya.</p>
                      </>
                    ) : (
                      <>
                        <h3 className="text-xl font-semibold text-slate-800 mb-2">Belum Ada Riwayat Pelayanan</h3>
                        <p className="text-slate-400 font-semibold max-w-sm mx-auto text-xs leading-normal">
                          Saat Anda melakukan pengajuan Surat Pengantar, melaporkan warga yang bermalam, atau mendaftar mutasi rukun tetangga, riwayat lengkap Anda akan tercatat otomatis di panel ini.
                        </p>
                      </>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          );
        })()}
      <Modal
        isOpen={showPdfPreviewModal}
        onClose={() => {
          setShowPdfPreviewModal(false);
          if (previewPdfBlobUrl) {
            URL.revokeObjectURL(previewPdfBlobUrl);
            setPreviewPdfBlobUrl(null);
          }
        }}
        title="Pratinjau Lembar Surat Resmi (A4)"
        maxWidth="max-w-4xl"
      >
        <div className="space-y-4">
          <div className="bg-slate-100 rounded-2xl p-2 h-[70vh] w-full overflow-hidden border border-slate-200 flex items-center justify-center">
            {previewLoading ? (
              <div className="text-center p-8">
                <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                <p className="text-sm font-bold text-slate-600">Menyusun dokumen surat PDF...</p>
              </div>
            ) : previewPdfBlobUrl ? (
              <iframe
                src={previewPdfBlobUrl}
                className="w-full h-full rounded-xl border-none"
                title="Pratinjau Surat PDF"
              />
            ) : (
              <div className="text-center p-8">
                <p className="text-sm font-bold text-rose-500">Gagal memuat pratinjau surat.</p>
              </div>
            )}
          </div>
          <div className="flex justify-between items-center pt-2">
            <p className="text-xs text-slate-400 font-medium">
              * Dokumen ini telah diverifikasi & disahkan oleh Pengurus RT 002.
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                setShowPdfPreviewModal(false);
                if (previewPdfBlobUrl) {
                  URL.revokeObjectURL(previewPdfBlobUrl);
                  setPreviewPdfBlobUrl(null);
                }
              }}
            >
              Tutup Pratinjau
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
};
