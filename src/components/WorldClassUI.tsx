import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  Copy,
  FileSpreadsheet,
  FileText,
  History,
  LayoutDashboard,
  Moon,
  Pencil,
  Plus,
  Search,
  Settings,
  Sun,
  Table2,
  Trash2,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  Asset,
  AssetStatus,
  Beneficiary,
  BeneficiaryHistoryEntry,
  DEFAULT_DEVICE_TYPE,
  Language,
  MaintenanceLog,
  RouteKey,
  Supplier,
  ThemeMode,
  formatStatus,
  tr,
} from '../types';

export function statusChipClass(st: AssetStatus): string {
  if (st === 'في المخزن') return 'status-chip status-chip-stock';
  if (st === 'قيد الاستغلال') return 'status-chip status-chip-assigned';
  if (st === 'قيد الصيانة') return 'status-chip status-chip-maint';
  return 'status-chip status-chip-retired';
}

/* =========================================================================
   1. ASSET DETAILS DRAWER (Smooth Slide-Over Inspection Panel)
   ========================================================================= */
export function AssetDetailsDrawer({
  open,
  lang,
  asset,
  beneficiaryHistory,
  maintenanceLogs,
  onClose,
  onCopy,
  onEdit,
  onDelete,
  onOpenHistoryModal,
  onOpenTicket,
  onFilterByBeneficiary,
  onFilterBySupplier,
}: {
  open: boolean;
  lang: Language;
  asset: Asset | null;
  beneficiaryHistory: BeneficiaryHistoryEntry[];
  maintenanceLogs: MaintenanceLog[];
  onClose: () => void;
  onCopy: (text: string, label: string) => void;
  onEdit: (asset: Asset) => void;
  onDelete: (asset: Asset) => void;
  onOpenHistoryModal: (asset: Asset) => void;
  onOpenTicket: () => void;
  onFilterByBeneficiary: (name: string) => void;
  onFilterBySupplier: (name: string) => void;
}) {
  const isAr = lang === 'ar';
  const [renderedAsset, setRenderedAsset] = useState<Asset | null>(asset);

  useEffect(() => {
    if (asset) setRenderedAsset(asset);
  }, [asset]);

  const current = open ? asset ?? renderedAsset : renderedAsset;
  const assetHistory = useMemo(
    () =>
      current
        ? beneficiaryHistory.filter((h) => h.asset_id === current.id).slice(0, 5)
        : [],
    [beneficiaryHistory, current]
  );
  const assetMaint = useMemo(
    () =>
      current ? maintenanceLogs.filter((m) => m.asset_id === current.id).slice(0, 5) : [],
    [maintenanceLogs, current]
  );

  // RTL slides from the inline-end (left side in Arabic, right side in English)
  const closedTransform = isAr ? '-translate-x-full' : 'translate-x-full';

  return (
    <div
      className={`no-print fixed inset-0 z-40 ${
        open ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      aria-hidden={!open}
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className={`drawer-backdrop absolute inset-0 bg-slate-950/35 backdrop-blur-[2px] ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Drawer Sheet */}
      <aside
        className={`drawer-panel absolute inset-y-0 end-0 flex w-full max-w-lg flex-col border-s border-[var(--office-border)] bg-[var(--office-surface)] shadow-2xl ${
          open ? 'translate-x-0 opacity-100' : `${closedTransform} opacity-0`
        }`}
      >
        {current && (
          <>
            {/* Drawer Header */}
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--office-border)] bg-[var(--office-chrome)] px-6 py-5">
              <div className="min-w-0 flex-1">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className={statusChipClass(current.status)}>
                    {formatStatus(current.status, lang)}
                  </span>
                  <span className="font-mono-tabular text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                    #{current.id}
                  </span>
                </div>
                <h2 className="truncate text-xl font-bold text-[#0F172A] dark:text-white">
                  {current.designation}
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    onCopy(
                      current.serial_number,
                      tr(lang, 'الرقم التسلسلي', 'Serial Number', 'N° de série')
                    )
                  }
                  className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#475569] transition-colors hover:text-[var(--office-accent)] dark:text-[#94A3B8]"
                  title={tr(lang, 'نسخ الرقم التسلسلي', 'Copy serial number', 'Copier le N° de série')}
                >
                  <span dir="ltr" className="font-latin">
                    {current.serial_number}
                  </span>
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={tr(lang, 'إغلاق', 'Close', 'Fermer')}
                className="office-btn-ghost h-10 w-10 rounded-xl px-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Quick Action Strip */}
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--office-gridline)] px-6 py-3">
              <button
                type="button"
                onClick={() => onEdit(current)}
                className="office-accent-bg inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-sm font-bold"
              >
                <Pencil className="h-4 w-4" />
                <span>{tr(lang, 'تعديل', 'Edit', 'Modifier')}</span>
              </button>
              <button
                type="button"
                onClick={onOpenTicket}
                className="office-btn min-h-[2.5rem] px-3.5 text-sm"
              >
                <Wrench className="h-4 w-4" />
                <span>{tr(lang, 'صيانة', 'Ticket', 'Maintenance')}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenHistoryModal(current)}
                className="office-btn min-h-[2.5rem] px-3.5 text-sm"
              >
                <History className="h-4 w-4" />
                <span>{tr(lang, 'السجل الكامل', 'Full History', 'Historique')}</span>
              </button>
              <button
                type="button"
                onClick={() => onDelete(current)}
                className="office-btn office-btn-danger ms-auto min-h-[2.5rem] px-3 text-sm"
                title={tr(lang, 'حذف الجهاز', 'Delete asset', 'Supprimer')}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            {/* Drawer Content */}
            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              {/* Structured Specs Grid */}
              <div className="grid grid-cols-2 gap-3.5">
                <div className="rounded-xl border border-[var(--office-gridline)] bg-[var(--office-chrome)] p-3.5">
                  <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                    {tr(lang, 'صنف الجهاز', 'Device Type', 'Catégorie')}
                  </div>
                  <div className="mt-1 text-sm font-bold text-[#0F172A] dark:text-white">
                    {current.device_type || DEFAULT_DEVICE_TYPE}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--office-gridline)] bg-[var(--office-chrome)] p-3.5">
                  <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                    {tr(lang, 'تاريخ الاستلام', 'Receipt Date', 'Date de réception')}
                  </div>
                  <div
                    dir="ltr"
                    className="font-mono-tabular mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-[#0F172A] dark:text-white"
                  >
                    <Calendar className="h-3.5 w-3.5 opacity-60" />
                    {current.receipt_date || '—'}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--office-gridline)] bg-[var(--office-chrome)] p-3.5">
                  <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                    {tr(lang, 'المستفيد', 'Beneficiary', 'Bénéficiaire')}
                  </div>
                  {current.beneficiary ? (
                    <button
                      type="button"
                      onClick={() => onFilterByBeneficiary(current.beneficiary)}
                      className="office-accent-text mt-1 block truncate text-sm font-bold hover:underline"
                    >
                      {current.beneficiary}
                    </button>
                  ) : (
                    <div className="mt-1 text-sm font-medium text-[#64748B]">—</div>
                  )}
                </div>

                <div className="rounded-xl border border-[var(--office-gridline)] bg-[var(--office-chrome)] p-3.5">
                  <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                    {tr(lang, 'المزود', 'Supplier', 'Fournisseur')}
                  </div>
                  {current.supplier ? (
                    <button
                      type="button"
                      onClick={() => onFilterBySupplier(current.supplier)}
                      className="office-accent-text mt-1 block truncate text-sm font-bold hover:underline"
                    >
                      {current.supplier}
                    </button>
                  ) : (
                    <div className="mt-1 text-sm font-medium text-[#64748B]">—</div>
                  )}
                </div>

                <div className="col-span-2 flex items-center justify-between rounded-xl border border-[var(--office-gridline)] bg-[var(--office-chrome)] p-3.5">
                  <div>
                    <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                      {tr(lang, 'رقم سند ال C12', 'C12 Voucher Number', 'N° Bon C12')}
                    </div>
                    <div
                      dir="ltr"
                      className="font-mono-tabular mt-1 text-sm font-bold text-[#0F172A] dark:text-white"
                    >
                      {current.c12_voucher_no || '—'}
                    </div>
                  </div>
                  {current.c12_voucher_no && (
                    <button
                      type="button"
                      onClick={() =>
                        onCopy(
                          current.c12_voucher_no,
                          tr(lang, 'رقم سند C12', 'C12 Voucher', 'Bon C12')
                        )
                      }
                      className="office-btn min-h-[2.2rem] px-3 text-xs"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{tr(lang, 'نسخ', 'Copy', 'Copier')}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Assignment History Timeline */}
              <section>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-white">
                  <History className="office-accent-text h-4 w-4" />
                  <span>{tr(lang, 'سجل الإسناد للمستفيدين', 'Assignment Timeline', 'Historique des affectations')}</span>
                </h3>
                {assetHistory.length === 0 ? (
                  <div className="flex flex-col items-center gap-2.5 rounded-xl border border-dashed border-[var(--office-border-strong)] bg-[var(--office-chrome)]/50 px-4 py-6 text-center">
                    <div className="empty-icon-frame h-10 w-10">
                      <History className="h-4.5 w-4.5" />
                    </div>
                    <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                      {tr(lang, 'لا توجد تحركات مسجلة لهذا الجهاز بعد.', 'No assignment history recorded yet.', 'Aucun historique d’affectation.')}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5 border-s-2 border-[var(--office-border)] ps-4">
                    {assetHistory.map((h) => (
                      <div
                        key={h.id}
                        className="rounded-xl border border-[var(--office-gridline)] bg-[var(--office-chrome)] p-3"
                      >
                        <div className="font-bold text-[#0F172A] dark:text-white">
                          {h.beneficiary_name}
                        </div>
                        <div className="font-mono-tabular mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                          {h.assigned_at} → {h.unassigned_at || tr(lang, 'حالياً', 'Current', 'Actuel')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Maintenance Summary */}
              <section>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-white">
                  <Wrench className="h-4 w-4 text-[var(--status-maint)]" />
                  <span>{tr(lang, 'تاريخ الصيانة', 'Maintenance Logs', 'Historique de maintenance')}</span>
                </h3>
                {assetMaint.length === 0 ? (
                  <div className="flex flex-col items-center gap-2.5 rounded-xl border border-dashed border-[var(--office-border-strong)] bg-[var(--office-chrome)]/50 px-4 py-6 text-center">
                    <div className="empty-icon-frame h-10 w-10">
                      <Wrench className="h-4.5 w-4.5" />
                    </div>
                    <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                      {tr(lang, 'لا توجد تدخلات صيانة لهذا الجهاز.', 'No maintenance records for this device.', 'Aucune intervention enregistrée.')}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {assetMaint.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl border border-[var(--office-gridline)] bg-[var(--office-chrome)] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-tabular text-xs font-bold text-[#64748B]">
                            {m.issue_date}
                          </span>
                          <span
                            className={`text-xs font-bold ${
                              m.status === 'مفتوح'
                                ? 'text-[var(--status-maint)]'
                                : 'text-[var(--status-stock)]'
                            }`}
                          >
                            {m.status === 'مفتوح'
                              ? tr(lang, 'مفتوح', 'Open', 'Ouvert')
                              : tr(lang, 'منجز', 'Resolved', 'Résolu')}
                          </span>
                        </div>
                        <div className="mt-1 text-sm font-semibold text-[#0F172A] dark:text-white">
                          {m.description || '—'}
                        </div>
                        <div className="font-mono-tabular mt-1 text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
                          {Number(m.cost || 0).toLocaleString()} {tr(lang, 'د.ج', 'DZD', 'DA')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

/* =========================================================================
   2. COMMAND PALETTE (Ctrl+K Global Search & Quick Actions)
   ========================================================================= */
interface CommandItem {
  id: string;
  group: string;
  title: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  lang,
  theme,
  assets,
  beneficiaries,
  suppliers,
  onClose,
  onNavigate,
  onInspectAsset,
  onFilterBeneficiary,
  onFilterSupplier,
  onAddAsset,
  onAddBeneficiary,
  onAddSupplier,
  onExportExcel,
  onExportPdf,
  onToggleTheme,
  onToggleLanguage,
}: {
  open: boolean;
  lang: Language;
  theme: ThemeMode;
  assets: Asset[];
  beneficiaries: Beneficiary[];
  suppliers: Supplier[];
  onClose: () => void;
  onNavigate: (route: RouteKey) => void;
  onInspectAsset: (asset: Asset) => void;
  onFilterBeneficiary: (name: string) => void;
  onFilterSupplier: (name: string) => void;
  onAddAsset: () => void;
  onAddBeneficiary: () => void;
  onAddSupplier: () => void;
  onExportExcel: () => void;
  onExportPdf: () => void;
  onToggleTheme: () => void;
  onToggleLanguage: () => void;
}) {
  const isAr = lang === 'ar';
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: CommandItem[] = [];

    const navGroup = tr(lang, 'التنقل', 'Navigation', 'Navigation');
    const actGroup = tr(lang, 'إجراءات سريعة', 'Quick Actions', 'Actions rapides');
    const assetGroup = tr(lang, 'الأجهزة', 'Assets', 'Équipements');
    const benGroup = tr(lang, 'المستفيدون', 'Beneficiaries', 'Bénéficiaires');
    const supGroup = tr(lang, 'المزودون', 'Suppliers', 'Fournisseurs');

    const staticActions: CommandItem[] = [
      {
        id: 'act-add-asset',
        group: actGroup,
        title: tr(lang, 'إضافة جهاز جديد', 'Add New Asset', 'Ajouter un équipement'),
        icon: Plus,
        onSelect: onAddAsset,
      },
      {
        id: 'act-add-ben',
        group: actGroup,
        title: tr(lang, 'إضافة مستفيد جديد', 'Add New Beneficiary', 'Ajouter un bénéficiaire'),
        icon: Users,
        onSelect: onAddBeneficiary,
      },
      {
        id: 'act-add-sup',
        group: actGroup,
        title: tr(lang, 'إضافة مزود جديد', 'Add New Supplier', 'Ajouter un fournisseur'),
        icon: Building2,
        onSelect: onAddSupplier,
      },
      {
        id: 'act-exp-xlsx',
        group: actGroup,
        title: tr(lang, 'تصدير إلى Excel', 'Export to Excel', 'Exporter vers Excel'),
        icon: FileSpreadsheet,
        onSelect: onExportExcel,
      },
      {
        id: 'act-exp-pdf',
        group: actGroup,
        title: tr(lang, 'تصدير إلى PDF', 'Export to PDF', 'Exporter en PDF'),
        icon: FileText,
        onSelect: onExportPdf,
      },
      {
        id: 'act-theme',
        group: actGroup,
        title:
          theme === 'dark'
            ? tr(lang, 'التبديل إلى الوضع النهاري', 'Switch to Light Mode', 'Passer en mode clair')
            : tr(lang, 'التبديل إلى الوضع الليلي', 'Switch to Dark Mode', 'Passer en mode sombre'),
        icon: theme === 'dark' ? Sun : Moon,
        onSelect: onToggleTheme,
      },
      {
        id: 'act-lang',
        group: actGroup,
        title: tr(
          lang,
          'تغيير اللغة (FR / EN)',
          'Switch Language (AR / FR)',
          'Changer la langue (AR / EN)'
        ),
        icon: ArrowRight,
        onSelect: onToggleLanguage,
      },
      {
        id: 'nav-assets',
        group: navGroup,
        title: tr(lang, 'الانتقال إلى العتاد', 'Go to Assets', 'Aller au matériel'),
        icon: Table2,
        onSelect: () => onNavigate('assets'),
      },
      {
        id: 'nav-dash',
        group: navGroup,
        title: tr(lang, 'الانتقال إلى الملخص التنفيذي', 'Go to Executive Summary', 'Aller au tableau de bord'),
        icon: LayoutDashboard,
        onSelect: () => onNavigate('dashboard'),
      },
      {
        id: 'nav-ben',
        group: navGroup,
        title: tr(lang, 'الانتقال إلى المستفيدين', 'Go to Beneficiaries', 'Aller aux bénéficiaires'),
        icon: Users,
        onSelect: () => onNavigate('beneficiaries'),
      },
      {
        id: 'nav-sup',
        group: navGroup,
        title: tr(lang, 'الانتقال إلى المزودين', 'Go to Suppliers', 'Aller aux fournisseurs'),
        icon: Building2,
        onSelect: () => onNavigate('suppliers'),
      },
      {
        id: 'nav-maint',
        group: navGroup,
        title: tr(lang, 'الانتقال إلى الصيانة', 'Go to Maintenance', 'Aller à la maintenance'),
        icon: Wrench,
        onSelect: () => onNavigate('maintenance'),
      },
      {
        id: 'nav-settings',
        group: navGroup,
        title: tr(lang, 'الانتقال إلى الإعدادات', 'Go to Settings', 'Aller aux paramètres'),
        icon: Settings,
        onSelect: () => onNavigate('settings'),
      },
    ];

    for (const item of staticActions) {
      if (!q || `${item.title} ${item.group}`.toLowerCase().includes(q)) {
        list.push(item);
      }
    }

    if (q) {
      assets
        .filter((a) =>
          `${a.serial_number} ${a.designation} ${a.beneficiary} ${a.supplier} ${a.c12_voucher_no}`
            .toLowerCase()
            .includes(q)
        )
        .slice(0, 6)
        .forEach((a) => {
          list.push({
            id: `asset-${a.id}`,
            group: assetGroup,
            title: `${a.designation}`,
            subtitle: `${a.serial_number}${a.beneficiary ? ` · ${a.beneficiary}` : ''}`,
            icon: Table2,
            onSelect: () => onInspectAsset(a),
          });
        });

      beneficiaries
        .filter((b) => `${b.name} ${b.department} ${b.phone}`.toLowerCase().includes(q))
        .slice(0, 4)
        .forEach((b) => {
          list.push({
            id: `ben-${b.id}`,
            group: benGroup,
            title: b.name,
            subtitle: b.department || b.phone,
            icon: Users,
            onSelect: () => onFilterBeneficiary(b.name),
          });
        });

      suppliers
        .filter((s) => `${s.name} ${s.contact_info} ${s.phone}`.toLowerCase().includes(q))
        .slice(0, 4)
        .forEach((s) => {
          list.push({
            id: `sup-${s.id}`,
            group: supGroup,
            title: s.name,
            subtitle: s.contact_info || s.phone,
            icon: Building2,
            onSelect: () => onFilterSupplier(s.name),
          });
        });
    }

    return list;
  }, [
    query,
    lang,
    theme,
    assets,
    beneficiaries,
    suppliers,
    onAddAsset,
    onAddBeneficiary,
    onAddSupplier,
    onExportExcel,
    onExportPdf,
    onToggleTheme,
    onToggleLanguage,
    onNavigate,
    onInspectAsset,
    onFilterBeneficiary,
    onFilterSupplier,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].onSelect();
      onClose();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      className="no-print backdrop-fade fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 p-4 pt-[12vh] backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-pop w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--office-border)] bg-[var(--office-surface)]"
        style={{ boxShadow: 'var(--office-shadow-lg)' }}
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 border-b border-[var(--office-border)] bg-[var(--office-chrome)] px-5 py-3.5">
          <Search className="office-accent-text h-5 w-5 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={tr(
              lang,
              'ابحث عن جهاز أو مستفيد أو مزود أو أمر سريع...',
              'Search assets, beneficiaries, suppliers, or actions...',
              'Rechercher un équipement, bénéficiaire, fournisseur ou action...'
            )}
            className="w-full bg-transparent text-base font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none dark:text-white dark:placeholder:text-[#94A3B8]"
          />
          <kbd className="kbd-chip hidden shrink-0 px-2 py-0.5 text-xs font-bold sm:inline-flex">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div className="max-h-[52vh] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <div className="empty-icon-frame h-12 w-12">
                <Search className="h-5 w-5" />
              </div>
              <div className="text-sm font-medium text-[#64748B] dark:text-[#94A3B8]">
                {tr(lang, 'لا توجد نتائج مطابقة.', 'No matching results.', 'Aucun résultat correspondant.')}
              </div>
            </div>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === activeIndex;
              const prevGroup = idx > 0 ? items[idx - 1].group : null;
              return (
                <React.Fragment key={item.id}>
                  {item.group !== prevGroup && (
                    <div className="px-3 pt-3 pb-1 text-xs font-bold tracking-wide text-[#64748B] uppercase dark:text-[#94A3B8]">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      item.onSelect();
                      onClose();
                    }}
                    className={`relative flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-start transition-colors ${
                      active
                        ? 'bg-[var(--office-accent-soft)] text-[var(--office-accent-text)] shadow-[inset_3px_0_0_0_var(--office-accent)] rtl:shadow-[inset_-3px_0_0_0_var(--office-accent)]'
                        : 'text-[#0F172A] hover:bg-[var(--office-chrome)] dark:text-[#F1F5F9]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0 opacity-85" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold">{item.title}</span>
                        {item.subtitle && (
                          <span className="font-latin block truncate text-xs opacity-75">
                            {item.subtitle}
                          </span>
                        )}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 opacity-45 rtl:-scale-x-100" />
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
   3. ANIMATED COUNTER (Smooth 60fps Tabular Number Ease-Out)
   ========================================================================= */
export function AnimatedCounter({
  value,
  duration = 520,
}: {
  value: number;
  duration?: number;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    prevRef.current = value;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || startVal === value || duration <= 0) {
      setDisplay(value);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();
    const diff = value - startVal;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(startVal + diff * eased));
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, duration]);

  return <>{display}</>;
}

/* =========================================================================
   4. INTERACTIVE SVG DONUT STATUS CHART (100% Offline, Ultra-Crisp)
   ========================================================================= */
export function DonutStatusChart({
  lang,
  assigned,
  inStock,
  maint,
  retired,
  onSelectStatus,
}: {
  lang: Language;
  assigned: number;
  inStock: number;
  maint: number;
  retired: number;
  onSelectStatus: (status: AssetStatus) => void;
}) {
  const [hovered, setHovered] = useState<AssetStatus | null>(null);
  const [mounted, setMounted] = useState(false);
  const total = assigned + inStock + maint + retired;

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const segments: {
    status: AssetStatus;
    label: string;
    value: number;
    color: string;
  }[] = [
    {
      status: 'قيد الاستغلال',
      label: tr(lang, 'قيد الاستغلال', 'Assigned', 'Affecté'),
      value: assigned,
      color: 'var(--status-assigned)',
    },
    {
      status: 'في المخزن',
      label: tr(lang, 'في المخزن', 'In Stock', 'En stock'),
      value: inStock,
      color: 'var(--status-stock)',
    },
    {
      status: 'قيد الصيانة',
      label: tr(lang, 'قيد الصيانة', 'Maintenance', 'Maintenance'),
      value: maint,
      color: 'var(--status-maint)',
    },
    {
      status: 'خارج الخدمة',
      label: tr(lang, 'خارج الخدمة', 'Retired', 'Hors service'),
      value: retired,
      color: 'var(--status-retired)',
    },
  ];

  const radius = 64;
  const stroke = 16;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  const activeSeg = hovered ? segments.find((s) => s.status === hovered) ?? null : null;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-around">
      <div className="relative h-44 w-44 shrink-0">
        <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90 overflow-visible">
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="var(--office-gridline)"
            strokeWidth={stroke}
          />
          {total > 0 &&
            segments.map((seg) => {
              if (seg.value <= 0) return null;
              const frac = seg.value / total;
              const fullDash = Math.max(2, frac * circumference - 2);
              const dash = mounted ? fullDash : 0;
              const offset = -cumulative * circumference;
              cumulative += frac;
              const isHov = hovered === seg.status;
              return (
                <circle
                  key={seg.status}
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={isHov ? stroke + 4 : stroke}
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={offset}
                  strokeLinecap="butt"
                  className="cursor-pointer"
                  style={{
                    opacity: hovered && !isHov ? 0.35 : 1,
                    filter: isHov ? `drop-shadow(0 0 6px ${seg.color})` : 'none',
                    transition:
                      'stroke-dasharray 680ms cubic-bezier(0.22, 1, 0.36, 1), stroke-width 200ms ease, opacity 200ms ease, filter 200ms ease',
                  }}
                  onMouseEnter={() => setHovered(seg.status)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => onSelectStatus(seg.status)}
                />
              );
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono-tabular text-3xl font-bold text-[#0F172A] transition-colors duration-200 dark:text-white">
            <AnimatedCounter value={activeSeg ? activeSeg.value : total} duration={360} />
          </span>
          <span className="mt-0.5 text-xs font-bold text-[#64748B] transition-opacity duration-200 dark:text-[#94A3B8]">
            {activeSeg
              ? `${Math.round((activeSeg.value / Math.max(1, total)) * 100)}%`
              : tr(lang, 'إجمالي', 'Total', 'Total')}
          </span>
        </div>
      </div>

      <div className="w-full max-w-[230px] space-y-2.5">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          const isHov = hovered === seg.status;
          return (
            <button
              key={seg.status}
              type="button"
              onMouseEnter={() => setHovered(seg.status)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onSelectStatus(seg.status)}
              className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-1.5 text-sm transition-colors duration-180 ${
                isHov ? 'bg-[var(--office-chrome)]' : 'hover:bg-[var(--office-chrome)]'
              }`}
            >
              <span className="flex items-center gap-2.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                <span
                  className="h-3 w-3 shrink-0 rounded-full transition-shadow duration-200"
                  style={{
                    backgroundColor: seg.color,
                    boxShadow: isHov ? `0 0 8px ${seg.color}` : 'none',
                  }}
                />
                <span>{seg.label}</span>
              </span>
              <span className="font-mono-tabular font-bold text-[#475569] dark:text-[#94A3B8]">
                {seg.value} <span className="text-xs opacity-70">({pct}%)</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
