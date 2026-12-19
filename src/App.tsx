import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ClipboardPaste,
  Loader2,
  X,
} from 'lucide-react';
import { HistorySection } from './components/HistorySection';
import { MediaResultCard } from './components/MediaResultCard';
import { getPlatformLabel, PlatformIcon } from './components/PlatformIcon';
import { SettingsModal } from './components/SettingsModal';
import { TopBar } from './components/TopBar';
import type {
  DownloadHistoryItem,
  ExtractedMedia,
  MediaFormat,
  UserSettings,
} from './types/media';
import { detectClientPlatform } from './utils/formatters';

const HISTORY_STORAGE_KEY = 'dmstudio_download_history_v1';
const SETTINGS_STORAGE_KEY = 'dmstudio_settings_v1';
const LEGACY_HISTORY_STORAGE_KEY = 'velocip_download_history_v1';
const LEGACY_SETTINGS_STORAGE_KEY = 'velocip_settings_v1';

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }
  return 'light';
}

function loadInitialSettings(): UserSettings {
  const defaultSettings: UserSettings = {
    theme: getSystemTheme(),
    autoExtractOnPaste: true,
    preferredQuality: 'hd',
    instagramSessionId: '',
  };

  try {
    const raw =
      localStorage.getItem(SETTINGS_STORAGE_KEY) ||
      localStorage.getItem(LEGACY_SETTINGS_STORAGE_KEY);
    if (!raw) return defaultSettings;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      theme:
        parsed.theme === 'dark' || parsed.theme === 'light'
          ? parsed.theme
          : defaultSettings.theme,
      autoExtractOnPaste:
        typeof parsed.autoExtractOnPaste === 'boolean'
          ? parsed.autoExtractOnPaste
          : true,
      preferredQuality:
        parsed.preferredQuality === 'sd' || parsed.preferredQuality === 'audio'
          ? parsed.preferredQuality
          : 'hd',
      instagramSessionId:
        typeof parsed.instagramSessionId === 'string'
          ? parsed.instagramSessionId
          : '',
    };
  } catch {
    return defaultSettings;
  }
}

