import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FileText, AlertTriangle, History, Clock, Sparkles, Eye,
  UserPlus, ShieldAlert, ShieldCheck, Building
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { PdfConfig, House } from '../../types';
import { deepSanitize, safeJsonStringify } from '../../services/databaseService';
import { GuestReportForm } from '../GuestReportForm';
import { LetterRequestTab } from './services/LetterRequestTab';
import { ReportSubmitTab } from './services/ReportSubmitTab';
import { MutationReportTab } from './services/MutationReportTab';
import { RentalReportTab } from './services/RentalReportTab';
import { HistoryTrackerTab } from './services/HistoryTrackerTab';

type ServiceTab = 'surat' | 'lapor' | 'tamu' | 'mutasi' | 'sewa' | 'history';
const VALID_TABS: ServiceTab[] = ['surat', 'lapor', 'tamu', 'mutasi', 'sewa', 'history'];

interface PublicServicesProps {
  pdfConfig: PdfConfig;
  houses?: House[];
}

export const PublicServices: React.FC<PublicServicesProps> = ({ pdfConfig, houses = [] }) => {
  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const initialTab: ServiceTab =
    tabParam && VALID_TABS.includes(tabParam as ServiceTab) ? (tabParam as ServiceTab) : 'surat';
  const initialHouseId = searchParams.get('houseId') || '';
  const trackParam = searchParams.get('id') || searchParams.get('track') || '';
  const typeParam = searchParams.get('type') || searchParams.get('surat') || '';
  const initialRequestType =
    typeParam && (typeParam.toLowerCase().includes('bulog') || typeParam.toLowerCase().includes('beras'))
      ? 'Surat Rekomendasi Bantuan Beras (Bulog)'
      : undefined;

  const [activeTab, setActiveTab] = useState<ServiceTab>(trackParam ? 'history' : initialTab);
  const [localHistory, setLocalHistory] = useState<any[]>([]);
  const [accessCode, setAccessCode] = useState('');

  useEffect(() => {
    try {
      const stored = localStorage.getItem('userRequestHistory');
      if (stored) setLocalHistory(JSON.parse(stored));
    } catch (e) {
      console.error('Error reading history', e);
    }
  }, []);

  useEffect(() => {
    if (trackParam) {
      setActiveTab('history');
    } else if (initialRequestType) {
      setActiveTab('surat');
    } else if (tabParam && VALID_TABS.includes(tabParam as ServiceTab)) {
      setActiveTab(tabParam as ServiceTab);
    }
  }, [tabParam, trackParam, initialRequestType]);

  const saveToHistory = useCallback((item: any) => {
    setLocalHistory((prev) => {
      const updated = [item, ...prev];
      try {
        localStorage.setItem('userRequestHistory', safeJsonStringify(deepSanitize(updated)));
      } catch (e) {
        console.error('Error saving history', e);
      }
      return updated;
    });
  }, []);

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.05 } },
  };

  return (
    <motion.div 
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="max-w-6xl mx-auto px-3.5 sm:px-4 py-6 sm:py-8 mb-24 font-sans"
    >
      {/* Clean Modern Hero Section dengan Animasi Soft Floating */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="relative bg-white rounded-3xl md:rounded-[2.5rem] p-5 sm:p-8 md:p-12 text-slate-900 border border-slate-200/70 shadow-sm mb-6 sm:mb-10 overflow-hidden"
      >
        {/* Animated Background Glow Orbs */}
        <motion.div 
          animate={{ scale: [1, 1.15, 1], opacity: [0.5, 0.8, 0.5] }}
          transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
          className="absolute top-0 right-0 w-96 h-96 bg-indigo-50/70 rounded-full blur-3xl pointer-events-none" 
        />
        <motion.div 
          animate={{ scale: [1, 1.2, 1], opacity: [0.4, 0.7, 0.4] }}
          transition={{ duration: 10, repeat: Infinity, ease: "easeInOut", delay: 1 }}
          className="absolute bottom-0 left-0 w-96 h-96 bg-blue-50/60 rounded-full blur-3xl pointer-events-none" 
        />

        <div className="relative z-10 max-w-4xl mx-auto text-center space-y-5">
          <motion.div 
            initial={{ y: 15, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.1 }}
            className="inline-flex items-center gap-2 px-4 py-1.5 bg-indigo-50 border border-indigo-100 rounded-full shadow-xs"
          >
            <Sparkles size={14} className="text-indigo-600 animate-spin-slow" />
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-indigo-700">Layanan Digital Terpadu RT 02</span>
          </motion.div>
          
          <motion.h1 
            initial={{ y: 15, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.2 }}
            className="text-3xl md:text-5xl font-semibold text-slate-900 tracking-tight leading-tight"
          >
            Layanan Warga Mandiri & <br/>
            <span className="text-indigo-600 font-serif italic">
              Respon Cepat Lingkungan.
            </span>
          </motion.h1>
          
          <motion.p 
            initial={{ y: 15, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.3 }}
            className="text-slate-500 font-medium text-xs md:text-sm max-w-2xl mx-auto leading-relaxed"
          >
            Pengajuan surat pengantar mandiri, pelaporan tamu 24 jam, aduan ketertiban lingkungan, hingga mutasi kependudukan terintegrasi.
          </motion.p>

          {/* Clean Features Grid dengan Pastel Glassmorphic Cards */}
          <motion.div 
            initial={{ y: 15, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.4 }}
            className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3 pt-3 max-w-3xl mx-auto text-left"
          >
            {[
              { label: 'Estimasi Selesai', icon: Clock, desc: '1x24 Jam Kerja', bg: 'bg-[#f0f2fe]', border: 'border-indigo-100/80', iconColor: 'text-[#4f46e5]', labelColor: 'text-[#4f46e5]' },
              { label: 'Pelacakan Berkas', icon: Eye, desc: 'Pantau Real-Time', bg: 'bg-[#fff4eb]', border: 'border-amber-100/80', iconColor: 'text-[#ea580c]', labelColor: 'text-[#ea580c]' },
              { label: 'Format Resmi', icon: FileText, desc: 'Cetak PDF Digital', bg: 'bg-[#e8faf0]', border: 'border-emerald-100/80', iconColor: 'text-[#059669]', labelColor: 'text-[#059669]' },
              { label: 'Keamanan Data', icon: ShieldCheck, desc: 'Verifikasi PIN RT', bg: 'bg-[#edf7ff]', border: 'border-sky-100/80', iconColor: 'text-[#0284c7]', labelColor: 'text-[#0284c7]' }
            ].map((item, i) => (
              <motion.div 
                key={i} 
                whileHover={{ y: -4, scale: 1.02 }}
                transition={{ type: "spring", stiffness: 400, damping: 20 }}
                className={`p-4 ${item.bg} border ${item.border} rounded-3xl transition-colors hover:shadow-md cursor-pointer group`}
              >
                <div className={`w-10 h-10 rounded-xl bg-white ${item.iconColor} shadow-2xs flex items-center justify-center mb-2.5 group-hover:scale-110 transition-transform`}>
                  <item.icon size={18} className="stroke-[2.5]" />
                </div>
                <p className={`text-[10px] font-extrabold uppercase tracking-widest ${item.labelColor}`}>{item.label}</p>
                <p className="text-xs font-extrabold text-slate-900 mt-0.5 tracking-tight">{item.desc}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </motion.div>

      {/* Animated Floating Tabs Navigation */}
      <div className="sticky top-[64px] md:top-[80px] z-30 flex justify-center mb-8 md:mb-10 px-4 pointer-events-none">
        <div className="bg-white/95 backdrop-blur-xl p-1.5 rounded-2xl inline-flex shadow-xl shadow-2xs border border-slate-200/80 overflow-x-auto no-scrollbar max-w-full pointer-events-auto">
          {[
            { id: 'surat', label: 'Layanan Surat', icon: FileText },
            { id: 'tamu', label: 'Lapor Tamu', icon: ShieldAlert },
            { id: 'lapor', label: 'Aduan Warga', icon: AlertTriangle },
            { id: 'mutasi', label: 'Mutasi Warga', icon: UserPlus },
            { id: 'sewa', label: 'Lapor Sewa', icon: Building },
            { id: 'history', label: 'Cek Status', icon: History }
          ].map(tab => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`
                  relative flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold tracking-wide transition-colors cursor-pointer whitespace-nowrap active:scale-95
                  ${isActive 
                    ? 'text-white' 
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'}
                `}
              >
                {isActive && (
                  <motion.div 
                    layoutId="activeCleanTabIndicator"
                    className="absolute inset-0 bg-gradient-to-r from-[#6366f1] via-[#5452f6] to-[#7c3aed] rounded-xl shadow-md shadow-2xs"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
                <tab.icon size={15} strokeWidth={2.5} className="relative z-10" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'tamu' && (
          <motion.div
            key="tamu"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="max-w-2xl mx-auto"
          >
            <GuestReportForm onClose={() => setActiveTab('surat')} houses={houses} />
          </motion.div>
        )}

        {activeTab === 'surat' && (
          <LetterRequestTab
            pdfConfig={pdfConfig}
            initialHouseId={initialHouseId}
            initialRequestType={initialRequestType}
            accessCode={accessCode}
            setAccessCode={setAccessCode}
            onSaveHistory={saveToHistory}
          />
        )}

        {activeTab === 'lapor' && (
          <ReportSubmitTab
            pdfConfig={pdfConfig}
            houses={houses}
            initialHouseId={initialHouseId}
            accessCode={accessCode}
            setAccessCode={setAccessCode}
            onSaveHistory={saveToHistory}
          />
        )}

        {activeTab === 'mutasi' && (
          <MutationReportTab
            pdfConfig={pdfConfig}
            initialHouseId={initialHouseId}
            accessCode={accessCode}
            setAccessCode={setAccessCode}
            onSaveHistory={saveToHistory}
          />
        )}

        {activeTab === 'sewa' && (
          <RentalReportTab onSaveHistory={saveToHistory} />
        )}

        {activeTab === 'history' && (
          <HistoryTrackerTab
            pdfConfig={pdfConfig}
            localHistory={localHistory}
            setLocalHistory={setLocalHistory}
            initialTrackId={trackParam || undefined}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
};
