function renderHeader() {
  const thead = document.getElementById('thead_row');
  const visible = COLS.filter(c => c.visible);
  let html = visible.map(c => {
    const sortArrow = sortKey === c.key ? (sortDir > 0 ? ' ▲' : ' ▼') : '';
    const active = COL_FILTERS[c.key] && COL_FILTERS[c.key].size ? ' active' : '';
    return `<th data-key="${c.key}">
      <span class="th-label" data-sort="${c.key}">${c.label}${sortArrow}</span>
      <span class="th-filter${active}" data-filter-col="${c.key}" title="סינון בעמודה">▼</span>
    </th>`;
  }).join('');
  // עמודת bulk select בכותרת
  if (EDIT_MODE) {
    html = `<th class="row-check"><input type="checkbox" id="bulk_master_cb" title="סמן את כל הבנות הנראות"></th>` + html;
  }
  if (EDIT_MODE && canDeleteGirls()) html += '<th style="width:34px"></th>';
  thead.innerHTML = html;
  // master checkbox handler
  const masterCb = document.getElementById('bulk_master_cb');
  if (masterCb) {
    masterCb.checked = VIEW.length > 0 && VIEW.every(r => BULK_SELECTED.has(r.id));
    masterCb.addEventListener('click', (e) => {
      e.stopPropagation();
      if (masterCb.checked) VIEW.forEach(r => BULK_SELECTED.add(r.id));
      else VIEW.forEach(r => BULK_SELECTED.delete(r.id));
      render();  // יציג מחדש עם הסימון
      updateBulkBar();
    });
  }

  // Sort click
  thead.querySelectorAll('.th-label').forEach(el => {
    el.addEventListener('click', () => {
      const k = el.dataset.sort;
      if (sortKey === k) sortDir *= -1; else { sortKey = k; sortDir = 1; }
      renderHeader();  // לעדכן את החצים
      applyFilters();
    });
  });

  // Filter click → popover
  thead.querySelectorAll('.th-filter').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      openColFilter(el, el.dataset.filterCol);
    });
  });
}

function openColFilter(iconEl, colKey) {
  // סגור אחרים
  document.querySelectorAll('.popover.open').forEach(p => p.classList.remove('open'));

  // פופובר תלוי באלמנט שהקליקו עליו (יוצר אם עוד לא קיים)
  let pop = document.getElementById('col_filter_pop');
  if (!pop) {
    pop = document.createElement('div');
    pop.id = 'col_filter_pop';
    pop.className = 'popover';
    document.body.appendChild(pop);
  }

  if (!COL_FILTERS[colKey]) COL_FILTERS[colKey] = new Set();
  const selected = COL_FILTERS[colKey];

  // snapshot לפני שינויים
  const snapshot = new Set(selected);

  // ערכים ייחודיים — אם העמודה היא מערך (כמו מוסדות אחים), flatten
  const col = ALL_COLS.find(c => c.key === colKey);
  const srcKey = col && col.filterFromKey ? col.filterFromKey : colKey;
  const rawValues = ROWS.flatMap(r => {
    const v = r[srcKey];
    if (Array.isArray(v)) {
      return v.length === 0 ? [null] : v;
    }
    return [v];
  });
  const allValues = uniqWithEmpty(rawValues);

  // הדגל "אחיות בסמינר" הועבר לסינון העליון של "קטגוריית מוסד אחים"
  const SIB_SEMINAR_FLAG = '__אחיות_בסמינר__';

  pop.innerHTML = `
    <div class="actions">
      <button type="button" data-act="all">הכל</button>
      <button type="button" data-act="none">נקה</button>
      <button type="button" class="done" data-act="confirm">אישור</button>
      <button type="button" class="close-x" data-act="cancel" title="ביטול">×</button>
    </div>
    <input class="search" placeholder="חיפוש...">
    <div class="opts">
      ${allValues.map(v => `
        <label><input type="checkbox" value="${_esc(String(v))}" ${selected.has(v) ? 'checked' : ''}>${v === EMPTY_MARKER ? '(ריק)' : _esc(String(v))}</label>
      `).join('')}
    </div>`;

  // כל ה־checkboxes (רגילים + מיוחד "אחיות בסמינר")
  pop.querySelectorAll('input[type="checkbox"]').forEach(cb => {
    cb.addEventListener('change', () => {
      if (cb.checked) selected.add(cb.value); else selected.delete(cb.value);
      applyFilters();
      renderHeader();
    });
  });
  pop.querySelector('[data-act="all"]').addEventListener('click', () => {
    selected.clear();
    allValues.forEach(v => selected.add(String(v)));   // כמו value של תיבת הסימון — אחרת כן/לא לא נתפסים
    pop.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      if (cb.value !== SIB_SEMINAR_FLAG) cb.checked = true;
    });
    applyFilters();
    renderHeader();
  });
  pop.querySelector('[data-act="none"]').addEventListener('click', () => {
    selected.clear();
    pop.querySelectorAll('input[type="checkbox"]').forEach(cb => cb.checked = false);
    applyFilters();
    renderHeader();
  });
  pop.querySelector('[data-act="confirm"]').addEventListener('click', () => {
    pop.classList.remove('open');
  });
  pop.querySelector('[data-act="cancel"]').addEventListener('click', () => {
    selected.clear();
    snapshot.forEach(v => selected.add(v));
    applyFilters();
    renderHeader();
    pop.classList.remove('open');
  });
  pop.querySelector('.search').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    pop.querySelectorAll('.opts label').forEach(l => {
      l.style.display = l.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  });

  // מיקום הפופ־אפ מתחת לאייקון
  const r = iconEl.getBoundingClientRect();
  pop.style.position = 'fixed';
  pop.style.top = (r.bottom + 4) + 'px';
  pop.style.left = Math.max(10, r.left - 180) + 'px';
  pop.classList.add('open');
}

function renderCell(col, r) {
  const v = r[col.key];
  if (col.badge) return badge(v);
  if (col.bold) return `<b>${_esc(v || '')}</b>`;
  // עמודת מוסדות אחים — לחיץ, מציג טולטיפ
  if (col.siblings) {
    if (!r.sibling_count) return '<span style="color:var(--muted)">—</span>';
    return `<span class="sib-cell" data-gid="${r.id}" title="לחץ לפרטי אחים">${_esc(v || '')} <span style="color:var(--muted); font-size:11px;">👥</span></span>`;
  }
  // תיבת סימון bool — ✓ אם true, — אם false. לחיצה בעריכה = toggle.
  if (col.edit && col.edit.type === 'bool') {
    return v
      ? '<span style="color:#059669; font-weight:700;">✓</span>'
      : '<span style="color:var(--muted)">—</span>';
  }
  // מכתב הורים — checkmark אם נשלח, ריק אם לא. ריחוף = תאריך + שעה
  if (col.edit && col.edit.type === 'parent_letter') {
    if (!v) return '<span style="color:var(--muted)">—</span>';
    const d = new Date(v);
    const tip = d.toLocaleDateString('he-IL', { day:'2-digit', month:'2-digit', year:'2-digit' }) + ' ' +
                d.toLocaleTimeString('he-IL', { hour:'2-digit', minute:'2-digit' });
    return `<span style="color:#059669; font-weight:600;" title="נשלח: ${tip}">✓</span>`;
  }
  // ת.ז — אם לא תקינה, להציג בצבע שונה
  if ((col.key === 'national_id' || col.key === 'mother_national_id' || col.key === 'father_national_id') && v && !isValidIsraeliId(v)) {
    return `<span style="color:#dc2626;" title="ת.ז לא תקינה לפי ספרת ביקורת">${_esc(v)}</span>`;
  }
  return v == null ? '' : _esc(String(v));
}

// אימות ת.ז ישראלית — אלגוריתם רשמי של משרד הפנים
function isValidIsraeliId(id) {
  if (!id) return false;
  const s = String(id).replace(/\D/g, '');
  if (s.length < 5 || s.length > 9) return false;
  const padded = s.padStart(9, '0');
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let n = parseInt(padded[i]) * ((i % 2) + 1);
    if (n > 9) n -= 9;
    sum += n;
  }
  return sum % 10 === 0;
}

function cellClass(col) {
  const e = col.edit;
  if (!e) return '';
  if (e.type === 'readonly') return 'readonly-field';
  // אם אין הרשאה לערוך — לא מציג כ־editable (אין hover צהוב)
  if (!canEditField(col)) return 'readonly-field';
  if (e.type === 'id') return 'editable id-field';
  return 'editable';
}

