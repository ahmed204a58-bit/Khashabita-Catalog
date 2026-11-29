import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { getFirestore, collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";



const firebaseConfig = {
  apiKey: "AIzaSyAsP8H7ervpQjGR8Qdh6GDYS_DRI_63iVY",
  authDomain: "khashabita-catalog.firebaseapp.com",
  projectId: "khashabita-catalog",
  storageBucket: "khashabita-catalog.firebasestorage.app",
  messagingSenderId: "511523446069",
  appId: "1:511523446069:web:9cc601e4c6f6dd9a2ac07c",
  measurementId: "G-6Y64SKT5RT"
};
const ADMIN_EMAIL = "ahmed204a58@gmail.com";
const CLOUDINARY_CLOUD_NAME = "hbbdio2h";
const CLOUDINARY_UPLOAD_PRESET = "khashabita_products";
const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const provider = new GoogleAuthProvider();
const $ = id => document.getElementById(id);
const THEME_STORAGE_KEY = "khashabita-theme";
function applySiteTheme(theme, save = false) {
 const selected = theme === "dark" ? "dark" : "light";
 document.documentElement.dataset.theme = selected;
 document.documentElement.style.colorScheme = selected;
 const button = $("themeToggle");
 if (button) {
  button.textContent = selected === "dark" ? "☀" : "☾";
  button.setAttribute("aria-pressed", String(selected === "dark"));
  button.setAttribute("aria-label", selected === "dark" ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الداكن");
  button.title = selected === "dark" ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن";
 }
 const themeMeta = document.querySelector('meta[name="theme-color"]');
 if (themeMeta) themeMeta.setAttribute("content", selected === "dark" ? "#0b1422" : "#082e70");
 if (save) {
  try { localStorage.setItem(THEME_STORAGE_KEY, selected); }
  catch (err) { console.warn("Could not save theme preference:", err); }
 }
}
let savedSiteTheme = "light";
try { savedSiteTheme = localStorage.getItem(THEME_STORAGE_KEY) || "light"; }
catch (err) { console.warn("Could not read theme preference:", err); }
applySiteTheme(savedSiteTheme);
$("themeToggle")?.addEventListener("click", () => {
 const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
 applySiteTheme(nextTheme, true);
});

// ===== مواسم خشابيتا =====
// تُحفظ إعدادات الموسم في مستند خاص داخل products بدون createdAt؛ لذلك لا يظهر كمنتج في الكتالوج.
const SEASON_SETTINGS_REF = doc(db, "products", "kh_season_settings_v1");
const SEASON_OPTIONS = {
  "christmas": { name: "الكريسماس", symbol: "❄", eyebrow: "خشابيتا دخلت مود الشتاء", title: "الكريسماس نوّر ورشتنا!", subtitle: "سانتا والهدايا والبهجة.. مستنيينكم تحت التلج", colors: ["#082844", "#167c72", "#dff5ff"] },
  "new-year": { name: "رأس السنة", symbol: "❄", eyebrow: "بداية جديدة من قلب خشابيتا", title: "سنة جديدة.. وحكايات نجاح أكتر!", subtitle: "من خشابيتا ليكم: سنة مليانة إبداع وفرحة", colors: ["#061c50", "#0c5b9b", "#dceeff"] },
  "valentines": { name: "عيد الحب", symbol: "♥", eyebrow: "كل هدية وراها حكاية", title: "خلّي الحب يتشاف في هدية!", subtitle: "تفاصيل صغيرة.. بتقول كلام كبير للي بتحبهم", colors: ["#5c1534", "#c02d67", "#ffe0ed"] },
  "mothers-day": { name: "عيد الأم", symbol: "❀", eyebrow: "لأغلى قلب في الدنيا", title: "أمك تستاهل هدية متتنسيش!", subtitle: "اختارلها حاجة معمولة بحب وتفضل ذكرى حلوة", colors: ["#65365e", "#b36d9b", "#f8e4f1"] },
  "ramadan": { name: "رمضان", symbol: "☾", eyebrow: "ليالي خشابيتا منوّرة بيكم", title: "رمضان جانا.. والفرحة لمّتـنا!", subtitle: "فوانيس ومدفع ولمة حلوة.. كل سنة وأنتم طيبين", colors: ["#071d3d", "#087b83", "#d8f3ec"] },
  "eid-fitr": { name: "عيد الفطر", symbol: "✧", eyebrow: "العيد أحلى مع خشابيتا", title: "جهّزوا فرحة العيد!", subtitle: "هدايا تفرّح حبايبكم وتخلّي للعيد حكاية", colors: ["#073d63", "#159c9a", "#e0f8ee"] },
  "eid-adha": { name: "عيد الأضحى", symbol: "۞", eyebrow: "فرحة العيد بتجمعنا", title: "عيدكم فرحة ولمة وخير!", subtitle: "اختاروا هدايا العيد من خشابيتا", colors: ["#123e42", "#258276", "#e2f3e9"] }
};
let seasonMode = "auto";
let seasonPreviewMode = null;
let unsubscribeSeasonSettings = null;

function getCairoCalendarParts(date, locale, options) {
  const formatter = new Intl.DateTimeFormat(locale, { ...options, timeZone: "Africa/Cairo" });
  return Object.fromEntries(formatter.formatToParts(date).filter(part => part.type !== "literal").map(part => [part.type, Number(part.value) || part.value]));
}

function getAutomaticSeason() {
  const now = new Date();
  const gregorian = getCairoCalendarParts(now, "en-GB", { year: "numeric", month: "numeric", day: "numeric" });
  const month = gregorian.month, day = gregorian.day;

  // المناسبات ذات التاريخ الميلادي الثابت في مصر.
  if (month === 12 && day >= 20 && day <= 26) return "christmas";
  if ((month === 12 && day >= 27) || (month === 1 && day <= 4)) return "new-year";
  if (month === 2 && day >= 12 && day <= 16) return "valentines";
  if (month === 3 && day >= 19 && day <= 23) return "mothers-day";

  // رمضان والعيدان حسب التقويم الهجري أم القرى على توقيت القاهرة.
  try {
    let hijri;
    try {
      hijri = getCairoCalendarParts(now, "en-u-ca-islamic-umalqura-nu-latn", { year: "numeric", month: "numeric", day: "numeric" });
    } catch (_) {
      hijri = getCairoCalendarParts(now, "en-u-ca-islamic-nu-latn", { year: "numeric", month: "numeric", day: "numeric" });
    }
    if (hijri.month === 9) return "ramadan";
    if (hijri.month === 10 && hijri.day >= 1 && hijri.day <= 4) return "eid-fitr";
    if (hijri.month === 12 && hijri.day >= 9 && hijri.day <= 13) return "eid-adha";
  } catch (err) {
    console.warn("Hijri calendar is not available; fixed-date seasons remain active.", err);
  }
  return null;
}

function buildSeasonSnow() {
  return Array.from({ length: 42 }, (_, index) => {
    const left = (index * 37) % 100;
    const delay = -((index * 7) % 23);
    const duration = 12 + (index % 12);
    const size = 7 + (index % 11);
    const drift = (index % 2 ? 1 : -1) * (8 + (index % 17));
    return `<i style="--snow-left:${left}%;--snow-delay:${delay}s;--snow-duration:${duration}s;--snow-size:${size}px;--snow-drift:${drift}px">❄</i>`;
  }).join("");
}

function buildSeasonLights() {
  return Array.from({ length: 17 }, (_, index) => {
    const top = index % 2 ? "40px" : "29px";
    const left = (index * 100 / 18).toFixed(1) + "%";
    return `<i style="--light-x:${left};--light-top:${top};--light-delay:${(index % 7) * -0.35}s"></i>`;
  }).join("");
}

function buildSeasonBranches() {
  const branch = `<svg viewBox="0 0 300 150" aria-hidden="true">
    <path d="M-12 16Q65 35 110 75T292 139M35 28Q46 54 67 65M68 47Q85 66 94 83M112 69Q130 90 142 108M160 93Q179 110 189 128M204 112Q221 126 235 139" fill="none" stroke="#d8f7f4" stroke-width="3.5" stroke-linecap="round"/>
    <g fill="#a9e2d9" fill-opacity=".8" stroke="#e7fffb" stroke-width="1.2">
      <ellipse cx="43" cy="42" rx="8" ry="17" transform="rotate(-38 43 42)"/>
      <ellipse cx="61" cy="54" rx="7" ry="15" transform="rotate(42 61 54)"/>
      <ellipse cx="83" cy="65" rx="8" ry="16" transform="rotate(-38 83 65)"/>
      <ellipse cx="105" cy="83" rx="7" ry="15" transform="rotate(42 105 83)"/>
      <ellipse cx="132" cy="94" rx="8" ry="16" transform="rotate(-38 132 94)"/>
      <ellipse cx="157" cy="112" rx="7" ry="15" transform="rotate(42 157 112)"/>
      <ellipse cx="183" cy="121" rx="8" ry="16" transform="rotate(-38 183 121)"/>
    </g>
  </svg>`;
  return `<div class="season-vine season-vine-left">${branch}</div><div class="season-vine season-vine-right">${branch}</div>`;
}

const SEASON_LANTERN_SVG = `<svg viewBox="0 0 76 132" role="presentation" focusable="false">
  <path d="M38 1v14M27 15h22l-3 9H30z" fill="#c9ecff" stroke="#f3fcff" stroke-width="2"/>
  <path d="M29 24h18l8 17v39L38 103 21 80V41z" fill="#0b6880" fill-opacity=".9" stroke="#e2f7ff" stroke-width="2.5"/>
  <path d="M30 34h16M24 47h28M23 75h30M29 88h18" stroke="#b9efff" stroke-width="2" fill="none"/>
  <path d="M38 35v53M27 47l22 28M49 47 27 75" stroke="#dff8ff" stroke-width="1.6" fill="none"/>
  <path d="M21 42h34M21 80h34M38 103v12m-7 0h14l-7 12z" fill="none" stroke="#e2f7ff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

function buildHangingLanterns(className = "") {
  return `<div class="season-hanging-lanterns ${className}">
    <div class="season-lantern" style="--lantern-x:12%;--lantern-size:78px;--lantern-delay:-1s">${SEASON_LANTERN_SVG}</div>
    <div class="season-lantern" style="--lantern-x:34%;--lantern-size:58px;--lantern-delay:-2.8s">${SEASON_LANTERN_SVG}</div>
    <div class="season-lantern season-lantern-center" style="--lantern-x:66%;--lantern-size:66px;--lantern-delay:-.7s">${SEASON_LANTERN_SVG}</div>
    <div class="season-lantern" style="--lantern-x:88%;--lantern-size:82px;--lantern-delay:-3.4s">${SEASON_LANTERN_SVG}</div>
  </div>`;
}

function buildSeasonBannerOrnaments(seasonKey) {
  const lights = `<div class="season-light-garland"><span class="season-light-wire"></span>${buildSeasonLights()}</div>`;
  const pine = `<div class="season-evergreen season-evergreen-left"><svg viewBox="0 0 300 150"><path d="M-10 120Q65 75 145 35T310 5M20 108l-9-28 26 15m-7-19-4-28 23 23m-1-11 8-28 10 31m8-14 17-28 1 34m16-19 23-21-9 37m-1-13 29-15-16 35m18-13 31-6-24 27" fill="none" stroke="#d9f3ff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg></div><div class="season-evergreen season-evergreen-right"><svg viewBox="0 0 300 150"><path d="M-10 120Q65 75 145 35T310 5M20 108l-9-28 26 15m-7-19-4-28 23 23m-1-11 8-28 10 31m8-14 17-28 1 34m16-19 23-21-9 37m-1-13 29-15-16 35m18-13 31-6-24 27" fill="none" stroke="#d9f3ff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`;

  if (seasonKey === "christmas") {
    return `${pine}${lights}<div class="season-banner-ornaments">❄ ✦ ❄ ✧ ❄</div>`;
  }
  if (seasonKey === "new-year") {
    return `${lights}<div class="season-banner-ornaments">❄ ❅ ❄ ❅ ❄ ❅</div>`;
  }
  if (seasonKey === "ramadan") {
    return `${lights}${buildSeasonBranches()}${buildHangingLanterns("ramadan-lanterns")}<div class="season-crescent">☾</div><div class="season-star-field">✦　✧　·　✦　·　✧　✦</div>`;
  }
  if (seasonKey === "eid-fitr") {
    return `${lights}${buildSeasonBranches()}${buildHangingLanterns("eid-lanterns")}<div class="season-crescent">☾</div><div class="season-star-field">✧　✦　✧　✦　✧</div>`;
  }
  if (seasonKey === "eid-adha") {
    return `${lights}${buildSeasonBranches()}${buildHangingLanterns("eid-lanterns")}<div class="season-geometric-stars">✧　✦　◇　✦　✧</div><div class="season-side-ornament season-side-ornament-left">۞</div><div class="season-side-ornament season-side-ornament-right">۞</div>`;
  }
  if (seasonKey === "valentines") {
    return `<div class="season-heart-garland">♡　♥　♡　♥　♡　♥　♡</div><div class="season-floral-vine season-floral-left">♡　♥　♡　♥</div><div class="season-floral-vine season-floral-right">♥　♡　♥　♡</div>`;
  }
  if (seasonKey === "mothers-day") {
    return `<div class="season-floral-vine season-floral-left">❀　✿　❀　✿　❀</div><div class="season-floral-vine season-floral-right">✿　❀　✿　❀　✿</div>`;
  }
  return "";
}

function buildSeasonFallingSymbols(seasonKey) {
  const symbolsBySeason = {
    christmas: ["❄", "❅", "✧"],
    "new-year": ["❄", "❅", "❆", "·"],
    ramadan: ["✦", "✧", "☾", "·"],
    "eid-fitr": ["✧", "✦", "◇", "·"],
    "eid-adha": ["۞", "✧", "✦", "◇"],
    valentines: ["♥", "♡", "❤"],
    "mothers-day": ["❀", "✿", "❁", "✽"]
  };
  const symbols = symbolsBySeason[seasonKey] || ["✦"];
  const count = seasonKey === "christmas" ? 58 : 34;
  return Array.from({ length: count }, (_, index) => {
    const left = (index * 37 + (index % 5) * 11) % 100;
    const delay = -((index * 7) % 28);
    const duration = 10 + (index % 13);
    const size = 10 + (index % 15);
    const drift = (index % 2 ? 1 : -1) * (12 + (index % 25));
    const symbol = symbols[index % symbols.length];
    return `<i style="--fall-left:${left}%;--fall-delay:${delay}s;--fall-duration:${duration}s;--fall-size:${size}px;--fall-drift:${drift}px">${symbol}</i>`;
  }).join("");
}

function buildSnowmanSocialSVG() {
  return `<svg viewBox="0 0 140 165" role="presentation">
    <ellipse cx="70" cy="157" rx="49" ry="7" fill="#7aaec7" opacity=".25"/>
    <circle cx="70" cy="111" r="42" fill="#f7fdff" stroke="#b6d9ed" stroke-width="3"/>
    <circle cx="70" cy="51" r="30" fill="#fff" stroke="#c3e2f2" stroke-width="3"/>
    <path d="M70 18v-9m-28 10h56l-8-12H49Z" fill="#123d63" stroke="#e7f7ff" stroke-width="2"/>
    <path d="M69 52l24 6-24 8Z" fill="#f49a36" stroke="#ffcf83" stroke-width="1.5"/>
    <circle cx="59" cy="43" r="3.8" fill="#173b56"/><circle cx="81" cy="43" r="3.8" fill="#173b56"/>
    <path d="M57 70q13 9 26 0" fill="none" stroke="#547c91" stroke-width="3" stroke-linecap="round"/>
    <path d="M42 83q27 14 56 0l-4 17q-26 13-48 0Z" fill="#e63e5b"/>
    <path d="M91 94l17 26-11 5-16-26Z" fill="#e63e5b" stroke="#fff" stroke-width="2"/>
    <g fill="#24506d"><circle cx="70" cy="103" r="4"/><circle cx="70" cy="122" r="4"/></g>
    <path d="M32 104 13 91m95 13 19-14" stroke="#a66e48" stroke-width="7" stroke-linecap="round"/>
    <path d="M15 91l-7-8m7 8 8-2m97 1 8-9m-8 9-8-2" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
}

function buildSantaSocialSVG() {
  return `<svg viewBox="0 0 180 190" role="presentation" aria-hidden="true">
    <defs>
      <linearGradient id="xmas-santa-coat" x1="0" y1="0" x2="1" y2="1">
        <stop stop-color="#ff7775"/><stop offset=".48" stop-color="#e32d49"/><stop offset="1" stop-color="#991d39"/>
      </linearGradient>
      <linearGradient id="xmas-santa-skin" x1=".2" y1="0" x2=".8" y2="1">
        <stop stop-color="#ffe8ca"/><stop offset="1" stop-color="#e9a078"/>
      </linearGradient>
      <linearGradient id="xmas-santa-fur" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="#fff"/><stop offset="1" stop-color="#d7eaf2"/>
      </linearGradient>
      <filter id="xmas-santa-shadow" x="-30%" y="-20%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="3"/>
      </filter>
    </defs>
    <ellipse cx="91" cy="181" rx="63" ry="8" fill="#143e62" opacity=".22" filter="url(#xmas-santa-shadow)"/>
    <path d="M27 181Q27 121 89 113Q148 119 154 181Z" fill="url(#xmas-santa-coat)" stroke="#9f1d39" stroke-width="3"/>
    <path d="M54 122L89 158l34-36" fill="none" stroke="url(#xmas-santa-fur)" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M75 145h28l-3 25H78Z" fill="#f2c34f" stroke="#fff0b3" stroke-width="3"/>
    <rect x="81" y="150" width="16" height="15" rx="2" fill="#4b5260"/>
    <path d="M29 165Q90 177 151 164" fill="none" stroke="#392d34" stroke-width="15"/>
    <path d="M78 156h24v15H78Z" fill="#f6c84e" stroke="#fff2be" stroke-width="2"/>
    <path d="M44 173l-13 10m111-10 13 10" stroke="#fff" stroke-width="12" stroke-linecap="round"/>
    <path d="M50 42Q48 12 91 10Q132 10 132 47L126 85Q119 116 90 119Q59 116 53 84Z" fill="url(#xmas-santa-skin)" stroke="#bc7b5a" stroke-width="2"/>
    <path d="M47 48Q37 14 73 7Q110 -6 137 25L132 54Q113 38 93 41Q69 38 47 56Z" fill="url(#xmas-santa-coat)" stroke="#a91e3b" stroke-width="3"/>
    <path d="M45 46Q91 64 139 44Q151 56 137 71Q94 88 49 69Q35 61 45 46Z" fill="url(#xmas-santa-fur)" stroke="#c7dfea" stroke-width="2"/>
    <circle cx="137" cy="23" r="13" fill="url(#xmas-santa-fur)" stroke="#d9eaf2" stroke-width="2"/>
    <path d="M55 75Q62 56 78 70Q91 79 105 68Q122 56 132 76Q133 111 91 126Q53 114 55 75Z" fill="url(#xmas-santa-fur)" stroke="#ccdfeb" stroke-width="2"/>
    <path d="M62 80Q77 70 89 82Q103 70 123 79" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/>
    <path d="M67 57q10-8 20 0m17 0q10-8 20 0" fill="none" stroke="#794a32" stroke-width="4" stroke-linecap="round"/>
    <ellipse cx="78" cy="66" rx="8" ry="10" fill="#fff"/><ellipse cx="111" cy="66" rx="8" ry="10" fill="#fff"/>
    <ellipse cx="80" cy="68" rx="4" ry="6" fill="#283e54"/><ellipse cx="113" cy="68" rx="4" ry="6" fill="#283e54"/>
    <circle cx="81" cy="65" r="2.2" fill="#fff"/><circle cx="114" cy="65" r="2.2" fill="#fff"/>
    <ellipse cx="95" cy="82" rx="12" ry="9" fill="#e87865"/>
    <circle cx="61" cy="85" r="8" fill="#ef9a91" opacity=".48"/><circle cx="128" cy="85" r="8" fill="#ef9a91" opacity=".48"/>
    <path d="M84 98q11 12 23 0" fill="none" stroke="#b04f4b" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M34 128Q8 119 9 145Q12 162 38 157L50 139" fill="url(#xmas-santa-coat)" stroke="#fff" stroke-width="10" stroke-linecap="round"/>
    <path d="M11 145Q12 132 28 135Q43 138 42 153Q30 166 16 156Z" fill="#fff" stroke="#d7eaf2" stroke-width="2"/>
    <path d="M145 128Q170 119 171 144Q172 162 148 157L135 139" fill="url(#xmas-santa-coat)" stroke="#fff" stroke-width="10" stroke-linecap="round"/>
    <path d="M139 151Q140 136 156 134Q170 135 169 150Q160 165 145 158Z" fill="#fff" stroke="#d7eaf2" stroke-width="2"/>
  </svg>`;
}

function buildChristmasTreeSocialSVG() {
  return `<svg viewBox="0 0 170 190" role="presentation" aria-hidden="true">
    <defs>
      <linearGradient id="xmas-tree-green" x1="0" y1="0" x2="1" y2="1">
        <stop stop-color="#4be095"/><stop offset=".5" stop-color="#087f55"/><stop offset="1" stop-color="#03472f"/>
      </linearGradient>
      <linearGradient id="xmas-tree-gold" x1="0" y1="0" x2="1" y2="1">
        <stop stop-color="#fff6bb"/><stop offset=".55" stop-color="#ffc346"/><stop offset="1" stop-color="#d77b16"/>
      </linearGradient>
      <filter id="xmas-tree-glow"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <ellipse cx="83" cy="181" rx="62" ry="8" fill="#143e62" opacity=".2"/>
    <path d="M82 11L91 1l8 17 18 4-13 13 4 18-17-9-17 9 4-18-13-13 18-4Z" fill="url(#xmas-tree-gold)" stroke="#fff2ad" stroke-width="2" filter="url(#xmas-tree-glow)"/>
    <path d="M83 24Q75 42 53 65Q63 64 70 63Q52 83 33 108Q47 107 56 105Q39 129 17 151Q82 166 151 151Q128 129 111 105Q122 107 136 108Q116 83 98 63Q108 64 118 65Q96 42 83 24Z" fill="url(#xmas-tree-green)" stroke="#b5f5d6" stroke-width="3" stroke-linejoin="round"/>
    <path d="M80 33Q67 57 56 64Q70 59 80 56Q65 85 44 106Q67 98 80 96Q60 126 37 146Q79 157 131 147Q109 126 92 96Q106 100 122 106Q100 82 86 56Q98 61 108 64Q91 43 80 33Z" fill="#64e7a4" opacity=".24"/>
    <path d="M76 151h17v30H76Z" fill="#80502f" stroke="#d5a06b" stroke-width="2"/>
    <path d="M55 67Q81 84 111 69M40 107Q81 130 130 108M29 145Q80 164 140 145" fill="none" stroke="#ffe38f" stroke-width="3.5" stroke-linecap="round"/>
    <g stroke="#fff2cf" stroke-width="1.4">
      <circle cx="58" cy="82" r="7" fill="#f04d67"/><circle cx="103" cy="83" r="7" fill="#4bbfff"/>
      <circle cx="76" cy="101" r="7" fill="#ffd454"/><circle cx="120" cy="119" r="7" fill="#ee5d96"/>
      <circle cx="52" cy="126" r="7" fill="#a57aff"/><circle cx="86" cy="135" r="6" fill="#55d4f2"/>
    </g>
    <g fill="#fff9df" filter="url(#xmas-tree-glow)">
      <circle cx="68" cy="60" r="3"/><circle cx="110" cy="96" r="3"/><circle cx="47" cy="140" r="3"/><circle cx="112" cy="143" r="3"/>
    </g>
    <path d="M8 167Q8 157 20 157h32l8 12-10 12H20Q8 181 8 167Z" fill="#e33955" stroke="#fff" stroke-width="2"/>
    <path d="M22 158h19v23H22Z" fill="#f5cc55"/><path d="M31 158q-11-16-19-7 0 11 19 13 17-2 17-13-9-9-17 7Z" fill="#ff7d8f" stroke="#fff" stroke-width="2"/>
    <path d="M113 167Q113 157 125 157h32l8 12-10 12h-28q-14 0-14-14Z" fill="#2874c7" stroke="#fff" stroke-width="2"/>
    <path d="M128 158h18v23h-18Z" fill="#f5cb55"/>
  </svg>`;
}

function buildRamadanPuppetSVG(kind = "boy") {
  const girl = kind === "girl";
  const shirt = girl ? "#e64f9b" : "#1495ba";
  const hair = girl ? "#47316e" : "#57351f";
  const accessory = girl ? "#ffd166" : "#ffcc55";
  return `<svg viewBox="0 0 130 160" role="presentation">
    <ellipse cx="65" cy="151" rx="46" ry="7" fill="#557d86" opacity=".22"/>
    <path d="M32 144Q28 111 65 106Q102 111 98 144Z" fill="${shirt}" stroke="#fff" stroke-width="2"/>
    <path d="M47 111l18 24 18-24" fill="none" stroke="#fff8df" stroke-width="5" stroke-linecap="round"/>
    <path d="M43 142h44" stroke="${accessory}" stroke-width="6" stroke-linecap="round"/>
    <path d="M41 35Q38 12 65 13Q97 12 94 47L91 80Q87 103 65 104Q43 101 39 78Z" fill="#b96f45" stroke="#633e39" stroke-width="2"/>
    <path d="M39 44Q25 10 62 9Q99 2 96 48Q84 30 67 34Q50 30 39 44Z" fill="${hair}"/>
    ${girl ? '<path d="M39 37Q17 43 29 90Q31 102 42 93L43 55m47-16q25 12 14 52-4 10-15 2l4-42" fill="#47316e" stroke="#d59bd0" stroke-width="2"/><path d="M85 20l10 10-10 10-10-10Z" fill="#ff7bab" stroke="#fff" stroke-width="2"/>' : '<path d="M43 31l-9-16 22 9 9-15 9 15 19-9-8 20" fill="#57351f" stroke="#d8a16c" stroke-width="2" stroke-linejoin="round"/>'}
    <ellipse cx="52" cy="57" rx="6" ry="8" fill="#fff"/><ellipse cx="78" cy="57" rx="6" ry="8" fill="#fff"/>
    <circle cx="54" cy="58" r="3" fill="#25334a"/><circle cx="80" cy="58" r="3" fill="#25334a"/>
    <path d="M47 48q6-5 12 0m14 0q6-5 12 0" fill="none" stroke="#513a38" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="65" cy="71" rx="7" ry="5" fill="#d9845f"/>
    <path d="M55 83Q65 93 76 82" fill="none" stroke="#733b37" stroke-width="3" stroke-linecap="round"/>
    <circle cx="43" cy="72" r="5" fill="#e88b7d" opacity=".6"/><circle cx="87" cy="72" r="5" fill="#e88b7d" opacity=".6"/>
    <path d="M30 119l-12 20m82-20 13 20" stroke="#b96f45" stroke-width="9" stroke-linecap="round"/>
    <path d="M48 145h-9m51 0h-9" stroke="#29354a" stroke-width="8" stroke-linecap="round"/>
  </svg>`;
}

function buildRamadanMosqueSocialSVG() {
  return `<svg viewBox="0 0 120 100" role="presentation">
    <path d="M12 90V45q48-38 96 0v45Z" fill="#0b7487" stroke="#e1ffff" stroke-width="3"/>
    <path d="M35 91V57q25-22 50 0v34Z" fill="#28b6ae" stroke="#f3ffff" stroke-width="2"/>
    <path d="M53 91V69a7 7 0 0 1 14 0v22" fill="#075168"/>
    <path d="M58 47q2-15 2-25h-8l7-17 7 17h-8q2 10 3 25" fill="#138797" stroke="#d9ffff" stroke-width="2"/>
    <path d="M16 47V18h7V8h8v10h7v29M82 47V18h7V8h8v10h7v29" fill="#0a6177" stroke="#d9ffff" stroke-width="2"/>
    <path d="M60 1a8 8 0 1 0 10 10A9 9 0 0 1 60 1Z" fill="#ffe18a"/>
    <circle cx="25" cy="62" r="3" fill="#ffe18a"/><circle cx="95" cy="62" r="3" fill="#ffe18a"/>
  </svg>`;
}

function buildRamadanCannonSVG() {
  return `<svg viewBox="0 0 130 78" role="presentation">
    <path d="M20 31l84-20 8 19-80 30Z" fill="#286b87" stroke="#d5f5ff" stroke-width="3"/>
    <path d="M25 29l79-19 5 11-80 20Z" fill="#5dd0de" opacity=".9"/>
    <circle cx="45" cy="58" r="16" fill="#263f55" stroke="#e4f8ff" stroke-width="4"/>
    <circle cx="45" cy="58" r="5" fill="#a9d9e9"/>
    <circle cx="91" cy="47" r="13" fill="#263f55" stroke="#e4f8ff" stroke-width="4"/>
    <circle cx="91" cy="47" r="4" fill="#a9d9e9"/>
    <path d="M105 11q15-16 22-1q-11 0-12 13" fill="none" stroke="#b8e8f4" stroke-width="3" stroke-linecap="round"/>
    <path d="M116 2l5-1m-4 8 8-2" stroke="#ffd774" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
}

function buildSeasonSocialScene(seasonKey) {
  let leftArt = "", rightArt = "", extra = "";

  if (seasonKey === "christmas") {
    leftArt = buildSantaSocialSVG();
    rightArt = buildChristmasTreeSocialSVG();
    extra = "";
  } else if (seasonKey === "new-year") {
    leftArt = buildSnowmanSocialSVG();
    rightArt = buildChristmasTreeSocialSVG();
    extra = "";
  } else if (seasonKey === "ramadan") {
    leftArt = buildRamadanPuppetSVG("boy") + `<span class="scene-mini mosque-mini">${buildRamadanMosqueSocialSVG()}</span>`;
    rightArt = buildRamadanPuppetSVG("girl") + `<span class="scene-mini cannon-mini">${buildRamadanCannonSVG()}</span>`;
    extra = "";
  } else if (seasonKey === "eid-fitr") {
    leftArt = buildRamadanMosqueSocialSVG();
    rightArt = buildRamadanPuppetSVG("girl");
    extra = "";
  } else if (seasonKey === "eid-adha") {
    leftArt = buildRamadanMosqueSocialSVG();
    rightArt = '<span class="season-social-sheep">🐑</span>';
    extra = "";
  } else if (seasonKey === "valentines") {
    leftArt = '<span class="season-social-bouquet">💐</span>';
    rightArt = '<span class="season-social-heart">💝</span>';
    extra = "";
  } else if (seasonKey === "mothers-day") {
    leftArt = '<span class="season-social-bouquet">💐</span>';
    rightArt = '<span class="season-social-gift">🎁</span>';
    extra = "";
  }

  return `<div class="season-social-side season-social-left">${leftArt}</div>
    <div class="season-social-side season-social-right">${rightArt}</div>
    ${extra}`;
}

function renderSeasonDecorations(seasonKey) {
  const bannerLayer = $("seasonBannerDecor");
  const fallingLayer = $("seasonFallEffects");
  const socialLayer = $("seasonSocialScene");
  if (!bannerLayer || !fallingLayer || !socialLayer) return;

  if (!seasonKey) {
    bannerLayer.className = "season-banner-decor hidden";
    fallingLayer.className = "season-fall-effects hidden";
    socialLayer.className = "season-social-scene hidden";
    bannerLayer.innerHTML = "";
    fallingLayer.innerHTML = "";
    socialLayer.innerHTML = "";
    return;
  }

  bannerLayer.className = `season-banner-decor season-banner-decor-${seasonKey}`;
  bannerLayer.innerHTML = buildSeasonBannerOrnaments(seasonKey);

  fallingLayer.className = `season-fall-effects season-fall-effects-${seasonKey}`;
  fallingLayer.innerHTML = buildSeasonFallingSymbols(seasonKey);

  socialLayer.className = `season-social-scene season-social-scene-${seasonKey}`;
  socialLayer.innerHTML = buildSeasonSocialScene(seasonKey);
}

function applySeasonTheme(mode, isPreview = false) {
  const resolvedMode = mode === "auto" ? getAutomaticSeason() : mode;
  const seasonKey = resolvedMode && SEASON_OPTIONS[resolvedMode] ? resolvedMode : null;
  const season = seasonKey ? SEASON_OPTIONS[seasonKey] : null;
  document.documentElement.dataset.season = seasonKey || "none";
  renderSeasonDecorations(seasonKey);
  document.documentElement.style.setProperty("--season-primary", season?.colors[0] || "#082e70");
  document.documentElement.style.setProperty("--season-secondary", season?.colors[1] || "#0879dc");
  document.documentElement.style.setProperty("--season-soft", season?.colors[2] || "#eaf4ff");

  const banner = $("seasonBanner");
  if (banner) {
    banner.classList.toggle("hidden", !season);
    banner.innerHTML = season ? `
      <div class="season-banner-inner">
        <span class="season-banner-symbol" aria-hidden="true">${season.symbol}</span>
        <div class="season-banner-copy">
          <span class="season-banner-eyebrow">${season.eyebrow || "خشابيتا بتحتفل معاكم"}</span>
          <strong>${season.title}</strong>
          <span class="season-banner-subtitle">${season.subtitle}</span>
          <span class="season-banner-rule" aria-hidden="true"></span>
        </div>
        <span class="season-banner-tag">${season.name}</span>
      </div>
    ` : "";
  }

  const status = $("seasonAdminStatus");
  if (status) {
    const message = mode === "auto"
      ? (season ? `الوضع التلقائي: ${season.name} مفعّلة حاليًا.` : "الوضع التلقائي: التصميم الأساسي ظاهر حاليًا، وسيتغير في موعد المناسبة التالية.")
      : mode === "none"
        ? "تم إيقاف أجواء المناسبات والعودة للتصميم الأساسي."
        : `معاينة مناسبة: ${season ? season.name : "التصميم الأساسي"}.`;
    status.textContent = isPreview ? message + " — معاينة على جهازك فقط، اضغط حفظ لتعميمها." : message;
  }
}

function startSeasonSettingsListener() {
  if (unsubscribeSeasonSettings) return;
  unsubscribeSeasonSettings = onSnapshot(SEASON_SETTINGS_REF, snapshot => {
    const data = snapshot.exists() ? snapshot.data() : null;
    const savedMode = data?.mode;
    seasonMode = savedMode === "auto" || savedMode === "none" || Object.hasOwn(SEASON_OPTIONS, savedMode)
      ? savedMode
      : "auto";
    seasonPreviewMode = null;
    const selector = $("seasonMode");
    if (selector) selector.value = seasonMode;
    applySeasonTheme(seasonMode);
  }, err => {
    console.warn("Season settings:", err);
    seasonMode = "auto";
    applySeasonTheme("auto");
    const status = $("seasonAdminStatus");
    if (status) status.textContent = "تعذر تحميل إعدادات المواسم؛ الموقع يعمل بالوضع التلقائي.";
  });
}

$("seasonMode")?.addEventListener("change", () => {
  if (!isAdmin()) return;
  seasonPreviewMode = $("seasonMode").value;
  applySeasonTheme(seasonPreviewMode, true);
});

$("saveSeasonMode")?.addEventListener("click", async () => {
  if (!isAdmin()) return alert("غير مصرح.");
  const mode = $("seasonMode")?.value || "auto";
  if (!(mode === "auto" || mode === "none" || Object.hasOwn(SEASON_OPTIONS, mode))) {
    return alert("اختيار المناسبة غير صالح.");
  }
  const button = $("saveSeasonMode");
  button.disabled = true;
  button.textContent = "جاري الحفظ...";
  try {
    await setDoc(SEASON_SETTINGS_REF, { mode, updatedAt: serverTimestamp() }, { merge: true });
    seasonMode = mode;
    seasonPreviewMode = null;
    applySeasonTheme(mode);
    alert("تم حفظ وضع المناسبات وتطبيقه على زوار الموقع.");
  } catch (err) {
    console.error("Save season settings:", err);
    alert("تعذر حفظ إعدادات المناسبات: " + err.message);
  } finally {
    button.disabled = false;
    button.textContent = "حفظ وتطبيق على الموقع";
  }
});

let products = [], editingId = null, unsubscribe = null, currentUser = null;
let visitorCounterDecisionMade = false;
let activeProduct = null, activeImageIndex = 0;
let imageChangeDirection = 1;
let deepLinkHandled = false;
const CATALOG_PAGE_TITLE = document.title;
// Set to the deployed Cloudflare Worker origin to enable product-specific social previews.
const PRODUCT_SHARE_WORKER_BASE = "https://khashabita-product-share.ahmed204a58.workers.dev";

function safe(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function money(n){return Number(n||0).toLocaleString("ar-EG")+" ج.م";}
function isOfferProduct(p){const original=Number(p?.price||0),sale=Number(p?.offerPrice||0);return p?.isOffer===true&&original>0&&sale>0&&sale<original;}
function offerDiscount(p){return isOfferProduct(p)?Math.round((1-Number(p.offerPrice)/Number(p.price))*100):0;}
function priceMarkup(p){return isOfferProduct(p)?`<div class="price offer-price-group"><del>${money(p.price)}</del><strong>${money(p.offerPrice)}</strong></div>`:`<div class="price">${money(p.price)}</div>`;}
function productAvailability(p){
 const value=p?.availabilityStatus;
 return ["available","made-to-order","unavailable"].includes(value)?value:"available";
}
function availabilityLabel(p){
 return ({available:"متاح الآن","made-to-order":"ينفذ حسب الطلب",unavailable:"غير متاح حاليًا"})[productAvailability(p)];
}
function availabilityBadgeMarkup(p, extraClass=""){
 const status=productAvailability(p);
 return `<span class="product-availability-badge availability-${status} ${extraClass}">${availabilityLabel(p)}</span>`;
}
function orderButtonMarkup(p,label,className="btn wa",track=false){
 const status=productAvailability(p);
 if(status==="unavailable")return `<span class="${className} availability-disabled" aria-disabled="true">غير متاح حاليًا</span>`;
 const finalLabel=status==="made-to-order"?(label==="اطلب"?"حسب الطلب":"اطلب حسب الطلب"):label;
 return `<a class="${className}" target="_blank" rel="noopener" href="${waLink(p)}"${track?` data-track-whatsapp="${safe(p.id)}"`:""}>${finalLabel}</a>`;
}

function isAdmin(){return !!currentUser && currentUser.email?.toLowerCase()===ADMIN_EMAIL.toLowerCase();}
function startVisitorCounterAfterAuth(){
 if(visitorCounterDecisionMade)return;
 visitorCounterDecisionMade=true;
 if(!isAdmin()){
  updateVisitorCounter();
  trackVisitorCountry();
 }
}
function validImage(u){return /^https:\/\//i.test(u) || (/^(?:\.\/|products\/)[\w./-]+\.(?:png|jpe?g|webp|gif)$/i.test(u) && !u.includes(".."));}
function productImages(p){return (Array.isArray(p.imageUrls)?p.imageUrls:(p.imageUrl?[p.imageUrl]:[])).filter(validImage);}
function showAdmin(on){$("catalog").classList.toggle("hidden",on);$("admin").classList.toggle("hidden",!on);$("adminBtn").textContent=on?"عرض الكتالوج":"دخول الإدارة";if(on)loadAdminStats();}function waLink(p){const amount=isOfferProduct(p)?p.offerPrice:p.price;const priceText=isOfferProduct(p)?("السعر بعد الخصم "+amount+" جنيه بدل "+p.price+" جنيه"):("السعر "+(amount||"")+" جنيه");const orderNote=productAvailability(p)==="made-to-order"?" - المنتج بيتنفذ حسب الطلب":"";return "https://wa.me/201116026022?text="+encodeURIComponent("السلام عليكم، عايز أطلب "+p.name+" - الكود "+(p.sku||"")+" - "+priceText+orderNote);}

function render(){
const cats=[...new Set(["هدايا مخصصة","شبكة وخطوبة","أدوات مكتبية","دروع وتكريم","ألعاب وبازل","رمضان والأعياد","مجسمات معمارية","ديكورات منزلية","مركبات","أنتيكات","أدوات مدرسية وتعليمية","منوعات",...products.map(p=>p.category).filter(Boolean)])]; const chosen=$("categoryFilter").value;
 $("categoryFilter").innerHTML='<option value="">كل الأقسام</option>'+cats.map(c=>`<option value="${safe(c)}">${safe(c)}</option>`).join("");
 $("categoryFilter").value=cats.includes(chosen)?chosen:"";
 const term=$("search").value.trim().toLowerCase();
 const selectedAvailability=$("availabilityFilter")?.value||"";
 const filtered=products.filter(p=>(!$("categoryFilter").value||p.category===$("categoryFilter").value)&&(!selectedAvailability||productAvailability(p)===selectedAvailability)&&(!term||[p.name,p.sku,p.category,p.description].join(" ").toLowerCase().includes(term)));
 // الصفحة الرئيسية تعرض أحدث 30 منتجًا فقط؛ الأقسام والبحث يعرضان كل النتائج المطابقة.
 const isHomeView=!$("categoryFilter").value&&!term&&!selectedAvailability;
 const visible=isHomeView?filtered.slice(0,30):filtered;
 // products مرتبة حسب createdAt تنازليًا؛ الشارة تخص أحدث خمسة في الكتالوج كله، لا نتائج الفلتر فقط.

 const displayNote=$("productDisplayNote");
 if(displayNote){
   if(isHomeView) displayNote.textContent=`نعرض أحدث ${visible.length} منتجًا من إجمالي ${products.length}. تصفّح الأقسام لرؤية باقي المنتجات.`;
   else if($("categoryFilter").value) displayNote.textContent=`يعرض قسم «${$("categoryFilter").value}» عدد ${visible.length} منتجًا.`;
   else if(selectedAvailability) displayNote.textContent=`المنتجات المصنفة «${availabilityLabel({availabilityStatus:selectedAvailability})}»: ${visible.length}.`;
   else displayNote.textContent=`نتائج البحث: ${visible.length} منتجًا.`;
 }
 $("products").innerHTML=visible.length?visible.map(p=>{
   const imgs=productImages(p), cover=imgs[0];
   const isNew=products.indexOf(p)>=0 && products.indexOf(p)<5;
   return `<article class="card">
     <button class="card-photo" data-open="${safe(p.id)}" aria-label="عرض تفاصيل ${safe(p.name)}">
       ${cover?`<img src="${safe(cover)}" alt="${safe(p.name)}" loading="lazy">`:`<span class="photo-placeholder" aria-hidden="true">▧</span>`}
       ${isNew?`<span class="new-product-badge" aria-label="منتج جديد" style="position:absolute;top:9px;left:12px;right:auto;z-index:50;display:block;width:108px;height:74px;opacity:1;visibility:visible;pointer-events:none;filter:drop-shadow(0 5px 8px rgba(0,10,32,.48))">
 <span aria-hidden="true" style="position:absolute;top:0;left:0;display:block;width:108px;height:14px;background:linear-gradient(90deg,#071b36 0%,#4d9acb 15%,#d8f5ff 45%,#4d9acb 82%,#071b36 100%);clip-path:polygon(8% 0,92% 0,100% 100%,0 100%)"></span>
 <span aria-hidden="true" style="position:absolute;top:8px;left:11px;display:flex;align-items:center;justify-content:center;width:86px;height:59px;background:linear-gradient(145deg,#174d7c 0%,#0a2e56 48%,#04172f 100%);border:1px solid #70d4ff;border-top:0;border-radius:0 0 21px 21px;box-shadow:inset 0 1px 0 rgba(255,255,255,.24),inset 0 -8px 14px rgba(0,0,0,.24)">
  <span aria-hidden="true" style="position:absolute;top:0;left:10px;right:10px;height:2px;background:linear-gradient(90deg,transparent,#c9f4ff,#fff,#c9f4ff,transparent);box-shadow:0 0 8px #3ac7ff"></span>
  <b style="position:relative;color:#fff;font-family:Tahoma,Arial,sans-serif;font-size:19px;font-weight:900;line-height:1;text-shadow:0 0 9px rgba(62,196,255,.66),0 2px 2px rgba(0,0,0,.45)">جديد</b>
 </span>
 <span aria-hidden="true" style="position:absolute;top:12px;left:0;width:12px;height:14px;background:#061a34;clip-path:polygon(100% 0,100% 100%,0 72%)"></span>
 <span aria-hidden="true" style="position:absolute;top:12px;right:0;width:12px;height:14px;background:#061a34;clip-path:polygon(0 0,100% 72%,0 100%)"></span>
</span>`:""}
       ${imgs.length>1?`<span class="image-count">▧ ${imgs.length} صور</span>`:""}
     </button>
     <div class="content">
       <span class="product-category">${safe(p.category||"منتج خشبي")}</span>${availabilityBadgeMarkup(p)}
       <h3>${safe(p.name)}</h3>
       <div class="muted">${p.dimensions?safe(p.dimensions)+" · ":""}${safe(p.material||"خشب MDF")}</div>
       ${priceMarkup(p)}
       <div class="card-actions"><button class="light" data-open="${safe(p.id)}">تفاصيل المنتج</button>${orderButtonMarkup(p,"اطلب على واتساب","btn wa",true)}</div>
     </div></article>`;
 }).join(""):'<div class="empty"><span class="empty-icon">⌕</span><b>لا توجد منتجات مطابقة</b><p>جرّب البحث بكلمة تانية أو اختار قسم مختلف.</p></div>';
 renderOffers();
 $("adminList").innerHTML=products.length?products.map(p=>`<div class="adminrow"><span><b>${safe(p.name)}</b><br><small class="muted">${safe(p.sku)} · ${availabilityLabel(p)} · ${isOfferProduct(p)?`عرض بسعر ${money(p.offerPrice)} بدل ${money(p.price)}`:money(p.price)}</small></span><span class="actions"><button class="light" data-edit="${safe(p.id)}">تعديل</button><button class="danger" data-delete="${safe(p.id)}">حذف</button></span></div>`).join(""):'<p class="muted">لا توجد منتجات بعد.</p>';
}
function renderOffers(){
 const target=$("offerProducts");
 if(!target)return;
 const offers=products.filter(isOfferProduct);
 target.innerHTML=offers.length?offers.map(p=>{
  const cover=productImages(p)[0], discount=offerDiscount(p);
  return `<article class="offer-mini-card">
   <button type="button" class="offer-mini-image" data-open="${safe(p.id)}" aria-label="عرض تفاصيل ${safe(p.name)}">
    ${cover?`<img src="${safe(cover)}" alt="${safe(p.name)}" loading="lazy">`:`<span class="offer-mini-placeholder" aria-hidden="true">▧</span>`}
    <span class="offer-mini-ribbon">خصم ${discount}٪</span>
   </button>
   <div class="offer-mini-info">
    <h3>${safe(p.name)}</h3>
    <div class="offer-mini-prices"><del>${money(p.price)}</del><strong>${money(p.offerPrice)}</strong></div>
    <div class="offer-mini-actions">
     <button type="button" class="offer-mini-details" data-open="${safe(p.id)}">التفاصيل</button>
     ${orderButtonMarkup(p,"اطلب","offer-mini-buy",true)}
    </div>
   </div>
  </article>`;
 }).join(""):'<div class="offers-empty">العروض الخاصة هتظهر هنا بمجرد تفعيلها من لوحة الإدارة.</div>';
}

function resetForm(){editingId=null;$("productForm").reset();$("availabilityStatus").value="available";$("isOffer").checked=false;$("offerPrice").value="";$("offerFields").classList.add("hidden");
                     $("category").value=$("categoryFilter").value;$("material").value="خشب MDF";$("formTitle").textContent="إضافة منتج جديد";$("imagePreviewWrap").classList.add("hidden");$("imagePreviews").innerHTML="";$("uploadStatus").textContent="";}
startSeasonSettingsListener();

function startListener(){
 if(unsubscribe)unsubscribe();
 const q=query(collection(db,"products"),orderBy("createdAt","desc"));
 unsubscribe=onSnapshot(q,snap=>{products=snap.docs.map(d=>({id:d.id,...d.data()}));render();openSharedProductFromUrl();if(isAdmin())loadAdminStats();},err=>{$("products").innerHTML='<div class="empty">تعذر تحميل المنتجات. راجع إعدادات قاعدة البيانات.</div>';console.error(err);});
}
$("adminBtn").onclick=async()=>{if(isAdmin()){showAdmin($("catalog").classList.contains("hidden"));return;}try{const result=await signInWithPopup(auth,provider);if(result.user.email?.toLowerCase()!==ADMIN_EMAIL.toLowerCase()){await signOut(auth);alert("هذا الحساب غير مصرح له بإدارة الكتالوج.");}}catch(e){alert("تعذر تسجيل الدخول باستخدام Google: "+e.message);}};
$("logout").onclick=()=>signOut(auth);
$("search").oninput=render;$("categoryFilter").onchange=render;$("availabilityFilter").onchange=render;
$("homeButton")?.addEventListener("click",()=>{
 $("categoryFilter").value="";
 $("availabilityFilter").value="";
 $("search").value="";
 render();
 window.scrollTo({top:0,behavior:"smooth"});
});
$("isOffer")?.addEventListener("change",()=>{$("offerFields").classList.toggle("hidden",!$("isOffer").checked);if(!$("isOffer").checked)$("offerPrice").value="";});
$("productForm").onsubmit=async e=>{
 e.preventDefault();if(!isAdmin())return alert("غير مصرح.");
 const imageUrls=$("imageUrls").value.split(/\n|,/).map(u=>u.trim()).filter(Boolean);
 if(imageUrls.some(u=>!validImage(u)))return alert("فيه رابط صورة غير صالح. ارفع الصور من زر إضافة صور أو استخدم رابط HTTPS صحيح.");
 if($("imageFiles").files.length){try{await uploadSelectedImages();}catch(err){console.error(err);alert("تعذر رفع الصور: "+err.message);return;}}
 const finalImageUrls=$("imageUrls").value.split(/\n|,/).map(u=>u.trim()).filter(validImage);
 const originalPrice=Number($("price").value),offerEnabled=$("isOffer").checked,discountedPrice=Number($("offerPrice").value);
 if(offerEnabled&&(!discountedPrice||discountedPrice<=0||discountedPrice>=originalPrice))return alert("سعر العرض لازم يكون أكبر من صفر وأقل من السعر الأساسي.");
 const data={name:$("name").value.trim(),sku:$("sku").value.trim(),availabilityStatus:$("availabilityStatus").value||"available",price:Number($("price").value),isOffer:offerEnabled,offerPrice:offerEnabled?discountedPrice:null,category:$("category").value.trim(),dimensions:$("dimensions").value.trim(),material:$("material").value.trim(),description:$("description").value.trim(),videoUrl:$("videoUrl").value.trim(),tiktokUrl:$("tiktokUrl").value.trim(),imageUrls:finalImageUrls,updatedAt:serverTimestamp()};
 try{
  if(editingId)await updateDoc(doc(db,"products",editingId),data);
  else await addDoc(collection(db,"products"),{...data,createdAt:serverTimestamp()});
  resetForm();alert("تم حفظ المنتج وتحديث الكتالوج.");
 }catch(err){console.error(err);alert("لم يتم الحفظ: "+err.message);}
};
$("cancelEdit").onclick=resetForm;
$("adminList").onclick=async e=>{
 const edit=e.target.dataset.edit, del=e.target.dataset.delete;
 if(edit){const p=products.find(x=>x.id===edit);if(!p)return;editingId=p.id;$("availabilityStatus").value=p.availabilityStatus||"available";for(const k of ["name","sku","price","category","dimensions","material","description","videoUrl","tiktokUrl"])$(k).value=p[k]??"";$("isOffer").checked=isOfferProduct(p);$("offerPrice").value=isOfferProduct(p)?p.offerPrice:"";$("offerFields").classList.toggle("hidden",!$("isOffer").checked);$("imageUrls").value=productImages(p).join("\n");updateImagePreview();$("formTitle").textContent="تعديل المنتج";$("productForm").scrollIntoView({behavior:"smooth"});}
 if(del&&confirm("هل تريد حذف المنتج نهائياً؟")){try{await deleteDoc(doc(db,"products",del));}catch(err){alert("تعذر الحذف: "+err.message);}}
};
onAuthStateChanged(auth,user=>{
 currentUser=user;
 if(user&&!isAdmin()){signOut(auth);currentUser=null;showAdmin(false);alert("هذا الحساب غير مصرح له.");startVisitorCounterAfterAuth();return;}
 $("adminEmail").textContent=user?`مسجل الدخول: ${user.email}`:"";
 if(unsubscribe)unsubscribe();startListener();showAdmin(!!user && isAdmin());
 startVisitorCounterAfterAuth();
});

async function uploadSelectedImages(){
 const files=[...$("imageFiles").files]; if(!files.length)return;
 const status=$("uploadStatus"), existing=$("imageUrls").value.split(/\n|,/).map(u=>u.trim()).filter(validImage), uploaded=[];
 const allowed=["image/jpeg","image/png","image/webp","image/gif"];
 for(let i=0;i<files.length;i++){
  const file=files[i];
  if(!allowed.includes(file.type))throw new Error(`الملف ${file.name} ليس صورة JPG أو PNG أو WEBP أو GIF.`);
  if(file.size>10*1024*1024)throw new Error(`حجم ${file.name} أكبر من 10 ميجابايت.`);
  status.textContent=`جاري رفع الصورة ${i+1} من ${files.length}: ${file.name}`;
  const body=new FormData();body.append("file",file);body.append("upload_preset",CLOUDINARY_UPLOAD_PRESET);
  const response=await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,{method:"POST",body});
  const result=await response.json();if(!response.ok)throw new Error(result.error?.message||`فشل رفع ${file.name}`);
  if(!result.secure_url)throw new Error(`لم يرجع رابط آمن للصورة ${file.name}`);uploaded.push(result.secure_url);
 }
 $("imageUrls").value=[...existing,...uploaded].join("\n");$("imageFiles").value="";
 status.textContent=`تم رفع ${uploaded.length} صورة بنجاح. إجمالي الصور: ${existing.length+uploaded.length}`;updateImagePreview();
}
$("imageFiles").addEventListener("change",async()=>{if(!$("imageFiles").files.length)return;try{await uploadSelectedImages();}catch(err){console.error(err);$("uploadStatus").textContent="فشل رفع الصور";alert("تعذر رفع الصور: "+err.message);$("imageFiles").value="";}});


function updateImagePreview(){
  const urls=$("imageUrls").value.split(/\n/).map(u=>u.trim()).filter(validImage);

  $("imagePreviews").innerHTML=urls.map((u,i)=>`
    <div style="display:inline-flex;flex-direction:column;align-items:center;gap:5px;margin:5px">
      <img src="${safe(u)}" alt="معاينة صورة المنتج" style="width:90px;height:90px;object-fit:cover;border-radius:8px">
      <button type="button" data-remove-image="${i}" style="background:#dc3545;color:white;border:0;border-radius:6px;padding:5px 12px;cursor:pointer">حذف الصورة</button>
    </div>
  `).join("");

  $("imagePreviewWrap").classList.toggle("hidden",urls.length===0);

  $("imagePreviews").querySelectorAll("[data-remove-image]").forEach(button=>{
    button.onclick=()=>{
      const current=$("imageUrls").value.split(/\n/).map(u=>u.trim()).filter(validImage);
      current.splice(Number(button.dataset.removeImage),1);
      $("imageUrls").value=current.join("\n");
      updateImagePreview();
    };
  });
}

$("imageUrls").addEventListener("input",updateImagePreview);


function productShareUrl(productId){
 if(PRODUCT_SHARE_WORKER_BASE){
  return `${PRODUCT_SHARE_WORKER_BASE.replace(/\/+$/,"")}/p/${encodeURIComponent(productId)}`;
 }
 const url=new URL(window.location.href);
 url.search="";
 url.hash="";
 url.searchParams.set("product",productId);
 return url.toString();
}
async function copyTextToClipboard(value){
 try{
  if(navigator.clipboard&&window.isSecureContext){
   await navigator.clipboard.writeText(value);
   return true;
  }
 }catch(_){}
 const field=document.createElement("textarea");
 field.value=value;
 field.setAttribute("readonly","");
 field.style.position="fixed";
 field.style.left="-9999px";
 field.style.top="0";
 document.body.appendChild(field);
 field.focus();
 field.select();
 let copied=false;
 try{copied=document.execCommand("copy");}catch(_){}
 field.remove();
 return copied;
}
async function copyProductLink(productId,button){
 const copied=await copyTextToClipboard(productShareUrl(productId));
 if(!button)return copied;
 const original="نسخ رابط المنتج";
 button.textContent=copied?"تم نسخ الرابط ✓":"تعذر النسخ";
 button.classList.toggle("copied",copied);
 button.disabled=true;
 window.setTimeout(()=>{
  if(button.isConnected){
   button.textContent=original;
   button.classList.remove("copied");
   button.disabled=false;
  }
 },1800);
 return copied;
}
function openSharedProductFromUrl(){
 if(deepLinkHandled)return;
 const productId=new URLSearchParams(window.location.search).get("product");
 if(!productId)return;
 const product=products.find(p=>p.id===productId);
 if(!product)return;
 deepLinkHandled=true;
 openDetails(product.id);
}

function setCatalogVisibility(showCatalog){
 const selectors=[".searchbar","#categoryTiles","#offersSection",".custom-order-section","#catalog"];
 selectors.forEach(selector=>document.querySelectorAll(selector).forEach(el=>el.classList.toggle("hidden",!showCatalog)));
 $("productPage").classList.toggle("hidden",showCatalog);
}
function openDetails(id, options={}){
 const p=products.find(x=>x.id===id);
 if(!p)return;
 if(!options.fromHistory){
  const nextUrl=new URL(window.location.href);
  const alreadyCurrent=nextUrl.searchParams.get("product")===id;
  if(!(window.history.state?.khashabitaProductPage&&window.history.state.productId===id)){
   nextUrl.searchParams.set("product",id);
   const state={khashabitaProductPage:true,productId:id,direct:alreadyCurrent};
   const address=nextUrl.pathname+nextUrl.search+nextUrl.hash;
   if(alreadyCurrent)window.history.replaceState(state,"",address);
   else window.history.pushState(state,"",address);
  }
 }
 activeProduct=p;
 activeImageIndex=0;
 deepLinkHandled=true;
 document.title=p.name+" | خشابيتا";
 setCatalogVisibility(false);
 renderDetails();
 if(typeof trackProductView==="function")trackProductView(p.id);
 window.scrollTo({top:0,behavior:"smooth"});
}

function relatedProductsMarkup(product){
 const others=products.filter(item=>item.id!==product.id);
 const sameCategory=product.category?others.filter(item=>item.category===product.category):[];
 const recommendations=[...sameCategory,...others.filter(item=>!sameCategory.some(match=>match.id===item.id))].slice(0,4);
 if(!recommendations.length)return "";
 return `
  <section class="related-products-section" aria-label="منتجات ممكن تعجبك">
   <div class="related-products-heading">
    <span class="related-products-kicker">اكتشف المزيد من خشابيتا</span>
    <h2>منتجات ممكن تعجبك</h2>
    <p>${sameCategory.length?"اختيارات من نفس القسم ومنتجات مميزة تانية":"شوف منتجات تانية ممكن تناسبك"}</p>
   </div>
   <div class="related-products-grid">
    ${recommendations.map(item=>{
     const cover=productImages(item)[0];
     return `<button type="button" class="related-product-card" data-open="${safe(item.id)}" aria-label="عرض تفاصيل ${safe(item.name)}">
      <span class="related-product-image">
       ${cover?`<img src="${safe(cover)}" alt="${safe(item.name)}" loading="lazy">`:'<span class="related-product-placeholder" aria-hidden="true">▧</span>'}
      </span>
      <span class="related-product-info">
       <span class="related-product-category">${safe(item.category||"منتج خشبي")}</span>
       <strong class="related-product-name">${safe(item.name)}</strong>
       ${availabilityBadgeMarkup(item,"related-product-status")}
       ${priceMarkup(item)}
      </span>
     </button>`;
    }).join("")}
   </div>
  </section>`;
}

function renderDetails(){
 if(!activeProduct)return;
 const p=activeProduct, imgs=productImages(p);
 const current=imgs[activeImageIndex]||"";
 const videoLinks=
  (/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(p.videoUrl||"")?'<a class="btn light" target="_blank" rel="noopener noreferrer" href="'+safe(p.videoUrl)+'">▶ شاهد على YouTube</a>':"")+
  (/^https:\/\/(www\.)?(tiktok\.com|vm\.tiktok\.com)\//i.test(p.tiktokUrl||"")?'<a class="btn light" target="_blank" rel="noopener noreferrer" href="'+safe(p.tiktokUrl)+'">▶ شاهد على TikTok</a>':"");
 $("productBreadcrumbName").textContent=p.name;
 $("productPageContent").innerHTML=`
  <div class="product-page-layout">
   <div class="product-page-gallery">
    <div class="product-page-main-image ${imageChangeDirection>0?"slide-from-right":"slide-from-left"}">
     ${current?`<img src="${safe(current)}" alt="${safe(p.name)}">`:`<span class="product-page-placeholder" aria-hidden="true">▧</span>`}
     ${imgs.length>1?`<button class="gallery-arrow prev" id="productGalleryPrev" aria-label="الصورة السابقة">‹</button><button class="gallery-arrow next" id="productGalleryNext" aria-label="الصورة التالية">›</button>`:""}
     ${imgs.length?`<span class="product-page-image-position">${activeImageIndex+1} / ${imgs.length}</span>`:""}
    </div>
    ${imgs.length>1?`<div class="product-page-thumbs">${imgs.map((u,i)=>`<button type="button" class="${i===activeImageIndex?"selected":""}" data-image-index="${i}" aria-label="عرض الصورة ${i+1}"><img src="${safe(u)}" alt=""></button>`).join("")}</div>`:""}
   </div>
   <article class="product-page-info">
    <span class="product-category">${safe(p.category||"منتج خشبي")}</span>
    ${availabilityBadgeMarkup(p,"product-page-status")}
    <h1>${safe(p.name)}</h1>
    ${priceMarkup(p)}
    <p class="product-page-description">${safe(p.description||"منتج مصنوع بعناية في خشابيتا CNC.")}</p>
    <div class="product-page-divider"></div>
    <dl class="product-page-specs">
     <div><dt>كود المنتج</dt><dd>${safe(p.sku||"—")}</dd></div>
     ${p.dimensions?`<div><dt>المقاس</dt><dd>${safe(p.dimensions)}</dd></div>`:""}
     <div><dt>الخامة</dt><dd>${safe(p.material||"خشب MDF")}</dd></div>
    </dl>
    <div class="product-page-badges">
     ${isOfferProduct(p)?`<span class="product-page-discount">خصم ${offerDiscount(p)}٪</span>`:""}
     <span class="muted">تصميم وتنفيذ أحمد خشابيتا</span>
    </div>
    ${videoLinks?`<div class="product-page-video-links">${videoLinks}</div>`:""}
    <div class="product-page-actions">
     ${orderButtonMarkup(p,"اطلب المنتج على واتساب","btn wa",true)}
     <button type="button" class="btn light modal-share-link" id="copyProductLink">نسخ رابط المنتج</button>
    </div>
   </article>
  </div>
  ${relatedProductsMarkup(p)}
  `;
 $("productGalleryPrev")?.addEventListener("click",()=>changeImage(-1));
 $("productGalleryNext")?.addEventListener("click",()=>changeImage(1));
 const mainImage=$("productPageContent").querySelector(".product-page-main-image");
 let touchStartX=0;
 mainImage?.addEventListener("touchstart",e=>{touchStartX=e.changedTouches[0]?.clientX||0;},{passive:true});
 mainImage?.addEventListener("touchend",e=>{
  const touchEndX=e.changedTouches[0]?.clientX||0;
  const swipeDistance=touchEndX-touchStartX;
  if(Math.abs(swipeDistance)>45)changeImage(swipeDistance<0?1:-1);
 },{passive:true});
 $("productPageContent").querySelectorAll("[data-image-index]").forEach(button=>button.addEventListener("click",()=>{
  const nextIndex=Number(button.dataset.imageIndex);
  imageChangeDirection=nextIndex>=activeImageIndex?1:-1;
  activeImageIndex=nextIndex;
  renderDetails();
 }));
 $("copyProductLink")?.addEventListener("click",e=>copyProductLink(p.id,e.currentTarget));
}
function changeImage(delta){
 const count=productImages(activeProduct).length;
 if(!count)return;
 imageChangeDirection=delta>0?1:-1;
 activeImageIndex=(activeImageIndex+delta+count)%count;
 renderDetails();
}
$("productBack").addEventListener("click",closeDetails);
function handleProductOpen(e){
 const button=e.target.closest("[data-open]");
 if(button)openDetails(button.dataset.open);
}
$("products").addEventListener("click",handleProductOpen);
$("productPageContent").addEventListener("click",handleProductOpen);
$("offerProducts")?.addEventListener("click",handleProductOpen);
function showCatalogPage(){
 setCatalogVisibility(true);
 activeProduct=null;
 deepLinkHandled=false;
 document.title=CATALOG_PAGE_TITLE;
 const url=new URL(window.location.href);
 if(url.searchParams.has("product")){
  url.searchParams.delete("product");
  window.history.replaceState({khashabitaCatalog:true},"",url.pathname+url.search+url.hash);
 }
 window.scrollTo({top:0,behavior:"smooth"});
}
function closeDetails(){
 if(!activeProduct)return;
 const state=window.history.state;
 if(state?.khashabitaProductPage&&!state.direct){
  window.history.back();
  return;
 }
 showCatalogPage();
}
window.addEventListener("popstate",()=>{
 const productId=new URLSearchParams(window.location.search).get("product");
 if(productId){
  const product=products.find(item=>item.id===productId);
  if(product){
   deepLinkHandled=true;
   openDetails(product.id,{fromHistory:true});
   return;
  }
 }
 if(!$("productPage").classList.contains("hidden")){
  setCatalogVisibility(true);
  activeProduct=null;
  deepLinkHandled=false;
  document.title=CATALOG_PAGE_TITLE;
 }
});
document.addEventListener("keydown",e=>{
 if(e.key==="Escape"&&!$("productPage").classList.contains("hidden"))closeDetails();
 if($("productPage").classList.contains("hidden"))return;
 if(e.key==="ArrowLeft")changeImage(1);
 if(e.key==="ArrowRight")changeImage(-1);
});

// ===== إحصائيات المنتجات والتواصل =====
const SUPABASE_REST_URL = "https://heswhtppyiboxbccgoag.supabase.co/rest/v1";
const SUPABASE_PUBLIC_KEY = "sb_publishable_yFWjEhFpJXvXzQpBNkGX3Q_i1EdFM3o";

async function callStatsRpc(functionName, payload = {}) {
  const response = await fetch(`${SUPABASE_REST_URL}/rpc/${functionName}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": SUPABASE_PUBLIC_KEY,
      "Authorization": `Bearer ${SUPABASE_PUBLIC_KEY}`
    },
    body: JSON.stringify(payload)
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.message || result?.hint || `فشل طلب الإحصائيات (${response.status})`);
  return result;
}

// Country-only analytics: the geolocation provider sees the visitor IP to
// resolve the country; only country code/name and aggregate counts reach Supabase.
const COUNTRY_CACHE_KEY = "khashabita-country-cache-v2";
let activeDailyVisitRange = 7;
const COUNTRY_VISIT_KEY_PREFIX = "khashabita-country-visit:";

function localDayKey() {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth()+1).padStart(2,"0"), String(now.getDate()).padStart(2,"0")].join("-");
}

async function resolveVisitorCountry() {
  try {
    const cached = JSON.parse(localStorage.getItem(COUNTRY_CACHE_KEY) || "null");
    if (cached && cached.expiresAt > Date.now() && /^[A-Z]{2}$/.test(cached.code) && cached.name) {
      return { code: cached.code, name: cached.name };
    }
  } catch (_) {}

  const response = await fetch("https://get.geojs.io/v1/ip/geo.json", {
    method: "GET",
    headers: { "Accept": "application/json" },
    cache: "no-store"
  });
  if (!response.ok) throw new Error("تعذر تحديد الدولة");
  const geo = await response.json();
  const code = String(geo?.country_code || "").trim().toUpperCase();
  const name = String(geo?.country || "").trim().slice(0,100);
  if (!/^[A-Z]{2}$/.test(code) || !name) throw new Error("بيانات الدولة غير مكتملة");

  const country = { code, name };
  try {
    localStorage.setItem(COUNTRY_CACHE_KEY, JSON.stringify({
      ...country,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000
    }));
  } catch (_) {}
  return country;
}

async function trackVisitorCountry() {
  const visitKey = COUNTRY_VISIT_KEY_PREFIX + localDayKey();
  try {
    if (localStorage.getItem(visitKey) === "1") return;
  } catch (_) {}

  try {
    const country = await resolveVisitorCountry();
    await callStatsRpc("record_country_visit", {
      p_country_code: country.code,
      p_country_name: country.name
    });
    try { localStorage.setItem(visitKey, "1"); } catch (_) {}
  } catch (err) {
    console.warn("Country visit tracking:", err);
  }
}

function countryFlag(code) {
  return String(code || "").toUpperCase().replace(/[A-Z]/g, letter =>
    String.fromCodePoint(127397 + letter.charCodeAt(0))
  );
}

function renderCountryStats(items) {
  const target = $("countryStats");
  if (!target) return;
  if (!Array.isArray(items) || !items.length) {
    target.innerHTML = '<div class="country-stats-empty">لسه مفيش زيارات مسجلة حسب الدولة.</div>';
    return;
  }

  const rows = items.map(item => ({
    code: /^[A-Z]{2}$/.test(String(item.country_code || "").toUpperCase()) ? String(item.country_code).toUpperCase() : "",
    name: String(item.country_name || "دولة غير محددة"),
    visits: Math.max(0, Number(item.visits ?? item.visit_count ?? item.count ?? 0))
  })).filter(item => item.visits > 0).sort((a,b) => b.visits-a.visits);
  const maxVisits = Math.max(1, ...rows.map(item => item.visits));
  const total = rows.reduce((sum,item) => sum+item.visits,0);
  if (!rows.length) {
    target.innerHTML = '<div class="country-stats-empty">لسه مفيش زيارات مسجلة حسب الدولة.</div>';
    return;
  }
  target.innerHTML = rows.map(item => {
    const share = total ? item.visits / total * 100 : 0;
    const width = Math.max(2, item.visits / maxVisits * 100);
    return `<div class="country-stat-row">
      <div class="country-stat-label">
        <span class="country-stat-flag" aria-hidden="true">${countryFlag(item.code)}</span>
        <span>${safe(item.name)}</span>
        <b>${item.visits.toLocaleString("ar-EG")}</b>
      </div>
      <span class="country-stat-share">${share.toLocaleString("ar-EG",{maximumFractionDigits:1})}٪</span>
      <div class="country-stat-track"><i style="width:${width}%"></i></div>
    </div>`;
  }).join("");
}

function formatDailyVisitDate(value, compact = false) {
  const date = new Date(String(value || "") + "T12:00:00");
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("ar-EG", compact
    ? { day: "numeric" }
    : { day: "numeric", month: "short" });
}

function renderDailyVisitStats(items) {
  const target = $("dailyVisitsChart");
  if (!target) return;

  const rows = Array.isArray(items) ? items.map(item => ({
    date: String(item.visit_date || ""),
    visits: Math.max(0, Number(item.visits || 0))
  })) : [];

  if (!rows.length) {
    target.innerHTML = '<div class="daily-visits-empty">لا توجد بيانات زيارات في الفترة دي لسه.</div>';
    $("dailyVisitsTotal").textContent = "0";
    $("dailyVisitsPeak").textContent = "—";
    $("dailyVisitsAverage").textContent = "0";
    return;
  }

  const maxVisits = Math.max(1, ...rows.map(item => item.visits));
  const totalVisits = rows.reduce((sum, item) => sum + item.visits, 0);
  const peak = rows.reduce((best, item) => item.visits > best.visits ? item : best, rows[0]);
  const range = rows.length;
  const compactLabels = range > 10;

  $("dailyVisitsTotal").textContent = totalVisits.toLocaleString("ar-EG");
  $("dailyVisitsPeak").textContent = peak.visits
    ? `${formatDailyVisitDate(peak.date)} · ${peak.visits.toLocaleString("ar-EG")}`
    : "—";
  $("dailyVisitsAverage").textContent = (totalVisits / Math.max(1, range)).toLocaleString("ar-EG", {
    maximumFractionDigits: 1
  });

  target.innerHTML = `<div class="daily-visits-bars" role="list" aria-label="عدد الزيارات يوميًا">${rows.map((item, index) => {
    const height = item.visits ? Math.max(4, item.visits / maxVisits * 100) : 0;
    const showLabel = !compactLabels || index % 5 === 0 || index === rows.length - 1;
    const label = formatDailyVisitDate(item.date, compactLabels);
    const fullDate = formatDailyVisitDate(item.date);
    return `<div class="daily-visits-bar-item" role="listitem" title="${fullDate}: ${item.visits.toLocaleString("ar-EG")} زيارة">
      <span class="daily-visits-bar-value">${item.visits ? item.visits.toLocaleString("ar-EG") : ""}</span>
      <div class="daily-visits-bar-track"><i style="height:${height}%"></i></div>
      <span class="daily-visits-bar-date">${showLabel ? safe(label) : "&nbsp;"}</span>
    </div>`;
  }).join("")}</div>`;
}

async function loadDailyVisitStats() {
  const target = $("dailyVisitsChart");
  if (!target || !isAdmin()) return;
  target.innerHTML = '<div class="daily-visits-empty">جاري تحميل حركة الزيارات...</div>';
  try {
    const rows = await callStatsRpc("get_daily_site_visits", { p_days: activeDailyVisitRange });
    renderDailyVisitStats(rows);
  } catch (err) {
    console.warn("Daily visit analytics:", err);
    target.innerHTML = '<div class="daily-visits-empty">شغّل ملف supabase/daily_visits_analytics.sql مرة واحدة لتفعيل الرسم البياني.</div>';
  }
}

document.querySelectorAll("[data-daily-visits-range]").forEach(button => {
  button.addEventListener("click", () => {
    const days = Number(button.dataset.dailyVisitsRange);
    if (![7, 30].includes(days) || days === activeDailyVisitRange) return;
    activeDailyVisitRange = days;
    document.querySelectorAll("[data-daily-visits-range]").forEach(item => {
      const selected = Number(item.dataset.dailyVisitsRange) === days;
      item.classList.toggle("active", selected);
      item.setAttribute("aria-pressed", String(selected));
    });
    loadDailyVisitStats();
  });
});

function trackProductView(productId) {
  if (!productId) return;
  callStatsRpc("track_product_view", { p_product_id: String(productId) })
    .catch(err => console.warn("Product view tracking:", err));
}

document.addEventListener("click", event => {
  const link = event.target.closest("[data-track-whatsapp]");
  if (!link) return;
  const productId = link.dataset.trackWhatsapp;
  if (productId) {
    callStatsRpc("track_whatsapp_click", { p_product_id: String(productId) })
      .catch(err => console.warn("WhatsApp click tracking:", err));
  }
}, true);

async function loadAdminStats() {
  const status = $("statsStatus");
  if (!status || !isAdmin() || $("analyticsPanel")?.classList.contains("hidden")) return;
  status.textContent = "جاري تحديث الإحصائيات...";
  try {
    const stats = await callStatsRpc("get_khashabita_stats");
    const views = Array.isArray(stats.product_views) ? stats.product_views : [];
    const clicks = Array.isArray(stats.whatsapp_clicks) ? stats.whatsapp_clicks : [];
    const totalViews = views.reduce((sum, item) => sum + Number(item.count || 0), 0);
    const totalClicks = clicks.reduce((sum, item) => sum + Number(item.count || 0), 0);
    $("statVisits").textContent = Number(stats.visits || 0).toLocaleString("ar-EG");
    $("statProducts").textContent = products.length.toLocaleString("ar-EG");
    $("statWhatsapp").textContent = totalClicks.toLocaleString("ar-EG");
    $("statViews").textContent = totalViews.toLocaleString("ar-EG");

    const renderTop = (items, targetId, emptyText) => {
      const target = $(targetId);
      const top = [...items].sort((a,b) => Number(b.count||0)-Number(a.count||0)).slice(0,5);
      target.innerHTML = top.length ? top.map((item,index) => {
        const product = products.find(p => p.id === item.product_id);
        const name = product ? product.name : `منتج محذوف (${item.product_id})`;
        return `<div class="stats-list-row"><span>${index+1}. ${safe(name)}</span><b>${Number(item.count||0).toLocaleString("ar-EG")}</b></div>`;
      }).join("") : emptyText;
    };
    renderTop(views, "topViewedProducts", "لا توجد مشاهدات مسجلة للمنتجات حتى الآن.");
    renderTop(clicks, "topWhatsappProducts", "لا توجد ضغطات واتساب مسجلة حتى الآن.");
    await loadDailyVisitStats();
    try {
      const countries = await callStatsRpc("get_country_visit_stats");
      renderCountryStats(countries);
    } catch (countryError) {
      console.warn("Country analytics:", countryError);
      const countryTarget = $("countryStats");
      if (countryTarget) countryTarget.innerHTML = '<div class="country-stats-empty">شغّل ملف supabase/country_analytics.sql مرة واحدة لتفعيل إحصائيات الدول.</div>';
    }
    status.textContent = "تم تحديث الإحصائيات بنجاح.";
  } catch (err) {
    console.error("Admin analytics:", err);
    status.textContent = "تعذر تحميل الإحصائيات. تأكد من تشغيل كود SQL الخاص بالإحصائيات في Supabase.";
  }
}

$("refreshStats")?.addEventListener("click", loadAdminStats);

// ===== تنظيم أقسام لوحة الإدارة =====
function closeAdminSections() {
  ["analyticsPanel", "seasonAdminPanel"].forEach(id => $(id)?.classList.add("hidden"));
  document.querySelectorAll("[data-admin-section]").forEach(button => {
    button.setAttribute("aria-expanded", "false");
    button.classList.remove("active");
  });
}

document.querySelectorAll("[data-admin-section]").forEach(button => {
  button.addEventListener("click", () => {
    if (!isAdmin()) return;
    const targetId = button.dataset.adminSection;
    const target = $(targetId);
    if (!target) return;
    const wasOpen = !target.classList.contains("hidden");
    closeAdminSections();
    if (wasOpen) return;

    target.classList.remove("hidden");
    button.setAttribute("aria-expanded", "true");
    button.classList.add("active");
    if (targetId === "analyticsPanel") loadAdminStats();
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  });
});

document.querySelectorAll("[data-admin-close]").forEach(button => {
  button.addEventListener("click", () => {
    const targetId = button.dataset.adminClose;
    $(targetId)?.classList.add("hidden");
    const trigger = document.querySelector(`[data-admin-section="${targetId}"]`);
    trigger?.setAttribute("aria-expanded", "false");
    trigger?.classList.remove("active");
  });
});


// ===== عداد زيارات خشابيتا =====
async function updateVisitorCounter() {
  const counter = $("visitorCount");
  if (!counter) return;

  callStatsRpc("increment_daily_site_visit").catch(err => {
    console.warn("Daily visit tracking:", err);
  });

  try {
    const { data, error } = await fetch("https://heswhtppyiboxbccgoag.supabase.co/rest/v1/rpc/increment_site_visits", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": "sb_publishable_yFWjEhFpJXvXzQpBNkGX3Q_i1EdFM3o",
        "Authorization": "Bearer sb_publishable_yFWjEhFpJXvXzQpBNkGX3Q_i1EdFM3o"
      },
      body: "{}"
    }).then(async response => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "تعذر تحديث عداد الزيارات");
      return { data: result, error: null };
    });

    if (error) throw error;
    const total = Number(data);
    if (!Number.isFinite(total)) throw new Error("قيمة العداد غير صالحة");
    counter.textContent = total.toLocaleString("ar-EG");
    counter.setAttribute("aria-label", `إجمالي زيارات الموقع: ${total}`);
  } catch (err) {
    console.error("Visitor counter:", err);
    counter.textContent = "—";
    counter.title = "عداد الزيارات غير متاح مؤقتًا";
  }
}
