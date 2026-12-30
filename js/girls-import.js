// ============================================================
// ייבוא בנות — UI ייעודי (Stage 1: בסיס + הורדת תבנית)
// ============================================================
function renderGirlsImport() {
  const body = document.getElementById('custom_tab_body');
  if (!body) return;
  body.innerHTML = `
    <div class="form-section" style="padding: 18px 22px;">
      <h3 style="margin: 0 0 6px 0; color: var(--deep);">ייבוא בנות מאקסל</h3>
      <p style="color: var(--muted); margin: 0 0 18px 0; font-size: 14px; line-height: 1.6;">
        מאפשר עדכון מרוכז של רשימת הבנות מקובץ Excel — הוספת בנות חדשות, עדכון פרטים, וארכוב בנות שכבר לא ברשימה.
        הפעולה לא הרסנית: כל שלב כולל אישור עם תצוגה מקדימה.
      </p>

      <!-- שלב 1 — הורדת המצב הנוכחי -->
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:14px 18px; margin-bottom:14px;">
        <div style="display:flex; align-items:center; gap:14px;">
          <div style="background:#0ea5e9; color:white; width:32px; height:32px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:700; flex-shrink:0;">1</div>
          <div style="flex:1;">
            <div style="font-weight:600; color:var(--deep); margin-bottom:2px;">הורד את הרשימה הנוכחית</div>
            <div style="color:var(--muted); font-size:13px;">קובץ Excel עם כל הבנות הפעילות והפרטים שלהן. ערוך את הקובץ כפי שהוא — אל תשנה את שמות העמודות.</div>
          </div>
          <button class="save-btn" onclick="downloadGirlsImportTemplate()" style="white-space:nowrap;">📥 הורד</button>
        </div>
      </div>

      <!-- שלב 2 — עריכה -->
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:14px 18px; margin-bottom:14px;">
        <div style="display:flex; align-items:flex-start; gap:14px;">
          <div style="background:#0ea5e9; color:white; width:32px; height:32px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:700; flex-shrink:0;">2</div>
          <div style="flex:1;">
            <div style="font-weight:600; color:var(--deep); margin-bottom:6px;">ערוך את הקובץ באקסל</div>
            <div style="color:var(--muted); font-size:13px; line-height: 1.7;">
              • <b>לעדכן פרטים של בת קיימת:</b> פשוט שנה את התא הרלוונטי.<br>
              • <b>להוסיף בת חדשה:</b> הוסף שורה בסוף. <b>ת.ז., שם פרטי, שם משפחה</b> חובה.<br>
              • <b>להסיר בת:</b> מחק את כל השורה שלה. הבת לא תימחק מה־DB — היא תועבר לארכיון.<br>
              • שיוך = חסידי/ליטאי/ספרדי בלבד. שם בית ספר חייב להיות זהה לקיים במערכת.
            </div>
          </div>
        </div>
      </div>

      <!-- שלב 3 — העלאה -->
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:14px 18px;">
        <div style="display:flex; align-items:center; gap:14px;">
          <div style="background:#0ea5e9; color:white; width:32px; height:32px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:700; flex-shrink:0;">3</div>
          <div style="flex:1;">
            <div style="font-weight:600; color:var(--deep); margin-bottom:2px;">העלה את הקובץ המלא</div>
            <div style="color:var(--muted); font-size:13px;">לאחר העלאה — תקבל ולידציה ותצוגה מקדימה של השינויים. הפעולה תתבצע רק אחרי אישור סופי.</div>
          </div>
          <button class="save-btn" onclick="triggerGirlsImport()" style="white-space:nowrap;">📤 העלה קובץ</button>
        </div>
      </div>

      <div id="girls_import_results" style="margin-top:18px;"></div>
    </div>
  `;
}

async function downloadGirlsImportTemplate() {
  toast('טוען רשימת בנות...');
  // שליפת כל הבנות הפעילות + בתי הספר (עם pagination לעקיפת מגבלת 1000 ב־Supabase)
  let girls, schoolsRes;
  try {
    [girls, schoolsRes] = await Promise.all([
      _fetchAllPaged(() => sb.from('girls')
        .select('national_id, first_name, family_name, sector, community, source_school_id, address_street, address_number, mother_name, mother_national_id, mother_phone, father_name, father_national_id, father_phone, email, notes')
        .eq('is_archived', false)
        .eq('season_id', CURRENT_SEASON_ID)
        .order('family_name', { ascending: true })
        .order('first_name', { ascending: true })),
      sb.from('source_schools').select('id, name').eq('season_id', CURRENT_SEASON_ID)
    ]);
  } catch (err) {
    toast('שגיאה בטעינה: ' + (err.message || err), 'warn');
    return;
  }
  if (schoolsRes.error) { toast('שגיאה בטעינת מוסדות: ' + schoolsRes.error.message, 'warn'); return; }

  const schoolById = Object.fromEntries((schoolsRes.data || []).map(s => [s.id, s.name]));

  const headers = GIRLS_IMPORT_COLS.map(c => c.header);
  const rows = girls.map(g => ({
    'ת.ז.':         g.national_id || '',
    'שם פרטי':      g.first_name || '',
    'שם משפחה':     g.family_name || '',
    'שיוך':         g.sector || '',
    'קהילה':        g.community || '',
    'בית ספר מקור': schoolById[g.source_school_id] || '',
    'רחוב':         g.address_street || '',
    'מספר בית':     g.address_number || '',
    'שם אם':        g.mother_name || '',
    'ת.ז. אם':      g.mother_national_id || '',
    'טלפון אם':     g.mother_phone || '',
    'שם אב':        g.father_name || '',
    'ת.ז. אב':      g.father_national_id || '',
    'טלפון אב':     g.father_phone || '',
    'מייל':         g.email || '',
    'הערות':        g.notes || '',
  }));

  // אם אין בנות בכלל — תן שורת דוגמה כדי שלא יקבל קובץ ריק לגמרי
  if (rows.length === 0) {
    rows.push({
      'ת.ז.': '123456782', 'שם פרטי': 'דוגמה', 'שם משפחה': 'כהן',
      'שיוך': 'חסידי', 'קהילה': 'באיאן', 'בית ספר מקור': 'נאות רחל',
      'רחוב': 'רחוב הרב', 'מספר בית': '5',
      'שם אם': 'שרה', 'ת.ז. אם': '', 'טלפון אם': '050-1234567',
      'שם אב': 'יוסף', 'ת.ז. אב': '', 'טלפון אב': '050-9876543',
      'מייל': 'parents@example.com', 'הערות': 'מחק את שורת הדוגמה לפני העלאה'
    });
  }

  const ws = XLSX.utils.json_to_sheet(rows, { header: headers });
  ws['!views'] = [{ RTL: true }];
  // רוחב עמודות מותאם לתוכן
  ws['!cols'] = headers.map((h, idx) => {
    let maxLen = h.length;
    rows.forEach(r => {
      const v = String(r[h] ?? '');
      if (v.length > maxLen) maxLen = v.length;
    });
    return { wch: Math.min(Math.max(maxLen + 4, 12), 50) };
  });
  // קיבוע שורת הכותרת
  ws['!freeze'] = { xSplit: 0, ySplit: 1 };

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, 'בנות');
  const ts = _localDateStr();
  XLSX.writeFile(wb, `רשימת_בנות_${ts}.xlsx`, { bookType: 'xlsx', cellStyles: true });

  toast(`הורד ✓ — ${girls.length} בנות בקובץ`);
}

// state של תהליך ייבוא בנות — נשמר בזיכרון בלבד (לא DB)
let GIRLS_IMPORT_STATE = null;

// עוקף את מגבלת 1000 השורות של Supabase ע"י pagination ב־range
// queryBuilder = פונקציה שמקבלת את הצופה־ר־PostgrestBuilder ומחזירה אותו עם פילטרים/סדר
async function _fetchAllPaged(queryBuilder) {
  const PAGE = 1000;
  let all = [];
  let offset = 0;
  while (true) {
    const q = queryBuilder().order('id', { ascending: true }).range(offset, offset + PAGE - 1);
    const { data, error } = await q;
    if (error) throw error;
    if (!data || !data.length) break;
    all = all.concat(data);
    if (data.length < PAGE) break;
    offset += PAGE;
  }
  return all;
}

// בדיקת ספרת ביקורת של ת.ז. ישראלית (אלגוריתם רשמי)
function _validateIsraeliId(id) {
  if (id == null) return false;
  let s = String(id).trim();
  if (!/^\d+$/.test(s)) return false;
  if (s.length < 5 || s.length > 9) return false;
  // ריפוד באפסים מובילים ל־9 ספרות
  s = s.padStart(9, '0');
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let d = parseInt(s[i], 10);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

function _validateEmailFormat(em) {
  if (!em) return true;  // ריק = מותר
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(em).trim());
}

// טריגר: בחירת קובץ → קריאה → ולידציה → תצוגה
async function triggerGirlsImport() {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.xlsx,.xls';
  inp.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      toast('קורא קובץ...');
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      // raw[0] = headers, raw[1..] = data
      await _processImportFile(raw, file.name);
    } catch (err) {
      console.error(err);
      toast('שגיאה בקריאת הקובץ: ' + err.message, 'warn');
    }
  };
  inp.click();
}

