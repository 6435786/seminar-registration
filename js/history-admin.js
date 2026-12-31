// ============================================================
// היסטוריית שינויים — מודל פשוט עם 200 שינויים אחרונים
// ============================================================
// טאב פעיל ב־History modal
let _historyTab = 'today';

async function showHistory(tab) {
  if (tab) _historyTab = tab;

  let cutoff = null;
  if (_historyTab === 'today') {
    const t = new Date(); t.setHours(0,0,0,0);
    cutoff = t.toISOString();
  } else if (_historyTab === 'week') {
    const t = new Date(); t.setDate(t.getDate() - 7); t.setHours(0,0,0,0);
    cutoff = t.toISOString();
  }

  // ההיסטוריה היא של העונה שמוצגת כרגע בלבד — אחרת פעולות של עונות שונות היו מתערבבות
  const histLimit = _historyTab === 'all' ? 500 : 1000;
  let q = sb.from('audit_log').select('*').order('created_at', { ascending: false });
  if (CURRENT_SEASON_ID) q = q.eq('season_id', CURRENT_SEASON_ID);
  if (cutoff) q = q.gte('created_at', cutoff);
  q = q.limit(histLimit);
  const { data, error } = await q;
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
  const histTruncated = (data || []).length >= histLimit;

  const userIds = [...new Set((data || []).map(d => d.user_id).filter(Boolean))];
  const userByUid = {};
  if (userIds.length) {
    const { data: users } = await sb.from('user_profiles').select('id,full_name,email').in('id', userIds);
    (users || []).forEach(u => { userByUid[u.id] = u; });
  }

  const girlByID = {};
  (DATA.girls || []).forEach(g => { girlByID[g.id] = g; });
  const semByID = {};
  (DATA.seminars || []).forEach(s => { semByID[s.id] = s; });
  // מיפוי registrations.id → girl_id ו־placements.id → girl_id
  const regToGirl = {};
  (DATA.registrations || []).forEach(r => { regToGirl[r.id] = r.girl_id; });
  const plcToGirl = {};
  (DATA.placements || []).forEach(p => { plcToGirl[p.id] = p.girl_id; });

  const dt = (s) => _fmtDateTime(s, { relative: true });

  const describe = (log) => {
    const tn = log.table_name;
    const oldV = log.old_value || {};
    const newV = log.new_value || {};
    const all = { ...oldV, ...newV };
    const changes = Object.keys(all).filter(k => k !== 'id' && k !== 'season_id' && k !== 'girl_id'
      && JSON.stringify(oldV[k]) !== JSON.stringify(newV[k]));

    let girlId = null;
    if (tn === 'girls') girlId = log.record_id;
    else if (tn === 'registrations') girlId = regToGirl[log.record_id] || newV.girl_id || oldV.girl_id;
    else if (tn === 'placements') girlId = plcToGirl[log.record_id] || newV.girl_id || oldV.girl_id;

    let girlContext = '';
    if (girlId && girlByID[girlId]) {
      const g = girlByID[girlId];
      girlContext = ` — <span style="color:var(--accent-alt); font-weight:600;">${_esc(g.family_name || '')} ${_esc(g.first_name || '')}</span>`;
    } else if (girlId) {
      girlContext = ` — <span style="color:var(--muted)">בת #${girlId}</span>`;
    }

    // פעולות ייבוא xlsx — תיוג מיוחד
    const importTag = ' <span style="background:#e0e7ff;color:#3730a3;padding:1px 7px;border-radius:4px;font-size:10px;font-weight:700;">ייבוא</span>';
    if (log.action === 'import_insert') {
      return `<b>הוספת תלמידה${girlContext}</b>${importTag}`;
    }
    if (log.action === 'import_archive') {
      return `<b>הועברה לארכיון${girlContext}</b>${importTag}`;
    }
    if (log.action === 'import_update') {
      if (changes.length === 0) return `<i>שינוי טכני${girlContext}</i>${importTag}`;
      const lns = changes.slice(0, 4).map(k => {
        const label = _colLabel(k);
        return `<span style="color:#64748b">${_esc(label)}:</span> ${_esc(friendlyAuditValue(k, oldV[k]))} → <b>${_esc(friendlyAuditValue(k, newV[k]))}</b>`;
      });
      if (changes.length > 4) lns.push(`<span style="color:var(--muted)">…ועוד ${changes.length - 4}</span>`);
      return `<b>עדכון${girlContext}</b>${importTag}<br><span style="font-size:12px">${lns.join(' · ')}</span>`;
    }

    if (log.action === 'insert') {
      if (tn === 'girls') return `<b>הוספת תלמידה${girlContext}</b>`;
      if (tn === 'registrations') {
        const order = newV.preference_order;
        const sem = newV.seminar_id ? semByID[newV.seminar_id] : null;
        return `<b>הוספת ${PREF_LABELS[order] || 'רישום'}${girlContext}</b>${sem ? ' → ' + _esc(sem.name) : ''}`;
      }
      if (tn === 'placements') {
        const sem = newV.seminar_id ? semByID[newV.seminar_id] : null;
        return `<b>שיבוץ${girlContext}</b>${sem ? ' → ' + _esc(sem.name) : ''}`;
      }
      return `<b>הוספה ב־${_esc(tn)}</b>`;
    }
    if (log.action === 'delete') {
      return `<b>מחיקה${girlContext}</b> מ־${_esc(tn)}`;
    }
    if (changes.length === 0) return `<i>שינוי טכני ב־${_esc(tn)}${girlContext}</i>`;
    const lines = changes.slice(0, 4).map(k => {
      const label = _colLabel(k);
      const before = _esc(friendlyAuditValue(k, oldV[k]));
      const after = _esc(friendlyAuditValue(k, newV[k]));
      return `<span style="color:#64748b">${_esc(label)}:</span> ${before} → <b>${after}</b>`;
    });
    if (changes.length > 4) lines.push(`<span style="color:var(--muted)">…ועוד ${changes.length - 4}</span>`);
    return `<b>שינוי${girlContext}</b><br><span style="font-size:12px">${lines.join(' · ')}</span>`;
  };

  const tabBtn = (id, label) => `
    <button class="hist-tab ${_historyTab === id ? 'active' : ''}" onclick="showHistory('${id}')">${label}</button>
  `;

  // ============ סיכום פעילות ============
  function buildSummary(entries) {
    if (!entries.length) return '';
    const counts = {
      girls_added: 0, girls_deleted: 0,
      regs_added: { pref_1: 0, pref_2: 0, advance: 0 },
      regs_updated_seminar: 0, regs_updated_response: 0, regs_updated_class: 0,
      regs_deleted: 0,
      plc_added: 0, plc_updated_seminar: 0, plc_updated_status: 0, plc_updated_final: 0,
      plc_deleted: 0,
      notes_updated: 0,
      personal_updated: 0,  // שאר שדות אישיים
    };
    const topPlacements = {};  // seminar_id → count
    const topStatuses = {};    // status → count

    entries.forEach(log => {
      const oldV = log.old_value || {};
      const newV = log.new_value || {};
      if (log.table_name === 'girls') {
        if (log.action === 'insert' || log.action === 'import_insert') counts.girls_added++;
        else if (log.action === 'delete' || log.action === 'import_archive') counts.girls_deleted++;
        else if (log.action === 'update' || log.action === 'import_update') {
          if ('notes' in newV) counts.notes_updated++;
          else counts.personal_updated++;
        }
      } else if (log.table_name === 'registrations') {
        if (log.action === 'insert') {
          const order = newV.preference_order || 'pref_1';
          counts.regs_added[order] = (counts.regs_added[order] || 0) + 1;
        } else if (log.action === 'delete') counts.regs_deleted++;
        else if (log.action === 'update') {
          if ('seminar_id' in newV) counts.regs_updated_seminar++;
          if ('response' in newV) counts.regs_updated_response++;
          if ('class_type' in newV) counts.regs_updated_class++;
        }
      } else if (log.table_name === 'placements') {
        if (log.action === 'insert') {
          counts.plc_added++;
          if (newV.seminar_id) topPlacements[newV.seminar_id] = (topPlacements[newV.seminar_id] || 0) + 1;
          if (newV.status) topStatuses[newV.status] = (topStatuses[newV.status] || 0) + 1;
        } else if (log.action === 'delete') counts.plc_deleted++;
        else if (log.action === 'update') {
          if ('seminar_id' in newV) {
            counts.plc_updated_seminar++;
            if (newV.seminar_id) topPlacements[newV.seminar_id] = (topPlacements[newV.seminar_id] || 0) + 1;
          }
          if ('status' in newV) {
            counts.plc_updated_status++;
            if (newV.status) topStatuses[newV.status] = (topStatuses[newV.status] || 0) + 1;
          }
          if ('is_final' in newV) counts.plc_updated_final++;
        }
      }
    });

    const lines = [];
    const totalRegsAdded = counts.regs_added.pref_1 + counts.regs_added.pref_2 + counts.regs_added.advance;
    if (totalRegsAdded) lines.push(`<b>${totalRegsAdded}</b> רישומי העדפות חדשים`);
    if (counts.regs_updated_seminar) lines.push(`<b>${counts.regs_updated_seminar}</b> שינויי סמינר בהעדפות`);
    if (counts.regs_updated_response) lines.push(`<b>${counts.regs_updated_response}</b> תשובות עודכנו`);
    if (counts.regs_updated_class) lines.push(`<b>${counts.regs_updated_class}</b> ערכי "א-ו" עודכנו`);
    if (counts.plc_added) lines.push(`<b>${counts.plc_added}</b> שיבוצים חדשים`);
    if (counts.plc_updated_seminar) lines.push(`<b>${counts.plc_updated_seminar}</b> שינויי סמינר שיבוץ`);
    if (counts.plc_updated_status) lines.push(`<b>${counts.plc_updated_status}</b> שינויי סטטוס`);
    if (counts.plc_updated_final) lines.push(`<b>${counts.plc_updated_final}</b> שינויי "סופי"`);
    if (counts.notes_updated) lines.push(`<b>${counts.notes_updated}</b> הערות עודכנו`);
    if (counts.personal_updated) lines.push(`<b>${counts.personal_updated}</b> שינויי פרטים אישיים`);

    // מצב נוכחי — נספר מ־ROWS
    let currentLine = '';
    const rows = ROWS || [];
    if (rows.length) {
      // בנות עם רישום העדפה אבל בלי תשובה
      const noResponse = rows.filter(r => {
        const regs = r._regs || [];
        return regs.some(reg => reg.seminar_id && !reg.response);
      }).length;
      // שיבוצים — אותה הגדרה כמו בדשבורד (_placementCounts)
      const pc = _placementCounts(rows);
      const parts = [];
      if (noResponse) parts.push(`<b>${noResponse}</b> בנות ללא תשובה`);
      if (pc.pending) parts.push(`<b>${pc.pending}</b> ממתינות לשיבוץ`);
      if (pc.committee) parts.push(`<b>${pc.committee}</b> בוועדת רבנים / לבירור`);
      if (parts.length) {
        currentLine = `<div style="margin-top:10px; padding-top:8px; border-top:1px dashed #cbd5e1; color:var(--text); font-size:13px;">⏳ נכון לעכשיו: ${parts.join(' · ')}</div>`;
      }
    }

    if (!lines.length && !currentLine) return '';
    return `
      <div style="background:linear-gradient(to left, #f0f9ff, #e0f2fe); padding:14px 18px; border-radius:10px; border:1px solid #bae6fd; margin:12px 14px;">
        ${lines.length ? `
          <div style="font-weight:700; color:var(--deep); font-size:14px; margin-bottom:8px;">📊 סיכום פעילות (${entries.length} פעולות)</div>
          <div style="display:flex; flex-wrap:wrap; gap:6px 16px; font-size:13px; color:var(--text);">
            ${lines.map(l => `<span>• ${l}</span>`).join('')}
          </div>
        ` : ''}
        ${currentLine}
      </div>
    `;
  }

  const summary = buildSummary(data || []);

  const canUndo = (log) => {
    // מאפשר ביטול רק על update פשוט (פחות סיכון cascade), ורק כשהמפתחות הם עמודות אמיתיות של הטבלה
    // (רשומות ישנות עם מפתחות תצוגה כמו placement_status אינן ניתנות לשחזור בטוח)
    if (log.action !== 'update') return false;
    if (!log.old_value || !log.new_value) return false;
    const allowed = UNDOABLE_COLS[log.table_name];
    if (!allowed) return false;
    return Object.keys(log.old_value).some(k => allowed.has(k)
      && JSON.stringify(log.old_value[k]) !== JSON.stringify(log.new_value[k]));
  };

  const feed = (data || []).map(log => {
    const u = userByUid[log.user_id];
    const userName = u ? (u.full_name || u.email) : 'מערכת';
    const undoBtn = canUndo(log)
      ? `<button class="mini-btn" style="margin-top:4px;" onclick="undoAuditEntry(${log.id})">↶ בטל פעולה זו</button>`
      : '';
    return `
      <div class="feed-item" id="feed_item_${log.id}">
        <div class="feed-when">${dt(log.created_at)}</div>
        <div class="feed-who">${_esc(userName)}</div>
        <div class="feed-what">${describe(log)}${undoBtn}</div>
      </div>
    `;
  }).join('');

  document.getElementById('modal_body').innerHTML = `
    <div class="modal-header">
      <div style="flex:1">
        <h2>📋 היסטוריית שינויים</h2>
        <div class="subtitle">${histTruncated ? `${data.length} הפעולות האחרונות (יש עוד — צמצם לפי תקופה)` : `${data.length} פעולות`}</div>
      </div>
      <button class="close" onclick="closeModal()" title="סגור">×</button>
    </div>
    <div class="modal-body">
      <div class="hist-tabs">
        ${tabBtn('today', '📅 היום')}
        ${tabBtn('week', '📆 השבוע')}
        ${tabBtn('all', '🗂 הכל (500 אחרונים)')}
      </div>
      ${summary}
      <div class="form-section" style="padding:0;">
        ${data.length === 0
          ? '<div style="text-align:center; padding:40px; color:var(--muted);">אין פעילות בטווח שבחרת</div>'
          : `<div class="feed-list">${feed}</div>`}
      </div>
    </div>
  `;
  CURRENT_MODAL = null;
  document.getElementById('modal').classList.add('open');
}

