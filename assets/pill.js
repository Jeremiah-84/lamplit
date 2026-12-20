// 알약 모양·바코드로 약 찾기 (램플릿). 자료: drug-adr Pages (식약처 낱알식별·표준코드, 매월 갱신)
(function () {
  var root = document.getElementById('pillapp'); if (!root) return;
  var DATA = root.getAttribute('data-base'), BCV = root.getAttribute('data-vendor');
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var IDX = null;
  function index() { if (!IDX) IDX = fetch(DATA + 'index.json').then(function (r) { return r.json(); }).then(function (d) { var by = {}; d.drugs.forEach(function (x) { by[x.id] = x; }); return { d: d, by: by }; }); return IDX; }
  function idsOf(db, v) { return Array.isArray(v) ? v : (v ? (db.d.products || {})[v] || [] : []); }
  function names(db, ids) { return ids.map(function (id) { var x = db.by[id]; return x ? (x.ko || x.en) : id; }).join(' · '); }
  function link(ids, label) { return ids.length === 1 ? '/find/drug/?id=' + encodeURIComponent(ids[0]) : '/find/drug/?p=' + encodeURIComponent(label); }

  /* ---------- 알약 모양 ---------- */
  var PILLS = null, F = { shape: '', color: '', form: '' };
  var CSW = { 하양: '#fff', 노랑: '#f4d03f', 주황: '#f39c12', 분홍: '#f5b7c5', 빨강: '#e74c3c', 갈색: '#8e5b3a', 연두: '#a9d86e', 초록: '#27ae60', 청록: '#1abc9c', 파랑: '#3498db', 남색: '#2c3e8f', 자주: '#9b3a7a', 보라: '#8e6cc0', 회색: '#999', 검정: '#222', 투명: 'linear-gradient(135deg,#fff,#ddd)' };
  var FORM = { 정제: function (f) { return /정/.test(f) && !/캡슐/.test(f); }, 경질캡슐: function (f) { return /경질캡슐/.test(f); }, 연질캡슐: function (f) { return /연질캡슐/.test(f); } };
  var pn = function (x) { return String(x || '').toUpperCase().replace(/[\s\-\.\/·,]/g, ''); };
  function chips(el, key, vals, lab) {
    el.innerHTML = '<span class="lb">' + lab + '</span>' + vals.map(function (v) {
      return '<button type="button" class="pchip" data-v="' + esc(v) + '" aria-pressed="' + (F[key] === v) + '">' + (key === 'color' && CSW[v] ? '<i style="background:' + CSW[v] + '"></i>' : '') + esc(v) + '</button>';
    }).join('');
    el.onclick = function (e) { var b = e.target.closest('.pchip'); if (!b) return; F[key] = F[key] === b.dataset.v ? '' : b.dataset.v; ui(); search(); };
  }
  function ui() {
    var c = {}; PILLS.r.forEach(function (r) { if (r[3]) c[r[3]] = (c[r[3]] || 0) + 1; });
    chips($('pShape'), 'shape', Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).slice(0, 10), '모양');
    chips($('pColor'), 'color', Object.keys(CSW), '색');
    chips($('pForm'), 'form', Object.keys(FORM), '종류');
  }
  function search() {
    if (!PILLS) return;
    var q = pn($('pq').value), res = $('pres'), msg = $('pmsg');
    if (!q && !F.shape && !F.color && !F.form) { res.innerHTML = ''; msg.textContent = '알약에 새긴 글자를 적거나 모양·색을 골라 보세요.'; return; }
    index().then(function (db) {
      var out = PILLS.r.filter(function (r) {
        if (F.shape && r[3] !== F.shape) return false;
        if (F.color && r[4] !== F.color && r[5] !== F.color) return false;
        if (F.form && !FORM[F.form](r[6])) return false;
        if (q) { var f = pn(r[1]), b = pn(r[2]); if (!(f.indexOf(q) >= 0 || b.indexOf(q) >= 0 || (f + b).indexOf(q) >= 0 || (b + f).indexOf(q) >= 0)) return false; }
        return true;
      });
      var ex = function (r) { return q && (pn(r[1]) === q || pn(r[2]) === q) ? 0 : 1; };
      out.sort(function (a, b) { return ex(a) - ex(b) || (idsOf(db, b[7]).length ? 1 : 0) - (idsOf(db, a[7]).length ? 1 : 0); });
      var N = 40;
      msg.textContent = out.length ? out.length + '개 찾았어요' + (out.length > N ? ' (앞의 ' + N + '개만 보여요. 글자나 모양을 더 골라 보세요)' : '') : '맞는 알약이 없어요. 글자를 줄이거나 다른 모양·색을 골라 보세요.';
      res.innerHTML = out.slice(0, N).map(function (r) {
        var ids = idsOf(db, r[7]);
        var mk = [r[1] && '앞 ' + esc(r[1]), r[2] && '뒤 ' + esc(r[2])].filter(Boolean).join(' / ');
        return '<div class="pillrow">' + (r[8] ? '<img loading="lazy" referrerpolicy="no-referrer" alt="" src="' + esc(PILLS.img + r[8]) + '">' : '<span class="noimg"></span>') +
          '<div><b>' + esc(r[0]) + '</b><small>' + (mk ? mk + ' · ' : '') + esc([r[3], [r[4], r[5]].filter(Boolean).join('/'), r[6]].filter(Boolean).join(' · ')) + '</small><small>' + esc(r[9]) + (ids.length ? ' · ' + esc(names(db, ids)) : '') + '</small>' +
          (ids.length ? '<a href="' + link(ids, r[0]) + '">부작용 보기 →</a>' : '') + '</div></div>';
      }).join('');
    });
  }
  $('pq').addEventListener('input', function () { clearTimeout(search.t); search.t = setTimeout(search, 150); });
  $('pmsg').textContent = '알약 자료를 불러오는 중이에요…';
  fetch(DATA + 'pills.json').then(function (r) { return r.json(); }).then(function (d) { PILLS = d; ui(); search(); })
    .catch(function () { $('pmsg').textContent = '자료를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.'; });

  /* ---------- 바코드 ---------- */
  var BC = null, det = null, stream = null, loop = null, seen = {}, msg = $('bmsg'), list = $('bres');
  function load(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  function detector() {
    if (det) return Promise.resolve(det);
    var formats = ['ean_13', 'data_matrix', 'code_128'];
    var native = ('BarcodeDetector' in window) ? BarcodeDetector.getSupportedFormats().then(function (f) { return f.indexOf('ean_13') >= 0 && f.indexOf('data_matrix') >= 0 ? (det = new BarcodeDetector({ formats: formats })) : null; }).catch(function () { return null; }) : Promise.resolve(null);
    return native.then(function (d) {
      if (d) return d;
      return (window.BarcodeDetectionAPI ? Promise.resolve() : load(BCV + 'ponyfill.js')).then(function () {
        var A = window.BarcodeDetectionAPI;
        A.prepareZXingModule({ overrides: { locateFile: function (p, pre) { return p.slice(-5) === '.wasm' ? BCV + p : pre + p; } } });
        return (det = new A.BarcodeDetector({ formats: formats }));
      });
    });
  }
  // 국내 의약품 표준코드: 880 + 업체(4) + 품목(4) + 포장(1) + 검증(1). 2차원 바코드(GS1)는 (01) 뒤 14자리 안에 있음
  function code13(raw) { var s = String(raw || '').replace(/\D/g, ''); if (/^01\d{14}/.test(s) && s.slice(3, 6) === '880') return s.slice(3, 16); if (/^880\d{10}$/.test(s)) return s; var m = s.match(/880\d{10}/); return m ? m[0] : null; }
  function onCode(raw) {
    var c = code13(raw); if (!c || seen[c]) return Promise.resolve(); seen[c] = 1;
    return (BC ? Promise.resolve(BC) : fetch(DATA + 'barcode.json').then(function (r) { return r.json(); }).then(function (d) { return (BC = d.m || {}); }).catch(function () { return (BC = {}); }))
      .then(function () { return index(); }).then(function (db) {
        var v = BC[c.slice(3, 11)], ids = idsOf(db, v);
        if (ids.length) {
          var label = typeof v === 'string' ? v : names(db, ids);
          list.insertAdjacentHTML('afterbegin', '<li><b>' + esc(label) + '</b><small>' + esc(names(db, ids)) + ' · 바코드 ' + c + '</small><a href="' + link(ids, label) + '">부작용 보기 →</a></li>');
          msg.textContent = '찾았어요. 다른 약도 이어서 비춰 보세요.'; if (navigator.vibrate) navigator.vibrate(60);
        } else msg.textContent = '바코드 ' + c + '는 아직 자료에 없는 제품이에요.';
      });
  }
  function stop() { clearInterval(loop); loop = null; if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; } $('bvid').srcObject = null; $('bview').hidden = true; }
  $('bcam').onclick = function () {
    msg.textContent = '카메라를 켜는 중이에요…';
    detector().then(function (d) {
      return navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }).then(function (s) {
        stream = s; var v = $('bvid'); v.srcObject = s; $('bview').hidden = false; return v.play().then(function () {
          msg.textContent = '약 상자의 바코드를 네모 안에 비춰 주세요.';
          var busy = false; loop = setInterval(function () { if (busy || v.readyState < 2) return; busy = true;
            d.detect(v).then(function (bs) { return bs.reduce(function (p, b) { return p.then(function () { return onCode(b.rawValue); }); }, Promise.resolve()); }).catch(function () {}).then(function () { busy = false; }); }, 250);
        });
      });
    }).catch(function () { stop(); msg.textContent = '카메라를 쓸 수 없어요. 아래 ‘사진으로 고르기’를 써 보세요.'; });
  };
  $('bstop').onclick = function () { stop(); msg.textContent = ''; };
  $('bpick').onclick = function () { $('bfile').value = ''; $('bfile').click(); };
  $('bfile').onchange = function () {
    var f = $('bfile').files[0]; if (!f) return; msg.textContent = '사진에서 바코드를 찾는 중이에요…';
    Promise.all([detector(), createImageBitmap(f)]).then(function (a) { return a[0].detect(a[1]); }).then(function (bs) {
      if (!bs.length) { msg.textContent = '사진에서 바코드를 찾지 못했어요. 바코드가 크게, 흔들리지 않게 찍어 주세요.'; return; }
      return bs.reduce(function (p, b) { return p.then(function () { return onCode(b.rawValue); }); }, Promise.resolve());
    }).catch(function () { msg.textContent = '사진을 읽지 못했어요.'; });
  };
})();
