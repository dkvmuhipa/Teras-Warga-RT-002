import React, { useMemo, useRef, useState } from 'react';
import { X, Upload, Download, FileSpreadsheet, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { House } from '../../../types';
import { updateHouseData } from '../../../services/databaseService';
import { naturalSortBlockAndNumber } from '../../../services/excelService';

interface PBBImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  houses: House[];
  selectedYear: string;
}

type PbbField =
  | 'pbbNop' | 'pbbTaxpayerName' | 'pbbYear' | 'pbbAmount' | 'pbbStatus'
  | 'pbbSpptAtRt' | 'pbbPaymentStatus' | 'pbbProofAtRt' | 'pbbPaidDate' | 'pbbNotes';

interface PreviewRow {
  rowNum: number;
  unitLabel: string;
  house?: House;
  updates: Partial<House>;
  changes: { field: PbbField; label: string; oldVal: string; newVal: string }[];
  errors: string[];
  warnings: string[];
}

const FIELD_LABELS: Record<PbbField, string> = {
  pbbNop: 'NOP',
  pbbTaxpayerName: 'Nama di SPPT',
  pbbYear: 'Tahun',
  pbbAmount: 'Nominal',
  pbbStatus: 'Pengambilan SPPT',
  pbbSpptAtRt: 'SPPT di RT',
  pbbPaymentStatus: 'Status Bayar',
  pbbProofAtRt: 'Bukti di RT',
  pbbPaidDate: 'Tgl Bayar',
  pbbNotes: 'Catatan'
};

const unitKey = (block?: string, number?: string | number) =>
  `${String(block || '').trim().toUpperCase()}-${String(number ?? '').trim().toUpperCase().padStart(2, '0')}`;

/** Normalisasi NOP ke format 72.71.xxx.xxx.xxx-xxxx.x (18 digit). */
export const normalizeNop = (raw: string): { value: string; valid: boolean } => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return { value: '', valid: true };
  if (digits.length !== 18) return { value: String(raw).trim(), valid: false };
  const v = `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4, 7)}.${digits.slice(7, 10)}.${digits.slice(10, 13)}-${digits.slice(13, 17)}.${digits.slice(17)}`;
  return { value: v, valid: true };
};

const pickEnum = (raw: string, map: Array<[RegExp, string]>): string | null => {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  for (const [re, val] of map) if (re.test(s)) return val;
  return null;
};

const toDateStr = (cell: any): string => {
  if (cell instanceof Date && !isNaN(cell.getTime())) {
    const d = new Date(cell.getTime() - cell.getTimezoneOffset() * 60000);
    return d.toISOString().slice(0, 10);
  }
  const s = String(cell ?? '').trim();
  if (!s) return '';
  const dmy = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  const ymd = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymd) return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  return '';
};

const HEADER_ALIASES: Record<string, string> = {
  blok: 'block',
  'nomor unit': 'number', 'no unit': 'number', 'no. unit': 'number', nomor: 'number', no: 'number',
  'nama kk': 'headOfFamily', 'nama penghuni / kk': 'headOfFamily', 'nama penghuni': 'headOfFamily',
  nop: 'pbbNop', 'nomor objek pajak': 'pbbNop', 'nomor objek pajak (nop)': 'pbbNop',
  'nama wajib pajak': 'pbbTaxpayerName', 'nama di sppt': 'pbbTaxpayerName', 'nama wajib pajak (sppt)': 'pbbTaxpayerName', 'nama wajib pajak (= nama sk)': 'pbbTaxpayerName',
  tahun: 'pbbYear', 'tahun pajak': 'pbbYear',
  nominal: 'pbbAmount', 'nominal pbb': 'pbbAmount', 'nominal pbb (rp)': 'pbbAmount', ketetapan: 'pbbAmount',
  'pengambilan sppt': 'pbbStatus', 'status sppt': 'pbbStatus', 'pengambilan sppt (sudah/belum)': 'pbbStatus',
  'sppt di rt': 'pbbSpptAtRt', 'sppt di rt (ada/belum)': 'pbbSpptAtRt',
  'status bayar': 'pbbPaymentStatus', 'status bayar (lunas/belum)': 'pbbPaymentStatus',
  'bukti di rt': 'pbbProofAtRt', 'bukti bayar di rt': 'pbbProofAtRt', 'bukti di rt (ada/belum)': 'pbbProofAtRt',
  'tanggal bayar': 'pbbPaidDate', 'tgl bayar': 'pbbPaidDate', 'tanggal bayar (dd/mm/yyyy)': 'pbbPaidDate',
  catatan: 'pbbNotes', 'catatan pbb': 'pbbNotes'
};

