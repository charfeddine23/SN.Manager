import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  LayoutDashboard,
  RotateCcw,
  Settings,
  Table2,
  Users,
  Wrench,
} from 'lucide-react';
import {
  AssetModal,
  BeneficiaryModal,
  ConfirmDialog,
  DeviceHistoryModal,
  ModalShell,
  OpenTicketModal,
  ResolveTicketModal,
  SupplierModal,
} from './components/Modals';
import { AssetDetailsDrawer, CommandPalette } from './components/WorldClassUI';
import { Header } from './components/ui/Header';
import { NavTab, Sidebar } from './components/ui/Sidebar';
import { AssetsView, SortKey } from './components/views/AssetsView';
import { BeneficiariesView } from './components/views/BeneficiariesView';
import { DashboardView } from './components/views/DashboardView';
import { MaintenanceView } from './components/views/MaintenanceView';
import { SettingsView } from './components/views/SettingsView';
import { SuppliersView } from './components/views/SuppliersView';
import {
  BackupMetaDTO,
  DesktopAccountDTO,
  DesktopAppSettingsDTO,
  DesktopBootstrapDTO,
  DesktopJsonAnalysisDTO,
  PyWebViewApi,
  waitForDesktopApi,
} from './desktopBridge';
import {
  APP_VERSION_LABEL,
  DEFAULT_BACKUP_DISPLAY_DIR,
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
  loadPersistedPrefs,
  saveMultiStore,
  savePersistedPrefs,
  writeWebAutoBackupSnapshot,
} from './storage';
import {
  AccountEntry,
  Asset,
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
  tr,
} from './types';
import { RowDensity, formatNumber } from './utils/format';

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
  const [bootError, setBootError] = useState<string | null>(null);
  const [bootstrap, setBootstrap] = useState<DesktopBootstrapDTO | null>(null);

  const [initialPrefs] = useState(() => loadPersistedPrefs());
  const [multiStore, setMultiStore] = useState<MultiAccountStore>(() => loadMultiStore());
  const [guestLang, setGuestLang] = useState<Language>(initialPrefs.language);
  const [guestTheme, setGuestTheme] = useState<ThemeMode>(initialPrefs.theme);
  const [guestPreset, setGuestPreset] = useState<ThemePreset>(initialPrefs.preset);

  const [route, setRoute] = useState<RouteKey>('assets');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.innerWidth < 1024 ? false : initialPrefs.sidebarOpen
  );
  const [rowDensity, setRowDensity] = useState<RowDensity>(initialPrefs.rowDensity);
  const [pageSize, setPageSize] = useState<number>(initialPrefs.pageSize);

  const [dbPathOverride, setDbPathOverride] = useState<string>(initialPrefs.dbPath);
  const [defaultDbPath, setDefaultDbPath] = useState<string>(DEFAULT_DB_DISPLAY_PATH);
  const [dbPathDraft, setDbPathDraft] = useState<string>(initialPrefs.dbPath);
  const [backupDir, setBackupDir] = useState<string>(initialPrefs.backupDir);
  const [defaultBackupDir, setDefaultBackupDir] = useState<string>(DEFAULT_BACKUP_DISPLAY_DIR);
  const [backupDirDraft, setBackupDirDraft] = useState<string>(initialPrefs.backupDir);
  const [autoBackupEnabled, setAutoBackupEnabled] = useState<boolean>(initialPrefs.autoBackupEnabled);
  const [lastBackupAt, setLastBackupAt] = useState<string>(initialPrefs.lastBackupAt);
  const [lastBackupPath, setLastBackupPath] = useState<string>(initialPrefs.lastBackupPath);

  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'err' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Filters & Selection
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

  // Modals & Overlays
  const [assetModal, setAssetModal] = useState<{ open: boolean; editing: Asset | null }>({ open: false, editing: null });
  const [beneficiaryModal, setBeneficiaryModal] = useState<{ open: boolean; editing: Beneficiary | null }>({ open: false, editing: null });
  const [supplierModal, setSupplierModal] = useState<{ open: boolean; editing: Supplier | null }>({ open: false, editing: null });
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [pendingWebImport, setPendingWebImport] = useState<ParsedJsonImport | null>(null);
  const [pendingDesktopImport, setPendingDesktopImport] = useState<DesktopJsonAnalysisDTO | null>(null);
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);

  // Password change (desktop only)
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwMsg, setPwMsg] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const desktopMode = desktopApi !== null;
  const dbPath = desktopMode
    ? dbPathOverride || bootstrap?.db_path || DEFAULT_DB_DISPLAY_PATH
    : 'localStorage (Browser)';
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
  const activePreset: ThemePreset = activeEntry ? activeEntry.workspace.settings.preset : guestPreset;

  // Timer-safe toast notifications
  const showToast = useCallback((msg: string, kind: 'ok' | 'err' = 'ok') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ msg, kind });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const applyDesktopSettings = useCallback((s?: DesktopAppSettingsDTO) => {
    if (!s) return;
    if (s.default_db_path) setDefaultDbPath(s.default_db_path);
    if (s.db_path) {
      setDbPathOverride(s.db_path);
      setDbPathDraft(s.db_path);
    }
    if (s.default_backup_dir) setDefaultBackupDir(s.default_backup_dir);
    if (s.backup_dir) {
      setBackupDir(s.backup_dir);
      setBackupDirDraft(s.backup_dir);
    }
    if (typeof s.auto_backup_enabled === 'boolean') setAutoBackupEnabled(s.auto_backup_enabled);
    if (typeof s.last_backup_at === 'string') setLastBackupAt(s.last_backup_at);
    if (typeof s.last_backup_path === 'string') setLastBackupPath(s.last_backup_path);
    if (typeof s.sidebar_open === 'boolean' && (typeof window === 'undefined' || window.innerWidth >= 1024)) {
      setSidebarOpen(s.sidebar_open);
    }
    savePersistedPrefs({
      ...(s.language ? { language: s.language } : {}),
      ...(s.theme ? { theme: s.theme } : {}),
      ...(s.preset ? { preset: s.preset } : {}),
      ...(s.db_path ? { dbPath: s.db_path } : {}),
      ...(s.backup_dir ? { backupDir: s.backup_dir } : {}),
      ...(typeof s.auto_backup_enabled === 'boolean' ? { autoBackupEnabled: s.auto_backup_enabled } : {}),
      ...(typeof s.last_backup_at === 'string' ? { lastBackupAt: s.last_backup_at } : {}),
      ...(typeof s.last_backup_path === 'string' ? { lastBackupPath: s.last_backup_path } : {}),
      ...(typeof s.sidebar_open === 'boolean' ? { sidebarOpen: s.sidebar_open } : {}),
    });
  }, []);

  const syncBackupMeta = useCallback(
    (meta?: BackupMetaDTO) => {
      if (!meta) return;
      if (meta.last_backup_at) {
        setLastBackupAt(meta.last_backup_at);
        savePersistedPrefs({ lastBackupAt: meta.last_backup_at });
      }
      if (meta.last_backup_path) {
        setLastBackupPath(meta.last_backup_path);
        savePersistedPrefs({ lastBackupPath: meta.last_backup_path });
      }
      if (meta.auto_backup_error) showToast(meta.auto_backup_error, 'err');
    },
    [showToast]
  );

  // Boot sequence (never silently hangs on error!)
  useEffect(() => {
    let mounted = true;
    waitForDesktopApi(1400).then(async (api) => {
      if (!mounted) return;
      if (api) {
        setDesktopApi(api);
        try {
          const res = await api.get_bootstrap();
          if (!mounted) return;
          if (!res.ok || !res.data) {
            setBootError(res.error || 'Failed to initialize local SQLite database.');
            setBootReady(true);
            return;
          }
          setBootstrap(res.data);
          if (res.data.settings) applyDesktopSettings(res.data.settings);
          const accounts = res.data.accounts.map(dtoToAccountEntry);
          const activeId = res.data.active_account_id || accounts[0]?.profile.id || null;
          let ws = res.data.workspace ?? null;
          if (!ws && activeId) {
            const wsRes = await api.get_workspace_data();
            if (wsRes.ok && wsRes.data) ws = wsRes.data;
          }
          const sLang = res.data.settings?.language;
          const sTheme = res.data.settings?.theme;
          const sPreset = res.data.settings?.preset;
          const hydratedAccounts = accounts.map((acc) => {
            const nextSettings = {
              ...acc.workspace.settings,
              ...(sLang ? { language: sLang } : {}),
              ...(sTheme ? { theme: sTheme } : {}),
              ...(sPreset ? { preset: sPreset } : {}),
            };
            return acc.profile.id === activeId && ws
              ? {
                  ...acc,
                  profile: { ...acc.profile, assetCount: ws.assets.length },
                  workspace: {
                    ...acc.workspace,
                    settings: nextSettings,
                    assets: ws.assets,
                    beneficiaries: ws.beneficiaries,
                    suppliers: ws.suppliers ?? acc.workspace.suppliers ?? [],
                    maintenanceLogs: ws.maintenance_logs,
                  },
                }
              : { ...acc, workspace: { ...acc.workspace, settings: nextSettings } };
          });
          if (activeId && hydratedAccounts.length > 0) {
            setMultiStore({ accounts: hydratedAccounts, activeAccountId: activeId });
          } else {
            setBootError('No local database profile was found.');
          }
        } catch (err) {
          if (mounted) {
            setBootError(err instanceof Error ? err.message : 'Unexpected startup error.');
          }
        }
      } else if (mounted) {
        const prefs = loadPersistedPrefs();
        setMultiStore((prev) => ({
          ...prev,
          accounts: prev.accounts.map((acc) => ({
            ...acc,
            workspace: {
              ...acc.workspace,
              settings: {
                ...acc.workspace.settings,
                language: prefs.language,
                theme: prefs.theme,
                preset: prefs.preset,
                sidebarOpen: prefs.sidebarOpen,
                backupDir: prefs.backupDir,
                autoBackupEnabled: prefs.autoBackupEnabled,
                lastBackupAt: prefs.lastBackupAt,
                lastBackupPath: prefs.lastBackupPath,
              },
            },
          })),
        }));
      }
      if (mounted) setBootReady(true);
    });
    return () => {
      mounted = false;
    };
  }, [applyDesktopSettings]);

  // Persist localStorage in web preview mode
  useEffect(() => {
    if (!desktopMode && bootReady) saveMultiStore(multiStore);
  }, [multiStore, desktopMode, bootReady]);

  // Apply html attributes (lang, dir, theme, preset, density)
  useEffect(() => {
    const html = document.documentElement;
    html.lang = activeLang;
    html.dir = activeLang === 'ar' ? 'rtl' : 'ltr';
    html.dataset.preset = activePreset;
    html.dataset.density = rowDensity;
    html.classList.toggle('dark', activeTheme === 'dark');
  }, [activeLang, activeTheme, activePreset, rowDensity]);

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
    (updater: (ws: SnsiStoreState) => SnsiStoreState, triggerAutoBackup = false) => {
      let snapshotForBackup: SnsiStoreState | null = null;
      setMultiStore((prev) => {
        if (!prev.activeAccountId) return prev;
        return {
          ...prev,
          accounts: prev.accounts.map((acc) => {
            if (acc.profile.id !== prev.activeAccountId) return acc;
            const nextWs = updater(acc.workspace);
            if (triggerAutoBackup) snapshotForBackup = nextWs;
            return { ...acc, workspace: nextWs };
          }),
        };
      });
      if (triggerAutoBackup && autoBackupEnabled && !desktopMode) {
        window.setTimeout(() => {
          if (snapshotForBackup) {
            const meta = writeWebAutoBackupSnapshot(snapshotForBackup, backupDir);
            if (meta.saved) {
              setLastBackupAt(meta.lastBackupAt);
              setLastBackupPath(meta.lastBackupPath);
            }
          }
        }, 0);
      }
    },
    [autoBackupEnabled, backupDir, desktopMode]
  );

  const assets = activeEntry?.workspace.assets ?? [];
  const beneficiaries = activeEntry?.workspace.beneficiaries ?? [];
  const suppliersList = activeEntry?.workspace.suppliers ?? [];
  const maintenanceLogs = activeEntry?.workspace.maintenanceLogs ?? [];

  // O(1) lookup maps (eliminates O(N²) render loops!)
  const assetById = useMemo(() => {
    const map = new Map<number, Asset>();
    for (const a of assets) map.set(a.id, a);
    return map;
  }, [assets]);

  const assetCountByBen = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of assets) {
      if (a.beneficiary) map.set(a.beneficiary, (map.get(a.beneficiary) ?? 0) + 1);
    }
    return map;
  }, [assets]);

  const assetCountBySup = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of assets) {
      if (a.supplier) map.set(a.supplier, (map.get(a.supplier) ?? 0) + 1);
    }
    return map;
  }, [assets]);

  const filterOptions = useMemo(() => {
    const bens = Array.from(new Set([...beneficiaries.map((b) => b.name), ...assets.map((a) => a.beneficiary).filter(Boolean)])).sort();
    const suppliers = Array.from(new Set([...suppliersList.map((s) => s.name), ...assets.map((a) => a.supplier).filter(Boolean)])).sort();
    const deviceTypes = Array.from(new Set([...DEVICE_TYPES, ...assets.map((a) => a.device_type).filter(Boolean)]));
    return { beneficiaries: bens, suppliers, deviceTypes };
  }, [assets, beneficiaries, suppliersList]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = assets.filter((a) => {
      if (statusFilter && a.status !== statusFilter) return false;
      if (deviceTypeFilter && (a.device_type || DEFAULT_DEVICE_TYPE) !== deviceTypeFilter) return false;
      if (beneficiaryFilter && a.beneficiary !== beneficiaryFilter) return false;
      if (supplierFilter && a.supplier !== supplierFilter) return false;
      if (q) {
        const hay = `${a.id} ${a.serial_number} ${a.designation} ${a.device_type} ${a.beneficiary} ${a.supplier} ${a.c12_voucher_no} ${a.status}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const cmp =
        sortKey === 'id'
          ? a.id - b.id
          : String(a[sortKey] || '').localeCompare(
              String(b[sortKey] || ''),
              activeLang === 'ar' ? 'ar' : activeLang === 'fr' ? 'fr' : 'en',
              { numeric: true }
            );
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [assets, searchQuery, statusFilter, deviceTypeFilter, beneficiaryFilter, supplierFilter, sortKey, sortDir, activeLang]);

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

  const topSuppliers = useMemo(
    () => Array.from(assetCountBySup.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5),
    [assetCountBySup]
  );

  const topBeneficiaries = useMemo(
    () => Array.from(assetCountByBen.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5),
    [assetCountByBen]
  );

  const recentAssets = useMemo(() => [...assets].sort((a, b) => b.id - a.id).slice(0, 5), [assets]);
  const recentMaint = useMemo(() => [...maintenanceLogs].sort((a, b) => b.id - a.id).slice(0, 5), [maintenanceLogs]);

  const filteredBeneficiaries = useMemo(() => {
    const q = benSearch.trim().toLowerCase();
    if (!q) return beneficiaries;
    return beneficiaries.filter((b) => `${b.name} ${b.department} ${b.phone} ${b.notes}`.toLowerCase().includes(q));
  }, [beneficiaries, benSearch]);

  const filteredSuppliers = useMemo(() => {
    const q = supSearch.trim().toLowerCase();
    if (!q) return suppliersList;
    return suppliersList.filter((s) => `${s.name} ${s.contact_info} ${s.phone} ${s.notes}`.toLowerCase().includes(q));
  }, [suppliersList, supSearch]);

  const filteredMaintenance = useMemo(
    () => (maintFilter ? maintenanceLogs.filter((m) => m.status === maintFilter) : maintenanceLogs),
    [maintenanceLogs, maintFilter]
  );

  const openMaintCount = useMemo(() => maintenanceLogs.filter((m) => m.status === 'مفتوح').length, [maintenanceLogs]);
  const resolvedMaintCount = useMemo(() => maintenanceLogs.filter((m) => m.status === 'منجز').length, [maintenanceLogs]);
  const totalMaintCost = useMemo(() => maintenanceLogs.reduce((acc, m) => acc + (Number(m.cost) || 0), 0), [maintenanceLogs]);
  const maxCategoryCount = Math.max(1, ...categoryCounts.map(([, c]) => c));

  const handleCopyText = useCallback(
    (text: string, label: string) => {
      if (!text) return;
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).catch(() => {});
      showToast(tr(activeLang, `تم نسخ ${label}: ${text}`, `Copied ${label}: ${text}`, `Copié ${label} : ${text}`));
    },
    [activeLang, showToast]
  );

  // Desktop drawer history loader (fixes empty drawer history bug in EXE!)
  const handleLoadAssetHistory = useCallback(
    async (assetId: number) => {
      if (!desktopApi) return null;
      const res = await desktopApi.get_asset_history(assetId);
      if (res.ok && res.data) {
        return {
          beneficiaryHistory: res.data.beneficiary_history,
          maintenanceLogs: res.data.maintenance_logs,
        };
      }
      return null;
    },
    [desktopApi]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        if (commandOpen) return setCommandOpen(false);
        if (assetModal.open) return setAssetModal({ open: false, editing: null });
        if (beneficiaryModal.open) return setBeneficiaryModal({ open: false, editing: null });
        if (supplierModal.open) return setSupplierModal({ open: false, editing: null });
        if (deleteTarget) return setDeleteTarget(null);
        if (deleteBenTarget) return setDeleteBenTarget(null);
        if (deleteSupTarget) return setDeleteSupTarget(null);
        if (historyData) return setHistoryData(null);
        if (openTicketModal) return setOpenTicketModal(false);
        if (resolveTicketTarget) return setResolveTicketTarget(null);
        if (pendingWebImport || pendingDesktopImport) {
          setPendingWebImport(null);
          setPendingDesktopImport(null);
          return;
        }
        if (importSummary) return setImportSummary(null);
        if (drawerOpen) return setDrawerOpen(false);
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
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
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
        const nextIdx =
          e.key === 'ArrowDown'
            ? idx < 0 ? 0 : Math.min(filteredAssets.length - 1, idx + 1)
            : idx < 0 ? 0 : Math.max(0, idx - 1);
        setSelectedAssetId(filteredAssets[nextIdx].id);
      } else if (e.key === 'Enter' && selectedAsset) {
        e.preventDefault();
        setDrawerOpen(true);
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
    pendingWebImport,
    pendingDesktopImport,
    importSummary,
    commandOpen,
    drawerOpen,
  ]);

  const getCurrentFilterPayload = (): Record<string, string> => ({
    quick_search: searchQuery.trim(),
    status_filter: statusFilter,
    device_type_filter: deviceTypeFilter,
    beneficiary_filter: beneficiaryFilter,
    supplier_filter: supplierFilter,
  });

  // Preferences
  const handleToggleSidebar = async () => {
    const next = !sidebarOpen;
    setSidebarOpen(next);
    if (typeof window === 'undefined' || window.innerWidth >= 1024) {
      savePersistedPrefs({ sidebarOpen: next });
      if (desktopApi) await desktopApi.update_preferences({ sidebarOpen: next });
    }
  };

  const handleDensityChange = (next: RowDensity) => {
    setRowDensity(next);
    savePersistedPrefs({ rowDensity: next });
  };

  const handlePageSizeChange = (next: number) => {
    setPageSize(next);
    savePersistedPrefs({ pageSize: next });
  };

  const handleSetLanguage = async (next: Language) => {
    savePersistedPrefs({ language: next });
    if (!activeEntry) return setGuestLang(next);
    updateActiveWorkspace((ws) => ({ ...ws, settings: { ...ws.settings, language: next } }));
    if (desktopApi) await desktopApi.update_preferences({ language: next });
  };

  const handleToggleLanguage = async () => {
    const next: Language = activeLang === 'ar' ? 'fr' : activeLang === 'fr' ? 'en' : 'ar';
    await handleSetLanguage(next);
  };

  const handleSetTheme = async (next: ThemeMode) => {
    if (next === activeTheme) return;
    savePersistedPrefs({ theme: next });
    if (!activeEntry) return setGuestTheme(next);
    updateActiveWorkspace((ws) => ({ ...ws, settings: { ...ws.settings, theme: next } }));
    if (desktopApi) await desktopApi.update_preferences({ theme: next });
  };

  const handleToggleTheme = () => handleSetTheme(activeTheme === 'dark' ? 'light' : 'dark');

  const handleSetPreset = async (preset: ThemePreset) => {
    savePersistedPrefs({ preset });
    if (!activeEntry) return setGuestPreset(preset);
    updateActiveWorkspace((ws) => ({ ...ws, settings: { ...ws.settings, preset } }));
    if (desktopApi) await desktopApi.update_preferences({ preset });
  };

  // DB & Backup Handlers
  const handleSaveBackupDir = async (dirToSave?: string) => {
    const trimmed = (dirToSave ?? backupDirDraft).trim();
    if (!trimmed) return showToast(tr(activeLang, 'يرجى إدخال مسار صالح.', 'Enter a valid folder path.', 'Saisissez un chemin valide.'), 'err');
    if (desktopApi) {
      const res = await desktopApi.set_backup_dir(trimmed);
      if (res.ok && res.data) {
        if (res.data.settings) applyDesktopSettings(res.data.settings);
        else {
          setBackupDir(res.data.backup_dir);
          setBackupDirDraft(res.data.backup_dir);
          savePersistedPrefs({ backupDir: res.data.backup_dir });
        }
        showToast(tr(activeLang, 'تم حفظ مجلد النسخ الاحتياطي.', 'Backup folder updated.', 'Dossier de sauvegarde mis à jour.'));
      } else {
        showToast(res.error || 'Error', 'err');
      }
    }
  };

  const handleBrowseBackupDir = async () => {
    if (!desktopApi) return;
    const res = await desktopApi.choose_backup_dir();
    if (res.ok && res.data && !res.data.cancelled) {
      if (res.data.settings) applyDesktopSettings(res.data.settings);
      else if (res.data.backup_dir) {
        setBackupDir(res.data.backup_dir);
        setBackupDirDraft(res.data.backup_dir);
        savePersistedPrefs({ backupDir: res.data.backup_dir });
      }
      showToast(tr(activeLang, 'تم تحديث مجلد النسخ الاحتياطي.', 'Backup folder updated.', 'Dossier mis à jour.'));
    } else if (!res.ok) {
      showToast(res.error || 'Error', 'err');
    }
  };

  const handleSaveDbDir = async (explicitPath?: string) => {
    const raw = (explicitPath ?? dbPathDraft).trim();
    if (!raw) return showToast(tr(activeLang, 'يرجى إدخال مسار صالح.', 'Enter a valid path.', 'Saisissez un chemin valide.'), 'err');
    if (desktopApi) {
      const res = await desktopApi.set_db_dir(raw);
      if (res.ok && res.data) {
        if (res.data.settings) applyDesktopSettings(res.data.settings);
        else {
          setDbPathOverride(res.data.db_path);
          setDbPathDraft(res.data.db_path);
          savePersistedPrefs({ dbPath: res.data.db_path });
        }
        syncBackupMeta(res.data.backup_meta);
        showToast(tr(activeLang, 'تم نقل قاعدة البيانات بنجاح.', 'Database relocated.', 'Base déplacée avec succès.'));
      } else {
        showToast(res.error || 'Error', 'err');
      }
    }
  };

  const handleBrowseDbDir = async () => {
    if (!desktopApi) return;
    const res = await desktopApi.choose_db_dir();
    if (res.ok && res.data && !res.data.cancelled) {
      if (res.data.settings) applyDesktopSettings(res.data.settings);
      else if (res.data.db_path) {
        setDbPathOverride(res.data.db_path);
        setDbPathDraft(res.data.db_path);
        savePersistedPrefs({ dbPath: res.data.db_path });
      }
      syncBackupMeta(res.data.backup_meta);
      showToast(tr(activeLang, 'تم نقل قاعدة البيانات بنجاح.', 'Database relocated.', 'Base déplacée.'));
    } else if (!res.ok) {
      showToast(res.error || 'Error', 'err');
    }
  };

  const handleOpenDbDir = async () => {
    if (!desktopApi) return;
    const res = await desktopApi.open_db_dir();
    if (!res.ok) showToast(res.error || 'Error', 'err');
  };

  const handleOpenBackupDir = async () => {
    if (!desktopApi) return;
    const res = await desktopApi.open_backup_dir();
    if (!res.ok) showToast(res.error || 'Error', 'err');
  };

  const handleToggleAutoBackup = async () => {
    const next = !autoBackupEnabled;
    setAutoBackupEnabled(next);
    savePersistedPrefs({ autoBackupEnabled: next });
    updateActiveWorkspace((ws) => ({ ...ws, settings: { ...ws.settings, autoBackupEnabled: next } }));
    if (desktopApi) {
      const res = await desktopApi.set_auto_backup_enabled(next);
      if (res.ok && res.data?.settings) applyDesktopSettings(res.data.settings);
    }
    showToast(
      next
        ? tr(activeLang, 'تم تفعيل النسخ الاحتياطي التلقائي.', 'Auto-backup enabled.', 'Sauvegarde auto activée.')
        : tr(activeLang, 'تم إيقاف النسخ الاحتياطي التلقائي.', 'Auto-backup paused.', 'Sauvegarde auto désactivée.')
    );
  };

  // CRUD Handlers
  const handleSaveAsset = async (payload: Omit<Asset, 'id'>): Promise<string | null> => {
    if (!activeEntry) return null;
    const editing = assetModal.editing;
    if (desktopApi) {
      const res = editing ? await desktopApi.update_asset(editing.id, payload) : await desktopApi.create_asset(payload);
      if (!res.ok || !res.data) return res.error || tr(activeLang, 'تعذر الحفظ.', 'Save failed.', 'Échec.');
      applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
      syncBackupMeta(res.data.backup_meta);
      setAssetModal({ open: false, editing: null });
      showToast(editing ? tr(activeLang, 'تم تحديث الجهاز.', 'Asset updated.', 'Équipement mis à jour.') : tr(activeLang, 'تمت إضافة الجهاز.', 'Asset added.', 'Équipement ajouté.'));
      return null;
    }
    if (!editing && assets.some((a) => a.serial_number === payload.serial_number)) {
      return tr(activeLang, 'الرقم التسلسلي موجود مسبقاً.', 'Serial number already exists.', 'Ce numéro de série existe déjà.');
    }
    if (editing && assets.some((a) => a.id !== editing.id && a.serial_number === payload.serial_number)) {
      return tr(activeLang, 'الرقم التسلسلي مستخدم لجهاز آخر.', 'Serial number already used.', 'Numéro déjà utilisé.');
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
            nextHist.unshift({ id: nextHistId++, asset_id: editing.id, beneficiary_name: payload.beneficiary, assigned_at: nowStr, unassigned_at: '' });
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
        nextHist.unshift({ id: nextHistId++, asset_id: created.id, beneficiary_name: payload.beneficiary, assigned_at: payload.receipt_date || nowStr, unassigned_at: '' });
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
    }, true);
    setAssetModal({ open: false, editing: null });
    showToast(editing ? tr(activeLang, 'تم تحديث الجهاز.', 'Asset updated.', 'Équipement mis à jour.') : tr(activeLang, 'تمت إضافة الجهاز.', 'Asset added.', 'Équipement ajouté.'));
    return null;
  };

  const handleConfirmDeleteAsset = async () => {
    if (!deleteTarget || !activeEntry) return;
    if (desktopApi) {
      const res = await desktopApi.delete_asset(deleteTarget.id);
      if (res.ok && res.data) {
        applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
        syncBackupMeta(res.data.backup_meta);
      } else {
        showToast(res.error || 'Error', 'err');
      }
    } else {
      updateActiveWorkspace(
        (ws) => ({
          ...ws,
          assets: ws.assets.filter((a) => a.id !== deleteTarget.id),
          maintenanceLogs: ws.maintenanceLogs.filter((m) => m.asset_id !== deleteTarget.id),
        }),
        true
      );
    }
    if (selectedAssetId === deleteTarget.id) {
      setSelectedAssetId(null);
      setDrawerOpen(false);
    }
    setDeleteTarget(null);
    showToast(tr(activeLang, 'تم حذف الجهاز.', 'Asset deleted.', 'Équipement supprimé.'));
  };

  const handleViewHistory = async (asset: Asset) => {
    if (desktopApi) {
      const res = await desktopApi.get_asset_history(asset.id);
      if (res.ok && res.data) {
        setHistoryData({ asset: res.data.asset, beneficiaryHistory: res.data.beneficiary_history, maintenanceLogs: res.data.maintenance_logs });
      }
      return;
    }
    setHistoryData({
      asset,
      beneficiaryHistory: (activeEntry?.workspace.beneficiaryHistory ?? []).filter((h) => h.asset_id === asset.id),
      maintenanceLogs: maintenanceLogs.filter((m) => m.asset_id === asset.id),
    });
  };

  const handleQuickAddBeneficiary = async (name: string) => {
    if (!activeEntry) return;
    if (desktopApi) {
      const res = await desktopApi.create_beneficiary({ name, department: '', phone: '', notes: '' });
      if (res.ok && res.data) {
        applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
        syncBackupMeta(res.data.backup_meta);
      }
      return;
    }
    updateActiveWorkspace((ws) => {
      if (ws.beneficiaries.some((b) => b.name === name)) return ws;
      return { ...ws, nextBeneficiaryId: ws.nextBeneficiaryId + 1, beneficiaries: [...ws.beneficiaries, { id: ws.nextBeneficiaryId, name, department: '', phone: '', notes: '' }] };
    }, true);
  };

  const handleSaveBeneficiary = async (payload: { name: string; department: string; phone: string; notes: string }): Promise<string | null> => {
    if (!activeEntry) return null;
    const editing = beneficiaryModal.editing;
    if (desktopApi) {
      const res = editing ? await desktopApi.update_beneficiary(editing.id, payload) : await desktopApi.create_beneficiary(payload);
      if (!res.ok || !res.data) return res.error || tr(activeLang, 'تعذر الحفظ.', 'Save failed.', 'Échec.');
      applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
      syncBackupMeta(res.data.backup_meta);
    } else {
      updateActiveWorkspace((ws) => {
        if (editing) {
          return {
            ...ws,
            beneficiaries: ws.beneficiaries.map((b) => (b.id === editing.id ? { ...b, ...payload } : b)),
            assets: ws.assets.map((a) => (a.beneficiary === editing.name ? { ...a, beneficiary: payload.name } : a)),
          };
        }
        return { ...ws, nextBeneficiaryId: ws.nextBeneficiaryId + 1, beneficiaries: [...ws.beneficiaries, { id: ws.nextBeneficiaryId, ...payload }] };
      }, true);
    }
    setBeneficiaryModal({ open: false, editing: null });
    showToast(tr(activeLang, 'تم حفظ المستفيد.', 'Beneficiary saved.', 'Bénéficiaire enregistré.'));
    return null;
  };

  const handleConfirmDeleteBeneficiary = async () => {
    if (!deleteBenTarget || !activeEntry) return;
    if (desktopApi) {
      const res = await desktopApi.delete_beneficiary(deleteBenTarget.id);
      if (res.ok && res.data) {
        applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
        syncBackupMeta(res.data.backup_meta);
      }
    } else {
      updateActiveWorkspace((ws) => ({ ...ws, beneficiaries: ws.beneficiaries.filter((b) => b.id !== deleteBenTarget.id) }), true);
    }
    setDeleteBenTarget(null);
    showToast(tr(activeLang, 'تم حذف المستفيد.', 'Beneficiary deleted.', 'Bénéficiaire supprimé.'));
  };

  const handleQuickAddSupplier = async (name: string) => {
    if (!activeEntry) return;
    if (desktopApi) {
      const res = await desktopApi.create_supplier({ name, contact_info: '', phone: '', notes: '' });
      if (res.ok && res.data) {
        applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
        syncBackupMeta(res.data.backup_meta);
      }
      return;
    }
    updateActiveWorkspace((ws) => {
      const list = ws.suppliers ?? [];
      if (list.some((s) => s.name === name)) return ws;
      const nextId = ws.nextSupplierId ?? 1;
      return { ...ws, nextSupplierId: nextId + 1, suppliers: [...list, { id: nextId, name, contact_info: '', phone: '', notes: '' }] };
    }, true);
  };

  const handleSaveSupplier = async (payload: { name: string; contact_info: string; phone: string; notes: string }): Promise<string | null> => {
    if (!activeEntry) return null;
    const editing = supplierModal.editing;
    if (desktopApi) {
      const res = editing ? await desktopApi.update_supplier(editing.id, payload) : await desktopApi.create_supplier(payload);
      if (!res.ok || !res.data) return res.error || tr(activeLang, 'تعذر الحفظ.', 'Save failed.', 'Échec.');
      applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
      syncBackupMeta(res.data.backup_meta);
    } else {
      updateActiveWorkspace((ws) => {
        const list = ws.suppliers ?? [];
        if (editing) {
          return {
            ...ws,
            suppliers: list.map((s) => (s.id === editing.id ? { ...s, ...payload } : s)),
            assets: ws.assets.map((a) => (a.supplier === editing.name ? { ...a, supplier: payload.name } : a)),
          };
        }
        const nextId = ws.nextSupplierId ?? 1;
        return { ...ws, nextSupplierId: nextId + 1, suppliers: [...list, { id: nextId, ...payload }] };
      }, true);
    }
    setSupplierModal({ open: false, editing: null });
    showToast(tr(activeLang, 'تم حفظ المزود.', 'Supplier saved.', 'Fournisseur enregistré.'));
    return null;
  };

  const handleConfirmDeleteSupplier = async () => {
    if (!deleteSupTarget || !activeEntry) return;
    if (desktopApi) {
      const res = await desktopApi.delete_supplier(deleteSupTarget.id);
      if (res.ok && res.data) {
        applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
        syncBackupMeta(res.data.backup_meta);
      }
    } else {
      updateActiveWorkspace((ws) => ({ ...ws, suppliers: (ws.suppliers ?? []).filter((s) => s.id !== deleteSupTarget.id) }), true);
    }
    setDeleteSupTarget(null);
    showToast(tr(activeLang, 'تم حذف المزود.', 'Supplier deleted.', 'Fournisseur supprimé.'));
  };

  const handleOpenTicket = async (payload: { asset_id: number; issue_date: string; description: string; action_taken: string; cost: number }): Promise<string | null> => {
    if (!activeEntry) return null;
    if (desktopApi) {
      const res = await desktopApi.open_maintenance_ticket(payload);
      if (!res.ok || !res.data) return res.error || 'Error';
      applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
      syncBackupMeta(res.data.backup_meta);
    } else {
      updateActiveWorkspace((ws) => {
        const target = ws.assets.find((a) => a.id === payload.asset_id);
        const prevMap = { ...ws.previousStatusMap };
        if (target && target.status !== 'قيد الصيانة') prevMap[target.id] = target.status;
        return {
          ...ws,
          nextMaintenanceId: ws.nextMaintenanceId + 1,
          previousStatusMap: prevMap,
          assets: ws.assets.map((a) => (a.id === payload.asset_id ? { ...a, status: 'قيد الصيانة' } : a)),
          maintenanceLogs: [{ id: ws.nextMaintenanceId, ...payload, status: 'مفتوح' }, ...ws.maintenanceLogs],
        };
      }, true);
    }
    setOpenTicketModal(false);
    showToast(tr(activeLang, 'تم فتح تذكرة الصيانة.', 'Ticket opened.', 'Ticket ouvert.'));
    return null;
  };

  const handleResolveTicket = async (payload: { ticket_id: number; action_taken: string; cost: number }): Promise<string | null> => {
    if (!activeEntry) return null;
    if (desktopApi) {
      const res = await desktopApi.resolve_maintenance_ticket(payload);
      if (!res.ok || !res.data) return res.error || 'Error';
      applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
      syncBackupMeta(res.data.backup_meta);
    } else {
      updateActiveWorkspace((ws) => {
        const ticket = ws.maintenanceLogs.find((m) => m.id === payload.ticket_id);
        if (!ticket) return ws;
        const nextLogs = ws.maintenanceLogs.map((m) =>
          m.id === payload.ticket_id
            ? { ...m, action_taken: payload.action_taken, cost: payload.cost, status: 'منجز' as const, resolved_date: new Date().toISOString().slice(0, 10) }
            : m
        );
        const stillOpen = nextLogs.some((m) => m.asset_id === ticket.asset_id && m.status === 'مفتوح');
        const nextMap = { ...ws.previousStatusMap };
        let nextAssets = ws.assets;
        if (!stillOpen) {
          const asset = ws.assets.find((a) => a.id === ticket.asset_id);
          const restore = nextMap[ticket.asset_id] || (asset?.beneficiary ? 'قيد الاستغلال' : 'في المخزن');
          delete nextMap[ticket.asset_id];
          nextAssets = ws.assets.map((a) => (a.id === ticket.asset_id ? { ...a, status: restore } : a));
        }
        return { ...ws, maintenanceLogs: nextLogs, previousStatusMap: nextMap, assets: nextAssets };
      }, true);
    }
    setResolveTicketTarget(null);
    showToast(tr(activeLang, 'تم إغلاق التذكرة واستعادة حالة الجهاز.', 'Ticket resolved.', 'Ticket résolu.'));
    return null;
  };

  // Import / Export / Print / Backup
  const handleTriggerImportJson = async () => {
    if (desktopApi) {
      const res = await desktopApi.analyze_json_file();
      if (!res.ok) return showToast(res.error || tr(activeLang, 'ملف JSON غير صالح.', 'Invalid JSON.', 'JSON invalide.'), 'err');
      if (!res.data || res.data.cancelled) return;
      if ((res.data.duplicate_serials?.length ?? 0) > 0) setPendingDesktopImport(res.data);
      else {
        const applied = await desktopApi.apply_json_import('skip');
        if (applied.ok && applied.data && activeEntry) {
          applyDesktopWorkspace(activeEntry.profile.id, applied.data.workspace);
          syncBackupMeta(applied.data.backup_meta);
          setImportSummary(applied.data.summary);
        } else showToast(applied.error || 'Import failed', 'err');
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
      const analysis = analyzeJsonImport(await file.text(), assets);
      analysis.fileName = file.name;
      if (analysis.duplicateSerials.length > 0) setPendingWebImport(analysis);
      else {
        const { nextStore, summary } = applyJsonImport(activeEntry.workspace, analysis, 'skip');
        updateActiveWorkspace(() => nextStore, true);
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
        syncBackupMeta(res.data.backup_meta);
        setImportSummary(res.data.summary);
      } else showToast(res.error || 'Import failed', 'err');
      return;
    }
    if (pendingWebImport && activeEntry) {
      const { nextStore, summary } = applyJsonImport(activeEntry.workspace, pendingWebImport, policy);
      updateActiveWorkspace(() => nextStore, true);
      setPendingWebImport(null);
      setImportSummary(summary);
    }
  };

  const handleExportExcel = async () => {
    if (desktopApi) {
      const res = await desktopApi.export_excel(getCurrentFilterPayload());
      if (res.ok && res.data && !res.data.cancelled) showToast(tr(activeLang, 'تم تصدير ملف Excel.', 'Excel exported.', 'Export Excel réussi.'));
      else if (!res.ok) showToast(res.error || 'Export failed', 'err');
      return;
    }
    downloadAssetsExcel(filteredAssets);
    showToast(tr(activeLang, 'تم تصدير ملف Excel.', 'Excel exported.', 'Export Excel réussi.'));
  };

  const handleExportCsv = async () => {
    if (desktopApi) {
      const res = await desktopApi.export_csv(getCurrentFilterPayload());
      if (res.ok && res.data && !res.data.cancelled) showToast(tr(activeLang, 'تم تصدير ملف CSV.', 'CSV exported.', 'Export CSV réussi.'));
      else if (!res.ok) showToast(res.error || 'Export failed', 'err');
      return;
    }
    downloadAssetsCsv(filteredAssets);
    showToast(tr(activeLang, 'تم تصدير ملف CSV.', 'CSV exported.', 'Export CSV réussi.'));
  };

  const handleExportPdf = async () => {
    const filterSummary = [statusFilter, deviceTypeFilter, beneficiaryFilter, supplierFilter].filter(Boolean).join(' | ');
    if (desktopApi) {
      const res = await desktopApi.export_pdf(getCurrentFilterPayload(), activeLang, filterSummary);
      if (res.ok && res.data && !res.data.cancelled) showToast(tr(activeLang, 'تم تصدير ملف PDF.', 'PDF exported.', 'Export PDF réussi.'));
      else if (!res.ok) showToast(res.error || 'PDF export failed', 'err');
      return;
    }
    downloadAssetsPdf(filteredAssets, activeLang, filterSummary);
    showToast(tr(activeLang, 'تم تصدير ملف PDF.', 'PDF exported.', 'Export PDF réussi.'));
  };

  const handlePrintA4 = async () => {
    const filterSummary = [statusFilter, deviceTypeFilter, beneficiaryFilter, supplierFilter].filter(Boolean).join(' | ');
    if (desktopApi) {
      const res = await desktopApi.print_a4(getCurrentFilterPayload(), activeLang, filterSummary);
      if (res.ok) showToast(tr(activeLang, 'تم إرسال التقرير للطباعة A4.', 'Sent to A4 print.', 'Envoyé vers impression A4.'));
      else showToast(res.error || 'Print failed', 'err');
      return;
    }
    window.print();
  };

  const handleBackup = async () => {
    if (desktopApi) {
      const res = await desktopApi.backup_db(backupDir);
      if (res.ok && res.data && !res.data.cancelled) {
        if (res.data.settings) applyDesktopSettings(res.data.settings);
        showToast(tr(activeLang, 'تم إنشاء النسخة الاحتياطية.', 'Backup created.', 'Sauvegarde créée.'));
      } else if (!res.ok) showToast(res.error || 'Backup failed', 'err');
      return;
    }
    if (activeEntry) {
      downloadDatabaseBackup(activeEntry.workspace);
      const meta = writeWebAutoBackupSnapshot(activeEntry.workspace, backupDir);
      if (meta.saved) {
        setLastBackupAt(meta.lastBackupAt);
        setLastBackupPath(meta.lastBackupPath);
      }
      showToast(tr(activeLang, 'تم تنزيل نسخة احتياطية JSON.', 'Backup JSON downloaded.', 'Sauvegarde JSON téléchargée.'));
    }
  };

  const handleRestore = async () => {
    if (desktopApi) {
      const res = await desktopApi.restore_db();
      if (res.ok && res.data && !res.data.cancelled && res.data.workspace && activeEntry) {
        applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
        if (res.data.settings) applyDesktopSettings(res.data.settings);
        syncBackupMeta(res.data.backup_meta);
        showToast(tr(activeLang, 'تمت استعادة قاعدة البيانات.', 'Database restored.', 'Base restaurée.'));
      } else if (!res.ok) showToast(res.error || 'Restore failed', 'err');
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
      updateActiveWorkspace(() => parsed, true);
      showToast(tr(activeLang, 'تمت الاستعادة بنجاح.', 'Backup restored.', 'Sauvegarde restaurée.'));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Restore failed', 'err');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (!curPw || newPw.length < 4) {
      setPwMsg({ text: tr(activeLang, 'كلمة المرور الجديدة يجب أن تكون 4 أحرف على الأقل.', 'Min 4 characters required.', 'Au moins 4 caractères.'), kind: 'err' });
      return;
    }
    if (!desktopApi) {
      setPwMsg({ text: tr(activeLang, 'متاح فقط في نسخة سطح المكتب.', 'Desktop app only.', 'Application bureau uniquement.'), kind: 'err' });
      return;
    }
    const res = await desktopApi.change_password(curPw, newPw);
    if (!res.ok) {
      setPwMsg({ text: res.error || 'Error', kind: 'err' });
      return;
    }
    setCurPw('');
    setNewPw('');
    setPwMsg({ text: tr(activeLang, 'تم تغيير كلمة المرور بنجاح.', 'Password updated.', 'Mot de passe mis à jour.'), kind: 'ok' });
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const clearAllFilters = () => {
    setSearchQuery('');
    setStatusFilter('');
    setDeviceTypeFilter('');
    setBeneficiaryFilter('');
    setSupplierFilter('');
  };

  const goToAssetsWithFilter = (opts: { deviceType?: string; beneficiary?: string; supplier?: string; status?: string }) => {
    clearAllFilters();
    if (opts.deviceType) setDeviceTypeFilter(opts.deviceType);
    if (opts.beneficiary) setBeneficiaryFilter(opts.beneficiary);
    if (opts.supplier) setSupplierFilter(opts.supplier);
    if (opts.status) setStatusFilter(opts.status);
    setRoute('assets');
  };

  // Loading & Boot Error states
  if (!bootReady) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3" style={{ backgroundColor: 'var(--office-bg)', color: 'var(--office-secondary)' }}>
        <img src="./assets/s_manager_icon.png" alt="S Manager" className="h-12 w-12 object-contain" />
        <div className="text-[0.95rem] font-semibold">
          {tr(activeLang, 'جاري تشغيل S Manager...', 'Starting S Manager...', 'Démarrage de S Manager...')}
        </div>
      </div>
    );
  }

  if (bootError || !activeEntry) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center p-6" style={{ backgroundColor: 'var(--office-bg)', color: 'var(--office-text)' }}>
        <div className="surface-card flex max-w-md flex-col items-center gap-3.5 p-7 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: 'var(--status-danger-bg)', color: 'var(--status-danger)' }}>
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h1 className="text-[1.05rem] font-bold">
            {tr(activeLang, 'تعذر تشغيل التطبيق', 'Failed to start S Manager', 'Échec du démarrage')}
          </h1>
          <p className="text-[0.84rem]" style={{ color: 'var(--office-muted)' }}>
            {bootError || tr(activeLang, 'لم يتم العثور على ملف بيانات محلي.', 'No local workspace profile found.', 'Aucun profil local trouvé.')}
          </p>
          <button type="button" onClick={() => window.location.reload()} className="btn-primary">
            <RotateCcw className="h-4 w-4" />
            <span>{tr(activeLang, 'إعادة المحاولة', 'Retry', 'Réessayer')}</span>
          </button>
        </div>
      </div>
    );
  }

  const navTabs: NavTab[] = [
    { key: 'assets', label: tr(activeLang, 'العتاد', 'Assets', 'Matériel'), icon: Table2, count: assets.length },
    { key: 'dashboard', label: tr(activeLang, 'الملخص', 'Summary', 'Résumé'), icon: LayoutDashboard },
    { key: 'beneficiaries', label: tr(activeLang, 'المستفيدون', 'Beneficiaries', 'Bénéficiaires'), icon: Users, count: beneficiaries.length },
    { key: 'suppliers', label: tr(activeLang, 'المزودون', 'Suppliers', 'Fournisseurs'), icon: Building2, count: suppliersList.length },
    { key: 'maintenance', label: tr(activeLang, 'الصيانة', 'Maintenance', 'Maintenance'), icon: Wrench, count: openMaintCount },
    { key: 'settings', label: tr(activeLang, 'الإعدادات', 'Settings', 'Paramètres'), icon: Settings },
  ];

  const pageTitles: Record<RouteKey, { title: string; desc: string }> = {
    assets: {
      title: tr(activeLang, 'سجل العتاد', 'Assets Registry', 'Registre du matériel'),
      desc: tr(activeLang, 'تصفح وبحث وتعديل الأجهزة بسهولة مع فرز وتصفية فورية.', 'Browse, filter, sort, and manage your IT hardware.', 'Parcourez, filtrez et gérez votre parc informatique.'),
    },
    dashboard: {
      title: tr(activeLang, 'الملخص التنفيذي', 'Executive Summary', 'Résumé exécutif'),
      desc: tr(activeLang, 'نظرة شاملة على توزيع الأجهزة وحالاتها وتكاليف الصيانة.', 'Overview of fleet distribution, statuses, and maintenance costs.', 'Vue d’ensemble du parc, statuts et coûts de maintenance.'),
    },
    beneficiaries: {
      title: tr(activeLang, 'دليل المستفيدين', 'Beneficiaries Directory', 'Annuaire des bénéficiaires'),
      desc: tr(activeLang, 'إدارة الموظفين والمصالح وربطها بالأجهزة المسندة.', 'Manage employees and departments assigned to devices.', 'Gérez les personnes et services affectés aux équipements.'),
    },
    suppliers: {
      title: tr(activeLang, 'دليل المزودين', 'Suppliers Directory', 'Annuaire des fournisseurs'),
      desc: tr(activeLang, 'إدارة الموردين والشركات وتتبع الأجهزة المورّدة.', 'Manage vendors and track supplied equipment.', 'Gérez les fournisseurs et suivez le matériel livré.'),
    },
    maintenance: {
      title: tr(activeLang, 'مكتب الصيانة', 'Maintenance Desk', 'Service maintenance'),
      desc: tr(activeLang, 'متابعة الأعطال والتكاليف مع الاستعادة التلقائية لحالة الجهاز.', 'Track open repairs and costs with automatic status restore.', 'Suivez les pannes et coûts avec restauration automatique.'),
    },
    settings: {
      title: tr(activeLang, 'الإعدادات', 'Settings', 'Paramètres'),
      desc: tr(activeLang, 'اللغة، المظهر المريح للعين، مسار القاعدة، والنسخ الاحتياطي.', 'Language, calm theme, database path, and backups.', 'Langue, thème, chemin de base et sauvegardes.'),
    },
  };

  const hasActiveFilters = Boolean(searchQuery || statusFilter || deviceTypeFilter || beneficiaryFilter || supplierFilter);

  return (
    <div className="flex h-[100dvh] overflow-hidden" style={{ backgroundColor: 'var(--office-bg)', color: 'var(--office-text)' }}>
      <input ref={jsonInputRef} type="file" accept="application/json,.json" className="hidden" onChange={handleWebJsonPicked} />
      <input ref={restoreInputRef} type="file" accept="application/json,.json" className="hidden" onChange={handleWebRestorePicked} />

      <Sidebar
        lang={activeLang}
        route={route}
        open={sidebarOpen}
        navTabs={navTabs}
        onSelectRoute={setRoute}
        onCloseMobile={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header
          lang={activeLang}
          theme={activeTheme}
          title={pageTitles[route].title}
          desc={pageTitles[route].desc}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={handleToggleSidebar}
          onOpenCommand={() => setCommandOpen(true)}
          onToggleLanguage={handleToggleLanguage}
          onToggleTheme={handleToggleTheme}
        />

        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {route === 'assets' && (
            <AssetsView
              lang={activeLang}
              assets={assets}
              filteredAssets={filteredAssets}
              kpis={kpis}
              filterOptions={filterOptions}
              searchQuery={searchQuery}
              statusFilter={statusFilter}
              deviceTypeFilter={deviceTypeFilter}
              beneficiaryFilter={beneficiaryFilter}
              supplierFilter={supplierFilter}
              sortKey={sortKey}
              sortDir={sortDir}
              selectedAssetId={selectedAssetId}
              selectedAsset={selectedAsset}
              drawerOpen={drawerOpen}
              hasActiveFilters={hasActiveFilters}
              density={rowDensity}
              pageSize={pageSize}
              searchInputRef={searchInputRef}
              onSearchChange={setSearchQuery}
              onStatusFilterChange={setStatusFilter}
              onDeviceTypeFilterChange={setDeviceTypeFilter}
              onBeneficiaryFilterChange={setBeneficiaryFilter}
              onSupplierFilterChange={setSupplierFilter}
              onClearFilters={clearAllFilters}
              onToggleSort={toggleSort}
              onSelectAsset={setSelectedAssetId}
              onOpenDrawer={(id) => {
                setSelectedAssetId(id);
                setDrawerOpen(true);
              }}
              onAddAsset={() => setAssetModal({ open: true, editing: null })}
              onEditAsset={(a) => setAssetModal({ open: true, editing: a })}
              onDeleteAsset={(a) => setDeleteTarget(a)}
              onOpenTicket={() => setOpenTicketModal(true)}
              onViewHistory={handleViewHistory}
              onCopyText={handleCopyText}
              onImportJson={handleTriggerImportJson}
              onExportExcel={handleExportExcel}
              onExportCsv={handleExportCsv}
              onExportPdf={handleExportPdf}
              onPrintA4={handlePrintA4}
              onBackup={handleBackup}
              onDensityChange={handleDensityChange}
              onPageSizeChange={handlePageSizeChange}
            />
          )}

          {route === 'dashboard' && (
            <DashboardView
              lang={activeLang}
              kpis={kpis}
              beneficiariesCount={beneficiaries.length}
              suppliersCount={suppliersList.length}
              openMaintCount={openMaintCount}
              totalMaintCost={totalMaintCost}
              categoryCounts={categoryCounts}
              maxCategoryCount={maxCategoryCount}
              topSuppliers={topSuppliers}
              topBeneficiaries={topBeneficiaries}
              recentAssets={recentAssets}
              recentMaint={recentMaint}
              onNavigate={setRoute}
              onAddAsset={() => {
                setRoute('assets');
                setAssetModal({ open: true, editing: null });
              }}
              onFilterAssets={goToAssetsWithFilter}
              onInspectAsset={(id) => {
                setRoute('assets');
                setSelectedAssetId(id);
                setDrawerOpen(true);
              }}
            />
          )}

          {route === 'beneficiaries' && (
            <BeneficiariesView
              lang={activeLang}
              totalCount={beneficiaries.length}
              beneficiaries={filteredBeneficiaries}
              assetCountByBen={assetCountByBen}
              search={benSearch}
              onSearchChange={setBenSearch}
              onAdd={() => setBeneficiaryModal({ open: true, editing: null })}
              onEdit={(b) => setBeneficiaryModal({ open: true, editing: b })}
              onDelete={setDeleteBenTarget}
              onFilterByBeneficiary={(name) => goToAssetsWithFilter({ beneficiary: name })}
            />
          )}

          {route === 'suppliers' && (
            <SuppliersView
              lang={activeLang}
              totalCount={suppliersList.length}
              suppliers={filteredSuppliers}
              assetCountBySup={assetCountBySup}
              search={supSearch}
              onSearchChange={setSupSearch}
              onAdd={() => setSupplierModal({ open: true, editing: null })}
              onEdit={(s) => setSupplierModal({ open: true, editing: s })}
              onDelete={setDeleteSupTarget}
              onFilterBySupplier={(name) => goToAssetsWithFilter({ supplier: name })}
            />
          )}

          {route === 'maintenance' && (
            <MaintenanceView
              lang={activeLang}
              assetsCount={assets.length}
              assetById={assetById}
              allLogsCount={maintenanceLogs.length}
              filteredLogs={filteredMaintenance}
              openCount={openMaintCount}
              resolvedCount={resolvedMaintCount}
              totalCost={totalMaintCost}
              filter={maintFilter}
              onFilterChange={setMaintFilter}
              onOpenTicket={() => setOpenTicketModal(true)}
              onResolveTicket={setResolveTicketTarget}
            />
          )}

          {route === 'settings' && (
            <SettingsView
              lang={activeLang}
              theme={activeTheme}
              preset={activePreset}
              desktopMode={desktopMode}
              dbPath={dbPath}
              defaultDbPath={defaultDbPath}
              dbPathDraft={dbPathDraft}
              backupDir={backupDir}
              defaultBackupDir={defaultBackupDir}
              backupDirDraft={backupDirDraft}
              autoBackupEnabled={autoBackupEnabled}
              lastBackupAt={lastBackupAt}
              lastBackupPath={lastBackupPath}
              curPw={curPw}
              newPw={newPw}
              pwMsg={pwMsg}
              onSetLanguage={handleSetLanguage}
              onSetTheme={handleSetTheme}
              onSetPreset={handleSetPreset}
              onDbPathDraftChange={setDbPathDraft}
              onSaveDbDir={handleSaveDbDir}
              onBrowseDbDir={handleBrowseDbDir}
              onOpenDbDir={handleOpenDbDir}
              onBackupDirDraftChange={setBackupDirDraft}
              onSaveBackupDir={handleSaveBackupDir}
              onBrowseBackupDir={handleBrowseBackupDir}
              onOpenBackupDir={handleOpenBackupDir}
              onToggleAutoBackup={handleToggleAutoBackup}
              onBackup={handleBackup}
              onRestore={handleRestore}
              onCurPwChange={setCurPw}
              onNewPwChange={setNewPw}
              onChangePassword={handleChangePassword}
            />
          )}
        </main>

        {/* Minimal Status Bar */}
        <footer className="no-print executive-footer flex h-8 shrink-0 items-center justify-between gap-4 px-4 text-[0.74rem] font-medium">
          <div className="flex min-w-0 items-center gap-2.5 whitespace-nowrap">
            <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--office-text)' }}>
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--status-stock)' }} />
              {desktopMode
                ? tr(activeLang, 'متصل محلياً (SQLite)', 'Local SQLite Ready', 'SQLite local prêt')
                : tr(activeLang, 'معاينة المتصفح', 'Browser Preview', 'Aperçu navigateur')}
            </span>
            <span className="opacity-35">|</span>
            <span className="font-latin truncate" dir="ltr">
              {dbPath}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2.5 whitespace-nowrap">
            <span className="font-mono-tabular">
              {tr(
                activeLang,
                `${formatNumber(filteredAssets.length, activeLang)} سجل`,
                `${formatNumber(filteredAssets.length, activeLang)} records`,
                `${formatNumber(filteredAssets.length, activeLang)} enreg.`
              )}
            </span>
            <span className="opacity-35">|</span>
            <span className="font-mono-tabular">{versionLabel}</span>
          </div>
        </footer>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="toast-in fixed top-[4.2rem] end-4 z-50 rounded-lg border px-4 py-2 text-[0.84rem] font-semibold"
          style={{
            borderColor: toast.kind === 'err' ? 'var(--status-danger-border)' : 'var(--office-border-strong)',
            backgroundColor: toast.kind === 'err' ? 'var(--status-danger-bg)' : 'var(--office-surface-elevated)',
            color: toast.kind === 'err' ? 'var(--status-danger)' : 'var(--office-text)',
            boxShadow: 'var(--office-shadow-lg)',
          }}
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
          lang={activeLang}
          title={tr(activeLang, 'حذف السجل', 'Delete Asset', 'Supprimer l’équipement')}
          message={tr(
            activeLang,
            `هل تريد حذف الجهاز (${deleteTarget.serial_number} — ${deleteTarget.designation}) نهائياً؟`,
            `Delete (${deleteTarget.serial_number} — ${deleteTarget.designation}) permanently?`,
            `Supprimer (${deleteTarget.serial_number} — ${deleteTarget.designation}) définitivement ?`
          )}
          confirmLabel={tr(activeLang, 'حذف', 'Delete', 'Supprimer')}
          cancelLabel={tr(activeLang, 'إلغاء', 'Cancel', 'Annuler')}
          danger
          onConfirm={handleConfirmDeleteAsset}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      {deleteBenTarget && (
        <ConfirmDialog
          lang={activeLang}
          title={tr(activeLang, 'حذف المستفيد', 'Delete Beneficiary', 'Supprimer le bénéficiaire')}
          message={tr(activeLang, `هل تريد حذف المستفيد (${deleteBenTarget.name}) من الدليل؟`, `Delete beneficiary (${deleteBenTarget.name})?`, `Supprimer le bénéficiaire (${deleteBenTarget.name}) ?`)}
          confirmLabel={tr(activeLang, 'حذف', 'Delete', 'Supprimer')}
          cancelLabel={tr(activeLang, 'إلغاء', 'Cancel', 'Annuler')}
          danger
          onConfirm={handleConfirmDeleteBeneficiary}
          onCancel={() => setDeleteBenTarget(null)}
        />
      )}

      {deleteSupTarget && (
        <ConfirmDialog
          lang={activeLang}
          title={tr(activeLang, 'حذف المزود', 'Delete Supplier', 'Supprimer le fournisseur')}
          message={tr(activeLang, `هل تريد حذف المزود (${deleteSupTarget.name}) من الدليل؟`, `Delete supplier (${deleteSupTarget.name})?`, `Supprimer le fournisseur (${deleteSupTarget.name}) ?`)}
          confirmLabel={tr(activeLang, 'حذف', 'Delete', 'Supprimer')}
          cancelLabel={tr(activeLang, 'إلغاء', 'Cancel', 'Annuler')}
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
          defaultAssetId={selectedAssetId}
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

      {(pendingWebImport || pendingDesktopImport) && (
        <ModalShell
          lang={activeLang}
          title={tr(activeLang, 'سجلات مكررة أثناء الاستيراد', 'Duplicate Records Detected', 'Doublons détectés')}
          onClose={() => {
            setPendingWebImport(null);
            setPendingDesktopImport(null);
          }}
          maxWidth="max-w-md"
        >
          <p className="text-[0.88rem] leading-relaxed" style={{ color: 'var(--office-secondary)' }}>
            {tr(
              activeLang,
              `تم العثور على ${pendingDesktopImport?.duplicate_serials?.length ?? pendingWebImport?.duplicateSerials.length ?? 0} أرقام تسلسلية موجودة مسبقاً. اختر طريقة المعالجة:`,
              `Found ${pendingDesktopImport?.duplicate_serials?.length ?? pendingWebImport?.duplicateSerials.length ?? 0} existing serial numbers. Choose how to proceed:`,
              `${pendingDesktopImport?.duplicate_serials?.length ?? pendingWebImport?.duplicateSerials.length ?? 0} numéros de série existants trouvés. Choisissez une action :`
            )}
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => handleApplyPendingImport('skip')} className="btn-secondary">
              {tr(activeLang, 'تخطي المكرر', 'Skip duplicates', 'Ignorer')}
            </button>
            <button type="button" onClick={() => handleApplyPendingImport('update')} className="btn-primary">
              {tr(activeLang, 'تحديث المكرر', 'Update existing', 'Mettre à jour')}
            </button>
          </div>
        </ModalShell>
      )}

      {importSummary && (
        <ModalShell
          lang={activeLang}
          title={tr(activeLang, 'ملخص الاستيراد', 'Import Summary', 'Résumé de l’import')}
          onClose={() => setImportSummary(null)}
          maxWidth="max-w-sm"
        >
          <div className="grid grid-cols-2 gap-2.5">
            {[
              { label: tr(activeLang, 'مضاف جديد', 'Imported', 'Importés'), value: importSummary.imported, color: 'var(--status-stock)' },
              { label: tr(activeLang, 'محدّث', 'Updated', 'Mis à jour'), value: importSummary.updated, color: 'var(--status-assigned)' },
              { label: tr(activeLang, 'متخطى', 'Skipped', 'Ignorés'), value: importSummary.skipped, color: 'var(--office-secondary)' },
              { label: tr(activeLang, 'غير صالح', 'Invalid', 'Invalides'), value: importSummary.invalid, color: 'var(--status-danger)' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg border p-3"
                style={{ borderColor: 'var(--office-gridline)', backgroundColor: 'var(--office-chrome)' }}
              >
                <div className="text-[0.76rem]" style={{ color: 'var(--office-muted)' }}>
                  {item.label}
                </div>
                <div className="font-mono-tabular mt-0.5 text-xl font-bold" style={{ color: item.color }}>
                  {formatNumber(item.value, activeLang)}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 flex justify-end">
            <button type="button" onClick={() => setImportSummary(null)} className="btn-primary px-5">
              {tr(activeLang, 'إغلاق', 'Close', 'Fermer')}
            </button>
          </div>
        </ModalShell>
      )}

      <AssetDetailsDrawer
        open={drawerOpen && selectedAsset !== null}
        lang={activeLang}
        asset={selectedAsset}
        beneficiaryHistory={activeEntry.workspace.beneficiaryHistory}
        maintenanceLogs={maintenanceLogs}
        onLoadAssetHistory={desktopMode ? handleLoadAssetHistory : undefined}
        onClose={() => setDrawerOpen(false)}
        onCopy={handleCopyText}
        onEdit={(a) => setAssetModal({ open: true, editing: a })}
        onDelete={setDeleteTarget}
        onOpenHistoryModal={handleViewHistory}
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

      <CommandPalette
        open={commandOpen}
        lang={activeLang}
        theme={activeTheme}
        assets={assets}
        beneficiaries={beneficiaries}
        suppliers={suppliersList}
        onClose={() => setCommandOpen(false)}
        onNavigate={setRoute}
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
