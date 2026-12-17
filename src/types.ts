export type AssetStatus =
  | 'في المخزن'
  | 'قيد الاستغلال'
  | 'قيد الصيانة'
  | 'خارج الخدمة';

export type MaintenanceStatus = 'مفتوح' | 'منجز';

export type Language = 'ar' | 'en';
export type ThemeMode = 'dark' | 'light';
export type ThemePreset = 'emerald' | 'sapphire' | 'graphite';
export type RouteKey = 'dashboard' | 'assets' | 'beneficiaries' | 'maintenance' | 'settings';

export const MAX_ACCOUNTS = 4;

export interface Beneficiary {
  id: number;
  name: string;
  department: string;
  phone: string;
  notes: string;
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
}

export interface BeneficiaryHistoryEntry {
  id: number;
  asset_id: number;
  beneficiary_name: string;
  assigned_at: string;
  unassigned_at: string;
}

export interface MaintenanceLog {
  id: number;
  asset_id: number;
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
}

export interface AppSettings {
  theme: ThemeMode;
  preset: ThemePreset;
  language: Language;
  breathingEnabled: boolean;
}

export interface SnsiStoreState {
  nextAssetId: number;
  nextMaintenanceId: number;
  nextBeneficiaryId: number;
  nextBenHistoryId: number;
  assets: Asset[];
  beneficiaries: Beneficiary[];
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

export const STATUS_NORMALIZE_MAP: Record<string, AssetStatus> = {
  'في المخزن': 'في المخزن',
  'in stock': 'في المخزن',
  stock: 'في المخزن',
  available: 'في المخزن',
  'قيد الاستغلال': 'قيد الاستغلال',
  assigned: 'قيد الاستغلال',
  'in use': 'قيد الاستغلال',
  active: 'قيد الاستغلال',
  'قيد الصيانة': 'قيد الصيانة',
  maintenance: 'قيد الصيانة',
  'under maintenance': 'قيد الصيانة',
  repair: 'قيد الصيانة',
  'خارج الخدمة': 'خارج الخدمة',
  retired: 'خارج الخدمة',
  decommissioned: 'خارج الخدمة',
  disposed: 'خارج الخدمة',
};

export function normalizeStatus(raw: string): AssetStatus {
  const cleaned = raw.trim().toLowerCase();
  return STATUS_NORMALIZE_MAP[cleaned] ?? 'في المخزن';
}

export function formatStatus(status: AssetStatus, lang: Language): string {
  return lang === 'ar' ? status : STATUS_EN[status];
}
