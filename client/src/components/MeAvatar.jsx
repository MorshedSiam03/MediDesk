import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

export const initials = (n = '') =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

/** A user's profile picture, or their initials when they have none */
export default function MeAvatar({ user, className, fallbackClassName }) {
  return (
    <Avatar className={cn('size-9', className)}>
      {user?.avatar && <AvatarImage src={user.avatar} alt="" className="object-cover" />}
      <AvatarFallback className={cn('bg-gradient-to-br from-cyan-300 to-teal-400 font-bold text-cyan-950', fallbackClassName)}>{initials(user?.name)}</AvatarFallback>
    </Avatar>
  );
}

/** Make a picture the user chose small and square (256 px, centre cut), as a data: URL the server accepts */
export async function squareAvatar(file, size = 256) {
  if (!/^image\//.test(file?.type || '')) throw new Error('Choose a picture (JPG, PNG or WebP)');
  const bmp = await createImageBitmap(file).catch(() => {
    throw new Error('That picture could not be opened');
  });
  const side = Math.min(bmp.width, bmp.height);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  bmp.close?.();
  for (const q of [0.85, 0.7, 0.55]) {
    let url = c.toDataURL('image/webp', q);
    if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/jpeg', q); // Safari cannot make WebP
    if (url.length < 75000) return url;
  }
  throw new Error('The picture is too big');
}
