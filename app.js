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

const catalogRuntime = window.__KHASHABITA_RUNTIME__ = {
 started: true, firebaseInitialized: true, productsListenerStarted: false,
 productsSnapshotReceived: false, productsCount: null, lastError: null
};
function showCatalogRuntimeError(stage, error, headline = "تعذر تحميل المنتجات") {
 const detail = String(error?.code || error?.message || error || "سبب غير معروف").slice(0, 260);
 catalogRuntime.lastError = { stage, detail, at: new Date().toISOString() };
 console.error("[Khashabita catalogue]", stage, error);
 const target = $("products");
 if (!target) return;
 const box = document.createElement("div");
 box.className = "empty catalog-runtime-error";
 box.style.cssText = "padding:24px 16px;line-height:1.9;background:#fff4f4;border:1px solid #f3b9b9;border-radius:14px;color:#842029;margin:12px 0";
 const title = document.createElement("strong");
 title.textContent = headline;
 const message = document.createElement("small");
 message.style.cssText = "display:block;margin-top:8px;direction:ltr;overflow-wrap:anywhere;font-family:monospace";
 message.textContent = stage + ": " + detail;
 const retry = document.createElement("button");
 retry.type = "button";
 retry.textContent = "إعادة المحاولة";
 retry.style.cssText = "margin-top:12px;background:#082e70;color:#fff;border-radius:10px;padding:9px 16px";
 retry.addEventListener("click", () => location.reload());
 box.append(title, message, retry);
 target.replaceChildren(box);
}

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
  "christmas": { name: "الكريسماس", symbol: "❄", eyebrow: "كل عام وأنتم بخير", title: "الكريسماس نوّر ورشتنا!", subtitle: "سانتا والهدايا والثلوج.. موسم مليان فرحة وبهجة", colors: ["#082844", "#167c72", "#dff5ff"] },
  "new-year": { name: "رأس السنة", symbol: "❄", eyebrow: "كل عام وأنتم بخير", title: "رأس السنة 2027", subtitle: "بمناسبة سنة جديدة مليانة نجاح وإبداع وفرحة", colors: ["#061c50", "#0c5b9b", "#dceeff"] },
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

function buildChristmasHeroGarlandSVG() {
 return `<div class="season-winter-garland" aria-hidden="true">
 <svg viewBox="0 0 1200 132" preserveAspectRatio="none" role="presentation">
  <path d="M-15 22Q155 100 310 88T610 87 900 88 1215 20" fill="none" stroke="#163f2c" stroke-width="22" stroke-linecap="round"/>
  <path d="M-15 18Q155 96 310 84T610 83 900 84 1215 16" fill="none" stroke="#26804b" stroke-width="12" stroke-linecap="round"/>
  <path d="M-15 12Q155 90 310 78T610 77 900 78 1215 10" fill="none" stroke="#65ad67" stroke-width="4" stroke-linecap="round" opacity=".9"/>
  <g fill="none" stroke="#0f542e" stroke-width="5" stroke-linecap="round"><path d="M48 31l-22-19m34 26-5-28m15 32 15-22m65 32-28-18m40 25-3-32m20 37 18-24m67 28-29-21m43 27 2-31m17 30 20-21m58 19-29-19m46 24 7-28m12 27 18-20m55 21-27-19m41 25 6-32m13 34 20-22"/><path d="M725 80l-23-20m40 26 1-29m15 30 18-20m65 19-25-19m40 25 5-30m16 32 18-22m52 22-25-18m42 23 7-29m13 31 18-22m60-30-26-18m42 23 6-28m15 30 18-19"/></g>
  <g fill="#d9f6ff" opacity=".96"><path d="M8 49q20 10 39 11M168 91q18 7 34 8M380 89q16 2 32 1M795 88q17 2 36-1M1012 72q20-5 37-12" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none"/></g>
  <g fill="#ed354a" stroke="#ffd2a0" stroke-width="3"><circle cx="110" cy="56" r="8"/><circle cx="270" cy="83" r="7"/><circle cx="470" cy="84" r="8"/><circle cx="740" cy="84" r="8"/><circle cx="948" cy="67" r="8"/><circle cx="1115" cy="44" r="8"/></g>
  <g fill="#ffd86d" stroke="#fff1c5" stroke-width="2"><circle cx="185" cy="72" r="7"/><circle cx="365" cy="84" r="7"/><circle cx="570" cy="84" r="7"/><circle cx="850" cy="81" r="7"/><circle cx="1035" cy="57" r="7"/></g>
  <g fill="#fff"><path d="M210 67l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/><path d="M655 78l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/><path d="M990 55l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/></g>
  <g transform="translate(600 81)"><path d="M-7 0Q-95-70-115-19q-8 46 108 34Z" fill="#d92743" stroke="#ffb4ad" stroke-width="5"/><path d="M7 0Q95-70 115-19q8 46-108 34Z" fill="#ec344f" stroke="#ffb4ad" stroke-width="5"/><path d="M-13 2-33 57l37-17 29 17L13 2Z" fill="#c31c37" stroke="#ffb4ad" stroke-width="4"/><ellipse cx="0" cy="-2" rx="18" ry="15" fill="#f9c0b6" stroke="#fff0d2" stroke-width="4"/></g>
 </svg></div>`;
}

