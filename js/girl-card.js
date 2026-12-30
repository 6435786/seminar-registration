// ============================================================
// מודל — צפייה + עריכה + הוספה
// ============================================================
let CURRENT_MODAL = null; // { row, pending, isNew, editing }

// מצב פתיחה/סגירה של סקציות במודל — נשמר ב־localStorage
function loadSectionsState() {
  try { return JSON.parse(localStorage.getItem('modal_sections') || '{}'); }
  catch { return {}; }
}
function saveSectionsState(state) {
  localStorage.setItem('modal_sections', JSON.stringify(state));
}
let SECTIONS_STATE = loadSectionsState();

function toggleSection(key) {
  SECTIONS_STATE[key] = !SECTIONS_STATE[key];
  saveSectionsState(SECTIONS_STATE);
  // רענון של הסקציה הספציפית
  const el = document.querySelector(`.form-section[data-section="${key}"]`);
  if (el) {
    el.classList.toggle('collapsed', !!SECTIONS_STATE[key]);
    const ind = el.querySelector('.collapse-ind');
    if (ind) ind.textContent = SECTIONS_STATE[key] ? '+' : '−';
  }
}

function openModal(gid) {
  const r = _rowById(gid);
  if (!r) return;
  CURRENT_MODAL = { row: r, pending: {}, isNew: false, editing: false };
  renderModalBody();
  document.getElementById('modal').classList.add('open');
}

// פאנל צידי לתצוגה משנית — אחים / ציר זמן
function openSidePanel(kind) {
  if (!CURRENT_MODAL || !CURRENT_MODAL.row) return;
  const r = CURRENT_MODAL.row;
  const panel = document.getElementById('side_panel');
  const title = document.getElementById('side_panel_title');
  const body = document.getElementById('side_panel_body');
  if (kind === 'siblings') {
    title.textContent = `👨‍👩‍👧 אחים/אחיות (${(r.siblings || []).length})`;
    body.innerHTML = _renderSiblingsSection(r);
  } else if (kind === 'timeline') {
    title.textContent = '📅 ציר זמן';
    body.innerHTML = '<div id="timeline_container" style="color:var(--muted); padding:8px;">טוען...</div>';
    loadTimelineForGirl(r);
  }
  panel.classList.add('open');
}

function closeSidePanel() {
  document.getElementById('side_panel').classList.remove('open');
}

// =============== Modal sections — siblings + timeline ===============
function _renderSiblingsSection(r) {
  const sibs = r.siblings || [];
  if (!sibs.length) return '<div style="color:var(--muted)">אין רשומות אחים</div>';
  // קישור מוסד → קטגוריה (לפי source_schools)
  const schoolByCode = {};
  const schoolByName = {};
  (DATA.source_schools || []).forEach(s => {
    if (s.institution_code) schoolByCode[s.institution_code] = s;
    if (s.name) schoolByName[s.name] = s;
  });

  // קיבוץ לפי קטגוריה (אם קיימת)
  const grouped = {};
  sibs.forEach(s => {
    const inst = (s.institution_code && schoolByCode[s.institution_code])
              || schoolByName[s.institution_name];
    const cat = (inst && inst.sector) || 'לא מסווג';
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push({ ...s, _gender: inst && inst.gender });
  });

  const cats = Object.keys(grouped).sort();
  return cats.map(cat => {
    const list = grouped[cat];
    return `
      <div style="margin-bottom:14px;">
        <div style="font-weight:600; color:var(--deep); margin-bottom:6px; padding:4px 8px; background:#e0f2fe; border-radius:5px; display:inline-block;">
          ${_esc(cat)} <span style="color:var(--muted); font-weight:500;">(${list.length})</span>
        </div>
        <table style="width:100%; font-size:13px;">
          <thead><tr><th>שם</th><th>מוסד</th><th>סמל</th><th>כיתה</th><th>מין</th></tr></thead>
          <tbody>
            ${list.slice(0, 50).map(s => `<tr>
              <td>${_esc(s.sibling_name || s.raw_text || '')}</td>
              <td>${_esc(s.institution_name || '')}</td>
              <td style="color:var(--muted)">${_esc(s.institution_code || '')}</td>
              <td>${_esc(s.grade || '')}</td>
              <td>${s._gender ? (s._gender === 'בנים' ? '♂' : '♀') : ''}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
  }).join('');
}

