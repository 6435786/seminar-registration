async function main() {
  const tbody = document.getElementById('tbody');
  tbody.innerHTML = `<tr><td colspan="13" style="text-align:center;padding:40px;color:var(--muted)">טוען מ־Supabase...</td></tr>`;
  try {
    await loadSeasons();      // עונות — קודם, כדי לדעת איזו עונה להציג
    renderSeasonSelector();
    refreshPendingBadge();    // badge אדום על "הרשאות" אם יש בקשות ממתינות
    // מעביר כפתורים בין שורות לפי רוחב — קריאות מרובות לוודא שהלייאאוט התייצב
    arrangeResponsiveHeader();
    requestAnimationFrame(() => arrangeResponsiveHeader());
    setTimeout(() => arrangeResponsiveHeader(), 300);
    window.addEventListener('resize', arrangeResponsiveHeader);
    setupMobileToolbar();
    await loadLookupLists();  // רשימות ראשונות — לפני הטבלה
    const [girls, regs, plcs, sibs, sems, schools] = await Promise.all([
      loadAll('girls'),
      loadAll('registrations'),
      loadAll('placements'),
      loadAll('siblings'),
      loadAll('seminars'),
      loadAll('source_schools'),
    ]);
    sems.sort((a, b) => HE_CMP((a.name || ''), b.name || ''));
    schools.sort((a, b) => HE_CMP((a.name || ''), b.name || ''));
    DATA = { girls, registrations: regs, placements: plcs, siblings: sibs, seminars: sems, source_schools: schools };
    buildRows();
    updateStats();
    applyFilters();
    subscribeRealtime();
    subscribePresence();
    loadSavedViewsFromDB();
  } catch (e) {
    console.error(e);
    document.getElementById('tbody').innerHTML =
      `<tr><td colspan="13" style="text-align:center;padding:40px;color:var(--bad)">
      שגיאה בטעינת הנתונים מ־Supabase: ${_esc(e.message || e)}<br>
      <span style="color:var(--muted);font-size:13px">פתח DevTools (F12) לפרטים</span></td></tr>`;
  }
}

// debounce: לא לבנות את כל הטבלה מחדש בכל הקשה — רק אחרי הפסקה קצרה בהקלדה
let _searchTimer = null;
document.getElementById('q').addEventListener('input', () => {
  clearTimeout(_searchTimer);
  _searchTimer = setTimeout(applyFilters, 180);
});
document.getElementById('btn_reset').addEventListener('click', () => {
  document.getElementById('q').value = '';
  Object.values(FILTER_STATE).forEach(s => s.clear());
  Object.keys(COL_FILTERS).forEach(k => COL_FILTERS[k].clear());
  document.querySelectorAll('.ms-wrap').forEach(w => w._updateBtn && w._updateBtn());
  renderHeader();
  applyFilters();
});

// מתג "הצג גם בנות בארכיון" — רק תצוגה; לא משנה ספירות/דוחות/מכתבים
document.getElementById('chk_show_archived').addEventListener('change', (e) => {
  SHOW_ARCHIVED = e.target.checked;
  render();
});

// Column picker — נפתח ישר מתחת לכפתור
document.getElementById('btn_cols').addEventListener('click', (e) => {
  e.stopPropagation();
  document.querySelectorAll('.popover.open').forEach(p => { if (p.id !== 'col_picker') p.classList.remove('open'); });
  const cp = document.getElementById('col_picker');
  if (cp.classList.contains('open')) { cp.classList.remove('open'); return; }
  cp.classList.add('open');
  clampPopoverToViewport(cp, e.currentTarget);
  // הוסף כפתור סגירה X אם עוד אין
  if (!cp.querySelector('.col-picker-close')) {
    const x = document.createElement('button');
    x.className = 'col-picker-close';
    x.textContent = '×';
    x.title = 'סגור';
    x.onclick = () => cp.classList.remove('open');
    cp.insertBefore(x, cp.firstChild);
  }
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.popover') && !e.target.closest('.ms-btn') && !e.target.closest('#btn_cols')) {
    document.querySelectorAll('.popover.open').forEach(p => p.classList.remove('open'));
  }
});

// כפתור מצב עריכה
document.getElementById('btn_edit').addEventListener('click', () => {
  setEditMode(!EDIT_MODE);
  toast(EDIT_MODE ? '✎ מצב עריכה דלוק' : '🔒 מצב עריכה כבוי');
});

