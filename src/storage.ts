import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import {
  AccountEntry,
  Asset,
  AssetStatus,
  ImportSummary,
  Language,
  MAX_ACCOUNTS,
  MultiAccountStore,
  SnsiStoreState,
  UserAccount,
  formatStatus,
  normalizeStatus,
} from './types';

const STORAGE_KEY = 'snsi_manager_local_db_v1';
const MULTI_STORAGE_KEY = 'snsi_manager_accounts_db_v2';

export const DEFAULT_WORKSPACE: SnsiStoreState = {
  nextAssetId: 1,
  nextMaintenanceId: 1,
  nextBeneficiaryId: 1,
  nextBenHistoryId: 1,
  assets: [],
  beneficiaries: [],
  beneficiaryHistory: [],
  maintenanceLogs: [],
  previousStatusMap: {},
  settings: {
    theme: 'dark',
    preset: 'emerald',
    language: 'ar',
    breathingEnabled: true,
  },
};

export function createEmptyWorkspace(
  language: Language = 'ar',
  theme: 'dark' | 'light' = 'dark'
): SnsiStoreState {
  const ws = structuredClone(DEFAULT_WORKSPACE);
  ws.settings.language = language;
  ws.settings.theme = theme;
  return ws;
}

function sanitizeWorkspace(raw?: Partial<SnsiStoreState>): SnsiStoreState {
  return {
    nextAssetId: typeof raw?.nextAssetId === 'number' ? raw.nextAssetId : 1,
    nextMaintenanceId: typeof raw?.nextMaintenanceId === 'number' ? raw.nextMaintenanceId : 1,
    nextBeneficiaryId: typeof raw?.nextBeneficiaryId === 'number' ? raw.nextBeneficiaryId : 1,
    nextBenHistoryId: typeof raw?.nextBenHistoryId === 'number' ? raw.nextBenHistoryId : 1,
    assets: Array.isArray(raw?.assets) ? raw.assets : [],
    beneficiaries: Array.isArray(raw?.beneficiaries) ? raw.beneficiaries : [],
    beneficiaryHistory: Array.isArray(raw?.beneficiaryHistory) ? raw.beneficiaryHistory : [],
    maintenanceLogs: Array.isArray(raw?.maintenanceLogs) ? raw.maintenanceLogs : [],
    previousStatusMap: raw?.previousStatusMap ?? {},
    settings: {
      theme: raw?.settings?.theme === 'light' ? 'light' : 'dark',
      preset:
        raw?.settings?.preset === 'sapphire' || raw?.settings?.preset === 'graphite'
          ? raw.settings.preset
          : 'emerald',
      language: raw?.settings?.language === 'en' ? 'en' : 'ar',
      breathingEnabled:
        typeof raw?.settings?.breathingEnabled === 'boolean'
          ? raw.settings.breathingEnabled
          : true,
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
              avatarUrl: entry.profile?.avatarUrl || 'preset:emerald',
              passwordHash: entry.profile?.passwordHash || '',
              createdAt: entry.profile?.createdAt || '',
            },
            workspace: sanitizeWorkspace(entry.workspace),
          }))
        : [];
      const activeId =
        parsed.activeAccountId && accounts.some((a) => a.profile.id === parsed.activeAccountId)
          ? parsed.activeAccountId
          : null;
      return { accounts, activeAccountId: activeId };
    }

    // Seamless migration from v1 single-account store if present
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
          firstName: legacy.userAccount?.firstName || 'SNSI',
          lastName: legacy.userAccount?.lastName || 'Admin',
          username: legacy.userAccount?.username || 'admin',
          role: legacy.userAccount?.role || '',
          avatarUrl: legacy.userAccount?.avatarUrl || 'preset:emerald',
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
    // Fallback empty multi-account store
  }
  return { accounts: [], activeAccountId: null };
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
  return canvas.toDataURL('image/jpeg', 0.82);
}

