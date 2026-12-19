import JSZip from 'jszip';
import { ACCEPTED_EXTENSIONS, FORMAT_META } from '../data/presets';
import type {
  CropRect,
  ImageItem,
  ImageTransforms,
  OutputFormat,
  ProcessedResult,
  ProcessingSettings,
} from '../types/image';
import { saveFileSmart } from './nativeFiles';

const MAX_CANVAS_DIM = 8192;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(2) : mb.toFixed(1)} MB`;
}

export function getSavingsPercent(originalBytes: number, processedBytes: number): number {
  if (!originalBytes || originalBytes <= 0) return 0;
  return ((originalBytes - processedBytes) / originalBytes) * 100;
}

export function detectDisplayFormat(file: File): string {
  const mime = (file.type || '').toLowerCase();
  if (mime === 'image/jpeg' || mime === 'image/jpg') return 'JPEG';
  if (mime === 'image/png') return 'PNG';
  if (mime === 'image/webp') return 'WEBP';
  if (mime === 'image/bmp') return 'BMP';
  if (mime === 'image/gif') return 'GIF';

  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'jpg' || ext === 'jpeg') return 'JPEG';
  if (ext) return ext.toUpperCase();
  return 'IMAGE';
}

export function isSupportedImageFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    mime === 'image/png' ||
    mime === 'image/webp' ||
    mime === 'image/bmp' ||
    mime === 'image/gif'
  ) {
    return true;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return ACCEPTED_EXTENSIONS.includes(ext);
}

export function getBaseName(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx > 0 ? filename.slice(0, idx) : filename;
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-').trim() || 'image';
}

export function buildOutputFilename(
  baseName: string,
  suffix: string,
  format: OutputFormat,
  customPrefix = ''
): string {
  const cleanBase = sanitizeFilename(baseName);
  const cleanPrefix = customPrefix ? `${sanitizeFilename(customPrefix)}-` : '';
  const cleanSuffix = suffix ? sanitizeFilename(suffix) : '';
  const ext = FORMAT_META[format].ext;
  return `${cleanPrefix}${cleanBase}${cleanSuffix}.${ext}`;
}

export function pickDefaultOutputFormat(mimeType: string): OutputFormat {
  if (mimeType === 'image/png') return 'image/png';
  if (mimeType === 'image/webp') return 'image/webp';
  return 'image/jpeg';
}

/**
 * Checks whether a JPEG file contains an EXIF APP1 segment (0xFFE1 + "Exif\0\0").
 */
export async function detectJpegExif(file: File): Promise<boolean> {
  if (!file.type.includes('jpeg') && !/\.jpe?g$/i.test(file.name)) {
    return false;
  }
  try {
    const slice = file.slice(0, 128 * 1024);
    const buffer = await slice.arrayBuffer();
    const view = new DataView(buffer);
    if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) return false;
    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffda || marker === 0xffd9) break; // SOS / EOI
      if (marker >= 0xffd0 && marker <= 0xffd7) continue;
      const length = view.getUint16(offset, false);
      if (marker === 0xffe1 && offset + 8 <= view.byteLength) {
        const signature =
          String.fromCharCode(
            view.getUint8(offset + 2),
            view.getUint8(offset + 3),
            view.getUint8(offset + 4),
            view.getUint8(offset + 5)
          );
        if (signature === 'Exif') return true;
      }
      if (length < 2) break;
      offset += length;
    }
  } catch {
    return false;
  }
  return false;
}

export function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode this image file. It may be corrupted or unsupported by your browser.'));
    img.src = src;
  });
}

function detectCanvasTransparency(img: HTMLImageElement, format: string): boolean {
  if (format !== 'PNG' && format !== 'WEBP' && format !== 'GIF') return false;
  try {
    const sampleSize = 64;
    const c = document.createElement('canvas');
    c.width = sampleSize;
    c.height = sampleSize;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
    const data = ctx.getImageData(0, 0, sampleSize, sampleSize).data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 250) return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function createImageItemFromFile(file: File): Promise<ImageItem> {
  if (!isSupportedImageFile(file)) {
    throw new Error(
      `Unsupported file format: "${file.name}". Please upload JPG, JPEG, PNG, WEBP, BMP, or GIF.`
    );
  }
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty (0 bytes).`);
  }

  const originalUrl = URL.createObjectURL(file);
  try {
    const img = await loadHtmlImage(originalUrl);
    const originalWidth = img.naturalWidth;
    const originalHeight = img.naturalHeight;
    if (!originalWidth || !originalHeight) {
      throw new Error(`"${file.name}" has invalid image dimensions.`);
    }
    const format = detectDisplayFormat(file);
    const hasExif = await detectJpegExif(file);
    const hasTransparency = detectCanvasTransparency(img, format);

    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      file,
      name: file.name,
      baseName: getBaseName(file.name),
      originalUrl,
      originalSize: file.size,
      originalWidth,
      originalHeight,
      originalFormat: format,
      mimeType: file.type || `image/${format.toLowerCase()}`,
      hasExif,
      hasTransparency,
      transforms: {
        rotation: 0,
        flipH: false,
        flipV: false,
        crop: null,
      },
      processed: null,
      status: 'idle',
    };
  } catch (err) {
    URL.revokeObjectURL(originalUrl);
    throw err;
  }
}

