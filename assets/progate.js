/* 로그인한 승인 의료진만 보는 페이지 (예: /pro/criteria/ 급여체크).
   승인 확인 전까지 화면을 숨기고, 아니면 의료진 로그인 화면으로 보냄. 화면만 막는 것이며 자료 자체는 공개 자료임. */
(function () {
  var API = 'https://lamplit-pro.kyoungwookim84.workers.dev';
  var KEY = 'lamplit.pro.token';
  var st = document.createElement('style');
  st.textContent = 'html{visibility:hidden}';
  document.head.appendChild(st);
  function login() { location.replace('/pro/login/?next=' + encodeURIComponent(location.pathname + location.search)); }
  var token = null;
  try { token = localStorage.getItem(KEY); } catch (e) {}
  if (!token) return login();
  fetch(API + '/me', { headers: { Authorization: 'Bearer ' + token } }).then(function (r) {
    if (r.status === 401) { try { localStorage.removeItem(KEY); } catch (e) {} return login(); }
    return r.json().then(function (j) {
      if (r.ok && j.user && j.user.status === 'approved') st.remove();
      else login();
    });
  }).catch(function () {
    var fail = function () {
      document.body.innerHTML = '<p style="max-width:640px;margin:48px auto;padding:0 20px;font:18px/1.6 sans-serif">의료진 로그인 서버에 연결하지 못했어요. 인터넷 연결을 확인하고 새로 고침해 주세요.</p>';
      st.remove();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fail); else fail();
  });
})();
