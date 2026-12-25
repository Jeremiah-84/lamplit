/* 통합 검색: 카드·증상·가이드·지원제도(낱말표는 이 파일이 아니라 페이지에 들어 있음) + 약 이름(식약처 자료, 칠 때만 받음).
   찾은 말은 이 기기 안에서만 비교하고 어디로도 보내지 않습니다. */
(function () {
  var form = document.getElementById('sitesearch');
  if (!form || !window.LAMPLIT_SEARCH) return;
  var input = form.querySelector('input'), box = document.getElementById('hits'), status = document.getElementById('hitsn');
  var base = form.getAttribute('data-base') || '', DATA = 'https://jeremiah-84.github.io/drug-adr/data/index.json';
  var ALIAS = [['쿠마딘', 'warfarin'], ['시네메트', 'levodopa'], ['심발타', 'duloxetine'], ['나멘다', 'memantine']];
  // 119 안내는 뇌졸중·응급이 의심되는 말에만. 두통·어지럼·저림·떨림만 치면 안 나오고, '갑자기·심한'이 붙으면 나옴 (search.txt의 ! 줄과 맞을 때)
  var URGENT = /뇌졸중|중풍|^풍$|뇌경색|뇌출혈|골든타임|이웃손발|전조증상|어눌|발음|말이안나|혀가꼬|구음장애|실어증|마비|구안와사|입이?돌아|얼굴이?(돌아|굳|처)|눈이안감|한쪽(이|팔|다리|손|발|얼굴|몸|힘)|반신|힘이?(빠|없)|둘로보|두개로보|겹쳐보|복시|비틀|벼락|터질|응급|119/;
  var SUDDEN = /갑자기|갑작|별안간|심한|심하|심해|극심|처음/;
  var drugs = null, loading = null, failed = false, turn = 0, open = false;
  var norm = function (s) { return String(s).toLowerCase().replace(/[\s\-·.,?!~()\[\]]/g, ''); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var pages = LAMPLIT_SEARCH.map(function (p) {
    return { u: p[0], name: p[1], kind: p[2], sub: p[3], w: p[4].map(norm), ids: p[5], red: p[6], text: norm(p[1] + p[3]), n: norm(p[1]), title: norm(p[7] || '') };
  });

  function load() {
    if (!loading) loading = fetch(DATA).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
      var by = {}, list = [];
      d.drugs.forEach(function (x) { by[x.id] = x.ko || x.en; list.push({ n: [x.ko, x.en].filter(Boolean).map(norm), name: x.ko || x.en, ids: [x.id], u: '?id=' + encodeURIComponent(x.id) }); });
      Object.keys(d.products).forEach(function (k) { list.push({ n: [norm(k)], name: k, ids: d.products[k], u: '?p=' + encodeURIComponent(k), prod: 1 }); });
      ALIAS.forEach(function (a) { if (by[a[1]]) list.push({ n: [norm(a[0])], name: a[0], ids: [a[1]], u: '?id=' + a[1], prod: 1 }); });
      list.forEach(function (x) { x.sub = x.prod ? '성분: ' + x.ids.map(function (i) { return by[i] || i; }).join(', ') : '성분 이름'; });
      drugs = list; failed = false;
    }).catch(function () { failed = true; loading = null; });
    return loading;
  }

  // 점수: 낱말이 같음 > 낱말로 시작 > 물음 속에 낱말이 들어 있음 > 제목·설명에 있음
  function score(p, q) {
    var s = p.n === q || p.title === q ? 100 : 0;
    p.w.forEach(function (w) {
      if (w === q) s = Math.max(s, 90);
      else if (q.length > 1 && w.indexOf(q) === 0) s = Math.max(s, 70);
      else if (w.length > 1 && q.indexOf(w) >= 0) s = Math.max(s, 61 + Math.min(3 * w.length, 25));
    });
    if (!s && q.length > 1 && p.text.indexOf(q) >= 0) s = 30;
    if (s >= 61 && s < 100 && q.length > 1 && p.n.indexOf(q) >= 0) s += 5;   // 이름에 그 말이 든 것 먼저 (예: 두통 → 응급 두통)
    return s;
  }
  function findPages(q, words) {
    return pages.map(function (p, i) {
      var s = score(p, q);
      if (words.length > 1) words.forEach(function (w) { if (w && w !== '약') s = Math.max(s, score(p, w) * .8); });
      return { p: p, s: s, i: i };
    }).filter(function (x) { return x.s > 0; });
  }
  function drugScore(x, q) {
    var s = 0;
    x.n.forEach(function (n) {
      if (n === q) s = Math.max(s, 100);
      else if (q.length > 1 && n.indexOf(q) === 0) s = Math.max(s, 80);
      else if (q.length > 2 && n.indexOf(q) > 0) s = Math.max(s, 40);
      else if (n.length > 2 && q.indexOf(n) === 0) s = Math.max(s, 60 + Math.min(n.length, 9));   // "타이레놀 부작용"
    });
    return s;
  }
  function findDrugs(q) {
    if (!drugs) return [];
    var r = [];
    drugs.forEach(function (x) { var s = drugScore(x, q); if (s) r.push({ d: x, s: s }); });
    r.sort(function (a, b) { return b.s - a.s || (a.d.prod || 0) - (b.d.prod || 0) || a.d.name.length - b.d.name.length; });
    // 이름이 딱 맞거나 앞부분이 맞는 약이 있으면 가운데만 맞는 약은 뺌
    var top = r.length ? r[0].s : 0;
    return r.filter(function (x) { return top < 60 || x.s >= (top >= 80 ? 80 : 60); });
  }
  var row = function (u, name, kind, sub) {
    return '<li><a href="' + esc(u) + '"><span class="hit__k">' + esc(kind) + '</span><b>' + esc(name) + '</b><small>' + esc(sub) + '</small></a></li>';
  };

  function results(v) {
    var q = norm(v), words = v.trim().split(/\s+/).map(norm);
    var ps = findPages(q, words), ds = findDrugs(q);
    // 약을 찾았으면 그 성분을 다룬 카드도 같이 보여 줌
    if (ds.length && ds[0].s >= 60) {
      var ids = ds[0].d.ids;
      pages.forEach(function (p, i) {
        if (!p.ids.some(function (x) { return ids.indexOf(x) >= 0; })) return;
        var had = ps.filter(function (x) { return x.p === p; })[0];
        if (had) had.s = Math.max(had.s, 45); else ps.push({ p: p, s: 45, i: i });
      });
    }
    ps.sort(function (a, b) { return b.s - a.s || a.i - b.i; });
    // 낱말이 맞은 것이 있으면 설명 글에만 스친 것은 뺌
    if (ps.length && ps[0].s >= 45) ps = ps.filter(function (x) { return x.s > 30; });
    // 119 상자를 줄인 대신, 증상을 쳤으면 '바로 가야 할까'(증상 신호등)가 늘 둘째 안에 보이게 함
    if (!/약$/.test(q) && !URGENT.test(q)) {
      var k = ps.findIndex(function (x) { return x.p.u.indexOf('find/signal/') === 0 && x.s >= 50; });
      if (k > 1) ps.splice(1, 0, ps.splice(k, 1)[0]);
    }
    // 낱말표에 있는 말이면 이름 가운데만 겹친 약은 뺌 (예: "간", "치매")
    if (ps.length && ps[0].s >= 90) ds = ds.filter(function (x) { return x.s >= 100; });
    return { ps: ps, ds: ds };
  }

  function draw() {
    var v = input.value.trim(), q = norm(v);
    if (!q) { box.innerHTML = ''; status.textContent = ''; return { ps: [], ds: [] }; }
    var r = results(v), h = '', max = open ? 40 : 5;
    var red = !/약$/.test(q) && (URGENT.test(q) || SUDDEN.test(q) && r.ps.some(function (x) { return x.p.red && x.s >= 50; }));
    var P = r.ps.length ? '<h3>읽을거리</h3><ul>' + r.ps.slice(0, max).map(function (x) { return row(base + x.p.u, x.p.name, x.p.kind, x.p.sub); }).join('') + '</ul>' : '';
    var D = r.ds.length ? '<h3>약 이름</h3><ul>' + r.ds.slice(0, max).map(function (x) { return row(base + 'find/drug/' + x.d.u, x.d.name, '약 사전', x.d.sub); }).join('') +
      (r.ds[0].s >= 60 ? row(base + 'find/check/?items=' + encodeURIComponent(r.ds[0].d.name), '다른 약과 같이 먹어도 되나요?', '약 확인', r.ds[0].d.name + '부터 넣고 시작하기') : '') + '</ul>' : '';
    if (/자살|자해|죽고싶|죽고파|살기싫|극단적선택/.test(q)) h += '<p class="hits__red"><b>혼자 견디지 않으셔도 돼요.</b> 자살예방 상담전화 <a href="tel:109">109</a>에서 24시간 이야기를 들어 드려요. 지금 위험하면 <a href="tel:119">119</a>에 전화하세요.</p>';
    if (red) h += '<p class="hits__red"><b>갑자기</b> 얼굴 한쪽이 처지거나, 한쪽 힘이 빠지거나, 말이 어눌하면 <a href="tel:119">바로 119</a></p>';
    h += r.ds.length && r.ds[0].s >= 60 && !(r.ps.length && r.ps[0].s >= 90) ? D + P : P + D;
    if (!open && (r.ps.length > max || r.ds.length > max)) h += '<button type="button" class="btn ghost" id="hitsmore">결과 더 보기</button>';
    if (!r.ps.length && !r.ds.length) {
      if (!drugs && !failed && q.length > 1) h += '<p class="hits__none">약 이름에서도 찾고 있어요…</p>';
      else h += '<p class="hits__none"><b>' + (failed ? '약 이름은 아직 찾아보지 못했어요.' : '아직 램플릿에 없는 내용이에요.') + '</b> 다른 말로 바꿔 보거나 아래에서 골라 보세요. 갑자기 생겼거나 심한 증상이라면 검색보다 <a href="tel:119">119</a>가 먼저예요.</p><ul>' +
        row(base + 'cards/', '설명 카드 전체 보기', '설명 카드', '분야별로 모아 보기') + row(base + 'find/drug/', '약 사전 · 부작용', '약', '약 이름이나 성분 이름으로 찾기') + '</ul>';
    }
    if (failed) h += '<p class="hits__none">약 이름 자료를 받지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.</p>';
    box.innerHTML = h;
    status.textContent = [r.ps.length && '읽을거리 ' + r.ps.length + '개', r.ds.length && '약 ' + r.ds.length + '개'].filter(Boolean).join(', ');
    if (status.textContent) status.textContent += '를 찾았어요.';
    return r;
  }
  function run() {
    try { history.replaceState({ lamplitQ: input.value }, ''); } catch (e) {}
    var me = ++turn; draw();
    if (norm(input.value).length > 1 && !drugs) load().then(function () { if (me === turn) draw(); });
  }
  input.addEventListener('input', function () { open = false; run(); });
  box.addEventListener('click', function (e) {
    if (e.target.id !== 'hitsmore') return;
    open = true; draw(); var a = box.querySelector('a[href]:not([href^="tel"])'); if (a) a.focus();
  });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var q = norm(input.value).replace(/카드$/, '');
    if (!q) { input.focus(); return; }
    // 진료실에서 들은 카드 이름을 그대로 치면 그 카드로 바로
    var c = pages.filter(function (p) { return p.kind === '설명 카드' && p.n === q; })[0];
    if (c) { location.href = base + c.u; return; }
    var me = ++turn; draw();
    (drugs ? Promise.resolve() : load()).then(function () {
      if (me !== turn) return;
      draw(); box.focus({ preventScroll: true }); form.scrollIntoView({ block: 'start' });
    });
  });
  // 결과를 보고 뒤로 왔을 때 다시 보여 줌 (이 창의 뒤로 가기 기록에만 남고 저장하지 않음)
  addEventListener('pageshow', function () {
    var q = history.state && history.state.lamplitQ;
    if (q && !input.value) input.value = q;
    if (input.value.trim()) run();
  });
})();
