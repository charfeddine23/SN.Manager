import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Rows2,
  Rows3,
} from 'lucide-react';
import { Language, tr } from '../../types';
import { RowDensity, formatNumber } from '../../utils/format';

export function PaginationBar({
  lang,
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  density,
  onDensityChange,
}: {
  lang: Language;
  totalItems: number;
  page: number;
  pageSize: number; // 0 means "All"
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
  density: RowDensity;
  onDensityChange: (next: RowDensity) => void;
}) {
  const isAll = pageSize <= 0;
  const totalPages = isAll ? 1 : Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = totalItems === 0 ? 0 : isAll ? 1 : (safePage - 1) * pageSize + 1;
  const end = totalItems === 0 ? 0 : isAll ? totalItems : Math.min(totalItems, safePage * pageSize);

  return (
    <div
      className="no-print flex shrink-0 flex-wrap items-center justify-between gap-3 border-t px-3.5 py-2 text-xs"
      style={{
        borderColor: 'var(--office-border)',
        backgroundColor: 'var(--office-chrome)',
        color: 'var(--office-secondary)',
      }}
    >
      {/* Range Info + Density Toggle */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-mono-tabular font-medium">
          {tr(
            lang,
            `عرض ${formatNumber(start, lang)}–${formatNumber(end, lang)} من ${formatNumber(totalItems, lang)}`,
            `Showing ${formatNumber(start, lang)}–${formatNumber(end, lang)} of ${formatNumber(totalItems, lang)}`,
            `${formatNumber(start, lang)}–${formatNumber(end, lang)} sur ${formatNumber(totalItems, lang)}`
          )}
        </span>

        <span
          className="hidden h-4 w-px sm:inline-block"
          style={{ backgroundColor: 'var(--office-border-strong)' }}
          aria-hidden="true"
        />

        <div
          className="inline-flex items-center rounded-md border p-0.5"
          style={{
            borderColor: 'var(--office-border)',
            backgroundColor: 'var(--office-surface)',
          }}
          role="group"
          aria-label={tr(lang, 'كثافة الصفوف', 'Row density', 'Densité')}
        >
          <button
            type="button"
            onClick={() => onDensityChange('comfortable')}
            title={tr(lang, 'عرض مريح', 'Comfortable density', 'Confortable')}
            className={`inline-flex h-6 items-center gap-1 rounded px-2 text-[0.76rem] font-semibold transition-colors ${
              density === 'comfortable'
                ? 'accent-soft-bg accent-text'
                : 'hover:bg-[var(--office-row-hover)]'
            }`}
          >
            <Rows2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{tr(lang, 'مريح', 'Comfortable', 'Confort')}</span>
          </button>
          <button
            type="button"
            onClick={() => onDensityChange('compact')}
            title={tr(lang, 'عرض مضغوط', 'Compact density', 'Compact')}
            className={`inline-flex h-6 items-center gap-1 rounded px-2 text-[0.76rem] font-semibold transition-colors ${
              density === 'compact'
                ? 'accent-soft-bg accent-text'
                : 'hover:bg-[var(--office-row-hover)]'
            }`}
          >
            <Rows3 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{tr(lang, 'مضغوط', 'Compact', 'Compact')}</span>
          </button>
        </div>
      </div>

      {/* Page Size + Navigation */}
      <div className="flex items-center gap-2.5">
        <label className="flex items-center gap-1.5 font-medium">
          <span style={{ color: 'var(--office-muted)' }}>
            {tr(lang, 'صفوف/صفحة', 'Rows', 'Lignes')}
          </span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="input-field h-7 px-2 text-xs font-semibold"
          >
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
            <option value={0}>{tr(lang, 'الكل', 'All', 'Tout')}</option>
          </select>
        </label>

        {!isAll && totalPages > 1 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => onPageChange(1)}
              className="btn-ghost h-7 w-7 px-0"
              aria-label={tr(lang, 'الصفحة الأولى', 'First page', 'Première page')}
            >
              <ChevronsLeft className="h-4 w-4 rtl:-scale-x-100" />
            </button>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => onPageChange(safePage - 1)}
              className="btn-ghost h-7 w-7 px-0"
              aria-label={tr(lang, 'الصفحة السابقة', 'Previous page', 'Page précédente')}
            >
              <ChevronLeft className="h-4 w-4 rtl:-scale-x-100" />
            </button>
            <span className="font-mono-tabular min-w-[3.75rem] px-1.5 text-center font-semibold">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => onPageChange(safePage + 1)}
              className="btn-ghost h-7 w-7 px-0"
              aria-label={tr(lang, 'الصفحة التالية', 'Next page', 'Page suivante')}
            >
              <ChevronRight className="h-4 w-4 rtl:-scale-x-100" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => onPageChange(totalPages)}
              className="btn-ghost h-7 w-7 px-0"
              aria-label={tr(lang, 'الصفحة الأخيرة', 'Last page', 'Dernière page')}
            >
              <ChevronsRight className="h-4 w-4 rtl:-scale-x-100" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
