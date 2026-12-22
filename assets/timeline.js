/* 첫 화면 '약 하나가 점 하나': 크기는 그대로 두고, 페이지를 스크롤하면 연도가 좌우로 흐른다.
   손가락·마우스로 끌거나 아래 막대를 끌어도 움직인다. 자료를 못 받으면 원래 그림이 그대로 남는다. */
(function () {
  var pic = document.querySelector('.story__pic'), sec = document.getElementById('story');
  if (!pic || !sec || !window.fetch || !('IntersectionObserver' in window)) return;
  var DATA = 'https://jeremiah-84.github.io/drug-adr/';
  var D0 = 1800, D1 = 2027, FIRST = 1812, LAST = 2029;
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var stick = sec.querySelector('.story__stick'), track = pic.parentNode;
  var W = 0, H = 0, SPAN = 56, ppy = 1, base = 0, barY = 0, BAR = 36;
  var small = [], big = [], eras = [], events = [];
  var cv, g, glow, bgFill;
  var a = FIRST, goal = FIRST, offset = 0, vel = 0, lean = 0, leanV = 0;
  var raf = 0, last = 0, visible = false, drag = null, fling = 0, moved = false;
  var clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
  var smooth = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  var maxA = function () { return LAST - SPAN; };

  // ── 스크롤 위치 ↔ 연도 ── 약이 드문 옛날은 빨리, 약이 몰린 요즘은 천천히 지나간다
  var pace = function (p) { return .4 * p + .6 * (1 - Math.pow(1 - p, 2.6)); };
  var HOLD0 = .03, HOLD1 = .05; // 처음과 끝에서 잠깐 머묾
  var yearAt = function (p) { return FIRST + (maxA() - FIRST) * pace(clamp((p - HOLD0) / (1 - HOLD0 - HOLD1), 0, 1)); };
  var progressOf = function (year) {
    var lo = 0, hi = 1, t = (year - FIRST) / (maxA() - FIRST);
    for (var i = 0; i < 24; i++) { var m = (lo + hi) / 2; if (pace(m) < t) lo = m; else hi = m; }
    return HOLD0 + lo * (1 - HOLD0 - HOLD1);
  };
  // 화면에 머무는 구간: 지금까지 지나온 길이(at)와 전체 길이(len). PC는 꼭지 전체가, 휴대폰은 표만 머문다
  var pin = function () {
    var r, s = getComputedStyle(pic);
    if (getComputedStyle(stick).position === 'sticky') { r = sec.getBoundingClientRect(); return { at: -r.top, len: r.height - innerHeight }; }
    if (s.position === 'sticky') { r = track.getBoundingClientRect(); return { at: parseFloat(s.top) - r.top, len: r.height - pic.offsetHeight }; }
    return null;
  };
  var progress = function () {
    var q = pin(), r;
    if (q) return clamp(q.at / q.len, 0, 1);
    r = pic.getBoundingClientRect(); // 낮은 창: 머물 자리가 없어 표가 화면을 지나가는 동안 움직임
    return clamp((innerHeight * .92 - r.top - r.height / 2) / (innerHeight * .74), 0, 1);
  };
  var fromScroll = function () {
    if (calm) return;
    if (pin()) offset = 0;
    goal = clamp(yearAt(progress()) + offset, FIRST, maxA());
    kick();
  };
  // 끌어서 옮길 때: 표가 화면에 머무는 동안은 페이지 스크롤도 같은 자리로 맞춰, 이어서 스크롤해도 튀지 않는다
  var moveTo = function (year) {
    goal = clamp(year, FIRST, maxA());
    var q = calm ? null : pin();
    if (q) {
      scrollTo({ top: scrollY - q.at + progressOf(goal) * q.len, behavior: 'instant' });
    } else if (!calm) offset = goal - yearAt(progress());
    kick();
  };

  // ── 자리 계산 ── 확대·축소가 없으므로 크기가 바뀔 때 한 번만
  var R = 2.1, CELL = 5.5;
  function place() {
    W = pic.clientWidth; H = pic.clientHeight;
    var dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    SPAN = W >= 700 ? 56 : 28; ppy = W / SPAN;
    barY = H - BAR; base = barY - 34;
    var bins = {}, most = 1;
    small.forEach(function (s) {
      var b = Math.floor((s.t - D0) * ppy / CELL);
      s.n = bins[b] = (bins[b] || 0) + 1; s.x = (b + .5) * CELL; most = Math.max(most, s.n);
    });
    var room = base - 74, dy = Math.min(CELL, room * .62 / most);
    small.forEach(function (s) { s.h = 6 + (s.n - 1) * dy; });
    g.font = '600 13px system-ui,"Noto Sans KR",sans-serif';
    var put = [];
    big.forEach(function (d) {
      d.x = (d.y + .5 - D0) * ppy; d.w = g.measureText(d.ko).width + 24;
      var b = Math.floor(d.x / CELL), h = 0, own;
      for (var i = b - 2; i <= b + 2; i++) h = Math.max(h, bins[i] || 0);
      own = h = h ? h * dy + 16 : 14;
      for (var k = 0; k < 40; k++) {
        var hit = put.filter(function (q) { return q.x < d.x + d.w && q.x + q.w > d.x - 8 && Math.abs(q.h - h) < 18; })[0];
        if (!hit) break; h = hit.h + 18;
      }
      d.name = h <= room; // 자리가 모자라면 이름을 빼고 점만
      d.h = d.name ? h : own; put.push({ x: d.x - 8, w: d.name ? d.w + 8 : 16, h: d.h });
    });
    bgFill = g.createRadialGradient(W * .5, H * 1.05, 0, W * .5, H * 1.05, W * .6);
    bgFill.addColorStop(0, 'rgba(120,78,16,.38)'); bgFill.addColorStop(1, 'rgba(120,78,16,0)');
    fromScroll(); goal = clamp(goal, FIRST, maxA()); kick();
  }
  function makeGlow() {
    glow = document.createElement('canvas'); glow.width = glow.height = 96;
    var c = glow.getContext('2d'), f = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    f.addColorStop(0, 'rgba(255,214,120,.75)'); f.addColorStop(.25, 'rgba(240,180,60,.3)'); f.addColorStop(1, 'rgba(240,180,60,0)');
    c.fillStyle = f; c.fillRect(0, 0, 96, 96);
  }

  // ── 그리기 ──
  function draw() {
    var x0 = (a - D0) * ppy, p = (a - FIRST) / (maxA() - FIRST);
    var speed = Math.min(1, Math.abs(vel) / 60);
    // 오른쪽에서 들어오는 점은 바닥에서 솟아오른다. 끝에 닿으면 마지막 해까지 다 올라온다.
    var edge = calm ? 0 : W * .2 * (1 - smooth((p - .8) / .2));
    var rise = function (sx) { return edge < 1 ? 1 : clamp((W - sx) / edge, 0, 1); };
    var bend = function (h) { return lean * Math.pow(h / 200, 1.3); }; // 움직이는 방향으로 풀잎처럼 휘었다 돌아옴
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#0b0f0e'; g.fillRect(0, 0, W, H);
    g.fillStyle = bgFill; g.fillRect(0, 0, W, H);

    // 뒤에 크게 흐르는 연도
    var now = Math.round(clamp(a + SPAN * p, 1815, 2026));
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '500 ' + Math.round(Math.min(W * .24, H * .56)) + 'px "Cormorant Garamond",Georgia,serif';
    g.fillStyle = 'rgba(246,226,180,' + (.09 + .07 * speed).toFixed(3) + ')';
    g.fillText(now, W / 2 - lean * .5, H * .4);

    // 시대 구분
    g.textAlign = 'left'; g.font = '600 13px system-ui,"Noto Sans KR",sans-serif'; g.lineWidth = 1;
    eras.forEach(function (e) {
      var l = (e.a - D0) * ppy - x0, r = (e.b - D0) * ppy - x0;
      if (r < 0 || l > W) return;
      if (l > 0) {
        g.strokeStyle = 'rgba(255,255,255,.16)'; g.setLineDash([3, 4]);
        g.beginPath(); g.moveTo(Math.round(l) + .5, 40); g.lineTo(Math.round(l) + .5, base); g.stroke(); g.setLineDash([]);
      }
      var tw = g.measureText(e.t).width, tx = Math.min(Math.max(l + 12, 14), r - tw - 12);
      g.globalAlpha = clamp((tx + tw + 12) / 60, 0, 1);
      g.fillStyle = '#b9c1bb'; g.fillText(e.t, tx, 52); g.globalAlpha = 1;
    });
    g.fillStyle = '#f3efe6'; g.font = '700 14px system-ui,"Noto Sans KR",sans-serif';
    g.fillText(Math.max(1815, Math.round(a)) + ' – ' + Math.min(2026, Math.round(a + SPAN)), 14, 24);

    // 눈금
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(0, base + .5); g.lineTo(W, base + .5); g.stroke();
    g.textAlign = 'center'; g.font = '13px system-ui,sans-serif'; g.fillStyle = '#a3aba5';
    var every = ppy * 5 >= 64 ? 5 : 10;
    for (var y = Math.ceil(a / every) * every; y <= a + SPAN; y += every) {
      if (y > 2026) break;
      var tx = (y - D0) * ppy - x0;
      g.fillRect(Math.round(tx), base, 1, 6); g.fillText(y, tx, base + 19);
    }

    // 작은 점
    var i, s, sx, f, h;
    var dots = [];
    for (i = 0; i < small.length; i++) {
      s = small[i]; sx = s.x - x0;
      if (sx < -40 || sx > W + 40) continue;
      f = smooth(rise(sx) * 1.6 - s.n * .02); if (f <= 0) continue;
      h = s.h * f; dots.push(sx + bend(h), base - h);
    }
    g.fillStyle = 'rgba(214,160,52,.72)'; g.beginPath();
    for (i = 0; i < dots.length; i += 2) { g.moveTo(dots[i] + R, dots[i + 1]); g.arc(dots[i], dots[i + 1], R, 0, 7); }
    g.fill();
    g.fillStyle = 'rgba(255,243,210,.75)';
    for (i = 0; i < dots.length; i += 2) g.fillRect(dots[i] - 1.1, dots[i + 1] - 1.1, 1.1, 1.1);

    // 제도 표시
    g.fillStyle = '#98a09a';
    events.forEach(function (e) {
      var ex = (e.y + .5 - D0) * ppy - x0; if (ex < -10 || ex > W + 10) return;
      g.beginPath(); g.moveTo(ex, base - 5); g.lineTo(ex + 5, base); g.lineTo(ex, base + 5); g.lineTo(ex - 5, base); g.fill();
    });

    // 큰 점과 이름
    g.textAlign = 'left'; g.font = '600 13px system-ui,"Noto Sans KR",sans-serif';
    big.forEach(function (d) {
      var bx = d.x - x0; d.sx = null; if (bx < -d.w - 30 || bx > W + 30) return;
      var t = clamp(rise(bx) * 1.5, 0, 1); if (t <= 0) return;
      var u = t - 1, pop = 1 + 2.4 * u * u * u + 1.4 * u * u; // 살짝 넘쳤다 자리 잡기
      var hh = d.h * pop, px = bx + bend(hh), py = base - hh, gl = 44 + 20 * Math.sin(Math.PI * t);
      g.globalAlpha = t; g.drawImage(glow, px - gl / 2, py - gl / 2, gl, gl);
      g.fillStyle = '#f0b93c'; g.beginPath(); g.arc(px, py, 5, 0, 7); g.fill();
      g.fillStyle = '#fff3d2'; g.beginPath(); g.arc(px - 1.4, py - 1.4, 1.8, 0, 7); g.fill();
      d.sx = px; d.sy = py; g.globalAlpha = smooth(t * 2 - 1);
      if (!d.name) { g.globalAlpha = 1; return; }
      g.lineWidth = 3; g.strokeStyle = 'rgba(11,15,14,.85)'; g.strokeText(d.ko, px + 10, py + .5);
      g.fillStyle = '#f6efe0'; g.fillText(d.ko, px + 10, py + .5);
      g.globalAlpha = 1;
    });

    // 아래 막대: 전체 연표에서 지금 보는 곳
    var k = W / (D1 - D0), wx = clamp((a - D0) * k, 0, W), ww = Math.min(SPAN * k, W - wx);
    g.fillStyle = '#0e1312'; g.fillRect(0, barY, W, BAR);
    g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(0, barY, W, 1);
    g.fillStyle = 'rgba(240,196,92,.15)'; g.fillRect(wx, barY + 2, ww, BAR - 4);
    g.fillStyle = '#e0a52e'; big.forEach(function (d) { g.fillRect((d.y - D0) * k - 1, barY + 21, 2.5, 9); });
    g.fillStyle = '#98a09a'; g.font = '12px system-ui,sans-serif'; g.textAlign = 'center';
    [1850, 1900, 1950, 2000].forEach(function (yy) { g.fillText(yy, (yy - D0) * k, barY + 11); });
    g.strokeStyle = 'rgba(240,214,150,.75)'; g.lineWidth = 1.5; g.strokeRect(wx + 1, barY + 2, ww - 2, BAR - 4);
    g.fillStyle = '#f3e3b8'; g.fillRect(wx + 4, barY + 11, 2.5, BAR - 22); g.fillRect(wx + ww - 6.5, barY + 11, 2.5, BAR - 22);
  }

  // ── 움직임 ── 목표를 부드럽게 따라가고, 속도에 따라 점들이 휘었다가 튕기듯 돌아온다
  function kick() { if (!raf && visible && g) raf = requestAnimationFrame(step); }
  function step(ts) {
    raf = 0;
    var dt = last ? clamp((ts - last) / 1000, .001, .04) : 1 / 60; last = ts;
    if (fling && !drag) {
      fling *= Math.exp(-dt * 3.2);
      var before = goal; moveTo(goal + fling * dt);
      if (Math.abs(fling) < .6 || goal === before) fling = 0;
    }
    var prev = a;
    a = calm ? goal : a + (goal - a) * (1 - Math.exp(-dt * (drag ? 22 : 6.5)));
    if (Math.abs(goal - a) < .004) a = goal;
    vel = (a - prev) / dt;
    if (!calm) {
      var pull = clamp(vel * ppy * .035, -46, 46);
      leanV += ((pull - lean) * 90 - leanV * 11) * dt; lean += leanV * dt;
      if (a === goal && Math.abs(lean) < .05 && Math.abs(leanV) < .5) lean = leanV = 0;
    }
    draw();
    if (a !== goal || lean || leanV || fling) kick(); else { last = 0; vel = 0; }
  }

  // ── 끌기 ──
  function bind() {
    pic.addEventListener('dragstart', function (e) { e.preventDefault(); });
    pic.addEventListener('pointerdown', function (e) {
      if (e.button || !e.isPrimary) return;
      var r = pic.getBoundingClientRect(), y = e.clientY - r.top, bar = y >= barY;
      moved = false; fling = 0;
      if (bar) { // 막대에서 창 밖을 누르면 그 해로 이동
        var yr = D0 + (e.clientX - r.left) / W * (D1 - D0);
        if (yr < goal || yr > goal + SPAN) moveTo(yr - SPAN / 2);
        moved = true;
      }
      drag = { x: e.clientX, from: goal, bar: bar, trail: [[performance.now(), e.clientX]] };
    });
    addEventListener('pointermove', function (e) {
      if (!drag || !e.isPrimary) return;
      var dx = e.clientX - drag.x;
      if (Math.abs(dx) > 5 && !drag.on) { drag.on = moved = true; pic.classList.add('is-drag'); }
      if (!drag.on) return;
      moveTo(drag.from + (drag.bar ? dx / W * (D1 - D0) : -dx / ppy));
      drag.trail.push([performance.now(), e.clientX]); if (drag.trail.length > 6) drag.trail.shift();
    });
    var end = function (e) {
      if (!drag || !e.isPrimary) return;
      var d = drag, l = d.trail[d.trail.length - 1], f = d.trail[0], t = (l[0] - f[0]) / 1000;
      drag = null; pic.classList.remove('is-drag');
      if (!calm && d.on && !d.bar && e.type === 'pointerup' && t > 0 && performance.now() - l[0] < 80) fling = clamp(-(l[1] - f[1]) / t / ppy, -160, 160);
      kick();
    };
    addEventListener('pointerup', end); addEventListener('pointercancel', end);
    pic.addEventListener('click', function (e) {
      if (moved && e.detail) { e.preventDefault(); moved = false; return; }
      if (!e.detail) return; // 키보드 Enter는 약의 역사 페이지로
      var r = pic.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      var hit = big.filter(function (d) { return d.sx != null && x > d.sx - 12 && x < d.sx + (d.name ? d.w - 8 : 12) && Math.abs(y - d.sy) < 11; })[0];
      if (hit && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); location.href = pic.getAttribute('href') + '?id=' + encodeURIComponent(hit.id); }
    });
    pic.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowRight' ? 10 : e.key === 'ArrowLeft' ? -10 : 0;
      if (d) { e.preventDefault(); moveTo(goal + d); }
    });
  }

  function start() {
    var get = function (u) { return fetch(DATA + u).then(function (r) { if (!r.ok) throw 0; return r.json(); }); };
    Promise.all([get('portal/history.json'), get('data/history_all.json')]).then(function (d) {
      var has = {};
      big = d[0].drugs.slice().sort(function (p, q) { return p.y - q.y; }).map(function (x) { has[x.id] = 1; return { id: x.id, ko: x.ko, y: x.y }; });
      eras = d[0].eras; events = d[0].events;
      small = d[1].items.filter(function (r) { return !has[r[0]] && +r[3].slice(0, 4) >= D0; }).map(function (r) {
        return { t: +r[3].slice(0, 4) + ((+r[3].slice(5, 7) - 1) * 30.4 + +r[3].slice(8, 10)) / 366 };
      }).sort(function (p, q) { return p.t - q.t; });
      cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true');
      pic.appendChild(cv); makeGlow();
      if (calm) goal = LAST;
      place(); a = goal; bind(); draw();
      pic.classList.add('is-live');
      addEventListener('scroll', function () { if (!drag && !fling) fromScroll(); }, { passive: true });
      addEventListener('wheel', function () { fling = 0; }, { passive: true });
      new ResizeObserver(function () { if (pic.clientWidth !== W || pic.clientHeight !== H) { place(); draw(); } }).observe(pic);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { place(); draw(); });
    }).catch(function () {});
  }
  var started = false;
  new IntersectionObserver(function (es) {
    visible = es[es.length - 1].isIntersecting;
    if (visible && !started) { started = true; start(); } else if (visible) { last = 0; fromScroll(); kick(); }
  }, { rootMargin: '600px 0px' }).observe(pic);
})();
