import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { House, Tenant, PaymentStatus } from '../../types';
import { getExcelTenantMeta, naturalSortBlockAndNumber } from './shared';

/**
 * GENERATE FORMULIR VERIFIKASI PENGHUNIAN & FISIK HUNTAP (FORMAT RESMI BPBD KOTA PALU) EXCEL
 * Format dengan merge header 2 tingkat, border tegas, dan checklist otomatis.
 */
export const generateBPBDVerificationExcel = async (houses: House[], tenant?: Tenant) => {
  const { rtLabel, fullTitle } = getExcelTenantMeta(tenant);
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Verifikasi BPBD Huntap');

  // Title rows
  worksheet.mergeCells('A1:S1');
  const title1 = worksheet.getCell('A1');
  title1.value = 'PEMERINTAH KOTA PALU - BADAN PENANGGULANGAN BENCANA DAERAH (BPBD)';
  title1.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FF0F172A' } };
  title1.alignment = { horizontal: 'center', vertical: 'middle' };

  worksheet.mergeCells('A2:S2');
  const title2 = worksheet.getCell('A2');
  title2.value = `FORMULIR VERIFIKASI PENGHUNIAN DAN KONDISI FISIK HUNIAN TETAP (HUNTAP) - ${fullTitle.toUpperCase()}`;
  title2.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E293B' } };
  title2.alignment = { horizontal: 'center', vertical: 'middle' };

  worksheet.mergeCells('A3:S3');
  const title3 = worksheet.getCell('A3');
  title3.value = `Kawasan: Huntap Tondo 2, Kelurahan Tondo, Kecamatan Mantikulore | Dicetak: ${new Date().toLocaleString('id-ID')} WITA`;
  title3.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF64748B' } };
  title3.alignment = { horizontal: 'center', vertical: 'middle' };

  worksheet.addRow([]); // Blank row at row 4

  // Row 5: Top Level Headers
  // Columns:
  // A: No (Row 5 & 6)
  // B: Nama Pemilik / Penerima Bantuan (Row 5 & 6)
  // C: Blok (Row 5 & 6)
  // D: Nomor Unit Rumah (Row 5 & 6)
  // E: Nama Penghuni / Kepala Keluarga (Row 5 & 6)
  // F: Hubungan dengan Pemilik / Penerima (Row 5 & 6)
  // G: No. HP (Row 5 & 6)
  // H-L: Status Penghunian (Row 5 span H-L, Row 6: Jual, Sewa, Kosong, Alih Fungsi, Perubahan Bentuk)
  // M: Jumlah Penghuni (Orang) (Row 5 & 6)
  // N-P: Kondisi Bangunan (Row 5 span N-P, Row 6: Baik, Terlantar, Tidak Terawat)
  // Q-R: Sertifikasi (Row 5 span Q-R, Row 6: Ya, Tidak)
  // S: Catatan / Potensi Tindak Lanjut (Row 5 & 6)

  worksheet.mergeCells('A5:A6');
  worksheet.getCell('A5').value = 'No.';
  
  worksheet.mergeCells('B5:B6');
  worksheet.getCell('B5').value = 'Nama Pemilik / Penerima Bantuan';

  worksheet.mergeCells('C5:C6');
  worksheet.getCell('C5').value = 'Blok';

  worksheet.mergeCells('D5:D6');
  worksheet.getCell('D5').value = 'Nomor Unit Rumah';

  worksheet.mergeCells('E5:E6');
  worksheet.getCell('E5').value = 'Nama Penghuni / Kepala Keluarga';

  worksheet.mergeCells('F5:F6');
  worksheet.getCell('F5').value = 'Hubungan dengan Pemilik / Penerima';

  worksheet.mergeCells('G5:G6');
  worksheet.getCell('G5').value = 'No. HP';

  worksheet.mergeCells('H5:L5');
  worksheet.getCell('H5').value = 'Status Penghunian';

  worksheet.mergeCells('M5:M6');
  worksheet.getCell('M5').value = 'Jumlah Penghuni (Orang)';

  worksheet.mergeCells('N5:P5');
  worksheet.getCell('N5').value = 'Kondisi Bangunan';

  worksheet.mergeCells('Q5:R5');
  worksheet.getCell('Q5').value = 'Sertifikasi';

  worksheet.mergeCells('S5:S6');
  worksheet.getCell('S5').value = 'Catatan / Potensi Tindak Lanjut';

  // Row 6 Subheaders
  worksheet.getCell('H6').value = 'Jual';
  worksheet.getCell('I6').value = 'Sewa';
  worksheet.getCell('J6').value = 'Kosong';
  worksheet.getCell('K6').value = 'Alih Fungsi';
  worksheet.getCell('L6').value = 'Perubahan Bentuk';

  worksheet.getCell('N6').value = 'Baik';
  worksheet.getCell('O6').value = 'Terlantar';
  worksheet.getCell('P6').value = 'Tidak Terawat';

  worksheet.getCell('Q6').value = 'Ya';
  worksheet.getCell('R6').value = 'Tidak';

  // Style Header rows 5 and 6
  const headerFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF1F5F9' } // Slate 100
  };

  const headerBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FF334155' } },
    left: { style: 'thin', color: { argb: 'FF334155' } },
    bottom: { style: 'thin', color: { argb: 'FF334155' } },
    right: { style: 'thin', color: { argb: 'FF334155' } }
  };

  for (let r = 5; r <= 6; r++) {
    const row = worksheet.getRow(r);
    row.height = 24;
    for (let c = 1; c <= 19; c++) {
      const cell = row.getCell(c);
      cell.fill = headerFill;
      cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF0F172A' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = headerBorder;
    }
  }

  // Sort houses naturally
  const sortedHouses = [...houses].sort((a, b) => naturalSortBlockAndNumber(a.block, a.number, b.block, b.number));

  let rowIndex = 7;
  sortedHouses.forEach((h, idx) => {
    const owner = (h.ownerName || h.headOfFamily || '-').toUpperCase();
    const resident = (h.headOfFamily || h.residentName || '-').toUpperCase();

    let relation = h.ownerRelationship || '';
    if (!relation) {
      if (h.status === 'Empty') relation = 'Rumah Kosong';
      else if (h.residenceType === 'Tetap' || (!h.ownerName || h.ownerName === h.headOfFamily)) relation = 'Pemilik Langsung';
      else if (h.residenceType === 'Sewa') relation = 'Penyewa / Kontrak';
      else if (h.residenceType === 'Rumah Keluarga') relation = 'Keluarga / Kerabat';
      else relation = 'Penghuni';
    }

    const phone = h.phone || h.ownerPhone || '-';

    const isSewa = h.residenceType === 'Sewa' || h.ownerRelationship === 'Penyewa';
    const isKosong = h.status === 'Empty';
    const isAlihFungsi = h.status === 'Business' || Boolean(h.hasBusiness);
    const isPerubahanBentuk = Boolean(h.hasStructuralModification);
    const isJual = Boolean(h.ownerRelationship?.toLowerCase().includes('pembeli') || h.occupancyHistory?.some(o => o.movedReason === 'Beli Rumah Baru'));

    const condition = h.buildingCondition || (isKosong ? 'Tidak Terawat' : 'Baik');
    const isBaik = condition === 'Baik';
    const isTerlantar = condition === 'Terlantar';
    const isTidakTerawat = condition === 'Tidak Terawat';

    const cert = h.certificateStatus || 'Ya';
    const certYa = cert === 'Ya';
    const certTidak = cert === 'Tidak' || cert === 'Belum';

    const notes = h.specialNotes || (
      isKosong ? 'Unit belum dihuni' : 
      isAlihFungsi ? `Usaha ${h.businessName || ''}` : 
      cert === 'Dalam Proses' ? 'Sertifikat dalam proses BPN' : '-'
    );

    const row = worksheet.addRow([
      idx + 1,
      owner,
      h.block || '-',
      h.number || '-',
      isKosong ? '-' : resident,
      relation,
      phone,
      isJual ? 'V' : '',
      isSewa ? 'V' : '',
      isKosong ? 'V' : '',
      isAlihFungsi ? 'V' : '',
      isPerubahanBentuk ? 'V' : '',
      isKosong ? 0 : (h.occupants || 1),
      isBaik ? 'V' : '',
      isTerlantar ? 'V' : '',
      isTidakTerawat ? 'V' : '',
      certYa ? 'V' : '',
      certTidak ? 'V' : '',
      notes
    ]);

    row.height = 20;

    const isEven = idx % 2 === 0;
    const rowFillColor = isEven ? 'FFFFFFFF' : 'FFF8FAFC';

    for (let c = 1; c <= 19; c++) {
      const cell = row.getCell(c);
      cell.font = { name: 'Calibri', size: 9, color: { argb: 'FF1E293B' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowFillColor } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };

      // Centers for codes and checklists
      if ([1, 3, 4, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18].includes(c)) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        if ([8, 9, 10, 11, 12, 14, 15, 16, 17, 18].includes(c) && cell.value === 'V') {
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0284C7' } };
        }
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    }

    rowIndex++;
  });

  // Auto Column widths
  worksheet.getColumn(1).width = 6;   // No
  worksheet.getColumn(2).width = 30;  // Pemilik
  worksheet.getColumn(3).width = 8;   // Blok
  worksheet.getColumn(4).width = 12;  // No Unit
  worksheet.getColumn(5).width = 30;  // Penghuni
  worksheet.getColumn(6).width = 24;  // Hubungan
  worksheet.getColumn(7).width = 18;  // No HP
  worksheet.getColumn(8).width = 8;   // Jual
  worksheet.getColumn(9).width = 8;   // Sewa
  worksheet.getColumn(10).width = 9;  // Kosong
  worksheet.getColumn(11).width = 13; // Alih Fungsi
  worksheet.getColumn(12).width = 16; // Perubahan Bentuk
  worksheet.getColumn(13).width = 14; // Jml Orang
  worksheet.getColumn(14).width = 9;  // Baik
  worksheet.getColumn(15).width = 11; // Terlantar
  worksheet.getColumn(16).width = 13; // Tidak Terawat
  worksheet.getColumn(17).width = 8;  // Sertif Ya
  worksheet.getColumn(18).width = 8;  // Sertif Tidak
  worksheet.getColumn(19).width = 35; // Catatan

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const filename = `Formulir_Verifikasi_BPBD_Huntap_${rtLabel.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`;
  saveAs(blob, filename);
};


