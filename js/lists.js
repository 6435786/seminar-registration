// ============================================================
// ניהול רשימות — דשבורד לניהול ערכים
// ============================================================
const LIST_TABS = [
  { table: 'list_affiliations', label: 'שיוך',              usedIn: { table: 'girls',        field: 'sector' },
    fields: [{ key: 'value', label: 'ערך', type: 'text' }] },
  { table: 'list_responses',    label: 'תשובות',            usedIn: { table: 'registrations', field: 'response' },
    fields: [{ key: 'value', label: 'ערך', type: 'text' }] },
  { table: 'list_statuses',     label: 'סטטוסים',           usedIn: { table: 'placements',   field: 'status' },
    fields: [{ key: 'value', label: 'ערך', type: 'text' }] },
  { table: 'list_institution_categories', label: 'קטגוריות מוסד', usedIn: { table: 'source_schools', field: 'sector' },
    fields: [{ key: 'value', label: 'ערך', type: 'text' }] },
  { table: 'seminars',          label: 'סמינרים',           isEntity: true, sortField: 'name',
    fields: [
      { key: 'name',             label: 'שם',         type: 'text' },
      { key: 'institution_code', label: 'סמל',        type: 'text' },
      { key: 'category',         label: 'קטגוריה',    type: 'enum', valuesRef: 'ENUM_INST_CAT' },
      { key: 'contact_title',    label: 'תואר',       type: 'text', group: 'contact' },
      { key: 'contact_name',     label: 'איש קשר',    type: 'text', group: 'contact' },
      { key: 'contact_role',     label: 'תפקיד',      type: 'text', group: 'contact' },
      { key: 'contact_phone',    label: 'טלפון',      type: 'text', group: 'contact' },
      { key: 'contact_email',    label: 'מייל',       type: 'text', group: 'contact' },
      { key: 'office_email',     label: 'מייל משרד',  type: 'text', group: 'contact' },
      { key: 'secondary_email',  label: 'מייל נוסף',  type: 'text', group: 'contact' },
    ] },
  { table: 'source_schools',    label: 'מוסדות',            isEntity: true, sortField: 'name',
    fields: [
      { key: 'name',             label: 'שם',         type: 'text' },
      { key: 'usable_name',      label: 'שם שימושי',  type: 'text' },
      { key: 'is_elementary',    label: 'מוסד יסודי', type: 'bool' },
      { key: 'institution_code', label: 'סמל',        type: 'text' },
      { key: 'sector',           label: 'קטגוריה',    type: 'enum', valuesRef: 'ENUM_INST_CAT' },
      { key: 'gender',           label: 'בנות/בנים',  type: 'enum', values: ['בנות', 'בנים'] },
      { key: 'contact_title',      label: 'תואר',     type: 'text', group: 'contact' },
      { key: 'contact_first_name', label: 'פרטי',     type: 'text', group: 'contact' },
      { key: 'contact_last_name',  label: 'משפחה',    type: 'text', group: 'contact' },
      { key: 'contact_role',     label: 'תפקיד',      type: 'text', group: 'contact' },
      { key: 'contact_phone',    label: 'טלפון',      type: 'text', group: 'contact' },
      { key: 'contact_email',    label: 'מייל מנהלת', type: 'text', group: 'contact' },
      { key: 'office_email',     label: 'מייל משרד',  type: 'text', group: 'contact' },
      { key: 'secondary_email',  label: 'מייל נוסף',  type: 'text', group: 'contact' },
      { key: 'address_street',   label: 'רחוב',       type: 'text', group: 'address' },
      { key: 'address_number',   label: 'מס\'',       type: 'text', group: 'address' },
      { key: 'city',             label: 'עיר',        type: 'text', group: 'address' },
    ] },
  { table: 'contacts',          label: 'אנשי קשר',          isEntity: true, sortField: 'name',
    fields: [
      { key: 'title', label: 'תואר',    type: 'text' },
      { key: 'name',  label: 'שם',      type: 'text' },
      { key: 'role',  label: 'תפקיד',   type: 'text' },
      { key: 'phone', label: 'טלפון',   type: 'text' },
      { key: 'email', label: 'מייל',    type: 'text' },
      { key: 'notes', label: 'הערות',   type: 'text' },
    ] },
  { table: 'form_templates',    label: 'טפסי דוא"ל',         isEntity: true, sortField: 'sort_order',
    fields: [
      { key: 'name',           label: 'שם הטופס',    type: 'text' },
      { key: 'slug',           label: 'מזהה',        type: 'text', readonly: true },
      { key: 'recipient_kind', label: 'סוג נמען',    type: 'enum', values: ['parents','seminar','source_school'], readonly: true },
      { key: 'description',    label: 'הסבר',        type: 'text' },
      { key: '_edit_content',  label: 'טקסט המכתב',  type: 'edit_sections' },
      { key: 'show_in_picker', label: 'הצג',         type: 'bool' },
    ] },
  // טאב מיוחד — לא רשימה רגילה אלא ממשק ייבוא בנות מ־xlsx (admin + super_admin)
  { table: '__girls_import__', label: '📥 ייבוא בנות', isCustom: true, requireAdmin: true },
];