async function _processImportFile(rawRows, filename) {
  if (!rawRows || rawRows.length < 2) {
    toast('הקובץ ריק או לא תקין', 'warn');
    return;
  }

  // התאמת עמודות לפי כותרות (case+space tolerant)
  const norm = (s) => _cleanText(String(s || ''));
  const fileHeaders = (rawRows[0] || []).map(norm);
  const headerToColIdx = {};
  fileHeaders.forEach((h, i) => { if (h) headerToColIdx[h] = i; });

  // בדיקת עמודות נדרשות
  const missingHeaders = [];
  for (const col of GIRLS_IMPORT_COLS) {
    if (!(col.header in headerToColIdx)) missingHeaders.push(col.header);
  }
  if (missingHeaders.length) {
    toast(`חסרות עמודות: ${missingHeaders.join(', ')}`, 'warn');
    return;
  }

  // שליפת lookups לולידציה
  toast('טוען נתוני ולידציה...');
  const [affRes, schoolsRes] = await Promise.all([
    sb.from('list_affiliations').select('value').eq('is_active', true),
    sb.from('source_schools').select('id, name').eq('season_id', CURRENT_SEASON_ID)
  ]);
  if (affRes.error || schoolsRes.error) {
    toast('שגיאה בטעינת נתוני ולידציה', 'warn');
    return;
  }
  const validAffiliations = new Set((affRes.data || []).map(r => norm(r.value)));
  const schoolByName = {};
  (schoolsRes.data || []).forEach(s => { schoolByName[norm(s.name)] = s.id; });

  // parse + validate שורה־אחר־שורה
  const parsedRows = [];
  const errors = [];   // {row, msg}  — חוסמים
  const warnings = []; // {row, msg}  — לא חוסמים
  const seenIds = new Set();

  for (let ri = 1; ri < rawRows.length; ri++) {
    const r = rawRows[ri];
    if (!r || !r.some(c => norm(c))) continue;  // שורה ריקה לחלוטין

    const xlsxRowNum = ri + 1;  // אקסל מתחיל מ־1, ועם הכותרת
    const row = { _xlsxRow: xlsxRowNum };
    for (const col of GIRLS_IMPORT_COLS) {
      const v = norm(r[headerToColIdx[col.header]]);
      row[col.dbField] = col.validate === 'phone' ? _normPhone(v) : v;
    }

    // 1. שדות חובה
    if (!row.national_id) { errors.push({ row: xlsxRowNum, msg: 'ת.ז. חסרה' }); continue; }
    if (!row.first_name)  { errors.push({ row: xlsxRowNum, msg: 'שם פרטי חסר' }); }
    if (!row.family_name) { errors.push({ row: xlsxRowNum, msg: 'שם משפחה חסר' }); }

    // 2. ת.ז. — נירמול + ספרת ביקורת
    // ת.ז. שמתחילה ב־15 = מספר תושב/דרכון, לא לבדוק כלל
    // ת.ז. רגילה: ספרת ביקורת = אזהרה (לא חוסם) כדי לאפשר בעלי דרכון אחרים
    const nidRaw = row.national_id;
    const isResidentNumber = /^15/.test(nidRaw);
    if (!isResidentNumber) {
      if (!_validateIsraeliId(nidRaw)) {
        warnings.push({ row: xlsxRowNum, msg: `ת.ז. לא תקינה (ייתכן מספר דרכון): ${nidRaw}` });
      } else {
        // נירמול: ריפוד באפסים מובילים אם 8 ספרות
        const padded = nidRaw.padStart(9, '0');
        if (padded !== nidRaw) {
          warnings.push({ row: xlsxRowNum, msg: `ת.ז. רופדה ב־0 בהתחלה: ${nidRaw} → ${padded}` });
        }
        row.national_id = padded;
      }
    }

    // 3. כפילות ת.ז. בתוך הקובץ
    if (row.national_id && seenIds.has(row.national_id)) {
      errors.push({ row: xlsxRowNum, msg: `ת.ז. כפולה בקובץ: ${row.national_id}` });
    } else if (row.national_id) {
      seenIds.add(row.national_id);
    }

    // 4. שיוך
    if (row.sector && !validAffiliations.has(row.sector)) {
      errors.push({ row: xlsxRowNum, msg: `שיוך לא חוקי: "${row.sector}" (חייב להיות אחד מ: ${[...validAffiliations].join(', ')})` });
    }

    // 5. בית ספר
    if (row.source_school_id) {
      // הערך כרגע הוא שם — נמיר ל־ID
      const schoolName = row.source_school_id;
      const id = schoolByName[norm(schoolName)];
      if (!id) {
        errors.push({ row: xlsxRowNum, msg: `בית ספר לא נמצא: "${schoolName}". יש ליצור אותו ידנית קודם.` });
        row.source_school_id = null;
      } else {
        row.source_school_id = id;
      }
    } else {
      row.source_school_id = null;
    }

    // 6. מייל
    if (row.email && !_validateEmailFormat(row.email)) {
      warnings.push({ row: xlsxRowNum, msg: `פורמט מייל חשוד: ${row.email}` });
    }
    // gnail.com → gmail.com אזהרה אוטומטית
    if (row.email && /@gnail\.com$/i.test(row.email)) {
      warnings.push({ row: xlsxRowNum, msg: `מייל "${row.email}" — נראה כטעות הקלדה (gnail.com), יתוקן ל־gmail.com` });
      row.email = row.email.replace(/@gnail\.com$/i, '@gmail.com');
    }

    parsedRows.push(row);
  }

  GIRLS_IMPORT_STATE = { filename, parsedRows, errors, warnings };
  _renderImportValidation();
}

function _renderImportValidation() {
  const s = GIRLS_IMPORT_STATE;
  const box = document.getElementById('girls_import_results');
  if (!box) return;

  const hasErrors = s.errors.length > 0;
  const hasWarnings = s.warnings.length > 0;

  const errorsHtml = s.errors.length ? `
    <div style="background:#fef2f2; border:1px solid #fca5a5; border-radius:8px; padding:10px 14px; margin-top:10px;">
      <div style="font-weight:700; color:#b91c1c; margin-bottom:6px;">🛑 שגיאות (${s.errors.length}) — חייבות תיקון לפני המשך:</div>
      <div style="max-height:220px; overflow-y:auto; font-size:13px; line-height:1.7;">
        ${s.errors.map(e => `<div><b>שורה ${e.row}:</b> ${_esc(e.msg)}</div>`).join('')}
      </div>
    </div>` : '';

  const warningsHtml = s.warnings.length ? `
    <div style="background:#fffbeb; border:1px solid #fcd34d; border-radius:8px; padding:10px 14px; margin-top:10px;">
      <div style="font-weight:700; color:#92400e; margin-bottom:6px;">⚠ אזהרות (${s.warnings.length}) — תוכל להמשיך, אך מומלץ לבדוק:</div>
      <div style="max-height:180px; overflow-y:auto; font-size:13px; line-height:1.7;">
        ${s.warnings.map(w => `<div><b>שורה ${w.row}:</b> ${_esc(w.msg)}</div>`).join('')}
      </div>
    </div>` : '';

  const okHtml = (!hasErrors && !hasWarnings) ? `
    <div style="background:#f0fdf4; border:1px solid #86efac; border-radius:8px; padding:10px 14px; margin-top:10px; color:#166534; font-weight:600;">
      ✓ הקובץ עבר ולידציה — כל ${s.parsedRows.length} השורות תקינות
    </div>` : '';

  const continueBtn = !hasErrors ? `
    <button class="save-btn" onclick="_proceedToDiff()" style="margin-top:14px;">המשך → ניתוח שינויים (שלב 3)</button>
  ` : `
    <div style="margin-top:14px; color:var(--muted); font-size:13px;">
      תקן את השגיאות בקובץ ה־Excel והעלה אותו שוב. אזהרות אינן חוסמות — רק שגיאות.
    </div>
  `;

  box.innerHTML = `
    <div style="border-top:2px solid #e2e8f0; padding-top:16px;">
      <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
        <h4 style="margin:0; color:var(--deep);">📋 תוצאות ולידציה</h4>
        <span style="color:var(--muted); font-size:13px;">קובץ: ${_esc(s.filename)}</span>
        <span style="background:#e0f2fe; color:#075985; padding:2px 10px; border-radius:999px; font-size:12px; font-weight:600;">${s.parsedRows.length} שורות נקראו</span>
        ${s.errors.length ? `<span style="background:#fee2e2; color:#b91c1c; padding:2px 10px; border-radius:999px; font-size:12px; font-weight:600;">${s.errors.length} שגיאות</span>` : ''}
        ${s.warnings.length ? `<span style="background:#fef3c7; color:#92400e; padding:2px 10px; border-radius:999px; font-size:12px; font-weight:600;">${s.warnings.length} אזהרות</span>` : ''}
      </div>
      ${okHtml}
      ${errorsHtml}
      ${warningsHtml}
      ${continueBtn}
    </div>
  `;
}

// ============================================================
// שלב 3: ניתוח שינויים + תצוגה מקדימה
// ============================================================

// שדות שמשווים בין הקובץ ל־DB. national_id הוא מפתח — לא משוואים.
const GIRLS_DIFF_FIELDS = [
  { db: 'first_name',         label: 'שם פרטי' },
  { db: 'family_name',        label: 'שם משפחה' },
  { db: 'sector',             label: 'שיוך' },
  { db: 'community',          label: 'קהילה' },
  { db: 'source_school_id',   label: 'בית ספר מקור', isSchool: true },
  { db: 'address_street',     label: 'רחוב' },
  { db: 'address_number',     label: 'מספר בית' },
  { db: 'mother_name',        label: 'שם אם' },
  { db: 'mother_national_id', label: 'ת.ז. אם' },
  { db: 'mother_phone',       label: 'טלפון אם' },
  { db: 'father_name',        label: 'שם אב' },
  { db: 'father_national_id', label: 'ת.ז. אב' },
  { db: 'father_phone',       label: 'טלפון אב' },
  { db: 'email',              label: 'מייל' },
  { db: 'notes',              label: 'הערות' },
];

