"use strict";

// Kategori sekmeleri. "cats": botun verdiği haber türleri.
const SEKMELER = [
  { id: "", ad: "Tümü" },
  { id: "turkiye", ad: "Türkiye", kapsam: "turkiye" },
  { id: "dunya", ad: "Dünya", kapsam: "dunya" },
  { id: "deprem-afet", ad: "Deprem & Afet", cats: ["deprem", "dogal_afet", "toplu_olum"] },
  { id: "askeri", ad: "Askeri & Güvenlik", cats: ["askeri", "savas_catisma", "teror_saldiri"] },
  { id: "devlet", ad: "Devlet", cats: ["devlet"] },
  { id: "siyaset", ad: "Siyaset & Diplomasi", cats: ["siyaset", "diplomasi", "siyasi_yargi"] },
  { id: "ekonomi", ad: "Ekonomi & Teknoloji", cats: ["ekonomi", "bilim_teknoloji_saglik"] },
  { id: "arsiv", ad: "Arşiv" },
];
const TUR_ADI = {
  deprem: "Deprem", dogal_afet: "Doğal afet", toplu_olum: "Felaket", askeri: "Askeri",
  savas_catisma: "Savaş / Çatışma", teror_saldiri: "Terör", devlet: "Devlet", siyaset: "Siyaset",
  diplomasi: "Diplomasi", siyasi_yargi: "Yargı", ekonomi: "Ekonomi", bilim_teknoloji_saglik: "Bilim & Teknoloji",
  toplum: "Toplum",
};
const TUR_RENK = {
  deprem: "deprem", dogal_afet: "deprem", toplu_olum: "deprem",
  askeri: "askeri", savas_catisma: "askeri", teror_saldiri: "askeri", devlet: "devlet",
};
const SAYFA = 60;            // bir seferde gösterilen haber
const YENILEME_SN = 60;      // yeni haber kontrolü
const TZ = "Europe/Istanbul";

const $ = (id) => document.getElementById(id);
const durum = { son: null, ay: {}, index: null, seciliAy: null, gosterilen: SAYFA, yeniler: new Set() };

// ---------------------------------------------------------------- veri
// GitHub Pages'te veriyi doğrudan depodan oku (site derlemesini beklemeden en geç birkaç dakikada güncel).
function veriAdresleri() {
  const adresler = [];
  const h = location.hostname;
  if (h.endsWith(".github.io")) {
    const kullanici = h.split(".")[0];
    const yol = location.pathname.split("/").filter(Boolean)[0];
    const depo = yol && !yol.includes(".") ? yol : h;
    adresler.push(`https://raw.githubusercontent.com/${kullanici}/${depo}/main/data/`);
  }
  adresler.push("data/");
  return adresler;
}
const ADRESLER = veriAdresleri();

async function veriAl(ad) {
  for (const taban of ADRESLER) {
    try {
      const r = await fetch(`${taban}${ad}?v=${Date.now()}`, { cache: "no-store" });
      if (r.ok) return await r.json();
    } catch (_) { /* sıradaki adresi dene */ }
  }
  return null;
}

