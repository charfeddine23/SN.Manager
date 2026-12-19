import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Database,
  FileDown,
  FileJson,
  FileSpreadsheet,
  FileText,
  History,
  LayoutDashboard,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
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
  Users,
  Wrench,
  X,
} from 'lucide-react';
import AccountSwitcher from './components/AccountSwitcher';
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
} from './components/Modals';
import OnboardingWizard from './components/OnboardingWizard';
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
  MAX_ACCOUNTS,
  MaintenanceLog,
  MultiAccountStore,
  RouteKey,
  SnsiStoreState,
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
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [guestLang, setGuestLang] = useState<Language>('ar');
  const [guestTheme, setGuestTheme] = useState<ThemeMode>('light');
  const [guestPreset, setGuestPreset] = useState<ThemePreset>('fluent_blue');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hasDefaultAdminNotice, setHasDefaultAdminNotice] = useState(false);

  const [route, setRoute] = useState<RouteKey>('assets');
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
  const [deleteTarget, setDeleteTarget] = useState<Asset | null>(null);
  const [deleteBenTarget, setDeleteBenTarget] = useState<Beneficiary | null>(null);
  const [historyData, setHistoryData] = useState<{
    asset: Asset;
    beneficiaryHistory: BeneficiaryHistoryEntry[];
    maintenanceLogs: MaintenanceLog[];
  } | null>(null);
  const [openTicketModal, setOpenTicketModal] = useState(false);
  const [resolveTicketTarget, setResolveTicketTarget] = useState<MaintenanceLog | null>(null);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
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
            setIsFullscreen(Boolean(res.data.is_fullscreen));
            setHasDefaultAdminNotice(Boolean(res.data.has_default_admin_notice));
            const accounts = res.data.accounts.map(dtoToAccountEntry);
            setMultiStore({ accounts, activeAccountId: null });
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

  // Fullscreen toggle helper (PyWebView native OR Browser Fullscreen API)
  const handleToggleFullscreen = useCallback(async () => {
    if (desktopApi) {
      const res = await desktopApi.toggle_fullscreen();
      if (res.ok && res.data) {
        setIsFullscreen(Boolean(res.data.is_fullscreen));
      }
      return;
    }
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen?.();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen denial inside sandboxed iframes
    }
  }, [desktopApi]);

  const applyDesktopWorkspace = useCallback(
    (accountId: string, ws: { assets: Asset[]; beneficiaries: Beneficiary[]; maintenance_logs: MaintenanceLog[] }) => {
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
  const maintenanceLogs = activeEntry?.workspace.maintenanceLogs ?? [];

  const filterOptions = useMemo(() => {
    const bens = Array.from(
      new Set([
        ...beneficiaries.map((b) => b.name),
        ...assets.map((a) => a.beneficiary).filter(Boolean),
      ])
    ).sort();
    const suppliers = Array.from(new Set(assets.map((a) => a.supplier).filter(Boolean))).sort();
    const deviceTypes = Array.from(
      new Set([...DEVICE_TYPES, ...assets.map((a) => a.device_type).filter(Boolean)])
    );
    return { beneficiaries: bens, suppliers, deviceTypes };
  }, [assets, beneficiaries]);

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

  // Global keyboard shortcuts (Excel navigation + F11/Esc + Ctrl+F)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault();
        handleToggleFullscreen();
        return;
      }
      if (e.key === 'Escape') {
        if (assetModal.open) {
          setAssetModal({ open: false, editing: null });
          return;
        }
        if (beneficiaryModal.open) {
          setBeneficiaryModal({ open: false, editing: null });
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
        if (isFullscreen && desktopApi) {
          desktopApi.set_fullscreen(false).then(() => setIsFullscreen(false));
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
        assetModal.open ||
        beneficiaryModal.open ||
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
    deleteTarget,
    deleteBenTarget,
    historyData,
    openTicketModal,
    resolveTicketTarget,
    editProfileOpen,
    isFullscreen,
    desktopApi,
    handleToggleFullscreen,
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

  // Auth Handlers
  const handleUnlockAccount = async (accountId: string, password: string): Promise<string | null> => {
    if (desktopApi) {
      const res = await desktopApi.unlock_account(accountId, password);
      if (!res.ok || !res.data) {
        return res.error || (isAr ? 'فشل تسجيل الدخول.' : 'Sign-in failed.');
      }
      setHasDefaultAdminNotice(Boolean(res.data.has_default_admin_notice));
      const dto = res.data.account;
      setMultiStore((prev) => ({
        activeAccountId: dto.id,
        accounts: prev.accounts.map((a) =>
          a.profile.id === dto.id
            ? {
                profile: dtoToAccountEntry(dto).profile,
                workspace: {
                  ...createEmptyWorkspace(dto.language, dto.theme, dto.preset),
                  assets: res.data!.workspace.assets,
                  beneficiaries: res.data!.workspace.beneficiaries,
                  maintenanceLogs: res.data!.workspace.maintenance_logs,
                },
              }
            : a
        ),
      }));
      setRoute('assets');
      return null;
    }
    setMultiStore((prev) => ({ ...prev, activeAccountId: accountId }));
    setRoute('assets');
    return null;
  };

  const handleLockSession = async () => {
    if (desktopApi) {
      await desktopApi.lock_session();
    }
    setMultiStore((prev) => ({ ...prev, activeAccountId: null }));
    setSelectedAssetId(null);
  };

  const handleCreateAccount = async (payload: {
    userAccount: UserAccount;
    plainPassword: string;
    language: Language;
    theme: ThemeMode;
  }): Promise<string | null> => {
    if (desktopApi) {
      const res = await desktopApi.create_account({
        firstName: payload.userAccount.firstName,
        lastName: payload.userAccount.lastName,
        username: payload.userAccount.username,
        password: payload.plainPassword,
        role: payload.userAccount.role,
        avatarUrl: payload.userAccount.avatarUrl,
        language: payload.language,
        theme: payload.theme,
        preset: guestPreset,
      });
      if (!res.ok || !res.data) {
        return res.error || (isAr ? 'تعذر إنشاء الحساب.' : 'Failed to create account.');
      }
      const created = res.data.account;
      const entries = res.data.accounts.map(dtoToAccountEntry);
      setMultiStore({
        accounts: entries.map((e) =>
          e.profile.id === created.id
            ? {
                ...e,
                workspace: {
                  ...createEmptyWorkspace(created.language, created.theme, created.preset),
                  assets: res.data!.workspace.assets,
                  beneficiaries: res.data!.workspace.beneficiaries,
                  maintenanceLogs: res.data!.workspace.maintenance_logs,
                },
              }
            : e
        ),
        activeAccountId: created.id,
      });
      setCreatingAccount(false);
      setRoute('assets');
      return null;
    }

    const entry: AccountEntry = {
      profile: payload.userAccount,
      workspace: createEmptyWorkspace(payload.language, payload.theme, guestPreset),
    };
    setMultiStore((prev) => ({
      accounts: [...prev.accounts, entry].slice(0, MAX_ACCOUNTS),
      activeAccountId: entry.profile.id,
    }));
    setCreatingAccount(false);
    setRoute('assets');
    return null;
  };

  const handleDeleteAccount = async (accountId: string) => {
    if (desktopApi) {
      const res = await desktopApi.delete_account(accountId);
      if (res.ok && res.data) {
        setHasDefaultAdminNotice(Boolean(res.data.has_default_admin_notice));
        setMultiStore({
          accounts: res.data.accounts.map(dtoToAccountEntry),
          activeAccountId: null,
        });
      }
      return;
    }
    setMultiStore((prev) => ({
      accounts: prev.accounts.filter((a) => a.profile.id !== accountId),
      activeAccountId: prev.activeAccountId === accountId ? null : prev.activeAccountId,
    }));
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
          nextBenHistoryId: nextHistId,
          beneficiaries: nextBen,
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
        nextBenHistoryId: nextHistId,
        beneficiaries: nextBen,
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
      setHasDefaultAdminNotice(Boolean(res.data?.has_default_admin_notice));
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

  if (!bootReady) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F3F3F3] text-base font-medium text-[#605E5C] dark:bg-[#1F1F1F] dark:text-[#B0B0B0]">
        {isAr ? 'جاري تشغيل المنظومة...' : 'Starting SNSI Manager...'}
      </div>
    );
  }

  // First-run onboarding or creating new account
  if (creatingAccount || multiStore.accounts.length === 0) {
    return (
      <OnboardingWizard
        initialLanguage={activeLang}
        initialTheme={activeTheme}
        preset={activePreset}
        desktopMode={desktopMode}
        existingUsernames={multiStore.accounts.map((a) => a.profile.username)}
        canCancel={multiStore.accounts.length > 0}
        onCancel={() => setCreatingAccount(false)}
        onLanguagePreview={setGuestLang}
        onThemePreview={setGuestTheme}
        onComplete={handleCreateAccount}
      />
    );
  }

  // Mandatory login screen on every launch
  if (!activeEntry) {
    return (
      <AccountSwitcher
        accounts={multiStore.accounts}
        language={activeLang}
        theme={activeTheme}
        preset={activePreset}
        dbPath={dbPath}
        version={versionLabel}
        desktopMode={desktopMode}
        hasDefaultAdminNotice={hasDefaultAdminNotice}
        onToggleLanguage={handleToggleLanguage}
        onToggleTheme={handleToggleTheme}
        onUnlockAccount={handleUnlockAccount}
        onStartCreateAccount={() => setCreatingAccount(true)}
        onDeleteAccount={handleDeleteAccount}
      />
    );
  }

  const navTabs: { key: RouteKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'assets', label: isAr ? 'العتاد' : 'Assets', icon: Table2 },
    { key: 'dashboard', label: isAr ? 'الملخص' : 'Summary', icon: LayoutDashboard },
    { key: 'beneficiaries', label: isAr ? 'المستفيدون' : 'Beneficiaries', icon: Users },
    { key: 'maintenance', label: isAr ? 'الصيانة' : 'Maintenance', icon: Wrench },
    { key: 'settings', label: isAr ? 'الإعدادات' : 'Settings', icon: Settings },
  ];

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

  const filteredMaintenance = maintenanceLogs.filter((m) =>
    maintFilter ? m.status === maintFilter : true
  );

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#F3F3F3] text-[#1F1F1F] dark:bg-[#1F1F1F] dark:text-[#F3F3F3]">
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

      {/* Office Top Title + Navigation Tabs Bar */}
      <header className="no-print flex h-14 shrink-0 items-center justify-between border-b border-[#D9D9D9] bg-[#F3F3F3] px-4 dark:border-[#3D3D3D] dark:bg-[#2B2B2B]">
        <div className="flex min-w-0 items-center gap-5">
          {/* App Title */}
          <div className="flex shrink-0 items-center gap-2.5">
            <span className="office-accent-bg inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-sm font-bold">
              S
            </span>
            <span className="font-latin text-sm font-bold tracking-wide">SNSI Manager</span>
          </div>

          {/* Office Tabs */}
          <nav className="flex h-14 items-center gap-1 overflow-x-auto">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const active = route === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setRoute(tab.key)}
                  className={`relative flex h-14 shrink-0 items-center gap-2 whitespace-nowrap px-4 text-sm transition-colors ${
                    active
                      ? 'font-bold text-[#1F1F1F] dark:text-[#FFFFFF]'
                      : 'font-medium text-[#605E5C] hover:bg-black/5 hover:text-[#1F1F1F] dark:text-[#B0B0B0] dark:hover:bg-white/5 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{tab.label}</span>
                  {active && (
                    <span
                      className="absolute inset-x-2 bottom-0 h-[3px]"
                      style={{ backgroundColor: 'var(--office-accent)' }}
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right Window / Profile Actions */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleLanguage}
            className="office-btn text-sm"
            title={isAr ? 'تبديل اللغة' : 'Switch language'}
          >
            <span className="font-latin">{isAr ? 'EN' : 'AR'}</span>
          </button>
          <button
            type="button"
            onClick={handleToggleTheme}
            className="office-btn w-10 px-0"
            title={isAr ? 'تبديل المظهر' : 'Toggle theme'}
          >
            {activeTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="office-btn w-10 px-0"
            title={isAr ? 'ملء الشاشة (F11)' : 'Fullscreen (F11)'}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <span className="mx-1.5 h-5 w-px bg-[#D9D9D9] dark:bg-[#444444]" />
          <button
            type="button"
            onClick={() => setEditProfileOpen(true)}
            className="office-btn gap-2 px-2"
            title={isAr ? 'تعديل الملف الشخصي' : 'Edit profile'}
          >
            <AvatarBadge
              avatarUrl={activeEntry.profile.avatarUrl}
              firstName={activeEntry.profile.firstName}
              lastName={activeEntry.profile.lastName}
              size="sm"
            />
            <span className="hidden max-w-[140px] truncate text-sm font-semibold md:inline">
              {activeEntry.profile.firstName}
            </span>
          </button>
          <button
            type="button"
            onClick={handleLockSession}
            className="office-btn w-10 px-0 text-[#605E5C] hover:text-[#C50F1F] dark:text-[#B0B0B0]"
            title={isAr ? 'قفل الجلسة' : 'Lock session'}
          >
            <Lock className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#FFFFFF] dark:bg-[#252525]">
        {/* ================= ASSETS WORKSHEET (DEFAULT EXCEL VIEW) ================= */}
        {route === 'assets' && (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Single-Row Office Command Bar / Ribbon */}
            <div className="no-print flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[#D9D9D9] bg-[#F8F9FA] px-3 py-2 dark:border-[#3D3D3D] dark:bg-[#2B2B2B]">
              <button
                type="button"
                onClick={() => setAssetModal({ open: true, editing: null })}
                className="office-accent-bg inline-flex h-[2.25rem] shrink-0 items-center gap-2 rounded-[4px] px-3.5 text-sm font-semibold whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span>{isAr ? 'إضافة' : 'Add'}</span>
              </button>
              <button
                type="button"
                disabled={!selectedAsset}
                onClick={() => selectedAsset && setAssetModal({ open: true, editing: selectedAsset })}
                className="office-btn"
              >
                <Pencil className="h-4 w-4" />
                <span>{isAr ? 'تعديل' : 'Edit'}</span>
              </button>
              <button
                type="button"
                disabled={!selectedAsset}
                onClick={() => selectedAsset && setDeleteTarget(selectedAsset)}
                className="office-btn text-[#C50F1F] dark:text-[#F1707B]"
              >
                <Trash2 className="h-4 w-4" />
                <span>{isAr ? 'حذف' : 'Delete'}</span>
              </button>
              <button
                type="button"
                disabled={!selectedAsset}
                onClick={() => selectedAsset && handleViewHistory(selectedAsset)}
                className="office-btn"
              >
                <History className="h-4 w-4" />
                <span>{isAr ? 'السجل' : 'History'}</span>
              </button>

              <span className="mx-1.5 h-6 w-px bg-[#D9D9D9] dark:bg-[#444444]" />

              <button type="button" onClick={handleTriggerImportJson} className="office-btn">
                <FileJson className="h-4 w-4 text-[#0078D4]" />
                <span>{isAr ? 'استيراد JSON' : 'Import JSON'}</span>
              </button>
              <button type="button" onClick={handleExportExcel} className="office-btn">
                <FileSpreadsheet className="h-4 w-4 text-[#107C41]" />
                <span>{isAr ? 'تصدير Excel' : 'Excel'}</span>
              </button>
              <button type="button" onClick={handleExportCsv} className="office-btn">
                <FileDown className="h-4 w-4" />
                <span>{isAr ? 'تصدير CSV' : 'CSV'}</span>
              </button>
              <button type="button" onClick={handleExportPdf} className="office-btn">
                <FileText className="h-4 w-4 text-[#C50F1F]" />
                <span>PDF</span>
              </button>
              <button type="button" onClick={handlePrintA4} className="office-btn">
                <Printer className="h-4 w-4" />
                <span>{isAr ? 'طباعة A4' : 'Print A4'}</span>
              </button>

              <span className="mx-1.5 h-6 w-px bg-[#D9D9D9] dark:bg-[#444444]" />

              <button type="button" onClick={handleBackup} className="office-btn">
                <Save className="h-4 w-4" />
                <span>{isAr ? 'نسخ احتياطي' : 'Backup'}</span>
              </button>
              <button type="button" onClick={handleRestore} className="office-btn">
                <RotateCcw className="h-4 w-4" />
                <span>{isAr ? 'استعادة' : 'Restore'}</span>
              </button>
            </div>

            {/* Filter / Formula Bar */}
            <div className="no-print flex shrink-0 flex-wrap items-center gap-2.5 border-b border-[#D9D9D9] bg-[#FFFFFF] px-3 py-2 dark:border-[#3D3D3D] dark:bg-[#252525]">
              <div className="relative min-w-[260px] flex-1 max-w-xl">
                <Search className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-[#605E5C] dark:text-[#B0B0B0]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isAr
                      ? 'بحث فوري (Ctrl+F) في الرقم التسلسلي، التعيين، المستفيد، C12...'
                      : 'Quick search (Ctrl+F) serial, designation, beneficiary, C12...'
                  }
                  className="office-input w-full ps-9 pe-8 text-sm"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute top-1/2 end-2.5 -translate-y-1/2 text-[#605E5C] hover:text-[#1F1F1F]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <select
                value={deviceTypeFilter}
                onChange={(e) => setDeviceTypeFilter(e.target.value)}
                className="office-input text-sm"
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
                className="office-input text-sm"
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
                className="office-input text-sm"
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
                className="office-input text-sm"
              >
                <option value="">{isAr ? 'كل المزودين' : 'All Suppliers'}</option>
                {filterOptions.suppliers.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              {(searchQuery || statusFilter || deviceTypeFilter || beneficiaryFilter || supplierFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('');
                    setDeviceTypeFilter('');
                    setBeneficiaryFilter('');
                    setSupplierFilter('');
                  }}
                  className="office-btn office-accent-text text-sm font-semibold"
                >
                  {isAr ? 'مسح الفلاتر' : 'Clear'}
                </button>
              )}
            </div>

            {/* Excel-Grade Data Grid */}
            <div className="min-h-0 flex-1 overflow-auto bg-[#FFFFFF] dark:bg-[#252525]">
              <table className="excel-grid">
                <thead>
                  <tr>
                    {columns.map((col) => {
                      const activeSort = sortKey === col.key;
                      return (
                        <th
                          key={col.key}
                          onClick={() => toggleSort(col.key)}
                          className={`cursor-pointer px-3.5 py-2.5 hover:bg-[#EAEAEA] dark:hover:bg-[#333333] ${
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
                                <ArrowUp className="h-3.5 w-3.5 opacity-75" />
                              ) : (
                                <ArrowDown className="h-3.5 w-3.5 opacity-75" />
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
                      <td
                        colSpan={9}
                        className="py-16 text-center text-sm text-[#605E5C] dark:text-[#B0B0B0]"
                      >
                        <div className="flex flex-col items-center gap-3.5">
                          <span>
                            {assets.length === 0
                              ? isAr
                                ? 'لا توجد سجلات عتاد بعد. ابدأ بإضافة جهاز جديد أو استيراد ملف JSON.'
                                : 'No assets yet. Click Add or Import JSON to get started.'
                              : isAr
                                ? 'لا توجد نتائج مطابقة للبحث أو التصفية الحالية.'
                                : 'No records match your current search or filters.'}
                          </span>
                          {assets.length === 0 && (
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => setAssetModal({ open: true, editing: null })}
                                className="office-accent-bg inline-flex h-10 items-center gap-2 rounded-[4px] px-5 text-sm font-semibold"
                              >
                                <Plus className="h-4 w-4" />
                                <span>{isAr ? 'إضافة أول جهاز' : 'Add First Asset'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleTriggerImportJson}
                                className="h-10 rounded-[4px] border border-[#D9D9D9] bg-[#F8F9FA] px-5 text-sm font-medium text-[#1F1F1F] hover:bg-[#EFEFEF] dark:border-[#3D3D3D] dark:bg-[#2B2B2B] dark:text-[#F3F3F3]"
                              >
                                {isAr ? 'استيراد JSON' : 'Import JSON'}
                              </button>
                            </div>
                          )}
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
                          onDoubleClick={() => setAssetModal({ open: true, editing: a })}
                          className={`cursor-pointer ${selected ? 'excel-row-selected' : ''}`}
                        >
                          <td className="font-mono-tabular w-20 px-2.5 py-2.5 text-center text-[#605E5C] dark:text-[#B0B0B0]">
                            {a.id}
                          </td>
                          <td
                            dir="ltr"
                            className="font-latin px-3.5 py-2.5 text-start font-medium whitespace-nowrap"
                          >
                            {a.serial_number}
                          </td>
                          <td
                            className={`px-3.5 py-2.5 text-start ${
                              hasArabic(a.designation) ? '' : 'font-latin'
                            }`}
                          >
                            {a.designation}
                          </td>
                          <td className="px-3.5 py-2.5 text-center whitespace-nowrap">
                            {a.device_type || DEFAULT_DEVICE_TYPE}
                          </td>
                          <td className="px-3.5 py-2.5 text-start">{a.beneficiary || '—'}</td>
                          <td className="px-3.5 py-2.5 text-start">{a.supplier || '—'}</td>
                          <td className="px-3.5 py-2.5 text-center whitespace-nowrap">
                            <span className="inline-flex items-center gap-2 text-sm">
                              <span
                                className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[a.status] ?? 'bg-neutral-400'}`}
                              />
                              <span>{formatStatus(a.status, activeLang)}</span>
                            </span>
                          </td>
                          <td
                            dir="ltr"
                            className="font-mono-tabular px-3.5 py-2.5 text-center whitespace-nowrap"
                          >
                            {a.receipt_date || '—'}
                          </td>
                          <td
                            dir="ltr"
                            className="font-mono-tabular px-3.5 py-2.5 text-center whitespace-nowrap"
                          >
                            {a.c12_voucher_no || '—'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= DASHBOARD SUMMARY ================= */}
        {route === 'dashboard' && (
          <div className="office-fade-in min-h-0 flex-1 overflow-auto p-6">
            <h2 className="mb-5 text-lg font-bold">
              {isAr ? 'ملخص حالة العتاد المعلوماتي' : 'Inventory Summary'}
            </h2>

            {/* Flat Excel-style KPI row */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                { label: isAr ? 'إجمالي العتاد' : 'Total Assets', value: kpis.total, color: 'var(--office-accent)' },
                { label: isAr ? 'قيد الاستغلال' : 'Assigned', value: kpis.assigned, color: '#0078D4' },
                { label: isAr ? 'في المخزن' : 'In Stock', value: kpis.inStock, color: '#107C41' },
                { label: isAr ? 'قيد الصيانة' : 'In Maintenance', value: kpis.maint, color: '#D83B01' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="border border-[#D9D9D9] bg-[#FFFFFF] px-5 py-4 dark:border-[#3D3D3D] dark:bg-[#2B2B2B]"
                  style={{ borderTop: `3px solid ${stat.color}` }}
                >
                  <div className="text-sm text-[#605E5C] dark:text-[#B0B0B0]">{stat.label}</div>
                  <div className="font-mono-tabular mt-1.5 text-3xl font-bold">{stat.value}</div>
                </div>
              ))}
            </div>

            <div className="mt-7 grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div>
                <h3 className="mb-2.5 text-sm font-semibold text-[#605E5C] dark:text-[#B0B0B0]">
                  {isAr ? 'التوزيع حسب صنف الجهاز' : 'Breakdown by Device Type'}
                </h3>
                <div className="overflow-x-auto border border-[#D9D9D9] dark:border-[#3D3D3D]">
                  <table className="excel-grid">
                    <thead>
                      <tr>
                        <th className="px-3.5 py-2.5 text-start">{isAr ? 'صنف الجهاز' : 'Device Type'}</th>
                        <th className="px-3.5 py-2.5 text-center">{isAr ? 'العدد' : 'Count'}</th>
                        <th className="px-3.5 py-2.5 text-center">{isAr ? 'النسبة' : 'Share'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categoryCounts.map(([dt, count]) => (
                        <tr key={dt}>
                          <td className="px-3.5 py-2.5">{dt}</td>
                          <td className="font-mono-tabular px-3.5 py-2.5 text-center font-semibold">
                            {count}
                          </td>
                          <td className="font-mono-tabular px-3.5 py-2.5 text-center text-[#605E5C] dark:text-[#B0B0B0]">
                            {kpis.total > 0 ? `${Math.round((count / kpis.total) * 100)}%` : '0%'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h3 className="mb-2.5 text-sm font-semibold text-[#605E5C] dark:text-[#B0B0B0]">
                  {isAr ? 'ملخص قاعدة البيانات' : 'Database Overview'}
                </h3>
                <div className="border border-[#D9D9D9] bg-[#F8F9FA] dark:border-[#3D3D3D] dark:bg-[#2B2B2B]">
                  <table className="excel-grid">
                    <tbody>
                      <tr>
                        <td className="px-3.5 py-2.5 font-semibold">{isAr ? 'عدد المستفيدين' : 'Beneficiaries'}</td>
                        <td className="font-mono-tabular px-3.5 py-2.5 text-center">{beneficiaries.length}</td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2.5 font-semibold">{isAr ? 'تذاكر الصيانة المفتوحة' : 'Open Maintenance'}</td>
                        <td className="font-mono-tabular px-3.5 py-2.5 text-center">
                          {maintenanceLogs.filter((m) => m.status === 'مفتوح').length}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2.5 font-semibold">{isAr ? 'خارج الخدمة' : 'Retired Assets'}</td>
                        <td className="font-mono-tabular px-3.5 py-2.5 text-center">{kpis.retired}</td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2.5 font-semibold">{isAr ? 'وضع التشغيل' : 'Runtime Mode'}</td>
                        <td className="px-3.5 py-2.5 text-center">
                          {desktopMode
                            ? isAr
                              ? 'SQLite محلي (Desktop)'
                              : 'Local SQLite (Desktop)'
                            : isAr
                              ? 'معاينة ويب'
                              : 'Web Preview'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= BENEFICIARIES ================= */}
        {route === 'beneficiaries' && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-[#D9D9D9] bg-[#F8F9FA] px-3 py-2 dark:border-[#3D3D3D] dark:bg-[#2B2B2B]">
              <button
                type="button"
                onClick={() => setBeneficiaryModal({ open: true, editing: null })}
                className="office-accent-bg inline-flex h-[2.25rem] items-center gap-2 rounded-[4px] px-3.5 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" />
                <span>{isAr ? 'إضافة مستفيد' : 'Add Beneficiary'}</span>
              </button>
              <div className="relative w-80 max-w-full">
                <Search className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-[#605E5C]" />
                <input
                  type="text"
                  value={benSearch}
                  onChange={(e) => setBenSearch(e.target.value)}
                  placeholder={isAr ? 'بحث في المستفيدين...' : 'Search beneficiaries...'}
                  className="office-input w-full ps-9 text-sm"
                />
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto">
              <table className="excel-grid">
                <thead>
                  <tr>
                    <th className="w-20 px-3.5 py-2.5 text-center">{isAr ? 'الرقم' : 'ID'}</th>
                    <th className="px-3.5 py-2.5 text-start">{isAr ? 'الاسم الكامل' : 'Name'}</th>
                    <th className="px-3.5 py-2.5 text-start">{isAr ? 'القسم / المصلحة' : 'Department'}</th>
                    <th className="px-3.5 py-2.5 text-center">{isAr ? 'الهاتف' : 'Phone'}</th>
                    <th className="px-3.5 py-2.5 text-center">{isAr ? 'عدد الأجهزة' : 'Assets'}</th>
                    <th className="px-3.5 py-2.5 text-start">{isAr ? 'ملاحظات' : 'Notes'}</th>
                    <th className="w-32 px-3.5 py-2.5 text-center">{isAr ? 'إجراءات' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBeneficiaries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-sm text-[#605E5C]">
                        {isAr ? 'لا يوجد مستفيدون مسجلون.' : 'No beneficiaries recorded.'}
                      </td>
                    </tr>
                  ) : (
                    filteredBeneficiaries.map((b) => {
                      const count =
                        typeof b.asset_count === 'number'
                          ? b.asset_count
                          : assets.filter((a) => a.beneficiary === b.name).length;
                      return (
                        <tr key={b.id}>
                          <td className="font-mono-tabular px-3.5 py-2.5 text-center">{b.id}</td>
                          <td className="px-3.5 py-2.5 font-medium">{b.name}</td>
                          <td className="px-3.5 py-2.5">{b.department || '—'}</td>
                          <td dir="ltr" className="font-mono-tabular px-3.5 py-2.5 text-center">
                            {b.phone || '—'}
                          </td>
                          <td className="font-mono-tabular px-3.5 py-2.5 text-center">{count}</td>
                          <td className="px-3.5 py-2.5">{b.notes || '—'}</td>
                          <td className="px-2.5 py-1.5 text-center">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setBeneficiaryModal({ open: true, editing: b })}
                                className="office-btn h-9 w-9 px-0"
                                title={isAr ? 'تعديل' : 'Edit'}
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteBenTarget(b)}
                                className="office-btn h-9 w-9 px-0 text-[#C50F1F]"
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
        )}

        {/* ================= MAINTENANCE ================= */}
        {route === 'maintenance' && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-[#D9D9D9] bg-[#F8F9FA] px-3 py-2 dark:border-[#3D3D3D] dark:bg-[#2B2B2B]">
              <button
                type="button"
                disabled={assets.length === 0}
                onClick={() => setOpenTicketModal(true)}
                className="office-accent-bg inline-flex h-[2.25rem] items-center gap-2 rounded-[4px] px-3.5 text-sm font-semibold disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>{isAr ? 'فتح تذكرة صيانة' : 'Open Ticket'}</span>
              </button>
              <select
                value={maintFilter}
                onChange={(e) => setMaintFilter(e.target.value as '' | 'مفتوح' | 'منجز')}
                className="office-input text-sm"
              >
                <option value="">{isAr ? 'كل التذاكر' : 'All Tickets'}</option>
                <option value="مفتوح">{isAr ? 'مفتوحة' : 'Open'}</option>
                <option value="منجز">{isAr ? 'منجزة' : 'Resolved'}</option>
              </select>
            </div>

            <div className="min-h-0 flex-1 overflow-auto">
              <table className="excel-grid">
                <thead>
                  <tr>
                    <th className="w-20 px-3.5 py-2.5 text-center">#</th>
                    <th className="px-3.5 py-2.5 text-start">{isAr ? 'الرقم التسلسلي' : 'Serial'}</th>
                    <th className="px-3.5 py-2.5 text-center">{isAr ? 'التاريخ' : 'Date'}</th>
                    <th className="px-3.5 py-2.5 text-start">{isAr ? 'وصف العطل' : 'Issue'}</th>
                    <th className="px-3.5 py-2.5 text-start">{isAr ? 'الإجراء' : 'Action'}</th>
                    <th className="px-3.5 py-2.5 text-center">{isAr ? 'التكلفة' : 'Cost'}</th>
                    <th className="px-3.5 py-2.5 text-center">{isAr ? 'الحالة' : 'Status'}</th>
                    <th className="w-32 px-3.5 py-2.5 text-center">{isAr ? 'إجراء' : 'Resolve'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMaintenance.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-sm text-[#605E5C]">
                        {isAr ? 'لا توجد تذاكر صيانة.' : 'No maintenance tickets.'}
                      </td>
                    </tr>
                  ) : (
                    filteredMaintenance.map((m) => {
                      const assetRef = assets.find((a) => a.id === m.asset_id);
                      const serial = m.serial_number || assetRef?.serial_number || `#${m.asset_id}`;
                      return (
                        <tr key={m.id}>
                          <td className="font-mono-tabular px-3.5 py-2.5 text-center">{m.id}</td>
                          <td dir="ltr" className="font-latin px-3.5 py-2.5 text-start font-medium">
                            {serial}
                          </td>
                          <td dir="ltr" className="font-mono-tabular px-3.5 py-2.5 text-center">
                            {m.issue_date}
                          </td>
                          <td className="px-3.5 py-2.5">{m.description}</td>
                          <td className="px-3.5 py-2.5">{m.action_taken || '—'}</td>
                          <td className="font-mono-tabular px-3.5 py-2.5 text-center">
                            {Number(m.cost || 0).toFixed(2)}
                          </td>
                          <td className="px-3.5 py-2.5 text-center">
                            <span
                              className={`text-sm font-semibold ${
                                m.status === 'مفتوح' ? 'text-[#D83B01]' : 'text-[#107C41]'
                              }`}
                            >
                              {m.status}
                            </span>
                          </td>
                          <td className="px-2.5 py-1.5 text-center">
                            {m.status === 'مفتوح' ? (
                              <button
                                type="button"
                                onClick={() => setResolveTicketTarget(m)}
                                className="office-accent-text inline-flex h-9 items-center gap-1.5 text-sm font-semibold hover:underline"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                <span>{isAr ? 'إنجاز' : 'Done'}</span>
                              </button>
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
        )}

        {/* ================= SETTINGS ================= */}
        {route === 'settings' && (
          <div className="office-fade-in min-h-0 flex-1 overflow-auto p-6">
            <div className="max-w-3xl space-y-6">
              <section className="border border-[#D9D9D9] bg-[#FFFFFF] p-5 dark:border-[#3D3D3D] dark:bg-[#2B2B2B]">
                <h3 className="mb-3.5 text-base font-semibold">{isAr ? 'المظهر واللغة' : 'Appearance & Language'}</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-sm text-[#605E5C] dark:text-[#B0B0B0]">
                      {isAr ? 'اللغة' : 'Language'}
                    </label>
                    <select
                      value={activeLang}
                      onChange={(e) => {
                        const target = e.target.value === 'en' ? 'en' : 'ar';
                        if (target !== activeLang) handleToggleLanguage();
                      }}
                      className="office-input w-full"
                    >
                      <option value="ar">العربية (RTL)</option>
                      <option value="en">English (LTR)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm text-[#605E5C] dark:text-[#B0B0B0]">
                      {isAr ? 'الوضع' : 'Theme Mode'}
                    </label>
                    <select
                      value={activeTheme}
                      onChange={(e) => {
                        const target = e.target.value === 'dark' ? 'dark' : 'light';
                        if (target !== activeTheme) handleToggleTheme();
                      }}
                      className="office-input w-full"
                    >
                      <option value="light">{isAr ? 'فاتح (Office Light)' : 'Light (Office)'}</option>
                      <option value="dark">{isAr ? 'رمادي داكن (Excel Dark)' : 'Dark Gray (Excel)'}</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm text-[#605E5C] dark:text-[#B0B0B0]">
                      {isAr ? 'اللون الرئيسي' : 'Accent Color'}
                    </label>
                    <select
                      value={activePreset}
                      onChange={(e) =>
                        handleSetPreset(
                          e.target.value === 'excel_green' ? 'excel_green' : 'fluent_blue'
                        )
                      }
                      className="office-input w-full"
                    >
                      <option value="fluent_blue">{isAr ? 'أزرق Microsoft (#0078D4)' : 'Microsoft Blue'}</option>
                      <option value="excel_green">{isAr ? 'أخضر Excel (#107C41)' : 'Excel Green'}</option>
                    </select>
                  </div>
                </div>
              </section>

              <section className="border border-[#D9D9D9] bg-[#FFFFFF] p-5 dark:border-[#3D3D3D] dark:bg-[#2B2B2B]">
                <h3 className="mb-3.5 text-base font-semibold">{isAr ? 'تغيير كلمة المرور' : 'Change Password'}</h3>
                <form onSubmit={handleChangePassword} className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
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
                  <button type="submit" className="office-accent-bg h-[2.35rem] rounded-[4px] px-5 text-sm font-semibold">
                    {isAr ? 'تحديث' : 'Update'}
                  </button>
                </form>
                {pwMsg && (
                  <p
                    className={`mt-2.5 text-sm ${
                      pwMsg.kind === 'ok' ? 'text-[#107C41]' : 'text-[#C50F1F]'
                    }`}
                  >
                    {pwMsg.text}
                  </p>
                )}
              </section>

              <section className="border border-[#D9D9D9] bg-[#FFFFFF] p-5 dark:border-[#3D3D3D] dark:bg-[#2B2B2B]">
                <div className="mb-2.5 flex items-center gap-2 text-base font-semibold">
                  <Database className="h-5 w-5 office-accent-text" />
                  <span>{isAr ? 'قاعدة البيانات والنسخ الاحتياطي' : 'Database & Backup'}</span>
                </div>
                <p className="font-latin mb-4 text-sm text-[#605E5C] dark:text-[#B0B0B0]" dir="ltr">
                  {dbPath}
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={handleBackup}
                    className="h-10 rounded-[4px] border border-[#D9D9D9] bg-[#F8F9FA] px-5 text-sm font-medium hover:bg-[#EFEFEF] dark:border-[#3D3D3D] dark:bg-[#252525]"
                  >
                    {isAr ? 'إنشاء نسخة احتياطية' : 'Create Backup'}
                  </button>
                  <button
                    type="button"
                    onClick={handleRestore}
                    className="h-10 rounded-[4px] border border-[#D9D9D9] bg-[#F8F9FA] px-5 text-sm font-medium hover:bg-[#EFEFEF] dark:border-[#3D3D3D] dark:bg-[#252525]"
                  >
                    {isAr ? 'استعادة من نسخة' : 'Restore Backup'}
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}
      </main>

      {/* Office Status Bar */}
      <footer className="no-print flex h-9 shrink-0 items-center justify-between border-t border-[#D9D9D9] bg-[#F3F3F3] px-4 text-xs text-[#605E5C] dark:border-[#3D3D3D] dark:bg-[#2B2B2B] dark:text-[#B0B0B0]">
        <div className="flex min-w-0 items-center gap-3.5 whitespace-nowrap">
          <span className="inline-flex items-center gap-2 font-medium text-[#1F1F1F] dark:text-[#E5E5E5]">
            <span className="h-2 w-2 rounded-full bg-[#107C41]" />
            {isAr ? 'الحالة: متصل محلياً' : 'Status: Local Ready'}
          </span>
          <span className="text-[#C8C8C8] dark:text-[#4A4A4A]">|</span>
          <span className="font-latin truncate" dir="ltr">
            {isAr ? `المسار: ${dbPath}` : `Path: ${dbPath}`}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-3.5 whitespace-nowrap">
          <span className="font-mono-tabular">
            {isAr
              ? `عدد السجلات: ${filteredAssets.length}`
              : `Records: ${filteredAssets.length}`}
          </span>
          <span className="text-[#C8C8C8] dark:text-[#4A4A4A]">|</span>
          <span className="font-mono-tabular">
            {isAr ? `الإصدار: ${versionLabel}` : `Version: ${versionLabel}`}
          </span>
        </div>
      </footer>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-12 end-4 z-50 border px-4 py-2.5 text-sm font-medium shadow-sm ${
            toast.kind === 'err'
              ? 'border-[#E5B4B8] bg-[#FDF3F4] text-[#C50F1F] dark:border-[#6E2A30] dark:bg-[#3A1E21] dark:text-[#F1707B]'
              : 'border-[#B7DFC7] bg-[#F1F8F4] text-[#0B5A2F] dark:border-[#245A3B] dark:bg-[#1E3327] dark:text-[#6CC48E]'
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
          deviceTypeOptions={filterOptions.deviceTypes}
          onQuickAddBeneficiary={handleQuickAddBeneficiary}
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
          <p className="text-sm leading-relaxed text-[#605E5C] dark:text-[#B0B0B0]">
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
          <div className="mt-5 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => handleApplyPendingImport('skip')}
              className="h-10 rounded-[4px] border border-[#D9D9D9] px-5 text-sm font-medium dark:border-[#3D3D3D]"
            >
              {isAr ? 'تخطي المكرر' : 'Skip duplicates'}
            </button>
            <button
              type="button"
              onClick={() => handleApplyPendingImport('update')}
              className="office-accent-bg h-10 rounded-[4px] px-5 text-sm font-semibold"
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
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="border border-[#E5E5E5] p-3.5 dark:border-[#3D3D3D]">
              <div className="text-[#605E5C]">{isAr ? 'مضاف جديد' : 'Imported'}</div>
              <div className="font-mono-tabular text-xl font-bold text-[#107C41]">
                {importSummary.imported}
              </div>
            </div>
            <div className="border border-[#E5E5E5] p-3.5 dark:border-[#3D3D3D]">
              <div className="text-[#605E5C]">{isAr ? 'محدّث' : 'Updated'}</div>
              <div className="font-mono-tabular text-xl font-bold text-[#0078D4]">
                {importSummary.updated}
              </div>
            </div>
            <div className="border border-[#E5E5E5] p-3.5 dark:border-[#3D3D3D]">
              <div className="text-[#605E5C]">{isAr ? 'متخطى' : 'Skipped'}</div>
              <div className="font-mono-tabular text-xl font-bold">{importSummary.skipped}</div>
            </div>
            <div className="border border-[#E5E5E5] p-3.5 dark:border-[#3D3D3D]">
              <div className="text-[#605E5C]">{isAr ? 'غير صالح' : 'Invalid'}</div>
              <div className="font-mono-tabular text-xl font-bold text-[#C50F1F]">
                {importSummary.invalid}
              </div>
            </div>
          </div>
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => setImportSummary(null)}
              className="office-accent-bg h-10 rounded-[4px] px-6 text-sm font-semibold"
            >
              {isAr ? 'إغلاق' : 'Close'}
            </button>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
