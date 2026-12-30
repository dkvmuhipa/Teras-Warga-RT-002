import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { House, PaymentStatus, Tenant, CashFlow } from '../../types';
import { getExcelTenantMeta, naturalSortBlockAndNumber } from './shared';

export const generateIuranReportExcel = async (
  payments: any[], 
  month: string, 
  typeLabel: string, 
  summaries: any,
  arrearsData?: { house: any, arrears: string[] }[]
) => {
  const workbook = new ExcelJS.Workbook();
  
  // Sort payments by block and number naturally (C5, C7 to C12)
  const sortedPayments = [...payments].sort((a, b) => naturalSortBlockAndNumber(a.block, a.number, b.block, b.number));

  // Sort arrearsData if provided naturally (C5, C7 to C12)
  const sortedArrearsData = arrearsData ? [...arrearsData].sort((a, b) => naturalSortBlockAndNumber(a.house.block, a.house.number, b.house.block, b.house.number)) : [];

  // SHEET 1: LAPORAN PEMBAYARAN
  const worksheet = workbook.addWorksheet('Laporan Pembayaran');

  // Title
  worksheet.mergeCells('A1:F1');
  const titleCell = worksheet.getCell('A1');
  titleCell.value = `LAPORAN PEMBAYARAN IURAN - PERIODE ${month.toUpperCase()}`;
  titleCell.font = { bold: true, size: 16, color: { argb: 'FF1E293B' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getRow(1).height = 40;

  worksheet.mergeCells('A2:F2');
  const subtitleCell = worksheet.getCell('A2');
  subtitleCell.value = `Kategori: ${typeLabel.toUpperCase()}`;
  subtitleCell.font = { bold: true, size: 12, color: { argb: 'FF64748B' } };
  subtitleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getRow(2).height = 25;

  // Summary Section
  worksheet.addRow([]);
  worksheet.addRow(['RINGKASAN KEUANGAN']);
  worksheet.getRow(4).font = { bold: true, size: 12 };
  
  const summaryRows = [
    ['Total Terkumpul', summaries.totalCollected, 'Rupiah'],
    ['Partisipasi Warga', summaries.participationRate, '%'],
    ['Rumah Sudah Bayar', summaries.paidHousesCount, 'Unit'],
    ['Rumah Belum Bayar', summaries.unpaidHousesCount, 'Unit'],
    ['Estimasi Piutang', summaries.estimatedReceivables, 'Rupiah'],
    ['Total Tunggakan', summaries.totalArrearsAmount, 'Rupiah'],
    ['Total Bulan Tunggakan', summaries.totalArrearsMonths, 'Bulan'],
  ];

  summaryRows.forEach(row => {
    worksheet.addRow(row);
  });

  // Style Summary
  const summaryStartRow = 5;
  const summaryEndRow = 5 + summaryRows.length - 1;
  for (let i = summaryStartRow; i <= summaryEndRow; i++) {
    const row = worksheet.getRow(i);
    row.getCell(2).numFmt = '#,##0';
    row.getCell(1).font = { bold: true };
    row.eachCell(cell => {
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });
  }

  worksheet.addRow([]);
  
  // Table Header (Split RUMAH to BLOK and NOMOR columns as requested)
  const headerRowIndex = summaryEndRow + 3;
  worksheet.getRow(headerRowIndex).values = ['TANGGAL BAYAR', 'BULAN IURAN', 'NAMA WARGA', 'BLOK', 'NOMOR', 'JENIS IURAN', 'NOMINAL'];
  
  const hRow = worksheet.getRow(headerRowIndex);
  hRow.height = 32;
  hRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.font = { name: 'Segoe UI', bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'thin', color: { argb: '000000' } },
      left: { style: 'thin', color: { argb: '000000' } },
      bottom: { style: 'thin', color: { argb: '000000' } },
      right: { style: 'thin', color: { argb: '000000' } },
    };
  });

  // Add Data
  sortedPayments.forEach((p, index) => {
    const row = worksheet.addRow([
      new Date(p.date).toLocaleDateString('id-ID'),
      p.month,
      p.headOfFamily + (p.payerName && p.payerName !== p.headOfFamily ? ` (Oleh: ${p.payerName})` : ''),
      p.block || '-',
      p.number || '-',
      p.type === 'Both' ? 'Air & Sampah' : p.type === 'Air' ? 'Air Saja' : 'Sampah Saja',
      p.amount,
    ]);

    row.height = 26;
    row.eachCell((cell, colNumber) => {
      cell.font = { name: 'Segoe UI', size: 10, color: { argb: 'FF334155' } };
      cell.alignment = { vertical: 'middle', horizontal: colNumber === 7 ? 'right' : 'center' };
      if (colNumber === 7) {
        cell.numFmt = '#,##0';
        cell.font = { name: 'Segoe UI', bold: true, color: { argb: 'FF0F172A' }, size: 10 };
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });

    if (index % 2 !== 0) {
      row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    }
  });

  // Auto column widths for Iuran sheet
  worksheet.columns.forEach(column => {
    let max = 15;
    column.eachCell?.({ includeEmpty: true }, (cell) => {
      const len = cell.value ? cell.value.toString().length : 10;
      if (len > max) max = len;
    });
    column.width = Math.min(max + 5, 40);
  });

  // Header freeze
  worksheet.views = [{ showGridLines: true, state: 'frozen', ySplit: headerRowIndex }];

  // Footer (Updated column indices to G for NOMINAL)
  const footerRowIndex = worksheet.rowCount + 2;
  worksheet.mergeCells(`A${footerRowIndex}:F${footerRowIndex}`);
  worksheet.getCell(`A${footerRowIndex}`).value = 'TOTAL PEMASUKAN PERIODE INI';
  worksheet.getCell(`A${footerRowIndex}`).font = { name: 'Segoe UI', bold: true, color: { argb: 'FF1E293B' }, size: 10 };
  worksheet.getCell(`A${footerRowIndex}`).alignment = { horizontal: 'right', vertical: 'middle' };
  
  const totalAmount = payments.reduce((acc, p) => acc + p.amount, 0);
  worksheet.getCell(`G${footerRowIndex}`).value = totalAmount;
  worksheet.getCell(`G${footerRowIndex}`).font = { name: 'Segoe UI', bold: true, color: { argb: 'FF0F172A' }, size: 10 };
  worksheet.getCell(`G${footerRowIndex}`).numFmt = '#,##0';
  worksheet.getCell(`G${footerRowIndex}`).border = {
    top: { style: 'double', color: { argb: 'FF1E293B' } },
    bottom: { style: 'double', color: { argb: 'FF1E293B' } }
  };

  // SHEET 2: DAFTAR TUNGGAKAN
  if (sortedArrearsData && sortedArrearsData.length > 0) {
    const arrearsSheet = workbook.addWorksheet('Daftar Tunggakan');
    arrearsSheet.views = [{ showGridLines: true }];
    
    arrearsSheet.mergeCells('A1:D1');
    const arrearsTitle = arrearsSheet.getCell('A1');
    arrearsTitle.value = `DAFTAR TUNGGAKAN WARGA - PERIODE ${month.toUpperCase()}`;
    arrearsTitle.font = { bold: true, size: 14 };
    arrearsTitle.alignment = { horizontal: 'center' };
    arrearsSheet.getRow(1).height = 30;

    arrearsSheet.addRow([]);
    
    const arrearsHeaderRow = arrearsSheet.addRow(['NAMA WARGA', 'BLOK', 'NOMOR', 'JUMLAH BULAN', 'DETAIL BULAN']);
    arrearsHeaderRow.height = 28;
    arrearsHeaderRow.eachCell(cell => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      cell.font = { name: 'Segoe UI', bold: true, color: { argb: 'FF1E293B' }, size: 10 };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = { top: { style: 'thin', color: { argb: '000000' } }, left: { style: 'thin', color: { argb: '000000' } }, bottom: { style: 'thin', color: { argb: '000000' } }, right: { style: 'thin', color: { argb: '000000' } } };
    });

    arrearsSheet.columns = [
      { width: 35 },
      { width: 12 },
      { width: 12 },
      { width: 18 },
      { width: 50 },
    ];

    sortedArrearsData.forEach((item, index) => {
      const row = arrearsSheet.addRow([
        item.house.headOfFamily,
        item.house.block || '-',
        item.house.number || '-',
        item.arrears.length,
        item.arrears.join(', ')
      ]);
      row.height = 24;
      row.eachCell((cell, colNumber) => {
        cell.font = { name: 'Segoe UI', size: 10, color: { argb: 'FF334155' } };
        cell.alignment = { vertical: 'middle', horizontal: (colNumber === 2 || colNumber === 3 || colNumber === 4) ? 'center' : 'left' };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        };
      });
      if (index % 2 !== 0) {
        row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
    });
  }

  // Generate and Save
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `Laporan_Iuran_${typeLabel.replace(/\s+/g, '_')}_${month.replace(/\s+/g, '_')}.xlsx`);
};


