import { jsPDF } from 'jspdf';
import type { ImageItem } from '../types/image';
import { loadHtmlImage, sanitizeFilename } from './imageEngine';
import { saveFileSmart, shareFileSmart } from './nativeFiles';

export type PdfPageSize = 'a4' | 'letter' | 'fit';
export type PdfOrientation = 'auto' | 'portrait' | 'landscape';
export type PdfMargin = 'none' | 'small' | 'normal';

export interface PdfExportOptions {
  pageSize: PdfPageSize;
  orientation: PdfOrientation;
  margin: PdfMargin;
  quality: number; // 30..100
  filename: string;
}

const MARGIN_MM: Record<PdfMargin, number> = {
  none: 0,
  small: 8,
  normal: 16,
};

const PAGE_DIMS_MM: Record<'a4' | 'letter', [number, number]> = {
  a4: [210, 297],
  letter: [215.9, 279.4],
};

// Convert pixel dimension to mm at 96 DPI (clamped nicely for fit-to-image PDFs)
function pxToMm(px: number): number {
  return (px * 25.4) / 96;
}

async function preparePdfImage(
  item: ImageItem,
  quality: number
): Promise<{ dataUrl: string; format: 'JPEG' | 'PNG'; width: number; height: number }> {
  const sourceUrl = item.processed?.url || item.originalUrl;
  const img = await loadHtmlImage(sourceUrl);
  const w = img.naturalWidth || item.originalWidth;
  const h = img.naturalHeight || item.originalHeight;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error(`Could not prepare "${item.name}" for PDF export.`);
  }

  // Always fill white background for PDF pages when source may have transparency
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);

  const q = Math.max(0.25, Math.min(1, quality / 100));
  const dataUrl = canvas.toDataURL('image/jpeg', q);
  return { dataUrl, format: 'JPEG', width: w, height: h };
}

async function buildPdfBlob(
  items: ImageItem[],
  options: PdfExportOptions,
  onProgress?: (done: number, total: number) => void
): Promise<{ filename: string; blob: Blob; pages: number }> {
  if (items.length === 0) {
    throw new Error('Add at least one image before exporting to PDF.');
  }

  const margin = options.pageSize === 'fit' ? 0 : MARGIN_MM[options.margin];
  let doc: jsPDF | null = null;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const prepared = await preparePdfImage(item, options.quality);
    const imgIsLandscape = prepared.width > prepared.height;

    let orientation: 'portrait' | 'landscape';
    let pageW: number;
    let pageH: number;

    if (options.pageSize === 'fit') {
      pageW = Math.max(20, pxToMm(prepared.width));
      pageH = Math.max(20, pxToMm(prepared.height));
      orientation = pageW > pageH ? 'landscape' : 'portrait';
    } else {
      orientation =
        options.orientation === 'auto'
          ? imgIsLandscape
            ? 'landscape'
            : 'portrait'
          : options.orientation;
      const [baseW, baseH] = PAGE_DIMS_MM[options.pageSize];
      pageW = orientation === 'landscape' ? Math.max(baseW, baseH) : Math.min(baseW, baseH);
      pageH = orientation === 'landscape' ? Math.min(baseW, baseH) : Math.max(baseW, baseH);
    }

    if (!doc) {
      doc = new jsPDF({
        orientation,
        unit: 'mm',
        format: options.pageSize === 'fit' ? [pageW, pageH] : options.pageSize,
        compress: true,
      });
    } else {
      doc.addPage(
        options.pageSize === 'fit' ? [pageW, pageH] : options.pageSize,
        orientation
      );
    }

    const availW = Math.max(1, pageW - margin * 2);
    const availH = Math.max(1, pageH - margin * 2);

    const imgRatio = prepared.width / prepared.height;
    const boxRatio = availW / availH;

    let drawW = availW;
    let drawH = availH;
    if (options.pageSize !== 'fit') {
      if (imgRatio > boxRatio) {
        drawW = availW;
        drawH = availW / imgRatio;
      } else {
        drawH = availH;
        drawW = availH * imgRatio;
      }
    }

    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;

    doc.addImage(prepared.dataUrl, prepared.format, x, y, drawW, drawH, undefined, 'FAST');
    onProgress?.(i + 1, items.length);
  }

  if (!doc) {
    throw new Error('Could not create PDF document.');
  }

  const cleanName =
    sanitizeFilename(options.filename.replace(/\.pdf$/i, '').trim()) || 'pixelpro-images';
  const finalName = `${cleanName}.pdf`;
  const rawBlob = doc.output('blob');
  const pdfBlob = new Blob([rawBlob], { type: 'application/pdf' });

  return {
    filename: finalName,
    blob: pdfBlob,
    pages: items.length,
  };
}

export async function exportImagesToPdf(
  items: ImageItem[],
  options: PdfExportOptions,
  onProgress?: (done: number, total: number) => void
): Promise<{ filename: string; size: number; pages: number; location: string }> {
  const { filename, blob, pages } = await buildPdfBlob(items, options, onProgress);
  const outcome = await saveFileSmart(blob, filename, 'document');
  if (!outcome.ok) {
    throw new Error(outcome.message);
  }
  return {
    filename,
    size: blob.size,
    pages,
    location: outcome.location,
  };
}

export async function shareImagesAsPdf(
  items: ImageItem[],
  options: PdfExportOptions,
  onProgress?: (done: number, total: number) => void
): Promise<void> {
  const { filename, blob } = await buildPdfBlob(items, options, onProgress);
  await shareFileSmart(blob, filename, filename);
}
