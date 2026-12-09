/**
 * Lector mínimo de .xlsx (primera hoja → filas de texto).
 * Tolera los XML con prefijo de espacio de nombres (<x:workbook>, <x:c>) y rutas absolutas
 * en las relaciones que generan algunos exportadores (el catálogo de productos viene así),
 * y que otras librerías no leen. Solo lee valores: texto, números y fórmulas ya calculadas.
 */
import JSZip from "jszip";
import { readFile } from "node:fs/promises";

const P = "(?:[A-Za-z0-9_]+:)?"; // prefijo opcional de namespace

function decode(s: string) {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, "&");
}

/** Concatena todos los <t> de un fragmento (texto enriquecido incluido). */
function texts(xml: string) {
  const re = new RegExp(`<${P}t(?:\\s[^>]*)?>([\\s\\S]*?)</${P}t>`, "g");
  let out = "";
  for (const m of xml.matchAll(re)) out += decode(m[1]);
  return out;
}

function attr(tag: string, name: string) {
  return new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
}

/** "AB12" → índice de columna 0-based (27). */
function colIndex(ref: string) {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? "A";
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function resolveTarget(target: string) {
  if (target.startsWith("/")) return target.slice(1);
  return `xl/${target.replace(/^\.\//, "")}`;
}

export async function readFirstSheet(file: string): Promise<string[][]> {
  const zip = await JSZip.loadAsync(await readFile(file));
  const read = async (path: string) => {
    const entry = zip.file(path) ?? zip.file(path.replace(/^\//, ""));
    return entry ? entry.async("string") : null;
  };

  const workbook = await read("xl/workbook.xml");
  if (!workbook) throw new Error(`${file}: no parece un .xlsx`);
  const sheetTag = new RegExp(`<${P}sheet\\s[^>]*>`).exec(workbook)?.[0];
  const rid = sheetTag && /\sr:id="([^"]*)"/.exec(sheetTag)?.[1];

  let sheetPath = "xl/worksheets/sheet1.xml";
  const rels = await read("xl/_rels/workbook.xml.rels");
  if (rels && rid) {
    for (const m of rels.matchAll(/<(?:\w+:)?Relationship\s[^>]*>/g)) {
      if (attr(m[0], "Id") === rid) sheetPath = resolveTarget(attr(m[0], "Target") ?? "");
    }
  }

  const shared: string[] = [];
  const sst = await read("xl/sharedStrings.xml");
  if (sst) {
    const siRe = new RegExp(`<${P}si>([\\s\\S]*?)</${P}si>`, "g");
    for (const m of sst.matchAll(siRe)) shared.push(texts(m[1]));
  }

  const sheet = await read(sheetPath);
  if (!sheet) throw new Error(`${file}: no se encontró la hoja ${sheetPath}`);

  const rows: string[][] = [];
  const rowRe = new RegExp(`<${P}row(?:\\s[^>]*)?>([\\s\\S]*?)</${P}row>`, "g");
  const cellRe = new RegExp(`<${P}c(\\s[^>]*?)(?:/>|>([\\s\\S]*?)</${P}c>)`, "g");
  const vRe = new RegExp(`<${P}v>([\\s\\S]*?)</${P}v>`);
  for (const rm of sheet.matchAll(rowRe)) {
    const row: string[] = [];
    let next = 0;
    for (const cm of rm[1].matchAll(cellRe)) {
      const attrs = cm[1];
      const body = cm[2] ?? "";
      const ref = attr(attrs, "r");
      const idx = ref ? colIndex(ref) : next;
      next = idx + 1;
      const type = attr(attrs, "t");
      let value = "";
      if (type === "inlineStr") value = texts(body);
      else {
        const v = vRe.exec(body)?.[1];
        if (v != null) value = type === "s" ? (shared[Number(v)] ?? "") : decode(v);
      }
      row[idx] = value.replace(/\s+/g, " ").trim();
    }
    if (row.some((c) => c)) rows.push(Array.from(row, (c) => c ?? ""));
  }
  return rows;
}
