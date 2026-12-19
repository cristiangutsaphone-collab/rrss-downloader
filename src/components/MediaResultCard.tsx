import { useState } from 'react';
import { Check, Download, ExternalLink, Film, Play, X } from 'lucide-react';
import type { ExtractedMedia, MediaFormat } from '../types/media';
import { formatBytes, formatDuration, isSafeHttpUrl } from '../utils/formatters';
import { getPlatformLabel, PlatformIcon } from './PlatformIcon';

interface MediaResultCardProps {
  media: ExtractedMedia;
  onDownloadTriggered: (media: ExtractedMedia, format: MediaFormat) => void;
  onDismiss: () => void;
}

export function MediaResultCard({
  media,
  onDownloadTriggered,
  onDismiss,
}: MediaResultCardProps) {
  const [imgError, setImgError] = useState(false);
  const [showVideoPreview, setShowVideoPreview] = useState(false);
  const [downloadedId, setDownloadedId] = useState<string | null>(null);

  const previewFormat =
    media.formats.find((f) => f.ext === 'mp4') || media.formats[0];
  const durationLabel = formatDuration(media.durationSec);

  const handleDownload = (format: MediaFormat) => {
    const link = document.createElement('a');
    link.href = format.downloadUrl;
    link.download = '';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setDownloadedId(format.id);
    onDownloadTriggered(media, format);
    window.setTimeout(() => {
      setDownloadedId((prev) => (prev === format.id ? null : prev));
    }, 3000);
  };

  return (
    <section
      aria-label="Resultado del video extraído"
      className="mt-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111821] overflow-hidden"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
        {/* Media Preview Column */}
        <div className="md:col-span-5 relative bg-slate-950 flex items-center justify-center min-h-[240px] md:min-h-[300px]">
          {showVideoPreview && previewFormat ? (
            <div className="relative w-full h-full flex items-center justify-center bg-black">
              <video
                src={`${previewFormat.downloadUrl}&preview=1`}
                controls
                autoPlay
                playsInline
                className="w-full max-h-[380px] object-contain"
              />
              <button
                type="button"
                onClick={() => setShowVideoPreview(false)}
                aria-label="Cerrar vista previa"
                className="absolute top-3 right-3 inline-flex items-center justify-center w-8 h-8 rounded-lg bg-black/75 text-white hover:bg-black transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <>
              {media.thumbnailUrl && !imgError ? (
                <img
                  src={media.thumbnailUrl}
                  alt={`Miniatura de ${media.title}`}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full max-h-[360px] object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[240px] flex flex-col items-center justify-center gap-3 p-6 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 text-slate-300">
                  <PlatformIcon platform={media.platform} className="w-9 h-9 text-slate-400" />
                  <p className="text-xs text-slate-400 text-center max-w-[20ch] line-clamp-2">
                    {media.title}
                  </p>
                </div>
              )}

              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-3">
                {previewFormat && previewFormat.ext === 'mp4' ? (
                  <button
                    type="button"
                    onClick={() => setShowVideoPreview(true)}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/95 text-slate-900 text-xs font-semibold hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Vista previa
                  </button>
                ) : (
                  <span />
                )}

                {durationLabel && (
                  <span className="font-mono text-xs font-medium text-white tabular-nums">
                    {durationLabel}
                  </span>
                )}
              </div>
            </>
          )}
        </div>

        {/* Details & Download Options Column */}
        <div className="md:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                  <PlatformIcon platform={media.platform} className="w-3.5 h-3.5" />
                  {getPlatformLabel(media.platform)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[220px]">{media.author}</span>
                {durationLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{durationLabel}</span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={onDismiss}
                aria-label="Cerrar resultado"
                className="p-1.5 -mr-1.5 -mt-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <h2
              className="mt-2 font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-white leading-snug line-clamp-2"
              style={{ textWrap: 'balance' }}
            >
              {media.title}
            </h2>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Formatos disponibles
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              {media.formats.map((format, index) => {
                const isPrimary = index === 0;
                const isDone = downloadedId === format.id;
                const sizeText = formatBytes(format.sizeBytes);

                return (
                  <div
                    key={format.id}
                    className="flex items-center justify-between gap-4 px-4 py-3 bg-slate-50/50 dark:bg-slate-900/60"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {format.label}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        <span>{format.ext.toUpperCase()}</span>
                        {format.resolution && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{format.resolution}</span>
                          </>
                        )}
                        {sizeText && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{sizeText}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDownload(format)}
                      className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dm-teal ${
                        isDone
                          ? 'bg-emerald-600 text-white'
                          : isPrimary
                            ? 'bg-dm-teal-deep hover:bg-dm-teal-deep-hover text-white dark:bg-dm-teal dark:hover:bg-dm-teal-hover dark:text-[#041f22]'
                            : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {isDone ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Descargando
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          Descargar
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Film className="w-3.5 h-3.5" />
              Descarga directa sin redirecciones ni publicidad
            </span>

            {isSafeHttpUrl(media.sourceUrl) && (
              <a
                href={media.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-dm-teal-deep dark:hover:text-dm-teal whitespace-nowrap shrink-0"
              >
                Ver original
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
