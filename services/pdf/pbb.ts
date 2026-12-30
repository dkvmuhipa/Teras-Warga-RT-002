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

export const generatePBBReportPDF = async (houses: House[], year: string, customConfig?: PdfConfig) => {
    const config = customConfig || getActivePdfConfig();
    
    const doc = new jsPDF({ 
        orientation: "portrait", 
        unit: "mm", 
        format: "a4",
        compress: true 
    });

    // --- SORTING LOGIC ---
    // Urutkan alami berdasarkan Blok (C5 - C12) dan nomor rumah
    const sortedHouses = [...houses].sort((a, b) => naturalSortBlockAndNumber(a.block, a.number, b.block, b.number));

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;
    const contentWidth = pageWidth - (margin * 2);
    const centerX = pageWidth / 2;

    // Fetch Logo once
    let logoData = '';
    try {
        logoData = await getImageData(config.logo);
    } catch (e) { console.error(e); }

    // Statistics
    const totalResidents = sortedHouses.length;
    const takenCount = sortedHouses.filter(h => h.pbbStatus === 'Sudah Diambil').length;
    const pendingCount = totalResidents - takenCount;

    const drawHeader = (isFirstPage = false) => {
        if (isFirstPage) {
            // --- Professional Header (Kop Surat) ---
            if (logoData) {
                doc.addImage(logoData, 'PNG', 20, 10, 22, 28);
            }

            doc.setFont("times", "normal");
            doc.setFontSize(14);
            doc.setTextColor(0, 0, 0);
            doc.setDrawColor(0, 0, 0);

            doc.text(`PEMERINTAH KOTA ${config.kota || 'PALU'}`, centerX, 14, { align: "center" });
            doc.text(`KECAMATAN ${config.kecamatan || 'MANTIKULORE'}`, centerX, 20, { align: "center" });
            doc.text(`KELURAHAN ${config.kelurahan || 'TONDO'}`, centerX, 26, { align: "center" });
            doc.text(`PENGURUS ${config.rtName}`, centerX, 32, { align: "center" });

            doc.setFontSize(11);
            doc.text(`Alamat : ${config.rtAddress}`, centerX, 38, { align: "center" });

            // Double lines below header
            doc.setLineWidth(1.0);
            doc.line(margin, 42, pageWidth - margin, 42);
            doc.setLineWidth(0.3);
            doc.line(margin, 43, pageWidth - margin, 43);

            // Title
            doc.setFont("times", "bold");
            doc.setFontSize(12);
            doc.text(`DAFTAR PENERIMA SPPT PBB TAHUN ${year}`, centerX, 55, { align: "center" });
            const titleWidth = doc.getTextWidth(`DAFTAR PENERIMA SPPT PBB TAHUN ${year}`);
            doc.line(centerX - (titleWidth / 2), 56, centerX + (titleWidth / 2), 56);
            
            // Summary Stats (Solid and Clear)
            doc.setFont("times", "bold");
            doc.setFontSize(9);
            doc.setTextColor(0, 0, 0); // Black for Total
            doc.text(`TOTAL WARGA: ${totalResidents}`, margin + 5, 75);
            
            doc.setTextColor(0, 128, 0); // Dark Green for Taken
            doc.text(`SUDAH: ${takenCount}`, margin + (contentWidth / 2), 75, { align: "center" });
            
            doc.setTextColor(200, 0, 0); // Dark Red for Pending
            doc.text(`BELUM: ${pendingCount}`, pageWidth - margin - 5, 75, { align: "right" });
            
            doc.setDrawColor(200, 200, 200);
            doc.setLineWidth(0.2);
            doc.line(margin, 78, pageWidth - margin, 78);
            
            doc.setTextColor(0, 0, 0);
        } else {
            doc.setFont("times", "bold");
            doc.setFontSize(9);
            doc.setTextColor(100, 116, 139);
            doc.text(`PENGURUS ${config.rtName} | DAFTAR PENERIMA SPPT PBB TAHUN ${year} (Lanjutan)`, margin, 12);
            doc.setTextColor(0);
            doc.setLineWidth(0.2);
            doc.line(margin, 14, pageWidth - margin, 14);
        }
    };

    drawHeader(true);
    let y = 92;

    const colWidths = [8, 18, 69, 35, 40]; 
    const headers = ["NO", "UNIT/BLOK", "NAMA KEPALA KELUARGA (PENGHUNI)", "SUDAH/BELUM", "TANDA TANGAN"];
    
    const drawTableHeaders = (startY: number) => {
        doc.setFillColor(40, 40, 40); // Darker for better contrast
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
        const houseBlock = (house.block || '').toString().trim().toUpperCase();
        const isNewBlock = houseBlock !== currentBlock;
        
        if (isNewBlock) {
            currentBlock = houseBlock;
            
            // Check for page break before block header
            if (y > 270) {
                doc.addPage();
                drawHeader(false);
                y = 22;
                drawTableHeaders(y);
                y += 9;
            }

            // Draw Block Header Row
            doc.setFillColor(240, 240, 240);
            doc.rect(margin, y - 6, contentWidth, 8, 'F');
            doc.setFont("times", "bold");
            doc.setTextColor(0);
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
            
            // Re-draw block header on new page if item continues
            doc.setFillColor(240, 240, 240);
            doc.rect(margin, y - 6, contentWidth, 8, 'F');
            doc.setFont("times", "bold");
            doc.text(`BLOK ${houseBlock} (Lanjutan)`, margin + 5, y);
            doc.setFont("times", "normal");
            y += 8;
        }

        let curX = margin;
        
        // No
        doc.text((index + 1).toString(), curX + (colWidths[0] / 2), y, { align: "center" });
        curX += colWidths[0];

        // Unit
        doc.text(`${house.block}-${house.number}`, curX + (colWidths[1] / 2), y, { align: "center" });
        curX += colWidths[1];

        // Name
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

        // Status
        const isTaken = house.pbbStatus === 'Sudah Diambil';
        if (isTaken) {
            doc.setTextColor(0, 128, 0); // Darker Green
            doc.setFont("times", "bold");
        } else {
            doc.setTextColor(80, 80, 80); // Darker Grey
        }
        doc.text(isTaken ? "[v] Sudah" : "[  ] Belum", curX + (colWidths[3] / 2), y, { align: "center" });
        doc.setTextColor(0, 0, 0);
        doc.setFont("times", "normal");
        curX += colWidths[3];

        // Signature Box
        doc.setDrawColor(200, 200, 200);
        doc.rect(curX + 2, y - 5, colWidths[4] - 4, 7, 'S');
        if (!isTaken) {
            doc.setFontSize(6);
            doc.setTextColor(180, 180, 180);
            doc.text(`${index + 1}.`, curX + 4, y);
            doc.setFontSize(9);
            doc.setTextColor(0, 0, 0);
        }

        // Thin separator
        doc.setDrawColor(240, 240, 240);
        doc.line(margin, y + 2, pageWidth - margin, y + 2);

        y += 8;
    });

    // Signature Area
    const dateString = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    if (y > 240) {
        doc.addPage();
        y = 30;
    } else {
        y += 15;
    }

    const signX = pageWidth - 60;
    doc.setFont("times", "normal");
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

    // Footer
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setFont("times", "italic");
        doc.setTextColor(150, 150, 150);
        doc.text(`Halaman ${i} dari ${totalPages} - Laporan SPPT PBB ${year}`, centerX, pageHeight - 10, { align: "center" });
    }

    doc.save(`Laporan_PBB_${year}.pdf`);
};


