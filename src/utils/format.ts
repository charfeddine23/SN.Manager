import { Language } from '../types';

export type RowDensity = 'comfortable' | 'compact';

export function formatNumber(value: number, lang: Language): string {
  const locale = lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-FR' : 'en-US';
  try {
    return new Intl.NumberFormat(locale, { numberingSystem: 'latn' }).format(value);
  } catch {
    return String(value);
  }
}

export function formatCurrency(value: number, lang: Language, decimals = 0): string {
  const num = Number(value) || 0;
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const unit = lang === 'ar' ? 'د.ج' : lang === 'fr' ? 'DA' : 'DZD';
  return `${formatted} ${unit}`;
}

const AVATAR_PRESETS = [
  'preset:sapphire',
  'preset:emerald',
  'preset:teal',
  'preset:indigo',
  'preset:slate',
  'preset:burgundy',
] as const;

export function getAvatarPresetForName(name: string): string {
  let hash = 0;
  const str = (name || '').trim();
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return AVATAR_PRESETS[Math.abs(hash) % AVATAR_PRESETS.length];
}
