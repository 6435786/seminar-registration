const sb = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_KEY);

// מצב משתמש וסוג תפקיד — נטען לפני האפליקציה
let CURRENT_USER = null;   // { id, email, full_name, role }

// מסך שגיאה פשוט כשהאפליקציה לא מצליחה לעלות (רשת / מסד) — במקום דף לבן או ניתוק מיותר
function _bootFail(msg) {
  document.body.style.visibility = 'visible';
  document.body.innerHTML = `
    <div style="max-width:420px;margin:80px auto;padding:28px;border:1px solid #e5e7eb;border-radius:12px;font-family:inherit;text-align:center;">
      <div style="font-size:18px;font-weight:700;margin-bottom:10px;">המערכת לא הצליחה להיטען</div>
      <div style="color:#6b7280;font-size:14px;margin-bottom:18px;white-space:pre-wrap;">${_esc(msg)}</div>
      <button onclick="location.reload()" style="padding:9px 22px;border-radius:8px;border:1px solid #d1d5db;background:#fff;cursor:pointer;font-family:inherit;font-size:14px;">נסה שוב</button>
    </div>`;
}
// בריחה ל-ilike: _ ו-% הם תווי-כללי ב-PostgREST
function _ilikeEscape(v) { return String(v || '').replace(/[\\%_]/g, '\\$&'); }

async function requireAuth() {
  const { data: { session }, error: sessErr } = await sb.auth.getSession();
  if (sessErr) { _bootFail('שגיאה בבדיקת ההתחברות: ' + sessErr.message); return false; }
  if (!session) {
    window.location.href = './login.html';
    return false;
  }
  // הפרופיל מקושר למשתמש לפי מזהה (מתעדכן בכל כניסה); גיבוי — לפי מייל
  let { data: profile, error: profErr } = await sb.from('user_profiles').select('*').eq('id', session.user.id).maybeSingle();
  if (!profErr && !profile && session.user.email) {
    ({ data: profile, error: profErr } = await sb.from('user_profiles').select('*')
      .ilike('email', _ilikeEscape(session.user.email)).limit(1).maybeSingle());
  }
  if (profErr) {
    // תקלה זמנית (רשת/מסד) — לא מנתקים משתמש תקין בגללה
    _bootFail('לא ניתן לבדוק הרשאה כרגע: ' + profErr.message);
    return false;
  }
  if (!profile || !profile.is_active) {
    alert('אין לך הרשאה לגשת למערכת. פנה למנהל.');
    await sb.auth.signOut();
    window.location.href = './login.html';
    return false;
  }
  // ניתוק (מטאב אחר / פקיעת התחברות) — חזרה למסך הכניסה במקום טבלה שמתרוקנת בשקט
  sb.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') window.location.href = './login.html';
  });
  CURRENT_USER = {
    id: session.user.id,
    email: session.user.email,
    full_name: profile.full_name || session.user.user_metadata?.full_name || session.user.email,
    role: profile.role,
  };
  return true;
}

// הרשאות
function canEditGirls()       { return CURRENT_USER && ['super_admin', 'admin', 'editor'].includes(CURRENT_USER.role); }
function canEditSeminarData() { return CURRENT_USER && ['super_admin', 'admin', 'editor', 'seminar_editor'].includes(CURRENT_USER.role); }
function canEditLists()       { return CURRENT_USER && ['super_admin', 'admin', 'editor'].includes(CURRENT_USER.role); }
function isAdmin()            { return CURRENT_USER && ['super_admin', 'admin'].includes(CURRENT_USER.role); }
function isSuperAdmin()       { return CURRENT_USER && CURRENT_USER.role === 'super_admin'; }

let DATA = { girls: [], registrations: [], placements: [], siblings: [], seminars: [], source_schools: [] };

