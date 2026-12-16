// GET /api/config — บอกหน้าเว็บว่าต้องใส่ PIN หรือไม่
export default function handler(req, res) {
  res.status(200).json({ pinRequired: Boolean(process.env.FORM_PIN) });
}
