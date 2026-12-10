// Lekki moduł (bez react-pdf): rozpoznaje nowy format treści i zamienia go na zwykły widok na ekranie / do druku.
export function isMasterFormat(md: string): boolean {
  return /^@(typ|type)\s*:/im.test(md) || /^#\s+[^#\n|]+\|/m.test(md);
}

export function toScreenMarkdown(md: string): string {
  if (!isMasterFormat(md)) return md;
  const out: string[] = [];
  for (const raw of md.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (/^@[\p{L}]+\s*:/u.test(line)) continue;
    let l = raw.replace(/==([^=]+)==/g, "**$1**");
    const t = l.trim();
    const parts = (s: string) => s.split("|").map((x) => x.trim()).filter(Boolean);
    if (/^###\s/.test(t)) { const p = parts(t.slice(4)); out.push("**" + p[p.length - 1] + "**"); continue; }
    if (/^##\s/.test(t)) { const p = parts(t.slice(3)); out.push("### " + p[p.length - 1]); continue; }
    if (/^#\s/.test(t)) { const p = parts(t.slice(2)); out.push("## " + p[0]); if (p[1]) out.push("*" + p[1] + "*"); continue; }
    if (/^>\s?/.test(t)) { out.push("*" + t.replace(/^>\s?/, "") + "*"); continue; }
    if (/^\?\??\s/.test(t)) { out.push("*" + t.replace(/^\?\??\s/, "") + "*"); continue; }
    if (/^~\s/.test(t)) { out.push("*" + t.slice(2) + "*"); continue; }
    out.push(l);
  }
  return out.join("\n");
}
