import React, { useState } from 'react';
import { X } from 'lucide-react';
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
  formatDeviceType,
  formatStatus,
  tr,
} from '../types';
import { formatCurrency } from '../utils/format';
import { AssetStatusBadge, MaintenanceStatusBadge } from './ui/StatusBadge';

const labelStyle: React.CSSProperties = { color: 'var(--office-secondary)' };
const mutedStyle: React.CSSProperties = { color: 'var(--office-muted)' };
const dividerStyle: React.CSSProperties = { borderColor: 'var(--office-gridline)' };
const errorBoxStyle: React.CSSProperties = {
  borderColor: 'var(--status-danger-border)',
  backgroundColor: 'var(--status-danger-bg)',
  color: 'var(--status-danger)',
};

export function ModalShell({
  lang,
  title,
  subtitle,
  onClose,
  maxWidth = 'max-w-xl',
  children,
}: {
  lang?: Language;
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  const closeLabel = lang ? tr(lang, 'إغلاق', 'Close', 'Fermer') : 'Close';
  return (
    <div
      className="no-print backdrop-fade fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`modal-pop flex max-h-[90dvh] w-full ${maxWidth} flex-col overflow-hidden rounded-xl border`}
        style={{
          borderColor: 'var(--office-border-strong)',
          backgroundColor: 'var(--office-surface-elevated)',
          boxShadow: 'var(--office-shadow-lg)',
        }}
      >
        <div
          className="flex shrink-0 items-center justify-between gap-3 border-b px-5 py-3.5"
          style={{ borderColor: 'var(--office-border)', backgroundColor: 'var(--office-chrome)' }}
        >
          <div className="min-w-0">
            <h3 className="truncate text-[0.98rem] font-bold">{title}</h3>
            {subtitle && (
              <p className="mt-0.5 truncate text-[0.78rem]" style={mutedStyle}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="btn-ghost h-8 w-8 shrink-0 px-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  lang,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = false,
  onConfirm,
  onCancel,
}: {
  lang?: Language;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <ModalShell lang={lang} title={title} onClose={onCancel} maxWidth="max-w-md">
      <p className="text-[0.88rem] leading-relaxed" style={labelStyle}>
        {message}
      </p>
      <div className="mt-5 flex justify-end gap-2 border-t pt-4" style={dividerStyle}>
        <button type="button" onClick={onCancel} className="btn-secondary">
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={danger ? 'btn-danger-solid' : 'btn-primary'}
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
    if (!localBenOpts.includes(clean)) setLocalBenOpts((prev) => [...prev, clean].sort());
    setBeneficiary(clean);
    setQuickBenName('');
    setShowQuickBen(false);
  };

  const handleQuickSup = async () => {
    const clean = quickSupName.trim();
    if (!clean) return;
    if (onQuickAddSupplier) await onQuickAddSupplier(clean);
    if (!localSupOpts.includes(clean)) setLocalSupOpts((prev) => [...prev, clean].sort());
    setSupplier(clean);
    setQuickSupName('');
    setShowQuickSup(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serial.trim() || !designation.trim()) {
      setError(
        tr(
          lang,
          'يرجى إدخال الرقم التسلسلي والتعيين على الأقل.',
          'Serial Number and Designation are required.',
          'Le numéro de série et la désignation sont requis.'
        )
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
      lang={lang}
      title={
        editing
          ? tr(lang, `تعديل بيانات الجهاز #${editing.id}`, `Edit Asset #${editing.id}`, `Modifier l’équipement #${editing.id}`)
          : tr(lang, 'إضافة جهاز جديد', 'Add New Asset', 'Ajouter un équipement')
      }
      subtitle={tr(
        lang,
        'أدخل تفاصيل الجهاز بدقة لحفظها مباشرة في قاعدة البيانات.',
        'Enter device details to save them to the database.',
        'Saisissez les détails de l’appareil pour les enregistrer.'
      )}
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
              {tr(lang, 'الرقم التسلسلي *', 'Serial Number *', 'N° de série *')}
            </label>
            <input
              type="text"
              dir="ltr"
              autoFocus
              value={serial}
              onChange={(e) => setSerial(e.target.value)}
              placeholder="SN-2026-0001"
              className="input-field font-latin w-full"
            />
          </div>
          <div>
            <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
              {tr(lang, 'صنف الجهاز *', 'Device Type *', 'Type d’appareil *')}
            </label>
            <select
              value={deviceType}
              onChange={(e) => setDeviceType(e.target.value)}
              className="input-field w-full"
            >
              {deviceTypeOptions.map((dt) => (
                <option key={dt} value={dt}>
                  {formatDeviceType(dt, lang)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
            {tr(lang, 'التعيين *', 'Designation *', 'Désignation *')}
          </label>
          <input
            type="text"
            value={designation}
            onChange={(e) => setDesignation(e.target.value)}
            placeholder={tr(lang, 'مثال: حاسوب مكتبي Dell OptiPlex 7010', 'e.g., Dell OptiPlex 7010', 'ex. : Dell OptiPlex 7010')}
            className="input-field w-full"
          />
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-[0.8rem] font-semibold" style={labelStyle}>
                {tr(lang, 'المستفيد', 'Beneficiary', 'Bénéficiaire')}
              </label>
              <button
                type="button"
                onClick={() => setShowQuickBen((v) => !v)}
                className="accent-text text-[0.76rem] font-semibold hover:underline"
              >
                {showQuickBen ? tr(lang, 'إلغاء', 'Cancel', 'Annuler') : tr(lang, '+ إضافة سريعة', '+ Quick add', '+ Nouveau')}
              </button>
            </div>
            {showQuickBen ? (
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={quickBenName}
                  onChange={(e) => setQuickBenName(e.target.value)}
                  placeholder={tr(lang, 'اسم المستفيد الجديد', 'New beneficiary name', 'Nom du bénéficiaire')}
                  className="input-field min-w-0 flex-1"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleQuickBen();
                    }
                  }}
                />
                <button type="button" onClick={handleQuickBen} className="btn-primary h-[2.3rem] px-3 text-[0.8rem]">
                  {tr(lang, 'إضافة', 'Add', 'Ajouter')}
                </button>
              </div>
            ) : (
              <select
                value={beneficiary}
                onChange={(e) => setBeneficiary(e.target.value)}
                className="input-field w-full"
              >
                <option value="">{tr(lang, '— بدون مستفيد (في المخزن) —', '— Unassigned —', '— Non affecté —')}</option>
                {localBenOpts.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-[0.8rem] font-semibold" style={labelStyle}>
                {tr(lang, 'المزود', 'Supplier', 'Fournisseur')}
              </label>
              <button
                type="button"
                onClick={() => setShowQuickSup((v) => !v)}
                className="accent-text text-[0.76rem] font-semibold hover:underline"
              >
                {showQuickSup ? tr(lang, 'إلغاء', 'Cancel', 'Annuler') : tr(lang, '+ إضافة سريعة', '+ Quick add', '+ Nouveau')}
              </button>
            </div>
            {showQuickSup ? (
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={quickSupName}
                  onChange={(e) => setQuickSupName(e.target.value)}
                  placeholder={tr(lang, 'اسم المزود الجديد', 'New supplier name', 'Nom du fournisseur')}
                  className="input-field min-w-0 flex-1"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleQuickSup();
                    }
                  }}
                />
                <button type="button" onClick={handleQuickSup} className="btn-primary h-[2.3rem] px-3 text-[0.8rem]">
                  {tr(lang, 'إضافة', 'Add', 'Ajouter')}
                </button>
              </div>
            ) : (
              <select
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                className="input-field w-full"
              >
                <option value="">{tr(lang, '— بدون مزود —', '— No supplier —', '— Sans fournisseur —')}</option>
                {localSupOpts.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
              {tr(lang, 'الحالة *', 'Status *', 'Statut *')}
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as AssetStatus)}
              className="input-field w-full"
            >
              {ASSET_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {formatStatus(s, lang)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
              {tr(lang, 'تاريخ الاستلام', 'Receipt Date', 'Date de réception')}
            </label>
            <input
              type="date"
              dir="ltr"
              value={receiptDate}
              onChange={(e) => setReceiptDate(e.target.value)}
              className="input-field font-mono-tabular w-full"
            />
          </div>
          <div>
            <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
              {tr(lang, 'رقم سند C12', 'C12 Voucher No', 'N° Bon C12')}
            </label>
            <input
              type="text"
              dir="ltr"
              value={c12}
              onChange={(e) => setC12(e.target.value)}
              placeholder="C12-2026-01"
              className="input-field font-mono-tabular w-full"
            />
          </div>
        </div>

        {error && (
          <div className="rounded-lg border px-3.5 py-2.5 text-[0.82rem] font-semibold" style={errorBoxStyle}>
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 border-t pt-4" style={dividerStyle}>
          <button type="button" onClick={onClose} className="btn-secondary">
            {tr(lang, 'إلغاء', 'Cancel', 'Annuler')}
          </button>
          <button type="submit" disabled={saving} className="btn-primary px-5">
            {saving
              ? tr(lang, 'جاري الحفظ...', 'Saving...', 'Enregistrement...')
              : editing
                ? tr(lang, 'حفظ التعديلات', 'Save Changes', 'Enregistrer')
                : tr(lang, 'حفظ الجهاز', 'Save Asset', 'Enregistrer')}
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
  onSave: (payload: { name: string; department: string; phone: string; notes: string }) => Promise<string | null>;
  onClose: () => void;
}) {
  const [name, setName] = useState(editing?.name ?? '');
  const [department, setDepartment] = useState(editing?.department ?? '');
  const [phone, setPhone] = useState(editing?.phone ?? '');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(tr(lang, 'اسم المستفيد مطلوب.', 'Beneficiary name is required.', 'Le nom du bénéficiaire est requis.'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      const err = await onSave({ name: name.trim(), department: department.trim(), phone: phone.trim(), notes: notes.trim() });
      if (err) setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      lang={lang}
      title={
        editing
          ? tr(lang, 'تعديل بيانات المستفيد', 'Edit Beneficiary', 'Modifier le bénéficiaire')
          : tr(lang, 'إضافة مستفيد جديد', 'Add Beneficiary', 'Ajouter un bénéficiaire')
      }
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
            {tr(lang, 'الاسم الكامل *', 'Full Name *', 'Nom complet *')}
          </label>
          <input type="text" autoFocus value={name} onChange={(e) => setName(e.target.value)} className="input-field w-full" />
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
              {tr(lang, 'القسم / المصلحة', 'Department', 'Service / Département')}
            </label>
            <input type="text" value={department} onChange={(e) => setDepartment(e.target.value)} className="input-field w-full" />
          </div>
          <div>
            <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
              {tr(lang, 'الهاتف', 'Phone', 'Téléphone')}
            </label>
            <input type="text" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} className="input-field font-mono-tabular w-full" />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
            {tr(lang, 'ملاحظات', 'Notes', 'Notes')}
          </label>
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="input-field h-auto w-full py-2" />
        </div>
        {error && (
          <div className="rounded-lg border px-3.5 py-2.5 text-[0.82rem] font-semibold" style={errorBoxStyle}>
            {error}
          </div>
        )}
        <div className="flex justify-end gap-2 border-t pt-4" style={dividerStyle}>
          <button type="button" onClick={onClose} className="btn-secondary">
            {tr(lang, 'إلغاء', 'Cancel', 'Annuler')}
          </button>
          <button type="submit" disabled={saving} className="btn-primary px-5">
            {tr(lang, 'حفظ', 'Save', 'Enregistrer')}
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
  onSave: (payload: { name: string; contact_info: string; phone: string; notes: string }) => Promise<string | null>;
  onClose: () => void;
}) {
  const [name, setName] = useState(editing?.name ?? '');
  const [contactInfo, setContactInfo] = useState(editing?.contact_info ?? '');
  const [phone, setPhone] = useState(editing?.phone ?? '');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(tr(lang, 'اسم المزود مطلوب.', 'Supplier name is required.', 'Le nom du fournisseur est requis.'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      const err = await onSave({ name: name.trim(), contact_info: contactInfo.trim(), phone: phone.trim(), notes: notes.trim() });
      if (err) setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      lang={lang}
      title={
        editing
          ? tr(lang, 'تعديل بيانات المزود', 'Edit Supplier', 'Modifier le fournisseur')
          : tr(lang, 'إضافة مزود جديد', 'Add Supplier', 'Ajouter un fournisseur')
      }
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
            {tr(lang, 'اسم الشركة / المزود *', 'Supplier / Company Name *', 'Nom du fournisseur *')}
          </label>
          <input type="text" autoFocus value={name} onChange={(e) => setName(e.target.value)} className="input-field w-full" />
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
              {tr(lang, 'العنوان / جهة الاتصال', 'Address / Contact', 'Adresse / Contact')}
            </label>
            <input type="text" value={contactInfo} onChange={(e) => setContactInfo(e.target.value)} className="input-field w-full" />
          </div>
          <div>
            <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
              {tr(lang, 'الهاتف', 'Phone', 'Téléphone')}
            </label>
            <input type="text" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} className="input-field font-mono-tabular w-full" />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
            {tr(lang, 'ملاحظات', 'Notes', 'Notes')}
          </label>
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="input-field h-auto w-full py-2" />
        </div>
        {error && (
          <div className="rounded-lg border px-3.5 py-2.5 text-[0.82rem] font-semibold" style={errorBoxStyle}>
            {error}
          </div>
        )}
        <div className="flex justify-end gap-2 border-t pt-4" style={dividerStyle}>
          <button type="button" onClick={onClose} className="btn-secondary">
            {tr(lang, 'إلغاء', 'Cancel', 'Annuler')}
          </button>
          <button type="submit" disabled={saving} className="btn-primary px-5">
            {tr(lang, 'حفظ', 'Save', 'Enregistrer')}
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
  return (
    <ModalShell
      lang={lang}
      title={tr(lang, `سجل الجهاز: ${asset.serial_number}`, `Asset History: ${asset.serial_number}`, `Historique : ${asset.serial_number}`)}
      subtitle={asset.designation}
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5">
        <div
          className="grid grid-cols-2 gap-3 rounded-lg border p-3.5 text-[0.82rem] sm:grid-cols-4"
          style={{ borderColor: 'var(--office-gridline)', backgroundColor: 'var(--office-chrome)' }}
        >
          <div>
            <div style={mutedStyle}>{tr(lang, 'التعيين', 'Designation', 'Désignation')}</div>
            <div className="mt-0.5 font-semibold">{asset.designation}</div>
          </div>
          <div>
            <div style={mutedStyle}>{tr(lang, 'الصنف', 'Category', 'Catégorie')}</div>
            <div className="mt-0.5 font-semibold">{formatDeviceType(asset.device_type, lang)}</div>
          </div>
          <div>
            <div style={mutedStyle}>{tr(lang, 'المستفيد الحالي', 'Current User', 'Utilisateur actuel')}</div>
            <div className="mt-0.5 font-semibold">{asset.beneficiary || '—'}</div>
          </div>
          <div>
            <div style={mutedStyle}>{tr(lang, 'الحالة', 'Status', 'Statut')}</div>
            <div className="mt-1">
              <AssetStatusBadge status={asset.status} lang={lang} />
            </div>
          </div>
        </div>

        <div>
          <h4 className="mb-2 text-[0.88rem] font-bold">
            {tr(lang, 'سجل انتقال المستفيدين', 'Beneficiary Assignment History', 'Historique des affectations')}
          </h4>
          {beneficiaryHistory.length === 0 ? (
            <div
              className="rounded-lg border border-dashed p-5 text-center text-[0.82rem]"
              style={{ borderColor: 'var(--office-border-strong)', color: 'var(--office-muted)' }}
            >
              {tr(lang, 'لا توجد حركات مسجلة.', 'No assignment history.', 'Aucun mouvement enregistré.')}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border" style={{ borderColor: 'var(--office-border)' }}>
              <table className="data-grid">
                <thead>
                  <tr>
                    <th className="text-start">{tr(lang, 'المستفيد', 'Beneficiary', 'Bénéficiaire')}</th>
                    <th className="text-center">{tr(lang, 'تاريخ التخصيص', 'Assigned', 'Affecté le')}</th>
                    <th className="text-center">{tr(lang, 'تاريخ الإرجاع', 'Unassigned', 'Restitué le')}</th>
                  </tr>
                </thead>
                <tbody>
                  {beneficiaryHistory.map((h) => (
                    <tr key={h.id}>
                      <td className="font-medium">{h.beneficiary_name}</td>
                      <td className="font-mono-tabular text-center">{h.assigned_at}</td>
                      <td className="font-mono-tabular text-center">
                        {h.unassigned_at || tr(lang, 'حالي', 'Current', 'Actuel')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div>
          <h4 className="mb-2 text-[0.88rem] font-bold">
            {tr(lang, 'سجل الصيانة', 'Maintenance History', 'Historique de maintenance')}
          </h4>
          {maintenanceLogs.length === 0 ? (
            <div
              className="rounded-lg border border-dashed p-5 text-center text-[0.82rem]"
              style={{ borderColor: 'var(--office-border-strong)', color: 'var(--office-muted)' }}
            >
              {tr(lang, 'لا توجد تذاكر صيانة لهذا الجهاز.', 'No maintenance tickets recorded.', 'Aucun ticket de maintenance.')}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border" style={{ borderColor: 'var(--office-border)' }}>
              <table className="data-grid">
                <thead>
                  <tr>
                    <th className="text-center">{tr(lang, 'التاريخ', 'Date', 'Date')}</th>
                    <th className="text-start">{tr(lang, 'الوصف', 'Issue', 'Panne')}</th>
                    <th className="text-start">{tr(lang, 'الإجراء', 'Action', 'Intervention')}</th>
                    <th className="text-center">{tr(lang, 'الحالة', 'Status', 'Statut')}</th>
                    <th className="text-center">{tr(lang, 'التكلفة', 'Cost', 'Coût')}</th>
                  </tr>
                </thead>
                <tbody>
                  {maintenanceLogs.map((m) => (
                    <tr key={m.id}>
                      <td className="font-mono-tabular text-center">{m.issue_date}</td>
                      <td>{m.description}</td>
                      <td style={labelStyle}>{m.action_taken || '—'}</td>
                      <td className="text-center">
                        <MaintenanceStatusBadge status={m.status} lang={lang} />
                      </td>
                      <td className="font-mono-tabular text-center font-medium">
                        {formatCurrency(m.cost, lang, 2)}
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
  defaultAssetId,
  onSave,
  onClose,
}: {
  lang: Language;
  assets: Asset[];
  defaultAssetId?: number | null;
  onSave: (payload: {
    asset_id: number;
    issue_date: string;
    description: string;
    action_taken: string;
    cost: number;
  }) => Promise<string | null>;
  onClose: () => void;
}) {
  const [assetId, setAssetId] = useState<number>(defaultAssetId || assets[0]?.id || 0);
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [actionTaken, setActionTaken] = useState('');
  const [cost, setCost] = useState('0');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetId || !description.trim()) {
      setError(
        tr(lang, 'يرجى اختيار جهاز وإدخال وصف العطل.', 'Select an asset and enter description.', 'Sélectionnez un appareil et décrivez la panne.')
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
      lang={lang}
      title={tr(lang, 'فتح تذكرة صيانة جديدة', 'Open Maintenance Ticket', 'Ouvrir un ticket de maintenance')}
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
            {tr(lang, 'الجهاز *', 'Asset *', 'Équipement *')}
          </label>
          <select value={assetId} onChange={(e) => setAssetId(Number(e.target.value))} className="input-field w-full">
            {assets.map((a) => (
              <option key={a.id} value={a.id}>
                #{a.id} — {a.serial_number} ({a.designation})
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
              {tr(lang, 'تاريخ العطل', 'Issue Date', 'Date de la panne')}
            </label>
            <input type="date" dir="ltr" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="input-field font-mono-tabular w-full" />
          </div>
          <div>
            <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
              {tr(lang, 'التكلفة التقديرية', 'Cost', 'Coût estimé')}
            </label>
            <input type="number" min="0" step="0.01" dir="ltr" value={cost} onChange={(e) => setCost(e.target.value)} className="input-field font-mono-tabular w-full" />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
            {tr(lang, 'وصف العطل *', 'Description *', 'Description *')}
          </label>
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="input-field h-auto w-full py-2" />
        </div>
        <div>
          <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
            {tr(lang, 'الإجراء المبدئي', 'Initial Action', 'Action initiale')}
          </label>
          <input type="text" value={actionTaken} onChange={(e) => setActionTaken(e.target.value)} className="input-field w-full" />
        </div>
        {error && (
          <div className="rounded-lg border px-3.5 py-2.5 text-[0.82rem] font-semibold" style={errorBoxStyle}>
            {error}
          </div>
        )}
        <div className="flex justify-end gap-2 border-t pt-4" style={dividerStyle}>
          <button type="button" onClick={onClose} className="btn-secondary">
            {tr(lang, 'إلغاء', 'Cancel', 'Annuler')}
          </button>
          <button type="submit" className="btn-primary px-5">
            {tr(lang, 'فتح التذكرة', 'Open Ticket', 'Ouvrir')}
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
  const [actionTaken, setActionTaken] = useState(ticket.action_taken || '');
  const [cost, setCost] = useState(String(ticket.cost ?? 0));
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = await onSave({ ticket_id: ticket.id, action_taken: actionTaken.trim(), cost: Number(cost) || 0 });
    if (err) setError(err);
  };

  return (
    <ModalShell
      lang={lang}
      title={tr(lang, `إغلاق تذكرة الصيانة #${ticket.id}`, `Resolve Ticket #${ticket.id}`, `Clôturer le ticket #${ticket.id}`)}
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div
          className="rounded-lg border p-3 text-[0.86rem]"
          style={{ borderColor: 'var(--office-gridline)', backgroundColor: 'var(--office-chrome)', color: 'var(--office-secondary)' }}
        >
          {ticket.description}
        </div>
        <div>
          <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
            {tr(lang, 'الإجراء المتخذ', 'Resolution Action', 'Action effectuée')}
          </label>
          <textarea rows={3} value={actionTaken} onChange={(e) => setActionTaken(e.target.value)} className="input-field h-auto w-full py-2" />
        </div>
        <div>
          <label className="mb-1 block text-[0.8rem] font-semibold" style={labelStyle}>
            {tr(lang, 'التكلفة النهائية', 'Final Cost', 'Coût final')}
          </label>
          <input type="number" min="0" step="0.01" dir="ltr" value={cost} onChange={(e) => setCost(e.target.value)} className="input-field font-mono-tabular w-full" />
        </div>
        {error && (
          <div className="rounded-lg border px-3.5 py-2.5 text-[0.82rem] font-semibold" style={errorBoxStyle}>
            {error}
          </div>
        )}
        <div className="flex justify-end gap-2 border-t pt-4" style={dividerStyle}>
          <button type="button" onClick={onClose} className="btn-secondary">
            {tr(lang, 'إلغاء', 'Cancel', 'Annuler')}
          </button>
          <button type="submit" className="btn-primary px-5">
            {tr(lang, 'تأكيد الإنجاز', 'Mark Resolved', 'Confirmer')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
