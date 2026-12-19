// Print, Excel and PDF for every screen (manual 5.9). Ported from the admin simulator so the files are
// the same: real .xlsx and .pdf made in the browser with no library.
//
// What every print and PDF shows: the title, a sub line, "Printed 1 Dec 2026 10:15 by Aasma", the
// table fitting the page width (wide tables in landscape), long text wrapped inside its box, headings
// repeated on every page, notes in full, N/A in red. Excel: the title, sub line and "Printed …" on top,
// columns sized to their contents, totals may be formulas ({ f: "SUM(B5:F5)", v: 12 }).
//
// Rows: head = ["Shop", "City", …], rows = [["Sharma Opticals", "Jaipur", …], …]. A row array with
// `_tot = true` prints bold as a total row.

import { getItem } from "@/services/storage";

const pad2 = (n) => String(n).padStart(2, "0");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dmy = (d = new Date()) => `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`;
const hhmm = (d = new Date()) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const whoPrinted = () => {
  const name = getItem("admin_user")?.name || "staff";
  const d = new Date();
  return `Printed ${dmy(d)} ${hhmm(d)} by ${name}`;
};

// File name from a title: "Customers · Jaipur" -> "Customers-Jaipur"
export const fileNameOf = (title) => String(title || "").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "export";

/* ---------------------------------------------------------------- zip (stored) + xlsx */

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return (u) => { let c = 0xffffffff; for (let i = 0; i < u.length; i++) c = t[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
})();

function zipStore(files) {
  const enc = new TextEncoder(), parts = [], cen = [];
  let off = 0;
  const u16 = (v) => [v & 255, (v >>> 8) & 255];
  const u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  files.forEach(([name, data]) => {
    const nm = enc.encode(name), crc = CRC(data);
    const loc = [...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nm.length), ...u16(0)];
    parts.push(new Uint8Array(loc), nm, data);
    cen.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nm.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nm);
    off += loc.length + nm.length + data.length;
  });
  const cs = cen.reduce((a, x) => a + x.length, 0);
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cs), ...u32(off), ...u16(0)]);
  const all = [...parts, ...cen, end];
  const out = new Uint8Array(all.reduce((a, x) => a + x.length, 0));
  let p = 0;
  all.forEach((x) => { out.set(x, p); p += x.length; });
  return out;
}

const colName = (i) => { let s = ""; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };

// Excel columns sized to their contents (release 1.13).
function colWidthsOf(rows) {
  const n = Math.max(0, ...rows.map((r) => r.length));
  return Array.from({ length: n }, (_, j) => {
    let m = 6;
    rows.forEach((r, i) => {
      const v = r[j];
      if (v == null || v === "") return;
      const s = typeof v === "object" ? String(v.v != null ? v.v : "") : String(v);
      if (i < 3 && s.length > 30) return;
      m = Math.max(m, ...s.split("\n").map((x) => x.length));
    });
    return Math.min(48, m + 2);
  });
}
const colsXml = (aoa) => `<cols>${colWidthsOf(aoa.slice(3).length ? aoa.slice(3) : aoa).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`;

// The files inside every .xlsx: one sheet, its styles and its cells.
const workbookParts = (sheet, f, styles, sheetXml) => [
  ["[Content_Types].xml", f('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>')],
  ["_rels/.rels", f('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')],
  ["xl/workbook.xml", f(`<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${esc(String(sheet).slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets><calcPr fullCalcOnLoad="1"/></workbook>`)],
  ["xl/_rels/workbook.xml.rels", f('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>')],
  ["xl/styles.xml", f(styles)],
  ["xl/worksheets/sheet1.xml", f(sheetXml)],
];
const TABLE_STYLES = '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

