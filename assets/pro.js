/* lamplit 의료진 공간: 로그인·가입·게시판·관리 (서버: worker/ 의 lamplit-pro) */
(function () {
  var root = document.getElementById('proapp');
  if (!root) return;
  var API = root.getAttribute('data-api');
  var VIEW = root.getAttribute('data-view');
  var BASE = root.getAttribute('data-base') || '../../';
  var KEY = 'lamplit.pro.token';
  var BOARD = { lounge: '의료진 라운지', cut: '삭감 사례 모음' };
  var token = null;
  try { token = localStorage.getItem(KEY); } catch (e) {}
  var user = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function para(s) { return esc(s).replace(/\r?\n/g, '<br>'); }
  function when(t) {
    var d = new Date(t * 1000);
    return d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate();
  }
  function who(o) { return esc(o.nick) + (o.specialty ? ' · ' + esc(o.specialty) : ''); }

  function api(method, path, data) {
    var h = { 'Content-Type': 'application/json' };
    if (token) h.Authorization = 'Bearer ' + token;
    return fetch(API + path, { method: method, headers: h, body: data ? JSON.stringify(data) : undefined })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) { var e = new Error(j.error || '잠시 문제가 생겼습니다.'); e.status = r.status; throw e; }
          return j;
        });
      }, function () { throw new Error('서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.'); });
  }
  function setToken(t) {
    token = t;
    try { t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY); } catch (e) {}
  }

  function show(html) { root.innerHTML = html; }
  function msg(el, text, ok) {
    el.textContent = text || '';
    el.className = 'pmsg' + (ok ? ' ok' : '');
  }
  function bar() {
    if (!user) return '';
    return '<div class="pbar"><span>' + who(user) + ' 님</span>' +
      (user.role === 'admin' ? '<a href="' + BASE + 'pro/admin/">가입 승인</a>' : '') +
      '<a href="' + BASE + 'pro/account/">내 정보</a><button type="button" data-act="logout">로그아웃</button></div>';
  }
  root.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-act="logout"]');
    if (!b) return;
    api('POST', '/logout').catch(function () {}).then(function () { setToken(null); location.href = BASE + 'pro/'; });
  });

  // ---------- 로그인·가입 ----------
  function loginView(note) {
    var next = new URLSearchParams(location.search).get('next') || '';
    show(
      (note ? '<div class="box warn">' + esc(note) + '</div>' : '') +
      '<div class="pcols"><section class="pform"><h2>로그인</h2>' +
      '<form id="flogin" autocomplete="on">' +
      '<label>이메일<input name="email" type="email" required autocomplete="username"></label>' +
      '<label>비밀번호<input name="password" type="password" required autocomplete="current-password"></label>' +
      '<button class="btn" type="submit">로그인</button><p class="pmsg" id="mlogin" role="alert"></p></form>' +
      '<p class="small"><a href="' + BASE + 'pro/login/#forgot">비밀번호를 잊었어요</a></p></section>' +
      '<section class="pform"><h2>가입 신청</h2>' +
      '<p class="small">의사 면허가 있는 분만 가입할 수 있어요. 운영자가 면허번호와 근무 기관을 직접 확인한 뒤 승인합니다 (보통 1~3일).</p>' +
      '<form id="fjoin" autocomplete="on">' +
      '<label>이메일 <small>로그인 아이디</small><input name="email" type="email" required autocomplete="email"></label>' +
      '<label>비밀번호 <small>8자 이상</small><input name="password" type="password" minlength="8" required autocomplete="new-password"></label>' +
      '<label>이름 <small>실명, 승인 확인용 (다른 회원에게 안 보여요)</small><input name="name" required maxlength="30" autocomplete="name"></label>' +
      '<label>의사 면허번호 <small>숫자만</small><input name="license" required inputmode="numeric" maxlength="12"></label>' +
      '<label>근무 기관 <small>병원·의원 이름 (확인용)</small><input name="org" required maxlength="60" autocomplete="organization"></label>' +
      '<label>진료과 <small>선택</small><input name="specialty" maxlength="30" placeholder="예: 신경과"></label>' +
      '<label>활동 이름 <small>글·댓글에 보이는 이름</small><input name="nick" required maxlength="20" placeholder="예: 서울 신경과"></label>' +
      '<label class="chk"><input name="agree" type="checkbox" required> <span>개인정보 수집·이용에 동의합니다. 이메일·이름·면허번호·근무 기관·진료과를 회원 확인과 의료진 공간 운영에만 쓰고, 탈퇴하면 바로 지웁니다. 승인되지 않은 신청은 30일 뒤 지웁니다. <a href="' + BASE + 'privacy/#pro" target="_blank">자세히</a></span></label>' +
      '<button class="btn" type="submit">가입 신청</button><p class="pmsg" id="mjoin" role="alert"></p></form></section></div>'
    );
    if (location.hash === '#join') { var jf = document.getElementById('fjoin'); jf.parentNode.id = 'join'; jf.parentNode.scrollIntoView(); }
    document.getElementById('flogin').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = ev.target, m = document.getElementById('mlogin');
      msg(m, '확인 중…', true);
      api('POST', '/login', { email: f.email.value, password: f.password.value }).then(function (j) {
        setToken(j.token);
        location.href = next && /^\/pro\//.test(next) ? next : BASE + 'pro/lounge/';
      }, function (e) { msg(m, e.message); });
    });
    document.getElementById('fjoin').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = ev.target, m = document.getElementById('mjoin');
      msg(m, '보내는 중…', true);
      api('POST', '/signup', {
        email: f.email.value, password: f.password.value, name: f.name.value, license: f.license.value,
        org: f.org.value, specialty: f.specialty.value, nick: f.nick.value, agree: f.agree.checked
      }).then(function () {
        f.reset();
        msg(m, '신청했어요. 승인되면 위에서 로그인해 들어올 수 있어요. (승인 전에 로그인하면 대기 중이라고 보여요)', true);
      }, function (e) { msg(m, e.message); });
    });
  }

  function pendingView() {
    show(bar() + '<div class="box"><h2 style="margin-top:0">승인을 기다리고 있어요</h2>' +
      '<p>' + esc(user.name) + ' 님(' + esc(user.org) + ')의 가입 신청을 운영자가 확인하고 있습니다. 보통 1~3일 걸려요. 승인되면 이 페이지를 새로 고침하면 들어올 수 있어요.</p></div>');
  }

  // 로그인과 승인을 확인한 뒤 fn 실행
  function guard(fn, opts) {
    opts = opts || {};
    if (!API) { show('<div class="box warn">의료진 공간 서버를 준비하고 있어요. 조금만 기다려 주세요.</div>'); return; }
    if (!token) { location.replace(BASE + 'pro/login/?next=' + encodeURIComponent(location.pathname)); return; }
    show('<p class="small">불러오는 중…</p>');
    api('GET', '/me').then(function (j) {
      user = j.user;
      if (user.status !== 'approved' && !opts.anyStatus) return pendingView();
      if (opts.admin && user.role !== 'admin') return show(bar() + '<div class="box warn">관리자만 볼 수 있어요.</div>');
      fn();
    }, function (e) {
      if (e.status === 401) { setToken(null); location.replace(BASE + 'pro/login/?next=' + encodeURIComponent(location.pathname)); return; }
      show('<div class="box warn">' + esc(e.message) + '</div>');
    });
  }

  // ---------- 게시판 ----------
  function boardRoute() {
    var h = location.hash.slice(1);
    var m;
    if (h === 'new') return editView(null);
    if ((m = h.match(/^p=(\d+)$/))) return postView(+m[1]);
    if ((m = h.match(/^edit=(\d+)$/))) return api('GET', '/posts/' + m[1]).then(function (j) { editView(j.post); }, fail);
    listView(h.indexOf('q=') === 0 ? decodeURIComponent(h.slice(2)) : '', 0);
  }
  function fail(e) { show(bar() + '<div class="box warn">' + esc(e.message) + '</div><p><a href="#">목록으로</a></p>'); }

  function listView(q, page) {
    api('GET', '/posts?board=' + VIEW + '&page=' + page + (q ? '&q=' + encodeURIComponent(q) : '')).then(function (j) {
      var rows = j.posts.map(function (p) {
        return '<li><a href="#p=' + p.id + '"><b>' + esc(p.title) + '</b>' +
          (p.item ? '<span class="tag">' + esc(p.item) + '</span>' : '') +
          (p.ncom ? '<span class="pcount">댓글 ' + p.ncom + '</span>' : '') +
          '<small>' + who(p) + ' · ' + when(p.created_at) + '</small></a></li>';
      }).join('');
      show(bar() +
        '<div class="ptools"><form id="fq" class="search compact" role="search"><label for="pq" class="skip">글 찾기</label>' +
        '<input id="pq" type="search" value="' + esc(q) + '" placeholder="' + (VIEW === 'cut' ? '검사·약제 이름, 사유' : '제목·내용') + '"><button type="submit">찾기</button></form>' +
        '<a class="btn" href="#new">글쓰기</a></div>' +
        (rows ? '<ul class="plist">' + rows + '</ul>' : '<div class="box">' + (q ? '찾는 글이 없어요.' : '아직 글이 없어요. 첫 글을 남겨 주세요.') + '</div>') +
        '<p class="ppage">' + (page > 0 ? '<button type="button" class="btn ghost" data-pg="' + (page - 1) + '">이전</button>' : '') +
        (j.more ? '<button type="button" class="btn ghost" data-pg="' + (page + 1) + '">다음</button>' : '') + '</p>');
      document.getElementById('fq').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var v = document.getElementById('pq').value.trim();
        if (v) location.hash = 'q=' + encodeURIComponent(v); else if (location.hash) location.hash = ''; else listView('', 0);
      });
      root.querySelectorAll('[data-pg]').forEach(function (b) {
        b.addEventListener('click', function () { listView(q, +b.getAttribute('data-pg')); window.scrollTo(0, 0); });
      });
    }, fail);
  }

  function postView(id) {
    api('GET', '/posts/' + id).then(function (j) {
      var p = j.post;
      var cs = j.comments.map(function (c) {
        return '<li><div class="pmeta">' + who(c) + ' · ' + when(c.created_at) +
          (c.mine ? ' <button type="button" class="plink" data-delc="' + c.id + '">지우기</button>' : '') + '</div>' + para(c.body) + '</li>';
      }).join('');
      show(bar() + '<p><a href="#">← 목록</a></p><article class="ppost"><h2>' + esc(p.title) + '</h2>' +
        (p.item ? '<p><span class="tag">' + esc(p.item) + '</span></p>' : '') +
        '<div class="pmeta">' + who(p) + ' · ' + when(p.created_at) + (p.updated_at > p.created_at + 60 ? ' (고침)' : '') +
        (p.mine ? ' · <a href="#edit=' + p.id + '">고치기</a> <button type="button" class="plink" data-delp="' + p.id + '">지우기</button>' : '') + '</div>' +
        '<div class="pbody">' + para(p.body) + '</div></article>' +
        '<section class="pcom"><h3>댓글 ' + j.comments.length + '</h3><ul>' + cs + '</ul>' +
        '<form id="fc"><label for="cb" class="skip">댓글</label><textarea id="cb" rows="3" maxlength="3000" required placeholder="댓글을 남겨 주세요"></textarea>' +
        '<button class="btn" type="submit">댓글 달기</button><p class="pmsg" id="mc" role="alert"></p></form></section>');
      document.getElementById('fc').addEventListener('submit', function (ev) {
        ev.preventDefault();
        api('POST', '/posts/' + id + '/comments', { body: document.getElementById('cb').value })
          .then(function () { postView(id); }, function (e) { msg(document.getElementById('mc'), e.message); });
      });
      root.querySelectorAll('[data-delc]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (b.dataset.sure) api('DELETE', '/comments/' + b.getAttribute('data-delc')).then(function () { postView(id); }, fail);
          else { b.dataset.sure = 1; b.textContent = '정말 지우기'; }
        });
      });
      var dp = root.querySelector('[data-delp]');
      if (dp) dp.addEventListener('click', function () {
        if (dp.dataset.sure) api('DELETE', '/posts/' + id).then(function () { location.hash = ''; }, fail);
        else { dp.dataset.sure = 1; dp.textContent = '정말 지우기'; }
      });
    }, fail);
  }

  function editView(p) {
    var cut = VIEW === 'cut';
    show(bar() + '<p><a href="' + (p ? '#p=' + p.id : '#') + '">← 돌아가기</a></p><section class="pform wide"><h2>' + (p ? '글 고치기' : '글쓰기') + '</h2>' +
      '<div class="box warn small">환자 이름·주민번호·등록번호 등 환자를 알아볼 수 있는 정보는 적지 마세요.</div>' +
      '<form id="fp"><label>제목<input name="title" required maxlength="100" value="' + esc(p ? p.title : '') + '"></label>' +
      (cut ? '<label>검사·약제 이름 <small>예: 뇌 MRI, 경동맥 초음파, 도네페질</small><input name="item" maxlength="60" value="' + esc(p ? p.item : '') + '"></label>' : '') +
      '<label>내용' + (cut ? ' <small>어떤 상황에서, 무슨 사유로 삭감됐고, 어떻게 하면 피할 수 있는지</small>' : '') +
      '<textarea name="body" rows="14" required maxlength="20000">' + esc(p ? p.body : (cut ? '상황: \n삭감 사유(심사 결과 문구): \n관련 기준: \n피하는 법: ' : '')) + '</textarea></label>' +
      '<button class="btn" type="submit">' + (p ? '고친 내용 저장' : '올리기') + '</button><p class="pmsg" id="mp" role="alert"></p></form></section>');
    document.getElementById('fp').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = ev.target;
      var d = { board: VIEW, title: f.title.value, body: f.body.value, item: f.item ? f.item.value : '' };
      api('POST', p ? '/posts/' + p.id : '/posts', d).then(function (j) { location.hash = 'p=' + j.id; },
        function (e) { msg(document.getElementById('mp'), e.message); });
    });
  }

  // ---------- 관리 ----------
  function adminView(status) {
    status = status || 'pending';
    api('GET', '/admin/users?status=' + status).then(function (j) {
      var tabs = [['pending', '승인 대기'], ['approved', '승인됨'], ['rejected', '반려']].map(function (t) {
        return '<button type="button" class="btn' + (t[0] === status ? '' : ' ghost') + '" data-st="' + t[0] + '">' + t[1] + '</button>';
      }).join(' ');
      var rows = j.users.map(function (u) {
        return '<tr><td><b>' + esc(u.name) + '</b><br><small>' + esc(u.email) + '</small></td><td>' + esc(u.license_no) + '</td><td>' + esc(u.org) +
          '<br><small>' + esc(u.specialty) + '</small></td><td>' + esc(u.nick) + '</td><td>' + when(u.created_at) + '</td><td class="pact">' +
          (status !== 'approved' ? '<button type="button" class="btn" data-do="approve" data-id="' + u.id + '">승인</button>' : '') +
          (status !== 'rejected' && u.role !== 'admin' ? '<button type="button" class="btn ghost" data-do="reject" data-id="' + u.id + '">반려</button>' : '') +
          (status === 'approved' ? '<button type="button" class="btn ghost" data-do="reset" data-id="' + u.id + '">임시 비밀번호</button>' : '') +
          '</td></tr>';
      }).join('');
      show(bar() + '<p class="small">면허번호는 근무 기관 홈페이지의 의료진 소개나 기관 전화로 이름·진료과가 맞는지 확인한 뒤 승인하세요.</p>' +
        '<p>' + tabs + '</p><p class="pmsg ok" id="ma" role="status"></p>' +
        (rows ? '<div class="ptable"><table><thead><tr><th>이름·이메일</th><th>면허번호</th><th>근무 기관</th><th>활동 이름</th><th>신청일</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : '<div class="box">해당하는 회원이 없어요.</div>'));
      root.querySelectorAll('[data-st]').forEach(function (b) { b.addEventListener('click', function () { adminView(b.getAttribute('data-st')); }); });
      root.querySelectorAll('[data-do]').forEach(function (b) {
        b.addEventListener('click', function () {
          var act = b.getAttribute('data-do');
          if (act !== 'approve' && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = '한 번 더 누르면 실행'; return; }
          api('POST', '/admin/users/' + b.getAttribute('data-id') + '/' + act, {}).then(function (r) {
            if (act === 'reset') { msg(document.getElementById('ma'), '임시 비밀번호: ' + r.temp + ' (회원에게 직접 전하고, 로그인 후 내 정보에서 바꾸라고 안내하세요)', true); return; }
            adminView(status);
          }, function (e) { msg(document.getElementById('ma'), e.message); });
        });
      });
    }, fail);
  }

  // ---------- 내 정보 ----------
  function accountView() {
    show(bar() + '<div class="pcols"><section class="pform"><h2>비밀번호 바꾸기</h2><form id="fpw">' +
      '<label>지금 비밀번호<input name="old" type="password" required autocomplete="current-password"></label>' +
      '<label>새 비밀번호 <small>8자 이상</small><input name="password" type="password" minlength="8" required autocomplete="new-password"></label>' +
      '<button class="btn" type="submit">바꾸기</button><p class="pmsg" id="mpw" role="alert"></p></form></section>' +
      '<section class="pform"><h2>탈퇴</h2><p class="small">이메일·이름·면허번호·근무 기관을 바로 지웁니다. 쓴 글과 댓글은 ‘탈퇴한 회원’ 이름으로 남아요. 지우고 싶은 글은 탈퇴 전에 지워 주세요.</p><form id="fwd">' +
      '<label>비밀번호 확인<input name="password" type="password" required autocomplete="current-password"></label>' +
      '<button class="btn ghost" type="submit">탈퇴하기</button><p class="pmsg" id="mwd" role="alert"></p></form></section></div>');
    document.getElementById('fpw').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = ev.target;
      api('POST', '/me/password', { old: f.old.value, password: f.password.value }).then(function () {
        f.reset(); msg(document.getElementById('mpw'), '바꿨어요.', true);
      }, function (e) { msg(document.getElementById('mpw'), e.message); });
    });
    document.getElementById('fwd').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = ev.target, b = f.querySelector('button');
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '한 번 더 누르면 탈퇴'; return; }
      api('POST', '/me/withdraw', { password: f.password.value }).then(function () {
        setToken(null); location.href = BASE + 'pro/';
      }, function (e) { msg(document.getElementById('mwd'), e.message); });
    });
  }

  // ---------- 의료진 영역 첫 화면: 바로 로그인 ----------
  function homeView() {
    if (!API) return;
    function form(note) {
      show('<section class="pform phome"><h2>의료진 로그인</h2>' + (note ? '<p class="pmsg">' + esc(note) + '</p>' : '') +
        '<form id="flogin" autocomplete="on"><div class="prow">' +
        '<label>이메일<input name="email" type="email" required autocomplete="username"></label>' +
        '<label>비밀번호<input name="password" type="password" required autocomplete="current-password"></label>' +
        '<button class="btn" type="submit">로그인</button></div><p class="pmsg" id="mlogin" role="alert"></p></form>' +
        '<p class="small">처음이면 <a href="' + BASE + 'pro/login/#join">가입 신청</a> (의사 면허가 있는 분만, 운영자가 면허번호·근무 기관을 확인한 뒤 승인) · <a href="' + BASE + 'pro/login/#forgot">비밀번호를 잊었어요</a></p></section>');
      document.getElementById('flogin').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var f = ev.target, m = document.getElementById('mlogin');
        msg(m, '확인 중…', true);
        api('POST', '/login', { email: f.email.value, password: f.password.value }).then(function (j) {
          setToken(j.token); user = j.user; inView();
        }, function (e) { msg(m, e.message); });
      });
    }
    function inView() {
      if (user.status !== 'approved') {
        return show(bar() + '<div class="box">가입 신청을 확인하고 있어요. 승인되면 의료진 라운지와 삭감 사례 모음에 들어갈 수 있어요.</div>');
      }
      var lk = document.getElementById('prolocked');
      if (lk) lk.hidden = false;
      show('<section class="phome in">' + bar() + '<div class="grid">' +
        '<a class="card" href="' + BASE + 'pro/lounge/"><b>의료진 라운지</b><small>진료 팁 나누기</small></a>' +
        '<a class="card" href="' + BASE + 'pro/cut/"><b>삭감 사례 모음</b><small>삭감 사례와 피하는 법</small></a>' +
        (user.role === 'admin' ? '<a class="card" href="' + BASE + 'pro/admin/"><b>가입 승인</b><small>새 신청 확인</small></a>' : '') +
        '</div></section>');
    }
    if (!token) return form();
    api('GET', '/me').then(function (j) { user = j.user; inView(); },
      function (e) { if (e.status === 401) { setToken(null); form(); } else form(e.message); });
  }

  // ---------- 비밀번호 다시 정하기 ----------
  function forgotView() {
    show('<section class="pform"><h2>비밀번호 다시 정하기</h2>' +
      '<p class="small">가입한 이메일을 넣으면 비밀번호를 다시 정하는 링크를 보내 드려요. 링크는 30분 동안 쓸 수 있어요. 메일이 안 보이면 스팸함도 확인해 주세요.</p>' +
      '<form id="ffg"><label>가입한 이메일<input name="email" type="email" required autocomplete="email"></label>' +
      '<button class="btn" type="submit">링크 받기</button><p class="pmsg" id="mfg" role="alert"></p></form>' +
      '<p class="small"><a href="' + BASE + 'pro/login/" data-back>로그인으로 돌아가기</a></p></section>');
    document.getElementById('ffg').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = ev.target, m = document.getElementById('mfg');
      msg(m, '보내는 중…', true);
      api('POST', '/forgot', { email: f.email.value }).then(function () {
        msg(m, '가입된 이메일이면 링크를 보냈어요. 메일함을 확인해 주세요.', true);
      }, function (e) { msg(m, e.message); });
    });
  }
  function resetView(tok) {
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
    show('<section class="pform"><h2>새 비밀번호 정하기</h2><form id="frs">' +
      '<label>새 비밀번호 <small>8자 이상</small><input name="password" type="password" minlength="8" required autocomplete="new-password"></label>' +
      '<label>한 번 더<input name="password2" type="password" minlength="8" required autocomplete="new-password"></label>' +
      '<button class="btn" type="submit">저장</button><p class="pmsg" id="mrs" role="alert"></p></form></section>');
    document.getElementById('frs').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = ev.target, m = document.getElementById('mrs');
      if (f.password.value !== f.password2.value) return msg(m, '두 비밀번호가 다릅니다.');
      api('POST', '/reset', { token: tok, password: f.password.value }).then(function () {
        setToken(null);
        loginView();
        msg(document.getElementById('mlogin'), '비밀번호를 바꿨어요. 새 비밀번호로 로그인해 주세요.', true);
      }, function (e) { msg(m, e.message); });
    });
  }

  if (VIEW === 'home') homeView();
  else if (VIEW === 'login') {
    if (!API) return show('<div class="box warn">의료진 공간 서버를 준비하고 있어요. 조금만 기다려 주세요.</div>');
    var rm = location.hash.match(/^#reset=([0-9a-f]{64})$/);
    if (rm) return resetView(rm[1]);
    if (location.hash === '#forgot') return forgotView();
    window.addEventListener('hashchange', function () { if (location.hash === '#forgot') forgotView(); else if (!location.hash) loginView(); });
    var nx = new URLSearchParams(location.search).get('next') || '';   // 확장의 급여 체크 버튼 → /pro/login/?next=/pro/criteria/
    if (token) api('GET', '/me').then(function (j) { user = j.user; if (user.status === 'approved') location.replace(nx && /^\/pro\//.test(nx) ? nx : BASE + 'pro/lounge/'); else pendingView(); },
      function () { setToken(null); loginView(); });
    else loginView();
  } else if (VIEW === 'admin') guard(function () { adminView(); }, { admin: true });
  else if (VIEW === 'account') guard(accountView, { anyStatus: true });
  else if (BOARD[VIEW]) {
    guard(boardRoute);
    window.addEventListener('hashchange', function () { if (user) { boardRoute(); window.scrollTo(0, 0); } });
  }
})();
