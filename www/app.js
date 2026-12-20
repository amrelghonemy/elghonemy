'use strict';
/* الغنيمي — تطبيق تنظيم توزيع المساعدات.
   أوفلاين-أولًا: البيانات محفوظة في localStorage، وبتتزامن مع Supabase (PostgreSQL + RLS) بعد تسجيل دخول المسؤول. */

var STORAGE_KEY = 'elghonemy-data-v1';
var AUTH_KEY = 'elghonemy-auth-v1';
var DEMO_SEED_KEY = 'elghonemy-demo-seeded-v1';
var DEMO_SEED_ENABLED = false; // البيانات التجريبية اتقفلت — التطبيق بقى شغال على قاعدة البيانات الحقيقية
var PHONE_SUGGESTIONS = ['المحفظة', 'كاش', 'صاحب البيت', 'الزوجة', 'الابن', 'الأخ', 'الجار', 'أخرى'];
var MAX_PHONES = 3;
var DEFAULT_CENTER = [30.0444, 31.2357]; // القاهرة كمركز افتراضي للخريطة

var AID_TYPES = {
  money: { label: 'فلوس', chip: 'chip-money' },
  meals: { label: 'وجبات', chip: 'chip-meals' },
  other: { label: 'مساعدات أخرى', chip: 'chip-other' }
};

/* أيقونات SVG خطية للواجهة (بدون إيموجي) */
var SVG_ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/><path d="M9.5 20v-5h5v5"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-3.8-3.8"/></svg>',
  gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="8" width="17" height="4"/><path d="M5.5 12v9h13v-9M12 8v13M12 8c-4 0-5-2-4.2-3.8C8.5 2.7 12 4.5 12 8zm0 0c4 0 5-2 4.2-3.8C15.5 2.7 12 4.5 12 8z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 21s6.5-5.6 6.5-10.3A6.5 6.5 0 1 0 5.5 10.7C5.5 15.4 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2" fill="currentColor" stroke="none"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4z"/><path d="M9 4v14M15 6v14"/></svg>'
};
function inlineIcon(name) {
  return '<span class="inline-icon" aria-hidden="true">' + SVG_ICONS[name] + '</span>';
}
function avatarLetter(name) {
  var t = String(name || '').trim();
  return t ? t.charAt(0) : '؟';
}

/* ---------- التخزين ---------- */
function emptyData() {
  return { families: [], aids: [], tombstones: { families: [], aids: [] }, ownerId: null, lastSyncAt: 0 };
}
function normalizeData(d) {
  if (!d || !Array.isArray(d.families) || !Array.isArray(d.aids)) return emptyData();
  if (!d.tombstones || !Array.isArray(d.tombstones.families)) d.tombstones = { families: [], aids: [] };
  if (!Array.isArray(d.tombstones.aids)) d.tombstones.aids = [];
  if (d.ownerId === undefined) d.ownerId = null;
  if (d.lastSyncAt === undefined) d.lastSyncAt = 0;
  // توافق مع البيانات القديمة: ضبط createdAt/updatedAt
  d.families.forEach(function (f) {
    if (f.createdAt == null) f.createdAt = f.updatedAt || Date.now();
    if (f.updatedAt == null) f.updatedAt = f.createdAt;
  });
  d.aids.forEach(function (a) {
    if (a.createdAt == null) a.createdAt = a.updatedAt || Date.now();
    if (a.updatedAt == null) a.updatedAt = a.createdAt;
  });
  return d;
}
function loadData() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // أول تشغيل: بيانات تجريبية مؤقتة لو مفعّلة ومفيش بيانات سابقة
      if (DEMO_SEED_ENABLED && window.ELGHONEMY_DEMO && !localStorage.getItem(DEMO_SEED_KEY)) {
        var demo = normalizeData(JSON.parse(JSON.stringify(window.ELGHONEMY_DEMO)));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(demo));
        localStorage.setItem(DEMO_SEED_KEY, '1');
        return demo;
      }
      return emptyData();
    }
    return normalizeData(JSON.parse(raw));
  } catch (e) {
    return emptyData();
  }
}
function saveData() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data)); } catch (e) { /* مساحة ممتلئة أو وضع خاص */ }
}
/* حذف البيانات التجريبية القديمة (demo-*) قبل أول مزامنة حقيقية */
function stripDemoData() {
  var d = state.data;
  var isDemo = function (x) { return x && typeof x.id === 'string' && x.id.indexOf('demo-') === 0; };
  var bf = d.families.length, ba = d.aids.length;
  d.families = d.families.filter(function (f) { return !isDemo(f); });
  d.aids = d.aids.filter(function (a) { return !isDemo(a); });
  d.tombstones.families = d.tombstones.families.filter(function (t) { return !isDemo(t); });
  d.tombstones.aids = d.tombstones.aids.filter(function (t) { return !isDemo(t); });
  return bf !== d.families.length || ba !== d.aids.length;
}

/* ---------- الحالة ---------- */
var state = {
  data: loadData(),
  view: 'families',           // families | aids | familyDetail | familyForm | aidForm
  tab: 'families',            // التاب الحالي في الشريط السفلي
  selectedFamilyId: null,
  editingFamilyId: null,
  editingAidId: null,
  aidFormFamilyId: null,      // أسرة مختارة افتراضياً عند فتح نموذج مساعدة
  searchQuery: '',
  aidFilter: 'all'
};

var activeMaps = [];
function destroyMaps() {
  activeMaps.forEach(function (m) { try { m.remove(); } catch (e) {} });
  activeMaps = [];
}

/* ---------- أدوات ---------- */
function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function uid() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
}
function todayStr() {
  var d = new Date();
  var m = String(d.getMonth() + 1).padStart(2, '0');
  var day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}
function formatDateAr(dateStr) {
  if (!dateStr) return '—';
  var parts = dateStr.split('-');
  if (parts.length !== 3) return esc(dateStr);
  var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (isNaN(d.getTime())) return esc(dateStr);
  try {
    return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  } catch (e) {
    return parts[2] + '/' + parts[1] + '/' + parts[0];
  }
}
function formatMoney(amount) {
  var n = Number(amount);
  if (!isFinite(n)) return '—';
  // أرقام لاتينية كما هو مطلوب: 150 ج.م
  return n.toLocaleString('en-US') + ' ج.م';
}
function digitsOnly(s) { return String(s || '').replace(/[^\d]/g, ''); }
function telHref(num) {
  var cleaned = String(num || '').replace(/[^\d+]/g, '');
  return 'tel:' + cleaned;
}
function familyById(id) {
  return state.data.families.find(function (f) { return f.id === id; }) || null;
}
function aidsForFamily(familyId) {
  return state.data.aids
    .filter(function (a) { return a.familyId === familyId; })
    .sort(sortAidsDesc);
}
function sortAidsDesc(a, b) {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return (b.createdAt || 0) - (a.createdAt || 0);
}
function sortedFamilies() {
  return state.data.families.slice().sort(function (a, b) {
    return String(a.name).localeCompare(String(b.name), 'ar');
  });
}
function hasMonthlyAid(family) {
  return !!(family && family.monthlyAid != null && isFinite(Number(family.monthlyAid)) && Number(family.monthlyAid) > 0);
}
/* شواهد الحذف (tombstones) للمزامنة: بنحتفظ بنسخة كاملة من العنصر المحذوف عشان تتزامن مع السحابة */
function addTombstone(kind, entity, deletedAt) {
  var d = state.data;
  if (!d.tombstones || !Array.isArray(d.tombstones[kind])) d.tombstones = { families: [], aids: [] };
  var copy = Object.assign({}, entity);
  delete copy.deletedAt;
  copy.deletedAt = deletedAt;
  d.tombstones[kind] = d.tombstones[kind].filter(function (t) { return t.id !== entity.id; }).concat([copy]);
}
function removeTombstone(kind, id) {
  state.data.tombstones[kind] = state.data.tombstones[kind].filter(function (t) { return t.id !== id; });
}
function aidSummary(aid) {
  if (aid.type === 'money') return formatMoney(aid.amount);
  if (aid.type === 'meals') return String(aid.details || '').trim() || 'وجبات';
  return String(aid.description || '').trim() || 'مساعدة';
}

/* ---------- المودال (تأكيد الحذف) ---------- */
var modalResolver = null;
function showConfirm(title, text, confirmLabel) {
  return new Promise(function (resolve) {
    var overlay = document.getElementById('modalOverlay');
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalText').textContent = text;
    document.getElementById('modalConfirm').textContent = confirmLabel || 'تأكيد';
    overlay.hidden = false;
    modalResolver = resolve;
  });
}
function closeModal(value) {
  document.getElementById('modalOverlay').hidden = true;
  if (modalResolver) { var r = modalResolver; modalResolver = null; r(value); }
}
document.getElementById('modalConfirm').addEventListener('click', function () { closeModal(true); });
document.getElementById('modalCancel').addEventListener('click', function () { closeModal(false); });
document.getElementById('modalOverlay').addEventListener('click', function (e) {
  if (e.target === this) closeModal(false);
});

/* ---------- التنقل ---------- */
var appEl = document.getElementById('app');
var headerTitle = document.getElementById('headerTitle');
var backBtn = document.getElementById('backBtn');

function go(view, opts) {
  opts = opts || {};
  destroyMaps();
  state.view = view;
  if (opts.familyId !== undefined) state.selectedFamilyId = opts.familyId;
  if (opts.tab) state.tab = opts.tab;
  render();
  window.scrollTo(0, 0);
}
backBtn.addEventListener('click', function () {
  if (state.view === 'familyDetail') {
    go(state.tab);
  } else if (state.view === 'familyForm') {
    if (state.editingFamilyId) go('familyDetail', { familyId: state.editingFamilyId });
    else go('families', { tab: 'families' });
  } else if (state.view === 'aidForm') {
    if (state.editingAidId) {
      var aid = state.data.aids.find(function (a) { return a.id === state.editingAidId; });
      if (aid && familyById(aid.familyId)) { go('familyDetail', { familyId: aid.familyId }); return; }
    }
    if (state.aidFormFamilyId && familyById(state.aidFormFamilyId) && !state.editingAidId) {
      go('familyDetail', { familyId: state.aidFormFamilyId }); return;
    }
    go(state.tab);
  }
});
document.getElementById('navFamilies').addEventListener('click', function () {
  go('families', { tab: 'families' });
});
document.getElementById('navAids').addEventListener('click', function () {
  go('aids', { tab: 'aids' });
});

