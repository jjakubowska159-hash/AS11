// Nowy układ PDF według wzoru Yugi („Deine Startkarte" dla Arona, strony 1–56).
// Okładka → Przegląd → Spis treści → Strona Typu → [Rozdział: strona otwierająca → wstęp → strony] → Zakończenie (list).
// Ten sam plik jest w AS11 i w Darku. Treść przychodzi od AI w prostym formacie (opis: parseMaster).
import { Document, Page, Text, View, Image, Font, Svg, Path, Circle, Line, pdf } from "@react-pdf/renderer";

// react-pdf w przeglądarce sprawdza „Buffer.isBuffer” (zmienna z Node.js, której przeglądarka nie ma).
// Bez niej to samo tło zapisuje się w pliku na każdej stronie osobno (PDF 3–4 razy cięższy).
// W przeglądarce nie ma prawdziwych Bufferów, więc odpowiedź „nie” (false) jest zawsze prawdziwa.
const G = globalThis as any;
if (typeof G.Buffer === "undefined") G.Buffer = { isBuffer: () => false };
import type { ReactNode } from "react";
import type { PdfLayout } from "./ClientPdf";
export { isMasterFormat } from "./format";

const F = "/pdf/fonts/";
Font.register({
  family: "MBarlow",
  fonts: [
    { src: F + "Barlow-Regular.ttf" },
    { src: F + "Barlow-Italic.ttf", fontStyle: "italic" },
    { src: F + "Barlow-Medium.ttf", fontWeight: 500 },
    { src: F + "Barlow-SemiBold.ttf", fontWeight: 600 },
  ],
});
Font.register({
  family: "MCorm",
  fonts: [
    { src: F + "CormorantGaramond-Regular.ttf" },
    { src: F + "CormorantGaramond-Medium.ttf", fontWeight: 500 },
    { src: F + "CormorantGaramond-Italic.ttf", fontStyle: "italic" },
  ],
});
Font.registerHyphenationCallback((w) => [w]);

const PW = 595.28, PH = 841.89;
const INK = "#2A2520", GOLD = "#A9782E", GOLD_SOFT = "#C9A86A", MUTED = "#7A7068", RULE = "#D8C9AE";
const LIGHT = "#F3EBDD", FOOT = "#8C7556";

// ───────────────────────── TYP → OBRAZ ─────────────────────────
export function typeImage(typ: string): string | null {
  const t = (typ || "").toLowerCase();
  if (/manifestuj|manifestier|manifesting|\bmg\b/.test(t)) return "/pdf/typy/manifesting_generator-strona.jpg";
  if (/manifestor/.test(t)) return "/pdf/typy/manifestor-strona.jpg";
  if (/generator/.test(t)) return "/pdf/typy/generator-strona.jpg";
  if (/projekt|projector/.test(t)) return "/pdf/typy/projector-strona.jpg";
  if (/reflekt|reflector/.test(t)) return "/pdf/typy/reflector-strona.jpg";
  return null;
}

// ───────────────────────── ROZDZIAŁ → OBRAZ ─────────────────────────
// Obrazy stron otwierających rozdziały (public/pdf/rozdzialy/*.jpg, przycięte do A4). Gdy obrazu nie ma — dawne ciemne tło z symbolem.
const CHAPTER_ART: [RegExp, string][] = [
  [/^typ$/i, "typ"],
  [/^variabl/i, "variables"],
  [/^strategi/i, "strategia"],
  [/^autor/i, "autorytet"],
  [/^splits?$/i, "splits"],
  [/^lini/i, "linie"],
  [/^profil$/i, "profil"],
  [/słońce|sonne/i, "slonce_ziemia"],
  [/kanał|kanäle|kanaele/i, "kanaly"],
  [/centr|zentren/i, "centra"],
  [/^pytania|^fragen/i, "pytania"],
  [/narzędzi|werkzeug/i, "narzedzie"],
];
export function chapterImage(name: string, closing = false): string | undefined {
  if (closing) return "/pdf/rozdzialy/zakonczenie.jpg";
  const hit = CHAPTER_ART.find(([re]) => re.test((name || "").trim()));
  return hit ? `/pdf/rozdzialy/${hit[1]}.jpg` : undefined;
}

// ───────────────────────── FORMAT TREŚCI ─────────────────────────
// @typ: … / @profil: … / @strategia: … / @autorytet: … / @centra: … / @dla: …   (dane do przeglądu)
// # Wstęp | Tytuł                       → strona Przegląd (akapity + „> ramka")
// # Nazwa rozdziału | Tytuł wstępu      → nowy rozdział; „> opis" = spis treści i strona otwierająca
//   akapity przed pierwszym ## = wstęp rozdziału
// ## Mały napis | Tytuł strony          → nowa strona
// ### Mały napis | Podtytuł             → podrozdział na stronie
// ==ważne zdanie==  **pogrubienie**  *kursywa*
// 01. **Etykieta** — tekst              → krok / pytanie z dużym numerem
// — punkt                               → lista
// ?? Pytanie                            → pytanie na dole strony
// # Zakończenie | …   ## Droga Anno,    → list; „~ Z serca," „~ Justyna" = podpis
type Block =
  | { k: "p"; t: string }
  | { k: "h3"; kicker: string; title: string }
  | { k: "li"; t: string }
  | { k: "step"; n: string; label: string; t: string }
  | { k: "box"; t: string }
  | { k: "meta"; t: string }
  | { k: "sig"; t: string };