function render() {
  const tbody = document.getElementById('tbody');
  const visible = COLS.filter(c => c.visible);
  const canDel = canDeleteGirls();
  tbody.innerHTML = VIEW.map(r => `
    <tr data-gid="${r.id}" data-nid="${_esc(r.national_id)}">
      ${EDIT_MODE ? `<td class="row-check"><input type="checkbox" class="bulk-cb" data-gid="${r.id}" ${BULK_SELECTED.has(r.id) ? 'checked' : ''}></td>` : ''}
      ${visible.map(c => `<td class="${cellClass(c)}" data-key="${c.key}">${renderCell(c, r)}</td>`).join('')}
      ${EDIT_MODE && canDel ? `<td class="row-del" title="מחק תלמידה" data-del="${r.id}">×</td>` : ''}
    </tr>
  `).join('') + _archivedRowsHtml(visible, canDel);

  // Click — תלוי במצב עריכה:
  // מצב עריכה דולק + תא editable → עריכה inline
  // checkbox bulk select
  tbody.querySelectorAll('.bulk-cb').forEach(cb => {
    cb.addEventListener('click', (e) => {
      e.stopPropagation();
      const gid = Number(cb.dataset.gid);
      if (cb.checked) BULK_SELECTED.add(gid);
      else BULK_SELECTED.delete(gid);
      updateBulkBar();
    });
  });

  // מצב עריכה כבוי (או תא readonly) → פתיחת מודל
  tbody.querySelectorAll('tr').forEach(tr => {
    tr.addEventListener('click', (e) => {
      const td = e.target.closest('td');
      if (td && td.classList.contains('editing')) return;
      if (td && td.classList.contains('row-check')) return;  // קליק על תיבת סימון
      if (td && td.classList.contains('row-del')) {
        e.stopPropagation();
        deleteGirlFromRow(Number(td.dataset.del));
        return;
      }
      // תא של מוסדות אחים — פתיחת פופ־אפ אחים (גם בעריכה, גם בלא)
      const sibCell = e.target.closest('.sib-cell');
      if (sibCell) {
        e.stopPropagation();
        openSiblingsPopup(Number(sibCell.dataset.gid));
        return;
      }
      if (EDIT_MODE && td && td.classList.contains('editable')) {
        e.stopPropagation();
        startEdit(td, Number(tr.dataset.gid));
        return;
      }
      // תא readonly גם במצב עריכה — פותח את המודל (כמו במצב כבוי)
      openModal(Number(tr.dataset.gid));
    });
  });
}

// שורות בנות בארכיון בסוף הטבלה (כשהמתג דולק): אפורות, בלי סימון/מחיקה/עריכה — לחיצה פותחת כרטיס לקריאה
function _archivedRowsHtml(visible, canDel) {
  if (!SHOW_ARCHIVED) return '';
  const arch = _archivedMatching();
  const span = visible.length + (EDIT_MODE ? 1 : 0) + (EDIT_MODE && canDel ? 1 : 0);
  const sep = `<tr class="archive-sep"><td colspan="${span}">📦 בארכיון: ${arch.length}${arch.length ? ' — לקריאה בלבד, לא נספרות בסיכומים ובדוחות' : ''}</td></tr>`;
  return sep + arch.map(r => `
    <tr class="archived" data-gid="${r.id}" title="בארכיון">
      ${EDIT_MODE ? '<td class="row-check"></td>' : ''}
      ${visible.map(c => `<td data-key="${c.key}">${renderCell(c, r)}</td>`).join('')}
      ${EDIT_MODE && canDel ? '<td></td>' : ''}
    </tr>`).join('');
}

// מציאת שורה לפי מזהה — כולל בנות בארכיון
function _rowById(gid) {
  return ROWS.find(x => x.id === gid) || ARCHIVED_ROWS.find(x => x.id === gid);
}

// פופ־אפ קטן לפרטי אחים של תלמידה
function openSiblingsPopup(gid) {
  const r = _rowById(gid);
  if (!r) return;
  const sibs = r.siblings || [];
  // קבץ לפי מוסד (code), בתוך כל קבוצה שמות אחים
  const schoolByCode = {};
  DATA.source_schools.forEach(s => { if (s.institution_code) schoolByCode[s.institution_code] = s; });
  const groups = {};
  sibs.forEach(s => {
    const key = s.institution_code || '__unknown__';
    if (!groups[key]) groups[key] = {
      code: s.institution_code,
      name: (schoolByCode[s.institution_code]?.name) || s.institution_name || '(לא ידוע)',
      category: schoolByCode[s.institution_code]?.sector || '',
      siblings: [],
    };
    groups[key].siblings.push(s);
  });
  const groupList = Object.values(groups).sort((a, b) => HE_CMP(a.name, b.name));

  document.getElementById('modal_body').innerHTML = `
    <div class="modal-header">
      <div style="flex:1">
        <h2>👥 אחים/אחיות — ${_esc(r.family_name)} ${_esc(r.first_name)}</h2>
        <div class="subtitle">${sibs.length} רשומות · ${groupList.length} מוסדות</div>
      </div>
      <button class="close" onclick="closeModal()" title="סגור">×</button>
    </div>
    <div class="modal-body">
      <div class="form-section">
        ${groupList.length === 0 ? '<div style="color:var(--muted); text-align:center; padding:20px">אין רשומות אחים</div>' :
          groupList.map(g => `
            <div style="margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid #eef2f7;">
              <div style="font-weight: 700; color: var(--accent); margin-bottom: 6px;">
                ${_esc(g.name)}
                ${g.code ? `<span style="color:var(--muted); font-weight:400; font-size:12px;"> · ${_esc(g.code)}</span>` : ''}
                ${g.category ? `<span class="pill good" style="margin-right:8px; font-size:11px;">${_esc(g.category)}</span>` : ''}
              </div>
              <table style="width:100%; font-size:13px;">
                <thead><tr><th>שם אח/אחות</th><th>כיתה</th></tr></thead>
                <tbody>
                  ${g.siblings.map(s => `<tr>
                    <td>${_esc(s.sibling_name || s.raw_text || '—')}</td>
                    <td>${_esc(s.grade || '—')}</td>
                  </tr>`).join('')}
                </tbody>
              </table>
            </div>
          `).join('')}
      </div>
    </div>
  `;
  CURRENT_MODAL = null;
  document.getElementById('modal').classList.add('open');
}

function renderColPicker() {
  const picker = document.getElementById('col_picker');
  const groups = [...new Set(COLS.map(c => c.group))];
  const inner = groups.map(g => `
    <div class="group">${g}</div>
    ${COLS.filter(c => c.group === g).map((c, i) => {
      const idx = COLS.indexOf(c);
      return `<label>
        <input type="checkbox" data-idx="${idx}" ${c.visible ? 'checked' : ''}>
        ${c.label}
      </label>`;
    }).join('')}
  `).join('');
  // עוטפים ב־.opts כדי שרק הרשימה תהיה גלילה (ה־X של הסגירה נשאר sticky)
  picker.innerHTML = `<div class="opts">${inner}</div>`;
  picker.querySelectorAll('input').forEach(inp => {
    inp.addEventListener('change', () => {
      COLS[parseInt(inp.dataset.idx)].visible = inp.checked;
      saveColPrefs(COLS);
      renderHeader();
      render();
    });
  });
}

