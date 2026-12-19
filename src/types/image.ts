export type DashboardTab =
  | 'resizer'
  | 'compressor'
  | 'target-kb'
  | 'pixels'
  | 'converter'
  | 'batch'
  | 'pdf';

export type OutputFormat = 'image/jpeg' | 'image/png' | 'image/webp';

export type ResizeUnit = 'px' | 'percent';

export type FitMode = 'stretch' | 'contain' | 'cover';

export type CompressionPreset = 'low' | 'medium' | 'high' | 'custom';

export interface CropRect {
  x: number; // 0..1 relative to transformed (rotated/flipped) image width
  y: number; // 0..1 relative to transformed image height
  width: number; // 0..1
  height: number; // 0..1
}

export interface ImageTransforms {
  rotation: number; // 0, 90, 180, 270
  flipH: boolean;
  flipV: boolean;
  crop: CropRect | null;
}

export interface ProcessingSettings {
  resizeEnabled: boolean;
  resizeUnit: ResizeUnit;
  targetWidth: number;
  targetHeight: number;
  percentScale: number;
  lockAspectRatio: boolean;
  fitMode: FitMode;

  outputFormat: OutputFormat;
  backgroundColor: string; // Used when saving transparent image to JPEG
  compressionPreset: CompressionPreset;
  quality: number; // 1..100

  targetSizeEnabled: boolean;
  targetSizeValue: number;
  targetSizeUnit: 'KB' | 'MB';
  allowDownscaleForTarget: boolean;

  stripExif: boolean;
  filenameSuffix: string;
}

export interface ImageItem {
  id: string;
  file: File;
  name: string;
  baseName: string;
  originalUrl: string;
  originalSize: number;
  originalWidth: number;
  originalHeight: number;
  originalFormat: string; // e.g., 'JPEG', 'PNG', 'WEBP', 'BMP', 'GIF'
  mimeType: string;
  hasExif: boolean;
  hasTransparency: boolean;
  transforms: ImageTransforms;
  processed: ProcessedResult | null;
  status: 'idle' | 'processing' | 'done' | 'error';
  error?: string;
}

export interface ProcessedResult {
  blob: Blob;
  url: string;
  size: number;
  width: number;
  height: number;
  format: OutputFormat;
  qualityUsed: number;
  downscaledForTarget: boolean;
  targetHit: boolean | null; // null if target size mode wasn't active
  targetNote?: string;
  exifRemoved: boolean;
  outputName: string;
  elapsedMs: number;
}

export interface SizePreset {
  label: string;
  value: number;
  unit: 'KB' | 'MB';
  bytes: number;
  useCase: string;
}

export interface PixelPreset {
  label: string;
  width: number;
  height: number;
  category: 'Standard' | 'Social' | 'Web';
  hint: string;
}

export interface BatchOptions {
  mode: 'keep' | 'percent' | 'pixels' | 'target-kb' | 'convert';
  percentScale: number;
  width: number;
  height: number;
  fitMode: FitMode;
  targetValue: number;
  targetUnit: 'KB' | 'MB';
  outputFormat: OutputFormat;
  quality: number;
  stripExif: boolean;
  zipName: string;
  filenamePrefix: string;
}
