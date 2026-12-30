import React, { useState, useEffect, useMemo } from 'react';
import { 
  getIndonesianMonthYear, 
  generateMonthOptions, 
  isMonthMatch,
  calculateAge
} from '../../src/utils/dateUtils';
const BillDetailModal = React.lazy(() => import('./BillDetailModal').then(m => ({ default: m.BillDetailModal })));
const ResidentAnalytics = React.lazy(() => import('./ResidentAnalytics').then(m => ({ default: m.ResidentAnalytics })));
import { ResidentCard } from './ResidentCard';
const DemographicAnalytics = React.lazy(() => import('./DemographicAnalytics').then(m => ({ default: m.DemographicAnalytics })));
import { ResidentTableView } from './resident/ResidentTableView';
import { ResidentGridView } from './resident/ResidentGridView';
const ResidentIuranManager = React.lazy(() => import('./resident/ResidentIuranManager').then(m => ({ default: m.ResidentIuranManager })));
const ResidentRegistrationList = React.lazy(() => import('./resident/ResidentRegistrationList').then(m => ({ default: m.ResidentRegistrationList })));
const ResidentDetailDrawer = React.lazy(() => import('./resident/ResidentDetailDrawer').then(m => ({ default: m.ResidentDetailDrawer })));
const AddEditResidentModal = React.lazy(() => import('./resident/modals/AddEditResidentModal').then(m => ({ default: m.AddEditResidentModal })));
const PaymentModal = React.lazy(() => import('./resident/modals/PaymentModal').then(m => ({ default: m.PaymentModal })));
const EditPaymentModal = React.lazy(() => import('./resident/modals/EditPaymentModal').then(m => ({ default: m.EditPaymentModal })));
import { ResidentStats } from './resident/ResidentStats';
import { ResidentControls } from './resident/ResidentControls';
const ExcelImportModal = React.lazy(() => import('./resident/ExcelImportModal').then(m => ({ default: m.ExcelImportModal })));
import { useFinancial } from '../../context/FinancialContext';
const PopulationReportManager = React.lazy(() => import('./PopulationReportManager').then(m => ({ default: m.PopulationReportManager })));
const UpdateRequestManager = React.lazy(() => import('./UpdateRequestManager').then(m => ({ default: m.UpdateRequestManager })));
const GuestManager = React.lazy(() => import('./GuestManager').then(m => ({ default: m.GuestManager })));
const HealthManagement = React.lazy(() => import('./HealthManagement').then(m => ({ default: m.HealthManagement })));
const OfficialManagement = React.lazy(() => import('./OfficialManagement').then(m => ({ default: m.OfficialManagement })));
import { getHouseWasteTier, getHouseWasteFee } from '../../constants';
import { 
  Search, Filter, Grid, List, UserPlus, Download, Upload, 
  Trash2, Edit2, MoreHorizontal, CheckCircle, XCircle, AlertCircle, Droplets, Trash,
  Users, Home, X, Phone, Shield, Calendar, MapPin, Activity,
  ChevronRight, CreditCard, Mail, User, DollarSign, LayoutList, FileText, Printer,
  PieChart as PieChartIcon, ChevronDown, Settings, MoreVertical, FileClock, FileEdit,
  ShieldAlert, Briefcase, ArrowLeft, Sliders, Check, FileSpreadsheet, Sparkles, ShieldCheck
} from 'lucide-react';
import { House, Report, Official, CashFlow, PdfConfig, PaymentStatus, ResidentRegistration, Bill, Role, OccupantHistoryItem } from '../../types';
const OccupantTransitionModal = React.lazy(() => import('./resident/OccupantTransitionModal').then(m => ({ default: m.OccupantTransitionModal })));
import { HouseMap } from '../HouseMap';
// PDF service imported dynamically
import { 
  batchUpdateHouses, 
  deleteHouseFromDb, 
  updateHouseData, 
  addHouse, 
  generateAllAccessCodes, 
  addTransactionToDb, 
  addIuranPaymentToDb, 
  deleteIuranPaymentFromDb, 
  updateResidentRegistrationInDb, 
  deleteResidentRegistrationFromDb, 
  updateIuranPaymentInDb, 
  formatHouseId, 
  addBillToDb, 
  updateBillInDb, 
  updateGuestReportInDb,
  addPopulationLogToDb, 
  addPopulationReportToDb,
  updatePopulationReportToDb,
  deletePopulationReportFromDb,
  markPopulationLogsAsGenerated,
  unmarkPopulationLogsAsGenerated,
  setDocumentInCollection,
  syncHouseToSocialAidPrograms,
  logAction,
  handleFirestoreError,
  OperationType
} from '../../services/databaseService';
// Lazy loaded report & document services to minimize initial chunk size
const getPdfService = () => import('../../services/pdfService');
const getExcelService = () => import('../../services/excelService');
import { sendWhatsAppViaGateway } from '../../services/whatsappService';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';
import { useConfirm, usePrompt } from '../../context/ConfirmContext';
import { useTenant } from '../../context/TenantContext';

interface ResidentManagerProps {
  role: Role;
  houses: House[];
  reports: Report[];
  cashFlow: CashFlow[];
  officials: Official[];
  pdfConfig: PdfConfig;
  iuranPayments: any[];
  bills: Bill[];
  residentRegistrations: ResidentRegistration[];
  guestReports: any[];
  settings: any;
  populationReports: any[];
  setPopulationReports: (reports: any[]) => void;
  populationLogs: any[];
  setPopulationLogs: (logs: any[]) => void;
  updateRequests: any[];
  initialViewMode?: 'grid' | 'table' | 'map' | 'iuran' | 'registrations' | 'analytics' | 'mutations' | 'requests' | 'health' | 'guests' | 'officials';
}

type FilterStatus = 'all' | 'paid' | 'unpaid' | 'occupied' | 'empty' | 'business';