type Section = { id: string; kicker: string; title: string; blocks: Block[]; question: string[] };
type Chapter = { id: string; kind: "intro" | "chapter" | "closing"; name: string; title: string; desc: string; lead: Block[]; sections: Section[] };
export type MasterDoc = { meta: Record<string, string>; intro?: Chapter; chapters: Chapter[]; closing?: Chapter };

const META_KEYS: Record<string, string> = {
  typ: "typ", type: "typ", profil: "profil", profile: "profil", strategia: "strategia", strategie: "strategia",
  autorytet: "autorytet", "autorität": "autorytet", autoritaet: "autorytet", centra: "centra", zentren: "centra",
  dla: "dla", "für": "dla", fuer: "dla",
};
const PRODUCT_TITLE = /^(✦\s*)?(twoje (światło|lustro)|dein (licht|spiegel)|twoja mapa startowa|deine startkarte|twój human design|dein human design)\b/i;
const INTRO_NAME = /^(wstęp|einleitung|start|intro)$/i;
const CLOSING_NAME = /^(zakończenie|zum schluss|abschluss|na koniec)$/i;

// Status Centrum (mały napis nad nazwą) — pokazujemy go też w spisie „W tym rozdziale”
const STATUS = /^(zdefiniowane|niezdefiniowane|otwarte okno|definiert|nicht definiert|undefiniert|offenes fenster)$/i;
const splitPipe = (s: string) => s.split("|").map((x) => x.trim());
const clean = (s: string) => s.replace(/✦/g, "").replace(/\s+/g, " ").trim();

