import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Copy,
  Eye,
  FileDown,
  FileJson,
  FileSpreadsheet,
  FileText,
  History,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Table2,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  ASSET_STATUSES,
  Asset,
  DEFAULT_DEVICE_TYPE,
  Language,
  formatDeviceType,
  formatStatus,
  hasArabic,
  tr,
} from '../../types';
import { RowDensity, formatNumber } from '../../utils/format';
import { PaginationBar } from '../ui/PaginationBar';
import { AssetStatusBadge } from '../ui/StatusBadge';

export type SortKey =
  | 'id'
  | 'serial_number'
  | 'designation'
  | 'device_type'
  | 'beneficiary'
  | 'supplier'
  | 'status'
  | 'receipt_date'
  | 'c12_voucher_no';

export function AssetsView({
  lang,
  assets,
  filteredAssets,
  kpis,
  filterOptions,
  searchQuery,
  statusFilter,
  deviceTypeFilter,
  beneficiaryFilter,
  supplierFilter,
  sortKey,
  sortDir,
  selectedAssetId,
  selectedAsset,
  drawerOpen,
  hasActiveFilters,
  density,
  pageSize,
  searchInputRef,
  onSearchChange,
  onStatusFilterChange,
  onDeviceTypeFilterChange,
  onBeneficiaryFilterChange,
  onSupplierFilterChange,
  onClearFilters,
  onToggleSort,
  onSelectAsset,
  onOpenDrawer,
  onAddAsset,
  onEditAsset,
  onDeleteAsset,
  onOpenTicket,
  onViewHistory,
  onCopyText,
  onImportJson,
  onExportExcel,
  onExportCsv,
  onExportPdf,
  onPrintA4,
  onBackup,
  onDensityChange,
  onPageSizeChange,
}: {
  lang: Language;
  assets: Asset[];
  filteredAssets: Asset[];
  kpis: { total: number; assigned: number; inStock: number; maint: number; retired: number };
  filterOptions: { beneficiaries: string[]; suppliers: string[]; deviceTypes: string[] };
  searchQuery: string;
  statusFilter: string;
  deviceTypeFilter: string;
  beneficiaryFilter: string;
  supplierFilter: string;
  sortKey: SortKey;
  sortDir: 'asc' | 'desc';
  selectedAssetId: number | null;
  selectedAsset: Asset | null;
  drawerOpen: boolean;
  hasActiveFilters: boolean;
  density: RowDensity;
  pageSize: number;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onSearchChange: (val: string) => void;
  onStatusFilterChange: (val: string) => void;
  onDeviceTypeFilterChange: (val: string) => void;
  onBeneficiaryFilterChange: (val: string) => void;
  onSupplierFilterChange: (val: string) => void;
  onClearFilters: () => void;
  onToggleSort: (key: SortKey) => void;
  onSelectAsset: (id: number | null) => void;
  onOpenDrawer: (id: number) => void;
  onAddAsset: () => void;
  onEditAsset: (asset: Asset) => void;
  onDeleteAsset: (asset: Asset) => void;
  onOpenTicket: () => void;
  onViewHistory: (asset: Asset) => void;
  onCopyText: (text: string, label: string) => void;
  onImportJson: () => void;
  onExportExcel: () => void;
  onExportCsv: () => void;
  onExportPdf: () => void;
  onPrintA4: () => void;
  onBackup: () => void;
  onDensityChange: (density: RowDensity) => void;
  onPageSizeChange: (size: number) => void;
}) {
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [page, setPage] = useState(1);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, statusFilter, deviceTypeFilter, beneficiaryFilter, supplierFilter, sortKey, sortDir, pageSize]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenuOpen(false);
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [exportMenuOpen]);

  const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(filteredAssets.length / pageSize)) : 1;
  const safePage = Math.min(Math.max(1, page), totalPages);
  const visibleAssets = useMemo(() => {
    if (pageSize <= 0) return filteredAssets;
    const start = (safePage - 1) * pageSize;
    return filteredAssets.slice(start, start + pageSize);
  }, [filteredAssets, pageSize, safePage]);

  const columns: { key: SortKey; label: string; align?: 'center' | 'start'; width?: string }[] = [
    { key: 'id', label: '#', align: 'center', width: 'w-14' },
    { key: 'serial_number', label: tr(lang, 'الرقم التسلسلي', 'Serial No.', 'N° de série'), align: 'start' },
    { key: 'designation', label: tr(lang, 'التعيين', 'Designation', 'Désignation'), align: 'start' },
    { key: 'device_type', label: tr(lang, 'الصنف', 'Category', 'Catégorie'), align: 'center' },
    { key: 'beneficiary', label: tr(lang, 'المستفيد', 'Beneficiary', 'Bénéficiaire'), align: 'start' },
    { key: 'supplier', label: tr(lang, 'المزود', 'Supplier', 'Fournisseur'), align: 'start' },
    { key: 'status', label: tr(lang, 'الحالة', 'Status', 'Statut'), align: 'center' },
    { key: 'receipt_date', label: tr(lang, 'الاستلام', 'Received', 'Réception'), align: 'center' },
    { key: 'c12_voucher_no', label: tr(lang, 'سند C12', 'C12 Voucher', 'Bon C12'), align: 'center' },
  ];

  const activeChips: { label: string; onClear: () => void }[] = [];
  if (deviceTypeFilter) {
    activeChips.push({
      label: `${tr(lang, 'الصنف', 'Category', 'Catégorie')}: ${formatDeviceType(deviceTypeFilter, lang)}`,
      onClear: () => onDeviceTypeFilterChange(''),
    });
  }
  if (statusFilter) {
    activeChips.push({
      label: `${tr(lang, 'الحالة', 'Status', 'Statut')}: ${formatStatus(statusFilter as Asset['status'], lang)}`,
      onClear: () => onStatusFilterChange(''),
    });
  }
  if (beneficiaryFilter) {
    activeChips.push({
      label: `${tr(lang, 'المستفيد', 'Beneficiary', 'Bénéficiaire')}: ${beneficiaryFilter}`,
      onClear: () => onBeneficiaryFilterChange(''),
    });
  }
  if (supplierFilter) {
    activeChips.push({
      label: `${tr(lang, 'المزود', 'Supplier', 'Fournisseur')}: ${supplierFilter}`,
      onClear: () => onSupplierFilterChange(''),
    });
  }

  return (
    <div key="assets" className="page-transition relative flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3.5 lg:p-4">
      {/* Unified Single Card Workspace */}
      <div className="surface-card flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Compact Action & KPI Header Row */}
        <div
          className="no-print flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b px-3.5 py-2.5"
          style={{ borderColor: 'var(--office-border)', backgroundColor: 'var(--office-chrome)' }}
        >
          {/* Quiet Clickable Status Pills */}
          <div className="flex flex-wrap items-center gap-1.5 text-[0.8rem]">
            <button
              type="button"
              onClick={() => onStatusFilterChange('')}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold transition-colors ${
                !statusFilter
                  ? 'border-[var(--office-accent)] bg-[var(--office-accent-soft)] text-[var(--office-accent-text)]'
                  : 'border-[var(--office-border)] bg-[var(--office-surface)] text-[var(--office-secondary)] hover:bg-[var(--office-row-hover)]'
              }`}
            >
              <span>{tr(lang, 'الكل', 'All', 'Tous')}</span>
              <span className="font-mono-tabular font-bold">{formatNumber(kpis.total, lang)}</span>
            </button>
            <button
              type="button"
              onClick={() => onStatusFilterChange(statusFilter === 'قيد الاستغلال' ? '' : 'قيد الاستغلال')}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold transition-colors ${
                statusFilter === 'قيد الاستغلال'
                  ? 'border-[var(--status-assigned)] bg-[var(--status-assigned-bg)] text-[var(--status-assigned)]'
                  : 'border-[var(--office-border)] bg-[var(--office-surface)] text-[var(--office-secondary)] hover:bg-[var(--office-row-hover)]'
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--status-assigned)' }} />
              <span>{formatStatus('قيد الاستغلال', lang)}</span>
              <span className="font-mono-tabular font-bold">{formatNumber(kpis.assigned, lang)}</span>
            </button>
            <button
              type="button"
              onClick={() => onStatusFilterChange(statusFilter === 'في المخزن' ? '' : 'في المخزن')}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold transition-colors ${
                statusFilter === 'في المخزن'
                  ? 'border-[var(--status-stock)] bg-[var(--status-stock-bg)] text-[var(--status-stock)]'
                  : 'border-[var(--office-border)] bg-[var(--office-surface)] text-[var(--office-secondary)] hover:bg-[var(--office-row-hover)]'
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--status-stock)' }} />
              <span>{formatStatus('في المخزن', lang)}</span>
              <span className="font-mono-tabular font-bold">{formatNumber(kpis.inStock, lang)}</span>
            </button>
            <button
              type="button"
              onClick={() => onStatusFilterChange(statusFilter === 'قيد الصيانة' ? '' : 'قيد الصيانة')}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold transition-colors ${
                statusFilter === 'قيد الصيانة'
                  ? 'border-[var(--status-maint)] bg-[var(--status-maint-bg)] text-[var(--status-maint)]'
                  : 'border-[var(--office-border)] bg-[var(--office-surface)] text-[var(--office-secondary)] hover:bg-[var(--office-row-hover)]'
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--status-maint)' }} />
              <span>{formatStatus('قيد الصيانة', lang)}</span>
              <span className="font-mono-tabular font-bold">{formatNumber(kpis.maint, lang)}</span>
            </button>
          </div>

          {/* Right Toolbar Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={onImportJson} className="btn-secondary">
              <FileJson className="accent-text h-3.5 w-3.5" />
              <span className="hidden sm:inline">{tr(lang, 'استيراد JSON', 'Import JSON', 'Importer')}</span>
            </button>

            <div className="relative" ref={exportMenuRef}>
              <button
                type="button"
                aria-expanded={exportMenuOpen}
                aria-haspopup="menu"
                onClick={() => setExportMenuOpen((v) => !v)}
                className="btn-secondary"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{tr(lang, 'تصدير وطباعة', 'Export', 'Exporter')}</span>
                <ChevronDown className={`h-3.5 w-3.5 opacity-70 transition-transform ${exportMenuOpen ? 'rotate-180' : ''}`} />
              </button>
              {exportMenuOpen && (
                <div
                  role="menu"
                  className="menu-drop-in absolute end-0 top-[calc(100%+5px)] z-30 w-52 overflow-hidden rounded-lg border p-1"
                  style={{
                    borderColor: 'var(--office-border-strong)',
                    backgroundColor: 'var(--office-surface-elevated)',
                    boxShadow: 'var(--office-shadow-lg)',
                  }}
                >
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onExportExcel();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-start text-[0.84rem] font-medium transition-colors hover:bg-[var(--office-row-hover)]"
                  >
                    <FileSpreadsheet className="h-4 w-4" style={{ color: 'var(--status-stock)' }} />
                    <span>{tr(lang, 'تصدير Excel (.xlsx)', 'Export Excel (.xlsx)', 'Exporter Excel (.xlsx)')}</span>
                  </button>
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onExportCsv();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-start text-[0.84rem] font-medium transition-colors hover:bg-[var(--office-row-hover)]"
                  >
                    <FileDown className="h-4 w-4" style={{ color: 'var(--office-muted)' }} />
                    <span>{tr(lang, 'تصدير CSV', 'Export CSV', 'Exporter CSV')}</span>
                  </button>
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onExportPdf();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-start text-[0.84rem] font-medium transition-colors hover:bg-[var(--office-row-hover)]"
                  >
                    <FileText className="h-4 w-4" style={{ color: 'var(--status-danger)' }} />
                    <span>{tr(lang, 'تصدير PDF (A4)', 'Export PDF (A4)', 'Exporter PDF (A4)')}</span>
                  </button>
                  <div className="my-1 h-px" style={{ backgroundColor: 'var(--office-gridline)' }} />
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onPrintA4();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-start text-[0.84rem] font-medium transition-colors hover:bg-[var(--office-row-hover)]"
                  >
                    <Printer className="h-4 w-4" style={{ color: 'var(--office-secondary)' }} />
                    <span>{tr(lang, 'طباعة A4 عرضي', 'Print A4 Landscape', 'Imprimer A4')}</span>
                  </button>
                </div>
              )}
            </div>

            <button type="button" onClick={onBackup} className="btn-secondary" title={tr(lang, 'نسخ احتياطي', 'Backup', 'Sauvegarder')}>
              <Save className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{tr(lang, 'نسخ احتياطي', 'Backup', 'Sauvegarder')}</span>
            </button>

            <button type="button" onClick={onAddAsset} className="btn-primary">
              <Plus className="h-4 w-4" />
              <span>{tr(lang, 'إضافة جهاز', 'Add Asset', 'Ajouter')}</span>
            </button>
          </div>
        </div>

        {/* Clean Wrapping Search & Filters Row (Zero Horizontal Overflow) */}
        <div
          className="no-print flex shrink-0 flex-wrap items-center gap-2 border-b px-3.5 py-2.5"
          style={{ borderColor: 'var(--office-gridline)', backgroundColor: 'var(--office-surface)' }}
        >
          <div className="relative min-w-[200px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 start-2.5 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--office-muted)' }}
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={tr(
                lang,
                'بحث بالرقم التسلسلي، التعيين، المستفيد، أو سند C12... (Ctrl+F)',
                'Search serial, designation, beneficiary, or C12... (Ctrl+F)',
                'Rechercher N° série, désignation, bénéficiaire ou C12... (Ctrl+F)'
              )}
              aria-label={tr(lang, 'بحث في العتاد', 'Search assets', 'Rechercher')}
              className={`input-field w-full ps-8 ${searchQuery ? 'pe-8' : 'pe-3'}`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label={tr(lang, 'مسح البحث', 'Clear search', 'Effacer la recherche')}
                className="absolute top-1/2 end-1.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded transition-colors hover:bg-[var(--office-row-hover)]"
                style={{ color: 'var(--office-muted)' }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={deviceTypeFilter}
            onChange={(e) => onDeviceTypeFilterChange(e.target.value)}
            aria-label={tr(lang, 'تصفية حسب الصنف', 'Filter by category', 'Filtrer par catégorie')}
            className="input-field max-w-[11rem] font-medium"
          >
            <option value="">{tr(lang, 'كل الأصناف', 'All Categories', 'Toutes catégories')}</option>
            {filterOptions.deviceTypes.map((dt) => (
              <option key={dt} value={dt}>
                {formatDeviceType(dt, lang)}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            aria-label={tr(lang, 'تصفية حسب الحالة', 'Filter by status', 'Filtrer par statut')}
            className="input-field max-w-[10.5rem] font-medium"
          >
            <option value="">{tr(lang, 'كل الحالات', 'All Statuses', 'Tous statuts')}</option>
            {ASSET_STATUSES.map((s) => (
              <option key={s} value={s}>
                {formatStatus(s, lang)}
              </option>
            ))}
          </select>

          <select
            value={beneficiaryFilter}
            onChange={(e) => onBeneficiaryFilterChange(e.target.value)}
            aria-label={tr(lang, 'تصفية حسب المستفيد', 'Filter by beneficiary', 'Filtrer par bénéficiaire')}
            className="input-field max-w-[11rem] font-medium"
          >
            <option value="">{tr(lang, 'كل المستفيدين', 'All Beneficiaries', 'Tous bénéficiaires')}</option>
            {filterOptions.beneficiaries.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            value={supplierFilter}
            onChange={(e) => onSupplierFilterChange(e.target.value)}
            aria-label={tr(lang, 'تصفية حسب المزود', 'Filter by supplier', 'Filtrer par fournisseur')}
            className="input-field max-w-[10.5rem] font-medium"
          >
            <option value="">{tr(lang, 'كل المزودين', 'All Suppliers', 'Tous fournisseurs')}</option>
            {filterOptions.suppliers.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button type="button" onClick={onClearFilters} className="btn-ghost accent-text h-[2.3rem] px-2.5 text-xs font-semibold">
              <X className="h-3.5 w-3.5" />
              <span>{tr(lang, 'مسح', 'Clear', 'Effacer')}</span>
            </button>
          )}
        </div>

        {/* Active Filter Chips */}
        {activeChips.length > 0 && (
          <div
            className="no-print flex shrink-0 flex-wrap items-center gap-1.5 border-b px-3.5 py-1.5 text-[0.76rem]"
            style={{ borderColor: 'var(--office-gridline)', backgroundColor: 'var(--office-chrome)' }}
          >
            {activeChips.map((chip) => (
              <span
                key={chip.label}
                className="accent-soft-bg accent-text inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={chip.onClear}
                  className="rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
                  aria-label={tr(lang, 'إزالة الفلتر', 'Remove filter', 'Retirer le filtre')}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Eye-Friendly Data Grid */}
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="data-grid">
            <thead>
              <tr>
                {columns.map((col) => {
                  const activeSort = sortKey === col.key;
                  return (
                    <th
                      key={col.key}
                      onClick={() => onToggleSort(col.key)}
                      className={`sortable ${col.width ?? ''} ${
                        col.align === 'center' ? 'text-center' : 'text-start'
                      }`}
                    >
                      <div
                        className={`inline-flex items-center gap-1 ${
                          col.align === 'center' ? 'justify-center' : ''
                        }`}
                      >
                        <span>{col.label}</span>
                        {activeSort &&
                          (sortDir === 'asc' ? (
                            <ArrowUp className="accent-text h-3.5 w-3.5" />
                          ) : (
                            <ArrowDown className="accent-text h-3.5 w-3.5" />
                          ))}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visibleAssets.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-16 text-center">
                    <div className="mx-auto flex max-w-md flex-col items-center gap-3">
                      <div className="empty-icon-frame h-12 w-12">
                        <Table2 className="h-6 w-6" />
                      </div>
                      <div className="text-[0.98rem] font-bold">
                        {assets.length === 0
                          ? tr(lang, 'لا توجد سجلات عتاد بعد', 'No assets recorded yet', 'Aucun équipement enregistré')
                          : tr(lang, 'لا توجد نتائج مطابقة', 'No matching records', 'Aucun résultat correspondant')}
                      </div>
                      <p className="text-[0.84rem]" style={{ color: 'var(--office-muted)' }}>
                        {assets.length === 0
                          ? tr(
                              lang,
                              'ابدأ بإضافة أول جهاز أو استورد بياناتك مباشرة من ملف JSON.',
                              'Add your first device or import your inventory from a JSON file.',
                              'Ajoutez votre premier équipement ou importez un fichier JSON.'
                            )
                          : tr(
                              lang,
                              'جرّب تعديل عبارة البحث أو مسح الفلاتر الحالية.',
                              'Try adjusting your search query or clearing the active filters.',
                              'Essayez de modifier la recherche ou d’effacer les filtres.'
                            )}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                        {assets.length === 0 ? (
                          <>
                            <button type="button" onClick={onAddAsset} className="btn-primary">
                              <Plus className="h-4 w-4" />
                              <span>{tr(lang, 'إضافة أول جهاز', 'Add First Asset', 'Ajouter un équipement')}</span>
                            </button>
                            <button type="button" onClick={onImportJson} className="btn-secondary">
                              <FileJson className="accent-text h-4 w-4" />
                              <span>{tr(lang, 'استيراد JSON', 'Import JSON', 'Importer JSON')}</span>
                            </button>
                          </>
                        ) : (
                          <button type="button" onClick={onClearFilters} className="btn-secondary">
                            {tr(lang, 'مسح كل الفلاتر', 'Clear all filters', 'Effacer les filtres')}
                          </button>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                visibleAssets.map((a) => {
                  const selected = a.id === selectedAssetId;
                  return (
                    <tr
                      key={a.id}
                      onClick={() => onSelectAsset(a.id)}
                      onDoubleClick={() => onOpenDrawer(a.id)}
                      className={`group cursor-pointer ${selected ? 'row-selected' : ''}`}
                    >
                      <td
                        className="font-mono-tabular text-center text-[0.8rem]"
                        style={{ color: 'var(--office-muted)' }}
                      >
                        {a.id}
                      </td>
                      <td dir="ltr" className="font-latin text-start font-semibold whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span>{a.serial_number}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onCopyText(
                                a.serial_number,
                                tr(lang, 'الرقم التسلسلي', 'Serial', 'N° de série')
                              );
                            }}
                            className="rounded p-1 opacity-0 transition-opacity hover:bg-[var(--office-chrome)] hover:text-[var(--office-accent)] group-hover:opacity-100 focus:opacity-100"
                            style={{ color: 'var(--office-muted)' }}
                            title={tr(lang, 'نسخ', 'Copy', 'Copier')}
                            aria-label={tr(lang, 'نسخ الرقم التسلسلي', 'Copy serial number', 'Copier le N° de série')}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className={`text-start font-medium ${hasArabic(a.designation) ? '' : 'font-latin'}`}>
                        <div className="max-w-[22rem] truncate" title={a.designation}>
                          {a.designation}
                        </div>
                      </td>
                      <td className="text-center whitespace-nowrap" style={{ color: 'var(--office-secondary)' }}>
                        {formatDeviceType(a.device_type || DEFAULT_DEVICE_TYPE, lang)}
                      </td>
                      <td className="text-start">
                        <div className="max-w-[14rem] truncate" title={a.beneficiary}>
                          {a.beneficiary || <span style={{ color: 'var(--office-muted)' }}>—</span>}
                        </div>
                      </td>
                      <td className="text-start">
                        <div className="max-w-[13rem] truncate" title={a.supplier}>
                          {a.supplier || <span style={{ color: 'var(--office-muted)' }}>—</span>}
                        </div>
                      </td>
                      <td className="text-center whitespace-nowrap">
                        <AssetStatusBadge status={a.status} lang={lang} />
                      </td>
                      <td
                        dir="ltr"
                        className="font-mono-tabular text-center whitespace-nowrap"
                        style={{ color: 'var(--office-secondary)' }}
                      >
                        {a.receipt_date || '—'}
                      </td>
                      <td dir="ltr" className="font-mono-tabular text-center font-medium whitespace-nowrap">
                        {a.c12_voucher_no ? (
                          <div className="inline-flex items-center gap-1">
                            <span>{a.c12_voucher_no}</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onCopyText(
                                  a.c12_voucher_no,
                                  tr(lang, 'سند C12', 'C12', 'Bon C12')
                                );
                              }}
                              className="rounded p-1 opacity-0 transition-opacity hover:bg-[var(--office-chrome)] hover:text-[var(--office-accent)] group-hover:opacity-100 focus:opacity-100"
                              style={{ color: 'var(--office-muted)' }}
                              title={tr(lang, 'نسخ', 'Copy', 'Copier')}
                              aria-label={tr(lang, 'نسخ رقم سند C12', 'Copy C12 voucher', 'Copier le bon C12')}
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </div>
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

        {/* Pagination & Density Footer */}
        <PaginationBar
          lang={lang}
          totalItems={filteredAssets.length}
          page={safePage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={onPageSizeChange}
          density={density}
          onDensityChange={onDensityChange}
        />
      </div>

      {/* Floating Contextual Bar when a row is selected */}
      {selectedAsset && !drawerOpen && (
        <div
          className="no-print float-bar-in fixed bottom-12 left-1/2 z-30 flex max-w-[94vw] items-center gap-1.5 rounded-xl border px-2.5 py-1.5"
          style={{
            borderColor: 'var(--office-border-strong)',
            backgroundColor: 'var(--office-surface-elevated)',
            boxShadow: 'var(--office-shadow-lg)',
          }}
        >
          <span
            dir="ltr"
            className="font-latin hidden max-w-[140px] truncate px-2 text-[0.82rem] font-semibold sm:inline"
          >
            {selectedAsset.serial_number}
          </span>
          <span
            className="hidden h-5 w-px sm:inline-block"
            style={{ backgroundColor: 'var(--office-border)' }}
          />
          <button type="button" onClick={() => onOpenDrawer(selectedAsset.id)} className="btn-primary h-8 px-3 text-[0.8rem]">
            <Eye className="h-3.5 w-3.5" />
            <span>{tr(lang, 'معاينة', 'Inspect', 'Détails')}</span>
          </button>
          <button type="button" onClick={() => onEditAsset(selectedAsset)} className="btn-secondary h-8 px-2.5 text-[0.8rem]">
            <Pencil className="h-3.5 w-3.5" />
            <span>{tr(lang, 'تعديل', 'Edit', 'Modifier')}</span>
          </button>
          <button type="button" onClick={onOpenTicket} className="btn-secondary h-8 px-2.5 text-[0.8rem]">
            <Wrench className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{tr(lang, 'صيانة', 'Ticket', 'Ticket')}</span>
          </button>
          <button type="button" onClick={() => onViewHistory(selectedAsset)} className="btn-secondary h-8 px-2.5 text-[0.8rem]">
            <History className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{tr(lang, 'السجل', 'History', 'Historique')}</span>
          </button>
          <button
            type="button"
            onClick={() => onDeleteAsset(selectedAsset)}
            className="btn-secondary btn-danger h-8 px-2.5"
            title={tr(lang, 'حذف', 'Delete', 'Supprimer')}
            aria-label={tr(lang, 'حذف الجهاز', 'Delete asset', 'Supprimer')}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onSelectAsset(null)}
            className="btn-ghost h-8 w-8 px-0"
            title={tr(lang, 'إلغاء التحديد', 'Deselect', 'Désélectionner')}
            aria-label={tr(lang, 'إلغاء التحديد', 'Deselect', 'Désélectionner')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