export const PBBImportModal: React.FC<PBBImportModalProps> = ({ isOpen, onClose, houses, selectedYear }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [progress, setProgress] = useState(0);

  const sortedHouses = useMemo(
    () => [...houses].sort((a, b) => naturalSortBlockAndNumber(a.block, String(a.number ?? ''), b.block, String(b.number ?? ''))),
    [houses]
  );

  const reset = () => {
    setFileName('');
    setRows([]);
    setProgress(0);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleClose = () => {
    if (isSaving) return;
    reset();
    onClose();
  };

  const handleDownloadTemplate = async () => {
    try {
      const ExcelJS = (await import('exceljs')).default;
      const wb = new ExcelJS.Workbook();
      const sh = wb.addWorksheet(`SPPT PBB ${selectedYear}`);
      sh.columns = [
        { header: 'Blok', key: 'block', width: 8 },
        { header: 'Nomor Unit', key: 'number', width: 11 },
        { header: 'Nama KK', key: 'headOfFamily', width: 24 },
        { header: 'NOP', key: 'pbbNop', width: 28 },
        { header: 'Nama Wajib Pajak (= Nama SK)', key: 'pbbTaxpayerName', width: 28 },
        { header: 'Tahun', key: 'pbbYear', width: 8 },
        { header: 'Nominal PBB (Rp)', key: 'pbbAmount', width: 16 },
        { header: 'Pengambilan SPPT (Sudah/Belum)', key: 'pbbStatus', width: 28 },
        { header: 'SPPT di RT (Ada/Belum)', key: 'pbbSpptAtRt', width: 22 },
        { header: 'Status Bayar (Lunas/Belum)', key: 'pbbPaymentStatus', width: 24 },
        { header: 'Bukti di RT (Ada/Belum)', key: 'pbbProofAtRt', width: 22 },
        { header: 'Tanggal Bayar (DD/MM/YYYY)', key: 'pbbPaidDate', width: 24 },
        { header: 'Catatan', key: 'pbbNotes', width: 30 }
      ];
      // NOP disimpan sebagai teks agar 18 digit tidak terpotong oleh Excel
      sh.getColumn('pbbNop').numFmt = '@';
      sh.getColumn('pbbAmount').numFmt = '#,##0';

      sortedHouses.forEach(h => {
        sh.addRow({
          block: h.block,
          number: h.number,
          headOfFamily: h.headOfFamily && h.headOfFamily !== '-' ? h.headOfFamily : '',
          pbbNop: h.pbbNop || '',
          pbbTaxpayerName: h.pbbTaxpayerName || (h.ownerName && h.ownerName !== '-' ? h.ownerName.toUpperCase() : ''),
          pbbYear: h.pbbYear || selectedYear,
          pbbAmount: h.pbbAmount || null,
          pbbStatus: h.pbbStatus === 'Sudah Diambil' ? 'Sudah' : 'Belum',
          pbbSpptAtRt: h.pbbSpptAtRt === 'Ada di RT' ? 'Ada' : 'Belum',
          pbbPaymentStatus: h.pbbPaymentStatus === 'Lunas' ? 'Lunas' : 'Belum',
          pbbProofAtRt: h.pbbProofAtRt === 'Ada di RT' ? 'Ada' : 'Belum',
          pbbPaidDate: h.pbbPaidDate ? h.pbbPaidDate.split('-').reverse().join('/') : '',
          pbbNotes: h.pbbNotes || ''
        });
      });

      const header = sh.getRow(1);
      header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
      header.alignment = { vertical: 'middle', wrapText: true };
      header.height = 32;
      ['A', 'B', 'C'].forEach(col => {
        for (let r = 2; r <= sh.rowCount; r++) {
          sh.getCell(`${col}${r}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        }
      });
      sh.views = [{ state: 'frozen', xSplit: 3, ySplit: 1 }];

      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `Template_Import_SPPT_PBB_${selectedYear}.xlsx`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast.success('Template berhasil diunduh. Kolom abu-abu (Blok, No, Nama) jangan diubah.');
    } catch (e) {
      console.error(e);
      toast.error('Gagal membuat template Excel.');
    }
  };

  const handleFile = async (file: File) => {
    setIsParsing(true);
    setFileName(file.name);
    try {
      const ExcelJS = (await import('exceljs')).default;
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await file.arrayBuffer());
      const sh = wb.worksheets[0];
      if (!sh) throw new Error('Sheet kosong');

      // Cari baris header
      let headerRow = 1;
      for (let r = 1; r <= Math.min(10, sh.rowCount); r++) {
        const txt = (sh.getRow(r).values as any[]).map(v => String(v ?? '').toLowerCase()).join('|');
        if (txt.includes('blok') && (txt.includes('nop') || txt.includes('objek pajak'))) { headerRow = r; break; }
      }
      const colMap: Record<number, string> = {};
      sh.getRow(headerRow).eachCell((cell, col) => {
        const key = HEADER_ALIASES[String(cell.text || '').trim().toLowerCase()];
        if (key) colMap[col] = key;
      });
      const mapped = Object.values(colMap);
      if (!mapped.includes('block') || !mapped.includes('number')) {
        toast.error('Kolom "Blok" dan "Nomor Unit" tidak ditemukan. Gunakan template dari tombol Unduh Template.');
        setIsParsing(false);
        return;
      }

      const byUnit = new Map<string, House>();
      houses.forEach(h => byUnit.set(unitKey(h.block, h.number), h));

      const parsed: PreviewRow[] = [];
      for (let r = headerRow + 1; r <= sh.rowCount; r++) {
        const row = sh.getRow(r);
        const raw: Record<string, any> = {};
        Object.entries(colMap).forEach(([col, key]) => {
          const cell = row.getCell(Number(col));
          raw[key] = key === 'pbbPaidDate' ? (cell.value instanceof Date ? cell.value : cell.text) : cell.text;
        });
        if (!String(raw.block || '').trim() && !String(raw.number || '').trim()) continue;

        const label = unitKey(raw.block, raw.number);
        const house = byUnit.get(label);
        const pr: PreviewRow = { rowNum: r, unitLabel: label, house, updates: {}, changes: [], errors: [], warnings: [] };
        if (!house) {
          pr.errors.push('Unit tidak terdaftar di Data Warga');
          parsed.push(pr);
          continue;
        }

        const setField = (field: PbbField, newVal: any, display?: string) => {
          const oldVal = (house as any)[field];
          if (String(oldVal ?? '') === String(newVal ?? '')) return;
          (pr.updates as any)[field] = newVal;
          pr.changes.push({
            field,
            label: FIELD_LABELS[field],
            oldVal: oldVal === undefined || oldVal === '' ? '—' : String(oldVal),
            newVal: display ?? String(newVal)
          });
        };

        // NOP
        const nopRaw = String(raw.pbbNop ?? '').trim();
        if (nopRaw) {
          const { value, valid } = normalizeNop(nopRaw);
          if (!valid) pr.errors.push(`NOP "${nopRaw}" harus 18 digit`);
          else setField('pbbNop', value);
        }

        // Nama Wajib Pajak = Nama Pemilik di SK Huntap
        const skName = house.ownerName && house.ownerName.trim() !== '-' ? house.ownerName.trim().toUpperCase() : '';
        const taxName = String(raw.pbbTaxpayerName ?? '').trim().toUpperCase();
        if (taxName) {
          setField('pbbTaxpayerName', taxName);
          if (skName && taxName.replace(/\s+/g, ' ') !== skName.replace(/\s+/g, ' ')) {
            pr.warnings.push(`Nama SPPT "${taxName}" berbeda dengan Nama SK "${skName}"`);
          }
        } else if (skName && !house.pbbTaxpayerName) {
          setField('pbbTaxpayerName', skName, `${skName} (dari SK)`);
        }

        const year = String(raw.pbbYear ?? '').replace(/\D/g, '');
        if (year) {
          if (year.length !== 4) pr.warnings.push(`Tahun "${raw.pbbYear}" diabaikan`);
          else setField('pbbYear', year);
        }

        const amountStr = String(raw.pbbAmount ?? '').replace(/[^\d]/g, '');
        if (amountStr) setField('pbbAmount', Number(amountStr), `Rp ${Number(amountStr).toLocaleString('id-ID')}`);

        const enumFields: Array<[PbbField, Array<[RegExp, string]>]> = [
          ['pbbStatus', [[/^sudah/, 'Sudah Diambil'], [/^belum/, 'Belum Diambil']]],
          ['pbbSpptAtRt', [[/^ada/, 'Ada di RT'], [/^(belum|tidak)/, 'Belum Ada']]],
          ['pbbPaymentStatus', [[/^lunas/, 'Lunas'], [/^(belum|tidak)/, 'Belum Lunas']]],
          ['pbbProofAtRt', [[/^ada/, 'Ada di RT'], [/^(belum|tidak)/, 'Belum Ada']]]
        ];
        enumFields.forEach(([field, map]) => {
          const s = String(raw[field] ?? '');
          if (!s.trim()) return;
          const v = pickEnum(s, map);
          if (!v) pr.warnings.push(`${FIELD_LABELS[field]} "${s}" tidak dikenali`);
          else setField(field, v);
        });

        if (raw.pbbPaidDate !== undefined && String(raw.pbbPaidDate).trim() !== '') {
          const d = toDateStr(raw.pbbPaidDate);
          if (!d) pr.warnings.push(`Tanggal bayar "${raw.pbbPaidDate}" tidak valid`);
          else setField('pbbPaidDate', d);
        }

        const notes = String(raw.pbbNotes ?? '').trim();
        if (notes) setField('pbbNotes', notes);

        parsed.push(pr);
      }

      // Deteksi NOP ganda (di file maupun bentrok dengan unit lain di database)
      const nopOwner = new Map<string, string>();
      houses.forEach(h => { if (h.pbbNop) nopOwner.set(normalizeNop(h.pbbNop).value, unitKey(h.block, h.number)); });
      const seenInFile = new Map<string, string>();
      parsed.forEach(pr => {
        const nop = (pr.updates.pbbNop as string) || pr.house?.pbbNop;
        if (!nop) return;
        const n = normalizeNop(nop).value;
        const other = seenInFile.get(n);
        if (other && other !== pr.unitLabel) pr.warnings.push(`NOP sama dengan unit ${other} di file`);
        seenInFile.set(n, pr.unitLabel);
        const dbOwner = nopOwner.get(n);
        if (pr.updates.pbbNop && dbOwner && dbOwner !== pr.unitLabel) pr.warnings.push(`NOP sudah dipakai unit ${dbOwner}`);
      });

      setRows(parsed);
      const changed = parsed.filter(p => p.changes.length > 0 && p.errors.length === 0).length;
      toast.success(`${parsed.length} baris dibaca, ${changed} unit akan diperbarui.`);
    } catch (e) {
      console.error(e);
      toast.error('Gagal membaca file. Pastikan format .xlsx valid.');
    } finally {
      setIsParsing(false);
    }
  };

  const toSave = rows.filter(r => r.house && r.errors.length === 0 && r.changes.length > 0);
  const errorRows = rows.filter(r => r.errors.length > 0);
  const unchanged = rows.filter(r => r.errors.length === 0 && r.changes.length === 0);
  const warningCount = rows.filter(r => r.warnings.length > 0).length;

  const handleSave = async () => {
    if (toSave.length === 0) return;
    setIsSaving(true);
    let ok = 0;
    let fail = 0;
    for (let i = 0; i < toSave.length; i++) {
      const r = toSave[i];
      try {
        await updateHouseData(r.house!.id, r.updates);
        ok++;
      } catch (e) {
        console.error(e);
        fail++;
      }
      setProgress(Math.round(((i + 1) / toSave.length) * 100));
    }
    setIsSaving(false);
    if (fail === 0) {
      toast.success(`${ok} unit berhasil diperbarui dari Excel.`);
      reset();
      onClose();
    } else {
      toast.warning(`${ok} unit berhasil, ${fail} gagal disimpan. Coba ulangi untuk yang gagal.`);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 overflow-y-auto">
      <div className="relative w-full max-w-5xl bg-white rounded-3xl border border-slate-100 shadow-2xl flex flex-col max-h-[92vh] my-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 p-5 sm:p-6 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-teal-50 border border-teal-100 text-teal-700 flex items-center justify-center">
              <FileSpreadsheet size={18} />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Import Massal NOP &amp; SPPT PBB</h3>
              <p className="text-xs text-slate-500">Unduh template, isi NOP dan status SPPT, lalu unggah kembali. Sel kosong tidak menimpa data lama.</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            disabled={isSaving}
            className="p-2 bg-slate-100 text-slate-500 hover:text-slate-800 rounded-full hover:bg-slate-200 transition-colors cursor-pointer"
            aria-label="Tutup"
          >
            <X size={16} />
          </button>
        </div>

        {/* Steps */}
        <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-3 border-b border-slate-100">
          <button
            onClick={handleDownloadTemplate}
            className="p-4 rounded-2xl border border-slate-200 hover:border-teal-300 hover:bg-teal-50/40 text-left transition-colors cursor-pointer flex items-center gap-3"
          >
            <Download size={18} className="text-teal-700 shrink-0" />
            <div>
              <p className="text-xs font-bold text-slate-800">1. Unduh Template ({sortedHouses.length} unit)</p>
              <p className="text-[11px] text-slate-500">Sudah terisi Blok, Nomor, Nama KK dan data PBB yang ada.</p>
            </div>
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            disabled={isParsing || isSaving}
            className="p-4 rounded-2xl border border-dashed border-slate-300 hover:border-teal-400 hover:bg-teal-50/40 text-left transition-colors cursor-pointer flex items-center gap-3"
          >
            {isParsing ? <Loader2 size={18} className="text-teal-700 animate-spin shrink-0" /> : <Upload size={18} className="text-teal-700 shrink-0" />}
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-800 truncate">{fileName ? `File: ${fileName}` : '2. Unggah File Excel (.xlsx)'}</p>
              <p className="text-[11px] text-slate-500">NOP otomatis dirapikan ke format 72.71.xxx.xxx.xxx-xxxx.x</p>
            </div>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx"
            className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
          />
        </div>

        {/* Preview */}
        {rows.length > 0 && (
          <>
            <div className="px-5 sm:px-6 pt-4 flex flex-wrap gap-2 text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono tabular-nums">{toSave.length} akan diperbarui</span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-50 text-slate-600 border border-slate-200 font-mono tabular-nums">{unchanged.length} tanpa perubahan</span>
              {warningCount > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 font-mono tabular-nums">{warningCount} peringatan</span>
              )}
              {errorRows.length > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-mono tabular-nums">{errorRows.length} dilewati (error)</span>
              )}
            </div>
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-2">
              {[...errorRows, ...toSave, ...rows.filter(r => r.errors.length === 0 && r.changes.length === 0 && r.warnings.length > 0)].map(r => (
                <div
                  key={r.rowNum}
                  className={`p-3 rounded-2xl border text-xs ${
                    r.errors.length ? 'bg-rose-50/50 border-rose-200' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {r.errors.length ? <AlertTriangle size={13} className="text-rose-600" /> : <CheckCircle2 size={13} className="text-emerald-600" />}
                      <span className="font-mono font-bold text-slate-800 tabular-nums">{r.unitLabel}</span>
                      <span className="text-slate-500">{r.house?.headOfFamily || ''}</span>
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono tabular-nums">Baris {r.rowNum}</span>
                  </div>
                  {r.changes.length > 0 && (
                    <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1">
                      {r.changes.map(c => (
                        <div key={c.field} className="text-[11px] text-slate-600">
                          <span className="font-semibold text-slate-500">{c.label}:</span>{' '}
                          <span className="line-through text-slate-400">{c.oldVal}</span>{' → '}
                          <span className={`font-bold text-slate-900 ${c.field === 'pbbNop' ? 'font-mono tabular-nums' : ''}`}>{c.newVal}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {[...r.errors, ...r.warnings].length > 0 && (
                    <ul className="mt-1.5 space-y-0.5">
                      {r.errors.map((e, i) => <li key={`e${i}`} className="text-[11px] text-rose-700 font-semibold">• {e}</li>)}
                      {r.warnings.map((w, i) => <li key={`w${i}`} className="text-[11px] text-amber-700 font-semibold">• {w}</li>)}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-100 flex items-center justify-between gap-3">
          <p className="text-[11px] text-slate-500">
            {isSaving ? `Menyimpan... ${progress}%` : 'Data baru tersimpan setelah Anda menekan tombol Simpan.'}
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={handleClose}
              disabled={isSaving}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              onClick={handleSave}
              disabled={toSave.length === 0 || isSaving}
              className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
            >
              {isSaving && <Loader2 size={13} className="animate-spin" />}
              Simpan <span className="font-mono tabular-nums">{toSave.length}</span> Unit
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