function buildSeasonBannerOrnaments(seasonKey) {
  const lights = `<div class="season-light-garland"><span class="season-light-wire"></span>${buildSeasonLights()}</div>`;
  const pine = `<div class="season-evergreen season-evergreen-left"><svg viewBox="0 0 300 150"><path d="M-10 120Q65 75 145 35T310 5M20 108l-9-28 26 15m-7-19-4-28 23 23m-1-11 8-28 10 31m8-14 17-28 1 34m16-19 23-21-9 37m-1-13 29-15-16 35m18-13 31-6-24 27" fill="none" stroke="#d9f3ff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg></div><div class="season-evergreen season-evergreen-right"><svg viewBox="0 0 300 150"><path d="M-10 120Q65 75 145 35T310 5M20 108l-9-28 26 15m-7-19-4-28 23 23m-1-11 8-28 10 31m8-14 17-28 1 34m16-19 23-21-9 37m-1-13 29-15-16 35m18-13 31-6-24 27" fill="none" stroke="#d9f3ff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`;

  if (seasonKey === "christmas") {
    return `${pine}${lights}${buildChristmasHeroGarlandSVG()}<div class="season-banner-ornaments">❄ ✦ ❄ ✧ ❄</div>`;
  }
  if (seasonKey === "new-year") {
    return `${pine}${lights}${buildChristmasHeroGarlandSVG()}<div class="season-banner-ornaments">❄ ❅ ❄ ❅ ❄ ❅</div>`;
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
    return `${buildSeason3DTopTrim(seasonKey)}<div class="season-heart-garland">♡　♥　♡　♥　♡　♥　♡</div><div class="season-floral-vine season-floral-left">♡　♥　♡　♥</div><div class="season-floral-vine season-floral-right">♥　♡　♥　♡</div>`;
  }
  if (seasonKey === "mothers-day") {
    return `${buildSeason3DTopTrim(seasonKey)}<div class="season-floral-vine season-floral-left">❀　✿　❀　✿　❀</div><div class="season-floral-vine season-floral-right">✿　❀　✿　❀　✿</div>`;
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
 return `<svg viewBox="0 0 170 190" role="presentation" aria-hidden="true">
 <defs>
  <linearGradient id="snow-body-kh-v2" x1=".15" y1="0" x2=".85" y2="1"><stop stop-color="#fff"/><stop offset=".5" stop-color="#f3fbff"/><stop offset="1" stop-color="#b7d9ec"/></linearGradient>
  <linearGradient id="snow-hat-kh-v2" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#233e68"/><stop offset=".5" stop-color="#0c2348"/><stop offset="1" stop-color="#08162f"/></linearGradient>
  <linearGradient id="snow-scarf-kh-v2" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ff6578"/><stop offset=".55" stop-color="#d72c50"/><stop offset="1" stop-color="#8b183b"/></linearGradient>
  <linearGradient id="snow-nose-kh-v2" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffcf7c"/><stop offset="1" stop-color="#e36c22"/></linearGradient>
  <filter id="snow-shadow-kh-v2" x="-30%" y="-25%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>
 </defs>
 <ellipse cx="84" cy="181" rx="66" ry="7" fill="#296188" opacity=".22" filter="url(#snow-shadow-kh-v2)"/>
 <ellipse cx="84" cy="126" rx="51" ry="51" fill="url(#snow-body-kh-v2)" stroke="#b7d9eb" stroke-width="2.5"/>
 <ellipse cx="84" cy="63" rx="36" ry="36" fill="url(#snow-body-kh-v2)" stroke="#c8e6f4" stroke-width="2.5"/>
 <path d="M53 50q8-27 31-27 25 0 34 28" fill="none" stroke="#fff" stroke-width="6" opacity=".65" stroke-linecap="round"/>
 <path d="M51 114q14 10 31 7m-25 10q9 9 22 6" fill="none" stroke="#fff" stroke-width="4" opacity=".55" stroke-linecap="round"/>
 <path d="M48 31h75l-7-12H55Z" fill="url(#snow-hat-kh-v2)" stroke="#061a38" stroke-width="2.5"/>
 <path d="M59 18l3-29q2-8 12-8h25q12 0 14 9l3 28Z" fill="url(#snow-hat-kh-v2)" stroke="#081b39" stroke-width="3"/>
 <path d="M60 7h53l2 11H59Z" fill="#e43b54" stroke="#ffd0d5" stroke-width="1.5"/>
 <path d="M67-4q22 8 39 0" fill="none" stroke="#6c8bb0" stroke-width="3" opacity=".55"/>
 <path d="M106 18q18-8 22 5-11 7-22 0Z" fill="#fff" opacity=".95"/>
 <path d="M61 57q9-7 18-2m12 0q9-7 18 2" fill="none" stroke="#5c7184" stroke-width="3.5" stroke-linecap="round"/>
 <ellipse cx="70" cy="66" rx="5.2" ry="6.8" fill="#172b3c"/><ellipse cx="101" cy="66" rx="5.2" ry="6.8" fill="#172b3c"/>
 <circle cx="72" cy="64" r="2.2" fill="#fff"/><circle cx="103" cy="64" r="2.2" fill="#fff"/>
 <path d="M84 72l24 7-25 9Z" fill="url(#snow-nose-kh-v2)" stroke="#d46e2e" stroke-width="1.5"/>
 <g fill="#f18b97" opacity=".52"><ellipse cx="56" cy="83" rx="9" ry="5"/><ellipse cx="112" cy="83" rx="9" ry="5"/></g>
 <path d="M70 91q14 13 29 0" fill="none" stroke="#60798d" stroke-width="3" stroke-linecap="round"/>
 <circle cx="78" cy="96" r="1.6" fill="#60798d"/><circle cx="84" cy="98" r="1.6" fill="#60798d"/><circle cx="90" cy="96" r="1.6" fill="#60798d"/>
 <path d="M47 98q37 15 75 0l-5 18q-33 17-66 0Z" fill="url(#snow-scarf-kh-v2)" stroke="#a51e43" stroke-width="2"/>
 <path d="M106 110l19 34-14 7-18-33Z" fill="url(#snow-scarf-kh-v2)" stroke="#a51e43" stroke-width="2"/>
 <path d="M48 106q34 13 71 0" fill="none" stroke="#ffb0b7" stroke-width="3"/>
 <path d="M111 141l-2 8m8-11-1 9m7-12-1 8" stroke="#fff0d8" stroke-width="2" stroke-linecap="round"/>
 <g fill="#243b55" stroke="#91b7cf" stroke-width="1"><circle cx="84" cy="125" r="4.5"/><circle cx="84" cy="143" r="4.5"/><circle cx="84" cy="160" r="4.5"/></g>
 <path d="M42 119 20 102m8 7-2-14m-6 8-10-3m112 20 23-18m-8 8 1-14m7 8 10-4" fill="none" stroke="#8b5b3a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
 <path d="M11 100l-5-7m6 8 8-2m121-2 7-7m-7 8-8-1" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
 <g fill="#fff"><path d="M25 42l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/><path d="M143 76l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/><circle cx="30" cy="132" r="2"/><circle cx="139" cy="38" r="2.5"/></g>
 </svg>`;
}

function buildSantaSocialSVG() {
 return `<svg viewBox="0 0 190 214" role="presentation" aria-hidden="true">
 <defs>
  <linearGradient id="santa-coat-kh" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ff8585"/><stop offset=".48" stop-color="#e42d4d"/><stop offset="1" stop-color="#8c1736"/></linearGradient>
  <linearGradient id="santa-skin-kh" x1=".1" y1="0" x2=".85" y2="1"><stop stop-color="#ffe9d2"/><stop offset=".6" stop-color="#f2b692"/><stop offset="1" stop-color="#cf8066"/></linearGradient>
  <linearGradient id="santa-fur-kh" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#cfe6f0"/></linearGradient>
  <linearGradient id="santa-boots-kh" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#52657b"/><stop offset="1" stop-color="#172b42"/></linearGradient>
  <filter id="santa-shadow-kh" x="-30%" y="-30%" width="160%" height="170%"><feGaussianBlur stdDeviation="3"/></filter>
 </defs>
 <ellipse cx="94" cy="203" rx="69" ry="8" fill="#164669" opacity=".22" filter="url(#santa-shadow-kh)"/>
 <path d="M66 171l-2 24-20 5q-8 3-4 9 3 5 31 3 16-1 17-8l-2-31Zm43 0 3 24 20 5q8 3 4 9-3 5-31 3-16-1-17-8l2-31Z" fill="url(#santa-boots-kh)" stroke="#182d43" stroke-width="2.5"/>
 <path d="M42 201q17 5 38-1m38 1q18 5 28 0" fill="none" stroke="#c5e0ec" stroke-width="3" stroke-linecap="round"/>
 <path d="M48 180q-9-34 6-59 13-21 41-22 31 1 45 23 14 25 4 58-47 18-96 0Z" fill="url(#santa-coat-kh)" stroke="#9f1d3b" stroke-width="3"/>
 <path d="M70 108q25 29 51 0" fill="none" stroke="url(#santa-fur-kh)" stroke-width="13" stroke-linecap="round"/>
 <path d="M93 130v43" stroke="#f9d87b" stroke-width="3" stroke-linecap="round"/>
 <g fill="#ffe7a8" stroke="#a76a3d" stroke-width="1.4"><circle cx="94" cy="145" r="4"/><circle cx="94" cy="161" r="4"/></g>
 <path d="M51 174q43 14 94 0" fill="none" stroke="#f5fcff" stroke-width="10" stroke-linecap="round"/>
 <path d="M59 119Q42 112 30 91l12-10q18 20 32 23Z" fill="url(#santa-coat-kh)" stroke="#9f1d3b" stroke-width="3"/>
 <path d="M30 94q-9-1-11-10l-3-12q-1-7 5-8 5 0 7 8l2-16q1-7 7-6 6 1 5 8l1-11q1-6 7-5 6 2 4 9l-1 15q7-7 11-2 4 5-2 11L48 91q-8 8-18 3Z" fill="url(#santa-skin-kh)" stroke="#bd795e" stroke-width="2"/>
 <path d="M31 92q8 6 16-1" fill="none" stroke="#f7fdff" stroke-width="8" stroke-linecap="round"/>
 <path d="M128 120q18 8 23 27l-13 11q-16-12-22-25Z" fill="url(#santa-coat-kh)" stroke="#9f1d3b" stroke-width="3"/>
 <g transform="translate(137 146)"><path d="M0 9h32v30H0Z" fill="#2485c4" stroke="#f2fcff" stroke-width="2"/><path d="M13 9h7v30h-7Z" fill="#f6fcff"/><path d="M0 20h32v6H0Z" fill="#f6fcff"/><path d="M16 10Q-1 3 5-5q8-5 13 12Q26-9 33-2q4 8-17 12Z" fill="#ef5a79" stroke="#fff" stroke-width="1.5"/></g>
 <ellipse cx="49" cy="76" rx="11" ry="14" fill="url(#santa-skin-kh)" stroke="#c78364" stroke-width="2"/><ellipse cx="141" cy="76" rx="11" ry="14" fill="url(#santa-skin-kh)" stroke="#c78364" stroke-width="2"/>
 <path d="M55 61q1-34 40-35 39 1 43 34l-4 35q-6 31-39 32-33-2-38-32Z" fill="url(#santa-skin-kh)" stroke="#c17a5d" stroke-width="2.5"/>
 <path d="M67 63q8-8 18-1m18 0q11-8 20 1" fill="none" stroke="#724838" stroke-width="4.5" stroke-linecap="round"/>
 <ellipse cx="79" cy="73" rx="9" ry="11" fill="#fff"/><ellipse cx="112" cy="73" rx="9" ry="11" fill="#fff"/>
 <ellipse cx="81" cy="74" rx="4.7" ry="6" fill="#26394d"/><ellipse cx="110" cy="74" rx="4.7" ry="6" fill="#26394d"/>
 <circle cx="82" cy="71" r="2.2" fill="#fff"/><circle cx="111" cy="71" r="2.2" fill="#fff"/>
 <ellipse cx="96" cy="88" rx="12" ry="9.5" fill="#e88476" stroke="#c97968" stroke-width="1.5"/>
 <ellipse cx="61" cy="91" rx="8" ry="5" fill="#ef9187" opacity=".55"/><ellipse cx="130" cy="91" rx="8" ry="5" fill="#ef9187" opacity=".55"/>
 <path d="M96 97q-16-18-30-7-10 8-1 17 10 10 29 0 4-3 2-10 3 7 9 10 19 10 28 0 8-9-2-17-15-11-31 7Z" fill="#fff" stroke="#d1e6ef" stroke-width="2"/>
 <path d="M60 99q-9 8-2 20 6 14 21 12 7 12 18 9 12 3 19-9 15 2 20-13 4-12-5-19-7 17-22 15-10 14-20 3-11 10-21-3-13 3-18-15Z" fill="url(#santa-fur-kh)" stroke="#c5dce8" stroke-width="2"/>
 <path d="M51 55Q36 17 74 7 111-4 135 20 146 32 139 53 112 39 82 43 62 45 51 55Z" fill="url(#santa-coat-kh)" stroke="#9f1d3b" stroke-width="3"/>
 <path d="M53 49q41-20 87-4 8 8-1 17-45-12-87 5-8-8 1-18Z" fill="url(#santa-fur-kh)" stroke="#c8e0eb" stroke-width="2"/>
 <path d="M67 20q23-16 48-3" fill="none" stroke="#ffb7b6" stroke-width="4" stroke-linecap="round"/>
 <circle cx="139" cy="24" r="13" fill="url(#santa-fur-kh)" stroke="#c6dce7" stroke-width="2"/>
 <g fill="#fff"><path d="M25 133l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/><path d="M163 77l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/><circle cx="154" cy="47" r="2.5"/><circle cx="37" cy="119" r="2"/></g>
 </svg>`;
}

function buildChristmasTreeSocialSVG() {
 return `<svg viewBox="0 0 180 210" role="presentation" aria-hidden="true">
 <defs>
  <linearGradient id="tree-green-kh" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#77efb5"/><stop offset=".48" stop-color="#11a66e"/><stop offset="1" stop-color="#064b38"/></linearGradient>
  <linearGradient id="tree-star-kh" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".5" stop-color="#d9f5ff"/><stop offset="1" stop-color="#87c5e5"/></linearGradient>
  <filter id="tree-glow-kh" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
 </defs>
 <ellipse cx="90" cy="202" rx="76" ry="7" fill="#285a79" opacity=".2"/>
 <path d="M78 157h25v40H78Z" fill="#805338" stroke="#d3a276" stroke-width="2"/><path d="M85 164v27m12-27v27" stroke="#bd8e60" stroke-width="2"/>
 <path d="M90 19Q79 35 66 49 74 47 81 45 67 61 51 76 62 75 70 72 54 91 34 108 48 106 59 103 43 124 22 143 89 163 158 143 137 124 121 103 132 106 146 108 126 91 110 72 119 75 130 76 114 61 99 45 107 47 115 49 101 34 90 19Z" fill="url(#tree-green-kh)" stroke="#d7fff0" stroke-width="2.5" stroke-linejoin="round"/>
 <path d="M90 29Q77 56 63 71 75 65 86 61 67 93 47 106 67 99 81 91 59 127 39 139 87 153 140 139 118 121 99 91 112 99 132 106 112 82 94 61 104 65 117 71 101 51 90 29Z" fill="#9affc5" opacity=".22"/>
 <path d="M73 52q16 13 34 0M56 83q34 22 69 0M38 116q51 29 104 0M25 145q64 28 131 0" fill="none" stroke="#b9ffda" stroke-width="3" stroke-linecap="round" opacity=".64"/>
 <path d="M78 38q9-7 17 0 7 9 16 6m-67 42q12-9 22 0 17 11 34 3m-61 33q15-10 29 1 22 13 45 3m-83 22q19-9 37 2 31 12 65 0" fill="none" stroke="#f7fdff" stroke-width="6" stroke-linecap="round"/>
 <path d="M50 86l-3 9m-4 33-5 9m86-48 4 8m10 40 6 8" stroke="#eafaff" stroke-width="3" stroke-linecap="round"/>
 <path d="M90 2l7 14 15 2-11 10 3 15-14-7-14 7 3-15-11-10 15-2Z" fill="url(#tree-star-kh)" stroke="#fff" stroke-width="2" filter="url(#tree-glow-kh)"/><circle cx="90" cy="23" r="4" fill="#fff"/>
 <path d="M65 66q31 27 57 8M45 108q43 30 91 3M27 145q59 27 124 0" fill="none" stroke="#ef5772" stroke-width="5" stroke-linecap="round"/>
 <path d="M65 66q31 27 57 8M45 108q43 30 91 3M27 145q59 27 124 0" fill="none" stroke="#ffb5c2" stroke-width="1.5" stroke-linecap="round"/>
 <g stroke="#f7ffff" stroke-width="1.5">
  <circle cx="73" cy="65" r="6.5" fill="#ff758d"/><circle cx="104" cy="54" r="6.5" fill="#74d9ff"/><circle cx="51" cy="96" r="7" fill="#ffd36d"/><circle cx="91" cy="91" r="7" fill="#b39bff"/><circle cx="126" cy="93" r="7" fill="#ff7eab"/><circle cx="67" cy="125" r="7" fill="#68d9ff"/><circle cx="108" cy="128" r="7" fill="#ffe18b"/><circle cx="43" cy="143" r="6" fill="#ff7d83"/><circle cx="138" cy="141" r="6" fill="#9c9dff"/>
 </g>
 <g fill="#fff"><circle cx="71" cy="62" r="2.2"/><circle cx="102" cy="51" r="2.2"/><circle cx="49" cy="93" r="2.2"/><circle cx="89" cy="88" r="2.2"/><circle cx="124" cy="90" r="2.2"/></g>
 <g fill="#faffff" filter="url(#tree-glow-kh)"><circle cx="57" cy="57" r="2.2"/><circle cx="116" cy="73" r="2.2"/><circle cx="37" cy="125" r="2.2"/><circle cx="145" cy="117" r="2.2"/><circle cx="88" cy="143" r="2.3"/></g>
 <g><path d="M7 173h54v26H7Z" fill="#e53555" stroke="#fff" stroke-width="2"/><path d="M29 173h9v26h-9Z" fill="#e9f8ff"/><path d="M7 181h54v5H7Z" fill="#f1fbff"/><path d="M33 174q-21-9-13-17 10-4 17 15 8-19 18-12 5 10-22 14Z" fill="#80e7cb" stroke="#fff" stroke-width="1.5"/><path d="M120 177h52v22h-52Z" fill="#287dc1" stroke="#fff" stroke-width="2"/><path d="M141 177h8v22h-8Z" fill="#fff2ca"/><path d="M120 184h52v5h-52Z" fill="#fff2ca"/><path d="M145 177q-18-10-10-16 9-4 14 14 7-17 16-10 5 8-20 12Z" fill="#ff9ab0" stroke="#fff" stroke-width="1.5"/></g>
 <g fill="#fff"><path d="M16 74l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/><path d="M160 63l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/><circle cx="25" cy="105" r="2.2"/><circle cx="151" cy="97" r="2.4"/></g>
 </svg>`;
}

function buildRamadanPuppetSVG(kind = "boy") {
    return kind === "girl" ? "<svg viewBox=\"0 0 190 244\" role=\"presentation\" aria-hidden=\"true\">\n<defs>\n <linearGradient id=\"girl-skin-kh\" x1=\".1\" y1=\"0\" x2=\".9\" y2=\"1\"><stop stop-color=\"#ffe4ca\"/><stop offset=\".58\" stop-color=\"#eaa27b\"/><stop offset=\"1\" stop-color=\"#bd745b\"/></linearGradient>\n <linearGradient id=\"girl-dress-kh\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"#fff9ec\"/><stop offset=\".55\" stop-color=\"#f9e9d7\"/><stop offset=\"1\" stop-color=\"#e8cbbd\"/></linearGradient>\n <linearGradient id=\"girl-vest-kh\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"#ff788c\"/><stop offset=\".55\" stop-color=\"#d83164\"/><stop offset=\"1\" stop-color=\"#8d1b4a\"/></linearGradient>\n <linearGradient id=\"girl-lantern-kh\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"#fff6a7\"/><stop offset=\".5\" stop-color=\"#f3a62e\"/><stop offset=\"1\" stop-color=\"#b65a17\"/></linearGradient>\n <filter id=\"girl-shadow-kh\" x=\"-30%\" y=\"-25%\" width=\"160%\" height=\"160%\"><feGaussianBlur stdDeviation=\"3\"/></filter>\n</defs>\n<ellipse cx=\"92\" cy=\"235\" rx=\"62\" ry=\"7\" fill=\"#4d6578\" opacity=\".2\" filter=\"url(#girl-shadow-kh)\"/>\n<!-- shoes and ankles -->\n<path d=\"M68 211v12q-14 3-16 9-1 7 19 7 19 0 21-8l-3-20Zm47 0v12q14 3 16 9 1 7-19 7-19 0-21-8l3-20Z\" fill=\"#784c45\" stroke=\"#4f3435\" stroke-width=\"2.5\"/>\n<path d=\"M54 229q17 5 35-1m28 1q17 5 28-1\" fill=\"none\" stroke=\"#ffc6bb\" stroke-width=\"3\" stroke-linecap=\"round\"/>\n<!-- dress -->\n<path d=\"M58 111q18-14 39-13 24 0 39 14l12 91q-54 22-109 0Z\" fill=\"url(#girl-dress-kh)\" stroke=\"#80554a\" stroke-width=\"3\" stroke-linejoin=\"round\"/>\n<path d=\"M58 199q52 18 91 0\" fill=\"none\" stroke=\"#fff\" stroke-width=\"7\" stroke-linecap=\"round\"/>\n<path d=\"M91 111q-3 34 0 89m12-88q13 38 18 81\" fill=\"none\" stroke=\"#ddb9a9\" stroke-width=\"2\" opacity=\".65\"/>\n<!-- floral motifs on dress -->\n<g stroke=\"#d98787\" stroke-width=\"1.2\">\n <g transform=\"translate(74 143)\"><circle cx=\"0\" cy=\"-5\" r=\"4\" fill=\"#f7a0a0\"/><circle cx=\"5\" cy=\"0\" r=\"4\" fill=\"#f7a0a0\"/><circle cx=\"0\" cy=\"5\" r=\"4\" fill=\"#f7a0a0\"/><circle cx=\"-5\" cy=\"0\" r=\"4\" fill=\"#f7a0a0\"/><circle r=\"2.3\" fill=\"#f6d46b\"/></g>\n <g transform=\"translate(120 153)\"><circle cx=\"0\" cy=\"-5\" r=\"4\" fill=\"#d996c9\"/><circle cx=\"5\" cy=\"0\" r=\"4\" fill=\"#d996c9\"/><circle cx=\"0\" cy=\"5\" r=\"4\" fill=\"#d996c9\"/><circle cx=\"-5\" cy=\"0\" r=\"4\" fill=\"#d996c9\"/><circle r=\"2.3\" fill=\"#f6d46b\"/></g>\n <g transform=\"translate(91 178)\"><circle cx=\"0\" cy=\"-5\" r=\"4\" fill=\"#f7a0a0\"/><circle cx=\"5\" cy=\"0\" r=\"4\" fill=\"#f7a0a0\"/><circle cx=\"0\" cy=\"5\" r=\"4\" fill=\"#f7a0a0\"/><circle cx=\"-5\" cy=\"0\" r=\"4\" fill=\"#f7a0a0\"/><circle r=\"2.3\" fill=\"#f6d46b\"/></g>\n <g transform=\"translate(133 188)\"><circle cx=\"0\" cy=\"-4\" r=\"3.5\" fill=\"#94cdbb\"/><circle cx=\"4\" cy=\"0\" r=\"3.5\" fill=\"#94cdbb\"/><circle cx=\"0\" cy=\"4\" r=\"3.5\" fill=\"#94cdbb\"/><circle cx=\"-4\" cy=\"0\" r=\"3.5\" fill=\"#94cdbb\"/><circle r=\"2\" fill=\"#f6d46b\"/></g>\n</g>\n<!-- vest -->\n<path d=\"M63 113l19 9 11 23-8 18-19-15-10-35Zm59 0-18 9-11 23 8 18 20-15 10-35Z\" fill=\"url(#girl-vest-kh)\" stroke=\"#8c204b\" stroke-width=\"2.5\"/>\n<path d=\"M67 116l8-5 12 28-8 8Zm51 0-8-5-12 28 8 8Z\" fill=\"none\" stroke=\"#ffd48c\" stroke-width=\"3\"/>\n<path d=\"M85 147h19\" stroke=\"#ffe4a2\" stroke-width=\"3\" stroke-linecap=\"round\"/>\n<!-- arms, one waving -->\n<path d=\"M63 119q-16 1-24-14l-7-14 11-7q12 12 27 20Z\" fill=\"url(#girl-vest-kh)\" stroke=\"#8c204b\" stroke-width=\"3\"/>\n<path d=\"M35 94q-10-4-14-14l-5-12q-2-7 4-9 6-1 9 7l-1-14q0-7 6-7 6 0 7 7l2-11q2-6 8-4 6 2 4 9l-4 19q8-7 13-1 3 5-4 11L46 95q-5 4-11-1Z\" fill=\"url(#girl-skin-kh)\" stroke=\"#a56852\" stroke-width=\"2.5\"/>\n<path d=\"M32 94q8 5 14-1\" fill=\"none\" stroke=\"#fff2dc\" stroke-width=\"7\" stroke-linecap=\"round\"/>\n<!-- other arm holds fanous -->\n<path d=\"M125 120q19 8 24 26l-12 11q-17-10-23-25Z\" fill=\"url(#girl-vest-kh)\" stroke=\"#8c204b\" stroke-width=\"3\"/>\n<path d=\"M137 148q11-8 19 3l7 11q2 7-4 10-8 2-13-7l-9-9Z\" fill=\"url(#girl-skin-kh)\" stroke=\"#a56852\" stroke-width=\"2.5\"/>\n<!-- face and hair -->\n<path d=\"M51 58Q36 23 58 12q15-12 29-6 16-12 31 0 24-1 29 26 12 18-2 49l-19 21H57Z\" fill=\"#211b26\" stroke=\"#171a22\" stroke-width=\"3\"/>\n<path d=\"M53 55q-1-23 20-30 29-10 53 5 13 11 10 37l-5 30q-6 24-39 27-31-4-37-29Z\" fill=\"url(#girl-skin-kh)\" stroke=\"#9c604d\" stroke-width=\"3\"/>\n<ellipse cx=\"50\" cy=\"75\" rx=\"10\" ry=\"14\" fill=\"url(#girl-skin-kh)\" stroke=\"#9c604d\" stroke-width=\"2\"/>\n<ellipse cx=\"137\" cy=\"75\" rx=\"10\" ry=\"14\" fill=\"url(#girl-skin-kh)\" stroke=\"#9c604d\" stroke-width=\"2\"/>\n<path d=\"M65 54q10-10 20-3m19 0q13-9 22 2\" fill=\"none\" stroke=\"#3b2630\" stroke-width=\"4.5\" stroke-linecap=\"round\"/>\n<ellipse cx=\"79\" cy=\"67\" rx=\"9\" ry=\"11\" fill=\"#fff\"/><ellipse cx=\"112\" cy=\"67\" rx=\"9\" ry=\"11\" fill=\"#fff\"/>\n<ellipse cx=\"81\" cy=\"68\" rx=\"4.5\" ry=\"6\" fill=\"#273246\"/><ellipse cx=\"110\" cy=\"68\" rx=\"4.5\" ry=\"6\" fill=\"#273246\"/>\n<circle cx=\"82\" cy=\"65\" r=\"2\" fill=\"#fff\"/><circle cx=\"111\" cy=\"65\" r=\"2\" fill=\"#fff\"/>\n<path d=\"M91 83q5-5 10 0\" fill=\"none\" stroke=\"#a45d4f\" stroke-width=\"2.5\" stroke-linecap=\"round\"/>\n<path d=\"M86 96q11 12 23 0\" fill=\"none\" stroke=\"#8b4545\" stroke-width=\"3\" stroke-linecap=\"round\"/>\n<ellipse cx=\"63\" cy=\"87\" rx=\"8\" ry=\"4.5\" fill=\"#ed8d91\" opacity=\".55\"/><ellipse cx=\"129\" cy=\"87\" rx=\"8\" ry=\"4.5\" fill=\"#ed8d91\" opacity=\".55\"/>\n<!-- curls, headband and embroidered cap -->\n<g fill=\"#211b26\" stroke=\"#171a22\" stroke-width=\"2\">\n <circle cx=\"56\" cy=\"34\" r=\"13\"/><circle cx=\"70\" cy=\"20\" r=\"13\"/><circle cx=\"86\" cy=\"15\" r=\"13\"/><circle cx=\"103\" cy=\"17\" r=\"13\"/><circle cx=\"120\" cy=\"27\" r=\"13\"/><circle cx=\"139\" cy=\"43\" r=\"12\"/><circle cx=\"49\" cy=\"50\" r=\"10\"/>\n</g>\n<path d=\"M65 37q35-17 68 4\" fill=\"none\" stroke=\"#e9b64f\" stroke-width=\"7\"/>\n<path d=\"M69 36l8-8 8 9m8-12 8 9 8-7m9 7 8 9\" fill=\"none\" stroke=\"#3ab0a1\" stroke-width=\"3\"/>\n<path d=\"M81 23l6-8 6 8m9-2 6-8 6 9\" fill=\"none\" stroke=\"#ffdf8f\" stroke-width=\"3\"/>\n<circle cx=\"67\" cy=\"39\" r=\"5\" fill=\"#e84d78\" stroke=\"#fff\" stroke-width=\"1.5\"/>\n<!-- earrings -->\n<path d=\"M46 85q-3 17 6 17 8-5 4-13m76-4q4 17-5 17-8-5-4-13\" fill=\"none\" stroke=\"#f7d36f\" stroke-width=\"3\"/>\n<circle cx=\"50\" cy=\"102\" r=\"4\" fill=\"#f7d36f\"/><circle cx=\"131\" cy=\"102\" r=\"4\" fill=\"#f7d36f\"/>\n<!-- cross-body satchel -->\n<path d=\"M112 123q17 18 22 44\" fill=\"none\" stroke=\"#e6a444\" stroke-width=\"5\"/>\n<path d=\"M123 160h25l6 28h-35Z\" fill=\"#ed9b38\" stroke=\"#9c582d\" stroke-width=\"2.5\"/>\n<path d=\"M122 166h28\" stroke=\"#ffe4a4\" stroke-width=\"3\"/>\n<!-- hanging lantern -->\n<g transform=\"translate(154 151)\">\n <path d=\"M10 0v10m-7 0h14l-2 7H5Z\" fill=\"#f5d47b\" stroke=\"#8f4a2b\" stroke-width=\"1.5\"/>\n <path d=\"M3 17q-8 15 0 31l7 9 7-9q8-16 0-31Z\" fill=\"url(#girl-lantern-kh)\" stroke=\"#8f4a2b\" stroke-width=\"2.5\"/>\n <path d=\"M4 21h12M2 43h16M10 18v37\" stroke=\"#fff1b7\" stroke-width=\"2\"/>\n <path d=\"M10 25l4 7-4 7-4-7Z\" fill=\"#fff8c7\" opacity=\".85\"/>\n <path d=\"M2 55h16l-3 5H5Z\" fill=\"#b96625\" stroke=\"#8f4a2b\" stroke-width=\"1.5\"/>\n <path d=\"M10 60v6\" stroke=\"#c47b36\" stroke-width=\"2\"/>\n</g>\n<g fill=\"#fff2be\"><path d=\"M27 122l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z\"/><circle cx=\"163\" cy=\"91\" r=\"2.4\"/></g>\n</svg>" : "<svg viewBox=\"0 0 190 244\" role=\"presentation\" aria-hidden=\"true\">\n<defs>\n <linearGradient id=\"ms-galabeya\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"#64c5ed\"/><stop offset=\".45\" stop-color=\"#197eaf\"/><stop offset=\"1\" stop-color=\"#07466e\"/></linearGradient>\n <linearGradient id=\"ms-skin\" x1=\".15\" y1=\"0\" x2=\".8\" y2=\"1\"><stop stop-color=\"#ffdfbd\"/><stop offset=\".55\" stop-color=\"#d98e68\"/><stop offset=\"1\" stop-color=\"#a95c49\"/></linearGradient>\n <linearGradient id=\"ms-cap\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\".2\"><stop stop-color=\"#2c91c5\"/><stop offset=\".5\" stop-color=\"#135b9b\"/><stop offset=\"1\" stop-color=\"#082e62\"/></linearGradient>\n <linearGradient id=\"ms-drum\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"#f6cf82\"/><stop offset=\".5\" stop-color=\"#c77d3e\"/><stop offset=\"1\" stop-color=\"#794126\"/></linearGradient>\n <filter id=\"ms-shadow\" x=\"-35%\" y=\"-25%\" width=\"170%\" height=\"160%\"><feGaussianBlur stdDeviation=\"3\"/></filter>\n</defs>\n<ellipse cx=\"94\" cy=\"235\" rx=\"63\" ry=\"7\" fill=\"#2e566b\" opacity=\".22\" filter=\"url(#ms-shadow)\"/>\n<!-- sandals and robe -->\n<path d=\"M70 210l-2 13q-10 2-18 7-5 5 1 8 17 5 38-2l4-7-4-19Zm49 0 2 13q10 2 18 7 5 5-1 8-17 5-38-2l-4-7 4-19Z\" fill=\"#613d32\" stroke=\"#392a2b\" stroke-width=\"2.5\"/>\n<path d=\"M50 230q17 5 34-1m37 1q17 5 29-1\" fill=\"none\" stroke=\"#e4b47c\" stroke-width=\"3\" stroke-linecap=\"round\"/>\n<path d=\"M54 118q9-13 37-16h15q28 4 35 17l10 92q-48 17-108 0Z\" fill=\"url(#ms-galabeya)\" stroke=\"#103d61\" stroke-width=\"3.5\" stroke-linejoin=\"round\"/>\n<!-- robe stripes -->\n<g fill=\"none\" stroke=\"#a8e4f5\" stroke-width=\"2\" opacity=\".72\">\n <path d=\"M66 112q-2 43-5 92M78 106q-1 50-1 108M91 104v112M105 104q4 52 5 109M119 108q8 48 14 101\"/>\n <path d=\"M61 139q15 6 28 1m-25 31q16 6 29 1m20-32q12 3 23-2m-22 34q13 3 25-2\"/>\n</g>\n<path d=\"M55 201q48 13 95 0\" fill=\"none\" stroke=\"#d5f2f8\" stroke-width=\"5\" stroke-linecap=\"round\"/>\n<path d=\"M89 111l8 12 9-12\" fill=\"none\" stroke=\"#f6e5c8\" stroke-width=\"5\" stroke-linejoin=\"round\"/>\n<path d=\"M96 122v31\" stroke=\"#f0d18b\" stroke-width=\"2.5\"/>\n<circle cx=\"96\" cy=\"143\" r=\"3\" fill=\"#f4d58e\"/><circle cx=\"96\" cy=\"157\" r=\"3\" fill=\"#f4d58e\"/>\n<!-- raised left arm and drumstick -->\n<path d=\"M59 125Q42 118 35 94l-13-8 8-13q10-2 19 13l24 27Z\" fill=\"url(#ms-galabeya)\" stroke=\"#103d61\" stroke-width=\"3\"/>\n<path d=\"M30 82q-9-3-10-13-1-7 5-8 6 0 8 9l3-15q2-7 8-5 6 2 4 9l2-10q2-6 8-3 5 3 2 10l-4 15q9-3 11 3 1 5-7 10L46 96q-10 1-16-14Z\" fill=\"url(#ms-skin)\" stroke=\"#8f5144\" stroke-width=\"2.5\"/>\n<path d=\"M24 67l14-55q2-7 8-5 5 2 3 8L35 72Z\" fill=\"#a84b37\" stroke=\"#542c2b\" stroke-width=\"2.5\"/>\n<path d=\"M31 23l12 3\" stroke=\"#edaa70\" stroke-width=\"2\"/>\n<!-- right arm holding drum -->\n<path d=\"M130 126q21 8 24 29l-17 13q-18-13-22-28Z\" fill=\"url(#ms-galabeya)\" stroke=\"#103d61\" stroke-width=\"3\"/>\n<path d=\"M142 152q12-4 19 7l7 12q1 8-6 10-7 1-12-7l-10-11Z\" fill=\"url(#ms-skin)\" stroke=\"#8f5144\" stroke-width=\"2.5\"/>\n<g transform=\"translate(139 158)\">\n <ellipse cx=\"20\" cy=\"22\" rx=\"18\" ry=\"23\" fill=\"url(#ms-drum)\" stroke=\"#55352c\" stroke-width=\"3\"/>\n <ellipse cx=\"20\" cy=\"22\" rx=\"13\" ry=\"18\" fill=\"#f5e2bb\" stroke=\"#fff3d8\" stroke-width=\"2.5\"/>\n <ellipse cx=\"20\" cy=\"22\" rx=\"8\" ry=\"12\" fill=\"#e3b878\" opacity=\".35\"/>\n <path d=\"M6 7q14-8 28 0M4 39q16 8 32 0\" fill=\"none\" stroke=\"#f8d99d\" stroke-width=\"3\"/>\n <g fill=\"#f6d47f\"><circle cx=\"20\" cy=\"3\" r=\"2\"/><circle cx=\"36\" cy=\"22\" r=\"2\"/><circle cx=\"20\" cy=\"42\" r=\"2\"/><circle cx=\"4\" cy=\"22\" r=\"2\"/></g>\n</g>\n<!-- neck, ears and face -->\n<path d=\"M83 96v15q12 12 26 0V95Z\" fill=\"url(#ms-skin)\" stroke=\"#945343\" stroke-width=\"2\"/>\n<ellipse cx=\"55\" cy=\"65\" rx=\"12\" ry=\"17\" fill=\"url(#ms-skin)\" stroke=\"#8c4b40\" stroke-width=\"2\"/>\n<ellipse cx=\"139\" cy=\"65\" rx=\"12\" ry=\"17\" fill=\"url(#ms-skin)\" stroke=\"#8c4b40\" stroke-width=\"2\"/>\n<path d=\"M59 39q2-19 38-20 37 1 39 24l-3 44q-5 23-35 27-30-4-35-27Z\" fill=\"url(#ms-skin)\" stroke=\"#8c4b40\" stroke-width=\"3\"/>\n<!-- brows and expressive eyes -->\n<path d=\"M69 54q11-10 23-2m17 0q13-9 22 2\" fill=\"none\" stroke=\"#3e2928\" stroke-width=\"5\" stroke-linecap=\"round\"/>\n<ellipse cx=\"82\" cy=\"65\" rx=\"11\" ry=\"13\" fill=\"#fff\"/><ellipse cx=\"119\" cy=\"65\" rx=\"11\" ry=\"13\" fill=\"#fff\"/>\n<ellipse cx=\"84\" cy=\"66\" rx=\"5.5\" ry=\"7\" fill=\"#252c36\"/><ellipse cx=\"117\" cy=\"66\" rx=\"5.5\" ry=\"7\" fill=\"#252c36\"/>\n<circle cx=\"86\" cy=\"63\" r=\"2.5\" fill=\"#fff\"/><circle cx=\"119\" cy=\"63\" r=\"2.5\" fill=\"#fff\"/>\n<ellipse cx=\"100\" cy=\"79\" rx=\"10\" ry=\"8\" fill=\"#d98361\" stroke=\"#9d5846\" stroke-width=\"1.5\"/>\n<path d=\"M91 91q9 9 19 0\" fill=\"none\" stroke=\"#753f37\" stroke-width=\"2.5\" stroke-linecap=\"round\"/>\n<ellipse cx=\"67\" cy=\"81\" rx=\"7\" ry=\"4\" fill=\"#ee8d7c\" opacity=\".58\"/><ellipse cx=\"132\" cy=\"81\" rx=\"7\" ry=\"4\" fill=\"#ee8d7c\" opacity=\".58\"/>\n<!-- signature playful curved moustache -->\n<path d=\"M101 91q-12-14-27-8-12 5-9 14 4 12 20 8 10-2 16-10 6 8 17 10 16 4 20-8 3-9-9-14-15-6-28 8Z\" fill=\"#22202a\" stroke=\"#171923\" stroke-width=\"2\"/>\n<path d=\"M72 96q8 8 18 3m22 0q10 5 18-3\" fill=\"none\" stroke=\"#62616b\" stroke-width=\"1.8\" opacity=\".55\"/>\n<!-- tall striped musaharati cap -->\n<path d=\"M68 42Q60 24 69 8 91 0 120 8 136 14 142 32l-6 16q-31-11-68-1Z\" fill=\"url(#ms-cap)\" stroke=\"#062f58\" stroke-width=\"3\"/>\n<path d=\"M78 13q-6 12-2 29m12-34q-5 17-2 35m13-35q-4 17-2 34m14-32q-1 14 4 30\" fill=\"none\" stroke=\"#8ed5ef\" stroke-width=\"3\" opacity=\".8\"/>\n<path d=\"M65 42q37-12 78 0l-3 10q-35-9-73 2Z\" fill=\"#0b3e70\" stroke=\"#c2ecf7\" stroke-width=\"2.5\"/>\n<path d=\"M71 46q31-8 65-1\" fill=\"none\" stroke=\"#d8f5ff\" stroke-width=\"2\"/>\n<!-- festive glints -->\n<g fill=\"#fff4bf\"><path d=\"M154 94l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z\"/><circle cx=\"28\" cy=\"119\" r=\"2.5\"/><circle cx=\"163\" cy=\"132\" r=\"2.2\"/></g>\n</svg>";
  }

function buildRamadanMosqueSocialSVG() { return "<svg viewBox=\"0 0 160 126\" role=\"presentation\" aria-hidden=\"true\">\n<defs><linearGradient id=\"mosque-teal-kh\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"#48c8bc\"/><stop offset=\"1\" stop-color=\"#09647c\"/></linearGradient><linearGradient id=\"mosque-dome-kh\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop stop-color=\"#70e1d2\"/><stop offset=\"1\" stop-color=\"#168b94\"/></linearGradient></defs>\n<path d=\"M15 116V65h130v51Z\" fill=\"url(#mosque-teal-kh)\" stroke=\"#e8ffff\" stroke-width=\"3\"/>\n<path d=\"M53 116V74q27-34 54 0v42Z\" fill=\"#074e68\" stroke=\"#e4ffff\" stroke-width=\"3\"/>\n<path d=\"M65 116V87q15-18 30 0v29Z\" fill=\"#f7d999\" stroke=\"#fff1d1\" stroke-width=\"2\"/>\n<path d=\"M76 116V97a5 5 0 0 1 10 0v19Z\" fill=\"#0b6074\"/>\n<path d=\"M49 68q31-51 62 0Z\" fill=\"url(#mosque-dome-kh)\" stroke=\"#efffff\" stroke-width=\"3\"/>\n<path d=\"M79 19v-9m-7 9h14l-7-12Z\" fill=\"#f9db8b\" stroke=\"#fff3c7\" stroke-width=\"1.5\"/>\n<path d=\"M18 76V30h7V20h9v10h7v46M119 76V30h7V20h9v10h7v46\" fill=\"#0a7284\" stroke=\"#e8ffff\" stroke-width=\"2.5\"/>\n<path d=\"M31 20V7m0 0-7 8m7-8 7 8m92 5V5m0 0-7 8m7-8 7 8\" fill=\"none\" stroke=\"#e9ffff\" stroke-width=\"2.5\"/>\n<path d=\"M24 91h11m-11 8h11m91-8h11m-11 8h11\" stroke=\"#ffe4a6\" stroke-width=\"3\" stroke-linecap=\"round\"/>\n<path d=\"M12 116h136\" stroke=\"#f7e6b9\" stroke-width=\"5\" stroke-linecap=\"round\"/>\n</svg>"; }

function buildRamadanCannonSVG() { return "<svg viewBox=\"0 0 160 104\" role=\"presentation\" aria-hidden=\"true\">\n<defs><linearGradient id=\"cannon-barrel-kh\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop stop-color=\"#74c6e1\"/><stop offset=\".45\" stop-color=\"#316d91\"/><stop offset=\"1\" stop-color=\"#163b5c\"/></linearGradient></defs>\n<path d=\"M30 42q35-20 89-28l12 25q-48 4-94 31Z\" fill=\"url(#cannon-barrel-kh)\" stroke=\"#183b56\" stroke-width=\"3\"/>\n<path d=\"M118 14l18-5 9 31-17 3Z\" fill=\"#b9e9f5\" stroke=\"#234b68\" stroke-width=\"3\"/>\n<path d=\"M37 42l14 23-18 15-16-11 9-19Z\" fill=\"#76523a\" stroke=\"#52372c\" stroke-width=\"3\"/>\n<path d=\"M50 66h62l-8 15H58Z\" fill=\"#9b663d\" stroke=\"#593c2b\" stroke-width=\"3\"/>\n<circle cx=\"47\" cy=\"81\" r=\"18\" fill=\"#2b4356\" stroke=\"#f5d394\" stroke-width=\"4\"/><circle cx=\"47\" cy=\"81\" r=\"6\" fill=\"#d8b47a\"/>\n<circle cx=\"112\" cy=\"72\" r=\"14\" fill=\"#2b4356\" stroke=\"#f5d394\" stroke-width=\"4\"/><circle cx=\"112\" cy=\"72\" r=\"5\" fill=\"#d8b47a\"/>\n<path d=\"M143 8q12-11 15 1-10-1-8 10\" fill=\"none\" stroke=\"#fff4be\" stroke-width=\"3\" stroke-linecap=\"round\"/>\n<g fill=\"#ffe08a\"><path d=\"M147 0l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z\"/><circle cx=\"132\" cy=\"2\" r=\"2.5\"/></g>\n</svg>"; }

function buildRamadanCenterSceneSVG() {
 return `<div class="ramadan-center-scene" aria-hidden="true">
 <svg viewBox="0 0 240 154" role="presentation">
 <defs>
  <linearGradient id="rc-teal-metal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#b9fff1"/><stop offset=".3" stop-color="#29bdb0"/><stop offset=".72" stop-color="#087987"/><stop offset="1" stop-color="#06455d"/></linearGradient>
  <linearGradient id="rc-blue-metal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#a4edf2"/><stop offset=".48" stop-color="#3289a5"/><stop offset="1" stop-color="#153d67"/></linearGradient>
  <linearGradient id="rc-glass" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff9ce"/><stop offset=".38" stop-color="#ffd56d"/><stop offset=".76" stop-color="#ef9c3c"/><stop offset="1" stop-color="#ae592b"/></linearGradient>
  <radialGradient id="rc-glow"><stop stop-color="#fff8c9" stop-opacity=".84"/><stop offset=".52" stop-color="#ffe38b" stop-opacity=".24"/><stop offset="1" stop-color="#ffe38b" stop-opacity="0"/></radialGradient>
  <filter id="rc-soft-glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
 </defs>

 <ellipse cx="120" cy="146" rx="104" ry="6" fill="#267e83" opacity=".15"/>
 <path d="M12 140q21-14 43-4 18-16 39-3 27-14 50 0 20-13 42 0 20-9 43 7v4H12Z" fill="#8dd7c9" opacity=".3"/>

 <!-- A quiet Egyptian skyline: domes, slender minarets and crescents -->
 <g stroke="#f1fffa" stroke-width="1.6" stroke-linejoin="round">
  <path d="M8 132V101h59v31Z" fill="#278f91"/>
  <path d="M13 102q24-28 49 0Z" fill="#63c9bc"/>
  <path d="M27 132V112q10-15 20 0v20Z" fill="#07596f"/>
  <path d="M20 132V57q0-12 7-19 7 7 7 19v75Z" fill="url(#rc-teal-metal)"/>
  <path d="M27 72l5 6-5 6-5-6Z" fill="#f2d58e" stroke="#fff3cc" stroke-width="1"/>
  <path d="M23 38q4-12 4-18 2 7 5 18Z" fill="#f2d58e"/>
  <path d="M24 16a5 5 0 1 0 7 7 6 6 0 1 1-7-7Z" fill="#fff0b1" stroke="none"/>
  <path d="M173 132V105h59v27Z" fill="#278f91"/>
  <path d="M179 106q23-28 47 0Z" fill="#63c9bc"/>
  <path d="M192 132v-20q10-15 20 0v20Z" fill="#07596f"/>
  <path d="M204 132V57q0-12 7-19 7 7 7 19v75Z" fill="url(#rc-teal-metal)"/>
  <path d="M211 72l5 6-5 6-5-6Z" fill="#f2d58e" stroke="#fff3cc" stroke-width="1"/>
  <path d="M207 38q4-12 4-18 2 7 5 18Z" fill="#f2d58e"/>
  <path d="M208 16a5 5 0 1 0 7 7 6 6 0 1 1-7-7Z" fill="#fff0b1" stroke="none"/>
 </g>
 <g fill="#f7dc9a" opacity=".92"><circle cx="14" cy="116" r="2"/><circle cx="57" cy="116" r="2"/><circle cx="182" cy="116" r="2"/><circle cx="226" cy="116" r="2"/></g>
 <path d="M107 23a12 12 0 1 0 17 16 14 14 0 1 1-17-16Z" fill="#fff0b1" stroke="#fffbe2" stroke-width="1.2"/>
 <path d="M76 28l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#fff8d3"/>
 <path d="M164 33l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#fff8d3"/>
 <circle cx="93" cy="49" r="2" fill="#fff"/><circle cx="148" cy="18" r="2" fill="#fff"/>

 <!-- soft warm halo -->
 <circle cx="120" cy="88" r="52" fill="url(#rc-glow)" filter="url(#rc-soft-glow)"/>

 <!-- hanging top ornament -->
 <path d="M120 4v13" stroke="#147786" stroke-width="2.5" stroke-linecap="round"/>
 <path d="M114 8q6-7 12 0" fill="none" stroke="#f7d78d" stroke-width="2"/>
 <path d="M108 18h24l-4 9h-16Z" fill="url(#rc-blue-metal)" stroke="#f4fff7" stroke-width="1.8"/>
 <path d="M112 18l4-8h8l4 8Z" fill="url(#rc-teal-metal)" stroke="#e8fffa" stroke-width="1.7"/>
 <path d="M116 10l4-5 4 5" fill="none" stroke="#f7dd9a" stroke-width="2"/>
 <circle cx="120" cy="14" r="2" fill="#fff0bb"/>

 <!-- lantern crown and shoulders -->
 <path d="M105 28h30l8 13-7 10h-32l-7-10Z" fill="url(#rc-teal-metal)" stroke="#eafff8" stroke-width="2"/>
 <path d="M108 31h24l5 9h-34Z" fill="#d5fff4" opacity=".25"/>
 <path d="M104 40h32l7 9-5 10h-36l-5-10Z" fill="url(#rc-blue-metal)" stroke="#eafff8" stroke-width="2"/>
 <path d="M105 48h30l3 5h-36Z" fill="#f1fff6" opacity=".2"/>

 <!-- lantern glass: clear vertical panels with Islamic arabesque, no cross bars -->
 <path d="M102 55h36l10 14-5 45-11 13h-24l-11-13-5-45Z" fill="url(#rc-teal-metal)" stroke="#eafff8" stroke-width="2.4" stroke-linejoin="round"/>
 <path d="M108 61h24l7 11-4 35-7 9h-16l-7-9-4-35Z" fill="url(#rc-glass)" stroke="#fff0bc" stroke-width="2"/>
 <path d="M111 65h5v44h-5Z" fill="#fff6d4" opacity=".3"/>
 <path d="M126 65h4v44h-4Z" fill="#b35c28" opacity=".16"/>

 <!-- eight-pointed star rosette and curved arabesque details -->
 <path d="M120 69l5 9 10 5-10 5-5 10-5-10-10-5 10-5Z" fill="#fff5c9" stroke="#d68a3b" stroke-width="1.2"/>
 <path d="M120 74l3 6 6 3-6 3-3 6-3-6-6-3 6-3Z" fill="#e5a64b" stroke="#fff4cb" stroke-width="1"/>
 <circle cx="120" cy="83" r="2.5" fill="#fff"/>
 <path d="M111 106q9-8 18 0m-18-31q9-8 18 0" fill="none" stroke="#fff7d9" stroke-width="1.7" stroke-linecap="round"/>
 <path d="M108 64q-7 8-2 16m26-16q7 8 2 16m-26 17q-4 7 2 13m22-13q4 7-2 13" fill="none" stroke="#fff2c4" stroke-width="1.6" opacity=".9"/>
 <path d="M104 82l-3 4 3 4m32-8 3 4-3 4" fill="none" stroke="#f8edc6" stroke-width="1.5"/>

 <!-- ornate lower skirt and base -->
 <path d="M102 119h36l-6 11h-24Z" fill="url(#rc-blue-metal)" stroke="#f1fff9" stroke-width="2"/>
 <path d="M109 130h22l-4 8h-14Z" fill="url(#rc-teal-metal)" stroke="#effff8" stroke-width="2"/>
 <path d="M100 139h40l-5 5h-30Z" fill="#0d6576" stroke="#f4fff7" stroke-width="2"/>
 <path d="M105 142h30" stroke="#f8df9a" stroke-width="2.5" stroke-linecap="round"/>

 <!-- tapered side facets -->
 <path d="M97 51l-9 18 5 45 9 5-5-15-4-34Z" fill="url(#rc-blue-metal)" stroke="#eafff8" stroke-width="1.5"/>
 <path d="M143 51l9 18-5 45-9 5 5-15 4-34Z" fill="url(#rc-blue-metal)" stroke="#eafff8" stroke-width="1.5"/>
 <path d="M93 77l-5 5 3 14m59-19 5 5-3 14" fill="none" stroke="#f8e2a4" stroke-width="2" stroke-linecap="round"/>

 <!-- hanging diamond charms and star glints -->
 <path d="M78 69v14m68-14v14" stroke="#208e94" stroke-width="1.8"/>
 <path d="M78 83l5 6-5 7-5-7Zm68 0 5 6-5 7-5-7Z" fill="#f3c873" stroke="#fff3cf" stroke-width="1.2"/>
 <g fill="#fff">
  <path d="M63 49l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>
  <path d="M178 57l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>
  <path d="M157 111l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>
  <circle cx="85" cy="111" r="2.1"/><circle cx="155" cy="45" r="2.2"/>
 </g>
 <g fill="#f8dda0"><circle cx="70" cy="91" r="2"/><circle cx="170" cy="87" r="2"/><circle cx="92" cy="30" r="1.8"/></g>
 </svg>
 </div>`;
}

function buildSevenSegmentDigitMarkup(index, x, y) {
  const segments = {
    a: `M${x+7} ${y+1}h18l-3 3H${x+10}Z`,
    b: `M${x+27} ${y+4}l3 3v15l-3 3-3-3V${y+11}Z`,
    c: `M${x+27} ${y+29}l3 3v13l-3 3-3-3V${y+35}Z`,
    d: `M${x+7} ${y+50}h18l-3 3H${x+10}Z`,
    e: `M${x+2} ${y+29}l3 3v13l-3 3-3-3V${y+35}Z`,
    f: `M${x+2} ${y+4}l3 3v15l-3 3-3-3V${y+11}Z`,
    g: `M${x+7} ${y+25}h18l-3 3H${x+10}Z`
  };
  return `<g data-clock-digit-group="${index}">${Object.entries(segments).map(([name,path]) =>
    `<path data-clock-digit="${index}" data-clock-segment="${name}" d="${path}" opacity=".12"/>`
  ).join("")}</g>`;
}
function buildSeasonCenterpieceSVG(seasonKey) {
  const scenes = {
    christmas: `<svg viewBox="0 0 180 126" role="presentation" aria-hidden="true">
      <defs>
        <linearGradient id="cs-box-blue" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#8be6ff"/><stop offset=".55" stop-color="#277dc1"/><stop offset="1" stop-color="#123f78"/></linearGradient>
        <linearGradient id="cs-box-red" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ff9b9f"/><stop offset=".55" stop-color="#e54260"/><stop offset="1" stop-color="#982d50"/></linearGradient>
        <linearGradient id="cs-ribbon" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff4be"/><stop offset="1" stop-color="#e6b84c"/></linearGradient>
      </defs>
      <ellipse cx="90" cy="118" rx="72" ry="5" fill="#376d91" opacity=".16"/>
      <path d="M25 80h48v34H25Z" fill="url(#cs-box-red)" stroke="#fff" stroke-width="2"/>
      <path d="M43 80h10v34H43Z" fill="url(#cs-ribbon)"/><path d="M25 91h48v6H25Z" fill="#fff0b6"/>
      <path d="M48 81Q22 69 31 59q14-6 22 19 10-26 24-16 7 13-29 19Z" fill="#5ed5b0" stroke="#fff" stroke-width="1.7"/>
      <path d="M83 62h73v52H83Z" fill="url(#cs-box-blue)" stroke="#effbff" stroke-width="2.4"/>
      <path d="M110 62h17v52h-17Z" fill="url(#cs-ribbon)"/><path d="M83 79h73v8H83Z" fill="#ffe6a4"/>
      <path d="M118 64Q88 48 100 36q16-7 25 24 11-31 28-19 8 17-35 24Z" fill="#e64d73" stroke="#fff" stroke-width="2"/>
      <path d="M87 96h65" stroke="#d9f6ff" stroke-width="2" opacity=".55"/>
      <path d="M90 27l4 9 10 3-10 4-4 10-4-10-10-4 10-3Z" fill="#fff7d3" stroke="#8fcbe8" stroke-width="1.5"/>
      <g fill="#fff"><circle cx="22" cy="35" r="2.5"/><circle cx="160" cy="26" r="2"/><path d="M30 18l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/></g>
    </svg>`,
    "new-year": `<svg viewBox="0 0 420 126" role="presentation" aria-hidden="true">
      <defs>
        <linearGradient id="ny-gold-3d" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff7c9"/><stop offset=".32" stop-color="#ffd65c"/><stop offset=".68" stop-color="#e99a27"/><stop offset="1" stop-color="#8b4a18"/></linearGradient>
        <linearGradient id="ny-blue-3d" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#9ceaff"/><stop offset=".5" stop-color="#248bd0"/><stop offset="1" stop-color="#123c83"/></linearGradient>
        <linearGradient id="ny-red-3d" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffb4b4"/><stop offset=".5" stop-color="#e83c58"/><stop offset="1" stop-color="#8e2044"/></linearGradient>
        <filter id="ny-shadow-3d" x="-30%" y="-30%" width="160%" height="170%"><feGaussianBlur in="SourceAlpha" stdDeviation="3"/><feOffset dy="4"/><feComponentTransfer><feFuncA type="linear" slope=".28"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <ellipse cx="210" cy="116" rx="190" ry="6" fill="#17466e" opacity=".2"/>
      <g filter="url(#ny-shadow-3d)">
        <g transform="translate(18 55)">
          <path d="M0 28h52v39H0Z" fill="url(#ny-red-3d)" stroke="#fff0d2" stroke-width="2"/>
          <path d="M20 28h11v39H20Z" fill="url(#ny-gold-3d)"/><path d="M0 40h52v7H0Z" fill="#ffd978"/>
          <path d="M25 29Q-2 12 9 2q13-5 21 22Q42-5 55 7q8 14-27 26Z" fill="url(#ny-gold-3d)" stroke="#fff5c9" stroke-width="2"/>
        </g>
        <g transform="translate(342 52)">
          <path d="M0 30h55v37H0Z" fill="url(#ny-blue-3d)" stroke="#e8faff" stroke-width="2"/>
          <path d="M22 30h11v37H22Z" fill="url(#ny-gold-3d)"/><path d="M0 42h55v7H0Z" fill="#fff0b5"/>
          <path d="M27 31Q1 13 12 3q13-5 21 23Q43-4 57 8q8 14-30 26Z" fill="url(#ny-red-3d)" stroke="#fff" stroke-width="2"/>
        </g>
        <g transform="translate(93 15)">
          <path d="M0 72 25 0l25 72Z" fill="url(#ny-blue-3d)" stroke="#dff8ff" stroke-width="2"/>
          <path d="M10 48h30M16 31h18" stroke="#fff4c2" stroke-width="4" stroke-linecap="round"/>
          <path d="M25-8l5 12 13 5-13 5-5 13-5-13L7 9l13-5Z" fill="url(#ny-gold-3d)" stroke="#fff7d5" stroke-width="2"/>
        </g>
        <g transform="translate(296 18)">
          <path d="M0 68 24 0l25 68Z" fill="url(#ny-red-3d)" stroke="#ffe9ef" stroke-width="2"/>
          <path d="M9 47h31M15 30h18" stroke="#fff0b7" stroke-width="4" stroke-linecap="round"/>
          <path d="M24-8l5 12 13 5-13 5-5 13-5-13L6 9l13-5Z" fill="url(#ny-gold-3d)" stroke="#fff7d5" stroke-width="2"/>
        </g>
        <rect x="145" y="46" width="130" height="58" rx="13" fill="url(#ny-blue-3d)" stroke="#e7faff" stroke-width="3"/>
        <rect x="151" y="51" width="118" height="47" rx="9" fill="none" stroke="#8edbff" stroke-width="1.5" opacity=".8"/>
        <text x="210" y="88" text-anchor="middle" font-family="Arial,sans-serif" font-size="36" font-weight="900" fill="url(#ny-gold-3d)" stroke="#fff3c8" stroke-width="1.2" paint-order="stroke">2027</text>
      </g>
      <g fill="none" stroke="url(#ny-gold-3d)" stroke-width="3" stroke-linecap="round">
        <path d="M68 14v13m-19-7 10 9m28-9-10 9m240-15v13m-19-7 10 9m28-9-10 9"/>
      </g>
      <g fill="#fff7d8"><circle cx="72" cy="39" r="3"/><circle cx="350" cy="31" r="3"/><path d="M130 4l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/><path d="M286 4l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/></g>
    </svg>`,
    "eid-fitr": `<svg viewBox="0 0 180 126" role="presentation" aria-hidden="true">
      <defs>
        <linearGradient id="ef-crescent" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff2ad"/><stop offset=".55" stop-color="#e9b84f"/><stop offset="1" stop-color="#b7792e"/></linearGradient>
        <linearGradient id="ef-lantern" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff4bf"/><stop offset=".48" stop-color="#f6b94d"/><stop offset="1" stop-color="#bd6928"/></linearGradient>
      </defs>
      <path d="M85 12a37 37 0 1 0 48 48 42 42 0 1 1-48-48Z" fill="url(#ef-crescent)" stroke="#fff9df" stroke-width="2"/>
      <path d="M57 31l3 7 8 3-8 3-3 8-3-8-8-3 8-3Z" fill="#fff7d2"/>
      <path d="M128 25l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#fff7d2"/>
      <g transform="translate(23 58)">
        <path d="M17 0v9m-9 0h18l-3 7H11Z" fill="#278d9a" stroke="#fff" stroke-width="1.5"/>
        <path d="M9 17h16l5 10-3 29H7L4 27Z" fill="url(#ef-lantern)" stroke="#fff4cc" stroke-width="2"/>
        <path d="M14 20h6v31h-6Z" fill="#fff4c9" opacity=".45"/><path d="M6 36h23M7 48h20" stroke="#fff0bd" stroke-width="2"/>
        <path d="M17 25l5 7-5 7-5-7Z" fill="#fff5c7"/>
        <path d="M7 56h20l-4 7H11Z" fill="#157b87" stroke="#fff" stroke-width="1.5"/>
      </g>
      <g transform="translate(112 77)">
        <path d="M0 17h49v28H0Z" fill="#1c9c91" stroke="#fff" stroke-width="2"/>
        <path d="M20 17h9v28h-9Z" fill="#fbe5a1"/><path d="M0 26h49v6H0Z" fill="#fbe5a1"/>
        <path d="M24 17Q5 7 13-2q10-4 15 14 8-17 17-10 5 10-21 15Z" fill="#f27c9c" stroke="#fff" stroke-width="1.5"/>
      </g>
      <g fill="#fff"><circle cx="90" cy="100" r="2"/><path d="M151 43l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/></g>
    </svg>`,
    "eid-adha": `<svg viewBox="0 0 180 126" role="presentation" aria-hidden="true">
      <defs>
        <linearGradient id="ea-fleece" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#d8eee9"/></linearGradient>
        <linearGradient id="ea-cloth" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#4fc5b1"/><stop offset="1" stop-color="#0e7680"/></linearGradient>
      </defs>
      <path d="M34 63q-12-19 7-27 6-20 25-12 16-18 31-2 18-11 27 8 21-2 23 18 19 9 8 28-1 25-23 22-17 14-30 2-21 9-31-7-23 2-25-19-19-1-12-21Z" fill="url(#ea-fleece)" stroke="#89b9b5" stroke-width="2.5"/>
      <path d="M126 58q18-13 28 2l4 16q-5 13-22 13-13-6-10-18Z" fill="#d99a70" stroke="#915c4c" stroke-width="2.5"/>
      <path d="M131 58q-9-17 2-21 12-2 11 12m-1 5q9-17 19-7 4 10-7 17" fill="none" stroke="#9c7047" stroke-width="5" stroke-linecap="round"/>
      <ellipse cx="142" cy="72" rx="2.7" ry="3.5" fill="#28364a"/><ellipse cx="158" cy="72" rx="2.7" ry="3.5" fill="#28364a"/>
      <path d="M145 84q7 7 13 0" fill="none" stroke="#864d43" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M49 94v16m23-12v12m34-13v13m21-17v16" stroke="#865a45" stroke-width="6" stroke-linecap="round"/>
      <path d="M40 111q12 5 21 0m15 0q9 5 18 0m17 0q9 5 17 0" fill="none" stroke="#f3d39a" stroke-width="4" stroke-linecap="round"/>
      <path d="M22 35a16 16 0 1 0 20 20 18 18 0 1 1-20-20Z" fill="#f1d17d" stroke="#fff4cd" stroke-width="1.5"/>
      <path d="M83 12l3 7 8 3-8 3-3 8-3-8-8-3 8-3Z" fill="#fff4c7"/>
      <g fill="#fff"><circle cx="28" cy="84" r="2"/><circle cx="100" cy="19" r="2.5"/><circle cx="162" cy="28" r="2"/></g>
    </svg>`,
    valentines: `<svg viewBox="0 0 180 126" role="presentation" aria-hidden="true">
      <defs>
        <linearGradient id="vh-heart" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ff9bb7"/><stop offset=".55" stop-color="#e54480"/><stop offset="1" stop-color="#97265a"/></linearGradient>
        <linearGradient id="vh-leaf" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#80d8a6"/><stop offset="1" stop-color="#247e67"/></linearGradient>
      </defs>
      <path d="M85 108Q14 67 39 35q20-25 46 4 27-30 49-4 25 34-49 73Z" fill="url(#vh-heart)" stroke="#fff0f5" stroke-width="3"/>
      <path d="M53 45q16-17 31-1" fill="none" stroke="#ffd8e5" stroke-width="4" stroke-linecap="round"/>
      <path d="M91 103q0-32 21-51" fill="none" stroke="#287d68" stroke-width="4" stroke-linecap="round"/>
      <path d="M109 69q14-21 28-10-6 18-28 10Zm-15 15Q72 71 69 90q11 12 25-6Z" fill="url(#vh-leaf)" stroke="#daf5df" stroke-width="1.5"/>
      <circle cx="121" cy="48" r="12" fill="#ffcfda" stroke="#fff" stroke-width="2"/>
      <path d="M121 39q-11 7 0 17 11-10 0-17Z" fill="#d83b70"/>
      <path d="M28 25l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" fill="#fff4c9"/>
      <path d="M148 91l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#fff"/>
      <circle cx="57" cy="104" r="2.2" fill="#fff"/>
    </svg>`,
    "mothers-day": `<svg viewBox="0 0 180 126" role="presentation" aria-hidden="true">
      <defs>
        <linearGradient id="md-wrap" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f5e4fa"/><stop offset=".6" stop-color="#c18acb"/><stop offset="1" stop-color="#80518f"/></linearGradient>
        <linearGradient id="md-leaf" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#9be0b1"/><stop offset="1" stop-color="#27785c"/></linearGradient>
      </defs>
      <path d="M45 50q20 25 45 42 25-17 45-42" fill="none" stroke="#398b68" stroke-width="4"/>
      <path d="M47 51q-22-13-25 3 12 16 31 10m74-13q21-16 27 1-8 16-29 11" fill="url(#md-leaf)" stroke="#e9fff0" stroke-width="1.5"/>
      <path d="M48 56q-18-38 2-43 18 1 15 36 17-42 32-30 12 14-20 42" fill="#e95c91" stroke="#fff" stroke-width="2"/>
      <path d="M77 49q-5-43 16-43 18 7 3 46 30-31 42-13 3 18-39 30" fill="#f5b8cf" stroke="#fff" stroke-width="2"/>
      <path d="M108 66q10-40 28-32 14 12-13 42" fill="#b78be0" stroke="#fff" stroke-width="2"/>
      <g fill="#ffd86f" stroke="#fff6d4" stroke-width="1.5">
        <circle cx="48" cy="30" r="7"/><circle cx="95" cy="18" r="7"/><circle cx="130" cy="47" r="7"/>
      </g>
      <path d="M52 66l31 49h25l23-49q-39 12-79 0Z" fill="url(#md-wrap)" stroke="#fff" stroke-width="2.5"/>
      <path d="M83 91q10-8 20 0-4 15-10 13-6 2-10-13Z" fill="#f0c76e" stroke="#fff4c7" stroke-width="1.5"/>
      <path d="M93 98q-23-9-17-20 10-4 18 16 8-20 18-14 5 11-19 18Z" fill="#e45c91" stroke="#fff" stroke-width="1.5"/>
      <g fill="#fff"><path d="M24 24l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/><circle cx="151" cy="20" r="2.4"/><circle cx="37" cy="96" r="2"/></g>
    </svg>`
  };
  const artwork = scenes[seasonKey];
  return artwork ? `<div class="season-centerpiece season-centerpiece-${seasonKey}" aria-hidden="true">${artwork}</div>` : "";
}

function buildEidSheepSocialSVG() {
 return `<svg viewBox="0 0 190 205" role="presentation" aria-hidden="true">
 <defs>
  <linearGradient id="eid-sheep-wool" x1=".15" y1="0" x2=".9" y2="1"><stop stop-color="#fff"/><stop offset=".38" stop-color="#f6fffb"/><stop offset=".76" stop-color="#c8e7dd"/><stop offset="1" stop-color="#8fb8ac"/></linearGradient>
  <linearGradient id="eid-sheep-face" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f7c49b"/><stop offset=".55" stop-color="#d88e67"/><stop offset="1" stop-color="#975b4d"/></linearGradient>
  <linearGradient id="eid-sheep-hoof" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#76504a"/><stop offset="1" stop-color="#2e2b3c"/></linearGradient>
  <linearGradient id="eid-sheep-gold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff0a5"/><stop offset=".45" stop-color="#d9a83d"/><stop offset="1" stop-color="#825522"/></linearGradient>
  <filter id="eid-sheep-shadow" x="-35%" y="-25%" width="170%" height="170%"><feGaussianBlur stdDeviation="4"/></filter>
 </defs>
 <ellipse cx="94" cy="194" rx="69" ry="7" fill="#174d4b" opacity=".22" filter="url(#eid-sheep-shadow)"/>
 <!-- curled wool silhouette -->
 <path d="M28 103q-15-18 4-34 1-24 26-23 13-24 36-10 22-17 38 2 27-2 29 25 23 13 7 36 9 23-18 31-12 23-37 14-19 18-39 2-27 12-37-13-27 4-29-21-19 4-17-9Z" fill="url(#eid-sheep-wool)" stroke="#91b9ad" stroke-width="3"/>
 <g fill="#fff" opacity=".82"><circle cx="47" cy="67" r="15"/><circle cx="75" cy="55" r="16"/><circle cx="105" cy="52" r="16"/><circle cx="132" cy="70" r="16"/><circle cx="42" cy="101" r="16"/><circle cx="73" cy="91" r="17"/><circle cx="106" cy="91" r="16"/><circle cx="137" cy="105" r="15"/><circle cx="65" cy="126" r="14"/><circle cx="101" cy="128" r="15"/></g>
 <g fill="#d9eee7" opacity=".7"><ellipse cx="52" cy="75" rx="7" ry="5"/><ellipse cx="85" cy="62" rx="8" ry="5"/><ellipse cx="119" cy="76" rx="8" ry="5"/><ellipse cx="75" cy="105" rx="9" ry="5"/></g>
 <!-- legs and hooves -->
 <path d="M49 132l-1 39q-2 10-1 15h20q5-9-1-17l5-38Zm74 1 4 38q-3 11 0 16h20q3-10-4-18l-3-40Z" fill="url(#eid-sheep-face)" stroke="#8e5b4e" stroke-width="2.4"/>
 <path d="M42 180h27q7 1 8 10-2 8-19 8-17 0-19-8 0-6 3-10Zm78 0h27q7 1 8 10-2 8-19 8-17 0-19-8 0-6 3-10Z" fill="url(#eid-sheep-hoof)" stroke="#fff0cf" stroke-width="1.8"/>
 <path d="M48 187q12 4 23 0m76 0q-12 4-23 0" stroke="#b4a7ae" stroke-width="2" fill="none"/>
 <!-- head -->
 <path d="M123 78q16-25 37-14 17 8 15 33-2 28-25 36-18 3-31-13-10-22 4-42Z" fill="url(#eid-sheep-face)" stroke="#8c584a" stroke-width="2.8"/>
 <path d="M127 83q-17-18-29-7-8 10 9 24l18 4m42-19q15-21 26-8 5 12-9 24l-14 3" fill="#c98b68" stroke="#895642" stroke-width="2.5"/>
 <path d="M130 71q-5-27 15-31 23 4 20 33" fill="url(#eid-sheep-gold)" stroke="#a57837" stroke-width="3"/>
 <path d="M138 67q-1-18 12-19 12 2 12 19" fill="none" stroke="#fff0b0" stroke-width="3"/>
 <ellipse cx="143" cy="94" rx="4" ry="6" fill="#263647"/><ellipse cx="166" cy="94" rx="4" ry="6" fill="#263647"/>
 <circle cx="144" cy="92" r="1.5" fill="#fff"/><circle cx="167" cy="92" r="1.5" fill="#fff"/>
 <ellipse cx="155" cy="109" rx="13" ry="9" fill="#edb092" stroke="#a76d5a" stroke-width="2"/>
 <ellipse cx="155" cy="106" rx="5" ry="3.5" fill="#533c42"/>
 <path d="M148 117q8 7 16 0" fill="none" stroke="#874b4b" stroke-width="2" stroke-linecap="round"/>
 <ellipse cx="132" cy="107" rx="6" ry="4" fill="#ee8290" opacity=".5"/><ellipse cx="174" cy="107" rx="6" ry="4" fill="#ee8290" opacity=".5"/>
 <!-- gold collar and bell -->
 <path d="M119 123q20 15 50 0l-3 13q-24 17-45 0Z" fill="url(#eid-sheep-gold)" stroke="#fff0b2" stroke-width="2"/>
 <path d="M143 135q10-3 14 5l-5 13-10-1-4-10Z" fill="url(#eid-sheep-gold)" stroke="#7d5424" stroke-width="2"/>
 <circle cx="148" cy="146" r="2" fill="#fff8ce"/>
 <g fill="#fff"><path d="M31 34l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/><path d="M96 24l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/><circle cx="30" cy="143" r="2.3"/></g>
 </svg>`;
}

function buildGlossyHeartSocialSVG() {
 return `<svg viewBox="0 0 190 200" role="presentation" aria-hidden="true">
 <defs>
  <linearGradient id="heart-3d-main" x1=".08" y1="0" x2=".92" y2="1"><stop stop-color="#ffb8cc"/><stop offset=".28" stop-color="#ff6b9a"/><stop offset=".62" stop-color="#df286a"/><stop offset="1" stop-color="#7d124e"/></linearGradient>
  <linearGradient id="heart-3d-wing" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".55" stop-color="#ffd6e3"/><stop offset="1" stop-color="#d78eae"/></linearGradient>
  <filter id="heart-3d-shadow" x="-35%" y="-25%" width="170%" height="170%"><feGaussianBlur stdDeviation="4"/></filter>
 </defs>
 <ellipse cx="94" cy="186" rx="65" ry="7" fill="#72244d" opacity=".2" filter="url(#heart-3d-shadow)"/>
 <path d="M72 78Q38 35 13 66 0 92 52 127l35 21 4-41Z" fill="url(#heart-3d-wing)" stroke="#fff" stroke-width="3"/>
 <path d="M116 78q34-43 59-12 13 26-39 61l-35 21-4-41Z" fill="url(#heart-3d-wing)" stroke="#fff" stroke-width="3"/>
 <g fill="#fff" opacity=".75"><path d="M35 74q18 9 33 31M155 74q-18 9-33 31" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="28" cy="88" r="3"/><circle cx="163" cy="88" r="3"/></g>
 <path d="M95 165Q17 116 31 67 43 22 94 55q48-36 66 10 18 50-65 100Z" fill="#6f1648" opacity=".42" transform="translate(0 6)"/>
 <path d="M95 158Q17 111 31 64 43 19 94 52q48-36 66 10 18 50-65 96Z" fill="url(#heart-3d-main)" stroke="#fff0f5" stroke-width="3"/>
 <path d="M46 67q8-22 32-15 14 4 18 19" fill="none" stroke="#ffd8e4" stroke-width="7" stroke-linecap="round" opacity=".85"/>
 <path d="M54 82q-6 18 5 28" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".45"/>
 <ellipse cx="72" cy="98" rx="6" ry="8" fill="#51223c"/><ellipse cx="116" cy="98" rx="6" ry="8" fill="#51223c"/>
 <circle cx="74" cy="95" r="2.3" fill="#fff"/><circle cx="118" cy="95" r="2.3" fill="#fff"/>
 <path d="M77 118q17 17 34 0" fill="none" stroke="#7a1d45" stroke-width="4" stroke-linecap="round"/>
 <path d="M81 124q14 8 26 0" fill="none" stroke="#fff1f5" stroke-width="3" stroke-linecap="round"/>
 <ellipse cx="54" cy="111" rx="9" ry="5" fill="#ffb6c9" opacity=".6"/><ellipse cx="136" cy="111" rx="9" ry="5" fill="#ffb6c9" opacity=".6"/>
 <path d="M77 156l-9 18m42-18 9 18" stroke="#8e2854" stroke-width="5" stroke-linecap="round"/>
 <path d="M58 178h19m36 0h19" stroke="#7b214c" stroke-width="6" stroke-linecap="round"/>
 <g fill="#fff"><path d="M22 35l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/><path d="M164 36l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/></g>
 </svg>`;
}

function build3DRoseBouquetSVG() {
 return `<svg viewBox="0 0 190 196" role="presentation" aria-hidden="true">
 <defs>
  <linearGradient id="bouquet-wrap-3d" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff0c6"/><stop offset=".45" stop-color="#eeb4cf"/><stop offset="1" stop-color="#8e5c98"/></linearGradient>
  <linearGradient id="bouquet-leaf-3d" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#b3f0b5"/><stop offset=".5" stop-color="#348d61"/><stop offset="1" stop-color="#14503f"/></linearGradient>
  <linearGradient id="bouquet-petal-3d" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffd4e4"/><stop offset=".5" stop-color="#ed5c94"/><stop offset="1" stop-color="#9c245f"/></linearGradient>
  <linearGradient id="bouquet-petal-light" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff0b7"/><stop offset=".5" stop-color="#ffb94e"/><stop offset="1" stop-color="#ca6327"/></linearGradient>
  <filter id="bouquet-shadow-3d" x="-30%" y="-25%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>
 </defs>
 <ellipse cx="95" cy="187" rx="55" ry="6" fill="#572e61" opacity=".2" filter="url(#bouquet-shadow-3d)"/>
 <!-- leaves fan -->
 <g fill="url(#bouquet-leaf-3d)" stroke="#e2ffe4" stroke-width="1.3">
  <path d="M92 143Q20 91 35 56q48 2 61 86Z"/><path d="M92 141Q35 58 66 30q39 21 36 110Z"/>
  <path d="M95 140Q79 44 116 24q27 29-9 118Z"/><path d="M98 143q22-89 58-81 15 44-46 92Z"/>
  <path d="M96 145q55-48 71-19-18 36-70 36Z"/>
 </g>
 <g stroke="#c2edc6" stroke-width="2" fill="none"><path d="M90 150Q55 86 43 64m53 83Q82 70 77 39m19 109q-1-74 22-111m-15 114q31-74 61-78m-65 80q53-35 75-24"/></g>
 <!-- rose flowers built with layered petals -->
 <g transform="translate(46 42)">
  <circle cx="0" cy="0" r="20" fill="#a72d65" opacity=".5"/>
  <g fill="url(#bouquet-petal-3d)" stroke="#ffe1eb" stroke-width="1.3"><ellipse cx="0" cy="-10" rx="11" ry="17"/><ellipse cx="10" cy="-3" rx="11" ry="17" transform="rotate(55 10 -3)"/><ellipse cx="7" cy="10" rx="11" ry="17" transform="rotate(125 7 10)"/><ellipse cx="-8" cy="9" rx="11" ry="17" transform="rotate(225 -8 9)"/><ellipse cx="-10" cy="-4" rx="11" ry="17" transform="rotate(300 -10 -4)"/></g>
  <circle r="8" fill="#f7a1c2"/><path d="M-5 1q4-12 11-5-2 10-11 5Z" fill="#9d255c"/>
 </g>
 <g transform="translate(99 28)">
  <circle r="20" fill="#b35c26" opacity=".45"/>
  <g fill="url(#bouquet-petal-light)" stroke="#fff0bd" stroke-width="1.3"><ellipse cx="0" cy="-10" rx="10" ry="16"/><ellipse cx="10" cy="-2" rx="10" ry="16" transform="rotate(60 10 -2)"/><ellipse cx="6" cy="10" rx="10" ry="16" transform="rotate(130 6 10)"/><ellipse cx="-8" cy="9" rx="10" ry="16" transform="rotate(230 -8 9)"/><ellipse cx="-10" cy="-3" rx="10" ry="16" transform="rotate(300 -10 -3)"/></g>
  <circle r="7" fill="#fff0a2"/><circle r="3" fill="#ad5428"/>
 </g>
 <g transform="translate(145 64)">
  <circle r="18" fill="#9b275c" opacity=".45"/>
  <g fill="url(#bouquet-petal-3d)" stroke="#ffe1eb" stroke-width="1.2"><ellipse cx="0" cy="-9" rx="9" ry="15"/><ellipse cx="9" cy="-1" rx="9" ry="15" transform="rotate(60 9 -1)"/><ellipse cx="5" cy="9" rx="9" ry="15" transform="rotate(130 5 9)"/><ellipse cx="-8" cy="8" rx="9" ry="15" transform="rotate(230 -8 8)"/><ellipse cx="-9" cy="-3" rx="9" ry="15" transform="rotate(300 -9 -3)"/></g>
  <circle r="6" fill="#ffe9a9"/>
 </g>
 <!-- wrapped stems -->
 <path d="M41 87Q73 129 92 145m7-114Q95 102 95 145m50-81q-28 47-49 82" stroke="#397b54" stroke-width="5" fill="none" stroke-linecap="round"/>
 <path d="M37 90 64 166q29 15 66 0l29-76q-60 23-122 0Z" fill="url(#bouquet-wrap-3d)" stroke="#fff1f1" stroke-width="2.5"/>
 <path d="M37 90q60 21 122 0" fill="none" stroke="#fff" stroke-width="4" opacity=".8"/>
 <path d="M84 151q10-12 20 0-5 12-10 14-6-2-10-14Z" fill="#f4d277" stroke="#fff4d5" stroke-width="1.5"/>
 <path d="M94 151q-22-8-17-21 11-6 18 13 8-21 20-13 5 13-21 21Z" fill="#da4d84" stroke="#ffe7ee" stroke-width="1.5"/>
 <g fill="#fff"><path d="M27 29l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/><circle cx="167" cy="28" r="2.2"/></g>
 </svg>`;
}

function build3DPresentSocialSVG() {
 return `<svg viewBox="0 0 190 190" role="presentation" aria-hidden="true">
 <defs>
  <linearGradient id="gift-box-pink-3d" x1=".1" y1="0" x2=".9" y2="1"><stop stop-color="#ffc6dc"/><stop offset=".45" stop-color="#d8458c"/><stop offset="1" stop-color="#76235e"/></linearGradient>
  <linearGradient id="gift-ribbon-gold-3d" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff7c0"/><stop offset=".48" stop-color="#e8b94c"/><stop offset="1" stop-color="#9e6827"/></linearGradient>
  <filter id="gift-shadow-3d" x="-30%" y="-20%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>
 </defs>
 <ellipse cx="95" cy="174" rx="64" ry="7" fill="#51234f" opacity=".22" filter="url(#gift-shadow-3d)"/>
 <path d="M31 73h130v94H31Z" fill="#7e245d" opacity=".3" transform="translate(0 5)"/>
 <path d="M30 68h130v96H30Z" rx="8" fill="url(#gift-box-pink-3d)" stroke="#ffe5f1" stroke-width="3"/>
 <path d="M80 68h28v96H80Z" fill="url(#gift-ribbon-gold-3d)" stroke="#fff6d5" stroke-width="1.3"/>
 <path d="M30 100h130v20H30Z" fill="url(#gift-ribbon-gold-3d)" stroke="#fff5cd" stroke-width="1.5"/>
 <path d="M43 79q31 14 27 56M150 80q-28 25-20 74" fill="none" stroke="#fff" stroke-width="3" opacity=".35"/>
 <path d="M92 70Q26 37 50 12q26-11 48 44 16-58 49-40 24 29-48 56Z" fill="url(#gift-ribbon-gold-3d)" stroke="#fff3c5" stroke-width="3"/>
 <path d="M93 70Q73 13 92 7q26-7 17 57" fill="none" stroke="#fff9d6" stroke-width="3" opacity=".8"/>
 <ellipse cx="94" cy="68" rx="15" ry="12" fill="#d54b8b" stroke="#ffe8f1" stroke-width="2"/>
 <circle cx="94" cy="68" r="5" fill="url(#gift-ribbon-gold-3d)"/>
 <path d="M43 143h105" stroke="#fff" stroke-width="2" opacity=".25"/>
 <g fill="#fff"><path d="M20 33l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/><path d="M166 40l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/></g>
 </svg>`;
}

function buildSeasonBannerArtworkSVG(seasonKey) {
 if (seasonKey === "new-year" || seasonKey === "christmas") return `<div class="season-banner-art" aria-hidden="true">${buildWinterBannerArtworkSVG()}</div>`;
 const art = {
  ramadan: `<svg viewBox="0 0 1200 270" role="presentation" aria-hidden="true">
   <defs>
    <linearGradient id="b-rm-gold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff4b2"/><stop offset=".45" stop-color="#e8b94e"/><stop offset="1" stop-color="#815126"/></linearGradient>
    <linearGradient id="b-rm-teal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#6ae5d2"/><stop offset=".52" stop-color="#128e92"/><stop offset="1" stop-color="#07455f"/></linearGradient>
    <radialGradient id="b-rm-glow"><stop stop-color="#ffe7a3" stop-opacity=".85"/><stop offset="1" stop-color="#ffe7a3" stop-opacity="0"/></radialGradient>
    <filter id="b-rm-shadow" x="-40%" y="-35%" width="180%" height="180%"><feGaussianBlur stdDeviation="8"/></filter>
   </defs>
   <circle cx="1050" cy="96" r="92" fill="url(#b-rm-glow)"/>
   <path d="M1045 15a75 75 0 1 0 101 97 84 84 0 1 1-101-97Z" fill="url(#b-rm-gold)" stroke="#fff3c4" stroke-width="5"/>
   <path d="M940 218q-24-45 17-72 37-23 72 5 27-45 72-16 37 25 15 83Z" fill="#0b9d91" opacity=".55"/>
   <path d="M0 226h1200v44H0Z" fill="#063d58" opacity=".46"/>
   <g fill="url(#b-rm-teal)" stroke="#b7fff0" stroke-width="4">
    <path d="M46 225V134h138v91Z"/><path d="M57 135q58-80 116 0Z"/>
    <path d="M80 225v-55q34-43 68 0v55Z" fill="#063f58"/>
    <path d="M220 225V155h74v70Z"/><path d="M225 156q32-48 64 0Z"/>
    <path d="M1000 225v-66h77v66Z"/><path d="M1004 160q34-56 69 0Z"/>
   </g>
   <g fill="url(#b-rm-gold)" stroke="#fff0b8" stroke-width="3">
    <path d="M188 18v16m-13 0h26l-4 12h-18Z"/><path d="M174 46h28l11 21v81l-25 30-25-30V67Z"/>
    <path d="M106 61v15m-11 0h22l-4 9h-14Z"/><path d="M100 85h34l-3 74-14 16-14-16Z"/>
    <path d="M1042 31v15m-13 0h26l-4 10h-18Z"/><path d="M1025 56h30l10 22v73l-25 27-25-27V78Z"/>
   </g>
   <g fill="#fff1b7" opacity=".85"><path d="M360 38l5 12 12 5-12 5-5 12-5-12-12-5 12-5Z"/><path d="M780 32l4 10 10 4-10 4-4 10-4-10-10-4 10-4Z"/><circle cx="900" cy="178" r="3"/></g>
   <path d="M0 244q125-38 248 0 126-32 250 0 130-37 252 0 120-30 245 0 110-30 205 0v26H0Z" fill="#0c8e85" opacity=".42"/>
  </svg>`,
  "eid-fitr": `<svg viewBox="0 0 1200 270" role="presentation" aria-hidden="true">
   <defs>
    <linearGradient id="b-ef-gold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff4ad"/><stop offset=".45" stop-color="#e6b746"/><stop offset="1" stop-color="#86511d"/></linearGradient>
    <linearGradient id="b-ef-turq" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#75e7ce"/><stop offset=".45" stop-color="#159d91"/><stop offset="1" stop-color="#07536b"/></linearGradient>
    <linearGradient id="b-ef-box" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffb0a7"/><stop offset=".55" stop-color="#df456d"/><stop offset="1" stop-color="#84264e"/></linearGradient>
    <filter id="b-ef-shadow" x="-40%" y="-35%" width="180%" height="180%"><feGaussianBlur stdDeviation="8"/></filter>
   </defs>
   <ellipse cx="165" cy="210" rx="135" ry="44" fill="#ffd879" opacity=".2" filter="url(#b-ef-shadow)"/>
   <path d="M150 28a77 77 0 1 0 98 103 85 85 0 1 1-98-103Z" fill="url(#b-ef-gold)" stroke="#fff4c8" stroke-width="4"/>
   <g transform="translate(52 82)" fill="url(#b-ef-gold)" stroke="#fff3c2" stroke-width="3">
    <path d="M57 0v20m-17 0h34l-5 16H45Z"/><path d="M34 36h46l15 29v84l-38 35-38-35V65Z"/><path d="M48 52h18v115H48Z" fill="#fff4c6" opacity=".45"/><path d="M25 96h65M28 132h59"/>
   </g>
   <g transform="translate(910 139)">
    <path d="M0 43h180v85H0Z" fill="url(#b-ef-box)" stroke="#fff0ef" stroke-width="4"/>
    <path d="M73 43h34v85H73Z" fill="url(#b-ef-gold)" stroke="#fff6d6" stroke-width="2"/>
    <path d="M0 73h180v18H0Z" fill="#f7d78c"/>
    <path d="M90 43Q30 7 48-14q26-16 48 35 20-56 53-36 21 29-54 61Z" fill="url(#b-ef-turq)" stroke="#d7fff5" stroke-width="3"/>
   </g>
   <path d="M0 231q135-38 265-3 125-40 250-4 125-36 250-1 120-37 235-1 105-35 200 0v48H0Z" fill="#fff1ca" opacity=".28"/>
   <g fill="#fff"><path d="M330 54l4 10 10 4-10 4-4 10-4-10-10-4 10-4Z"/><path d="M765 35l4 10 10 4-10 4-4 10-4-10-10-4 10-4Z"/><circle cx="820" cy="174" r="3"/></g>
  </svg>`,
  "eid-adha": `<svg viewBox="0 0 1200 270" role="presentation" aria-hidden="true">
   <defs>
    <linearGradient id="b-ea-green" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#9de3ba"/><stop offset=".48" stop-color="#238c72"/><stop offset="1" stop-color="#07443f"/></linearGradient>
    <linearGradient id="b-ea-gold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff3ad"/><stop offset=".5" stop-color="#d6a84d"/><stop offset="1" stop-color="#8a5b25"/></linearGradient>
    <linearGradient id="b-ea-wool" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#fff"/><stop offset=".55" stop-color="#e8f7ee"/><stop offset="1" stop-color="#9fc8b3"/></linearGradient>
    <filter id="b-ea-shadow" x="-35%" y="-35%" width="170%" height="170%"><feGaussianBlur stdDeviation="8"/></filter>
   </defs>
   <path d="M0 220q120-40 248 0 125-33 244 0 125-35 254 0 115-34 235 0 116-32 219 0v50H0Z" fill="#0a6254" opacity=".48"/>
   <g transform="translate(70 65)" fill="url(#b-ea-green)" stroke="#d8fff0" stroke-width="4">
    <path d="M0 163V64q95-90 190 0v99Z"/><path d="M32 163V90q63-67 126 0v73Z" fill="#0a4c4a"/>
    <path d="M53 163v-48q42-48 84 0v48Z" fill="url(#b-ea-gold)" stroke="#fff0b8" stroke-width="3"/>
    <path d="M82 60q13-38 31 0m-31-8q15-30 31 0" fill="none" stroke="#fff0ad" stroke-width="4"/>
   </g>
   <g transform="translate(876 96)">
    <ellipse cx="122" cy="79" rx="112" ry="68" fill="#5b956e" opacity=".22" filter="url(#b-ea-shadow)"/>
    <path d="M24 82q-19-27 8-45 14-34 49-23 30-21 51 7 34-13 49 23 35 9 23 43 9 30-25 40-27 18-51 1-28 15-50-5-39 14-49-24-32 5-28-17Z" fill="url(#b-ea-wool)" stroke="#b1d4c0" stroke-width="4"/>
    <path d="M152 51q36-28 58 7l3 31q-12 35-47 26-33-17-14-64Z" fill="#d79b73" stroke="#855740" stroke-width="4"/>
    <path d="M160 49q-14-35 5-39 22-1 20 33m8 8q20-29 33-10 7 19-11 28" fill="none" stroke="url(#b-ea-gold)" stroke-width="13" stroke-linecap="round"/>
    <ellipse cx="170" cy="76" rx="4" ry="5" fill="#243849"/><ellipse cx="204" cy="76" rx="4" ry="5" fill="#243849"/>
    <path d="M174 94q13 10 26 0" fill="none" stroke="#8b5045" stroke-width="4" stroke-linecap="round"/>
    <path d="M45 126v35m52-34v36" stroke="#c38763" stroke-width="10" stroke-linecap="round"/>
    <path d="M35 155h25m27 1h25" stroke="#554047" stroke-width="12" stroke-linecap="round"/>
    <path d="M145 110q31 18 65 0" stroke="url(#b-ea-gold)" stroke-width="13" fill="none"/>
    <circle cx="177" cy="124" r="9" fill="url(#b-ea-gold)" stroke="#fff2bc" stroke-width="3"/>
   </g>
   <g fill="url(#b-ea-gold)"><path d="M530 35l7 17 17 7-17 7-7 17-7-17-17-7 17-7Z"/><path d="M755 56l5 12 12 5-12 5-5 12-5-12-12-5 12-5Z"/></g>
  </svg>`,
  valentines: `<svg viewBox="0 0 1200 270" role="presentation" aria-hidden="true">
   <defs>
    <linearGradient id="b-vh-pink" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffc0d7"/><stop offset=".42" stop-color="#ee639d"/><stop offset="1" stop-color="#8d245e"/></linearGradient>
    <linearGradient id="b-vh-leaf" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#a5e6aa"/><stop offset=".5" stop-color="#388c62"/><stop offset="1" stop-color="#165239"/></linearGradient>
    <filter id="b-vh-shadow" x="-35%" y="-35%" width="170%" height="170%"><feGaussianBlur stdDeviation="7"/></filter>
   </defs>
   <ellipse cx="180" cy="212" rx="138" ry="28" fill="#571b49" opacity=".2" filter="url(#b-vh-shadow)"/>
   <g transform="translate(102 48)">
    <path d="M35 153q-12-75 23-118m-12 63q-39-37-53-14 8 34 54 35m-35-57q-6-34 22-38 22 14 11 43" fill="none" stroke="#2a754d" stroke-width="8" stroke-linecap="round"/>
    <g fill="url(#b-vh-pink)" stroke="#ffe6ef" stroke-width="3"><circle cx="58" cy="30" r="29"/><circle cx="15" cy="68" r="27"/><circle cx="86" cy="84" r="31"/></g>
    <g fill="#ffdb83"><circle cx="58" cy="30" r="9"/><circle cx="15" cy="68" r="8"/><circle cx="86" cy="84" r="9"/></g>
    <g fill="url(#b-vh-leaf)"><path d="M34 104q-46-20-39 10 24 27 39-10Zm59-48q34-25 39 4-19 24-39-4Z"/></g>
   </g>
   <g transform="translate(885 30)">
    <path d="M130 202Q8 124 33 56q25-55 97-12 75-48 107 13 31 68-107 145Z" fill="#6f1c50" opacity=".35" transform="translate(0 7)"/>
    <path d="M130 195Q8 117 33 49q25-55 97-12 75-48 107 13 31 68-107 145Z" fill="url(#b-vh-pink)" stroke="#ffe4ef" stroke-width="5"/>
    <path d="M53 62q18-35 50-15 15 9 20 27" fill="none" stroke="#fff1f7" stroke-width="11" stroke-linecap="round" opacity=".75"/>
    <path d="M155 104l7 16 16 7-16 7-7 16-7-16-16-7 16-7Z" fill="#fff"/>
   </g>
   <g fill="#fff2f7"><path d="M480 36l5 12 12 5-12 5-5 12-5-12-12-5 12-5Z"/><path d="M724 65l4 10 10 4-10 4-4 10-4-10-10-4 10-4Z"/></g>
  </svg>`,
  "mothers-day": `<svg viewBox="0 0 1200 270" role="presentation" aria-hidden="true">
   <defs>
    <linearGradient id="b-md-petal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffe6f1"/><stop offset=".45" stop-color="#e980b0"/><stop offset="1" stop-color="#8e4c90"/></linearGradient>
    <linearGradient id="b-md-leaf" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#b2edc0"/><stop offset=".5" stop-color="#438d69"/><stop offset="1" stop-color="#1c574a"/></linearGradient>
    <linearGradient id="b-md-vase" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff0d0"/><stop offset=".5" stop-color="#c58abf"/><stop offset="1" stop-color="#744978"/></linearGradient>
    <filter id="b-md-shadow" x="-35%" y="-35%" width="170%" height="170%"><feGaussianBlur stdDeviation="8"/></filter>
   </defs>
   <ellipse cx="150" cy="222" rx="132" ry="24" fill="#4a2e61" opacity=".18" filter="url(#b-md-shadow)"/>
   <g transform="translate(40 26)">
    <path d="M103 176Q48 93 53 44m54 132Q98 87 121 37m-14 141q42-93 80-109" fill="none" stroke="#347753" stroke-width="7" stroke-linecap="round"/>
    <g fill="url(#b-md-leaf)" stroke="#e3ffe9" stroke-width="2"><path d="M64 107Q8 50 20 31q50 0 64 68Zm54-33q0-60 29-69 26 43-13 86Zm27 54q40-47 63-26-6 45-59 44Z"/></g>
    <g fill="url(#b-md-petal)" stroke="#fff0f8" stroke-width="2.5">
     <g transform="translate(48 42)"><ellipse cy="-16" rx="13" ry="23"/><ellipse cx="16" cy="-3" rx="13" ry="23" transform="rotate(65 16 -3)"/><ellipse cx="9" cy="14" rx="13" ry="23" transform="rotate(140 9 14)"/><ellipse cx="-12" cy="12" rx="13" ry="23" transform="rotate(230 -12 12)"/><ellipse cx="-17" cy="-4" rx="13" ry="23" transform="rotate(300 -17 -4)"/></g>
     <g transform="translate(121 34)"><ellipse cy="-14" rx="12" ry="21"/><ellipse cx="14" cy="-2" rx="12" ry="21" transform="rotate(65 14 -2)"/><ellipse cx="8" cy="13" rx="12" ry="21" transform="rotate(140 8 13)"/><ellipse cx="-11" cy="11" rx="12" ry="21" transform="rotate(230 -11 11)"/><ellipse cx="-15" cy="-4" rx="12" ry="21" transform="rotate(300 -15 -4)"/></g>
     <g transform="translate(187 77)"><ellipse cy="-13" rx="11" ry="19"/><ellipse cx="13" cy="-2" rx="11" ry="19" transform="rotate(65 13 -2)"/><ellipse cx="7" cy="12" rx="11" ry="19" transform="rotate(140 7 12)"/><ellipse cx="-10" cy="10" rx="11" ry="19" transform="rotate(230 -10 10)"/><ellipse cx="-14" cy="-4" rx="11" ry="19" transform="rotate(300 -14 -4)"/></g>
    </g>
    <g fill="#ffd77a" stroke="#fff2c3" stroke-width="2"><circle cx="48" cy="42" r="8"/><circle cx="121" cy="34" r="8"/><circle cx="187" cy="77" r="7"/></g>
    <path d="M49 147q71 25 145-4l-20 82q-55 24-104 0Z" fill="url(#b-md-vase)" stroke="#fff0f6" stroke-width="4"/>
    <path d="M60 155q60 18 124 0" stroke="#fff" stroke-width="5" fill="none" opacity=".65"/>
    <path d="M104 176q18-13 35 0-10 16-18 19-10-4-17-19Z" fill="#f5d78c" stroke="#fff3c9" stroke-width="2"/>
   </g>
   <g transform="translate(940 132)">
    <path d="M0 39h142v91H0Z" fill="#7a4287" opacity=".35" transform="translate(0 5)"/>
    <path d="M0 35h142v94H0Z" fill="url(#b-md-vase)" stroke="#fff2fb" stroke-width="4"/>
    <path d="M55 35h32v94H55Z" fill="#f0c36c" stroke="#fff4cf" stroke-width="2"/>
    <path d="M0 66h142v16H0Z" fill="#f4d48a"/>
    <path d="M72 35Q18 5 35-13q23-12 37 34 22-43 47-24 17 25-47 45Z" fill="url(#b-md-petal)" stroke="#fff0f7" stroke-width="3"/>
    <ellipse cx="72" cy="35" rx="13" ry="10" fill="#e8b65b" stroke="#fff6d4" stroke-width="2"/>
   </g>
   <g fill="#fff"><path d="M488 42l4 10 10 4-10 4-4 10-4-10-10-4 10-4Z"/><path d="M730 78l4 9 9 4-9 4-4 9-4-9-9-4 9-4Z"/></g>
  </svg>`
 };
 const svg = art[seasonKey];
 return svg ? `<div class="season-banner-art" aria-hidden="true">${svg}</div>` : "";
}

function buildSeason3DTopTrim(seasonKey) {
 if (seasonKey === "valentines") return `<div class="season-3d-top-trim season-3d-top-trim-hearts" aria-hidden="true">
  <svg viewBox="0 0 1200 130" preserveAspectRatio="none">
   <defs><linearGradient id="top-heart-3d" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffd5e5"/><stop offset=".5" stop-color="#e84e91"/><stop offset="1" stop-color="#85234f"/></linearGradient></defs>
   <path d="M0 12Q270 115 600 74T1200 12" fill="none" stroke="#8f315c" stroke-width="10"/>
   <g fill="url(#top-heart-3d)" stroke="#fff0f7" stroke-width="3">
    <path d="M150 53Q112 24 95 47q-21 31 55 77 77-46 55-77-17-23-55 6Z"/>
    <path d="M390 71Q360 47 345 66q-16 24 45 60 61-36 45-60-15-19-45 5Z"/>
    <path d="M810 71Q780 47 765 66q-16 24 45 60 61-36 45-60-15-19-45 5Z"/>
    <path d="M1050 53Q1012 24 995 47q-21 31 55 77 77-46 55-77-17-23-55 6Z"/>
   </g>
   <g fill="#fff"><circle cx="270" cy="65" r="4"/><circle cx="600" cy="75" r="5"/><circle cx="930" cy="65" r="4"/></g>
  </svg></div>`;
 if (seasonKey === "mothers-day") return `<div class="season-3d-top-trim season-3d-top-trim-flowers" aria-hidden="true">
  <svg viewBox="0 0 1200 130" preserveAspectRatio="none">
   <defs><linearGradient id="top-flower-petal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff1fa"/><stop offset=".52" stop-color="#e78dc4"/><stop offset="1" stop-color="#8a4a91"/></linearGradient><linearGradient id="top-flower-leaf" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#b4edbe"/><stop offset="1" stop-color="#297154"/></linearGradient></defs>
   <path d="M0 16Q260 122 600 77T1200 14" fill="none" stroke="#39794f" stroke-width="9"/>
   <g fill="url(#top-flower-leaf)"><path d="M125 61q-40-45-55-18 16 45 55 18Zm1010 2q40-45 55-18-16 45-55 18Z"/></g>
   <g fill="url(#top-flower-petal)" stroke="#fff2fa" stroke-width="2.5">
    <g transform="translate(120 58)"><ellipse cy="-18" rx="12" ry="22"/><ellipse cx="17" cy="-3" rx="12" ry="22" transform="rotate(60 17 -3)"/><ellipse cx="10" cy="17" rx="12" ry="22" transform="rotate(130 10 17)"/><ellipse cx="-12" cy="15" rx="12" ry="22" transform="rotate(230 -12 15)"/><ellipse cx="-18" cy="-4" rx="12" ry="22" transform="rotate(300 -18 -4)"/></g>
    <g transform="translate(390 79)"><ellipse cy="-14" rx="10" ry="18"/><ellipse cx="14" cy="-2" rx="10" ry="18" transform="rotate(60 14 -2)"/><ellipse cx="8" cy="13" rx="10" ry="18" transform="rotate(130 8 13)"/><ellipse cx="-10" cy="11" rx="10" ry="18" transform="rotate(230 -10 11)"/><ellipse cx="-14" cy="-3" rx="10" ry="18" transform="rotate(300 -14 -3)"/></g>
    <g transform="translate(810 79)"><ellipse cy="-14" rx="10" ry="18"/><ellipse cx="14" cy="-2" rx="10" ry="18" transform="rotate(60 14 -2)"/><ellipse cx="8" cy="13" rx="10" ry="18" transform="rotate(130 8 13)"/><ellipse cx="-10" cy="11" rx="10" ry="18" transform="rotate(230 -10 11)"/><ellipse cx="-14" cy="-3" rx="10" ry="18" transform="rotate(300 -14 -3)"/></g>
    <g transform="translate(1080 58)"><ellipse cy="-18" rx="12" ry="22"/><ellipse cx="17" cy="-3" rx="12" ry="22" transform="rotate(60 17 -3)"/><ellipse cx="10" cy="17" rx="12" ry="22" transform="rotate(130 10 17)"/><ellipse cx="-12" cy="15" rx="12" ry="22" transform="rotate(230 -12 15)"/><ellipse cx="-18" cy="-4" rx="12" ry="22" transform="rotate(300 -18 -4)"/></g>
   </g>
   <g fill="#ffd879" stroke="#fff4c8" stroke-width="2"><circle cx="120" cy="58" r="8"/><circle cx="390" cy="79" r="7"/><circle cx="810" cy="79" r="7"/><circle cx="1080" cy="58" r="8"/></g>
  </svg></div>`;
 return "";
}

function buildSeasonSocialScene(seasonKey) {
  let leftArt = "", rightArt = "", extra = "";

  if (seasonKey === "christmas" || seasonKey === "new-year") {
    leftArt = buildSantaSocialSVG();
    rightArt = buildSnowmanSocialSVG();
    extra = buildSeasonCenterpieceSVG(seasonKey);
  } else if (seasonKey === "ramadan") {
    leftArt = buildRamadanPuppetSVG("boy") + `<span class="scene-mini mosque-mini">${buildRamadanMosqueSocialSVG()}</span>`;
    rightArt = buildRamadanPuppetSVG("girl") + `<span class="scene-mini cannon-mini">${buildRamadanCannonSVG()}</span>`;
    extra = buildRamadanCenterSceneSVG();
  } else if (seasonKey === "eid-fitr") {
    leftArt = buildRamadanPuppetSVG("boy");
    rightArt = buildRamadanPuppetSVG("girl");
    extra = buildSeasonCenterpieceSVG(seasonKey);
  } else if (seasonKey === "eid-adha") {
    leftArt = buildRamadanPuppetSVG("boy");
    rightArt = buildEidSheepSocialSVG();
    extra = buildSeasonCenterpieceSVG(seasonKey);
  } else if (seasonKey === "valentines") {
    leftArt = build3DRoseBouquetSVG();
    rightArt = buildGlossyHeartSocialSVG();
    extra = buildSeasonCenterpieceSVG(seasonKey);
  } else if (seasonKey === "mothers-day") {
    leftArt = build3DRoseBouquetSVG();
    rightArt = build3DPresentSocialSVG();
    extra = buildSeasonCenterpieceSVG(seasonKey);
  }

  return `<div class="season-social-side season-social-left">${leftArt}</div>
    <div class="season-social-side season-social-right">${rightArt}</div>
    ${extra}`;
}

let siteRgbClockTimer = null;
let siteRgbClockVisibilityBound = false;
function renderSiteRgbClock() {
  const target = document.getElementById("siteRgbClockScreen");
  if (!target) return;
  target.innerHTML = `
    <span id="siteRgbClockDigits" class="site-rgb-clock-digits">--:--:--</span>
    <span id="siteRgbClockPeriod" class="site-rgb-clock-period">AM</span>`;
}
function updateNewYearClock() {
  const digits = document.getElementById("siteRgbClockDigits");
  const period = document.getElementById("siteRgbClockPeriod");
  if (!digits || !period) {
    renderSiteRgbClock();
  }
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Cairo",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hourCycle: "h12"
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const hh = String((Number(values.hour) % 12) || 12).padStart(2, "0");
  const mm = values.minute || "00";
  const ss = values.second || "00";
  const digitNode = document.getElementById("siteRgbClockDigits");
  const periodNode = document.getElementById("siteRgbClockPeriod");
  if (digitNode) digitNode.textContent = `${hh}:${mm}:${ss}`;
  if (periodNode) periodNode.textContent = (values.dayPeriod || "AM").toUpperCase();
}
function startNewYearClock() {
  if (siteRgbClockTimer) clearInterval(siteRgbClockTimer);
  renderSiteRgbClock();
  updateNewYearClock();
  if (!siteRgbClockVisibilityBound) {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (siteRgbClockTimer) clearInterval(siteRgbClockTimer);
        siteRgbClockTimer = null;
      } else {
        updateNewYearClock();
        if (!siteRgbClockTimer) siteRgbClockTimer = setInterval(updateNewYearClock, 1000);
      }
    });
    siteRgbClockVisibilityBound = true;
  }
  if (!document.hidden) siteRgbClockTimer = setInterval(updateNewYearClock, 1000);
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

