// ============================================================
// דוח לוועדה — קונפיגורציה + הפקה ל־PDF
// ============================================================
// כפתור gated ב־isSuperAdmin() בשלב פיתוח (2026-05-24).
// אחרי ייצוב — להחליף ל־isAdmin() ב־DOMContentLoaded.

const REPORT_SORT_CATEGORIES = [
  { value: 'placement_seminar', label: 'שיבוץ' },
  { value: 'placement_status',  label: 'סטטוס' },
  { value: 'sector',            label: 'שיוך' },
];

const REPORT_STATE = {
  baseViewId: null,     // null = current view; else saved view id
  sorts: [              // 2 levels: {cat, order: {value: rank}}
    { cat: '', order: {} },
    { cat: '', order: {} },
  ],
  separateBy: 'none',   // 'none' | 'seminar' | 'seminar_inline' | 'sector'
  showChart: false,
  noteField: false,     // שורת "הערה:" ריקה מתחת לכל בת — לכתיבה ידנית בוועדה
  _selectedPrefId: null,// id של ההעדפה הנבחרת — לטובת כפתור המחיקה
};

let _reportPrefsCache = null;

async function _loadReportPrefs() {
  const { data, error } = await sb.from('report_preferences')
    .select('*').order('created_at', { ascending: false });
  if (error) { console.warn('load report_preferences:', error.message); return; }
  _reportPrefsCache = data || [];
}

async function openCommitteeReport() {
  // אתחל state — לכל פתיחה מתחיל נקי, בסיס = תצוגה נוכחית
  Object.assign(REPORT_STATE, {
    baseViewId: null,
    sorts: [{cat:'',order:{}},{cat:'',order:{}}],
    separateBy: 'none',
    showChart: false,
    noteField: false,
    _selectedPrefId: null,
  });
  // טען העדפות שמורות אם עוד לא נטענו
  if (_reportPrefsCache === null) await _loadReportPrefs();
  _rep_renderModal();
}

function _rep_renderModal() {
  document.getElementById('rep_scrim')?.remove();
  const scrim = document.createElement('div');
  scrim.id = 'rep_scrim';
  scrim.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:2400;display:flex;align-items:center;justify-content:center;padding:20px;';
  scrim.onclick = (e) => { if (e.target === scrim) scrim.remove(); };

  const pop = document.createElement('div');
  pop.id = 'rep_pop';
  pop.style.cssText = 'background:white;border-radius:14px;box-shadow:0 16px 50px rgba(0,0,0,0.3);max-width:680px;width:100%;max-height:92vh;display:flex;flex-direction:column;';
  pop.innerHTML = `
    <div style="padding:12px 18px;border-bottom:1px solid var(--border);background:linear-gradient(to bottom,#f8fafc,white);display:flex;align-items:center;gap:10px;">
      <div style="font-size:22px;">📄</div>
      <div style="flex:1;font-weight:700;color:var(--deep);font-size:18px;">דוח לוועדה</div>
      <button onclick="document.getElementById('rep_scrim').remove();" title="סגור"
        style="width:36px;height:36px;border:1.5px solid #cbd5e1;border-radius:8px;background:white;color:#475569;font-size:22px;font-weight:700;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;"
        onmouseover="this.style.background='#fee2e2';this.style.borderColor='#fca5a5';this.style.color='#dc2626';"
        onmouseout="this.style.background='white';this.style.borderColor='#cbd5e1';this.style.color='#475569';">×</button>
    </div>
    <div id="rep_body" style="padding:14px 18px;overflow-y:auto;flex:1;"></div>
    <div style="padding:12px 18px;border-top:1px solid var(--border);display:flex;gap:8px;background:#f8fafc;">
      <button class="cancel-btn" onclick="_rep_generate('print')" style="flex:1;">🖨 הצג לפני הדפסה</button>
      <button class="apply-big" onclick="_rep_generate('download')" style="flex:1;">📄 הורד PDF</button>
    </div>
  `;
  scrim.appendChild(pop);
  document.body.appendChild(scrim);
  _rep_renderBody();
}

