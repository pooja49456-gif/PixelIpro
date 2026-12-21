import { maybeShowInterstitialAfterSave } from './admobService';

export type SaveKind = 'image' | 'document';

export interface SaveOutcome {
  ok: boolean;
  filename: string;
  location: string; // e.g., "Gallery (Pictures/PixelPro)" or "Downloads/PixelPro"
  message: string;
}

export interface ShareOutcome {
  ok: boolean;
  cancelled?: boolean;
  message: string;
}

interface PixelProFilesPlugin {
  saveFile(options: {
    base64: string;
    filename: string;
    mimeType: string;
    kind: SaveKind;
  }): Promise<{ uri?: string; location?: string }>;
  shareFile(options: {
    base64: string;
    filename: string;
    mimeType: string;
    title: string;
  }): Promise<{ shared?: boolean }>;
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  Plugins?: {
    PixelProFiles?: PixelProFilesPlugin;
    StatusBar?: {
      setOverlaysWebView?: (opts: { overlay: boolean }) => Promise<void>;
      setBackgroundColor?: (opts: { color: string }) => Promise<void>;
      setStyle?: (opts: { style: 'DARK' | 'LIGHT' }) => Promise<void>;
    };
  };
}

function getCapacitor(): CapacitorGlobal | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
}

export function isNativeAndroidApp(): boolean {
  const cap = getCapacitor();
  if (!cap) return false;
  if (typeof cap.isNativePlatform === 'function') {
    return cap.isNativePlatform();
  }
  return Boolean(cap.Plugins?.PixelProFiles);
}

export function syncNativeStatusBar(darkMode: boolean): void {
  const statusBar = getCapacitor()?.Plugins?.StatusBar;
  if (!statusBar) return;
  try {
    statusBar.setOverlaysWebView?.({ overlay: false }).catch(() => {});
    statusBar.setBackgroundColor?.({ color: darkMode ? '#0f172a' : '#ffffff' }).catch(() => {});
    statusBar.setStyle?.({ style: darkMode ? 'DARK' : 'LIGHT' }).catch(() => {});
  } catch {
    // ignore outside native
  }
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Could not encode file data.'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error('Failed to read file data.'));
    reader.readAsDataURL(blob);
  });
}

function emitFileNotice(detail: { type: 'success' | 'error'; message: string }) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pixelpro:notice', { detail }));
  }
}

export function showNotice(type: 'success' | 'error', message: string): void {
  emitFileNotice({ type, message });
}

function browserDownloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function saveFileSmart(
  blob: Blob,
  filename: string,
  kind: SaveKind = 'image'
): Promise<SaveOutcome> {
  const plugin = getCapacitor()?.Plugins?.PixelProFiles;

  if (plugin && typeof plugin.saveFile === 'function') {
    try {
      const base64 = await blobToBase64(blob);
      const mimeType =
        blob.type ||
        (kind === 'image'
          ? filename.endsWith('.png')
            ? 'image/png'
            : filename.endsWith('.webp')
              ? 'image/webp'
              : 'image/jpeg'
          : filename.endsWith('.pdf')
            ? 'application/pdf'
            : 'application/zip');

      const res = await plugin.saveFile({ base64, filename, mimeType, kind });
      const location =
        res?.location ||
        (kind === 'image' ? 'Gallery (Pictures/PixelPro)' : 'Downloads/PixelPro');
      const message =
        kind === 'image'
          ? `Saved to Gallery: ${filename}`
          : `Saved to ${location}: ${filename}`;
      emitFileNotice({ type: 'success', message });
      maybeShowInterstitialAfterSave();
      return { ok: true, filename, location, message };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not save file to device storage.';
      emitFileNotice({ type: 'error', message: msg });
      return { ok: false, filename, location: '', message: msg };
    }
  }

  // Standard web browser download
  browserDownloadBlob(blob, filename);
  const message =
    kind === 'image' ? `Downloaded ${filename}` : `Saved ${filename}`;
  emitFileNotice({ type: 'success', message });
  return { ok: true, filename, location: 'Downloads', message };
}

export async function shareFileSmart(
  blob: Blob,
  filename: string,
  title = 'Share from PixelPro'
): Promise<ShareOutcome> {
  const plugin = getCapacitor()?.Plugins?.PixelProFiles;
  const mimeType =
    blob.type ||
    (filename.endsWith('.pdf')
      ? 'application/pdf'
      : filename.endsWith('.zip')
        ? 'application/zip'
        : filename.endsWith('.png')
          ? 'image/png'
          : filename.endsWith('.webp')
            ? 'image/webp'
            : 'image/jpeg');

  // Native Android share sheet (WhatsApp, Telegram, Gmail, Drive, etc.)
  if (plugin && typeof plugin.shareFile === 'function') {
    try {
      const base64 = await blobToBase64(blob);
      await plugin.shareFile({ base64, filename, mimeType, title });
      return { ok: true, message: 'Share menu opened.' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not open share menu.';
      emitFileNotice({ type: 'error', message: msg });
      return { ok: false, message: msg };
    }
  }

  // Web Share API Level 2 (supports sharing files on mobile browsers)
  try {
    const file = new File([blob], filename, { type: mimeType });
    const nav = navigator as Navigator & {
      canShare?: (data: { files: File[] }) => boolean;
    };
    if (typeof navigator.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
      await navigator.share({
        files: [file],
        title,
      });
      return { ok: true, message: 'Shared successfully.' };
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, cancelled: true, message: 'Share cancelled.' };
    }
  }

  // Fallback for desktop browsers that cannot share files natively
  browserDownloadBlob(blob, filename);
  const message = `Sharing isn't supported in this browser — downloaded ${filename} instead.`;
  emitFileNotice({ type: 'success', message });
  return { ok: true, message };
}
