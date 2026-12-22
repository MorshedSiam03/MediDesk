// Wafid (GCC medical) booking: https://wafid.com/en/book-appointment/
// MediDesk cannot reach into that site. It opens Wafid's page with the candidate after #medidesk=, and the
// "MediDesk Wafid" Chrome extension (installed once) fills the booking form from it. Without the extension,
// the "MediDesk → Wafid" bookmark does the same when clicked.
// Codes below are Wafid's own option values (checked on their form in December 2026).

import { FILL_SOURCE, PAYLOAD_TAG, HASH_TAG, toHash } from './wafidFill.js';

export const WAFID_URL = 'https://wafid.com/en/book-appointment/';
export const VISA_WORK = 'wv'; // Work Visa: the default
// Wafid's visa types: [id, name]
export const WAFID_VISAS = [['wv', 'Work Visa'], ['fv', 'Family Visa'], ['sv', 'Study Visa'], ['hu', 'Seasonal Hajj & Umrah Work Visa']];
export const visaName = (id) => WAFID_VISAS.find(([v]) => v === id)?.[1] || '';
export const PROFESSION_WORKER = '76'; // Worker
export const PROFESSION_MAID = '59'; // House Maid: the default for women
// Wafid's professions ("applied position"): [id, name], A-Z
export const WAFID_PROFESSIONS = [["55","A.C Technician"],["46","Accountant"],["92","Agricultural Worker"],["36","Aluminum Technician"],["104","Anesthesia technician"],["91","Arabic Food Cook"],["49","Auto-Cad Operator"],["18","Banking & Finance"],["71","Barber"],["67","Building Electrician"],["56","Business"],["90","Butcher"],["96","Cabin Appearance (AIR LINES)"],["42","Car Mechanic"],["97","Car Washer"],["19","Carpenter"],["20","Cashier"],["57","Cleaner"],["66","Cleaning Labour"],["80","Clerk"],["63","Computer Operator"],["107","Construction worker"],["44","Diesel Mechanic"],["33","Doctor"],["41","Dozer Operator"],["48","Drafts man"],["65","Driver"],["99","Electrical Technician"],["21","Electrician"],["74","Employment"],["22","Engineer"],["34","Family"],["95","Financial Analyst"],["75","Fuel Filler"],["23","General Secretory"],["84","Hajj Duty"],["24","Health & Medicine & Nursing"],["25","Heavy Driver"],["83","Helper"],["61","Hospital Cleaning"],["77","House Boy"],["64","House Driver"],["59","House Maid"],["78","House Wife"],["26","IT & Internet Engineer"],["47","Lab Technician"],["31","Labour"],["54","Lecturer"],["27","Leisure & Tourism"],["28","Light Driver"],["38","Male Nurse"],["60","Manager"],["106","Marvel"],["29","Mason"],["62","Mechanic"],["87","Medical Specialist"],["81","Microbiologist"],["37","Nurse"],["103","Nursing helper"],["88","Office Secretary"],["108","Other"],["50","Painter"],["43","Petrol Mechanic"],["69","Plastermason"],["32","Plumber"],["30","President"],["79","RCC Fitter"],["72","Residence"],["68","Salesman"],["58","Security Guard"],["70","Servant"],["93","Service"],["73","Shepherds"],["40","Shovel Operator"],["85","Shuttering"],["35","Steel Fixer"],["45","Student"],["94","Studio CAD Designer"],["86","Supervisor"],["98","Surveyor"],["51","Tailor"],["82","Teacher"],["89","Technician"],["100","Waiter"],["39","Ward Boy"],["52","Welder"],["76","Worker"],["53","X-ray Technician"]];
export const professionName = (id) => WAFID_PROFESSIONS.find(([v]) => v === id)?.[1] || '';
/** Worker, House Maid for women (until changed by hand) */
export const professionFor = (gender) => (gender === 'female' ? PROFESSION_MAID : PROFESSION_WORKER);
export const MARRIED_FROM_AGE = 25;

/** Country travelling to: [code, name] */
export const WAFID_TRAVEL = [["BH","Bahrain"],["KW","Kuwait"],["OM","Oman"],["QA","Qatar"],["SA","Saudi Arabia"],["UAE","UAE"],["YEM","Yemen"]];

