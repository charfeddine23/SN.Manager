import {
  Asset,
  BeneficiaryHistoryEntry,
  DesktopWorkspaceSnapshot,
  ImportSummary,
  Language,
  MaintenanceLog,
  ThemeMode,
  ThemePreset,
} from './types';

export interface BridgeResult<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface DesktopAccountDTO {
  id: string;
  firstName: string;
  lastName: string;
  username: string;
  role: string;
  avatarUrl: string;
  language: Language;
  theme: ThemeMode;
  preset: ThemePreset;
  breathingEnabled: boolean;
  createdAt: string;
  assetCount: number;
}

export interface DesktopAppSettingsDTO {
  db_path?: string;
  default_db_path?: string;
  backup_dir: string;
  default_backup_dir: string;
  auto_backup_enabled: boolean;
  last_backup_at: string;
  last_backup_path: string;
  sidebar_open: boolean;
  language: Language;
  theme: ThemeMode;
  preset: ThemePreset;
}

export interface BackupMetaDTO {
  last_backup_at: string;
  last_backup_path: string;
  auto_backup_error?: string;
}

export interface DesktopBootstrapDTO {
  app_name: string;
  version: string;
  db_path: string;
  is_connected: boolean;
  is_fallback: boolean;
  resolution_note: string;
  max_accounts: number;
  device_types: string[];
  accounts: DesktopAccountDTO[];
  active_account_id: string | null;
  workspace?: DesktopWorkspaceSnapshot | null;
  has_default_admin_notice: boolean;
  default_admin_username: string;
  is_fullscreen: boolean;
  settings?: DesktopAppSettingsDTO;
}

export interface DesktopJsonAnalysisDTO {
  cancelled: boolean;
  file_name?: string;
  valid_count?: number;
  invalid_count?: number;
  in_file_skipped?: number;
  duplicate_serials?: string[];
}