function _normEq(a, b) {
  // נירמול אגרסיבי: רצף רווחים/שורות חדשות → רווח יחיד, trim
  // כדי להתעלם מהבדלי Excel (newlines בתאים נהפכים לרווח בייצוא/ייבוא)
  const norm = (v) => (v == null ? '' : String(v)).replace(/\s+/g, ' ').trim();
  return norm(a) === norm(b);
}

async function _proceedToDiff() {
  const s = GIRLS_IMPORT_STATE;
  if (!s || s.errors.length) { toast('יש שגיאות לתיקון לפני המשך', 'warn'); return; }

  toast('טוען נתוני DB להשוואה...');
  let dbGirls, archivedGirls, schoolsRes;
  try {
    [dbGirls, archivedGirls, schoolsRes] = await Promise.all([
      _fetchAllPaged(() => sb.from('girls').select('*').eq('is_archived', false).eq('season_id', CURRENT_SEASON_ID).order('id')),
      _fetchAllPaged(() => sb.from('girls').select('*').eq('is_archived', true).eq('season_id', CURRENT_SEASON_ID).order('id')),
      sb.from('source_schools').select('id, name').eq('season_id', CURRENT_SEASON_ID)
    ]);
  } catch (err) {
    toast('שגיאה בטעינה: ' + (err.message || err), 'warn');
    return;
  }
  const dbByNid = Object.fromEntries(dbGirls.map(g => [g.national_id, g]));
  const archivedByNid = Object.fromEntries((archivedGirls || []).map(g => [g.national_id, g]));
  const restoreRows = [];   // בארכיון עם אותה ת.ז. — חוזרות מהארכיון (ת.ז. ייחודית לעונה, אי אפשר "חדשה")
  const schoolNameById = Object.fromEntries((schoolsRes.data || []).map(s => [s.id, s.name]));

  // 1. חדשות: בקובץ ולא ב־DB
  // 2. עודכנו: בשניהם + יש הבדל בשדה אחד או יותר
  // 3. לארכיון: ב־DB ולא בקובץ
  const newRows = [];
  const changedRows = [];
  const conflictRows = [];  // ת.ז זהה אבל שם שונה — המשתמש חייב להחליט
  const xlsxNids = new Set();

  for (const fileRow of s.parsedRows) {
    xlsxNids.add(fileRow.national_id);
    const dbRow = dbByNid[fileRow.national_id];
    if (!dbRow) {
      const arch = archivedByNid[fileRow.national_id];
      if (arch) restoreRows.push({ dbRow: arch, fileRow, _selected: true });
      else newRows.push({ fileRow, _selected: true });
      continue;
    }
    // השוואה
    const diffs = [];
    for (const f of GIRLS_DIFF_FIELDS) {
      const oldVal = dbRow[f.db];
      const newVal = fileRow[f.db];
      // עבור בית ספר — משווים שמות, לא IDs (בגלל כפילויות שמות ב־source_schools)
      if (f.isSchool) {
        const oldName = schoolNameById[oldVal] || '';
        const newName = schoolNameById[newVal] || '';
        if (_normEq(oldName, newName)) continue;
        diffs.push({
          field: f.db, label: f.label, isSchool: true,
          oldVal, newVal,
          oldDisplay: oldName || '—',
          newDisplay: newName || '—',
        });
        continue;
      }
      if (!_normEq(oldVal, newVal)) {
        diffs.push({
          field: f.db, label: f.label,
          oldVal, newVal,
          oldDisplay: oldVal || '—',
          newDisplay: newVal || '—',
        });
      }
    }
    // ת.ז זהה + שם פרטי/משפחה שונה → אולי לא אותה בת. לא מעדכנים בלי החלטה מפורשת.
    const nameMismatch = !_normEq(dbRow.first_name, fileRow.first_name) || !_normEq(dbRow.family_name, fileRow.family_name);
    if (nameMismatch) {
      conflictRows.push({ dbRow, fileRow, diffs, decision: null });
    } else if (diffs.length) {
      changedRows.push({ dbRow, fileRow, diffs, _selected: true });
    }
  }

  const archiveRows = dbGirls
    .filter(g => !xlsxNids.has(g.national_id))
    .map(g => ({ dbRow: g, _selected: true }));

  s.diff = { newRows, changedRows, conflictRows, archiveRows, restoreRows, dbTotal: dbGirls.length };
  _renderImportDiff();
}

function _renderImportDiff() {
  const s = GIRLS_IMPORT_STATE;
  const d = s.diff;
  const box = document.getElementById('girls_import_results');

  // אזהרות סף
  const archivePct = d.dbTotal ? (d.archiveRows.length / d.dbTotal * 100) : 0;
  const changePct  = d.dbTotal ? (d.changedRows.length / d.dbTotal * 100) : 0;
  const thresholdWarnings = [];
  if (archivePct > 2) {
    thresholdWarnings.push(`<b>${d.archiveRows.length}</b> בנות יועברו לארכיון — <b>${archivePct.toFixed(1)}%</b> מהבנות הפעילות. ייתכן שזה קובץ ישן בטעות?`);
  }
  if (changePct > 5) {
    thresholdWarnings.push(`<b>${d.changedRows.length}</b> בנות יעודכנו — <b>${changePct.toFixed(1)}%</b> מהבנות הפעילות. שיעור גבוה במיוחד — בדוק לפני שמאשרים.`);
  }
  const thresholdHtml = thresholdWarnings.length ? `
    <div style="background:#fef2f2; border:2px solid #f87171; border-radius:8px; padding:12px 16px; margin-bottom:14px;">
      <div style="font-weight:800; color:#b91c1c; margin-bottom:6px;">⚠ אזהרה: שיעור שינויים חריג</div>
      ${thresholdWarnings.map(w => `<div style="font-size:13px; line-height:1.7;">${w}</div>`).join('')}
    </div>` : '';

  const conflictHtml = _conflictSectionHtml(d.conflictRows || []);
  const newHtml = _sectionHtml('new', '➕ בנות חדשות', d.newRows, _renderNewRow);
  const changedHtml = _sectionHtml('changed', '✎ עודכנו', d.changedRows, _renderChangedRow);
  const archiveHtml = _sectionHtml('archive', '📦 לארכיון', d.archiveRows, _renderArchiveRow);
  const restoreHtml = (d.restoreRows && d.restoreRows.length) ? _sectionHtml('restore', '♻ חזרה מהארכיון (ת.ז. שכבר קיימת בארכיון העונה)', d.restoreRows, _renderArchiveRow) : '';

  box.innerHTML = `
    <div style="border-top:2px solid #e2e8f0; padding-top:16px;">
      <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:14px;">
        <h4 style="margin:0; color:var(--deep);">🔍 שלב 3 — סקירה לאישור</h4>
        <span style="color:var(--muted); font-size:13px;">קובץ: ${_esc(s.filename)}</span>
        <span style="background:#dcfce7; color:#166534; padding:2px 10px; border-radius:999px; font-size:12px; font-weight:600;">➕ ${d.newRows.length} חדשות</span>
        <span style="background:#fef3c7; color:#92400e; padding:2px 10px; border-radius:999px; font-size:12px; font-weight:600;">✎ ${d.changedRows.length} עודכנו</span>
        <span style="background:#fee2e2; color:#b91c1c; padding:2px 10px; border-radius:999px; font-size:12px; font-weight:600;">📦 ${d.archiveRows.length} לארכיון</span>
        ${(d.restoreRows && d.restoreRows.length) ? `<span style="background:#e0f2fe; color:#0c4a6e; padding:2px 10px; border-radius:999px; font-size:12px; font-weight:600;">♻ ${d.restoreRows.length} מהארכיון</span>` : ''}
        ${(d.conflictRows || []).length ? `<span style="background:#fef08a; color:#713f12; padding:2px 10px; border-radius:999px; font-size:12px; font-weight:700;">⚠️ ${d.conflictRows.length} לבירור</span>` : ''}
      </div>
      ${thresholdHtml}
      ${conflictHtml}
      ${newHtml}
      ${changedHtml}
      ${archiveHtml}
      <div style="display:flex; gap:10px; align-items:center; margin-top:18px; padding-top:14px; border-top:1px solid #e2e8f0;">
        <button class="save-btn" onclick="_executeImport()" style="background:linear-gradient(135deg,#16a34a,#15803d);">✓ אשר וביצע</button>
        <button class="mini-btn" onclick="_cancelImport()" style="padding:8px 16px;">ביטול</button>
        <span id="diff_summary" style="margin-right:auto; color:var(--muted); font-size:13px;"></span>
      </div>
    </div>
  `;
  _updateDiffSummary();
}

function _sectionHtml(key, title, rows, renderFn) {
  if (!rows.length) {
    return `<div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px 14px; margin-bottom:10px; color:var(--muted); font-size:13px;">
      <b>${title}:</b> אין שורות
    </div>`;
  }
  return `
    <div style="background:#fff; border:1px solid #e2e8f0; border-radius:8px; padding:10px 14px; margin-bottom:10px;">
      <div style="display:flex; align-items:center; gap:10px; margin-bottom:8px;">
        <b style="color:var(--deep);">${title}</b>
        <span style="color:var(--muted); font-size:12px;">${rows.length} שורות</span>
        <button class="mini-btn" onclick="_toggleAllImport('${key}', true)" style="margin-right:auto;">✓ סמן הכל</button>
        <button class="mini-btn" onclick="_toggleAllImport('${key}', false)">✗ נקה הכל</button>
      </div>
      <div style="max-height:300px; overflow-y:auto; font-size:13px;">
        ${rows.map((r, i) => renderFn(r, i, key)).join('')}
      </div>
    </div>
  `;
}