function buildWinterBannerArtworkSVG() {
 return `<svg viewBox="0 0 1200 270" preserveAspectRatio="xMidYMid slice" role="presentation" aria-hidden="true">
 <defs>
  <linearGradient id="wb-mountain-v2" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#9ed9ff"/><stop offset="1" stop-color="#1b5c9f"/></linearGradient>
  <linearGradient id="wb-house-v2" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f8d18b"/><stop offset="1" stop-color="#9b5a35"/></linearGradient>
  <linearGradient id="wb-gift-v2" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffdc79"/><stop offset=".55" stop-color="#ed394d"/><stop offset="1" stop-color="#a31536"/></linearGradient>
  <linearGradient id="wb-snow-v2" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#a8d9f5"/></linearGradient>
 </defs>
 <path d="M0 196 95 120l60 49 93-97 82 91 90-80 72 96 100-112 83 107 104-83 93 100 92-89 103 85 91-58 82 67v74H0Z" fill="url(#wb-mountain-v2)" opacity=".65"/>
 <path d="m78 135 77 34 93-97 82 91 90-80 72 96 100-112 83 107 104-83 93 100 92-89 103 85" fill="none" stroke="#dff5ff" stroke-width="8" stroke-linejoin="round" opacity=".88"/>
 <path d="M0 207q102-47 205-8 91-43 187-3 112-45 218-3 111-42 213-2 99-38 188-1 97-37 189 4v46H0Z" fill="url(#wb-snow-v2)"/>
 <path d="M0 228q110-27 204 1 102-30 201 0 115-30 214 0 110-27 210 0 105-23 203 0 91-19 168-1v42H0Z" fill="#effaff"/>
 <g fill="none" stroke-linecap="round">
  <g stroke="#ffcf72" stroke-width="4" transform="translate(120 81)"><path d="M0-43v19M0 24v19M-43 0h19M24 0h19M-30-30l14 14m32 32 14 14M30-30 16-16m-32 32-14 14"/><circle r="5" fill="#ffe38d" stroke="none"/></g>
  <g stroke="#ff8bb6" stroke-width="3.5" transform="translate(1080 78)"><path d="M0-39v17M0 22v17M-39 0h17M22 0h17M-27-27l12 12m30 30 12 12M27-27 15-15m-30 30-12 12"/><circle r="5" fill="#ffe3ef" stroke="none"/></g>
 </g>
 <g stroke="#dff6ff" stroke-width="3" stroke-linejoin="round">
  <path d="M28 213 83 80l55 133Z" fill="#0c477c"/><path d="m43 177 40-97 40 97Z" fill="#17689a"/>
  <path d="M67 213v-21h32v21" fill="#80583c"/>
  <path d="M2 225 42 134l40 91Z" fill="#0b3d70"/><path d="M14 198l28-64 28 64Z" fill="#1a689a"/>
  <path d="M1100 218 1150 90l50 128Z" fill="#0b4778"/><path d="m1114 179 36-89 36 89Z" fill="#176da0"/>
 </g>
 <g transform="translate(155 136)">
  <path d="M0 54 67 0l74 54v70H0Z" fill="url(#wb-house-v2)" stroke="#7f482f" stroke-width="4"/>
  <path d="M-12 57 66-5l86 62-10 12L66 14 0 69Z" fill="#7e4b3a" stroke="#f4d8a2" stroke-width="4"/>
  <path d="M21 76h36v48H21Z" fill="#633d32" stroke="#ffdc9a" stroke-width="3"/>
  <path d="M78 69h38v28H78Z" fill="#3b86b1" stroke="#ffe5b3" stroke-width="4"/>
  <path d="M97 69v28M78 83h38" stroke="#ffe7ba" stroke-width="3"/>
  <path d="M-4 56q70-20 146 0" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/>
  <path d="M28 43 67 13l43 30" fill="none" stroke="#dff7ff" stroke-width="6" stroke-linecap="round"/>
  <path d="M25 35 67 0l48 35" fill="none" stroke="#fff" stroke-width="5"/>
 </g>
 <g stroke="#e7f8ff" stroke-width="3" stroke-linejoin="round"><path d="M1000 218 1050 87l52 131Z" fill="#0b4b7b"/><path d="m1014 179 36-92 37 92Z" fill="#19719b"/><path d="M1039 218v-20h22v20" fill="#81553b"/></g>
 <g transform="translate(915 184)">
  <path d="M0 20h80v50H0Z" fill="url(#wb-gift-v2)" stroke="#fff" stroke-width="3"/>
  <path d="M34 20h13v50H34Z" fill="#ffe9a8"/><path d="M0 37h80v9H0Z" fill="#ffe9a8"/>
  <path d="M40 21Q9 7 20-7q16-8 26 20 13-31 29-18 8 17-35 26Z" fill="#2ac58d" stroke="#fff" stroke-width="2"/>
 </g>
 <g transform="translate(1080 198)"><path d="M0 15h62v42H0Z" fill="#226fc3" stroke="#fff" stroke-width="3"/><path d="M25 15h12v42H25Z" fill="#fff0b8"/><path d="M0 29h62v8H0Z" fill="#fff0b8"/></g>

 <!-- 3D-style animated reindeer -->
 <g transform="translate(210 145) scale(.72)">
  <g class="winter-reindeer-motion">
   <ellipse cx="115" cy="96" rx="95" ry="17" fill="#123b64" opacity=".24"/>
   <path d="M48 69Q28 43 42 18l22-8 30 24 45 5 27 27-14 24-77 1Z" fill="#a85a27" stroke="#6d351d" stroke-width="5"/>
   <path d="M50 69 40 121l12 3 24-47m26 0 7 47 13-1 3-49m33-3 13 47 13-2-5-56" fill="none" stroke="#87431f" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
   <path d="M40 20Q18-1 27-22m7 18Q0-18 1-39m27 20Q52-37 45-53m-12 31Q-4-48-17-55" fill="none" stroke="#f6d78b" stroke-width="7" stroke-linecap="round"/>
   <path d="M65 24Q45 4 56-15m8 15Q37-21 43-37m20 26Q84-31 80-47" fill="none" stroke="#f6d78b" stroke-width="6" stroke-linecap="round"/>
   <path d="M130 31q28-32 52-10l12 22-15 31-43-4Z" fill="#bd6c31" stroke="#6d351d" stroke-width="5"/>
   <path d="M173 27q15-9 22 5l-10 19-17-6Z" fill="#f7d7c5"/>
   <ellipse cx="186" cy="50" rx="13" ry="10" fill="#d7192d"/>
   <circle cx="166" cy="34" r="5" fill="#fff"/><circle cx="168" cy="34" r="2.5" fill="#16253b"/>
   <path d="M41 57q-18 2-25-15" fill="none" stroke="#a85a27" stroke-width="8" stroke-linecap="round"/>
   <path d="M51 56q70 30 119 5" fill="none" stroke="#c51d36" stroke-width="14" stroke-linecap="round"/>
   <circle cx="81" cy="66" r="5" fill="#ffdb78"/><circle cx="132" cy="66" r="5" fill="#ffdb78"/>
  </g>
 </g>
 <!-- Santa and the polished red-and-gold sleigh -->
 <g transform="translate(760 146) scale(.62)">
  <g class="winter-sleigh-motion">
   <ellipse cx="190" cy="142" rx="205" ry="20" fill="#0b3962" opacity=".24"/>
   <path d="M4 113q-34 28 7 47h319q41-10 13-42l-29-18H36Z" fill="none" stroke="#f5c64e" stroke-width="13" stroke-linecap="round"/>
   <path d="M26 60h265q38 0 31 35l-16 48H67Q14 128 26 60Z" fill="#c91632" stroke="#ffd45d" stroke-width="10"/>
   <path d="M48 75h233q20 0 14 23l-8 22H77Q39 116 48 75Z" fill="#ed3146" stroke="#ff9b65" stroke-width="4"/>
   <path d="M36 58q-18-33 8-44l34 12 17-27 20 25 35-17 19 27 43-7 16 25" fill="none" stroke="#f7c94d" stroke-width="10" stroke-linecap="round"/>
   <g transform="translate(95 -8)">
    <path d="M48 63q-43 7-46 51l22 34h88l23-37q-7-45-50-49Z" fill="#d71935" stroke="#8d1027" stroke-width="5"/>
    <path d="M34 40q-6-34 25-42 36-7 52 22l-5 35-67 8Z" fill="#f1bd91" stroke="#d58c65" stroke-width="4"/>
    <path d="M22 40q-19-39 20-58 40-20 69 13l-4 16q-35-15-65 8Z" fill="#d71935" stroke="#fff" stroke-width="10" stroke-linejoin="round"/>
    <path d="M39-9q38-23 66 3l-11 11q-25-12-49 5Z" fill="#fff"/>
    <path d="M37 55q-2 48 31 50 40-1 44-47-17 22-39 17-20 1-36-20Z" fill="#fff" stroke="#dceeff" stroke-width="4"/>
    <circle cx="54" cy="34" r="6" fill="#fff"/><circle cx="86" cy="34" r="6" fill="#fff"/>
    <circle cx="56" cy="34" r="3" fill="#26384d"/><circle cx="88" cy="34" r="3" fill="#26384d"/>
    <path d="M61 49q12 12 24 0" fill="none" stroke="#9b3d39" stroke-width="4" stroke-linecap="round"/>
    <path d="M10 81q-25-12-19-38 5-17 24-13 18 7 13 27l-5 23Z" fill="#d71935" stroke="#fff" stroke-width="7"/>
    <path d="M-5 40q-12-26 8-31 15 1 15 17" fill="none" stroke="#d71935" stroke-width="17" stroke-linecap="round"/>
   </g>
   <g transform="translate(250 8)">
    <path d="M0 35h67v60H0Z" fill="#2478d4" stroke="#ffd65b" stroke-width="5"/>
    <path d="M26 35h15v60H26Z" fill="#ffd65b"/><path d="M0 55h67v12H0Z" fill="#ffd65b"/>
    <path d="M33 34Q6 17 19 3q16-9 21 21Q55-7 69 7q8 18-36 27Z" fill="#e62c45" stroke="#fff" stroke-width="3"/>
   </g>
   <path d="M-6 118q-35-15-43 12 3 28 39 23" fill="none" stroke="#f6ca52" stroke-width="11" stroke-linecap="round"/>
  </g>
 </g>
 <g class="winter-snow-drift" fill="#fff" opacity=".95">
  <circle cx="420" cy="35" r="4"/><circle cx="530" cy="88" r="3"/><circle cx="680" cy="30" r="4"/>
  <circle cx="740" cy="102" r="3"/><circle cx="930" cy="34" r="4"/><circle cx="1030" cy="116" r="3"/>
 </g>
 <g fill="#fff"><path d="M285 45l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/><path d="M870 44l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/><circle cx="340" cy="119" r="3"/><circle cx="840" cy="137" r="3"/><circle cx="740" cy="52" r="2.5"/></g>
 </svg>`;
}