export function parseMaster(md: string): MasterDoc {
  const doc: MasterDoc = { meta: {}, chapters: [] };
  let ch: Chapter | null = null, sec: Section | null = null, n = 0;
  const target = (): Block[] | null => (sec ? sec.blocks : ch ? ch.lead : null);
  for (const raw of md.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line || /^-{3,}$/.test(line) || /^\*{0,2}reflectorlab(\.org)?\*{0,2}$/i.test(line)) continue;
    const m = line.match(/^@([\p{L}]+)\s*:\s*(.*)$/u);
    if (m) { const key = META_KEYS[m[1].toLowerCase()]; if (key) doc.meta[key] = m[2].trim(); continue; }
    if (/^#\s/.test(line)) {
      const [nameRaw, title = ""] = splitPipe(line.slice(2));
      const name = clean(nameRaw);
      if (!title && PRODUCT_TITLE.test(nameRaw)) continue; // tytuł produktu — jest na okładce
      const kind = INTRO_NAME.test(name) ? "intro" : CLOSING_NAME.test(name) ? "closing" : "chapter";
      ch = { id: "c" + n++, kind, name, title: clean(title), desc: "", lead: [], sections: [] };
      sec = null;
      if (kind === "intro") doc.intro = ch; else if (kind === "closing") doc.closing = ch; else doc.chapters.push(ch);
      continue;
    }
    if (!ch) continue; // tekst przed pierwszym rozdziałem pomijamy
    if (/^##\s/.test(line) && !/^###/.test(line)) {
      const parts = splitPipe(line.slice(3));
      const [kicker, title] = parts.length > 1 ? [clean(parts[0]), clean(parts.slice(1).join(" "))] : ["", clean(parts[0])];
      const swap = STATUS.test(title) && kicker && !STATUS.test(kicker);
      sec = { id: "s" + n++, kicker: swap ? title : kicker, title: swap ? kicker : title, blocks: [], question: [] };
      ch.sections.push(sec);
      continue;
    }
    if (/^###\s/.test(line)) {
      const parts = splitPipe(line.replace(/^#+\s*/, ""));
      const b: Block = parts.length > 1 ? { k: "h3", kicker: clean(parts[0]), title: clean(parts.slice(1).join(" ")) } : { k: "h3", kicker: "", title: clean(parts[0]) };
      target()?.push(b);
      continue;
    }
    if (/^>\s?/.test(line)) {
      const t = line.replace(/^>\s?/, "");
      if (!sec && !ch.desc && ch.lead.length === 0 && ch.kind !== "intro") ch.desc = clean(t);
      else target()?.push({ k: "box", t });
      continue;
    }
    if (/^\?\??\s/.test(line)) { const q = line.replace(/^\?\??\s/, ""); if (sec) sec.question.push(q); else target()?.push({ k: "box", t: q }); continue; }
    if (/^~\s/.test(line)) { target()?.push({ k: "sig", t: line.slice(2) }); continue; }
    const st = line.match(/^(\d{1,2})[.)]\s+(.*)$/);
    if (st) {
      let rest = st[2], label = "";
      const lb = rest.match(/^\*\*([^*]+)\*\*\s*[—–:-]?\s*(.*)$/);
      if (lb) { label = lb[1].replace(/[:.]$/, ""); rest = lb[2]; }
      target()?.push({ k: "step", n: st[1].padStart(2, "0"), label, t: rest });
      continue;
    }
    if (/^[—–•-]\s/.test(line)) { target()?.push({ k: "li", t: line.replace(/^[—–•-]\s/, "") }); continue; }
    if (/^\*[^*].*\*$/.test(line) && !/^\*\*/.test(line)) { target()?.push({ k: "meta", t: line.slice(1, -1) }); continue; }
    target()?.push({ k: "p", t: line.replace(/^#+\s*/, "") });
  }
  // rozdział bez stron: cały tekst idzie na stronę wstępu
  return doc;
}

// ───────────────────────── INLINE ─────────────────────────
function Inline({ t, base }: { t: string; base?: any }) {
  const parts = t.replace(/✦/g, "").split(/(\*\*[^*]+\*\*|==[^=]+==|\*[^*\s][^*]*\*)/g).filter(Boolean);
  return (
    <Text style={base}>
      {parts.map((p, i) => {
        if (p.startsWith("**") && p.endsWith("**")) return <Text key={i} style={{ fontWeight: 600 }}>{p.slice(2, -2)}</Text>;
        if (p.startsWith("==") && p.endsWith("==")) return p.slice(2, -2); // podświetleń nie pokazujemy — zwykły tekst
        if (p.startsWith("*") && p.endsWith("*") && p.length > 2) return <Text key={i} style={{ fontStyle: "italic" }}>{p.slice(1, -1)}</Text>;
        return p;
      })}
    </Text>
  );
}

// ───────────────────────── OZDOBY ─────────────────────────
const Star = ({ size = 7, color = GOLD }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 10 10">
    <Path d="M5 0 C5.4 3.6 6.4 4.6 10 5 C6.4 5.4 5.4 6.4 5 10 C4.6 6.4 3.6 5.4 0 5 C3.6 4.6 4.6 3.6 5 0 Z" fill={color} />
  </Svg>
);
const Ornament = ({ w = 58, color = GOLD_SOFT, mt = 10, mb = 16 }: { w?: number; color?: string; mt?: number; mb?: number }) => (
  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", marginTop: mt, marginBottom: mb }}>
    <View style={{ width: w, height: 0.6, backgroundColor: color }} />
    <View style={{ marginHorizontal: 7 }}><Star size={6} color={color} /></View>
    <View style={{ width: w, height: 0.6, backgroundColor: color }} />
  </View>
);
const Kicker = ({ t, color = GOLD, lines = false, big = false }: { t: string; color?: string; lines?: boolean; big?: boolean }) => (
  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center" }}>
    {lines && <View style={{ width: big ? 56 : 40, height: 0.6, backgroundColor: color, marginRight: big ? 12 : 9 }} />}
    <Text style={{ fontFamily: "MBarlow", fontWeight: 500, fontSize: big ? 9 : 6.6, letterSpacing: big ? 3.4 : 2.4, color, textTransform: "uppercase" }}>{t}</Text>
    {lines && <View style={{ width: big ? 56 : 40, height: 0.6, backgroundColor: color, marginLeft: big ? 12 : 9 }} />}
  </View>
);
const Title = ({ t, size = 25, color = INK }: { t: string; size?: number; color?: string }) => (
  <Text style={{ fontFamily: "MCorm", fontWeight: 500, fontSize: size, color, textAlign: "center", marginTop: 6, lineHeight: 1.15 }}>{t}</Text>
);
const Symbol = () => (
  <Svg width={150} height={150} viewBox="0 0 150 150">
    <Circle cx="75" cy="75" r="58" stroke={GOLD_SOFT} strokeWidth={0.7} fill="none" />
    <Circle cx="75" cy="75" r="44" stroke={GOLD_SOFT} strokeWidth={0.5} fill="none" strokeDasharray="1 4" />
    <Line x1="75" y1="2" x2="75" y2="148" stroke={GOLD_SOFT} strokeWidth={0.5} />
    <Path d="M75 48 C76.5 70 80 73.5 102 75 C80 76.5 76.5 80 75 102 C73.5 80 70 76.5 48 75 C70 73.5 73.5 70 75 48 Z" fill={GOLD_SOFT} />
  </Svg>
);

// ───────────────────────── TEKST ─────────────────────────
const S = {
  p: { fontFamily: "MBarlow", fontSize: 10.4, lineHeight: "18.8pt", letterSpacing: 0.12, color: INK, textAlign: "justify" as const, marginBottom: 8 },
  lead: { fontFamily: "MCorm", fontSize: 13, lineHeight: "19.5pt", color: INK, textAlign: "center" as const, marginBottom: 8 },
  leadMeta: { fontFamily: "MCorm", fontStyle: "italic" as const, fontSize: 12.5, lineHeight: "19pt", color: "#7B6646", textAlign: "center" as const, marginBottom: 8 },
  letter: { fontFamily: "MCorm", fontSize: 12.6, lineHeight: "19.5pt", color: INK, textAlign: "justify" as const, marginBottom: 10 },
};

function Blocks({ blocks, mode = "body" }: { blocks: Block[]; mode?: "body" | "lead" | "letter" }) {
  const out: ReactNode[] = [];
  blocks.forEach((b, i) => {
    if (b.k === "p") out.push(<Inline key={i} t={b.t} base={mode === "lead" ? S.lead : mode === "letter" ? S.letter : S.p} />);
    else if (b.k === "meta") out.push(<Inline key={i} t={b.t} base={mode === "letter" ? { ...S.leadMeta, fontSize: 10.5, marginTop: 14 } : S.leadMeta} />);
    else if (b.k === "h3")
      out.push(
        <View key={i} minPresenceAhead={60} style={{ marginTop: 12, marginBottom: 8, alignItems: "center" }}>
          {b.kicker ? <Kicker t={b.kicker} /> : null}
          <Text style={{ fontFamily: "MCorm", fontWeight: 500, fontSize: 14.5, color: INK, marginTop: 4, textAlign: "center" }}>{b.title}</Text>
        </View>
      );
    else if (b.k === "li")
      out.push(
        <View key={i} wrap={false} style={{ flexDirection: "row", marginBottom: 5, paddingLeft: 6 }}>
          <Text style={{ fontFamily: "MBarlow", fontSize: 9.9, color: GOLD, width: 14 }}>—</Text>
          <Inline t={b.t} base={{ ...S.p, flex: 1, marginBottom: 0 }} />
        </View>
      );
    else if (b.k === "step")
      out.push(
        <View key={i} wrap={false} style={{ flexDirection: "row", borderTopWidth: 0.6, borderTopColor: RULE, paddingTop: 12, marginBottom: 10 }}>
          <Text style={{ fontFamily: "MCorm", fontSize: 21, color: GOLD, width: 42, marginTop: 4 }}>{b.n}</Text>
          <View style={{ flex: 1 }}>
            {b.label ? <Text style={{ fontFamily: "MBarlow", fontWeight: 600, fontSize: 7, letterSpacing: 1.8, color: INK, textTransform: "uppercase", marginBottom: 4 }}>{b.label}</Text> : null}
            <Inline t={b.t} base={{ ...S.p, marginBottom: 0 }} />
          </View>
        </View>
      );
    else if (b.k === "box")
      out.push(
        <View key={i} wrap={false} style={{ borderWidth: 0.6, borderColor: RULE, backgroundColor: "#FBF7EF", paddingVertical: 12, paddingHorizontal: 18, marginTop: 10, marginBottom: 6 }}>
          <Inline t={b.t} base={{ fontFamily: "MCorm", fontStyle: "italic", fontSize: 11.2, lineHeight: "16.5pt", color: "#5A4E40", textAlign: "center" }} />
        </View>
      );
    else if (b.k === "sig") out.push(<Text key={i} style={{ fontFamily: "MCorm", fontStyle: "italic", fontSize: 14, color: "#6B5233", textAlign: "right", lineHeight: "18pt" }}>{b.t}</Text>);
  });
  return <>{out}</>;
}

// ───────────────────────── STRONY ─────────────────────────
export type MasterLabels = {
  typ: string; profil: string; strategia: string; autorytet: string; before: string; tocKicker: string; tocTitle: string;
  design: string; chapter: string; inChapter: string; forYou: string; overview: string; toc: string; letter: string; centersLabel: string;
};
export const LABELS: Record<"PL" | "DE", MasterLabels> = {
  PL: { typ: "Typ", profil: "Profil", strategia: "Strategia", autorytet: "Autorytet", before: "Zanim zaczniesz", tocKicker: "Co Cię czeka", tocTitle: "Spis treści",
    design: "Twój Design", chapter: "Rozdział", inChapter: "W tym rozdziale", forYou: "Dla Ciebie", overview: "Przegląd", toc: "Spis treści", letter: "Osobisty list", centersLabel: "zdefiniowane centra" },
  DE: { typ: "Typ", profil: "Profil", strategia: "Strategie", autorytet: "Autorität", before: "Bevor du beginnst", tocKicker: "Was dich erwartet", tocTitle: "Inhalt",
    design: "Dein Design", chapter: "Kapitel", inChapter: "In diesem Kapitel", forYou: "Für dich", overview: "Übersicht", toc: "Inhalt", letter: "Persönliche Notiz", centersLabel: "definierte Zentren" },
};

export type MasterOptions = {
  markdown: string;
  lang: "PL" | "DE";
  cover: string;
  background: string;
  layout: PdfLayout;
  docTitle: string;      // np. „Deine Startkarte" — tytuł na stronie Przegląd
  docLabel: string;      // np. „Deine Startkarte" — prawa strona stopki
  forLine?: string;      // np. „Für Aron · 20. November 2026" — gdy brak, składamy z @dla / clientName i dateText
  clientName?: string;
  dateText?: string;
  title?: string;        // metadane PDF
  typeFallback?: string; // Typ z formularza, gdy AI nie podało @typ
  chapterArt?: boolean;  // obrazy stron otwierających rozdziały (public/pdf/rozdzialy/*.jpg)
};

type PageMap = Record<string, number>;
const pad = (n?: number) => (n ? String(n).padStart(2, "0") : "");
const Mark = ({ id, pm }: { id: string; pm: PageMap }) => (
  <Text style={{ position: "absolute", fontSize: 1, color: "transparent" }} render={({ pageNumber }) => { pm[id] = pageNumber; return " "; }} />
);

function Footer({ o, label }: { o: MasterOptions; label: string }) {
  // Stopka w jednym wierszu na samym dole: NAZWA ROZDZIAŁU — 07 — REFLECTORLAB.ORG.
  // Boki mają równą szerokość, więc numer zawsze stoi dokładnie na środku strony.
  const L = o.layout;
  const H = 14, SIDE = 168;
  const top = (L.footY ?? L.pageNoTop + 6) - H / 2;
  const small = { fontFamily: "MBarlow", fontWeight: 500 as const, fontSize: 5.6, letterSpacing: 1.9, color: FOOT, textTransform: "uppercase" as const };
  const rule = { width: 20, height: 0.5, backgroundColor: GOLD_SOFT };
  return (
    <View fixed style={{ position: "absolute", top, left: 0, right: 0, height: H, flexDirection: "row", alignItems: "center", justifyContent: "center" }}>
      <Text style={{ ...small, width: SIDE, textAlign: "right" }}>{label}</Text>
      <View style={{ ...rule, marginLeft: 12 }} />
      <Text style={{ fontFamily: "MBarlow", fontSize: 8, letterSpacing: 1, color: "#7E6C52", width: 26, textAlign: "center" }} render={({ pageNumber }) => pad(pageNumber)} />
      <View style={{ ...rule, marginRight: 12 }} />
      <Text style={{ ...small, width: SIDE, textAlign: "left" }}>REFLECTORLAB.ORG</Text>
    </View>
  );
}

function LightPage({ o, label, children, id, pm }: { o: MasterOptions; label: string; children: ReactNode; id?: string; pm: PageMap }) {
  const L = o.layout;
  return (
    <Page size="A4" wrap style={{ paddingTop: L.pt + 18, paddingBottom: L.pb + 6, paddingLeft: L.pl + 12, paddingRight: L.pr + 12, backgroundColor: "#F7F1E6" }}>
      <Image fixed src={o.background} style={{ position: "absolute", top: 0, left: 0, width: PW, height: PH }} />
      {id ? <Mark id={id} pm={pm} /> : null}
      <View style={{ flexGrow: 1, flexDirection: "column" }}>{children}</View>
      <Footer o={o} label={label} />
    </Page>
  );
}

// Strona Typu: gotowe tło A4 (public/pdf/typy/*-strona.jpg) — postać wyśrodkowana między nazwą Typu a danymi na dole,
// brzegi obrazu miękko przechodzą w ciemne tło. Oryginalne obrazy Typów nie są zmieniane.
const BG_DARK = "#0D0E16";

function DarkPage({ children, id, pm, image, typeImage }: { children: ReactNode; id?: string; pm: PageMap; image?: string; typeImage?: string }) {
  return (
    <Page size="A4" style={{ backgroundColor: typeImage ? BG_DARK : "#0E0F18" }}>
      <Image fixed src={typeImage || image || "/pdf/dark.jpg"} style={{ position: "absolute", top: 0, left: 0, width: PW, height: PH, objectFit: "cover" }} />
      <View style={{ position: "absolute", top: 20, left: 20, right: 20, bottom: 20, borderWidth: 0.5, borderColor: "#6E5B3C" }} />
      {id ? <Mark id={id} pm={pm} /> : null}
      {children}
    </Page>
  );
}

function Head({ kicker, title, size }: { kicker?: string; title: string; size?: number }) {
  return (
    <View wrap={false} style={{ alignItems: "center" }}>
      {kicker ? <Kicker t={kicker} /> : null}
      <Title t={title} size={size} />
      <Ornament />
    </View>
  );
}

function ChapterBox({ ch, pm, L }: { ch: Chapter; pm: PageMap; L: MasterLabels }) {
  if (ch.sections.length < 1) return null;
  return (
    <View wrap={false} style={{ borderWidth: 0.6, borderColor: RULE, backgroundColor: "#FBF7EF", paddingVertical: 10, paddingHorizontal: 16, marginTop: 14 }}>
      <View style={{ alignItems: "center", marginBottom: 6 }}><Kicker t={L.inChapter} /></View>
      {ch.sections.map((s, i) => (
        <View key={s.id} style={{ flexDirection: "row", alignItems: "flex-end", borderTopWidth: 0.5, borderTopColor: RULE, paddingTop: 5, paddingBottom: 3 }}>
          <Text style={{ fontFamily: "MBarlow", fontSize: 7.5, color: MUTED, width: 22 }}>{pad(i + 1)}</Text>
          <Text style={{ fontFamily: "MCorm", fontSize: 12, color: INK }}>{s.title}</Text>
          {STATUS.test(s.kicker) ? <Text style={{ fontFamily: "MBarlow", fontWeight: 500, fontSize: 5.8, letterSpacing: 1.6, color: GOLD, textTransform: "uppercase", marginLeft: 8, marginBottom: 2.5 }}>{s.kicker}</Text> : null}
          <View style={{ flexGrow: 1, borderBottomWidth: 0.6, borderBottomColor: RULE, borderBottomStyle: "dotted", marginHorizontal: 6, marginBottom: 3 }} />
          <Text style={{ fontFamily: "MCorm", fontSize: 11, color: MUTED }}>{pad(pm[s.id])}</Text>
        </View>
      ))}
    </View>
  );
}

function MasterDocument({ o, d, pm }: { o: MasterOptions; d: MasterDoc; pm: PageMap }) {
  const L = LABELS[o.lang];
  const m = d.meta;
  const typ = m.typ || o.typeFallback || "";
  const timg = typeImage(typ);
  const forLine = o.forLine || [`${o.lang === "DE" ? "Für" : "Dla"} ${m.dla || o.clientName || ""}`.trim(), o.dateText || formatDate(o.lang)].filter(Boolean).join(" · ");
  const grid: [string, string][] = [[L.typ, typ], [L.profil, m.profil || ""], [L.strategia, m.strategia || ""], [L.autorytet, m.autorytet || ""]];
  const typeFacts = ([[L.strategia, m.strategia || ""], [L.autorytet, m.autorytet || ""], [L.profil, m.profil || ""]] as [string, string][]).filter(([, v]) => v);
  // Długi spis treści (AS11: 13 rozdziałów) — zwarty układ, żeby zmieścił się na jednej stronie
  const tocRows = [...d.chapters.map((c, i) => ({ c, n: pad(i + 1) })), ...(d.closing ? [{ c: d.closing, n: "✦" }] : [])];
  const tc = false; // opisy rozdziałów mają 2–3 zdania: spis idzie na 2 strony w normalnym, czytelnym rozmiarze
  return (
    <Document title={o.title || o.docTitle} author="Reflectorlab" creator="Reflectorlab" producer="Reflectorlab">
      {/* OKŁADKA */}
      <Page size="A4"><Image fixed src={o.cover} style={{ position: "absolute", top: 0, left: 0, width: PW, height: PH }} /></Page>

      {/* PRZEGLĄD */}
      <LightPage o={o} label={L.overview} pm={pm}>
        <Head kicker={forLine} title={o.docTitle} size={o.docTitle.length > 24 ? 22 : 26} />
        <View style={{ borderTopWidth: 0.6, borderTopColor: RULE, marginBottom: 18 }}>
          {[grid.slice(0, 2), grid.slice(2, 4)].map((row, ri) => (
            <View key={ri} style={{ flexDirection: "row", borderBottomWidth: 0.6, borderBottomColor: RULE }}>
              {row.map(([k, v], i) => (
                <View key={k} style={{ flex: 1, alignItems: "center", paddingVertical: 8, borderLeftWidth: i === 1 ? 0.6 : 0, borderLeftColor: RULE }}>
                  <Text style={{ fontFamily: "MBarlow", fontWeight: 500, fontSize: 5.8, letterSpacing: 2, color: GOLD, textTransform: "uppercase" }}>{k}</Text>
                  <Text style={{ fontFamily: "MCorm", fontSize: 13.5, color: INK, marginTop: 3, textAlign: "center" }}>{v || "—"}</Text>
                </View>
              ))}
            </View>
          ))}
        </View>
        {d.intro ? (
          <>
            <View style={{ alignItems: "center", marginTop: 14, marginBottom: 8 }}>
              <Kicker t={L.before} />
              {d.intro.title ? <Text style={{ fontFamily: "MCorm", fontWeight: 500, fontSize: 15, color: INK, marginTop: 4 }}>{d.intro.title}</Text> : null}
            </View>
            <Blocks blocks={d.intro.lead.filter((b) => b.k !== "box")} />
            <View style={{ flexGrow: 1 }} />
            <Blocks blocks={d.intro.lead.filter((b) => b.k === "box")} />
          </>
        ) : null}
      </LightPage>

      {/* SPIS TREŚCI */}
      <LightPage o={o} label={L.toc} pm={pm}>
        <Head kicker={L.tocKicker} title={L.tocTitle} size={tc ? 24 : 28} />
        {tocRows.map(({ c, n }) => (
          <View key={c.id} wrap={false} style={{ flexDirection: "row", borderTopWidth: 0.6, borderTopColor: RULE, paddingTop: tc ? 4.5 : 7, paddingBottom: tc ? 3.5 : (c.desc ? 6 : 5) }}>
            <View style={{ width: 30, paddingTop: 4 }}>{n === "✦" ? <Star size={7} /> : <Text style={{ fontFamily: "MBarlow", fontSize: 7.5, color: MUTED }}>{n}</Text>}</View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
                <Text style={{ fontFamily: "MCorm", fontWeight: 500, fontSize: tc ? 12.5 : 14, color: INK }}>{c.name}</Text>
                <View style={{ flexGrow: 1, borderBottomWidth: 0.6, borderBottomColor: RULE, borderBottomStyle: "dotted", marginHorizontal: 6, marginBottom: 4 }} />
                <Text style={{ fontFamily: "MCorm", fontSize: 12, color: MUTED }}>{pad(pm[c.id])}</Text>
              </View>
              {c.desc && c.kind !== "closing" ? <Text style={{ fontFamily: "MBarlow", fontSize: tc ? 8.2 : 9.4, color: "#4A4238", marginTop: tc ? 1.5 : 3, lineHeight: tc ? "11.5pt" : "14pt" }}>{c.desc}</Text> : null}
            </View>
          </View>
        ))}
      </LightPage>

      {/* STRONA TYPU */}
      {timg ? (
        <DarkPage pm={pm} typeImage={timg}>
          <View style={{ position: "absolute", top: 48, left: 0, right: 0, alignItems: "center" }}>
            <Kicker t={L.design} color={GOLD_SOFT} lines />
            <Title t={typ} size={typ.length > 18 ? 30 : 36} color={LIGHT} />
          </View>
          {typeFacts.length ? (
            <View style={{ position: "absolute", bottom: 50, left: 56, right: 56, alignItems: "center" }}>
              <View style={{ width: 70, height: 0.5, backgroundColor: GOLD_SOFT, marginBottom: 12, opacity: 0.7 }} />
              <View style={{ flexDirection: "row", justifyContent: "center", width: "100%" }}>
                {typeFacts.map(([k, v], i) => (
                  <View key={k} style={{ flex: 1, alignItems: "center", paddingHorizontal: 8, borderLeftWidth: i ? 0.5 : 0, borderLeftColor: "#6E5B3C" }}>
                    <Text style={{ fontFamily: "MBarlow", fontWeight: 500, fontSize: 5.8, letterSpacing: 2.2, color: GOLD_SOFT, textTransform: "uppercase" }}>{k}</Text>
                    <Text style={{ fontFamily: "MCorm", fontSize: 12.5, color: LIGHT, marginTop: 4, textAlign: "center", lineHeight: 1.25 }}>{v}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </DarkPage>
      ) : null}

      {/* ROZDZIAŁY */}
      {d.chapters.map((c, ci) => (
        <ChapterPages key={c.id} o={o} c={c} n={ci + 1} pm={pm} L={L} />
      ))}

      {/* ZAKOŃCZENIE */}
      {d.closing ? (
        <>
          <DarkPage id={d.closing.id} pm={pm} image={o.chapterArt ? chapterImage(d.closing.name, true) : undefined}>
            <DividerHead kicker={L.forYou} title={d.closing.name} sub={d.closing.title || d.closing.desc} art={!!o.chapterArt} />
          </DarkPage>
          <LightPage o={o} label={L.letter} pm={pm}>
            <Head kicker={L.forYou} title={d.closing.sections[0]?.title || ""} />
            <LetterBody blocks={[...d.closing.lead, ...d.closing.sections.flatMap((s) => s.blocks)]} />
          </LightPage>
        </>
      ) : null}
    </Document>
  );
}

// List: treść u góry, a linie kursywą po podpisie (np. zaproszenie na sesję 1:1) — elegancko na samym dole strony.
function LetterBody({ blocks }: { blocks: Block[] }) {
  const lastSig = blocks.map((b) => b.k).lastIndexOf("sig");
  const cut = lastSig >= 0 && blocks.slice(lastSig + 1).every((b) => b.k === "meta" || b.k === "p") ? lastSig + 1 : blocks.length;
  const body = blocks.slice(0, cut), tail = blocks.slice(cut);
  return (
    <>
      <View style={{ marginTop: 10 }}><Blocks blocks={body} mode="letter" /></View>
      {tail.length ? (
        <>
          <View style={{ flexGrow: 1, minHeight: 30 }} />
          <View wrap={false} style={{ alignItems: "center" }}>
            <Ornament w={46} mt={0} mb={12} />
            {tail.map((b, i) => (
              <Inline key={i} t={"t" in b ? b.t : ""} base={{ fontFamily: "MCorm", fontStyle: "italic", fontSize: 11.5, lineHeight: "17pt", color: "#7B6646", textAlign: "center", marginTop: i ? 6 : 0 }} />
            ))}
          </View>
        </>
      ) : null}
    </>
  );
}

// Krótkie słowa („i”, „und”, „für den”) łączymy z następnym twardą spacją — nie zostają same na końcu linii.
const glue = (t: string) => { let r = t, prev; do { prev = r; r = r.replace(/(^|[ \u00A0])(i|w|z|o|a|und|für|den|der|die|das|zum|zur) /gi, "$1$2\u00A0"); } while (r !== prev); return r; };

function DividerHead({ kicker, title, sub, art }: { kicker: string; title: string; sub?: string; art?: boolean }) {
  if (art) {
    // Strona z obrazem rozdziału: symbol jest w obrazie, więc napisy idą na górę (tytuł) i na dół (opis) — nie zasłaniają go.
    return (
      <>
        {/* boki 104 pt: tytuł nie wchodzi na księżyc w lewym górnym rogu obrazów; długi tytuł przechodzi do 2. linii */}
        <View style={{ position: "absolute", top: 54, left: 104, right: 104, alignItems: "center" }}>
          <Kicker t={kicker} color={GOLD_SOFT} lines big />
          <Title t={glue(title)} size={title.length > 20 ? 40 : 46} color={LIGHT} />
        </View>
        {sub ? (
          <View style={{ position: "absolute", bottom: 62, left: 80, right: 80, alignItems: "center" }}>
            <Star size={6} color={GOLD_SOFT} />
            <Text style={{ fontFamily: "MCorm", fontStyle: "italic", fontSize: 12.5, color: "#EFE6D6", textAlign: "center", marginTop: 10, lineHeight: "17pt" }}>{sub}</Text>
          </View>
        ) : null}
      </>
    );
  }
  return (
    <>
      <View style={{ position: "absolute", top: 66, left: 50, right: 50, alignItems: "center" }}>
        <Kicker t={kicker} color={GOLD_SOFT} lines big />
        <Title t={title} size={title.length > 20 ? 38 : 46} color={LIGHT} />
        <View style={{ marginTop: 8 }}><Star size={6} color={GOLD_SOFT} /></View>
        {sub ? <Text style={{ fontFamily: "MCorm", fontStyle: "italic", fontSize: 12.5, color: "#D9CBB3", textAlign: "center", marginTop: 10, lineHeight: "17pt" }}>{sub}</Text> : null}
      </View>
      <View style={{ position: "absolute", top: PH / 2 - 60, left: 0, right: 0, alignItems: "center" }}><Symbol /></View>
    </>
  );
}

function ChapterPages({ o, c, n, pm, L }: { o: MasterOptions; c: Chapter; n: number; pm: PageMap; L: MasterLabels }) {
  const label = c.name;
  const art = o.chapterArt ? chapterImage(c.name) : undefined;
  const hasIntro = c.lead.length > 0 || !!c.title;
  return (
    <>
      <DarkPage id={c.id} pm={pm} image={art}>
        <DividerHead kicker={`${L.chapter} ${pad(n)}`} title={c.name} sub={c.desc} art={!!art} />
      </DarkPage>
      {hasIntro ? (
        <LightPage o={o} label={label} pm={pm}>
          <Head kicker={c.name} title={c.title || c.name} />
          <Blocks blocks={c.lead} mode="lead" />
          <View style={{ flexGrow: 1 }} />
          <ChapterBox ch={c} pm={pm} L={L} />
        </LightPage>
      ) : null}
      {c.sections.map((s) => (
        <LightPage key={s.id} o={o} label={label} id={s.id} pm={pm}>
          <Head kicker={s.kicker || c.name} title={s.title} />
          <View style={{ height: 14 }} />
          <Blocks blocks={s.blocks} />
          {s.question.length ? (
            <>
              <View style={{ flexGrow: 1 }} />
              <View wrap={false} style={{ borderTopWidth: 0.6, borderBottomWidth: 0.6, borderColor: RULE, paddingVertical: 11, marginTop: 14, marginHorizontal: 14 }}>
                {s.question.map((q, i) => <Inline key={i} t={q} base={{ fontFamily: "MCorm", fontStyle: "italic", fontSize: 12.5, lineHeight: "17.5pt", color: "#4A3C2A", textAlign: "center" }} />)}
              </View>
            </>
          ) : null}
        </LightPage>
      ))}
    </>
  );
}

export async function buildMasterPdf(o: MasterOptions): Promise<Blob> {
  const d = parseMaster(o.markdown);
  const pm: PageMap = {};
  // 1. przebieg: liczymy, na której stronie zaczyna się każdy rozdział i każda strona
  await pdf(<MasterDocument o={o} d={d} pm={pm} />).toBlob();
  // 2. przebieg: te same strony, ale ze spisem treści i numerami
  const pm2: PageMap = { ...pm };
  return await pdf(<MasterDocument o={o} d={d} pm={pm2} />).toBlob();
}

export async function downloadMasterPdf(o: MasterOptions & { filename: string }) {
  const blob = await buildMasterPdf(o);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = o.filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function parseDateText(lang: "PL" | "DE", t?: string): string {
  const m = (t || "").trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (m) return formatDate(lang, new Date(+m[3], +m[2] - 1, +m[1]));
  return t && t.trim() && t.trim() !== "—" ? t.trim() : formatDate(lang);
}

export const formatDate = (lang: "PL" | "DE", d = new Date()) =>
  d.toLocaleDateString(lang === "DE" ? "de-DE" : "pl-PL", { day: "numeric", month: "long", year: "numeric" });
