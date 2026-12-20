import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Database,
  Eye,
  FileDown,
  FileJson,
  FileSpreadsheet,
  FileText,
  FolderOpen,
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
  ShieldCheck,
  Sun,
  Table2,
  Trash2,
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
  ModalShell,
  OpenTicketModal,
  ResolveTicketModal,
  SupplierModal,
} from './components/Modals';
import {
  AnimatedCounter,
  AssetDetailsDrawer,
  CommandPalette,
  DonutStatusChart,
  statusChipClass,
} from './components/WorldClassUI';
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
  formatStatus,
  hasArabic,
  tr,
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

  const [initialPrefs] = useState(() => loadPersistedPrefs());
  const [multiStore, setMultiStore] = useState<MultiAccountStore>(() => loadMultiStore());
  const [guestLang, setGuestLang] = useState<Language>(initialPrefs.language);
  const [guestTheme, setGuestTheme] = useState<ThemeMode>(initialPrefs.theme);
  const [guestPreset, setGuestPreset] = useState<ThemePreset>(initialPrefs.preset);

  const [route, setRoute] = useState<RouteKey>('assets');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.innerWidth < 1024 ? false : initialPrefs.sidebarOpen
  );
  const [dbPathOverride, setDbPathOverride] = useState<string>(initialPrefs.dbPath);
  const [defaultDbPath, setDefaultDbPath] = useState<string>(DEFAULT_DB_DISPLAY_PATH);
  const [dbPathDraft, setDbPathDraft] = useState<string>(initialPrefs.dbPath);
  const [backupDir, setBackupDir] = useState<string>(initialPrefs.backupDir);
  const [defaultBackupDir, setDefaultBackupDir] = useState<string>(DEFAULT_BACKUP_DISPLAY_DIR);
  const [backupDirDraft, setBackupDirDraft] = useState<string>(initialPrefs.backupDir);
  const [autoBackupEnabled, setAutoBackupEnabled] = useState<boolean>(
    initialPrefs.autoBackupEnabled
  );
  const [lastBackupAt, setLastBackupAt] = useState<string>(initialPrefs.lastBackupAt);
  const [lastBackupPath, setLastBackupPath] = useState<string>(initialPrefs.lastBackupPath);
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
  const dbPath = dbPathOverride || bootstrap?.db_path || DEFAULT_DB_DISPLAY_PATH;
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

  const applyDesktopSettings = useCallback((s?: DesktopAppSettingsDTO) => {
    if (!s) return;
    if (s.db_path) {
      setDbPathOverride(s.db_path);
      setDbPathDraft(s.db_path);
    }
    if (s.default_db_path) setDefaultDbPath(s.default_db_path);
    setBackupDir(s.backup_dir);
    setBackupDirDraft(s.backup_dir);
    if (s.default_backup_dir) setDefaultBackupDir(s.default_backup_dir);
    setAutoBackupEnabled(Boolean(s.auto_backup_enabled));
    setLastBackupAt(s.last_backup_at || '');
    setLastBackupPath(s.last_backup_path || '');
    if (typeof window === 'undefined' || window.innerWidth >= 1024) {
      setSidebarOpen(Boolean(s.sidebar_open));
    }
    savePersistedPrefs({
      language: s.language,
      theme: s.theme,
      preset: s.preset,
      sidebarOpen: Boolean(s.sidebar_open),
      ...(s.db_path ? { dbPath: s.db_path } : {}),
      backupDir: s.backup_dir,
      autoBackupEnabled: Boolean(s.auto_backup_enabled),
      lastBackupAt: s.last_backup_at || '',
      lastBackupPath: s.last_backup_path || '',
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
      if (meta.auto_backup_error) {
        showToast(meta.auto_backup_error, 'err');
      }
    },
    [showToast]
  );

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
            if (res.data.settings) {
              applyDesktopSettings(res.data.settings);
            }
            const accounts = res.data.accounts.map(dtoToAccountEntry);
            const activeId = res.data.active_account_id || accounts[0]?.profile.id || null;
            let ws = res.data.workspace ?? null;
            if (!ws && activeId) {
              const wsRes = await api.get_workspace_data();
              if (wsRes.ok && wsRes.data) {
                ws = wsRes.data;
              }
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
            }
          }
        } catch {
          // Keep safe fallback state
        }
      } else if (mounted) {
        // Hydrate web preview store settings from persisted prefs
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
    (updater: (ws: SnsiStoreState) => SnsiStoreState, triggerAutoBackup = false) => {
      let snapshotForBackup: SnsiStoreState | null = null;
      setMultiStore((prev) => {
        if (!prev.activeAccountId) return prev;
        return {
          ...prev,
          accounts: prev.accounts.map((acc) => {
            if (acc.profile.id !== prev.activeAccountId) return acc;
            const nextWs = updater(acc.workspace);
            if (triggerAutoBackup) {
              snapshotForBackup = nextWs;
            }
            return { ...acc, workspace: nextWs };
          }),
        };
      });
      if (triggerAutoBackup && autoBackupEnabled && !desktopMode) {
        window.setTimeout(() => {
          if (snapshotForBackup) {
            const meta = writeWebAutoBackupSnapshot(snapshotForBackup, backupDir);
            setLastBackupAt(meta.lastBackupAt);
            setLastBackupPath(meta.lastBackupPath);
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
        cmp = String(a[sortKey] || '').localeCompare(
          String(b[sortKey] || ''),
          activeLang === 'ar' ? 'ar' : activeLang === 'fr' ? 'fr' : 'en',
          { numeric: true }
        );
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return sorted;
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
      showToast(
        tr(
          activeLang,
          `تم نسخ ${label}: ${text}`,
          `Copied ${label}: ${text}`,
          `Copié ${label} : ${text}`
        )
      );
    },
    [activeLang, showToast]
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

  // Preferences updates (always persisted in localStorage + desktop SQLite)
  const handleToggleSidebar = async () => {
    const next = !sidebarOpen;
    setSidebarOpen(next);
    if (typeof window === 'undefined' || window.innerWidth >= 1024) {
      savePersistedPrefs({ sidebarOpen: next });
      if (desktopApi) {
        await desktopApi.update_preferences({ sidebarOpen: next });
      }
    }
  };

  const handleSetLanguage = async (next: Language) => {
    savePersistedPrefs({ language: next });
    if (!activeEntry) {
      setGuestLang(next);
      return;
    }
    updateActiveWorkspace((ws) => ({ ...ws, settings: { ...ws.settings, language: next } }));
    if (desktopApi) {
      await desktopApi.update_preferences({ language: next });
    }
  };

  const handleToggleLanguage = async () => {
    const next: Language = activeLang === 'ar' ? 'fr' : activeLang === 'fr' ? 'en' : 'ar';
    await handleSetLanguage(next);
  };

  const handleToggleTheme = async () => {
    const next: ThemeMode = activeTheme === 'dark' ? 'light' : 'dark';
    savePersistedPrefs({ theme: next });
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
    savePersistedPrefs({ preset });
    if (!activeEntry) {
      setGuestPreset(preset);
      return;
    }
    updateActiveWorkspace((ws) => ({ ...ws, settings: { ...ws.settings, preset } }));
    if (desktopApi) {
      await desktopApi.update_preferences({ preset });
    }
  };

  const handleSaveBackupDir = async (dirToSave?: string) => {
    const trimmed = (dirToSave ?? backupDirDraft).trim();
    if (!trimmed) {
      showToast(
        tr(
          activeLang,
          'يرجى إدخال مسار مجلد صالح.',
          'Please enter a valid folder path.',
          'Veuillez saisir un chemin de dossier valide.'
        ),
        'err'
      );
      return;
    }
    if (desktopApi) {
      const res = await desktopApi.set_backup_dir(trimmed);
      if (res.ok && res.data) {
        if (res.data.settings) {
          applyDesktopSettings(res.data.settings);
        } else {
          setBackupDir(res.data.backup_dir);
          setBackupDirDraft(res.data.backup_dir);
          savePersistedPrefs({ backupDir: res.data.backup_dir });
        }
        showToast(
          tr(
            activeLang,
            'تم حفظ مكان النسخ الاحتياطي بنجاح.',
            'Backup location updated.',
            'Emplacement de sauvegarde enregistré.'
          )
        );
      } else {
        showToast(res.error || 'Error', 'err');
      }
      return;
    }
    setBackupDir(trimmed);
    setBackupDirDraft(trimmed);
    savePersistedPrefs({ backupDir: trimmed });
    updateActiveWorkspace((ws) => ({
      ...ws,
      settings: { ...ws.settings, backupDir: trimmed },
    }));
    showToast(
      tr(
        activeLang,
        'تم حفظ مكان النسخ الاحتياطي بنجاح.',
        'Backup location updated.',
        'Emplacement de sauvegarde enregistré.'
      )
    );
  };

  const handleBrowseBackupDir = async () => {
    if (!desktopApi) return;
    const res = await desktopApi.choose_backup_dir();
    if (res.ok && res.data && !res.data.cancelled) {
      if (res.data.settings) {
        applyDesktopSettings(res.data.settings);
      } else if (res.data.backup_dir) {
        setBackupDir(res.data.backup_dir);
        setBackupDirDraft(res.data.backup_dir);
        savePersistedPrefs({ backupDir: res.data.backup_dir });
      }
      showToast(
        tr(
          activeLang,
          'تم تحديث مجلد النسخ الاحتياطي.',
          'Backup folder updated.',
          'Dossier de sauvegarde mis à jour.'
        )
      );
    } else if (!res.ok) {
      showToast(res.error || 'Error', 'err');
    }
  };

  const handleSaveDbDir = async (explicitPath?: string) => {
    const raw = (explicitPath ?? dbPathDraft).trim();
    if (!raw) {
      showToast(
        tr(
          activeLang,
          'يرجى إدخال مسار تخزين صالح.',
          'Please enter a valid storage path.',
          'Veuillez saisir un chemin de stockage valide.'
        ),
        'err'
      );
      return;
    }
    if (desktopApi) {
      const res = await desktopApi.set_db_dir(raw);
      if (res.ok && res.data) {
        if (res.data.settings) {
          applyDesktopSettings(res.data.settings);
        } else {
          setDbPathOverride(res.data.db_path);
          setDbPathDraft(res.data.db_path);
          savePersistedPrefs({ dbPath: res.data.db_path });
        }
        syncBackupMeta(res.data.backup_meta);
        showToast(
          tr(
            activeLang,
            'تم نقل قاعدة البيانات وتحديث مسار التخزين بنجاح.',
            'Database relocated and storage path updated.',
            'Base de données déplacée et chemin mis à jour.'
          )
        );
      } else {
        showToast(res.error || 'Error', 'err');
      }
      return;
    }
    const normalized =
      /\.(db|sqlite|sqlite3)$/i.test(raw)
        ? raw
        : `${raw.replace(/[\\/]+$/, '')}\\it_assets.db`;
    setDbPathOverride(normalized);
    setDbPathDraft(normalized);
    savePersistedPrefs({ dbPath: normalized });
    showToast(
      tr(
        activeLang,
        'تم حفظ مسار التخزين بنجاح (يعمل النقل الفعلي في نسخة سطح المكتب).',
        'Storage path saved (live migration runs in desktop mode).',
        'Chemin enregistré (le déplacement réel fonctionne sur bureau).'
      )
    );
  };

  const handleBrowseDbDir = async () => {
    if (!desktopApi) return;
    const res = await desktopApi.choose_db_dir();
    if (res.ok && res.data && !res.data.cancelled) {
      if (res.data.settings) {
        applyDesktopSettings(res.data.settings);
      } else if (res.data.db_path) {
        setDbPathOverride(res.data.db_path);
        setDbPathDraft(res.data.db_path);
        savePersistedPrefs({ dbPath: res.data.db_path });
      }
      syncBackupMeta(res.data.backup_meta);
      showToast(
        tr(
          activeLang,
          'تم نقل قاعدة البيانات إلى المجلد الجديد بنجاح.',
          'Database relocated to the selected folder.',
          'Base de données déplacée vers le nouveau dossier.'
        )
      );
    } else if (!res.ok) {
      showToast(res.error || 'Error', 'err');
    }
  };

  const handleOpenDbDir = async () => {
    if (!desktopApi) return;
    const res = await desktopApi.open_db_dir();
    if (!res.ok) {
      showToast(res.error || 'Error', 'err');
    }
  };

  const handleOpenBackupDir = async () => {
    if (!desktopApi) return;
    const res = await desktopApi.open_backup_dir();
    if (!res.ok) {
      showToast(res.error || 'Error', 'err');
    }
  };

  const handleToggleAutoBackup = async () => {
    const next = !autoBackupEnabled;
    setAutoBackupEnabled(next);
    savePersistedPrefs({ autoBackupEnabled: next });
    updateActiveWorkspace((ws) => ({
      ...ws,
      settings: { ...ws.settings, autoBackupEnabled: next },
    }));
    if (desktopApi) {
      const res = await desktopApi.set_auto_backup_enabled(next);
      if (res.ok && res.data?.settings) {
        applyDesktopSettings(res.data.settings);
      }
    }
    showToast(
      next
        ? tr(
            activeLang,
            'تم تفعيل النسخ الاحتياطي التلقائي الفوري.',
            'Instant auto-backup enabled.',
            'Sauvegarde automatique instantanée activée.'
          )
        : tr(
            activeLang,
            'تم إيقاف النسخ الاحتياطي التلقائي.',
            'Auto-backup paused.',
            'Sauvegarde automatique désactivée.'
          )
    );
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
      syncBackupMeta(res.data.backup_meta);
      setAssetModal({ open: false, editing: null });
      showToast(
        editing
          ? tr(activeLang, 'تم تحديث الجهاز.', 'Asset updated.', 'Équipement mis à jour.')
          : tr(activeLang, 'تمت إضافة الجهاز.', 'Asset added.', 'Équipement ajouté.')
      );
      return null;
    }

    if (!editing && assets.some((a) => a.serial_number === payload.serial_number)) {
      return tr(
        activeLang,
        'الرقم التسلسلي موجود مسبقاً.',
        'Serial number already exists.',
        'Ce numéro de série existe déjà.'
      );
    }
    if (editing && assets.some((a) => a.id !== editing.id && a.serial_number === payload.serial_number)) {
      return tr(
        activeLang,
        'الرقم التسلسلي موجود لجهاز آخر.',
        'Serial number already used by another asset.',
        'Numéro de série déjà utilisé par un autre équipement.'
      );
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
    }, true);
    setAssetModal({ open: false, editing: null });
    showToast(
      editing
        ? tr(activeLang, 'تم تحديث الجهاز.', 'Asset updated.', 'Équipement mis à jour.')
        : tr(activeLang, 'تمت إضافة الجهاز.', 'Asset added.', 'Équipement ajouté.')
    );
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
    if (selectedAssetId === deleteTarget.id) setSelectedAssetId(null);
    setDeleteTarget(null);
    showToast(tr(activeLang, 'تم حذف الجهاز.', 'Asset deleted.', 'Équipement supprimé.'));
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
        syncBackupMeta(res.data.backup_meta);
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
    }, true);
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
        return res.error || tr(activeLang, 'تعذر الحفظ.', 'Save failed.', 'Échec de l’enregistrement.');
      }
      applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
      syncBackupMeta(res.data.backup_meta);
      setBeneficiaryModal({ open: false, editing: null });
      showToast(tr(activeLang, 'تم حفظ المستفيد.', 'Beneficiary saved.', 'Bénéficiaire enregistré.'));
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
    }, true);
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
      updateActiveWorkspace(
        (ws) => ({
          ...ws,
          beneficiaries: ws.beneficiaries.filter((b) => b.id !== deleteBenTarget.id),
        }),
        true
      );
    }
    setDeleteBenTarget(null);
    showToast(tr(activeLang, 'تم حذف المستفيد.', 'Beneficiary deleted.', 'Bénéficiaire supprimé.'));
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
        syncBackupMeta(res.data.backup_meta);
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
    }, true);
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
        return res.error || tr(activeLang, 'تعذر الحفظ.', 'Save failed.', 'Échec de l’enregistrement.');
      }
      applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
      syncBackupMeta(res.data.backup_meta);
      setSupplierModal({ open: false, editing: null });
      showToast(tr(activeLang, 'تم حفظ المزود.', 'Supplier saved.', 'Fournisseur enregistré.'));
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
    }, true);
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
      updateActiveWorkspace(
        (ws) => ({
          ...ws,
          suppliers: (ws.suppliers ?? []).filter((s) => s.id !== deleteSupTarget.id),
        }),
        true
      );
    }
    setDeleteSupTarget(null);
    showToast(tr(activeLang, 'تم حذف المزود.', 'Supplier deleted.', 'Fournisseur supprimé.'));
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
      syncBackupMeta(res.data.backup_meta);
      setOpenTicketModal(false);
      showToast(tr(activeLang, 'تم فتح تذكرة الصيانة.', 'Ticket opened.', 'Ticket de maintenance ouvert.'));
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
    }, true);
    setOpenTicketModal(false);
    showToast(tr(activeLang, 'تم فتح تذكرة الصيانة.', 'Ticket opened.', 'Ticket de maintenance ouvert.'));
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
      syncBackupMeta(res.data.backup_meta);
      setResolveTicketTarget(null);
      showToast(
        tr(
          activeLang,
          'تم إغلاق التذكرة واستعادة حالة الجهاز.',
          'Ticket resolved.',
          'Ticket résolu et statut restauré.'
        )
      );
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
    }, true);
    setResolveTicketTarget(null);
    showToast(tr(activeLang, 'تم إغلاق التذكرة.', 'Ticket resolved.', 'Ticket résolu.'));
    return null;
  };

  // Import / Export / Print / Backup / Restore
  const handleTriggerImportJson = async () => {
    if (desktopApi) {
      const res = await desktopApi.analyze_json_file();
      if (!res.ok) {
        showToast(
          res.error || tr(activeLang, 'ملف JSON غير صالح.', 'Invalid JSON file.', 'Fichier JSON invalide.'),
          'err'
        );
        return;
      }
      if (!res.data || res.data.cancelled) return;
      if ((res.data.duplicate_serials?.length ?? 0) > 0) {
        setPendingDesktopImport(res.data);
      } else {
        const applied = await desktopApi.apply_json_import('skip');
        if (applied.ok && applied.data && activeEntry) {
          applyDesktopWorkspace(activeEntry.profile.id, applied.data.workspace);
          syncBackupMeta(applied.data.backup_meta);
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
      } else {
        showToast(res.error || 'Import failed', 'err');
      }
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
      if (res.ok && res.data && !res.data.cancelled) {
        showToast(tr(activeLang, 'تم تصدير ملف Excel بنجاح.', 'Excel exported.', 'Export Excel réussi.'));
      } else if (!res.ok) {
        showToast(res.error || 'Export failed', 'err');
      }
      return;
    }
    downloadAssetsExcel(filteredAssets);
    showToast(tr(activeLang, 'تم تصدير ملف Excel.', 'Excel exported.', 'Export Excel réussi.'));
  };

  const handleExportCsv = async () => {
    if (desktopApi) {
      const res = await desktopApi.export_csv(getCurrentFilterPayload());
      if (res.ok && res.data && !res.data.cancelled) {
        showToast(tr(activeLang, 'تم تصدير ملف CSV بنجاح.', 'CSV exported.', 'Export CSV réussi.'));
      } else if (!res.ok) {
        showToast(res.error || 'Export failed', 'err');
      }
      return;
    }
    downloadAssetsCsv(filteredAssets);
    showToast(tr(activeLang, 'تم تصدير ملف CSV.', 'CSV exported.', 'Export CSV réussi.'));
  };

  const handleExportPdf = async () => {
    const filterSummary = [statusFilter, deviceTypeFilter, beneficiaryFilter]
      .filter(Boolean)
      .join(' | ');
    if (desktopApi) {
      const res = await desktopApi.export_pdf(getCurrentFilterPayload(), activeLang, filterSummary);
      if (res.ok && res.data && !res.data.cancelled) {
        showToast(tr(activeLang, 'تم تصدير ملف PDF بنجاح.', 'PDF exported.', 'Export PDF réussi.'));
      } else if (!res.ok) {
        showToast(res.error || 'PDF export failed', 'err');
      }
      return;
    }
    downloadAssetsPdf(filteredAssets, activeLang, filterSummary);
    showToast(tr(activeLang, 'تم تصدير ملف PDF.', 'PDF exported.', 'Export PDF réussi.'));
  };

  const handlePrintA4 = async () => {
    const filterSummary = [statusFilter, deviceTypeFilter, beneficiaryFilter]
      .filter(Boolean)
      .join(' | ');
    if (desktopApi) {
      const res = await desktopApi.print_a4(getCurrentFilterPayload(), activeLang, filterSummary);
      if (res.ok) {
        showToast(
          tr(activeLang, 'تم إرسال التقرير للطباعة A4.', 'Sent to A4 print.', 'Rapport envoyé vers l’impression A4.')
        );
      } else {
        showToast(res.error || 'Print failed', 'err');
      }
      return;
    }
    window.print();
  };

  const handleBackup = async () => {
    if (desktopApi) {
      const res = await desktopApi.backup_db(backupDir);
      if (res.ok && res.data && !res.data.cancelled) {
        if (res.data.settings) {
          applyDesktopSettings(res.data.settings);
        }
        showToast(tr(activeLang, 'تم إنشاء النسخة الاحتياطية بنجاح.', 'Backup created.', 'Sauvegarde créée avec succès.'));
      } else if (!res.ok) {
        showToast(res.error || 'Backup failed', 'err');
      }
      return;
    }
    if (activeEntry) {
      downloadDatabaseBackup(activeEntry.workspace);
      const meta = writeWebAutoBackupSnapshot(activeEntry.workspace, backupDir);
      setLastBackupAt(meta.lastBackupAt);
      setLastBackupPath(meta.lastBackupPath);
      showToast(tr(activeLang, 'تم تنزيل نسخة احتياطية JSON.', 'Backup downloaded.', 'Sauvegarde JSON téléchargée.'));
    }
  };

  const handleRestore = async () => {
    if (desktopApi) {
      const res = await desktopApi.restore_db();
      if (res.ok && res.data && !res.data.cancelled && res.data.workspace && activeEntry) {
        applyDesktopWorkspace(activeEntry.profile.id, res.data.workspace);
        if (res.data.settings) applyDesktopSettings(res.data.settings);
        syncBackupMeta(res.data.backup_meta);
        showToast(
          tr(activeLang, 'تمت استعادة قاعدة البيانات بنجاح.', 'Database restored.', 'Base de données restaurée.')
        );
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
      setPwMsg({
        text: tr(
          activeLang,
          'كلمة المرور الجديدة يجب أن تكون 4 أحرف على الأقل.',
          'Min 4 characters required.',
          'Au moins 4 caractères requis.'
        ),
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
      setPwMsg({
        text: tr(activeLang, 'تم تغيير كلمة المرور بنجاح.', 'Password updated.', 'Mot de passe mis à jour.'),
        kind: 'ok',
      });
      return;
    }
    setPwMsg({
      text: tr(
        activeLang,
        'تغيير كلمة المرور متاح مباشرة في نسخة سطح المكتب.',
        'Available in desktop app.',
        'Disponible dans l’application de bureau.'
      ),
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
        <img
          src="/assets/s_manager_icon.png"
          alt="S Manager"
          className="h-16 w-16 object-contain drop-shadow-md"
          referrerPolicy="no-referrer"
        />
        <div className="text-lg font-bold">
          {tr(
            activeLang,
            'جاري تشغيل S Manager...',
            'Starting S Manager...',
            'Démarrage de S Manager...'
          )}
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
    {
      key: 'assets',
      label: tr(activeLang, 'العتاد', 'Assets', 'Matériel'),
      icon: Table2,
      count: assets.length,
    },
    {
      key: 'dashboard',
      label: tr(activeLang, 'الملخص', 'Summary', 'Synthèse'),
      icon: LayoutDashboard,
    },
    {
      key: 'beneficiaries',
      label: tr(activeLang, 'المستفيدون', 'Beneficiaries', 'Bénéficiaires'),
      icon: Users,
      count: beneficiaries.length,
    },
    {
      key: 'suppliers',
      label: tr(activeLang, 'المزودون', 'Suppliers', 'Fournisseurs'),
      icon: Building2,
      count: suppliersList.length,
    },
    {
      key: 'maintenance',
      label: tr(activeLang, 'الصيانة', 'Maintenance', 'Maintenance'),
      icon: Wrench,
      count: openMaintCount > 0 ? openMaintCount : undefined,
    },
    {
      key: 'settings',
      label: tr(activeLang, 'الإعدادات', 'Settings', 'Paramètres'),
      icon: Settings,
    },
  ];

  const pageTitles: Record<RouteKey, { title: string; desc: string }> = {
    assets: {
      title: tr(
        activeLang,
        'سجل عتاد الاعلام الالي',
        'IT Asset Register',
        'Registre du matériel informatique'
      ),
      desc: tr(
        activeLang,
        'إدارة كاملة للعتاد، البحث الفوري، الاستيراد والتصدير والطباعة.',
        'Full inventory ledger with instant search, import, export, and print.',
        'Inventaire complet avec recherche instantanée, import, export et impression.'
      ),
    },
    dashboard: {
      title: tr(activeLang, 'الملخص التنفيذي', 'Executive Summary', 'Synthèse exécutive'),
      desc: tr(
        activeLang,
        'نظرة شاملة على حالة الحظيرة المعلوماتية وتوزيع الأجهزة.',
        'Complete overview of fleet status and device distribution.',
        'Vue d’ensemble du parc informatique et de la répartition des équipements.'
      ),
    },
    beneficiaries: {
      title: tr(activeLang, 'دليل المستفيدين', 'Beneficiaries Directory', 'Annuaire des bénéficiaires'),
      desc: tr(
        activeLang,
        'متابعة الموظفين والمصالح وعدد الأجهزة المسندة لكل مستفيد.',
        'Manage personnel, departments, and assigned asset counts.',
        'Gérez les utilisateurs, les services et les équipements attribués.'
      ),
    },
    suppliers: {
      title: tr(activeLang, 'دليل المزودين', 'Suppliers Directory', 'Annuaire des fournisseurs'),
      desc: tr(
        activeLang,
        'إدارة الشركات والمزودين وعدد الأجهزة الموردة من كل جهة.',
        'Manage vendors, contacts, and supplied asset counts.',
        'Gérez les fournisseurs, contacts et équipements livrés.'
      ),
    },
    maintenance: {
      title: tr(activeLang, 'مركز الصيانة', 'Maintenance Desk', 'Centre de maintenance'),
      desc: tr(
        activeLang,
        'متابعة الأعطال المفتوحة والمنجزة وتكاليف التدخلات.',
        'Track open and resolved repair tickets and service costs.',
        'Suivez les tickets ouverts et résolus ainsi que les coûts d’intervention.'
      ),
    },
    settings: {
      title: tr(activeLang, 'إعدادات النظام', 'System Settings', 'Paramètres du système'),
      desc: tr(
        activeLang,
        'تخصيص المظهر واللغة وقاعدة البيانات والنسخ الاحتياطي التلقائي.',
        'Configure language, appearance, database backups, and auto-save.',
        'Configurez la langue, l’apparence et la sauvegarde automatique.'
      ),
    },
  };

  const columns: { key: SortKey; label: string; align: 'start' | 'center' }[] = [
    { key: 'id', label: tr(activeLang, 'الرقم', 'ID', 'N°'), align: 'center' },
    {
      key: 'serial_number',
      label: tr(activeLang, 'الرقم التسلسلي', 'Serial Number', 'N° de série'),
      align: 'start',
    },
    {
      key: 'designation',
      label: tr(activeLang, 'التعيين', 'Designation', 'Désignation'),
      align: 'start',
    },
    {
      key: 'device_type',
      label: tr(activeLang, 'صنف الجهاز', 'Device Type', 'Catégorie'),
      align: 'center',
    },
    {
      key: 'beneficiary',
      label: tr(activeLang, 'المستفيد', 'Beneficiary', 'Bénéficiaire'),
      align: 'start',
    },
    {
      key: 'supplier',
      label: tr(activeLang, 'المزود', 'Supplier', 'Fournisseur'),
      align: 'start',
    },
    {
      key: 'status',
      label: tr(activeLang, 'الحالة', 'Status', 'Statut'),
      align: 'center',
    },
    {
      key: 'receipt_date',
      label: tr(activeLang, 'تاريخ الاستلام', 'Receipt Date', 'Date réception'),
      align: 'center',
    },
    {
      key: 'c12_voucher_no',
      label: tr(activeLang, 'رقم سند ال C12', 'C12 Voucher No', 'Bon C12'),
      align: 'center',
    },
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
            <img
              src="/assets/s_manager_icon.png"
              alt="S Manager"
              title="S Manager"
              className="h-11 w-11 shrink-0 object-contain drop-shadow-sm"
              referrerPolicy="no-referrer"
            />
            <div
              className={`sidebar-label-smooth min-w-0 whitespace-nowrap ${
                sidebarOpen ? 'max-w-[12rem] opacity-100' : 'max-w-[12rem] opacity-100 lg:max-w-0 lg:opacity-0'
              }`}
            >
              <div className="font-latin truncate text-lg font-bold leading-tight tracking-wide text-white">
                S Manager
              </div>
              <div
                className="truncate text-xs font-medium"
                style={{ color: 'var(--office-sidebar-muted)' }}
              >
                {tr(
                  activeLang,
                  'إدارة عتاد الإعلام الآلي',
                  'IT Asset Suite',
                  'Gestion du matériel IT'
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleToggleSidebar()}
            aria-label={tr(activeLang, 'إخفاء القائمة', 'Collapse sidebar', 'Réduire le menu')}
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
            {tr(activeLang, 'القائمة الرئيسية', 'Main Menu', 'Menu principal')}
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
      </aside>

      {/* ================= MAIN WORKSPACE COLUMN ================= */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Refined Executive Top Header */}
        <header className="no-print executive-header flex h-[4.75rem] shrink-0 items-center justify-between gap-4 px-5 lg:px-6">
          <div className="flex min-w-0 items-center gap-3.5">
            <button
              type="button"
              onClick={handleToggleSidebar}
              className="office-btn-ghost h-11 w-11 rounded-xl px-0"
              title={tr(
                activeLang,
                'توسيع / طي القائمة',
                'Expand / Collapse menu',
                'Développer / Réduire le menu'
              )}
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
              title={tr(
                activeLang,
                'بحث وأوامر سريعة (Ctrl+K)',
                'Quick Search & Commands (Ctrl+K)',
                'Recherche rapide et commandes (Ctrl+K)'
              )}
            >
              <Search className="office-accent-text h-4 w-4" />
              <span className="hidden xl:inline">
                {tr(activeLang, 'بحث سريع', 'Quick Search', 'Recherche')}
              </span>
              <kbd className="kbd-chip px-1.5 py-0.5 text-[0.7rem] font-bold">
                Ctrl+K
              </kbd>
            </button>

            <div className="header-control-group flex shrink-0 items-center gap-1 rounded-xl p-1">
              <button
                type="button"
                onClick={handleToggleLanguage}
                className="inline-flex h-10 items-center gap-2 rounded-lg px-3.5 text-sm font-bold text-[#0F172A] transition-colors hover:bg-[var(--office-surface)] dark:text-[#F1F5F9]"
                title={tr(activeLang, 'تبديل اللغة (AR / FR / EN)', 'Switch language (AR / FR / EN)', 'Changer de langue (AR / FR / EN)')}
              >
                <Globe className="office-accent-text h-4 w-4" />
                <span className="font-latin inline-block w-7 text-center uppercase">{activeLang}</span>
              </button>
              <span className="h-5 w-px bg-[var(--office-border)]" aria-hidden="true" />
              <button
                type="button"
                onClick={handleToggleTheme}
                className="inline-flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg p-0.5 text-[#334155] transition-colors hover:bg-[var(--office-surface)] dark:text-amber-400"
                title={tr(activeLang, 'تبديل المظهر', 'Toggle theme', 'Changer de thème')}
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
                    {tr(activeLang, 'الإجمالي', 'Total', 'Total')}{' '}
                    <strong className="font-mono-tabular text-[#0F172A] dark:text-white">
                      <AnimatedCounter value={kpis.total} />
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {tr(activeLang, 'قيد الاستغلال', 'Assigned', 'En service')}{' '}
                    <strong
                      className="font-mono-tabular"
                      style={{ color: 'var(--status-assigned)' }}
                    >
                      <AnimatedCounter value={kpis.assigned} />
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {tr(activeLang, 'في المخزن', 'In Stock', 'En stock')}{' '}
                    <strong
                      className="font-mono-tabular"
                      style={{ color: 'var(--status-stock)' }}
                    >
                      <AnimatedCounter value={kpis.inStock} />
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {tr(activeLang, 'صيانة', 'Maintenance', 'Maintenance')}{' '}
                    <strong
                      className="font-mono-tabular"
                      style={{ color: 'var(--status-maint)' }}
                    >
                      <AnimatedCounter value={kpis.maint} />
                    </strong>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setAssetModal({ open: true, editing: null })}
                  className="office-accent-bg inline-flex min-h-[2.8rem] shrink-0 items-center gap-2 rounded-xl px-5 text-base font-bold whitespace-nowrap"
                >
                  <Plus className="h-5 w-5" />
                  <span>{tr(activeLang, 'إضافة جهاز جديد', 'Add New Asset', 'Nouvel équipement')}</span>
                </button>
              </div>

              {/* Elevated Single-Depth Workspace Card */}
              <div className="luxury-card flex min-h-0 flex-1 flex-col overflow-hidden">
                {/* Calm Streamlined Command Bar */}
                <div className="no-print flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-[var(--office-border)] bg-[var(--office-chrome)] px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={handleTriggerImportJson} className="office-btn">
                      <FileJson className="office-accent-text h-4 w-4" />
                      <span>{tr(activeLang, 'استيراد JSON', 'Import JSON', 'Importer JSON')}</span>
                    </button>

                    {/* Consolidated Export Dropdown */}
                    <div className="relative" ref={exportMenuRef}>
                      <button
                        type="button"
                        onClick={() => setExportMenuOpen((v) => !v)}
                        className="office-btn"
                      >
                        <FileDown className="h-4 w-4" />
                        <span>{tr(activeLang, 'تصدير وطباعة', 'Export & Print', 'Exporter et imprimer')}</span>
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
                            <span>{tr(activeLang, 'تصدير إلى Excel', 'Export Excel (.xlsx)', 'Exporter Excel (.xlsx)')}</span>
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
                            <span>{tr(activeLang, 'تصدير إلى CSV', 'Export CSV', 'Exporter CSV')}</span>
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
                            <span>{tr(activeLang, 'تصدير إلى PDF', 'Export PDF (A4)', 'Exporter PDF (A4)')}</span>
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
                            <span>{tr(activeLang, 'طباعة A4 عرضي', 'Print A4 Landscape', 'Imprimer A4 paysage')}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <button type="button" onClick={handleBackup} className="office-btn">
                      <Save className="h-4 w-4" />
                      <span>{tr(activeLang, 'نسخ احتياطي', 'Backup', 'Sauvegarder')}</span>
                    </button>
                  </div>

                  <div className="hidden items-center gap-2 text-xs font-semibold text-[#64748B] xl:flex dark:text-[#94A3B8]">
                    <span>
                      {tr(
                        activeLang,
                        'انقر مرتين أو اختر صفاً لمعاينة التفاصيل',
                        'Double-click or select a row to inspect',
                        'Double-cliquez ou sélectionnez une ligne pour inspecter'
                      )}
                    </span>
                  </div>
                </div>

                {/* Search & Filters Bar */}
                <div className="no-print flex shrink-0 flex-nowrap items-center gap-2.5 overflow-x-auto border-b border-[var(--office-gridline)] bg-[var(--office-surface)] px-3.5 py-3">
                  <div className="relative min-w-[260px] flex-1 max-w-2xl">
                    <Search className="pointer-events-none absolute top-1/2 start-3.5 h-5 w-5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder=""
                      aria-label={tr(activeLang, 'بحث', 'Search', 'Rechercher')}
                      className="office-input w-full ps-11 pe-32"
                    />
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="clear-btn-fade office-accent-text absolute top-1/2 end-2 inline-flex h-8 -translate-y-1/2 items-center gap-1 rounded-md px-2.5 text-sm font-bold whitespace-nowrap transition-colors hover:bg-[var(--office-accent-soft)]"
                      >
                        <X className="h-4 w-4 shrink-0" />
                        <span>{tr(activeLang, 'مسح الفلاتر', 'Clear', 'Effacer')}</span>
                      </button>
                    )}
                  </div>

                  <select
                    value={deviceTypeFilter}
                    onChange={(e) => setDeviceTypeFilter(e.target.value)}
                    className="office-input shrink-0 font-semibold"
                  >
                    <option value="">{tr(activeLang, 'كل الأصناف', 'All Categories', 'Toutes catégories')}</option>
                    {filterOptions.deviceTypes.map((dt) => (
                      <option key={dt} value={dt}>
                        {dt}
                      </option>
                    ))}
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="office-input shrink-0 font-semibold"
                  >
                    <option value="">{tr(activeLang, 'كل الحالات', 'All Statuses', 'Tous statuts')}</option>
                    {ASSET_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {formatStatus(s, activeLang)}
                      </option>
                    ))}
                  </select>

                  <select
                    value={beneficiaryFilter}
                    onChange={(e) => setBeneficiaryFilter(e.target.value)}
                    className="office-input shrink-0 font-semibold"
                  >
                    <option value="">{tr(activeLang, 'كل المستفيدين', 'All Beneficiaries', 'Tous bénéficiaires')}</option>
                    {filterOptions.beneficiaries.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>

                  <select
                    value={supplierFilter}
                    onChange={(e) => setSupplierFilter(e.target.value)}
                    className="office-input shrink-0 font-semibold"
                  >
                    <option value="">{tr(activeLang, 'كل المزودين', 'All Suppliers', 'Tous fournisseurs')}</option>
                    {filterOptions.suppliers.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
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
                                  ? tr(
                                      activeLang,
                                      'لا توجد سجلات عتاد بعد',
                                      'No assets recorded yet',
                                      'Aucun équipement enregistré'
                                    )
                                  : tr(
                                      activeLang,
                                      'لا توجد نتائج مطابقة',
                                      'No matching records',
                                      'Aucun résultat correspondant'
                                    )}
                              </div>
                              <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                                {assets.length === 0
                                  ? tr(
                                      activeLang,
                                      'ابدأ بإضافة أول جهاز أو استيراد بياناتك مباشرة من ملف JSON.',
                                      'Start by adding your first device or importing data from JSON.',
                                      'Ajoutez votre premier équipement ou importez un fichier JSON.'
                                    )
                                  : tr(
                                      activeLang,
                                      'جرّب تعديل عبارة البحث أو مسح الفلاتر الحالية.',
                                      'Try changing your search query or clearing active filters.',
                                      'Essayez de modifier la recherche ou de réinitialiser les filtres.'
                                    )}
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
                                      <span>{tr(activeLang, 'إضافة أول جهاز', 'Add First Asset', 'Ajouter un équipement')}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={handleTriggerImportJson}
                                      className="office-btn h-12 rounded-xl px-6 text-base"
                                    >
                                      <FileJson className="h-5 w-5 text-[#0067C0]" />
                                      <span>{tr(activeLang, 'استيراد JSON', 'Import JSON', 'Importer JSON')}</span>
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={clearAllFilters}
                                    className="office-btn h-11 rounded-xl px-5 text-base"
                                  >
                                    {tr(activeLang, 'مسح كل الفلاتر', 'Clear all filters', 'Effacer les filtres')}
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
                                        tr(activeLang, 'الرقم التسلسلي', 'Serial', 'N° de série')
                                      );
                                    }}
                                    className="rounded p-1 text-[#64748B] opacity-0 transition-all hover:bg-[var(--office-chrome)] hover:text-[var(--office-accent)] group-hover:opacity-100"
                                    title={tr(activeLang, 'نسخ', 'Copy', 'Copier')}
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
                                          tr(activeLang, 'سند C12', 'C12', 'Bon C12')
                                        );
                                      }}
                                      className="rounded p-1 text-[#64748B] opacity-0 transition-all hover:bg-[var(--office-chrome)] hover:text-[var(--office-accent)] group-hover:opacity-100"
                                      title={tr(activeLang, 'نسخ', 'Copy', 'Copier')}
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
                    <span>{tr(activeLang, 'معاينة', 'Inspect', 'Détails')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssetModal({ open: true, editing: selectedAsset })}
                    className="office-btn min-h-[2.5rem] rounded-xl px-3.5 text-sm"
                  >
                    <Pencil className="h-4 w-4" />
                    <span>{tr(activeLang, 'تعديل', 'Edit', 'Modifier')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenTicketModal(true)}
                    className="office-btn min-h-[2.5rem] rounded-xl px-3.5 text-sm"
                  >
                    <Wrench className="h-4 w-4" />
                    <span className="hidden md:inline">{tr(activeLang, 'صيانة', 'Ticket', 'Ticket')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleViewHistory(selectedAsset)}
                    className="office-btn min-h-[2.5rem] rounded-xl px-3.5 text-sm"
                  >
                    <History className="h-4 w-4" />
                    <span className="hidden md:inline">{tr(activeLang, 'السجل', 'History', 'Historique')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selectedAsset)}
                    className="office-btn office-btn-danger min-h-[2.5rem] rounded-xl px-3 text-sm"
                    title={tr(activeLang, 'حذف', 'Delete', 'Supprimer')}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedAssetId(null)}
                    className="office-btn-ghost h-9 w-9 rounded-lg px-0"
                    title={tr(activeLang, 'إلغاء التحديد', 'Deselect', 'Désélectionner')}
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
                      <span>{tr(activeLang, 'عرض جدول العتاد', 'Open Assets Table', 'Ouvrir le tableau')}</span>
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
                      <span>{tr(activeLang, 'إضافة جهاز', 'Add Asset', 'Ajouter')}</span>
                    </button>
                  </div>
                </div>

                {/* 4 Commanding KPI Cards */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    {
                      label: tr(activeLang, 'إجمالي العتاد', 'Total Assets', 'Total matériel'),
                      value: kpis.total,
                      sub: tr(activeLang, 'جميع الأجهزة المسجلة', 'All registered hardware', 'Tous les équipements'),
                      color: 'var(--office-accent)',
                      onClick: () => goToAssetsWithFilter({}),
                    },
                    {
                      label: tr(activeLang, 'قيد الاستغلال', 'Assigned', 'En service'),
                      value: kpis.assigned,
                      sub:
                        kpis.total > 0
                          ? `${Math.round((kpis.assigned / kpis.total) * 100)}% ${tr(activeLang, 'من الإجمالي', 'of total', 'du total')}`
                          : '0%',
                      color: 'var(--status-assigned)',
                      onClick: () => goToAssetsWithFilter({ status: 'قيد الاستغلال' }),
                    },
                    {
                      label: tr(activeLang, 'في المخزن', 'In Stock', 'En stock'),
                      value: kpis.inStock,
                      sub:
                        kpis.total > 0
                          ? `${Math.round((kpis.inStock / kpis.total) * 100)}% ${tr(activeLang, 'جاهز للتخصيص', 'ready to deploy', 'disponibles')}`
                          : '0%',
                      color: 'var(--status-stock)',
                      onClick: () => goToAssetsWithFilter({ status: 'في المخزن' }),
                    },
                    {
                      label: tr(activeLang, 'قيد الصيانة', 'In Maintenance', 'En maintenance'),
                      value: kpis.maint,
                      sub: `${openMaintCount} ${tr(activeLang, 'تذكرة مفتوحة', 'open tickets', 'tickets ouverts')}`,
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
                        <AnimatedCounter value={stat.value} />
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
                        {tr(activeLang, 'التوزيع حسب صنف الجهاز', 'Distribution by Category', 'Répartition par catégorie')}
                      </h2>
                      <span className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                        {tr(activeLang, 'اضغط للتصفية', 'Click to filter', 'Cliquer pour filtrer')}
                      </span>
                    </div>
                    <div className="space-y-3.5">
                      {categoryCounts.map(([dt, count], idx) => {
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
                                className="bar-grow bar-sheen h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${barWidth}%`,
                                  backgroundColor: 'var(--office-accent)',
                                  animationDelay: `${idx * 45}ms`,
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
                      {tr(activeLang, 'توزيع حالات العتاد', 'Fleet Status Breakdown', 'État du parc')}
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
                          {tr(activeLang, 'المستفيدون / المزودون', 'People / Vendors', 'Bénéficiaires / Fourn.')}
                        </div>
                        <div className="font-mono-tabular mt-1 text-lg font-bold text-[#0F172A] dark:text-white">
                          {beneficiaries.length} / {suppliersList.length}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[var(--office-chrome)] p-3">
                        <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                          {tr(activeLang, 'تكاليف الصيانة', 'Maintenance Spend', 'Coûts maintenance')}
                        </div>
                        <div className="font-mono-tabular mt-1 text-lg font-bold text-[#0F172A] dark:text-white">
                          {totalMaintCost.toFixed(0)} {tr(activeLang, 'د.ج', 'DZD', 'DA')}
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
                        {tr(activeLang, 'أكثر المزودين توريداً', 'Top Suppliers', 'Principaux fournisseurs')}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setRoute('suppliers')}
                        className="office-accent-text text-sm font-bold hover:underline"
                      >
                        {tr(activeLang, 'عرض الكل', 'View all', 'Voir tout')}
                      </button>
                    </div>
                    {topSuppliers.length === 0 ? (
                      <div className="flex flex-col items-center gap-2.5 py-8 text-center">
                        <div className="empty-icon-frame h-11 w-11">
                          <Building2 className="h-5 w-5" />
                        </div>
                        <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                          {tr(activeLang, 'لا توجد بيانات مزودين بعد.', 'No supplier data yet.', 'Aucune donnée fournisseur.')}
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
                        {tr(activeLang, 'أكثر المستفيدين حيازةً للأجهزة', 'Top Beneficiaries', 'Principaux bénéficiaires')}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setRoute('beneficiaries')}
                        className="office-accent-text text-sm font-bold hover:underline"
                      >
                        {tr(activeLang, 'عرض الكل', 'View all', 'Voir tout')}
                      </button>
                    </div>
                    {topBeneficiaries.length === 0 ? (
                      <div className="flex flex-col items-center gap-2.5 py-8 text-center">
                        <div className="empty-icon-frame h-11 w-11">
                          <Users className="h-5 w-5" />
                        </div>
                        <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                          {tr(activeLang, 'لا توجد بيانات مستفيدين بعد.', 'No beneficiary data yet.', 'Aucune donnée bénéficiaire.')}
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
                        {tr(activeLang, 'أحدث الأجهزة المسجلة', 'Recent Assets', 'Équipements récents')}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setRoute('assets')}
                        className="office-accent-text text-sm font-bold hover:underline"
                      >
                        {tr(activeLang, 'فتح الجدول', 'Open table', 'Ouvrir')}
                      </button>
                    </div>
                    {recentAssets.length === 0 ? (
                      <div className="flex flex-col items-center gap-2.5 py-10 text-center">
                        <div className="empty-icon-frame h-11 w-11">
                          <Table2 className="h-5 w-5" />
                        </div>
                        <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                          {tr(activeLang, 'لا توجد أجهزة مسجلة.', 'No assets yet.', 'Aucun équipement.')}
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
                        {tr(activeLang, 'آخر تذاكر الصيانة', 'Latest Maintenance Tickets', 'Derniers tickets')}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setRoute('maintenance')}
                        className="office-accent-text text-sm font-bold hover:underline"
                      >
                        {tr(activeLang, 'عرض الكل', 'View all', 'Voir tout')}
                      </button>
                    </div>
                    {recentMaint.length === 0 ? (
                      <div className="flex flex-col items-center gap-2.5 py-10 text-center">
                        <div className="empty-icon-frame h-11 w-11">
                          <Wrench className="h-5 w-5" />
                        </div>
                        <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                          {tr(activeLang, 'لا توجد تذاكر صيانة مسجلة.', 'No maintenance tickets yet.', 'Aucun ticket.')}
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
                                ? tr(activeLang, 'مفتوح', 'Open', 'Ouvert')
                                : tr(activeLang, 'منجز', 'Resolved', 'Résolu')}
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
                  {tr(activeLang, 'إجمالي المستفيدين:', 'Total beneficiaries:', 'Total bénéficiaires :')}{' '}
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
                  <span>{tr(activeLang, 'إضافة مستفيد جديد', 'Add Beneficiary', 'Ajouter un bénéficiaire')}</span>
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
                      placeholder={tr(
                        activeLang,
                        'بحث بالاسم أو القسم أو رقم الهاتف...',
                        'Search by name, department, or phone...',
                        'Rechercher par nom, service ou téléphone...'
                      )}
                      className="office-input w-full ps-11"
                    />
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-auto">
                  <table className="excel-grid">
                    <thead>
                      <tr>
                        <th className="w-20 px-4 py-3.5 text-center">{tr(activeLang, 'الرقم', 'ID', 'N°')}</th>
                        <th className="px-4 py-3.5 text-start">{tr(activeLang, 'الاسم الكامل', 'Name', 'Nom complet')}</th>
                        <th className="px-4 py-3.5 text-start">{tr(activeLang, 'القسم / المصلحة', 'Department', 'Service')}</th>
                        <th className="px-4 py-3.5 text-center">{tr(activeLang, 'الهاتف', 'Phone', 'Téléphone')}</th>
                        <th className="px-4 py-3.5 text-center">{tr(activeLang, 'الأجهزة المسندة', 'Assets', 'Équipements')}</th>
                        <th className="px-4 py-3.5 text-start">{tr(activeLang, 'ملاحظات', 'Notes', 'Notes')}</th>
                        <th className="w-52 px-4 py-3.5 text-center">{tr(activeLang, 'إجراءات', 'Actions', 'Actions')}</th>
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
                                {tr(activeLang, 'لا يوجد مستفيدون مسجلون.', 'No beneficiaries recorded.', 'Aucun bénéficiaire enregistré.')}
                              </div>
                              <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                                {tr(
                                  activeLang,
                                  'أضف المستفيدين لتسهيل إسناد العتاد وتتبع المسؤولية.',
                                  'Add beneficiaries to streamline hardware assignment and tracking.',
                                  'Ajoutez des bénéficiaires pour faciliter l’attribution du matériel.'
                                )}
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
                                    <span>{tr(activeLang, 'تعديل', 'Edit', 'Modifier')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteBenTarget(b)}
                                    className="office-btn office-btn-danger min-h-[2.3rem] px-3 text-sm"
                                    title={tr(activeLang, 'حذف', 'Delete', 'Supprimer')}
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
                  {tr(activeLang, 'إجمالي المزودين:', 'Total suppliers:', 'Total fournisseurs :')}{' '}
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
                  <span>{tr(activeLang, 'إضافة مزود جديد', 'Add Supplier', 'Ajouter un fournisseur')}</span>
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
                      placeholder={tr(
                        activeLang,
                        'بحث بالاسم أو العنوان أو رقم الهاتف...',
                        'Search by name, contact, or phone...',
                        'Rechercher par nom, contact ou téléphone...'
                      )}
                      className="office-input w-full ps-11"
                    />
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-auto">
                  <table className="excel-grid">
                    <thead>
                      <tr>
                        <th className="w-20 px-4 py-3.5 text-center">{tr(activeLang, 'الرقم', 'ID', 'N°')}</th>
                        <th className="px-4 py-3.5 text-start">{tr(activeLang, 'اسم الشركة / المزود', 'Supplier Name', 'Fournisseur')}</th>
                        <th className="px-4 py-3.5 text-start">{tr(activeLang, 'العنوان / جهة الاتصال', 'Address / Contact', 'Adresse / Contact')}</th>
                        <th className="px-4 py-3.5 text-center">{tr(activeLang, 'الهاتف', 'Phone', 'Téléphone')}</th>
                        <th className="px-4 py-3.5 text-center">{tr(activeLang, 'الأجهزة الموردة', 'Assets', 'Équipements')}</th>
                        <th className="px-4 py-3.5 text-start">{tr(activeLang, 'ملاحظات', 'Notes', 'Notes')}</th>
                        <th className="w-52 px-4 py-3.5 text-center">{tr(activeLang, 'إجراءات', 'Actions', 'Actions')}</th>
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
                                {tr(activeLang, 'لا يوجد مزودون مسجلون.', 'No suppliers recorded.', 'Aucun fournisseur enregistré.')}
                              </div>
                              <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                                {tr(
                                  activeLang,
                                  'أضف بيانات الموردين والشركات لربطها بالأجهزة وتسهيل البحث.',
                                  'Add supplier profiles to link vendors directly with your assets.',
                                  'Ajoutez des fournisseurs pour les associer directement à vos équipements.'
                                )}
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
                                    <span>{tr(activeLang, 'تعديل', 'Edit', 'Modifier')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteSupTarget(s)}
                                    className="office-btn office-btn-danger min-h-[2.3rem] px-3 text-sm"
                                    title={tr(activeLang, 'حذف', 'Delete', 'Supprimer')}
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
                    {tr(activeLang, 'مفتوحة', 'Open', 'Ouverts')}{' '}
                    <strong className="font-mono-tabular text-[#C2410C] dark:text-[#FB923C]">
                      {openMaintCount}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {tr(activeLang, 'منجزة', 'Resolved', 'Résolus')}{' '}
                    <strong className="font-mono-tabular text-[#0F6E3A] dark:text-[#4ADE80]">
                      {resolvedMaintCount}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {tr(activeLang, 'إجمالي التكاليف', 'Total cost', 'Coût total')}{' '}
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
                  <span>{tr(activeLang, 'فتح تذكرة صيانة', 'Open Ticket', 'Ouvrir un ticket')}</span>
                </button>
              </div>

              <div className="luxury-card flex min-h-0 flex-1 flex-col overflow-hidden">
                {/* Segmented Filter Control */}
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#E6ECF3] bg-[#F8FAFC] px-4 py-3 dark:border-[#2C333E] dark:bg-[#1E232B]">
                  <div className="inline-flex items-center gap-1 rounded-xl border border-[#DCE3EC] bg-[#F1F4F9] p-1 dark:border-[#2C333E] dark:bg-[#14181E]">
                    {(
                      [
                        { key: '', label: `${tr(activeLang, 'الكل', 'All', 'Tous')} (${maintenanceLogs.length})` },
                        { key: 'مفتوح', label: `${tr(activeLang, 'مفتوحة', 'Open', 'Ouverts')} (${openMaintCount})` },
                        {
                          key: 'منجز',
                          label: `${tr(activeLang, 'منجزة', 'Resolved', 'Résolus')} (${resolvedMaintCount})`,
                        },
                      ] as const
                    ).map((opt) => {
                      const active = maintFilter === opt.key;
                      return (
                        <button
                          key={opt.key || 'all'}
                          type="button"
                          onClick={() => setMaintFilter(opt.key)}
                          className={`font-mono-tabular min-h-[2.3rem] min-w-[6.75rem] rounded-lg px-4 text-sm font-bold whitespace-nowrap transition-colors ${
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
                        <th className="px-4 py-3.5 text-start">{tr(activeLang, 'الرقم التسلسلي', 'Serial', 'N° de série')}</th>
                        <th className="px-4 py-3.5 text-center">{tr(activeLang, 'التاريخ', 'Date', 'Date')}</th>
                        <th className="px-4 py-3.5 text-start">{tr(activeLang, 'وصف العطل', 'Issue', 'Panne')}</th>
                        <th className="px-4 py-3.5 text-start">{tr(activeLang, 'الإجراء', 'Action', 'Intervention')}</th>
                        <th className="px-4 py-3.5 text-center">{tr(activeLang, 'التكلفة', 'Cost', 'Coût')}</th>
                        <th className="px-4 py-3.5 text-center">{tr(activeLang, 'الحالة', 'Status', 'Statut')}</th>
                        <th className="w-40 px-4 py-3.5 text-center">{tr(activeLang, 'إجراء', 'Resolve', 'Résoudre')}</th>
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
                                {tr(activeLang, 'لا توجد تذاكر صيانة في هذا التصنيف.', 'No maintenance tickets.', 'Aucun ticket de maintenance.')}
                              </div>
                              <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                                {tr(
                                  activeLang,
                                  'كل الأجهزة تعمل بحالة جيدة أو يمكنك فتح تذكرة صيانة جديدة.',
                                  'All devices look healthy, or open a new maintenance ticket anytime.',
                                  'Tous les équipements fonctionnent bien ou ouvrez un nouveau ticket.'
                                )}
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
                                  {m.status === 'مفتوح'
                                    ? tr(activeLang, 'مفتوح', 'Open', 'Ouvert')
                                    : tr(activeLang, 'منجز', 'Done', 'Clôturé')}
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
                                    <span>{tr(activeLang, 'إنجاز', 'Done', 'Clôturer')}</span>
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
                {/* Language Selector Card (AR / FR / EN) */}
                <section className="luxury-card p-6 lg:col-span-2">
                  <div className="mb-4 flex items-center gap-2.5">
                    <Globe className="office-accent-text h-5 w-5" />
                    <h3 className="text-lg font-bold">
                      {tr(activeLang, 'لغة الواجهة', 'Interface Language', 'Langue de l’interface')}
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {(
                      [
                        { key: 'ar', label: 'العربية', sub: 'من اليمين لليسار (RTL)' },
                        { key: 'fr', label: 'Français', sub: 'Gauche à droite (LTR)' },
                        { key: 'en', label: 'English', sub: 'Left to right (LTR)' },
                      ] as const
                    ).map((item) => {
                      const active = activeLang === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => handleSetLanguage(item.key)}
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
                <section className="luxury-card p-6 lg:col-span-2">
                  <div className="mb-4 flex items-center gap-2.5">
                    <Palette className="office-accent-text h-5 w-5" />
                    <h3 className="text-lg font-bold">
                      {tr(activeLang, 'المظهر واللون الرئيسي', 'Theme & Accent', 'Thème et couleur')}
                    </h3>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {(
                      [
                        { key: 'light', label: tr(activeLang, 'فاتح', 'Light', 'Clair'), icon: Sun },
                        { key: 'dark', label: tr(activeLang, 'داكن', 'Dark', 'Sombre'), icon: Moon },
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
                    {(
                      [
                        {
                          key: 'fluent_blue',
                          label: tr(activeLang, 'أزرق Microsoft', 'Microsoft Blue', 'Bleu Microsoft'),
                          swatch: '#0067C0',
                        },
                        {
                          key: 'excel_green',
                          label: tr(activeLang, 'أخضر Excel', 'Excel Green', 'Vert Excel'),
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
                      {tr(activeLang, 'قاعدة البيانات والنسخ الاحتياطي', 'Database & Backup', 'Base de données et sauvegarde')}
                    </h3>
                  </div>
                  {/* Editable Primary Database Storage Location */}
                  <div className="mb-4 rounded-xl border border-[var(--office-border)] bg-[var(--office-chrome)] p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <label className="text-sm font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                        {tr(activeLang, 'مسار تخزين قاعدة البيانات النشطة', 'Primary Database Storage Path', 'Emplacement de la base de données active')}
                      </label>
                      <button
                        type="button"
                        onClick={() => handleSaveDbDir(defaultDbPath)}
                        tabIndex={dbPath !== defaultDbPath ? 0 : -1}
                        aria-hidden={dbPath === defaultDbPath}
                        className={`office-accent-text text-xs font-bold hover:underline ${
                          dbPath !== defaultDbPath ? '' : 'invisible pointer-events-none'
                        }`}
                      >
                        {tr(activeLang, 'استعادة المسار الافتراضي', 'Reset default', 'Réinitialiser')}
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        type="text"
                        dir="ltr"
                        value={dbPathDraft}
                        onChange={(e) => setDbPathDraft(e.target.value)}
                        placeholder={defaultDbPath}
                        className="office-input min-w-[240px] flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveDbDir()}
                        className="office-accent-bg inline-flex h-[2.65rem] items-center gap-2 rounded-xl px-5 text-sm font-bold"
                      >
                        <Check className="h-4 w-4" />
                        <span>{tr(activeLang, 'حفظ ونقل', 'Save & Move', 'Déplacer')}</span>
                      </button>
                      {desktopMode && (
                        <>
                          <button
                            type="button"
                            onClick={handleBrowseDbDir}
                            className="office-btn h-[2.65rem] rounded-xl px-4 text-sm"
                          >
                            <FolderOpen className="h-4 w-4" />
                            <span>{tr(activeLang, 'استعراض', 'Browse', 'Parcourir')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleOpenDbDir}
                            className="office-btn h-[2.65rem] rounded-xl px-4 text-sm"
                          >
                            <span>{tr(activeLang, 'فتح المجلد', 'Open Folder', 'Ouvrir')}</span>
                          </button>
                        </>
                      )}
                    </div>
                    <div className="mt-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      {tr(
                        activeLang,
                        'عند تغيير المسار يتم نسخ جميع بياناتك تلقائياً بأمان إلى الموقع الجديد وتذكّره في كل تشغيل.',
                        'Changing the path safely migrates your database to the new location and remembers it across restarts.',
                        'Le changement déplace automatiquement votre base de données en toute sécurité et mémorise le chemin.'
                      )}
                    </div>
                  </div>

                  {/* Editable Backup Folder Location */}
                  <div className="mb-5 rounded-xl border border-[var(--office-border)] bg-[var(--office-chrome)] p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <label className="text-sm font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                        {tr(activeLang, 'مكان حفظ النسخ الاحتياطي', 'Backup Folder Location', 'Emplacement des sauvegardes')}
                      </label>
                      <button
                        type="button"
                        onClick={() => handleSaveBackupDir(defaultBackupDir)}
                        tabIndex={backupDir !== defaultBackupDir ? 0 : -1}
                        aria-hidden={backupDir === defaultBackupDir}
                        className={`office-accent-text text-xs font-bold hover:underline ${
                          backupDir !== defaultBackupDir ? '' : 'invisible pointer-events-none'
                        }`}
                      >
                        {tr(activeLang, 'استعادة المسار الافتراضي', 'Reset default', 'Réinitialiser')}
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        type="text"
                        dir="ltr"
                        value={backupDirDraft}
                        onChange={(e) => setBackupDirDraft(e.target.value)}
                        placeholder={defaultBackupDir}
                        className="office-input min-w-[240px] flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveBackupDir()}
                        className="office-accent-bg inline-flex h-[2.65rem] items-center gap-2 rounded-xl px-5 text-sm font-bold"
                      >
                        <Check className="h-4 w-4" />
                        <span>{tr(activeLang, 'حفظ المسار', 'Save Path', 'Enregistrer')}</span>
                      </button>
                      {desktopMode && (
                        <>
                          <button
                            type="button"
                            onClick={handleBrowseBackupDir}
                            className="office-btn h-[2.65rem] rounded-xl px-4 text-sm"
                          >
                            <FolderOpen className="h-4 w-4" />
                            <span>{tr(activeLang, 'استعراض', 'Browse', 'Parcourir')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleOpenBackupDir}
                            className="office-btn h-[2.65rem] rounded-xl px-4 text-sm"
                          >
                            <span>{tr(activeLang, 'فتح المجلد', 'Open Folder', 'Ouvrir')}</span>
                          </button>
                        </>
                      )}
                    </div>

                    {/* Auto-backup toggle */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--office-gridline)] pt-4">
                      <div className="flex items-start gap-2.5">
                        <ShieldCheck className="office-accent-text mt-0.5 h-5 w-5 shrink-0" />
                        <div>
                          <div className="text-sm font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                            {tr(
                              activeLang,
                              'نسخ احتياطي تلقائي فوري عند أي تعديل',
                              'Instant auto-backup on every change',
                              'Sauvegarde automatique instantanée à chaque modification'
                            )}
                          </div>
                          <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                            {tr(
                              activeLang,
                              'يتم حفظ نسخة مباشرة تلقائياً عند كل إضافة أو تعديل أو حذف أو استيراد.',
                              'Saves automatically after every add, edit, delete, or import.',
                              'Enregistre automatiquement après chaque ajout, modification, suppression ou import.'
                            )}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleAutoBackup}
                        className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border px-4 text-sm font-bold transition-all ${
                          autoBackupEnabled
                            ? 'border-[var(--office-accent)] bg-[var(--office-accent-soft)] text-[var(--office-accent-text)]'
                            : 'border-[var(--office-border)] bg-[var(--office-surface)] text-[#64748B]'
                        }`}
                      >
                        <Check className={`h-4 w-4 ${autoBackupEnabled ? 'opacity-100' : 'opacity-25'}`} />
                        <span>
                          {autoBackupEnabled
                            ? tr(activeLang, 'مفعّل', 'Enabled', 'Activé')
                            : tr(activeLang, 'متوقف', 'Paused', 'Désactivé')}
                        </span>
                      </button>
                    </div>

                    {/* Last Auto-Backup info */}
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#475569] dark:text-[#94A3B8]">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <span className="font-bold">
                        {tr(activeLang, 'آخر نسخة احتياطية:', 'Last backup:', 'Dernière sauvegarde :')}
                      </span>
                      {lastBackupAt ? (
                        <>
                          <span dir="ltr" className="font-mono-tabular font-semibold text-[#0F172A] dark:text-white">
                            {lastBackupAt}
                          </span>
                          {lastBackupPath && (
                            <span dir="ltr" className="font-latin truncate max-w-full opacity-80">
                              · {lastBackupPath}
                            </span>
                          )}
                        </>
                      ) : (
                        <span>
                          {tr(
                            activeLang,
                            'لم تُنشأ نسخة تلقائية بعد (تُنشأ فوراً عند أول تعديل).',
                            'No auto-backup yet (runs immediately on next change).',
                            'Aucune sauvegarde automatique encore effectuée.'
                          )}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={handleBackup}
                      className="office-accent-bg inline-flex h-12 items-center gap-2 rounded-xl px-6 text-base font-bold"
                    >
                      <Save className="h-5 w-5" />
                      <span>{tr(activeLang, 'إنشاء نسخة احتياطية', 'Create Backup', 'Créer une sauvegarde')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRestore}
                      className="office-btn h-12 rounded-xl px-6 text-base"
                    >
                      <RotateCcw className="h-5 w-5" />
                      <span>{tr(activeLang, 'استعادة من نسخة', 'Restore Backup', 'Restaurer')}</span>
                    </button>
                  </div>
                </section>

                {/* Password Update Card */}
                <section className="luxury-card p-6 lg:col-span-2">
                  <div className="mb-4 flex items-center gap-2.5">
                    <KeyRound className="office-accent-text h-5 w-5" />
                    <h3 className="text-lg font-bold">
                      {tr(activeLang, 'تحديث كلمة مرور الوصول', 'Update Access Password', 'Mettre à jour le mot de passe')}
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
                      placeholder={tr(activeLang, 'كلمة المرور الحالية', 'Current password', 'Mot de passe actuel')}
                      className="office-input"
                    />
                    <input
                      type="password"
                      dir="ltr"
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      placeholder={tr(activeLang, 'كلمة المرور الجديدة', 'New password', 'Nouveau mot de passe')}
                      className="office-input"
                    />
                    <button
                      type="submit"
                      className="office-accent-bg h-[2.65rem] rounded-xl px-6 text-base font-bold"
                    >
                      {tr(activeLang, 'تحديث كلمة المرور', 'Update Password', 'Mettre à jour')}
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
              <span className="status-dot-pulse h-2 w-2 rounded-full bg-[#16A34A]" />
              {tr(activeLang, 'الحالة: متصل محلياً', 'Status: Local Ready', 'Statut : Local prêt')}
            </span>
            <span className="text-[#CBD5E1] dark:text-[#3E4756]">|</span>
            <span className="font-latin truncate" dir="ltr">
              {tr(activeLang, `المسار: ${dbPath}`, `Path: ${dbPath}`, `Chemin : ${dbPath}`)}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-3 whitespace-nowrap">
            <span className="font-mono-tabular">
              {tr(
                activeLang,
                `عدد السجلات: ${filteredAssets.length}`,
                `Records: ${filteredAssets.length}`,
                `Enregistrements : ${filteredAssets.length}`
              )}
            </span>
            <span className="text-[#CBD5E1] dark:text-[#3E4756]">|</span>
            <span className="font-mono-tabular">
              {tr(
                activeLang,
                `الإصدار: ${versionLabel}`,
                `Version: ${versionLabel}`,
                `Version : ${versionLabel}`
              )}
            </span>
          </div>
        </footer>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`toast-in fixed bottom-14 end-5 z-50 rounded-xl border px-5 py-3 text-base font-bold shadow-lg ${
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
          title={tr(activeLang, 'حذف المستفيد', 'Delete Beneficiary', 'Supprimer le bénéficiaire')}
          message={tr(
            activeLang,
            `هل تريد حذف المستفيد (${deleteBenTarget.name}) من الدليل؟`,
            `Delete beneficiary (${deleteBenTarget.name})?`,
            `Supprimer le bénéficiaire (${deleteBenTarget.name}) ?`
          )}
          confirmLabel={tr(activeLang, 'حذف', 'Delete', 'Supprimer')}
          cancelLabel={tr(activeLang, 'إلغاء', 'Cancel', 'Annuler')}
          danger
          onConfirm={handleConfirmDeleteBeneficiary}
          onCancel={() => setDeleteBenTarget(null)}
        />
      )}

      {deleteSupTarget && (
        <ConfirmDialog
          title={tr(activeLang, 'حذف المزود', 'Delete Supplier', 'Supprimer le fournisseur')}
          message={tr(
            activeLang,
            `هل تريد حذف المزود (${deleteSupTarget.name}) من الدليل؟`,
            `Delete supplier (${deleteSupTarget.name})?`,
            `Supprimer le fournisseur (${deleteSupTarget.name}) ?`
          )}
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
          title={tr(
            activeLang,
            'سجلات مكررة أثناء الاستيراد',
            'Duplicate Records Detected',
            'Doublons détectés lors de l’import'
          )}
          onClose={() => {
            setPendingWebImport(null);
            setPendingDesktopImport(null);
          }}
          maxWidth="max-w-lg"
        >
          <p className="text-base leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
            {tr(
              activeLang,
              `تم العثور على ${
                pendingDesktopImport?.duplicate_serials?.length ??
                pendingWebImport?.duplicateSerials.length ??
                0
              } أرقام تسلسلية موجودة مسبقاً. اختر طريقة المعالجة:`,
              `Found ${
                pendingDesktopImport?.duplicate_serials?.length ??
                pendingWebImport?.duplicateSerials.length ??
                0
              } existing serial numbers. Choose how to proceed:`,
              `${
                pendingDesktopImport?.duplicate_serials?.length ??
                pendingWebImport?.duplicateSerials.length ??
                0
              } numéros de série existants trouvés. Choisissez une action :`
            )}
          </p>
          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => handleApplyPendingImport('skip')}
              className="office-btn h-12 rounded-xl px-6 text-base"
            >
              {tr(activeLang, 'تخطي المكرر', 'Skip duplicates', 'Ignorer doublons')}
            </button>
            <button
              type="button"
              onClick={() => handleApplyPendingImport('update')}
              className="office-accent-bg h-12 rounded-xl px-7 text-base font-bold"
            >
              {tr(activeLang, 'تحديث المكرر', 'Update existing', 'Mettre à jour')}
            </button>
          </div>
        </ModalShell>
      )}

      {importSummary && (
        <ModalShell
          title={tr(activeLang, 'ملخص الاستيراد', 'Import Summary', 'Résumé de l’import')}
          onClose={() => setImportSummary(null)}
          maxWidth="max-w-md"
        >
          <div className="grid grid-cols-2 gap-3.5">
            <div className="rounded-xl border border-[#E6ECF3] bg-[#F8FAFC] p-4 dark:border-[#2C333E] dark:bg-[#1E232B]">
              <div className="text-sm text-[#64748B]">{tr(activeLang, 'مضاف جديد', 'Imported', 'Importés')}</div>
              <div className="font-mono-tabular mt-1 text-2xl font-bold text-[#0F6E3A] dark:text-[#4ADE80]">
                {importSummary.imported}
              </div>
            </div>
            <div className="rounded-xl border border-[#E6ECF3] bg-[#F8FAFC] p-4 dark:border-[#2C333E] dark:bg-[#1E232B]">
              <div className="text-sm text-[#64748B]">{tr(activeLang, 'محدّث', 'Updated', 'Mis à jour')}</div>
              <div className="font-mono-tabular mt-1 text-2xl font-bold text-[#0067C0] dark:text-[#60A5FA]">
                {importSummary.updated}
              </div>
            </div>
            <div className="rounded-xl border border-[#E6ECF3] bg-[#F8FAFC] p-4 dark:border-[#2C333E] dark:bg-[#1E232B]">
              <div className="text-sm text-[#64748B]">{tr(activeLang, 'متخطى', 'Skipped', 'Ignorés')}</div>
              <div className="font-mono-tabular mt-1 text-2xl font-bold">
                {importSummary.skipped}
              </div>
            </div>
            <div className="rounded-xl border border-[#E6ECF3] bg-[#F8FAFC] p-4 dark:border-[#2C333E] dark:bg-[#1E232B]">
              <div className="text-sm text-[#64748B]">{tr(activeLang, 'غير صالح', 'Invalid', 'Invalides')}</div>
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
              {tr(activeLang, 'إغلاق', 'Close', 'Fermer')}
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
