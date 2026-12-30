import { jsPDF } from "jspdf";
import autoTable from 'jspdf-autotable';
import QRCode from "qrcode";
import { toast } from "sonner";
import { LetterRequest, PdfConfig, House, PaymentStatus, Report, PopulationReport, OfficialLetter, CashFlow, PopulationChangeLog, Official, MonthlyActivityReport, AnnualLPJReport, SocialAidItem, SocialAidRecipient } from "../../types";
import { DEFAULT_PDF_CONFIG } from "../../constants";
import { getActivePdfConfig } from "../tenantService";
import { isMonthMatch, getIndonesianMonthYear } from "../../src/utils/dateUtils";
import { naturalSortBlockAndNumber, getDriveId, convertToDirectLink, getDriveThumbnail } from "../../src/utils/driveAndSortUtils";

export { getDriveId, convertToDirectLink, getDriveThumbnail };

const originalSetFont = jsPDF.prototype.setFont;
jsPDF.prototype.setFont = function (this: any, fontName: string, fontStyle?: string, ...args: any[]) {
    const resolvedFont = fontName === "times" ? "helvetica" : fontName;
    return originalSetFont.call(this, resolvedFont, fontStyle, ...args);
};

// ... (existing helper functions) ...


export // --- Shared Helper Functions ---
const getImageData = (source: string): Promise<string> => {
  return new Promise((resolve) => {
    if (!source) { resolve(''); return; }
    if (source.startsWith('data:image')) { resolve(source); return; }
    const directUrl = convertToDirectLink(source);
    const img = new Image();
    img.setAttribute('crossOrigin', 'anonymous');
    img.onload = () => {
      const canvas = document.createElement('canvas');
      
      // Optimize image size: Max 800px for logos/stamps to reduce PDF size
      const MAX_DIM = 800;
      let width = img.width;
      let height = img.height;
      
      if (width > MAX_DIM || height > MAX_DIM) {
        if (width > height) {
          height = (height / width) * MAX_DIM;
          width = MAX_DIM;
        } else {
          width = (width / height) * MAX_DIM;
          height = MAX_DIM;
        }
      }
      
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
          try {
            ctx.drawImage(img, 0, 0, width, height);
            // Use JPEG for non-transparent or PNG with compression if needed
            // For stamps/logos we usually want PNG for transparency, but we can use a lower bit depth or just the resized version
            resolve(canvas.toDataURL('image/png')); 
          } catch (e) { resolve(''); }
      } else { resolve(''); }
    };
    img.onerror = () => { resolve(''); };
    img.src = directUrl.includes('?') ? `${directUrl}&t=${Date.now()}` : `${directUrl}?t=${Date.now()}`;
  });
};


/**
 * Renders a standardized, perfectly aligned Kop Surat header.
 * - Computes proportional dimensions via doc.getImageProperties so the logo retains its true aspect ratio
 * - Centers the logo both vertically and horizontally in its allotted bounding box
 * - Sets consistent typography (13pt bold for government lines, 13.5pt bold for RT name, 9pt italic for address)
 * - Harmonizes text center (114mm with logo vs 105mm without) to perfectly balance between left logo and right margin
 * - Ensures safe padding so the address line never collides with the logo
 * - Draws standard double divider line with proper spacing
 */
export const drawStandardKopSuratSync = (
  doc: jsPDF,
  config: PdfConfig,
  logoData?: string,
  options?: {
    dividerY?: number;
    showPlaceholderIfNoLogo?: boolean;
  }
): { logoDrawn: boolean; dividerBottomY: number } => {
  const pageWidth = doc.internal.pageSize.getWidth();
  const centerX = pageWidth / 2;
  const marginX = 20;

  // Bounding box for Kop logo (left aligned inside margin: x=20..41, y=10..36)
  const logoBoxX = 20;
  const logoBoxY = 10;
  const maxLogoW = 21;
  const maxLogoH = 26;
  let logoDrawn = false;

  if (logoData) {
    try {
      const props = doc.getImageProperties(logoData);
      const aspect = (props.width && props.height) ? (props.width / props.height) : (21 / 26);
      let w = maxLogoW;
      let h = w / aspect;
      if (h > maxLogoH) {
        h = maxLogoH;
        w = h * aspect;
      }
      const posX = logoBoxX + (maxLogoW - w) / 2;
      const posY = logoBoxY + (maxLogoH - h) / 2;
      doc.addImage(logoData, 'PNG', posX, posY, w, h);
      logoDrawn = true;
    } catch (err) {
      doc.addImage(logoData, 'PNG', logoBoxX, logoBoxY, maxLogoW, maxLogoH);
      logoDrawn = true;
    }
  }

  if (!logoDrawn && options?.showPlaceholderIfNoLogo) {
    const lx = 30; const ly = 22;
    doc.setDrawColor(0); doc.setLineWidth(0.5);
    doc.lines([[10,0], [0,12], [-10,0], [0,-12]], lx, ly - 6, [1,1], 'S', true);
  }

  // Text center: If logo is on the left, available horizontal area is x=42 to 190.
  // Center of that area is (42 + 190) / 2 = 116. Using 114 provides a visually balanced center.
  // If no logo, center directly at page center (105).
  const kopCenterX = logoDrawn ? 114 : centerX;

  doc.setFont("times", "bold");
  doc.setFontSize(13);
  doc.setTextColor(0, 0, 0);
  doc.text(`PEMERINTAH KOTA ${config.kota || 'PALU'}`.toUpperCase(), kopCenterX, 14, { align: "center" });
  doc.text(`KECAMATAN ${config.kecamatan || 'MANTIKULORE'}`.toUpperCase(), kopCenterX, 19.5, { align: "center" });
  doc.text(`KELURAHAN ${config.kelurahan || 'TONDO'}`.toUpperCase(), kopCenterX, 25, { align: "center" });
  
  doc.setFontSize(13.5);
  doc.text(`PENGURUS ${config.rtName}`.toUpperCase(), kopCenterX, 31, { align: "center" });

  doc.setFont("times", "italic");
  doc.setFontSize(9);
  doc.text(`Alamat : ${config.rtAddress}`, kopCenterX, 36.5, { 
    align: "center", 
    maxWidth: logoDrawn ? 140 : 165 
  });

  const lineY1 = options?.dividerY || 41;
  const lineY2 = lineY1 + 1;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.9);
  doc.line(marginX, lineY1, pageWidth - marginX, lineY1);
  doc.setLineWidth(0.3);
  doc.line(marginX, lineY2, pageWidth - marginX, lineY2);

  return { logoDrawn, dividerBottomY: lineY2 };
};


export const drawStandardKopSurat = async (
  doc: jsPDF,
  config: PdfConfig,
  options?: {
    dividerY?: number;
    showPlaceholderIfNoLogo?: boolean;
  }
): Promise<{ logoDrawn: boolean; dividerBottomY: number }> => {
  let logoData = '';
  try {
    logoData = await getImageData(config.logo);
  } catch (e) {}
  return drawStandardKopSuratSync(doc, config, logoData, options);
};