function applyFilters() {
  const q = document.getElementById('q').value.trim().toLowerCase();
  const fs = FILTER_STATE;
  // יעודכן אחרי הפילטור בתחתית
  const _ = null;

  // מפה של seminar_id → name לחיפוש מהיר בתוך _regs
  const semNameById = {};
  DATA.seminars.forEach(s => { semNameById[s.id] = s.name; });

  // בודק אם ערך בודד תואם לסט — כולל טיפול ב־EMPTY_MARKER
  const matchValue = (set, val) => {
    if (val == null || val === '') return set.has(EMPTY_MARKER);
    return set.has(val);
  };

  VIEW = ROWS.filter(r => {
    if (DASH_DRILL && !DASH_DRILL.pred(r)) return false;   // סינון מלחיצה על מספר בדשבורד
    if (fs.sector.size && !matchValue(fs.sector, r.sector_bucket)) return false;
    if (fs.placement_seminar.size && !matchValue(fs.placement_seminar, r.placement_seminar)) return false;
    if (fs.placement_status.size  && !matchValue(fs.placement_status, r.placement_status)) return false;

    // קטגוריית מוסד אחים + דגל "אחיות בסמינר"
    if (fs.sibling_categories.size) {
      const SIB_SEM_FLAG = '__אחיות_בסמינר__';
      const hasSpecial = fs.sibling_categories.has(SIB_SEM_FLAG);
      const regularSet = hasSpecial
        ? new Set([...fs.sibling_categories].filter(x => x !== SIB_SEM_FLAG))
        : fs.sibling_categories;

      let matches = false;
      if (regularSet.size) {
        const sibCats = r.sibling_categories || [];
        if (sibCats.length === 0 && regularSet.has(EMPTY_MARKER)) matches = true;
        else if (sibCats.some(c => regularSet.has(c))) matches = true;
      }
      if (hasSpecial && !matches) {
        // לוגיקה חדשה: בודקים האם לבת יש אחות בסמינר ש**היא עצמה** מקושרת אליו
        if (_hasSiblingInGirlSeminar(r)) matches = true;
      }
      if (!matches) return false;
    }

    // סמינרים + תשובות — חוצה־העדפות
    if (fs.any_seminar.size || fs.any_response.size) {
      const regs = r._regs || [];
      // טיפול ב־ריקים: אם רישומים ריקים לגמרי
      if (regs.length === 0) {
        const semOkEmpty = fs.any_seminar.size === 0 || fs.any_seminar.has(EMPTY_MARKER);
        const respOkEmpty = fs.any_response.size === 0 || fs.any_response.has(EMPTY_MARKER);
        if (!(semOkEmpty && respOkEmpty)) return false;
      } else {
        const hit = regs.some(reg => {
          const semName = semNameById[reg.seminar_id] || '';
          const resp = reg.response || '';
          const semOk = fs.any_seminar.size === 0 ||
            (semName ? fs.any_seminar.has(semName) : fs.any_seminar.has(EMPTY_MARKER));
          const respOk = fs.any_response.size === 0 ||
            (resp ? fs.any_response.has(resp) : fs.any_response.has(EMPTY_MARKER));
          return semOk && respOk;
        });
        if (!hit) return false;
      }
    }

    // סינונים פר־עמודה (מהכותרת) — תמיכה בערכי מערך + <ריקים>
    for (const [key, set] of Object.entries(COL_FILTERS)) {
      if (!set || !set.size) continue;
      const col = ALL_COLS.find(c => c.key === key);
      const filterKey = col && col.filterFromKey ? col.filterFromKey : key;
      const val = r[filterKey];
      if (Array.isArray(val)) {
        if (val.length === 0) {
          if (!set.has(EMPTY_MARKER)) return false;
        } else if (!val.some(v => set.has(String(v)))) {
          return false;
        }
      } else {
        if (val == null || val === '') {
          if (!set.has(EMPTY_MARKER)) return false;
        } else if (!set.has(String(val))) {
          return false;
        }
      }
    }

    if (q) {
      // שם בשני הסדרים: "משפחה פרטי" וגם "פרטי משפחה"
      const blob = `${r.family_name} ${r.first_name} | ${r.first_name} ${r.family_name} | ${r.national_id} ${r.mother_name||''} ${r.father_name||''} ${r.mother_phone||''} ${r.father_phone||''} ${r.community||''}`.toLowerCase();
      // טלפון: מתעלמים ממקפים/רווחים ומה-0 בהתחלה (054-840-4306 = 0548404306 = 548404306)
      const qPhone = /^[\d\s\-]{6,}$/.test(q) ? q.replace(/[\s\-]/g, '').replace(/^0+/, '') : '';
      if (!blob.includes(q) && !(qPhone && blob.includes(qPhone))) return false;
    }
    return true;
  });
  // sort
  VIEW.sort((a,b) => {
    const av = (a[sortKey]||'').toString();
    const bv = (b[sortKey]||'').toString();
    return HE_CMP(av, bv) * sortDir;
  });
  // בחירה מרובה חיה רק על מה שמוצג: שינוי סינון מוריד בנות שיצאו מהתצוגה
  if (BULK_SELECTED.size) {
    const vis = new Set(VIEW.map(r => r.id));
    [...BULK_SELECTED].forEach(id => { if (!vis.has(id)) BULK_SELECTED.delete(id); });
    if (typeof updateBulkBar === 'function') updateBulkBar();
  }
  render();
  updateStats(); // הסטטיסטיקה מתייחסת לעמודה הנבחרת
  if (typeof updateMobileStatsBar === 'function') updateMobileStatsBar();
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

// מקור ערכים לכל שדה סינון:
//   'any_seminar' — כל שמות הסמינרים מהמסד
//   'any_response' — ENUM_RESPONSE
//   'placement_status' — ENUM_STATUS (רשימת האפשרויות המלאה, לא רק מה שיש)
//   'sector' — ערכים שקיימים בפועל (כולל מורשת)
//   'placement_seminar' — שיבוצים בפועל
function getFilterOptions(field) {
  if (field === 'any_seminar') {
    const names = [...new Set(DATA.seminars.map(s => s.name))].sort((a,b)=>HE_CMP(a, b));
    // <ריקים> אם יש תלמידות בלי אף רישום
    const anyEmpty = ROWS.some(r => !(r._regs || []).length);
    return anyEmpty ? [EMPTY_MARKER, ...names] : names;
  }
  if (field === 'any_response') {
    const anyEmpty = ROWS.some(r => (r._regs || []).some(reg => !reg.response));
    return anyEmpty ? [EMPTY_MARKER, ...ENUM_RESPONSE] : ENUM_RESPONSE;
  }
  if (field === 'placement_status') {
    const anyEmpty = ROWS.some(r => !r.placement_status);
    return anyEmpty ? [EMPTY_MARKER, ...ENUM_STATUS] : ENUM_STATUS;
  }
  if (field === 'sibling_categories') {
    const anyEmpty = ROWS.some(r => !(r.sibling_categories || []).length);
    return anyEmpty ? [EMPTY_MARKER, ...ENUM_INST_CAT] : ENUM_INST_CAT;
  }
  const keyMap = {
    sector: 'sector_bucket',
    placement_seminar: 'placement_seminar',
  };
  return uniqWithEmpty(ROWS.map(r => r[keyMap[field] || field]));
}

function setupMultiSelect(wrap) {
  const field = wrap.dataset.filter;
  const baseLabel = 'הכל';  // תמיד כשאין בחירה מופיע "הכל"; התווית נמצאת מעל
  const btn = wrap.querySelector('.ms-btn');
  const pop = wrap.querySelector('.popover');
  const textEl = btn.querySelector('.text');

  const render = () => {
    const opts = getFilterOptions(field);
    const selected = FILTER_STATE[field];
    // snapshot למקרה של "ביטול" (×)
    const snapshot = new Set(selected);

    // דגל מיוחד — רק לשדה "קטגוריית מוסד אחים"
    const SIB_SEMINAR_FLAG = '__אחיות_בסמינר__';
    const hasSpecial = (field === 'sibling_categories');
    const specialHtml = hasSpecial ? `
      <label style="background:#fffbea; border:1px solid #f0d97b; border-radius:5px; padding:6px 8px; margin-bottom:8px; font-weight:600;">
        <input type="checkbox" value="${SIB_SEMINAR_FLAG}" ${selected.has(SIB_SEMINAR_FLAG) ? 'checked' : ''}>
        🎯 אחיות בסמינר
        <div style="font-weight:400; font-size:11px; color:var(--muted); margin-top:2px;">מציג בנות עם אחות במוסד שהוא אחד הסמינרים. אם נבחר סמינר ספציפי (מ"סמינר" או "שיבוץ") — רק ביחס אליו.</div>
      </label>` : '';

    pop.innerHTML = `
      <div class="actions">
        <button type="button" data-act="all">בחר הכל</button>
        <button type="button" data-act="none">נקה</button>
        <button type="button" class="done" data-act="confirm">אישור</button>
        <button type="button" class="close-x" data-act="cancel" title="ביטול">×</button>
      </div>
      ${specialHtml}
      <input class="search" placeholder="חיפוש...">
      <div class="opts">
        ${opts.map(o => `
          <label><input type="checkbox" value="${String(o).replace(/"/g,'&quot;')}" ${selected.has(o) ? 'checked' : ''}>${o || '(ריק)'}</label>
        `).join('')}
      </div>`;

    // מאזין לכל תיבות הסימון — גם רגילות וגם הדגל המיוחד
    pop.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.addEventListener('change', () => {
        if (cb.checked) selected.add(cb.value); else selected.delete(cb.value);
        updateBtn();
        applyFilters();
      });
    });
    pop.querySelector('[data-act="all"]').addEventListener('click', () => {
      selected.clear();
      opts.forEach(o => selected.add(o));
      pop.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        if (cb.value !== SIB_SEMINAR_FLAG) cb.checked = true;
      });
      updateBtn(); applyFilters();
    });
    pop.querySelector('[data-act="none"]').addEventListener('click', () => {
      selected.clear();
      pop.querySelectorAll('input[type="checkbox"]').forEach(cb => cb.checked = false);
      updateBtn(); applyFilters();
    });
    // "אישור" = סגירה עם השינויים שנשמרו
    pop.querySelector('[data-act="confirm"]').addEventListener('click', () => {
      pop.classList.remove('open');
    });
    // "×" = ביטול — שחזור למצב שלפני פתיחת החלונית
    pop.querySelector('[data-act="cancel"]').addEventListener('click', () => {
      selected.clear();
      snapshot.forEach(v => selected.add(v));
      updateBtn(); applyFilters();
      pop.classList.remove('open');
    });
    pop.querySelector('.search').addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      pop.querySelectorAll('.opts label').forEach(l => {
        l.style.display = l.textContent.toLowerCase().includes(q) ? '' : 'none';
      });
    });
  };

  const updateBtn = () => {
    const n = FILTER_STATE[field].size;
    if (n === 0) {
      textEl.textContent = baseLabel;
      btn.querySelector('.count')?.remove();
    } else {
      const arr = [...FILTER_STATE[field]];
      textEl.textContent = arr.slice(0, 2).map(v => v || '(ריק)').join(', ') + (arr.length > 2 ? '...' : '');
      if (!btn.querySelector('.count')) {
        const s = document.createElement('span');
        s.className = 'count'; btn.appendChild(s);
      }
      btn.querySelector('.count').textContent = n;
    }
  };

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    // סגור אחרים
    document.querySelectorAll('.popover.open').forEach(p => { if (p !== pop) p.classList.remove('open'); });
    render();
    if (pop.classList.contains('open')) { pop.classList.remove('open'); return; }
    pop.classList.add('open');
    clampPopoverToViewport(pop, btn);
  });

  wrap._updateBtn = updateBtn;
}