export const generateProfessionalExcel = async (houses: House[], selectedCols?: string[], tenant?: Tenant) => {
  const { rtLabel, fullTitle } = getExcelTenantMeta(tenant);
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(`Data Warga ${rtLabel}`);

  // Sort houses by block and number naturally (C5, C7 to C12)
  const sortedHouses = [...houses].sort((a, b) => naturalSortBlockAndNumber(a.block, a.number, b.block, b.number));

  // Define columns
  const allColumns = [
    { header: 'BLOK (Wajib)', key: 'block', width: 15 },
    { header: 'NOMOR (Wajib)', key: 'number', width: 15 },
    { header: 'NAMA KEPALA KELUARGA / PENGHUNI (Wajib)', key: 'headOfFamily', width: 35 },
    { header: 'JENIS KELAMIN', key: 'gender', width: 20 },
    { header: 'TANGGAL LAHIR', key: 'birthDate', width: 20 },
    { header: 'AGAMA', key: 'religion', width: 20 },
    { header: 'NAMA PEMILIK (Opsional)', key: 'ownerName', width: 35 },
    { header: 'KONTAK PEMILIK (Opsional)', key: 'ownerPhone', width: 25 },
    { header: 'TELEPON', key: 'phone', width: 20 },
    { header: 'STATUS HUNIAN (Dihuni/Kosong/Usaha)', key: 'status', width: 35 },
    { header: 'STATUS KEPENGHUNIAN (Tetap/Sewa)', key: 'residenceType', width: 40 },
    { header: 'JUMLAH PENGHUNI', key: 'occupants', width: 20 },
    { header: 'PENDIDIKAN', key: 'education', width: 20 },
    { header: 'PEKERJAAN', key: 'jobCategory', width: 25 },
    { header: 'JUMLAH KENDARAAN', key: 'vehicleCount', width: 20 },
    { header: 'MOTOR (RODA 2)', key: 'twoWheelCount', width: 20 },
    { header: 'MOBIL (RODA 4)', key: 'fourWheelCount', width: 20 },
    { header: 'JUMLAH IBU HAMIL', key: 'pregnantCount', width: 25 },
    { header: 'JUMLAH BAYI (0-11 bln)', key: 'babyCount', width: 25 },
    { header: 'JUMLAH BALITA (1-5 thn)', key: 'toddlerCount', width: 25 },
    { header: 'JUMLAH REMAJA', key: 'teenagerCount', width: 25 },
    { header: 'JUMLAH DEWASA', key: 'adultCount', width: 25 },
    { header: 'JUMLAH LANSIA', key: 'elderlyCount', width: 25 },
    { header: 'JUMLAH ANAK', key: 'childCount', width: 25 },
    { header: 'JUMLAH JANDA', key: 'widowCount', width: 25 },
    { header: 'STATUS EKONOMI (Pra-Sejahtera/Sejahtera/Mampu)', key: 'economicStatus', width: 35 },
    { header: 'PENERIMA BPNT (Ya/Tidak)', key: 'isBPNT', width: 25 },
    { header: 'DISABILITAS (Ya/Tidak)', key: 'isDisability', width: 25 },
    { header: 'JUMLAH DISABILITAS', key: 'disabilityCount', width: 25 },
    { header: 'YATIM/PIATU (Ya/Tidak)', key: 'isOrphan', width: 25 },
    { header: 'JUMLAH YATIM/PIATU', key: 'orphanCount', width: 25 },
    { header: 'STATUS IURAN AIR', key: 'paymentStatusAir', width: 25 },
    { header: 'STATUS IURAN SAMPAH', key: 'paymentStatusSampah', width: 25 },
    { header: 'STATUS IURAN KEAMANAN', key: 'paymentStatusKeamanan', width: 25 },
    { header: 'TANGGAL BAYAR TERAKHIR', key: 'paymentDate', width: 25 },
    { header: 'STATUS VERIFIKASI', key: 'isVerified', width: 20 },
    { header: 'KODE AKSES (PIN)', key: 'accessCode', width: 20 },
    { header: 'MULAI MENEMPATI', key: 'joiningDate', width: 20 },
    { header: 'MEMILIKI USAHA (Ya/Tidak)', key: 'hasBusiness', width: 25 },
    { header: 'NAMA USAHA / TOKO', key: 'businessName', width: 30 },
    { header: 'KATEGORI USAHA', key: 'businessCategory', width: 25 },
    { header: 'LOKASI USAHA', key: 'businessLocation', width: 25 },
    { header: 'WHATSAPP USAHA', key: 'businessPhone', width: 22 },
    { header: 'TERDAFTAR KATALOG UMKM', key: 'isUmkmRegistered', width: 25 },
    { header: 'STATUS KESESUAIAN KTP', key: 'ktpStatus', width: 30 },
    { header: 'ALAMAT SESUAI KTP', key: 'addressKtp', width: 42 },
  ];

  let columnsToUse = allColumns;
  if (selectedCols && selectedCols.length > 0) {
    columnsToUse = allColumns.filter(col => selectedCols.includes(col.key));
  }
  // Fallback: at least Block, Nomor, Nama KK
  if (columnsToUse.length === 0) {
    columnsToUse = allColumns.slice(0, 3);
  }

  worksheet.columns = columnsToUse;

  // Styles
  const primaryHeaderColor = 'FF1E293B'; // Slate-800
  const alternateRowColor = 'FFF8FAFC'; // Slate-50
  const borderColor = 'FFE2E8F0'; // Slate-200

  // Style Header
  const headerRow = worksheet.getRow(1);
  headerRow.height = 35;
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: primaryHeaderColor },
    };
    cell.font = {
      name: 'Segoe UI',
      bold: true,
      color: { argb: 'FFFFFFFF' },
      size: 11,
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: '000000' } },
      left: { style: 'thin', color: { argb: '000000' } },
      bottom: { style: 'thin', color: { argb: '000000' } },
      right: { style: 'thin', color: { argb: '000000' } },
    };
  });

  // Freeze top row and enable filter
  worksheet.views = [
    { showGridLines: true, state: 'frozen', xSplit: 0, ySplit: 1, topLeftCell: 'A2' }
  ];
  worksheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: worksheet.columns.length }
  };

  // Add Data
  sortedHouses.forEach((house, index) => {
    const row = worksheet.addRow({
      block: house.block,
      number: house.number,
      headOfFamily: house.headOfFamily,
      gender: house.gender || '-',
      birthDate: house.birthDate || '-',
      religion: house.religion || '-',
      ownerName: house.ownerName || '-',
      ownerPhone: house.ownerPhone || '-',
      phone: house.phone || '-',
      status: house.status === 'Occupied' ? 'Dihuni' : house.status === 'Empty' ? 'Kosong' : house.status === 'Business' ? 'Usaha' : 'Mengunjungi',
      residenceType: house.status === 'Empty' ? '-' : (house.residenceType || '-'),
      occupants: house.occupants || 0,
      education: house.education || '-',
      jobCategory: house.jobCategory || '-',
      vehicleCount: (house.twoWheelCount || 0) + (house.fourWheelCount || 0) > 0 ? (house.twoWheelCount || 0) + (house.fourWheelCount || 0) : (house.vehicleCount || 0),
      twoWheelCount: house.twoWheelCount || 0,
      fourWheelCount: house.fourWheelCount || 0,
      pregnantCount: house.pregnantCount || 0,
      babyCount: house.babyCount || 0,
      toddlerCount: house.toddlerCount || 0,
      teenagerCount: house.teenagerCount || 0,
      adultCount: house.adultCount || 0,
      elderlyCount: house.elderlyCount || 0,
      childCount: house.childCount || 0,
      widowCount: house.widowCount || 0,
      economicStatus: house.economicStatus || 'Sejahtera',
      isBPNT: house.isBPNT ? 'Ya' : 'Tidak',
      isDisability: house.isDisability ? 'Ya' : 'Tidak',
      disabilityCount: house.disabilityCount || 0,
      isOrphan: house.isOrphan ? 'Ya' : 'Tidak',
      orphanCount: house.orphanCount || 0,
      paymentStatusAir: house.paymentStatusAir || PaymentStatus.UNPAID,
      paymentStatusSampah: house.paymentStatusSampah || PaymentStatus.UNPAID,
      paymentStatusKeamanan: house.paymentStatusKeamanan || '-',
      paymentDate: house.paymentDate || '-',
      isVerified: house.isVerified ? 'Terverifikasi' : 'Belum Verifikasi',
      accessCode: house.accessCode || '-',
      joiningDate: house.joiningDate ? house.joiningDate.split('T')[0] : (house.createdAt ? house.createdAt.split('T')[0] : '-'),
      hasBusiness: (house.hasBusiness || !!house.businessName) ? 'Ya' : 'Tidak',
      businessName: house.businessName || '-',
      businessCategory: house.businessCategory || '-',
      businessLocation: house.businessLocation || '-',
      businessPhone: house.businessPhone || house.phone || '-',
      isUmkmRegistered: house.isUmkmRegistered ? 'Ya' : 'Tidak',
      ktpStatus: house.ktpStatus || (house.addressKtp && (house.addressKtp.toLowerCase().includes('tondo') || house.addressKtp.toLowerCase().includes('pue lombe')) ? 'Sesuai Domisili' : (house.addressKtp ? 'Luar Wilayah (Belum Mutasi)' : '-')),
      addressKtp: house.addressKtp || '-',
    });

    // Style Data Rows
    row.height = 28;
    row.eachCell((cell, colNumber) => {
      const colKey = columnsToUse[colNumber - 1]?.key;
      cell.font = { name: 'Segoe UI', size: 10, color: { argb: 'FF334155' } }; // Slate-700
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: 'thin', color: { argb: borderColor } },
        left: { style: 'thin', color: { argb: borderColor } },
        bottom: { style: 'thin', color: { argb: borderColor } },
        right: { style: 'thin', color: { argb: borderColor } },
      };
      
      const valStr = cell.value?.toString() || '';

      // Conditional styling for Status Hunian (Dihuni / Kosong / Usaha)
      if (colKey === 'status') {
        if (valStr === 'Dihuni') {
          cell.font = { name: 'Segoe UI', size: 10, color: { argb: 'FF0284C7' }, bold: true }; // Sky-700
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } }; // Sky-100
        } else if (valStr === 'Kosong') {
          cell.font = { name: 'Segoe UI', size: 10, color: { argb: 'FF64748B' }, bold: true }; // Slate-500
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } }; // Slate-100
        } else if (valStr === 'Usaha') {
          cell.font = { name: 'Segoe UI', size: 10, color: { argb: 'FFD97706' }, bold: true }; // Amber-600
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } }; // Amber-100
        }
      }

      // Conditional styling for Status Kepenghunian (Tetap / Sewa / Rumah Keluarga)
      if (colKey === 'residenceType') {
        if (valStr === 'Tetap') {
          cell.font = { name: 'Segoe UI', size: 10, color: { argb: 'FF0F766E' }, bold: true }; // Teal-700
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2F1' } }; // Teal-100
        } else if (valStr === 'Kontrak' || valStr === 'Kost' || valStr === 'Sewa') {
          cell.font = { name: 'Segoe UI', size: 10, color: { argb: 'FFB45309' }, bold: true }; // Amber-700
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } }; // Amber-100
        } else if (valStr === 'Keluarga' || valStr === 'Rumah Keluarga') {
          cell.font = { name: 'Segoe UI', size: 10, color: { argb: 'FF4F46E5' }, bold: true }; // Indigo-600
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E7FF' } }; // Indigo-100
        }
      }

      // Conditional styling for Payment Status / Verification
      if (colKey === 'paymentStatusAir' || colKey === 'paymentStatusSampah' || colKey === 'paymentStatusKeamanan' || colKey === 'isVerified') {
        if (valStr === PaymentStatus.PAID || valStr === 'Terverifikasi' || valStr === 'Lunas') {
          cell.font = { name: 'Segoe UI', size: 10, color: { argb: 'FF059669' }, bold: true }; // Emerald-600
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } }; // Emerald-50
        } else if (valStr === PaymentStatus.UNPAID || valStr === 'Belum Verifikasi' || valStr === 'Menunggak' || valStr === 'Belum Lunas') {
          cell.font = { name: 'Segoe UI', size: 10, color: { argb: 'FFDC2626' }, bold: true }; // Rose-600
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF1F2' } }; // Rose-50
        } else if (valStr === PaymentStatus.PENDING) {
          cell.font = { name: 'Segoe UI', size: 10, color: { argb: 'FFD97706' }, bold: true }; // Amber-600
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } }; // Amber-50
        }
      }

      // Conditional styling for Usaha & UMKM Warga
      if (colKey === 'hasBusiness' || colKey === 'isUmkmRegistered') {
        if (valStr === 'Ya') {
          cell.font = { name: 'Segoe UI', size: 10, color: { argb: 'FFD97706' }, bold: true }; // Amber-600
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } }; // Amber-100
        }
      }

      if (typeof cell.value === 'number') {
        cell.numFmt = '#,##0';
      }
    });

    // Alternate row background except where custom styling is applied
    if (index % 2 !== 0) {
      row.eachCell((cell) => {
        if (!cell.fill) {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: alternateRowColor },
          };
        }
      });
    }
  });

  // Adjust Column Widths based on content
  worksheet.columns.forEach(column => {
    let maxColumnLength = 0;
    column.eachCell?.({ includeEmpty: true }, (cell) => {
      const columnLength = cell.value ? cell.value.toString().length : 10;
      if (columnLength > maxColumnLength) {
        maxColumnLength = columnLength;
      }
    });
    const finalWidth = Math.min(Math.max(12, maxColumnLength + 5), 50);
    column.width = finalWidth;
  });

  // Add Recap Rows to Main Sheet
  worksheet.addRow([]); // Blank row
  const recapTitleRow = worksheet.addRow(['REKAPITULASI DATA STATUS HUNIAN & KEPENGHUNIAN']);
  recapTitleRow.height = 24;
  const recapTitleCell = recapTitleRow.getCell(1);
  recapTitleCell.font = { name: 'Segoe UI', size: 11, bold: true, color: { argb: 'FF1E293B' } };

  const occupiedCount = houses.filter(h => h.status === 'Occupied').length;
  const emptyCount = houses.filter(h => h.status === 'Empty').length;
  const businessCount = houses.filter(h => h.status === 'Business').length;
  const visitingCount = houses.filter(h => h.status === 'Visiting').length;
  const totalHouses = houses.length;

  const tetaps = houses.filter(h => h.status !== 'Empty' && h.residenceType === 'Tetap').length;
  const sewas = houses.filter(h => h.status !== 'Empty' && h.residenceType === 'Sewa').length;
  const keluargas = houses.filter(h => h.status !== 'Empty' && h.residenceType === 'Rumah Keluarga').length;
  const totalKepenghunian = tetaps + sewas + keluargas;

  const statusRow = worksheet.addRow([
    'Status Hunian:',
    `Total: ${totalHouses} Rumah`,
    `Dihuni: ${occupiedCount} Rumah`,
    `Kosong: ${emptyCount} Rumah`,
    `Usaha: ${businessCount} Rumah`,
    `Mengunjungi: ${visitingCount} Rumah`
  ]);
  statusRow.height = 20;
  statusRow.eachCell((cell, colNumber) => {
    cell.font = {
      name: 'Segoe UI',
      size: 10,
      bold: colNumber === 1,
      color: { argb: 'FF000000' } // Pure black for better contrast and clarity
    };
  });

  const kepemilikanRow = worksheet.addRow([
    'Status Kepenghunian:',
    `Total KK Menghuni: ${totalKepenghunian} Rumah`,
    `Tetap: ${tetaps} Rumah`,
    `Sewa / Kontrak: ${sewas} Rumah`,
    `Rumah Keluarga: ${keluargas} Rumah`
  ]);
  kepemilikanRow.height = 20;
  kepemilikanRow.eachCell((cell, colNumber) => {
    cell.font = {
      name: 'Segoe UI',
      size: 10,
      bold: colNumber === 1,
      color: { argb: 'FF000000' } // Pure black
    };
  });

  // Add explanatory clarification rows
  worksheet.addRow([]); // Blank spacer
  const explanationTitleRow = worksheet.addRow(['Keterangan & Penjelasan Status Kepenghunian:']);
  explanationTitleRow.height = 22;
  explanationTitleRow.getCell(1).font = { name: 'Segoe UI', size: 10.5, bold: true, color: { argb: 'FF1E293B' } };

  const exp1Row = worksheet.addRow([
    '• Catatan Kosong:',
    'Rumah dengan status "Belum Dihuni (Kosong)" otomatis dilewati/tidak dihitung ke dalam "Status Kepenghunian".'
  ]);
  exp1Row.height = 20;

  const exp2Row = worksheet.addRow([
    '• Tetap (SK Tetap):',
    'Rumah ditempati sendiri secara sah oleh pemilik utamanya (bukan penyewa atau keluarga jauh).'
  ]);
  exp2Row.height = 20;

  const exp3Row = worksheet.addRow([
    '• Sewa / Kontrak:',
    'Warga yang menyewa atau mengontrak rumah.'
  ]);
  exp3Row.height = 20;

  const exp4Row = worksheet.addRow([
    '• Rumah Keluarga:',
    'Warga yang menempati dan menggunakan rumah milik keluarga atau kerabat dekat.'
  ]);
  exp4Row.height = 20;

  const exp5Row = worksheet.addRow([
    '• Mengunjungi:',
    'Rumah/warga dengan status tinggal sementara atau hanya berkunjung/silaturahmi untuk waktu terbatas.'
  ]);
  exp5Row.height = 20;

  [exp1Row, exp2Row, exp3Row, exp4Row, exp5Row].forEach(row => {
    row.getCell(1).font = { name: 'Segoe UI', size: 10, bold: true, italic: true, color: { argb: 'FF000000' } };
    row.getCell(2).font = { name: 'Segoe UI', size: 10, italic: true, color: { argb: 'FF000000' } };
  });

  // Add Family Members Sheet
  const familySheet = workbook.addWorksheet('Anggota Keluarga');
  familySheet.views = [{ showGridLines: true }];
  familySheet.columns = [
    { header: 'BLOK', key: 'block', width: 10 },
    { header: 'NOMOR', key: 'number', width: 10 },
    { header: 'KEPALA KELUARGA / PENGHUNI', key: 'headOfFamily', width: 30 },
    { header: 'NAMA ANGGOTA', key: 'name', width: 30 },
    { header: 'NIK', key: 'nik', width: 25 },
    { header: 'HUBUNGAN', key: 'relation', width: 20 },
    { header: 'JENIS KELAMIN', key: 'gender', width: 20 },
    { header: 'TANGGAL LAHIR', key: 'birthDate', width: 20 },
    { header: 'PEKERJAAN', key: 'job', width: 25 },
  ];

  const familyHeaderRow = familySheet.getRow(1);
  familyHeaderRow.height = 30;
  familyHeaderRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.font = { name: 'Segoe UI', bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  sortedHouses.forEach(house => {
    if (house.familyMembers && house.familyMembers.length > 0) {
      house.familyMembers.forEach(member => {
        familySheet.addRow({
          block: house.block,
          number: house.number,
          headOfFamily: house.headOfFamily,
          name: member.name,
          nik: member.nik || '-',
          relation: member.relation,
          gender: member.gender || '-',
          birthDate: member.birthDate || '-',
          job: member.job || '-',
        });
      });
    }
  });

  // Add Summary Sheet
  const summarySheet = workbook.addWorksheet('Ringkasan Statistik');
  summarySheet.views = [{ showGridLines: true }];
  summarySheet.columns = [
    { header: 'KATEGORI', key: 'category', width: 30 },
    { header: 'JUMLAH', key: 'value', width: 20 },
    { header: 'SATUAN', key: 'unit', width: 15 },
  ];

  const summaryHeaderRow = summarySheet.getRow(1);
  summaryHeaderRow.height = 30;
  summaryHeaderRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.font = { name: 'Segoe UI', bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  const totalJiwa = houses.filter(h => h.status === 'Occupied').reduce((acc, h) => acc + Math.max(h.occupants || 1, 1 + (h.familyMembers?.length || 0)), 0);
  const totalRumah = houses.length;
  const totalDihuni = houses.filter(h => h.status === 'Occupied').length;
  const totalKosong = houses.filter(h => h.status === 'Empty').length;
  const totalUsaha = houses.filter(h => h.status === 'Business').length;
  
  const totalLaki = houses.filter(h => h.status === 'Occupied').reduce((acc, h) => {
    let count = h.gender === 'Laki-laki' ? 1 : 0;
    if (h.familyMembers) {
      count += h.familyMembers.filter(m => m.gender === 'Laki-laki').length;
    }
    return acc + count;
  }, 0);

  const totalPerempuan = totalJiwa - totalLaki;

  summarySheet.addRows([
    { category: 'Total Rumah', value: totalRumah, unit: 'Unit' },
    { category: 'Rumah Dihuni', value: totalDihuni, unit: 'Unit' },
    { category: 'Rumah Kosong', value: totalKosong, unit: 'Unit' },
    { category: 'Rumah Usaha', value: totalUsaha, unit: 'Unit' },
    { category: 'Total Penduduk (Jiwa)', value: totalJiwa, unit: 'Orang' },
    { category: 'Total Laki-laki', value: totalLaki, unit: 'Orang' },
    { category: 'Total Perempuan', value: totalPerempuan, unit: 'Orang' },
    { category: 'Total Kendaraan', value: houses.reduce((acc, h) => acc + ((h.twoWheelCount || 0) + (h.fourWheelCount || 0) > 0 ? (h.twoWheelCount || 0) + (h.fourWheelCount || 0) : (h.vehicleCount || 0)), 0), unit: 'Unit' },
    { category: 'Sepeda Motor (Roda 2)', value: houses.reduce((acc, h) => acc + (h.twoWheelCount || 0), 0), unit: 'Unit' },
    { category: 'Mobil Pribadi (Roda 4)', value: houses.reduce((acc, h) => acc + (h.fourWheelCount || 0), 0), unit: 'Unit' },
    { category: 'Total Ibu Hamil', value: houses.reduce((acc, h) => acc + (h.pregnantCount || 0), 0), unit: 'Orang' },
    { category: 'Total Bayi (0-11 bln)', value: houses.reduce((acc, h) => acc + (h.babyCount || 0), 0), unit: 'Orang' },
    { category: 'Total Balita (1-5 thn)', value: houses.reduce((acc, h) => acc + (h.toddlerCount || 0), 0), unit: 'Orang' },
    { category: 'Total Remaja', value: houses.reduce((acc, h) => acc + (h.teenagerCount || 0), 0), unit: 'Orang' },
    { category: 'Total Lansia', value: houses.reduce((acc, h) => acc + (h.elderlyCount || 0), 0), unit: 'Orang' },
    { category: 'Total Janda', value: houses.reduce((acc, h) => acc + (h.widowCount || 0), 0), unit: 'Orang' },
  ]);

  summarySheet.eachRow((row, rowNumber) => {
    if (rowNumber > 1) {
      row.eachCell(cell => {
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' },
        };
      });
    }
  });

  // Generate and Save
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `Data_Lengkap_Warga_${rtLabel}_${new Date().toISOString().split('T')[0]}.xlsx`);
};