document.getElementById('modal').addEventListener('click', e => {
  if (e.target.id === 'modal') closeModal();
});
// Escape — סוגר לפי סדר עדיפות: popover פתוח קודם, אחר כך מודאל ראשי.
// כך משתמשי מקלדת לא נתקעים בלי דרך לסגור.
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const openPop = document.querySelector('.popover.open');
  if (openPop) {
    openPop.classList.remove('open');
    return;
  }
  closeModal();
});

function triggerRestore() {
  _pickFileSimple('.json', async (file) => {
    try {
      const text = await file.text();
      const backup = JSON.parse(text);
      if (!backup.backup_version || !backup.tables) {
        alert('הקובץ לא תקין — חסרים שדות backup_version או tables');
        return;
      }
      // בדיקות לפני כל מחיקה: כל הטבלאות שמשוחזרות חייבות להיות רשימות תקינות בלי מזהים כפולים
      const problems = [];
      for (const t of RESTORE_TABLES) {
        const rows = backup.tables[t];
        if (rows === undefined) { problems.push(`הטבלה "${t}" חסרה בקובץ`); continue; }
        if (!Array.isArray(rows)) { problems.push(`הטבלה "${t}" לא נשמרה כראוי בגיבוי (${rows && rows.error ? rows.error : 'לא רשימה'})`); continue; }
        const ids = rows.map(r => r.id).filter(v => v != null);
        if (new Set(ids).size !== ids.length) problems.push(`הטבלה "${t}" מכילה מזהים כפולים`);
      }
      if (!Array.isArray(backup.tables.girls) || backup.tables.girls.length === 0) problems.push('אין תלמידות בקובץ');
      if (problems.length) {
        alert('❌ השחזור בוטל — הקובץ לא בטוח לשחזור:\n\n• ' + problems.join('\n• ') + '\n\nשום דבר לא נמחק.');
        return;
      }
      const totalRecords = Object.values(backup.tables)
        .filter(t => Array.isArray(t))
        .reduce((s, t) => s + t.length, 0);
      const date = (backup.created_at || '').substring(0, 16).replace('T', ' ');
      const by = backup.created_by || '?';

      if (!confirm(
        `📁 גיבוי מתאריך ${date}\n` +
        `👤 נוצר על ידי ${by}\n` +
        `📊 ${totalRecords.toLocaleString('he-IL')} רשומות\n\n` +
        `⚠️ שחזור ימחק את כל הנתונים הנוכחיים (תלמידות, רישומים, שיבוצים, אחים, סמינרים, מוסדות, רשימות) ויחליף אותם בגיבוי.\n\n` +
        `המשתמשים וההיסטוריה לא יושפעו.\n\n` +
        `להמשיך?`
      )) return;
      if (!confirm('⚠️ אזהרה אחרונה — אין אפשרות לבטל אחרי זה!\n\nבטוח לשחזר?')) return;

      await doRestore(backup);
    } catch (err) {
      console.error(err);
      alert('שגיאה בקריאת הקובץ: ' + err.message);
    }
  });
}