function loadInitialHistory(): DownloadHistoryItem[] {
  try {
    const raw =
      localStorage.getItem(HISTORY_STORAGE_KEY) ||
      localStorage.getItem(LEGACY_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DownloadHistoryItem[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [settings, setSettings] = useState<UserSettings>(loadInitialSettings);
  const [history, setHistory] = useState<DownloadHistoryItem[]>(loadInitialHistory);

  const [urlInput, setUrlInput] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState<{
    message: string;
    requiresCookie?: boolean;
  } | null>(null);
  const [extractedMedia, setExtractedMedia] = useState<ExtractedMedia | null>(null);
  const [redownloadingId, setRedownloadingId] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<'downloader' | 'history'>(
    'downloader'
  );
  const [settingsOpen, setSettingsOpen] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Storage full or restricted
    }
  }, [settings]);

  // Persist history in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Storage full or restricted
    }
  }, [history]);

  const detectedPlatform = detectClientPlatform(urlInput);

  const runExtraction = useCallback(
    async (targetUrl: string) => {
      const cleaned = targetUrl.trim();
      if (!cleaned) {
        setExtractError({
          message: 'Pega un enlace de TikTok, Instagram o Facebook para comenzar.',
        });
        return;
      }

      if (!detectClientPlatform(cleaned)) {
        setExtractError({
          message:
            'El enlace no pertenece a TikTok, Instagram o Facebook. Verifica la URL completa (https://...).',
        });
        return;
      }

      setIsExtracting(true);
      setExtractError(null);

      try {
        const res = await fetch('/api/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: cleaned,
            instagramSessionId: settings.instagramSessionId || undefined,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          setExtractError({
            message:
              data?.error || 'No se pudo analizar este enlace. Inténtalo de nuevo.',
            requiresCookie: Boolean(data?.requiresCookie),
          });
          return;
        }

        setExtractedMedia(data as ExtractedMedia);
      } catch {
        setExtractError({
          message: 'No hay conexión con el servidor de extracción. Intenta nuevamente.',
        });
      } finally {
        setIsExtracting(false);
      }
    },
    [settings.instagramSessionId]
  );

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runExtraction(urlInput);
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        const trimmed = text.trim();
        setUrlInput(trimmed);
        setExtractError(null);
        if (settings.autoExtractOnPaste && detectClientPlatform(trimmed)) {
          void runExtraction(trimmed);
        } else {
          inputRef.current?.focus();
        }
        return;
      }
    } catch {
      // Clipboard API blocked; focus input so user can paste manually
    }
    inputRef.current?.focus();
  };

  const recordDownloadInHistory = useCallback(
    (media: ExtractedMedia, format: MediaFormat) => {
      const entry: DownloadHistoryItem = {
        id: crypto.randomUUID(),
        platform: media.platform,
        sourceUrl: media.sourceUrl,
        title: media.title,
        author: media.author,
        thumbnailUrl: media.thumbnailUrl,
        durationSec: media.durationSec,
        formatLabel: format.label,
        quality: format.quality,
        ext: format.ext,
        sizeBytes: format.sizeBytes,
        downloadedAt: Date.now(),
      };

      setHistory((prev) => [entry, ...prev].slice(0, 200));
    },
    []
  );

  const handleRedownload = async (item: DownloadHistoryItem) => {
    setRedownloadingId(item.id);
    setExtractError(null);

    try {
      const res = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: item.sourceUrl,
          instagramSessionId: settings.instagramSessionId || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setExtractError({
          message:
            data?.error || 'No se pudo regenerar la descarga para este enlace.',
          requiresCookie: Boolean(data?.requiresCookie),
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const freshMedia = data as ExtractedMedia;
      const preferred =
        freshMedia.formats.find((f) => f.quality === item.quality) ||
        freshMedia.formats.find(
          (f) => f.quality === settings.preferredQuality
        ) ||
        freshMedia.formats[0];

      if (preferred) {
        const a = document.createElement('a');
        a.href = preferred.downloadUrl;
        a.download = '';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        recordDownloadInHistory(freshMedia, preferred);
      }
    } catch {
      setExtractError({
        message: 'Error de red al intentar re-descargar el archivo.',
      });
    } finally {
      setRedownloadingId(null);
    }
  };

  const handleNavigate = (section: 'downloader' | 'history') => {
    setActiveSection(section);
    const id = section === 'history' ? 'historial' : 'descargador';
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const focusCaptureInput = () => {
    setActiveSection('downloader');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    window.setTimeout(() => inputRef.current?.focus(), 200);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0b1015] text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-150">
      <TopBar
        activeSection={activeSection}
        historyCount={history.length}
        theme={settings.theme}
        onToggleTheme={() =>
          setSettings((prev) => ({
            ...prev,
            theme: prev.theme === 'dark' ? 'light' : 'dark',
          }))
        }
        onNavigate={handleNavigate}
        onOpenSettings={() => setSettingsOpen(true)}
        onPasteAction={() => void handlePasteFromClipboard()}
      />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        {/* Downloader Hero / Focal Anchor */}
        <section id="descargador" aria-labelledby="main-heading">
          <div className="max-w-2xl">
            <h1
              id="main-heading"
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight"
              style={{ textWrap: 'balance' }}
            >
              Descarga videos al instante, sin anuncios ni esperas
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Pega el enlace de cualquier publicación pública de TikTok, Instagram o Facebook para obtener el video en máxima calidad o solo el audio.
            </p>
          </div>

          {/* Capture Bar */}
          <form
            onSubmit={handleFormSubmit}
            className="mt-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111821] p-2 sm:p-2.5 shadow-xs"
          >
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1 flex items-center">
                <div className="pl-3 pr-2 flex items-center text-slate-400">
                  {detectedPlatform ? (
                    <span
                      title={getPlatformLabel(detectedPlatform)}
                      className="text-dm-teal-deep dark:text-dm-teal"
                    >
                      <PlatformIcon platform={detectedPlatform} className="w-5 h-5" />
                    </span>
                  ) : (
                    <ClipboardPaste className="w-5 h-5" />
                  )}
                </div>

                <input
                  ref={inputRef}
                  type="url"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (extractError) setExtractError(null);
                  }}
                  onPaste={(e) => {
                    const pasted = e.clipboardData.getData('text').trim();
                    if (
                      settings.autoExtractOnPaste &&
                      pasted &&
                      detectClientPlatform(pasted)
                    ) {
                      window.setTimeout(() => {
                        void runExtraction(pasted);
                      }, 0);
                    }
                  }}
                  placeholder="https://www.tiktok.com/...  o  instagram.com/reel/...  o  fb.watch/..."
                  aria-label="Enlace del video a descargar"
                  className="w-full py-2.5 pr-8 bg-transparent text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                />

                {urlInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setUrlInput('');
                      setExtractError(null);
                      inputRef.current?.focus();
                    }}
                    aria-label="Limpiar enlace"
                    className="absolute right-2 p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handlePasteFromClipboard()}
                  className="px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Pegar
                </button>
                <button
                  type="submit"
                  disabled={isExtracting}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-dm-teal-deep hover:bg-dm-teal-deep-hover dark:text-[#041f22] dark:bg-dm-teal dark:hover:bg-dm-teal-hover disabled:opacity-65 rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dm-teal"
                >
                  {isExtracting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Analizando...
                    </>
                  ) : (
                    'Obtener video'
                  )}
                </button>
              </div>
            </div>
          </form>

          {/* Supported Platforms Unboxed Metadata Line */}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <PlatformIcon platform="tiktok" className="w-3.5 h-3.5" />
              TikTok sin marca de agua + MP3
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <PlatformIcon platform="instagram" className="w-3.5 h-3.5" />
              Instagram Reels y Posts
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <PlatformIcon platform="facebook" className="w-3.5 h-3.5" />
              Facebook Watch y Reels HD
            </span>
          </div>

          {/* Extraction Error Banner */}
          {extractError && (
            <div
              role="alert"
              className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3.5 text-sm text-rose-800 dark:text-rose-200"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <span>{extractError.message}</span>
              </div>

              {extractError.requiresCookie && (
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="px-3 py-1.5 text-xs font-semibold text-rose-900 dark:text-white bg-white dark:bg-rose-900/50 border border-rose-200 dark:border-rose-700 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
                >
                  Abrir Ajustes
                </button>
              )}
            </div>
          )}

          {/* Loading Skeleton */}
          {isExtracting && !extractedMedia && (
            <div
              aria-hidden="true"
              className="mt-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111821] p-6 animate-pulse"
            >
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                <div className="md:col-span-5 h-56 rounded-lg bg-slate-200 dark:bg-slate-800" />
                <div className="md:col-span-7 space-y-4 py-2">
                  <div className="h-4 w-36 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-6 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-14 w-full rounded-lg bg-slate-100 dark:bg-slate-800/70" />
                  <div className="h-14 w-full rounded-lg bg-slate-100 dark:bg-slate-800/70" />
                </div>
              </div>
            </div>
          )}

          {/* Extracted Result */}
          {extractedMedia && (
            <MediaResultCard
              media={extractedMedia}
              onDownloadTriggered={recordDownloadInHistory}
              onDismiss={() => setExtractedMedia(null)}
            />
          )}
        </section>

        {/* Personal Download History */}
        <HistorySection
          items={history}
          redownloadingId={redownloadingId}
          onRedownload={(item) => void handleRedownload(item)}
          onDeleteItem={(id) =>
            setHistory((prev) => prev.filter((item) => item.id !== id))
          }
          onClearAll={() => setHistory([])}
          onFocusInput={focusCaptureInput}
        />
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800/90 py-6">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>DM Studio RRSS Downloader · Uso personal · Historial guardado localmente en tu navegador</span>
          <span>Sin rastreadores ni publicidad</span>
        </div>
      </footer>

      <SettingsModal
        isOpen={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onUpdate={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
      />
    </div>
  );
}
