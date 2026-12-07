/**
 * منصة مذاكرة — Google Sheets + Apps Script
 * ------------------------------------------------------------------
 * الشيت هو قاعدة البيانات، وهذا الملف هو الخادم (واجهة JSON).
 * الواجهة الثابتة على GitHub Pages تتصل به عبر JSONP.
 *
 * التركيب (مرة واحدة):
 *  1) افتح الشيت → Extensions / الإضافات → Apps Script.
 *  2) امسح محتوى Code.gs والصق هذا الملف كاملًا، ثم احفظ.
 *  3) من القائمة العلوية اختر الدالة setupAll ثم Run (مرة واحدة، ووافق على الأذونات).
 *     هذه الخطوة تنشئ الأوراق الثمانية والمحتوى التجريبي.
 *  4) Deploy → New deployment → Web app:
 *        Execute as: Me      /      Who has access: Anyone
 *     ثم انسخ رابط النشر المنتهي بـ /exec.
 *  5) افتح رابط الواجهة على GitHub Pages، والصق رابط /exec في شاشة "ربط المنصة".
 *
 * تنبيه: الإجابات الصحيحة لا تُرسل للمتصفح أبدًا؛ التصحيح يحدث هنا فقط.
 */

var TAB = {
  SETTINGS: 'Settings',
  SUBJECTS: 'Subjects',
  LESSONS: 'Lessons',
  QUESTIONS: 'Questions',
  STUDENTS: 'Students',
  PROGRESS: 'Progress',
  ATTEMPTS: 'Attempts',
  CERTS: 'Certificates'
};

var HEADERS = {
  Settings:     ['key', 'value', 'note'],
  Subjects:     ['id', 'name', 'short', 'icon', 'color', 'description', 'order', 'active'],
  Lessons:      ['id', 'subject_id', 'order', 'title', 'video_url', 'book_pages', 'summary', 'active'],
  Questions:    ['id', 'subject_id', 'lesson_id', 'kind', 'text', 'choice1', 'choice2', 'choice3', 'choice4', 'correct', 'points', 'explanation'],
  Students:     ['id', 'name', 'code_hash', 'salt', 'token', 'token_expires', 'points', 'created_at', 'last_seen'],
  Progress:     ['student_id', 'lesson_id', 'subject_id', 'completed_at'],
  Attempts:     ['id', 'student_id', 'subject_id', 'quiz_id', 'kind', 'question_ids', 'score', 'total', 'percent', 'passed', 'started_at', 'submitted_at', 'points_awarded'],
  Certificates: ['serial', 'student_id', 'subject_id', 'student_name', 'subject_name', 'percent', 'issued_at']
};

var DEFAULT_SETTINGS = [
  ['platform_name', 'منصة مذاكرة WE', 'اسم المنصة كما يظهر في الأعلى'],
  ['school_name', 'مدرسة WE للتكنولوجيا التطبيقية بقنا', 'يظهر في الصفحة الرئيسية والشهادة'],
  ['grade_label', 'الصف الأول الثانوي', 'يظهر في الصفحة الرئيسية'],
  ['pass_percent', '60', 'نسبة النجاح %'],
  ['lesson_points', '10', 'نقاط إتمام الدرس'],
  ['final_pass_points', '50', 'نقاط النجاح في الامتحان الشامل (تُمنح مرة واحدة)'],
  ['certificate_points', '50', 'نقاط الحصول على الشهادة'],
  ['teacher_code', '2026', 'كود دخول لوحة المعلم — غيّره قبل النشر'],
  ['cert_prefix', 'WE', 'بادئة رقم الشهادة'],
  ['token_days', '30', 'مدة صلاحية تسجيل الدخول بالأيام']
];

/* ============================ أدوات الشيت ============================ */

var _cache = {};

function ss_() {
  var s = SpreadsheetApp.getActive();
  if (!s) throw new Error('هذا السكربت غير مربوط بالشيت. افتحه من داخل الشيت: Extensions ← Apps Script');
  return s;
}

function tab_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('الورقة مفقودة: ' + name + ' — شغّل setupAll مرة واحدة');
  return sh;
}

function readRows_(name) {
  if (_cache[name]) return _cache[name];
  var sh = tab_(name);
  var hdr = HEADERS[name];
  var last = sh.getLastRow();
  var rows = [];
  if (last > 1) {
    var vals = sh.getRange(2, 1, last - 1, hdr.length).getValues();
    for (var i = 0; i < vals.length; i++) {
      var r = vals[i], o = { _row: i + 2 };
      var empty = true;
      for (var j = 0; j < hdr.length; j++) {
        o[hdr[j]] = r[j];
        if (r[j] !== '' && r[j] !== null) empty = false;
      }
      if (!empty) rows.push(o);
    }
  }
  _cache[name] = rows;
  return rows;
}

function appendObj_(name, obj) {
  var sh = tab_(name);
  var hdr = HEADERS[name];
  var row = hdr.map(function (h) {
    return obj[h] === undefined || obj[h] === null ? '' : obj[h];
  });
  sh.appendRow(row);
  var o = { _row: sh.getLastRow() };
  hdr.forEach(function (h, i) { o[h] = row[i]; });
  if (_cache[name]) _cache[name].push(o);
  return o;
}

function updateObj_(name, obj) {
  var hdr = HEADERS[name];
  var sh = tab_(name);
  var row = [];
  for (var i = 0; i < hdr.length; i++) {
    var v = obj[hdr[i]];
    row.push(v === undefined || v === null ? '' : v);
  }
  sh.getRange(obj._row, 1, 1, hdr.length).setValues([row]);
  return obj;
}

function settings_() {
  var out = {};
  readRows_(TAB.SETTINGS).forEach(function (r) {
    if (r.key) out[String(r.key).trim()] = r.value;
  });
  var num = ['pass_percent', 'lesson_points', 'final_pass_points', 'certificate_points', 'token_days'];
  num.forEach(function (k) { out[k] = Number(out[k] || 0); });
  return out;
}

function isOn_(v) {
  if (v === true) return true;
  var s = String(v === null || v === undefined ? '' : v).trim().toUpperCase();
  return s === 'TRUE' || s === '1' || s === 'نعم' || s === 'YES';
}

/* ============================ التهيئة ============================ */

function setupAll() {
  var book = ss_();
  Object.keys(TAB).forEach(function (k) {
    var name = TAB[k];
    var sh = book.getSheetByName(name);
    if (!sh) sh = book.insertSheet(name);
    var hdr = HEADERS[name];
    var cur = sh.getLastColumn() ? sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), hdr.length)).getValues()[0] : [];
    var same = hdr.every(function (h, i) { return String(cur[i] || '') === h; });
    if (!same) {
      sh.getRange(1, 1, 1, hdr.length).setValues([hdr]).setFontWeight('bold').setBackground('#efecff');
      sh.setFrozenRows(1);
    }
  });

  if (readRows_(TAB.SETTINGS).length === 0) {
    DEFAULT_SETTINGS.forEach(function (r) { appendObj_(TAB.SETTINGS, { key: r[0], value: r[1], note: r[2] }); });
  }
  if (readRows_(TAB.SUBJECTS).length === 0) seedContent_();

  var first = book.getSheetByName('Sheet1');
  if (first && first.getLastRow() === 0 && book.getSheets().length > 1) book.deleteSheet(first);

  return 'تم تجهيز الشيت: ' + Object.keys(TAB).length + ' أوراق، ومحتوى تجريبي جاهز.';
}

