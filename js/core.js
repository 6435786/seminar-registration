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
    // מיון קבוע לפי id — בלי זה הדפים עלולים לדלג על שורה או להכפיל אותה אם מישהו כותב באמצע
    let q = sb.from(table).select(columns).order('id', { ascending: true }).range(from, from + pageSize - 1);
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
  _rememberSeasonChoice(id);
  document.getElementById('season_selector').classList.remove('open');
  renderSeasonSelector();
  await reloadData();
}

// בחירה מפורשת נשמרת בדפדפן רק כשהיא עונה *שאינה* הנוכחית.
// אחרת, כשתיפתח עונה חדשה הדפדפן היה ממשיך להציג את הישנה עד שבוחרים ידנית.
function _rememberSeasonChoice(id) {
  if (id === IS_CURRENT_SEASON_ID) localStorage.removeItem('seminar_selected_season');
  else localStorage.setItem('seminar_selected_season', id);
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
  IS_CURRENT_SEASON_ID = newSeasonId;
  localStorage.removeItem('seminar_selected_season');   // העונה החדשה היא הנוכחית — אין מה לנעול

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
  if (saved && saved !== IS_CURRENT_SEASON_ID && SEASONS.find(s => s.id === saved)) {
    CURRENT_SEASON_ID = saved;
  } else {
    CURRENT_SEASON_ID = IS_CURRENT_SEASON_ID;
    localStorage.removeItem('seminar_selected_season');   // בחירה ישנה של העונה הנוכחית — לא נועלים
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

// ============================================================
// כלים משותפים לכל המסכים (בריחת HTML, תאריכים, ניקוי ערכים, מסד, יומן, קבצים)
// ============================================================
function _esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const EMPTY_MARKER = '<ריקים>';
function uniq(arr) { return [...new Set(arr.filter(x => x != null && x !== ''))].sort((a,b)=>HE_CMP(String(a), String(b))); }
// מוסיף <ריקים> בראש אם יש ערכים ריקים
// תאריך היום לפי השעון המקומי (YYYY-MM-DD). toISOString נותן UTC, ובלילה זה אתמול.
function _localDateStr(d = new Date()) {
  const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

function uniqWithEmpty(arr) {
  const values = arr.map(x => (x == null || x === '') ? null : x);
  const hasEmpty = values.some(v => v === null);
  const unique = [...new Set(values.filter(v => v !== null))].sort((a,b)=>HE_CMP(String(a), String(b)));
  return hasEmpty ? [EMPTY_MARKER, ...unique] : unique;
}

// שם עמודה בעברית לפי המפתח (לשינויים שנרשמו מעריכה בטבלה: placement_status, pref_1...).
// אם אין עמודה כזו — המפתח עצמו.
function _colLabel(k) {
  if (AUDIT_FIELD_LABELS[k]) return AUDIT_FIELD_LABELS[k];
  const c = (typeof ALL_COLS !== 'undefined') && ALL_COLS.find(x => x.key === k);
  return c ? c.label : k;
}
// תוויות לשדות מסד כפי שהם נרשמים ביומן (שמות עמודות אמיתיים של girls / registrations / placements)
const AUDIT_FIELD_LABELS = {
  season_id: 'עונה', national_id: 'ת.ז', family_name: 'שם משפחה', first_name: 'שם פרטי',
  notes: 'הערה', sector: 'שיוך', community: 'קהילה', city: 'עיר',
  address_street: 'רחוב', address_number: 'בית',
  mother_name: 'שם אם', mother_phone: 'טלפון אם', mother_national_id: 'ת.ז אם',
  father_name: 'שם אב', father_phone: 'טלפון אב', father_national_id: 'ת.ז אב',
  email: 'מייל', inquiry_made: 'פניה', source_school_id: 'יסודי',
  seminar_id: 'סמינר', response: 'תשובה', class_type: 'א-ו', class_variant: 'מקבילה',
  preference_order: 'העדפה', status: 'סטטוס', is_final: 'סופי',
  parent_letter_sent_at: 'מכתב הורים נשלח', is_archived: 'בארכיון',
};
// עמודות שמותר לשחזר דרך "בטל פעולה" בהיסטוריה — לפי טבלה
const UNDOABLE_COLS = {
  girls: new Set(['national_id','first_name','family_name','source_school_id','sector','community',
    'address_street','address_number','city','mother_name','mother_national_id','mother_phone',
    'father_name','father_national_id','father_phone','email','notes','inquiry_made']),
  registrations: new Set(['seminar_id','response','class_type','class_variant','notes']),
  placements: new Set(['seminar_id','status','is_final','notes','parent_letter_sent_at']),
};

// --- עזרי כתיבה למסד: כל עדכון מאומת (שורה אחת לפחות נפגעה), כל הוספה מחזירה את השורה ---
function _seminarIdByName(name) {
  if (name == null || name === '') return null;
  const sem = (DATA.seminars || []).find(s => s.name === name);
  return sem ? sem.id : null;
}
async function _dbUpdate(table, id, fields) {
  const { data, error } = await sb.from(table).update(fields).eq('id', id).select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error('הפעולה נכשלה — הרשומה לא נמצאה או שאין הרשאה');
  return data[0];
}
async function _dbInsert(table, payload) {
  const { data, error } = await sb.from(table).insert(payload).select().single();
  if (error) throw error;
  return data;
}
// תיאור לרישום ביומן: תמיד מזהה הרשומה האמיתית (placements.id / registrations.id) ושמות עמודות של המסד.
// girl_id נוסף לערכים כדי שההיסטוריה תדע לאיזו בת זה שייך גם אם הרשומה נמחקה בינתיים.
function _auditDesc(table, record_id, action, oldV, newV) {
  return { table, record_id, action, old: oldV, new: newV };
}
async function _auditFromDesc(desc, actionOverride) {
  if (!desc) return;
  await auditLog(desc.table, desc.record_id, actionOverride || desc.action, desc.old, desc.new);
}

async function auditLog(table_name, record_id, action, old_value, new_value) {
  try {
    const { error } = await sb.from('audit_log').insert({
      table_name, record_id, action,
      old_value: old_value ? JSON.parse(JSON.stringify(old_value)) : null,
      new_value: new_value ? JSON.parse(JSON.stringify(new_value)) : null,
      // user_id לא נשלח: ברירת המחדל במסד היא auth.uid(), והמסד מסרב לרישום בשם משתמש אחר (migrate_45)
      season_id: CURRENT_SEASON_ID,
    });
    if (error) throw error;
  } catch (e) {
    // השינוי עצמו כבר נשמר — רק התיעוד נכשל. לא עוצרים, אבל גם לא שותקים.
    console.error('audit log failed:', e);
    toast('השינוי נשמר, אך הרישום בהיסטוריה נכשל', 'warn');
  }
}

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

// אימות ת.ז ישראלית — ספרת ביקורת (אלגוריתם רשמי). מקבל 5–9 ספרות (ריפוד אפסים), רווחים/מקפים מתעלמים.
function isValidIsraeliId(id) {
  if (id == null) return false;
  const s = String(id).replace(/[\s-]/g, '');
  if (!/^\d{5,9}$/.test(s)) return false;
  const padded = s.padStart(9, '0');
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let n = parseInt(padded[i], 10) * ((i % 2) + 1);
    if (n > 9) n -= 9;
    sum += n;
  }
  return sum % 10 === 0;
}

// תאריך + שעה בעברית (dd.mm.yy hh:mm). relative: "היום"/"אתמול" במקום התאריך.
function _fmtDateTime(ts, opts = {}) {
  if (!ts) return '';
  const d = new Date(ts);
  let datePart = d.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: '2-digit' });
  if (opts.relative) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const dDay = new Date(d); dDay.setHours(0, 0, 0, 0);
    const yDay = new Date(today); yDay.setDate(yDay.getDate() - 1);
    if (dDay.getTime() === today.getTime()) datePart = 'היום';
    else if (dDay.getTime() === yDay.getTime()) datePart = 'אתמול';
  }
  return datePart + ' ' + d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
}
const PREF_LABELS = { pref_1: 'העדפה 1', pref_2: 'העדפה 2', advance: 'מקדמת' };
// ערך מהיומן בצורה קריאה: שם סמינר/מוסד במקום מזהה, כן/לא, תאריך
function friendlyAuditValue(key, val) {
  if (val == null || val === '') return '(ריק)';
  if (key === 'seminar_id') {
    const sem = (DATA.seminars || []).find(s => s.id === val);
    return sem ? sem.name : (typeof val === 'string' && !/^\d+$/.test(val) ? val : `סמינר ${val}`);
  }
  if (key === 'source_school_id') {
    const s = (DATA.source_schools || []).find(x => x.id === val);
    return s ? s.name : `מוסד ${val}`;
  }
  if (key === 'preference_order') return PREF_LABELS[val] || val;
  if (key === 'parent_letter_sent_at') return _fmtDateTime(val);
  if (typeof val === 'boolean') return val ? '✓ כן' : '— לא';
  return String(val);
}