function _rep_renderBody() {
  const body = document.getElementById('rep_body');
  if (!body) return;
  const views = getSavedViews();
  const prefs = _reportPrefsCache || [];

  body.innerHTML = `
    <!-- העדפות שמורות — בראש (זה השלב הראשון לרוב המשתמשים) -->
    <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;padding:8px 10px;margin-bottom:14px;">
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <span style="font-weight:600;color:var(--deep);font-size:13px;min-width:60px;">העדפה:</span>
        <select id="rep_pref_picker" onchange="_rep_loadPreference(this.value)" style="flex:1;min-width:160px;padding:5px 8px;border:1px solid var(--border);border-radius:5px;font-family:inherit;font-size:13px;">
          <option value="">— ללא —</option>
          ${prefs.map(p => `<option value="${p.id}" ${REPORT_STATE._selectedPrefId === p.id ? 'selected' : ''}>${_esc(p.name)}${p.user_id !== CURRENT_USER.id ? ' (משותפת)' : ''}</option>`).join('')}
        </select>
        ${REPORT_STATE._selectedPrefId ? `<button class="mini-btn" onclick="_rep_deleteSelectedPreference()" title="מחק את ההעדפה הנבחרת" style="color:#dc2626;">🗑</button>` : ''}
        <button class="mini-btn" onclick="_rep_savePreference()" title="שומר את ההגדרות הנוכחיות. אם קיימת כבר העדפה באותו שם — תוצע לך דריסה.">💾 שמור</button>
      </div>
    </div>

    <!-- בסיס -->
    <div style="margin-bottom:14px;">
      <div style="display:flex;align-items:center;gap:8px;">
        <span style="font-weight:600;color:var(--deep);font-size:13px;min-width:60px;">בסיס:</span>
        <select id="rep_base" onchange="_rep_setBase(this.value)" style="flex:1;padding:6px 8px;border:1px solid var(--border);border-radius:5px;font-family:inherit;font-size:13px;"
          title="הבסיס קובע אילו פילטרים, עמודות ומיון מהטבלה הראשית נכנסים לדוח. ניתן להמשיך לשנות מיון/הצגה למטה.">
          <option value="">תצוגה נוכחית</option>
          ${views.map(v => `<option value="${v.id}" ${REPORT_STATE.baseViewId === v.id ? 'selected' : ''}>${_esc(v.name)}${v.is_shared ? ' 🔗' : ''}</option>`).join('')}
        </select>
      </div>
    </div>

    <!-- מיון -->
    <div style="margin-bottom:14px;">
      <div style="font-weight:600;color:var(--deep);font-size:13px;margin-bottom:6px;">מיון:</div>
      ${[0,1].map(i => `
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:5px;">
          <span style="color:var(--muted);font-size:12px;min-width:50px;">מיון ${i+1}:</span>
          <select onchange="_rep_setSortCat(${i}, this.value)" style="flex:1;padding:5px 8px;border:1px solid var(--border);border-radius:5px;font-family:inherit;">
            <option value="">— ללא —</option>
            ${REPORT_SORT_CATEGORIES.map(c => `<option value="${c.value}" ${c.value === REPORT_STATE.sorts[i].cat ? 'selected' : ''}>${c.label}</option>`).join('')}
          </select>
          <button class="mini-btn" onclick="_rep_openOrderPopover(${i})" ${REPORT_STATE.sorts[i].cat ? '' : 'disabled'}
            title="קביעת סדר ידני של הערכים לקטגוריה הזו (לדוגמה: ספרדי קודם, ליטאי שני)"
            style="${REPORT_STATE.sorts[i].cat ? '' : 'opacity:0.5;cursor:not-allowed;'}">סדר ערכים…</button>
        </div>
      `).join('')}
      <div style="color:var(--muted);font-size:11px;margin-top:2px;" title="כאשר שני נתונים זהים בכל המיונים — הסידור נקבע לפי שם מלא בסדר אלף-בית.">בסוף — אלף-בית לפי שם מלא ⓘ</div>
    </div>

    <!-- אופן הצגה — רדיו (מותר רק אחד) -->
    <div style="margin-bottom:12px;">
      <div style="font-weight:600;color:var(--deep);font-size:13px;margin-bottom:6px;">אופן הצגה:</div>
      <div style="display:flex;flex-wrap:wrap;gap:14px;">
        ${[
          { val: 'none',           label: 'בלי פיצול',     tip: 'דוח אחד רציף, בלי חלוקה לסקציות' },
          { val: 'seminar',        label: 'סמינרים נפרד',  tip: 'כל סמינר בעמוד נפרד, עם כותרת ועמוד X/Y' },
          { val: 'seminar_inline', label: 'סמינרים ברצף',  tip: 'שורת כותרת בין סמינר לסמינר, בלי עמוד חדש' },
          { val: 'sector',         label: 'מגזרים נפרד',   tip: 'כל מגזר (ספרדי/ליטאי/חסידי) בעמוד נפרד' },
        ].map(o => `
          <label style="display:flex;align-items:center;gap:5px;font-size:13px;cursor:pointer;" title="${o.tip}">
            <input type="radio" name="rep_separate" value="${o.val}" ${REPORT_STATE.separateBy === o.val ? 'checked' : ''} onchange="_rep_setSeparateRadio('${o.val}')">
            ${o.label}
          </label>
        `).join('')}
      </div>
    </div>

    <!-- תוספות — צ'קבוקסים בלתי־תלויים -->
    <div style="margin-bottom:4px;">
      <div style="font-weight:600;color:var(--deep);font-size:13px;margin-bottom:6px;">תוספות:</div>
      <div style="display:flex;flex-wrap:wrap;gap:14px;">
        <label style="display:flex;align-items:center;gap:5px;font-size:13px;cursor:${REPORT_STATE.separateBy === 'sector' ? 'not-allowed' : 'pointer'};${REPORT_STATE.separateBy === 'sector' ? 'opacity:0.45;' : ''}"
          title="${REPORT_STATE.separateBy === 'sector' ? 'לא רלוונטי כשמגזרים בנפרד — כל עמוד הוא מגזר אחד' : 'מציג עוגה של חלוקה לפי שיוך (ספרדי/ליטאי/חסידי)'}">
          <input type="checkbox" ${REPORT_STATE.showChart ? 'checked' : ''} ${REPORT_STATE.separateBy === 'sector' ? 'disabled' : ''} onchange="REPORT_STATE.showChart = this.checked;">
          עוגה לפי שיוך
        </label>
        <label style="display:flex;align-items:center;gap:5px;font-size:13px;cursor:pointer;"
          title="מוסיף שורה ריקה מתחת לכל בת, לכתיבת החלטת הוועדה ידנית על הדפס. לא מופיע על בנות עם שיבוץ בהסכמה.">
          <input type="checkbox" ${REPORT_STATE.noteField ? 'checked' : ''} onchange="REPORT_STATE.noteField = this.checked;">
          הוסף שדה הערה
        </label>
      </div>
    </div>
  `;
}

// === רדיו של אופן הצגה — מחליף את הצ'קבוקסים ===
function _rep_setSeparateRadio(value) {
  REPORT_STATE.separateBy = value;
  if (value === 'sector') REPORT_STATE.showChart = false;
  _rep_renderBody();
}

function _rep_setBase(id) {
  REPORT_STATE.baseViewId = id ? parseInt(id, 10) : null;
}

function _rep_setSortCat(idx, cat) {
  REPORT_STATE.sorts[idx].cat = cat;
  REPORT_STATE.sorts[idx].order = {};   // איפוס סדר הערכים
  _rep_renderBody();
}

function _rep_setSeparate(which, on) {
  if (on) {
    REPORT_STATE.separateBy = which;
    if (which === 'sector') REPORT_STATE.showChart = false;
  } else if (REPORT_STATE.separateBy === which) {
    REPORT_STATE.separateBy = 'none';
  }
  _rep_renderBody();
}

// === Popover של סדר ערכים — כל ערך + שדה מספר ===
// הכלל: מספר זוכה על "ללא מספר". בין מספרים — קטן קודם.
// הקלדת מספר קיים → דוחפת את כולם ממנו ומעלה ב־+1.
function _rep_openOrderPopover(idx) {
  const sort = REPORT_STATE.sorts[idx];
  const cat = sort.cat;
  if (!cat) return;

  // אסוף ערכים אפשריים — רק מהבנות שמופיעות בפועל בתצוגה הנוכחית (VIEW),
  // לא מכל ה־DB. אם בבסיס שנבחר אין סטטוס "חיובי" — הוא לא יופיע בכלל.
  const valuesSet = new Set();
  const srcRows = REPORT_STATE.baseViewId !== null ? (ROWS || []) : (VIEW || []);
  srcRows.forEach(r => {
    const v = r[cat];
    if (v) valuesSet.add(v);
  });
  const values = [...valuesSet].sort((a, b) => HE_CMP(a, b));

  document.getElementById('rep_order_scrim')?.remove();
  const scrim = document.createElement('div');
  scrim.id = 'rep_order_scrim';
  scrim.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.4);z-index:2500;display:flex;align-items:center;justify-content:center;padding:20px;';
  scrim.onclick = (e) => { if (e.target === scrim) scrim.remove(); };

  const pop = document.createElement('div');
  pop.style.cssText = 'background:white;border-radius:10px;box-shadow:0 12px 36px rgba(0,0,0,0.25);max-width:420px;width:100%;max-height:80vh;display:flex;flex-direction:column;';

  const catLabel = (REPORT_SORT_CATEGORIES.find(c => c.value === cat) || {}).label || cat;

  const renderRows = () => {
    // Sort values for display: by order (asc), then alphabetically
    const display = [...values].sort((a, b) => {
      const oa = sort.order[a];
      const ob = sort.order[b];
      if (oa != null && ob != null) return oa - ob;
      if (oa != null) return -1;
      if (ob != null) return 1;
      return HE_CMP(a, b);
    });
    return display.map(v => `
      <div style="display:flex;align-items:center;gap:8px;padding:4px 6px;border-bottom:1px solid #f1f5f9;">
        <input type="number" min="1" value="${sort.order[v] || ''}" placeholder="-" data-v="${_esc(v)}"
               onchange="_rep_setValueOrder(${idx}, this.dataset.v, this.value)"
               style="width:50px;padding:3px 5px;border:1px solid var(--border);border-radius:4px;text-align:center;">
        <span style="flex:1;">${_esc(v)}</span>
      </div>
    `).join('');
  };

  pop.innerHTML = `
    <div style="padding:12px 16px;border-bottom:1px solid var(--border);">
      <div style="font-weight:700;color:var(--deep);">סדר ערכים — ${_esc(catLabel)}</div>
      <div style="color:var(--muted);font-size:11px;margin-top:2px;">הקלד מספר ליד ערך כדי להעדיף אותו. הקלדת מספר קיים — דוחפת את האחרים למטה. ערכים ללא מספר — לפי אלף-בית בסוף.</div>
    </div>
    <div id="rep_order_rows" style="padding:8px 12px;overflow-y:auto;flex:1;">${renderRows()}</div>
    <div style="padding:10px 16px;border-top:1px solid var(--border);display:flex;gap:8px;background:#f8fafc;">
      <button class="cancel-btn" onclick="_rep_clearOrder(${idx})">🗑 נקה הכל</button>
      <button class="apply-big" onclick="document.getElementById('rep_order_scrim').remove();" style="flex:1;">סיום</button>
    </div>
  `;
  scrim.appendChild(pop);
  document.body.appendChild(scrim);

  // expose for re-render
  pop._refresh = () => {
    document.getElementById('rep_order_rows').innerHTML = renderRows();
  };
}

