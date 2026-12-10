// Generator PDF dla klientów: okładka + tło Reflectorlab na każdej stronie.
// Ładowany dopiero po kliknięciu "Pobierz PDF" (dynamic import), żeby nie spowalniać aplikacji.
import React from "react";
import { Document, Page, Text, View, Image, Font, Svg, Path, StyleSheet, pdf } from "@react-pdf/renderer";

const FONT = "/pdf/fonts/";
Font.register({ family: "Cormorant", fonts: [
  { src: FONT + "CormorantGaramond-Regular.ttf" },
  { src: FONT + "CormorantGaramond-Medium.ttf", fontWeight: 500 },
  { src: FONT + "CormorantGaramond-Italic.ttf", fontStyle: "italic" },
]});
Font.register({ family: "SourceSerif", fonts: [
  { src: FONT + "SourceSerif4-Regular.ttf" },
  { src: FONT + "SourceSerif4-SemiBold.ttf", fontWeight: 600 },
  { src: FONT + "SourceSerif4-Italic.ttf", fontStyle: "italic" },
]});
// Bez dzielenia wyrazów — angielskie reguły psują polskie i niemieckie słowa.
Font.registerHyphenationCallback(w => [w]);

// Wymiary A4 w punktach.
const PW = 595.28, PH = 841.89;

// Układ treści dla każdego tła (zmierzony na obrazach): marginesy tekstu i miejsce numeru strony.
// Tła DE mają chmury pod tekstem rozjaśnione już w samym obrazie (public/pdf/bg-de.jpg).
// footY = środek wiersza stopki w nowym układzie (tła *-v2.jpg, w miejscu dawnego napisu REFLECTORLAB.ORG).
export type PdfLayout = { pt: number; pb: number; pl: number; pr: number; pageNoTop: number; footY?: number };
export const LAYOUTS: Record<"reflectorPL" | "lustroDE" | "startkarteDE", PdfLayout> = {
  // Tła PL (Mapa Startowa i Światło): ramka x 145–878, y 114–1290 na obrazie 1024×1448.
  reflectorPL:  { pt: 92, pb: 122, pl: 106, pr: 107, pageNoTop: 730, footY: 795 },
  // Tło DE „Dein Licht…": podwójna ramka, napis u góry, gwiazda i REFLECTORLAB.ORG na dole.
  lustroDE:     { pt: 80, pb: 138, pl: 71, pr: 71, pageNoTop: 712, footY: 788.5 },
  // Tło DE „Deine Startkarte": ciemne chmury w prawym dolnym rogu ramki.
  startkarteDE: { pt: 84, pb: 110, pl: 71, pr: 70, pageNoTop: 745, footY: 793.5 },
};

const INK = "#24202C", GOLD = "#A9782E", MUTED = "#6B7079";

const s = StyleSheet.create({
  page:   { fontFamily: "SourceSerif", fontSize: 10.2, color: INK },
  bg:     { position: "absolute", top: 0, left: 0, width: PW, height: PH },
  pageNo: { position: "absolute", left: 0, right: 0, textAlign: "center", fontFamily: "Cormorant", fontSize: 9, color: MUTED, letterSpacing: 1 },
  h1:     { fontFamily: "Cormorant", fontWeight: 500, fontSize: 25, textAlign: "center", letterSpacing: 1.2, marginTop: 6, marginBottom: 4 },
  meta:   { fontStyle: "italic", fontSize: 9, color: MUTED, textAlign: "center", marginTop: 2, marginBottom: 6 },
  h2:     { fontFamily: "Cormorant", fontWeight: 500, fontSize: 15.5, color: GOLD, letterSpacing: 0.6, marginTop: 16 },
  h2rule: { width: 34, borderBottomWidth: 0.6, borderBottomColor: GOLD, marginTop: 3, marginBottom: 8 },
  h3:     { fontWeight: 600, fontSize: 10.6, color: GOLD, marginTop: 9, marginBottom: 3 },
  p:      { lineHeight: "15pt", marginBottom: 4 },
  li:     { flexDirection: "row", marginBottom: 2 },
  dash:   { width: 14, color: GOLD, lineHeight: "15pt" },
  liText: { flex: 1, lineHeight: "15pt" },
  bold:   { fontWeight: 600, color: "#1A1621" },
  ital:   { fontStyle: "italic" },
  close:  { fontFamily: "Cormorant", fontStyle: "italic", fontSize: 14, lineHeight: "19pt", textAlign: "center", marginTop: 4, marginBottom: 6, paddingHorizontal: 12 },
  orn:    { flexDirection: "row", alignItems: "center", justifyContent: "center", marginVertical: 8 },
  ornLine:{ width: 52, borderBottomWidth: 0.5, borderBottomColor: GOLD },
});

