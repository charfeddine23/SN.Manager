import { Globe, Menu, Moon, PanelLeftClose, Search, Sun } from 'lucide-react';
import { Language, ThemeMode, tr } from '../../types';

export function Header({
  lang,
  theme,
  title,
  desc,
  sidebarOpen,
  onToggleSidebar,
  onOpenCommand,
  onToggleLanguage,
  onToggleTheme,
}: {
  lang: Language;
  theme: ThemeMode;
  title: string;
  desc: string;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onOpenCommand: () => void;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
}) {
  return (
    <header className="no-print executive-header flex h-[3.65rem] shrink-0 items-center justify-between gap-3 px-4 lg:px-5">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="btn-ghost h-8 w-8 px-0"
          title={tr(lang, 'توسيع / طي القائمة', 'Toggle menu', 'Afficher / masquer le menu')}
          aria-label={tr(lang, 'توسيع / طي القائمة', 'Toggle menu', 'Afficher / masquer le menu')}
        >
          <PanelLeftClose
            className={`hidden h-4 w-4 transition-transform duration-200 lg:block ${
              sidebarOpen ? 'rtl:-scale-x-100' : 'rotate-180 rtl:scale-x-100'
            }`}
          />
          <Menu className="h-4 w-4 lg:hidden" />
        </button>

        <span
          className="hidden h-5 w-px sm:inline-block"
          style={{ backgroundColor: 'var(--office-border-strong)' }}
          aria-hidden="true"
        />

        <div className="min-w-0">
          <h1 className="truncate text-[1.02rem] font-bold leading-tight">{title}</h1>
          <p
            className="hidden truncate text-[0.76rem] font-medium md:block"
            style={{ color: 'var(--office-muted)' }}
          >
            {desc}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenCommand}
          className="header-control-group hidden h-8 items-center gap-2 rounded-lg px-2.5 text-[0.82rem] font-medium hover:border-[var(--office-accent)] sm:inline-flex"
          style={{ color: 'var(--office-secondary)' }}
          title={tr(
            lang,
            'بحث وأوامر سريعة (Ctrl+K)',
            'Quick Search & Commands (Ctrl+K)',
            'Recherche rapide (Ctrl+K)'
          )}
        >
          <Search className="accent-text h-3.5 w-3.5" />
          <span className="hidden lg:inline">
            {tr(lang, 'بحث سريع...', 'Quick search...', 'Recherche...')}
          </span>
          <kbd className="kbd-chip">Ctrl+K</kbd>
        </button>

        <div className="header-control-group flex h-8 items-center gap-0.5 rounded-lg p-0.5">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[0.78rem] font-semibold transition-colors hover:bg-[var(--office-surface-elevated)]"
            title={tr(
              lang,
              'تبديل اللغة (AR / FR / EN)',
              'Switch language (AR / FR / EN)',
              'Changer de langue (AR / FR / EN)'
            )}
            aria-label={tr(lang, 'تبديل اللغة', 'Switch language', 'Changer de langue')}
          >
            <Globe className="accent-text h-3.5 w-3.5" />
            <span className="font-latin uppercase">{lang}</span>
          </button>

          <span
            className="h-4 w-px"
            style={{ backgroundColor: 'var(--office-border)' }}
            aria-hidden="true"
          />

          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[var(--office-surface-elevated)]"
            style={{ color: theme === 'dark' ? '#f0b84d' : 'var(--office-secondary)' }}
            title={tr(lang, 'تبديل المظهر', 'Toggle theme', 'Changer de thème')}
            aria-label={tr(lang, 'تبديل المظهر', 'Toggle theme', 'Changer de thème')}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