function setupAllFilters() {
  document.querySelectorAll('.ms-wrap').forEach(setupMultiSelect);
}

const UNPLACED_VALUES = [EMPTY_MARKER, 'עדיין לא שובץ', 'מקדמת'];

function isUnplaced(r) {
  return !r.placement_seminar || UNPLACED_VALUES.includes(r.placement_seminar);
}

function updateStats() {
  const total = VIEW.length;
  const placed = VIEW.filter(r => !isUnplaced(r)).length;
  const pending = VIEW.filter(r => isUnplaced(r)).length;
  const isFiltered = VIEW.length !== ROWS.length;

  const f = COL_FILTERS.placement_seminar;
  const unplacedActive = f && f.size === UNPLACED_VALUES.length &&
    UNPLACED_VALUES.every(v => f.has(v));
  // placed filter: col filter on placement with ALL non-unplaced values from actual data
  const allPlaceableSeminars = [...new Set(ROWS.map(r => r.placement_seminar).filter(v => v && !UNPLACED_VALUES.includes(v)))];
  const placedActive = f && f.size > 0 && allPlaceableSeminars.length > 0 &&
    allPlaceableSeminars.every(v => f.has(v)) &&
    ![...f].some(v => UNPLACED_VALUES.includes(v));

  document.getElementById('stats').innerHTML = `
    <span class="stat clickable" onclick="resetAllFilters()" title="לחיצה לאיפוס סינון">${isFiltered ? 'מסונן' : 'סה"כ'}: <b>${total}</b>${isFiltered ? ` <span style="color:var(--muted);font-size:11px">מתוך ${ROWS.length}</span>` : ''}</span>
    ${DASH_DRILL ? `<span class="stat clickable active" onclick="resetAllFilters()" title="לחיצה לביטול הסינון מהדשבורד">מהדשבורד: ${_esc(DASH_DRILL.label)} ✕</span>` : ''}
    <span class="stat clickable ${placedActive ? 'active' : ''}" onclick="filterPlaced()" title="לחיצה להצגת רק המשובצות">שובצו: <b>${placed}</b></span>
    <span class="stat clickable ${unplacedActive ? 'active' : ''}" onclick="filterUnplaced()" title="לחיצה להצגת רק הלא משובצות">לא שובצו: <b>${pending}</b></span>
  `;
}

function filterPlaced() {
  // כל הסמינרים שהם לא "לא־משובצות"
  const placed = [...new Set(ROWS.map(r => r.placement_seminar).filter(v => v && !UNPLACED_VALUES.includes(v)))];
  const f = COL_FILTERS.placement_seminar || new Set();
  const isActive = f.size === placed.length && placed.every(v => f.has(v)) &&
    ![...f].some(v => UNPLACED_VALUES.includes(v));
  if (!COL_FILTERS.placement_seminar) COL_FILTERS.placement_seminar = new Set();
  COL_FILTERS.placement_seminar.clear();
  if (!isActive) {
    placed.forEach(v => COL_FILTERS.placement_seminar.add(v));
  }
  renderHeader();
  applyFilters();
}

function filterUnplaced() {
  // אם כבר פעיל — בטל
  const f = COL_FILTERS.placement_seminar || new Set();
  const isActive = f.size === UNPLACED_VALUES.length && UNPLACED_VALUES.every(v => f.has(v));
  if (!COL_FILTERS.placement_seminar) COL_FILTERS.placement_seminar = new Set();
  COL_FILTERS.placement_seminar.clear();
  if (!isActive) {
    UNPLACED_VALUES.forEach(v => COL_FILTERS.placement_seminar.add(v));
  }
  renderHeader();
  applyFilters();
}

function resetAllFilters() {
  DASH_DRILL = null;
  document.getElementById('q').value = '';
  Object.values(FILTER_STATE).forEach(s => s.clear());
  Object.keys(COL_FILTERS).forEach(k => COL_FILTERS[k].clear());
  document.querySelectorAll('.ms-wrap').forEach(w => w._updateBtn && w._updateBtn());
  renderHeader();
  applyFilters();
}

// ============================================================
// עריכה inline
// ============================================================

let _editing = null; // {td, col, gid, row, originalValue}

async function startEdit(td, gid) {
  if (_editing) {
    _finishCurrent(true);
  }
  const key = td.dataset.key;
  const col = COLS.find(c => c.key === key);
  if (!col || !col.edit || col.edit.type === 'readonly') return;

  // בדיקת הרשאה לפי תפקיד
  if (!canEditField(col)) {
    toast('🔒 אין לך הרשאה לערוך שדה זה', 'warn');
    return;
  }

  const row = ROWS.find(r => r.id === gid);
  if (!row) return;

  // אזהרה ספציפית רק לת.ז. (קריטית — שובר קשרי רישום ואחים).
  // שאר השדות (כולל warn) נערכים מהר ללא אישור — כי כבר אישרת בכניסה למצב עריכה.
  if (col.edit.type === 'id') {
    if (!confirm(`⚠️ אתה עומד לשנות את תעודת הזהות של ${row.family_name} ${row.first_name}.\n\nזהו שדה זיהוי קריטי. טעות כאן יכולה לנתק את התלמידה מהרישומים והאחים שלה.\n\nלהמשיך?`)) return;
  }

  // bool — toggle ישיר בלחיצה (בלי control מוצג).
  if (col.edit.type === 'bool') {
    const currentVal = !!row[key];
    const newVal = !currentVal;
    td.innerHTML = `<span class="save-indicator saving">⏳</span>`;
    try {
      await saveEdit(row, col, newVal);
      await auditLog(col.edit.table || 'girls', row.id, 'update',
        { [col.key]: currentVal }, { [col.key]: newVal });
      await refreshRow(row.id);
      const updated = ROWS.find(r => r.id === row.id) || row;
      td.innerHTML = renderCell(col, updated);
      toast(newVal ? 'סומן ✓' : 'הסימון הוסר');
    } catch (e) {
      console.error('save failed:', e);
      toast('שגיאה: ' + (e.message || e), 'warn');
      td.innerHTML = renderCell(col, row);
    }
    return;
  }
  // מכתב הורים — toggle ישיר בלחיצה (בלי control). מחיקה ידנית מאפסת ל־NULL,
  // ושליחה אמיתית הבאה תמלא מחדש.
  if (col.edit.type === 'parent_letter') {
    const currentVal = row[key];
    const newVal = currentVal ? null : new Date().toISOString();
    td.innerHTML = `<span class="save-indicator saving">⏳</span>`;
    try {
      await _auditFromDesc(await saveEdit(row, col, newVal));
      await refreshRow(row.id);
      const updated = ROWS.find(r => r.id === row.id) || row;
      td.innerHTML = renderCell(col, updated);
      toast(newVal ? 'סומן: נשלח ✓' : 'הסימון הוסר');
    } catch (e) {
      console.error('save failed:', e);
      toast('שגיאה: ' + (e.message || e), 'warn');
      td.innerHTML = renderCell(col, row);
    }
    return;
  }

  // "יסודי" נערך לפי מזהה המוסד (שמות יכולים לחזור עם סמל שונה)
  const originalValue = col.edit.type === 'source_school'
    ? String(row.source_school_id ?? '')
    : (row[key] ?? '');

  // יצירת ה־control
  let control;
  if (col.edit.type === 'enum') {
    control = document.createElement('select');
    const opts = ['<option value=""></option>']
      .concat(col.edit.values.map(v => `<option value="${_esc(v)}" ${v===originalValue?'selected':''}>${_esc(v)}</option>`));
    control.innerHTML = opts.join('');
  } else if (col.edit.type === 'seminar') {
    control = document.createElement('select');
    const names = DATA.seminars.map(s => s.name).sort((a,b)=>HE_CMP(a, b));
    const opts = ['<option value=""></option>']
      .concat(names.map(n => `<option value="${_esc(n)}" ${n===originalValue?'selected':''}>${_esc(n)}</option>`));
    control.innerHTML = opts.join('');
  } else if (col.edit.type === 'source_school') {
    control = document.createElement('select');
    // שתי קבוצות: יסודיים (מהמערכות) למעלה, שאר המוסדות למטה — כל אחת לפי א"ב
    const { elem, rest } = _schoolGroups();
    // כל מוסד בשורה נפרדת עם הסמל — גם כששמות זהים
    const opt = s => `<option value="${s.id}" ${String(s.id)===originalValue?'selected':''}>${_esc(_schoolLabel(s.id))}</option>`;
    control.innerHTML = '<option value=""></option>'
      + `<optgroup label="יסודיים">${elem.map(opt).join('')}</optgroup>`
      + (rest.length ? `<optgroup label="שאר המוסדות">${rest.map(opt).join('')}</optgroup>` : '');
  } else {
    control = document.createElement('input');
    control.type = 'text';
    control.value = originalValue;
  }

  _editing = { td, col, gid, row, originalValue, control };

  td.classList.add('editing');
  td.innerHTML = '';
  td.appendChild(control);

  // focus אחרי שה־DOM יציב
  requestAnimationFrame(() => {
    try {
      control.focus();
      if (control.tagName === 'INPUT') control.select();
    } catch (e) { console.error('focus failed:', e); }
  });

  // אירועים
  control.addEventListener('blur', () => _finishCurrent(true));
  control.addEventListener('keydown', (e) => {
    if (e.key === 'Enter')  { e.preventDefault(); _finishCurrent(true); }
    if (e.key === 'Escape') { e.preventDefault(); _finishCurrent(false); }
    // Tab — שומר את העריכה ומאפשר ל־Tab לעבור הלאה (במקום לבטל בשקט)
    if (e.key === 'Tab')    { _finishCurrent(true); }
  });
  if (control.tagName === 'SELECT') {
    control.addEventListener('change', () => _finishCurrent(true));
  }
}