function render() {
  destroyMaps();
  var accountBtn = document.getElementById('accountBtn');
  // بوابة تسجيل الدخول (لو Supabase متظبط)
  if (!isLoggedIn()) {
    document.body.classList.add('auth-mode');
    backBtn.hidden = true;
    accountBtn.hidden = true;
    renderLogin();
    return;
  }
  document.body.classList.remove('auth-mode');
  var isSub = ['familyDetail', 'familyForm', 'aidForm'].indexOf(state.view) !== -1;
  backBtn.hidden = !isSub;
  accountBtn.hidden = isSub;
  // اللوجو الكامل ثابت على اليمين دايماً، وعنوان الصفحة في المنتصف

  document.getElementById('navFamilies').classList.toggle('active', state.tab === 'families');
  document.getElementById('navAids').classList.toggle('active', state.tab === 'aids');
  updateSyncUi();

  if (state.view === 'families') renderFamilies();
  else if (state.view === 'aids') renderAids();
  else if (state.view === 'familyDetail') renderFamilyDetail();
  else if (state.view === 'familyForm') renderFamilyForm();
  else if (state.view === 'aidForm') renderAidForm();
  else renderFamilies();
}

/* ---------- شاشة الأسر ---------- */
function emptyState(icon, title, text, btnLabel, btnId) {
  var btn = btnLabel ? '<button type="button" class="btn" id="' + btnId + '">' + esc(btnLabel) + '</button>' : '';
  return '<div class="empty"><div class="empty-icon" aria-hidden="true">' + icon + '</div>' +
    '<h3>' + esc(title) + '</h3><p>' + esc(text) + '</p>' + btn + '</div>';
}

function renderFamilies() {
  headerTitle.textContent = 'الأسر';
  var families = sortedFamilies();
  var q = state.searchQuery.trim();
  var results = families;
  if (q) {
    var qDigits = digitsOnly(q);
    results = families.filter(function (f) {
      if (String(f.name).indexOf(q) !== -1) return true;
      if (String(f.address || '').indexOf(q) !== -1) return true;
      if (qDigits) {
        return (f.phones || []).some(function (p) { return digitsOnly(p.number).indexOf(qDigits) !== -1; });
      }
      return false;
    });
  }

  var html = '<h2 class="page-title">أسر مسجلة (' + families.length + ')</h2>';
  html += '<div class="search-box">' +
    '<span class="search-icon"><svg viewBox="0 0 24 24" width="22" height="22"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span>' +
    '<input id="searchInput" type="search" placeholder="ابحث بالاسم أو العنوان أو رقم التليفون" value="' + esc(state.searchQuery) + '" aria-label="بحث في الأسر">' +
    '</div>';

  if (families.length === 0) {
    html += emptyState(SVG_ICONS.home, 'لسه مفيش أسر مسجلة', 'دوّس على زرار إضافة أسرة وابدأ تسجيل أول أسرة.', '＋ إضافة أسرة', 'addFamilyEmpty');
  } else if (results.length === 0) {
    html += emptyState(SVG_ICONS.search, 'مفيش نتايج لبحثك', 'جرّب تكتب اسم أو عنوان أو رقم تليفون تاني، أو امسح البحث.');
  } else {
    results.forEach(function (f) {
      var aidsCount = state.data.aids.filter(function (a) { return a.familyId === f.id; }).length;
      var locationNote = (f.lat != null && f.lng != null) ? ' • ليها موقع على الخريطة' : '';
      html += '<button type="button" class="card list-item" data-open-family="' + esc(f.id) + '">' +
        '<span class="item-row"><span class="avatar" aria-hidden="true">' + esc(avatarLetter(f.name)) + '</span><span class="item-texts">' +
        '<span class="item-title" style="display:block">' + esc(f.name) + '</span>' +
        '<span class="item-sub" style="display:block">' + esc(f.address || 'من غير عنوان مكتوب') + locationNote + '</span>' +
        '<span class="item-sub" style="display:block">المساعدات: ' + aidsCount + '</span>' +
        (hasMonthlyAid(f)
          ? '<span class="monthly-tag">مساعدة شهرية: ' + esc(formatMoney(f.monthlyAid)) + '</span>'
          : '<span class="monthly-tag none">بدون مساعدة شهرية</span>') +
        '</span><span class="chev" aria-hidden="true">‹</span></span></button>';
    });
  }

  html += '<div class="fab-row"><button type="button" class="btn btn-block" id="addFamilyBtn">＋ إضافة أسرة</button></div>';
  appEl.innerHTML = html;

  var searchInput = document.getElementById('searchInput');
  searchInput.addEventListener('input', function () {
    state.searchQuery = this.value;
    var pos = this.selectionStart;
    renderFamilies();
    var el = document.getElementById('searchInput');
    el.focus();
    try { el.setSelectionRange(pos, pos); } catch (e) {}
  });
  var addBtn = document.getElementById('addFamilyBtn');
  if (addBtn) addBtn.addEventListener('click', openAddFamily);
  var addEmpty = document.getElementById('addFamilyEmpty');
  if (addEmpty) addEmpty.addEventListener('click', openAddFamily);
  appEl.querySelectorAll('[data-open-family]').forEach(function (el) {
    el.addEventListener('click', function () {
      go('familyDetail', { familyId: el.getAttribute('data-open-family') });
    });
  });
}

function openAddFamily() {
  state.editingFamilyId = null;
  go('familyForm');
}
function openEditFamily(id) {
  state.editingFamilyId = id;
  go('familyForm', { familyId: id });
}

/* ---------- نموذج الأسرة ---------- */
var formPhones = []; // نسخة عمل لأرقام التليفون في النموذج
var formCoords = { lat: null, lng: null };
var formMapMarker = null;
var formMap = null;

function renderFamilyForm() {
  var editing = state.editingFamilyId ? familyById(state.editingFamilyId) : null;
  headerTitle.textContent = editing ? 'تعديل الأسرة' : 'إضافة أسرة';

  if (!formPhones.length && state.view === 'familyForm') {
    // تُملأ من open أدناه قبل النداء؛ المضمون موجود في initFamilyForm
  }
  var datalist = '<datalist id="phoneLabels">' +
    PHONE_SUGGESTIONS.map(function (s) { return '<option value="' + esc(s) + '"></option>'; }).join('') +
    '</datalist>';

  var html = '<h2 class="page-title">' + (editing ? 'تعديل بيانات الأسرة' : 'أسرة جديدة') + '</h2>';
  html += '<form id="familyFormEl" novalidate>' +
    '<div class="card">' +
      '<div class="field">' +
        '<label for="fName">اسم الأسرة <span class="required-star">*</span></label>' +
        '<input class="input" id="fName" type="text" placeholder="اكتب اسم الأسرة أو رب الأسرة" value="' + esc(editing ? editing.name : '') + '">' +
        '<p class="error" id="errName">من فضلك اكتب اسم الأسرة.</p>' +
      '</div>' +
      '<div class="field">' +
        '<label for="fAddress">العنوان المكتوب</label>' +
        '<input class="input" id="fAddress" type="text" placeholder="اكتب العنوان كما هو معروف للناس" value="' + esc(editing ? (editing.address || '') : '') + '">' +
      '</div>' +
      '<div class="field">' +
        '<label>مساعدة شهرية</label>' +
        '<div class="type-seg type-seg-2" id="monthlySeg" role="radiogroup" aria-label="مساعدة شهرية">' +
          '<button type="button" data-monthly="no" class="' + (editing && hasMonthlyAid(editing) ? '' : 'selected') + '" role="radio" aria-checked="' + (editing && hasMonthlyAid(editing) ? 'false' : 'true') + '">بدون</button>' +
          '<button type="button" data-monthly="yes" class="' + (editing && hasMonthlyAid(editing) ? 'selected' : '') + '" role="radio" aria-checked="' + (editing && hasMonthlyAid(editing) ? 'true' : 'false') + '">بمبلغ شهري</button>' +
        '</div>' +
        '<div id="monthlyAmountWrap"' + (editing && hasMonthlyAid(editing) ? '' : ' hidden') + '>' +
          '<label for="fMonthly" style="margin-top:10px">المبلغ الشهري (بالجنيه) <span class="required-star">*</span></label>' +
          '<input class="input" id="fMonthly" type="number" inputmode="decimal" min="0" step="any" dir="ltr" placeholder="مثال: 300" value="' + esc(editing && hasMonthlyAid(editing) ? editing.monthlyAid : '') + '">' +
          '<p class="error" id="errMonthly">اكتب مبلغ شهري أكبر من صفر.</p>' +
        '</div>' +
        '<p class="hint">اختر «بدون» لو الأسرة مش بتاخد مساعدة شهرية.</p>' +
      '</div>' +
    '</div>';

  html += '<h3 class="section-title">أرقام التليفون (من 1 لـ 3)</h3>' +
    '<div class="card"><div id="phonesWrap">' + phonesRowsHtml() + '</div>' +
    '<button type="button" class="btn btn-soft btn-sm" id="addPhoneBtn" ' + (formPhones.length >= MAX_PHONES ? 'disabled' : '') + '>＋ إضافة رقم تليفون</button>' +
    '<p class="hint" id="phoneLimitHint">تقدر تسجل لحد 3 أرقام. اختر مسمى جاهز أو اكتب مسمى حر.</p>' +
    '</div>' + datalist;

  html += '<h3 class="section-title">الموقع على الخريطة</h3><div class="card">' +
    '<div id="formMap" class="map-box" aria-label="خريطة لتحديد موقع الأسرة"></div>' +
    '<p class="hint" id="coordsHint">' + coordsHintText() + '</p>' +
    '<div class="actions">' +
      '<button type="button" class="btn btn-ghost btn-sm" id="useMyLocationBtn">استخدم موقعي الحالي</button>' +
      '<button type="button" class="btn btn-soft btn-sm" id="clearLocationBtn" ' + (formCoords.lat == null ? 'disabled' : '') + '>مسح الموقع</button>' +
    '</div>' +
    '<p class="error" id="errLocation"></p>' +
    '</div>';

  html += '<div class="fab-row">' +
    '<button type="submit" class="btn btn-block" id="saveFamilyBtn">' + (editing ? 'حفظ التعديلات' : 'حفظ الأسرة') + '</button>' +
    '<button type="button" class="btn btn-ghost btn-block" id="cancelFamilyBtn">إلغاء</button>' +
    '</div></form>';

  appEl.innerHTML = html;
  initLeafletInForm();
  wireFamilyForm(editing);
}

