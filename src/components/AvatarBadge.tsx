import React from 'react';

export const AVATAR_GRADIENTS: Record<string, string> = {
  'preset:sapphire': 'from-[#0078D4] to-[#005A9E]',
  'preset:emerald': 'from-[#107C41] to-[#0B5A2F]',
  'preset:slate': 'from-[#4F5965] to-[#2B3137]',
  'preset:indigo': 'from-[#4F52B2] to-[#3B3D8C]',
  'preset:teal': 'from-[#038387] to-[#025C5F]',
  'preset:burgundy': 'from-[#881798] to-[#63106F]',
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
      ? 'h-9 w-9 text-sm'
      : size === 'lg'
        ? 'h-16 w-16 text-xl'
        : size === 'xl'
          ? 'h-20 w-20 text-2xl'
          : 'h-12 w-12 text-base';

  const isPhoto = Boolean(avatarUrl && avatarUrl.startsWith('data:image/'));
  const gradient = AVATAR_GRADIENTS[avatarUrl] ?? AVATAR_GRADIENTS['preset:sapphire'];

  if (isPhoto) {
    return (
      <img
        src={avatarUrl}
        alt={`${firstName} ${lastName}`.trim() || 'Profile'}
        className={`${sizeClass} shrink-0 rounded-full border border-[#DCE3EC] object-cover dark:border-[#2C333E] ${className}`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${gradient} font-bold text-white shadow-sm select-none ${className}`}
    >
      {getInitials(firstName, lastName)}
    </div>
  );
}
