// 방문자 수 세기 — Cloudflare Web Analytics (쿠키 없음, 개인 식별 정보 없음).
// TOKEN은 Cloudflare 대시보드 > Web Analytics > lamplit.kr 사이트의 토큰. 비어 있으면 아무것도 하지 않는다.
(function () {
  var TOKEN = '5de7c6643b964ff4bdf648323b2e0605';
  if (!TOKEN || location.hostname !== 'lamplit.kr') return;
  var s = document.createElement('script');
  s.defer = true;
  s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  s.setAttribute('data-cf-beacon', JSON.stringify({ token: TOKEN }));
  document.body.appendChild(s);
})();
