import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Database,
  Eye,
  FileDown,
  FileJson,
  FileSpreadsheet,
  FileText,
  Globe,
  History,
  KeyRound,
  LayoutDashboard,
  Menu,
  Moon,
  Palette,
  PanelLeftClose,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Settings,
  Sun,
  Table2,
  Trash2,
  UserCog,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { AvatarBadge } from './components/AvatarBadge';
import {
  AssetModal,
  BeneficiaryModal,
  ConfirmDialog,
  DeviceHistoryModal,
  EditProfileModal,
  ModalShell,
  OpenTicketModal,
  ResolveTicketModal,
  SupplierModal,
} from './components/Modals';
import {
  AssetDetailsDrawer,
  CommandPalette,
  DonutStatusChart,
  statusChipClass,
} from './components/WorldClassUI';
import {
  DesktopAccountDTO,
  DesktopBootstrapDTO,
  DesktopJsonAnalysisDTO,
  PyWebViewApi,
  waitForDesktopApi,
} from './desktopBridge';
import {
  APP_VERSION_LABEL,
  DEFAULT_DB_DISPLAY_PATH,
  ParsedJsonImport,
  analyzeJsonImport,
  applyJsonImport,
  createEmptyWorkspace,
  downloadAssetsCsv,
  downloadAssetsExcel,
  downloadAssetsPdf,
  downloadDatabaseBackup,
  loadMultiStore,
  saveMultiStore,
} from './storage';
import {
  ASSET_STATUSES,
  AccountEntry,
  Asset,
  AssetStatus,
  Beneficiary,
  BeneficiaryHistoryEntry,
  DEFAULT_DEVICE_TYPE,
  DEVICE_TYPES,
  ImportSummary,
  Language,
  MaintenanceLog,
  MultiAccountStore,
  RouteKey,
  SnsiStoreState,
  Supplier,
  ThemeMode,
  ThemePreset,
  UserAccount,
  formatStatus,
  hasArabic,
} from './types';

type SortKey =
  | 'id'
  | 'serial_number'
  | 'designation'
  | 'device_type'
  | 'beneficiary'
  | 'supplier'
  | 'status'
  | 'receipt_date'
  | 'c12_voucher_no';

const STATUS_DOT: Record<AssetStatus, string> = {
  'في المخزن': 'bg-[#107C41]',
  'قيد الاستغلال': 'bg-[#0078D4]',
  'قيد الصيانة': 'bg-[#D83B01]',
  'خارج الخدمة': 'bg-[#7A7574]',
};

function dtoToAccountEntry(dto: DesktopAccountDTO): AccountEntry {
  return {
    profile: {
      id: dto.id,
      firstName: dto.firstName,
      lastName: dto.lastName,
      username: dto.username,
      role: dto.role,
      avatarUrl: dto.avatarUrl,
      passwordHash: '',
      createdAt: dto.createdAt,
      assetCount: dto.assetCount,
    },
    workspace: createEmptyWorkspace(dto.language, dto.theme, dto.preset),
  };
}