function coordsHintText() {
  if (formCoords.lat != null && formCoords.lng != null) {
    return 'الموقع المختار: ' + formCoords.lat.toFixed(5) + ', ' + formCoords.lng.toFixed(5) + ' — دوس على الخريطة لتغييره.';
  }
  return 'دوس على الخريطة عشان تحط دبوس في مكان الأسرة، أو سيبها من غير موقع لو مش متاح.';
}

function phonesRowsHtml() {
  return formPhones.map(function (p, i) {
    return '<div class="phone-row" data-phone-index="' + i + '">' +
      '<div><input class="input phone-number" type="tel" inputmode="tel" dir="ltr" placeholder="رقم التليفون" value="' + esc(p.number || '') + '" aria-label="رقم التليفون ' + (i + 1) + '">' +
      '<p class="error" id="errPhoneNum' + i + '">اكتب رقم تليفون صحيح (أرقام فقط، 7 أرقام على الأقل).</p></div>' +
      '<div><input class="input phone-label" type="text" list="phoneLabels" placeholder="المسمى" value="' + esc(p.label || '') + '" aria-label="مسمى الرقم ' + (i + 1) + '">' +
      '<p class="error" id="errPhoneLabel' + i + '">اكتب مسمى للرقم ده.</p></div>' +
      '<button type="button" class="remove-phone" data-remove-phone="' + i + '" aria-label="حذف الرقم" title="حذف الرقم">×</button>' +
      '</div>';
  }).join('');
}

function refreshPhoneRows() {
  var wrap = document.getElementById('phonesWrap');
  if (!wrap) return;
  // حفظ القيم الحالية قبل إعادة الرسم
  readPhoneRowsFromDom();
  wrap.innerHTML = phonesRowsHtml();
  var addBtn = document.getElementById('addPhoneBtn');
  if (addBtn) addBtn.disabled = formPhones.length >= MAX_PHONES;
  wirePhoneRows();
}
function readPhoneRowsFromDom() {
  var nums = appEl.querySelectorAll('.phone-number');
  var labels = appEl.querySelectorAll('.phone-label');
  formPhones = [];
  for (var i = 0; i < nums.length; i++) {
    formPhones.push({ number: nums[i].value, label: labels[i] ? labels[i].value : '' });
  }
  if (!formPhones.length) formPhones = [{ number: '', label: '' }];
}
function wirePhoneRows() {
  appEl.querySelectorAll('[data-remove-phone]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      readPhoneRowsFromDom();
      var idx = Number(btn.getAttribute('data-remove-phone'));
      if (formPhones.length <= 1) {
        formPhones = [{ number: '', label: '' }];
      } else {
        formPhones.splice(idx, 1);
      }
      refreshPhoneRows();
      rerenderPhoneWrapOnly();
    });
  });
}
function rerenderPhoneWrapOnly() {
  var wrap = document.getElementById('phonesWrap');
  if (wrap) wrap.innerHTML = phonesRowsHtml();
  wirePhoneRows();
  var addBtn = document.getElementById('addPhoneBtn');
  if (addBtn) addBtn.disabled = formPhones.length >= MAX_PHONES;
}

function initLeafletInForm() {
  var container = document.getElementById('formMap');
  if (!container) return;
  if (typeof L === 'undefined') {
    container.innerHTML = '<div class="map-fallback"><span aria-hidden="true">' + SVG_ICONS.map + '</span>' +
      '<span><strong>الخريطة مش متاحة حالياً</strong> (مفيش اتصال بالإنترنت غالباً).<br>تقدر تحفظ بالعنوان المكتوب وتكمل عادي، وتحدّد الموقع لاحقاً.</span></div>';
    return;
  }
  var center = (formCoords.lat != null && formCoords.lng != null) ? [formCoords.lat, formCoords.lng] : DEFAULT_CENTER;
  var map = L.map(container).setView(center, formCoords.lat != null ? 16 : 13);
  formMap = map;
  activeMaps.push(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);

  if (formCoords.lat != null && formCoords.lng != null) {
    formMapMarker = L.marker([formCoords.lat, formCoords.lng]).addTo(map);
  }
  map.on('click', function (e) {
    setFormCoords(e.latlng.lat, e.latlng.lng);
  });
  setTimeout(function () { try { map.invalidateSize(); } catch (err) {} }, 60);
}
function setFormCoords(lat, lng) {
  formCoords = { lat: lat, lng: lng };
  if (formMap) {
    if (formMapMarker) { formMapMarker.setLatLng([lat, lng]); }
    else { formMapMarker = L.marker([lat, lng]).addTo(formMap); }
  }
  var hint = document.getElementById('coordsHint');
  if (hint) hint.textContent = coordsHintText();
  var clearBtn = document.getElementById('clearLocationBtn');
  if (clearBtn) clearBtn.disabled = false;
}
function clearFormCoords() {
  formCoords = { lat: null, lng: null };
  if (formMapMarker && formMap) { formMap.removeLayer(formMapMarker); formMapMarker = null; }
  var hint = document.getElementById('coordsHint');
  if (hint) hint.textContent = coordsHintText();
}

function wireFamilyForm(editing) {
  wirePhoneRows();

  // تبديل «مساعدة شهرية» بين بدون / بمبلغ شهري
  appEl.querySelectorAll('[data-monthly]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var yes = btn.getAttribute('data-monthly') === 'yes';
      appEl.querySelectorAll('[data-monthly]').forEach(function (b) {
        var sel = b.getAttribute('data-monthly') === (yes ? 'yes' : 'no');
        b.classList.toggle('selected', sel);
        b.setAttribute('aria-checked', sel ? 'true' : 'false');
      });
      var wrap = document.getElementById('monthlyAmountWrap');
      if (wrap) wrap.hidden = !yes;
      if (!yes) {
        var amt = document.getElementById('fMonthly');
        if (amt) amt.classList.remove('invalid');
        var err = document.getElementById('errMonthly');
        if (err) err.classList.remove('show');
      }
    });
  });

  var addPhoneBtn = document.getElementById('addPhoneBtn');
  if (addPhoneBtn) addPhoneBtn.addEventListener('click', function () {
    readPhoneRowsFromDom();
    if (formPhones.length >= MAX_PHONES) return;
    formPhones.push({ number: '', label: '' });
    rerenderPhoneWrapOnly();
  });

  var myLocBtn = document.getElementById('useMyLocationBtn');
  if (myLocBtn) myLocBtn.addEventListener('click', function () {
    var errEl = document.getElementById('errLocation');
    errEl.classList.remove('show');
    myLocBtn.textContent = 'بنحدد موقعك…';

    function onSuccess(lat, lng) {
      myLocBtn.textContent = 'استخدم موقعي الحالي';
      setFormCoords(lat, lng);
      if (formMap) formMap.setView([lat, lng], 16);
    }
    function onFail() {
      myLocBtn.textContent = 'استخدم موقعي الحالي';
      errEl.textContent = 'مقدرناش نحدد موقعك. اتأكد إن إذن الموقع مفتوح في إعدادات التطبيق، أو حدد المكان يدوياً بالضغط على الخريطة.';
      errEl.classList.add('show');
    }

    // داخل تطبيق الموبايل (Capacitor): نستخدم إضافة Geolocation الأصلية بأذونات النظام
    var geoPlugin = (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Geolocation) || null;
    if (geoPlugin) {
      geoPlugin.requestPermissions().then(function (perm) {
        if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') { onFail(); return null; }
        return geoPlugin.getCurrentPosition({ enableHighAccuracy: true, timeout: 15000 });
      }).then(function (pos) {
        if (pos && pos.coords) onSuccess(pos.coords.latitude, pos.coords.longitude);
      }).catch(onFail);
      return;
    }

    // في المتصفح العادي: GPS المتصفح
    if (!navigator.geolocation) {
      myLocBtn.textContent = 'استخدم موقعي الحالي';
      errEl.textContent = 'المتصفح ده مش بيدعم تحديد الموقع.';
      errEl.classList.add('show');
      return;
    }
    navigator.geolocation.getCurrentPosition(function (pos) {
      onSuccess(pos.coords.latitude, pos.coords.longitude);
    }, onFail, { enableHighAccuracy: true, timeout: 15000 });
  });

  var clearBtn = document.getElementById('clearLocationBtn');
  if (clearBtn) clearBtn.addEventListener('click', clearFormCoords);

  var cancelBtn = document.getElementById('cancelFamilyBtn');
  if (cancelBtn) cancelBtn.addEventListener('click', function () {
    if (editing) go('familyDetail', { familyId: editing.id });
    else go('families', { tab: 'families' });
  });

  var form = document.getElementById('familyFormEl');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    saveFamily(editing);
  });
}

function showFieldError(inputId, errorId, show) {
  var input = document.getElementById(inputId);
  var err = document.getElementById(errorId);
  if (input) input.classList.toggle('invalid', show);
  if (err) err.classList.toggle('show', show);
  return !show;
}