// הטבלאות שהשחזור מחליף (סדר ההכנסה; המחיקה בסדר הפוך). seasons, משתמשים, היסטוריה, תבניות, אנשי קשר,
// יומן שליחה, תצוגות והעדפות — לא נמחקים בשחזור (הם בגיבוי לצורך שחזור ידני במקרה הצורך).
const RESTORE_TABLES = [
  'list_categories', 'list_statuses', 'list_responses',
  'list_affiliations', 'list_institution_categories',
  'source_schools', 'seminars',
  'girls', 'registrations', 'placements', 'siblings',
];

async function doRestore(backup) {
  toast('מוחק נתונים נוכחיים...');
  const deleteOrder = RESTORE_TABLES.slice().reverse();
  const insertOrder = RESTORE_TABLES;

  try {
    for (const t of deleteOrder) {
      const { error } = await sb.from(t).delete().gte('id', 0);
      if (error) throw new Error(`מחיקת ${t}: ${error.message}`);
    }

    toast('טוען מהגיבוי...');
    let added = 0;
    for (const t of insertOrder) {
      const rows = backup.tables[t];
      if (!Array.isArray(rows) || rows.length === 0) continue;
      // תאימות לגיבויים ישנים — רשומות בלי season_id יקבלו את העונה הנוכחית
      if (SEASONED_TABLES.has(t) && CURRENT_SEASON_ID) {
        rows.forEach(r => { if (r.season_id == null) r.season_id = CURRENT_SEASON_ID; });
      }
      const chunkSize = 500;
      for (let i = 0; i < rows.length; i += chunkSize) {
        const chunk = rows.slice(i, i + chunkSize);
        const { error } = await sb.from(t).insert(chunk);
        if (error) throw new Error(`הוספת ${t}: ${error.message}`);
        added += chunk.length;
      }
    }

    toast('מאפס מזהים אוטומטיים...');
    const { error: seqErr } = await sb.rpc('reset_all_sequences');
    if (seqErr) alert('השחזור הושלם, אך איפוס המזהים האוטומטיים נכשל: ' + seqErr.message + '\nהוספת רשומות חדשות עלולה להיכשל עד שזה יתוקן.');

    toast(`✓ שחזור הושלם: ${added.toLocaleString('he-IL')} רשומות. המסך יתרענן...`);
    setTimeout(() => location.reload(), 2000);
  } catch (e) {
    console.error(e);
    alert('❌ שגיאה בשחזור:\n' + e.message + '\n\nחלק מהנתונים אולי נמחקו. ייתכן שתצטרך לשחזר ידנית מהגיבוי. פנה לתמיכה אם נחוץ.');
  }
}

