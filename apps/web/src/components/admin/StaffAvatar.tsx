import { initials } from '@appointly/shared';

const SIZE = { md: 'size-11 text-base', lg: 'size-16 text-xl' } as const;

/** Photo, or initials on the member's calendar colour. Decorative: the name is always shown beside it. */
export function StaffAvatar({
  name,
  color,
  photoUrl,
  size = 'md',
}: {
  name: string;
  color: string | null;
  photoUrl: string | null;
  size?: keyof typeof SIZE;
}) {
  const cls = `${SIZE[size]} shrink-0 rounded-full`;
  if (photoUrl) {
    // Already a 256 px JPEG on our storage; next/image would only add a remote-pattern config for no gain.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photoUrl} alt="" className={`${cls} object-cover`} />;
  }
  return (
    <span
      aria-hidden="true"
      className={`${cls} bg-gold text-on-gold flex items-center justify-center font-semibold`}
      style={
        color ? { backgroundColor: color, color: '#fff', textShadow: '0 0 2px rgb(0 0 0 / 0.6)' } : undefined
      }
    >
      {initials(name)}
    </span>
  );
}