function saveFamily(editing) {
  readPhoneRowsFromDom();
  var nameInput = document.getElementById('fName');
  var name = nameInput.value.trim();
  var address = document.getElementById('fAddress').value.trim();
  var ok = true;
  ok = showFieldError('fName', 'errName', !name) && ok;

  // تنظيف وفحص الأرقام: تجاهل الصفوف الفارغة تماماً، وحد أقصى 3
  var cleanedPhones = [];
  var phoneOk = true;
  // إعادة عرض الأخطاء صفوفاً (الأخطاء مرسومة داخل الصفوف)
  var numInputs = appEl.querySelectorAll('.phone-number');
  var labelInputs = appEl.querySelectorAll('.phone-label');
  formPhones.forEach(function (p, i) {
    var num = String(p.number || '').trim();
    var label = String(p.label || '').trim();
    if (!num && !label) {
      showFieldError(null, 'errPhoneNum' + i, false);
      showFieldError(null, 'errPhoneLabel' + i, false);
      if (numInputs[i]) numInputs[i].classList.remove('invalid');
      if (labelInputs[i]) labelInputs[i].classList.remove('invalid');
      return;
    }
    var numValid = digitsOnly(num).length >= 7 && /^[\d\s+\-()]+$/.test(num);
    var numErrOk = showFieldError(null, 'errPhoneNum' + i, !numValid);
    if (numInputs[i]) numInputs[i].classList.toggle('invalid', !numValid);
    var labelErrOk = showFieldError(null, 'errPhoneLabel' + i, !label && !!num);
    if (labelInputs[i]) labelInputs[i].classList.toggle('invalid', !label && !!num);
    if (!numValid || (num && !label)) phoneOk = false;
    if (numValid) cleanedPhones.push({ number: num, label: label });
  });
  if (cleanedPhones.length > MAX_PHONES) cleanedPhones = cleanedPhones.slice(0, MAX_PHONES);
  ok = ok && phoneOk;

  // المساعدة الشهرية: اختيارية — يا «بدون» يا مبلغ أكبر من صفر
  var selectedMonthly = appEl.querySelector('[data-monthly].selected');
  var monthlyEnabled = !!selectedMonthly && selectedMonthly.getAttribute('data-monthly') === 'yes';
  var monthlyAid = null;
  if (monthlyEnabled) {
    var monthlyRaw = document.getElementById('fMonthly').value.trim();
    var monthlyNum = Number(monthlyRaw);
    var monthlyOk = monthlyRaw !== '' && isFinite(monthlyNum) && monthlyNum > 0;
    ok = showFieldError('fMonthly', 'errMonthly', !monthlyOk) && ok;
    if (monthlyOk) monthlyAid = monthlyNum;
  } else {
    var monthlyInput = document.getElementById('fMonthly');
    if (monthlyInput) monthlyInput.classList.remove('invalid');
    var monthlyErr = document.getElementById('errMonthly');
    if (monthlyErr) monthlyErr.classList.remove('show');
  }

  if (!ok) {
    var firstInvalid = appEl.querySelector('.input.invalid');
    if (firstInvalid) firstInvalid.focus();
    return;
  }

  var payload = {
    name: name,
    address: address,
    phones: cleanedPhones,
    lat: formCoords.lat,
    lng: formCoords.lng,
    monthlyAid: monthlyAid
  };

  if (editing) {
    editing.name = payload.name;
    editing.address = payload.address;
    editing.phones = payload.phones;
    editing.lat = payload.lat;
    editing.lng = payload.lng;
    editing.monthlyAid = payload.monthlyAid;
    editing.updatedAt = Date.now();
    saveData();
    state.editingFamilyId = null;
    go('familyDetail', { familyId: editing.id });
    queueSync();
  } else {
    var now = Date.now();
    var newFamily = Object.assign({ id: uid(), createdAt: now, updatedAt: now }, payload);
    state.data.families.push(newFamily);
    saveData();
    go('familyDetail', { familyId: newFamily.id });
    queueSync();
  }
}

/* ---------- تفاصيل الأسرة ---------- */
function renderFamilyDetail() {
  var family = familyById(state.selectedFamilyId);
  if (!family) { go('families', { tab: 'families' }); return; }
  headerTitle.textContent = 'تفاصيل الأسرة';

  var aids = aidsForFamily(family.id);
  var hasCoords = family.lat != null && family.lng != null;
  var mapsUrl = hasCoords ? 'https://www.google.com/maps?q=' + encodeURIComponent(family.lat + ',' + family.lng) : '';
  var geoUrl = hasCoords ? 'geo:' + family.lat + ',' + family.lng + '?q=' + encodeURIComponent(family.lat + ',' + family.lng) : '';

  var html = '';
  html += '<div class="detail-card">' +
    '<h2 class="item-title" style="font-size:21px">' + esc(family.name) + '</h2>' +
    '<p class="item-sub" style="font-size:15px">' + inlineIcon('pin') + esc(family.address || 'من غير عنوان مكتوب') + '</p>' +
    '<div class="monthly-row' + (hasMonthlyAid(family) ? '' : ' none') + '">' +
      '<span class="lbl">المساعدة الشهرية</span>' +
      (hasMonthlyAid(family)
        ? '<span class="val">' + esc(formatMoney(family.monthlyAid)) + ' شهرياً</span>'
        : '<span class="val">بدون</span>') +
    '</div>' +
    '<div class="actions">' +
      '<button type="button" class="btn btn-sm" id="detailAddAid">＋ تسجيل مساعدة للأسرة</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="detailEditFamily">تعديل</button>' +
    '</div></div>';

  html += '<h3 class="section-title">أرقام التليفون</h3><div class="detail-card">';
  if (!family.phones || !family.phones.length) {
    html += '<p class="muted" style="margin:4px 0">مفيش أرقام تليفون مسجلة للأسرة دي. دوس «تعديل» عشان تضيف رقم.</p>';
  } else {
    family.phones.forEach(function (p) {
      html += '<div class="phone-item">' +
        '<div><div class="phone-num">' + esc(p.number) + '</div>' +
        '<div class="item-sub">' + esc(p.label || 'من غير مسمى') + '</div></div>' +
        '<a class="call-btn" href="' + esc(telHref(p.number)) + '" aria-label="اتصال بـ ' + esc(p.number) + '">' +
        '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M5 4h4l2 5-2.5 1.5a12 12 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" fill="#fff"/></svg></a>' +
        '</div>';
    });
  }
  html += '</div>';

  html += '<h3 class="section-title">الموقع على الخريطة</h3><div class="detail-card">';
  if (hasCoords) {
    html += '<div id="detailMap" class="map-box small"></div>';
    html += '<p class="coords-text">' + esc(Number(family.lat).toFixed(5) + ', ' + Number(family.lng).toFixed(5)) + '</p>';
    html += '<div class="actions">' +
      '<a class="btn btn-ghost btn-sm" href="' + esc(mapsUrl) + '" target="_blank" rel="noopener">فتح الموقع في الخرائط</a>' +
      (geoUrl ? '<a class="btn btn-soft btn-sm" href="' + esc(geoUrl) + '">فتح في تطبيق الخرائط</a>' : '') +
      '</div>';
  } else {
    html += '<p class="muted" style="margin:4px 0 10px">مفيش موقع محفوظ على الخريطة للأسرة دي. العنوان المكتوب: ' + esc(family.address || '—') + '</p>' +
      '<button type="button" class="btn btn-soft btn-sm" id="detailAddLocation">أحدد الموقع من «تعديل»</button>';
  }
  html += '</div>';

  html += '<h3 class="section-title">سجل المساعدات (' + aids.length + ')</h3>';
  if (!aids.length) {
    html += '<div class="detail-card"><p class="muted" style="margin:4px 0">لسه مفيش مساعدات مسجلة للأسرة دي.</p></div>';
  } else {
    aids.forEach(function (aid) {
      html += '<div class="card ticket">' +
        '<div class="item-row"><span class="item-title">' + esc(AID_TYPES[aid.type] ? AID_TYPES[aid.type].label : aid.type) + '</span>' +
        '<span class="chip ' + esc(AID_TYPES[aid.type] ? AID_TYPES[aid.type].chip : '') + '">' + esc(AID_TYPES[aid.type] ? AID_TYPES[aid.type].label : aid.type) + '</span></div>' +
        '<p class="item-sub">' + inlineIcon('calendar') + esc(formatDateAr(aid.date)) + '</p>' +
        '<div class="aid-item-btns">' +
          '<button type="button" class="btn btn-ghost btn-sm" data-edit-aid="' + esc(aid.id) + '">تعديل المساعدة</button>' +
          '<button type="button" class="btn btn-danger btn-sm" data-delete-aid="' + esc(aid.id) + '">حذف</button>' +
        '</div>' +
        '<div class="ticket-stub"><span class="stub-type">' + esc(AID_TYPES[aid.type] ? AID_TYPES[aid.type].label : aid.type) + '</span><span class="stub-summary">' + esc(aidSummary(aid)) + '</span></div>' +
        '</div>';
    });
  }

  html += '<div class="fab-row"><button type="button" class="btn btn-danger btn-block" id="detailDeleteFamily">حذف الأسرة</button></div>';

  appEl.innerHTML = html;
  initLeafletInDetail(family);

  document.getElementById('detailAddAid').addEventListener('click', function () {
    state.editingAidId = null;
    state.aidFormFamilyId = family.id;
    go('aidForm', { familyId: family.id });
  });
  document.getElementById('detailEditFamily').addEventListener('click', function () {
    openEditFamily(family.id);
  });
  var addLoc = document.getElementById('detailAddLocation');
  if (addLoc) addLoc.addEventListener('click', function () { openEditFamily(family.id); });

  appEl.querySelectorAll('[data-edit-aid]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.editingAidId = btn.getAttribute('data-edit-aid');
      var aid = state.data.aids.find(function (a) { return a.id === state.editingAidId; });
      if (aid) state.aidFormFamilyId = aid.familyId;
      go('aidForm');
    });
  });
  appEl.querySelectorAll('[data-delete-aid]').forEach(function (btn) {
    btn.addEventListener('click', function () { deleteAidById(btn.getAttribute('data-delete-aid')); });
  });
  document.getElementById('detailDeleteFamily').addEventListener('click', function () {
    deleteFamily(family);
  });
}

function initLeafletInDetail(family) {
  var container = document.getElementById('detailMap');
  if (!container) return;
  if (typeof L === 'undefined') {
    container.innerHTML = '<div class="map-fallback"><span aria-hidden="true">' + SVG_ICONS.map + '</span>' +
      '<span>الخريطة مش ظاهرة حالياً (مفيش اتصال بالإنترنت على الأغلب).<br>الموقع محفوظ وتقدر تفتحه من زرار الخرائط تحت.</span></div>';
    return;
  }
  var map = L.map(container, { scrollWheelZoom: false }).setView([family.lat, family.lng], 16);
  activeMaps.push(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);
  L.marker([family.lat, family.lng]).addTo(map);
  setTimeout(function () { try { map.invalidateSize(); } catch (e) {} }, 60);
}