export const ResidentManager: React.FC<ResidentManagerProps> = ({ 
  role,
  houses, reports, cashFlow, officials, pdfConfig, iuranPayments, bills, residentRegistrations, guestReports, settings,
  populationReports, setPopulationReports, populationLogs, setPopulationLogs, updateRequests,
  initialViewMode = 'grid'
}) => {
  const confirm = useConfirm();
  const { currentTenant, isSupervising } = useTenant();
  const prompt = usePrompt();
  const [viewMode, setViewMode] = useState<'grid' | 'table' | 'map' | 'iuran' | 'registrations' | 'analytics' | 'mutations' | 'requests' | 'health' | 'guests' | 'officials'>('grid');
  const [isExcelImportOpen, setIsExcelImportOpen] = useState(false);
  
  useEffect(() => {
    if (initialViewMode) {
      if (initialViewMode as string === 'residents') {
        setViewMode('grid');
      } else {
        setViewMode(initialViewMode as any);
      }
    }
  }, [initialViewMode]);
  const isStandaloneSubModule = ['mutations', 'health', 'officials', 'requests', 'guests'].includes(viewMode);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchTerm]);
  const [selectedHouseForBills, setSelectedHouseForBills] = useState<House | null>(null);
  const [filterStatus, setFilterStatus] = useState<any>('all');
  const [filterResidenceType, setFilterResidenceType] = useState<string>('all');
  const [filterBlock, setFilterBlock] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'name' | 'block'>('block');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectedResident, setSelectedResident] = useState<House | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isActionMenuOpen, setIsActionMenuOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Excel Import Preview States
  const [isExcelPreviewOpen, setIsExcelPreviewOpen] = useState(false);
  const [excelPreviewData, setExcelPreviewData] = useState<any[]>([]);
  const [previewFileName, setPreviewFileName] = useState('');
  const [previewStats, setPreviewStats] = useState({ add: 0, update: 0, invalid: 0 });
  const [previewFilterTab, setPreviewFilterTab] = useState<'all' | 'add' | 'update' | 'invalid'>('all');

  // Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [isEditPaymentModalOpen, setIsEditPaymentModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<any>(null);
  const [targetMonths, setTargetMonths] = useState<string[]>([]);
  
  // Custom Export States
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<'excel' | 'pdf'>('pdf');
  const [exportTarget, setExportTarget] = useState<'all' | 'filtered'>('all');
  const [exportTemplate, setExportTemplate] = useState<'default' | 'bpbd' | 'ktp' | 'umkm' | 'pdam' | 'custom'>('default');
  const [selectedExportCols, setSelectedExportCols] = useState<string[]>([
    'block', 'number', 'headOfFamily', 'phone', 'status', 'residenceType', 'occupants', 'isVerified'
  ]);
  const { 
    selectedMonth, 
    setSelectedMonth, 
    isMonthMatch,
    getPaymentStatus, 
    getArrearsForHouse, 
    summaries
  } = useFinancial();
  const { 
    totalCollected, 
    participationRate, 
    paidHousesCount, 
    unpaidHousesCount, 
    estimatedReceivables, 
    totalArrearsAmount, 
    totalArrearsMonths 
  } = summaries;

  const [payHouse, setPayHouse] = useState<House | null>(null);
  const [payType, setPayType] = useState<'Air' | 'Sampah' | 'Both'>('Sampah');
  const [payAmount, setPayAmount] = useState('20000');
  const [payDate, setPayDate] = useState(new Date().toISOString().split('T')[0]);
  const [payNotes, setPayNotes] = useState('');
  const [payerName, setPayerName] = useState('');

  const occupiedHousesList = houses.filter(h => h.status === 'Occupied');

  useEffect(() => {
    if (payHouse) {
      const wasteFee = getHouseWasteFee(payHouse, settings?.sampahTiers);
      const airFee = settings?.airFee || 0;
      if (payType === 'Sampah') setPayAmount(wasteFee.toString());
      else if (payType === 'Air') setPayAmount((airFee || 35000).toString());
      else setPayAmount((wasteFee + airFee).toString());
    }
  }, [payType, payHouse, settings]);
  const [editingHouseId, setEditingHouseId] = useState<string | null>(null);
  const [activeFormTab, setActiveFormTab] = useState<'basic' | 'demographics' | 'family'>('basic');
  
  // Form State
  const [formData, setFormData] = useState({
    headOfFamily: '',
    gender: 'Laki-laki' as 'Laki-laki' | 'Perempuan',
    birthDate: '',
    ownerName: '', // NEW: Nama Pemilik
    ownerPhone: '', // NEW: Kontak Pemilik
    block: '',
    number: '',
    phone: '',
    status: 'Occupied',
    residenceType: 'Tetap', // Default to Tetap (Pemilik)
    paymentStatusAir: PaymentStatus.UNPAID,
    paymentStatusSampah: PaymentStatus.UNPAID,
    occupants: 1,
    nik: '',
    kkNumber: '',
    birthPlace: '',
    maritalStatus: 'Belum Kawin' as any,
    bloodType: '-' as any,
    nationality: 'WNI',
    ktpStatus: 'Sesuai Domisili' as any,
    addressKtp: '',
    bpjsStatus: 'Tidak Ada' as any,
    job: '',
    education: '',
    jobCategory: '',
    hasBusiness: false,
    businessName: '',
    businessCategory: 'Kuliner & Minuman',
    businessDescription: '',
    businessPhone: '',
    businessLocation: 'Di Rumah / Kavling',
    isUmkmRegistered: false,
    vehicleCount: 0,
    twoWheelCount: 0,
    fourWheelCount: 0,
    pregnantCount: 0,
    babyCount: 0,
    toddlerCount: 0,
    teenagerCount: 0,
    adultCount: 0,
    elderlyCount: 0,
    widowCount: 0,
    childCount: 0,
    isPKH: false,
    isBLT: false,
    isBPNT: false,
    isBansosLain: false,
    bansosLainName: '',
    isDisability: false,
    disabilityCount: 0,
    isOrphan: false,
    orphanCount: 0,
    economicStatus: 'Sejahtera',
    religion: '',
    rondaExempt: false,
    isOutOfTown: false,
    hasGuest: false,
    isIsoman: false,
    vaccinationStatus: 'Belum' as any,
    specialNotes: '',
    housePhotoUrl: '',
    ktpUrl: '',
    kkUrl: '',
    joiningDate: new Date().toISOString().split('T')[0],
    isVerified: true,
    isInitialData: false, 
    pbbStatus: 'Belum Diambil',
    pbbYear: new Date().getFullYear().toString(),
    pbbProofAtRt: 'Belum Ada',
    pbbPaymentStatus: 'Belum Lunas',
    pbbSpptAtRt: 'Belum Ada',
    pbbNop: '',
    pbbTaxpayerName: '',
    pbbPaidDate: '',
    pbbAmount: 0,
    pbbNotes: '',
    generateMutationLog: true,
    familyMembers: [] as { id?: string; name: string; relation: 'Suami' | 'Istri' | 'Anak' | 'Menantu' | 'Cucu' | 'Orang Tua' | 'Mertua' | 'Saudara' | 'Keponakan' | 'Kakek/Nenek' | 'Pembantu' | 'Famili Lain'; nik?: string; birthDate?: string; gender?: 'Laki-laki' | 'Perempuan'; job?: string }[],
    useManualDemographics: false,
    accessCode: '',
    pdamStatus: 'Terpasang' as 'Terpasang' | 'Belum Terpasang' | 'Hilang' | 'Bermasalah / Rusak' | 'Dalam Proses Pengajuan',
    pdamMeterNumber: '',
    pdamLostDate: '',
    pdamNotes: '',
    pdamInstallDate: '',
    pdamSubmissionDate: '',
    tags: [] as string[],
    wasteTier: undefined as 'Umum' | 'PKH' | 'PNS' | undefined,
    rondaExemptReason: '',
    rondaPoints: 0,
    rondaDutyCount: 0,
    ownerRelationship: '',
    buildingCondition: 'Baik' as 'Baik' | 'Terlantar' | 'Tidak Terawat',
    certificateStatus: 'Tidak' as 'Ya' | 'Tidak' | 'Dalam Proses' | 'Belum',
    hasStructuralModification: false
  });

  // State dialog deteksi transisi pergantian penghuni
  const [transitionModalData, setTransitionModalData] = useState<{
    oldHouse: House;
    newFormData: any;
  } | null>(null);

  // Auto calculate demographics based on family members
  useEffect(() => {
    // Collect all residents to check ages
    const residents = [];
    
    // Add Head of Family
    if (formData.birthDate) {
      residents.push({
        age: calculateAge(formData.birthDate),
        gender: formData.gender,
        maritalStatus: formData.maritalStatus
      });
    }

    // Add Family Members
    formData.familyMembers.forEach(m => {
      if (m.birthDate) {
        residents.push({
          age: calculateAge(m.birthDate),
          gender: m.gender || 'Laki-laki'
        });
      }
    });

    if (formData.useManualDemographics) {
      const manualOccupants = (formData.babyCount || 0) + 
                             (formData.toddlerCount || 0) + 
                             (formData.childCount || 0) + 
                             (formData.teenagerCount || 0) + 
                             (formData.adultCount || 0) + 
                             (formData.elderlyCount || 0);
      
      if (manualOccupants !== formData.occupants) {
        setFormData(prev => ({ ...prev, occupants: manualOccupants }));
      }
      return;
    }

    if (residents.length > 0 || formData.familyMembers.length >= 0) {
      const counts = {
        babyCount: residents.filter(r => r.age < 1).length,
        toddlerCount: residents.filter(r => r.age >= 1 && r.age <= 5).length,
        childCount: residents.filter(r => r.age > 5 && r.age <= 12).length,
        teenagerCount: residents.filter(r => r.age > 12 && r.age <= 18).length,
        adultCount: residents.filter(r => r.age > 18 && r.age <= 55).length,
        elderlyCount: residents.filter(r => r.age > 55).length,
        widowCount: residents.filter(r => r.maritalStatus === 'Janda' || r.maritalStatus === 'Duda').length,
        occupants: 1 + formData.familyMembers.length
      };

      // Check if any count is different from current formData to avoid infinite loop
      const hasChanged = 
        counts.babyCount !== formData.babyCount ||
        counts.toddlerCount !== formData.toddlerCount ||
        counts.childCount !== formData.childCount ||
        counts.teenagerCount !== formData.teenagerCount ||
        counts.adultCount !== formData.adultCount ||
        counts.elderlyCount !== formData.elderlyCount ||
        counts.widowCount !== formData.widowCount ||
        counts.occupants !== formData.occupants;

      if (hasChanged) {
        setFormData(prev => ({
          ...prev,
          ...counts
        }));
      }
    }
  }, [
    formData.birthDate, 
    formData.familyMembers, 
    formData.maritalStatus, 
    formData.useManualDemographics,
    formData.babyCount,
    formData.toddlerCount,
    formData.childCount,
    formData.teenagerCount,
    formData.adultCount,
    formData.elderlyCount
  ]);

  const handleGenerateAllPins = async () => {
    const isConfirmed = await confirm({
      title: 'Generate PIN Warga',
      message: 'Apakah Anda yakin ingin meng-generate PIN untuk semua warga yang belum memiliki PIN? Ini akan memudahkan warga untuk login ke aplikasi.',
      confirmLabel: 'Generate PIN'
    });

    if (isConfirmed) {
      setIsGenerating(true);
      try {
          const count = await generateAllAccessCodes(houses);
          if (count > 0) {
            toast.success(`PIN berhasil di-generate untuk ${count} warga yang belum memiliki PIN.`);
          } else {
            toast.info('Semua data warga sudah memiliki PIN. Tidak ada PIN baru yang di-generate.');
          }
      } catch (e) {
          handleFirestoreError(e, OperationType.UPDATE, "houses");
          toast.error('Gagal meng-generate PIN.');
      } finally {
          setIsGenerating(false);
      }
    }
  };

  const handleCleanupPlaceholders = async () => {
    const isConfirmed = await confirm({
        title: 'Bersihkan Data Default',
        message: 'Aksi ini akan mengubah status semua data dengan nama default "Warga [Blok]-[Nomor]" menjadi "Kosong" (Empty) dan mengosongkan detail data mereka. Apakah Anda yakin ingin melanjutkan?',
        confirmLabel: 'Ya, Bersihkan',
        isDanger: true
    });

    if (isConfirmed) {
        const verification = await prompt({
            title: 'Konfirmasi Keamanan',
            message: 'Ketik "BERSIHKAN" untuk mengonfirmasi pembersihan data warga default:',
            confirmLabel: 'Bersihkan Sekarang',
            placeholder: 'BERSIHKAN',
            isDanger: true
        });

        if (verification !== 'BERSIHKAN') {
            if (verification !== null) toast.error('Verifikasi gagal. Kata kunci tidak cocok.');
            return;
        }
        
        setIsGenerating(true);
        try {
            const updates = houses
                .filter(h => {
                    // Check for exact match or case-insensitive match
                    const exactMatch = h.headOfFamily === `Warga ${h.block}-${h.number}`;
                    const caseInsensitiveMatch = h.headOfFamily.toLowerCase() === `warga ${h.block}-${h.number}`.toLowerCase();
                    
                    // Check for leading zero variations (e.g. "02" vs "2")
                    const num = parseInt(h.number);
                    const paddedNum = num < 10 ? `0${num}` : `${num}`;
                    const unpaddedNum = `${num}`;
                    
                    const matchPadded = h.headOfFamily.toLowerCase() === `warga ${h.block}-${paddedNum}`.toLowerCase();
                    const matchUnpadded = h.headOfFamily.toLowerCase() === `warga ${h.block}-${unpaddedNum}`.toLowerCase();
                    
                    // Check for variations with spaces (e.g. "Warga C5 - 02")
                    const matchWithSpaces = h.headOfFamily.toLowerCase().replace(/\s+/g, '') === `warga${h.block}-${paddedNum}`.toLowerCase();
                    const matchWithSpacesUnpadded = h.headOfFamily.toLowerCase().replace(/\s+/g, '') === `warga${h.block}-${unpaddedNum}`.toLowerCase();
 
                    // Check for "Warga Blok [Block] No [Number]" pattern
                    const matchVerbose = h.headOfFamily.toLowerCase() === `warga blok ${h.block} no ${paddedNum}`.toLowerCase() ||
                                         h.headOfFamily.toLowerCase() === `warga blok ${h.block} no ${unpaddedNum}`.toLowerCase();
 
                    // Check for "Rumah [Block]-[Number]" pattern (from previous resets)
                    const matchRumah = h.headOfFamily.toLowerCase() === `rumah ${h.block}-${paddedNum}`.toLowerCase() ||
                                       h.headOfFamily.toLowerCase() === `rumah ${h.block}-${unpaddedNum}`.toLowerCase();
 
                    return exactMatch || caseInsensitiveMatch || matchPadded || matchUnpadded || matchWithSpaces || matchWithSpacesUnpadded || matchVerbose || matchRumah;
                })
                .map(h => ({
                    id: h.id,
                    status: 'Empty',
                    headOfFamily: '', // Empty the name as requested
                    phone: '',
                    occupants: 0,
                    familyMembers: [],
                    paymentStatus: PaymentStatus.UNPAID
                }));
 
            if (updates.length === 0) {
                toast.info('Tidak ada data warga default yang ditemukan.');
                return;
            }
 
            await batchUpdateHouses(updates);
            toast.success(`Berhasil mereset ${updates.length} data rumah menjadi status Kosong.`);
        } catch (e) {
            handleFirestoreError(e, OperationType.UPDATE, "houses");
            toast.error('Gagal melakukan cleanup data.');
        } finally {
            setIsGenerating(false);
        }
    }
  };

  const handleDownloadTemplate = async () => {
    const { generateExcelTemplate } = await getExcelService();
    generateExcelTemplate(currentTenant);
  };

  const [isBpbdTemplateSelected, setIsBpbdTemplateSelected] = useState(false);

  const handleGenerateIuranReceiptPDF = async (payment: any, config: PdfConfig) => {
    const { generateIuranReceiptPDF } = await getPdfService();
    generateIuranReceiptPDF(payment, config);
  };

  const handlePerformExport = async () => {
    setIsGenerating(true);
    const resolvedHouses = exportTarget === 'all' ? houses : filteredHouses;
    try {
      if (exportTemplate === 'bpbd' || isBpbdTemplateSelected) {
        if (exportFormat === 'excel') {
          const { generateBPBDVerificationExcel } = await getExcelService();
          await generateBPBDVerificationExcel(resolvedHouses, currentTenant);
          toast.success(`Berhasil mengunduh Formulir Verifikasi BPBD (Excel) untuk ${resolvedHouses.length} unit huntap!`);
        } else {
          const { generateBPBDVerificationReportPDF } = await getPdfService();
          await generateBPBDVerificationReportPDF(resolvedHouses, pdfConfig);
          toast.success(`Berhasil mencetak Formulir Verifikasi BPBD (PDF Resmi) untuk ${resolvedHouses.length} unit huntap!`);
        }
      } else {
        if (exportFormat === 'excel') {
          const { generateProfessionalExcel } = await getExcelService();
          await generateProfessionalExcel(resolvedHouses, selectedExportCols, currentTenant);
          toast.success(`Berhasil mengunduh Excel berisi ${selectedExportCols.length} kolom untuk ${resolvedHouses.length} warga!`);
        } else {
          const { generateResidentReportPDF } = await getPdfService();
          await generateResidentReportPDF(resolvedHouses, pdfConfig, selectedExportCols);
          toast.success(`Berhasil mencetak PDF berisi ${selectedExportCols.length} kolom untuk ${resolvedHouses.length} warga!`);
        }
      }
      setIsExportModalOpen(false);
    } catch (error) {
      console.error(error);
      toast.error('Gagal mengekspor data warga.');
    } finally {
      setIsGenerating(false);
    }
  };

  const FIELD_LABELS: Record<string, string> = {
    headOfFamily: 'Kepala Keluarga',
    status: 'Status Hunian',
    residenceType: 'Kepenghunian',
    occupants: 'Jumlah Jiwa',
    phone: 'Kontak WhatsApp',
    ownerName: 'Nama Pemilik',
    ownerPhone: 'WA Pemilik',
    vehicleCount: 'Jumlah Kendaraan',
    pregnantCount: 'Jumlah Ibu Hamil',
    babyCount: 'Jumlah Bayi (<1 thn)',
    toddlerCount: 'Jumlah Balita (1-5 thn)',
    childCount: 'Jumlah Anak (6-12 thn)',
    teenagerCount: 'Jumlah Remaja (13-18 thn)',
    adultCount: 'Jumlah Dewasa (19-55 thn)',
    elderlyCount: 'Jumlah Lansia (>55 thn)',
    widowCount: 'Jumlah Janda/Duda',
    isBPNT: 'Penerima BPNT',
    isDisability: 'Ada Disabilitas',
    disabilityCount: 'Jumlah Disabilitas',
    isOrphan: 'Ada Anak Yatim/Piatu',
    orphanCount: 'Jumlah Anak Yatim/Piatu',
    economicStatus: 'Status Ekonomi',
    paymentStatusAir: 'Status Bayar Air',
    paymentStatusSampah: 'Status Bayar Sampah',
    education: 'Pendidikan',
    jobCategory: 'Pekerjaan',
    religion: 'Agama',
    gender: 'Jenis Kelamin',
    birthDate: 'Tanggal Lahir',
    joiningDate: 'Mulai Menempati',
    hasBusiness: 'Memiliki Usaha / UMKM',
    businessName: 'Nama Usaha / Merek',
    businessCategory: 'Kategori Usaha',
    businessLocation: 'Lokasi Usaha',
    businessPhone: 'Kontak WA Usaha',
    isUmkmRegistered: 'Masuk Katalog UMKM',
    ktpStatus: 'Status Kesesuaian KTP',
    addressKtp: 'Alamat Sesuai KTP'
  };

  const handleUploadExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const { parseExcelFile } = await getExcelService();
      const parsedData = await parseExcelFile(file);
      const previewRows: any[] = [];
      let addCount = 0;
      let updateCount = 0;
      let invalidCount = 0;

      for (const houseData of parsedData) {
        const errors: string[] = [];
        const warnings: string[] = [];
        const changes: { field: string; label: string; from: any; to: any }[] = [];
        let rowStatus: 'add' | 'update' | 'invalid' = 'add';

        // Basic validation
        if (!houseData.block || !houseData.number) {
          errors.push('Informasi Blok & Nomor rumah wajib diisi.');
          rowStatus = 'invalid';
        }

        const block = houseData.block || '';
        const number = houseData.number || '';
        const headOfFamily = houseData.headOfFamily || '-';

        // Find existing house
        let existingHouse: House | undefined = undefined;
        if (block && number) {
          existingHouse = houses.find(
            h => h.block.toLowerCase() === block.toLowerCase() && 
                 h.number.toLowerCase() === number.toLowerCase()
          );
        }

        if (rowStatus !== 'invalid') {
          if (existingHouse) {
            rowStatus = 'update';
            // Compare fields to build proposed changes
            const updates: any = { ...houseData };
            // Don't overwrite headOfFamily if it's empty in Excel
            if (!houseData.headOfFamily || houseData.headOfFamily === '-') {
              delete updates.headOfFamily;
            }

            for (const key in updates) {
              if (key === 'block' || key === 'number') continue;
              const newValue = updates[key];
              const oldValue = (existingHouse as any)[key];

              if (newValue !== undefined && newValue !== oldValue) {
                // If it's a numeric field, skip if basically the same value
                if (typeof oldValue === 'number' && Number(newValue) === oldValue) continue;
                
                changes.push({
                  field: key,
                  label: FIELD_LABELS[key] || key,
                  from: oldValue !== undefined ? oldValue : 'Kosong',
                  to: newValue !== undefined ? newValue : 'Kosong'
                });
              }
            }
          } else {
            rowStatus = 'add';
            // Validation warnings for additions
            if (headOfFamily === '-') {
              warnings.push('Nama kepala keluarga kosong, otomatis diisi "-"');
            }
          }
        }

        if (rowStatus === 'add') addCount++;
        else if (rowStatus === 'update') updateCount++;
        else if (rowStatus === 'invalid') invalidCount++;

        previewRows.push({
          block,
          number,
          headOfFamily,
          status: rowStatus,
          errors,
          warnings,
          changes,
          parsedData: houseData,
          existingHouse
        });
      }

      setExcelPreviewData(previewRows);
      setPreviewStats({ add: addCount, update: updateCount, invalid: invalidCount });
      setPreviewFileName(file.name);
      setPreviewFilterTab('all');
      setIsExcelPreviewOpen(true);
    } catch (error) {
      console.error(error);
      toast.error('Gagal membaca & memparsing file Excel.');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } finally {
      setIsUploading(false);
    }
  };

  const handlePerformImportPreview = async () => {
    setIsUploading(true);
    let addedCount = 0;
    let updatedCount = 0;
    let failCount = 0;

    const updatesToApply: any[] = [];
    const addsToApply: any[] = [];

    // Filter out rows with status = 'invalid'
    const validRows = excelPreviewData.filter(row => row.status !== 'invalid');

    for (const previewItem of validRows) {
      const houseData = previewItem.parsedData;
      try {
        if (previewItem.status === 'update' && previewItem.existingHouse) {
          const updates: any = { ...houseData };
          if (!houseData.headOfFamily || houseData.headOfFamily === '-') {
            delete updates.headOfFamily;
          }

          // Check if there are actual changes
          if (previewItem.changes.length > 0) {
            updatesToApply.push({ id: previewItem.existingHouse.id, tenantId: currentTenant?.id || previewItem.existingHouse.tenantId, ...updates });
          }
        } else {
          // Add new house
          addsToApply.push({
            ...houseData,
            tenantId: currentTenant?.id,
            headOfFamily: houseData.headOfFamily || '-',
            location: { x: 0, y: 0 },
            familyMembers: [],
            paymentStatusAir: houseData.paymentStatusAir || PaymentStatus.UNPAID,
            paymentStatusSampah: houseData.paymentStatusSampah || PaymentStatus.UNPAID,
            status: houseData.status || 'Occupied',
            occupants: houseData.occupants !== undefined ? houseData.occupants : 1,
            vehicleCount: houseData.vehicleCount !== undefined ? houseData.vehicleCount : 0,
            pregnantCount: houseData.pregnantCount !== undefined ? houseData.pregnantCount : 0,
            babyCount: houseData.babyCount !== undefined ? houseData.babyCount : 0,
            toddlerCount: houseData.toddlerCount !== undefined ? houseData.toddlerCount : 0,
            teenagerCount: houseData.teenagerCount !== undefined ? houseData.teenagerCount : 0,
            adultCount: houseData.adultCount !== undefined ? houseData.adultCount : 0,
            elderlyCount: houseData.elderlyCount !== undefined ? houseData.elderlyCount : 0,
            childCount: houseData.childCount !== undefined ? houseData.childCount : 0,
            widowCount: houseData.widowCount !== undefined ? houseData.widowCount : 0,
            isBPNT: houseData.isBPNT || false,
            isDisability: houseData.isDisability || false,
            disabilityCount: houseData.disabilityCount !== undefined ? houseData.disabilityCount : 0,
            isOrphan: houseData.isOrphan || false,
            orphanCount: houseData.orphanCount !== undefined ? houseData.orphanCount : 0,
            economicStatus: houseData.economicStatus || 'Sejahtera'
          });
        }
      } catch (err) {
        console.error('Error preparing item:', err);
        failCount++;
      }
    }

    try {
      // Apply updates in batch
      if (updatesToApply.length > 0) {
        await batchUpdateHouses(updatesToApply);
        updatedCount += updatesToApply.length;
      }

      // Apply additions
      for (const add of addsToApply) {
        await addHouse(add);
        addedCount++;
      }

      await logAction('Import Excel', `Berhasil mengimport data warga (Tambah: ${addedCount}, Update: ${updatedCount})`);
      setIsExcelPreviewOpen(false);
      excelPreviewData.splice(0, excelPreviewData.length);
      setExcelPreviewData([]);
      toast.success(`Import data Excel selesai!`, {
        description: `Warga baru ditambah: ${addedCount} • Data diupdate: ${updatedCount} • Lewat/Format salah: ${failCount}`
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "houses");
      toast.error('Gagal memproses data import Excel.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleBulkVerify = async () => {
    if (selectedIds.size === 0) return;
    const isConfirmed = await confirm({
      title: 'Verifikasi Massal',
      message: `Apakah Anda yakin ingin memverifikasi ${selectedIds.size} warga terpilih secara sekaligus?`,
      confirmLabel: 'Verifikasi',
    });
    if (isConfirmed) {
      try {
          const updates = Array.from(selectedIds).map(id => ({ id, isVerified: true }));
          await batchUpdateHouses(updates);
          await logAction('Verifikasi Massal', `Verifikasi ${selectedIds.size} warga terpilih`);
          toast.success('Warga terpilih berhasil diverifikasi.');
          setSelectedIds(new Set());
      } catch (e) {
          handleFirestoreError(e, OperationType.UPDATE, "houses");
          toast.error('Gagal memverifikasi warga.');
      }
    }
  };

  const handleBulkChangeResidenceType = async (type: 'Tetap' | 'Sewa' | 'Rumah Keluarga') => {
    if (selectedIds.size === 0) return;
    const isConfirmed = await confirm({
      title: 'Ubah Kepenghunian Massal',
      message: `Apakah Anda yakin ingin mengubah status kepenghunian ${selectedIds.size} warga terpilih menjadi "${type}" secara sekaligus?`,
      confirmLabel: 'Ubah Status',
    });
    if (isConfirmed) {
      try {
          const updates = Array.from(selectedIds).map(id => ({ id, residenceType: type }));
          await batchUpdateHouses(updates);
          await logAction('Ubah Kepenghunian Massal', `Ubah status kepenghunian ${selectedIds.size} warga terpilih menjadi ${type}`);
          toast.success(`Status kepenghunian terpilih berhasil diubah menjadi ${type}.`);
          setSelectedIds(new Set());
      } catch (e) {
          handleFirestoreError(e, OperationType.UPDATE, "houses");
          toast.error('Gagal mengubah status kepenghunian warga.');
      }
    }
  };

  const handleBulkChangeStatus = async (status: 'Occupied' | 'Empty' | 'Business' | 'Visiting') => {
    if (selectedIds.size === 0) return;
    const label = status === 'Occupied' ? 'Dihuni' : status === 'Empty' ? 'Kosong' : status === 'Business' ? 'Tempat Usaha' : 'Mengunjungi';
    const isConfirmed = await confirm({
      title: 'Ubah Status Hunian Massal',
      message: `Apakah Anda yakin ingin mengubah status hunian ${selectedIds.size} warga terpilih menjadi "${label}" secara sekaligus?`,
      confirmLabel: 'Ubah Status',
    });
    if (isConfirmed) {
      try {
          const updates = Array.from(selectedIds).map(id => ({ id, status }));
          await batchUpdateHouses(updates);
          await logAction('Ubah Status Hunian Massal', `Ubah status hunian ${selectedIds.size} warga terpilih menjadi ${label}`);
          toast.success(`Status hunian terpilih berhasil diubah menjadi ${label}.`);
          setSelectedIds(new Set());
      } catch (e) {
          handleFirestoreError(e, OperationType.UPDATE, "houses");
          toast.error('Gagal mengubah status hunian warga.');
      }
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    const isConfirmed = await confirm({
      title: 'Hapus Massal Warga',
      message: `PERINGATAN: Apakah Anda yakin ingin MENGHAPUS PERMANEN ${selectedIds.size} warga terpilih? Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: 'Hapus Semua',
      isDanger: true,
    });
    if (isConfirmed) {
        try {
            for (const id of Array.from(selectedIds)) {
                const houseToDelete = houses.find(h => h.id === id);
                await deleteHouseFromDb(id);
                
                if (houseToDelete && houseToDelete.status === 'Occupied') {
                  await addPopulationLogToDb({
                    id: Date.now().toString() + Math.random().toString(36).substring(7),
                    type: 'MovedOut',
                    name: houseToDelete.headOfFamily,
                    phone: houseToDelete.phone,
                    houseId: houseToDelete.id,
                    date: new Date().toISOString().split('T')[0],
                    description: 'Data warga dihapus dari sistem (Bulk Delete)',
                    details: {
                      newAddress: '-',
                      reasonForMoving: '-',
                      familyCount: houseToDelete.occupants || 1
                    }
                  });
                }
            }
            await logAction('Hapus Massal Warga', `Hapus ${selectedIds.size} data warga terpilih`);
            toast.success('Warga terpilih berhasil dihapus.');
            setSelectedIds(new Set());
        } catch (e) {
            handleFirestoreError(e, OperationType.DELETE, "houses");
            toast.error('Gagal menghapus warga terpilih.');
        }
    }
  };

  const resetForm = () => {
    setFormData({
      headOfFamily: '',
      gender: 'Laki-laki',
      birthDate: '',
      ownerName: '', // NEW: Reset ownerName
      ownerPhone: '', // NEW: Reset ownerPhone
      block: '',
      number: '',
      phone: '',
      status: 'Occupied',
      residenceType: 'Tetap',
      paymentStatusAir: PaymentStatus.UNPAID,
      paymentStatusSampah: PaymentStatus.UNPAID,
      occupants: 1,
      nik: '',
      kkNumber: '',
      birthPlace: '',
      maritalStatus: 'Belum Kawin' as any,
      bloodType: '-' as any,
      nationality: 'WNI',
      ktpStatus: 'Sesuai Domisili' as any,
      addressKtp: '',
      bpjsStatus: 'Tidak Ada' as any,
      job: '',
      education: '',
      jobCategory: '',
      hasBusiness: false,
      businessName: '',
      businessCategory: 'Kuliner & Minuman',
      businessDescription: '',
      businessPhone: '',
      businessLocation: 'Di Rumah / Kavling',
      isUmkmRegistered: false,
      vehicleCount: 0,
      twoWheelCount: 0,
      fourWheelCount: 0,
      pregnantCount: 0,
      babyCount: 0,
      toddlerCount: 0,
      teenagerCount: 0,
      adultCount: 0,
      elderlyCount: 0,
      widowCount: 0,
      childCount: 0,
      isPKH: false,
      isBLT: false,
      isBPNT: false,
      isBansosLain: false,
      bansosLainName: '',
      isDisability: false,
      disabilityCount: 0,
      isOrphan: false,
      orphanCount: 0,
      economicStatus: 'Sejahtera' as any,
      religion: '',
      rondaExempt: false,
      isOutOfTown: false,
      hasGuest: false,
      isIsoman: false,
      vaccinationStatus: 'Belum' as any,
      specialNotes: '',
      housePhotoUrl: '',
      ktpUrl: '',
      kkUrl: '',
      joiningDate: new Date().toISOString().split('T')[0],
      isVerified: true,
      isInitialData: false,
      pbbStatus: 'Belum Diambil',
      pbbYear: new Date().getFullYear().toString(),
      pbbProofAtRt: 'Belum Ada',
      pbbPaymentStatus: 'Belum Lunas',
      pbbSpptAtRt: 'Belum Ada',
      pbbNop: '',
      pbbTaxpayerName: '',
      pbbPaidDate: '',
      pbbAmount: 0,
      pbbNotes: '',
      generateMutationLog: true,
      familyMembers: [],
      useManualDemographics: false,
      accessCode: '',
      pdamStatus: 'Terpasang',
      pdamMeterNumber: '',
      pdamLostDate: '',
      pdamNotes: '',
      pdamInstallDate: '',
      pdamSubmissionDate: '',
      tags: [],
      wasteTier: undefined,
      rondaExemptReason: '',
      rondaPoints: 0,
      rondaDutyCount: 0,
      ownerRelationship: '',
      buildingCondition: 'Baik',
      certificateStatus: 'Tidak',
      hasStructuralModification: false
    });
    setEditingHouseId(null);
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payHouse) return;

    const currentMonths = targetMonths;
    if (currentMonths.length === 0) {
      toast.error('Pilih setidaknya satu bulan untuk pembayaran.');
      return;
    }

    const isConfirmed = await confirm({
      title: 'Konfirmasi Pembayaran',
      message: `Simpan pembayaran iuran untuk ${payHouse.block}-${payHouse.number} senilai total Rp ${parseInt(payAmount).toLocaleString()}?`,
      confirmLabel: 'Simpan',
      cancelLabel: 'Batal'
    });

    if (!isConfirmed) return;

    try {
      const totalAmount = parseInt(payAmount) || 0;
      const amountPerMonth = Math.floor(totalAmount / currentMonths.length);
      const isCurrentMonthInSelection = currentMonths.some(m => isMonthMatch(getIndonesianMonthYear(new Date()), m));

      // 1. Update House document if current month is included
      if (isCurrentMonthInSelection) {
        const updates: any = {};
        if (payType === 'Air' || payType === 'Both') updates.paymentStatusAir = PaymentStatus.PAID;
        if (payType === 'Sampah' || payType === 'Both') updates.paymentStatusSampah = PaymentStatus.PAID;
        updates.paymentDate = payDate;
        await updateHouseData(payHouse.id, updates);
      }

      // 2. Loop through months and record payments
      for (const monthStr of currentMonths) {
        // Record iuran payment
        await addIuranPaymentToDb({
          houseId: payHouse.id,
          headOfFamily: payHouse.headOfFamily,
          block: payHouse.block,
          number: payHouse.number,
          amount: amountPerMonth,
          type: payType,
          date: new Date(payDate).toISOString(),
          month: monthStr,
          notes: payNotes + (currentMonths.length > 1 ? ` (Pembayaran Paket ${currentMonths.length} Bulan)` : ""),
          payerName: payerName || payHouse.headOfFamily
        });

        // Sync with Bills
        const existingBill = bills.find(b => b.houseId === payHouse.id && b.month === monthStr);
        const newItems = [];
        const houseWasteTier = getHouseWasteTier(payHouse);
        const houseWasteFee = getHouseWasteFee(payHouse, settings?.sampahTiers);
        const wastePortion = payType === 'Both' ? Math.min(amountPerMonth, houseWasteFee) : (payType === 'Sampah' ? amountPerMonth : 0);
        const airPortion = payType === 'Both' ? Math.max(0, amountPerMonth - wastePortion) : (payType === 'Air' ? amountPerMonth : 0);

        if (payType === 'Air' || payType === 'Both') {
          newItems.push({
            id: Math.random().toString(36).substr(2, 9),
            name: 'Air Bersih (PDAM Kota Palu)',
            amount: airPortion,
            manager: 'PDAM Kota Palu',
            status: 'Paid' as const,
            paymentDate: new Date(payDate).toISOString()
          });
        }
        if (payType === 'Sampah' || payType === 'Both') {
          newItems.push({
            id: Math.random().toString(36).substr(2, 9),
            name: `Retribusi Sampah TPS3R (${houseWasteTier})`,
            amount: wastePortion,
            manager: 'TPS3R Mandiri Huntap 2',
            status: 'Paid' as const,
            paymentDate: new Date(payDate).toISOString()
          });
        }

        if (existingBill) {
          const updatedItems = [...existingBill.items];
          newItems.forEach(newItem => {
            const idx = updatedItems.findIndex(item => item.name === newItem.name);
            if (idx > -1) updatedItems[idx] = { ...updatedItems[idx], status: 'Paid', paymentDate: new Date(payDate).toISOString() };
            else updatedItems.push(newItem);
          });
          await updateBillInDb(existingBill.id, {
            items: updatedItems,
            total: updatedItems.reduce((acc, curr) => acc + (curr.status === 'Paid' ? 0 : curr.amount), 0)
          });
        } else {
          await addBillToDb({
            houseId: payHouse.id,
            month: monthStr,
            dueDate: new Date(new Date(payDate).getFullYear(), new Date(payDate).getMonth(), 20).toISOString().split('T')[0],
            items: newItems,
            total: 0
          });
        }
      }

      await logAction('Bayar Iuran', `Pembayaran iuran ${payType} untuk ${payHouse.block}-${payHouse.number} senilai total Rp ${totalAmount} (${currentMonths.length} bulan)`);
      toast.success(`Berhasil merekam pembayaran untuk ${currentMonths.length} bulan!`);
      setIsPayModalOpen(false);
      setPayHouse(null);
      setTargetMonths([]);
      setPayNotes('');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "iuranPayments");
      toast.error('Gagal memproses pembayaran massal.');
    }
  };

  const handleUpdatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPayment) return;

    try {
      await updateIuranPaymentInDb(editingPayment.id, {
        amount: parseInt(payAmount) || 0,
        type: payType,
        date: new Date(payDate).toISOString(),
        month: getIndonesianMonthYear(new Date(payDate)),
        notes: payNotes,
        payerName: payerName || editingPayment.headOfFamily
      });

      toast.success('Catatan pembayaran berhasil diperbarui!');
      setIsEditPaymentModalOpen(false);
      setEditingPayment(null);
      setPayNotes('');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, "iuranPayments");
      toast.error('Gagal memperbarui catatan pembayaran.');
    }
  };

  const openPayModal = (house: House) => {
    setIsDrawerOpen(false);
    setPayHouse(house);
    setPayerName(house.headOfFamily || '');
    const arrears = getArrearsForHouse(house);
    if (arrears.length > 0) {
      setTargetMonths([arrears[0]]);
    } else {
      setTargetMonths([getIndonesianMonthYear(new Date())]);
    }
    setIsPayModalOpen(true);
    toast.info(`Membuka pembayaran untuk Blok ${house.block}-${house.number}`);
  };

  const handleOpenAdd = () => {
    resetForm();
    setIsModalOpen(true);
  };

  const handleOpenEdit = (house: House) => {
    setEditingHouseId(house.id);
    setActiveFormTab('basic');
    setFormData({
      headOfFamily: house.headOfFamily,
      gender: house.gender || 'Laki-laki',
      birthDate: house.birthDate || '',
      ownerName: (house.ownerName && house.ownerName.trim() !== '' && house.ownerName.trim() !== '-')
        ? house.ownerName.trim()
        : (house.headOfFamily && !house.headOfFamily.toLowerCase().startsWith('rumah kosong') && !house.headOfFamily.toLowerCase().startsWith('warga ') ? house.headOfFamily.trim() : ''),
      ownerPhone: (house.ownerPhone && house.ownerPhone.trim() !== '-') ? house.ownerPhone.trim() : '',
      block: house.block,
      number: house.number,
      phone: house.phone || '',
      status: house.status,
      residenceType: house.residenceType || 'Tetap',
      paymentStatusAir: house.paymentStatusAir || PaymentStatus.UNPAID,
      paymentStatusSampah: house.paymentStatusSampah || PaymentStatus.UNPAID,
      occupants: house.occupants || 1,
      nik: house.nik || '',
      kkNumber: house.kkNumber || '',
      birthPlace: house.birthPlace || '',
      maritalStatus: house.maritalStatus || 'Belum Kawin',
      bloodType: house.bloodType || '-',
      nationality: house.nationality || 'WNI',
      ktpStatus: house.ktpStatus || (house.addressKtp?.toLowerCase().includes('tondo') || house.addressKtp?.toLowerCase().includes('pue lombe') ? 'Sesuai Domisili' : (house.addressKtp ? 'Luar Wilayah (Belum Mutasi)' : 'Sesuai Domisili')),
      addressKtp: house.addressKtp || '',
      bpjsStatus: house.bpjsStatus || 'Tidak Ada',
      job: house.job || '',
      education: house.education || '',
      jobCategory: house.jobCategory || '',
      hasBusiness: house.hasBusiness || false,
      businessName: house.businessName || '',
      businessCategory: house.businessCategory || 'Kuliner & Minuman',
      businessDescription: house.businessDescription || '',
      businessPhone: house.businessPhone || '',
      businessLocation: house.businessLocation || 'Di Rumah / Kavling',
      isUmkmRegistered: house.isUmkmRegistered || false,
      vehicleCount: (house.twoWheelCount || 0) + (house.fourWheelCount || 0) > 0 ? (house.twoWheelCount || 0) + (house.fourWheelCount || 0) : (house.vehicleCount || 0),
      twoWheelCount: house.twoWheelCount ?? 0,
      fourWheelCount: house.fourWheelCount ?? 0,
      rondaExempt: house.rondaExempt || false,
      pregnantCount: house.pregnantCount || 0,
      babyCount: house.babyCount || 0,
      toddlerCount: house.toddlerCount || 0,
      teenagerCount: house.teenagerCount || 0,
      adultCount: house.adultCount || 0,
      elderlyCount: house.elderlyCount || 0,
      widowCount: house.widowCount || 0,
      childCount: house.childCount || 0,
      isPKH: house.isPKH || false,
      isBLT: house.isBLT || false,
      isBPNT: house.isBPNT || false,
      isBansosLain: house.isBansosLain || false,
      bansosLainName: house.bansosLainName || '',
      isDisability: house.isDisability || false,
      disabilityCount: house.disabilityCount || 0,
      isOrphan: house.isOrphan || false,
      orphanCount: house.orphanCount || 0,
      economicStatus: house.economicStatus || 'Sejahtera',
      religion: house.religion || '',
      isOutOfTown: house.isOutOfTown || false,
      hasGuest: house.hasGuest || false,
      isIsoman: house.isIsoman || false,
      vaccinationStatus: house.vaccinationStatus || 'Belum',
      specialNotes: house.specialNotes || '',
      housePhotoUrl: house.housePhotoUrl || '',
      ktpUrl: house.ktpUrl || '',
      kkUrl: house.kkUrl || '',
      joiningDate: house.joiningDate 
        ? house.joiningDate.split('T')[0] 
        : (house.createdAt ? house.createdAt.split('T')[0] : ''),
      isVerified: house.isVerified !== undefined ? house.isVerified : true,
      isInitialData: false,
      pbbStatus: house.pbbStatus || 'Belum Diambil',
      pbbYear: house.pbbYear || new Date().getFullYear().toString(),
      pbbProofAtRt: house.pbbProofAtRt || 'Belum Ada',
      pbbPaymentStatus: house.pbbPaymentStatus || 'Belum Lunas',
      pbbSpptAtRt: house.pbbSpptAtRt || 'Belum Ada',
      pbbNop: house.pbbNop || '',
      pbbTaxpayerName: house.pbbTaxpayerName || '',
      pbbPaidDate: house.pbbPaidDate || '',
      pbbAmount: house.pbbAmount || 0,
      pbbNotes: house.pbbNotes || '',
      generateMutationLog: false,
      familyMembers: (house.familyMembers || []).map(m => ({ ...m, id: m.id || Math.random().toString(36).substr(2, 9) })),
      useManualDemographics: house.useManualDemographics || false,
      accessCode: house.accessCode || '',
      pdamStatus: house.pdamStatus || 'Terpasang',
      pdamMeterNumber: house.pdamMeterNumber || '',
      pdamLostDate: house.pdamLostDate || '',
      pdamNotes: house.pdamNotes || '',
      pdamInstallDate: house.pdamInstallDate || '',
      pdamSubmissionDate: house.pdamSubmissionDate || '',
      tags: house.tags || [],
      wasteTier: house.wasteTier,
      rondaExemptReason: house.rondaExemptReason || '',
      rondaPoints: house.rondaPoints || 0,
      rondaDutyCount: house.rondaDutyCount || 0,
      ownerRelationship: house.ownerRelationship || '',
      buildingCondition: house.buildingCondition || 'Baik',
      certificateStatus: house.certificateStatus || 'Tidak',
      hasStructuralModification: house.hasStructuralModification || false
    });
    setIsModalOpen(true);
  };

  // Fungsi eksekusi penyimpanan rumah (setelah konfirmasi transisi atau penyimpanan normal)
  const executeSaveHouse = async (
    data: any, 
    oldHouse: House | null,
    transitionOptions?: {
      moveOutReason?: OccupantHistoryItem['moveOutReason'];
      moveOutNotes?: string;
      moveOutDate?: string;
    }
  ) => {
    try {
      const houseId = data.id;

      // Jika terjadi transisi pergantian penghuni, arsipkan profil warga lama ke occupantHistory
      if (transitionOptions && oldHouse) {
        const moveDate = transitionOptions.moveOutDate || new Date().toISOString().split('T')[0];
        const reason = transitionOptions.moveOutReason || 'Pindah Keluar (Tanpa Pamit)';
        const notes = transitionOptions.moveOutNotes || 'Pindah tanpa pamit/lapor ke pengurus RT, digantikan penghuni baru.';

        const oldOccupantItem: OccupantHistoryItem = {
          id: `hist-${Date.now()}`,
          headOfFamily: oldHouse.headOfFamily,
          nik: oldHouse.nik,
          kkNumber: oldHouse.kkNumber,
          phone: oldHouse.phone,
          occupants: oldHouse.occupants,
          residenceType: oldHouse.residenceType,
          startDate: oldHouse.joiningDate,
          endDate: moveDate,
          moveOutReason: reason,
          moveOutNotes: notes,
          familyMembers: oldHouse.familyMembers
        };
        data.occupantHistory = [oldOccupantItem, ...(oldHouse.occupantHistory || [])];
      }

      if (editingHouseId) {
        // If ID changed (block or number changed), migrate related data
        if (editingHouseId !== houseId) {
          // 1. Migrate iuranPayments
          const housePayments = iuranPayments.filter(p => p.houseId === editingHouseId);
          for (const p of housePayments) {
            await updateIuranPaymentInDb(p.id, { 
              houseId: houseId,
              block: data.block,
              number: data.number
            });
          }

          // 2. Migrate bills
          const houseBills = bills.filter(b => b.houseId === editingHouseId);
          for (const b of houseBills) {
            await updateBillInDb(b.id, { houseId: houseId });
          }

          // 3. Migrate guestReports
          const houseGuests = guestReports.filter(g => g.residentHouseId === editingHouseId);
          for (const g of houseGuests) {
            await updateGuestReportInDb(g.id, { residentHouseId: houseId });
          }

          // 4. Delete old house
          await deleteHouseFromDb(editingHouseId);
        }

        // Simpan data rumah
        await addHouse(data);
        await syncHouseToSocialAidPrograms(data, editingHouseId || undefined);
        await logAction('Update Warga', `Update data warga di rumah ${houseId}`);
        if (selectedResident?.id === editingHouseId) {
          setSelectedResident({ ...selectedResident, ...data, id: houseId } as House);
        }
      } else {
        await addHouse(data);
        await syncHouseToSocialAidPrograms(data);
        await logAction('Tambah Warga', `Tambah data warga baru di rumah ${houseId}`);
      }

      // --- AUTO-SYNC KE BUKU KONTRAK SEWA (rentalContracts) JIKA SEWA ATAU RUMAH KELUARGA ---
      if (data.residenceType === 'Sewa' || data.residenceType === 'Rumah Keluarga') {
        const contractDocId = `rent-${houseId}`;
        const isRumahKeluarga = data.residenceType === 'Rumah Keluarga';
        const motor = data.twoWheelCount || 0;
        const mobil = data.fourWheelCount || 0;
        const totalVehicles = (motor + mobil > 0) ? (motor + mobil) : (data.vehicleCount || 0);
        const occCount = Number(data.occupants || 1);

        try {
          await setDocumentInCollection('rentalContracts', contractDocId, {
            id: contractDocId,
            houseId: houseId,
            block: data.block,
            number: data.number,
            ownerName: data.ownerName || (isRumahKeluarga ? 'Keluarga / Kerabat' : 'Belum Dicatat'),
            ownerPhone: data.ownerPhone || '',
            ownerAddress: `Blok ${data.block} No. ${data.number}`,
            tenantName: data.headOfFamily && data.headOfFamily !== '-' ? data.headOfFamily : '(Belum Ada Penghuni)',
            tenantPhone: data.phone || '',
            tenantNik: data.nik || '',
            tenantKkNumber: data.kkNumber || '',
            occupantsCount: occCount,
            occupancyType: isRumahKeluarga ? 'Rumah Keluarga' : (occCount > 1 ? 'Keluarga' : 'Individu'),
            rentType: isRumahKeluarga ? 'Bukan Kontrak (Keluarga)' : 'Tahunan',
            twoWheelCount: motor,
            fourWheelCount: mobil,
            vehicleCount: totalVehicles,
            status: data.status === 'Empty' ? 'Kosong' : 'Aktif',
            startDate: data.joiningDate ? data.joiningDate.split('T')[0] : new Date().toISOString().split('T')[0],
            endDate: isRumahKeluarga ? '2099-12-31' : new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().split('T')[0],
            verificationStatus: 'Terverifikasi',
            reportedBy: 'Pengurus RT',
            notes: isRumahKeluarga 
              ? 'Rumah Keluarga / Ikut Saudara (Basis Data Warga RT 02)' 
              : 'Kontrak Sewa (Basis Data Warga RT 02)',
            updatedAt: new Date().toISOString()
          });
        } catch (syncErr) {
          console.warn('Failed to auto-sync rental contract in handleSaveHouse:', syncErr);
        }
      }

      // --- LOG MUTASI & REKAM JEJAK PENGHUNI ---
      const logDate = data.joiningDate ? data.joiningDate.split('T')[0] : new Date().toISOString().split('T')[0];
      
      const vulnerability = [];
      if (data.isPKH) vulnerability.push('PKH');
      if (data.isBLT) vulnerability.push('BLT');
      if (data.isBPNT) vulnerability.push('BPNT');
      if (data.isBansosLain) vulnerability.push(data.bansosLainName || 'Bansos Lainnya');
      if (data.isDisability) vulnerability.push('Disabilitas');
      if (data.isOrphan) vulnerability.push('Yatim/Piatu');

      // Kasus 1: Terjadi Transisi Pergantian Penghuni (Warga Lama Pindah)
      if (transitionOptions && oldHouse) {
        const moveDate = transitionOptions.moveOutDate || new Date().toISOString().split('T')[0];
        const reason = transitionOptions.moveOutReason || 'Pindah Keluar (Tanpa Pamit)';
        const notes = transitionOptions.moveOutNotes || 'Pindah tanpa pamit/lapor ke pengurus RT, digantikan penghuni baru.';

        // A. Catat Mutasi Keluar (MovedOut) untuk Warga Lama
        await addPopulationLogToDb({
          id: `moveout-${Date.now()}`,
          type: 'MovedOut',
          name: oldHouse.headOfFamily || 'Warga Lama',
          phone: oldHouse.phone || '-',
          houseId: data.id,
          date: moveDate,
          description: `Warga pindah keluar: ${reason}`,
          details: {
            previousAddress: `Blok ${oldHouse.block} No. ${oldHouse.number}`,
            reasonForMoving: reason,
            notes: notes,
            familyCount: oldHouse.occupants || (1 + (oldHouse.familyMembers?.length || 0)),
            familyMembers: oldHouse.familyMembers || []
          }
        });

        // B. Catat Mutasi Masuk (Newcomer) untuk Warga Baru
        await addPopulationLogToDb({
          id: `newcomer-${Date.now() + 1}`,
          type: 'Newcomer',
          name: data.headOfFamily,
          phone: data.phone || '-',
          houseId: data.id,
          date: logDate,
          description: `Warga Baru (Menggantikan ${oldHouse.headOfFamily || 'penghuni lama'})`,
          details: {
            previousAddress: '-',
            reasonForMoving: 'Pergantian Penghuni Rumah',
            familyCount: data.occupants || 1,
            familyMembers: data.familyMembers || [],
            residenceType: data.residenceType || 'Tetap',
            ownerName: data.ownerName || '-',
            twoWheelCount: data.twoWheelCount || 0,
            fourWheelCount: data.fourWheelCount || 0,
            vehicleCount: (data.twoWheelCount || 0) + (data.fourWheelCount || 0) > 0 ? (data.twoWheelCount || 0) + (data.fourWheelCount || 0) : (data.vehicleCount || 0),
            religion: data.religion || '-',
            vulnerability: vulnerability,
            kkNumber: data.kkNumber || '-',
            jobCategory: data.jobCategory || '-',
            education: data.education || '-'
          }
        });

        toast.success(`Data warga baru berhasil disimpan! Warga lama (${oldHouse.headOfFamily}) otomatis tercatat pindah keluar.`);
      } else {
        // Kasus Normal (Bukan pergantian penghuni)
        if (!oldHouse && data.status === 'Occupied') {
          // 1. Rumah baru langsung dihuni
          await addPopulationLogToDb({
            id: Date.now().toString(),
            type: 'Newcomer',
            name: data.headOfFamily,
            phone: data.phone,
            houseId: data.id,
            date: logDate,
            description: data.isInitialData ? 'Registrasi Awal (Admin)' : 'Warga Baru (Input Admin)',
            isGenerated: data.isInitialData,
            details: {
              previousAddress: '-',
              reasonForMoving: 'Registrasi Awal',
              familyCount: data.occupants || 1,
              familyMembers: data.familyMembers || [],
              residenceType: data.residenceType || 'Tetap',
              ownerName: data.ownerName || '-',
              twoWheelCount: data.twoWheelCount || 0,
              fourWheelCount: data.fourWheelCount || 0,
              vehicleCount: (data.twoWheelCount || 0) + (data.fourWheelCount || 0) > 0 ? (data.twoWheelCount || 0) + (data.fourWheelCount || 0) : (data.vehicleCount || 0),
              religion: data.religion || '-',
              vulnerability: vulnerability,
              kkNumber: data.kkNumber || '-',
              jobCategory: data.jobCategory || '-',
              education: data.education || '-'
            }
          });
        } else if (oldHouse) {
          if (oldHouse.status === 'Empty' && data.status === 'Occupied') {
            // 2. Rumah kosong diisi warga baru
            await addPopulationLogToDb({
              id: Date.now().toString(),
              type: 'Newcomer',
              name: data.headOfFamily,
              phone: data.phone,
              houseId: data.id,
              date: logDate,
              description: 'Rumah kosong diisi oleh warga baru',
              details: {
                previousAddress: '-',
                reasonForMoving: '-',
                familyCount: data.occupants || 1,
                familyMembers: data.familyMembers || [],
                residenceType: data.residenceType || 'Tetap',
                ownerName: data.ownerName || '-',
                twoWheelCount: data.twoWheelCount || 0,
                fourWheelCount: data.fourWheelCount || 0,
                vehicleCount: (data.twoWheelCount || 0) + (data.fourWheelCount || 0) > 0 ? (data.twoWheelCount || 0) + (data.fourWheelCount || 0) : (data.vehicleCount || 0),
                religion: data.religion || '-',
                vulnerability: vulnerability,
                kkNumber: data.kkNumber || '-',
                jobCategory: data.jobCategory || '-',
                education: data.education || '-'
              }
            });
          } else if (oldHouse.status === 'Occupied' && data.status === 'Empty') {
            // 3. Rumah diubah menjadi Kosong
            await addPopulationLogToDb({
              id: Date.now().toString(),
              type: 'MovedOut',
              name: oldHouse.headOfFamily,
              phone: oldHouse.phone,
              houseId: data.id,
              date: new Date().toISOString().split('T')[0],
              description: 'Warga pindah keluar (Status Rumah Menjadi Kosong)',
              details: {
                newAddress: '-',
                reasonForMoving: 'Rumah Dikosongkan',
                familyCount: oldHouse.occupants || 1
              }
            });
          } else if (oldHouse.status === 'Occupied' && data.status === 'Occupied') {
            // 4. Penambahan anggota keluarga / kelahiran
            const oldOccupants = oldHouse.occupants || 1;
            const newOccupants = data.occupants || 1;
            const oldFamilyCount = oldHouse.familyMembers?.length || 0;
            const newFamilyCount = data.familyMembers?.length || 0;
            
            const oldBabyCount = oldHouse.babyCount || 0;
            const newBabyCount = data.babyCount || 0;
            const isBirth = newBabyCount > oldBabyCount;

            if (data.generateMutationLog && (isBirth || newOccupants > oldOccupants || newFamilyCount > oldFamilyCount)) {
              const diff = Math.max(newOccupants - oldOccupants, newFamilyCount - oldFamilyCount, isBirth ? (newBabyCount - oldBabyCount) : 0);

              await addPopulationLogToDb({
                id: Date.now().toString(),
                type: isBirth ? 'Birth' : 'Newcomer',
                name: data.headOfFamily,
                phone: data.phone,
                houseId: data.id,
                date: logDate,
                isGenerated: data.isInitialData,
                description: isBirth 
                  ? `Kelahiran ${newBabyCount - oldBabyCount} bayi baru di keluarga` 
                  : `Penambahan ${diff} anggota keluarga baru`,
                details: {
                  previousAddress: isBirth ? 'Lahir di RT 02' : '-',
                  reasonForMoving: isBirth ? 'Kelahiran' : 'Penambahan Anggota Keluarga',
                  familyCount: diff,
                  familyMembers: data.familyMembers || [],
                  residenceType: data.residenceType || 'Tetap',
                  religion: data.religion || '-',
                  vulnerability: vulnerability,
                  kkNumber: data.kkNumber || '-',
                  jobCategory: data.jobCategory || '-',
                  education: data.education || '-',
                  gender: isBirth ? 'Laki-laki/Perempuan' : undefined,
                  motherName: isBirth ? data.headOfFamily : undefined
                }
              });
            }
          }
        }

        toast.success('Data warga berhasil disimpan!');
      }

      setIsModalOpen(false);
      resetForm();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "houses");
      toast.error('Gagal menyimpan data warga.');
    }
  };

  const handleSaveHouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSupervising) {
      toast.warning('Mode Supervisi: Tidak dapat menyimpan perubahan data warga.');
      return;
    }
    try {
      const cleanBlock = (formData.block || '').trim().toUpperCase();
      const cleanNumber = (formData.number || '').trim().toUpperCase();
      if (!cleanBlock || !cleanNumber) {
        toast.error('Blok dan Nomor Unit Rumah wajib diisi.');
        return;
      }

      const houseId = formatHouseId(`${cleanBlock}-${cleanNumber}`);
      if (editingHouseId && editingHouseId !== houseId && houses.some(h => h.id === houseId)) {
        toast.error(`Unit ${houseId} sudah terdaftar! Gunakan nomor unit lain atau edit langsung unit ${houseId}.`);
        return;
      }

      const oldHouse = editingHouseId ? houses.find(h => h.id === editingHouseId) : houses.find(h => h.id === houseId);
      const minOccupants = formData.status === 'Empty' ? 0 : Math.max(formData.occupants || 1, 1 + (formData.familyMembers?.length || 0));
      
      const data = {
        ...(oldHouse || {}),
        ...formData,
        id: houseId,
        block: cleanBlock,
        number: cleanNumber,
        occupants: minOccupants,
        location: oldHouse?.location || { x: 0, y: 0 },
        // Pastikan Nama Pemilik SK (ownerName) tetap terjaga meskipun penghuni adalah keluarga/penyewa/pasangan KK
        ownerName: (formData.ownerName && formData.ownerName.trim() !== '' && formData.ownerName.trim() !== '-')
          ? formData.ownerName.trim()
          : (oldHouse?.ownerName && oldHouse.ownerName.trim() !== '' && oldHouse.ownerName.trim() !== '-')
            ? oldHouse.ownerName.trim()
            : (formData.residenceType === 'Tetap' ? (formData.headOfFamily || '') : (oldHouse?.headOfFamily || '')),
        joiningDate: formData.joiningDate 
          ? formData.joiningDate.split('T')[0] 
          : (oldHouse?.joiningDate ? oldHouse.joiningDate.split('T')[0] : (oldHouse?.createdAt ? oldHouse.createdAt.split('T')[0] : new Date().toISOString().split('T')[0])),
        occupantHistory: oldHouse?.occupantHistory || []
      };

      // --- DETEKSI PERGANTIAN PENGHUNI OTOMATIS ---
      const isOldOccupied = oldHouse && 
        oldHouse.status !== 'Empty' && 
        oldHouse.headOfFamily && 
        oldHouse.headOfFamily.trim() !== '' && 
        oldHouse.headOfFamily.trim() !== '-' && 
        !oldHouse.headOfFamily.toLowerCase().startsWith('warga ');

      const isNewOccupied = data.status !== 'Empty' && 
        data.headOfFamily && 
        data.headOfFamily.trim() !== '' && 
        data.headOfFamily.trim() !== '-';

      const isHeadChanged = isOldOccupied && isNewOccupied && 
        (data.headOfFamily.trim().toLowerCase() !== oldHouse.headOfFamily.trim().toLowerCase());

      // Jika terdeteksi nama KK baru pada rumah yang sebelumnya berpenghuni:
      if (isHeadChanged && oldHouse) {
        setTransitionModalData({
          oldHouse,
          newFormData: data
        });
        return;
      }

      // Jika bukan pergantian penghuni, eksekusi langsung
      await executeSaveHouse(data, oldHouse || null);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "houses");
      toast.error('Gagal memproses data warga.');
    }
  };

  // Filter Logic
  const filteredHouses = useMemo(() => {
    return houses.filter(h => {
      const searchLower = debouncedSearchTerm.toLowerCase();
      const matchesSearch = 
        (h.headOfFamily || '').toLowerCase().includes(searchLower) || 
        (h.block || '').toLowerCase().includes(searchLower) || 
        (h.number || '').toLowerCase().includes(searchLower) || 
        (h.ownerName && h.ownerName.toLowerCase().includes(searchLower)) || 
        (h.businessName && h.businessName.toLowerCase().includes(searchLower)) || 
        (h.phone && h.phone.toLowerCase().includes(searchLower)) || 
        (h.familyMembers && h.familyMembers.some(m => (m?.name || '').toLowerCase().includes(searchLower)));
      
      const statusSampah = getPaymentStatus(h, 'Sampah');
      const statusAir = getPaymentStatus(h, 'Air');
      const isDuesPaid = statusSampah === PaymentStatus.PAID && statusAir === PaymentStatus.PAID;

      let matchesStatus = true;
      if (filterStatus === 'paid') matchesStatus = isDuesPaid;
      else if (filterStatus === 'unpaid') matchesStatus = !isDuesPaid;
      else if (filterStatus === 'occupied') matchesStatus = h.status?.toLowerCase() === 'occupied';
      else if (filterStatus === 'empty') matchesStatus = h.status?.toLowerCase() === 'empty';
      else if (filterStatus === 'business') matchesStatus = h.status?.toLowerCase() === 'business' || !!h.hasBusiness || !!h.businessName;
      else if (filterStatus === 'visiting') matchesStatus = h.status?.toLowerCase() === 'visiting';
      else if (filterStatus === 'verified') matchesStatus = h.isVerified === true;
      else if (filterStatus === 'unverified') matchesStatus = !h.isVerified;
      else if (filterStatus === 'arrears') matchesStatus = (h.status === 'Occupied' || h.status === 'Visiting') && getArrearsForHouse(h).length > 0;
      else if (filterStatus === 'pbb_taken') matchesStatus = h.pbbStatus === 'Sudah Diambil';
      else if (filterStatus === 'pbb_not_taken') matchesStatus = h.pbbStatus !== 'Sudah Diambil' && h.pbbStatus !== undefined && (h.status === 'Occupied' || h.status === 'Visiting');
      else if (filterStatus === 'bansos') matchesStatus = !!(h.isPKH || h.isBLT || h.isBPNT || h.isBansosLain);
      else if (filterStatus === 'disability') matchesStatus = !!(h.isDisability || h.isOrphan);
      else if (filterStatus === 'ktp_local') matchesStatus = h.ktpStatus === 'Sesuai Domisili' || (!h.ktpStatus && !!h.addressKtp && (h.addressKtp.toLowerCase().includes('tondo') || h.addressKtp.toLowerCase().includes('pue lombe')));
      else if (filterStatus === 'ktp_external') matchesStatus = h.ktpStatus === 'Luar Wilayah (Belum Mutasi)' || (!h.ktpStatus && (!h.addressKtp || (!h.addressKtp.toLowerCase().includes('tondo') && !h.addressKtp.toLowerCase().includes('pue lombe'))));
      else if (filterStatus === 'bpbd_certified') matchesStatus = h.certificateStatus === 'Ya';
      else if (filterStatus === 'bpbd_process') matchesStatus = h.certificateStatus === 'Dalam Proses';
      else if (filterStatus === 'bpbd_uncertified') matchesStatus = h.certificateStatus === 'Tidak' || h.certificateStatus === 'Belum' || !h.certificateStatus;
      else if (filterStatus === 'bpbd_unverified') matchesStatus = !h.certificateStatus || !h.buildingCondition || !h.ownerRelationship;

      let matchesResidenceType = true;
      if (filterResidenceType !== 'all') {
        matchesResidenceType = (h.residenceType || 'Tetap') === filterResidenceType;
      }

      let matchesBlock = true;
      if (filterBlock !== 'all') {
        matchesBlock = (h.block || '') === filterBlock;
      }

      return matchesSearch && matchesStatus && matchesResidenceType && matchesBlock;
    }).sort((a, b) => {
      if (sortBy === 'name') return (a.headOfFamily || '').localeCompare(b.headOfFamily || '');
      const blockA = a.block || (a.id && a.id.includes('-') ? a.id.split('-')[0] : (a.id || ''));
      const blockB = b.block || (b.id && b.id.includes('-') ? b.id.split('-')[0] : (b.id || ''));
      const blockCompare = blockA.localeCompare(blockB, undefined, { numeric: true });
      if (blockCompare !== 0) return blockCompare;
      const numA = a.number || (a.id && a.id.includes('-') ? a.id.split('-')[1] : (a.id || ''));
      const numB = b.number || (b.id && b.id.includes('-') ? b.id.split('-')[1] : (b.id || ''));
      return numA.localeCompare(numB, undefined, { numeric: true });
    });
  }, [houses, debouncedSearchTerm, filterStatus, filterResidenceType, filterBlock, sortBy, selectedMonth, getPaymentStatus, getArrearsForHouse]);

  // Stats
  const totalResidents = houses.filter(h => h.status === 'Occupied').reduce((acc, h) => acc + Math.max(h.occupants || 1, 1 + (h.familyMembers?.length || 0)), 0);
  const occupiedHouses = houses.filter(h => h.status === 'Occupied').length;
  const emptyHouses = houses.filter(h => h.status === 'Empty').length;
  const verifiedCount = houses.filter(h => h.isVerified).length;
  const ktpLocalCount = houses.filter(h => h.status === 'Occupied' && (h.ktpStatus === 'Sesuai Domisili' || (!h.ktpStatus && !!h.addressKtp && (h.addressKtp.toLowerCase().includes('tondo') || h.addressKtp.toLowerCase().includes('pue lombe'))))).length;
  const ktpExternalCount = houses.filter(h => h.status === 'Occupied' && (h.ktpStatus === 'Luar Wilayah (Belum Mutasi)' || (!h.ktpStatus && (!h.addressKtp || (!h.addressKtp.toLowerCase().includes('tondo') && !h.addressKtp.toLowerCase().includes('pue lombe')))))).length;

  // Bulk Actions
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(new Set(filteredHouses.map(h => h.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleSelectOne = (id: string) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedIds(newSet);
  };

  const handleDelete = async (id: string) => {
    const houseToDelete = houses.find(h => h.id === id);
    const isConfirmed = await confirm({
      title: 'Hapus Data Warga',
      message: `Apakah Anda yakin ingin menghapus data warga di ${houseToDelete?.block}-${houseToDelete?.number} (${houseToDelete?.headOfFamily || 'Kosong'})? Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: 'Hapus Permanen',
      isDanger: true,
    });
    if (isConfirmed) {
      try {
        await deleteHouseFromDb(id);
        
        if (houseToDelete && houseToDelete.status === 'Occupied') {
            await addPopulationLogToDb({
              id: Date.now().toString(),
              type: 'MovedOut',
              name: houseToDelete.headOfFamily,
              phone: houseToDelete.phone,
              houseId: houseToDelete.id,
              date: new Date().toISOString().split('T')[0],
              description: 'Data warga dihapus dari sistem',
              details: {
                newAddress: '-',
                reasonForMoving: '-',
                familyCount: houseToDelete.occupants || 1
              }
            });
          }

          toast.success('Data warga dihapus.');
          if (selectedResident?.id === id) {
            setIsDrawerOpen(false);
            setSelectedResident(null);
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, "houses");
          toast.error('Gagal menghapus data warga.');
        }
      }
  };

  const openDetail = (house: House) => {
    setSelectedResident(house);
    setIsDrawerOpen(true);
  };

  const handleSendWhatsApp = async (house: House) => {
    const rawPhone = (house.phone || '').trim();
    const digits = rawPhone.replace(/\D/g, '');
    if (!rawPhone || rawPhone === '-' || digits.length < 8) {
      return toast.error('Nomor WhatsApp warga belum valid atau belum terdata.');
    }
    
    const defaultMsg = `Halo Bapak/Ibu ${house.headOfFamily || 'Warga'}, ada informasi dari pengurus RT 02...`;
    const message = await prompt({
      title: `Kirim WhatsApp ke ${house.headOfFamily}`,
      message: 'Masukkan pesan yang ingin dikirim:',
      initialValue: defaultMsg,
      placeholder: 'Tulis pesan di sini...'
    });
    
    if (message) {
      try {
        const result = await sendWhatsAppViaGateway(house.phone || '', message);
        if (result?.success) {
          toast.success(`Pesan berhasil dikirim ke ${house.headOfFamily}`);
        } else {
          toast.error(`Gagal mengirim pesan: ${result?.error || 'Terjadi kesalahan'}`);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, "whatsapp");
        toast.error('Gagal mengirim pesan WhatsApp via gateway.');
      }
    }
  };

  const maskData = (data: string | undefined) => {
    if (!data) return '-';
    return data.replace(/.(?=.{4})/g, '*');
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.05 } }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 10 },
    visible: { opacity: 1, y: 0 }
  };

  return (
    <motion.div 
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-6 relative"
    >
      {/* Header & Actions */}
      {!isStandaloneSubModule && (
        <div className="relative z-40 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-2">
        <motion.div variants={itemVariants} className="w-full md:w-auto">
          <h2 className="text-3xl font-semibold text-slate-900 tracking-tight flex items-center gap-2.5">
            Data Warga
            <div className="h-2 w-2 rounded-full bg-indigo-500 hidden md:block"></div>
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Administrasi kependudukan &amp; sistem pemantauan hunian {currentTenant ? `RT ${currentTenant.rt}` : 'RT'}
          </p>
        </motion.div>
        <motion.div variants={itemVariants} className="relative z-40 flex flex-wrap items-center gap-2 sm:gap-2.5 w-full md:w-auto overflow-visible">
          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2 pr-3 border-r border-slate-200">
              <button 
                onClick={handleBulkVerify}
                className="group flex items-center gap-2 px-4 py-2.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-2xl hover:bg-emerald-600 hover:text-white transition-colors font-semibold text-[10px] uppercase tracking-widest shadow-sm active:scale-95"
              >
                <CheckCircle size={14} className="group-hover:scale-110 transition-transform" /> 
                <span>Sahkan ({selectedIds.size})</span>
              </button>
              <button 
                onClick={handleBulkDelete}
                className="group flex items-center gap-2 px-4 py-2.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-2xl hover:bg-rose-600 hover:text-white transition-colors font-semibold text-[10px] uppercase tracking-widest shadow-sm active:scale-95"
              >
                <Trash2 size={14} className="group-hover:scale-110 transition-transform" /> 
                <span>Hapus</span>
              </button>

              <div className="relative">
                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      handleBulkChangeResidenceType(e.target.value as any);
                      e.target.value = ""; // Reset value
                    }
                  }}
                  className="px-4 py-2.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white transition-colors border border-indigo-200 rounded-2xl font-semibold text-[10px] uppercase tracking-widest cursor-pointer shadow-sm outline-none"
                  defaultValue=""
                >
                  <option value="" disabled>Status Kepenghunian</option>
                  <option value="Tetap" className="bg-white text-slate-850 font-bold">Tetap (Milik)</option>
                  <option value="Sewa" className="bg-white text-slate-850 font-bold">🔑 Sewa (Sewa/Kontrak)</option>
                  <option value="Rumah Keluarga" className="bg-white text-slate-850 font-bold">👨‍👩‍👦 Keluarga</option>
                </select>
              </div>

              <div className="relative">
                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      handleBulkChangeStatus(e.target.value as any);
                      e.target.value = ""; // Reset value
                    }
                  }}
                  className="px-4 py-2.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white transition-colors border border-emerald-200 rounded-2xl font-semibold text-[10px] uppercase tracking-widest cursor-pointer shadow-sm outline-none"
                  defaultValue=""
                >
                  <option value="" disabled>🧹 Status Hunian</option>
                  <option value="Occupied" className="bg-white text-slate-850 font-bold">Dihuni</option>
                  <option value="Empty" className="bg-white text-slate-850 font-bold">📭 Kosong</option>
                  <option value="Business" className="bg-white text-slate-850 font-bold">🏢 Tempat Usaha</option>
                  <option value="Visiting" className="bg-white text-slate-850 font-bold">🧹 Mengunjungi</option>
                </select>
              </div>
            </div>
          )}
          
          <button 
            onClick={handleOpenAdd}
            className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-semibold text-xs transition-colors shadow-md shadow-2xs active:scale-95 border border-indigo-500/30 shrink-0"
          >
            <UserPlus size={15} />
            <span>Tambah Warga</span>
          </button>

          <button 
            onClick={() => {
              setExportFormat('pdf');
              setExportTarget('filtered');
              setIsExportModalOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-200/80 text-slate-700 rounded-2xl font-bold text-xs transition-colors shadow-sm active:scale-95 shrink-0 whitespace-nowrap"
          >
            <Printer size={15} className="text-indigo-600 shrink-0" />
            <span className="whitespace-nowrap">Cetak PDF</span>
          </button>

          <button 
            onClick={() => {
              setExportFormat('excel');
              setExportTarget('filtered');
              setIsExportModalOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-200/80 text-slate-700 rounded-2xl font-bold text-xs transition-colors shadow-sm active:scale-95 shrink-0"
          >
            <Download size={15} className="text-emerald-600" />
            <span>Ekspor Excel</span>
          </button>
          
          <div className="relative shrink-0">
            <button 
              onClick={() => setIsActionMenuOpen(!isActionMenuOpen)}
              className={`flex items-center gap-2 px-4 py-2.5 bg-white border rounded-2xl font-bold text-xs transition-colors shadow-sm active:scale-95 ${
                isActionMenuOpen 
                  ? 'border-indigo-500 text-indigo-600 ring-4 ring-indigo-500/5' 
                  : 'border-slate-200/80 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Settings size={15} className={isActionMenuOpen ? 'animate-spin-slow text-indigo-600' : 'text-slate-400'} />
              <span>Manajemen Data</span>
              <ChevronDown size={14} className={`text-slate-400 transition-transform duration-300 ${isActionMenuOpen ? 'rotate-180 text-indigo-500' : ''}`} />
            </button>

            {isActionMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsActionMenuOpen(false)}></div>
                <motion.div 
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className="absolute right-0 mt-3 w-72 max-h-[82vh] overflow-y-auto bg-white/95 backdrop-blur-xl border border-slate-200/80 rounded-3xl shadow-2xl z-50 ring-1 ring-black/5 divide-y divide-slate-100"
                >
                  {/* Bagian 1: Pintas Cepat BPBD Huntap */}
                  <div className="p-2.5 space-y-1 bg-rose-50/40">
                    <div className="px-3 py-1.5 text-[8.5px] font-black text-rose-700 uppercase tracking-[0.2em] flex items-center justify-between">
                      <span>Verifikasi BPBD Huntap</span>
                      <span className="text-[7.5px] bg-rose-600 text-white px-1.5 py-0.5 rounded-full font-bold">Resmi</span>
                    </div>
                    <button 
                      onClick={async () => { 
                        setIsActionMenuOpen(false);
                        try {
                          const { generateBPBDVerificationReportPDF } = await getPdfService();
                          await generateBPBDVerificationReportPDF(filteredHouses, pdfConfig);
                          toast.success(`Cetak formulir verifikasi BPBD (${filteredHouses.length} unit) berhasil!`);
                        } catch (e) {
                          toast.error('Gagal mencetak formulir BPBD.');
                        }
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-slate-800 hover:bg-white hover:text-rose-700 hover:shadow-xs rounded-xl transition-all"
                    >
                      <div className="p-1.5 bg-rose-100 text-rose-700 rounded-lg shrink-0">
                        <FileText size={13} />
                      </div>
                      <div className="flex-1 truncate">
                        <p className="truncate">Cetak Blanko BPBD (PDF)</p>
                        <p className="text-[8.5px] text-slate-400 font-normal lowercase">header 2-tingkat anti-overlap</p>
                      </div>
                    </button>
                    <button 
                      onClick={async () => { 
                        setIsActionMenuOpen(false);
                        try {
                          const { generateBPBDVerificationExcel } = await getExcelService();
                          await generateBPBDVerificationExcel(filteredHouses, currentTenant);
                          toast.success(`Unduh formulir verifikasi BPBD Excel (${filteredHouses.length} unit) berhasil!`);
                        } catch (e) {
                          toast.error('Gagal mengunduh Excel BPBD.');
                        }
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-slate-800 hover:bg-white hover:text-rose-700 hover:shadow-xs rounded-xl transition-all"
                    >
                      <div className="p-1.5 bg-rose-100 text-rose-700 rounded-lg shrink-0">
                        <Download size={13} />
                      </div>
                      <div className="flex-1 truncate">
                        <p className="truncate">Blanko BPBD (Excel)</p>
                        <p className="text-[8.5px] text-slate-400 font-normal lowercase">checklist centang & merge header</p>
                      </div>
                    </button>
                    <button 
                      onClick={() => { 
                        setIsActionMenuOpen(false);
                        setIsExcelImportOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-slate-800 hover:bg-white hover:text-emerald-700 hover:shadow-xs rounded-xl transition-all"
                    >
                      <div className="p-1.5 bg-emerald-100 text-emerald-700 rounded-lg shrink-0">
                        <Upload size={13} />
                      </div>
                      <div className="flex-1 truncate">
                        <p className="truncate">Import / Update Excel</p>
                        <p className="text-[8.5px] text-slate-400 font-normal lowercase">rekonsiliasi &amp; preview diff</p>
                      </div>
                    </button>
                  </div>

                  {/* Bagian 2: Impor & Ekspor Data */}
                  <div className="p-2.5 space-y-1">
                    <div className="px-3 py-1.5 text-[8.5px] font-bold text-slate-400 uppercase tracking-[0.2em]">Impor & Ekspor</div>
                    
                    <button 
                      onClick={() => { 
                        handleDownloadTemplate(); 
                        setIsActionMenuOpen(false); 
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-slate-700 hover:bg-slate-50 hover:text-indigo-600 rounded-xl transition-colors"
                    >
                      <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg shrink-0">
                        <FileText size={13} />
                      </div>
                      <span>Unduh Template Excel</span>
                    </button>

                    <button 
                      onClick={() => { 
                        if (isSupervising) {
                          toast.info('Fitur unggah data terkunci dalam Mode Supervisi (Read-Only).');
                          return;
                        }
                        fileInputRef.current?.click(); 
                        setIsActionMenuOpen(false); 
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider rounded-xl transition-colors ${
                        isSupervising ? 'opacity-50 cursor-not-allowed text-slate-400' : 'text-slate-700 hover:bg-slate-50 hover:text-indigo-600'
                      }`}
                      disabled={isUploading || isSupervising}
                    >
                      <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg shrink-0">
                        <Upload size={13} />
                      </div>
                      <span>{isUploading ? 'Mengunggah...' : 'Unggah Data Excel'}</span>
                    </button>
                    
                    <button 
                      onClick={() => { 
                        setIsBpbdTemplateSelected(false);
                        setExportTarget('filtered');
                        setIsExportModalOpen(true);
                        setIsActionMenuOpen(false); 
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-slate-700 hover:bg-slate-50 hover:text-indigo-600 rounded-xl transition-colors"
                    >
                      <div className="p-1.5 bg-slate-100 text-slate-600 rounded-lg shrink-0">
                        <Sliders size={13} />
                      </div>
                      <span>Kustomisasi Kolom Ekspor</span>
                    </button>
                  </div>

                  {/* Bagian 3: Aksi Massal */}
                  <div className="p-2.5 space-y-1">
                    <div className="px-3 py-1.5 text-[8.5px] font-bold text-slate-400 uppercase tracking-[0.2em]">Aksi Massal</div>
                    <button 
                      onClick={() => { 
                        if (isSupervising) {
                          toast.info('Pembuatan PIN terkunci dalam Mode Supervisi (Read-Only).');
                          return;
                        }
                        handleGenerateAllPins(); 
                        setIsActionMenuOpen(false); 
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider rounded-xl transition-colors ${
                        isSupervising ? 'opacity-50 cursor-not-allowed text-slate-400' : 'text-slate-700 hover:bg-amber-50 hover:text-amber-700'
                      }`}
                      disabled={isGenerating || isSupervising}
                    >
                      <div className="p-1.5 bg-amber-50 text-amber-600 rounded-lg shrink-0">
                        <Shield size={13} />
                      </div>
                      <span>{isGenerating ? 'Memproses...' : 'Buat PIN Massal'}</span>
                    </button>

                    <button 
                      onClick={() => { 
                        if (isSupervising) {
                          toast.info('Pembersihan data terkunci dalam Mode Supervisi (Read-Only).');
                          return;
                        }
                        handleCleanupPlaceholders(); 
                        setIsActionMenuOpen(false); 
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider rounded-xl transition-colors ${
                        isSupervising ? 'opacity-50 cursor-not-allowed text-slate-400' : 'text-slate-700 hover:bg-rose-50 hover:text-rose-700'
                      }`}
                      disabled={isSupervising}
                    >
                      <div className="p-1.5 bg-rose-50 text-rose-600 rounded-lg shrink-0">
                        <Trash2 size={13} />
                      </div>
                      <span>Bersihkan Placeholder</span>
                    </button>
                  </div>

                  {/* Bagian 4: Laporan PBB & Utilitas */}
                  <div className="p-2.5 space-y-1">
                    <div className="px-3 py-1.5 text-[8.5px] font-bold text-slate-400 uppercase tracking-[0.2em]">Laporan Pajak & Utilitas</div>
                    
                    <button 
                      onClick={async () => { 
                        const year = new Date().getFullYear().toString();
                        const { generatePBBReportPDF } = await getPdfService();
                        generatePBBReportPDF(filteredHouses, year, pdfConfig); 
                        setIsActionMenuOpen(false); 
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-slate-700 hover:bg-amber-50 hover:text-amber-700 rounded-xl transition-colors"
                    >
                      <div className="p-1.5 bg-amber-50 text-amber-600 rounded-lg shrink-0">
                        <Printer size={13} />
                      </div>
                      <span>Rekap PBB (Filter Aktif)</span>
                    </button>

                    <button 
                      onClick={async () => { 
                        const { generateBillReportPDF } = await getPdfService();
                        generateBillReportPDF(houses, iuranPayments, 'Air', selectedMonth, pdfConfig); 
                        setIsActionMenuOpen(false); 
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded-xl transition-colors"
                    >
                      <div className="p-1.5 bg-blue-50 text-blue-600 rounded-lg shrink-0">
                        <Droplets size={13} />
                      </div>
                      <span>Laporan Iuran Air</span>
                    </button>

                    <button 
                      onClick={async () => { 
                        const { generateBillReportPDF } = await getPdfService();
                        generateBillReportPDF(houses, iuranPayments, 'Sampah', selectedMonth, pdfConfig); 
                        setIsActionMenuOpen(false); 
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-slate-700 hover:bg-orange-50 hover:text-orange-700 rounded-xl transition-colors"
                    >
                      <div className="p-1.5 bg-orange-50 text-orange-600 rounded-lg shrink-0">
                        <Trash size={13} />
                      </div>
                      <span>Laporan Iuran Sampah</span>
                    </button>

                    <button 
                      onClick={async () => { 
                        const { generateResidentStatsReportPDF } = await getPdfService();
                        generateResidentStatsReportPDF(houses, pdfConfig); 
                        setIsActionMenuOpen(false); 
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 rounded-xl transition-colors"
                    >
                      <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg shrink-0">
                        <Activity size={13} />
                      </div>
                      <span>Cetak Statistik Warga</span>
                    </button>
                  </div>
                </motion.div>
              </>
            )}
          </div>
          
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleUploadExcel} 
            accept=".xlsx,.xls" 
            className="hidden" 
          />
        </motion.div>
      </div>
      )}

      {isStandaloneSubModule ? (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-3xs mb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 hover:text-slate-900 text-xs font-bold transition-colors cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>Kembali ke Data Warga</span>
            </button>
            <div className="h-4 w-px bg-slate-200 hidden sm:block" />
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-600 block">
                Sub-Modul Mandiri
              </span>
              <h4 className="text-xs sm:text-sm font-extrabold text-slate-800">
                {viewMode === 'mutations' ? 'Buku Mutasi & Rekapitulasi Kependudukan Bulanan' :
                 viewMode === 'health' ? 'Data Kesehatan, Balita, & Warga Rentan' :
                 viewMode === 'officials' ? 'Struktur Kepengurusan & Akun Akses RT 02' :
                 viewMode === 'requests' ? 'Daftar Pengajuan Perubahan Data Mandiri' : 'Log Wajib Lapor Tamu 1×24 Jam'}
              </h4>
            </div>
          </div>

          <span className="text-[11px] font-medium text-slate-400 hidden sm:inline">
            Huntap Tondo 2 • RT 02 / RW 20
          </span>
        </div>
      ) : (
        <>
          {/* Stats Cards */}
          <ResidentStats 
            totalResidents={totalResidents}
            occupiedHouses={occupiedHouses}
            emptyHouses={emptyHouses}
            verifiedCount={verifiedCount}
            ktpLocalCount={ktpLocalCount}
            ktpExternalCount={ktpExternalCount}
            onFilterKtp={(filterType) => setFilterStatus(filterType)}
            itemVariants={itemVariants}
          />
          
          {/* Controls */}
          <ResidentControls 
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
            selectedMonth={selectedMonth}
            setSelectedMonth={setSelectedMonth}
            filterStatus={filterStatus}
            setFilterStatus={setFilterStatus}
            filterResidenceType={filterResidenceType}
            setFilterResidenceType={setFilterResidenceType}
            filterBlock={filterBlock}
            setFilterBlock={setFilterBlock}
            sortBy={sortBy}
            setSortBy={setSortBy}
            viewMode={viewMode}
            setViewMode={setViewMode}
            residentRegistrations={residentRegistrations}
          />
        </>
      )}

      <AnimatePresence>
        {isPayModalOpen && payHouse && (
          <React.Suspense fallback={null}>
            <PaymentModal 
              isOpen={isPayModalOpen}
              onClose={() => {
                setIsPayModalOpen(false);
                setTargetMonths([]);
                setPayNotes('');
                setPayerName('');
              }}
              payHouse={payHouse}
              payType={payType}
              setPayType={setPayType}
              payAmount={payAmount}
              setPayAmount={setPayAmount}
              payDate={payDate}
              setPayDate={setPayDate}
              payNotes={payNotes}
              setPayNotes={setPayNotes}
              payerName={payerName}
              setPayerName={setPayerName}
              targetMonths={targetMonths}
              setTargetMonths={setTargetMonths}
              handleSavePayment={handleSavePayment}
              getIndonesianMonthYear={getIndonesianMonthYear}
            />
          </React.Suspense>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isEditPaymentModalOpen && editingPayment && (
          <React.Suspense fallback={null}>
            <EditPaymentModal 
              isOpen={isEditPaymentModalOpen}
              onClose={() => {
                setIsEditPaymentModalOpen(false);
                setPayNotes('');
                setPayerName('');
              }}
              editingPayment={editingPayment}
              payType={payType}
              setPayType={setPayType}
              payAmount={payAmount}
              setPayAmount={setPayAmount}
              payDate={payDate}
              setPayDate={setPayDate}
              payNotes={payNotes}
              setPayNotes={setPayNotes}
              payerName={payerName}
              setPayerName={setPayerName}
              handleUpdatePayment={handleUpdatePayment}
            />
          </React.Suspense>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedHouseForBills && (
          <React.Suspense fallback={null}>
            <BillDetailModal 
              key="bill-detail-modal"
              house={selectedHouseForBills} 
              bills={bills} 
              onClose={() => setSelectedHouseForBills(null)} 
            />
          </React.Suspense>
        )}
      </AnimatePresence>

      {/* Content View */}
      <motion.div variants={itemVariants}>
        <React.Suspense fallback={
          <div className="bg-white p-12 rounded-[2.5rem] border border-slate-100 shadow-sm flex flex-col items-center justify-center gap-3">
            <div className="w-8 h-8 border-2 border-indigo-100 border-t-indigo-600 rounded-full animate-spin" />
            <p className="text-xs font-semibold text-slate-400">Memuat modul...</p>
          </div>
        }>
        {viewMode === 'analytics' ? (
          <div className="space-y-6 animate-fade-in">
            <ResidentAnalytics houses={houses} />
            <DemographicAnalytics houses={houses} cashFlow={cashFlow} reports={reports} pdfConfig={pdfConfig} />
          </div>
        ) : viewMode === 'grid' ? (
          <ResidentGridView 
            filteredHouses={filteredHouses}
            selectedMonth={selectedMonth}
            openDetail={openDetail}
            handleOpenEdit={handleOpenEdit}
            handleDelete={handleDelete}
            setSelectedHouseForBills={setSelectedHouseForBills}
            openPayModal={openPayModal}
            onSendWhatsApp={handleSendWhatsApp}
            handleUpdateHouse={updateHouseData}
          />
        ) : viewMode === 'iuran' ? (
          <ResidentIuranManager 
            houses={houses}
            searchTerm={searchTerm}
            generateIuranReceiptPDF={handleGenerateIuranReceiptPDF}
            pdfConfig={pdfConfig}
            deleteIuranPaymentFromDb={deleteIuranPaymentFromDb}
            setEditingPayment={setEditingPayment}
            setPayType={setPayType}
            setPayAmount={setPayAmount}
            setPayDate={setPayDate}
            setPayNotes={setPayNotes}
            setPayerName={setPayerName}
            setIsEditPaymentModalOpen={setIsEditPaymentModalOpen}
            openPayModal={openPayModal}
            onSendWhatsApp={handleSendWhatsApp}
          />
        ) : viewMode === 'registrations' ? (
          <ResidentRegistrationList 
            residentRegistrations={residentRegistrations}
            searchTerm={searchTerm}
            updateResidentRegistrationInDb={updateResidentRegistrationInDb}
            addHouse={addHouse}
            addPopulationLogToDb={addPopulationLogToDb}
            houses={houses}
          />
        ) : viewMode === 'mutations' ? (
           <PopulationReportManager 
              reports={populationReports} 
              onAddReport={async (r) => {
                try {
                  const existingReport = populationReports.find(p => p.month === r.month);
                  if (existingReport) {
                    await updatePopulationReportToDb(existingReport.id, r);
                    await markPopulationLogsAsGenerated(r.month);
                    toast.success(`Laporan periode ${r.month} berhasil diperbarui (dikonsolidasi).`);
                  } else {
                    await addPopulationReportToDb({ ...r, createdAt: new Date().toISOString() });
                    await markPopulationLogsAsGenerated(r.month);
                    toast.success(`Laporan periode ${r.month} berhasil disimpan.`);
                  }
                } catch (error) {
                  handleFirestoreError(error, OperationType.CREATE, "populationReports");
                }
              }} 
              onUpdateReport={async (id, r) => {
                try {
                  await updatePopulationReportToDb(id, r);
                } catch (error) {
                  handleFirestoreError(error, OperationType.UPDATE, `populationReports/${id}`);
                }
              }}
              onDeleteReport={async (id) => {
                const isConfirmed = await confirm({
                  title: 'Hapus Laporan',
                  message: 'Apakah Anda yakin?',
                  confirmLabel: 'Hapus',
                  isDanger: true
                });

                if (isConfirmed) {
                  try {
                    const reportToDelete = populationReports.find(r => r.id === id);
                    if (reportToDelete) await unmarkPopulationLogsAsGenerated(reportToDelete.month);
                    await deletePopulationReportFromDb(id);
                    toast.success('Laporan dihapus.');
                  } catch (error) {
                    handleFirestoreError(error, OperationType.DELETE, `populationReports/${id}`);
                  }
                }
              }} 
              populationLogs={populationLogs} 
              setPopulationLogs={setPopulationLogs} 
              houses={houses} 
              pdfConfig={pdfConfig}
              embedded={true}
            />
        ) : viewMode === 'requests' ? (
           <UpdateRequestManager requests={updateRequests} houses={houses} embedded={true} />
        ) : viewMode === 'health' ? (
           <HealthManagement houses={houses} />
        ) : viewMode === 'guests' ? (
           <GuestManager guestReports={guestReports} pdfConfig={pdfConfig} />
        ) : viewMode === 'officials' ? (
           <OfficialManagement officials={officials} houses={houses} />
        ) : viewMode === 'table' ? (
          <ResidentTableView 
            filteredHouses={filteredHouses}
            selectedMonth={selectedMonth}
            selectedIds={selectedIds}
            handleSelectAll={handleSelectAll}
            handleSelectOne={handleSelectOne}
            openDetail={openDetail}
            handleOpenEdit={handleOpenEdit}
            handleDelete={handleDelete}
            onSendWhatsApp={handleSendWhatsApp}
            handleUpdateHouse={updateHouseData}
          />
        ) : viewMode === 'map' ? (
      <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm overflow-hidden">
        <HouseMap 
          houses={filteredHouses} 
          isAdmin={true} 
          reports={reports} 
          officials={officials}
          iuranPayments={iuranPayments}
          onEditHouse={(h) => openDetail(h)}
        />
      </div>
    ) : (
      <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm text-center">
        <p className="text-slate-500 font-bold">Konten Sedang Dimuat...</p>
      </div>
    )}
        </React.Suspense>
      </motion.div>

      {/* Resident Detail Drawer */}
      <AnimatePresence>
        {isDrawerOpen && (
          <React.Suspense fallback={null}>
            <ResidentDetailDrawer 
              isOpen={isDrawerOpen}
              onClose={() => setIsDrawerOpen(false)}
              selectedResident={
                selectedResident
                  ? (houses.find(h => h.id === selectedResident.id || (h.block === selectedResident.block && String(h.number) === String(selectedResident.number))) || selectedResident)
                  : null
              }
              selectedMonth={selectedMonth}
              openPayModal={openPayModal}
              setSelectedHouseForBills={setSelectedHouseForBills}
              handleOpenEdit={handleOpenEdit}
              handleDelete={handleDelete}
            />
          </React.Suspense>
        )}
      </AnimatePresence>

      {isModalOpen && (
        <React.Suspense fallback={null}>
          <AddEditResidentModal 
            role={role}
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            editingHouseId={editingHouseId}
            formData={formData}
            setFormData={setFormData}
            handleSaveHouse={handleSaveHouse}
            activeFormTab={activeFormTab}
            setActiveFormTab={setActiveFormTab}
            houses={houses}
          />
        </React.Suspense>
      )}

      {/* Smart Occupant Transition Modal */}
      {transitionModalData && (
        <React.Suspense fallback={null}>
          <OccupantTransitionModal
            isOpen={!!transitionModalData}
            onClose={() => setTransitionModalData(null)}
            oldHouse={transitionModalData.oldHouse}
            newFormData={transitionModalData.newFormData}
            onConfirm={(action, options) => {
              const pendingData = transitionModalData.newFormData;
              const oldH = transitionModalData.oldHouse;
              setTransitionModalData(null);
              if (action === 'move_out') {
                executeSaveHouse(pendingData, oldH, options);
              } else {
                executeSaveHouse(pendingData, oldH);
              }
            }}
          />
        </React.Suspense>
      )}

      {/* Customizable Export & Print PDF Modal */}
      <AnimatePresence>
        {isExportModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.2 }}
              className="relative w-full max-w-5xl bg-white rounded-3xl border border-slate-100 shadow-2xl overflow-hidden p-6 sm:p-8 flex flex-col my-6 max-h-[92vh]"
            >
              {/* Close Button */}
              <button 
                onClick={() => setIsExportModalOpen(false)}
                className="absolute top-5 right-5 p-2 bg-slate-100 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-200 transition-colors z-10"
                aria-label="Tutup Modal"
              >
                <X size={18} />
              </button>

              {/* Header Modal Dinamis */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className={`p-3 rounded-2xl flex items-center justify-center ${
                    exportFormat === 'pdf' 
                      ? 'bg-rose-50 text-rose-600 border border-rose-100' 
                      : 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                  }`}>
                    {exportFormat === 'pdf' ? <Printer size={24} /> : <FileSpreadsheet size={24} />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg sm:text-xl font-extrabold text-slate-850">
                        {exportFormat === 'pdf' ? 'Cetak Dokumen Resmi (PDF)' : 'Ekspor Spreadsheet (Excel)'}
                      </h3>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        exportFormat === 'pdf' ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {exportFormat === 'pdf' ? 'Siap Cetak' : 'Data Tabular'}
                      </span>
                    </div>
                    <p className="text-slate-500 text-xs sm:text-sm mt-0.5">
                      {exportFormat === 'pdf' 
                        ? 'Pengaturan cetak lengkap dengan kop resmi RT 002 / RW 01, Kelurahan Tondo, Kota Palu.' 
                        : 'Unduh file spreadsheet format .xlsx untuk backup data dan olah tabel lanjutan.'}
                    </p>
                  </div>
                </div>

                {/* Tab Switcher Format: PDF vs Excel */}
                <div className="inline-flex p-1 bg-slate-100 rounded-2xl border border-slate-200/80 self-start sm:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => setExportFormat('pdf')}
                    className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      exportFormat === 'pdf'
                        ? 'bg-white text-rose-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Printer size={13} className="text-rose-600" />
                    <span>Dokumen PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportFormat('excel')}
                    className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      exportFormat === 'excel'
                        ? 'bg-white text-emerald-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <FileSpreadsheet size={13} className="text-emerald-600" />
                    <span>Spreadsheet Excel</span>
                  </button>
                </div>
              </div>

              {/* Main Content Area (Scrollable if needed) */}
              <div className="overflow-y-auto pr-1 space-y-6 flex-1 max-h-[calc(88vh-180px)]">
                {/* 1. Pemilihan Template Siap Pakai */}
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      1. Pilih Format / Template Laporan
                    </label>
                    <span className="text-[11px] text-slate-400 font-medium">Klik salah satu template di bawah</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {[
                      {
                        id: 'default',
                        icon: '🏛️',
                        title: 'Daftar Induk Warga RT 002',
                        desc: 'Standar resmi RT 002: Blok, No, Kepala Keluarga, Pemilik, HP, Status, Jiwa & Ket.',
                        badge: 'Rekomendasi',
                        badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                        onClick: () => {
                          setExportTemplate('default');
                          setIsBpbdTemplateSelected(false);
                          setSelectedExportCols(['block', 'number', 'headOfFamily', 'phone', 'ownerName', 'ownerPhone', 'status', 'residenceType', 'occupants', 'isVerified']);
                        }
                      },
                      {
                        id: 'bpbd',
                        icon: '📋',
                        title: 'Formulir Verifikasi BPBD Huntap',
                        desc: 'Format Berita Acara BPBD Kota Palu 16 kolom matriks (Status, Fisik, Sertifikasi, Renovasi).',
                        badge: 'Format Resmi Pemkot',
                        badgeColor: 'bg-rose-50 text-rose-700 border-rose-200',
                        onClick: () => {
                          setExportTemplate('bpbd');
                          setIsBpbdTemplateSelected(true);
                        }
                      },
                      {
                        id: 'ktp',
                        icon: '🪪',
                        title: 'Kependudukan & KTP Domisili',
                        desc: 'Pencocokan NIK, No. KK, status kesesuaian KTP domisili Pue Lombe & alamat KTP.',
                        badge: 'Kelurahan',
                        badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                        onClick: () => {
                          setExportTemplate('ktp');
                          setIsBpbdTemplateSelected(false);
                          setSelectedExportCols(['block', 'number', 'headOfFamily', 'nik', 'kkNumber', 'ktpStatus', 'addressKtp', 'gender', 'occupants']);
                        }
                      },
                      {
                        id: 'umkm',
                        icon: '🏪',
                        title: 'Katalog Usaha & UMKM Warga',
                        desc: 'Rekap pelaku usaha warga RT 002, kategori bisnis, lokasi lapak, dan kontak WhatsApp.',
                        badge: 'Ekonomi',
                        badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
                        onClick: () => {
                          setExportTemplate('umkm');
                          setIsBpbdTemplateSelected(false);
                          setSelectedExportCols(['block', 'number', 'headOfFamily', 'phone', 'businessName', 'businessCategory', 'businessLocation', 'businessPhone']);
                        }
                      },
                      {
                        id: 'pdam',
                        icon: '💧',
                        title: 'Inventaris Meteran Air PDAM',
                        desc: 'Pengawasan sambungan air bersih, nomor seri meteran resmi, dan kondisi jaringan fisik.',
                        badge: 'Fasilitas',
                        badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
                        onClick: () => {
                          setExportTemplate('pdam');
                          setIsBpbdTemplateSelected(false);
                          setSelectedExportCols(['block', 'number', 'headOfFamily', 'phone', 'pdamStatus', 'pdamMeterNumber', 'status']);
                        }
                      },
                      {
                        id: 'custom',
                        icon: '⚙️',
                        title: 'Kustomisasi Kolom Bebas',
                        desc: 'Pilih kombinasi kolom data kependudukan secara spesifik sesuai keperluan Anda.',
                        badge: 'Fleksibel',
                        badgeColor: 'bg-slate-100 text-slate-700 border-slate-200',
                        onClick: () => {
                          setExportTemplate('custom');
                          setIsBpbdTemplateSelected(false);
                        }
                      }
                    ].map((tpl) => {
                      const isSelected = (exportTemplate === tpl.id) || (tpl.id === 'bpbd' && isBpbdTemplateSelected);
                      return (
                        <div
                          key={tpl.id}
                          onClick={tpl.onClick}
                          className={`p-3.5 rounded-2xl border transition-all cursor-pointer text-left flex flex-col justify-between ${
                            isSelected 
                              ? 'border-indigo-600 bg-indigo-50/70 shadow-sm ring-2 ring-indigo-500/20' 
                              : 'border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-lg">{tpl.icon}</span>
                              <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold border ${tpl.badgeColor}`}>
                                {tpl.badge}
                              </span>
                            </div>
                            <h4 className="text-xs font-bold text-slate-800 leading-snug">{tpl.title}</h4>
                            <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{tpl.desc}</p>
                          </div>
                          <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between">
                            <span className="text-[10px] font-semibold text-slate-400">
                              {tpl.id === 'bpbd' ? 'Format Baku (16 Kolom)' : tpl.id === 'custom' ? 'Kustom Manual' : 'Template Terkonfigurasi'}
                            </span>
                            <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                              isSelected ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white'
                            }`}>
                              {isSelected && <Check size={10} className="stroke-[3]" />}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Lingkup Target Data (Filter Scope) */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                  <div className="md:col-span-4 bg-slate-50/70 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      2. Lingkup Baris Data
                    </label>

                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setExportTarget('all')}
                        className={`w-full flex items-center justify-between p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          exportTarget === 'all'
                            ? 'border-indigo-500 bg-white text-indigo-950 font-bold shadow-xs'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold">Semua Warga Terdaftar</div>
                          <div className="text-[10px] text-slate-500 font-normal">Seluruh unit rumah ({houses.length} unit)</div>
                        </div>
                        <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${exportTarget === 'all' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'}`}>
                          {exportTarget === 'all' && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setExportTarget('filtered')}
                        disabled={filteredHouses.length === 0}
                        className={`w-full flex items-center justify-between p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          exportTarget === 'filtered'
                            ? 'border-indigo-500 bg-white text-indigo-950 font-bold shadow-xs'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-50'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold">Sesuai Filter &amp; Pencarian</div>
                          <div className="text-[10px] text-slate-500 font-normal">Hasil filter aktif saat ini ({filteredHouses.length} unit)</div>
                        </div>
                        <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${exportTarget === 'filtered' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'}`}>
                          {exportTarget === 'filtered' && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                        </div>
                      </button>
                    </div>

                    {/* Live Preview Info Box */}
                    <div className="mt-3 p-3 bg-white rounded-xl border border-slate-200/80 space-y-1.5 text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-slate-800">
                        <Sparkles size={13} className="text-indigo-600" />
                        <span>Ringkasan Cetak:</span>
                      </div>
                      <div className="text-[11px] text-slate-600 space-y-1">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Total Baris:</span>
                          <span className="font-bold text-slate-800 font-mono">
                            {exportTarget === 'all' ? houses.length : filteredHouses.length} Unit
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Format Kertas:</span>
                          <span className="font-semibold text-slate-700">A4 Landscape</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Kop Surat:</span>
                          <span className="font-semibold text-slate-700">Resmi RT 002 Tondo</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Tanda Tangan:</span>
                          <span className="font-semibold text-emerald-600">Ketua RT 002</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 3. Panel Kolom (Khusus Template Non-BPBD atau Kustom) */}
                  <div className="md:col-span-8 flex flex-col border border-slate-200/80 rounded-2xl bg-slate-50/50 p-4">
                    {exportTemplate === 'bpbd' || isBpbdTemplateSelected ? (
                      <div className="flex flex-col items-center justify-center h-full text-center p-6 bg-white rounded-xl border border-amber-200/80 space-y-3">
                        <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-2xl border border-amber-200 flex items-center justify-center">
                          <ShieldCheck size={24} />
                        </div>
                        <div className="max-w-md">
                          <h4 className="text-sm font-bold text-slate-800">Format Baku Formulir Verifikasi BPBD</h4>
                          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                            Template ini menggunakan struktur <strong>16 kolom matriks resmi</strong> sesuai standar Berita Acara Pendataan Hunian Tetap BPBD Kota Palu (Pemilik, Blok, Unit, Penghuni, Hubungan, HP, Status Hunian: Jual/Sewa/Kosong/Alih Fungsi/Perubahan Bentuk, Jiwa, Kondisi Fisik, Sertifikasi, dan Catatan Potensi Tindak Lanjut).
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-xs font-bold">
                          <Check size={12} className="stroke-[3]" /> Seluruh 16 Kolom BPBD Otomatis Diterapkan
                        </span>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 border-b border-slate-200 pb-2">
                          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                            3. Kolom yang Ditampilkan ({selectedExportCols.length} Dipilih)
                          </label>
                          <div className="flex items-center gap-1.5">
                            <button 
                              type="button"
                              onClick={() => setSelectedExportCols([
                                'block', 'number', 'headOfFamily', 'phone', 'ownerName', 'ownerPhone',
                                'status', 'residenceType', 'occupants', 'isVerified'
                              ])}
                              className="text-[10px] px-2 py-0.5 rounded font-bold text-indigo-600 hover:bg-indigo-50 border border-indigo-200"
                            >
                              Bawaan
                            </button>
                            <button 
                              type="button"
                              onClick={() => setSelectedExportCols([
                                'block', 'number', 'headOfFamily', 'nik', 'kkNumber', 'phone', 'ownerName', 'ownerPhone', 'ownerRelationship',
                                'status', 'residenceType', 'joiningDate', 'gender', 'birthDate', 'religion',
                                'ktpStatus', 'addressKtp', 'buildingCondition', 'certificateStatus', 'hasStructuralModification',
                                'pdamStatus', 'pdamMeterNumber',
                                'occupants', 'education', 'jobCategory', 'economicStatus', 
                                'hasBusiness', 'businessName', 'businessCategory', 'businessLocation', 'businessPhone',
                                'isVerified', 'accessCode'
                              ])}
                              className="text-[10px] px-2 py-0.5 rounded font-bold text-slate-600 hover:bg-slate-100 border border-slate-200"
                            >
                              Pilih Semua
                            </button>
                            <button 
                              type="button"
                              onClick={() => setSelectedExportCols(['block', 'number', 'headOfFamily'])}
                              className="text-[10px] px-2 py-0.5 rounded font-bold text-rose-600 hover:bg-rose-50 border border-rose-200"
                            >
                              Minimal
                            </button>
                          </div>
                        </div>

                        <div className="overflow-y-auto max-h-[280px] pr-2 space-y-4 font-sans">
                          {[
                            { name: 'Data Dasar Hunian', items: [
                              { id: 'block', label: 'Blok' },
                              { id: 'number', label: 'No Rumah' },
                              { id: 'headOfFamily', label: 'Kepala Keluarga' },
                              { id: 'joiningDate', label: 'Mulai Menempati' },
                              { id: 'status', label: 'Status Hunian' },
                              { id: 'residenceType', label: 'Status Kepenghunian' }
                            ]},
                            { name: 'Kependudukan & KTP', items: [
                              { id: 'nik', label: 'NIK (16 Digit)' },
                              { id: 'kkNumber', label: 'Nomor Kartu Keluarga' },
                              { id: 'ktpStatus', label: 'Status KTP' },
                              { id: 'addressKtp', label: 'Alamat Sesuai KTP' },
                              { id: 'gender', label: 'Jenis Kelamin' },
                              { id: 'birthDate', label: 'Tanggal Lahir' },
                              { id: 'religion', label: 'Agama' },
                              { id: 'occupants', label: 'Jumlah Jiwa (Penghuni)' }
                            ]},
                            { name: 'Kontak & Legalitas Pemilik', items: [
                              { id: 'phone', label: 'No Telepon/WA' },
                              { id: 'ownerName', label: 'Pemilik Rumah (SK)' },
                              { id: 'ownerPhone', label: 'Kontak Pemilik' },
                              { id: 'ownerRelationship', label: 'Hubungan dgn Pemilik' }
                            ]},
                            { name: 'Fisik Bangunan & Verifikasi Huntap', items: [
                              { id: 'buildingCondition', label: 'Kondisi Bangunan' },
                              { id: 'certificateStatus', label: 'Status Sertifikasi' },
                              { id: 'hasStructuralModification', label: 'Perubahan Bentuk Fisik' }
                            ]},
                            { name: 'Fasilitas & Meteran Air PDAM', items: [
                              { id: 'pdamStatus', label: 'Status Meteran PDAM' },
                              { id: 'pdamMeterNumber', label: 'Nomor Seri Meteran' }
                            ]},
                            { name: 'Usaha & UMKM Warga', items: [
                              { id: 'hasBusiness', label: 'Memiliki Usaha' },
                              { id: 'businessName', label: 'Nama Usaha / Lapak' },
                              { id: 'businessCategory', label: 'Kategori Usaha' },
                              { id: 'businessLocation', label: 'Lokasi Usaha' },
                              { id: 'businessPhone', label: 'WhatsApp Usaha' }
                            ]},
                            { name: 'Sosial & Ekonomi', items: [
                              { id: 'education', label: 'Pendidikan Terakhir' },
                              { id: 'jobCategory', label: 'Pekerjaan' },
                              { id: 'economicStatus', label: 'Status Ekonomi' }
                            ]},
                            { name: 'Administrasi & Keamanan', items: [
                              { id: 'isVerified', label: 'Status Verifikasi' },
                              { id: 'accessCode', label: 'Kode Akses Warga (PIN)' }
                            ]}
                          ].map((group) => (
                            <div key={group.name} className="space-y-1.5">
                              <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{group.name}</h4>
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                                {group.items.map((col) => {
                                  const isChecked = selectedExportCols.includes(col.id);
                                  const isMandatory = ['block', 'number'].includes(col.id);
                                  return (
                                    <button
                                      key={col.id}
                                      type="button"
                                      onClick={() => {
                                        if (isMandatory) return;
                                        setExportTemplate('custom');
                                        if (isChecked) {
                                          setSelectedExportCols(selectedExportCols.filter(c => c !== col.id));
                                        } else {
                                          setSelectedExportCols([...selectedExportCols, col.id]);
                                        }
                                      }}
                                      className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-xl border text-left transition-colors cursor-pointer ${
                                        isChecked
                                          ? 'bg-white border-indigo-300 text-slate-800 shadow-2xs font-semibold'
                                          : 'bg-slate-100/60 border-slate-200 text-slate-500 hover:bg-white'
                                      }`}
                                    >
                                      <div className={`w-3.5 h-3.5 rounded flex items-center justify-center border text-[9px] ${
                                        isChecked ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 bg-white'
                                      }`}>
                                        {isChecked && '✓'}
                                      </div>
                                      <span className="truncate">{col.label} {isMandatory && <span className="text-rose-500">*</span>}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Modal Footer / Actions */}
              <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <ShieldAlert size={14} className="text-amber-500 shrink-0" />
                  <span>
                    Dokumen dicetak atas nama <strong>Pengurus RT 002 / RW 01</strong> Kelurahan Tondo dengan titimangsa resmi.
                  </span>
                </div>

                <div className="flex gap-2.5 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setIsExportModalOpen(false)}
                    className="flex-1 sm:flex-initial px-5 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handlePerformExport}
                    disabled={isGenerating || (selectedExportCols.length === 0 && !isBpbdTemplateSelected && exportTemplate !== 'bpbd')}
                    className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold text-white shadow-md transition-all cursor-pointer ${
                      isGenerating 
                        ? 'bg-slate-400 cursor-not-allowed' 
                        : exportFormat === 'pdf' 
                          ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20 active:scale-95' 
                          : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20 active:scale-95'
                    }`}
                  >
                    {isGenerating ? (
                      <span>Menyiapkan Dokumen...</span>
                    ) : exportFormat === 'pdf' ? (
                      <>
                        <Printer size={15} />
                        <span>Cetak PDF Sekarang</span>
                      </>
                    ) : (
                      <>
                        <Download size={15} />
                        <span>Unduh Excel Sekarang</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Excel Instant Validation & Preview Modal */}
      <AnimatePresence>
        {isExcelPreviewOpen && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.2 }}
              className="relative w-full max-w-5xl bg-white rounded-3xl border border-slate-100 shadow-2xl overflow-hidden p-8 flex flex-col my-8 h-[90vh] max-h-[800px]"
            >
              {/* Close Button */}
              <button
                onClick={() => {
                  setIsExcelPreviewOpen(false);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="absolute top-6 right-6 p-2 bg-slate-100 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-200 transition-colors"
              >
                <X size={20} />
              </button>

              {/* Title & Description */}
              <div className="flex items-center gap-3 mb-2 shrink-0">
                <div className="p-3 bg-indigo-50 text-indigo-600 rounded-2xl">
                  <FileText size={24} />
                </div>
                <div>
                  <h3 className="text-xl font-extrabold text-slate-800">Validasi & Preview Instan Sebelum Import</h3>
                  <p className="text-slate-500 text-sm">Menampilkan data hasil analisa file <span className="font-semibold text-slate-700">{previewFileName}</span></p>
                </div>
              </div>

              <hr className="border-slate-100 my-4 shrink-0" />

              {/* Statistics Row */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6 shrink-0">
                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100">
                  <span className="text-[10px] font-semibold tracking-widest text-slate-400 uppercase">Total Baris</span>
                  <p className="text-2xl font-semibold text-slate-800 mt-1">{excelPreviewData.length}</p>
                </div>
                <div className="bg-indigo-50/55 rounded-2xl p-4 border border-indigo-50">
                  <span className="text-[10px] font-semibold tracking-widest text-indigo-500 uppercase">Warga Baru (Tambah)</span>
                  <p className="text-2xl font-semibold text-indigo-650 mt-1">+{previewStats.add}</p>
                </div>
                <div className="bg-amber-50/55 rounded-2xl p-4 border border-amber-50">
                  <span className="text-[10px] font-semibold tracking-widest text-amber-500 uppercase">Perbarui Data</span>
                  <p className="text-2xl font-semibold text-amber-650 mt-1">↺ {previewStats.update}</p>
                </div>
                <div className="bg-rose-50/55 rounded-2xl p-4 border border-rose-50">
                  <span className="text-[10px] font-semibold tracking-widest text-rose-500 uppercase">Format Salah</span>
                  <p className="text-2xl font-semibold text-rose-650 mt-1">{previewStats.invalid}</p>
                </div>
              </div>

              {/* Filter Tabs inside preview */}
              <div className="flex items-center justify-between gap-4 mb-4 shrink-0">
                <div className="flex bg-slate-100 p-1.5 rounded-2xl gap-1 overflow-x-auto no-scrollbar max-w-full">
                  {(['all', 'add', 'update', 'invalid'] as const).map((tab) => {
                    const label = tab === 'all' ? 'Semua' : tab === 'add' ? 'Akan Ditambah' : tab === 'update' ? 'Akan Diperbarui' : 'Format Salah';
                    const count = tab === 'all' ? excelPreviewData.length : tab === 'add' ? previewStats.add : tab === 'update' ? previewStats.update : previewStats.invalid;
                    const isActive = previewFilterTab === tab;
                    return (
                      <button
                        key={tab}
                        onClick={() => setPreviewFilterTab(tab)}
                        className={`px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors ${
                          isActive
                            ? 'bg-white text-slate-800 shadow-sm'
                            : 'text-slate-400 hover:text-slate-600 hover:bg-white/40'
                        }`}
                      >
                        {label} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scrollable table of preview data */}
              <div className="flex-1 overflow-auto border border-slate-100 rounded-2xl bg-slate-50/35">
                <table className="w-full text-left border-collapse font-sans min-w-[650px]">
                  <thead>
                    <tr className="bg-slate-100/80 sticky top-0 border-b border-slate-200">
                      <th className="px-5 py-3 text-[10px] font-semibold text-slate-400 uppercase tracking-widest w-24">Blok</th>
                      <th className="px-5 py-3 text-[10px] font-semibold text-slate-400 uppercase tracking-widest w-24">No Rumah</th>
                      <th className="px-5 py-3 text-[10px] font-semibold text-slate-400 uppercase tracking-widest">Kepala Keluarga</th>
                      <th className="px-5 py-3 text-[10px] font-semibold text-slate-400 uppercase tracking-widest w-40 text-center">Rencana Aksi</th>
                      <th className="px-5 py-3 text-[10px] font-semibold text-slate-400 uppercase tracking-widest">Detail Perubahan / Pesan Validasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {excelPreviewData
                      .filter(item => {
                        if (previewFilterTab === 'all') return true;
                        return item.status === previewFilterTab;
                      })
                      .map((item, idx) => {
                        return (
                          <tr key={idx} className="hover:bg-slate-100/35 transition-colors">
                            <td className="px-5 py-4 text-xs font-semibold text-slate-800 uppercase">
                              {item.block || (
                                <span className="text-rose-500 font-bold italic text-[11px]">Kosong</span>
                              )}
                            </td>
                            <td className="px-5 py-4 text-xs font-semibold text-slate-800">
                              {item.number || (
                                <span className="text-rose-500 font-bold italic text-[11px]">Kosong</span>
                              )}
                            </td>
                            <td className="px-5 py-4 text-xs font-medium text-slate-650">
                              {item.headOfFamily}
                            </td>
                            <td className="px-5 py-4 text-center">
                              {item.status === 'add' && (
                                <span className="inline-block px-3 py-1 bg-indigo-50 text-indigo-700 border border-indigo-150 rounded-xl text-[10px] font-semibold uppercase tracking-widest">🆕 Baru
                                </span>
                              )}
                              {item.status === 'update' && (
                                <span className="inline-block px-3 py-1 bg-amber-50 text-amber-700 border border-amber-150 rounded-xl text-[10px] font-semibold uppercase tracking-widest">🔄 Update
                                </span>
                              )}
                              {item.status === 'invalid' && (
                                <span className="inline-block px-3 py-1 bg-rose-50 text-rose-700 border border-rose-150 rounded-xl text-[10px] font-semibold uppercase tracking-widest">Lewati
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-4 text-xs">
                              {item.status === 'invalid' && (
                                <div className="space-y-1">
                                  {item.errors.map((err: string, i: number) => (
                                    <div key={i} className="text-rose-600 font-semibold flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 bg-rose-500 rounded-full" />
                                      {err}
                                    </div>
                                  ))}
                                </div>
                              )}
                              {item.status === 'add' && (
                                <div className="text-slate-400">
                                  {item.warnings.length > 0 ? (
                                    <div className="space-y-1">
                                      {item.warnings.map((warn: string, i: number) => (
                                        <div key={i} className="text-amber-600 font-bold flex items-center gap-1">
                                          <span className="w-1.5 h-1.5 bg-amber-500 rounded-full" />
                                          {warn}
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <span className="text-indigo-500 font-bold font-sans">Rumah baru akan ditambahkan ke sistem</span>
                                  )}
                                </div>
                              )}
                              {item.status === 'update' && (
                                <div className="space-y-1">
                                  {item.changes.length > 0 ? (
                                    <div className="grid grid-cols-1 gap-1 text-[11px] font-sans">
                                      {item.changes.map((change: any, i: number) => (
                                        <div key={i} className="text-slate-600 flex items-center flex-wrap gap-x-1.5">
                                          <span className="font-bold text-slate-800">{change.label}:</span>
                                          <span className="line-through text-slate-400">{change.from !== undefined ? String(change.from) : 'Kosong'}</span>
                                          <span className="text-slate-400">➔</span>
                                          <span className="text-indigo-600 font-bold">{String(change.to)}</span>
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <span className="text-slate-400 italic font-sans">Data sama dengan yang ada di sistem (tidak diupdate)</span>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    {excelPreviewData.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-5 py-12 text-center text-slate-400 font-medium font-sans">
                          Tidak ada data yang tersedia untuk divalidasi.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Warning footer message if any invalids exist */}
              {previewStats.invalid > 0 && (
                <div className="mt-4 p-3.5 bg-rose-50 text-rose-700 rounded-2xl flex items-center gap-2 border border-rose-100 shrink-0">
                  <AlertCircle size={16} className="shrink-0" />
                  <p className="text-xs font-semibold">Terdapat <span className="font-semibold">{previewStats.invalid}</span> baris dengan kesalahan format. Baris-baris ini akan dilewati secara otomatis untuk mencegah kerusakan data.</p>
                </div>
              )}

              {/* Confirm & Process Panel */}
              <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-100 shrink-0">
                <div className="text-[11px] text-slate-400 font-sans max-w-lg">
                  Pastikan seluruh data hasil parsing di atas telah sesuai sebelum menyimpannya ke database warga RT 02.
                </div>

                <div className="flex gap-3 w-full sm:w-auto">
                  <button
                    onClick={() => {
                      setIsExcelPreviewOpen(false);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    disabled={isUploading}
                    className="flex-1 sm:flex-initial px-6 py-3 border border-slate-200 rounded-2xl text-xs font-semibold uppercase tracking-wider text-slate-600 hover:bg-slate-55 transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    onClick={handlePerformImportPreview}
                    disabled={isUploading || (previewStats.add === 0 && previewStats.update === 0)}
                    className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-8 py-3 rounded-2xl text-xs font-semibold uppercase tracking-wider text-white shadow-lg transition-colors ${
                      isUploading 
                        ? 'bg-indigo-400 cursor-not-allowed shadow-none' 
                        : (previewStats.add === 0 && previewStats.update === 0)
                          ? 'bg-slate-300 cursor-not-allowed shadow-none text-slate-400'
                          : 'bg-indigo-600 hover:bg-indigo-700 hover:shadow-2xs'
                    }`}
                  >
                    {isUploading ? 'Menyimpan...' : `Konfirmasi & Import (${previewStats.add + previewStats.update} Data)`}
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {isExcelImportOpen && (
        <React.Suspense fallback={null}>
          <ExcelImportModal
            isOpen={isExcelImportOpen}
            onClose={() => setIsExcelImportOpen(false)}
            houses={houses}
            onUpdateHouse={updateHouseData}
          />
        </React.Suspense>
      )}
    </motion.div>
  );
};
