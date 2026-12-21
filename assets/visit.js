// 다음 진료 질문 노트 — 증상 기록과 궁금한 점을 적어 두었다가 진료실에서 큰 글씨 한 화면으로 보여 준다.
// 저장은 이 기기 localStorage('lamplit.visit.v1')에만. 먹는 약은 가족 약 지갑('lamplit.wallet.v1')에서 읽기만 한다.
(function () {
  'use strict';
  var root = document.getElementById('visit');
  if (!root) return;
  var KEY = 'lamplit.visit.v1';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function ymd(s) { if (!s) return ''; var p = s.split('-'); return +p[1] + '월 ' + +p[2] + '일'; }
  function load() {
    try { var d = JSON.parse(localStorage.getItem(KEY)); if (d && d.sx) return d; } catch (e) {}
    return { v: 1, date: '', where: '', sx: [], qs: [] };
  }
  var V = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(V)); } catch (e) {} }
  function walletMeds() {
    try {
      var w = JSON.parse(localStorage.getItem('lamplit.wallet.v1'));
      var p = w && w.people && (w.people.filter(function (x) { return x.id === w.cur; })[0] || w.people[0]);
      return p ? { who: p.name, meds: p.meds.map(function (m) { return m.name; }) } : null;
    } catch (e) { return null; }
  }

  function render() {
    var wm = walletMeds();
    root.innerHTML =
      '<section class="v-sec"><h2>다음 진료</h2>' +
      '<div class="v-row"><label>날짜<input type="date" id="v-date" value="' + esc(V.date) + '"></label>' +
      '<label>병원·진료과<input type="text" id="v-where" placeholder="예: ○○병원 신경과" value="' + esc(V.where) + '"></label></div></section>' +

      '<section class="v-sec"><h2>증상 기록 <small>' + V.sx.length + '개</small></h2>' +
      '<p class="hint">언제, 어디가, 얼마나 오래, 얼마나 심했는지 적어 두세요. 의사가 가장 먼저 묻는 것들이에요.</p>' +
      '<form id="v-sxform" class="v-form">' +
      '<label>날짜<input type="date" name="d" value="' + today() + '"></label>' +
      '<label class="wide">증상<input type="text" name="t" required placeholder="예: 오른쪽 관자놀이가 욱신거리는 두통"></label>' +
      '<label class="wide">얼마나·무엇을 했나 <span class="hint">(선택)</span><input type="text" name="m" placeholder="예: 3시간, 10점 중 7점, 진통제 먹고 나아짐"></label>' +
      '<button class="btn" type="submit">기록 넣기</button></form>' +
      '<ol class="v-list">' + V.sx.map(function (s) {
        return '<li><span class="v-d">' + esc(ymd(s.d)) + '</span><div><b>' + esc(s.t) + '</b>' + (s.m ? '<small>' + esc(s.m) + '</small>' : '') + '</div>' +
          '<button type="button" class="v-del" data-del="sx" data-id="' + s.id + '" aria-label="이 기록 지우기">지우기</button></li>';
      }).join('') + '</ol></section>' +

      '<section class="v-sec"><h2>물어볼 것 <small>' + V.qs.length + '개</small></h2>' +
      '<p class="hint">진료 시간은 짧아요. 가장 궁금한 것부터 적고, 물어본 것은 체크하세요.</p>' +
      '<form id="v-qform" class="v-form"><label class="wide">궁금한 점<input type="text" name="t" required placeholder="예: 이 약은 언제까지 먹어야 하나요?"></label>' +
      '<button class="btn" type="submit">질문 넣기</button></form>' +
      '<ul class="v-list v-qs">' + V.qs.map(function (q) {
        return '<li><label class="v-chk"><input type="checkbox" data-done="' + q.id + '"' + (q.done ? ' checked' : '') + '><span>' + esc(q.t) + '</span></label>' +
          '<button type="button" class="v-del" data-del="qs" data-id="' + q.id + '" aria-label="이 질문 지우기">지우기</button></li>';
      }).join('') + '</ul></section>' +

      '<section class="v-sec"><h2>먹는 약</h2>' + (wm && wm.meds.length
        ? '<p class="hint">가족 약 지갑의 <b>' + esc(wm.who) + '</b> 목록을 함께 보여 드려요. 고치려면 <a href="../wallet/">가족 약 지갑</a>에서 바꾸세요.</p><p>' + wm.meds.map(esc).join(', ') + '</p>'
        : '<p class="hint"><a href="../wallet/">가족 약 지갑</a>에 약을 적어 두면 여기에도 함께 나와요.</p>') + '</section>' +

      '<div class="v-actions"><button type="button" class="btn" id="v-show">진료실에서 보여 주기</button>' +
      '<button type="button" class="btn ghost" id="v-print">인쇄하기</button>' +
      '<button type="button" class="btn danger" id="v-clear">진료 끝, 새로 쓰기</button></div>';
  }

  function sheet() {
    var wm = walletMeds();
    var sx = V.sx.slice().sort(function (a, b) { return a.d < b.d ? -1 : 1; });
    return '<div class="v-sheet" role="dialog" aria-modal="true" aria-label="진료실에서 보여 줄 메모">' +
      '<button type="button" class="btn v-close" id="v-close">닫기</button>' +
      '<h2>진료 메모' + (V.date ? ' · ' + esc(ymd(V.date)) : '') + (V.where ? ' · ' + esc(V.where) : '') + '</h2>' +
      (sx.length ? '<h3>증상</h3><ol>' + sx.map(function (s) { return '<li><b>' + esc(ymd(s.d)) + '</b> ' + esc(s.t) + (s.m ? ' — ' + esc(s.m) : '') + '</li>'; }).join('') + '</ol>' : '') +
      (V.qs.length ? '<h3>여쭤볼 것</h3><ol>' + V.qs.map(function (q) { return '<li' + (q.done ? ' class="done"' : '') + '>' + esc(q.t) + '</li>'; }).join('') + '</ol>' : '') +
      (wm && wm.meds.length ? '<h3>먹는 약</h3><p>' + wm.meds.map(esc).join(', ') + '</p>' : '') +
      (!sx.length && !V.qs.length ? '<p>아직 적은 내용이 없어요.</p>' : '') + '</div>';
  }

  root.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, t = f.t.value.trim();
    if (!t) return;
    if (f.id === 'v-sxform') V.sx.unshift({ id: uid(), d: f.d.value || today(), t: t, m: f.m.value.trim() });
    else V.qs.push({ id: uid(), t: t, done: false });
    save(); render();
    var nf = document.getElementById(f.id); if (nf) nf.t.focus();
  });
  root.addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'v-date') { V.date = t.value; save(); }
    else if (t.id === 'v-where') { V.where = t.value.trim(); save(); }
    else if (t.getAttribute('data-done')) { V.qs.forEach(function (q) { if (q.id === t.getAttribute('data-done')) q.done = t.checked; }); save(); }
  });
  root.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.getAttribute('data-del')) {
      var k = b.getAttribute('data-del'), id = b.getAttribute('data-id');
      V[k] = V[k].filter(function (x) { return x.id !== id; }); save(); render();
    } else if (b.id === 'v-show') {
      var wrap = document.createElement('div'); wrap.className = 'v-overlay'; wrap.innerHTML = sheet();
      document.body.appendChild(wrap); document.body.style.overflow = 'hidden';
      var close = function () { wrap.remove(); document.body.style.overflow = ''; b.focus(); document.removeEventListener('keydown', onKey); };
      var onKey = function (ev) { if (ev.key === 'Escape') close(); };
      document.addEventListener('keydown', onKey);
      wrap.querySelector('#v-close').addEventListener('click', close);
      wrap.querySelector('#v-close').focus();
    } else if (b.id === 'v-print') {
      var p = document.createElement('div'); p.className = 'v-print'; p.innerHTML = sheet();
      document.body.appendChild(p); document.body.classList.add('v-printing');
      window.print();
      p.remove(); document.body.classList.remove('v-printing');
    } else if (b.id === 'v-clear') {
      if (!V.sx.length && !V.qs.length) return;
      if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = '한 번 더 누르면 모두 지워요'; return; }
      V = { v: 1, date: '', where: '', sx: [], qs: [] }; save(); render();
    }
  });
  render();
})();