// עונות
let SEASONS = [];           // רשימת כל העונות
let CURRENT_SEASON_ID = null;   // העונה שנבחרה בדרופדאון (client-side)
let IS_CURRENT_SEASON_ID = null; // is_current מה־DB (הגלובלי)
const SEASONED_TABLES = new Set(['girls', 'registrations', 'placements', 'siblings', 'seminars', 'source_schools', 'audit_log']);
function isViewingPastSeason() {
  return CURRENT_SEASON_ID && IS_CURRENT_SEASON_ID && CURRENT_SEASON_ID !== IS_CURRENT_SEASON_ID;
}
let ROWS = [];
let VIEW = [];
// בנות בארכיון — מחוץ ל-ROWS/VIEW (לא נספרות, לא בדוחות/מכתבים). מוצגות רק כשהמתג דולק.
let ARCHIVED_ROWS = [];
let SHOW_ARCHIVED = false;
let sortKey = 'full_name', sortDir = 1;

// ערכים סגורים (dropdowns) — טוענים דינמית מ־DB.
let ENUM_RESPONSE    = ['חיובי', 'שלילי', 'ספק', 'אין תשובה', 'שיבוץ עיריה'];
let ENUM_STATUS      = ['חיובי', 'שיבוץ בהסכמה', 'שיבוץ ללא הסכמה', 'הסכמת הורים בלבד', 'הסכמת סמינר בלבד', 'ועדת רבנים', 'ללא מענה', 'מקדמת', 'לבירור'];
const ENUM_CLASS     = ['א', 'ב', 'ג', 'ד', 'ה', 'ו'];
let ENUM_SECTOR      = ['חסידי', 'ליטאי', 'ח. עצמאי', 'ירושלמי', 'חפץ חיים', 'ספרדי'];
let ENUM_AFFILIATION = ['חסידי', 'ליטאי', 'ספרדי'];
let ENUM_INST_CAT    = ['חסידי', 'ליטאי', 'ח. עצמאי', 'ירושלמי', 'חפץ חיים', 'ספרדי', 'אחר'];

async function loadLookupLists() {
  try {
    const [stats, resps, affs, insts] = await Promise.all([
      sb.from('list_statuses').select('value,sort_order').eq('is_active', true).order('sort_order'),
      sb.from('list_responses').select('value,sort_order').eq('is_active', true).order('sort_order'),
      sb.from('list_affiliations').select('value,sort_order').eq('is_active', true).order('sort_order'),
      sb.from('list_institution_categories').select('value,sort_order').eq('is_active', true).order('sort_order'),
    ]);
    const failed = [stats, resps, affs, insts].filter(r => r.error);
    if (failed.length) toast('טעינת רשימות הערכים נכשלה חלקית — מוצגות ברירות המחדל', 'warn');
    if (stats.data) ENUM_STATUS      = stats.data.map(x => x.value);
    if (resps.data) ENUM_RESPONSE    = resps.data.map(x => x.value);
    if (affs.data)  ENUM_AFFILIATION = affs.data.map(x => x.value);
    if (insts.data) { ENUM_INST_CAT    = insts.data.map(x => x.value);
                      ENUM_SECTOR      = ENUM_INST_CAT.filter(v => v !== 'חסר קטגוריה'); }
    ALL_COLS.forEach(c => {
      if (!c.edit) return;
      if (c.key === 'sector')            c.edit.values = ENUM_AFFILIATION;
      if (c.key === 'placement_status')  c.edit.values = ENUM_STATUS;
      if (c.key === 'pref_1_response')   c.edit.values = ENUM_RESPONSE;
      if (c.key === 'pref_2_response')   c.edit.values = ENUM_RESPONSE;
    });
  } catch (e) {
    console.warn('Lookup lists load failed, using defaults:', e);
  }
}