function _rep_setValueOrder(idx, value, raw) {
  const sort = REPORT_STATE.sorts[idx];
  const n = parseInt(raw, 10);
  if (!raw || isNaN(n) || n < 1) {
    delete sort.order[value];
  } else {
    // אם הערך כבר בסדר — קודם נקה אותו
    delete sort.order[value];
    // דחוף כל מי שכרגע בערך n או יותר
    Object.keys(sort.order).forEach(k => {
      if (sort.order[k] >= n) sort.order[k] += 1;
    });
    sort.order[value] = n;
    // נורמליזציה — סגור פערים (1,2,4 → 1,2,3)
    const sorted = Object.entries(sort.order).sort((a, b) => a[1] - b[1]);
    sort.order = {};
    sorted.forEach(([k, _v], i) => { sort.order[k] = i + 1; });
  }
  // רענן את ה־popover
  const pop = document.getElementById('rep_order_scrim')?.querySelector('div');
  if (pop && pop._refresh) pop._refresh();
}

function _rep_clearOrder(idx) {
  REPORT_STATE.sorts[idx].order = {};
  const pop = document.getElementById('rep_order_scrim')?.querySelector('div');
  if (pop && pop._refresh) pop._refresh();
}

async function _rep_savePreference() {
  const name = prompt('שם להעדפה הזו:');
  if (!name || !name.trim()) return;
  const trimmed = name.trim();
  const config = {
    baseViewId: REPORT_STATE.baseViewId,
    sorts: REPORT_STATE.sorts,
    separateBy: REPORT_STATE.separateBy,
    showChart: REPORT_STATE.showChart,
    noteField: REPORT_STATE.noteField,
  };

  // בדיקה אם כבר קיימת העדפה בשם הזה — אם כן, מציעים לדרוס
  const existing = (_reportPrefsCache || []).find(p =>
    p.name === trimmed && p.user_id === CURRENT_USER.id
  );

  if (existing) {
    if (!confirm(`כבר קיימת העדפה בשם "${trimmed}". לדרוס אותה עם ההגדרות הנוכחיות?`)) return;
    const { error } = await sb.from('report_preferences')
      .update({ config, updated_at: new Date().toISOString() })
      .eq('id', existing.id);
    if (error) { toast('שגיאה בדריסה: ' + error.message, 'warn'); return; }
    await _loadReportPrefs();
    REPORT_STATE._selectedPrefId = existing.id;
    _rep_renderBody();
    toast('עודכן ✓');
  } else {
    const shared = confirm('לשתף עם כל המנהלים?\n\nאישור = משותפת. ביטול = רק לך.');
    const { data, error } = await sb.from('report_preferences').insert({
      user_id: CURRENT_USER.id,
      name: trimmed,
      config,
      is_shared: shared,
    }).select().single();
    if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
    await _loadReportPrefs();
    if (data && data.id) REPORT_STATE._selectedPrefId = data.id;
    _rep_renderBody();
    toast('נשמר ✓');
  }
}

function _rep_loadPreference(id) {
  if (!id) {
    REPORT_STATE._selectedPrefId = null;
    _rep_renderBody();
    return;
  }
  const prefs = _reportPrefsCache || [];
  const p = prefs.find(x => x.id === parseInt(id, 10));
  if (!p) return;
  const c = p.config || {};
  REPORT_STATE.baseViewId  = c.baseViewId ?? null;
  // תאימות אחורה: העדפות ישנות נשמרו עם 3 רמות מיון; נחתוך ל־2 הראשונות.
  const validCats = new Set(REPORT_SORT_CATEGORIES.map(x => x.value));
  const incomingSorts = (Array.isArray(c.sorts) ? c.sorts.slice(0, 2) : [])
    .map(x => (x && validCats.has(x.cat)) ? { cat: x.cat, order: (x.order && typeof x.order === 'object') ? x.order : {} } : { cat: '', order: {} });
  while (incomingSorts.length < 2) incomingSorts.push({ cat: '', order: {} });
  REPORT_STATE.sorts       = incomingSorts;
  REPORT_STATE.separateBy  = ['none', 'seminar', 'seminar_inline', 'sector'].includes(c.separateBy) ? c.separateBy : 'none';
  if (c.baseViewId != null && !getSavedViews().some(v => v.id === c.baseViewId)) REPORT_STATE.baseViewId = null;
  REPORT_STATE.showChart   = !!c.showChart;
  REPORT_STATE.noteField   = !!c.noteField;
  REPORT_STATE._selectedPrefId = p.id;
  _rep_renderBody();
  toast(`נטענה העדפה: ${p.name}`);
}

async function _rep_deleteSelectedPreference() {
  const id = REPORT_STATE._selectedPrefId;
  if (!id) return;
  const p = (_reportPrefsCache || []).find(x => x.id === id);
  if (!p) return;
  // הרשאות מחיקה: בעלים תמיד; אדמין יכול את כולן (לפי RLS).
  // אם זו העדפה של מישהו אחר ואני לא אדמין — RLS ידחה. הכפתור עדיין מופיע אבל
  // הניסיון יכשל בצורה ברורה.
  if (!confirm(`למחוק את ההעדפה "${p.name}"?\n\nהפעולה לא ניתנת לביטול.`)) return;
  const { error } = await sb.from('report_preferences').delete().eq('id', id);
  if (error) { toast('שגיאה במחיקה: ' + error.message, 'warn'); return; }
  REPORT_STATE._selectedPrefId = null;
  await _loadReportPrefs();
  _rep_renderBody();
  toast('נמחקה');
}

