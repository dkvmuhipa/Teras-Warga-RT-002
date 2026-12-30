import { db, auth, isFirebaseConfigured } from "../firebaseConfig";
import {
  collection,
  addDoc as fbAddDoc,
  updateDoc as fbUpdateDoc,
  deleteDoc as fbDeleteDoc,
  doc,
  onSnapshot,
  query,
  getDocs,
  getDoc,
  setDoc as fbSetDoc,
  writeBatch,
  orderBy,
  limit,
  where,
  increment,
  arrayUnion,
  startAt,
  endAt,
  startAfter
} from "firebase/firestore";
import { signInWithEmailAndPassword, signOut, updatePassword } from "firebase/auth";
import {
  MapPoint, Checkpoint, LetterRequest, ResidentRegistration,
  RondaSchedule, RondaAttendance, RondaCheckLog, UMKM,
  OperationType, FirestoreErrorInfo, OfficialLetter,
  WaterMeterReading, WaterUtilitySettings, STBMRecord,
  Tenant, House, CashFlow, Official, HelpdeskTicket,
  FleetTenantMetrics, FleetAggregates, TenantFeeConfig,
  Report, SystemBroadcast, PlatformAuditEvent, LetterTemplate, SocialAidItem, SocialAidRecipient
} from "../../types";
import { toast } from "sonner";
import { DEFAULT_TENANT_ID, matchesTenant, updateTenantInMemory } from "../tenantService";


// Helper untuk otomatis mengompresi Base64 gambar lama yang tersimpan di localStorage / state
export const compressBase64Image = (dataUrl: string, maxDim: number = 400): Promise<string> => {
    return new Promise((resolve) => {
        if (!dataUrl || !dataUrl.startsWith('data:image') || typeof window === 'undefined') {
            return resolve(dataUrl);
        }
        // Jika sudah kecil (< 100 KB), tidak perlu dikompres ulang
        if (dataUrl.length < 120000) {
            return resolve(dataUrl);
        }

        const img = new Image();
        img.onload = () => {
            try {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;

                if (width > height) {
                    if (width > maxDim) {
                        height = Math.round((height * maxDim) / width);
                        width = maxDim;
                    }
                } else {
                    if (height > maxDim) {
                        width = Math.round((width * maxDim) / height);
                        height = maxDim;
                    }
                }

                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (ctx) {
                    ctx.drawImage(img, 0, 0, width, height);
                    const result = canvas.toDataURL('image/png');
                    resolve(result);
                } else {
                    resolve(dataUrl);
                }
            } catch (e) {
                console.error("Gagal compress base64:", e);
                resolve(dataUrl);
            }
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
    });
};


export const getPlaceholderImage = (keyword: string = 'community', width: number = 800, height: number = 600) => {
  return `https://picsum.photos/seed/${keyword}/${width}/${height}`;
};


/**
/**
 * Options for file compression
 */
export interface CompressOptions {
  minSizeMBToCompress?: number; // Ambang batas: hanya berkas di atas ukuran ini yang dikompres (default: 3 MB)
  maxSizeMB?: number; // Batas maksimal ukuran hasil kompresi (default: 4.5 MB, agar pas di bawah 5 MB)
  maxDimension?: number; // Resolusi maksimal piksel (default: 2400px untuk kejernihan tinggi)
  quality?: number; // Kualitas kompresi awal (default: 0.88 untuk gambar, 0.76 untuk PDF)
  showToast?: boolean; // Tampilkan notifikasi penghematan kapasitas
}


/**
 * Loads PDF.js on-demand from cdnjs
 */
const loadPdfJs = async (): Promise<any> => {
  if (typeof window === 'undefined') {
    throw new Error('Environment does not support PDF rendering');
  }
  if ((window as any).pdfjsLib) {
    return (window as any).pdfjsLib;
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src*="pdf.min.js"]');
    if (existing) {
      if ((window as any).pdfjsLib) {
        resolve((window as any).pdfjsLib);
      } else {
        existing.addEventListener('load', () => resolve((window as any).pdfjsLib));
        existing.addEventListener('error', () => reject(new Error('Gagal memuat library PDF.js')));
      }
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    script.onload = () => {
      const lib = (window as any).pdfjsLib;
      if (lib) {
        lib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        resolve(lib);
      } else {
        reject(new Error('PDF.js library tidak ditemukan setelah dimuat.'));
      }
    };
    script.onerror = () => reject(new Error('Gagal memuat engine kompresi PDF'));
    document.head.appendChild(script);
  });
};