export const generateExcelTemplate = async (tenant?: Tenant) => {
  const { rtLabel, fullTitle } = getExcelTenantMeta(tenant);
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Template Data Warga');

  // Define columns
  worksheet.columns = [
    { header: 'BLOK (Wajib)', key: 'block', width: 15 },
    { header: 'NOMOR (Wajib)', key: 'number', width: 15 },
    { header: 'NAMA KEPALA KELUARGA / PENGHUNI (Wajib)', key: 'headOfFamily', width: 35 },
    { header: 'JENIS KELAMIN (Laki-laki/Perempuan)', key: 'gender', width: 25 },
    { header: 'TANGGAL LAHIR (YYYY-MM-DD)', key: 'birthDate', width: 25 },
    { header: 'AGAMA', key: 'religion', width: 20 },
    { header: 'NAMA PEMILIK (Opsional)', key: 'ownerName', width: 35 },
    { header: 'KONTAK PEMILIK (Opsional)', key: 'ownerPhone', width: 25 },
    { header: 'TELEPON', key: 'phone', width: 20 },
    { header: 'STATUS HUNIAN (Dihuni/Kosong/Usaha)', key: 'status', width: 35 },
    { header: 'STATUS KEPENGHUNIAN (Tetap/Sewa)', key: 'residenceType', width: 40 },
    { header: 'JUMLAH PENGHUNI', key: 'occupants', width: 20 },
    { header: 'PENDIDIKAN', key: 'education', width: 20 },
    { header: 'PEKERJAAN', key: 'jobCategory', width: 25 },
    { header: 'JUMLAH KENDARAAN', key: 'vehicleCount', width: 20 },
    { header: 'MOTOR (RODA 2)', key: 'twoWheelCount', width: 20 },
    { header: 'MOBIL (RODA 4)', key: 'fourWheelCount', width: 20 },
    { header: 'JUMLAH IBU HAMIL', key: 'pregnantCount', width: 25 },
    { header: 'JUMLAH BAYI (0-11 bln)', key: 'babyCount', width: 25 },
    { header: 'JUMLAH BALITA (1-5 thn)', key: 'toddlerCount', width: 25 },
    { header: 'JUMLAH REMAJA', key: 'teenagerCount', width: 25 },
    { header: 'JUMLAH DEWASA', key: 'adultCount', width: 25 },
    { header: 'JUMLAH LANSIA', key: 'elderlyCount', width: 25 },
    { header: 'JUMLAH ANAK', key: 'childCount', width: 25 },
    { header: 'JUMLAH JANDA', key: 'widowCount', width: 25 },
    { header: 'STATUS EKONOMI (Pra-Sejahtera/Sejahtera/Mampu)', key: 'economicStatus', width: 40 },
    { header: 'PENERIMA BPNT (Ya/Tidak)', key: 'isBPNT', width: 25 },
    { header: 'DISABILITAS (Ya/Tidak)', key: 'isDisability', width: 25 },
    { header: 'JUMLAH DISABILITAS', key: 'disabilityCount', width: 25 },
    { header: 'YATIM/PIATU (Ya/Tidak)', key: 'isOrphan', width: 25 },
    { header: 'JUMLAH YATIM/PIATU', key: 'orphanCount', width: 25 },
    { header: 'STATUS IURAN AIR (Lunas/Belum Lunas)', key: 'paymentStatusAir', width: 35 },
    { header: 'STATUS IURAN SAMPAH (Lunas/Belum Lunas)', key: 'paymentStatusSampah', width: 35 },
    { header: 'KODE AKSES (PIN)', key: 'accessCode', width: 20 },
  ];

  // Style Header
  const headerRow = worksheet.getRow(1);
  headerRow.height = 35;
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E293B' },
    };
    cell.font = { name: 'Segoe UI', bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });

  // Enable gridlines and styling
  worksheet.views = [{ showGridLines: true }];

  // Add Example Row
  worksheet.addRow({
    block: 'C5',
    number: '01',
    headOfFamily: 'Budi Santoso',
    gender: 'Laki-laki',
    birthDate: '1985-05-20',
    religion: 'Islam',
    ownerName: 'Ahmad Dahlan',
    ownerPhone: '081299887766',
    phone: '081234567890',
    status: 'Dihuni',
    residenceType: 'Sewa',
    occupants: 4,
    education: 'S1',
    jobCategory: 'Karyawan Swasta',
    vehicleCount: 2,
    twoWheelCount: 1,
    fourWheelCount: 1,
    pregnantCount: 0,
    babyCount: 0,
    toddlerCount: 1,
    teenagerCount: 1,
    adultCount: 2,
    elderlyCount: 0,
    childCount: 0,
    widowCount: 0,
    economicStatus: 'Sejahtera',
    isBPNT: 'Tidak',
    isDisability: 'Tidak',
    disabilityCount: 0,
    isOrphan: 'Tidak',
    orphanCount: 0,
    paymentStatusAir: 'Lunas',
    paymentStatusSampah: 'Belum Lunas',
    accessCode: '123456',
  });

  // Add Instructions
  worksheet.addRow([]);
  const instructionRow = worksheet.addRow(['PETUNJUK PENGISIAN:']);
  instructionRow.font = { name: 'Segoe UI', bold: true, color: { argb: 'FFDC2626' }, size: 11 };
  worksheet.addRow(['1. Kolom bertanda (Wajib) tidak boleh kosong.']);
  worksheet.addRow(['2. Status Hunian harus diisi salah satu dari: Dihuni, Kosong, atau Usaha.']);
  worksheet.addRow(['3. Status Kepenghunian harus diisi: Tetap, Sewa, atau Rumah Keluarga.']);
  worksheet.addRow(['4. Status Iuran (Air/Sampah) harus diisi: Lunas atau Belum Lunas.']);
  worksheet.addRow(['5. Kolom Jumlah (Kendaraan, Ibu Hamil, Bayi, Balita, Remaja, Lansia, Janda) diisi dengan angka.']);
  worksheet.addRow(['6. Format Tanggal adalah YYYY-MM-DD (Contoh: 1990-01-31).']);


  // Generate and Save
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `Template_Data_Warga_Lengkap_${rtLabel}.xlsx`);
};