// edit meta:
//   type: text / enum / seminar / id / readonly
//   warn: true  => מבקש אישור לפני עריכה (פרט אישי/רגיש)
// השדות ללא warn (רגילים לעריכה יומיומית): העדפות, תשובות, שיבוץ, סטטוס
const ALL_COLS = [
  // זיהוי
  { group: 'זיהוי', key: 'national_id',      label: 'ת.ז',     width: 90,  default: false, edit: { type: 'id',   table: 'girls', dbField: 'national_id' } },
  { group: 'זיהוי', key: 'full_name',        label: 'שם מלא',  width: 180, default: true,  edit: { type: 'readonly' } },
  { group: 'זיהוי', key: 'family_name',      label: 'משפחה',   width: 110, default: false, edit: { type: 'text', warn: true, table: 'girls', dbField: 'family_name' } },
  { group: 'זיהוי', key: 'first_name',       label: 'שם',      width: 110, default: false, edit: { type: 'text', warn: true, table: 'girls', dbField: 'first_name' } },
  // מגזר/קהילה
  { group: 'קבוצה', key: 'sector_bucket',     label: 'קבוצה',   width: 100, default: true,  edit: { type: 'readonly' } },
  { group: 'קבוצה', key: 'sector',            label: 'שיוך',    width: 80,  default: false, edit: { type: 'enum', values: ENUM_AFFILIATION, warn: true, table: 'girls', dbField: 'sector' } },
  { group: 'קבוצה', key: 'community',         label: 'קהילה',   width: 110, default: false, edit: { type: 'text', warn: true, table: 'girls', dbField: 'community' } },
  { group: 'קבוצה', key: 'source_school_name',label: 'יסודי',   width: 140, default: true,  edit: { type: 'source_school', warn: true } },
  { group: 'קבוצה', key: 'source_school_code',label: 'סמל יסודי', width: 70, default: false, edit: { type: 'readonly' } },
  // כתובת
  { group: 'כתובת', key: 'address_street',   label: 'רחוב',    width: 130, default: false, edit: { type: 'text', warn: true, table: 'girls', dbField: 'address_street' } },
  { group: 'כתובת', key: 'address_number',   label: "מס'",     width: 50,  default: false, edit: { type: 'text', warn: true, table: 'girls', dbField: 'address_number' } },
  { group: 'כתובת', key: 'city',             label: 'עיר',     width: 100, default: false, edit: { type: 'text', warn: true, table: 'girls', dbField: 'city' } },
  // הורים
  { group: 'הורים', key: 'mother_name',      label: 'שם אם',   width: 120, default: false, edit: { type: 'text', warn: true, table: 'girls', dbField: 'mother_name' } },
  { group: 'הורים', key: 'mother_phone',     label: 'טלפון אם',width: 110, default: false, edit: { type: 'text', warn: true, table: 'girls', dbField: 'mother_phone' } },
  { group: 'הורים', key: 'father_name',      label: 'שם אב',   width: 120, default: false, edit: { type: 'text', warn: true, table: 'girls', dbField: 'father_name' } },
  { group: 'הורים', key: 'father_phone',     label: 'טלפון אב',width: 110, default: false, edit: { type: 'text', warn: true, table: 'girls', dbField: 'father_phone' } },
  { group: 'הורים', key: 'email',            label: 'מייל',    width: 140, default: false, edit: { type: 'text', warn: true, table: 'girls', dbField: 'email' } },
  // רישום — ללא warn (שגרה)
  { group: 'רישום', key: 'pref_1',           label: 'העדפה 1', width: 110, default: true,  edit: { type: 'seminar', table: 'registrations', preference_order: 'pref_1' } },
  { group: 'רישום', key: 'pref_1_response',  label: 'תשובה 1', width: 80,  default: true, badge: true, edit: { type: 'enum', values: ENUM_RESPONSE, table: 'registrations', preference_order: 'pref_1', dbField: 'response' } },
  { group: 'רישום', key: 'pref_1_class',     label: 'א-ו 1',   width: 55,  default: true, edit: { type: 'enum', values: ENUM_CLASS, table: 'registrations', preference_order: 'pref_1', dbField: 'class_type' } },
  { group: 'רישום', key: 'pref_2',           label: 'העדפה 2', width: 110, default: true,  edit: { type: 'seminar', table: 'registrations', preference_order: 'pref_2' } },
  { group: 'רישום', key: 'pref_2_response',  label: 'תשובה 2', width: 80,  default: true, badge: true, edit: { type: 'enum', values: ENUM_RESPONSE, table: 'registrations', preference_order: 'pref_2', dbField: 'response' } },
  { group: 'רישום', key: 'pref_2_class',     label: 'א-ו 2',   width: 55,  default: true, edit: { type: 'enum', values: ENUM_CLASS, table: 'registrations', preference_order: 'pref_2', dbField: 'class_type' } },
  { group: 'רישום', key: 'advance_seminar',  label: 'מקדמת',   width: 110, default: true,  edit: { type: 'seminar', table: 'registrations', preference_order: 'advance' } },
  // שיבוץ — ללא warn (שגרה)
  { group: 'שיבוץ', key: 'placement_seminar',label: 'שיבוץ',   width: 110, default: true, bold: true, edit: { type: 'seminar', table: 'placements' } },
  { group: 'שיבוץ', key: 'placement_status', label: 'סטטוס',   width: 100, default: true, badge: true, edit: { type: 'enum', values: ENUM_STATUS, table: 'placements', dbField: 'status' } },
  // פניה — האם ההורים פנו לוועדת השיבוץ. קובע אוטומטית איזה נוסח מכתב יווצר.
  { group: 'שיבוץ', key: 'inquiry_made',     label: 'פניה',    width: 60,  default: true,  edit: { type: 'bool', table: 'girls', dbField: 'inquiry_made' } },
  // מכתב הורים — מוסתר כברירת מחדל. מתמלא אוטומטית בשליחה אמיתית; ניתן לאיפוס ידני.
  { group: 'שיבוץ', key: 'parent_letter_sent_at', label: 'מכתב הורים', width: 90, default: false, edit: { type: 'parent_letter', table: 'placements', dbField: 'parent_letter_sent_at' } },
  { group: 'שיבוץ', key: 'notes',            label: 'הערה',      width: 150, default: true,  edit: { type: 'text', table: 'girls', dbField: 'notes' } },
  // אחים
  { group: 'אחים', key: 'sibling_inst_display', label: 'מוסדות אחים', width: 180, default: true, edit: { type: 'readonly' }, siblings: true, filterFromKey: 'sibling_institutions' },
];

