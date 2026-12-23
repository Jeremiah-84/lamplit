/* 의료진 소식: 제목을 누르면 요약이 펼쳐지고, 그 아래에 원문 링크 (자료: news-data 브랜치, tools/pronews.py) */
(function () {
  var box = document.getElementById('pronews');
  if (!box) return;
  var HOME = box.getAttribute('data-mode') === 'home';
  var SEC = [['med', '의료계'], ['ai', 'AI'], ['stock', '증시'], ['pol', '정치'], ['eco', '경제'], ['world', '국제'], ['sports', '스포츠']];
  var meta = document.getElementById('pnmeta');
  var tabs = document.querySelectorAll('[data-sec]');
  var ALL = [], cur = 'med';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function md(d) { return (+d.slice(5, 7)) + '.' + (+d.slice(8, 10)); }
  // 왜 골랐는지: 여러 언론사가 함께 다뤘거나, 그 언론사의 인기기사
  function why(x) {
    return x.n > 1 ? ' · <b>' + (+x.n) + '곳 보도</b>' : x.hot ? ' · 많이 본 기사' : '';
  }
  function rows(list) {
    return '<ol class="nlist pn">' + list.map(function (x) {
      return '<li><div class="nd">' + md(x.d) + '</div><details name="pn"><summary><span class="pt">' + esc(x.t) + '</span><small>' + esc(x.src) + why(x) + '</small></summary>' +
        '<div class="px">' + (x.x ? '<p>' + esc(x.x) + '</p>' : '<p class="none">언론사가 요약을 제공하지 않은 기사예요.</p>') +
        '<a href="' + esc(x.u) + '" target="_blank" rel="noopener">' + esc(x.src) + '에서 기사 전문 보기 ↗</a></div></details></li>';
    }).join('') + '</ol>';
  }
  function of(k) { return ALL.filter(function (x) { return x.s === k; }); }

  function home() {
    // 윗줄: 의료계·AI·증시 다섯 개씩, 아랫줄: 일반 뉴스 세 개씩
    box.innerHTML = cols(SEC.slice(0, 3), 5, '') + cols(SEC.slice(3), 3, ' more');
  }
  function cols(secs, n, cls) {
    return '<div class="pncols' + cls + '">' + secs.map(function (s) {
      var l = of(s[0]).slice(0, n);
      return '<section><h3><a href="news/#' + s[0] + '">' + s[1] + '</a></h3>' + (l.length ? rows(l) : '<p class="nmeta">새 소식이 없어요.</p>') + '</section>';
    }).join('') + '</div>';
  }
  function full() {
    var l = of(cur);
    tabs.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-sec') === cur); });
    document.getElementById('pnstock').hidden = cur !== 'stock';
    box.innerHTML = l.length ? rows(l) : '<p class="nmeta">새 소식이 없어요.</p>';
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
        cur = b.getAttribute('data-sec');
        history.replaceState(null, '', '#' + cur);
        full();
      });
    });
    window.addEventListener('hashchange', function () { fromHash(); full(); });
    full();
  }).catch(function () { box.innerHTML = '<p class="nmeta">소식을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>'; });
})();
