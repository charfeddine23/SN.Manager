import { CheckCircle2, Plus, Wrench } from 'lucide-react';
import { Asset, Language, MaintenanceLog, tr } from '../../types';
import { formatCurrency, formatNumber } from '../../utils/format';
import { MaintenanceStatusBadge } from '../ui/StatusBadge';

export function MaintenanceView({
  lang,
  assetsCount,
  assetById,
  allLogsCount,
  filteredLogs,
  openCount,
  resolvedCount,
  totalCost,
  filter,
  onFilterChange,
  onOpenTicket,
  onResolveTicket,
}: {
  lang: Language;
  assetsCount: number;
  assetById: Map<number, Asset>;
  allLogsCount: number;
  filteredLogs: MaintenanceLog[];
  openCount: number;
  resolvedCount: number;
  totalCost: number;
  filter: '' | 'مفتوح' | 'منجز';
  onFilterChange: (next: '' | 'مفتوح' | 'منجز') => void;
  onOpenTicket: () => void;
  onResolveTicket: (ticket: MaintenanceLog) => void;
}) {
  return (
    <div key="maintenance" className="page-transition flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3.5 lg:p-4">
      <div className="surface-card flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Unified Toolbar */}
        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b px-3.5 py-2.5"
          style={{ borderColor: 'var(--office-border)', backgroundColor: 'var(--office-chrome)' }}
        >
          <div className="flex flex-wrap items-center gap-3">
            {/* Segmented Filter Control */}
            <div
              className="inline-flex items-center gap-0.5 rounded-lg border p-0.5"
              style={{
                borderColor: 'var(--office-border)',
                backgroundColor: 'var(--office-bg)',
              }}
            >
              {(
                [
                  { key: '', label: tr(lang, 'الكل', 'All', 'Tous'), count: allLogsCount },
                  { key: 'مفتوح', label: tr(lang, 'مفتوحة', 'Open', 'Ouverts'), count: openCount },
                  { key: 'منجز', label: tr(lang, 'منجزة', 'Resolved', 'Résolus'), count: resolvedCount },
                ] as const
              ).map((opt) => {
                const active = filter === opt.key;
                return (
                  <button
                    key={opt.key || 'all'}
                    type="button"
                    onClick={() => onFilterChange(opt.key)}
                    className={`font-mono-tabular inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-[0.78rem] font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[var(--office-surface-elevated)] text-[var(--office-text)] shadow-xs'
                        : 'text-[var(--office-muted)] hover:text-[var(--office-text)]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="opacity-75">({formatNumber(opt.count, lang)})</span>
                  </button>
                );
              })}
            </div>

            <span className="text-[0.8rem] font-medium" style={{ color: 'var(--office-muted)' }}>
              {tr(lang, 'إجمالي التكاليف:', 'Total cost:', 'Coût total :')}{' '}
              <strong className="font-mono-tabular" style={{ color: 'var(--office-text)' }}>
                {formatCurrency(totalCost, lang, 2)}
              </strong>
            </span>
          </div>

          <button
            type="button"
            disabled={assetsCount === 0}
            onClick={onOpenTicket}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" />
            <span>{tr(lang, 'فتح تذكرة صيانة', 'Open Ticket', 'Ouvrir un ticket')}</span>
          </button>
        </div>

        {/* Table */}
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="data-grid">
            <thead>
              <tr>
                <th className="w-14 text-center">#</th>
                <th className="text-start">{tr(lang, 'الرقم التسلسلي', 'Serial', 'N° de série')}</th>
                <th className="text-center">{tr(lang, 'التاريخ', 'Date', 'Date')}</th>
                <th className="text-start">{tr(lang, 'وصف العطل', 'Issue', 'Panne')}</th>
                <th className="text-start">{tr(lang, 'الإجراء', 'Action', 'Intervention')}</th>
                <th className="text-center">{tr(lang, 'التكلفة', 'Cost', 'Coût')}</th>
                <th className="text-center">{tr(lang, 'الحالة', 'Status', 'Statut')}</th>
                <th className="w-32 text-center">{tr(lang, 'إجراء', 'Resolve', 'Clôturer')}</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center">
                    <div className="mx-auto flex max-w-md flex-col items-center gap-3">
                      <div className="empty-icon-frame h-12 w-12">
                        <Wrench className="h-6 w-6" />
                      </div>
                      <div className="text-[0.95rem] font-bold">
                        {tr(lang, 'لا توجد تذاكر صيانة في هذا التصنيف.', 'No maintenance tickets.', 'Aucun ticket de maintenance.')}
                      </div>
                      <p className="text-[0.84rem]" style={{ color: 'var(--office-muted)' }}>
                        {tr(
                          lang,
                          'كل الأجهزة بحالة جيدة أو يمكنك فتح تذكرة صيانة جديدة.',
                          'All devices look healthy, or open a new maintenance ticket anytime.',
                          'Tous les équipements fonctionnent bien ou ouvrez un nouveau ticket.'
                        )}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredLogs.map((m) => {
                  const assetRef = assetById.get(m.asset_id);
                  const serial = m.serial_number || assetRef?.serial_number || `#${m.asset_id}`;
                  return (
                    <tr key={m.id}>
                      <td className="font-mono-tabular text-center text-[0.8rem]" style={{ color: 'var(--office-muted)' }}>
                        {m.id}
                      </td>
                      <td dir="ltr" className="font-latin text-start font-semibold whitespace-nowrap">
                        {serial}
                      </td>
                      <td dir="ltr" className="font-mono-tabular text-center whitespace-nowrap" style={{ color: 'var(--office-secondary)' }}>
                        {m.issue_date}
                      </td>
                      <td>
                        <div className="max-w-[20rem] truncate" title={m.description}>
                          {m.description}
                        </div>
                      </td>
                      <td style={{ color: 'var(--office-secondary)' }}>
                        <div className="max-w-[18rem] truncate" title={m.action_taken}>
                          {m.action_taken || '—'}
                        </div>
                      </td>
                      <td className="font-mono-tabular text-center font-semibold whitespace-nowrap">
                        {formatCurrency(m.cost, lang, 2)}
                      </td>
                      <td className="text-center whitespace-nowrap">
                        <MaintenanceStatusBadge status={m.status} lang={lang} />
                      </td>
                      <td className="text-center">
                        {m.status === 'مفتوح' ? (
                          <button
                            type="button"
                            onClick={() => onResolveTicket(m)}
                            className="btn-primary h-7 px-3 text-[0.78rem]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{tr(lang, 'إنجاز', 'Resolve', 'Clôturer')}</span>
                          </button>
                        ) : (
                          <span style={{ color: 'var(--office-muted)' }}>—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
