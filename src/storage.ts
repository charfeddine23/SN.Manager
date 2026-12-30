import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import {
  AccountEntry,
  Asset,
  AssetStatus,
  DEFAULT_DEVICE_TYPE,
  ImportSummary,
  Language,
  MAX_ACCOUNTS,
  MultiAccountStore,
  SnsiStoreState,
  ThemePreset,
  UserAccount,
  formatStatus,
  normalizeDeviceType,
  normalizeStatus,
} from './types';

const STORAGE_KEY = 'snsi_manager_local_db_v1';
const MULTI_STORAGE_KEY = 'snsi_manager_accounts_db_v2';
const PREFS_STORAGE_KEY = 's_manager_prefs_v1';
const AUTO_BACKUP_STORAGE_KEY = 's_manager_auto_backup_latest';

export const APP_VERSION_LABEL = 'v1.0.0';
export const DEFAULT_DB_DISPLAY_PATH = 'C:\\IT_Asset_Manager\\it_assets.db';
export const DEFAULT_BACKUP_DISPLAY_DIR = 'C:\\IT_Asset_Manager\\backups';

export interface PersistedPrefs {
  language: Language;
  theme: 'light' | 'dark';
  preset: ThemePreset;
  sidebarOpen: boolean;
  rowDensity: 'comfortable' | 'compact';
  pageSize: number;
  dbPath: string;
  backupDir: string;
  autoBackupEnabled: boolean;
  lastBackupAt: string;
  lastBackupPath: string;
}

export function loadPersistedPrefs(): PersistedPrefs {
  const defaults: PersistedPrefs = {
    language: 'ar',
    theme: 'light',
    preset: 'fluent_blue',
    sidebarOpen: true,
    rowDensity: 'comfortable',
    pageSize: 25,
    dbPath: DEFAULT_DB_DISPLAY_PATH,
    backupDir: DEFAULT_BACKUP_DISPLAY_DIR,
    autoBackupEnabled: true,
    lastBackupAt: '',
    lastBackupPath: '',
  };
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return defaults;
    const p = JSON.parse(raw) as Partial<PersistedPrefs>;
    const lang: Language = p.language === 'en' ? 'en' : p.language === 'fr' ? 'fr' : 'ar';
    const validPageSize =
      p.pageSize === 0 || p.pageSize === 25 || p.pageSize === 50 || p.pageSize === 100
        ? p.pageSize
        : 25;
    return {
      language: lang,
      theme: p.theme === 'dark' ? 'dark' : 'light',
      preset: normalizePreset(p.preset),
      sidebarOpen: typeof p.sidebarOpen === 'boolean' ? p.sidebarOpen : true,
      rowDensity: p.rowDensity === 'compact' ? 'compact' : 'comfortable',
      pageSize: validPageSize,
      dbPath: typeof p.dbPath === 'string' && p.dbPath.trim() ? p.dbPath.trim() : DEFAULT_DB_DISPLAY_PATH,
      backupDir: typeof p.backupDir === 'string' && p.backupDir.trim() ? p.backupDir.trim() : DEFAULT_BACKUP_DISPLAY_DIR,
      autoBackupEnabled: typeof p.autoBackupEnabled === 'boolean' ? p.autoBackupEnabled : true,
      lastBackupAt: typeof p.lastBackupAt === 'string' ? p.lastBackupAt : '',
      lastBackupPath: typeof p.lastBackupPath === 'string' ? p.lastBackupPath : '',
    };
  } catch {
    return defaults;
  }
}