// aoa: rows of cells; numbers stay numbers; { f, v } is a formula. The first 4 rows and column A are bold.
export function xlsxBytes(sheet, aoa) {
  const enc = new TextEncoder();
  const cell = (v, ri, ci) => {
    const ref = colName(ci) + (ri + 1);
    const bold = ri <= 3 || ci === 0 ? ' s="1"' : "";
    if (v === "" || v == null) return "";
    if (typeof v === "object" && v.f) return `<c r="${ref}" s="1"><f>${esc(v.f)}</f>${v.v != null ? `<v>${v.v}</v>` : ""}</c>`;
    if (typeof v === "number") return `<c r="${ref}"${bold}><v>${v}</v></c>`;
    return `<c r="${ref}" t="inlineStr"${bold}><is><t>${esc(v)}</t></is></c>`;
  };
  const rows = aoa.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => cell(v, ri, ci)).join("")}</row>`).join("");
  const f = (s) => enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + s);
  return zipStore(workbookParts(sheet, f, TABLE_STYLES, `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${colsXml(aoa)}<sheetData>${rows}</sheetData></worksheet>`));
}

// A power chart in the one Excel layout (manual 21.6): the title on row 1, a shaded header, borders,
// excluded powers beige, a live SUM for every row and column, frozen headings.
// head = [corner, ...columns]; a cell is a number, "" (to fill), text ("N/A") or null (excluded).
const CHART_STYLES = (() => {
  const font = (bold, size, colour) => `<font>${bold ? "<b/>" : ""}<sz val="${size}"/>${colour ? `<color rgb="${colour}"/>` : ""}<name val="Arial"/></font>`;
  const fill = (rgb) => `<fill><patternFill patternType="solid"><fgColor rgb="${rgb}"/><bgColor indexed="64"/></patternFill></fill>`;
  const side = (n) => `<${n} style="thin"><color rgb="FFD8DCE6"/></${n}>`;
  const xf = (f, l, b, centre) => `<xf numFmtId="0" fontId="${f}" fillId="${l}" borderId="${b}" xfId="0" applyFont="1" applyFill="1" applyBorder="1"${centre ? ' applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' : "/>"}`;
  return `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="4">${font(false, 11)}${font(true, 11)}${font(true, 13, "FF14192B")}${font(false, 9, "FF5B6178")}</fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill("FFEEF1F7")}${fill("FFF2E2C4")}</fills><borders count="2"><border/><border>${["left", "right", "top", "bottom"].map(side).join("")}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7">${xf(0, 0, 1, true)}${xf(1, 0, 1)}${xf(1, 2, 1, true)}${xf(0, 3, 1)}${xf(1, 2, 1, true)}${xf(2, 0, 0)}${xf(3, 0, 0)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
})();
export function powerChartXlsx({ sheet, title, sub, head, rows }) {
  const enc = new TextEncoder();
  const f = (s) => enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + s);
  const n = head.length - 1, first = 4, last = first + rows.length;
  const L = (i) => colName(i); // 0 = A
  const text = (c, r, v, s) => `<c r="${L(c)}${r}" s="${s}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`;
  const sum = (c, r, range) => `<c r="${L(c)}${r}" s="4"><f>SUM(${range})</f></c>`;
  const cell = (c, r, v) => {
    if (v === null) return `<c r="${L(c)}${r}" s="3"/>`;
    if (v === "" || v === undefined) return `<c r="${L(c)}${r}" s="0"/>`;
    return typeof v === "number" ? `<c r="${L(c)}${r}" s="0"><v>${v}</v></c>` : text(c, r, v, 0);
  };
  const xml = [
    `<row r="1" ht="22" customHeight="1">${text(0, 1, title, 5)}</row>`,
    `<row r="2">${text(0, 2, sub || "", 6)}</row>`,
    `<row r="3">${[...head, "TOTAL"].map((h, i) => text(i, 3, h, 2)).join("")}</row>`,
    ...rows.map((row, i) => {
      const r = first + i;
      return `<row r="${r}">${text(0, r, row[0], 1)}${row.slice(1).map((v, j) => cell(j + 1, r, v)).join("")}${sum(n + 1, r, `B${r}:${L(n)}${r}`)}</row>`;
    }),
    `<row r="${last}">${text(0, last, "TOTAL", 4)}${[...head.slice(1), "TOTAL"].map((_, j) => sum(j + 1, last, `${L(j + 1)}${first}:${L(j + 1)}${last - 1}`)).join("")}</row>`,
  ].join("");
  const sheetXml = `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="3" topLeftCell="B4" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="22" customWidth="1"/><col min="2" max="${n + 1}" width="10" customWidth="1"/><col min="${n + 2}" max="${n + 2}" width="12" customWidth="1"/></cols><sheetData>${xml}</sheetData><mergeCells count="2"><mergeCell ref="A1:${L(n + 1)}1"/><mergeCell ref="A2:${L(n + 1)}2"/></mergeCells></worksheet>`;
  return zipStore(workbookParts(String(sheet).replace(/[\\/?*[\]:]/g, " "), f, CHART_STYLES, sheetXml));
}

/* ---------------------------------------------------------------- PDF */

const isNumText = (v) => typeof v === "number" || /^[−-]?[\d,.]+%?$/.test(String(v));