/**
 * Kompresi berkas PDF berukuran besar (> 3 MB) dengan me-render setiap halaman
 * ke canvas beresolusi tajam (JPEG 0.76) dan merakitnya kembali menggunakan jsPDF.
 * Mampu mengecilkan berkas PDF hasil scan 15-35 MB menjadi 2-4.5 MB dengan teks tetap tajam.
 */
export const compressPdfIfPossible = async (
  file: File,
  options: CompressOptions = {}
): Promise<File> => {
  const {
    minSizeMBToCompress = 3,
    quality = 0.76,
    showToast = true
  } = options;

  const minBytes = minSizeMBToCompress * 1024 * 1024;
  if (file.size <= minBytes) {
    return file;
  }

  try {
    const originalSize = file.size;
    const arrayBuffer = await file.arrayBuffer();
    const pdfjs = await loadPdfJs();
    const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
    const pdfDoc = await loadingTask.promise;
    const numPages = pdfDoc.numPages;

    if (numPages === 0) return file;

    const { jsPDF } = await import('jspdf');
    let newPdf: any = null;

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const originalViewport = page.getViewport({ scale: 1.0 });

      // Target dimensi maksimum per halaman ~1500px agar teks dan tanda tangan tetap tajam
      const maxDim = 1500;
      const scale = Math.min(1.5, maxDim / Math.max(originalViewport.width, originalViewport.height));
      const viewport = page.getViewport({ scale: Math.max(1.0, scale) });

      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');

      if (!ctx) continue;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport }).promise;

      const imgData = canvas.toDataURL('image/jpeg', quality);
      const orientation = originalViewport.width > originalViewport.height ? 'landscape' : 'portrait';

      if (pageNum === 1) {
        newPdf = new jsPDF({
          orientation,
          unit: 'pt',
          format: [originalViewport.width, originalViewport.height],
          compress: true
        });
      } else {
        newPdf.addPage([originalViewport.width, originalViewport.height], orientation);
      }

      newPdf.addImage(
        imgData,
        'JPEG',
        0,
        0,
        originalViewport.width,
        originalViewport.height,
        undefined,
        'FAST'
      );

      // Clean up canvas memory buffer immediately to prevent RAM bloat on multi-page PDFs
      canvas.width = 0;
      canvas.height = 0;
    }

    if (!newPdf) return file;

    const compressedBlob = newPdf.output('blob');
    if (compressedBlob && compressedBlob.size < originalSize) {
      const compressedFile = new File([compressedBlob], file.name, {
        type: 'application/pdf',
        lastModified: Date.now()
      });

      const beforeMB = (originalSize / (1024 * 1024)).toFixed(1);
      const afterMB = (compressedFile.size / (1024 * 1024)).toFixed(1);
      const savedPercent = Math.round(((originalSize - compressedFile.size) / originalSize) * 100);

      if (showToast) {
        toast.success(`✨ Dokumen PDF Berhasil Dikompresi!`, {
          description: `Ukuran PDF berhasil diperkecil dari ${beforeMB} MB menjadi ${afterMB} MB (Hemat ${savedPercent}% kapasitas).`,
          duration: 5000
        });
      }

      return compressedFile;
    }

    return file;
  } catch (err) {
    console.warn('Kompresi PDF gagal, menggunakan berkas asli:', err);
    return file;
  }
};


/**
 * Intelligent adaptive file compressor for web apps.
 * - Berkas foto dan PDF di bawah 3 MB dipertahankan 100% tanpa kompresi tambahan.
 * - Berkas foto dan PDF di atas 3 MB (misal 5-25 MB) otomatis dikompresi agar pas di batas 3 - 5 MB.
 * - Mempertahankan ketajaman dokumen, KTP, KK, serta detail gambar.
 */
