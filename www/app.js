'use strict';
/* الغنيمي — تطبيق تنظيم توزيع المساعدات. البيانات في localStorage فقط. */

var STORAGE_KEY = 'elghonemy-data-v1';
var DEMO_SEED_KEY = 'elghonemy-demo-seeded-v1';
var DEMO_SEED_ENABLED = true; // بيانات تجريبية مؤقتة أول مرة فقط — خليها false أو امسح demo-seed.js لإزالتها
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
function loadData() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // أول تشغيل: بيانات تجريبية مؤقتة لو مفعّلة ومفيش بيانات سابقة
      if (DEMO_SEED_ENABLED && window.ELGHONEMY_DEMO && !localStorage.getItem(DEMO_SEED_KEY)) {
        var demo = JSON.parse(JSON.stringify(window.ELGHONEMY_DEMO));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(demo));
        localStorage.setItem(DEMO_SEED_KEY, '1');
        return demo;
      }
      return { families: [], aids: [] };
    }
    var parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.families) || !Array.isArray(parsed.aids)) {
      return { families: [], aids: [] };
    }
    return parsed;
  } catch (e) {
    return { families: [], aids: [] };
  }
}
function saveData() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data)); } catch (e) { /* مساحة ممتلئة أو وضع خاص */ }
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
  var isSub = ['familyDetail', 'familyForm', 'aidForm'].indexOf(state.view) !== -1;
  backBtn.hidden = !isSub;
  // الشاشات الرئيسية: لوجو أفقي (G09) — الشاشات الفرعية: عنوان + علامة
  document.getElementById('brandLockup').hidden = isSub;
  document.getElementById('headerText').hidden = !isSub;
  document.getElementById('headerMark').hidden = !isSub;

  document.getElementById('navFamilies').classList.toggle('active', state.tab === 'families');
  document.getElementById('navAids').classList.toggle('active', state.tab === 'aids');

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
    saveData();
    state.editingFamilyId = null;
    go('familyDetail', { familyId: editing.id });
  } else {
    var newFamily = Object.assign({ id: uid(), createdAt: Date.now() }, payload);
    state.data.families.push(newFamily);
    saveData();
    go('familyDetail', { familyId: newFamily.id });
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
      state.data.families = state.data.families.filter(function (f) { return f.id !== family.id; });
      state.data.aids = state.data.aids.filter(function (a) { return a.familyId !== family.id; });
      saveData();
      state.selectedFamilyId = null;
      go('families', { tab: 'families' });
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
      state.data.aids = state.data.aids.filter(function (a) { return a.id !== aidId; });
      saveData();
      render();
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
    saveData();
    state.editingAidId = null;
    go('familyDetail', { familyId: payload.familyId });
  } else {
    var newAid = Object.assign({ id: uid(), createdAt: Date.now() }, payload);
    state.data.aids.push(newAid);
    saveData();
    state.aidFormFamilyId = null;
    go('familyDetail', { familyId: payload.familyId });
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

/* ---------- البداية ---------- */
render();
