import { Pencil, Plus, Search, Trash2, Users, X } from 'lucide-react';
import { Beneficiary, Language, tr } from '../../types';
import { formatNumber, getAvatarPresetForName } from '../../utils/format';
import { AvatarBadge } from '../AvatarBadge';

export function BeneficiariesView({
  lang,
  totalCount,
  beneficiaries,
  assetCountByBen,
  search,
  onSearchChange,
  onAdd,
  onEdit,
  onDelete,
  onFilterByBeneficiary,
}: {
  lang: Language;
  totalCount: number;
  beneficiaries: Beneficiary[];
  assetCountByBen: Map<string, number>;
  search: string;
  onSearchChange: (val: string) => void;
  onAdd: () => void;
  onEdit: (b: Beneficiary) => void;
  onDelete: (b: Beneficiary) => void;
  onFilterByBeneficiary: (name: string) => void;
}) {
  return (
    <div key="beneficiaries" className="page-transition flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3.5 lg:p-4">
      <div className="surface-card flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Unified Toolbar */}
        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b px-3.5 py-2.5"
          style={{ borderColor: 'var(--office-border)', backgroundColor: 'var(--office-chrome)' }}
        >
          <div className="flex flex-1 items-center gap-3">
            <div className="relative min-w-[200px] flex-1 max-w-md">
              <Search
                className="pointer-events-none absolute top-1/2 start-2.5 h-4 w-4 -translate-y-1/2"
                style={{ color: 'var(--office-muted)' }}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={tr(
                  lang,
                  'بحث بالاسم، القسم، أو الهاتف...',
                  'Search by name, department, or phone...',
                  'Rechercher par nom, service ou téléphone...'
                )}
                className={`input-field w-full ps-8 ${search ? 'pe-8' : 'pe-3'}`}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label={tr(lang, 'مسح البحث', 'Clear search', 'Effacer')}
                  className="absolute top-1/2 end-1.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded hover:bg-[var(--office-row-hover)]"
                  style={{ color: 'var(--office-muted)' }}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <span className="hidden text-[0.8rem] font-medium sm:inline" style={{ color: 'var(--office-muted)' }}>
              {tr(lang, 'الإجمالي:', 'Total:', 'Total :')}{' '}
              <strong className="font-mono-tabular" style={{ color: 'var(--office-text)' }}>
                {formatNumber(totalCount, lang)}
              </strong>
            </span>
          </div>

          <button type="button" onClick={onAdd} className="btn-primary">
            <Plus className="h-4 w-4" />
            <span>{tr(lang, 'إضافة مستفيد', 'Add Beneficiary', 'Ajouter')}</span>
          </button>
        </div>

        {/* Table */}
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="data-grid">
            <thead>
              <tr>
                <th className="w-14 text-center">#</th>
                <th className="text-start">{tr(lang, 'الاسم الكامل', 'Name', 'Nom complet')}</th>
                <th className="text-start">{tr(lang, 'القسم / المصلحة', 'Department', 'Service')}</th>
                <th className="text-center">{tr(lang, 'الهاتف', 'Phone', 'Téléphone')}</th>
                <th className="text-center">{tr(lang, 'الأجهزة المسندة', 'Assets', 'Équipements')}</th>
                <th className="text-start">{tr(lang, 'ملاحظات', 'Notes', 'Notes')}</th>
                <th className="w-36 text-center">{tr(lang, 'إجراءات', 'Actions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {beneficiaries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center">
                    <div className="mx-auto flex max-w-md flex-col items-center gap-3">
                      <div className="empty-icon-frame h-12 w-12">
                        <Users className="h-6 w-6" />
                      </div>
                      <div className="text-[0.95rem] font-bold">
                        {tr(lang, 'لا يوجد مستفيدون مسجلون.', 'No beneficiaries recorded.', 'Aucun bénéficiaire enregistré.')}
                      </div>
                      <p className="text-[0.84rem]" style={{ color: 'var(--office-muted)' }}>
                        {tr(
                          lang,
                          'أضف المستفيدين لتسهيل إسناد العتاد وتتبع المسؤولية.',
                          'Add beneficiaries to streamline hardware assignment and tracking.',
                          'Ajoutez des bénéficiaires pour faciliter l’attribution du matériel.'
                        )}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                beneficiaries.map((b) => {
                  const count =
                    typeof b.asset_count === 'number'
                      ? b.asset_count
                      : assetCountByBen.get(b.name) ?? 0;
                  const parts = b.name.trim().split(/\s+/);
                  return (
                    <tr key={b.id}>
                      <td className="font-mono-tabular text-center text-[0.8rem]" style={{ color: 'var(--office-muted)' }}>
                        {b.id}
                      </td>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <AvatarBadge
                            avatarUrl={getAvatarPresetForName(b.name)}
                            firstName={parts[0] || b.name}
                            lastName={parts[1] || ''}
                            size="sm"
                          />
                          <span className="font-semibold">{b.name}</span>
                        </div>
                      </td>
                      <td style={{ color: 'var(--office-secondary)' }}>{b.department || '—'}</td>
                      <td dir="ltr" className="font-mono-tabular text-center" style={{ color: 'var(--office-secondary)' }}>
                        {b.phone || '—'}
                      </td>
                      <td className="text-center">
                        {count > 0 ? (
                          <button
                            type="button"
                            onClick={() => onFilterByBeneficiary(b.name)}
                            className="accent-soft-bg accent-text font-mono-tabular rounded-full px-2.5 py-0.5 text-[0.78rem] font-bold hover:underline"
                          >
                            {formatNumber(count, lang)}
                          </button>
                        ) : (
                          <span className="font-mono-tabular text-[0.8rem]" style={{ color: 'var(--office-muted)' }}>
                            0
                          </span>
                        )}
                      </td>
                      <td style={{ color: 'var(--office-secondary)' }}>
                        <div className="max-w-[16rem] truncate" title={b.notes}>
                          {b.notes || '—'}
                        </div>
                      </td>
                      <td className="text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onEdit(b)}
                            className="btn-secondary h-7 px-2.5 text-[0.78rem]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>{tr(lang, 'تعديل', 'Edit', 'Modifier')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(b)}
                            className="btn-secondary btn-danger h-7 w-7 px-0"
                            title={tr(lang, 'حذف', 'Delete', 'Supprimer')}
                            aria-label={tr(lang, 'حذف المستفيد', 'Delete beneficiary', 'Supprimer')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
