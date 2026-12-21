"""메디스캔 프로 웹 버전(lamplit.kr/pro/mediscan/)을 drug-adr 에서 가져옵니다.
drug-adr 의 build_extension.py 가 만드는 docs/lamplit-mediscan.html 을 그대로 pro/mediscan/index.html 로 복사합니다.
화면 동작(app.js)·자료·광고는 그 페이지가 drug-adr 주소에서 직접 받으므로, 화면 모양(HTML)이 바뀔 때만 다시 실행하면 됩니다.
사용법: python3 tools/sync_mediscan.py [파일 경로 또는 주소]"""
import os, sys, urllib.request
SRC = sys.argv[1] if len(sys.argv) > 1 else "https://jeremiah-84.github.io/drug-adr/lamplit-mediscan.html"
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
html = open(SRC, encoding="utf-8").read() if os.path.exists(SRC) else urllib.request.urlopen(SRC, timeout=30).read().decode("utf-8")
assert "ADR_CONFIG" in html and 'class="lp-top"' in html, "lamplit 용 메디스캔 페이지가 아님"
out = os.path.join(root, "pro", "mediscan", "index.html")
os.makedirs(os.path.dirname(out), exist_ok=True)
old = open(out, encoding="utf-8").read() if os.path.exists(out) else ""
if old != html:
    open(out, "w", encoding="utf-8").write(html)
    print("바뀜:", out)
else:
    print("그대로:", out)