// ---- ת.ז זהה, שם שונה — "האם זו אותה בת?" ----
const CONFLICT_CHOICES = [
  { v: 'file', label: 'אותה בת — השם בקובץ נכון', hint: 'מעדכן את השם ואת שאר השינויים' },
  { v: 'db',   label: 'אותה בת — השם במערכת נכון', hint: 'משאיר את השם, מעדכן רק את שאר השינויים' },
  { v: 'skip', label: 'לא אותה בת — דלג', hint: 'לא משנה כלום בבת הזו' },
];
function _conflictSectionHtml(rows) {
  if (!rows.length) return '';
  const open = rows.filter(r => !r.decision).length;
  return `
    <div style="background:#fefce8; border:2px solid #facc15; border-radius:8px; padding:10px 14px; margin-bottom:10px;">
      <div style="font-weight:800; color:#713f12; margin-bottom:4px;">⚠️ ת.ז זהה, שם שונה — האם זו אותה בת? (${rows.length})</div>
      <div style="font-size:12px; color:#854d0e; margin-bottom:8px;">לכל שורה צריך לבחור מה לעשות. אי אפשר לבצע את הייבוא לפני שכל השורות הוכרעו.${open ? ` <b>נשארו ${open} לבחירה.</b>` : ' ✓ הכל הוכרע.'}</div>
      <div style="max-height:360px; overflow-y:auto; font-size:13px;">
        ${rows.map((r, i) => _renderConflictRow(r, i)).join('')}
      </div>
    </div>`;
}
function _renderConflictRow(r, i) {
  const g = r.dbRow, f = r.fileRow;
  const otherDiffs = r.diffs.filter(d => d.field !== 'first_name' && d.field !== 'family_name');
  const otherHtml = otherDiffs.length
    ? `<div style="font-size:12px; color:var(--muted); margin-top:3px;">שינויים נוספים: ${otherDiffs.map(d => `${_esc(d.label)}: ${_esc(String(d.oldDisplay))} → ${_esc(String(d.newDisplay))}`).join(' · ')}</div>`
    : '';
  return `<div style="border-bottom:1px solid #fde68a; padding:8px 4px; ${r.decision ? '' : 'background:#fffbeb;'}">
    <div><span style="color:var(--muted); font-size:12px;">ת.ז. ${_esc(g.national_id)}</span>
      · במערכת: <b>${_esc(g.first_name || '')} ${_esc(g.family_name || '')}</b>
      · בקובץ: <b style="color:#b45309;">${_esc(f.first_name || '')} ${_esc(f.family_name || '')}</b></div>
    ${otherHtml}
    <div style="display:flex; gap:14px; flex-wrap:wrap; margin-top:5px;">
      ${CONFLICT_CHOICES.map(c => `<label style="cursor:pointer; font-size:12px;" title="${_esc(c.hint)}">
        <input type="radio" name="conf_${i}" value="${c.v}" ${r.decision === c.v ? 'checked' : ''} onchange="_setConflictDecision(${i}, this.value)"> ${_esc(c.label)}
      </label>`).join('')}
    </div>
  </div>`;
}
function _setConflictDecision(i, v) {
  const rows = GIRLS_IMPORT_STATE.diff.conflictRows || [];
  if (rows[i]) rows[i].decision = v;
  _renderImportDiff();
}

function _renderNewRow(r, i, key) {
  const f = r.fileRow;
  return `<label style="display:flex; gap:10px; padding:5px 6px; border-bottom:1px solid #f1f5f9; cursor:pointer; align-items:center;">
    <input type="checkbox" ${r._selected ? 'checked' : ''} onchange="_toggleImportRow('${key}', ${i}, this.checked)" style="width:16px; height:16px;">
    <span style="flex:1;"><b>${_esc(f.first_name || '')} ${_esc(f.family_name || '')}</b>
      <span style="color:var(--muted); font-size:12px;"> · ת.ז. ${_esc(f.national_id)} · ${_esc(f.sector || '—')} · ${_esc(f.community || '—')}</span>
    </span>
  </label>`;
}

function _renderChangedRow(r, i, key) {
  const g = r.dbRow;
  const diffsHtml = r.diffs.map(d => `
    <div style="font-size:12px; padding:2px 4px;">
      <b>${d.label}:</b>
      <span style="color:#ef4444; text-decoration:line-through;">${_esc(String(d.oldDisplay))}</span>
      &nbsp;→&nbsp;
      <span style="color:#16a34a; font-weight:600;">${_esc(String(d.newDisplay))}</span>
    </div>`).join('');
  return `<div style="border-bottom:1px solid #f1f5f9; padding:6px;">
    <label style="display:flex; gap:10px; cursor:pointer; align-items:center;">
      <input type="checkbox" ${r._selected ? 'checked' : ''} onchange="_toggleImportRow('${key}', ${i}, this.checked)" style="width:16px; height:16px;">
      <span style="flex:1;"><b>${_esc(g.first_name || '')} ${_esc(g.family_name || '')}</b>
        <span style="color:var(--muted); font-size:12px;"> · ת.ז. ${_esc(g.national_id)} · ${r.diffs.length} שינוי${r.diffs.length === 1 ? '' : 'ים'}</span>
      </span>
    </label>
    <div style="margin-right:26px; margin-top:4px; padding:4px 8px; background:#f8fafc; border-radius:4px;">${diffsHtml}</div>
  </div>`;
}

function _renderArchiveRow(r, i, key) {
  const g = r.dbRow;
  return `<label style="display:flex; gap:10px; padding:5px 6px; border-bottom:1px solid #f1f5f9; cursor:pointer; align-items:center;">
    <input type="checkbox" ${r._selected ? 'checked' : ''} onchange="_toggleImportRow('${key}', ${i}, this.checked)" style="width:16px; height:16px;">
    <span style="flex:1;"><b>${_esc(g.first_name || '')} ${_esc(g.family_name || '')}</b>
      <span style="color:var(--muted); font-size:12px;"> · ת.ז. ${_esc(g.national_id)} · ${_esc(g.community || '—')}</span>
    </span>
  </label>`;
}

function _toggleImportRow(key, idx, checked) {
  const d = GIRLS_IMPORT_STATE.diff;
  const list = key === 'new' ? d.newRows : key === 'changed' ? d.changedRows : key === 'restore' ? (d.restoreRows || []) : d.archiveRows;
  if (list[idx]) list[idx]._selected = checked;
  _updateDiffSummary();
}

function _toggleAllImport(key, checked) {
  const d = GIRLS_IMPORT_STATE.diff;
  const list = key === 'new' ? d.newRows : key === 'changed' ? d.changedRows : key === 'restore' ? (d.restoreRows || []) : d.archiveRows;
  list.forEach(r => r._selected = checked);
  _renderImportDiff();
}

function _updateDiffSummary() {
  const d = GIRLS_IMPORT_STATE.diff;
  const cn = d.newRows.filter(r => r._selected).length;
  const cc = d.changedRows.filter(r => r._selected).length;
  const ca = d.archiveRows.filter(r => r._selected).length;
  const conf = d.conflictRows || [];
  const cOpen = conf.filter(r => !r.decision).length;
  const el = document.getElementById('diff_summary');
  if (el) el.textContent = `נבחרו לביצוע: ${cn} חדשות · ${cc} עודכנו · ${ca} לארכיון` + (conf.length ? ` · ⚠️ ${conf.length - cOpen}/${conf.length} שורות לבירור הוכרעו` : '');
}

function _cancelImport() {
  GIRLS_IMPORT_STATE = null;
  document.getElementById('girls_import_results').innerHTML = '';
  toast('הייבוא בוטל');
}