/** Country: [code, name, cities [id, name], nationalities] */
export const WAFID_COUNTRIES = [
  ["DZ","Algeria",[["2036","Algiers"]],["Algeria","Algerian"]],
  ["BD","Bangladesh",[["2031","Barishal"],["2061","Chandpur"],["81","Chitagong"],["2033","Cox's Bazar"],["2032","Cumilla"],["80","Dhaka"],["2030","Rajshahi"],["2059","Sherpur"],["83","Sylhet"]],["Bangladeshi"]],
  ["BR","Burundi",[["155","Bujumbura"],["2037","Gitega"],["2053","Makamba"]],["Burundian"]],
  ["CM","Cameroon",[["2047","Yaounde"]],["Cameroonian"]],
  ["CL","Chile",[],["Chilean"]],
  ["CHI","China",[["151","Beijing"],["2082","Taiwan"]],["Chinese"]],
  ["EGY","Egypt",[["120","Alexandria"],["2080","Asyut"],["87","Cairo"],["2081","Sohag"]],["Egyptian"]],
  ["ETH","Ethiopia",[["2071","Adama"],["121","Addis Ababa"],["2068","Jimma"]],["Ethiopian"]],
  ["GN","Ghana",[["141","Accra"]],["Ghanaian"]],
  ["ACT","India",[["60","Ahmedabad"],["61","Bengaluru"],["93","Calicut"],["2073","Chandigarh"],["64","Chennai"],["2019","Coimbatore"],["66","Delhi"],["137","Demow"],["132","Goa"],["2015","Gorakhpur"],["134","Hubballi"],["67","Hyderabad"],["2026","Indore"],["68","Jaipur"],["2078","Jharkhand"],["2060","Kadapa"],["117","Kochi"],["2065","Kodungallur"],["133","Kolkata"],["2020","Kutch"],["62","Lucknow"],["2027","Madurai"],["99","Malappuram"],["59","Mangalore"],["97","Manjeri"],["107","Margao"],["63","Mumbai"],["1002","New Delhi"],["2076","Noida"],["108","Panaji"],["2021","Patna"],["2077","Prayagraj"],["2075","Pune"],["2017","Punjab"],["2062","Silchar"],["2074","Srinagar"],["72","Thalakkadathur"],["70","Tiruchirappalli"],["101","Tirur"],["69","Triuvananthapuram"],["2064","Vijayawada"],["2028","Visakhapatnam"]],["Indian"]],
  ["IDN","Indonesia",[["86","Jakarta Selatan"],["98","Malang"],["131","Mataram"],["95","Surabaya"]],["Indonesian"]],
  ["JR","Jordan",[["148","Amman"],["2051","Irbid"]],["Jordanian"]],
  ["KN","Kenya",[["2044","Eldoret"],["2045","Kakamega"],["2042","Kisumu"],["2046","Machakos"],["2041","Mombasa"],["140","Nairobi"],["2043","Nakuru"]],["Kenyan"]],
  ["LB","Lebanon",[["149","Beirut"]],["Lebanese"]],
  ["MI","Mali",[["163","Bamako"]],["Malian"]],
  ["MR","Morocco",[["2090","Agadir"],["152","Casablanca"],["2088","Fes"],["153","Marrakech"],["2089","Meknes"],["147","Rabat"],["154","Tangier"]],["Moroccan"]],
  ["NEP","Nepal",[["89","Kathmandu"],["2092","Pokhara"],["82","Tripureshwor"]],["Nepalese"]],
  ["NG","Niger",[["164","Niamey"]],["Nigerien"]],
  ["NIG","Nigeria",[["156","Abuja"],["2086","Kano"],["2054","Lagos state"]],["Nigerian"]],
  ["PAK","Pakistan",[["2066","Bahawalpur"],["2069","Chakdara"],["2072","Faisalabad"],["91","Gujranwala"],["2055","Gwadar"],["73","Islamabad"],["74","Karachi"],["2058","Khuzdar"],["75","Lahore"],["76","Multan"],["2057","Panjgur"],["77","Peshawar"],["92","Quetta"],["90","Rawalpindi"],["2079","Sahiwal"],["2025","Sialkot"],["2056","Turbat"]],["Pakistani"]],
  ["PHL","Philippines",[["104","Bacolod"],["79","Cebu"],["105","Davao"],["144","Iloilo"],["100","Makati"],["102","Mandaluyong"],["143","Mandaue"],["78","Manila"],["150","Mindanao"],["103","Quezon"],["142","Zamboanga"]],["Filipino"]],
  ["SL","Sierra Leone",[["165","Freetown"]],["Sierra Leonean","Sierra Leonean"]],
  ["so","Somalia",[["2040","Mogadishu"]],["Somali"]],
  ["ZA","South Africa",[["2091","Johannesburg"],["2035","Pretoria"]],["South Africa"]],
  ["Sri","Sri Lanka",[["94","---"],["2018","Ampara"],["2023","Anuradhapura"],["96","Batticaloa"],["84","Colombo"],["2024","Kandy"],["85","Kurunegala"]],["Sri Lankan"]],
  ["SUD","Sudan",[["109","Khartoum"]],["Sudanese"]],
  ["SYR","Syria",[["119","Aleppo"],["118","Damascus"]],["Syrian"]],
  ["TNZ","Tanzania",[["168","Dar es Salaam"]],["Tanzanian"]],
  ["THI","Thailand",[["162","Bangkok"]],["Thai"]],
  ["TUN","Tunesia",[["161","Tunis"]],["Tunisian"]],
  ["TUR","Turkey",[["167","Ankara"],["2012","Antakya"],["2013","Diyarbakir"],["2011","Gaziantep"],["169","Istanbul"],["2014","Izmir"]],["Turkish"]],
  ["UG","Uganda",[["145","Kampala"]],["Ugandan"]],
  ["UZ","Uzbekistan",[["2083","Tashkent"]],["Uzbekistani"]],
  ["VT","Vietnam",[["159","Hanoi"],["2034","Ho Chi Minh"]],["Vietnamese"]],
  ["YEM","Yemen",[["2093","Aden"],["2049","Sanaa"]],["YEMENI"]],
];

