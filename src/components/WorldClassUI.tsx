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
  Loader2,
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
  formatDeviceType,
  formatStatus,
  tr,
} from '../types';
import { formatCurrency } from '../utils/format';
import { AssetStatusBadge, MaintenanceStatusBadge, assetStatusChipClass } from './ui/StatusBadge';

export { assetStatusChipClass as statusChipClass };

/* =========================================================================
   1. ASSET DETAILS DRAWER (Live Desktop SQLite History + Clean Tokens)
   ========================================================================= */
export function AssetDetailsDrawer({
  open,
  lang,
  asset,
  beneficiaryHistory,
  maintenanceLogs,
  onLoadAssetHistory,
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
  onLoadAssetHistory?: (assetId: number) => Promise<{
    beneficiaryHistory: BeneficiaryHistoryEntry[];
    maintenanceLogs: MaintenanceLog[];
  } | null>;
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
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [fetchedHistory, setFetchedHistory] = useState<{
    assetId: number;
    beneficiaryHistory: BeneficiaryHistoryEntry[];
    maintenanceLogs: MaintenanceLog[];
  } | null>(null);

  useEffect(() => {
    if (asset) setRenderedAsset(asset);
  }, [asset]);

  const current = open ? asset ?? renderedAsset : renderedAsset;

  // Fetch real SQLite history when drawer opens in desktop mode
  useEffect(() => {
    if (!open || !current || !onLoadAssetHistory) return;
    let cancelled = false;
    setLoadingHistory(true);
    onLoadAssetHistory(current.id)
      .then((res) => {
        if (!cancelled && res) {
          setFetchedHistory({
            assetId: current.id,
            beneficiaryHistory: res.beneficiaryHistory,
            maintenanceLogs: res.maintenanceLogs,
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, current?.id, current?.beneficiary, current?.status, onLoadAssetHistory]);

  const assetHistory = useMemo(() => {
    if (!current) return [];
    if (fetchedHistory && fetchedHistory.assetId === current.id) {
      return fetchedHistory.beneficiaryHistory.slice(0, 6);
    }
    return beneficiaryHistory.filter((h) => h.asset_id === current.id).slice(0, 6);
  }, [beneficiaryHistory, fetchedHistory, current]);

  const assetMaint = useMemo(() => {
    if (!current) return [];
    if (fetchedHistory && fetchedHistory.assetId === current.id) {
      return fetchedHistory.maintenanceLogs.slice(0, 6);
    }
    return maintenanceLogs.filter((m) => m.asset_id === current.id).slice(0, 6);
  }, [maintenanceLogs, fetchedHistory, current]);

  const closedTransform = isAr ? '-translate-x-full' : 'translate-x-full';

  return (
    <div
      className={`no-print fixed inset-0 z-40 ${
        open ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      aria-hidden={!open}
    >
      <div
        onClick={onClose}
        className={`drawer-backdrop absolute inset-0 bg-slate-950/35 ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <aside
        role="dialog"
        aria-modal={open}
        aria-label={tr(lang, 'تفاصيل الجهاز', 'Asset Details', 'Détails de l’équipement')}
        className={`drawer-panel absolute inset-y-0 end-0 flex w-full max-w-[27rem] flex-col border-s ${
          open ? 'translate-x-0 opacity-100' : `${closedTransform} opacity-0`
        }`}
        style={{
          borderColor: 'var(--office-border-strong)',
          backgroundColor: 'var(--office-surface)',
          boxShadow: 'var(--office-shadow-lg)',
        }}
      >
        {current && (
          <>
            {/* Header */}
            <div
              className="flex shrink-0 items-start justify-between gap-3 border-b px-5 py-4"
              style={{ borderColor: 'var(--office-border)', backgroundColor: 'var(--office-chrome)' }}
            >
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <AssetStatusBadge status={current.status} lang={lang} />
                  <span
                    className="font-mono-tabular text-[0.76rem] font-semibold"
                    style={{ color: 'var(--office-muted)' }}
                  >
                    #{current.id}
                  </span>
                </div>
                <h2 className="truncate text-[1.08rem] font-bold">{current.designation}</h2>
                <button
                  type="button"
                  onClick={() =>
                    onCopy(
                      current.serial_number,
                      tr(lang, 'الرقم التسلسلي', 'Serial Number', 'N° de série')
                    )
                  }
                  className="mt-1 inline-flex items-center gap-1.5 text-[0.82rem] font-semibold transition-colors hover:text-[var(--office-accent)]"
                  style={{ color: 'var(--office-secondary)' }}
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
                className="btn-ghost h-8 w-8 px-0"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Quick Action Strip */}
            <div
              className="flex shrink-0 flex-wrap items-center gap-1.5 border-b px-5 py-2.5"
              style={{ borderColor: 'var(--office-gridline)' }}
            >
              <button type="button" onClick={() => onEdit(current)} className="btn-primary h-8 px-3 text-[0.8rem]">
                <Pencil className="h-3.5 w-3.5" />
                <span>{tr(lang, 'تعديل', 'Edit', 'Modifier')}</span>
              </button>
              <button type="button" onClick={onOpenTicket} className="btn-secondary h-8 px-2.5 text-[0.8rem]">
                <Wrench className="h-3.5 w-3.5" />
                <span>{tr(lang, 'صيانة', 'Ticket', 'Maintenance')}</span>
              </button>
              <button type="button" onClick={() => onOpenHistoryModal(current)} className="btn-secondary h-8 px-2.5 text-[0.8rem]">
                <History className="h-3.5 w-3.5" />
                <span>{tr(lang, 'السجل الكامل', 'Full History', 'Historique')}</span>
              </button>
              <button
                type="button"
                onClick={() => onDelete(current)}
                className="btn-secondary btn-danger ms-auto h-8 w-8 px-0"
                title={tr(lang, 'حذف الجهاز', 'Delete asset', 'Supprimer')}
                aria-label={tr(lang, 'حذف الجهاز', 'Delete asset', 'Supprimer')}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
              {/* Specs */}
              <div className="grid grid-cols-2 gap-2.5">
                <div
                  className="rounded-lg border p-3"
                  style={{ borderColor: 'var(--office-gridline)', backgroundColor: 'var(--office-chrome)' }}
                >
                  <div className="text-[0.72rem] font-semibold" style={{ color: 'var(--office-muted)' }}>
                    {tr(lang, 'صنف الجهاز', 'Device Type', 'Catégorie')}
                  </div>
                  <div className="mt-0.5 text-[0.86rem] font-semibold">
                    {formatDeviceType(current.device_type || DEFAULT_DEVICE_TYPE, lang)}
                  </div>
                </div>
                <div
                  className="rounded-lg border p-3"
                  style={{ borderColor: 'var(--office-gridline)', backgroundColor: 'var(--office-chrome)' }}
                >
                  <div className="text-[0.72rem] font-semibold" style={{ color: 'var(--office-muted)' }}>
                    {tr(lang, 'تاريخ الاستلام', 'Receipt Date', 'Date de réception')}
                  </div>
                  <div dir="ltr" className="font-mono-tabular mt-0.5 inline-flex items-center gap-1.5 text-[0.86rem] font-semibold">
                    <Calendar className="h-3.5 w-3.5 opacity-60" />
                    {current.receipt_date || '—'}
                  </div>
                </div>

                <div
                  className="rounded-lg border p-3"
                  style={{ borderColor: 'var(--office-gridline)', backgroundColor: 'var(--office-chrome)' }}
                >
                  <div className="text-[0.72rem] font-semibold" style={{ color: 'var(--office-muted)' }}>
                    {tr(lang, 'المستفيد', 'Beneficiary', 'Bénéficiaire')}
                  </div>
                  {current.beneficiary ? (
                    <button
                      type="button"
                      onClick={() => onFilterByBeneficiary(current.beneficiary)}
                      className="accent-text mt-0.5 block max-w-full truncate text-[0.86rem] font-semibold hover:underline"
                    >
                      {current.beneficiary}
                    </button>
                  ) : (
                    <div className="mt-0.5 text-[0.86rem]" style={{ color: 'var(--office-muted)' }}>
                      —
                    </div>
                  )}
                </div>

                <div
                  className="rounded-lg border p-3"
                  style={{ borderColor: 'var(--office-gridline)', backgroundColor: 'var(--office-chrome)' }}
                >
                  <div className="text-[0.72rem] font-semibold" style={{ color: 'var(--office-muted)' }}>
                    {tr(lang, 'المزود', 'Supplier', 'Fournisseur')}
                  </div>
                  {current.supplier ? (
                    <button
                      type="button"
                      onClick={() => onFilterBySupplier(current.supplier)}
                      className="accent-text mt-0.5 block max-w-full truncate text-[0.86rem] font-semibold hover:underline"
                    >
                      {current.supplier}
                    </button>
                  ) : (
                    <div className="mt-0.5 text-[0.86rem]" style={{ color: 'var(--office-muted)' }}>
                      —
                    </div>
                  )}
                </div>

                <div
                  className="col-span-2 flex items-center justify-between rounded-lg border p-3"
                  style={{ borderColor: 'var(--office-gridline)', backgroundColor: 'var(--office-chrome)' }}
                >
                  <div>
                    <div className="text-[0.72rem] font-semibold" style={{ color: 'var(--office-muted)' }}>
                      {tr(lang, 'رقم سند C12', 'C12 Voucher Number', 'N° Bon C12')}
                    </div>
                    <div dir="ltr" className="font-mono-tabular mt-0.5 text-[0.86rem] font-semibold">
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
                      className="btn-secondary h-7 px-2.5 text-[0.76rem]"
                    >
                      <Copy className="h-3 w-3" />
                      <span>{tr(lang, 'نسخ', 'Copy', 'Copier')}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Assignment Timeline */}
              <section>
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-[0.84rem] font-bold">
                    <History className="accent-text h-4 w-4" />
                    <span>{tr(lang, 'سجل الإسناد للمستفيدين', 'Assignment Timeline', 'Historique des affectations')}</span>
                  </h3>
                  {loadingHistory && <Loader2 className="h-3.5 w-3.5 animate-spin opacity-60" />}
                </div>
                {assetHistory.length === 0 ? (
                  <div
                    className="rounded-lg border border-dashed px-4 py-5 text-center text-[0.8rem]"
                    style={{ borderColor: 'var(--office-border-strong)', color: 'var(--office-muted)' }}
                  >
                    {loadingHistory
                      ? tr(lang, 'جاري تحميل السجل...', 'Loading history...', 'Chargement...')
                      : tr(
                          lang,
                          'لا توجد تحركات مسجلة لهذا الجهاز بعد.',
                          'No assignment history recorded yet.',
                          'Aucun historique d’affectation.'
                        )}
                  </div>
                ) : (
                  <div
                    className="space-y-2 border-s-2 ps-3"
                    style={{ borderColor: 'var(--office-border-strong)' }}
                  >
                    {assetHistory.map((h) => (
                      <div
                        key={h.id}
                        className="rounded-lg border p-2.5"
                        style={{ borderColor: 'var(--office-gridline)', backgroundColor: 'var(--office-chrome)' }}
                      >
                        <div className="text-[0.84rem] font-semibold">{h.beneficiary_name}</div>
                        <div className="font-mono-tabular mt-0.5 text-[0.74rem]" style={{ color: 'var(--office-muted)' }}>
                          {h.assigned_at} → {h.unassigned_at || tr(lang, 'حالياً', 'Current', 'Actuel')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Maintenance Summary */}
              <section>
                <h3 className="mb-2.5 flex items-center gap-1.5 text-[0.84rem] font-bold">
                  <Wrench className="h-4 w-4" style={{ color: 'var(--status-maint)' }} />
                  <span>{tr(lang, 'تاريخ الصيانة', 'Maintenance Logs', 'Historique de maintenance')}</span>
                </h3>
                {assetMaint.length === 0 ? (
                  <div
                    className="rounded-lg border border-dashed px-4 py-5 text-center text-[0.8rem]"
                    style={{ borderColor: 'var(--office-border-strong)', color: 'var(--office-muted)' }}
                  >
                    {loadingHistory
                      ? tr(lang, 'جاري التحميل...', 'Loading...', 'Chargement...')
                      : tr(
                          lang,
                          'لا توجد تدخلات صيانة لهذا الجهاز.',
                          'No maintenance records for this device.',
                          'Aucune intervention enregistrée.'
                        )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {assetMaint.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-lg border p-2.5"
                        style={{ borderColor: 'var(--office-gridline)', backgroundColor: 'var(--office-chrome)' }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-tabular text-[0.74rem] font-semibold" style={{ color: 'var(--office-muted)' }}>
                            {m.issue_date}
                          </span>
                          <MaintenanceStatusBadge status={m.status} lang={lang} />
                        </div>
                        <div className="mt-1 text-[0.83rem] font-medium">{m.description || '—'}</div>
                        <div className="font-mono-tabular mt-1 text-[0.76rem] font-semibold" style={{ color: 'var(--office-secondary)' }}>
                          {formatCurrency(m.cost, lang, 2)}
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
   2. COMMAND PALETTE (Ctrl+K)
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
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 25);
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
      { id: 'act-add-asset', group: actGroup, title: tr(lang, 'إضافة جهاز جديد', 'Add New Asset', 'Ajouter un équipement'), icon: Plus, onSelect: onAddAsset },
      { id: 'act-add-ben', group: actGroup, title: tr(lang, 'إضافة مستفيد جديد', 'Add New Beneficiary', 'Ajouter un bénéficiaire'), icon: Users, onSelect: onAddBeneficiary },
      { id: 'act-add-sup', group: actGroup, title: tr(lang, 'إضافة مزود جديد', 'Add New Supplier', 'Ajouter un fournisseur'), icon: Building2, onSelect: onAddSupplier },
      { id: 'act-exp-xlsx', group: actGroup, title: tr(lang, 'تصدير إلى Excel', 'Export to Excel', 'Exporter vers Excel'), icon: FileSpreadsheet, onSelect: onExportExcel },
      { id: 'act-exp-pdf', group: actGroup, title: tr(lang, 'تصدير إلى PDF', 'Export to PDF', 'Exporter en PDF'), icon: FileText, onSelect: onExportPdf },
      {
        id: 'act-theme',
        group: actGroup,
        title:
          theme === 'dark'
            ? tr(lang, 'التبديل إلى الوضع الفاتح', 'Switch to Light Mode', 'Passer en mode clair')
            : tr(lang, 'التبديل إلى الوضع الداكن', 'Switch to Dark Mode', 'Passer en mode sombre'),
        icon: theme === 'dark' ? Sun : Moon,
        onSelect: onToggleTheme,
      },
      { id: 'act-lang', group: actGroup, title: tr(lang, 'تبديل اللغة (AR / FR / EN)', 'Switch Language (AR / FR / EN)', 'Changer de langue (AR / FR / EN)'), icon: ArrowRight, onSelect: onToggleLanguage },
      { id: 'nav-assets', group: navGroup, title: tr(lang, 'الانتقال إلى العتاد', 'Go to Assets', 'Aller au matériel'), icon: Table2, onSelect: () => onNavigate('assets') },
      { id: 'nav-dash', group: navGroup, title: tr(lang, 'الانتقال إلى الملخص التنفيذي', 'Go to Summary', 'Aller au résumé'), icon: LayoutDashboard, onSelect: () => onNavigate('dashboard') },
      { id: 'nav-ben', group: navGroup, title: tr(lang, 'الانتقال إلى المستفيدين', 'Go to Beneficiaries', 'Aller aux bénéficiaires'), icon: Users, onSelect: () => onNavigate('beneficiaries') },
      { id: 'nav-sup', group: navGroup, title: tr(lang, 'الانتقال إلى المزودين', 'Go to Suppliers', 'Aller aux fournisseurs'), icon: Building2, onSelect: () => onNavigate('suppliers') },
      { id: 'nav-maint', group: navGroup, title: tr(lang, 'الانتقال إلى الصيانة', 'Go to Maintenance', 'Aller à la maintenance'), icon: Wrench, onSelect: () => onNavigate('maintenance') },
      { id: 'nav-settings', group: navGroup, title: tr(lang, 'الانتقال إلى الإعدادات', 'Go to Settings', 'Aller aux paramètres'), icon: Settings, onSelect: () => onNavigate('settings') },
    ];

    for (const item of staticActions) {
      if (!q || `${item.title} ${item.group}`.toLowerCase().includes(q)) list.push(item);
    }

    if (q) {
      assets
        .filter((a) => `${a.serial_number} ${a.designation} ${a.beneficiary} ${a.supplier} ${a.c12_voucher_no}`.toLowerCase().includes(q))
        .slice(0, 6)
        .forEach((a) => {
          list.push({
            id: `asset-${a.id}`,
            group: assetGroup,
            title: a.designation,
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
      className="no-print backdrop-fade fixed inset-0 z-50 flex items-start justify-center bg-slate-950/45 p-4 pt-[12vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr(lang, 'بحث وأوامر سريعة', 'Command Palette', 'Palette de commandes')}
        className="modal-pop w-full max-w-xl overflow-hidden rounded-xl border"
        style={{
          borderColor: 'var(--office-border-strong)',
          backgroundColor: 'var(--office-surface-elevated)',
          boxShadow: 'var(--office-shadow-lg)',
        }}
      >
        <div
          className="flex items-center gap-2.5 border-b px-4 py-3"
          style={{ borderColor: 'var(--office-border)', backgroundColor: 'var(--office-chrome)' }}
        >
          <Search className="accent-text h-4.5 w-4.5 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={tr(
              lang,
              'ابحث عن جهاز، مستفيد، مزود، أو أمر سريع...',
              'Search assets, beneficiaries, suppliers, or actions...',
              'Rechercher un équipement, bénéficiaire, fournisseur ou action...'
            )}
            className="w-full bg-transparent text-[0.92rem] font-medium focus:outline-none"
            style={{ color: 'var(--office-text)' }}
          />
          <kbd className="kbd-chip hidden sm:inline-flex">ESC</kbd>
        </div>

        <div className="max-h-[52vh] overflow-y-auto p-1.5">
          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-2.5 py-10 text-center">
              <div className="empty-icon-frame h-10 w-10">
                <Search className="h-4.5 w-4.5" />
              </div>
              <div className="text-[0.84rem]" style={{ color: 'var(--office-muted)' }}>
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
                    <div
                      className="px-2.5 pt-2.5 pb-1 text-[0.72rem] font-semibold"
                      style={{ color: 'var(--office-muted)' }}
                    >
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
                    className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-start transition-colors ${
                      active ? 'accent-soft-bg accent-text' : 'hover:bg-[var(--office-row-hover)]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0 opacity-85" />
                      <span className="min-w-0">
                        <span className="block truncate text-[0.85rem] font-semibold">{item.title}</span>
                        {item.subtitle && (
                          <span className="font-latin block truncate text-[0.74rem] opacity-75">
                            {item.subtitle}
                          </span>
                        )}
                      </span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-45 rtl:-scale-x-100" />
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
   3. ANIMATED COUNTER
   ========================================================================= */
export function AnimatedCounter({ value, duration = 420 }: { value: number; duration?: number }) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    prevRef.current = value;

    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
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
   4. INTERACTIVE SVG DONUT STATUS CHART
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

  const segments: { status: AssetStatus; label: string; value: number; color: string }[] = [
    { status: 'قيد الاستغلال', label: formatStatus('قيد الاستغلال', lang), value: assigned, color: 'var(--status-assigned)' },
    { status: 'في المخزن', label: formatStatus('في المخزن', lang), value: inStock, color: 'var(--status-stock)' },
    { status: 'قيد الصيانة', label: formatStatus('قيد الصيانة', lang), value: maint, color: 'var(--status-maint)' },
    { status: 'خارج الخدمة', label: formatStatus('خارج الخدمة', lang), value: retired, color: 'var(--status-retired)' },
  ];

  const radius = 62;
  const stroke = 14;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;
  const activeSeg = hovered ? segments.find((s) => s.status === hovered) ?? null : null;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:justify-around">
      <div className="relative h-40 w-40 shrink-0">
        <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90 overflow-visible">
          <circle cx="80" cy="80" r={radius} fill="none" stroke="var(--office-gridline)" strokeWidth={stroke} />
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
                  strokeWidth={isHov ? stroke + 3 : stroke}
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={offset}
                  strokeLinecap="butt"
                  className="cursor-pointer"
                  style={{
                    opacity: hovered && !isHov ? 0.35 : 1,
                    transition: 'stroke-dasharray 560ms cubic-bezier(0.22, 1, 0.36, 1), stroke-width 160ms ease, opacity 160ms ease',
                  }}
                  onMouseEnter={() => setHovered(seg.status)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => onSelectStatus(seg.status)}
                />
              );
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono-tabular text-2xl font-bold">
            <AnimatedCounter value={activeSeg ? activeSeg.value : total} duration={320} />
          </span>
          <span className="text-[0.72rem] font-semibold" style={{ color: 'var(--office-muted)' }}>
            {activeSeg ? `${Math.round((activeSeg.value / Math.max(1, total)) * 100)}%` : tr(lang, 'إجمالي', 'Total', 'Total')}
          </span>
        </div>
      </div>

      <div className="w-full max-w-[210px] space-y-1.5">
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
              className={`flex w-full items-center justify-between gap-2.5 rounded-md px-2.5 py-1.5 text-[0.82rem] transition-colors ${
                isHov ? 'bg-[var(--office-row-hover)]' : 'hover:bg-[var(--office-row-hover)]'
              }`}
            >
              <span className="flex items-center gap-2 font-medium">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: seg.color }} />
                <span>{seg.label}</span>
              </span>
              <span className="font-mono-tabular font-semibold" style={{ color: 'var(--office-secondary)' }}>
                {seg.value} <span className="text-[0.72rem] opacity-70">({pct}%)</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