// בחירת קובץ (callback). אם המשתמש ביטל — לא קורה כלום.
function _pickFileSimple(accept, onFile) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = accept;
  inp.onchange = () => { const f = inp.files[0]; if (f) onFile(f); };
  inp.click();
}
// קריאת הגיליון הראשון של קובץ אקסל למערך שורות (כל שורה = מערך תאים)
async function _readExcelRows(file) {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
}
// בחירת קובץ אקסל → שורות; שגיאת קריאה מוצגת כהודעה
function _pickExcelRows(onRows) {
  _pickFileSimple('.xlsx,.xls,.csv', async (file) => {
    try { onRows(await _readExcelRows(file), file); }
    catch (err) { console.error(err); toast('שגיאה בקריאת הקובץ: ' + (err.message || err), 'warn'); }
  });
}

// הורדת קובץ אקסל: גיליון אחד, RTL, רוחב עמודות לפי התוכן
function _downloadXlsx({ rows, headers, sheet, filename, minW = 10, maxW = 60, freezeHeader = false }) {
  const ws = XLSX.utils.json_to_sheet(rows, { header: headers });
  ws['!views'] = [{ RTL: true }];
  ws['!cols'] = headers.map(h => {
    let maxLen = h.length;
    rows.forEach(r => { const v = String(r[h] ?? ''); if (v.length > maxLen) maxLen = v.length; });
    return { wch: Math.min(Math.max(maxLen + 4, minW), maxW) };
  });
  if (freezeHeader) ws['!freeze'] = { xSplit: 0, ySplit: 1 };
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, sheet.slice(0, 30));
  XLSX.writeFile(wb, filename, { bookType: 'xlsx', cellStyles: true });
}