export const WAFID_DEFAULTS = { country: 'BD', city: '80', traveledCountry: '', email: '', phone: '' };

/** The user's saved Wafid settings, with the defaults (Bangladesh, Dhaka) for anything not set */
export function wafidFor(user) {
  const w = user?.wafid || {};
  const out = { ...WAFID_DEFAULTS };
  for (const k of Object.keys(out)) if (w[k]) out[k] = w[k];
  return out;
}

export const countryOf = (code) => WAFID_COUNTRIES.find((c) => c[0] === code);
export const countryName = (code) => countryOf(code)?.[1] || '';
export const cityName = (country, id) => countryOf(country)?.[2].find((c) => c[0] === String(id))?.[1] || '';
export const travelName = (code) => WAFID_TRAVEL.find((c) => c[0] === code)?.[1] || '';

/** Age in whole years on today's date, from DD/MM/YYYY (null if the date is not valid) */
export function ageFrom(dob) {
  const m = String(dob || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d)) age--;
  return age >= 0 && age < 120 ? age : null;
}

/** 25 or older: married; younger: unmarried (single) */
export const maritalFor = (dob) => {
  const age = ageFrom(dob);
  return age == null ? '' : age >= MARRIED_FROM_AGE ? 'married' : 'unmarried';
};

/** The candidate + settings, in the shape the fill code reads */
export function wafidData(c, s, submit = false) {
  return {
    submit, // press Wafid's "Save and continue" after filling (Wafid then shows the payment page)
    country: s.country,
    city: s.city,
    traveledCountry: s.traveledCountry,
    nationality: countryOf(s.country)?.[3][0] || '',
    // Not in the passport: "." (Wafid needs both)
    firstName: c.firstName || '.',
    lastName: c.lastName || '.',
    dob: c.dateOfBirth,
    gender: c.gender,
    marital: c.maritalStatus,
    passport: c.passportNumber,
    issueDate: c.passportIssueDate,
    issuePlace: c.passportIssuePlace,
    expiryDate: c.passportExpiryDate,
    nationalId: c.nationalId,
    email: s.email,
    phone: s.phone,
    visaType: c.visaType || VISA_WORK,
    profession: c.profession || professionFor(c.gender),
  };
}

/** What the bookmark reads from the clipboard */
export const wafidPayload = (c, s, submit) => PAYLOAD_TAG + JSON.stringify(wafidData(c, s, submit));