// ============================================================
// הפקת PDF — דוח לוועדה
// ============================================================
async function _rep_generate(action /* 'download' | 'print' */) {
  // מחוץ ל-try: כדי שה-finally יחזיר את הטבלה למצבה גם אם הפקת הדוח נכשלה
  let savedState = null;
  // חלון ההדפסה נפתח מיד בלחיצה (אחרת הדפדפן חוסם חלון שנפתח אחרי עבודה ארוכה). אם נחסם — יורד כקובץ.
  let printWin = null;
  if (action === 'print') {
    printWin = window.open('', '_blank');
    if (printWin) { try { printWin.document.write('<title>דוח לוועדה</title><p style="font-family:sans-serif;direction:rtl;padding:20px">מכין את הדוח…</p>'); } catch (e) {} }
    else action = 'download';
  }
  try {
    const closeBtn = document.querySelector('#rep_scrim .apply-big');
    if (closeBtn) { closeBtn.disabled = true; closeBtn.textContent = 'מייצר...'; }

    // החל את הבסיס אם נבחרה תצוגה שמורה (זמני — נחזיר state אחרי)
    if (REPORT_STATE.baseViewId !== null) {
      savedState = getCurrentFilterState();
      const view = getSavedViews().find(v => v.id === REPORT_STATE.baseViewId);
      if (view) applyFilterState(view.state);
    }

    // בנה את הדאטה — VIEW הוא כבר אחרי פילטרים, נמיין מחדש לפי REPORT_STATE.sorts
    const rows = _rep_sortRows([...(VIEW || [])]);
    if (!rows.length) {
      if (printWin) printWin.close();
      alert('אין בנות בתצוגה שנבחרה — אין מה להכניס לדוח.\nבחר תצוגה אחרת או שנה את הסינון.');
      if (closeBtn) { closeBtn.disabled = false; closeBtn.textContent = '📄 הורד PDF'; }
      return;  // ה-finally יחזיר את הטבלה
    }

    // חלק לסקציות
    const sections = _rep_splitSections(rows);

    // ייצור PDF
    const pdf = await _rep_buildPDF(sections);

    // החזר state אם שונה
    if (savedState) { applyFilterState(savedState); savedState = null; }

    if (action === 'download') {
      const ts = _localDateStr();
      pdf.save(`דוח-ועדה-${ts}.pdf`);
    } else {
      // הצג בכרטיסייה שנפתחה מראש — המשתמש לוחץ הדפס
      printWin.location.href = pdf.output('bloburl');
    }

    if (closeBtn) { closeBtn.disabled = false; closeBtn.textContent = '📄 הורד PDF'; }
  } catch (e) {
    if (printWin) { try { printWin.close(); } catch (_) {} }
    console.error('report generate failed:', e);
    alert('שגיאה ביצירת הדוח: ' + (e.message || e));
    const closeBtn = document.querySelector('#rep_scrim .apply-big');
    if (closeBtn) { closeBtn.disabled = false; closeBtn.textContent = '📄 הורד PDF'; }
  } finally {
    // אם הדוח נכשל או נעצר באמצע — להחזיר את הטבלה הראשית לסינון שהיה לפני
    if (savedState) applyFilterState(savedState);
  }
}

function _rep_sortRows(rows) {
  // מיון מולטי־רמתי לפי REPORT_STATE.sorts, ואז שם מלא
  const activeSorts = REPORT_STATE.sorts.filter(s => s.cat);
  rows.sort((a, b) => {
    for (const s of activeSorts) {
      const va = a[s.cat] || '';
      const vb = b[s.cat] || '';
      if (va === vb) continue;
      const oa = s.order[va];
      const ob = s.order[vb];
      // ערכים עם order ממוספר → קודמים ללא order; בין הממוספרים — קטן קודם
      if (oa != null && ob != null) return oa - ob;
      if (oa != null) return -1;
      if (ob != null) return 1;
      // שניהם ללא order → אלף-בית
      return HE_CMP(va, vb);
    }
    // tiebreak: שם מלא
    const na = `${a.family_name || ''} ${a.first_name || ''}`.trim();
    const nb = `${b.family_name || ''} ${b.first_name || ''}`.trim();
    return HE_CMP(na, nb);
  });
  return rows;
}

function _rep_splitSections(rows) {
  // החזרה: array של {title, rows}
  if (REPORT_STATE.separateBy === 'none') {
    return [{ title: '', rows }];
  }
  // 'seminar' ו־'seminar_inline' — שניהם מקבצים לפי סמינר
  const field = (REPORT_STATE.separateBy === 'seminar' || REPORT_STATE.separateBy === 'seminar_inline')
    ? 'placement_seminar'
    : 'sector';
  // קבץ
  const groups = {};
  rows.forEach(r => {
    const k = r[field] || '— ללא —';
    if (!groups[k]) groups[k] = [];
    groups[k].push(r);
  });
  // מיון הקבוצות — לפי order של מיון 1 אם הקטגוריה מתאימה, אחרת אלף-בית
  const firstSort = REPORT_STATE.sorts.find(s => s.cat === field);
  const keys = Object.keys(groups).sort((a, b) => {
    if (firstSort) {
      const oa = firstSort.order[a];
      const ob = firstSort.order[b];
      if (oa != null && ob != null) return oa - ob;
      if (oa != null) return -1;
      if (ob != null) return 1;
    }
    return HE_CMP(a, b);
  });
  return keys.map(k => ({ title: k, rows: groups[k] }));
}

// בנה תוכן תא לעמודה — טיפול מיוחד למוסדות אחים
function _rep_cellText(r, col) {
  // מוסדות אחים — אגרגציה: שם מוסד + כמות, אלף-בית, שורה לכל מוסד
  if (col.key === 'sibling_inst_display' || col.siblings) {
    const names = r.sibling_institutions || [];
    if (!names.length) return '—';
    const counts = {};
    names.forEach(n => { counts[n] = (counts[n] || 0) + 1; });
    return Object.entries(counts)
      .sort((a, b) => HE_CMP(a[0], b[0]))
      .map(([n, c]) => `${n} - ${c}`)
      .join('\n');
  }
  const v = r[col.key];
  if (v == null) return '';
  if (Array.isArray(v)) return v.join(', ');
  return String(v);
}

