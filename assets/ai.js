// AI 배우기: 질문 복사, '해 봤어요' 표시(이 기기 localStorage에만), 이어서 하기
(function () {
  var KEY = 'lamplit.ai.v1', done = [];
  try { done = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) {}
  if (!Array.isArray(done)) done = [];
  var save = function () { try { localStorage.setItem(KEY, JSON.stringify(done)); } catch (e) {} };

  if (navigator.clipboard) document.querySelectorAll('.ai-copy').forEach(function (b) {
    b.hidden = false;
    b.setAttribute('aria-live', 'polite');
    b.addEventListener('click', function () {
      navigator.clipboard.writeText(b.previousElementSibling.textContent).then(function () { b.textContent = '복사했어요'; },
        function () { b.textContent = '복사가 안 돼요'; });
      setTimeout(function () { b.textContent = '복사하기'; }, 2500);
    });
  });

  var art = document.getElementById('lesson'), btn = document.querySelector('.ai-done');
  if (art && btn) {
    var k = art.getAttribute('data-key');
    var paint = function () {
      var on = done.indexOf(k) >= 0;
      btn.setAttribute('aria-pressed', on);
      btn.textContent = on ? '✓ 해 봤어요' : '해 봤어요';
    };
    btn.hidden = false;
    btn.addEventListener('click', function () {
      var i = done.indexOf(k);
      if (i >= 0) done.splice(i, 1); else done.push(k);
      save(); paint();
    });
    paint();
  }

  var links = [].slice.call(document.querySelectorAll('a[data-ai]')), next = null;
  links.forEach(function (a) {
    if (done.indexOf(a.getAttribute('data-ai')) >= 0) a.classList.add('done');
    else if (!next) next = a;
  });
  var go = document.getElementById('ai-go');
  if (go && next && next !== links[0]) {
    go.href = next.getAttribute('href');
    go.textContent = '이어서 하기: ' + next.querySelector('b').textContent;
  }
})();