/** Wafid's booking page with the candidate after # (the extension fills from it; it is not sent to Wafid) */
// src: this MediDesk site, where the extension loads the newest fill code from (if the site is on its list)
// job: saving in the background through the extension (the fill code reports back under this id)
export const wafidLink = (c, s, submit, job) =>
  WAFID_URL + HASH_TAG + toHash({ ...wafidData(c, s, submit), src: window.location.origin, ...(job ? { job } : {}) });

/** The extension's version, if it is installed (it marks MediDesk's pages); background saving needs 1.4 or later */
export const wafidExtVersion = () => (typeof document === 'undefined' ? '' : document.documentElement.getAttribute('data-md-wafid-ext') || '');
export const WAFID_EXT_VERSION = '1.6.3';
// Older than this must be updated before Wafid booking works (mandatory update)
export const WAFID_EXT_MIN = '1.6.3';
// The YouTube tutorial: setting up the extension
export const WAFID_SETUP_VIDEO = 'yYJ0hMrwGzE';
const atLeast = (v, min) => {
  const a = String(v).split('.').map(Number);
  const b = String(min).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return true;
};
/** The extension is installed but older than WAFID_EXT_MIN: it must be updated */
export const wafidExtOutdated = () => !!wafidExtVersion() && !atLeast(wafidExtVersion(), WAFID_EXT_MIN);
/** Installed and new enough */
export const wafidExtReady = () => !!wafidExtVersion() && atLeast(wafidExtVersion(), WAFID_EXT_MIN);
export const canSaveInBackground = () => {
  const [a, b] = wafidExtVersion().split('.').map(Number);
  return a > 1 || (a === 1 && b >= 4);
};

/**
 * Asks the extension (v1.5+) to open Wafid's booking page ahead of time, in a minimized window: Wafid takes
 * about 7 s to send it, so "Create Pay Link" is that much quicker. Asking again while one is ready does nothing.
 */
export function warmWafid() {
  const [a, b] = wafidExtVersion().split('.').map(Number);
  if (a > 1 || (a === 1 && b >= 5)) window.postMessage({ mdWafidWarm: { url: WAFID_URL } }, location.origin);
}

/**
 * Asks the extension to save the candidate on Wafid in a minimized window. Resolves with
 * { ok: true, link } (the booking's payment page) or { ok: false, msg }.
 */
export function saveOnWafidInBackground(url, job) {
  return new Promise((resolve) => {
    let started = false;
    const done = (r) => {
      clearTimeout(noStart);
      clearTimeout(noEnd);
      window.removeEventListener('message', onMsg);
      resolve(r);
    };
    const onMsg = (e) => {
      const m = e.source === window && e.data && e.data.mdWafidDone;
      if (!m || m.job !== job) return;
      if (m.type === 'started') started = true;
      else done({ ok: !!m.ok, link: m.link || '', msg: m.msg || '', center: String(m.center || ''), paid: !!m.paid });
    };
    const noStart = setTimeout(() => {
      if (!started) done({ ok: false, msg: 'The extension did not answer. Press reload on it in chrome://extensions, then try again.' });
    }, 10000);
    const noEnd = setTimeout(() => done({ ok: false, msg: 'Wafid did not answer in time. Try again.' }), 150000);
    window.addEventListener('message', onMsg);
    window.postMessage({ mdWafidJob: { job, url } }, window.location.origin);
  });
}

/** The extension can read a pay link's medical center (1.6 or later) */
export const canReadCenter = () => {
  const [a, b] = wafidExtVersion().split('.').map(Number);
  return a > 1 || (a === 1 && b >= 6);
};

/**
 * Opens a pay link in a minimized window (through the extension) and reads the medical
 * center Wafid gave the booking (an open link shows it; a paid one, its slip). Nothing is pressed or sent. Resolves with { ok, center, paid } (paid: Wafid showed the slip) or { ok: false, msg }.
 */
export function readCenterInBackground(payLink, job) {
  const url = String(payLink).split('#')[0] + HASH_TAG + toHash({ read: 1, job, link: String(payLink).split('#')[0], src: window.location.origin });
  return saveOnWafidInBackground(url, job);
}