async function loadTimelineForGirl(girl) {
  const container = document.getElementById('timeline_container');
  if (!container) return;

  // נאסוף את ה־reg/plc IDs
  const regIds = (girl._regs || []).map(r => r.id).filter(Boolean);
  const plcIds = girl._plc && girl._plc.id ? [girl._plc.id] : [];

  const queries = [
    sb.from('audit_log').select('*').eq('table_name', 'girls').eq('record_id', girl.id),
  ];
  if (regIds.length) {
    queries.push(sb.from('audit_log').select('*').eq('table_name', 'registrations').in('record_id', regIds));
  }
  if (plcIds.length) {
    queries.push(sb.from('audit_log').select('*').eq('table_name', 'placements').in('record_id', plcIds));
  }

  const results = await Promise.all(queries);
  let entries = [];
  results.forEach(r => { if (r.data) entries = entries.concat(r.data); });
  entries.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  entries = entries.slice(0, 30);

  if (!entries.length) {
    container.innerHTML = '<div style="color:var(--muted); padding:8px;">אין שינויים מתועדים</div>';
    return;
  }

  // טעינת שמות משתמשים
  const userIds = [...new Set(entries.map(e => e.user_id).filter(Boolean))];
  const userByUid = {};
  if (userIds.length) {
    const { data: users } = await sb.from('user_profiles').select('id,full_name,email').in('id', userIds);
    (users || []).forEach(u => { userByUid[u.id] = u; });
  }

  const semByID = {};
  (DATA.seminars || []).forEach(s => { semByID[s.id] = s; });

  const dt = (s) => {
    const d = new Date(s);
    return d.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: '2-digit' }) + ' ' +
           d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
  };

  const FIELD_LABELS = {
    family_name: 'שם משפחה', first_name: 'שם פרטי', notes: 'הערה',
    sector: 'שיוך', community: 'קהילה',
    address_street: 'רחוב', address_number: 'בית',
    mother_name: 'שם אם', mother_phone: 'טלפון אם',
    father_name: 'שם אב', father_phone: 'טלפון אב', email: 'מייל',
    source_school_id: 'בי״ס מוצא',
    seminar_id: 'סמינר', response: 'תשובה', class_type: 'א-ו',
    preference_order: 'העדפה', status: 'סטטוס', is_final: 'סופי',
    parent_letter_sent_at: 'מכתב הורים נשלח',
  };
  const PREF_LABELS = { pref_1: 'העדפה 1', pref_2: 'העדפה 2', advance: 'מקדמת' };

  const friendlyValue = (key, val) => {
    if (val == null || val === '') return '(ריק)';
    if (key === 'seminar_id') return (semByID[val] || {}).name || (typeof val === 'string' && !/^\d+$/.test(val) ? val : `#${val}`);
    if (key === 'source_school_id') {
      const s = (DATA.source_schools || []).find(x => x.id === val);
      return s ? s.name : `#${val}`;
    }
    if (key === 'preference_order') return PREF_LABELS[val] || val;
    if (key === 'parent_letter_sent_at' && val) {
      const d = new Date(val);
      return d.toLocaleDateString('he-IL', { day:'2-digit', month:'2-digit', year:'2-digit' }) + ' ' +
             d.toLocaleTimeString('he-IL', { hour:'2-digit', minute:'2-digit' });
    }
    if (typeof val === 'boolean') return val ? '✓ כן' : '— לא';
    return String(val);
  };

  container.innerHTML = entries.map(log => {
    const u = userByUid[log.user_id];
    const userName = u ? (u.full_name || u.email) : 'מערכת';
    const oldV = log.old_value || {};
    const newV = log.new_value || {};
    const all = { ...oldV, ...newV };
    const changes = Object.keys(all).filter(k => k !== 'id' && k !== 'season_id' && k !== 'girl_id'
      && JSON.stringify(oldV[k]) !== JSON.stringify(newV[k]));

    let what;
    if (log.action === 'insert') {
      if (log.table_name === 'girls') what = '<b>הוספה למערכת</b>';
      else if (log.table_name === 'registrations') {
        const sem = newV.seminar_id ? semByID[newV.seminar_id] : null;
        what = `<b>הוספת ${PREF_LABELS[newV.preference_order] || 'רישום'}</b>${sem ? ' → ' + _esc(sem.name) : ''}`;
      } else if (log.table_name === 'placements') {
        const sem = newV.seminar_id ? semByID[newV.seminar_id] : null;
        what = `<b>שיבוץ נוצר</b>${sem ? ' → ' + _esc(sem.name) : ''}`;
      }
    } else if (log.action === 'delete') {
      what = `<b>מחיקה</b> מ־${log.table_name}`;
    } else {
      const lines = changes.map(k => {
        const label = FIELD_LABELS[k] || _colLabel(k);
        return `<span style="color:#64748b">${label}:</span> ${_esc(friendlyValue(k, oldV[k]))} → <b>${_esc(friendlyValue(k, newV[k]))}</b>`;
      });
      what = lines.join(' · ') || '<i>שינוי טכני</i>';
    }

    return `
      <div style="display:grid; grid-template-columns:130px 110px 1fr; gap:10px; padding:8px 10px; border-bottom:1px solid #f1f5f9; font-size:12px; align-items:start;">
        <div style="color:var(--muted)">${dt(log.created_at)}</div>
        <div style="color:var(--deep); font-weight:600">${_esc(userName)}</div>
        <div>${what}</div>
      </div>
    `;
  }).join('');
}

