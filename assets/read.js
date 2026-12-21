// 약봉투 읽어주기 — 약봉투·약 상자 사진에서 약 이름을 찾아 쉬운 말로 풀고 소리로 읽어 준다.
// 사진은 이 기기 안에서만 글자로 읽고(tesseract.js, 한글 모델) 어디로도 보내지 않으며 저장하지 않는다.
// 약 이름·성분·분류: drug-adr data/index.json, brief.json (식약처 의약품 허가정보)
// 생길 수 있는 증상: drug-adr data/d/<성분>.json (식약처 허가사항 '이상반응')
// 쉬운 말: assets/easy.json (tools/easy.py 에서 만듦, 신경과 전문의 감수)
(function () {
  'use strict';
  var root = document.getElementById('bag');
  if (!root) return;
  var BASE = root.getAttribute('data-base');
  var OCR = root.getAttribute('data-ocr');
  var PORTAL = root.getAttribute('data-portal');
  var EASY_URL = root.getAttribute('data-easy');
  var WKEY = 'lamplit.wallet.v1';
  var CAN_SPEAK = 'speechSynthesis' in window;

  function $(sel, el) { return (el || document).querySelector(sel); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }
  function snorm(s) { return String(s || '').toLowerCase().replace(/[\s\-.\/·,()\[\]]/g, ''); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function josa(word, a, b) { var c = String(word).charCodeAt(String(word).length - 1); if (c < 0xac00 || c > 0xd7a3) return b; return (c - 0xac00) % 28 ? a : b; }

  // ---------- 자료 ----------
  var D = null, BRIEF = {}, EASY = null, DP = null;
  function getJSON(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function loadData() {
    if (!DP) DP = Promise.all([getJSON(BASE + 'index.json'), getJSON(BASE + 'brief.json').catch(function () { return {}; }), getJSON(EASY_URL)]).then(function (r) {
      var d = r[0], byId = {}, pf = d.pform || {};
      d.drugs.forEach(function (x) { byId[x.id] = x; });
      var prods = Object.keys(d.products || {}).map(function (n) { return { name: n, n: norm(n), ids: d.products[n], form: pf[n] ? pf[n].split('·') : null }; });
      D = { byId: byId, drugs: d.drugs, prods: prods, version: d.version };
      BRIEF = r[1] || {}; EASY = r[2];
      return D;
    }).catch(function (e) { DP = null; throw e; });
    return DP;
  }
  var adr = {};
  function loadAdr(id) {
    var d = D.byId[id];
    if (!adr[id]) adr[id] = getJSON(BASE + 'd/' + encodeURIComponent(d.f) + '.json').then(function (x) { return x.adr || {}; }).catch(function () { delete adr[id]; return null; });
    return adr[id];
  }
  function ingName(id) { var d = D && D.byId[id]; return d ? (d.ko || d.en || id) : id; }

  // ---------- 글 속에서 약 이름 찾기 (메디스캔 프로와 같은 규칙) ----------
  // 두 글자 이름은 뒤에 정·캡슐 같은 제형이 붙을 때만 인정 (다른 낱말 속 글자와 헷갈리지 않게)
  var SUF = /^[가-힣]{0,6}?(정|캡슐|캅셀|서방|시럽|산|과립|현탁|액|츄|엘릭서|환|주사|주(?![가-힣])|연고|크림|겔|로션|패취|패치|플라스타|점안|좌제|스프레이|흡입)/;
  function firstHit(t, k, needSuf) {
    var i = t.indexOf(k);
    while (i >= 0) { if (!needSuf || SUF.test(t.slice(i + k.length, i + k.length + 12))) return i; i = t.indexOf(k, i + 1); }
    return -1;
  }
  function findDrugs(text) {
    var t = norm(text), raw = [];
    D.prods.forEach(function (p) {
      if (p.n.length < 2) return;
      var i = firstHit(t, p.n, p.n.length < 3);
      if (i >= 0) raw.push({ name: p.name, pname: p.name, ids: p.ids, at: i, len: p.n.length });
    });
    D.drugs.forEach(function (d) {
      var best = -1, blen = 0;
      [d.ko, d.en, d.brand].filter(Boolean).map(norm).map(function (k) { return k.replace(/\(.*$/, ''); }).forEach(function (k) {
        if (k.length < 2 || (k.length === 2 && !/[가-힣]/.test(k))) return;
        var i = firstHit(t, k, k.length < 3);
        if (i >= 0 && (best < 0 || k.length > blen)) { best = i; blen = k.length; }
      });
      if (best >= 0) raw.push({ name: d.ko || d.en, ids: [d.id], at: best, len: blen, ing: true });
    });
    // 성분이 많은 것·긴 이름 먼저 받고, 이미 받은 약의 성분에 다 들어 있는 것은 빼기 (예: 제품명 + 괄호 속 성분명)
    raw.sort(function (a, b) { return b.ids.length - a.ids.length || (a.ing ? 1 : 0) - (b.ing ? 1 : 0) || b.len - a.len || a.at - b.at; });
    var out = [];
    raw.forEach(function (h) {
      var inside = out.some(function (o) { return h.ids.every(function (id) { return o.ids.indexOf(id) >= 0; }); });
      var covered = out.some(function (o) { return h.at >= o.at && h.at + h.len <= o.at + o.len; });
      if (!inside && !covered) out.push(h);
    });
    out.sort(function (a, b) { return a.at - b.at; });
    return out;
  }

  // ---------- 글자 읽기 (이 기기 안에서) ----------
  var worker = null, prog = function () {};
  function loadScript(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { no(new Error('script')); }; document.head.appendChild(s); }); }
  function ocrWorker() {
    if (!worker) worker = (window.Tesseract ? Promise.resolve() : loadScript(OCR + 'tesseract.min.js')).then(function () {
      return Tesseract.createWorker(['kor'], 1, {
        workerPath: OCR + 'worker.min.js', corePath: OCR, langPath: OCR, gzip: true,
        logger: function (m) { if (m.status === 'recognizing text') prog(Math.round((m.progress || 0) * 100)); }
      });
    });
    worker.catch(function () { worker = null; });
    return worker;
  }
  function decodeImg(file) {
    return (window.createImageBitmap ? createImageBitmap(file, { imageOrientation: 'from-image' }) : Promise.reject()).catch(function () {
      return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = no; im.src = URL.createObjectURL(file); });
    });
  }
  function sized(src, max, grow) {
    var w0 = src.width, h0 = src.height, k0 = max / Math.max(w0, h0), k = grow ? k0 : Math.min(1, k0), c = document.createElement('canvas');
    c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
    var g = c.getContext('2d'); g.filter = 'grayscale(1) contrast(1.3)'; g.drawImage(src, 0, 0, c.width, c.height);
    return c;
  }
  // 빠르게: ① 사진을 처음부터 작게(긴 변 2000px) 풀고 ② 글자 읽기와 약 이름 자료 받기를 동시에 하고
  // ③ 첫 번째 읽기에서 찾은 약을 바로 보여 준 뒤, 표 선 때문에 놓친 줄은 읽는 방식(쪽 배치 3·4·11)과 크기를 바꿔
  // 뒤에서 더 읽어 찾은 약만 덧붙임. 한 번 더 읽어도 새 약이 없으면 그만 읽음
  var PASSES = [['3', 1600], ['4', 2000], ['11', 2000], ['4', 1400]];
  var passNo = 0;
  function decodeSmall(file) {
    // 1200만 화소 사진을 그대로 풀면 휴대폰에서 1~2초 걸려서, 풀 때부터 줄임
    return decodeImg(file).then(function (im) {
      var long = Math.max(im.width, im.height);
      if (long <= 2000 || !window.createImageBitmap) return im;
      var k = 2000 / long;
      return createImageBitmap(im, { resizeWidth: Math.round(im.width * k), resizeHeight: Math.round(im.height * k), resizeQuality: 'high' }).catch(function () { return im; });
    });
  }
  function ocrPhoto(file, dataP, onNew) {
    return Promise.all([ocrWorker(), decodeSmall(file)]).then(function (r) {
      var w = r[0], src = r[1], long = Math.max(src.width, src.height), texts = [], keys = {}, count = 0;
      function step(i) {
        if (i >= PASSES.length) return texts.join('\n\n');
        passNo = i + 1;
        var size = Math.min(PASSES[i][1], Math.max(long * 1.5, 1150));
        return w.setParameters({ tessedit_pageseg_mode: PASSES[i][0] }).then(function () { return w.recognize(sized(src, size, true)); }).then(function (res) {
          var text = (res.data && res.data.text) || '';
          return dataP.then(function () {
            var fresh = findDrugs(text).filter(function (h) { var k = keyOf(h.ids); if (keys[k]) return false; keys[k] = 1; return true; });
            if (fresh.length || !texts.length) texts.push(text);
            count += fresh.length;
            var more = i + 1 < PASSES.length && !(i >= 1 && !fresh.length && count);
            onNew(fresh, more, texts.join('\n\n'));
            return more ? step(i + 1) : texts.join('\n\n');
          });
        });
      }
      return step(0);
    });
  }
  // 사진 찍기를 누르는 순간(카메라가 열려 있는 동안) 글자 읽기 프로그램과 약 이름 자료를 미리 받아 둠
  var warmed = false;
  function warm() {
    if (warmed) return; warmed = true;
    ocrWorker().catch(function () { warmed = false; });
    loadData().catch(function () {});
  }

  // ---------- 쉬운 말 만들기 ----------
  function trimEff(s) {
    s = String(s || '').replace(/^[:\s]+/, '').split(/\s\/\s|…/)[0].replace(/\s+/g, ' ').trim();
    return s.length > 48 ? s.slice(0, 46) + '…' : s;
  }
  function useOf(id) {
    var u = EASY.use[id];
    if (u) return { use: u.use, tip: u.tip || '' };
    var b = BRIEF[id] || [], c = b[0] || '', eff = trimEff(b[1]);
    var cl = EASY.cls[c];
    if (cl && !/^기타의|^따로/.test(c)) return { use: cl, tip: '', eff: eff };
    if (eff) return { use: (cl ? cl + ' — ' : '') + '허가된 쓰임: ' + eff, tip: '', raw: true };
    return { use: cl || '어디에 쓰는 약인지 처방한 의사·약사에게 물어보세요', tip: '' };
  }
  function symOf(ids) {
    return Promise.all(ids.map(loadAdr)).then(function (all) {
      var lv = {}, ok = false;
      all.forEach(function (a) { if (!a) return; ok = true; Object.keys(a).forEach(function (k) { lv[k] = Math.max(lv[k] || 0, a[k][0] || 0); }); });
      var order = Object.keys(EASY.sym);
      var common = Object.keys(lv).filter(function (k) { return EASY.sym[k] && lv[k] >= 3; })
        .sort(function (a, b) { return lv[b] - lv[a] || order.indexOf(a) - order.indexOf(b); }).slice(0, 6).map(function (k) { return EASY.sym[k]; });
      var danger = EASY.danger.filter(function (dg) { return dg[0].some(function (k) { return lv[k]; }); }).slice(0, 3).map(function (dg) { return { text: dg[1], call: dg[2] }; });
      return { ok: ok, common: common, danger: danger };
    });
  }

  // ---------- 상태 ----------
  var found = [];   // {key, name, pname, ids, info:{uses, sym}}
  var lastText = '';
  function keyOf(ids) { return ids.slice().sort().join('+'); }
  function addFound(list) {
    var added = 0;
    list.forEach(function (h) {
      var k = keyOf(h.ids);
      if (found.some(function (f) { return f.key === k; })) return;
      found.push({ key: k, name: h.name, pname: h.pname || '', ids: h.ids.slice(), info: null }); added++;
    });
    return added;
  }

  // ---------- 화면 ----------
  function render(msg) {
    var start =
      '<div class="r-start">' +
      '<label class="btn r-cam">📷 약봉투 사진 찍기<input type="file" accept="image/*" capture="environment" data-act="photo" hidden></label>' +
      '<label class="btn ghost r-cam">🖼 사진 고르기<input type="file" accept="image/*" data-act="photo" hidden></label>' +
      '</div>' +
      '<p class="hint r-tip">약 이름이 적힌 부분이 화면에 꽉 차게, 밝은 곳에서 흔들리지 않게 찍어 주세요.</p>' +
      '<form class="w-add r-add" id="r-add" autocomplete="off" role="search">' +
      '<label class="w-lbl" for="r-q"><b>' + (found.length ? '빠진 약 더하기' : '사진 없이 이름으로 찾기') + '</b> <small>약봉투에 적힌 이름 (예: 노바스크, 타이레놀)</small></label>' +
      '<div class="w-qrow"><input id="r-q" class="w-input" type="search" enterkeyhint="search" placeholder="약 이름" aria-autocomplete="list" aria-controls="r-sugg">' +
      '<button type="submit" class="btn">찾기</button></div>' +
      '<div id="r-sugg" class="w-sugg" role="listbox" hidden></div></form>';
    var status = '<div id="r-status" class="r-status" aria-live="polite">' + (msg || '') + '</div>';
    if (!found.length) { root.innerHTML = start + status; return; }
    var cards = found.map(function (f, i) { return card(f, i); }).join('');
    root.innerHTML = status +
      '<div class="r-head"><h2>약 <b>' + found.length + '</b>개를 찾았어요</h2>' +
      '<div class="w-row">' + (CAN_SPEAK ? '<button type="button" class="btn" data-act="readall">🔊 모두 읽어주기</button>' : '') +
      '<button type="button" class="btn ghost" data-act="wallet">가족 약 지갑에 넣기</button></div>' +
      '<p class="hint">이름이 틀린 약은 ‘이 약이 아니에요’로 빼 주세요. 사진에서 못 찾은 약은 아래에서 이름으로 더할 수 있어요.</p></div>' +
      '<ol class="r-list">' + cards + '</ol>' +
      '<div class="r-more">' + start + '</div>' +
      (lastText ? '<details class="r-raw"><summary>사진에서 읽은 글자 보기</summary><pre>' + esc(lastText) + '</pre></details>' : '') +
      '<p><button type="button" class="btn ghost" data-act="reset">처음부터 다시</button></p>';
    found.forEach(function (f, i) { if (!f.info) fill(f, i); });
  }

  function card(f, i) {
    var ings = f.ids.map(ingName);
    var body = f.info ? cardBody(f) : '<p class="hint">설명을 불러오는 중…</p>';
    return '<li class="r-card" id="r-c' + i + '">' +
      '<div class="r-top"><h3><span class="r-no">' + ('0' + (i + 1)).slice(-2) + '</span>' + esc(f.name) + '</h3>' +
      '<small class="r-ing">성분 ' + esc(ings.join(' + ')) + '</small></div>' +
      '<div class="r-body">' + body + '</div>' +
      '<div class="r-btns">' + (CAN_SPEAK ? '<button type="button" class="btn ghost r-say" data-act="say" data-i="' + i + '">🔊 이 약 읽기</button>' : '') +
      '<a class="linkbtn" href="' + PORTAL + '?' + (f.ids.length === 1 ? 'id=' + encodeURIComponent(f.ids[0]) : 'p=' + encodeURIComponent(f.pname || f.name)) + '">부작용 자세히 →</a>' +
      '<button type="button" class="linkbtn" data-act="drop" data-i="' + i + '">이 약이 아니에요</button></div>' +
      '</li>';
  }
  function cardBody(f) {
    var I = f.info, h = '';
    h += '<p class="r-use">' + I.uses.map(function (u) { return esc(u.use); }).join('<br>') + '</p>';
    var tips = I.uses.map(function (u) { return u.tip; }).filter(function (t, j, a) { return t && a.indexOf(t) === j; });
    if (tips.length) h += '<p class="r-tipline"><b>먹을 때</b> ' + tips.map(esc).join(' ') + '</p>';
    if (I.sym.common.length) h += '<div class="r-sec"><b>이런 증상이 생길 수 있어요</b><p>' + I.sym.common.map(esc).join(', ') + '</p><small>대부분 가볍고 지나가기도 해요. 불편하면 약을 끊지 말고 의사·약사에게 물어보세요.</small></div>';
    if (I.sym.danger.length) h += '<div class="r-sec r-danger"><b>드물지만 이럴 땐 바로 병원으로</b><ul>' + I.sym.danger.map(function (d) { return '<li>' + esc(d.text) + (d.call ? ' <em>(119)</em>' : '') + '</li>'; }).join('') + '</ul></div>';
    if (!I.sym.ok) h += '<p class="hint">증상 자료를 받지 못했어요. 인터넷 연결을 확인해 주세요.</p>';
    return h;
  }
  function fill(f, i) {
    // 복합제: 같은 쓰임은 한 줄로 합침 ('혈압을 낮추는 약 (혈관을 넓혀 줘요 · 콩팥과 심장도 보호해요)')
    var uses = [];
    f.ids.map(useOf).forEach(function (u) {
      var m = u.use.match(/^(.*?)\s*\(([^)]*)\)\s*$/), main = m ? m[1] : u.use, note = m ? m[2] : '';
      var same = uses.filter(function (x) { return x.main === main; })[0];
      if (!same) { uses.push({ main: main, notes: note ? [note] : [], tip: u.tip }); return; }
      if (note && same.notes.indexOf(note) < 0) same.notes.push(note);
      if (u.tip && (same.tip || '').indexOf(u.tip) < 0) same.tip = (same.tip ? same.tip + ' ' : '') + u.tip;
    });
    uses = uses.map(function (x) { return { use: x.main + (x.notes.length ? ' (' + x.notes.join(' · ') + ')' : ''), tip: x.tip }; });
    symOf(f.ids).then(function (sym) {
      f.info = { uses: uses, sym: sym };
      var li = document.getElementById('r-c' + found.indexOf(f));
      if (li) $('.r-body', li).innerHTML = cardBody(f);
    });
  }

  // ---------- 읽어주기 ----------
  function sayText(f, i) {
    var I = f.info; if (!I) return f.name + '.';
    var s = [(i + 1) + '번 약, ' + f.name + '.'];
    I.uses.forEach(function (u) { s.push(sayUse(u.use)); });
    I.uses.forEach(function (u) { if (u.tip) s.push(u.tip); });
    if (I.sym.common.length) s.push('생길 수 있는 증상은 ' + I.sym.common.join(', ') + ' 등이에요. 불편하면 약을 끊지 말고 의사나 약사에게 물어보세요.');
    if (I.sym.danger.length) s.push('드물지만 이럴 땐 바로 병원에 가세요. ' + I.sym.danger.map(function (d) { return d.text + '.'; }).join(' '));
    return s.join(' ');
  }
  // '혈압을 낮추는 약 (혈관을 넓혀 줘요)' → '혈압을 낮추는 약이에요. 혈관을 넓혀 줘요.'
  function sayUse(use) {
    if (/^허가된 쓰임|— 허가된 쓰임/.test(use)) return use.replace(/^.*허가된 쓰임: /, '허가된 쓰임은 ').replace(/…$/, '') + ' 등이에요.';
    var m = use.match(/^(.*?)\s*\(([^)]*)\)\s*$/), main = m ? m[1] : use, extra = m && /요$/.test(m[2]) ? ' ' + m[2].replace(/ · /g, '. ') + '.' : '';
    if (/요$/.test(main)) return main + '.' + extra;
    return main + josa(main, '이에요', '예요') + '.' + extra;
  }
  var speakingBtn = null;
  function stop() { if (CAN_SPEAK) speechSynthesis.cancel(); if (speakingBtn) { speakingBtn.textContent = speakingBtn.getAttribute('data-label'); speakingBtn = null; } }
  function speak(parts, btn) {
    if (speakingBtn === btn) { stop(); return; }
    stop();
    var voice = (speechSynthesis.getVoices() || []).filter(function (v) { return /^ko/i.test(v.lang); })[0];
    // 긴 글은 일부 기기에서 중간에 끊겨서 문장 단위로 나눠 차례로 읽음
    var sentences = [];
    parts.forEach(function (p) { p.split(/(?<=[.?!])\s+/).forEach(function (x) { if (x.trim()) sentences.push(x.trim()); }); });
    btn.setAttribute('data-label', btn.textContent); btn.textContent = '■ 그만 읽기'; speakingBtn = btn;
    sentences.forEach(function (t, k) {
      var u = new SpeechSynthesisUtterance(t); u.lang = 'ko-KR'; u.rate = 0.85; if (voice) u.voice = voice;
      if (k === sentences.length - 1) u.onend = function () { if (speakingBtn === btn) stop(); };
      speechSynthesis.speak(u);
    });
  }

  // ---------- 가족 약 지갑에 넣기 ----------
  function walletLoad() { try { var d = JSON.parse(localStorage.getItem(WKEY)); if (d && d.people) return d; } catch (e) {} return { v: 1, people: [], cur: null }; }
  function toWallet() {
    var W = walletLoad();
    var opts = W.people.map(function (p) { return '<button type="button" class="btn ghost" value="' + esc(p.id) + '">' + esc(p.name) + ' <small>(' + p.meds.length + '개)</small></button>'; }).join('');
    modal('누구의 약인가요?',
      '<p class="hint">찾은 약 ' + found.length + '개를 가족 약 지갑에 넣어요. 먹는 때와 메모는 지갑에서 더할 수 있어요.</p>' +
      '<div class="w-row r-who">' + opts + '</div>' +
      '<label class="w-lbl" for="r-newp">' + (W.people.length ? '새 사람으로 넣기' : '이름 (예: 어머니, 아버지, 나)') + '</label>' +
      '<div class="w-qrow"><input id="r-newp" class="w-input" maxlength="12" placeholder="예: 어머니"><button type="submit" class="btn">넣기</button></div>',
      function (v, box) {
        var p = null;
        if (v === '__new') {
          var nm = ($('#r-newp', box).value || '').trim().slice(0, 12); if (!nm) return false;
          p = { id: uid(), name: nm, meds: [], updated: today() }; W.people.push(p);
        } else p = W.people.filter(function (x) { return x.id === v; })[0];
        if (!p) return false;
        var have = {}, n = 0;
        p.meds.forEach(function (m) { if (m.ids && m.ids.length) have[keyOf(m.ids)] = 1; });
        found.forEach(function (f) {
          if (have[f.key]) return;
          var ing = {}; f.ids.forEach(function (id) { ing[id] = ingName(id); });
          var cls = f.ids.length > 1 ? '복합제' : ((BRIEF[f.ids[0]] || [])[0] || undefined);
          p.meds.push({ id: uid(), name: f.name, pname: f.pname || undefined, ids: f.ids.slice(), ing: ing, cls: cls, when: [], added: today() }); n++;
        });
        p.updated = today(); W.cur = p.id;
        try { localStorage.setItem(WKEY, JSON.stringify(W)); }
        catch (e) { status('이 기기에 저장하지 못했어요. 사생활 보호(시크릿) 창이면 일반 창에서 열어 주세요.'); return true; }
        status('‘' + esc(p.name) + '’의 약에 ' + n + '개를 넣었어요' + (found.length - n ? ' (이미 있던 ' + (found.length - n) + '개는 빼고)' : '') + '. <a href="../wallet/">가족 약 지갑에서 보기 →</a>');
        return true;
      });
  }
  function modal(title, body, onpick) {
    var dlg = document.createElement('div');
    dlg.className = 'w-modal'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-labelledby', 'r-mt');
    dlg.innerHTML = '<form class="w-modalbox"><h2 id="r-mt">' + esc(title) + '</h2>' + body + '<div class="w-row" style="margin-top:12px"><button type="button" class="btn ghost" value="">취소</button></div></form>';
    var last = document.activeElement;
    document.body.appendChild(dlg);
    ($('.r-who button', dlg) || $('input', dlg)).focus();
    function done() { dlg.remove(); if (last && last.focus) last.focus(); }
    $('form', dlg).addEventListener('submit', function (e) { e.preventDefault(); if (onpick('__new', dlg)) done(); });
    dlg.addEventListener('click', function (e) {
      var b = e.target.closest('button[type=button]');
      if (b) { if (!b.value) done(); else if (onpick(b.value, dlg)) done(); }
      else if (e.target === dlg) done();
    });
    dlg.addEventListener('keydown', function (e) { if (e.key === 'Escape') done(); });
  }

  // ---------- 이름으로 찾기 ----------
  var hits = [];
  function search(q) {
    var sg = $('#r-sugg'); if (!sg) return;
    var raw = snorm(q), t = raw.replace(/\d.*$/, '').replace(/(서방정|연질캡슐|필름코팅정|정|캡슐|시럽)$/, '') || raw;
    if (!raw) { sg.hidden = true; return; }
    if (!D) { sg.innerHTML = '<div class="w-sg-msg">약 이름 자료를 받는 중…</div>'; sg.hidden = false; loadData().then(function () { var i = $('#r-q'); if (i && i.value === q) search(q); }, function () { sg.innerHTML = '<div class="w-sg-msg">약 이름 자료를 받지 못했어요. 인터넷 연결을 확인해 주세요.</div>'; }); return; }
    var seen = {};
    var pr = D.prods.filter(function (p) { var n = snorm(p.name); return n === t || (t.length >= 2 && n.indexOf(t) === 0) || (t.length >= 3 && n.indexOf(t) > 0); });
    pr.sort(function (a, b) { return a.n.length - b.n.length; });
    hits = pr.slice(0, 8).map(function (p) { seen[keyOf(p.ids)] = 1; return { name: p.name, pname: p.name, ids: p.ids, sub: p.ids.map(ingName).join(' + ') }; });
    D.drugs.forEach(function (d) {
      if (hits.length >= 12 || seen[d.id]) return;
      if ([d.ko, d.en, d.brand].some(function (x) { return x && snorm(x).indexOf(t) >= 0; })) hits.push({ name: d.ko || d.en, ids: [d.id], sub: '성분 이름' + (d.brand ? ' · 대표 제품 ' + d.brand : '') });
    });
    sg.innerHTML = hits.length ? hits.map(function (h, i) { return '<button type="button" role="option" class="w-sg" data-h="' + i + '"><span>' + esc(h.name) + '</span><small>' + esc(h.sub) + '</small></button>'; }).join('')
      : '<div class="w-sg-msg">‘' + esc(q.trim()) + '’' + josa(q.trim(), '과', '와') + ' 맞는 약을 찾지 못했어요. 이름 앞부분만 적어 보세요.</div>';
    sg.hidden = false;
  }

  // ---------- 사진 ----------
  var busy = false;
  function status(html) { var s = $('#r-status'); if (s) s.innerHTML = html; }
  function photo(file) {
    if (!file || busy) return;
    busy = true; stop(); warm();
    var t0 = Date.now(), total = 0, first = true;
    status('<p class="r-busy">사진에서 약 이름을 찾는 중…</p>');
    prog = function (p) {
      if (first) status('<p class="r-busy">사진에서 약 이름을 찾는 중… ' + p + '%</p>');
    };
    ocrPhoto(file, loadData(), function (fresh, more, text) {
      lastText = text;
      var n = addFound(fresh); total += fresh.length;
      var msg = total
        ? '<p class="r-msg ok">사진에서 약 ' + total + '개를 찾았어요. 약봉투와 이름이 맞는지 꼭 확인하세요.</p>'
        : (more ? '' : '<p class="r-msg">사진에서 약 이름을 찾지 못했어요. 약 이름 부분을 더 가까이, 밝게 다시 찍거나 아래에 이름을 적어 주세요.</p>');
      if (more) msg += '<p class="r-busy small">' + (total ? '빠진 약이 있는지 한 번 더 보는 중…' : '다른 방법으로 다시 읽는 중…') + '</p>';
      if (first || n || !more) {
        var wasFirst = first && total > 0;
        if (total) first = false;
        render(msg);
        if (wasFirst) { var h = $('.r-head'); if (h) h.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
      } else status(msg);
    }).then(function () {
      busy = false;
      var s = $('#r-status .r-busy'); if (s) s.remove();
      if (window.console) console.log('read ms', Date.now() - t0);
    }).catch(function (e) {
      busy = false;
      render('<p class="r-msg">사진을 읽지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요. <small>(' + esc(e && e.message || e) + ')</small></p>');
    });
  }

  // ---------- 이벤트 ----------
  var qT = null;
  root.addEventListener('change', function (e) { if (e.target.getAttribute('data-act') === 'photo' && e.target.files[0]) { photo(e.target.files[0]); e.target.value = ''; } });
  root.addEventListener('input', function (e) { if (e.target.id === 'r-q') { var v = e.target.value; clearTimeout(qT); qT = setTimeout(function () { search(v); }, 120); } });
  root.addEventListener('focusin', function (e) { if (e.target.id === 'r-q') { loadData().catch(function () {}); } });
  root.addEventListener('submit', function (e) {
    e.preventDefault();
    if (e.target.id === 'r-add') { var o = $('#r-sugg .w-sg'); if (o && !$('#r-sugg').hidden) o.click(); else { var q = $('#r-q'); if (q.value.trim()) search(q.value); } }
  });
  root.addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t || !root.contains(t)) return;
    if (t.hasAttribute('data-h')) {
      var h = hits[+t.getAttribute('data-h')], n = addFound([h]);
      render(n ? '' : '<p class="r-msg">‘' + esc(h.name) + '’' + josa(h.name, '은', '는') + ' 이미 목록에 있어요.</p>');
      var c = document.getElementById('r-c' + (found.length - 1)); if (c && n) c.scrollIntoView({ block: 'center' });
      return;
    }
    var act = t.getAttribute('data-act'), i = +t.getAttribute('data-i');
    if (act === 'say') speak([sayText(found[i], i)], t);
    else if (act === 'readall') speak(['찾은 약은 ' + found.length + '개예요.'].concat(found.map(sayText)).concat(['약은 스스로 끊거나 양을 바꾸지 마세요. 먹는 시간과 양은 약봉투에 적힌 대로 드세요.']), t);
    else if (act === 'drop') { stop(); found.splice(i, 1); render(); }
    else if (act === 'reset') { stop(); found = []; lastText = ''; render(); }
    else if (act === 'wallet') toWallet();
  });
  document.addEventListener('click', function (e) { var sg = $('#r-sugg'); if (sg && !e.target.closest('.r-add')) sg.hidden = true; });
  root.addEventListener('pointerdown', function (e) { if (e.target.closest('.r-cam')) warm(); });
  root.addEventListener('click', function (e) { if (e.target.closest('.r-cam')) warm(); }, true);
  // 데이터 절약 모드가 아니면, 페이지를 열고 잠시 뒤 미리 받아 둠 (한 번 받으면 기기에 남아 다음엔 바로)
  var conn = navigator.connection || {};
  if (!conn.saveData) setTimeout(function () { (window.requestIdleCallback || function (f) { f(); })(warm); }, 1500);
  if (CAN_SPEAK) speechSynthesis.getVoices();

  render();
})();