function deleteFamily(family) {
  showConfirm('حذف الأسرة؟', 'هيتحذف «' + family.name + '» وكل مساعداتها نهائياً. الإجراء ده مينفعش يتراجع.', 'حذف الأسرة')
    .then(function (confirmed) {
      if (!confirmed) return;
      var now = Date.now();
      var fresh = familyById(family.id) || family;
      var famAids = state.data.aids.filter(function (a) { return a.familyId === family.id; });
      famAids.forEach(function (a) { addTombstone('aids', a, now); });
      addTombstone('families', fresh, now);
      state.data.families = state.data.families.filter(function (f) { return f.id !== family.id; });
      state.data.aids = state.data.aids.filter(function (a) { return a.familyId !== family.id; });
      saveData();
      state.selectedFamilyId = null;
      go('families', { tab: 'families' });
      queueSync();
    });
}

/* ---------- شاشة المساعدات ---------- */
function renderAids() {
  headerTitle.textContent = 'المساعدات';
  var families = sortedFamilies();
  var allAids = state.data.aids.slice().sort(sortAidsDesc);
  var filtered = state.aidFilter === 'all' ? allAids : allAids.filter(function (a) { return a.type === state.aidFilter; });

  var filters = [
    { key: 'all', label: 'الكل' },
    { key: 'money', label: 'فلوس' },
    { key: 'meals', label: 'وجبات' },
    { key: 'other', label: 'مساعدات أخرى' }
  ];
  var html = '<h2 class="page-title">كل المساعدات (' + allAids.length + ')</h2>';
  html += '<div class="filters" role="tablist" aria-label="فلترة المساعدات">' +
    filters.map(function (f) {
      return '<button type="button" class="filter-chip' + (state.aidFilter === f.key ? ' selected' : '') + '" data-filter="' + f.key + '">' + esc(f.label) + '</button>';
    }).join('') + '</div>';

  if (allAids.length === 0) {
    html += emptyState(SVG_ICONS.gift, 'لسه مفيش مساعدات مسجلة', 'سجّل أول مساعدة من هنا أو من صفحة أي أسرة.', '＋ تسجيل مساعدة', 'addAidEmpty');
  } else if (!filtered.length) {
    html += emptyState(SVG_ICONS.search, 'مفيش مساعدات من النوع ده', 'جرّب فلتر تاني من الفلاتر اللي فوق.');
  } else {
    filtered.forEach(function (aid) {
      var fam = familyById(aid.familyId);
      var famName = fam ? fam.name : 'أسرة محذوفة';
      html += '<div class="card ticket list-item" data-open-family-from-aid="' + esc(aid.familyId) + '" role="button" tabindex="0">' +
        '<div class="item-row"><span class="avatar" aria-hidden="true">' + esc(avatarLetter(famName)) + '</span><span class="item-title item-texts">' + esc(famName) + '</span>' +
        '<span class="chip ' + esc(AID_TYPES[aid.type] ? AID_TYPES[aid.type].chip : '') + '">' + esc(AID_TYPES[aid.type] ? AID_TYPES[aid.type].label : aid.type) + '</span></div>' +
        '<p class="item-sub">' + inlineIcon('calendar') + esc(formatDateAr(aid.date)) + '</p>' +
        '<div class="aid-item-btns">' +
          '<button type="button" class="btn btn-ghost btn-sm" data-edit-aid="' + esc(aid.id) + '">تعديل</button>' +
          '<button type="button" class="btn btn-danger btn-sm" data-delete-aid="' + esc(aid.id) + '">حذف</button>' +
        '</div>' +
        '<div class="ticket-stub"><span class="stub-type">' + esc(AID_TYPES[aid.type] ? AID_TYPES[aid.type].label : aid.type) + '</span><span class="stub-summary">' + esc(aidSummary(aid)) + '</span></div>' +
        '</div>';
    });
  }

  html += '<div class="fab-row"><button type="button" class="btn btn-block" id="addAidBtn">＋ تسجيل مساعدة</button></div>';
  if (!families.length) {
    html += '<p class="hint" style="text-align:center">لازم تسجل أسرة الأول قبل ما تقدر تسجل مساعدة.</p>';
  }
  appEl.innerHTML = html;

  appEl.querySelectorAll('[data-filter]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.aidFilter = btn.getAttribute('data-filter');
      renderAids();
    });
  });

  function openAddAid() {
    if (!state.data.families.length) {
      showConfirm('مفيش أسر مسجلة', 'لازم تضيف أسرة الأول قبل تسجيل أي مساعدة.', 'تمام').then(function () {});
      return;
    }
    state.editingAidId = null;
    state.aidFormFamilyId = null;
    go('aidForm', { tab: 'aids' });
  }
  var addBtn = document.getElementById('addAidBtn');
  if (addBtn) addBtn.addEventListener('click', openAddAid);
  var addEmpty = document.getElementById('addAidEmpty');
  if (addEmpty) addEmpty.addEventListener('click', openAddAid);

  appEl.querySelectorAll('[data-open-family-from-aid]').forEach(function (el) {
    function openFam() {
      var fid = el.getAttribute('data-open-family-from-aid');
      if (familyById(fid)) go('familyDetail', { familyId: fid, tab: 'aids' });
    }
    el.addEventListener('click', openFam);
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFam(); } });
  });
  appEl.querySelectorAll('[data-edit-aid]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      state.editingAidId = btn.getAttribute('data-edit-aid');
      var aid = state.data.aids.find(function (a) { return a.id === state.editingAidId; });
      if (aid) state.aidFormFamilyId = aid.familyId;
      go('aidForm', { tab: 'aids' });
    });
  });
  appEl.querySelectorAll('[data-delete-aid]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      deleteAidById(btn.getAttribute('data-delete-aid'));
    });
  });
}

function deleteAidById(aidId) {
  var aid = state.data.aids.find(function (a) { return a.id === aidId; });
  if (!aid) return;
  var fam = familyById(aid.familyId);
  var famName = fam ? fam.name : '';
  showConfirm('حذف المساعدة؟', 'هيتحذف تسجيل مساعدة ' + (AID_TYPES[aid.type] ? AID_TYPES[aid.type].label : '') + ' (' + aidSummary(aid) + ')' + (famName ? ' للأسرة «' + famName + '»' : '') + ' نهائياً.', 'حذف')
    .then(function (confirmed) {
      if (!confirmed) return;
      addTombstone('aids', aid, Date.now());
      state.data.aids = state.data.aids.filter(function (a) { return a.id !== aidId; });
      saveData();
      render();
      queueSync();
    });
}

/* ---------- نموذج المساعدة ---------- */
var aidFormType = 'money';

function renderAidForm() {
  var editing = state.editingAidId ? state.data.aids.find(function (a) { return a.id === state.editingAidId; }) : null;
  headerTitle.textContent = editing ? 'تعديل المساعدة' : 'تسجيل مساعدة';
  aidFormType = editing ? editing.type : 'money';
  var families = sortedFamilies();
  var preselected = editing ? editing.familyId : (state.aidFormFamilyId || '');
  if (preselected && !familyById(preselected)) preselected = '';

  var familyOptions = '<option value="">اختر الأسرة…</option>' + families.map(function (f) {
    return '<option value="' + esc(f.id) + '"' + (f.id === preselected ? ' selected' : '') + '>' + esc(f.name) + '</option>';
  }).join('');

  var html = '<h2 class="page-title">' + (editing ? 'تعديل المساعدة' : 'مساعدة جديدة') + '</h2>';

  if (!families.length) {
    appEl.innerHTML = html + emptyState(SVG_ICONS.home, 'مفيش أسر مسجلة', 'لازم تسجل أسرة الأول، وبعدين تقدر تسجل لها مساعدة.', '＋ إضافة أسرة', 'aidFormAddFamily');
    document.getElementById('aidFormAddFamily').addEventListener('click', openAddFamily);
    return;
  }

  html += '<form id="aidFormEl" novalidate><div class="card">' +
    '<div class="field">' +
      '<label for="aidFamily">الأسرة <span class="required-star">*</span></label>' +
      '<select class="input" id="aidFamily">' + familyOptions + '</select>' +
      '<p class="error" id="errAidFamily">من فضلك اختر الأسرة.</p>' +
    '</div>' +

    '<div class="field">' +
      '<label>نوع المساعدة</label>' +
      '<div class="type-seg" id="aidTypeSeg" role="radiogroup" aria-label="نوع المساعدة">' +
        Object.keys(AID_TYPES).map(function (key) {
          return '<button type="button" data-aid-type="' + key + '" class="' + (aidFormType === key ? 'selected' : '') + '" role="radio" aria-checked="' + (aidFormType === key) + '">' + esc(AID_TYPES[key].label) + '</button>';
        }).join('') +
      '</div>' +
    '</div>' +

    '<div class="field" id="moneyFields">' +
      '<label for="aidAmount">المبلغ (بالجنيه) <span class="required-star">*</span></label>' +
      '<input class="input" id="aidAmount" type="number" inputmode="decimal" min="0" step="any" dir="ltr" placeholder="مثال: 150" value="' + esc(editing && editing.type === 'money' ? editing.amount : '') + '">' +
      '<p class="error" id="errAidAmount">اكتب مبلغ أكبر من صفر.</p>' +
    '</div>' +

    '<div class="field" id="mealsFields" hidden>' +
      '<label for="aidDetails">تفاصيل الوجبات <span class="muted small">(اختياري)</span></label>' +
      '<input class="input" id="aidDetails" type="text" placeholder="مثال: فراخ، رز" value="' + esc(editing && editing.type === 'meals' ? (editing.details || '') : '') + '">' +
    '</div>' +

    '<div class="field" id="otherFields" hidden>' +
      '<label for="aidDescription">وصف المساعدة <span class="required-star">*</span></label>' +
      '<input class="input" id="aidDescription" type="text" placeholder="اكتب وصف المساعدة" value="' + esc(editing && editing.type === 'other' ? (editing.description || '') : '') + '">' +
      '<p class="error" id="errAidDescription">من فضلك اكتب وصف المساعدة.</p>' +
    '</div>' +

    '<div class="field">' +
      '<label for="aidDate">التاريخ</label>' +
      '<input class="input" id="aidDate" type="date" value="' + esc(editing ? editing.date : todayStr()) + '">' +
      '<p class="error" id="errAidDate">من فضلك اختر تاريخ صحيح.</p>' +
    '</div>' +
    '</div>' +

    '<div class="fab-row">' +
      '<button type="submit" class="btn btn-block">' + (editing ? 'حفظ التعديلات' : 'حفظ المساعدة') + '</button>' +
      '<button type="button" class="btn btn-ghost btn-block" id="cancelAidBtn">إلغاء</button>' +
    '</div></form>';

  appEl.innerHTML = html;
  updateAidTypeFields();

  appEl.querySelectorAll('[data-aid-type]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      aidFormType = btn.getAttribute('data-aid-type');
      appEl.querySelectorAll('[data-aid-type]').forEach(function (b) {
        var sel = b.getAttribute('data-aid-type') === aidFormType;
        b.classList.toggle('selected', sel);
        b.setAttribute('aria-checked', sel ? 'true' : 'false');
      });
      updateAidTypeFields();
    });
  });

  document.getElementById('cancelAidBtn').addEventListener('click', function () {
    backBtn.click();
  });

  document.getElementById('aidFormEl').addEventListener('submit', function (e) {
    e.preventDefault();
    saveAid(editing);
  });
}

