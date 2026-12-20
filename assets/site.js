// lamplit 공통 동작: 글씨 크기, 읽어주기, 카드 이름 검색, '나도 그랬어요'(자리만)
(function () {
  var html = document.documentElement;
  var SIZES = ['m', 'l', 'xl'], NAMES = { m: '보통', l: '크게', xl: '아주 크게' };
  function setSize(s) {
    html.setAttribute('data-size', s);
    try { localStorage.setItem('lamplit.size', s); } catch (e) {}
    document.querySelectorAll('.sizebtn').forEach(function (b) {
      b.setAttribute('aria-label', '글씨 크기 바꾸기 (지금: ' + NAMES[s] + ')');
    });
  }
  var saved = 'm';
  try { saved = localStorage.getItem('lamplit.size') || 'm'; } catch (e) {}
  setSize(SIZES.indexOf(saved) >= 0 ? saved : 'm');
  document.querySelectorAll('.sizebtn').forEach(function (b) {
    b.addEventListener('click', function () {
      var cur = html.getAttribute('data-size');
      setSize(SIZES[(SIZES.indexOf(cur) + 1) % SIZES.length]);
    });
  });

  // 읽어주기: 브라우저 내장 음성 (비용 없음)
  document.querySelectorAll('[data-read]').forEach(function (b) {
    if (!('speechSynthesis' in window)) { b.hidden = true; return; }
    b.addEventListener('click', function () {
      if (speechSynthesis.speaking) { speechSynthesis.cancel(); b.textContent = '🔊 읽어주기'; return; }
      var el = document.querySelector(b.getAttribute('data-read'));
      var u = new SpeechSynthesisUtterance(el ? el.innerText : '');
      u.lang = 'ko-KR'; u.rate = 0.9;
      u.onend = function () { b.textContent = '🔊 읽어주기'; };
      speechSynthesis.speak(u);
      b.textContent = '■ 그만 읽기';
    });
  });

  // 설명 카드 이름 검색 (예: "두통약")
  var form = document.getElementById('cardsearch');
  if (form && window.LAMPLIT_CARDS) {
    var input = form.querySelector('input'), hits = document.getElementById('hits');
    var base = form.getAttribute('data-base') || '';
    function find(q) {
      q = q.replace(/\s+|카드$/g, '');
      if (!q) return [];
      return LAMPLIT_CARDS.filter(function (c) {
        return (c.short + c.title + c.gist).replace(/\s+/g, '').indexOf(q) >= 0;
      });
    }
    input.addEventListener('input', function () {
      var r = find(input.value);
      hits.innerHTML = r.slice(0, 6).map(function (c) {
        return '<li><a href="' + base + 'cards/' + c.slug + '/"><b>' + c.short + ' 카드</b> · ' + c.title + '</a></li>';
      }).join('') || (input.value.trim() ? '<li><a href="' + base + 'cards/">맞는 카드가 없어요. 카드 전체 보기 →</a></li>' +
        '<li><a href="https://jeremiah-84.github.io/drug-adr/portal/drug.html">약 이름이라면 약 사전에서 찾아보기 →</a></li>' : '');
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var r = find(input.value);
      location.href = base + 'cards/' + (r.length ? r[0].slug + '/' : '');
    });
  }

  // 오늘의 약 이야기: 약의 역사 자료에서 날마다 한 편 (한국 날짜 기준)
  var today = document.getElementById('today');
  if (today && window.fetch) {
    fetch(today.getAttribute('data-src')).then(function (r) { return r.json(); }).then(function (d) {
      var list = (d.drugs || []).filter(function (x) { return x.bg && x.bg.length; });
      if (!list.length) return;
      var day = Math.floor((Date.now() + 9 * 3600e3) / 86400e3);
      var x = list[day % list.length];
      var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
      today.innerHTML = '<span class="yr">' + x.y + '년</span><b class="nm">' + esc(x.ko) + '</b> <small>' + esc(x.when || '') + '</small>' +
        '<p>' + esc(x.bg[0]) + '</p>' +
        '<a class="btn ghost" href="find/history/?id=' + encodeURIComponent(x.id) + '">이 약 이야기 더 보기</a> ' +
        '<a class="btn ghost" href="find/history/">약의 역사 전체</a>';
    }).catch(function () {});
  }

  // '나도 그랬어요': 지금은 이 기기에만 기억. 공감 수 집계(서버)는 다음 단계
  document.querySelectorAll('.metoo button').forEach(function (b) {
    var key = 'lamplit.metoo.' + b.getAttribute('data-id');
    try { if (localStorage.getItem(key)) b.setAttribute('aria-pressed', 'true'); } catch (e) {}
    b.addEventListener('click', function () {
      var on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      try { on ? localStorage.setItem(key, '1') : localStorage.removeItem(key); } catch (e) {}
    });
  });
})();