async function _finishCurrent(commit) {
  if (!_editing) return;
  const { td, col, row, originalValue, control } = _editing;
  const newValue = commit ? (control.value || null) : null;
  _editing = null;
  td.classList.remove('editing');

  // ללא שינוי — פשוט חזרה לתצוגה
  if (!commit || String(newValue || '') === String(originalValue || '')) {
    td.innerHTML = renderCell(col, row);
    return;
  }

  // שומר
  td.innerHTML = `<span class="save-indicator saving">⏳</span>${renderCell(col, row)}`;
  try {
    // saveEdit מחזיר תיאור ליומן עם מזהה הרשומה האמיתית (ולא מזהה הבת) ושמות עמודות המסד
    await _auditFromDesc(await saveEdit(row, col, newValue));
    // בתיאור הביטול — "יסודי" מוצג כשם (סמל), לא כמזהה
    const _lbl = v => col.edit.type === 'source_school' ? (_schoolLabel(v) || null) : v;

    // undo/redo
    const girlId = row.id;
    const oldVal = originalValue;
    const newVal = newValue;
    pushUndo({
      description: `${col.label}: "${_lbl(oldVal) || ''}" → "${_lbl(newVal) || ''}"`,
      undo: async () => {
        const freshRow = ROWS.find(r => r.id === girlId);
        if (!freshRow) return;
        const d = await saveEdit(freshRow, col, oldVal);
        await _auditFromDesc(d, d && d.action === 'insert' ? 'insert' : 'undo');
      },
      redo: async () => {
        const freshRow = ROWS.find(r => r.id === girlId);
        if (!freshRow) return;
        await _auditFromDesc(await saveEdit(freshRow, col, newVal));
      },
    });

    await refreshRow(row.id);
    const updated = ROWS.find(r => r.id === row.id) || row;
    td.innerHTML = `<span class="save-indicator ok">✓</span>${renderCell(col, updated)}`;
    setTimeout(() => {
      if (td.parentElement) td.innerHTML = renderCell(col, updated);
    }, 1200);
    toast('נשמר ✓');
  } catch (e) {
    console.error('save failed:', e);
    toast('שגיאה בשמירה: ' + (e.message || e), 'warn');
    td.innerHTML = `<span class="save-indicator err">✗</span>${renderCell(col, row)}`;
    setTimeout(() => { td.innerHTML = renderCell(col, row); }, 2500);
  }
}

// מוסדות לבחירת "יסודי" של בת: יסודיים (נתון מהמערכות) לחוד ושאר המוסדות לחוד, כל קבוצה לפי א"ב.
// הרשימה מלאה בכוונה — במקרה קיצון אפשר לבחור גם מוסד שאינו יסודי.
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

function _schoolGroups() {
  const byName = (a, b) => HE_CMP(a.name || '', b.name || '');
  const all = DATA.source_schools || [];
  return {
    elem: all.filter(s => s.is_elementary).sort(byName),
    rest: all.filter(s => !s.is_elementary).sort(byName),
  };
}
// תווית מוסד לפי מזהה: "שם (סמל)"
function _schoolLabel(id) {
  if (id == null || id === '') return '';
  const s = (DATA.source_schools || []).find(x => String(x.id) === String(id));
  if (!s) return String(id);
  return s.institution_code ? `${s.name} (${s.institution_code})` : s.name;
}

async function saveEdit(row, col, newValue) {
  const e = col.edit;
  // עריכת "יסודי" — לוקח שם מוסד ומחליף source_school_id
  if (e.type === 'source_school') {
    // הערך הוא מזהה מוסד. (תאימות: אם הגיע שם — עדיפות ליסודי)
    const v = newValue == null ? '' : String(newValue);
    const school = /^\d+$/.test(v)
      ? DATA.source_schools.find(s => s.id === Number(v))
      : (DATA.source_schools.find(s => s.name === v && s.is_elementary)
         || DATA.source_schools.find(s => s.name === v));
    const school_id = school ? school.id : null;
    const oldId = row.source_school_id ?? null;
    await _dbUpdate('girls', row.id, { source_school_id: school_id });
    return _auditDesc('girls', row.id, 'update', { source_school_id: oldId }, { source_school_id: school_id });
  }
  if (e.table === 'girls') {
    if (/_phone$/.test(e.dbField)) newValue = _normPhone(newValue);
    else if (typeof newValue === 'string' && e.dbField !== 'notes') newValue = _cleanText(newValue) || null;
    const oldVal = row[e.dbField] ?? null;
    await _dbUpdate('girls', row.id, { [e.dbField]: newValue });
    return _auditDesc('girls', row.id, 'update', { [e.dbField]: oldVal }, { [e.dbField]: newValue });
  }
  if (e.table === 'registrations') {
    // מוצאים אם יש רישום קיים למפתח (girl_id, preference_order)
    const existing = (row._regs || []).find(r => r.preference_order === e.preference_order);
    const field = e.type === 'seminar' ? 'seminar_id' : e.dbField;
    const value = e.type === 'seminar' ? _seminarIdByName(newValue) : newValue;
    if (existing) {
      await _dbUpdate('registrations', existing.id, { [field]: value });
      return _auditDesc('registrations', existing.id, 'update',
        { [field]: existing[field] ?? null, girl_id: row.id }, { [field]: value, girl_id: row.id });
    }
    const payload = { girl_id: row.id, preference_order: e.preference_order, [field]: value, season_id: CURRENT_SEASON_ID };
    const inserted = await _dbInsert('registrations', payload);
    return _auditDesc('registrations', inserted.id, 'insert', null, payload);
  }
  if (e.table === 'placements') {
    const existing = row._plc && row._plc.id ? row._plc : null;
    const field = e.type === 'seminar' ? 'seminar_id' : e.dbField;
    const value = e.type === 'seminar' ? _seminarIdByName(newValue) : newValue;
    if (existing) {
      await _dbUpdate('placements', existing.id, { [field]: value });
      return _auditDesc('placements', existing.id, 'update',
        { [field]: existing[field] ?? null, girl_id: row.id }, { [field]: value, girl_id: row.id });
    }
    const payload = { girl_id: row.id, [field]: value, season_id: CURRENT_SEASON_ID };
    const inserted = await _dbInsert('placements', payload);
    return _auditDesc('placements', inserted.id, 'insert', null, payload);
  }
  return null;
}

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

async function refreshRow(gid) {
  // שליפה מחודשת של נתוני התלמידה (פשוט — שולף הכל מחדש את הרישומים והשיבוץ שלה)
  // gid = girls.id (מזהה פנימי — לא ת.ז, שעלולה להיות ריקה/כפולה/להשתנות בעריכה)
  const row = ROWS.find(r => r.id === gid);
  if (!row) return;
  const [regsRes, plcsRes, girlRes] = await Promise.all([
    sb.from('registrations').select('*').eq('girl_id', row.id),
    sb.from('placements').select('*').eq('girl_id', row.id),
    sb.from('girls').select('*').eq('id', row.id).single(),
  ]);
  const err = regsRes.error || plcsRes.error || girlRes.error;
  if (err) { console.warn('refreshRow:', err.message); toast('רענון השורה נכשל — הנתונים המוצגים עלולים להיות לא מעודכנים', 'warn'); return; }
  // עדכון ב־DATA
  DATA.registrations = DATA.registrations.filter(r => r.girl_id !== row.id).concat(regsRes.data || []);
  DATA.placements    = DATA.placements.filter(p => p.girl_id !== row.id).concat(plcsRes.data || []);
  const gi = DATA.girls.findIndex(g => g.id === row.id);
  if (gi >= 0 && girlRes.data) DATA.girls[gi] = girlRes.data;
  buildRows();
}

// ============================================================

// =============== Presence — מי מחובר כעת ===============
let _presenceChannel = null;
let _onlineUsers = {};  // user_id → { email, full_name, online_at }

