export type AssetStatus =
  | 'في المخزن'
  | 'قيد الاستغلال'
  | 'قيد الصيانة'
  | 'خارج الخدمة';

export type DeviceType =
  | 'شاشة'
  | 'وحدة مركزية'
  | 'طابعة'
  | 'لوحة مفاتيح'
  | 'فأرة'
  | 'ماسح ضوئي'
  | 'Switch'
  | 'قرص صلب'
  | 'Flash disque';

export type MaintenanceStatus = 'مفتوح' | 'منجز';

export type Language = 'ar' | 'en' | 'fr';
export type ThemeMode = 'light' | 'dark';
export type ThemePreset = 'fluent_blue' | 'excel_green';
export type RouteKey = 'assets' | 'dashboard' | 'beneficiaries' | 'suppliers' | 'maintenance' | 'settings';

export function tr(lang: Language, ar: string, en: string, fr: string): string {
  if (lang === 'en') return en;
  if (lang === 'fr') return fr;
  return ar;
}

export const MAX_ACCOUNTS = 4;
export const DEFAULT_DEVICE_TYPE: DeviceType = 'وحدة مركزية';

export const DEVICE_TYPES: DeviceType[] = [
  'شاشة',
  'وحدة مركزية',
  'طابعة',
  'لوحة مفاتيح',
  'فأرة',
  'ماسح ضوئي',
  'Switch',
  'قرص صلب',
  'Flash disque',
];

export const DEVICE_TYPE_NORMALIZE_MAP: Record<string, string> = {
  'شاشة': 'شاشة',
  monitor: 'شاشة',
  screen: 'شاشة',
  display: 'شاشة',
  ecran: 'شاشة',
  'وحدة مركزية': 'وحدة مركزية',
  uc: 'وحدة مركزية',
  pc: 'وحدة مركزية',
  desktop: 'وحدة مركزية',
  computer: 'وحدة مركزية',
  'unite centrale': 'وحدة مركزية',
  'طابعة': 'طابعة',
  printer: 'طابعة',
  imprimante: 'طابعة',
  'لوحة مفاتيح': 'لوحة مفاتيح',
  keyboard: 'لوحة مفاتيح',
  clavier: 'لوحة مفاتيح',
  'فأرة': 'فأرة',
  'فارة': 'فأرة',
  mouse: 'فأرة',
  souris: 'فأرة',
  'ماسح ضوئي': 'ماسح ضوئي',
  scanner: 'ماسح ضوئي',
  switch: 'Switch',
  'سويتش': 'Switch',
  'قرص صلب': 'قرص صلب',
  hdd: 'قرص صلب',
  ssd: 'قرص صلب',
  'hard drive': 'قرص صلب',
  'hard disk': 'قرص صلب',
  'disque dur': 'قرص صلب',
  'flash disque': 'Flash disque',
  'flash disk': 'Flash disque',
  usb: 'Flash disque',
  flash: 'Flash disque',
  'فلاش ديسك': 'Flash disque',
};

export function normalizeDeviceType(raw?: string): string {
  const cleaned = (raw ?? '').trim();
  if (!cleaned) return DEFAULT_DEVICE_TYPE;
  if (DEVICE_TYPES.includes(cleaned as DeviceType)) return cleaned;
  return DEVICE_TYPE_NORMALIZE_MAP[cleaned.toLowerCase()] ?? cleaned;
}

export interface Beneficiary {
  id: number;
  name: string;
  department: string;
  phone: string;
  notes: string;
  asset_count?: number;
}

export interface Supplier {
  id: number;
  name: string;
  contact_info: string;
  phone: string;
  notes: string;
  asset_count?: number;
}

export interface Asset {
  id: number;
  serial_number: string;
  designation: string;
  beneficiary: string;
  supplier: string;
  status: AssetStatus;
  receipt_date: string;
  c12_voucher_no: string;
  device_type: string;
}

export interface BeneficiaryHistoryEntry {
  id: number;
  asset_id: number;
  beneficiary_name: string;
  assigned_at: string;
  unassigned_at: string;
  note?: string;
}

export interface MaintenanceLog {
  id: number;
  asset_id: number;
  serial_number?: string;
  designation?: string;
  device_type?: string;
  beneficiary?: string;
  asset_status?: string;
  issue_date: string;
  resolved_date?: string;
  description: string;
  action_taken: string;
  status: MaintenanceStatus;
  cost: number;
}

export interface UserAccount {
  id: string;
  firstName: string;
  lastName: string;
  username: string;
  role: string;
  avatarUrl: string;
  passwordHash: string;
  createdAt: string;
  assetCount?: number;
}

export interface AppSettings {
  theme: ThemeMode;
  preset: ThemePreset;
  language: Language;
  breathingEnabled: boolean;
  sidebarOpen?: boolean;
  backupDir?: string;
  autoBackupEnabled?: boolean;
  lastBackupAt?: string;
  lastBackupPath?: string;
}