/**
 * Returns effective dimensions after rotation & crop (before target resizing).
 */
export function getTransformedDimensions(
  originalWidth: number,
  originalHeight: number,
  transforms: ImageTransforms
): { width: number; height: number } {
  const rot = ((transforms.rotation % 360) + 360) % 360;
  const swapped = rot === 90 || rot === 270;
  const baseW = swapped ? originalHeight : originalWidth;
  const baseH = swapped ? originalWidth : originalHeight;
  if (!transforms.crop) {
    return { width: baseW, height: baseH };
  }
  return {
    width: Math.max(1, Math.round(baseW * transforms.crop.width)),
    height: Math.max(1, Math.round(baseH * transforms.crop.height)),
  };
}

/**
 * Renders the source image with rotation, flip, and crop onto a clean canvas.
 */
function renderTransformedCanvas(
  img: HTMLImageElement,
  transforms: ImageTransforms
): HTMLCanvasElement {
  const rot = ((transforms.rotation % 360) + 360) % 360;
  const swapped = rot === 90 || rot === 270;
  const fullW = swapped ? img.naturalHeight : img.naturalWidth;
  const fullH = swapped ? img.naturalWidth : img.naturalHeight;

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = Math.min(fullW, MAX_CANVAS_DIM);
  fullCanvas.height = Math.min(fullH, MAX_CANVAS_DIM);
  const scaleX = fullCanvas.width / fullW;
  const scaleY = fullCanvas.height / fullH;

  const ctx = fullCanvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize canvas 2D context.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.save();
  ctx.translate(fullCanvas.width / 2, fullCanvas.height / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.scale(transforms.flipH ? -1 : 1, transforms.flipV ? -1 : 1);
  const drawW = swapped ? fullCanvas.height : fullCanvas.width;
  const drawH = swapped ? fullCanvas.width : fullCanvas.height;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  if (!transforms.crop) {
    return fullCanvas;
  }

  const crop: CropRect = transforms.crop;
  const sx = Math.max(0, Math.round(crop.x * fullCanvas.width));
  const sy = Math.max(0, Math.round(crop.y * fullCanvas.height));
  const sw = Math.max(1, Math.min(fullCanvas.width - sx, Math.round(crop.width * fullCanvas.width)));
  const sh = Math.max(1, Math.min(fullCanvas.height - sy, Math.round(crop.height * fullCanvas.height)));

  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = Math.max(1, Math.round(sw / scaleX) > MAX_CANVAS_DIM ? sw : sw);
  cropCanvas.height = Math.max(1, Math.round(sh / scaleY) > MAX_CANVAS_DIM ? sh : sh);
  const cCtx = cropCanvas.getContext('2d');
  if (!cCtx) throw new Error('Could not initialize crop canvas.');
  cCtx.imageSmoothingEnabled = true;
  cCtx.imageSmoothingQuality = 'high';
  cCtx.drawImage(fullCanvas, sx, sy, sw, sh, 0, 0, cropCanvas.width, cropCanvas.height);
  return cropCanvas;
}

/**
 * Multi-step high-quality downsampling to reduce aliasing when shrinking significantly.
 */
function resizeCanvasHighQuality(
  source: HTMLCanvasElement,
  targetW: number,
  targetH: number,
  fitMode: 'stretch' | 'contain' | 'cover',
  outputFormat: OutputFormat,
  backgroundColor: string
): HTMLCanvasElement {
  const safeW = Math.max(1, Math.min(MAX_CANVAS_DIM, Math.round(targetW)));
  const safeH = Math.max(1, Math.min(MAX_CANVAS_DIM, Math.round(targetH)));

  const needsOpaqueBg = outputFormat === 'image/jpeg' || fitMode === 'contain';
  const fillBg = outputFormat === 'image/jpeg' ? backgroundColor || '#ffffff' : null;

  let drawSX = 0;
  let drawSY = 0;
  let drawSW = source.width;
  let drawSH = source.height;
  let destX = 0;
  let destY = 0;
  let destW = safeW;
  let destH = safeH;

  if (fitMode === 'cover') {
    const srcRatio = source.width / source.height;
    const dstRatio = safeW / safeH;
    if (srcRatio > dstRatio) {
      drawSW = source.height * dstRatio;
      drawSX = (source.width - drawSW) / 2;
    } else if (srcRatio < dstRatio) {
      drawSH = source.width / dstRatio;
      drawSY = (source.height - drawSH) / 2;
    }
  } else if (fitMode === 'contain') {
    const scale = Math.min(safeW / source.width, safeH / source.height);
    destW = Math.max(1, Math.round(source.width * scale));
    destH = Math.max(1, Math.round(source.height * scale));
    destX = Math.round((safeW - destW) / 2);
    destY = Math.round((safeH - destH) / 2);
  }

  // Extract region if cover cropped
  let current: HTMLCanvasElement = source;
  if (fitMode === 'cover' && (drawSX > 0.5 || drawSY > 0.5)) {
    const temp = document.createElement('canvas');
    temp.width = Math.max(1, Math.round(drawSW));
    temp.height = Math.max(1, Math.round(drawSH));
    const tCtx = temp.getContext('2d');
    if (tCtx) {
      tCtx.drawImage(source, drawSX, drawSY, drawSW, drawSH, 0, 0, temp.width, temp.height);
      current = temp;
    }
  }

  // Step down progressively when shrinking by > 2x
  while (current.width * 0.5 >= destW && current.height * 0.5 >= destH) {
    const step = document.createElement('canvas');
    step.width = Math.max(destW, Math.floor(current.width * 0.5));
    step.height = Math.max(destH, Math.floor(current.height * 0.5));
    const sCtx = step.getContext('2d');
    if (!sCtx) break;
    sCtx.imageSmoothingEnabled = true;
    sCtx.imageSmoothingQuality = 'high';
    sCtx.drawImage(current, 0, 0, step.width, step.height);
    current = step;
  }

  const out = document.createElement('canvas');
  out.width = safeW;
  out.height = safeH;
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('Could not initialize output canvas.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (needsOpaqueBg && fillBg) {
    ctx.fillStyle = fillBg;
    ctx.fillRect(0, 0, safeW, safeH);
  } else if (fitMode === 'contain' && outputFormat !== 'image/jpeg') {
    ctx.clearRect(0, 0, safeW, safeH);
  }

  ctx.drawImage(current, 0, 0, current.width, current.height, destX, destY, destW, destH);
  return out;
}

function canvasToBlob(canvas: HTMLCanvasElement, format: OutputFormat, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`Failed to encode image as ${FORMAT_META[format].label}.`));
          return;
        }
        resolve(blob);
      },
      format,
      FORMAT_META[format].supportsQuality ? Math.max(0.01, Math.min(1, quality)) : undefined
    );
  });
}