async function _rep_buildPDF(sections) {
  // jsPDF — Landscape A4: 297mm × 210mm
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  await embedDavidFont(pdf);

  const PAGE_W = 297, PAGE_H = 210;
  const MARGIN = 7;             // שוליים מצומצמים — קרוב יותר לקצה
  const usableW = PAGE_W - MARGIN * 2;
  const HEADER_H = 14;          // מקום לכותרת
  const FOOTER_H = 7;           // מקום לפוטר
  const TABLE_TOP = MARGIN + HEADER_H;
  const TABLE_BOTTOM = PAGE_H - MARGIN - FOOTER_H;

  // עמודות מהתצוגה הנוכחית (הבסיס כבר הוחל אם נצרך)
  let cols = COLS.filter(c => c.visible);
  if (!cols.length) throw new Error('אין עמודות נראות בתצוגה');

  // חשב רוחבי עמודות אוטומטית
  pdf.setFont('David', 'normal');
  pdf.setFontSize(9);

  function textW(s) {
    if (!s) return 0;
    return pdf.getTextWidth(s);
  }

  // לכל עמודה — מצא את הטקסט הכי רחב (כולל כותרת); תן רוחב טבעי + padding
  const PADDING_X = 1;   // מ"מ — padding מצומצם בכל צד
  const MIN_W = 18;      // לפחות 3-4 תווים — מונע שבירת מילים
  const MAX_W = 70;      // גג לעמודה אחת

  // אגרגציה של תכני התאים — נחשב לפעם אחת כדי לחשב רוחב + לרנדר
  const allRows = sections.flatMap(s => s.rows);
  const cellTextCache = new Map();  // row.id+colKey → text
  function getCellText(r, col) {
    const key = (r.id || r.national_id || '') + '|' + col.key;
    if (cellTextCache.has(key)) return cellTextCache.get(key);
    const t = _rep_cellText(r, col);
    cellTextCache.set(key, t);
    return t;
  }

  // === הסר עמודות ריקות (כל הבנות בלי ערך) ===
  cols = cols.filter(col => allRows.some(r => {
    const t = getCellText(r, col);
    return t && t.trim() && t.trim() !== '—';
  }));
  if (!cols.length) throw new Error('כל העמודות ריקות — אין מה להציג');

  // === Word-safe wrap — לא שובר מילה בעברית/אנגלית באמצע ===
  function wrapWordSafe(text, maxWidth) {
    const out = [];
    for (const para of (text || '').split('\n')) {
      const words = para.split(/\s+/).filter(Boolean);
      if (!words.length) { out.push(''); continue; }
      let line = '';
      for (const w of words) {
        const candidate = line ? line + ' ' + w : w;
        if (pdf.getTextWidth(candidate) <= maxWidth) {
          line = candidate;
        } else {
          if (line) { out.push(line); line = ''; }
          if (pdf.getTextWidth(w) <= maxWidth) {
            line = w;
          } else {
            // מילה ארוכה מדי לבדה — שבור בתווים
            let chunk = '';
            for (const ch of [...w]) {
              const c2 = chunk + ch;
              if (pdf.getTextWidth(c2) > maxWidth && chunk) {
                out.push(chunk); chunk = ch;
              } else { chunk = c2; }
            }
            line = chunk;
          }
        }
      }
      if (line) out.push(line);
    }
    return out.length ? out : [''];
  }

  // === קיצור חכם של כותרת אם רחבה מדי לעמודה ===
  function fitHeaderLabel(label, maxWidth) {
    pdf.setFont('David', 'bold');
    if (pdf.getTextWidth(label) <= maxWidth) return label;
    const words = label.split(/\s+/).filter(Boolean);
    if (words.length > 1) {
      // נסה מילה אחרונה (אם משמעותית — לא מספר ולא תו בודד)
      const last = words[words.length - 1];
      if (last.length >= 2 && !/^\d+$/.test(last) && pdf.getTextWidth(last) <= maxWidth) {
        return last;
      }
      // נסה מילה ראשונה
      const first = words[0];
      if (first.length >= 2 && pdf.getTextWidth(first) <= maxWidth) {
        return first;
      }
    }
    // קיצור עם "…"
    let s = label;
    while (s.length > 1 && pdf.getTextWidth(s + '…') > maxWidth) s = s.slice(0, -1);
    return s + '…';
  }

  const naturalW = cols.map(col => {
    let maxLine = textW(col.label);
    for (const r of allRows) {
      const text = getCellText(r, col);
      text.split('\n').forEach(line => {
        const w = textW(line);
        if (w > maxLine) maxLine = w;
      });
    }
    return Math.min(MAX_W, Math.max(MIN_W, maxLine + PADDING_X * 2));
  });

  let totalW = naturalW.reduce((a, b) => a + b, 0);

  // אם רחב מדי — צמצם את ה"גמישות": מוסדות אחים והערה
  const flexibleKeys = new Set(['sibling_inst_display', 'notes', 'placement_note']);
  if (totalW > usableW) {
    const overflow = totalW - usableW;
    const flexIndices = cols.map((c, i) => flexibleKeys.has(c.key) || c.siblings ? i : -1).filter(i => i >= 0);
    if (flexIndices.length > 0) {
      // הורד בצורה פרופורציונלית מהעמודות הגמישות (לא מתחת ל־MIN_W)
      const flexTotal = flexIndices.reduce((s, i) => s + naturalW[i], 0);
      flexIndices.forEach(i => {
        const share = (naturalW[i] / flexTotal) * overflow;
        naturalW[i] = Math.max(MIN_W, naturalW[i] - share);
      });
      totalW = naturalW.reduce((a, b) => a + b, 0);
    }
    // אם עדיין רחב — צמצם הכל פרופורציונלית
    if (totalW > usableW) {
      const ratio = usableW / totalW;
      for (let i = 0; i < naturalW.length; i++) {
        naturalW[i] = Math.max(MIN_W, naturalW[i] * ratio);
      }
    }
  }

  // עכשיו cols עם רוחב סופי
  const colW = naturalW;
  const finalTableW = colW.reduce((a, b) => a + b, 0);
  // ממורכז על הדף
  const tableLeftX = MARGIN + (usableW - finalTableW) / 2;

  // ===== Helpers per page =====
  const headerDate = formatHebrewDateFull(new Date());

  function drawPageHeader(sectionTitle, sectionRowCount) {
    pdf.setFont('David', 'bold');
    pdf.setFontSize(14);
    // כותרת ראשית — במרכז
    pdf.text(bidi(`ועדת רבנים — ${headerDate}`), PAGE_W / 2, MARGIN + 5, { align: 'center' });
    if (sectionTitle) {
      pdf.setFontSize(12);
      pdf.setTextColor(30, 58, 138);
      // בהפרדה לפי סמינר — נוסיף את "סה"כ למוסד" (כמו בכותרות ה־inline)
      let subText;
      if (REPORT_STATE.separateBy === 'seminar') {
        const totalAtInst = (ROWS || []).filter(r => r.placement_seminar === sectionTitle).length;
        subText = `${sectionTitle} — ${sectionRowCount} בנות לשיבוץ (סה"כ למוסד ${totalAtInst} בנות)`;
      } else {
        subText = `${sectionTitle} — ${sectionRowCount} ${sectionRowCount === 1 ? 'בת' : 'בנות'}`;
      }
      pdf.text(bidi(subText), PAGE_W / 2, MARGIN + 11, { align: 'center' });
      pdf.setTextColor(0, 0, 0);
    }
    // אין קו אופקי נפרד — הטבלה עצמה ממוסגרת
  }

  function drawPageFooter(pageNum, totalPages) {
    pdf.setFont('David', 'normal');
    pdf.setFontSize(10);
    pdf.setTextColor(100);
    // bidi חובה — אחרת "עמוד" נראה כ"דומע" במציג ה־PDF
    pdf.text(bidi(`עמוד ${pageNum} / ${totalPages}`), PAGE_W / 2, PAGE_H - MARGIN - 1, { align: 'center' });
    pdf.setTextColor(0, 0, 0);
  }

  function drawTableHeader(yTop) {
    pdf.setFont('David', 'bold');
    pdf.setFontSize(9.5);
    pdf.setDrawColor(30, 58, 138);
    pdf.setLineWidth(0.4);
    pdf.setFillColor(219, 234, 254);
    const HEAD_H = 7;
    pdf.rect(tableLeftX, yTop, finalTableW, HEAD_H, 'FD');
    let x = tableLeftX;
    // ציור מימין לשמאל — נציג את העמודה הראשונה (cols[0]) בקצה הימני
    for (let i = cols.length - 1; i >= 0; i--) {
      const w = colW[i];
      if (i > 0) pdf.line(x + w, yTop, x + w, yTop + HEAD_H);
      const labelFitted = fitHeaderLabel(cols[i].label || '', w - PADDING_X * 2);
      pdf.text(bidi(labelFitted), x + w / 2, yTop + 4.8, { align: 'center' });
      x += w;
    }
    return yTop + HEAD_H;
  }

  // תא ארוך במיוחד (הערה של עמוד שלם) — נחתך עם "…" כדי שבלוק של בת לא יחרוג מעמוד
  const MAX_CELL_LINES = 24;
  function wrapCell(text, width) {
    const lines = wrapWordSafe(text, width);
    if (lines.length <= MAX_CELL_LINES) return lines;
    const cut = lines.slice(0, MAX_CELL_LINES);
    cut[MAX_CELL_LINES - 1] = cut[MAX_CELL_LINES - 1] + ' …';
    return cut;
  }

  // חישוב גובה שורה לפי wrap (עברית) — word-safe
  function rowHeight(r) {
    let maxLines = 1;
    pdf.setFont('David', 'normal');
    pdf.setFontSize(9);
    for (let i = 0; i < cols.length; i++) {
      const text = getCellText(r, cols[i]);
      const wrapped = wrapCell(text, colW[i] - PADDING_X * 2);
      if (wrapped.length > maxLines) maxLines = wrapped.length;
    }
    return Math.max(6, 2.5 + maxLines * 4);   // 4mm per line + 2.5 padding
  }

  // מונה שורות שצויירו — לזברה לפי שורות
  let _zebraIdx = 0;
  function _zebraReset() { _zebraIdx = 0; }

  const NOTE_ROW_H = 7;    // גובה השורה הריקה להערה (בכתב יד) — מצומצם

  // האם להציג שורת הערה לבת זו — דילוג על בנות עם שיבוץ בהסכמה (אין צורך)
  function _shouldShowNote(r) {
    return REPORT_STATE.noteField && r.placement_status !== 'שיבוץ בהסכמה';
  }

  // גובה כולל של "בלוק בת" — שורת הנתונים + שורת ההערה אם רלוונטית
  function totalRowHeight(r) {
    return rowHeight(r) + (_shouldShowNote(r) ? NOTE_ROW_H : 0);
  }

  function drawRow(r, yTop) {
    const dataH = rowHeight(r);
    const wantNote = _shouldShowNote(r);
    const noteH = wantNote ? NOTE_ROW_H : 0;
    const totalH = dataH + noteH;

    pdf.setFont('David', 'normal');
    pdf.setFontSize(9);

    // === רקע ה"בלוק" (data + note): שיבוץ בהסכמה → ירוק; אחרת → zebra ===
    const placedConsent = r.placement_status === 'שיבוץ בהסכמה';
    if (placedConsent) {
      pdf.setFillColor(240, 253, 244);   // #f0fdf4 — ירוק בהיר־מאד
      pdf.rect(tableLeftX, yTop, finalTableW, totalH, 'F');
    } else if (_zebraIdx % 2 === 1) {
      pdf.setFillColor(241, 245, 249);   // #f1f5f9 — אפור בהיר עדין
      pdf.rect(tableLeftX, yTop, finalTableW, totalH, 'F');
    }
    _zebraIdx++;

    // === קו עליון של הבלוק — אחרי הרקע, מבטיח שקו ההפרדה מהבת הקודמת
    //     לעולם לא ייעלם (גם אם הרקע של הבת הזו מכסה את הקו התחתון שלה) ===
    pdf.setDrawColor(150);
    pdf.setLineWidth(0.25);
    pdf.line(tableLeftX, yTop, tableLeftX + finalTableW, yTop);

    // === שורת הנתונים — קווים אנכיים + תוכן ===
    pdf.setDrawColor(150);
    pdf.setLineWidth(0.25);
    let x = tableLeftX;
    for (let i = cols.length - 1; i >= 0; i--) {
      const w = colW[i];
      if (i > 0) {
        // הקו בין cols[0] (שם — הימני ביותר) ל־cols[1] גולש מטה גם דרך שורת ההערה,
        // כי "תא השם" משותף לשתי השורות. שאר הקווים נעצרים בסוף שורת הנתונים.
        const extendThruNote = (i === 1) && wantNote;
        const lineEndY = yTop + (extendThruNote ? totalH : dataH);
        pdf.line(x + w, yTop, x + w, lineEndY);
      }
      const text = getCellText(r, cols[i]);
      const lines = wrapCell(text, w - PADDING_X * 2);
      // מרכוז אנכי: עמודת השם (i==0) משתמשת בגובה הכולל כי היא ממוזגת
      // עם שורת ההערה. שאר העמודות — רק בגובה שורת הנתונים.
      const effectiveH = (i === 0 && wantNote) ? totalH : dataH;
      const textBlockH = lines.length * 4;
      const padTop = Math.max(0, (effectiveH - textBlockH) / 2);
      lines.forEach((line, li) => {
        const looksHe = /[֐-׿]/.test(line);
        const yy = yTop + padTop + 3.5 + li * 4;
        if (looksHe) pdf.text(bidi(line), x + w / 2, yy, { align: 'center' });
        else         pdf.text(line,       x + w / 2, yy, { align: 'center' });
      });
      x += w;
    }

    // === שורת הערה (אם הופעלה) ===
    if (wantNote) {
      const noteY = yTop + dataH;
      const nameColX = tableLeftX + (finalTableW - colW[0]);  // קצה שמאל של עמודת השם
      // קו אופקי בין שורת הנתונים לשורת ההערה — רק באזור ההערה,
      // לא תחת עמודת השם (כדי שהשם ייראה כתא אחד ממוזג לשתי השורות).
      pdf.line(tableLeftX, noteY, nameColX, noteY);
      // תווית "החלטת הרבנים:" בקצה הימני של שורת ההערה, ממורכזת אנכית
      pdf.setFont('David', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(100);
      const labelBaselineY = noteY + (NOTE_ROW_H / 2) + 1.4;
      pdf.text(bidi('החלטת הרבנים:'), nameColX - 2, labelBaselineY, { align: 'right' });
      pdf.setTextColor(0, 0, 0);
    }

    // === תחתית + מסגרת חיצונית של ה"בלוק" כולו — קווים דקים אחידים ===
    pdf.setDrawColor(150);
    pdf.setLineWidth(0.25);
    pdf.line(tableLeftX, yTop + totalH, tableLeftX + finalTableW, yTop + totalH);
    pdf.line(tableLeftX, yTop, tableLeftX, yTop + totalH);                              // קצה שמאל
    pdf.line(tableLeftX + finalTableW, yTop, tableLeftX + finalTableW, yTop + totalH);  // קצה ימין
    return totalH;
  }

  // === ציור עוגה לפי שיוך ===
  // sectionInfo:
  //   { groupingField, groupingValue } → כל הבנות בקבוצה (לדוג' כל הסמינר)
  //   { useAllRows: true }             → כל האוכלוסייה במערכת
  //   { fallbackRows }                 → סט מסויים שכבר חושב (לא בשימוש כעת)
  function drawSectorPie(sectionInfo, centerX, centerY, radius) {
    let rows;
    if (sectionInfo.groupingField && sectionInfo.groupingValue) {
      rows = (ROWS || []).filter(r => r[sectionInfo.groupingField] === sectionInfo.groupingValue);
    } else if (sectionInfo.useAllRows) {
      rows = ROWS || [];
    } else {
      rows = sectionInfo.fallbackRows || [];
    }
    const counts = {};
    rows.forEach(r => {
      const k = r.sector || '— ללא שיוך —';
      counts[k] = (counts[k] || 0) + 1;
    });
    const total = rows.length;
    if (total === 0) return;
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const colors = [
      [59, 130, 246],   // כחול
      [16, 185, 129],   // ירוק
      [245, 158, 11],   // ענבר
      [239, 68, 68],    // אדום
      [139, 92, 246],   // סגול
      [107, 114, 128],  // אפור
    ];

    // צייר עוגה כסקטורים בעזרת canvas → image
    const canvas = document.createElement('canvas');
    const size = 300;
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    let start = -Math.PI / 2;
    entries.forEach(([k, n], i) => {
      const angle = (n / total) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(size/2, size/2);
      ctx.arc(size/2, size/2, size/2 - 4, start, start + angle);
      ctx.closePath();
      const [r,g,b] = colors[i % colors.length];
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fill();
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 2;
      ctx.stroke();
      start += angle;
    });
    const dataUrl = canvas.toDataURL('image/png');
    const diam = radius * 2;
    pdf.addImage(dataUrl, 'PNG', centerX - radius, centerY - radius, diam, diam);

    // מקרא
    pdf.setFont('David', 'normal');
    pdf.setFontSize(9);
    let ly = centerY - radius;
    entries.forEach(([k, n], i) => {
      const [r,g,b] = colors[i % colors.length];
      pdf.setFillColor(r, g, b);
      pdf.rect(centerX + radius + 6, ly, 4, 4, 'F');
      const pct = Math.round((n / total) * 100);
      pdf.text(bidi(`${k} — ${n} (${pct}%)`), centerX + radius + 12, ly + 3.5);
      ly += 6;
    });
  }

  // === שורת כותרת בסגנון inline (לסמינרים ברצף) ===
  // עיצוב זהה לכותרת הסקציה ב"סמינרים בנפרד": טקסט בולט במרכז, בלי קופסה.
  function drawInlineSectionHeader(title, count, yTop) {
    const H = 7;
    pdf.setFont('David', 'bold');
    pdf.setFontSize(12);
    pdf.setTextColor(30, 58, 138);     // כחול כהה
    const totalAtInst = (ROWS || []).filter(r => r.placement_seminar === title).length;
    const text = `${title} — ${count} בנות לשיבוץ (סה"כ למוסד ${totalAtInst} בנות)`;
    pdf.text(bidi(text), PAGE_W / 2, yTop + 5, { align: 'center' });
    pdf.setTextColor(0, 0, 0);
    return H;
  }

  // ============================================================
  // דף דשבורד — סיכום קצר בראש הדוח (תמיד, בכל מצב)
  // ============================================================
  function drawDashboardPage(allReportRows) {
    drawPageHeader('', 0);
    let y = TABLE_TOP + 14;

    // === ספירות גדולות ===
    pdf.setFont('David', 'bold');
    pdf.setTextColor(30, 58, 138);
    pdf.setFontSize(20);
    pdf.text(bidi(`סה"כ בנות במחזור: ${(ROWS || []).length}`), PAGE_W / 2, y, { align: 'center' });
    y += 12;
    pdf.setFontSize(18);
    pdf.text(bidi(`סה"כ: ${allReportRows.length}`), PAGE_W / 2, y, { align: 'center' });
    y += 16;

    // === פירוט סטטוסים — 4 שורות ===
    pdf.setTextColor(0, 0, 0);
    pdf.setFont('David', 'normal');
    pdf.setFontSize(13);
    const statuses = [
      'שיבוץ בהסכמה',
      'הסכמת סמינר בלבד',
      'הסכמת הורים בלבד',
      'שיבוץ ללא הסכמה',
    ];
    statuses.forEach(s => {
      const count = allReportRows.filter(r => r.placement_status === s).length;
      pdf.text(bidi(`${s} — ${count} בנות`), PAGE_W / 2, y, { align: 'center' });
      y += 7;
    });
    y += 10;

    // === עוגה לפי שיוך — לבנות הדוח עצמן ===
    pdf.setFont('David', 'bold');
    pdf.setFontSize(12);
    pdf.setTextColor(30, 58, 138);
    pdf.text(bidi('התפלגות לפי שיוך — בנות הדוח'), PAGE_W / 2, y, { align: 'center' });
    pdf.setTextColor(0, 0, 0);
    y += 6;
    drawSectorPie({ fallbackRows: allReportRows }, PAGE_W / 2, y + 28, 28);
  }

  // ===== ציור כל סקציה =====
  const pageMap = [];   // [{sectionIdx, page, totalInSection, isDashboard?}]
  const isInline = REPORT_STATE.separateBy === 'seminar_inline';

  // === דשבורד תמיד ראשון ===
  const allReportRows = sections.flatMap(s => s.rows);
  drawDashboardPage(allReportRows);
  pageMap.push({ isDashboard: true });

  if (isInline) {
    // === מצב inline: רצף אחד; כותרות סמינר בתוך הזרימה; פגינציה רציפה ===
    pdf.addPage();   // אחרי דף הדשבורד
    let pageNum = 1;
    drawPageHeader('', 0);   // בלי כותרת סקציה — כי זה רצף
    let y = drawTableHeader(TABLE_TOP);
    _zebraReset();
    pageMap.push({ sectionIdx: 0, page: pageNum });

    for (let si = 0; si < sections.length; si++) {
      const section = sections[si];
      if (!section.rows.length) continue;

      // כותרת inline לכל סקציה — כולל הראשונה. עיצוב כמו בכותרת "סמינרים בנפרד".
      const GAP_BEFORE = (si > 0) ? 5 : 1;   // אחרי סקציה קודמת — קצת רווח לעין
      const INLINE_H = 7;
      const firstRowH = totalRowHeight(section.rows[0]);   // כולל שורת הערה אם הופעלה
      // smart break — אם אין מקום לרווח + כותרת + לפחות שורה אחת → עמוד חדש
      if (y + GAP_BEFORE + INLINE_H + firstRowH > TABLE_BOTTOM) {
        pdf.addPage();
        pageNum++;
        drawPageHeader('', 0);
        y = drawTableHeader(TABLE_TOP);
        _zebraReset();
        pageMap.push({ sectionIdx: si, page: pageNum });
      } else {
        y += GAP_BEFORE;
      }
      drawInlineSectionHeader(section.title, section.rows.length, y);
      y += INLINE_H;
      // קו אופקי שמתחיל את הטבלה החדשה — כי לכותרת inline אין תחתית משלה
      pdf.setDrawColor(150);
      pdf.setLineWidth(0.25);
      pdf.line(tableLeftX, y, tableLeftX + finalTableW, y);
      _zebraReset();   // אחרי כותרת סמינר — להתחיל לבן

      for (let ri = 0; ri < section.rows.length; ri++) {
        const r = section.rows[ri];
        const rh = totalRowHeight(r);   // כולל שורת הערה אם הופעלה
        if (y + rh > TABLE_BOTTOM) {
          pdf.addPage();
          pageNum++;
          drawPageHeader('', 0);
          y = drawTableHeader(TABLE_TOP);
          _zebraReset();
          pageMap.push({ sectionIdx: si, page: pageNum });
        }
        drawRow(r, y);
        y += rh;
      }
    }

    // תרשים בסוף (אם הופעל) — כלל האוכלוסייה
    if (REPORT_STATE.showChart) {
      const CHART_H = 60;
      if (y + 14 + CHART_H > TABLE_BOTTOM) {
        pdf.addPage();
        pageNum++;
        drawPageHeader('', 0);
        y = TABLE_TOP;
        pageMap.push({ sectionIdx: 0, page: pageNum });
      }
      pdf.setFont('David', 'bold');
      pdf.setFontSize(10);
      pdf.text(bidi(`התפלגות לפי שיוך — כלל האוכלוסייה (${(ROWS || []).length} בנות)`), PAGE_W / 2, y + 6, { align: 'center' });
      drawSectorPie({ useAllRows: true }, PAGE_W / 2, y + 8 + 25, 22);
    }

    // כל העמודים חולקים את אותו total
    pageMap.forEach(p => { p.totalInSection = pageNum; });

  } else {
    // === מצב רגיל (none / seminar בנפרד / sector בנפרד) — כל סקציה בעמוד נפרד ===
    // (אין יותר isFirstPage — דף הדשבורד כבר נוצר, אז תמיד addPage לפני סקציה)
    for (let si = 0; si < sections.length; si++) {
      const section = sections[si];
      let pageOfSection = 1;
      pdf.addPage();
      drawPageHeader(section.title, section.rows.length);
      let y = drawTableHeader(TABLE_TOP);
      _zebraReset();

      let pageStartIdx = pageMap.length;
      pageMap.push({ sectionIdx: si, page: pageOfSection });

      for (let ri = 0; ri < section.rows.length; ri++) {
        const r = section.rows[ri];
        const rh = totalRowHeight(r);   // כולל שורת הערה אם הופעלה
        if (y + rh > TABLE_BOTTOM) {
          pdf.addPage();
          pageOfSection++;
          drawPageHeader(section.title, section.rows.length);
          y = drawTableHeader(TABLE_TOP);
          _zebraReset();
          pageMap.push({ sectionIdx: si, page: pageOfSection });
        }
        drawRow(r, y);
        y += rh;
      }

      // תרשים בסוף הסקציה
      if (REPORT_STATE.showChart) {
        const CHART_H = 60;
        if (y + 14 + CHART_H > TABLE_BOTTOM) {
          pdf.addPage();
          pageOfSection++;
          drawPageHeader(section.title, section.rows.length);
          y = TABLE_TOP;
          pageMap.push({ sectionIdx: si, page: pageOfSection });
        }
        const chartCenterX = PAGE_W / 2;
        const chartCenterY = y + 8 + 25;

        const sectionInfo = (REPORT_STATE.separateBy === 'seminar')
          ? { groupingField: 'placement_seminar', groupingValue: section.title }
          : { useAllRows: true };

        pdf.setFont('David', 'bold');
        pdf.setFontSize(10);
        const pieLabel = (REPORT_STATE.separateBy === 'seminar')
          ? `התפלגות מלאה — ${section.title} (כל הבנות במוסד)`
          : `התפלגות לפי שיוך — כלל האוכלוסייה (${(ROWS || []).length} בנות)`;
        pdf.text(bidi(pieLabel), PAGE_W / 2, y + 6, { align: 'center' });

        drawSectorPie(sectionInfo, chartCenterX, chartCenterY, 22);
      }

      for (let k = pageStartIdx; k < pageMap.length; k++) {
        pageMap[k].totalInSection = pageOfSection;
      }
    }
  }

  // הוסף פוטר לכל עמוד (מדלגים על דף הדשבורד — הוא ללא פוטר ממוספר)
  for (let p = 0; p < pageMap.length; p++) {
    const info = pageMap[p];
    if (info.isDashboard) continue;
    pdf.setPage(p + 1);
    drawPageFooter(info.page, info.totalInSection);
  }

  return pdf;
}

// ============================================================

// מעביר את כפתור "עמודות" ל־hdr-bottom כשהסינונים מתרחבים.
// (btn_report עבר באופן קבוע ל־.hdr-bottom — הוא לא חלק מהלוגיקה כאן יותר.)
function arrangeResponsiveHeader() {
  const btnCols = document.getElementById('btn_cols');
  const filters = document.querySelector('.filters');
  const hdrBottom = document.querySelector('.hdr-bottom');
  const colPicker = document.getElementById('col_picker');
  if (!btnCols || !filters || !hdrBottom || !colPicker) return;

  const isMobile = window.innerWidth <= 640;

  // btn_cols מתחיל ב־filters לצורך מדידה
  if (btnCols.parentElement !== filters) filters.insertBefore(btnCols, colPicker);

  // בודק אם יש wrap — איזשהו פריט שיורד לשורה השנייה
  const items = Array.from(filters.children).filter(el => !el.classList.contains('popover'));
  if (items.length >= 2) {
    const firstTop = items[0].offsetTop;
    const wrapped = items.some(el => el.offsetTop > firstTop + 5);
    if (isMobile || wrapped) {
      hdrBottom.appendChild(btnCols);
    }
  }
}

async function doLogout() {
  if (!confirm('להתנתק מהמערכת?')) return;
  await sb.auth.signOut();
  window.location.href = './login.html';
}

// === PWA: Service Worker + הצעה אוטומטית להתקנה ===
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// PWA install banner — מושבת לבקשת המשתמש (לא מציגים יותר)
let _deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  // לא קוראים ל־showInstallBanner — ההצעה להתקנה לא תיגלה.
});