// שלב 4: ביצוע אטומי דרך RPC + audit
async function _executeImport() {
  const d = GIRLS_IMPORT_STATE.diff;
  const selNew     = d.newRows.filter(r => r._selected);
  const selChanged = d.changedRows.filter(r => r._selected);
  const selArchive = d.archiveRows.filter(r => r._selected);
  const selRestore = (d.restoreRows || []).filter(r => r._selected);
  const conflicts = d.conflictRows || [];
  const undecided = conflicts.filter(r => !r.decision).length;
  if (undecided) {
    alert(`⚠️ נשארו ${undecided} שורות "ת.ז זהה, שם שונה" בלי החלטה.\nבחר לכל אחת מה לעשות (בראש המסך, ברקע צהוב) ואז בצע.`);
    return;
  }
  // הכרעות → עדכונים: 'file' = כל השינויים, 'db' = בלי שינוי השם, 'skip' = כלום
  const conflictUpdates = [];
  conflicts.forEach(r => {
    if (r.decision === 'skip') return;
    const diffs = r.decision === 'db'
      ? r.diffs.filter(x => x.field !== 'first_name' && x.field !== 'family_name')
      : r.diffs;
    if (diffs.length) conflictUpdates.push({ dbRow: r.dbRow, fileRow: r.fileRow, diffs });
  });
  const conflictSkipped = conflicts.filter(r => r.decision === 'skip').length;

  if (!selNew.length && !selChanged.length && !selArchive.length && !conflictUpdates.length && !selRestore.length) {
    toast('לא נבחר כלום לביצוע', 'warn');
    return;
  }

  const confirmMsg =
    `אתה עומד לבצע ייבוא:\n\n` +
    `➕ ${selNew.length} בנות חדשות\n` +
    `✎ ${selChanged.length + conflictUpdates.length} עדכונים${conflictUpdates.length ? ` (מתוכם ${conflictUpdates.length} מהשורות לבירור)` : ''}\n` +
    (conflictSkipped ? `⏭ ${conflictSkipped} שורות לבירור — דולגו (לא אותה בת)\n` : '') +
    `📦 ${selArchive.length} העברות לארכיון\n` +
    (selRestore.length ? `♻ ${selRestore.length} חזרות מהארכיון (יוחזרו לפעילות ויעודכנו מהקובץ)\n` : '') +
    `\nהפעולה מתבצעת כיחידה אחת — אם משהו נכשל, שום דבר לא ישתנה.\nלהמשיך?`;
  if (!confirm(confirmMsg)) return;

  // בניית payload
  const source = 'xlsx_import_' + _localDateStr();
  const newPayload = selNew.map(r => {
    const o = {};
    for (const col of GIRLS_IMPORT_COLS) {
      const v = r.fileRow[col.dbField];
      o[col.dbField] = (v == null ? '' : v);
    }
    return o;
  });
  const updatePayload = selChanged.concat(conflictUpdates).map(r => {
    const fields = {};
    r.diffs.forEach(diff => {
      const v = r.fileRow[diff.field];
      fields[diff.field] = (v == null ? '' : v);
    });
    return { national_id: r.dbRow.national_id, fields };
  });
  const archivePayload = selArchive.map(r => r.dbRow.national_id);
  // חזרה מהארכיון: כל השדות מהקובץ, כעדכון (אחרי שהבת תוחזר לפעילות)
  selRestore.forEach(r => {
    const fields = {};
    for (const col of GIRLS_IMPORT_COLS) {
      if (col.dbField === 'national_id') continue;
      const v = r.fileRow[col.dbField];
      fields[col.dbField] = (v == null ? '' : v);
    }
    updatePayload.push({ national_id: r.dbRow.national_id, fields });
  });

  const payload = { source, new: newPayload, update: updatePayload, archive: archivePayload };

  // נטרול הכפתור בזמן הביצוע
  const execBtn = document.querySelector('#girls_import_results button[onclick="_executeImport()"]');
  if (execBtn) { execBtn.disabled = true; execBtn.style.opacity = '0.5'; execBtn.textContent = 'מבצע...'; }
  toast('מבצע ייבוא — אנא המתן...');

  // שלב מקדים: החזרה מהארכיון (הייבוא עצמו מעדכן רק בנות פעילות)
  if (selRestore.length) {
    const ids = selRestore.map(r => r.dbRow.id);
    const { data: restored, error: rErr } = await sb.from('girls')
      .update({ is_archived: false, archived_at: null, archived_reason: null }).in('id', ids).select('id');
    if (rErr || !restored || restored.length !== ids.length) {
      if (execBtn) { execBtn.disabled = false; execBtn.style.opacity = '1'; execBtn.textContent = '✓ אשר וביצע'; }
      toast('החזרה מהארכיון נכשלה: ' + (rErr ? rErr.message : 'לא כל הבנות הוחזרו') + ' — הייבוא בוטל', 'warn');
      return;
    }
    for (const r of selRestore) await auditLog('girls', r.dbRow.id, 'import_restore', { is_archived: true }, { is_archived: false });
  }

  const { data, error } = await sb.rpc('import_girls_bulk', { p_changes: payload });

  if (error) {
    if (execBtn) { execBtn.disabled = false; execBtn.style.opacity = '1'; execBtn.textContent = '✓ אשר וביצע'; }
    toast('שגיאה בייבוא: ' + error.message, 'warn');
    return;
  }

  const res = data || {};
  GIRLS_IMPORT_STATE = null;
  _renderImportSuccess(res);
  // רענון הנתונים בזיכרון
  try { await reloadData(); } catch (e) { console.warn('reloadData failed', e); }
}

function _renderImportSuccess(res) {
  const box = document.getElementById('girls_import_results');
  if (!box) return;
  box.innerHTML = `
    <div style="border-top:2px solid #e2e8f0; padding-top:16px;">
      <div style="background:#f0fdf4; border:2px solid #86efac; border-radius:10px; padding:20px 24px; text-align:center;">
        <div style="font-size:36px; margin-bottom:8px;">✅</div>
        <div style="font-weight:800; color:#166534; font-size:18px; margin-bottom:12px;">הייבוא הושלם בהצלחה</div>
        <div style="display:flex; gap:24px; justify-content:center; flex-wrap:wrap; font-size:15px;">
          <div><b style="color:#16a34a; font-size:22px;">${res.added || 0}</b><br><span style="color:var(--muted);">נוספו</span></div>
          <div><b style="color:#0ea5e9; font-size:22px;">${res.updated || 0}</b><br><span style="color:var(--muted);">עודכנו</span></div>
          <div><b style="color:#b45309; font-size:22px;">${res.archived || 0}</b><br><span style="color:var(--muted);">לארכיון</span></div>
        </div>
        <div style="margin-top:14px; color:var(--muted); font-size:13px;">כל השינויים תועדו בהיסטוריה תחת שמך.</div>
        <button class="save-btn" onclick="renderGirlsImport()" style="margin-top:16px;">סיום</button>
      </div>
    </div>
  `;
  toast(`ייבוא הושלם: +${res.added || 0} · ${res.updated || 0} עודכנו · ${res.archived || 0} לארכיון ✓`);
}

function setListTab(i) { _activeListTab = i; renderManageLists(); }

async function addListItem(table) {
  const isEntity = LIST_TABS.find(t => t.table === table).isEntity;

  // form_templates — popup ייעודי
  if (table === 'form_templates') {
    return _addTemplatePopup();
  }

  // contacts — רק שם בהוספה, השאר ב־inline edit
  if (table === 'contacts') {
    const name = prompt('שם איש הקשר:');
    if (!name) return;
    const { error } = await sb.from('contacts').insert({ name });
    if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
    LIST_EDIT_MODE['contacts'] = true;  // ענן עריכה לעדכון יתר השדות
    await renderManageLists();
    toast('נוסף ✓ — מלא את שאר השדות בעריכה');
    return;
  }

  if (isEntity) {
    const name = prompt('שם המוסד/סמינר:');
    if (!name) return;
    const code = prompt('סמל מוסד (אופציונלי):') || null;
    const payload = { name, institution_code: code };
    if (SEASONED_TABLES.has(table)) payload.season_id = CURRENT_SEASON_ID;
    const { error } = await sb.from(table).insert(payload);
    if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
  } else {
    const value = prompt('ערך חדש:');
    if (!value) return;
    // מציאת ה־sort_order הגבוה ביותר + 10
    const { data } = await sb.from(table).select('sort_order').order('sort_order', { ascending: false }).limit(1);
    const nextOrder = data && data[0] ? (data[0].sort_order || 0) + 10 : 10;
    const { error } = await sb.from(table).insert({ value, sort_order: nextOrder });
    if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
  }
  await loadLookupLists();
  await renderManageLists();
  toast('נוסף ✓');
}

// שמירת שדה בודד מעריכה inline ברשימה
async function saveListField(table, id, field, newValue, oldValue) {
  // טיפול ב־boolean (לא להמיר למחרוזת)
  const tabDefEarly = LIST_TABS.find(t => t.table === table);
  const fieldDef = tabDefEarly && tabDefEarly.fields.find(f => f.key === field);
  if (fieldDef && fieldDef.type === 'bool') {
    if (!!newValue === !!oldValue) return;
    const { error } = await sb.from(table).update({ [field]: !!newValue }).eq('id', id);
    if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
    toast('עודכן ✓');
    await loadLookupLists();
    await renderManageLists();
    return;
  }

  newValue = (newValue == null) ? '' : _cleanText(newValue);
  oldValue = (oldValue == null) ? '' : String(oldValue);
  if (newValue === oldValue) return;

  const tabDef = LIST_TABS.find(t => t.table === table);
  const isEntity = tabDef.isEntity;

  // בדיקת כפילות (רק אם זהו שדה עם ערך ייחודי — value ברשימות, או name+code בישויות)
  const newVal = newValue === '' ? null : newValue;
  if (!isEntity && field === 'value') {
    // בדיקת כפילות בטבלה הזו
    const { data: dup } = await sb.from(table).select('id').eq('value', newValue).neq('id', id);
    if (dup && dup.length) {
      const mergeConfirm = confirm(
        `ערך "${newValue}" כבר קיים ברשימה.\n\n` +
        `אם תאשר, המערכת תאחד — כל הרשומות שהשתמשו ב"${oldValue}" יועברו ל"${newValue}" ` +
        `והפריט הנוכחי יימחק.\n\nלאחד?`
      );
      if (!mergeConfirm) { renderManageLists(); return; }
      // Merge: move references, delete item
      if (tabDef.usedIn && oldValue) {
        await sb.from(tabDef.usedIn.table).update({ [tabDef.usedIn.field]: newValue }).eq(tabDef.usedIn.field, oldValue);
      }
      await sb.from(table).delete().eq('id', id);
      toast(`אוחד עם "${newValue}" ✓`);
      await loadLookupLists();
      await renderManageLists();
      await reloadData();
      return;
    }
  }

  // CASCADE: ערך שינוי ברשימה → עדכון הפניות בטבלה הראשית
  if (!isEntity && field === 'value' && tabDef.usedIn && oldValue) {
    const { count } = await sb.from(tabDef.usedIn.table).select('*', { count: 'exact', head: true })
      .eq(tabDef.usedIn.field, oldValue);
    if (count) {
      const { error: upErr } = await sb.from(tabDef.usedIn.table).update({ [tabDef.usedIn.field]: newValue })
        .eq(tabDef.usedIn.field, oldValue);
      if (upErr) { toast('שגיאה בעדכון הפניות: ' + upErr.message, 'warn'); return; }
    }
  }

  // CASCADE: שם מוסד השתנה ללא שינוי קוד → עדכון siblings.institution_name
  if (table === 'source_schools' && field === 'name') {
    const { data: item } = await sb.from(table).select('institution_code').eq('id', id).single();
    if (item && item.institution_code) {
      await sb.from('siblings').update({ institution_name: newValue }).eq('institution_code', item.institution_code).eq('season_id', CURRENT_SEASON_ID);
    }
  }

  // עדכון הפריט עצמו
  const { error } = await sb.from(table).update({ [field]: newVal }).eq('id', id);
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }

  toast('עודכן ✓');
  await loadLookupLists();
  await renderManageLists();
  await reloadData();
}