/**
 * Strips EXIF APP1 metadata from a JPEG byte stream without re-encoding pixels.
 */
async function stripJpegExifLossless(file: File): Promise<Blob> {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) {
    return file;
  }
  const chunks: Uint8Array[] = [new Uint8Array(buffer, 0, 2)];
  let offset = 2;
  let removedAny = false;
  while (offset + 2 <= view.byteLength) {
    const marker = view.getUint16(offset, false);
    if (marker === 0xffda) {
      chunks.push(new Uint8Array(buffer, offset));
      break;
    }
    if (marker === 0xffd9) {
      chunks.push(new Uint8Array(buffer, offset, 2));
      break;
    }
    if (marker >= 0xffd0 && marker <= 0xffd7) {
      chunks.push(new Uint8Array(buffer, offset, 2));
      offset += 2;
      continue;
    }
    if (offset + 4 > view.byteLength) {
      chunks.push(new Uint8Array(buffer, offset));
      break;
    }
    const len = view.getUint16(offset + 2, false);
    const totalSegment = len + 2;
    if (offset + totalSegment > view.byteLength) {
      chunks.push(new Uint8Array(buffer, offset));
      break;
    }
    // Drop APP1 (EXIF/XMP) and APP13 (IPTC/Photoshop) and COM (comment)
    const shouldDrop = marker === 0xffe1 || marker === 0xffed || marker === 0xfffe;
    if (shouldDrop) {
      removedAny = true;
    } else {
      chunks.push(new Uint8Array(buffer, offset, totalSegment));
    }
    offset += totalSegment;
  }
  if (!removedAny) return file;
  const parts = chunks.map((chunk) => new Uint8Array(chunk));
  return new Blob(parts, { type: 'image/jpeg' });
}

