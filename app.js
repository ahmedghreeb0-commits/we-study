/* منصة مذاكرة — واجهة ثابتة تتصل بخادم Apps Script عبر JSONP */
(function () {
  'use strict';

  var API_KEY = 'we_api_url';
  var FULL_VIDEO = 'https://youtu.be/QV7A_Sr6ZHA';
  var TOKEN_KEY = 'we_token';

  var S = {
    api: '', token: '', student: null, platform: null, subjects: [],
    me: null, quiz: null, result: null, cert: null, teacher: null, teacherCode: ''
  };

  /* ---------------- تخزين ---------------- */
  function readLS(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function writeLS(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function dropLS(k) { try { localStorage.removeItem(k); } catch (e) {} }

  function apiUrl() { return readLS(API_KEY) || (window.APP_CONFIG && window.APP_CONFIG.API_URL) || ''; }

  /* ---------------- API (JSONP) ---------------- */
  var seq = 0;
  function api(action, params) {
    params = params || {};
    /* وضع التدريب المحلي: يعمل الموقع كاملًا بدون خادم (local.js) */
    if (!apiUrl() && window.StudyLocal) return window.StudyLocal.call(action, params);
    return new Promise(function (resolve, reject) {
      var base = apiUrl();
      if (!base) { reject(new Error('لم يُضبط رابط الخادم بعد')); return; }
      var cb = '__we_cb_' + (++seq) + '_' + Date.now().toString(36);
      var q = new URLSearchParams({ action: action, callback: cb });
      Object.keys(params).forEach(function (k) {
        var v = params[k];
        if (v !== undefined && v !== null) q.set(k, String(v));
      });
      var script = document.createElement('script');
      var done = false;
      var timer = setTimeout(function () {
        if (done) return; done = true; cleanup();
        reject(new Error('انتهت مهلة الاتصال بالخادم'));
      }, 30000);
      function cleanup() { clearTimeout(timer); delete window[cb]; if (script.parentNode) script.parentNode.removeChild(script); }
      window[cb] = function (res) {
        if (done) return; done = true; cleanup();
        if (res && res.ok) resolve(res.data);
        else reject(new Error((res && res.error) || 'خطأ غير معروف'));
      };
      script.onerror = function () {
        if (done) return; done = true; cleanup();
        reject(new Error('تعذّر الوصول إلى الخادم. راجع رابط النشر وأن الوصول «Anyone».'));
      };
      script.src = base + (base.indexOf('?') >= 0 ? '&' : '?') + q.toString();
      document.body.appendChild(script);
    });
  }

  /* ---------------- أدوات ---------------- */

  var ICONS = {
    home: '<path d="M3 10.6 12 3.2l9 7.4"/><path d="M5.4 9.4V20.8h13.2V9.4"/><path d="M9.8 20.8v-5.6h4.4v5.6"/>',
    trophy: '<path d="M8 4h8v4.2a4 4 0 0 1-8 0z"/><path d="M8 5.6H5.2v1.8a3 3 0 0 0 3 3"/><path d="M16 5.6h2.8v1.8a3 3 0 0 1-3 3"/><path d="M12 12.2v4.6"/><path d="M9 20.6h6"/>',
    search: '<circle cx="11" cy="11" r="6.6"/><path d="M20 20l-3.6-3.6"/>',
    teacher: '<circle cx="12" cy="8.2" r="3.4"/><path d="M5.2 20.4a6.8 6.8 0 0 1 13.6 0"/>',
    print: '<path d="M7 9V3.6h10V9"/><rect x="3.4" y="9" width="17.2" height="7.6" rx="2"/><path d="M7 14.4h10V20.4H7z"/>',
    star: '<path d="M12 3.4l2.5 5.3 5.8.8-4.2 4.1 1 5.8-5.1-2.9-5.1 2.9 1-5.8L3.7 9.5l5.8-.8z"/>',
    cap: '<path d="M12 3.6 2.6 8.4 12 13.2l9.4-4.8z"/><path d="M6.4 10.6v4.6c0 1.7 2.5 3 5.6 3s5.6-1.3 5.6-3v-4.6"/><path d="M21.4 8.4v5.2"/>',
    book: '<path d="M4 4.6h6.2A2.8 2.8 0 0 1 13 7.4v12a2.4 2.4 0 0 0-2.4-2.4H4z"/><path d="M20 4.6h-6.2A2.8 2.8 0 0 0 11 7.4v12a2.4 2.4 0 0 1 2.4-2.4H20z"/>',
    check: '<path d="M4.6 12.6l4.6 4.6 10-10"/>',
    arrow: '<path d="M15 5.4 8.4 12l6.6 6.6"/>'
  };
  function ico(name, size) {
    var d = ICONS[name] || '';
    return '<svg class="ic-svg" viewBox="0 0 24 24" width="' + (size || 18) + '" height="' + (size || 18) + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg, bad) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.className = 'toast' + (bad ? ' bad' : '');
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 3200);
  }
  function fmtDate(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo', numberingSystem: 'latn' });
    } catch (e) { return String(iso).slice(0, 10); }
  }
  function fmtDateTime(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo', numberingSystem: 'latn' });
    } catch (e) { return String(iso).slice(0, 16); }
  }
  function go(hash) {
    if (location.hash === hash) route();
    else location.hash = hash;
  }
  function app(html) { document.getElementById('app').innerHTML = html; }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }
  function quizName(kind) {
    return kind === 'final' ? 'الامتحان الشامل' : kind === 'practice' ? 'تدريب سريع' : 'اختبار الدرس';
  }
  function arLessons(n) {
    n = Number(n) || 0;
    return n === 1 ? 'درس واحد' : n === 2 ? 'درسان' : n <= 10 ? n + ' دروس' : n + ' درسًا';
  }
  function arQuestions(n) {
    n = Number(n) || 0;
    return n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالان' : n <= 10 ? n + ' أسئلة' : n + ' سؤالًا';
  }
  /* يعزل مقاطع الشيفرة اللاتينية داخل النص العربي حتى لا ينقلب ترتيبها */
  function fmt(v) {
    var t = esc(v);
    return t.replace(/[\x20-\x7E]+/g, function (m) {
      if (!/[A-Za-z]/.test(m)) return m;
      return '<bdi dir="ltr">' + m + '</bdi>';
    });
  }

  /* ---------------- الهيكل ---------------- */
  function nav(active, short) {
    var items = [
      ['home', '#/home', 'home', 'الرئيسية', 'الرئيسية'],
      ['board', '#/board', 'trophy', 'لوحة الترتيب', 'الترتيب'],
      ['verify', '#/verify', 'search', 'تحقق من شهادة', 'التحقق'],
      ['teacher', '#/teacher', 'teacher', 'لوحة المعلم', 'المعلم']
    ];
    return items.map(function (it) {
      return '<a href="' + it[1] + '" class="' + (active === it[0] ? 'on' : '') + '">' + ico(it[2]) + (short ? it[4] : it[3]) + '</a>';
    }).join('');
  }
  function shell(active, body) {
    var name = S.student ? S.student.name : '';
    var pts = S.student ? num(S.student.points) : '0';
    var plat = S.platform || {};
    return '' +
      '<div class="shell">' +
        '<aside class="side">' +
          '<div class="brand"><span class="logo">و</span><div><b>' + esc(plat.name || 'منصة مذاكرة') + '</b><small>' + esc(plat.school || '') + '</small></div></div>' +
          '<nav class="nav">' + nav(active) + '</nav>' +
          (S.student
            ? '<div class="me"><b>' + fmt(name) + '</b>' +
                '<div class="p">' + ico('star', 14) + ' ' + pts + ' نقطة</div>' +
                '<button class="out" data-act="logout">تسجيل الخروج</button></div>'
            : '<div class="me"><b>زائر</b><div class="p">لوحة المعلم</div>' +
                '<a class="out" href="#/home" style="display:block;text-align:center">دخول الطالب</a></div>') +
        '</aside>' +
        '<main class="main">' + body + '</main>' +
      '</div>' +
      '<nav class="mobilebar">' + nav(active, true) + '</nav>';
  }

  /* ---------------- شاشات الدخول ---------------- */
  function renderConnect(msg) {
    app('' +
      '<div class="auth"><div class="box">' +
        '<div class="hero"><div class="logo">و</div>' +
          '<h1>ربط المنصة بالخادم</h1>' +
          '<p class="sub">الصق رابط نشر Apps Script المنتهي بـ <b>/exec</b> مرة واحدة على هذا المتصفح.</p>' +
        '</div>' +
        '<div class="card">' +
          '<div class="field"><label>رابط الخادم (Web App URL)</label>' +
            '<input id="apiInput" dir="ltr" placeholder="https://script.google.com/macros/s/…/exec" value="' + esc(apiUrl()) + '">' +
          '</div>' +
          '<button class="btn block" data-act="save-api">حفظ واختبار الاتصال</button>' +
          '<div class="err" id="apiErr">' + esc(msg || '') + '</div>' +
          '<p class="sub" style="margin-top:8px;line-height:1.9">' +
            'لو لم تنشر الخادم بعد: افتح الشيت ← الإضافات ← Apps Script ← الصق ملف <b>Code.gs</b> ← شغّل <b>setupAll</b> ← Deploy ← New deployment ← Web app (Execute as: Me، Who has access: Anyone).' +
          '</p>' +
        '</div>' +
      '</div></div>');
    var inp = document.getElementById('apiInput');
    inp.focus();
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') doSaveApi(); });
  }

  function doSaveApi() {
    var v = (document.getElementById('apiInput').value || '').trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec/.test(v)) {
      document.getElementById('apiErr').textContent = 'الرابط يجب أن يبدأ بـ https://script.google.com/macros/s/ وينتهي بـ /exec';
      return;
    }
    writeLS(API_KEY, v);
    S.api = v;
    api('ping', {}).then(function (d) {
      S.platform = { name: d.platform };
      toast('تم الاتصال بالخادم ✓');
      route();
    }).catch(function (e) {
      dropLS(API_KEY);
      document.getElementById('apiErr').textContent = e.message;
    });
  }

  function renderWelcome(tab) {
    tab = tab || 'login';
    var isReg = tab === 'register';
    app('' +
      '<div class="auth"><div class="box">' +
        '<div class="hero">' +
          '<div class="logo">و</div>' +
          '<h1>' + esc((S.platform && S.platform.name) || (window.STUDY_CONTENT && window.STUDY_CONTENT.platform.name) || 'منصة مذاكرة') + '</h1>' +
          '<p class="sub">' + esc((S.platform && S.platform.school) || (window.STUDY_CONTENT && window.STUDY_CONTENT.platform.school) || '') + ((S.platform && S.platform.grade) || (window.STUDY_CONTENT && window.STUDY_CONTENT.platform.grade) ? ' · ' + esc((S.platform && S.platform.grade) || window.STUDY_CONTENT.platform.grade) : '') + '</p>' +
        '</div>' +
        '<div class="card">' +
          '<div class="tabs">' +
            '<button class="' + (!isReg ? 'on' : '') + '" data-act="tab" data-tab="login">دخول</button>' +
            '<button class="' + (isReg ? 'on' : '') + '" data-act="tab" data-tab="register">حساب جديد</button>' +
          '</div>' +
          '<form data-form="auth" data-mode="' + tab + '">' +
            '<div class="field"><label>الاسم</label><input id="fName" autocomplete="name" placeholder="اكتب اسمك"></div>' +
            '<div class="field"><label>' + (isReg ? 'اختر كودًا سريًا (٤ أحرف أو أرقام)' : 'كود الدخول') + '</label><input id="fCode" type="password" autocomplete="' + (isReg ? 'new-password' : 'current-password') + '" placeholder="••••"></div>' +
            '<button class="btn block" type="submit">' + (isReg ? 'إنشاء الحساب والبدء' : 'دخول') + '</button>' +
            '<div class="err" id="authErr"></div>' +
          '</form>' +
          '<div class="row" style="justify-content:space-between;margin-top:6px">' +
            '<a class="sub" href="#/verify">' + ico('search', 14) + ' تحقق من شهادة</a>' +
            '<a class="sub" href="#/teacher">' + ico('teacher', 14) + ' دخول المعلم</a>' +
          '</div>' +
        '</div>' +
        '<p class="sub" style="text-align:center;margin-top:14px">' +
          '<a href="#/connect" style="opacity:.6">إعداد رابط الخادم</a></p>' +
      '</div></div>');
    var n = document.getElementById('fName');
    if (n) n.focus();
  }

  async function doAuth(form) {
    var mode = form.getAttribute('data-mode');
    var name = document.getElementById('fName').value.trim();
    var code = document.getElementById('fCode').value.trim();
    var errEl = document.getElementById('authErr');
    var btn = form.querySelector('button[type=submit]');
    errEl.textContent = '';
    if (!name || !code) { errEl.textContent = 'اكتب الاسم والكود'; return; }
    btn.disabled = true; btn.textContent = 'جارٍ…';
    try {
      var d = await api(mode === 'register' ? 'register' : 'login', { name: name, code: code });
      S.token = d.token; S.student = d.student; S.platform = d.platform;
      writeLS(TOKEN_KEY, d.token);
      toast(mode === 'register' ? 'تم إنشاء حسابك ✓' : 'أهلًا ' + d.student.name);
      go('#/home');
    } catch (e) {
      errEl.textContent = e.message;
      btn.disabled = false;
      btn.textContent = mode === 'register' ? 'إنشاء الحساب والبدء' : 'دخول';
    }
  }

  /* ---------------- الرئيسية ---------------- */
  async function viewHome() {
    var me = await api('me', { token: S.token });
    S.me = me; S.student = me.student; S.platform = me.platform;
    var st = me.stats;
    function cardOf(s) {
      return '' +
        '<a class="card subj" style="--c:' + esc(s.color) + '" href="#/s/' + encodeURIComponent(s.id) + '">' +
          '<span class="bar"></span>' +
          '<div class="top"><span class="ic">' + esc(s.icon || '📘') + '</span>' +
            '<div><h3>' + fmt(s.name) + '</h3><div class="meta">' + arLessons(s.lessonCount) + '</div></div>' +
          '</div>' +
          '<div class="pbar"><i style="width:' + s.percent + '%"></i></div>' +
          '<div class="foot"><span>أنجزت ' + num(s.doneCount) + ' من ' + arLessons(s.lessonCount) + '</span>' +
            (s.certificate ? '<span class="chip ok">شهادة ✓</span>'
              : s.finalPassed ? '<span class="chip warn">الامتحان ناجح</span>'
              : '<span>' + s.percent + '%</span>') +
          '</div>' +
        '</a>';
    }
    var mapList = me.curriculum || (window.STUDY_CONTENT && window.STUDY_CONTENT.curriculum) || [];
    var trackSids = mapList.filter(function (u) { return u.track && u.sid; })
      .map(function (u) { return u.sid; });
    var trackCards = me.subjects.filter(function (s) { return trackSids.indexOf(s.id) >= 0; }).map(cardOf).join('');
    var generalCards = me.subjects.filter(function (s) { return trackSids.indexOf(s.id) < 0; }).map(cardOf).join('');

    app(shell('home', '' +
      '<div class="pagehead">' +
        '<div><h1>أهلًا ' + fmt(me.student.name.split(' ')[0]) + '</h1>' +
          '<p class="sub">' + esc(me.platform.school || '') + ' · ' + esc(me.platform.grade || '') + '</p></div>' +
        '<a class="btn ghost sm" href="#/board">' + ico('trophy', 15) + ' لوحة الترتيب</a>' +
      '</div>' +
      '<div class="grid stats">' +
        '<div class="card stat"><span class="k">نقاطك</span><span class="v">' + num(me.student.points) + ' <small>نقطة</small></span></div>' +
        '<div class="card stat"><span class="k">متوسط الاختبارات</span><span class="v">' + (st.avgPercent === null ? '—' : num(st.avgPercent) + '%') + '</span></div>' +
        '<div class="card stat"><span class="k">محاولاتك</span><span class="v">' + num(st.attempts) + '</span></div>' +
        '<div class="card stat"><span class="k">شهاداتك</span><span class="v">' + num(st.certificates) + '</span></div>' +
      '</div>' +
      (mapList.length
        ? curriculumMap(mapList, trackCards, generalCards)
        : ('<h2>الوحدات المتاحة</h2>' +
           (trackCards ? '<div class="grid subjects">' + trackCards + '</div>'
                       : '<div class="card empty">لا توجد وحدات بعد.</div>')))
    ));
  }

  function curriculumMap(list, trackCards, generalCards) {
    function row(u) {
      var chip = u.status === 'ready' ? '<span class="chip ok">متاحة الآن</span>'
        : u.status === 'next' ? '<span class="chip warn">التالية</span>'
        : '<span class="chip gray">قريبًا</span>';
      var sub = arLessons(u.lessons) + (u.page ? ' · تبدأ من ص ' + num(u.page) : '');
      var inner = '<span class="un">' + num(u.n) + '</span>' +
        '<span class="ut"><b>' + fmt(u.title) + '</b><span>' + sub + '</span></span>' + chip;
      return u.sid
        ? '<a class="umap-row on" href="#/s/' + encodeURIComponent(u.sid) + '">' + inner + '</a>'
        : '<div class="umap-row">' + inner + '</div>';
    }
    var track = list.filter(function (u) { return u.track; });
    var general = list.filter(function (u) { return !u.track; });
    var out = '';
    if (track.length) {
      out += '<h2 style="margin-top:26px">مسار البرمجة والذكاء الاصطناعي</h2>' +
        '<div class="card umap">' + track.map(row).join('') + '</div>' +
        (trackCards
          ? '<h3 style="margin:20px 0 10px">الوحدات المتاحة</h3><div class="grid subjects">' + trackCards + '</div>'
          : '<p class="sub" style="margin-top:10px">أول وحدة في المسار (البرمجة) قيد الإعداد وستظهر هنا فور جاهزيتها.</p>');
    }
    if (general.length) {
      out += '<details class="card umap" style="margin-top:24px">' +
        '<summary style="cursor:pointer;padding:16px;font-weight:700;font-size:16px">وحدات عامة (خارج المسار) · ' +
          num(general.length) + (general.length === 1 ? ' وحدة' : ' وحدات') + '</summary>' +
        '<div style="padding:0 0 6px">' + general.map(row).join('') + '</div>' +
        (generalCards ? '<div class="grid subjects" style="padding:0 12px 14px">' + generalCards + '</div>' : '') +
        '<p class="sub" style="padding:0 16px 14px">وحدات كتاب الوزارة العامة. محتوى الوحدة 1 و2 كامل ومتاح من هنا، والباقي يُضاف تباعًا بعد مسار البرمجة والذكاء الاصطناعي.</p>' +
        '</details>';
    }
    return out;
  }

  /* ---------------- المادة ---------------- */
  async function viewSubject(id) {
    var d = await api('subject', { token: S.token, id: id });
    var s = d.subject;
    var lessons = d.lessons.map(function (l) {
      return '' +
        '<a class="lesson ' + (l.done ? 'done' : '') + '" href="#/l/' + encodeURIComponent(l.id) + '">' +
          '<span class="n">' + (l.done ? '✓' : num(l.order)) + '</span>' +
          '<span class="t"><b>' + fmt(l.title) + '</b>' +
            '<span>' + (l.questionCount ? arQuestions(l.questionCount) : 'لا اختبار بعد') +
            (l.bookPages ? ' · كتاب ' + esc(l.bookPages) : '') + (l.hasVideo ? ' · فيديو' : '') + '</span></span>' +
          '<span class="go">' + (l.done ? 'مراجعة' : 'ابدأ') + ' →</span>' +
        '</a>';
    }).join('');

    var finalBox = '' +
      '<div class="card" style="margin-top:18px">' +
        '<div class="row">' +
          '<div style="flex:1;min-width:200px">' +
            '<h3>الامتحان الشامل · ' + fmt(s.name) + '</h3>' +
            '<p class="sub">' + arQuestions(d.final.questionCount) + ' · النجاح من ' + num(me_pass()) + '%' +
              (d.final.bestPercent !== null ? ' · أفضل نتيجة لك ' + num(d.final.bestPercent) + '%' : '') + '</p>' +
          '</div>' +
          (d.final.passed
            ? '<span class="chip ok">ناجح ✓</span>'
            : d.final.unlocked
              ? '<button class="btn teal" data-act="start" data-quiz="F:' + esc(s.id) + '">ابدأ الامتحان الشامل</button>'
              : '<span class="chip gray">يُفتح بعد إنهاء الدروس (' + num(d.doneCount) + '/' + num(d.lessonCount) + ')</span>') +
        '</div>' +
        (d.canCertify && !d.certificate
          ? '<div style="margin-top:14px;border-top:1px dashed var(--line);padding-top:14px" class="row">' +
              '<div style="flex:1"><b>مبروك، أنهيت المادة ونجحت في الشامل</b><div class="sub">استخرج شهادة برقم تسلسلي يمكن التحقق منه.</div></div>' +
              '<button class="btn" data-act="cert" data-subject="' + esc(s.id) + '">' + ico('cap', 16) + ' استخرج الشهادة</button>' +
            '</div>'
          : '') +
        (d.certificate
          ? '<div style="margin-top:14px;border-top:1px dashed var(--line);padding-top:14px" class="row">' +
              '<div style="flex:1"><b>شهادتك: ' + esc(d.certificate.serial) + '</b><div class="sub">صدرت ' + fmtDate(d.certificate.issuedAt) + '</div></div>' +
              '<a class="btn ghost" href="#/cert/' + encodeURIComponent(s.id) + '">عرض الشهادة</a>' +
            '</div>'
          : '') +
      '</div>';

    app(shell('home', '' +
      '<div class="crumb"><a href="#/home">الرئيسية</a> <span>›</span> <span>' + fmt(s.name) + '</span></div>' +
      '<div class="pagehead">' +
        '<div class="row"><span class="ic" style="width:56px;height:56px;border-radius:17px;display:grid;place-items:center;font-size:26px;background:#f1effc">' + esc(s.icon || '📘') + '</span>' +
          '<div><h1>' + fmt(s.name) + '</h1><p class="sub">' + num(d.doneCount) + ' من ' + arLessons(d.lessonCount) + ' · ' + num(d.percent) + '%</p></div></div>' +
        '<div class="ring" style="--p:' + d.percent + ';--c:' + esc(s.color) + '"><div>' + num(d.percent) + '%</div></div>' +
      '</div>' +
      (d.subject.description ? '<p class="sub" style="margin:-6px 0 18px;line-height:1.9">' + fmt(d.subject.description) + '</p>' : '') +
      '<h2>الدروس</h2>' + lessons + finalBox + bankBox(d)
    ));
  }

  function bankBox(d) {
    if (!d.bank || d.bank.questionCount < 5) return '';
    return '<div class="card" style="margin-top:14px">' +
      '<div class="row"><div style="flex:1;min-width:220px">' +
        '<h3>تدريب سريع</h3>' +
        '<p class="sub">10 أسئلة عشوائية من بنك أسئلة الوحدة (' + arQuestions(d.bank.questionCount) + ') بتصحيح فوري وشرح لكل سؤال.</p></div>' +
      '<button class="btn ghost" data-act="start" data-quiz="B:' + esc(d.subject.id) + '">ابدأ التدريب</button></div></div>';
  }
  function me_pass() { return (S.platform && S.platform.passPercent) || 60; }

  /* ---------------- الدرس ---------------- */
  function videoBlock(url) {
    if (!url) {
      return '<div class="video empty"><div class="ph"><div>لم يُضف فيديو لهذا الدرس بعد.<br>' +
        'ضع الرابط في عمود <bdi dir="ltr">video_url</bdi> في ورقة <bdi dir="ltr">Lessons</bdi>.</div></div></div>';
    }
    var id = '';
    var m = String(url).match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([A-Za-z0-9_-]{6,})/);
    if (m) id = m[1];
    if (id) return '<div class="video"><iframe src="https://www.youtube.com/embed/' + esc(id) + '?rel=0" allowfullscreen loading="lazy" title="فيديو الدرس"></iframe></div>';
    return '<div class="video empty"><div class="ph"><div>رابط الفيديو: <a href="' + esc(url) + '" target="_blank" rel="noopener" style="color:#9ee"><bdi dir="ltr">' + esc(url) + '</bdi></a></div></div></div>';
  }

  async function viewLesson(id) {
    var d = await api('lesson', { token: S.token, id: id });
    var l = d.lesson, q = d.quiz;
    app(shell('home', '' +
      '<div class="crumb"><a href="#/home">الرئيسية</a> <span>›</span> <a href="#/s/' + encodeURIComponent(l.subjectId) + '">' + fmt(l.subjectName) + '</a> <span>›</span> <span>' + fmt(l.title) + '</span></div>' +
      '<div class="pagehead"><div><h1>' + fmt(l.title) + '</h1>' +
        '<p class="sub">' + fmt(l.subjectName) + (l.bookPages ? ' · الكتاب ' + esc(l.bookPages) : '') + '</p></div>' +
        (l.done ? '<span class="chip ok">تم إنهاء الدرس ✓</span>' : '') +
      '</div>' +
      '<a class="btn ghost" style="margin-bottom:14px;display:inline-flex;gap:8px" href="' + FULL_VIDEO + '" target="_blank" rel="noopener">▶ شاهد الشرح الكامل للمنهج (2:09:29)</a>' +
      (l.videoUrl || !window.StudyLocal ? videoBlock(l.videoUrl) : '') +
      (l.summary ? '<div class="card" style="margin-bottom:16px"><h3>ملخص الدرس</h3><p class="summary">' + esc(l.summary) + '</p></div>' : '') +
      (l.bodyHtml ? '<div class="card" style="margin-bottom:16px">' + l.bodyHtml + '</div>' : '') +
      (l.bookPages ? '<div style="margin-bottom:16px"><span class="bookpages">' + ico('book', 15) + ' صفحات الكتاب: ' + esc(l.bookPages) + '</span></div>' : '') +
      '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">' +
        '<div class="card">' +
          '<h3>اختبار الدرس</h3>' +
          '<p class="sub">' + (q.questionCount ? arQuestions(q.questionCount) + ' · تصحيح فوري وشرح لكل سؤال' : 'لم تُضف أسئلة لهذا الدرس بعد') + '</p>' +
          (q.bestPercent !== null ? '<div style="margin-top:10px"><span class="chip ' + (q.bestPercent >= me_pass() ? 'ok' : 'warn') + '">أفضل نتيجة ' + num(q.bestPercent) + '%</span></div>' : '') +
          '<div style="margin-top:14px">' +
            (q.questionCount ? '<button class="btn" data-act="start" data-quiz="' + esc(q.quizId) + '">' + (q.attempts ? 'أعد الاختبار' : 'ابدأ الاختبار') + '</button>' : '') +
          '</div>' +
        '</div>' +
        '<div class="card">' +
          '<h3>إنهاء الدرس</h3>' +
          '<p class="sub">' + (l.done ? 'سُجّل إنهاء هذا الدرس.' : 'علّم الدرس كمكتمل بعد مشاهدة الفيديو والقراءة.') + '</p>' +
          '<div style="margin-top:14px">' +
            (l.done
              ? '<a class="btn ghost" href="#/s/' + encodeURIComponent(l.subjectId) + '">رجوع إلى المادة</a>'
              : '<button class="btn teal" data-act="complete" data-lesson="' + esc(l.id) + '">علّم كمكتمل (+' + num((S.platform && S.platform.points && S.platform.points.lesson) || 10) + ')</button>') +
          '</div>' +
        '</div>' +
      '</div>'
    ));
  }

  /* ---------------- الاختبار ---------------- */
  async function startQuiz(quizId) {
    try {
      var d = await api('startQuiz', { token: S.token, quizId: quizId });
      S.quiz = { attemptId: d.attemptId, quizId: d.quizId, kind: d.kind, passPercent: d.passPercent, questions: d.questions, answers: {}, i: 0 };
      renderQuiz();
    } catch (e) { toast(e.message, true); }
  }

  function renderQuiz() {
    var q = S.quiz;
    var total = q.questions.length;
    var cur = q.questions[q.i];
    var answered = Object.keys(q.answers).length;
    var dots = q.questions.map(function (_, i) {
      return '<i class="' + (i === q.i ? 'on' : (q.answers[i] !== undefined ? 'ok' : '')) + '"></i>';
    }).join('');
    var opts = cur.choices.map(function (c, ci) {
      return '<div class="opt ' + (q.answers[q.i] === ci ? 'sel' : '') + '" data-act="opt" data-c="' + ci + '">' +
        '<span class="k">' + 'أبجد'[ci] + '</span><span class="txt">' + fmt(c) + '</span></div>';
    }).join('');
    var isLast = q.i === total - 1;
    app(shell('home', '' +
      '<div class="crumb"><a href="#/home">الرئيسية</a> <span>›</span> <span>' + quizName(q.kind) + '</span></div>' +
      '<div class="pagehead"><div><h1>' + quizName(q.kind) + '</h1>' +
        '<p class="sub">سؤال ' + num(q.i + 1) + ' من ' + num(total) + ' · النجاح من ' + num(q.passPercent) + '%</p></div>' +
        '<div class="dots">' + dots + '</div></div>' +
      '<div class="card">' +
        '<div class="q">' + fmt(cur.text) + '</div>' + opts +
        '<div class="row" style="margin-top:18px">' +
          (q.i > 0 ? '<button class="btn ghost" data-act="prev">السابق</button>' : '') +
          '<div class="spacer"></div>' +
          (!isLast
            ? '<button class="btn" data-act="next"' + (q.answers[q.i] === undefined ? ' disabled' : '') + '>التالي</button>'
            : '<button class="btn teal" data-act="submit-quiz"' + (answered === 0 ? ' disabled' : '') + '>تسليم (' + num(answered) + '/' + num(total) + ')</button>') +
        '</div>' +
      '</div>'
    ));
  }

  async function submitQuiz() {
    var q = S.quiz;
    var answers = Object.keys(q.answers).map(function (i) {
      return q.questions[i].id + ':' + q.answers[i];
    }).join(',');
    try {
      var r = await api('submitQuiz', { token: S.token, attemptId: q.attemptId, answers: answers });
      S.result = r;
      if (S.student) S.student.points = r.totalPoints;
      go('#/result');
    } catch (e) { toast(e.message, true); }
  }

  function viewResult() {
    var r = S.result;
    if (!r) {
      app(shell('home', '<div class="card empty">لا توجد نتيجة معروضة. <a href="#/home" style="color:var(--brand)">الرئيسية</a></div>'));
      return;
    }
    var color = r.passed ? 'var(--ok)' : 'var(--bad)';
    var qas = r.results.map(function (x, i) {
      var chosenTxt = x.chosen === null ? 'لم تُجب' : fmt(x.choices[x.chosen] || '—');
      var correctTxt = x.correctIndex === null ? '—' : fmt(x.choices[x.correctIndex] || '—');
      return '<div class="qa">' +
        '<div class="h"><span class="m ' + (x.isCorrect ? 'ok' : 'bad') + '">' + (x.isCorrect ? '✓' : '✕') + '</span>' +
        '<span>' + num(i + 1) + '. ' + fmt(x.text) + '</span></div>' +
        '<div class="sub" style="margin-bottom:6px">إجابتك: <b>' + chosenTxt + '</b>' + (!x.isCorrect ? ' · الصحيحة: <b style="color:var(--ok)">' + correctTxt + '</b>' : '') + '</div>' +
        (x.explanation ? '<div class="ex">' + fmt(x.explanation) + '</div>' : '') +
        '</div>';
    }).join('');
    app(shell('home', '' +
      '<div class="pagehead"><div><h1>نتيجة ' + quizName(r.kind) + '</h1>' +
        '<p class="sub">' + (r.passed ? 'ناجح ✓' : 'لم تصل لنسبة النجاح (' + num(r.passPercent) + '%)') + '</p></div></div>' +
      '<div class="card" style="margin-bottom:16px">' +
        '<div class="score">' +
          '<div class="ring" style="--p:' + r.percent + ';--c:' + color + '"><div>' + num(r.percent) + '%<small>' + num(r.score) + '/' + num(r.total) + '</small></div></div>' +
          '<div style="flex:1;min-width:180px">' +
            '<div class="row" style="margin-bottom:10px">' +
              (r.pointsAwarded ? '<span class="chip ok">+' + num(r.pointsAwarded) + ' نقطة</span>' : '<span class="chip gray">لا نقاط جديدة</span>') +
              '<span class="chip gray">رصيدك ' + num(r.totalPoints) + '</span>' +
            '</div>' +
            '<p class="sub">كل سؤال أدناه مع الإجابة الصحيحة والشرح.</p>' +
          '</div>' +
        '</div>' +
      '</div>' +
      qas +
      '<div class="row no-print" style="margin-top:18px">' +
        '<a class="btn ghost" href="#/home">الرئيسية</a>' +
        (r.kind === 'final'
          ? '<button class="btn" data-act="cert" data-subject="' + esc(r.quizId.split(':')[1]) + '">' + ico('cap', 16) + ' استخرج شهادتي</button>'
          : '<button class="btn" data-act="start" data-quiz="' + esc(r.quizId) + '">إعادة الاختبار</button>') +
      '</div>'
    ));
  }

  /* ---------------- الشهادة ---------------- */
  async function viewCert(subjectId) {
    try {
      var c = await api('certificate', { token: S.token, subjectId: subjectId });
      S.cert = c;
      renderCert();
    } catch (e) { toast(e.message, true); }
  }

  function renderCert() {
    var c = S.cert;
    app(shell('home', '' +
      '<div class="crumb no-print"><a href="#/home">الرئيسية</a> <span>›</span> <span>الشهادة</span></div>' +
      '<div class="pagehead no-print"><div><h1>شهادة إتمام</h1><p class="sub">رقم التحقق: ' + esc(c.serial) + '</p></div>' +
        '<button class="btn" data-act="print">' + ico('print', 16) + ' اطبع / احفظ PDF</button></div>' +
      '<div class="cert">' +
        '<div class="seal">' + ico('cap', 30) + '</div>' +
        '<h2>' + esc(c.school || 'منصة مذاكرة') + '</h2>' +
        '<div class="sub">شهادة إتمام مادة</div>' +
        '<div class="who">' + fmt(c.studentName) + '</div>' +
        '<div class="for">أتمّ دروس المادة ونجح في الامتحان الشامل في</div>' +
        '<div class="subj">' + fmt(c.subjectName) + '</div>' +
        '<div class="grid3">' +
          '<div>النتيجة<b>' + num(c.percent) + '%</b></div>' +
          '<div>تاريخ الإصدار<b>' + fmtDate(c.issuedAt) + '</b></div>' +
          '<div>الرقم التسلسلي<b style="font-family:monospace;font-size:13px">' + esc(c.serial) + '</b></div>' +
        '</div>' +
        '<div class="serial">للتحقق: ' + esc(location.origin + location.pathname) + '#/verify/' + esc(c.serial) + '</div>' +
      '</div>' +
      '<p class="sub no-print" style="margin-top:14px">أي شخص يستطيع التحقق من الشهادة بكتابة رقمها في صفحة التحقق.</p>'
    ));
  }

  async function viewVerify(serial) {
    var body = '';
    if (serial) {
      try {
        var v = await api('verify', { serial: serial });
        if (v.found) {
          body = '<div class="card" style="border-color:#bfeeda">' +
            '<div class="row"><span class="chip ok">شهادة صحيحة ✓</span></div>' +
            '<h2 style="margin-top:14px">' + fmt(v.studentName) + '</h2>' +
            '<p class="sub">' + fmt(v.subjectName) + ' · ' + num(v.percent) + '% · صدرت ' + fmtDate(v.issuedAt) + '</p>' +
            '<div class="serial" style="margin-top:12px">' + esc(v.serial) + '</div>' +
            '<p class="sub" style="margin-top:10px">' + esc(v.school || '') + '</p></div>';
        } else {
          body = '<div class="card" style="border-color:#f7c6d2"><span class="chip bad">لا توجد شهادة بهذا الرقم</span>' +
            '<p class="sub" style="margin-top:12px">راجع الرقم: ' + esc(v.serial) + '</p></div>';
        }
      } catch (e) {
        body = '<div class="card"><span class="chip bad">تعذّر التحقق</span><p class="sub" style="margin-top:10px">' + esc(e.message) + '</p></div>';
      }
    }
    var inner = '' +
      '<div class="pagehead"><div><h1>تحقق من شهادة</h1><p class="sub">اكتب الرقم التسلسلي المطبوع على الشهادة.</p></div></div>' +
      '<div class="card" style="margin-bottom:16px"><form data-form="verify" class="row">' +
        '<div style="flex:1;min-width:200px"><input id="serialInput" dir="ltr" placeholder="WE-2026-0001" value="' + esc(serial || '') + '"></div>' +
        '<button class="btn" type="submit">تحقق</button>' +
      '</form></div>' + body;
    app(S.token ? shell('verify', inner) : '<div class="auth"><div class="box">' + inner + '<p class="sub" style="text-align:center;margin-top:12px"><a href="#/home">الرئيسية</a></p></div></div>');
  }

  /* ---------------- لوحة الترتيب ---------------- */
  async function viewBoard() {
    var d = await api('leaderboard', { token: S.token });
    var rows = d.top.map(function (r) {
      return '<tr class="' + (r.me ? 'me-row' : '') + '">' +
        '<td><div class="rank ' + (r.rank <= 3 ? 'g' + r.rank : '') + '">' + num(r.rank) + '</div></td>' +
        '<td><b>' + esc(r.name) + '</b>' + (r.me ? ' <span class="chip">أنت</span>' : '') + '</td>' +
        '<td>' + num(r.lessons) + '</td>' +
        '<td>' + num(r.certificates) + '</td>' +
        '<td><b>' + num(r.points) + '</b></td></tr>';
    }).join('');
    app(shell('board', '' +
      '<div class="pagehead"><div><h1>لوحة الترتيب</h1><p class="sub">ترتيبك: ' + (d.myRank ? num(d.myRank) + ' من ' + num(d.total) : '—') + '</p></div></div>' +
      '<div class="card" style="padding:6px 6px 0;overflow:auto"><table>' +
        '<thead><tr><th>#</th><th>الطالب</th><th>دروس</th><th>شهادات</th><th>نقاط</th></tr></thead>' +
        '<tbody>' + (rows || '<tr><td colspan="5" class="empty">لا يوجد طلاب بعد</td></tr>') + '</tbody></table></div>'
    ));
  }

  /* ---------------- لوحة المعلم ---------------- */
  function renderTeacherGate(msg) {
    app(shell('teacher', '' +
      '<div class="pagehead"><div><h1>لوحة المعلم</h1><p class="sub">متابعة تقدّم الطلاب ونتائجهم.</p></div></div>' +
      '<div class="card" style="max-width:420px"><form data-form="teacher">' +
        '<div class="field"><label>كود المعلم</label><input id="tCode" type="password" placeholder="••••"></div>' +
        '<button class="btn block" type="submit">دخول</button>' +
        '<div class="err">' + esc(msg || '') + '</div>' +
        '<p class="sub" style="margin-top:8px">الكود محفوظ في ورقة Settings في المفتاح teacher_code.</p>' +
      '</form></div>'
    ));
    var f = document.getElementById('tCode');
    if (f) f.focus();
  }

  async function loadTeacher(code) {
    try {
      var d = await api('teacher', { code: code });
      S.teacher = d; S.teacherCode = code;
      renderTeacher();
    } catch (e) { renderTeacherGate(e.message); }
  }

  function renderTeacher() {
    var d = S.teacher;
    var subs = d.subjects;
    var head = subs.map(function (s) { return '<th>' + fmt(s.short || s.name) + '</th>'; }).join('');
    var rows = d.students.map(function (s) {
      var per = subs.map(function (sb) {
        var p = s.perSubject[sb.id] || { done: 0, total: 0 };
        return '<td>' + num(p.done) + '/' + num(p.total) + '</td>';
      }).join('');
      return '<tr data-act="t-student" data-id="' + esc(s.id) + '" style="cursor:pointer">' +
        '<td><b>' + fmt(s.name) + '</b></td>' + per +
        '<td>' + (s.avgPercent === null ? '—' : num(s.avgPercent) + '%') + '</td>' +
        '<td>' + num(s.attempts) + '</td>' +
        '<td>' + num(s.certificates) + '</td>' +
        '<td><b>' + num(s.points) + '</b></td>' +
        '<td class="sub">' + (s.lastSeen ? fmtDateTime(s.lastSeen) : '—') + '</td></tr>';
    }).join('');
    app(shell('teacher', '' +
      '<div class="pagehead"><div><h1>لوحة المعلم</h1><p class="sub">اضغط على اسم الطالب لعرض محاولاته.</p></div>' +
        '<button class="btn ghost sm" data-act="t-refresh">تحديث</button></div>' +
      '<div class="grid stats">' +
        '<div class="card stat"><span class="k">الطلاب</span><span class="v">' + num(d.stats.students) + '</span></div>' +
        '<div class="card stat"><span class="k">دخلوا اختبارات</span><span class="v">' + num(d.stats.active) + '</span></div>' +
        '<div class="card stat"><span class="k">متوسط النتائج</span><span class="v">' + (d.stats.avgPercent === null ? '—' : num(d.stats.avgPercent) + '%') + '</span></div>' +
        '<div class="card stat"><span class="k">شهادات صادرة</span><span class="v">' + num(d.stats.certificates) + '</span></div>' +
      '</div>' +
      '<div class="card" style="padding:6px 6px 0;overflow:auto"><table>' +
        '<thead><tr><th>الطالب</th>' + head + '<th>متوسط</th><th>محاولات</th><th>شهادات</th><th>نقاط</th><th>آخر دخول</th></tr></thead>' +
        '<tbody>' + (rows || '<tr><td colspan="8" class="empty">لا يوجد طلاب بعد</td></tr>') + '</tbody></table></div>'
    ));
  }

  async function showTeacherStudent(id) {
    try {
      var d = await api('teacherStudent', { code: S.teacherCode, studentId: id });
      var rows = d.attempts.map(function (a) {
        return '<div class="attempt">' +
          '<div class="a-main"><b>' + fmt(a.label || a.quizId) + '</b>' +
            '<span class="sub">' + fmtDateTime(a.submittedAt) + '</span></div>' +
          '<div class="a-side"><b>' + num(a.percent) + '%</b>' +
            (a.passed ? '<span class="chip ok">ناجح</span>' : '<span class="chip bad">راسب</span>') + '</div>' +
        '</div>';
      }).join('');
      var m = document.createElement('div');
      m.className = 'modal';
      m.setAttribute('data-act', 'close-modal');
      m.innerHTML = '<div class="in" data-stop="1">' +
        '<div class="row"><h2 style="margin:0">' + fmt(d.student.name) + '</h2><div class="spacer"></div>' +
        '<button class="btn ghost sm" data-act="close-modal">إغلاق</button></div>' +
        '<p class="sub">' + num(d.student.points) + ' نقطة · ' + num(d.attempts.length) + ' محاولة</p>' +
        '<div style="margin-top:12px">' + (rows || '<div class="empty">لا محاولات</div>') + '</div></div>';
      m.addEventListener('click', function (ev) {
        if (ev.target === m || ev.target.closest('[data-act="close-modal"]')) m.remove();
      });
      document.body.appendChild(m);
    } catch (e) { toast(e.message, true); }
  }

  /* ---------------- الراوتر ---------------- */
  function parts() {
    return location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  }

  async function route() {
    var p = parts();
    var view = p[0] || 'home';
    S.api = apiUrl();
    S.token = readLS(TOKEN_KEY);

    if (view === 'connect') { renderConnect(); return; }
    if (!S.api && !window.StudyLocal) { renderConnect(); return; }
    if (!S.token && view !== 'verify' && view !== 'teacher') { renderWelcome(); return; }

    try {
      if (view === 'home') return await viewHome();
      if (view === 's') return await viewSubject(p[1]);
      if (view === 'l') return await viewLesson(p[1]);
      if (view === 'result') return viewResult();
      if (view === 'board') return await viewBoard();
      if (view === 'cert') return await viewCert(p[1]);
      if (view === 'verify') return await viewVerify(p[1]);
      if (view === 'teacher') {
        if (!S.teacher) return renderTeacherGate();
        return renderTeacher();
      }
      go('#/home');
    } catch (e) {
      if (/الجلسة/.test(e.message) || /سجّل الدخول/.test(e.message)) {
        dropLS(TOKEN_KEY); S.token = '';
        renderWelcome();
        toast(e.message, true);
        return;
      }
      app(shell('home', '<div class="card empty">' + esc(e.message) + '<br><a href="#/home" style="color:var(--brand)">رجوع</a></div>'));
    }
  }

  /* ---------------- الأحداث ---------------- */
  document.addEventListener('submit', function (ev) {
    var f = ev.target.closest('[data-form]');
    if (!f) return;
    ev.preventDefault();
    var kind = f.getAttribute('data-form');
    if (kind === 'auth') doAuth(f);
    if (kind === 'verify') {
      var s = (document.getElementById('serialInput').value || '').trim();
      if (s) go('#/verify/' + encodeURIComponent(s));
    }
    if (kind === 'teacher') {
      var c = (document.getElementById('tCode').value || '').trim();
      if (c) loadTeacher(c);
    }
  });

  document.addEventListener('click', function (ev) {
    var a = ev.target.closest('[data-act]');
    if (!a) return;
    var act = a.getAttribute('data-act');
    if (act === 'opt' && S.quiz) {
      S.quiz.answers[S.quiz.i] = Number(a.getAttribute('data-c'));
      renderQuiz(); return;
    }
    if (act === 'next' && S.quiz) { if (S.quiz.i < S.quiz.questions.length - 1) { S.quiz.i++; renderQuiz(); } return; }
    if (act === 'prev' && S.quiz) { if (S.quiz.i > 0) { S.quiz.i--; renderQuiz(); } return; }
    if (act === 'submit-quiz') { submitQuiz(); return; }
    if (act === 'start') { startQuiz(a.getAttribute('data-quiz')); return; }
    if (act === 'complete') { completeLesson(a.getAttribute('data-lesson')); return; }
    if (act === 'cert') { viewCert(a.getAttribute('data-subject')); return; }
    if (act === 'print') { window.print(); return; }
    if (act === 'save-api') { doSaveApi(); return; }
    if (act === 'tab') { renderWelcome(a.getAttribute('data-tab')); return; }
    if (act === 'logout') {
      api('logout', { token: S.token }).catch(function () {});
      dropLS(TOKEN_KEY); S.token = ''; S.me = null; S.student = null; S.teacher = null;
      go('#/home'); renderWelcome(); return;
    }
    if (act === 't-student') { showTeacherStudent(a.getAttribute('data-id')); return; }
    if (act === 't-refresh') { loadTeacher(S.teacherCode); return; }
  });

  async function completeLesson(lessonId) {
    try {
      var r = await api('completeLesson', { token: S.token, lessonId: lessonId });
      if (S.student) S.student.points = r.totalPoints;
      toast(r.pointsAwarded ? 'تم إنهاء الدرس +' + num(r.pointsAwarded) + ' نقطة' : 'الدرس مُعلَّم كمكتمل');
      await viewLesson(lessonId);
    } catch (e) { toast(e.message, true); }
  }

  window.addEventListener('hashchange', route);
  document.addEventListener('DOMContentLoaded', route);
  if (document.readyState !== 'loading') route();
})();