// Czteroramienna gwiazda jak na okładkach (znak ✦ nie istnieje w czcionkach).
const Star = ({ size = 9 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 20 20" style={{ marginHorizontal: 6 }}>
    <Path d="M10 0 L11.6 8.4 L20 10 L11.6 11.6 L10 20 L8.4 11.6 L0 10 L8.4 8.4 Z" fill={GOLD} />
  </Svg>
);
const Ornament = ({ size }: { size?: number }) => (
  <View style={s.orn} wrap={false}><View style={s.ornLine} /><Star size={size} /><View style={s.ornLine} /></View>
);

const clean = (t: string) => t.replace(/✦/g, "").replace(/\s{2,}/g, " ").trim();

// **pogrubienie** i *kursywa* wewnątrz linii.
const Inline = ({ text }: { text: string }) => {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g).filter(Boolean);
  return <>{parts.map((p, i) =>
    p.startsWith("**") ? <Text key={i} style={s.bold}>{p.slice(2, -2)}</Text>
    : p.startsWith("*") && p.endsWith("*") && p.length > 2 ? <Text key={i} style={s.ital}>{p.slice(1, -1)}</Text>
    : <Text key={i}>{p}</Text>)}</>;
};

const Blocks = ({ md }: { md: string }) => {
  const out: React.ReactNode[] = [];
  const lines = md.replace(/\r/g, "").split("\n").map(l => l.trimEnd());
  const nextText = (i: number) => lines.slice(i + 1).find(l => l.trim()) ?? "";
  const isFirst = (i: number) => !lines.slice(0, i).some(l => l.trim());
  lines.forEach((line, i) => {
    if (line.startsWith("# ")) { out.push(<View key={i} wrap={false}><Ornament size={11} /><Text style={s.h1}>{clean(line.slice(2))}</Text></View>); return; }
    if (line.startsWith("## ")) { out.push(<View key={i} minPresenceAhead={70}><Text style={s.h2}>{clean(line.slice(3))}</Text><View style={s.h2rule} /></View>); return; }
    if (line.startsWith("### ")) { out.push(<Text key={i} style={s.h3} minPresenceAhead={50}><Inline text={clean(line.slice(4))} /></Text>); return; }
    if (/^-{3,}$/.test(line.trim())) {
      // Bez podwójnych ornamentów: tytuł (#) i zdanie końcowe (✦) mają własny.
      const nx = nextText(i);
      if (!isFirst(i) && nx && !nx.startsWith("# ") && !nx.startsWith("✦")) out.push(<Ornament key={i} size={7} />);
      return;
    }
    if (!line.trim()) { out.push(<View key={i} style={{ height: 4 }} />); return; }
    if (line.startsWith("✦")) { out.push(<View key={i} wrap={false}><Ornament size={8} /><Text style={s.close}><Inline text={clean(line)} /></Text></View>); return; }
    if (line.startsWith("— ") || line.startsWith("- ")) { out.push(<View key={i} style={s.li} wrap={false}><Text style={s.dash}>—</Text><Text style={s.liText}><Inline text={line.slice(2)} /></Text></View>); return; }
    const num = line.match(/^(\d+)\.\s+(.*)$/);
    if (num) { out.push(<View key={i} style={s.li} wrap={false}><Text style={s.dash}>{num[1]}.</Text><Text style={s.liText}><Inline text={num[2]} /></Text></View>); return; }
    if (/^\*[^*].*\*$/.test(line) && line.length > 2) { out.push(<Text key={i} style={s.meta}>{clean(line.slice(1, -1))}</Text>); return; }
    out.push(<Text key={i} style={s.p}><Inline text={line} /></Text>);
  });
  return <>{out}</>;
};

export type ClientPdfOptions = {
  markdown: string;
  cover: string;       // ścieżka do okładki, np. "/pdf/cover-pl.jpg"
  background: string;  // ścieżka do tła stron, np. "/pdf/bg-pl.jpg"
  layout?: PdfLayout;  // marginesy dla danego tła (domyślnie tła PL)
  title: string;       // tytuł w metadanych PDF
  filename: string;    // nazwa pobieranego pliku
};

export const ClientPdfDocument = ({ markdown, cover, background, title, layout = LAYOUTS.reflectorPL }: Omit<ClientPdfOptions, "filename">) => {
  const L = layout;
  return (
    <Document title={title} author="Reflectorlab.org" creator="Reflectorlab.org" producer="Reflectorlab.org">
      <Page size="A4" style={{ padding: 0 }}>
        <Image src={cover} style={{ width: PW, height: PH, objectFit: "cover" }} />
      </Page>
      <Page size="A4" style={[s.page, { paddingTop: L.pt, paddingBottom: L.pb, paddingLeft: L.pl, paddingRight: L.pr }]} wrap>
        <Image src={background} style={s.bg} fixed />
        <Text style={[s.pageNo, { top: L.pageNoTop }]} fixed render={({ pageNumber }) => `— ${pageNumber} —`} />
        <Blocks md={markdown} />
      </Page>
    </Document>
  );
};

export const safeFileName = (t: string) =>
  t.normalize("NFC").replace(/[\\/:*?"<>|]+/g, "").trim().replace(/\s+/g, "_") || "dokument";

export async function downloadClientPdf(o: ClientPdfOptions) {
  const blob = await pdf(<ClientPdfDocument {...o} />).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = o.filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
