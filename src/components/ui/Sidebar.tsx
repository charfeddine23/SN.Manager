import React from 'react';
import { X } from 'lucide-react';
import { Language, RouteKey, tr } from '../../types';

export interface NavTab {
  key: RouteKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  count?: number;
}

export function Sidebar({
  lang,
  route,
  open,
  navTabs,
  onSelectRoute,
  onCloseMobile,
}: {
  lang: Language;
  route: RouteKey;
  open: boolean;
  navTabs: NavTab[];
  onSelectRoute: (key: RouteKey) => void;
  onCloseMobile: () => void;
}) {
  const isAr = lang === 'ar';
  return (
    <>
      {/* Mobile Backdrop */}
      <div
        className={`no-print drawer-backdrop fixed inset-0 z-30 bg-slate-950/45 lg:hidden ${
          open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={onCloseMobile}
      />

      <aside
        aria-label={tr(lang, 'القائمة الرئيسية', 'Main Navigation', 'Navigation principale')}
        className={`no-print executive-sidebar sidebar-smooth fixed inset-y-0 start-0 z-40 flex shrink-0 flex-col overflow-hidden lg:static lg:translate-x-0 ${
          open
            ? 'w-[14.75rem] translate-x-0'
            : isAr
              ? 'w-[14.75rem] translate-x-full lg:w-[4.15rem] lg:translate-x-0'
              : 'w-[14.75rem] -translate-x-full lg:w-[4.15rem] lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div
          className={`executive-sidebar-divider flex h-[3.65rem] shrink-0 items-center border-b ${
            open ? 'justify-between px-4' : 'justify-between px-4 lg:justify-center lg:px-0'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src="./assets/s_manager_icon.png"
              alt="S Manager"
              title="S Manager"
              className="h-8 w-8 shrink-0 object-contain"
            />
            {open && (
              <div className="min-w-0">
                <div className="font-latin truncate text-[0.98rem] font-bold leading-tight tracking-tight text-white">
                  S Manager
                </div>
                <div
                  className="truncate text-[0.72rem] font-medium"
                  style={{ color: 'var(--office-sidebar-muted)' }}
                >
                  {tr(lang, 'إدارة عتاد الإعلام الآلي', 'IT Asset Suite', 'Gestion du parc IT')}
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={tr(lang, 'إغلاق القائمة', 'Close menu', 'Fermer le menu')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-x-hidden overflow-y-auto px-2.5 py-3.5">
          {open && (
            <div
              className="mb-2 px-2.5 text-[0.72rem] font-semibold"
              style={{ color: 'var(--office-sidebar-muted)' }}
            >
              {tr(lang, 'القائمة', 'Menu', 'Menu')}
            </div>
          )}
          <div className="space-y-1">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const active = route === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  data-active={active ? 'true' : 'false'}
                  title={!open ? tab.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    onSelectRoute(tab.key);
                    if (window.innerWidth < 1024) onCloseMobile();
                  }}
                  className={`sidebar-nav-item flex h-[2.5rem] w-full items-center rounded-lg text-start text-[0.88rem] ${
                    open
                      ? 'justify-between gap-2.5 px-3'
                      : 'justify-between gap-2.5 px-3 lg:justify-center lg:gap-0 lg:px-0'
                  } ${active ? 'font-semibold' : 'font-medium'}`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-[1.08rem] w-[1.08rem] shrink-0 ${
                        active ? 'text-[var(--office-sidebar-active-bar)]' : 'opacity-85'
                      }`}
                    />
                    <span className={`truncate whitespace-nowrap ${open ? '' : 'lg:hidden'}`}>
                      {tab.label}
                    </span>
                  </span>
                  {typeof tab.count === 'number' && open && (
                    <span className="sidebar-count-badge font-mono-tabular inline-flex min-w-[1.5rem] shrink-0 items-center justify-center rounded-md px-1.5 py-0.5 text-[0.72rem] font-semibold">
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </aside>
    </>
  );
}
