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
import { generateSuratPengantar } from "./letters";

export const generateResidentReportPDF = async (houses: House[], customConfig?: PdfConfig, selectedCols?: string[]) => {
    const config = customConfig || getActivePdfConfig();
    
    const doc = new jsPDF({ 
        orientation: "landscape", 
        unit: "mm", 
        format: "a4",
        compress: true 
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 15;
    const contentWidth = pageWidth - (margin * 2);
    const centerX = pageWidth / 2;

    // Fetch Logo once
    let logoData = '';
    try {
        logoData = await getImageData(config.logo);
    } catch (e) { console.error(e); }

    const drawHeader = (isFirstPage = false) => {
        if (isFirstPage) {
            if (logoData) {
                doc.addImage(logoData, 'PNG', 15, 10, 22, 28);
            }

            doc.setFont("times", "bold");
            doc.setFontSize(14);
            doc.text(`PEMERINTAH KOTA ${config.kota || 'PALU'}`, centerX, 14, { align: "center" });
            doc.text(`KECAMATAN ${config.kecamatan || 'MANTIKULORE'}`, centerX, 20, { align: "center" });
            doc.text(`KELURAHAN ${config.kelurahan || 'TONDO'}`, centerX, 26, { align: "center" });
            doc.text(`PENGURUS ${config.rtName}`, centerX, 32, { align: "center" });
            doc.setFont("times", "normal");
            doc.setFontSize(10);
            doc.text(`Alamat : ${config.rtAddress}`, centerX, 38, { align: "center" });

            doc.setLineWidth(0.8);
            doc.line(margin, 42, pageWidth - margin, 42);
            doc.setLineWidth(0.2);
            doc.line(margin, 43, pageWidth - margin, 43);
        } else {
            doc.setFont("times", "bold");
            doc.setFontSize(9);
            doc.setTextColor(100, 116, 139); // Slate-500
            doc.text(`PENGURUS ${config.rtName} | DAFTAR INDUK DATA WARGA (Lanjutan)`, margin, 12);
            doc.setTextColor(0);
            doc.setLineWidth(0.2);
            doc.line(margin, 14, pageWidth - margin, 14);
        }
    };

    drawHeader(true);
    
    doc.setFont("times", "bold");
    doc.setFontSize(12);
    doc.text("DAFTAR INDUK DATA WARGA", centerX, 52, { align: "center" });
    doc.setFontSize(9);
    doc.setFont("times", "normal");
    doc.text(`Dicetak pada: ${new Date().toLocaleString('id-ID')}`, pageWidth - margin, 52, { align: "right" });

    let y = 60;
    
    // Configurable PDF Column Definitions
    const allPdfCols = [
        { id: 'block', label: "BLOK", baseWidth: 10, halign: 'center' },
        { id: 'number', label: "NO. RUMAH", baseWidth: 12, halign: 'center' },
        { id: 'headOfFamily', label: "NAMA KEPALA KELUARGA (PENGHUNI)", baseWidth: 42, halign: 'left' },
        { id: 'gender', label: "L/P", baseWidth: 8, halign: 'center' },
        { id: 'birthDate', label: "TGL LAHIR", baseWidth: 16, halign: 'center' },
        { id: 'religion', label: "AGAMA", baseWidth: 14, halign: 'center' },
        { id: 'ownerName', label: "PEMILIK RUMAH", baseWidth: 36, halign: 'left' },
        { id: 'ownerPhone', label: "NO. HP PEMILIK", baseWidth: 22, halign: 'center' },
        { id: 'phone', label: "TELEPON / WA", baseWidth: 22, halign: 'center' },
        { id: 'status', label: "STATUS HUNIAN", baseWidth: 18, halign: 'center' },
        { id: 'residenceType', label: "KEPENGHUNIAN", baseWidth: 18, halign: 'center' },
        { id: 'occupants', label: "JIWA", baseWidth: 9, halign: 'center' },
        { id: 'education', label: "PENDIDIKAN", baseWidth: 16, halign: 'center' },
        { id: 'jobCategory', label: "PEKERJAAN", baseWidth: 22, halign: 'left' },
        { id: 'economicStatus', label: "EKONOMI", baseWidth: 16, halign: 'center' },
        { id: 'isVerified', label: "STATUS DATA", baseWidth: 14, halign: 'center' },
        { id: 'joiningDate', label: "MENEMPATI", baseWidth: 16, halign: 'center' },
        { id: 'businessName', label: "NAMA USAHA", baseWidth: 28, halign: 'left' },
        { id: 'businessCategory', label: "BIDANG USAHA", baseWidth: 22, halign: 'left' },
        { id: 'businessLocation', label: "LOKASI USAHA", baseWidth: 18, halign: 'center' },
        { id: 'businessPhone', label: "WA USAHA", baseWidth: 20, halign: 'center' },
        { id: 'ktpStatus', label: "STATUS KTP", baseWidth: 22, halign: 'center' },
        { id: 'addressKtp', label: "ALAMAT KTP", baseWidth: 38, halign: 'left' },
        { id: 'nik', label: "NIK", baseWidth: 30, halign: 'center' },
        { id: 'kkNumber', label: "NO. KK", baseWidth: 30, halign: 'center' },
        { id: 'ownerRelationship', label: "HUB. PEMILIK", baseWidth: 20, halign: 'center' },
        { id: 'buildingCondition', label: "KONDISI FISIK", baseWidth: 18, halign: 'center' },
        { id: 'certificateStatus', label: "SERTIFIKAT", baseWidth: 16, halign: 'center' },
        { id: 'hasStructuralModification', label: "RENOVASI", baseWidth: 16, halign: 'center' },
        { id: 'pdamStatus', label: "METERAN AIR", baseWidth: 18, halign: 'center' },
        { id: 'pdamMeterNumber', label: "NO. METERAN", baseWidth: 22, halign: 'center' }
    ];

    let selectedDefs = allPdfCols;
    if (selectedCols && selectedCols.length > 0) {
        selectedDefs = allPdfCols.filter(col => selectedCols.includes(col.id));
    }
    if (selectedDefs.length === 0) {
        // Fallback: at least show Blok, No Rumah, Nama KK, Status, Jml Penghuni
        selectedDefs = [allPdfCols[0], allPdfCols[1], allPdfCols[2], allPdfCols[9], allPdfCols[11]];
    }

    // Explicit friendly line-broken labels for narrow table headers
    const colLabels: Record<string, string> = {
        block: "BLOK",
        number: "NO.\nRUMAH",
        headOfFamily: "KEPALA KELUARGA\n(PENGHUNI)",
        gender: "L/P",
        birthDate: "TGL LAHIR",
        religion: "AGAMA",
        ownerName: "PEMILIK RUMAH",
        ownerPhone: "NO. HP PEMILIK",
        phone: "TELEPON / WA",
        status: "STATUS\nHUNIAN",
        residenceType: "KEPENG-\nHUNIAN",
        occupants: "JIWA",
        education: "PENDIDIKAN",
        jobCategory: "PEKERJAAN",
        economicStatus: "EKONOMI",
        isVerified: "STATUS\nDATA",
        joiningDate: "MENEMPATI",
        businessName: "NAMA USAHA",
        businessCategory: "BIDANG USAHA",
        businessLocation: "LOKASI USAHA",
        businessPhone: "WA USAHA",
        ktpStatus: "STATUS\nKTP",
        addressKtp: "ALAMAT SESUAI KTP",
        nik: "NIK",
        kkNumber: "NO. KK",
        ownerRelationship: "HUBUNGAN\nPEMILIK",
        buildingCondition: "KONDISI\nFISIK",
        certificateStatus: "SERTIFIKAT",
        hasStructuralModification: "RENOVASI",
        pdamStatus: "METERAN\nAIR",
        pdamMeterNumber: "NO. METERAN"
    };

    const headers = [
        'NO',
        ...selectedDefs.map(c => colLabels[c.id] || c.label)
    ];

    // Determine font sizes and paddings adaptively based on column count
    const colCount = selectedDefs.length + 1;
    let tableFontSize = 7.5;
    let headFontSize = 8;
    let cellPad = { top: 1.5, right: 1, bottom: 1.5, left: 1 };
    if (colCount > 12) {
        tableFontSize = 6.2;
        headFontSize = 6.8;
        cellPad = { top: 1, right: 0.6, bottom: 1, left: 0.6 };
    } else if (colCount > 8) {
        tableFontSize = 7;
        headFontSize = 7.5;
        cellPad = { top: 1.2, right: 0.8, bottom: 1.2, left: 0.8 };
    }

    // Build column widths and alignments proportionally across contentWidth
    const noBaseWidth = 7;
    const totalBaseWidth = selectedDefs.reduce((sum, c) => sum + c.baseWidth, 0) + noBaseWidth;
    const colStyles: Record<number, any> = {
        0: { cellWidth: (noBaseWidth / totalBaseWidth) * contentWidth, halign: 'center' }
    };
    selectedDefs.forEach((col, idx) => {
        colStyles[idx + 1] = {
            cellWidth: (col.baseWidth / totalBaseWidth) * contentWidth,
            halign: (col as any).halign || 'left'
        };
    });

    // Build sorted table body with block separators
    const sortedHouses = [...houses].sort((a,b) => naturalSortBlockAndNumber(a.block, a.number, b.block, b.number));
    const tableBody: any[] = [];
    let currentBlock = '';
    let residentNo = 0;

    sortedHouses.forEach((h) => {
        const houseBlock = (h.block || '').toUpperCase();
        if (houseBlock !== currentBlock) {
            currentBlock = houseBlock;
            tableBody.push([
                {
                    content: `BLOK ${houseBlock}`,
                    colSpan: headers.length,
                    styles: {
                        fillColor: [241, 245, 249],
                        textColor: [15, 23, 42],
                        fontStyle: 'bold',
                        halign: 'left',
                        cellPadding: { top: 1.6, bottom: 1.6, left: 2 }
                    }
                }
            ]);
        }

        residentNo++;
        const row = [residentNo.toString()];

        selectedDefs.forEach(header => {
            const val = h[header.id as keyof House];
            if (header.id === 'status') {
                row.push(h.status === 'Occupied' ? 'DIHUNI' : h.status === 'Empty' ? 'KOSONG' : h.status === 'Business' ? 'USAHA' : 'MENGUNJUNGI');
            } else if (header.id === 'isVerified') {
                row.push(h.isVerified ? 'VERIF' : 'PENDING');
            } else if (header.id === 'headOfFamily' || header.id === 'ownerName') {
                row.push((val?.toString() || '-').toUpperCase());
            } else if (header.id === 'occupants') {
                row.push((h.occupants || 0).toString());
            } else if (header.id === 'residenceType') {
                row.push(h.status === 'Empty' ? '-' : (val?.toString() || '-'));
            } else if (header.id === 'joiningDate') {
                row.push(h.joiningDate ? h.joiningDate.split('T')[0] : (h.createdAt ? h.createdAt.split('T')[0] : '-'));
            } else if (header.id === 'businessName') {
                row.push((h.businessName || (h.hasBusiness ? 'Ada Usaha' : '-')).toUpperCase());
            } else if (header.id === 'businessCategory') {
                row.push(h.businessCategory || '-');
            } else if (header.id === 'businessLocation') {
                row.push(h.businessLocation || '-');
            } else if (header.id === 'businessPhone') {
                row.push(h.businessPhone || h.phone || '-');
            } else if (header.id === 'ktpStatus') {
                row.push(h.ktpStatus || (h.addressKtp && (h.addressKtp.toLowerCase().includes('tondo') || h.addressKtp.toLowerCase().includes('pue lombe')) ? 'Sesuai' : (h.addressKtp ? 'Luar Wilayah' : '-')));
            } else if (header.id === 'addressKtp') {
                row.push(h.addressKtp || '-');
            } else if (header.id === 'nik') {
                row.push(h.nik || '-');
            } else if (header.id === 'kkNumber') {
                row.push(h.kkNumber || '-');
            } else if (header.id === 'ownerRelationship') {
                row.push(h.ownerRelationship || (h.residenceType === 'Tetap' ? 'Diri Sendiri' : '-'));
            } else if (header.id === 'buildingCondition') {
                row.push(h.buildingCondition || 'Baik');
            } else if (header.id === 'certificateStatus') {
                row.push(h.certificateStatus || 'Tidak');
            } else if (header.id === 'hasStructuralModification') {
                row.push(h.hasStructuralModification ? 'Ya' : 'Tidak');
            } else if (header.id === 'pdamStatus') {
                row.push(h.pdamStatus || 'Terpasang');
            } else if (header.id === 'pdamMeterNumber') {
                row.push(h.pdamMeterNumber || '-');
            } else {
                row.push(val?.toString() || '-');
            }
        });

        tableBody.push(row);
    });

    autoTable(doc, {
        head: [headers],
        body: tableBody,
        startY: 57,
        margin: { left: margin, right: margin, bottom: 20 },
        theme: 'grid',
        tableWidth: 'auto',
        styles: {
            font: 'times',
            fontSize: tableFontSize,
            cellPadding: cellPad,
            lineColor: [226, 232, 240],
            lineWidth: 0.1,
            textColor: [51, 65, 85],
            valign: 'middle',
            overflow: 'linebreak'
        },
        headStyles: {
            fillColor: [30, 41, 59], // Slate 900
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            fontSize: headFontSize,
            halign: 'center',
            valign: 'middle',
            lineWidth: 0.1,
            lineColor: [51, 65, 85]
        },
        columnStyles: colStyles,
        alternateRowStyles: {
            fillColor: [248, 250, 252]
        },
        didParseCell: (data) => {
            if (data.section === 'body') {
                const colIdx = data.column.index;
                if (colIdx > 0) {
                    const colDef = selectedDefs[colIdx - 1];
                    const text = String(data.cell.raw || '');
                    if (colDef?.id === 'status') {
                        if (text === 'DIHUNI') {
                            data.cell.styles.textColor = [2, 132, 199];
                            data.cell.styles.fontStyle = 'bold';
                        } else if (text === 'KOSONG') {
                            data.cell.styles.textColor = [100, 116, 139];
                            data.cell.styles.fontStyle = 'bold';
                        } else if (text === 'USAHA') {
                            data.cell.styles.textColor = [217, 119, 6];
                            data.cell.styles.fontStyle = 'bold';
                        }
                    } else if (colDef?.id === 'residenceType') {
                        if (text === 'Tetap') {
                            data.cell.styles.textColor = [15, 118, 110];
                            data.cell.styles.fontStyle = 'bold';
                        } else if (text === 'Kontrak' || text === 'Sewa' || text === 'Kost') {
                            data.cell.styles.textColor = [180, 83, 9];
                            data.cell.styles.fontStyle = 'bold';
                        } else if (text === 'Keluarga' || text === 'Rumah Keluarga') {
                            data.cell.styles.textColor = [79, 70, 229];
                            data.cell.styles.fontStyle = 'bold';
                        }
                    }
                }
            }
        },
        didDrawPage: (data) => {
            if (data.pageNumber > 1) {
                drawHeader(false);
            }
        }
    });

    y = (doc as any).lastAutoTable?.finalY || 150;

    // Statistics / Summary Block (Rekapitulasi Data Status Hunian & Kepenghunian)
    if (y > pageHeight - 105) {
        doc.addPage();
        drawHeader(false);
        y = 22;
    } else {
        y += 8;
    }

    doc.setFillColor(248, 250, 252); // Slate 50 background
    doc.setDrawColor(226, 232, 240); // Slate 200 border
    doc.setLineWidth(0.2);
    doc.rect(margin, y, contentWidth, 60, 'FD');

    doc.setFont("times", "bold");
    doc.setFontSize(10);
    doc.setTextColor(0); // Pure black
    doc.text("REKAPITULASI STATUS HUNIAN & KEPENGHUNIAN", margin + 4, y + 6);

    doc.setFont("times", "normal");
    doc.setFontSize(9);
    doc.setTextColor(0); // Pure black

    const totalHouses = houses.length;
    const occupiedCount = houses.filter(h => h.status === 'Occupied').length;
    const emptyCount = houses.filter(h => h.status === 'Empty').length;
    const businessCount = houses.filter(h => h.status === 'Business').length;

    const tetaps = houses.filter(h => h.status !== 'Empty' && h.residenceType === 'Tetap').length;
    const sewas = houses.filter(h => h.status !== 'Empty' && h.residenceType === 'Sewa').length;
    const keluargas = houses.filter(h => h.status !== 'Empty' && h.residenceType === 'Rumah Keluarga').length;

    const visitingCount = houses.filter(h => h.status === 'Visiting').length;
    const totalKepenghunian = tetaps + sewas + keluargas;

    const row1Txt = `Status Hunian      :  Total Rumah = ${totalHouses}  |  Dihuni = ${occupiedCount}  |  Kosong = ${emptyCount}  |  Usaha = ${businessCount}  |  Mengunjungi = ${visitingCount}`;
    const row2Txt = `Status Kepenghunian :  Total KK Menghuni = ${totalKepenghunian}  |  SK Tetap = ${tetaps}  |  Sewa / Kontrak = ${sewas}  |  Keluarga = ${keluargas}`;

    doc.text(row1Txt, margin + 4, y + 13);
    doc.text(row2Txt, margin + 4, y + 20);

    // Decorative explanation line
    doc.setDrawColor(226, 232, 240); // Slate 200
    doc.line(margin + 4, y + 24, margin + contentWidth - 4, y + 24);

    doc.setFontSize(8.5); // Clearer 8.5 font size
    doc.setTextColor(0); // Pure black for high contrast and readability as requested

    const notes = [
        { label: "* Catatan:", text: ' Rumah dengan status "Belum Dihuni (Kosong)" otomatis dikecualikan (tidak dihitung) dari persentase Status Kepenghunian.' },
        { label: "* Status Tetap (SK Tetap):", text: " Rumah ditempati sendiri secara sah oleh pemilik utamanya (bukan penyewa atau keluarga jauh)." },
        { label: "* Status Sewa / Kontrak:", text: " Warga yang menyewa atau mengontrak rumah." },
        { label: "* Status Rumah Keluarga:", text: " Warga yang menempati dan menggunakan rumah milik keluarga atau kerabat dekat." },
        { label: "* Status Mengunjungi:", text: " Rumah/warga dengan status tinggal sementara atau hanya berkunjung/silaturahmi untuk waktu terbatas." }
    ];

    let noteY = y + 29;
    notes.forEach(note => {
        doc.setFont("times", "bold");
        doc.text(note.label, margin + 4, noteY);
        const labelWidth = doc.getTextWidth(note.label);
        doc.setFont("times", "normal");
        doc.text(note.text, margin + 4 + labelWidth, noteY);
        noteY += 6;
    });

    // Reset style
    doc.setFont("times", "normal");
    doc.setTextColor(0);

    y += 66;

    // Signature Block
    if (y > pageHeight - 50) {
        doc.addPage();
        drawHeader(false);
        y = 22;
    } else {
        y += 15;
    }

    const signX = pageWidth - 60;
    doc.setFontSize(10);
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

    // Page Numbers
    const totalPages = doc.getNumberOfPages();
    for(let j = 1; j <= totalPages; j++) {
        doc.setPage(j);
        doc.setFontSize(8);
        doc.setFont("times", "italic");
        doc.setTextColor(150);
        doc.text(`Halaman ${j} dari ${totalPages}`, pageWidth - margin, pageHeight - 10, { align: "right" });
    }
    const rtSuffix = (config?.rtName || 'RT').replace(/\s+/g, '_');
    doc.save(`Data_Warga_${rtSuffix}_${new Date().toISOString().split('T')[0]}.pdf`);
};


/**
 * GENERATE FORMULIR VERIFIKASI KEPENGHUNIAN & FISIK HUNTAP (FORMAT RESMI BPBD KOTA PALU)
 * Menggunakan jspdf-autotable dengan nested headers 2-tingkat persis seperti blanko fisik BPBD.
 * Anti-overlapping (tanpa teks bertumpuk), presisi tinggi, dan siap cetak A4 Landscape.
 */
export const generateBPBDVerificationReportPDF = async (houses: House[], customConfig?: PdfConfig) => {
    const config = customConfig || getActivePdfConfig();

    const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
        compress: true
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 10;
    const centerX = pageWidth / 2;

    let logoData = '';
    try {
        logoData = await getImageData(config.logo);
    } catch (e) {
        console.error(e);
    }

    const drawHeader = (isFirstPage: boolean) => {
        if (isFirstPage) {
            if (logoData) {
                doc.addImage(logoData, 'PNG', margin, 10, 20, 26);
            }

            doc.setFont("times", "bold");
            doc.setFontSize(13);
            doc.setTextColor(0);
            doc.text(`PEMERINTAH KOTA ${config.kota || 'PALU'}`, centerX, 14, { align: "center" });
            doc.text(`KECAMATAN ${config.kecamatan || 'MANTIKULORE'}`, centerX, 20, { align: "center" });
            doc.text(`KELURAHAN ${config.kelurahan || 'TONDO'}`, centerX, 26, { align: "center" });
            doc.text(`PENGURUS ${config.rtName}`, centerX, 32, { align: "center" });
            doc.setFont("times", "normal");
            doc.setFontSize(9.5);
            doc.text(`Alamat : ${config.rtAddress}`, centerX, 37.5, { align: "center" });

            doc.setDrawColor(0);
            doc.setLineWidth(0.8);
            doc.line(margin, 41, pageWidth - margin, 41);
            doc.setLineWidth(0.2);
            doc.line(margin, 42, pageWidth - margin, 42);
        } else {
            doc.setFont("times", "bold");
            doc.setFontSize(8.5);
            doc.setTextColor(100, 116, 139);
            doc.text(`PENGURUS ${config.rtName} | FORMULIR VERIFIKASI BPBD HUNTAP (Lanjutan)`, margin, 11);
            doc.setTextColor(0);
            doc.setDrawColor(203, 213, 225);
            doc.setLineWidth(0.2);
            doc.line(margin, 13, pageWidth - margin, 13);
        }
    };

    drawHeader(true);

    // Judul Dokumen & Tanggal Cetak (Persis posisi seperti Daftar Induk Warga)
    doc.setFont("times", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(0);
    doc.text("FORMULIR VERIFIKASI PENGHUNIAN & FISIK HUNIAN TETAP (HUNTAP)", centerX, 47, { align: "center" });
    doc.setFontSize(7.5);
    doc.setFont("times", "normal");
    doc.setTextColor(71, 85, 105);
    doc.text(`Dicetak pada: ${new Date().toLocaleString('id-ID')}`, pageWidth - margin, 47, { align: "right" });

    // Sort houses naturally by block & number (C5 -> C12)
    const sortedHouses = [...houses].sort((a, b) => naturalSortBlockAndNumber(a.block, a.number, b.block, b.number));

    // Multi-row nested header definition
    const head = [
        [
            { content: 'No.', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
            { content: 'Nama Pemilik /\nPenerima Bantuan', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
            { content: 'Blok', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
            { content: 'Nomor\nUnit', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
            { content: 'Nama Penghuni /\nKepala Keluarga', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
            { content: 'Hubungan dgn\nPemilik/SK', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
            { content: 'No. HP', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
            { content: 'Status Penghunian', colSpan: 5, styles: { valign: 'middle', halign: 'center' } },
            { content: 'Jumlah\nPenghuni\n(Jiwa)', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
            { content: 'Kondisi Bangunan', colSpan: 3, styles: { valign: 'middle', halign: 'center' } },
            { content: 'Sertifikasi', colSpan: 2, styles: { valign: 'middle', halign: 'center' } },
            { content: 'Catatan / Potensi\nTindak Lanjut', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
        ],
        [
            // Sub-kolom Status Penghunian
            { content: 'Jual', styles: { valign: 'middle', halign: 'center' } },
            { content: 'Sewa', styles: { valign: 'middle', halign: 'center' } },
            { content: 'Kosong', styles: { valign: 'middle', halign: 'center' } },
            { content: 'Alih\nFungsi', styles: { valign: 'middle', halign: 'center' } },
            { content: 'Perubahan\nBentuk', styles: { valign: 'middle', halign: 'center' } },
            // Sub-kolom Kondisi Bangunan
            { content: 'Baik', styles: { valign: 'middle', halign: 'center' } },
            { content: 'Terlantar', styles: { valign: 'middle', halign: 'center' } },
            { content: 'Tidak\nTerawat', styles: { valign: 'middle', halign: 'center' } },
            // Sub-kolom Sertifikasi
            { content: 'Ya', styles: { valign: 'middle', halign: 'center' } },
            { content: 'Tidak', styles: { valign: 'middle', halign: 'center' } }
        ]
    ];

    // Build row data mapping from House
    const body = sortedHouses.map((h, idx) => {
        const owner = (h.ownerName || h.headOfFamily || '-').toUpperCase();
        const resident = (h.headOfFamily || h.residentName || '-').toUpperCase();

        // Hubungan dengan pemilik
        let relation = h.ownerRelationship || '';
        if (!relation) {
            if (h.status === 'Empty') relation = 'Rumah Kosong';
            else if (h.residenceType === 'Tetap' || (!h.ownerName || h.ownerName === h.headOfFamily)) relation = 'Pemilik Langsung';
            else if (h.residenceType === 'Sewa') relation = 'Penyewa / Kontrak';
            else if (h.residenceType === 'Rumah Keluarga') relation = 'Keluarga / Kerabat';
            else relation = 'Penghuni';
        }

        const phone = h.phone || h.ownerPhone || '-';

        // Checklist Status Penghunian
        const isSewa = h.residenceType === 'Sewa' || h.ownerRelationship === 'Penyewa';
        const isKosong = h.status === 'Empty';
        const isAlihFungsi = h.status === 'Business' || Boolean(h.hasBusiness);
        const isPerubahanBentuk = Boolean(h.hasStructuralModification);
        const isJual = Boolean(h.ownerRelationship?.toLowerCase().includes('pembeli') || h.occupancyHistory?.some(o => o.movedReason === 'Beli Rumah Baru'));

        // Kondisi Bangunan
        const condition = h.buildingCondition || (isKosong ? 'Tidak Terawat' : 'Baik');
        const isBaik = condition === 'Baik';
        const isTerlantar = condition === 'Terlantar';
        const isTidakTerawat = condition === 'Tidak Terawat';

        // Sertifikasi (Ya / Tidak / Dalam Proses)
        const cert = h.certificateStatus || 'Ya';
        const certYa = cert === 'Ya';
        const certTidak = cert === 'Tidak' || cert === 'Belum';

        const notes = h.specialNotes || (
            isKosong ? 'Unit belum dihuni pemilik' : 
            isAlihFungsi ? `Digunakan usaha ${h.businessName || ''}` : 
            cert === 'Dalam Proses' ? 'Sertifikat dalam proses BPN' : '-'
        );

        return [
            (idx + 1).toString(),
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
            isKosong ? '0' : (h.occupants || 1).toString(),
            isBaik ? 'V' : '',
            isTerlantar ? 'V' : '',
            isTidakTerawat ? 'V' : '',
            certYa ? 'V' : '',
            certTidak ? 'V' : '',
            notes
        ];
    });

    autoTable(doc, {
        head: head as any,
        body: body,
        startY: 50.5,
        margin: { left: margin, right: margin, bottom: 22 },
        theme: 'grid',
        tableWidth: 'auto',
        styles: {
            font: 'times',
            fontSize: 6.8,
            cellPadding: { top: 1.2, right: 0.8, bottom: 1.2, left: 0.8 },
            lineColor: [100, 116, 139],
            lineWidth: 0.15,
            textColor: [15, 23, 42],
            overflow: 'linebreak',
            valign: 'middle'
        },
        headStyles: {
            fillColor: [241, 245, 249],
            textColor: [15, 23, 42],
            fontStyle: 'bold',
            fontSize: 6.8,
            cellPadding: { top: 1.2, right: 0.5, bottom: 1.2, left: 0.5 },
            lineWidth: 0.2,
            lineColor: [51, 65, 85],
            valign: 'middle'
        },
        columnStyles: {
            0: { cellWidth: 6, halign: 'center' },   // No
            1: { cellWidth: 25 },                   // Pemilik
            2: { cellWidth: 8, halign: 'center' },   // Blok
            3: { cellWidth: 11, halign: 'center' },  // Nomor Unit
            4: { cellWidth: 25 },                   // Penghuni
            5: { cellWidth: 21 },                   // Hubungan
            6: { cellWidth: 16, halign: 'center' },  // HP
            7: { cellWidth: 8, halign: 'center', fontStyle: 'bold' },  // Jual
            8: { cellWidth: 8, halign: 'center', fontStyle: 'bold' },  // Sewa
            9: { cellWidth: 11, halign: 'center', fontStyle: 'bold' }, // Kosong
            10: { cellWidth: 13, halign: 'center', fontStyle: 'bold' }, // Alih Fungsi
            11: { cellWidth: 16, halign: 'center', fontStyle: 'bold' }, // Perubahan Bentuk
            12: { cellWidth: 13, halign: 'center' }, // Jumlah Penghuni
            13: { cellWidth: 9, halign: 'center', fontStyle: 'bold' },  // Baik
            14: { cellWidth: 13, halign: 'center', fontStyle: 'bold' }, // Terlantar
            15: { cellWidth: 14, halign: 'center', fontStyle: 'bold' }, // Tidak Terawat
            16: { cellWidth: 8, halign: 'center', fontStyle: 'bold' },  // Sertif Ya
            17: { cellWidth: 10, halign: 'center', fontStyle: 'bold' }, // Sertif Tidak
            18: { cellWidth: 42 }                   // Catatan / Potensi Tindak Lanjut
        },
        alternateRowStyles: {
            fillColor: [250, 252, 255]
        },
        didDrawPage: (data) => {
            if (data.pageNumber > 1) {
                drawHeader(false);
            }
        }
    });

    let finalY = (doc as any).lastAutoTable?.finalY || 150;

    // Check space for signature
    if (finalY > pageHeight - 45) {
        doc.addPage();
        drawHeader(false);
        finalY = 18;
    } else {
        finalY += 6;
    }

    const signX = pageWidth - 60;
    doc.setFont("times", "normal");
    doc.setFontSize(8.5);
    doc.text(`Palu, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, signX, finalY, { align: "center" });
    finalY += 4.5;
    doc.text(`Ketua ${config.rtName}`, signX, finalY, { align: "center" });

    const signSpaceY = finalY + 1;
    finalY += 19;

    doc.setFont("times", "bold");
    doc.text(config.rtChairman, signX, finalY, { align: "center" });
    doc.line(signX - 25, finalY + 0.8, signX + 25, finalY + 0.8);

    try {
        if (config.signature) {
            const signImg = await getImageData(config.signature);
            if (signImg) doc.addImage(signImg, 'PNG', signX - 14, signSpaceY + 1, 28, 16);
        }
        if (config.stamp) {
            const stampImg = await getImageData(config.stamp);
            if (stampImg) doc.addImage(stampImg, 'PNG', signX - 25, signSpaceY - 1, 18, 18);
        }
    } catch (e) {
        console.error(e);
    }

    // Page Numbers
    const totalPages = doc.getNumberOfPages();
    for (let j = 1; j <= totalPages; j++) {
        doc.setPage(j);
        doc.setFontSize(7.5);
        doc.setFont("times", "normal");
        doc.setTextColor(140);
        doc.text(`Lampiran Dokumen Resmi Verifikasi BPBD Huntap Tondo 2 | Halaman ${j} dari ${totalPages}`, pageWidth - margin, pageHeight - 5, { align: "right" });
    }

    doc.save(`Formulir_Verifikasi_BPBD_Huntap_${config.rtName.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`);
};


export const generateGuestReportPDF = async (guestReports: any[], customConfig?: PdfConfig) => {
    const config = customConfig || getActivePdfConfig();
    const doc = new jsPDF({ 
        orientation: "landscape", 
        unit: "mm", 
        format: "a4",
        compress: true 
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 10;
    const contentWidth = pageWidth - (margin * 2);
    const centerX = pageWidth / 2;

    // Header
    try {
        const logoData = await getImageData(config.logo);
        if (logoData) doc.addImage(logoData, 'PNG', margin, 10, 20, 25);
    } catch (e) {}

    doc.setFont("times", "normal");
    doc.setFontSize(14);
    doc.text(`PEMERINTAH KOTA ${config.kota || 'PALU'}`, centerX, 14, { align: "center" });
    doc.text(`KECAMATAN ${config.kecamatan || 'MANTIKULORE'}`, centerX, 20, { align: "center" });
    doc.text(`KELURAHAN ${config.kelurahan || 'TONDO'}`, centerX, 26, { align: "center" });
    doc.text(`PENGURUS ${config.rtName}`, centerX, 32, { align: "center" });
    doc.setFontSize(10);
    doc.text(`Alamat : ${config.rtAddress}`, centerX, 38, { align: "center" });

    doc.setLineWidth(1.0);
    doc.line(margin, 42, pageWidth - margin, 42);
    doc.setLineWidth(0.3);
    doc.line(margin, 43, pageWidth - margin, 43);

    doc.setFont("times", "bold");
    doc.setFontSize(12);
    doc.text(`LAPORAN DATA TAMU MENGINAP ${config.rtName}`, centerX, 52, { align: "center" });
    doc.setFontSize(10);
    doc.setFont("times", "normal");
    doc.text(`Dicetak pada: ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, centerX, 57, { align: "center" });

    let y = 65;
    const rowHeight = 8;
    const cols = [
        { header: "No", width: 8, x: margin },
        { header: "Nama Tamu", width: 38, x: margin + 8 },
        { header: "NIK", width: 35, x: margin + 46 },
        { header: "Hubungan", width: 25, x: margin + 81 },
        { header: "Rumah Dikunjungi", width: 38, x: margin + 106 },
        { header: "Keperluan", width: 40, x: margin + 144 },
        { header: "Tgl Masuk", width: 25, x: margin + 184 },
        { header: "Durasi", width: 20, x: margin + 209 },
        { header: "No. HP", width: 30, x: margin + 229 },
        { header: "Status", width: 18, x: margin + 259 },
    ];

    // Table Header
    doc.setFillColor(230, 230, 230);
    doc.rect(margin, y, contentWidth, rowHeight, 'F');
    doc.setFont("times", "bold");
    cols.forEach(col => doc.text(col.header, col.x + 2, y + 5));
    doc.rect(margin, y, contentWidth, rowHeight);
    y += rowHeight;

    const getColText = (text: string, colIdx: number) => {
        const rawText = text || '-';
        const w = cols[colIdx].width;
        if (doc.getTextWidth(rawText) > w - 3) {
            let truncated = doc.splitTextToSize(rawText, w - 5)[0];
            if (rawText.length > truncated.length) {
                return truncated.substring(0, Math.max(2, truncated.length - 2)) + "..";
            }
            return truncated;
        }
        return rawText;
    };

    doc.setFont("times", "normal");
    guestReports.forEach((guest, index) => {
        if (y > pageHeight - 20) {
            doc.addPage();
            y = 20;
            // Draw header again
            doc.setFillColor(230, 230, 230);
            doc.rect(margin, y, contentWidth, rowHeight, 'F');
            doc.setFont("times", "bold");
            cols.forEach(col => doc.text(col.header, col.x + 2, y + 5));
            doc.rect(margin, y, contentWidth, rowHeight);
            y += rowHeight;
            doc.setFont("times", "normal");
        }

        doc.text((index + 1).toString(), cols[0].x + 2, y + 5);
        doc.text(getColText(guest.guestName, 1), cols[1].x + 2, y + 5);
        doc.text(getColText(guest.guestNik, 2), cols[2].x + 2, y + 5);
        doc.text(getColText(guest.relationship, 3), cols[3].x + 2, y + 5);
        doc.text(getColText(guest.residentName, 4), cols[4].x + 2, y + 5);
        doc.text(getColText(guest.purpose, 5), cols[5].x + 2, y + 5);
        doc.text(new Date(guest.arrivalDate).toLocaleDateString('id-ID'), cols[6].x + 2, y + 5);
        doc.text(getColText(guest.stayDuration, 7), cols[7].x + 2, y + 5);
        doc.text(getColText(guest.phone, 8), cols[8].x + 2, y + 5);
        doc.text(guest.status === 'Active' ? 'Aktif' : 'Pulang', cols[9].x + 2, y + 5);

        doc.rect(margin, y, contentWidth, rowHeight);
        y += rowHeight;
    });
    
    // Signature Block
    y += 10;
    if (y > pageHeight - 50) {
        doc.addPage();
        y = 30;
    }

    const signX = pageWidth - 60;
    doc.setFontSize(10);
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

    doc.save(`Laporan_Tamu_${new Date().toISOString().split('T')[0]}.pdf`);
};


export const generateResidentStatsReportPDF = async (houses: House[], customConfig?: PdfConfig) => {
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

    // --- Data Analysis ---
    const totalHouses = houses.length;
    const occupiedHouses = houses.filter(h => h.status === 'Occupied').length;
    const emptyHouses = houses.filter(h => h.status === 'Empty').length;
    const businessHouses = houses.filter(h => h.status === 'Business').length;
    
    const verifiedResidentCount = houses.filter(h => h.isVerified).length;
    const totalOccupants = houses.reduce((sum, h) => sum + (h.occupants || 0), 0);
    const maleCount = houses.filter(h => h.gender === 'Laki-laki').length;
    const femaleCount = houses.filter(h => h.gender === 'Perempuan').length;

    // Fetch Logo once
    let logoData = '';
    try {
        logoData = await getImageData(config.logo);
    } catch (e) { console.error(e); }

    const drawHeader = () => {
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
        doc.line(margin, 42, pageWidth - margin, 42);
        doc.setLineWidth(0.3);
        doc.line(margin, 43, pageWidth - margin, 43);

        doc.setFont("times", "bold");
        doc.setFontSize(14);
        doc.text("LAPORAN STATISTIK & REKAPITULASI WARGA", centerX, 55, { align: "center" });
        doc.setFont("times", "normal");
        doc.setFontSize(10);
        doc.text(`Tanggal Cetak: ${new Date().toLocaleString('id-ID')}`, margin, 65);
    };

    drawHeader();
    let y = 75;

    // --- Occupancy Summary Section ---
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, y - 6, contentWidth, 9, 'F');
    doc.setFont("times", "bold");
    doc.setFontSize(11);
    doc.setTextColor(255);
    doc.text("I. REKAPITULASI HUNIAN (RUMAH)", margin + 3, y);
    doc.setTextColor(0);
    y += 12;

    const addStatRow = (label: string, value: string | number, percentage?: string, isTotal = false) => {
        if (isTotal) {
            doc.setFillColor(241, 245, 249);
            doc.rect(margin, y - 5, contentWidth, 8, 'F');
            doc.setFont("times", "bold");
        } else {
            doc.setFont("times", "normal");
        }
        doc.setFontSize(10);
        doc.text(label, margin + 5, y + 1);
        doc.text(value.toString(), margin + 110, y + 1, { align: "right" });
        if (percentage) {
            doc.text(percentage, pageWidth - margin - 5, y + 1, { align: "right" });
        }
        
        doc.setDrawColor(241, 245, 249);
        doc.line(margin, y + 3, pageWidth - margin, y + 3);
        y += 8;
    };

    addStatRow("Total Unit Rumah", totalHouses, "100%", true);
    addStatRow("Rumah Dihuni (Occupied)", occupiedHouses, `${((occupiedHouses / totalHouses) * 100).toFixed(1)}%`);
    addStatRow("Rumah Kosong (Empty)", emptyHouses, `${((emptyHouses / totalHouses) * 100).toFixed(1)}%`);
    addStatRow("Tempat Usaha (Business)", businessHouses, `${((businessHouses / totalHouses) * 100).toFixed(1)}%`);
    
    y += 10;

    // --- Resident Summary Section ---
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, y - 6, contentWidth, 9, 'F');
    doc.setFont("times", "bold");
    doc.setTextColor(255);
    doc.text("II. STATISTIK WARGA (KEPALA KELUARGA)", margin + 3, y);
    doc.setTextColor(0);
    y += 12;

    addStatRow("Total Kepala Keluarga Terdata", totalHouses, "100%", true);
    addStatRow("Status Terverifikasi", verifiedResidentCount, `${((verifiedResidentCount / totalHouses) * 100).toFixed(1)}%`);
    addStatRow("Belum Verifikasi", totalHouses - verifiedResidentCount, `${(((totalHouses - verifiedResidentCount) / totalHouses) * 100).toFixed(1)}%`);
    addStatRow("Kepala Keluarga Laki-laki", maleCount, `${((maleCount / totalHouses) * 100).toFixed(1)}%`);
    addStatRow("Kepala Keluarga Perempuan", femaleCount, `${((femaleCount / totalHouses) * 100).toFixed(1)}%`);

    y += 10;

    // --- Occupants Section ---
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, y - 6, contentWidth, 9, 'F');
    doc.setFont("times", "bold");
    doc.setTextColor(255);
    doc.text("III. KOMPOSISI JIWA (ANGGOTA KELUARGA)", margin + 3, y);
    doc.setTextColor(0);
    y += 12;

    addStatRow("Total Seluruh Jiwa / Anggota", totalOccupants, "-", true);
    addStatRow("Rata-rata Jiwa per Rumah", (totalOccupants / occupiedHouses).toFixed(1), "-");

    // --- Footer / Signature ---
    if (y > 230) {
        doc.addPage();
        y = 30;
    } else {
        y += 20;
    }

    const dateString = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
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
    doc.line(signX - (chairmanWidth / 2), y + 1, signX + (chairmanWidth / 2), y + 1);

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

    // Page Numbers
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setFont("times", "italic");
        doc.setTextColor(150);
        doc.text(`Halaman ${i} dari ${totalPages} - Laporan Statistik Warga`, centerX, pageHeight - 10, { align: "center" });
    }

    doc.save(`Laporan_Statistik_Warga_${new Date().toISOString().split('T')[0]}.pdf`);
};


export const generateDemographicAnalyticsReportPDF = async (
  houses: House[], 
  cashFlow: CashFlow[], 
  reports: Report[],
  customConfig?: PdfConfig
) => {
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

  // Helper to calculate age (consistency with DemographicAnalytics.tsx)
  const calculateAge = (birthDate?: string) => {
    if (!birthDate) return 30;
    const birth = new Date(birthDate);
    if (isNaN(birth.getTime())) return 30;
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return age;
  };

  // --- Aggregate Stats ---
  const allResidents: any[] = [];
  let totalPregnant = 0, totalBabies = 0, totalToddlers = 0, totalChildren = 0;
  let totalTeenagers = 0, totalAdults = 0, totalElderly = 0, totalWidows = 0;
  let totalDisability = 0, totalOrphans = 0, totalPKH = 0, totalBLT = 0;
  let totalBansosLain = 0, totalOccupied = 0;
  
  const religions: Record<string, number> = {};
  const educations: Record<string, number> = {};
  const occupations: Record<string, number> = {};
  const economicStatuses: Record<string, number> = {};

  houses.forEach(h => {
    if (h.status === 'Occupied') {
      totalOccupied++;
      totalPregnant += (h.pregnantCount || 0);
      totalBabies += (h.babyCount || 0);
      totalToddlers += (h.toddlerCount || 0);
      totalChildren += (h.childCount || 0);
      totalTeenagers += (h.teenagerCount || 0);
      totalAdults += (h.adultCount || 0);
      totalElderly += (h.elderlyCount || 0);
      totalWidows += (h.widowCount || 0);
      totalDisability += (h.disabilityCount || 0);
      totalOrphans += (h.orphanCount || 0);
      if (h.isPKH) totalPKH++;
      if (h.isBLT) totalBLT++;
      if (h.isBansosLain) totalBansosLain++;

      // Process HoF
      const hoF = { gender: h.gender || 'Laki-laki', age: calculateAge(h.birthDate), religion: h.religion || 'Lainnya', education: h.education || 'Lainnya', job: h.jobCategory || 'Lainnya', economic: h.economicStatus || 'Sejahtera' };
      allResidents.push(hoF);
      religions[hoF.religion || 'Lainnya'] = (religions[hoF.religion || 'Lainnya'] || 0) + 1;
      educations[hoF.education || 'Lainnya'] = (educations[hoF.education || 'Lainnya'] || 0) + 1;
      occupations[hoF.job || 'Lainnya'] = (occupations[hoF.job || 'Lainnya'] || 0) + 1;
      economicStatuses[hoF.economic || 'Sejahtera'] = (economicStatuses[hoF.economic || 'Sejahtera'] || 0) + 1;

      // Family Members
      h.familyMembers?.forEach(m => {
        const member = { gender: m.gender || 'Laki-laki', age: calculateAge(m.birthDate), religion: h.religion || 'Lainnya', education: m.education || 'Lainnya', job: m.job || 'Lainnya' };
        allResidents.push(member);
        religions[member.religion] = (religions[member.religion] || 0) + 1;
        educations[member.education] = (educations[member.education] || 0) + 1;
        occupations[member.job] = (occupations[member.job] || 0) + 1;
      });
    }
  });

  // Calculate totalSoul using the occupants field from houses to ensure consistency with the dashboard
  const totalSoul = houses.filter(h => h.status === 'Occupied').reduce((acc, h) => acc + Math.max(h.occupants || 1, 1 + (h.familyMembers?.length || 0)), 0);
  const totalRegistered = allResidents.length;

  // Header
  let logoData = '';
  try { logoData = await getImageData(config.logo); } catch (e) {}
  if (logoData) doc.addImage(logoData, 'PNG', 20, 10, 22, 28);

  doc.setFont("times", "bold");
  doc.setFontSize(14);
  doc.text(`PEMERINTAH KOTA ${config.kota || 'PALU'}`, centerX, 14, { align: "center" });
  doc.text(`KECAMATAN ${config.kecamatan || 'MANTIKULORE'}`, centerX, 20, { align: "center" });
  doc.text(`KELURAHAN ${config.kelurahan || 'TONDO'}`, centerX, 26, { align: "center" });
  doc.text(`PENGURUS ${config.rtName}`, centerX, 32, { align: "center" });
  
  doc.setFont("times", "normal");
  doc.setFontSize(10);
  doc.text(`Alamat : ${config.rtAddress}`, centerX, 38, { align: "center" });
  doc.setLineWidth(1); doc.line(20, 42, 190, 42);
  doc.setLineWidth(0.3); doc.line(20, 43, 190, 43);

  // Report Title
  doc.setFont("times", "bold");
  doc.setFontSize(14);
  doc.text("LAPORAN ANALITIK & DEMOGRAFI TERPADU", centerX, 53, { align: "center" });
  const titleW = doc.getTextWidth("LAPORAN ANALITIK & DEMOGRAFI TERPADU");
  doc.line(centerX - (titleW / 2), 54, centerX + (titleW / 2), 54);

  doc.setFontSize(9.5);
  doc.setFont("times", "normal");
  doc.setTextColor(100, 116, 139);
  doc.text(`Tanggal Cetak: ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`, centerX, 60, { align: "center" });

  let y = 70;

  // Executive Summary Cards
  const drawCard = (x: number, y: number, w: number, h: number, title: string, data: string, color: [number, number, number], sub?: string) => {
    doc.setFillColor(color[0], color[1], color[2]);
    doc.roundedRect(x, y, w, h, 3, 3, 'F');
    doc.setTextColor(255);
    doc.setFontSize(8);
    doc.setFont("times", "normal");
    doc.text(title, x + (w / 2), y + 6, { align: "center" });
    doc.setFontSize(13);
    doc.setFont("times", "bold");
    doc.text(data, x + (w / 2), y + (sub ? 14 : 17), { align: "center" });
    if (sub) {
      doc.setFontSize(7.5);
      doc.setFont("times", "normal");
      doc.text(sub, x + (w / 2), y + 20, { align: "center" });
    }
    doc.setTextColor(0);
  };

  const cardW = (contentWidth - 10) / 3;
  drawCard(margin, y, cardW, 25, "TOTAL SELURUH JIWA", totalSoul.toString(), [79, 70, 229]);
  drawCard(margin + cardW + 5, y, cardW, 25, "RUMAH TANGGA AKTIF", totalOccupied.toString(), [16, 185, 129]);

  const pdfMotor = houses.reduce((acc, h) => acc + (h.twoWheelCount || 0), 0);
  const pdfMobil = houses.reduce((acc, h) => acc + (h.fourWheelCount || 0), 0);
  const pdfVehicles = houses.reduce((acc, h) => {
    const w2 = h.twoWheelCount || 0;
    const w4 = h.fourWheelCount || 0;
    return acc + (w2 + w4 > 0 ? w2 + w4 : (h.vehicleCount || 0));
  }, 0);
  drawCard(margin + (cardW * 2) + 10, y, cardW, 25, "KENDARAAN WARGA", `${pdfVehicles} Unit`, [245, 158, 11], `${pdfMotor} Motor • ${pdfMobil} Mobil`);

  y += 35;

  // I. Demografi Dasar
  doc.setFillColor(30, 41, 59);
  doc.rect(margin, y - 6, contentWidth, 9, 'F');
  doc.setTextColor(255);
  doc.setFontSize(11);
  doc.setFont("times", "bold");
  doc.text("I. KOMPOSISI DEMOGRAFI DASAR", margin + 3, y);
  doc.setTextColor(0);
  y += 10;

  autoTable(doc, {
    startY: y,
    head: [['Kategori Demografi', 'Jumlah JIwa', 'Persentase']],
    body: [
      ['Laki-laki', allResidents.filter(r => r.gender === 'Laki-laki').length, `${((allResidents.filter(r => r.gender === 'Laki-laki').length / totalSoul) * 100).toFixed(1)}%`],
      ['Perempuan', allResidents.filter(r => r.gender === 'Perempuan').length, `${((allResidents.filter(r => r.gender === 'Perempuan').length / totalSoul) * 100).toFixed(1)}%`],
      ['Bayi (0-1)', totalBabies, `${((totalBabies / totalSoul) * 100).toFixed(1)}%`],
      ['Balita (1-5)', totalToddlers, `${((totalToddlers / totalSoul) * 100).toFixed(1)}%`],
      ['Anak (6-12)', totalChildren, `${((totalChildren / totalSoul) * 100).toFixed(1)}%`],
      ['Remaja (13-18)', totalTeenagers, `${((totalTeenagers / totalSoul) * 100).toFixed(1)}%`],
      ['Dewasa (19-55)', totalAdults, `${((totalAdults / totalSoul) * 100).toFixed(1)}%`],
      ['Lansia (55+)', totalElderly, `${((totalElderly / totalSoul) * 100).toFixed(1)}%`],
    ],
    theme: 'striped',
    headStyles: { fillColor: [79, 70, 229] },
    margin: { left: margin },
    tableWidth: contentWidth
  });

  y = (doc as any).lastAutoTable.finalY + 15;

  // II. Kelompok Rentan & Bantuan Sosial
  if (y > 200) { doc.addPage(); y = 30; }
  doc.setFillColor(30, 41, 59);
  doc.rect(margin, y - 6, contentWidth, 9, 'F');
  doc.setTextColor(255);
  doc.text("II. KELOMPOK RENTAN & BANTUAN SOSIAL", margin + 3, y);
  doc.setTextColor(0);
  y += 10;

  autoTable(doc, {
    startY: y,
    head: [['Indikator Kesejahteraan', 'Jumlah Unit/Jiwa', 'Keterangan']],
    body: [
      ['Ibu Hamil', totalPregnant, 'Jiwa'],
      ['Janda / Duda', totalWidows, 'Jiwa'],
      ['Penyandang Disabilitas', totalDisability, 'Jiwa'],
      ['Anak Yatim / Piatu', totalOrphans, 'Jiwa'],
      ['Penerima PKH', totalPKH, 'Rumah Tangga'],
      ['Penerima BLT', totalBLT, 'Rumah Tangga'],
      ['Penerima Bansos Lain', totalBansosLain, 'Rumah Tangga'],
      ['Status Ekonomi Sejahtera', economicStatuses['Sejahtera'] || 0, 'Rumah Tangga'],
      ['Status Ekonomi Prasejahtera', economicStatuses['Prasejahtera'] || 0, 'Rumah Tangga'],
    ],
    theme: 'grid',
    headStyles: { fillColor: [16, 185, 129] },
    margin: { left: margin },
    tableWidth: contentWidth
  });

  y = (doc as any).lastAutoTable.finalY + 15;

  // III. Pekerjaan & Pendidikan
  if (y > 200) { doc.addPage(); y = 30; }
  doc.setFillColor(30, 41, 59);
  doc.rect(margin, y - 6, contentWidth, 9, 'F');
  doc.setTextColor(255);
  doc.text("III. SEBARAN PEKERJAAN & PENDIDIKAN", margin + 3, y);
  doc.setTextColor(0);
  y += 10;

  autoTable(doc, {
    startY: y,
    head: [['Kategori Pekerjaan', 'Jumlah']],
    body: Object.entries(occupations).sort((a, b) => b[1] - a[1]).slice(0, 10).map(o => [o[0], o[1]]),
    theme: 'striped',
    headStyles: { fillColor: [245, 158, 11] },
    margin: { left: margin },
    tableWidth: contentWidth / 2 - 5
  });
  const finalYOcc = (doc as any).lastAutoTable.finalY;

  autoTable(doc, {
    startY: y,
    head: [['Jenjang Pendidikan', 'Jumlah']],
    body: Object.entries(educations).sort((a, b) => b[1] - a[1]).map(e => [e[0], e[1]]),
    theme: 'striped',
    headStyles: { fillColor: [236, 72, 153] },
    margin: { left: centerX + 5 },
    tableWidth: contentWidth / 2 - 5
  });
  const finalYEdu = (doc as any).lastAutoTable.finalY;

  y = Math.max(finalYOcc, finalYEdu) + 15;

  // IV. Ringkasan Keuangan (Garis Besar)
  if (y > 200) { doc.addPage(); y = 30; }
  doc.setFillColor(30, 41, 59);
  doc.rect(margin, y - 6, contentWidth, 9, 'F');
  doc.setTextColor(255);
  doc.text("IV. RINGKASAN KEUANGAN & OPERASIONAL", margin + 3, y);
  doc.setTextColor(0);
  y += 10;

  const income = cashFlow.filter(c => c.type === 'Income').reduce((acc, c) => acc + c.amount, 0);
  const expense = cashFlow.filter(c => c.type === 'Expense').reduce((acc, c) => acc + c.amount, 0);
  const balance = income - expense;

  const formatIDR = (val: number) => `Rp ${val.toLocaleString('id-ID')}`;

  autoTable(doc, {
    startY: y,
    body: [
      ['Total Pemasukan Kas', formatIDR(income)],
      ['Total Pengeluaran Kas', formatIDR(expense)],
      ['Saldo Kas Saat Ini', formatIDR(balance)],
      ['Total Laporan Warga', reports.length.toString()],
      ['Laporan Selesai Ditangani', reports.filter(r => r.status === 'Selesai').length.toString()],
    ],
    theme: 'plain',
    styles: { fontSize: 10, cellPadding: 4 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 60 }, 1: { halign: 'right' } },
    margin: { left: margin },
    tableWidth: 100
  });

  // Verification
  y = (doc as any).lastAutoTable.finalY + 15;
  if (y > 230) { doc.addPage(); y = 30; }

  const signX = pageWidth - 60;
  doc.setFont("times", "normal");
  doc.setFontSize(11);
  doc.text(`Dicetak di Palu, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, signX, y, { align: "center" });
  y += 6;
  doc.text(`Ketua ${config.rtName}`, signX, y, { align: "center" });

  const signSpaceY = y + 2;
  y += 25;
  doc.setFont("times", "bold");
  doc.text(config.rtChairman, signX, y, { align: "center" });
  doc.line(signX - 25, y + 1, signX + 25, y + 1);

  try {
    if (config.signature) {
      const signImg = await getImageData(config.signature);
      if (signImg) doc.addImage(signImg, 'PNG', signX - 15, signSpaceY + 2, 30, 20);
    }
    if (config.stamp) {
      const stampImg = await getImageData(config.stamp);
      if (stampImg) doc.addImage(stampImg, 'PNG', signX - 28, signSpaceY - 2, 22, 22);
    }
  } catch (e) {}

  // SODD Verification
  const footerY = pageHeight - 40;
  doc.setDrawColor(200); doc.setLineWidth(0.2);
  doc.line(margin, footerY, pageWidth - margin, footerY);
  
  try {
    const verificationUrl = `${window.location.origin}/#/analytics-verify/${new Date().getTime()}`;
    const qrCodeDataUrl = await QRCode.toDataURL(verificationUrl, { margin: 1, width: 200 });
    doc.addImage(qrCodeDataUrl, 'PNG', margin, footerY + 5, 20, 20);
  } catch (e) {}

  doc.setFont("times", "normal"); doc.setFontSize(8); doc.setTextColor(100);
  doc.text("Laporan ini dihasilkan secara otomatis oleh Sistem Teras Warga RT 02.", margin + 25, footerY + 10);
  doc.text("Data yang disajikan bersifat real-time berdasarkan input pengurus.", margin + 25, footerY + 15);

  const totalP = doc.getNumberOfPages();
  for (let i = 1; i <= totalP; i++) {
    doc.setPage(i);
    doc.setFontSize(8); doc.text(`Halaman ${i} dari ${totalP}`, pageWidth - margin, pageHeight - 10, { align: "right" });
  }

  doc.save(`Laporan_Analitik_RT02_${new Date().toISOString().split('T')[0]}.pdf`);
};


export const generateResidentCardPDF = async (house: House, customConfig?: PdfConfig) => {
    const config = customConfig || getActivePdfConfig();
    const doc = new jsPDF({ 
        orientation: "landscape", 
        unit: "mm", 
        format: [85.6, 53.98], // Standard ID-1 Card Size
        compress: true 
    });

    const cardWidth = 85.6;
    const cardHeight = 53.98;

    // Background Gradient / Styling
    doc.setFillColor(248, 250, 252);
    doc.rect(0, 0, cardWidth, cardHeight, "F");

    // Header Stripe
    doc.setFillColor(79, 70, 229); // Indigo 600
    doc.rect(0, 0, cardWidth, 12, "F");

    // Header Text
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    doc.text(`KARTU DOMISILI WARGA RT 02`, 6, 6);
    
    doc.setFontSize(6);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(224, 231, 255);
    doc.text(`${config.kelurahan || 'Kelurahan Tondo'} - ${config.kota || 'Palu'}`, 6, 9.5);

    // House Block Badge
    doc.setFillColor(238, 242, 255);
    doc.roundedRect( cardWidth - 24, 3, 20, 6, 1.5, 1.5, "F" );
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.setTextColor(67, 56, 202);
    doc.text(`BLOK ${house.block}-${house.number}`, cardWidth - 14, 7, { align: "center" });

    // Citizen Info Body
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.text(house.headOfFamily || 'Penghuni RT 02', 6, 18);

    doc.setFontSize(6);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    doc.text(`NIK: ${house.nik || '-'}`, 6, 22);
    doc.text(`No. KK: ${house.kkNumber || '-'}`, 6, 25.5);
    doc.text(`Status Kepenghunian: ${house.residenceType || 'Tetap'} (${house.status === 'Occupied' ? 'Dihuni' : 'Kosong'})`, 6, 29);
    doc.text(`Alamat KTP: ${house.addressKtp ? house.addressKtp.substring(0, 32) : 'RT 02 RW 020'}`, 6, 32.5);

    // QR Code Generation for Verification
    try {
        const verifyData = `VERIFIED-RT02:${house.block}-${house.number}:${house.headOfFamily}:${house.nik || 'VALID'}`;
        const qrDataUrl = await QRCode.toDataURL(verifyData, { margin: 1, width: 80 });
        doc.addImage(qrDataUrl, 'PNG', cardWidth - 22, 17, 18, 18);
        doc.setFontSize(4.5);
        doc.setTextColor(100, 116, 139);
        doc.text("Scan Validasi RT", cardWidth - 13, 37, { align: "center" });
    } catch (e) {
        console.error("QR Code Error:", e);
    }

    // Footer Stamp & Verification Note
    doc.setDrawColor(226, 232, 240);
    doc.line(6, 41, cardWidth - 6, 41);

    doc.setFontSize(5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(16, 185, 129);
    doc.text("● TERVERIFIKASI RESMI PENGURUS RT 02", 6, 45);

    doc.setFontSize(4.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(148, 163, 184);
    doc.text(`Dicetak: ${new Date().toLocaleDateString('id-ID')} | Dokumen Sah Digital RT 02`, 6, 48.5);

    doc.save(`Kartu_Warga_RT02_${house.block}-${house.number}_${(house.headOfFamily || 'Warga').replace(/\s+/g, '_')}.pdf`);
    toast.success(`Kartu Warga (PDF) berhasil diunduh untuk Blok ${house.block}-${house.number}`);
};


export const generateMutationReportPDF = async (report: PopulationReport, logs: PopulationChangeLog[], customConfig?: PdfConfig) => {
    const config = customConfig || getActivePdfConfig();
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
    
    const marginX = 20;
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const centerX = pageWidth / 2;
    let currentY = 15;

    // Standard Header Kop Surat & Logo (Matching generateSuratPengantar)
    await drawStandardKopSurat(doc, config, { showPlaceholderIfNoLogo: true });

    currentY = 52;

    doc.setFont("times", "bold");
    doc.setFontSize(12);
    doc.setTextColor(30, 41, 59);
    doc.text("LAPORAN REKAPITULASI MUTASI & DINAMIKA WARGA RESMI", centerX, currentY, { align: "center" });
    const titleWidth = doc.getTextWidth("LAPORAN REKAPITULASI MUTASI & DINAMIKA WARGA RESMI");
    doc.line(centerX - (titleWidth / 2), currentY + 1, centerX + (titleWidth / 2), currentY + 1);

    currentY += 6;
    doc.setFontSize(9.5);
    doc.setFont("times", "normal");
    doc.setTextColor(71, 85, 105);
    doc.text(`PERIODE: BULAN ${report.month.toUpperCase()} ${report.year}`, centerX, currentY, { align: "center" });

    currentY += 10;

    // Metric Summary Box
    const contentW = pageWidth - (marginX * 2);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(marginX, currentY, contentW, 24, 3, 3, "F");
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, currentY, contentW, 24, 3, 3, "D");

    const colW = contentW / 5;
    const stats = [
        { label: "Warga Awal", val: report.initialPopulation },
        { label: "Warga Masuk", val: `+${report.newcomerCount}` },
        { label: "Pindah Out", val: `-${report.movedOutCount}` },
        { label: "Kelahiran", val: `+${report.birthCount}` },
        { label: "Kematian", val: `-${report.deathCount}` }
    ];

    stats.forEach((s, idx) => {
        const x = marginX + (idx * colW) + (colW / 2);
        doc.setFont("times", "normal");
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(s.label.toUpperCase(), x, currentY + 7, { align: "center" });

        doc.setFont("times", "bold");
        doc.setFontSize(11);
        doc.setTextColor(30, 41, 59);
        doc.text(String(s.val), x, currentY + 16, { align: "center" });
    });

    currentY += 32;

    // Section 1: Detailed Mutation Logs Table
    doc.setFont("times", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(30, 41, 59);
    doc.text("A. RINCIAN CATATAN MUTASI WARGA", marginX, currentY);
    currentY += 5;

    const filteredLogs = logs.filter(l => l.date.startsWith(report.month));

    const colWidths = [10, 25, 28, 43, 30, 34];
    const headers = ['NO', 'TANGGAL', 'JENIS MUTASI', 'NAMA WARGA', 'KONTAK', 'KETERANGAN'];

    // Table Header
    doc.setFillColor(30, 41, 59);
    doc.rect(marginX, currentY, contentW, 8, 'F');
    doc.setFont("times", "bold");
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);

    let curX = marginX;
    headers.forEach((h, i) => {
        const align = (i === 0 || i === 1) ? "center" : "left";
        const xPos = align === "center" ? curX + (colWidths[i] / 2) : curX + 2;
        doc.text(h, xPos, currentY + 5.5, { align });
        curX += colWidths[i];
    });

    currentY += 8;

    // Table Rows
    doc.setFont("times", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);

    if (filteredLogs.length === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, currentY, contentW, 10, 'F');
        doc.setTextColor(148, 163, 184);
        doc.text("Tidak ada catatan mutasi warga pada periode bulan ini", centerX, currentY + 6.5, { align: "center" });
        currentY += 10;
    } else {
        filteredLogs.forEach((log, i) => {
            if (currentY > 245) {
                doc.addPage();
                currentY = 20;
            }

            if (i % 2 === 1) {
                doc.setFillColor(248, 250, 252);
                doc.rect(marginX, currentY, contentW, 8, 'F');
            }

            let cX = marginX;
            doc.text((i + 1).toString(), cX + (colWidths[0] / 2), currentY + 5.5, { align: "center" });
            cX += colWidths[0];

            doc.text(log.date, cX + (colWidths[1] / 2), currentY + 5.5, { align: "center" });
            cX += colWidths[1];

            const typeLabel = log.type === 'Newcomer' ? 'Warga Masuk' : log.type === 'MovedOut' ? 'Pindah Out' : log.type === 'Birth' ? 'Kelahiran' : 'Kematian';
            doc.setFont("times", "bold");
            doc.text(typeLabel, cX + 2, currentY + 5.5);
            doc.setFont("times", "normal");
            cX += colWidths[2];

            const rawName = log.name || '-';
            const name = rawName.length > 22 ? rawName.substring(0, 20) + '..' : rawName;
            doc.text(name, cX + 2, currentY + 5.5);
            cX += colWidths[3];

            doc.text(log.phone || '-', cX + 2, currentY + 5.5);
            cX += colWidths[4];

            const desc = (log.description || '-').length > 20 ? (log.description || '-').substring(0, 18) + '..' : (log.description || '-');
            doc.text(desc, cX + 2, currentY + 5.5);

            currentY += 8;
        });
    }

    currentY += 12;

    // Signatures Section
    if (currentY > 220) {
        doc.addPage();
        currentY = 20;
    }

    const dateString = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    const rightSignX = marginX + (contentW * 0.75);
    const leftSignX = marginX + (contentW * 0.25);

    doc.setFont("times", "normal");
    doc.setFontSize(11);
    doc.text(`Palu, ${dateString}`, rightSignX, currentY, { align: "center" });
    currentY += 6;

    // Left Sig: Sekretaris RT
    doc.setFont("times", "bold");
    doc.setTextColor(30, 41, 59);
    doc.text("Sekretaris RT 02", leftSignX, currentY, { align: "center" });

    // Right Sig: Ketua RT
    doc.text(`Ketua ${config.rtName}`, rightSignX, currentY, { align: "center" });

    const signSpaceY = currentY + 2;
    currentY += 25;

    doc.text("( ..................................... )", leftSignX, currentY, { align: "center" });

    doc.text(config.rtChairman, rightSignX, currentY, { align: "center" });
    const chairmanWidth = doc.getTextWidth(config.rtChairman);
    doc.line(rightSignX - (chairmanWidth / 2), currentY + 1, rightSignX + (chairmanWidth / 2), currentY + 1);

    // Add Signature then Stamp (Exact placement as generateSuratPengantar)
    try {
        if (config.signature) {
            const signImg = await getImageData(config.signature);
            if (signImg) doc.addImage(signImg, 'PNG', rightSignX - 15, signSpaceY, 30, 20);
        }
        if (config.stamp) {
            const stampImg = await getImageData(config.stamp);
            if (stampImg) doc.addImage(stampImg, 'PNG', rightSignX - 25, signSpaceY - 2, 25, 25);
        }
    } catch (e) {}

    // Footer Digital Verification SODD (Identik dengan Surat Pengantar)
    const footerY = pageHeight - 40;
    doc.setDrawColor(200);
    doc.setLineWidth(0.2);
    doc.line(marginX, footerY, pageWidth - marginX, footerY);

    const qrSize = 22;
    const qrX = marginX;
    const qrY = footerY + 6;

    try {
        const baseUrl = 'https://terasrt02.vercel.app';
        const verificationUrl = `${baseUrl}/#/verify-official/${report.id}`;
        const qrCodeDataUrl = await QRCode.toDataURL(verificationUrl, { 
            margin: 1, 
            width: 200,
            color: { dark: '#1e293b', light: '#f8fafc' }
        });
        doc.addImage(qrCodeDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);
    } catch (e) {
        doc.setDrawColor(220, 220, 220);
        doc.rect(qrX, qrY, qrSize, qrSize, 'S');
    }

    const infoX = qrX + qrSize + 6;
    doc.setFont("times", "bold");
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text("SISTEM OTENTIKASI DOKUMEN DIGITAL (SODD)", infoX, footerY + 10);

    doc.setFont("times", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(`ID Otentikasi : ${report.id.toUpperCase()}`, infoX, footerY + 14);
    doc.text(`Jenis Berkas   : LAPORAN REKAPITULASI MUTASI BULANAN`, infoX, footerY + 17.5);
    doc.text(`Waktu Terbit  : ${new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' })} WITA`, infoX, footerY + 21);

    doc.setFont("times", "italic");
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    const disclaimer = "Dokumen ini diterbitkan secara elektronik melalui Sistem Teras Warga dan merupakan dokumen sah yang tidak memerlukan tanda tangan basah. Keaslian dokumen dapat diverifikasi melalui pemindaian QR Code di atas atau melalui portal resmi layanan warga.";
    const splitDisclaimer = doc.splitTextToSize(disclaimer, contentW - qrSize - 10);
    doc.text(splitDisclaimer, infoX, footerY + 26);

    doc.setTextColor(0);

    doc.save(`Laporan_Mutasi_Warga_RT02_${report.month}.pdf`);
    toast.success(`Laporan Mutasi (PDF) Periode ${report.month} berhasil diunduh!`);
};


export const generateOfficialStructurePDF = async (officials: Official[], customConfig?: PdfConfig) => {
    const config = customConfig || getActivePdfConfig();
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
    
    const marginX = 20;
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const centerX = pageWidth / 2;
    let currentY = 15;

    // Header Kop Surat
    try {
        const logoData = await getImageData(config.logo);
        if (logoData) {
            doc.addImage(logoData, 'PNG', 20, 10, 22, 28);
        }
    } catch (e) {}

    doc.setFont("times", "bold");
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(config.rtName || "RUKUN TETANGGA 02 / RW 020", centerX, currentY + 2, { align: "center" });

    doc.setFontSize(11);
    const subHeaderStr = `KELURAHAN ${config.kelurahan || 'TONDO'}, KECAMATAN ${config.kecamatan || 'MANTIKULORE'}`;
    doc.text(subHeaderStr, centerX, currentY + 8, { align: "center" });

    doc.setFont("times", "normal");
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(config.rtAddress || "KOTA PALU, SULAWESI TENGAH 94119", centerX, currentY + 13, { align: "center" });

    currentY += 20;
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.8);
    doc.line(marginX, currentY, pageWidth - marginX, currentY);
    doc.setLineWidth(0.2);
    doc.line(marginX, currentY + 1, pageWidth - marginX, currentY + 1);

    currentY += 10;
    doc.setFont("times", "bold");
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text("SURAT KEPUTUSAN & STRUKTUR KEPENGURUSAN RT 02", centerX, currentY, { align: "center" });
    doc.line(centerX - 50, currentY + 1.5, centerX + 50, currentY + 1.5);

    doc.setFont("times", "normal");
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(`Nomor: SK/RT02/${new Date().getFullYear()}/001`, centerX, currentY + 6, { align: "center" });

    currentY += 14;

    // Table Header
    autoTable(doc, {
        startY: currentY,
        margin: { left: marginX, right: marginX },
        head: [['No', 'Nama Pengurus', 'Jabatan / Seksi', 'Kavling / Rumah', 'No. HP / WA']],
        body: officials.map((o, idx) => [
            (idx + 1).toString(),
            o.name || '-',
            o.role || '-',
            o.houseId || '-',
            o.phone || '-'
        ]),
        styles: { font: 'times', fontSize: 9, cellPadding: 3 },
        headStyles: { fillColor: [79, 70, 229], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
        columnStyles: {
            0: { cellWidth: 10, halign: 'center' },
            1: { cellWidth: 45 },
            2: { cellWidth: 45 },
            3: { cellWidth: 30, halign: 'center' },
            4: { cellWidth: 40, halign: 'center' }
        }
    });

    const finalY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 15 : currentY + 60;

    // Signature Area
    const sigX = pageWidth - marginX - 50;
    doc.setFont("times", "normal");
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text(`Palu, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, sigX, finalY);
    doc.text("Ketua RT 02 / RW 020,", sigX, finalY + 5);

    doc.setFont("times", "bold");
    const chairman = officials.find(o => o.role.toLowerCase().includes('ketua'))?.name || config.rtChairman || "Irfan Arianto";
    doc.text(chairman, sigX, finalY + 28);
    doc.line(sigX, finalY + 29, sigX + 45, finalY + 29);

    doc.save(`Struktur_Kepengurusan_RT02_${new Date().getFullYear()}.pdf`);
    toast.success("Dokumen Struktur Kepengurusan RT (PDF) berhasil diunduh!");
};