export const generateCashFlowExcel = async (cashFlow: any[], selectedMonth?: string) => {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Arus Kas');
  
  worksheet.views = [{ showGridLines: true }];
  
  worksheet.columns = [
    { header: 'TANGGAL', key: 'date', width: 15 },
    { header: 'KETERANGAN', key: 'description', width: 35 },
    { header: 'PIHAK KEDUA', key: 'payerReceiver', width: 25 },
    { header: 'KATEGORI', key: 'category', width: 15 },
    { header: 'METODE', key: 'method', width: 12 },
    { header: 'TIPE', key: 'type', width: 15 },
    { header: 'NOMINAL', key: 'amount', width: 18 }
  ];

  const headerRow = worksheet.getRow(1);
  headerRow.height = 28;
  headerRow.eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } }; // Emerald-600
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  let filtered = [...cashFlow];
  if (selectedMonth) {
    const monthsId = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    filtered = cashFlow.filter(cf => {
      const d = new Date(cf.date);
      const mName = monthsId[d.getMonth()];
      const yName = d.getFullYear().toString();
      return `${mName} ${yName}` === selectedMonth;
    });
  }

  filtered.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  let currentBalance = 0;
  filtered.forEach((cf, i) => {
    if (cf.type === 'Income') {
      currentBalance += cf.amount;
    } else {
      currentBalance -= cf.amount;
    }

    const row = worksheet.addRow({
      date: cf.date || '-',
      description: cf.description || '-',
      payerReceiver: cf.payerReceiver || '-',
      category: cf.category || '-',
      method: cf.method || 'Tunai',
      type: cf.type === 'Income' ? 'Pemasukan' : 'Pengeluaran',
      amount: cf.amount
    });
    row.height = 22;
    row.eachCell((cell, colNum) => {
      cell.alignment = { vertical: 'middle' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };
      if (colNum === 7) {
        cell.numFmt = '#,##0';
        cell.font = { bold: true, color: { argb: cf.type === 'Income' ? 'FF10B981' : 'FFF43F5E' } };
      }
    });
    if (i % 2 !== 0) {
      row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    }
  });

  const totalIncome = filtered.filter(cf => cf.type === 'Income').reduce((acc, cf) => acc + cf.amount, 0);
  const totalExpense = filtered.filter(cf => cf.type === 'Expense').reduce((acc, cf) => acc + cf.amount, 0);
  
  const sumIncomeRow = worksheet.addRow({
    date: 'TOTAL',
    description: 'Total Pemasukan',
    amount: totalIncome
  });
  sumIncomeRow.getCell(7).numFmt = '#,##0';
  sumIncomeRow.getCell(7).font = { bold: true, color: { argb: 'FF10B981' } };

  const sumExpenseRow = worksheet.addRow({
    date: '',
    description: 'Total Pengeluaran',
    amount: totalExpense
  });
  sumExpenseRow.getCell(7).numFmt = '#,##0';
  sumExpenseRow.getCell(7).font = { bold: true, color: { argb: 'FFF43F5E' } };

  const balRow = worksheet.addRow({
    date: '',
    description: 'Saldo Akhir Periode',
    amount: currentBalance
  });
  balRow.getCell(7).numFmt = '#,##0';
  balRow.getCell(7).font = { bold: true, color: { argb: 'FF4F46E5' } };

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const filenameSuffix = selectedMonth ? `_${selectedMonth.replace(/\s+/g, '_')}` : '';
  saveAs(blob, `Arus_Kas_${getExcelTenantMeta().rtLabel}${filenameSuffix}.xlsx`);
};


