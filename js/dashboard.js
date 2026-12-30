// ============================================================
// דשבורד (שלב 6)
// ============================================================
let DASH = {
  data: null,          // snapshot של הנתונים (VIEW בזמן פתיחה)
  chart: null,         // מופע Chart.js
  sectorBreakdown: false,
  selectedSeminar: null,
};

function switchView(view) {
  document.body.classList.toggle('view-dashboard', view === 'dashboard');
  document.body.classList.toggle('view-kanban', view === 'kanban');
  document.getElementById('btn_view_table').classList.toggle('active', view === 'table');
  document.getElementById('btn_view_dashboard').classList.toggle('active', view === 'dashboard');
  document.getElementById('btn_view_kanban').classList.toggle('active', view === 'kanban');
  if (view === 'dashboard') {
    DASH.showAll = false;
    DASH.data = VIEW.slice();
    DASH.selectedSeminar = null;
    renderDashboard();
  }
  if (view === 'kanban') {
    renderKanban();
  }
}

// =============== Kanban ===============
const KANBAN_NO_STATUS = '__nostatus__';

function renderKanban() {
  const statuses = ENUM_STATUS.slice();
  // ארגון: בנות לפי placement_status
  const byStatus = {};
  statuses.forEach(s => byStatus[s] = []);
  byStatus[KANBAN_NO_STATUS] = [];
  VIEW.forEach(r => {
    const s = r.placement_status;
    if (s && byStatus[s]) byStatus[s].push(r);
    else byStatus[KANBAN_NO_STATUS].push(r);
  });

  const orderedCols = [KANBAN_NO_STATUS, ...statuses];
  const colLabels = { [KANBAN_NO_STATUS]: 'ללא סטטוס' };

  const board = document.getElementById('kanban_board');
  board.innerHTML = orderedCols.map(s => {
    const items = byStatus[s] || [];
    const label = colLabels[s] || s;
    return `
      <div class="kanban-col" data-status="${_esc(s)}">
        <h3><span>${_esc(label)}</span><span class="count">${items.length}</span></h3>
        <div class="cards">
          ${items.map(r => `
            <div class="kanban-card" draggable="true" data-gid="${r.id}">
              <div class="name">${_esc([r.family_name, r.first_name].filter(Boolean).join(' '))}</div>
              <div class="meta">${_esc(r.sector_bucket || '')} · ${_esc(r.source_school_name || '')}</div>
              ${r.placement_seminar ? `<div class="placement">📍 ${_esc(r.placement_seminar)}</div>` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }).join('');

  // עדכון מידע
  document.getElementById('kanban_info').textContent = `${VIEW.length} תלמידות מוצגות`;

  // Drag & drop
  let draggedNid = null;
  board.querySelectorAll('.kanban-card').forEach(card => {
    card.addEventListener('dragstart', (e) => {
      draggedNid = Number(card.dataset.gid);
      card.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    card.addEventListener('dragend', () => card.classList.remove('dragging'));
    // לחיצה — פתח מודל
    card.addEventListener('click', () => {
      const row = ROWS.find(r => r.id === Number(card.dataset.gid));
      if (row) openEditModal(row);
    });
  });
  board.querySelectorAll('.kanban-col').forEach(col => {
    col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('drag-over'); });
    col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
    col.addEventListener('drop', async (e) => {
      e.preventDefault();
      col.classList.remove('drag-over');
      if (!draggedNid) return;
      const newStatus = col.dataset.status === KANBAN_NO_STATUS ? null : col.dataset.status;
      const row = ROWS.find(r => r.id === draggedNid);
      const nid = draggedNid;
      draggedNid = null;
      if (!row) return;
      const oldStatus = row.placement_status || null;
      if (oldStatus === newStatus) return;
      // אישור
      const girlName = [row.family_name, row.first_name].filter(Boolean).join(' ');
      const fromLabel = oldStatus || 'ללא סטטוס';
      const toLabel = newStatus || 'ללא סטטוס';
      if (!confirm(`לשנות את הסטטוס של ${girlName}\n\nמ־"${fromLabel}" ל־"${toLabel}"?`)) {
        return;
      }
      try {
        await updateGirlPlacementStatus(row, newStatus);
        // push undo
        const girlId = row.id;
        pushUndo({
          description: `סטטוס של ${girlName}: "${fromLabel}" → "${toLabel}"`,
          undo: async () => {
            const fresh = ROWS.find(r => r.id === girlId);
            if (fresh) await updateGirlPlacementStatus(fresh, oldStatus);
          },
          redo: async () => {
            const fresh = ROWS.find(r => r.id === girlId);
            if (fresh) await updateGirlPlacementStatus(fresh, newStatus);
          },
        });
        toast('סטטוס עודכן ✓');
        await reloadData();
        renderKanban();
      } catch (err) {
        toast('שגיאה: ' + err.message, 'warn');
      }
    });
  });
}

async function updateGirlPlacementStatus(row, newStatus) {
  if (!canEditSeminarData()) throw new Error('אין לך הרשאה לערוך');
  const existing = row._plc && row._plc.id ? row._plc : null;
  if (existing) {
    const { error } = await sb.from('placements').update({ status: newStatus }).eq('id', existing.id);
    if (error) throw error;
    await auditLog('placements', existing.id, 'update', { status: existing.status }, { status: newStatus });
  } else {
    const { data, error } = await sb.from('placements').insert({
      girl_id: row.id, status: newStatus, season_id: CURRENT_SEASON_ID
    }).select().single();
    if (error) throw error;
    await auditLog('placements', data.id, 'insert', null, { girl_id: row.id, status: newStatus });
  }
}

// פתיחת מודל מ־Kanban — משתמש ב־openModal הקיים
function openEditModal(row) {
  if (typeof openModal === 'function') return openModal(row.id);
}

function renderDashboard() {
  renderKPIs();
  renderPlacementChart();
  renderDetailsPanel();
  // הודעת סינון + כפתור "הצג הכל"
  const info = document.getElementById('dash_filter_info');
  const btnShowAll = document.getElementById('btn_dash_show_all');
  const isFiltered = DASH.data.length !== ROWS.length;
  info.textContent = isFiltered
    ? `· מסונן: ${DASH.data.length} מתוך ${ROWS.length}`
    : `· ${ROWS.length} תלמידות`;
  if (btnShowAll) btnShowAll.style.display = isFiltered ? '' : 'none';
}

function dashShowAll() {
  DASH.showAll = true;
  DASH.data = ROWS.slice();
  DASH.selectedSeminar = null;
  renderDashboard();
}

// ספירת שיבוצים — הגדרה אחת לכל המסכים (דשבורד, סיכום ההיסטוריה).
// משובצת = יש סמינר בשיבוץ. סטטוס ממלאים רק כשיש משהו חריג, ולכן סמינר בלי סטטוס = משובצת רגילה.
function _placementCounts(rows) {
  const total = rows.length;
  const placed = rows.filter(r => r.placement_seminar && !['עדיין לא שובץ','מקדמת',''].includes(r.placement_seminar)).length;
  const committee = rows.filter(r => ['ועדת רבנים','לבירור'].includes(r.placement_status)).length;
  return { total, placed, pending: total - placed, committee };
}

function renderKPIs() {
  const rows = DASH.data;
  const { total, placed, pending, committee } = _placementCounts(rows);

  document.getElementById('kpi_row').innerHTML = `
    <div class="kpi-card">
      <span class="label">סה"כ תלמידות</span>
      <span class="value">${total.toLocaleString('he-IL')}</span>
    </div>
    <div class="kpi-card good">
      <span class="label">שובצו</span>
      <span class="value">${placed.toLocaleString('he-IL')} <span class="pct">${total ? Math.round(100 * placed / total) : 0}%</span></span>
    </div>
    <div class="kpi-card warn">
      <span class="label">ממתינות</span>
      <span class="value">${pending.toLocaleString('he-IL')} <span class="pct">${total ? Math.round(100 * pending / total) : 0}%</span></span>
    </div>
    <div class="kpi-card bad">
      <span class="label">ועדת רבנים / לבירור</span>
      <span class="value">${committee.toLocaleString('he-IL')}</span>
    </div>
  `;
}

// פלטת צבעים לגרפים
const DASH_COLORS = [
  '#0284c7', '#16a34a', '#d97706', '#dc2626', '#9333ea', '#0891b2',
  '#65a30d', '#c2410c', '#be185d', '#4f46e5', '#7c2d12', '#0369a1',
  '#059669', '#b45309', '#991b1b', '#6b21a8', '#155e75', '#3f6212',
  '#9a3412', '#9d174d', '#3730a3', '#44403c', '#075985', '#047857',
  '#92400e', '#7f1d1d', '#581c87', '#164e63', '#365314', '#7c2d12',
];
const SECTOR_COLORS = {
  'חסידי': '#9333ea',
  'ליטאי': '#0284c7',
  'ספרדי': '#d97706',
  'ירושלמי': '#16a34a',
  'ח. עצמאי': '#0891b2',
  'ח.עצמאי_משמרת_מאיר': '#0891b2',
  'חפץ חיים': '#be185d',
  'חפץ_חיים': '#be185d',
  'אחר': '#64748b',
};
function sectorColor(s) { return SECTOR_COLORS[s] || '#94a3b8'; }
const SECTOR_LETTERS = { 'חסידי': 'ח', 'ליטאי': 'ל', 'ספרדי': 'ס' };
const AFFIL_3 = ['חסידי', 'ליטאי', 'ספרדי'];
// מיפוי שמות לתצוגה נקיה (שלא נבלעים בתצוגה צרה)
const DISPLAY_NAMES = {
  'ח.עצמאי_משמרת_מאיר': 'ח. עצמאי',
  'חפץ_חיים': 'חפץ חיים',
};
function displayName(s) { return DISPLAY_NAMES[s] || s; }

// רישום הפלאגין של תוויות
if (window.ChartDataLabels) Chart.register(window.ChartDataLabels);

// פלאגין מותאם — מצייר קווים מהפלח לתווית
const calloutLinesPlugin = {
  id: 'calloutLines',
  afterDatasetDraw(chart, args) {
    if (chart.config.type !== 'doughnut' && chart.config.type !== 'pie') return;
    const { ctx } = chart;
    const dataset = chart.data.datasets[args.index];
    const meta = chart.getDatasetMeta(args.index);
    const total = dataset.data.reduce((a, b) => a + b, 0);
    if (!total) return;

    ctx.save();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;

    meta.data.forEach((arc, i) => {
      const value = dataset.data[i];
      if ((value / total) < 0.03) return;  // תואם לסף של התוויות
      const mid = (arc.startAngle + arc.endAngle) / 2;
      const outerR = arc.outerRadius;
      const cx = arc.x, cy = arc.y;
      const x1 = cx + Math.cos(mid) * outerR;
      const y1 = cy + Math.sin(mid) * outerR;
      const x2 = cx + Math.cos(mid) * (outerR + 8);
      const y2 = cy + Math.sin(mid) * (outerR + 8);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    });
    ctx.restore();
  },
};

function renderPlacementChart() {
  const canvas = document.getElementById('chart_placements');
  if (DASH.chart) { DASH.chart.destroy(); DASH.chart = null; }

  const placed = DASH.data.filter(r => r.placement_seminar && !['עדיין לא שובץ','מקדמת',''].includes(r.placement_seminar));
  const total = placed.length;

  if (!DASH.sectorBreakdown) {
    // ===== עוגה: שיבוצים לפי סמינר =====
    const grouped = {};
    placed.forEach(r => { grouped[r.placement_seminar] = (grouped[r.placement_seminar] || 0) + 1; });
    const entries = Object.entries(grouped).sort((a, b) => b[1] - a[1]);
    const labels = entries.map(e => e[0]);
    const counts = entries.map(e => e[1]);
    const colors = labels.map((_, i) => DASH_COLORS[i % DASH_COLORS.length]);

    const isMobile = window.innerWidth <= 500;

    DASH.chart = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{ data: counts, backgroundColor: colors, borderWidth: 2, borderColor: 'white' }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        layout: isMobile
          ? { padding: { top: 6, bottom: 6, left: 6, right: 6 } }
          : { padding: { top: 6, bottom: 45, left: 40, right: 40 } },
        plugins: {
          legend: {
            position: isMobile ? 'bottom' : 'left',
            labels: { font: { family: 'Heebo', size: isMobile ? 10 : 11 }, boxWidth: 10, padding: 4 },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.label}: ${ctx.parsed} (${Math.round(100 * ctx.parsed / total)}%)`,
            },
            bodyFont: { family: 'Heebo' }, titleFont: { family: 'Heebo' },
          },
          datalabels: {
            // במובייל — מסתיר תוויות חיצוניות לגמרי (יותר מדי חפיפות)
            display: isMobile
              ? false
              : (ctx) => (ctx.dataset.data[ctx.dataIndex] / total) >= 0.03,
            clip: false,
            anchor: 'end',
            align: 'end',
            offset: 10,
            color: '#1a3655',
            font: { family: 'Heebo', size: 10, weight: 600 },
            textAlign: 'center',
            formatter: (value, ctx) => `${ctx.chart.data.labels[ctx.dataIndex]}\n${value}`,
          },
        },
        onClick: (evt, els) => {
          if (els.length) {
            DASH.selectedSeminar = labels[els[0].index];
            renderDetailsPanel();
          }
        },
      },
      plugins: [calloutLinesPlugin],
    });
  } else {
    // ===== חלוקה למגזר — עמודות אופקיות מוערמות =====
    // כולל fallback "אחר" לסקטור ריק/אחר כדי לא להחמיץ סמינרים
    const AFFIL_CHART = ['חסידי', 'ליטאי', 'ספרדי', 'אחר'];
    const grouped = {};
    placed.forEach(r => {
      const sem = r.placement_seminar;
      const affil = AFFIL_3.includes(r.sector) ? r.sector : 'אחר';
      if (!grouped[sem]) grouped[sem] = {};
      grouped[sem][affil] = (grouped[sem][affil] || 0) + 1;
    });
    const seminarsSorted = Object.keys(grouped).sort((a, b) => {
      const sumA = Object.values(grouped[a]).reduce((x,y)=>x+y,0);
      const sumB = Object.values(grouped[b]).reduce((x,y)=>x+y,0);
      return sumB - sumA;
    });
    const datasets = AFFIL_CHART.map(aff => ({
      label: aff,
      backgroundColor: sectorColor(aff),
      data: seminarsSorted.map(sem => grouped[sem][aff] || 0),
    }));

    DASH.chart = new Chart(canvas, {
      type: 'bar',
      data: { labels: seminarsSorted, datasets },
      options: {
        responsive: true, maintainAspectRatio: false,
        indexAxis: 'y',
        interaction: { mode: 'index', axis: 'y' },  // ריחוף = כל השורה יחד
        scales: {
          x: { stacked: true, ticks: { font: { family: 'Heebo' } } },
          y: { stacked: true, ticks: { font: { family: 'Heebo', size: 11 }, autoSkip: false } },
        },
        plugins: {
          legend: { position: 'top', labels: { font: { family: 'Heebo' } } },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const total = ctx.chart.data.datasets.reduce((s, d) => s + (d.data[ctx.dataIndex] || 0), 0);
                const pct = total ? Math.round(100 * ctx.parsed.x / total) : 0;
                return `${ctx.dataset.label}: ${ctx.parsed.x} (${pct}%)`;
              },
            },
            bodyFont: { family: 'Heebo' }, titleFont: { family: 'Heebo' },
          },
          datalabels: {
            display: (ctx) => ctx.dataset.data[ctx.dataIndex] > 0,
            color: 'white',
            font: { family: 'Heebo', weight: 700, size: 11 },
            formatter: (value) => value || '',
          },
        },
        onClick: (evt, els) => {
          if (els.length) {
            DASH.selectedSeminar = seminarsSorted[els[0].index];
            renderDetailsPanel();
          }
        },
      },
    });
  }
}

// קליק על שורה בפאנל הדשבורד → חוזר לטבלה עם פילטר חדש (מחליף את כל הקיימים)
// סינון שנפתח מלחיצה על מספר בדשבורד — בדיוק אותה הגדרה שספרה את המספר
let DASH_DRILL = null;   // { label, pred }
const DASH_DRILL_LABELS = { registered: 'נרשמות', pref1: 'בחרו בהעדפה 1', positive: 'תשובה חיובי', placed: 'משובצות', muni: 'משיבוץ עיריה', sisters: 'אחיות באותו מוסד' };
function dashDrillDown(metric) {
  const selectedSem = DASH.selectedSeminar;
  const preds = _dashPreds(selectedSem);
  if (!preds[metric]) return;
  // מנקה את כל הפילטרים הקיימים — הסינון החדש מחליף הכל
  Object.values(FILTER_STATE).forEach(set => set.clear());
  Object.keys(COL_FILTERS).forEach(k => COL_FILTERS[k].clear());
  document.getElementById('q').value = '';
  DASH_DRILL = { label: DASH_DRILL_LABELS[metric] + (selectedSem ? ` · ${selectedSem}` : ''), pred: preds[metric] };
  document.querySelectorAll('.ms-wrap').forEach(w => w._updateBtn && w._updateBtn());
  switchView('table');
  renderHeader();
  applyFilters();
  toast('פילטר הוחל ✓');
}

function renderDetailsPanel() {
  const title = document.getElementById('details_title');
  const body = document.getElementById('details_body');
  const resetBtn = document.getElementById('btn_reset_details');

  const data = DASH.data;
  const sem = DASH.selectedSeminar;
  title.textContent = sem ? sem : 'סה"כ כל הסמינרים';
  resetBtn.style.display = sem ? '' : 'none';

  let metrics;
  if (!sem) {
    // סיכום כללי: כל הסמינרים יחד
    metrics = computeAggregateMetrics(data);
  } else {
    metrics = computeSeminarMetrics(data, sem);
  }

  // פורמט תצוגה
  const renderBars = (dict, total) => {
    const entries = Object.entries(dict).sort((a,b)=>b[1]-a[1]);
    if (!entries.length) return '<div style="font-size:12px; color:var(--muted);">אין נתונים</div>';
    return entries.map(([s, c]) => {
      const pct = total ? Math.round(100 * c / total) : 0;
      return `<div class="bar-row">
        <span class="b-label" style="color:${sectorColor(s)};" title="${_esc(s)}">${_esc(displayName(s))}</span>
        <span class="b-track"><span class="b-fill" style="width:${pct}%; background:${sectorColor(s)};"></span></span>
        <span class="b-val">${c} · ${pct}%</span>
      </div>`;
    }).join('');
  };

  body.innerHTML = `
    <div class="item clickable" data-print-key="stat_registered" onclick="dashDrillDown('registered')"><span>נרשמות</span><b>${metrics.registered.toLocaleString('he-IL')}</b></div>
    <div class="item clickable" data-print-key="stat_pref1" onclick="dashDrillDown('pref1')"><span>בחרו בהעדפה 1</span><b>${metrics.pref1.toLocaleString('he-IL')}</b></div>
    <div class="item clickable" data-print-key="stat_positive" onclick="dashDrillDown('positive')"><span>תשובה חיובי</span><b>${metrics.positive.toLocaleString('he-IL')}</b></div>
    <div class="item clickable" data-print-key="stat_placed" onclick="dashDrillDown('placed')"><span>משובצות</span><b>${metrics.placed.toLocaleString('he-IL')}</b></div>
    <div class="item clickable" data-print-key="stat_muni" onclick="dashDrillDown('muni')"><span>משיבוץ עיריה</span><b>${metrics.muni.toLocaleString('he-IL')}</b></div>
    <div class="item clickable" data-print-key="stat_sisters" onclick="dashDrillDown('sisters')"><span>אחיות באותו מוסד</span><b>${metrics.sisters.toLocaleString('he-IL')}</b></div>

    <div class="splits-row" data-print-key="splits_row">
      <div class="sector-split" data-print-key="split_sectors">
        <div class="title">חלוקה לקבוצות</div>
        ${renderBars(metrics.sectors, metrics.placed)}
      </div>
      <div class="sector-split" data-print-key="split_affiliations" style="background:#fdf4ff;">
        <div class="title" style="color:#7c2d92;">חלוקה למגזר</div>
        ${renderBars(metrics.affiliations, metrics.placed)}
      </div>
    </div>
  `;
}

// helper: קודי סמינר של בת — לפי כל ההעדפות + שיבוץ
function _girlSeminarNames(r) {
  return [r.pref_1, r.pref_2, r.advance_seminar, r.placement_seminar].filter(Boolean);
}
// מחזיר את הסט של שמות סמינרים שהוגדרו בפילטרים הקיימים (אם בכלל)
function _activeSeminarFilterNames() {
  const names = new Set([
    ...(FILTER_STATE.any_seminar || []),
    ...(FILTER_STATE.placement_seminar || []),
    ...((COL_FILTERS.placement_seminar || new Set())),
    ...((COL_FILTERS.pref_1 || new Set())),
    ...((COL_FILTERS.pref_2 || new Set())),
    ...((COL_FILTERS.advance_seminar || new Set())),
  ]);
  return names;
}
// בודק האם לבת יש אח/אחות באותו קוד מוסד של אחד מהסמינרים שלה
// — כשיש פילטר סמינרים: רק הסמינרים של הבת שגם בפילטר
function _hasSiblingInGirlSeminar(r) {
  const filtered = _activeSeminarFilterNames();
  let relevantNames = _girlSeminarNames(r);
  if (filtered.size) {
    relevantNames = relevantNames.filter(n => filtered.has(n));
  }
  if (!relevantNames.length) return false;
  const codes = new Set();
  relevantNames.forEach(name => {
    const sem = (DATA.seminars || []).find(s => s.name === name);
    if (sem && sem.institution_code) codes.add(sem.institution_code);
  });
  if (!codes.size) return false;
  return (r.siblings || []).some(s => s.institution_code && codes.has(s.institution_code));
}

// סיכום כללי: כל הסמינרים
// פרדיקטים משותפים: אותה הגדרה סופרת את המספר בדשבורד ומסננת את הטבלה כשלוחצים עליו
function _dashPreds(seminarName) {
  const semByName = {}, semNameById = {};
  (DATA.seminars || []).forEach(s => { semByName[s.name] = s; semNameById[s.id] = s.name; });
  const MUNI_EXCLUDE = new Set(['חיובי', 'תושב חוץ']);
  const isPlaced = r => !!r.placement_seminar && !['עדיין לא שובץ', 'מקדמת', ''].includes(r.placement_seminar);
  if (!seminarName) {
    return {
      registered: r => (r._regs || []).length > 0,
      pref1:      r => !!r.pref_1,
      positive:   r => (r._regs || []).some(x => x.response === 'חיובי'),
      placed:     isPlaced,
      muni:       r => !!r.placement_status && !MUNI_EXCLUDE.has(r.placement_status),
      sisters:    r => {
        if (!r.placement_seminar) return false;
        const sem = semByName[r.placement_seminar];
        if (!sem || !sem.institution_code) return false;
        return (r.siblings || []).some(x => x.institution_code === sem.institution_code);
      },
    };
  }
  const sem = semByName[seminarName];
  const semCode = sem ? sem.institution_code : null;
  const inSem = r => r.placement_seminar === seminarName;
  return {
    registered: r => (r._regs || []).some(x => semNameById[x.seminar_id] === seminarName),
    pref1:      r => r.pref_1 === seminarName,
    positive:   r => (r._regs || []).some(x => semNameById[x.seminar_id] === seminarName && x.response === 'חיובי'),
    placed:     inSem,
    muni:       r => inSem(r) && !!r.placement_status && !MUNI_EXCLUDE.has(r.placement_status),
    sisters:    r => !!semCode && inSem(r) && (r.siblings || []).some(x => x.institution_code === semCode),
  };
}

function _dashSplits(placedRows) {
  const sectors = {}, affiliations = {};
  placedRows.forEach(r => {
    const s = r.sector_bucket || 'לא הוגדר';
    sectors[s] = (sectors[s] || 0) + 1;
    const a = AFFIL_3.includes(r.sector) ? r.sector : 'אחר';
    affiliations[a] = (affiliations[a] || 0) + 1;
  });
  return { sectors, affiliations };
}

function computeAggregateMetrics(data) {
  const P = _dashPreds(null);
  const m = {};
  Object.keys(P).forEach(k => { m[k] = data.filter(P[k]).length; });
  return { ...m, ..._dashSplits(data.filter(P.placed)) };
}

// סיכום לסמינר ספציפי
function computeSeminarMetrics(data, seminarName) {
  const P = _dashPreds(seminarName);
  const m = {};
  Object.keys(P).forEach(k => { m[k] = data.filter(P[k]).length; });
  return { ...m, ..._dashSplits(data.filter(P.placed)) };
}

function openPrintOptions(btn) {
  // דשבורד — מסך בחירת רכיבים להדפסה
  if (document.body.classList.contains('view-dashboard')) {
    openDashboardPrintOptions(btn);
    return;
  }
  const existing = document.getElementById('print_options_pop');
  if (existing) { existing.remove(); return; }

  const pop = document.createElement('div');
  pop.id = 'print_options_pop';
  pop.className = 'popover open';
  pop.style.position = 'fixed';
  pop.style.minWidth = '240px';
  pop.innerHTML = `
    <button class="col-picker-close" title="סגור">×</button>
    <div style="font-weight:700; color:var(--deep); margin-bottom:10px; font-size:14px; padding-right:28px;">איך להדפיס?</div>
    <button class="apply-big" data-mode="visible" style="margin-top:0; margin-bottom:8px;">🖨 הדפס עמודות בתצוגה</button>
    <button class="apply-big" data-mode="all" style="margin-top:0; margin-bottom:8px; background:var(--deep) !important;">🖨 הדפס את כל העמודות</button>
    <button class="apply-big" data-mode="choose" style="margin-top:0; background:#d97706 !important;">✎ בחר עמודות להדפסה</button>
  `;
  document.body.appendChild(pop);
  clampPopoverToViewport(pop, btn);

  pop.querySelector('.col-picker-close').onclick = () => pop.remove();
  pop.querySelectorAll('[data-mode]').forEach(b => {
    b.onclick = () => {
      const mode = b.dataset.mode;
      pop.remove();
      doPrint(mode);
    };
  });
}

// ============================================================
// הדפסת דשבורד עם בחירת רכיבים
// ============================================================
const DASH_PRINT_DEFAULTS = {
  chart: true,
  stat_registered: true,
  stat_pref1: true,
  stat_positive: true,
  stat_placed: true,
  stat_muni: true,
  stat_sisters: true,
  split_sectors: true,
  split_affiliations: true,
};

function getDashPrintSelection() {
  try {
    const saved = JSON.parse(localStorage.getItem('dash_print_selection') || 'null');
    if (saved && typeof saved === 'object') return { ...DASH_PRINT_DEFAULTS, ...saved };
  } catch {}
  return { ...DASH_PRINT_DEFAULTS };
}

function saveDashPrintSelection(sel) {
  localStorage.setItem('dash_print_selection', JSON.stringify(sel));
}

function openDashboardPrintOptions(btn) {
  const existing = document.getElementById('dash_print_pop');
  if (existing) { existing.remove(); document.getElementById('dash_print_scrim')?.remove(); return; }

  const pop = document.createElement('div');
  pop.id = 'dash_print_pop';
  pop.className = 'popover open';
  pop.style.cssText = 'position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); min-width:340px; max-height:85vh; overflow-y:auto; z-index:1500;';
  pop.innerHTML = `
    <button class="col-picker-close" title="סגור">×</button>
    <div style="font-weight:700; color:var(--deep); margin-bottom:10px; font-size:14px; padding-right:28px;">הדפסת דשבורד</div>
    <button class="apply-big" data-mode="all" style="margin-top:0; margin-bottom:8px;">🖨 הדפס הכל</button>
    <div style="font-size:12px; color:var(--muted); margin:10px 0 6px; border-top:1px dashed #cbd5e1; padding-top:10px;">או — בחר נתונים להדפסה:</div>

    <div style="margin-top:10px;">
      <label style="display:flex; align-items:center; gap:8px; padding:8px 10px; background:#f0f9ff; border-radius:6px; font-weight:700; color:var(--deep); cursor:pointer;">
        <input type="checkbox" data-key="chart"> 📊 גרף ראשי <span id="chart_label_hint" style="font-size:11px; color:var(--muted); font-weight:500;"></span>
      </label>
    </div>

    <div style="margin-top:10px;">
      <label style="display:flex; align-items:center; gap:8px; padding:8px 10px; background:#f0f9ff; border-radius:6px; font-weight:700; color:var(--deep); cursor:pointer;">
        <input type="checkbox" class="grp-toggle" data-grp="stats"> 📈 סטטיסטיקות
      </label>
      <div class="grp-children" data-grp-of="stats" style="margin:4px 14px 8px 0;">
        <label class="cb-row"><input type="checkbox" data-key="stat_registered"> נרשמות</label>
        <label class="cb-row"><input type="checkbox" data-key="stat_pref1"> בחרו בהעדפה 1</label>
        <label class="cb-row"><input type="checkbox" data-key="stat_positive"> תשובה חיובי</label>
        <label class="cb-row"><input type="checkbox" data-key="stat_placed"> משובצות</label>
        <label class="cb-row"><input type="checkbox" data-key="stat_muni"> משיבוץ עיריה</label>
        <label class="cb-row"><input type="checkbox" data-key="stat_sisters"> אחיות באותו מוסד</label>
      </div>
    </div>

    <div style="margin-top:10px;">
      <label style="display:flex; align-items:center; gap:8px; padding:8px 10px; background:#fdf4ff; border-radius:6px; font-weight:700; color:#7c2d92; cursor:pointer;">
        <input type="checkbox" class="grp-toggle" data-grp="splits"> 🥧 חלוקה
      </label>
      <div class="grp-children" data-grp-of="splits" style="margin:4px 14px 8px 0;">
        <label class="cb-row"><input type="checkbox" data-key="split_sectors"> חלוקה לקבוצות</label>
        <label class="cb-row"><input type="checkbox" data-key="split_affiliations"> חלוקה למגזר</label>
      </div>
    </div>

    <button class="apply-big" data-mode="custom" style="margin-top:14px; background:var(--deep) !important;">🖨 הדפס בחירה</button>
  `;

  const scrim = document.createElement('div');
  scrim.id = 'dash_print_scrim';
  scrim.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.3); z-index:1499;';
  scrim.onclick = () => { pop.remove(); scrim.remove(); };
  document.body.appendChild(scrim);
  document.body.appendChild(pop);

  // עדכון "תיוג קטן" של הגרף הראשי (עוגה / מגזר)
  const chartHint = pop.querySelector('#chart_label_hint');
  if (chartHint) chartHint.textContent = DASH.sectorBreakdown ? '— חלוקה למגזר' : '— עוגת שיבוצים';

  // טעינת בחירה אחרונה
  const saved = getDashPrintSelection();
  pop.querySelectorAll('input[type=checkbox][data-key]').forEach(cb => {
    cb.checked = !!saved[cb.dataset.key];
  });
  // עדכון מצב ה־group toggles (רק stats/splits — chart הוא עצמאי)
  const updateGroupToggle = (grp) => {
    const toggle = pop.querySelector(`.grp-toggle[data-grp="${grp}"]`);
    if (!toggle) return;
    const children = pop.querySelectorAll(`.grp-children[data-grp-of="${grp}"] input[type=checkbox]`);
    const checked = [...children].filter(c => c.checked).length;
    toggle.checked = checked === children.length;
    toggle.indeterminate = checked > 0 && checked < children.length;
  };
  ['stats', 'splits'].forEach(updateGroupToggle);

  pop.querySelectorAll('.grp-toggle').forEach(toggle => {
    toggle.addEventListener('change', () => {
      const grp = toggle.dataset.grp;
      pop.querySelectorAll(`.grp-children[data-grp-of="${grp}"] input[type=checkbox]`).forEach(cb => cb.checked = toggle.checked);
    });
  });
  pop.querySelectorAll('.grp-children input[type=checkbox]').forEach(cb => {
    cb.addEventListener('change', () => {
      const grp = cb.closest('.grp-children').dataset.grpOf;
      updateGroupToggle(grp);
    });
  });

  pop.querySelector('.col-picker-close').onclick = () => { pop.remove(); scrim.remove(); };

  pop.querySelector('[data-mode="all"]').onclick = () => {
    pop.remove(); scrim.remove();
    doDashboardPrint(null);  // null = הכל
  };
  pop.querySelector('[data-mode="custom"]').onclick = () => {
    const sel = {};
    pop.querySelectorAll('input[type=checkbox][data-key]').forEach(cb => {
      sel[cb.dataset.key] = cb.checked;
    });
    saveDashPrintSelection(sel);
    pop.remove(); scrim.remove();
    doDashboardPrint(sel);
  };
}

function doDashboardPrint(selection) {
  const dashSection = document.getElementById('dashboard_section');
  if (!dashSection) return;
  const elements = dashSection.querySelectorAll('[data-print-key]');
  const originalDisplay = new Map();
  const detailsPanel = dashSection.querySelector('.details-panel');
  let detailsPanelOriginalDisplay = '';

  if (selection) {
    // הסתרת/הצגה לפי הבחירה
    elements.forEach(el => {
      originalDisplay.set(el, el.style.display);
      const key = el.dataset.printKey;
      if (key === 'splits_row') {
        const anyChild = selection.split_sectors || selection.split_affiliations;
        el.style.display = anyChild ? '' : 'none';
      } else if (selection[key] === false) {
        el.style.display = 'none';
      } else {
        el.style.display = '';
      }
    });

    // אם כל הסטטיסטיקות והחלוקות מוסתרות — מסתיר את כל פאנל הפרטים
    const anyStat = ['stat_registered','stat_pref1','stat_positive','stat_placed','stat_muni','stat_sisters']
      .some(k => selection[k]);
    const anySplit = selection.split_sectors || selection.split_affiliations;
    const detailsAnyContent = anyStat || anySplit;
    if (detailsPanel) {
      detailsPanelOriginalDisplay = detailsPanel.style.display;
      detailsPanel.style.display = detailsAnyContent ? '' : 'none';
    }

    // CSS layout classes — אם רק עוגה או רק פאנל, נותנים רוחב מלא
    const onlyChart = selection.chart && !detailsAnyContent;
    const noChart = !selection.chart && detailsAnyContent;
    document.body.classList.toggle('print-only-chart', onlyChart);
    document.body.classList.toggle('print-no-chart', noChart);
  }

  setTimeout(() => {
    window.print();
    if (selection) {
      elements.forEach(el => {
        const v = originalDisplay.get(el);
        el.style.display = v == null ? '' : v;
      });
      if (detailsPanel) detailsPanel.style.display = detailsPanelOriginalDisplay;
      document.body.classList.remove('print-only-chart', 'print-no-chart');
    }
  }, 200);
}

function buildPrintTitle() {
  const seminars = [...new Set(VIEW.map(r => r.placement_seminar).filter(Boolean))]
    .sort((a, b) => HE_CMP(a, b));
  const statuses = [...new Set(VIEW.map(r => r.placement_status).filter(Boolean))]
    .sort((a, b) => HE_CMP(a, b));
  const x = seminars.length ? seminars.join(', ') : '—';
  const y = statuses.length ? statuses.join(', ') : '—';
  const cell = document.getElementById('print_title_cell');
  if (cell) cell.textContent = `דוח שיבוץ (${x}) · סטטוס (${y})`;
}

function doPrint(mode) {
  const saved = COLS.map(c => c.visible);

  const run = () => {
    renderHeader();
    applyFilters();
    buildPrintTitle();
    setTimeout(() => {
      window.print();
      // החזרת המצב הקודם
      COLS.forEach((c, i) => c.visible = saved[i]);
      renderHeader();
      applyFilters();
    }, 100);
  };

  if (mode === 'all') {
    COLS.forEach(c => c.visible = true);
    run();
  } else if (mode === 'visible') {
    run();
  } else if (mode === 'choose') {
    openChoosePrintColumns(saved);
  }
}

function openChoosePrintColumns(savedVisibility) {
  const existing = document.getElementById('choose_print_pop');
  if (existing) existing.remove();

  // טען את בחירת ההדפסה האחרונה (אם קיימת)
  let lastPrintSelection;
  try { lastPrintSelection = JSON.parse(localStorage.getItem('print_col_selection') || 'null'); }
  catch { lastPrintSelection = null; }

  const isChecked = (key) => {
    if (lastPrintSelection && Array.isArray(lastPrintSelection)) {
      return lastPrintSelection.includes(key);
    }
    // ברירת מחדל: העמודות המוצגות כרגע
    return COLS.find(c => c.key === key)?.visible;
  };

  const pop = document.createElement('div');
  pop.id = 'choose_print_pop';
  pop.className = 'popover open';
  pop.style.position = 'fixed';
  pop.style.top = '50%';
  pop.style.left = '50%';
  pop.style.transform = 'translate(-50%, -50%)';
  pop.style.minWidth = '320px';
  pop.style.maxHeight = '80vh';
  pop.style.zIndex = '500';

  const groups = [...new Set(COLS.map(c => c.group))];
  pop.innerHTML = `
    <button class="col-picker-close" title="סגור">×</button>
    <div style="font-weight:700; color:var(--deep); margin-bottom:10px; font-size:14px; padding-right:28px;">בחר עמודות להדפסה</div>
    <div style="font-size:11px; color:var(--muted); margin-bottom:8px;">הבחירה תישמר כברירת מחדל לפעם הבאה</div>
    <div class="actions" style="margin-bottom:10px;">
      <button type="button" data-act="all">בחר הכל</button>
      <button type="button" data-act="none">נקה</button>
    </div>
    <div class="opts" style="max-height:50vh; overflow-y:auto;">
      ${groups.map(g => `
        <div class="group">${g}</div>
        ${COLS.filter(c => c.group === g).map((c) => {
          const idx = COLS.indexOf(c);
          return `<label><input type="checkbox" class="print-col" data-idx="${idx}" data-key="${c.key}" ${isChecked(c.key) ? 'checked' : ''}>${c.label}</label>`;
        }).join('')}
      `).join('')}
    </div>
    <button class="apply-big" data-act="print" style="margin-top:10px;">🖨 הדפס</button>
  `;

  // עם background scrim
  const scrim = document.createElement('div');
  scrim.id = 'choose_print_scrim';
  scrim.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.3); z-index:499;';
  scrim.onclick = () => { pop.remove(); scrim.remove(); };
  document.body.appendChild(scrim);
  document.body.appendChild(pop);

  pop.querySelector('.col-picker-close').onclick = () => { pop.remove(); scrim.remove(); };
  pop.querySelector('[data-act="all"]').onclick = () => {
    pop.querySelectorAll('.print-col').forEach(cb => cb.checked = true);
  };
  pop.querySelector('[data-act="none"]').onclick = () => {
    pop.querySelectorAll('.print-col').forEach(cb => cb.checked = false);
  };
  pop.querySelector('[data-act="print"]').onclick = () => {
    // החל את הבחירה על COLS + שמור ב־localStorage לפעם הבאה
    const chosenKeys = [];
    pop.querySelectorAll('.print-col').forEach(cb => {
      const idx = parseInt(cb.dataset.idx);
      COLS[idx].visible = cb.checked;
      if (cb.checked) chosenKeys.push(cb.dataset.key);
    });
    localStorage.setItem('print_col_selection', JSON.stringify(chosenKeys));
    pop.remove(); scrim.remove();
    renderHeader();
    applyFilters();
    buildPrintTitle();
    setTimeout(() => {
      window.print();
      // שחזור
      COLS.forEach((c, i) => c.visible = savedVisibility[i]);
      renderHeader();
      applyFilters();
    }, 100);
  };
}

