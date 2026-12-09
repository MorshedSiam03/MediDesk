// Chhoto grayscale image tools (OCR er age chobi porishkar korar jonno). DOM chara, tai test e o chole.
// Image = { data: Uint8ClampedArray (1 byte per pixel, 0 = kalo), width, height }

/** RGBA (canvas ImageData) -> gray */
export function toGray({ data, width, height }) {
  const out = new Uint8ClampedArray(width * height);
  for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
  return { data: out, width, height };
}

/**
 * Bicubic (Catmull-Rom) e boro/choto kora. Browser er canvas boro korle lekha jhapsa hoy,
 * choto screenshot er OCR er jonno eta onek bhalo.
 */
export function resizeCubic(img, W, H) {
  const pass = (src, sw, sh, dw, horizontal) => {
    // ek dik e resize: horizontal hole width bodlay, na hole height
    const [ow, oh] = horizontal ? [dw, sh] : [sw, dw];
    const out = new Float32Array(ow * oh);
    const n = horizontal ? sw : sh;
    const ratio = n / dw;
    for (let d = 0; d < dw; d++) {
      const x = (d + 0.5) * ratio - 0.5;
      const i0 = Math.floor(x);
      const t = x - i0;
      // Catmull-Rom weights
      const w = [((-t + 2) * t - 1) * t * 0.5, ((3 * t - 5) * t * t + 2) * 0.5, ((-3 * t + 4) * t + 1) * t * 0.5, (t - 1) * t * t * 0.5];
      const idx = [i0 - 1, i0, i0 + 1, i0 + 2].map((v) => Math.min(n - 1, Math.max(0, v)));
      if (horizontal) {
        for (let y = 0; y < oh; y++) {
          const r = y * sw;
          out[y * ow + d] = w[0] * src[r + idx[0]] + w[1] * src[r + idx[1]] + w[2] * src[r + idx[2]] + w[3] * src[r + idx[3]];
        }
      } else {
        const [a, b, c, e] = idx.map((v) => v * sw);
        const o = d * ow;
        for (let xx = 0; xx < ow; xx++) out[o + xx] = w[0] * src[a + xx] + w[1] * src[b + xx] + w[2] * src[c + xx] + w[3] * src[e + xx];
      }
    }
    return out;
  };
  const h = pass(img.data, img.width, img.height, W, true);
  const v = pass(h, W, img.height, H, false);
  return { data: Uint8ClampedArray.from(v), width: W, height: H };
}

/** gray -> RGBA (canvas e boshanor jonno) */
export function toRGBA({ data, width, height }) {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let j = 0, i = 0; j < data.length; j++, i += 4) {
    out[i] = out[i + 1] = out[i + 2] = data[j];
    out[i + 3] = 255;
  }
  return out;
}

export function crop(img, x0, y0, x1, y1) {
  const left = Math.max(0, Math.floor(x0));
  const top = Math.max(0, Math.floor(y0));
  const w = Math.max(0, Math.min(img.width, Math.ceil(x1)) - left);
  const h = Math.max(0, Math.min(img.height, Math.ceil(y1)) - top);
  const out = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) out.set(img.data.subarray((top + y) * img.width + left, (top + y) * img.width + left + w), y * w);
  return { data: out, width: w, height: h };
}

/**
 * Median filter (radius 1 = 3x3, 2 = 5x5). Passport er patla background line muche jay,
 * mota lekha thake. Prottek row te sliding histogram, tai boro chobi teo druto.
 */
export function median({ data, width, height }, r = 2) {
  const out = new Uint8ClampedArray(width * height);
  const hist = new Int32Array(256);
  for (let y = 0; y < height; y++) {
    hist.fill(0);
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(height - 1, y + r);
    let count = 0;
    const add = (x, d) => {
      for (let yy = y0; yy <= y1; yy++) hist[data[yy * width + x]] += d;
      count += d * (y1 - y0 + 1);
    };
    for (let x = 0; x <= Math.min(r, width - 1); x++) add(x, 1);
    for (let x = 0; x < width; x++) {
      if (x - r - 1 >= 0) add(x - r - 1, -1);
      if (x > 0 && x + r < width) add(x + r, 1);
      const half = count >> 1;
      let acc = 0;
      let v = 0;
      while (v < 255 && acc + hist[v] <= half) acc += hist[v++];
      out[y * width + x] = v;
    }
  }
  return { data: out, width, height };
}

/** t er niche kalo, upore shada */
export function threshold({ data, width, height }, t) {
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i++) out[i] = data[i] < t ? 0 : 255;
  return { data: out, width, height };
}

/** Contrast tana: 1% sobcheye kalo -> 0, 99% sobcheye shada -> 255 */
export function normalize({ data, width, height }) {
  const hist = new Int32Array(256);
  for (let i = 0; i < data.length; i++) hist[data[i]]++;
  const cut = data.length * 0.01;
  let lo = 0;
  let hi = 255;
  for (let acc = 0; lo < 255 && acc + hist[lo] < cut; lo++) acc += hist[lo];
  for (let acc = 0; hi > 0 && acc + hist[hi] < cut; hi--) acc += hist[hi];
  if (hi <= lo) return { data: new Uint8ClampedArray(data), width, height };
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i++) out[i] = ((data[i] - lo) * 255) / (hi - lo);
  return { data: out, width, height };
}

/** Charpashe shada border (OCR line er dhar e lekha bhalo pore na) */
export function pad({ data, width, height }, p = 20) {
  const w = width + p * 2;
  const h = height + p * 2;
  const out = new Uint8ClampedArray(w * h).fill(255);
  for (let y = 0; y < height; y++) out.set(data.subarray(y * width, (y + 1) * width), (y + p) * w + p);
  return { data: out, width: w, height: h };
}