const KEY_ALIASES: Record<keyof Omit<Asset, 'id'>, string[]> = {
  serial_number: ['serial_number', 'الرقم التسلسلي', 'serial', 'sn'],
  designation: ['designation', 'التعيين', 'name', 'description'],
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
    // Ignore incoming `id` / `الرقم`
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

    validRecords.push({
      serial_number,
      designation,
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
  const benHistCopy = store.beneficiaryHistory.map((h) => ({ ...h }));
  const knownBenNames = new Set(beneficiariesCopy.map((b) => b.name));
  const bySerial = new Map(assetsCopy.map((a, idx) => [a.serial_number, idx]));
  let nextId = store.nextAssetId;
  let nextBenId = store.nextBeneficiaryId;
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
        assetsCopy[existingIdx] = {
          ...assetsCopy[existingIdx],
          designation: rec.designation,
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
      nextBenHistoryId: nextHistId,
      assets: assetsCopy,
      beneficiaries: beneficiariesCopy,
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

const HEADERS_AR = [
  'الرقم',
  'الرقم التسلسلي',
  'التعيين',
  'المستفيد',
  'المزود',
  'الحالة',
  'تاريخ الاستلام',
  'رقم سند ال C12',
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
    [HEADERS_AR[3]]: a.beneficiary,
    [HEADERS_AR[4]]: a.supplier,
    [HEADERS_AR[5]]: a.status,
    [HEADERS_AR[6]]: a.receipt_date,
    [HEADERS_AR[7]]: a.c12_voucher_no,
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
  // A4 Landscape canvas at crisp 150 DPI (297mm x 210mm => 1754 x 1240 px)
  const W = 1754;
  const H = 1240;
  const marginX = 56;
  const marginY = 52;
  const contentW = W - marginX * 2;
  const rowsPerPage = 18;
  const totalPages = Math.max(1, Math.ceil(assets.length / rowsPerPage));

  const headersAr = HEADERS_AR;
  const headersEn = [
    'ID',
    'Serial Number',
    'Designation',
    'Beneficiary',
    'Supplier',
    'Status',
    'Receipt Date',
    'C12 Voucher',
  ];
  const baseHeaders = isAr ? headersAr : headersEn;
  const baseWidths = [85, 225, 345, 235, 205, 195, 165, 187]; // Sum = 1642 == contentW
  const colOrder = isAr ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

  const truncateFit = (
    ctx: CanvasRenderingContext2D,
    text: string,
    maxW: number
  ): string => {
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

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    ctx.direction = isAr ? 'rtl' : 'ltr';
    ctx.textBaseline = 'middle';

    // Top Header
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 28px "Cairo", "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = isAr ? 'right' : 'left';
    const title = isAr
      ? 'SNSI Manager — قائمة جرد عتاد تقنية المعلومات (A4 عرضي)'
      : 'SNSI Manager — IT Assets Inventory List (A4 Landscape)';
    ctx.fillText(title, isAr ? W - marginX : marginX, marginY + 18);

    ctx.fillStyle = '#475569';
    ctx.font = '500 17px "Cairo", "Segoe UI", Tahoma, sans-serif';
    const metaText = isAr
      ? `التاريخ: ${stamp}  |  إجمالي السجلات: ${assets.length}${filterSummary ? `  |  ${filterSummary}` : ''}`
      : `Generated: ${stamp}  |  Records: ${assets.length}${filterSummary ? `  |  ${filterSummary}` : ''}`;
    ctx.fillText(metaText, isAr ? W - marginX : marginX, marginY + 52);

    // Accent divider line
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(marginX, marginY + 74, contentW, 3);

    // Table Header
    const tableTop = marginY + 94;
    const headerH = 50;
    const rowH = 49;

    ctx.fillStyle = '#0F766E';
    ctx.fillRect(marginX, tableTop, contentW, headerH);

    let curX = marginX;
    ctx.font = '700 17px "Cairo", "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = 'center';
    for (const colIdx of colOrder) {
      const cw = baseWidths[colIdx];
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(baseHeaders[colIdx], curX + cw / 2, tableTop + headerH / 2);
      ctx.strokeStyle = '#115E59';
      ctx.lineWidth = 1;
      ctx.strokeRect(curX, tableTop, cw, headerH);
      curX += cw;
    }

    // Table Body
    const slice = assets.slice(pageIdx * rowsPerPage, (pageIdx + 1) * rowsPerPage);
    slice.forEach((a, idx) => {
      const y = tableTop + headerH + idx * rowH;
      ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      ctx.fillRect(marginX, y, contentW, rowH);

      const vals = [
        String(a.id),
        a.serial_number,
        a.designation,
        a.beneficiary || '—',
        a.supplier || '—',
        formatStatus(a.status, lang),
        a.receipt_date || '—',
        a.c12_voucher_no || '—',
      ];

      let cx = marginX;
      ctx.font = '500 16px "Cairo", "Segoe UI", Tahoma, sans-serif';
      for (const colIdx of colOrder) {
        const cw = baseWidths[colIdx];
        ctx.fillStyle = '#0F172A';
        const fitted = truncateFit(ctx, vals[colIdx], cw - 14);
        ctx.fillText(fitted, cx + cw / 2, y + rowH / 2);
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx, y, cw, rowH);
        cx += cw;
      }
    });

    // Footer
    ctx.fillStyle = '#64748B';
    ctx.font = '500 15px "Cairo", "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = 'center';
    const footerTxt = isAr
      ? `صفحة ${pageIdx + 1} من ${totalPages} — SNSI Manager`
      : `Page ${pageIdx + 1} of ${totalPages} — SNSI Manager`;
    ctx.fillText(footerTxt, W / 2, H - 28);

    const imgData = canvas.toDataURL('image/png');
    if (pageIdx > 0) {
      pdf.addPage('a4', 'landscape');
    }
    pdf.addImage(imgData, 'PNG', 0, 0, 297, 210);
  }

  pdf.save('it_assets_a4_landscape.pdf');
}

export function downloadDatabaseBackup(store: SnsiStoreState): void {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const blob = new Blob([JSON.stringify(store, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, `snsi_manager_backup_${stamp}.json`);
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