// A table PDF that wraps long text and fits the page width. o: { landscape, paper: "A4"|"A3", widths, fs, copies, docDate }
export function pdfTable(title, sub, head, rows, o = {}) {
  const land = o.landscape != null ? o.landscape : head.length > 7, A3 = o.paper === "A3";
  const W = land ? (A3 ? 1191 : 842) : A3 ? 842 : 595, H = land ? (A3 ? 842 : 595) : A3 ? 1191 : 842;
  const M = 28, fs = o.fs || (head.length > 16 ? 6.5 : 8), lh = fs + 2.5;
  const lat = (s) => String(s == null ? "" : s).replace(/−/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/₹/g, "Rs ").replace(/·/g, "-").replace(/→/g, "->").replace(/±/g, "+/-").replace(/[—–]/g, "-").replace(/★/g, "*").replace(/[^\x00-\xff]/g, "?");
  const esc2 = (s) => [...lat(s)].map((ch) => { const c = ch.charCodeAt(0); return ch === "(" || ch === ")" || ch === "\\" ? "\\" + ch : c > 126 ? "\\" + c.toString(8).padStart(3, "0") : ch; }).join("");
  const tw = (s, size) => lat(s).length * size * 0.5;
  const want = head.map((h, j) => Math.min(200, Math.max(tw(h, fs) * 0.8 + 8, ...rows.slice(0, 300).map((r) => tw(r[j], fs) + 8))));
  const want2 = o.widths && o.widths.length === head.length ? o.widths : want;
  const tot = want2.reduce((a, b) => a + b, 0) || 1;
  const cw = want2.map((w) => (w / tot) * (W - 2 * M));
  const wrap1 = (s, w) => {
    const words = lat(s).split(/(\s+)/), out = [];
    let ln = "";
    words.forEach((wd) => {
      if (tw(ln + wd, fs) <= w - 6 || !ln) ln += wd; else { out.push(ln.trim()); ln = wd.trimStart(); }
      while (tw(ln, fs) > w - 6 && ln.length > 1) { const k = Math.max(1, Math.floor((w - 6) / (fs * 0.5))); out.push(ln.slice(0, k)); ln = ln.slice(k); }
    });
    if (ln.trim() || !out.length) out.push(ln.trim());
    return out;
  };
  const wrap = (s, w) => String(s == null ? "" : s).split("\n").flatMap((part) => wrap1(part, w));
  const tx = (x, y, s, size, bold) => `BT /${bold ? "F2" : "F1"} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${esc2(s)}) Tj ET\n`;
  let body = rows;
  if (o.copies > 1) body = [...rows, Object.assign([], { _pb: "Duplicate copy" }), ...rows];
  const pages = [], PL = ["Original copy"];
  let cur = [], y = 0;
  const avail = H - 2 * M - 56;
  const rowH = (r) => Math.max(1, ...r.map((v, j) => wrap(v, cw[j]).length)) * lh + 4;
  const hh = rowH(head);
  body.forEach((r) => {
    if (r._pb) { pages.push(cur); cur = []; y = 0; PL[pages.length] = r._pb; return; }
    const h = rowH(r);
    if (y + h > avail - hh && cur.length) { pages.push(cur); cur = []; y = 0; }
    cur.push([r, h]); y += h;
  });
  pages.push(cur);
  const streams = pages.map((P, pi) => {
    let c = tx(M, H - M - 12, title, 13, true) + tx(M, H - M - 26, sub || "", 8)
      + tx(M, H - M - 38, (o.docDate ? "Date: " + o.docDate + "   " : "") + whoPrinted() + `   Page ${pi + 1} of ${pages.length}` + (o.copies > 1 ? "   " + (PL.slice(0, pi + 1).filter(Boolean).pop() || "") : ""), 7.5);
    let yy = H - M - 50;
    const draw = (r, h, bold, shade) => {
      let s = shade ? `0.91 0.93 0.97 rg ${M} ${yy - h} ${W - 2 * M} ${h} re f 0 0 0 rg\n` : "";
      let x = M;
      r.forEach((v, j) => {
        wrap(v, cw[j]).forEach((t, i) => {
          const red = String(v) === "N/A";
          if (red) s += "0.7 0 0 rg\n";
          s += tx(isNumText(v) && !bold ? x + cw[j] - 3 - tw(t, fs) : x + 3, yy - lh * (i + 1) + 1, t, fs, bold || red || !!r._tot);
          if (red) s += "0 0 0 rg\n";
        });
        s += `0.7 0.72 0.78 RG 0.4 w ${x} ${yy} ${cw[j]} ${-h} re S\n`;
        x += cw[j];
      });
      yy -= h;
      return s;
    };
    c += draw(head, hh, true, true);
    P.forEach(([r, h]) => { c += draw(r, h, false, !!r._tot); });
    return c;
  });
  const obj = [];
  const add = (s) => { obj.push(s); return obj.length; };
  const cat = add(""), pgs = add("");
  const f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const kids = streams.map((s) => {
    const cs = add(`<< /Length ${s.length} >>\nstream\n${s}endstream`);
    return add(`<< /Type /Page /Parent ${pgs} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${cs} 0 R >>`);
  });
  obj[cat - 1] = `<< /Type /Catalog /Pages ${pgs} 0 R >>`;
  obj[pgs - 1] = `<< /Type /Pages /Kids [${kids.map((k) => k + " 0 R").join(" ")}] /Count ${kids.length} >>`;
  let out = "%PDF-1.4\n";
  const offs = [];
  obj.forEach((x, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${x}\nendobj\n`; });
  const xr = out.length;
  out += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${offs.map((x) => String(x).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${obj.length + 1} /Root ${cat} 0 R >>\nstartxref\n${xr}\n%%EOF`;
  return new Uint8Array([...out].map((ch) => ch.charCodeAt(0) & 255));
}

/* ---------------------------------------------------------------- print */

// Opens the print window at once (nothing is saved on the computer). o: { landscape, paper, notes,
// docDate, copies, boldCol0, oldNew }. oldNew: in "45 → 52 (+16%)" the old value is blue, the new one red.
export function printTable(title, sub, head, rows, o = {}) {
  const land = o.landscape != null ? o.landscape : head.length > 7;
  const pair = (s) => s.replace(/^(\S+) → (\S+)/, '<b style="color:#1d4ed8">$1</b> → <b style="color:#c62828">$2</b>');
  const td = (v, i) => `<td class="${isNumText(v) ? "n" : ""}${String(v) === "N/A" ? " na" : ""}${o.boldCol0 && i === 0 ? " b" : ""}">${o.oldNew ? pair(esc(v)) : esc(v).replace(/\n/g, "<br>")}</td>`;
  let html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
  @page{size:${o.paper || "A4"} ${land ? "landscape" : "portrait"};margin:10mm}body{font:10px Arial,sans-serif;color:#000;margin:0}
  h1{font-size:15px;margin:0 0 2px}.sub{font-size:10px;color:#333;margin-bottom:6px}.meta{display:flex;justify-content:space-between;font-size:9px;color:#444;margin-bottom:6px;border-bottom:1px solid #999;padding-bottom:4px}
  table{width:100%;border-collapse:collapse;table-layout:auto}thead{display:table-header-group}tr{page-break-inside:avoid}
  th,td{border:1px solid #999;padding:3px 4px;vertical-align:top;word-break:break-word;overflow-wrap:anywhere;white-space:normal}th{background:#e8edf6;text-align:left}
  td.n{text-align:right;white-space:nowrap}td.na{color:#b00;font-weight:700;text-align:center}td.b{font-weight:700}tr.tot td{font-weight:700;background:#f2f4f8}
  .notes{white-space:pre-wrap;border:1px solid #999;padding:6px;margin-top:8px;min-height:4.5em}</style></head><body>
  <h1>${esc(title)}</h1>${sub ? `<div class="sub">${esc(sub)}</div>` : ""}<div class="meta"><span>${esc(o.docDate ? "Date: " + o.docDate : "")}</span><span>${esc(whoPrinted())}</span></div>
  <table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr class="${r._tot ? "tot" : ""}">${r.map(td).join("")}</tr>`).join("")}</tbody></table>
  ${o.notes ? `<div class="notes"><b>Notes</b>\n${esc(o.notes)}</div>` : ""}</body></html>`;
  if (o.copies > 1) {
    html = html.replace(/<body>([\s\S]*)<\/body>/, (m0, b) => "<body>" + ["Original copy", "Duplicate copy"].map((l, i) => (i ? '<div style="page-break-before:always"></div>' : "") + '<div style="text-align:right;font-weight:700;font-size:9px">' + l + "</div>" + b).join("") + "</body>");
  }
  let f = document.getElementById("voc-print-frame");
  if (f) f.remove();
  f = document.createElement("iframe");
  f.id = "voc-print-frame";
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(f);
  f.srcdoc = html;
  f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch { /* the browser blocked printing */ } };
  return html;
}

/* ---------------------------------------------------------------- download */

export function saveBytes(name, bytes, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

// kind: "print" | "xlsx" | "pdf". head + rows as above; o.sub defaults to today's date.
export function runExport(kind, title, head, rows, o = {}) {
  const file = fileNameOf(title);
  const sub = o.sub || dmy();
  if (kind === "print") return printTable(title, sub, head, rows, o);
  if (kind === "xlsx") {
    saveBytes(file + ".xlsx", xlsxBytes(file, [[title], [sub], [whoPrinted()], [], head, ...rows]), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    return file + ".xlsx";
  }
  saveBytes(file + ".pdf", pdfTable(title, sub, head, rows, o), "application/pdf");
  return file + ".pdf";
}
