import React, { useState } from 'react';
import { ArrowRight, Globe, Lock, Moon, Plus, Sun, Trash2, UserCheck } from 'lucide-react';
import { verifyPassword } from '../storage';
import { AccountEntry, Language, MAX_ACCOUNTS, ThemeMode, ThemePreset } from '../types';
import { AvatarBadge } from './AvatarBadge';

interface AccountSwitcherProps {
  accounts: AccountEntry[];
  language: Language;
  theme: ThemeMode;
  preset: ThemePreset;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onUnlockAccount: (accountId: string) => void;
  onStartCreateAccount: () => void;
  onDeleteAccount: (accountId: string) => void;
}

export default function AccountSwitcher({
  accounts,
  language,
  theme,
  preset,
  onToggleLanguage,
  onToggleTheme,
  onUnlockAccount,
  onStartCreateAccount,
  onDeleteAccount,
}: AccountSwitcherProps) {
  const [selected, setSelected] = useState<AccountEntry | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AccountEntry | null>(null);

  const isAr = language === 'ar';

  const primaryBtn =
    preset === 'sapphire'
      ? 'bg-sky-600 text-white hover:bg-sky-500 dark:bg-sky-500 dark:text-slate-950'
      : preset === 'graphite'
        ? 'bg-amber-600 text-white hover:bg-amber-500 dark:bg-amber-500 dark:text-slate-950'
        : 'bg-teal-600 text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950';

  const accentText =
    preset === 'sapphire'
      ? 'text-sky-600 dark:text-sky-400'
      : preset === 'graphite'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-teal-600 dark:text-teal-400';

  const handleSelectAccount = async (entry: AccountEntry) => {
    if (!entry.profile.passwordHash) {
      onUnlockAccount(entry.profile.id);
      return;
    }
    setSelected(entry);
    setPassword('');
    setError('');
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setChecking(true);
    setError('');
    try {
      const ok = await verifyPassword(password, selected.profile.passwordHash);
      if (!ok) {
        setError(isAr ? 'كلمة السر غير صحيحة.' : 'Incorrect password.');
      } else {
        onUnlockAccount(selected.profile.id);
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="relative flex min-h-[100dvh] flex-col overflow-x-hidden bg-slate-50 px-4 py-5 text-slate-900 snsi-safe-top snsi-safe-bottom sm:px-6 sm:py-8 dark:bg-[#0B111B] dark:text-slate-100">
      {/* Ambient Aurora Backdrop */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div
          className="snsi-aurora absolute -top-28 -start-24 h-80 w-80 rounded-full blur-3xl"
          style={{ background: 'radial-gradient(circle, var(--snsi-aura-1), transparent 70%)' }}
        />
        <div
          className="snsi-aurora absolute -bottom-32 -end-24 h-96 w-96 rounded-full blur-3xl"
          style={{
            background: 'radial-gradient(circle, var(--snsi-aura-2), transparent 70%)',
            animationDelay: '4s',
          }}
        />
      </div>

      {/* Top quick controls inside layout flow (never overlaps heading on small screens) */}
      <div className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between gap-2 pb-4 sm:pb-6">
        <div className="text-xs font-bold tracking-wide text-slate-500 dark:text-slate-400">
          SNSI Manager · <span className="font-mono-tabular">{accounts.length}/{MAX_ACCOUNTS}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-semibold backdrop-blur-md hover:bg-white dark:border-slate-800 dark:bg-[#131D2E]/80"
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{isAr ? 'English' : 'العربية'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle theme"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 backdrop-blur-md hover:bg-white dark:border-slate-800 dark:bg-[#131D2E]/80"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <div className="relative z-10 mx-auto my-auto w-full max-w-5xl space-y-6 py-2 text-center sm:space-y-8">
        <div className="snsi-stagger-in">
          <div className="text-xs font-bold tracking-wide text-slate-500 dark:text-slate-400">
            {accounts.length} / {MAX_ACCOUNTS}{' '}
            {isAr ? 'حسابات مفعّلة' : 'Active Profiles'}
          </div>
          <h1 className="mt-1.5 text-[clamp(1.35rem,1.05rem+1.4vw,2rem)] font-bold tracking-tight text-slate-900 dark:text-white">
            {isAr ? 'اختر حسابك للدخول إلى مساحة عملك' : 'Choose Your Workspace Profile'}
          </h1>
          <p className="mx-auto mt-1.5 max-w-xl text-xs text-slate-500 sm:text-sm dark:text-slate-400">
            {isAr
              ? 'يمتلك كل حساب بياناته المستقلة من العتاد والمستفيدين والصيانة وإعدادات المظهر'
              : 'Each account keeps its own isolated assets, beneficiaries, maintenance logs, and theme'}
          </p>
        </div>

        {/* Profile Cards Grid (Up to 4 Slots: 1 col phone -> 2 cols phablet/tablet -> 4 cols desktop) */}
        <div className="grid grid-cols-1 gap-3.5 min-[440px]:grid-cols-2 lg:grid-cols-4 lg:gap-4">
          {accounts.map((entry, idx) => (
            <div
              key={entry.profile.id}
              style={{ animationDelay: `${idx * 60}ms` }}
              className="snsi-stagger-in group relative flex flex-col items-center rounded-2xl border border-slate-200/80 bg-white/85 p-4 backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:shadow-xl sm:p-6 dark:border-slate-800/80 dark:bg-[#131D2E]/85"
            >
              {accounts.length > 1 && (
                <button
                  type="button"
                  title={isAr ? 'حذف الحساب' : 'Delete Account'}
                  aria-label={isAr ? 'حذف الحساب' : 'Delete Account'}
                  onClick={() => setDeleteTarget(entry)}
                  className="absolute top-3 end-3 rounded-lg p-1.5 text-slate-400 opacity-85 transition-colors hover:bg-rose-500/10 hover:text-rose-500 sm:opacity-0 sm:group-hover:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => handleSelectAccount(entry)}
                className="flex w-full flex-col items-center text-center focus:outline-none"
              >
                <div className="transition-transform duration-300 group-hover:scale-105">
                  <AvatarBadge
                    avatarUrl={entry.profile.avatarUrl}
                    firstName={entry.profile.firstName}
                    lastName={entry.profile.lastName}
                    size="xl"
                  />
                </div>
                <div className="mt-3.5 w-full truncate text-base font-bold text-slate-900 dark:text-white">
                  {entry.profile.firstName} {entry.profile.lastName}
                </div>
                <div className="mt-0.5 font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                  @{entry.profile.username}
                </div>
                {entry.profile.role && (
                  <div className={`mt-1 w-full truncate text-xs font-semibold ${accentText}`}>
                    {entry.profile.role}
                  </div>
                )}
                <div className="mt-3.5 flex w-full items-center justify-center gap-2 border-t border-slate-200/70 pt-3 text-xs text-slate-500 dark:border-slate-800/70 dark:text-slate-400">
                  <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-200">
                    {entry.workspace.assets.length} {isAr ? 'عتاد' : 'assets'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{entry.workspace.settings.language === 'ar' ? 'العربية' : 'EN'}</span>
                </div>
              </button>
            </div>
          ))}

          {/* Add New Account Card (only while < 4) */}
          {accounts.length < MAX_ACCOUNTS && (
            <button
              type="button"
              onClick={onStartCreateAccount}
              className="snsi-stagger-in flex min-h-[180px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-slate-300/90 bg-white/50 p-5 text-slate-600 backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:border-teal-500 hover:bg-white/80 hover:text-slate-900 sm:min-h-[228px] sm:p-6 dark:border-slate-700 dark:bg-[#131D2E]/45 dark:text-slate-300 dark:hover:border-teal-400 dark:hover:text-white"
            >
              <div className={`flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 sm:h-16 sm:w-16 dark:bg-slate-800 ${accentText}`}>
                <Plus className="h-7 w-7" />
              </div>
              <div>
                <div className="text-sm font-bold">
                  {isAr ? 'إنشاء حساب جديد' : 'Create New Account'}
                </div>
                <div className="mt-1 font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                  {accounts.length} / {MAX_ACCOUNTS}
                </div>
              </div>
            </button>
          )}
        </div>
      </div>

      {/* Password Unlock Modal (Bottom-sheet on mobile) */}
      {selected && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <form
            onSubmit={handleVerify}
            className="snsi-modal-in max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl border border-slate-200/80 bg-white/95 p-5 shadow-2xl backdrop-blur-md snsi-safe-bottom sm:max-w-sm sm:rounded-2xl sm:p-6 dark:border-slate-800 dark:bg-[#131D2E]/95"
          >
            <div
              aria-hidden="true"
              className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700"
            />
            <div className="flex flex-col items-center text-center">
              <AvatarBadge
                avatarUrl={selected.profile.avatarUrl}
                firstName={selected.profile.firstName}
                lastName={selected.profile.lastName}
                size="lg"
              />
              <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                {selected.profile.firstName} {selected.profile.lastName}
              </h3>
              <p className="font-mono-tabular text-xs text-slate-500">
                @{selected.profile.username}
              </p>
            </div>

            <div className="mt-5">
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {isAr ? 'أدخل كلمة السر لفتح الحساب' : 'Enter password to unlock'}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  dir="ltr"
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 ps-10 pe-3.5 py-2 text-sm dark:border-slate-700 dark:bg-[#0B111B]"
                />
              </div>
              {error && (
                <div className="mt-2 text-xs font-semibold text-rose-500">{error}</div>
              )}
            </div>

            <div className="mt-6 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="min-h-[42px] flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-slate-700"
              >
                {isAr ? 'رجوع' : 'Back'}
              </button>
              <button
                type="submit"
                disabled={checking}
                className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${primaryBtn}`}
              >
                <UserCheck className="h-4 w-4" />
                <span>{isAr ? 'دخول' : 'Unlock'}</span>
                <ArrowRight className={`h-3.5 w-3.5 ${isAr ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Account Modal (Bottom-sheet on mobile) */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="snsi-modal-in max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl border border-slate-200/80 bg-white/95 p-5 shadow-2xl snsi-safe-bottom sm:max-w-sm sm:rounded-2xl sm:p-6 dark:border-slate-800 dark:bg-[#131D2E]/95">
            <div
              aria-hidden="true"
              className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700"
            />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {isAr ? 'حذف الحساب وبياناته' : 'Delete Account & Data'}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {isAr
                ? `سيتم حذف حساب (${deleteTarget.profile.firstName} ${deleteTarget.profile.lastName}) مع جميع سجلات العتاد والصيانة الخاصة به نهائياً.`
                : `Account (${deleteTarget.profile.firstName} ${deleteTarget.profile.lastName}) and all of its isolated assets and maintenance records will be deleted.`}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-[40px] rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteAccount(deleteTarget.profile.id);
                  setDeleteTarget(null);
                }}
                className="min-h-[40px] rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
              >
                {isAr ? 'حذف نهائي' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