export const compressFileIfPossible = async (
  file: File,
  options: CompressOptions = {}
): Promise<File> => {
  const {
    minSizeMBToCompress = 3,
    maxSizeMB = 4.5,
    maxDimension = 2400,
    quality = 0.88,
    showToast = true,
  } = options;

  // Check if browser environment
  if (typeof window === 'undefined' || typeof FileReader === 'undefined') {
    return file;
  }

  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (isPdf) {
    return compressPdfIfPossible(file, options);
  }

  const isImage = file.type.startsWith('image/') || 
    /\.(jpg|jpeg|png|webp|heic|heif)$/i.test(file.name);

  // If not an image (e.g. Word, Excel, ZIP), return as is
  if (!isImage) {
    return file;
  }

  // Ambang batas: jika ukuran file sudah <= 3 MB, tidak perlu dikompres
  const minBytes = minSizeMBToCompress * 1024 * 1024;
  if (file.size <= minBytes) {
    return file;
  }

  // Skip SVG or GIF animations
  if (file.type.includes('svg') || file.type.includes('gif')) {
    return file;
  }

  try {
    const targetMaxBytes = maxSizeMB * 1024 * 1024;
    const originalSize = file.size;

    return await new Promise<File>((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          let initialWidth = img.width;
          let initialHeight = img.height;

          // Scale down if exceeding maxDimension
          if (initialWidth > maxDimension || initialHeight > maxDimension) {
            if (initialWidth > initialHeight) {
              initialHeight = Math.round((initialHeight * maxDimension) / initialWidth);
              initialWidth = maxDimension;
            } else {
              initialWidth = Math.round((initialWidth * maxDimension) / initialHeight);
              initialHeight = maxDimension;
            }
          }

          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');

          if (!ctx) {
            resolve(file);
            return;
          }

          const targetType = 'image/jpeg';

          // Multi-stage compression function
          const tryCompress = (currentQuality: number, currentWidth: number, currentHeight: number, iteration: number) => {
            canvas.width = currentWidth;
            canvas.height = currentHeight;
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, currentWidth, currentHeight);
            ctx.drawImage(img, 0, 0, currentWidth, currentHeight);

            canvas.toBlob(
              (blob) => {
                if (!blob) {
                  resolve(file);
                  return;
                }

                // If blob exceeds targetMaxBytes (3-5 MB) and we can still adjust (up to 3 iterations)
                if (blob.size > targetMaxBytes && iteration < 3) {
                  const nextQuality = Math.max(0.70, currentQuality - 0.08);
                  const nextWidth = Math.round(currentWidth * 0.85);
                  const nextHeight = Math.round(currentHeight * 0.85);
                  tryCompress(nextQuality, nextWidth, nextHeight, iteration + 1);
                  return;
                }

                // If compressed blob is somehow larger than original, keep original
                if (blob.size >= originalSize) {
                  resolve(file);
                  return;
                }

                let newName = file.name;
                if (!newName.toLowerCase().endsWith('.jpg') && !newName.toLowerCase().endsWith('.jpeg')) {
                  newName = newName.replace(/\.[^/.]+$/, '') + '.jpg';
                }

                const compressedFile = new File([blob], newName, {
                  type: targetType,
                  lastModified: Date.now(),
                });

                const savedPercent = Math.round(((originalSize - compressedFile.size) / originalSize) * 100);
                const beforeMB = (originalSize / (1024 * 1024)).toFixed(1);
                const afterMB = (compressedFile.size / (1024 * 1024)).toFixed(1);

                if (showToast) {
                  toast.success(`✨ Berkas Disesuaikan ke Batas 3-5 MB!`, {
                    description: `Ukuran berkas dari ${beforeMB} MB disesuaikan menjadi ${afterMB} MB (Hemat ${savedPercent}% kapasitas).`,
                    duration: 4000
                  });
                }

                resolve(compressedFile);
              },
              targetType,
              currentQuality
            );
          };

          tryCompress(quality, initialWidth, initialHeight, 1);
        };

        img.onerror = () => resolve(file);
        img.src = e.target?.result as string;
      };

      reader.onerror = () => resolve(file);
      reader.readAsDataURL(file);
    });
  } catch (error) {
    console.warn('Compress failed, using original file:', error);
    return file;
  }
};


/**
 * Backward compatible wrapper for compressImageIfPossible
 */
export const compressImageIfPossible = async (
  file: File, 
  maxDimension: number = 2400, 
  quality: number = 0.88
): Promise<File> => {
  return compressFileIfPossible(file, { maxDimension, quality, minSizeMBToCompress: 3, maxSizeMB: 4.5, showToast: true });
};


/**
 * Compresses an image file and converts it into a high-clarity, compact Base64 Data URL.
 * Keeps resolution sharp for document verification (e.g. KTP, KK, receipts)
 * while keeping size small (~35KB-70KB) to ensure flawless local persistence.
 */
export const compressImageToCompactDataUrl = (file: File, maxDimension: number = 1024, quality: number = 0.72): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || typeof FileReader === 'undefined') {
      reject(new Error('Environment does not support FileReader'));
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Gagal memuat berkas gambar'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas'));
    reader.readAsDataURL(file);
  });
};


export const fileToDataUrl = (file: File | Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Gagal membaca berkas'));
    reader.readAsDataURL(file);
  });
};


export const getDocumentPreviewUrl = (url: string): string => {
  if (!url) return '';
  // Only convert .pdf to .jpg if it was uploaded under the /image/ endpoint
  // For raw resources (/raw/upload/), Cloudinary serves .pdf natively with HTTP 200
  if (url.includes('res.cloudinary.com') && url.includes('/image/upload/') && url.toLowerCase().endsWith('.pdf')) {
    return url.replace(/\.pdf$/i, '.jpg');
  }
  return url;
};


