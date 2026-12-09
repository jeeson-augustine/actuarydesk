/**
 * CSV and PDF export of results and saved calculations, shared through the system share sheet.
 */
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { CREDIT_LINE } from '../config/credits';
import type { ResultTable, Row, SavedCalc } from './storage';

export function csvEscape(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function tableToCsv(t: ResultTable): string {
  return [t.headers, ...t.rows].map((r) => r.map(csvEscape).join(',')).join('\n');
}

export function rowsToCsv(title: string, inputs: Record<string, string>, rows: Row[], table?: ResultTable): string {
  const lines = [['Section', 'Field', 'Value'].join(',')];
  for (const [k, v] of Object.entries(inputs)) lines.push(['Input', k, v].map(csvEscape).join(','));
  for (const [k, v] of rows) lines.push(['Result', k, v].map(csvEscape).join(','));
  const extra = table ? `\n${tableToCsv(table)}\n` : '';
  return `${csvEscape(title)}\n${lines.join('\n')}\n${extra}`;
}

export function savedToCsv(items: SavedCalc[]): string {
  const lines = [['Saved at', 'Tool', 'Title', 'Field', 'Value', 'Kind'].join(',')];
  for (const s of items) {
    for (const [k, v] of Object.entries(s.inputs)) lines.push([s.savedAt, s.tool, s.title, k, v, 'input'].map(csvEscape).join(','));
    for (const [k, v] of s.rows) lines.push([s.savedAt, s.tool, s.title, k, v, 'result'].map(csvEscape).join(','));
  }
  return lines.join('\n') + '\n';
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
}

export function toHtml(sections: { title: string; inputs: Record<string, string>; rows: Row[]; savedAt?: string; table?: ResultTable }[]): string {
  const body = sections
    .map(
      (s) => `<h2>${esc(s.title)}</h2>${s.savedAt ? `<p class="m">${esc(new Date(s.savedAt).toLocaleString())}</p>` : ''}
<table><tr><th colspan="2">Inputs</th></tr>${Object.entries(s.inputs)
        .map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`)
        .join('')}
<tr><th colspan="2">Results</th></tr>${s.rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join('')}</table>${
        s.table
          ? `<table class="t"><tr>${s.table.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${s.table.rows
              .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`)
              .join('')}</table>`
          : ''
      }`,
    )
    .join('');
  return `<html><head><meta charset="utf-8"><style>
body{font-family:-apple-system,Roboto,Helvetica,Arial,sans-serif;padding:24px;color:#0B1220}
h1{font-size:20px;margin:0 0 4px}h2{font-size:16px;margin:24px 0 4px}.m{color:#5B6B85;font-size:12px;margin:0 0 8px}
table{border-collapse:collapse;width:100%;font-size:13px}td,th{border-bottom:1px solid #D5DCE8;padding:6px 8px;text-align:left}
th{background:#EEF2F8}.t{margin-top:12px;font-size:11px}.t td{text-align:right}td:last-child{text-align:right;font-variant-numeric:tabular-nums}footer{margin-top:24px;color:#5B6B85;font-size:11px}
</style></head><body><h1>ActuaryDesk report</h1><p class="m">${esc(new Date().toLocaleString())}</p>${body}
<footer>${esc(CREDIT_LINE)}. Figures are model outputs for information only and are not actuarial advice or a signed actuarial opinion.</footer></body></html>`;
}

function safeName(s: string) {
  return s.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'actuarydesk';
}

export async function shareCsv(name: string, csv: string): Promise<void> {
  const file = new File(Paths.cache, `${safeName(name)}.csv`);
  if (file.exists) file.delete();
  file.create();
  file.write(csv);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export CSV', UTI: 'public.comma-separated-values-text' });
}

export async function sharePdf(html: string): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Export PDF', UTI: 'com.adobe.pdf' });
}
