// POST /api/submit — ตรวจข้อมูลแล้วส่งต่อไปยัง Google Apps Script เพื่อบันทึกลงชีต
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const { APPS_SCRIPT_URL, APPS_SCRIPT_SECRET, FORM_PIN } = process.env;
  if (!APPS_SCRIPT_URL || !APPS_SCRIPT_SECRET) {
    return res.status(500).json({ ok: false, error: 'ยังไม่ได้ตั้งค่า APPS_SCRIPT_URL / APPS_SCRIPT_SECRET บน Vercel' });
  }

  const b = req.body || {};
  if (FORM_PIN && String(b.pin || '') !== FORM_PIN) {
    return res.status(401).json({ ok: false, error: 'รหัส PIN ไม่ถูกต้อง' });
  }

  const item = String(b.item || '').trim();
  const type = String(b.type || '').trim();
  const amount = Number(String(b.amount || '').replace(/,/g, ''));
  const detail = String(b.detail || '').trim();
  const datetime = String(b.datetime || '').trim();

  if (!item || item.length > 300) return res.status(400).json({ ok: false, error: 'กรุณาระบุรายการ (ไม่เกิน 300 ตัวอักษร)' });
  if (!['รายรับ', 'รายจ่าย'].includes(type)) return res.status(400).json({ ok: false, error: 'ประเภทไม่ถูกต้อง' });
  if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ ok: false, error: 'จำนวนเงินไม่ถูกต้อง' });
  if (detail.length > 5000) return res.status(400).json({ ok: false, error: 'รายละเอียดยาวเกินไป' });
  if (datetime && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(datetime)) {
    return res.status(400).json({ ok: false, error: 'วันที่-เวลาไม่ถูกต้อง' });
  }

  let file = null;
  if (b.file && b.file.data) {
    file = {
      name: String(b.file.name || 'attachment').slice(0, 200),
      mimeType: String(b.file.mimeType || 'application/octet-stream'),
      data: String(b.file.data),
    };
  }

  try {
    const r = await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: APPS_SCRIPT_SECRET, item, type, amount, detail, datetime, file }),
      redirect: 'follow',
    });
    const text = await r.text();
    let data;
    try { data = JSON.parse(text); } catch {
      return res.status(502).json({ ok: false, error: 'Apps Script ตอบกลับไม่ถูกต้อง (ตรวจสอบการ Deploy ว่า Who has access = Anyone)' });
    }
    return res.status(data.ok ? 200 : 400).json(data);
  } catch (err) {
    return res.status(502).json({ ok: false, error: 'เชื่อมต่อ Apps Script ไม่ได้: ' + err.message });
  }
}
