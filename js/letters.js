// ============================================================
// הוספת תבנית חדשה — popup ייעודי (slug + שם + סוג נמען)
// ============================================================
function _addTemplatePopup() {
  document.getElementById('add_tpl_scrim')?.remove();
  const scrim = document.createElement('div');
  scrim.id = 'add_tpl_scrim';
  scrim.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.5); z-index:2500; display:flex; align-items:center; justify-content:center; padding:20px;';
  scrim.onclick = (e) => { if (e.target === scrim) scrim.remove(); };

  const pop = document.createElement('div');
  pop.style.cssText = 'background:white; border-radius:12px; padding:18px 22px; box-shadow:0 16px 40px rgba(0,0,0,0.25); max-width:480px; width:100%;';
  pop.innerHTML = `
    <div style="font-weight:700; color:var(--deep); font-size:17px; margin-bottom:14px;">+ תבנית מכתב חדשה</div>
    <label style="display:block; font-size:13px; font-weight:600; margin-bottom:4px; color:var(--deep);">שם תצוגה *</label>
    <input id="tpl_name" type="text" placeholder="לדוגמה: מכתב תזכורת לסמינרים" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:6px; margin-bottom:12px; font-family:inherit;">

    <label style="display:block; font-size:13px; font-weight:600; margin-bottom:4px; color:var(--deep);">סוג נמען *</label>
    <select id="tpl_kind" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:6px; margin-bottom:12px; font-family:inherit;">
      <option value="parents">להורים — בת אחת = מייל אחד</option>
      <option value="seminar">לסמינר — סמינר אחד = מייל אחד עם טבלת בנות</option>
      <option value="source_school">למוסד יסודי — מוסד אחד = מייל אחד עם טבלת בנות</option>
    </select>

    <label style="display:block; font-size:13px; font-weight:600; margin-bottom:4px; color:var(--deep);">מזהה (slug, באנגלית, רק אותיות + קו תחתון)</label>
    <input id="tpl_slug" type="text" placeholder="auto" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:6px; margin-bottom:12px; font-family:'Courier New', monospace; direction:ltr; text-align:left;">

    <label style="display:block; font-size:13px; font-weight:600; margin-bottom:4px; color:var(--deep);">הסבר (אופציונלי)</label>
    <textarea id="tpl_desc" rows="2" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:6px; margin-bottom:12px; font-family:inherit; resize:vertical;"></textarea>

    <div style="display:flex; gap:8px;">
      <button class="apply-big" id="tpl_save" style="flex:1;">צור</button>
      <button class="cancel-btn" onclick="document.getElementById('add_tpl_scrim').remove();">ביטול</button>
    </div>
    <div style="margin-top:10px; padding:8px 10px; background:#f0f9ff; border-radius:6px; font-size:12px; color:var(--deep);">
      💡 אחרי היצירה, יש להעלות את קובץ ה־.docx של התבנית (לחיצה על 📤 בשורה).
    </div>
  `;
  scrim.appendChild(pop);
  document.body.appendChild(scrim);

  // auto-generate slug from name as user types
  const nameInp = document.getElementById('tpl_name');
  const slugInp = document.getElementById('tpl_slug');
  let slugTouched = false;
  slugInp.oninput = () => { slugTouched = true; };
  nameInp.oninput = () => {
    if (!slugTouched) {
      // ניסיון להפיק slug מהשם — להוריד ניקוד, להמיר רווחים ל־_, להשאיר עברית/אנגלית
      const auto = nameInp.value
        .trim()
        .toLowerCase()
        .replace(/[ְ-ׇ]/g, '')  // ניקוד
        .replace(/\s+/g, '_')
        .replace(/[^\w֐-׿]/g, '')
        .substring(0, 32);
      slugInp.value = auto;
    }
  };

  document.getElementById('tpl_save').onclick = async () => {
    const name = nameInp.value.trim();
    const slug = (slugInp.value || '').trim().toLowerCase();
    const kind = document.getElementById('tpl_kind').value;
    const desc = document.getElementById('tpl_desc').value.trim();
    if (!name) { toast('שם חובה', 'warn'); return; }
    if (!slug || !/^[a-z0-9_֐-׿]+$/.test(slug)) { toast('מזהה חייב להכיל רק אותיות, ספרות וקו תחתון', 'warn'); return; }

    const { data: nextOrderRow } = await sb.from('form_templates').select('sort_order').order('sort_order', { ascending: false }).limit(1);
    const nextOrder = nextOrderRow && nextOrderRow[0] ? (nextOrderRow[0].sort_order || 0) + 10 : 10;

    const { error } = await sb.from('form_templates').insert({
      slug, name, description: desc || null, recipient_kind: kind, sort_order: nextOrder,
    });
    if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
    toast('נוספה ✓');
    scrim.remove();
    await renderManageLists();
  };
}

// ============================================================
// העלאה/הורדה של קבצי תבנית (form_templates → Supabase Storage)
// ============================================================
async function uploadTemplateFile(templateId) {
  const { data: template, error } = await sb.from('form_templates').select('*').eq('id', templateId).single();
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }

  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  inp.onchange = async () => {
    const file = inp.files[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.docx')) {
      toast('יש להעלות קובץ .docx בלבד', 'warn');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast('קובץ גדול מדי (מקסימום 5MB)', 'warn');
      return;
    }
    toast('מעלה...', 'info');

    // נתיב ב־Storage: templates/<slug>.docx (דריסה בעדכון)
    const path = `${template.slug}.docx`;
    const { error: upErr } = await sb.storage.from('form_templates').upload(path, file, {
      upsert: true,
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    if (upErr) { toast('שגיאה בהעלאה: ' + upErr.message, 'warn'); return; }

    const { error: updErr } = await sb.from('form_templates').update({
      file_path: path,
      file_name: file.name,
      file_size: file.size,
      updated_at: new Date().toISOString(),
    }).eq('id', templateId);
    if (updErr) { toast('שגיאה בעדכון רשומה: ' + updErr.message, 'warn'); return; }

    toast(`הועלה: ${file.name} ✓`);
    await renderManageLists();
  };
  inp.click();
}

async function downloadTemplateFile(templateId) {
  const { data: template, error } = await sb.from('form_templates').select('*').eq('id', templateId).single();
  if (error || !template.file_path) { toast('לא הועלה קובץ', 'warn'); return; }

  const { data, error: dlErr } = await sb.storage.from('form_templates').download(template.file_path);
  if (dlErr) { toast('שגיאה בהורדה: ' + dlErr.message, 'warn'); return; }

  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = template.file_name || `${template.slug}.docx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('הורד ✓');
}

// ============================================================
// עורך טקסטי תבניות — UI לעריכת ה־sections של form_templates
// ============================================================

// תיאור ידידותי לכל קטע (למוצג בעורך)
const TEMPLATE_SECTION_LABELS = {
  parents: {
    greeting:         { label: 'פתיחה (לכבוד)',          short: true },
    addressee:        { label: 'שורת הנמען (שם התלמידה)' },
    email_line:       { label: 'שורת מייל ההורים' },
    shalom:           { label: 'ברכת פתיחה',              short: true },
    subject:          { label: 'הנדון (ממורכז, מודגש)' },
    body:             { label: 'גוף המכתב', textarea: true },
    rabanim_note:     { label: 'הערת ועדת רבנים' },
    registration_note:{ label: 'הערת רישום וקבלה' },
    blessing:         { label: 'ברכה (איחולי הצלחה)',     short: true },
    clarification:    { label: 'הבהרה (אופציונלי — ריק = מדלגים)', textarea: true },
    signature_open:   { label: 'פתיחת חתימה (בברכה)',     short: true },
    signer_name:      { label: 'שם החותם',                short: true },
    signer_role:      { label: 'תפקיד החותם',             short: true },
    signer_dept:      { label: 'שיוך החותם',              short: true },
    copies_label:     { label: 'כותרת העתקים',            short: true },
    copies_line1:     { label: 'העתקים — שורה 1' },
    copies_line2:     { label: 'העתקים — שורה 2' },
    copies_line3:     { label: 'העתקים — שורה 3' },
    copies_line4:     { label: 'העתקים — שורה 4' },
    copies_line5:     { label: 'העתקים — שורה 5',         short: true },
    footer_appeal:    { label: 'הערה תחתונה (ערעור) — אנטר ירד שורה', textarea: true },
  },
  seminar_initial: {
    greeting:         { label: 'פתיחה (לכבוד)',          short: true },
    contact_name:     { label: 'שורת איש קשר',           short: true },
    contact_role:     { label: 'שורת תפקיד הסמינר' },
    shalom:           { label: 'ברכת פתיחה',              short: true },
    subject:          { label: 'הנדון (ממורכז, מודגש)' },
    para1:            { label: 'פסקה 1 (סמכות ואחריות)', textarea: true },
    para2:            { label: 'פסקה 2 (שלב החלטות)', textarea: true },
    para3:            { label: 'פסקה 3 (החלטת ועדת רבנים)', textarea: true },
    parents_note:     { label: 'הודעת הורים', textarea: true },
    attachment_note:  { label: 'רצ"ב רשימה',              short: true },
    appeal_note:      { label: 'הוראות השגה (לאגף החינוך)', textarea: true },
    meshrad_chinuch:  { label: 'הוראות ערעור (משרד החינוך)', textarea: true },
    signature_open:   { label: 'פתיחת חתימה',             short: true },
    signer_name:      { label: 'שם החותם',                short: true },
    signer_role:      { label: 'תפקיד החותם',             short: true },
    copies_label:     { label: 'כותרת העתקים',            short: true },
    copies_line1:     { label: 'העתקים — שורה 1' },
    copies_line2:     { label: 'העתקים — שורה 2' },
    copies_line3:     { label: 'העתקים — שורה 3' },
    copies_line4:     { label: 'העתקים — שורה 4' },
    copies_line5:     { label: 'העתקים — שורה 5',         short: true },
    table_title:      { label: 'כותרת רשימת התלמידות' },
  },
  seminar_final: {
    greeting:         { label: 'פתיחה (לכבוד)',          short: true },
    contact_name:     { label: 'שורת איש קשר',           short: true },
    contact_role:     { label: 'שורת תפקיד הסמינר' },
    shalom:           { label: 'ברכת פתיחה',              short: true },
    subject:          { label: 'הנדון (ממורכז, מודגש)' },
    para1:            { label: 'פסקה 1 (פתיחת הערעור)', textarea: true },
    para2:            { label: 'פסקה 2 (להזכירכם)', textarea: true },
    parents_note:     { label: 'הודעת הורים', textarea: true },
    attachment_note:  { label: 'רצ"ב רשימה',              short: true },
    appeal_note:      { label: 'הוראות ערעור (משרד החינוך)', textarea: true },
    signature_open:   { label: 'פתיחת חתימה',             short: true },
    signer_name:      { label: 'שם החותם',                short: true },
    signer_role:      { label: 'תפקיד החותם',             short: true },
    copies_label:     { label: 'כותרת העתקים',            short: true },
    copies_line1:     { label: 'העתקים — שורה 1' },
    copies_line2:     { label: 'העתקים — שורה 2' },
    copies_line3:     { label: 'העתקים — שורה 3' },
    copies_line4:     { label: 'העתקים — שורה 4' },
    copies_line5:     { label: 'העתקים — שורה 5',         short: true },
    table_title:      { label: 'כותרת רשימת התלמידות' },
  },
};
// 'parents_no_inquiry' — אותה תבנית פיזית כמו parents (תוכן שונה ב-DB).
TEMPLATE_SECTION_LABELS.parents_no_inquiry = TEMPLATE_SECTION_LABELS.parents;
// 'source_school' — מכתב למוסד יסודי (מקביל ל-seminar_final).
TEMPLATE_SECTION_LABELS.source_school = {
  greeting:         { label: 'פתיחה (לכבוד)',          short: true },
  contact_name:     { label: 'שורת שם המנהלת',         short: true },
  contact_role:     { label: 'שורת המוסד (הנהלת ...)' },
  shalom:           { label: 'ברכת פתיחה',              short: true },
  subject:          { label: 'הנדון (ממורכז, מודגש)' },
  para1:            { label: 'פסקה 1', textarea: true },
  para2:            { label: 'פסקה 2', textarea: true },
  attachment_note:  { label: 'רצ"ב רשימה',              short: true },
  signature_open:   { label: 'פתיחת חתימה',             short: true },
  signer_name:      { label: 'חותם 1',                  short: true },
  signer_role:      { label: 'חותם 2',                  short: true },
  copies_label:     { label: 'כותרת העתקים',            short: true },
  copies_line1:     { label: 'העתקים — שורה 1' },
  copies_line2:     { label: 'העתקים — שורה 2' },
  copies_line3:     { label: 'העתקים — שורה 3' },
  copies_line4:     { label: 'העתקים — שורה 4' },
  copies_line5:     { label: 'העתקים — שורה 5',         short: true },
  table_title:      { label: 'כותרת רשימת הבוגרות' },
};

// משתנים זמינים לכל סוג תבנית (להצגה למשתמש)
const TEMPLATE_PLACEHOLDERS = {
  parents: [
    { tag: '{{girl_full_name}}', desc: 'שם התלמידה (פרטי + משפחה)' },
    { tag: '{{parent_email}}',   desc: 'מייל ההורים' },
    { tag: '{{seminar_full}}',   desc: 'שם הסמינר + סמל בסוגריים' },
    { tag: '{{seminar_name}}',   desc: 'שם הסמינר בלבד' },
    { tag: '{{school_year}}',    desc: 'שנת לימודים (תשפ"ז)' },
  ],
  seminar_initial: [
    { tag: '{{contact_full}}',   desc: 'איש קשר (תואר + שם)' },
    { tag: '{{seminar_name}}',   desc: 'שם הסמינר' },
    { tag: '{{school_year}}',    desc: 'שנת לימודים' },
  ],
  seminar_final: [
    { tag: '{{contact_full}}',   desc: 'איש קשר (תואר + שם)' },
    { tag: '{{seminar_name}}',   desc: 'שם הסמינר' },
    { tag: '{{school_year}}',    desc: 'שנת לימודים' },
  ],
};
TEMPLATE_PLACEHOLDERS.parents_no_inquiry = TEMPLATE_PLACEHOLDERS.parents;
TEMPLATE_PLACEHOLDERS.source_school = [
  { tag: '{{contact_full}}',     desc: 'שם המנהלת (תואר + שם)' },
  { tag: '{{institution_name}}', desc: 'שם המוסד (שם שימושי)' },
  { tag: '{{school_year}}',      desc: 'שנת לימודים' },
];

// תוכן ברירת מחדל לכל תבנית — לשחזור באמצעות כפתור "↻ אפס לברירת מחדל".
// חייב להישאר מסונכרן עם migrate_14_template_content.py + תיקונים בהמשך.
const TEMPLATE_DEFAULT_CONTENT = {
  parents: { sections: {
    greeting:          'לכבוד',
    addressee:         'הורי התלמידה {{girl_full_name}}',
    email_line:        'בדוא"ל {{parent_email}}',
    shalom:            'שלום וברכה,',
    subject:           'הנדון: מענה לפנייתכם לשיבוץ בתכם לשנה"ל {{school_year}}',
    body:              'במענה לפנייתכם אודות בקשת שיבוץ לתיכון עבור בתכם תחי\' לשנת הלימודים {{school_year}} לאחר עיון בפנייתכם ובחינת ההיבטים, ובהתבסס על כלל השיקולים הנ"ל, הוחלט כי בתכם תשובץ בסמינר: {{seminar_full}}.',
    rabanim_note:      'החלטה זו הינה על דעת וועדת הרבנים העירונית.',
    registration_note: 'הקבלה לסמינר מותנית ברישום לסמינר ועמידה בכללי הקבלה.',
    blessing:          'באיחולי הצלחה ורוב נחת',
    clarification:     '',
    signature_open:    'בברכה,',
    signer_name:       'יהודה קורנבליט',
    signer_role:       'מנהל אגף החינוך',
    signer_dept:       'עיריית ביתר עילית',
    copies_label:      'העתקים:',
    copies_line1:      '',
    copies_line2:      '',
    copies_line3:      '',
    copies_line4:      '',
    copies_line5:      '',
    footer_appeal:     'על פי חוק ניתן לערער למנהל המחוז במשרד החינוך',
  } },
  seminar_initial: { sections: {
    greeting:         'לכבוד',
    contact_name:     '{{contact_full}}',
    contact_role:     'מנהלת סמינר "{{seminar_name}}"',
    shalom:           'שלום רב,',
    subject:          'הנדון: שיבוץ תלמידות במוסדכם לשנה"ל {{school_year}}',
    para1:            'שיבוץ תלמידים בבתי ספר הינו בתחום סמכותה ואחריותה של הרשות המקומית. (הוראות כלליות סע\' 7א\')',
    para2:            'כהמשך לתהליך הרישום ועפ"י נוהל משה"ח כפי שמופיע בהנחיות, אנו בשלב של החלטות שיבוץ סופיות ומלאות למוסדות החינוך.',
    para3:            'לאחר דין ודברים שהתנהל בוועדת הרבנים העירונית ולאחר עבודת צוות מעמיקה ע"פ הנחיות משרד החינוך וגורמי נוספים ברשות, הוחלט שבבית ספרכם תשובצנה תלמידות בנוסף לאלו שכבר משובצות אצלכם.',
    parents_note:     'הודעה להורים תשלח בהמשך ועם פנייתם אליכם הנכם מתבקשים להסדיר עמם את תהליכי הרישום והקבלה.',
    attachment_note:  'רצ"ב רשימת התלמידות.',
    appeal_note:      'השגה על השיבוץ ניתן להגיש התייחסות עניינית בכתב לכתובת דוא"ל seminar@5888111.co.il עד 3 ימי עבודה מיום קבלת מכתב שיבוץ זה. מכתבכם יוצג בוועדת הרבנים.',
    meshrad_chinuch:  'כאמור בהנחיות ניתן לערער לועדת הערר במחוז בדוא"ל vaadat_arar@education.gov.il.',
    signature_open:   'בברכה,',
    signer_name:      'יהודה קורנבליט',
    signer_role:      'מנהל אגף החינוך',
    copies_label:     'העתקים:',
    copies_line1:     '',
    copies_line2:     'הרב דוד זלץ סגן ומ"מ ראש העיר ומחזיק תיק חינוך',
    copies_line3:     'גב\' איריס הורביץ, מפקחת כוללת על יסודי בנות, משרד החינוך',
    copies_line4:     'גב\' רחל סולימן, מפקחת מתאמת וכוללת, משרד החינוך',
    copies_line5:     'וועדת ערר - מחוז חרדי',
    table_title:      'רשימת תלמידות לשיבוץ — {{seminar_name}}',
  } },
  seminar_final: { sections: {
    greeting:         'לכבוד',
    contact_name:     '{{contact_full}}',
    contact_role:     'הנהלת סמינר {{seminar_name}}',
    shalom:           'שלום רב,',
    subject:          'הנדון: מענה לערעור - שיבוץ תלמידות סופי לשנה"ל {{school_year}}',
    para1:            'בהמשך להודעת השיבוץ שנשלחה אליכם ולאחר קבלת המענה ממכם התקיימה ישיבת היוועצות עם וועדת הרבנים העירונית ולהלן מסקנותיה.',
    para2:            'להזכירכם שיבוץ תלמידים בבתי ספר הינו בתחום סמכותה ואחריותה של הרשות המקומית. (הוראות כלליות סע\' 7א\') כהמשך לתהליך הרישום ועפ"י נוהל משה"ח כפי שמופיע בהנחיות, אנו בשלב של החלטות שיבוץ סופיות ומלאות למוסדות החינוך.',
    parents_note:     'העתק החלטת השיבוץ נשלח להורים, הנכם מתבקשים להסדיר עמם את תהליכי הרישום והקבלה.',
    attachment_note:  'רצ"ב רשימת התלמידות.',
    appeal_note:      'כאמור בהנחיות ניתן לערער לוועדת הערר במחוז בדוא"ל vaadat_arar@education.gov.il.',
    signature_open:   'בברכה,',
    signer_name:      'יהודה קורנבליט',
    signer_role:      'מנהל אגף החינוך',
    copies_label:     'העתקים: וועדת הרבנים העירונית',
    copies_line1:     '',
    copies_line2:     'הרב דוד זלץ סגן ומ"מ ראש העיר ומחזיק תיק חינוך',
    copies_line3:     'גב\' איריס הורביץ, מפקחת כוללת על יסודי בנות, משרד החינוך',
    copies_line4:     'גב\' רחל סולימן, מפקחת מתאמת וכוללת, משרד החינוך',
    copies_line5:     'וועדת ערר - מחוז חרדי',
    table_title:      'רשימת תלמידות לשיבוץ — {{seminar_name}}',
  } },
};
// ברירת מחדל ל-'parents_no_inquiry' — נוסח למשפחות שלא פנו לוועדה (שונה מ-parents: אין "במענה לפנייתכם").
TEMPLATE_DEFAULT_CONTENT.parents_no_inquiry = { sections: {
  ...TEMPLATE_DEFAULT_CONTENT.parents.sections,
  subject:           'הנדון: שיבוץ בתכם לתיכון לשנה"ל {{school_year}}',
  body:              'לאחר עיון בכלל ההיבטים ובהתבסס על מכלול השיקולים, הוחלט כי בתכם תחי\' תשובץ לתיכון לשנת הלימודים {{school_year}} בסמינר: {{seminar_full}}.',
  registration_note: 'הקבלה לסמינר מותנית בעמידה בכללי הקבלה.',
  clarification:     'הינכם מתבקשים לגשת למשרדי הסמינר להשלמת הרישום, ולא יאוחר מעד 14 יום מקבלת מכתב זה.\nככל שלא יושלם הרישום בפרק הזמן הנדרש על פי החוק, לא יישמר השיבוץ.',
  copies_label:      'העתקים:',
  copies_line1:      'הנהלת הסמינר',
  copies_line2:      'ועדת הרבנים העירונית',
  copies_line3:      'משרד החינוך - מחוז חרדי',
  footer_appeal:     'ניתן להגיש ערעור להחלטה זו תוך 7 ימים מקבלת המכתב, דרך אתר העיריה, בקישור:\n https://www.betar-illit.muni.il/477 ',
} };
TEMPLATE_DEFAULT_CONTENT.source_school = { sections: {
  greeting:         'לכבוד',
  contact_name:     '{{contact_full}}',
  contact_role:     'מנהלת בית הספר {{institution_name}}',
  shalom:           'שלום רב,',
  subject:          'הנידון: שיבוץ תלמידות הלומדות במוסדכם לסמינרים לשנת הלימודים {{school_year}}',
  para1:            'עם סיום תקופת השיבוץ של תלמידות כיתות ח\' בסמינרים לשנה"ל {{school_year}}',
  para2:            'הננו להודות על שיתוף הפעולה המועיל, ולעדכן על החלטות ועדת הרבנים לשיבוץ הבנות',
  attachment_note:  'מצורפת רשימת השיבוץ העדכנית.',
  signature_open:   'בברכה מרובה',
  signer_name:      'דוד זלץ – מ"מ רה"ע ומחזיק תיק חינוך',
  signer_role:      'יהודה קורנבליט – מנהל אגף חינוך',
  copies_label:     '',
  copies_line1:     '',
  copies_line2:     '',
  copies_line3:     '',
  copies_line4:     '',
  copies_line5:     '',
  table_title:      'רשימת תלמידות לשיבוץ — {{institution_name}}',
} };

async function openTemplateEditor(templateId) {
  if (!isAdmin()) {
    alert('עורך התבניות זמין רק למנהלים.');
    return;
  }
  // טען את התבנית מה־DB
  const { data: template, error } = await sb.from('form_templates').select('*').eq('id', templateId).single();
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }

  const slug = template.slug;
  const labels = TEMPLATE_SECTION_LABELS[slug];
  if (!labels) {
    alert(`עורך התבניות תומך כרגע רק ב: ${Object.keys(TEMPLATE_SECTION_LABELS).join(', ')}`);
    return;
  }

  const current = (template.content_json && template.content_json.sections) || {};
  // עותק עבודה (לא משנה את ה־DB עד שמירה)
  const working = {};
  for (const id of Object.keys(labels)) {
    working[id] = current[id] != null ? current[id] : '';
  }

  // בניית המודל
  document.getElementById('tpl_editor_scrim')?.remove();
  const scrim = document.createElement('div');
  scrim.id = 'tpl_editor_scrim';
  scrim.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.5); z-index:2500; display:flex; align-items:center; justify-content:center; padding:20px;';
  scrim.onclick = (e) => { if (e.target === scrim) confirmClose(); };

  const pop = document.createElement('div');
  pop.style.cssText = 'background:white; border-radius:12px; padding:0; box-shadow:0 16px 40px rgba(0,0,0,0.25); max-width:980px; width:100%; max-height:92vh; display:flex; flex-direction:column;';

  // כותרת + רשימת placeholders
  const placeholders = TEMPLATE_PLACEHOLDERS[slug] || [];
  const placeholdersHtml = placeholders.map(p =>
    `<span style="display:inline-block; padding:3px 8px; margin:2px; background:#f0f9ff; border:1px solid #7dd3fc; border-radius:6px; font-size:12px; cursor:copy;" title="${p.desc} — לחץ להעתקה" onclick="navigator.clipboard.writeText('${p.tag}').then(()=>toast('הועתק: ${p.tag}'))">${p.tag}</span>`
  ).join('');

  // קטעים
  const sectionsHtml = Object.entries(labels).map(([id, meta]) => {
    const val = working[id] || '';
    const escVal = _esc(val);
    const useTextarea = meta.textarea || val.length > 80;
    const inputHtml = useTextarea
      ? `<textarea data-section="${id}" rows="3" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:6px; font-family:'David Libre','David',serif; font-size:14px; resize:vertical; line-height:1.5;">${escVal}</textarea>`
      : `<input data-section="${id}" type="text" value="${escVal}" style="width:100%; padding:7px 10px; border:1px solid var(--border); border-radius:6px; font-family:'David Libre','David',serif; font-size:14px;">`;
    return `
      <div style="margin-bottom:14px;">
        <label style="display:block; font-size:13px; font-weight:600; color:var(--deep); margin-bottom:4px;">${meta.label}</label>
        ${inputHtml}
      </div>
    `;
  }).join('');

  pop.innerHTML = `
    <div style="padding:16px 22px 10px; border-bottom:1px solid var(--border); position:sticky; top:0; background:white;">
      <div style="display:flex; align-items:center; gap:12px;">
        <div style="flex:1;">
          <div style="font-weight:700; color:var(--deep); font-size:17px;">✎ עריכת טקסט: ${_esc(template.name)}</div>
          <div style="color:var(--muted); font-size:12px; margin-top:2px;">המבנה (סדר, מיקום, פונט) נשאר קבוע — רק הטקסט נערך</div>
        </div>
        <button class="mini-btn" onclick="resetTemplateSection(${templateId})" title="אפס את הטקסטים לברירת המחדל המקורית">↻ אפס לברירת מחדל</button>
        <button class="close" onclick="document.getElementById('tpl_editor_scrim').remove();" title="סגור">×</button>
      </div>
      ${placeholders.length ? `
        <div style="margin-top:10px;">
          <div style="font-size:11px; color:var(--muted); margin-bottom:4px;">משתנים זמינים (לחץ להעתקה):</div>
          <div>${placeholdersHtml}</div>
        </div>
      ` : ''}
    </div>
    <div style="padding:16px 22px; overflow-y:auto; flex:1;" id="tpl_editor_body">
      <div style="margin-bottom:20px; padding:12px; background:#f8fafc; border:1px solid var(--border); border-radius:8px;">
        <div style="font-weight:700; color:var(--deep); font-size:13px; margin-bottom:8px;">פרטי הטופס</div>
        <div style="margin-bottom:10px;">
          <label style="display:block; font-size:12px; color:var(--muted); margin-bottom:3px;">שם הטופס</label>
          <input type="text" id="tpl_meta_name" value="${_esc(template.name || '')}"
            style="width:100%; padding:6px 10px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:14px;">
        </div>
        <div>
          <label style="display:block; font-size:12px; color:var(--muted); margin-bottom:3px;">הסבר</label>
          <input type="text" id="tpl_meta_description" value="${_esc(template.description || '')}"
            style="width:100%; padding:6px 10px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:14px;">
        </div>
      </div>
      ${sectionsHtml}
    </div>
    <div style="padding:12px 22px; border-top:1px solid var(--border); display:flex; gap:8px; background:#f8fafc;">
      <button class="apply-big" id="tpl_editor_save" style="flex:1;">💾 שמור שינויים</button>
      <button class="cancel-btn" id="tpl_editor_cancel">ביטול</button>
    </div>
  `;

  function confirmClose() {
    // אם יש שינויים — לבקש אישור (גם בקטעי המכתב וגם בשם/הסבר)
    const dirty = collectChanges();
    const hasSectionsDirty = Object.entries(dirty).some(([k, v]) => v !== (current[k] || ''));
    const nameEl = document.getElementById('tpl_meta_name');
    const descEl = document.getElementById('tpl_meta_description');
    const hasMetaDirty = (nameEl && nameEl.value !== (template.name || ''))
                     || (descEl && descEl.value !== (template.description || ''));
    if ((hasSectionsDirty || hasMetaDirty) && !confirm('יש שינויים שלא נשמרו. לסגור בכל זאת?')) return;
    scrim.remove();
  }
  function collectChanges() {
    const out = {};
    pop.querySelectorAll('[data-section]').forEach(el => {
      out[el.dataset.section] = el.value;
    });
    return out;
  }

  // חייבים להכניס ל־DOM לפני שמחפשים אלמנטים ב־getElementById
  scrim.appendChild(pop);
  document.body.appendChild(scrim);

  document.getElementById('tpl_editor_cancel').onclick = confirmClose;
  document.getElementById('tpl_editor_save').onclick = async () => {
    const newName = document.getElementById('tpl_meta_name').value.trim();
    if (!newName) { toast('שם הטופס לא יכול להיות ריק', 'warn'); return; }
    const newDesc = document.getElementById('tpl_meta_description').value.trim();
    const sections = collectChanges();
    const newContent = { ...(template.content_json || {}), sections };
    const { error } = await sb.from('form_templates').update({
      name: newName,
      description: newDesc || null,
      content_json: newContent,
      updated_at: new Date().toISOString(),
    }).eq('id', templateId);
    if (error) { toast('שגיאה בשמירה: ' + error.message, 'warn'); return; }
    invalidateFormTemplateCache(slug);
    toast('נשמר ✓');
    scrim.remove();
    await renderManageLists();
  };
}