function buildSeasonGreetingSideSVG(seasonKey, side) {
  const flip = side === "right" ? ' transform="translate(120 0) scale(-1 1)"' : "";
  let ornament = "";
  if (seasonKey === "christmas" || seasonKey === "new-year") {
    ornament = `<path d="M28 0 C24 24 43 34 38 57" fill="none" stroke="#dff5ff" stroke-width="2.5"/>
      <path d="M38 55v13" stroke="#f5d77e" stroke-width="3"/>
      <path d="M38 68 44 82 59 84 48 95 51 110 38 102 25 110 28 95 17 84 32 82Z" fill="#fff0a8" stroke="#fff" stroke-width="2"/>
      <path d="M80 0 C83 24 67 36 78 57" fill="none" stroke="#dff5ff" stroke-width="2.5"/>
      <path d="M78 55v16" stroke="#f5d77e" stroke-width="3"/>
      <circle cx="78" cy="91" r="16" fill="#d92f52" stroke="#ffe7b0" stroke-width="3"/>
      <path d="M70 74h16v7H70z" fill="#f5d77e"/>`;
  } else if (seasonKey === "ramadan" || seasonKey === "eid-fitr" || seasonKey === "eid-adha") {
    ornament = `<path d="M32 0v35M84 0v25" stroke="#f3d58a" stroke-width="2.5"/>
      <path d="M32 35h22l-3 9H35Z" fill="#e9bb55" stroke="#fff0bd" stroke-width="1.5"/>
      <path d="M25 44h36l-4 47-14 15-14-15Z" fill="#e7b64c" stroke="#fff0bd" stroke-width="2"/>
      <path d="M43 49v49M27 67h32" stroke="#fff0bd" stroke-width="2" opacity=".8"/>
      <path d="M84 25a18 18 0 1 0 24 25 21 21 0 1 1-24-25Z" fill="#ffe8a0" stroke="#fff5d4" stroke-width="2"/>
      <path d="M84 59l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1Z" fill="#fff1b5"/>`;
  } else if (seasonKey === "valentines") {
    ornament = `<path d="M28 0v34M84 0v34" stroke="#ffd5e5" stroke-width="2.5"/>
      <path d="M56 46c-24-22-42 7 0 38 42-31 24-60 0-38Z" fill="#f34f88" stroke="#ffe1ed" stroke-width="3"/>
      <path d="M28 35c-16-15-29 5 0 26 29-21 16-41 0-26Z" fill="#ff9cbd" stroke="#fff0f5" stroke-width="2"/>`;
  } else {
    ornament = `<path d="M28 0v38M84 0v38" stroke="#f8d7e9" stroke-width="2.5"/>
      <path d="M56 65c-3-15-20-16-20-3 0 12 20 24 20 24s20-12 20-24c0-13-17-12-20 3Z" fill="#e98ab8" stroke="#fff0fa" stroke-width="2"/>
      <g transform="translate(28 58)" fill="#f7b7d7" stroke="#fff0fa" stroke-width="1.5"><ellipse cy="-9" rx="5" ry="10"/><ellipse cy="9" rx="5" ry="10"/><ellipse cx="-9" rx="10" ry="5"/><ellipse cx="9" rx="10" ry="5"/><circle r="4" fill="#ffe49a"/></g>`;
  }
  return `<svg viewBox="0 0 120 125" role="presentation" aria-hidden="true"><g${flip}>${ornament}</g></svg>`;
}