async function backupAllData() {
  if (!confirm('להוריד גיבוי מלא של כל הנתונים?\n\nהקובץ יכלול את כל הטבלאות כ־JSON, ניתן לשחזור עתידי. ניתן לשמור את הקובץ ב־Google Drive, Dropbox או כל מקום בטוח.')) return;

  toast('אוסף נתונים... זה לוקח כמה שניות');
  // כל הטבלאות. user_profiles ממוינת לפי email (ה-id שלה יכול להיות ריק), app_settings לפי key, השאר לפי id
  const tables = [
    'seasons',
    'girls', 'registrations', 'placements', 'siblings',
    'seminars', 'source_schools',
    'list_categories', 'list_statuses', 'list_responses',
    'list_affiliations', 'list_institution_categories',
    'contacts', 'form_templates', 'app_settings',
    'email_send_log', 'saved_views', 'report_preferences',
    'user_profiles', 'audit_log',
  ];
  const ORDER_KEY = { user_profiles: 'email', app_settings: 'key' };

  const backup = {
    backup_version: 1,
    app: 'seminar-registration',
    created_at: new Date().toISOString(),
    created_by: CURRENT_USER.email,
    tables: {},
  };

  let totalRows = 0;
  for (const t of tables) {
    try {
      let all = [];
      let from = 0;
      const pageSize = 1000;
      const orderKey = ORDER_KEY[t] || 'id';
      while (true) {
        // מיון קבוע — בלי זה דף עלול לדלג על שורה או להכפיל אותה
        const { data, error } = await sb.from(t).select('*').order(orderKey, { ascending: true }).range(from, from + pageSize - 1);
        if (error) throw error;
        if (!data || !data.length) break;
        all = all.concat(data);
        if (data.length < pageSize) break;
        from += pageSize;
      }
      backup.tables[t] = all;
      totalRows += all.length;
    } catch (e) {
      // טבלה אחת שנכשלה = גיבוי לא שלם. לא מורידים קובץ חלקי שנראה תקין (שחזור ממנו היה מוחק את הטבלה הזו)
      console.error(`Backup ${t}:`, e);
      alert(`❌ הגיבוי בוטל: קריאת הטבלה "${t}" נכשלה (${e.message}).\nנסה שוב בעוד רגע.`);
      return;
    }
  }

  const json = JSON.stringify(backup, null, 2);
  const sizeMB = (json.length / 1024 / 1024).toFixed(2);

  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}_${String(now.getHours()).padStart(2,'0')}-${String(now.getMinutes()).padStart(2,'0')}`;
  a.download = `seminar-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  toast(`✓ גיבוי הורד: ${totalRows.toLocaleString('he-IL')} רשומות, ${sizeMB}MB`);
}