// אפסון התבנית לברירת המחדל המקורית — משחזר את הטקסט המוטמע בקוד
async function resetTemplateSection(templateId) {
  // קודם נשלוף את ה־slug של התבנית כדי לבדוק שיש לנו ברירת מחדל זמינה
  const { data: tpl, error: e1 } = await sb.from('form_templates').select('slug, name').eq('id', templateId).single();
  if (e1) { toast('שגיאה: ' + e1.message, 'warn'); return; }
  const defaults = TEMPLATE_DEFAULT_CONTENT[tpl.slug];
  if (!defaults) {
    alert(`אין ברירת מחדל מוגדרת בקוד עבור התבנית "${tpl.name}". פנה למפתח.`);
    return;
  }
  if (!confirm(`לאפס את כל הטקסטים של "${tpl.name}" לברירת המחדל המקורית?\nכל שינוי שביצעת בעורך יידרס.`)) return;
  const { error } = await sb.from('form_templates').update({
    content_json: defaults,
    updated_at: new Date().toISOString(),
  }).eq('id', templateId);
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
  invalidateFormTemplateCache(tpl.slug);
  toast('הותאם לברירת מחדל ✓');
  document.getElementById('tpl_editor_scrim')?.remove();
  await renderManageLists();
}

// ============================================================
// שליחת מייל — דרך Supabase Edge Function (send-email)
// ============================================================
// המייל נשלח server-side: הפונקציה ב־Supabase מתחזה ל־
// shibutz@chinuchb.co.il (Service Account + Domain-Wide Delegation),
// בונה MIME, ושולחת ל־Gmail API. הלקוח רק מעביר את הפרטים.
//
// יתרונות: אין OAuth בלקוח, כל אדמין יכול לשלוח בלי להתחבר ל־Google,
// אותה דליברביליות (אותה תשתית Gmail בדיוק).
// ============================================================
const GMAIL_FROM_NAME = 'וועדת השיבוץ העירונית - ביתר עילית';
const GMAIL_FROM_EMAIL = 'shibutz@chinuchb.co.il';