export async function processImage(
  item: ImageItem,
  settings: ProcessingSettings,
  customPrefix = ''
): Promise<ProcessedResult> {
  const start = performance.now();
  const img = await loadHtmlImage(item.originalUrl);

  const hasTransforms =
    settings.resizeEnabled ||
    item.transforms.rotation !== 0 ||
    item.transforms.flipH ||
    item.transforms.flipV ||
    item.transforms.crop !== null;

  // Fast path: if original is already JPEG, no transforms/resize, no target size, quality >= 98, just strip EXIF if asked
  const isLosslessExifOnly =
    !hasTransforms &&
    !settings.targetSizeEnabled &&
    settings.outputFormat === 'image/jpeg' &&
    item.originalFormat === 'JPEG' &&
    settings.quality >= 100;

  if (isLosslessExifOnly) {
    const blob = settings.stripExif ? await stripJpegExifLossless(item.file) : item.file;
    return {
      blob,
      url: URL.createObjectURL(blob),
      size: blob.size,
      width: item.originalWidth,
      height: item.originalHeight,
      format: settings.outputFormat,
      qualityUsed: 100,
      downscaledForTarget: false,
      targetHit: null,
      exifRemoved: settings.stripExif && item.hasExif,
      outputName: buildOutputFilename(item.baseName, settings.filenameSuffix, settings.outputFormat, customPrefix),
      elapsedMs: Math.round(performance.now() - start),
    };
  }

  // 1. Render transformed image
  const transformedCanvas = renderTransformedCanvas(img, item.transforms);

  // 2. Compute desired target dimensions
  let desiredW = transformedCanvas.width;
  let desiredH = transformedCanvas.height;

  if (settings.resizeEnabled) {
    if (settings.resizeUnit === 'percent') {
      const ratio = Math.max(1, settings.percentScale) / 100;
      desiredW = Math.max(1, Math.round(transformedCanvas.width * ratio));
      desiredH = Math.max(1, Math.round(transformedCanvas.height * ratio));
    } else {
      desiredW = Math.max(1, Math.min(MAX_CANVAS_DIM, Math.round(settings.targetWidth)));
      desiredH = Math.max(1, Math.min(MAX_CANVAS_DIM, Math.round(settings.targetHeight)));
    }
  }

  const effectiveFit = settings.resizeEnabled && settings.resizeUnit === 'px' ? settings.fitMode : 'stretch';
  let workingCanvas = resizeCanvasHighQuality(
    transformedCanvas,
    desiredW,
    desiredH,
    effectiveFit,
    settings.outputFormat,
    settings.backgroundColor
  );

  // 3. Encode (either direct quality or target KB/MB optimizer)
  const supportsQuality = FORMAT_META[settings.outputFormat].supportsQuality;
  let finalBlob: Blob;
  let qualityUsed = supportsQuality ? settings.quality : 100;
  let downscaledForTarget = false;
  let targetHit: boolean | null = null;
  let targetNote: string | undefined;

  if (settings.targetSizeEnabled && settings.targetSizeValue > 0) {
    const targetBytes =
      settings.targetSizeUnit === 'MB'
        ? settings.targetSizeValue * 1024 * 1024
        : settings.targetSizeValue * 1024;

    if (supportsQuality) {
      // Helper: binary search best quality under targetBytes for a given canvas
      const searchQuality = async (canvas: HTMLCanvasElement) => {
        // First check max quality (0.95)
        const maxBlob = await canvasToBlob(canvas, settings.outputFormat, 0.95);
        if (maxBlob.size <= targetBytes) {
          return { blob: maxBlob, q: 0.95, hit: true };
        }
        // Check lowest practical quality (0.06)
        const minBlob = await canvasToBlob(canvas, settings.outputFormat, 0.06);
        if (minBlob.size > targetBytes) {
          return { blob: minBlob, q: 0.06, hit: false };
        }

        let lo = 0.06;
        let hi = 0.95;
        let bestBlob = minBlob;
        let bestQ = 0.06;

        for (let i = 0; i < 8; i++) {
          const mid = (lo + hi) / 2;
          const b = await canvasToBlob(canvas, settings.outputFormat, mid);
          if (b.size <= targetBytes) {
            bestBlob = b;
            bestQ = mid;
            lo = mid;
            // Good enough within 3% below target
            if (b.size >= targetBytes * 0.96) break;
          } else {
            hi = mid;
          }
        }
        return { blob: bestBlob, q: bestQ, hit: true };
      };

      let result = await searchQuality(workingCanvas);

      // If still larger than target, progressively downscale dimensions if allowed
      if (!result.hit && settings.allowDownscaleForTarget) {
        let attempts = 0;
        let curW = workingCanvas.width;
        let curH = workingCanvas.height;
        while (!result.hit && attempts < 7 && curW > 48 && curH > 48) {
          attempts++;
          const ratio = Math.sqrt(targetBytes / result.blob.size) * 0.88;
          const clampedRatio = Math.max(0.35, Math.min(0.86, ratio));
          curW = Math.max(48, Math.round(curW * clampedRatio));
          curH = Math.max(48, Math.round(curH * clampedRatio));
          workingCanvas = resizeCanvasHighQuality(
            transformedCanvas,
            curW,
            curH,
            effectiveFit,
            settings.outputFormat,
            settings.backgroundColor
          );
          downscaledForTarget = true;
          result = await searchQuality(workingCanvas);
        }
      }

      finalBlob = result.blob;
      qualityUsed = Math.round(result.q * 100);
      targetHit = finalBlob.size <= targetBytes;
      if (!targetHit) {
        targetNote = settings.allowDownscaleForTarget
          ? `Closest achievable size is ${formatBytes(finalBlob.size)}. Try a slightly larger target or switch to WEBP.`
          : `Minimum quality size at current dimensions is ${formatBytes(finalBlob.size)}. Enable auto-downscale to hit ${settings.targetSizeValue} ${settings.targetSizeUnit}.`;
      } else if (downscaledForTarget) {
        targetNote = `Dimensions optimized to ${workingCanvas.width}×${workingCanvas.height}px to meet target.`;
      }
    } else {
      // PNG lossless: adjust dimensions progressively if needed to hit target
      let blob = await canvasToBlob(workingCanvas, settings.outputFormat, 1);
      if (blob.size > targetBytes && settings.allowDownscaleForTarget) {
        let attempts = 0;
        let curW = workingCanvas.width;
        let curH = workingCanvas.height;
        while (blob.size > targetBytes && attempts < 8 && curW > 48 && curH > 48) {
          attempts++;
          const ratio = Math.sqrt(targetBytes / blob.size) * 0.9;
          const clampedRatio = Math.max(0.35, Math.min(0.85, ratio));
          curW = Math.max(48, Math.round(curW * clampedRatio));
          curH = Math.max(48, Math.round(curH * clampedRatio));
          workingCanvas = resizeCanvasHighQuality(
            transformedCanvas,
            curW,
            curH,
            effectiveFit,
            settings.outputFormat,
            settings.backgroundColor
          );
          downscaledForTarget = true;
          blob = await canvasToBlob(workingCanvas, settings.outputFormat, 1);
        }
      }
      finalBlob = blob;
      qualityUsed = 100;
      targetHit = finalBlob.size <= targetBytes;
      if (!targetHit) {
        targetNote = `PNG is lossless. Switch to JPG or WEBP for exact ${settings.targetSizeValue} ${settings.targetSizeUnit} compression.`;
      } else if (downscaledForTarget) {
        targetNote = `Lossless PNG resized to ${workingCanvas.width}×${workingCanvas.height}px to meet target.`;
      }
    }
  } else {
    finalBlob = await canvasToBlob(workingCanvas, settings.outputFormat, settings.quality / 100);
  }

  return {
    blob: finalBlob,
    url: URL.createObjectURL(finalBlob),
    size: finalBlob.size,
    width: workingCanvas.width,
    height: workingCanvas.height,
    format: settings.outputFormat,
    qualityUsed,
    downscaledForTarget,
    targetHit,
    targetNote,
    exifRemoved: settings.stripExif && item.hasExif,
    outputName: buildOutputFilename(item.baseName, settings.filenameSuffix, settings.outputFormat, customPrefix),
    elapsedMs: Math.round(performance.now() - start),
  };
}

