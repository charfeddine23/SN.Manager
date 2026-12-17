import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  Moon,
  Sun,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { compressAvatarFile, hashPassword } from '../storage';
import { Language, ThemeMode, ThemePreset, UserAccount } from '../types';
import { AVATAR_GRADIENTS, AVATAR_PRESET_KEYS, AvatarBadge } from './AvatarBadge';

interface OnboardingWizardProps {
  initialLanguage: Language;
  initialTheme: ThemeMode;
  preset: ThemePreset;
  existingUsernames: string[];
  canCancel?: boolean;
  onCancel?: () => void;
  onLanguagePreview: (lang: Language) => void;
  onThemePreview: (theme: ThemeMode) => void;
  onComplete: (payload: {
    userAccount: UserAccount;
    language: Language;
    theme: ThemeMode;
  }) => void;
}

type WizardStep = 1 | 2 | 3 | 4;

const STEP_COPY = {
  ar: {
    brandSub: 'إدارة عتاد وتجهيزات تقنية المعلومات',
    stepLabel: (s: number) => `الخطوة ${s} من 4`,
    step1Title: 'إنشاء حساب جديد',
    step1Sub: 'أدخل بياناتك واختر صورة الملف الشخصي لتهيئة مساحتك المستقلة',
    avatarLabel: 'صورة الملف الشخصي',
    uploadPhoto: 'رفع صورة',
    firstName: 'الاسم',
    firstNamePh: 'مثال: محمد',
    lastName: 'اللقب',
    lastNamePh: 'مثال: بن علي',
    role: 'الصفة الوظيفية (اختياري)',
    rolePh: 'مثال: مدير تقنية المعلومات',
    username: 'اسم المستخدم',
    usernamePh: 'مثال: m.benali',
    password: 'كلمة السر',
    passwordPh: '4 أحرف على الأقل',
    errRequired: 'يرجى ملء الاسم واللقب واسم المستخدم.',
    errUsername: 'اسم المستخدم يجب أن يكون 3 أحرف على الأقل بدون مسافات.',
    errUsernameTaken: 'اسم المستخدم مستعمل مسبقاً في حساب آخر.',
    errPassword: 'كلمة السر يجب أن تكون 4 أحرف على الأقل.',
    step2Title: 'اختيار لغة التطبيق',
    step2Sub: 'اختر اللغة والاتجاه الذي تفضل استخدام التطبيق به',
    langArTitle: 'العربية',
    langArDesc: 'واجهة عربية كاملة باتجاه من اليمين إلى اليسار (RTL)',
    langEnTitle: 'English',
    langEnDesc: 'Full English workspace from left to right (LTR)',
    step3Title: 'اختيار وضع العرض',
    step3Sub: 'اختر بين الوضع الليلي المريح للعين أو الوضع النهاري الواضح',
    darkTitle: 'الوضع الليلي',
    darkDesc: 'خلفية داكنة مريحة للعمل الطويل وإضاءة متوازنة',
    lightTitle: 'الوضع النهاري',
    lightDesc: 'مظهر نهاري ناعم بتباين عالٍ ومناسب للإضاءة القوية',
    step4Title: 'جاري إنشاء الحساب وتجهيز مساحة العمل',
    step4Stages: [
      'تأمين وحفظ صورة وبيانات الحساب...',
      'حفظ إعدادات اللغة والمظهر...',
      'تهيئة قاعدة البيانات المستقلة للحساب...',
      'تم إنشاء الحساب بنجاح! جاري الدخول إلى التطبيق...',
    ],
    next: 'التالي',
    back: 'السابق',
    cancel: 'رجوع للحسابات',
    finish: 'إنشاء الحساب والدخول',
  },
  en: {
    brandSub: 'IT Asset & Maintenance Suite',
    stepLabel: (s: number) => `Step ${s} of 4`,
    step1Title: 'Create Account',
    step1Sub: 'Enter your personal details and profile photo for your isolated workspace',
    avatarLabel: 'Profile Photo',
    uploadPhoto: 'Upload Photo',
    firstName: 'First Name',
    firstNamePh: 'e.g. Mohamed',
    lastName: 'Last Name',
    lastNamePh: 'e.g. Benali',
    role: 'Role / Job Title (optional)',
    rolePh: 'e.g. IT Manager',
    username: 'Username',
    usernamePh: 'e.g. m.benali',
    password: 'Password',
    passwordPh: 'At least 4 characters',
    errRequired: 'Please enter your first name, last name, and username.',
    errUsername: 'Username must be at least 3 characters with no spaces.',
    errUsernameTaken: 'This username is already used by another account.',
    errPassword: 'Password must be at least 4 characters.',
    step2Title: 'Choose Language',
    step2Sub: 'Select the language and reading direction for your interface',
    langArTitle: 'العربية',
    langArDesc: 'Full Arabic interface with right-to-left (RTL) layout',
    langEnTitle: 'English',
    langEnDesc: 'Full English workspace with left-to-right (LTR) layout',
    step3Title: 'Choose Appearance',
    step3Sub: 'Pick Dark Mode or Low-Glare Light Mode',
    darkTitle: 'Dark Mode',
    darkDesc: 'Deep low-glare dark canvas designed for extended sessions',
    lightTitle: 'Light Mode',
    lightDesc: 'Crisp low-glare daylight surface for bright environments',
    step4Title: 'Creating Account & Preparing Workspace',
    step4Stages: [
      'Securing your credentials & profile photo...',
      'Saving language and theme preferences...',
      'Initializing isolated asset database...',
      'Account ready! Entering SNSI Manager...',
    ],
    next: 'Next',
    back: 'Back',
    cancel: 'Back to Profiles',
    finish: 'Create Account & Enter',
  },
};