// המר Blob ל־base64 רגיל (לא URL-safe). השרת אחראי על הקידוד הסופי.
async function _blobToBase64(blob) {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  // chunks של 32KB למניעת stack overflow על קבצים גדולים
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

// שולח מייל דרך ה־Edge Function. signature זהה לקוד הקודם.
async function sendGmailMessage({ from, to, cc, bcc, replyTo, subject, bodyText, attachment }) {
  // השג את ה־JWT של המשתמש המחובר (Supabase auth)
  const { data: sessionData, error: sessionErr } = await sb.auth.getSession();
  if (sessionErr || !sessionData?.session) {
    throw new Error('לא מחובר — התחבר מחדש לאפליקציה');
  }
  const jwt = sessionData.session.access_token;

  // המר את ה־attachment ל־base64 (אם יש)
  let attachmentPayload = undefined;
  if (attachment && attachment.blob) {
    attachmentPayload = {
      filename: attachment.filename || 'attachment.pdf',
      mime: attachment.mime || 'application/pdf',
      base64: await _blobToBase64(attachment.blob),
    };
  }

  // bcc: יכול להיות מחרוזת או מערך — נרמל למערך
  const bccArr = Array.isArray(bcc) ? bcc.filter(Boolean) : (bcc ? [bcc] : []);
  const ccArr  = Array.isArray(cc)  ? cc.filter(Boolean)  : (cc  ? [cc]  : []);

  // קרא ל־Edge Function
  const fnUrl = `${window.SUPABASE_URL}/functions/v1/send-email`;
  const res = await fetch(fnUrl, {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + jwt,
      'Content-Type': 'application/json',
      'apikey': window.SUPABASE_KEY,
    },
    body: JSON.stringify({
      to,
      cc: ccArr,
      bcc: bccArr,
      replyTo: replyTo || GMAIL_FROM_EMAIL,
      subject,
      bodyText,
      attachment: attachmentPayload,
    }),
  });

  let result;
  try { result = await res.json(); } catch { result = {}; }

  if (!res.ok || result.error) {
    const err = new Error(result.error || `Edge Function ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return result;  // { ok, message_id, thread_id, sent_by }
}

// ============================================================
// Email composer — UI לשליחת מיילים מתבנית
// ============================================================
// 3 שלבים: בחירת תבנית → בחירת נמענים → גוף+שליחה
// כרגע השליחה ב־mock (יורד ZIP + רישום ב־email_send_log).
// כשמתחברים ל־Gmail API — רק מחליפים את _ec_send.
// ============================================================

const EC_DEFAULT_BODY = 'שלום רב,\n\nמצ"ב מכתב שיבוץ. נא לעיין בקובץ המצורף.\n\nבברכה,\nאגף החינוך — עיריית ביתר עילית';
const EC_STATE = {
  step: 1,                      // 1=template, 2=recipients, 3=compose+send  (או 3=פעולות הדפסה)
  mode: 'send',                 // 'send' = שליחה במיילים (ברירת מחדל). 'print' = הדפסת מכתבים. ה-toggle גלוי כעת ל-super_admin בלבד.
  template: null,               // { id, slug, name, recipient_kind, ... }
  recipients: [],               // array of { kind, ref_id, email, display_name, letter_data, cc_emails? }
  statusFilters: ['ועדת רבנים'], // ברירת מחדל לפילטר סטטוס
  subject: '',
  bodyText: '',
  cc: '',                       // CC ידני (פסיקים)
  ccContacts: [],               // אנשי קשר שנבחרו מהרשימה
  bcc: '',                      // BCC ידני (פסיקים) — תומך בכמה כתובות
  bccContacts: [],              // אנשי קשר שנבחרו ל־BCC
  letterDate: null,             // ISO string; null = today
  shortNote: '',                // הערה חד־פעמית — תופיע בסוף המכתב (אחרי הטבלה / החתימה)
  extraLetter: '',              // מכתב נוסף — מודפס בעמוד חדש עם ניירת
  useNameInitial: false,        // source_school: קיצור שם פרטי המנהלת לאות ("ר. כהן")
  copyToSeminar: 'off',         // מכתב הורים: 'off'|'cc'|'bcc' — העתק לסמינר של כל בת (פר-בת)
  testMode: true,               // 🧪 ברירת מחדל: ON — בטוח. עד שתבטל ידנית.
  testEmail: '',                // כתובת לבדיקות — כל המיילים יעברו לשם במצב test
};

async function openEmailComposer() {
  if (!isAdmin()) {
    alert('מערכת המכתבים זמינה רק למנהלים.');
    return;
  }
  // אתחל state
  // טען ברירות מחדל של עותקים מהשליחה האחרונה.
  // נשמרים: שדות הטקסט הידניים + אנשי הקשר הכלליים שנבחרו מהרשימה.
  // לא נשמרים: אנשי הקשר של הסמינר עצמו (משרד/נוסף) — מתחלפים לכל סמינר.
  let lastCopiesDefaults = {};
  try { lastCopiesDefaults = JSON.parse(localStorage.getItem('ec_last_copies') || '{}'); }
  catch (e) { lastCopiesDefaults = {}; }

  Object.assign(EC_STATE, {
    step: 1, mode: 'send', template: null, recipients: [],
    statusFilters: ['ועדת רבנים'],
    _parentSemSet: null,       // Set של סמינרים מסומנים, null = יאותחל ל"הכל"
    _parentSel: null,          // בחירת בנות (Set של ids), null = יאותחל אוטומטית
    subject: '', bodyText: EC_DEFAULT_BODY,
    _sending: false,
    cc:          lastCopiesDefaults.cc  || '',
    ccContacts:  Array.isArray(lastCopiesDefaults.ccContacts)  ? lastCopiesDefaults.ccContacts  : [],
    bcc:         lastCopiesDefaults.bcc || localStorage.getItem('ec_bcc_default') || '',
    bccContacts: Array.isArray(lastCopiesDefaults.bccContacts) ? lastCopiesDefaults.bccContacts : [],
    letterDate: null,
    shortNote: '',             // איפוס בכל פתיחה — זה חד־פעמי, לא נשמר
    extraLetter: '',
    useNameInitial: false,     // איפוס בכל פתיחה
    copyToSeminar: 'off',
    // מצב בדיקה — נשמר ב־localStorage. ברירת מחדל: ON (בטוח)
    testMode: localStorage.getItem('ec_test_mode') !== 'off',
    testEmail: localStorage.getItem('ec_test_email') || (CURRENT_USER && CURRENT_USER.email) || '',
  });
  // תבניות נטענות מחדש בכל פתיחה — עריכה מטאב אחר / משתמש אחר נראית מיד
  invalidateFormTemplateCache();
  await _ec_renderModal();
}

function _ec_renderModal() {
  document.getElementById('ec_scrim')?.remove();
  const scrim = document.createElement('div');
  scrim.id = 'ec_scrim';
  scrim.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.55); z-index:2400; display:flex; align-items:center; justify-content:center; padding:20px;';
  scrim.onclick = (e) => { if (e.target === scrim) _ec_confirmClose(); };

  const pop = document.createElement('div');
  pop.id = 'ec_pop';
  pop.style.cssText = 'background:white; border-radius:14px; box-shadow:0 16px 50px rgba(0,0,0,0.3); max-width:920px; width:100%; max-height:92vh; display:flex; flex-direction:column;';

  scrim.appendChild(pop);
  document.body.appendChild(scrim);
  return _ec_renderStep();
}

// נעילת מסך המכתבים בזמן שליחה/ייצור: שכבה אטומה עם התקדמות — אי אפשר לשנות הגדרות או ללחוץ שוב
function _ec_lock(on, text) {
  const pop = document.getElementById('ec_pop');
  if (!pop) return;
  let ov = document.getElementById('ec_lock_overlay');
  if (!on) { EC_STATE._sending = false; if (ov) ov.remove(); return; }
  EC_STATE._sending = true;
  if (!ov) {
    pop.style.position = 'relative';
    ov = document.createElement('div');
    ov.id = 'ec_lock_overlay';
    ov.style.cssText = 'position:absolute; inset:0; background:rgba(255,255,255,0.82); z-index:5; display:flex; align-items:center; justify-content:center; border-radius:14px; cursor:wait;';
    ov.innerHTML = '<div style="background:#fff; border:1px solid var(--border); border-radius:10px; padding:18px 28px; font-size:15px; font-weight:600; color:var(--deep); box-shadow:0 6px 24px rgba(0,0,0,0.12);"><span id="ec_lock_text"></span><div style="font-size:12px; font-weight:400; color:var(--muted); margin-top:6px;">אל תסגור את החלון עד לסיום</div></div>';
    pop.appendChild(ov);
  }
  const t = document.getElementById('ec_lock_text');
  if (t) t.textContent = text || 'מעבד...';
}

function _ec_confirmClose() {
  if (EC_STATE._sending) { toast('שליחה בתהליך — המתן לסיום', 'warn'); return; }
  // אם פעולה כבר הושלמה (הדפסה / הורדה / שליחה) — סוגרים בלי שאלה. אין מה לאבד.
  if (!EC_STATE._completed && EC_STATE.step > 1 && (EC_STATE.template || EC_STATE.recipients.length)) {
    if (!confirm('לסגור את החלון? הבחירות לא יישמרו.')) return;
  }
  document.getElementById('ec_scrim')?.remove();
}

function _ec_stepHeader() {
  const stepNames = ['1. בחירת תבנית', '2. בחירת נמענים', '3. כתיבה ושליחה'];
  return `
    <div style="padding:14px 22px; border-bottom:1px solid var(--border); background:linear-gradient(to bottom, #f8fafc, white); display:flex; align-items:center; gap:10px;">
      <div style="font-size:22px;">✉</div>
      <div style="flex:1;">
        <div style="font-weight:700; color:var(--deep); font-size:17px;">מכתבים</div>
        <div style="color:var(--muted); font-size:12px; margin-top:2px;">
          ${stepNames.map((n, i) => {
            const stepNum = i + 1;
            const cur = stepNum === EC_STATE.step;
            const done = stepNum < EC_STATE.step;
            const color = cur ? 'var(--deep)' : (done ? 'var(--accent)' : 'var(--muted)');
            const weight = cur ? '700' : '500';
            // שלבים שכבר עברנו עליהם — קליקאביליים לחזרה
            return done
              ? `<a href="#" onclick="event.preventDefault(); EC_STATE.step=${stepNum}; _ec_renderStep();" style="color:${color}; font-weight:${weight}; text-decoration:underline; cursor:pointer;" title="חזור לשלב ${stepNum}">${n}</a>`
              : `<span style="color:${color}; font-weight:${weight};">${n}</span>`;
          }).join('  ◀  ')}
        </div>
      </div>
      <button class="mini-btn" onclick="_ec_openHistory()" title="היסטוריית שליחות">📋 היסטוריה</button>
      <button class="close" onclick="_ec_confirmClose()" title="סגור">×</button>
    </div>
  `;
}

// =============== Send history ===============
async function _ec_openHistory() {
  document.getElementById('ec_hist_scrim')?.remove();
  const scrim = document.createElement('div');
  scrim.id = 'ec_hist_scrim';
  scrim.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.55); z-index:2500; display:flex; align-items:center; justify-content:center; padding:20px;';
  scrim.onclick = (e) => { if (e.target === scrim) scrim.remove(); };

  const pop = document.createElement('div');
  pop.style.cssText = 'background:white; border-radius:14px; box-shadow:0 16px 50px rgba(0,0,0,0.3); max-width:900px; width:100%; max-height:88vh; display:flex; flex-direction:column;';
  pop.innerHTML = `
    <div style="padding:14px 22px; border-bottom:1px solid var(--border); display:flex; align-items:center; gap:10px;">
      <div style="font-size:20px;">📋</div>
      <div style="flex:1;">
        <div style="font-weight:700; color:var(--deep); font-size:17px;">היסטוריית שליחות</div>
        <div style="color:var(--muted); font-size:12px;">כל המכתבים שנשלחו במייל, מקובצים לפי אצוות שליחה</div>
      </div>
      <button class="close" onclick="document.getElementById('ec_hist_scrim').remove();">×</button>
    </div>
    <div style="padding:10px 22px; border-bottom:1px solid var(--border); display:flex; gap:8px; flex-wrap:wrap; align-items:center; background:#f8fafc;">
      <input type="text" id="ec_hist_q" placeholder="🔍 חיפוש: שם בת / נמען / כתובת מייל / נושא" style="flex:1; min-width:220px; padding:7px 10px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:13px;">
      <select id="ec_hist_type" style="padding:7px 10px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:13px; background:white;">
        <option value="">כל סוגי המכתבים</option>
      </select>
    </div>
    <div id="ec_hist_body" style="padding:14px 22px; overflow-y:auto; flex:1;">
      <div style="color:var(--muted); text-align:center; padding:30px;">טוען...</div>
    </div>
  `;
  scrim.appendChild(pop);
  document.body.appendChild(scrim);

  // טען את הלוג + שמות התבניות (להצגה עברית במקום slug טכני)
  const [logRes, tplRes] = await Promise.all([
    sb.from('email_send_log').select('*').eq('season_id', CURRENT_SEASON_ID).order('exported_at', { ascending: false }).limit(1000),
    sb.from('form_templates').select('slug, name'),
  ]);
  const rows = logRes.data, error = logRes.error;
  const body = document.getElementById('ec_hist_body');
  if (error) { body.innerHTML = `<div style="color:var(--bad);">שגיאה: ${error.message}</div>`; return; }
  if (!rows || !rows.length) { body.innerHTML = `<div style="color:var(--muted); text-align:center; padding:30px;">עדיין לא נשלחו מיילים מהמערכת.</div>`; return; }

  const slugName = {};
  (tplRes.data || []).forEach(t => { slugName[t.slug] = t.name; });
  const tplLabel = (slug) => slugName[slug] || slug || '—';

  // קיבוץ לפי batch_id
  const batches = {};
  for (const r of rows) {
    const b = r.batch_id || '_none';
    if (!batches[b]) batches[b] = { rows: [], firstAt: r.exported_at, template_slug: r.template_slug, sent_by_email: r.sent_by_email };
    batches[b].rows.push(r);
  }
  const batchList = Object.entries(batches)
    .map(([id, b]) => ({ id, ...b, count: b.rows.length }))
    .sort((a, b) => new Date(b.firstAt) - new Date(a.firstAt));

  // מילוי בורר הסוגים — רק סוגים שקיימים בלוג
  const typeSel = document.getElementById('ec_hist_type');
  const slugsPresent = [...new Set(rows.map(r => r.template_slug).filter(Boolean))];
  typeSel.innerHTML = '<option value="">כל סוגי המכתבים</option>' +
    slugsPresent.map(s => `<option value="${_esc(s)}">${_esc(tplLabel(s))}</option>`).join('');

  // האם שורת נמען תואמת לחיפוש (שם בת/נמען, כתובות, נושא)
  function rowMatches(r, q) {
    const md = r.metadata || {};
    const hay = [r.recipient_name, r.recipient_email, r.subject, md.real_recipient_email]
      .filter(Boolean).join(' ').toLowerCase();
    return hay.includes(q);
  }

  function renderList() {
    const q = (document.getElementById('ec_hist_q').value || '').trim().toLowerCase();
    const type = typeSel.value;
    const filtered = batchList
      .filter(b => !type || b.template_slug === type)
      .map(b => ({ ...b, matchRows: q ? b.rows.filter(r => rowMatches(r, q)) : b.rows }))
      .filter(b => b.matchRows.length);

    if (!filtered.length) {
      body.innerHTML = `<div style="color:var(--muted); text-align:center; padding:30px;">לא נמצאו שליחות תואמות לחיפוש.</div>`;
      return;
    }

    body.innerHTML = filtered.map(b => {
      const dt = new Date(b.firstAt);
      const dtStr = dt.toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' });
      const mock = b.rows.some(r => r.metadata && r.metadata.mock);
      // בזמן חיפוש: פותחים את האצווה ומציגים רק שורות תואמות, עם ספירה "תואמות/סה"כ"
      const countLabel = q ? `${b.matchRows.length}/${b.count}` : `${b.count} נמענים`;
      return `
      <details ${q ? 'open' : ''} style="border:1px solid var(--border); border-radius:8px; padding:0; margin-bottom:8px; background:white;">
        <summary style="padding:10px 14px; cursor:pointer; list-style:none; display:flex; gap:12px; align-items:center;">
          <div style="font-size:11px; color:var(--muted); min-width:120px;">${dtStr}</div>
          <div style="flex:1;">
            <div style="font-weight:600; color:var(--deep);">${_esc(tplLabel(b.template_slug))}</div>
            <div style="font-size:11px; color:var(--muted);">נשלח ע"י ${b.sent_by_email ? _emailHtml(b.sent_by_email) : '—'}</div>
          </div>
          <div style="background:var(--accent); color:white; padding:3px 10px; border-radius:999px; font-size:12px; font-weight:600;">${countLabel}</div>
          ${mock ? `<span style="background:#fde68a; color:#92400e; padding:2px 8px; border-radius:6px; font-size:11px; font-weight:600;" title="לא נשלח בפועל — רק יוצא ZIP">MOCK</span>` : ''}
          <div style="color:var(--muted); font-size:16px;">▼</div>
        </summary>
        <div style="padding:6px 14px 12px; border-top:1px solid var(--border);">
          <table style="width:100%; font-size:12px; border-collapse:collapse;">
            <thead>
              <tr style="background:#f8fafc;">
                <th style="padding:5px 8px; text-align:right;">שם נמען</th>
                <th style="padding:5px 8px; text-align:right;">TO + CC + BCC</th>
                <th style="padding:5px 8px; text-align:right;">נושא</th>
              </tr>
            </thead>
            <tbody>
              ${b.matchRows.map(r => {
                // אסוף את כל הכתובות לתצוגה
                const md = r.metadata || {};
                const testMode = !!md.test_mode;
                // ב־test mode מציגים את ה־real_*; ב־real מציגים מה שנשלח בפועל.
                // תאימות מפתחות: נתיב Gmail כותב cc_list/bcc_list, נתיב ה-mock כותב cc/bcc — קוראים את שניהם.
                const toEmail = testMode ? (md.real_recipient_email || r.recipient_email) : r.recipient_email;
                const ccList  = testMode ? (md.real_cc_list || md.real_cc || []) : (md.cc_list || md.cc || []);
                const bccRaw  = testMode ? (md.real_bcc_list || md.real_bcc || null) : (md.bcc_list || md.bcc || null);
                const bccList = Array.isArray(bccRaw) ? bccRaw : (bccRaw ? [bccRaw] : []);
                const emails = [
                  `<div><b>TO:</b> ${_emailHtml(toEmail || '')}</div>`,
                  ...((ccList || []).filter(Boolean).map(c => `<div style="color:#0284c7;"><b>CC:</b> ${_esc(c)}</div>`)),
                  ...(bccList.filter(Boolean).map(bc => `<div style="color:#7c3aed;"><b>BCC:</b> ${_esc(bc)}</div>`)),
                  testMode ? `<div style="color:#92400e; font-size:10px; margin-top:3px;">🧪 בדיקה — נשלח בפועל ל: ${_emailHtml(r.recipient_email || '')}</div>` : '',
                ].filter(Boolean).join('');
                return `
                  <tr>
                    <td style="padding:6px 8px; vertical-align:top;">${_esc(r.recipient_name || '')}</td>
                    <td style="padding:6px 8px; font-size:11px;">${emails}</td>
                    <td style="padding:6px 8px; color:var(--muted); vertical-align:top;">${_esc(r.subject || '')}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </details>
    `;
    }).join('');
  }

  document.getElementById('ec_hist_q').oninput = renderList;
  typeSel.onchange = renderList;
  renderList();
}

async function _ec_renderStep() {
  const pop = document.getElementById('ec_pop');
  if (!pop) return;
  if (EC_STATE._sending) return;  // בזמן שליחה המסך קפוא
  // איפוס דגל ההשלמה בכל ניווט — אם המשתמש עשה תיקון בבחירות, מחזירים את האזהרה לסגירה.
  EC_STATE._completed = false;
  if (EC_STATE.step === 1) return _ec_renderStep1(pop);
  if (EC_STATE.step === 2) return _ec_renderStep2(pop);
  if (EC_STATE.step === 3) {
    // print mode נתמך להורים ולסמינר. בכל מקרה אחר נופלים חזרה למסך השליחה.
    const kind = EC_STATE.template ? EC_STATE.template.recipient_kind : null;
    const usePrint = (EC_STATE.mode === 'print') && (kind === 'parents' || kind === 'seminar' || kind === 'source_school');
    return usePrint ? _ec_renderStep3Print(pop) : _ec_renderStep3(pop);
  }
}

// =============== Step 1: template picker ===============
async function _ec_renderStep1(pop) {
  pop.innerHTML = `${_ec_stepHeader()}
    <div id="ec_body" style="padding:20px; overflow-y:auto; flex:1;">
      <div style="color:var(--muted); font-size:13px; margin-bottom:14px;">בחר את סוג המכתב שברצונך לשלוח:</div>
      <div id="ec_tpl_list" style="display:flex; flex-direction:column; gap:10px;">
        <div style="color:var(--muted); text-align:center; padding:20px;">טוען תבניות...</div>
      </div>
    </div>
  `;
  const { data, error } = await sb.from('form_templates')
    .select('*')
    .eq('is_active', true)
    .eq('show_in_picker', true)
    .order('sort_order');
  const list = document.getElementById('ec_tpl_list');
  if (error) { list.innerHTML = `<div style="color:var(--bad);">שגיאה: ${error.message}</div>`; return; }
  if (!data || !data.length) { list.innerHTML = `<div style="color:var(--muted); text-align:center; padding:20px;">אין תבניות זמינות. הגדר תבניות ב"רשימות → טפסי דוא"ל".</div>`; return; }

  const kindLabel = { parents: '👨‍👩‍👧 הורים', seminar: '🏫 סמינר', source_school: '🏛 מוסד יסודי' };
  const kindDesc = {
    parents: 'בת אחת = מייל אחד',
    seminar: 'סמינר אחד = מייל אחד עם רשימת בנות',
    source_school: 'מוסד אחד = מייל אחד עם רשימת בנות',
  };
  list.innerHTML = data.map(t => `
    <button onclick='_ec_pickTemplate(${t.id})' style="text-align:right; padding:14px 16px; border:2px solid var(--border); border-radius:10px; background:white; cursor:pointer; transition:all 0.15s; display:flex; align-items:center; gap:14px;"
      onmouseover="this.style.borderColor='var(--accent)'; this.style.background='#f0f9ff';"
      onmouseout="this.style.borderColor='var(--border)'; this.style.background='white';">
      <div style="font-size:30px; flex-shrink:0;">${(kindLabel[t.recipient_kind] || '✉').split(' ')[0]}</div>
      <div style="flex:1;">
        <div style="font-weight:700; color:var(--deep); font-size:15px;">${_esc(t.name)}</div>
        <div style="color:var(--muted); font-size:12px; margin-top:3px;">${_esc(t.description || '')}</div>
        <div style="color:var(--accent); font-size:11px; margin-top:5px; font-weight:600;">${kindDesc[t.recipient_kind] || ''}</div>
      </div>
      <div style="color:var(--muted); font-size:24px;">◀</div>
    </button>
  `).join('');
}

async function _ec_pickTemplate(templateId) {
  const { data, error } = await sb.from('form_templates').select('*').eq('id', templateId).single();
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
  EC_STATE.template = data;
  EC_STATE.step = 2;
  // ברירת מחדל לנושא — לפי שם התבנית
  EC_STATE.subject = data.name;
  // כשמחליפים תבנית — להחזיר את המוד לברירת המחדל ולנקות בחירת בנות (כי בוחר חדש = נתונים שונים)
  EC_STATE.mode = 'send';
  EC_STATE._parentSel = null;
  // מכתב מוסד יסודי: ברירת מחדל = כל המשובצות (כל סטטוס + ריק) — המכתב מיידע על כל הבוגרות.
  // שאר הסוגים: ברירת המחדל הרגילה (ועדת רבנים), כדי שהחלפת תבנית לא תגרור הגדרה שגויה.
  if (data.recipient_kind === 'source_school') {
    EC_STATE.statusFilters = [...(ENUM_STATUS || []), EC_STATUS_EMPTY];
    EC_STATE._schoolSel = null;
    // שחזור ברירות מחדל מהפעם האחרונה (שליחה/הדפסה): סטטוסים, נושא, גוף, "שם כאות", CC/BCC.
    // גלובלי — משותף לכל המנהלים (נשלף מ-DB).
    const _saved = await _ec_loadLetterDefaults('source_school');
    if (_saved) {
      if (Array.isArray(_saved.statusFilters)) EC_STATE.statusFilters = _saved.statusFilters;
      if (typeof _saved.subject === 'string' && _saved.subject) EC_STATE.subject = _saved.subject;
      if (typeof _saved.bodyText === 'string') EC_STATE.bodyText = _saved.bodyText;
      EC_STATE.useNameInitial = !!_saved.useNameInitial;
      if (typeof _saved.cc === 'string') EC_STATE.cc = _saved.cc;
      if (Array.isArray(_saved.ccContacts)) EC_STATE.ccContacts = _saved.ccContacts;
      if (typeof _saved.bcc === 'string') EC_STATE.bcc = _saved.bcc;
      if (Array.isArray(_saved.bccContacts)) EC_STATE.bccContacts = _saved.bccContacts;
    }
  } else {
    EC_STATE.statusFilters = ['ועדת רבנים'];
  }
  await _ec_renderStep();
}

// =============== Step 2: recipient picker ===============
async function _ec_renderStep2(pop) {
  EC_STATE._partialRetry = false;  // חזרה לבחירת נמענים = רשימה מלאה מחדש
  const t = EC_STATE.template;
  const kind = t.recipient_kind;
  // מוד "הדפסת מכתבים" נתמך להורים ולסמינר. נפתח ל-admin אחרי בדיקה חיה של super_admin (2026-06-03).
  const showModeToggle = (isAdmin() && (kind === 'parents' || kind === 'seminar' || kind === 'source_school'));
  const isPrint = (EC_STATE.mode === 'print');
  pop.innerHTML = `${_ec_stepHeader()}
    <div id="ec_body" style="padding:14px 20px 0; overflow-y:auto; flex:1; display:flex; flex-direction:column;">
      <div style="display:flex; align-items:center; gap:10px; margin-bottom:10px; flex-wrap:wrap;">
        <span style="font-weight:600; color:var(--deep);">תבנית:</span>
        <span style="color:var(--accent); font-weight:600;">${_esc(t.name)}</span>
        <button class="cancel-btn" onclick="EC_STATE.step=1; _ec_renderStep();" style="padding:3px 10px; font-size:11px;">↺ שנה</button>
      </div>
      ${showModeToggle ? `
        <div style="display:flex; gap:4px; margin-bottom:10px; padding:4px; background:#f1f5f9; border:1px solid var(--border); border-radius:10px; max-width:fit-content;">
          <button onclick="_ec_setMode('send')" style="border:none; padding:6px 14px; border-radius:7px; cursor:pointer; font-family:inherit; font-size:13px; font-weight:600; transition:all 0.15s; ${!isPrint ? 'background:white; color:var(--deep); box-shadow:0 1px 2px rgba(0,0,0,0.08);' : 'background:transparent; color:var(--muted);'}">✉ שליחה במיילים</button>
          <button onclick="_ec_setMode('print')" style="border:none; padding:6px 14px; border-radius:7px; cursor:pointer; font-family:inherit; font-size:13px; font-weight:600; transition:all 0.15s; ${isPrint ? 'background:white; color:var(--deep); box-shadow:0 1px 2px rgba(0,0,0,0.08);' : 'background:transparent; color:var(--muted);'}">🖨 הדפסת מכתבים</button>
        </div>
      ` : ''}
      <div id="ec_recip_filter" style="margin-bottom:10px;"></div>
      <div id="ec_recip_list" style="flex:1; overflow-y:auto; border:1px solid var(--border); border-radius:8px; padding:8px; background:#fafbfc;">
        <div style="color:var(--muted); text-align:center; padding:30px;">טוען...</div>
      </div>
    </div>
    <div style="padding:12px 22px; border-top:1px solid var(--border); display:flex; gap:8px; background:#f8fafc;">
      <div style="flex:1; align-self:center; color:var(--muted); font-size:13px;" id="ec_recip_count">0 נמענים נבחרו</div>
      <button class="cancel-btn" onclick="EC_STATE.step=1; _ec_renderStep();">← חזור</button>
      <button class="apply-big" id="ec_recip_next" disabled>המשך ←</button>
    </div>
  `;

  document.getElementById('ec_recip_next').onclick = () => { EC_STATE.step = 3; _ec_renderStep(); };

  if (kind === 'parents') await _ec_renderParentsRecipients();
  else if (kind === 'seminar') await _ec_renderSeminarRecipients();
  else if (kind === 'source_school') await _ec_renderSchoolRecipients();
  else document.getElementById('ec_recip_list').innerHTML = `<div style="color:var(--bad); text-align:center; padding:30px;">סוג נמען לא נתמך עדיין: ${kind}</div>`;
}

function _ec_updateRecipientCount() {
  const count = EC_STATE.recipients.length;
  const el = document.getElementById('ec_recip_count');
  if (el) el.textContent = `${count} נמענים נבחרו`;
  const next = document.getElementById('ec_recip_next');
  if (next) next.disabled = count === 0;
}

// === Recipients for parents template ===
async function _ec_renderParentsRecipients() {
  // ניצור רשימה של בנות לפי סטטוס שיבוץ
  // ROWS היא הרשימה הראשית עם נתונים מוצלבים (joined)
  const allStatuses = ENUM_STATUS || [];

  // === שלב 1: סינון לפי סטטוס ===
  const afterStatus = (ROWS || []).filter(r => {
    const status = r.placement_status;
    return EC_STATE.statusFilters.includes(status);
  });

  // === שלב 2: רשימת סמינרים אפשריים (לפילטר ה־checkboxes) ===
  const seminarOptions = [...new Set(afterStatus.map(g => g.placement_seminar).filter(Boolean))].sort();

  // הסט _parentSemSet הוא מערכת ה-סמינרים המסומנים. ברירת מחדל בפעם הראשונה: הכל.
  // null = פעם ראשונה. Set ריק = המשתמש ניקה במפורש, מכבדים את זה (לא מאחזרים ל"הכל").
  if (!EC_STATE._parentSemSet || !(EC_STATE._parentSemSet instanceof Set)) {
    EC_STATE._parentSemSet = new Set(seminarOptions);
  } else {
    // נקה סמינרים שלא קיימים יותר (כי סטטוס השתנה)
    EC_STATE._parentSemSet = new Set([...EC_STATE._parentSemSet].filter(s => seminarOptions.includes(s)));
  }
  const semSet = EC_STATE._parentSemSet;

  // === שלב 3: סינון לפי סמינר ===
  const matchingGirls = afterStatus.filter(g => g.placement_seminar && semSet.has(g.placement_seminar));
  // === מיון: ברירת מחדל שם משפחה+שם פרטי. ניתן לשינוי בלחיצה על כותרת עמודה. ===
  if (!EC_STATE._parentSort) EC_STATE._parentSort = { field: 'family_name', dir: 1 };
  const _sort = EC_STATE._parentSort;
  const _sortVals = (g) => {
    switch (_sort.field) {
      case 'placement_seminar': return [(g.placement_seminar || ''), (g.family_name || ''), (g.first_name || '')];
      case 'email':             return [(g.email || ''), (g.family_name || ''), (g.first_name || '')];
      case 'address':           return [((g.address_street || '') + ' ' + (g.address_number || '')).trim(), (g.family_name || ''), (g.first_name || '')];
      default:                  return [(g.family_name || ''), (g.first_name || ''), ''];
    }
  };
  matchingGirls.sort((a, b) => {
    const va = _sortVals(a), vb = _sortVals(b);
    for (let i = 0; i < va.length; i++) {
      const r = HE_CMP(String(va[i]), String(vb[i]));
      if (r !== 0) return _sort.dir * r;
    }
    return 0;
  });

  // === בנה HTML של הפילטרים ===
  const seminarFilterHtml = seminarOptions.length === 0 ? '' : `
    <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; padding:8px 12px; margin-top:6px;">
      <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px; flex-wrap:wrap;">
        <div style="font-size:12px; font-weight:600; color:var(--deep);">סנן לפי סמינר:</div>
        <button class="mini-btn" onclick="_ec_setAllSeminars(true)" style="padding:2px 8px; font-size:11px;">בחר הכל</button>
        <button class="mini-btn" onclick="_ec_setAllSeminars(false)" style="padding:2px 8px; font-size:11px;">נקה הכל</button>
        <span style="font-size:11px; color:var(--muted); margin-right:auto;">${semSet.size}/${seminarOptions.length} סמינרים נבחרים</span>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:4px;">
        ${seminarOptions.map(s => {
          const checked = semSet.has(s);
          const count = afterStatus.filter(g => g.placement_seminar === s).length;
          return `<label style="display:inline-flex; align-items:center; gap:4px; padding:3px 8px; background:white; border-radius:6px; border:1px solid var(--border); cursor:pointer; font-size:12px; ${checked ? 'border-color:#22c55e; background:#dcfce7;' : ''}">
            <input type="checkbox" ${checked ? 'checked' : ''} data-v="${_esc(s)}" onchange="_ec_toggleSeminarFilter(this.dataset.v, this.checked)" style="margin:0;">
            <span>${_esc(s)} <span style="color:var(--muted); font-size:11px;">(${count})</span></span>
          </label>`;
        }).join('')}
      </div>
    </div>
  `;

  const filtersHtml = `
    <div style="background:#f0f9ff; border:1px solid #bae6fd; border-radius:8px; padding:8px 12px;">
      <div style="font-size:12px; font-weight:600; color:var(--deep); margin-bottom:6px;">סנן לפי סטטוס:</div>
      <div style="display:flex; flex-wrap:wrap; gap:4px;">
        ${allStatuses.map(s => {
          const checked = EC_STATE.statusFilters.includes(s);
          return `<label style="display:inline-flex; align-items:center; gap:4px; padding:3px 8px; background:white; border-radius:6px; border:1px solid var(--border); cursor:pointer; font-size:12px; ${checked ? 'border-color:var(--accent); background:#dbeafe;' : ''}">
            <input type="checkbox" ${checked ? 'checked' : ''} data-v="${_esc(s)}" onchange="_ec_toggleStatusFilter(this.dataset.v, this.checked)" style="margin:0;">
            <span>${_esc(s)}</span>
          </label>`;
        }).join('')}
      </div>
    </div>
    ${seminarFilterHtml}
  `;
  document.getElementById('ec_recip_filter').innerHTML = filtersHtml;

  // כל בת עם email = נמען. אם אין email — בנפרד.
  const list = document.getElementById('ec_recip_list');
  if (matchingGirls.length === 0) {
    list.innerHTML = `<div style="color:var(--muted); text-align:center; padding:30px;">לא נמצאו בנות עם הסינונים שנבחרו.</div>`;
    EC_STATE.recipients = [];
    EC_STATE._parentSel = new Set();
    EC_STATE._parentGirls = [];
    _ec_updateRecipientCount();
    return;
  }

  // ברירת מחדל — כל הבנות הגלויות מסומנות. במוד שליחה — רק עם מייל; במוד הדפסה — כולן.
  // **כלל יסוד: מה שלא גלוי — לא נבחר ולא נשלח/נדפס.** כל שינוי סינון מאפס בחירה.
  const _printMode = (EC_STATE.mode === 'print');
  if (!EC_STATE._parentSel) {
    const pool = _printMode ? matchingGirls : matchingGirls.filter(g => g.email);
    EC_STATE._parentSel = new Set(pool.map(g => g.id));
  } else {
    // קיים — סנן רק את הגלויים (נקנה שמסתננת מגנה מבחירות "מתות")
    const visibleIds = new Set(matchingGirls.map(g => g.id));
    const cleaned = new Set();
    EC_STATE._parentSel.forEach(id => { if (visibleIds.has(id)) cleaned.add(id); });
    EC_STATE._parentSel = cleaned;
  }

  // פורמט תאריך + שעה (לטולטיפ)
  function _fmtSent(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return d.toLocaleDateString('he-IL', { day:'2-digit', month:'2-digit', year:'2-digit' }) + ' ' +
           d.toLocaleTimeString('he-IL', { hour:'2-digit', minute:'2-digit' });
  }

  function buildRows() {
    const _q = (EC_STATE._parentSearch || '').trim().toLowerCase();
    const _visible = _q
      ? matchingGirls.filter(g => `${g.first_name || ''} ${g.family_name || ''}`.trim().toLowerCase().includes(_q))
      : matchingGirls;
    // עדכון ספירה בכותרת אם קיימת ב-DOM
    const _countEl = document.getElementById('ec_parent_sel_count');
    if (_countEl) _countEl.textContent = `${EC_STATE._parentSel.size}/${_visible.length} נבחרו`;
    if (!_visible.length) {
      return `<tr><td colspan="4" style="padding:14px; text-align:center; color:var(--muted); font-size:12px;">אין בנות שתואמות לחיפוש</td></tr>`;
    }
    return _visible.map(g => {
      const fullName = `${g.first_name || ''} ${g.family_name || ''}`.trim();
      const hasEmail = !!g.email;
      const addrStreet = (g.address_street || '').trim();
      const addrNumber = (g.address_number || '').trim();
      const addrText = (addrStreet || addrNumber) ? `${addrStreet} ${addrNumber}`.trim() : '';
      const hasAddress = !!addrText;
      const isSelected = EC_STATE._parentSel.has(g.id);
      const seminarText = g.placement_seminar || '—';
      const alreadySent = !!g.parent_letter_sent_at;
      // צבע רקע: עדיפות לאדום אם קיבלה כבר; אחרת — תכלת כשמסומנת
      const bg = alreadySent
        ? (isSelected ? '#fecaca' : '#fee2e2')   // אדום עז יותר אם גם נבחרה
        : (isSelected ? '#dbeafe' : 'white');
      const sentTip = alreadySent ? `title="קיבלה מכתב: ${_fmtSent(g.parent_letter_sent_at)}"` : '';
      const sentBadge = alreadySent ? ` <span style="color:#dc2626; font-size:11px; font-weight:600;" ${sentTip}>✉ נשלח</span>` : '';
      // checkbox: במוד הדפסה — תמיד פעיל; במוד שליחה — מושבת אם אין מייל.
      const cbDisabled = _printMode ? '' : (!hasEmail ? 'disabled' : '');
      // עמודה אחרונה: במוד שליחה = מייל; במוד הדפסה = כתובת.
      const lastCell = _printMode
        ? `<td style="padding:4px 8px; font-size:12px; ${hasAddress ? '' : 'color:var(--bad);'}">${hasAddress ? _esc(addrText) : '⛔ ללא כתובת'}</td>`
        : `<td style="padding:4px 8px; font-size:12px; ${hasEmail ? '' : 'color:var(--bad);'}">${hasEmail ? _emailHtml(g.email) : '⛔ ללא מייל'}</td>`;
      return `
        <tr style="background:${bg};">
          <td style="padding:4px 8px; text-align:center; width:28px;">
            <input type="checkbox" ${isSelected ? 'checked' : ''} ${cbDisabled}
              data-gid="${g.id}" class="ec_parent_cb">
          </td>
          <td style="padding:4px 8px;">${_esc(fullName)}${sentBadge}</td>
          <td style="padding:4px 8px; color:var(--muted); font-size:12px;">${_esc(seminarText)}</td>
          ${lastCell}
        </tr>
      `;
    }).join('');
  }

  EC_STATE._parentGirls = matchingGirls;

  // ספירת בנות שכבר קיבלו מכתב (להודעה למעלה)
  const alreadySentCount = matchingGirls.filter(g => g.parent_letter_sent_at).length;
  const sentNoticeHtml = alreadySentCount === 0 ? '' : `
    <div style="background:#fef2f2; border:1px solid #fecaca; border-radius:6px; padding:6px 10px; margin-bottom:8px; font-size:12px; color:#991b1b; display:flex; align-items:center; gap:6px;">
      <span style="font-size:14px;">⚠</span>
      <span><b>${alreadySentCount}</b> ${alreadySentCount === 1 ? 'בת' : 'בנות'} מסומנות באדום — כבר נשלח אליהן מכתב.
      <span style="color:#7f1d1d; font-weight:400;">(בריחוף תראה תאריך + שעה. אפשר להמשיך ולסמן אותן אם רוצים לשלוח שוב.)</span></span>
    </div>
  `;

  list.innerHTML = `
    ${sentNoticeHtml}
    <input type="text" id="ec_parent_search" placeholder="🔍 חיפוש שם בת..." value="${_esc(EC_STATE._parentSearch || '')}"
      style="width:100%; padding:6px 10px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:13px; margin-bottom:6px;">
    <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px; flex-wrap:wrap;">
      <span style="font-size:12px; color:var(--muted);">בחירת בנות:</span>
      <button class="mini-btn" onclick="_ec_setAllGirls(true)" style="padding:2px 8px; font-size:11px;">בחר הכל</button>
      <button class="mini-btn" onclick="_ec_setAllGirls(false)" style="padding:2px 8px; font-size:11px;">נקה הכל</button>
      <span style="font-size:11px; color:var(--muted); margin-right:auto;" id="ec_parent_sel_count">${EC_STATE._parentSel.size}/${matchingGirls.length} נבחרו</span>
    </div>
    <table style="width:100%; border-collapse:collapse; font-size:13px;">
      <thead>
        <tr style="background:#eff6ff;">
          <th style="padding:6px 8px; width:28px;"><input type="checkbox" id="ec_parent_all"></th>
          <th style="padding:6px 8px; text-align:right; cursor:pointer; user-select:none;" onclick="_ec_setParentSort('family_name')" title="לחץ למיון לפי שם תלמידה">
            שם תלמידה${_sort.field === 'family_name' ? (_sort.dir === 1 ? ' ▲' : ' ▼') : ''}
          </th>
          <th style="padding:6px 8px; text-align:right; cursor:pointer; user-select:none;" onclick="_ec_setParentSort('placement_seminar')" title="לחץ למיון לפי סמינר">
            סמינר${_sort.field === 'placement_seminar' ? (_sort.dir === 1 ? ' ▲' : ' ▼') : ''}
          </th>
          <th style="padding:6px 8px; text-align:right; cursor:pointer; user-select:none;" onclick="_ec_setParentSort('${_printMode ? 'address' : 'email'}')" title="לחץ למיון">
            ${_printMode ? 'כתובת' : 'מייל'}${(_sort.field === (_printMode ? 'address' : 'email')) ? (_sort.dir === 1 ? ' ▲' : ' ▼') : ''}
          </th>
        </tr>
      </thead>
      <tbody id="ec_parent_rows">${buildRows()}</tbody>
    </table>
  `;

  function refreshRows() {
    document.getElementById('ec_parent_rows').innerHTML = buildRows();
    bindCbs();
    _ec_syncParentRecipients();
  }
  function bindCbs() {
    document.querySelectorAll('.ec_parent_cb').forEach(cb => {
      cb.onchange = () => {
        const gid = parseInt(cb.dataset.gid, 10);
        if (cb.checked) EC_STATE._parentSel.add(gid);
        else EC_STATE._parentSel.delete(gid);
        refreshRows();
      };
    });
  }
  document.getElementById('ec_parent_all').onchange = (e) => {
    const all = e.target.checked;
    const _q = (EC_STATE._parentSearch || '').trim().toLowerCase();
    const _visible = _q
      ? matchingGirls.filter(g => `${g.first_name || ''} ${g.family_name || ''}`.trim().toLowerCase().includes(_q))
      : matchingGirls;
    _visible.forEach(g => {
      // במוד הדפסה: בחר/נקה את כולן. במוד שליחה: רק עם מייל.
      if (_printMode || g.email) {
        if (all) EC_STATE._parentSel.add(g.id);
        else EC_STATE._parentSel.delete(g.id);
      }
    });
    refreshRows();
  };
  // חיפוש חופשי לפי שם — מעדכן state ומרענן רק את שורות הטבלה (focus נשמר)
  const _searchInput = document.getElementById('ec_parent_search');
  if (_searchInput) _searchInput.oninput = (e) => {
    EC_STATE._parentSearch = e.target.value;
    refreshRows();
  };
  bindCbs();
  _ec_syncParentRecipients();
}

function _ec_syncParentRecipients() {
  const girls = EC_STATE._parentGirls || [];
  const sel = EC_STATE._parentSel || new Set();
  const printMode = (EC_STATE.mode === 'print');
  // במוד שליחה — דורש מייל. במוד הדפסה — כל הנבחרות כולל בלי מייל.
  EC_STATE.recipients = girls.filter(g => sel.has(g.id) && (printMode || g.email)).map(g => {
    const fullName = `${g.first_name || ''} ${g.family_name || ''}`.trim();
    const seminarName = g.placement_seminar || '';
    const seminar = (DATA.seminars || []).find(s => s.name === seminarName);
    const rec = {
      kind: 'parents',
      ref_id: g.id,
      email: g.email || null,
      display_name: 'הורי ' + fullName,
      // האם ההורים פנו לוועדה — קובע איזו תבנית פיזית תיווצר (parents / parents_no_inquiry)
      inquiry_made: !!g.inquiry_made,
      // שדות כתובת — לשימוש מדבקות / זיהוי "ללא כתובת" במוד הדפסה
      family_name: g.family_name || '',
      address_street: g.address_street || '',
      address_number: g.address_number || '',
      city: g.city || '',   // ריק = ריק; לא ממציאים 'ביתר עילית'
      letter_data: {
        girl_full_name: fullName,
        parent_email: g.email || '',
        seminar_name: seminarName,
        seminar_code: seminar ? seminar.institution_code : '',
        school_year: ((SEASONS.find(s => s.id === CURRENT_SEASON_ID) || {}).name) || 'תשפ"ז',
        letter_date: EC_STATE.letterDate,
      },
    };
    // "שלח העתק לסמינר": לכל בת — העתק למיילי הסמינר שלה (ראשי+משרד+נוסף), כ-CC או BCC.
    if (EC_STATE.copyToSeminar !== 'off' && seminar) {
      const semEmails = [seminar.contact_email, seminar.office_email, seminar.secondary_email].filter(Boolean);
      if (semEmails.length) {
        if (EC_STATE.copyToSeminar === 'cc')      rec.cc_emails  = semEmails.map(e => ({ email: e, label: 'סמינר', enabled: true }));
        else if (EC_STATE.copyToSeminar === 'bcc') rec.bcc_emails = semEmails;
      }
    }
    return rec;
  });
  _ec_updateRecipientCount();
}

// התראה במכתב הורים: בנות שלסמינר שלהן אין מייל — לא יישלח עבורן עותק לסמינר.
function _ec_updateCopySeminarWarn() {
  const el = document.getElementById('ec_copysem_warn');
  if (!el) return;
  if (EC_STATE.copyToSeminar === 'off') { el.innerHTML = ''; return; }
  const field = EC_STATE.copyToSeminar === 'cc' ? 'cc_emails' : 'bcc_emails';
  const bad = (EC_STATE.recipients || []).filter(r => r.kind === 'parents' && !(r[field] && r[field].length));
  if (!bad.length) {
    el.innerHTML = '<span style="color:#065f46; font-size:12px;">✓ לכל הבנות נמצא מייל סמינר.</span>';
    return;
  }
  const names = bad.map(r => `${(r.letter_data && r.letter_data.girl_full_name) || ''} (${(r.letter_data && r.letter_data.seminar_name) || 'ללא סמינר'})`).join(', ');
  el.innerHTML = `<span style="color:#b45309; font-size:12px;">⚠ ${bad.length} בנות — לסמינר שלהן אין מייל, לא יישלח עבורן עותק: ${_esc(names)}</span>`;
}

function _ec_toggleStatusFilter(status, checked) {
  if (checked) {
    if (!EC_STATE.statusFilters.includes(status)) EC_STATE.statusFilters.push(status);
  } else {
    EC_STATE.statusFilters = EC_STATE.statusFilters.filter(s => s !== status);
  }
  // שינוי סטטוס משנה את רשימת הסמינרים — אתחל גם פילטר סמינר וגם בחירה
  EC_STATE._parentSemSet = null;
  EC_STATE._parentSel = null;
  _ec_renderParentsRecipients();
}

// === פילטר סמינר (בחירה מרובה) ===
function _ec_toggleSeminarFilter(seminar, checked) {
  if (!EC_STATE._parentSemSet) EC_STATE._parentSemSet = new Set();
  if (checked) EC_STATE._parentSemSet.add(seminar);
  else         EC_STATE._parentSemSet.delete(seminar);
  // שינוי סינון מאפס בחירה (כלל: מה שלא גלוי — לא נשלח)
  EC_STATE._parentSel = null;
  _ec_renderParentsRecipients();
}

function _ec_setAllSeminars(on) {
  // בחר/נקה את כל הסמינרים האפשריים (לפי הסטטוס הנוכחי)
  const afterStatus = (ROWS || []).filter(r => EC_STATE.statusFilters.includes(r.placement_status));
  const seminarOptions = [...new Set(afterStatus.map(g => g.placement_seminar).filter(Boolean))];
  EC_STATE._parentSemSet = on ? new Set(seminarOptions) : new Set();
  EC_STATE._parentSel = null;
  _ec_renderParentsRecipients();
}

// === בחירה מרובה של בנות ===
function _ec_setAllGirls(on) {
  // במוד שליחה: רק עם מייל. במוד הדפסה: כולן.
  // אם פעיל חיפוש — פועל רק על הגלויות. אחרת — על כולן.
  const girls = EC_STATE._parentGirls || [];
  const printMode = (EC_STATE.mode === 'print');
  const _q = (EC_STATE._parentSearch || '').trim().toLowerCase();
  const visible = _q
    ? girls.filter(g => `${g.first_name || ''} ${g.family_name || ''}`.trim().toLowerCase().includes(_q))
    : girls;
  if (!EC_STATE._parentSel) EC_STATE._parentSel = new Set();
  if (on) {
    visible.forEach(g => { if (printMode || g.email) EC_STATE._parentSel.add(g.id); });
  } else {
    if (_q) visible.forEach(g => EC_STATE._parentSel.delete(g.id));
    else    EC_STATE._parentSel = new Set();
  }
  _ec_renderParentsRecipients();
}

// === מיון לפי לחיצה על כותרת עמודה (parents picker) ===
// קליק חוזר על אותה כותרת — היפוך כיוון.
function _ec_setParentSort(field) {
  const s = EC_STATE._parentSort || { field: 'family_name', dir: 1 };
  if (s.field === field) s.dir = -s.dir;
  else { s.field = field; s.dir = 1; }
  EC_STATE._parentSort = s;
  _ec_renderParentsRecipients();
}

// === החלפת מוד (שליחה/הדפסה) — מאפס בחירות כי ברירת המחדל שונה בכל מוד ===
function _ec_setMode(newMode) {
  if (EC_STATE.mode === newMode) return;
  EC_STATE.mode = newMode;
  EC_STATE._parentSel = null;
  EC_STATE._semSel = null;
  _ec_renderStep();
}

// === Recipients for seminar template ===
async function _ec_renderSeminarRecipients() {
  const filtersHtml = `
    <div style="background:#f0f9ff; border:1px solid #bae6fd; border-radius:8px; padding:8px 12px;">
      <div style="font-size:12px; font-weight:600; color:var(--deep); margin-bottom:6px;">סנן בנות לפי סטטוס שיבוץ:</div>
      <div style="display:flex; flex-wrap:wrap; gap:4px;">
        ${(ENUM_STATUS || []).map(s => {
          const checked = EC_STATE.statusFilters.includes(s);
          return `<label style="display:inline-flex; align-items:center; gap:4px; padding:3px 8px; background:white; border-radius:6px; border:1px solid var(--border); cursor:pointer; font-size:12px; ${checked ? 'border-color:var(--accent); background:#dbeafe;' : ''}">
            <input type="checkbox" ${checked ? 'checked' : ''} data-v="${_esc(s)}" onchange="_ec_toggleStatusFilterSem(this.dataset.v, this.checked)" style="margin:0;">
            <span>${_esc(s)}</span>
          </label>`;
        }).join('')}
      </div>
    </div>
  `;
  document.getElementById('ec_recip_filter').innerHTML = filtersHtml;

  // קבץ בנות לפי סמינר (לפי placement_seminar)
  const matchingGirls = (ROWS || []).filter(r => EC_STATE.statusFilters.includes(r.placement_status));
  const bySeminar = {};
  for (const g of matchingGirls) {
    const semName = g.placement_seminar;
    if (!semName) continue;
    if (!bySeminar[semName]) bySeminar[semName] = [];
    bySeminar[semName].push(g);
  }
  const seminarsWithGirls = Object.keys(bySeminar).sort((a, b) => HE_CMP(a, b));

  const list = document.getElementById('ec_recip_list');
  if (!seminarsWithGirls.length) {
    list.innerHTML = `<div style="color:var(--muted); text-align:center; padding:30px;">לא נמצאו סמינרים עם בנות בסטטוסים שנבחרו.</div>`;
    EC_STATE.recipients = [];
    _ec_updateRecipientCount();
    return;
  }

  EC_STATE._semData = { bySeminar, seminarsWithGirls };
  // ברירת מחדל: ריק. בשליחה — בחירה יחידה (radio). בהדפסה — בחירה מרובה (checkbox).
  if (!EC_STATE._semSel) EC_STATE._semSel = new Set();

  const _semPrintMode = (EC_STATE.mode === 'print');

  function buildSeminarRows() {
    return seminarsWithGirls.map(name => {
      const sem = (DATA.seminars || []).find(s => s.name === name);
      const hasEmail = !!(sem && sem.contact_email);
      const isSelected = EC_STATE._semSel.has(name);
      const girls = bySeminar[name];
      const ccCount = sem ? [sem.office_email, sem.secondary_email].filter(Boolean).length : 0;
      // במוד הדפסה: checkboxes רב-בחירה, אין disabled. במוד שליחה: radio יחיד, disabled אם אין מייל.
      const inputType = _semPrintMode ? 'checkbox' : 'radio';
      const cbDisabled = _semPrintMode ? '' : (!hasEmail ? 'disabled' : '');
      const rowCursor  = (_semPrintMode || hasEmail) ? 'pointer' : 'not-allowed';
      return `
        <tr style="background:${isSelected ? '#dbeafe' : 'white'}; cursor:${rowCursor};" data-sname="${_esc(name)}" class="ec_sem_row">
          <td style="padding:5px 8px; text-align:center; width:28px;">
            <input type="${inputType}" name="ec_sem_pick" ${isSelected ? 'checked' : ''} ${cbDisabled}
              data-sname="${_esc(name)}" class="ec_sem_radio">
          </td>
          <td style="padding:5px 8px;">${_esc(name)}</td>
          <td style="padding:5px 8px; text-align:center; color:var(--accent); font-weight:600;">${girls.length}</td>
          <td style="padding:5px 8px; font-size:12px; ${hasEmail ? '' : 'color:var(--bad);'}">
            ${hasEmail ? _emailHtml(sem.contact_email) : '⛔ אין מייל ראשי'}${ccCount ? ` <span style="color:var(--muted);">+${ccCount} CC</span>` : ''}
          </td>
        </tr>
      `;
    }).join('');
  }

  const _semTipHtml = _semPrintMode
    ? `<div style="background:#dbeafe; border:1px solid #93c5fd; border-radius:6px; padding:6px 10px; font-size:11px; color:#1e40af; margin-bottom:6px;">
         💡 לכל סמינר נבחר ייווצר PDF נפרד עם רשימת הבנות שלו. אפשר לבחור כמה שתרצה.
       </div>
       <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px; flex-wrap:wrap;">
         <span style="font-size:12px; color:var(--muted);">בחירת סמינרים:</span>
         <button class="mini-btn" onclick="_ec_setAllSems(true)" style="padding:2px 8px; font-size:11px;">בחר הכל</button>
         <button class="mini-btn" onclick="_ec_setAllSems(false)" style="padding:2px 8px; font-size:11px;">נקה הכל</button>
         <span style="font-size:11px; color:var(--muted); margin-right:auto;">${EC_STATE._semSel.size}/${seminarsWithGirls.length} נבחרו</span>
       </div>`
    : `<div style="background:#fef9c3; border:1px solid #fde047; border-radius:6px; padding:6px 10px; font-size:11px; color:#854d0e; margin-bottom:6px;">
         💡 שליחה לסמינר אחד בכל פעם — למניעת בלבול. כדי לשלוח ליותר מאחד, פשוט תפעיל את התהליך בשנית.
       </div>`;

  list.innerHTML = `
    ${_semTipHtml}
    <table style="width:100%; border-collapse:collapse; font-size:13px;">
      <thead>
        <tr style="background:#eff6ff;">
          <th style="padding:6px 8px; width:28px;"></th>
          <th style="padding:6px 8px; text-align:right;">סמינר</th>
          <th style="padding:6px 8px; text-align:center; width:60px;">בנות</th>
          <th style="padding:6px 8px; text-align:right;">איש קשר</th>
        </tr>
      </thead>
      <tbody id="ec_sem_rows">${buildSeminarRows()}</tbody>
    </table>
  `;
  function refresh() {
    document.getElementById('ec_sem_rows').innerHTML = buildSeminarRows();
    bindEvents();
    _ec_syncSeminarRecipients();
  }
  function bindEvents() {
    document.querySelectorAll('.ec_sem_radio').forEach(rb => {
      rb.onchange = () => {
        if (_semPrintMode) {
          if (rb.checked) EC_STATE._semSel.add(rb.dataset.sname);
          else            EC_STATE._semSel.delete(rb.dataset.sname);
        } else {
          EC_STATE._semSel = new Set([rb.dataset.sname]);
        }
        refresh();
      };
    });
    document.querySelectorAll('.ec_sem_row').forEach(row => {
      row.onclick = (e) => {
        if (e.target.tagName === 'INPUT') return;
        const name = row.dataset.sname;
        if (_semPrintMode) {
          if (EC_STATE._semSel.has(name)) EC_STATE._semSel.delete(name);
          else                            EC_STATE._semSel.add(name);
        } else {
          const sem = (DATA.seminars || []).find(s => s.name === name);
          if (!sem || !sem.contact_email) return;  // disabled
          EC_STATE._semSel = new Set([name]);
        }
        refresh();
      };
    });
  }
  bindEvents();
  _ec_syncSeminarRecipients();
}

function _ec_syncSeminarRecipients() {
  const { bySeminar, seminarsWithGirls } = EC_STATE._semData || {};
  if (!seminarsWithGirls) return;
  const sel = EC_STATE._semSel || new Set();
  const printMode = (EC_STATE.mode === 'print');
  const out = [];
  seminarsWithGirls.forEach(name => {
    if (!sel.has(name)) return;
    const sem = (DATA.seminars || []).find(s => s.name === name);
    if (!sem) return;
    // במוד שליחה — חובה מייל ראשי. במוד הדפסה — אין דרישת מייל.
    if (!printMode && !sem.contact_email) return;
    const girls = bySeminar[name].map(g => ({
      id: g.id,  // נדרש ל-girl_ids ביומן השליחה (email_send_log)
      national_id: g.national_id, family_name: g.family_name, first_name: g.first_name,
      source_school: g.source_school_name || '',
    }));
    const contactFull = `${sem.contact_title || ''} ${sem.contact_name || ''}`.trim();
    // CC אוטומטי: מייל משרד + מייל נוסף (אם קיימים) — עם תוויות + ברירת מחדל enabled=true
    const ccFromSeminar = [];
    if (sem.office_email)    ccFromSeminar.push({ email: sem.office_email,    label: 'מייל משרד', enabled: true });
    if (sem.secondary_email) ccFromSeminar.push({ email: sem.secondary_email, label: 'מייל נוסף', enabled: true });
    out.push({
      kind: 'seminar', ref_id: sem.id, email: sem.contact_email || null,
      cc_emails: ccFromSeminar,  // יתווסף ל־CC הגלובלי בעת השליחה
      display_name: `${name} — ${contactFull || sem.contact_email || '—'}`,
      letter_data: {
        contact_full: contactFull, seminar_name: name,
        school_year: ((SEASONS.find(s => s.id === CURRENT_SEASON_ID) || {}).name) || 'תשפ"ז',
        letter_date: EC_STATE.letterDate, girls,
      },
    });
  });
  EC_STATE.recipients = out;
  _ec_updateRecipientCount();
}

function _ec_toggleStatusFilterSem(status, checked) {
  if (checked) {
    if (!EC_STATE.statusFilters.includes(status)) EC_STATE.statusFilters.push(status);
  } else {
    EC_STATE.statusFilters = EC_STATE.statusFilters.filter(s => s !== status);
  }
  EC_STATE._semSel = null;
  _ec_renderSeminarRecipients();
}

// === בחר הכל / נקה הכל סמינרים (רלוונטי רק במוד הדפסה) ===
function _ec_setAllSems(on) {
  const { seminarsWithGirls } = EC_STATE._semData || {};
  if (!seminarsWithGirls) return;
  EC_STATE._semSel = on ? new Set(seminarsWithGirls) : new Set();
  _ec_renderSeminarRecipients();
}

// ערך סנטינל ל"בנות ללא סטטוס שיבוץ" בסינון בוחר מוסד יסודי.
const EC_STATUS_EMPTY = '__ריק__';
// שם תצוגה למוסד יסודי במכתב/בוחר: 'שם שימושי' אם קיים, אחרת השם הרגיל.
function _ec_schoolDispName(s) { return (s && (s.usable_name || s.name)) || '—'; }

async function _ec_renderSchoolRecipients() {
  // סינון בנות לפי סטטוס שיבוץ (זהה לסמינר)
  const _emptyChecked = EC_STATE.statusFilters.includes(EC_STATUS_EMPTY);
  const filtersHtml = `
    <div style="background:#f0f9ff; border:1px solid #bae6fd; border-radius:8px; padding:8px 12px;">
      <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px; flex-wrap:wrap;">
        <span style="font-size:12px; font-weight:600; color:var(--deep);">סנן בנות לפי סטטוס שיבוץ:</span>
        <button class="mini-btn" onclick="_ec_setAllStatusSchool(true)" style="padding:2px 8px; font-size:11px;">בחר הכל</button>
        <button class="mini-btn" onclick="_ec_setAllStatusSchool(false)" style="padding:2px 8px; font-size:11px;">נקה</button>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:4px;">
        ${(ENUM_STATUS || []).map(s => {
          const checked = EC_STATE.statusFilters.includes(s);
          return `<label style="display:inline-flex; align-items:center; gap:4px; padding:3px 8px; background:white; border-radius:6px; border:1px solid var(--border); cursor:pointer; font-size:12px; ${checked ? 'border-color:var(--accent); background:#dbeafe;' : ''}">
            <input type="checkbox" ${checked ? 'checked' : ''} data-v="${_esc(s)}" onchange="_ec_toggleStatusFilterSchool(this.dataset.v, this.checked)" style="margin:0;">
            <span>${_esc(s)}</span>
          </label>`;
        }).join('')}
        <label style="display:inline-flex; align-items:center; gap:4px; padding:3px 8px; background:white; border-radius:6px; border:1px dashed var(--muted); cursor:pointer; font-size:12px; ${_emptyChecked ? 'border-color:var(--accent); background:#dbeafe;' : ''}">
          <input type="checkbox" ${_emptyChecked ? 'checked' : ''} onchange="_ec_toggleStatusFilterSchool('${EC_STATUS_EMPTY}', this.checked)" style="margin:0;">
          <span>(ללא סטטוס)</span>
        </label>
      </div>
    </div>
  `;
  document.getElementById('ec_recip_filter').innerHTML = filtersHtml;

  // מוסדות יסודי מסומנים בלבד, ממופתחים לפי סמל מוסד
  const elementaryByCode = {};
  (DATA.source_schools || []).forEach(s => {
    if (s.is_elementary && s.institution_code != null && String(s.institution_code).trim() !== '')
      elementaryByCode[String(s.institution_code).trim()] = s;
  });

  // קבץ בנות (בסטטוסים שנבחרו) לפי סמל המוסד שלהן — רק למוסדות יסודי מסומנים.
  // רק משובצות (יש סמינר). סטטוס ריק נכלל אם '(ללא סטטוס)' מסומן.
  const _wantEmpty = EC_STATE.statusFilters.includes(EC_STATUS_EMPTY);
  const matchingGirls = (ROWS || []).filter(r => {
    if (!r.placement_seminar || !String(r.placement_seminar).trim()) return false;
    return r.placement_status ? EC_STATE.statusFilters.includes(r.placement_status) : _wantEmpty;
  });
  const byCode = {};
  for (const g of matchingGirls) {
    const code = (g.source_school_code != null ? String(g.source_school_code).trim() : '');
    if (!code || !elementaryByCode[code]) continue;
    (byCode[code] = byCode[code] || []).push(g);
  }
  const codes = Object.keys(byCode).sort((a, b) =>
    HE_CMP(_ec_schoolDispName(elementaryByCode[a]), _ec_schoolDispName(elementaryByCode[b])));

  const list = document.getElementById('ec_recip_list');
  if (!codes.length) {
    list.innerHTML = `<div style="color:var(--muted); text-align:center; padding:30px;">לא נמצאו מוסדות יסודי <b>מסומנים</b> עם בנות בסטטוסים שנבחרו.<br><span style="font-size:12px;">(ודא ש'מוסד יסודי' מסומן ב'רשימות → מוסדות'.)</span></div>`;
    EC_STATE.recipients = [];
    _ec_updateRecipientCount();
    return;
  }

  EC_STATE._schoolData = { byCode, codes, elementaryByCode };
  if (!EC_STATE._schoolSel) EC_STATE._schoolSel = new Set();

  const _printMode = (EC_STATE.mode === 'print');

  function buildSchoolRows() {
    return codes.map(code => {
      const s = elementaryByCode[code];
      const hasEmail = !!s.contact_email;
      const isSelected = EC_STATE._schoolSel.has(code);
      const girls = byCode[code];
      const ccCount = [s.office_email, s.secondary_email].filter(Boolean).length;
      const inputType = _printMode ? 'checkbox' : 'radio';
      const cbDisabled = _printMode ? '' : (!hasEmail ? 'disabled' : '');
      const rowCursor  = (_printMode || hasEmail) ? 'pointer' : 'not-allowed';
      return `
        <tr style="background:${isSelected ? '#dbeafe' : 'white'}; cursor:${rowCursor};" data-code="${_esc(code)}" class="ec_school_row">
          <td style="padding:5px 8px; text-align:center; width:28px;">
            <input type="${inputType}" name="ec_school_pick" ${isSelected ? 'checked' : ''} ${cbDisabled}
              data-code="${_esc(code)}" class="ec_school_radio">
          </td>
          <td style="padding:5px 8px;">${_esc(_ec_schoolDispName(s))}</td>
          <td style="padding:5px 8px; text-align:center; color:var(--accent); font-weight:600;">${girls.length}</td>
          <td style="padding:5px 8px; font-size:12px; ${hasEmail ? '' : 'color:var(--bad);'}">
            ${hasEmail ? _emailHtml(s.contact_email) : '⛔ אין מייל מנהלת'}${ccCount ? ` <span style="color:var(--muted);">+${ccCount} CC</span>` : ''}
          </td>
        </tr>
      `;
    }).join('');
  }

  const _tipHtml = _printMode
    ? `<div style="background:#dbeafe; border:1px solid #93c5fd; border-radius:6px; padding:6px 10px; font-size:11px; color:#1e40af; margin-bottom:6px;">
         💡 לכל מוסד נבחר ייווצר PDF נפרד עם רשימת הבנות שלו. אפשר לבחור כמה שתרצה.
       </div>
       <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px; flex-wrap:wrap;">
         <span style="font-size:12px; color:var(--muted);">בחירת מוסדות:</span>
         <button class="mini-btn" onclick="_ec_setAllSchools(true)" style="padding:2px 8px; font-size:11px;">בחר הכל</button>
         <button class="mini-btn" onclick="_ec_setAllSchools(false)" style="padding:2px 8px; font-size:11px;">נקה הכל</button>
         <span style="font-size:11px; color:var(--muted); margin-right:auto;">${EC_STATE._schoolSel.size}/${codes.length} נבחרו</span>
       </div>`
    : `<div style="background:#fef9c3; border:1px solid #fde047; border-radius:6px; padding:6px 10px; font-size:11px; color:#854d0e; margin-bottom:6px;">
         💡 שליחה למוסד אחד בכל פעם — למניעת בלבול. כדי לשלוח ליותר מאחד, פשוט תפעיל את התהליך בשנית.
       </div>`;

  list.innerHTML = `
    ${_tipHtml}
    <table style="width:100%; border-collapse:collapse; font-size:13px;">
      <thead>
        <tr style="background:#eff6ff;">
          <th style="padding:6px 8px; width:28px;"></th>
          <th style="padding:6px 8px; text-align:right;">מוסד יסודי</th>
          <th style="padding:6px 8px; text-align:center;">בנות</th>
          <th style="padding:6px 8px; text-align:right;">מייל מנהלת</th>
        </tr>
      </thead>
      <tbody id="ec_school_rows">${buildSchoolRows()}</tbody>
    </table>
  `;
  function refresh() {
    document.getElementById('ec_school_rows').innerHTML = buildSchoolRows();
    bindEvents();
    _ec_syncSchoolRecipients();
  }
  function bindEvents() {
    document.querySelectorAll('.ec_school_radio').forEach(rb => {
      rb.onchange = () => {
        if (_printMode) {
          if (rb.checked) EC_STATE._schoolSel.add(rb.dataset.code);
          else            EC_STATE._schoolSel.delete(rb.dataset.code);
        } else {
          EC_STATE._schoolSel = new Set([rb.dataset.code]);
        }
        refresh();
      };
    });
    document.querySelectorAll('.ec_school_row').forEach(row => {
      row.onclick = (e) => {
        if (e.target.tagName === 'INPUT') return;
        const code = row.dataset.code;
        if (_printMode) {
          if (EC_STATE._schoolSel.has(code)) EC_STATE._schoolSel.delete(code);
          else                               EC_STATE._schoolSel.add(code);
        } else {
          const s = (EC_STATE._schoolData.elementaryByCode || {})[code];
          if (!s || !s.contact_email) return;  // disabled
          EC_STATE._schoolSel = new Set([code]);
        }
        refresh();
      };
    });
  }
  bindEvents();
  _ec_syncSchoolRecipients();
}

function _ec_syncSchoolRecipients() {
  const { byCode, codes, elementaryByCode } = EC_STATE._schoolData || {};
  if (!codes) return;
  const sel = EC_STATE._schoolSel || new Set();
  const printMode = (EC_STATE.mode === 'print');
  const out = [];
  codes.forEach(code => {
    if (!sel.has(code)) return;
    const s = elementaryByCode[code];
    if (!s) return;
    // במוד שליחה — חובה מייל מנהלת. במוד הדפסה — אין דרישת מייל.
    if (!printMode && !s.contact_email) return;
    const girls = byCode[code].map(g => ({
      id: g.id, national_id: g.national_id, family_name: g.family_name, first_name: g.first_name,
      placement_seminar: g.placement_seminar || '',
    }));
    const firstName = s.contact_first_name || '';
    const lastName  = s.contact_last_name || '';
    const contactFull = `${s.contact_title || ''} ${firstName} ${lastName}`.replace(/\s+/g, ' ').trim();
    // CC אוטומטי: מייל משרד + מייל נוסף (אם קיימים) — תוויות + ברירת מחדל enabled=true
    const ccFromSchool = [];
    if (s.office_email)    ccFromSchool.push({ email: s.office_email,    label: 'מייל משרד', enabled: true });
    if (s.secondary_email) ccFromSchool.push({ email: s.secondary_email, label: 'מייל נוסף', enabled: true });
    out.push({
      kind: 'source_school', ref_id: s.id, email: s.contact_email || null,
      cc_emails: ccFromSchool,
      display_name: `${_ec_schoolDispName(s)} — ${contactFull || s.contact_email || '—'}`,
      letter_data: {
        institution_name: _ec_schoolDispName(s),
        institution_code: code,
        contact_title: s.contact_title || '',
        contact_first_name: firstName,
        contact_last_name: lastName,
        contact_full: contactFull,
        address_street: s.address_street || '',
        address_number: s.address_number || '',
        city: s.city || '',
        school_year: ((SEASONS.find(x => x.id === CURRENT_SEASON_ID) || {}).name) || 'תשפ"ז',
        letter_date: EC_STATE.letterDate,
        girls,
      },
    });
  });
  EC_STATE.recipients = out;
  _ec_updateRecipientCount();
}

function _ec_toggleStatusFilterSchool(status, checked) {
  if (checked) {
    if (!EC_STATE.statusFilters.includes(status)) EC_STATE.statusFilters.push(status);
  } else {
    EC_STATE.statusFilters = EC_STATE.statusFilters.filter(s => s !== status);
  }
  EC_STATE._schoolSel = null;
  _ec_renderSchoolRecipients();
}

// === בחר הכל / נקה הכל מוסדות (רלוונטי רק במוד הדפסה) ===
function _ec_setAllSchools(on) {
  const { codes } = EC_STATE._schoolData || {};
  if (!codes) return;
  EC_STATE._schoolSel = on ? new Set(codes) : new Set();
  _ec_renderSchoolRecipients();
}

// === בחר הכל / נקה כל סטטוסי השיבוץ (כולל "ללא סטטוס") ===
function _ec_setAllStatusSchool(on) {
  EC_STATE.statusFilters = on ? [...(ENUM_STATUS || []), EC_STATUS_EMPTY] : [];
  EC_STATE._schoolSel = null;
  _ec_renderSchoolRecipients();
}

// =============== Step 3: compose + send ===============
async function _ec_renderStep3(pop) {
  const t = EC_STATE.template;
  const count = EC_STATE.recipients.length;
  const todayIso = new Date().toISOString().substring(0, 10);
  // תצוגה בולטת של המוסד הנבחר + איש הקשר האוטומטי (לסמינר / מוסד יסודי)
  const _instKinds = (t.recipient_kind === 'seminar' || t.recipient_kind === 'source_school');
  const _recipBox = _instKinds ? `
    <div style="background:#fffbeb; border:1px solid #fcd34d; border-radius:8px; padding:10px 14px; margin-bottom:14px;">
      <div style="font-size:12px; font-weight:700; color:#92400e; margin-bottom:6px;">📬 ${EC_STATE.recipients.length > 1 ? 'המכתב יישלח אל המוסדות:' : 'המכתב יישלח אל:'}</div>
      ${EC_STATE.recipients.map(r => {
        const _inst = (r.letter_data && (r.letter_data.institution_name || r.letter_data.seminar_name)) || (r.display_name || '—');
        const _contact = (r.letter_data && r.letter_data.contact_full) || '';
        const _email = r.email || '';
        return `<div style="display:flex; flex-wrap:wrap; gap:4px 16px; align-items:center; padding:3px 0;">
          <span style="font-weight:700; color:var(--deep); font-size:14px;">🏛 ${_esc(_inst)}</span>
          <span style="color:#374151; font-size:13px;">👤 ${_contact ? _esc(_contact) : '<span style="color:#b45309;">ללא איש קשר אוטומטי</span>'}</span>
          <span style="font-size:12px; ${_email ? 'color:#065f46;' : 'color:#b45309;'}">✉ ${_email ? _emailHtml(_email) : 'אין מייל — הדפסה בלבד'}</span>
        </div>`;
      }).join('')}
    </div>
  ` : '';
  pop.innerHTML = `${_ec_stepHeader()}
    <div id="ec_body" style="padding:14px 22px; overflow-y:auto; flex:1;">
      <div style="display:flex; gap:14px; align-items:center; padding:8px 12px; background:#f0f9ff; border-radius:8px; margin-bottom:14px; flex-wrap:wrap;">
        <div><b>${_esc(t.name)}</b></div>
        <div style="color:var(--muted); font-size:13px;">→ <b style="color:var(--accent);">${count}</b> נמענים</div>
        <button class="cancel-btn" onclick="EC_STATE.step=2; _ec_renderStep();" style="padding:3px 10px; font-size:11px; margin-right:auto;">↺ ערוך נמענים</button>
      </div>
      ${EC_STATE._partialRetry ? `<div style="background:#fef3c7; border:1px solid #fcd34d; border-radius:8px; padding:8px 12px; margin-bottom:12px; font-size:13px; color:#92400e;">↩ רשימה מצומצמת: רק ${count} הנמענים שלא נשלח להם בסבב הקודם. "ערוך נמענים" מחזיר את הרשימה המלאה.</div>` : ''}

      ${_recipBox}

      <div style="display:grid; grid-template-columns: 1fr 200px; gap:10px; margin-bottom:12px;">
        <div>
          <label style="display:block; font-size:13px; font-weight:600; color:var(--deep); margin-bottom:3px;">נושא המייל</label>
          <input type="text" id="ec_subject" value="${_esc(EC_STATE.subject)}" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:14px;">
        </div>
        <div>
          <label style="display:block; font-size:13px; font-weight:600; color:var(--deep); margin-bottom:3px;">תאריך המכתב</label>
          <input type="date" id="ec_letter_date" value="${EC_STATE.letterDate ? EC_STATE.letterDate.substring(0, 10) : todayIso}" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:14px;">
        </div>
      </div>

      ${t.recipient_kind === 'source_school' ? `
      <div style="margin-bottom:12px; padding:8px 12px; background:#f0fdf4; border:1px solid #86efac; border-radius:6px;">
        <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; color:var(--deep);">
          <input type="checkbox" ${EC_STATE.useNameInitial ? 'checked' : ''} onchange="EC_STATE.useNameInitial = this.checked;" style="width:16px; height:16px; cursor:pointer;">
          <span><b>שם פרטי כאות בלבד</b> — "לכבוד גברת ר. כהן" (במקום רחל כהן)</span>
        </label>
      </div>
      ` : ''}

      <div style="margin-bottom:12px;">
        <label style="display:block; font-size:13px; font-weight:600; color:var(--deep); margin-bottom:3px;">גוף המייל (קצר — המכתב המעוצב יישלח כקובץ מצורף)</label>
        <textarea id="ec_body_text" rows="3" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:14px; resize:vertical;">${_esc(EC_STATE.bodyText == null ? EC_DEFAULT_BODY : EC_STATE.bodyText)}</textarea>
      </div>

      ${_ec_renderSeminarCcSection()}

      <div style="margin-bottom:12px;">
        <label style="display:block; font-size:13px; font-weight:600; color:var(--deep); margin-bottom:3px;">
          CC נוסף <span style="font-weight:400; color:var(--muted); font-size:11px;">(לכולם — בנוסף לאנשי קשר של הסמינר)</span>
        </label>
        <div style="display:flex; gap:6px;">
          <input type="text" id="ec_cc" value="${_esc(EC_STATE.cc)}" placeholder="email1@example.com, email2@example.com" style="flex:1; padding:8px 10px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:14px;">
          <button class="mini-btn" onclick="_ec_openCcPicker()" title="בחר מתוך רשימת אנשי קשר">📇 מאנשי קשר</button>
        </div>
        <div id="ec_cc_chips" style="margin-top:4px; min-height:18px;"></div>
      </div>

      <div style="margin-bottom:12px;">
        <label style="display:block; font-size:13px; font-weight:600; color:var(--deep); margin-bottom:3px;">
          BCC (עותק נסתר) <span style="font-weight:400; color:var(--muted); font-size:11px;">(לארכיון עירוני / אנשי קשר נוספים — מופרד בפסיק)</span>
        </label>
        <div style="display:flex; gap:6px;">
          <input type="text" id="ec_bcc" value="${_esc(EC_STATE.bcc)}" placeholder="archive@beitar.muni.il, email2@example.com" style="flex:1; padding:8px 10px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:14px;">
          <button class="mini-btn" onclick="_ec_openBccPicker()" title="בחר מתוך רשימת אנשי קשר">📇 מאנשי קשר</button>
        </div>
        <div id="ec_bcc_chips" style="margin-top:4px; min-height:18px;"></div>
      </div>

      ${t.recipient_kind === 'parents' ? `
      <div style="margin-bottom:12px; background:#f0f9ff; border:1px solid #bae6fd; border-radius:8px; padding:10px 12px;">
        <label style="display:block; font-size:13px; font-weight:600; color:var(--deep); margin-bottom:6px;">📨 שלח העתק לסמינר של כל בת</label>
        <div style="display:flex; gap:16px; align-items:center; flex-wrap:wrap; font-size:13px;">
          <label style="cursor:pointer;"><input type="radio" name="ec_copysem" value="off" ${EC_STATE.copyToSeminar === 'off' ? 'checked' : ''}> ללא</label>
          <label style="cursor:pointer;"><input type="radio" name="ec_copysem" value="cc" ${EC_STATE.copyToSeminar === 'cc' ? 'checked' : ''}> CC (גלוי להורים)</label>
          <label style="cursor:pointer;"><input type="radio" name="ec_copysem" value="bcc" ${EC_STATE.copyToSeminar === 'bcc' ? 'checked' : ''}> BCC (מוסתר)</label>
        </div>
        <div style="font-size:11px; color:var(--muted); margin-top:4px;">לכל בת יישלח עותק למיילי הסמינר שלה (ראשי + משרד + נוסף), לפי השיבוץ שלה.</div>
        <div id="ec_copysem_warn" style="margin-top:6px;"></div>
      </div>
      ` : ''}

      <!-- תוספות חד־פעמיות למכתב — לא נשמרות, מתאפסות בכל פתיחה -->
      <div style="margin-bottom:12px; padding:10px 12px; background:#fffbeb; border:1px solid #fde68a; border-radius:6px;">
        <div style="font-weight:600; color:#92400e; font-size:12px; margin-bottom:6px;">✍ תוספות חד־פעמיות למכתב (לשליחה הזו בלבד, לא נשמר)</div>
        <label style="display:block; font-size:12px; color:#92400e; margin-bottom:2px;">הערה קצרה (אחרי הטבלה / החתימה)</label>
        <input type="text" id="ec_short_note" value="${_esc(EC_STATE.shortNote)}" placeholder="לדוגמה: הרישום מתחיל בכ' אייר" style="width:100%; padding:6px 8px; border:1px solid #fcd34d; border-radius:5px; font-family:inherit; font-size:13px; margin-bottom:8px;">
        <label style="display:block; font-size:12px; color:#92400e; margin-bottom:2px;">מכתב נוסף (יודפס בעמוד נפרד עם ניירת)</label>
        <textarea id="ec_extra_letter" rows="3" placeholder="טקסט חופשי של מכתב נלווה — תנאים, מסמכים נדרשים, הזמנה לאסיפה, וכו'" style="width:100%; padding:6px 8px; border:1px solid #fcd34d; border-radius:5px; font-family:inherit; font-size:13px; resize:vertical;">${_esc(EC_STATE.extraLetter)}</textarea>
      </div>

      <div style="margin-bottom:14px; padding:10px 12px; background:#f8fafc; border:1px solid var(--border); border-radius:6px;">
        <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px;">
          <input type="checkbox" id="ec_test_mode" ${EC_STATE.testMode ? 'checked' : ''} style="width:16px; height:16px; cursor:pointer;">
          <span style="color:var(--deep);">שלח מייל נסיון <span style="font-weight:400; color:var(--muted);">(במקום לשלוח לנמענים האמיתיים)</span></span>
        </label>
        ${EC_STATE.testMode ? `
          <div style="margin-top:8px; display:flex; gap:8px; align-items:center;">
            <label style="font-size:12px; color:var(--muted); min-width:80px;">כתובת בדיקה:</label>
            <input type="email" id="ec_test_email" value="${_esc(EC_STATE.testEmail)}" placeholder="testme@gmail.com" style="flex:1; padding:6px 10px; border:1px solid var(--border); border-radius:5px; font-family:inherit; font-size:13px;">
          </div>
        ` : ''}
      </div>

      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="cancel-btn" onclick="_ec_previewFirst()">👁 תצוגה מקדימה (PDF ראשון)</button>
      </div>
    </div>
    <div style="padding:12px 22px; border-top:1px solid var(--border); display:flex; gap:8px; background:#f8fafc; flex-wrap:wrap;">
      <button class="cancel-btn" onclick="EC_STATE.step=2; _ec_renderStep();">← חזור</button>
      <button class="cancel-btn" id="ec_zip_btn" title="יורד ZIP עם PDFים — לבדיקה ויזואלית, בלי שליחה" style="background:#f0f9ff;">📦 ZIP בלבד</button>
      <button class="apply-big" id="ec_gmail_btn" style="flex:1;">
        ${EC_STATE.testMode ? '🧪 שלח מייל נסיון' : '✉ שלח מיילים'}
      </button>
    </div>
  `;
  document.getElementById('ec_zip_btn').onclick = _ec_send;
  document.getElementById('ec_gmail_btn').onclick = _ec_sendViaGmail;
  // טוגל מצב בדיקה
  const tm = document.getElementById('ec_test_mode');
  if (tm) tm.onchange = (e) => {
    EC_STATE.testMode = e.target.checked;
    localStorage.setItem('ec_test_mode', e.target.checked ? 'on' : 'off');
    _ec_renderStep();  // רינדור מחדש כדי לעדכן צבעים/כפתורים
  };
  const te = document.getElementById('ec_test_email');
  if (te) te.oninput = (e) => {
    EC_STATE.testEmail = e.target.value;
    localStorage.setItem('ec_test_email', e.target.value);
  };
  // bind inputs
  document.getElementById('ec_subject').oninput  = (e) => { EC_STATE.subject = e.target.value; };
  document.getElementById('ec_body_text').oninput = (e) => { EC_STATE.bodyText = e.target.value; };
  document.getElementById('ec_cc').oninput      = (e) => { EC_STATE.cc = e.target.value; };
  document.getElementById('ec_bcc').oninput     = (e) => { EC_STATE.bcc = e.target.value; localStorage.setItem('ec_bcc_default', e.target.value); };
  document.getElementById('ec_short_note').oninput   = (e) => { EC_STATE.shortNote = e.target.value; };
  document.getElementById('ec_extra_letter').oninput = (e) => { EC_STATE.extraLetter = e.target.value; };
  // "שלח העתק לסמינר" (מכתב הורים) — off/cc/bcc
  document.querySelectorAll('input[name="ec_copysem"]').forEach(rb => {
    rb.onchange = () => {
      EC_STATE.copyToSeminar = rb.value;
      _ec_syncParentRecipients();
      _ec_updateCopySeminarWarn();
    };
  });
  _ec_updateCopySeminarWarn();
  // checkboxes של CC מהסמינר — מעדכנים את recipient.cc_emails[i].enabled
  document.querySelectorAll('[data-sem-cc]').forEach(cb => {
    cb.onchange = () => {
      const i = parseInt(cb.dataset.semCc, 10);
      const r = EC_STATE.recipients[0];
      if (!r || !r.cc_emails || !r.cc_emails[i]) return;
      if (typeof r.cc_emails[i] === 'string') {
        r.cc_emails[i] = { email: r.cc_emails[i], enabled: cb.checked };
      } else {
        r.cc_emails[i].enabled = cb.checked;
      }
    };
  });
  _ec_renderCcChips();
  _ec_renderBccChips();
  document.getElementById('ec_letter_date').oninput = (e) => {
    EC_STATE.letterDate = e.target.value ? new Date(e.target.value).toISOString() : null;
    // עדכן מועד גם בנתוני מכתבי הסמינר (שמשתמשים בתאריך)
    EC_STATE.recipients.forEach(r => { if (r.letter_data) r.letter_data.letter_date = EC_STATE.letterDate; });
  };
}

// ====== CC מהסמינר — כל אחד עם checkbox ======
function _ec_renderSeminarCcSection() {
  // רלוונטי רק לסמינרים (single-select, אז יש בדיוק נמען אחד)
  const r = EC_STATE.recipients[0];
  if (!r || r.kind !== 'seminar') return '';
  const ccs = r.cc_emails || [];
  if (!ccs.length) return '';
  return `
    <div style="margin-bottom:12px; background:#f0f9ff; border:1px solid #bae6fd; border-radius:8px; padding:10px 12px;">
      <label style="display:block; font-size:13px; font-weight:600; color:var(--deep); margin-bottom:6px;">
        📋 כתובות CC של הסמינר <span style="font-weight:400; color:var(--muted); font-size:11px;">(הורד סימון כדי לא לכלול)</span>
      </label>
      ${ccs.map((c, i) => {
        const item = typeof c === 'string' ? { email: c, label: '', enabled: true } : c;
        return `
          <label style="display:flex; align-items:center; gap:8px; padding:4px 0; cursor:pointer; font-size:13px;">
            <input type="checkbox" ${item.enabled !== false ? 'checked' : ''} data-sem-cc="${i}" style="width:16px; height:16px;">
            <span style="color:var(--deep); min-width:75px;">${_esc(item.label || 'CC')}:</span>
            <span style="color:var(--accent);">${_emailHtml(item.email)}</span>
          </label>
        `;
      }).join('')}
    </div>
  `;
}

// ====== CC picker (מאנשי קשר כלליים) ======
async function _ec_openCcPicker() {
  document.getElementById('ec_cc_picker_scrim')?.remove();
  const { data, error } = await sb.from('contacts').select('*').eq('is_active', true).order('name');
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
  const contacts = data || [];

  const scrim = document.createElement('div');
  scrim.id = 'ec_cc_picker_scrim';
  scrim.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.55); z-index:2600; display:flex; align-items:center; justify-content:center; padding:20px;';
  scrim.onclick = (e) => { if (e.target === scrim) scrim.remove(); };

  const pop = document.createElement('div');
  pop.style.cssText = 'background:white; border-radius:12px; box-shadow:0 12px 36px rgba(0,0,0,0.3); max-width:600px; width:100%; max-height:80vh; display:flex; flex-direction:column;';

  const picked = new Set(EC_STATE.ccContacts.map(c => c.id));

  function render(filter = '') {
    const f = filter.trim().toLowerCase();
    const visible = contacts.filter(c => {
      if (!f) return true;
      return [c.title, c.name, c.role, c.email, c.notes].some(v => (v || '').toLowerCase().includes(f));
    });
    pop.innerHTML = `
      <div style="padding:14px 18px; border-bottom:1px solid var(--border);">
        <div style="font-weight:700; color:var(--deep); font-size:15px; margin-bottom:8px;">📇 בחירת אנשי קשר ל־CC</div>
        <input id="ec_cc_search" placeholder="חיפוש בשם, תפקיד, מייל..." value="${_esc(filter)}"
          style="width:100%; padding:7px 10px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:14px;">
      </div>
      <div style="padding:8px 6px; overflow-y:auto; flex:1;">
        ${visible.length === 0 ? `<div style="color:var(--muted); text-align:center; padding:20px;">אין אנשי קשר${contacts.length ? ' תואמים' : ''}.${contacts.length ? '' : ' הוסף ב"רשימות → אנשי קשר".'}</div>` :
          visible.map(c => {
            const isPicked = picked.has(c.id);
            const display = `${c.title ? c.title + ' ' : ''}${c.name}${c.role ? ' — ' + c.role : ''}`;
            return `<label style="display:flex; align-items:center; gap:10px; padding:8px 12px; cursor:pointer; border-radius:6px; ${isPicked ? 'background:#dbeafe;' : ''}"
              onmouseover="if(!this.querySelector('input').checked) this.style.background='#f0f9ff';"
              onmouseout="if(!this.querySelector('input').checked) this.style.background='';">
              <input type="checkbox" ${isPicked ? 'checked' : ''} data-cid="${c.id}" ${!c.email ? 'disabled' : ''}>
              <div style="flex:1;">
                <div style="font-weight:600; color:var(--deep);">${_esc(display)}</div>
                <div style="font-size:11px; color:${c.email ? 'var(--accent)' : 'var(--bad)'};">${c.email ? _emailHtml(c.email) : '⛔ ללא מייל'}</div>
              </div>
            </label>`;
          }).join('')}
      </div>
      <div style="padding:10px 18px; border-top:1px solid var(--border); background:#f8fafc; display:flex; gap:8px;">
        <button class="apply-big" id="ec_cc_apply" style="flex:1;">החל</button>
        <button class="cancel-btn" onclick="document.getElementById('ec_cc_picker_scrim').remove();">ביטול</button>
      </div>
    `;
    document.getElementById('ec_cc_search').oninput = (e) => render(e.target.value);
    pop.querySelectorAll('input[data-cid]').forEach(cb => {
      cb.onchange = () => {
        const cid = parseInt(cb.dataset.cid, 10);
        if (cb.checked) picked.add(cid);
        else picked.delete(cid);
      };
    });
    document.getElementById('ec_cc_apply').onclick = () => {
      EC_STATE.ccContacts = contacts.filter(c => picked.has(c.id) && c.email);
      scrim.remove();
      _ec_renderCcChips();
    };
  }
  scrim.appendChild(pop);
  document.body.appendChild(scrim);
  render();
}

function _ec_renderCcChips() {
  const el = document.getElementById('ec_cc_chips');
  if (!el) return;
  if (!EC_STATE.ccContacts.length) { el.innerHTML = ''; return; }
  el.innerHTML = EC_STATE.ccContacts.map(c => {
    const lbl = `${c.title ? c.title + ' ' : ''}${c.name}`;
    return `<span style="display:inline-block; background:#dbeafe; border:1px solid #93c5fd; border-radius:999px; padding:2px 8px 2px 4px; margin:2px; font-size:11px;">
      <button onclick="EC_STATE.ccContacts = EC_STATE.ccContacts.filter(x => x.id !== ${c.id}); _ec_renderCcChips();" style="border:0; background:transparent; cursor:pointer; color:var(--bad); padding:0 4px;">×</button>
      ${_esc(lbl)} <span style="color:var(--muted);">‹${_emailHtml(c.email)}›</span>
    </span>`;
  }).join('');
}

// === BCC picker — מקביל ל־CC picker, אבל מוסיף ל־EC_STATE.bccContacts ===
async function _ec_openBccPicker() {
  document.getElementById('ec_bcc_picker_scrim')?.remove();
  const { data, error } = await sb.from('contacts').select('*').eq('is_active', true).order('name');
  if (error) { toast('שגיאה: ' + error.message, 'warn'); return; }
  const contacts = data || [];

  const scrim = document.createElement('div');
  scrim.id = 'ec_bcc_picker_scrim';
  scrim.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.55); z-index:2600; display:flex; align-items:center; justify-content:center; padding:20px;';
  scrim.onclick = (e) => { if (e.target === scrim) scrim.remove(); };

  const pop = document.createElement('div');
  pop.style.cssText = 'background:white; border-radius:12px; box-shadow:0 12px 36px rgba(0,0,0,0.3); max-width:600px; width:100%; max-height:80vh; display:flex; flex-direction:column;';

  const picked = new Set(EC_STATE.bccContacts.map(c => c.id));

  function render(filter = '') {
    const f = filter.trim().toLowerCase();
    const visible = contacts.filter(c => {
      if (!f) return true;
      return [c.title, c.name, c.role, c.email, c.notes].some(v => (v || '').toLowerCase().includes(f));
    });
    pop.innerHTML = `
      <div style="padding:14px 18px; border-bottom:1px solid var(--border);">
        <div style="font-weight:700; color:var(--deep); font-size:15px; margin-bottom:8px;">📇 בחירת אנשי קשר ל־BCC <span style="font-weight:400; color:var(--muted); font-size:11px;">(עותק נסתר)</span></div>
        <input id="ec_bcc_search" placeholder="חיפוש בשם, תפקיד, מייל..." value="${_esc(filter)}"
          style="width:100%; padding:7px 10px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:14px;">
      </div>
      <div style="padding:8px 6px; overflow-y:auto; flex:1;">
        ${visible.length === 0 ? `<div style="color:var(--muted); text-align:center; padding:20px;">אין אנשי קשר${contacts.length ? ' תואמים' : ''}.${contacts.length ? '' : ' הוסף ב"רשימות → אנשי קשר".'}</div>` :
          visible.map(c => {
            const isPicked = picked.has(c.id);
            const display = `${c.title ? c.title + ' ' : ''}${c.name}${c.role ? ' — ' + c.role : ''}`;
            return `<label style="display:flex; align-items:center; gap:10px; padding:8px 12px; cursor:pointer; border-radius:6px; ${isPicked ? 'background:#e2e8f0;' : ''}"
              onmouseover="if(!this.querySelector('input').checked) this.style.background='#f1f5f9';"
              onmouseout="if(!this.querySelector('input').checked) this.style.background='';">
              <input type="checkbox" ${isPicked ? 'checked' : ''} data-cid="${c.id}" ${!c.email ? 'disabled' : ''}>
              <div style="flex:1;">
                <div style="font-weight:600; color:var(--deep);">${_esc(display)}</div>
                <div style="font-size:11px; color:${c.email ? 'var(--accent)' : 'var(--bad)'};">${c.email ? _emailHtml(c.email) : '⛔ ללא מייל'}</div>
              </div>
            </label>`;
          }).join('')}
      </div>
      <div style="padding:10px 18px; border-top:1px solid var(--border); background:#f8fafc; display:flex; gap:8px;">
        <button class="apply-big" id="ec_bcc_apply" style="flex:1;">החל</button>
        <button class="cancel-btn" onclick="document.getElementById('ec_bcc_picker_scrim').remove();">ביטול</button>
      </div>
    `;
    document.getElementById('ec_bcc_search').oninput = (e) => render(e.target.value);
    pop.querySelectorAll('input[data-cid]').forEach(cb => {
      cb.onchange = () => {
        const cid = parseInt(cb.dataset.cid, 10);
        if (cb.checked) picked.add(cid);
        else picked.delete(cid);
      };
    });
    document.getElementById('ec_bcc_apply').onclick = () => {
      EC_STATE.bccContacts = contacts.filter(c => picked.has(c.id) && c.email);
      scrim.remove();
      _ec_renderBccChips();
    };
  }
  scrim.appendChild(pop);
  document.body.appendChild(scrim);
  render();
}

