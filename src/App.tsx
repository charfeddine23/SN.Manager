import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Cpu,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  History,
  Laptop,
  LayoutDashboard,
  LogOut,
  Monitor,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Printer,
  Router,
  Search,
  Server,
  Settings as SettingsIcon,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import AccountSwitcher from './components/AccountSwitcher';
import { AVATAR_GRADIENTS, AVATAR_PRESET_KEYS, AvatarBadge } from './components/AvatarBadge';
import OnboardingWizard from './components/OnboardingWizard';
import {
  analyzeJsonImport,
  applyJsonImport,
  compressAvatarFile,
  createEmptyWorkspace,
  downloadAssetsCsv,
  downloadAssetsExcel,
  downloadAssetsPdf,
  downloadDatabaseBackup,
  loadMultiStore,
  ParsedJsonImport,
  saveMultiStore,
} from './storage';
import {
  ASSET_STATUSES,
  Asset,
  AssetStatus,
  Beneficiary,
  BeneficiaryHistoryEntry,
  formatStatus,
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
} from './types';

const UI_TEXT: Record<Language, Record<string, string>> = {
  ar: {
    appName: 'SNSI Manager',
    navDashboard: 'لوحة القيادة',
    navAssets: 'سجل العتاد',
    navBeneficiaries: 'المستفيدون',
    navMaintenance: 'الصيانة',
    navSettings: 'الإعدادات',
    kpiTotal: 'إجمالي العتاد',
    kpiAssigned: 'قيد الاستغلال',
    kpiInStock: 'في المخزن',
    kpiMaintenance: 'قيد الصيانة',
    searchDash: 'بحث فوري بالرقم التسلسلي أو رقم سند ال C12...',
    searchSerial: 'بحث بالرقم التسلسلي...',
    searchC12: 'رقم سند ال C12...',
    searchBeneficiaries: 'بحث باسم المستفيد أو القسم...',
    all: 'الكل',
    clearFilters: 'مسح الفلاتر',
    addAsset: 'إضافة عتاد',
    editAsset: 'تعديل العتاد',
    deleteAsset: 'حذف',
    deviceHistory: 'سجل الجهاز',
    addBeneficiary: 'إضافة مستفيد',
    editBeneficiary: 'تعديل المستفيد',
    importJson: 'استيراد JSON',
    exportPdf: 'تحميل PDF (A4)',
    printA4: 'طباعة A4 عرضي',
    exportExcel: 'تصدير Excel',
    exportCsv: 'تصدير CSV',
    newTicket: 'فتح تذكرة صيانة',
    resolveTicket: 'تسوية التذكرة',
    backupDb: 'نسخ احتياطي للقاعدة',
    colId: 'الرقم',
    colSerial: 'الرقم التسلسلي',
    colDesignation: 'التعيين',
    colBeneficiary: 'المستفيد',
    colSupplier: 'المزود',
    colStatus: 'الحالة',
    colReceiptDate: 'تاريخ الاستلام',
    colC12: 'رقم سند ال C12',
    colDepartment: 'القسم / المصلحة',
    colPhone: 'الهاتف / التواصل',
    colNotes: 'ملاحظات',
    colAssetCount: 'عدد العتاد',
    colActions: 'إجراءات',
    recentAssets: 'أحدث السجلات',
    emptyAssets: 'لا توجد سجلات عتاد حالياً. أضف أول عتاد أو استورد ملف JSON.',
    emptyBeneficiaries: 'لا يوجد مستفيدون مسجلون حالياً. أضف مستفيداً جديداً من هنا.',
    emptyMaint: 'لا توجد تذاكر صيانة مسجلة بعد.',
    save: 'حفظ',
    cancel: 'إلغاء',
    appearance: 'المظهر واللغة',
    themeLabel: 'الوضع البصري',
    themeDark: 'الوضع الداكن',
    themeLight: 'الوضع الفاتح المريح',
    presetLabel: 'باقة الألوان',
    presetEmerald: 'زمردي',
    presetSapphire: 'ياقوتي',
    presetGraphite: 'كربوني',
    langLabel: 'لغة الواجهة والاتجاه',
    motionLabel: 'إيقاع التنفس الهادئ (Breathing UI)',
    motionHint: 'توهج ناعم ومستمر بدورة 7 ثوانٍ على البطاقات الرئيسية',
    dbTitle: 'التخزين المحلي ونسخة Windows (.exe)',
    dbHint: 'البيانات محفوظة محلياً في المتصفح وتبدأ فارغة تماماً بدون أي بيانات وهمية.',
    winHint: 'ملفات تطبيق سطح المكتب بـ Python + CustomTkinter + SQLite3 موجودة في المشروع وجاهزة للبناء عبر PyInstaller و GitHub Actions.',
  },
  en: {
    appName: 'SNSI Manager',
    navDashboard: 'Dashboard',
    navAssets: 'Assets Registry',
    navBeneficiaries: 'Beneficiaries',
    navMaintenance: 'Maintenance',
    navSettings: 'Settings',
    kpiTotal: 'Total Assets',
    kpiAssigned: 'Assigned',
    kpiInStock: 'In Stock',
    kpiMaintenance: 'Maintenance',
    searchDash: 'Instant search by Serial Number or C12 Voucher...',
    searchSerial: 'Search Serial Number...',
    searchC12: 'C12 Voucher No...',
    searchBeneficiaries: 'Search beneficiary or department...',
    all: 'All',
    clearFilters: 'Clear Filters',
    addAsset: 'Add Asset',
    editAsset: 'Edit Asset',
    deleteAsset: 'Delete',
    deviceHistory: 'Device History',
    addBeneficiary: 'Add Beneficiary',
    editBeneficiary: 'Edit Beneficiary',
    importJson: 'Import JSON',
    exportPdf: 'Download PDF (A4)',
    printA4: 'Print A4 Landscape',
    exportExcel: 'Export Excel',
    exportCsv: 'Export CSV',
    newTicket: 'Open Maintenance Ticket',
    resolveTicket: 'Resolve Ticket',
    backupDb: 'Backup Database',
    colId: 'ID',
    colSerial: 'Serial Number',
    colDesignation: 'Designation',
    colBeneficiary: 'Beneficiary',
    colSupplier: 'Supplier',
    colStatus: 'Status',
    colReceiptDate: 'Receipt Date',
    colC12: 'C12 Voucher No',
    colDepartment: 'Department',
    colPhone: 'Phone / Contact',
    colNotes: 'Notes',
    colAssetCount: 'Assets Count',
    colActions: 'Actions',
    recentAssets: 'Recent Assets',
    emptyAssets: 'No asset records yet. Add your first asset or import a JSON file.',
    emptyBeneficiaries: 'No beneficiaries registered yet. Add a beneficiary to get started.',
    emptyMaint: 'No maintenance tickets logged yet.',
    save: 'Save',
    cancel: 'Cancel',
    appearance: 'Appearance & Localization',
    themeLabel: 'Color Theme',
    themeDark: 'Dark Mode',
    themeLight: 'Low-Glare Light',
    presetLabel: 'Color Preset',
    presetEmerald: 'Emerald',
    presetSapphire: 'Sapphire',
    presetGraphite: 'Graphite',
    langLabel: 'Language & Direction',
    motionLabel: 'Gentle Breathing Rhythm (7s Cycle)',
    motionHint: 'Subtle continuous sine-wave glow on primary KPI cards',
    dbTitle: 'Local Storage & Windows (.exe) Build',
    dbHint: 'Records are persisted locally with zero sample rows on first launch.',
    winHint: 'The Python + CustomTkinter + SQLite3 desktop source and GitHub Actions workflow are included in this workspace for PyInstaller EXE releases.',
  },
};

const PRESET_BTN_CLASSES: Record<ThemePreset, string> = {
  emerald: 'bg-teal-600 text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400',
  sapphire: 'bg-sky-600 text-white hover:bg-sky-500 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400',
  graphite: 'bg-amber-600 text-white hover:bg-amber-500 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400',
};

const PRESET_TEXT_CLASSES: Record<ThemePreset, string> = {
  emerald: 'text-teal-600 dark:text-teal-400',
  sapphire: 'text-sky-600 dark:text-sky-400',
  graphite: 'text-amber-600 dark:text-amber-400',
};

const STATUS_TEXT_COLOR: Record<AssetStatus, string> = {
  'في المخزن': 'text-emerald-600 dark:text-emerald-400',
  'قيد الاستغلال': 'text-sky-600 dark:text-sky-400',
  'قيد الصيانة': 'text-amber-600 dark:text-amber-400',
  'خارج الخدمة': 'text-rose-600 dark:text-rose-400',
};

const STATUS_BORDER_GLOW: Record<AssetStatus, string> = {
  'في المخزن': 'border-s-4 border-s-emerald-500',
  'قيد الاستغلال': 'border-s-4 border-s-sky-500',
  'قيد الصيانة': 'border-s-4 border-s-amber-500',
  'خارج الخدمة': 'border-s-4 border-s-rose-500',
};

