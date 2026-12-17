import React from 'react';

export const AVATAR_GRADIENTS: Record<string, string> = {
  'preset:emerald': 'from-teal-500 via-emerald-500 to-cyan-600',
  'preset:sapphire': 'from-sky-500 via-blue-600 to-indigo-600',
  'preset:amber': 'from-amber-500 via-orange-500 to-rose-500',
  'preset:violet': 'from-violet-500 via-purple-600 to-fuchsia-600',
  'preset:rose': 'from-rose-500 via-pink-600 to-amber-500',
  'preset:slate': 'from-slate-600 via-slate-700 to-teal-700',
};

export const AVATAR_PRESET_KEYS = Object.keys(AVATAR_GRADIENTS);

export function getInitials(firstName: string, lastName: string): string {
  const f = (firstName || '').trim().charAt(0);
  const l = (lastName || '').trim().charAt(0);
  const combined = `${f}${l}`.trim();
  return combined ? combined.toUpperCase() : 'U';
}

export function AvatarBadge({
  avatarUrl,
  firstName,
  lastName,
  size = 'md',
  className = '',
}: {
  avatarUrl: string;
  firstName: string;
  lastName: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const sizeClass =
    size === 'sm'
      ? 'h-8 w-8 text-xs'
      : size === 'lg'
        ? 'h-14 w-14 text-lg'
        : size === 'xl'
          ? 'h-16 w-16 text-xl sm:h-20 sm:w-20 sm:text-2xl'
          : 'h-10 w-10 text-sm';

  const isPhoto = Boolean(avatarUrl && avatarUrl.startsWith('data:image/'));
  const gradient = AVATAR_GRADIENTS[avatarUrl] ?? AVATAR_GRADIENTS['preset:emerald'];

  if (isPhoto) {
    return (
      <img
        src={avatarUrl}
        alt={`${firstName} ${lastName}`.trim() || 'Profile'}
        className={`${sizeClass} shrink-0 rounded-full object-cover ring-2 ring-white/30 shadow-md ${className}`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${gradient} font-bold text-white ring-2 ring-white/25 shadow-md select-none ${className}`}
    >
      {getInitials(firstName, lastName)}
    </div>
  );
}