function openAddModal() {
  CURRENT_MODAL = {
    row: {
      id: null, national_id: '', first_name: '', family_name: '',
      source_school_id: null, sector: '', community: '',
      address_street: '', address_number: '',
      mother_name: '', mother_national_id: '', mother_phone: '',
      father_name: '', father_national_id: '', father_phone: '',
      email: '', notes: '',
      _regs: [], _plc: {}, siblings: [],
    },
    pending: {}, isNew: true, editing: true, // בתוספת — תמיד במצב עריכה
  };
  renderModalBody();
  document.getElementById('modal').classList.add('open');
}

function toggleModalEdit() {
  if (!CURRENT_MODAL) return;
  CURRENT_MODAL.editing = !CURRENT_MODAL.editing;
  renderModalBody();
}

function closeModal() {
  CURRENT_MODAL = null;
  document.getElementById('modal').classList.remove('open');
  closeSidePanel();
}

function _esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderModalBody() {
  if (!CURRENT_MODAL) return;
  const { row: r, isNew, editing } = CURRENT_MODAL;
  // Viewer לעולם לא עורך
  const isViewer = CURRENT_USER && CURRENT_USER.role === 'viewer';
  const editable = (editing || isNew) && !isViewer;
  const isSeminarOnly = CURRENT_USER && CURRENT_USER.role === 'seminar_editor';
  // שדות שמותרים ל־seminar_editor לערוך
  const SEM_FIELDS = new Set([
    'reg_pref_1_seminar', 'reg_pref_1_response', 'reg_pref_1_class',
    'reg_pref_2_seminar', 'reg_pref_2_response', 'reg_pref_2_class',
    'reg_advance_seminar',
    'plc_seminar', 'plc_status', 'plc_is_final',
    'notes',
  ]);

  // helper: שורה עם תווית + שדה
  const fld = (label, key, value, opts = {}) => {
    const { type = 'text', values = null } = opts;
    // seminar_editor — חסום שדות שאינם סמינריים
    const blockedForSeminar = isSeminarOnly && !SEM_FIELDS.has(key);
    const effectiveEditable = editable && !blockedForSeminar;
    if (!effectiveEditable) {
      // בתצוגה — source_school צריך להפוך id לשם
      let displayValue = value;
      if (type === 'source_school' && value) {
        const s = DATA.source_schools.find(x => x.id === value);
        displayValue = s ? `${s.name}${s.institution_code ? ' ('+s.institution_code+')' : ''}` : '—';
      }
      const isEmpty = displayValue == null || displayValue === '' || displayValue === false;
      const display = isEmpty ? '—' :
        (type === 'checkbox' ? (displayValue ? '✓ כן' : '—') : displayValue);
      return `<label>${label}</label><div class="readonly${isEmpty ? ' empty' : ''}">${_esc(display)}</div>`;
    }
    if (type === 'enum') {
      return `<label>${label}</label>
        <select data-field="${key}">
          <option value=""></option>
          ${values.map(v => `<option value="${_esc(v)}" ${v === value ? 'selected' : ''}>${_esc(v)}</option>`).join('')}
        </select>`;
    }
    if (type === 'seminar') {
      const names = DATA.seminars.map(s => s.name).sort((a,b)=>HE_CMP(a, b));
      return `<label>${label}</label>
        <select data-field="${key}">
          <option value=""></option>
          ${names.map(n => `<option value="${_esc(n)}" ${n === value ? 'selected' : ''}>${_esc(n)}</option>`).join('')}
        </select>`;
    }
    if (type === 'source_school') {
      const { elem, rest } = _schoolGroups();
      const opt = s => `<option value="${s.id}" ${s.id === value ? 'selected' : ''}>${_esc(s.name)}${s.institution_code?' ('+_esc(s.institution_code)+')':''}</option>`;
      return `<label>${label}</label>
        <select data-field="${key}">
          <option value=""></option>
          <optgroup label="יסודיים">${elem.map(opt).join('')}</optgroup>
          ${rest.length ? `<optgroup label="שאר המוסדות">${rest.map(opt).join('')}</optgroup>` : ''}
        </select>`;
    }
    if (type === 'textarea') {
      return `<label>${label}</label><textarea data-field="${key}" rows="2">${_esc(value || '')}</textarea>`;
    }
    if (type === 'checkbox') {
      return `<label>${label}</label>
        <div><input type="checkbox" data-field="${key}" ${value ? 'checked' : ''}></div>`;
    }
    return `<label>${label}</label><input type="text" data-field="${key}" value="${_esc(value)}">`;
  };

  const title = isNew ? '+ תלמידה חדשה' : `${_esc(r.family_name || '')} ${_esc(r.first_name || '')}`;
  const subtitle = isNew ? 'מלא את הפרטים ולחץ "הוסף"' : `ת.ז ${_esc(r.national_id)} · ${_esc(r.sector_bucket || '')}`
    + (r.is_archived ? ` · <b style="color:#92400e">📦 בארכיון${r.archived_at ? ' מ-' + _esc(new Date(r.archived_at).toLocaleDateString('he-IL')) : ''} — לקריאה בלבד</b>` : '');

  // רישומים — 3 סוגים
  const regFor = (order) => (r._regs || []).find(x => x.preference_order === order) || {};
  const p1 = regFor('pref_1'), p2 = regFor('pref_2'), pa = regFor('advance');
  const semNameFromId = (id) => (DATA.seminars.find(s => s.id === id) || {}).name || '';

  // שיבוץ
  const plc = (r._plc && r._plc.girl_id) ? r._plc : {};

  // viewer לא רואה את ה־toggle בכלל
  const editSwitch = (isNew || isViewer || r.is_archived) ? '' : `
    <label class="edit-switch ${editing ? 'on' : ''}">
      <input type="checkbox" ${editing ? 'checked' : ''} onchange="toggleModalEdit()">
      ✎ ערוך
    </label>`;

  // helper: יוצר section עם כותרת ניתנת לקיפול
  const section = (key, title, innerHtml) => {
    const collapsed = !!SECTIONS_STATE[key];
    const sign = collapsed ? '+' : '−';
    return `<div class="form-section ${collapsed ? 'collapsed' : ''}" data-section="${key}">
      <h3 onclick="toggleSection('${key}')">
        <span>${title}</span>
        <span class="collapse-ind">${sign}</span>
      </h3>
      <div class="section-body">${innerHtml}</div>
    </div>`;
  };

  // כפתורים ל"אחים" ו"ציר זמן" — פותחים פאנל צידי
  const sideBtns = !isNew ? `
    <div class="modal-side-actions">
      <button class="side-btn" onclick="openSidePanel('siblings')">👨‍👩‍👧 אחים (${(r.siblings || []).length})</button>
      <button class="side-btn" onclick="openSidePanel('timeline')">📅 ציר זמן</button>
    </div>
  ` : '';

  const body = `
    <div class="modal-header">
      <div style="flex:1">
        <h2>${title}</h2>
        <div class="subtitle">${subtitle}</div>
      </div>
      ${sideBtns}
      ${editSwitch}
      <button class="close" onclick="closeModal()" title="סגור">×</button>
    </div>
    <div class="modal-body">
    ${section('personal', 'פרטים אישיים', `
      <div class="form-grid compact">
        ${fld('משפחה', 'family_name', r.family_name)}
        ${fld('שם', 'first_name', r.first_name)}
        ${fld('ת.ז', 'national_id', r.national_id)}
        ${fld('יסודי', 'source_school_id', r.source_school_id, { type: 'source_school' })}
        <label>סמל יסודי</label><div class="readonly${!r.source_school_code ? ' empty' : ''}">${r.source_school_code || '—'}</div>
        <label>קבוצה</label><div class="readonly${!r.sector_bucket ? ' empty' : ''}">${r.sector_bucket || '—'}</div>
        ${fld('שיוך', 'sector', r.sector, { type: 'enum', values: ENUM_AFFILIATION })}
        ${fld('קהילה', 'community', r.community)}
        ${fld('רחוב', 'address_street', r.address_street)}
        ${fld('מס\' בית', 'address_number', r.address_number)}
        ${fld('עיר', 'city', r.city)}
        ${fld('שם אם', 'mother_name', r.mother_name)}
        ${fld('ת.ז אם', 'mother_national_id', r.mother_national_id)}
        ${fld('טלפון אם', 'mother_phone', r.mother_phone)}
        ${fld('שם אב', 'father_name', r.father_name)}
        ${fld('ת.ז אב', 'father_national_id', r.father_national_id)}
        ${fld('טלפון אב', 'father_phone', r.father_phone)}
        ${fld('מייל', 'email', r.email)}
      </div>
    `)}

    ${section('reg_plc', 'רישום ושיבוץ', `
      <div class="form-grid compact">
        ${fld('העדפה 1', 'reg_pref_1_seminar',  semNameFromId(p1.seminar_id), { type: 'seminar' })}
        ${fld('תשובה 1', 'reg_pref_1_response', p1.response,                 { type: 'enum', values: ENUM_RESPONSE })}
        ${fld('א-ו 1',   'reg_pref_1_class',    p1.class_type,               { type: 'enum', values: ENUM_CLASS })}
        ${fld('העדפה 2', 'reg_pref_2_seminar',  semNameFromId(p2.seminar_id), { type: 'seminar' })}
        ${fld('תשובה 2', 'reg_pref_2_response', p2.response,                 { type: 'enum', values: ENUM_RESPONSE })}
        ${fld('א-ו 2',   'reg_pref_2_class',    p2.class_type,               { type: 'enum', values: ENUM_CLASS })}
        ${fld('שיבוץ',   'plc_seminar',  semNameFromId(plc.seminar_id), { type: 'seminar' })}
        ${fld('סטטוס',   'plc_status',   plc.status,                    { type: 'enum', values: ENUM_STATUS })}
        ${fld('פניה',    'inquiry_made', r.inquiry_made,                { type: 'checkbox' })}
        ${fld('סופי',    'plc_is_final', plc.is_final,                  { type: 'checkbox' })}
        ${fld('מקדמת',   'reg_advance_seminar', semNameFromId(pa.seminar_id), { type: 'seminar' })}
      </div>
      <div style="margin-top: 12px;" class="form-grid compact">
        <label>הערה</label>
        ${editable
          ? `<textarea data-field="notes" rows="2" style="grid-column: 2 / -1; width:100%; padding:5px 9px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:13px; background:white; resize:vertical;">${r.notes || ''}</textarea>`
          : `<div class="readonly${!r.notes ? ' empty' : ''}" style="grid-column: 2 / -1; white-space:pre-wrap;">${r.notes || '—'}</div>`}
      </div>
    `)}

    ${editable ? `
      <div class="form-actions">
        ${!isNew && canDeleteGirls() ? '<button class="delete-btn" onclick="confirmDeleteGirl()">🗑 מחק תלמידה</button>' : ''}
        <button class="cancel-btn" onclick="closeModal()">ביטול</button>
        <button class="save-btn" onclick="saveModal()">${isNew ? '+ הוסף תלמידה' : 'שמור שינויים'}</button>
      </div>
    ` : ''}
    </div>
  `;

  document.getElementById('modal_body').innerHTML = body;

  // האזן לשינויים
  document.getElementById('modal_body').querySelectorAll('[data-field]').forEach(el => {
    const onChange = () => {
      const key = el.dataset.field;
      const val = el.type === 'checkbox' ? el.checked
        : (el.value === '' ? null : el.value);
      CURRENT_MODAL.pending[key] = val;
    };
    el.addEventListener('input', onChange);
    el.addEventListener('change', onChange);
  });
}

