import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaMagnifyingGlassPlus, FaMagnifyingGlassMinus, FaRotateLeft, FaRotateRight, FaExpand, FaCompress, FaArrowsRotate, FaWandMagicSparkles } from 'react-icons/fa6';

const MIN = 1;
const MAX = 8;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * Image viewer: zoom (buttons / mouse wheel / pinch / double click), pan (drag),
 * rotate by 90°, and full screen. Remembers the rotation of each page separately.
 *   urls      : page images (object URLs)
 *   onRescan  : (rotations[]) => void — scan again as rotated (shows a button when given)
 *   busy      : scan running (rescan button disabled)
 *   boxClass  : the image box's size (optional)
 */
/** Over the page while it is being read: corner marks, a tint, a moving beam and a label */
function ScanOverlay({ w, h, x, y, label = 'Scanning passport…', sweep = false }) {
  const corner = 'absolute size-6 border-cyan-300 drop-shadow-[0_0_6px_rgb(34_211_238/0.9)]';
  return (
    <div
      className="pointer-events-none absolute left-1/2 top-1/2 overflow-hidden rounded-md"
      style={{ width: w, height: h, transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }}
      aria-live="polite"
    >
      {/* tint and a faint grid, as on a scanner glass */}
      <div className="absolute inset-0 bg-cyan-500/10 bg-[linear-gradient(rgb(34_211_238/0.10)_1px,transparent_1px),linear-gradient(90deg,rgb(34_211_238/0.10)_1px,transparent_1px)] bg-[length:22px_22px]" />
      {/* the beam: a glowing line with a fading trail above it */}
      {sweep ? (
        // a cyan line going up and down the page (the layer moves; the line sits on its top edge)
        <div className="scan-sweep absolute inset-0">
          <div className="-mt-px h-0.5 bg-cyan-300 shadow-[0_0_14px_3px_rgb(34_211_238/0.85)]" />
        </div>
      ) : (
        <div className="scan-beam absolute inset-x-0 h-[18%]">
          <div className="h-full bg-gradient-to-b from-transparent via-cyan-400/15 to-cyan-300/45" />
          <div className="h-0.5 bg-cyan-200 shadow-[0_0_14px_3px_rgb(34_211_238/0.85)]" />
        </div>
      )}
      {/* corner marks */}
      <div className="scan-corners absolute inset-2">
        <span className={`${corner} left-0 top-0 rounded-tl-lg border-l-[3px] border-t-[3px]`} />
        <span className={`${corner} right-0 top-0 rounded-tr-lg border-r-[3px] border-t-[3px]`} />
        <span className={`${corner} bottom-0 left-0 rounded-bl-lg border-b-[3px] border-l-[3px]`} />
        <span className={`${corner} bottom-0 right-0 rounded-br-lg border-b-[3px] border-r-[3px]`} />
      </div>
      <div className="absolute inset-x-0 top-4 flex justify-center">
        <span className="inline-flex items-center gap-2 rounded-full bg-[#0b3f52]/85 px-3 py-1 text-xs font-semibold text-white shadow-lg ring-1 ring-cyan-300/40 backdrop-blur">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-cyan-300 opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-cyan-300" />
          </span>
          {label}
        </span>
      </div>
    </div>
  );
}