async function deleteListRow(table, id) {
  const tabDef = LIST_TABS.find(t => t.table === table);

  // contacts — מחיקה פשוטה (אין FK ל־contacts)
  if (table === 'contacts') {
    if (!confirm('למחוק את איש הקשר?')) return;
    const { error } = await sb.from('contacts').delete().eq('id', id);
    if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
    toast('נמחק');
    await renderManageLists();
    return;
  }

  // form_templates — בדיקת שימוש בלוג שליחות + מחיקת קובץ מ־Storage
  if (table === 'form_templates') {
    const { count } = await sb.from('email_send_log').select('*', { count: 'exact', head: true }).eq('template_id', id);
    if (count && count > 0) {
      alert(`לא ניתן למחוק — תבנית זו שימשה ב־${count} שליחות מתועדות.\nאפשר להוריד מהבחירה ע"י ביטול "הצג".`);
      return;
    }
    if (!confirm('למחוק את התבנית לצמיתות? (הקובץ יימחק גם מהאחסון)')) return;
    const { data: tpl } = await sb.from('form_templates').select('file_path').eq('id', id).single();
    if (tpl && tpl.file_path) {
      await sb.storage.from('form_templates').remove([tpl.file_path]);
    }
    const { error } = await sb.from('form_templates').delete().eq('id', id);
    if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
    toast('נמחק');
    await renderManageLists();
    return;
  }

  if (tabDef.isEntity) {
    // בדיקת שימוש
    const fkField = table === 'seminars' ? 'seminar_id' : 'source_school_id';
    const fkTables = table === 'seminars' ? ['registrations', 'placements'] : ['girls'];
    let totalUse = 0;
    for (const ft of fkTables) {
      const { count } = await sb.from(ft).select('*', { count: 'exact', head: true }).eq(fkField, id);
      totalUse += count || 0;
    }
    if (totalUse > 0) {
      alert(`לא ניתן למחוק — הפריט בשימוש ב־${totalUse} רשומות.\nניתן לשנות שם/קוד במקום.`);
      return;
    }
    if (!confirm('למחוק את הפריט לצמיתות?')) return;
    const { error } = await sb.from(table).delete().eq('id', id);
    if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
    toast('נמחק');
    await loadLookupLists();
    await renderManageLists();
    return;
  }

  // רשימת ערכים — מחיקה עם אפשרות העברה
  const { data: item } = await sb.from(table).select('value').eq('id', id).single();
  if (!item) return;
  await deleteListItemWithMove(table, id, tabDef.usedIn, item.value);
}


async function toggleListItemActive(table, id, wasActive) {
  const { error } = await sb.from(table).update({ is_active: !wasActive }).eq('id', id);
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
  await loadLookupLists();
  await renderManageLists();
  toast(wasActive ? 'הושבת' : 'הופעל');
}

async function moveListItem(table, id, direction) {
  // מביא את הפריט ואת הפריט השכן, ומחליף sort_order
  const { data: all } = await sb.from(table).select('id, sort_order').order('sort_order');
  const idx = all.findIndex(x => x.id === id);
  const neighbor = all[idx + direction];
  if (!neighbor) return;
  const tmp = all[idx].sort_order;
  await sb.from(table).update({ sort_order: neighbor.sort_order }).eq('id', id);
  await sb.from(table).update({ sort_order: tmp }).eq('id', neighbor.id);
  await loadLookupLists();
  await renderManageLists();
}

async function sortListAlpha(table) {
  if (!confirm('למיין את הרשימה לפי א-ב? הסדר הידני יאבד.')) return;
  const { data: items } = await sb.from(table).select('id, value').order('value');
  for (let i = 0; i < items.length; i++) {
    await sb.from(table).update({ sort_order: (i + 1) * 10 }).eq('id', items[i].id);
  }
  await loadLookupLists();
  await renderManageLists();
  toast('מוין א-ב ✓');
}


async function deleteListItemWithMove(table, id, usedIn, value) {
  // ספור שימוש
  const { count } = await sb.from(usedIn.table).select('*', { count: 'exact', head: true })
    .eq(usedIn.field, value);
  if (!count) {
    if (!confirm(`למחוק "${value}"? לא בשימוש באף רשומה.`)) return;
    const { error } = await sb.from(table).delete().eq('id', id);
    if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
    toast('נמחק');
    await loadLookupLists();
    await renderManageLists();
    return;
  }

  // יש שימוש — מציג מודל בחירה
  const { data: others } = await sb.from(table).select('id, value').neq('id', id).eq('is_active', true);
  const otherOptions = (others || []).map(o => `<option value="${_esc(o.value)}">${_esc(o.value)}</option>`).join('');
  const choice = prompt(
    `"${value}" בשימוש ב־${count} רשומות.\n\n` +
    `אפשרויות:\n` +
    `  1. "השבת" (פשוט השבת בלחיצה על "השבת" למעלה)\n` +
    `  2. "העבר הכל לערך אחר ואז מחק" — הקלד את שם הערך החלופי מתוך:\n` +
    (others || []).map(o => `       ${o.value}`).join('\n') +
    `\n\nהקלד את הערך החלופי, או השאר ריק לביטול:`
  );
  if (!choice) return;
  const target = (others || []).find(o => o.value === choice);
  if (!target) {
    alert('ערך לא קיים. פעולה בוטלה.');
    return;
  }
  // העבר את כל הרשומות לערך החלופי
  const { error: upErr } = await sb.from(usedIn.table).update({ [usedIn.field]: choice }).eq(usedIn.field, value);
  if (upErr) { toast('שגיאה: ' + upErr.message, 'warn'); return; }
  // ואז מחק את הערך המקורי
  const { error: delErr } = await sb.from(table).delete().eq('id', id);
  if (delErr) { toast('שגיאה במחיקה: ' + delErr.message, 'warn'); return; }
  toast(`הועברו ${count} רשומות ל"${choice}" והערך נמחק ✓`);
  await loadLookupLists();
  await renderManageLists();
  await reloadData();
}

// ============================================================
// טעינת קבצי מקור — תלמידות + אחים
// ============================================================
function openLoadSourceModal() {
  CURRENT_MODAL = null;
  document.getElementById('modal_body').innerHTML = `
    <div class="modal-header">
      <div style="flex:1">
        <h2>📥 טעינת קובץ מקור</h2>
        <div class="subtitle">עדכון נתוני תלמידות או אחים מקובץ אקסל</div>
      </div>
      <button class="close" onclick="closeModal()" title="סגור">×</button>
    </div>
    <div class="modal-body">

      <div class="form-section">
        <h3>📘 טעינת רשימת תלמידות</h3>
        <div style="font-size:13px; color:var(--muted); margin-bottom:10px;">
          הקובץ הרשמי של התלמידות (18 עמודות — ת.ז, שם, מוסד, הורים וכו').
        </div>
        <div style="display:flex; flex-direction:column; gap:8px; margin-bottom:12px;">
          <label style="background:#fef3c7; border:1px solid #f0d97b; border-radius:6px; padding:10px 12px; cursor:pointer;">
            <input type="radio" name="students_mode" value="replace" checked>
            <b>🔁 החלף נתונים קיימים</b>
            <div style="font-size:12px; color:#92400e; margin-top:4px;">
              מוחק את כל התלמידות, הרישומים, השיבוצים והאחים. אחר כך טוען את הקובץ החדש. ⚠️ אין חזרה!
            </div>
          </label>
          <label style="background:#e0f2fe; border:1px solid #7dd3fc; border-radius:6px; padding:10px 12px; cursor:pointer;">
            <input type="radio" name="students_mode" value="add">
            <b>➕ הוסף / עדכן פרטי בסיס</b>
            <div style="font-size:12px; color:#075985; margin-top:4px;">
              תלמידה קיימת (לפי ת.ז) — מעדכן רק שם/מוסד/כתובת/הורים. רישומים/שיבוצים/הערות לא ייגעו.<br>
              תלמידה חדשה — תתווסף.
            </div>
          </label>
        </div>
        <div style="font-size:12px; color:var(--muted); margin-bottom:10px;">
          מוסד חדש (לפי <b>סמל מוסד</b>) יתווסף אוטומטית עם קטגוריה "חסר קטגוריה". ה־gender יישאר ריק — תמלא ידנית דרך ניהול רשימות.
        </div>
        <button class="save-btn" onclick="triggerLoadStudents()">📘 בחר קובץ תלמידות</button>
      </div>

      <div class="form-section">
        <h3>👨‍👩‍👧 טעינת רשימת אחים</h3>
        <div style="font-size:13px; color:var(--muted); margin-bottom:10px;">
          הקובץ הרשמי של האחיות (עמודה A = ת.ז הבת, עמודה O = טקסט האחים).<br>
          כל האחים הקיימים של תלמידה שמופיעה בקובץ יימחקו ויוחלפו בנתונים החדשים.<br>
          "מוסדות" יתעדכנו — מוסד חדש יקבל "חסר קטגוריה", מוסד קיים ישמור את הקטגוריה.
        </div>
        <button class="save-btn" onclick="triggerLoadSiblings()">👨‍👩‍👧 בחר קובץ אחים</button>
      </div>

    </div>
  `;
  document.getElementById('modal').classList.add('open');
}

