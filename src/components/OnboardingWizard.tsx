import React, { useRef, useState } from 'react';
import { Camera, Check, Eye, EyeOff, Lock, UserPlus } from 'lucide-react';
import { compressAvatarFile, hashPassword } from '../storage';
import { Language, ThemeMode, ThemePreset, UserAccount } from '../types';
import { AVATAR_GRADIENTS, AVATAR_PRESET_KEYS, AvatarBadge } from './AvatarBadge';

interface OnboardingWizardProps {
  initialLanguage: Language;
  initialTheme: ThemeMode;
  preset: ThemePreset;
  existingUsernames: string[];
  desktopMode: boolean;
  canCancel?: boolean;
  onCancel?: () => void;
  onLanguagePreview: (lang: Language) => void;
  onThemePreview: (theme: ThemeMode) => void;
  onComplete: (payload: {
    userAccount: UserAccount;
    plainPassword: string;
    language: Language;
    theme: ThemeMode;
  }) => Promise<string | null> | void;
}

export default function OnboardingWizard({
  initialLanguage,
  initialTheme,
  existingUsernames,
  desktopMode,
  canCancel = false,
  onCancel,
  onLanguagePreview,
  onThemePreview,
  onComplete,
}: OnboardingWizardProps) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [role, setRole] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string>('preset:sapphire');
  const [showPassword, setShowPassword] = useState(false);
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [theme, setTheme] = useState<ThemeMode>(initialTheme);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const isAr = language === 'ar';

  const handlePhotoPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressAvatarFile(file);
      setAvatarUrl(compressed);
      setError('');
    } catch {
      setError(isAr ? 'تعذر قراءة الصورة المختارة.' : 'Could not load selected image.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fn = firstName.trim();
    const ln = lastName.trim();
    const un = username.trim();

    if (!fn || !ln || !un) {
      setError(
        isAr
          ? 'يرجى إدخال الاسم واللقب واسم المستخدم.'
          : 'First name, last name, and username are required.'
      );
      return;
    }
    if (un.length < 3 || /\s/.test(un)) {
      setError(
        isAr
          ? 'اسم المستخدم يجب أن يكون 3 أحرف على الأقل بدون مسافات.'
          : 'Username must be at least 3 characters without spaces.'
      );
      return;
    }
    if (existingUsernames.some((u) => u.toLowerCase() === un.toLowerCase())) {
      setError(isAr ? 'اسم المستخدم مستخدم مسبقاً.' : 'Username is already taken.');
      return;
    }
    if (password.length < 4) {
      setError(
        isAr ? 'كلمة المرور يجب أن تكون 4 أحرف على الأقل.' : 'Password must be at least 4 characters.'
      );
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const passwordHash = desktopMode ? '' : await hashPassword(password);
      const userAccount: UserAccount = {
        id: `acc_${Date.now()}`,
        firstName: fn,
        lastName: ln,
        username: un,
        role: role.trim(),
        avatarUrl,
        passwordHash,
        createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      };
      const maybeErr = await onComplete({
        userAccount,
        plainPassword: password,
        language,
        theme,
      });
      if (typeof maybeErr === 'string' && maybeErr) {
        setError(maybeErr);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#F3F3F3] text-[#1F1F1F] dark:bg-[#1F1F1F] dark:text-[#F3F3F3]">
      <header className="flex h-10 items-center justify-between border-b border-[#D9D9D9] bg-[#FFFFFF] px-4 dark:border-[#3D3D3D] dark:bg-[#252525]">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="office-accent-bg inline-flex h-5 w-5 items-center justify-center rounded-[2px] text-[10px] font-bold">
            S
          </span>
          <span className="font-latin">SNSI Manager</span>
          <span className="text-[#605E5C] dark:text-[#B0B0B0]">|</span>
          <span className="text-[#605E5C] dark:text-[#B0B0B0]">
            {isAr ? 'إعداد حساب محلي جديد' : 'Create Local Workspace Account'}
          </span>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center p-4">
        <form
          onSubmit={handleSubmit}
          className="office-fade-in w-full max-w-[520px] border border-[#D9D9D9] bg-[#FFFFFF] p-6 dark:border-[#3D3D3D] dark:bg-[#252525]"
        >
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handlePhotoPicked}
          />

          <div className="mb-5 flex items-center gap-2.5 border-b border-[#E5E5E5] pb-3.5 dark:border-[#3D3D3D]">
            <div className="office-accent-bg flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px]">
              <UserPlus className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-[#1F1F1F] dark:text-[#F3F3F3]">
                {isAr ? 'إنشاء حساب جديد' : 'Create New Account'}
              </h1>
              <p className="text-xs text-[#605E5C] dark:text-[#B0B0B0]">
                {isAr
                  ? 'يمتلك كل حساب قاعدة عتاد وصيانة مستقلة محلياً'
                  : 'Each profile keeps its own isolated asset and maintenance registry'}
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {/* Avatar picker */}
            <div className="flex flex-wrap items-center gap-3 border border-[#E5E5E5] bg-[#F8F9FA] p-3 dark:border-[#3D3D3D] dark:bg-[#2B2B2B]">
              <AvatarBadge
                avatarUrl={avatarUrl}
                firstName={firstName}
                lastName={lastName}
                size="lg"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex h-7 items-center gap-1.5 rounded-[3px] border border-[#D9D9D9] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#1F1F1F] hover:bg-[#F3F3F3] dark:border-[#3D3D3D] dark:bg-[#252525] dark:text-[#F3F3F3]"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>{isAr ? 'رفع صورة' : 'Upload photo'}</span>
                </button>
                {AVATAR_PRESET_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-label={key}
                    onClick={() => setAvatarUrl(key)}
                    className={`flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br ${AVATAR_GRADIENTS[key]} ${
                      avatarUrl === key ? 'ring-2 ring-[#0078D4] ring-offset-1' : 'opacity-80 hover:opacity-100'
                    }`}
                  >
                    {avatarUrl === key && <Check className="h-3 w-3 text-white" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {isAr ? 'الاسم *' : 'First Name *'}
                </label>
                <input
                  type="text"
                  autoFocus
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="office-input w-full"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {isAr ? 'اسم المستخدم *' : 'Username *'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="office-input font-latin w-full"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {isAr ? 'الصفة الوظيفية' : 'Role (optional)'}
                </label>
                <input
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="office-input w-full"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                {isAr ? 'كلمة المرور *' : 'Password *'}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 start-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#605E5C]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isAr ? '4 أحرف على الأقل' : 'At least 4 characters'}
                  className="office-input w-full ps-8 pe-8"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute top-1/2 end-1.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center text-[#605E5C] hover:text-[#1F1F1F] dark:text-[#B0B0B0]"
                >
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {isAr ? 'اللغة' : 'Language'}
                </label>
                <select
                  value={language}
                  onChange={(e) => {
                    const lang = e.target.value === 'en' ? 'en' : 'ar';
                    setLanguage(lang);
                    onLanguagePreview(lang);
                  }}
                  className="office-input w-full"
                >
                  <option value="ar">العربية (RTL)</option>
                  <option value="en">English (LTR)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {isAr ? 'المظهر' : 'Theme'}
                </label>
                <select
                  value={theme}
                  onChange={(e) => {
                    const next = e.target.value === 'dark' ? 'dark' : 'light';
                    setTheme(next);
                    onThemePreview(next);
                  }}
                  className="office-input w-full"
                >
                  <option value="light">{isAr ? 'فاتح (Office Light)' : 'Light (Office)'}</option>
                  <option value="dark">{isAr ? 'رمادي داكن (Excel Dark)' : 'Dark Gray (Excel)'}</option>
                </select>
              </div>
            </div>

            {error && (
              <div className="border border-[#E5B4B8] bg-[#FDF3F4] px-3 py-2 text-xs font-medium text-[#C50F1F] dark:border-[#6E2A30] dark:bg-[#3A1E21] dark:text-[#F1707B]">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-[#E5E5E5] pt-4 dark:border-[#3D3D3D]">
              {canCancel && onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="h-8 rounded-[3px] border border-[#D9D9D9] bg-[#FFFFFF] px-4 text-xs font-medium text-[#1F1F1F] hover:bg-[#F3F3F3] dark:border-[#3D3D3D] dark:bg-[#2B2B2B] dark:text-[#F3F3F3]"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="office-accent-bg h-8 rounded-[3px] px-5 text-xs font-semibold disabled:opacity-60"
              >
                {submitting
                  ? isAr
                    ? 'جاري الإنشاء...'
                    : 'Creating...'
                  : isAr
                    ? 'إنشاء الحساب والدخول'
                    : 'Create & Sign in'}
              </button>
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}