export default function ImageViewer({ urls, onRescan, busy = false, scanLabel, scanSweep = false, boxClass = 'h-[28rem] lg:h-[max(28rem,calc(100vh-20rem))]' }) {
  const [page, setPage] = useState(0);
  const [rots, setRots] = useState(() => urls.map(() => 0));
  const [view, setView] = useState({ z: 1, x: 0, y: 0 });
  const [full, setFull] = useState(false);
  const [moving, setMoving] = useState(false); // dragging: no animation
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [nat, setNat] = useState({ w: 0, h: 0 });
  const boxRef = useRef(null);
  const pointers = useRef(new Map());
  const pinch = useRef(null);

  // New images: start over
  useEffect(() => {
    setPage(0);
    setRots(urls.map(() => 0));
    setView({ z: 1, x: 0, y: 0 });
  }, [urls]);

  const rot = rots[page] || 0;
  const reset = () => setView({ z: 1, x: 0, y: 0 });

  // Box size (on resize / full screen)
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [full]);

  // Fit the image in the box (also when rotated)
  const side = rot % 180 !== 0;
  const fit = nat.w && box.w ? Math.min(box.w / (side ? nat.h : nat.w), box.h / (side ? nat.w : nat.h)) : 0;

  /** Zoom keeping one point (px from the box centre) in place */
  const zoomAt = useCallback((nz, px = 0, py = 0) => {
    setView((v) => {
      const z = clamp(nz, MIN, MAX);
      if (z === MIN) return { z, x: 0, y: 0 };
      const k = z / v.z;
      return { z, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  }, []);

  const center = (e) => {
    const r = boxRef.current.getBoundingClientRect();
    return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2];
  };

  // Mouse wheel zooms (without scrolling the page) — needs a non-passive listener for preventDefault
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      const [px, py] = center(e);
      setView((v) => {
        const z = clamp(v.z * Math.exp(-e.deltaY * 0.0015), MIN, MAX);
        if (z === MIN) return { z, x: 0, y: 0 };
        const k = z / v.z;
        return { z, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [full, urls]);

  // Esc leaves full screen
  useEffect(() => {
    if (!full) return;
    const onKey = (e) => e.key === 'Escape' && setFull(false);
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [full]);

  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setMoving(true);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: view.z };
    }
  };
  const onPointerMove = (e) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      // Dui angul: pinch zoom
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const r = boxRef.current.getBoundingClientRect();
      zoomAt(pinch.current.z * (d / pinch.current.d), (a.x + b.x) / 2 - r.left - r.width / 2, (a.y + b.y) / 2 - r.top - r.height / 2);
    } else if (view.z > 1) {
      // Ek angul / mouse: tene sorano
      setView((v) => ({ ...v, x: v.x + e.clientX - prev.x, y: v.y + e.clientY - prev.y }));
    }
  };
  const onPointerUp = (e) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (!pointers.current.size) setMoving(false);
  };

  const turn = (d) => {
    setRots((r) => r.map((v, i) => (i === page ? (v + d + 360) % 360 : v)));
    reset();
  };
  const go = (i) => {
    setPage(i);
    reset();
  };

  if (!urls.length) return null;
  const rotated = rots.some(Boolean);
  const btn = 'btn btn-sm btn-square btn-ghost text-white hover:bg-white/15';

  const content = (
    <div className={full ? 'fixed inset-0 z-[70] flex flex-col bg-black/95 p-3 sm:p-5' : 'relative'}>
      <div
        ref={boxRef}
        className={`relative touch-none select-none overflow-hidden bg-[repeating-conic-gradient(rgb(0_0_0/0.04)_0_25%,transparent_0_50%)] bg-[length:16px_16px] ${
          full ? 'flex-1 rounded-2xl' : `rounded-2xl border border-base-300 ${boxClass}`
        } ${view.z > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={(e) => {
          const [px, py] = center(e);
          if (view.z > 1) reset();
          else zoomAt(2.5, px, py);
        }}
      >
        <img
          src={urls[page]}
          alt={`Passport page ${page + 1}`}
          draggable={false}
          onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          className={`pointer-events-none absolute left-1/2 top-1/2 max-w-none ${moving ? "" : "transition-transform duration-150 ease-out"}`}
          style={{
            width: nat.w * fit || undefined,
            height: nat.h * fit || undefined,
            transform: `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) rotate(${rot}deg) scale(${view.z})`,
          }}
        />

        {/* Scanning: a scanner frame over the page, with a light beam moving down it */}
        {busy && nat.w > 0 && <ScanOverlay w={(rot % 180 ? nat.h : nat.w) * fit * view.z} h={(rot % 180 ? nat.w : nat.h) * fit * view.z} x={view.x} y={view.y} label={scanLabel} sweep={scanSweep} />}

        {/* Upore: page bechhe neya */}
        {urls.length > 1 && (
          <div className="absolute left-2 top-2 flex gap-1 rounded-full bg-black/55 p-1 backdrop-blur" onPointerDown={(e) => e.stopPropagation()}>
            {urls.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => go(i)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${i === page ? 'bg-white text-black' : 'text-white/80 hover:bg-white/15'}`}
              >
                Page {i + 1}
              </button>
            ))}
          </div>
        )}
        {view.z > 1 && (
          <span className="absolute right-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur">{Math.round(view.z * 100)}%</span>
        )}

        {/* Niche: zoom / ghurano / puro screen */}
        <div
          className="absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-black/60 p-1 shadow-lg backdrop-blur"
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <button type="button" className={btn} title="Zoom out" onClick={() => zoomAt(view.z / 1.5)} disabled={view.z <= MIN}>
            <FaMagnifyingGlassMinus />
          </button>
          <button type="button" className={btn} title="Zoom in" onClick={() => zoomAt(view.z * 1.5)} disabled={view.z >= MAX}>
            <FaMagnifyingGlassPlus />
          </button>
          <span className="mx-0.5 h-5 w-px bg-white/20" />
          <button type="button" className={btn} title="Rotate left" onClick={() => turn(-90)}>
            <FaRotateLeft />
          </button>
          <button type="button" className={btn} title="Rotate right" onClick={() => turn(90)}>
            <FaRotateRight />
          </button>
          <span className="mx-0.5 h-5 w-px bg-white/20" />
          <button type="button" className={btn} title="Reset" onClick={reset} disabled={view.z === 1 && !view.x && !view.y}>
            <FaArrowsRotate />
          </button>
          <button type="button" className={btn} title={full ? 'Close (Esc)' : 'Full screen'} onClick={() => setFull((v) => !v)}>
            {full ? <FaCompress /> : <FaExpand />}
          </button>
        </div>
      </div>

      {/* Scan again as rotated */}
      {onRescan && rotated && (
        <button
          type="button"
          className={`btn btn-primary btn-sm mt-2 w-full ${full ? 'mx-auto max-w-sm' : ''}`}
          disabled={busy}
          onClick={() => {
            setFull(false);
            onRescan(rots);
          }}
        >
          <FaWandMagicSparkles /> Scan again with the rotated image
        </button>
      )}
      {!full && <p className="mt-2 text-center text-[11px] text-base-content/45">Scroll or pinch to zoom · drag to move · double click to zoom</p>}
    </div>
  );
  // Full screen: portal to body (so no card overflow / transform clips it)
  return full ? createPortal(content, document.body) : content;
}

/** Rotate an image (Blob) by deg (90/180/270) into a new PNG Blob */
export async function rotateImage(blob, deg) {
  if (!deg) return blob;
  const bmp = await createImageBitmap(blob);
  const side = deg % 180 !== 0;
  const c = document.createElement('canvas');
  c.width = side ? bmp.height : bmp.width;
  c.height = side ? bmp.width : bmp.height;
  const ctx = c.getContext('2d');
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
  bmp.close?.();
  return new Promise((res) => c.toBlob((b) => res(b), 'image/png'));
}