function _ec_renderBccChips() {
  const el = document.getElementById('ec_bcc_chips');
  if (!el) return;
  if (!EC_STATE.bccContacts.length) { el.innerHTML = ''; return; }
  el.innerHTML = EC_STATE.bccContacts.map(c => {
    const lbl = `${c.title ? c.title + ' ' : ''}${c.name}`;
    return `<span style="display:inline-block; background:#e2e8f0; border:1px solid #94a3b8; border-radius:999px; padding:2px 8px 2px 4px; margin:2px; font-size:11px;">
      <button onclick="EC_STATE.bccContacts = EC_STATE.bccContacts.filter(x => x.id !== ${c.id}); _ec_renderBccChips();" style="border:0; background:transparent; cursor:pointer; color:var(--bad); padding:0 4px;">×</button>
      ${_esc(lbl)} <span style="color:var(--muted);">‹${_emailHtml(c.email)}›</span>
    </span>`;
  }).join('');
}

function _ec_collectAllCcEmails(recipientCcEmails) {
  // CC לאיש קשר ראשי = (CCs של הסמינר שעדיין enabled) + (CC ידני) + (אנשי קשר שנבחרו)
  const recipCcEnabled = (recipientCcEmails || [])
    .map(c => typeof c === 'string' ? { email: c, enabled: true } : c)
    .filter(c => c && c.enabled !== false && c.email)
    .map(c => c.email);
  const all = [
    ...recipCcEnabled,
    ...(EC_STATE.cc || '').split(/[,;\s]+/).map(s => s.trim()).filter(Boolean),
    ...EC_STATE.ccContacts.map(c => c.email).filter(Boolean),
  ];
  // remove duplicates
  return [...new Set(all)];
}

