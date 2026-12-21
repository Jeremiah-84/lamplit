// 오늘의 한 가지 — 내약노트와 같은 이야기·퀴즈(drug-adr data/daily.json)를 날짜에 따라 하루 하나씩 보여 준다.
// 짝수 날은 약 이야기, 홀수 날은 퀴즈. 지난 것도 '이전' 버튼으로 볼 수 있다.
(function () {
  'use strict';
  var root = document.getElementById('today');
  if (!root) return;
  var BASE = root.getAttribute('data-base');
  var PORTAL = root.getAttribute('data-portal');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var DAY = Math.floor((Date.now() + 9 * 3600e3) / 864e5); // 한국 날짜 기준
  var off = 0, D = null;

  function dateOf(d) { var t = new Date(d * 864e5); return (t.getUTCMonth() + 1) + '월 ' + t.getUTCDate() + '일'; }
  function show() {
    var d = DAY + off, quiz = d % 2 === 1;
    var list = quiz ? D.quizzes : D.stories, x = list[Math.floor(d / 2) % list.length];
    var head = '<p class="t-date">' + dateOf(d) + (off === 0 ? ' · 오늘' : '') + ' · ' + (quiz ? '퀴즈' : '약 이야기') + '</p>';
    var body;
    if (quiz) {
      body = '<h2>' + esc(x.q) + '</h2><ol class="t-opts">' + x.o.map(function (o, i) {
        return '<li><button type="button" class="t-opt" data-i="' + i + '">' + esc(o) + '</button></li>';
      }).join('') + '</ol><div class="t-why" hidden aria-live="polite"></div>';
    } else {
      body = '<p class="t-en">' + esc(x.en || '') + '</p><h2>' + esc(x.title) + '</h2><p class="t-lead">' + esc(x.lead) + '</p><p>' + esc(x.body) + '</p>';
    }
    root.innerHTML = '<article class="t-card">' + head + body +
      '<p class="t-more"><a href="' + PORTAL + '?id=' + encodeURIComponent(x.id) + '">' + esc(x.ing) + ' 약 사전에서 보기 →</a></p></article>' +
      '<div class="t-nav"><button type="button" class="btn ghost" id="t-prev">← 어제 것</button>' +
      (off < 0 ? '<button type="button" class="btn ghost" id="t-next">다음 →</button>' : '') + '</div>';
    root.querySelectorAll('.t-opt').forEach(function (b) {
      b.addEventListener('click', function () {
        var i = +b.getAttribute('data-i'), ok = i === x.a;
        root.querySelectorAll('.t-opt').forEach(function (o, j) { o.disabled = true; if (j === x.a) o.classList.add('right'); });
        if (!ok) b.classList.add('wrong');
        var w = root.querySelector('.t-why'); w.hidden = false;
        w.innerHTML = '<b>' + (ok ? '맞았어요!' : '정답은 「' + esc(x.o[x.a]) + '」예요.') + '</b> ' + esc(x.why) + (x.src ? '<small>' + esc(x.src) + '</small>' : '');
      });
    });
    document.getElementById('t-prev').onclick = function () { off--; show(); };
    var n = document.getElementById('t-next'); if (n) n.onclick = function () { off++; show(); };
  }
  fetch(BASE + 'daily.json').then(function (r) { return r.json(); }).then(function (d) { D = d; show(); })
    .catch(function () { root.innerHTML = '<div class="box warn">이야기를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</div>'; });
})();