async function saveModal() {
  if (!CURRENT_MODAL) return;
  const { row: r, pending, isNew } = CURRENT_MODAL;

  if (Object.keys(pending).length === 0 && !isNew) {
    toast('אין שינויים לשמור');
    closeModal();
    return;
  }

  // אימות ת.ז — אם השתנתה (או חדשה), בודקים תקינות. רק אזהרה, לא חסימה
  const idsToCheck = [
    { key: 'national_id', label: 'ת.ז התלמידה' },
    { key: 'mother_national_id', label: 'ת.ז האם' },
    { key: 'father_national_id', label: 'ת.ז האב' },
  ];
  for (const f of idsToCheck) {
    if (pending[f.key] !== undefined && pending[f.key]) {
      if (!isValidIsraeliId(pending[f.key])) {
        if (!confirm(`⚠️ ${f.label} "${pending[f.key]}" אינה תקינה לפי ספרת הביקורת.\n\nלשמור בכל זאת? (למשל אם זה תושב חוץ)`)) return;
        break;  // נשאל פעם אחת בלבד
      }
    }
  }

  try {
    if (isNew) {
      await _createNewGirl(pending);
    } else {
      await _applyModalChanges(r, pending);
    }
    toast(isNew ? 'תלמידה נוספה ✓' : 'נשמר ✓');
    // רענון מלא (הכי פשוט)
    await reloadData();
    closeModal();
  } catch (e) {
    console.error(e);
    toast('שגיאה: ' + (e.message || e), 'warn');
  }
}

