/* محرّك الوضع المحلي: يعمل الموقع كاملًا بدون Apps Script أو شيت جوجل.
   يخزّن التقدم في متصفح الطالب (localStorage)، ويولّد نفس شكل ردود الخادم
   حتى تعمل كل الشاشات كما هي. عند لصق رابط /exec في «ربط المنصة» يتحول
   الموقع تلقائيًا إلى الخادم والشيت. */
(function () {
  'use strict';

  var C = window.STUDY_CONTENT;
  if (!C) return;

  var KEY = 'qureo_state_v1';

  function fresh() {
    return { student: null, done: {}, attempts: [], certs: {}, pending: {}, serial: 0 };
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return fresh();
      var st = JSON.parse(raw);
      if (!st || typeof st !== 'object') return fresh();
      if (!st.done) st.done = {};
      if (!st.attempts) st.attempts = [];
      if (!st.certs) st.certs = {};
      if (!st.pending) st.pending = {};
      if (!st.serial) st.serial = 0;
      return st;
    } catch (e) { return fresh(); }
  }
  var state = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function fail(msg) { throw new Error(msg); }

  /* ---------- المحتوى ---------- */
  function subject(id) {
    for (var i = 0; i < C.subjects.length; i++) if (C.subjects[i].id === id) return C.subjects[i];
    return null;
  }
  function lessonsOf(sid) {
    return C.lessons.filter(function (l) { return l.subject_id === sid && l.active !== false; })
      .sort(function (a, b) { return a.order - b.order; });
  }
  function lesson(id) {
    for (var i = 0; i < C.lessons.length; i++) if (C.lessons[i].id === id) return C.lessons[i];
    return null;
  }
  function quizQuestions(lid) {
    return C.questions.filter(function (q) { return q.lesson_id === lid && q.kind === 'quiz'; });
  }
  function finalQuestions(sid) {
    return C.questions.filter(function (q) { return q.subject_id === sid && q.kind === 'final'; });
  }
  function allQuestions(sid) {
    return C.questions.filter(function (q) { return q.subject_id === sid; });
  }
  function attemptsOf(quizId) {
    return state.attempts.filter(function (a) { return a.quizId === quizId; });
  }
  function bestOf(quizId) {
    var best = null;
    attemptsOf(quizId).forEach(function (a) { if (best === null || a.percent > best) best = a.percent; });
    return best;
  }
  function finalPassed(sid) {
    return attemptsOf('F:' + sid).some(function (a) { return a.passed; });
  }
  function serialFor(sid) { return state.certs[sid] ? state.certs[sid].serial : null; }

  /* ---------- رسم شرح الدرس ---------- */
  function blocksHtml(blocks) {
    if (!blocks || !blocks.length) return '';
    return '<div class="lesson-body">' + blocks.map(function (b) {
      switch (b.t) {
        case 'h': return '<h3 class="lb-h">' + esc(b.x) + '</h3>';
        case 'p': return '<p class="lb-p">' + esc(b.x) + '</p>';
        case 'note': return '<div class="lb-note"><b>خلاصة</b><p>' + esc(b.x) + '</p></div>';
        case 'tip': return '<div class="lb-tip"><b>تذكّر</b><p>' + esc(b.x) + '</p></div>';
        case 'example': return '<div class="lb-ex"><b>مثال</b><p>' + esc(b.x) + '</p></div>';
        case 'list':
          var tag = b.ordered ? 'ol' : 'ul';
          return '<' + tag + ' class="lb-list">' + (b.items || []).map(function (it) {
            return '<li>' + esc(it) + '</li>';
          }).join('') + '</' + tag + '>';
        case 'term':
          return termCard(b);
        case 'terms':
          return '<div class="lb-terms">' + (b.items || []).map(termCard).join('') + '</div>';
        case 'table':
          return '<div class="lb-tablewrap"><table class="lb-table"><thead><tr>' +
            (b.head || []).map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') +
            '</tr></thead><tbody>' +
            (b.rows || []).map(function (r) {
              return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>';
            }).join('') + '</tbody></table></div>';
        default: return '';
      }
    }).join('') + '</div>';
  }
  function termCard(b) {
    return '<div class="lb-term">' +
      '<div class="lb-term-h"><b>' + esc(b.ar || '') + '</b>' +
      (b.en ? '<span class="lb-en" dir="ltr">' + esc(b.en) + '</span>' : '') + '</div>' +
      '<p>' + esc(b.x || '') + '</p></div>';
  }

  /* ---------- بناء كائنات الشاشات ---------- */
  function platformOut() {
    return {
      name: C.platform.name, school: C.platform.school, grade: C.platform.grade,
      passPercent: C.platform.passPercent, points: C.platform.points, mode: 'local'
    };
  }

  function subjectSummary(s) {
    var ls = lessonsOf(s.id);
    var done = ls.filter(function (l) { return !!state.done[l.id]; }).length;
    return {
      id: s.id, name: s.name, short: s.short, icon: s.icon, color: s.color,
      description: s.description, lessonCount: ls.length, doneCount: done,
      percent: ls.length ? Math.round(done * 100 / ls.length) : 0,
      finalPassed: finalPassed(s.id),
      certificate: serialFor(s.id)
    };
  }

  function statsOut() {
    var avg = null;
    if (state.attempts.length) {
      var sum = 0;
      state.attempts.forEach(function (a) { sum += a.percent; });
      avg = Math.round(sum / state.attempts.length);
    }
    return {
      avgPercent: avg,
      attempts: state.attempts.length,
      certificates: Object.keys(state.certs).length,
      lessons: Object.keys(state.done).length
    };
  }

  function requireStudent() {
    if (!state.student) fail('سجّل الدخول أولًا');
    return state.student;
  }

  /* ---------- الأفعال ---------- */
  var handlers = {
    ping: function () { return { ok: true, mode: 'local' }; },

    register: function (p) {
      var name = String(p.name || '').trim();
      if (!name) fail('اكتب الاسم');
      if (!state.student) {
        state.student = { id: 'local-1', name: name, points: 0, createdAt: new Date().toISOString() };
      } else {
        state.student.name = name;
      }
      save();
      return { token: 'local-token', student: state.student, platform: platformOut() };
    },

    login: function (p) {
      var name = String(p.name || '').trim();
      if (!state.student) {
        if (!name) fail('اكتب الاسم');
        state.student = { id: 'local-1', name: name, points: 0, createdAt: new Date().toISOString() };
        save();
      } else if (name && name !== state.student.name) {
        state.student.name = name;
        save();
      }
      return { token: 'local-token', student: state.student, platform: platformOut() };
    },

    logout: function () { return { ok: true }; },

    me: function () {
      var st = requireStudent();
      return {
        student: st, platform: platformOut(), stats: statsOut(),
        subjects: C.subjects.map(subjectSummary),
        curriculum: C.curriculum
      };
    },

    subject: function (p) {
      requireStudent();
      var s = subject(p.id);
      if (!s) fail('المادة غير موجودة');
      var ls = lessonsOf(s.id);
      var done = ls.filter(function (l) { return !!state.done[l.id]; }).length;
      var fq = finalQuestions(s.id);
      var cert = state.certs[s.id] || null;
      return {
        subject: s,
        lessons: ls.map(function (l) {
          return {
            id: l.id, title: l.title, order: l.order, done: !!state.done[l.id],
            questionCount: quizQuestions(l.id).length, bookPages: l.book_pages || '',
            hasVideo: !!l.video_url
          };
        }),
        final: {
          questionCount: fq.length,
          unlocked: done === ls.length && ls.length > 0,
          passed: finalPassed(s.id),
          bestPercent: bestOf('F:' + s.id)
        },
        bank: { questionCount: allQuestions(s.id).length },
        doneCount: done, lessonCount: ls.length,
        percent: ls.length ? Math.round(done * 100 / ls.length) : 0,
        canCertify: done === ls.length && ls.length > 0 && finalPassed(s.id),
        certificate: cert ? { serial: cert.serial, issuedAt: cert.issuedAt, percent: cert.percent } : null
      };
    },

    lesson: function (p) {
      requireStudent();
      var l = lesson(p.id);
      if (!l) fail('الدرس غير موجود');
      var s = subject(l.subject_id);
      var qs = quizQuestions(l.id);
      var out = {
        id: l.id, title: l.title, subjectId: l.subject_id, subjectName: s ? s.name : '',
        bookPages: l.book_pages || '', videoUrl: l.video_url || '',
        summary: l.summary || '', bodyHtml: blocksHtml(l.blocks), done: !!state.done[l.id]
      };
      return {
        lesson: out,
        quiz: {
          quizId: 'L:' + l.id, questionCount: qs.length,
          attempts: attemptsOf('L:' + l.id).length,
          bestPercent: bestOf('L:' + l.id)
        }
      };
    },

    startQuiz: function (p) {
      requireStudent();
      var quizId = String(p.quizId || '');
      var kind = 'quiz', list = [], label = '';
      if (quizId.indexOf('L:') === 0) {
        var lid = quizId.slice(2);
        var l = lesson(lid);
        if (!l) fail('الدرس غير موجود');
        list = quizQuestions(lid);
        label = 'اختبار الدرس: ' + l.title;
      } else if (quizId.indexOf('F:') === 0) {
        var sid = quizId.slice(2);
        var s = subject(sid);
        if (!s) fail('المادة غير موجودة');
        var ls = lessonsOf(sid);
        var done = ls.filter(function (x) { return !!state.done[x.id]; }).length;
        if (done < ls.length) fail('الامتحان يُفتح بعد إنهاء دروس الوحدة');
        list = finalQuestions(sid);
        kind = 'final';
        label = 'امتحان الوحدة الشامل';
      } else if (quizId.indexOf('B:') === 0) {
        var bid = quizId.slice(2);
        list = shuffle(allQuestions(bid)).slice(0, 10);
        kind = 'practice';
        label = 'تدريب سريع (10 أسئلة عشوائية)';
      } else {
        fail('اختبار غير معروف');
      }
      if (!list.length) fail('لا توجد أسئلة في هذا الاختبار بعد');

      list = kind === 'practice' ? list : shuffle(list);
      var attemptId = 'a' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
      state.pending[attemptId] = {
        quizId: quizId, kind: kind, label: label,
        ids: list.map(function (q) { return q.id; })
      };
      save();
      return {
        attemptId: attemptId, quizId: quizId, kind: kind,
        passPercent: C.platform.passPercent,
        questions: list.map(function (q) { return { id: q.id, text: q.text, choices: q.choices }; })
      };
    },

    submitQuiz: function (p) {
      var st = requireStudent();
      var pend = state.pending[p.attemptId];
      if (!pend) fail('انتهت صلاحية المحاولة. ابدأ الاختبار من جديد.');
      var chosen = {};
      String(p.answers || '').split(',').forEach(function (pair) {
        var bits = pair.split(':');
        if (bits.length === 2) chosen[bits[0]] = Number(bits[1]);
      });
      var results = [], score = 0;
      pend.ids.forEach(function (qid) {
        var q = null;
        for (var i = 0; i < C.questions.length; i++) if (C.questions[i].id === qid) { q = C.questions[i]; break; }
        if (!q) return;
        var pick = chosen[q.id];
        var has = pick === 0 || pick === 1 || pick === 2 || pick === 3;
        var ok = has && pick === q.correct;
        if (ok) score++;
        results.push({
          text: q.text, choices: q.choices,
          chosen: has ? pick : null, correctIndex: q.correct,
          isCorrect: ok, explanation: q.explanation || ''
        });
      });
      var total = results.length;
      var percent = total ? Math.round(score * 100 / total) : 0;
      var passed = percent >= C.platform.passPercent;

      var pointsAwarded = 0;
      if (pend.kind === 'quiz' && attemptsOf(pend.quizId).length === 0) {
        pointsAwarded = Math.round(percent * (C.platform.points.quizMax || 10) / 100);
      } else if (pend.kind === 'final' && passed && !finalPassed(pend.quizId.slice(2))) {
        pointsAwarded = C.platform.points.finalPass || 50;
      }
      st.points = (st.points || 0) + pointsAwarded;

      state.attempts.push({
        quizId: pend.quizId, kind: pend.kind, label: pend.label,
        percent: percent, score: score, total: total, passed: passed,
        at: new Date().toISOString()
      });
      delete state.pending[p.attemptId];
      save();

      return {
        quizId: pend.quizId, kind: pend.kind, percent: percent, score: score, total: total,
        passed: passed, passPercent: C.platform.passPercent,
        pointsAwarded: pointsAwarded, totalPoints: st.points, results: results
      };
    },

    completeLesson: function (p) {
      var st = requireStudent();
      var l = lesson(p.lessonId);
      if (!l) fail('الدرس غير موجود');
      var awarded = 0;
      if (!state.done[l.id]) {
        state.done[l.id] = new Date().toISOString();
        awarded = C.platform.points.lesson || 10;
        st.points = (st.points || 0) + awarded;
        save();
      }
      return { pointsAwarded: awarded, totalPoints: st.points };
    },

    certificate: function (p) {
      var st = requireStudent();
      var s = subject(p.subjectId);
      if (!s) fail('المادة غير موجودة');
      var ls = lessonsOf(s.id);
      var done = ls.filter(function (l) { return !!state.done[l.id]; }).length;
      if (done < ls.length) fail('أنهِ كل دروس الوحدة أولًا');
      if (!finalPassed(s.id)) fail('انجح في امتحان الوحدة أولًا');
      if (!state.certs[s.id]) {
        state.serial = (state.serial || 0) + 1;
        var best = bestOf('F:' + s.id) || 0;
        state.certs[s.id] = {
          serial: C.platform.certPrefix + String(state.serial).padStart(4, '0'),
          subjectId: s.id, subjectName: s.name, studentName: st.name,
          percent: best, issuedAt: new Date().toISOString()
        };
        st.points = (st.points || 0) + (C.platform.points.certificate || 50);
        save();
      }
      var c = state.certs[s.id];
      return {
        serial: c.serial, studentName: c.studentName, subjectName: c.subjectName,
        percent: c.percent, issuedAt: c.issuedAt, school: C.platform.school
      };
    },

    verify: function (p) {
      var serial = String(p.serial || '').trim().toUpperCase();
      var keys = Object.keys(state.certs);
      for (var i = 0; i < keys.length; i++) {
        var c = state.certs[keys[i]];
        if (String(c.serial).toUpperCase() === serial) {
          return {
            found: true, serial: c.serial, studentName: c.studentName,
            subjectName: c.subjectName, percent: c.percent,
            issuedAt: c.issuedAt, school: C.platform.school
          };
        }
      }
      return { found: false, serial: serial };
    },

    leaderboard: function () {
      var st = requireStudent();
      return {
        top: [{
          rank: 1, name: st.name, lessons: Object.keys(state.done).length,
          certificates: Object.keys(state.certs).length, points: st.points || 0, me: true
        }],
        myRank: 1, total: 1
      };
    },

    teacher: function (p) {
      if (!String(p.code || '').trim()) fail('اكتب الكود');
      var st = state.student;
      var students = [];
      if (st) {
        var perSubject = {};
        C.subjects.forEach(function (s) {
          var ls = lessonsOf(s.id);
          perSubject[s.id] = {
            done: ls.filter(function (l) { return !!state.done[l.id]; }).length,
            total: ls.length
          };
        });
        students.push({
          id: st.id, name: st.name, perSubject: perSubject,
          avgPercent: statsOut().avgPercent, attempts: state.attempts.length,
          certificates: Object.keys(state.certs).length, points: st.points || 0,
          lastSeen: state.attempts.length ? state.attempts[state.attempts.length - 1].at : null
        });
      }
      return {
        subjects: C.subjects.map(function (s) { return { id: s.id, short: s.short, name: s.name }; }),
        students: students,
        stats: {
          students: students.length, active: state.attempts.length ? 1 : 0,
          avgPercent: statsOut().avgPercent, certificates: Object.keys(state.certs).length
        },
        mode: 'local'
      };
    },

    teacherStudent: function (p) {
      var st = state.student;
      if (!st || st.id !== p.studentId) fail('الطالب غير موجود على هذا الجهاز');
      return {
        student: { id: st.id, name: st.name, points: st.points || 0 },
        attempts: state.attempts.slice().reverse().map(function (a) {
          return {
            quizId: a.quizId, label: a.label, percent: a.percent,
            passed: a.passed, submittedAt: a.at
          };
        })
      };
    }
  };

  window.StudyLocal = {
    isLocal: true,
    reset: function () { state = fresh(); save(); },
    call: function (action, params) {
      return new Promise(function (resolve, reject) {
        var fn = handlers[action];
        if (!fn) { reject(new Error('إجراء غير معروف: ' + action)); return; }
        try { resolve(fn(params || {})); }
        catch (e) { reject(new Error(e.message || 'خطأ')); }
      });
    }
  };
})();