// סכמת ה־xlsx של ייבוא בנות — מפת עמודות → שדות DB
const GIRLS_IMPORT_COLS = [
  { header: 'ת.ז.',         dbField: 'national_id',       required: true,  validate: 'israeli_id' },
  { header: 'שם פרטי',      dbField: 'first_name',        required: true },
  { header: 'שם משפחה',     dbField: 'family_name',       required: true },
  { header: 'שיוך',         dbField: 'sector',            validate: 'enum_affiliation' },
  { header: 'קהילה',        dbField: 'community' },
  { header: 'בית ספר מקור', dbField: 'source_school_id',  validate: 'school_lookup' },
  { header: 'רחוב',         dbField: 'address_street' },
  { header: 'מספר בית',     dbField: 'address_number' },
  { header: 'שם אם',        dbField: 'mother_name' },
  { header: 'ת.ז. אם',      dbField: 'mother_national_id', validate: 'israeli_id_optional' },
  { header: 'טלפון אם',     dbField: 'mother_phone',      validate: 'phone' },
  { header: 'שם אב',        dbField: 'father_name' },
  { header: 'ת.ז. אב',      dbField: 'father_national_id', validate: 'israeli_id_optional' },
  { header: 'טלפון אב',     dbField: 'father_phone',      validate: 'phone' },
  { header: 'מייל',         dbField: 'email',             validate: 'email' },
  { header: 'הערות',        dbField: 'notes' },
];

const LIST_EDIT_MODE = {}; // per table: boolean
const LIST_SORT = {};       // per table: { field: string, dir: 1 | -1 }

let _activeListTab = 0;

function toggleListSort(table, field) {
  const cur = LIST_SORT[table];
  if (cur && cur.field === field) {
    LIST_SORT[table] = { field, dir: cur.dir === 1 ? -1 : 1 };
  } else {
    LIST_SORT[table] = { field, dir: 1 };
  }
  renderManageLists();
}

async function openManageLists() {
  _activeListTab = 0;
  CURRENT_MODAL = null;
  await renderManageLists();
  document.getElementById('modal').classList.add('open');
}

function _getEnumByRef(ref) {
  if (ref === 'ENUM_INST_CAT') return ENUM_INST_CAT;
  if (ref === 'ENUM_SECTOR')   return ENUM_SECTOR;
  return [];
}

// מחזיר את רשימת הטאבים שמוצגת בפועל למשתמש הנוכחי (סינון לפי הרשאה)
function _getVisibleListTabs() {
  return LIST_TABS.filter(t =>
    (!t.requireSuperAdmin || isSuperAdmin()) &&
    (!t.requireAdmin || isAdmin())
  );
}

