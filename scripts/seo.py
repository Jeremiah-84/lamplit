"""sitemap.xml 만들기 + 공개 페이지에 og/canonical 메타 넣기.
새 공개 페이지를 만든 뒤 `python3 scripts/seo.py` 한 번 돌리면 됩니다."""
import hashlib, html, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://lamplit.kr"
SKIP_DIRS = ("tools/", "worker/", "pro/account/", "pro/admin/", "pro/login/",
             "pro/lounge/", "pro/cut/", "pro/criteria/", ".git/")

def brand_tags():
    """링크 미리보기 그림 (원본: tools/brand/og.html 을 1200x630 으로 찍은 것)과 사이트 아이콘(favicon.ico 가 있을 때만).
    카카오톡이 옛 그림을 기억하므로 그림이 바뀌면 주소(?v=)도 바뀝니다."""
    v = hashlib.md5(open(os.path.join(ROOT, "assets", "og.jpg"), "rb").read()).hexdigest()[:8]
    icons = [
        '<link rel="icon" href="/favicon.ico" sizes="48x48">',
        '<link rel="icon" href="/assets/icon-192.png" type="image/png" sizes="192x192">',
        '<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">'] if os.path.exists(os.path.join(ROOT, "favicon.ico")) else []
    return "\n".join(icons + [
        f'<meta property="og:image" content="{SITE}/assets/og.jpg?v={v}">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        '<meta property="og:image:alt" content="진료실에서 궁금했던 것, 댁에서 다시. 램플릿">',
        '<meta name="twitter:card" content="summary_large_image">'])

def add_brand(src):
    """</title> 바로 뒤에 넣음. 이미 있으면 새 것으로 바꿈"""
    src = re.sub(r'\n(?:<link rel="icon" href="/favicon.ico"|<meta property="og:image" )[^\0]*?<meta name="twitter:card"[^>]*>', "", src, flags=re.S)
    return src.replace("</title>", "</title>\n" + brand_tags(), 1)

def brand_all():
    for d, dirs, files in os.walk(ROOT):
        rel = os.path.relpath(d, ROOT).replace(os.sep, "/") + "/"
        if rel.startswith((".git/", "tools/", "worker/")) or "index.html" not in files:
            continue
        p = os.path.join(d, "index.html")
        src = open(p, encoding="utf-8").read()
        new = add_brand(src)
        if new != src:
            open(p, "w", encoding="utf-8").write(new)

def pages():
    for d, _, files in os.walk(ROOT):
        for f in files:
            if f != "index.html":
                continue
            rel = os.path.relpath(os.path.join(d, f), ROOT).replace(os.sep, "/")
            if rel.startswith(SKIP_DIRS):
                continue
            src = open(os.path.join(ROOT, rel), encoding="utf-8").read()
            if re.search(r'<meta[^>]+noindex', src):
                continue
            yield rel, src

def url_of(rel):
    return SITE + "/" + rel[: -len("index.html")]

def lastmod(rel):
    out = subprocess.run(["git", "log", "-1", "--format=%cs", "--", rel],
                         cwd=ROOT, capture_output=True, text=True).stdout.strip()
    return out or None

def add_meta(rel, src):
    if 'property="og:title"' in src:
        return src
    t = re.search(r"<title>(.*?)</title>", src, re.S)
    d = re.search(r'<meta name="description" content="([^"]*)"[^>]*>', src)
    if not t:
        return src
    title = html.unescape(t.group(1).strip())
    q = lambda s: html.escape(s, quote=True)
    tags = [f'<link rel="canonical" href="{url_of(rel)}">',
            '<meta property="og:type" content="website">',
            '<meta property="og:site_name" content="램플릿 Lamplit">',
            f'<meta property="og:title" content="{q(title)}">',
            f'<meta property="og:url" content="{url_of(rel)}">']
    if d:
        tags.append(f'<meta property="og:description" content="{d.group(1)}">')
    anchor = d.group(0) if d else t.group(0)
    return src.replace(anchor, anchor + "\n" + "\n".join(tags), 1)

def main():
    brand_all()
    rows = []
    for rel, src in sorted(pages()):
        new = add_meta(rel, src)
        if new != src:
            open(os.path.join(ROOT, rel), "w", encoding="utf-8").write(new)
        rows.append((url_of(rel), lastmod(rel)))
    xml = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for u, m in rows:
        xml.append(f"  <url><loc>{u}</loc>" + (f"<lastmod>{m}</lastmod>" if m else "") + "</url>")
    xml.append("</urlset>\n")
    open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8").write("\n".join(xml))
    print(len(rows), "pages")

if __name__ == "__main__":
    main()