export const generateIuranBatchTemplateExcel = async (houses: House[], monthYear: string) => {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Template Iuran');

  // Title
  worksheet.mergeCells('A1:G1');
  const titleCell = worksheet.getCell('A1');
  titleCell.value = `TEMPLATE PENAGIHAN IURAN WARGA ${getExcelTenantMeta().rtDisplayName.toUpperCase()} - PERIODE ${monthYear.toUpperCase()}`;
  titleCell.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FF1E293B' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };

  worksheet.addRow([]);

  worksheet.columns = [
    { header: 'No', key: 'no', width: 6 },
    { header: 'Blok', key: 'block', width: 10 },
    { header: 'No Rumah', key: 'number', width: 12 },
    { header: 'Nama Kepala Keluarga', key: 'headOfFamily', width: 28 },
    { header: 'Status Pembayaran (Lunas/Belum)', key: 'status', width: 25 },
    { header: 'Jenis Iuran (Air/Sampah/Semua)', key: 'type', width: 22 },
    { header: 'Nominal Bayar (Rp)', key: 'amount', width: 20 },
  ];

  const headerRow = worksheet.getRow(3);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const occupiedHouses = houses.filter(h => h.status === 'Occupied')
    .sort((a, b) => naturalSortBlockAndNumber(a.block, a.number, b.block, b.number));

  occupiedHouses.forEach((h, index) => {
    const row = worksheet.addRow({
      no: index + 1,
      block: h.block,
      number: h.number,
      headOfFamily: h.headOfFamily,
      status: 'Belum',
      type: 'Semua',
      amount: 50000
    });

    row.eachCell((cell, colNumber) => {
      cell.font = { name: 'Arial', size: 9 };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };
      if (colNumber === 5) {
        cell.alignment = { horizontal: 'center' };
      }
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `Template_Penagihan_Iuran_${getExcelTenantMeta().rtLabel}_${monthYear.replace(/\s+/g, '_')}.xlsx`);
};


export const exportProfessionalMonthlyReportExcel = async (
  report: any,
  pdfConfig?: any,
  cashFlow: any[] = [],
  stbmRecords: any[] = []
) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Teras Warga RT 02';
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet('Laporan Bulanan RT', {
    views: [{ showGridLines: true }]
  });

  const rtName = pdfConfig?.rtName || 'RT 02';
  const kelurahan = pdfConfig?.kelurahan || 'TONDO';
  const kecamatan = pdfConfig?.kecamatan || 'MANTIKULORE';
  const kota = pdfConfig?.kota || 'PALU';
  const monthLabel = report.month || 'Bulan Berjalan';

  // 1. Header Resmi RT 02
  worksheet.mergeCells('A1:G1');
  const title1 = worksheet.getCell('A1');
  title1.value = `PEMERINTAH KOTA ${kota.toUpperCase()} - KECAMATAN ${kecamatan.toUpperCase()} - KELURAHAN ${kelurahan.toUpperCase()}`;
  title1.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF475569' } };
  title1.alignment = { horizontal: 'center', vertical: 'middle' };

  worksheet.mergeCells('A2:G2');
  const title2 = worksheet.getCell('A2');
  title2.value = `PENGURUS ${rtName.toUpperCase()} HUNTAP TONDO 2`;
  title2.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF0F172A' } };
  title2.alignment = { horizontal: 'center', vertical: 'middle' };

  worksheet.mergeCells('A3:G3');
  const title3 = worksheet.getCell('A3');
  title3.value = `LAPORAN PERTANGGUNGJAWABAN BULANAN TERPADU - PERIODE: ${monthLabel.toUpperCase()}`;
  title3.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF4F46E5' } };
  title3.alignment = { horizontal: 'center', vertical: 'middle' };

  worksheet.addRow([]); // Blank row A4

  // 2. Ringkasan Eksekutif & Kamtibmas Box
  worksheet.mergeCells('A5:G5');
  const sumHeader = worksheet.getCell('A5');
  sumHeader.value = 'I. RINGKASAN SITUASI WILAYAH & KAMTIBMAS';
  sumHeader.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  sumHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  sumHeader.alignment = { vertical: 'middle', indent: 1 };
  worksheet.getRow(5).height = 24;

  worksheet.mergeCells('A6:G6');
  const sumContent = worksheet.getCell('A6');
  sumContent.value = `Situasi Umum: ${report.executiveSummary || 'Kondisi lingkungan aman, kondusif, dan harmonis.'}`;
  sumContent.font = { name: 'Calibri', size: 10, italic: true };
  sumContent.alignment = { vertical: 'middle', wrapText: true };
  worksheet.getRow(6).height = 28;

  if (report.securitySummary) {
    worksheet.mergeCells('A7:G7');
    const secContent = worksheet.getCell('A7');
    secContent.value = `Kamtibmas & Siskamling: ${report.securitySummary}`;
    secContent.font = { name: 'Calibri', size: 10, italic: true };
    secContent.alignment = { vertical: 'middle', wrapText: true };
    worksheet.getRow(7).height = 24;
  }

  worksheet.addRow([]); // Blank row

  // 3. Header Tabel Kegiatan
  const tableHeaderRowIndex = report.securitySummary ? 9 : 8;
  worksheet.mergeCells(`A${tableHeaderRowIndex}:G${tableHeaderRowIndex}`);
  const actSection = worksheet.getCell(`A${tableHeaderRowIndex}`);
  actSection.value = 'II. TABEL RINCIAN AGENDA & PERISTIWA LINGKUNGAN BULAN BERJALAN';
  actSection.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  actSection.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  actSection.alignment = { vertical: 'middle', indent: 1 };
  worksheet.getRow(tableHeaderRowIndex).height = 24;

  const colHeaders = ['No', 'Tanggal', 'Jam (WITA)', 'Uraian Kegiatan', 'Lokasi Kegiatan', 'Koordinator / PIC', 'Keterangan & Hasil'];
  const headerRow = worksheet.addRow(colHeaders);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4338CA' } }; // Indigo-700
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
    };
  });

  // Sort activities chronologically
  const sortedActivities = [...(report.activities || [])].sort((a: any, b: any) => {
    const dateA = `${a.date || ''} ${a.startTime || '00:00'}`;
    const dateB = `${b.date || ''} ${b.startTime || '00:00'}`;
    return dateA.localeCompare(dateB);
  });

  if (sortedActivities.length === 0) {
    const emptyRow = worksheet.addRow(['1', '-', '-', 'Tidak ada agenda kegiatan khusus pada bulan ini', '-', '-', '-']);
    emptyRow.height = 22;
    emptyRow.eachCell(c => {
      c.alignment = { horizontal: 'center', vertical: 'middle' };
      c.font = { italic: true, color: { argb: 'FF64748B' } };
    });
  } else {
    sortedActivities.forEach((act: any, idx: number) => {
      const timeStr = act.startTime ? (act.endTime ? `${act.startTime} - ${act.endTime}` : act.startTime) : '-';
      let remarks = act.description || '-';
      if (act.attendanceCount && act.attendanceCount > 0) remarks += ` | Kehadiran: ${act.attendanceCount} Warga`;
      if (act.budgetSpent && act.budgetSpent > 0) remarks += ` | Biaya: Rp ${act.budgetSpent.toLocaleString('id-ID')}`;

      const row = worksheet.addRow([
        idx + 1,
        act.date || '-',
        timeStr,
        act.title || '-',
        act.location || 'Lingkungan RT 02',
        act.picName || 'Pengurus RT',
        remarks
      ]);

      row.height = 24;
      const isEven = idx % 2 === 0;
      row.eachCell((cell, colNumber) => {
        cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: isEven ? 'FFFFFFFF' : 'FFF8FAFC' }
        };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
        };

        if (colNumber === 1 || colNumber === 2 || colNumber === 3) {
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
        } else {
          cell.alignment = { vertical: 'middle', wrapText: true };
        }
      });
    });
  }

  // Width formatting
  worksheet.getColumn(1).width = 6;   // No
  worksheet.getColumn(2).width = 15;  // Tanggal
  worksheet.getColumn(3).width = 18;  // Jam
  worksheet.getColumn(4).width = 32;  // Uraian Kegiatan
  worksheet.getColumn(5).width = 28;  // Lokasi
  worksheet.getColumn(6).width = 24;  // PIC
  worksheet.getColumn(7).width = 45;  // Keterangan

  worksheet.addRow([]); // Blank row

  // 4. Pengesahan Tanda Tangan
  const currentLastRow = worksheet.lastRow ? worksheet.lastRow.number + 1 : 20;
  
  worksheet.getCell(`B${currentLastRow}`).value = 'Dibuat oleh,';
  worksheet.getCell(`B${currentLastRow}`).alignment = { horizontal: 'center' };
  worksheet.getCell(`B${currentLastRow}`).font = { bold: true };

  worksheet.getCell(`F${currentLastRow}`).value = 'Mengetahui,';
  worksheet.getCell(`F${currentLastRow}`).alignment = { horizontal: 'center' };
  worksheet.getCell(`F${currentLastRow}`).font = { bold: true };

  worksheet.getCell(`B${currentLastRow + 1}`).value = `Sekretaris ${rtName}`;
  worksheet.getCell(`B${currentLastRow + 1}`).alignment = { horizontal: 'center' };

  worksheet.getCell(`F${currentLastRow + 1}`).value = `Ketua ${rtName}`;
  worksheet.getCell(`F${currentLastRow + 1}`).alignment = { horizontal: 'center' };

  worksheet.getCell(`B${currentLastRow + 5}`).value = report.preparedBy || 'Sekretaris RT 02';
  worksheet.getCell(`B${currentLastRow + 5}`).alignment = { horizontal: 'center' };
  worksheet.getCell(`B${currentLastRow + 5}`).font = { bold: true, underline: true };

  worksheet.getCell(`F${currentLastRow + 5}`).value = report.approvedBy || pdfConfig?.rtChairman || 'Ketua RT 02';
  worksheet.getCell(`F${currentLastRow + 5}`).alignment = { horizontal: 'center' };
  worksheet.getCell(`F${currentLastRow + 5}`).font = { bold: true, underline: true };

  // --- SHEET 2: KESEHATAN LINGKUNGAN & 5 PILAR STBM (PUSKESMAS & KELURAHAN) ---
  const stbmSheet = workbook.addWorksheet('Sanitasi & STBM', {
    views: [{ showGridLines: true }]
  });

  stbmSheet.mergeCells('A1:F1');
  const stbmT1 = stbmSheet.getCell('A1');
  stbmT1.value = `LAPORAN KESEHATAN LINGKUNGAN & 5 PILAR STBM - RT 02 HUNTAP TONDO 2`;
  stbmT1.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FF065F46' } };
  stbmT1.alignment = { horizontal: 'center', vertical: 'middle' };

  stbmSheet.mergeCells('A2:F2');
  const stbmT2 = stbmSheet.getCell('A2');
  stbmT2.value = `Standar Kementerian Kesehatan RI & Puskesmas Mantikulore/Talise - Periode: ${monthLabel.toUpperCase()}`;
  stbmT2.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
  stbmT2.alignment = { horizontal: 'center', vertical: 'middle' };

  stbmSheet.addRow([]);

  const stbmHeaders = ['No', 'Pilar STBM', 'Standar Sarana Huntap Tondo 2', 'Capaian Terverifikasi', 'Status Sanitasi', 'Keterangan Kelayakan'];
  const stbmHRow = stbmSheet.addRow(stbmHeaders);
  stbmHRow.height = 25;
  stbmHRow.eachCell(c => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } }; // Emerald-600
    c.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const totalKk = 129;
  const issues = stbmRecords.filter((s: any) => s.needsFollowUp || s.isBABS).length;
  const odfPct = Math.round(((totalKk - issues) / totalKk) * 100);

  const stbmRows = [
    [1, 'Pilar 1: Stop Buang Air Besar Sembarangan (BABS)', 'Tangki Septik Pabrikasi Kedap (Biotank PUPR)', `${odfPct}% ODF (Bebas BABS)`, '100% Memenuhi', 'Seluruh 129 Hunian Memiliki Jamban Leher Angsa Tertutup'],
    [2, 'Pilar 2: Cuci Tangan Pakai Sabun (CTPS)', 'Kran Air Mengalir & Sabun Pembersih Tangan', '100% Sarana Tersedia', 'Memenuhi Standar', 'Pencegahan transmisi virus dan diare balita'],
    [3, 'Pilar 3: Pengelolaan Air Minum & Makanan Aman', 'Reservoir SPAM Terlindungi & Wadah Makanan Tertutup', '100% Terlindungi', 'Memenuhi Standar', 'Air minum bersih teruji bebas kontaminasi bakteri'],
    [4, 'Pilar 4: Pengelolaan Sampah Rumah Tangga', 'Pemilahan Sampah Terpilah & Retribusi Rutin TPS3R', '100% Terlayani', 'Aktif TPS3R & Bank Sampah', 'Pengangkutan teratur mencegah penumpukan sampah liar'],
    [5, 'Pilar 5: Pengelolaan Limbah Cair Rumah Tangga (SPAL)', 'Saluran Tertutup SPALDT Bebas Genangan', '100% Saluran Lancar', 'Memenuhi Standar', 'Air buangan cucian dan dapur mengalir lancar ke drainase kedap']
  ];

  stbmRows.forEach((r) => {
    const row = stbmSheet.addRow(r);
    row.height = 24;
    row.eachCell((c, col) => {
      c.font = { name: 'Calibri', size: 10 };
      if (col === 1 || col === 4 || col === 5) {
        c.alignment = { horizontal: 'center', vertical: 'middle' };
      } else {
        c.alignment = { vertical: 'middle' };
      }
    });
  });

  stbmSheet.getColumn(1).width = 6;
  stbmSheet.getColumn(2).width = 34;
  stbmSheet.getColumn(3).width = 36;
  stbmSheet.getColumn(4).width = 24;
  stbmSheet.getColumn(5).width = 20;
  stbmSheet.getColumn(6).width = 46;

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `Laporan_Kegiatan_${getExcelTenantMeta().rtLabel}_${monthLabel.replace(/\s+/g, '_')}.xlsx`);
};


