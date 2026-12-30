import React from 'react';
import { Building2, Plus, Table2, Users, Wrench } from 'lucide-react';
import { Asset, Language, MaintenanceLog, RouteKey, formatDeviceType, formatStatus, tr } from '../../types';
import { formatCurrency, formatNumber } from '../../utils/format';
import { AnimatedCounter, DonutStatusChart } from '../WorldClassUI';
import { AssetStatusBadge, MaintenanceStatusBadge } from '../ui/StatusBadge';

export function DashboardView({
  lang,
  kpis,
  beneficiariesCount,
  suppliersCount,
  openMaintCount,
  totalMaintCost,
  categoryCounts,
  maxCategoryCount,
  topSuppliers,
  topBeneficiaries,
  recentAssets,
  recentMaint,
  onNavigate,
  onAddAsset,
  onFilterAssets,
  onInspectAsset,
}: {
  lang: Language;
  kpis: { total: number; assigned: number; inStock: number; maint: number; retired: number };
  beneficiariesCount: number;
  suppliersCount: number;
  openMaintCount: number;
  totalMaintCost: number;
  categoryCounts: [string, number][];
  maxCategoryCount: number;
  topSuppliers: [string, number][];
  topBeneficiaries: [string, number][];
  recentAssets: Asset[];
  recentMaint: MaintenanceLog[];
  onNavigate: (r: RouteKey) => void;
  onAddAsset: () => void;
  onFilterAssets: (opts: {
    deviceType?: string;
    beneficiary?: string;
    supplier?: string;
    status?: string;
  }) => void;
  onInspectAsset: (assetId: number) => void;
}) {
  const kpiCards = [
    {
      label: tr(lang, 'إجمالي العتاد', 'Total Assets', 'Total matériel'),
      value: kpis.total,
      sub: tr(lang, 'جميع الأجهزة المسجلة', 'All registered hardware', 'Tous les équipements'),
      color: 'var(--office-accent)',
      onClick: () => onFilterAssets({}),
    },
    {
      label: formatStatus('قيد الاستغلال', lang),
      value: kpis.assigned,
      sub:
        kpis.total > 0
          ? `${Math.round((kpis.assigned / kpis.total) * 100)}% ${tr(lang, 'من الإجمالي', 'of total', 'du total')}`
          : '0%',
      color: 'var(--status-assigned)',
      onClick: () => onFilterAssets({ status: 'قيد الاستغلال' }),
    },
    {
      label: formatStatus('في المخزن', lang),
      value: kpis.inStock,
      sub:
        kpis.total > 0
          ? `${Math.round((kpis.inStock / kpis.total) * 100)}% ${tr(lang, 'جاهز للتخصيص', 'ready to deploy', 'disponibles')}`
          : '0%',
      color: 'var(--status-stock)',
      onClick: () => onFilterAssets({ status: 'في المخزن' }),
    },
    {
      label: formatStatus('قيد الصيانة', lang),
      value: kpis.maint,
      sub: `${formatNumber(openMaintCount, lang)} ${tr(lang, 'تذكرة مفتوحة', 'open tickets', 'tickets ouverts')}`,
      color: 'var(--status-maint)',
      onClick: () => onFilterAssets({ status: 'قيد الصيانة' }),
    },
  ];

  return (
    <div key="dashboard" className="page-transition min-h-0 flex-1 overflow-y-auto p-4 lg:p-5">
      <div className="mx-auto max-w-6xl space-y-4">
        {/* Compact Quick Action Strip (no duplicated subtitle!) */}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={() => onNavigate('assets')} className="btn-secondary">
            <Table2 className="h-3.5 w-3.5" />
            <span>{tr(lang, 'جدول العتاد', 'Assets Table', 'Tableau matériel')}</span>
          </button>
          <button type="button" onClick={onAddAsset} className="btn-primary">
            <Plus className="h-4 w-4" />
            <span>{tr(lang, 'إضافة جهاز', 'Add Asset', 'Ajouter')}</span>
          </button>
        </div>

        {/* 4 Clean KPI Cards */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          {kpiCards.map((stat) => (
            <button
              key={stat.label}
              type="button"
              onClick={stat.onClick}
              style={{ '--kpi-accent': stat.color } as React.CSSProperties}
              className="surface-card kpi-card p-4 text-start"
            >
              <div className="text-[0.8rem] font-semibold" style={{ color: 'var(--office-muted)' }}>
                {stat.label}
              </div>
              <div className="font-mono-tabular mt-1.5 text-3xl font-bold" style={{ color: stat.color }}>
                <AnimatedCounter value={stat.value} />
              </div>
              <div className="mt-1 text-[0.78rem]" style={{ color: 'var(--office-muted)' }}>
                {stat.sub}
              </div>
            </button>
          ))}
        </div>

        {/* Analytics Row */}
        <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
          {/* Categories */}
          <section className="surface-card flex flex-col p-5 lg:col-span-7">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <h2 className="text-[0.95rem] font-bold">
                {tr(lang, 'التوزيع حسب الصنف', 'Distribution by Category', 'Répartition par catégorie')}
              </h2>
              <span className="text-[0.75rem]" style={{ color: 'var(--office-muted)' }}>
                {tr(lang, 'اضغط للتصفية', 'Click to filter', 'Cliquer pour filtrer')}
              </span>
            </div>
            <div className="space-y-2.5">
              {categoryCounts.map(([dt, count], idx) => {
                const pct = kpis.total > 0 ? Math.round((count / kpis.total) * 100) : 0;
                const barWidth = count > 0 ? Math.max(4, Math.round((count / maxCategoryCount) * 100)) : 0;
                return (
                  <button
                    key={dt}
                    type="button"
                    onClick={() => onFilterAssets({ deviceType: dt })}
                    className="block w-full rounded-md px-2 py-1 text-start transition-colors hover:bg-[var(--office-row-hover)]"
                  >
                    <div className="mb-1 flex items-center justify-between text-[0.82rem]">
                      <span className="font-semibold">{formatDeviceType(dt, lang)}</span>
                      <span className="font-mono-tabular" style={{ color: 'var(--office-muted)' }}>
                        <strong style={{ color: 'var(--office-text)' }}>{formatNumber(count, lang)}</strong> · {pct}%
                      </span>
                    </div>
                    <div
                      className="h-2 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: 'var(--office-gridline)' }}
                    >
                      <div
                        className="bar-grow h-full rounded-full"
                        style={{
                          width: `${barWidth}%`,
                          backgroundColor: 'var(--office-accent)',
                          animationDelay: `${idx * 35}ms`,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Status Donut */}
          <section className="surface-card flex flex-col justify-between p-5 lg:col-span-5">
            <h2 className="mb-4 text-[0.95rem] font-bold">
              {tr(lang, 'توزيع الحالات', 'Status Breakdown', 'État du parc')}
            </h2>
            <DonutStatusChart
              lang={lang}
              assigned={kpis.assigned}
              inStock={kpis.inStock}
              maint={kpis.maint}
              retired={kpis.retired}
              onSelectStatus={(st) => onFilterAssets({ status: st })}
            />
            <div
              className="mt-4 grid grid-cols-2 gap-2.5 border-t pt-3.5"
              style={{ borderColor: 'var(--office-gridline)' }}
            >
              <div className="rounded-lg p-2.5" style={{ backgroundColor: 'var(--office-chrome)' }}>
                <div className="text-[0.74rem] font-semibold" style={{ color: 'var(--office-muted)' }}>
                  {tr(lang, 'المستفيدون / المزودون', 'People / Vendors', 'Bénéficiaires / Fourn.')}
                </div>
                <div className="font-mono-tabular mt-0.5 text-[0.98rem] font-bold">
                  {formatNumber(beneficiariesCount, lang)} / {formatNumber(suppliersCount, lang)}
                </div>
              </div>
              <div className="rounded-lg p-2.5" style={{ backgroundColor: 'var(--office-chrome)' }}>
                <div className="text-[0.74rem] font-semibold" style={{ color: 'var(--office-muted)' }}>
                  {tr(lang, 'تكاليف الصيانة', 'Maintenance Cost', 'Coûts maintenance')}
                </div>
                <div className="font-mono-tabular mt-0.5 text-[0.98rem] font-bold">
                  {formatCurrency(totalMaintCost, lang, 2)}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Top Vendors & Top Beneficiaries */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="surface-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[0.95rem] font-bold">
                {tr(lang, 'أكثر المزودين توريداً', 'Top Suppliers', 'Principaux fournisseurs')}
              </h2>
              <button type="button" onClick={() => onNavigate('suppliers')} className="accent-text text-[0.8rem] font-semibold hover:underline">
                {tr(lang, 'عرض الكل', 'View all', 'Voir tout')}
              </button>
            </div>
            {topSuppliers.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-6 text-center">
                <div className="empty-icon-frame h-10 w-10">
                  <Building2 className="h-4.5 w-4.5" />
                </div>
                <p className="text-[0.82rem]" style={{ color: 'var(--office-muted)' }}>
                  {tr(lang, 'لا توجد بيانات مزودين بعد.', 'No supplier data yet.', 'Aucune donnée fournisseur.')}
                </p>
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--office-gridline)' }}>
                {topSuppliers.map(([name, count]) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => onFilterAssets({ supplier: name })}
                    className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-start text-[0.86rem] transition-colors hover:bg-[var(--office-row-hover)]"
                  >
                    <span className="truncate font-semibold">{name}</span>
                    <span className="accent-soft-bg accent-text font-mono-tabular shrink-0 rounded-full px-2 py-0.5 text-[0.76rem] font-bold">
                      {formatNumber(count, lang)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="surface-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[0.95rem] font-bold">
                {tr(lang, 'أكثر المستفيدين حيازةً', 'Top Beneficiaries', 'Principaux bénéficiaires')}
              </h2>
              <button type="button" onClick={() => onNavigate('beneficiaries')} className="accent-text text-[0.8rem] font-semibold hover:underline">
                {tr(lang, 'عرض الكل', 'View all', 'Voir tout')}
              </button>
            </div>
            {topBeneficiaries.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-6 text-center">
                <div className="empty-icon-frame h-10 w-10">
                  <Users className="h-4.5 w-4.5" />
                </div>
                <p className="text-[0.82rem]" style={{ color: 'var(--office-muted)' }}>
                  {tr(lang, 'لا توجد بيانات مستفيدين بعد.', 'No beneficiary data yet.', 'Aucune donnée bénéficiaire.')}
                </p>
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--office-gridline)' }}>
                {topBeneficiaries.map(([name, count]) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => onFilterAssets({ beneficiary: name })}
                    className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-start text-[0.86rem] transition-colors hover:bg-[var(--office-row-hover)]"
                  >
                    <span className="truncate font-semibold">{name}</span>
                    <span className="accent-soft-bg accent-text font-mono-tabular shrink-0 rounded-full px-2 py-0.5 text-[0.76rem] font-bold">
                      {formatNumber(count, lang)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Recent Activity */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="surface-card overflow-hidden">
            <div
              className="flex items-center justify-between border-b px-5 py-3"
              style={{ borderColor: 'var(--office-gridline)', backgroundColor: 'var(--office-chrome)' }}
            >
              <h2 className="text-[0.92rem] font-bold">
                {tr(lang, 'أحدث الأجهزة المسجلة', 'Recent Assets', 'Équipements récents')}
              </h2>
              <button type="button" onClick={() => onNavigate('assets')} className="accent-text text-[0.8rem] font-semibold hover:underline">
                {tr(lang, 'فتح الجدول', 'Open table', 'Ouvrir')}
              </button>
            </div>
            {recentAssets.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <div className="empty-icon-frame h-10 w-10">
                  <Table2 className="h-4.5 w-4.5" />
                </div>
                <p className="text-[0.82rem]" style={{ color: 'var(--office-muted)' }}>
                  {tr(lang, 'لا توجد أجهزة مسجلة.', 'No assets yet.', 'Aucun équipement.')}
                </p>
              </div>
            ) : (
              <div>
                {recentAssets.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onInspectAsset(a.id)}
                    className="flex w-full items-center justify-between gap-3 border-b px-5 py-2.5 text-start transition-colors last:border-b-0 hover:bg-[var(--office-row-hover)]"
                    style={{ borderColor: 'var(--office-gridline)' }}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[0.86rem] font-semibold">{a.designation}</div>
                      <div className="font-latin truncate text-[0.75rem]" style={{ color: 'var(--office-muted)' }}>
                        {a.serial_number} {a.beneficiary ? `· ${a.beneficiary}` : ''}
                      </div>
                    </div>
                    <AssetStatusBadge status={a.status} lang={lang} />
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="surface-card overflow-hidden">
            <div
              className="flex items-center justify-between border-b px-5 py-3"
              style={{ borderColor: 'var(--office-gridline)', backgroundColor: 'var(--office-chrome)' }}
            >
              <h2 className="text-[0.92rem] font-bold">
                {tr(lang, 'آخر تذاكر الصيانة', 'Latest Maintenance Tickets', 'Derniers tickets')}
              </h2>
              <button type="button" onClick={() => onNavigate('maintenance')} className="accent-text text-[0.8rem] font-semibold hover:underline">
                {tr(lang, 'عرض الكل', 'View all', 'Voir tout')}
              </button>
            </div>
            {recentMaint.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <div className="empty-icon-frame h-10 w-10">
                  <Wrench className="h-4.5 w-4.5" />
                </div>
                <p className="text-[0.82rem]" style={{ color: 'var(--office-muted)' }}>
                  {tr(lang, 'لا توجد تذاكر صيانة مسجلة.', 'No maintenance tickets yet.', 'Aucun ticket.')}
                </p>
              </div>
            ) : (
              <div>
                {recentMaint.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 border-b px-5 py-2.5 last:border-b-0"
                    style={{ borderColor: 'var(--office-gridline)' }}
                  >
                    <div className="min-w-0">
                      <div className="font-latin truncate text-[0.86rem] font-semibold">
                        {m.serial_number || `#${m.asset_id}`}
                      </div>
                      <div className="truncate text-[0.75rem]" style={{ color: 'var(--office-muted)' }}>
                        {m.description || m.issue_date}
                      </div>
                    </div>
                    <MaintenanceStatusBadge status={m.status} lang={lang} />
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