// גרסה של ברירות המחדל — מעלים מספר → איפוס חד־פעמי לכל המשתמשים הקיימים
const COL_PREFS_VERSION = 4;
function loadColPrefs() {
  try {
    const storedVersion = parseInt(localStorage.getItem('col_prefs_version') || '0');
    if (storedVersion < COL_PREFS_VERSION) {
      // איפוס חד־פעמי — מוחק את ההעדפות הישנות, מעלה גרסה
      localStorage.removeItem('col_prefs');
      localStorage.setItem('col_prefs_version', String(COL_PREFS_VERSION));
      return ALL_COLS.map(c => ({ ...c, visible: c.default }));
    }
    const saved = JSON.parse(localStorage.getItem('col_prefs') || '{}');
    return ALL_COLS.map(c => ({ ...c, visible: saved[c.key] ?? c.default }));
  } catch { return ALL_COLS.map(c => ({ ...c, visible: c.default })); }
}

function saveColPrefs(cols) {
  const obj = {};
  cols.forEach(c => { obj[c.key] = c.visible; });
  localStorage.setItem('col_prefs', JSON.stringify(obj));
}

let COLS = loadColPrefs();

// מצב עריכה — תמיד כבוי בטעינה (לא זוכר ברענון)
let EDIT_MODE = false;
const BULK_SELECTED = new Set();  // מזהה פנימי (girls.id) של בנות שנבחרו לפעולה מרובה — לא ת.ז (עלולה להיות ריקה/כפולה)

