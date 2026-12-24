"""의료진 도구 웹 화면을 drug-adr 에서 가져옵니다.
- 메디스캔 프로 (lamplit.kr/pro/mediscan/) ← drug-adr docs/lamplit-mediscan.html (build_extension.py 가 만듦)
- 급여체크 (lamplit.kr/pro/criteria/) ← drug-adr docs/lamplit-criteria.html (build_criteria.py 가 만듦)
화면 동작(js)·자료·광고는 그 페이지가 drug-adr 주소에서 직접 받으므로, 화면 모양(HTML)이 바뀔 때만 다시 실행하면 됩니다.
사용법: python3 tools/sync_mediscan.py [drug-adr docs 폴더 경로]   (없으면 drug-adr Pages 에서 받음)"""
import os, sys, urllib.request
BASE = sys.argv[1] if len(sys.argv) > 1 else "https://jeremiah-84.github.io/drug-adr/"
PAGES = {"lamplit-mediscan.html": "mediscan", "lamplit-criteria.html": "criteria"}
GATED = {"criteria"}   # 로그인한 승인 의료진만 보는 화면 (assets/progate.js)
CS = '<meta charset="utf-8">'

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(root, "scripts"))
from seo import add_brand, add_meta   # 사이트 아이콘, 링크 미리보기 그림
# 맨 위 로고를 lamplit.kr 그림 로고로 (원래 페이지는 글자 로고)
LOGO = """<style>.lp-logo{--logo-w:150px;width:var(--logo-w);margin-left:calc(var(--logo-w)*-.069);background:url(/assets/logo.svg) left center/contain no-repeat;text-indent:200%;white-space:nowrap;overflow:hidden}</style>
</head>"""
for name, folder in PAGES.items():
    src = os.path.join(BASE, name) if os.path.isdir(BASE) else BASE + name
    html = open(src, encoding="utf-8").read() if os.path.exists(src) else urllib.request.urlopen(src, timeout=30).read().decode("utf-8")
    assert "ADR_CONFIG" in html and 'class="lp-top"' in html, f"lamplit 용 페이지가 아님: {name}"
    if folder in GATED:
        assert CS in html
        html = html.replace(CS, CS + '\n<script src="/assets/progate.js"></script>', 1)
    html = add_brand(html)
    assert html.count("</head>") == 1
    html = html.replace("</head>", LOGO)
    if folder not in GATED:
        html = add_meta(f"pro/{folder}/index.html", html)
    out = os.path.join(root, "pro", folder, "index.html")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    old = open(out, encoding="utf-8").read() if os.path.exists(out) else ""
    if old != html:
        open(out, "w", encoding="utf-8").write(html)
        print("바뀜:", out)
    else:
        print("그대로:", out)