export interface PyWebViewApi {
  get_bootstrap: () => Promise<BridgeResult<DesktopBootstrapDTO>>;
  toggle_fullscreen: () => Promise<BridgeResult<{ is_fullscreen: boolean }>>;
  set_fullscreen: (enabled: boolean) => Promise<BridgeResult<{ is_fullscreen: boolean }>>;
  get_fullscreen: () => Promise<BridgeResult<{ is_fullscreen: boolean }>>;
  list_accounts: () => Promise<BridgeResult<DesktopAccountDTO[]>>;
  unlock_account: (
    accountId: string,
    password: string
  ) => Promise<
    BridgeResult<{
      account: DesktopAccountDTO;
      workspace: DesktopWorkspaceSnapshot;
      has_default_admin_notice: boolean;
    }>
  >;
  lock_session: () => Promise<BridgeResult<{ locked: boolean }>>;
  create_account: (payload: {
    firstName: string;
    lastName: string;
    username: string;
    password: string;
    role: string;
    avatarUrl: string;
    language: Language;
    theme: ThemeMode;
    preset: ThemePreset;
  }) => Promise<
    BridgeResult<{
      account: DesktopAccountDTO;
      accounts: DesktopAccountDTO[];
      workspace: DesktopWorkspaceSnapshot;
    }>
  >;
  update_profile: (payload: {
    firstName: string;
    lastName: string;
    role: string;
    avatarUrl: string;
  }) => Promise<
    BridgeResult<{
      account: DesktopAccountDTO | null;
      accounts: DesktopAccountDTO[];
    }>
  >;
  change_password: (
    currentPassword: string,
    newPassword: string
  ) => Promise<BridgeResult<{ has_default_admin_notice: boolean }>>;
  update_preferences: (prefs: {
    language?: Language;
    theme?: ThemeMode;
    preset?: ThemePreset;
    breathingEnabled?: boolean;
    sidebarOpen?: boolean;
  }) => Promise<
    BridgeResult<{ account: DesktopAccountDTO | null; settings?: DesktopAppSettingsDTO }>
  >;
  delete_account: (
    accountId: string
  ) => Promise<
    BridgeResult<{
      accounts: DesktopAccountDTO[];
      has_default_admin_notice: boolean;
    }>
  >;
  get_workspace_data: () => Promise<BridgeResult<DesktopWorkspaceSnapshot>>;
  create_asset: (
    payload: Omit<Asset, 'id'>
  ) => Promise<
    BridgeResult<{ id: number; workspace: DesktopWorkspaceSnapshot; backup_meta?: BackupMetaDTO }>
  >;
  update_asset: (
    assetId: number,
    payload: Omit<Asset, 'id'>
  ) => Promise<BridgeResult<{ workspace: DesktopWorkspaceSnapshot; backup_meta?: BackupMetaDTO }>>;
  delete_asset: (
    assetId: number
  ) => Promise<BridgeResult<{ workspace: DesktopWorkspaceSnapshot; backup_meta?: BackupMetaDTO }>>;
  get_asset_history: (
    assetId: number
  ) => Promise<
    BridgeResult<{
      asset: Asset;
      beneficiary_history: BeneficiaryHistoryEntry[];
      maintenance_logs: MaintenanceLog[];
    }>
  >;
  create_beneficiary: (payload: {
    name: string;
    department: string;
    phone: string;
    notes: string;
  }) => Promise<
    BridgeResult<{ id: number; workspace: DesktopWorkspaceSnapshot; backup_meta?: BackupMetaDTO }>
  >;
  update_beneficiary: (
    beneficiaryId: number,
    payload: {
      name: string;
      department: string;
      phone: string;
      notes: string;
    }
  ) => Promise<BridgeResult<{ workspace: DesktopWorkspaceSnapshot; backup_meta?: BackupMetaDTO }>>;
  delete_beneficiary: (
    beneficiaryId: number
  ) => Promise<BridgeResult<{ workspace: DesktopWorkspaceSnapshot; backup_meta?: BackupMetaDTO }>>;
  create_supplier: (payload: {
    name: string;
    contact_info: string;
    phone: string;
    notes: string;
  }) => Promise<
    BridgeResult<{ id: number; workspace: DesktopWorkspaceSnapshot; backup_meta?: BackupMetaDTO }>
  >;
  update_supplier: (
    supplierId: number,
    payload: {
      name: string;
      contact_info: string;
      phone: string;
      notes: string;
    }
  ) => Promise<BridgeResult<{ workspace: DesktopWorkspaceSnapshot; backup_meta?: BackupMetaDTO }>>;
  delete_supplier: (
    supplierId: number
  ) => Promise<BridgeResult<{ workspace: DesktopWorkspaceSnapshot; backup_meta?: BackupMetaDTO }>>;
  open_maintenance_ticket: (payload: {
    asset_id: number;
    issue_date: string;
    description: string;
    action_taken: string;
    cost: number;
  }) => Promise<
    BridgeResult<{ id: number; workspace: DesktopWorkspaceSnapshot; backup_meta?: BackupMetaDTO }>
  >;
  resolve_maintenance_ticket: (payload: {
    ticket_id: number;
    action_taken: string;
    cost: number;
  }) => Promise<
    BridgeResult<{
      restored_status: string;
      workspace: DesktopWorkspaceSnapshot;
      backup_meta?: BackupMetaDTO;
    }>
  >;
  analyze_json_file: () => Promise<BridgeResult<DesktopJsonAnalysisDTO>>;
  apply_json_import: (
    policy: 'skip' | 'update'
  ) => Promise<
    BridgeResult<{
      summary: ImportSummary;
      workspace: DesktopWorkspaceSnapshot;
      backup_meta?: BackupMetaDTO;
    }>
  >;
  export_excel: (
    filters?: Record<string, string>
  ) => Promise<BridgeResult<{ cancelled: boolean; path?: string; count?: number }>>;
  export_csv: (
    filters?: Record<string, string>
  ) => Promise<BridgeResult<{ cancelled: boolean; path?: string; count?: number }>>;
  export_pdf: (
    filters?: Record<string, string>,
    lang?: Language,
    filterSummary?: string
  ) => Promise<BridgeResult<{ cancelled: boolean; path?: string; count?: number }>>;
  print_a4: (
    filters?: Record<string, string>,
    lang?: Language,
    filterSummary?: string
  ) => Promise<BridgeResult<{ path?: string; count?: number }>>;
  choose_db_dir: () => Promise<
    BridgeResult<{
      cancelled: boolean;
      db_path?: string;
      settings?: DesktopAppSettingsDTO;
      backup_meta?: BackupMetaDTO;
    }>
  >;
  set_db_dir: (
    pathStr: string
  ) => Promise<
    BridgeResult<{
      db_path: string;
      settings?: DesktopAppSettingsDTO;
      backup_meta?: BackupMetaDTO;
    }>
  >;
  open_db_dir: () => Promise<BridgeResult<{ opened: string }>>;
  choose_backup_dir: () => Promise<
    BridgeResult<{ cancelled: boolean; backup_dir?: string; settings?: DesktopAppSettingsDTO }>
  >;
  set_backup_dir: (
    pathStr: string
  ) => Promise<BridgeResult<{ backup_dir: string; settings?: DesktopAppSettingsDTO }>>;
  set_auto_backup_enabled: (
    enabled: boolean
  ) => Promise<BridgeResult<{ settings: DesktopAppSettingsDTO }>>;
  open_backup_dir: () => Promise<BridgeResult<{ opened: string }>>;
  backup_db: (
    explicitDir?: string,
    pickFolder?: boolean
  ) => Promise<
    BridgeResult<{ cancelled: boolean; path?: string; settings?: DesktopAppSettingsDTO }>
  >;
  restore_db: () => Promise<
    BridgeResult<{
      cancelled: boolean;
      path?: string;
      accounts?: DesktopAccountDTO[];
      workspace?: DesktopWorkspaceSnapshot;
      settings?: DesktopAppSettingsDTO;
      backup_meta?: BackupMetaDTO;
    }>
  >;
}

declare global {
  interface Window {
    pywebview?: {
      api?: PyWebViewApi;
    };
  }
}

export function getDesktopApi(): PyWebViewApi | null {
  if (typeof window === 'undefined') return null;
  return window.pywebview?.api ?? null;
}

export function isDesktopApp(): boolean {
  return getDesktopApi() !== null;
}

/** Wait briefly for pywebviewready on cold desktop startup. */
export async function waitForDesktopApi(timeoutMs = 1200): Promise<PyWebViewApi | null> {
  const existing = getDesktopApi();
  if (existing) return existing;
  if (typeof window === 'undefined') return null;

  // Detect PyWebView user agent hint or wait briefly if pywebview object is injecting
  const mightBeDesktop =
    'pywebview' in window ||
    (navigator.userAgent || '').toLowerCase().includes('pywebview');
  if (!mightBeDesktop) {
    return null;
  }

  return new Promise<PyWebViewApi | null>((resolve) => {
    let done = false;
    const finish = (api: PyWebViewApi | null) => {
      if (done) return;
      done = true;
      window.removeEventListener('pywebviewready', onReady);
      resolve(api);
    };
    const onReady = () => finish(getDesktopApi());
    window.addEventListener('pywebviewready', onReady);
    window.setTimeout(() => finish(getDesktopApi()), timeoutMs);
  });
}
