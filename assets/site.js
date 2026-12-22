// lamplit 공통 동작: 글씨 크기, 읽어주기, 카드 이름 검색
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
      html.classList.add('reading'); // 단추 이름([data-noread])은 읽지 않게
      var u = new SpeechSynthesisUtterance(el ? el.innerText : '');
      html.classList.remove('reading');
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
      }).sort(function (a, b) { return rank(a, q) - rank(b, q); });
    }
    // 카드 이름이 맞는 것 먼저, 그다음 제목, 마지막이 본문
    function rank(c, q) {
      var s = c.short.replace(/\s+/g, '');
      return s === q ? 0 : s.indexOf(q) >= 0 ? 1 : c.title.replace(/\s+/g, '').indexOf(q) >= 0 ? 2 : 3;
    }
    input.addEventListener('input', function () {
      var r = find(input.value);
      hits.innerHTML = r.slice(0, 6).map(function (c) {
        return '<li><a href="' + base + 'cards/' + c.slug + '/"><b>' + c.short + ' 카드</b> · ' + c.title + '</a></li>';
      }).join('') || (input.value.trim() ? '<li><a href="' + base + 'cards/">맞는 카드가 없어요. 카드 전체 보기 →</a></li>' +
        '<li><a href="/find/drug/">약 이름이라면 약 사전에서 찾아보기 →</a></li>' : '');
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
        '<p><a href="find/history/?id=' + encodeURIComponent(x.id) + '">이 약 이야기 더 보기 →</a></p>';
    }).catch(function () {});
  }

  // 움직임: 첫 화면 등장, 칸이 보일 때 조용히 떠오르기. (약의 역사 표는 timeline.js)
  // 움직임 줄이기 설정이면 아무것도 숨기거나 움직이지 않는다 (CSS도 같은 조건).
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hero = document.querySelector('[data-enter]');
  if (hero) requestAnimationFrame(function () { requestAnimationFrame(function () { hero.classList.add('is-in'); }); });
  // 그림 위에 겹치는 반복 영상(표지 산책, 찻잔 김): 그림이 먼저 보이고, 화면 가까이 오면 불러와 재생.
  // 움직임 줄이기·데이터 절약이거나 브라우저가 자동 재생을 막으면 멈춘 그림에 '재생' 버튼을 보이고, 누르면 재생.
  // 표지의 버튼은 페이지의 모든 영상을 함께 멈추고 재생한다. 고른 상태는 기억한다(lamplit.motion).
  var loops = [].slice.call(document.querySelectorAll('[data-loop]'));
  if (loops.length && 'IntersectionObserver' in window) {
    var pauseBtn = document.querySelector('.hero__pause'), choice = null;
    try { choice = localStorage.getItem('lamplit.motion'); } catch (e) {}
    var saver = !!(navigator.connection && navigator.connection.saveData);
    var stopped = choice ? choice === 'off' : calm || saver;
    var label = function () { if (pauseBtn) { pauseBtn.textContent = stopped ? '▶ 재생' : '멈춤'; pauseBtn.hidden = false; } };
    var sync = function (v) {
      if (stopped || !v.inView) { v.pause(); return; }
      if (!v.loaded) {
        v.loaded = true;
        v.querySelectorAll('source').forEach(function (s) { s.src = s.getAttribute('data-src'); });
        v.muted = true; v.load();
      }
      var p = v.play();
      if (p) p.catch(function (e) { if (e && e.name === 'NotAllowedError') { stopped = true; label(); } });
    };
    loops.forEach(function (v) {
      v.addEventListener('playing', function () { v.classList.add('is-on'); label(); });
    });
    if (stopped) label();
    if (pauseBtn) pauseBtn.addEventListener('click', function () {
      stopped = !stopped;
      try { localStorage.setItem('lamplit.motion', stopped ? 'off' : 'on'); } catch (e) {}
      label();
      loops.forEach(sync);
    });
    var startLoops = function () {
      var lo = new IntersectionObserver(function (es) {
        es.forEach(function (en) { en.target.inView = en.isIntersecting; sync(en.target); });
      }, { rootMargin: '100px 0px' });
      loops.forEach(function (v) { lo.observe(v); });
    };
    if (document.readyState === 'complete') startLoops(); else addEventListener('load', startLoops);
  }
  // 펜라이트: 그림이 거의 다 보이면 버튼이 눌리고(딸깍) 불이 켜진다. 한 번 켜지면 그대로 둔다.
  document.querySelectorAll('[data-pen]').forEach(function (pen) {
    if (!('IntersectionObserver' in window)) { pen.classList.add('is-on'); return; }
    var timer = 0, on = function () { pen.classList.add('is-on'); penIo.disconnect(); };
    var penIo = new IntersectionObserver(function (es) {
      var en = es[es.length - 1];
      if (en.intersectionRatio >= .7) {
        if (timer) return;
        timer = setTimeout(function () {
          if (calm) { on(); return; }
          pen.classList.add('is-press');
          timer = setTimeout(on, 110);
        }, 500);
      } else if (!en.isIntersecting) {
        clearTimeout(timer); timer = 0;
        pen.classList.remove('is-press');
      }
    }, { threshold: [0, .7] });
    penIo.observe(pen);
  });
  var reveals = document.querySelectorAll('[data-reveal]');
  if (!calm && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -10% 0px' });
    reveals.forEach(function (el) { io.observe(el); });
  } else reveals.forEach(function (el) { el.classList.add('is-in'); });
  var movers = [].slice.call(document.querySelectorAll('[data-move] img'));
  if (!calm && movers.length) {
    var ticking = false;
    var move = function () {
      ticking = false;
      var vh = innerHeight;
      movers.forEach(function (img) {
        var r = img.parentNode.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        var t = (r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2); // -1..1
        img.style.transform = 'translateY(' + (Math.max(-1, Math.min(1, t)) * 48).toFixed(1) + 'px)';
      });
    };
    addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(move); } }, { passive: true });
    addEventListener('resize', move);
    move();
  }

  // 예전 '나도 그랬어요' 버튼이 남긴 기기 안 표시를 지움 (기능 삭제, 2026-12)
  try {
    for (var k = localStorage.length - 1; k >= 0; k--) {
      var name = localStorage.key(k);
      if (name && name.indexOf('lamplit.metoo.') === 0) localStorage.removeItem(name);
    }
  } catch (e) {}
  // 첫 화면 표지 윗선을 '바쁜 진료실과 집 사이,' 줄에 맞춤 (두 칸 배치일 때만, 글씨 크기 바뀌어도)
  var heroPic = document.querySelector('.hero__pic'), heroPre = document.querySelector('.hero__pre');
  if (heroPic && heroPre) {
    var alignHero = function () {
      // offsetTop 합으로 계산 (등장 애니메이션의 transform 영향 없음)
      var top = function (el) { var y = 0; while (el) { y += el.offsetTop; el = el.offsetParent; } return y; };
      heroPic.style.marginTop = '';
      if (heroPic.offsetLeft <= heroPre.offsetLeft + heroPre.offsetWidth && top(heroPic) > top(heroPre)) return; // 한 칸(모바일) 배치
      var m = parseFloat(getComputedStyle(heroPic).marginTop) || 0;
      heroPic.style.marginTop = Math.max(0, m + top(heroPre) - top(heroPic) + 6) + 'px';
    };
    alignHero();
    addEventListener('resize', alignHero);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(alignHero);
    new MutationObserver(alignHero).observe(document.documentElement, { attributes: true, attributeFilter: ['data-size', 'class'] });
  }
})();
