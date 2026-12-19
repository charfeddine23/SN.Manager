import React, { useRef, useState } from 'react';
import { Camera, Check, History, Wrench, X } from 'lucide-react';
import { compressAvatarFile } from '../storage';
import {
  ASSET_STATUSES,
  Asset,
  AssetStatus,
  Beneficiary,
  BeneficiaryHistoryEntry,
  DEFAULT_DEVICE_TYPE,
  DEVICE_TYPES,
  Language,
  MaintenanceLog,
  Supplier,
  UserAccount,
  formatStatus,
} from '../types';
import { AVATAR_GRADIENTS, AVATAR_PRESET_KEYS, AvatarBadge } from './AvatarBadge';

export function ModalShell({
  title,
  subtitle,
  onClose,
  maxWidth = 'max-w-2xl',
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className="backdrop-fade fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`modal-pop flex max-h-[92dvh] w-full ${maxWidth} flex-col overflow-hidden rounded-2xl border border-[var(--office-border)] bg-[var(--office-surface)]`}
        style={{ boxShadow: 'var(--office-inner-highlight), var(--office-shadow-lg)' }}
      >
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[var(--office-border)] bg-[var(--office-chrome)] px-6 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-lg font-bold text-[#0F172A] dark:text-[#F1F5F9]">
              {title}
            </h3>
            {subtitle && (
              <p className="mt-0.5 truncate text-sm text-[#64748B] dark:text-[#94A3B8]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="office-btn-ghost h-11 w-11 shrink-0 rounded-xl px-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <ModalShell title={title} onClose={onCancel} maxWidth="max-w-lg">
      <p className="text-base leading-relaxed text-[#334155] dark:text-[#CBD5E1]">{message}</p>
      <div className="mt-6 flex justify-end gap-3 border-t border-[#E6ECF3] pt-5 dark:border-[#2C333E]">
        <button type="button" onClick={onCancel} className="office-btn h-12 rounded-xl px-6 text-base">
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`h-12 rounded-xl px-7 text-base font-bold text-white transition-colors ${
            danger
              ? 'bg-[#DC2626] hover:bg-[#B91C1C] shadow-sm'
              : 'office-accent-bg'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}

export function AssetModal({
  lang,
  editing,
  beneficiaryOptions,
  supplierOptions = [],
  deviceTypeOptions = DEVICE_TYPES,
  onQuickAddBeneficiary,
  onQuickAddSupplier,
  onSave,
  onClose,
}: {
  lang: Language;
  editing: Asset | null;
  beneficiaryOptions: string[];
  supplierOptions?: string[];
  deviceTypeOptions?: string[];
  onQuickAddBeneficiary: (name: string) => Promise<void> | void;
  onQuickAddSupplier?: (name: string) => Promise<void> | void;
  onSave: (payload: Omit<Asset, 'id'>) => Promise<string | null>;
  onClose: () => void;
}) {
  const isAr = lang === 'ar';
  const [serial, setSerial] = useState(editing?.serial_number ?? '');
  const [designation, setDesignation] = useState(editing?.designation ?? '');
  const [deviceType, setDeviceType] = useState(editing?.device_type || DEFAULT_DEVICE_TYPE);
  const [beneficiary, setBeneficiary] = useState(editing?.beneficiary ?? '');
  const [localBenOpts, setLocalBenOpts] = useState<string[]>(beneficiaryOptions);
  const [showQuickBen, setShowQuickBen] = useState(false);
  const [quickBenName, setQuickBenName] = useState('');
  const [supplier, setSupplier] = useState(editing?.supplier ?? '');
  const [localSupOpts, setLocalSupOpts] = useState<string[]>(supplierOptions);
  const [showQuickSup, setShowQuickSup] = useState(false);
  const [quickSupName, setQuickSupName] = useState('');
  const [status, setStatus] = useState<AssetStatus>(editing?.status ?? 'في المخزن');
  const [receiptDate, setReceiptDate] = useState(
    editing?.receipt_date || new Date().toISOString().slice(0, 10)
  );
  const [c12, setC12] = useState(editing?.c12_voucher_no ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleQuickBen = async () => {
    const clean = quickBenName.trim();
    if (!clean) return;
    await onQuickAddBeneficiary(clean);
    if (!localBenOpts.includes(clean)) {
      setLocalBenOpts((prev) => [...prev, clean].sort());
    }
    setBeneficiary(clean);
    setQuickBenName('');
    setShowQuickBen(false);
  };

  const handleQuickSup = async () => {
    const clean = quickSupName.trim();
    if (!clean) return;
    if (onQuickAddSupplier) {
      await onQuickAddSupplier(clean);
    }
    if (!localSupOpts.includes(clean)) {
      setLocalSupOpts((prev) => [...prev, clean].sort());
    }
    setSupplier(clean);
    setQuickSupName('');
    setShowQuickSup(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serial.trim() || !designation.trim()) {
      setError(
        isAr
          ? 'يرجى إدخال الرقم التسلسلي والتعيين على الأقل.'
          : 'Serial Number and Designation are required.'
      );
      return;
    }
    setSaving(true);
    setError('');
    try {
      const err = await onSave({
        serial_number: serial.trim(),
        designation: designation.trim(),
        device_type: deviceType || DEFAULT_DEVICE_TYPE,
        beneficiary: beneficiary.trim(),
        supplier: supplier.trim(),
        status,
        receipt_date: receiptDate.trim(),
        c12_voucher_no: c12.trim(),
      });
      if (err) setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={
        editing
          ? isAr
            ? `تعديل بيانات الجهاز #${editing.id}`
            : `Edit Asset #${editing.id}`
          : isAr
            ? 'إضافة جهاز جديد'
            : 'Add New Asset'
      }
      subtitle={
        isAr
          ? 'أدخل تفاصيل الجهاز بدقة لحفظها مباشرة في قاعدة البيانات المحلية.'
          : 'Enter the device details to save them to the local database.'
      }
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
              {isAr ? 'الرقم التسلسلي *' : 'Serial Number *'}
            </label>
            <input
              type="text"
              dir="ltr"
              autoFocus
              value={serial}
              onChange={(e) => setSerial(e.target.value)}
              placeholder="SN-2026-0001"
              className="office-input font-latin w-full"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
              {isAr ? 'صنف الجهاز *' : 'Device Type *'}
            </label>
            <select
              value={deviceType}
              onChange={(e) => setDeviceType(e.target.value)}
              className="office-input w-full"
            >
              {deviceTypeOptions.map((dt) => (
                <option key={dt} value={dt}>
                  {dt}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
            {isAr ? 'التعيين *' : 'Designation *'}
          </label>
          <input
            type="text"
            value={designation}
            onChange={(e) => setDesignation(e.target.value)}
            placeholder={
              isAr ? 'مثال: حاسوب مكتبي Dell OptiPlex 7010' : 'e.g., Dell OptiPlex 7010'
            }
            className="office-input w-full"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
                {isAr ? 'المستفيد' : 'Beneficiary'}
              </label>
              <button
                type="button"
                onClick={() => setShowQuickBen((v) => !v)}
                className="office-accent-text text-sm font-bold hover:underline"
              >
                {showQuickBen
                  ? isAr
                    ? 'إلغاء'
                    : 'Cancel'
                  : isAr
                    ? '+ مستفيد جديد'
                    : '+ Quick add'}
              </button>
            </div>
            {showQuickBen ? (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={quickBenName}
                  onChange={(e) => setQuickBenName(e.target.value)}
                  placeholder={isAr ? 'اسم المستفيد الجديد' : 'New beneficiary name'}
                  className="office-input min-w-0 flex-1"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleQuickBen();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={handleQuickBen}
                  className="office-accent-bg h-[2.65rem] rounded-lg px-4 text-sm font-bold"
                >
                  {isAr ? 'إضافة' : 'Add'}
                </button>
              </div>
            ) : (
              <select
                value={beneficiary}
                onChange={(e) => setBeneficiary(e.target.value)}
                className="office-input w-full"
              >
                <option value="">{isAr ? '— بدون مستفيد (في المخزن) —' : '— Unassigned —'}</option>
                {localBenOpts.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
                {isAr ? 'المزود' : 'Supplier'}
              </label>
              <button
                type="button"
                onClick={() => setShowQuickSup((v) => !v)}
                className="office-accent-text text-sm font-bold hover:underline"
              >
                {showQuickSup
                  ? isAr
                    ? 'إلغاء'
                    : 'Cancel'
                  : isAr
                    ? '+ مزود جديد'
                    : '+ Quick add'}
              </button>
            </div>
            {showQuickSup ? (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={quickSupName}
                  onChange={(e) => setQuickSupName(e.target.value)}
                  placeholder={isAr ? 'اسم المزود الجديد' : 'New supplier name'}
                  className="office-input min-w-0 flex-1"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleQuickSup();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={handleQuickSup}
                  className="office-accent-bg h-[2.65rem] rounded-lg px-4 text-sm font-bold"
                >
                  {isAr ? 'إضافة' : 'Add'}
                </button>
              </div>
            ) : (
              <select
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                className="office-input w-full"
              >
                <option value="">{isAr ? '— بدون مزود —' : '— No supplier —'}</option>
                {localSupOpts.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
              {isAr ? 'الحالة *' : 'Status *'}
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as AssetStatus)}
              className="office-input w-full"
            >
              {ASSET_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {formatStatus(s, lang)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
              {isAr ? 'تاريخ الاستلام' : 'Receipt Date'}
            </label>
            <input
              type="date"
              dir="ltr"
              value={receiptDate}
              onChange={(e) => setReceiptDate(e.target.value)}
              className="office-input font-mono-tabular w-full"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
              {isAr ? 'رقم سند ال C12' : 'C12 Voucher No'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={c12}
              onChange={(e) => setC12(e.target.value)}
              placeholder="C12-2026-01"
              className="office-input font-mono-tabular w-full"
            />
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-3 border-t border-[#E6ECF3] pt-5 dark:border-[#2C333E]">
          <button
            type="button"
            onClick={onClose}
            className="office-btn h-12 rounded-xl px-6 text-base"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="office-accent-bg h-12 rounded-xl px-8 text-base font-bold disabled:opacity-60"
          >
            {saving
              ? isAr
                ? 'جاري الحفظ...'
                : 'Saving...'
              : editing
                ? isAr
                  ? 'حفظ التعديلات'
                  : 'Save Changes'
                : isAr
                  ? 'حفظ الجهاز'
                  : 'Save Asset'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function BeneficiaryModal({
  lang,
  editing,
  onSave,
  onClose,
}: {
  lang: Language;
  editing: Beneficiary | null;
  onSave: (payload: {
    name: string;
    department: string;
    phone: string;
    notes: string;
  }) => Promise<string | null>;
  onClose: () => void;
}) {
  const isAr = lang === 'ar';
  const [name, setName] = useState(editing?.name ?? '');
  const [department, setDepartment] = useState(editing?.department ?? '');
  const [phone, setPhone] = useState(editing?.phone ?? '');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(isAr ? 'اسم المستفيد مطلوب.' : 'Beneficiary name is required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const err = await onSave({
        name: name.trim(),
        department: department.trim(),
        phone: phone.trim(),
        notes: notes.trim(),
      });
      if (err) setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={
        editing
          ? isAr
            ? 'تعديل بيانات المستفيد'
            : 'Edit Beneficiary'
          : isAr
            ? 'إضافة مستفيد جديد'
            : 'Add Beneficiary'
      }
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
            {isAr ? 'الاسم الكامل *' : 'Full Name *'}
          </label>
          <input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="office-input w-full"
          />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
              {isAr ? 'القسم / المصلحة' : 'Department'}
            </label>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="office-input w-full"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
              {isAr ? 'الهاتف' : 'Phone'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="office-input font-mono-tabular w-full"
            />
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
            {isAr ? 'ملاحظات' : 'Notes'}
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="office-input h-auto w-full py-2.5"
          />
        </div>
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        )}
        <div className="flex justify-end gap-3 border-t border-[#E6ECF3] pt-5 dark:border-[#2C333E]">
          <button
            type="button"
            onClick={onClose}
            className="office-btn h-12 rounded-xl px-6 text-base"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="office-accent-bg h-12 rounded-xl px-8 text-base font-bold disabled:opacity-60"
          >
            {isAr ? 'حفظ' : 'Save'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function SupplierModal({
  lang,
  editing,
  onSave,
  onClose,
}: {
  lang: Language;
  editing: Supplier | null;
  onSave: (payload: {
    name: string;
    contact_info: string;
    phone: string;
    notes: string;
  }) => Promise<string | null>;
  onClose: () => void;
}) {
  const isAr = lang === 'ar';
  const [name, setName] = useState(editing?.name ?? '');
  const [contactInfo, setContactInfo] = useState(editing?.contact_info ?? '');
  const [phone, setPhone] = useState(editing?.phone ?? '');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(isAr ? 'اسم المزود مطلوب.' : 'Supplier name is required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const err = await onSave({
        name: name.trim(),
        contact_info: contactInfo.trim(),
        phone: phone.trim(),
        notes: notes.trim(),
      });
      if (err) setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={
        editing
          ? isAr
            ? 'تعديل بيانات المزود'
            : 'Edit Supplier'
          : isAr
            ? 'إضافة مزود جديد'
            : 'Add Supplier'
      }
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
            {isAr ? 'اسم الشركة / المزود *' : 'Supplier / Company Name *'}
          </label>
          <input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="office-input w-full"
          />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
              {isAr ? 'العنوان / جهة الاتصال' : 'Address / Contact'}
            </label>
            <input
              type="text"
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
              className="office-input w-full"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
              {isAr ? 'الهاتف' : 'Phone'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="office-input font-mono-tabular w-full"
            />
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
            {isAr ? 'ملاحظات' : 'Notes'}
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="office-input h-auto w-full py-2.5"
          />
        </div>
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        )}
        <div className="flex justify-end gap-3 border-t border-[#E6ECF3] pt-5 dark:border-[#2C333E]">
          <button
            type="button"
            onClick={onClose}
            className="office-btn h-12 rounded-xl px-6 text-base"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="office-accent-bg h-12 rounded-xl px-8 text-base font-bold disabled:opacity-60"
          >
            {isAr ? 'حفظ' : 'Save'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function DeviceHistoryModal({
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
  const isAr = lang === 'ar';
  return (
    <ModalShell
      title={isAr ? `سجل الجهاز: ${asset.serial_number}` : `Asset History: ${asset.serial_number}`}
      subtitle={asset.designation}
      onClose={onClose}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 rounded-xl border border-[#E6ECF3] bg-[#F8FAFC] p-4 text-sm sm:grid-cols-4 dark:border-[#2C333E] dark:bg-[#1E232B]">
          <div>
            <div className="text-[#64748B] dark:text-[#94A3B8]">{isAr ? 'التعيين' : 'Designation'}</div>
            <div className="mt-1 text-base font-bold">{asset.designation}</div>
          </div>
          <div>
            <div className="text-[#64748B] dark:text-[#94A3B8]">{isAr ? 'صنف الجهاز' : 'Category'}</div>
            <div className="mt-1 text-base font-bold">{asset.device_type}</div>
          </div>
          <div>
            <div className="text-[#64748B] dark:text-[#94A3B8]">{isAr ? 'المستفيد الحالي' : 'Current User'}</div>
            <div className="mt-1 text-base font-bold">{asset.beneficiary || '—'}</div>
          </div>
          <div>
            <div className="text-[#64748B] dark:text-[#94A3B8]">{isAr ? 'الحالة' : 'Status'}</div>
            <div className="mt-1 text-base font-bold">{formatStatus(asset.status, lang)}</div>
          </div>
        </div>

        <div>
          <h4 className="mb-2.5 text-base font-bold">
            {isAr ? 'سجل انتقال المستفيدين' : 'Beneficiary Assignment History'}
          </h4>
          {beneficiaryHistory.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-[var(--office-border-strong)] bg-[var(--office-chrome)]/60 p-5 text-center">
              <div className="empty-icon-frame h-10 w-10">
                <History className="h-4.5 w-4.5" />
              </div>
              <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                {isAr ? 'لا توجد حركات مسجلة.' : 'No assignment history.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[var(--office-border)]">
              <table className="excel-grid">
                <thead>
                  <tr>
                    <th className="px-4 py-3 text-start">{isAr ? 'المستفيد' : 'Beneficiary'}</th>
                    <th className="px-4 py-3 text-center">{isAr ? 'تاريخ التخصيص' : 'Assigned'}</th>
                    <th className="px-4 py-3 text-center">{isAr ? 'تاريخ الإرجاع' : 'Unassigned'}</th>
                  </tr>
                </thead>
                <tbody>
                  {beneficiaryHistory.map((h) => (
                    <tr key={h.id}>
                      <td className="px-4 py-3 font-medium">{h.beneficiary_name}</td>
                      <td className="font-mono-tabular px-4 py-3 text-center">{h.assigned_at}</td>
                      <td className="font-mono-tabular px-4 py-3 text-center">
                        {h.unassigned_at || (isAr ? 'حالي' : 'Current')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div>
          <h4 className="mb-2.5 text-base font-bold">
            {isAr ? 'سجل الصيانة' : 'Maintenance History'}
          </h4>
          {maintenanceLogs.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-[var(--office-border-strong)] bg-[var(--office-chrome)]/60 p-5 text-center">
              <div className="empty-icon-frame h-10 w-10">
                <Wrench className="h-4.5 w-4.5" />
              </div>
              <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                {isAr ? 'لا توجد تذاكر صيانة لهذا الجهاز.' : 'No maintenance tickets recorded.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[var(--office-border)]">
              <table className="excel-grid">
                <thead>
                  <tr>
                    <th className="px-4 py-3 text-center">{isAr ? 'التاريخ' : 'Date'}</th>
                    <th className="px-4 py-3 text-start">{isAr ? 'الوصف' : 'Issue'}</th>
                    <th className="px-4 py-3 text-start">{isAr ? 'الإجراء' : 'Action'}</th>
                    <th className="px-4 py-3 text-center">{isAr ? 'الحالة' : 'Status'}</th>
                    <th className="px-4 py-3 text-center">{isAr ? 'التكلفة' : 'Cost'}</th>
                  </tr>
                </thead>
                <tbody>
                  {maintenanceLogs.map((m) => (
                    <tr key={m.id}>
                      <td className="font-mono-tabular px-4 py-3 text-center">{m.issue_date}</td>
                      <td className="px-4 py-3">{m.description}</td>
                      <td className="px-4 py-3">{m.action_taken || '—'}</td>
                      <td className="px-4 py-3 text-center font-semibold">{m.status}</td>
                      <td className="font-mono-tabular px-4 py-3 text-center">
                        {Number(m.cost || 0).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </ModalShell>
  );
}

export function OpenTicketModal({
  lang,
  assets,
  onSave,
  onClose,
}: {
  lang: Language;
  assets: Asset[];
  onSave: (payload: {
    asset_id: number;
    issue_date: string;
    description: string;
    action_taken: string;
    cost: number;
  }) => Promise<string | null>;
  onClose: () => void;
}) {
  const isAr = lang === 'ar';
  const [assetId, setAssetId] = useState<number>(assets[0]?.id ?? 0);
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [actionTaken, setActionTaken] = useState('');
  const [cost, setCost] = useState('0');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetId || !description.trim()) {
      setError(
        isAr ? 'يرجى اختيار جهاز وإدخال وصف العطل.' : 'Select an asset and enter description.'
      );
      return;
    }
    const err = await onSave({
      asset_id: assetId,
      issue_date: issueDate,
      description: description.trim(),
      action_taken: actionTaken.trim(),
      cost: Number(cost) || 0,
    });
    if (err) setError(err);
  };

  return (
    <ModalShell
      title={isAr ? 'فتح تذكرة صيانة جديدة' : 'Open Maintenance Ticket'}
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
            {isAr ? 'الجهاز *' : 'Asset *'}
          </label>
          <select
            value={assetId}
            onChange={(e) => setAssetId(Number(e.target.value))}
            className="office-input w-full"
          >
            {assets.map((a) => (
              <option key={a.id} value={a.id}>
                #{a.id} — {a.serial_number} ({a.designation})
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
              {isAr ? 'تاريخ العطل' : 'Issue Date'}
            </label>
            <input
              type="date"
              dir="ltr"
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="office-input font-mono-tabular w-full"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
              {isAr ? 'التكلفة التقديرية' : 'Cost'}
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              dir="ltr"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              className="office-input font-mono-tabular w-full"
            />
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
            {isAr ? 'وصف العطل *' : 'Description *'}
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="office-input h-auto w-full py-2.5"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
            {isAr ? 'الإجراء المبدئي' : 'Initial Action'}
          </label>
          <input
            type="text"
            value={actionTaken}
            onChange={(e) => setActionTaken(e.target.value)}
            className="office-input w-full"
          />
        </div>
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        )}
        <div className="flex justify-end gap-3 border-t border-[#E6ECF3] pt-5 dark:border-[#2C333E]">
          <button
            type="button"
            onClick={onClose}
            className="office-btn h-12 rounded-xl px-6 text-base"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button type="submit" className="office-accent-bg h-12 rounded-xl px-8 text-base font-bold">
            {isAr ? 'فتح التذكرة' : 'Open Ticket'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function ResolveTicketModal({
  lang,
  ticket,
  onSave,
  onClose,
}: {
  lang: Language;
  ticket: MaintenanceLog;
  onSave: (payload: { ticket_id: number; action_taken: string; cost: number }) => Promise<string | null>;
  onClose: () => void;
}) {
  const isAr = lang === 'ar';
  const [actionTaken, setActionTaken] = useState(ticket.action_taken || '');
  const [cost, setCost] = useState(String(ticket.cost ?? 0));
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = await onSave({
      ticket_id: ticket.id,
      action_taken: actionTaken.trim(),
      cost: Number(cost) || 0,
    });
    if (err) setError(err);
  };

  return (
    <ModalShell
      title={isAr ? `إغلاق تذكرة الصيانة #${ticket.id}` : `Resolve Ticket #${ticket.id}`}
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="rounded-xl border border-[#E6ECF3] bg-[#F8FAFC] p-4 text-base text-[#334155] dark:border-[#2C333E] dark:bg-[#1E232B] dark:text-[#CBD5E1]">
          {ticket.description}
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
            {isAr ? 'الإجراء المتخذ' : 'Resolution Action'}
          </label>
          <textarea
            rows={3}
            value={actionTaken}
            onChange={(e) => setActionTaken(e.target.value)}
            className="office-input h-auto w-full py-2.5"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
            {isAr ? 'التكلفة النهائية' : 'Final Cost'}
          </label>
          <input
            type="number"
            min="0"
            step="0.01"
            dir="ltr"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            className="office-input font-mono-tabular w-full"
          />
        </div>
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        )}
        <div className="flex justify-end gap-3 border-t border-[#E6ECF3] pt-5 dark:border-[#2C333E]">
          <button
            type="button"
            onClick={onClose}
            className="office-btn h-12 rounded-xl px-6 text-base"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button type="submit" className="office-accent-bg h-12 rounded-xl px-8 text-base font-bold">
            {isAr ? 'تأكيد الإنجاز' : 'Mark Resolved'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function EditProfileModal({
  lang,
  profile,
  onSave,
  onClose,
}: {
  lang: Language;
  profile: UserAccount;
  onSave: (payload: {
    firstName: string;
    lastName: string;
    role: string;
    avatarUrl: string;
  }) => Promise<string | null>;
  onClose: () => void;
}) {
  const isAr = lang === 'ar';
  const [firstName, setFirstName] = useState(profile.firstName);
  const [lastName, setLastName] = useState(profile.lastName);
  const [role, setRole] = useState(profile.role);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [error, setError] = useState('');
  const ref = useRef<HTMLInputElement | null>(null);

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressAvatarFile(file);
      setAvatarUrl(dataUrl);
    } catch {
      setError(isAr ? 'تعذر قراءة الصورة.' : 'Failed to load image.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) {
      setError(isAr ? 'الاسم واللقب مطلوبان.' : 'First and last name are required.');
      return;
    }
    const err = await onSave({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      role: role.trim(),
      avatarUrl,
    });
    if (err) setError(err);
  };

  return (
    <ModalShell
      title={isAr ? 'تعديل الملف الشخصي' : 'Edit Profile'}
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <input ref={ref} type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[#E6ECF3] bg-[#F8FAFC] p-4 dark:border-[#2C333E] dark:bg-[#1E232B]">
          <AvatarBadge avatarUrl={avatarUrl} firstName={firstName} lastName={lastName} size="lg" />
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => ref.current?.click()}
              className="office-btn h-11 rounded-xl px-4 text-sm"
            >
              <Camera className="h-4 w-4" />
              <span>{isAr ? 'تغيير الصورة' : 'Change Photo'}</span>
            </button>
            <div className="flex items-center gap-2">
              {AVATAR_PRESET_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setAvatarUrl(key)}
                  className={`flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br ${AVATAR_GRADIENTS[key]} transition-transform hover:scale-105 ${
                    avatarUrl === key ? 'ring-2 ring-[#0067C0] ring-offset-2' : 'opacity-80'
                  }`}
                >
                  {avatarUrl === key && <Check className="h-4 w-4 text-white" />}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
              {isAr ? 'الاسم *' : 'First Name *'}
            </label>
            <input
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="office-input w-full"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
              {isAr ? 'اللقب *' : 'Last Name *'}
            </label>
            <input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="office-input w-full"
            />
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">
            {isAr ? 'الصفة الوظيفية' : 'Role'}
          </label>
          <input
            type="text"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="office-input w-full"
          />
        </div>
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        )}
        <div className="flex justify-end gap-3 border-t border-[#E6ECF3] pt-5 dark:border-[#2C333E]">
          <button
            type="button"
            onClick={onClose}
            className="office-btn h-12 rounded-xl px-6 text-base"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button type="submit" className="office-accent-bg h-12 rounded-xl px-8 text-base font-bold">
            {isAr ? 'حفظ' : 'Save'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
