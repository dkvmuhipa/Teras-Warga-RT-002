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

export const generateSuratPengantar = async (letter: LetterRequest, customConfig?: PdfConfig, isDraft: boolean = true) => {
  try {
    const config = customConfig || getActivePdfConfig();
    
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true // Enable PDF compression
    });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 20;
  const contentWidth = pageWidth - (marginX * 2);
  const centerX = pageWidth / 2;

  if (isDraft) {
      doc.saveGraphicsState();
      doc.setTextColor(220, 220, 220);
      doc.setFontSize(50);
      doc.setFont("helvetica", "bold");
      doc.text("DRAFT / MENUNGGU VALIDASI", centerX, pageHeight / 2, { align: "center", angle: 45 });
      doc.restoreGraphicsState();
      doc.setTextColor(0, 0, 0);
  }

  await drawStandardKopSurat(doc, config, { showPlaceholderIfNoLogo: true });

  const getDocumentTitle = (type: string) => {
    const t = type.toUpperCase();
    if (t.includes('BULOG') || t.includes('BERAS') || t.includes('REKOMENDASI')) return "SURAT REKOMENDASI PENGANTAR";
    if (t.includes('KERAMAIAN')) return "SURAT IZIN KERAMAIAN";
    if (t.includes('NIKAH') || t.includes('N1')) return "SURAT PENGANTAR NIKAH (MODEL N1 - N4)";
    if (t.includes('USAHA') || t.includes('SKDU')) return "SURAT KETERANGAN DOMISILI USAHA (SKDU)";
    if (t.includes('TIDAK MAMPU') || t.includes('SKTM')) return "SURAT KETERANGAN TIDAK MAMPU (SKTM)";
    if (t.includes('KEMATIAN')) return "SURAT KETERANGAN KEMATIAN";
    if (t.includes('KELAHIRAN')) return "SURAT KETERANGAN KELAHIRAN";
    if (t.includes('DOMISILI')) return "SURAT KETERANGAN DOMISILI";
    if (t.includes('PINDAH')) return "SURAT KETERANGAN PINDAH / DATANG";
    if (t.includes('WARIS')) return "SURAT KETERANGAN AHLI WARIS";
    if (t.includes('BERKELAKUAN BAIK')) return "SURAT KETERANGAN BERKELAKUAN BAIK";
    return "SURAT PENGANTAR";
  };

  const title = getDocumentTitle(letter.type);
  
  doc.setFont("times", "bold");
  doc.setFontSize(12);
  doc.text(title, centerX, 52, { align: "center" });
  const textWidth = doc.getTextWidth(title);
  doc.line(centerX - (textWidth / 2), 53, centerX + (textWidth / 2), 53);
  
  doc.setFont("times", "normal");
  doc.setFontSize(11);
  const currentMonthRoman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"][new Date().getMonth()];
  const currentYear = new Date().getFullYear();
  const cleanRtTag = config.rtName ? config.rtName.replace(/\s+/g, '') : 'RT.02/RW.020';
  const rawNomor = letter.letterNumber || `.../${cleanRtTag}/${currentMonthRoman}/${currentYear}`;
  // Bersihkan tanda kurung nyasar pada nomor surat (misal: SRBB(/017 -> SRBB/017)
  const nomorSurat = rawNomor.replace(/\(\//g, '/').replace(/[()]/g, '');
  doc.text(`Nomor : ${nomorSurat}`, centerX, 57, { align: "center" });

  let cursorY = 66;
  const lineHeight = 6;

  const introText = config.introText || `Yang bertanda tangan di bawah ini Ketua ${config.rtName}, Kel. ${config.kelurahan || 'Tondo'}, Kec. ${config.kecamatan || 'Mantikulore'}, Kota ${config.kota || 'Palu'}, Provinsi Sulawesi Tengah menerangkan dengan sebenarnya bahwa :`;
  doc.text(introText, marginX, cursorY, { maxWidth: contentWidth, align: "justify" });
  cursorY += 12;

  const labelX = 28;
  const colonX = 72;
  const valueX = 75;

  const fieldDefinitions = [
      { id: 'applicantName', label: config.fieldLabels?.applicantName || "Nama Lengkap", value: letter.applicantName.toUpperCase() },
      { id: 'nik', label: config.fieldLabels?.nik || "NIK / No KTP", value: letter.nik },
      { id: 'familyHeadName', label: config.fieldLabels?.familyHeadName || "Kepala Keluarga", value: letter.familyHeadName.toUpperCase() },
      { id: 'birthPlaceDate', label: config.fieldLabels?.birthPlaceDate || "Tempat/Tanggal Lahir", value: `${letter.birthPlace.toUpperCase()}, ${letter.birthDate.split('-').reverse().join('-')}` },
      { id: 'gender', label: config.fieldLabels?.gender || "Jenis Kelamin", value: letter.gender },
      { id: 'addressKtp', label: config.fieldLabels?.addressKtp || "Alamat Sesuai KTP", value: letter.addressKtp }, 
      { id: 'currentAddress', label: config.fieldLabels?.currentAddress || "Alamat Domisili", value: letter.currentAddress || letter.addressKtp }, 
      { id: 'religion', label: config.fieldLabels?.religion || "Agama", value: letter.religion },
      { id: 'maritalStatus', label: config.fieldLabels?.maritalStatus || "Status", value: letter.maritalStatus },
      { id: 'job', label: config.fieldLabels?.job || "Pekerjaan", value: letter.job },
      { id: 'education', label: config.fieldLabels?.education || "Pendidikan", value: letter.education || "-" },
      { id: 'familyStatus', label: config.fieldLabels?.familyStatus || "Hub. Keluarga", value: letter.familyStatus || "-" },
      { id: 'bloodType', label: config.fieldLabels?.bloodType || "Gol. Darah", value: letter.bloodType || "-" },
      { id: 'nationality', label: config.fieldLabels?.nationality || "Kewarganegaraan", value: letter.nationality || "Indonesia" },
      { id: 'purposeDetail', label: config.fieldLabels?.purposeDetail || "Keperluan", value: letter.purposeDetail || letter.type } 
  ];

  const fields = fieldDefinitions.filter(f => config.visibleFields ? config.visibleFields[f.id] !== false : true);

  fields.forEach((field, index) => {
      const num = `${index + 1}.`;
      doc.text(num, marginX, cursorY);
      doc.text(field.label, labelX, cursorY);
      doc.text(":", colonX, cursorY);
      
      const splitValue = doc.splitTextToSize(field.value, contentWidth - 55);
      doc.text(splitValue, valueX, cursorY);
      
      cursorY += (lineHeight * splitValue.length); 
      if(splitValue.length > 1) cursorY += 2;
  });

  cursorY += 4;

  const confirmationText = `Orang tersebut adalah benar-benar warga ${config.rtName}, Kel. ${config.kelurahan || 'Tondo'}, Kec. ${config.kecamatan || 'Mantikulore'}, Kota ${config.kota || 'Palu'} dengan data seperti di atas.`;
  doc.text(confirmationText, marginX, cursorY, { maxWidth: contentWidth, align: "justify" });
  
  cursorY += 10;
  const closingText = config.closingText || "Demikian surat keterangan ini dibuat, untuk dipergunakan sebagaimana mestinya.";
  doc.text(closingText, marginX, cursorY, { maxWidth: contentWidth, align: "justify" });

  // Digital Verification Footer for Official Letters
  if (!isDraft) {
    const footerY = pageHeight - 40;
    doc.setDrawColor(200);
    doc.setLineWidth(0.2);
    doc.line(marginX, footerY, pageWidth - marginX, footerY);
    
    // Real QR Code generation
    const qrSize = 22;
    const qrX = marginX;
    const qrY = footerY + 6;

    try {
      const baseUrl = 'https://terasrt02.vercel.app';
      const verificationUrl = `${baseUrl}/#/verify/${letter.id}`;
      const qrCodeDataUrl = await QRCode.toDataURL(verificationUrl, { 
        margin: 1,
        width: 200,
        color: {
          dark: '#1e293b', // Slate-800
          light: '#f8fafc' // Slate-50
        }
      });
      doc.addImage(qrCodeDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);
    } catch (qrError) {
      console.error("Failed to generate QR Code:", qrError);
      // Fallback to a simple box if QR fails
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
    doc.setTextColor(100, 116, 139); // Slate-500
    doc.text(`ID Otentikasi : ${letter.id.toUpperCase()}`, infoX, footerY + 14);
    doc.text(`Kode Rumah    : ${letter.houseId}`, infoX, footerY + 17.5);
    doc.text(`Waktu Terbit  : ${new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' })} WITA`, infoX, footerY + 21);
    
    doc.setFont("times", "italic");
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184); // Slate-400
    const disclaimer = "Dokumen ini diterbitkan secara elektronik melalui Sistem Teras Warga dan merupakan dokumen sah yang tidak memerlukan tanda tangan basah. Keaslian dokumen dapat diverifikasi melalui pemindaian QR Code di atas atau melalui portal resmi layanan warga.";
    const splitDisclaimer = doc.splitTextToSize(disclaimer, contentWidth - qrSize - 10);
    doc.text(splitDisclaimer, infoX, footerY + 26);
    
    doc.setTextColor(0);
  }

  cursorY += 15;
  if (cursorY > pageHeight - 65) {
      doc.addPage();
      cursorY = 25;
  }
  const dateString = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

  const leftSignX = 50;
  doc.setFontSize(11); // Perbaiki ukuran font
  doc.text("Pemohon", leftSignX, cursorY, { align: "center" });

  const rightSignX = 150;
  doc.text(`Palu, ${dateString}`, rightSignX, cursorY, { align: "center" });
  cursorY += 6;
  doc.text(`Ketua ${config.rtName}`, rightSignX, cursorY, { align: "center" });

  const signSpaceY = cursorY + 2; 
  cursorY += 25; 

  doc.text(letter.applicantName, leftSignX, cursorY, { align: "center" });
  doc.text(config.rtChairman, rightSignX, cursorY, { align: "center" });

  if (!isDraft) {
      if (config.signature) {
          try {
            const signImg = await getImageData(config.signature);
            if (signImg) doc.addImage(signImg, 'PNG', rightSignX - 15, signSpaceY, 30, 20);
          } catch(e) {}
      }

      if (config.stamp) {
          try {
             const stampImg = await getImageData(config.stamp);
             // Ukuran stempel diperkecil lagi (20x20) dan posisi disesuaikan
             if (stampImg) doc.addImage(stampImg, 'PNG', rightSignX - 25, signSpaceY - 2, 25, 25);
          } catch(e) {}
      }
  }

  const filenamePrefix = isDraft ? "DRAFT_" : "RESMI_";
  const safeApplicantName = letter.applicantName.replace(/[^a-z0-9]/gi, '_');
  const safeTitle = title.replace(/[^a-z0-9]/gi, '_');
  doc.save(`${filenamePrefix}Surat_${safeTitle}_${safeApplicantName}.pdf`);
  } catch (error) {
    console.error("PDF Generation Error:", error);
    toast.error("Gagal membuat PDF: " + (error instanceof Error ? error.message : "Unknown error"));
  }
};