// ---------------------------------------------------------------- yardımcılar
const saatBicim = new Intl.DateTimeFormat("tr-TR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const gunBicim = new Intl.DateTimeFormat("tr-TR", { timeZone: TZ, day: "numeric", month: "long", weekday: "long" });
const gunAnahtarBicim = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const ayBicim = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" });

const gunAnahtari = (d) => gunAnahtarBicim.format(d);
function gunBasligi(d) {
  const bugun = gunAnahtari(new Date());
  const dun = gunAnahtari(new Date(Date.now() - 864e5));
  const k = gunAnahtari(d);
  const ad = gunBicim.format(d);
  return k === bugun ? `Bugün · ${ad}` : k === dun ? `Dün · ${ad}` : ad;
}
const kucuk = (s) => (s || "").toLocaleLowerCase("tr");
const guvenliAdres = (u) => (typeof u === "string" && /^https?:\/\//i.test(u) ? u : null);

function el(etiket, ozellik = {}, ...cocuklar) {
  const e = document.createElement(etiket);
  for (const [k, v] of Object.entries(ozellik)) {
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v);
  }
  for (const c of cocuklar) if (c) e.append(c);
  return e;
}

// ---------------------------------------------------------------- görünüm
function aktifSekme() {
  const id = location.hash.replace(/^#\/?/, "");
  return SEKMELER.find((s) => s.id === id) || SEKMELER[0];
}

function sekmeleriCiz() {
  const aktif = aktifSekme();
  $("sekmeler").replaceChildren(...SEKMELER.map((s) => {
    const a = el("a", { class: "sekme", href: `#/${s.id}`, text: s.ad });
    if (s === aktif) a.setAttribute("aria-current", "page");
    return a;
  }));
}

function haberKarti(r) {
  const tarih = new Date(r.t);
  const kart = el("article", { class: "haber", id: `h-${r.id}` });
  if (durum.yeniler.has(r.id)) kart.classList.add("yeni");

  const metin = el("div");
  const ust = el("div", { class: "ust-bilgi" },
    el("time", { class: "saat", datetime: r.t, text: saatBicim.format(tarih) }),
    el("span", { class: "bolge", text: r.sc === "turkiye" ? "Türkiye" : "Dünya" }));
  if (TUR_ADI[r.c]) ust.append(el("span", { class: `etiket ${TUR_RENK[r.c] || ""}`, text: TUR_ADI[r.c] }));
  metin.append(ust, el("h2", { text: r.h }));
  if (r.s) metin.append(el("p", { text: r.s }));

  const kaynaklar = el("div", { class: "kaynaklar" }, `✅ ${r.src.length} bağımsız kaynak: `);
  r.src.forEach((k, i) => {
    if (i) kaynaklar.append(" · ");
    const u = guvenliAdres(k.u);
    kaynaklar.append(u ? el("a", { href: u, target: "_blank", rel: "noopener noreferrer", text: k.n }) : k.n);
  });
  metin.append(kaynaklar);
  kart.append(metin);

  const img = guvenliAdres(r.img);
  if (img) {
    const resim = el("img", { src: img, alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
    const kutu = el("div", { class: "gorsel" }, resim);
    resim.addEventListener("error", () => { kutu.remove(); kart.classList.add("gorselsiz"); });
    kart.append(kutu);
  } else {
    kart.classList.add("gorselsiz");
  }
  return kart;
}

function filtrele(liste) {
  const s = aktifSekme();
  const q = kucuk($("ara").value.trim());
  return liste.filter((r) => {
    if (s.kapsam && r.sc !== s.kapsam) return false;
    if (s.cats && !s.cats.includes(r.c)) return false;
    if (q && !kucuk(`${r.h} ${r.s} ${r.src.map((k) => k.n).join(" ")}`).includes(q)) return false;
    return true;
  });
}

function listeyiCiz() {
  sekmeleriCiz();
  const arsiv = aktifSekme().id === "arsiv";
  $("aylar").hidden = !arsiv;
  const kaynak = arsiv ? (durum.ay[durum.seciliAy] || []) : (durum.son || []);
  const haberler = filtrele(kaynak).sort((a, b) => b.t.localeCompare(a.t));  // en yeni üstte
  const liste = $("liste");

  if (!haberler.length) {
    const bosMetin = durum.index === null ? "Haberler yüklenemedi. Biraz sonra tekrar deneyin."
      : $("ara").value ? "Aramanızla eşleşen haber yok." : "Bu bölümde henüz haber yok.";
    liste.replaceChildren(el("p", { class: "bos", text: bosMetin }));
    return;
  }
  const parca = el("div");
  let sonGun = null;
  for (const r of haberler.slice(0, durum.gosterilen)) {
    const d = new Date(r.t);
    const k = gunAnahtari(d);
    if (k !== sonGun) {
      parca.append(el("h3", { class: "gun", text: gunBasligi(d) }));
      sonGun = k;
    }
    parca.append(haberKarti(r));
  }
  if (haberler.length > durum.gosterilen) {
    const b = el("button", { class: "daha", type: "button", text: `Daha fazla göster (${haberler.length - durum.gosterilen})` });
    b.addEventListener("click", () => { durum.gosterilen += SAYFA; listeyiCiz(); });
    parca.append(b);
  }
  liste.replaceChildren(...parca.childNodes);
}

function aylariCiz() {
  const aylar = durum.index?.months || [];
  $("aylar").replaceChildren(...aylar.map((ay) => {
    const [y, m] = ay.split("-").map(Number);
    const sayi = durum.index.counts?.[ay];
    const b = el("button", { class: "ay", type: "button", "aria-pressed": String(ay === durum.seciliAy),
      text: `${ayBicim.format(new Date(Date.UTC(y, m - 1, 1)))}${sayi ? ` (${sayi})` : ""}` });
    b.addEventListener("click", () => ayYukle(ay));
    return b;
  }));
}

async function ayYukle(ay) {
  durum.seciliAy = ay;
  durum.gosterilen = SAYFA;
  aylariCiz();
  if (!durum.ay[ay]) {
    $("liste").replaceChildren(el("p", { class: "bos", text: "Arşiv yükleniyor…" }));
    durum.ay[ay] = (await veriAl(`${ay}.json`)) || [];
  }
  listeyiCiz();
}

function durumYaz() {
  const g = durum.index?.updated;
  $("durum").textContent = g ? `Son güncelleme ${saatBicim.format(new Date(g))}` : "";
  const tg = guvenliAdres(durum.index?.telegram);
  $("telegram").hidden = !tg;
  if (tg) $("telegram").href = tg;
}

function bildir(sayi) {
  const b = $("bildirim");
  b.textContent = `${sayi} yeni haber ↑`;
  b.hidden = false;
  clearTimeout(bildir.t);
  bildir.t = setTimeout(() => { b.hidden = true; }, 15000);
}

// ---------------------------------------------------------------- yükleme ve yenileme
async function yenile() {
  const index = await veriAl("index.json");
  if (!index) { if (durum.index === null) listeyiCiz(); return; }
  const degisti = !durum.index || index.updated !== durum.index.updated;
  durum.index = index;
  durumYaz();
  if (!degisti) return;

  const son = (await veriAl("son.json")) || [];
  const ilkYukleme = durum.son === null;
  const eski = new Set((durum.son || []).map((r) => r.id));
  durum.yeniler = ilkYukleme ? new Set() : new Set(son.filter((r) => !eski.has(r.id)).map((r) => r.id));
  durum.son = son;
  if (durum.seciliAy && durum.seciliAy === index.months?.[0]) delete durum.ay[durum.seciliAy];
  if (!durum.seciliAy) durum.seciliAy = index.months?.[0] || null;
  if (aktifSekme().id === "arsiv") { aylariCiz(); await ayYukle(durum.seciliAy); } else listeyiCiz();
  if (durum.yeniler.size && window.scrollY > 300) bildir(durum.yeniler.size);
  durum.yeniler = new Set();  // vurgu yalnızca geldiği anda bir kez
}

window.addEventListener("hashchange", () => {
  durum.gosterilen = SAYFA;
  if (aktifSekme().id === "arsiv" && durum.seciliAy) { aylariCiz(); ayYukle(durum.seciliAy); }
  else listeyiCiz();
  window.scrollTo(0, 0);
});
let aramaZamani;
$("ara").addEventListener("input", () => {
  clearTimeout(aramaZamani);
  aramaZamani = setTimeout(() => { durum.gosterilen = SAYFA; listeyiCiz(); }, 150);
});
$("bildirim").addEventListener("click", () => { window.scrollTo({ top: 0, behavior: "smooth" }); $("bildirim").hidden = true; });
document.addEventListener("visibilitychange", () => { if (!document.hidden) yenile(); });

sekmeleriCiz();
yenile();
setInterval(() => { if (!document.hidden) yenile(); }, YENILEME_SN * 1000);