export function savePersistedPrefs(partial: Partial<PersistedPrefs>): PersistedPrefs {
  const next: PersistedPrefs = { ...loadPersistedPrefs(), ...partial };
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function writeWebAutoBackupSnapshot(
  workspace: SnsiStoreState,
  _backupDir: string
): { lastBackupAt: string; lastBackupPath: string; saved: boolean } {
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  const path = 'localStorage://s_manager_auto_backup_latest';
  let saved = false;
  try {
    localStorage.setItem(
      AUTO_BACKUP_STORAGE_KEY,
      JSON.stringify({ savedAt: stamp, backupPath: path, workspace })
    );
    saved = true;
  } catch {
    saved = false;
  }
  if (saved) {
    savePersistedPrefs({ lastBackupAt: stamp, lastBackupPath: path });
  }
  return { lastBackupAt: saved ? stamp : '', lastBackupPath: saved ? path : '', saved };
}

export const DEFAULT_WORKSPACE: SnsiStoreState = {
  nextAssetId: 1,
  nextMaintenanceId: 1,
  nextBeneficiaryId: 1,
  nextSupplierId: 1,
  nextBenHistoryId: 1,
  assets: [],
  beneficiaries: [],
  suppliers: [],
  beneficiaryHistory: [],
  maintenanceLogs: [],
  previousStatusMap: {},
  settings: {
    theme: 'light',
    preset: 'fluent_blue',
    language: 'ar',
    breathingEnabled: false,
  },
};

function normalizePreset(raw?: string): ThemePreset {
  if (raw === 'excel_green' || raw === 'emerald') return 'excel_green';
  return 'fluent_blue';
}

export function createEmptyWorkspace(
  language: Language = 'ar',
  theme: 'light' | 'dark' = 'light',
  preset: ThemePreset = 'fluent_blue'
): SnsiStoreState {
  const ws = structuredClone(DEFAULT_WORKSPACE);
  ws.settings.language = language;
  ws.settings.theme = theme;
  ws.settings.preset = preset;
  return ws;
}

function sanitizeWorkspace(raw?: Partial<SnsiStoreState>): SnsiStoreState {
  const assets = Array.isArray(raw?.assets)
    ? raw.assets.map((a) => ({
        ...a,
        device_type: normalizeDeviceType(a.device_type || DEFAULT_DEVICE_TYPE),
      }))
    : [];
  return {
    nextAssetId: typeof raw?.nextAssetId === 'number' ? raw.nextAssetId : 1,
    nextMaintenanceId: typeof raw?.nextMaintenanceId === 'number' ? raw.nextMaintenanceId : 1,
    nextBeneficiaryId: typeof raw?.nextBeneficiaryId === 'number' ? raw.nextBeneficiaryId : 1,
    nextSupplierId: typeof raw?.nextSupplierId === 'number' ? raw.nextSupplierId : 1,
    nextBenHistoryId: typeof raw?.nextBenHistoryId === 'number' ? raw.nextBenHistoryId : 1,
    assets,
    beneficiaries: Array.isArray(raw?.beneficiaries) ? raw.beneficiaries : [],
    suppliers: Array.isArray(raw?.suppliers) ? raw.suppliers : [],
    beneficiaryHistory: Array.isArray(raw?.beneficiaryHistory) ? raw.beneficiaryHistory : [],
    maintenanceLogs: Array.isArray(raw?.maintenanceLogs) ? raw.maintenanceLogs : [],
    previousStatusMap: raw?.previousStatusMap ?? {},
    settings: {
      theme: raw?.settings?.theme === 'dark' ? 'dark' : 'light',
      preset: normalizePreset(raw?.settings?.preset),
      language:
        raw?.settings?.language === 'en'
          ? 'en'
          : raw?.settings?.language === 'fr'
            ? 'fr'
            : 'ar',
      breathingEnabled: false,
      sidebarOpen: raw?.settings?.sidebarOpen,
      backupDir: raw?.settings?.backupDir,
      autoBackupEnabled: raw?.settings?.autoBackupEnabled,
      lastBackupAt: raw?.settings?.lastBackupAt,
      lastBackupPath: raw?.settings?.lastBackupPath,
    },
  };
}

export function loadMultiStore(): MultiAccountStore {
  try {
    const rawMulti = localStorage.getItem(MULTI_STORAGE_KEY);
    if (rawMulti) {
      const parsed = JSON.parse(rawMulti) as Partial<MultiAccountStore>;
      const accounts: AccountEntry[] = Array.isArray(parsed.accounts)
        ? parsed.accounts.slice(0, MAX_ACCOUNTS).map((entry, idx) => ({
            profile: {
              id: entry.profile?.id || `acc_${idx + 1}`,
              firstName: entry.profile?.firstName || 'User',
              lastName: entry.profile?.lastName || '',
              username: entry.profile?.username || `user${idx + 1}`,
              role: entry.profile?.role || '',
              avatarUrl: entry.profile?.avatarUrl || 'preset:sapphire',
              passwordHash: entry.profile?.passwordHash || '',
              createdAt: entry.profile?.createdAt || '',
            },
            workspace: sanitizeWorkspace(entry.workspace),
          }))
        : [];
      return {
        accounts,
        activeAccountId: accounts.length > 0 ? accounts[0].profile.id : null,
      };
    }

    const rawLegacy = localStorage.getItem(STORAGE_KEY);
    if (rawLegacy) {
      const legacy = JSON.parse(rawLegacy) as Partial<SnsiStoreState> & {
        onboardingCompleted?: boolean;
        userAccount?: Partial<UserAccount> | null;
      };
      const hasData =
        Boolean(legacy.userAccount) ||
        Boolean(legacy.onboardingCompleted) ||
        (Array.isArray(legacy.assets) && legacy.assets.length > 0);
      if (hasData) {
        const ws = sanitizeWorkspace(legacy);
        const migratedId = 'acc_1';
        const profile: UserAccount = {
          id: migratedId,
          firstName: legacy.userAccount?.firstName || 'مدير',
          lastName: legacy.userAccount?.lastName || 'النظام',
          username: legacy.userAccount?.username || 'admin',
          role: legacy.userAccount?.role || '',
          avatarUrl: legacy.userAccount?.avatarUrl || 'preset:sapphire',
          passwordHash: legacy.userAccount?.passwordHash || '',
          createdAt:
            legacy.userAccount?.createdAt ||
            new Date().toISOString().slice(0, 16).replace('T', ' '),
        };
        const migrated: MultiAccountStore = {
          accounts: [{ profile, workspace: ws }],
          activeAccountId: migratedId,
        };
        saveMultiStore(migrated);
        return migrated;
      }
    }
  } catch {
    // Fallback default direct-entry store
  }
  const defaultProfile: UserAccount = {
    id: 'acc_1',
    firstName: 'مدير',
    lastName: 'النظام',
    username: 'admin',
    role: 'مسؤول الحظيرة المعلوماتية',
    avatarUrl: 'preset:sapphire',
    passwordHash: '',
    createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
  };
  return {
    accounts: [{ profile: defaultProfile, workspace: createEmptyWorkspace('ar', 'light', 'fluent_blue') }],
    activeAccountId: defaultProfile.id,
  };
}

export function saveMultiStore(store: MultiAccountStore): void {
  try {
    localStorage.setItem(MULTI_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota issues
  }
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function fnv1aHash(saltHex: string, password: string): string {
  let acc = 2166136261;
  const input = `${saltHex}:${password}`;
  for (let i = 0; i < input.length; i += 1) {
    acc ^= input.charCodeAt(i);
    acc = Math.imul(acc, 16777619);
  }
  return (acc >>> 0).toString(16);
}

export async function hashPassword(password: string): Promise<string> {
  const saltBytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(saltBytes);
  } else {
    for (let i = 0; i < saltBytes.length; i += 1) {
      saltBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const saltHex = Array.from(saltBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derived = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes as unknown as BufferSource,
        iterations: 100000,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    const hashHex = Array.from(new Uint8Array(derived), (b) =>
      b.toString(16).padStart(2, '0')
    ).join('');
    return `pbkdf2$${saltHex}$${hashHex}`;
  }
  return `fnv1a$${saltHex}$${fnv1aHash(saltHex, password)}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash) return true;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [scheme, saltHex, expected] = parts;
  if (scheme === 'fnv1a') {
    return fnv1aHash(saltHex, password) === expected;
  }
  if (scheme === 'pbkdf2' && typeof crypto !== 'undefined' && crypto.subtle) {
    const enc = new TextEncoder();
    const saltBytes = hexToBytes(saltHex);
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derived = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes as unknown as BufferSource,
        iterations: 100000,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    const hashHex = Array.from(new Uint8Array(derived), (b) =>
      b.toString(16).padStart(2, '0')
    ).join('');
    return hashHex === expected;
  }
  return false;
}

export async function compressAvatarFile(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file'));
    el.src = dataUrl;
  });

  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;

  const side = Math.min(img.width, img.height);
  const sx = (img.width - side) / 2;
  const sy = (img.height - side) / 2;
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.84);
}

const KEY_ALIASES: Record<keyof Omit<Asset, 'id'>, string[]> = {
  serial_number: ['serial_number', 'الرقم التسلسلي', 'serial', 'sn'],
  designation: ['designation', 'التعيين', 'name', 'description'],
  device_type: ['device_type', 'صنف الجهاز', 'category', 'type'],
  beneficiary: ['beneficiary', 'المستفيد'],
  supplier: ['supplier', 'المزود', 'vendor'],
  status: ['status', 'الحالة'],
  receipt_date: ['receipt_date', 'تاريخ الاستلام', 'date'],
  c12_voucher_no: [
    'c12_voucher_no',
    'رقم سند ال C12',
    'رقم سند الـ C12',
    'رقم سند C12',
    'c12',
  ],
};

function extractField(obj: Record<string, unknown>, field: keyof Omit<Asset, 'id'>): string {
  for (const alias of KEY_ALIASES[field]) {
    if (obj[alias] !== undefined && obj[alias] !== null) {
      return String(obj[alias]).trim();
    }
  }
  const lowered = new Map<string, unknown>();
  for (const [k, v] of Object.entries(obj)) {
    lowered.set(k.trim().toLowerCase(), v);
  }
  for (const alias of KEY_ALIASES[field]) {
    const val = lowered.get(alias.toLowerCase());
    if (val !== undefined && val !== null) {
      return String(val).trim();
    }
  }
  return '';
}

export interface ParsedJsonImport {
  validRecords: Omit<Asset, 'id'>[];
  invalidCount: number;
  inFileSkipped: number;
  duplicateSerials: string[];
  fileName?: string;
}

export function analyzeJsonImport(rawText: string, existingAssets: Asset[]): ParsedJsonImport {
  const cleaned = rawText.replace(/^\uFEFF/, '');
  const parsed: unknown = JSON.parse(cleaned);
  if (!Array.isArray(parsed)) {
    throw new Error('JSON must be an array ([...]) of asset objects.');
  }

  const existingSerialSet = new Set(existingAssets.map((a) => a.serial_number));
  const seenInFile = new Set<string>();
  const validRecords: Omit<Asset, 'id'>[] = [];
  const duplicateSerials: string[] = [];
  let invalidCount = 0;
  let inFileSkipped = 0;

  for (const item of parsed) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      invalidCount += 1;
      continue;
    }
    const record = item as Record<string, unknown>;
    const serial_number = extractField(record, 'serial_number');
    const designation = extractField(record, 'designation');
    const rawStatus = extractField(record, 'status');

    if (!serial_number || !designation || !rawStatus) {
      invalidCount += 1;
      continue;
    }
    if (seenInFile.has(serial_number)) {
      inFileSkipped += 1;
      continue;
    }
    seenInFile.add(serial_number);

    if (existingSerialSet.has(serial_number)) {
      duplicateSerials.push(serial_number);
    }

    const rawType = extractField(record, 'device_type');
    validRecords.push({
      serial_number,
      designation,
      device_type: normalizeDeviceType(rawType || DEFAULT_DEVICE_TYPE),
      beneficiary: extractField(record, 'beneficiary'),
      supplier: extractField(record, 'supplier'),
      status: normalizeStatus(rawStatus),
      receipt_date: extractField(record, 'receipt_date'),
      c12_voucher_no: extractField(record, 'c12_voucher_no'),
    });
  }

  return { validRecords, invalidCount, inFileSkipped, duplicateSerials };
}

export function applyJsonImport(
  store: SnsiStoreState,
  analysis: ParsedJsonImport,
  duplicatePolicy: 'skip' | 'update'
): { nextStore: SnsiStoreState; summary: ImportSummary } {
  const assetsCopy = store.assets.map((a) => ({ ...a }));
  const beneficiariesCopy = store.beneficiaries.map((b) => ({ ...b }));
  const suppliersCopy = (store.suppliers ?? []).map((s) => ({ ...s }));
  const benHistCopy = store.beneficiaryHistory.map((h) => ({ ...h }));
  const knownBenNames = new Set(beneficiariesCopy.map((b) => b.name));
  const knownSupNames = new Set(suppliersCopy.map((s) => s.name));
  const bySerial = new Map(assetsCopy.map((a, idx) => [a.serial_number, idx]));
  let nextId = store.nextAssetId;
  let nextBenId = store.nextBeneficiaryId;
  let nextSupId = store.nextSupplierId ?? 1;
  let nextHistId = store.nextBenHistoryId;

  let imported = 0;
  let updated = 0;
  let skipped = analysis.inFileSkipped;
  const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');

  const ensureBeneficiary = (name: string) => {
    const clean = name.trim();
    if (clean && !knownBenNames.has(clean)) {
      knownBenNames.add(clean);
      beneficiariesCopy.push({
        id: nextBenId++,
        name: clean,
        department: '',
        phone: '',
        notes: '',
      });
    }
  };

  const ensureSupplier = (name: string) => {
    const clean = name.trim();
    if (clean && !knownSupNames.has(clean)) {
      knownSupNames.add(clean);
      suppliersCopy.push({
        id: nextSupId++,
        name: clean,
        contact_info: '',
        phone: '',
        notes: '',
      });
    }
  };

  const syncBenHistory = (assetId: number, oldBen: string, newBen: string, fallbackDate: string) => {
    if (oldBen.trim() === newBen.trim()) return;
    for (const h of benHistCopy) {
      if (h.asset_id === assetId && !h.unassigned_at) {
        h.unassigned_at = nowStr;
      }
    }
    if (newBen.trim()) {
      benHistCopy.unshift({
        id: nextHistId++,
        asset_id: assetId,
        beneficiary_name: newBen.trim(),
        assigned_at: fallbackDate || nowStr,
        unassigned_at: '',
      });
    }
  };

  for (const rec of analysis.validRecords) {
    const existingIdx = bySerial.get(rec.serial_number);
    if (existingIdx !== undefined) {
      if (duplicatePolicy === 'update') {
        const oldBen = assetsCopy[existingIdx].beneficiary;
        ensureBeneficiary(rec.beneficiary);
        ensureSupplier(rec.supplier);
        assetsCopy[existingIdx] = {
          ...assetsCopy[existingIdx],
          designation: rec.designation,
          device_type: normalizeDeviceType(rec.device_type),
          beneficiary: rec.beneficiary,
          supplier: rec.supplier,
          status: rec.status as AssetStatus,
          receipt_date: rec.receipt_date,
          c12_voucher_no: rec.c12_voucher_no,
        };
        syncBenHistory(assetsCopy[existingIdx].id, oldBen, rec.beneficiary, nowStr);
        updated += 1;
      } else {
        skipped += 1;
      }
    } else {
      ensureBeneficiary(rec.beneficiary);
      ensureSupplier(rec.supplier);
      const created: Asset = { id: nextId++, ...rec };
      assetsCopy.unshift(created);
      bySerial.set(rec.serial_number, 0);
      if (rec.beneficiary.trim()) {
        benHistCopy.unshift({
          id: nextHistId++,
          asset_id: created.id,
          beneficiary_name: rec.beneficiary.trim(),
          assigned_at: rec.receipt_date || nowStr,
          unassigned_at: '',
        });
      }
      imported += 1;
    }
  }

  return {
    nextStore: {
      ...store,
      nextAssetId: nextId,
      nextBeneficiaryId: nextBenId,
      nextSupplierId: nextSupId,
      nextBenHistoryId: nextHistId,
      assets: assetsCopy,
      beneficiaries: beneficiariesCopy,
      suppliers: suppliersCopy,
      beneficiaryHistory: benHistCopy,
    },
    summary: {
      imported,
      updated,
      skipped,
      invalid: analysis.invalidCount,
    },
  };
}

export const HEADERS_AR = [
  'الرقم',
  'الرقم التسلسلي',
  'التعيين',
  'صنف الجهاز',
  'المستفيد',
  'المزود',
  'الحالة',
  'تاريخ الاستلام',
  'رقم سند ال C12',
];

export const HEADERS_EN = [
  'ID',
  'Serial Number',
  'Designation',
  'Device Type',
  'Beneficiary',
  'Supplier',
  'Status',
  'Receipt Date',
  'C12 Voucher No',
];

export const HEADERS_FR = [
  'ID',
  'N° de série',
  'Désignation',
  'Type d’appareil',
  'Bénéficiaire',
  'Fournisseur',
  'Statut',
  'Date de réception',
  'N° Bon C12',
];

export function downloadAssetsCsv(assets: Asset[]): void {
  const escape = (v: string | number) => {
    const s = String(v ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const rows = [
    HEADERS_AR.join(','),
    ...assets.map((a) =>
      [
        a.id,
        a.serial_number,
        a.designation,
        a.device_type || DEFAULT_DEVICE_TYPE,
        a.beneficiary,
        a.supplier,
        a.status,
        a.receipt_date,
        a.c12_voucher_no,
      ]
        .map(escape)
        .join(',')
    ),
  ];
  const blob = new Blob(['\uFEFF' + rows.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerDownload(blob, 'it_assets_export.csv');
}

export function downloadAssetsExcel(assets: Asset[]): void {
  const sheetRows = assets.map((a) => ({
    [HEADERS_AR[0]]: a.id,
    [HEADERS_AR[1]]: a.serial_number,
    [HEADERS_AR[2]]: a.designation,
    [HEADERS_AR[3]]: a.device_type || DEFAULT_DEVICE_TYPE,
    [HEADERS_AR[4]]: a.beneficiary,
    [HEADERS_AR[5]]: a.supplier,
    [HEADERS_AR[6]]: a.status,
    [HEADERS_AR[7]]: a.receipt_date,
    [HEADERS_AR[8]]: a.c12_voucher_no,
  }));
  const ws = XLSX.utils.json_to_sheet(sheetRows, { header: HEADERS_AR });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'IT Assets');
  XLSX.writeFile(wb, 'it_assets_export.xlsx');
}

export function downloadAssetsPdf(
  assets: Asset[],
  lang: Language,
  filterSummary: string
): void {
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';
  const W = 1754;
  const H = 1240;
  const marginX = 48;
  const marginY = 48;
  const contentW = W - marginX * 2; // 1658
  const rowsPerPage = 19;
  const totalPages = Math.max(1, Math.ceil(assets.length / rowsPerPage));

  const baseHeaders = isAr ? HEADERS_AR : isFr ? HEADERS_FR : HEADERS_EN;
  const baseWidths = [74, 210, 290, 174, 210, 180, 170, 160, 190]; // Sum = 1658
  const colOrder = isAr ? [8, 7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7, 8];

  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

  const truncateFit = (ctx: CanvasRenderingContext2D, text: string, maxW: number): string => {
    const clean = (text || '—').trim() || '—';
    if (ctx.measureText(clean).width <= maxW) return clean;
    let lo = 0;
    let hi = clean.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (ctx.measureText(clean.slice(0, mid) + '…').width <= maxW) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }
    return clean.slice(0, Math.max(1, lo)) + '…';
  };

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) break;

    ctx.fillStyle = '#fcfcfd';
    ctx.fillRect(0, 0, W, H);
    ctx.direction = isAr ? 'rtl' : 'ltr';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#161d29';
    ctx.font = '700 26px "IBM Plex Sans Arabic", "IBM Plex Sans", "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = isAr ? 'right' : 'left';
    const title = isAr
      ? 'S Manager — سجل جرد عتاد الإعلام الآلي (A4 عرضي)'
      : isFr
        ? 'S Manager — Registre d’inventaire du matériel (A4 Paysage)'
        : 'S Manager — IT Assets Inventory Registry (A4 Landscape)';
    ctx.fillText(title, isAr ? W - marginX : marginX, marginY + 18);

    ctx.fillStyle = '#66758a';
    ctx.font = '500 16px "IBM Plex Sans Arabic", "IBM Plex Sans", "Segoe UI", Tahoma, sans-serif';
    const metaText = isAr
      ? `التاريخ: ${stamp}  |  عدد السجلات: ${assets.length}${filterSummary ? `  |  ${filterSummary}` : ''}`
      : isFr
        ? `Généré le : ${stamp}  |  Équipements : ${assets.length}${filterSummary ? `  |  ${filterSummary}` : ''}`
        : `Generated: ${stamp}  |  Records: ${assets.length}${filterSummary ? `  |  ${filterSummary}` : ''}`;
    ctx.fillText(metaText, isAr ? W - marginX : marginX, marginY + 50);

    ctx.fillStyle = '#1d68b8';
    ctx.fillRect(marginX, marginY + 72, contentW, 2.5);

    const tableTop = marginY + 90;
    const headerH = 46;
    const rowH = 47;

    ctx.fillStyle = '#f3f5f8';
    ctx.fillRect(marginX, tableTop, contentW, headerH);

    let curX = marginX;
    ctx.font = '600 15px "IBM Plex Sans Arabic", "IBM Plex Sans", "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = 'center';
    for (const colIdx of colOrder) {
      const cw = baseWidths[colIdx];
      ctx.fillStyle = '#414e63';
      ctx.fillText(baseHeaders[colIdx], curX + cw / 2, tableTop + headerH / 2);
      ctx.strokeStyle = '#dce3ec';
      ctx.lineWidth = 1;
      ctx.strokeRect(curX, tableTop, cw, headerH);
      curX += cw;
    }

    const slice = assets.slice(pageIdx * rowsPerPage, (pageIdx + 1) * rowsPerPage);
    slice.forEach((a, idx) => {
      const y = tableTop + headerH + idx * rowH;
      ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f7f9fc';
      ctx.fillRect(marginX, y, contentW, rowH);

      const vals = [
        String(a.id),
        a.serial_number,
        a.designation,
        a.device_type || DEFAULT_DEVICE_TYPE,
        a.beneficiary || '—',
        a.supplier || '—',
        formatStatus(a.status, lang),
        a.receipt_date || '—',
        a.c12_voucher_no || '—',
      ];

      let cx = marginX;
      ctx.font = '400 14.5px "IBM Plex Sans Arabic", "IBM Plex Sans", "Segoe UI", sans-serif';
      for (const colIdx of colOrder) {
        const cw = baseWidths[colIdx];
        ctx.fillStyle = '#161d29';
        ctx.fillText(truncateFit(ctx, vals[colIdx], cw - 12), cx + cw / 2, y + rowH / 2);
        ctx.strokeStyle = '#e8edf3';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx, y, cw, rowH);
        cx += cw;
      }
    });

    ctx.fillStyle = '#66758a';
    ctx.font = '500 14px "IBM Plex Sans Arabic", "IBM Plex Sans", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      isAr
        ? `صفحة ${pageIdx + 1} من ${totalPages} — S Manager`
        : isFr
          ? `Page ${pageIdx + 1} sur ${totalPages} — S Manager`
          : `Page ${pageIdx + 1} of ${totalPages} — S Manager`,
      W / 2,
      H - 26
    );

    const imgData = canvas.toDataURL('image/png');
    if (pageIdx > 0) pdf.addPage('a4', 'landscape');
    pdf.addImage(imgData, 'PNG', 0, 0, 297, 210);
  }

  pdf.save('it_assets_a4_landscape.pdf');
}

export function downloadDatabaseBackup(store: SnsiStoreState): void {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const blob = new Blob([JSON.stringify(store, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, `s_manager_backup_${stamp}.json`);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
