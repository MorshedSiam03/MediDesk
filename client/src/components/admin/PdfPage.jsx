import { useEffect, useRef, useState } from 'react';

let pdfjsPromise = null;
/** pdf.js, loaded once (only when a PDF is shown) */
function loadPdfjs() {
  pdfjsPromise ||= import('pdfjs-dist').then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
    return pdfjs;
  });
  return pdfjsPromise;
}

/**
 * First page of a PDF (Blob / ArrayBuffer), drawn to fit the box's width.
 * While a new PDF is being drawn, the old picture stays (no flicker).
 */
export default function PdfPage({ data, className = '' }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [error, setError] = useState('');

  // Redraw when the box changes size
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!data || !width) return;
    let cancelled = false;
    let task = null;
    let doc = null;
    (async () => {
      try {
        const pdfjs = await loadPdfjs();
        const bytes = new Uint8Array(data instanceof Blob ? await data.arrayBuffer() : data);
        doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false }).promise;
        const page = await doc.getPage(1);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const vp = page.getViewport({ scale: (width / base.width) * dpr });
        // Draw on a spare canvas, then copy: the old page stays on screen until the new one is ready
        const off = document.createElement('canvas');
        off.width = Math.floor(vp.width);
        off.height = Math.floor(vp.height);
        task = page.render({ canvasContext: off.getContext('2d'), viewport: vp });
        await task.promise;
        if (cancelled) return;
        const c = canvasRef.current;
        c.width = off.width;
        c.height = off.height;
        c.getContext('2d').drawImage(off, 0, 0);
        setError('');
      } catch (e) {
        if (!cancelled && e?.name !== 'RenderingCancelledException') setError('Could not show the PDF');
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
      doc?.destroy();
    };
  }, [data, width]);

  return (
    <div ref={wrapRef} className={`relative w-full ${className}`}>
      <canvas ref={canvasRef} className="block h-auto w-full rounded-sm bg-white shadow-lg ring-1 ring-base-300" style={{ aspectRatio: data ? undefined : '612 / 792' }} />
      {error && <p className="absolute inset-0 grid place-items-center text-sm text-error">{error}</p>}
    </div>
  );
}