function updateAidTypeFields() {
  var money = document.getElementById('moneyFields');
  var meals = document.getElementById('mealsFields');
  var other = document.getElementById('otherFields');
  if (money) money.hidden = aidFormType !== 'money';
  if (meals) meals.hidden = aidFormType !== 'meals';
  if (other) other.hidden = aidFormType !== 'other';
}

function saveAid(editing) {
  var familyId = document.getElementById('aidFamily').value;
  var date = document.getElementById('aidDate').value;
  var ok = true;

  ok = showFieldError('aidFamily', 'errAidFamily', !familyId || !familyById(familyId)) && ok;
  ok = showFieldError('aidDate', 'errAidDate', !date) && ok;

  var amount = null, details = '', description = '';
  if (aidFormType === 'money') {
    var raw = document.getElementById('aidAmount').value.trim();
    amount = Number(raw);
    var amountOk = raw !== '' && isFinite(amount) && amount > 0;
    ok = showFieldError('aidAmount', 'errAidAmount', !amountOk) && ok;
  } else if (aidFormType === 'meals') {
    details = document.getElementById('aidDetails').value.trim();
  } else if (aidFormType === 'other') {
    description = document.getElementById('aidDescription').value.trim();
    ok = showFieldError('aidDescription', 'errAidDescription', !description) && ok;
  }

  if (!ok) {
    var firstInvalid = appEl.querySelector('.input.invalid');
    if (firstInvalid) firstInvalid.focus();
    return;
  }

  var payload = {
    familyId: familyId,
    type: aidFormType,
    amount: aidFormType === 'money' ? amount : null,
    details: aidFormType === 'meals' ? details : '',
    description: aidFormType === 'other' ? description : '',
    date: date
  };

  if (editing) {
    Object.assign(editing, payload);
    editing.updatedAt = Date.now();
    saveData();
    state.editingAidId = null;
    go('familyDetail', { familyId: payload.familyId });
    queueSync();
  } else {
    var now = Date.now();
    var newAid = Object.assign({ id: uid(), createdAt: now, updatedAt: now }, payload);
    state.data.aids.push(newAid);
    saveData();
    state.aidFormFamilyId = null;
    go('familyDetail', { familyId: payload.familyId });
    queueSync();
  }
}

/* تجهيز نموذج الأسرة قبل كل فتح (إضافة/تعديل) */
var baseOpenAddFamily = openAddFamily;
openAddFamily = function () {
  formPhones = [{ number: '', label: '' }];
  formCoords = { lat: null, lng: null };
  formMapMarker = null; formMap = null;
  baseOpenAddFamily();
};
var baseOpenEditFamily = openEditFamily;
openEditFamily = function (id) {
  var fam = familyById(id);
  if (!fam) return;
  formPhones = (fam.phones && fam.phones.length) ? fam.phones.map(function (p) { return { number: p.number, label: p.label }; }) : [{ number: '', label: '' }];
  while (formPhones.length > MAX_PHONES) formPhones.pop();
  formCoords = { lat: fam.lat != null ? Number(fam.lat) : null, lng: fam.lng != null ? Number(fam.lng) : null };
  if (formCoords.lat != null && (!isFinite(formCoords.lat) || !isFinite(formCoords.lng))) formCoords = { lat: null, lng: null };
  formMapMarker = null; formMap = null;
  baseOpenEditFamily(id);
};
// ربط زرار «حذف الأسرة» يمر بنفس التهيئة (الدوال معلنة function فإعادة التعيين هنا كافية لأن كل النداءات بعد التحميل)
document.getElementById('navFamilies'); // خطوة تحقق أن الشريط السفلي موجود

/* =====================================================================
   Supabase: تسجيل دخول المسؤول + مزامنة أوفلاين-أولًا (REST مباشرة بدون مكتبات)
   ===================================================================== */
function sbConfig() {
  var c = window.ELGHONEMY_SUPABASE || null;
  if (!c || !c.url || !c.anonKey) return null;
  return { url: String(c.url).replace(/\/+$/, ''), anonKey: String(c.anonKey) };
}
function hasSbConfig() { return !!sbConfig(); }

