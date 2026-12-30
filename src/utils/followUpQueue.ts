import { CashFlow, House, LetterRequest, PaymentStatus, Report } from '../../types';
import { naturalSortBlockAndNumber } from './driveAndSortUtils';

export type FollowUpCategory = 'pbb_unpaid' | 'pbb_pickup' | 'iuran_unpaid';

export interface FollowUpItem {
  id: string;
  key: string;
  unitLabel: string;
  headOfFamily: string;
  phone: string | null;
  category: FollowUpCategory;
  badge: string;
  message: string;
  waUrl: string | null;
}

export interface MonthlySummaryInput {
  houses: House[];
  cashFlow: CashFlow[];
  reports: Report[];
  letters?: LetterRequest[];
  monthKey?: string; // YYYY-MM
  rtName?: string;
  pbbYear?: string;
}

export function normalizeWhatsappNumber(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = String(raw).replace(/\D/g, '');
  if (!digits) return null;

  let normalized = digits;
  if (digits.startsWith('0')) {
    normalized = `62${digits.slice(1)}`;
  } else if (digits.startsWith('8')) {
    normalized = `62${digits}`;
  }

  if (normalized.length < 10 || normalized.length > 15) return null;
  return normalized;
}

export function buildWhatsappUrl(phone: string | null, message: string): string | null {
  if (!phone) return null;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

function getUnitLabel(house: House): string {
  const block = (house.block || '').trim();
  const number = (house.number || '').trim();
  return [block, number].filter(Boolean).join('-') || house.id;
}

export function buildFollowUpQueue(
  houses: House[],
  category: FollowUpCategory,
  options?: { year?: string; rtName?: string }
): FollowUpItem[] {
  const year = options?.year || new Date().getFullYear().toString();
  const rtName = options?.rtName || 'RT 002';

  const filtered = houses.filter((h) => {
    if (category === 'pbb_unpaid') {
      return h.pbbPaymentStatus !== 'Lunas';
    }
    if (category === 'pbb_pickup') {
      return h.pbbSpptAtRt === 'Ada di RT' && h.pbbStatus !== 'Sudah Diambil';
    }
    // iuran_unpaid
    return (
      h.status === 'Occupied' &&
      (h.paymentStatusAir === PaymentStatus.UNPAID ||
        h.paymentStatusSampah === PaymentStatus.UNPAID)
    );
  });

  filtered.sort((a, b) => naturalSortBlockAndNumber(a.block, a.number, b.block, b.number));

  return filtered.map((house) => {
    const unitLabel = getUnitLabel(house);
    const name = house.headOfFamily?.trim() || 'Bapak/Ibu';
    const phone = normalizeWhatsappNumber(house.phone || house.ownerPhone);
    let badge = '';
    let message = '';

    if (category === 'pbb_unpaid') {
      const nopLine = house.pbbNop ? `\nNOP: ${house.pbbNop}` : '';
      const amountLine =
        house.pbbAmount && house.pbbAmount > 0
          ? `\nNominal SPPT: Rp ${house.pbbAmount.toLocaleString('id-ID')}`
          : '';
      badge = house.pbbNop ? 'Belum Lunas' : 'Belum Ada NOP';
      message =
        `Assalamualaikum / Selamat pagi Bpk/Ibu ${name} (Unit ${unitLabel}),\n\n` +
        `Mengingatkan pembayaran PBB Tahun ${year} untuk wilayah ${rtName}.${nopLine}${amountLine}\n\n` +
        `Jika sudah melunasi, mohon konfirmasi atau kirim bukti bayar ke pengurus agar data kami perbarui. Terima kasih 🙏`;
    } else if (category === 'pbb_pickup') {
      const nopLine = house.pbbNop ? `\nNOP: ${house.pbbNop}` : '';
      badge = 'SPPT di RT';
      message =
        `Assalamualaikum / Selamat pagi Bpk/Ibu ${name} (Unit ${unitLabel}),\n\n` +
        `Lembar fisik SPPT PBB Tahun ${year} sudah tersedia di pengurus ${rtName}.${nopLine}\n\n` +
        `Silakan diambil pada jam pelayanan pengurus. Terima kasih 🙏`;
    } else {
      const items: string[] = [];
      if (house.paymentStatusAir === PaymentStatus.UNPAID) items.push('Air');
      if (house.paymentStatusSampah === PaymentStatus.UNPAID) items.push('Sampah');
      const itemText = items.join(' & ');
      badge = `Belum: ${itemText}`;
      message =
        `Assalamualaikum / Selamat pagi Bpk/Ibu ${name} (Unit ${unitLabel}),\n\n` +
        `Pengingat ramah untuk iuran bulanan (${itemText}) di ${rtName}.\n\n` +
        `Apabila sudah dibayarkan, mohon kirimkan bukti pembayaran agar kami tandai lunas. Terima kasih atas kerja samanya 🙏`;
    }

    return {
      id: house.id,
      key: `${category}:${house.id}`,
      unitLabel,
      headOfFamily: name,
      phone,
      category,
      badge,
      message,
      waUrl: buildWhatsappUrl(phone, message),
    };
  });
}

const formatRupiah = (amount: number): string =>
  `Rp ${Math.round(amount).toLocaleString('id-ID')}`;

export function buildMonthlyWaSummary(input: MonthlySummaryInput): string {
  const { houses, cashFlow, reports, letters = [] } = input;
  const rtName = input.rtName || 'RT 002';
  const now = new Date();
  const monthKey =
    input.monthKey ||
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const pbbYear = input.pbbYear || monthKey.slice(0, 4);

  const monthCash = cashFlow.filter((c) => (c.date || '').startsWith(monthKey));
  const incomeMonth = monthCash
    .filter((c) => c.type === 'Income')
    .reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  const expenseMonth = monthCash
    .filter((c) => c.type === 'Expense')
    .reduce((sum, c) => sum + (Number(c.amount) || 0), 0);

  const totalIncome = cashFlow
    .filter((c) => c.type === 'Income')
    .reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  const totalExpense = cashFlow
    .filter((c) => c.type === 'Expense')
    .reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  const currentBalance = totalIncome - totalExpense;

  const totalHouses = houses.length;
  const occupiedHouses = houses.filter((h) => h.status === 'Occupied').length;
  const pbbPaid = houses.filter((h) => h.pbbPaymentStatus === 'Lunas').length;
  const pbbTaken = houses.filter((h) => h.pbbStatus === 'Sudah Diambil').length;
  const pbbAtRt = houses.filter((h) => h.pbbSpptAtRt === 'Ada di RT').length;
  const unpaidIuran = houses.filter(
    (h) =>
      h.status === 'Occupied' &&
      (h.paymentStatusAir === PaymentStatus.UNPAID ||
        h.paymentStatusSampah === PaymentStatus.UNPAID)
  ).length;

  const monthReports = reports.filter((r) => (r.date || '').startsWith(monthKey));
  const openReports = reports.filter((r) => r.status !== 'Selesai').length;
  const pendingLetters = letters.filter(
    (l) => l.status === 'Pending' || l.status === 'Menunggu'
  ).length;

  const [yearStr, monStr] = monthKey.split('-');
  const monthLabel = new Date(Number(yearStr), Number(monStr) - 1, 1).toLocaleDateString(
    'id-ID',
    { month: 'long', year: 'numeric' }
  );

  const pctPbbPaid = totalHouses > 0 ? Math.round((pbbPaid / totalHouses) * 100) : 0;

  return [
    `*RINGKASAN BULANAN ${rtName.toUpperCase()}*`,
    `Periode: ${monthLabel}`,
    ``,
    `*1. Keuangan & Kas*`,
    `• Pemasukan bulan ini: ${formatRupiah(incomeMonth)}`,
    `• Pengeluaran bulan ini: ${formatRupiah(expenseMonth)}`,
    `• Saldo kas saat ini: ${formatRupiah(currentBalance)}`,
    `• Unit belum lunas air/sampah: ${unpaidIuran} dari ${occupiedHouses} rumah terhuni`,
    ``,
    `*2. Pendataan PBB ${pbbYear}*`,
    `• Terdata lunas: ${pbbPaid}/${totalHouses} unit (${pctPbbPaid}%)`,
    `• SPPT sudah diambil warga: ${pbbTaken} unit`,
    `• Lembar SPPT masih di RT: ${pbbAtRt} unit`,
    ``,
    `*3. Laporan & Layanan Warga*`,
    `• Aduan masuk bulan ini: ${monthReports.length} laporan`,
    `• Aduan masih diproses: ${openReports} laporan`,
    `• Surat dalam antrean: ${pendingLetters} pengajuan`,
    ``,
    `Terima kasih atas partisipasi dan kebersamaan seluruh warga ${rtName}.`,
  ].join('\n');
}
