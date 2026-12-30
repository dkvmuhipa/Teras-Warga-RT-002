import React from 'react';
import { Modal } from '../../../ui/Modal';
import {
  User, Phone, DollarSign, Calendar, FileText, CheckCircle2, Droplets, Trash2,
  CreditCard, Receipt, ShieldCheck, Check, Info, AlertTriangle, Clock, Edit2
} from 'lucide-react';

interface EditPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingPayment: any;
  payType: 'Air' | 'Sampah' | 'Both';
  setPayType: (type: 'Air' | 'Sampah' | 'Both') => void;
  payAmount: string;
  setPayAmount: (amount: string) => void;
  payDate: string;
  setPayDate: (date: string) => void;
  payNotes: string;
  setPayNotes: (notes: string) => void;
  payerName: string;
  setPayerName: (name: string) => void;
  handleUpdatePayment: (e: React.FormEvent) => void;
}

export const EditPaymentModal: React.FC<EditPaymentModalProps> = ({
  isOpen,
  onClose,
  editingPayment,
  payType,
  setPayType,
  payAmount,
  setPayAmount,
  payDate,
  setPayDate,
  payNotes,
  setPayNotes,
  payerName,
  setPayerName,
  handleUpdatePayment
}) => {
  if (!editingPayment) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Koreksi & Edit Catatan Iuran" maxWidth="max-w-3xl">
      <div className="space-y-6 py-2 text-left">
        {/* Payment Headline - Modern & Clean */}
        <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-100 shadow-xs relative overflow-hidden">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 relative z-10">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-[#f0f2fe] text-indigo-700 border border-indigo-100/80 rounded-2xl flex flex-col items-center justify-center font-mono shadow-xs shrink-0">
                <span className="text-[9px] font-bold text-indigo-400 uppercase">Kavling</span>
                <span className="text-base font-semibold text-indigo-800 leading-none mt-0.5">{editingPayment.block}-{editingPayment.number}</span>
              </div>
              <div className="space-y-0.5">
                <p className="text-[9px] font-bold text-indigo-600 uppercase tracking-widest">Koreksi Transaksi Kas</p>
                <h3 className="text-base sm:text-lg font-semibold tracking-tight text-slate-800">{editingPayment.headOfFamily}</h3>
                <div className="flex items-center gap-2 mt-1">
                  <span className="px-2.5 py-0.5 bg-[#f0f2fe] text-indigo-700 rounded-xl text-[9px] font-semibold uppercase tracking-wider border border-indigo-100 shadow-2xs">
                    {editingPayment.month}
                  </span>
                  <span className="text-[9px] text-slate-400 font-mono">
                    ID: {editingPayment.id?.slice(-8).toUpperCase()}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-[#e8faf0]/70 px-4.5 py-3 rounded-2xl border border-emerald-100 self-stretch sm:self-auto text-left sm:text-right shadow-2xs">
              <p className="text-[9px] font-bold text-slate-500 uppercase tracking-wider">Nominal Awal Tercatat</p>
              <div className="text-lg sm:text-xl font-semibold tracking-tight text-[#059669] font-mono">
                Rp {parseInt(editingPayment.amount || 0).toLocaleString('id-ID')}
              </div>
            </div>
          </div>
        </div>

        {/* Edit Form */}
        <form onSubmit={handleUpdatePayment} className="space-y-5">
          <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Edit2 size={16} className="text-indigo-600" />
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                Parameter Revisi Pembayaran
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Jenis Iuran */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 block">
                  Komponen Iuran <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={payType ?? 'Both'}
                  onChange={(e) => setPayType(e.target.value as any)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="Sampah">Retribusi Sampah (TPS3R Mandiri Huntap 2)</option>
                  <option value="Air">Air Bersih (PDAM Kota Palu)</option>
                  <option value="Both">Paket Terpadu (Sampah TPS3R &amp; PDAM)</option>
                </select>
              </div>

              {/* Nominal Revisi */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 block">
                  Nominal Revisi (Rp) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                />
              </div>

              {/* Tanggal Pembayaran */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-700">
                    Tanggal Transaksi <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setPayDate(new Date().toISOString().split('T')[0])}
                    className="text-[9px] font-bold text-indigo-600 hover:text-indigo-800 underline cursor-pointer"
                  >
                    Hari Ini
                  </button>
                </div>
                <input
                  type="date"
                  required
                  value={payDate ?? ''}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                />
              </div>

              {/* Penyetor */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 block">
                  Nama Penyetor
                </label>
                <input
                  type="text"
                  placeholder={`Default: ${editingPayment.headOfFamily}`}
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* Catatan / Alasan Koreksi */}
              <div className="sm:col-span-2 space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-700">
                    Alasan Perubahan / Catatan Audit
                  </label>
                  <div className="flex gap-1">
                    {['Koreksi Nominal', 'Koreksi Tanggal', 'Penyesuaian Komponen'].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setPayNotes(payNotes ? `${payNotes}, ${tag}` : tag)}
                        className="text-[9px] font-bold text-slate-500 hover:text-indigo-600 bg-slate-100 px-1.5 py-0.5 rounded cursor-pointer"
                      >
                        +{tag}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={2}
                  placeholder="Jelaskan alasan perubahan catatan pembayaran..."
                  value={payNotes ?? ''}
                  onChange={(e) => setPayNotes(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none focus:ring-1 focus:ring-indigo-500 resize-none"
                />
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer active:scale-95"
            >
              Batal
            </button>
            <button
              type="submit"
              className="flex-[2] py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors shadow-md active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 size={16} />
              <span>Simpan Perubahan Transaksi</span>
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
};