function applySeasonTheme(mode, isPreview = false) {
  const resolvedMode = mode === "auto" ? getAutomaticSeason() : mode;
  const seasonKey = resolvedMode && SEASON_OPTIONS[resolvedMode] ? resolvedMode : null;
  const season = seasonKey ? SEASON_OPTIONS[seasonKey] : null;
  document.documentElement.dataset.season = seasonKey || "none";
  renderSeasonDecorations(seasonKey);
  // The same greeting-banner layout is shared by every seasonal theme.
  document.documentElement.style.setProperty("--season-primary", season?.colors[0] || "#082e70");
  document.documentElement.style.setProperty("--season-secondary", season?.colors[1] || "#0879dc");
  document.documentElement.style.setProperty("--season-soft", season?.colors[2] || "#eaf4ff");

  const banner = $("seasonBanner");
  if (banner) {
    banner.classList.toggle("hidden", !season);
    banner.innerHTML = season ? `
      <span class="season-banner-atmosphere" aria-hidden="true"></span>
      <div class="season-greeting-side season-greeting-side-left" aria-hidden="true">${buildSeasonGreetingSideSVG(seasonKey, "left")}</div>
      <div class="season-greeting-side season-greeting-side-right" aria-hidden="true">${buildSeasonGreetingSideSVG(seasonKey, "right")}</div>
      <div class="season-greeting-content">
        <span class="season-greeting-eyebrow">${season.eyebrow || "خشابيتا بتحتفل معاكم"}</span>
        <strong>${season.title}</strong>
        <span class="season-greeting-subtitle">${season.subtitle}</span>
        <span class="season-greeting-glow-line" aria-hidden="true"></span>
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
function optimizedImageUrl(url,width=800){
 if(!url||!/^https:\/\/res\.cloudinary\.com\//i.test(url))return url;
 const marker="/image/upload/";
 if(!url.includes(marker)||/\/image\/upload\/(?:[^/]*,)*(?:f_auto|q_auto|w_\d+)/.test(url))return url;
 return url.replace(marker,marker+`f_auto,q_auto,w_${Math.max(160,Math.min(1600,Number(width)||800))},c_limit/`);
}
function showAdmin(on){$("catalog").classList.toggle("hidden",on);$("admin").classList.toggle("hidden",!on);$("adminBtn").textContent=on?"عرض الكتالوج":"دخول الإدارة";if(on)loadAdminStats();}function waLink(p){const amount=isOfferProduct(p)?p.offerPrice:p.price;const priceText=isOfferProduct(p)?("السعر بعد الخصم "+amount+" جنيه بدل "+p.price+" جنيه"):("السعر "+(amount||"")+" جنيه");const orderNote=productAvailability(p)==="made-to-order"?" - المنتج بيتنفذ حسب الطلب":"";return "https://wa.me/201116026022?text="+encodeURIComponent("السلام عليكم، عايز أطلب "+p.name+" - الكود "+(p.sku||"")+" - "+priceText+orderNote);}

function render(){
const cats=[...new Set(["هدايا مخصصة","شبكة وخطوبة","أدوات مكتبية","دروع وتكريم","ألعاب وبازل","رمضان والأعياد","مجسمات معمارية","ديكورات منزلية","مركبات","أنتيكات","أدوات مدرسية وتعليمية","منوعات",...products.map(p=>p.category).filter(Boolean)])]; const chosen=$("categoryFilter").value;
 $("categoryFilter").innerHTML='<option value="">كل الأقسام</option>'+cats.map(c=>`<option value="${safe(c)}">${safe(c)}</option>`).join("");
 $("categoryFilter").value=cats.includes(chosen)?chosen:"";
 const term=$("search").value.trim().toLowerCase();
 const selectedAvailability=$("availabilityFilter")?.value||"";
 const filtered=products.filter(p=>(!$("categoryFilter").value||p.category===$("categoryFilter").value)&&(!selectedAvailability||productAvailability(p)===selectedAvailability)&&(!term||[p.name,p.sku,p.category,p.description].join(" ").toLowerCase().includes(term)));
 // الصفحة الرئيسية تعرض أحدث 20 منتجًا فقط؛ الأقسام والبحث يعرضان كل النتائج المطابقة.
 const isHomeView=!$("categoryFilter").value&&!term&&!selectedAvailability;
 const visible=isHomeView?filtered.slice(0,20):filtered;
 // products مرتبة حسب createdAt تنازليًا؛ الشارة تخص أحدث خمسة في الكتالوج كله، لا نتائج الفلتر فقط.

 const displayNote=$("productDisplayNote");
 if(displayNote){
   if(isHomeView) displayNote.textContent=`أحدث ${visible.length} منتج من اجمالي ${products.length} منتجًا • تصفّح الأقسام لباقي المنتجات`;
   else if($("categoryFilter").value) displayNote.textContent=`يعرض قسم «${$("categoryFilter").value}» عدد ${visible.length} منتجًا.`;
   else if(selectedAvailability) displayNote.textContent=`المنتجات المصنفة «${availabilityLabel({availabilityStatus:selectedAvailability})}»: ${visible.length}.`;
   else displayNote.textContent=`نتائج البحث: ${visible.length} منتجًا.`;
 }
 $("products").innerHTML=visible.length?visible.map(p=>{
   const imgs=productImages(p), cover=imgs[0];
   const isNew=products.indexOf(p)>=0 && products.indexOf(p)<5;
   return `<article class="card">
     <button class="card-photo" data-open="${safe(p.id)}" aria-label="عرض تفاصيل ${safe(p.name)}">
       ${cover?`<img src="${safe(optimizedImageUrl(cover,520))}" alt="${safe(p.name)}" loading="lazy" decoding="async">`:`<span class="photo-placeholder" aria-hidden="true">▧</span>`}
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
try { startSeasonSettingsListener(); } catch(error) {
 console.warn("Season settings listener could not start:",error);
 catalogRuntime.seasonSettingsError = String(error?.code || error?.message || error);
}

function startListener(){
 try {
  if(unsubscribe)unsubscribe();
  const q=query(collection(db,"products"),orderBy("createdAt","desc"));
  catalogRuntime.productsListenerStarted = true;
  unsubscribe=onSnapshot(q,snap=>{
   catalogRuntime.productsSnapshotReceived = true;
   catalogRuntime.productsCount = snap.size;
   try {
    products=snap.docs.map(d=>({id:d.id,...d.data()}));
    render();
    openSharedProductFromUrl();
    if(isAdmin())loadAdminStats();
   } catch(error) {
    showCatalogRuntimeError("عرض المنتجات",error,"وصلت بيانات المنتجات لكن حصل خطأ أثناء عرضها");
   }
  },err=>{
   showCatalogRuntimeError("Firestore products listener",err,"قاعدة البيانات رفضت أو تعذّر عليها إرسال المنتجات");
  });
  window.setTimeout(()=>{
   if(!catalogRuntime.productsSnapshotReceived && !catalogRuntime.lastError) {
    showCatalogRuntimeError("انتظار أول رد من Firestore",new Error("لم يصل رد أولي خلال 15 ثانية. افحص الاتصال وقواعد القراءة."));
   }
  },15000);
 } catch(error) {
  showCatalogRuntimeError("بدء products listener",error,"فشل بدء تحميل المنتجات");
 }
}

// Start the public catalogue immediately; do not make product loading wait for Auth initialization.
startListener();
$("adminBtn").onclick=async()=>{if(isAdmin()){showAdmin($("catalog").classList.contains("hidden"));return;}try{const result=await signInWithPopup(auth,provider);if(result.user.email?.toLowerCase()!==ADMIN_EMAIL.toLowerCase()){await signOut(auth);alert("هذا الحساب غير مصرح له بإدارة الكتالوج.");}}catch(e){alert("تعذر تسجيل الدخول باستخدام Google: "+e.message);}};
$("logout").onclick=()=>signOut(auth);
let searchRenderTimer; $("search").oninput=()=>{window.clearTimeout(searchRenderTimer);searchRenderTimer=window.setTimeout(render,140);};$("categoryFilter").onchange=render;$("availabilityFilter").onchange=render;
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
      <img src="${safe(optimizedImageUrl(u,180))}" alt="معاينة صورة المنتج" loading="lazy" decoding="async" style="width:90px;height:90px;object-fit:cover;border-radius:8px">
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
     ${current?`<img src="${safe(current)}" alt="${safe(p.name)}" decoding="async">`:`<span class="product-page-placeholder" aria-hidden="true">▧</span>`}
     ${imgs.length>1?`<button class="gallery-arrow prev" id="productGalleryPrev" aria-label="الصورة السابقة">‹</button><button class="gallery-arrow next" id="productGalleryNext" aria-label="الصورة التالية">›</button>`:""}
     ${imgs.length?`<span class="product-page-image-position">${activeImageIndex+1} / ${imgs.length}</span>`:""}
    </div>
    ${imgs.length>1?`<div class="product-page-thumbs">${imgs.map((u,i)=>`<button type="button" class="${i===activeImageIndex?"selected":""}" data-image-index="${i}" aria-label="عرض الصورة ${i+1}"><img src="${safe(optimizedImageUrl(u,180))}" alt="" loading="lazy" decoding="async"></button>`).join("")}</div>`:""}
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
$("productBack").addEventListener("click",()=>{
 $("categoryFilter").value="";
 $("search").value="";
 $("availabilityFilter").value="";
 render();
 showCatalogPage();
});
$("products").addEventListener("click",e=>{
 const toggle=e.target.closest("button[data-toggle-card-details]");
 if(!toggle)return;
 // Keep this action confined to the exact product article tapped.
 e.preventDefault();
 e.stopPropagation();
 const card=toggle.closest("article.card");
 if(!card)return;
 const details=card.querySelector(":scope > .content > .catalog-card-details");
 if(!details)return;
 const shouldOpen=details.hidden || getComputedStyle(details).display==="none";
 details.hidden=!shouldOpen;
 details.style.setProperty("display",shouldOpen?"block":"none","important");
 toggle.setAttribute("aria-expanded",String(shouldOpen));
 toggle.textContent=shouldOpen?"إخفاء التفاصيل":"عرض التفاصيل";
});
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
  // Prevent stalled network requests from leaving the admin panel loading forever.
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(`${SUPABASE_REST_URL}/rpc/${functionName}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": SUPABASE_PUBLIC_KEY,
        "Authorization": `Bearer ${SUPABASE_PUBLIC_KEY}`
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: controller.signal
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.message || result?.hint || `فشل طلب الإحصائيات (${response.status})`);
    return result;
  } catch (err) {
    if (err.name === "AbortError") throw new Error(`انتهت مهلة الاتصال بـ Supabase عند طلب ${functionName} (9 ثوانٍ)`);
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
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

function countryNameArabic(code, fallbackName) {
  const regionCode = String(code || "").trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(regionCode) && typeof Intl !== "undefined" && Intl.DisplayNames) {
    try {
      const name = new Intl.DisplayNames(["ar"], { type: "region" }).of(regionCode);
      if (name && name !== regionCode) return name;
    } catch (_) {}
  }
  return String(fallbackName || "دولة غير محددة");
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
    name: countryNameArabic(item.country_code, item.country_name),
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
  const peakDate = new Date(String(peak.date || "") + "T12:00:00");
  $("dailyVisitsPeak").textContent = peak.visits && !Number.isNaN(peakDate.getTime())
    ? `${peakDate.toLocaleDateString("ar-EG", { day: "numeric", month: "short" })} ${peakDate.getFullYear().toLocaleString("ar-EG")}`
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

let productViewRefreshTimer = null;
function trackProductView(productId) {
  const id = String(productId || "").trim();
  if (!id) return;
  callStatsRpc("track_product_view", { p_product_id: id })
    .then(recordedCount => {
      console.info("Khashabita product view recorded:", id, recordedCount);
      if (isAdmin() && !$("analyticsPanel")?.classList.contains("hidden")) {
        clearTimeout(productViewRefreshTimer);
        productViewRefreshTimer = setTimeout(() => loadAdminStats(), 700);
      }
    })
    .catch(err => {
      console.error("Product view tracking failed:", id, err);
      const status = $("statsStatus");
      if (status && isAdmin()) status.textContent = "فشل تسجيل مشاهدة المنتج (" + id + "): " + (err.message || err);
    });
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

  // Render local data immediately; each remote analytics endpoint is isolated
  // so one missing/broken Supabase RPC cannot freeze the whole dashboard.
  $("statProducts").textContent = products.length.toLocaleString("ar-EG");
  $("statVisits").textContent = "—";
  $("statWhatsapp").textContent = "—";
  $("statViews").textContent = "—";
  $("topViewedProducts").textContent = "جاري تحميل الإحصائيات...";
  $("topWhatsappProducts").textContent = "جاري تحميل الإحصائيات...";
  status.textContent = "جاري تحديث الإحصائيات...";

  const renderTop = (items, targetId, emptyText) => {
    const target = $(targetId);
    if (!target) return;
    // Show the complete live catalog, including products with zero or one view/click.
    const counts = new Map((Array.isArray(items) ? items : []).map(item => [String(item.product_id), {count:Math.max(0,Number(item.count||0)), date:item.updated_at || item.last_view_at || item.created_at || ""}]));
    const rows = products.map(product => {
      const stat = counts.get(String(product.id)) || {count:0,date:""};
      return {id:String(product.id),name:String(product.name||"منتج بدون اسم"),count:stat.count,date:stat.date};
    }).sort((a,b)=>b.count-a.count || a.name.localeCompare(b.name,"ar"));
    // Preserve analytics records for products removed from the catalog, too.
    (Array.isArray(items) ? items : []).forEach(item => {
      const id = String(item.product_id || "");
      if (id && !products.some(product => String(product.id) === id)) {
        rows.push({ id, name: `منتج محذوف (${id})`, count: Math.max(0, Number(item.count || 0)) });
      }
    });
    const listId = targetId + "-items";
    const limit = 12;
    const sortId = targetId + "-sort";
    const chip = (item,index) => `<div class="stats-product-chip"><span class="stats-row-index">${(index+1).toLocaleString("ar-EG")}</span><span class="stats-product-name">${safe(item.name)}</span><span class="stats-count-wrap"><small>عدد المشاهدات</small><strong class="stats-count">${item.count.toLocaleString("ar-EG")}</strong></span></div>`;
    const sortBar = `<div class="stats-sort-bar"><label for="${sortId}">ترتيب حسب</label><select id="${sortId}" class="stats-sort-select"><option value="views-desc">الأكثر إلى الأقل</option><option value="views-asc">الأقل إلى الأكثر</option><option value="date-desc">الأحدث تحديثًا</option></select></div>`;
    target.innerHTML = rows.length ? `${sortBar}<div class="stats-product-list" id="${listId}">${rows.slice(0,limit).map(chip).join("")}</div>${rows.length>limit ? `<button type="button" class="light stats-show-more" data-stats-more="${listId}" data-stats-total="${rows.length}">عرض المزيد (${rows.length-limit})</button>` : ""}` : emptyText;
    const more = target.querySelector("[data-stats-more]");
    if (more) more._statsRows = rows;
    const select = target.querySelector("#"+sortId);
    if (select) select._statsRows = rows;
    if (select) select.addEventListener("change", () => {
      const sorted = [...rows];
      if(select.value==="views-asc") sorted.sort((a,b)=>a.count-b.count || a.name.localeCompare(b.name,"ar"));
      else if(select.value==="date-desc") sorted.sort((a,b)=>String(b.date).localeCompare(String(a.date)) || b.count-a.count);
      else sorted.sort((a,b)=>b.count-a.count || a.name.localeCompare(b.name,"ar"));
      const list=target.querySelector("#"+listId);
      list.innerHTML=sorted.slice(0,limit).map(chip).join("");
      if(more){more._statsRows=sorted;more.textContent="عرض المزيد ("+(sorted.length-limit)+")";more.hidden=sorted.length<=limit;}
    });
    target.classList.add("stats-list-all-products");
  };

  const errors = [];
  try {
    const stats = await callStatsRpc("get_khashabita_stats");
    if (Array.isArray(stats)) {
      const row = stats[0] || {};
      $("statVisits").textContent = Number(row.visits || 0).toLocaleString("ar-EG");
      const clicks = Array.isArray(row.whatsapp_clicks) ? row.whatsapp_clicks : [];
      $("statWhatsapp").textContent = clicks.reduce((sum,item)=>sum+Number(item.count||0),0).toLocaleString("ar-EG");
      renderTop(clicks, "topWhatsappProducts", "لا توجد ضغطات واتساب مسجلة حتى الآن.");
    } else {
      $("statVisits").textContent = Number(stats?.visits || 0).toLocaleString("ar-EG");
      const clicks = Array.isArray(stats?.whatsapp_clicks) ? stats.whatsapp_clicks : [];
      $("statWhatsapp").textContent = clicks.reduce((sum,item)=>sum+Number(item.count||0),0).toLocaleString("ar-EG");
      renderTop(clicks, "topWhatsappProducts", "لا توجد ضغطات واتساب مسجلة حتى الآن.");
    }
  } catch (err) {
    errors.push("إجمالي الزيارات وضغطات واتساب: " + (err.message || err));
    $("topWhatsappProducts").textContent = "تعذر تحميل ضغطات واتساب. راجع إعدادات Supabase.";
  }

  try {
    const productViewStats = await callStatsRpc("get_product_view_stats");
    const views = Array.isArray(productViewStats) ? productViewStats : [];
    $("statViews").textContent = views.reduce((sum,item)=>sum+Number(item.count||0),0).toLocaleString("ar-EG");
    renderTop(views, "topViewedProducts", "لا توجد مشاهدات مسجلة للمنتجات حتى الآن.");
  } catch (err) {
    errors.push("مشاهدات المنتجات: " + (err.message || err));
    $("topViewedProducts").textContent = "تعذر تحميل مشاهدات المنتجات. شغّل ملف product_views_analytics.sql في Supabase.";
  }

  // Independent sections always attempt to load, even if the main stats RPC fails.
  await loadDailyVisitStats();
  try {
    const countries = await callStatsRpc("get_country_visit_stats");
    renderCountryStats(countries);
  } catch (err) {
    errors.push("إحصائيات الدول: " + (err.message || err));
    const countryTarget = $("countryStats");
    if (countryTarget) countryTarget.innerHTML = '<div class="country-stats-empty">تعذر تحميل إحصائيات الدول. راجع إعدادات Supabase.</div>';
  }

  status.textContent = errors.length
    ? "تم تحميل بعض الإحصائيات، لكن توجد مشكلة في اتصال Supabase: " + errors.join(" | ")
    : "تم تحديث الإحصائيات بنجاح.";
}
$("refreshStats")?.addEventListener("click", loadAdminStats);

// ===== تنظيم أقسام لوحة الإدارة =====
let adminStatsAutoRefreshTimer = null;
function stopAdminStatsAutoRefresh() {
  if (adminStatsAutoRefreshTimer) clearInterval(adminStatsAutoRefreshTimer);
  adminStatsAutoRefreshTimer = null;
}
function startAdminStatsAutoRefresh() {
  stopAdminStatsAutoRefresh();
  // Refresh frequently so new views/clicks from any visitor appear while the panel is open.
  adminStatsAutoRefreshTimer = setInterval(() => {
    if (isAdmin() && !$("analyticsPanel")?.classList.contains("hidden")) loadAdminStats();
    else stopAdminStatsAutoRefresh();
  }, 60000);
}
function closeAdminSections() {
  stopAdminStatsAutoRefresh();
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
    if (targetId === "analyticsPanel") {
      loadAdminStats();
      startAdminStatsAutoRefresh();
    }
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


// Permanent site clock: always visible, independent of seasonal banners.
startNewYearClock(); // permanent site clock

document.addEventListener("click", event => {
  const button = event.target.closest("[data-stats-more]");
  if (!button) return;
  const list = document.getElementById(button.dataset.statsMore);
  const rows = button._statsRows || [];
  if (!list) return;
  const next = Math.min(list.children.length + 12, rows.length);
  list.insertAdjacentHTML("beforeend", rows.slice(list.children.length,next).map((item,index)=>
    `<div class="stats-product-chip"><span class="stats-product-name">${index+1}. ${safe(item.name)}</span><strong>${item.count.toLocaleString("ar-EG")}</strong></div>`
  ).join(""));
  if (next >= rows.length) button.remove();
  else button.textContent = `عرض المزيد (${rows.length-next})`;
});