export const parseExcelFile = async (file: File): Promise<Partial<House>[]> => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const worksheet = workbook.getWorksheet(1);
  const data: Partial<House>[] = [];

  if (!worksheet) return [];

  let isOldFormat = false;
  const headerMap: Record<string, number> = {};

  worksheet.eachRow((row, rowNumber) => {
    // Skip header row and detect format
    if (rowNumber === 1) {
      if (row.getCell(1).text?.toString().trim().toUpperCase() === 'NO') {
        isOldFormat = true;
      }
      row.eachCell((cell, colNumber) => {
        const text = cell.text?.toString().trim().toUpperCase();
        if (text) {
          headerMap[text] = colNumber;
        }
      });
      return;
    }
    
    // Check if it's the example row or empty
    const offset = isOldFormat ? 1 : 0;
    const getColIndex = (keyword: string, fallback: number): number => {
      const match = Object.keys(headerMap).find(k => k.includes(keyword));
      return match ? headerMap[match] : fallback;
    };

    const block = row.getCell(getColIndex('BLOK', 1 + offset)).text?.toString().trim();
    const number = row.getCell(getColIndex('NOMOR', 2 + offset)).text?.toString().trim();
    const headOfFamily = row.getCell(getColIndex('KEPALA KELUARGA', 3 + offset)).text?.toString().trim() || '-';

    // If block is empty or looks like an instruction row, skip
    if (!block || !number || block.startsWith('PETUNJUK') || block.match(/^\d+\./)) return;

    const genderRaw = row.getCell(getColIndex('KELAMIN', 4 + offset)).text?.trim() || undefined;
    const birthDate = row.getCell(getColIndex('LAHIR', 5 + offset)).text?.trim() || undefined;
    const religion = row.getCell(getColIndex('AGAMA', 6 + offset)).text?.trim() || undefined;
    const ownerName = row.getCell(getColIndex('NAMA PEMILIK', 7 + offset)).text?.trim() || undefined;
    const ownerPhone = row.getCell(getColIndex('KONTAK PEMILIK', 8 + offset)).text?.trim() || undefined;
    const phone = row.getCell(getColIndex('TELEPON', 9 + offset)).text?.trim() || undefined;
    const statusRaw = row.getCell(getColIndex('STATUS HUNIAN', 10 + offset)).text?.trim() || undefined;
    const residenceTypeRaw = row.getCell(getColIndex('KEPENGHUNIAN', 11 + offset)).text?.trim() || undefined;
    const occupantsRaw = row.getCell(getColIndex('PENGHUNI', 12 + offset)).value;
    const education = row.getCell(getColIndex('PENDIDIKAN', 13 + offset)).text?.trim() || undefined;
    const jobCategory = row.getCell(getColIndex('PEKERJAAN', 14 + offset)).text?.trim() || undefined;
    const vehicleCountRaw = row.getCell(getColIndex('JUMLAH KENDARAAN', 15 + offset)).value;
    
    const motorCol = Object.keys(headerMap).find(k => k.includes('MOTOR'));
    const mobilCol = Object.keys(headerMap).find(k => k.includes('MOBIL'));
    const twoWheelCountRaw = motorCol ? row.getCell(headerMap[motorCol]).value : undefined;
    const fourWheelCountRaw = mobilCol ? row.getCell(headerMap[mobilCol]).value : undefined;

    const pregnantCountRaw = row.getCell(getColIndex('HAMIL', 16 + offset)).value;
    const babyCountRaw = row.getCell(getColIndex('BAYI', 17 + offset)).value;
    const toddlerCountRaw = row.getCell(getColIndex('BALITA', 18 + offset)).value;
    const teenagerCountRaw = row.getCell(getColIndex('REMAJA', 19 + offset)).value;
    const adultCountRaw = row.getCell(getColIndex('DEWASA', 20 + offset)).value;
    const elderlyCountRaw = row.getCell(getColIndex('LANSIA', 21 + offset)).value;
    const childCountRaw = row.getCell(getColIndex('ANAK', 22 + offset)).value;
    const widowCountRaw = row.getCell(getColIndex('JANDA', 23 + offset)).value;
    const economicStatus = row.getCell(getColIndex('EKONOMI', 24 + offset)).text?.trim() || undefined;
    const isBPNTRaw = row.getCell(getColIndex('BPNT', 25 + offset)).text?.trim() || undefined;
    const isDisabilityRaw = row.getCell(getColIndex('DISABILITAS (YA', 26 + offset)).text?.trim() || undefined;
    const disabilityCountRaw = row.getCell(getColIndex('JUMLAH DISABILITAS', 27 + offset)).value;
    const isOrphanRaw = row.getCell(getColIndex('YATIM/PIATU (YA', 28 + offset)).text?.trim() || undefined;
    const orphanCountRaw = row.getCell(getColIndex('JUMLAH YATIM/PIATU', 29 + offset)).value;
    const paymentStatusAirRaw = row.getCell(getColIndex('AIR', 30 + offset)).text?.trim() || undefined;
    const paymentStatusSampahRaw = row.getCell(getColIndex('SAMPAH', 31 + offset)).text?.trim() || undefined;
    const accessCode = row.getCell(getColIndex('AKSES', 32 + offset)).text?.trim() || undefined;

    // Map gender
    let gender: 'Laki-laki' | 'Perempuan' | undefined = undefined;
    if (genderRaw?.toLowerCase() === 'laki-laki' || genderRaw?.toLowerCase() === 'pria') gender = 'Laki-laki';
    else if (genderRaw?.toLowerCase() === 'perempuan' || genderRaw?.toLowerCase() === 'wanita') gender = 'Perempuan';

    // Map status
    let status: 'Occupied' | 'Empty' | 'Business' | 'Visiting' | undefined = undefined;
    if (statusRaw?.toLowerCase() === 'empty' || statusRaw?.toLowerCase() === 'kosong') status = 'Empty';
    else if (statusRaw?.toLowerCase() === 'business' || statusRaw?.toLowerCase() === 'usaha') status = 'Business';
    else if (statusRaw?.toLowerCase() === 'occupied' || statusRaw?.toLowerCase() === 'dihuni') status = 'Occupied';
    else if (statusRaw?.toLowerCase() === 'visiting' || statusRaw?.toLowerCase() === 'mengunjungi' || statusRaw?.toLowerCase() === 'singgah' || statusRaw?.toLowerCase() === 'kunjungan') status = 'Visiting';

    // Map payment status Air
    let paymentStatusAir: PaymentStatus | undefined = undefined;
    if (paymentStatusAirRaw?.toLowerCase() === 'lunas' || paymentStatusAirRaw?.toLowerCase() === 'paid') paymentStatusAir = PaymentStatus.PAID;
    else if (paymentStatusAirRaw?.toLowerCase() === 'belum lunas' || paymentStatusAirRaw?.toLowerCase() === 'pending') paymentStatusAir = PaymentStatus.PENDING;

    // Map payment status Sampah
    let paymentStatusSampah: PaymentStatus | undefined = undefined;
    if (paymentStatusSampahRaw?.toLowerCase() === 'lunas' || paymentStatusSampahRaw?.toLowerCase() === 'paid') paymentStatusSampah = PaymentStatus.PAID;
    else if (paymentStatusSampahRaw?.toLowerCase() === 'belum lunas' || paymentStatusSampahRaw?.toLowerCase() === 'pending') paymentStatusSampah = PaymentStatus.PENDING;

    // Map residence type
    let residenceType: 'Tetap' | 'Sewa' | 'Rumah Keluarga' | undefined = undefined;
    if (residenceTypeRaw?.toLowerCase() === 'tetap') residenceType = 'Tetap';
    else if (residenceTypeRaw?.toLowerCase() === 'kontrak' || residenceTypeRaw?.toLowerCase() === 'sewa' || residenceTypeRaw?.toLowerCase() === 'kost') residenceType = 'Sewa';
    else if (residenceTypeRaw?.toLowerCase() === 'keluarga' || residenceTypeRaw?.toLowerCase() === 'rumah keluarga') residenceType = 'Rumah Keluarga';

    const ktpStatusRaw = row.getCell(getColIndex('STATUS KESESUAIAN KTP', 0)).text?.trim() || undefined;
    const addressKtp = row.getCell(getColIndex('ALAMAT SESUAI KTP', 0)).text?.trim() || undefined;
    let ktpStatus: 'Sesuai Domisili' | 'Luar Wilayah (Belum Mutasi)' | undefined = undefined;
    if (ktpStatusRaw?.toLowerCase().includes('sesuai')) ktpStatus = 'Sesuai Domisili';
    else if (ktpStatusRaw?.toLowerCase().includes('luar') || ktpStatusRaw?.toLowerCase().includes('mutasi')) ktpStatus = 'Luar Wilayah (Belum Mutasi)';

    data.push({
      block,
      number,
      headOfFamily,
      ...(gender !== undefined && { gender }),
      ...(birthDate !== undefined && { birthDate }),
      ...(religion !== undefined && { religion }),
      ...(ownerName !== undefined && { ownerName }),
      ...(ownerPhone !== undefined && { ownerPhone }),
      ...(phone !== undefined && { phone }),
      ...(status !== undefined && { status }),
      ...(occupantsRaw !== null && occupantsRaw !== undefined && occupantsRaw !== '' && { occupants: Number(occupantsRaw) }),
      ...(residenceType !== undefined && { residenceType }),
      ...(education !== undefined && { education }),
      ...(jobCategory !== undefined && { jobCategory }),
      ...(ktpStatus !== undefined && { ktpStatus }),
      ...(addressKtp !== undefined && { addressKtp }),
      ...(vehicleCountRaw !== null && vehicleCountRaw !== undefined && vehicleCountRaw !== '' 
        ? { vehicleCount: Number(vehicleCountRaw) } 
        : (twoWheelCountRaw !== undefined || fourWheelCountRaw !== undefined 
          ? { vehicleCount: Number(twoWheelCountRaw || 0) + Number(fourWheelCountRaw || 0) } 
          : {})),
      ...(twoWheelCountRaw !== null && twoWheelCountRaw !== undefined && twoWheelCountRaw !== '' && { twoWheelCount: Number(twoWheelCountRaw) }),
      ...(fourWheelCountRaw !== null && fourWheelCountRaw !== undefined && fourWheelCountRaw !== '' && { fourWheelCount: Number(fourWheelCountRaw) }),
      ...(pregnantCountRaw !== null && pregnantCountRaw !== undefined && pregnantCountRaw !== '' && { pregnantCount: Number(pregnantCountRaw) }),
      ...(babyCountRaw !== null && babyCountRaw !== undefined && babyCountRaw !== '' && { babyCount: Number(babyCountRaw) }),
      ...(toddlerCountRaw !== null && toddlerCountRaw !== undefined && toddlerCountRaw !== '' && { toddlerCount: Number(toddlerCountRaw) }),
      ...(teenagerCountRaw !== null && teenagerCountRaw !== undefined && teenagerCountRaw !== '' && { teenagerCount: Number(teenagerCountRaw) }),
      ...(adultCountRaw !== null && adultCountRaw !== undefined && adultCountRaw !== '' && { adultCount: Number(adultCountRaw) }),
      ...(elderlyCountRaw !== null && elderlyCountRaw !== undefined && elderlyCountRaw !== '' && { elderlyCount: Number(elderlyCountRaw) }),
      ...(childCountRaw !== null && childCountRaw !== undefined && childCountRaw !== '' && { childCount: Number(childCountRaw) }),
      ...(widowCountRaw !== null && widowCountRaw !== undefined && widowCountRaw !== '' && { widowCount: Number(widowCountRaw) }),
      ...(economicStatus !== undefined && { economicStatus: economicStatus as any }),
      ...(isBPNTRaw !== undefined && { isBPNT: isBPNTRaw.toLowerCase() === 'ya' }),
      ...(isDisabilityRaw !== undefined && { isDisability: isDisabilityRaw.toLowerCase() === 'ya' }),
      ...(disabilityCountRaw !== null && disabilityCountRaw !== undefined && disabilityCountRaw !== '' && { disabilityCount: Number(disabilityCountRaw) }),
      ...(isOrphanRaw !== undefined && { isOrphan: isOrphanRaw.toLowerCase() === 'ya' }),
      ...(orphanCountRaw !== null && orphanCountRaw !== undefined && orphanCountRaw !== '' && { orphanCount: Number(orphanCountRaw) }),
      ...(paymentStatusAir !== undefined && { paymentStatusAir }),
      ...(paymentStatusSampah !== undefined && { paymentStatusSampah }),
      ...(accessCode !== undefined && { accessCode })
    });
  });

  return data;
};


