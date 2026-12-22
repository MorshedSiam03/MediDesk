import { Play, X, ExternalLink } from 'lucide-react';

/**
 * A YouTube tutorial: a picture with ▶ until it is clicked (nothing loads from YouTube before that but the
 * picture), then the video plays, through youtube-nocookie.
 */
export function VideoThumb({ id, title, sub, onPlay, className = '' }) {
  return (
    <button
      type="button"
      onClick={onPlay}
      className={`group flex w-full items-center gap-3 rounded-2xl border border-base-300 bg-base-100 p-2 text-left transition hover:border-red-500/50 hover:shadow-md ${className}`}
      aria-label={`Play video: ${title}`}
    >
      <span className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-xl bg-base-300">
        <img src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`} alt="" loading="lazy" className="size-full object-cover transition group-hover:scale-105" />
        <span className="absolute inset-0 grid place-items-center bg-black/15">
          <span className="grid size-8 place-items-center rounded-full bg-red-600 text-white shadow-lg transition group-hover:scale-110">
            <Play className="size-4 translate-x-px fill-current" />
          </span>
        </span>
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold leading-tight">{title}</span>
        {sub && <span className="mt-0.5 block text-xs text-base-content/60">{sub}</span>}
      </span>
    </button>
  );
}

export function VideoPlayer({ id, title, onClose }) {
  return (
    <div className="overflow-hidden rounded-2xl bg-black ring-1 ring-base-300">
      <div className="aspect-video w-full">
        <iframe
          className="size-full"
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
      <div className="flex items-center justify-between gap-2 bg-base-100 px-3 py-2 text-sm">
        <a href={`https://youtu.be/${id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-base-content/70 hover:text-primary">
          <ExternalLink className="size-3.5" /> YouTube এ দেখুন
        </a>
        <button type="button" className="btn btn-ghost btn-xs gap-1" onClick={onClose}>
          <X className="size-3.5" /> বন্ধ করুন
        </button>
      </div>
    </div>
  );
}