function setEditMode(on) {
  on = !!on;
  if (on === EDIT_MODE) return;  // אין שינוי
  if (on && !canEditSeminarData()) { toast('אין לך הרשאת עריכה', 'warn'); return; }
  // בכניסה למצב עריכה — אישור אחד עם המלצת גיבוי
  if (on && !EDIT_MODE) {
    if (!confirm('⚠️ אתה נכנס למצב עריכה.\n\nעריכת פרטי תלמידות היא פעולה רגישה. מומלץ לבצע גיבוי לפני שינויים נרחבים (כפתור 💾 גיבוי בכותרת).\n\nלהמשיך?')) {
      return;
    }
  }
  EDIT_MODE = on;
  document.body.classList.toggle('edit-mode', EDIT_MODE);
  document.getElementById('edit_label').textContent = EDIT_MODE ? 'מצב עריכה דלוק' : 'מצב עריכה כבוי';
  document.getElementById('btn_add').style.display = (EDIT_MODE && canEditGirls()) ? '' : 'none';
  // רענון כותרת + שורות (עמודת × נוספת/נעלמת)
  if (typeof renderHeader === 'function') renderHeader();
  if (typeof applyFilters === 'function') applyFilters();
}

// השוואה עברית — Collator אחד במקום ליצור חדש בכל השוואה
const HE_CMP = new Intl.Collator('he', { numeric: true }).compare;
let _toastTimer = null;
function toast(msg, kind = '') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast show' + (kind ? ' ' + kind : '');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
}

// מצב המסננים: לכל שדה — Set של הערכים הנבחרים. ריק = הכל
const FILTER_STATE = {
  sector: new Set(),
  any_seminar: new Set(),
  any_response: new Set(),
  placement_seminar: new Set(),
  placement_status: new Set(),
  sibling_categories: new Set(),   // קטגוריות של מוסדות אחים
};

// מסננים פר־עמודה (מהכותרת)
const COL_FILTERS = {}; // key → Set

// שליפת כל הרשומות מטבלה (עוקף 1000 שורות default של PostgREST)
// אם הטבלה היא season-scoped ויש CURRENT_SEASON_ID — מסנן אוטומטית
async function loadAll(table, columns = '*') {
  let all = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    let q = sb.from(table).select(columns).range(from, from + pageSize - 1);
    if (SEASONED_TABLES.has(table) && CURRENT_SEASON_ID) {
      q = q.eq('season_id', CURRENT_SEASON_ID);
    }
    const { data, error } = await q;
    if (error) throw error;
    all = all.concat(data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return all;
}

function renderSeasonSelector() {
  const el = document.getElementById('season_selector');
  if (!el) return;
  const cur = SEASONS.find(s => s.id === CURRENT_SEASON_ID);
  const past = isViewingPastSeason();
  const curName = cur ? cur.name : '—';

  const items = SEASONS.map(s => {
    const isActive = s.id === CURRENT_SEASON_ID;
    const isLive = s.is_current;
    return `<div class="item ${isActive ? 'active' : ''}" onclick="selectSeason(${s.id})">
      <span>${_esc(s.name)}${isActive ? ' ✓' : ''}</span>
      ${isLive ? '<span class="badge-live">נוכחית</span>' : ''}
    </div>`;
  }).join('');

  const addNew = isAdmin() ? `
    <div class="divider"></div>
    <div class="item add-new" onclick="promptNewSeason()">+ פתיחת עונה חדשה</div>
  ` : '';

  el.innerHTML = `
    <button class="season-btn ${past ? 'past' : ''}" onclick="toggleSeasonMenu(event)">
      📅 ${_esc(curName)} ▾
    </button>
    <div class="season-menu">
      ${items}
      ${addNew}
    </div>
  `;

  // סימון ויזואלי של body כשבעונה ישנה
  document.body.classList.toggle('past-season', past);
}

function toggleSeasonMenu(e) {
  e.stopPropagation();
  document.getElementById('season_selector').classList.toggle('open');
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('.season-selector')) {
    const s = document.getElementById('season_selector');
    if (s) s.classList.remove('open');
  }
});

