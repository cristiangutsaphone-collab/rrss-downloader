import { Moon, Sun } from 'lucide-react';

interface TopBarProps {
  activeSection: 'downloader' | 'history';
  historyCount: number;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigate: (section: 'downloader' | 'history') => void;
  onOpenSettings: () => void;
  onPasteAction: () => void;
}

export function TopBar({
  activeSection,
  historyCount,
  theme,
  onToggleTheme,
  onNavigate,
  onOpenSettings,
  onPasteAction,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#0b1015]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 sm:gap-8 px-4 py-3 sm:px-6">
        <a
          href="#descargador"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('downloader');
          }}
          aria-label="DM Studio RRSS Downloader"
          className="inline-flex items-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dm-teal rounded"
        >
          <img
            src="/logo-dmstudio-light.svg"
            alt="DM Studio RRSS Downloader"
            className="h-7 sm:h-8 w-auto block dark:hidden"
          />
          <img
            src="/logo-dmstudio-dark.svg"
            alt="DM Studio RRSS Downloader"
            className="h-7 sm:h-8 w-auto hidden dark:block"
          />
        </a>

        <nav
          aria-label="Navegación principal"
          className="flex items-center gap-4 sm:gap-6 text-sm font-medium"
        >
          <a
            href="#descargador"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('downloader');
            }}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
              activeSection === 'downloader'
                ? 'border-dm-teal-deep dark:border-dm-teal text-slate-900 dark:text-white'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Descargador
          </a>
          <a
            href="#historial"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('history');
            }}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 tabular-nums ${
              activeSection === 'history'
                ? 'border-dm-teal-deep dark:border-dm-teal text-slate-900 dark:text-white'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Historial ({historyCount})
          </a>
          <button
            type="button"
            onClick={onOpenSettings}
            className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer"
          >
            Ajustes
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              theme === 'dark'
                ? 'Cambiar a modo claro'
                : 'Cambiar a modo oscuro'
            }
            title={
              theme === 'dark'
                ? 'Cambiar a modo claro'
                : 'Cambiar a modo oscuro'
            }
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dm-teal"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-dm-teal" />
            ) : (
              <Moon className="w-4 h-4 text-slate-700" />
            )}
          </button>

          <button
            type="button"
            onClick={onPasteAction}
            className="hidden sm:inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-dm-teal-deep hover:bg-dm-teal-deep-hover dark:text-[#041f22] dark:bg-dm-teal dark:hover:bg-dm-teal-hover rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dm-teal focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0b1015]"
          >
            Pegar enlace
          </button>
        </div>
      </div>
    </header>
  );
}