export const uploadImageToStorage = async (file: File, path: string): Promise<string> => {
  const isImage = file.type.startsWith("image/") || /\.(jpg|jpeg|png|webp|heic|heif)$/i.test(file.name);
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

  // Kompres berkas foto maupun dokumen PDF yang melebihi 3 MB agar pas di batas 3 - 5 MB
  const processedFile = ((isImage || isPdf) && file.size > 3 * 1024 * 1024) 
    ? await compressFileIfPossible(file, { minSizeMBToCompress: 3, maxSizeMB: 4.5, showToast: false }) 
    : file;

  // 1. PRIMARY: Direct Signed or Unsigned Upload to Cloudinary (Bypasses Vercel 4.5MB body limit, eliminates 413 error)
  try {
    const signResponse = await fetch("/api/sign-upload");
    if (signResponse.ok) {
      const signData = await signResponse.json();
      const cloudName = signData?.cloudName || "dwybhobnw";

      let canUpload = false;
      const uploadFormData = new FormData();
      uploadFormData.append("file", processedFile);

      if (signData?.uploadPreset) {
        uploadFormData.append("upload_preset", signData.uploadPreset);
        if (signData?.folder) uploadFormData.append("folder", signData.folder);
        canUpload = true;
      } else if (signData?.signature && signData?.apiKey) {
        uploadFormData.append("api_key", signData.apiKey);
        uploadFormData.append("timestamp", String(signData.timestamp));
        uploadFormData.append("signature", signData.signature);
        uploadFormData.append("folder", signData.folder || "teras-warga");
        canUpload = true;
      }

      if (canUpload) {
        const resourceType = isImage ? "image" : "raw";
        const cldRes = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`, {
          method: "POST",
          body: uploadFormData,
        });

        if (cldRes.ok) {
          const cldData = await cldRes.json();
          if (cldData && cldData.secure_url) {
            return cldData.secure_url;
          }
        } else {
          const errText = await cldRes.text();
          console.warn("Direct Cloudinary upload returned non-200:", errText);
          if (errText.includes("File size too large") || errText.includes("exceeds the Free plan upload limit")) {
            throw new Error(`Ukuran berkas (${(file.size / (1024 * 1024)).toFixed(1)} MB) melebihi batas 10 MB paket Cloudinary Free. Silakan gunakan tab "Link Dokumen / Cloud" (Google Drive).`);
          }
        }
      }
    }
  } catch (directError) {
    console.warn("Direct signed Cloudinary upload error, trying fallback endpoint:", directError);
  }

  // 2. SECONDARY: Serverless /api/upload endpoint (for smaller payloads under 3.5MB)
  try {
    if (processedFile.size < 3.5 * 1024 * 1024) {
      const base64Data = await fileToDataUrl(processedFile);
      const response = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file: base64Data, folder: "teras-warga" }),
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data && data.url) {
          return data.url;
        }
      }
    }
  } catch (apiError) {
    console.warn("Serverless upload endpoint not reachable:", apiError);
  }

  // 3. Fallback:
  if (isImage) {
    try {
      const compactDataUrl = await compressImageToCompactDataUrl(file, 1024, 0.72);
      return compactDataUrl;
    } catch (err: any) {
      console.error("Failed to process image as compact data URL:", err);
      throw new Error(err.message || "Gagal memproses berkas gambar. Pastikan format file adalah JPG, PNG, atau WEBP.");
    }
  }

  // Non-image files (PDF, DOCX, XLSX, ZIP)
  // Firestore has a strict 1 MiB document limit. Converting files > 500 KB to Base64
  // will cause the fatal error: "Request payload size exceeds the limit: 11534336 bytes".
  if (file.size > 500 * 1024) {
    throw new Error(
      `Penyimpanan Cloud (Cloudinary) belum terhubung di Vercel atau kuota terlampaui. Berkas dokumen berukuran ${(file.size / (1024 * 1024)).toFixed(1)} MB tidak dapat disimpan langsung di database. Silakan gunakan tab "Link Dokumen / Cloud" (Google Drive) atau lengkapi CLOUDINARY_API_KEY & SECRET di Vercel.`
    );
  }

  if (isPdf) {
    try {
      return await fileToDataUrl(file);
    } catch (pdfErr: any) {
      throw new Error("Gagal membaca berkas PDF.");
    }
  }

  return await fileToDataUrl(file);
};

// --- FILE STORAGE ---
export const uploadFile = async (file: File, path: string): Promise<string> => {
  return uploadImageToStorage(file, path);
};