async function renderManageLists() {
  const visibleTabs = _getVisibleListTabs();
  // ודא ש־_activeListTab בטווח (אם המשתמש איבד הרשאה)
  if (_activeListTab >= visibleTabs.length) _activeListTab = 0;
  const tab = visibleTabs[_activeListTab];

  // טאב מיוחד (לא רשימה רגילה — render אחר לגמרי)
  if (tab.isCustom) {
    const tabsHtml = visibleTabs.map((t, i) =>
      `<button class="list-tab ${i === _activeListTab ? 'active' : ''}" onclick="setListTab(${i})">${t.label}</button>`
    ).join('');
    document.getElementById('modal_body').innerHTML = `
      <div class="modal-header">
        <div style="flex:1">
          <h2>📂 רשימות</h2>
          <div class="subtitle">הוספה, עריכה, סידור ומחיקה של ערכי הרשימות</div>
        </div>
        <button class="close" onclick="closeModal()" title="סגור">×</button>
      </div>
      <div class="modal-body">
        <div class="list-tabs">${tabsHtml}</div>
        <div id="custom_tab_body"></div>
      </div>
    `;
    if (tab.table === '__girls_import__') {
      renderGirlsImport();
    }
    return;
  }

  const editing = !!LIST_EDIT_MODE[tab.table];

  // שליפה
  const sortField = tab.sortField || 'sort_order';
  const { data: itemsRaw, error } = await sb.from(tab.table).select('*').order(sortField);
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }

  // סידור מקומי — מיון לפי כותרת שנלחצה (אם יש)
  let items = itemsRaw;
  const activeSort = LIST_SORT[tab.table];
  if (activeSort) {
    items = [...itemsRaw].sort((a, b) => {
      const va = a[activeSort.field], vb = b[activeSort.field];
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * activeSort.dir;
      return HE_CMP(String(va), String(vb)) * activeSort.dir;
    });
  }

  const tabsHtml = visibleTabs.map((t, i) =>
    `<button class="list-tab ${i === _activeListTab ? 'active' : ''}" onclick="setListTab(${i})">${t.label}</button>`
  ).join('');

  // כותרת טבלה דינמית לפי fields — עם מיון בלחיצה
  const hasOrderCol = !tab.isEntity;
  const headerCells = [];
  if (hasOrderCol) headerCells.push('<th style="width:80px">סדר</th>');
  tab.fields.forEach(f => {
    const isSorted = activeSort && activeSort.field === f.key;
    const arrow = isSorted ? (activeSort.dir === 1 ? ' ▲' : ' ▼') : '';
    headerCells.push(`<th style="cursor:pointer; user-select:none;" onclick="toggleListSort('${tab.table}','${f.key}')" title="לחץ למיון">${f.label}${arrow}</th>`);
  });
  if (!tab.isEntity) headerCells.push('<th style="width:100px">מצב</th>');
  headerCells.push('<th style="width:80px"></th>');  // מחיקה
  const tableHeader = '<tr>' + headerCells.join('') + '</tr>';

  // שורות
  const rowsHtml = items.map((item, idx) => {
    const cells = [];

    if (hasOrderCol) {
      cells.push(`<td class="order-cell">
        <button class="mini-btn" ${idx === 0 ? 'disabled' : ''} onclick="moveListItem('${tab.table}', ${item.id}, -1)">⬆</button>
        <button class="mini-btn" ${idx === items.length - 1 ? 'disabled' : ''} onclick="moveListItem('${tab.table}', ${item.id}, 1)">⬇</button>
      </td>`);
    }

    tab.fields.forEach(f => {
      // שדות מיוחדים (לא בעמודה רגילה)
      if (f.type === 'extra_contacts') {
        const arr = Array.isArray(item.extra_contacts) ? item.extra_contacts : [];
        const cnt = arr.length;
        const badge = cnt
          ? `<span style="background:#0ea5e9; color:white; padding:2px 8px; border-radius:999px; font-size:12px; font-weight:600;">${cnt}</span>`
          : `<span style="color:var(--muted)">—</span>`;
        const btn = editing
          ? `<button class="mini-btn" onclick="openExtraContacts('${tab.table}', ${item.id})" title="נהל אנשי קשר נוספים">✎</button>`
          : '';
        cells.push(`<td class="val-cell" style="text-align:center;">${badge} ${btn}</td>`);
        return;
      }
      if (f.type === 'template_file') {
        const has = !!item.file_path;
        const display = has
          ? `<span title="${_esc(item.file_name || '')}" style="color:var(--accent);">✓ ${_esc(item.file_name || 'הועלה')}</span>`
          : `<span style="color:var(--muted)">לא הועלה</span>`;
        const actions = editing
          ? `<button class="mini-btn" onclick="uploadTemplateFile(${item.id})" title="העלה/החלף קובץ">📤</button>` +
            (has ? ` <button class="mini-btn" onclick="downloadTemplateFile(${item.id})" title="הורד קובץ">📥</button>` : '')
          : (has ? `<button class="mini-btn" onclick="downloadTemplateFile(${item.id})" title="הורד קובץ">📥</button>` : '');
        cells.push(`<td class="val-cell" style="text-align:center;">${display} ${actions}</td>`);
        return;
      }
      if (f.type === 'edit_sections') {
        const has = !!(item.content_json && item.content_json.sections);
        const display = has
          ? `<span style="color:var(--accent); font-weight:600; font-size:11px;">${Object.keys(item.content_json.sections).length} קטעים</span>`
          : `<span style="color:var(--muted); font-size:11px;">ברירת מחדל</span>`;
        cells.push(`<td class="val-cell" style="text-align:center; padding:6px;">
          <button onclick="openTemplateEditor(${item.id}); return false;" title="פתח עורך מלא של טקסט המכתב"
            style="background:linear-gradient(135deg, #0ea5e9, #0284c7); color:white; border:0; padding:8px 18px; border-radius:8px; cursor:pointer; font-family:inherit; font-size:13px; font-weight:600; box-shadow:0 2px 6px rgba(2,132,199,0.3); display:inline-flex; align-items:center; gap:6px;">
            ✎ ערוך טקסטים
          </button>
          <div style="margin-top:3px;">${display}</div>
        </td>`);
        return;
      }
      if (f.type === 'bool') {
        const checked = !!item[f.key];
        if (editing && !f.readonly) {
          cells.push(`<td class="val-cell editing" style="text-align:center;">
            <input type="checkbox" ${checked ? 'checked' : ''}
              onchange="saveListField('${tab.table}', ${item.id}, '${f.key}', this.checked, ${!checked})"
              style="width:18px; height:18px; cursor:pointer;">
          </td>`);
        } else {
          cells.push(`<td class="val-cell" style="text-align:center;">${checked ? '✓' : '<span style="color:var(--muted)">—</span>'}</td>`);
        }
        return;
      }
      // שדות רגילים (text / enum)
      const val = item[f.key];
      if (!editing || f.readonly) {
        cells.push(`<td class="val-cell">${val == null || val === '' ? '<span style="color:var(--muted)">—</span>' : _esc(val)}</td>`);
      } else {
        if (f.type === 'enum') {
          const values = f.values ? f.values : _getEnumByRef(f.valuesRef);
          cells.push(`<td class="val-cell editing">
            <select data-old="${_esc(val || '')}" onchange="saveListField('${tab.table}', ${item.id}, '${f.key}', this.value, this.dataset.old)">
              <option value=""></option>
              ${values.map(v => `<option value="${_esc(v)}" ${v === val ? 'selected' : ''}>${_esc(v)}</option>`).join('')}
            </select>
          </td>`);
        } else {
          cells.push(`<td class="val-cell editing">
            <input type="text" value="${_esc(val || '')}" data-old="${_esc(val || '')}"
              onblur="saveListField('${tab.table}', ${item.id}, '${f.key}', this.value, this.dataset.old)"
              onkeydown="if(event.key==='Enter')this.blur();if(event.key==='Escape'){this.value=this.dataset.old;this.blur();}">
          </td>`);
        }
      }
    });

    if (!tab.isEntity) {
      cells.push(`<td style="text-align:center;">
        <button class="mini-btn" onclick="toggleListItemActive('${tab.table}', ${item.id}, ${item.is_active})">${item.is_active ? 'השבת' : 'הפעל'}</button>
      </td>`);
    }

    cells.push(`<td style="text-align:center;">
      <button class="mini-btn danger" onclick="deleteListRow('${tab.table}', ${item.id})" title="מחק">×</button>
    </td>`);

    const rowClass = (!tab.isEntity && !item.is_active) ? 'inactive' : '';
    return `<tr data-id="${item.id}" class="${rowClass}">${cells.join('')}</tr>`;
  }).join('');

  const addLabel = tab.isEntity
    ? (tab.table === 'seminars' ? '+ הוסף סמינר' : '+ הוסף מוסד')
    : '+ הוסף ערך';

  const sortBtn = !tab.isEntity
    ? `<button class="cancel-btn" onclick="sortListAlpha('${tab.table}')">מיין א-ב</button>`
    : '';

  const importBtn = `<button class="cancel-btn" onclick="triggerImportList('${tab.table}')">📥 ייבוא מאקסל</button>`;
  const exportBtn = `<button class="cancel-btn" onclick="exportListToExcel('${tab.table}')">📤 יצוא לאקסל</button>`;

  const editBtnClass = editing ? 'save-btn' : 'cancel-btn';
  const editBtnLabel = editing ? '✓ סיים עריכה' : '✎ מצב עריכה';
  // בטאב טפסים — אין צורך ב"מצב עריכה" כי כל שינוי נעשה דרך עורך התבניות הייעודי
  const isTemplatesTab = tab.table === 'form_templates';

  document.getElementById('modal_body').innerHTML = `
    <div class="modal-header">
      <div style="flex:1">
        <h2>📂 רשימות</h2>
        <div class="subtitle">הוספה, עריכה, סידור ומחיקה של ערכי הרשימות</div>
      </div>
      <button class="close" onclick="closeModal()" title="סגור">×</button>
    </div>
    <div class="modal-body">
      <div class="list-tabs">${tabsHtml}</div>

      <div class="form-section" style="padding: 12px 14px;">
        <div style="display:flex; gap:8px; margin-bottom:12px; align-items:center; flex-wrap:wrap;">
          ${isTemplatesTab ? '' : `<button class="${editBtnClass}" onclick="toggleListEditMode('${tab.table}')">${editBtnLabel}</button>`}
          <button class="save-btn" onclick="addListItem('${tab.table}')">${addLabel}</button>
          ${sortBtn}
          ${isTemplatesTab ? '' : importBtn}
          ${isTemplatesTab ? '' : exportBtn}
          <span style="margin-right:auto; color: var(--muted); font-size: 13px;">${items.length} פריטים${editing ? ' · מצב עריכה דלוק' : ''}</span>
        </div>
        ${isTemplatesTab ? `<div style="background:#f0f9ff; border:1px solid #7dd3fc; border-radius:6px; padding:8px 12px; margin-bottom:12px; color:var(--deep); font-size:12px;">
          💡 לעריכת טקסטי המכתבים — לחץ על <b>"✎ ערוך טקסטים"</b> בכל שורה. עורך מלא ייפתח עם כל קטעי המכתב.
        </div>` : ''}
        <table style="width:100%; font-size:14px;" class="${editing && !isTemplatesTab ? 'list-editing' : ''}">
          <thead>${tableHeader}</thead>
          <tbody>${rowsHtml || `<tr><td colspan="${tab.fields.length + 3}" style="text-align:center;color:var(--muted);padding:20px">אין פריטים</td></tr>`}</tbody>
        </table>
      </div>
    </div>
  `;
}