export const generateOfficialLetterPDF = async (letter: OfficialLetter, customConfig?: PdfConfig) => {
  try {
    const config = customConfig || getActivePdfConfig();
    
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const marginX = 25;
    const contentWidth = pageWidth - (marginX * 2);
    const centerX = pageWidth / 2;

    // --- Watermark for Draft ---
    if (letter.status === 'Draft') {
      doc.saveGraphicsState();
      doc.setTextColor(235, 235, 235);
      doc.setFontSize(50);
      doc.setFont("helvetica", "bold");
      doc.text("DRAFT / KONSEP", centerX, pageHeight / 2, { align: "center", angle: 45 });
      doc.restoreGraphicsState();
      doc.setTextColor(0, 0, 0);
    }

    // --- Professional Header (Kop Surat) ---
    await drawStandardKopSurat(doc, config);

    // --- Date (Top Right) ---
    let cursorY = 55;
    doc.setFont("times", "normal");
    doc.setFontSize(11);
    const dateStr = new Date(letter.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    doc.text(`Palu, ${dateStr}`, pageWidth - marginX, cursorY, { align: "right" });
    cursorY += 10;

    // --- Metadata (Nomor, Lampiran, Perihal) ---
    const labelX = marginX;
    const colonX = marginX + 25;
    const valueX = marginX + 28;

    const drawMetaRow = (label: string, value: string, isBoldValue = false) => {
      doc.setFont("times", "normal");
      doc.text(label, labelX, cursorY);
      doc.text(":", colonX, cursorY);
      if (isBoldValue) doc.setFont("times", "bold");
      doc.text(value, valueX, cursorY);
      doc.setFont("times", "normal");
      cursorY += 6;
    };

    drawMetaRow("Nomor", letter.letterNumber);
    drawMetaRow("Lampiran", "-");
    drawMetaRow("Perihal", letter.subject.toUpperCase(), true);
    cursorY += 6;

    // --- Recipient ---
    doc.text("Kepada Yth,", marginX, cursorY);
    cursorY += 6;
    doc.setFont("times", "bold");
    doc.text(letter.recipient, marginX, cursorY);
    doc.setFont("times", "normal");
    cursorY += 6;
    doc.text("di -", marginX, cursorY);
    cursorY += 6;
    doc.text("   Tempat", marginX, cursorY);
    cursorY += 15;

    // --- Content ---
    doc.text("Dengan hormat,", marginX, cursorY);
    cursorY += 10;

    const renderJustifiedText = (text: string, x: number, y: number, width: number) => {
      // Simple HTML to text conversion for PDF
      // Replace <p> and <br> with newlines, then strip all other tags
      const cleanText = text
        .replace(/<\/p>/gi, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<li>/gi, '• ')
        .replace(/<\/li>/gi, '\n')
        .replace(/<[^>]+>/g, '');

      // Decode HTML entities
      const decodedText = cleanText
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");

      const paragraphs = decodedText.split('\n');
      let currentY = y;
      const bottomMargin = 45; // Leave space for footer/SODD
      
      paragraphs.forEach(para => {
        const trimmedPara = para.trim();
        if (!trimmedPara) {
          currentY += 5;
          return;
        }
        
        const lines = doc.splitTextToSize(trimmedPara, width);
        lines.forEach((line: string, index: number) => {
          // Check for page break
          if (currentY > pageHeight - bottomMargin) {
            doc.addPage();
            currentY = 25; // Top margin for subsequent pages
            
            // Re-apply watermark if it's a draft
            if (letter.status === 'Draft') {
              doc.saveGraphicsState();
              doc.setGState(new (doc as any).GState({ opacity: 0.1 }));
              doc.setTextColor(200, 200, 200);
              doc.setFontSize(50);
              doc.setFont("helvetica", "bold");
              doc.text("DRAFT / KONSEP", centerX, pageHeight / 2, { align: "center", angle: 45 });
              doc.restoreGraphicsState();
              doc.setTextColor(0, 0, 0);
            }
          }

          const isLastLine = index === lines.length - 1;
          doc.text(line, x, currentY, { 
            align: isLastLine ? "left" : "justify",
            maxWidth: width
          });
          currentY += 6.5;
        });
        currentY += 2;
      });
      
      return currentY;
    };

    cursorY = renderJustifiedText(letter.content, marginX, cursorY, contentWidth);
    cursorY += 5;

    // Closing
    const closingText = "Demikian surat ini kami sampaikan, atas perhatian dan kerjasamanya kami ucapkan terima kasih.";
    cursorY = renderJustifiedText(closingText, marginX, cursorY, contentWidth);
    cursorY += 15;

    // --- Signature Section ---
    // If signature doesn't fit on the current page, move to next
    if (cursorY > pageHeight - 65) {
      doc.addPage();
      cursorY = 25;
    }

    const signX = pageWidth - 65;
    doc.setFont("times", "normal");
    doc.text(`Ketua ${config.rtName}`, signX, cursorY, { align: "center" });
    
    const signSpaceY = cursorY + 5;
    cursorY += 30;
    
    doc.setFont("times", "bold");
    doc.text(config.rtChairman, signX, cursorY, { align: "center" });
    const chairmanWidth = doc.getTextWidth(config.rtChairman);
    doc.line(signX - (chairmanWidth / 2), cursorY + 1, signX + (chairmanWidth / 2), cursorY + 1);

    // Add Stamp and Signature
    if (letter.status === 'Published') {
      try {
        if (config.signature) {
          const signImg = await getImageData(config.signature);
          if (signImg) doc.addImage(signImg, 'PNG', signX - 15, signSpaceY, 30, 20);
        }
        if (config.stamp) {
          const stampImg = await getImageData(config.stamp);
          if (stampImg) doc.addImage(stampImg, 'PNG', signX - 25, signSpaceY - 5, 25, 25);
        }
      } catch (e) {}

      // Digital Verification Footer (SODD) - Same as Surat Pengantar
      const footerY = pageHeight - 40;
      doc.setDrawColor(200);
      doc.setLineWidth(0.2);
      doc.line(marginX, footerY, pageWidth - marginX, footerY);
      
      const qrSize = 22;
      const qrX = marginX;
      const qrY = footerY + 6;

      try {
        const baseUrl = window.location.origin;
        const verificationUrl = `${baseUrl}/#/verify-official/${letter.id}`;
        const qrCodeDataUrl = await QRCode.toDataURL(verificationUrl, { 
          margin: 1,
          width: 200,
          color: { dark: '#1e293b', light: '#f8fafc' }
        });
        doc.addImage(qrCodeDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);
      } catch (e) {}

      const infoX = qrX + qrSize + 6;
      doc.setFont("times", "bold");
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      doc.text("SISTEM OTENTIKASI DOKUMEN DIGITAL (SODD)", infoX, footerY + 10);
      
      doc.setFont("times", "normal");
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(`ID Otentikasi : ${letter.id.toUpperCase()}`, infoX, footerY + 14);
      doc.text(`Jenis Surat    : ${letter.type.toUpperCase()}`, infoX, footerY + 17.5);
      doc.text(`Waktu Terbit  : ${new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' })} WITA`, infoX, footerY + 21);
      
      doc.setFont("times", "italic");
      doc.setFontSize(6.5);
      doc.setTextColor(148, 163, 184);
      const disclaimer = "Dokumen ini diterbitkan secara elektronik melalui Sistem Teras Warga dan merupakan dokumen sah yang tidak memerlukan tanda tangan basah. Keaslian dokumen dapat diverifikasi melalui pemindaian QR Code di atas.";
      const splitDisclaimer = doc.splitTextToSize(disclaimer, contentWidth - qrSize - 10);
      doc.text(splitDisclaimer, infoX, footerY + 26);
      
      doc.setTextColor(0);
    }

    doc.save(`Surat_${letter.type}_${letter.letterNumber.replace(/\//g, '-')}.pdf`);
  } catch (error) {
    console.error("Official PDF Generation Error:", error);
    toast.error("Gagal membuat PDF: " + (error instanceof Error ? error.message : "Unknown error"));
  }
};


export const generateReportReceiptPDF = async (report: Report, customConfig?: PdfConfig) => {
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
    doc.setFontSize(7);
    doc.setFont("times", "normal");
    const addressLines = doc.splitTextToSize(config.rtAddress, 80);
    doc.text(addressLines, centerX + 5, 20, { align: "center" });
    doc.setLineWidth(0.5);
    doc.line(margin, 28, pageWidth - margin, 28);

    // Title
    doc.setFont("times", "bold");
    doc.setFontSize(14);
    doc.text("BUKTI LAPORAN WARGA", centerX, 38, { align: "center" });
    
    doc.setFontSize(8);
    doc.setFont("times", "normal");
    doc.text(`No. Ref: ${report.id.substring(0, 8).toUpperCase()}`, pageWidth - margin - 5, 45, { align: "right" });

    let y = 52;
    const drawRow = (label: string, value: string) => {
        doc.setFont("times", "bold");
        doc.setFontSize(9);
        doc.text(label, margin + 5, y);
        doc.text(":", margin + 40, y);
        doc.setFont("times", "normal");
        const splitVal = doc.splitTextToSize(value || '-', pageWidth - margin - 55);
        doc.text(splitVal, margin + 43, y);
        y += (splitVal.length * 5) + 3;
    };

    drawRow("Tanggal Laporan", new Date(report.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }));
    drawRow("Kategori", report.type);
    drawRow("Nama Pelapor", report.reporterName);
    drawRow("Lokasi/Unit", report.houseId || "-");
    drawRow("Deskripsi Kejadian", report.description);
    drawRow("Status Saat Ini", report.status);

    y += 10;
    const signX = pageWidth - 45;
    doc.setFontSize(9);
    doc.text(`Dicetak pada: ${new Date().toLocaleString('id-ID')}`, margin + 5, y);
    
    doc.text(`Ketua ${config.rtName}`, signX, y, { align: "center" });
    const signSpaceY = y + 2;
    y += 20;
    doc.setFont("times", "bold");
    doc.text(config.rtChairman, signX, y, { align: "center" });
    doc.line(signX - 15, y + 1, signX + 15, y + 1);

    // Add Signature then Stamp (Stamp on top)
    try {
        if (config.signature) {
            const signImg = await getImageData(config.signature);
            if (signImg) doc.addImage(signImg, 'PNG', signX - 12, signSpaceY + 2, 24, 15);
        }
        if (config.stamp) {
            const stampImg = await getImageData(config.stamp);
            if (stampImg) doc.addImage(stampImg, 'PNG', signX - 20, signSpaceY - 2, 18, 18);
        }
    } catch (e) { console.error(e); }

    doc.setFontSize(7);
    doc.setFont("times", "italic");
    doc.setTextColor(150);
    doc.text("Bukti lapor digital ini sah dan diterbitkan oleh Sistem Teras Warga.", centerX, pageHeight - 8, { align: "center" });

    doc.save(`Bukti_Lapor_${report.id.substring(0, 8)}.pdf`);
};