function subscribePresence() {
  if (!CURRENT_USER) return;
  _presenceChannel = sb.channel('online-users', {
    config: { presence: { key: CURRENT_USER.id || CURRENT_USER.email } }
  });

  _presenceChannel
    .on('presence', { event: 'sync' }, () => {
      const state = _presenceChannel.presenceState();
      _onlineUsers = {};
      Object.entries(state).forEach(([key, presences]) => {
        if (presences && presences.length) {
          _onlineUsers[key] = presences[presences.length - 1];
        }
      });
      // עדכון UI אם פתוח (מסך משתמשים)
      const onlineBox = document.getElementById('online_users_box');
      if (onlineBox) renderOnlineUsersBox(onlineBox);
      // עדכון ה־badge בכותרת
      updateOnlineCountPill();
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await _presenceChannel.track({
          user_id: CURRENT_USER.id,
          email: CURRENT_USER.email,
          full_name: CURRENT_USER.full_name,
          role: CURRENT_USER.role,
          online_at: new Date().toISOString(),
        });
      }
    });
}

function updateOnlineCountPill() {
  const pill = document.getElementById('online_count_pill');
  if (!pill) return;
  if (!isAdmin()) { pill.style.display = 'none'; return; }
  const count = Object.keys(_onlineUsers).length;
  pill.style.display = count > 0 ? '' : 'none';
  pill.querySelector('.online-count-num').textContent = count;
  // tooltip — שמות
  const names = Object.values(_onlineUsers).map(u => u.full_name || u.email).join('\n');
  pill.title = `מחוברים כעת:\n${names}`;
  // לחיצה → פותחת מסך הרשאות
  pill.onclick = () => openManageUsers();
}

function renderOnlineUsersBox(container) {
  const list = Object.values(_onlineUsers);
  if (!list.length) {
    container.innerHTML = '<span style="color:var(--muted); font-size:12px;">טוען...</span>';
    return;
  }
  container.innerHTML = list.map(u => {
    const initial = (u.full_name || u.email || '?').trim().charAt(0).toUpperCase();
    return `
      <span class="online-user-pill" title="${_esc(u.email)}">
        <span class="online-dot"></span>
        <span class="online-initial">${_esc(initial)}</span>
        <span class="online-name">${_esc(u.full_name || u.email)}</span>
      </span>
    `;
  }).join('');
}

// הרשמה ל־Realtime: כל שינוי בטבלאות מרענן את הנתונים
// ---- Realtime: רענון נקודתי במקום טעינה מלאה (אודיט #13) ----
// כל שינוי (גם שלי — "הד עצמי") היה טוען מחדש 6 טבלאות. עכשיו: לכל בת שהשתנתה
// שולפים רק אותה (refreshRow), ומציירים מחדש רק אם הנתונים שלה באמת השתנו.
// שינוי שלי כבר מוצג → אין שינוי → אין ציור. טעינה מלאה נשארת רק כרשת ביטחון:
// מחיקה, אחים, בת שלא קיימת אצלי (נוספה ע"י אחר), או גל גדול של שינויים (ייבוא).
function _rtGirlSnapshot(gid) {
  const byId = (a, b) => a.id - b.id;
  return JSON.stringify([
    (DATA.girls || []).find(g => g.id === gid) || null,
    (DATA.registrations || []).filter(r => r.girl_id === gid).sort(byId),
    (DATA.placements || []).filter(p => p.girl_id === gid).sort(byId),
  ]);
}
function _rtAfterPartialRefresh() {
  updateStats();
  applyFilters();
  if (document.body.classList.contains('view-dashboard')) { DASH.data = DASH.showAll ? ROWS.slice() : VIEW.slice(); renderDashboard(); }
  if (document.body.classList.contains('view-kanban')) renderKanban();
}
const RT_STATS = { events: 0, partial: 0, full: 0, rendered: 0, skippedSame: 0 };  // לבדיקה מהקונסול

function subscribeRealtime() {
  let reloadTimer = null;
  const pendingGirls = new Set();
  let needFull = false;
  const flush = async () => {
    // באמצע עריכת תא — לא לצייר מחדש (זה היה מוחק את העורך); לנסות שוב עוד רגע
    if (typeof _editing !== 'undefined' && _editing) { reloadTimer = setTimeout(flush, 1500); return; }
    const ids = [...pendingGirls];
    pendingGirls.clear();
    const full = needFull || ids.length > 15;
    needFull = false;
    try {
      if (full || ids.some(gid => !ROWS.some(r => r.id === gid))) {
        RT_STATS.full++;
        await reloadData();
        return;
      }
      let changed = false;
      for (const gid of ids) {
        const before = _rtGirlSnapshot(gid);
        await refreshRow(gid);
        RT_STATS.partial++;
        if (_rtGirlSnapshot(gid) !== before) changed = true; else RT_STATS.skippedSame++;
      }
      if (changed) { RT_STATS.rendered++; _rtAfterPartialRefresh(); }
    } catch (e) {
      console.warn('realtime partial refresh failed — full reload', e);
      RT_STATS.full++;
      await reloadData();
    }
  };
  const schedule = (payload) => {
    RT_STATS.events++;
    const table = payload && payload.table;
    const isDelete = payload && payload.eventType === 'DELETE';
    const rec = (payload && payload.new && Object.keys(payload.new).length) ? payload.new : ((payload && payload.old) || {});
    // שינוי בעונה אחרת — לא רלוונטי למסך הנוכחי
    if (!isDelete && rec.season_id != null && CURRENT_SEASON_ID && rec.season_id !== CURRENT_SEASON_ID) return;
    const gid = table === 'girls' ? rec.id : rec.girl_id;
    if (isDelete || table === 'siblings' || gid == null) needFull = true;
    else pendingGirls.add(gid);
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(flush, 800);  // debounce
  };
  sb.channel('data-changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'girls' }, schedule)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'registrations' }, schedule)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'placements' }, schedule)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'siblings' }, schedule)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'saved_views' }, () => {
      loadSavedViewsFromDB();  // עדכון cache ברגע ששינויי עברו
    })
    .subscribe();
}

async function auditLog(table_name, record_id, action, old_value, new_value) {
  try {
    await sb.from('audit_log').insert({
      table_name, record_id, action,
      old_value: old_value ? JSON.parse(JSON.stringify(old_value)) : null,
      new_value: new_value ? JSON.parse(JSON.stringify(new_value)) : null,
      user_id: CURRENT_USER && CURRENT_USER.id ? CURRENT_USER.id : null,
      season_id: CURRENT_SEASON_ID,
    });
  } catch (e) {
    console.error('audit log failed:', e);
  }
}

// ============================================================
// Undo / Redo (session-only)
// ============================================================
const UNDO_STACK = [];
const REDO_STACK = [];

function pushUndo(op) {
  UNDO_STACK.push(op);
  REDO_STACK.length = 0;
  updateUndoButtons();
}

function updateUndoButtons() {
  const u = !UNDO_STACK.length, r = !REDO_STACK.length;
  document.getElementById('btn_undo').disabled = u;
  document.getElementById('btn_redo').disabled = r;
  const mbU = document.getElementById('mb_undo');
  const mbR = document.getElementById('mb_redo');
  if (mbU) mbU.disabled = u;
  if (mbR) mbR.disabled = r;
}

async function doUndo() {
  if (!UNDO_STACK.length) return;
  const op = UNDO_STACK.pop();
  try {
    await op.undo();
    REDO_STACK.push(op);
    toast('בוטל: ' + op.description);
    await reloadData();
  } catch (e) {
    console.error(e);
    toast('ביטול נכשל: ' + (e.message || e), 'warn');
    UNDO_STACK.push(op); // החזר
  }
  updateUndoButtons();
}