// חלון קופץ אחיד: רקע כהה + קופסה ממורכזת (עיצוב ב-style.css: .popup-scrim / .popup-box).
// onBackdrop: 'close' (ברירת מחדל) | 'none' | פונקציה (למשל אישור לפני סגירה). מחזיר { scrim, pop, close }.
function openPopup(id, opts = {}) {
  const { width = 480, maxHeight = '90vh', zIndex = 2500, padding = '', scroll = false, popId = '', onBackdrop = 'close' } = opts;
  document.getElementById(id)?.remove();
  const scrim = document.createElement('div');
  scrim.id = id;
  scrim.className = 'popup-scrim';
  scrim.style.zIndex = zIndex;
  const pop = document.createElement('div');
  pop.className = 'popup-box';
  pop.style.maxWidth = width + 'px';
  pop.style.maxHeight = maxHeight;
  if (padding) pop.style.padding = padding;
  if (scroll) pop.style.overflowY = 'auto';
  if (popId) pop.id = popId;
  const close = () => scrim.remove();
  // סגירה רק כשהלחיצה גם התחילה על הרקע — סימון טקסט בתוך החלון ששוחרר בחוץ לא סוגר (ולא מאבד מה שלא נשמר)
  let downOnScrim = false;
  scrim.onmousedown = (e) => { downOnScrim = (e.target === scrim); };
  scrim.onclick = (e) => {
    if (e.target !== scrim || !downOnScrim) return;
    if (typeof onBackdrop === 'function') onBackdrop();
    else if (onBackdrop === 'close') close();
  };
  scrim.appendChild(pop);
  document.body.appendChild(scrim);
  return { scrim, pop, close };
}
