import React, { useRef, useState } from 'react';
import { Camera, Check, X } from 'lucide-react';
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
  UserAccount,
  formatStatus,
} from '../types';
import { AVATAR_GRADIENTS, AVATAR_PRESET_KEYS, AvatarBadge } from './AvatarBadge';

export function ModalShell({
  title,
  onClose,
  maxWidth = 'max-w-xl',
  children,
}: {
  title: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        className={`office-fade-in flex max-h-[92dvh] w-full ${maxWidth} flex-col border border-[#D9D9D9] bg-[#FFFFFF] dark:border-[#3D3D3D] dark:bg-[#252525]`}
      >
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-[#E5E5E5] bg-[#F8F9FA] px-5 dark:border-[#3D3D3D] dark:bg-[#2B2B2B]">
          <h3 className="text-base font-bold text-[#1F1F1F] dark:text-[#F3F3F3]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="office-btn w-9 px-0 text-[#605E5C] hover:text-[#1F1F1F] dark:text-[#B0B0B0] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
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
    <ModalShell title={title} onClose={onCancel} maxWidth="max-w-md">
      <p className="text-sm leading-relaxed text-[#605E5C] dark:text-[#B0B0B0]">{message}</p>
      <div className="mt-5 flex justify-end gap-2.5 border-t border-[#E5E5E5] pt-4 dark:border-[#3D3D3D]">
        <button
          type="button"
          onClick={onCancel}
          className="h-10 rounded-[4px] border border-[#D9D9D9] bg-[#FFFFFF] px-5 text-sm font-medium text-[#1F1F1F] hover:bg-[#F3F3F3] dark:border-[#3D3D3D] dark:bg-[#2B2B2B] dark:text-[#F3F3F3]"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`h-10 rounded-[4px] px-5 text-sm font-semibold text-white ${
            danger ? 'bg-[#C50F1F] hover:bg-[#A80D1A]' : 'office-accent-bg'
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
  deviceTypeOptions = DEVICE_TYPES,
  onQuickAddBeneficiary,
  onSave,
  onClose,
}: {
  lang: Language;
  editing: Asset | null;
  beneficiaryOptions: string[];
  deviceTypeOptions?: string[];
  onQuickAddBeneficiary: (name: string) => Promise<void> | void;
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

  const allTypes = Array.from(new Set([...DEVICE_TYPES, ...deviceTypeOptions, deviceType])).filter(
    Boolean
  );

  return (
    <ModalShell
      title={
        editing
          ? isAr
            ? `تعديل سجل الجهاز (#${editing.id})`
            : `Edit Asset (#${editing.id})`
          : isAr
            ? 'إضافة جهاز جديد'
            : 'Add New Asset'
      }
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold">
              {isAr ? 'الرقم التسلسلي *' : 'Serial Number *'}
            </label>
            <input
              type="text"
              dir="ltr"
              autoFocus
              value={serial}
              onChange={(e) => setSerial(e.target.value)}
              className="office-input font-latin w-full"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold">
              {isAr ? 'صنف الجهاز *' : 'Device Type *'}
            </label>
            <select
              value={deviceType}
              onChange={(e) => setDeviceType(e.target.value)}
              className="office-input w-full"
            >
              {allTypes.map((dt) => (
                <option key={dt} value={dt}>
                  {dt}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold">
            {isAr ? 'التعيين *' : 'Designation *'}
          </label>
          <input
            type="text"
            value={designation}
            onChange={(e) => setDesignation(e.target.value)}
            className="office-input w-full"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-sm font-semibold">{isAr ? 'المستفيد' : 'Beneficiary'}</label>
              <button
                type="button"
                onClick={() => setShowQuickBen((v) => !v)}
                className="office-accent-text text-sm font-semibold hover:underline"
              >
                {isAr ? '+ مستفيد جديد' : '+ Quick add'}
              </button>
            </div>
            {showQuickBen ? (
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={quickBenName}
                  onChange={(e) => setQuickBenName(e.target.value)}
                  placeholder={isAr ? 'اسم المستفيد...' : 'Name...'}
                  className="office-input flex-1"
                />
                <button
                  type="button"
                  onClick={handleQuickBen}
                  className="office-accent-bg h-[30px] rounded-[3px] px-3 text-xs font-semibold"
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
                <option value="">{isAr ? '— بدون مستفيد —' : '— Unassigned —'}</option>
                {Array.from(new Set([...localBenOpts, beneficiary].filter(Boolean))).map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold">{isAr ? 'المزود' : 'Supplier'}</label>
            <input
              type="text"
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              className="office-input w-full"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-sm font-semibold">{isAr ? 'الحالة *' : 'Status *'}</label>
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
            <label className="mb-1 block text-sm font-semibold">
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
            <label className="mb-1 block text-sm font-semibold">
              {isAr ? 'رقم سند ال C12' : 'C12 Voucher No'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={c12}
              onChange={(e) => setC12(e.target.value)}
              className="office-input font-mono-tabular w-full"
            />
          </div>
        </div>

        {error && (
          <div className="border border-[#E5B4B8] bg-[#FDF3F4] px-3 py-2 text-xs text-[#C50F1F] dark:border-[#6E2A30] dark:bg-[#3A1E21] dark:text-[#F1707B]">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2.5 border-t border-[#E5E5E5] pt-4 dark:border-[#3D3D3D]">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-[4px] border border-[#D9D9D9] bg-[#FFFFFF] px-5 text-sm font-medium text-[#1F1F1F] hover:bg-[#F3F3F3] dark:border-[#3D3D3D] dark:bg-[#2B2B2B] dark:text-[#F3F3F3]"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="office-accent-bg h-10 rounded-[4px] px-6 text-sm font-semibold disabled:opacity-60"
          >
            {saving ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ' : 'Save'}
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
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="mb-1 block text-sm font-semibold">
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold">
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
            <label className="mb-1 block text-sm font-semibold">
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
          <label className="mb-1 block text-sm font-semibold">{isAr ? 'ملاحظات' : 'Notes'}</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="office-input h-auto w-full py-1.5"
          />
        </div>
        {error && (
          <div className="border border-[#E5B4B8] bg-[#FDF3F4] px-3.5 py-2.5 text-sm text-[#C50F1F]">
            {error}
          </div>
        )}
        <div className="flex justify-end gap-2.5 border-t border-[#E5E5E5] pt-4 dark:border-[#3D3D3D]">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-[4px] border border-[#D9D9D9] px-5 text-sm font-medium dark:border-[#3D3D3D]"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="office-accent-bg h-10 rounded-[4px] px-6 text-sm font-semibold"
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
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 border border-[#E5E5E5] bg-[#F8F9FA] p-3.5 text-sm sm:grid-cols-4 dark:border-[#3D3D3D] dark:bg-[#2B2B2B]">
          <div>
            <div className="text-[#605E5C] dark:text-[#B0B0B0]">{isAr ? 'التعيين' : 'Designation'}</div>
            <div className="font-semibold">{asset.designation}</div>
          </div>
          <div>
            <div className="text-[#605E5C] dark:text-[#B0B0B0]">{isAr ? 'صنف الجهاز' : 'Category'}</div>
            <div className="font-semibold">{asset.device_type}</div>
          </div>
          <div>
            <div className="text-[#605E5C] dark:text-[#B0B0B0]">{isAr ? 'المستفيد الحالي' : 'Current User'}</div>
            <div className="font-semibold">{asset.beneficiary || '—'}</div>
          </div>
          <div>
            <div className="text-[#605E5C] dark:text-[#B0B0B0]">{isAr ? 'الحالة' : 'Status'}</div>
            <div className="font-semibold">{formatStatus(asset.status, lang)}</div>
          </div>
        </div>

        <div>
          <h4 className="mb-2 text-sm font-semibold">
            {isAr ? 'سجل انتقال المستفيدين' : 'Beneficiary Assignment History'}
          </h4>
          {beneficiaryHistory.length === 0 ? (
            <p className="border border-[#E5E5E5] p-3.5 text-sm text-[#605E5C] dark:border-[#3D3D3D] dark:text-[#B0B0B0]">
              {isAr ? 'لا توجد حركات مسجلة.' : 'No assignment history.'}
            </p>
          ) : (
            <div className="overflow-x-auto border border-[#D9D9D9] dark:border-[#3D3D3D]">
              <table className="excel-grid">
                <thead>
                  <tr>
                    <th className="px-3 py-2 text-start">{isAr ? 'المستفيد' : 'Beneficiary'}</th>
                    <th className="px-3 py-2 text-center">{isAr ? 'تاريخ التخصيص' : 'Assigned'}</th>
                    <th className="px-3 py-2 text-center">{isAr ? 'تاريخ الإرجاع' : 'Unassigned'}</th>
                  </tr>
                </thead>
                <tbody>
                  {beneficiaryHistory.map((h) => (
                    <tr key={h.id}>
                      <td className="px-3 py-2">{h.beneficiary_name}</td>
                      <td className="font-mono-tabular px-3 py-2 text-center">{h.assigned_at}</td>
                      <td className="font-mono-tabular px-3 py-2 text-center">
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
          <h4 className="mb-2 text-sm font-semibold">
            {isAr ? 'سجل الصيانة' : 'Maintenance History'}
          </h4>
          {maintenanceLogs.length === 0 ? (
            <p className="border border-[#E5E5E5] p-3.5 text-sm text-[#605E5C] dark:border-[#3D3D3D] dark:text-[#B0B0B0]">
              {isAr ? 'لا توجد تذاكر صيانة لهذا الجهاز.' : 'No maintenance tickets recorded.'}
            </p>
          ) : (
            <div className="overflow-x-auto border border-[#D9D9D9] dark:border-[#3D3D3D]">
              <table className="excel-grid">
                <thead>
                  <tr>
                    <th className="px-3 py-2 text-center">{isAr ? 'التاريخ' : 'Date'}</th>
                    <th className="px-3 py-2 text-start">{isAr ? 'الوصف' : 'Issue'}</th>
                    <th className="px-3 py-2 text-start">{isAr ? 'الإجراء' : 'Action'}</th>
                    <th className="px-3 py-2 text-center">{isAr ? 'الحالة' : 'Status'}</th>
                    <th className="px-3 py-2 text-center">{isAr ? 'التكلفة' : 'Cost'}</th>
                  </tr>
                </thead>
                <tbody>
                  {maintenanceLogs.map((m) => (
                    <tr key={m.id}>
                      <td className="font-mono-tabular px-3 py-2 text-center">{m.issue_date}</td>
                      <td className="px-3 py-2">{m.description}</td>
                      <td className="px-3 py-2">{m.action_taken || '—'}</td>
                      <td className="px-3 py-2 text-center">{m.status}</td>
                      <td className="font-mono-tabular px-3 py-2 text-center">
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
      setError(isAr ? 'يرجى اختيار جهاز وإدخال وصف العطل.' : 'Select an asset and enter description.');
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
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-semibold">{isAr ? 'الجهاز *' : 'Asset *'}</label>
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
        <div className="grid grid-cols-2 gap-3.5">
          <div>
            <label className="mb-1.5 block text-sm font-semibold">{isAr ? 'تاريخ العطل' : 'Issue Date'}</label>
            <input
              type="date"
              dir="ltr"
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="office-input font-mono-tabular w-full"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-semibold">{isAr ? 'التكلفة التقديرية' : 'Cost'}</label>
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
          <label className="mb-1.5 block text-sm font-semibold">{isAr ? 'وصف العطل *' : 'Description *'}</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="office-input h-auto w-full py-2"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-semibold">{isAr ? 'الإجراء المبدئي' : 'Initial Action'}</label>
          <input
            type="text"
            value={actionTaken}
            onChange={(e) => setActionTaken(e.target.value)}
            className="office-input w-full"
          />
        </div>
        {error && <div className="text-sm text-[#C50F1F]">{error}</div>}
        <div className="flex justify-end gap-2.5 border-t border-[#E5E5E5] pt-4 dark:border-[#3D3D3D]">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-[4px] border border-[#D9D9D9] px-5 text-sm font-medium dark:border-[#3D3D3D]"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button type="submit" className="office-accent-bg h-10 rounded-[4px] px-6 text-sm font-semibold">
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
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="border border-[#E5E5E5] bg-[#F8F9FA] p-3 text-sm dark:border-[#3D3D3D] dark:bg-[#2B2B2B]">
          {ticket.description}
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-semibold">
            {isAr ? 'الإجراء المتخذ' : 'Resolution Action'}
          </label>
          <textarea
            rows={2}
            value={actionTaken}
            onChange={(e) => setActionTaken(e.target.value)}
            className="office-input h-auto w-full py-2"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-semibold">{isAr ? 'التكلفة النهائية' : 'Final Cost'}</label>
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
        {error && <div className="text-sm text-[#C50F1F]">{error}</div>}
        <div className="flex justify-end gap-2.5 border-t border-[#E5E5E5] pt-4 dark:border-[#3D3D3D]">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-[4px] border border-[#D9D9D9] px-5 text-sm font-medium dark:border-[#3D3D3D]"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button type="submit" className="office-accent-bg h-10 rounded-[4px] px-6 text-sm font-semibold">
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
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <input ref={ref} type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
        <div className="flex flex-wrap items-center gap-3.5 border border-[#E5E5E5] bg-[#F8F9FA] p-3.5 dark:border-[#3D3D3D] dark:bg-[#2B2B2B]">
          <AvatarBadge avatarUrl={avatarUrl} firstName={firstName} lastName={lastName} size="lg" />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => ref.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-[#D9D9D9] bg-[#FFFFFF] px-3 text-sm font-medium dark:border-[#3D3D3D] dark:bg-[#252525]"
            >
              <Camera className="h-4 w-4" />
              <span>{isAr ? 'تغيير الصورة' : 'Change'}</span>
            </button>
            {AVATAR_PRESET_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setAvatarUrl(key)}
                className={`flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br ${AVATAR_GRADIENTS[key]} ${
                  avatarUrl === key ? 'ring-2 ring-[#0078D4] ring-offset-1' : 'opacity-80'
                }`}
              >
                {avatarUrl === key && <Check className="h-3.5 w-3.5 text-white" />}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3.5">
          <div>
            <label className="mb-1.5 block text-sm font-semibold">{isAr ? 'الاسم *' : 'First Name *'}</label>
            <input
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="office-input w-full"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-semibold">{isAr ? 'اللقب *' : 'Last Name *'}</label>
            <input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="office-input w-full"
            />
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-semibold">{isAr ? 'الصفة الوظيفية' : 'Role'}</label>
          <input
            type="text"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="office-input w-full"
          />
        </div>
        {error && <div className="text-sm text-[#C50F1F]">{error}</div>}
        <div className="flex justify-end gap-2.5 border-t border-[#E5E5E5] pt-4 dark:border-[#3D3D3D]">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-[4px] border border-[#D9D9D9] px-5 text-sm font-medium dark:border-[#3D3D3D]"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button type="submit" className="office-accent-bg h-10 rounded-[4px] px-6 text-sm font-semibold">
            {isAr ? 'حفظ' : 'Save'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
