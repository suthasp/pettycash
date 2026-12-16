// GET /api/entries — อ่านข้อมูลจาก Google Sheet (CSV ที่เผยแพร่ไว้) แล้วส่งกลับเป็น JSON
const DEFAULT_CSV =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSQ3OWds_4qfMGDUMCNbSaA0lYeeszAspNshL7MxmYkm4UxX-Tajh862kvigrMuFtKrsI9Wxr61RzUT/pub?gid=0&single=true&output=csv';

function parseCSV(text) {
  const rows = [];
  let row = [], field = '', i = 0, inQuotes = false;
  text = text.replace(/^﻿/, '');
  while (i < text.length) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if (c === '"') { inQuotes = true; i++; continue; }
    if (c === ',') { row.push(field); field = ''; i++; continue; }
    if (c === '\r') { i++; continue; }
    if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
    field += c; i++;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

export default async function handler(req, res) {
  try {
    const url = process.env.SHEET_CSV_URL || DEFAULT_CSV;
    const r = await fetch(url + (url.includes('?') ? '&' : '?') + '_=' + Date.now());
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const rows = parseCSV(await r.text()).filter((r) => r.some((c) => c.trim() !== ''));
    const entries = rows.slice(1).map((c) => ({
      datetime: c[0] || '',
      item: c[1] || '',
      type: (c[2] || '').trim(),
      amount: Number(String(c[3] || '').replace(/[^0-9.\-]/g, '')) || 0,
      detail: c[4] || '',
      file: c[5] || '',
    }));
    res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
    return res.status(200).json({ ok: true, entries });
  } catch (err) {
    return res.status(502).json({ ok: false, error: 'อ่านข้อมูลจาก Google Sheet ไม่ได้: ' + err.message });
  }
}