function showInstallBanner() {
  if (localStorage.getItem('pwa_install_dismissed') === '1') return;
  if (document.getElementById('pwa_install_banner')) return;
  const banner = document.createElement('div');
  banner.id = 'pwa_install_banner';
  banner.style.cssText = `
    position: fixed; bottom: 16px; left: 16px; right: 16px;
    background: linear-gradient(135deg, #0ea5e9, #0284c7); color: white;
    padding: 12px 16px; border-radius: 12px; box-shadow: 0 6px 20px rgba(0,0,0,0.2);
    display: flex; align-items: center; gap: 10px; z-index: 5000;
    max-width: 480px; margin: 0 auto;
  `;
  banner.innerHTML = `
    <span style="font-size:24px;">🎓</span>
    <div style="flex:1;">
      <div style="font-weight:700; font-size:14px;">התקן את האפליקציה</div>
      <div style="font-size:12px; opacity:0.9;">לחץ "התקן" — תוכל לפתוח אותה ישר ממסך הבית</div>
    </div>
    <button id="pwa_install_btn" style="background:white; color:#0284c7; border:0; padding:8px 14px; border-radius:6px; font-weight:700; cursor:pointer; font-family:inherit; font-size:13px;">התקן</button>
    <button id="pwa_install_close" style="background:transparent; color:white; border:0; font-size:22px; cursor:pointer; padding:0 6px;" title="סגור">×</button>
  `;
  document.body.appendChild(banner);
  document.getElementById('pwa_install_btn').onclick = async () => {
    if (!_deferredInstallPrompt) return;
    _deferredInstallPrompt.prompt();
    const choice = await _deferredInstallPrompt.userChoice;
    _deferredInstallPrompt = null;
    banner.remove();
  };
  document.getElementById('pwa_install_close').onclick = () => {
    localStorage.setItem('pwa_install_dismissed', '1');
    banner.remove();
  };
}