// ניקוי שדה של בת לפני שמירה: טלפון → _normPhone; טקסט (חוץ מהערה) → _cleanText
function _cleanGirlField(k, v) {
  if (/_phone$/.test(k)) return _normPhone(v);
  if (k === 'national_id' || /_national_id$/.test(k)) return _normNid(v);
  if (typeof v === 'string' && k !== 'notes') return _cleanText(v) || null;
  return v;
}

async function _createNewGirl(pending) {
  if (!pending.national_id || !pending.first_name || !pending.family_name) {
    throw new Error('חובה למלא: ת.ז, שם, משפחה');
  }
  // girls insert
  const girlFields = ['national_id','first_name','family_name','source_school_id','sector','community','address_street','address_number','city','mother_name','mother_national_id','mother_phone','father_name','father_national_id','father_phone','email','notes','inquiry_made'];
  const girlRow = {};
  girlFields.forEach(k => {
    if (pending[k] !== undefined) girlRow[k] = _cleanGirlField(k, pending[k]);
  });
  girlRow.season_id = CURRENT_SEASON_ID;
  const { data: newGirl, error } = await sb.from('girls').insert(girlRow).select().single();
  if (error) throw error;
  // אם יש רישומים/שיבוצים ב־pending — נוסיף גם
  await _saveRegAndPlacement(newGirl.id, pending);
  await auditLog('girls', newGirl.id, 'insert', null, girlRow);
}