export const generateIncidentReportPDF = async (reports: Report[], houses: House[], customConfig?: PdfConfig) => {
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

    // Fetch Logo once
    let logoData = '';
    try {
        logoData = await getImageData(config.logo);
    } catch (e) { console.error(e); }

    const drawHeader = (isFirstPage = false) => {
        if (isFirstPage) {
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
            doc.setFontSize(12);
            doc.text("REKAPITULASI LAPORAN & TEMUAN LAPANGAN", centerX, 55, { align: "center" });
            doc.line(centerX - 45, 56, centerX + 45, 56);
        } else {
            doc.setFont("times", "bold");
            doc.setFontSize(9);
            doc.setTextColor(100, 116, 139);
            doc.text(`PENGURUS ${config.rtName} | LAPORAN & TEMUAN LAPANGAN (Lanjutan)`, margin, 12);
            doc.setTextColor(0);
            doc.setLineWidth(0.2);
            doc.line(margin, 14, pageWidth - margin, 14);
        }
    };

    drawHeader(true);
    let y = 65;

    // Statistics Summary
    doc.setFont("times", "normal");
    doc.setFontSize(9);
    doc.text(`Dicetak: ${new Date().toLocaleString('id-ID')}`, margin, y);
    doc.text(`Total Laporan: ${reports.length}`, pageWidth - margin, y, { align: "right" });
    y += 10;

    const sortedReports = [...reports].sort((a, b) => 
        new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    if (sortedReports.length === 0) {
        doc.setFont("times", "italic");
        doc.text("Tidak ada data laporan ditemukan.", centerX, y + 10, { align: "center" });
    } else {
        sortedReports.forEach((report, index) => {
            // Check for page break
            if (y > 240) {
                doc.addPage();
                drawHeader(false);
                y = 22;
            }

            // Report Header Box
            doc.setFillColor(245, 245, 245);
            doc.rect(margin, y - 5, contentWidth, 8, 'F');
            doc.setFont("times", "bold");
            doc.setFontSize(10);
            doc.text(`${index + 1}. [${report.type.toUpperCase()}] - ${new Date(report.date).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`, margin + 3, y);
            
            // Status Tag
            const isDone = report.status === 'Selesai';
            doc.setFillColor(isDone ? 200 : 255, isDone ? 255 : 220, isDone ? 200 : 150);
            doc.roundedRect(pageWidth - margin - 25, y - 4, 22, 6, 1, 1, 'F');
            doc.setFontSize(8);
            doc.setTextColor(isDone ? 0 : 150, isDone ? 100 : 0, 0);
            doc.text(report.status.toUpperCase(), pageWidth - margin - 14, y, { align: "center" });
            doc.setTextColor(0);
            y += 8;

            // Details Section
            doc.setFont("times", "normal");
            doc.setFontSize(9);
            
            // Reporter & House Info
            const house = houses.find(h => h.id === report.reporterHouseId || h.id === report.houseId);
            const reporterText = `Pelapor: ${report.reporterName || 'Anonim'}`;
            const houseText = house ? `Unit: ${house.block}-${house.number} (${house.status === 'Occupied' ? 'Dihuni' : 'Kosong/Lainnya'})` : `Unit: ${report.houseId || '-'}`;
            
            doc.text(reporterText, margin + 5, y);
            doc.text(houseText, margin + 80, y);
            y += 5;

            // Resident Details
            if (house) {
                const residentInfo = `Penghuni: ${house.headOfFamily || '-'} | Telp: ${house.phone || '-'}`;
                doc.text(residentInfo, margin + 5, y);
                y += 5;
            }

            // Description
            doc.setFont("times", "bold");
            doc.text("Keterangan/Aduan:", margin + 5, y);
            y += 4;
            doc.setFont("times", "normal");
            const splitDesc = doc.splitTextToSize(report.description, contentWidth - 20);
            doc.text(splitDesc, margin + 10, y);
            y += (splitDesc.length * 4.5) + 5;

            // Separator
            doc.setDrawColor(230, 230, 230);
            doc.line(margin, y - 2, pageWidth - margin, y - 2);
            y += 5;
        });
    }

    // Signature Area
    if (y > 240) {
        doc.addPage();
        drawHeader(false);
        y = 22;
    } else {
        y += 10;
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

    // Page Numbers
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setFont("times", "italic");
        doc.setTextColor(150);
        doc.text(`Halaman ${i} dari ${totalPages} - SiTeras RT02`, centerX, pageHeight - 10, { align: "center" });
    }

    doc.save(`Rekap_Laporan_RT02_${new Date().toISOString().split('T')[0]}.pdf`);
};


export const generateSingleMutationCertificatePDF = async (log: PopulationChangeLog, customConfig?: PdfConfig) => {
    const config = customConfig || getActivePdfConfig();
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    
    const marginX = 20;
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const centerX = pageWidth / 2;
    let cursorY = 15;

    // Header Kop Surat
    await drawStandardKopSurat(doc, config, { showPlaceholderIfNoLogo: true });

    cursorY = 52;

    // Judul Surat
    const typeTitle = log.type === 'Newcomer' ? 'SURAT KETERANGAN DOMISILI WARGA BARU' :
                      log.type === 'MovedOut' ? 'SURAT KETERANGAN PINDAH DOMISILI' :
                      log.type === 'Birth' ? 'SURAT KETERANGAN KELAHIRAN' : 'SURAT KETERANGAN KEMATIAN';
    
    doc.setFont("times", "bold");
    doc.setFontSize(12);
    doc.text(typeTitle, centerX, cursorY, { align: "center" });
    const titleWidth = doc.getTextWidth(typeTitle);
    doc.line(centerX - (titleWidth / 2), cursorY + 1, centerX + (titleWidth / 2), cursorY + 1);

    cursorY += 6;
    doc.setFont("times", "normal");
    doc.setFontSize(10);
    doc.text(`Nomor: ${log.id.substring(0, 8).toUpperCase()}/SKM-RT02/${new Date().getFullYear()}`, centerX, cursorY, { align: "center" });

    cursorY += 12;
    doc.text("Yang bertanda tangan di bawah ini, Pengurus Rukun Tetangga (RT) 02 Kelurahan Tondo dengan ini menerangkan bahwa:", marginX, cursorY, { maxWidth: 170 });
    cursorY += 10;

    // Detail Data Warga
    const drawRow = (label: string, value: string) => {
        doc.setFont("times", "bold");
        doc.text(label, marginX + 5, cursorY);
        doc.text(":", marginX + 55, cursorY);
        doc.setFont("times", "normal");
        doc.text(value || "-", marginX + 58, cursorY, { maxWidth: 110 });
        cursorY += 6;
    };

    drawRow("Nama Lengkap", log.name || "-");
    drawRow("ID / Blok Rumah", log.houseId || "-");
    drawRow("Tanggal Peristiwa", new Date(log.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }));
    drawRow("Jenis Peristiwa Mutasi", log.type === 'Newcomer' ? 'Warga Baru / Datang' : log.type === 'MovedOut' ? 'Pindah Keluar' : log.type === 'Birth' ? 'Kelahiran' : 'Kematian');

    if (log.type === 'Newcomer') {
        drawRow("Alamat Asal", log.details?.previousAddress || "-");
        drawRow("Status Kepenghunian", log.details?.residenceType || "Tetap");
    } else if (log.type === 'MovedOut') {
        drawRow("Alamat Tujuan Pindah", log.details?.newAddress || "-");
        drawRow("Alasan Kepindahan", log.details?.reasonForMoving || "-");
    } else if (log.type === 'Birth') {
        drawRow("Nama Orang Tua", `${log.details?.fatherName || '-'} / ${log.details?.motherName || '-'}`);
        drawRow("Jenis Kelamin Bayi", log.details?.gender || "-");
    } else if (log.type === 'Death') {
        drawRow("Penyebab Kematian", log.details?.causeOfDeath || "-");
        drawRow("Tempat Meninggal", log.details?.placeOfDeath || "-");
    }

    drawRow("Keterangan Tambahan", log.description || "Telah dicatat secara resmi pada Log Mutasi RT 02.");

    cursorY += 6;
    doc.text("Demikian Surat Keterangan ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.", marginX, cursorY, { maxWidth: 170 });

    // TTD Section (Identik dengan Surat Pengantar)
    cursorY += 15;
    const signX = pageWidth - 60;
    doc.setFontSize(11);
    doc.text(`Palu, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, signX, cursorY, { align: "center" });
    cursorY += 6;
    doc.text(`Ketua ${config.rtName}`, signX, cursorY, { align: "center" });

    const signSpaceY = cursorY + 2;
    cursorY += 25;

    doc.setFont("times", "bold");
    doc.text(config.rtChairman, signX, cursorY, { align: "center" });
    const chairmanWidth = doc.getTextWidth(config.rtChairman);
    doc.line(signX - (chairmanWidth / 2), cursorY + 1, signX + (chairmanWidth / 2), cursorY + 1);

    // Stempel & TTD (Presisi identik)
    try {
        if (config.signature) {
            const signImg = await getImageData(config.signature);
            if (signImg) doc.addImage(signImg, 'PNG', signX - 15, signSpaceY, 30, 20);
        }
        if (config.stamp) {
            const stampImg = await getImageData(config.stamp);
            if (stampImg) doc.addImage(stampImg, 'PNG', signX - 25, signSpaceY - 2, 25, 25);
        }
    } catch (e) {}

    // Footer Digital Authentication SODD
    const footerY = pageHeight - 40;
    doc.setDrawColor(200);
    doc.setLineWidth(0.2);
    doc.line(marginX, footerY, pageWidth - marginX, footerY);

    const qrSize = 22;
    const qrX = marginX;
    const qrY = footerY + 6;

    try {
        const baseUrl = 'https://terasrt02.vercel.app';
        const verificationUrl = `${baseUrl}/#/verify-official/${log.id}`;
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
    const contentW = pageWidth - (marginX * 2);
    doc.setFont("times", "bold");
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text("SISTEM OTENTIKASI DOKUMEN DIGITAL (SODD)", infoX, footerY + 10);

    doc.setFont("times", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(`ID Otentikasi : ${log.id.toUpperCase()}`, infoX, footerY + 14);
    doc.text(`Kode Rumah    : ${log.houseId}`, infoX, footerY + 17.5);
    doc.text(`Waktu Terbit  : ${new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' })} WITA`, infoX, footerY + 21);

    doc.setFont("times", "italic");
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    const disclaimer = "Dokumen ini diterbitkan secara elektronik melalui Sistem Teras Warga dan merupakan dokumen sah yang tidak memerlukan tanda tangan basah. Keaslian dokumen dapat diverifikasi melalui pemindaian QR Code di atas atau melalui portal resmi layanan warga.";
    const splitDisclaimer = doc.splitTextToSize(disclaimer, contentW - qrSize - 10);
    doc.text(splitDisclaimer, infoX, footerY + 26);

    doc.setTextColor(0);

    doc.save(`Surat_Pengantar_Mutasi_${log.type}_${(log.name || 'Warga').replace(/\s+/g, '_')}.pdf`);
    toast.success(`Surat Pengantar Mutasi (PDF) berhasil diunduh!`);
};


export const generateRulesPDF = async (rule: { title: string; nomorBerkas: string; nomorSurat: string; tentang: string; menimbang: string; items: string[] }, customConfig?: PdfConfig) => {
    const config = customConfig || getActivePdfConfig();
    const doc = new jsPDF({ 
        orientation: "portrait", 
        unit: "mm", 
        format: "a4",
        compress: true 
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 18;
    const centerX = pageWidth / 2;

    // Load Logo, Stamp & Signature Image Data
    let logoData = '';
    let stampData = '';
    let signatureData = '';
    try {
        if (config.logo) logoData = await getImageData(config.logo);
        if (config.stamp) stampData = await getImageData(config.stamp);
        if (config.signature) signatureData = await getImageData(config.signature);
    } catch (e) {
        console.warn("Could not load images for PDF:", e);
    }

    // Render Logo Resmi Pemkot / RT di Sisi Kiri Kop Surat
    if (logoData) {
        doc.addImage(logoData, 'PNG', margin, 10, 22, 28);
    }

    // Background Subtle Watermark
    doc.setTextColor(240, 243, 248);
    doc.setFont("times", "bold");
    doc.setFontSize(54);
    doc.text("DOKUMEN HUKUM RT 02", centerX, pageHeight / 2, { align: "center", angle: 45 });

    // Restores Text Color
    doc.setTextColor(0, 0, 0);

    // KOP SURAT PERSURATAN BAKU PEMERINTAHAN (TATA NASKAH DINAS PERMENDAGRI / PERWALI)
    doc.setFont("times", "bold"); 
    doc.setFontSize(13);
    doc.setTextColor(0, 0, 0);
    doc.text(`PEMERINTAH KOTA ${config.kota?.toUpperCase() || 'PALU'}`, centerX, 14, { align: "center" });
    doc.setFontSize(13);
    doc.text(`KECAMATAN ${config.kecamatan?.toUpperCase() || 'MANTIKULORE'}`, centerX, 19.5, { align: "center" });
    doc.setFontSize(13);
    doc.text(`KELURAHAN ${config.kelurahan?.toUpperCase() || 'TONDO'}`, centerX, 25, { align: "center" });
    doc.setFontSize(14);
    doc.text(`PENGURUS ${config.rtName?.toUpperCase() || 'RT 02'} RW 020`, centerX, 31, { align: "center" });

    doc.setFontSize(9);
    doc.setFont("times", "normal");
    doc.text(`Sekretariat: ${config.rtAddress || 'Jl. Pue Lombe Blok C10-08 Huntap Tondo 2, Kode Pos 94119'}`, centerX, 36.5, { align: "center" });

    // Double Kop Divider Line (Baku Tata Naskah Dinas: Tebal 1.0mm & Tipis 0.3mm)
    doc.setLineWidth(1.0);
    doc.setDrawColor(0, 0, 0);
    doc.line(margin, 40, pageWidth - margin, 40);
    doc.setLineWidth(0.3);
    doc.line(margin, 41.2, pageWidth - margin, 41.2);

    // Judul Naskah Keputusan
    doc.setFont("times", "bold");
    doc.setFontSize(12);
    doc.text("PERATURAN & TATA TERTIB LINGKUNGAN RESMI RT 02", centerX, 50, { align: "center" });
    
    doc.setFontSize(9.5);
    doc.setFont("times", "bold");
    doc.text(`KODE REGISTRASI: ${rule.nomorBerkas} | ${rule.nomorSurat.toUpperCase()}`, centerX, 55.5, { align: "center" });

    // Konsideran Menimbang & Tentang
    let currentY = 63;
    doc.setFontSize(9.5);
    
    doc.setFont("times", "bold");
    doc.text("TENTANG   :", margin, currentY);
    doc.setFont("times", "normal");
    const tentangLines = doc.splitTextToSize(rule.tentang, 140);
    doc.text(tentangLines, margin + 26, currentY);
    currentY += (tentangLines.length * 4.5) + 3;

    doc.setFont("times", "bold");
    doc.text("MENIMBANG :", margin, currentY);
    doc.setFont("times", "italic");
    const menimbangLines = doc.splitTextToSize(rule.menimbang, 138);
    doc.text(menimbangLines, margin + 26, currentY);
    currentY += (menimbangLines.length * 4.5) + 6;

    // Tabel Ketentuan Pasal
    autoTable(doc, {
        startY: currentY,
        margin: { left: margin, right: margin },
        head: [['Pasal / Poin', 'Ketentuan & Ketetapan Hukum Tata Tertib RT 02']],
        body: rule.items.map((item, idx) => [
            `Pasal ${idx + 1}`,
            item
        ]),
        styles: { font: 'times', fontSize: 9, cellPadding: 3.5, textColor: [15, 23, 42] },
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
            0: { cellWidth: 24, fontStyle: 'bold', halign: 'center' },
            1: { cellWidth: 150 }
        },
        didDrawPage: (data) => {
            const pageCount = (doc as any).internal.getNumberOfPages();
            doc.setFontSize(8);
            doc.setFont("times", "italic");
            doc.setTextColor(100, 116, 139);
            doc.text(`Teras Warga RT 02 - Lembaran Salinan Peraturan Resmi [Hal ${data.pageNumber} dari ${pageCount}]`, margin, pageHeight - 8);
            doc.text(`Kode Dokumen: ${rule.nomorBerkas}`, pageWidth - margin, pageHeight - 8, { align: "right" });
        }
    });

    const finalY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 12 : 200;
    const sigX = pageWidth - margin - 55;

    // Area Tanda Tangan & Legalisasi Digital
    if (finalY + 38 > pageHeight) {
        doc.addPage();
    }

    const stampY = finalY > pageHeight - 45 ? pageHeight - 45 : finalY;
    
    doc.setTextColor(0, 0, 0);
    doc.setFont("times", "normal");
    doc.setFontSize(9.5);
    doc.text(`Ditetapkan di : Palu`, sigX, stampY);
    doc.text(`Pada Tanggal : ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, sigX, stampY + 5);
    doc.text(`Ketua ${config.rtName || 'RT 02'} RW 020,`, sigX, stampY + 10);
    
    // Render Stempel Asli RT dari Pengaturan Admin jika ada
    if (stampData) {
        doc.addImage(stampData, 'PNG', sigX - 18, stampY + 8, 30, 30);
    } else {
        // Fallback Digital Stamp Circle
        doc.setDrawColor(37, 99, 235);
        doc.setLineWidth(0.4);
        doc.circle(sigX - 8, stampY + 22, 10);
        doc.setFontSize(6.5);
        doc.setFont("times", "bold");
        doc.setTextColor(37, 99, 235);
        doc.text("PENGURUS RT 02", sigX - 8, stampY + 20, { align: "center" });
        doc.text("VERIFIED", sigX - 8, stampY + 23, { align: "center" });
    }

    // Render Tanda Tangan Basah / Digital Image jika tersedia
    if (signatureData) {
        doc.addImage(signatureData, 'PNG', sigX + 5, stampY + 11, 32, 16);
    }

    // Nama Ketua RT
    doc.setFontSize(10);
    doc.setFont("times", "bold");
    doc.setTextColor(0, 0, 0);
    doc.text(config.rtChairman || 'IRFAN ARIANTO', sigX, stampY + 28);
    doc.setFontSize(8.5);
    doc.setFont("times", "normal");
    doc.text(`NIP/ID: RT02-PLU-${new Date().getFullYear()}`, sigX, stampY + 32);

    doc.save(`Berkas_Peraturan_${rule.nomorBerkas}_RT02.pdf`);
    toast.success(`Dokumen Peraturan ${rule.nomorBerkas} (PDF) dengan Logo, Stempel & TTD Resmi berhasil diunduh!`);
};


export const generateAllRulesPDF = async (allRules: Array<{ title: string; nomorBerkas: string; nomorSurat: string; tentang: string; menimbang: string; items: string[] }>, customConfig?: PdfConfig) => {
    const config = customConfig || getActivePdfConfig();
    const doc = new jsPDF({ 
        orientation: "portrait", 
        unit: "mm", 
        format: "a4",
        compress: true 
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 18;
    const centerX = pageWidth / 2;

    // Load Logo, Stamp & Signature Image Data
    let logoData = '';
    let stampData = '';
    let signatureData = '';
    try {
        if (config.logo) logoData = await getImageData(config.logo);
        if (config.stamp) stampData = await getImageData(config.stamp);
        if (config.signature) signatureData = await getImageData(config.signature);
    } catch (e) {
        console.warn("Could not load images for PDF:", e);
    }

    // Render Logo Resmi Pemkot / RT di Sisi Kiri Kop Surat
    if (logoData) {
        doc.addImage(logoData, 'PNG', margin, 10, 22, 28);
    }

    // Cover / Header Kop Utama Baku
    doc.setFont("times", "bold"); 
    doc.setFontSize(13);
    doc.text(`PEMERINTAH KOTA ${config.kota?.toUpperCase() || 'PALU'}`, centerX, 14, { align: "center" });
    doc.setFontSize(13);
    doc.text(`KECAMATAN ${config.kecamatan?.toUpperCase() || 'MANTIKULORE'}`, centerX, 19.5, { align: "center" });
    doc.setFontSize(13);
    doc.text(`KELURAHAN ${config.kelurahan?.toUpperCase() || 'TONDO'}`, centerX, 25, { align: "center" });
    doc.setFontSize(14);
    doc.text(`PENGURUS ${config.rtName?.toUpperCase() || 'RT 02'} RW 020`, centerX, 31, { align: "center" });

    doc.setFontSize(9);
    doc.setFont("times", "normal");
    doc.text(`Sekretariat: ${config.rtAddress || 'Jl. Pue Lombe Blok C10-08 Huntap Tondo 2, Kode Pos 94119'}`, centerX, 36.5, { align: "center" });

    // Double Line Kop Baku
    doc.setLineWidth(1.0);
    doc.setDrawColor(0, 0, 0);
    doc.line(margin, 40, pageWidth - margin, 40);
    doc.setLineWidth(0.3);
    doc.line(margin, 41.2, pageWidth - margin, 41.2);

    // Judul Utama BUKU HIMPUNAN PERATURAN
    doc.setFont("times", "bold");
    doc.setFontSize(13.5);
    doc.text("BUKU HIMPUNAN PERATURAN & TATA TERTIB RESMI RT 02", centerX, 51, { align: "center" });
    doc.setFontSize(9.5);
    doc.setFont("times", "bold");
    doc.text(`KODIFIKASI RESMI ${allRules.length} BAB TATA TERTIB & PERATURAN LINGKUNGAN HUNTAP TONDO 2`, centerX, 56.5, { align: "center" });

    let startY = 64;

    allRules.forEach((rule, idx) => {
        // Halaman Baru untuk Tiap BAB (Page Break per BAB) kecuali BAB 1 pada Halaman Pertama
        if (idx > 0) {
            doc.addPage();
            startY = 20;
        }

        // Header Judul BAB (Warna Slate Gelap, Font Tegas)
        doc.setFont("times", "bold");
        doc.setFontSize(11);
        doc.setTextColor(30, 41, 59);
        const babTitle = `BAB ${idx + 1}: ${rule.title.toUpperCase()} (${rule.nomorSurat})`;
        const titleLines = doc.splitTextToSize(babTitle, pageWidth - (margin * 2) - 45);
        doc.text(titleLines, margin, startY);
        
        doc.setFontSize(8.5);
        doc.setFont("times", "bold");
        doc.setTextColor(71, 85, 105);
        doc.text(`KODE: ${rule.nomorBerkas}`, pageWidth - margin, startY, { align: 'right' });
        
        startY += (titleLines.length * 5) + 1;

        doc.setFontSize(8.5);
        doc.setFont("times", "italic");
        doc.setTextColor(100, 116, 139);
        const tentangTxt = doc.splitTextToSize(`Tentang: ${rule.tentang}`, pageWidth - (margin * 2));
        doc.text(tentangTxt, margin, startY);
        startY += (tentangTxt.length * 3.8) + 3;

        autoTable(doc, {
            startY: startY,
            margin: { left: margin, right: margin },
            head: [['Pasal / Poin', 'Ketentuan & Ketetapan Hukum Tata Tertib RT 02']],
            body: rule.items.map((item, pIdx) => [
                `Pasal ${pIdx + 1}`,
                item
            ]),
            styles: { font: 'times', fontSize: 8.5, cellPadding: 3.5, textColor: [15, 23, 42] },
            headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
            alternateRowStyles: { fillColor: [248, 250, 252] },
            columnStyles: {
                0: { cellWidth: 24, fontStyle: 'bold', halign: 'center' },
                1: { cellWidth: 148 }
            },
            didDrawPage: (data) => {
                const pageCount = (doc as any).internal.getNumberOfPages();
                doc.setFontSize(8);
                doc.setFont("times", "italic");
                doc.setTextColor(100, 116, 139);
                doc.text(`Buku Naskah Kompilasi Peraturan Resmi RT 02 [Hal ${data.pageNumber} dari ${pageCount}]`, margin, pageHeight - 8);
                doc.text(`Kode Dokumen: ${rule.nomorBerkas}`, pageWidth - margin, pageHeight - 8, { align: "right" });
            }
        });

        startY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 12 : startY + 50;
    });

    // Area Tanda Tangan Pengesahan Akhir
    const finalPageHeight = doc.internal.pageSize.getHeight();
    if (startY + 40 > finalPageHeight) {
        doc.addPage();
        startY = 25;
    }

    const sigX = pageWidth - margin - 55;
    doc.setTextColor(0, 0, 0);
    doc.setFont("times", "normal");
    doc.setFontSize(9.5);
    doc.text(`Ditetapkan & Disahkan di : Palu`, sigX, startY);
    doc.text(`Pada Tanggal : ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, sigX, startY + 5);
    doc.text(`Ketua ${config.rtName || 'RT 02'} RW 020,`, sigX, startY + 10);
    
    // Render Stempel Asli RT dari Pengaturan Admin jika ada
    if (stampData) {
        doc.addImage(stampData, 'PNG', sigX - 18, startY + 8, 30, 30);
    } else {
        // Digital Stamp Circle
        doc.setDrawColor(37, 99, 235);
        doc.setLineWidth(0.4);
        doc.circle(sigX - 8, startY + 22, 10);
        doc.setFontSize(6.5);
        doc.setFont("times", "bold");
        doc.setTextColor(37, 99, 235);
        doc.text("PENGURUS RT 02", sigX - 8, startY + 20, { align: "center" });
        doc.text("VERIFIED", sigX - 8, startY + 23, { align: "center" });
    }

    // Render Tanda Tangan Basah / Digital Image jika tersedia
    if (signatureData) {
        doc.addImage(signatureData, 'PNG', sigX + 5, startY + 11, 32, 16);
    }

    doc.setFontSize(10);
    doc.setFont("times", "bold");
    doc.setTextColor(0, 0, 0);
    doc.text(config.rtChairman || 'IRFAN ARIANTO', sigX, startY + 28);
    doc.setFontSize(8.5);
    doc.setFont("times", "normal");
    doc.text(`NIP/ID: RT02-PLU-${new Date().getFullYear()}`, sigX, startY + 32);

    doc.save(`Buku_Himpunan_Peraturan_Lengkap_RT02.pdf`);
    toast.success(`Buku Himpunan Seluruh Peraturan RT 02 (${allRules.length} BAB PDF) dengan Logo, Stempel & TTD Resmi berhasil diunduh!`);
};