function triggerLoadStudents() {
  const modeEl = document.querySelector('input[name="students_mode"]:checked');
  const mode = modeEl ? modeEl.value : 'add';
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.xlsx,.xls';
  inp.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      await processLoadStudents(rows, file.name, mode);
    } catch (err) { toast('שגיאה: ' + err.message, 'warn'); console.error(err); }
  };
  inp.click();
}

function triggerLoadSiblings() {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.xlsx,.xls';
  inp.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      await processLoadSiblings(rows, file.name);
    } catch (err) { toast('שגיאה: ' + err.message, 'warn'); console.error(err); }
  };
  inp.click();
}

// ---------- תלמידות ----------
// מוצא שורת כותרת (מזהה לפי "מספר זהות" בעמודה 1 או שדומה)
function _findStudentsHeaderRow(rows) {
  for (let i = 0; i < Math.min(5, rows.length); i++) {
    const r = rows[i] || [];
    const first = String(r[0] || '').trim();
    if (first.includes('זהות') || first.includes('ת.ז') || first.includes('תעודת')) return i;
  }
  return 0;
}

function _normDigits(v) {
  if (v == null) return null;
  const s = String(v).trim();
  const d = s.replace(/\D/g, '');
  return d || null;
}
// ת.ז. של בת — נרמול אחיד לכל המסלולים (טעינת מקור, ייבוא, כרטיס): ספרות בלבד,
// ו-5–8 ספרות מרופדות באפסים ל-9 (אקסל מוחק אפסים מובילים). 9 ספרות ומעלה — כמו שהוא (דרכונים/מספרי תושב).
function _normNid(v) {
  const d = _normDigits(v);
  if (!d) return null;
  return (d.length >= 5 && d.length < 9) ? d.padStart(9, '0') : d;
}

// ניקוי טקסט: מסיר תווים נסתרים (כיווניות / רוחב-אפס — מגיעים בהעתק-הדבק מוורד/וואטסאפ),
// רווח קשיח → רווח רגיל, ורווחים בקצוות. תווים כאלה שוברים מיילים והשוואות (סמל מוסד וכו').
// מייל בתוך טקסט עברי: מבודד כטקסט משמאל-לימין, אחרת "6435786@gmail.com" מוצג "gmail.com@6435786"
function _emailHtml(e) {
  return e ? `<bdi dir="ltr">${_esc(e)}</bdi>` : '';
}

function _cleanText(v) {
  if (v == null) return v;
  return String(v).replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\u00a0/g, ' ').trim();
}

function _normStr(v) {
  if (v == null) return null;
  const s = _cleanText(v);
  return s || null;
}

// טלפון: ספרות בלבד, ו-0 בהתחלה שאקסל מוחק (נייד 5XXXXXXXX / קווי 2,3,4,8,9 + 7 ספרות).
// "0" לבד / ריק = אין טלפון. ערך עם אותיות נשמר כמו שהוא (לא מנחשים).
function _normPhone(v) {
  if (v == null) return null;
  const raw = String(v).trim();
  if (!raw) return null;
  const d = raw.replace(/[\s\-.()\u200e\u200f\u202a-\u202e]/g, '');
  if (!/^\d+$/.test(d)) return raw;
  if (/^0*$/.test(d)) return null;
  if (/^5\d{8}$/.test(d)) return '0' + d;
  if (/^[23489]\d{7}$/.test(d)) return '0' + d;
  return d;
}

async function processLoadStudents(rows, filename, mode, opts = {}) {
  const skipConfirm = !!opts.skipConfirm;
  const headerRow = _findStudentsHeaderRow(rows);
  const dataRows = rows.slice(headerRow + 1).filter(r => r.some(c => String(c).trim()));

  if (!dataRows.length) throw new Error('הקובץ ריק');

  // מיפוי עמודות (לפי סדר הקובץ — ח לתשפז.xlsx)
  // 0:מספר זהות | 1:משפחה | 2:פרטי | 3:תא' לידה | 4:סמל מוסד | 5:שם מוסד |
  // 6:כיתה | 7:מקבילה | 8:ישוב מגורים | 9:רחוב | 10:בית | 11:דירה |
  // 12:זהות אב | 13:שם אב | 14:נייד אב | 15:זהות אם | 16:שם אם | 17:נייד אם
  const allStudents = dataRows.map(r => ({
    national_id: _normNid(r[0]),
    family_name: _normStr(r[1]),
    first_name: _normStr(r[2]),
    school_code: _normStr(r[4]),
    school_name: _normStr(r[5]),
    city: _normStr(r[8]),            // ישוב מגורים — נשמר ב-girls.city (קודם נזרק)
    address_street: _normStr(r[9]),
    address_number: _normStr(r[10]),
    father_national_id: _normNid(r[12]),
    father_name: _normStr(r[13]),
    father_phone: _normPhone(r[14]),
    mother_national_id: _normNid(r[15]),
    mother_name: _normStr(r[16]),
    mother_phone: _normPhone(r[17]),
  })).filter(s => s.national_id && s.national_id.length >= 6);

  // ת.ז. שחוזרת פעמיים בקובץ — נשארת השורה הראשונה (אחרת ההכנסה למסד נכשלת באמצע)
  const seenNid = new Set();
  let dupCount = 0;
  const students = allStudents.filter(s => {
    if (seenNid.has(s.national_id)) { dupCount++; return false; }
    seenNid.add(s.national_id); return true;
  });

  // מפתח מוסד — סמל מוסד בלבד. אם אין סמל, נופלים לשם.
  const schoolKey = (code, name) => code ? `code:${code}` : `name:${name || ''}`;
  const { data: existingSchools } = await sb.from('source_schools').select('id,name,institution_code').eq('season_id', CURRENT_SEASON_ID);
  const schoolMap = {};
  (existingSchools || []).forEach(s => { schoolMap[schoolKey(s.institution_code, s.name)] = s.id; });

  const newSchools = [];
  const newSchoolKeys = new Set();
  students.forEach(s => {
    if (!s.school_name && !s.school_code) return;
    const k = schoolKey(s.school_code, s.school_name);
    if (!schoolMap[k] && !newSchoolKeys.has(k)) {
      newSchoolKeys.add(k);
      newSchools.push({ name: s.school_name, institution_code: s.school_code, sector: 'חסר קטגוריה', gender: null, season_id: CURRENT_SEASON_ID });
    }
  });

  // אישור + מסלול לפי mode
  const { data: existingGirls } = await sb.from('girls').select('id,national_id').eq('season_id', CURRENT_SEASON_ID);
  const girlMap = {};
  (existingGirls || []).forEach(g => { girlMap[g.national_id] = g.id; });

  let msg;
  if (mode === 'replace') {
    msg = `📘 ${filename}\n\n` +
      `⚠️ מצב: החלפה מלאה ⚠️\n\n` +
      `ימחק לחלוטין:\n` +
      `  • ${existingGirls.length} תלמידות קיימות\n` +
      `  • כל הרישומים, השיבוצים, ההערות והאחים שלהן\n\n` +
      `ויטענו מהקובץ:\n` +
      `  • ${students.length} תלמידות חדשות\n` +
      (dupCount ? `  • ${dupCount} שורות כפולות בקובץ (אותה ת.ז.) — נלקחת הראשונה\n` : '') +
      `  • ${newSchools.length} מוסדות חדשים (עם "חסר קטגוריה", gender ריק)\n\n` +
      `⚠️ אין אפשרות לבטל. המשך?`;
  } else {
    const newGirls = students.filter(s => !girlMap[s.national_id]).length;
    const updGirls = students.length - newGirls;
    msg = `📘 ${filename}\n\n` +
      `📊 ${students.length} תלמידות בקובץ\n` +
      `  • ${newGirls} חדשות יתווספו\n` +
      `  • ${updGirls} קיימות יתעדכנו (פרטי בסיס בלבד; תא ריק בקובץ לא מוחק ערך קיים)\n` +
      (dupCount ? `  • ${dupCount} שורות כפולות בקובץ (אותה ת.ז.) — נלקחת הראשונה\n` : '') +
      `  • ${newSchools.length} מוסדות חדשים (עם "חסר קטגוריה", gender ריק)\n\n` +
      `רישומים / שיבוצים / הערות — לא ייגעו. להמשיך?`;
  }
  if (!skipConfirm) {
    if (!confirm(msg)) return;
    if (mode === 'replace' && !confirm('⚠️ אזהרה אחרונה! כל הנתונים הקיימים יימחקו.\n\nבטוח?')) return;
  }

  toast('טוען... המתן');

  // במצב "החלפה" — המחיקה וההכנסה נעשות בפונקציית מסד אחת (replace_season_girls) בטרנזקציה:
  // כל כשל מבטל הכל והעונה נשארת כפי שהייתה. (הכנסה-לפני-מחיקה אי אפשר: ת.ז. ייחודית לעונה.)
  if (mode === 'replace') Object.keys(girlMap).forEach(k => delete girlMap[k]);  // הכל נכנס כחדש

  // 1. מוסדות חדשים
  if (newSchools.length) {
    const { data: inserted, error } = await sb.from('source_schools').insert(newSchools).select();
    if (error) throw new Error('שגיאה בהוספת מוסדות: ' + error.message);
    inserted.forEach(s => { schoolMap[schoolKey(s.institution_code, s.name)] = s.id; });
  }

  // 2. תלמידות — INSERT לחדשות; לקיימות UPDATE של השדות שיש להם ערך בקובץ בלבד
  //    (תא ריק בקובץ לא מוחק טלפון/כתובת שתוקנו ידנית במערכת)
  const toInsert = [], toUpdate = [];
  students.forEach(s => {
    const sid = schoolMap[schoolKey(s.school_code, s.school_name)] || null;
    const fromFile = {
      family_name: s.family_name,
      first_name: s.first_name,
      source_school_id: sid,
      city: s.city,
      address_street: s.address_street,
      address_number: s.address_number,
      father_national_id: s.father_national_id,
      father_name: s.father_name,
      father_phone: s.father_phone,
      mother_national_id: s.mother_national_id,
      mother_name: s.mother_name,
      mother_phone: s.mother_phone,
    };
    if (girlMap[s.national_id]) {
      const upd = {};
      Object.entries(fromFile).forEach(([k, v]) => { if (v != null && v !== '') upd[k] = v; });
      if (Object.keys(upd).length) toUpdate.push({ id: girlMap[s.national_id], ...upd });
    } else {
      Object.keys(fromFile).forEach(k => { if (fromFile[k] === '') fromFile[k] = null; });
      if (fromFile.city == null) delete fromFile.city;   // עיר ריקה → ברירת המחדל של המסד (העמודה לא מקבלת ריק)
      toInsert.push({
        national_id: s.national_id, ...fromFile,
        family_name: fromFile.family_name || '—', first_name: fromFile.first_name || '—',
        season_id: CURRENT_SEASON_ID,
      });
    }
  });

  let deletedOld = 0;
  if (mode === 'replace') {
    // הכל-או-כלום בצד המסד
    const { data: res, error } = await sb.rpc('replace_season_girls', { p_season_id: CURRENT_SEASON_ID, p_girls: toInsert });
    if (error) { console.error(error); throw new Error('ההחלפה בוטלה, שום דבר לא השתנה: ' + error.message); }
    deletedOld = (res && res.deleted) || 0;
  } else {
    // INSERT בפעימות
    const BATCH = 200;
    let insertedCount = 0;
    for (let i = 0; i < toInsert.length; i += BATCH) {
      const batch = toInsert.slice(i, i + BATCH);
      const { error } = await sb.from('girls').insert(batch);
      if (error) {
        console.error(error);
        throw new Error(`שגיאה בהוספה אחרי ${insertedCount} מתוך ${toInsert.length}: ${error.message}. אפשר להריץ את הטעינה שוב — מה שכבר נוסף רק יתעדכן.`);
      }
      insertedCount += batch.length;
    }
  }

  // UPDATE בלולאה (פר רשומה — כל אחת ערכים שונים)
  for (let i = 0; i < toUpdate.length; i++) {
    const { id, ...fields } = toUpdate[i];
    const { error } = await sb.from('girls').update(fields).eq('id', id);
    if (error) { console.error(error); throw new Error(`שגיאה בעדכון (רשומה ${i+1} מתוך ${toUpdate.length}): ${error.message}. אפשר להריץ שוב.`); }
  }

  toast(`✓ ${toInsert.length} נוספו, ${toUpdate.length} עודכנו, ${newSchools.length} מוסדות חדשים` +
    (deletedOld ? `, ${deletedOld} ישנות נמחקו` : ''));
  closeModal();
  setTimeout(() => location.reload(), 1500);
}