// BCC פר-נמען: BCC ידני גלובלי + bccContacts + bcc_emails של הנמען הספציפי (למשל סמינר של הבת).
function _ec_collectAllBccEmails(recipientBccEmails) {
  const all = [
    ...((recipientBccEmails || []).filter(Boolean)),
    ...(EC_STATE.bcc || '').split(/[,;\s]+/).map(s => s.trim()).filter(Boolean),
    ...(EC_STATE.bccContacts || []).map(c => c.email).filter(Boolean),
  ];
  return [...new Set(all)];
}

async function _ec_previewFirst() {
  if (!EC_STATE.recipients.length) { toast('אין נמענים', 'warn'); return; }
  toast('יוצר תצוגה מקדימה...');
  const r = EC_STATE.recipients[0];
  await downloadLetterPDF(EC_STATE.template.slug, r.letter_data, `preview-${EC_STATE.template.slug}.pdf`);
}

// =============== Send (mock — generates ZIP + logs) ===============
async function _ec_send() {
  if (EC_STATE._sending) return;
  if (!EC_STATE.recipients.length) { toast('אין נמענים', 'warn'); return; }
  if (!confirm(`📦 ZIP בלבד\n\nייווצר קובץ ZIP עם ${EC_STATE.recipients.length} מכתבים (PDF + טיוטת מייל לכל נמען) להורדה ולבדיקה.\nלא יישלח שום מייל.\n\nלהמשיך?`)) return;

  // צילום מצב ברגע הלחיצה — שינויים במסך באמצע לא משפיעים
  const S = _ec_snapshot();
  const btn = document.getElementById('ec_zip_btn');
  if (btn) btn.disabled = true;
  _ec_lock(true, 'מייצר PDFים...');
  invalidateFormTemplateCache();

  const slug = S.template.slug;
  const zip = new JSZip();
  const folder = zip.folder('מיילים');
  const usedNames = new Set();
  const batchId = (crypto.randomUUID ? crypto.randomUUID() : ('batch_' + Date.now()));
  const logRows = [];

  let ok = 0, fail = 0;
  try {
    for (let i = 0; i < S.recipients.length; i++) {
      const r = S.recipients[i];
      _ec_lock(true, `מייצר ${i+1}/${S.recipients.length}...`);
      try {
        const pdfBlob = await generateLetterPDF(_ec_effectiveSlugFor(r, slug), { ...r.letter_data, letter_date: S.letterDate, short_note: S.shortNote, extra_letter: S.extraLetter });
        const fname = _ec_uniqueZipName(usedNames, _ec_recipientFilename(r, 'pdf'));
        folder.file(fname, pdfBlob);
        // עטוף ב־.eml פשוט (לעתיד — לפי אסטרטגיית גרירה ל־Drafts)
        const emlContent = _ec_buildEml(r, pdfBlob, fname);
        folder.file(_ec_uniqueZipName(usedNames, _ec_recipientFilename(r, 'eml')), emlContent);
        logRows.push({
          batch_id: batchId,
          template_id: S.template.id,
          template_slug: slug,
          recipient_email: r.email || null,
          recipient_name: '📦 ' + r.display_name,
          recipient_kind: r.kind,
          recipient_ref_id: r.ref_id,
          subject: S.subject,
          body_preview: (S.bodyText || '').substring(0, 300),
          season_id: CURRENT_SEASON_ID,
          girl_ids: r.kind === 'parents' ? [r.ref_id] : (r.letter_data.girls || []).map(g => g.id).filter(Boolean),
          status_filters: S.statusFilters,
          letter_date: (S.letterDate || new Date().toISOString()).substring(0, 10),
          sent_by_user_id: CURRENT_USER && CURRENT_USER.id,
          sent_by_email: CURRENT_USER && CURRENT_USER.email,
          metadata: {
            mock: true, zip_only: true,
            cc: _ec_collectAllCcEmails(r.cc_emails),
            bcc: _ec_collectAllBccEmails(r.bcc_emails),
            short_note: S.shortNote || undefined,
            extra_letter: S.extraLetter || undefined,
          },
        });
        ok++;
      } catch (e) {
        console.error('PDF gen failed for', r, e);
        fail++;
      }
    }

    if (ok > 0) {
      _ec_lock(true, 'שומר ZIP...');
      const blob = await zip.generateAsync({ type: 'blob' });
      const ts = new Date().toISOString().substring(0, 19).replace(/[:T]/g, '-');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `מיילים-${slug}-${ts}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);

      // רישום בלוג (מסומן zip_only — לא שליחה)
      _ec_lock(true, 'רושם בהיסטוריה...');
      const { error } = await sb.from('email_send_log').insert(logRows);
      if (error) console.warn('email_send_log insert failed:', error.message);
    }
  } finally {
    _ec_lock(false);
    if (btn) btn.disabled = false;
  }

  // שמירת ברירות מחדל לעותקים — לפתיחה הבאה
  _ec_saveCopiesDefaults();

  if (ok === 0) { alert(`לא נוצר אף מכתב (${fail} נכשלו). בדוק את הקונסול (F12) לפרטים.`); return; }
  toast(`✓ נוצרו ${ok} מכתבים ב-ZIP${fail ? ` (${fail} נכשלו)` : ''}`);
  EC_STATE._completed = true;
}

// צילום מצב של כל ההגדרות ברגע הלחיצה על שליחה — הלולאה עובדת רק מולו
function _ec_snapshot() {
  return {
    template: EC_STATE.template,
    recipients: EC_STATE.recipients.slice(),
    testMode: !!EC_STATE.testMode,
    testEmail: (EC_STATE.testEmail || '').trim(),
    subject: EC_STATE.subject,
    bodyText: EC_STATE.bodyText == null ? EC_DEFAULT_BODY : EC_STATE.bodyText,
    shortNote: EC_STATE.shortNote,
    extraLetter: EC_STATE.extraLetter,
    letterDate: EC_STATE.letterDate,
    statusFilters: EC_STATE.statusFilters,
  };
}

function _ec_safeFilename(name) {
  return name.replace(/[\/\\:*?"<>|]/g, '_').substring(0, 100);
}
// שם קובץ ייחודי בתוך ZIP: שתי בנות באותו שם → "שם.pdf", "שם (2).pdf" (אחרת השנייה דורסת את הראשונה בשקט)
function _ec_uniqueZipName(used, fname) {
  if (!used.has(fname)) { used.add(fname); return fname; }
  const m = fname.match(/^(.*?)(\.[^.]+)?$/);
  const base = m[1], ext = m[2] || '';
  for (let n = 2; ; n++) {
    const cand = `${base} (${n})${ext}`;
    if (!used.has(cand)) { used.add(cand); return cand; }
  }
}

// בוחר את ה-slug האפקטיבי פר-נמען: למכתב הורים, אם המשפחה לא פנתה — תבנית 'parents_no_inquiry'.
// בכל סוג אחר — נשאר ה-slug המקורי של התבנית.
function _ec_effectiveSlugFor(r, baseSlug) {
  if (r && r.kind === 'parents' && baseSlug === 'parents') {
    return r.inquiry_made ? 'parents' : 'parents_no_inquiry';
  }
  return baseSlug;
}

// שם קובץ ה־PDF המצורף — לסמינר: רק שם הסמינר. להורים: שם התלמידה.
function _ec_recipientFilename(r, ext) {
  let base;
  if (r.kind === 'seminar' && r.letter_data && r.letter_data.seminar_name) {
    base = r.letter_data.seminar_name;
  } else if (r.kind === 'parents' && r.letter_data && r.letter_data.girl_full_name) {
    base = r.letter_data.girl_full_name;
  } else if (r.kind === 'source_school' && r.letter_data && r.letter_data.institution_name) {
    base = r.letter_data.institution_name;
  } else {
    base = r.display_name || 'letter';
  }
  return _ec_safeFilename(`${base}.${ext || 'pdf'}`);
}

// =============== Send via Gmail (real API call) ===============
async function _ec_sendViaGmail() {
  if (EC_STATE._sending) return;
  if (!EC_STATE.recipients.length) { toast('אין נמענים', 'warn'); return; }
  if (!EC_STATE.subject.trim()) { toast('נושא חובה', 'warn'); return; }
  const missingEmail = EC_STATE.recipients.find(r => !r.email);
  if (missingEmail) {
    alert(`אחד הנמענים ללא מייל: ${missingEmail.display_name}\nהשליחה נחסמה. תקן ב"רשימות".`);
    return;
  }

  // ולידציה למצב בדיקה
  if (EC_STATE.testMode) {
    const te = (EC_STATE.testEmail || '').trim();
    if (!te || !te.includes('@')) {
      alert('סומן "שלח מייל נסיון" — חובה למלא כתובת בדיקה תקינה.');
      return;
    }
    if (!confirm(`שליחת נסיון\n\nכל המיילים ישלחו לכתובת:\n${te}\n(${EC_STATE.recipients.length} מיילים — TO/CC/BCC יופנו לכתובת הבדיקה)\n\nלהמשיך?`)) return;
  } else {
    // הצג את כל הכתובות (TO + CC + BCC) לפני שליחה
    const lines = EC_STATE.recipients.map(r => {
      const realCc = _ec_collectAllCcEmails(r.cc_emails);
      const realBcc = _ec_collectAllBccEmails(r.bcc_emails);
      let s = `${r.display_name}\n   TO: ${r.email}`;
      if (realCc.length)   s += `\n   CC (גלוי): ${realCc.join(', ')}`;
      if (realBcc.length)  s += `\n   BCC (נסתר): ${realBcc.join(', ')}`;
      return s;
    }).join('\n\n');
    if (!confirm(`אתה עומד לשלוח ${EC_STATE.recipients.length} מיילים:\n\n${lines}\n\n(CC = גלוי לכל הנמענים. BCC = מוסתר מכולם.)\n\nלהמשיך?`)) return;
    if (!confirm(`אישור אחרון — ${EC_STATE.recipients.length} מכתבים יישלחו עכשיו.\nבטוח?`)) return;
  }

  // צילום מצב ברגע האישור: מכאן והלאה שום שינוי במסך (כולל הורדת "מייל נסיון") לא משפיע על הלולאה
  const S = _ec_snapshot();
  const btn = document.getElementById('ec_gmail_btn');
  if (btn) btn.disabled = true;
  _ec_lock(true, 'מתחיל שליחה...');
  invalidateFormTemplateCache();  // טקסט התבנית העדכני מהמסד

  // השליחה מתבצעת server-side דרך Edge Function — אין צורך ב־OAuth של המשתמש.
  // האימות מתבצע מולה דרך ה־JWT הקיים של Supabase.
  const slug = S.template.slug;
  const batchId = (crypto.randomUUID ? crypto.randomUUID() : ('batch_' + Date.now()));
  const subject = (S.testMode ? '[בדיקה] ' : '') + S.subject;
  let ok = 0, fail = 0, logFail = 0;
  const failures = [];
  const failedRecipients = [];   // למי לא נשלח — להצעת "שלח שוב רק לנכשלים"
  let aborted = null;            // הודעת עצירה (הרשאה / חיבור)
  const sentParentGirlIds = [];

  try {
    for (let i = 0; i < S.recipients.length; i++) {
      const r = S.recipients[i];
      if (aborted) { failedRecipients.push(r); continue; }
      _ec_lock(true, `שולח ${i+1}/${S.recipients.length}...`);
      try {
        const pdfBlob = await generateLetterPDF(_ec_effectiveSlugFor(r, slug), { ...r.letter_data, letter_date: S.letterDate, short_note: S.shortNote, extra_letter: S.extraLetter });
        // CC = גלוי לכולם: עוזרי הסמינר (משרד/נוסף) + CC ידני + ccContacts
        const realCc = _ec_collectAllCcEmails(r.cc_emails);
        // BCC = נסתר מכולם: שדה bcc הידני + bccContacts + סמינר של הבת (אם נבחר "העתק לסמינר" כ-BCC)
        const realBcc = _ec_collectAllBccEmails(r.bcc_emails);
        const realTo = r.email;

        // מצב בדיקה: TO → testEmail; CC ו־BCC מתבטלים (לא נרצה לדגום לאמת)
        const toEmail   = S.testMode ? S.testEmail : realTo;
        const ccList    = S.testMode ? [] : realCc;
        const bccList   = S.testMode ? [] : realBcc;

        const filename = _ec_recipientFilename(r, 'pdf');
        await sendGmailMessage({
          to: toEmail,
          cc: ccList,
          bcc: bccList,
          replyTo: GMAIL_FROM_EMAIL,
          subject,
          bodyText: S.bodyText,
          attachment: { blob: pdfBlob, filename, mime: 'application/pdf' },
        });
        ok++;

        // רישום ביומן מיד אחרי כל מייל — סגירת טאב באמצע לא מאבדת תיעוד
        const { error: logErr } = await sb.from('email_send_log').insert({
          batch_id: batchId,
          template_id: S.template.id,
          template_slug: slug,
          recipient_email: toEmail,
          recipient_name: (S.testMode ? '🧪 ' : '') + r.display_name,
          recipient_kind: r.kind,
          recipient_ref_id: r.ref_id,
          subject,
          body_preview: (S.bodyText || '').substring(0, 300),
          season_id: CURRENT_SEASON_ID,
          girl_ids: r.kind === 'parents' ? [r.ref_id] : (r.letter_data.girls || []).map(g => g.id).filter(Boolean),
          status_filters: S.statusFilters,
          letter_date: (S.letterDate || new Date().toISOString()).substring(0, 10),
          sent_by_user_id: CURRENT_USER && CURRENT_USER.id,
          sent_by_email: CURRENT_USER && CURRENT_USER.email,
          metadata: {
            mock: false,
            via: 'gmail',
            test_mode: S.testMode,
            cc_list: ccList,
            bcc_list: bccList,
            real_recipient_email: S.testMode ? realTo : undefined,
            real_cc_list:  S.testMode ? realCc  : undefined,
            real_bcc_list: S.testMode ? realBcc : undefined,
            short_note: S.shortNote || undefined,
            extra_letter: S.extraLetter || undefined,
          },
        });
        if (logErr) { logFail++; console.warn('email_send_log insert failed:', logErr.message); }

        // סימון "מכתב הורים נשלח" — רק בשליחה אמיתית, לתבנית הורים, מיד לבת הזו
        if (!S.testMode && S.template.recipient_kind === 'parents' && r.kind === 'parents' && r.ref_id) {
          const nowIso = new Date().toISOString();
          const { error: plcErr } = await sb.from('placements').update({ parent_letter_sent_at: nowIso })
            .eq('girl_id', r.ref_id).eq('season_id', CURRENT_SEASON_ID);
          if (plcErr) console.warn('parent_letter_sent_at update failed:', plcErr.message);
          else {
            sentParentGirlIds.push(r.ref_id);
            const row = (ROWS || []).find(x => x.id === r.ref_id);
            if (row) { row.parent_letter_sent_at = nowIso; if (row._plc) row._plc.parent_letter_sent_at = nowIso; }
          }
        }
      } catch (e) {
        console.error('Gmail send failed for', r, e);
        fail++;
        failedRecipients.push(r);
        failures.push(`${r.display_name}: ${e.message}`);
        // בעיית הרשאה/התחברות — אין טעם להמשיך ללולאה של מאות כשלונות זהים
        if (e.status === 401 || e.status === 403) {
          aborted = `השליחה נעצרה: אין הרשאה לשרת המיילים (${e.status}). התחבר מחדש ונסה שוב.`;
        } else if (e.status === 500 || e.status === 502 || e.status === 503 || /Failed to fetch|NetworkError/i.test(e.message || '')) {
          aborted = `השליחה נעצרה: שרת המיילים לא זמין (${e.status || 'רשת'}). נסה שוב בעוד כמה דקות.`;
        }
      }
    }
  } finally {
    _ec_lock(false);
    if (btn) { btn.disabled = false; btn.textContent = EC_STATE.testMode ? '🧪 שלח מייל נסיון' : '✉ שלח מיילים'; }
  }

  if (sentParentGirlIds.length && typeof applyFilters === 'function') applyFilters();

  // שמירת ברירות מחדל לעותקים — לפתיחה הבאה של המודאל
  _ec_saveCopiesDefaults();

  const notSent = S.recipients.length - ok;
  const logNote = logFail ? `\n\n⚠ ${logFail} מיילים נשלחו אך לא נרשמו בהיסטוריה (תקלת מסד).` : '';
  if (notSent === 0) {
    alert(`✅ נשלחו ${ok} מיילים בהצלחה!${S.testMode ? `\n\n(במצב בדיקה — כולם הלכו ל־${S.testEmail})` : ''}${logNote}`);
    EC_STATE._completed = true;
    document.getElementById('ec_scrim')?.remove();
    return;
  }
  const head = aborted ? `${aborted}\n\nנשלחו ${ok}, לא נשלחו ${notSent}.` : `⚠️ נשלחו ${ok}, נכשלו ${fail}.`;
  alert(`${head}\n\nכישלונות:\n${failures.slice(0, 15).join('\n')}${failures.length > 15 ? `\n…ועוד ${failures.length - 15}` : ''}${logNote}`);
  // הצעה: להשאיר ברשימת הנמענים רק את מי שלא קיבל — כדי לא לשלוח שוב למי שכבר קיבל
  if (ok > 0 && confirm(`להשאיר ברשימת הנמענים רק את ${notSent} שלא נשלח להם, כדי לשלוח להם שוב?\n\n(ביטול = הרשימה המלאה נשארת)`)) {
    EC_STATE.recipients = failedRecipients;
    EC_STATE._partialRetry = true;
    _ec_renderStep();
  }
}

// === שמירת ברירות מחדל של עותקים — לפתיחה הבאה ===
// נשמרים: שדות הטקסט + אנשי קשר כלליים שנבחרו מהרשימה (מפקחות, רבנים).
// לא נשמרים: אנשי קשר של הסמינר עצמו (משרד/נוסף) — אלה משתנים לכל סמינר ונשלפים אוטומטית.
function _ec_saveCopiesDefaults() {
  try {
    const data = {
      cc:          EC_STATE.cc          || '',
      ccContacts:  EC_STATE.ccContacts  || [],
      bcc:         EC_STATE.bcc         || '',
      bccContacts: EC_STATE.bccContacts || [],
    };
    localStorage.setItem('ec_last_copies', JSON.stringify(data));
  } catch (e) {
    console.warn('save copies defaults failed:', e);
  }
  _ec_persistLetterDefaults();
}

// === שמירה/שחזור ברירות מחדל פר-מכתב (כרגע: מכתב מוסד יסודי) — מהפעם האחרונה ===
// נשמר בכל שליחה ובכל הדפסה: סטטוסים, נושא, גוף, תיבת "שם כאות", CC/BCC.
async function _ec_persistLetterDefaults() {
  const slug = EC_STATE.template && EC_STATE.template.slug;
  if (slug !== 'source_school') return;
  const value = {
    statusFilters:  EC_STATE.statusFilters,
    subject:        EC_STATE.subject,
    bodyText:       EC_STATE.bodyText,
    useNameInitial: EC_STATE.useNameInitial,
    cc:  EC_STATE.cc,  ccContacts:  EC_STATE.ccContacts,
    bcc: EC_STATE.bcc, bccContacts: EC_STATE.bccContacts,
  };
  // גלובלי — משותף לכל המנהלים (app_settings ב-DB), לא פר-דפדפן.
  try {
    await sb.from('app_settings').upsert(
      { key: 'ec_letterdef_' + slug, value, updated_at: new Date().toISOString() },
      { onConflict: 'key' }
    );
  } catch (e) { console.warn('persist letter defaults failed:', e); }
}
async function _ec_loadLetterDefaults(slug) {
  try {
    const { data } = await sb.from('app_settings').select('value').eq('key', 'ec_letterdef_' + slug).maybeSingle();
    return (data && data.value) || null;
  } catch (e) { return null; }
}

function _ec_buildEml(r, pdfBlob, attachName) {
  // EML פשוט עם metadata. שימוש: גרירה ל־Drafts באאוטלוק (placeholder לעתיד).
  // כשנעבור ל־Gmail API, לא נצטרך EML.
  const subject = (EC_STATE.testMode ? '[בדיקה] ' : '') + (EC_STATE.subject || EC_STATE.template.name);
  const body = EC_STATE.bodyText || '';
  const realCc = _ec_collectAllCcEmails(r.cc_emails);
  // במצב בדיקה — מחליפים TO/CC/BCC לכתובת אחת
  const toEmail = EC_STATE.testMode ? EC_STATE.testEmail : r.email;
  const ccList  = EC_STATE.testMode ? [] : realCc;
  const bcc     = EC_STATE.testMode ? '' : EC_STATE.bcc;
  const headers = [`To: ${toEmail}`];
  if (ccList.length) headers.push(`Cc: ${ccList.join(', ')}`);
  if (bcc) headers.push(`Bcc: ${bcc}`);
  headers.push(`Subject: ${subject}`);
  let testInfo = '';
  if (EC_STATE.testMode) {
    testInfo = `\n\n--- 🧪 מצב בדיקה ---\nנמען אמיתי: ${r.email}\nCC אמיתי: ${realCc.join(', ') || '(אין)'}\nBCC אמיתי: ${EC_STATE.bcc || '(אין)'}\n---\n`;
  }
  return `${headers.join('\n')}\n\n${body}${testInfo}\n[Attachment: ${attachName}]\n`;
}

// ============================================================
// מוד הדפסה — שלב 3 חלופי + פעולות (הדפסה / PDF מאוחד / ZIP)
// כרגע נתמך רק לתבניות הורים. גלוי ל-super_admin בלבד בשלב הבנייה.
// ============================================================

// מייצר PDF לכל נמען ברצף; מחזיר מערך { recipient, bytes (Uint8Array), blob } או { recipient, error }.
async function _ec_generateAllPdfsForPrint(progressCb) {
  const slug = EC_STATE.template.slug;
  _ec_persistLetterDefaults();  // זכור ברירות מחדל פר-מכתב גם בהדפסה
  const out = [];
  for (let i = 0; i < EC_STATE.recipients.length; i++) {
    const r = EC_STATE.recipients[i];
    if (progressCb) progressCb(i + 1, EC_STATE.recipients.length, r);
    try {
      const blob = await generateLetterPDF(_ec_effectiveSlugFor(r, slug), { ...r.letter_data, short_note: EC_STATE.shortNote, extra_letter: EC_STATE.extraLetter, print_mode: true });
      const buf = await blob.arrayBuffer();
      out.push({ recipient: r, bytes: new Uint8Array(buf), blob });
    } catch (e) {
      console.error('PDF gen failed for', r, e);
      out.push({ recipient: r, error: e });
    }
  }
  return out;
}

// ממזג מערך PDFים (Uint8Array) ל-PDF אחד באמצעות pdf-lib. מחזיר Uint8Array.
async function _ec_mergePdfBytes(pdfs) {
  if (!window.PDFLib) throw new Error('pdf-lib not loaded');
  const merged = await PDFLib.PDFDocument.create();
  let ok = 0, fail = 0;
  for (const p of pdfs) {
    if (p.error || !p.bytes) { fail++; continue; }
    try {
      const src = await PDFLib.PDFDocument.load(p.bytes);
      const pages = await merged.copyPages(src, src.getPageIndices());
      pages.forEach(pg => merged.addPage(pg));
      ok++;
    } catch (e) {
      console.error('merge page failed for', p.recipient, e);
      fail++;
    }
  }
  const bytes = await merged.save();
  return { bytes, ok, fail };
}

async function _ec_actionPrint() {
  const btn = document.getElementById('ec_print_btn');
  if (!btn) return;
  btn.disabled = true;
  const label = btn.innerHTML;
  try {
    btn.textContent = '⏳ מייצר PDFים...';
    const pdfs = await _ec_generateAllPdfsForPrint((i, n) => { btn.textContent = `מייצר ${i}/${n}...`; });
    btn.textContent = 'ממזג...';
    const { bytes, ok, fail } = await _ec_mergePdfBytes(pdfs);
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const w = window.open(url, '_blank');
    if (!w) {
      toast('הדפדפן חסם פתיחת חלון. אשר חלונות קופצים ונסה שוב.', 'warn');
      URL.revokeObjectURL(url);
      return;
    }
    w.addEventListener('load', () => { try { w.focus(); w.print(); } catch (_) {} });
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    EC_STATE._completed = true;
    toast(`✓ ${ok} מכתבים נשלחו להדפסה${fail ? ` (${fail} נכשלו)` : ''}`);
  } catch (e) {
    console.error(e);
    toast('שגיאה: ' + e.message, 'warn');
  } finally {
    btn.disabled = false;
    btn.innerHTML = label;
  }
}

async function _ec_actionMergedPdf() {
  const btn = document.getElementById('ec_print_merged_btn');
  if (!btn) return;
  btn.disabled = true;
  const label = btn.innerHTML;
  try {
    btn.textContent = '⏳ מייצר PDFים...';
    const pdfs = await _ec_generateAllPdfsForPrint((i, n) => { btn.textContent = `מייצר ${i}/${n}...`; });
    btn.textContent = 'ממזג...';
    const { bytes, ok, fail } = await _ec_mergePdfBytes(pdfs);
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const ts = new Date().toISOString().substring(0, 19).replace(/[:T]/g, '-');
    const slug = EC_STATE.template.slug;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `מכתבים-${slug}-${ts}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    EC_STATE._completed = true;
    toast(`✓ הורד PDF מאוחד עם ${ok} מכתבים${fail ? ` (${fail} נכשלו)` : ''}`);
  } catch (e) {
    console.error(e);
    toast('שגיאה: ' + e.message, 'warn');
  } finally {
    btn.disabled = false;
    btn.innerHTML = label;
  }
}

async function _ec_actionZip() {
  const btn = document.getElementById('ec_print_zip_btn');
  if (!btn) return;
  btn.disabled = true;
  const label = btn.innerHTML;
  try {
    btn.textContent = '⏳ מייצר PDFים...';
    const pdfs = await _ec_generateAllPdfsForPrint((i, n) => { btn.textContent = `מייצר ${i}/${n}...`; });
    btn.textContent = 'בונה ZIP...';
    const zip = new JSZip();
    let ok = 0, fail = 0;
    const usedNames = new Set();
    for (const p of pdfs) {
      if (p.error || !p.blob) { fail++; continue; }
      const fname = _ec_uniqueZipName(usedNames, _ec_recipientFilename(p.recipient, 'pdf'));
      zip.file(fname, p.blob);
      ok++;
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    const ts = new Date().toISOString().substring(0, 19).replace(/[:T]/g, '-');
    const slug = EC_STATE.template.slug;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `מכתבים-${slug}-${ts}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    EC_STATE._completed = true;
    toast(`✓ הורד ZIP עם ${ok} מכתבים${fail ? ` (${fail} נכשלו)` : ''}`);
  } catch (e) {
    console.error(e);
    toast('שגיאה: ' + e.message, 'warn');
  } finally {
    btn.disabled = false;
    btn.innerHTML = label;
  }
}

// מדבקות: יוצר PDF להדפסה על יריעת FANTA STICK (A4, 3×8 = 24 מדבקות 70×35 מ"מ).
// סדר RTL: ימין → מרכז → שמאל, אז שורה הבאה. בנות ללא כתובת מדולגות.
async function _ec_actionLabels() {
  const btn = document.getElementById('ec_print_labels_btn');
  if (!btn) return;
  btn.disabled = true;
  const label = btn.innerHTML;
  try {
    // מדפיסים מדבקה לכל נמען נבחר, גם אם חסרים פרטים. השורות החסרות יישארו ריקות.
    const all = EC_STATE.recipients;
    if (!all.length) {
      toast('אין נמענים', 'warn');
      return;
    }
    const missingNames = all
      .filter(r => !((r.address_street || '').trim() || (r.address_number || '').trim()))
      .map(r => (r.display_name || '').replace(/^הורי /, ''));
    btn.textContent = '🏷 מייצר מדבקות...';

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    await embedDavidFont(pdf);

    // תצורת FANTA STICK (≈ Avery L7159): A4 210×297, 3 עמודות × 8 שורות = 24 מדבקות 70×35.
    const LABEL_W = 70, LABEL_H = 35;
    const TOP_MARGIN = 8.5;             // (297 − 8×35) / 2 = 8.5 לכל צד אנכי
    const COLS = 3, ROWS = 8, PER_PAGE = COLS * ROWS;
    const PAD_RIGHT = 15, PAD_TOP = 6;  // ריווח פנימי במ"מ. PAD_RIGHT הוגדל ל-15 (היה 5) להזזה 1 ס"מ שמאלה.
    const LINE_H = 6;                   // גובה שורה במ"מ

    for (let i = 0; i < all.length; i++) {
      const r = all[i];
      const idxOnPage = i % PER_PAGE;
      if (i > 0 && idxOnPage === 0) pdf.addPage();
      const row = Math.floor(idxOnPage / COLS);
      const colInRow = idxOnPage % COLS;
      // RTL: עמודה 0 (הראשונה) בקצה ימין, עמודה 2 (השלישית) בקצה שמאל.
      const xLeft = (COLS - 1 - colInRow) * LABEL_W;
      const yTop = TOP_MARGIN + row * LABEL_H;
      const rightX = xLeft + LABEL_W - PAD_RIGHT;
      let y = yTop + PAD_TOP + 4;

      const street = (r.address_street || '').trim();
      const number = (r.address_number || '').trim();
      const addressLine = (street && number) ? `${street} ${number}` : (street || number);

      pdf.setFont('David', 'normal');
      pdf.setFontSize(11);
      pdf.text('‏' + bidi('לכבוד:'), rightX, y, { align: 'right' });
      y += LINE_H;
      pdf.setFont('David', 'bold');
      pdf.text('‏' + bidi(`משפחת ${r.family_name || ''}`), rightX, y, { align: 'right' });
      y += LINE_H;
      pdf.setFont('David', 'normal');
      if (addressLine) pdf.text('‏' + bidi(addressLine), rightX, y, { align: 'right' });
      y += LINE_H;
      const cityLine = (r.city || '').trim();
      if (cityLine) pdf.text('‏' + bidi(cityLine), rightX, y, { align: 'right' });
    }

    const blob = pdf.output('blob');
    const ts = new Date().toISOString().substring(0, 19).replace(/[:T]/g, '-');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `מדבקות-${ts}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);

    EC_STATE._completed = true;
    let msg = `✓ הופקו ${all.length} מדבקות`;
    if (missingNames.length) msg += ` (${missingNames.length} עם כתובת חסרה — הודפסו ריקות)`;
    toast(msg);
    if (missingNames.length) {
      console.warn('מדבקות עם כתובת חסרה:', missingNames);
    }
  } catch (e) {
    console.error(e);
    toast('שגיאה: ' + e.message, 'warn');
  } finally {
    btn.disabled = false;
    btn.innerHTML = label;
  }
}

async function _ec_renderStep3Print(pop) {
  const kind = EC_STATE.template ? EC_STATE.template.recipient_kind : null;
  const isParents = (kind === 'parents');

  // אזהרת "ללא כתובת" רלוונטית רק להורים (לסמינר אין כתובת בית)
  const noAddress = isParents ? EC_STATE.recipients.filter(r => {
    const s = (r.address_street || '').trim();
    const n = (r.address_number || '').trim();
    return !(s || n);
  }) : [];
  const noAddrNames = noAddress.map(r => (r.display_name || '').replace(/^הורי /, '')).join(', ');

  const itemNounPlural   = isParents ? 'מכתבים' : 'מכתבים לסמינרים';
  const perItemNounSingle = isParents ? 'בת' : 'סמינר';

  pop.innerHTML = `${_ec_stepHeader()}
    <div id="ec_body" style="padding:20px; overflow-y:auto; flex:1;">
      <div style="background:#f0f9ff; border:1px solid #bae6fd; border-radius:8px; padding:14px 16px; margin-bottom:14px;">
        <div style="font-weight:700; color:var(--deep); font-size:15px; margin-bottom:6px;">
          📨 ${EC_STATE.recipients.length} ${itemNounPlural} מוכנים להדפסה
        </div>
        <div style="color:var(--muted); font-size:13px;">תבנית: ${_esc(EC_STATE.template.name)}</div>
      </div>
      ${noAddress.length ? `
        <div style="background:#fef3c7; border:1px solid #fcd34d; border-radius:8px; padding:10px 14px; margin-bottom:14px; font-size:13px; color:#92400e;">
          ⚠ <b>${noAddress.length}</b> ${noAddress.length === 1 ? 'בת' : 'בנות'} ללא כתובת — המכתב והמדבקה ייווצרו בלי שורת הכתובת (טיפול ידני).<br>
          <span style="font-size:12px; font-weight:400;">${_esc(noAddrNames)}</span>
        </div>
      ` : ''}
      ${kind === 'source_school' ? `
        <div style="margin-bottom:14px; padding:8px 12px; background:#f0fdf4; border:1px solid #86efac; border-radius:6px;">
          <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; color:var(--deep);">
            <input type="checkbox" ${EC_STATE.useNameInitial ? 'checked' : ''} onchange="EC_STATE.useNameInitial = this.checked;" style="width:16px; height:16px; cursor:pointer;">
            <span><b>שם פרטי כאות בלבד</b> — "לכבוד גברת ר. כהן"</span>
          </label>
        </div>
      ` : ''}
      <div style="display:flex; flex-direction:column; gap:10px; margin-top:8px;">
        <button id="ec_print_btn" class="apply-big" style="font-size:15px; padding:14px 18px; text-align:right;">
          🖨 &nbsp; הדפס למדפסת &nbsp;
          <span style="font-weight:400; color:#dbeafe; font-size:12px;">(פותח את דיאלוג ההדפסה של הדפדפן)</span>
        </button>
        <button id="ec_print_merged_btn" class="cancel-btn" style="font-size:15px; padding:14px 18px; text-align:right; background:#f0f9ff;">
          📄 &nbsp; הורד PDF מאוחד &nbsp;
          <span style="font-weight:400; color:var(--muted); font-size:12px;">(קובץ אחד עם כל המכתבים אחד אחרי השני)</span>
        </button>
        <button id="ec_print_zip_btn" class="cancel-btn" style="font-size:15px; padding:14px 18px; text-align:right; background:#f0f9ff;">
          🗜 &nbsp; הורד ZIP &nbsp;
          <span style="font-weight:400; color:var(--muted); font-size:12px;">(קובץ ZIP עם PDF נפרד לכל ${perItemNounSingle})</span>
        </button>
        ${isParents ? `
          <button id="ec_print_labels_btn" class="cancel-btn" style="font-size:15px; padding:14px 18px; text-align:right; background:#fef3c7; border-color:#fcd34d;">
            🏷 &nbsp; הדפס מדבקות &nbsp;
            <span style="font-weight:400; color:#92400e; font-size:12px;">(PDF לדף מדבקות FANTA 24×70×35 מ"מ. הדפס ב-"גודל אמיתי" ללא scaling)</span>
          </button>
        ` : ''}
      </div>
    </div>
    <div style="padding:12px 22px; border-top:1px solid var(--border); display:flex; gap:8px; background:#f8fafc;">
      <button class="cancel-btn" onclick="EC_STATE.step=2; _ec_renderStep();">← חזור</button>
      <div style="flex:1;"></div>
    </div>
  `;
  document.getElementById('ec_print_btn').onclick = _ec_actionPrint;
  document.getElementById('ec_print_merged_btn').onclick = _ec_actionMergedPdf;
  document.getElementById('ec_print_zip_btn').onclick = _ec_actionZip;
  const labelsBtn = document.getElementById('ec_print_labels_btn');
  if (labelsBtn) labelsBtn.onclick = _ec_actionLabels;
}

// ============================================================
// מנוע ייצור PDF למיילי שיבוץ — תבניות מכתבים
// ============================================================
// גישה: בונים את המכתב כ־HTML מוסתר עם הניירת כרקע, מרנדרים
// עם html2canvas (קבלת bidi עברי טבעי של הדפדפן), ועוטפים ב־jsPDF.
// ============================================================

// תאריך עברי לועזי (ברירת מחדל לכותרת המכתב לסמינר)
function formatHebrewDate(d) {
  d = d || new Date();
  // לועזי (DD פברואר YYYY)
  const months = ['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
  const lat = `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  // עברי (יום ה' i סיוון תשפ"ו) — שימוש ב־Intl
  let heb;
  try {
    heb = new Intl.DateTimeFormat('he-u-ca-hebrew', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  } catch (e) { heb = ''; }
  return { latin: lat, hebrew: heb };
}

// טעינת הניירת כ־data URL (פעם אחת, נשמר ב־cache)
let _letterheadCache = null;
async function loadLetterhead() {
  if (_letterheadCache) return _letterheadCache;
  const resp = await fetch('./letterhead.jpg');
  if (!resp.ok) throw new Error('שגיאה בטעינת הניירת');
  const blob = await resp.blob();
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => { _letterheadCache = r.result; res(_letterheadCache); };
    r.onerror = rej;
    r.readAsDataURL(blob);
  });
}

// ============================================================
// פונט David Libre — טעינה ל־jsPDF (פעם אחת, נשמר ב־cache גלובלי)
// ============================================================
const _davidFontCache = { regular: null, bold: null };
async function _fetchAsBase64(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('fetch failed: ' + url);
  const buf = await r.arrayBuffer();
  let binary = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}
async function embedDavidFont(pdf) {
  if (!_davidFontCache.regular) {
    [_davidFontCache.regular, _davidFontCache.bold] = await Promise.all([
      _fetchAsBase64('./fonts/DavidLibre-Regular.ttf'),
      _fetchAsBase64('./fonts/DavidLibre-Bold.ttf'),
    ]);
  }
  pdf.addFileToVFS('DavidLibre-Regular.ttf', _davidFontCache.regular);
  pdf.addFont('DavidLibre-Regular.ttf', 'David', 'normal');
  pdf.addFileToVFS('DavidLibre-Bold.ttf', _davidFontCache.bold);
  pdf.addFont('DavidLibre-Bold.ttf', 'David', 'bold');
}

// ============================================================
// Bidi — סידור עברית RTL עבור jsPDF (גישת "visual order")
// ============================================================
// jsPDF מצייר תווים LTR. כדי שקורא עברית יראה את הטקסט נכון כשהוא קורא
// מימין לשמאל ברצף (כולל מספרים ואנגלית), אנחנו פשוט הופכים את כל המחרוזת.
// תוצאה: כשהקורא סורק מימין לשמאל, התווים מופיעים בסדר הנכון.
// (זו "visual RTL" — שונה מ־Unicode bidi הסטנדרטי, אבל זה מה שמתאים
// לקובץ PDF סטטי לקורא עברית בלי מנוע bidi.)
function bidi(s) {
  if (!s) return '';
  // הפוך את הסוגריים (mirror bidi chars): '(' ↔ ')', '[' ↔ ']', '{' ↔ '}', '<' ↔ '>'
  const mirror = { '(':')',')':'(','[':']',']':'[','{':'}','}':'{','<':'>','>':'<' };
  // היפוך תו-תו של כל המחרוזת. ה-bidi של קורא ה-PDF מפעיל את עצמו מעל זה
  // ומחזיר URLים לקריאה תקינה (אנגלית) — הפתרון מותאם להתנהגות הזו.
  // הפיצול לאטומי-LTR (שניסיתי אז ביטלתי) שבר את הקריאות של ה-URLים.
  return [...s].reverse().map(c => mirror[c] || c).join('');
}

// ציור שורת טקסט מימין (rightX = מיקום הקצה הימני של הטקסט במ"מ)
// מוסיף RLM (‏) בהתחלה כדי לאלץ זיהוי כיוון RTL — רק כשיש עברית.
// שורה שהיא רק לטינית/מספרים (URL וכד') מצוירת כמו שהיא, בלי bidi.
const HAS_HEBREW = /[֐-׿]/;
function drawRTL(pdf, text, rightX, y, opts = {}) {
  pdf.setFont('David', opts.bold ? 'bold' : 'normal');
  pdf.setFontSize(opts.size || 11);
  pdf.text(HAS_HEBREW.test(text) ? '‏' + bidi(text) : text, rightX, y, { align: 'right' });
}
function drawCenteredRTL(pdf, text, centerX, y, opts = {}) {
  pdf.setFont('David', opts.bold ? 'bold' : 'normal');
  pdf.setFontSize(opts.size || 11);
  pdf.text(HAS_HEBREW.test(text) ? '‏' + bidi(text) : text, centerX, y, { align: 'center' });
}
// ציור פסקה עם wrap; מחזיר את ה־y אחרי הפסקה
function drawWrappedRTL(pdf, text, rightX, leftX, y, opts = {}) {
  pdf.setFont('David', opts.bold ? 'bold' : 'normal');
  pdf.setFontSize(opts.size || 11);
  const maxW = rightX - leftX;
  const lineH = opts.lineHeight || ((opts.size || 11) * 0.45);
  const justify = opts.justify !== false;
  // פיצול תחילה לפי שבירת שורה ידנית (\n) — כל פסקה כזו מטופלת בנפרד,
  // והשורה האחרונה שלה מיושרת לימין (גם אם אינה האחרונה של הטקסט כולו).
  const paragraphs = (text || '').split(/\r?\n/);
  for (const para of paragraphs) {
    const lines = pdf.splitTextToSize(para, maxW);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const isLast = (i === lines.length - 1);
      const words = line.split(/\s+/).filter(w => w);
      const lineHasHebrew = HAS_HEBREW.test(line);
      if (!justify || isLast || words.length < 2 || !lineHasHebrew) {
        // שורה עברית/מעורבת — מיושרת לימין דרך bidi. שורה רק LTR — כמו שהיא.
        pdf.text(lineHasHebrew ? '‏' + bidi(line) : line, rightX, y, { align: 'right' });
      } else {
        const widths = words.map(w => pdf.getTextWidth(w));
        const totalW = widths.reduce((a, b) => a + b, 0);
        const gap = (maxW - totalW) / (words.length - 1);
        let x = rightX;
        for (let j = 0; j < words.length; j++) {
          const w = words[j];
          pdf.text(HAS_HEBREW.test(w) ? '‏' + bidi(w) : w, x, y, { align: 'right' });
          x -= widths[j] + gap;
        }
      }
      y += lineH;
    }
  }
  return y;
}

// ציור טבלת בנות (לסמינר)
// טבלת תלמידות עם תמיכה ברב־עמוד (auto page break + redraw header on each page).
// onNewPage: callback אופציונלי שיוצר עמוד חדש עם הניירת (כותרת חוזרת)
//            ומחזיר את ה־y ההתחלתי לעמוד החדש.
function drawStudentsTable(pdf, girls, startY, opts = {}) {
  const tableW = 178;  // מ"מ
  const leftX = (210 - tableW) / 2;
  // PDF צייר עמודות LEFT→RIGHT. סדר התצוגה הויזואלית (מימין לשמאל לקורא):
  // מס' | מספר זהות | שם משפחה | שם פרטי | מוסד
  // לכן index 0 = הקצה השמאלי (מוסד), index 4 = הקצה הימני (מס')
  const colsW   = [54,      36,          40,           36,           12];
  const headers = ['מוסד', 'שם פרטי', 'שם משפחה', 'מספר זהות', 'מס\''];
  const rowH = 7;
  const headH = 8;
  const PAGE_BOTTOM = 251;  // מ"מ — אזור בטוח, מעל פוטר הניירת (~25 בנות/עמוד)

  const onNewPage = opts.onNewPage;  // () => yNew  (אופציונלי)

  function drawHeader(yTop) {
    pdf.setFont('David', 'bold');
    pdf.setFontSize(11);
    pdf.setDrawColor(30, 58, 138);
    pdf.setLineWidth(0.4);
    pdf.setFillColor(219, 234, 254);
    pdf.rect(leftX, yTop, tableW, headH, 'FD');
    let x = leftX;
    for (let c = 0; c < colsW.length; c++) {
      const w = colsW[c];
      if (c < colsW.length - 1) pdf.line(x + w, yTop, x + w, yTop + headH);
      pdf.text(bidi(headers[c]), x + w / 2, yTop + 5.5, { align: 'center' });
      x += w;
    }
    return yTop + headH;
  }

  // התחל את הטבלה
  let pageTopY = startY;          // הקצה העליון של הטבלה בעמוד הנוכחי
  let y = drawHeader(startY);

  pdf.setFont('David', 'normal');
  pdf.setFontSize(10.5);
  // מיון אלפבתי לפי שם משפחה ואז שם פרטי (עברית)
  const rows = [...(girls || [])].sort((a, b) => {
    const f = HE_CMP((a.family_name || ''), b.family_name || '');
    if (f !== 0) return f;
    return HE_CMP((a.first_name || ''), b.first_name || '');
  });

  if (rows.length === 0) {
    pdf.line(leftX, y, leftX + tableW, y);
    pdf.text(bidi('אין תלמידות'), leftX + tableW / 2, y + 5.5, { align: 'center' });
    y += rowH;
    pdf.line(leftX, y, leftX + tableW, y);
    pdf.rect(leftX, pageTopY, tableW, y - pageTopY);
    return y;
  }

  for (let r = 0; r < rows.length; r++) {
    // page break: אם השורה הבאה תגלוש מעבר לאזור הבטוח — סגור את הטבלה ופתח עמוד חדש
    if (y + rowH > PAGE_BOTTOM && onNewPage) {
      // סגירת הטבלה בעמוד הנוכחי
      pdf.line(leftX, y, leftX + tableW, y);
      pdf.rect(leftX, pageTopY, tableW, y - pageTopY);
      // פתיחת עמוד חדש עם ניירת + כותרת המשך
      const newY = onNewPage();
      pageTopY = newY;
      y = drawHeader(newY);
      pdf.setFont('David', 'normal');
      pdf.setFontSize(10.5);
    }
    const g = rows[r];
    pdf.line(leftX, y, leftX + tableW, y);
    let cx = leftX;
    // אותו סדר כמו headers: [מוסד, שם פרטי, שם משפחה, מספר זהות, מס']
    const values = [g.source_school || '', g.first_name || '', g.family_name || '', g.national_id || '', String(r + 1)];
    // עברית — bidi. מספרים (ת.ז + מס') — בלי bidi.
    const isHebCol = [true, true, true, false, false];
    for (let c = 0; c < colsW.length; c++) {
      const w = colsW[c];
      if (c < colsW.length - 1) pdf.line(cx + w, y, cx + w, y + rowH);
      const v = values[c];
      if (isHebCol[c]) pdf.text(bidi(v), cx + w / 2, y + 5, { align: 'center' });
      else             pdf.text(v,       cx + w / 2, y + 5, { align: 'center' });
      cx += w;
    }
    y += rowH;
  }
  // סגירה סופית
  pdf.line(leftX, y, leftX + tableW, y);
  pdf.rect(leftX, pageTopY, tableW, y - pageTopY);
  return y;
}

// ============================================================
// Hebrew numerals (gematria) — המרת מספר לאותיות עבריות
// ============================================================
// משמש לתאריך עברי: ל־"15" → "ט"ו", "5786" → "תשפ"ו" (5000 מושמט בכוונה)
function hebrewNumeral(n) {
  if (n <= 0) return '';
  // עבור שנה עברית: השמטת ה־5000 (כך נהוג: "תשפ"ו" ולא "ה'תשפ"ו")
  if (n >= 5000) n = n - 5000;
  // החריגים: 15 ו־16 (להימנע מכינוי שם ה'). מצוירים כ־ט"ו/ט"ז ולא י"ה/י"ו
  const specials = { 15: 'ט"ו', 16: 'ט"ז' };
  if (specials[n]) return specials[n];

  const ones    = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
  const tens    = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
  const hundreds= ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'];

  let result = '';
  if (n >= 100) { result += hundreds[Math.floor(n / 100)]; n %= 100; }
  if (n === 15 || n === 16) { result += specials[n].replace('"', ''); }
  else {
    if (n >= 10) { result += tens[Math.floor(n / 10)]; n %= 10; }
    if (n >= 1)  { result += ones[n]; }
  }
  // הוספת גרשיים: לפני התו האחרון אם יש שני תווים ויותר, אחרת גרש בודד אחרי
  if (result.length >= 2) result = result.slice(0, -1) + '"' + result.slice(-1);
  else if (result.length === 1) result = result + "'";
  return result;
}

// שם יום בעברית (יום ראשון... יום שבת)
const HEBREW_WEEKDAYS = ['יום ראשון','יום שני','יום שלישי','יום רביעי','יום חמישי','יום שישי','שבת'];

// המרת תאריך לועזי לתאריך עברי באמצעות Intl, ועיבוד לפורמט "יום שישי, כ"ח באייר תשפ"ו"
function formatHebrewDateFull(date) {
  // ננסה לקבל את היום, החודש, והשנה לפי הלוח העברי בעזרת Intl
  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric' });
    const parts = fmt.formatToParts(date);
    let dayNum = null, monthName = '', yearNum = null;
    for (const p of parts) {
      if (p.type === 'day')   dayNum = parseInt(p.value, 10);
      if (p.type === 'month') monthName = p.value;
      if (p.type === 'year')  yearNum = parseInt(p.value, 10);
    }
    // המרת שם חודש מאנגלית לעברית
    const monthMap = {
      'Tishri':'תשרי','Heshvan':'חשון','Marcheshvan':'חשוון','Kislev':'כסלו','Tevet':'טבת',
      'Shevat':'שבט','Adar':'אדר','Adar I':'אדר א\'','Adar II':'אדר ב\'',
      'Nisan':'ניסן','Iyar':'אייר','Sivan':'סיון','Tamuz':'תמוז','Av':'אב','Elul':'אלול'
    };
    const monthHe = monthMap[monthName] || monthName;
    const dayHe = hebrewNumeral(dayNum);
    const yearHe = hebrewNumeral(yearNum);
    const weekday = HEBREW_WEEKDAYS[date.getDay()];
    // לדוגמה: "יום שישי כ"ח באייר תשפ"ו"
    return `${weekday} ${dayHe} ב${monthHe} ${yearHe}`;
  } catch (e) {
    return '';
  }
}

// תאריך עברי+לועזי כשתי שורות
function _twoDates(date) {
  const months = ['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
  const lat = `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
  const heb = formatHebrewDateFull(date);
  return { hebrew: heb, latin: lat };
}

// ============================================================
// תכני תבניות — נטענים מ־DB ונשמרים ב־cache
// ============================================================
const FORM_TEMPLATE_CACHE = {};  // slug → { sections: {...} }

async function ensureFormTemplateContent(slug) {
  if (FORM_TEMPLATE_CACHE[slug]) return FORM_TEMPLATE_CACHE[slug];
  const { data, error } = await sb.from('form_templates').select('content_json').eq('slug', slug).maybeSingle();
  if (error) throw new Error('טעינת תבנית המכתב נכשלה: ' + error.message);
  if (!data) console.warn('[tpl] no template row for', slug, '— using built-in text');
  const content = data && data.content_json;
  if (content) FORM_TEMPLATE_CACHE[slug] = content;
  return content;
}

// קח טקסט קטע מתוך התבנית, החלף placeholders, וחזור לברירת מחדל אם חסר
function tpl(slug, sectionId, data, fallback) {
  const content = FORM_TEMPLATE_CACHE[slug];
  let raw = content && content.sections && content.sections[sectionId];
  if (raw == null) raw = fallback || '';
  return _substTemplate(raw, data);
}

// החלפת {{placeholder}} בערך מתוך data
function _substTemplate(text, data) {
  if (!text) return '';
  const fallbacks = {
    parent_email:    '________________',
    girl_full_name:  '________',
    contact_full:    '________________',
    seminar_name:    '________',
    seminar_full:    '________________',
    school_year:     'תשפ"ז',
  };
  return text.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (key === 'seminar_full') {
      return data.seminar_code ? `${data.seminar_name} (${data.seminar_code})` : (data.seminar_name || fallbacks.seminar_full);
    }
    const val = data && data[key];
    if (val !== undefined && val !== null && val !== '') return String(val);
    return fallbacks[key] || `________`;
  });
}

// invalidate cache — נקרא אחרי שמירה בעורך
function invalidateFormTemplateCache(slug) {
  if (slug) delete FORM_TEMPLATE_CACHE[slug];
  else Object.keys(FORM_TEMPLATE_CACHE).forEach(k => delete FORM_TEMPLATE_CACHE[k]);
}

// ============================================================
// תבניות מכתבים — ציור ישיר ל־PDF (טקסט נטיב, חד לחלוטין)
// ============================================================
function drawParentsLetter(pdf, data, slug = 'parents') {
  const RIGHT_X = 190;   // קצה ימין של הטקסט
  const LEFT_X = 20;     // קצה שמאל (עבור wrap)
  // slug יכול להיות 'parents' (פנו) או 'parents_no_inquiry' (לא פנו) — אותו ציור, תוכן אחר מה-DB.
  const T = (id, fb) => tpl(slug, id, data, fb);

  // תאריך אוטומטי (עברי + לועזי) בראש המכתב — כמו במכתבי הסמינר.
  const dt = _twoDates(data.letter_date ? new Date(data.letter_date) : new Date());
  drawRTL(pdf, dt.hebrew, RIGHT_X, 50, { size: 10 });
  drawRTL(pdf, dt.latin,  RIGHT_X, 55, { size: 10 });

  let y = 65;  // 3 שורות מתחת ל"אגף החינוך" בניירת
  drawRTL(pdf, T('greeting', 'לכבוד'), RIGHT_X, y, { size: 12 });  y += 6;
  drawRTL(pdf, T('addressee', 'הורי התלמידה {{girl_full_name}}'), RIGHT_X, y, { size: 12, bold: true });  y += 6;
  // במוד הדפסה (PDF להורדה/הדפסה) — מדלגים על שורת המייל לגמרי, כל היתר זז למעלה ב-9px.
  if (!data.print_mode) {
    drawRTL(pdf, T('email_line', 'בדוא"ל {{parent_email}}'), RIGHT_X, y, { size: 12 });  y += 9;
  }
  drawRTL(pdf, T('shalom', 'שלום וברכה,'), RIGHT_X, y, { size: 12 });  y += 9;

  // הנדון — ממורכז
  drawCenteredRTL(pdf, T('subject', 'הנדון: מענה לפנייתכם לשיבוץ בתכם לשנה"ל {{school_year}}'), 105, y, { size: 13, bold: true });
  y += 11;

  y = drawWrappedRTL(pdf,
    T('body', 'במענה לפנייתכם אודות בקשת שיבוץ לתיכון עבור בתכם תחי\' לשנת הלימודים {{school_year}} לאחר עיון בפנייתכם ובחינת ההיבטים, ובהתבסס על כלל השיקולים הנ"ל, הוחלט כי בתכם תשובץ בסמינר: {{seminar_full}}.'),
    RIGHT_X, LEFT_X, y, { size: 12, lineHeight: 6 });
  y += 4;
  drawRTL(pdf, T('rabanim_note', 'החלטה זו הינה על דעת וועדת הרבנים העירונית.'), RIGHT_X, y, { size: 12 });  y += 9;
  drawRTL(pdf, T('registration_note', 'הקבלה לסמינר מותנית ברישום לסמינר ועמידה בכללי הקבלה.'), RIGHT_X, y, { size: 12 });  y += 14;

  // חתימה
  drawRTL(pdf, T('blessing', 'באיחולי הצלחה ורוב נחת'), RIGHT_X, y, { size: 12 });  y += 9;
  // הבהרה (אופציונלי) — ריק = מדלגים בלי לזוז. עם תוכן = wrap + דוחף את החתימה למטה.
  const _clar = T('clarification', '');
  if (_clar && _clar.trim()) {
    y = drawWrappedRTL(pdf, _clar, RIGHT_X, LEFT_X, y, { size: 12, lineHeight: 6 });
    y += 5;
  }
  drawRTL(pdf, T('signature_open', 'בברכה,'), RIGHT_X, y, { size: 12 });  y += 6;
  drawRTL(pdf, T('signer_name', 'יהודה קורנבליט'), RIGHT_X, y, { size: 12, bold: true });  y += 5;
  drawRTL(pdf, T('signer_role', 'מנהל אגף החינוך'), RIGHT_X, y, { size: 12 });  y += 5;
  drawRTL(pdf, T('signer_dept', 'עיריית ביתר עילית'), RIGHT_X, y, { size: 12 });  y += 10;

  // בלוק העתקים — שורות ריקות נדלגות (כמו במכתבי הסמינר).
  drawRTL(pdf, T('copies_label', 'העתקים:'), RIGHT_X, y, { size: 10, bold: true });  y += 5;
  for (let i = 1; i <= 5; i++) {
    const cp = T(`copies_line${i}`, '');
    if (cp && cp.trim()) {
      drawRTL(pdf, cp, RIGHT_X, y, { size: 10 });
      y += 4.5;
    }
  }

  // הערה משפטית בתחתית — תמיד מצוירת. ההערה החד־פעמית (appendShortNote)
  // מציבה את עצמה מעל ה־footer כדי לא לחפוף.
  // היסטוריה: 268 → 233 → 248. תמיכה ב-multiline (פיצול לפי \n) וגופן 11 (היה 10).
  const _footer = T('footer_appeal', 'על פי חוק ניתן לערער למנהל המחוז במשרד החינוך');
  let _footerY = 248;
  for (const _ln of _footer.split(/\r?\n/)) {
    if (_ln.trim()) drawCenteredRTL(pdf, _ln, 105, _footerY, { size: 12 });
    _footerY += 5.5;
  }
  return y;
}

function drawSeminarSignature(pdf, y, slug, data) {
  const T = (id, fb) => tpl(slug, id, data, fb);
  drawRTL(pdf, T('signature_open', 'בברכה,'), 190, y, { size: 12 });  y += 6;
  drawRTL(pdf, T('signer_name', 'יהודה קורנבליט'), 190, y, { size: 12, bold: true });  y += 5;
  drawRTL(pdf, T('signer_role', 'מנהל אגף החינוך'), 190, y, { size: 12 });  y += 10;
  drawRTL(pdf, T('copies_label', 'העתקים:'), 190, y, { size: 10, bold: true });  y += 5;
  // 5 שורות העתקים. שורות ריקות לא מצוירות (כדי שלא יישאר רווח עקיב).
  for (let i = 1; i <= 5; i++) {
    const text = T(`copies_line${i}`, '');
    if (text && text.trim()) {
      drawRTL(pdf, text, 190, y, { size: 10 });
      y += 4.5;
    }
  }
}

function drawSeminarInitialLetter(pdf, data) {
  const RIGHT_X = 190, LEFT_X = 20;
  const dt = _twoDates(data.letter_date ? new Date(data.letter_date) : new Date());
  const T = (id, fb) => tpl('seminar_initial', id, data, fb);

  // הניירת כבר מכילה את "אגף החינוך" ו"בס"ד" — לא צריך לצייר שוב
  drawRTL(pdf, dt.hebrew, RIGHT_X, 50, { size: 10 });
  drawRTL(pdf, dt.latin, RIGHT_X, 55, { size: 10 });

  let y = 68;
  drawRTL(pdf, T('greeting', 'לכבוד'), RIGHT_X, y, { size: 12 });  y += 6;
  drawRTL(pdf, T('contact_name', '{{contact_full}}'), RIGHT_X, y, { size: 12, bold: true });  y += 5;
  drawRTL(pdf, T('contact_role', 'מנהלת סמינר "{{seminar_name}}"'), RIGHT_X, y, { size: 12 });  y += 9;
  drawRTL(pdf, T('shalom', 'שלום רב,'), RIGHT_X, y, { size: 12 });  y += 10;

  drawCenteredRTL(pdf, T('subject', 'הנדון: שיבוץ תלמידות במוסדכם לשנה"ל {{school_year}}'), 105, y, { size: 13, bold: true });
  y += 11;

  y = drawWrappedRTL(pdf, T('para1', 'שיבוץ תלמידים בבתי ספר הינו בתחום סמכותה ואחריותה של הרשות המקומית. (הוראות כלליות סע\' 7א\')'),
    RIGHT_X, LEFT_X, y, { size: 11.5, lineHeight: 5.5 });
  y += 2;
  y = drawWrappedRTL(pdf, T('para2', 'כהמשך לתהליך הרישום ועפ"י נוהל משה"ח כפי שמופיע בהנחיות, אנו בשלב של החלטות שיבוץ סופיות ומלאות למוסדות החינוך.'),
    RIGHT_X, LEFT_X, y, { size: 11.5, lineHeight: 5.5 });
  y += 2;
  y = drawWrappedRTL(pdf, T('para3', 'לאחר דין ודברים שהתנהל בוועדת הרבנים העירונית ולאחר עבודת צוות מעמיקה ע"פ הנחיות משרד החינוך וגורמי נוספים ברשות, הוחלט שבבית ספרכם תשובצנה תלמידות בנוסף לאלו שכבר משובצות אצלכם.'),
    RIGHT_X, LEFT_X, y, { size: 11.5, lineHeight: 5.5 });
  y += 2;
  y = drawWrappedRTL(pdf, T('parents_note', 'הודעה להורים תשלח בהמשך ועם פנייתם אליכם הנכם מתבקשים להסדיר עמם את תהליכי הרישום והקבלה.'),
    RIGHT_X, LEFT_X, y, { size: 11.5, lineHeight: 5.5 });
  y += 2;
  drawRTL(pdf, T('attachment_note', 'רצ"ב רשימת התלמידות.'), RIGHT_X, y, { size: 11.5, bold: true });  y += 7;
  y = drawWrappedRTL(pdf, T('appeal_note', 'השגה על השיבוץ ניתן להגיש התייחסות עניינית בכתב לכתובת דוא"ל seminar@5888111.co.il עד 3 ימי עבודה מיום קבלת מכתב שיבוץ זה. מכתבכם יוצג בוועדת הרבנים.'),
    RIGHT_X, LEFT_X, y, { size: 11.5, lineHeight: 5.5 });
  y += 2;
  y = drawWrappedRTL(pdf, T('meshrad_chinuch', 'כאמור בהנחיות ניתן לערער לועדת הערר במחוז בדוא"ל vaadat_arar@education.gov.il.'),
    RIGHT_X, LEFT_X, y, { size: 11.5, lineHeight: 5.5 });
  y += 7;
  drawSeminarSignature(pdf, y, 'seminar_initial', data);
}

function drawSeminarFinalLetter(pdf, data) {
  const RIGHT_X = 190, LEFT_X = 20;
  const T = (id, fb) => tpl('seminar_final', id, data, fb);

  // תאריך אוטומטי (עברי + לועזי) בראש המכתב — כמו ב-seminar_initial.
  const dt = _twoDates(data.letter_date ? new Date(data.letter_date) : new Date());
  drawRTL(pdf, dt.hebrew, RIGHT_X, 50, { size: 10 });
  drawRTL(pdf, dt.latin,  RIGHT_X, 55, { size: 10 });

  let y = 68;  // 3 שורות מתחת ל"אגף החינוך" בניירת (היה 60 לפני שהוסף תאריך)
  drawRTL(pdf, T('greeting', 'לכבוד'), RIGHT_X, y, { size: 12 });  y += 6;
  drawRTL(pdf, T('contact_name', '{{contact_full}}'), RIGHT_X, y, { size: 12, bold: true });  y += 5;
  drawRTL(pdf, T('contact_role', 'הנהלת סמינר {{seminar_name}}'), RIGHT_X, y, { size: 12 });  y += 9;
  drawRTL(pdf, T('shalom', 'שלום רב,'), RIGHT_X, y, { size: 12 });  y += 10;

  drawCenteredRTL(pdf, T('subject', 'הנדון: מענה לערעור - שיבוץ תלמידות סופי לשנה"ל {{school_year}}'), 105, y, { size: 13, bold: true });
  y += 11;

  y = drawWrappedRTL(pdf, T('para1', 'בהמשך להודעת השיבוץ שנשלחה אליכם ולאחר קבלת המענה ממכם התקיימה ישיבת היוועצות עם וועדת הרבנים העירונית ולהלן מסקנותיה.'),
    RIGHT_X, LEFT_X, y, { size: 11.5, lineHeight: 5.5 });
  y += 2;
  y = drawWrappedRTL(pdf, T('para2', 'להזכירכם שיבוץ תלמידים בבתי ספר הינו בתחום סמכותה ואחריותה של הרשות המקומית. (הוראות כלליות סע\' 7א\') כהמשך לתהליך הרישום ועפ"י נוהל משה"ח כפי שמופיע בהנחיות, אנו בשלב של החלטות שיבוץ סופיות ומלאות למוסדות החינוך.'),
    RIGHT_X, LEFT_X, y, { size: 11.5, lineHeight: 5.5 });
  y += 2;
  y = drawWrappedRTL(pdf, T('parents_note', 'העתק החלטת השיבוץ נשלח להורים, הנכם מתבקשים להסדיר עמם את תהליכי הרישום והקבלה.'),
    RIGHT_X, LEFT_X, y, { size: 11.5, lineHeight: 5.5 });
  y += 2;
  drawRTL(pdf, T('attachment_note', 'רצ"ב רשימת התלמידות.'), RIGHT_X, y, { size: 11.5, bold: true });  y += 7;
  y = drawWrappedRTL(pdf, T('appeal_note', 'כאמור בהנחיות ניתן לערער לוועדת הערר במחוז בדוא"ל vaadat_arar@education.gov.il.'),
    RIGHT_X, LEFT_X, y, { size: 11.5, lineHeight: 5.5 });
  y += 7;
  drawSeminarSignature(pdf, y, 'seminar_final', data);
}

function drawStudentsListPage(pdf, data, isFinal, addLetterheadPage) {
  // הניירת מכילה את "אגף החינוך" ו"בס"ד" — לא צריך לחזור
  const slug = isFinal ? 'seminar_final' : 'seminar_initial';
  const title = tpl(slug, 'table_title', data, 'רשימת תלמידות לשיבוץ — {{seminar_name}}');
  drawCenteredRTL(pdf, title, 105, 58, { size: 14, bold: true });
  // אם הטבלה ארוכה ותגלוש, נפתח עמוד נוסף עם כותרת המשך
  const onNewPage = addLetterheadPage ? () => {
    addLetterheadPage(false);
    drawCenteredRTL(pdf, `${title} (המשך)`, 105, 58, { size: 14, bold: true });
    return 68;
  } : null;
  return drawStudentsTable(pdf, data.girls, 68, { onNewPage });
}

// ============================================================
// מכתב למוסד יסודי — ציור ל-PDF (מקביל ל-seminar_final)
// ============================================================
function drawSourceSchoolLetter(pdf, data) {
  const RIGHT_X = 190, LEFT_X = 20;
  // שם המנהלת לפנייה — עם אופציית קיצור שם פרטי לאות ("ר. כהן") אם data.use_initial
  const _fn = (data.contact_first_name || '').trim();
  const _ln = (data.contact_last_name || '').trim();
  const _useInitial = data.use_initial || (typeof EC_STATE !== 'undefined' && EC_STATE && EC_STATE.useNameInitial);
  const _fnDisp = (_useInitial && _fn) ? (_fn.charAt(0) + '.') : _fn;
  data.contact_full = `${data.contact_title || ''} ${_fnDisp} ${_ln}`.replace(/\s+/g, ' ').trim();
  const hasContact = !!(_fn || _ln);

  const T = (id, fb) => tpl('source_school', id, data, fb);
  const dt = _twoDates(data.letter_date ? new Date(data.letter_date) : new Date());
  drawRTL(pdf, dt.hebrew, RIGHT_X, 50, { size: 10 });
  drawRTL(pdf, dt.latin,  RIGHT_X, 55, { size: 10 });

  let y = 68;
  drawRTL(pdf, T('greeting', 'לכבוד'), RIGHT_X, y, { size: 12 });  y += 6;
  // אם אין שם מנהלת — מדלגים על שורת השם, והפנייה היא "הנהלת [מוסד]".
  if (hasContact) { drawRTL(pdf, T('contact_name', '{{contact_full}}'), RIGHT_X, y, { size: 12, bold: true });  y += 5; }
  drawRTL(pdf, T('contact_role', 'הנהלת {{institution_name}}'), RIGHT_X, y, { size: 12 });  y += 9;
  drawRTL(pdf, T('shalom', 'שלום רב,'), RIGHT_X, y, { size: 12 });  y += 10;

  drawCenteredRTL(pdf, T('subject', 'הנדון: שיבוץ בוגרות מוסדכם לשנה"ל {{school_year}}'), 105, y, { size: 13, bold: true });
  y += 11;

  y = drawWrappedRTL(pdf, T('para1', 'בהמשך לתהליך הרישום והשיבוץ לסמינרים לשנה"ל {{school_year}}, מצורפת בזאת רשימת בוגרות מוסדכם והשיבוץ שנקבע לכל אחת מהן.'),
    RIGHT_X, LEFT_X, y, { size: 11.5, lineHeight: 5.5 });
  y += 2;
  y = drawWrappedRTL(pdf, T('para2', 'נודה לכם על שיתוף הפעולה, ונשמח לעמוד לרשותכם בכל שאלה.'),
    RIGHT_X, LEFT_X, y, { size: 11.5, lineHeight: 5.5 });
  y += 2;
  drawRTL(pdf, T('attachment_note', 'רצ"ב רשימת הבוגרות ושיבוצן.'), RIGHT_X, y, { size: 11.5, bold: true });  y += 20;  // רווח ~3 שורות לפני החתימה
  // חתימה — שני חותמים, שניהם לא מודגשים (התפקיד כבר משולב בשורה)
  drawRTL(pdf, T('signature_open', 'בברכה מרובה'), RIGHT_X, y, { size: 12 });  y += 7;
  drawRTL(pdf, T('signer_name', ''), RIGHT_X, y, { size: 12 });  y += 5;
  drawRTL(pdf, T('signer_role', ''), RIGHT_X, y, { size: 12 });  y += 8;
  // העתקים — מצוירים רק אם הוגדרו (במכתב הזה ריקים → לא מופיעים)
  const _cl = T('copies_label', '');
  if (_cl && _cl.trim()) { drawRTL(pdf, _cl, RIGHT_X, y, { size: 10, bold: true }); y += 5; }
  for (let i = 1; i <= 5; i++) {
    const _cp = T(`copies_line${i}`, '');
    if (_cp && _cp.trim()) { drawRTL(pdf, _cp, RIGHT_X, y, { size: 10 }); y += 4.5; }
  }
}

// עמוד רשימת הבוגרות (טבלה) — מקביל ל-drawStudentsListPage
function drawSchoolGirlsListPage(pdf, data, addLetterheadPage) {
  const title = tpl('source_school', 'table_title', data, 'רשימת בוגרות מוסדכם ושיבוצן — {{institution_name}}');
  drawCenteredRTL(pdf, title, 105, 58, { size: 14, bold: true });
  const onNewPage = addLetterheadPage ? () => {
    addLetterheadPage(false);
    drawCenteredRTL(pdf, `${title} (המשך)`, 105, 58, { size: 14, bold: true });
    return 68;
  } : null;
  return drawSchoolGirlsTable(pdf, data.girls, 68, { onNewPage });
}

// טבלת בוגרות למכתב מוסד יסודי — עמודות: סמינר שובצה | שם פרטי | שם משפחה | מס'
// (מקביל ל-drawStudentsTable, אך מציג את הסמינר במקום מוסד, וללא ת.ז)
function drawSchoolGirlsTable(pdf, girls, startY, opts = {}) {
  const tableW = 178;
  const leftX = (210 - tableW) / 2;
  // index 0 = הקצה השמאלי (סמינר), index 3 = הקצה הימני (מס')
  const colsW   = [78,            42,          46,           12];
  const headers = ['סמינר שובצה', 'שם פרטי', 'שם משפחה', 'מס\''];
  const rowH = 7, headH = 8;
  const PAGE_BOTTOM = 251;
  const onNewPage = opts.onNewPage;

  function drawHeader(yTop) {
    pdf.setFont('David', 'bold');
    pdf.setFontSize(11);
    pdf.setDrawColor(30, 58, 138);
    pdf.setLineWidth(0.4);
    pdf.setFillColor(219, 234, 254);
    pdf.rect(leftX, yTop, tableW, headH, 'FD');
    let x = leftX;
    for (let c = 0; c < colsW.length; c++) {
      const w = colsW[c];
      if (c < colsW.length - 1) pdf.line(x + w, yTop, x + w, yTop + headH);
      pdf.text(bidi(headers[c]), x + w / 2, yTop + 5.5, { align: 'center' });
      x += w;
    }
    return yTop + headH;
  }

  let pageTopY = startY;
  let y = drawHeader(startY);
  pdf.setFont('David', 'normal');
  pdf.setFontSize(10.5);
  const rows = [...(girls || [])].sort((a, b) => {
    const f = HE_CMP((a.family_name || ''), b.family_name || '');
    if (f !== 0) return f;
    return HE_CMP((a.first_name || ''), b.first_name || '');
  });

  if (rows.length === 0) {
    pdf.line(leftX, y, leftX + tableW, y);
    pdf.text(bidi('אין תלמידות'), leftX + tableW / 2, y + 5.5, { align: 'center' });
    y += rowH;
    pdf.line(leftX, y, leftX + tableW, y);
    pdf.rect(leftX, pageTopY, tableW, y - pageTopY);
    return y;
  }

  for (let r = 0; r < rows.length; r++) {
    if (y + rowH > PAGE_BOTTOM && onNewPage) {
      pdf.line(leftX, y, leftX + tableW, y);
      pdf.rect(leftX, pageTopY, tableW, y - pageTopY);
      const newY = onNewPage();
      pageTopY = newY;
      y = drawHeader(newY);
      pdf.setFont('David', 'normal');
      pdf.setFontSize(10.5);
    }
    const g = rows[r];
    pdf.line(leftX, y, leftX + tableW, y);
    let cx = leftX;
    const values = [g.placement_seminar || '', g.first_name || '', g.family_name || '', String(r + 1)];
    const isHebCol = [true, true, true, false];
    for (let c = 0; c < colsW.length; c++) {
      const w = colsW[c];
      if (c < colsW.length - 1) pdf.line(cx + w, y, cx + w, y + rowH);
      const v = values[c];
      if (isHebCol[c]) pdf.text(bidi(v), cx + w / 2, y + 5, { align: 'center' });
      else             pdf.text(v,       cx + w / 2, y + 5, { align: 'center' });
      cx += w;
    }
    y += rowH;
  }
  pdf.line(leftX, y, leftX + tableW, y);
  pdf.rect(leftX, pageTopY, tableW, y - pageTopY);
  return y;
}

// בונה את ה־HTML של המכתב לפי תבנית + נתונים  [נשמר לתאימות; לא בשימוש בגנרטור החדש]
function buildLetterHTML(template, data, letterheadDataUrl) {
  const A4_W = 794, A4_H = 1123;

  // אזור בטוח: אחרי הלוגו למעלה, לפני הפוטר למטה
  const PAD_TOP = 155;
  const PAD_BOTTOM = 145;
  const PAD_RIGHT = 85;
  const PAD_LEFT = 85;

  // סגנון משותף — ניירת כרקע, פונט David Libre (חופשי, דומה ל־David הקלאסי)
  const baseStyle = `
    width: ${A4_W}px;
    height: ${A4_H}px;
    background-image: url('${letterheadDataUrl}');
    background-size: 100% 100%;
    background-repeat: no-repeat;
    font-family: 'David Libre', 'David', 'Times New Roman', serif;
    direction: rtl;
    text-align: right;
    color: #000;
    position: relative;
    box-sizing: border-box;
    padding: ${PAD_TOP}px ${PAD_RIGHT}px ${PAD_BOTTOM}px ${PAD_LEFT}px;
    line-height: 1.5;
    font-size: 14px;
  `;

  const signature = `
    <div style="margin-top: 26px; font-size: 14px;">
      <div>באיחולי הצלחה ורוב נחת</div>
      <div style="margin-top: 14px;">בברכה,</div>
      <div style="font-weight: 700; margin-top: 4px;">יהודה קורנבליט</div>
      <div>מנהל אגף החינוך</div>
      <div>עיריית ביתר עילית</div>
    </div>
  `;

  const seminarSignature = `
    <div style="margin-top: 22px; font-size: 14px;">
      <div>בברכה,</div>
      <div style="font-weight: 700; margin-top: 4px;">יהודה קורנבליט</div>
      <div>מנהל אגף החינוך</div>
    </div>
    <div style="margin-top: 18px; font-size: 11.5px; color: #222;">
      <div style="font-weight: 600;">העתקים:</div>
      <div>הרב דוד זלץ סגן ומ"מ ראש העיר ומחזיק תיק חינוך</div>
      <div>גב' איריס הורביץ, מפקחת כוללת על יסודי בנות, משרד החינוך</div>
      <div>גב' רחל סולימן, מפקחת מתאמת וכוללת, משרד החינוך</div>
      <div>וועדת ערר - מחוז חרדי</div>
    </div>
  `;

  // הנדון — תמיד ממורכז, מודגש, עם רווח אנכי
  const subjectStyle = `text-align: center; font-weight: 700; margin: 16px 0 18px; font-size: 15px;`;

  // טבלת בנות — קומפקטית, גבולות מלאים
  const tableHTML = (girls) => {
    const rows = (girls || []).map((g, i) => `
      <tr>
        <td style="border:1px solid #1e3a8a; padding:4px 6px; text-align:center;">${i+1}</td>
        <td style="border:1px solid #1e3a8a; padding:4px 6px; text-align:center;">${g.national_id || ''}</td>
        <td style="border:1px solid #1e3a8a; padding:4px 6px; text-align:right;">${g.family_name || ''}</td>
        <td style="border:1px solid #1e3a8a; padding:4px 6px; text-align:right;">${g.first_name || ''}</td>
        <td style="border:1px solid #1e3a8a; padding:4px 6px; text-align:right;">${g.source_school || ''}</td>
      </tr>
    `).join('') || `<tr><td colspan="5" style="border:1px solid #1e3a8a; padding:10px; text-align:center; color:#666;">אין תלמידות</td></tr>`;
    return `
      <table style="width:85%; margin:0 auto; border-collapse:collapse; font-size:12.5px; border:2px solid #1e3a8a;">
        <thead>
          <tr>
            <th style="border:1px solid #1e3a8a; padding:5px 7px; background:#dbeafe; font-weight:700; width:38px;">מ.ס.</th>
            <th style="border:1px solid #1e3a8a; padding:5px 7px; background:#dbeafe; font-weight:700;">מספר זהות</th>
            <th style="border:1px solid #1e3a8a; padding:5px 7px; background:#dbeafe; font-weight:700;">שם משפחה</th>
            <th style="border:1px solid #1e3a8a; padding:5px 7px; background:#dbeafe; font-weight:700;">שם פרטי</th>
            <th style="border:1px solid #1e3a8a; padding:5px 7px; background:#dbeafe; font-weight:700;">מוסד</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  };

  if (template === 'parents') {
    const seminarLine = data.seminar_code
      ? `${data.seminar_name} (${data.seminar_code})`
      : (data.seminar_name || '________________');
    return `<div style="${baseStyle}">
      <div style="margin-bottom: 10px;">לכבוד</div>
      <div style="margin-bottom: 4px;">הורי התלמידה <b>${data.girl_full_name || '________'}</b></div>
      <div style="margin-bottom: 12px;">בדוא"ל</div>
      <div style="margin-bottom: 6px;">שלום וברכה,</div>
      <div style="${subjectStyle}">הנדון: מענה לפנייתכם לשיבוץ בתכם לשנה"ל ${data.school_year || 'תשפ"ז'}</div>
      <div style="text-align: justify; margin-bottom: 14px;">
        במענה לפנייתכם אודות בקשת שיבוץ לתיכון עבור בתכם תחי' לשנת הלימודים ${data.school_year || 'תשפ"ז'}
        לאחר עיון בפנייתכם ובחינת ההיבטים, ובהתבסס על כלל השיקולים הנ"ל, הוחלט כי בתכם תשובץ בסמינר:
        <b>${seminarLine}</b>.
      </div>
      <div style="margin-bottom: 10px;">החלטה זו הינה על דעת וועדת הרבנים העירונית.</div>
      <div style="margin-bottom: 18px;">הקבלה לסמינר מותנית ברישום לסמינר ועמידה בכללי הקבלה.</div>
      ${signature}
      <div style="position: absolute; bottom: ${PAD_BOTTOM + 8}px; right: ${PAD_RIGHT}px; left: ${PAD_LEFT}px;
                  text-align: center; font-size: 11px; color: #555;">
        על פי חוק ניתן לערער למנהל המחוז במשרד החינוך
      </div>
    </div>`;
  }

  if (template === 'seminar_initial') {
    const dt = formatHebrewDate(data.letter_date ? new Date(data.letter_date) : new Date());
    return `<div style="${baseStyle}">
      <div style="text-align: center; font-weight: 700; font-size: 20px; margin-bottom: 12px;">אגף החינוך</div>
      <div style="font-size: 12px; color: #333; margin-bottom: 18px; text-align: right;">
        <div>${dt.hebrew}</div>
        <div>${dt.latin}</div>
      </div>
      <div style="margin-bottom: 8px;">לכבוד</div>
      <div style="margin-bottom: 4px;"><b>${data.contact_full || '________________'}</b></div>
      <div style="margin-bottom: 12px;">מנהל סמינר "<b>${data.seminar_name || '________'}</b>"</div>
      <div style="margin-bottom: 6px;">שלום רב,</div>
      <div style="${subjectStyle}">הנדון: שיבוץ תלמידות במוסדכם לשנה"ל ${data.school_year || 'תשפ"ז'}</div>
      <div style="text-align: justify; margin-bottom: 10px;">
        שיבוץ תלמידים בבתי ספר הינו בתחום סמכותה ואחריותה של הרשות המקומית. (הוראות כלליות סע' 7א')
      </div>
      <div style="text-align: justify; margin-bottom: 10px;">
        כהמשך לתהליך הרישום ועפ"י נוהל משה"ח כפי שמופיע בהנחיות, אנו בשלב של החלטות שיבוץ סופיות ומלאות למוסדות החינוך.
      </div>
      <div style="text-align: justify; margin-bottom: 10px;">
        לאחר דין ודברים שהתנהל בוועדת הרבנים העירונית ולאחר עבודת צוות מעמיקה ע"פ הנחיות משרד החינוך וגורמי נוספים ברשות,
        הוחלט שבבית ספרכם תשובצנה תלמידות בנוסף לאלו שכבר משובצות אצלכם.
      </div>
      <div style="margin-bottom: 10px;">הודעה להורים תשלח בהמשך ועם פנייתם אליכם הנכם מתבקשים להסדיר עמם את תהליכי הרישום והקבלה.</div>
      <div style="margin-bottom: 10px;"><b>רצ"ב רשימת התלמידות.</b></div>
      <div style="margin-bottom: 10px;">
        השגה על השיבוץ ניתן להגיש התייחסות עניינית בכתב לכתובת דוא"ל
        <span style="direction:ltr; unicode-bidi: embed;">seminar@5888111.co.il</span>
        עד 3 ימי עבודה מיום קבלת מכתב שיבוץ זה. מכתבכם יוצג בוועדת הרבנים.
      </div>
      <div style="margin-bottom: 14px;">
        כאמור בהנחיות ניתן לערער לועדת הערר במחוז בדוא"ל
        <span style="direction:ltr; unicode-bidi: embed;">vaadat_arar@education.gov.il</span>.
      </div>
      ${seminarSignature}
    </div>
    <div style="${baseStyle} page-break-before: always;">
      <div style="text-align: center; font-weight: 700; font-size: 20px; margin-bottom: 10px;">אגף החינוך</div>
      <div style="text-align: center; font-weight: 700; font-size: 16px; margin-bottom: 22px;">רשימת תלמידות לשיבוץ — ${data.seminar_name || ''}</div>
      ${tableHTML(data.girls)}
    </div>`;
  }

  if (template === 'seminar_final') {
    return `<div style="${baseStyle}">
      <div style="text-align: center; font-weight: 700; margin-bottom: 16px;">בס"ד</div>
      <div style="margin-bottom: 8px;">לכבוד</div>
      <div style="margin-bottom: 4px;"><b>${data.contact_full || '________________'}</b></div>
      <div style="margin-bottom: 12px;">הנהלת סמינר <b>${data.seminar_name || '_______________'}</b></div>
      <div style="margin-bottom: 6px;">שלום רב,</div>
      <div style="${subjectStyle}">הנדון: מענה לערעור - שיבוץ תלמידות סופי לשנה"ל ${data.school_year || 'תשפ"ז'}</div>
      <div style="text-align: justify; margin-bottom: 10px;">
        בהמשך להודעת השיבוץ שנשלחה אליכם ולאחר קבלת המענה ממכם התקיימה ישיבת היוועצות עם וועדת הרבנים העירונית ולהלן מסקנותיה.
      </div>
      <div style="text-align: justify; margin-bottom: 10px;">
        להזכירכם שיבוץ תלמידים בבתי ספר הינו בתחום סמכותה ואחריותה של הרשות המקומית. (הוראות כלליות סע' 7א')
        כהמשך לתהליך הרישום ועפ"י נוהל משה"ח כפי שמופיע בהנחיות, אנו בשלב של החלטות שיבוץ סופיות ומלאות למוסדות החינוך.
      </div>
      <div style="margin-bottom: 10px;">העתק החלטת השיבוץ נשלח להורים, הנכם מתבקשים להסדיר עמם את תהליכי הרישום והקבלה.</div>
      <div style="margin-bottom: 10px;"><b>רצ"ב רשימת התלמידות.</b></div>
      <div style="margin-bottom: 14px;">
        כאמור בהנחיות ניתן לערער לוועדת הערר במחוז בדוא"ל
        <span style="direction:ltr; unicode-bidi: embed;">vaadat_arar@education.gov.il</span>.
      </div>
      ${seminarSignature.replace('העתקים:', 'העתקים: וועדת הרבנים העירונית')}
    </div>
    <div style="${baseStyle} page-break-before: always;">
      <div style="text-align: center; font-weight: 700; margin-bottom: 12px;">בס"ד</div>
      <div style="text-align: center; font-weight: 700; font-size: 16px; margin-bottom: 22px;">רשימת תלמידות לשיבוץ — ${data.seminar_name || ''}</div>
      ${tableHTML(data.girls)}
    </div>`;
  }

  throw new Error(`תבנית לא מוכרת: ${template}`);
}

// המתנה לטעינת פונט David Libre (חיוני: html2canvas חייב פונט מוכן לפני הרינדור)
async function waitForFonts() {
  if (document.fonts && document.fonts.ready) {
    try { await document.fonts.load('14px "David Libre"'); } catch (e) {}
    try { await document.fonts.load('700 14px "David Libre"'); } catch (e) {}
    try { await document.fonts.ready; } catch (e) {}
  }
}

// יצירת PDF מהתבנית — מחזיר Blob של PDF.
// גרסה חדשה: טקסט נטיב (וקטור) ב־PDF, חד לחלוטין בכל זום, קובץ קטן.
// הניירת כתמונת JPG מקורית (1653×2338) ללא דגימה מחדש.
async function generateLetterPDF(template, data) {
  console.log('[PDF] generateLetterPDF v5 — with short_note + extra_letter, template:', template);
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });

  await embedDavidFont(pdf);
  const letterhead = await loadLetterhead();
  await ensureFormTemplateContent(template);  // טוען טקסטים מ־DB

  const addLetterheadPage = (isFirst) => {
    if (!isFirst) pdf.addPage();
    // הוסף את הניירת ככה שתכסה את כל ה־A4 (210×297 מ"מ)
    pdf.addImage(letterhead, 'JPEG', 0, 0, 210, 297, undefined, 'NONE');
  };

  let lastY = 65;
  if (template === 'parents' || template === 'parents_no_inquiry') {
    addLetterheadPage(true);
    lastY = drawParentsLetter(pdf, data, template);
  } else if (template === 'seminar_initial') {
    addLetterheadPage(true);
    drawSeminarInitialLetter(pdf, data);
    addLetterheadPage(false);
    lastY = drawStudentsListPage(pdf, data, false, addLetterheadPage);
  } else if (template === 'seminar_final') {
    addLetterheadPage(true);
    drawSeminarFinalLetter(pdf, data);
    addLetterheadPage(false);
    lastY = drawStudentsListPage(pdf, data, true, addLetterheadPage);
  } else if (template === 'source_school') {
    addLetterheadPage(true);
    drawSourceSchoolLetter(pdf, data);
    addLetterheadPage(false);
    lastY = drawSchoolGirlsListPage(pdf, data, addLetterheadPage);
  } else {
    throw new Error('תבנית לא מוכרת: ' + template);
  }

  // === הערה חד־פעמית (אחרי המכתב / הטבלה, באותו עמוד אם יש מקום, אחרת עמוד חדש) ===
  if (data.short_note && data.short_note.trim()) {
    appendShortNote(pdf, data.short_note, lastY, addLetterheadPage);
  }

  // === מכתב נוסף (תמיד עמוד חדש עם ניירת) ===
  if (data.extra_letter && data.extra_letter.trim()) {
    appendExtraLetterPage(pdf, data.extra_letter, template, data, addLetterheadPage);
  }

  return pdf.output('blob');
}

// === Helper: ציור פסקה עם wrap + תמיכה במעבר עמוד אוטומטי עם ניירת ===
// מחזיר y סופי אחרי כל הטקסט (אולי בעמוד אחר).
function drawWrappedRTL_paginated(pdf, text, rightX, leftX, startY, opts, addLetterheadPage, pageBottom = 268, pageTopAfterBreak = 65) {
  pdf.setFont('David', opts.bold ? 'bold' : 'normal');
  pdf.setFontSize(opts.size || 11);
  const lineH = opts.lineHeight || ((opts.size || 11) * 0.45);
  const maxW = rightX - leftX;
  const justify = opts.justify !== false;
  let y = startY;
  // פיצול לפי שבירת שורה ידנית — כל חלק פסקה עצמאית.
  const paragraphs = (text || '').split(/\r?\n/);
  for (const para of paragraphs) {
    const lines = pdf.splitTextToSize(para, maxW);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (y + lineH > pageBottom && addLetterheadPage) {
        addLetterheadPage(false);
        y = pageTopAfterBreak;
        pdf.setFont('David', opts.bold ? 'bold' : 'normal');
        pdf.setFontSize(opts.size || 11);
      }
      const isLast = (i === lines.length - 1);
      const words = line.split(/\s+/).filter(w => w);
      const lineHasHebrew = HAS_HEBREW.test(line);
      if (!justify || isLast || words.length < 2 || !lineHasHebrew) {
        pdf.text(lineHasHebrew ? '‏' + bidi(line) : line, rightX, y, { align: 'right' });
      } else {
        const widths = words.map(w => pdf.getTextWidth(w));
        const totalW = widths.reduce((a, b) => a + b, 0);
        const gap = (maxW - totalW) / (words.length - 1);
        let x = rightX;
        for (let j = 0; j < words.length; j++) {
          const w = words[j];
          pdf.text(HAS_HEBREW.test(w) ? '‏' + bidi(w) : w, x, y, { align: 'right' });
          x -= widths[j] + gap;
        }
      }
      y += lineH;
    }
  }
  return y;
}

// === הערה קצרה חד־פעמית — מצוירת אחרי תוכן המכתב/הטבלה ===
// סגנון אסתטיקה־של־מכתב: פס מפריד דק + תווית מודגשת + טקסט רגיל.
// לא קופסה צבעונית — אנחנו במכתב רשמי, לא ב־UI.
function appendShortNote(pdf, noteText, lastY, addLetterheadPage) {
  const RIGHT_X = 190, LEFT_X = 20;
  const PAGE_BOTTOM = 240;          // מעל הפוטר הקבוע במכתב להורים (מתחיל ב-y=248)
  const GAP_ABOVE = 10;             // רווח לפני ההערה
  const LINE_H = 5.5;

  // חישוב גובה (כדי להחליט אם דרוש עמוד חדש)
  pdf.setFont('David', 'normal');
  pdf.setFontSize(11);
  const lines = pdf.splitTextToSize(noteText, RIGHT_X - LEFT_X);
  const neededH = 4 /* פס + רווח */ + 6 /* תווית */ + lines.length * LINE_H;

  let y = lastY + GAP_ABOVE;
  if (y + neededH > PAGE_BOTTOM) {
    addLetterheadPage(false);
    y = 65;
  }

  // פס מפריד עדין (לא רחב כל הדף — קצר וממורכז במרכז למטה לשמאל)
  pdf.setDrawColor(180);
  pdf.setLineWidth(0.3);
  pdf.line(LEFT_X + 35, y, RIGHT_X - 35, y);
  y += 5;

  // תווית "הערה:" מודגשת — באותו פונט וגודל של גוף המכתב
  pdf.setFont('David', 'bold');
  pdf.setFontSize(11);
  pdf.setTextColor(0, 0, 0);
  pdf.text(bidi('הערה:'), RIGHT_X, y, { align: 'right' });
  y += 6;

  // גוף ההערה — כמו טקסט רגיל במכתב
  pdf.setFont('David', 'normal');
  lines.forEach(line => {
    pdf.text('‏' + bidi(line), RIGHT_X, y, { align: 'right' });
    y += LINE_H;
  });
}

// === מכתב נוסף — עמוד שלם חדש עם ניירת, בסגנון מכתב רשמי ===
// תומך בריבוי עמודים (אם הטקסט ארוך) + חתימה שתואמת את תבנית האב.
function appendExtraLetterPage(pdf, extraText, template, data, addLetterheadPage) {
  const RIGHT_X = 190, LEFT_X = 20;
  addLetterheadPage(false);
  let y = 60;

  // תאריך עברי + לועזי בראש (כמו במכתבי הסמינר)
  const dt = _twoDates(data.letter_date ? new Date(data.letter_date) : new Date());
  drawRTL(pdf, dt.hebrew, RIGHT_X, y, { size: 10 });  y += 5;
  drawRTL(pdf, dt.latin,  RIGHT_X, y, { size: 10 });  y += 10;

  // לכבוד — תלוי תבנית
  drawRTL(pdf, 'לכבוד', RIGHT_X, y, { size: 12 });  y += 6;
  // גם "הורים - ללא פניה" הוא מכתב להורים (לא לסמינר)
  const isParents = template === 'parents' || template === 'parents_no_inquiry';
  if (isParents) {
    drawRTL(pdf, `הורי התלמידה ${data.girl_full_name || ''}`, RIGHT_X, y, { size: 12, bold: true });
    y += 9;
  } else {
    // seminar_initial / seminar_final
    if (data.contact_full) { drawRTL(pdf, data.contact_full, RIGHT_X, y, { size: 12, bold: true }); y += 5; }
    if (data.seminar_name) { drawRTL(pdf, `סמינר "${data.seminar_name}"`, RIGHT_X, y, { size: 12 }); y += 5; }
    y += 4;
  }
  drawRTL(pdf, 'שלום וברכה,', RIGHT_X, y, { size: 12 });  y += 10;

  // הנדון — מודגש ממורכז
  drawCenteredRTL(pdf, 'הנדון: הודעה נוספת', 105, y, { size: 13, bold: true });
  y += 11;

  // גוף — wrap עם תמיכה בריבוי עמודים. אזור בטוח 268.
  // אחרי מעבר עמוד, האזור הבטוח נשאר 268 (אין footer בעמודי המכתב הנוסף).
  y = drawWrappedRTL_paginated(pdf, extraText, RIGHT_X, LEFT_X, y,
    { size: 12, lineHeight: 6 }, addLetterheadPage, 268, 65);
  y += 12;

  // חתימה — תואמת לתבנית
  // אם אין מספיק מקום לחתימה (≥30mm) → עמוד נוסף לחתימה בלבד
  if (y + 30 > 268) {
    addLetterheadPage(false);
    y = 65;
  }

  if (isParents) {
    // חתימה כמו במכתב להורים (טקסטי החתימה של אותה תבנית)
    const T = (id, fb) => tpl(template, id, data, fb);
    drawRTL(pdf, T('signature_open', 'בברכה,'),     RIGHT_X, y, { size: 12 });           y += 6;
    drawRTL(pdf, T('signer_name', 'יהודה קורנבליט'), RIGHT_X, y, { size: 12, bold: true }); y += 5;
    drawRTL(pdf, T('signer_role', 'מנהל אגף החינוך'), RIGHT_X, y, { size: 12 });           y += 5;
    drawRTL(pdf, T('signer_dept', 'עיריית ביתר עילית'), RIGHT_X, y, { size: 12 });
  } else {
    // חתימת סמינר — כוללת רשימת העתקים (זהה למכתב הראשי)
    drawSeminarSignature(pdf, y, template, data);
  }
}

// הורד PDF — בעיקר לפיתוח/בדיקה
async function downloadLetterPDF(template, data, filename) {
  const blob = await generateLetterPDF(template, data);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || `מכתב-${template}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// --- בדיקה ידנית מהקונסול ---
// כדי לבדוק תבנית: window._testPDF('parents'/'seminar_initial'/'seminar_final')
// כדי לבדוק רב־עמוד: window._testPDF('seminar_initial', 50)  ← 50 בנות → גלישה לעמוד 3+
window._testPDF = async (template = 'parents', girlsCount) => {
  // אם ביקשת כמות בנות (לבדיקת רב־עמוד) — ייצור רשימה ארוכה
  const manyGirls = girlsCount ? Array.from({length: girlsCount}, (_, i) => ({
    national_id: String(100000000 + i),
    family_name: ['כהן','לוי','אברהם','גולדברג','שטרן','פרידמן','רוזן'][i % 7],
    first_name:  ['שרה','מרים','רחל','לאה','דבורה','חנה','אסתר'][i % 7],
    source_school: ['בי"ס נאות רחל','חיי שרה','מעיינות בית רבקה','בית יעקב חסידי'][i % 4],
  })) : null;
  const sample = {
    parents: {
      girl_full_name: 'שרה כהן',
      parent_email: 'family.cohen@gmail.com',
      seminar_name: 'בית יעקב הוותיק',
      seminar_code: '888001',
      school_year: 'תשפ"ז',
    },
    seminar_initial: {
      contact_full: 'מורי וגב\' רחל לוי',
      seminar_name: 'בית יעקב הוותיק',
      school_year: 'תשפ"ז',
      letter_date: new Date().toISOString(),
      girls: [
        { national_id: '123456789', family_name: 'כהן',    first_name: 'שרה',  source_school: 'בי"ס נאות רחל' },
        { national_id: '234567890', family_name: 'לוי',    first_name: 'מרים', source_school: 'חיי שרה' },
        { national_id: '345678901', family_name: 'אברהם', first_name: 'רחל',  source_school: 'מעיינות בית רבקה' },
      ],
    },
    seminar_final: {
      contact_full: 'מורי וגב\' רחל לוי',
      seminar_name: 'בית יעקב הוותיק',
      school_year: 'תשפ"ז',
      girls: [
        { national_id: '123456789', family_name: 'כהן',    first_name: 'שרה',  source_school: 'בי"ס נאות רחל' },
        { national_id: '234567890', family_name: 'לוי',    first_name: 'מרים', source_school: 'חיי שרה' },
      ],
    },
  };
  // אם ביקשת רב־עמוד — דחוף את ה־manyGirls לתוך הדאטה הרלוונטית
  if (manyGirls) {
    if (sample.seminar_initial) sample.seminar_initial.girls = manyGirls;
    if (sample.seminar_final)   sample.seminar_final.girls   = manyGirls;
  }
  await downloadLetterPDF(template, sample[template], `test-${template}.pdf`);
};

