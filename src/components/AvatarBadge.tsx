export const AVATAR_GRADIENTS: Record<string, string> = {
  'preset:sapphire': 'from-[#1d68b8] to-[#154f8c]',
  'preset:emerald': 'from-[#157347] to-[#0f5534]',
  'preset:slate': 'from-[#4b5b70] to-[#2e3a4a]',
  'preset:indigo': 'from-[#4a56a6] to-[#36407f]',
  'preset:teal': 'from-[#0f766e] to-[#0b5650]',
  'preset:burgundy': 'from-[#9a3456] to-[#74233f]',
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
      ? 'h-7 w-7 text-[0.72rem]'
      : size === 'lg'
        ? 'h-12 w-12 text-lg'
        : size === 'xl'
          ? 'h-16 w-16 text-xl'
          : 'h-9 w-9 text-sm';

  const isPhoto = Boolean(avatarUrl && avatarUrl.startsWith('data:image/'));
  const gradient = AVATAR_GRADIENTS[avatarUrl] ?? AVATAR_GRADIENTS['preset:sapphire'];

  if (isPhoto) {
    return (
      <img
        src={avatarUrl}
        alt={`${firstName} ${lastName}`.trim() || 'Profile'}
        className={`${sizeClass} shrink-0 rounded-full border object-cover ${className}`}
        style={{ borderColor: 'var(--office-border)' }}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${gradient} font-semibold text-white select-none ${className}`}
    >
      {getInitials(firstName, lastName)}
    </div>
  );
}
