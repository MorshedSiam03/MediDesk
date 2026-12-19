// Confetti without a Web Worker. canvas-confetti's ready-made confetti() draws in a worker made from a blob:
// URL, and the live site's Content-Security-Policy (worker-src 'self') blocks that, so nothing showed there
// (local dev sends no such header). This one draws on the page itself, on its own full-screen canvas.
let shoot = null;

/** One burst: canvas-confetti's options. Nothing for people who turned on "reduce motion". */
export default function confetti(opts) {
  return import('canvas-confetti').then(({ default: lib }) => {
    shoot ||= lib.create(null, { resize: true, useWorker: false, disableForReducedMotion: true });
    return shoot(opts);
  });
}