export default function App() {
  const [desktopApi, setDesktopApi] = useState<PyWebViewApi | null>(null);
  const [bootReady, setBootReady] = useState(false);
  const [bootstrap, setBootstrap] = useState<DesktopBootstrapDTO | null>(null);

  const [multiStore, setMultiStore] = useState<MultiAccountStore>(() => loadMultiStore());
  const [guestLang, setGuestLang] = useState<Language>('ar');
  const [guestTheme, setGuestTheme] = useState<ThemeMode>('light');
  const [guestPreset, setGuestPreset] = useState<ThemePreset>('fluent_blue');

  const [route, setRoute] = useState<RouteKey>('assets');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'err' } | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [deviceTypeFilter, setDeviceTypeFilter] = useState('');
  const [beneficiaryFilter, setBeneficiaryFilter] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('id');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedAssetId, setSelectedAssetId] = useState<number | null>(null);

  // Sub-view filters
  const [benSearch, setBenSearch] = useState('');
  const [supSearch, setSupSearch] = useState('');
  const [maintFilter, setMaintFilter] = useState<'' | 'مفتوح' | 'منجز'>('');

  // Modals
  const [assetModal, setAssetModal] = useState<{ open: boolean; editing: Asset | null }>({
    open: false,
    editing: null,
  });
  const [beneficiaryModal, setBeneficiaryModal] = useState<{
    open: boolean;
    editing: Beneficiary | null;
  }>({ open: false, editing: null });
  const [supplierModal, setSupplierModal] = useState<{
    open: boolean;
    editing: Supplier | null;
  }>({ open: false, editing: null });
  const [deleteTarget, setDeleteTarget] = useState<Asset | null>(null);
  const [deleteBenTarget, setDeleteBenTarget] = useState<Beneficiary | null>(null);
  const [deleteSupTarget, setDeleteSupTarget] = useState<Supplier | null>(null);
  const [historyData, setHistoryData] = useState<{
    asset: Asset;
    beneficiaryHistory: BeneficiaryHistoryEntry[];
    maintenanceLogs: MaintenanceLog[];
  } | null>(null);
  const [openTicketModal, setOpenTicketModal] = useState(false);
  const [resolveTicketTarget, setResolveTicketTarget] = useState<MaintenanceLog | null>(null);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [pendingWebImport, setPendingWebImport] = useState<ParsedJsonImport | null>(null);
  const [pendingDesktopImport, setPendingDesktopImport] = useState<DesktopJsonAnalysisDTO | null>(
    null
  );
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);

  // Password change state (Settings)
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwMsg, setPwMsg] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  const desktopMode = desktopApi !== null;
  const dbPath = bootstrap?.db_path || DEFAULT_DB_DISPLAY_PATH;
  const versionLabel = bootstrap?.version || APP_VERSION_LABEL;

  const activeEntry = useMemo(
    () =>
      multiStore.activeAccountId
        ? multiStore.accounts.find((a) => a.profile.id === multiStore.activeAccountId) ?? null
        : null,
    [multiStore]
  );

  const activeLang: Language = activeEntry ? activeEntry.workspace.settings.language : guestLang;
  const activeTheme: ThemeMode = activeEntry ? activeEntry.workspace.settings.theme : guestTheme;
  const activePreset: ThemePreset = activeEntry
    ? activeEntry.workspace.settings.preset
    : guestPreset;
  const isAr = activeLang === 'ar';

  const showToast = useCallback((msg: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ msg, kind });
    window.setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3200);
  }, []);

  // Boot: Detect PyWebView desktop API or use localStorage preview fallback
  useEffect(() => {
    let mounted = true;
    waitForDesktopApi(1400).then(async (api) => {
      if (!mounted) return;
      if (api) {
        setDesktopApi(api);
        try {
          const res = await api.get_bootstrap();
          if (res.ok && res.data && mounted) {
            setBootstrap(res.data);
            const accounts = res.data.accounts.map(dtoToAccountEntry);
            const activeId = res.data.active_account_id || accounts[0]?.profile.id || null;
            let ws = res.data.workspace ?? null;
            if (!ws && activeId) {
              const wsRes = await api.get_workspace_data();
              if (wsRes.ok && wsRes.data) {
                ws = wsRes.data;
              }
            }
            const hydratedAccounts = accounts.map((acc) =>
              acc.profile.id === activeId && ws
                ? {
                    ...acc,
                    profile: { ...acc.profile, assetCount: ws.assets.length },
                    workspace: {
                      ...acc.workspace,
                      assets: ws.assets,
                      beneficiaries: ws.beneficiaries,
                      suppliers: ws.suppliers ?? acc.workspace.suppliers ?? [],
                      maintenanceLogs: ws.maintenance_logs,
                    },
                  }
                : acc
            );
            if (activeId && hydratedAccounts.length > 0) {
              setMultiStore({ accounts: hydratedAccounts, activeAccountId: activeId });
            }
          }
        } catch {
          // Keep safe fallback state
        }
      }
      if (mounted) setBootReady(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Persist localStorage in web preview mode only
  useEffect(() => {
    if (!desktopMode && bootReady) {
      saveMultiStore(multiStore);
    }
  }, [multiStore, desktopMode, bootReady]);

  // Apply lang, dir, theme, and preset onto <html>
  useEffect(() => {
    const html = document.documentElement;
    html.lang = activeLang;
    html.dir = activeLang === 'ar' ? 'rtl' : 'ltr';
    html.dataset.preset = activePreset;
    if (activeTheme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
  }, [activeLang, activeTheme, activePreset]);

  const applyDesktopWorkspace = useCallback(
    (
      accountId: string,
      ws: {
        assets: Asset[];
        beneficiaries: Beneficiary[];
        suppliers?: Supplier[];
        maintenance_logs: MaintenanceLog[];
      }
    ) => {
      setMultiStore((prev) => ({
        ...prev,
        activeAccountId: accountId,
        accounts: prev.accounts.map((acc) =>
          acc.profile.id === accountId
            ? {
                ...acc,
                profile: { ...acc.profile, assetCount: ws.assets.length },
                workspace: {
                  ...acc.workspace,
                  assets: ws.assets,
                  beneficiaries: ws.beneficiaries,
                  suppliers: ws.suppliers ?? acc.workspace.suppliers ?? [],
                  maintenanceLogs: ws.maintenance_logs,
                },
              }
            : acc
        ),
      }));
    },
    []
  );

  const updateActiveWorkspace = useCallback(
    (updater: (ws: SnsiStoreState) => SnsiStoreState) => {
      setMultiStore((prev) => {
        if (!prev.activeAccountId) return prev;
        return {
          ...prev,
          accounts: prev.accounts.map((acc) =>
            acc.profile.id === prev.activeAccountId
              ? { ...acc, workspace: updater(acc.workspace) }
              : acc
          ),
        };
      });
    },
    []
  );

  const assets = activeEntry?.workspace.assets ?? [];
  const beneficiaries = activeEntry?.workspace.beneficiaries ?? [];
  const suppliersList = activeEntry?.workspace.suppliers ?? [];
  const maintenanceLogs = activeEntry?.workspace.maintenanceLogs ?? [];

  const filterOptions = useMemo(() => {
    const bens = Array.from(
      new Set([
        ...beneficiaries.map((b) => b.name),
        ...assets.map((a) => a.beneficiary).filter(Boolean),
      ])
    ).sort();
    const suppliers = Array.from(
      new Set([
        ...suppliersList.map((s) => s.name),
        ...assets.map((a) => a.supplier).filter(Boolean),
      ])
    ).sort();
    const deviceTypes = Array.from(
      new Set([...DEVICE_TYPES, ...assets.map((a) => a.device_type).filter(Boolean)])
    );
    return { beneficiaries: bens, suppliers, deviceTypes };
  }, [assets, beneficiaries, suppliersList]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = assets.filter((a) => {
      if (statusFilter && a.status !== statusFilter) return false;
      if (deviceTypeFilter && (a.device_type || DEFAULT_DEVICE_TYPE) !== deviceTypeFilter) {
        return false;
      }
      if (beneficiaryFilter && a.beneficiary !== beneficiaryFilter) return false;
      if (supplierFilter && a.supplier !== supplierFilter) return false;
      if (q) {
        const hay = `${a.id} ${a.serial_number} ${a.designation} ${a.device_type} ${a.beneficiary} ${a.supplier} ${a.c12_voucher_no} ${a.status}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'id') {
        cmp = a.id - b.id;
      } else {
        cmp = String(a[sortKey] || '').localeCompare(String(b[sortKey] || ''), isAr ? 'ar' : 'en', {
          numeric: true,
        });
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [assets, searchQuery, statusFilter, deviceTypeFilter, beneficiaryFilter, supplierFilter, sortKey, sortDir, isAr]);

  const selectedAsset = useMemo(
    () => filteredAssets.find((a) => a.id === selectedAssetId) ?? null,
    [filteredAssets, selectedAssetId]
  );

  const kpis = useMemo(() => {
    let assigned = 0;
    let inStock = 0;
    let maint = 0;
    let retired = 0;
    for (const a of assets) {
      if (a.status === 'قيد الاستغلال') assigned += 1;
      else if (a.status === 'في المخزن') inStock += 1;
      else if (a.status === 'قيد الصيانة') maint += 1;
      else retired += 1;
    }
    return { total: assets.length, assigned, inStock, maint, retired };
  }, [assets]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const dt of DEVICE_TYPES) map.set(dt, 0);
    for (const a of assets) {
      const k = a.device_type || DEFAULT_DEVICE_TYPE;
      map.set(k, (map.get(k) ?? 0) + 1);
    }
    return Array.from(map.entries());
  }, [assets]);

  const topSuppliers = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of assets) {
      if (a.supplier?.trim()) {
        const k = a.supplier.trim();
        map.set(k, (map.get(k) ?? 0) + 1);
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [assets]);

  const topBeneficiaries = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of assets) {
      if (a.beneficiary?.trim()) {
        const k = a.beneficiary.trim();
        map.set(k, (map.get(k) ?? 0) + 1);
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [assets]);

  const recentAssets = useMemo(
    () => [...assets].sort((a, b) => b.id - a.id).slice(0, 5),
    [assets]
  );

  const recentMaint = useMemo(
    () => [...maintenanceLogs].sort((a, b) => b.id - a.id).slice(0, 5),
    [maintenanceLogs]
  );

  const handleCopyText = useCallback(
    (text: string, label: string) => {
      if (!text) return;
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
      }
      showToast(isAr ? `تم نسخ ${label}: ${text}` : `Copied ${label}: ${text}`);
    },
    [isAr, showToast]
  );

  // Close export dropdown on outside click
  useEffect(() => {
    if (!exportMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, [exportMenuOpen]);

  // Global keyboard shortcuts (Ctrl+K Command Palette + Excel navigation + Esc + Ctrl+F)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        if (commandOpen) {
          setCommandOpen(false);
          return;
        }
        if (exportMenuOpen) {
          setExportMenuOpen(false);
          return;
        }
        if (assetModal.open) {
          setAssetModal({ open: false, editing: null });
          return;
        }
        if (beneficiaryModal.open) {
          setBeneficiaryModal({ open: false, editing: null });
          return;
        }
        if (supplierModal.open) {
          setSupplierModal({ open: false, editing: null });
          return;
        }
        if (deleteTarget) {
          setDeleteTarget(null);
          return;
        }
        if (deleteBenTarget) {
          setDeleteBenTarget(null);
          return;
        }
        if (deleteSupTarget) {
          setDeleteSupTarget(null);
          return;
        }
        if (historyData) {
          setHistoryData(null);
          return;
        }
        if (openTicketModal) {
          setOpenTicketModal(false);
          return;
        }
        if (resolveTicketTarget) {
          setResolveTicketTarget(null);
          return;
        }
        if (editProfileOpen) {
          setEditProfileOpen(false);
          return;
        }
        if (drawerOpen) {
          setDrawerOpen(false);
          return;
        }
        return;
      }

      if (!activeEntry) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setRoute('assets');
        window.setTimeout(() => searchInputRef.current?.focus(), 30);
        return;
      }

      const tag = (e.target as HTMLElement | null)?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (
        isTyping ||
        route !== 'assets' ||
        commandOpen ||
        assetModal.open ||
        beneficiaryModal.open ||
        supplierModal.open ||
        deleteTarget ||
        historyData
      ) {
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (filteredAssets.length === 0) return;
        e.preventDefault();
        const idx = filteredAssets.findIndex((a) => a.id === selectedAssetId);
        if (e.key === 'ArrowDown') {
          const nextIdx = idx < 0 ? 0 : Math.min(filteredAssets.length - 1, idx + 1);
          setSelectedAssetId(filteredAssets[nextIdx].id);
        } else {
          const nextIdx = idx < 0 ? 0 : Math.max(0, idx - 1);
          setSelectedAssetId(filteredAssets[nextIdx].id);
        }
      } else if (e.key === 'Enter' && selectedAsset) {
        e.preventDefault();
        setAssetModal({ open: true, editing: selectedAsset });
      } else if (e.key === 'Delete' && selectedAsset) {
        e.preventDefault();
        setDeleteTarget(selectedAsset);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeEntry,
    route,
    filteredAssets,
    selectedAssetId,
    selectedAsset,
    assetModal.open,
    beneficiaryModal.open,
    supplierModal.open,
    deleteTarget,
    deleteBenTarget,
    deleteSupTarget,
    historyData,
    openTicketModal,
    resolveTicketTarget,
    editProfileOpen,
    commandOpen,
    exportMenuOpen,
    drawerOpen,
  ]);

  // Helper: active filters for Python backend exports
  const getCurrentFilterPayload = (): Record<string, string> => ({
    quick_search: searchQuery.trim(),
    status_filter: statusFilter,
    device_type_filter: deviceTypeFilter,
    beneficiary_filter: beneficiaryFilter,
    supplier_filter: supplierFilter,
  });

  // Preferences updates
  const handleToggleLanguage = async () => {
    const next: Language = activeLang === 'ar' ? 'en' : 'ar';
    if (!activeEntry) {
      setGuestLang(next);
      return;
    }
    updateActiveWorkspace((ws) => ({ ...ws, settings: { ...ws.settings, language: next } }));
    if (desktopApi) {
      await desktopApi.update_preferences({ language: next });
    }
  };

  const handleToggleTheme = async () => {
    const next: ThemeMode = activeTheme === 'dark' ? 'light' : 'dark';
    if (!activeEntry) {
      setGuestTheme(next);
      return;
    }
    updateActiveWorkspace((ws) => ({ ...ws, settings: { ...ws.settings, theme: next } }));
    if (desktopApi) {
      await desktopApi.update_preferences({ theme: next });
    }
  };

  const handleSetPreset = async (preset: ThemePreset) => {
    if (!activeEntry) {
      setGuestPreset(preset);
      return;
    }
    updateActiveWorkspace((ws) => ({ ...ws, settings: { ...ws.settings, preset } }));
    if (desktopApi) {
      await desktopApi.update_preferences({ preset });
    }
  };

  // CRUD Handlers
  const handleSaveAsset = async (payload: Omit<Asset, 'id'>): Promise<string | null> => {
    if (!activeEntry) return null;
    const editing = assetModal.editing;

    if (desktopApi) {
      const res = editing
        ? await desktopApi.update_asset(editing.id, payload)
        : await desktopApi.create_asset(payload);
      if (!res.ok || !res.data) {
        return res.error || (isAr ? 'حدث خطأ أثناء الحفظ.' : 'Save failed.');
      }
      applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
      setAssetModal({ open: false, editing: null });
      showToast(editing ? (isAr ? 'تم تحديث الجهاز.' : 'Asset updated.') : isAr ? 'تمت إضافة الجهاز.' : 'Asset added.');
      return null;
    }

    if (!editing && assets.some((a) => a.serial_number === payload.serial_number)) {
      return isAr ? 'الرقم التسلسلي موجود مسبقاً.' : 'Serial number already exists.';
    }
    if (editing && assets.some((a) => a.id !== editing.id && a.serial_number === payload.serial_number)) {
      return isAr ? 'الرقم التسلسلي موجود لجهاز آخر.' : 'Serial number already used by another asset.';
    }

    const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
    updateActiveWorkspace((ws) => {
      const nextBen = [...ws.beneficiaries];
      let nextBenId = ws.nextBeneficiaryId;
      if (payload.beneficiary && !nextBen.some((b) => b.name === payload.beneficiary)) {
        nextBen.push({ id: nextBenId++, name: payload.beneficiary, department: '', phone: '', notes: '' });
      }
      const nextSup = [...(ws.suppliers ?? [])];
      let nextSupId = ws.nextSupplierId ?? 1;
      if (payload.supplier && !nextSup.some((s) => s.name === payload.supplier)) {
        nextSup.push({ id: nextSupId++, name: payload.supplier, contact_info: '', phone: '', notes: '' });
      }
      const nextHist = [...ws.beneficiaryHistory];
      let nextHistId = ws.nextBenHistoryId;

      if (editing) {
        if (editing.beneficiary !== payload.beneficiary) {
          nextHist.forEach((h) => {
            if (h.asset_id === editing.id && !h.unassigned_at) h.unassigned_at = nowStr;
          });
          if (payload.beneficiary) {
            nextHist.unshift({
              id: nextHistId++,
              asset_id: editing.id,
              beneficiary_name: payload.beneficiary,
              assigned_at: nowStr,
              unassigned_at: '',
            });
          }
        }
        return {
          ...ws,
          nextBeneficiaryId: nextBenId,
          nextSupplierId: nextSupId,
          nextBenHistoryId: nextHistId,
          beneficiaries: nextBen,
          suppliers: nextSup,
          beneficiaryHistory: nextHist,
          assets: ws.assets.map((a) => (a.id === editing.id ? { ...a, ...payload } : a)),
        };
      }

      const created: Asset = { id: ws.nextAssetId, ...payload };
      if (payload.beneficiary) {
        nextHist.unshift({
          id: nextHistId++,
          asset_id: created.id,
          beneficiary_name: payload.beneficiary,
          assigned_at: payload.receipt_date || nowStr,
          unassigned_at: '',
        });
      }
      return {
        ...ws,
        nextAssetId: ws.nextAssetId + 1,
        nextBeneficiaryId: nextBenId,
        nextSupplierId: nextSupId,
        nextBenHistoryId: nextHistId,
        beneficiaries: nextBen,
        suppliers: nextSup,
        beneficiaryHistory: nextHist,
        assets: [created, ...ws.assets],
      };
    });
    setAssetModal({ open: false, editing: null });
    showToast(editing ? (isAr ? 'تم تحديث الجهاز.' : 'Asset updated.') : isAr ? 'تمت إضافة الجهاز.' : 'Asset added.');
    return null;
  };

  const handleConfirmDeleteAsset = async () => {
    if (!deleteTarget || !activeEntry) return;
    if (desktopApi) {
      const res = await desktopApi.delete_asset(deleteTarget.id);
      if (res.ok && res.data) {
        applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
      } else {
        showToast(res.error || 'Error', 'err');
      }
    } else {
      updateActiveWorkspace((ws) => ({
        ...ws,
        assets: ws.assets.filter((a) => a.id !== deleteTarget.id),
        maintenanceLogs: ws.maintenanceLogs.filter((m) => m.asset_id !== deleteTarget.id),
      }));
    }
    if (selectedAssetId === deleteTarget.id) setSelectedAssetId(null);
    setDeleteTarget(null);
    showToast(isAr ? 'تم حذف الجهاز.' : 'Asset deleted.');
  };

  const handleViewHistory = async (asset: Asset) => {
    if (desktopApi) {
      const res = await desktopApi.get_asset_history(asset.id);
      if (res.ok && res.data) {
        setHistoryData({
          asset: res.data.asset,
          beneficiaryHistory: res.data.beneficiary_history,
          maintenanceLogs: res.data.maintenance_logs,
        });
      }
      return;
    }
    setHistoryData({
      asset,
      beneficiaryHistory: (activeEntry?.workspace.beneficiaryHistory ?? []).filter(
        (h) => h.asset_id === asset.id
      ),
      maintenanceLogs: maintenanceLogs.filter((m) => m.asset_id === asset.id),
    });
  };

  const handleQuickAddBeneficiary = async (name: string) => {
    if (!activeEntry) return;
    if (desktopApi) {
      const res = await desktopApi.create_beneficiary({
        name,
        department: '',
        phone: '',
        notes: '',
      });
      if (res.ok && res.data) {
        applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
      }
      return;
    }
    updateActiveWorkspace((ws) => {
      if (ws.beneficiaries.some((b) => b.name === name)) return ws;
      return {
        ...ws,
        nextBeneficiaryId: ws.nextBeneficiaryId + 1,
        beneficiaries: [
          ...ws.beneficiaries,
          { id: ws.nextBeneficiaryId, name, department: '', phone: '', notes: '' },
        ],
      };
    });
  };

  const handleSaveBeneficiary = async (payload: {
    name: string;
    department: string;
    phone: string;
    notes: string;
  }): Promise<string | null> => {
    if (!activeEntry) return null;
    const editing = beneficiaryModal.editing;
    if (desktopApi) {
      const res = editing
        ? await desktopApi.update_beneficiary(editing.id, payload)
        : await desktopApi.create_beneficiary(payload);
      if (!res.ok || !res.data) {
        return res.error || (isAr ? 'تعذر الحفظ.' : 'Save failed.');
      }
      applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
      setBeneficiaryModal({ open: false, editing: null });
      showToast(isAr ? 'تم حفظ المستفيد.' : 'Beneficiary saved.');
      return null;
    }
    updateActiveWorkspace((ws) => {
      if (editing) {
        const oldName = editing.name;
        return {
          ...ws,
          beneficiaries: ws.beneficiaries.map((b) =>
            b.id === editing.id ? { ...b, ...payload } : b
          ),
          assets: ws.assets.map((a) =>
            a.beneficiary === oldName ? { ...a, beneficiary: payload.name } : a
          ),
        };
      }
      return {
        ...ws,
        nextBeneficiaryId: ws.nextBeneficiaryId + 1,
        beneficiaries: [...ws.beneficiaries, { id: ws.nextBeneficiaryId, ...payload }],
      };
    });
    setBeneficiaryModal({ open: false, editing: null });
    showToast(isAr ? 'تم حفظ المستفيد.' : 'Beneficiary saved.');
    return null;
  };

  const handleConfirmDeleteBeneficiary = async () => {
    if (!deleteBenTarget || !activeEntry) return;
    if (desktopApi) {
      const res = await desktopApi.delete_beneficiary(deleteBenTarget.id);
      if (res.ok && res.data) {
        applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
      }
    } else {
      updateActiveWorkspace((ws) => ({
        ...ws,
        beneficiaries: ws.beneficiaries.filter((b) => b.id !== deleteBenTarget.id),
      }));
    }
    setDeleteBenTarget(null);
    showToast(isAr ? 'تم حذف المستفيد.' : 'Beneficiary deleted.');
  };

  const handleQuickAddSupplier = async (name: string) => {
    if (!activeEntry) return;
    if (desktopApi) {
      const res = await desktopApi.create_supplier({
        name,
        contact_info: '',
        phone: '',
        notes: '',
      });
      if (res.ok && res.data) {
        applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
      }
      return;
    }
    updateActiveWorkspace((ws) => {
      const list = ws.suppliers ?? [];
      if (list.some((s) => s.name === name)) return ws;
      const nextId = ws.nextSupplierId ?? 1;
      return {
        ...ws,
        nextSupplierId: nextId + 1,
        suppliers: [...list, { id: nextId, name, contact_info: '', phone: '', notes: '' }],
      };
    });
  };

  const handleSaveSupplier = async (payload: {
    name: string;
    contact_info: string;
    phone: string;
    notes: string;
  }): Promise<string | null> => {
    if (!activeEntry) return null;
    const editing = supplierModal.editing;
    if (desktopApi) {
      const res = editing
        ? await desktopApi.update_supplier(editing.id, payload)
        : await desktopApi.create_supplier(payload);
      if (!res.ok || !res.data) {
        return res.error || (isAr ? 'تعذر الحفظ.' : 'Save failed.');
      }
      applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
      setSupplierModal({ open: false, editing: null });
      showToast(isAr ? 'تم حفظ المزود.' : 'Supplier saved.');
      return null;
    }
    updateActiveWorkspace((ws) => {
      const list = ws.suppliers ?? [];
      if (editing) {
        const oldName = editing.name;
        return {
          ...ws,
          suppliers: list.map((s) => (s.id === editing.id ? { ...s, ...payload } : s)),
          assets: ws.assets.map((a) =>
            a.supplier === oldName ? { ...a, supplier: payload.name } : a
          ),
        };
      }
      const nextId = ws.nextSupplierId ?? 1;
      return {
        ...ws,
        nextSupplierId: nextId + 1,
        suppliers: [...list, { id: nextId, ...payload }],
      };
    });
    setSupplierModal({ open: false, editing: null });
    showToast(isAr ? 'تم حفظ المزود.' : 'Supplier saved.');
    return null;
  };

  const handleConfirmDeleteSupplier = async () => {
    if (!deleteSupTarget || !activeEntry) return;
    if (desktopApi) {
      const res = await desktopApi.delete_supplier(deleteSupTarget.id);
      if (res.ok && res.data) {
        applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
      }
    } else {
      updateActiveWorkspace((ws) => ({
        ...ws,
        suppliers: (ws.suppliers ?? []).filter((s) => s.id !== deleteSupTarget.id),
      }));
    }
    setDeleteSupTarget(null);
    showToast(isAr ? 'تم حذف المزود.' : 'Supplier deleted.');
  };

  const handleOpenTicket = async (payload: {
    asset_id: number;
    issue_date: string;
    description: string;
    action_taken: string;
    cost: number;
  }): Promise<string | null> => {
    if (!activeEntry) return null;
    if (desktopApi) {
      const res = await desktopApi.open_maintenance_ticket(payload);
      if (!res.ok || !res.data) return res.error || 'Error';
      applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
      setOpenTicketModal(false);
      showToast(isAr ? 'تم فتح تذكرة الصيانة.' : 'Ticket opened.');
      return null;
    }
    updateActiveWorkspace((ws) => {
      const target = ws.assets.find((a) => a.id === payload.asset_id);
      const prevMap = { ...ws.previousStatusMap };
      if (target && target.status !== 'قيد الصيانة') {
        prevMap[target.id] = target.status;
      }
      return {
        ...ws,
        nextMaintenanceId: ws.nextMaintenanceId + 1,
        previousStatusMap: prevMap,
        assets: ws.assets.map((a) =>
          a.id === payload.asset_id ? { ...a, status: 'قيد الصيانة' } : a
        ),
        maintenanceLogs: [
          {
            id: ws.nextMaintenanceId,
            asset_id: payload.asset_id,
            issue_date: payload.issue_date,
            description: payload.description,
            action_taken: payload.action_taken,
            status: 'مفتوح',
            cost: payload.cost,
          },
          ...ws.maintenanceLogs,
        ],
      };
    });
    setOpenTicketModal(false);
    showToast(isAr ? 'تم فتح تذكرة الصيانة.' : 'Ticket opened.');
    return null;
  };

  const handleResolveTicket = async (payload: {
    ticket_id: number;
    action_taken: string;
    cost: number;
  }): Promise<string | null> => {
    if (!activeEntry) return null;
    if (desktopApi) {
      const res = await desktopApi.resolve_maintenance_ticket(payload);
      if (!res.ok || !res.data) return res.error || 'Error';
      applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
      setResolveTicketTarget(null);
      showToast(isAr ? 'تم إغلاق التذكرة واستعادة حالة الجهاز.' : 'Ticket resolved.');
      return null;
    }
    updateActiveWorkspace((ws) => {
      const ticket = ws.maintenanceLogs.find((m) => m.id === payload.ticket_id);
      if (!ticket) return ws;
      const nextLogs = ws.maintenanceLogs.map((m) =>
        m.id === payload.ticket_id
          ? {
              ...m,
              action_taken: payload.action_taken,
              cost: payload.cost,
              status: 'منجز' as const,
              resolved_date: new Date().toISOString().slice(0, 10),
            }
          : m
      );
      const stillOpen = nextLogs.some(
        (m) => m.asset_id === ticket.asset_id && m.status === 'مفتوح'
      );
      const nextMap = { ...ws.previousStatusMap };
      let nextAssets = ws.assets;
      if (!stillOpen) {
        const asset = ws.assets.find((a) => a.id === ticket.asset_id);
        const restore =
          nextMap[ticket.asset_id] || (asset?.beneficiary ? 'قيد الاستغلال' : 'في المخزن');
        delete nextMap[ticket.asset_id];
        nextAssets = ws.assets.map((a) =>
          a.id === ticket.asset_id ? { ...a, status: restore } : a
        );
      }
      return {
        ...ws,
        maintenanceLogs: nextLogs,
        previousStatusMap: nextMap,
        assets: nextAssets,
      };
    });
    setResolveTicketTarget(null);
    showToast(isAr ? 'تم إغلاق التذكرة.' : 'Ticket resolved.');
    return null;
  };

  // Import / Export / Print / Backup / Restore
  const handleTriggerImportJson = async () => {
    if (desktopApi) {
      const res = await desktopApi.analyze_json_file();
      if (!res.ok) {
        showToast(res.error || (isAr ? 'ملف JSON غير صالح.' : 'Invalid JSON file.'), 'err');
        return;
      }
      if (!res.data || res.data.cancelled) return;
      if ((res.data.duplicate_serials?.length ?? 0) > 0) {
        setPendingDesktopImport(res.data);
      } else {
        const applied = await desktopApi.apply_json_import('skip');
        if (applied.ok && applied.data && activeEntry) {
          applyDesktopWorkspace(activeEntry.profile.id, applied.data.workspace);
          setImportSummary(applied.data.summary);
        } else {
          showToast(applied.error || 'Import failed', 'err');
        }
      }
      return;
    }
    jsonInputRef.current?.click();
  };

  const handleWebJsonPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeEntry) return;
    try {
      const text = await file.text();
      const analysis = analyzeJsonImport(text, assets);
      analysis.fileName = file.name;
      if (analysis.duplicateSerials.length > 0) {
        setPendingWebImport(analysis);
      } else {
        const { nextStore, summary } = applyJsonImport(activeEntry.workspace, analysis, 'skip');
        updateActiveWorkspace(() => nextStore);
        setImportSummary(summary);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid JSON', 'err');
    }
  };

  const handleApplyPendingImport = async (policy: 'skip' | 'update') => {
    if (pendingDesktopImport && desktopApi && activeEntry) {
      const res = await desktopApi.apply_json_import(policy);
      setPendingDesktopImport(null);
      if (res.ok && res.data) {
        applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
        setImportSummary(res.data.summary);
      } else {
        showToast(res.error || 'Import failed', 'err');
      }
      return;
    }
    if (pendingWebImport && activeEntry) {
      const { nextStore, summary } = applyJsonImport(activeEntry.workspace, pendingWebImport, policy);
      updateActiveWorkspace(() => nextStore);
      setPendingWebImport(null);
      setImportSummary(summary);
    }
  };

  const handleExportExcel = async () => {
    if (desktopApi) {
      const res = await desktopApi.export_excel(getCurrentFilterPayload());
      if (res.ok && res.data && !res.data.cancelled) {
        showToast(isAr ? 'تم تصدير ملف Excel بنجاح.' : 'Excel exported.');
      } else if (!res.ok) {
        showToast(res.error || 'Export failed', 'err');
      }
      return;
    }
    downloadAssetsExcel(filteredAssets);
    showToast(isAr ? 'تم تصدير ملف Excel.' : 'Excel exported.');
  };

  const handleExportCsv = async () => {
    if (desktopApi) {
      const res = await desktopApi.export_csv(getCurrentFilterPayload());
      if (res.ok && res.data && !res.data.cancelled) {
        showToast(isAr ? 'تم تصدير ملف CSV بنجاح.' : 'CSV exported.');
      } else if (!res.ok) {
        showToast(res.error || 'Export failed', 'err');
      }
      return;
    }
    downloadAssetsCsv(filteredAssets);
    showToast(isAr ? 'تم تصدير ملف CSV.' : 'CSV exported.');
  };

  const handleExportPdf = async () => {
    const filterSummary = [statusFilter, deviceTypeFilter, beneficiaryFilter]
      .filter(Boolean)
      .join(' | ');
    if (desktopApi) {
      const res = await desktopApi.export_pdf(getCurrentFilterPayload(), activeLang, filterSummary);
      if (res.ok && res.data && !res.data.cancelled) {
        showToast(isAr ? 'تم تصدير ملف PDF بنجاح.' : 'PDF exported.');
      } else if (!res.ok) {
        showToast(res.error || 'PDF export failed', 'err');
      }
      return;
    }
    downloadAssetsPdf(filteredAssets, activeLang, filterSummary);
    showToast(isAr ? 'تم تصدير ملف PDF.' : 'PDF exported.');
  };

  const handlePrintA4 = async () => {
    const filterSummary = [statusFilter, deviceTypeFilter, beneficiaryFilter]
      .filter(Boolean)
      .join(' | ');
    if (desktopApi) {
      const res = await desktopApi.print_a4(getCurrentFilterPayload(), activeLang, filterSummary);
      if (res.ok) {
        showToast(isAr ? 'تم إرسال التقرير للطباعة A4.' : 'Sent to A4 print.');
      } else {
        showToast(res.error || 'Print failed', 'err');
      }
      return;
    }
    window.print();
  };

  const handleBackup = async () => {
    if (desktopApi) {
      const res = await desktopApi.backup_db();
      if (res.ok && res.data && !res.data.cancelled) {
        showToast(isAr ? 'تم إنشاء النسخة الاحتياطية بنجاح.' : 'Backup created.');
      } else if (!res.ok) {
        showToast(res.error || 'Backup failed', 'err');
      }
      return;
    }
    if (activeEntry) {
      downloadDatabaseBackup(activeEntry.workspace);
      showToast(isAr ? 'تم تنزيل نسخة احتياطية JSON.' : 'Backup downloaded.');
    }
  };

  const handleRestore = async () => {
    if (desktopApi) {
      const res = await desktopApi.restore_db();
      if (res.ok && res.data && !res.data.cancelled && res.data.workspace && activeEntry) {
        applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
        showToast(isAr ? 'تمت استعادة قاعدة البيانات بنجاح.' : 'Database restored.');
      } else if (!res.ok) {
        showToast(res.error || 'Restore failed', 'err');
      }
      return;
    }
    restoreInputRef.current?.click();
  };

  const handleWebRestorePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as SnsiStoreState;
      if (!Array.isArray(parsed.assets)) throw new Error('Invalid backup file.');
      updateActiveWorkspace(() => parsed);
      showToast(isAr ? 'تمت الاستعادة بنجاح.' : 'Backup restored.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Restore failed', 'err');
    }
  };

  const handleUpdateProfile = async (payload: {
    firstName: string;
    lastName: string;
    role: string;
    avatarUrl: string;
  }): Promise<string | null> => {
    if (!activeEntry) return null;
    if (desktopApi) {
      const res = await desktopApi.update_profile(payload);
      if (!res.ok || !res.data?.account) return res.error || 'Failed';
      const updated = dtoToAccountEntry(res.data.account).profile;
      setMultiStore((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) =>
          a.profile.id === updated.id ? { ...a, profile: updated } : a
        ),
      }));
      setEditProfileOpen(false);
      showToast(isAr ? 'تم تحديث الملف الشخصي.' : 'Profile updated.');
      return null;
    }
    setMultiStore((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.profile.id === activeEntry.profile.id ? { ...a, profile: { ...a.profile, ...payload } } : a
      ),
    }));
    setEditProfileOpen(false);
    showToast(isAr ? 'تم تحديث الملف الشخصي.' : 'Profile updated.');
    return null;
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (!curPw || newPw.length < 4) {
      setPwMsg({
        text: isAr ? 'كلمة المرور الجديدة يجب أن تكون 4 أحرف على الأقل.' : 'Min 4 characters required.',
        kind: 'err',
      });
      return;
    }
    if (desktopApi) {
      const res = await desktopApi.change_password(curPw, newPw);
      if (!res.ok) {
        setPwMsg({ text: res.error || 'Error', kind: 'err' });
        return;
      }
      setCurPw('');
      setNewPw('');
      setPwMsg({ text: isAr ? 'تم تغيير كلمة المرور بنجاح.' : 'Password updated.', kind: 'ok' });
      return;
    }
    setPwMsg({
      text: isAr ? 'تغيير كلمة المرور متاح مباشرة في نسخة سطح المكتب.' : 'Available in desktop app.',
      kind: 'ok',
    });
    setCurPw('');
    setNewPw('');
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  if (!bootReady || !activeEntry) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-[#F1F4F9] text-[#334155] dark:bg-[#0F1216] dark:text-[#CBD5E1]">
        <div className="office-accent-bg flex h-14 w-14 items-center justify-center rounded-2xl text-2xl font-bold shadow-md">
          S
        </div>
        <div className="text-lg font-bold">
          {isAr ? 'جاري تشغيل SNSI Manager...' : 'Starting SNSI Manager...'}
        </div>
      </div>
    );
  }

  const openMaintCount = maintenanceLogs.filter((m) => m.status === 'مفتوح').length;
  const resolvedMaintCount = maintenanceLogs.filter((m) => m.status === 'منجز').length;
  const totalMaintCost = maintenanceLogs.reduce((acc, m) => acc + (Number(m.cost) || 0), 0);
  const maxCategoryCount = Math.max(1, ...categoryCounts.map(([, c]) => c));

  const navTabs: {
    key: RouteKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }[] = [
    { key: 'assets', label: isAr ? 'العتاد' : 'Assets', icon: Table2, count: assets.length },
    { key: 'dashboard', label: isAr ? 'الملخص' : 'Summary', icon: LayoutDashboard },
    {
      key: 'beneficiaries',
      label: isAr ? 'المستفيدون' : 'Beneficiaries',
      icon: Users,
      count: beneficiaries.length,
    },
    {
      key: 'suppliers',
      label: isAr ? 'المزودون' : 'Suppliers',
      icon: Building2,
      count: suppliersList.length,
    },
    {
      key: 'maintenance',
      label: isAr ? 'الصيانة' : 'Maintenance',
      icon: Wrench,
      count: openMaintCount > 0 ? openMaintCount : undefined,
    },
    { key: 'settings', label: isAr ? 'الإعدادات' : 'Settings', icon: Settings },
  ];

  const pageTitles: Record<RouteKey, { title: string; desc: string }> = {
    assets: {
      title: isAr ? 'سجل العتاد المعلوماتي' : 'IT Asset Register',
      desc: isAr
        ? 'إدارة كاملة للعتاد، البحث الفوري، الاستيراد والتصدير والطباعة.'
        : 'Full inventory ledger with instant search, import, export, and print.',
    },
    dashboard: {
      title: isAr ? 'الملخص التنفيذي' : 'Executive Summary',
      desc: isAr
        ? 'نظرة شاملة على حالة الحظيرة المعلوماتية وتوزيع الأجهزة.'
        : 'Complete overview of fleet status and device distribution.',
    },
    beneficiaries: {
      title: isAr ? 'دليل المستفيدين' : 'Beneficiaries Directory',
      desc: isAr
        ? 'متابعة الموظفين والمصالح وعدد الأجهزة المسندة لكل مستفيد.'
        : 'Manage personnel, departments, and assigned asset counts.',
    },
    suppliers: {
      title: isAr ? 'دليل المزودين' : 'Suppliers Directory',
      desc: isAr
        ? 'إدارة الشركات والمزودين وعدد الأجهزة الموردة من كل جهة.'
        : 'Manage vendors, contacts, and supplied asset counts.',
    },
    maintenance: {
      title: isAr ? 'مركز الصيانة' : 'Maintenance Desk',
      desc: isAr
        ? 'متابعة الأعطال المفتوحة والمنجزة وتكاليف التدخلات.'
        : 'Track open and resolved repair tickets and service costs.',
    },
    settings: {
      title: isAr ? 'إعدادات النظام' : 'System Settings',
      desc: isAr
        ? 'تخصيص المظهر واللغة وقاعدة البيانات والنسخ الاحتياطي.'
        : 'Configure language, appearance, database backups, and security.',
    },
  };

  const columns: { key: SortKey; label: string; align: 'start' | 'center' }[] = [
    { key: 'id', label: isAr ? 'الرقم' : 'ID', align: 'center' },
    { key: 'serial_number', label: isAr ? 'الرقم التسلسلي' : 'Serial Number', align: 'start' },
    { key: 'designation', label: isAr ? 'التعيين' : 'Designation', align: 'start' },
    { key: 'device_type', label: isAr ? 'صنف الجهاز' : 'Device Type', align: 'center' },
    { key: 'beneficiary', label: isAr ? 'المستفيد' : 'Beneficiary', align: 'start' },
    { key: 'supplier', label: isAr ? 'المزود' : 'Supplier', align: 'start' },
    { key: 'status', label: isAr ? 'الحالة' : 'Status', align: 'center' },
    { key: 'receipt_date', label: isAr ? 'تاريخ الاستلام' : 'Receipt Date', align: 'center' },
    { key: 'c12_voucher_no', label: isAr ? 'رقم سند ال C12' : 'C12 Voucher No', align: 'center' },
  ];

  const filteredBeneficiaries = beneficiaries.filter((b) =>
    `${b.name} ${b.department} ${b.phone} ${b.notes}`.toLowerCase().includes(benSearch.trim().toLowerCase())
  );

  const filteredSuppliers = suppliersList.filter((s) =>
    `${s.name} ${s.contact_info} ${s.phone} ${s.notes}`.toLowerCase().includes(supSearch.trim().toLowerCase())
  );

  const filteredMaintenance = maintenanceLogs.filter((m) =>
    maintFilter ? m.status === maintFilter : true
  );

  const hasActiveFilters = Boolean(
    searchQuery || statusFilter || deviceTypeFilter || beneficiaryFilter || supplierFilter
  );

  const clearAllFilters = () => {
    setSearchQuery('');
    setStatusFilter('');
    setDeviceTypeFilter('');
    setBeneficiaryFilter('');
    setSupplierFilter('');
  };

  const statusTextClass = (st: AssetStatus) => {
    if (st === 'في المخزن') return 'text-[var(--status-stock)]';
    if (st === 'قيد الاستغلال') return 'text-[var(--status-assigned)]';
    if (st === 'قيد الصيانة') return 'text-[var(--status-maint)]';
    return 'text-[var(--status-retired)]';
  };

  const goToAssetsWithFilter = (opts: {
    deviceType?: string;
    beneficiary?: string;
    supplier?: string;
    status?: string;
  }) => {
    clearAllFilters();
    if (opts.deviceType) setDeviceTypeFilter(opts.deviceType);
    if (opts.beneficiary) setBeneficiaryFilter(opts.beneficiary);
    if (opts.supplier) setSupplierFilter(opts.supplier);
    if (opts.status) setStatusFilter(opts.status);
    setRoute('assets');
  };

  return (
    <div
      className="flex h-[100dvh] overflow-hidden"
      style={{ backgroundColor: 'var(--office-bg)', color: 'var(--office-text)' }}
    >
      <input
        ref={jsonInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleWebJsonPicked}
      />
      <input
        ref={restoreInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleWebRestorePicked}
      />

      {/* Mobile Sidebar Backdrop (Smooth Fade) */}
      <div
        className={`no-print drawer-backdrop fixed inset-0 z-30 bg-slate-950/40 backdrop-blur-[2px] lg:hidden ${
          sidebarOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={() => setSidebarOpen(false)}
      />

      {/* ================= EXECUTIVE SIDEBAR (SMOOTH COLLAPSIBLE ICON RAIL) ================= */}
      <aside
        className={`no-print executive-sidebar sidebar-smooth fixed inset-y-0 start-0 z-40 flex shrink-0 flex-col overflow-hidden lg:static lg:translate-x-0 ${
          sidebarOpen
            ? 'w-[16rem] translate-x-0 opacity-100'
            : isAr
              ? 'w-[16rem] translate-x-full opacity-95 lg:w-[4.85rem] lg:translate-x-0 lg:opacity-100'
              : 'w-[16rem] -translate-x-full opacity-95 lg:w-[4.85rem] lg:translate-x-0 lg:opacity-100'
        }`}
      >
        {/* Brand Header */}
        <div
          className={`executive-sidebar-divider flex h-[4.75rem] shrink-0 items-center border-b transition-all duration-300 ${
            sidebarOpen ? 'justify-between px-5' : 'justify-between px-5 lg:justify-center lg:px-0'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl font-bold text-white shadow-md ring-1 ring-white/20"
              style={{ backgroundColor: 'var(--office-accent)' }}
              title="SNSI Manager"
            >
              S
            </span>
            <div
              className={`sidebar-label-smooth min-w-0 whitespace-nowrap ${
                sidebarOpen ? 'max-w-[12rem] opacity-100' : 'max-w-[12rem] opacity-100 lg:max-w-0 lg:opacity-0'
              }`}
            >
              <div className="font-latin truncate text-lg font-bold leading-tight tracking-wide text-white">
                SNSI Manager
              </div>
              <div
                className="truncate text-xs font-medium"
                style={{ color: 'var(--office-sidebar-muted)' }}
              >
                {isAr ? 'إدارة العتاد المعلوماتي' : 'IT Asset Suite'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label={isAr ? 'إخفاء القائمة' : 'Collapse sidebar'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 overflow-x-hidden overflow-y-auto px-3 py-5">
          <div
            className={`sidebar-label-smooth mb-2.5 whitespace-nowrap px-3 text-[0.72rem] font-bold tracking-wider uppercase ${
              sidebarOpen ? 'max-h-8 opacity-100' : 'max-h-8 opacity-100 lg:mb-0 lg:max-h-0 lg:opacity-0'
            }`}
            style={{ color: 'var(--office-sidebar-muted)' }}
          >
            {isAr ? 'القائمة الرئيسية' : 'Main Menu'}
          </div>
          <div className="space-y-1.5">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const active = route === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  data-active={active ? 'true' : 'false'}
                  title={!sidebarOpen ? tab.label : undefined}
                  onClick={() => {
                    setRoute(tab.key);
                    if (window.innerWidth < 1024) setSidebarOpen(false);
                  }}
                  className={`sidebar-nav-item flex min-h-[3.15rem] w-full items-center rounded-xl text-start text-base ${
                    sidebarOpen
                      ? 'justify-between gap-3 px-4'
                      : 'justify-between gap-3 px-4 lg:justify-center lg:gap-0 lg:px-0'
                  } ${active ? 'font-bold' : 'font-semibold'}`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Icon
                      className={`h-5 w-5 shrink-0 ${
                        active ? 'text-[var(--office-sidebar-active-bar)]' : ''
                      }`}
                    />
                    <span
                      className={`sidebar-label-smooth whitespace-nowrap ${
                        sidebarOpen
                          ? 'max-w-[10rem] opacity-100'
                          : 'max-w-[10rem] opacity-100 lg:hidden lg:max-w-0 lg:opacity-0'
                      }`}
                    >
                      {tab.label}
                    </span>
                  </span>
                  {typeof tab.count === 'number' && (
                    <span
                      className={`sidebar-count-badge font-mono-tabular inline-flex min-w-[1.85rem] shrink-0 items-center justify-center rounded-lg px-2 py-0.5 text-xs font-bold ${
                        sidebarOpen ? '' : 'lg:hidden'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Bottom Profile Card */}
        <div className="executive-sidebar-divider shrink-0 border-t p-3">
          <button
            type="button"
            onClick={() => setEditProfileOpen(true)}
            className={`sidebar-profile-card flex w-full items-center rounded-xl p-2 text-start ${
              sidebarOpen ? 'gap-3' : 'gap-3 lg:justify-center lg:gap-0'
            }`}
            title={isAr ? 'تعديل الملف الشخصي' : 'Edit profile'}
          >
            <AvatarBadge
              avatarUrl={activeEntry.profile.avatarUrl}
              firstName={activeEntry.profile.firstName}
              lastName={activeEntry.profile.lastName}
              size="md"
            />
            <div
              className={`sidebar-label-smooth min-w-0 flex-1 whitespace-nowrap ${
                sidebarOpen ? 'max-w-[10rem] opacity-100' : 'max-w-[10rem] opacity-100 lg:hidden lg:max-w-0 lg:opacity-0'
              }`}
            >
              <div className="truncate text-sm font-bold text-white">
                {activeEntry.profile.firstName} {activeEntry.profile.lastName}
              </div>
              <div
                className="truncate text-xs"
                style={{ color: 'var(--office-sidebar-muted)' }}
              >
                {activeEntry.profile.role || (isAr ? 'مسؤول النظام' : 'Administrator')}
              </div>
            </div>
          </button>
        </div>
      </aside>

      {/* ================= MAIN WORKSPACE COLUMN ================= */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Refined Executive Top Header */}
        <header className="no-print executive-header flex h-[4.75rem] shrink-0 items-center justify-between gap-4 px-5 lg:px-6">
          <div className="flex min-w-0 items-center gap-3.5">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="office-btn-ghost h-11 w-11 rounded-xl px-0 transition-transform active:scale-95"
              title={isAr ? 'توسيع / طي القائمة' : 'Expand / Collapse menu'}
            >
              <PanelLeftClose
                className={`hidden h-5 w-5 transition-transform duration-300 lg:block ${
                  sidebarOpen ? 'rtl:-scale-x-100' : 'rotate-180 rtl:scale-x-100'
                }`}
              />
              <Menu className="h-5 w-5 lg:hidden" />
            </button>
            <span className="hidden h-7 w-px bg-[var(--office-border)] sm:block" aria-hidden="true" />
            <div key={route} className="office-fade-in min-w-0">
              <h1 className="truncate text-xl font-bold leading-tight text-[#0F172A] dark:text-[#F1F5F9]">
                {pageTitles[route].title}
              </h1>
              <p className="hidden truncate text-xs font-medium text-[#64748B] md:block dark:text-[#94A3B8]">
                {pageTitles[route].desc}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {/* Global Command Palette Trigger (Ctrl+K) */}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="header-control-group hidden h-[2.85rem] items-center gap-2.5 rounded-xl px-3.5 text-sm font-semibold text-[#475569] transition-colors hover:border-[var(--office-accent)] hover:text-[#0F172A] sm:inline-flex dark:text-[#94A3B8] dark:hover:text-white"
              title={isAr ? 'بحث وأوامر سريعة (Ctrl+K)' : 'Quick Search & Commands (Ctrl+K)'}
            >
              <Search className="office-accent-text h-4 w-4" />
              <span className="hidden xl:inline">{isAr ? 'بحث سريع' : 'Quick Search'}</span>
              <kbd className="kbd-chip px-1.5 py-0.5 text-[0.7rem] font-bold">
                Ctrl+K
              </kbd>
            </button>

            <div className="header-control-group flex shrink-0 items-center gap-1 rounded-xl p-1">
              <button
                type="button"
                onClick={handleToggleLanguage}
                className="inline-flex h-10 items-center gap-2 rounded-lg px-3.5 text-sm font-bold text-[#0F172A] transition-colors hover:bg-[var(--office-surface)] dark:text-[#F1F5F9]"
                title={isAr ? 'تبديل اللغة' : 'Switch language'}
              >
                <Globe className="office-accent-text h-4 w-4" />
                <span className="font-latin">{isAr ? 'EN' : 'AR'}</span>
              </button>
              <span className="h-5 w-px bg-[var(--office-border)]" aria-hidden="true" />
              <button
                type="button"
                onClick={handleToggleTheme}
                className="inline-flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg p-0.5 text-[#334155] transition-colors hover:bg-[var(--office-surface)] dark:text-amber-400"
                title={isAr ? 'تبديل المظهر' : 'Toggle theme'}
              >
                {activeTheme === 'dark' ? (
                  <Sun className="h-full w-full text-amber-400" strokeWidth={1.9} />
                ) : (
                  <Moon className="h-full w-full text-[#334155]" strokeWidth={1.9} />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* ================= PAGE 1: ASSETS WORKSPACE ================= */}
          {route === 'assets' && (
            <div
              key="assets"
              className="page-transition relative flex min-h-0 flex-1 flex-col gap-3.5 overflow-hidden p-4 lg:p-5"
            >
              {/* Top Action & Quiet Summary Strip */}
              <div className="no-print flex shrink-0 flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-[#475569] dark:text-[#94A3B8]">
                  <span>
                    {isAr ? 'الإجمالي' : 'Total'}{' '}
                    <strong className="font-mono-tabular text-[#0F172A] dark:text-white">
                      {kpis.total}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isAr ? 'قيد الاستغلال' : 'Assigned'}{' '}
                    <strong
                      className="font-mono-tabular"
                      style={{ color: 'var(--status-assigned)' }}
                    >
                      {kpis.assigned}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isAr ? 'في المخزن' : 'In Stock'}{' '}
                    <strong
                      className="font-mono-tabular"
                      style={{ color: 'var(--status-stock)' }}
                    >
                      {kpis.inStock}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isAr ? 'صيانة' : 'Maintenance'}{' '}
                    <strong
                      className="font-mono-tabular"
                      style={{ color: 'var(--status-maint)' }}
                    >
                      {kpis.maint}
                    </strong>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setAssetModal({ open: true, editing: null })}
                  className="office-accent-bg inline-flex min-h-[2.8rem] shrink-0 items-center gap-2 rounded-xl px-5 text-base font-bold whitespace-nowrap"
                >
                  <Plus className="h-5 w-5" />
                  <span>{isAr ? 'إضافة جهاز جديد' : 'Add New Asset'}</span>
                </button>
              </div>

              {/* Elevated Single-Depth Workspace Card */}
              <div className="luxury-card flex min-h-0 flex-1 flex-col overflow-hidden">
                {/* Calm Streamlined Command Bar */}
                <div className="no-print flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-[var(--office-border)] bg-[var(--office-chrome)] px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={handleTriggerImportJson} className="office-btn">
                      <FileJson className="office-accent-text h-4 w-4" />
                      <span>{isAr ? 'استيراد JSON' : 'Import JSON'}</span>
                    </button>

                    {/* Consolidated Export Dropdown */}
                    <div className="relative" ref={exportMenuRef}>
                      <button
                        type="button"
                        onClick={() => setExportMenuOpen((v) => !v)}
                        className="office-btn"
                      >
                        <FileDown className="h-4 w-4" />
                        <span>{isAr ? 'تصدير وطباعة' : 'Export & Print'}</span>
                        <ChevronDown
                          className={`h-4 w-4 opacity-70 transition-transform duration-200 ${
                            exportMenuOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {exportMenuOpen && (
                        <div
                          className="menu-drop-in absolute start-0 top-[calc(100%+6px)] z-30 w-56 overflow-hidden rounded-xl border border-[var(--office-border)] bg-[var(--office-surface)] p-1.5"
                          style={{ boxShadow: 'var(--office-shadow-lg)' }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setExportMenuOpen(false);
                              handleExportExcel();
                            }}
                            className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-start text-sm font-bold text-[#0F172A] transition-colors hover:bg-[var(--office-chrome)] dark:text-[#F1F5F9]"
                          >
                            <FileSpreadsheet className="h-4 w-4 text-[var(--status-stock)]" />
                            <span>{isAr ? 'تصدير إلى Excel' : 'Export Excel (.xlsx)'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setExportMenuOpen(false);
                              handleExportCsv();
                            }}
                            className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-start text-sm font-bold text-[#0F172A] transition-colors hover:bg-[var(--office-chrome)] dark:text-[#F1F5F9]"
                          >
                            <FileDown className="h-4 w-4 text-[#64748B]" />
                            <span>{isAr ? 'تصدير إلى CSV' : 'Export CSV'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setExportMenuOpen(false);
                              handleExportPdf();
                            }}
                            className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-start text-sm font-bold text-[#0F172A] transition-colors hover:bg-[var(--office-chrome)] dark:text-[#F1F5F9]"
                          >
                            <FileText className="h-4 w-4 text-[#DC2626] dark:text-[#F87171]" />
                            <span>{isAr ? 'تصدير إلى PDF' : 'Export PDF (A4)'}</span>
                          </button>
                          <div className="my-1 h-px bg-[var(--office-gridline)]" />
                          <button
                            type="button"
                            onClick={() => {
                              setExportMenuOpen(false);
                              handlePrintA4();
                            }}
                            className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-start text-sm font-bold text-[#0F172A] transition-colors hover:bg-[var(--office-chrome)] dark:text-[#F1F5F9]"
                          >
                            <Printer className="h-4 w-4 text-[#475569] dark:text-[#CBD5E1]" />
                            <span>{isAr ? 'طباعة A4 عرضي' : 'Print A4 Landscape'}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <button type="button" onClick={handleBackup} className="office-btn">
                      <Save className="h-4 w-4" />
                      <span>{isAr ? 'نسخ احتياطي' : 'Backup'}</span>
                    </button>
                  </div>

                  <div className="hidden items-center gap-2 text-xs font-semibold text-[#64748B] xl:flex dark:text-[#94A3B8]">
                    <span>
                      {isAr
                        ? 'انقر مرتين أو اختر صفاً لمعاينة التفاصيل'
                        : 'Double-click or select a row to inspect'}
                    </span>
                  </div>
                </div>

                {/* Search & Filters Bar */}
                <div className="no-print flex shrink-0 flex-wrap items-center gap-2.5 border-b border-[var(--office-gridline)] bg-[var(--office-surface)] px-3.5 py-3">
                  <div className="relative min-w-[260px] flex-1 max-w-2xl">
                    <Search className="pointer-events-none absolute top-1/2 start-3.5 h-5 w-5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder=""
                      aria-label={isAr ? 'بحث' : 'Search'}
                      className="office-input w-full ps-11 pe-10"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute top-1/2 end-3 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    )}
                  </div>

                  <select
                    value={deviceTypeFilter}
                    onChange={(e) => setDeviceTypeFilter(e.target.value)}
                    className="office-input font-semibold"
                  >
                    <option value="">{isAr ? 'كل الأصناف' : 'All Categories'}</option>
                    {filterOptions.deviceTypes.map((dt) => (
                      <option key={dt} value={dt}>
                        {dt}
                      </option>
                    ))}
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="office-input font-semibold"
                  >
                    <option value="">{isAr ? 'كل الحالات' : 'All Statuses'}</option>
                    {ASSET_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {formatStatus(s, activeLang)}
                      </option>
                    ))}
                  </select>

                  <select
                    value={beneficiaryFilter}
                    onChange={(e) => setBeneficiaryFilter(e.target.value)}
                    className="office-input font-semibold"
                  >
                    <option value="">{isAr ? 'كل المستفيدين' : 'All Beneficiaries'}</option>
                    {filterOptions.beneficiaries.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>

                  <select
                    value={supplierFilter}
                    onChange={(e) => setSupplierFilter(e.target.value)}
                    className="office-input font-semibold"
                  >
                    <option value="">{isAr ? 'كل المزودين' : 'All Suppliers'}</option>
                    {filterOptions.suppliers.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="office-btn-ghost office-accent-text font-bold"
                    >
                      <X className="h-4 w-4" />
                      <span>{isAr ? 'مسح الفلاتر' : 'Clear'}</span>
                    </button>
                  )}
                </div>

                {/* Excel-Grade Data Grid */}
                <div className="min-h-0 flex-1 overflow-auto">
                  <table className="excel-grid">
                    <thead>
                      <tr>
                        {columns.map((col) => {
                          const activeSort = sortKey === col.key;
                          return (
                            <th
                              key={col.key}
                              onClick={() => toggleSort(col.key)}
                              className={`cursor-pointer px-4 py-3.5 transition-colors hover:bg-[#EBF0F6] dark:hover:bg-[#262C36] ${
                                col.align === 'center' ? 'text-center' : 'text-start'
                              }`}
                            >
                              <div
                                className={`inline-flex items-center gap-1.5 ${
                                  col.align === 'center' ? 'justify-center' : ''
                                }`}
                              >
                                <span>{col.label}</span>
                                {activeSort &&
                                  (sortDir === 'asc' ? (
                                    <ArrowUp className="h-4 w-4 opacity-80" />
                                  ) : (
                                    <ArrowDown className="h-4 w-4 opacity-80" />
                                  ))}
                              </div>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAssets.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="px-6 py-20 text-center">
                            <div className="mx-auto flex max-w-lg flex-col items-center gap-4">
                              <div className="empty-icon-frame h-16 w-16">
                                <Table2 className="h-8 w-8" />
                              </div>
                              <div className="text-lg font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                                {assets.length === 0
                                  ? isAr
                                    ? 'لا توجد سجلات عتاد بعد'
                                    : 'No assets recorded yet'
                                  : isAr
                                    ? 'لا توجد نتائج مطابقة'
                                    : 'No matching records'}
                              </div>
                              <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                                {assets.length === 0
                                  ? isAr
                                    ? 'ابدأ بإضافة أول جهاز أو استيراد بياناتك مباشرة من ملف JSON.'
                                    : 'Start by adding your first device or importing data from JSON.'
                                  : isAr
                                    ? 'جرّب تعديل عبارة البحث أو مسح الفلاتر الحالية.'
                                    : 'Try changing your search query or clearing active filters.'}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
                                {assets.length === 0 ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => setAssetModal({ open: true, editing: null })}
                                      className="office-accent-bg inline-flex h-12 items-center gap-2 rounded-xl px-6 text-base font-bold"
                                    >
                                      <Plus className="h-5 w-5" />
                                      <span>{isAr ? 'إضافة أول جهاز' : 'Add First Asset'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={handleTriggerImportJson}
                                      className="office-btn h-12 rounded-xl px-6 text-base"
                                    >
                                      <FileJson className="h-5 w-5 text-[#0067C0]" />
                                      <span>{isAr ? 'استيراد JSON' : 'Import JSON'}</span>
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={clearAllFilters}
                                    className="office-btn h-11 rounded-xl px-5 text-base"
                                  >
                                    {isAr ? 'مسح كل الفلاتر' : 'Clear all filters'}
                                  </button>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        filteredAssets.map((a) => {
                          const selected = a.id === selectedAssetId;
                          return (
                            <tr
                              key={a.id}
                              onClick={() => setSelectedAssetId(a.id)}
                              onDoubleClick={() => {
                                setSelectedAssetId(a.id);
                                setDrawerOpen(true);
                              }}
                              className={`group cursor-pointer ${selected ? 'excel-row-selected' : ''}`}
                            >
                              <td className="font-mono-tabular w-20 px-3 py-3 text-center text-[#64748B] dark:text-[#94A3B8]">
                                {a.id}
                              </td>
                              <td
                                dir="ltr"
                                className="font-latin px-4 py-3 text-start font-bold whitespace-nowrap"
                              >
                                <div className="inline-flex items-center gap-2">
                                  <span>{a.serial_number}</span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCopyText(
                                        a.serial_number,
                                        isAr ? 'الرقم التسلسلي' : 'Serial'
                                      );
                                    }}
                                    className="rounded p-1 text-[#64748B] opacity-0 transition-all hover:bg-[var(--office-chrome)] hover:text-[var(--office-accent)] group-hover:opacity-100"
                                    title={isAr ? 'نسخ' : 'Copy'}
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                              <td
                                className={`px-4 py-3 text-start font-medium ${
                                  hasArabic(a.designation) ? '' : 'font-latin'
                                }`}
                              >
                                {a.designation}
                              </td>
                              <td className="px-4 py-3 text-center whitespace-nowrap">
                                {a.device_type || DEFAULT_DEVICE_TYPE}
                              </td>
                              <td className="px-4 py-3 text-start">{a.beneficiary || '—'}</td>
                              <td className="px-4 py-3 text-start">{a.supplier || '—'}</td>
                              <td className="px-4 py-3 text-center whitespace-nowrap">
                                <span className={statusChipClass(a.status)}>
                                  {formatStatus(a.status, activeLang)}
                                </span>
                              </td>
                              <td
                                dir="ltr"
                                className="font-mono-tabular px-4 py-3 text-center whitespace-nowrap"
                              >
                                {a.receipt_date || '—'}
                              </td>
                              <td
                                dir="ltr"
                                className="font-mono-tabular px-4 py-3 text-center font-semibold whitespace-nowrap"
                              >
                                {a.c12_voucher_no ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <span>{a.c12_voucher_no}</span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleCopyText(
                                          a.c12_voucher_no,
                                          isAr ? 'سند C12' : 'C12'
                                        );
                                      }}
                                      className="rounded p-1 text-[#64748B] opacity-0 transition-all hover:bg-[var(--office-chrome)] hover:text-[var(--office-accent)] group-hover:opacity-100"
                                      title={isAr ? 'نسخ' : 'Copy'}
                                    >
                                      <Copy className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  '—'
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

              {/* Floating Contextual Action Bar when a row is selected */}
              {selectedAsset && !drawerOpen && (
                <div
                  className="no-print float-bar-in fixed bottom-14 left-1/2 z-30 flex max-w-[94vw] items-center gap-2 rounded-2xl border border-[var(--office-border)] bg-[var(--office-surface)]/95 px-3.5 py-2 backdrop-blur-md"
                  style={{ boxShadow: 'var(--office-shadow-lg)' }}
                >
                  <span
                    dir="ltr"
                    className="font-latin hidden max-w-[140px] truncate px-2 text-sm font-bold text-[#0F172A] sm:inline dark:text-white"
                  >
                    {selectedAsset.serial_number}
                  </span>
                  <span className="hidden h-6 w-px bg-[var(--office-border)] sm:block" />
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(true)}
                    className="office-accent-bg inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-bold"
                  >
                    <Eye className="h-4 w-4" />
                    <span>{isAr ? 'معاينة' : 'Inspect'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssetModal({ open: true, editing: selectedAsset })}
                    className="office-btn min-h-[2.5rem] rounded-xl px-3.5 text-sm"
                  >
                    <Pencil className="h-4 w-4" />
                    <span>{isAr ? 'تعديل' : 'Edit'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenTicketModal(true)}
                    className="office-btn min-h-[2.5rem] rounded-xl px-3.5 text-sm"
                  >
                    <Wrench className="h-4 w-4" />
                    <span className="hidden md:inline">{isAr ? 'صيانة' : 'Ticket'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleViewHistory(selectedAsset)}
                    className="office-btn min-h-[2.5rem] rounded-xl px-3.5 text-sm"
                  >
                    <History className="h-4 w-4" />
                    <span className="hidden md:inline">{isAr ? 'السجل' : 'History'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selectedAsset)}
                    className="office-btn office-btn-danger min-h-[2.5rem] rounded-xl px-3 text-sm"
                    title={isAr ? 'حذف' : 'Delete'}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedAssetId(null)}
                    className="office-btn-ghost h-9 w-9 rounded-lg px-0"
                    title={isAr ? 'إلغاء التحديد' : 'Deselect'}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ================= PAGE 2: EXECUTIVE SUMMARY ================= */}
          {route === 'dashboard' && (
            <div key="dashboard" className="page-transition min-h-0 flex-1 overflow-y-auto p-5 lg:p-7">
              <div className="mx-auto max-w-7xl space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-base text-[#64748B] dark:text-[#94A3B8]">
                      {pageTitles.dashboard.desc}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setRoute('assets')}
                      className="office-btn h-11 rounded-xl px-5"
                    >
                      <Table2 className="h-4 w-4" />
                      <span>{isAr ? 'عرض جدول العتاد' : 'Open Assets Table'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRoute('assets');
                        setAssetModal({ open: true, editing: null });
                      }}
                      className="office-accent-bg inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold"
                    >
                      <Plus className="h-5 w-5" />
                      <span>{isAr ? 'إضافة جهاز' : 'Add Asset'}</span>
                    </button>
                  </div>
                </div>

                {/* 4 Commanding KPI Cards */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    {
                      label: isAr ? 'إجمالي العتاد' : 'Total Assets',
                      value: kpis.total,
                      sub: isAr ? 'جميع الأجهزة المسجلة' : 'All registered hardware',
                      color: 'var(--office-accent)',
                      onClick: () => goToAssetsWithFilter({}),
                    },
                    {
                      label: isAr ? 'قيد الاستغلال' : 'Assigned',
                      value: kpis.assigned,
                      sub:
                        kpis.total > 0
                          ? `${Math.round((kpis.assigned / kpis.total) * 100)}% ${isAr ? 'من الإجمالي' : 'of total'}`
                          : '0%',
                      color: 'var(--status-assigned)',
                      onClick: () => goToAssetsWithFilter({ status: 'قيد الاستغلال' }),
                    },
                    {
                      label: isAr ? 'في المخزن' : 'In Stock',
                      value: kpis.inStock,
                      sub:
                        kpis.total > 0
                          ? `${Math.round((kpis.inStock / kpis.total) * 100)}% ${isAr ? 'جاهز للتخصيص' : 'ready to deploy'}`
                          : '0%',
                      color: 'var(--status-stock)',
                      onClick: () => goToAssetsWithFilter({ status: 'في المخزن' }),
                    },
                    {
                      label: isAr ? 'قيد الصيانة' : 'In Maintenance',
                      value: kpis.maint,
                      sub: `${openMaintCount} ${isAr ? 'تذكرة مفتوحة' : 'open tickets'}`,
                      color: 'var(--status-maint)',
                      onClick: () => goToAssetsWithFilter({ status: 'قيد الصيانة' }),
                    },
                  ].map((stat) => (
                    <button
                      key={stat.label}
                      type="button"
                      onClick={stat.onClick}
                      style={{ '--kpi-accent': stat.color } as React.CSSProperties}
                      className="luxury-card kpi-card group p-6 text-start"
                    >
                      <div className="text-sm font-bold text-[#64748B] dark:text-[#94A3B8]">
                        {stat.label}
                      </div>
                      <div
                        className="font-mono-tabular mt-2 text-4xl font-bold"
                        style={{ color: stat.color }}
                      >
                        {stat.value}
                      </div>
                      <div className="mt-2 text-sm text-[#64748B] dark:text-[#94A3B8]">
                        {stat.sub}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Two-Column Analytics Row */}
                <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
                  {/* Category Distribution Bars */}
                  <section className="luxury-card flex flex-col p-6 lg:col-span-7">
                    <div className="mb-5 flex items-center justify-between gap-2">
                      <h2 className="text-lg font-bold">
                        {isAr ? 'التوزيع حسب صنف الجهاز' : 'Distribution by Category'}
                      </h2>
                      <span className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                        {isAr ? 'اضغط للتصفية' : 'Click to filter'}
                      </span>
                    </div>
                    <div className="space-y-3.5">
                      {categoryCounts.map(([dt, count]) => {
                        const pct = kpis.total > 0 ? Math.round((count / kpis.total) * 100) : 0;
                        const barWidth = count > 0 ? Math.max(4, Math.round((count / maxCategoryCount) * 100)) : 0;
                        return (
                          <button
                            key={dt}
                            type="button"
                            onClick={() => goToAssetsWithFilter({ deviceType: dt })}
                            className="group block w-full rounded-lg p-1.5 text-start transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#1E232B]"
                          >
                            <div className="mb-1.5 flex items-center justify-between text-sm">
                              <span className="font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                                {dt}
                              </span>
                              <span className="font-mono-tabular text-[#475569] dark:text-[#94A3B8]">
                                <strong className="text-[#0F172A] dark:text-white">{count}</strong> · {pct}%
                              </span>
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full border border-[var(--office-gridline)] bg-[#E8EDF3] dark:bg-[#262C36]">
                              <div
                                className="bar-grow h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${barWidth}%`,
                                  backgroundColor: 'var(--office-accent)',
                                }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Interactive Donut Status Breakdown */}
                  <section className="luxury-card flex flex-col justify-between p-6 lg:col-span-5">
                    <h2 className="mb-5 text-lg font-bold">
                      {isAr ? 'توزيع حالات العتاد' : 'Fleet Status Breakdown'}
                    </h2>
                    <DonutStatusChart
                      lang={activeLang}
                      assigned={kpis.assigned}
                      inStock={kpis.inStock}
                      maint={kpis.maint}
                      retired={kpis.retired}
                      onSelectStatus={(st) => goToAssetsWithFilter({ status: st })}
                    />
                    <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[var(--office-gridline)] pt-4 text-sm">
                      <div className="rounded-xl bg-[var(--office-chrome)] p-3">
                        <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                          {isAr ? 'المستفيدون / المزودون' : 'People / Vendors'}
                        </div>
                        <div className="font-mono-tabular mt-1 text-lg font-bold text-[#0F172A] dark:text-white">
                          {beneficiaries.length} / {suppliersList.length}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[var(--office-chrome)] p-3">
                        <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                          {isAr ? 'تكاليف الصيانة' : 'Maintenance Spend'}
                        </div>
                        <div className="font-mono-tabular mt-1 text-lg font-bold text-[#0F172A] dark:text-white">
                          {totalMaintCost.toFixed(0)} {isAr ? 'د.ج' : 'DZD'}
                        </div>
                      </div>
                    </div>
                  </section>
                </div>

                {/* Top Suppliers & Top Beneficiaries Row */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  <section className="luxury-card p-6">
                    <div className="mb-4 flex items-center justify-between">
                      <h2 className="text-lg font-bold">
                        {isAr ? 'أكثر المزودين توريداً' : 'Top Suppliers'}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setRoute('suppliers')}
                        className="office-accent-text text-sm font-bold hover:underline"
                      >
                        {isAr ? 'عرض الكل' : 'View all'}
                      </button>
                    </div>
                    {topSuppliers.length === 0 ? (
                      <div className="flex flex-col items-center gap-2.5 py-8 text-center">
                        <div className="empty-icon-frame h-11 w-11">
                          <Building2 className="h-5 w-5" />
                        </div>
                        <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                          {isAr ? 'لا توجد بيانات مزودين بعد.' : 'No supplier data yet.'}
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--office-gridline)]">
                        {topSuppliers.map(([name, count]) => (
                          <button
                            key={name}
                            type="button"
                            onClick={() => goToAssetsWithFilter({ supplier: name })}
                            className="flex w-full items-center justify-between gap-3 py-3 text-start transition-colors hover:bg-[var(--office-chrome)]"
                          >
                            <span className="truncate font-bold text-[#0F172A] dark:text-white">
                              {name}
                            </span>
                            <span className="font-mono-tabular shrink-0 rounded-lg bg-[var(--office-accent-soft)] px-2.5 py-0.5 text-sm font-bold text-[var(--office-accent-text)]">
                              {count}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="luxury-card p-6">
                    <div className="mb-4 flex items-center justify-between">
                      <h2 className="text-lg font-bold">
                        {isAr ? 'أكثر المستفيدين حيازةً للأجهزة' : 'Top Beneficiaries'}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setRoute('beneficiaries')}
                        className="office-accent-text text-sm font-bold hover:underline"
                      >
                        {isAr ? 'عرض الكل' : 'View all'}
                      </button>
                    </div>
                    {topBeneficiaries.length === 0 ? (
                      <div className="flex flex-col items-center gap-2.5 py-8 text-center">
                        <div className="empty-icon-frame h-11 w-11">
                          <Users className="h-5 w-5" />
                        </div>
                        <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                          {isAr ? 'لا توجد بيانات مستفيدين بعد.' : 'No beneficiary data yet.'}
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--office-gridline)]">
                        {topBeneficiaries.map(([name, count]) => (
                          <button
                            key={name}
                            type="button"
                            onClick={() => goToAssetsWithFilter({ beneficiary: name })}
                            className="flex w-full items-center justify-between gap-3 py-3 text-start transition-colors hover:bg-[var(--office-chrome)]"
                          >
                            <span className="truncate font-bold text-[#0F172A] dark:text-white">
                              {name}
                            </span>
                            <span className="font-mono-tabular shrink-0 rounded-lg bg-[var(--office-accent-soft)] px-2.5 py-0.5 text-sm font-bold text-[var(--office-accent-text)]">
                              {count}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                </div>

                {/* Recent Assets & Latest Maintenance Row */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  <section className="luxury-card overflow-hidden">
                    <div className="flex items-center justify-between border-b border-[var(--office-gridline)] bg-[var(--office-chrome)] px-6 py-4">
                      <h2 className="text-lg font-bold">
                        {isAr ? 'أحدث الأجهزة المسجلة' : 'Recent Assets'}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setRoute('assets')}
                        className="office-accent-text text-sm font-bold hover:underline"
                      >
                        {isAr ? 'فتح الجدول' : 'Open table'}
                      </button>
                    </div>
                    {recentAssets.length === 0 ? (
                      <div className="flex flex-col items-center gap-2.5 py-10 text-center">
                        <div className="empty-icon-frame h-11 w-11">
                          <Table2 className="h-5 w-5" />
                        </div>
                        <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                          {isAr ? 'لا توجد أجهزة مسجلة.' : 'No assets yet.'}
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--office-gridline)]">
                        {recentAssets.map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => {
                              setRoute('assets');
                              setSelectedAssetId(a.id);
                              setDrawerOpen(true);
                            }}
                            className="flex w-full items-center justify-between gap-3 px-6 py-3.5 text-start transition-colors hover:bg-[var(--office-chrome)]"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-bold text-[#0F172A] dark:text-white">
                                {a.designation}
                              </div>
                              <div className="font-latin truncate text-xs text-[#64748B] dark:text-[#94A3B8]">
                                {a.serial_number} {a.beneficiary ? `· ${a.beneficiary}` : ''}
                              </div>
                            </div>
                            <span className={statusChipClass(a.status)}>
                              {formatStatus(a.status, activeLang)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="luxury-card overflow-hidden">
                    <div className="flex items-center justify-between border-b border-[var(--office-gridline)] bg-[var(--office-chrome)] px-6 py-4">
                      <h2 className="text-lg font-bold">
                        {isAr ? 'آخر تذاكر الصيانة' : 'Latest Maintenance Tickets'}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setRoute('maintenance')}
                        className="office-accent-text text-sm font-bold hover:underline"
                      >
                        {isAr ? 'عرض الكل' : 'View all'}
                      </button>
                    </div>
                    {recentMaint.length === 0 ? (
                      <div className="flex flex-col items-center gap-2.5 py-10 text-center">
                        <div className="empty-icon-frame h-11 w-11">
                          <Wrench className="h-5 w-5" />
                        </div>
                        <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                          {isAr ? 'لا توجد تذاكر صيانة مسجلة.' : 'No maintenance tickets yet.'}
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--office-gridline)]">
                        {recentMaint.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center justify-between gap-3 px-6 py-3.5"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-bold text-[#0F172A] dark:text-white">
                                {m.serial_number || `#${m.asset_id}`}
                              </div>
                              <div className="truncate text-xs text-[#64748B] dark:text-[#94A3B8]">
                                {m.description || m.issue_date}
                              </div>
                            </div>
                            <span
                              className={`shrink-0 text-xs font-bold ${
                                m.status === 'مفتوح'
                                  ? 'text-[var(--status-maint)]'
                                  : 'text-[var(--status-stock)]'
                              }`}
                            >
                              {m.status === 'مفتوح'
                                ? isAr
                                  ? 'مفتوح'
                                  : 'Open'
                                : isAr
                                  ? 'منجز'
                                  : 'Resolved'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              </div>
            </div>
          )}

          {/* ================= PAGE 3: BENEFICIARIES ================= */}
          {route === 'beneficiaries' && (
            <div key="beneficiaries" className="page-transition flex min-h-0 flex-1 flex-col gap-3.5 overflow-hidden p-4 lg:p-5">
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold text-[#475569] dark:text-[#94A3B8]">
                  {isAr ? 'إجمالي المستفيدين:' : 'Total beneficiaries:'}{' '}
                  <strong className="font-mono-tabular text-[#0F172A] dark:text-white">
                    {beneficiaries.length}
                  </strong>
                </p>
                <button
                  type="button"
                  onClick={() => setBeneficiaryModal({ open: true, editing: null })}
                  className="office-accent-bg inline-flex min-h-[2.8rem] items-center gap-2 rounded-xl px-5 text-base font-bold"
                >
                  <Plus className="h-5 w-5" />
                  <span>{isAr ? 'إضافة مستفيد جديد' : 'Add Beneficiary'}</span>
                </button>
              </div>

              <div className="luxury-card flex min-h-0 flex-1 flex-col overflow-hidden">
                <div className="flex shrink-0 items-center gap-3 border-b border-[#E6ECF3] bg-[#F8FAFC] px-4 py-3 dark:border-[#2C333E] dark:bg-[#1E232B]">
                  <div className="relative w-full max-w-md">
                    <Search className="pointer-events-none absolute top-1/2 start-3.5 h-5 w-5 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="text"
                      value={benSearch}
                      onChange={(e) => setBenSearch(e.target.value)}
                      placeholder={
                        isAr
                          ? 'بحث بالاسم أو القسم أو رقم الهاتف...'
                          : 'Search by name, department, or phone...'
                      }
                      className="office-input w-full ps-11"
                    />
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-auto">
                  <table className="excel-grid">
                    <thead>
                      <tr>
                        <th className="w-20 px-4 py-3.5 text-center">{isAr ? 'الرقم' : 'ID'}</th>
                        <th className="px-4 py-3.5 text-start">{isAr ? 'الاسم الكامل' : 'Name'}</th>
                        <th className="px-4 py-3.5 text-start">{isAr ? 'القسم / المصلحة' : 'Department'}</th>
                        <th className="px-4 py-3.5 text-center">{isAr ? 'الهاتف' : 'Phone'}</th>
                        <th className="px-4 py-3.5 text-center">{isAr ? 'الأجهزة المسندة' : 'Assets'}</th>
                        <th className="px-4 py-3.5 text-start">{isAr ? 'ملاحظات' : 'Notes'}</th>
                        <th className="w-52 px-4 py-3.5 text-center">{isAr ? 'إجراءات' : 'Actions'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredBeneficiaries.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-6 py-16 text-center">
                            <div className="mx-auto flex max-w-md flex-col items-center gap-3">
                              <div className="empty-icon-frame h-14 w-14">
                                <Users className="h-7 w-7" />
                              </div>
                              <div className="text-base font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                                {isAr ? 'لا يوجد مستفيدون مسجلون.' : 'No beneficiaries recorded.'}
                              </div>
                              <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                                {isAr
                                  ? 'أضف المستفيدين لتسهيل إسناد العتاد وتتبع المسؤولية.'
                                  : 'Add beneficiaries to streamline hardware assignment and tracking.'}
                              </p>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        filteredBeneficiaries.map((b) => {
                          const count =
                            typeof b.asset_count === 'number'
                              ? b.asset_count
                              : assets.filter((a) => a.beneficiary === b.name).length;
                          const parts = b.name.trim().split(/\s+/);
                          return (
                            <tr key={b.id}>
                              <td className="font-mono-tabular px-4 py-3 text-center text-[#64748B]">
                                {b.id}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  <AvatarBadge
                                    avatarUrl="preset:sapphire"
                                    firstName={parts[0] || b.name}
                                    lastName={parts[1] || ''}
                                    size="sm"
                                  />
                                  <span className="font-bold">{b.name}</span>
                                </div>
                              </td>
                              <td className="px-4 py-3">{b.department || '—'}</td>
                              <td dir="ltr" className="font-mono-tabular px-4 py-3 text-center">
                                {b.phone || '—'}
                              </td>
                              <td className="px-4 py-3 text-center">
                                {count > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => goToAssetsWithFilter({ beneficiary: b.name })}
                                    className="office-accent-text font-mono-tabular font-bold hover:underline"
                                  >
                                    {count}
                                  </button>
                                ) : (
                                  <span className="font-mono-tabular text-[#64748B]">0</span>
                                )}
                              </td>
                              <td className="px-4 py-3">{b.notes || '—'}</td>
                              <td className="px-4 py-2.5 text-center">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setBeneficiaryModal({ open: true, editing: b })}
                                    className="office-btn min-h-[2.3rem] px-3.5 text-sm"
                                  >
                                    <Pencil className="h-4 w-4" />
                                    <span>{isAr ? 'تعديل' : 'Edit'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteBenTarget(b)}
                                    className="office-btn office-btn-danger min-h-[2.3rem] px-3 text-sm"
                                    title={isAr ? 'حذف' : 'Delete'}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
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
          )}

          {/* ================= PAGE 3B: SUPPLIERS ================= */}
          {route === 'suppliers' && (
            <div key="suppliers" className="page-transition flex min-h-0 flex-1 flex-col gap-3.5 overflow-hidden p-4 lg:p-5">
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold text-[#475569] dark:text-[#94A3B8]">
                  {isAr ? 'إجمالي المزودين:' : 'Total suppliers:'}{' '}
                  <strong className="font-mono-tabular text-[#0F172A] dark:text-white">
                    {suppliersList.length}
                  </strong>
                </p>
                <button
                  type="button"
                  onClick={() => setSupplierModal({ open: true, editing: null })}
                  className="office-accent-bg inline-flex min-h-[2.8rem] items-center gap-2 rounded-xl px-5 text-base font-bold"
                >
                  <Plus className="h-5 w-5" />
                  <span>{isAr ? 'إضافة مزود جديد' : 'Add Supplier'}</span>
                </button>
              </div>

              <div className="luxury-card flex min-h-0 flex-1 flex-col overflow-hidden">
                <div className="flex shrink-0 items-center gap-3 border-b border-[var(--office-border)] bg-[var(--office-chrome)] px-4 py-3">
                  <div className="relative w-full max-w-md">
                    <Search className="pointer-events-none absolute top-1/2 start-3.5 h-5 w-5 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="text"
                      value={supSearch}
                      onChange={(e) => setSupSearch(e.target.value)}
                      placeholder={
                        isAr
                          ? 'بحث بالاسم أو العنوان أو رقم الهاتف...'
                          : 'Search by name, contact, or phone...'
                      }
                      className="office-input w-full ps-11"
                    />
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-auto">
                  <table className="excel-grid">
                    <thead>
                      <tr>
                        <th className="w-20 px-4 py-3.5 text-center">{isAr ? 'الرقم' : 'ID'}</th>
                        <th className="px-4 py-3.5 text-start">{isAr ? 'اسم الشركة / المزود' : 'Supplier Name'}</th>
                        <th className="px-4 py-3.5 text-start">{isAr ? 'العنوان / جهة الاتصال' : 'Address / Contact'}</th>
                        <th className="px-4 py-3.5 text-center">{isAr ? 'الهاتف' : 'Phone'}</th>
                        <th className="px-4 py-3.5 text-center">{isAr ? 'الأجهزة الموردة' : 'Assets'}</th>
                        <th className="px-4 py-3.5 text-start">{isAr ? 'ملاحظات' : 'Notes'}</th>
                        <th className="w-52 px-4 py-3.5 text-center">{isAr ? 'إجراءات' : 'Actions'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredSuppliers.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-6 py-16 text-center">
                            <div className="mx-auto flex max-w-md flex-col items-center gap-3">
                              <div className="empty-icon-frame h-14 w-14">
                                <Building2 className="h-7 w-7" />
                              </div>
                              <div className="text-base font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                                {isAr ? 'لا يوجد مزودون مسجلون.' : 'No suppliers recorded.'}
                              </div>
                              <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                                {isAr
                                  ? 'أضف بيانات الموردين والشركات لربطها بالأجهزة وتسهيل البحث.'
                                  : 'Add supplier profiles to link vendors directly with your assets.'}
                              </p>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        filteredSuppliers.map((s) => {
                          const count =
                            typeof s.asset_count === 'number'
                              ? s.asset_count
                              : assets.filter((a) => a.supplier === s.name).length;
                          const parts = s.name.trim().split(/\s+/);
                          return (
                            <tr key={s.id}>
                              <td className="font-mono-tabular px-4 py-3 text-center text-[#64748B]">
                                {s.id}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  <AvatarBadge
                                    avatarUrl="preset:emerald"
                                    firstName={parts[0] || s.name}
                                    lastName={parts[1] || ''}
                                    size="sm"
                                  />
                                  <span className="font-bold">{s.name}</span>
                                </div>
                              </td>
                              <td className="px-4 py-3">{s.contact_info || '—'}</td>
                              <td dir="ltr" className="font-mono-tabular px-4 py-3 text-center">
                                {s.phone || '—'}
                              </td>
                              <td className="px-4 py-3 text-center">
                                {count > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => goToAssetsWithFilter({ supplier: s.name })}
                                    className="office-accent-text font-mono-tabular font-bold hover:underline"
                                  >
                                    {count}
                                  </button>
                                ) : (
                                  <span className="font-mono-tabular text-[#64748B]">0</span>
                                )}
                              </td>
                              <td className="px-4 py-3">{s.notes || '—'}</td>
                              <td className="px-4 py-2.5 text-center">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setSupplierModal({ open: true, editing: s })}
                                    className="office-btn min-h-[2.3rem] px-3.5 text-sm"
                                  >
                                    <Pencil className="h-4 w-4" />
                                    <span>{isAr ? 'تعديل' : 'Edit'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteSupTarget(s)}
                                    className="office-btn office-btn-danger min-h-[2.3rem] px-3 text-sm"
                                    title={isAr ? 'حذف' : 'Delete'}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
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
          )}

          {/* ================= PAGE 4: MAINTENANCE DESK ================= */}
          {route === 'maintenance' && (
            <div key="maintenance" className="page-transition flex min-h-0 flex-1 flex-col gap-3.5 overflow-hidden p-4 lg:p-5">
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-[#475569] dark:text-[#94A3B8]">
                  <span>
                    {isAr ? 'مفتوحة' : 'Open'}{' '}
                    <strong className="font-mono-tabular text-[#C2410C] dark:text-[#FB923C]">
                      {openMaintCount}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isAr ? 'منجزة' : 'Resolved'}{' '}
                    <strong className="font-mono-tabular text-[#0F6E3A] dark:text-[#4ADE80]">
                      {resolvedMaintCount}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isAr ? 'إجمالي التكاليف' : 'Total cost'}{' '}
                    <strong className="font-mono-tabular text-[#0F172A] dark:text-white">
                      {totalMaintCost.toFixed(2)}
                    </strong>
                  </span>
                </div>

                <button
                  type="button"
                  disabled={assets.length === 0}
                  onClick={() => setOpenTicketModal(true)}
                  className="office-accent-bg inline-flex min-h-[2.8rem] items-center gap-2 rounded-xl px-5 text-base font-bold disabled:opacity-50"
                >
                  <Plus className="h-5 w-5" />
                  <span>{isAr ? 'فتح تذكرة صيانة' : 'Open Ticket'}</span>
                </button>
              </div>

              <div className="luxury-card flex min-h-0 flex-1 flex-col overflow-hidden">
                {/* Segmented Filter Control */}
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#E6ECF3] bg-[#F8FAFC] px-4 py-3 dark:border-[#2C333E] dark:bg-[#1E232B]">
                  <div className="inline-flex items-center gap-1 rounded-xl border border-[#DCE3EC] bg-[#F1F4F9] p-1 dark:border-[#2C333E] dark:bg-[#14181E]">
                    {(
                      [
                        { key: '', label: `${isAr ? 'الكل' : 'All'} (${maintenanceLogs.length})` },
                        { key: 'مفتوح', label: `${isAr ? 'مفتوحة' : 'Open'} (${openMaintCount})` },
                        {
                          key: 'منجز',
                          label: `${isAr ? 'منجزة' : 'Resolved'} (${resolvedMaintCount})`,
                        },
                      ] as const
                    ).map((opt) => {
                      const active = maintFilter === opt.key;
                      return (
                        <button
                          key={opt.key || 'all'}
                          type="button"
                          onClick={() => setMaintFilter(opt.key)}
                          className={`min-h-[2.3rem] rounded-lg px-4 text-sm font-bold transition-all ${
                            active
                              ? 'bg-[#FFFFFF] text-[#0F172A] shadow-sm dark:bg-[#252B35] dark:text-white'
                              : 'text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-auto">
                  <table className="excel-grid">
                    <thead>
                      <tr>
                        <th className="w-20 px-4 py-3.5 text-center">#</th>
                        <th className="px-4 py-3.5 text-start">{isAr ? 'الرقم التسلسلي' : 'Serial'}</th>
                        <th className="px-4 py-3.5 text-center">{isAr ? 'التاريخ' : 'Date'}</th>
                        <th className="px-4 py-3.5 text-start">{isAr ? 'وصف العطل' : 'Issue'}</th>
                        <th className="px-4 py-3.5 text-start">{isAr ? 'الإجراء' : 'Action'}</th>
                        <th className="px-4 py-3.5 text-center">{isAr ? 'التكلفة' : 'Cost'}</th>
                        <th className="px-4 py-3.5 text-center">{isAr ? 'الحالة' : 'Status'}</th>
                        <th className="w-40 px-4 py-3.5 text-center">{isAr ? 'إجراء' : 'Resolve'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredMaintenance.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-6 py-16 text-center">
                            <div className="mx-auto flex max-w-md flex-col items-center gap-3">
                              <div className="empty-icon-frame h-14 w-14">
                                <Wrench className="h-7 w-7" />
                              </div>
                              <div className="text-base font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                                {isAr ? 'لا توجد تذاكر صيانة في هذا التصنيف.' : 'No maintenance tickets.'}
                              </div>
                              <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                                {isAr
                                  ? 'كل الأجهزة تعمل بحالة جيدة أو يمكنك فتح تذكرة صيانة جديدة.'
                                  : 'All devices look healthy, or open a new maintenance ticket anytime.'}
                              </p>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        filteredMaintenance.map((m) => {
                          const assetRef = assets.find((a) => a.id === m.asset_id);
                          const serial =
                            m.serial_number || assetRef?.serial_number || `#${m.asset_id}`;
                          return (
                            <tr key={m.id}>
                              <td className="font-mono-tabular px-4 py-3 text-center text-[#64748B]">
                                {m.id}
                              </td>
                              <td dir="ltr" className="font-latin px-4 py-3 text-start font-bold">
                                {serial}
                              </td>
                              <td dir="ltr" className="font-mono-tabular px-4 py-3 text-center">
                                {m.issue_date}
                              </td>
                              <td className="px-4 py-3">{m.description}</td>
                              <td className="px-4 py-3">{m.action_taken || '—'}</td>
                              <td className="font-mono-tabular px-4 py-3 text-center font-semibold">
                                {Number(m.cost || 0).toFixed(2)}
                              </td>
                              <td className="px-4 py-3 text-center">
                                <span
                                  className={`font-bold ${
                                    m.status === 'مفتوح'
                                      ? 'text-[#C2410C] dark:text-[#FB923C]'
                                      : 'text-[#0F6E3A] dark:text-[#4ADE80]'
                                  }`}
                                >
                                  {m.status}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-center">
                                {m.status === 'مفتوح' ? (
                                  <button
                                    type="button"
                                    onClick={() => setResolveTicketTarget(m)}
                                    className="office-accent-bg inline-flex min-h-[2.3rem] items-center gap-1.5 rounded-lg px-4 text-sm font-bold"
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                    <span>{isAr ? 'إنجاز' : 'Done'}</span>
                                  </button>
                                ) : (
                                  <span className="text-[#64748B]">—</span>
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
          )}

          {/* ================= PAGE 5: EXECUTIVE SETTINGS ================= */}
          {route === 'settings' && (
            <div key="settings" className="page-transition min-h-0 flex-1 overflow-y-auto p-5 lg:p-7">
              <div className="mx-auto grid max-w-5xl grid-cols-1 gap-5 lg:grid-cols-2">
                {/* Profile Card */}
                <section className="luxury-card flex flex-wrap items-center justify-between gap-4 p-6 lg:col-span-2">
                  <div className="flex items-center gap-4">
                    <AvatarBadge
                      avatarUrl={activeEntry.profile.avatarUrl}
                      firstName={activeEntry.profile.firstName}
                      lastName={activeEntry.profile.lastName}
                      size="lg"
                    />
                    <div>
                      <h2 className="text-xl font-bold">
                        {activeEntry.profile.firstName} {activeEntry.profile.lastName}
                      </h2>
                      <p className="mt-0.5 text-sm text-[#64748B] dark:text-[#94A3B8]">
                        {activeEntry.profile.role || (isAr ? 'مسؤول الحظيرة المعلوماتية' : 'IT Manager')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditProfileOpen(true)}
                    className="office-btn h-12 rounded-xl px-6 text-base"
                  >
                    <UserCog className="h-5 w-5" />
                    <span>{isAr ? 'تعديل الملف الشخصي' : 'Edit Profile'}</span>
                  </button>
                </section>

                {/* Language Selector Card */}
                <section className="luxury-card p-6">
                  <div className="mb-4 flex items-center gap-2.5">
                    <Globe className="office-accent-text h-5 w-5" />
                    <h3 className="text-lg font-bold">{isAr ? 'لغة الواجهة' : 'Interface Language'}</h3>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {(
                      [
                        { key: 'ar', label: 'العربية', sub: 'من اليمين لليسار (RTL)' },
                        { key: 'en', label: 'English', sub: 'Left to right (LTR)' },
                      ] as const
                    ).map((item) => {
                      const active = activeLang === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => {
                            if (activeLang !== item.key) handleToggleLanguage();
                          }}
                          className={`flex min-h-[4.25rem] items-center justify-between rounded-xl border p-4 text-start transition-all ${
                            active
                              ? 'border-[var(--office-accent)] bg-[var(--office-accent-soft)]'
                              : 'border-[#DCE3EC] hover:bg-[#F8FAFC] dark:border-[#2C333E] dark:hover:bg-[#1E232B]'
                          }`}
                        >
                          <div>
                            <div className="text-base font-bold">{item.label}</div>
                            <div className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
                              {item.sub}
                            </div>
                          </div>
                          {active && <Check className="office-accent-text h-5 w-5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Theme & Accent Card */}
                <section className="luxury-card p-6">
                  <div className="mb-4 flex items-center gap-2.5">
                    <Palette className="office-accent-text h-5 w-5" />
                    <h3 className="text-lg font-bold">
                      {isAr ? 'المظهر واللون الرئيسي' : 'Theme & Accent'}
                    </h3>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {(
                      [
                        { key: 'light', label: isAr ? 'فاتح' : 'Light', icon: Sun },
                        { key: 'dark', label: isAr ? 'داكن' : 'Dark', icon: Moon },
                      ] as const
                    ).map((mode) => {
                      const Icon = mode.icon;
                      const active = activeTheme === mode.key;
                      return (
                        <button
                          key={mode.key}
                          type="button"
                          onClick={() => {
                            if (activeTheme !== mode.key) handleToggleTheme();
                          }}
                          className={`flex min-h-[3.2rem] items-center justify-center gap-2 rounded-xl border px-4 text-base font-bold transition-all ${
                            active
                              ? 'border-[var(--office-accent)] bg-[var(--office-accent-soft)]'
                              : 'border-[#DCE3EC] hover:bg-[#F8FAFC] dark:border-[#2C333E] dark:hover:bg-[#1E232B]'
                          }`}
                        >
                          <Icon className="h-5 w-5" />
                          <span>{mode.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    {(
                      [
                        {
                          key: 'fluent_blue',
                          label: isAr ? 'أزرق Microsoft' : 'Microsoft Blue',
                          swatch: '#0067C0',
                        },
                        {
                          key: 'excel_green',
                          label: isAr ? 'أخضر Excel' : 'Excel Green',
                          swatch: '#0F6E3A',
                        },
                      ] as const
                    ).map((p) => {
                      const active = activePreset === p.key;
                      return (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => handleSetPreset(p.key)}
                          className={`flex min-h-[3.2rem] items-center justify-center gap-2.5 rounded-xl border px-3 text-sm font-bold transition-all ${
                            active
                              ? 'border-[var(--office-accent)] bg-[var(--office-accent-soft)]'
                              : 'border-[#DCE3EC] hover:bg-[#F8FAFC] dark:border-[#2C333E] dark:hover:bg-[#1E232B]'
                          }`}
                        >
                          <span
                            className="h-4 w-4 rounded-full"
                            style={{ backgroundColor: p.swatch }}
                          />
                          <span>{p.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Database & Backup Card */}
                <section className="luxury-card p-6 lg:col-span-2">
                  <div className="mb-3 flex items-center gap-2.5">
                    <Database className="office-accent-text h-5 w-5" />
                    <h3 className="text-lg font-bold">
                      {isAr ? 'قاعدة البيانات والنسخ الاحتياطي' : 'Database & Backup'}
                    </h3>
                  </div>
                  <div
                    dir="ltr"
                    className="font-latin mb-5 overflow-x-auto rounded-xl border border-[#E6ECF3] bg-[#F8FAFC] px-4 py-3 text-sm font-semibold text-[#334155] dark:border-[#2C333E] dark:bg-[#1E232B] dark:text-[#CBD5E1]"
                  >
                    {dbPath}
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={handleBackup}
                      className="office-accent-bg inline-flex h-12 items-center gap-2 rounded-xl px-6 text-base font-bold"
                    >
                      <Save className="h-5 w-5" />
                      <span>{isAr ? 'إنشاء نسخة احتياطية' : 'Create Backup'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRestore}
                      className="office-btn h-12 rounded-xl px-6 text-base"
                    >
                      <RotateCcw className="h-5 w-5" />
                      <span>{isAr ? 'استعادة من نسخة' : 'Restore Backup'}</span>
                    </button>
                  </div>
                </section>

                {/* Password Update Card */}
                <section className="luxury-card p-6 lg:col-span-2">
                  <div className="mb-4 flex items-center gap-2.5">
                    <KeyRound className="office-accent-text h-5 w-5" />
                    <h3 className="text-lg font-bold">
                      {isAr ? 'تحديث كلمة مرور الحساب' : 'Update Account Password'}
                    </h3>
                  </div>
                  <form
                    onSubmit={handleChangePassword}
                    className="grid grid-cols-1 gap-3.5 sm:grid-cols-3"
                  >
                    <input
                      type="password"
                      dir="ltr"
                      value={curPw}
                      onChange={(e) => setCurPw(e.target.value)}
                      placeholder={isAr ? 'كلمة المرور الحالية' : 'Current password'}
                      className="office-input"
                    />
                    <input
                      type="password"
                      dir="ltr"
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      placeholder={isAr ? 'كلمة المرور الجديدة' : 'New password'}
                      className="office-input"
                    />
                    <button
                      type="submit"
                      className="office-accent-bg h-[2.65rem] rounded-xl px-6 text-base font-bold"
                    >
                      {isAr ? 'تحديث كلمة المرور' : 'Update Password'}
                    </button>
                  </form>
                  {pwMsg && (
                    <p
                      className={`mt-3 text-sm font-bold ${
                        pwMsg.kind === 'ok'
                          ? 'text-[#0F6E3A] dark:text-[#4ADE80]'
                          : 'text-[#DC2626] dark:text-[#F87171]'
                      }`}
                    >
                      {pwMsg.text}
                    </p>
                  )}
                </section>
              </div>
            </div>
          )}
        </main>

        {/* Clean Office Status Bar */}
        <footer className="no-print executive-footer flex h-10 shrink-0 items-center justify-between gap-4 px-5 text-xs font-medium">
          <div className="flex min-w-0 items-center gap-3 whitespace-nowrap">
            <span className="inline-flex items-center gap-2 font-bold text-[#0F172A] dark:text-[#F1F5F9]">
              <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
              {isAr ? 'الحالة: متصل محلياً' : 'Status: Local Ready'}
            </span>
            <span className="text-[#CBD5E1] dark:text-[#3E4756]">|</span>
            <span className="font-latin truncate" dir="ltr">
              {isAr ? `المسار: ${dbPath}` : `Path: ${dbPath}`}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-3 whitespace-nowrap">
            <span className="font-mono-tabular">
              {isAr ? `عدد السجلات: ${filteredAssets.length}` : `Records: ${filteredAssets.length}`}
            </span>
            <span className="text-[#CBD5E1] dark:text-[#3E4756]">|</span>
            <span className="font-mono-tabular">
              {isAr ? `الإصدار: ${versionLabel}` : `Version: ${versionLabel}`}
            </span>
          </div>
        </footer>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`modal-pop fixed bottom-14 end-5 z-50 rounded-xl border px-5 py-3 text-base font-bold shadow-lg ${
            toast.kind === 'err'
              ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/90 dark:text-red-200'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/90 dark:text-emerald-200'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Modals */}
      {assetModal.open && (
        <AssetModal
          lang={activeLang}
          editing={assetModal.editing}
          beneficiaryOptions={filterOptions.beneficiaries}
          supplierOptions={filterOptions.suppliers}
          deviceTypeOptions={filterOptions.deviceTypes}
          onQuickAddBeneficiary={handleQuickAddBeneficiary}
          onQuickAddSupplier={handleQuickAddSupplier}
          onSave={handleSaveAsset}
          onClose={() => setAssetModal({ open: false, editing: null })}
        />
      )}

      {beneficiaryModal.open && (
        <BeneficiaryModal
          lang={activeLang}
          editing={beneficiaryModal.editing}
          onSave={handleSaveBeneficiary}
          onClose={() => setBeneficiaryModal({ open: false, editing: null })}
        />
      )}

      {supplierModal.open && (
        <SupplierModal
          lang={activeLang}
          editing={supplierModal.editing}
          onSave={handleSaveSupplier}
          onClose={() => setSupplierModal({ open: false, editing: null })}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={isAr ? 'حذف السجل' : 'Delete Asset'}
          message={
            isAr
              ? `هل تريد حذف الجهاز (${deleteTarget.serial_number} — ${deleteTarget.designation}) نهائياً؟`
              : `Delete (${deleteTarget.serial_number} — ${deleteTarget.designation}) permanently?`
          }
          confirmLabel={isAr ? 'حذف' : 'Delete'}
          cancelLabel={isAr ? 'إلغاء' : 'Cancel'}
          danger
          onConfirm={handleConfirmDeleteAsset}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      {deleteBenTarget && (
        <ConfirmDialog
          title={isAr ? 'حذف المستفيد' : 'Delete Beneficiary'}
          message={
            isAr
              ? `هل تريد حذف المستفيد (${deleteBenTarget.name}) من الدليل؟`
              : `Delete beneficiary (${deleteBenTarget.name})?`
          }
          confirmLabel={isAr ? 'حذف' : 'Delete'}
          cancelLabel={isAr ? 'إلغاء' : 'Cancel'}
          danger
          onConfirm={handleConfirmDeleteBeneficiary}
          onCancel={() => setDeleteBenTarget(null)}
        />
      )}

      {deleteSupTarget && (
        <ConfirmDialog
          title={isAr ? 'حذف المزود' : 'Delete Supplier'}
          message={
            isAr
              ? `هل تريد حذف المزود (${deleteSupTarget.name}) من الدليل؟`
              : `Delete supplier (${deleteSupTarget.name})?`
          }
          confirmLabel={isAr ? 'حذف' : 'Delete'}
          cancelLabel={isAr ? 'إلغاء' : 'Cancel'}
          danger
          onConfirm={handleConfirmDeleteSupplier}
          onCancel={() => setDeleteSupTarget(null)}
        />
      )}

      {historyData && (
        <DeviceHistoryModal
          lang={activeLang}
          asset={historyData.asset}
          beneficiaryHistory={historyData.beneficiaryHistory}
          maintenanceLogs={historyData.maintenanceLogs}
          onClose={() => setHistoryData(null)}
        />
      )}

      {openTicketModal && (
        <OpenTicketModal
          lang={activeLang}
          assets={assets}
          onSave={handleOpenTicket}
          onClose={() => setOpenTicketModal(false)}
        />
      )}

      {resolveTicketTarget && (
        <ResolveTicketModal
          lang={activeLang}
          ticket={resolveTicketTarget}
          onSave={handleResolveTicket}
          onClose={() => setResolveTicketTarget(null)}
        />
      )}

      {editProfileOpen && (
        <EditProfileModal
          lang={activeLang}
          profile={activeEntry.profile}
          onSave={handleUpdateProfile}
          onClose={() => setEditProfileOpen(false)}
        />
      )}

      {(pendingWebImport || pendingDesktopImport) && (
        <ModalShell
          title={isAr ? 'سجلات مكررة أثناء الاستيراد' : 'Duplicate Records Detected'}
          onClose={() => {
            setPendingWebImport(null);
            setPendingDesktopImport(null);
          }}
          maxWidth="max-w-lg"
        >
          <p className="text-base leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
            {isAr
              ? `تم العثور على ${
                  pendingDesktopImport?.duplicate_serials?.length ??
                  pendingWebImport?.duplicateSerials.length ??
                  0
                } أرقام تسلسلية موجودة مسبقاً. اختر طريقة المعالجة:`
              : `Found ${
                  pendingDesktopImport?.duplicate_serials?.length ??
                  pendingWebImport?.duplicateSerials.length ??
                  0
                } existing serial numbers. Choose how to proceed:`}
          </p>
          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => handleApplyPendingImport('skip')}
              className="office-btn h-12 rounded-xl px-6 text-base"
            >
              {isAr ? 'تخطي المكرر' : 'Skip duplicates'}
            </button>
            <button
              type="button"
              onClick={() => handleApplyPendingImport('update')}
              className="office-accent-bg h-12 rounded-xl px-7 text-base font-bold"
            >
              {isAr ? 'تحديث المكرر' : 'Update existing'}
            </button>
          </div>
        </ModalShell>
      )}

      {importSummary && (
        <ModalShell
          title={isAr ? 'ملخص الاستيراد' : 'Import Summary'}
          onClose={() => setImportSummary(null)}
          maxWidth="max-w-md"
        >
          <div className="grid grid-cols-2 gap-3.5">
            <div className="rounded-xl border border-[#E6ECF3] bg-[#F8FAFC] p-4 dark:border-[#2C333E] dark:bg-[#1E232B]">
              <div className="text-sm text-[#64748B]">{isAr ? 'مضاف جديد' : 'Imported'}</div>
              <div className="font-mono-tabular mt-1 text-2xl font-bold text-[#0F6E3A] dark:text-[#4ADE80]">
                {importSummary.imported}
              </div>
            </div>
            <div className="rounded-xl border border-[#E6ECF3] bg-[#F8FAFC] p-4 dark:border-[#2C333E] dark:bg-[#1E232B]">
              <div className="text-sm text-[#64748B]">{isAr ? 'محدّث' : 'Updated'}</div>
              <div className="font-mono-tabular mt-1 text-2xl font-bold text-[#0067C0] dark:text-[#60A5FA]">
                {importSummary.updated}
              </div>
            </div>
            <div className="rounded-xl border border-[#E6ECF3] bg-[#F8FAFC] p-4 dark:border-[#2C333E] dark:bg-[#1E232B]">
              <div className="text-sm text-[#64748B]">{isAr ? 'متخطى' : 'Skipped'}</div>
              <div className="font-mono-tabular mt-1 text-2xl font-bold">
                {importSummary.skipped}
              </div>
            </div>
            <div className="rounded-xl border border-[#E6ECF3] bg-[#F8FAFC] p-4 dark:border-[#2C333E] dark:bg-[#1E232B]">
              <div className="text-sm text-[#64748B]">{isAr ? 'غير صالح' : 'Invalid'}</div>
              <div className="font-mono-tabular mt-1 text-2xl font-bold text-[#DC2626] dark:text-[#F87171]">
                {importSummary.invalid}
              </div>
            </div>
          </div>
          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={() => setImportSummary(null)}
              className="office-accent-bg h-12 rounded-xl px-8 text-base font-bold"
            >
              {isAr ? 'إغلاق' : 'Close'}
            </button>
          </div>
        </ModalShell>
      )}

      {/* Smooth Slide-Over Asset Details Drawer */}
      <AssetDetailsDrawer
        open={drawerOpen && selectedAsset !== null}
        lang={activeLang}
        asset={selectedAsset}
        beneficiaryHistory={activeEntry.workspace.beneficiaryHistory}
        maintenanceLogs={maintenanceLogs}
        onClose={() => setDrawerOpen(false)}
        onCopy={handleCopyText}
        onEdit={(a) => setAssetModal({ open: true, editing: a })}
        onDelete={(a) => setDeleteTarget(a)}
        onOpenHistoryModal={(a) => handleViewHistory(a)}
        onOpenTicket={() => setOpenTicketModal(true)}
        onFilterByBeneficiary={(name) => {
          setDrawerOpen(false);
          goToAssetsWithFilter({ beneficiary: name });
        }}
        onFilterBySupplier={(name) => {
          setDrawerOpen(false);
          goToAssetsWithFilter({ supplier: name });
        }}
      />

      {/* Global Command Palette (Ctrl+K) */}
      <CommandPalette
        open={commandOpen}
        lang={activeLang}
        theme={activeTheme}
        assets={assets}
        beneficiaries={beneficiaries}
        suppliers={suppliersList}
        onClose={() => setCommandOpen(false)}
        onNavigate={(r) => setRoute(r)}
        onInspectAsset={(a) => {
          setRoute('assets');
          setSelectedAssetId(a.id);
          setDrawerOpen(true);
        }}
        onFilterBeneficiary={(name) => goToAssetsWithFilter({ beneficiary: name })}
        onFilterSupplier={(name) => goToAssetsWithFilter({ supplier: name })}
        onAddAsset={() => {
          setRoute('assets');
          setAssetModal({ open: true, editing: null });
        }}
        onAddBeneficiary={() => {
          setRoute('beneficiaries');
          setBeneficiaryModal({ open: true, editing: null });
        }}
        onAddSupplier={() => {
          setRoute('suppliers');
          setSupplierModal({ open: true, editing: null });
        }}
        onExportExcel={handleExportExcel}
        onExportPdf={handleExportPdf}
        onToggleTheme={handleToggleTheme}
        onToggleLanguage={handleToggleLanguage}
      />
    </div>
  );
}
