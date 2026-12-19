import { Moon, Sun, X } from 'lucide-react';
import type { QualityTier, UserSettings } from '../types/media';

interface SettingsModalProps {
  isOpen: boolean;
  settings: UserSettings;
  onClose: () => void;
  onUpdate: (patch: Partial<UserSettings>) => void;
}

export function SettingsModal({
  isOpen,
  settings,
  onClose,
  onUpdate,
}: SettingsModalProps) {
  if (!isOpen) return null;

  const qualityOptions: { value: QualityTier; label: string }[] = [
    { value: 'hd', label: 'Máxima calidad (HD)' },
    { value: 'sd', label: 'Estándar (SD)' },
    { value: 'audio', label: 'Solo Audio (MP3)' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111821] shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2
            id="settings-title"
            className="font-display text-base font-semibold text-slate-900 dark:text-white"
          >
            Ajustes personales
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ajustes"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Theme */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                Apariencia
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Alterna entre modo claro y oscuro
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => onUpdate({ theme: 'light' })}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  settings.theme === 'light'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                Claro
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ theme: 'dark' })}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  settings.theme === 'dark'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                Oscuro
              </button>
            </div>
          </div>

          {/* Auto-extract on paste */}
          <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                Analizar automáticamente al pegar
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Extrae los formatos al instante cuando pegas una URL válida
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autoExtractOnPaste}
              onClick={() =>
                onUpdate({ autoExtractOnPaste: !settings.autoExtractOnPaste })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dm-teal ${
                settings.autoExtractOnPaste
                  ? 'bg-dm-teal-deep dark:bg-dm-teal'
                  : 'bg-slate-200 dark:bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                  settings.autoExtractOnPaste ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Preferred quality */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <label
              htmlFor="preferred-quality"
              className="block text-sm font-medium text-slate-900 dark:text-white"
            >
              Calidad prioritaria al re-descargar
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Se usará automáticamente al repetir una descarga desde el historial
            </p>
            <select
              id="preferred-quality"
              value={settings.preferredQuality}
              onChange={(e) =>
                onUpdate({ preferredQuality: e.target.value as QualityTier })
              }
              className="mt-2.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-dm-teal"
            >
              {qualityOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Optional Instagram sessionid */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <label
              htmlFor="ig-sessionid"
              className="block text-sm font-medium text-slate-900 dark:text-white"
            >
              Cookie opcional de Instagram (sessionid)
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              Solo necesaria si Instagram bloquea temporalmente la descarga anónima. Se guarda únicamente en este navegador.
            </p>
            <input
              id="ig-sessionid"
              type="password"
              value={settings.instagramSessionId}
              onChange={(e) => onUpdate({ instagramSessionId: e.target.value })}
              placeholder="Pega aquí el valor de sessionid (opcional)"
              autoComplete="off"
              className="mt-2.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-dm-teal"
            />
          </div>
        </div>

        <div className="flex justify-end px-6 py-4 bg-slate-50 dark:bg-[#0b1015]/80 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-white bg-dm-teal-deep hover:bg-dm-teal-deep-hover dark:text-[#041f22] dark:bg-dm-teal dark:hover:bg-dm-teal-hover rounded-lg transition-colors cursor-pointer"
          >
            Guardar y cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