function toggleListEditMode(table) {
  LIST_EDIT_MODE[table] = !LIST_EDIT_MODE[table];
  renderManageLists();
}

// ============================================================
// יצוא לאקסל מרשימות
// ============================================================
async function exportListToExcel(table) {
  const tab = LIST_TABS.find(t => t.table === table);
  if (!tab) return;
  const { data, error } = await sb.from(table).select('*');
  if (error) { toast('שגיאה ביצוא: ' + error.message, 'warn'); return; }
  if (!data || !data.length) { toast('אין נתונים ליצוא', 'warn'); return; }

  // רק שדות התצוגה (לא id/timestamps — כדי שיצוא→יבוא יעבוד נקי)
  const cols = tab.fields.map(f => ({ key: f.key, label: f.label }));
  const rows = data.map(item => {
    const r = {};
    cols.forEach(c => { r[c.label] = item[c.key] == null ? '' : item[c.key]; });
    return r;
  });

  const headers = cols.map(c => c.label);
  const ws = XLSX.utils.json_to_sheet(rows, { header: headers });

  // RTL — גם ברמת sheet וגם ברמת workbook
  ws['!views'] = [{ RTL: true }];

  // רוחב עמודות מותאם לתוכן
  ws['!cols'] = cols.map((c) => {
    let maxLen = c.label.length;
    rows.forEach(r => {
      const v = String(r[c.label] ?? '');
      if (v.length > maxLen) maxLen = v.length;
    });
    // הוספת הפרש קטן ל־RTL + שפה עברית (כי התווים רחבים יותר)
    return { wch: Math.min(Math.max(maxLen + 4, 10), 60) };
  });

  const wb = XLSX.utils.book_new();
  // RTL ברמת ה־workbook (SheetJS זקוק לזה לפעמים)
  wb.Workbook = { Views: [{ RTL: true }] };

  XLSX.utils.book_append_sheet(wb, ws, tab.label.slice(0, 30));
  const ts = _localDateStr();
  // cellStyles כדי לוודא שה־!cols נשמרים בפלט
  XLSX.writeFile(wb, `${tab.label}_${ts}.xlsx`, { bookType: 'xlsx', cellStyles: true });
  toast(`יוצאו ${rows.length} פריטים ✓`);
}