export default function OnboardingWizard({
  initialLanguage,
  initialTheme,
  preset,
  existingUsernames,
  canCancel = false,
  onCancel,
  onLanguagePreview,
  onThemePreview,
  onComplete,
}: OnboardingWizardProps) {
  const [step, setStep] = useState<WizardStep>(1);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [role, setRole] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string>('preset:emerald');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [theme, setTheme] = useState<ThemeMode>(initialTheme);

  const [progress, setProgress] = useState(0);
  const [stageIdx, setStageIdx] = useState(0);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const copy = STEP_COPY[language];
  const isRtl = language === 'ar';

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

  const accentBorder =
    preset === 'sapphire'
      ? 'border-sky-500 ring-2 ring-sky-500/20'
      : preset === 'graphite'
        ? 'border-amber-500 ring-2 ring-amber-500/20'
        : 'border-teal-500 ring-2 ring-teal-500/20';

  const accentBar =
    preset === 'sapphire'
      ? 'bg-sky-500'
      : preset === 'graphite'
        ? 'bg-amber-500'
        : 'bg-teal-500';

  const handleSelectLanguage = (lang: Language) => {
    setLanguage(lang);
    onLanguagePreview(lang);
  };

  const handleSelectTheme = (mode: ThemeMode) => {
    setTheme(mode);
    onThemePreview(mode);
  };

  const handlePhotoPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressAvatarFile(file);
      setAvatarUrl(compressed);
      setError('');
    } catch {
      setError(isRtl ? 'تعذر قراءة الصورة المختارة.' : 'Could not load selected image.');
    }
  };

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    const fn = firstName.trim();
    const ln = lastName.trim();
    const un = username.trim();
    if (!fn || !ln || !un) {
      setError(copy.errRequired);
      return;
    }
    if (un.length < 3 || /\s/.test(un)) {
      setError(copy.errUsername);
      return;
    }
    if (existingUsernames.some((u) => u.toLowerCase() === un.toLowerCase())) {
      setError(copy.errUsernameTaken);
      return;
    }
    if (password.length < 4) {
      setError(copy.errPassword);
      return;
    }
    setError('');
    setStep(2);
  };

  // Step 4: Hash credentials, animate loading stages, and enter the app automatically
  useEffect(() => {
    if (step !== 4) return;
    let cancelled = false;
    setProgress(12);
    setStageIdx(0);

    const t1 = window.setTimeout(() => {
      if (!cancelled) {
        setProgress(45);
        setStageIdx(1);
      }
    }, 450);

    const t2 = window.setTimeout(() => {
      if (!cancelled) {
        setProgress(78);
        setStageIdx(2);
      }
    }, 950);

    let createdAccount: UserAccount | null = null;
    const hashPromise = hashPassword(password).then((passwordHash) => {
      createdAccount = {
        id: `acc_${Date.now()}`,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        username: username.trim(),
        role: role.trim(),
        avatarUrl,
        passwordHash,
        createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      };
    });

    const t3 = window.setTimeout(async () => {
      await hashPromise;
      if (cancelled || !createdAccount) return;
      setProgress(100);
      setStageIdx(3);
      window.setTimeout(() => {
        if (!cancelled && createdAccount) {
          onComplete({
            userAccount: createdAccount,
            language,
            theme,
          });
        }
      }, 550);
    }, 1500);

    return () => {
      cancelled = true;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [step, firstName, lastName, role, username, password, avatarUrl, language, theme, onComplete]);

  const NextArrow = isRtl ? ArrowLeft : ArrowRight;
  const BackArrow = isRtl ? ArrowRight : ArrowLeft;

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center overflow-x-hidden bg-slate-50 px-3 py-5 text-slate-900 snsi-safe-top snsi-safe-bottom sm:px-6 sm:py-10 dark:bg-[#0B111B] dark:text-slate-100">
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

      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePhotoPicked}
      />

      <div className="relative z-10 w-full max-w-xl">
        {/* Brand Header */}
        <div className="mb-4 text-center sm:mb-5">
          <h1 className="text-[clamp(1.35rem,1.1rem+1.1vw,1.85rem)] font-bold tracking-tight text-slate-900 dark:text-white">
            SNSI Manager
          </h1>
          <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            {copy.brandSub}
          </p>
        </div>

        {/* Step Card */}
        <div className="snsi-modal-in rounded-2xl border border-slate-200/80 bg-white/85 p-4 shadow-2xl backdrop-blur-md sm:p-8 dark:border-slate-800/80 dark:bg-[#131D2E]/85">
          {/* Sequential Step Indicator (4 bars) */}
          <div className="mb-6">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span>{copy.stepLabel(step)}</span>
              <span className={`font-mono-tabular ${accentText}`}>{step * 25}%</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {([1, 2, 3, 4] as const).map((idx) => (
                <div
                  key={idx}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx <= step ? accentBar : 'bg-slate-200 dark:bg-slate-800'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* STEP 1: Account Creation + Profile Photo */}
          {step === 1 && (
            <form onSubmit={handleStep1Submit} className="space-y-4 snsi-stagger-in">
              <div className="flex items-start gap-3">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 ${accentText}`}>
                  <UserPlus className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {copy.step1Title}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {copy.step1Sub}
                  </p>
                </div>
              </div>

              {/* Profile Photo & Avatar Picker */}
              <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B111B]/70">
                <AvatarBadge
                  avatarUrl={avatarUrl}
                  firstName={firstName}
                  lastName={lastName}
                  size="lg"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {copy.avatarLabel}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131D2E] dark:text-slate-200"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>{copy.uploadPhoto}</span>
                    </button>
                    {AVATAR_PRESET_KEYS.map((key) => (
                      <button
                        key={key}
                        type="button"
                        aria-label={key}
                        onClick={() => setAvatarUrl(key)}
                        className={`h-6 w-6 rounded-full bg-gradient-to-br ${AVATAR_GRADIENTS[key]} transition-transform ${
                          avatarUrl === key ? 'scale-110 ring-2 ring-teal-500 ring-offset-2 dark:ring-offset-[#0B111B]' : 'opacity-75 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {copy.firstName} *
                  </label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder={copy.firstNamePh}
                    autoFocus
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B111B] dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {copy.lastName} *
                  </label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder={copy.lastNamePh}
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B111B] dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {copy.username} *
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={copy.usernamePh}
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B111B] dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {copy.role}
                  </label>
                  <input
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder={copy.rolePh}
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B111B] dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {copy.password} *
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={copy.passwordPh}
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white ps-10 pe-11 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B111B] dark:text-white"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute top-1/2 end-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-500">
                  {error}
                </div>
              )}

              <div className="flex items-center gap-3 pt-2">
                {canCancel && onCancel && (
                  <button
                    type="button"
                    onClick={onCancel}
                    className="min-h-[44px] rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                  >
                    {copy.cancel}
                  </button>
                )}
                <button
                  type="submit"
                  className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition-transform active:scale-[0.98] ${primaryBtn}`}
                >
                  <span>{copy.next}</span>
                  <NextArrow className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}

          {/* STEP 2: Choose Language */}
          {step === 2 && (
            <div className="space-y-5 snsi-stagger-in">
              <div className="flex items-start gap-3">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 ${accentText}`}>
                  <Globe className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {copy.step2Title}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {copy.step2Sub}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3">
                <button
                  type="button"
                  onClick={() => handleSelectLanguage('ar')}
                  className={`flex min-h-[76px] items-center justify-between gap-3 rounded-xl border p-4 text-start transition-all active:scale-[0.99] ${
                    language === 'ar'
                      ? `${accentBorder} bg-slate-50/80 dark:bg-[#0B111B]/90`
                      : 'border-slate-200 bg-white/70 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0B111B]/50 dark:hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="text-base font-bold text-slate-900 dark:text-white">
                      {copy.langArTitle}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {copy.langArDesc}
                    </div>
                  </div>
                  <div
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                      language === 'ar'
                        ? `${accentBar} border-transparent text-white`
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {language === 'ar' && <Check className="h-3.5 w-3.5" />}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectLanguage('en')}
                  className={`flex min-h-[76px] items-center justify-between gap-3 rounded-xl border p-4 text-start transition-all active:scale-[0.99] ${
                    language === 'en'
                      ? `${accentBorder} bg-slate-50/80 dark:bg-[#0B111B]/90`
                      : 'border-slate-200 bg-white/70 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0B111B]/50 dark:hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="text-base font-bold text-slate-900 dark:text-white">
                      {copy.langEnTitle}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {copy.langEnDesc}
                    </div>
                  </div>
                  <div
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                      language === 'en'
                        ? `${accentBar} border-transparent text-white`
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {language === 'en' && <Check className="h-3.5 w-3.5" />}
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <BackArrow className="h-4 w-4" />
                  <span>{copy.back}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition-transform active:scale-[0.98] ${primaryBtn}`}
                >
                  <span>{copy.next}</span>
                  <NextArrow className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Choose Theme (Dark / Night vs Light / Day) */}
          {step === 3 && (
            <div className="space-y-5 snsi-stagger-in">
              <div className="flex items-start gap-3">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 ${accentText}`}>
                  {theme === 'dark' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {copy.step3Title}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {copy.step3Sub}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => handleSelectTheme('dark')}
                  className={`flex flex-col justify-between rounded-xl border p-4 text-start transition-all active:scale-[0.99] ${
                    theme === 'dark'
                      ? `${accentBorder} bg-[#0B111B] text-white`
                      : 'border-slate-200 bg-[#0F1726] text-slate-100 opacity-85 hover:opacity-100 dark:border-slate-800'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-800 text-sky-400">
                      <Moon className="h-4 w-4" />
                    </div>
                    <div
                      className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                        theme === 'dark' ? `${accentBar} border-transparent text-white` : 'border-slate-600'
                      }`}
                    >
                      {theme === 'dark' && <Check className="h-3 w-3" />}
                    </div>
                  </div>
                  <div className="mt-4">
                    <div className="text-sm font-bold text-white">{copy.darkTitle}</div>
                    <div className="mt-1 text-xs leading-relaxed text-slate-400">
                      {copy.darkDesc}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectTheme('light')}
                  className={`flex flex-col justify-between rounded-xl border p-4 text-start transition-all active:scale-[0.99] ${
                    theme === 'light'
                      ? `${accentBorder} bg-slate-50 text-slate-900`
                      : 'border-slate-200 bg-white text-slate-900 opacity-85 hover:opacity-100 dark:border-slate-700'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 text-amber-600">
                      <Sun className="h-4 w-4" />
                    </div>
                    <div
                      className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                        theme === 'light' ? `${accentBar} border-transparent text-white` : 'border-slate-300'
                      }`}
                    >
                      {theme === 'light' && <Check className="h-3 w-3" />}
                    </div>
                  </div>
                  <div className="mt-4">
                    <div className="text-sm font-bold text-slate-900">{copy.lightTitle}</div>
                    <div className="mt-1 text-xs leading-relaxed text-slate-600">
                      {copy.lightDesc}
                    </div>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <BackArrow className="h-4 w-4" />
                  <span>{copy.back}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition-transform active:scale-[0.98] ${primaryBtn}`}
                >
                  <span>{copy.finish}</span>
                  <NextArrow className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: Loading & Creating Account -> Automatically Enter App */}
          {step === 4 && (
            <div className="flex flex-col items-center py-6 text-center snsi-stagger-in">
              <div className="relative flex items-center justify-center">
                <AvatarBadge
                  avatarUrl={avatarUrl}
                  firstName={firstName}
                  lastName={lastName}
                  size="xl"
                />
                <span className="absolute -bottom-1 -end-1 flex h-8 w-8 items-center justify-center rounded-full bg-white shadow-md dark:bg-slate-900">
                  {progress < 100 ? (
                    <Loader2 className={`h-4 w-4 animate-spin ${accentText}`} />
                  ) : (
                    <UserCheck className="h-4 w-4 text-emerald-500" />
                  )}
                </span>
              </div>

              <h2 className="mt-5 text-lg font-bold text-slate-900 dark:text-white">
                {copy.step4Title}
              </h2>
              <p className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                {firstName.trim()} {lastName.trim()} · @{username.trim()}
              </p>

              <div className="mt-6 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-500 ease-out ${accentBar}`}
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="mt-2 font-mono-tabular text-xs font-bold text-slate-600 dark:text-slate-300">
                {progress}%
              </div>

              <div className="mt-5 w-full space-y-2 text-start">
                {copy.step4Stages.map((label, idx) => {
                  const done = idx < stageIdx || progress === 100;
                  const active = idx === stageIdx && progress < 100;
                  return (
                    <div
                      key={label}
                      className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs transition-opacity ${
                        done || active ? 'opacity-100' : 'opacity-40'
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                          done
                            ? 'bg-emerald-500 text-white'
                            : active
                              ? `${accentBar} text-white`
                              : 'bg-slate-200 text-slate-500 dark:bg-slate-800'
                        }`}
                      >
                        {done ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <span className="font-mono-tabular text-[10px]">{idx + 1}</span>
                        )}
                      </span>
                      <span
                        className={
                          done
                            ? 'font-semibold text-slate-900 dark:text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }
                      >
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