export interface SnsiStoreState {
  nextAssetId: number;
  nextMaintenanceId: number;
  nextBeneficiaryId: number;
  nextSupplierId: number;
  nextBenHistoryId: number;
  assets: Asset[];
  beneficiaries: Beneficiary[];
  suppliers: Supplier[];
  beneficiaryHistory: BeneficiaryHistoryEntry[];
  maintenanceLogs: MaintenanceLog[];
  previousStatusMap: Record<number, AssetStatus>;
  settings: AppSettings;
}

export interface AccountEntry {
  profile: UserAccount;
  workspace: SnsiStoreState;
}

export interface MultiAccountStore {
  accounts: AccountEntry[];
  activeAccountId: string | null;
}

export interface ImportSummary {
  imported: number;
  updated: number;
  skipped: number;
  invalid: number;
}

export interface DesktopFilterOptions {
  beneficiaries: string[];
  designations: string[];
  suppliers: string[];
  c12_numbers: string[];
  device_types: string[];
}

export interface DesktopWorkspaceSnapshot {
  kpis: {
    total: number;
    assigned: number;
    in_stock: number;
    maintenance: number;
  };
  assets: Asset[];
  beneficiaries: Beneficiary[];
  suppliers?: Supplier[];
  maintenance_logs: MaintenanceLog[];
  filter_options: DesktopFilterOptions;
}

export const ASSET_STATUSES: AssetStatus[] = [
  'في المخزن',
  'قيد الاستغلال',
  'قيد الصيانة',
  'خارج الخدمة',
];

export const STATUS_EN: Record<AssetStatus, string> = {
  'في المخزن': 'In Stock',
  'قيد الاستغلال': 'Assigned',
  'قيد الصيانة': 'Maintenance',
  'خارج الخدمة': 'Retired',
};

export const STATUS_FR: Record<AssetStatus, string> = {
  'في المخزن': 'En stock',
  'قيد الاستغلال': 'Affecté',
  'قيد الصيانة': 'En maintenance',
  'خارج الخدمة': 'Hors service',
};

export const STATUS_NORMALIZE_MAP: Record<string, AssetStatus> = {
  'في المخزن': 'في المخزن',
  'in stock': 'في المخزن',
  'en stock': 'في المخزن',
  stock: 'في المخزن',
  available: 'في المخزن',
  'قيد الاستغلال': 'قيد الاستغلال',
  assigned: 'قيد الاستغلال',
  'affecté': 'قيد الاستغلال',
  affecte: 'قيد الاستغلال',
  'in use': 'قيد الاستغلال',
  active: 'قيد الاستغلال',
  'قيد الصيانة': 'قيد الصيانة',
  maintenance: 'قيد الصيانة',
  'en maintenance': 'قيد الصيانة',
  'under maintenance': 'قيد الصيانة',
  repair: 'قيد الصيانة',
  'خارج الخدمة': 'خارج الخدمة',
  retired: 'خارج الخدمة',
  'hors service': 'خارج الخدمة',
  decommissioned: 'خارج الخدمة',
  disposed: 'خارج الخدمة',
};

export function normalizeStatus(raw: string): AssetStatus {
  const cleaned = raw.trim().toLowerCase();
  return STATUS_NORMALIZE_MAP[cleaned] ?? 'في المخزن';
}

export function formatStatus(status: AssetStatus, lang: Language): string {
  if (lang === 'ar') return status;
  if (lang === 'fr') return STATUS_FR[status] ?? status;
  return STATUS_EN[status] ?? status;
}

export const DEVICE_TYPE_EN: Record<string, string> = {
  'شاشة': 'Monitor',
  'وحدة مركزية': 'Desktop PC',
  'طابعة': 'Printer',
  'لوحة مفاتيح': 'Keyboard',
  'فأرة': 'Mouse',
  'ماسح ضوئي': 'Scanner',
  Switch: 'Switch',
  'قرص صلب': 'Hard Drive',
  'Flash disque': 'USB Flash',
};

export const DEVICE_TYPE_FR: Record<string, string> = {
  'شاشة': 'Écran',
  'وحدة مركزية': 'Unité centrale',
  'طابعة': 'Imprimante',
  'لوحة مفاتيح': 'Clavier',
  'فأرة': 'Souris',
  'ماسح ضوئي': 'Scanner',
  Switch: 'Switch',
  'قرص صلب': 'Disque dur',
  'Flash disque': 'Clé USB',
};

export function formatDeviceType(raw: string, lang: Language): string {
  const key = raw || DEFAULT_DEVICE_TYPE;
  if (lang === 'ar') return key;
  if (lang === 'fr') return DEVICE_TYPE_FR[key] ?? key;
  return DEVICE_TYPE_EN[key] ?? key;
}

export function hasArabic(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text || '');
}
