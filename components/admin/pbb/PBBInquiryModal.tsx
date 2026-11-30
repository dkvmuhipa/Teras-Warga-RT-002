import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X, Search, CheckCircle2, AlertTriangle, RefreshCw, Loader2,
  Server, ShieldAlert, ListFilter, Play, Square, Check, Info
} from 'lucide-react';
import { toast } from 'sonner';
import { House } from '../../../types';
import { updateHouseData } from '../../../services/databaseService';
import {
  fetchPpobPbbSkus,
  getPpobStatus,
  inquirePbbByNop,
  PbbInquiryResult,
  PpobConfigStatus,
  PpobSkuItem
} from '../../../services/pbbInquiryService';
import { normalizeNop } from './PBBImportModal';

interface PBBInquiryModalProps {
  isOpen: boolean;
  onClose: () => void;
  houses: House[];
  selectedYear: string;
  initialHouse?: House | null;
}

interface BatchRowResult {
  house: House;
  result: PbbInquiryResult;
  applied?: boolean;
}

const formatRp = (n?: number) => `Rp ${(Number(n) || 0).toLocaleString('id-ID')}`;

export const PBBInquiryModal: React.FC<PBBInquiryModalProps> = ({
  isOpen,
  onClose,
  houses,
  selectedYear,
  initialHouse
}) => {
  const [tab, setTab] = useState<'single' | 'batch' | 'sku'>('single');
  const [statusLoading, setStatusLoading] = useState(false);
  const [ppobStatus, setPpobStatus] = useState<PpobConfigStatus | null>(null);
  const [statusError, setStatusError] = useState('');

  // Single Inquiry state
  const [nopInput, setNopInput] = useState('');
  const [yearInput, setYearInput] = useState(selectedYear);
  const [skuOverride, setSkuOverride] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [singleResult, setSingleResult] = useState<PbbInquiryResult | null>(null);
  const [isApplying, setIsApplying] = useState(false);

  // SKU Explorer state
  const [skuLoading, setSkuLoading] = useState(false);
  const [skuItems, setSkuItems] = useState<PpobSkuItem[]>([]);
  const [skuError, setSkuError] = useState('');

  // Batch Inquiry state
  const [batchOnlyUnpaid, setBatchOnlyUnpaid] = useState(true);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ done: 0, total: 0 });
  const [batchResults, setBatchResults] = useState<BatchRowResult[]>([]);
  const abortBatchRef = useRef(false);

  const housesWithNop = useMemo(
    () => houses.filter(h => normalizeNop(h.pbbNop || '').value.replace(/\D/g, '').length === 18),
    [houses]
  );

  const batchTargets = useMemo(
    () => (batchOnlyUnpaid ? housesWithNop.filter(h => h.pbbPaymentStatus !== 'Lunas') : housesWithNop),
    [housesWithNop, batchOnlyUnpaid]
  );

  useEffect(() => {
    if (!isOpen) return;
    setYearInput(selectedYear);
    setSingleResult(null);
    setStatusError('');
    if (initialHouse) {
      setTab('single');
      setNopInput(initialHouse.pbbNop || '');
    } else {
      setNopInput('');
    }
    loadStatus();
  }, [isOpen, initialHouse?.id, selectedYear]);

  const loadStatus = async () => {
    setStatusLoading(true);
    setStatusError('');
    try {
      const st = await getPpobStatus();
      setPpobStatus(st);
      if (st.configuredSku && !skuOverride) {
        setSkuOverride(st.configuredSku);
      }
    } catch (err: any) {
      setStatusError(err?.message || 'Gagal memeriksa status API PPOB.');
    } finally {
      setStatusLoading(false);
    }
  };

  const handleLoadSkus = async (forceRefresh = false) => {
    setSkuLoading(true);
    setSkuError('');
    try {
      const res = await fetchPpobPbbSkus(forceRefresh);
      if (!res.ok) {
        setSkuError(res.message || 'Gagal memuat daftar SKU PBB.');
      } else {
        setSkuItems(res.items);
        if (res.recommendedSku && !skuOverride) {
          setSkuOverride(res.recommendedSku);
        }
        toast.success(`Ditemukan ${res.items.length} produk PBB di Digiflazz.`);
      }
    } catch (err: any) {
      setSkuError(err?.message || 'Gagal menghubungi API daftar harga Digiflazz.');
    } finally {
      setSkuLoading(false);
    }
  };

  const handleRunSingleCheck = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const digits = nopInput.replace(/\D/g, '');
    if (digits.length !== 18) {
      toast.error('Masukkan 18 digit NOP yang valid.');
      return;
    }

    setIsChecking(true);
    setSingleResult(null);
    try {
      const res = await inquirePbbByNop({
        nop: digits,
        year: yearInput,
        skuCode: skuOverride.trim() || undefined
      });
      setSingleResult(res);
      if (res.billStatus === 'unpaid') {
        toast.info('Tagihan PBB ditemukan (Belum Lunas).');
      } else if (res.billStatus === 'paid_or_unavailable') {
        toast.success('Tagihan tidak tersedia / kemungkinan sudah lunas.');
      } else {
        toast.error(res.message);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Gagal memeriksa tagihan PPOB.');
    } finally {
      setIsChecking(false);
    }
  };

  const applyInquiryToHouse = async (house: House, res: PbbInquiryResult, markPaidIfUnavailable = false) => {
    const today = new Date().toISOString().slice(0, 10);
    const baseNote = `[Cek PPOB ${today}: ${res.billStatus === 'unpaid' ? `Tagihan ${formatRp(res.totalAmount || res.billAmount)}` : res.message}]`;
    const mergedNotes = house.pbbNotes
      ? `${house.pbbNotes.replace(/\[Cek PPOB[^\]]*\]/g, '').trim()} ${baseNote}`.trim()
      : baseNote;

    if (res.billStatus === 'unpaid') {
      await updateHouseData(house.id, {
        pbbYear: res.year || selectedYear,
        pbbPaymentStatus: 'Belum Lunas',
        pbbAmount: res.billAmount || res.totalAmount || house.pbbAmount || 0,
        ...(res.taxpayerName ? { pbbTaxpayerName: res.taxpayerName.toUpperCase() } : {}),
        pbbNotes: mergedNotes
      });
    } else if (res.billStatus === 'paid_or_unavailable' && markPaidIfUnavailable) {
      await updateHouseData(house.id, {
        pbbYear: res.year || selectedYear,
        pbbPaymentStatus: 'Lunas',
        pbbPaidDate: house.pbbPaidDate || today,
        pbbNotes: mergedNotes
      });
    }
  };

  const handleApplySingle = async (markPaidIfUnavailable = false) => {
    if (!initialHouse || !singleResult) return;
    setIsApplying(true);
    try {
      await applyInquiryToHouse(initialHouse, singleResult, markPaidIfUnavailable);
      toast.success(`Status PBB unit ${initialHouse.block}-${initialHouse.number} berhasil diperbarui!`);
    } catch {
      toast.error('Gagal menyimpan hasil cek ke database.');
    } finally {
      setIsApplying(false);
    }
  };

  const handleStartBatch = async () => {
    if (batchTargets.length === 0) {
      toast.warning('Belum ada unit yang memiliki NOP 18 digit.');
      return;
    }
    abortBatchRef.current = false;
    setIsBatchRunning(true);
    setBatchResults([]);
    setBatchProgress({ done: 0, total: batchTargets.length });

    for (let i = 0; i < batchTargets.length; i++) {
      if (abortBatchRef.current) break;
      const house = batchTargets[i];
      const digits = (house.pbbNop || '').replace(/\D/g, '');
      try {
        const res = await inquirePbbByNop({
          nop: digits,
          year: selectedYear,
          skuCode: skuOverride.trim() || undefined
        });
        setBatchResults(prev => [...prev, { house, result: res }]);
      } catch (err: any) {
        setBatchResults(prev => [
          ...prev,
          {
            house,
            result: {
              ok: false,
              configured: true,
              billStatus: 'error',
              nop: digits,
              year: selectedYear,
              message: err?.message || 'Error request'
            }
          }
        ]);
      }
      setBatchProgress({ done: i + 1, total: batchTargets.length });
      if (i < batchTargets.length - 1 && !abortBatchRef.current) {
        await new Promise(r => setTimeout(r, 750));
      }
    }
    setIsBatchRunning(false);
  };

  const handleApplyBatchRow = async (idx: number, markPaidIfUnavailable = false) => {
    const item = batchResults[idx];
    if (!item || item.applied) return;
    try {
      await applyInquiryToHouse(item.house, item.result, markPaidIfUnavailable);
      setBatchResults(prev => prev.map((r, i) => (i === idx ? { ...r, applied: true } : r)));
      toast.success(`Unit ${item.house.block}-${item.house.number} diperbarui.`);
    } catch {
      toast.error(`Gagal menyimpan unit ${item.house.block}-${item.house.number}.`);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-3xl border border-slate-100 shadow-2xl flex flex-col max-h-[92vh] my-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 p-5 sm:p-6 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-50 border border-sky-100 text-sky-700 flex items-center justify-center shrink-0">
              <Server size={18} />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Cek Status Bayar PBB via API Inquiry PPOB
                {initialHouse ? ` — Blok ${initialHouse.block}-${initialHouse.number}` : ''}
              </h3>
              <p className="text-xs text-slate-500">
                Mengecek tagihan aktif PBB Kota Palu berdasarkan NOP 18 digit melalui aggregator PPOB (Digiflazz Pasca).
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              if (!isBatchRunning) onClose();
            }}
            className="p-2 bg-slate-100 text-slate-500 hover:text-slate-800 rounded-full hover:bg-slate-200 transition-colors cursor-pointer"
            aria-label="Tutup"
          >
            <X size={16} />
          </button>
        </div>

        {/* Status Koneksi Banner */}
        <div className="px-5 sm:px-6 pt-4">
          {statusLoading ? (
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
              <Loader2 size={14} className="animate-spin text-sky-600" />
              Memeriksa konfigurasi server API PPOB...
            </div>
          ) : statusError ? (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
              <span>{statusError}</span>
              <button onClick={loadStatus} className="text-[11px] font-bold underline cursor-pointer shrink-0">
                Muat Ulang
              </button>
            </div>
          ) : ppobStatus && !ppobStatus.configured ? (
            <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 space-y-2">
              <div className="flex items-start gap-2.5">
                <ShieldAlert size={16} className="text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-950 space-y-1">
                  <p className="font-bold">API PPOB Digiflazz Belum Dikonfigurasi di Environment Server</p>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    Untuk mengaktifkan cek tagihan otomatis, tambahkan variabel berikut di Vercel Project Settings (Environment Variables) atau file <code className="font-mono bg-amber-100 px-1 rounded">.env</code> lokal:
                  </p>
                  <div className="font-mono text-[11px] bg-white/90 border border-amber-200 rounded-xl p-2.5 text-slate-800 space-y-0.5">
                    <div>DIGIFLAZZ_USERNAME=username_digiflazz_anda</div>
                    <div>DIGIFLAZZ_API_KEY=api_key_dev_atau_production</div>
                    <div>DIGIFLAZZ_PBB_SKU=kode_sku_pbb_palu <span className="text-slate-400"># opsional, bisa dicari otomatis</span></div>
                    <div>DIGIFLAZZ_TESTING=true <span className="text-slate-400"># true saat uji coba sandbox</span></div>
                  </div>
                </div>
              </div>
            </div>
          ) : ppobStatus ? (
            <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-emerald-900">
                <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                <span className="font-bold">Terhubung ({ppobStatus.usernamePreview})</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  ppobStatus.testingMode
                    ? 'bg-amber-100 text-amber-800 border-amber-200'
                    : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                }`}>
                  {ppobStatus.testingMode ? 'Mode Sandbox / Testing' : 'Mode Production'}
                </span>
                {ppobStatus.configuredSku && (
                  <span className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-emerald-200 text-slate-700">
                    SKU: {skuOverride || ppobStatus.configuredSku}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => { setTab('sku'); if (skuItems.length === 0) handleLoadSkus(false); }}
                className="text-[11px] font-bold text-emerald-800 hover:underline cursor-pointer"
              >
                Pilih / Cek SKU PBB Palu →
              </button>
            </div>
          ) : null}
        </div>

        {/* Tabs */}
        <div className="px-5 sm:px-6 pt-3 flex gap-2 border-b border-slate-100">
          {[
            { id: 'single', label: 'Cek Satuan / Uji NOP' },
            { id: 'batch', label: `Cek Massal (${housesWithNop.length} ber-NOP)` },
            { id: 'sku', label: 'Daftar SKU PBB Digiflazz' }
          ].map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id as any);
                if (t.id === 'sku' && skuItems.length === 0 && ppobStatus?.configured) {
                  handleLoadSkus(false);
                }
              }}
              className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                tab === t.id
                  ? 'border-sky-600 text-sky-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {tab === 'single' && (
            <>
              <form onSubmit={handleRunSingleCheck} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-5">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Nomor Objek Pajak (18 Digit NOP)
                  </label>
                  <input
                    type="text"
                    value={nopInput}
                    onChange={e => setNopInput(e.target.value)}
                    placeholder="Contoh: 72.71.010.001.002-0003.0"
                    className="w-full px-3 py-2 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Tahun</label>
                  <input
                    type="text"
                    value={yearInput}
                    onChange={e => setYearInput(e.target.value)}
                    maxLength={4}
                    className="w-full px-3 py-2 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    SKU Digiflazz <span className="text-slate-400 font-normal">(opsional)</span>
                  </label>
                  <input
                    type="text"
                    value={skuOverride}
                    onChange={e => setSkuOverride(e.target.value)}
                    placeholder="Auto-cari PBB Palu"
                    className="w-full px-3 py-2 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-mono outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                  />
                </div>
                <div className="md:col-span-2">
                  <button
                    type="submit"
                    disabled={isChecking || !ppobStatus?.configured}
                    className="w-full py-2 px-3 bg-sky-700 hover:bg-sky-800 disabled:bg-slate-300 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {isChecking ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                    Cek Status
                  </button>
                </div>
              </form>

              {!initialHouse && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span>Uji cepat Sandbox Digiflazz:</span>
                  <button
                    type="button"
                    onClick={() => setNopInput('329801092375999991')}
                    className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-mono font-semibold text-slate-700 cursor-pointer"
                  >
                    329801092375999991 (Test Tagihan Aktif)
                  </button>
                </div>
              )}

              {singleResult && (
                <div className={`p-4 rounded-2xl border space-y-3 ${
                  singleResult.billStatus === 'unpaid'
                    ? 'bg-amber-50/70 border-amber-200'
                    : singleResult.billStatus === 'paid_or_unavailable'
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : 'bg-rose-50/70 border-rose-200'
                }`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {singleResult.billStatus === 'unpaid' ? (
                        <AlertTriangle size={16} className="text-amber-600" />
                      ) : singleResult.billStatus === 'paid_or_unavailable' ? (
                        <CheckCircle2 size={16} className="text-emerald-600" />
                      ) : (
                        <ShieldAlert size={16} className="text-rose-600" />
                      )}
                      <span className="text-xs font-extrabold text-slate-900">
                        {singleResult.billStatus === 'unpaid'
                          ? 'Tagihan Aktif Ditemukan (Belum Lunas)'
                          : singleResult.billStatus === 'paid_or_unavailable'
                            ? 'Tagihan Tidak Tersedia / Kemungkinan Sudah Lunas'
                            : 'Gagal Cek Tagihan'}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/80 border border-slate-200 text-slate-600">
                      RC: {singleResult.rc || '-'} • SKU: {singleResult.skuUsed || '-'}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700">{singleResult.message}</p>

                  {singleResult.billStatus === 'unpaid' && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      <div className="p-2.5 bg-white rounded-xl border border-amber-100">
                        <span className="text-[10px] text-slate-400 font-bold uppercase block">Nama WP</span>
                        <span className="text-xs font-bold text-slate-900">{singleResult.taxpayerName || '-'}</span>
                      </div>
                      <div className="p-2.5 bg-white rounded-xl border border-amber-100">
                        <span className="text-[10px] text-slate-400 font-bold uppercase block">Tahun / Periode</span>
                        <span className="text-xs font-mono font-bold text-slate-900 tabular-nums">{singleResult.period || singleResult.year}</span>
                      </div>
                      <div className="p-2.5 bg-white rounded-xl border border-amber-100">
                        <span className="text-[10px] text-slate-400 font-bold uppercase block">Pokok Tagihan</span>
                        <span className="text-xs font-mono font-bold text-slate-900 tabular-nums">{formatRp(singleResult.billAmount)}</span>
                      </div>
                      <div className="p-2.5 bg-white rounded-xl border border-amber-100">
                        <span className="text-[10px] text-slate-400 font-bold uppercase block">Denda / Admin</span>
                        <span className="text-xs font-mono font-bold text-slate-900 tabular-nums">
                          {formatRp(singleResult.penalty)} / {formatRp(singleResult.adminFee)}
                        </span>
                      </div>
                    </div>
                  )}

                  {initialHouse && singleResult.billStatus !== 'error' && (
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-black/5">
                      {singleResult.billStatus === 'unpaid' ? (
                        <button
                          type="button"
                          disabled={isApplying}
                          onClick={() => handleApplySingle(false)}
                          className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          {isApplying ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                          Simpan Nominal & Status Belum Lunas ke {initialHouse.block}-{initialHouse.number}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isApplying}
                          onClick={() => handleApplySingle(true)}
                          className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          {isApplying ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                          Tandai Lunas di Data Unit {initialHouse.block}-{initialHouse.number}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {tab === 'batch' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200 text-xs text-sky-900 flex items-start gap-2.5">
                <Info size={16} className="text-sky-700 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Catatan Kebijakan PPOB:</strong> Aggregator seperti Digiflazz membatasi jumlah cek tagihan beruntun apabila tidak disertai transaksi pembayaran. Gunakan fitur cek massal hanya untuk verifikasi unit yang sudah memiliki NOP valid (maksimal jeda 0,75 detik per unit).
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={batchOnlyUnpaid}
                    onChange={e => setBatchOnlyUnpaid(e.target.checked)}
                    disabled={isBatchRunning}
                    className="rounded border-slate-300"
                  />
                  Hanya cek unit berstatus Belum Lunas ({batchTargets.length} unit ber-NOP)
                </label>

                <div className="flex items-center gap-2">
                  {isBatchRunning ? (
                    <button
                      type="button"
                      onClick={() => { abortBatchRef.current = true; }}
                      className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Square size={12} /> Hentikan ({batchProgress.done}/{batchProgress.total})
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStartBatch}
                      disabled={!ppobStatus?.configured || batchTargets.length === 0}
                      className="px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:bg-slate-300 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Play size={12} /> Mulai Cek {batchTargets.length} Unit
                    </button>
                  )}
                </div>
              </div>

              {batchResults.length > 0 && (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {batchResults.map((row, idx) => (
                    <div key={row.house.id} className="p-3 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 tabular-nums">{row.house.block}-{row.house.number}</span>
                          <span className="text-slate-600 font-semibold">{row.house.headOfFamily}</span>
                          <span className="font-mono text-[10px] text-slate-400">{row.house.pbbNop}</span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          {row.result.billStatus === 'unpaid'
                            ? `Belum Lunas • ${row.result.taxpayerName || '-'} • ${formatRp(row.result.billAmount)}`
                            : row.result.message}
                        </p>
                      </div>
                      {row.result.billStatus !== 'error' && (
                        <button
                          type="button"
                          disabled={row.applied}
                          onClick={() => handleApplyBatchRow(idx, row.result.billStatus === 'paid_or_unavailable')}
                          className={`px-3 py-1 rounded-xl text-[11px] font-bold cursor-pointer ${
                            row.applied
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : row.result.billStatus === 'unpaid'
                                ? 'bg-amber-100 hover:bg-amber-200 text-amber-900'
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                        >
                          {row.applied ? '✓ Diterapkan' : row.result.billStatus === 'unpaid' ? 'Update Nominal' : 'Tandai Lunas'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'sku' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-600">
                  Daftar produk PBB pascabayar langsung dari akun Digiflazz Anda (produk mengandung kata <strong>Palu</strong> ditaruh paling atas).
                </p>
                <button
                  type="button"
                  onClick={() => handleLoadSkus(true)}
                  disabled={skuLoading || !ppobStatus?.configured}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RefreshCw size={12} className={skuLoading ? 'animate-spin' : ''} /> Refresh Pricelist
                </button>
              </div>

              {skuError && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800">{skuError}</div>
              )}

              {skuItems.length > 0 ? (
                <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-72 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                      <tr>
                        <th className="py-2 px-3">Nama Produk</th>
                        <th className="py-2 px-3">Kode SKU</th>
                        <th className="py-2 px-3">Admin</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3 text-right">Pilih</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {skuItems.map(item => (
                        <tr key={item.skuCode} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-semibold text-slate-800">{item.productName}</td>
                          <td className="py-2 px-3 font-mono text-indigo-700 font-bold">{item.skuCode}</td>
                          <td className="py-2 px-3 font-mono tabular-nums">{formatRp(item.adminFee)}</td>
                          <td className="py-2 px-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              item.buyerActive && item.sellerActive
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}>
                              {item.buyerActive && item.sellerActive ? 'Aktif' : 'Gangguan/Off'}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSkuOverride(item.skuCode);
                                setTab('single');
                                toast.success(`SKU "${item.skuCode}" dipilih.`);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold text-[11px] cursor-pointer"
                            >
                              Pakai SKU
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : !skuLoading && ppobStatus?.configured ? (
                <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-2xl">
                  Klik Refresh Pricelist untuk melihat kode SKU PBB Kota Palu dari Digiflazz.
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