async function _applyModalChanges(row, pending) {
  // עדכוני girls
  const girlUpdate = {};
  ['national_id','first_name','family_name','source_school_id','sector','community','address_street','address_number','city','mother_name','mother_national_id','mother_phone','father_name','father_national_id','father_phone','email','notes','inquiry_made'].forEach(k => {
    if (pending[k] !== undefined) girlUpdate[k] = _cleanGirlField(k, pending[k]);
  });
  const oldValues = {};
  Object.keys(girlUpdate).forEach(k => { oldValues[k] = row[k]; });

  if (Object.keys(girlUpdate).length > 0) {
    await _dbUpdate('girls', row.id, girlUpdate);
    await auditLog('girls', row.id, 'update', oldValues, girlUpdate);
  }

  await _saveRegAndPlacement(row.id, pending);
}

// שמירת רישומים/שיבוץ מתוך הכרטיס. "קיים או חדש" נקבע לפי המסד ברגע השמירה
// (ולא לפי צילום המצב שהכרטיס נפתח איתו — שעלול להיות ישן אחרי עדכון מרחוק), וכל שינוי נרשם ביומן.
async function _saveRegAndPlacement(girl_id, pending) {
  const regKeys = ['pref_1', 'pref_2', 'advance'].flatMap(o => [`reg_${o}_seminar`, `reg_${o}_response`, `reg_${o}_class`]);
  const plcKeys = ['plc_seminar','plc_status','plc_is_final','plc_notes'];
  const touchesRegs = regKeys.some(k => pending[k] !== undefined);
  const touchesPlc  = plcKeys.some(k => pending[k] !== undefined);
  if (!touchesRegs && !touchesPlc) return;

  const [regsRes, plcRes] = await Promise.all([
    touchesRegs ? sb.from('registrations').select('*').eq('girl_id', girl_id) : Promise.resolve({ data: [] }),
    touchesPlc  ? sb.from('placements').select('*').eq('girl_id', girl_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (regsRes.error) throw regsRes.error;
  if (plcRes.error) throw plcRes.error;
  const currentRegs = regsRes.data || [];
  const currentPlc = plcRes.data || null;

  // רישומים
  for (const order of ['pref_1', 'pref_2', 'advance']) {
    const semKey = `reg_${order}_seminar`;
    const respKey = `reg_${order}_response`;
    const classKey = `reg_${order}_class`;
    if (![semKey, respKey, classKey].some(k => pending[k] !== undefined)) continue;

    const upd = {};
    if (pending[semKey] !== undefined)   upd.seminar_id = _seminarIdByName(pending[semKey]);
    if (pending[respKey] !== undefined)  upd.response = pending[respKey];
    if (pending[classKey] !== undefined) upd.class_type = pending[classKey];

    const existing = currentRegs.find(r => r.preference_order === order);
    if (existing) {
      const oldV = { girl_id };
      Object.keys(upd).forEach(k => { oldV[k] = existing[k] ?? null; });
      await _dbUpdate('registrations', existing.id, upd);
      await auditLog('registrations', existing.id, 'update', oldV, { ...upd, girl_id });
    } else {
      const payload = { girl_id, preference_order: order, ...upd, season_id: CURRENT_SEASON_ID };
      const inserted = await _dbInsert('registrations', payload);
      await auditLog('registrations', inserted.id, 'insert', null, payload);
    }
  }

  // שיבוץ
  if (touchesPlc) {
    const upd = {};
    if (pending.plc_seminar !== undefined)  upd.seminar_id = _seminarIdByName(pending.plc_seminar);
    if (pending.plc_status !== undefined)   upd.status = pending.plc_status;
    if (pending.plc_is_final !== undefined) upd.is_final = !!pending.plc_is_final;
    if (pending.plc_notes !== undefined)    upd.notes = pending.plc_notes;

    if (currentPlc) {
      const oldV = { girl_id };
      Object.keys(upd).forEach(k => { oldV[k] = currentPlc[k] ?? null; });
      await _dbUpdate('placements', currentPlc.id, upd);
      await auditLog('placements', currentPlc.id, 'update', oldV, { ...upd, girl_id });
    } else {
      const payload = { girl_id, ...upd, season_id: CURRENT_SEASON_ID };
      const inserted = await _dbInsert('placements', payload);
      await auditLog('placements', inserted.id, 'insert', null, payload);
    }
  }
}

async function confirmDeleteGirl() {
  if (!CURRENT_MODAL) return;
  const r = CURRENT_MODAL.row;
  if (!r.id) return;
  if (!confirm(`⚠️ אתה עומד למחוק את ${r.family_name} ${r.first_name} לצמיתות.\nכל הרישומים, השיבוצים והאחים שלה יימחקו גם כן.\n\nהאם אתה בטוח?`)) return;
  try {
    const oldData = { ...r };
    const { error } = await sb.from('girls').delete().eq('id', r.id);
    if (error) throw error;
    await auditLog('girls', r.id, 'delete', oldData, null);
    toast(`${r.family_name} ${r.first_name} נמחקה`);
    await reloadData();
    closeModal();
  } catch (e) {
    toast('שגיאה במחיקה: ' + (e.message || e), 'warn');
  }
}

async function deleteGirlFromRow(gid) {
  const r = ROWS.find(x => x.id === gid);
  if (!r) return;
  if (!confirm(`⚠️ אתה עומד למחוק את ${r.family_name} ${r.first_name} לצמיתות.\nכל הרישומים, השיבוצים והאחים שלה יימחקו גם כן.\n\nהאם אתה בטוח?`)) return;
  try {
    const oldData = { ...r };
    const { error } = await sb.from('girls').delete().eq('id', r.id);
    if (error) throw error;
    await auditLog('girls', r.id, 'delete', oldData, null);
    toast(`${r.family_name} ${r.first_name} נמחקה`);
    await reloadData();
  } catch (e) {
    toast('שגיאה: ' + (e.message || e), 'warn');
  }
}

async function reloadData() {
  const [girls, regs, plcs, sibs, sems, schools] = await Promise.all([
    loadAll('girls'), loadAll('registrations'), loadAll('placements'),
    loadAll('siblings'), loadAll('seminars'), loadAll('source_schools'),
  ]);
  // מיון סמינרים ומוסדות לפי שם — שיופיעו תמיד בסדר א״ב בדרופדאונים
  sems.sort((a, b) => HE_CMP((a.name || ''), b.name || ''));
  schools.sort((a, b) => HE_CMP((a.name || ''), b.name || ''));
  DATA = { girls, registrations: regs, placements: plcs, siblings: sibs, seminars: sems, source_schools: schools };
  buildRows();
  updateStats();
  applyFilters();
  // אם הדשבורד פתוח — רענן אותו
  if (document.body.classList.contains('view-dashboard')) {
    DASH.data = VIEW.slice();
    renderDashboard();
  }
  // אם ה־Kanban פתוח — רענן אותו
  if (document.body.classList.contains('view-kanban')) {
    renderKanban();
  }
}