// כפתור "+ תלמידה חדשה"
document.getElementById('btn_add').addEventListener('click', () => {
  openAddModal();
});

// undo/redo (שלב 4c — יפעל כשננעל הפעולות ב־stack)
document.getElementById('btn_undo').addEventListener('click', () => {
  if (typeof doUndo === 'function') doUndo();
});
document.getElementById('btn_redo').addEventListener('click', () => {
  if (typeof doRedo === 'function') doRedo();
});

// כפתור היסטוריה
document.getElementById('btn_history').addEventListener('click', () => {
  if (typeof showHistory === 'function') showHistory();
});

// כפתור ניהול רשימות
document.getElementById('btn_manage_lists').addEventListener('click', () => {
  openManageLists();
});

// כפתור ניהול משתמשים
document.getElementById('btn_manage_users').addEventListener('click', () => {
  openManageUsers();
});

// כפתור גיבוי נתונים
document.getElementById('btn_load_source').addEventListener('click', openLoadSourceModal);
document.getElementById('btn_export_table').addEventListener('click', exportMainTableToExcel);
document.getElementById('btn_backup').addEventListener('click', backupAllData);

// כפתור שליחת מיילים
document.getElementById('btn_hdr_email').addEventListener('click', openEmailComposer);

// כפתור שחזור מגיבוי
document.getElementById('btn_restore').addEventListener('click', triggerRestore);

// אתחול: קודם מבצע אימות, אח"כ מרנדר
(async () => {
  try {
    const ok = await requireAuth();
    if (!ok) return;  // body נשאר hidden, הדפדפן יבצע redirect (או שהוצג מסך שגיאה)
    // רק עכשיו מראים את הדף
    document.body.style.visibility = 'visible';
    renderUserBadge();       // קודם ה־badge (צריך להיות ב־DOM)
    applyRoleVisibility();    // אח"כ הסתרה/מיזוג שורות
    adjustHeaderForTablet();  // ב־11" — מעבירים 'הרשאות' + avatar לשורה התחתונה
    renderHeader();
    renderColPicker();
    setupAllFilters();
    await main();
  } catch (e) {
    console.error('bootstrap failed:', e);
    _bootFail(e && e.message ? e.message : String(e));
  }
})();

// מסתיר/מציג כפתורים לפי התפקיד
function applyRoleVisibility() {
  if (!CURRENT_USER) return;
  // admin — הכל
  // editor — כל עריכות, ניהול רשימות, אבל לא משתמשים
  // seminar_editor — עריכה inline (מוגבל בצד הלקוח), ללא ניהול רשימות
  // viewer — רק צפייה

  const r = CURRENT_USER.role;
  const hide = (id) => { const el = document.getElementById(id); if (el) el.style.display = 'none'; };

  if (r === 'viewer') {
    hide('btn_edit');
    hide('btn_undo');
    hide('btn_redo');
    hide('mb_edit_toggle');
    hide('mb_undo');
    hide('mb_redo');
  }
  if (r === 'viewer' || r === 'seminar_editor') {
    hide('btn_add');
  }
  // admin ו־super_admin רואים רשימות, משתמשים, היסטוריה, גיבוי ושחזור
  if (!isAdmin()) {
    hide('btn_manage_lists');
    hide('btn_history');
    hide('btn_manage_users');
    hide('btn_backup');
    hide('btn_restore');
    hide('btn_load_source');
  }

  // מערכת המיילים — זמינה לכל המנהלים. מי שאינו אדמין לא יראה את הכפתור.
  if (!isAdmin()) {
    hide('btn_hdr_email');
  }

  // "דוח לוועדה" — זמין לכל ההרשאות פרט ל־viewer.
  // הכפתור גלוי בברירת מחדל; אם המשתמש viewer → מסתיר.
  if (r === 'viewer') {
    hide('btn_report');
  }

  // לא־אדמין: מיזוג שורה תחתונה לתוך העליונה (הכל בשורה אחת)
  if (!isAdmin()) {
    const top = document.querySelector('.hdr-top');
    const bottom = document.querySelector('.hdr-bottom');
    if (top && bottom) {
      const userBadge = top.querySelector('.user-badge');
      const stats = top.querySelector('.stats');
      const editToggle = document.getElementById('btn_edit');

      // "מצב עריכה" עובר לימין הסטטיסטיקות (= לפני stats ב־flex flow של RTL)
      if (editToggle && editToggle.style.display !== 'none' && stats) {
        top.insertBefore(editToggle, stats);
      }

      [...bottom.children].forEach(el => {
        if (el.style.display === 'none') return;
        if (el === editToggle) return; // כבר הועבר
        if (el.classList.contains('hdr-sep') || el.classList.contains('hdr-gap')) return;
        if (userBadge) top.insertBefore(el, userBadge);
        else top.appendChild(el);
      });
      bottom.style.display = 'none';
    }
  }
}

