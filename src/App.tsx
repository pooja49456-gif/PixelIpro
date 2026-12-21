import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileDown,
  FileText,
  Gauge,
  ImagePlus,
  Layers,
  Maximize2,
  Moon,
  RefreshCw,
  Scan,
  Sun,
  X,
} from 'lucide-react';
import { BatchWorkspace } from './components/BatchWorkspace';
import { ControlPanel } from './components/ControlPanel';
import { DropZone } from './components/DropZone';
import { OnlineGate } from './components/OnlineGate';
import { PdfWorkspace } from './components/PdfWorkspace';
import { PreviewStage } from './components/PreviewStage';
import { syncNativeStatusBar } from './utils/nativeFiles';
import { initAdMobAndShowBanner, isBannerAdActive, subscribeBannerAdState } from './utils/admobService';
import { DEFAULT_SETTINGS } from './data/presets';
import type {
  BatchOptions,
  DashboardTab,
  ImageItem,
  ImageTransforms,
  ProcessingSettings,
} from './types/image';
import {
  createImageItemFromFile,
  formatBytes,
  getTransformedDimensions,
  pickDefaultOutputFormat,
  processImage,
} from './utils/imageEngine';

const SAMPLE_IMAGE_PATH = '/src/assets/images/sample_studio_photo_1797653237685.jpg';

