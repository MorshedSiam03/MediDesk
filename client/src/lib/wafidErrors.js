// "Create Pay Link" did not work: what Wafid (or the extension) said, explained in Bangla, with what to do.
// The original message is kept word for word as well (Wafid's own words, in English).

const RULES = [
  {
    test: /HTTP 403|access denied|refused the request/i,
    title: 'Wafid অনুরোধটি আটকে দিয়েছে (HTTP 403)',
    reason: 'Wafid-এর সার্ভার এই কম্পিউটার/ইন্টারনেট থেকে আসা বুকিং গ্রহণ করেনি। সাধারণত অল্প সময়ে অনেকবার চেষ্টা করলে, বা VPN/প্রক্সি চালু থাকলে এমন হয়।',
    fix: ['VPN বা প্রক্সি চালু থাকলে বন্ধ করুন।', '১০–১৫ মিনিট অপেক্ষা করে আবার চেষ্টা করুন।', 'তবুও না হলে ব্রাউজারে wafid.com খুলে দেখুন সাইটটি খুলছে কিনা।'],
  },
  {
    test: /HTTP 429|too many requests/i,
    title: 'অল্প সময়ে অনেকবার চেষ্টা করা হয়েছে (HTTP 429)',
    reason: 'Wafid একই জায়গা থেকে খুব ঘন ঘন অনুরোধ এলে কিছুক্ষণের জন্য থামিয়ে দেয়।',
    fix: ['কয়েক মিনিট অপেক্ষা করুন।', 'তারপর আবার “Create Pay Link” চাপুন।'],
  },
  {
    test: /server had an error|HTTP 5\d\d/i,
    title: 'Wafid-এর সার্ভারে সমস্যা',
    reason: 'Wafid-এর নিজের সার্ভারে ত্রুটি হয়েছে। এটি MediDesk বা আপনার তথ্যের সমস্যা নয়।',
    fix: ['কিছুক্ষণ পর আবার “Create Pay Link” চাপুন।', 'বারবার হলে Wafid-এর সাইট ঠিক হওয়া পর্যন্ত অপেক্ষা করুন।'],
  },
  {
    test: /opened another page/i,
    title: 'Wafid বুকিং ফর্মের বদলে অন্য একটি পেজ খুলেছে',
    reason: 'সেভ করার পর Wafid বুকিং ফর্মে ফেরেনি, অন্য পেজে নিয়ে গেছে (যেমন লগইন, রক্ষণাবেক্ষণ বা ব্লক পেজ)। পেজের নাম নিচে Wafid-এর বার্তায় আছে।',
    fix: ['ব্রাউজারে wafid.com/en/book-appointment/ খুলে দেখুন কী দেখাচ্ছে।', 'সাইট ঠিকমতো খুললে আবার “Create Pay Link” চাপুন।'],
  },
  {
    test: /already started|complete the booking/i,
    title: 'এই পাসপোর্টে Wafid-এ আগে থেকেই একটি বুকিং চলছে',
    reason: 'এই পাসপোর্ট নম্বর দিয়ে আগে একটি অ্যাপয়েন্টমেন্ট শুরু করা হয়েছিল, যার পেমেন্ট এখনো হয়নি। সেটি শেষ না হওয়া পর্যন্ত Wafid নতুন বুকিং নেয় না।',
    fix: [
      'আগের বুকিংয়ের পেমেন্ট লিংক থাকলে সেটি দিয়ে পেমেন্ট শেষ করুন।',
      'অথবা কিছুক্ষণ অপেক্ষা করে আবার “Create Pay Link” চাপুন।',
    ],
  },
  {
    test: /security check.*did not load/i,
    title: 'Wafid-এর নিরাপত্তা যাচাই (reCAPTCHA) লোড হয়নি',
    reason: 'Wafid-এর পেজে Google reCAPTCHA সময়মতো চালু হয়নি, তাই MediDesk সেভ চাপেনি। সাধারণত ধীর ইন্টারনেটে এমন হয়।',
    fix: ['ইন্টারনেট সংযোগ দেখে আবার “Create Pay Link” চাপুন।', 'তবুও না হলে “Fill on Wafid” চেপে Wafid-এর পেজে নিজে “Save and continue” চাপুন।'],
  },
  {
    test: /re-?captcha|captcha|security check/i,
    title: 'Wafid-এর নিরাপত্তা যাচাই (reCAPTCHA) পার হয়নি',
    reason: 'Wafid প্রতিটি বুকিংয়ে Google reCAPTCHA দিয়ে যাচাই করে, মানুষ বুকিং করছে কিনা। MediDesk পেছনে (ছোট করা উইন্ডোতে) সেভ করায় Google এবার যাচাইটি মেনে নেয়নি। MediDesk নিজে ৩ বার চেষ্টা করেছে, তবুও হয়নি। আপনার দেওয়া তথ্যে কোনো ভুল নেই।',
    fix: [
      '“Fill on Wafid” চাপুন — Wafid-এর পেজ সব তথ্য ভরা অবস্থায় খুলবে।',
      'সেখানে নিজে “Save and continue” চাপুন — পেমেন্ট লিংক তৈরি হবে।',
      'অথবা ১–২ মিনিট পর আবার “Create Pay Link” চাপুন।',
    ],
  },
  {
    test: /came back empty/i,
    title: 'Wafid কিছু ঘর গ্রহণ না করে খালি ফেরত দিয়েছে',
    reason: 'Wafid ফর্মটি ফেরত দিয়েছে, কিন্তু নিচে Wafid-এর বার্তায় লেখা ঘরগুলো খালি করে দিয়েছে — অর্থাৎ ওই তথ্যগুলো Wafid গ্রহণ করেনি (ভুল ফরম্যাট বা অগ্রহণযোগ্য মান)।',
    fix: ['বার্তায় লেখা ঘরগুলো পাসপোর্টের সাথে মিলিয়ে MediDesk-এ ঠিক করুন।', 'তারিখগুলো DD/MM/YYYY আকারে আছে কিনা দেখুন।', 'তারপর আবার “Create Pay Link” চাপুন।'],
  },
  {
    test: /returned an empty form/i,
    title: 'Wafid তথ্য রাখেনি, খালি ফর্ম ফেরত দিয়েছে',
    reason: 'সেভ চাপার পর Wafid কোনো কারণ না জানিয়ে একটি নতুন খালি ফর্ম দিয়েছে। সাধারণত এর কারণ: এই পাসপোর্ট দিয়ে আগে থেকে একটি বুকিং চলছে, অথবা Wafid-এর সেশন/নিরাপত্তা যাচাইয়ের মেয়াদ শেষ হয়ে গেছে।',
    fix: [
      '১–২ মিনিট পর আবার “Create Pay Link” চাপুন (নতুন সেশনে চেষ্টা হবে)।',
      'আবারও একই হলে “Fill on Wafid” চেপে Wafid-এর পেজে নিজে “Save and continue” চাপুন — Wafid সেখানে কী বলে দেখুন।',
      'আগে এই পাসপোর্টে বুকিং শুরু করা থাকলে সেটির পেমেন্ট শেষ করুন।',
    ],
  },
  {
    test: /details as sent and no message/i,
    title: 'Wafid ফর্ম ফেরত দিয়েছে, কিন্তু কোনো ভুল চিহ্নিত করেনি',
    reason: 'Wafid সব তথ্য রেখে ফর্মটি আবার দেখিয়েছে, কিন্তু কোনো ঘর লাল করেনি বা বার্তা দেয়নি। সাধারণত Wafid-এর নিরাপত্তা যাচাই (reCAPTCHA) বা সাময়িক কোনো সমস্যার কারণে এমন হয়।',
    fix: ['১–২ মিনিট পর আবার “Create Pay Link” চাপুন।', 'বারবার হলে “Fill on Wafid” চেপে Wafid-এর পেজে নিজে “Save and continue” চাপুন।'],
  },
  {
    test: /passport.*(exist|already|registered|used|duplicate)|(exist|already|duplicate).*passport/i,
    title: 'এই পাসপোর্ট নম্বর Wafid-এ আগে থেকেই আছে',
    reason: 'এই পাসপোর্ট নম্বর দিয়ে Wafid-এ আগেই একটি অ্যাপয়েন্টমেন্ট করা আছে।',
    fix: ['পাসপোর্ট নম্বরটি পাসপোর্টের সাথে মিলিয়ে দেখুন।', 'নম্বর ঠিক হলে আগের অ্যাপয়েন্টমেন্টটি Wafid-এ খুঁজে দেখুন।'],
  },
  {
    test: /expir/i,
    title: 'পাসপোর্টের মেয়াদের তারিখে সমস্যা',
    reason: 'Wafid পাসপোর্টের মেয়াদ শেষের তারিখ গ্রহণ করেনি। মেয়াদ শেষ বা খুব কম থাকলে Wafid বুকিং নেয় না।',
    fix: ['“Passport expiry date” পাসপোর্টের সাথে মিলিয়ে ঠিক করুন।', 'তারপর আবার “Create Pay Link” চাপুন।'],
  },
  {
    test: /issue date|issued/i,
    title: 'পাসপোর্ট ইস্যুর তারিখে সমস্যা',
    reason: 'Wafid পাসপোর্ট ইস্যুর তারিখ গ্রহণ করেনি।',
    fix: ['“Passport issue date” পাসপোর্টের সাথে মিলিয়ে ঠিক করুন।', 'তারপর আবার “Create Pay Link” চাপুন।'],
  },
  {
    test: /date of birth|\bdob\b|\bage\b/i,
    title: 'জন্ম তারিখে সমস্যা',
    reason: 'Wafid জন্ম তারিখ গ্রহণ করেনি (ভুল তারিখ, বা বয়স Wafid-এর নিয়মের বাইরে)।',
    fix: ['“Date of birth” পাসপোর্টের সাথে মিলিয়ে ঠিক করুন।', 'তারপর আবার “Create Pay Link” চাপুন।'],
  },
  {
    test: /phone|mobile/i,
    title: 'ফোন নম্বরে সমস্যা',
    reason: 'Wafid ফোন নম্বরটি গ্রহণ করেনি।',
    fix: ['উপরে “Settings” খুলে ফোন নম্বর ঠিক করুন (যেমন +8801XXXXXXXXX)।', 'তারপর আবার “Create Pay Link” চাপুন।'],
  },
  {
    test: /e-?mail/i,
    title: 'ইমেইলে সমস্যা',
    reason: 'Wafid ইমেইল ঠিকানাটি গ্রহণ করেনি।',
    fix: ['উপরে “Settings” খুলে ইমেইল ঠিক করুন।', 'তারপর আবার “Create Pay Link” চাপুন।'],
  },
  {
    test: /national id|\bnid\b/i,
    title: 'জাতীয় পরিচয়পত্র (NID) নম্বরে সমস্যা',
    reason: 'Wafid NID নম্বরটি গ্রহণ করেনি।',
    fix: ['“National ID” পাসপোর্টের “Personal No.”-এর সাথে মিলিয়ে ঠিক করুন।', 'তারপর আবার “Create Pay Link” চাপুন।'],
  },
  {
    test: /not saved: wafid needs|is not right|required|this field|invalid|not valid/i,
    title: 'Wafid ফর্মের কিছু ঘর ভুল বা খালি বলছে',
    reason: 'Wafid ফর্মের এক বা একাধিক ঘর গ্রহণ করেনি। কোন ঘর, তা নিচে Wafid-এর বার্তায় লেখা আছে।',
    fix: ['Wafid-এর বার্তায় যে ঘরের নাম আছে, MediDesk-এ সেটি পাসপোর্টের সাথে মিলিয়ে ঠিক করুন।', 'তারপর আবার “Create Pay Link” চাপুন।'],
  },
  {
    test: /window was closed|medidesk was closed/i,
    title: 'Wafid-এর উইন্ডো বন্ধ হয়ে গেছে',
    reason: 'লিংক তৈরির সময় পেছনে খোলা Wafid উইন্ডো বা MediDesk-এর পেজ বন্ধ করা হয়েছে।',
    fix: ['লিংক না আসা পর্যন্ত টাস্কবারের ছোট করা Wafid উইন্ডো এবং এই পেজ খোলা রাখুন।', 'আবার “Create Pay Link” চাপুন।'],
  },
  {
    test: /extension|does not see/i,
    title: 'MediDesk Wafid এক্সটেনশন কাজ করছে না',
    reason: 'এই পেজ এক্সটেনশনটি খুঁজে পাচ্ছে না, অথবা এক্সটেনশনটি পুরনো।',
    fix: [
      'উপরে “Extension setup” খুলে নতুন এক্সটেনশন নামিয়ে ফোল্ডারের ফাইল বদলান।',
      'chrome://extensions-এ গিয়ে এক্সটেনশনে reload চাপুন।',
      'এই পেজ রিফ্রেশ (F5) করে আবার চেষ্টা করুন।',
    ],
  },
  {
    test: /did not show|not answer|in time|2 minutes|timeout|timed out/i,
    title: 'Wafid সময়মতো সাড়া দেয়নি',
    reason: 'Wafid-এর সাইট এখন ধীর বা সাময়িকভাবে বন্ধ, অথবা ইন্টারনেট সংযোগে সমস্যা।',
    fix: ['ইন্টারনেট সংযোগ ঠিক আছে কিনা দেখুন।', 'কয়েক মিনিট পর আবার “Create Pay Link” চাপুন।'],
  },
  {
    test: /network|failed to fetch|internet/i,
    title: 'সংযোগে সমস্যা',
    reason: 'MediDesk সার্ভার বা ইন্টারনেটের সাথে সংযোগ হয়নি।',
    fix: ['ইন্টারনেট সংযোগ দেখুন।', 'আবার চেষ্টা করুন।'],
  },
];

const FALLBACK = {
  title: 'Wafid পেমেন্ট লিংক তৈরি করেনি',
  reason: 'Wafid বুকিংটি সেভ করেনি, কিন্তু পেজে স্পষ্ট কোনো কারণ দেখায়নি।',
  fix: [
    '“Fill on Wafid” চাপুন — Wafid-এর পেজে ফর্ম পূরণ হবে; সেখানে কোন ঘর লাল দেখাচ্ছে দেখুন।',
    'সেটি MediDesk-এ ঠিক করে আবার “Create Pay Link” চাপুন, অথবা Wafid-এর পেজেই “Save and continue” চাপুন।',
  ],
};

/** message -> { title, reason, fix: [steps], original } (all in Bangla except the original) */
export function explainWafidError(message) {
  const original = String(message || '').trim();
  const rule = RULES.find((r) => r.test.test(original)) || FALLBACK;
  return { title: rule.title, reason: rule.reason, fix: rule.fix, original };
}
