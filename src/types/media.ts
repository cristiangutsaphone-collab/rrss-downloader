export type Platform = 'tiktok' | 'instagram' | 'facebook';

export type QualityTier = 'hd' | 'sd' | 'audio';

export interface MediaFormat {
  id: string;
  label: string;
  quality: QualityTier;
  resolution?: string;
  ext: 'mp4' | 'mp3';
  sizeBytes?: number;
  hasWatermark?: boolean;
  downloadUrl: string;
  directUrl?: string;
}

export interface ExtractedMedia {
  id: string;
  platform: Platform;
  sourceUrl: string;
  title: string;
  author: string;
  authorHandle?: string;
  durationSec?: number;
  thumbnailUrl?: string;
  aspectRatio?: 'vertical' | 'landscape' | 'square';
  formats: MediaFormat[];
  extractedAt: number;
}

export interface DownloadHistoryItem {
  id: string;
  platform: Platform;
  sourceUrl: string;
  title: string;
  author: string;
  thumbnailUrl?: string;
  durationSec?: number;
  formatLabel: string;
  quality: QualityTier;
  ext: 'mp4' | 'mp3';
  sizeBytes?: number;
  downloadedAt: number;
}

export interface UserSettings {
  theme: 'light' | 'dark';
  autoExtractOnPaste: boolean;
  preferredQuality: QualityTier;
  instagramSessionId: string;
}
