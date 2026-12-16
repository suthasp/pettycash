/**
 * Google Apps Script สำหรับรับข้อมูลจากเว็บฟอร์ม Petty Cash แล้วบันทึกลง Google Sheet
 *
 * วิธีติดตั้ง (ดู README.md ประกอบ):
 * 1. เปิด Google Sheet ต้นฉบับ > ส่วนขยาย (Extensions) > Apps Script
 * 2. วางโค้ดนี้ทั้งหมดแทนที่ไฟล์ Code.gs
 * 3. Project Settings > Script properties เพิ่ม:
 *      SECRET     = รหัสลับ (ตั้งให้ตรงกับ APPS_SCRIPT_SECRET บน Vercel)
 *      FOLDER_ID  = ID ของโฟลเดอร์ Google Drive ที่จะเก็บไฟล์แนบ (ไม่ใส่ก็ได้ จะเก็บที่ My Drive)
 *      SHEET_NAME = ชื่อแท็บชีต (ไม่ใส่ก็ได้ จะใช้แท็บแรก)
 * 4. Deploy > New deployment > Web app
 *      Execute as: Me   |   Who has access: Anyone
 * 5. คัดลอก Web app URL ไปใส่ใน APPS_SCRIPT_URL บน Vercel
 */

const TZ = 'Asia/Bangkok';
const TYPES = ['รายรับ', 'รายจ่าย'];

function doPost(e) {
  try {
    const props = PropertiesService.getScriptProperties();
    const body = JSON.parse(e.postData.contents);

    const secret = props.getProperty('SECRET');
    if (!secret || body.secret !== secret) {
      return json_({ ok: false, error: 'unauthorized' });
    }

    const item = String(body.item || '').trim();
    const type = String(body.type || '').trim();
    const amount = Number(body.amount);
    const detail = String(body.detail || '').trim();

    if (!item) return json_({ ok: false, error: 'กรุณาระบุรายการ' });
    if (TYPES.indexOf(type) === -1) return json_({ ok: false, error: 'ประเภทไม่ถูกต้อง' });
    if (!isFinite(amount) || amount <= 0) return json_({ ok: false, error: 'จำนวนเงินไม่ถูกต้อง' });

    let when = new Date();
    if (body.datetime) {
      when = Utilities.parseDate(String(body.datetime), TZ, "yyyy-MM-dd'T'HH:mm");
    }

    let fileUrl = '';
    if (body.file && body.file.data) {
      const bytes = Utilities.base64Decode(body.file.data);
      const blob = Utilities.newBlob(bytes, body.file.mimeType || 'application/octet-stream',
        body.file.name || ('attachment-' + Date.now()));
      const folderId = props.getProperty('FOLDER_ID');
      const folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.getRootFolder();
      fileUrl = folder.createFile(blob).getUrl();
    }

    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const name = props.getProperty('SHEET_NAME');
      const sheet = name ? ss.getSheetByName(name) : ss.getSheets()[0];
      sheet.appendRow([when, item, type, amount, detail, fileUrl]);
      const row = sheet.getLastRow();
      sheet.getRange(row, 1).setNumberFormat('yyyy-mm-dd h:mm');
      sheet.getRange(row, 4).setNumberFormat('#,##0.00');
    } finally {
      lock.releaseLock();
    }

    return json_({ ok: true, fileUrl: fileUrl });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function doGet() {
  return json_({ ok: true, service: 'pettycash' });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