async function selectSeason(id) {
  if (id === CURRENT_SEASON_ID) { document.getElementById('season_selector').classList.remove('open'); return; }
  const target = SEASONS.find(s => s.id === id);
  const live = SEASONS.find(s => s.is_current);
  // אזהרה אם עוברים לעונה שאינה הנוכחית
  if (target && !target.is_current) {
    const okSwitch = confirm(
      `⚠️ אתה עובר לעונת "${target.name}" — עונה שאינה נוכחית.\n\n` +
      `העונה הנוכחית היא "${live ? live.name : '—'}".\n` +
      `כל עריכה שתבצע בעונה הזו תשפיע על נתונים משנים קודמות.\n\n` +
      `להמשיך?`
    );
    if (!okSwitch) { document.getElementById('season_selector').classList.remove('open'); return; }
  }
  CURRENT_SEASON_ID = id;
  localStorage.setItem('seminar_selected_season', id);
  document.getElementById('season_selector').classList.remove('open');
  renderSeasonSelector();
  await reloadData();
}

async function promptNewSeason() {
  if (!isAdmin()) { toast('רק מנהל יכול לפתוח עונה חדשה', 'warn'); return; }
  // שם ברירת מחדל = העונה הבאה לפי סדר אלפבית עברי
  const HEB_YEARS = ['תשפ"ז','תשפ"ח','תשפ"ט','תש"ץ','תשצ"א','תשצ"ב','תשצ"ג','תשצ"ד','תשצ"ה','תשצ"ו','תשצ"ז','תשצ"ח','תשצ"ט'];
  const existingNames = new Set(SEASONS.map(s => s.name));
  const suggested = HEB_YEARS.find(y => !existingNames.has(y)) || '';
  const currentName = SEASONS.find(s => s.is_current)?.name || '';

  // שלב 1 — הסבר + אישור להמשיך
  if (!confirm(
    `פתיחת עונה חדשה\n\n` +
    `⚠️ זרימה: תתבקש קודם לבחור קובץ תלמידות תקין. בלי קובץ תקין, העונה לא תיווצר.\n\n` +
    `מה יועתק מעונת "${currentName}": סמינרים + מוסדות.\n` +
    `מה לא: תלמידות + רישומים + שיבוצים + אחים (יטענו מהקובץ).\n\n` +
    `להמשיך?`
  )) return;

  // שלב 2 — בחירת קובץ
  const file = await _pickFile('.xlsx,.xls');
  if (!file) { toast('בוטל', 'info'); return; }

  toast('קורא קובץ...');
  let studentsRows;
  try {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    studentsRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  } catch (err) { toast('שגיאה בקריאת הקובץ: ' + err.message, 'warn'); return; }

  // ולידציה בסיסית — לפחות שורת כותרת סבירה + לפחות שורת נתונים אחת
  const headerRow = _findStudentsHeaderRow(studentsRows);
  const dataRows = studentsRows.slice(headerRow + 1).filter(r => r.some(c => String(c).trim()));
  if (!dataRows.length) { toast('הקובץ ריק או לא תקין — העונה לא נוצרה', 'warn'); return; }
  const validCount = dataRows.filter(r => {
    const d = String(r[0] || '').replace(/\D/g, '');
    return d.length >= 6;
  }).length;
  if (!validCount) { toast('לא נמצאו תלמידות תקינות בקובץ — העונה לא נוצרה', 'warn'); return; }

  // שלב 3 — שם עונה
  const name = prompt(`נמצאו ${validCount} תלמידות תקינות בקובץ.\n\nשם העונה החדשה:`, suggested);
  if (!name || !name.trim()) { toast('בוטל', 'info'); return; }
  if (SEASONS.some(s => s.name === name.trim())) { toast('שם עונה כבר קיים', 'warn'); return; }

  // שלב 4 — אישור סופי
  if (!confirm(
    `לפתוח עונת "${name.trim()}" ולטעון אליה ${validCount} תלמידות?\n\n` +
    `העונה תהפוך לעונה הנוכחית. לא ניתן לבטל אחרי זה.`
  )) { toast('בוטל', 'info'); return; }

  // שלב 5 — יצירה + טעינה
  toast('יוצר עונה...');
  const { data: newSeasonId, error: rpcErr } = await sb.rpc('create_new_season', { new_name: name.trim() });
  if (rpcErr) { toast('שגיאה ביצירת העונה: ' + rpcErr.message, 'warn'); return; }

  // עדכון ה־client שהעונה החדשה היא העכשווית — כדי שהטעינה תיכנס אליה
  CURRENT_SEASON_ID = newSeasonId;
  localStorage.setItem('seminar_selected_season', newSeasonId);

  toast('טוען תלמידות לעונה החדשה...');
  // משתמש במצב 'add' כי העונה חדשה וריקה (אין מה למחוק)
  try {
    await processLoadStudents(studentsRows, file.name, 'add', { skipConfirm: true });
  } catch (err) {
    console.error(err);
    alert('העונה נוצרה והפכה לנוכחית, אבל טעינת התלמידות נכשלה:\n' + err.message +
      '\n\nאפשר לטעון את הקובץ שוב דרך "טען מקור" (מצב הוספה).');
    location.reload();
    return;
  }
  // processLoadStudents כבר עושה location.reload() בסוף
}

