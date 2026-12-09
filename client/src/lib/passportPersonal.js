// Bangladeshi passport er "PERSONAL DATA AND EMERGENCY CONTACT" page (OCR) theke
// baba, ma, permanent address ar emergency contact ber kora. Shob label English e thake:
//   Name / Father's Name / Mother's Name / Legal Guardian's Name / Permanent Address
//   Emergency Contact: Name / Relationship / Address / Telephone No.
// Page er background design OCR e onek "noise" dey. Tai prottek word er position dekhi:
// value gulo label er dan pashe ekta column e thake, CAPITAL lekha, kachakachi.
// Label er theke dure / chhoto hater / ajob chinho wala word bad.
// Pure functions (DOM chara) — passportScan.js OCR kore, ekhane shudhu bujhe.

import { crop, median, threshold, normalize, pad } from './imageOps.js';

const LABELS = [
  ['guardian', /guard[il1]an/i],
  // "Father's Name" (OCR e "Narme", "Nane" o hoy). "Relationship: FATHER" er sathe jeno na mile, tai 's lagbe
  ['father', /fath[ea]r\W{0,3}s\s*n/i],
  ['mother', /[a-z]?oth[ea]r\W{0,3}s\s*n/i], // "Mother's", OCR e "peothers" o hoy
  ['permanent', /p[ea]r?m\w*\s*add?r/i],
  // Choto/jhapsa chobi te OCR "SEmwegency Contact", "Rewtonship", "Talnphone" o pore
  ['emergency', /emerg\w*\s*cont|ency\s*cont/i],
  ['relationship', /relat[il1]on|\bre\w{1,5}ship/i],
  ['telephone', /tel[ea]ph|\bt\w{2,4}phone|phone\s*n/i],
  ['address', /\badd?ress/i],
  // "Name:", OCR e "Nanw:", "Narme." o hoy. Case-sensitive: value CAPITAL e thake ("NABI," label na)
  ['name', /(^|[^A-Za-z'’])Na[a-z]{1,3}\s*[:;.,|]/],
];

// Data page (photo wala page) shuru hole thamo
const STOP = /people.?s\s*rep|republic\s*of|surname|given\s*name|country\s*code|passport\s*number/i;

const RELATIONS = [
  'FATHER', 'MOTHER', 'BROTHER', 'SISTER', 'WIFE', 'HUSBAND', 'SPOUSE', 'SON', 'DAUGHTER',
  'GRANDFATHER', 'GRANDMOTHER', 'GRANDSON', 'GRANDDAUGHTER', 'UNCLE', 'AUNT', 'COUSIN',
];

/** OCR er choto bhul: "NARSINGD!" / "NARSINGDl" -> "NARSINGDI" */
const fixToken = (t) => {
  let v = t.replace(/^[|:;.,'"‘’]+/, '').replace(/[|"]+$/, '');
  if (/[A-Z]{2}/.test(v)) v = v.replace(/[!|]/g, 'I').replace(/(?<=[A-Z])l|l(?=[A-Z])/g, 'I');
  return v;
};

/** Value er word: CAPITAL okkhor / digit, koma, hyphen ityadi. "Tes", "Lo" er moto noise na */
const isValueWord = (t) => /^[A-Z0-9(+][A-Z0-9,.\-/()'&]*$/.test(t) || /^[-,&]$/.test(t);

const tidy = (s) =>
  String(s || '')
    .toUpperCase()
    .replace(/[‘’`´]/g, "'")
    .replace(/[^A-Z0-9 ,.\-/+'&()]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.\-:;']+|[\s,:;'-]+$/g, '')
    .trim();

/** "KARIMGANJ, WARD NO-01, ... - 1631, NARSINGDI" er moto: koma/hyphen er charpash thik kora */
export const tidyAddress = (s) =>
  tidy(s)
    .replace(/([A-Z])\.\s+(?=[A-Z0-9])/g, '$1, ') // "DASHAR. MURSHIDABAD" -> "DASHAR, MURSHIDABAD" (NO.01 thik thake)
    .replace(/\s*,\s*/g, ', ')
    .replace(/(,\s*)+/g, ', ')
    .replace(/\s+-+\s*|\s*-+\s+/g, ' - ')
    .replace(/[,\s-]+$/, '');

/** Phone: shudhu + ar digit. OCR er O/I/l ke 0/1 kore */
export function tidyPhone(s) {
  const d = String(s || '')
    .toUpperCase()
    .replace(/[OQD]/g, '0')
    .replace(/[IL|]/g, '1')
    .replace(/S/g, '5')
    .replace(/B/g, '8')
    .replace(/[^0-9+]/g, '');
  const m = d.match(/\+?\d{10,15}/);
  if (!m) return '';
  let p = m[0].replace(/^\+?/, '');
  if (/^01\d{9}$/.test(p)) p = `88${p}`;
  return `+${p}`;
}

/** OCR er relationship ("FATHER.", "FATMER") ke shothik shobdo kora */
function tidyRelation(s) {
  const v = String(s || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (!v) return '';
  let best = '';
  let bestScore = 0;
  for (const r of RELATIONS) {
    const score = similarity(v, r);
    if (score > bestScore) [best, bestScore] = [r, score];
  }
  return bestScore >= 0.6 ? best : v;
}

/** 0..1: duita lekha koto mil (Levenshtein) */
export function similarity(a, b) {
  if (!a || !b) return 0;
  const m = a.length;
  const n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[n] / Math.max(m, n);
}

const addrWords = (s) => s.split(/[\s,.-]+/).filter((w) => w.length >= 3);

/** Duita address ek-i kina: chhotota-r beshirbhag shobdo boro ta te (OCR er choto bhul shoho) ache */
function sameAddress(a, b) {
  if (similarity(a, b) >= 0.75) return true;
  const [short, long] = addrWords(a).length <= addrWords(b).length ? [addrWords(a), addrWords(b)] : [addrWords(b), addrWords(a)];
  if (short.length < 2) return false;
  const hits = short.filter((w) => long.some((x) => similarity(w, x) >= 0.75)).length;
  return hits / short.length >= 0.6;
}

/** Kin er gender relationship theke */
export function genderOfRelation(rel = '') {
  const r = rel.toUpperCase();
  // Spouse = stri (worker beshir bhag purush)
  if (/MOTHER|WIFE|SPOUSE|SISTER|DAUGHTER|AUNT|NIECE/.test(r)) return 'FEMALE';
  if (/FATHER|HUSBAND|BROTHER|SON|UNCLE|NEPHEW/.test(r)) return 'MALE';
  return '';
}

/**
 * Ekta line er word gulo theke value: label er por theke shuru, kachakachi CAPITAL word,
 * boro faka (noise er dike) pele thame.
 */
function takeValue(words, from, lineH, valueX = null) {
  const out = [];
  let lastX = null;
  for (let i = from; i < words.length; i++) {
    const w = words[i];
    const t = fixToken(w.text);
    if (!t) continue;
    // Value column jana thakle, prothom word oi column er kache thakte hobe
    if (!out.length && valueX !== null && Math.abs(w.x0 - valueX) > lineH * 2) {
      if (w.x0 > valueX) break;
      continue;
    }
    if (lastX !== null && w.x0 - lastX > lineH * 2.2) break;
    if (!isValueWord(t)) {
      if (out.length) break;
      continue; // value shuru hoyar ager noise ("|", "Nan")
    }
    out.push({ ...w, text: t });
    lastX = w.x1;
  }
  return out;
}

const medianOf = (arr) => {
  const a = [...arr].sort((x, y) => x - y);
  return a.length ? a[a.length >> 1] : 0;
};

/**
 * Word gulor charpasher ghor (oi tuku abar alada kore porar jonno).
 * Noise word onek boro hote pare, tai height = page er shadharon lekhar height (textH).
 */
function box(ws, textH) {
  const h = Math.min(medianOf(ws.map((w) => w.y1 - w.y0)), textH * 1.3) || textH;
  const mid = medianOf(ws.map((w) => (w.y0 + w.y1) / 2));
  return { x0: Math.min(...ws.map((w) => w.x0)) - h * 0.8, x1: Math.max(...ws.map((w) => w.x1)) + h * 0.8, y0: mid - h * 0.95, y1: mid + h * 0.95 };
}

/**
 * OCR lines -> raw { field: [{ text, conf, box }] } (address 2 line hole 2 ta part).
 * lines: [{ text, words: [{ text, conf, x0, x1, y0, y1 }] }] (linesFromTesseract theke), ba shudhu text.
 * Kono label na pele null.
 */
export function findPersonalFields(input) {
  const lines = typeof input === 'string' ? textToLines(input) : input;
  const raw = {};
  let inEmergency = false;
  let current = null; // address 2 line e jay: porer line ekhane jog hoy
  let valueX = null; // value column koto x e shuru
  let found = 0;
  // Page er shadharon lekhar height: porishkar (confidence beshi) word gulor majhamajhi
  const good = lines.flatMap((l) => l.words).filter((w) => w.conf >= 70 && w.text.length >= 3);
  const textH = medianOf(good.map((w) => w.y1 - w.y0)) || 30;

  const put = (key, ws, lineH, append = false) => {
    if (!ws.length) return;
    const part = { text: ws.map((w) => w.text).join(' '), conf: ws.reduce((s, w) => s + w.conf, 0) / ws.length, box: box(ws, textH) };
    if (append && raw[key]) raw[key].push(part);
    else raw[key] = [part];
  };

  // Label pawa gelo kintu value pora jayni (jemon phone): label er dan pashe value column e ekta ghor
  // dhore rakhi, refineFields oi jayga ta abar pore
  const blank = (key, words, wide) => {
    if (valueX === null || raw[key]) return;
    const sure = words.filter((w) => w.conf >= 50);
    const mid = medianOf((sure.length ? sure : words).map((w) => (w.y0 + w.y1) / 2));
    const h = textH;
    raw[key] = [{ text: '', conf: 0, box: { x0: valueX - h * 0.8, x1: valueX + h * (wide ? 40 : 18), y0: mid - h * 0.95, y1: mid + h * 0.95 } }];
  };

  for (const line of lines) {
    if (STOP.test(line.text)) break;
    const words = line.words.filter((w) => w.text.trim());
    if (!words.length) continue;
    const lineH = Math.max(...words.map((w) => w.y1 - w.y0), 8);

    const hit = LABELS.find(([, re]) => re.test(line.text));
    if (!hit) {
      // "Telephone No:" label pora na gele o: emergency section e +880 / 01XXXXXXXXX er moto number
      if (inEmergency && !raw.kinPhone?.some((p) => p.text)) {
        const ph = words.filter((w) => /^\+?(88)?01\d{8,9}$/.test(w.text.replace(/[^+\d]/g, '')));
        if (ph.length) {
          put('kinPhone', ph, lineH);
          current = null;
          continue;
        }
      }
      if (!current) continue;
      // Address er porer line: value column er kachakachi theke shuru hole
      const start = words.findIndex((w) => valueX === null || Math.abs(w.x0 - valueX) < lineH * 2.5);
      if (start >= 0) put(current, takeValue(words, start, lineH, valueX), lineH, true);
      current = null; // address 2 line er beshi hoy na
      continue;
    }

    // Label kon word e shesh: line text e label er shesh index theke word index
    const [key, re] = hit;
    const m = line.text.match(re);
    let labelEnd = m.index + m[0].length;
    const colon = line.text.slice(labelEnd).search(/[:;]/);
    if (colon >= 0 && colon < 12) labelEnd += colon + 1;
    let pos = 0;
    let from = words.length;
    for (let i = 0; i < words.length; i++) {
      const at = line.text.indexOf(words[i].text, pos);
      if (at < 0) continue;
      pos = at + words[i].text.length;
      if (at >= labelEnd) {
        from = i;
        break;
      }
    }
    const vw = takeValue(words, from, lineH, valueX);
    if (vw.length && valueX === null) valueX = vw[0].x0;
    found++;
    current = null;
    const labelWords = words.slice(0, Math.max(from, 1));

    switch (key) {
      case 'emergency':
        // Page er upore shironam "PERSONAL DATA AND EMERGENCY CONTACT" — eta section na
        if (!/person|data/i.test(line.text)) inEmergency = true;
        break;
      case 'father':
        put('fatherName', vw, lineH);
        break;
      case 'mother':
        put('motherName', vw, lineH);
        break;
      case 'permanent':
        put('address', vw, lineH);
        current = 'address';
        break;
      case 'address':
        if (inEmergency || raw.address) {
          inEmergency = true;
          put('kinAddress', vw, lineH);
          current = 'kinAddress';
        } else {
          put('address', vw, lineH);
          current = 'address';
        }
        break;
      case 'relationship':
        inEmergency = true;
        put('kinRelationship', vw, lineH);
        if (!vw.length) blank('kinRelationship', labelWords);
        break;
      case 'telephone':
        put('kinPhone', vw, lineH);
        if (!vw.length) blank('kinPhone', labelWords);
        break;
      case 'name':
        // Permanent Address er nicher "Name:" = Emergency Contact er naam (label ta pora na gele o).
        // OCR line er kram ulta-palta korte pare, tai jayga (y) dekhe
        if (inEmergency || (raw.address && medianOf(words.map((w) => w.y0)) > raw.address[0].box.y1)) {
          inEmergency = true;
          if (!raw.kinName) put('kinName', vw, lineH);
        } else if (raw.fatherName && !raw.motherName) {
          // Label er kram shob passport e ek: Father's Name er thik porer "...'s Name" = Mother's Name
          put('motherName', vw, lineH);
        } else if (!raw.name) put('name', vw, lineH);
        break;
      default:
    }
  }
  return found ? raw : null;
}

const TEXT_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789,.-/ ';
const PHONE_CHARS = '+0123456789';

// Ekta line er chobi kotobhabe porishkar kore pori; jeta te OCR er confidence beshi seta nei
const VARIANTS = [
  (img) => pad(threshold(median(img, 2), 110)),
  (img) => pad(threshold(median(img, 1), 75)),
  (img) => threshold(img, 150),
  (img) => normalize(img),
];

/**
 * Prottek field er line ta (raw[key][i].box) gray chobi theke kete, CAPITAL/digit only OCR e abar pori.
 * Background design muche (median filter) porle onek porishkar ashe.
 * readLine(img, whitelist) => Promise<{ text, confidence }>  (img = imageOps gray image)
 * raw ke bodle dey (text/conf bhalo hole), ar raw-i return kore.
 */
export async function refineFields(raw, gray, readLine, onStep = () => {}) {
  if (!raw) return raw;
  const jobs = Object.entries(raw).flatMap(([key, parts]) => parts.map((part) => [key, part]));
  let done = 0;
  for (const [key, part] of jobs) {
    const b = part.box;
    const img = crop(gray, b.x0, b.y0, b.x1, b.y1);
    if (img.width >= 8 && img.height >= 8) {
      // Prothom pora + prottek variant er pora: ek-i lekha (space chara) joto bar ashe tar confidence jog hoy
      // (voting). Ekta reading kakotaliyo beshi confidence dekhalei jete na pare — digit er bhul kome.
      const votes = new Map();
      const vote = (text, conf) => {
        const k = text.replace(/\s/g, '');
        const v = votes.get(k) || { text, score: 0, best: 0 };
        v.score += conf;
        if (conf > v.best) Object.assign(v, { text, best: conf });
        votes.set(k, v);
      };
      if (part.text) vote(part.text, part.conf);
      for (const make of VARIANTS) {
        let r;
        try {
          r = await readLine(make(img), key === 'kinPhone' ? PHONE_CHARS : TEXT_CHARS);
        } catch {
          continue;
        }
        const text = String(r?.text || '').replace(/\s+/g, ' ').trim();
        // Khub chhoto lekha ("R") onek shomoy bhul kintu confidence beshi dekhay — tai length o mil hote hobe
        const lengthOk = text.length >= part.text.length * 0.6 || part.conf < 20;
        if (text && lengthOk && r.confidence > 0) vote(text, r.confidence);
      }
      const winner = [...votes.values()].sort((a, c) => c.score - a.score)[0];
      if (winner) Object.assign(part, { text: winner.text, conf: winner.best });
    }
    onStep(++done, jobs.length);
  }
  return raw;
}

/** raw (findPersonalFields) -> porishkar { name, fatherName, ..., kinPhone }. Kichui na pele null. */
export function cleanPersonalFields(raw) {
  if (!raw) return null;
  const join = (k) => (raw[k] || []).map((p) => p.text).join(' ');
  const conf = (k) => (raw[k]?.length ? raw[k].reduce((sum, p) => sum + p.conf, 0) / raw[k].length : 0);
  const out = {
    name: tidy(join('name')),
    fatherName: tidy(join('fatherName')),
    motherName: tidy(join('motherName')),
    address: tidyAddress(join('address')),
    kinName: tidy(join('kinName')),
    kinRelationship: tidyRelation(join('kinRelationship')),
    kinAddress: tidyAddress(join('kinAddress')),
    kinPhone: tidyPhone(join('kinPhone').replace(/\s/g, '')),
  };
  // "Father's Name" label pora na gele baba/ma er naam worker er "Name" e chole ashe: bad (MRZ er naam boshbe)
  if (out.name && [out.fatherName, out.motherName].some((n) => n && similarity(out.name, n) >= 0.7)) out.name = '';
  // Emergency contact baba/ma hole naam ta upore-r Father's/Mother's Name er sathe milai (beshi porishkar thake)
  if (out.kinRelationship === 'FATHER' && out.fatherName && similarity(out.kinName, out.fatherName) >= 0.5) out.kinName = out.fatherName;
  if (out.kinRelationship === 'MOTHER' && out.motherName && similarity(out.kinName, out.motherName) >= 0.5) out.kinName = out.motherName;
  // Emergency address ar permanent address prae shob shomoy ek. Duitar shobdo mile gele, jeta beshi
  // complete (beshi shobdo) seta duitai; shoman hole jetar OCR confidence beshi
  if (out.address && out.kinAddress && sameAddress(out.address, out.kinAddress)) {
    const wa = addrWords(out.address).length;
    const wk = addrWords(out.kinAddress).length;
    const better = wk > wa || (wk === wa && conf('kinAddress') > conf('address')) ? out.kinAddress : out.address;
    out.address = better;
    out.kinAddress = better;
  }
  return Object.values(out).some(Boolean) ? out : null;
}

/** Ek dhape: OCR lines -> porishkar fields */
export const parsePersonalPage = (input) => cleanPersonalFields(findPersonalFields(input));

/** Shudhu text thakle: prottek word ke kalponik position dei (column check chara) */
function textToLines(text) {
  return String(text || '')
    .split('\n')
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => {
      let x = 0;
      const words = t.split(/\s+/).map((w) => {
        const r = { text: w, conf: 90, x0: x, x1: x + w.length * 10, y0: 0, y1: 20 };
        x += w.length * 10 + 10;
        return r;
      });
      return { text: t, words };
    });
}

/** tesseract.js result (blocks: true) -> findPersonalFields er line list */
export function linesFromTesseract(data) {
  const lines = [];
  for (const b of data?.blocks || []) {
    for (const p of b.paragraphs || []) {
      for (const l of p.lines || []) {
        lines.push({
          text: l.text.replace(/\n/g, ' ').trim(),
          words: (l.words || []).map((w) => ({ text: w.text, conf: w.confidence, x0: w.bbox.x0, x1: w.bbox.x1, y0: w.bbox.y0, y1: w.bbox.y1 })),
        });
      }
    }
  }
  return lines;
}