// ============================================================
// ייבוא מאקסל לרשימות
// ============================================================
function triggerImportList(table) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.xlsx,.xls,.csv';
  inp.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const arrayBuf = await file.arrayBuffer();
      const wb = XLSX.read(arrayBuf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
      // rows[0] = headers, rows[1..] = data. גם אם אין header — נזהה שורה ראשונה רלוונטית.
      openImportDialog(table, rows, file.name);
    } catch (err) {
      toast('שגיאה בקריאת הקובץ: ' + err.message, 'warn');
    }
  };
  inp.click();
}

function openImportDialog(table, rows, filename) {
  const tab = LIST_TABS.find(t => t.table === table);

  // זיהוי אם יש שורת כותרות (אם התא הראשון נראה כמו טקסט טקסטואלי ולא מספרי מותאם)
  // אסטרטגיה פשוטה: השתמש בשורה ראשונה כ־header, אלא אם התוכן שלה נראה כמו ערך (קצר ופשוט).
  // לבטחון — תן למשתמש לבחור.

  const parsedNoHdr = rows.filter(r => r.some(c => String(c).trim()));
  const previewRows = parsedNoHdr.slice(0, 8);

  const fieldOpts = tab.fields.map(f => `<option value="${f.key}">${f.label}</option>`).join('');
  const headerGuessRow = parsedNoHdr[0] || [];
  // זיהוי אוטומטי: אם בשורה הראשונה יש תא ששווה לשם של שדה (כמו בקובץ שהייצוא שלנו יוצר) — זו שורת כותרות
  const _fieldLabels = new Set(tab.fields.map(f => String(f.label).trim()));
  const looksLikeHeader = headerGuessRow.some(c => _fieldLabels.has(String(c == null ? '' : c).trim()));

  // ברירת מחדל: עמודות מפה אחת לאחת לפי fields של הטאב
  const colCount = Math.max(...parsedNoHdr.map(r => r.length), tab.fields.length);

  let mappingRow = '';
  for (let i = 0; i < colCount; i++) {
    // כשיש שורת כותרות — ממפים לפי שם העמודה בקובץ; אחרת לפי מיקום
    const hdrCell = String(headerGuessRow[i] == null ? '' : headerGuessRow[i]).trim();
    const byLabel = looksLikeHeader ? tab.fields.find(f => String(f.label).trim() === hdrCell) : null;
    const defaultField = looksLikeHeader ? (byLabel ? byLabel.key : '') : (tab.fields[i] ? tab.fields[i].key : '');
    const skipSel = `<option value="">— דלג —</option>`;
    mappingRow += `<td>
      <select class="imp-map" data-col="${i}">
        ${skipSel}
        ${tab.fields.map(f => `<option value="${f.key}" ${f.key === defaultField ? 'selected' : ''}>${f.label}</option>`).join('')}
      </select>
    </td>`;
  }

  const previewHtml = previewRows.map((r, ri) => {
    let tds = '';
    for (let i = 0; i < colCount; i++) tds += `<td>${_esc(String(r[i] || '').slice(0, 40))}</td>`;
    return `<tr>${tds}</tr>`;
  }).join('');

  document.getElementById('modal_body').innerHTML = `
    <div class="modal-header">
      <div style="flex:1">
        <h2>📥 ייבוא ל"${tab.label}"</h2>
        <div class="subtitle">קובץ: ${_esc(filename)} · ${parsedNoHdr.length} שורות נמצאו</div>
      </div>
      <button class="close" onclick="renderManageLists()" title="חזרה">×</button>
    </div>
    <div class="modal-body">
      <div class="form-section">
        <h3>מיפוי עמודות</h3>
        <div style="font-size: 13px; color: var(--muted); margin-bottom: 10px;">
          התאם כל עמודה בקובץ לשדה ברשימה. "דלג" = התעלם מהעמודה. אפשר לסמן את שורת הכותרות לדילוג.
        </div>
        <label style="display: flex; align-items: center; gap: 6px; margin-bottom: 8px;">
          <input type="checkbox" id="imp_has_header" ${looksLikeHeader ? 'checked' : ''}> השורה הראשונה היא כותרות (דלג עליה)${looksLikeHeader ? ' <span style="color:var(--muted); font-size:12px;">— זוהה אוטומטית</span>' : ''}
        </label>
        <table style="width:100%; font-size: 13px;" id="imp_preview">
          <thead><tr>${mappingRow}</tr></thead>
          <tbody>${previewHtml}</tbody>
        </table>
      </div>

      <div class="form-section">
        <h3>אופן ההוספה</h3>
        <div style="display: flex; gap: 10px; flex-direction: column;">
          <label><input type="radio" name="imp_mode" value="add" checked> <b>הוסף בלבד</b> — דלג על כפילויות (לפי ${!tab.isEntity ? 'ערך' : 'שם+סמל'})</label>
          <label><input type="radio" name="imp_mode" value="merge"> <b>הוסף ועדכן</b> — קיים יעודכן לפי הקובץ, חדש יתווסף</label>
          <label><input type="radio" name="imp_mode" value="replace"> <b>החלף הכל</b> — מחק את כל הקיים, הכנס את הקובץ בלבד ⚠️ (שימושי עם זהירות)</label>
        </div>
      </div>

      <div class="form-actions">
        <button class="cancel-btn" onclick="renderManageLists()">ביטול</button>
        <button class="save-btn" id="imp_go">ייבא</button>
      </div>
    </div>
  `;

  document.getElementById('imp_go').addEventListener('click', () => {
    const hasHeader = document.getElementById('imp_has_header').checked;
    const mapping = {};
    document.querySelectorAll('.imp-map').forEach(sel => {
      const col = parseInt(sel.dataset.col);
      const field = sel.value;
      if (field) mapping[col] = field;
    });
    const mode = document.querySelector('input[name="imp_mode"]:checked').value;

    if (Object.keys(mapping).length === 0) {
      toast('בחר לפחות עמודה אחת למיפוי', 'warn');
      return;
    }

    const dataRows = hasHeader ? parsedNoHdr.slice(1) : parsedNoHdr;
    // מיפוי סוגי שדות — לטיפול נכון בבוליאני (תיבת סימון) בייבוא
    const _fieldType = {};
    tab.fields.forEach(f => { _fieldType[f.key] = f.type; });
    const _TRUE_VALS = new Set(['true', '1', 'כן', '✓', 'v', 'x', 'yes', 'y', 'אמת', 'כ']);
    const records = dataRows.map(row => {
      const rec = {};
      Object.entries(mapping).forEach(([col, field]) => {
        const v = row[parseInt(col)];
        if (_fieldType[field] === 'bool') {
          // בוליאני: ריק = לא צוין (במיזוג לא דורס ערך קיים; בהוספה הופך ל־false); אחרת לפי טבלת ערכי-אמת
          const sv = String(v == null ? '' : v).trim().toLowerCase();
          rec[field] = sv === '' ? null : _TRUE_VALS.has(sv);
        } else {
          rec[field] = (v == null || v === '') ? null : (_cleanText(v) || null);
        }
      });
      return rec;
    }).filter(r => {
      // דרוש לפחות ערך ראשי
      const mainField = tab.isEntity ? 'name' : 'value';
      return r[mainField];
    });

    if (!records.length) {
      toast('לא נמצאו שורות עם נתונים תקינים', 'warn');
      return;
    }

    executeImport(table, records, mode);
  });
}

