// 가족 약 지갑 — 사람별 약 목록. 저장은 이 기기 localStorage('lamplit.wallet.v1')에만.
// 약 이름·성분: drug-adr data/index.json (식약처 허가정보), 겹침: data/interactions.json (식약처 DUR)
// 가족에게 보내기: 목록을 주소의 # 뒤에 압축해 담는다 (# 뒷부분은 서버로 전송되지 않음).
(function () {
  'use strict';
  var root = document.getElementById('wallet');
  if (!root) return;
  var BASE = root.getAttribute('data-base');
  var PORTAL = root.getAttribute('data-portal');
  var KEY = 'lamplit.wallet.v1';

  var WHEN = [['am', '아침'], ['noon', '점심'], ['pm', '저녁'], ['bed', '자기 전'], ['prn', '필요할 때']];
  var WHEN_NAME = {}; WHEN.forEach(function (w) { WHEN_NAME[w[0]] = w[1]; });
  var QUICK = ['어머니', '아버지', '나'];

  // ---------- 작은 도구 ----------
  function $(sel, el) { return (el || document).querySelector(sel); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function ymd(s) { if (!s) return ''; var p = s.split('-'); return +p[0] + '년 ' + +p[1] + '월 ' + +p[2] + '일'; }
  function norm(s) { return String(s || '').toLowerCase().replace(/[\s\-.\/·,()\[\]]/g, ''); }
  // "노바스크정 5mg", "타이레놀8시간이알서방정650밀리그램" → 앞부분 이름만
  function stripName(s) {
    var t = norm(s).replace(/\d.*$/, '');
    return t.replace(/(서방정|연질캡슐|경질캡슐|필름코팅정|장용정|구강붕해정|정|캡슐|캅셀|캡셀|시럽|현탁액|액|산|과립|패치|주)$/, '') || t;
  }
  function josa(word, a, b) { // 받침 있으면 a, 없으면 b
    var c = String(word).charCodeAt(String(word).length - 1);
    if (c < 0xac00 || c > 0xd7a3) return b;
    return (c - 0xac00) % 28 ? a : b;
  }

  // ---------- 저장 ----------
  var W = load();
  function load() {
    try { var d = JSON.parse(localStorage.getItem(KEY)); if (d && d.people) return d; } catch (e) {}
    return { v: 1, people: [], cur: null };
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(W)); return true; }
    catch (e) { toast('이 기기에 저장하지 못했어요. 사생활 보호(시크릿) 창이면 일반 창에서 열어 주세요.'); return false; }
  }
  function person(id) { return W.people.filter(function (p) { return p.id === id; })[0] || null; }
  function cur() { return person(W.cur) || W.people[0] || null; }
  function touch(p) { p.updated = today(); }

  // ---------- 자료 (필요할 때만 받기) ----------
  var D = null, DP = null, IX = null, IXP = null, BRIEF = null;
  function getJSON(name) { return fetch(BASE + name).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function loadDrugs() {
    if (!DP) DP = Promise.all([getJSON('index.json'), getJSON('brief.json').catch(function () { return {}; })]).then(function (r) {
      var d = r[0], byId = {};
      d.drugs.forEach(function (x) { byId[x.id] = x; });
      var prods = Object.keys(d.products || {}).map(function (n) { return { name: n, n: norm(n), ids: d.products[n], form: (d.pform || {})[n] || '' }; });
      D = { byId: byId, drugs: d.drugs, prods: prods, version: d.version };
      BRIEF = r[1] || {};
      return D;
    }).catch(function (e) { DP = null; throw e; });
    return DP;
  }
  function loadIx() {
    if (!IXP) IXP = getJSON('interactions.json').then(function (d) {
      var pair = {};
      d.taboo.forEach(function (t) { pair[t[0] < t[1] ? t[0] + '|' + t[1] : t[1] + '|' + t[0]] = t[2]; });
      d.pair = pair; IX = d; return d;
    }).catch(function (e) { IXP = null; throw e; });
    return IXP;
  }
  function ingName(id, m) {
    if (m && m.ing && m.ing[id]) return m.ing[id];
    if (D && D.byId[id]) return D.byId[id].ko || D.byId[id].en || id;
    return id;
  }

  // ---------- 겹치는 약 찾기 (한 사람 안에서, 서로 다른 약 사이) ----------
  function findIssues(p) {
    var out = { same: [], taboo: [], efcy: [], care: [] };
    var meds = p.meds.filter(function (m) { return m.ids && m.ids.length; });
    // 1) 같은 성분이 두 약에
    var by = {};
    meds.forEach(function (m) { m.ids.forEach(function (id) { (by[id] = by[id] || []).push(m); }); });
    Object.keys(by).forEach(function (id) { if (by[id].length > 1) out.same.push({ id: id, meds: by[id] }); });
    out.care = window.LamplitCaution ? LamplitCaution(meds) : [];
    if (!IX) return out;
    // 2) 병용금기
    for (var i = 0; i < meds.length; i++) for (var j = i + 1; j < meds.length; j++) {
      meds[i].ids.forEach(function (x) {
        meds[j].ids.forEach(function (y) {
          if (x === y) return;
          var r = IX.pair[x < y ? x + '|' + y : y + '|' + x];
          if (r) out.taboo.push({ a: meds[i], b: meds[j], x: x, y: y, why: r.map(function (k) { return IX.reasons[k]; }).filter(Boolean) });
        });
      });
    }
    // 3) 효능군 중복: 같은 효능군 성분이 서로 다른 약 2개 이상에
    IX.efcy.forEach(function (g) {
      var hit = meds.filter(function (m) { return m.ids.some(function (id) { return g.ids.indexOf(id) >= 0; }); });
      var kinds = {};
      hit.forEach(function (m) { m.ids.forEach(function (id) { if (g.ids.indexOf(id) >= 0) kinds[id] = 1; }); });
      // 같은 성분 하나뿐이면 위 '같은 성분이 두 번'과 같은 이야기이므로 빼기
      if (hit.length > 1 && Object.keys(kinds).length > 1) out.efcy.push({ name: g.name.split('(')[0].trim(), meds: hit });
    });
    return out;
  }
  function issueCount(o) { return o.same.length + o.taboo.length + o.efcy.length + o.care.length; }
  function involves(o, m) {
    var has = function (arr) { return arr.indexOf(m) >= 0; };
    return o.same.some(function (s) { return has(s.meds); }) || o.taboo.some(function (t) { return t.a === m || t.b === m; }) || o.efcy.some(function (g) { return has(g.meds); }) || o.care.some(function (c) { return has(c.items); });
  }

  // ---------- 화면 ----------
  var adding = null; // 고르는 중인 약 {name, ids, ing, cls, edit}
  function render() {
    var p = cur();
    if (!p) { renderStart(); return; }
    W.cur = p.id;
    var tabs = W.people.map(function (x) {
      return '<button type="button" role="tab" class="w-tab" data-p="' + esc(x.id) + '" aria-selected="' + (x.id === p.id) + '">' + esc(x.name) + ' <small>' + x.meds.length + '</small></button>';
    }).join('') + '<button type="button" class="w-tab add" data-act="addperson">＋ 사람 추가</button>';

    var meds = p.meds.map(function (m, i) { return medItem(p, m, i); }).join('');
    root.innerHTML =
      '<div class="w-tabs" role="tablist" aria-label="누구의 약">' + tabs + '</div>' +
      '<section class="w-person" aria-labelledby="w-title">' +
      '<div class="w-head"><h2 id="w-title">' + esc(p.name) + '의 약 <small>' + p.meds.length + '개' + (p.updated ? ' · ' + ymd(p.updated) + ' 고침' : '') + '</small></h2>' +
      '<div class="w-actions">' +
      '<button type="button" class="btn" data-act="show"' + (p.meds.length ? '' : ' disabled') + '>진료실에서 보여 주기</button>' +
      '<button type="button" class="btn ghost" data-act="send"' + (p.meds.length ? '' : ' disabled') + '>가족에게 보내기</button>' +
      '</div></div>' +
      '<div id="w-check" class="w-check" aria-live="polite"></div>' +
      addForm(p) +
      (p.meds.length ? '<ol class="w-list">' + meds + '</ol>' : '<p class="w-empty">아직 적은 약이 없어요. 약봉투나 약 상자에 적힌 이름을 위 칸에 적어 보세요.</p>') +
      '<details class="w-more"><summary>이름 바꾸기 · 백업 · 지우기</summary>' +
      '<div class="w-morebody">' +
      '<button type="button" class="btn ghost" data-act="rename">‘' + esc(p.name) + '’ 이름 바꾸기</button>' +
      '<button type="button" class="btn ghost" data-act="backup">모든 사람 백업 파일로 저장</button>' +
      '<label class="btn ghost w-file">백업 파일 불러오기<input type="file" accept=".json,application/json" data-act="restore" hidden></label>' +
      '<button type="button" class="btn ghost danger" data-act="delperson">‘' + esc(p.name) + '’ 목록 지우기</button>' +
      '<p class="hint">휴대폰을 바꾸거나 브라우저 기록을 지우면 목록이 사라져요. 가끔 백업 파일로 저장하거나, 가족에게 보내 두세요.</p>' +
      '</div></details>' +
      '</section>';
    renderCheck(p);
  }

  function medItem(p, m, i) {
    var ing = (m.ids || []).map(function (id) { return ingName(id, m); });
    var when = (m.when || []).map(function (w) { return '<span class="w-when">' + esc(WHEN_NAME[w] || w) + '</span>'; }).join('');
    var info = m.ids && m.ids.length
      ? (m.ids.length === 1 ? '<a href="' + PORTAL + '?id=' + encodeURIComponent(m.ids[0]) + '">부작용 보기 →</a>'
        : '<a href="' + PORTAL + '?p=' + encodeURIComponent(m.pname || m.name) + '">부작용 보기 →</a>')
      : '';
    return '<li class="w-med" data-i="' + i + '">' +
      '<div class="w-medmain"><b class="w-name">' + esc(m.name) + '</b>' +
      (m.cls ? '<span class="w-cls">' + esc(m.cls) + '</span>' : '') +
      (ing.length ? '<small class="w-ing">성분 ' + esc(ing.join(' + ')) + '</small>' : '<small class="w-ing nodata">자료에 없는 이름이라 겹치는 약 확인이 안 돼요</small>') +
      (when ? '<div class="w-whens">' + when + '</div>' : '') +
      (m.memo ? '<p class="w-memo">' + esc(m.memo) + '</p>' : '') +
      '</div>' +
      '<div class="w-medbtn">' + info +
      '<button type="button" class="linkbtn" data-act="edit" data-i="' + i + '">고치기</button>' +
      '<button type="button" class="linkbtn" data-act="del" data-i="' + i + '">빼기</button></div>' +
      '</li>';
  }

  function addForm(p) {
    var a = adding;
    if (a && a.pid === p.id && a.picked) {
      var whens = WHEN.map(function (w) {
        var on = a.when.indexOf(w[0]) >= 0;
        return '<button type="button" class="w-chip" data-when="' + w[0] + '" aria-pressed="' + on + '">' + w[1] + '</button>';
      }).join('');
      return '<form class="w-add step2" id="w-add2">' +
        '<p class="w-picked"><b>' + esc(a.name) + '</b>' + (a.ids.length ? ' <small>성분 ' + esc(a.ids.map(function (id) { return ingName(id, a); }).join(' + ')) + '</small>' : ' <small>자료에 없는 이름 — 그대로 적어 둘게요</small>') + '</p>' +
        '<fieldset><legend>언제 먹나요? <small>(여러 개 고를 수 있어요)</small></legend><div class="w-chips">' + whens + '</div></fieldset>' +
        '<label class="w-lbl" for="w-memo">메모 <small>(무엇 때문에, 어느 병원, 몇 알 — 비워 둬도 돼요)</small></label>' +
        '<input id="w-memo" class="w-input" maxlength="80" autocomplete="off" value="' + esc(a.memo || '') + '" placeholder="예: 혈압약, ○○내과, 아침 1알">' +
        '<div class="w-row"><button type="submit" class="btn">' + (a.edit != null ? '고친 내용 저장' : esc(p.name) + '의 약에 넣기') + '</button>' +
        '<button type="button" class="btn ghost" data-act="cancel">취소</button></div>' +
        '</form>';
    }
    return '<form class="w-add" id="w-add" autocomplete="off" role="search">' +
      '<label class="w-lbl" for="w-q"><b>새 약 넣기</b> <small>약봉투나 약 상자에 적힌 이름을 적으세요 (예: 노바스크, 타이레놀)</small></label>' +
      '<div class="w-qrow"><input id="w-q" class="w-input" type="search" enterkeyhint="search" placeholder="약 이름" aria-autocomplete="list" aria-controls="w-sugg">' +
      '<button type="submit" class="btn">찾기</button></div>' +
      '<div id="w-sugg" class="w-sugg" role="listbox" hidden></div>' +
      '<p class="w-bagl"><a href="../read/">📷 약봉투 사진으로 한 번에 넣기 →</a></p>' +
      '</form>';
  }

  function renderCheck(p) {
    var box = $('#w-check');
    if (!box) return;
    var withIds = p.meds.filter(function (m) { return m.ids && m.ids.length; }).length;
    if (withIds < 2) { box.innerHTML = p.meds.length ? '<p class="w-ok quiet">약이 두 개 이상이면 겹치는 약을 자동으로 확인해요.</p>' : ''; return; }
    if (!IX) {
      box.innerHTML = '<p class="w-ok quiet">겹치는 약 확인 자료를 받는 중…</p>';
      loadIx().then(function () { if (cur() === p) renderCheck(p); }, function () { box.innerHTML = '<p class="w-ok quiet">확인 자료를 받지 못했어요. 인터넷 연결을 확인해 주세요.</p>'; });
      return;
    }
    var o = findIssues(p), n = issueCount(o);
    if (!n) {
      box.innerHTML = '<div class="w-ok"><b>확인한 목록에는 겹치는 약이 없어요</b><small>안전하다는 뜻은 아니에요. 식약처 DUR 자료 기준(' + esc(IX.version) + '). 자료에 없는 약은 확인되지 않으니, 새 약을 받을 때는 이 목록을 의사·약사에게 보여 주세요.</small></div>';
      return;
    }
    var li = [];
    o.same.forEach(function (s) {
      li.push('<li><b>같은 성분이 두 번</b> — ' + s.meds.map(function (m) { return '<b>' + esc(m.name) + '</b>'; }).join(', ') + '에 모두 <b>' + esc(ingName(s.id, s.meds[0])) + '</b>' + josa(ingName(s.id, s.meds[0]), '이', '가') + ' 들어 있어요. 같은 약을 두 번 먹는 셈일 수 있어요.</li>');
    });
    o.taboo.forEach(function (t) {
      li.push('<li><b>함께 쓰지 않도록 정한 조합</b> — <b>' + esc(t.a.name) + '</b> + <b>' + esc(t.b.name) + '</b>' + (t.why.length ? '<small>' + esc(t.why.join(' · ')) + '</small>' : '') + '</li>');
    });
    o.care.forEach(function (c) {
      li.push('<li><b>' + esc(c.name) + '</b> — ' + c.items.map(function (m) { return '<b>' + esc(m.name) + '</b>'; }).join(', ') + '<small>' + esc(c.why) + '</small></li>');
    });
    o.efcy.forEach(function (g) {
      li.push('<li><b>비슷한 작용의 약이 여러 개</b> — ' + g.meds.map(function (m) { return '<b>' + esc(m.name) + '</b>'; }).join(', ') + '<small>' + esc(g.name) + '</small></li>');
    });
    box.innerHTML = '<div class="w-warn"><p class="w-warnhead">의사·약사에게 확인해 볼 것 <b>' + n + '가지</b></p><ul>' + li.join('') + '</ul>' +
      '<p class="w-warnfoot">일부러 함께 처방하는 경우도 있어요. <b>스스로 약을 끊거나 줄이지 말고</b>, 다음 진료나 약국에서 이 화면을 보여 주고 물어보세요. (식약처 DUR 자료 ' + esc(IX.version) + ')</p></div>';
  }

  function renderStart() {
    root.innerHTML = '<section class="w-start">' +
      '<h2>누구의 약부터 적을까요?</h2>' +
      '<div class="w-quick">' + QUICK.map(function (n) { return '<button type="button" class="btn ghost" data-new="' + esc(n) + '">' + esc(n) + '</button>'; }).join('') +
      '<button type="button" class="btn ghost" data-act="addperson">직접 적기</button></div>' +
      '<ol class="w-how"><li><b>약 이름을 적으면</b> 성분과 무슨 약인지 찾아 드려요.</li><li><b>약이 두 개 이상이면</b> 같은 성분이나 함께 쓰지 않는 약이 있는지 바로 확인해요.</li><li><b>진료실에서는</b> 큰 글씨 화면으로 보여 주고, <b>가족에게는</b> 카카오톡 링크로 보내요.</li></ol>' +
      '<label class="btn ghost w-file">백업 파일 불러오기<input type="file" accept=".json,application/json" data-act="restore" hidden></label>' +
      '</section>';
  }

  // ---------- 약 찾기 ----------
  var hits = [], hi = 0;
  function search(q, show) {
    var sg = $('#w-sugg');
    if (!sg) return;
    var raw = norm(q), t = stripName(q);
    if (!raw) { sg.hidden = true; return; }
    if (!D) {
      sg.innerHTML = '<div class="w-sg-msg">약 이름 자료를 받는 중…</div>'; sg.hidden = false;
      loadDrugs().then(function () { var i = $('#w-q'); if (i && i.value === q) search(q, show); },
        function () { sg.innerHTML = '<div class="w-sg-msg">약 이름 자료를 받지 못했어요. 인터넷 연결을 확인해 주세요.</div>'; });
      return;
    }
    var seen = {};
    var pr = D.prods.filter(function (p) { return p.n === raw || p.n === t || (t.length >= 2 && p.n.indexOf(t) === 0) || (t.length >= 3 && p.n.indexOf(t) > 0); });
    pr.sort(function (a, b) { return (a.n === t || a.n === raw ? 0 : 1) - (b.n === t || b.n === raw ? 0 : 1) || a.n.length - b.n.length; });
    var out = pr.slice(0, 8).map(function (p) {
      seen[p.ids.join(',')] = 1;
      return { name: p.name, pname: p.name, ids: p.ids, sub: p.ids.map(function (id) { return ingName(id); }).join(' + '), form: p.form };
    });
    D.drugs.forEach(function (d) {
      if (out.length >= 12) return;
      if ([d.ko, d.en, d.brand].some(function (x) { return x && norm(x).indexOf(t || raw) >= 0; }) && !seen[d.id]) {
        out.push({ name: d.ko || d.en, ids: [d.id], sub: '성분 이름' + (d.brand ? ' · 대표 제품 ' + d.brand : ''), form: (d.form || []).join('·') });
      }
    });
    hits = out; hi = 0;
    var free = '<button type="button" role="option" class="w-sg free" data-free="1"><span>‘' + esc(q.trim()) + '’ 그대로 적기</span><small>목록에 없을 때 (겹치는 약 확인은 안 돼요)</small></button>';
    sg.innerHTML = (out.length ? out.map(function (h, i) {
      return '<button type="button" role="option" class="w-sg' + (i === hi ? ' on' : '') + '" data-h="' + i + '"><span>' + esc(h.name) + (h.form && h.form !== '경구' ? ' <em>' + esc(h.form.replace('경구', '먹는 약')) + '</em>' : '') + '</span><small>' + esc(h.sub) + '</small></button>';
    }).join('') : '<div class="w-sg-msg">‘' + esc(q.trim()) + '’' + josa(q.trim(), '과', '와') + ' 맞는 약을 찾지 못했어요. 약봉투의 이름 앞부분만 적어 보세요.</div>') + free;
    sg.hidden = false;
  }

  function pick(h) {
    var p = cur(), ing = {}, cls = '';
    h.ids.forEach(function (id) { ing[id] = ingName(id); });
    if (h.ids.length === 1 && BRIEF && BRIEF[h.ids[0]]) cls = BRIEF[h.ids[0]][0] || '';
    else if (h.ids.length > 1) cls = '복합제';
    adding = { pid: p.id, picked: true, name: h.name, pname: h.pname || '', ids: h.ids.slice(), ing: ing, cls: cls, when: [], memo: '' };
    render();
    var c = $('.w-chip'); if (c) c.focus();
  }

  function commit() {
    var p = cur(), a = adding;
    if (!p || !a) return;
    var memo = ($('#w-memo') || {}).value || '';
    var m = { id: a.mid || uid(), name: a.name, pname: a.pname || undefined, ids: a.ids, ing: a.ing, cls: a.cls || undefined, when: a.when, memo: memo.trim() || undefined, added: a.added || today() };
    var before = IX ? findIssues(p) : null;
    if (a.edit != null) p.meds[a.edit] = m; else p.meds.push(m);
    touch(p); adding = null; save(); render();
    if (a.edit == null) {
      if (IX && m.ids.length) {
        var o = findIssues(p);
        if (involves(o, m) && issueCount(o) > (before ? issueCount(before) : 0)) toast('‘' + m.name + '’' + josa(m.name, '과', '와') + ' 겹치는 약이 있어요. 위의 확인 목록을 보세요.', true);
        else toast('‘' + m.name + '’' + josa(m.name, '을', '를') + ' 넣었어요.');
      } else toast('‘' + m.name + '’' + josa(m.name, '을', '를') + ' 넣었어요.');
    } else toast('고쳤어요.');
    var q = $('#w-q'); if (q && a.edit == null) q.focus();
  }

  // ---------- 사람 ----------
  function addPerson(name) {
    name = String(name || '').trim().slice(0, 12);
    if (!name) return;
    var p = { id: uid(), name: name, meds: [], updated: today() };
    W.people.push(p); W.cur = p.id; save(); render();
    var q = $('#w-q'); if (q) q.focus();
  }

  // ---------- 다이얼로그 (이름 적기·확인) ----------
  function ask(opts) {
    return new Promise(function (resolve) {
      var dlg = document.createElement('div');
      dlg.className = 'w-modal'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-labelledby', 'w-mt');
      dlg.innerHTML = '<form class="w-modalbox"><h2 id="w-mt">' + esc(opts.title) + '</h2>' + (opts.body || '') +
        (opts.input != null ? '<input class="w-input" maxlength="12" value="' + esc(opts.input) + '" placeholder="' + esc(opts.placeholder || '') + '" aria-label="' + esc(opts.title) + '">' : '') +
        '<div class="w-row">' + (opts.buttons || [['ok', '확인']]).map(function (b, i) { return '<button type="' + (i === 0 ? 'submit' : 'button') + '" class="btn' + (i ? ' ghost' : '') + (b[2] ? ' ' + b[2] : '') + '" value="' + b[0] + '">' + esc(b[1]) + '</button>'; }).join('') +
        '<button type="button" class="btn ghost" value="">취소</button></div></form>';
      var last = document.activeElement;
      document.body.appendChild(dlg);
      var inp = $('input', dlg), form = $('form', dlg);
      (inp || $('button', dlg)).focus();
      function done(v) { dlg.remove(); if (last && last.focus) last.focus(); resolve(v); }
      form.addEventListener('submit', function (e) { e.preventDefault(); done(inp ? { v: form.querySelector('button[type=submit]').value, text: inp.value } : form.querySelector('button[type=submit]').value); });
      dlg.addEventListener('click', function (e) {
        var b = e.target.closest('button[type=button]');
        if (b) done(b.value ? (inp ? { v: b.value, text: inp.value } : b.value) : null);
        else if (e.target === dlg) done(null);
      });
      dlg.addEventListener('keydown', function (e) { if (e.key === 'Escape') done(null); });
    });
  }

  // ---------- 진료실에서 보여 주기 ----------
  function showMode() {
    var p = cur(); if (!p || !p.meds.length) return;
    var o = IX ? findIssues(p) : null;
    var ov = document.createElement('div');
    ov.className = 'w-show'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', p.name + '의 약 목록');
    var rows = p.meds.map(function (m) {
      var ing = (m.ids || []).map(function (id) { return ingName(id, m); }).join(' + ');
      return '<tr><td><b>' + esc(m.name) + '</b>' + (ing ? '<small>' + esc(ing) + '</small>' : '') + '</td><td>' + esc((m.when || []).map(function (w) { return WHEN_NAME[w]; }).join(', ')) + '</td><td>' + esc(m.memo || '') + '</td></tr>';
    }).join('');
    ov.innerHTML = '<div class="w-showbox" id="w-showbox">' +
      '<div class="w-showtop no-print"><button type="button" class="btn" data-x="read">🔊 읽어주기</button><button type="button" class="btn ghost" data-x="print">인쇄</button><button type="button" class="btn ghost" data-x="close">닫기 ✕</button></div>' +
      '<h2>' + esc(p.name) + '의 약 <small>' + p.meds.length + '개 · ' + ymd(p.updated || today()) + ' 기준</small></h2>' +
      '<table class="w-showtbl"><thead><tr><th>약 이름 · 성분</th><th>언제</th><th>메모</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      (o && issueCount(o) ? '<p class="w-showwarn">겹칠 수 있는 약 ' + issueCount(o) + '가지가 있어요. 확인 부탁드립니다.</p>' : '') +
      '<p class="w-showfoot">램플릿 가족 약 지갑 · lamplit.kr</p></div>';
    var last = document.activeElement;
    document.body.appendChild(ov); document.documentElement.classList.add('w-noscroll');
    $('[data-x=close]', ov).focus();
    function close() { if ('speechSynthesis' in window) speechSynthesis.cancel(); ov.remove(); document.documentElement.classList.remove('w-noscroll'); if (last && last.focus) last.focus(); }
    ov.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    ov.addEventListener('click', function (e) {
      var b = e.target.closest('[data-x]'); if (!b) return;
      var x = b.getAttribute('data-x');
      if (x === 'close') close();
      else if (x === 'print') window.print();
      else if (x === 'read') {
        if (!('speechSynthesis' in window)) { toast('이 기기에서는 읽어주기를 쓸 수 없어요.'); return; }
        if (speechSynthesis.speaking) { speechSynthesis.cancel(); b.textContent = '🔊 읽어주기'; return; }
        var text = p.name + '의 약, ' + p.meds.length + '개. ' + p.meds.map(function (m, i) {
          return (i + 1) + '번, ' + m.name + '. ' + ((m.when || []).length ? (m.when.map(function (w) { return WHEN_NAME[w]; }).join(', ') + '에 먹어요. ') : '') + (m.memo ? m.memo + '.' : '');
        }).join(' ');
        var u = new SpeechSynthesisUtterance(text); u.lang = 'ko-KR'; u.rate = 0.85;
        u.onend = function () { b.textContent = '🔊 읽어주기'; };
        speechSynthesis.speak(u); b.textContent = '■ 그만 읽기';
      }
    });
  }

  // ---------- 가족에게 보내기 (주소 # 뒤에 담기) ----------
  function b64u(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64u(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function streamBytes(bytes, ts) { return new Response(new Blob([bytes]).stream().pipeThrough(ts)).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
  function pack(p) {
    var data = { v: 1, t: today(), p: { id: p.id, n: p.name, u: p.updated, m: p.meds.map(function (m) { return [m.name, m.ids || [], m.when || [], m.memo || '', m.cls || '', m.ing || {}, m.pname || '']; }) } };
    var bytes = new TextEncoder().encode(JSON.stringify(data));
    if (typeof CompressionStream === 'function') return streamBytes(bytes, new CompressionStream('deflate-raw')).then(function (z) { return 'z' + b64u(z); });
    return Promise.resolve('j' + b64u(bytes));
  }
  function unpack(s) {
    var kind = s[0], bytes = unb64u(s.slice(1));
    var p = kind === 'z' ? (typeof DecompressionStream === 'function' ? streamBytes(bytes, new DecompressionStream('deflate-raw')) : Promise.reject(new Error('old'))) : Promise.resolve(bytes);
    return p.then(function (b) {
      var d = JSON.parse(new TextDecoder().decode(b));
      if (!d || !d.p || !Array.isArray(d.p.m)) throw new Error('bad');
      return {
        sent: d.t, person: {
          id: String(d.p.id || uid()), name: String(d.p.n || '가족').slice(0, 12), updated: d.p.u || d.t,
          meds: d.p.m.slice(0, 60).map(function (r) {
            return { id: uid(), name: String(r[0] || '').slice(0, 60), ids: (r[1] || []).map(String).slice(0, 8), when: (r[2] || []).filter(function (w) { return WHEN_NAME[w]; }), memo: String(r[3] || '').slice(0, 80) || undefined, cls: String(r[4] || '') || undefined, ing: r[5] && typeof r[5] === 'object' ? r[5] : {}, pname: r[6] || undefined, added: d.t };
          }).filter(function (m) { return m.name; })
        }
      };
    });
  }
  function send() {
    var p = cur(); if (!p || !p.meds.length) return;
    pack(p).then(function (code) {
      var url = location.origin + location.pathname + '#w=' + code;
      var text = p.name + '의 약 목록 (' + p.meds.length + '개, ' + ymd(p.updated || today()) + ')을 보내요. 링크를 누르면 램플릿 가족 약 지갑에서 볼 수 있어요.';
      ask({
        title: p.name + '의 약 목록 보내기',
        body: '<p>이 링크에 <b>' + esc(p.name) + '의 약 ' + p.meds.length + '개</b>가 담겨요. 받은 가족이 누르면 자기 휴대폰의 가족 약 지갑에 저장할 수 있어요.</p>' +
          '<p class="hint">링크는 램플릿 서버를 거치지 않지만, 카카오톡·문자 같은 메신저에는 남아요. 믿을 수 있는 가족에게만 보내세요. 약이 바뀌면 다시 보내 주세요.</p>',
        buttons: navigator.share ? [['share', '카카오톡·문자로 보내기'], ['copy', '링크 복사']] : [['copy', '링크 복사']]
      }).then(function (v) {
        if (v === 'share') navigator.share({ title: '램플릿 가족 약 지갑', text: text, url: url }).catch(function () {});
        else if (v === 'copy') copy(text + '\n' + url);
      });
    });
  }
  function copy(t) {
    (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('복사했어요. 카카오톡이나 문자에 붙여 넣으세요.'); }, function () {
      var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('복사했어요. 카카오톡이나 문자에 붙여 넣으세요.'); } catch (e) { toast('복사하지 못했어요.'); }
      ta.remove();
    });
  }
  function receive() {
    var m = location.hash.match(/^#w=([A-Za-z0-9_-]+)$/);
    if (!m) return;
    unpack(m[1]).then(function (r) {
      var inc = r.person, same = person(inc.id);
      var list = '<ul class="w-recv">' + inc.meds.map(function (x) { return '<li><b>' + esc(x.name) + '</b>' + (x.when && x.when.length ? ' <small>' + esc(x.when.map(function (w) { return WHEN_NAME[w]; }).join(', ')) + '</small>' : '') + '</li>'; }).join('') + '</ul>';
      var buttons = same ? [['replace', '받은 내용으로 바꾸기'], ['new', '따로 저장']] : [['new', '내 지갑에 저장']];
      return ask({
        title: '‘' + inc.name + '’의 약 ' + inc.meds.length + '개를 받았어요',
        body: '<p class="hint">' + (r.sent ? ymd(r.sent) + '에 보낸 목록' : '') + (same ? ' · 이미 ‘' + esc(same.name) + '’ 목록이 있어요 (' + same.meds.length + '개, ' + ymd(same.updated) + ' 고침)' : '') + '</p>' + list,
        buttons: buttons
      }).then(function (v) {
        if (v === 'replace') { same.meds = inc.meds; same.updated = inc.updated; W.cur = same.id; }
        else if (v === 'new') { if (same) inc.id = uid(); W.people.push(inc); W.cur = inc.id; }
        history.replaceState(null, '', location.pathname + location.search);
        if (v) { save(); toast('저장했어요.'); }
        render();
      });
    }).catch(function (e) {
      history.replaceState(null, '', location.pathname + location.search);
      toast(e && e.message === 'old' ? '이 브라우저가 오래되어 받은 목록을 열 수 없어요. 크롬이나 삼성 인터넷 최신판으로 열어 주세요.' : '받은 링크가 잘렸거나 잘못되었어요. 다시 보내 달라고 해 주세요.', true);
    });
  }

  // ---------- 백업 ----------
  function backup() {
    var blob = new Blob([JSON.stringify({ lamplit: 'wallet', v: 1, saved: today(), people: W.people }, null, 1)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'lamplit-가족약지갑-' + today() + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast('백업 파일을 저장했어요.');
  }
  function restore(file) {
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var d = JSON.parse(fr.result);
        if (!d || d.lamplit !== 'wallet' || !Array.isArray(d.people)) throw 0;
        var n = 0;
        d.people.forEach(function (p) {
          if (!p || !p.name || !Array.isArray(p.meds)) return;
          var ex = person(p.id);
          if (ex) { ex.meds = p.meds; ex.name = p.name; ex.updated = p.updated; } else W.people.push(p);
          n++;
        });
        if (!W.cur && W.people[0]) W.cur = W.people[0].id;
        save(); render(); toast(n + '명의 목록을 불러왔어요.');
      } catch (e) { toast('램플릿 가족 약 지갑 백업 파일이 아니에요.', true); }
    };
    fr.readAsText(file);
  }

  // ---------- 알림 ----------
  var toastEl = null, toastT = null;
  function toast(msg, warn) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'w-toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.toggle('warn', !!warn); toastEl.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, warn ? 6000 : 3000);
  }

  // ---------- 이벤트 ----------
  var qT = null;
  root.addEventListener('input', function (e) {
    if (e.target.id === 'w-q') { var v = e.target.value; clearTimeout(qT); qT = setTimeout(function () { search(v); }, 120); }
  });
  root.addEventListener('focusin', function (e) { if (e.target.id === 'w-q' && !DP) loadDrugs().catch(function () {}); });
  root.addEventListener('keydown', function (e) {
    if (e.target.id !== 'w-q') return;
    var sg = $('#w-sugg'); if (!sg || sg.hidden) return;
    var opts = sg.querySelectorAll('.w-sg');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      hi = Math.max(0, Math.min(opts.length - 1, hi + (e.key === 'ArrowDown' ? 1 : -1)));
      opts.forEach(function (o, i) { o.classList.toggle('on', i === hi); }); e.preventDefault();
    } else if (e.key === 'Escape') sg.hidden = true;
  });
  root.addEventListener('submit', function (e) {
    e.preventDefault();
    if (e.target.id === 'w-add') {
      var q = $('#w-q'), sg = $('#w-sugg');
      if (sg && !sg.hidden) { var o = sg.querySelectorAll('.w-sg')[hi]; if (o) { o.click(); return; } }
      if (q && q.value.trim()) search(q.value);
    } else if (e.target.id === 'w-add2') commit();
  });
  root.addEventListener('change', function (e) {
    if (e.target.getAttribute('data-act') === 'restore' && e.target.files[0]) restore(e.target.files[0]);
  });
  root.addEventListener('click', function (e) {
    var t = e.target.closest('button,[data-act]');
    if (!t || !root.contains(t)) return;
    var p = cur(), act = t.getAttribute('data-act');
    if (t.hasAttribute('data-p')) { W.cur = t.getAttribute('data-p'); adding = null; save(); render(); return; }
    if (t.hasAttribute('data-new')) { addPerson(t.getAttribute('data-new')); return; }
    if (t.hasAttribute('data-h')) { pick(hits[+t.getAttribute('data-h')]); return; }
    if (t.hasAttribute('data-free')) { var q = $('#w-q'); pick({ name: q.value.trim().slice(0, 60), ids: [] }); return; }
    if (t.hasAttribute('data-when') && adding) {
      var w = t.getAttribute('data-when'), k = adding.when.indexOf(w);
      if (k >= 0) adding.when.splice(k, 1); else adding.when.push(w);
      t.setAttribute('aria-pressed', k < 0); return;
    }
    switch (act) {
      case 'addperson':
        ask({ title: '누구의 약인가요?', input: '', placeholder: '예: 어머니, 아버지, 할머니', buttons: [['ok', '추가']] }).then(function (r) { if (r && r.text.trim()) addPerson(r.text); });
        break;
      case 'show': showMode(); break;
      case 'send': send(); break;
      case 'cancel': adding = null; render(); break;
      case 'edit':
        var m = p.meds[+t.getAttribute('data-i')];
        adding = { pid: p.id, picked: true, edit: +t.getAttribute('data-i'), mid: m.id, added: m.added, name: m.name, pname: m.pname, ids: (m.ids || []).slice(), ing: m.ing || {}, cls: m.cls, when: (m.when || []).slice(), memo: m.memo || '' };
        render(); var f = $('#w-add2'); if (f) f.scrollIntoView({ block: 'center' });
        break;
      case 'del':
        var dm = p.meds[+t.getAttribute('data-i')];
        ask({ title: '‘' + dm.name + '’' + josa(dm.name, '을', '를') + ' 목록에서 뺄까요?', buttons: [['ok', '빼기', 'danger']] }).then(function (v) {
          if (v !== 'ok') return; p.meds.splice(p.meds.indexOf(dm), 1); touch(p); save(); render(); toast('뺐어요.');
        });
        break;
      case 'rename':
        ask({ title: '이름 바꾸기', input: p.name, buttons: [['ok', '바꾸기']] }).then(function (r) { if (r && r.text.trim()) { p.name = r.text.trim().slice(0, 12); save(); render(); } });
        break;
      case 'delperson':
        ask({ title: '‘' + p.name + '’ 목록을 지울까요?', body: '<p>약 ' + p.meds.length + '개가 이 기기에서 지워지고 되돌릴 수 없어요.</p>', buttons: [['ok', '지우기', 'danger']] }).then(function (v) {
          if (v !== 'ok') return; W.people.splice(W.people.indexOf(p), 1); W.cur = W.people[0] ? W.people[0].id : null; adding = null; save(); render();
        });
        break;
      case 'backup': backup(); break;
    }
  });
  document.addEventListener('click', function (e) { var sg = $('#w-sugg'); if (sg && !e.target.closest('.w-add')) sg.hidden = true; });
  window.addEventListener('hashchange', receive);
  window.addEventListener('storage', function (e) { if (e.key === KEY) { W = load(); render(); } });

  render();
  receive();
  if (W.people.some(function (p) { return p.meds.length > 1; })) loadIx().then(function () { var p = cur(); if (p) renderCheck(p); }, function () {});
})();