/** يمسح المحتوى التجريبي فقط (الطلاب والنتائج تبقى) ويعيد إنزاله. */
function reseedContent() {
  [TAB.SUBJECTS, TAB.LESSONS, TAB.QUESTIONS].forEach(function (name) {
    var sh = tab_(name);
    if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, HEADERS[name].length).clearContent();
  });
  _cache = {};
  seedContent_();
  return 'تمت إعادة إنزال المحتوى التجريبي.';
}

function seedContent_() {
  var subjects = [
    ['prog', 'أساسيات البرمجة بلغة C++', 'البرمجة', '💻', '#6d5efc', 'المتغيرات والمدخلات والحلقات والمصفوفات، بأمثلة قصيرة تُنفَّذ وتُصحَّح فورًا.', 1, 'TRUE'],
    ['net', 'أساسيات الشبكات', 'الشبكات', '🌐', '#00b8a9', 'عنوان IP وقناع الشبكة والأجهزة والوسط الناقل، وفحص الاتصال خطوة بخطوة.', 2, 'TRUE'],
    ['ai', 'مقدمة في الذكاء الاصطناعي', 'الذكاء', '🤖', '#ff7a45', 'ما هو الذكاء الاصطناعي، وكيف تتحول البيانات إلى نموذج يتوقع.', 3, 'TRUE']
  ];

  var lessons = [
    ['L-P1', 'prog', 1, 'المتغيرات والمدخلات', '', 'ص 12 – 18', 'المتغير مكان في الذاكرة له نوع. في C++ نعلن النوع قبل الاسم، ونقرأ من المستخدم بـ cin.'],
    ['L-P2', 'prog', 2, 'الحلقات التكرارية', '', 'ص 19 – 26', 'الحلقة for تكرر مجموعة أوامر عددًا معلومًا من المرات، وwhile تكرر ما دام الشرط صحيحًا.'],
    ['L-P3', 'prog', 3, 'المصفوفات والدوال', '', 'ص 27 – 34', 'المصفوفة تخزن عدة قيم من نفس النوع بفهرس يبدأ من صفر، والدالة تجمع خطوات قابلة لإعادة الاستخدام.'],
    ['L-N1', 'net', 1, 'عنوان IP وقناع الشبكة', '', 'ص 8 – 15', 'عنوان IP يعرّف الجهاز داخل الشبكة، والقناع يحدد أي جزء من العنوان للشبكة وأي جزء للجهاز.'],
    ['L-N2', 'net', 2, 'الأجهزة والوسط الناقل', '', 'ص 16 – 22', 'السويتش يربط أجهزة الشبكة المحلية، والراوتر يربط شبكتين مختلفتين، والكابل أو الواي فاي هو الوسط الناقل.'],
    ['L-N3', 'net', 3, 'فحص الاتصال ping', '', 'ص 23 – 29', 'أمر ping يرسل حزمًا ويقيس زمن الرد، وفشله يعني قطعًا في الوسط أو خطأ في العنوان أو جدار حماية.'],
    ['L-A1', 'ai', 1, 'ما هو الذكاء الاصطناعي؟', '', 'ص 4 – 9', 'برنامج يتعلم من أمثلة بدل أن يُكتب له كل احتمال، ثم يعمم على أمثلة لم يرها.'],
    ['L-A2', 'ai', 2, 'البيانات والتدريب', '', 'ص 10 – 16', 'جودة البيانات تحدد جودة النموذج: أمثلة كافية ومتنوعة ومصنفة بشكل صحيح.']
  ];

  var q = [
    // ---- برمجة: درس 1
    ['Q-P1-1', 'prog', 'L-P1', 'quiz', 'أي العبارات التالية تُعرّف متغيرًا صحيحًا في C++؟',
      'int x = 5;', 'x = int 5;', 'var x := 5;', 'integer x(5)', 1, 1, 'نبدأ بالنوع int ثم اسم المتغير ثم القيمة.'],
    ['Q-P1-2', 'prog', 'L-P1', 'quiz', 'ما وظيفة cin في C++؟',
      'طباعة نص على الشاشة', 'قراءة قيمة من المستخدم', 'تعريف متغير جديد', 'إيقاف البرنامج', 2, 1, 'cin تأخذ المدخل من لوحة المفاتيح إلى المتغير.'],
    ['Q-P1-3', 'prog', 'L-P1', 'quiz', 'ما ناتج 7/2 عند القسمة الصحيحة بين عددين int؟',
      '3.5', '4', '3', '2', 3, 1, 'القسمة بين عددين صحيحين تحذف الكسر، فالناتج 3.'],
    // ---- برمجة: درس 2
    ['Q-P2-1', 'prog', 'L-P2', 'quiz', 'كم مرة تُنفَّذ الحلقة: for (int i = 0; i < 4; i++)؟',
      '3 مرات', '4 مرات', '5 مرات', 'لا تُنفَّذ', 2, 1, 'القيم 0 و1 و2 و3 أي أربع مرات.'],
    ['Q-P2-2', 'prog', 'L-P2', 'quiz', 'أي حلقة تناسب تكرارًا بعدد غير معلوم مقدمًا؟',
      'for', 'while', 'switch', 'if', 2, 1, 'while تكرر ما دام الشرط صحيحًا دون عدد ثابت.'],
    ['Q-P2-3', 'prog', 'L-P2', 'quiz', 'ما الذي يحدث إذا كان شرط while صحيحًا دائمًا؟',
      'تتوقف الحلقة تلقائيًا', 'تتكرر بلا توقف (حلقة لا نهائية)', 'يُطبع خطأ فقط', 'ينتهي البرنامج بنجاح', 2, 1, 'لا بد أن يتغير شيء داخل الحلقة ليجعل الشرط خاطئًا في النهاية.'],
    // ---- برمجة: درس 3
    ['Q-P3-1', 'prog', 'L-P3', 'quiz', 'ما فهرس أول عنصر في مصفوفة في C++؟',
      '1', '0', 'حسب تعريف المصفوفة', 'لا فهرس لها', 2, 1, 'الفهرسة تبدأ من صفر.'],
    ['Q-P3-2', 'prog', 'L-P3', 'quiz', 'لماذا نستخدم الدوال؟',
      'لتقسيم البرنامج إلى خطوات قابلة لإعادة الاستخدام', 'لتقليل حجم الشيت', 'لإبطاء البرنامج', 'لا فائدة منها', 1, 1, 'الدالة تغلف خطوات وتُستدعى بالاسم أكثر من مرة.'],
    ['Q-P3-3', 'prog', 'L-P3', 'quiz', 'مصفوفة int a[5]; كم عنصرًا تخزن؟',
      '4', '5', '6', 'غير محدد', 2, 1, 'العدد بين القوسين هو عدد العناصر: 5.'],
    // ---- برمجة: الامتحان الشامل
    ['Q-PF-1', 'prog', '', 'final', 'ما نوع المتغير المناسب لتخزين درجة طالب بين 0 و100؟',
      'string', 'int', 'bool', 'لا يهم', 2, 1, 'الدرجة عدد صحيح، وint مناسب.'],
    ['Q-PF-2', 'prog', '', 'final', 'ما ناتج 10%3؟',
      '3', '1', '0', '3.33', 2, 1, 'النسبة المتبقية من 10 على 3 هي 1.'],
    ['Q-PF-3', 'prog', '', 'final', 'أي عبارة تقارن قيمتين للتساوي؟',
      'x = y', 'x == y', 'x => y', 'x != y', 2, 1, 'المقارنة بعلامتين ==، والعلامة الواحدة إسناد.'],
    ['Q-PF-4', 'prog', '', 'final', 'لقراءة اسم من المستخدم في متغير نصي نستخدم:',
      'cin >> name;', 'cout << name;', 'int name;', 'name = 5;', 1, 1, 'cin مع >> تقرأ المدخل، وstring يخزن النص.'],
    ['Q-PF-5', 'prog', '', 'final', 'ما أفضل وصف للخطأ المنطقي (logic error)؟',
      'البرنامج لا يُترجم', 'البرنامج يعمل لكن الناتج غير صحيح', 'البرنامج يتوقف فجأة', 'خطأ في اسم الملف', 2, 1, 'يُترجم ويعمل، لكن النتيجة لا تطابق المطلوب.'],
    // ---- شبكات: درس 1
    ['Q-N1-1', 'net', 'L-N1', 'quiz', 'ما وظيفة قناع الشبكة (Subnet Mask)؟',
      'يزيد سرعة الإنترنت', 'يفصل جزء الشبكة عن جزء الجهاز في عنوان IP', 'يعطي كل جهاز اسمًا', 'يشفّر البيانات', 2, 1, 'القناع يحدد أي بتات للشبكة وأيها للجهاز.'],
    ['Q-N1-2', 'net', 'L-N1', 'quiz', 'عنوان 192.168.1.10 مع قناع 255.255.255.0 — ما عنوان الشبكة؟',
      '192.168.1.10', '192.168.1.0', '192.168.0.0', '255.255.255.0', 2, 1, 'تصفير الجزء الخاص بالجهاز يعطي عنوان الشبكة.'],
    ['Q-N1-3', 'net', 'L-N1', 'quiz', 'أي عنوانين يمكن أن يكونا في نفس الشبكة مع القناع 255.255.255.0؟',
      '192.168.1.5 و 192.168.1.9', '192.168.1.5 و 192.168.2.9', '10.0.0.1 و 10.0.1.1', '172.16.0.1 و 172.17.0.1', 1, 1, 'نفس أول ثلاثة أجزاء تعني نفس الشبكة.'],
    // ---- شبكات: درس 2
    ['Q-N2-1', 'net', 'L-N2', 'quiz', 'ما الفرق الأساسي بين السويتش والراوتر؟',
      'لا فرق بينهما', 'السويتش يربط أجهزة داخل الشبكة، والراوتر يربط شبكات مختلفة', 'الراوتر أسرع دائمًا', 'السويتش يعمل بالواي فاي فقط', 2, 1, 'السويتش محلي، والراوتر يعبر بين الشبكات.'],
    ['Q-N2-2', 'net', 'L-N2', 'quiz', 'أي مما يلي يُعد وسطًا ناقلًا غير سلكي؟',
      'كابل UTP', 'الألياف الضوئية', 'الواي فاي', 'كابل التوصيل المباشر', 3, 1, 'الواي فاي ينقل عبر الهواء بلا كابل.'],
    ['Q-N2-3', 'net', 'L-N2', 'quiz', 'توصيل جهازين مباشرة بكابل يحتاج عادة إلى:',
      'كابل مباشر (Straight-through)', 'كابل معكوس (Crossover)', 'كابل كهرباء', 'محول USB', 2, 1, 'الجهازان من نفس النوع يحتاجان كابلًا معكوسًا في الشبكات القديمة.'],
    // ---- شبكات: درس 3
    ['Q-N3-1', 'net', 'L-N3', 'quiz', 'ماذا يقيس أمر ping؟',
      'سرعة المعالج', 'وصول الحزم وزمن الرد', 'مساحة القرص', 'اسم المستخدم', 2, 1, 'يرسل حزمًا ويقيس زمن عودتها.'],
    ['Q-N3-2', 'net', 'L-N3', 'quiz', 'طلب ping فشل بالكامل. أي احتمال أولى بالفحص؟',
      'الوسط الناقل أو عنوان الجهاز', 'لوحة المفاتيح', 'اسم الملف', 'لغة البرمجة', 1, 1, 'نبدأ من الأقرب: الكابل أو الواي فاي ثم العنوان.'],
    ['Q-N3-3', 'net', 'L-N3', 'quiz', 'زمن رد كبير جدًا مع نجاح ping يعني:',
      'الاتصال مقطوع', 'الاتصال يعمل لكنه بطيء', 'الجهاز مغلق', 'العنوان خطأ', 2, 1, 'النجاح يعني وجود اتصال، والزمن الكبير يعني بطئًا.'],
    // ---- شبكات: الامتحان الشامل
    ['Q-NF-1', 'net', '', 'final', 'كم بتًا في عنوان IPv4؟',
      '16', '32', '64', '128', 2, 1, 'IPv4 من 32 بت موزعة على أربعة أجزاء.'],
    ['Q-NF-2', 'net', '', 'final', 'ما معنى 255.255.255.0 بالقناع؟',
      'شبكة من 256 عنوانًا', 'شبكة من 16 عنوانًا', 'شبكة من 8 عناوين', 'بلا شبكة', 1, 1, 'الجزء الأخير كله للجهاز: 256 عنوانًا.'],
    ['Q-NF-3', 'net', '', 'final', 'أي جهاز يمنع أو يسمح بمرور الحزم بين الشبكات؟',
      'السويتش', 'جدار الحماية/الراوتر', 'الكابل', 'المحور Hub', 2, 1, 'الجدار والراوتر يتحكمان في المرور.'],
    ['Q-NF-4', 'net', '', 'final', 'إذا كان جهازك 192.168.1.20 والقناع 255.255.255.0، أي عنوان ليس في شبكتك؟',
      '192.168.1.2', '192.168.1.200', '192.168.2.5', '192.168.1.99', 3, 1, 'الجزء الثالث 2 يخرج عن الشبكة 1.'],
    ['Q-NF-5', 'net', '', 'final', 'ما الذي يحدث عند إعطاء جهازين نفس عنوان IP؟',
      'لا شيء', 'تعارض عناوين ويختل الاتصال', 'تزيد السرعة', 'يُحذف العنوان تلقائيًا', 2, 1, 'تعارض العناوين يقطع الاتصال عن أحدهما أو كليهما.'],
    // ---- ذكاء اصطناعي: درس 1
    ['Q-A1-1', 'ai', 'L-A1', 'quiz', 'ما الفرق الجوهري بين البرنامج التقليدي والنموذج المتعلم؟',
      'لا فرق', 'التقليدي نكتب له القواعد، والمتعلم يستنتجها من الأمثلة', 'المتعلم أبطأ دائمًا', 'التقليدي يحتاج بيانات أكثر', 2, 1, 'الفرق في مصدر القواعد: نحن أم البيانات.'],
    ['Q-A1-2', 'ai', 'L-A1', 'quiz', 'ما المقصود بالتعميم (generalization)؟',
      'حفظ الأمثلة كما هي', 'الأداء الجيد على أمثلة لم يرها النموذج', 'تكرار التدريب', 'تصغير البيانات', 2, 1, 'قيمة النموذج في تعامله مع الجديد.'],
    ['Q-A1-3', 'ai', 'L-A1', 'quiz', 'أي مما يلي تطبيق للذكاء الاصطناعي؟',
      'آلة حاسبة', 'تصنيف صور الأشعة', 'مفكرة ملاحظات', 'ساعة رقمية', 2, 1, 'التصنيف من بيانات هو تعلّم آلي.'],
    // ---- ذكاء اصطناعي: درس 2
    ['Q-A2-1', 'ai', 'L-A2', 'quiz', 'ما أثر بيانات التدريب غير الدقيقة؟',
      'لا أثر لها', 'نموذج يتوقع نتائج غير دقيقة', 'نموذج أسرع', 'تقليل حجم الملف', 2, 1, 'النموذج يتعلم ما في البيانات، بما فيها الخطأ.'],
    ['Q-A2-2', 'ai', 'L-A2', 'quiz', 'لماذا نقسم البيانات إلى تدريب واختبار؟',
      'لتوفير المساحة', 'لقياس أداء النموذج على ما لم يتدرب عليه', 'لتسريع الحفظ', 'لأن الشيت يحتاج ذلك', 2, 1, 'الاختبار يقيس التعميم بصدق.'],
    ['Q-A2-3', 'ai', 'L-A2', 'quiz', 'ما المقصود بالتسمية (label) في بيانات مصنفة؟',
      'اسم الملف', 'الإجابة الصحيحة المرتبطة بالمثال', 'عدد الصفوف', 'لون الخلية', 2, 1, 'التسمية هي الجواب الذي نعلمه للنموذج.'],
    // ---- ذكاء اصطناعي: الامتحان الشامل
    ['Q-AF-1', 'ai', '', 'final', 'أي وصف يصف التعلّم الآلي بدقة؟',
      'برنامج يتبع قواعد ثابتة', 'برنامج يحسّن أداءه من البيانات', 'برنامج يعمل بلا مدخلات', 'برنامج يطبع النتائج فقط', 2, 1, 'التحسن من البيانات هو جوهر التعلّم الآلي.'],
    ['Q-AF-2', 'ai', '', 'final', 'ما المقصود بالإفراط في التدريب (overfitting)؟',
      'حفظ أمثلة التدريب وضعف الأداء على الجديد', 'عدم التدريب كفاية', 'زيادة البيانات', 'خطأ في الشيت', 1, 1, 'يحفظ التفاصيل فيفشل مع الجديد.'],
    ['Q-AF-3', 'ai', '', 'final', 'ما الشرط الأساسي لقياس أداء النموذج؟',
      'استخدام نفس بيانات التدريب', 'استخدام بيانات لم يتدرب عليها', 'إيقاف الشيت', 'تكرار التدريب مرتين', 2, 1, 'القياس على غير المتدرب عليه فقط.'],
    ['Q-AF-4', 'ai', '', 'final', 'أي سؤال لا يجيب عنه الذكاء الاصطناعي حاليًا؟',
      'تصنيف صورة', 'ترجمة نص', 'ضمان صحة قرار دون مراجعة بشرية', 'التنبؤ برقم', 3, 1, 'المراجعة البشرية تبقى ضرورية في القرارات المهمة.']
  ];

  subjects.forEach(function (r) {
    appendObj_(TAB.SUBJECTS, { id: r[0], name: r[1], short: r[2], icon: r[3], color: r[4], description: r[5], order: r[6], active: r[7] });
  });
  lessons.forEach(function (r) {
    appendObj_(TAB.LESSONS, { id: r[0], subject_id: r[1], order: r[2], title: r[3], video_url: r[4], book_pages: r[5], summary: r[6], active: 'TRUE' });
  });
  q.forEach(function (r) {
    appendObj_(TAB.QUESTIONS, {
      id: r[0], subject_id: r[1], lesson_id: r[2], kind: r[3], text: r[4],
      choice1: r[5], choice2: r[6], choice3: r[7], choice4: r[8],
      correct: r[9], points: r[10], explanation: r[11]
    });
  });
}

