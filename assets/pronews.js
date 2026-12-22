/* 의료진 소식: 제목·출처·날짜만 보여 주고 원문으로 연결 (자료: news-data 브랜치, tools/pronews.py) */
(function () {
  var box = document.getElementById('pronews');
  if (!box) return;
  var HOME = box.getAttribute('data-mode') === 'home';
  var SEC = [['med', '의료계'], ['ai', 'AI'], ['stock', '증시']];
  var q = document.getElementById('pnq'), meta = document.getElementById('pnmeta');
  var tabs = document.querySelectorAll('[data-sec]');
  var ALL = [], cur = 'med', shown = 30;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function md(d) { return (+d.slice(5, 7)) + '.' + (+d.slice(8, 10)); }
  function rows(list) {
    return '<ol class="nlist pn">' + list.map(function (x) {
      return '<li><div class="nd">' + md(x.d) + '</div><div><a href="' + esc(x.u) + '" target="_blank" rel="noopener">' + esc(x.t) + '</a><small>' + esc(x.src) + '</small></div></li>';
    }).join('') + '</ol>';
  }
  function of(k) { return ALL.filter(function (x) { return x.s === k; }); }

  function home() {
    box.innerHTML = '<div class="pncols">' + SEC.map(function (s) {
      var a = of(s[0]), l = a.slice(0, 5);
      // 한 언론사가 칸을 다 채우면, 다른 출처의 가장 새 글 하나를 마지막 줄에
      if (l.length === 5 && l.every(function (x) { return x.src === l[0].src; })) {
        var o = a.filter(function (x) { return x.src !== l[0].src; })[0];
        if (o) l[4] = o;
      }
      return '<section><h3><a href="news/#' + s[0] + '">' + s[1] + '</a></h3>' + (l.length ? rows(l) : '<p class="nmeta">새 소식이 없어요.</p>') + '</section>';
    }).join('') + '</div>';
  }
  function full() {
    var t = (q.value || '').replace(/\s/g, '').toLowerCase();
    var l = of(cur).filter(function (x) { return !t || (x.t + x.src).replace(/\s/g, '').toLowerCase().indexOf(t) >= 0; });
    tabs.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-sec') === cur); });
    document.getElementById('pnstock').hidden = cur !== 'stock';
    box.innerHTML = l.length ? rows(l.slice(0, shown)) + (l.length > shown ? '<p class="actions"><button type="button" class="btn ghost" id="pnmore">더 보기</button></p>' : '')
      : '<p class="nmeta">' + (t ? '찾는 소식이 없어요.' : '새 소식이 없어요.') + '</p>';
    var m = document.getElementById('pnmore');
    if (m) m.addEventListener('click', function () { shown += 30; full(); });
  }
  function fromHash() {
    var h = location.hash.slice(1);
    if (SEC.some(function (s) { return s[0] === h; })) cur = h;
  }

  fetch(box.getAttribute('data-src'), { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
    ALL = (d.items || []).filter(function (x) { return /^https?:\/\//.test(x.u); });
    var u = d.updated || '';
    if (meta && u) meta.textContent = md(u) + ' ' + u.slice(11, 16) + ' 기준';
    if (HOME) return home();
    fromHash();
    tabs.forEach(function (b) {
      b.addEventListener('click', function () {
        cur = b.getAttribute('data-sec'); shown = 30;
        history.replaceState(null, '', '#' + cur);
        full();
      });
    });
    q.addEventListener('input', function () { shown = 30; full(); });
    window.addEventListener('hashchange', function () { fromHash(); shown = 30; full(); });
    full();
  }).catch(function () { box.innerHTML = '<p class="nmeta">소식을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>'; });
})();