// ביטול רשומת audit_log ספציפית — שיחזור הערכים הישנים
async function undoAuditEntry(logId) {
  const { data: log, error } = await sb.from('audit_log').select('*').eq('id', logId).single();
  if (error || !log) { toast('שגיאה בטעינת הרשומה', 'warn'); return; }
  if (log.action !== 'update' || !log.old_value || !log.new_value) {
    toast('לא ניתן לבטל סוג פעולה זה', 'warn'); return;
  }
  // רק שדות אמיתיים של הטבלה (girl_id/id/season_id הם הקשר בלבד; מפתחות ישנים של תצוגה לא ניתנים לשחזור)
  const allowed = UNDOABLE_COLS[log.table_name] || new Set();
  const fields = Object.keys(log.old_value).filter(k => allowed.has(k)
    && JSON.stringify(log.old_value[k]) !== JSON.stringify(log.new_value[k]));
  if (!fields.length) { toast('לא ניתן לבטל רשומה זו', 'warn'); return; }
  const summary = fields.map(k => `  ${_colLabel(k)}: ${log.new_value[k] ?? '(ריק)'} → ${log.old_value[k] ?? '(ריק)'}`).join('\n');
  if (!confirm(`לבטל את הפעולה?\n\nישוחזרו הערכים הישנים:\n${summary}`)) return;

  try {
    // בדיקה שהרשומה קיימת ושהערך הנוכחי הוא עדיין מה שנרשם — אחרת מישהו כבר שינה אחרי הפעולה הזו
    const { data: cur, error: curErr } = await sb.from(log.table_name).select(fields.join(',')).eq('id', log.record_id).maybeSingle();
    if (curErr) throw curErr;
    if (!cur) { toast('הרשומה כבר לא קיימת — אין מה לבטל', 'warn'); return; }
    const drifted = fields.filter(k => JSON.stringify(cur[k] ?? null) !== JSON.stringify(log.new_value[k] ?? null));
    if (drifted.length) {
      const lines = drifted.map(k => `  ${_colLabel(k)}: כרגע "${cur[k] ?? '(ריק)'}"`).join('\n');
      if (!confirm(`שים לב: הרשומה שונתה שוב אחרי הפעולה הזו:\n${lines}\n\nלדרוס את הערך הנוכחי בכל זאת?`)) return;
    }
    // בנה payload להחזרה
    const restore = {};
    fields.forEach(k => { restore[k] = log.old_value[k]; });
    await _dbUpdate(log.table_name, log.record_id, restore);
    // רישום audit להחזרה
    const ctx = log.new_value.girl_id != null ? { girl_id: log.new_value.girl_id } : {};
    const undoOld = { ...ctx }, undoNew = { ...ctx };
    fields.forEach(k => { undoOld[k] = cur[k] ?? null; undoNew[k] = log.old_value[k]; });
    await auditLog(log.table_name, log.record_id, 'undo', undoOld, undoNew);
    toast('הפעולה בוטלה ✓');
    await reloadData();
    showHistory();  // רענון הפיד
  } catch (e) {
    console.error(e);
    toast('ביטול נכשל: ' + (e.message || e), 'warn');
  }
}

async function doRedo() {
  if (!REDO_STACK.length) return;
  const op = REDO_STACK.pop();
  try {
    await op.redo();
    UNDO_STACK.push(op);
    toast('בוצע שוב: ' + op.description);
    await reloadData();
  } catch (e) {
    console.error(e);
    toast('ביצוע נכשל: ' + (e.message || e), 'warn');
    REDO_STACK.push(op);
  }
  updateUndoButtons();
}

// =============== Bulk operations ===============
function updateBulkBar() {
  const bar = document.getElementById('bulk_bar');
  if (!bar) return;
  if (BULK_SELECTED.size > 0 && EDIT_MODE) {
    bar.classList.add('open');
    document.getElementById('bulk_count_num').textContent = BULK_SELECTED.size;
  } else {
    bar.classList.remove('open');
  }
}

function clearBulkSelection() {
  BULK_SELECTED.clear();
  render();
  renderHeader();
  updateBulkBar();
}

function _bulkSelectedGirls() {
  return ROWS.filter(r => BULK_SELECTED.has(r.id));
}

async function openBulkPlacement() {
  const girls = _bulkSelectedGirls();
  if (!girls.length) return;
  const sems = (DATA.seminars || []).map(s => s.name).filter(Boolean);
  const choice = await _bulkChoosePopup('שנה שיבוץ', sems, true);
  if (choice === null) return;
  const seminarName = choice;
  const sem = (DATA.seminars || []).find(s => s.name === seminarName);
  const newSemId = sem ? sem.id : null;
  if (!confirm(`לעדכן שיבוץ של ${girls.length} בנות ל־"${seminarName || 'ריק'}"?`)) return;
  await _bulkApply(girls, (gid) => _bulkSetPlacementField(gid, 'seminar_id', newSemId));
}

// עדכון שדה אחד בשיבוץ של בת (או יצירת שיבוץ אם אין) — מאומת ונרשם ביומן עם מזהה השיבוץ
async function _bulkSetPlacementField(gid, field, value) {
  const existing = (DATA.placements || []).find(p => p.girl_id === gid);
  if (existing) {
    await _dbUpdate('placements', existing.id, { [field]: value });
    await auditLog('placements', existing.id, 'update',
      { [field]: existing[field] ?? null, girl_id: gid }, { [field]: value, girl_id: gid });
  } else {
    const payload = { girl_id: gid, [field]: value, season_id: CURRENT_SEASON_ID };
    const inserted = await _dbInsert('placements', payload);
    await auditLog('placements', inserted.id, 'insert', null, payload);
  }
}

async function openBulkStatus() {
  const girls = _bulkSelectedGirls();
  if (!girls.length) return;
  const choice = await _bulkChoosePopup('שנה סטטוס', ENUM_STATUS, true);
  if (choice === null) return;
  const newStatus = choice || null;
  if (!confirm(`לעדכן סטטוס של ${girls.length} בנות ל־"${newStatus || 'ריק'}"?`)) return;
  await _bulkApply(girls, (gid) => _bulkSetPlacementField(gid, 'status', newStatus));
}

async function openBulkNotes() {
  const girls = _bulkSelectedGirls();
  if (!girls.length) return;
  const text = prompt(`הערה חדשה ל־${girls.length} בנות (ריק = נקה את ההערה):`);
  if (text === null) return;
  const newNotes = text.trim() || null;
  if (!confirm(`לעדכן הערה של ${girls.length} בנות ל־"${newNotes || '(ריק)'}"?\n\n⚠️ פעולה זו תדרוס הערות קיימות.`)) return;
  await _bulkApply(girls, async (gid) => {
    const oldRow = (DATA.girls || []).find(g => g.id === gid);
    await _dbUpdate('girls', gid, { notes: newNotes });
    await auditLog('girls', gid, 'update', { notes: oldRow ? oldRow.notes : null }, { notes: newNotes });
  });
}

async function _bulkApply(girls, fn) {
  toast(`מבצע על ${girls.length}...`);
  let ok = 0, fail = 0;
  for (const r of girls) {
    try {
      await fn(r.id);
      ok++;
    } catch (e) {
      console.error(e);
      fail++;
    }
  }
  BULK_SELECTED.clear();
  await reloadData();
  updateBulkBar();
  if (fail) toast(`✓ ${ok} עודכנו, ${fail} נכשלו`, 'warn');
  else toast(`✓ ${ok} בנות עודכנו`);
}

// פופאפ קטן לבחירת ערך — תומך גם בערך ריק
function _bulkChoosePopup(title, options, allowEmpty) {
  return new Promise((resolve) => {
    const existing = document.getElementById('bulk_choose_pop');
    if (existing) { existing.remove(); document.getElementById('bulk_choose_scrim')?.remove(); }
    const scrim = document.createElement('div');
    scrim.id = 'bulk_choose_scrim';
    scrim.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.4); z-index:2100;';
    const pop = document.createElement('div');
    pop.id = 'bulk_choose_pop';
    pop.style.cssText = 'position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); background:white; border-radius:12px; padding:18px; box-shadow:0 12px 32px rgba(0,0,0,0.25); z-index:2101; min-width:320px; max-width:90vw; max-height:80vh; overflow-y:auto;';
    pop.innerHTML = `
      <div style="font-weight:700; color:var(--deep); margin-bottom:12px; font-size:15px;">${title}</div>
      <select id="bulk_choose_select" style="width:100%; padding:10px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:14px;">
        ${allowEmpty ? '<option value="">(ריק)</option>' : ''}
        ${options.map(o => `<option value="${_esc(o)}">${o}</option>`).join('')}
      </select>
      <div style="display:flex; gap:8px; margin-top:14px;">
        <button class="apply-big" id="bulk_choose_ok" style="flex:1;">אישור</button>
        <button class="cancel-btn" id="bulk_choose_cancel" style="flex:0 0 auto; padding:10px 16px;">ביטול</button>
      </div>
    `;
    scrim.onclick = () => { pop.remove(); scrim.remove(); resolve(null); };
    document.body.appendChild(scrim);
    document.body.appendChild(pop);
    pop.querySelector('#bulk_choose_ok').onclick = () => {
      const v = pop.querySelector('#bulk_choose_select').value;
      pop.remove(); scrim.remove();
      resolve(v);
    };
    pop.querySelector('#bulk_choose_cancel').onclick = () => {
      pop.remove(); scrim.remove();
      resolve(null);
    };
  });
}

// ============================================================
// Mobile UI — toolbar buttons
// ============================================================
function _mb(id) { return document.getElementById(id); }

function setupMobileToolbar() {
  // הכפתורים עצמם מוגדרים עם onclick inline ב־HTML — אמין יותר
  // כאן רק סנכרון חיפוש מובייל ↔ חיפוש ראשי
  const mbSearch = document.getElementById('mb_search');
  const mainSearch = document.getElementById('q');
  if (mbSearch && mainSearch) {
    mbSearch.addEventListener('input', () => {
      mainSearch.value = mbSearch.value;
      mainSearch.dispatchEvent(new Event('input'));
    });
    mainSearch.addEventListener('input', () => {
      if (document.activeElement !== mbSearch) mbSearch.value = mainSearch.value;
    });
  }
}