export default function App() {
  const [multiStore, setMultiStore] = useState<MultiAccountStore>(() => loadMultiStore());
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [guestLang, setGuestLang] = useState<Language>('ar');
  const [guestTheme, setGuestTheme] = useState<ThemeMode>('dark');
  const [route, setRoute] = useState<RouteKey>('dashboard');
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'err' } | null>(null);

  const activeAccount = useMemo(
    () => multiStore.accounts.find((a) => a.profile.id === multiStore.activeAccountId) ?? null,
    [multiStore]
  );

  const store: SnsiStoreState = useMemo(
    () => activeAccount?.workspace ?? createEmptyWorkspace(guestLang, guestTheme),
    [activeAccount, guestLang, guestTheme]
  );

  const setStore = (updater: React.SetStateAction<SnsiStoreState>) => {
    setMultiStore((prev) => {
      if (!prev.activeAccountId) return prev;
      return {
        ...prev,
        accounts: prev.accounts.map((entry) => {
          if (entry.profile.id !== prev.activeAccountId) return entry;
          const nextWorkspace =
            typeof updater === 'function' ? updater(entry.workspace) : updater;
          return { ...entry, workspace: nextWorkspace };
        }),
      };
    });
  };

  // Dashboard instant search
  const [dashQuery, setDashQuery] = useState('');

  // Assets filters (Beneficiary, Status, Designation, Supplier, Serial, C12)
  const [serialFilter, setSerialFilter] = useState('');
  const [c12Filter, setC12Filter] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [beneficiaryFilter, setBeneficiaryFilter] = useState('');
  const [designationFilter, setDesignationFilter] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');

  // Beneficiaries search
  const [benSearch, setBenSearch] = useState('');

  // Maintenance filter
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
  const [historyAsset, setHistoryAsset] = useState<Asset | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Asset | null>(null);
  const [deleteBenTarget, setDeleteBenTarget] = useState<Beneficiary | null>(null);
  const [pendingImport, setPendingImport] = useState<ParsedJsonImport | null>(null);
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);
  const [openTicketModal, setOpenTicketModal] = useState(false);
  const [resolveTicketTarget, setResolveTicketTarget] = useState<MaintenanceLog | null>(null);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const lang = store.settings.language;
  const theme = store.settings.theme;
  const preset = store.settings.preset ?? 'emerald';
  const breathing = store.settings.breathingEnabled;
  const t = UI_TEXT[lang];
  const activeBtnClass = PRESET_BTN_CLASSES[preset];
  const activeTextClass = PRESET_TEXT_CLASSES[preset];

  useEffect(() => {
    saveMultiStore(multiStore);
  }, [multiStore]);

  useEffect(() => {
    const html = document.documentElement;
    html.lang = lang;
    html.dir = lang === 'ar' ? 'rtl' : 'ltr';
    html.dataset.preset = preset;
    if (theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
  }, [lang, theme, preset]);

  const notify = (msg: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 3500);
  };

  const kpis = useMemo(() => {
    let assigned = 0;
    let inStock = 0;
    let maintenance = 0;
    for (const a of store.assets) {
      if (a.status === 'قيد الاستغلال') assigned += 1;
      else if (a.status === 'في المخزن') inStock += 1;
      else if (a.status === 'قيد الصيانة') maintenance += 1;
    }
    return {
      total: store.assets.length,
      assigned,
      inStock,
      maintenance,
    };
  }, [store.assets]);

  const beneficiaryNames = useMemo(() => {
    const set = new Set<string>();
    for (const b of store.beneficiaries) {
      if (b.name.trim()) set.add(b.name.trim());
    }
    for (const a of store.assets) {
      if (a.beneficiary.trim()) set.add(a.beneficiary.trim());
    }
    return Array.from(set).sort();
  }, [store.beneficiaries, store.assets]);

  const designations = useMemo(() => {
    const set = new Set(store.assets.map((a) => a.designation.trim()).filter(Boolean));
    return Array.from(set).sort();
  }, [store.assets]);

  const suppliers = useMemo(() => {
    const set = new Set(store.assets.map((a) => a.supplier.trim()).filter(Boolean));
    return Array.from(set).sort();
  }, [store.assets]);

  const filteredBeneficiaries = useMemo(() => {
    const q = benSearch.trim().toLowerCase();
    const sorted = [...store.beneficiaries].sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return sorted;
    return sorted.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.department.toLowerCase().includes(q) ||
        b.phone.toLowerCase().includes(q)
    );
  }, [store.beneficiaries, benSearch]);

  const assetCountByBeneficiary = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of store.assets) {
      const name = a.beneficiary.trim();
      if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return counts;
  }, [store.assets]);

  const dashboardAssets = useMemo(() => {
    const q = dashQuery.trim().toLowerCase();
    if (!q) return store.assets.slice(0, 20);
    return store.assets.filter(
      (a) =>
        a.serial_number.toLowerCase().includes(q) ||
        a.c12_voucher_no.toLowerCase().includes(q) ||
        a.designation.toLowerCase().includes(q) ||
        a.beneficiary.toLowerCase().includes(q)
    );
  }, [store.assets, dashQuery]);

  const filteredAssets = useMemo(() => {
    return store.assets.filter((a) => {
      if (
        serialFilter.trim() &&
        !a.serial_number.toLowerCase().includes(serialFilter.trim().toLowerCase())
      ) {
        return false;
      }
      if (
        c12Filter.trim() &&
        !a.c12_voucher_no.toLowerCase().includes(c12Filter.trim().toLowerCase())
      ) {
        return false;
      }
      if (statusFilter && a.status !== statusFilter) return false;
      if (beneficiaryFilter && a.beneficiary !== beneficiaryFilter) return false;
      if (designationFilter && a.designation !== designationFilter) return false;
      if (supplierFilter && a.supplier !== supplierFilter) return false;
      return true;
    });
  }, [
    store.assets,
    serialFilter,
    c12Filter,
    statusFilter,
    beneficiaryFilter,
    designationFilter,
    supplierFilter,
  ]);

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (statusFilter) parts.push(`${t.colStatus}: ${formatStatus(statusFilter as AssetStatus, lang)}`);
    if (beneficiaryFilter) parts.push(`${t.colBeneficiary}: ${beneficiaryFilter}`);
    if (designationFilter) parts.push(`${t.colDesignation}: ${designationFilter}`);
    if (supplierFilter) parts.push(`${t.colSupplier}: ${supplierFilter}`);
    if (serialFilter.trim()) parts.push(`${t.colSerial}: ${serialFilter.trim()}`);
    if (c12Filter.trim()) parts.push(`${t.colC12}: ${c12Filter.trim()}`);
    return parts.join(' | ');
  }, [
    statusFilter,
    beneficiaryFilter,
    designationFilter,
    supplierFilter,
    serialFilter,
    c12Filter,
    lang,
    t,
  ]);

  const assetById = useMemo(() => {
    return new Map(store.assets.map((a) => [a.id, a]));
  }, [store.assets]);

  const filteredMaint = useMemo(() => {
    const list = maintFilter
      ? store.maintenanceLogs.filter((m) => m.status === maintFilter)
      : store.maintenanceLogs;
    return [...list].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'مفتوح' ? -1 : 1;
      return b.id - a.id;
    });
  }, [store.maintenanceLogs, maintFilter]);

  const handleQuickAddBeneficiary = (name: string): void => {
    const clean = name.trim();
    if (!clean) return;
    setStore((prev) => {
      if (prev.beneficiaries.some((b) => b.name.trim().toLowerCase() === clean.toLowerCase())) {
        return prev;
      }
      const created: Beneficiary = {
        id: prev.nextBeneficiaryId,
        name: clean,
        department: '',
        phone: '',
        notes: '',
      };
      return {
        ...prev,
        nextBeneficiaryId: prev.nextBeneficiaryId + 1,
        beneficiaries: [...prev.beneficiaries, created],
      };
    });
    notify(lang === 'ar' ? `تمت إضافة المستفيد: ${clean}` : `Beneficiary added: ${clean}`);
  };

  const handleSaveBeneficiary = (
    payload: Omit<Beneficiary, 'id'>,
    editingId: number | null
  ) => {
    const dup = store.beneficiaries.find(
      (b) =>
        b.name.trim().toLowerCase() === payload.name.trim().toLowerCase() &&
        b.id !== editingId
    );
    if (dup) {
      throw new Error(
        lang === 'ar' ? 'اسم المستفيد موجود مسبقاً.' : 'Beneficiary name already exists.'
      );
    }

    setStore((prev) => {
      if (editingId !== null) {
        const oldBen = prev.beneficiaries.find((b) => b.id === editingId);
        const oldName = oldBen?.name ?? '';
        const newName = payload.name.trim();
        const renamed = oldName && oldName !== newName;
        return {
          ...prev,
          beneficiaries: prev.beneficiaries.map((b) =>
            b.id === editingId ? { id: editingId, ...payload } : b
          ),
          assets: renamed
            ? prev.assets.map((a) =>
                a.beneficiary === oldName ? { ...a, beneficiary: newName } : a
              )
            : prev.assets,
          beneficiaryHistory: renamed
            ? prev.beneficiaryHistory.map((h) =>
                h.beneficiary_name === oldName ? { ...h, beneficiary_name: newName } : h
              )
            : prev.beneficiaryHistory,
        };
      }
      return {
        ...prev,
        nextBeneficiaryId: prev.nextBeneficiaryId + 1,
        beneficiaries: [...prev.beneficiaries, { id: prev.nextBeneficiaryId, ...payload }],
      };
    });
    setBeneficiaryModal({ open: false, editing: null });
    notify(
      editingId !== null
        ? lang === 'ar'
          ? 'تم تحديث بيانات المستفيد'
          : 'Beneficiary updated'
        : lang === 'ar'
          ? 'تمت إضافة المستفيد بنجاح'
          : 'Beneficiary added'
    );
  };

  const handleDeleteBeneficiary = (ben: Beneficiary) => {
    setStore((prev) => ({
      ...prev,
      beneficiaries: prev.beneficiaries.filter((b) => b.id !== ben.id),
    }));
    setDeleteBenTarget(null);
    notify(lang === 'ar' ? 'تم حذف المستفيد' : 'Beneficiary deleted');
  };

  const handleSaveAsset = (payload: Omit<Asset, 'id'>, editingId: number | null) => {
    const duplicate = store.assets.find(
      (a) => a.serial_number === payload.serial_number && a.id !== editingId
    );
    if (duplicate) {
      throw new Error(
        lang === 'ar'
          ? 'الرقم التسلسلي موجود مسبقاً.'
          : 'Serial Number already exists.'
      );
    }

    const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const benClean = payload.beneficiary.trim();

    setStore((prev) => {
      let nextBeneficiaries = prev.beneficiaries;
      let nextBeneficiaryId = prev.nextBeneficiaryId;
      if (
        benClean &&
        !prev.beneficiaries.some((b) => b.name.trim().toLowerCase() === benClean.toLowerCase())
      ) {
        nextBeneficiaries = [
          ...prev.beneficiaries,
          { id: nextBeneficiaryId++, name: benClean, department: '', phone: '', notes: '' },
        ];
      }

      if (editingId !== null) {
        const prevAsset = prev.assets.find((a) => a.id === editingId);
        const oldBen = prevAsset?.beneficiary.trim() ?? '';
        let nextBenHistory = prev.beneficiaryHistory;
        let nextBenHistoryId = prev.nextBenHistoryId;

        if (oldBen !== benClean) {
          nextBenHistory = nextBenHistory.map((h) =>
            h.asset_id === editingId && !h.unassigned_at
              ? { ...h, unassigned_at: nowStr }
              : h
          );
          if (benClean) {
            nextBenHistory = [
              {
                id: nextBenHistoryId++,
                asset_id: editingId,
                beneficiary_name: benClean,
                assigned_at: nowStr,
                unassigned_at: '',
              },
              ...nextBenHistory,
            ];
          }
        }

        return {
          ...prev,
          nextBeneficiaryId,
          nextBenHistoryId,
          beneficiaries: nextBeneficiaries,
          beneficiaryHistory: nextBenHistory,
          assets: prev.assets.map((a) =>
            a.id === editingId ? { id: editingId, ...payload } : a
          ),
        };
      }

      const newId = prev.nextAssetId;
      const newHist: BeneficiaryHistoryEntry[] = benClean
        ? [
            {
              id: prev.nextBenHistoryId,
              asset_id: newId,
              beneficiary_name: benClean,
              assigned_at: payload.receipt_date || nowStr,
              unassigned_at: '',
            },
            ...prev.beneficiaryHistory,
          ]
        : prev.beneficiaryHistory;

      return {
        ...prev,
        nextAssetId: newId + 1,
        nextBeneficiaryId,
        nextBenHistoryId: benClean ? prev.nextBenHistoryId + 1 : prev.nextBenHistoryId,
        beneficiaries: nextBeneficiaries,
        beneficiaryHistory: newHist,
        assets: [{ id: newId, ...payload }, ...prev.assets],
      };
    });

    notify(
      editingId !== null
        ? lang === 'ar'
          ? 'تم تحديث بيانات العتاد'
          : 'Asset updated'
        : lang === 'ar'
          ? 'تمت إضافة العتاد بنجاح'
          : 'Asset added'
    );
    setAssetModal({ open: false, editing: null });
  };

  const handleDeleteAsset = (asset: Asset) => {
    setStore((prev) => {
      const nextPrevMap = { ...prev.previousStatusMap };
      delete nextPrevMap[asset.id];
      return {
        ...prev,
        assets: prev.assets.filter((a) => a.id !== asset.id),
        maintenanceLogs: prev.maintenanceLogs.filter((m) => m.asset_id !== asset.id),
        beneficiaryHistory: prev.beneficiaryHistory.filter((h) => h.asset_id !== asset.id),
        previousStatusMap: nextPrevMap,
      };
    });
    setDeleteTarget(null);
    notify(lang === 'ar' ? 'تم حذف السجل' : 'Asset deleted');
  };

  const handleJsonSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const analysis = analyzeJsonImport(text, store.assets);
      if (analysis.duplicateSerials.length > 0) {
        setPendingImport(analysis);
      } else {
        const { nextStore, summary } = applyJsonImport(store, analysis, 'skip');
        setStore(nextStore);
        setImportSummary(summary);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Invalid JSON file', 'err');
    }
  };

  const resolveDuplicateImport = (policy: 'skip' | 'update') => {
    if (!pendingImport) return;
    const { nextStore, summary } = applyJsonImport(store, pendingImport, policy);
    setStore(nextStore);
    setPendingImport(null);
    setImportSummary(summary);
  };

  const handleOpenTicket = (
    assetId: number,
    issueDate: string,
    description: string,
    actionTaken: string,
    cost: number
  ) => {
    setStore((prev) => {
      const target = prev.assets.find((a) => a.id === assetId);
      if (!target) return prev;

      const nextPrevMap = { ...prev.previousStatusMap };
      if (target.status !== 'قيد الصيانة') {
        nextPrevMap[assetId] = target.status;
      }

      const newLog: MaintenanceLog = {
        id: prev.nextMaintenanceId,
        asset_id: assetId,
        issue_date: issueDate,
        resolved_date: '',
        description,
        action_taken: actionTaken,
        status: 'مفتوح',
        cost,
      };

      return {
        ...prev,
        nextMaintenanceId: prev.nextMaintenanceId + 1,
        previousStatusMap: nextPrevMap,
        maintenanceLogs: [newLog, ...prev.maintenanceLogs],
        assets: prev.assets.map((a) =>
          a.id === assetId ? { ...a, status: 'قيد الصيانة' } : a
        ),
      };
    });
    setOpenTicketModal(false);
    notify(
      lang === 'ar'
        ? 'تم فتح التذكرة وتحويل حالة العتاد إلى قيد الصيانة'
        : 'Ticket opened and asset set to Maintenance'
    );
  };

  const handleResolveTicket = (ticket: MaintenanceLog, actionTaken: string, cost: number) => {
    const resolvedToday = new Date().toISOString().slice(0, 10);
    setStore((prev) => {
      const updatedLogs = prev.maintenanceLogs.map((m) =>
        m.id === ticket.id
          ? {
              ...m,
              action_taken: actionTaken,
              cost,
              status: 'منجز' as const,
              resolved_date: resolvedToday,
            }
          : m
      );
      const stillOpen = updatedLogs.some(
        (m) => m.asset_id === ticket.asset_id && m.status === 'مفتوح'
      );

      let nextAssets = prev.assets;
      const nextPrevMap = { ...prev.previousStatusMap };

      if (!stillOpen) {
        const target = prev.assets.find((a) => a.id === ticket.asset_id);
        const restoredStatus: AssetStatus =
          nextPrevMap[ticket.asset_id] ??
          (target?.beneficiary.trim() ? 'قيد الاستغلال' : 'في المخزن');
        delete nextPrevMap[ticket.asset_id];
        nextAssets = prev.assets.map((a) =>
          a.id === ticket.asset_id ? { ...a, status: restoredStatus } : a
        );
      }

      return {
        ...prev,
        maintenanceLogs: updatedLogs,
        assets: nextAssets,
        previousStatusMap: nextPrevMap,
      };
    });
    setResolveTicketTarget(null);
    notify(
      lang === 'ar'
        ? 'تم إغلاق التذكرة واستعادة حالة العتاد'
        : 'Ticket resolved and asset status restored'
    );
  };

  const handleDownloadPdf = () => {
    if (filteredAssets.length === 0) {
      notify(lang === 'ar' ? 'لا توجد بيانات لتصديرها' : 'No records to export', 'err');
      return;
    }
    downloadAssetsPdf(filteredAssets, lang, activeFilterSummary);
    notify(
      lang === 'ar'
        ? 'تم تحميل القائمة بصيغة PDF (A4 عرضي)'
        : 'Downloaded A4 Landscape PDF'
    );
  };

  const handlePrintA4 = () => {
    if (filteredAssets.length === 0) {
      notify(lang === 'ar' ? 'لا توجد بيانات للطباعة' : 'No records to print', 'err');
      return;
    }
    window.print();
  };

  const breathClass = breathing ? 'snsi-breathing' : 'snsi-breathing-paused';

  const navItems: { key: RouteKey; label: string; icon: React.ReactNode }[] = [
    { key: 'dashboard', label: t.navDashboard, icon: <LayoutDashboard className="h-4 w-4 shrink-0" /> },
    { key: 'assets', label: t.navAssets, icon: <Package className="h-4 w-4 shrink-0" /> },
    { key: 'beneficiaries', label: t.navBeneficiaries, icon: <Users className="h-4 w-4 shrink-0" /> },
    { key: 'maintenance', label: t.navMaintenance, icon: <Wrench className="h-4 w-4 shrink-0" /> },
    { key: 'settings', label: t.navSettings, icon: <SettingsIcon className="h-4 w-4 shrink-0" /> },
  ];

  const printAssetsList = route === 'dashboard' ? dashboardAssets : filteredAssets;

  const resetViewFilters = () => {
    setDashQuery('');
    setSerialFilter('');
    setC12Filter('');
    setStatusFilter('');
    setBeneficiaryFilter('');
    setDesignationFilter('');
    setSupplierFilter('');
    setBenSearch('');
    setMaintFilter('');
    setRoute('dashboard');
  };

  if (multiStore.accounts.length === 0 || creatingAccount) {
    return (
      <OnboardingWizard
        initialLanguage={guestLang}
        initialTheme={guestTheme}
        preset={preset}
        existingUsernames={multiStore.accounts.map((a) => a.profile.username)}
        canCancel={multiStore.accounts.length > 0}
        onCancel={() => setCreatingAccount(false)}
        onLanguagePreview={(nextLang) => setGuestLang(nextLang)}
        onThemePreview={(nextTheme) => setGuestTheme(nextTheme)}
        onComplete={({ userAccount, language: nextLang, theme: nextTheme }) => {
          const newWorkspace = createEmptyWorkspace(nextLang, nextTheme);
          setMultiStore((prev) => {
            if (prev.accounts.length >= MAX_ACCOUNTS) return prev;
            return {
              accounts: [...prev.accounts, { profile: userAccount, workspace: newWorkspace }],
              activeAccountId: userAccount.id,
            };
          });
          setCreatingAccount(false);
          resetViewFilters();
          notify(
            nextLang === 'ar'
              ? `مرحباً ${userAccount.firstName} ${userAccount.lastName}! تم إنشاء حسابك بنجاح`
              : `Welcome, ${userAccount.firstName} ${userAccount.lastName}! Account created`
          );
        }}
      />
    );
  }

  if (!activeAccount) {
    return (
      <AccountSwitcher
        accounts={multiStore.accounts}
        language={guestLang}
        theme={guestTheme}
        preset={preset}
        onToggleLanguage={() => setGuestLang((l) => (l === 'ar' ? 'en' : 'ar'))}
        onToggleTheme={() => setGuestTheme((m) => (m === 'dark' ? 'light' : 'dark'))}
        onUnlockAccount={(accountId) => {
          setMultiStore((prev) => ({ ...prev, activeAccountId: accountId }));
          resetViewFilters();
        }}
        onStartCreateAccount={() => setCreatingAccount(true)}
        onDeleteAccount={(accountId) => {
          setMultiStore((prev) => ({
            accounts: prev.accounts.filter((a) => a.profile.id !== accountId),
            activeAccountId: prev.activeAccountId === accountId ? null : prev.activeAccountId,
          }));
        }}
      />
    );
  }

  return (
    <>
      <div
        className={`relative flex min-h-[100dvh] flex-col overflow-x-hidden bg-slate-50 text-slate-900 md:flex-row print:hidden dark:bg-[#0B111B] dark:text-slate-100 ${
          breathing ? '' : 'snsi-breathing-paused'
        }`}
      >
        {/* Ambient Aurora Glow Layer */}
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
          <div
            className="snsi-aurora absolute -top-28 -start-24 h-80 w-80 rounded-full blur-3xl"
            style={{ background: 'radial-gradient(circle, var(--snsi-aura-1), transparent 70%)' }}
          />
          <div
            className="snsi-aurora absolute -bottom-32 -end-24 h-96 w-96 rounded-full blur-3xl"
            style={{
              background: 'radial-gradient(circle, var(--snsi-aura-2), transparent 70%)',
              animationDelay: '4s',
            }}
          />
        </div>

        {/* Hidden file input for JSON import */}
        <input
          ref={jsonInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleJsonSelected}
        />

        {/* Desktop & Tablet Sidebar (icon-rail on tablets or when collapsed, full rail on laptops/4K) */}
        <aside
          className={`relative z-10 hidden shrink-0 flex-col justify-between border-e border-slate-200/80 bg-white/75 p-3 backdrop-blur-md transition-all duration-300 md:flex lg:p-4 dark:border-slate-800/80 dark:bg-[#0F1726]/85 ${
            sidebarCollapsed ? 'w-[4.75rem]' : 'w-[4.75rem] lg:w-64 xl:w-72'
          }`}
        >
          <div>
            <div className={`mb-5 flex items-center gap-2 pt-1 ${sidebarCollapsed ? 'justify-center px-0' : 'justify-center lg:justify-between lg:px-2'}`}>
              <div className={sidebarCollapsed ? 'hidden' : 'hidden lg:block min-w-0'}>
                <div className="truncate text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                  {t.appName}
                </div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  <span>{lang === 'ar' ? 'إدارة عتاد تقنية المعلومات' : 'IT Asset Suite'}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono-tabular">v1.0.0</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSidebarCollapsed((c) => !c)}
                title={lang === 'ar' ? 'تغيير حجم القائمة' : 'Toggle Sidebar'}
                aria-label={lang === 'ar' ? 'تغيير حجم القائمة' : 'Toggle Sidebar'}
                className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 lg:inline-flex dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
              </button>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/15 text-xs font-extrabold text-teal-600 lg:hidden dark:text-teal-400">
                S
              </div>
            </div>

            <nav className="space-y-1.5">
              {navItems.map((item) => {
                const active = route === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    title={item.label}
                    onClick={() => setRoute(item.key)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold whitespace-nowrap transition-all duration-200 ${
                      sidebarCollapsed ? 'justify-center' : 'justify-center lg:justify-start'
                    } ${
                      active
                        ? `${activeBtnClass} shadow-sm`
                        : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    {item.icon}
                    <span className={sidebarCollapsed ? 'hidden' : 'hidden lg:inline'}>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="border-t border-slate-200/80 pt-3 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
            <div className={`mb-2 flex items-center gap-2 border-b border-slate-200/60 pb-3 dark:border-slate-800/60 ${sidebarCollapsed ? 'flex-col justify-center' : 'flex-col justify-center lg:flex-row lg:justify-between lg:px-1'}`}>
              <button
                type="button"
                title={`${activeAccount.profile.firstName} ${activeAccount.profile.lastName}`}
                onClick={() => setEditProfileOpen(true)}
                className="flex min-w-0 items-center gap-2.5 text-start hover:opacity-85 lg:flex-1"
              >
                <AvatarBadge
                  avatarUrl={activeAccount.profile.avatarUrl}
                  firstName={activeAccount.profile.firstName}
                  lastName={activeAccount.profile.lastName}
                  size="sm"
                />
                <div className={sidebarCollapsed ? 'hidden' : 'hidden min-w-0 lg:block'}>
                  <div className="truncate font-bold text-slate-800 dark:text-slate-100">
                    {activeAccount.profile.firstName} {activeAccount.profile.lastName}
                  </div>
                  <div className="truncate font-mono-tabular text-[11px] text-slate-500">
                    @{activeAccount.profile.username}
                  </div>
                </div>
              </button>
              <button
                type="button"
                title={lang === 'ar' ? 'تبديل الحساب' : 'Switch Account'}
                aria-label={lang === 'ar' ? 'تبديل الحساب' : 'Switch Account'}
                onClick={() =>
                  setMultiStore((prev) => ({ ...prev, activeAccountId: null }))
                }
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
            <div className={sidebarCollapsed ? 'hidden' : 'hidden px-1 lg:block'}>
              <div className="font-medium text-slate-700 dark:text-slate-300">
                {lang === 'ar' ? 'حسابات مفعّلة' : 'Active Profiles'}:{' '}
                <span className="font-mono-tabular font-bold">
                  {multiStore.accounts.length}/{MAX_ACCOUNTS}
                </span>
              </div>
              <div className="mt-1 font-mono-tabular text-[11px] text-slate-500">
                {store.assets.length} {lang === 'ar' ? 'سجل' : 'assets'} ·{' '}
                {store.beneficiaries.length} {lang === 'ar' ? 'مستفيد' : 'beneficiaries'}
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="relative z-10 flex min-w-0 flex-1 flex-col">
          {/* Top Bar (compact, non-sticky on mobile to preserve screen real estate) */}
          <header className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-white/80 px-3 py-2.5 backdrop-blur-md sm:gap-4 sm:px-5 md:gap-8 md:px-6 md:py-3.5 dark:border-slate-800/80 dark:bg-[#0F1726]/75">
            <div className="min-w-0 truncate text-xs font-bold text-slate-700 sm:text-sm dark:text-slate-200">
              {t.appName} <span className="text-slate-400">/</span> {navItems.find((n) => n.key === route)?.label}
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() =>
                  setMultiStore((prev) => ({ ...prev, activeAccountId: null }))
                }
                title={lang === 'ar' ? 'تبديل الحساب' : 'Switch Account'}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-2 py-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 hover:bg-slate-100 sm:px-2.5 dark:border-slate-700 dark:bg-[#131D2E] dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <AvatarBadge
                  avatarUrl={activeAccount.profile.avatarUrl}
                  firstName={activeAccount.profile.firstName}
                  lastName={activeAccount.profile.lastName}
                  size="sm"
                  className="h-6 w-6 text-[10px]"
                />
                <span className="hidden sm:inline">{activeAccount.profile.firstName}</span>
                <LogOut className="h-3.5 w-3.5 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setRoute('assets');
                  setAssetModal({ open: true, editing: null });
                }}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-all active:scale-95 sm:px-3.5 ${activeBtnClass}`}
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span className="hidden min-[380px]:inline">{t.addAsset}</span>
              </button>
            </div>
          </header>

          {/* Viewport */}
          <main className="flex-1 overflow-y-auto snsi-fluid-pad pb-24 md:pb-6">
            {route === 'dashboard' && (
              <div className="mx-auto w-full max-w-[1680px] space-y-5 lg:space-y-6 snsi-stagger-in">
                {/* 4 Glassmorphism Breathing KPI Cards with Animated Counters & Fluid Progress Rings */}
                <section className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4 lg:gap-4">
                  {[
                    {
                      label: t.kpiTotal,
                      value: kpis.total,
                      ratio: kpis.total > 0 ? 1 : 0,
                      ringColor: '#14b8a6',
                      delay: '0s',
                    },
                    {
                      label: t.kpiAssigned,
                      value: kpis.assigned,
                      ratio: kpis.total > 0 ? kpis.assigned / kpis.total : 0,
                      ringColor: '#0ea5e9',
                      delay: '1.1s',
                    },
                    {
                      label: t.kpiInStock,
                      value: kpis.inStock,
                      ratio: kpis.total > 0 ? kpis.inStock / kpis.total : 0,
                      ringColor: '#10b981',
                      delay: '2.2s',
                    },
                    {
                      label: t.kpiMaintenance,
                      value: kpis.maintenance,
                      ratio: kpis.total > 0 ? kpis.maintenance / kpis.total : 0,
                      ringColor: '#f59e0b',
                      delay: '3.3s',
                    },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      style={{ animationDelay: kpi.delay }}
                      className={`flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/80 p-3.5 backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg sm:p-4 lg:p-5 dark:border-slate-800/80 dark:bg-[#131D2E]/80 ${breathClass}`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {kpi.label}
                        </div>
                        <div className="mt-1.5 font-mono-tabular font-bold text-slate-900 snsi-fluid-kpi dark:text-white">
                          <AnimatedNumber value={kpi.value} enabled={breathing} />
                        </div>
                      </div>
                      <ProgressRing ratio={kpi.ratio} color={kpi.ringColor} />
                    </div>
                  ))}
                </section>

                {/* Instant Search */}
                <section className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={dashQuery}
                      onChange={(e) => setDashQuery(e.target.value)}
                      placeholder={t.searchDash}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white/80 py-2.5 ps-10 pe-4 text-sm text-slate-900 backdrop-blur-md placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-slate-800 dark:bg-[#131D2E]/80 dark:text-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => jsonInputRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-4 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 backdrop-blur-md transition-all hover:bg-slate-100 active:scale-95 dark:border-slate-800 dark:bg-[#131D2E]/80 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <FileUp className="h-4 w-4 shrink-0" />
                    <span>{t.importJson}</span>
                  </button>
                </section>

                {/* Recent Assets: Cards (Phone/Tablet) + Table (Desktop) */}
                <section className="overflow-hidden rounded-xl border border-slate-200/80 bg-white/80 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#131D2E]/80">
                  <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3 sm:px-5 sm:py-3.5 dark:border-slate-800/80">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      {t.recentAssets}
                    </h2>
                    <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                      {dashboardAssets.length}
                    </span>
                  </div>

                  {dashboardAssets.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
                      <p className="max-w-md text-sm text-slate-500 dark:text-slate-400">
                        {t.emptyAssets}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => setAssetModal({ open: true, editing: null })}
                          className={`min-h-[42px] rounded-xl px-4 py-2 text-xs font-semibold ${activeBtnClass}`}
                        >
                          {t.addAsset}
                        </button>
                        <button
                          type="button"
                          onClick={() => jsonInputRef.current?.click()}
                          className="min-h-[42px] rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          {t.importJson}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Responsive Cards (1-col Mobile, 2-col Tablet) */}
                      <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 lg:hidden">
                        {dashboardAssets.map((a, idx) => (
                          <div
                            key={a.id}
                            style={{ animationDelay: `${Math.min(idx, 10) * 35}ms` }}
                            className={`snsi-stagger-in rounded-xl border border-slate-200/80 bg-white/90 p-3.5 transition-transform active:scale-[0.99] dark:border-slate-800 dark:bg-[#0F1726]/90 ${STATUS_BORDER_GLOW[a.status]}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <span className={`shrink-0 ${activeTextClass}`}>
                                  <DeviceIcon designation={a.designation} />
                                </span>
                                <div className="min-w-0">
                                  <div className="truncate text-sm font-bold text-slate-900 dark:text-white">
                                    {a.designation}
                                  </div>
                                  <div className="truncate font-mono-tabular text-xs text-slate-500">
                                    {a.serial_number}
                                  </div>
                                </div>
                              </div>
                              <span className={`shrink-0 text-xs font-bold ${STATUS_TEXT_COLOR[a.status]}`}>
                                {formatStatus(a.status, lang)}
                              </span>
                            </div>
                            <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <span className="truncate">{a.beneficiary || '—'}</span>
                              <button
                                type="button"
                                onClick={() => setHistoryAsset(a)}
                                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold dark:border-slate-700 ${activeTextClass}`}
                              >
                                <History className="h-3.5 w-3.5" />
                                <span>{t.deviceHistory}</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Table */}
                      <div className="hidden overflow-x-auto lg:block">
                        <table className="w-full text-sm">
                          <thead className="border-b border-slate-200 bg-slate-50/90 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#0F1726]/90 dark:text-slate-400">
                            <tr>
                              <th className="px-4 py-3 text-start font-semibold">{t.colId}</th>
                              <th className="px-4 py-3 text-start font-semibold">{t.colSerial}</th>
                              <th className="px-4 py-3 text-start font-semibold">{t.colDesignation}</th>
                              <th className="px-4 py-3 text-start font-semibold">{t.colBeneficiary}</th>
                              <th className="px-4 py-3 text-start font-semibold">{t.colStatus}</th>
                              <th className="px-4 py-3 text-start font-semibold">{t.colC12}</th>
                              <th className="px-4 py-3 text-end font-semibold">{t.deviceHistory}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                            {dashboardAssets.map((a, idx) => (
                              <tr
                                key={a.id}
                                style={{ animationDelay: `${Math.min(idx, 12) * 30}ms` }}
                                className="snsi-stagger-in hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                              >
                                <td className="px-4 py-3 font-mono-tabular text-xs text-slate-500">
                                  {a.id}
                                </td>
                                <td className="px-4 py-3 font-mono-tabular font-medium">
                                  {a.serial_number}
                                </td>
                                <td className="px-4 py-3">
                                  <span className="inline-flex items-center gap-2">
                                    <span className={activeTextClass}>
                                      <DeviceIcon designation={a.designation} />
                                    </span>
                                    <span>{a.designation}</span>
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                                  {a.beneficiary || '—'}
                                </td>
                                <td className={`px-4 py-3 font-semibold ${STATUS_TEXT_COLOR[a.status]}`}>
                                  {formatStatus(a.status, lang)}
                                </td>
                                <td className="px-4 py-3 font-mono-tabular text-slate-600 dark:text-slate-300">
                                  {a.c12_voucher_no || '—'}
                                </td>
                                <td className="px-4 py-3 text-end">
                                  <button
                                    type="button"
                                    onClick={() => setHistoryAsset(a)}
                                    className={`inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800 ${activeTextClass}`}
                                  >
                                    <History className="h-3.5 w-3.5" />
                                    <span>{t.deviceHistory}</span>
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </section>
              </div>
            )}

            {route === 'assets' && (
              <div className="mx-auto w-full max-w-[1680px] space-y-4">
                {/* Action Toolbar */}
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                    {t.navAssets}
                  </h1>
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                    <button
                      type="button"
                      onClick={() => jsonInputRef.current?.click()}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 hover:bg-slate-100 dark:border-slate-800 dark:bg-[#131D2E] dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <FileUp className="h-3.5 w-3.5 shrink-0" />
                      <span>{t.importJson}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPdf}
                      className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-transform active:scale-95 ${activeBtnClass}`}
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                      <span>{t.exportPdf}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintA4}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-teal-600/40 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 whitespace-nowrap shrink-0 hover:bg-teal-100 dark:border-teal-500/40 dark:bg-teal-950/50 dark:text-teal-300 dark:hover:bg-teal-900/60"
                    >
                      <Printer className="h-3.5 w-3.5 shrink-0" />
                      <span>{t.printA4}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadAssetsExcel(filteredAssets)}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 hover:bg-slate-100 dark:border-slate-800 dark:bg-[#131D2E] dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                      <span>{t.exportExcel}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadAssetsCsv(filteredAssets)}
                      className="col-span-2 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 hover:bg-slate-100 sm:col-span-1 dark:border-slate-800 dark:bg-[#131D2E] dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      <span>{t.exportCsv}</span>
                    </button>
                  </div>
                </div>

                {/* Multi-Filter Bar: Serial, C12, Status, Beneficiary, Designation, Supplier */}
                <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-7 lg:p-4 dark:border-slate-800 dark:bg-[#131D2E]">
                  <input
                    type="text"
                    value={serialFilter}
                    onChange={(e) => setSerialFilter(e.target.value)}
                    placeholder={t.searchSerial}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B111B] dark:text-white"
                  />
                  <input
                    type="text"
                    value={c12Filter}
                    onChange={(e) => setC12Filter(e.target.value)}
                    placeholder={t.searchC12}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B111B] dark:text-white"
                  />
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    aria-label={t.colStatus}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B111B] dark:text-white"
                  >
                    <option value="">{t.colStatus}: {t.all}</option>
                    {ASSET_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {formatStatus(s, lang)}
                      </option>
                    ))}
                  </select>
                  <select
                    value={beneficiaryFilter}
                    onChange={(e) => setBeneficiaryFilter(e.target.value)}
                    aria-label={t.colBeneficiary}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B111B] dark:text-white"
                  >
                    <option value="">{t.colBeneficiary}: {t.all}</option>
                    {beneficiaryNames.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                  <select
                    value={designationFilter}
                    onChange={(e) => setDesignationFilter(e.target.value)}
                    aria-label={t.colDesignation}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B111B] dark:text-white"
                  >
                    <option value="">{t.colDesignation}: {t.all}</option>
                    {designations.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <select
                    value={supplierFilter}
                    onChange={(e) => setSupplierFilter(e.target.value)}
                    aria-label={t.colSupplier}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B111B] dark:text-white"
                  >
                    <option value="">{t.colSupplier}: {t.all}</option>
                    {suppliers.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setSerialFilter('');
                      setC12Filter('');
                      setStatusFilter('');
                      setBeneficiaryFilter('');
                      setDesignationFilter('');
                      setSupplierFilter('');
                    }}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {t.clearFilters}
                  </button>
                </div>

                {/* 8-Column Assets Table (Desktop) + Tactile Mobile Cards */}
                <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white/80 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#131D2E]/80">
                  {filteredAssets.length === 0 ? (
                    <div className="px-6 py-14 text-center text-sm text-slate-500 dark:text-slate-400">
                      {t.emptyAssets}
                    </div>
                  ) : (
                    <>
                      {/* Responsive Cards (1-col Mobile, 2-col Tablet) */}
                      <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 lg:hidden">
                        {filteredAssets.map((a, idx) => (
                          <div
                            key={a.id}
                            style={{ animationDelay: `${Math.min(idx, 10) * 35}ms` }}
                            className={`snsi-stagger-in rounded-xl border border-slate-200/80 bg-white/95 p-4 transition-transform active:scale-[0.99] dark:border-slate-800 dark:bg-[#0F1726]/90 ${STATUS_BORDER_GLOW[a.status]}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className={`shrink-0 ${activeTextClass}`}>
                                  <DeviceIcon designation={a.designation} />
                                </span>
                                <div className="min-w-0">
                                  <div className="truncate text-sm font-bold text-slate-900 dark:text-white">
                                    {a.designation}
                                  </div>
                                  <div className="font-mono-tabular text-xs text-slate-500">
                                    #{a.id} · {a.serial_number}
                                  </div>
                                </div>
                              </div>
                              <span className={`shrink-0 text-xs font-bold ${STATUS_TEXT_COLOR[a.status]}`}>
                                {formatStatus(a.status, lang)}
                              </span>
                            </div>
                            <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300">
                              <div>
                                <span className="text-slate-400">{t.colBeneficiary}: </span>
                                {a.beneficiary || '—'}
                              </div>
                              <div>
                                <span className="text-slate-400">{t.colSupplier}: </span>
                                {a.supplier || '—'}
                              </div>
                              <div className="font-mono-tabular">
                                <span className="text-slate-400">{t.colC12}: </span>
                                {a.c12_voucher_no || '—'}
                              </div>
                              <div className="font-mono-tabular">
                                <span className="text-slate-400">{t.colReceiptDate}: </span>
                                {a.receipt_date || '—'}
                              </div>
                            </div>
                            <div className="mt-3 flex items-center justify-end gap-2 border-t border-slate-200/70 pt-2.5 dark:border-slate-800">
                              <button
                                type="button"
                                onClick={() => setHistoryAsset(a)}
                                className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold dark:border-slate-700 ${activeTextClass}`}
                              >
                                <History className="h-3.5 w-3.5" />
                                <span>{t.deviceHistory}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setAssetModal({ open: true, editing: a })}
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                <span>{t.editAsset}</span>
                              </button>
                              <button
                                type="button"
                                aria-label={t.deleteAsset}
                                onClick={() => setDeleteTarget(a)}
                                className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-rose-500/30 px-2.5 text-rose-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop 8-Column Table */}
                      <div className="hidden overflow-x-auto lg:block">
                        <table className="w-full text-sm">
                          <thead className="border-b border-slate-200 bg-slate-50/90 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#0F1726]/90 dark:text-slate-400">
                            <tr>
                              <th className="px-3.5 py-3 text-start font-semibold">{t.colId}</th>
                              <th className="px-3.5 py-3 text-start font-semibold">{t.colSerial}</th>
                              <th className="px-3.5 py-3 text-start font-semibold">{t.colDesignation}</th>
                              <th className="px-3.5 py-3 text-start font-semibold">{t.colBeneficiary}</th>
                              <th className="px-3.5 py-3 text-start font-semibold">{t.colSupplier}</th>
                              <th className="px-3.5 py-3 text-start font-semibold">{t.colStatus}</th>
                              <th className="px-3.5 py-3 text-start font-semibold">{t.colReceiptDate}</th>
                              <th className="px-3.5 py-3 text-start font-semibold">{t.colC12}</th>
                              <th className="px-3.5 py-3 text-end font-semibold">{t.colActions}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                            {filteredAssets.map((a, idx) => (
                              <tr
                                key={a.id}
                                style={{ animationDelay: `${Math.min(idx, 12) * 28}ms` }}
                                className="snsi-stagger-in hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                              >
                                <td className="px-3.5 py-2.5 font-mono-tabular text-xs text-slate-500">
                                  {a.id}
                                </td>
                                <td className="px-3.5 py-2.5 font-mono-tabular font-medium">
                                  {a.serial_number}
                                </td>
                                <td className="px-3.5 py-2.5">
                                  <span className="inline-flex items-center gap-2">
                                    <span className={activeTextClass}>
                                      <DeviceIcon designation={a.designation} />
                                    </span>
                                    <span>{a.designation}</span>
                                  </span>
                                </td>
                                <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">
                                  {a.beneficiary || '—'}
                                </td>
                                <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">
                                  {a.supplier || '—'}
                                </td>
                                <td className={`px-3.5 py-2.5 font-semibold ${STATUS_TEXT_COLOR[a.status]}`}>
                                  {formatStatus(a.status, lang)}
                                </td>
                                <td className="px-3.5 py-2.5 font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                                  {a.receipt_date || '—'}
                                </td>
                                <td className="px-3.5 py-2.5 font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                                  {a.c12_voucher_no || '—'}
                                </td>
                                <td className="px-3.5 py-2.5 text-end">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      title={t.deviceHistory}
                                      aria-label={t.deviceHistory}
                                      onClick={() => setHistoryAsset(a)}
                                      className={`rounded-md p-1.5 hover:bg-slate-200/60 dark:hover:bg-slate-800 ${activeTextClass}`}
                                    >
                                      <History className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      title={t.editAsset}
                                      aria-label={t.editAsset}
                                      onClick={() => setAssetModal({ open: true, editing: a })}
                                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      title={t.deleteAsset}
                                      aria-label={t.deleteAsset}
                                      onClick={() => setDeleteTarget(a)}
                                      className="rounded-md p-1.5 text-rose-500 hover:bg-rose-500/10"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {route === 'beneficiaries' && (
              <div className="mx-auto w-full max-w-[1680px] space-y-4 snsi-stagger-in">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                    {t.navBeneficiaries}
                  </h1>
                  <button
                    type="button"
                    onClick={() => setBeneficiaryModal({ open: true, editing: null })}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-transform active:scale-95 ${activeBtnClass}`}
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>{t.addBeneficiary}</span>
                  </button>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={benSearch}
                    onChange={(e) => setBenSearch(e.target.value)}
                    placeholder={t.searchBeneficiaries}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white/80 py-2.5 ps-10 pe-4 text-sm text-slate-900 backdrop-blur-md placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-slate-800 dark:bg-[#131D2E]/80 dark:text-white"
                  />
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white/80 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#131D2E]/80">
                  {filteredBeneficiaries.length === 0 ? (
                    <div className="px-6 py-14 text-center text-sm text-slate-500 dark:text-slate-400">
                      {t.emptyBeneficiaries}
                    </div>
                  ) : (
                    <>
                      {/* Responsive Beneficiaries Cards (1-col Mobile, 2-col Tablet) */}
                      <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 lg:hidden">
                        {filteredBeneficiaries.map((b, idx) => (
                          <div
                            key={b.id}
                            style={{ animationDelay: `${Math.min(idx, 10) * 35}ms` }}
                            className="snsi-stagger-in rounded-xl border border-slate-200/80 bg-white/95 p-4 transition-transform active:scale-[0.99] dark:border-slate-800 dark:bg-[#0F1726]/90"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-sm font-bold text-slate-900 dark:text-white">
                                  {b.name}
                                </div>
                                <div className="mt-0.5 text-xs text-slate-500">
                                  {b.department || '—'} · {b.phone || '—'}
                                </div>
                              </div>
                              <span className={`font-mono-tabular text-sm font-bold ${activeTextClass}`}>
                                {assetCountByBeneficiary.get(b.name) ?? 0}
                              </span>
                            </div>
                            <div className="mt-3 flex justify-end gap-2 border-t border-slate-200/70 pt-2.5 dark:border-slate-800">
                              <button
                                type="button"
                                onClick={() => setBeneficiaryModal({ open: true, editing: b })}
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                <span>{t.editBeneficiary}</span>
                              </button>
                              <button
                                type="button"
                                aria-label={t.deleteAsset}
                                onClick={() => setDeleteBenTarget(b)}
                                className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-rose-500/30 px-2.5 text-rose-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Beneficiaries Table */}
                      <div className="hidden overflow-x-auto lg:block">
                        <table className="w-full text-sm">
                          <thead className="border-b border-slate-200 bg-slate-50/90 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#0F1726]/90 dark:text-slate-400">
                            <tr>
                              <th className="px-4 py-3 text-start font-semibold">{t.colId}</th>
                              <th className="px-4 py-3 text-start font-semibold">{t.colBeneficiary}</th>
                              <th className="px-4 py-3 text-start font-semibold">{t.colDepartment}</th>
                              <th className="px-4 py-3 text-start font-semibold">{t.colPhone}</th>
                              <th className="px-4 py-3 text-start font-semibold">{t.colAssetCount}</th>
                              <th className="px-4 py-3 text-start font-semibold">{t.colNotes}</th>
                              <th className="px-4 py-3 text-end font-semibold">{t.colActions}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                            {filteredBeneficiaries.map((b, idx) => (
                              <tr
                                key={b.id}
                                style={{ animationDelay: `${Math.min(idx, 12) * 30}ms` }}
                                className="snsi-stagger-in hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                              >
                                <td className="px-4 py-3 font-mono-tabular text-xs text-slate-500">
                                  {b.id}
                                </td>
                                <td className="px-4 py-3 font-semibold">{b.name}</td>
                                <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                                  {b.department || '—'}
                                </td>
                                <td className="px-4 py-3 font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                                  {b.phone || '—'}
                                </td>
                                <td className={`px-4 py-3 font-mono-tabular font-bold ${activeTextClass}`}>
                                  {assetCountByBeneficiary.get(b.name) ?? 0}
                                </td>
                                <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                                  {b.notes || '—'}
                                </td>
                                <td className="px-4 py-3 text-end">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      aria-label={t.editBeneficiary}
                                      onClick={() =>
                                        setBeneficiaryModal({ open: true, editing: b })
                                      }
                                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={t.deleteAsset}
                                      onClick={() => setDeleteBenTarget(b)}
                                      className="rounded-md p-1.5 text-rose-500 hover:bg-rose-500/10"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {route === 'maintenance' && (
              <div className="mx-auto w-full max-w-[1680px] space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                  <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                    {t.navMaintenance}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
                      {(['', 'مفتوح', 'منجز'] as const).map((st) => (
                        <button
                          key={st || 'all'}
                          type="button"
                          onClick={() => setMaintFilter(st)}
                          className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                            maintFilter === st
                              ? 'bg-white text-slate-900 shadow-xs dark:bg-[#131D2E] dark:text-white'
                              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                          }`}
                        >
                          {st === ''
                            ? t.all
                            : st === 'مفتوح'
                              ? lang === 'ar'
                                ? 'مفتوح'
                                : 'Open'
                              : lang === 'ar'
                                ? 'منجز'
                                : 'Resolved'}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setOpenTicketModal(true)}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 whitespace-nowrap shrink-0 hover:bg-amber-400"
                    >
                      <Plus className="h-4 w-4" />
                      <span>{t.newTicket}</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white/80 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#131D2E]/80">
                  {filteredMaint.length === 0 ? (
                    <div className="px-6 py-14 text-center text-sm text-slate-500 dark:text-slate-400">
                      {t.emptyMaint}
                    </div>
                  ) : (
                    <>
                      {/* Responsive Maintenance Cards (1-col Mobile, 2-col Tablet) */}
                      <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 lg:hidden">
                        {filteredMaint.map((m, idx) => {
                          const linked = assetById.get(m.asset_id);
                          return (
                            <div
                              key={m.id}
                              style={{ animationDelay: `${Math.min(idx, 10) * 35}ms` }}
                              className={`snsi-stagger-in rounded-xl border border-slate-200/80 bg-white/95 p-4 dark:border-slate-800 dark:bg-[#0F1726]/90 ${
                                m.status === 'مفتوح'
                                  ? 'border-s-4 border-s-amber-500'
                                  : 'border-s-4 border-s-emerald-500'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className={`shrink-0 ${activeTextClass}`}>
                                    <DeviceIcon designation={linked?.designation ?? ''} />
                                  </span>
                                  <div className="min-w-0">
                                    <div className="truncate text-sm font-bold text-slate-900 dark:text-white">
                                      {linked?.designation ?? '—'}
                                    </div>
                                    <div className="font-mono-tabular text-xs text-slate-500">
                                      #{m.id} · {linked?.serial_number ?? '—'}
                                    </div>
                                  </div>
                                </div>
                                <span
                                  className={`shrink-0 text-xs font-bold ${
                                    m.status === 'مفتوح'
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-emerald-600 dark:text-emerald-400'
                                  }`}
                                >
                                  {m.status === 'مفتوح'
                                    ? lang === 'ar'
                                      ? 'مفتوح'
                                      : 'Open'
                                    : lang === 'ar'
                                      ? 'منجز'
                                      : 'Resolved'}
                                </span>
                              </div>
                              <div className="mt-2.5 text-xs text-slate-600 dark:text-slate-300">
                                {m.description}
                              </div>
                              <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                                <span className="font-mono-tabular">{m.issue_date}</span>
                                <span className="font-mono-tabular font-semibold">
                                  {m.cost.toFixed(2)}
                                </span>
                              </div>
                              {m.status === 'مفتوح' && (
                                <div className="mt-3 flex justify-end border-t border-slate-200/70 pt-2.5 dark:border-slate-800">
                                  <button
                                    type="button"
                                    onClick={() => setResolveTicketTarget(m)}
                                    className="min-h-[38px] rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                                  >
                                    {t.resolveTicket}
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Desktop Maintenance Table */}
                      <div className="hidden overflow-x-auto lg:block">
                        <table className="w-full text-sm">
                        <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#0F1726] dark:text-slate-400">
                          <tr>
                            <th className="px-4 py-3 text-start font-semibold">#</th>
                            <th className="px-4 py-3 text-start font-semibold">{t.colSerial}</th>
                            <th className="px-4 py-3 text-start font-semibold">{t.colDesignation}</th>
                            <th className="px-4 py-3 text-start font-semibold">
                              {lang === 'ar' ? 'تاريخ العطل' : 'Issue Date'}
                            </th>
                            <th className="px-4 py-3 text-start font-semibold">
                              {lang === 'ar' ? 'وصف العطل' : 'Description'}
                            </th>
                            <th className="px-4 py-3 text-start font-semibold">
                              {lang === 'ar' ? 'الإجراء المتخذ' : 'Action Taken'}
                            </th>
                            <th className="px-4 py-3 text-start font-semibold">{t.colStatus}</th>
                            <th className="px-4 py-3 text-start font-semibold">
                              {lang === 'ar' ? 'التكلفة' : 'Cost'}
                            </th>
                            <th className="px-4 py-3 text-end font-semibold">{t.colActions}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                          {filteredMaint.map((m) => {
                            const linked = assetById.get(m.asset_id);
                            return (
                              <tr
                                key={m.id}
                                className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                              >
                                <td className="px-4 py-3 font-mono-tabular text-xs text-slate-500">
                                  {m.id}
                                </td>
                                <td className="px-4 py-3 font-mono-tabular font-medium">
                                  {linked?.serial_number ?? '—'}
                                </td>
                                <td className="px-4 py-3">{linked?.designation ?? '—'}</td>
                                <td className="px-4 py-3 font-mono-tabular text-xs">
                                  {m.issue_date}
                                </td>
                                <td className="px-4 py-3">{m.description}</td>
                                <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                                  {m.action_taken || '—'}
                                </td>
                                <td
                                  className={`px-4 py-3 font-semibold ${
                                    m.status === 'مفتوح'
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-emerald-600 dark:text-emerald-400'
                                  }`}
                                >
                                  {m.status === 'مفتوح'
                                    ? lang === 'ar'
                                      ? 'مفتوح'
                                      : 'Open'
                                    : lang === 'ar'
                                      ? 'منجز'
                                      : 'Resolved'}
                                </td>
                                <td className="px-4 py-3 font-mono-tabular">
                                  {m.cost.toFixed(2)}
                                </td>
                                <td className="px-4 py-3 text-end">
                                  {m.status === 'مفتوح' && (
                                    <button
                                      type="button"
                                      onClick={() => setResolveTicketTarget(m)}
                                      className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                                    >
                                      {t.resolveTicket}
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {route === 'settings' && (
              <div className="mx-auto w-full max-w-4xl space-y-5 lg:space-y-6">
                <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                  {t.navSettings}
                </h1>

                <section className="space-y-4 rounded-xl border border-slate-200/80 bg-white/80 p-4 backdrop-blur-md sm:p-6 dark:border-slate-800/80 dark:bg-[#131D2E]/80">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className={`text-sm font-bold ${activeTextClass}`}>
                      {lang === 'ar'
                        ? `الملف الشخصي والحسابات (${multiStore.accounts.length}/${MAX_ACCOUNTS})`
                        : `Profile & Accounts (${multiStore.accounts.length}/${MAX_ACCOUNTS})`}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditProfileOpen(true)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>{lang === 'ar' ? 'تعديل الملف والصورة' : 'Edit Profile & Photo'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMultiStore((prev) => ({ ...prev, activeAccountId: null }))
                        }
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>{lang === 'ar' ? 'تبديل الحساب' : 'Switch Account'}</span>
                      </button>
                      {multiStore.accounts.length < MAX_ACCOUNTS && (
                        <button
                          type="button"
                          onClick={() => setCreatingAccount(true)}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${activeBtnClass}`}
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          <span>{lang === 'ar' ? 'حساب جديد' : 'New Account'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 border-t border-slate-200/70 pt-4 dark:border-slate-800/70">
                    <AvatarBadge
                      avatarUrl={activeAccount.profile.avatarUrl}
                      firstName={activeAccount.profile.firstName}
                      lastName={activeAccount.profile.lastName}
                      size="lg"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-base font-bold text-slate-900 dark:text-white">
                        {activeAccount.profile.firstName} {activeAccount.profile.lastName}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono-tabular">@{activeAccount.profile.username}</span>
                        {activeAccount.profile.role && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{activeAccount.profile.role}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{activeAccount.profile.createdAt}</span>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Appearance & Motion */}
                <section className="space-y-5 rounded-xl border border-slate-200/80 bg-white/80 p-4 backdrop-blur-md sm:p-6 dark:border-slate-800/80 dark:bg-[#131D2E]/80">
                  <h2 className={`text-sm font-bold ${activeTextClass}`}>
                    {t.appearance}
                  </h2>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                    <span className="text-sm font-medium">{t.themeLabel}</span>
                    <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                      <button
                        type="button"
                        onClick={() =>
                          setStore((p) => ({
                            ...p,
                            settings: { ...p.settings, theme: 'dark' },
                          }))
                        }
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                          theme === 'dark'
                            ? activeBtnClass
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {t.themeDark}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setStore((p) => ({
                            ...p,
                            settings: { ...p.settings, theme: 'light' },
                          }))
                        }
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                          theme === 'light'
                            ? activeBtnClass
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {t.themeLight}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                    <span className="text-sm font-medium">{t.presetLabel}</span>
                    <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                      {(
                        [
                          { id: 'emerald' as const, label: t.presetEmerald },
                          { id: 'sapphire' as const, label: t.presetSapphire },
                          { id: 'graphite' as const, label: t.presetGraphite },
                        ]
                      ).map((pItem) => (
                        <button
                          key={pItem.id}
                          type="button"
                          onClick={() =>
                            setStore((p) => ({
                              ...p,
                              settings: { ...p.settings, preset: pItem.id },
                            }))
                          }
                          className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                            preset === pItem.id
                              ? PRESET_BTN_CLASSES[pItem.id]
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {pItem.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                    <span className="text-sm font-medium">{t.langLabel}</span>
                    <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                      <button
                        type="button"
                        onClick={() =>
                          setStore((p) => ({
                            ...p,
                            settings: { ...p.settings, language: 'ar' },
                          }))
                        }
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                          lang === 'ar'
                            ? activeBtnClass
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        العربية (RTL)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setStore((p) => ({
                            ...p,
                            settings: { ...p.settings, language: 'en' },
                          }))
                        }
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                          lang === 'en'
                            ? activeBtnClass
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        English (LTR)
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium">{t.motionLabel}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t.motionHint}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={breathing}
                      onClick={() =>
                        setStore((p) => ({
                          ...p,
                          settings: {
                            ...p.settings,
                            breathingEnabled: !p.settings.breathingEnabled,
                          },
                        }))
                      }
                      className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
                        breathing
                          ? activeBtnClass
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {breathing
                        ? lang === 'ar'
                          ? 'مُفعّل'
                          : 'Enabled'
                        : lang === 'ar'
                          ? 'متوقف'
                          : 'Paused'}
                    </button>
                  </div>
                </section>

                {/* Backup & Windows Desktop Info */}
                <section className="space-y-4 rounded-xl border border-slate-200/80 bg-white/80 p-4 backdrop-blur-md sm:p-6 dark:border-slate-800/80 dark:bg-[#131D2E]/80">
                  <h2 className={`text-sm font-bold ${activeTextClass}`}>
                    {t.dbTitle}
                  </h2>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {t.dbHint}
                  </p>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {t.winHint}
                  </p>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        downloadDatabaseBackup(store);
                        notify(
                          lang === 'ar'
                            ? 'تم تنزيل النسخة الاحتياطية بنجاح'
                            : 'Backup downloaded'
                        );
                      }}
                      className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-transform active:scale-95 ${activeBtnClass}`}
                    >
                      <Download className="h-4 w-4" />
                      <span>{t.backupDb}</span>
                    </button>
                  </div>
                </section>
              </div>
            )}
          </main>

          {/* Thumb-Zone Mobile Bottom Tab Bar (< md) */}
          <nav
            aria-label="Mobile navigation"
            className="fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 border-t border-slate-200/85 bg-white/92 backdrop-blur-xl snsi-safe-bottom md:hidden dark:border-slate-800/85 dark:bg-[#0F1726]/95"
          >
            {navItems.map((item) => {
              const active = route === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setRoute(item.key)}
                  className={`relative flex min-h-[54px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[10px] font-semibold transition-all active:scale-95 ${
                    active ? activeTextClass : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 h-0.5 w-8 rounded-full bg-current"
                    />
                  )}
                  {item.icon}
                  <span className="max-w-full truncate px-0.5">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Add / Edit Asset Modal */}
        {assetModal.open && (
          <AssetModal
            lang={lang}
            editing={assetModal.editing}
            beneficiaryOptions={beneficiaryNames}
            onQuickAddBeneficiary={handleQuickAddBeneficiary}
            onClose={() => setAssetModal({ open: false, editing: null })}
            onSave={handleSaveAsset}
          />
        )}

        {/* Add / Edit Beneficiary Modal */}
        {beneficiaryModal.open && (
          <BeneficiaryModal
            lang={lang}
            editing={beneficiaryModal.editing}
            onClose={() => setBeneficiaryModal({ open: false, editing: null })}
            onSave={handleSaveBeneficiary}
          />
        )}

        {/* Per-Device History Modal (Beneficiary Timeline + Maintenance Periods) */}
        {historyAsset && (
          <DeviceHistoryModal
            lang={lang}
            asset={historyAsset}
            beneficiaryHistory={store.beneficiaryHistory.filter(
              (h) => h.asset_id === historyAsset.id
            )}
            maintenanceLogs={store.maintenanceLogs.filter(
              (m) => m.asset_id === historyAsset.id
            )}
            onClose={() => setHistoryAsset(null)}
          />
        )}

        {/* Edit Profile & Avatar Modal */}
        {editProfileOpen && (
          <EditProfileModal
            lang={lang}
            profile={activeAccount.profile}
            onClose={() => setEditProfileOpen(false)}
            onSave={(updated) => {
              setMultiStore((prev) => ({
                ...prev,
                accounts: prev.accounts.map((a) =>
                  a.profile.id === activeAccount.profile.id
                    ? { ...a, profile: updated }
                    : a
                ),
              }));
              setEditProfileOpen(false);
              notify(lang === 'ar' ? 'تم تحديث الملف الشخصي والصورة' : 'Profile updated');
            }}
          />
        )}

        {/* Delete Asset Confirm Modal */}
        {deleteTarget && (
          <ModalShell
            title={lang === 'ar' ? 'تأكيد الحذف' : 'Confirm Deletion'}
            onClose={() => setDeleteTarget(null)}
          >
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {lang === 'ar'
                ? `هل أنت متأكد من حذف العتاد (${deleteTarget.serial_number})؟`
                : `Delete asset (${deleteTarget.serial_number})?`}
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => handleDeleteAsset(deleteTarget)}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
              >
                {t.deleteAsset}
              </button>
            </div>
          </ModalShell>
        )}

        {/* Delete Beneficiary Confirm Modal */}
        {deleteBenTarget && (
          <ModalShell
            title={lang === 'ar' ? 'تأكيد حذف المستفيد' : 'Confirm Beneficiary Deletion'}
            onClose={() => setDeleteBenTarget(null)}
          >
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {lang === 'ar'
                ? `هل أنت متأكد من حذف المستفيد (${deleteBenTarget.name}) من القائمة؟`
                : `Remove beneficiary (${deleteBenTarget.name}) from directory?`}
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteBenTarget(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => handleDeleteBeneficiary(deleteBenTarget)}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
              >
                {t.deleteAsset}
              </button>
            </div>
          </ModalShell>
        )}

        {/* Duplicate Policy Modal */}
        {pendingImport && (
          <ModalShell
            title={
              lang === 'ar'
                ? 'تعارض في الأرقام التسلسلية'
                : 'Duplicate Serial Numbers'
            }
            onClose={() => setPendingImport(null)}
          >
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {lang === 'ar'
                ? `تم العثور على ${pendingImport.duplicateSerials.length} سجل(سجلات) موجودة مسبقاً (${pendingImport.duplicateSerials
                    .slice(0, 4)
                    .join(', ')}). كيف تود معالجتها؟`
                : `Found ${pendingImport.duplicateSerials.length} existing serial(s) (${pendingImport.duplicateSerials
                    .slice(0, 4)
                    .join(', ')}). How would you like to proceed?`}
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => resolveDuplicateImport('skip')}
                className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
              >
                {lang === 'ar' ? 'تخطي المكرر (Skip)' : 'Skip Existing'}
              </button>
              <button
                type="button"
                onClick={() => resolveDuplicateImport('update')}
                className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-500"
              >
                {lang === 'ar' ? 'تحديث الموجود (Update)' : 'Update Existing'}
              </button>
            </div>
          </ModalShell>
        )}

        {/* Import Summary Modal */}
        {importSummary && (
          <ModalShell
            title={lang === 'ar' ? 'ملخص استيراد JSON' : 'JSON Import Summary'}
            onClose={() => setImportSummary(null)}
          >
            <div className="space-y-2 text-sm">
              <div className="flex justify-between py-1">
                <span>{lang === 'ar' ? 'سجلات مستوردة جديدة' : 'Imported'}</span>
                <span className="font-mono-tabular font-bold text-emerald-500">
                  {importSummary.imported}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span>{lang === 'ar' ? 'سجلات تم تحديثها' : 'Updated'}</span>
                <span className="font-mono-tabular font-bold text-sky-500">
                  {importSummary.updated}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span>{lang === 'ar' ? 'سجلات تم تخطيها' : 'Skipped'}</span>
                <span className="font-mono-tabular font-bold text-amber-500">
                  {importSummary.skipped}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span>{lang === 'ar' ? 'سجلات غير صالحة / ناقصة' : 'Invalid'}</span>
                <span className="font-mono-tabular font-bold text-rose-500">
                  {importSummary.invalid}
                </span>
              </div>
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setImportSummary(null)}
                className="rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white"
              >
                {lang === 'ar' ? 'حسناً' : 'OK'}
              </button>
            </div>
          </ModalShell>
        )}

        {/* Open Maintenance Ticket Modal */}
        {openTicketModal && (
          <OpenTicketModal
            lang={lang}
            assets={store.assets}
            onClose={() => setOpenTicketModal(false)}
            onSubmit={handleOpenTicket}
          />
        )}

        {/* Resolve Maintenance Ticket Modal */}
        {resolveTicketTarget && (
          <ResolveTicketModal
            lang={lang}
            ticket={resolveTicketTarget}
            asset={assetById.get(resolveTicketTarget.asset_id)}
            onClose={() => setResolveTicketTarget(null)}
            onSubmit={handleResolveTicket}
          />
        )}

        {/* Toast Notification (lifts above mobile bottom tab bar) */}
        {toast && (
          <div
            className={`fixed bottom-20 start-1/2 z-50 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl border px-4 py-2.5 text-center text-xs font-semibold shadow-lg md:bottom-6 ${
              toast.kind === 'err'
                ? 'border-rose-500 bg-rose-950 text-rose-100'
                : 'border-teal-500 bg-slate-900 text-white'
            }`}
          >
            {toast.msg}
          </div>
        )}
      </div>

      {/* Dedicated A4 Landscape Printable Report (visible only during window.print()) */}
      <div className="hidden bg-white text-slate-900 print:block">
        <div className="mb-4 flex items-baseline justify-between border-b-2 border-teal-700 pb-2">
          <h1 className="text-lg font-bold text-slate-900">
            {lang === 'ar'
              ? 'SNSI Manager — قائمة جرد عتاد تقنية المعلومات (A4 ورقة عريضة)'
              : 'SNSI Manager — IT Assets Inventory List (A4 Landscape)'}
          </h1>
          <div className="font-mono-tabular text-xs text-slate-600">
            {new Date().toISOString().slice(0, 16).replace('T', ' ')} |{' '}
            {lang === 'ar' ? `العدد: ${printAssetsList.length}` : `Count: ${printAssetsList.length}`}
            {activeFilterSummary ? ` | ${activeFilterSummary}` : ''}
          </div>
        </div>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-teal-700 text-white">
              <th className="border border-teal-800 px-2 py-2 text-start">{t.colId}</th>
              <th className="border border-teal-800 px-2 py-2 text-start">{t.colSerial}</th>
              <th className="border border-teal-800 px-2 py-2 text-start">{t.colDesignation}</th>
              <th className="border border-teal-800 px-2 py-2 text-start">{t.colBeneficiary}</th>
              <th className="border border-teal-800 px-2 py-2 text-start">{t.colSupplier}</th>
              <th className="border border-teal-800 px-2 py-2 text-start">{t.colStatus}</th>
              <th className="border border-teal-800 px-2 py-2 text-start">{t.colReceiptDate}</th>
              <th className="border border-teal-800 px-2 py-2 text-start">{t.colC12}</th>
            </tr>
          </thead>
          <tbody>
            {printAssetsList.map((a, idx) => (
              <tr key={a.id} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                <td className="border border-slate-300 px-2 py-1.5 font-mono-tabular">{a.id}</td>
                <td className="border border-slate-300 px-2 py-1.5 font-mono-tabular font-medium">
                  {a.serial_number}
                </td>
                <td className="border border-slate-300 px-2 py-1.5">{a.designation}</td>
                <td className="border border-slate-300 px-2 py-1.5">{a.beneficiary || '—'}</td>
                <td className="border border-slate-300 px-2 py-1.5">{a.supplier || '—'}</td>
                <td className="border border-slate-300 px-2 py-1.5">
                  {formatStatus(a.status, lang)}
                </td>
                <td className="border border-slate-300 px-2 py-1.5 font-mono-tabular">
                  {a.receipt_date || '—'}
                </td>
                <td className="border border-slate-300 px-2 py-1.5 font-mono-tabular">
                  {a.c12_voucher_no || '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function AnimatedNumber({ value, enabled }: { value: number; enabled: boolean }) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    if (!enabled) {
      prevRef.current = value;
      setDisplay(value);
      return;
    }
    const start = prevRef.current;
    if (start === value) return;
    const duration = 420;
    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(start + (value - start) * eased));
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = value;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, enabled]);

  return <>{display}</>;
}

function ProgressRing({ ratio, color }: { ratio: number; color: string }) {
  const size = 46;
  const stroke = 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, ratio));
  const offset = circumference * (1 - clamped);
  const pct = Math.round(clamped * 100);

  return (
    <div className="relative flex h-[clamp(2.35rem,3.4vw,3.25rem)] w-[clamp(2.35rem,3.4vw,3.25rem)] shrink-0 items-center justify-center">
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-slate-200 dark:text-slate-700/80"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <span className="absolute font-mono-tabular text-[10px] font-bold text-slate-600 dark:text-slate-300">
        {pct}%
      </span>
    </div>
  );
}

function DeviceIcon({ designation }: { designation: string }) {
  const txt = (designation || '').toLowerCase();
  if (/printer|طابعة|scanner|ماسح|laserjet|epson|canon/.test(txt)) {
    return <Printer className="h-4 w-4 shrink-0" />;
  }
  if (/monitor|شاشة|screen|display|tv/.test(txt)) {
    return <Monitor className="h-4 w-4 shrink-0" />;
  }
  if (/router|switch|راوتر|سويتش|modem|wifi|cisco|access/.test(txt)) {
    return <Router className="h-4 w-4 shrink-0" />;
  }
  if (/server|خادم|ups|nas|rack/.test(txt)) {
    return <Server className="h-4 w-4 shrink-0" />;
  }
  if (/phone|هاتف|tablet|لوحي|ipad|galaxy/.test(txt)) {
    return <Smartphone className="h-4 w-4 shrink-0" />;
  }
  if (/laptop|محمول|latitude|thinkpad|elitebook|macbook|pc|حاسوب|كمبيوتر/.test(txt)) {
    return <Laptop className="h-4 w-4 shrink-0" />;
  }
  return <Cpu className="h-4 w-4 shrink-0" />;
}

function ModalShell({
  title,
  onClose,
  wide = false,
  children,
}: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div
        className={`snsi-modal-in max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl border border-slate-200/80 bg-white/95 p-5 shadow-2xl backdrop-blur-md snsi-safe-bottom sm:rounded-2xl sm:p-6 dark:border-slate-800 dark:bg-[#131D2E]/95 ${
          wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'
        }`}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700"
        />
        <div className="mb-4 flex items-center justify-between gap-2">
          <h3 className="truncate text-base font-bold text-slate-900 dark:text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function AssetModal({
  lang,
  editing,
  beneficiaryOptions,
  onQuickAddBeneficiary,
  onClose,
  onSave,
}: {
  lang: Language;
  editing: Asset | null;
  beneficiaryOptions: string[];
  onQuickAddBeneficiary: (name: string) => void;
  onClose: () => void;
  onSave: (payload: Omit<Asset, 'id'>, editingId: number | null) => void;
}) {
  const t = UI_TEXT[lang];
  const [serial, setSerial] = useState(editing?.serial_number ?? '');
  const [designation, setDesignation] = useState(editing?.designation ?? '');
  const [beneficiary, setBeneficiary] = useState(editing?.beneficiary ?? '');
  const [localBenOpts, setLocalBenOpts] = useState<string[]>(beneficiaryOptions);
  const [showQuickBen, setShowQuickBen] = useState(false);
  const [quickBenName, setQuickBenName] = useState('');
  const [supplier, setSupplier] = useState(editing?.supplier ?? '');
  const [status, setStatus] = useState<AssetStatus>(editing?.status ?? 'في المخزن');
  const [receiptDate, setReceiptDate] = useState(
    editing?.receipt_date ?? new Date().toISOString().slice(0, 10)
  );
  const [c12, setC12] = useState(editing?.c12_voucher_no ?? '');
  const [error, setError] = useState('');

  const addQuickBen = () => {
    const clean = quickBenName.trim();
    if (!clean) return;
    onQuickAddBeneficiary(clean);
    if (!localBenOpts.includes(clean)) {
      setLocalBenOpts((prev) => [...prev, clean].sort());
    }
    setBeneficiary(clean);
    setQuickBenName('');
    setShowQuickBen(false);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!serial.trim() || !designation.trim()) {
      setError(
        lang === 'ar'
          ? 'الرقم التسلسلي والتعيين مطلوبان.'
          : 'Serial Number and Designation are required.'
      );
      return;
    }
    try {
      onSave(
        {
          serial_number: serial.trim(),
          designation: designation.trim(),
          beneficiary: beneficiary.trim(),
          supplier: supplier.trim(),
          status,
          receipt_date: receiptDate.trim(),
          c12_voucher_no: c12.trim(),
        },
        editing ? editing.id : null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  };

  return (
    <ModalShell title={editing ? t.editAsset : t.addAsset} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            {t.colSerial} *
          </label>
          <input
            value={serial}
            onChange={(e) => setSerial(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            {t.colDesignation} *
          </label>
          <input
            value={designation}
            onChange={(e) => setDesignation(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t.colBeneficiary}
            </label>
            <div className="flex items-center gap-1.5">
              <select
                value={beneficiary}
                onChange={(e) => setBeneficiary(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
              >
                <option value="">—</option>
                {localBenOpts.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
              <button
                type="button"
                title={t.addBeneficiary}
                aria-label={t.addBeneficiary}
                onClick={() => setShowQuickBen((v) => !v)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-white hover:bg-teal-500"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            {showQuickBen && (
              <div className="mt-2 flex items-center gap-1.5">
                <input
                  value={quickBenName}
                  onChange={(e) => setQuickBenName(e.target.value)}
                  placeholder={lang === 'ar' ? 'اسم المستفيد الجديد...' : 'New beneficiary name...'}
                  className="w-full rounded-lg border border-teal-500/50 bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-[#0B111B]"
                />
                <button
                  type="button"
                  onClick={addQuickBen}
                  className="shrink-0 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {t.save}
                </button>
              </div>
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t.colSupplier}
            </label>
            <input
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t.colStatus} *
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as AssetStatus)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
            >
              {ASSET_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {formatStatus(s, lang)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t.colReceiptDate}
            </label>
            <input
              type="date"
              value={receiptDate}
              onChange={(e) => setReceiptDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t.colC12}
            </label>
            <input
              value={c12}
              onChange={(e) => setC12(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
            />
          </div>
        </div>
        {error && <div className="text-xs font-semibold text-rose-500">{error}</div>}
        <div className="flex justify-end gap-3 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            className="rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-500"
          >
            {t.save}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function BeneficiaryModal({
  lang,
  editing,
  onClose,
  onSave,
}: {
  lang: Language;
  editing: Beneficiary | null;
  onClose: () => void;
  onSave: (payload: Omit<Beneficiary, 'id'>, editingId: number | null) => void;
}) {
  const t = UI_TEXT[lang];
  const [name, setName] = useState(editing?.name ?? '');
  const [department, setDepartment] = useState(editing?.department ?? '');
  const [phone, setPhone] = useState(editing?.phone ?? '');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [error, setError] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(lang === 'ar' ? 'اسم المستفيد مطلوب.' : 'Beneficiary name is required.');
      return;
    }
    try {
      onSave(
        {
          name: name.trim(),
          department: department.trim(),
          phone: phone.trim(),
          notes: notes.trim(),
        },
        editing ? editing.id : null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  };

  return (
    <ModalShell title={editing ? t.editBeneficiary : t.addBeneficiary} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            {t.colBeneficiary} *
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t.colDepartment}
            </label>
            <input
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t.colPhone}
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            {t.colNotes}
          </label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
          />
        </div>
        {error && <div className="text-xs font-semibold text-rose-500">{error}</div>}
        <div className="flex justify-end gap-3 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            className="rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-500"
          >
            {t.save}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function DeviceHistoryModal({
  lang,
  asset,
  beneficiaryHistory,
  maintenanceLogs,
  onClose,
}: {
  lang: Language;
  asset: Asset;
  beneficiaryHistory: BeneficiaryHistoryEntry[];
  maintenanceLogs: MaintenanceLog[];
  onClose: () => void;
}) {
  const t = UI_TEXT[lang];
  const isAr = lang === 'ar';

  return (
    <ModalShell
      title={`${t.deviceHistory} — ${asset.serial_number}`}
      onClose={onClose}
      wide
    >
      <div className="space-y-5">
        {/* Device Summary Header */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#0B111B]">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <DeviceIcon designation={asset.designation} />
            <span>{asset.designation}</span>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-mono-tabular">
              {t.colSerial}: <strong>{asset.serial_number}</strong>
            </span>
            <span>
              {t.colStatus}:{' '}
              <strong className={STATUS_TEXT_COLOR[asset.status]}>
                {formatStatus(asset.status, lang)}
              </strong>
            </span>
            <span>
              {t.colBeneficiary}: <strong>{asset.beneficiary || '—'}</strong>
            </span>
            {asset.c12_voucher_no && (
              <span className="font-mono-tabular">
                {t.colC12}: <strong>{asset.c12_voucher_no}</strong>
              </span>
            )}
          </div>
        </div>

        {/* Beneficiaries History */}
        <div>
          <h4 className="mb-2 text-xs font-bold text-teal-600 dark:text-teal-400">
            {isAr
              ? `سجل المستفيدين السابقين والحالي (${beneficiaryHistory.length})`
              : `Beneficiary Assignment History (${beneficiaryHistory.length})`}
          </h4>
          {beneficiaryHistory.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-800">
              {isAr
                ? 'لا يوجد سجل مستفيدين مسجل لهذا الجهاز بعد.'
                : 'No beneficiary history recorded for this device yet.'}
            </div>
          ) : (
            <div className="space-y-2">
              {beneficiaryHistory.map((h) => {
                const current = !h.unassigned_at;
                return (
                  <div
                    key={h.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs dark:border-slate-800"
                  >
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {h.beneficiary_name}
                    </div>
                    <div className="flex items-center gap-2 font-mono-tabular text-slate-500 dark:text-slate-400">
                      <span>{h.assigned_at}</span>
                      <span>←</span>
                      <span
                        className={
                          current
                            ? 'font-bold text-teal-600 dark:text-teal-400'
                            : ''
                        }
                      >
                        {current
                          ? isAr
                            ? 'المستفيد الحالي'
                            : 'Current'
                          : h.unassigned_at}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Maintenance Periods History */}
        <div>
          <h4 className="mb-2 text-xs font-bold text-amber-600 dark:text-amber-400">
            {isAr
              ? `فترات الصيانة المسجلة (${maintenanceLogs.length})`
              : `Maintenance Periods (${maintenanceLogs.length})`}
          </h4>
          {maintenanceLogs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-800">
              {isAr
                ? 'لم يدخل هذا الجهاز أي فترة صيانة مسجلة.'
                : 'No maintenance periods logged for this device.'}
            </div>
          ) : (
            <div className="space-y-2">
              {maintenanceLogs.map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs dark:border-slate-800"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {m.description}
                    </span>
                    <span
                      className={`font-semibold ${
                        m.status === 'مفتوح'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {m.status === 'مفتوح'
                        ? isAr
                          ? 'مفتوح (جارية)'
                          : 'Open (Ongoing)'
                        : isAr
                          ? 'منجز'
                          : 'Resolved'}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                    <span className="font-mono-tabular">
                      {m.issue_date} →{' '}
                      {m.resolved_date || (isAr ? 'جارية' : 'Ongoing')}
                    </span>
                    <span className="font-mono-tabular">
                      {isAr ? 'التكلفة' : 'Cost'}: {m.cost.toFixed(2)}
                    </span>
                  </div>
                  {m.action_taken && (
                    <div className="mt-1 text-slate-600 dark:text-slate-300">
                      {isAr ? 'الإجراء' : 'Action'}: {m.action_taken}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white"
          >
            {isAr ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

function OpenTicketModal({
  lang,
  assets,
  onClose,
  onSubmit,
}: {
  lang: Language;
  assets: Asset[];
  onClose: () => void;
  onSubmit: (
    assetId: number,
    issueDate: string,
    description: string,
    actionTaken: string,
    cost: number
  ) => void;
}) {
  const t = UI_TEXT[lang];
  const [assetId, setAssetId] = useState<number>(assets[0]?.id ?? 0);
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [actionTaken, setActionTaken] = useState('');
  const [cost, setCost] = useState('0');
  const [err, setErr] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetId) {
      setErr(
        lang === 'ar'
          ? 'يرجى إضافة عتاد أولاً.'
          : 'Please add an asset first.'
      );
      return;
    }
    if (!description.trim()) {
      setErr(
        lang === 'ar'
          ? 'وصف العطل مطلوب.'
          : 'Issue description is required.'
      );
      return;
    }
    onSubmit(assetId, issueDate, description.trim(), actionTaken.trim(), Number(cost) || 0);
  };

  return (
    <ModalShell title={t.newTicket} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            {lang === 'ar' ? 'العتاد' : 'Asset'}
          </label>
          <select
            value={assetId}
            onChange={(e) => setAssetId(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
          >
            {assets.length === 0 ? (
              <option value={0}>—</option>
            ) : (
              assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.serial_number} — {a.designation}
                </option>
              ))
            )}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            {lang === 'ar' ? 'تاريخ العطل' : 'Issue Date'}
          </label>
          <input
            type="date"
            value={issueDate}
            onChange={(e) => setIssueDate(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            {lang === 'ar' ? 'وصف العطل *' : 'Description *'}
          </label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {lang === 'ar' ? 'الإجراء الأولي' : 'Initial Action'}
            </label>
            <input
              value={actionTaken}
              onChange={(e) => setActionTaken(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {lang === 'ar' ? 'التكلفة' : 'Cost'}
            </label>
            <input
              type="number"
              step="0.01"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
            />
          </div>
        </div>
        {err && <div className="text-xs font-semibold text-rose-500">{err}</div>}
        <div className="flex justify-end gap-3 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            className="rounded-lg bg-amber-500 px-5 py-2 text-xs font-semibold text-slate-950"
          >
            {t.save}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function ResolveTicketModal({
  lang,
  ticket,
  asset,
  onClose,
  onSubmit,
}: {
  lang: Language;
  ticket: MaintenanceLog;
  asset?: Asset;
  onClose: () => void;
  onSubmit: (ticket: MaintenanceLog, actionTaken: string, cost: number) => void;
}) {
  const t = UI_TEXT[lang];
  const [actionTaken, setActionTaken] = useState(ticket.action_taken || '');
  const [cost, setCost] = useState(String(ticket.cost ?? 0));
  const [err, setErr] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTaken.trim()) {
      setErr(
        lang === 'ar' ? 'يرجى كتابة الإجراء المتخذ.' : 'Action taken is required.'
      );
      return;
    }
    onSubmit(ticket, actionTaken.trim(), Number(cost) || 0);
  };

  return (
    <ModalShell title={t.resolveTicket} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div className="text-xs font-semibold text-teal-600 dark:text-teal-400">
          {asset ? `${asset.serial_number} — ${asset.designation}` : `#${ticket.asset_id}`}
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            {lang === 'ar' ? 'الإجراء المتخذ / الإصلاح *' : 'Action Taken *'}
          </label>
          <input
            value={actionTaken}
            onChange={(e) => setActionTaken(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            {lang === 'ar' ? 'التكلفة النهائية' : 'Final Cost'}
          </label>
          <input
            type="number"
            step="0.01"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
          />
        </div>
        {err && <div className="text-xs font-semibold text-rose-500">{err}</div>}
        <div className="flex justify-end gap-3 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            className="rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white"
          >
            {lang === 'ar' ? 'إغلاق واستعادة الحالة' : 'Resolve & Restore'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function EditProfileModal({
  lang,
  profile,
  onClose,
  onSave,
}: {
  lang: Language;
  profile: UserAccount;
  onClose: () => void;
  onSave: (updated: UserAccount) => void;
}) {
  const t = UI_TEXT[lang];
  const [firstName, setFirstName] = useState(profile.firstName);
  const [lastName, setLastName] = useState(profile.lastName);
  const [role, setRole] = useState(profile.role);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [err, setErr] = useState('');
  const photoRef = useRef<HTMLInputElement | null>(null);

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressAvatarFile(file);
      setAvatarUrl(compressed);
      setErr('');
    } catch {
      setErr(lang === 'ar' ? 'تعذر قراءة الصورة.' : 'Failed to load photo.');
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) {
      setErr(lang === 'ar' ? 'الاسم واللقب مطلوبان.' : 'First and last name are required.');
      return;
    }
    onSave({
      ...profile,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      role: role.trim(),
      avatarUrl,
    });
  };

  return (
    <ModalShell
      title={lang === 'ar' ? 'تعديل الملف الشخصي والصورة' : 'Edit Profile & Photo'}
      onClose={onClose}
    >
      <input
        ref={photoRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePhoto}
      />
      <form onSubmit={submit} className="space-y-4">
        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B111B]">
          <AvatarBadge
            avatarUrl={avatarUrl}
            firstName={firstName}
            lastName={lastName}
            size="lg"
          />
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => photoRef.current?.click()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131D2E] dark:text-slate-200"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>{lang === 'ar' ? 'تغيير الصورة الشخصية' : 'Change Profile Photo'}</span>
            </button>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {AVATAR_PRESET_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-label={key}
                  onClick={() => setAvatarUrl(key)}
                  className={`h-6 w-6 rounded-full bg-gradient-to-br ${AVATAR_GRADIENTS[key]} ${
                    avatarUrl === key ? 'ring-2 ring-teal-500 ring-offset-2 dark:ring-offset-[#0B111B]' : 'opacity-75'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {lang === 'ar' ? 'الاسم *' : 'First Name *'}
            </label>
            <input
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {lang === 'ar' ? 'اللقب *' : 'Last Name *'}
            </label>
            <input
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            {lang === 'ar' ? 'الصفة الوظيفية' : 'Role / Job Title'}
          </label>
          <input
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
          />
        </div>

        {err && <div className="text-xs font-semibold text-rose-500">{err}</div>}
        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            className="rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-500"
          >
            {t.save}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

