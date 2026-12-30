import React from 'react';
import {
  Check,
  Clock,
  Database,
  FolderOpen,
  Globe,
  KeyRound,
  Moon,
  Palette,
  RotateCcw,
  Save,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { Language, ThemeMode, ThemePreset, tr } from '../../types';

export function SettingsView({
  lang,
  theme,
  preset,
  desktopMode,
  dbPath,
  defaultDbPath,
  dbPathDraft,
  backupDir,
  defaultBackupDir,
  backupDirDraft,
  autoBackupEnabled,
  lastBackupAt,
  lastBackupPath,
  curPw,
  newPw,
  pwMsg,
  onSetLanguage,
  onSetTheme,
  onSetPreset,
  onDbPathDraftChange,
  onSaveDbDir,
  onBrowseDbDir,
  onOpenDbDir,
  onBackupDirDraftChange,
  onSaveBackupDir,
  onBrowseBackupDir,
  onOpenBackupDir,
  onToggleAutoBackup,
  onBackup,
  onRestore,
  onCurPwChange,
  onNewPwChange,
  onChangePassword,
}: {
  lang: Language;
  theme: ThemeMode;
  preset: ThemePreset;
  desktopMode: boolean;
  dbPath: string;
  defaultDbPath: string;
  dbPathDraft: string;
  backupDir: string;
  defaultBackupDir: string;
  backupDirDraft: string;
  autoBackupEnabled: boolean;
  lastBackupAt: string;
  lastBackupPath: string;
  curPw: string;
  newPw: string;
  pwMsg: { text: string; kind: 'ok' | 'err' } | null;
  onSetLanguage: (lang: Language) => void;
  onSetTheme: (theme: ThemeMode) => void;
  onSetPreset: (preset: ThemePreset) => void;
  onDbPathDraftChange: (v: string) => void;
  onSaveDbDir: (explicit?: string) => void;
  onBrowseDbDir: () => void;
  onOpenDbDir: () => void;
  onBackupDirDraftChange: (v: string) => void;
  onSaveBackupDir: (explicit?: string) => void;
  onBrowseBackupDir: () => void;
  onOpenBackupDir: () => void;
  onToggleAutoBackup: () => void;
  onBackup: () => void;
  onRestore: () => void;
  onCurPwChange: (v: string) => void;
  onNewPwChange: (v: string) => void;
  onChangePassword: (e: React.FormEvent) => void;
}) {
  return (
    <div key="settings" className="page-transition min-h-0 flex-1 overflow-y-auto p-4 lg:p-5">
      <div className="mx-auto grid max-w-4xl grid-cols-1 gap-4">
        {/* Language Selector */}
        <section className="surface-card p-5">
          <div className="mb-3.5 flex items-center gap-2">
            <Globe className="accent-text h-4.5 w-4.5" />
            <h2 className="text-[0.95rem] font-bold">
              {tr(lang, 'لغة الواجهة', 'Interface Language', 'Langue de l’interface')}
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {(
              [
                { key: 'ar', label: 'العربية', sub: 'من اليمين لليسار (RTL)' },
                { key: 'fr', label: 'Français', sub: 'Gauche à droite (LTR)' },
                { key: 'en', label: 'English', sub: 'Left to right (LTR)' },
              ] as const
            ).map((item) => {
              const active = lang === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSetLanguage(item.key)}
                  className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-start transition-colors ${
                    active
                      ? 'border-[var(--office-accent)] bg-[var(--office-accent-soft)]'
                      : 'border-[var(--office-border)] hover:bg-[var(--office-row-hover)]'
                  }`}
                >
                  <div>
                    <div className="text-[0.9rem] font-semibold">{item.label}</div>
                    <div className="text-[0.74rem]" style={{ color: 'var(--office-muted)' }}>
                      {item.sub}
                    </div>
                  </div>
                  {active && <Check className="accent-text h-4 w-4 shrink-0" />}
                </button>
              );
            })}
          </div>
        </section>

        {/* Theme & Accent */}
        <section className="surface-card p-5">
          <div className="mb-3.5 flex items-center gap-2">
            <Palette className="accent-text h-4.5 w-4.5" />
            <h2 className="text-[0.95rem] font-bold">
              {tr(lang, 'المظهر واللون الرئيسي', 'Theme & Accent', 'Thème et couleur')}
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {(
              [
                { key: 'light', label: tr(lang, 'فاتح مريح', 'Calm Light', 'Clair doux'), icon: Sun },
                { key: 'dark', label: tr(lang, 'داكن هادئ', 'Calm Dark', 'Sombre doux'), icon: Moon },
              ] as const
            ).map((mode) => {
              const Icon = mode.icon;
              const active = theme === mode.key;
              return (
                <button
                  key={mode.key}
                  type="button"
                  onClick={() => onSetTheme(mode.key)}
                  className={`flex h-10 items-center justify-center gap-2 rounded-lg border px-3 text-[0.86rem] font-semibold transition-colors ${
                    active
                      ? 'border-[var(--office-accent)] bg-[var(--office-accent-soft)] text-[var(--office-accent-text)]'
                      : 'border-[var(--office-border)] hover:bg-[var(--office-row-hover)]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{mode.label}</span>
                </button>
              );
            })}
            {(
              [
                {
                  key: 'fluent_blue',
                  label: tr(lang, 'أزرق هادئ', 'Steel Blue', 'Bleu acier'),
                  swatch: theme === 'dark' ? '#4c9af0' : '#1d68b8',
                },
                {
                  key: 'excel_green',
                  label: tr(lang, 'أخضر هادئ', 'Botanical Green', 'Vert doux'),
                  swatch: theme === 'dark' ? '#3fb87e' : '#157347',
                },
              ] as const
            ).map((p) => {
              const active = preset === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => onSetPreset(p.key)}
                  className={`flex h-10 items-center justify-center gap-2 rounded-lg border px-3 text-[0.86rem] font-semibold transition-colors ${
                    active
                      ? 'border-[var(--office-accent)] bg-[var(--office-accent-soft)] text-[var(--office-accent-text)]'
                      : 'border-[var(--office-border)] hover:bg-[var(--office-row-hover)]'
                  }`}
                >
                  <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: p.swatch }} />
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Database & Backup */}
        <section className="surface-card space-y-4 p-5">
          <div className="flex items-center gap-2">
            <Database className="accent-text h-4.5 w-4.5" />
            <h2 className="text-[0.95rem] font-bold">
              {tr(lang, 'قاعدة البيانات والنسخ الاحتياطي', 'Database & Backup', 'Base de données et sauvegarde')}
            </h2>
          </div>

          {desktopMode ? (
            <>
              {/* DB Path */}
              <div
                className="rounded-lg border p-3.5"
                style={{ borderColor: 'var(--office-border)', backgroundColor: 'var(--office-chrome)' }}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label className="text-[0.82rem] font-semibold">
                    {tr(lang, 'مسار قاعدة البيانات النشطة', 'Primary Database Path', 'Emplacement de la base active')}
                  </label>
                  {dbPath !== defaultDbPath && (
                    <button
                      type="button"
                      onClick={() => onSaveDbDir(defaultDbPath)}
                      className="accent-text text-[0.76rem] font-semibold hover:underline"
                    >
                      {tr(lang, 'استعادة الافتراضي', 'Reset default', 'Réinitialiser')}
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={dbPathDraft}
                    onChange={(e) => onDbPathDraftChange(e.target.value)}
                    placeholder={defaultDbPath}
                    className="input-field min-w-[220px] flex-1"
                  />
                  <button type="button" onClick={() => onSaveDbDir()} className="btn-primary">
                    <Check className="h-3.5 w-3.5" />
                    <span>{tr(lang, 'حفظ ونقل', 'Save & Move', 'Déplacer')}</span>
                  </button>
                  <button type="button" onClick={onBrowseDbDir} className="btn-secondary">
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>{tr(lang, 'استعراض', 'Browse', 'Parcourir')}</span>
                  </button>
                  <button type="button" onClick={onOpenDbDir} className="btn-secondary">
                    <span>{tr(lang, 'فتح', 'Open', 'Ouvrir')}</span>
                  </button>
                </div>
                <p className="mt-1.5 text-[0.74rem]" style={{ color: 'var(--office-muted)' }}>
                  {tr(
                    lang,
                    'عند تغيير المسار يتم نسخ جميع بياناتك بأمان إلى الموقع الجديد تلقائياً.',
                    'Changing the path safely migrates your database to the new location.',
                    'Le changement déplace automatiquement votre base en toute sécurité.'
                  )}
                </p>
              </div>

              {/* Backup Folder */}
              <div
                className="rounded-lg border p-3.5"
                style={{ borderColor: 'var(--office-border)', backgroundColor: 'var(--office-chrome)' }}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label className="text-[0.82rem] font-semibold">
                    {tr(lang, 'مجلد النسخ الاحتياطي', 'Backup Folder', 'Dossier des sauvegardes')}
                  </label>
                  {backupDir !== defaultBackupDir && (
                    <button
                      type="button"
                      onClick={() => onSaveBackupDir(defaultBackupDir)}
                      className="accent-text text-[0.76rem] font-semibold hover:underline"
                    >
                      {tr(lang, 'استعادة الافتراضي', 'Reset default', 'Réinitialiser')}
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={backupDirDraft}
                    onChange={(e) => onBackupDirDraftChange(e.target.value)}
                    placeholder={defaultBackupDir}
                    className="input-field min-w-[220px] flex-1"
                  />
                  <button type="button" onClick={() => onSaveBackupDir()} className="btn-primary">
                    <Check className="h-3.5 w-3.5" />
                    <span>{tr(lang, 'حفظ', 'Save', 'Enregistrer')}</span>
                  </button>
                  <button type="button" onClick={onBrowseBackupDir} className="btn-secondary">
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>{tr(lang, 'استعراض', 'Browse', 'Parcourir')}</span>
                  </button>
                  <button type="button" onClick={onOpenBackupDir} className="btn-secondary">
                    <span>{tr(lang, 'فتح', 'Open', 'Ouvrir')}</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div
              className="rounded-lg border p-3.5 text-[0.82rem]"
              style={{
                borderColor: 'var(--office-border)',
                backgroundColor: 'var(--office-chrome)',
                color: 'var(--office-secondary)',
              }}
            >
              {tr(
                lang,
                'أنت تعمل حالياً في وضع معاينة المتصفح (البيانات مخزّنة في localStorage). نقل ملف SQLite ومجلدات النسخ الاحتياطي متاح في تطبيق سطح المكتب (EXE).',
                'You are running in browser preview mode (data stored in localStorage). SQLite relocation and disk backup folders are available in the desktop EXE.',
                'Mode aperçu navigateur (données stockées dans localStorage). Le déplacement SQLite et les dossiers de sauvegarde sont disponibles dans l’application bureau.'
              )}
            </div>
          )}

          {/* Auto-backup Toggle */}
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5"
            style={{ borderColor: 'var(--office-border)', backgroundColor: 'var(--office-chrome)' }}
          >
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="accent-text mt-0.5 h-4.5 w-4.5 shrink-0" />
              <div>
                <div className="text-[0.86rem] font-semibold">
                  {tr(
                    lang,
                    'نسخ احتياطي تلقائي عند كل تعديل',
                    'Automatic backup on every change',
                    'Sauvegarde automatique à chaque modification'
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[0.74rem]" style={{ color: 'var(--office-muted)' }}>
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>{tr(lang, 'آخر نسخة:', 'Last backup:', 'Dernière :')}</span>
                  {lastBackupAt ? (
                    <span dir="ltr" className="font-mono-tabular font-semibold" style={{ color: 'var(--office-text)' }}>
                      {lastBackupAt}
                      {lastBackupPath ? ` · ${lastBackupPath}` : ''}
                    </span>
                  ) : (
                    <span>{tr(lang, 'لم تُنشأ بعد', 'Not yet created', 'Aucune encore')}</span>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleAutoBackup}
              aria-pressed={autoBackupEnabled}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[0.78rem] font-semibold transition-colors ${
                autoBackupEnabled
                  ? 'border-[var(--office-accent)] bg-[var(--office-accent-soft)] text-[var(--office-accent-text)]'
                  : 'border-[var(--office-border-strong)] bg-[var(--office-surface)] text-[var(--office-muted)]'
              }`}
            >
              <Check className={`h-3.5 w-3.5 ${autoBackupEnabled ? 'opacity-100' : 'opacity-25'}`} />
              <span>
                {autoBackupEnabled
                  ? tr(lang, 'مفعّل', 'Enabled', 'Activé')
                  : tr(lang, 'متوقف', 'Paused', 'Désactivé')}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onBackup} className="btn-primary">
              <Save className="h-4 w-4" />
              <span>{tr(lang, 'إنشاء نسخة احتياطية', 'Create Backup', 'Créer une sauvegarde')}</span>
            </button>
            <button type="button" onClick={onRestore} className="btn-secondary">
              <RotateCcw className="h-4 w-4" />
              <span>{tr(lang, 'استعادة من نسخة', 'Restore Backup', 'Restaurer')}</span>
            </button>
          </div>
        </section>

        {/* Password Update (desktop mode only where real SQLite auth exists) */}
        {desktopMode && (
          <section className="surface-card p-5">
            <div className="mb-3.5 flex items-center gap-2">
              <KeyRound className="accent-text h-4.5 w-4.5" />
              <h2 className="text-[0.95rem] font-bold">
                {tr(lang, 'تحديث كلمة مرور الوصول', 'Update Access Password', 'Modifier le mot de passe')}
              </h2>
            </div>
            <form onSubmit={onChangePassword} className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="password"
                dir="ltr"
                value={curPw}
                onChange={(e) => onCurPwChange(e.target.value)}
                placeholder={tr(lang, 'كلمة المرور الحالية', 'Current password', 'Mot de passe actuel')}
                className="input-field"
              />
              <input
                type="password"
                dir="ltr"
                value={newPw}
                onChange={(e) => onNewPwChange(e.target.value)}
                placeholder={tr(lang, 'كلمة المرور الجديدة', 'New password', 'Nouveau mot de passe')}
                className="input-field"
              />
              <button type="submit" className="btn-primary h-[2.3rem]">
                {tr(lang, 'تحديث كلمة المرور', 'Update Password', 'Mettre à jour')}
              </button>
            </form>
            {pwMsg && (
              <p
                className="mt-2.5 text-[0.82rem] font-semibold"
                style={{ color: pwMsg.kind === 'ok' ? 'var(--status-stock)' : 'var(--status-danger)' }}
              >
                {pwMsg.text}
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