const ROLE_LABELS = {
  super_admin: 'מנהל ראשי 🛡',
  admin: 'מנהל',
  editor: 'עורך',
  seminar_editor: 'עורך סמינרים',
  viewer: 'צופה',
};
// תפקידים שאפשר לבחור בדרופדאון (super_admin מוסתר)
const ASSIGNABLE_ROLES = { admin: 'מנהל', editor: 'עורך', seminar_editor: 'עורך סמינרים', viewer: 'צופה' };

async function openManageUsers() {
  const [usersRes, reqsRes] = await Promise.all([
    sb.from('user_profiles')
      .select('id, email, full_name, role, is_active, last_sign_in')
      .order('is_active', { ascending: false })
      .order('role'),
    sb.from('access_requests')
      .select('id, email, full_name, requested_at, notes')
      .eq('status', 'pending')
      .order('requested_at'),
  ]);
  const { data: users, error } = usersRes;
  const pending = reqsRes.data || [];
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }

  const fmt = (d) => d ? new Date(d).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' }) : '—';

  // סקציית בקשות ממתינות
  const pendingHtml = pending.length ? `
    <div class="form-section" style="background:#fffbea; border:1px solid #fbbf24;">
      <h3>⏳ בקשות גישה ממתינות — ${pending.length}</h3>
      <table style="width:100%; font-size:13px;">
        <thead><tr>
          <th>מייל</th><th>שם</th><th>הערה</th><th style="width:140px">הוגשה</th><th style="width:200px"></th>
        </tr></thead>
        <tbody>
          ${pending.map(p => `
            <tr data-req-id="${p.id}">
              <td><b>${_emailHtml(p.email)}</b></td>
              <td>${p.full_name ? _esc(p.full_name) : '—'}</td>
              <td style="font-size:12px; color:#334155;">${p.notes ? _esc(p.notes) : '—'}</td>
              <td style="font-size:11px; color:var(--muted);">${fmt(p.requested_at)}</td>
              <td style="text-align:center">
                <select id="role_${p.id}" style="padding:4px 8px; font-family:inherit; font-size:12px; border:1px solid var(--border); border-radius:4px;">
                  ${Object.entries(ASSIGNABLE_ROLES).map(([k, v]) => `<option value="${k}" ${k === 'viewer' ? 'selected' : ''}>${v}</option>`).join('')}
                </select>
                <button class="mini-btn" style="background:#16a34a; color:white;" onclick="approveRequest(${p.id})">✓ אשר</button>
                <button class="mini-btn danger" onclick="rejectRequest(${p.id})">✗ דחה</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  ` : '';

  const rowsHtml = users.map(u => {
    const isSuperAdminRow = u.role === 'super_admin';
    const isSelfRow = u.email === CURRENT_USER.email;
    const cannotTouch = isSuperAdminRow;  // אף אחד לא נוגע ב־super_admin
    const selectDisabled = cannotTouch || isSelfRow;

    return `
    <tr data-email="${_esc(u.email)}" class="${u.is_active ? '' : 'inactive'} ${isSuperAdminRow ? 'super-admin-row' : ''}">
      <td>${_emailHtml(u.email)}</td>
      <td>
        <span class="user-name-edit" onclick="editUserName(this.closest('tr').dataset.email, this)" style="cursor:pointer; padding:3px 8px; border-radius:4px;" title="לחץ לעריכה">
          ${u.full_name ? _esc(u.full_name) : '<span style="color:var(--muted)">— לחץ להוספת שם</span>'}
        </span>
      </td>
      <td>
        ${isSuperAdminRow
          ? `<span class="pill" style="background:#fef3c7; color:#92400e; font-weight:700;">${ROLE_LABELS.super_admin}</span>`
          : `<select onchange="updateUserRole(this.closest('tr').dataset.email, this.value)" ${selectDisabled ? 'disabled' : ''}>
              ${Object.entries(ASSIGNABLE_ROLES).map(([k, v]) =>
                `<option value="${k}" ${u.role === k ? 'selected' : ''}>${v}</option>`).join('')}
            </select>`}
      </td>
      <td style="text-align:center">${u.is_active ? '<span class="pill good">פעיל</span>' : '<span class="pill muted">מושבת</span>'}</td>
      <td style="font-size:11px; color:var(--muted);">${fmt(u.last_sign_in)}</td>
      <td style="text-align:center">
        ${cannotTouch ? '<span style="color:var(--muted); font-size:11px;">🛡 מוגן</span>' :
          isSelfRow ? '<span style="color:var(--muted); font-size:11px;">זה אתה</span>' :
          `<button class="mini-btn" onclick="toggleUserActive(this.closest('tr').dataset.email, ${u.is_active})">${u.is_active ? 'השבת' : 'הפעל'}</button>
           <button class="mini-btn danger" onclick="deleteUser(this.closest('tr').dataset.email)" title="מחק">×</button>`}
      </td>
    </tr>`;
  }).join('');

  document.getElementById('modal_body').innerHTML = `
    <div class="modal-header">
      <div style="flex:1">
        <h2>👥 ניהול משתמשים</h2>
        <div class="subtitle">${users.length} משתמשים רשומים${pending.length ? ` · ${pending.length} בקשות ממתינות` : ''}</div>
      </div>
      <button class="close" onclick="closeModal()" title="סגור">×</button>
    </div>
    <div class="modal-body">
      <div class="form-section" style="background:#ecfdf5; border:1px solid #86efac;">
        <h3 style="display:flex; align-items:center; gap:8px;">
          <span style="display:inline-block; width:10px; height:10px; border-radius:50%; background:#16a34a; box-shadow:0 0 0 3px rgba(22,163,74,0.2); animation:pulse 2s infinite;"></span>
          🟢 מחוברים כעת
        </h3>
        <div id="online_users_box" style="display:flex; flex-wrap:wrap; gap:8px;">
          <span style="color:var(--muted); font-size:12px;">טוען...</span>
        </div>
      </div>
      ${pendingHtml}
      <div class="form-section">
        <h3>הוספת משתמש חדש</h3>
        <div style="font-size:12px; color:var(--muted); margin-bottom:10px;">
          הכנס את המייל של המשתמש (חשבון Google), בחר תפקיד, ושלח לו את הקישור לאתר. בהתחברות הראשונה שלו תיצור הרשומה שלו.
        </div>
        <div style="display:flex; gap:8px; align-items:center;">
          <input type="email" id="new_user_email" placeholder="example@gmail.com" style="flex:1; padding:8px 12px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:14px;">
          <select id="new_user_role" style="padding:8px 12px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:14px;">
            ${Object.entries(ASSIGNABLE_ROLES).map(([k, v]) => `<option value="${k}" ${k === 'viewer' ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
          <button class="apply-big" style="margin:0; width:auto; padding:8px 20px;" onclick="addNewUser()">+ הוסף</button>
        </div>
      </div>

      <div class="form-section">
        <h3>משתמשים קיימים</h3>
        <div style="overflow-x: auto; -webkit-overflow-scrolling: touch;">
          <table style="width:100%; min-width:680px; font-size:13px;">
            <thead><tr>
              <th>מייל</th><th>שם</th><th style="width:140px">תפקיד</th><th style="width:90px">מצב</th><th style="width:140px">התחברות אחרונה</th><th style="width:110px"></th>
            </tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    </div>
  `;
  CURRENT_MODAL = null;
  document.getElementById('modal').classList.add('open');
  // עדכון מיידי של רשימת המחוברים
  const onlineBox = document.getElementById('online_users_box');
  if (onlineBox) renderOnlineUsersBox(onlineBox);
}

async function editUserName(email, span) {
  const current = span.textContent.trim().replace(/—.*/, '').trim();
  const newName = prompt('שם המשתמש:', current);
  if (newName === null) return;
  const trimmed = newName.trim() || null;
  const { error } = await sb.from('user_profiles').update({ full_name: trimmed }).eq('email', email);
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
  toast('עודכן ✓');
  openManageUsers();
}

async function approveRequest(reqId) {
  const role = document.getElementById(`role_${reqId}`).value;
  if (!confirm(`לאשר את הבקשה ולצור משתמש עם תפקיד: ${ASSIGNABLE_ROLES[role]}?`)) return;
  const { error } = await sb.rpc('approve_access_request', { req_id: reqId, assigned_role: role });
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
  toast('הבקשה אושרה ✓');
  openManageUsers();  // רענון
  refreshPendingBadge();
}

async function rejectRequest(reqId) {
  if (!confirm('לדחות את הבקשה?')) return;
  const { error } = await sb.rpc('reject_access_request', { req_id: reqId });
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
  toast('הבקשה נדחתה');
  openManageUsers();
  refreshPendingBadge();
}

async function refreshPendingBadge() {
  if (!isAdmin()) return;
  const { count } = await sb.from('access_requests').select('*', { count: 'exact', head: true }).eq('status', 'pending');
  const btn = document.getElementById('btn_manage_users');
  if (!btn) return;
  const existing = btn.querySelector('.pending-badge');
  if (existing) existing.remove();
  if (count && count > 0) {
    const badge = document.createElement('span');
    badge.className = 'pending-badge';
    badge.textContent = count;
    badge.style.cssText = 'background:#dc2626; color:white; font-size:11px; font-weight:700; border-radius:10px; padding:1px 6px; margin-right:4px;';
    btn.appendChild(badge);
  }
}

async function addNewUser() {
  const email = document.getElementById('new_user_email').value.trim().toLowerCase();
  const role = document.getElementById('new_user_role').value;
  if (!email || !email.includes('@')) { toast('מייל לא תקין', 'warn'); return; }
  const { error } = await sb.from('user_profiles').insert({ email, role, is_active: true });
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
  toast(`${email} נוסף כ־${ROLE_LABELS[role]} ✓`);
  openManageUsers();
}

// בודקים שבאמת נגענו בשורה — אם מנהל אחר מחק את המשתמש בינתיים, לא להציג "✓"
function _userRowMissing(data) { return !data || data.length === 0; }
async function updateUserRole(email, newRole) {
  const { data, error } = await sb.from('user_profiles').update({ role: newRole }).eq('email', email).select('email');
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
  if (_userRowMissing(data)) { toast('המשתמש לא נמצא — אולי נמחק בינתיים', 'warn'); openManageUsers(); return; }
  toast(`תפקיד עודכן ל־${ROLE_LABELS[newRole]} ✓`);
}

async function toggleUserActive(email, currentlyActive) {
  const { data, error } = await sb.from('user_profiles').update({ is_active: !currentlyActive }).eq('email', email).select('email');
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
  if (_userRowMissing(data)) { toast('המשתמש לא נמצא — אולי נמחק בינתיים', 'warn'); openManageUsers(); return; }
  toast(currentlyActive ? 'המשתמש הושבת' : 'המשתמש הופעל');
  openManageUsers();
}

async function deleteUser(email) {
  if (!confirm(`למחוק את ${email} מהמערכת?\n(הוא לא יוכל להתחבר יותר)`)) return;
  const { data, error } = await sb.from('user_profiles').delete().eq('email', email).select('email');
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
  if (_userRowMissing(data)) { toast('המשתמש כבר לא קיים', 'warn'); openManageUsers(); return; }
  toast('המשתמש נמחק');
  openManageUsers();
}

// כפתור "דוח לוועדה" — זמין לכל ההרשאות פרט ל־viewer.
document.getElementById('btn_report').addEventListener('click', () => {
  openCommitteeReport();
});

// כפתורי "תצוגות שמורות" + "הדפסה" בכותרת הראשית
document.getElementById('btn_hdr_views').addEventListener('click', (e) => {
  e.stopPropagation();
  const pop = document.getElementById('hdr_views_pop');
  document.querySelectorAll('.popover.open').forEach(p => { if (p !== pop) p.classList.remove('open'); });
  if (pop.classList.contains('open')) { pop.classList.remove('open'); return; }
  openViewsPicker(e.currentTarget, pop);
});

// כפתור הדפסה עם אפשרויות
document.getElementById('btn_hdr_print').addEventListener('click', (e) => {
  e.stopPropagation();
  openPrintOptions(e.currentTarget);
});

// ===============================================
// "תצוגות שמורות" — Supabase (מסונכרן בין כל המכשירים)
// ===============================================
let _savedViewsCache = null;

async function loadSavedViewsFromDB() {
  const { data, error } = await sb.from('saved_views')
    .select('id, user_id, name, state, is_shared, created_at')
    .order('created_at', { ascending: true });
  if (error) { console.error(error); return []; }
  _savedViewsCache = data || [];
  return _savedViewsCache;
}

// תאימות לאחור — קוד ישן שעדיין קורא ל־getSavedViews
function getSavedViews() { return _savedViewsCache || []; }

function getCurrentFilterState() {
  const out = {
    q: document.getElementById('q').value,
    filters: {},
    colFilters: {},
    sortKey, sortDir,
    // עמודות גלויות + סדר — נשמרות לתצוגות שמורות (תוקן 2026-05-24)
    columns: COLS.map(c => ({ key: c.key, visible: !!c.visible })),
  };
  Object.entries(FILTER_STATE).forEach(([k, v]) => { out.filters[k] = [...v]; });
  Object.entries(COL_FILTERS).forEach(([k, v]) => { out.colFilters[k] = [...(v || [])]; });
  return out;
}

function applyFilterState(state) {
  DASH_DRILL = null;
  Object.values(FILTER_STATE).forEach(s => s.clear());
  Object.keys(COL_FILTERS).forEach(k => COL_FILTERS[k].clear());
  document.getElementById('q').value = state.q || '';
  const dropped = [];   // סינונים על שדות/עמודות שכבר לא קיימים — מדלגים ומודיעים, במקום טבלה ריקה בשקט
  Object.entries(state.filters || {}).forEach(([k, arr]) => {
    if (FILTER_STATE[k]) arr.forEach(v => FILTER_STATE[k].add(v));
    else if (arr && arr.length) dropped.push(k);
  });
  Object.entries(state.colFilters || {}).forEach(([k, arr]) => {
    if (!arr || !arr.length) return;
    if (!ALL_COLS.some(c => c.key === k)) { dropped.push(k); return; }
    if (!COL_FILTERS[k]) COL_FILTERS[k] = new Set();
    arr.forEach(v => COL_FILTERS[k].add(v));
  });
  if (dropped.length) toast(`בתצוגה יש סינון על עמודה שכבר לא קיימת (${dropped.join(', ')}) — דולג`, 'warn');
  if (state.sortKey) sortKey = state.sortKey;
  if (state.sortDir) sortDir = state.sortDir;
  // החזרת מצב עמודות (תאימות לאחור: תצוגות ישנות בלי שדה columns — לא משנות עמודות)
  if (Array.isArray(state.columns) && state.columns.length) {
    const byKey = {};
    COLS.forEach(c => { byKey[c.key] = c; });
    const seen = new Set();
    const reordered = [];
    // קודם — עמודות לפי הסדר השמור
    state.columns.forEach(s => {
      const c = byKey[s.key];
      if (c) {
        c.visible = !!s.visible;
        reordered.push(c);
        seen.add(c.key);
      }
    });
    // עמודות חדשות שלא היו בתצוגה השמורה — מוסיף בסוף עם ברירת המחדל שלהן
    COLS.forEach(c => { if (!seen.has(c.key)) reordered.push(c); });
    COLS = reordered;
    saveColPrefs(COLS);
    // רענון תפריט בחירת עמודות אם הוא קיים
    if (typeof renderColPicker === 'function') renderColPicker();
  }
  document.querySelectorAll('.ms-wrap').forEach(w => w._updateBtn && w._updateBtn());
  renderHeader();
  applyFilters();  // קורא ל־render() בסוף
}

async function openViewsPicker(btn, pop) {
  // טוען מהמסד פעם ראשונה אם לא נטען עדיין
  if (_savedViewsCache === null) await loadSavedViewsFromDB();
  const views = _savedViewsCache || [];
  // הפרדה: שלי / משותפות (לאחרים)
  const myViews = views.filter(v => v.user_id === CURRENT_USER.id);
  const sharedByOthers = views.filter(v => v.user_id !== CURRENT_USER.id);

  const renderRow = (v) => {
    const canDelete = v.user_id === CURRENT_USER.id || isAdmin();
    return `
      <div style="display:flex; align-items:center; gap:4px; padding:4px 6px; border-radius:5px;" class="view-row">
        <span style="flex:1; cursor:pointer; font-weight:500;" onclick="loadView(${v.id})">${_esc(v.name)}</span>
        ${v.is_shared ? '<span style="font-size:10px; color:#0c4a6e; background:#e0f2fe; padding:1px 6px; border-radius:3px;">משותפת</span>' : ''}
        ${canDelete ? `<button class="mini-btn danger" onclick="deleteView(${v.id})" title="מחק">×</button>` : ''}
      </div>
    `;
  };

  pop.innerHTML = `
    <div class="actions">
      <button type="button" class="close-x" data-act="cancel" title="סגור">×</button>
    </div>
    <button type="button" class="apply-big" data-act="save" style="margin-top:0; margin-bottom:10px;">💾 שמור תצוגה נוכחית</button>
    ${myViews.length || sharedByOthers.length ? '' : '<div style="color:var(--muted); font-size:12px; padding:8px;">אין תצוגות שמורות עדיין</div>'}
    ${myViews.length ? `
      <div style="font-weight:600; color:var(--deep); margin:6px 0; font-size:13px;">שלי:</div>
      <div class="opts">${myViews.map(renderRow).join('')}</div>
    ` : ''}
    ${sharedByOthers.length ? `
      <div style="font-weight:600; color:var(--deep); margin:10px 0 6px; font-size:13px;">משותפות עי אחרים:</div>
      <div class="opts">${sharedByOthers.map(renderRow).join('')}</div>
    ` : ''}
  `;

  pop.style.minWidth = '280px';
  pop.classList.add('open');
  clampPopoverToViewport(pop, btn);

  pop.querySelector('[data-act="save"]').addEventListener('click', async () => {
    const name = prompt('שם התצוגה:');
    if (!name) return;
    const shareConfirm = confirm('לשתף את התצוגה עם שאר המשתמשים?\n\nאישור = משותפת לכל משתמשי המערכת.\nביטול = רק לך.');
    const { error } = await sb.from('saved_views').insert({
      user_id: CURRENT_USER.id,
      name,
      state: getCurrentFilterState(),
      is_shared: shareConfirm,
    });
    if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
    await loadSavedViewsFromDB();
    openViewsPicker(btn, pop);
    toast('נשמר ✓');
  });
  pop.querySelector('[data-act="cancel"]').addEventListener('click', () => pop.classList.remove('open'));
}

async function loadView(id) {
  const views = getSavedViews();
  const v = views.find(x => x.id === id);
  if (!v) return;
  applyFilterState(v.state);
  document.querySelectorAll('.popover.open').forEach(p => p.classList.remove('open'));
  toast(`נטענה תצוגה: ${v.name}`);
}

async function deleteView(id) {
  const views = getSavedViews();
  const v = views.find(x => x.id === id);
  if (!v) return;
  if (!confirm(`למחוק את התצוגה "${v.name}"?`)) return;
  const { error } = await sb.from('saved_views').delete().eq('id', id);
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
  await loadSavedViewsFromDB();
  openViewsPicker(document.getElementById('btn_hdr_views'), document.getElementById('hdr_views_pop'));
}

// מעבר בין טבלה לדשבורד
document.getElementById('btn_view_table').addEventListener('click', () => switchView('table'));
document.getElementById('btn_view_dashboard').addEventListener('click', () => switchView('dashboard'));
document.getElementById('btn_dash_print_mobile').addEventListener('click', (e) => openPrintOptions(e.currentTarget));

// כפתור "הצג חלוקה לקבוצות"
document.getElementById('btn_sector_breakdown').addEventListener('click', (e) => {
  DASH.sectorBreakdown = !DASH.sectorBreakdown;
  e.currentTarget.classList.toggle('on', DASH.sectorBreakdown);
  renderPlacementChart();
});

// כפתור "חזרה לסיכום"
document.getElementById('btn_reset_details').addEventListener('click', () => {
  DASH.selectedSeminar = null;
  renderDetailsPanel();
});

// כפתור "הצג הכל" בדשבורד
document.getElementById('btn_dash_show_all').addEventListener('click', dashShowAll);

// הדפסה

// לפני הדפסה — התאמת padding + מקרא קטן + עוגה גדולה
window.addEventListener('beforeprint', () => {
  if (DASH.chart && !DASH.sectorBreakdown) {
    DASH.chart.options.layout.padding = { top: 25, bottom: 30, left: 55, right: 25 };
    if (DASH.chart.options.plugins && DASH.chart.options.plugins.legend) {
      DASH.chart.options.plugins.legend.labels.font = { family: 'Heebo', size: 8 };
      DASH.chart.options.plugins.legend.labels.boxWidth = 8;
      DASH.chart.options.plugins.legend.labels.padding = 3;
    }
    if (DASH.chart.options.plugins && DASH.chart.options.plugins.datalabels) {
      DASH.chart.options.plugins.datalabels.font = { family: 'Heebo', size: 8, weight: 600 };
      DASH.chart.options.plugins.datalabels.offset = 6;
    }
    DASH.chart.resize();
    DASH.chart.update('none');
  }
});
window.addEventListener('afterprint', () => {
  if (DASH.chart && !DASH.sectorBreakdown) {
    DASH.chart.options.layout.padding = { top: 6, bottom: 45, left: 40, right: 40 };
    if (DASH.chart.options.plugins && DASH.chart.options.plugins.legend) {
      DASH.chart.options.plugins.legend.labels.font = { family: 'Heebo', size: 11 };
      DASH.chart.options.plugins.legend.labels.boxWidth = 12;
      DASH.chart.options.plugins.legend.labels.padding = 6;
    }
    if (DASH.chart.options.plugins && DASH.chart.options.plugins.datalabels) {
      DASH.chart.options.plugins.datalabels.font = { family: 'Heebo', size: 10, weight: 600 };
      DASH.chart.options.plugins.datalabels.offset = 10;
    }
    DASH.chart.resize();
    DASH.chart.update('none');
  }
});

