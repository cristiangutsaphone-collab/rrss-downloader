import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  History,
  Loader2,
  Search,
  Trash2,
} from 'lucide-react';
import type { DownloadHistoryItem, Platform } from '../types/media';
import {
  formatBytes,
  formatHistoryDate,
  isSafeHttpUrl,
} from '../utils/formatters';
import { getPlatformLabel, PlatformIcon } from './PlatformIcon';

interface HistorySectionProps {
  items: DownloadHistoryItem[];
  redownloadingId: string | null;
  onRedownload: (item: DownloadHistoryItem) => void;
  onDeleteItem: (id: string) => void;
  onClearAll: () => void;
  onFocusInput: () => void;
}

function HistoryThumb({ item }: { item: DownloadHistoryItem }) {
  const [failed, setFailed] = useState(false);

  if (!item.thumbnailUrl || failed) {
    return (
      <div className="w-12 h-12 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 text-slate-500 dark:text-slate-400">
        <PlatformIcon platform={item.platform} className="w-5 h-5" />
      </div>
    );
  }

  return (
    <img
      src={item.thumbnailUrl}
      alt={`Miniatura de ${item.title}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-12 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-800 shrink-0 bg-slate-100 dark:bg-slate-800"
    />
  );
}

export function HistorySection({
  items,
  redownloadingId,
  onRedownload,
  onDeleteItem,
  onClearAll,
  onFocusInput,
}: HistorySectionProps) {
  const [query, setQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<'all' | Platform>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const counts = useMemo(() => {
    let tiktok = 0;
    let instagram = 0;
    let facebook = 0;
    for (const item of items) {
      if (item.platform === 'tiktok') tiktok++;
      else if (item.platform === 'instagram') instagram++;
      else if (item.platform === 'facebook') facebook++;
    }
    return { total: items.length, tiktok, instagram, facebook };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (platformFilter !== 'all' && item.platform !== platformFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.author.toLowerCase().includes(q) ||
        item.sourceUrl.toLowerCase().includes(q)
      );
    });
  }, [items, platformFilter, query]);

  const handleCopyUrl = async (item: DownloadHistoryItem) => {
    try {
      await navigator.clipboard.writeText(item.sourceUrl);
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === item.id ? null : prev));
      }, 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(items, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dmstudio_rrss_historial_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const filterButtons: { id: 'all' | Platform; label: string }[] = [
    { id: 'all', label: 'Todos' },
    { id: 'tiktok', label: 'TikTok' },
    { id: 'instagram', label: 'Instagram' },
    { id: 'facebook', label: 'Facebook' },
  ];

  return (
    <section
      id="historial"
      aria-labelledby="history-heading"
      className="mt-12 pt-8 border-t border-slate-200 dark:border-slate-800"
    >
      {/* Header & Summary */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2
            id="history-heading"
            className="font-display text-xl font-semibold text-slate-900 dark:text-white"
          >
            Historial de descargas
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>{counts.total} guardados</span>
            <span aria-hidden="true">·</span>
            <span>TikTok: {counts.tiktok}</span>
            <span aria-hidden="true">·</span>
            <span>Instagram: {counts.instagram}</span>
            <span aria-hidden="true">·</span>
            <span>Facebook: {counts.facebook}</span>
          </div>
        </div>

        {items.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportJson}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Exportar JSON
            </button>

            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Vaciar historial
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Controls Bar */}
      {items.length > 0 && (
        <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por título, creador o enlace..."
              aria-label="Buscar en el historial"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111821] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-dm-teal"
            />
          </div>

          <div
            role="group"
            aria-label="Filtrar por plataforma"
            className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto"
          >
            {filterButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setPlatformFilter(btn.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  platformFilter === btn.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* List / Empty States */}
      {items.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/40 px-6 py-12 text-center">
          <History className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
            Tu historial está vacío
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Cada video o audio que descargues desde TikTok, Instagram o Facebook aparecerá aquí automáticamente para que puedas consultarlo o volver a bajarlo.
          </p>
          <button
            type="button"
            onClick={onFocusInput}
            className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-dm-teal-deep hover:bg-dm-teal-deep-hover dark:text-[#041f22] dark:bg-dm-teal dark:hover:bg-dm-teal-hover rounded-lg transition-colors cursor-pointer"
          >
            Pegar primer enlace
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="mt-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-10 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            No se encontraron descargas con esos filtros.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setPlatformFilter('all');
            }}
            className="mt-3 px-3.5 py-1.5 text-xs font-medium text-dm-teal-deep dark:text-dm-teal hover:underline cursor-pointer"
          >
            Limpiar filtros
          </button>
        </div>
      ) : (
        <div className="mt-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111821] divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {filteredItems.map((item) => {
            const isBusy = redownloadingId === item.id;
            const isCopied = copiedId === item.id;
            const sizeText = formatBytes(item.sizeBytes);

            return (
              <div
                key={item.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-4 py-3.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <HistoryThumb item={item} />

                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {item.title}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-medium">
                        <PlatformIcon platform={item.platform} className="w-3 h-3" />
                        {getPlatformLabel(item.platform)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-[140px]">{item.author}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {item.ext.toUpperCase()}
                      </span>
                      {sizeText && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{sizeText}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatHistoryDate(item.downloadedAt)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onRedownload(item)}
                    title="Volver a descargar"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    {isBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    {isBusy ? 'Preparando...' : 'Descargar'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyUrl(item)}
                    aria-label="Copiar enlace original"
                    title="Copiar enlace original"
                    className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                  >
                    {isCopied ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>

                  {isSafeHttpUrl(item.sourceUrl) && (
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Abrir publicación original"
                      title="Abrir publicación original"
                      className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    aria-label="Eliminar del historial"
                    title="Eliminar del historial"
                    className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