// בדיקה האם המשתמש הנוכחי יכול לערוך שדה מסוים בטבלה
function canEditField(col) {
  if (!CURRENT_USER) return false;
  if (!col || !col.edit || col.edit.type === 'readonly') return false;
  const r = CURRENT_USER.role;
  if (r === 'viewer') return false;
  if (r === 'super_admin' || r === 'admin' || r === 'editor') return true;
  if (r === 'seminar_editor') {
    const allowed = new Set([
      'pref_1', 'pref_1_response', 'pref_1_class',
      'pref_2', 'pref_2_response', 'pref_2_class',
      'advance_seminar', 'placement_seminar', 'placement_status',
      'notes',
    ]);
    return allowed.has(col.key);
  }
  return false;
}

function canDeleteGirls() {
  return CURRENT_USER && ['super_admin', 'admin'].includes(CURRENT_USER.role);
}

function renderUserBadge() {
  if (!CURRENT_USER) return;
  const firstLetter = (CURRENT_USER.full_name || CURRENT_USER.email).trim().charAt(0).toUpperCase();
  const palette = ['#dc2626','#ea580c','#d97706','#16a34a','#0891b2','#0284c7','#6366f1','#7c3aed','#c026d3','#db2777'];
  const hash = (CURRENT_USER.email || '').split('').reduce((a,c) => a + c.charCodeAt(0), 0);
  const avatarColor = palette[hash % palette.length];

  const badge = document.createElement('div');
  badge.className = 'user-badge';
  badge.innerHTML = `
    <div class="badge-main" onclick="toggleUserMenu(event)" title="${(CURRENT_USER.full_name || CURRENT_USER.email).replace(/"/g,'&quot;')}">
      <span class="avatar" style="background:${avatarColor}">${firstLetter}</span>
      <span class="uname">${_esc(CURRENT_USER.full_name)}</span>
    </div>
    <div class="user-menu" id="user_menu">
      <div class="menu-name">${_esc(CURRENT_USER.full_name || CURRENT_USER.email)}</div>
      <button class="menu-logout" onclick="doLogout()">🔓 התנתק</button>
    </div>
  `;
  const top = document.querySelector('.hdr-top');
  if (top) top.appendChild(badge);
  // ב־11" טאבלט — העבר את 'הרשאות' + avatar ל־hdr-bottom כדי שלא ייווצר שורה ריקה
  adjustHeaderForTablet();
}

// ב־1250px (טאבלט 11"), העברת btn_manage_users ל־hdr-bottom (ליד 'היסטוריה')
// ה־user-badge נשאר ב־hdr-top — ב־1250px הוא ממילא רק עיגול קטן (uname מוסתר ב־CSS)
function adjustHeaderForTablet() {
  const top = document.querySelector('.hdr-top');
  const bottom = document.querySelector('.hdr-bottom');
  if (!top || !bottom) return;
  // לא־אדמין: hdr-bottom כבר מוסתר (הכל ממוזג בעליון) — אל תיגע
  if (bottom.style.display === 'none') return;
  const manageBtn = document.getElementById('btn_manage_users');
  const isTablet = window.innerWidth <= 1366 && window.innerWidth > 500;
  if (isTablet) {
    if (manageBtn && manageBtn.parentNode === top) {
      // ליד 'היסטוריה' — מימין לה (ב־RTL = insertBefore)
      const history = document.getElementById('btn_history');
      if (history) bottom.insertBefore(manageBtn, history);
      else bottom.appendChild(manageBtn);
    }
  } else {
    if (manageBtn && manageBtn.parentNode === bottom) top.appendChild(manageBtn);
  }
}
window.addEventListener('resize', () => {
  clearTimeout(window._adjHdrTO);
  window._adjHdrTO = setTimeout(adjustHeaderForTablet, 80);
});

function toggleUserMenu(e) {
  e.stopPropagation();
  document.getElementById('user_menu').classList.toggle('open');
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('.user-badge')) {
    const menu = document.getElementById('user_menu');
    if (menu) menu.classList.remove('open');
  }
});