async function executeImport(table, records, mode) {
  const tab = LIST_TABS.find(t => t.table === table);
  let added = 0, updated = 0, skipped = 0, removed = 0;
  const failed = [];  // שורות שנכשלו (עדכון/הוספה) — מדווחות בסוף

  try {
    if (mode === 'replace') {
      if (!confirm(`⚠️ החלפה תמחק את כל הרשומות הקיימות (${tab.label}${SEASONED_TABLES.has(table) ? ' — בעונה הנוכחית בלבד' : ''}) ותציב רק את הקובץ.\nזה עלול לפגוע ברשומות הקיימות שמשתמשות בערכים.\n\nלהמשיך?`)) return;
      // מחק את הקיים — בטבלאות עונתיות (סמינרים/מוסדות) רק של העונה הנוכחית!
      let exQ = sb.from(table).select('id');
      if (SEASONED_TABLES.has(table)) exQ = exQ.eq('season_id', CURRENT_SEASON_ID);
      const { data: existing, error: exErr } = await exQ;
      if (exErr) throw exErr;
      if (existing) {
        const ids = existing.map(x => x.id);
        if (ids.length) {
          const { error } = await sb.from(table).delete().in('id', ids);
          if (error) throw error;
          removed = ids.length;
        }
      }
    }

    // שלוף את מה שקיים עכשיו (לבדיקת כפילויות) — בטבלאות עונתיות רק מהעונה הנוכחית
    let curQ = sb.from(table).select('*');
    if (SEASONED_TABLES.has(table)) curQ = curQ.eq('season_id', CURRENT_SEASON_ID);
    const { data: currentItems, error: curErr } = await curQ;
    if (curErr) throw curErr;
    // התאמת כפילויות: מוסדות → לפי סמל מוסד בלבד (מזהה קנוני; מאפשר גם תיקון שמות בלי ליצור כפילויות).
    // שאר הישויות → שם+סמל כמקודם. רשומה ללא סמל → נפילה לשם.
    const CODE_KEYED_TABLES = new Set(['source_schools']);
    const keyOf = tab.isEntity
      ? (r) => {
          const code = (r.institution_code != null ? String(r.institution_code).trim() : '');
          if (CODE_KEYED_TABLES.has(table) && code) return 'code::' + code;
          return 'nc::' + `${(r.name || '').trim()}||${code}`;
        }
      : (r) => r.value || '';
    const existingMap = {};
    (currentItems || []).forEach(it => { existingMap[keyOf(it)] = it; });

    for (const rec of records) {
      const key = keyOf(rec);
      const existing = existingMap[key];
      if (existing) {
        if (mode === 'merge') {
          // עדכן רק שדות שבקובץ (לא למחוק שדות קיימים)
          const upd = {};
          Object.keys(rec).forEach(k => { if (rec[k] != null) upd[k] = rec[k]; });
          if (Object.keys(upd).length) {
            const { error } = await sb.from(table).update(upd).eq('id', existing.id);
            if (error) {
              console.error(error);
              failed.push(`${rec.name || rec.value || '?'} — ${error.message}`);
            } else {
              updated++;
            }
          }
        } else {
          skipped++;
        }
      } else {
        // הוסף חדש (עם sort_order אוטומטי לרשימות)
        const ins = { ...rec };
        Object.keys(ins).forEach(k => { if (_fieldType[k] === 'bool' && ins[k] == null) ins[k] = false; });
        if (!tab.isEntity && ins.sort_order == null) {
          ins.sort_order = (Object.keys(existingMap).length + added + 1) * 10;
        }
        if (SEASONED_TABLES.has(table)) ins.season_id = CURRENT_SEASON_ID;
        const { error } = await sb.from(table).insert(ins);
        if (error) {
          console.error(error);
          failed.push(`${rec.name || rec.value || '?'} — ${error.message}`);
        } else {
          added++;
        }
      }
    }

    toast(`יובאו: +${added} נוסף · ${updated} עודכן · ${skipped} דולג${removed ? ' · ' + removed + ' נמחק' : ''}${failed.length ? ' · ⚠️ ' + failed.length + ' נכשלו' : ''}`, failed.length ? 'warn' : '');
    if (failed.length) {
      // לא להבליע כשלים — המשתמש חייב לדעת מה לא נכנס
      alert(`⚠️ ${failed.length} שורות לא נשמרו:\n\n` + failed.slice(0, 15).join('\n') + (failed.length > 15 ? `\n…ועוד ${failed.length - 15}` : '') + '\n\nשאר השורות נשמרו. אפשר לתקן את הקובץ ולייבא שוב במצב "הוסף ועדכן".');
    }
    await loadLookupLists();
    await renderManageLists();
    await reloadData();
  } catch (e) {
    console.error(e);
    toast('שגיאה בייבוא: ' + (e.message || e), 'warn');
  }
}

