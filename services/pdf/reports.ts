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

export const generatePopulationReportPDF = async (report: PopulationReport, customConfig?: PdfConfig) => {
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
    let logoData = '';
    try {
        logoData = await getImageData(config.logo);
    } catch (e) { console.error(e); }

    if (logoData) {
        doc.addImage(logoData, 'PNG', 20, 10, 22, 28);
    }

    doc.setFont("times", "normal"); 
    doc.setFontSize(14);
    doc.setTextColor(0, 0, 0);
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
    doc.text("LAPORAN KEPENDUDUKAN BULANAN", centerX, 52, { align: "center" });
    const titleWidth = doc.getTextWidth("LAPORAN KEPENDUDUKAN BULANAN");
    doc.line(centerX - (titleWidth / 2), 53, centerX + (titleWidth / 2), 53);
    
    doc.setFont("times", "normal");
    doc.text(`Periode: ${report.month} ${report.year}`, centerX, 58, { align: "center" });

    // Add Page Numbers
    const addPageNumbers = (pdf: jsPDF) => {
        const totalPages = pdf.getNumberOfPages();
        for (let i = 1; i <= totalPages; i++) {
            pdf.setPage(i);
            pdf.setFontSize(8);
            pdf.setFont("times", "italic");
            pdf.setTextColor(150);
            pdf.text(`Halaman ${i} dari ${totalPages}`, pageWidth - margin, pageHeight - 10, { align: "right" });
            pdf.text(`Dicetak otomatis melalui Sistem Teras Warga pada ${new Date().toLocaleString('id-ID')}`, margin, pageHeight - 10);
        }
    };

    let y = 70;
    const rowHeight = 8;

    // --- Summary Blocks (Highlights) ---
    const drawSummaryCard = (label: string, value: string | number, x: number, width: number, bgColor: [number, number, number], textColor: [number, number, number] = [255, 255, 255]) => {
        doc.setFillColor(bgColor[0], bgColor[1], bgColor[2]);
        doc.roundedRect(x, y, width, 25, 2, 2, 'F');
        doc.setFont("times", "normal");
        doc.setFontSize(9);
        doc.setTextColor(textColor[0], textColor[1], textColor[2]);
        doc.text(label, x + (width / 2), y + 8, { align: "center" });
        doc.setFont("times", "bold");
        doc.setFontSize(16);
        doc.text(value.toString(), x + (width / 2), y + 18, { align: "center" });
        doc.setTextColor(0);
    };

    const cardWidth = (contentWidth - 10) / 3;
    const finalPop = report.initialPopulation + report.birthCount + report.newcomerCount - report.movedOutCount - (report.deathCount || 0);
    
    drawSummaryCard("PENDUDUK AWAL", report.initialPopulation, margin, cardWidth, [71, 85, 105]);
    drawSummaryCard("MUTASI (NET)", (report.birthCount + report.newcomerCount - report.movedOutCount - (report.deathCount || 0)), margin + cardWidth + 5, cardWidth, [100, 116, 139]);
    drawSummaryCard("TOTAL AKHIR", finalPop, margin + (cardWidth * 2) + 10, cardWidth, [79, 70, 229]);
    
    y += 35;

    // --- Section 1: Mutasi Penduduk ---
    doc.setFont("times", "bold");
    doc.setFontSize(11);
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, y - 6, contentWidth, 8, 'F');
    doc.setTextColor(255);
    doc.text("I. DATA MUTASI PENDUDUK", margin + 2, y);
    doc.setTextColor(0);
    y += 10;

    const addStatRow = (label: string, value: string | number, isBold = false, color?: [number, number, number], bg?: boolean) => {
        if (bg) {
            doc.setFillColor(248, 250, 252);
            doc.rect(margin, y - 5, contentWidth, rowHeight, 'F');
        }
        doc.setFont("times", isBold ? "bold" : "normal");
        doc.setFontSize(10);
        if (color) doc.setTextColor(color[0], color[1], color[2]);
        doc.text(label, margin + 5, y);
        doc.text(value.toString(), pageWidth - margin - 5, y, { align: "right" });
        doc.setTextColor(0);
        
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.1);
        doc.line(margin, y + 2, pageWidth - margin, y + 2);
        y += rowHeight;
    };

    addStatRow("1. Penduduk Awal Bulan", report.initialPopulation, false, undefined, true);
    addStatRow("2. Kelahiran (+)", `+ ${report.birthCount}`, false, [16, 185, 129]);
    addStatRow("3. Kematian (-)", `- ${report.deathCount || 0}`, false, [239, 68, 68], true);
    addStatRow("4. Pendatang (+)", `+ ${report.newcomerCount}`, false, [37, 99, 235]);
    addStatRow("5. Pindah Keluar (-)", `- ${report.movedOutCount}`, false, [245, 158, 11], true);
    
    addStatRow("TOTAL PENDUDUK AKHIR", finalPop, true, [79, 70, 229]);

    y += 8;

    // --- Section 2: Kelompok Rentan ---
    if (y > pageHeight - 60) { doc.addPage(); y = 30; }
    doc.setFont("times", "bold");
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, y - 6, contentWidth, 8, 'F');
    doc.setTextColor(255);
    doc.text("II. DATA KELOMPOK RENTAN & UMUR", margin + 2, y);
    doc.setTextColor(0);
    y += 10;

    const stats = [
        { l: "1. Ibu Hamil", v: report.pregnantCount || 0 },
        { l: "2. Bayi (0-12 bln)", v: report.babyCount || 0 },
        { l: "3. Balita (1-5 thn)", v: report.toddlerCount || 0 },
        { l: "4. Anak-anak", v: report.childCount || 0 },
        { l: "5. Remaja", v: report.teenagerCount || 0 },
        { l: "6. Dewasa", v: report.adultCount || 0 },
        { l: "7. Lansia", v: report.elderlyCount || 0 },
        { l: "8. Janda/Duda", v: report.widowCount || 0 },
        { l: "9. Penyandang Disabilitas", v: report.disabilityCount || 0 },
        { l: "10. Anak Yatim/Piatu", v: report.orphanCount || 0 }
    ];

    stats.forEach((s, i) => addStatRow(s.l, s.v, false, undefined, i % 2 === 0));

    y += 8;

    // --- Section 3: Data Musiman ---
    if (y > pageHeight - 60) { doc.addPage(); y = 30; }
    doc.setFont("times", "bold");
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, y - 6, contentWidth, 8, 'F');
    doc.setTextColor(255);
    doc.text("III. DATA WARGA MUSIMAN (KONTRAK/KOST)", margin + 2, y);
    doc.setTextColor(0);
    y += 10;

    addStatRow("1. Total Warga Musiman", report.seasonalCount || 0, true, undefined, true);
    addStatRow("- Laki-laki (Musiman)", report.seasonalMaleCount || 0);
    addStatRow("- Perempuan (Musiman)", report.seasonalFemaleCount || 0, false, undefined, true);

    y += 8;

    // --- Section 4: Uraian Kegiatan & Lokasi Kegiatan RT ---
    if (report.activities && report.activities.length > 0) {
        if (y > pageHeight - 75) { doc.addPage(); y = 30; }
        doc.setFont("times", "bold");
        doc.setFillColor(30, 41, 59);
        doc.rect(margin, y - 6, contentWidth, 8, 'F');
        doc.setTextColor(255);
        doc.text("IV. URAIAN KEGIATAN & PERISTIWA RT", margin + 2, y);
        doc.setTextColor(0);
        y += 10;

        report.activities.forEach((act, idx) => {
            if (y > pageHeight - 40) { doc.addPage(); y = 30; }
            doc.setFillColor(248, 250, 252);
            doc.rect(margin, y - 5, contentWidth, 14, 'F');
            doc.setDrawColor(226, 232, 240);
            doc.rect(margin, y - 5, contentWidth, 14, 'S');

            doc.setFont("times", "bold");
            doc.setFontSize(10);
            doc.setTextColor(30, 41, 59);
            doc.text(`${idx + 1}. ${act.title} (${act.category || 'Kegiatan RT'})`, margin + 3, y);

            doc.setFont("times", "normal");
            doc.setFontSize(8.5);
            doc.setTextColor(71, 85, 105);
            doc.text(`Tanggal: ${act.date || '-'}  |  Lokasi: ${act.location || '-'}  |  PIC: ${act.picName || 'Pengurus RT'}`, margin + 3, y + 4.5);
            doc.text(`Uraian / Hasil: ${act.description || '-'}`, margin + 3, y + 8);
            
            y += 16;
        });
    }

    y += 10;
    if (y > pageHeight - 50) {
        doc.addPage();
        y = 30;
    }

    const signX = pageWidth - 60;
    doc.setFontSize(11);
    doc.text(`Palu, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, signX, y, { align: "center" });
    y += 6;
    doc.text(`Ketua ${config.rtName}`, signX, y, { align: "center" });
    
    const signSpaceY = y + 2;
    y += 25;
    
    doc.setFont("times", "bold");
    doc.text(config.rtChairman, signX, y, { align: "center" });
    doc.line(signX - 25, y + 1, signX + 25, y + 1);

    // Add Signature then Stamp (Stamp on top)
    try {
        if (config.signature) {
            const signImg = await getImageData(config.signature);
            if (signImg) doc.addImage(signImg, 'PNG', signX - 15, signSpaceY + 2, 30, 20);
        }
        if (config.stamp) {
            const stampImg = await getImageData(config.stamp);
            if (stampImg) doc.addImage(stampImg, 'PNG', signX - 28, signSpaceY - 2, 22, 22);
        }
    } catch (e) { console.error(e); }

    addPageNumbers(doc);
    doc.save(`Laporan_Penduduk_${report.month}_${report.year}.pdf`);
};


// =========================================================================
// LAPORAN BULANAN KEGIATAN & PERISTIWA RT (DEDICATED ACTIVITY MONTHLY REPORT PDF)
// =========================================================================
export const generateDedicatedMonthlyActivityReportPDF = async (
    report: MonthlyActivityReport, 
    customConfig?: PdfConfig,
    orientation: 'portrait' | 'landscape' = 'portrait',
    includeSignature: boolean = true,
    includeStamp: boolean = true
) => {
    const config = customConfig || getActivePdfConfig();
    const doc = new jsPDF({ 
        orientation: orientation, 
        unit: "mm", 
        format: "a4",
        compress: true 
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = orientation === 'landscape' ? 20 : 20;
    const contentWidth = pageWidth - (margin * 2);
    const centerX = pageWidth / 2;

    // 1. Professional Header (Kop Surat Resmi)
    let logoData = '';
    try {
        logoData = await getImageData(config.logo);
    } catch (e) { console.error(e); }

    if (logoData) {
        doc.addImage(logoData, 'PNG', margin, 10, 22, 28);
    }

    doc.setFont("times", "normal"); 
    doc.setFontSize(14);
    doc.setTextColor(0, 0, 0);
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

    // 2. Title Section
    doc.setFont("times", "bold");
    doc.setFontSize(13);
    doc.text("LAPORAN BULANAN KEGIATAN & PERISTIWA LINGKUNGAN", centerX, 52, { align: "center" });
    doc.setFontSize(11);
    doc.text(`PERIODE : ${getIndonesianMonthYear(report.month || '').toUpperCase()}`, centerX, 58, { align: "center" });

    let y = 68;

    // 3. Ringkasan Eksekutif (Executive Summary)
    doc.setFont("times", "bold");
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, y - 6, contentWidth, 8, 'F');
    doc.setTextColor(255);
    doc.text("I. RINGKASAN SITUASI & KINERJA PENGURUS RT", margin + 2, y);
    doc.setTextColor(0);
    y += 8;

    doc.setFont("times", "normal");
    doc.setFontSize(9.5);
    const summaryText = report.executiveSummary || 'Seluruh program kerja lingkungan, pelayanan administratif kependudukan, dan agenda sosial kemasyarakatan pada periode bulan ini telah berjalan dengan baik, tertib, dan lancar atas dukungan partisipasi aktif seluruh warga RT 02.';
    const splitSummary = doc.splitTextToSize(summaryText, contentWidth - 4);
    doc.text(splitSummary, margin + 2, y);
    y += (splitSummary.length * 4.5) + 6;

    // 4. Situasi Kamtibmas & Keamanan (Opsional)
    if (report.securitySummary) {
        if (y > pageHeight - 60) { doc.addPage(); y = 30; }
        doc.setFont("times", "bold");
        doc.setFillColor(30, 41, 59);
        doc.rect(margin, y - 6, contentWidth, 8, 'F');
        doc.setTextColor(255);
        doc.text("II. LAPORAN KAMTIBMAS & SISKAMLING", margin + 2, y);
        doc.setTextColor(0);
        y += 8;

        doc.setFont("times", "normal");
        doc.setFontSize(9.5);
        const splitSec = doc.splitTextToSize(report.securitySummary, contentWidth - 4);
        doc.text(splitSec, margin + 2, y);
        y += (splitSec.length * 4.5) + 6;
    }

    // 5. Tabel Rincian Uraian Kegiatan & Lokasi
    if (y > pageHeight - 80) { doc.addPage(); y = 30; }
    doc.setFont("times", "bold");
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, y - 6, contentWidth, 8, 'F');
    doc.setTextColor(255);
    doc.text("III. TABEL RINCIAN AGENDA, LOKASI & URAIAN KEGIATAN", margin + 2, y);
    doc.setTextColor(0);
    const isLandscape = orientation === 'landscape';

    // Preload & compress foto dokumentasi untuk dirender inline di dalam tabel
    const preloadedActivityPhotos: { [key: number]: string } = {};
    for (let i = 0; i < (report.activities || []).length; i++) {
        const act = (report.activities || [])[i];
        if (act.photoUrls && act.photoUrls.length > 0) {
            try {
                const pData = await getImageData(act.photoUrls[0]);
                if (pData) {
                    preloadedActivityPhotos[i] = pData;
                }
            } catch (e) {
                console.error("Gagal load foto inline:", e);
            }
        }
    }

    const tableBody = (report.activities || []).map((act, idx) => {
        const timeInfo = act.startTime ? (act.endTime ? `${act.startTime} - ${act.endTime} WITA` : `${act.startTime} WITA`) : '-';
        const docPlaceholder = (act.photoUrls && act.photoUrls.length > 0) ? '' : 'Tidak Ada\nFoto';
        let remarks = act.description || '-';
        if (act.picName && act.picName !== 'Pengurus RT') remarks += `\n• PIC: ${act.picName}`;
        if (act.attendanceCount && act.attendanceCount > 0) remarks += `\n• Kehadiran: ${act.attendanceCount} Warga`;

        return [
            (idx + 1).toString(),
            act.date || '-',
            timeInfo,
            act.title || '-',
            act.location || 'Lingkungan RT 02',
            docPlaceholder,
            remarks
        ];
    });

    if (tableBody.length === 0) {
        tableBody.push(['1', '-', '-', 'Tidak ada agenda kegiatan tercatat', '-', '-', '-']);
    }

    autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['No', 'Tanggal', 'Jam', 'Uraian Kegiatan', 'Lokasi Kegiatan', 'Dokumentasi Kegiatan', 'Keterangan']],
        body: tableBody,
        theme: 'grid',
        headStyles: {
            fillColor: [15, 23, 42],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            fontSize: 8.5,
            halign: 'center'
        },
        bodyStyles: {
            fontSize: 8,
            textColor: [30, 41, 59],
            minCellHeight: 18
        },
        columnStyles: isLandscape ? {
            0: { cellWidth: 10, halign: 'center' },
            1: { cellWidth: 24, halign: 'center' },
            2: { cellWidth: 26, halign: 'center' },
            3: { cellWidth: 50 },
            4: { cellWidth: 38 },
            5: { cellWidth: 34, halign: 'center' },
            6: { cellWidth: 'auto' }
        } : {
            0: { cellWidth: 7, halign: 'center' },
            1: { cellWidth: 18, halign: 'center' },
            2: { cellWidth: 20, halign: 'center' },
            3: { cellWidth: 32 },
            4: { cellWidth: 26 },
            5: { cellWidth: 24, halign: 'center' },
            6: { cellWidth: 'auto' }
        },
        didDrawCell: (data) => {
            if (data.section === 'body' && data.column.index === 5) {
                const rowIndex = data.row.index;
                const photoData = preloadedActivityPhotos[rowIndex];
                if (photoData) {
                    try {
                        const cellX = data.cell.x;
                        const cellY = data.cell.y;
                        const cellW = data.cell.width;
                        const cellH = data.cell.height;
                        const imgW = isLandscape ? 28 : 20;
                        const imgH = isLandscape ? 18 : 14;
                        const posX = cellX + ((cellW - imgW) / 2);
                        const posY = cellY + ((cellH - imgH) / 2);
                        doc.addImage(photoData, 'JPEG', posX, posY, imgW, imgH);
                    } catch (e) {
                        console.error("Gagal menggambar foto di sel PDF:", e);
                    }
                }
            }
        },
        didDrawPage: (data) => {
            y = data.cursor?.y || y;
        }
    });

    y = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 12 : y + 20;

    // 6. Signatures: Sekretaris (Kiri) & Ketua RT (Kanan)
    if (y > pageHeight - 50) {
        doc.addPage();
        y = 30;
    }

    const leftSignX = margin + 35;
    const rightSignX = pageWidth - margin - 35;

    doc.setFont("times", "normal");
    doc.setFontSize(10);
    doc.text(`Mengetahui,`, rightSignX, y, { align: "center" });
    doc.text(`Dibuat oleh,`, leftSignX, y, { align: "center" });
    y += 5;
    doc.text(`Ketua ${config.rtName}`, rightSignX, y, { align: "center" });
    doc.text(`Sekretaris ${config.rtName}`, leftSignX, y, { align: "center" });

    const signSpaceY = y + 2;
    y += 24;

    doc.setFont("times", "bold");
    doc.text(report.approvedBy || config.rtChairman, rightSignX, y, { align: "center" });
    doc.line(rightSignX - 25, y + 1, rightSignX + 25, y + 1);

    doc.text(report.preparedBy || 'Sekretaris RT 02', leftSignX, y, { align: "center" });
    doc.line(leftSignX - 25, y + 1, leftSignX + 25, y + 1);

    // Stempel & Tanda Tangan Digital (Bisa diatur On / Off terpisah)
    try {
        if (includeSignature && config.signature) {
            const signImg = await getImageData(config.signature);
            if (signImg) doc.addImage(signImg, 'PNG', rightSignX - 15, signSpaceY + 2, 30, 20);
        }
        if (includeStamp && config.stamp) {
            const stampImg = await getImageData(config.stamp);
            if (stampImg) doc.addImage(stampImg, 'PNG', rightSignX - 28, signSpaceY - 2, 22, 22);
        }
    } catch (e) { console.error(e); }

    // Add Page Numbers
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFont("times", "italic");
        doc.setFontSize(8);
        doc.setTextColor(100);
        doc.text(
            `Halaman ${i} dari ${totalPages}  |  Laporan Bulanan Kegiatan RT 02 Huntap Tondo 2`,
            centerX,
            pageHeight - 8,
            { align: "center" }
        );
    }

    const cleanMonth = (report.month || 'periode').replace(/[^a-zA-Z0-9_-]/g, '_');
    doc.save(`Laporan_Kegiatan_Bulanan_RT02_${cleanMonth}.pdf`);
};


// =========================================================================
// LAPORAN PERTANGGUNGJAWABAN (LPJ) AKHIR TAHUN / SEMESTERAN RT (PDF BUNDLE)
// =========================================================================
export const generateAnnualLPJReportPDF = async (
    report: AnnualLPJReport,
    customConfig?: PdfConfig,
    options?: {
        includeStamp?: boolean;
        includeSignature?: boolean;
    }
) => {
    const config = customConfig || getActivePdfConfig();
    const includeStamp = options?.includeStamp !== undefined ? options.includeStamp : true;
    const includeSignature = options?.includeSignature !== undefined ? options.includeSignature : true;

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

    // --- 1. COVER PAGE / HALAMAN JUDUL RESMI ---
    let logoData = '';
    try {
        logoData = await getImageData(config.logo);
    } catch (e) { console.error(e); }

    const logoW = 28;
    const logoH = 35; // Proporsi 4:5 lambang garuda/pemerintah kota palu yang presisi
    if (logoData) {
        doc.addImage(logoData, 'PNG', centerX - (logoW / 2), 35, logoW, logoH);
    }

    const textStartY = 80;
    doc.setFont("times", "bold");
    doc.setFontSize(15);
    doc.setTextColor(15, 23, 42);
    doc.text(`PEMERINTAH KOTA ${config.kota || 'PALU'}`, centerX, textStartY, { align: "center" });
    doc.setFontSize(12);
    doc.text(`KECAMATAN ${config.kecamatan || 'MANTIKULORE'} - KELURAHAN ${config.kelurahan || 'TONDO'}`, centerX, textStartY + 6.5, { align: "center" });
    doc.setFontSize(14);
    doc.text(`PENGURUS ${config.rtName.toUpperCase()}`, centerX, textStartY + 14, { align: "center" });

    doc.setLineWidth(1.0);
    doc.line(centerX - 45, textStartY + 19, centerX + 45, textStartY + 19);

    doc.setFontSize(18);
    doc.setTextColor(30, 41, 59);
    doc.text("LAPORAN PERTANGGUNGJAWABAN (LPJ)", centerX, textStartY + 38, { align: "center" });
    doc.setFontSize(13);
    const periodLabel = report.periodType === 'Annual' ? `TAHUN ANGGARAN ${report.year}` : `${report.periodType.toUpperCase()} TAHUN ${report.year}`;
    doc.text(`KINERJA PENGURUS RT & REALISASI ANGGARAN`, centerX, textStartY + 45, { align: "center" });
    doc.setFontSize(12);
    doc.setTextColor(79, 70, 229);
    doc.text(`PERIODE : ${periodLabel}`, centerX, textStartY + 52, { align: "center" });

    if (report.theme) {
        doc.setFont("times", "italic");
        doc.setFontSize(10.5);
        doc.setTextColor(100, 116, 139);
        doc.text(`"${report.theme}"`, centerX, textStartY + 62, { align: "center" });
    }

    // Cover Footer Info
    doc.setFont("times", "normal");
    doc.setFontSize(10.5);
    doc.setTextColor(51, 65, 85);
    doc.text(`Sekretariat : ${config.rtAddress}`, centerX, 235, { align: "center" });
    doc.text(`Disampaikan pada Forum Musyawarah & Rembug Warga RT 02`, centerX, 242, { align: "center" });
    doc.text(`Kota Palu, Sulawesi Tengah`, centerX, 248, { align: "center" });

    // --- 2. HALAMAN KATA PENGANTAR & KINERJA UMUM ---
    doc.addPage();
    let y = 30;

    // Kop Surat Minimalis di Halaman Isi
    doc.setFont("times", "bold");
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(`LPJ PENGURUS ${config.rtName} - TAHUN ${report.year}`, margin, 18);
    doc.setFont("times", "normal");
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(`Periode: ${report.startDate} s/d ${report.endDate}`, pageWidth - margin, 18, { align: "right" });
    doc.setLineWidth(0.4);
    doc.line(margin, 21, pageWidth - margin, 21);

    // Section I: Kata Pengantar & Ringkasan Eksekutif
    doc.setFont("times", "bold");
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, y - 6, contentWidth, 8, 'F');
    doc.setTextColor(255);
    doc.text("BAB I. KATA PENGANTAR & RINGKASAN EKSEKUTIF", margin + 3, y);
    doc.setTextColor(0);
    y += 8;

    doc.setFont("times", "normal");
    doc.setFontSize(9.5);
    const execText = report.executiveSummary || 'Puji syukur kami panjatkan ke hadirat Tuhan Yang Maha Esa atas terselenggaranya seluruh program kerja dan pelayanan kemasyarakatan di lingkungan RT 02. Laporan Pertanggungjawaban ini disusun secara transparan sebagai wujud akuntabilitas pengurus kepada seluruh warga.';
    const splitExec = doc.splitTextToSize(execText, contentWidth - 4);
    doc.text(splitExec, margin + 2, y);
    y += (splitExec.length * 4.5) + 8;

    // Section II: Rekapitulasi Demografi Kependudukan
    if (y > pageHeight - 70) { doc.addPage(); y = 30; }
    doc.setFont("times", "bold");
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, y - 6, contentWidth, 8, 'F');
    doc.setTextColor(255);
    doc.text("BAB II. REKAPITULASI DEMOGRAFI & MUTASI WARGA", margin + 3, y);
    doc.setTextColor(0);
    y += 6;

    const pop = report.populationSummary;
    autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Indikator Kependudukan', 'Jumlah / Angka', 'Keterangan Analisis']],
        body: [
            ['Total Rumah Terdata', `${pop.totalHouses} Unit`, `Rumah Terisi: ${pop.totalOccupiedHouses} KK`],
            ['Total Populasi Penduduk', `${pop.totalPopulation} Jiwa`, `Laki-laki: ${pop.maleCount} | Perempuan: ${pop.femaleCount}`],
            ['Status Domisili', `${pop.permanentCount} Tetap / ${pop.seasonalCount} Musiman`, `Persentase Warga Tetap: ${pop.totalPopulation > 0 ? ((pop.permanentCount/pop.totalPopulation)*100).toFixed(1) : 0}%`],
            ['Pertumbuhan Alami', `+${pop.birthTotal} Lahir / -${pop.deathTotal} Meninggal`, `Pertumbuhan Bersih: ${pop.birthTotal - pop.deathTotal} Jiwa`],
            ['Mutasi Warga (Migrasi)', `+${pop.newcomerTotal} Masuk / -${pop.movedOutTotal} Pindah`, `Migrasi Bersih: ${pop.newcomerTotal - pop.movedOutTotal} Jiwa`]
        ],
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5 },
        bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
        columnStyles: {
            0: { cellWidth: 55, fontStyle: 'bold' },
            1: { cellWidth: 45, halign: 'center' },
            2: { cellWidth: 'auto' }
        },
        didDrawPage: (data) => { y = data.cursor?.y || y; }
    });

    y = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 10 : y + 15;

    // Section III: Rekapitulasi Realisasi Keuangan & Kas RT
    if (y > pageHeight - 75) { doc.addPage(); y = 30; }
    doc.setFont("times", "bold");
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, y - 6, contentWidth, 8, 'F');
    doc.setTextColor(255);
    doc.text("BAB III. REKAPITULASI REALISASI ANGGARAN & KAS RT", margin + 3, y);
    doc.setTextColor(0);
    y += 6;

    const fin = report.financialSummary;
    const formatRp = (val: number) => `Rp ${(val || 0).toLocaleString('id-ID')}`;

    autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Pos Keuangan Kas RT', 'Nominal (Rp)', 'Persentase / Status']],
        body: [
            ['Saldo Kas Awal Periode', formatRp(fin.startingBalance), 'Saldo Awal Tahun'],
            ['Total Penerimaan / Pemasukan Kas', formatRp(fin.totalIncome), `Kelancaran Iuran Warga: ${fin.iuranCollectionRate || 0}%`],
            ['Total Pengeluaran Kas Operasional', formatRp(fin.totalExpense), 'Realisasi Belanja & Fasum'],
            ['SALDO AKHIR KAS BERSIH', formatRp(fin.endingBalance), fin.endingBalance >= 0 ? 'Surplus / Kas Sehat' : 'Defisit Anggaran']
        ],
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5 },
        bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
        columnStyles: {
            0: { cellWidth: 65, fontStyle: 'bold' },
            1: { cellWidth: 50, halign: 'right', fontStyle: 'bold' },
            2: { cellWidth: 'auto' }
        },
        didDrawPage: (data) => { y = data.cursor?.y || y; }
    });

    y = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 10 : y + 15;

    // --- 3. HALAMAN PROGRAM KERJA, ASET & REKOMENDASI ---
    if (y > pageHeight - 85) { doc.addPage(); y = 30; }

    // Section IV: Program Kerja & Kegiatan Warga
    doc.setFont("times", "bold");
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, y - 6, contentWidth, 8, 'F');
    doc.setTextColor(255);
    doc.text("BAB IV. REALISASI PROGRAM KERJA & GOTONG ROYONG", margin + 3, y);
    doc.setTextColor(0);
    y += 8;

    doc.setFont("times", "normal");
    doc.setFontSize(9);
    const act = report.activitySummary;
    doc.text(`• Total Kegiatan Terlaksana: ${act.totalEventsHeld || 0} Agenda (Kerja Bakti: ${act.communityWorksCount || 0}, Rapat/Musyawarah: ${act.meetingsCount || 0})`, margin + 3, y);
    y += 5;
    if (act.averageAttendanceRate) {
        doc.text(`• Rata-rata Tingkat Partisipasi Warga: ${act.averageAttendanceRate}%`, margin + 3, y);
        y += 5;
    }

    if (act.highlights && act.highlights.length > 0) {
        doc.setFont("times", "bold");
        doc.text("Pencapaian Utama Program Kerja:", margin + 3, y);
        y += 4.5;
        doc.setFont("times", "normal");
        act.highlights.forEach((hl, i) => {
            doc.text(`${i + 1}. ${hl}`, margin + 6, y);
            y += 4.5;
        });
    }
    y += 4;

    // Section V: Inventaris & Aset RT
    if (y > pageHeight - 65) { doc.addPage(); y = 30; }
    doc.setFont("times", "bold");
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, y - 6, contentWidth, 8, 'F');
    doc.setTextColor(255);
    doc.text("BAB V. INVENTARISASI ASET & FASILITAS UMUM RT", margin + 3, y);
    doc.setTextColor(0);
    y += 8;

    doc.setFont("times", "normal");
    doc.setFontSize(9);
    const ast = report.assetSummary;
    doc.text(`• Total Unit Barang Inventaris: ${ast.totalItemsCount || 0} Unit (Kondisi Baik: ${ast.goodConditionCount || 0}, Perlu Perbaikan/Rusak: ${ast.damagedCount || 0})`, margin + 3, y);
    y += 5;
    if (ast.notes) {
        doc.text(`• Catatan Aset: ${ast.notes}`, margin + 3, y);
        y += 5;
    }
    y += 4;

    // Section VI: Evaluasi & Rencana Mendatang
    if (report.evaluationAndChallenges || report.futureWorkPlans) {
        if (y > pageHeight - 60) { doc.addPage(); y = 30; }
        doc.setFont("times", "bold");
        doc.setFillColor(30, 41, 59);
        doc.rect(margin, y - 6, contentWidth, 8, 'F');
        doc.setTextColor(255);
        doc.text("BAB VI. EVALUASI, TANTANGAN & RENCANA PROGRAM MENDATANG", margin + 3, y);
        doc.setTextColor(0);
        y += 8;

        if (report.evaluationAndChallenges) {
            doc.setFont("times", "bold");
            doc.text("Evaluasi & Hambatan Kinerja:", margin + 3, y);
            y += 4.5;
            doc.setFont("times", "normal");
            const splitEval = doc.splitTextToSize(report.evaluationAndChallenges, contentWidth - 6);
            doc.text(splitEval, margin + 4, y);
            y += (splitEval.length * 4.5) + 4;
        }

        if (report.futureWorkPlans) {
            doc.setFont("times", "bold");
            doc.text("Rencana & Rekomendasi Program Kerja Selanjutnya:", margin + 3, y);
            y += 4.5;
            doc.setFont("times", "normal");
            const splitPlans = doc.splitTextToSize(report.futureWorkPlans, contentWidth - 6);
            doc.text(splitPlans, margin + 4, y);
            y += (splitPlans.length * 4.5) + 4;
        }
    }

    // --- 4. SIGNATURES / LEMBAR PENGESAHAN TRI-PARTIT (Sekretaris, Bendahara, Ketua RT) ---
    if (y > pageHeight - 55) {
        doc.addPage();
        y = 30;
    }

    y += 8;
    const colW = contentWidth / 3;
    const xSekretaris = margin + (colW * 0.5);
    const xBendahara = margin + (colW * 1.5);
    const xKetua = margin + (colW * 2.5);

    doc.setFont("times", "normal");
    doc.setFontSize(9.5);
    doc.text(`Palu, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, xKetua, y, { align: "center" });
    y += 5;
    doc.text(`Dibuat oleh,`, xSekretaris, y, { align: "center" });
    doc.text(`Diverifikasi oleh,`, xBendahara, y, { align: "center" });
    doc.text(`Disetujui & Ditetapkan,`, xKetua, y, { align: "center" });
    y += 4.5;
    doc.text(`Sekretaris RT`, xSekretaris, y, { align: "center" });
    doc.text(`Bendahara RT`, xBendahara, y, { align: "center" });
    doc.text(`Ketua ${config.rtName}`, xKetua, y, { align: "center" });

    const signSpaceY = y + 2;
    y += 24;

    doc.setFont("times", "bold");
    doc.text(report.preparedBy || 'Sekretaris RT 02', xSekretaris, y, { align: "center" });
    doc.line(xSekretaris - 22, y + 1, xSekretaris + 22, y + 1);

    doc.text(report.treasurerName || 'Bendahara RT 02', xBendahara, y, { align: "center" });
    doc.line(xBendahara - 22, y + 1, xBendahara + 22, y + 1);

    doc.text(report.approvedBy || config.rtChairman, xKetua, y, { align: "center" });
    doc.line(xKetua - 22, y + 1, xKetua + 22, y + 1);

    // Stempel & Tanda Tangan Digital Ketua RT
    try {
        if (includeSignature && config.signature) {
            const signImg = await getImageData(config.signature);
            if (signImg) doc.addImage(signImg, 'PNG', xKetua - 15, signSpaceY + 2, 30, 20);
        }
        if (includeStamp && config.stamp) {
            const stampImg = await getImageData(config.stamp);
            if (stampImg) doc.addImage(stampImg, 'PNG', xKetua - 26, signSpaceY - 2, 22, 22);
        }
    } catch (e) { console.error(e); }

    // Page Numbers
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFont("times", "italic");
        doc.setFontSize(8);
        doc.setTextColor(120);
        doc.text(
            `Halaman ${i} dari ${totalPages}  |  LPJ Pengurus RT 02 Huntap Tondo 2 Tahun ${report.year}`,
            centerX,
            pageHeight - 8,
            { align: "center" }
        );
    }

    doc.save(`LPJ_Pengurus_RT02_${report.year}_${report.periodType.replace(/\s+/g, '_')}.pdf`);
};