// ---------- אחים ----------
// פירוק טקסט "אחים/אחיות" — פורמט: ", 267922,אבא שאול בנימין-שערי תלמוד יב , ..."
function _parseSiblingsText(text) {
  if (!text) return [];
  const parts = text.split(/\s*,\s*(?=\d{4,6}\s*,)/);
  const out = [];
  for (let p of parts) {
    p = p.trim().replace(/^,+/, '').trim();
    if (!p) continue;
    // pattern: CODE,NAME-INST GRADE
    const m = p.match(/^(\d+)\s*,\s*(.+?)-([^-]+?)\s+([א-ת]{1,3})\s*$/);
    if (m) {
      out.push({
        institution_code: m[1],
        institution_name: m[3].trim(),
        sibling_name: m[2].trim(),
        grade: m[4].trim(),
      });
    } else {
      out.push({ institution_code: null, institution_name: null, sibling_name: null, grade: null, raw: p });
    }
  }
  return out;
}

async function processLoadSiblings(rows, filename) {
  // שורה 1 = כותרות. A=mzeut, O=Ahim (index 0 ו-14)
  const dataRows = rows.slice(1).filter(r => r.some(c => String(c).trim()));
  if (!dataRows.length) { toast('הקובץ ריק', 'warn'); return; }

  const map = new Map();  // national_id → text
  dataRows.forEach(r => {
    const nid = _normNid(r[0]);
    const text = _normStr(r[14]);
    if (nid && text) map.set(nid, text);
  });

  // מצא את כל הבנות לפי ת.ז
  const nids = [...map.keys()];
  if (!nids.length) { toast('אין שורות תקינות', 'warn'); return; }

  const { data: girlsData } = await sb.from('girls').select('id,national_id').eq('season_id', CURRENT_SEASON_ID).in('national_id', nids);
  const girlByNid = {};
  (girlsData || []).forEach(g => { girlByNid[g.national_id] = g.id; });

  const matched = nids.filter(n => girlByNid[n]).length;
  const unmatched = nids.length - matched;

  // פירוק כל הטקסטים וחישוב מוסדות חדשים
  const allSiblings = [];  // {girl_id, institution_code, institution_name, sibling_name, grade}
  const sibInsts = new Map();  // code|name → {code, name}

  for (const [nid, text] of map.entries()) {
    const girlId = girlByNid[nid];
    if (!girlId) continue;
    const sibs = _parseSiblingsText(text);
    sibs.forEach(s => {
      allSiblings.push({
        girl_id: girlId,
        season_id: CURRENT_SEASON_ID,
        institution_code: s.institution_code,
        institution_name: s.institution_name,
        sibling_name: s.sibling_name,
        grade: s.grade,
        raw_text: s.raw || null,
      });
      if (s.institution_name) {
        const k = `${s.institution_code || ''}|${s.institution_name}`;
        if (!sibInsts.has(k)) sibInsts.set(k, { code: s.institution_code, name: s.institution_name });
      }
    });
  }

  // מוסדות שכבר קיימים בעונה הנוכחית — מפתח לפי סמל מוסד (אם אין, לפי שם)
  const { data: existingSchools } = await sb.from('source_schools').select('id,name,institution_code,sector').eq('season_id', CURRENT_SEASON_ID);
  const schoolKey = (code, name) => code ? `code:${code}` : `name:${name || ''}`;
  const schoolKeys = new Set();
  (existingSchools || []).forEach(s => schoolKeys.add(schoolKey(s.institution_code, s.name)));

  // בניית מפה מחדש של sibInsts לפי המפתח החדש (code בלבד כשיש, אחרת name)
  const newInsts = [];
  const newKeys = new Set();
  sibInsts.forEach(v => {
    const k = schoolKey(v.code, v.name);
    if (!schoolKeys.has(k) && !newKeys.has(k)) {
      newKeys.add(k);
      newInsts.push({ name: v.name, institution_code: v.code, sector: 'חסר קטגוריה', gender: null, season_id: CURRENT_SEASON_ID });
    }
  });

  const ok = confirm(
    `👨‍👩‍👧 ${filename}\n\n` +
    `📊 ${nids.length} שורות בקובץ\n` +
    `  • ${matched} מהן תואמות לתלמידות קיימות\n` +
    `  • ${unmatched} לא נמצאה התאמה (ידולגו)\n\n` +
    `🔁 ${allSiblings.length} אחים יוחלפו (ימחקו ויתווספו)\n` +
    `🏫 ${newInsts.length} מוסדות חדשים יתווספו עם "חסר קטגוריה"\n\n` +
    `להמשיך?`
  );
  if (!ok) return;

  toast('טוען... המתן');

  // 1. מוסדות חדשים
  if (newInsts.length) {
    const { error } = await sb.from('source_schools').insert(newInsts);
    if (error) { toast('שגיאה במוסדות: ' + error.message, 'warn'); return; }
  }

  // 2. מחיקת אחים קודמים של הבנות המתאימות
  const matchedGirlIds = [...new Set(allSiblings.map(s => s.girl_id))];
  if (matchedGirlIds.length) {
    const { error } = await sb.from('siblings').delete().in('girl_id', matchedGirlIds);
    if (error) { toast('שגיאה במחיקה: ' + error.message, 'warn'); return; }
  }

  // 3. הכנסת האחים החדשים בפעימות
  const BATCH = 300;
  for (let i = 0; i < allSiblings.length; i += BATCH) {
    const batch = allSiblings.slice(i, i + BATCH);
    const { error } = await sb.from('siblings').insert(batch);
    if (error) { toast('שגיאה בהכנסה: ' + error.message, 'warn'); console.error(error); return; }
  }

  toast(`✓ נטענו ${allSiblings.length} אחים + ${newInsts.length} מוסדות חדשים`);
  closeModal();
  setTimeout(() => location.reload(), 1500);
}