function openMobileViews() {
  const existing = document.getElementById('mb_views_pop');
  if (existing) { existing.remove(); document.getElementById('mb_views_scrim')?.remove(); return; }

  const views = (typeof getSavedViews === 'function') ? getSavedViews() : [];
  const myViews = views.filter(v => v.user_id === CURRENT_USER.id);
  const sharedByOthers = views.filter(v => v.user_id !== CURRENT_USER.id);

  const renderRow = (v) => {
    const canDelete = v.user_id === CURRENT_USER.id || isAdmin();
    return `
      <div style="display:flex; align-items:center; gap:6px; padding:10px 12px; background:#f0f9ff; border:1px solid #e0f2fe; border-radius:8px; margin-bottom:6px;">
        <span style="flex:1; font-weight:600; cursor:pointer;" onclick="loadView(${v.id}); document.getElementById('mb_views_pop')?.remove(); document.getElementById('mb_views_scrim')?.remove();">${_esc(v.name)}</span>
        ${v.is_shared ? '<span style="font-size:10px; color:#0c4a6e; background:#bae6fd; padding:2px 6px; border-radius:3px;">משותפת</span>' : ''}
        ${canDelete ? `<button class="mini-btn danger" onclick="deleteView(${v.id})">×</button>` : ''}
      </div>
    `;
  };

  const scrim = document.createElement('div');
  scrim.id = 'mb_views_scrim';
  scrim.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.4); z-index:1499;';
  const pop = document.createElement('div');
  pop.id = 'mb_views_pop';
  pop.style.cssText = 'position:fixed; bottom:0; left:0; right:0; z-index:1500; background:white; border-radius:14px 14px 0 0; padding:12px; box-shadow:0 -8px 24px rgba(0,0,0,0.2); max-height:85vh; overflow-y:auto;';
  pop.innerHTML = `
    <div style="height:4px; width:50px; background:#cbd5e1; border-radius:2px; margin:0 auto 12px;"></div>
    <div style="font-weight:700; color:var(--deep); margin-bottom:10px; font-size:15px;">🔖 תצוגות שמורות</div>
    <button class="mb-menu-row" id="mb_save_view_btn" style="background:#0284c7; color:white; border:0;">💾 שמור תצוגה נוכחית</button>
    ${myViews.length ? `
      <div style="font-weight:600; margin:10px 0 6px; font-size:13px; color:var(--deep);">שלי:</div>
      ${myViews.map(renderRow).join('')}
    ` : ''}
    ${sharedByOthers.length ? `
      <div style="font-weight:600; margin:10px 0 6px; font-size:13px; color:var(--deep);">משותפות ע״י אחרים:</div>
      ${sharedByOthers.map(renderRow).join('')}
    ` : ''}
    ${!myViews.length && !sharedByOthers.length ? '<div style="color:var(--muted); font-size:12px; padding:8px; text-align:center;">אין תצוגות שמורות עדיין</div>' : ''}
    <button class="mb-menu-row mb-menu-cancel" style="margin-top:12px;">סגור</button>
  `;
  scrim.onclick = () => { pop.remove(); scrim.remove(); };
  document.body.appendChild(scrim);
  document.body.appendChild(pop);

  pop.querySelector('#mb_save_view_btn').onclick = async () => {
    const name = prompt('שם התצוגה:');
    if (!name) return;
    const shareConfirm = confirm('לשתף את התצוגה עם שאר המשתמשים?\n\nאישור = משותפת.\nביטול = רק לך.');
    const { error } = await sb.from('saved_views').insert({
      user_id: CURRENT_USER.id, name,
      state: getCurrentFilterState(), is_shared: shareConfirm,
    });
    if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
    await loadSavedViewsFromDB();
    pop.remove(); scrim.remove();
    toast('נשמר ✓');
    openMobileViews();
  };
  pop.querySelector('.mb-menu-cancel').onclick = () => { pop.remove(); scrim.remove(); };
}

function openMobileAdminMenu(e) {
  const items = [];
  if (isAdmin()) {
    items.push({ label: '👥 הרשאות', fn: openManageUsers });
    items.push({ label: '📂 רשימות', fn: openManageLists });
    items.push({ label: '📋 היסטוריה', fn: showHistory });
    items.push({ label: '📥 טען מקור', fn: openLoadSourceModal });
    items.push({ label: '💾 גיבוי', fn: backupAllData });
    items.push({ label: '♻ שחזור', fn: triggerRestore });
  }
  if (!items.length) { toast('אין פעולות זמינות', 'warn'); return; }

  // overlay תפריט
  const existing = document.getElementById('mb_admin_pop');
  if (existing) { existing.remove(); document.getElementById('mb_admin_scrim')?.remove(); return; }

  const scrim = document.createElement('div');
  scrim.id = 'mb_admin_scrim';
  scrim.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.4); z-index:1499;';
  const pop = document.createElement('div');
  pop.id = 'mb_admin_pop';
  pop.style.cssText = 'position:fixed; bottom:0; left:0; right:0; z-index:1500; background:white; border-radius:14px 14px 0 0; padding:12px; box-shadow:0 -8px 24px rgba(0,0,0,0.2); max-height:80vh; overflow-y:auto;';
  pop.innerHTML = `
    <div style="height:4px; width:50px; background:#cbd5e1; border-radius:2px; margin:0 auto 12px;"></div>
    <div style="font-weight:700; color:var(--deep); margin-bottom:10px; font-size:15px; text-align:center;">⚙ ניהול</div>
    ${items.map((it, i) => `<button data-i="${i}" class="mb-menu-row">${it.label}</button>`).join('')}
    <button class="mb-menu-row mb-menu-cancel">סגור</button>
  `;
  scrim.onclick = () => { pop.remove(); scrim.remove(); };
  document.body.appendChild(scrim);
  document.body.appendChild(pop);

  pop.querySelectorAll('.mb-menu-row[data-i]').forEach(btn => {
    btn.onclick = () => {
      const i = parseInt(btn.dataset.i);
      pop.remove(); scrim.remove();
      items[i].fn();
    };
  });
  pop.querySelector('.mb-menu-cancel').onclick = () => { pop.remove(); scrim.remove(); };
}

function openMobileFilters() {
  const filters = document.querySelector('.filters');
  if (!filters) return;

  const existing = document.getElementById('mb_filters_pop');
  if (existing) { closeMobileFilters(); return; }

  const scrim = document.createElement('div');
  scrim.id = 'mb_filters_scrim';
  scrim.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.4); z-index:1499;';
  const pop = document.createElement('div');
  pop.id = 'mb_filters_pop';
  pop.style.cssText = 'position:fixed; bottom:0; left:0; right:0; z-index:1500; background:white; border-radius:14px 14px 0 0; padding:12px; box-shadow:0 -8px 24px rgba(0,0,0,0.2); max-height:85vh; overflow-y:auto;';
  pop.innerHTML = `
    <div style="height:4px; width:50px; background:#cbd5e1; border-radius:2px; margin:0 auto 12px;"></div>
    <div style="font-weight:700; color:var(--deep); margin-bottom:10px; font-size:15px; display:flex; justify-content:space-between; align-items:center;">
      <span>🔍 סינונים</span>
      <button class="mini-btn" id="mb_filters_reset_btn">איפוס</button>
    </div>
    <div id="mb_filters_holder"></div>
    <button class="mb-menu-row mb-menu-cancel" style="margin-top:14px;">סיים</button>
  `;
  scrim.onclick = () => closeMobileFilters();
  document.body.appendChild(scrim);
  document.body.appendChild(pop);

  // הפעלת ה־body class שמאפשר את ה־filters להופיע
  document.body.classList.add('mobile-filters-open');
  // העברת ה־.filters לתוך הפופאפ
  filters.dataset.mbReturnTo = 'restore';
  pop.querySelector('#mb_filters_holder').appendChild(filters);

  pop.querySelector('#mb_filters_reset_btn').onclick = () => {
    document.getElementById('btn_reset')?.click();
  };
  pop.querySelector('.mb-menu-cancel').onclick = closeMobileFilters;
}

function closeMobileFilters() {
  const pop = document.getElementById('mb_filters_pop');
  const scrim = document.getElementById('mb_filters_scrim');
  const filters = document.querySelector('.filters');
  if (filters && filters.dataset.mbReturnTo === 'restore') {
    const main = document.querySelector('main');
    main.insertBefore(filters, main.firstChild);
    delete filters.dataset.mbReturnTo;
  }
  document.body.classList.remove('mobile-filters-open');
  if (pop) pop.remove();
  if (scrim) scrim.remove();
}

// סטטיסטיקה במובייל — מספרים בולטים בראש
function updateMobileStatsBar() {
  const total = ROWS.length;
  const placed = ROWS.filter(r => r.placement_seminar && !['עדיין לא שובץ','מקדמת',''].includes(r.placement_seminar)).length;
  const unplaced = total - placed;
  const t = document.getElementById('mb_stat_total');
  const p = document.getElementById('mb_stat_placed');
  const u = document.getElementById('mb_stat_unplaced');
  if (t) t.textContent = total.toLocaleString('he-IL');
  if (p) p.textContent = placed.toLocaleString('he-IL');
  if (u) u.textContent = unplaced.toLocaleString('he-IL');
}