function _pickFile(accept) {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = accept || '';
    inp.style.display = 'none';
    document.body.appendChild(inp);
    let settled = false;
    const cleanup = () => {
      if (inp.parentNode) inp.parentNode.removeChild(inp);
      window.removeEventListener('focus', onFocusBack);
    };
    inp.onchange = (e) => {
      if (settled) return;
      settled = true;
      const f = e.target.files[0] || null;
      cleanup();
      resolve(f);
    };
    // fallback אם המשתמש סוגר את הבוחר בלי בחירה (החלון חוזר אבל change לא נורה)
    const onFocusBack = () => {
      setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(null);
      }, 500);
    };
    window.addEventListener('focus', onFocusBack);
    inp.click();
  });
}

async function loadSeasons() {
  const { data, error } = await sb.from('seasons').select('*').order('sort_order');
  // בלי עונה אין טעינה: אחרת הטבלה הייתה טוענת את כל העונות יחד וכותבת בלי עונה
  if (error) throw new Error('שגיאה בטעינת העונות: ' + error.message);
  if (!data || !data.length) throw new Error('לא הוגדרה אף עונה במערכת');
  SEASONS = data;
  const currentRow = SEASONS.find(s => s.is_current);
  IS_CURRENT_SEASON_ID = currentRow ? currentRow.id : (SEASONS[0] && SEASONS[0].id);
  // CURRENT_SEASON_ID נטען מ־localStorage, ברירת מחדל = העונה הנוכחית
  const saved = parseInt(localStorage.getItem('seminar_selected_season'));
  if (saved && SEASONS.find(s => s.id === saved)) {
    CURRENT_SEASON_ID = saved;
  } else {
    CURRENT_SEASON_ID = IS_CURRENT_SEASON_ID;
  }
}

function byId(arr, key) {
  const m = {};
  arr.forEach(x => {
    const k = x[key];
    if (!m[k]) m[k] = [];
    m[k].push(x);
  });
  return m;
}

