import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  FileText,
  MessageCircle,
  RotateCcw,
  Send,
} from 'lucide-react';
import { toast } from 'sonner';
import { CashFlow, House, LetterRequest, Report } from '../../types';
import {
  buildFollowUpQueue,
  buildMonthlyWaSummary,
  FollowUpCategory,
} from '../../src/utils/followUpQueue';
import { RT_NAME } from '../../constants';

interface FollowUpAndSummaryPanelProps {
  houses: House[];
  cashFlow: CashFlow[];
  reports: Report[];
  letters?: LetterRequest[];
}

const REMINDED_STORAGE_KEY = 'rt02_wa_reminded_map_v1';

function getTodayStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function loadRemindedMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(REMINDED_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export const FollowUpAndSummaryPanel: React.FC<FollowUpAndSummaryPanelProps> = ({
  houses,
  cashFlow,
  reports,
  letters = [],
}) => {
  const [activeTab, setActiveTab] = useState<'queue' | 'summary'>('queue');
  const [category, setCategory] = useState<FollowUpCategory>('pbb_unpaid');
  const [hideRemindedToday, setHideRemindedToday] = useState(true);
  const [remindedMap, setRemindedMap] = useState<Record<string, string>>(loadRemindedMap);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [monthKey, setMonthKey] = useState(defaultMonth);
  const currentYear = String(now.getFullYear());
  const today = getTodayStamp();

  const fullQueue = useMemo(
    () => buildFollowUpQueue(houses, category, { year: currentYear, rtName: RT_NAME }),
    [houses, category, currentYear]
  );

  const visibleQueue = useMemo(() => {
    if (!hideRemindedToday) return fullQueue;
    return fullQueue.filter((item) => remindedMap[item.key] !== today);
  }, [fullQueue, hideRemindedToday, remindedMap, today]);

  const remindedCount = useMemo(
    () => fullQueue.filter((item) => remindedMap[item.key] === today).length,
    [fullQueue, remindedMap, today]
  );

  const summaryText = useMemo(
    () =>
      buildMonthlyWaSummary({
        houses,
        cashFlow,
        reports,
        letters,
        monthKey,
        rtName: RT_NAME,
        pbbYear: currentYear,
      }),
    [houses, cashFlow, reports, letters, monthKey, currentYear]
  );

  const markReminded = (key: string) => {
    setRemindedMap((prev) => {
      const next = { ...prev, [key]: today };
      try {
        localStorage.setItem(REMINDED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota / privacy mode errors.
      }
      return next;
    });
  };

  const resetTodayReminders = () => {
    setRemindedMap((prev) => {
      const next = { ...prev };
      fullQueue.forEach((item) => {
        if (next[item.key] === today) delete next[item.key];
      });
      try {
        localStorage.setItem(REMINDED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota / privacy mode errors.
      }
      return next;
    });
    toast.success('Tanda pengingat hari ini direset.');
  };

  const handleCopy = (text: string, key: string, successLabel: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopiedKey(key);
        toast.success(successLabel);
        window.setTimeout(() => setCopiedKey(null), 1500);
      })
      .catch(() => {
        toast.error('Gagal menyalin teks ke clipboard.');
      });
  };

  const categories: { id: FollowUpCategory; label: string }[] = [
    { id: 'pbb_unpaid', label: 'PBB Belum Lunas' },
    { id: 'pbb_pickup', label: 'Ambil SPPT' },
    { id: 'iuran_unpaid', label: 'Iuran Air/Sampah' },
  ];

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-5 border-b border-slate-100">
        <div>
          <h3 className="font-extrabold text-slate-900 tracking-tight text-sm md:text-base">
            Tindak Lanjut & Ringkasan Grup WA
          </h3>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Pengingat warga 1-klik dan rekap bulanan siap tempel tanpa biaya gateway tambahan.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200/70 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('queue')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'queue'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageCircle size={13} />
            Antrian WA
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('summary')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'summary'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText size={13} />
            Ringkasan WA
          </button>
        </div>
      </div>

      {activeTab === 'queue' ? (
        <div className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    category === cat.id
                      ? 'bg-amber-500 text-white border-amber-500 shadow-2xs'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono tabular-nums font-semibold text-slate-600">
                {visibleQueue.length} siap · {remindedCount} diingatkan hari ini
              </span>
              <button
                type="button"
                onClick={() => setHideRemindedToday((v) => !v)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 font-semibold hover:bg-slate-100 cursor-pointer"
              >
                {hideRemindedToday ? 'Tampilkan semua' : 'Sembunyikan yg sudah'}
              </button>
              {remindedCount > 0 && (
                <button
                  type="button"
                  onClick={resetTodayReminders}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw size={12} />
                  Reset hari ini
                </button>
              )}
            </div>
          </div>

          {visibleQueue.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
              <CheckCircle2 size={24} className="mx-auto text-emerald-600 mb-1.5" />
              <p className="text-xs font-bold text-slate-700">
                Tidak ada antrian tersisa untuk kategori ini.
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {remindedCount > 0
                  ? `${remindedCount} warga sudah ditandai diingatkan hari ini.`
                  : 'Semua data warga sudah beres.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 max-h-96 overflow-y-auto pr-1">
              {visibleQueue.slice(0, 30).map((item) => {
                const alreadySent = remindedMap[item.key] === today;
                return (
                  <div
                    key={item.key}
                    className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-3 ${
                      alreadySent
                        ? 'bg-emerald-50/40 border-emerald-200/70'
                        : 'bg-slate-50/60 border-slate-200/80'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono tabular-nums text-xs font-bold text-slate-900 bg-white px-2 py-0.5 rounded-lg border border-slate-200">
                          {item.unitLabel}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200/70">
                          {item.badge}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-800 truncate pt-0.5">
                        {item.headOfFamily}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500">
                        {item.phone ? `+${item.phone}` : 'Nomor WA belum diisi'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {item.waUrl ? (
                        <a
                          href={item.waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => markReminded(item.key)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                        >
                          <Send size={12} />
                          {alreadySent ? 'Kirim Lagi' : 'Kirim WA'}
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-200 text-slate-500 text-xs font-bold cursor-not-allowed"
                        >
                          No. WA Kosong
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(item.message, item.key, `Pesan ${item.unitLabel} disalin.`)
                        }
                        title="Salin teks pesan"
                        className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        {copiedKey === item.key ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {visibleQueue.length > 30 && (
            <p className="text-[11px] text-slate-500 font-medium">
              Menampilkan 30 antrian teratas dari {visibleQueue.length} warga. Tandai yang sudah dikirim agar antrian berikutnya muncul.
            </p>
          )}
        </div>
      ) : (
        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
              <span>Periode laporan:</span>
              <input
                type="month"
                value={monthKey}
                onChange={(e) => setMonthKey(e.target.value || defaultMonth)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono tabular-nums text-slate-900 outline-none focus:border-amber-500"
              />
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleCopy(summaryText, 'monthly-summary', 'Ringkasan bulanan siap ditempel ke grup WA!')
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                {copiedKey === 'monthly-summary' ? <Check size={13} /> : <Copy size={13} />}
                Salin Ringkasan
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(summaryText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
              >
                <Send size={13} />
                Bagikan ke WA
              </a>
            </div>
          </div>

          <pre className="w-full rounded-2xl bg-slate-900 text-slate-100 p-4 text-xs leading-relaxed font-mono whitespace-pre-wrap border border-slate-800 overflow-x-auto">
            {summaryText}
          </pre>
        </div>
      )}
    </div>
  );
};