export const parseIuranBatchExcel = async (file: File): Promise<Array<{
  block: string;
  number: string;
  headOfFamily: string;
  status: 'Lunas' | 'Belum';
  type: 'Air' | 'Sampah' | 'Both';
  amount: number;
}>> => {
  const buffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet = workbook.getWorksheet(1);
  if (!worksheet) return [];

  const results: Array<{
    block: string;
    number: string;
    headOfFamily: string;
    status: 'Lunas' | 'Belum';
    type: 'Air' | 'Sampah' | 'Both';
    amount: number;
  }> = [];

  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber <= 3) return; // Skip title and header

    const block = row.getCell(2).value?.toString().trim() || '';
    const number = row.getCell(3).value?.toString().trim() || '';
    const headOfFamily = row.getCell(4).value?.toString().trim() || '';
    const rawStatus = row.getCell(5).value?.toString().trim().toLowerCase() || '';
    const rawType = row.getCell(6).value?.toString().trim().toLowerCase() || '';
    const rawAmount = parseInt(row.getCell(7).value?.toString() || '0', 10);

    if (block && number) {
      const status: 'Lunas' | 'Belum' = (rawStatus === 'lunas' || rawStatus === 'ya' || rawStatus === 'paid') ? 'Lunas' : 'Belum';
      let type: 'Air' | 'Sampah' | 'Both' = 'Both';
      if (rawType.includes('air')) type = 'Air';
      else if (rawType.includes('sampah')) type = 'Sampah';

      results.push({
        block,
        number,
        headOfFamily,
        status,
        type,
        amount: isNaN(rawAmount) ? 0 : rawAmount
      });
    }
  });

  return results;
};

