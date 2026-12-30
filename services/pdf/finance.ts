import { jsPDF } from "jspdf";
import autoTable from 'jspdf-autotable';
import QRCode from "qrcode";
import { toast } from "sonner";
import { LetterRequest, PdfConfig, House, PaymentStatus, Report, PopulationReport, OfficialLetter, CashFlow, PopulationChangeLog, Official, MonthlyActivityReport, AnnualLPJReport, SocialAidItem, SocialAidRecipient } from "../../types";
import { DEFAULT_PDF_CONFIG } from "../../constants";
import { getActivePdfConfig } from "../tenantService";
import { isMonthMatch, getIndonesianMonthYear } from "../../src/utils/dateUtils";
import { naturalSortBlockAndNumber, getDriveId, convertToDirectLink, getDriveThumbnail } from "../../src/utils/driveAndSortUtils";
import { getImageData, drawStandardKopSuratSync, drawStandardKopSurat } from "./shared";

export const generateIuranReceiptPDF = async (payment: any, customConfig?: PdfConfig) => {
    const config = customConfig || getActivePdfConfig();
    const doc = new jsPDF({ 
        orientation: "portrait", 
        unit: "mm", 
        format: "a5",
        compress: true 
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const centerX = pageWidth / 2;
    const margin = 10;

    // Fetch Logo once
    let logoData = '';
    try {
        logoData = await getImageData(config.logo);
    } catch (e) { console.error(e); }

    // Header / Kop Surat Mini
    if (logoData) {
        doc.addImage(logoData, 'PNG', 10, 10, 15, 20);
    }

    doc.setFont("times", "bold");
    doc.setFontSize(12);
    doc.text(`PENGURUS ${config.rtName}`, centerX + 5, 15, { align: "center" });
    doc.setFontSize(8);
    doc.setFont("times", "normal");
    doc.text(config.rtAddress, centerX + 5, 20, { align: "center" });
    doc.setLineWidth(0.5);
    doc.line(margin, 25, pageWidth - margin, 25);

    // Title
    doc.setFont("times", "bold");
    doc.setFontSize(14);
    doc.text("KWITANSI PEMBAYARAN IURAN", centerX, 35, { align: "center" });
    
    doc.setFontSize(9);
    doc.setFont("times", "normal");
    doc.text(`No. Ref: ${payment.id.substring(0, 8).toUpperCase()}`, pageWidth - margin - 5, 42, { align: "right" });

    // Content Table-like structure
    let y = 52;
    const drawRow = (label: string, value: string) => {
        doc.setFont("times", "bold");
        doc.text(label, margin + 5, y);
        doc.text(":", margin + 40, y);
        doc.setFont("times", "normal");
        doc.text(value, margin + 43, y);
        y += 8;
    };

    drawRow("Telah Terima Dari", payment.headOfFamily);
    drawRow("Alamat / Rumah", `Blok ${payment.block} No. ${payment.number}`);
    drawRow("Untuk Pembayaran", `Iuran ${payment.type === 'Both' ? 'Air & Sampah' : payment.type}`);
    drawRow("Periode Bulan", payment.month);
    drawRow("Tanggal Bayar", new Date(payment.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }));

    y += 5;
    // Amount Box
    doc.setFillColor(245, 245, 245);
    doc.rect(margin + 5, y, pageWidth - (margin * 2) - 10, 12, 'F');
    doc.setFont("times", "bold");
    doc.setFontSize(12);
    doc.text(`TERBILANG: Rp ${payment.amount.toLocaleString()},-`, margin + 10, y + 8);

    // Signature
    y += 20;
    const signX = pageWidth - 45;
    doc.setFontSize(9);
    doc.setFont("times", "normal");
    doc.text(`Palu, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, signX, y, { align: "center" });
    doc.text("Penerima / Bendahara,", signX, y + 5, { align: "center" });
    
    const signSpaceY = y + 7;
    y += 25;
    doc.setFont("times", "bold");
    doc.text(config.rtChairman, signX, y, { align: "center" });
    doc.line(signX - 15, y + 1, signX + 15, y + 1);

    // Add Signature then Stamp (Stamp on top)
    try {
        if (config.signature) {
            const signImg = await getImageData(config.signature);
            if (signImg) doc.addImage(signImg, 'PNG', signX - 15, signSpaceY + 2, 30, 20);
        }
        if (config.stamp) {
            const stampImg = await getImageData(config.stamp);
            if (stampImg) doc.addImage(stampImg, 'PNG', signX - 25, signSpaceY - 2, 22, 22);
        }
    } catch (e) { console.error(e); }

    // Footer
    doc.setFontSize(7);
    doc.setFont("times", "italic");
    doc.setTextColor(150);
    doc.text("* Bukti pembayaran ini sah dan diterbitkan secara digital melalui SiTeras.", margin + 5, pageHeight - 10);

    doc.save(`Kwitansi_Iuran_${payment.headOfFamily}_${payment.month.replace(/\s+/g, '_')}.pdf`);
};


export const generateCashFlowReportPDF = async (cashFlow: any[], month: string, customConfig?: PdfConfig) => {
    const config = customConfig || getActivePdfConfig();
    const doc = new jsPDF({ 
        orientation: "portrait", 
        unit: "mm", 
        format: "a4",
        compress: true 
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;
    const contentWidth = pageWidth - (margin * 2);
    const centerX = pageWidth / 2;

    // --- Professional Header (Kop Surat) ---
    try {
        const logoData = await getImageData(config.logo);
        if (logoData) {
            doc.addImage(logoData, 'PNG', 20, 10, 22, 28);
        }
    } catch (e) {}

    doc.setFont("times", "normal"); 
    doc.setFontSize(14);
    doc.text(`PEMERINTAH KOTA ${config.kota || 'PALU'}`, centerX, 14, { align: "center" });
    doc.text(`KECAMATAN ${config.kecamatan || 'MANTIKULORE'}`, centerX, 20, { align: "center" });
    doc.text(`KELURAHAN ${config.kelurahan || 'TONDO'}`, centerX, 26, { align: "center" });
    doc.text(`PENGURUS ${config.rtName}`, centerX, 32, { align: "center" });
    doc.setFontSize(11);
    doc.text(`Alamat : ${config.rtAddress}`, centerX, 38, { align: "center" });

    doc.setLineWidth(1.0);
    doc.line(20, 42, 190, 42);
    doc.setLineWidth(0.3);
    doc.line(20, 43, 190, 43);

    // --- Title ---
    doc.setFont("times", "bold");
    doc.setFontSize(12);
    doc.text("LAPORAN REALISASI KAS BULANAN", centerX, 52, { align: "center" });
    doc.setFont("times", "normal");
    doc.text(`Periode: ${month}`, centerX, 58, { align: "center" });

    // Filter data for the selected month
    const filteredData = cashFlow.filter(cf => {
        const cfDate = new Date(cf.date);
        const cfMonth = cfDate.toLocaleString('id-ID', { month: 'long', year: 'numeric' });
        return cfMonth === month;
    }).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const totalIncome = filteredData.filter(cf => cf.type === 'Income').reduce((acc, cf) => acc + cf.amount, 0);
    const totalExpense = filteredData.filter(cf => cf.type === 'Expense').reduce((acc, cf) => acc + cf.amount, 0);
    const balance = totalIncome - totalExpense;

    let y = 70;
    const rowHeight = 8;

    // --- Summary Section ---
    doc.setFont("times", "bold");
    doc.text("RINGKASAN KEUANGAN", margin, y);
    y += 8;
    
    const drawSummaryRow = (label: string, value: number, color?: [number, number, number]) => {
        doc.setFont("times", "normal");
        doc.text(label, margin + 5, y);
        if (color) doc.setTextColor(color[0], color[1], color[2]);
        doc.text(`Rp ${value.toLocaleString()}`, pageWidth - margin - 5, y, { align: "right" });
        doc.setTextColor(0);
        doc.line(margin + 5, y + 2, pageWidth - margin - 5, y + 2);
        y += rowHeight;
    };

    drawSummaryRow("Total Pemasukan (+)", totalIncome, [16, 185, 129]);
    drawSummaryRow("Total Pengeluaran (-)", totalExpense, [239, 68, 68]);
    doc.setFont("times", "bold");
    drawSummaryRow("SALDO PERIODE INI", balance, balance >= 0 ? [79, 70, 229] : [239, 68, 68]);

    y += 10;

    // --- Transaction Table ---
    doc.setFont("times", "bold");
    doc.text("RINCIAN TRANSAKSI", margin, y);
    y += 8;

    const cols = [
        { header: "Tgl", width: 18, x: margin },
        { header: "Keterangan", width: 64, x: margin + 18 },
        { header: "Kategori", width: 28, x: margin + 82 },
        { header: "Pemasukan", width: 30, x: margin + 110 },
        { header: "Pengeluaran", width: 30, x: margin + 140 },
    ];

    // Table Header
    doc.setFillColor(240, 240, 240);
    doc.rect(margin, y - 5, contentWidth, 7, 'F');
    doc.setFontSize(9);
    cols.forEach(col => {
        const align = (col.header === "Pemasukan" || col.header === "Pengeluaran") ? "right" : "left";
        const xPos = align === "right" ? col.x + col.width - 2 : col.x + 2;
        doc.text(col.header, xPos, y, { align });
    });
    doc.line(margin, y + 2, pageWidth - margin, y + 2);
    y += 7;

    doc.setFont("times", "normal");
    filteredData.forEach(cf => {
        if (y > pageHeight - 40) {
            doc.addPage();
            y = 30;
        }
        const date = new Date(cf.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
        doc.text(date, cols[0].x + 2, y);
        
        const desc = doc.splitTextToSize(cf.description, cols[1].width - 4);
        doc.text(desc, cols[1].x + 2, y);
        
        const categoryVal = cf.category || '-';
        let truncatedCategory = categoryVal;
        if (doc.getTextWidth(categoryVal) > cols[2].width - 4) {
            truncatedCategory = doc.splitTextToSize(categoryVal, cols[2].width - 5)[0];
            if (categoryVal.length > truncatedCategory.length) {
                truncatedCategory = truncatedCategory.substring(0, Math.max(2, truncatedCategory.length - 2)) + "..";
            }
        }
        doc.text(truncatedCategory, cols[2].x + 2, y);
        
        if (cf.type === 'Income') {
            doc.text(cf.amount.toLocaleString('id-ID'), cols[3].x + cols[3].width - 2, y, { align: "right" });
        } else {
            doc.text("-", cols[3].x + (cols[3].width / 2), y, { align: "center" });
        }
        
        if (cf.type === 'Expense') {
            doc.text(cf.amount.toLocaleString('id-ID'), cols[4].x + cols[4].width - 2, y, { align: "right" });
        } else {
            doc.text("-", cols[4].x + (cols[4].width / 2), y, { align: "center" });
        }

        const rowLines = desc.length;
        y += (rowLines * 5) + 2;
        doc.setDrawColor(240);
        doc.line(margin, y - 2, pageWidth - margin, y - 2);
        doc.setDrawColor(0);
    });

    // --- Signature ---
    y += 15;
    if (y > pageHeight - 60) { doc.addPage(); y = 30; }
    const signX = pageWidth - 60;
    const dateString = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    doc.setFontSize(11);
    doc.text(`Palu, ${dateString}`, signX, y, { align: "center" });
    doc.text(`Ketua ${config.rtName}`, signX, y + 6, { align: "center" });
    
    const signSpaceY = y + 8;
    doc.setFont("times", "bold");
    doc.text(config.rtChairman, signX, y + 35, { align: "center" });
    doc.line(signX - 20, y + 36, signX + 20, y + 36);

    // Add Signature then Stamp (Stamp on top)
    try {
        if (config.signature) {
            const signImg = await getImageData(config.signature);
            if (signImg) doc.addImage(signImg, 'PNG', signX - 15, signSpaceY + 2, 30, 20);
        }
        if (config.stamp) {
            const stampImg = await getImageData(config.stamp);
            if (stampImg) doc.addImage(stampImg, 'PNG', signX - 25, signSpaceY, 25, 25);
        }
    } catch (e) {}

    doc.save(`Laporan_Keuangan_${month.replace(/\s+/g, '_')}.pdf`);
};


export const generateBillReportPDF = async (houses: House[], iuranPayments: any[], billType: 'Air' | 'Sampah', month?: string, customConfig?: PdfConfig) => {
    const config = customConfig || getActivePdfConfig();
    
    const doc = new jsPDF({ 
        orientation: "portrait", 
        unit: "mm", 
        format: "a4",
        compress: true 
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;
    const contentWidth = pageWidth - (margin * 2);
    const centerX = pageWidth / 2;

    const currentMonth = month || getIndonesianMonthYear(new Date());

    // Helper to check payment status consistently with FinancialContext
    const checkIsPaid = (house: House) => {
        const payment = iuranPayments.find(p => {
            const idMatch = String(p.houseId) === String(house.id) || 
                            String(p.houseId) === `${house.block}-${house.number}` ||
                            (p.block === house.block && p.number === house.number);
            return idMatch && isMonthMatch(p.month, currentMonth) && (p.type === billType || p.type === 'Both');
        });
        
        if (payment) return true;
        
        // Fallback to house record if month matches current real-world month
        const realCurrentMonth = getIndonesianMonthYear(new Date());
        if (isMonthMatch(currentMonth, realCurrentMonth)) {
            const status = billType === 'Air' ? house.paymentStatusAir : house.paymentStatusSampah;
            return status === PaymentStatus.PAID;
        }
        
        return false;
    };

    const filteredHouses = houses.filter(h => h.status === 'Occupied');
    const sortedHouses = [...filteredHouses].sort((a, b) => naturalSortBlockAndNumber(a.block, a.number, b.block, b.number));

    const totalResidents = filteredHouses.length;
    const paidCount = filteredHouses.filter(h => checkIsPaid(h)).length;
    const unpaidCount = totalResidents - paidCount;

    // Fetch Logo
    let logoData = '';
    try {
        logoData = await getImageData(config.logo);
    } catch (e) {}

    const drawHeader = (isFirstPage = false) => {
        if (isFirstPage) {
            if (logoData) {
                doc.addImage(logoData, 'PNG', 20, 10, 22, 28);
            }

            doc.setFont("times", "normal");
            doc.setFontSize(14);
            doc.text(`PEMERINTAH KOTA ${config.kota || 'PALU'}`, centerX, 14, { align: "center" });
            doc.text(`KECAMATAN ${config.kecamatan || 'MANTIKULORE'}`, centerX, 20, { align: "center" });
            doc.text(`KELURAHAN ${config.kelurahan || 'TONDO'}`, centerX, 26, { align: "center" });
            doc.text(`PENGURUS ${config.rtName}`, centerX, 32, { align: "center" });

            doc.setFontSize(11);
            doc.text(`Alamat : ${config.rtAddress}`, centerX, 38, { align: "center" });

            doc.setLineWidth(1.0);
            doc.line(margin, 42, pageWidth - margin, 42);
            doc.setLineWidth(0.3);
            doc.line(margin, 43, pageWidth - margin, 43);

            doc.setFont("times", "bold");
            doc.setFontSize(12);
            doc.text(`DAFTAR PEMBAYARAN IURAN ${billType.toUpperCase()} - ${currentMonth.toUpperCase()}`, centerX, 55, { align: "center" });
            
            doc.setFontSize(9);
            doc.setTextColor(0, 0, 0); 
            doc.text(`TOTAL WARGA: ${totalResidents}`, margin + 5, 75);
            
            doc.setTextColor(0, 128, 0);
            doc.text(`LUNAS: ${paidCount}`, margin + (contentWidth / 2), 75, { align: "center" });
            
            doc.setTextColor(200, 0, 0);
            doc.text(`BELUM LUNAS: ${unpaidCount}`, pageWidth - margin - 5, 75, { align: "right" });
            
            doc.setDrawColor(200, 200, 200);
            doc.setLineWidth(0.2);
            doc.line(margin, 78, pageWidth - margin, 78);
            
            doc.setTextColor(0, 0, 0);
        } else {
            doc.setFont("times", "bold");
            doc.setFontSize(9);
            doc.setTextColor(100, 116, 139);
            doc.text(`PENGURUS ${config.rtName} | LAPORAN IURAN ${billType.toUpperCase()} - ${currentMonth.toUpperCase()} (Lanjutan)`, margin, 12);
            doc.setTextColor(0);
            doc.setLineWidth(0.2);
            doc.line(margin, 14, pageWidth - margin, 14);
        }
    };

    drawHeader(true);
    let y = 92;

    const colWidths = [8, 18, 69, 35, 40]; 
    const headers = ["NO", "UNIT/BLOK", "NAMA KEPALA KELUARGA (PENGHUNI)", "STATUS", "KETERANGAN"];
    
    const drawTableHeaders = (startY: number) => {
        doc.setFillColor(40, 40, 40);
        doc.rect(margin, startY - 6, contentWidth, 9, 'F');
        
        doc.setFont("times", "bold");
        doc.setFontSize(9);
        doc.setTextColor(255, 255, 255);
        let curX = margin;
        headers.forEach((h, i) => {
            const align = (i === 0 || i === 1 || i === 3) ? "center" : "left";
            const xPos = align === "center" ? curX + (colWidths[i] / 2) : curX + 3;
            doc.text(h, xPos, startY, { align });
            curX += colWidths[i];
        });
    };

    drawTableHeaders(y);
    y += 9;

    doc.setFont("times", "normal");
    doc.setFontSize(9);
    doc.setTextColor(0, 0, 0);

    let currentBlock = "";

    sortedHouses.forEach((house, index) => {
        const houseBlock = (house.block || '').toString().toUpperCase();
        if (houseBlock !== currentBlock) {
            currentBlock = houseBlock;
            if (y > 270) {
                doc.addPage();
                drawHeader(false);
                y = 22;
                drawTableHeaders(y);
                y += 9;
            }
            doc.setFillColor(240, 240, 240);
            doc.rect(margin, y - 6, contentWidth, 8, 'F');
            doc.setFont("times", "bold");
            doc.text(`BLOK ${houseBlock}`, margin + 5, y);
            doc.setFont("times", "normal");
            y += 8;
        }

        if (y > 275) {
            doc.addPage();
            drawHeader(false);
            y = 22;
            drawTableHeaders(y);
            y += 9;
            doc.setFont("times", "normal");
            doc.setFontSize(9);
        }

        let curX = margin;
        doc.text((index + 1).toString(), curX + (colWidths[0] / 2), y, { align: "center" });
        curX += colWidths[0];
        doc.text(`${house.block}-${house.number}`, curX + (colWidths[1] / 2), y, { align: "center" });
        curX += colWidths[1];
        const name = house.headOfFamily?.toUpperCase() || "-";
        let truncatedName = name;
        if (doc.getTextWidth(name) > colWidths[2] - 4) {
            truncatedName = doc.splitTextToSize(name, colWidths[2] - 5)[0];
            if (name.length > truncatedName.length) {
                truncatedName = truncatedName.substring(0, Math.max(2, truncatedName.length - 2)) + "..";
            }
        }
        doc.text(truncatedName, curX + 3, y);
        curX += colWidths[2];

        const isPaid = checkIsPaid(house);
        if (isPaid) {
            doc.setTextColor(0, 128, 0);
            doc.setFont("times", "bold");
        } else {
            doc.setTextColor(200, 0, 0);
        }
        doc.text(isPaid ? "LUNAS" : "PENDING", curX + (colWidths[3] / 2), y, { align: "center" });
        doc.setTextColor(0, 0, 0);
        doc.setFont("times", "normal");
        curX += colWidths[3];

        doc.setDrawColor(240, 240, 240);
        doc.line(margin, y + 2, pageWidth - margin, y + 2);
        y += 8;
    });

    const dateString = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    if (y > 240) {
        doc.addPage();
        y = 30;
    } else {
        y += 15;
    }

    const signX = pageWidth - 60;
    doc.setFontSize(11);
    doc.text(`Palu, ${dateString}`, signX, y, { align: "center" });
    y += 6;
    doc.text(`Ketua ${config.rtName}`, signX, y, { align: "center" });
    const signSpaceY = y + 2;
    y += 25;
    doc.setFont("times", "bold");
    doc.text(config.rtChairman, signX, y, { align: "center" });
    const chairmanWidth = doc.getTextWidth(config.rtChairman);
    doc.line(signX - (chairmanWidth / 2), y + 1.5, signX + (chairmanWidth / 2), y + 1.5);

    try {
        if (config.signature) {
            const signImg = await getImageData(config.signature);
            if (signImg) doc.addImage(signImg, 'PNG', signX - 15, signSpaceY + 2, 30, 20);
        }
        if (config.stamp) {
            const stampImg = await getImageData(config.stamp);
            if (stampImg) doc.addImage(stampImg, 'PNG', signX - 25, signSpaceY - 2, 22, 22);
        }
    } catch (e) {}

    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setFont("times", "italic");
        doc.setTextColor(150, 150, 150);
        doc.text(`Halaman ${i} dari ${totalPages} - Laporan Iuran ${billType} ${month || ''}`, centerX, pageHeight - 10, { align: "center" });
    }

    doc.save(`Laporan_Iuran_${billType}_${new Date().toISOString().split('T')[0]}.pdf`);
};


// --- E-KWITANSI DIGITAL RESMI PEMBAYARAN KAS RT 02 (A5) ---
export const generateDigitalReceiptPDF = async (
  receiptData: {
    invoiceNo: string;
    residentName: string;
    houseId: string;
    amount: number;
    paymentType: string;
    date: string;
    paymentMethod: string;
    notes?: string;
  },
  config: PdfConfig
) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a5'
  });

  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;
  const margin = 12;
  const contentWidth = pageWidth - (margin * 2);

  // Border & Ambient Frame
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.roundedRect(margin, margin, contentWidth, pageHeight - (margin * 2), 4, 4);

  // Header Box
  doc.setFillColor(30, 41, 59);
  doc.rect(margin, margin, contentWidth, 22, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("KAS TERAS WARGA RT 02 / RW 020", pageWidth / 2, margin + 8, { align: "center" });
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text("Huntap Tondo 2, Kel. Tondo, Kec. Mantikulore, Kota Palu, Sulawesi Tengah", pageWidth / 2, margin + 13, { align: "center" });
  doc.setFontSize(7.5);
  doc.text("BUKTI PEMBAYARAN IURAN & KWITANSI ELEKTRONIK RESMI", pageWidth / 2, margin + 18, { align: "center" });

  let y = margin + 32;

  // Title Box
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("KWITANSI PEMBAYARAN", pageWidth / 2, y, { align: "center" });
  y += 5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Nomor Transaksi: ${receiptData.invoiceNo}`, pageWidth / 2, y, { align: "center" });
  y += 8;

  // Details Table Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin + 4, y, contentWidth - 8, 48, 3, 3, 'FD');

  const labelX = margin + 8;
  const valX = margin + 45;
  let rowY = y + 7;

  const rows = [
    { label: "Telah Terima Dari", val: `: ${receiptData.residentName}` },
    { label: "Kavling / Unit", val: `: Blok ${receiptData.houseId}` },
    { label: "Jenis Iuran", val: `: ${receiptData.paymentType}` },
    { label: "Metode Bayar", val: `: ${receiptData.paymentMethod} (QRIS / Kas Bank)` },
    { label: "Waktu Transaksi", val: `: ${receiptData.date}` },
    { label: "Status Verifikasi", val: `: LUNAS & TERCATAT DI BUKU KAS RT` },
  ];

  rows.forEach((r, idx) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(r.label, labelX, rowY);

    doc.setFont("helvetica", idx === 5 ? "bold" : "normal");
    doc.setTextColor(idx === 5 ? 16 : 15, idx === 5 ? 185 : 23, idx === 5 ? 129 : 42);
    doc.text(r.val, valX, rowY);
    rowY += 6.5;
  });

  y += 56;

  // Nominal Box
  doc.setFillColor(238, 242, 255);
  doc.setDrawColor(199, 210, 254);
  doc.roundedRect(margin + 4, y, contentWidth - 8, 16, 3, 3, 'FD');

  doc.setTextColor(67, 56, 202);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("JUMLAH TERBILANG:", margin + 8, y + 6);
  doc.setFontSize(12);
  doc.text(`Rp ${receiptData.amount.toLocaleString('id-ID')},-`, margin + 8, y + 12);

  y += 24;

  // Signature / Verification Stamps
  const sigY = y + 4;
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 116, 139);
  doc.text(`Kota Palu, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, contentWidth - 25, sigY);
  doc.text("Bendahara Kas RT 02,", contentWidth - 25, sigY + 4);

  // Digital Seal Circle
  doc.setDrawColor(79, 70, 229);
  doc.circle(contentWidth - 25, sigY + 16, 9);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6);
  doc.setTextColor(79, 70, 229);
  doc.text("KAS RT 02", contentWidth - 25, sigY + 15, { align: "center" });
  doc.text("VERIFIED", contentWidth - 25, sigY + 18, { align: "center" });

  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 23, 42);
  doc.text(config.rtTreasurer || "BENDAHARA RT 02", contentWidth - 25, sigY + 28, { align: "center" });

  // Security Verification Notice
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "italic");
  doc.setTextColor(148, 163, 184);
  doc.text("Dokumen ini diterbitkan secara elektronik oleh Sistem Teras Warga RT 02 dan sah tanpa tanda tangan basah.", margin + 4, pageHeight - margin - 4);

  doc.save(`Kwitansi_Kas_RT02_${receiptData.invoiceNo}.pdf`);
  toast.success(`E-Kwitansi Resmi Kas RT (${receiptData.invoiceNo}) berhasil diunduh!`);
};


// ==========================================
// DOKUMEN PERMOHONAN KOLEKTIF PEMASANGAN & PENGGANTIAN METERAN PDAM KOTA PALU
// ==========================================
export const generatePDAMInstallationReportPDF = async (
  houses: House[],
  filterType: 'Semua' | 'Belum Terpasang' | 'Dalam Proses Pengajuan' | 'Hilang' | 'Belum Terpasang & Hilang' = 'Belum Terpasang',
  customConfig?: PdfConfig
) => {
  const config = customConfig || getActivePdfConfig();
  const isLostOnly = filterType === 'Hilang';
  const isCombined = filterType === 'Belum Terpasang & Hilang';

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  let y = margin;

  // Filter target houses and sort naturally from C5, C7, C8... by house number
  const targetHouses = houses
    .filter(h => {
      const status = h.pdamStatus || 'Terpasang';
      if (filterType === 'Belum Terpasang') return status === 'Belum Terpasang';
      if (filterType === 'Dalam Proses Pengajuan') return status === 'Dalam Proses Pengajuan';
      if (filterType === 'Hilang') return status === 'Hilang';
      if (filterType === 'Belum Terpasang & Hilang') return status === 'Belum Terpasang' || status === 'Hilang';
      return true;
    })
    .sort((a, b) => {
      const blockComp = (a.block || '').localeCompare(b.block || '', undefined, { numeric: true, sensitivity: 'base' });
      if (blockComp !== 0) return blockComp;
      return (a.number || '').localeCompare(b.number || '', undefined, { numeric: true, sensitivity: 'base' });
    });

  // 1. Kop Surat Resmi RT 02
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text((config.kopLine1 || "RUKUN TETANGGA 02 / RUKUN WARGA 020").toUpperCase(), pageWidth / 2, y + 2, { align: "center" });

  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.text((config.kopLine2 || "PERUMAHAN HUNTAP TONDO 2 KOTA PALU").toUpperCase(), pageWidth / 2, y + 7, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(config.kopLine3 || "Kelurahan Tondo, Kecamatan Mantikulore, Kota Palu, Sulawesi Tengah 94119", pageWidth / 2, y + 12, { align: "center" });
  doc.text("Email: rt02rw020.huntaptondo2@gmail.com | Kanal Resmi Warga: Teras Warga RT 02", pageWidth / 2, y + 16, { align: "center" });

  // Double Line Separator
  y += 19;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.8);
  doc.line(margin, y, pageWidth - margin, y);
  doc.setLineWidth(0.3);
  doc.line(margin, y + 1.2, pageWidth - margin, y + 1.2);

  y += 8;

  // 2. Metadata Surat Dinas
  const romanMonths = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
  const currentMonthRoman = romanMonths[new Date().getMonth()];
  const currentYear = new Date().getFullYear();
  const letterCode = isLostOnly ? 'HILANG' : 'PDAM';
  const letterNo = `048/RT-02/TONDO-II/${letterCode}/${currentMonthRoman}/${currentYear}`;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);

  const subjectText = isLostOnly
    ? 'Laporan Kehilangan & Permohonan Penggantian Unit Meteran Air PDAM'
    : isCombined
    ? 'Permohonan Pemasangan Baru & Penggantian Unit Meteran Air PDAM'
    : 'Permohonan Pemasangan Baru Unit Meteran Air PDAM';

  doc.text(`Nomor     : ${letterNo}`, margin, y);
  doc.text(`Lampiran  : 1 (Satu) Berkas Rekapitulasi`, margin, y + 4.5);
  doc.text(`Perihal     : ${subjectText}`, margin, y + 9);

  const dateStr = `Palu, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`;
  doc.text(dateStr, pageWidth - margin, y, { align: "right" });

  y += 16;

  // Kepada Yth
  doc.setFont("helvetica", "bold");
  doc.text("Kepada Yth.", margin, y);
  doc.setFont("helvetica", "normal");
  doc.text("Direktur Utama / Bagian Hubungan Langganan & Penertiban", margin, y + 4.5);
  doc.text("Perumda Air Minum (PDAM) Kota Palu", margin, y + 9);
  doc.text("di Tempat", margin, y + 13.5);

  y += 20;

  // Paragraf Pengantar
  doc.text("Dengan hormat,", margin, y);
  y += 4.5;
  const introText = isLostOnly
    ? `Sehubungan dengan adanya laporan warga terkait kehilangan fisik unit meteran air PDAM di lingkungan Perumahan Huntap Tondo 2, kami selaku Pengurus RT 002 / RW 020 Kelurahan Tondo menyampaikan laporan kehilangan resmi sekaligus memohon penerbitan unit pengganti serta survei teknis lapangan. Hal ini demi ketertiban administrasi langganan dan mencegah kebocoran air tanpa meteran serta menghindari beban estimasi tagihan bagi warga terdampak.`
    : isCombined
    ? `Sehubungan dengan pemenuhan sarana air bersih warga di Perumahan Huntap Tondo 2, kami selaku Pengurus RT 002 / RW 020 Kelurahan Tondo mengajukan permohonan kolektif bagi warga hunian yang belum terpasang meteran air maupun yang memerlukan penggantian unit akibat meteran hilang/raib.`
    : `Sehubungan dengan proses pemenuhan sarana air bersih dan penataan utilitas warga di Perumahan Huntap Tondo 2, kami selaku Pengurus RT 002 / RW 020 Kelurahan Tondo mengajukan permohonan pemasangan baru unit meteran air PDAM secara kolektif bagi warga hunian yang hingga saat ini belum terpasang meteran resmi.`;

  const splitIntro = doc.splitTextToSize(introText, pageWidth - (margin * 2));
  doc.text(splitIntro, margin, y);
  y += (splitIntro.length * 4.2) + 3;

  doc.text(`Adapun daftar rincian kepala keluarga dan lokasi hunian yang diajukan adalah sebagai berikut:`, margin, y);
  y += 5;

  // 3. Tabel Data Usulan Pemasangan / Penggantian
  if (isLostOnly) {
    const tableData = targetHouses.map((h, i) => [
      (i + 1).toString(),
      `Blok ${h.block}-${h.number}`,
      h.headOfFamily && h.headOfFamily !== '-' ? h.headOfFamily : (h.ownerName || 'Hunian Warga'),
      h.phone || '-',
      h.pdamMeterNumber || 'Tidak Tercatat',
      h.pdamLostDate || 'Sebelum 2026',
      h.pdamNotes || 'Stop kran pipa distribusi telah ditutup sementara'
    ]);

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['No', 'Blok/No', 'Kepala Keluarga', 'No. WhatsApp', 'No. Seri Lama', 'Tgl Hilang', 'Kronologi / Kondisi Pengamanan Pipa']],
      body: tableData.length > 0 ? tableData : [['-', '-', 'Tidak ada data meteran hilang', '-', '-', '-', '-']],
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 2,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        lineWidth: 0.2
      },
      headStyles: {
        fillColor: [190, 24, 93], // Rose/crimson theme for lost meters
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center'
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 8 },
        1: { halign: 'center', fontStyle: 'bold', cellWidth: 22 },
        2: { cellWidth: 40 },
        3: { cellWidth: 26, halign: 'center' },
        4: { cellWidth: 26, halign: 'center' },
        5: { cellWidth: 22, halign: 'center' },
        6: { cellWidth: 'auto' }
      }
    });
  } else {
    const tableData = targetHouses.map((h, i) => [
      (i + 1).toString(),
      `Blok ${h.block}-${h.number}`,
      h.headOfFamily && h.headOfFamily !== '-' ? h.headOfFamily : (h.ownerName || 'Hunian Warga'),
      h.nik ? h.nik : '-',
      h.phone || '-',
      h.residenceType || (h.status === 'Occupied' ? 'Dihuni Tetap' : h.status),
      h.pdamStatus || 'Belum Terpasang',
      h.pdamStatus === 'Hilang'
        ? `🚨 Meteran Hilang (Tgl: ${h.pdamLostDate || '-'}) - ${h.pdamNotes || 'Perlu ganti unit'}`
        : (h.pdamNotes || 'Menunggu sambungan meteran baru')
    ]);

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['No', 'Blok/No', 'Kepala Keluarga', 'NIK', 'No. WhatsApp', 'Kepenghunian', 'Status PDAM', 'Catatan / Kondisi Pipa']],
      body: tableData.length > 0 ? tableData : [['-', '-', 'Tidak ada data rumah pada kategori ini', '-', '-', '-', '-', '-']],
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 2,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        lineWidth: 0.2
      },
      headStyles: {
        fillColor: [30, 58, 138],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center'
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 8 },
        1: { halign: 'center', fontStyle: 'bold', cellWidth: 20 },
        2: { cellWidth: 38 },
        3: { cellWidth: 26, halign: 'center' },
        4: { cellWidth: 24, halign: 'center' },
        5: { cellWidth: 22, halign: 'center' },
        6: { halign: 'center', cellWidth: 22 },
        7: { cellWidth: 'auto' }
      }
    });
  }

  y = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 6 : y + 30;

  // 4. Catatan & Penutup
  if (y > pageHeight - 55) {
    doc.addPage();
    y = 25;
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);

  const countSummary = isLostOnly
    ? `Total Unit Meteran Hilang yang Diajukan Penggantian: ${targetHouses.length} Unit.`
    : `Total Hunian yang Diajukan: ${targetHouses.length} Rumah.`;

  doc.text(countSummary, margin, y);
  y += 4.5;
  const closingText = isLostOnly
    ? `Demikian laporan dan surat permohonan ini kami sampaikan. Kami sangat mengharapkan tindak lanjut cepat dari PDAM Kota Palu untuk pemasangan unit meteran pengganti serta penerbitan berita acara resmi demi perlindungan hak konsumen warga RT 02 Huntap Tondo 2. Atas perhatian dan kerjasamanya kami ucapkan terima kasih.`
    : `Demikian surat permohonan ini kami sampaikan, besar harapan kami pihak PDAM Kota Palu dapat segera menjadwalkan survei teknis dan realisasi pemasangan meteran demi ketertiban serta kenyamanan warga dalam mengakses air bersih. Atas perhatian dan kerjasamanya kami ucapkan terima kasih.`;

  const splitClosing = doc.splitTextToSize(closingText, pageWidth - (margin * 2));
  doc.text(splitClosing, margin, y);
  y += (splitClosing.length * 4.2) + 8;

  // 5. Kolom Tanda Tangan Pengurus (Ketua RT & Koordinator Utilitas/Air)
  if (y > pageHeight - 45) {
    doc.addPage();
    y = 25;
  }

  const sigColWidth = 65;
  const sigLeftX = margin + 10;
  const sigRightX = pageWidth - margin - sigColWidth;

  doc.setFontSize(8.5);
  doc.text("Pengelola Utilitas & Air Bersih,", sigLeftX, y);
  doc.text(`Ketua ${config.rtName || 'RT 002 / RW 020'},`, sigRightX, y);

  y += 20;
  doc.setFont("helvetica", "bold");
  doc.text(`SEKSI UTILITAS AIR ${config.rtName?.split('/')[0]?.trim() || 'RT 02'}`, sigLeftX, y);
  doc.text(config.rtLeader || config.rtChairman || "KETUA RT", sigRightX, y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text("Huntap Tondo 2 Palu", sigLeftX, y + 4);
  doc.text("Huntap Tondo 2 Palu", sigRightX, y + 4);

  // Footer / Watermark
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "italic");
  doc.setTextColor(148, 163, 184);
  doc.text(`Dicetak melalui Sistem Informasi Teras Warga RT 02 Huntap Tondo 2 pada ${new Date().toLocaleString('id-ID')}`, margin, pageHeight - 8);

  const filePrefix = isLostOnly ? 'Surat_Penggantian_Meteran_Hilang_PDAM' : 'Surat_Permohonan_Meteran_PDAM';
  const filename = `${filePrefix}_RT02_${new Date().toISOString().split('T')[0]}.pdf`;
  doc.save(filename);
  toast.success(`Dokumen resmi PDAM (${targetHouses.length} rumah) berhasil diunduh!`);
};