// The bookmark loads the newest fill code from the MediDesk site it was dragged from (public/wafid-fill-bm.js),
// so it never needs dragging again; if that site cannot be reached in 5 s (or is not https, e.g. localhost),
// it runs the copy inside it. Running twice is harmless: the first run takes the details out of the link.
const ORIGIN = typeof window === 'undefined' ? '' : window.location.origin;
export const WAFID_BOOKMARKLET =
  'javascript:' +
  encodeURIComponent(
    `(function(){var own=function(){(${FILL_SOURCE.replace(/\n/g, '')})(false);};if('${ORIGIN}'.indexOf('https://')!==0)return own();var s=document.createElement('script');s.src='${ORIGIN}/wafid-fill-bm.js?t='+Date.now();s.onerror=own;document.body.appendChild(s);setTimeout(function(){if(!s._ok)own();},5000);s.onload=function(){s._ok=1;};})()`
  );

/** The Chrome extension (made by scripts/build-wafid-extension.mjs) */
export const WAFID_EXTENSION_ZIP = '/medidesk-wafid-extension.zip';

/*
 * "Fill on Wafid" tabs: the person presses Save on Wafid themselves. Each such tab gets a job id (f…) kept
 * here with the booking's passport; when the tab reaches its pay page the extension (1.6+) hands the link to
 * MediDesk's open pages (mdWafidDone, type 'fill'), and useWafidFillLinks saves it in the booking list.
 * Only jobs made on this computer count: what the passport is comes from here, never from Wafid's page.
 */
const FILL_JOBS = 'medidesk_wafid_fill_jobs';
const FILL_JOB_LIFE = 3 * 60 * 60 * 1000; // a form left open longer than this is not waited for

const readFillJobs = () => {
  try {
    const all = JSON.parse(localStorage.getItem(FILL_JOBS) || '{}');
    const fresh = {};
    for (const [k, v] of Object.entries(all)) if (v && Date.now() - v.at < FILL_JOB_LIFE) fresh[k] = v;
    return fresh;
  } catch {
    return {};
  }
};
const writeFillJobs = (jobs) => {
  try {
    localStorage.setItem(FILL_JOBS, JSON.stringify(jobs));
  } catch {
    /* ignore */
  }
};

/** A new "Fill on Wafid" job for this booking: { passport, name, linkedFor } → its id (pass it to wafidLink) */
export function newFillJob(info) {
  const job = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  writeFillJobs({ ...readFillJobs(), [job]: { ...info, at: Date.now() } });
  return job;
}

/** Takes a fill job out (once: a second MediDesk tab finds it gone) → its info, or null */
export function takeFillJob(job) {
  const jobs = readFillJobs();
  const info = jobs[job] || null;
  if (info) {
    delete jobs[job];
    writeFillJobs(jobs);
  }
  return info;
}

/** Fired on window when a "Fill on Wafid" pay link was saved: detail { passport, link, center } */
export const FILL_LINK_EVENT = 'medidesk:wafid-fill-link';

/*
 * Coins taken for "Fill on Wafid" (kind fill, id = its job) and "Create Pay Link" (kind link) that may still come
 * back: kept here until the form is filled / the link comes. useWafidFillLinks gives back what did not work out,
 * also after MediDesk was closed and opened again (the server gives back only within 15 minutes, and only once).
 */
const CHARGES = 'medidesk_wafid_charges';
export const CHARGE_WAIT = 3 * 60 * 1000; // no word from the extension in this time: it did not work
const readCharges = () => {
  try {
    const all = JSON.parse(localStorage.getItem(CHARGES) || '{}');
    return Object.fromEntries(Object.entries(all).filter(([, v]) => v && Date.now() - v.at < 15 * 60 * 1000));
  } catch {
    return {};
  }
};
const writeCharges = (all) => {
  try {
    localStorage.setItem(CHARGES, JSON.stringify(all));
  } catch {
    /* ignore */
  }
};
/** A coin was taken: { kind: 'fill' | 'link', passport } under this id */
export function addCharge(id, info) {
  writeCharges({ ...readCharges(), [id]: { ...info, at: Date.now() } });
}
/** Takes one out (once: another MediDesk tab then finds it gone) → its info, or null */
export function takeCharge(id) {
  const all = readCharges();
  const info = all[id] || null;
  if (info) {
    delete all[id];
    writeCharges(all);
  }
  return info;
}
/** The ids waited for longer than CHARGE_WAIT */
export const overdueCharges = () =>
  Object.entries(readCharges())
    .filter(([, v]) => Date.now() - v.at > CHARGE_WAIT)
    .map(([id]) => id);