// ============================================================
// אנשי קשר נוספים — popup קטן לעריכת extra_contacts (JSONB)
// ============================================================
async function openExtraContacts(table, id) {
  // משוך את הרשומה הנוכחית
  const { data: row, error } = await sb.from(table).select('id, name, extra_contacts').eq('id', id).single();
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
  const contacts = Array.isArray(row.extra_contacts) ? [...row.extra_contacts] : [];

  // צור scrim + popup
  document.getElementById('extra_contacts_scrim')?.remove();
  const scrim = document.createElement('div');
  scrim.id = 'extra_contacts_scrim';
  scrim.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.5); z-index:2500; display:flex; align-items:center; justify-content:center; padding:20px;';
  scrim.onclick = (e) => { if (e.target === scrim) scrim.remove(); };

  const pop = document.createElement('div');
  pop.style.cssText = 'background:white; border-radius:12px; padding:18px 22px; box-shadow:0 16px 40px rgba(0,0,0,0.25); max-width:760px; width:100%; max-height:85vh; overflow-y:auto;';

  function render() {
    pop.innerHTML = `
      <div style="display:flex; align-items:center; gap:12px; margin-bottom:14px;">
        <div style="flex:1;">
          <div style="font-weight:700; color:var(--deep); font-size:17px;">👥 אנשי קשר נוספים — ${_esc(row.name)}</div>
          <div style="color:var(--muted); font-size:12px; margin-top:2px;">כל איש קשר נוסף = מכתב נפרד שיישלח אליו אישית</div>
        </div>
        <button class="close" onclick="document.getElementById('extra_contacts_scrim').remove();">×</button>
      </div>
      <table style="width:100%; font-size:13px;">
        <thead>
          <tr style="background:#f0f9ff;">
            <th style="padding:6px; width:80px;">תואר</th>
            <th style="padding:6px;">שם</th>
            <th style="padding:6px;">תפקיד</th>
            <th style="padding:6px;">טלפון</th>
            <th style="padding:6px;">מייל</th>
            <th style="padding:6px; width:34px;"></th>
          </tr>
        </thead>
        <tbody id="ec_tbody">
          ${contacts.map((c, i) => `
            <tr>
              <td style="padding:3px;"><input type="text" value="${_esc(c.title||'')}" data-i="${i}" data-k="title" style="width:100%; padding:5px; border:1px solid var(--border); border-radius:4px;"></td>
              <td style="padding:3px;"><input type="text" value="${_esc(c.name||'')}" data-i="${i}" data-k="name" style="width:100%; padding:5px; border:1px solid var(--border); border-radius:4px;"></td>
              <td style="padding:3px;"><input type="text" value="${_esc(c.role||'')}" data-i="${i}" data-k="role" style="width:100%; padding:5px; border:1px solid var(--border); border-radius:4px;"></td>
              <td style="padding:3px;"><input type="text" value="${_esc(c.phone||'')}" data-i="${i}" data-k="phone" style="width:100%; padding:5px; border:1px solid var(--border); border-radius:4px;"></td>
              <td style="padding:3px;"><input type="email" value="${_esc(c.email||'')}" data-i="${i}" data-k="email" style="width:100%; padding:5px; border:1px solid var(--border); border-radius:4px;"></td>
              <td style="padding:3px; text-align:center;"><button class="mini-btn danger" data-rm="${i}" title="מחק">×</button></td>
            </tr>
          `).join('') || `<tr><td colspan="6" style="padding:18px; text-align:center; color:var(--muted);">אין אנשי קשר נוספים</td></tr>`}
        </tbody>
      </table>
      <div style="display:flex; gap:8px; margin-top:14px; flex-wrap:wrap;">
        <button class="save-btn" id="ec_add">+ הוסף איש קשר</button>
        <button class="apply-big" id="ec_save" style="flex:1;">שמור</button>
        <button class="cancel-btn" onclick="document.getElementById('extra_contacts_scrim').remove();">ביטול</button>
      </div>
    `;
    // Wire input changes
    pop.querySelectorAll('input[data-i]').forEach(inp => {
      inp.oninput = () => {
        const i = +inp.dataset.i, k = inp.dataset.k;
        contacts[i][k] = inp.value;
      };
    });
    // Wire delete buttons
    pop.querySelectorAll('button[data-rm]').forEach(b => {
      b.onclick = () => {
        contacts.splice(+b.dataset.rm, 1);
        render();
      };
    });
    document.getElementById('ec_add').onclick = () => {
      contacts.push({ title:'', name:'', role:'', phone:'', email:'' });
      render();
    };
    document.getElementById('ec_save').onclick = async () => {
      // ולידציה — לכל איש קשר נוסף חייב להיות מייל
      const invalid = contacts.find(c => c.name && !c.email);
      if (invalid) {
        toast('לכל איש קשר נוסף חייב להיות מייל (אחרת אי אפשר לשלוח אליו)', 'warn');
        return;
      }
      const cleaned = contacts.filter(c => c.name || c.email);  // השמט שורות ריקות
      const { error } = await sb.from(table).update({ extra_contacts: cleaned }).eq('id', id);
      if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
      toast(`נשמרו ${cleaned.length} אנשי קשר נוספים ✓`);
      scrim.remove();
      await renderManageLists();
    };
  }
  render();
  scrim.appendChild(pop);
  document.body.appendChild(scrim);
}