/* ============================ نقطة الدخول ============================ */

function doGet(e) {
  return respond_(e, 'get');
}

function doPost(e) {
  return respond_(e, 'post');
}

function respond_(e, method) {
  var p = (e && e.parameter) ? e.parameter : {};
  var body = {};
  if (method === 'post' && e && e.postData && e.postData.contents) {
    try { body = JSON.parse(e.postData.contents) || {}; } catch (err) { body = {}; }
  }
  var params = {};
  Object.keys(body).forEach(function (k) { params[k] = body[k]; });
  Object.keys(p).forEach(function (k) { params[k] = p[k]; });

  var callback = String(params.callback || '').replace(/[^A-Za-z0-9_$.]/g, '');
  var out;
  try {
    _cache = {};
    var data = dispatch_(params);
    out = { ok: true, data: data };
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  var text = JSON.stringify(out);
  if (callback) {
    return ContentService.createTextOutput(callback + '(' + text + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
}

function dispatch_(p) {
  var action = String(p.action || '').trim();
  switch (action) {
    case 'ping':            return ping_();
    case 'bootstrap':       return bootstrap_();
    case 'register':        return register_(p);
    case 'login':           return login_(p);
    case 'logout':          return logout_(p);
    case 'me':              return me_(p);
    case 'subject':         return subject_(p);
    case 'lesson':          return lesson_(p);
    case 'startQuiz':       return startQuiz_(p);
    case 'submitQuiz':      return submitQuiz_(p);
    case 'completeLesson':  return completeLesson_(p);
    case 'leaderboard':     return leaderboard_(p);
    case 'certificate':     return certificate_(p);
    case 'verify':          return verify_(p);
    case 'teacher':         return teacher_(p);
    case 'teacherStudent':  return teacherStudent_(p);
    case 'myResults':       return myResults_(p);
    default: throw new Error('إجراء غير معروف: ' + action);
  }
}

/* ============================ أدوات مساعدة ============================ */

function hash_(salt, code) {
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + code, Utilities.Charset.UTF_8);
  return raw.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function newToken_() {
  return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
}

function nowIso_() { return new Date().toISOString(); }

function isoInDays_(days) {
  return new Date(Date.now() + Number(days || 30) * 86400000).toISOString();
}

function pad_(n, w) {
  var s = String(n);
  while (s.length < w) s = '0' + s;
  return s;
}

function norm_(s) { return String(s === null || s === undefined ? '' : s).trim(); }

function auth_(p) {
  var token = norm_(p.token);
  if (!token) throw new Error('سجّل الدخول أولًا');
  var st = null;
  readRows_(TAB.STUDENTS).forEach(function (r) {
    if (String(r.token) === token) st = r;
  });
  if (!st) throw new Error('الجلسة غير صالحة. سجّل الدخول من جديد.');
  var exp = st.token_expires ? new Date(st.token_expires).getTime() : 0;
  if (exp && exp < Date.now()) throw new Error('انتهت الجلسة. سجّل الدخول من جديد.');
  return st;
}

function teacherGate_(p) {
  var s = settings_();
  var code = norm_(p.code);
  if (!code) throw new Error('أدخل كود المعلم');
  if (code !== String(s.teacher_code)) throw new Error('كود المعلم غير صحيح');
  return true;
}

function activeRows_(tab, filter) {
  return readRows_(tab).filter(function (r) {
    if (!isOn_(r.active)) return false;
    return filter ? filter(r) : true;
  });
}

function lessonsOf_(subjectId) {
  return activeRows_(TAB.LESSONS, function (r) { return String(r.subject_id) === String(subjectId); })
    .sort(function (a, b) { return Number(a.order || 0) - Number(b.order || 0); });
}

function questionsOf_(kind, key) {
  return readRows_(TAB.QUESTIONS).filter(function (q) {
    if (String(q.kind) !== kind) return false;
    if (kind === 'quiz') return String(q.lesson_id) === String(key);
    return String(q.subject_id) === String(key);
  });
}

function choicesOf_(q) {
  var raw = [q.choice1, q.choice2, q.choice3, q.choice4];
  var list = [], map = {};
  for (var i = 0; i < raw.length; i++) {
    var v = norm_(raw[i]);
    if (v !== '') { map[i + 1] = list.length; list.push(v); }
  }
  return { list: list, map: map };
}

function pubQuestion_(q, n) {
  var c = choicesOf_(q);
  return { n: n, id: String(q.id), text: norm_(q.text), choices: c.list, points: Number(q.points || 1) };
}

function progressMap_(studentId) {
  var out = {};
  readRows_(TAB.PROGRESS).forEach(function (r) {
    if (String(r.student_id) === String(studentId)) out[String(r.lesson_id)] = norm_(r.completed_at);
  });
  return out;
}

function attemptsOf_(studentId) {
  return readRows_(TAB.ATTEMPTS).filter(function (r) { return String(r.student_id) === String(studentId); });
}

function bestFor_(attempts, quizId) {
  var best = null;
  attempts.forEach(function (a) {
    if (String(a.quiz_id) !== String(quizId)) return;
    if (!norm_(a.submitted_at)) return;
    var p = Number(a.percent || 0);
    if (best === null || p > best.percent) best = { percent: p, passed: isOn_(a.passed), total: Number(a.total || 0), score: Number(a.score || 0) };
  });
  return best;
}

function subjectState_(st, subj) {
  var lessons = lessonsOf_(subj.id);
  var prog = progressMap_(st.id);
  var attempts = attemptsOf_(st.id);
  var done = 0;
  var list = lessons.map(function (l) {
    var isDone = !!prog[String(l.id)];
    if (isDone) done++;
    return {
      id: String(l.id),
      order: Number(l.order || 0),
      title: norm_(l.title),
      done: isDone,
      hasVideo: norm_(l.video_url) !== '',
      bookPages: norm_(l.book_pages),
      questionCount: questionsOf_('quiz', l.id).length
    };
  });
  var finalQ = questionsOf_('final', subj.id).length;
  var best = bestFor_(attempts, 'F:' + subj.id);
  var cert = null;
  readRows_(TAB.CERTS).forEach(function (c) {
    if (String(c.student_id) === String(st.id) && String(c.subject_id) === String(subj.id)) cert = c;
  });
  var allDone = lessons.length > 0 && done === lessons.length;
  return {
    subject: {
      id: String(subj.id),
      name: norm_(subj.name),
      short: norm_(subj.short) || norm_(subj.name),
      icon: norm_(subj.icon),
      color: norm_(subj.color) || '#6d5efc',
      description: norm_(subj.description)
    },
    lessons: list,
    lessonCount: lessons.length,
    doneCount: done,
    percent: lessons.length ? Math.round(done / lessons.length * 100) : 0,
    final: {
      questionCount: finalQ,
      bestPercent: best ? best.percent : null,
      passed: best ? best.passed : false,
      unlocked: allDone
    },
    certificate: cert ? { serial: String(cert.serial), issuedAt: norm_(cert.issued_at), percent: Number(cert.percent || 0) } : null,
    canCertify: allDone && !!(best && best.passed)
  };
}

function addPoints_(st, n) {
  var add = Number(n || 0);
  if (!add) return 0;
  st.points = Number(st.points || 0) + add;
  updateObj_(TAB.STUDENTS, st);
  return add;
}

function studentPub_(st) {
  return { id: String(st.id), name: norm_(st.name), points: Number(st.points || 0) };
}

/* ============================ الإجراءات ============================ */

function ping_() {
  var s = settings_();
  return { serverTime: nowIso_(), platform: s.platform_name, version: '1.0' };
}

function bootstrap_() {
  var s = settings_();
  var subs = activeRows_(TAB.SUBJECTS).sort(function (a, b) { return Number(a.order || 0) - Number(b.order || 0); });
  return {
    platform: {
      name: s.platform_name || 'منصة مذاكرة',
      school: s.school_name || '',
      grade: s.grade_label || '',
      passPercent: s.pass_percent || 60,
      points: {
        lesson: s.lesson_points || 10,
        final: s.final_pass_points || 50,
        certificate: s.certificate_points || 50
      }
    },
    subjects: subs.map(function (r) {
      var lessons = lessonsOf_(r.id);
      var qs = readRows_(TAB.QUESTIONS).filter(function (q) { return String(q.subject_id) === String(r.id); }).length;
      return {
        id: String(r.id),
        name: norm_(r.name),
        short: norm_(r.short) || norm_(r.name),
        icon: norm_(r.icon),
        color: norm_(r.color) || '#6d5efc',
        description: norm_(r.description),
        lessonCount: lessons.length,
        questionCount: qs
      };
    })
  };
}

function register_(p) {
  var name = norm_(p.name).replace(/\s+/g, ' ');
  var code = norm_(p.code);
  if (name.length < 3) throw new Error('اكتب اسمك كاملًا (٣ أحرف على الأقل)');
  if (code.length < 4) throw new Error('كود الدخول ٤ أحرف أو أرقام على الأقل');
  var exists = readRows_(TAB.STUDENTS).filter(function (r) {
    return norm_(r.name).toLowerCase() === name.toLowerCase();
  }).length;
  if (exists) throw new Error('الاسم مسجل بالفعل. سجّل الدخول بنفس الاسم والكود.');

  var salt = Utilities.getUuid().slice(0, 8);
  var token = newToken_();
  var s = settings_();
  var st = appendObj_(TAB.STUDENTS, {
    id: 'S' + Date.now().toString(36).toUpperCase(),
    name: name,
    code_hash: hash_(salt, code),
    salt: salt,
    token: token,
    token_expires: isoInDays_(s.token_days || 30),
    points: 0,
    created_at: nowIso_(),
    last_seen: nowIso_()
  });
  return { token: token, student: studentPub_(st), platform: bootstrap_().platform };
}

function login_(p) {
  var name = norm_(p.name).replace(/\s+/g, ' ');
  var code = norm_(p.code);
  if (!name || !code) throw new Error('اكتب الاسم والكود');
  var st = null;
  readRows_(TAB.STUDENTS).forEach(function (r) {
    if (norm_(r.name).toLowerCase() === name.toLowerCase()) st = r;
  });
  if (!st) throw new Error('لا يوجد طالب بهذا الاسم. أنشئ حسابًا جديدًا.');
  if (hash_(String(st.salt), code) !== String(st.code_hash)) throw new Error('الكود غير صحيح');
  var s = settings_();
  st.token = newToken_();
  st.token_expires = isoInDays_(s.token_days || 30);
  st.last_seen = nowIso_();
  updateObj_(TAB.STUDENTS, st);
  return { token: st.token, student: studentPub_(st), platform: bootstrap_().platform };
}

function logout_(p) {
  var st = auth_(p);
  st.token = '';
  st.token_expires = '';
  updateObj_(TAB.STUDENTS, st);
  return { ok: true };
}

function me_(p) {
  var st = auth_(p);
  st.last_seen = nowIso_();
  updateObj_(TAB.STUDENTS, st);
  var subs = activeRows_(TAB.SUBJECTS).sort(function (a, b) { return Number(a.order || 0) - Number(b.order || 0); });
  var states = subs.map(function (r) { return subjectState_(st, r); });
  var attempts = attemptsOf_(st.id).filter(function (a) { return norm_(a.submitted_at); });
  var avg = null;
  if (attempts.length) {
    var sum = 0;
    attempts.forEach(function (a) { sum += Number(a.percent || 0); });
    avg = Math.round(sum / attempts.length);
  }
  return {
    student: studentPub_(st),
    platform: bootstrap_().platform,
    subjects: states.map(function (s) {
      return {
        id: s.subject.id, name: s.subject.name, icon: s.subject.icon, color: s.subject.color,
        lessonCount: s.lessonCount, doneCount: s.doneCount, percent: s.percent,
        finalPassed: s.final.passed, finalBest: s.final.bestPercent,
        certificate: s.certificate
      };
    }),
    stats: {
      attempts: attempts.length,
      avgPercent: avg,
      certificates: readRows_(TAB.CERTS).filter(function (c) { return String(c.student_id) === String(st.id); }).length
    }
  };
}

function subject_(p) {
  var st = auth_(p);
  var subj = null;
  readRows_(TAB.SUBJECTS).forEach(function (r) { if (String(r.id) === String(p.id)) subj = r; });
  if (!subj) throw new Error('المادة غير موجودة');
  return subjectState_(st, subj);
}

function lesson_(p) {
  var st = auth_(p);
  var lesson = null;
  readRows_(TAB.LESSONS).forEach(function (r) { if (String(r.id) === String(p.id)) lesson = r; });
  if (!lesson) throw new Error('الدرس غير موجود');
  var prog = progressMap_(st.id);
  var attempts = attemptsOf_(st.id);
  var quizId = 'L:' + lesson.id;
  var best = bestFor_(attempts, quizId);
  var subj = null;
  readRows_(TAB.SUBJECTS).forEach(function (r) { if (String(r.id) === String(lesson.subject_id)) subj = r; });
  return {
    lesson: {
      id: String(lesson.id),
      title: norm_(lesson.title),
      summary: norm_(lesson.summary),
      videoUrl: norm_(lesson.video_url),
      bookPages: norm_(lesson.book_pages),
      done: !!prog[String(lesson.id)],
      subjectId: String(lesson.subject_id),
      subjectName: subj ? norm_(subj.name) : ''
    },
    quiz: { quizId: quizId, questionCount: questionsOf_('quiz', lesson.id).length, bestPercent: best ? best.percent : null, attempts: attempts.filter(function (a) { return String(a.quiz_id) === quizId && norm_(a.submitted_at); }).length }
  };
}

function startQuiz_(p) {
  var st = auth_(p);
  var quizId = norm_(p.quizId);
  var m = quizId.match(/^([LF]):(.+)$/);
  if (!m) throw new Error('معرّف الاختبار غير صحيح');
  var kind = m[1] === 'L' ? 'quiz' : 'final';
  var key = m[2];
  var subjectId = '';

  if (kind === 'quiz') {
    var lesson = null;
    readRows_(TAB.LESSONS).forEach(function (r) { if (String(r.id) === String(key)) lesson = r; });
    if (!lesson) throw new Error('الدرس غير موجود');
    subjectId = String(lesson.subject_id);
  } else {
    var subj = null;
    readRows_(TAB.SUBJECTS).forEach(function (r) { if (String(r.id) === String(key)) subj = r; });
    if (!subj) throw new Error('المادة غير موجودة');
    subjectId = String(subj.id);
    var lessons = lessonsOf_(subjectId);
    var prog = progressMap_(st.id);
    var missing = lessons.filter(function (l) { return !prog[String(l.id)]; }).length;
    if (lessons.length && missing > 0) {
      throw new Error('الامتحان الشامل يُفتح بعد إنهاء كل دروس المادة. بقي ' + missing + ' درسًا.');
    }
  }

  var qs = questionsOf_(kind, key);
  if (!qs.length) throw new Error('لا توجد أسئلة لهذا الاختبار بعد. أضفها في ورقة Questions.');

  var attempt = appendObj_(TAB.ATTEMPTS, {
    id: 'A' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 100),
    student_id: String(st.id),
    subject_id: subjectId,
    quiz_id: quizId,
    kind: kind,
    question_ids: qs.map(function (q) { return String(q.id); }).join(','),
    score: '', total: '', percent: '', passed: '',
    started_at: nowIso_(), submitted_at: '', points_awarded: 0
  });

  var s = settings_();
  return {
    attemptId: String(attempt.id),
    quizId: quizId,
    kind: kind,
    passPercent: s.pass_percent || 60,
    questions: qs.map(function (q, i) { return pubQuestion_(q, i + 1); })
  };
}

function submitQuiz_(p) {
  var st = auth_(p);
  var attemptId = norm_(p.attemptId);
  var attempt = null;
  readRows_(TAB.ATTEMPTS).forEach(function (r) { if (String(r.id) === attemptId) attempt = r; });
  if (!attempt) throw new Error('المحاولة غير موجودة');
  if (String(attempt.student_id) !== String(st.id)) throw new Error('هذه المحاولة ليست لك');
  if (norm_(attempt.submitted_at)) throw new Error('تم تسليم هذه المحاولة بالفعل');

  var chosen = {};
  norm_(p.answers).split(',').forEach(function (pair) {
    if (!pair) return;
    var kv = pair.split(':');
    if (kv.length === 2) chosen[norm_(kv[0])] = Number(kv[1]);
  });

  var ids = norm_(attempt.question_ids).split(',').map(norm_);
  var byId = {};
  readRows_(TAB.QUESTIONS).forEach(function (q) { byId[String(q.id)] = q; });

  var score = 0, total = 0, results = [];
  ids.forEach(function (id) {
    var q = byId[id];
    if (!q) return;
    var c = choicesOf_(q);
    var correctNew = c.map[Number(q.correct)];
    var picked = chosen[id];
    var isCorrect = picked !== undefined && picked !== null && Number(picked) === correctNew;
    var pts = Number(q.points || 1);
    total += pts;
    if (isCorrect) score += pts;
    results.push({
      id: id,
      text: norm_(q.text),
      choices: c.list,
      chosen: (picked === undefined || isNaN(Number(picked))) ? null : Number(picked),
      correctIndex: correctNew === undefined ? null : correctNew,
      isCorrect: isCorrect,
      explanation: norm_(q.explanation)
    });
  });

  var s = settings_();
  var percent = total ? Math.round(score / total * 100) : 0;
  var passPercent = Number(s.pass_percent || 60);
  var passed = percent >= passPercent;

  var priorSubmitted = attemptsOf_(st.id).filter(function (a) {
    return String(a.quiz_id) === String(attempt.quiz_id) && norm_(a.submitted_at);
  }).length;

  var awarded = 0;
  if (attempt.kind === 'quiz' && priorSubmitted === 0) {
    awarded = Math.round(percent / 10);            // 0 إلى 10 نقاط
  } else if (attempt.kind === 'final' && passed) {
    var passedBefore = attemptsOf_(st.id).some(function (a) {
      return String(a.quiz_id) === String(attempt.quiz_id) && norm_(a.submitted_at) && isOn_(a.passed);
    });
    if (!passedBefore) awarded = Number(s.final_pass_points || 50);
  }

  attempt.score = score;
  attempt.total = total;
  attempt.percent = percent;
  attempt.passed = passed ? 'TRUE' : 'FALSE';
  attempt.submitted_at = nowIso_();
  attempt.points_awarded = awarded;
  updateObj_(TAB.ATTEMPTS, attempt);
  if (awarded) addPoints_(st, awarded);

  var best = bestFor_(attemptsOf_(st.id), attempt.quiz_id);
  return {
    attemptId: attemptId,
    quizId: String(attempt.quiz_id),
    kind: String(attempt.kind),
    score: score, total: total, percent: percent,
    passed: passed, passPercent: passPercent,
    pointsAwarded: awarded,
    totalPoints: Number(st.points || 0),
    bestPercent: best ? best.percent : percent,
    results: results
  };
}

function completeLesson_(p) {
  var st = auth_(p);
  var lessonId = norm_(p.lessonId);
  var lesson = null;
  readRows_(TAB.LESSONS).forEach(function (r) { if (String(r.id) === lessonId) lesson = r; });
  if (!lesson) throw new Error('الدرس غير موجود');

  var prog = progressMap_(st.id);
  var s = settings_();
  var awarded = 0;
  if (!prog[lessonId]) {
    appendObj_(TAB.PROGRESS, {
      student_id: String(st.id),
      lesson_id: lessonId,
      subject_id: String(lesson.subject_id),
      completed_at: nowIso_()
    });
    awarded = Number(s.lesson_points || 10);
    addPoints_(st, awarded);
  }

  var subj = null;
  readRows_(TAB.SUBJECTS).forEach(function (r) { if (String(r.id) === String(lesson.subject_id)) subj = r; });
  var state = subjectState_(st, subj);
  return {
    pointsAwarded: awarded,
    totalPoints: Number(st.points || 0),
    doneCount: state.doneCount,
    lessonCount: state.lessonCount,
    percent: state.percent,
    finalUnlocked: state.final.unlocked
  };
}

function leaderboard_(p) {
  var st = null;
  try { st = auth_(p); } catch (err) { st = null; }
  var certs = {};
  readRows_(TAB.CERTS).forEach(function (c) {
    var k = String(c.student_id);
    certs[k] = (certs[k] || 0) + 1;
  });
  var prog = {};
  readRows_(TAB.PROGRESS).forEach(function (r) {
    var k = String(r.student_id);
    prog[k] = (prog[k] || 0) + 1;
  });
  var rows = readRows_(TAB.STUDENTS).map(function (r) {
    return {
      id: String(r.id),
      name: norm_(r.name),
      points: Number(r.points || 0),
      lessons: prog[String(r.id)] || 0,
      certificates: certs[String(r.id)] || 0
    };
  }).sort(function (a, b) {
    if (b.points !== a.points) return b.points - a.points;
    return b.certificates - a.certificates;
  });

  var top = rows.slice(0, 20).map(function (r, i) {
    return { rank: i + 1, name: r.name, points: r.points, lessons: r.lessons, certificates: r.certificates, me: !!(st && String(st.id) === r.id) };
  });
  var myRank = null;
  if (st) {
    rows.forEach(function (r, i) { if (String(r.id) === String(st.id)) myRank = i + 1; });
  }
  return { top: top, myRank: myRank, total: rows.length };
}

function certificate_(p) {
  var st = auth_(p);
  var subj = null;
  readRows_(TAB.SUBJECTS).forEach(function (r) { if (String(r.id) === String(p.subjectId)) subj = r; });
  if (!subj) throw new Error('المادة غير موجودة');

  var existing = null;
  readRows_(TAB.CERTS).forEach(function (c) {
    if (String(c.student_id) === String(st.id) && String(c.subject_id) === String(subj.id)) existing = c;
  });
  if (existing) {
    return {
      serial: String(existing.serial),
      studentName: norm_(existing.student_name),
      subjectName: norm_(existing.subject_name),
      percent: Number(existing.percent || 0),
      issuedAt: norm_(existing.issued_at),
      school: settings_().school_name || '',
      fresh: false
    };
  }

  var state = subjectState_(st, subj);
  if (!state.canCertify) {
    if (!state.final.unlocked) throw new Error('أنهِ كل دروس المادة أولًا (' + state.doneCount + '/' + state.lessonCount + ')');
    throw new Error('لم تُنجح الامتحان الشامل بعد (أفضل نتيجة: ' + (state.final.bestPercent === null ? '—' : state.final.bestPercent + '%') + ')');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    _cache[TAB.CERTS] = null;
    delete _cache[TAB.CERTS];
    var all = readRows_(TAB.CERTS);
    var s = settings_();
    var year = new Date().getFullYear();
    var serial = String(s.cert_prefix || 'WE') + '-' + year + '-' + pad_(all.length + 1, 4);
    var best = bestFor_(attemptsOf_(st.id), 'F:' + subj.id);
    var cert = appendObj_(TAB.CERTS, {
      serial: serial,
      student_id: String(st.id),
      subject_id: String(subj.id),
      student_name: norm_(st.name),
      subject_name: norm_(subj.name),
      percent: best ? best.percent : 0,
      issued_at: nowIso_()
    });
    addPoints_(st, Number(s.certificate_points || 50));
    return {
      serial: String(cert.serial),
      studentName: norm_(cert.student_name),
      subjectName: norm_(cert.subject_name),
      percent: Number(cert.percent || 0),
      issuedAt: norm_(cert.issued_at),
      school: s.school_name || '',
      fresh: true
    };
  } finally {
    lock.releaseLock();
  }
}

function verify_(p) {
  var serial = norm_(p.serial).toUpperCase();
  if (!serial) throw new Error('اكتب رقم الشهادة');
  var found = null;
  readRows_(TAB.CERTS).forEach(function (c) {
    if (norm_(c.serial).toUpperCase() === serial) found = c;
  });
  if (!found) return { found: false, serial: serial };
  return {
    found: true,
    serial: String(found.serial),
    studentName: norm_(found.student_name),
    subjectName: norm_(found.subject_name),
    percent: Number(found.percent || 0),
    issuedAt: norm_(found.issued_at),
    school: settings_().school_name || ''
  };
}

function teacher_(p) {
  teacherGate_(p);
  var prog = {}, certs = {}, att = {};
  readRows_(TAB.PROGRESS).forEach(function (r) {
    var k = String(r.student_id);
    (prog[k] = prog[k] || {})[String(r.subject_id)] = (prog[String(r.subject_id)] || 0) + 1;
  });
  readRows_(TAB.CERTS).forEach(function (c) {
    var k = String(c.student_id);
    certs[k] = (certs[k] || 0) + 1;
  });
  readRows_(TAB.ATTEMPTS).forEach(function (a) {
    if (!norm_(a.submitted_at)) return;
    var k = String(a.student_id);
    var o = att[k] = att[k] || { count: 0, sum: 0 };
    o.count++;
    o.sum += Number(a.percent || 0);
  });
  var subjects = activeRows_(TAB.SUBJECTS).sort(function (a, b) { return Number(a.order || 0) - Number(b.order || 0); });
  var lessonsPer = {};
  subjects.forEach(function (s) { lessonsPer[String(s.id)] = lessonsOf_(s.id).length; });

  var students = readRows_(TAB.STUDENTS).map(function (r) {
    var id = String(r.id);
    var per = {};
    subjects.forEach(function (s) {
      per[String(s.id)] = {
        done: (prog[id] && prog[id][String(s.id)]) || 0,
        total: lessonsPer[String(s.id)] || 0
      };
    });
    return {
      id: id,
      name: norm_(r.name),
      points: Number(r.points || 0),
      attempts: att[id] ? att[id].count : 0,
      avgPercent: att[id] ? Math.round(att[id].sum / att[id].count) : null,
      certificates: certs[id] || 0,
      lastSeen: norm_(r.last_seen),
      perSubject: per
    };
  }).sort(function (a, b) { return b.points - a.points; });

  var withActivity = students.filter(function (s) { return s.attempts > 0; });
  var avg = withActivity.length
    ? Math.round(withActivity.reduce(function (t, s) { return t + s.avgPercent; }, 0) / withActivity.length)
    : null;

  return {
    subjects: subjects.map(function (s) { return { id: String(s.id), name: norm_(s.name), short: norm_(s.short) || norm_(s.name), lessons: lessonsPer[String(s.id)] || 0 }; }),
    students: students,
    stats: {
      students: students.length,
      active: withActivity.length,
      certificates: Object.keys(certs).reduce(function (t, k) { return t + certs[k]; }, 0),
      avgPercent: avg
    }
  };
}

function teacherStudent_(p) {
  teacherGate_(p);
  var st = null;
  readRows_(TAB.STUDENTS).forEach(function (r) { if (String(r.id) === String(p.studentId)) st = r; });
  if (!st) throw new Error('الطالب غير موجود');
  var lessonTitle = {}, subjName = {};
  readRows_(TAB.LESSONS).forEach(function (l) { lessonTitle[String(l.id)] = norm_(l.title); });
  readRows_(TAB.SUBJECTS).forEach(function (r) { subjName[String(r.id)] = norm_(r.name); });
  var attempts = attemptsOf_(st.id).filter(function (a) { return norm_(a.submitted_at); }).map(function (a) {
    var key = String(a.quiz_id).split(':')[1];
    var label = String(a.kind) === 'final' ? ('شامل: ' + (subjName[key] || key)) : (lessonTitle[key] || key);
    return {
      quizId: String(a.quiz_id),
      label: label,
      kind: String(a.kind),
      score: Number(a.score || 0),
      total: Number(a.total || 0),
      percent: Number(a.percent || 0),
      passed: isOn_(a.passed),
      submittedAt: norm_(a.submitted_at)
    };
  }).sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; });
  return { student: studentPub_(st), attempts: attempts, progress: progressMap_(st.id) };
}

function myResults_(p) {
  var st = auth_(p);
  var lessonTitle = {}, subjName = {};
  readRows_(TAB.LESSONS).forEach(function (l) { lessonTitle[String(l.id)] = norm_(l.title); });
  readRows_(TAB.SUBJECTS).forEach(function (r) { subjName[String(r.id)] = norm_(r.name); });
  var attempts = attemptsOf_(st.id).filter(function (a) { return norm_(a.submitted_at); }).map(function (a) {
    var key = String(a.quiz_id).split(':')[1];
    var label = String(a.kind) === 'final' ? ('شامل: ' + (subjName[key] || key)) : (lessonTitle[key] || key);
    return {
      quizId: String(a.quiz_id),
      label: label,
      kind: String(a.kind),
      percent: Number(a.percent || 0),
      passed: isOn_(a.passed),
      submittedAt: norm_(a.submitted_at),
      points: Number(a.points_awarded || 0)
    };
  }).sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; });
  return { attempts: attempts, points: Number(st.points || 0) };
}