// ממקם popover מתחת לכפתור, אבל מוודא שהוא לא יוצא מגבולות המסך
function clampPopoverToViewport(pop, btn) {
  const r = btn.getBoundingClientRect();
  pop.style.position = 'fixed';
  pop.style.right = 'auto';
  pop.style.left = 'auto';
  pop.style.maxHeight = '';

  // מוודאים שהוא מוצג כדי למדוד
  const wasOpen = pop.classList.contains('open');
  if (!wasOpen) pop.classList.add('open');
  const popW = pop.offsetWidth;
  const popH = pop.offsetHeight;
  if (!wasOpen) pop.classList.remove('open');

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const spaceBelow = vh - r.bottom - 10;
  const spaceAbove = r.top - 10;

  // אם בטלפון (≤500) ובפנל סינונים פתוח — נדבק לחלון, רוחב כמעט מלא
  const isMobileSheet = vw <= 500 && document.body.classList.contains('mobile-filters-open');
  if (isMobileSheet) {
    pop.style.left = '8px';
    pop.style.right = 'auto';
    pop.style.width = (vw - 16) + 'px';
    pop.style.maxWidth = (vw - 16) + 'px';
  } else {
    // RTL: ליישר את הקצה הימני של הפופ־אפ לקצה הימני של הכפתור
    const desiredLeft = r.right - popW;
    const clampedLeft = Math.max(10, Math.min(desiredLeft, vw - popW - 10));
    pop.style.left = clampedLeft + 'px';
    pop.style.width = '';
    pop.style.maxWidth = (vw - 20) + 'px';
  }

  // גובה: אם הפופ־אפ גבוה ולא נכנס למטה — מציבים אותו מעל הכפתור
  const fitsBelow = popH <= spaceBelow;
  const fitsAbove = popH <= spaceAbove;
  if (fitsBelow) {
    pop.style.top = (r.bottom + 4) + 'px';
    pop.style.bottom = 'auto';
    pop.style.maxHeight = Math.max(200, spaceBelow) + 'px';
  } else if (fitsAbove) {
    pop.style.top = 'auto';
    pop.style.bottom = (vh - r.top + 4) + 'px';
    pop.style.maxHeight = Math.max(200, spaceAbove) + 'px';
  } else {
    // אין מקום בכלל — בוחרים את הצד עם יותר מקום
    if (spaceBelow >= spaceAbove) {
      pop.style.top = (r.bottom + 4) + 'px';
      pop.style.bottom = 'auto';
      pop.style.maxHeight = Math.max(180, spaceBelow) + 'px';
    } else {
      pop.style.top = 'auto';
      pop.style.bottom = (vh - r.top + 4) + 'px';
      pop.style.maxHeight = Math.max(180, spaceAbove) + 'px';
    }
  }
}

// יצוא הטבלה הנוכחית לאקסל — לפי הסינון, הסדר, והעמודות הגלויות
function exportMainTableToExcel() {
  const visibleCols = COLS.filter(c => c.visible);
  if (!visibleCols.length || !VIEW.length) {
    toast('אין נתונים להציג', 'warn');
    return;
  }

  const headers = visibleCols.map(c => c.label);
  const data = VIEW.map(row => {
    const r = {};
    visibleCols.forEach(c => {
      let val = row[c.key];
      // עמודת "אחים" — רק התצוגה (לא רשימה)
      if (c.key === 'sibling_inst_display') val = row.sibling_inst_display;
      // עמודות מערך — חבר עם פסיק
      if (Array.isArray(val)) val = val.join(', ');
      // boolean
      if (typeof val === 'boolean') val = val ? 'כן' : '';
      r[c.label] = (val == null || val === '') ? '' : String(val);
    });
    return r;
  });

  const ws = XLSX.utils.json_to_sheet(data, { header: headers });
  ws['!views'] = [{ RTL: true }];
  ws['!cols'] = visibleCols.map(c => {
    let maxLen = c.label.length;
    data.forEach(row => {
      const v = String(row[c.label] ?? '');
      if (v.length > maxLen) maxLen = v.length;
    });
    return { wch: Math.min(Math.max(maxLen + 4, 10), 60) };
  });

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  const seasonName = (SEASONS.find(s => s.id === CURRENT_SEASON_ID) || {}).name || '';
  const ts = _localDateStr();
  XLSX.utils.book_append_sheet(wb, ws, 'תלמידות');
  XLSX.writeFile(wb, `רישום סמינרים ${seasonName} ${ts}.xlsx`);
  toast(`יוצאו ${data.length} תלמידות ✓`);
}