export function downloadBlob(blob: Blob, filename: string): void {
  const isImage =
    blob.type.startsWith('image/') ||
    /\.(jpe?g|png|webp|gif|bmp)$/i.test(filename);
  void saveFileSmart(blob, filename, isImage ? 'image' : 'document');
}

export async function downloadImagesAsZip(
  items: { name: string; blob: Blob }[],
  zipFilename: string,
  onProgress?: (percent: number) => void
): Promise<void> {
  const zip = new JSZip();
  const usedNames = new Map<string, number>();

  for (const entry of items) {
    let finalName = entry.name;
    const count = usedNames.get(finalName) || 0;
    if (count > 0) {
      const dot = finalName.lastIndexOf('.');
      finalName = dot > 0 ? `${finalName.slice(0, dot)}-${count + 1}${finalName.slice(dot)}` : `${finalName}-${count + 1}`;
    }
    usedNames.set(entry.name, count + 1);
    zip.file(finalName, entry.blob);
  }

  const zipBlob = await zip.generateAsync(
    { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 5 } },
    (meta) => onProgress?.(Math.round(meta.percent))
  );

  const safeZip = sanitizeFilename(zipFilename.replace(/\.zip$/i, '')) || 'pixelpro-images';
  const typedZip = new Blob([zipBlob], { type: 'application/zip' });
  await saveFileSmart(typedZip, `${safeZip}.zip`, 'document');
}