const NAV_TABS: {
  id: DashboardTab;
  label: string;
  shortLabel: string;
  icon: typeof Maximize2;
  activeClass: string;
  idleIconClass: string;
  idleHoverClass: string;
}[] = [
  {
    id: 'resizer',
    label: 'Image Resizer',
    shortLabel: 'Resizer',
    icon: Maximize2,
    activeClass:
      'bg-gradient-to-b from-blue-500 to-blue-600 text-white border-blue-700 shadow-[0_4px_0_#1d4ed8,inset_0_1px_0_rgba(255,255,255,0.35)] dark:from-blue-500 dark:to-blue-600 dark:border-blue-800 dark:shadow-[0_4px_0_#1e3a8a,inset_0_1px_0_rgba(255,255,255,0.28)]',
    idleIconClass: 'bg-blue-50 text-blue-600 border-blue-200 dark:bg-blue-950/70 dark:text-blue-400 dark:border-blue-900',
    idleHoverClass: 'hover:border-blue-300 hover:bg-blue-50/50 dark:hover:border-blue-800 dark:hover:bg-blue-950/30',
  },
  {
    id: 'compressor',
    label: 'Image Compressor',
    shortLabel: 'Compressor',
    icon: Gauge,
    activeClass:
      'bg-gradient-to-b from-violet-500 to-violet-600 text-white border-violet-700 shadow-[0_4px_0_#6d28d9,inset_0_1px_0_rgba(255,255,255,0.35)] dark:from-violet-500 dark:to-violet-600 dark:border-violet-800 dark:shadow-[0_4px_0_#4c1d95,inset_0_1px_0_rgba(255,255,255,0.28)]',
    idleIconClass: 'bg-violet-50 text-violet-600 border-violet-200 dark:bg-violet-950/70 dark:text-violet-400 dark:border-violet-900',
    idleHoverClass: 'hover:border-violet-300 hover:bg-violet-50/50 dark:hover:border-violet-800 dark:hover:bg-violet-950/30',
  },
  {
    id: 'target-kb',
    label: 'Resize to KB',
    shortLabel: 'To KB',
    icon: FileDown,
    activeClass:
      'bg-gradient-to-b from-indigo-500 to-indigo-600 text-white border-indigo-700 shadow-[0_4px_0_#4338ca,inset_0_1px_0_rgba(255,255,255,0.35)] dark:from-indigo-500 dark:to-indigo-600 dark:border-indigo-800 dark:shadow-[0_4px_0_#312e81,inset_0_1px_0_rgba(255,255,255,0.28)]',
    idleIconClass: 'bg-indigo-50 text-indigo-600 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-400 dark:border-indigo-900',
    idleHoverClass: 'hover:border-indigo-300 hover:bg-indigo-50/50 dark:hover:border-indigo-800 dark:hover:bg-indigo-950/30',
  },
  {
    id: 'pixels',
    label: 'Resize to Pixels',
    shortLabel: 'To Pixels',
    icon: Scan,
    activeClass:
      'bg-gradient-to-b from-sky-500 to-sky-600 text-white border-sky-700 shadow-[0_4px_0_#0369a1,inset_0_1px_0_rgba(255,255,255,0.35)] dark:from-sky-500 dark:to-sky-600 dark:border-sky-800 dark:shadow-[0_4px_0_#0c4a6e,inset_0_1px_0_rgba(255,255,255,0.28)]',
    idleIconClass: 'bg-sky-50 text-sky-600 border-sky-200 dark:bg-sky-950/70 dark:text-sky-400 dark:border-sky-900',
    idleHoverClass: 'hover:border-sky-300 hover:bg-sky-50/50 dark:hover:border-sky-800 dark:hover:bg-sky-950/30',
  },
  {
    id: 'converter',
    label: 'Image Converter',
    shortLabel: 'Converter',
    icon: RefreshCw,
    activeClass:
      'bg-gradient-to-b from-emerald-500 to-emerald-600 text-white border-emerald-700 shadow-[0_4px_0_#047857,inset_0_1px_0_rgba(255,255,255,0.35)] dark:from-emerald-500 dark:to-emerald-600 dark:border-emerald-800 dark:shadow-[0_4px_0_#064e3b,inset_0_1px_0_rgba(255,255,255,0.28)]',
    idleIconClass: 'bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-400 dark:border-emerald-900',
    idleHoverClass: 'hover:border-emerald-300 hover:bg-emerald-50/50 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/30',
  },
  {
    id: 'pdf',
    label: 'Image to PDF',
    shortLabel: 'To PDF',
    icon: FileText,
    activeClass:
      'bg-gradient-to-b from-rose-500 to-rose-600 text-white border-rose-700 shadow-[0_4px_0_#be123c,inset_0_1px_0_rgba(255,255,255,0.35)] dark:from-rose-500 dark:to-rose-600 dark:border-rose-800 dark:shadow-[0_4px_0_#881337,inset_0_1px_0_rgba(255,255,255,0.28)]',
    idleIconClass: 'bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-950/70 dark:text-rose-400 dark:border-rose-900',
    idleHoverClass: 'hover:border-rose-300 hover:bg-rose-50/50 dark:hover:border-rose-800 dark:hover:bg-rose-950/30',
  },
  {
    id: 'batch',
    label: 'Batch Processing',
    shortLabel: 'Batch',
    icon: Layers,
    activeClass:
      'bg-gradient-to-b from-amber-500 to-amber-600 text-white border-amber-700 shadow-[0_4px_0_#b45309,inset_0_1px_0_rgba(255,255,255,0.35)] dark:from-amber-500 dark:to-amber-600 dark:border-amber-800 dark:shadow-[0_4px_0_#78350f,inset_0_1px_0_rgba(255,255,255,0.28)]',
    idleIconClass: 'bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-950/70 dark:text-amber-400 dark:border-amber-900',
    idleHoverClass: 'hover:border-amber-300 hover:bg-amber-50/50 dark:hover:border-amber-800 dark:hover:bg-amber-950/30',
  },
];

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('pixelpro-theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  const [activeTab, setActiveTab] = useState<DashboardTab>('resizer');
  const [items, setItems] = useState<ImageItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [settings, setSettings] = useState<ProcessingSettings>(DEFAULT_SETTINGS);
  const [customFilename, setCustomFilename] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ done: 0, total: 0 });

  const [batchOptions, setBatchOptions] = useState<BatchOptions>({
    mode: 'keep',
    percentScale: 75,
    width: 1280,
    height: 720,
    fitMode: 'cover',
    targetValue: 200,
    targetUnit: 'KB',
    outputFormat: 'image/webp',
    quality: 80,
    stripExif: true,
    zipName: 'pixelpro-images',
    filenamePrefix: '',
  });

  const headerInputRef = useRef<HTMLInputElement>(null);
  const runCounterRef = useRef(0);
  const itemsRef = useRef<ImageItem[]>([]);
  itemsRef.current = items;

  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [hasBannerAd, setHasBannerAd] = useState<boolean>(() => isBannerAdActive());

  // Initialize AdMob banner + interstitial preload on native Android builds
  useEffect(() => {
    const unsubscribe = subscribeBannerAdState(setHasBannerAd);
    initAdMobAndShowBanner().catch(() => {});
    return unsubscribe;
  }, []);

  // Sync dark mode class on <html> and native Android status bar
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    syncNativeStatusBar(darkMode);
    try {
      localStorage.setItem('pixelpro-theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Listen for save/share toast notifications
  useEffect(() => {
    let timer: number | undefined;
    const onNotice = (e: Event) => {
      const custom = e as CustomEvent<{ type: 'success' | 'error'; message: string }>;
      if (!custom.detail?.message) return;
      setToast(custom.detail);
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => setToast(null), 4000);
    };
    window.addEventListener('pixelpro:notice', onNotice);
    return () => {
      window.removeEventListener('pixelpro:notice', onNotice);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      for (const it of itemsRef.current) {
        URL.revokeObjectURL(it.originalUrl);
        if (it.processed?.url) URL.revokeObjectURL(it.processed.url);
      }
    };
  }, []);

  const activeItem = items.find((i) => i.id === activeId) || items[0] || null;

  // Keep custom filename synced when active image changes
  useEffect(() => {
    if (activeItem) {
      setCustomFilename(`${activeItem.baseName}${settings.filenameSuffix}`);
    } else {
      setCustomFilename('');
    }
  }, [activeItem?.id, settings.filenameSuffix]);

  // Adjust sensible defaults when user switches dashboard tab
  const handleSelectTab = (tab: DashboardTab) => {
    setActiveTab(tab);
    setErrorMessage(null);
    if (tab === 'target-kb') {
      setSettings((prev) => ({
        ...prev,
        targetSizeEnabled: true,
        outputFormat: prev.outputFormat === 'image/png' ? 'image/jpeg' : prev.outputFormat,
      }));
    } else if (tab === 'compressor') {
      setSettings((prev) => ({
        ...prev,
        resizeEnabled: false,
      }));
    } else if (tab === 'resizer' || tab === 'pixels') {
      setSettings((prev) => ({
        ...prev,
        resizeEnabled: true,
        targetSizeEnabled: false,
      }));
    } else if (tab === 'converter') {
      setSettings((prev) => ({
        ...prev,
        targetSizeEnabled: false,
      }));
    }
  };

  // Load files safely
  const handleFilesSelected = useCallback(async (files: File[]) => {
    setErrorMessage(null);
    const errors: string[] = [];
    const created: ImageItem[] = [];

    for (const file of files) {
      try {
        const item = await createImageItemFromFile(file);
        created.push(item);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : `Failed to load "${file.name}".`);
      }
    }

    if (errors.length > 0) {
      setErrorMessage(errors.join(' '));
    }

    if (created.length > 0) {
      const first = created[0];
      setItems((prev) => {
        const isEmpty = prev.length === 0;
        if (isEmpty) {
          setSettings((s) => ({
            ...s,
            targetWidth: first.originalWidth,
            targetHeight: first.originalHeight,
            percentScale: 100,
            outputFormat: pickDefaultOutputFormat(first.mimeType),
          }));
        }
        return [...prev, ...created];
      });
      setActiveId((curr) => curr || first.id);
      if (created.length > 1 && itemsRef.current.length === 0) {
        setActiveTab('batch');
      }
    }
  }, []);

  // Load generated sample photo
  const handleLoadSample = async () => {
    setLoadingSample(true);
    setErrorMessage(null);
    try {
      const res = await fetch(SAMPLE_IMAGE_PATH);
      if (!res.ok) throw new Error('Could not load sample photo.');
      const blob = await res.blob();
      const file = new File([blob], 'coastal-pavilion.jpg', { type: 'image/jpeg' });
      await handleFilesSelected([file]);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Sample photo failed to load.');
    } finally {
      setLoadingSample(false);
    }
  };

  // Run single active image processor
  const runSingleProcess = useCallback(async (targetItem: ImageItem, currentSettings: ProcessingSettings) => {
    const token = ++runCounterRef.current;
    setIsProcessing(true);

    try {
      const result = await processImage(targetItem, currentSettings);
      if (token !== runCounterRef.current) {
        URL.revokeObjectURL(result.url);
        return;
      }

      setItems((prev) =>
        prev.map((it) => {
          if (it.id !== targetItem.id) return it;
          if (it.processed?.url) URL.revokeObjectURL(it.processed.url);
          return {
            ...it,
            processed: result,
            status: 'done',
            error: undefined,
          };
        })
      );
    } catch (err) {
      if (token !== runCounterRef.current) return;
      const msg = err instanceof Error ? err.message : 'Image processing failed.';
      setItems((prev) =>
        prev.map((it) =>
          it.id === targetItem.id ? { ...it, status: 'error', error: msg } : it
        )
      );
      setErrorMessage(msg);
    } finally {
      if (token === runCounterRef.current) {
        setIsProcessing(false);
      }
    }
  }, []);

  // Auto-process active image whenever settings or transforms change (debounced)
  const activeTransformKey = activeItem
    ? `${activeItem.transforms.rotation}-${activeItem.transforms.flipH}-${activeItem.transforms.flipV}-${
        activeItem.transforms.crop
          ? `${activeItem.transforms.crop.x.toFixed(4)}_${activeItem.transforms.crop.y.toFixed(4)}_${activeItem.transforms.crop.width.toFixed(4)}_${activeItem.transforms.crop.height.toFixed(4)}`
          : 'none'
      }`
    : '';

  const settingsKey = JSON.stringify(settings);

  useEffect(() => {
    if (!activeItem || activeTab === 'batch' || activeTab === 'pdf') return;
    const timer = window.setTimeout(() => {
      runSingleProcess(activeItem, settings);
    }, 160);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeItem?.id, activeTransformKey, settingsKey, activeTab]);

  // Update transforms on active item
  const handleUpdateTransforms = (updater: (prev: ImageTransforms) => ImageTransforms) => {
    if (!activeItem) return;
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== activeItem.id) return it;
        const nextTransforms = updater(it.transforms);
        const dims = getTransformedDimensions(
          it.originalWidth,
          it.originalHeight,
          nextTransforms
        );
        // Sync target dims if aspect ratio locked or crop changed
        if (nextTransforms.crop !== it.transforms.crop || nextTransforms.rotation !== it.transforms.rotation) {
          setSettings((s) => ({
            ...s,
            targetWidth: dims.width,
            targetHeight: dims.height,
          }));
        }
        return { ...it, transforms: nextTransforms };
      })
    );
  };

  // Reset active image transforms & settings
  const handleResetAll = () => {
    if (!activeItem) return;
    setErrorMessage(null);
    setItems((prev) =>
      prev.map((it) =>
        it.id === activeItem.id
          ? { ...it, transforms: { rotation: 0, flipH: false, flipV: false, crop: null } }
          : it
      )
    );
    setSettings({
      ...DEFAULT_SETTINGS,
      targetWidth: activeItem.originalWidth,
      targetHeight: activeItem.originalHeight,
      outputFormat: pickDefaultOutputFormat(activeItem.mimeType),
      targetSizeEnabled: activeTab === 'target-kb',
    });
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        URL.revokeObjectURL(target.originalUrl);
        if (target.processed?.url) URL.revokeObjectURL(target.processed.url);
      }
      const next = prev.filter((i) => i.id !== id);
      if (activeId === id) {
        setActiveId(next[0]?.id || null);
      }
      return next;
    });
  };

  const handleMoveItem = (fromIndex: number, toIndex: number) => {
    setItems((prev) => {
      if (toIndex < 0 || toIndex >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const handleClearAll = () => {
    for (const it of items) {
      URL.revokeObjectURL(it.originalUrl);
      if (it.processed?.url) URL.revokeObjectURL(it.processed.url);
    }
    setItems([]);
    setActiveId(null);
    setErrorMessage(null);
  };

  // Batch processing handler
  const handleProcessAll = async () => {
    if (items.length === 0 || isBatchRunning) return;
    setIsBatchRunning(true);
    setErrorMessage(null);
    setBatchProgress({ done: 0, total: items.length });

    const batchSettings: ProcessingSettings = {
      ...DEFAULT_SETTINGS,
      resizeEnabled: batchOptions.mode === 'percent' || batchOptions.mode === 'pixels',
      resizeUnit: batchOptions.mode === 'percent' ? 'percent' : 'px',
      percentScale: batchOptions.percentScale,
      targetWidth: batchOptions.width,
      targetHeight: batchOptions.height,
      fitMode: batchOptions.fitMode,
      lockAspectRatio: batchOptions.mode === 'percent',
      targetSizeEnabled: batchOptions.mode === 'target-kb',
      targetSizeValue: batchOptions.targetValue,
      targetSizeUnit: batchOptions.targetUnit,
      allowDownscaleForTarget: true,
      outputFormat: batchOptions.outputFormat,
      quality: batchOptions.quality,
      stripExif: batchOptions.stripExif,
      filenameSuffix: settings.filenameSuffix,
    };

    const queue = [...items];
    let done = 0;

    for (const item of queue) {
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, status: 'processing', error: undefined } : it))
      );
      try {
        const result = await processImage(item, batchSettings, batchOptions.filenamePrefix);
        setItems((prev) =>
          prev.map((it) => {
            if (it.id !== item.id) return it;
            if (it.processed?.url) URL.revokeObjectURL(it.processed.url);
            return { ...it, processed: result, status: 'done', error: undefined };
          })
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to process';
        setItems((prev) =>
          prev.map((it) => (it.id === item.id ? { ...it, status: 'error', error: msg } : it))
        );
      }
      done += 1;
      setBatchProgress({ done, total: queue.length });
    }

    setIsBatchRunning(false);
  };

  return (
    <OnlineGate>
      <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 transition-colors duration-150 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Bar (respects Android status bar & notch safe area) */}
      <header className="safe-top sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-700/80 bg-gradient-to-b from-blue-500 via-blue-600 to-violet-600 text-white shadow-[0_3px_0_#3730a3,inset_0_1px_0_rgba(255,255,255,0.4)]">
            <Maximize2 className="h-4 w-4" strokeWidth={2.5} />
          </div>
          <span className="text-lg font-bold tracking-tight whitespace-nowrap text-slate-900 dark:text-white">
            PixelPro
          </span>
        </div>

        <div className="hidden md:flex items-center text-xs font-medium text-slate-500 dark:text-slate-400">
          <span>Client-side image studio</span>
          <span className="mx-2" aria-hidden="true">·</span>
          <span>100% private</span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <input
            ref={headerInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/bmp,image/gif,.jpg,.jpeg,.png,.webp,.bmp,.gif"
            multiple
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              if (files.length > 0) handleFilesSelected(files);
              e.target.value = '';
            }}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            title={darkMode ? 'Light mode' : 'Dark mode'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-gradient-to-b from-white to-slate-100 text-slate-700 shadow-[0_3px_0_#cbd5e1,inset_0_1px_0_rgba(255,255,255,0.9)] transition-all duration-150 hover:from-slate-50 hover:to-slate-200 active:translate-y-[2px] active:shadow-[0_1px_0_#cbd5e1] dark:border-slate-700 dark:from-slate-700 dark:to-slate-800 dark:text-amber-300 dark:shadow-[0_3px_0_#0f172a,inset_0_1px_0_rgba(255,255,255,0.14)] dark:hover:from-slate-600 dark:hover:to-slate-700 dark:active:shadow-[0_1px_0_#0f172a]"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => headerInputRef.current?.click()}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-blue-700 bg-gradient-to-b from-blue-500 via-blue-600 to-violet-600 px-4 text-xs font-bold text-white shadow-[0_3px_0_#1e3a8a,inset_0_1px_0_rgba(255,255,255,0.4)] transition-all duration-150 hover:brightness-110 active:translate-y-[2px] active:shadow-[0_1px_0_#1e3a8a] dark:border-blue-800 dark:shadow-[0_3px_0_#0f172a,inset_0_1px_0_rgba(255,255,255,0.3)]"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Upload Images</span>
            <span className="sm:hidden">Upload</span>
          </button>
        </div>
        </div>
      </header>

      {/* Main Layout */}
      <div className="flex flex-1 flex-col lg:flex-row">
        {/* Desktop Left Sidebar */}
        <nav
          aria-label="Image tools"
          className="hidden w-64 shrink-0 flex-col gap-2.5 border-r border-slate-200 bg-slate-50/70 p-3.5 lg:flex dark:border-slate-800 dark:bg-slate-900/90"
        >
          {NAV_TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectTab(t.id)}
                className={`flex items-center justify-between gap-2.5 whitespace-nowrap rounded-xl border px-3 py-2.5 text-left text-sm font-bold transition-all duration-150 active:translate-y-[2px] ${
                  active
                    ? `${t.activeClass} active:brightness-95`
                    : `border-slate-200/90 bg-gradient-to-b from-white to-slate-50 text-slate-700 shadow-[0_3px_0_#e2e8f0,inset_0_1px_0_rgba(255,255,255,0.95)] active:shadow-[0_1px_0_#cbd5e1] dark:border-slate-700/90 dark:from-slate-800 dark:to-slate-900 dark:text-slate-200 dark:shadow-[0_3px_0_#020617,inset_0_1px_0_rgba(255,255,255,0.08)] dark:active:shadow-[0_1px_0_#020617] ${t.idleHoverClass}`
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                      active
                        ? 'border-white/30 bg-white/20 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]'
                        : t.idleIconClass
                    }`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={2.2} />
                  </span>
                  {t.label}
                </span>
                {t.id === 'batch' && items.length > 0 && (
                  <span
                    className={`font-mono text-xs font-bold tabular-nums ${
                      active ? 'text-white/90' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {items.length}
                  </span>
                )}
              </button>
            );
          })}

          {items.length > 0 && (
            <div className="mt-auto border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="px-2 py-1.5 text-xs text-slate-500 dark:text-slate-400">
                <p className="font-semibold text-slate-700 dark:text-slate-300">
                  {items.length} {items.length === 1 ? 'file loaded' : 'files loaded'}
                </p>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums">
                  {formatBytes(items.reduce((s, i) => s + i.originalSize, 0))} total
                </p>
              </div>
              <button
                type="button"
                onClick={handleClearAll}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 px-3 py-2 text-left text-xs font-semibold text-slate-600 shadow-[0_2px_0_#e2e8f0] transition-all hover:border-red-300 hover:from-red-50 hover:to-red-100/70 hover:text-red-700 active:translate-y-[1px] active:shadow-none dark:border-slate-700 dark:from-slate-800 dark:to-slate-900 dark:text-slate-300 dark:shadow-[0_2px_0_#020617] dark:hover:border-red-800 dark:hover:text-red-400"
              >
                Clear workspace
              </button>
            </div>
          )}
        </nav>

        {/* Mobile / Tablet Horizontal Tab Bar */}
        <nav
          aria-label="Image tools mobile"
          className="thin-scroll flex items-center gap-2 overflow-x-auto border-b border-slate-200 bg-slate-50/90 px-3 py-3 lg:hidden dark:border-slate-800 dark:bg-slate-900/95"
        >
          {NAV_TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-bold transition-all duration-150 active:translate-y-[2px] ${
                  active
                    ? t.activeClass
                    : `border-slate-200 bg-gradient-to-b from-white to-slate-50 text-slate-700 shadow-[0_3px_0_#cbd5e1,inset_0_1px_0_rgba(255,255,255,0.9)] active:shadow-[0_1px_0_#cbd5e1] dark:border-slate-700 dark:from-slate-800 dark:to-slate-900 dark:text-slate-200 dark:shadow-[0_3px_0_#020617,inset_0_1px_0_rgba(255,255,255,0.08)] dark:active:shadow-[0_1px_0_#020617] ${t.idleHoverClass}`
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                    active ? 'border-white/30 bg-white/20 text-white' : t.idleIconClass
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={2.3} />
                </span>
                {t.shortLabel}
                {t.id === 'batch' && items.length > 0 && (
                  <span
                    className={`font-mono text-[11px] font-bold tabular-nums ${
                      active ? 'text-white/90' : 'opacity-70'
                    }`}
                  >
                    {items.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Workspace Content */}
        <main className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col gap-5 p-4 sm:p-6">
          {errorMessage && items.length > 0 && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                aria-label="Dismiss error"
                className="shrink-0 rounded p-1 hover:bg-red-100 dark:hover:bg-red-900/50"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {activeTab === 'batch' ? (
            <BatchWorkspace
              items={items}
              batchOptions={batchOptions}
              onChangeBatchOptions={(next) =>
                setBatchOptions((prev) => ({ ...prev, ...next }))
              }
              onFilesSelected={handleFilesSelected}
              onProcessAll={handleProcessAll}
              onSelectItemToEdit={(id) => {
                setActiveId(id);
                setActiveTab('resizer');
              }}
              onRemoveItem={handleRemoveItem}
              onClearAll={handleClearAll}
              isBatchRunning={isBatchRunning}
              batchProgress={batchProgress}
              errorMessage={errorMessage}
            />
          ) : activeTab === 'pdf' ? (
            <PdfWorkspace
              items={items}
              onFilesSelected={handleFilesSelected}
              onMoveItem={handleMoveItem}
              onRemoveItem={handleRemoveItem}
              onClearAll={handleClearAll}
              onLoadSample={handleLoadSample}
              loadingSample={loadingSample}
              errorMessage={errorMessage}
            />
          ) : !activeItem ? (
            <DropZone
              onFilesSelected={handleFilesSelected}
              onLoadSample={handleLoadSample}
              loadingSample={loadingSample}
              multiple
              errorMessage={errorMessage}
            />
          ) : (
            <>
              {/* Active Image Strip (when user has 1+ files, easy switching & quick add) */}
              {items.length > 1 && (
                <div className="thin-scroll flex items-center gap-2 overflow-x-auto pb-1">
                  {items.map((it) => {
                    const selected = it.id === activeItem.id;
                    return (
                      <div
                        key={it.id}
                        className={`group relative flex shrink-0 items-center gap-2.5 rounded-xl border p-1.5 pr-3 transition-colors ${
                          selected
                            ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                            : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveId(it.id)}
                          className="flex items-center gap-2.5 text-left"
                        >
                          <img
                            src={it.originalUrl}
                            alt={it.name}
                            className="h-9 w-9 rounded-lg object-cover"
                          />
                          <div className="max-w-[130px]">
                            <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {it.name}
                            </p>
                            <p className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                              {formatBytes(it.originalSize)}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(it.id)}
                          aria-label={`Remove ${it.name}`}
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setActiveTab('batch')}
                    className="shrink-0 whitespace-nowrap rounded-xl border border-dashed border-slate-300 px-3.5 py-3 text-xs font-semibold text-slate-600 hover:border-blue-500 hover:text-blue-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-blue-500 dark:hover:text-blue-400"
                  >
                    Manage batch ({items.length})
                  </button>
                </div>
              )}

              {/* Primary 2-Column Studio Grid */}
              <div className="grid flex-1 grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
                <PreviewStage
                  item={activeItem}
                  isProcessing={isProcessing}
                  onUpdateTransforms={handleUpdateTransforms}
                  onResetAll={handleResetAll}
                />

                <ControlPanel
                  tab={activeTab}
                  item={activeItem}
                  settings={settings}
                  onUpdateSettings={(partial) =>
                    setSettings((prev) => ({ ...prev, ...partial }))
                  }
                  isProcessing={isProcessing}
                  onReprocess={() => runSingleProcess(activeItem, settings)}
                  customFilename={customFilename}
                  onChangeCustomFilename={setCustomFilename}
                />
              </div>
            </>
          )}

          <footer
            className={`safe-bottom mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-4 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400 ${
              hasBannerAd ? 'pb-[76px]' : ''
            }`}
          >
            <span>All image &amp; PDF processing happens privately on your device.</span>
            <a
              href="https://yuvrajwebsolution.com/pixelpro-privacy/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-blue-600 transition-colors hover:text-blue-700 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
            >
              Privacy Policy
            </a>
          </footer>
        </main>
      </div>

      {/* Save / Share Confirmation Toast */}
      {toast && (
        <div
          role="status"
          className={`safe-bottom fixed inset-x-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold text-white shadow-lg backdrop-blur-sm sm:text-sm ${
            hasBannerAd ? 'bottom-[78px]' : 'bottom-4'
          } ${
            toast.type === 'success'
              ? 'border-emerald-600 bg-emerald-800'
              : 'border-red-600 bg-red-800'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-red-300" />
            )}
            <span className="truncate">{toast.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="shrink-0 rounded-md p-1 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
    </OnlineGate>
  );
}