export const generatePopulationReportExcel = async (reportsInput: any | any[], logs: any[]) => {
  const workbook = new ExcelJS.Workbook();
  const reports = Array.isArray(reportsInput) ? reportsInput : [reportsInput];
  
  // SHEET 1: REKAPITULASI LAPORAN
  const reportSheet = workbook.addWorksheet('Rekapitulasi Laporan');
  
  // Style Header
  const headers = [
    { header: 'Periode', key: 'month' },
    { header: 'Tahun', key: 'year' },
    { header: 'Awal (Jiwa)', key: 'initialPopulation' },
    { header: 'Lahir', key: 'birthCount' },
    { header: 'Meninggal', key: 'deathCount' },
    { header: 'Masuk', key: 'newcomerCount' },
    { header: 'Keluar', key: 'movedOutCount' },
    { header: 'Akhir (Jiwa)', key: 'finalPopulation' },
    { header: 'Laki-laki', key: 'maleCount' },
    { header: 'Perempuan', key: 'femaleCount' },
    { header: 'Hamil', key: 'pregnantCount' },
    { header: 'Bayi/Balita', key: 'youngChildren' },
    { header: 'Anak', key: 'childCount' },
    { header: 'Remaja', key: 'teenagerCount' },
    { header: 'Dewasa', key: 'adultCount' },
    { header: 'Lansia', key: 'elderlyCount' },
    { header: 'Janda/Duda', key: 'widowCount' },
    { header: 'Disabilitas', key: 'disabilityCount' },
    { header: 'Yatim/Piatu', key: 'orphanCount' },
    { header: 'Musiman Total', key: 'seasonalCount' },
    { header: 'Musiman (L)', key: 'seasonalMaleCount' },
    { header: 'Musiman (P)', key: 'seasonalFemaleCount' },
  ];

  reportSheet.columns = headers.map(h => ({ ...h, width: 15 }));

  const headerRow = reportSheet.getRow(1);
  headerRow.height = 30;
  headerRow.eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
  });

  [...reports].sort((a, b) => (b.month || '').localeCompare(a.month || '')).forEach((r, i) => {
    const row = reportSheet.addRow({
      month: r.month,
      year: r.year,
      initialPopulation: r.initialPopulation,
      birthCount: r.birthCount,
      deathCount: r.deathCount,
      newcomerCount: r.newcomerCount,
      movedOutCount: r.movedOutCount,
      finalPopulation: r.initialPopulation + r.birthCount + r.newcomerCount - r.movedOutCount - (r.deathCount || 0),
      maleCount: r.maleCount,
      femaleCount: r.femaleCount,
      pregnantCount: r.pregnantCount,
      youngChildren: (r.babyCount || 0) + (r.toddlerCount || 0),
      childCount: r.childCount || 0,
      teenagerCount: r.teenagerCount || 0,
      adultCount: r.adultCount || 0,
      elderlyCount: r.elderlyCount,
      widowCount: r.widowCount || 0,
      disabilityCount: r.disabilityCount || 0,
      orphanCount: r.orphanCount || 0,
      seasonalCount: r.seasonalCount || 0,
      seasonalMaleCount: r.seasonalMaleCount || 0,
      seasonalFemaleCount: r.seasonalFemaleCount || 0
    });

    row.height = 25;
    row.eachCell(cell => {
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = { top: { style: 'thin', color: { argb: 'FFE2E8F0' } }, left: { style: 'thin', color: { argb: 'FFE2E8F0' } }, bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } }, right: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
    });

    if (i % 2 !== 0) {
      row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    }
  });

  reportSheet.views = [{ showGridLines: true, state: 'frozen', ySplit: 1 }];

  // SHEET 2: LOG MUTASI
  const logSheet = workbook.addWorksheet('Log Mutasi Penduduk');
  logSheet.views = [{ showGridLines: true }];
  logSheet.columns = [
    { header: 'TANGGAL', key: 'date', width: 15 },
    { header: 'TIPE MUTASI', key: 'type', width: 20 },
    { header: 'NAMA WARGA', key: 'name', width: 35 },
    { header: 'LOKASI (BLOK-NO)', key: 'houseId', width: 18 },
    { header: 'KETERANGAN', key: 'description', width: 45 },
    { header: 'JML KELUARGA', key: 'familyCount', width: 18 },
    { header: 'DETAIL INFORMASI', key: 'details', width: 50 },
  ];

  const logHeaderRow = logSheet.getRow(1);
  logHeaderRow.height = 32;
  logHeaderRow.eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBE123C' } }; // Rose-700
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
  });

  logs.sort((a, b) => b.date.localeCompare(a.date)).forEach((l, i) => {
    let detailsStr = '';
    if (l.type === 'Newcomer' && l.details) {
      detailsStr = `Asal: ${l.details.previousAddress || '-'}. Alasan: ${l.details.reasonForMoving || '-'}`;
    } else if (l.type === 'MovedOut' && l.details) {
      detailsStr = `Tujuan: ${l.details.newAddress || '-'}. Alasan: ${l.details.reasonForMoving || '-'}`;
    } else if (l.type === 'Birth' && l.details) {
      detailsStr = `Ayah: ${l.details.fatherName || '-'}. Ibu: ${l.details.motherName || '-'}`;
    } else if (l.type === 'Death' && l.details) {
      detailsStr = `Sebab: ${l.details.causeOfDeath || '-'}. Tempat: ${l.details.placeOfDeath || '-'}`;
    }

    logSheet.addRow({
      date: l.date,
      type: l.type === 'Newcomer' ? 'Pendatang' : l.type === 'MovedOut' ? 'Pindah Keluar' : l.type === 'Birth' ? 'Kelahiran' : 'Kematian',
      name: l.name,
      houseId: l.houseId,
      description: l.description,
      familyCount: l.details?.familyCount || 1,
      details: detailsStr
    });
  });

  // Generate and Save
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `Laporan_Mutasi_Kependudukan_${getExcelTenantMeta().rtLabel}_${new Date().toISOString().split('T')[0]}.xlsx`);
};