export interface PBBRecapPrintOptions {
    orientation?: 'landscape' | 'portrait';
    columns?: {
        no?: boolean;
        unit?: boolean;
        headOfFamily?: boolean;
        nop?: boolean;
        taxpayerName?: boolean;
        proofAtRt?: boolean;
        paymentStatus?: boolean;
        paidDate?: boolean;
        spptAtRt?: boolean;
        takenStatus?: boolean;
        signatureCol?: boolean;
        notes?: boolean;
    };
    showStatsBar?: boolean;
    groupByBlock?: boolean;
    showSignatureBlock?: boolean;
    customTitle?: string;
}


export const generatePBBRecapPDF = async (
    houses: House[], 
    year: string, 
    customConfig?: PdfConfig,
    options?: PBBRecapPrintOptions
) => {
    const config = customConfig || getActivePdfConfig();
    const isLandscape = (options?.orientation || 'landscape') === 'landscape';
    
    const doc = new jsPDF({ 
        orientation: isLandscape ? "landscape" : "portrait", 
        unit: "mm", 
        format: "a4",
        compress: true 
    });

    // Urutkan alami berdasarkan Blok (C5 - C12) dan nomor rumah
    const sortedHouses = [...houses].sort((a, b) => naturalSortBlockAndNumber(a.block, a.number, b.block, b.number));

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 15;
    const contentWidth = pageWidth - (margin * 2);
    const centerX = pageWidth / 2;

    let logoData = '';
    try {
        logoData = await getImageData(config.logo);
    } catch (e) { console.error(e); }

    const totalResidents = sortedHouses.length;
    const proofCount = sortedHouses.filter(h => h.pbbProofAtRt === 'Ada di RT').length;
    const paidCount = sortedHouses.filter(h => h.pbbPaymentStatus === 'Lunas').length;
    const unpaidCount = totalResidents - paidCount;
    const spptCount = sortedHouses.filter(h => h.pbbSpptAtRt === 'Ada di RT').length;
    const takenCount = sortedHouses.filter(h => h.pbbStatus === 'Sudah Diambil').length;
    const pctPaid = totalResidents > 0 ? Math.round((paidCount / totalResidents) * 100) : 0;

    // --- Official Standard Kop & Header ---
    const drawHeader = (isFirstPage = false) => {
        if (isFirstPage) {
            // Official Logo
            if (logoData) {
                doc.addImage(logoData, 'PNG', margin + 2, 9, 22, 28);
            }

            // Standard Indonesian Official Kop Surat
            doc.setFont("times", "bold");
            doc.setFontSize(13);
            doc.setTextColor(0, 0, 0);

            doc.text(`PEMERINTAH KOTA ${config.kota?.toUpperCase() || 'PALU'}`, centerX, 14, { align: "center" });
            doc.text(`KECAMATAN ${config.kecamatan?.toUpperCase() || 'MANTIKULORE'}`, centerX, 20, { align: "center" });
            doc.text(`KELURAHAN ${config.kelurahan?.toUpperCase() || 'TONDO'}`, centerX, 26, { align: "center" });
            doc.text(`PENGURUS ${config.rtName?.toUpperCase() || 'RT 002 / RW 002'}`, centerX, 32, { align: "center" });

            doc.setFont("times", "normal");
            doc.setFontSize(9.5);
            doc.text(`Sekretariat: ${config.rtAddress}${config.rtPhone ? ' | Telp/WA: ' + config.rtPhone : ''}`, centerX, 38, { align: "center" });

            // Official Double Divider Lines
            doc.setDrawColor(0, 0, 0);
            doc.setLineWidth(0.9);
            doc.line(margin, 41.5, pageWidth - margin, 41.5);
            doc.setLineWidth(0.25);
            doc.line(margin, 42.5, pageWidth - margin, 42.5);

            // Document Title
            const titleText = options?.customTitle || `DAFTAR REKAPITULASI & PENDATAAN REALISASI SPPT PBB TAHUN ${year}`;
            doc.setFont("times", "bold");
            doc.setFontSize(11.5);
            doc.text(titleText, centerX, 49.5, { align: "center" });

            // Stats KPI Bar (if enabled)
            if (options?.showStatsBar !== false) {
                const barY = 53.5;
                const barH = 7.5;
                doc.setFillColor(248, 250, 252);
                doc.rect(margin, barY, contentWidth, barH, 'F');
                doc.setDrawColor(226, 232, 240);
                doc.rect(margin, barY, contentWidth, barH, 'S');

                doc.setFont("times", "bold");
                doc.setFontSize(8);

                if (isLandscape) {
                    doc.setTextColor(15, 23, 42);
                    doc.text(`TOTAL: ${totalResidents} UNIT`, margin + 4, barY + 5);

                    doc.setTextColor(2, 132, 199);
                    doc.text(`BUKTI DI RT: ${proofCount} UNIT`, margin + 45, barY + 5);

                    doc.setTextColor(16, 185, 129);
                    doc.text(`LUNAS: ${paidCount} UNIT (${pctPaid}%)`, margin + 105, barY + 5);

                    doc.setTextColor(225, 29, 72);
                    doc.text(`BELUM LUNAS: ${unpaidCount} UNIT`, margin + 165, barY + 5);

                    doc.setTextColor(100, 116, 139);
                    doc.text(`SPPT DI RT: ${spptCount} | DIAMBIL: ${takenCount}`, pageWidth - margin - 4, barY + 5, { align: "right" });
                } else {
                    doc.setTextColor(15, 23, 42);
                    doc.text(`TOTAL: ${totalResidents} UNIT`, margin + 3, barY + 5);

                    doc.setTextColor(2, 132, 199);
                    doc.text(`BUKTI: ${proofCount}`, margin + 38, barY + 5);

                    doc.setTextColor(16, 185, 129);
                    doc.text(`LUNAS: ${paidCount} (${pctPaid}%)`, margin + 74, barY + 5);

                    doc.setTextColor(225, 29, 72);
                    doc.text(`BELUM: ${unpaidCount}`, margin + 115, barY + 5);

                    doc.setTextColor(100, 116, 139);
                    doc.text(`SPPT: ${spptCount}`, pageWidth - margin - 3, barY + 5, { align: "right" });
                }
                doc.setTextColor(0, 0, 0);
            }
        } else {
            // Continuation Running Header
            doc.setFont("times", "bold");
            doc.setFontSize(8.5);
            doc.setTextColor(71, 85, 105);
            doc.text(`PENGURUS ${config.rtName?.toUpperCase()} | REKAPITULASI PENDATAAN SPPT PBB TAHUN ${year} (Lanjutan)`, margin, 11);
            doc.setDrawColor(203, 213, 225);
            doc.setLineWidth(0.25);
            doc.line(margin, 13.5, pageWidth - margin, 13.5);
        }
    };

    drawHeader(true);

    // Dynamic Columns Selection & Scaling
    const colOptions = options?.columns || {};
    const isColEnabled = (id: string, defVal = true) => {
        if (colOptions && id in colOptions) {
            return !!(colOptions as any)[id];
        }
        return defVal;
    };

    interface ColDef {
        id: string;
        header: string;
        baseWidth: number;
        align: 'left' | 'center' | 'right';
        getValue: (house: House, index: number) => { 
            text: string; 
            fontName?: 'times' | 'courier';
            fontStyle?: 'normal' | 'bold' | 'italic';
            fontSize?: number;
            color?: [number, number, number];
        };
    }

    const availableColumns: ColDef[] = [
        {
            id: 'no',
            header: 'NO',
            baseWidth: 9,
            align: 'center',
            getValue: (h, idx) => ({ text: (idx + 1).toString(), color: [100, 116, 139] })
        },
        {
            id: 'unit',
            header: 'UNIT',
            baseWidth: 16,
            align: 'center',
            getValue: h => ({ text: `${h.block}-${h.number}`, fontStyle: 'bold', color: [15, 23, 42] })
        },
        {
            id: 'headOfFamily',
            header: 'NAMA KEPALA KELUARGA',
            baseWidth: 44,
            align: 'left',
            getValue: h => ({ text: (h.headOfFamily || "-").toUpperCase(), color: [15, 23, 42] })
        },
        {
            id: 'nop',
            header: 'NOMOR OBJEK PAJAK (NOP)',
            baseWidth: 41,
            align: 'left',
            getValue: h => ({ text: h.pbbNop || "-", fontName: 'courier', fontStyle: 'bold', fontSize: 7.2, color: [15, 23, 42] })
        },
        {
            id: 'taxpayerName',
            header: 'NAMA WP DI SPPT',
            baseWidth: 38,
            align: 'left',
            getValue: h => ({ text: (h.pbbTaxpayerName || h.headOfFamily || "-").toUpperCase(), color: [30, 41, 59] })
        },
        {
            id: 'proofAtRt',
            header: 'BUKTI DI RT',
            baseWidth: 24,
            align: 'center',
            getValue: h => {
                const hasProof = h.pbbProofAtRt === 'Ada di RT';
                return { 
                    text: hasProof ? "Ada di RT" : "Belum Ada", 
                    fontStyle: hasProof ? 'bold' : 'normal', 
                    color: hasProof ? [2, 132, 199] : [148, 163, 184] 
                };
            }
        },
        {
            id: 'paymentStatus',
            header: 'STATUS BAYAR',
            baseWidth: 23,
            align: 'center',
            getValue: h => {
                const isPaid = h.pbbPaymentStatus === 'Lunas';
                return { 
                    text: isPaid ? "LUNAS" : "BELUM", 
                    fontStyle: 'bold', 
                    color: isPaid ? [16, 185, 129] : [225, 29, 72] 
                };
            }
        },
        {
            id: 'paidDate',
            header: 'TGL BAYAR',
            baseWidth: 22,
            align: 'center',
            getValue: h => ({ text: h.pbbPaidDate || "-", fontSize: 7.5, color: [100, 116, 139] })
        },
        {
            id: 'spptAtRt',
            header: 'SPPT DI RT',
            baseWidth: 23,
            align: 'center',
            getValue: h => {
                const atRt = h.pbbSpptAtRt === 'Ada di RT';
                return { 
                    text: atRt ? "Ada di RT" : "Belum", 
                    color: atRt ? [15, 23, 42] : [148, 163, 184] 
                };
            }
        },
        {
            id: 'takenStatus',
            header: 'AMBIL WARGA',
            baseWidth: 24,
            align: 'center',
            getValue: h => {
                const taken = h.pbbStatus === 'Sudah Diambil';
                return { 
                    text: taken ? "Sudah Diambil" : "Belum", 
                    color: taken ? [16, 185, 129] : [100, 116, 139] 
                };
            }
        },
        {
            id: 'signatureCol',
            header: 'PARAF WARGA',
            baseWidth: 26,
            align: 'center',
            getValue: (h, idx) => ({ text: `${idx + 1}. .........`, fontSize: 7, color: [148, 163, 184] })
        },
        {
            id: 'notes',
            header: 'KETERANGAN',
            baseWidth: 28,
            align: 'left',
            getValue: h => ({ text: h.pbbNotes || "-", fontSize: 7.5, color: [100, 116, 139] })
        }
    ];

    const activeColumns = availableColumns.filter(c => {
        if (c.id === 'no') return true;
        if (c.id === 'signatureCol') return isColEnabled('signatureCol', false);
        if (c.id === 'notes') return isColEnabled('notes', false);
        return isColEnabled(c.id, true);
    });

    const totalBaseWidth = activeColumns.reduce((sum, c) => sum + c.baseWidth, 0);
    const colWidths = activeColumns.map(c => (c.baseWidth / totalBaseWidth) * contentWidth);

    let y = (options?.showStatsBar !== false) ? 68.5 : 57.5;
    const maxTableY = pageHeight - (margin + 8);

    const drawTableHeaders = (startY: number) => {
        doc.setFillColor(30, 41, 59);
        doc.rect(margin, startY - 5, contentWidth, 7.5, 'F');
        
        doc.setFont("times", "bold");
        doc.setFontSize(7.5);
        doc.setTextColor(255, 255, 255);
        let curX = margin;
        activeColumns.forEach((col, i) => {
            const width = colWidths[i];
            const xPos = col.align === "center" ? curX + (width / 2) : curX + 2;
            doc.text(col.header, xPos, startY, { align: col.align });
            curX += width;
        });
    };

    drawTableHeaders(y);
    y += 7.5;

    let currentBlock = "";

    sortedHouses.forEach((house, index) => {
        const houseBlock = (house.block || '').toString().toUpperCase();
        const isNewBlock = houseBlock !== currentBlock;
        
        if (options?.groupByBlock !== false && isNewBlock) {
            currentBlock = houseBlock;
            
            if (y > maxTableY - 10) {
                doc.addPage();
                drawHeader(false);
                y = 19;
                drawTableHeaders(y);
                y += 7.5;
            }

            doc.setFillColor(241, 245, 249);
            doc.rect(margin, y - 5, contentWidth, 6, 'F');
            doc.setFont("times", "bold");
            doc.setFontSize(8);
            doc.setTextColor(15, 23, 42);
            doc.text(`WILAYAH BLOK ${houseBlock}`, margin + 3, y - 1);
            doc.setFont("times", "normal");
            y += 6;
        }

        if (y > maxTableY) {
            doc.addPage();
            drawHeader(false);
            y = 19;
            drawTableHeaders(y);
            y += 7.5;
        }

        let curX = margin;
        activeColumns.forEach((col, i) => {
            const width = colWidths[i];
            const item = col.getValue(house, index);
            
            doc.setFont(item.fontName || "times", item.fontStyle || "normal");
            doc.setFontSize(item.fontSize || 8);
            if (item.color) {
                doc.setTextColor(item.color[0], item.color[1], item.color[2]);
            } else {
                doc.setTextColor(0, 0, 0);
            }

            let renderedText = item.text;
            const maxTextWidth = width - 2.5;
            if (doc.getTextWidth(renderedText) > maxTextWidth) {
                const chunks = doc.splitTextToSize(renderedText, maxTextWidth);
                renderedText = (chunks[0] || '').slice(0, -2) + '..';
            }

            const xPos = col.align === 'center' ? curX + (width / 2) : curX + 1.5;
            doc.text(renderedText, xPos, y, { align: col.align });
            curX += width;
        });

        // Row Separator Line
        doc.setDrawColor(241, 245, 249);
        doc.setLineWidth(0.2);
        doc.line(margin, y + 2, pageWidth - margin, y + 2);

        y += 6.5;
    });

    // Signature Area
    if (options?.showSignatureBlock !== false) {
        const dateString = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
        if (y > pageHeight - 55) {
            doc.addPage();
            drawHeader(false);
            y = 25;
        } else {
            y += 10;
        }

        const signX = pageWidth - (isLandscape ? 55 : 45);
        doc.setFont("times", "normal");
        doc.setFontSize(9.5);
        doc.setTextColor(0, 0, 0);
        doc.text(`${config.kota || 'Palu'}, ${dateString}`, signX, y, { align: "center" });
        y += 5;
        doc.text(`Ketua ${config.rtName}`, signX, y, { align: "center" });
        
        const signSpaceY = y + 2;
        y += 20;
        doc.setFont("times", "bold");
        doc.text(config.rtChairman, signX, y, { align: "center" });
        const chairmanWidth = doc.getTextWidth(config.rtChairman);
        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(0.3);
        doc.line(signX - (chairmanWidth / 2), y + 1.2, signX + (chairmanWidth / 2), y + 1.2);

        try {
            if (config.signature) {
                const signImg = await getImageData(config.signature);
                if (signImg) doc.addImage(signImg, 'PNG', signX - 12, signSpaceY + 1, 24, 16);
            }
            if (config.stamp) {
                const stampImg = await getImageData(config.stamp);
                if (stampImg) doc.addImage(stampImg, 'PNG', signX - 22, signSpaceY - 1, 18, 18);
            }
        } catch (e) { console.error(e); }
    }

    // Page Numbers
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFontSize(7.5);
        doc.setFont("times", "italic");
        doc.setTextColor(148, 163, 184);
        doc.text(`Halaman ${i} dari ${totalPages} — Rekapitulasi SPPT PBB ${year} | Sistem Informasi Warga ${config.rtName}`, centerX, pageHeight - 6, { align: "center" });
    }

    doc.save(`Rekapitulasi_SPPT_PBB_${year}.pdf`);
};

