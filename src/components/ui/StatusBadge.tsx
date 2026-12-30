import { AssetStatus, Language, MaintenanceStatus, formatStatus, tr } from '../../types';

export function assetStatusChipClass(st: AssetStatus): string {
  if (st === 'في المخزن') return 'status-chip status-chip-stock';
  if (st === 'قيد الاستغلال') return 'status-chip status-chip-assigned';
  if (st === 'قيد الصيانة') return 'status-chip status-chip-maint';
  return 'status-chip status-chip-retired';
}

export function AssetStatusBadge({ status, lang }: { status: AssetStatus; lang: Language }) {
  return <span className={assetStatusChipClass(status)}>{formatStatus(status, lang)}</span>;
}

export function MaintenanceStatusBadge({
  status,
  lang,
}: {
  status: MaintenanceStatus;
  lang: Language;
}) {
  const isOpen = status === 'مفتوح';
  return (
    <span className={`status-chip ${isOpen ? 'status-chip-maint' : 'status-chip-stock'}`}>
      {isOpen ? tr(lang, 'مفتوح', 'Open', 'Ouvert') : tr(lang, 'منجز', 'Resolved', 'Résolu')}
    </span>
  );
}