function buildRows() {
  const regByGirl = byId(DATA.registrations, 'girl_id');
  const plcByGirl = byId(DATA.placements, 'girl_id');
  const sibByGirl = byId(DATA.siblings, 'girl_id');
  const semById = {};
  DATA.seminars.forEach(s => { semById[s.id] = s; });
  const schoolById = {};
  DATA.source_schools.forEach(s => { schoolById[s.id] = s; });
  // חיפוש מוסד לפי קוד — לקישור אחים → קטגוריה
  const schoolByCode = {};
  DATA.source_schools.forEach(s => {
    if (s.institution_code) schoolByCode[s.institution_code] = s;
  });

  // בנות בארכיון (הועברו בייבוא) לא בטבלה הראשית — ב-ARCHIVED_ROWS, מוצגות רק דרך המתג
  const _all = DATA.girls.map(g => {
    const regs = regByGirl[g.id] || [];
    const pref1 = regs.find(r => r.preference_order === 'pref_1') || {};
    const pref2 = regs.find(r => r.preference_order === 'pref_2') || {};
    const adv = regs.find(r => r.preference_order === 'advance') || {};
    const plc = (plcByGirl[g.id] || [])[0] || {};
    const school = schoolById[g.source_school_id] || {};
    const pref1Sem = semById[pref1.seminar_id]?.name || '';
    const pref2Sem = semById[pref2.seminar_id]?.name || '';
    const advSem   = semById[adv.seminar_id]?.name || '';
    const plcSem   = semById[plc.seminar_id]?.name || '';

    // --- חישוב מוסדות אחים ---
    const sibs = sibByGirl[g.id] || [];
    const codes = [...new Set(sibs.map(s => s.institution_code).filter(Boolean))];
    // מצא שם לכל קוד: עדיפות למוסד ב־source_schools, fallback לטקסט מ־siblings
    const sibInstNames = codes.map(code => {
      const s = schoolByCode[code];
      if (s) return s.name;
      const sib = sibs.find(x => x.institution_code === code);
      return sib?.institution_name || code;
    });
    const sibCategories = [...new Set(codes.map(code => {
      const s = schoolByCode[code];
      return s ? s.sector : null;
    }).filter(Boolean))];
    const sibDisplay = sibInstNames.length === 0 ? ''
      : sibInstNames.length <= 2 ? sibInstNames.join(', ')
      : `${sibInstNames[0]}, +${sibInstNames.length - 1} עוד`;

    return {
      ...g,
      full_name: [g.family_name, g.first_name].filter(Boolean).join(' '),
      source_school_name: school.name || '',
      source_school_code: school.institution_code || '',
      sector_bucket: school.sector || '',
      pref_1: pref1Sem,
      pref_1_response: pref1.response || '',
      pref_1_class: pref1.class_type || '',
      pref_2: pref2Sem,
      pref_2_response: pref2.response || '',
      pref_2_class: pref2.class_type || '',
      advance_seminar: advSem,
      placement_seminar: plcSem,
      placement_status: plc.status || '',
      placement_note: plc.notes || '',
      parent_letter_sent_at: plc.parent_letter_sent_at || null,
      siblings: sibs,
      sibling_institutions: sibInstNames,      // array — לסינון
      sibling_categories: sibCategories,       // array — לסינון עליון
      sibling_inst_display: sibDisplay,        // לתצוגה בתא
      sibling_count: codes.length,
      _regs: regs,
      _plc: plc,
    };
  });
  ROWS = _all.filter(r => !r.is_archived);
  ARCHIVED_ROWS = _all.filter(r => r.is_archived)
    .sort((a, b) => HE_CMP(`${a.family_name || ''} ${a.first_name || ''}`, `${b.family_name || ''} ${b.first_name || ''}`));
  const cnt = document.getElementById('archived_count');
  if (cnt) cnt.textContent = `(${ARCHIVED_ROWS.length})`;
}

// בנות בארכיון שתואמות לחיפוש החופשי (שם / ת.ז / טלפון). שאר הסינונים לא חלים עליהן.
function _archivedMatching() {
  const q = (document.getElementById('q')?.value || '').trim().toLowerCase();
  if (!q) return ARCHIVED_ROWS;
  return ARCHIVED_ROWS.filter(r =>
    [r.family_name, r.first_name, `${r.family_name || ''} ${r.first_name || ''}`, `${r.first_name || ''} ${r.family_name || ''}`,
     r.national_id, r.mother_phone, r.father_phone]
      .some(v => v && String(v).toLowerCase().includes(q)));
}

function badge(text, kind='neutral') {
  if (!text) return '';
  const k = {
    'חיובי': 'good', 'שיבוץ בהסכמה': 'good',
    'שלילי': 'bad', 'שיבוץ ללא הסכמה': 'bad',
    'ספק': 'warn', 'אין תשובה': 'neutral', 'ללא מענה': 'neutral',
    'מקדמת': 'warn', 'לבירור': 'warn', 'ועדת רבנים': 'warn',
    'הסכמת הורים בלבד': 'warn', 'הסכמת סמינר בלבד': 'warn',
  }[text] || kind;
  return `<span class="badge ${k}">${_esc(text)}</span>`;
}