export const generateMutationReportExcel = async (logs: any[]) => {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(`Log Mutasi ${getExcelTenantMeta().rtLabel}`);

  worksheet.mergeCells('A1:G1');
  const titleCell = worksheet.getCell('A1');
  titleCell.value = `LAPORAN REKAPITULASI MUTASI KEPENDUDUKAN ${getExcelTenantMeta().fullTitle.toUpperCase()}`;
  titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FF1E293B' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };

  worksheet.addRow([]);

  worksheet.columns = [
    { header: 'No', key: 'no', width: 6 },
    { header: 'Tanggal', key: 'date', width: 14 },
    { header: 'Jenis Peristiwa', key: 'type', width: 18 },
    { header: 'Nama Warga', key: 'name', width: 26 },
    { header: 'ID Rumah / Kavling', key: 'houseId', width: 18 },
    { header: 'Keterangan Mutasi', key: 'description', width: 35 },
    { header: 'Status Verifikasi', key: 'status', width: 18 }
  ];

  const headerRow = worksheet.getRow(3);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  logs.forEach((log, index) => {
    const typeLabel = log.type === 'Newcomer' ? 'Warga Baru' :
                      log.type === 'MovedOut' ? 'Pindah Keluar' :
                      log.type === 'Birth' ? 'Kelahiran' : 'Kematian';

    const row = worksheet.addRow({
      no: index + 1,
      date: log.date,
      type: typeLabel,
      name: log.name || '-',
      houseId: log.houseId || '-',
      description: log.description || '-',
      status: log.verificationStatus || 'Approved'
    });

    row.eachCell((cell) => {
      cell.font = { name: 'Arial', size: 9 };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `Log_Mutasi_Kependudukan_${getExcelTenantMeta().rtLabel}_${new Date().toISOString().split('T')[0]}.xlsx`);
};


export const generateGuestReportExcel = async (guests: any[]) => {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(`Laporan Tamu ${getExcelTenantMeta().rtLabel}`);

  worksheet.mergeCells('A1:G1');
  const titleCell = worksheet.getCell('A1');
  titleCell.value = `LAPORAN WAJIB LAPOR TAMU 24 JAM ${getExcelTenantMeta().fullTitle.toUpperCase()}`;
  titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FF1E293B' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };

  worksheet.addRow([]);

  worksheet.columns = [
    { header: 'No', key: 'no', width: 6 },
    { header: 'Tgl Kedatangan', key: 'arrivalDate', width: 16 },
    { header: 'Nama Tamu', key: 'guestName', width: 25 },
    { header: 'No. HP Tamu', key: 'phone', width: 16 },
    { header: 'Tuan Rumah / Kavling', key: 'residentName', width: 25 },
    { header: 'Lama Menginap', key: 'stayDuration', width: 16 },
    { header: 'Status Tamu', key: 'status', width: 16 }
  ];

  const headerRow = worksheet.getRow(3);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE11D48' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  guests.forEach((g, index) => {
    const row = worksheet.addRow({
      no: index + 1,
      arrivalDate: g.arrivalDate || '-',
      guestName: g.guestName || '-',
      phone: g.phone || '-',
      residentName: `${g.residentName || '-'} (${g.residentHouseId || '-'})`,
      stayDuration: g.stayDuration || '-',
      status: g.status === 'Active' ? 'Sedang Menginap' : 'Sudah Pulang'
    });

    row.eachCell((cell) => {
      cell.font = { name: 'Arial', size: 9 };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `Laporan_Tamu_${getExcelTenantMeta().rtLabel}_${new Date().toISOString().split('T')[0]}.xlsx`);
};

