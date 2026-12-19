import React, { useState } from 'react';
import { Globe, Lock, Moon, Plus, ShieldCheck, Sun, Trash2 } from 'lucide-react';
import { verifyPassword } from '../storage';
import { AccountEntry, Language, MAX_ACCOUNTS, ThemeMode, ThemePreset } from '../types';
import { AvatarBadge } from './AvatarBadge';

interface AccountSwitcherProps {
  accounts: AccountEntry[];
  language: Language;
  theme: ThemeMode;
  preset: ThemePreset;
  dbPath: string;
  version: string;
  desktopMode: boolean;
  hasDefaultAdminNotice?: boolean;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onUnlockAccount: (accountId: string, password: string) => Promise<string | null>;
  onStartCreateAccount: () => void;
  onDeleteAccount: (accountId: string) => Promise<void> | void;
}

export default function AccountSwitcher({
  accounts,
  language,
  theme,
  dbPath,
  version,
  desktopMode,
  hasDefaultAdminNotice = false,
  onToggleLanguage,
  onToggleTheme,
  onUnlockAccount,
  onStartCreateAccount,
  onDeleteAccount,
}: AccountSwitcherProps) {
  const [selected, setSelected] = useState<AccountEntry | null>(
    accounts.length === 1 ? accounts[0] : null
  );
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AccountEntry | null>(null);

  const isAr = language === 'ar';

  const handleSelectAccount = (entry: AccountEntry) => {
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
      if (desktopMode) {
        const errMsg = await onUnlockAccount(selected.profile.id, password);
        if (errMsg) {
          setError(errMsg);
        }
      } else {
        if (selected.profile.passwordHash) {
          const ok = await verifyPassword(password, selected.profile.passwordHash);
          if (!ok) {
            setError(isAr ? 'كلمة المرور غير صحيحة.' : 'Incorrect password.');
            return;
          }
        }
        const errMsg = await onUnlockAccount(selected.profile.id, password);
        if (errMsg) {
          setError(errMsg);
        }
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#F3F3F3] text-[#1F1F1F] dark:bg-[#1F1F1F] dark:text-[#F3F3F3]">
      {/* Thin Office Title Bar */}
      <header className="flex h-10 items-center justify-between border-b border-[#D9D9D9] bg-[#FFFFFF] px-4 dark:border-[#3D3D3D] dark:bg-[#252525]">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="office-accent-bg inline-flex h-5 w-5 items-center justify-center rounded-[2px] text-[10px] font-bold">
            S
          </span>
          <span className="font-latin tracking-wide">SNSI Manager</span>
          <span className="text-[#605E5C] dark:text-[#B0B0B0]">|</span>
          <span className="text-[#605E5C] dark:text-[#B0B0B0]">
            {isAr ? 'تسجيل الدخول إلى مساحة العمل' : 'Workspace Sign-In'}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="office-btn text-[#1F1F1F] dark:text-[#F3F3F3]"
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{isAr ? 'English' : 'العربية'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            title={isAr ? 'تبديل المظهر' : 'Toggle theme'}
            className="office-btn w-7 px-0 text-[#1F1F1F] dark:text-[#F3F3F3]"
          >
            {theme === 'dark' ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </header>

      {/* Main Microsoft 365 Sign-In Card */}
      <main className="flex flex-1 items-center justify-center p-4">
        <div className="office-fade-in w-full max-w-[460px] border border-[#D9D9D9] bg-[#FFFFFF] p-7 dark:border-[#3D3D3D] dark:bg-[#252525]">
          <div className="mb-5 flex items-center gap-2.5 border-b border-[#E5E5E5] pb-4 dark:border-[#3D3D3D]">
            <div className="office-accent-bg flex h-9 w-9 shrink-0 items-center justify-center rounded-[3px]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold leading-tight text-[#1F1F1F] dark:text-[#F3F3F3]">
                {isAr ? 'تسجيل الدخول' : 'Sign in'}
              </h1>
              <p className="text-xs text-[#605E5C] dark:text-[#B0B0B0]">
                {isAr
                  ? 'اختر حساباً محلياً وأدخل كلمة المرور للمتابعة'
                  : 'Select a local profile and enter your password to continue'}
              </p>
            </div>
          </div>

          {hasDefaultAdminNotice && (
            <div className="mb-4 border border-[#D9D9D9] bg-[#F8F9FA] px-3 py-2 text-xs text-[#1F1F1F] dark:border-[#3D3D3D] dark:bg-[#2B2B2B] dark:text-[#F3F3F3]">
              <span className="font-semibold">
                {isAr ? 'الحساب الافتراضي: ' : 'Default admin: '}
              </span>
              <span className="font-latin font-semibold">admin</span>
              {' · '}
              <span className="text-[#605E5C] dark:text-[#B0B0B0]">
                {isAr ? 'كلمة المرور الأولية: ' : 'Initial password: '}
              </span>
              <span className="font-latin font-semibold">admin1234</span>
            </div>
          )}

          {/* Account List */}
          {!selected ? (
            <div className="space-y-2">
              <div className="mb-2 flex items-center justify-between text-xs text-[#605E5C] dark:text-[#B0B0B0]">
                <span>{isAr ? 'الحسابات المتاحة' : 'Available accounts'}</span>
                <span className="font-mono-tabular">
                  {accounts.length} / {MAX_ACCOUNTS}
                </span>
              </div>

              <div className="divide-y divide-[#E5E5E5] border border-[#D9D9D9] dark:divide-[#3D3D3D] dark:border-[#3D3D3D]">
                {accounts.map((entry) => {
                  const assetCount =
                    typeof entry.profile.assetCount === 'number'
                      ? entry.profile.assetCount
                      : entry.workspace.assets.length;
                  return (
                    <div
                      key={entry.profile.id}
                      className="flex items-center justify-between bg-[#FFFFFF] px-3 py-2.5 transition-colors hover:bg-[#F3F3F3] dark:bg-[#252525] dark:hover:bg-[#2B2B2B]"
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectAccount(entry)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-start focus:outline-none"
                      >
                        <AvatarBadge
                          avatarUrl={entry.profile.avatarUrl}
                          firstName={entry.profile.firstName}
                          lastName={entry.profile.lastName}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-[#1F1F1F] dark:text-[#F3F3F3]">
                            {entry.profile.firstName} {entry.profile.lastName}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-[#605E5C] dark:text-[#B0B0B0]">
                            <span className="font-latin">@{entry.profile.username}</span>
                            <span>·</span>
                            <span className="font-mono-tabular">
                              {assetCount} {isAr ? 'سجل' : 'assets'}
                            </span>
                          </div>
                        </div>
                      </button>
                      {accounts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(entry)}
                          title={isAr ? 'حذف الحساب' : 'Delete account'}
                          className="office-btn w-7 px-0 text-[#605E5C] hover:text-[#C50F1F] dark:text-[#B0B0B0]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {accounts.length < MAX_ACCOUNTS && (
                <button
                  type="button"
                  onClick={onStartCreateAccount}
                  className="mt-3 flex h-9 w-full items-center justify-center gap-2 rounded-[3px] border border-[#D9D9D9] bg-[#F8F9FA] text-xs font-semibold text-[#1F1F1F] transition-colors hover:bg-[#EFEFEF] dark:border-[#3D3D3D] dark:bg-[#2B2B2B] dark:text-[#F3F3F3] dark:hover:bg-[#333333]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isAr ? 'إنشاء حساب جديد' : 'Create new account'}</span>
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={handleVerify} className="space-y-4">
              <div className="flex items-center justify-between border border-[#E5E5E5] bg-[#F8F9FA] px-3 py-2.5 dark:border-[#3D3D3D] dark:bg-[#2B2B2B]">
                <div className="flex min-w-0 items-center gap-3">
                  <AvatarBadge
                    avatarUrl={selected.profile.avatarUrl}
                    firstName={selected.profile.firstName}
                    lastName={selected.profile.lastName}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[#1F1F1F] dark:text-[#F3F3F3]">
                      {selected.profile.firstName} {selected.profile.lastName}
                    </div>
                    <div className="font-latin text-xs text-[#605E5C] dark:text-[#B0B0B0]">
                      @{selected.profile.username}
                    </div>
                  </div>
                </div>
                {accounts.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(null);
                      setError('');
                    }}
                    className="office-btn office-accent-text text-xs font-semibold"
                  >
                    {isAr ? 'تبديل' : 'Switch'}
                  </button>
                ) : (
                  accounts.length < MAX_ACCOUNTS && (
                    <button
                      type="button"
                      onClick={onStartCreateAccount}
                      className="office-btn office-accent-text text-xs font-semibold"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{isAr ? 'حساب جديد' : 'New'}</span>
                    </button>
                  )
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#1F1F1F] dark:text-[#F3F3F3]">
                  {isAr ? 'كلمة المرور' : 'Password'}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 start-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#605E5C] dark:text-[#B0B0B0]" />
                  <input
                    type="password"
                    dir="ltr"
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isAr ? 'أدخل كلمة المرور...' : 'Enter password...'}
                    className="office-input h-9 w-full ps-8 pe-3"
                  />
                </div>
                {error && (
                  <p className="mt-1.5 text-xs font-medium text-[#C50F1F] dark:text-[#F1707B]">
                    {error}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                {accounts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(null);
                      setError('');
                    }}
                    className="h-8 rounded-[3px] border border-[#D9D9D9] bg-[#FFFFFF] px-4 text-xs font-medium text-[#1F1F1F] hover:bg-[#F3F3F3] dark:border-[#3D3D3D] dark:bg-[#2B2B2B] dark:text-[#F3F3F3]"
                  >
                    {isAr ? 'رجوع' : 'Back'}
                  </button>
                )}
                <button
                  type="submit"
                  disabled={checking}
                  className="office-accent-bg h-8 min-w-[110px] rounded-[3px] px-5 text-xs font-semibold transition-colors disabled:opacity-60"
                >
                  {checking
                    ? isAr
                      ? 'جاري التحقق...'
                      : 'Signing in...'
                    : isAr
                      ? 'دخول'
                      : 'Sign in'}
                </button>
              </div>
            </form>
          )}
        </div>
      </main>

      {/* Thin Office Status Bar */}
      <footer className="flex h-6 items-center justify-between border-t border-[#D9D9D9] bg-[#F3F3F3] px-3 text-[11px] text-[#605E5C] dark:border-[#3D3D3D] dark:bg-[#2B2B2B] dark:text-[#B0B0B0]">
        <div className="flex items-center gap-3 overflow-hidden whitespace-nowrap">
          <span>{isAr ? 'الحالة: متصل محلياً' : 'Status: Local Ready'}</span>
          <span className="text-[#C8C8C8] dark:text-[#4A4A4A]">|</span>
          <span className="font-latin truncate" dir="ltr">
            {isAr ? `المسار: ${dbPath}` : `Path: ${dbPath}`}
          </span>
        </div>
        <div className="flex items-center gap-3 whitespace-nowrap">
          <span className="font-mono-tabular">
            {isAr ? `الإصدار: ${version}` : `Version: ${version}`}
          </span>
        </div>
      </footer>

      {/* Delete confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm border border-[#D9D9D9] bg-[#FFFFFF] p-5 dark:border-[#3D3D3D] dark:bg-[#252525]">
            <h3 className="text-sm font-semibold text-[#1F1F1F] dark:text-[#F3F3F3]">
              {isAr ? 'تأكيد حذف الحساب' : 'Confirm Delete Account'}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#605E5C] dark:text-[#B0B0B0]">
              {isAr
                ? `سيتم حذف حساب (${deleteTarget.profile.firstName} ${deleteTarget.profile.lastName}) وجميع سجلاته نهائياً.`
                : `Account (${deleteTarget.profile.firstName} ${deleteTarget.profile.lastName}) and all of its isolated records will be deleted.`}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-8 rounded-[3px] border border-[#D9D9D9] px-3.5 text-xs font-medium text-[#1F1F1F] hover:bg-[#F3F3F3] dark:border-[#3D3D3D] dark:text-[#F3F3F3]"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteAccount(deleteTarget.profile.id);
                  setDeleteTarget(null);
                }}
                className="h-8 rounded-[3px] bg-[#C50F1F] px-3.5 text-xs font-semibold text-white hover:bg-[#A80D1A]"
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