/* ---------- الجلسة ---------- */
function loadSession() {
  try { var raw = localStorage.getItem(AUTH_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}
function saveSession(s) { try { localStorage.setItem(AUTH_KEY, JSON.stringify(s)); } catch (e) {} }
function clearStoredSession() { try { localStorage.removeItem(AUTH_KEY); } catch (e) {} }
var authSession = loadSession();
function isLoggedIn() { return !hasSbConfig() || !!(authSession && authSession.access_token && authSession.user && authSession.user.id); }

var syncState = { running: false, again: false, lastError: null, online: navigator.onLine !== false };
var syncTimer = null;

async function authRequest(path, body, method) {
  var cfg = sbConfig();
  var res;
  try {
    res = await fetch(cfg.url + path, {
      method: method || 'POST',
      headers: { 'apikey': cfg.anonKey, 'Authorization': 'Bearer ' + cfg.anonKey, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch (netErr) {
    var e0 = new Error('network'); e0.network = true; throw e0;
  }
  var data = null; try { data = await res.json(); } catch (e) {}
  if (!res.ok) {
    var err = new Error((data && (data.error_description || data.msg || data.message || data.error)) || ('HTTP ' + res.status));
    err.status = res.status; err.code = data && (data.error_code || data.error);
    throw err;
  }
  return data;
}
function sessionFromToken(data) {
  return {
    access_token: data.access_token, refresh_token: data.refresh_token,
    expires_at: Date.now() + (Number(data.expires_in || 3600) * 1000),
    user: { id: data.user && data.user.id, email: data.user && data.user.email }
  };
}
async function signIn(email, password) {
  var data = await authRequest('/auth/v1/token?grant_type=password', { email: email, password: password });
  if (!data || !data.access_token) throw new Error('bad response');
  var s = sessionFromToken(data); saveSession(s); authSession = s; return s;
}
async function refreshSession() {
  if (!authSession || !authSession.refresh_token) { var e = new Error('no refresh'); e.status = 401; throw e; }
  var data = await authRequest('/auth/v1/token?grant_type=refresh_token', { refresh_token: authSession.refresh_token });
  if (!data || !data.access_token) throw new Error('bad response');
  var s = sessionFromToken(data);
  if (data.refresh_token) s.refresh_token = data.refresh_token;
  if (!s.user.id && authSession.user) s.user = authSession.user;
  saveSession(s); authSession = s; return s;
}
async function signOut() {
  var s = authSession;
  authSession = null; clearStoredSession();
  if (s && hasSbConfig()) {
    try {
      await fetch(sbConfig().url + '/auth/v1/logout', { method: 'POST', headers: { 'apikey': sbConfig().anonKey, 'Authorization': 'Bearer ' + s.access_token } });
    } catch (e) {}
  }
}
async function ensureFreshToken() {
  if (!authSession) { var e0 = new Error('no session'); e0.code = 'NO_SESSION'; throw e0; }
  if (authSession.expires_at && authSession.expires_at - Date.now() < 60000) {
    try { await refreshSession(); }
    catch (e) {
      if (e && (e.status === 400 || e.status === 401)) {
        authSession = null; clearStoredSession();
        var e1 = new Error('session expired'); e1.code = 'NO_SESSION'; throw e1;
      }
      throw e; // خطأ شبكة → أوفلاين
    }
  }
  return authSession;
}
async function rest(path, opts) {
  opts = opts || {};
  var cfg = sbConfig();
  var s = await ensureFreshToken();
  var headers = { 'apikey': cfg.anonKey, 'Authorization': 'Bearer ' + s.access_token, 'Content-Type': 'application/json' };
  if (opts.prefer) headers['Prefer'] = opts.prefer;
  var res;
  try {
    res = await fetch(cfg.url + path, { method: opts.method || 'GET', headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
  } catch (netErr) {
    var e0 = new Error('network'); e0.network = true; throw e0;
  }
  if (!res.ok) {
    var txt = ''; try { txt = await res.text(); } catch (e) {}
    var err = new Error('HTTP ' + res.status + ' ' + txt.slice(0, 300));
    err.status = res.status; throw err;
  }
  if (res.status === 204) return null;
  var t = await res.text();
  return t ? JSON.parse(t) : null;
}

/* ---------- تحويل بين الشكل المحلي وصفوف قاعدة البيانات ---------- */
function familyToRow(f, userId) {
  return {
    id: f.id, user_id: userId, name: f.name || '', address: f.address || '',
    phones: Array.isArray(f.phones) ? f.phones : [],
    lat: f.lat != null && isFinite(Number(f.lat)) ? Number(f.lat) : null,
    lng: f.lng != null && isFinite(Number(f.lng)) ? Number(f.lng) : null,
    monthly_aid: hasMonthlyAid(f) ? Number(f.monthlyAid) : null,
    created_at: Number(f.createdAt || Date.now()),
    updated_at: Number(f.updatedAt || f.createdAt || Date.now()),
    deleted_at: null
  };
}
function rowToFamily(r) {
  return {
    id: r.id, name: r.name || '', address: r.address || '',
    phones: Array.isArray(r.phones) ? r.phones : [],
    lat: r.lat != null ? Number(r.lat) : null, lng: r.lng != null ? Number(r.lng) : null,
    monthlyAid: r.monthly_aid != null ? Number(r.monthly_aid) : null,
    createdAt: Number(r.created_at || 0), updatedAt: Number(r.updated_at || 0)
  };
}
function aidToRow(a, userId) {
  var date = /^\d{4}-\d{2}-\d{2}$/.test(a.date || '') ? a.date : todayStr();
  var type = AID_TYPES[a.type] ? a.type : 'other';
  return {
    id: a.id, user_id: userId, family_id: a.familyId || '', type: type,
    amount: type === 'money' && a.amount != null && isFinite(Number(a.amount)) ? Number(a.amount) : null,
    details: a.details || '', description: a.description || '', date: date,
    created_at: Number(a.createdAt || Date.now()),
    updated_at: Number(a.updatedAt || a.createdAt || Date.now()),
    deleted_at: null
  };
}
function rowToAid(r) {
  return {
    id: r.id, familyId: r.family_id, type: r.type,
    amount: r.amount != null ? Number(r.amount) : null,
    details: r.details || '', description: r.description || '', date: r.date,
    createdAt: Number(r.created_at || 0), updatedAt: Number(r.updated_at || 0)
  };
}

/* ---------- دمج السحابة محليًا (آخر تعديل يفوز) ---------- */
function mergeCollection(kind, rows, listKey, rowToEntity) {
  var d = state.data, changed = false;
  var byId = {}; rows.forEach(function (r) { byId[r.id] = r; });
  rows.forEach(function (r) {
    var list = d[listKey];
    var idx = -1;
    for (var i = 0; i < list.length; i++) { if (list[i].id === r.id) { idx = i; break; } }
    var local = idx !== -1 ? list[idx] : null;
    if (r.deleted_at != null) {
      var delAt = Number(r.deleted_at);
      if (local && Number(local.updatedAt || 0) <= delAt) {
        // اتعدل محليًا بعد الحذف؟ لو أحدث هنبقيه ونرفعه
        var keepLocal = Number(local.updatedAt || 0) > delAt;
        if (!keepLocal) { list.splice(idx, 1); addTombstone(kind, local, delAt); changed = true; }
      }
    } else {
      var remote = rowToEntity(r);
      var tomb = null;
      for (var j = 0; j < d.tombstones[kind].length; j++) { if (d.tombstones[kind][j].id === r.id) { tomb = d.tombstones[kind][j]; break; } }
      if (tomb && Number(tomb.deletedAt || 0) >= remote.updatedAt) {
        // حذف محلي أحدث من النسخة البعيدة → الحذف هيتدفع
      } else {
        if (!local) { list.push(remote); changed = true; }
        else if (remote.updatedAt > Number(local.updatedAt || 0)) { list[idx] = remote; changed = true; }
        if (tomb) removeTombstone(kind, r.id);
      }
    }
  });
  // تنظيف الشواهد اللي السحابة بقت مطابقة لها
  var before = d.tombstones[kind].length;
  d.tombstones[kind] = d.tombstones[kind].filter(function (t) {
    var r = byId[t.id];
    if (!r) return true; // لسه محتاجة ترفع
    if (r.deleted_at != null) return Number(r.deleted_at) < Number(t.deletedAt || 0);
    return Number(r.updated_at || 0) < Number(t.deletedAt || 0);
  });
  if (d.tombstones[kind].length !== before) changed = true;
  return changed;
}
function mergeRemote(famRows, aidRows, userId) {
  var d = state.data;
  if (d.ownerId && d.ownerId !== userId) {
    // حساب مختلف على نفس الجهاز → نبدأ بيانات الحساب الجديد من السحابة
    state.data = emptyData();
    d = state.data;
  }
  d.ownerId = userId;
  var changed = stripDemoData();
  changed = mergeCollection('families', famRows, 'families', rowToFamily) || changed;
  changed = mergeCollection('aids', aidRows, 'aids', rowToAid) || changed;
  return changed;
}

async function upsertRows(table, rows) {
  if (!rows || !rows.length) return;
  await rest('/rest/v1/' + table + '?on_conflict=id', {
    method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: rows
  });
}
async function pushLocal(userId, famRows, aidRows) {
  var d = state.data;
  var rf = {}; famRows.forEach(function (r) { rf[r.id] = r; });
  var ra = {}; aidRows.forEach(function (r) { ra[r.id] = r; });

  var famUpserts = [], aidUpserts = [], famTombIds = {}, aidTombIds = {};
  d.families.forEach(function (f) {
    var r = rf[f.id], u = Number(f.updatedAt || f.createdAt || 0);
    if (!r || r.deleted_at != null || Number(r.updated_at || 0) < u) famUpserts.push(familyToRow(f, userId));
  });
  d.tombstones.families.forEach(function (t) {
    var r = rf[t.id], del = Number(t.deletedAt || 0);
    var needPush = false;
    if (!r) needPush = true;
    else if (r.deleted_at == null) needPush = del > Number(r.updated_at || 0);
    else needPush = del > Number(r.deleted_at);
    if (needPush) {
      var row = familyToRow(t, userId); row.deleted_at = del; row.updated_at = del;
      famUpserts.push(row); famTombIds[t.id] = true;
    }
  });
  d.aids.forEach(function (a) {
    var r = ra[a.id], u = Number(a.updatedAt || a.createdAt || 0);
    if (!r || r.deleted_at != null || Number(r.updated_at || 0) < u) aidUpserts.push(aidToRow(a, userId));
  });
  d.tombstones.aids.forEach(function (t) {
    var r = ra[t.id], del = Number(t.deletedAt || 0);
    var needPush = false;
    if (!r) needPush = true;
    else if (r.deleted_at == null) needPush = del > Number(r.updated_at || 0);
    else needPush = del > Number(r.deleted_at);
    if (needPush) {
      var row = aidToRow(t, userId); row.deleted_at = del; row.updated_at = del;
      aidUpserts.push(row); aidTombIds[t.id] = true;
    }
  });

  await upsertRows('families', famUpserts);
  await upsertRows('aids', aidUpserts);

  if (Object.keys(famTombIds).length) d.tombstones.families = d.tombstones.families.filter(function (t) { return !famTombIds[t.id]; });
  if (Object.keys(aidTombIds).length) d.tombstones.aids = d.tombstones.aids.filter(function (t) { return !aidTombIds[t.id]; });
  return famUpserts.length + aidUpserts.length > 0;
}

/* ---------- محرك المزامنة ---------- */
function refreshAfterSync() {
  var inForm = state.view === 'familyForm' || state.view === 'aidForm';
  if (!inForm && isLoggedIn()) render();
}
async function syncNow(opts) {
  opts = opts || {};
  if (!hasSbConfig() || !isLoggedIn()) return { skipped: true };
  if (syncState.running) { syncState.again = true; return { queued: true }; }
  syncState.running = true;
  syncState.lastError = null;
  updateSyncUi();
  try {
    var session = await ensureFreshToken();
    var userId = session.user.id;
    var famRows = await rest('/rest/v1/families?select=*');
    var aidRows = await rest('/rest/v1/aids?select=*');
    if (!Array.isArray(famRows)) famRows = [];
    if (!Array.isArray(aidRows)) aidRows = [];
    var changed = mergeRemote(famRows, aidRows, userId);
    if (changed) saveData();
    await pushLocal(userId, famRows, aidRows);
    state.data.lastSyncAt = Date.now();
    syncState.lastError = null;
    syncState.online = true;
    saveData();
    if (changed) refreshAfterSync();
  } catch (e) {
    if (e && e.code === 'NO_SESSION') {
      authSession = null; clearStoredSession();
      syncState.running = false;
      updateSyncUi();
      render();
      return { error: 'NO_SESSION' };
    }
    syncState.lastError = e || new Error('sync error');
    if (!(e && e.network) && navigator.onLine === false) syncState.online = false;
  } finally {
    syncState.running = false;
    updateSyncUi();
    if (syncState.again) { syncState.again = false; setTimeout(function () { syncNow(); }, 120); }
  }
  return { ok: !syncState.lastError };
}
function queueSync() {
  if (!hasSbConfig() || !isLoggedIn()) return;
  if (navigator.onLine === false) { syncState.online = false; updateSyncUi(); return; }
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(function () { syncTimer = null; syncNow(); }, 500);
}

/* ---------- واجهة حالة المزامنة ---------- */
function formatLastSync(ms) {
  if (!ms) return 'لسه ما حصلتش';
  try { return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(ms)); }
  catch (e) { return new Date(ms).toLocaleString(); }
}
function syncStatusText() {
  if (navigator.onLine === false || syncState.online === false) return 'أوفلاين — التعديلات محفوظة وهتتزامن أول ما النت يرجع';
  if (syncState.running) return 'جاري المزامنة…';
  if (syncState.lastError) return 'تعذّرت المزامنة — جرّب «مزامنة الآن»';
  if (state.data.lastSyncAt) return 'كل البيانات متزامنة';
  return 'جاهز للمزامنة';
}
function updateSyncUi() {
  var dot = document.getElementById('syncDot');
  var online = navigator.onLine !== false;
  var cls = 'ok';
  if (!online) cls = 'offline';
  else if (syncState.running) cls = 'syncing';
  else if (syncState.lastError) cls = 'error';
  if (dot) dot.className = 'sync-dot ' + cls;
  if (navigator.onLine !== false && !syncState.lastError) syncState.online = true;
  updateAccountSheet();
}
function updateAccountSheet() {
  var overlay = document.getElementById('accountOverlay');
  if (!overlay || overlay.hidden) return;
  var emailEl = document.getElementById('accEmail');
  var statusEl = document.getElementById('accStatus');
  var lastEl = document.getElementById('accLast');
  var errEl = document.getElementById('accError');
  var btn = document.getElementById('accSyncBtn');
  if (emailEl) emailEl.textContent = (authSession && authSession.user && authSession.user.email) || '—';
  if (statusEl) statusEl.textContent = syncStatusText();
  if (lastEl) lastEl.textContent = formatLastSync(state.data.lastSyncAt);
  if (btn) { btn.disabled = syncState.running || navigator.onLine === false; btn.textContent = syncState.running ? 'جاري المزامنة…' : 'مزامنة الآن'; }
  if (errEl) {
    var msg = '';
    if (syncState.lastError) {
      if (syncState.lastError.network || navigator.onLine === false) msg = 'مفيش اتصال بالإنترنت حاليًا. التعديلات محفوظة على الجهاز وهتتزامن تلقائيًا أول ما النت يرجع.';
      else msg = 'حصل خطأ أثناء المزامنة مع السيرفر. جرّب تاني، ولو استمر اتأكد إن جداول قاعدة البيانات اتعملت.';
    }
    errEl.textContent = msg;
    errEl.classList.toggle('show', !!msg);
  }
}
function openAccountSheet() {
  var overlay = document.getElementById('accountOverlay');
  if (!overlay) return;
  overlay.hidden = false;
  updateAccountSheet();
}
function closeAccountSheet() {
  var overlay = document.getElementById('accountOverlay');
  if (overlay) overlay.hidden = true;
}

/* ---------- شاشة تسجيل الدخول ---------- */
/* ---------- الدخول برقم التليفون (بدون SMS) ---------- */
var LAST_LOGIN_KEY = 'elghonemy-last-login-v1';
var PHONE_LOGIN_DOMAIN = 'phone.elghonemy.app';
function normalizeLoginPhone(raw) {
  var s = String(raw || '').trim();
  s = s.replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
       .replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); })
       .replace(/[\s\-().]/g, '');
  if (s.charAt(0) === '+') s = s.slice(1);
  if (/^0020/.test(s)) s = '0' + s.slice(4);
  else if (/^20/.test(s) && s.length >= 12) s = '0' + s.slice(2);
  return s;
}
function phoneLoginEmail(phone) {
  var digits = normalizeLoginPhone(phone);
  if (!/^01\d{9}$/.test(digits)) return null;
  return digits + '@' + PHONE_LOGIN_DOMAIN;
}
/* يحوّل اللي المستخدم كتبه (رقم تليفون أو إيميل) لإيميل الدخول الفعلي */
function identifierToEmail(input) {
  var v = String(input || '').trim();
  if (!v) return null;
  if (v.indexOf('@') !== -1) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v.toLowerCase() : null;
  return phoneLoginEmail(v);
}
function loadLastLogin() {
  try { return localStorage.getItem(LAST_LOGIN_KEY) || ''; } catch (e) { return ''; }
}
function saveLastLogin(v) {
  try { localStorage.setItem(LAST_LOGIN_KEY, String(v || '')); } catch (e) {}
}

function loginErrorAr(e) {
  if (!e) return 'حصل خطأ غير متوقع، جرّب تاني.';
  if (e.network || e.name === 'TypeError') return 'مقدرناش نوصل بالسيرفر. اتأكد من اتصال الإنترنت وجرّب تاني.';
  var msg = String(e.message || '').toLowerCase();
  if (msg.indexOf('invalid login credentials') !== -1) return 'الإيميل أو كلمة السر غلط.';
  if (msg.indexOf('email not confirmed') !== -1) return 'الإيميل لسه مش متفعل. فعّله من لوحة Supabase.';
  if (e.status === 429 || msg.indexOf('rate') !== -1) return 'محاولات كتير، استنى شوية وجرّب تاني.';
  if (msg.indexOf('network') !== -1 || msg.indexOf('failed to fetch') !== -1) return 'مقدرناش نوصل بالسيرفر. اتأكد من اتصال الإنترنت.';
  return 'مقدرناش نسجّل الدخول. تأكد من البيانات وجرّب تاني.';
}
function renderLogin() {
  headerTitle.textContent = 'دخول';
  var mark = '<svg class="login-mark" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<rect width="120" height="120" rx="28" fill="#065a8a"/>' +
    '<circle cx="36" cy="60" r="11" fill="#38bdf8"/><path d="M16 96c0-12 9-21 20-21s20 9 20 21z" fill="#38bdf8"/>' +
    '<circle cx="84" cy="60" r="11" fill="#38bdf8"/><path d="M64 96c0-12 9-21 20-21s20 9 20 21z" fill="#38bdf8"/>' +
    '<circle cx="60" cy="48" r="14" fill="#eaf6ff"/><path d="M34 98c0-15 12-27 26-27s26 12 26 27z" fill="#eaf6ff"/>' +
    '<path d="M60 36c-3-5-8-7-12-4-4 3-4 9 0 13l12 11 12-11c4-4 4-10 0-13-4-3-9-1-12 4z" fill="#ff6b5e"/></svg>';
  appEl.innerHTML =
    '<div class="login-wrap">' +
      '<div class="login-brand">' + mark + '<h1>الغنيمي</h1></div>' +
      '<form id="loginForm" class="login-card" novalidate>' +
        '<h2 class="login-title">تسجيل دخول المسؤول</h2>' +
        '<p class="login-sub">ادخل برقم تليفونك وكلمة السر عشان بيانات الأسر والمساعدات تتزامن وتفضل محفوظة في مكان آمن.</p>' +
        '<div class="field">' +
          '<label for="loginEmail">رقم التليفون أو الإيميل</label>' +
          '<input class="input" id="loginEmail" type="text" autocomplete="username" inputmode="tel" dir="ltr" placeholder="01xxxxxxxxx" value="' + esc(loadLastLogin()) + '">' +
          '<p class="error" id="errLoginEmail">اكتب رقم تليفون صحيح (11 رقم يبدأ بـ01) أو إيميل صحيح.</p>' +
        '</div>' +
        '<div class="field">' +
          '<label for="loginPass">كلمة السر</label>' +
          '<input class="input" id="loginPass" type="password" autocomplete="current-password" dir="ltr" placeholder="••••••••">' +
          '<p class="error" id="errLoginPass">اكتب كلمة السر.</p>' +
        '</div>' +
        '<p class="error" id="errLoginGeneral"></p>' +
        '<button type="submit" class="btn btn-block" id="loginBtn">دخول</button>' +
        '<p class="hint login-hint">هتفضل داخل على طول على الجهاز ده لحد ما تعمل تسجيل خروج. البيانات محفوظة على جهازك وتتزامن تلقائيًا مع قاعدة بيانات محمية بحسابك، وتقدر تستخدم التطبيق من غير نت.</p>' +
      '</form>' +
    '</div>';

  var emailEl = document.getElementById('loginEmail');
  document.getElementById('loginForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var typed = emailEl.value.trim();
    var passEl = document.getElementById('loginPass');
    var pass = passEl.value;
    var loginEmail = identifierToEmail(typed);
    var emailOk = !!loginEmail;
    var passOk = pass.length > 0;
    showFieldError('loginEmail', 'errLoginEmail', !emailOk);
    showFieldError('loginPass', 'errLoginPass', !passOk);
    var gen = document.getElementById('errLoginGeneral');
    gen.classList.remove('show');
    if (!emailOk || !passOk) { (emailOk ? passEl : emailEl).focus(); return; }
    var btn = document.getElementById('loginBtn');
    btn.disabled = true; btn.textContent = 'بندخل…';
    try {
      await signIn(loginEmail, pass);
      // نفتكر آخر بيانات دخول (الرقم كما كتبه المستخدم أو الإيميل)
      saveLastLogin(typed.indexOf('@') !== -1 ? loginEmail : normalizeLoginPhone(typed));
      await handleLoginSuccess();
    } catch (err) {
      gen.textContent = loginErrorAr(err);
      gen.classList.add('show');
      var b2 = document.getElementById('loginBtn');
      if (b2) { b2.disabled = false; b2.textContent = 'دخول'; }
    }
  });
}
async function handleLoginSuccess() {
  stripDemoData();
  saveData();
  state.view = 'families'; state.tab = 'families'; state.selectedFamilyId = null;
  state.editingFamilyId = null; state.editingAidId = null; state.aidFormFamilyId = null;
  state.searchQuery = ''; state.aidFilter = 'all';
  render();
  await syncNow({ manual: true });
}

/* ---------- ربط أحداث المزامنة والحساب ---------- */
(function wireSyncEvents() {
  var accountBtnEl = document.getElementById('accountBtn');
  if (accountBtnEl) accountBtnEl.addEventListener('click', openAccountSheet);
  var closeBtn = document.getElementById('accCloseBtn');
  if (closeBtn) closeBtn.addEventListener('click', closeAccountSheet);
  var overlay = document.getElementById('accountOverlay');
  if (overlay) overlay.addEventListener('click', function (e) { if (e.target === overlay) closeAccountSheet(); });
  var syncBtn = document.getElementById('accSyncBtn');
  if (syncBtn) syncBtn.addEventListener('click', async function () {
    if (syncState.running) return;
    if (navigator.onLine === false) { updateAccountSheet(); return; }
    await syncNow({ manual: true });
  });
  var logoutBtn = document.getElementById('accLogoutBtn');
  if (logoutBtn) logoutBtn.addEventListener('click', function () {
    showConfirm('تسجيل الخروج؟', 'البيانات المحفوظة على الجهاز هتفضل موجودة، وهتقدر تدخل تاني في أي وقت.', 'خروج')
      .then(async function (confirmed) {
        if (!confirmed) return;
        closeAccountSheet();
        await signOut();
        state.view = 'families'; state.tab = 'families'; state.selectedFamilyId = null;
        state.editingFamilyId = null; state.editingAidId = null; state.aidFormFamilyId = null;
        render();
      });
  });
  window.addEventListener('online', function () {
    syncState.online = true; syncState.lastError = null;
    updateSyncUi();
    if (isLoggedIn()) syncNow();
  });
  window.addEventListener('offline', function () {
    syncState.online = false;
    updateSyncUi();
  });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && isLoggedIn() && navigator.onLine !== false && !syncState.running) syncNow();
  });
  setInterval(function () {
    if (!document.hidden && isLoggedIn() && navigator.onLine !== false && !syncState.running) syncNow();
  }, 60000);
})();

/* ---------- البداية ---------- */
render();
if (isLoggedIn()) queueSync();