/**
 * =========================================================================================
 * LAPORAN BULANAN TERPADU SATU KESATUAN (INTEGRATED MONTHLY REPORT PDF)
 * Menggabungkan Eksekutif & Kamtibmas + Kependudukan & Rentan + Rekap Kas + Agenda Kegiatan
 * =========================================================================================
 */
export const generateIntegratedMonthlyReportPDF = async (
    activityReport: MonthlyActivityReport,
    houses: House[] = [],
    cashFlow: CashFlow[] = [],
    populationReports: PopulationReport[] = [],
    config: PdfConfig = DEFAULT_PDF_CONFIG,
    orientation: 'portrait' | 'landscape' = 'portrait',
    includeSignature: boolean = true,
    includeStamp: boolean = true,
    stbmRecords: any[] = []
) => {
    const doc = new jsPDF({
        orientation: orientation,
        unit: "mm",
        format: "a4",
        compress: true
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;
    const contentWidth = pageWidth - (margin * 2);
    const centerX = pageWidth / 2;

    const currentMonthLabel = getIndonesianMonthYear(activityReport.month || '');

    // Cari Data Kependudukan untuk bulan ini
    let popReport = populationReports.find(p => isMonthMatch(p.month, activityReport.month));
    if (!popReport && populationReports.length > 0) {
        popReport = populationReports[0];
    }

    // Perhitungan Real-Time jika tidak ada popReport statis
    const occupiedHouses = houses.filter(h => h.status === 'Occupied' || (h.occupants && h.occupants > 0));
    const totalPop = popReport 
        ? ((popReport.maleCount || 0) + (popReport.femaleCount || 0) || popReport.initialPopulation)
        : occupiedHouses.reduce((acc, h) => acc + (h.occupants || 0), 0);
    const totalKK = occupiedHouses.length;
    const pregnantCount = popReport?.pregnantCount || houses.reduce((acc, h) => acc + (h.pregnantCount || 0), 0);
    const babyCount = popReport?.babyCount || houses.reduce((acc, h) => acc + (h.babyCount || 0), 0);
    const toddlerCount = popReport?.toddlerCount || houses.reduce((acc, h) => acc + (h.toddlerCount || 0), 0);
    const elderlyCount = popReport?.elderlyCount || houses.reduce((acc, h) => acc + (h.elderlyCount || 0), 0);
    const widowCount = popReport?.widowCount || houses.reduce((acc, h) => acc + (h.widowCount || 0), 0);
    const teenagerCount = popReport?.teenagerCount || houses.reduce((acc, h) => acc + (h.teenagerCount || 0), 0);

    // Filter Keuangan Bulan Berjalan
    const monthCash = cashFlow.filter(c => isMonthMatch(c.date, activityReport.month));
    const totalIncome = monthCash.filter(c => c.type === 'Income').reduce((acc, c) => acc + Number(c.amount || 0), 0);
    const totalExpense = monthCash.filter(c => c.type === 'Expense').reduce((acc, c) => acc + Number(c.amount || 0), 0);
    const netBalance = totalIncome - totalExpense;

    // Helper Kop Surat
    const drawOfficialHeader = async () => {
        try {
            const logoToUse = config.logo;
            if (logoToUse) {
                const imgData = await getImageData(logoToUse);
                if (imgData) {
                    doc.addImage(imgData, 'PNG', 20, 12, 22, 22);
                }
            }
        } catch (e) {
            console.error("Gagal memuat logo kop:", e);
        }

        doc.setFont("times", "bold");
        doc.setFontSize(12);
        doc.text(`PEMERINTAH KOTA ${config.kota || 'PALU'}`, centerX, 16, { align: "center" });
        doc.text(`KECAMATAN ${config.kecamatan || 'MANTIKULORE'}`, centerX, 21, { align: "center" });
        doc.text(`KELURAHAN ${config.kelurahan || 'TONDO'}`, centerX, 26, { align: "center" });
        doc.text(`PENGURUS ${config.rtName}`, centerX, 32, { align: "center" });

        doc.setFont("times", "normal");
        doc.setFontSize(10);
        doc.text(`Alamat : ${config.rtAddress}`, centerX, 37, { align: "center" });

        doc.setLineWidth(0.8);
        doc.line(margin, 41, pageWidth - margin, 41);
        doc.setLineWidth(0.3);
        doc.line(margin, 42, pageWidth - margin, 42);
    };

    await drawOfficialHeader();

    // Judul Dokumen Terpadu
    doc.setFont("times", "bold");
    doc.setFontSize(13);
    doc.text("LAPORAN PERTANGGUNGJAWABAN BULANAN TERPADU", centerX, 50, { align: "center" });
    doc.setFontSize(10.5);
    doc.text(`PERIODE : ${currentMonthLabel.toUpperCase()}`, centerX, 56, { align: "center" });

    let y = 64;

    // 1. Executive Summary & Kamtibmas
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y - 5, contentWidth, 7, 'F');
    doc.setTextColor(255);
    doc.setFont("times", "bold");
    doc.setFontSize(9.5);
    doc.text("I. RINGKASAN SITUASI WILAYAH & KAMTIBMAS", margin + 2.5, y);
    doc.setTextColor(0);
    y += 7;

    doc.setFont("times", "normal");
    doc.setFontSize(9);
    const summary = activityReport.executiveSummary || 'Situasi lingkungan RT 02 selama periode ini berjalan kondusif, harmonis, aman, dan tertib.';
    const splitSum = doc.splitTextToSize(`Situasi Umum: ${summary}`, contentWidth - 4);
    doc.text(splitSum, margin + 2, y);
    y += (splitSum.length * 4.2) + 3;

    if (activityReport.securitySummary) {
        const splitSec = doc.splitTextToSize(`Kamtibmas & Siskamling: ${activityReport.securitySummary}`, contentWidth - 4);
        doc.text(splitSec, margin + 2, y);
        y += (splitSec.length * 4.2) + 4;
    }

    // 2. Data Kependudukan & Kelompok Rentan
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y - 5, contentWidth, 7, 'F');
    doc.setTextColor(255);
    doc.setFont("times", "bold");
    doc.setFontSize(9.5);
    doc.text("II. REKAPITULASI KEPENDUDUKAN & KELOMPOK RENTAN", margin + 2.5, y);
    doc.setTextColor(0);
    y += 4;

    autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Indikator Kependudukan', 'Jumlah', 'Kelompok Rentan & Khusus', 'Jumlah']],
        body: [
            ['Total Jiwa / Penduduk', `${totalPop} Jiwa`, 'Ibu Hamil', `${pregnantCount} Orang`],
            ['Jumlah Kepala Keluarga (KK)', `${totalKK} KK`, 'Bayi & Balita (0-5 thn)', `${babyCount + toddlerCount} Anak`],
            ['Warga Tetap Terdaftar', `${totalPop} Jiwa`, 'Remaja & Pemuda', `${teenagerCount} Orang`],
            ['Warga Lansia (>60 thn)', `${elderlyCount} Orang`, 'Janda / Duda Lingkungan', `${widowCount} Orang`]
        ],
        theme: 'grid',
        headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5, halign: 'center' },
        bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
        columnStyles: { 0: { cellWidth: 50 }, 1: { cellWidth: 35, halign: 'center', fontStyle: 'bold' }, 2: { cellWidth: 50 }, 3: { cellWidth: 'auto', halign: 'center', fontStyle: 'bold' } }
    });

    y = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 8 : y + 35;

    // 3. Rekapitulasi Kas & Keuangan Lingkungan
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y - 5, contentWidth, 7, 'F');
    doc.setTextColor(255);
    doc.setFont("times", "bold");
    doc.setFontSize(9.5);
    doc.text("III. RINGKASAN KEUANGAN & REALISASI KAS LINGKUNGAN", margin + 2.5, y);
    doc.setTextColor(0);
    y += 4;

    autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Penerimaan Kas (Income)', 'Pengeluaran Kas (Expense)', 'Surplus / Defisit Periode']],
        body: [
            [
                `Rp ${totalIncome.toLocaleString('id-ID')}`,
                `Rp ${totalExpense.toLocaleString('id-ID')}`,
                `Rp ${netBalance.toLocaleString('id-ID')}`
            ]
        ],
        theme: 'grid',
        headStyles: { fillColor: [71, 85, 105], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5, halign: 'center' },
        bodyStyles: { fontSize: 9, halign: 'center', fontStyle: 'bold', textColor: [15, 23, 42] }
    });

    y = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 8 : y + 25;

    // 4. Agenda Kegiatan & Peristiwa Bulan Berjalan (Diurutkan Kronologis Tanggal & Waktu)
    if (y > pageHeight - 75) {
        doc.addPage();
        y = 25;
    }

    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y - 5, contentWidth, 7, 'F');
    doc.setTextColor(255);
    doc.setFont("times", "bold");
    doc.setFontSize(9.5);
    doc.text("IV. TABEL RINCIAN AGENDA & PERISTIWA LINGKUNGAN BULAN BERJALAN", margin + 2.5, y);
    doc.setTextColor(0);
    y += 4;

    // Sort kronologis berdasarkan tanggal dan jam pelaksanaan
    const sortedActivities = [...(activityReport.activities || [])].sort((a, b) => {
        const dateA = `${a.date || ''} ${a.startTime || '00:00'}`;
        const dateB = `${b.date || ''} ${b.startTime || '00:00'}`;
        return dateA.localeCompare(dateB);
    });

    const isLandscape = orientation === 'landscape';

    // Preload & compress foto dokumentasi untuk dirender inline di dalam tabel laporan terpadu
    const preloadedIntegratedPhotos: { [key: number]: string } = {};
    for (let i = 0; i < sortedActivities.length; i++) {
        const act = sortedActivities[i];
        if (act.photoUrls && act.photoUrls.length > 0) {
            try {
                const pData = await getImageData(act.photoUrls[0]);
                if (pData) {
                    preloadedIntegratedPhotos[i] = pData;
                }
            } catch (e) {
                console.error("Gagal load foto inline:", e);
            }
        }
    }

    const activityRows = sortedActivities.map((act, idx) => {
        const timeInfo = act.startTime ? (act.endTime ? `${act.startTime} - ${act.endTime} WITA` : `${act.startTime} WITA`) : '-';
        
        let remarks = act.description || '-';
        if (act.picName && act.picName !== 'Pengurus RT') {
            remarks += `\n• PIC: ${act.picName}`;
        }
        if (act.attendanceCount && act.attendanceCount > 0) {
            remarks += `\n• Kehadiran: ${act.attendanceCount} Warga`;
        }
        if (act.budgetSpent && act.budgetSpent > 0) {
            remarks += `\n• Biaya: Rp ${act.budgetSpent.toLocaleString('id-ID')}`;
        }

        const docPlaceholder = (act.photoUrls && act.photoUrls.length > 0) 
            ? '' 
            : 'Tidak Ada\nFoto';

        return [
            (idx + 1).toString(),
            act.date || '-',
            timeInfo,
            act.title || '-',
            act.location || 'Lingkungan RT 02',
            docPlaceholder,
            remarks
        ];
    });

    if (activityRows.length === 0) {
        activityRows.push(['1', '-', '-', 'Tidak ada agenda khusus tercatat pada periode bulan ini', '-', '-', '-']);
    }

    autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['No', 'Tanggal', 'Jam', 'Uraian Kegiatan', 'Lokasi Kegiatan', 'Dokumentasi Kegiatan', 'Keterangan']],
        body: activityRows,
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5, halign: 'center' },
        bodyStyles: { fontSize: 8, textColor: [30, 41, 59], minCellHeight: 18 },
        columnStyles: isLandscape ? {
            0: { cellWidth: 10, halign: 'center' },
            1: { cellWidth: 24, halign: 'center' },
            2: { cellWidth: 26, halign: 'center' },
            3: { cellWidth: 50 },
            4: { cellWidth: 38 },
            5: { cellWidth: 34, halign: 'center' },
            6: { cellWidth: 'auto' }
        } : {
            0: { cellWidth: 7, halign: 'center' },
            1: { cellWidth: 18, halign: 'center' },
            2: { cellWidth: 20, halign: 'center' },
            3: { cellWidth: 32 },
            4: { cellWidth: 26 },
            5: { cellWidth: 24, halign: 'center' },
            6: { cellWidth: 'auto' }
        },
        didDrawCell: (data) => {
            if (data.section === 'body' && data.column.index === 5) {
                const rowIndex = data.row.index;
                const photoData = preloadedIntegratedPhotos[rowIndex];
                if (photoData) {
                    try {
                        const cellX = data.cell.x;
                        const cellY = data.cell.y;
                        const cellW = data.cell.width;
                        const cellH = data.cell.height;
                        const imgW = isLandscape ? 28 : 20;
                        const imgH = isLandscape ? 18 : 14;
                        const posX = cellX + ((cellW - imgW) / 2);
                        const posY = cellY + ((cellH - imgH) / 2);
                        doc.addImage(photoData, 'JPEG', posX, posY, imgW, imgH);
                    } catch (e) {
                        console.error("Gagal menggambar foto di sel PDF:", e);
                    }
                }
            }
        }
    });

    y = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 12 : y + 30;

    // 5. Rekapitulasi Capaian Kesehatan Lingkungan & 5 Pilar STBM (Kemenkes RI, Kelurahan & Puskesmas)
    if (y > pageHeight - 75) {
        doc.addPage();
        y = 25;
    }

    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y - 5, contentWidth, 7, 'F');
    doc.setTextColor(255);
    doc.setFont("times", "bold");
    doc.setFontSize(9.5);
    doc.text("V. KESEHATAN LINGKUNGAN, SANITASI & 5 PILAR STBM (PUSKESMAS & KELURAHAN)", margin + 2.5, y);
    doc.setTextColor(0);
    y += 4;

    const totalStbmKk = occupiedHouses.length || 129;
    const stbmIssueCount = stbmRecords.filter((s: any) => s.needsFollowUp || s.isBABS).length;
    const odfRate = totalStbmKk > 0 ? Math.round(((totalStbmKk - stbmIssueCount) / totalStbmKk) * 100) : 100;

    autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Pilar Sanitasi Total Berbasis Masyarakat (STBM)', 'Standar / Spesifikasi Sarana', 'Capaian / Status', 'Keterangan Kelayakan']],
        body: [
            ['Pilar 1: Stop BABS (Akses Jamban Sehat)', 'Tangki Septik Pabrikasi Kedap (Biotank PUPR)', `${odfRate}% ODF`, 'Memenuhi Baku Mutu Sanitasi Aman Kemenkes RI'],
            ['Pilar 2: Cuci Tangan Pakai Sabun (CTPS)', 'Kran Air Mengalir & Sabun Pembersih Tangan', '100% Memiliki', 'Pencegahan Penularan Penyakit & Diare'],
            ['Pilar 3: Pengelolaan Air Minum & Pangan', 'Reservoir SPAM Pasca-Bencana & Wadah Tertutup', '100% Terlindungi', 'Aman Konsumsi, Bebas Pencemaran E. Coli'],
            ['Pilar 4: Pengelolaan Sampah Rumah Tangga', 'Pemilahan Terpilah & Retribusi Rutin TPS3R', '100% Terlayani', 'Dukungan Program Adipura Kota Palu'],
            ['Pilar 5: Pengelolaan Limbah Cair (SPAL)', 'Jaringan Saluran Tertutup SPALDT', '100% Tertutup', 'Bebas Genangan Air Kotor & Vektor Nyamuk']
        ],
        theme: 'grid',
        headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5, halign: 'center' },
        bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
        columnStyles: {
            0: { cellWidth: 55 },
            1: { cellWidth: 52 },
            2: { cellWidth: 26, halign: 'center', fontStyle: 'bold' },
            3: { cellWidth: 'auto' }
        }
    });

    y = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 12 : y + 35;

    // 6. Tanda Tangan Pengesahan (Sekretaris & Ketua RT)
    if (y > pageHeight - 50) {
        doc.addPage();
        y = 30;
    }

    const leftSignX = margin + 35;
    const rightSignX = pageWidth - margin - 35;

    doc.setFont("times", "normal");
    doc.setFontSize(10);
    doc.text(`Mengetahui,`, rightSignX, y, { align: "center" });
    doc.text(`Dibuat oleh,`, leftSignX, y, { align: "center" });
    y += 5;
    doc.text(`Ketua ${config.rtName}`, rightSignX, y, { align: "center" });
    doc.text(`Sekretaris ${config.rtName}`, leftSignX, y, { align: "center" });

    const signSpaceY = y + 2;
    y += 24;

    doc.setFont("times", "bold");
    doc.text(activityReport.approvedBy || config.rtChairman, rightSignX, y, { align: "center" });
    doc.line(rightSignX - 25, y + 1, rightSignX + 25, y + 1);

    doc.text(activityReport.preparedBy || 'Sekretaris RT 02', leftSignX, y, { align: "center" });
    doc.line(leftSignX - 25, y + 1, leftSignX + 25, y + 1);

    // Stempel & Tanda Tangan Digital (Bisa diatur On / Off terpisah)
    try {
        if (includeSignature && config.signature) {
            const signImg = await getImageData(config.signature);
            if (signImg) doc.addImage(signImg, 'PNG', rightSignX - 15, signSpaceY + 2, 30, 20);
        }
        if (includeStamp && config.stamp) {
            const stampImg = await getImageData(config.stamp);
            if (stampImg) doc.addImage(stampImg, 'PNG', rightSignX - 28, signSpaceY - 2, 22, 22);
        }
    } catch (e) { console.error(e); }

    // 6. Lembar Lampiran Foto Dokumentasi Kegiatan (Jika Tersedia)
    const activitiesWithPhotos = (activityReport.activities || []).filter(a => a.photoUrls && a.photoUrls.length > 0);
    if (activitiesWithPhotos.length > 0) {
        doc.addPage();
        let photoY = 20;
        doc.setFillColor(15, 23, 42);
        doc.rect(margin, photoY - 5, contentWidth, 7, 'F');
        doc.setTextColor(255);
        doc.setFont("times", "bold");
        doc.setFontSize(9.5);
        doc.text("V. LAMPIRAN DOKUMENTASI FOTO KEGIATAN LINGKUNGAN", margin + 2.5, photoY);
        doc.setTextColor(0);
        photoY += 10;

        for (const act of activitiesWithPhotos) {
            if (photoY > pageHeight - 65) {
                doc.addPage();
                photoY = 20;
            }

            doc.setFont("times", "bold");
            doc.setFontSize(9);
            doc.text(`• ${act.title} (${act.date}) - Lokasi: ${act.location}`, margin, photoY);
            photoY += 4;

            const photoWidth = isLandscape ? 58 : 50;
            const photoHeight = isLandscape ? 40 : 35;
            let currentX = margin;

            for (const pUrl of (act.photoUrls || []).slice(0, 3)) {
                try {
                    const pData = await getImageData(pUrl);
                    if (pData) {
                        doc.addImage(pData, 'JPEG', currentX, photoY, photoWidth, photoHeight);
                        currentX += photoWidth + 6;
                    }
                } catch (err) {
                    console.error("Gagal memuat foto lampiran:", err);
                }
            }
            photoY += photoHeight + 8;
        }
    }

    // Penomoran Halaman Terpadu
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFont("times", "italic");
        doc.setFontSize(8);
        doc.setTextColor(100);
        doc.text(
            `Halaman ${i} dari ${totalPages}  |  Laporan Bulanan Terpadu RT 02 Huntap Tondo 2 (${currentMonthLabel})`,
            centerX,
            pageHeight - 8,
            { align: "center" }
        );
    }

    const cleanMonth = (activityReport.month || 'periode').replace(/[^a-zA-Z0-9_-]/g, '_');
    doc.save(`Laporan_Terpadu_Satu_Kesatuan_RT02_${cleanMonth}.pdf`);
};


