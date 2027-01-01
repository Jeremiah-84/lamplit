#!/usr/bin/env python3
"""lamplit.kr 정적 페이지 생성기.

실행: python3 tools/build.py   (저장소 루트에서)
- 공통 머리/꼬리는 여기서 한 번만 고치면 모든 페이지에 반영된다.
- 설명 카드 목록은 tools/cards.json. 카드 본문은 cards/<slug>/body.html 이 있으면 그것을 넣고,
  없으면 '감수 중' 자리를 보여 준다. (본문은 감수 뒤에 body.html 로만 넣으면 됨)
"""
import hashlib
import html
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = "https://jeremiah-84.github.io/drug-adr/"  # 기존 도구 주소는 바꾸지 않고 링크만
CHROME = "https://chromewebstore.google.com/detail/emhhmiaaeimebffdpeniddlafgbjkijo"
EDGE = "https://microsoftedge.microsoft.com/addons/detail/oegapkabbhciakmphphaojkebpmddnbi"
BLOG = "https://blog.naver.com/neuromdkr"
INSTA = "https://www.instagram.com/neuro.md.kr/"
SLOGAN = "바쁜 진료실과 집 사이,<br>다음 한 걸음을 비추다"
GUIDE_REVIEWED = "2026-12-22"  # 자료실·상황별 가이드·증상 신호등 감수일 (사용자 확인). 내용을 고치면 다시 감수받고 바꿀 것
REVIEWER = "신경과 전문의 김경우"  # 실명 공개 (2026-12-20 사용자 확인)

import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(ROOT, "tools"))
from easy import EASY  # 약봉투 읽어주기 쉬운 말 (tools/easy.py)
with open(os.path.join(ROOT, "assets", "easy.json"), "w", encoding="utf-8") as _f:
    json.dump(EASY, _f, ensure_ascii=False, separators=(",", ":"))

ICONS = json.load(open(os.path.join(ROOT, "tools", "icons.json"), encoding="utf-8"))  # Lucide (ISC)


def icon(n, cls="ic"):
    return f'<svg class="{cls}" viewBox="0 0 24 24" aria-hidden="true">{ICONS[n]}</svg>'


CARDS = json.load(open(os.path.join(ROOT, "tools", "cards.json"), encoding="utf-8"))
CAT_ICON = {"약 먹는 법": "clock", "신경과 증상": "brain", "신경과 약": "pill", "만성질환 약": "pill-bottle", "어르신·가족": "users", "검사·진료": "scan-line", "신경과 병": "stethoscope", "생활 습관": "activity"}
CATS = ["약 먹는 법", "신경과 증상", "신경과 병", "신경과 약", "만성질환 약", "검사·진료", "어르신·가족", "생활 습관"]

NAV = [("find", "증상·약"), ("my", "내 약"), ("share", "지원제도"), ("pro", "의료진")]


def e(s):
    return html.escape(s, quote=True)


def asset_v(name):
    """공용 CSS·JS가 바뀌면 주소도 바뀌게 해, 브라우저가 옛 파일을 새 페이지에 섞어 쓰지 않게 한다."""
    with open(os.path.join(ROOT, "assets", name), "rb") as f:
        return hashlib.md5(f.read()).hexdigest()[:8]


def search_rows():
    """통합 검색 낱말표(tools/search.txt) → [주소, 이름, 종류, 설명, 낱말, 성분, 119 안내, 카드 제목]"""
    cards = {c["slug"]: c for c in CARDS}
    rows = []
    for line in open(os.path.join(ROOT, "tools", "search.txt"), encoding="utf-8"):
        if not line.strip() or line.startswith("#"):
            continue
        u, name, kind, sub, words, *ids = line.rstrip("\n").split("|")
        title = ""
        red = "!" in kind or sub == "!"
        if not name:
            c = cards.pop(u.split("/")[1])
            name, kind, sub, title = c["short"], "설명 카드", c["title"] if c["title"] != c["short"] else c["gist"], c["title"]
        target = u.split("#")[0]
        assert any(os.path.exists(os.path.join(ROOT, target, f)) for f in ("index.html", "body.html")), f"search.txt: 없는 주소 {u}"
        rows.append([u, name, kind.lstrip("!"), sub, [w for w in words.split(",") if w], [i for i in (ids or [""])[0].split(",") if i], int(red), title])
    assert not cards, f"search.txt 에 빠진 카드: {list(cards)}"
    return rows


# 문단 나누기: 짧은 소개 글(.lead)과 안내 상자, 설명 카드 본문은 PC에서 한 줄에 한 문장씩 보이게 문장 사이에 줄바꿈을 넣는다.
# 휴대폰에서는 site.css가 이 줄바꿈(br.s)을 감춰 자연스럽게 이어진다. 글 원본은 그대로 둔다.
BR = '<br class="s">'
_SENT_END = re.compile(r'[가-힣0-9)”’"」][.?!][”’"」]?(?:</(?:b|a|strong)>)?(\s+)(?=\S)')


def _sentences(h):
    """문장이 끝나는 빈칸들의 (시작, 끝). 괄호나 따옴표 안에서는 나누지 않는다."""
    out = []
    for m in _SENT_END.finditer(h):
        t = re.sub(r"<[^>]+>", "", h[:m.start(1)])
        if t.count("(") == t.count(")") and t.count("“") == t.count("”") and t.count("‘") == t.count("’") and t.count('"') % 2 == 0:
            out.append(m.span(1))
    return out


def _break(h, least):
    cuts = _sentences(h)
    if "<br" in h or len(cuts) + 1 < least or re.search(r"<(?:p|div|button|input|ul|ol)\b", h):
        return h
    for a, b in reversed(cuts):
        h = h[:a] + " " + BR + h[b:]
    return h


def split_lines(body, card=False):
    # 그림 상자와 스크립트 안은 건드리지 않는다
    parts = re.split(r"(<(?:figure|script|style)\b.*?</(?:figure|script|style)>)", body, flags=re.S)
    for i in range(0, len(parts), 2):
        s = re.sub(r'(<p class="lead"[^>]*>)(.*?)(</p>)', lambda m: m[1] + _break(m[2], 2) + m[3], parts[i], flags=re.S)
        s = re.sub(r"(<li>)(.*?)(</li>)", lambda m: m[1] + (_break(m[2], 3) if len(m[2]) > 60 else m[2]) + m[3], s, flags=re.S)
        s = re.sub(r'(<div class="box(?: src| warn)?">)(.*?)(</div>)', lambda m: m[1] + _break(m[2], 2) + m[3], s, flags=re.S)
        s = re.sub(r'(<p class="(?:alert|note)"[^>]*>)(.*?)(</p>)', lambda m: m[1] + _break(m[2], 2) + m[3], s, flags=re.S)
        if card:
            s = re.sub(r'(<p(?: class="urgent")?>)(.*?)(</p>)', lambda m: m[1] + _break(m[2], 2) + m[3], s, flags=re.S)
        parts[i] = s
    return "".join(parts)


def page(path, title, body, cur=None, desc=None, extra_head="", cards_js=False, home=False):
    if not home:
        body = split_lines(body, card=path.startswith("cards/"))
    depth = path.count("/") + 1 if path else 0
    base = "../" * depth
    nav = "".join(
        f'<a href="{base}{k}/"{" aria-current=\"page\"" if k == cur else ""}'
        f'{" class=\"pro\"" if k == "pro" else ""}>{n}</a>'
        for k, n in NAV
    )
    full_title = f"{title} | 램플릿" if title else "램플릿 Lamplit — 바쁜 진료실과 집 사이, 다음 한 걸음을 비추다"
    d = desc or "신경과 전문의가 만들고 감수하는 약·의료 정보. 진료실에서 궁금했던 것을 댁에서 다시 보는 곳, 램플릿."
    cj = ""
    if cards_js:
        cj = (f"<script>window.LAMPLIT_SEARCH={json.dumps(search_rows(), ensure_ascii=False, separators=(',', ':'))};</script>\n"
              f'<script defer src="{base}assets/search.js?v={asset_v("search.js")}"></script>\n')
    doc = f"""<!DOCTYPE html>
<html lang="ko" data-size="m">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(full_title)}</title>
<meta name="description" content="{e(d)}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=Noto+Serif+KR:wght@300;400;600&family=Gowun+Batang:wght@400;700&display=swap">
<link rel="stylesheet" href="{base}assets/site.css?v={asset_v('site.css')}">
<script>document.documentElement.classList.add('js');try{{var s=localStorage.getItem('lamplit.size');if(s)document.documentElement.setAttribute('data-size',s)}}catch(e){{}}</script>
{extra_head}</head>
<body>
<a class="skip" href="#main">본문으로 바로 가기</a>
<header class="top"><div class="wrap">
<a class="logo" href="{base or './'}" aria-label="램플릿 Lamplit 처음으로"><span>Lamplit</span></a>
<nav class="main" aria-label="주 메뉴">{nav}</nav>
<button class="sizebtn" type="button" aria-label="글씨 크기 바꾸기">가<b>가</b></button>
</div></header>
<main id="main"{' class="home"' if home else ' class="page"'}>
{body}
</main>
<footer class="site"><div class="wrap">
<a href="{base}about/">만든 사람과 원칙</a><a href="{base}privacy/">개인정보처리방침</a><a href="{base}about/#report">오류 알리기</a><a href="{BLOG}" target="_blank" rel="noopener">블로그</a><a href="{INSTA}" target="_blank" rel="noopener">인스타그램</a><a href="{base}about/#credits">사진 출처</a><br>
이 사이트의 정보는 일반적인 안내이며 진료를 대신하지 않습니다. 약은 의사·약사와 상의 없이 끊거나 바꾸지 마세요.<br>
운영: 노트랩(NoteLab) · 설명 카드 감수: {e(REVIEWER)}
</div></footer>
{cj}<script src="{base}assets/site.js?v={asset_v('site.js')}"></script>
<script defer src="/assets/cfa.js"></script>
</body>
</html>
"""
    out = os.path.join(ROOT, path, "index.html") if path else os.path.join(ROOT, "index.html")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        f.write(doc)


def tag(t, cls=""):
    return f'<span class="tag {cls}">{t}</span>'


SOON = tag("준비 중", "soon")


def item(href, name, sub, t="", ext=False):
    tgt = ' target="_blank" rel="noopener"' if ext else ""
    if href:
        return f'<a class="card" href="{href}"{tgt}><b>{name}{t}</b><small>{sub}</small></a>'
    return f'<div class="card" aria-disabled="true"><b>{name}{t}</b><small>{sub}</small></div>'


# 광고: 쿠팡 파트너스 배너. 어떤 광고를 낼지는 drug-adr 의 docs/ads.json 한 곳에서 정합니다.
# 광고 틀은 다른 주소(jeremiah-84.github.io → 그 안에서 쿠팡 주소)에서 열려, 이 사이트에 저장한
# 약 지갑·질문 노트 같은 정보를 읽을 수 없습니다. 광고 코드를 lamplit.kr 주소에서 직접 실행하지 마세요.
AD_SRC = "https://jeremiah-84.github.io/drug-adr/ad.html?theme=light&from=lamplit"


def ad_slot():
    return ('<aside class="ad" aria-label="광고"><span class="label">광고</span>'
            f'<iframe class="adframe" src="{AD_SRC}" title="광고" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" '
            'sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-same-origin" scrolling="no"></iframe></aside>')


def search_box(base):
    return f"""<form id="sitesearch" class="search" role="search" data-base="{base}" autocomplete="off">
<label for="q" class="ask">무엇이 궁금하신가요?</label>
<input id="q" name="q" type="search" placeholder="예: 두통, 타이레놀, MRI" enterkeyhint="search" aria-describedby="qhelp">
<button type="submit">찾기</button>
<small id="qhelp">증상, 약 이름, 검사 이름으로 찾아보세요.</small>
</form>
<p id="hitsn" class="hits__n" role="status"></p>
<div id="hits" tabindex="-1"></div>"""


def cards_list(base):
    out = []
    for i, cat in enumerate(CATS):
        cs = [c for c in CARDS if c["cat"] == cat]
        if not cs:
            continue
        out.append(f"<h2 id=\"c{i}\">{cat}</h2><div class=\"grid\">")
        for c in cs:
            out.append(item(f"{base}cards/{c['slug']}/", f"{e(c['short'])} 카드", e(c["title"] if len(c["gist"]) > 32 and c["title"] != c["short"] else c["gist"] if c["title"] == c["short"] else f"{c['title']} — {c['gist']}")))
        out.append("</div>")
    return "\n".join(out)


# ---------- 첫 화면 (잡지 콘셉트: 표지 → 이번 호 차례 → 꼭지들) ----------
CAT_COUNT = {cat: sum(1 for c in CARDS if c["cat"] == cat) for cat in CATS}


def kicker(no, en, ko):
    return f'<p class="kicker"><span class="no">No. {no:02d}</span><span class="en">{en}</span><span class="ko">{ko}</span></p>'


HERO_CARDS = ["headache-overuse", "numbness", "memory", "parkinson-timing", "sleeping-pills", "home-bp"]
HERO_LEAD = "두통·치매·파킨슨·손발 저림부터 약 부작용까지, 큰 글씨와 쉬운 말로. 로그인 없이 바로 읽으세요."
HERO_H1 = '<h1 data-part><span class="hero__pre">바쁜 진료실과 집 사이, 다음 한 걸음을 비추다</span><span class="hero__main"><span class="hero__mark">진료실에서 궁금했던 것,</span><br><span class="hero__mark">댁에서 다시</span></span></h1>'

home = f"""
<section class="band hero" id="hero" data-enter>
<div class="wrap hero__grid">
<div class="hero__words">
<p class="issue" data-part><span>The Care Issue</span><span>2026 겨울</span></p>
{HERO_H1}
<p class="lead" data-part>{HERO_LEAD}</p>
<a class="byline" data-part href="about/"><img src="assets/kim-kyoungwoo.jpg" alt="" width="52" height="52"><span><b>{e(REVIEWER)}</b><small>설명 카드를 쓰고 감수합니다&nbsp;→</small></span></a>
<div class="doors" data-part>
<a class="door door--main" href="cards/"><b>설명 카드 찾기</b><small>진료실에서 들은 설명 다시 보기</small></a>
<a class="door" href="my/"><b>내 약 확인하기</b><small>부작용·같이 먹는 약·약봉투</small></a>
<a class="door" href="my/visit/"><b>진료 질문 정리하기</b><small>물어볼 것 미리 적기</small></a>
</div>
<div data-part>
{search_box("")}
<p class="chips"><span>먼저 보면 좋은 카드</span>{"".join(f'<a href="cards/{x["slug"]}/">{e(x["short"])}</a>' for k in HERO_CARDS for x in CARDS if x["slug"] == k)}</p>
</div>
</div>
<figure class="hero__pic" data-part><div class="hero__cover"><img src="assets/hero-cover-3.jpg" alt="잡지 표지처럼 꾸민 그림: 병원 정원 산책로에서 흰 가운을 입은 의사가 태블릿을 보며 환자복 차림의 할머니와 나란히 걷는 모습" width="864" height="1152"><video class="loopvid hero__walk" muted loop playsinline preload="none" width="790" height="820" aria-hidden="true" tabindex="-1" data-loop><source data-src="assets/hero-walk.webm" type="video/webm"><source data-src="assets/hero-walk.mp4" type="video/mp4"></video><button class="hero__pause" type="button" title="이 페이지의 움직이는 그림 멈춤·재생" hidden>멈춤</button></div><figcaption>표지 · AI 생성 이미지</figcaption></figure>
</div>
</section>

<section class="band" id="cards">
<div class="wrap">
{kicker(1, "Explained", "진료실 설명 카드")}
<div class="spread">
<h2>분야별로 모은 설명 카드</h2>
<p class="lead">의사가 자주 하는 설명을 큰 글씨 카드로 정리했어요.<br>분야를 골라보세요.</p>
</div>
<ol class="index" data-reveal="stagger">
{"".join(f'<li><a href="cards/#c{i}"><span class="no">{i + 1:02d}</span><b>{cat}</b><small>카드 {CAT_COUNT[cat]}개</small></a></li>' for i, cat in enumerate(CATS))}
</ol>
<p class="actions"><a class="btn ghost" href="cards/">설명 카드 전체 보기</a></p>
</div>
</section>

<section class="band story" id="story" data-signature data-own data-pin>
<div class="story__stick">
<div class="wrap story__grid">
<div class="story__words">
{kicker(2, "History", "오늘의 약 이야기")}
<h2>약 하나가 점 하나</h2>
<div id="today" class="today" data-src="{P}portal/history.json">
<p>우리가 먹는 약이 언제, 어떤 계기로 세상에 나왔는지 따라가 보세요.</p>
</div>
<p class="actions"><a class="btn" href="find/history/">약의 역사 보기</a></p>
</div>
<div class="story__track"><a class="story__pic" href="find/history/" aria-label="약의 역사 타임라인 크게 보기"><img src="assets/history-preview.jpg" alt="약의 역사 타임라인: 1815년부터 지금까지 약 하나가 점 하나로 쌓인 그림" width="1200" height="467" loading="lazy"></a></div>
</div>
</div>
</section>

<section class="band" id="family">
<div class="wrap">
{kicker(3, "Family", "부모님과 함께")}
<div class="split">
<figure class="split__pic" data-reveal="up"><div class="split__cover"><img src="assets/pill-organizer-2.webp" alt="저녁 햇살이 드는 나무 식탁 위 월요일부터 일요일까지 칸이 나뉜 약통, 찻잔과 안경, ‘약 챙겨드세요!’ 쪽지" width="1152" height="864" loading="lazy"><video class="loopvid steam" muted loop playsinline preload="none" width="224" height="320" aria-hidden="true" tabindex="-1" data-loop><source data-src="assets/tea-steam.webm" type="video/webm"><source data-src="assets/tea-steam.mp4" type="video/mp4"></video></div><figcaption>요일별 약통 · AI 생성 이미지</figcaption></figure>
<div class="prose">
<h2>부모님 휴대폰에 램플릿 넣어 드리기</h2>
<p class="first">부모님 휴대폰에서 <b>네이버</b>를 열고 <b>“램플릿”</b>을 검색해 들어온 뒤,</p>
<ul class="steps">
<li><b>갤럭시:</b> 메뉴 ☰ → <b>“현재 페이지 추가”</b> 또는 <b>“홈 화면에 추가”</b></li>
<li><b>아이폰:</b> 아래 가운데 공유 버튼 → <b>“홈 화면에 추가”</b></li>
</ul>
<p>홈 화면의 램플릿 아이콘을 누르면 바로 들어옵니다. 오른쪽 위 <b>가가</b> 버튼으로 글씨를 크게 할 수 있어요.</p>
<p class="actions"><a class="btn ghost" href="cards/caregiver/">부모님 약 챙기기 카드</a></p>
</div>
</div>
</div>
</section>

<section class="band" id="share">
<div class="wrap">
{kicker(4, "Resources", "지원제도 · 자료실")}
<div class="spread">
<h2>진료실 밖에서 꼭 필요한 자료</h2>
<p class="lead">진단을 받은 뒤 환자와 가족이 실제로 찾아야 하는 제도와 신청 방법을 쉬운 말로 모았어요.</p>
</div>
<ol class="index" data-reveal="stagger">
<li><a href="share/#ltc"><span class="no">01</span><b>노인장기요양보험</b><small>등급 신청부터 방문요양까지</small></a></li>
<li><a href="share/#dementia"><span class="no">02</span><b>치매 진단 뒤 받을 수 있는 지원</b><small>치매안심센터 · 치료관리비</small></a></li>
<li><a href="share/#rare"><span class="no">03</span><b>희귀·중증난치질환 산정특례</b><small>파킨슨병 등 본인부담 경감</small></a></li>
</ol>
<p class="actions"><a class="btn ghost" href="share/">자료실 전체 보기</a></p>
</div>
</section>

<section class="band" id="ai">
<div class="wrap">
{kicker(5, "Learning AI", "AI 배우기")}
<div class="spread">
<h2>AI, 처음부터 하나씩</h2>
<p class="lead">한 번도 안 써 보셨어도 괜찮아요. 하루 한 장, 카카오톡에서 켜는 것부터 큰 글씨로 따라 해요.</p>
</div>
<ol class="index" data-reveal="stagger">
<li><a href="ai/kakao/"><span class="no">01</span><b>카카오톡에서 바로 켜기</b><small>새로 깔 것도, 가입할 것도 없이</small></a></li>
<li><a href="ai/health/"><span class="no">02</span><b>건강 질문은 이렇게</b><small>진단은 의사에게, 준비는 AI와</small></a></li>
<li><a href="ai/scam/"><span class="no">03</span><b>AI로 속이는 사람들</b><small>가짜 목소리, 가짜 의사 영상</small></a></li>
</ol>
<p class="actions"><a class="btn ghost" href="ai/">12장 차례 보기</a></p>
</div>
</section>

<section class="band" id="more">
<div class="wrap">
{kicker(6, "Journal", "신경과 전문의의 건강노트")}
<div class="spread">
<h2>같은 의사가 쓰는 블로그와 인스타그램</h2>
<p class="lead">진료실에서 자주 받는 질문을 쉬운 글과 그림으로 올립니다.</p>
</div>
<ol class="index two" data-reveal="stagger">
<li><a href="{BLOG}" target="_blank" rel="noopener"><span class="no">B</span><b>네이버 블로그</b><small>「신경과 전문의의 건강노트」 — 증상과 약 이야기를 차근차근</small></a></li>
<li><a href="{INSTA}" target="_blank" rel="noopener"><span class="no">I</span><b>인스타그램 @neuro.md.kr</b><small>한 장씩 넘겨 보는 그림 카드로 짧게</small></a></li>
</ol>
</div>
</section>

<section class="band pro-band" id="pro">
<div class="wrap">
{kicker(7, "For Clinicians", "의료진")}
<div class="split">
<div>
<h2>의료진이신가요?</h2>
<p>처방 화면 옆에서 쓰는 약 부작용 확장프로그램, 급여체크, 의료계·AI·증시 소식을 따로 모아 두었습니다.</p>
<p class="actions"><a class="btn" href="pro/">의료진 영역으로</a></p>
</div>
<figure class="split__pic" data-reveal="up"><div class="split__cover pen" data-pen><img src="assets/penlight.webp" alt="불빛을 비추는 신경과 진찰용 흰색 펜라이트" width="1117" height="750" loading="lazy"><img class="pen__off" src="assets/penlight-off.webp" alt="" width="1117" height="750" loading="lazy"><img class="pen__press" src="assets/penlight-press.webp" alt="" width="140" height="140" loading="lazy"></div><figcaption>펜라이트 · AI 생성 이미지</figcaption></figure>
</div>
</div>
</section>

<section class="band ad-band" aria-label="광고">
<div class="wrap">{ad_slot()}</div>
</section>

<section class="band close" id="close">
<div class="wrap colophon">
<p class="kicker"><span class="en">Colophon</span><span class="ko">만든 사람과 근거</span></p>
<blockquote>“누가, 무엇을 보고 썼는지 밝힙니다.”</blockquote>
<p>설명 카드에는 감수자·감수일·근거를 적습니다.<br>약 사전은 식약처 자료를 자동으로 정리한 것이라 원문 링크를 함께 답니다.</p>
<p>근거: 식약처 의약품 허가정보 · 심평원 급여기준 · DUR.<br>감수: {e(REVIEWER)}.</p>
<p class="actions"><a class="btn" href="cards/">설명 카드 찾기</a><a class="btn ghost" href="about/">만든 사람 보기</a></p>
</div>
</section>
"""
page("", "", home, cards_js=True, home=True,
     extra_head='<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@500&display=swap">\n'
                f'<script defer src="assets/timeline.js?v={asset_v("timeline.js")}"></script>\n'
                '<meta name="naver-site-verification" content="c7abc943e3a693a904d27144a2fe0cb4a32ab06e">\n<meta name="google-site-verification" content="xb7QrWjxvBG38w-rvaNHTwgLiDcrIRWkwgVkk_SFflo">\n')


# ---------- 찾기 ----------
find = f"""
<h1>증상·약 찾기</h1>
<p class="lead">처음 오셨다면 여기서 시작하세요. 진료실에서 들은 설명, 내 약의 부작용, 모르는 알약, 약 이야기를 찾습니다.</p>
{search_box("../")}
<h2>진료실 설명 카드</h2>
<div class="grid">
{item("../cards/", "설명 카드 전체", "의사가 진료실에서 자주 하는 설명을 큰 글씨로.")}
</div>
<h2>약 찾아보기</h2>
<div class="grid">
{item("drug/", "약 사전 · 부작용", "약 이름을 넣으면 식약처 허가사항의 부작용을 쉬운 말로")}
{item("check/", "같이 먹어도 되나요?", "먹는 약 여러 개를 넣고 병용금기·겹치는 약 확인")}
{item("guides/", "상황별 가이드", "약을 깜빡했을 때, 먹는 시간, 남은 약 버리기 등")}
{item("dependence/", "약물 의존·중독", "수면제·진통제 등 의존이 생길 수 있는 약 바로 알기")}
{item("news/", "안전 소식", "식약처가 발표한 의약품 회수·판매중지 소식")}
{item("../my/read/", "약봉투 읽어주기", "약봉투를 찍으면 무슨 약인지 쉬운 말로, 소리로", tag("새로", "new"))}
{item("pill/", "알약 모양 · 바코드", "모르는 알약을 모양으로, 약 상자는 바코드로 찾기")}
{item("signal/", "증상 신호등", "두통·어지럼·저림·떨림을 빨강(바로 119)·노랑·초록으로", tag("새로", "new"))}
</div>
<h2>AI 배우기</h2>
<div class="grid">
{item("../ai/", "AI, 처음부터 하나씩", "카카오톡에서 켜기부터 사기 막기까지, 하루 한 장씩 12장", tag("새로", "new"))}
</div>
<h2>약 이야기</h2>
<a class="histcard" href="history/">
<img src="../assets/history-preview.jpg" alt="약의 역사 타임라인: 1815년부터 지금까지 약 하나가 점 하나로 쌓인 그림" width="1200" height="467" loading="lazy">
<span><b>약의 역사, 허가일로 따라가기</b>아스피린부터 최신 약까지, 우리가 먹는 약이 언제 어떻게 세상에 나왔는지. 점을 누르면 개발 이야기가 나와요.<em>크게 보기 →</em></span>
</a>
{ad_slot()}
"""
page("find", "증상·약 찾기", find, cur="find", cards_js=True)

# ---------- 약 이야기 (약의 역사) ----------
# drug-adr 포털의 약의 역사 페이지(tools/history/)를 램플릿 머리·꼬리 안으로 옮겨 그림.
# 자료(json)는 drug-adr가 매월 갱신하는 것을 그대로 불러옴. 새로 바꾸려면 tools/history/ 세 파일을 다시 복사.
import re as _re
_HD = os.path.join(ROOT, "tools", "history")
def _rd(n):
    with open(os.path.join(_HD, n), encoding="utf-8") as f:
        return f.read()

def _blocks(css):
    """CSS를 (머리말, 본문) 블록 목록으로 나눔 (한 단계 @media 중첩까지)."""
    out, i, n = [], 0, len(css)
    while i < n:
        j = css.find("{", i)
        if j < 0:
            break
        head = css[i:j].strip()
        depth, k = 1, j + 1
        while k < n and depth:
            if css[k] == "{": depth += 1
            elif css[k] == "}": depth -= 1
            k += 1
        out.append((head, css[j + 1:k - 1]))
        i = k
    return out

def _scope(css, pre=".hist"):
    css = _re.sub(r"/\*.*?\*/", "", css, flags=_re.S)
    css = _re.sub(r"@import[^;]*;", "", css)
    res = []
    for head, body in _blocks(css):
        if head.startswith("@media"):
            if "prefers-color-scheme" in head:
                continue
            res.append(head + "{" + _scope(body, pre) + "}")
        elif head.startswith("@"):
            res.append(head + "{" + body + "}")
        else:
            sels = []
            for s in head.split(","):
                s = s.strip()
                if not s:
                    continue
                if _re.match(r"^(:root|html|body)\b", s):
                    s = pre + _re.sub(r"^(:root|html|body)(:not\([^)]*\))?", "", s)
                else:
                    s = pre + " " + s
                sels.append(s)
            body = _re.sub(r"font-family:[^;}]*;?", "", body)
            res.append(",".join(sels) + "{" + body + "}")
    return "".join(res)

_src = _rd("history.html")
_style = _re.search(r"<style>(.*?)</style>", _src, _re.S).group(1)
_style = "".join(h + "{" + b + "}" for h, b in _blocks(_re.sub(r"/\*.*?\*/", "", _style, flags=_re.S)) if "prefers-color-scheme" not in h)
_main = _re.search(r"<main><div class=\"wrap\">(.*?)</div></main>", _src, _re.S).group(1)
_sheet = _re.search(r"(<div id=\"sheetRoot\">.*?)\s*<script src=\"portal.js\">", _src, _re.S).group(1)
_js = _re.search(r"<script src=\"portal.js\"></script>\s*<script>(.*?)</script>", _src, _re.S).group(1)
_js = _js.replace("href=\"drug.html?id=", "href=\"/find/drug/?id=")
# 점 색을 모두 빛나는 금색 하나로 (2026-12-20 사용자 요청)
_js = _js.replace("g.fillStyle='rgba(233,240,237,.45)'", "g.fillStyle='rgba(214,160,52,.6)'").replace("rgba(76,201,166,", "rgba(240,196,92,")
# 작은 점도 입체로: 금색 위에 왼쪽 위 반사광
_js = _js.replace("g.fill();\n  TOPS=", "g.fill();g.fillStyle='rgba(255,243,210,.75)';g.beginPath();for(const h of hits){if(h[2]===hovX)continue;const hx=h[0]-r*.32,hy=h[1]-r*.32;g.moveTo(hx+r*.36,hy);g.arc(hx,hy,r*.36,0,7)}g.fill();\n  TOPS=")
_js = _js.replace("g.fillStyle='#ffffff';g.beginPath();g.arc(h[0],h[1],r+extra,0,7)", "g.fillStyle='#ffe7a8';g.beginPath();g.arc(h[0],h[1],r+extra,0,7)")
# 중요 약물(큰 점) 크기 절반 → 쌓는 간격도 줄임
_js = _js.replace("STEP=W<640?18:21", "STEP=W<640?11:12").replace("const w=labels?p.lw+30:19", "const w=labels?p.lw+22:11").replace("q.x1>p.x-9", "q.x1>p.x-5").replace("x0:p.x-9", "x0:p.x-5")
_style += """
.stage{--gold:#f0c45c;--c-pain:var(--gold);--c-inf:var(--gold);--c-cv:var(--gold);--c-neuro:var(--gold);--c-meta:var(--gold);--c-onc:var(--gold);--c-gi:var(--gold);--c-etc:var(--gold);
 background:radial-gradient(120% 90% at 50% 110%,#3a2a0e 0,transparent 60%),var(--s-bg)}
/* 바탕·글자·선 색을 지금 사이트(잡지 콘셉트) 색으로 (2026-12-21 사용자 요청: 예전 회색 바탕 → 현재 바탕) */
.hist{--bg:#fff;--bg2:#fffdf8;--paper:#fff;--ink:#23201c;--ink2:#3a352f;--muted:#5a544c;--line:#e4dfd6;--line2:#cfc6b8;
 --accent:#8a6a3b;--accent-2:#6f5430;--accent-ink:#fff;--accent-soft:#f6efe3;--accent-tint:#fffdf8;--rule:#e4dfd6;--strong:#23201c;
 --warn:#8a6a3b;--warn-soft:#f6efe3}
.hist{--c-pain:#b8892a;--c-inf:#b8892a;--c-cv:#b8892a;--c-neuro:#b8892a;--c-meta:#b8892a;--c-onc:#b8892a;--c-gi:#b8892a;--c-etc:#b8892a}
.pt i{left:8.5px;top:8.5px;width:9px;height:9px;background:radial-gradient(circle at 34% 30%,#fff6d6 0,#f6cf6a 32%,#d39a2c 68%,#8a5a12 100%);
 box-shadow:0 1px 2px rgba(0,0,0,.6),0 0 8px 2px rgba(240,196,92,.45),0 0 20px 4px rgba(240,196,92,.18)}
.pt b{left:20px;top:4px}
.pt:hover i,.pt:focus-visible i,.pt.on i{transform:scale(1.8)}
.brush .m{box-shadow:0 0 4px rgba(240,196,92,.6)}
"""
_js = _js.replace("fetch('history.json')", f"fetch('{P}portal/history.json')")
_pjs = _rd("portal.js")
_ic = _re.search(r"const IC=\{.*?\n\};", _pjs, _re.S).group(0)
_shim = f"""(function(){{
{_ic}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}}[c]));
const icon=(n,c='i')=>`<svg class="${{c}}" viewBox="0 0 24 24" aria-hidden="true">${{IC[n]||''}}</svg>`;
document.querySelectorAll('.hist i[data-i]').forEach(e=>e.outerHTML=icon(e.dataset.i));
const norm=s=>String(s).toLowerCase().replace(/[\\s\\-·()（）]/g,'');
window.Portal={{DATA:'{P}data/',esc,norm,icon}};
}})();"""
with open(os.path.join(ROOT, "find", "history", "history.css"), "w", encoding="utf-8") as f:
    f.write("/* 자동 생성: tools/build.py가 tools/history/portal.css를 .hist 안으로 가둔 것 */\n" + _scope(_rd("portal.css")) + "\n" + _style)

history_page = f"""
<div class="crumb"><a href="../">증상·약</a> › 약 이야기</div>
<h1>약의 역사, 허가일로 따라가기</h1>
<p class="lead">지금 우리가 먹는 약들이 언제, 어떤 계기로 세상에 나왔는지 시간 순서로 모았어요. 점 하나가 약 하나이고, 점을 누르면 개발 배경과 그 시절 이야기가 나와요.</p>
<div class="hist">
{_main}
</div>
<div class="hist">{_sheet}</div>
<script>
// ?id=약이름 으로 들어오면 그 약을 바로 엶
(function(){{var id=new URLSearchParams(location.search).get('id');if(id&&/^[a-z0-9-]+$/.test(id)&&!location.hash)history.replaceState(null,'',location.pathname+location.search+'#'+id)}})();
{_shim}
</script>
<script>{_js}</script>
"""
page("find/history", "약 이야기 · 약의 역사", history_page, cur="find",
     desc="아스피린부터 최신 약까지, 우리가 먹는 약이 언제 어떻게 세상에 나왔는지 허가일 순서로 살펴보세요.",
     extra_head='<link rel="stylesheet" href="history.css">\n')


# ---------- 약 찾아보기 (drug-adr 포털 페이지를 램플릿 양식으로) ----------
# tools/portal/ 에 drug-adr docs/portal 의 페이지·portal.js·portal.css 를 복사해 둠.
# 머리·꼬리는 램플릿 것을 쓰고, 포털 CSS는 .port 안으로 가두며 머리·메뉴·제목 글꼴 규칙은 버림.
# 자료(json)는 drug-adr가 매월 갱신하는 GitHub Pages 것을 그대로 불러옴.
_PD = os.path.join(ROOT, "tools", "portal")
def _prd(n):
    with open(os.path.join(_PD, n), encoding="utf-8") as f:
        return f.read()

_DROP = _re.compile(r"^(\*|html|body|a|main|h1|h2|h3|\.wrap|\.top|\.logo|\.nav|\.foot|\.hero|\.lead|\.page-head|\.crumb|\.ad|\.band|\.br-d|\.pill|\.trust-row|\.stats?|\.promo|\.section|\.sec-head)\b")
def _pscope(css):
    css = _re.sub(r"/\*.*?\*/", "", css, flags=_re.S)
    css = _re.sub(r"@import[^;]*;", "", css)
    res = []
    for head, body in _blocks(css):
        if head.startswith("@media"):
            if "prefers-color-scheme" in head:
                continue
            inner = _pscope(body)
            if inner:
                res.append(head + "{" + inner + "}")
        elif head.startswith("@"):
            res.append(head + "{" + body + "}")
        else:
            if _re.match(r"^:root\[|^:root:not", head):
                continue
            sels = []
            for sel in head.split(","):
                sel = sel.strip()
                if not sel or _DROP.match(sel):
                    continue
                if sel == ":root":
                    sel = ".port"
                else:
                    sel = ".port " + sel
                sels.append(sel)
            if sels:
                body = _re.sub(r"font-family:[^;}]*;?", "", body)
                res.append(",".join(sels) + "{" + body + "}")
    return "".join(res)

_PORT_CSS = _pscope(_prd("portal.css")) + """
.port{--bg:#fff;--bg2:#faf7f1;--paper:#fff;--ink:#23201c;--ink2:#3f3a33;--muted:#5a544c;--line:#e4dfd6;--line2:#d3cbbd;
 --accent:#8a6a3b;--accent-2:#6f5428;--accent-ink:#fff;--accent-soft:#f6efe3;--accent-tint:#fbf7f0;--rule:#d3cbbd;--strong:var(--key);
 --shadow:0 1px 1px rgba(35,32,28,.05),0 2px 4px rgba(35,32,28,.06),0 8px 18px rgba(35,32,28,.08);--shadow-lg:0 2px 4px rgba(35,32,28,.06),0 16px 36px rgba(35,32,28,.12);
 --radius:0;--radius-sm:0;color:var(--ink)}
.port .tile b,.port .card .t{font-family:var(--serif);font-weight:400;font-size:1.15rem}
.port .tile,.port .card{background:#fff;border:1px solid #ece6db;box-shadow:var(--shadow)}
.port a.tile{border-top:3px solid var(--accent)}
.port .btn{border-radius:0}.port .btn:not(.ghost){background:var(--key);border-color:var(--key)}.port .btn:not(.ghost):hover{background:var(--key-deep);border-color:var(--key-deep)}
.port h2{margin:56px 0 18px}
.port .phead{margin-bottom:8px}
.port .phead .search{max-width:none;margin-top:8px}
.port article.post{max-width:820px;margin:0}
.port article.post h2{font-family:var(--serif);font-weight:400}
.port .q{font-size:.92rem}
.port .card{padding:20px 22px}
.port .about-drug{margin:0 0 32px;padding:24px 26px;background:#fff;border:1px solid #ece6db;border-top:3px solid var(--accent);box-shadow:var(--shadow)}
.port .about-drug h2{margin:0 0 12px}
.port .about-drug .easy{font-size:1.2rem;margin:0 0 6px}
.port .about-drug .tip{color:var(--ink2);margin:0 0 14px}
.port .about-drug .cls{margin:0 0 4px;color:var(--ink2)}.port .about-drug .cls span{color:var(--muted);margin-right:8px}
.port .about-drug h3{font-size:1.15rem;margin:26px 0 10px;padding-top:18px;border-top:1px solid #ece6db}
.port .about-drug .doc p{margin:0 0 8px;line-height:1.75}.port .about-drug .doc .st{font-weight:700;margin-top:12px}
.port .about-drug .doc.clamp{max-height:15em;overflow:hidden;-webkit-mask-image:linear-gradient(#000 70%,transparent);mask-image:linear-gradient(#000 70%,transparent)}
.port .about-drug .more{margin:6px 0 0;padding:10px 18px;min-height:44px;background:#fff;border:1px solid var(--ink);font:inherit;font-weight:700;cursor:pointer}
.port .about-drug .warn{background:#fff7e8;border-left:3px solid var(--accent);padding:10px 14px;margin:0 0 12px;font-size:.95rem}
.port .about-drug .src{color:var(--muted);font-size:.86rem;margin:14px 0 0}
.port .organ .card{padding:20px 22px}
"""
_pjs = _prd("portal.js")
_pjs = _re.sub(r"// data-chrome=\"own\".*?\n\}\n(?=fetch\(DATA)", "", _pjs, flags=_re.S)
_pjs = _pjs.replace("const DATA=B+'../data/';", f"const DATA='{P}data/';")
_pjs = _re.sub(r"// 첫 화면과 같은 제목 글꼴\n[^\n]*\n", "", _pjs)
_pjs = _pjs.replace("document.querySelectorAll('i[data-i]')", "document.querySelectorAll('.port i[data-i]')")
os.makedirs(os.path.join(ROOT, "find", "drug"), exist_ok=True)
with open(os.path.join(ROOT, "assets", "portal.css"), "w", encoding="utf-8") as f:
    f.write("/* 자동 생성: tools/build.py가 tools/portal/portal.css를 .port 안으로 가둔 것 */\n" + _PORT_CSS)
with open(os.path.join(ROOT, "assets", "portal.js"), "w", encoding="utf-8") as f:
    f.write("/* 자동 생성: tools/build.py가 tools/portal/portal.js에서 머리·꼬리를 뺀 것. 자료는 drug-adr Pages */\n" + _pjs)

# 포털 안 링크 → 램플릿 주소
_LINKS = [
    ("guide/acetaminophen.html", "/find/guides/acetaminophen/"), ("guide/timing.html", "/find/guides/timing/"),
    ("guide/missed-dose.html", "/find/guides/missed-dose/"), ("guide/disposal.html", "/find/guides/disposal/"),
    *[(f"guide/{g}.html", f"/find/guides/{g}/") for g in ("otc", "pregnancy", "elderly", "food", "drowsy", "antibiotics", "supplements")],
    ("../check.html", "/find/check/"), ("../drug.html", "/find/drug/"), ("../guides.html", "/find/guides/"), ("../index.html", "/find/"),
    ("drug.html", "/find/drug/"), ("check.html", "/find/check/"), ("guides.html", "/find/guides/"),
    ("dependence.html", "/find/dependence/"), ("news.html", "/find/news/"), ("about.html#report", "/about/#report"),
    ("index.html", "/find/"),
]
def _plinks(h):
    h = h.replace('href="../"', 'href="/pro/mediscan/"')  # 메디스캔 프로 웹 버전 (lamplit 으로 옮김)
    for a, b in _LINKS:
        h = h.replace(f'href="{a}', f'href="{b}')
    return h.replace("약 바로알기", "램플릿")

def _crumb(t, mid=None):
    m = f' › <a href="/find/guides/">상황별 가이드</a>' if mid else ""
    return f'<div class="crumb"><a href="/find/">증상·약</a>{m} › {t}</div>'

def port_page(src, out, title, desc, crumb_t, sub=False):
    h = _prd(src)
    style = _re.search(r"<style>(.*?)</style>", h, _re.S)
    style = _pscope(style.group(1)) if style else ""
    head = _re.search(r'<section class="page-head"><div class="wrap">(.*?)</div></section>', h, _re.S)
    head = head.group(1) if head else ""
    head = _re.sub(r'<div class="crumb"[^>]*>.*?</div>', "", head, flags=_re.S)
    main = _re.search(r"<main><div class=\"wrap\"[^>]*>(.*?)</div></main>", h, _re.S).group(1)
    if sub:
        main = _re.sub(r'<div class="crumb">.*?</div>', "", main, flags=_re.S)
        main, n = _re.subn(r'<div class="meta">상황별 가이드 · (.*?)</div>', lambda m: f'<div class="meta">감수: {e(REVIEWER)} · 감수일: {GUIDE_REVIEWED}<br>{m.group(1)}</div>', main)
        assert n == 1, src
    scripts = _re.findall(r"<script>(.*?)</script>", h, _re.S)
    js = "\n".join(scripts)
    # drug.html 은 제목 줄(crumb)을 스스로 다시 그림 → 램플릿 식으로
    js = js.replace("C.innerHTML=`<a href=\"index.html\">홈</a> / <a href=\"drug.html\">약 사전</a>${crumb?' / '+esc(crumb):''}`",
                    "C.innerHTML=`<a href=\"/find/\">증상·약</a> › <a href=\"/find/drug/\">약 사전</a>${crumb?' › '+esc(crumb):''}`")
    js = js.replace("C.innerHTML='<a href=\"index.html\">홈</a> / 약 사전'", "C.innerHTML='<a href=\"/find/\">증상·약</a> › 약 사전'")
    if src == "drug.html":
        # 부작용 위에 '이 약은' 설명: 쉬운 말(램플릿 easy.json, 감수 중) + 식약처 약효 분류·허가 효능·효과(brief.json, 원문)
        js = js.replace('out.innerHTML=`<div class="layout"><div>', 'const AB=await aboutHtml(id,r);out.innerHTML=`<div class="layout"><div>${AB}', 1)
        js += """
let BRIEF=null,EASY=null;
async function aboutHtml(id,x){
  if(!BRIEF)BRIEF=fetch(DATA+'brief.json').then(r=>r.json()).catch(()=>({}));
  if(!EASY)EASY=fetch('/assets/easy.json').then(r=>r.json()).catch(()=>({use:{}}));
  const [b,e]=await Promise.all([BRIEF,EASY]);const br=b[id]||[],ez=(e.use||{})[id];
  const ee=(x.ee||[]).filter(s=>s[0]||s[1].length),ud=(x.ud||[]).filter(s=>s[0]||s[1].length);
  if(!br[0]&&!br[1]&&!ez&&!ee.length&&!ud.length)return '';
  const doc=(secs,k)=>{const n=secs.reduce((a,s)=>a+s[0].length+s[1].join('').length,0);
    const h=secs.map(([t,ps])=>(t?`<p class="st">${esc(t)}</p>`:'')+ps.map(p=>`<p>${esc(p)}</p>`).join('')).join('');
    return n>420?`<div class="doc clamp" id="doc-${k}">${h}</div><button type="button" class="more" aria-expanded="false" aria-controls="doc-${k}" onclick="const d=document.getElementById('doc-${k}'),o=d.classList.toggle('clamp');this.setAttribute('aria-expanded',!o);this.textContent=o?'전체 보기':'접기'">전체 보기</button>`:`<div class="doc">${h}</div>`};
  const ef=ee.length?doc(ee,'ee'):(br[1]?`<div class="doc"><p>${esc(br[1])}</p></div>`:'');
  return `<section class="about-drug"><h2>이 약은</h2>
  ${ez?`<p class="easy">${esc(ez.use)}</p>${ez.tip?`<p class="tip">${esc(ez.tip)}</p>`:''}`:''}
  ${br[0]?`<p class="cls"><span>약효 분류</span> ${esc(br[0])}</p>`:''}
  ${ef?`<h3>효능·효과</h3>${ef}`:''}
  ${ud.length?`<h3>용법·용량</h3><p class="warn">실제로 먹는 양과 횟수는 처방과 약 봉투 안내를 따르세요. 아래는 허가된 일반 기준이에요.</p>${doc(ud,'ud')}`:''}
  <p class="src">식약처 의약품 허가사항(대표 제품 ${esc(x.product||'')} 첨부문서) 원문이에요. 같은 성분이라도 제품마다 조금 다를 수 있어요.</p></section>`;
}
"""
    body = f"""
{'<div class="crumb" id="crumb">' + _re.sub(r'^<div class="crumb">|</div>$', '', _crumb(crumb_t, sub)) + '</div>'}
<div class="port">
<div class="phead">{head}</div>
{main}
</div>
<script src="/assets/portal.js"></script>{chr(10) + '<script src="/assets/caution.js"></script>' if src == "check.html" else ""}
<script>{_plinks(js)}</script>
{ad_slot()}
"""
    body = _plinks(body)
    xh = '<link rel="stylesheet" href="/assets/portal.css">\n' + (f"<style>{style}</style>\n" if style else "")
    page(out, title, body, cur="find", desc=desc, extra_head=xh)

port_page("drug.html", "find/drug", "약 사전 · 부작용", "제품명이나 성분명으로 식약처 허가사항의 이상반응과 신장·간 주의를 쉬운 말로 찾아보세요.", "약 사전")
port_page("check.html", "find/check", "같이 먹어도 되나요?", "먹는 약을 여러 개 넣고 같은 성분이 겹치는지, 같이 먹으면 안 되는 약인지 확인하세요.", "같이 먹어도 되나요?")
port_page("guides.html", "find/guides", "상황별 가이드", "약을 깜빡했을 때, 먹는 시간, 남은 약 버리기 등 생활 속 복약 안내.", "상황별 가이드")
port_page("dependence.html", "find/dependence", "약물 의존·중독", "수면제·진통제 등 의존이 생길 수 있는 약과 도움받을 곳.", "약물 의존·중독")
for _g, _t in [("acetaminophen", "감기약과 진통제, 같이 먹어도 될까?"), ("timing", "식전·식후·공복은 언제일까?"),
               ("missed-dose", "약 먹는 걸 깜빡했어요"), ("disposal", "남은 약, 어디에 버리나요?"),
               ("otc", "감기·두통·속쓰림·알레르기, 일반약 고르기"),
               ("pregnancy", "임신·수유 중 약, 아이 해열제"),
               ("elderly", "어르신이 여러 약을 함께 드실 때"),
               ("food", "술, 자몽주스, 커피와 같이 먹으면 안 되는 약"),
               ("drowsy", "운전 전 졸릴 수 있는 약, 해외여행 상비약"),
               ("antibiotics", "항생제를 끝까지 먹는 이유, 약 보관법과 유통기한"),
               ("supplements", "영양제 Q&A: 오메가3, 비타민D, 유산균과 약")]:
    port_page(f"guide/{_g}.html", f"find/guides/{_g}", _t, _t, _t, sub=True)


# ---------- 안전 소식 (식약처 회수·판매중지) ----------
# 자료: drug-adr 가 매주 받는 docs/data/news.json (pipeline/news.py)
news_page = f"""
<div class="crumb"><a href="../">증상·약</a> › 안전 소식</div>
<h1>안전 소식</h1>
<p class="lead">식약처가 발표한 의약품 <b>회수·판매중지</b> 소식을 매주 모아 보여 드려요. 내가 먹는 약 이름이 보이면 약을 스스로 끊지 말고, 처방받은 병원이나 약국에 먼저 물어보세요.</p>
<div class="newsbar"><input id="nq" type="search" placeholder="약 이름이나 회사 이름으로 찾기" aria-label="소식 안에서 찾기"><span id="nmeta" class="nmeta"></span></div>
<div id="news" class="news"><p class="nmeta">소식을 불러오는 중이에요…</p></div>
<div class="box warn" style="margin-top:40px"><b>회수 소식에 내 약이 있다면</b><br>
회수는 대개 특정 <b>제조번호(로트)</b>만 해당돼요. 약 상자나 약봉투를 가지고 약국에 가면 해당 여부를 확인하고 바꿔 줘요. 먹던 약을 갑자기 끊으면 더 위험할 수 있어요.</div>
<p class="nmeta" style="margin-top:24px">출처: 식품의약품안전처 의약품 회수·판매중지 정보(공공데이터포털). 전체 목록과 안전성 서한은 <a href="https://nedrug.mfds.go.kr" target="_blank" rel="noopener">의약품안전나라</a>에서 볼 수 있어요.</p>
<script>
(function(){{
var box=document.getElementById('news'),meta=document.getElementById('nmeta'),q=document.getElementById('nq'),ALL=[];
function esc(s){{return String(s||'').replace(/[&<>"']/g,function(c){{return{{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}}[c]}})}}
function nd(seq){{return 'https://nedrug.mfds.go.kr/pbp/CCBBB01/getItemDetail?itemSeq='+encodeURIComponent(seq)}}
function draw(){{
  var t=(q.value||'').replace(/\\s/g,'').toLowerCase();
  var list=ALL.filter(function(x){{return !t||(x.product+x.company).replace(/\\s/g,'').toLowerCase().indexOf(t)>=0}});
  if(!list.length){{box.innerHTML='<p class="nmeta">'+(t?'찾는 약이 최근 1년 회수·판매중지 목록에 없어요.':'최근 소식이 없어요.')+'</p>';return}}
  var by={{}},order=[];
  list.forEach(function(x){{var m=(x.date||'').slice(0,7)||'날짜 없음';if(!by[m]){{by[m]=[];order.push(m)}}by[m].push(x)}});
  box.innerHTML=order.map(function(m){{
    var lab=m.length===7?m.slice(0,4)+'년 '+(+m.slice(5,7))+'월':m;
    return '<h2>'+lab+'</h2><ol class="nlist">'+by[m].map(function(x){{
      return '<li><div class="nd">'+esc((x.date||'').slice(5).replace('-','.'))+'</div><div><b>'+esc(x.product)+'</b>'+
        '<small>'+esc(x.company)+(x.grade?' · '+esc(x.grade):'')+'</small>'+
        (x.reason?'<p>'+esc(x.reason)+'</p>':'')+
        (x.seq?'<a href="'+nd(x.seq)+'" target="_blank" rel="noopener">식약처 제품 정보 ↗</a>':'')+'</div></li>'}}).join('')+'</ol>'}}).join('');
}}
fetch('{P}data/news.json',{{cache:'no-cache'}}).then(function(r){{if(!r.ok)throw 0;return r.json()}}).then(function(d){{
  ALL=d.items||[];meta.textContent='최근 1년 '+ALL.length+'건 · '+(d.updated||'')+' 기준';draw();
}}).catch(function(){{
  box.innerHTML='<p class="nmeta">첫 소식을 받아 오는 중이에요. 그동안은 <a href="https://nedrug.mfds.go.kr" target="_blank" rel="noopener">의약품안전나라</a>에서 회수·판매중지 정보를 확인할 수 있어요.</p>';
}});
q.addEventListener('input',draw);
}})();
</script>
{ad_slot()}
"""
page("find/news", "안전 소식", news_page, cur="find", desc="식약처가 발표한 의약품 회수·판매중지 소식을 매주 모아 쉬운 말로 보여 드려요.")

# ---------- 증상 신호등 (정적, 신경과 4가지 증상) ----------
SIG = [
 ("headache", "두통", [
   "갑자기 시작해 1분 안에 가장 심해진, 살면서 가장 심한 두통 (벼락두통)",
   "두통과 함께 한쪽 팔다리 힘 빠짐·저림, 말이 어눌함, 얼굴 한쪽 처짐, 물체가 둘로 보임",
   "두통과 함께 열이 나고 목이 뻣뻣함, 또는 정신이 흐려지거나 경련",
   "머리를 부딪친 뒤 점점 심해지는 두통, 계속 토함, 졸려서 깨우기 힘듦",
  ], [
   "50세 넘어 처음 생긴 두통, 또는 평소와 양상이 확 달라진 두통",
   "몇 주에 걸쳐 점점 심해지는 두통, 새벽에 두통으로 깨거나 아침에 토함",
   "기침·힘주기·눕기 등 자세에 따라 심해지는 두통",
   "항암치료·면역억제제를 받는 중이거나 임신·출산 직후의 새 두통",
   "진통제를 한 달에 10~15일 넘게 먹고 있음 (약물과용두통일 수 있어요)",
  ], [
   "평소와 같은 양상의 편두통·긴장형 두통이 진통제나 쉬면 나아짐",
   "잠 부족, 끼니 거름, 스트레스 뒤에 오고 하루 안에 가라앉음",
  ]),
 ("dizzy", "어지럼", [
   "어지럼과 함께 말이 어눌함, 한쪽 힘 빠짐·저림, 물체가 둘로 보임, 얼굴 처짐",
   "갑자기 걷거나 서지 못할 만큼 비틀거림, 심한 두통·목 통증이 함께 옴",
   "가슴 통증, 숨참, 심장이 매우 빠르거나 느리게 뜀, 정신을 잃음",
  ], [
   "처음 겪는 심한 빙빙 도는 어지럼이 하루 넘게 계속됨",
   "한쪽 귀가 갑자기 안 들리거나 귀울림·먹먹함이 함께 옴 (돌발성 난청은 빨리 치료할수록 좋아요)",
   "자주 반복되거나, 넘어질 뻔한 적이 있음",
   "새 약(혈압약·수면제·신경안정제 등)을 시작하거나 바꾼 뒤 생김",
  ], [
   "누웠다 일어나거나 고개를 돌릴 때 잠깐(1분 안) 빙빙 돌고 가라앉음",
   "앉았다 일어날 때 잠깐 핑 도는 느낌 (천천히 일어나기, 물 충분히 마시기)",
  ]),
 ("numb", "저림", [
   "갑자기 한쪽 얼굴·팔·다리가 저리거나 힘이 빠짐, 말이 어눌함 (뇌졸중 의심)",
   "양쪽 다리 힘이 빠르게 빠지면서 소변·대변 조절이 안 됨",
   "며칠 사이에 손발 저림이 위로 올라오며 힘이 빠지고 걷기 힘들어짐",
  ], [
   "몇 주 동안 계속되거나 점점 넓어지는 저림",
   "밤에 손이 저려 깨고 엄지~넷째 손가락이 저림 (손목터널증후군일 수 있어요)",
   "목·허리 통증이 팔다리로 뻗치며 저림",
   "당뇨가 있으면서 발끝부터 저림·화끈거림이 생김",
  ], [
   "한 자세로 오래 있다가 생기고 자세를 바꾸면 몇 분 안에 풀림",
  ]),
 ("tremor", "떨림", [
   "떨림과 함께 갑자기 의식이 흐려지거나, 경련, 한쪽 마비가 옴",
   "고열·땀·혼동과 함께 온몸이 떨리고 근육이 뻣뻣해짐 (새 약을 먹은 뒤라면 특히)",
   "술이나 수면제를 갑자기 끊은 뒤 심한 떨림·환각·혼동",
  ], [
   "가만히 있을 때 한쪽 손이 떨리고 움직임이 느려지거나 걸음이 작아짐",
   "새 약(구토약·위장약·정신과 약 등)을 시작한 뒤 생긴 떨림",
   "떨림과 함께 체중 감소, 땀, 두근거림 (갑상선 검사가 필요할 수 있어요)",
   "글씨 쓰기·숟가락질이 힘들 만큼 생활에 불편함",
  ], [
   "긴장하거나 커피를 많이 마신 뒤 잠깐 떨리고 곧 가라앉음",
   "컵을 들 때만 약간 떨리고 생활에 불편이 없음 (진료 때 말씀해 주세요)",
  ]),
]
def _sig(slug, name, red, yel, grn):
    li = lambda xs: "".join(f"<li>{e(x)}</li>" for x in xs)
    return f"""<section class="sig" id="{slug}"><h2>{name}</h2>
<div class="sg red"><h3><span class="dot"></span>빨강 · 지금 바로 119 또는 응급실</h3><ul>{li(red)}</ul></div>
<div class="sg yel"><h3><span class="dot"></span>노랑 · 며칠 안에 진료 예약</h3><ul>{li(yel)}</ul></div>
<div class="sg grn"><h3><span class="dot"></span>초록 · 지켜보고 다음 진료 때 말하기</h3><ul>{li(grn)}</ul></div></section>"""
signal_page = f"""
<p class="crumb"><a href="../">증상·약</a> › 증상 신호등</p>
<h1>증상 신호등</h1>
<p class="lead">두통·어지럼·저림·떨림이 있을 때, <br class="s">바로 응급실에 가야 하는지(빨강), 며칠 안에 진료를 봐야 하는지(노랑), <br class="s">지켜봐도 되는지(초록) 가늠해 보세요.</p>
<div class="box warn"><b>얼굴 한쪽 처짐, 한쪽 팔다리 힘 빠짐, 말이 어눌함</b> 가운데 하나라도 갑자기 생기면 기다리지 말고 <b>바로 119</b>에 전화하세요. 증상이 좋아져도 가야 해요. 뇌졸중은 몇 시간 안에 치료를 받아야 결과가 좋아요.</div>
<nav class="signav" aria-label="증상 고르기">{"".join(f'<a href="#{s[0]}">{s[1]}</a>' for s in SIG)}</nav>
{"".join(_sig(*s) for s in SIG)}
<div class="box src">이 표는 일반적인 기준이며 진단이 아니에요. 헷갈리면 한 단계 위로 보세요. 상담은 119(응급), 보건복지상담센터 129에서도 받을 수 있어요. · 감수: {e(REVIEWER)} · 감수일: {GUIDE_REVIEWED}</div>
<style>
.signav{{display:flex;flex-wrap:wrap;gap:8px;margin:24px 0 8px}}.signav a{{min-height:48px;display:inline-flex;align-items:center;padding:0 20px;border:1px solid var(--ink);text-decoration:none;font-size:1.05rem}}.signav a:hover{{background:var(--accent-soft)}}
.sig{{border-top:1px solid var(--ink);margin-top:40px;padding-top:8px;scroll-margin-top:90px}}
.sg{{border-left:6px solid;padding:14px 20px;margin:14px 0;background:#fff}}.sg h3{{margin:0 0 8px;font-size:1.1rem;display:flex;align-items:center;gap:10px}}.sg ul{{margin:0;padding-left:1.2em}}.sg li{{margin:6px 0}}
.sg .dot{{width:16px;height:16px;border-radius:50%;flex:none}}
.sg.red{{border-color:#c0392b;background:#fdf0ee}}.sg.red .dot{{background:#c0392b}}
.sg.yel{{border-color:#d4a017;background:#fdf8e8}}.sg.yel .dot{{background:#d4a017}}
.sg.grn{{border-color:#4d7a52;background:#f2f7f1}}.sg.grn .dot{{background:#4d7a52}}
</style>
{ad_slot()}
"""
page("find/signal", "증상 신호등", signal_page, cur="find", desc="두통·어지럼·저림·떨림이 있을 때 바로 119인지(빨강), 며칠 안에 진료인지(노랑), 지켜봐도 되는지(초록) 신경과 전문의가 정리한 신호등.")


# ---------- 알약 모양 · 바코드 ----------
pill_page = f"""
<div class="crumb"><a href="../">증상·약</a> › 알약 모양 · 바코드</div>
<h1>알약 모양 · 바코드로 찾기</h1>
<p class="lead">이름을 모르는 알약은 <b>새긴 글자·모양·색</b>으로, 약 상자는 <b>바코드</b>로 찾아요. 사진으로 알약을 알아맞히는 기능이 아니라, 식약처 낱알식별 자료에서 고르는 방식이에요.</p>
<div id="pillapp" data-base="{P}data/" data-vendor="{P}vendor/barcode/">
<h2>알약에 새긴 글자·모양·색</h2>
<input id="pq" class="pq" type="search" placeholder="알약에 새긴 글자 (앞·뒤 아무거나, 예: YH)" autocomplete="off" aria-label="알약에 새긴 글자">
<div class="pillopt" id="pShape"></div><div class="pillopt" id="pColor"></div><div class="pillopt" id="pForm"></div>
<p class="nmeta" id="pmsg" aria-live="polite"></p>
<div id="pres" class="pres"></div>
<h2>약 상자 바코드</h2>
<p>약 상자 옆면의 바코드(880으로 시작)나 네모난 2차원 바코드를 비추면 어떤 약인지 알려 드려요. 카메라 화면은 이 기기 안에서만 쓰고 어디에도 보내지 않아요.</p>
<p class="actions"><button class="btn" type="button" id="bcam">카메라로 비추기</button> <button class="btn ghost" type="button" id="bpick">사진으로 고르기</button></p>
<input type="file" id="bfile" accept="image/*" hidden>
<div id="bview" class="bview" hidden><video id="bvid" playsinline muted autoplay></video><span class="aim"></span><button class="btn ghost" type="button" id="bstop">카메라 끄기</button></div>
<p class="nmeta" id="bmsg" aria-live="polite"></p>
<ol id="bres" class="nlist bres"></ol>
</div>
<p class="nmeta" style="margin-top:32px">자료: 식품의약품안전처 의약품 낱알식별 정보 · 의약품 표준코드 (매월 갱신). 알약 사진은 식약처 의약품안전나라에서 불러와요. 확실하지 않으면 약국에 가져가 확인하세요.</p>
<script src="../../assets/pill.js"></script>
{ad_slot()}
"""
page("find/pill", "알약 모양 · 바코드", pill_page, cur="find", desc="이름 모르는 알약은 새긴 글자·모양·색으로, 약 상자는 바코드로 찾아보세요. 식약처 낱알식별 자료 기준.")

# ---------- 설명 카드 목록 ----------
cards = f"""
<div class="crumb"><a href="../find/">증상·약</a> › 설명 카드</div>
<h1>진료실 설명 카드</h1>
<p class="lead">진료실에서 의사가 자주 하는 설명을 큰 글씨로 정리했습니다. 의사에게 들은 카드 이름(예: “두통약 카드”)을 찾아보세요.</p>
{search_box("../")}
<p class="chips"><span>분야로 바로 가기</span>{"".join(f'<a href="#c{i}">{cat} {CAT_COUNT[cat]}</a>' for i, cat in enumerate(CATS))}</p>
{cards_list("../")}
<div class="box src">카드 내용은 첨부문서와 진료지침을 확인하고 {e(REVIEWER)}가 감수한 뒤 올립니다.</div>
{ad_slot()}
"""
page("cards", "설명 카드", cards, cur="find", cards_js=True)

# ---------- 카드 한 장씩 ----------
# 관련 유튜브 쇼츠(진료기록X): tools/shorts.json. 표지는 assets/shorts/ 에 두어, 누르기 전에는 유튜브에 접속하지 않는다.
SHORTS = json.load(open(os.path.join(ROOT, "tools", "shorts.json"), encoding="utf-8"))
_slugs = {c["slug"] for c in CARDS}
for _s in SHORTS:
    assert set(_s["cards"]) <= _slugs, f"shorts.json 에 없는 카드: {set(_s['cards']) - _slugs}"


def shorts_box(slug):
    return "".join(f"""<a class="short" href="https://www.youtube.com/shorts/{e(s['id'])}" target="_blank" rel="noopener">
<img src="../../assets/shorts/{e(s['img'])}" alt="" width="360" height="640" loading="lazy">
<span><small>관련 영상 · 유튜브 쇼츠 「진료기록X」</small><b>{e(s['title'])}</b><span>{e(s['text'])}</span><em>▶ 유튜브에서 보기</em></span>
</a>
""" for s in SHORTS if slug in s["cards"])


for c in CARDS:
    bp = os.path.join(ROOT, "cards", c["slug"], "body.html")
    reviewed = os.path.exists(bp)
    if reviewed:
        body_html = open(bp, encoding="utf-8").read()
        date = c.get("reviewed", "")
    else:
        body_html = (f'<div class="slot">이 카드는 감수 중입니다. 곧 이 자리에 쉬운 말 설명이 들어옵니다.<br>'
                     f'<b>요지:</b> {e(c["gist"])}</div>')
        date = "감수 중"
    # 카드 본문의 빨간 상자가 이미 119를 말하면 맨 아래에서 되풀이하지 않음
    urgent = "".join(re.findall(r'<p class="urgent">.*?</p>', body_html, re.S))
    sos = "" if "119" in urgent else " 얼굴·팔다리에 힘이 빠지거나 말이 어눌해지면 바로 <b>119</b>."
    links = "".join(f'<li><a href="{e(u)}" target="_blank" rel="noopener">{e(t)}</a></li>' for t, u in c.get("refs", []))
    refs = f'<div class="refs" id="refs"><b>근거 원문 보기</b><ul>{links}</ul></div>' if links else ""
    body = f"""
<div class="crumb"><a href="../../find/">증상·약</a> › <a href="../">설명 카드</a> › {e(c['short'])}</div>
<article id="card">
<h1>{e(c['title'])}</h1>
<div class="box src">감수: <a href="../../about/">{e(REVIEWER)}</a> &nbsp;|&nbsp; 감수일: {e(date)}{refs and " &nbsp;|&nbsp; <a href=" + chr(34) + "#refs" + chr(34) + ">근거 원문</a>"}</div>
<p><button class="read" type="button" data-read="#card">🔊 읽어주기</button></p>
{body_html}
<p class="src-note">약은 스스로 끊거나 양을 바꾸지 마세요. 궁금한 점은 처방한 의사나 약사에게 먼저 물어보세요.{sos}</p>
</article>
{shorts_box(c["slug"])}{refs}
<p><a class="btn ghost" href="../">다른 카드 보기</a> <a class="btn ghost" href="../../about/#report">내용이 틀렸어요</a></p>
<div class="box more"><b>더 읽을거리</b> — 같은 의사가 쓰는 <a href="{BLOG}" target="_blank" rel="noopener">네이버 블로그 「신경과 전문의의 건강노트」</a>와 <a href="{INSTA}" target="_blank" rel="noopener">인스타그램 @neuro.md.kr</a>에서 증상과 약 이야기를 더 볼 수 있어요.</div>
{ad_slot()}
"""
    page(f"cards/{c['slug']}", f"{c['short']} 카드", body, cur="find", desc=f"{c['title']} — {c['gist']}. 신경과 전문의 감수 설명 카드.",
         extra_head=f'<link rel="stylesheet" href="../../assets/card.css?v={asset_v("card.css")}">\n' if "assets/cards/" in body_html or 'class="tl"' in body_html or 'class="tb"' in body_html else "")

# ---------- 내 약 ----------
my = f"""
<h1>내 약</h1>
<p class="lead">지금 먹는 약을 알아보고, 내 약과 부모님 약을 한곳에서 챙기세요. 로그인 없이 쓸 수 있어요.</p>
<h2>약 알아보기</h2>
<div class="grid">
{item("../find/check/", "같이 먹어도 되나요?", "먹는 약 여러 개를 넣고 병용금기·겹치는 약 확인")}
{item("../find/drug/", "약 사전 · 부작용", "약 이름을 넣으면 식약처 허가사항의 부작용을 쉬운 말로")}
{item("../find/pill/", "알약 모양 · 바코드", "모르는 알약을 모양으로, 약 상자는 바코드로 찾기")}
{item("read/", "약봉투 읽어주기", "약봉투를 찍으면 무슨 약인지 쉬운 말로 풀고 소리로 읽어 드려요", tag("새로", "new"))}
</div>
<h2>약 챙기기</h2>
<div class="grid">
{item("wallet/", "가족 약 지갑", "부모님 약을 사람별로 적어 두고 가족에게 링크로 보내기. 새 약을 넣으면 겹치는 약 바로 확인", tag("새로", "new"))}
{item(P + "m/", "내약노트 · 복약 알림과 달력", "먹는 약을 적어 두고, 먹을 시간에 알림 받기", ext=True)}
{item("visit/", "다음 진료 질문 노트", "증상과 궁금한 점을 적어 두었다가 진료실에서 한 화면으로 보여 주기", tag("새로", "new"))}
{item("today/", "오늘의 한 가지", "매일 1분, 약 이야기·퀴즈 한 개", tag("새로", "new"))}
</div>
<div class="box">처음이라면 <a href="../cards/caregiver/">부모님 약 챙기기 카드</a>와 <a href="../cards/before-visit/">진료 전 메모 카드</a>를 먼저 보세요.</div>
{ad_slot()}
"""
page("my", "내 약", my, cur="my")

# ---------- 다음 진료 질문 노트 (assets/visit.js, 이 기기에만 저장) ----------
visit = f"""
<p class="crumb"><a href="../">내 약</a> › 다음 진료 질문 노트</p>
<header class="mag-head">
<p class="kicker"><span class="en">Visit Notes</span><span class="ko">다음 진료 질문 노트</span></p>
<h1>다음 진료 질문 노트</h1>
<p class="lead">진료실에 들어가면 하려던 말이 잘 생각나지 않아요. 증상과 궁금한 점을 그때그때 적어 두었다가, 진료실에서 큰 글씨 한 화면으로 보여 주세요.</p>
<p class="meta">로그인 없음 · 이 기기에만 저장 · 운영자도 볼 수 없어요</p>
</header>
<div id="visit" class="visit"><noscript><div class="box warn">질문 노트는 자바스크립트가 켜져 있어야 쓸 수 있어요.</div></noscript></div>
<div class="box">무엇을 적을지 막막하면 <a href="../../cards/before-visit/">진료 전 메모 카드</a>를 먼저 보세요. 갑자기 심해진 증상은 적어 두지 말고 바로 병원이나 119에 연락하세요.</div>
{ad_slot()}
"""
page("my/visit", "다음 진료 질문 노트", visit, cur="my",
     desc="증상과 궁금한 점을 적어 두었다가 진료실에서 큰 글씨 한 화면으로 보여 주는 질문 노트. 로그인 없이 기기에만 저장.",
     extra_head='<link rel="stylesheet" href="../../assets/wallet.css">\n<script src="../../assets/visit.js" defer></script>\n')

# ---------- 오늘의 한 가지 (assets/today.js, drug-adr data/daily.json) ----------
today_pg = f"""
<p class="crumb"><a href="../">내 약</a> › 오늘의 한 가지</p>
<header class="mag-head">
<p class="kicker"><span class="en">Daily One</span><span class="ko">오늘의 한 가지</span></p>
<h1>오늘의 한 가지</h1>
<p class="lead">매일 1분, 자주 먹는 약의 이야기나 퀴즈 한 개. 하루는 이야기, 다음 날은 퀴즈가 나와요.</p>
</header>
<div id="today" class="today-one" data-base="{P}data/" data-portal="/find/drug/"><noscript><div class="box warn">자바스크립트가 켜져 있어야 볼 수 있어요.</div></noscript></div>
<div class="box src">약의 개발 배경은 널리 알려진 사실을, 퀴즈는 <b>식약처 의약품 허가정보 첨부문서</b>를 바탕으로 했어요.<br>감수: {e(REVIEWER)}</div>
{ad_slot()}
"""
page("my/today", "오늘의 한 가지", today_pg, cur="my",
     desc="매일 1분, 자주 먹는 약의 이야기와 식약처 첨부문서로 만든 퀴즈 한 개.",
     extra_head='<link rel="stylesheet" href="../../assets/wallet.css">\n<script src="../../assets/today.js" defer></script>\n')

# ---------- 가족 약 지갑 (assets/wallet.js, 이 기기 localStorage에만 저장) ----------
wallet = f"""
<p class="crumb"><a href="../">내 약</a> › 가족 약 지갑</p>
<header class="mag-head">
<p class="kicker"><span class="en">Family Wallet</span><span class="ko">가족 약 지갑</span></p>
<h1>가족 약 지갑</h1>
<p class="lead">부모님 약과 내 약을 사람별로 적어 두세요. <br class="s">새 약을 넣으면 겹치는 약을 바로 확인하고, <br class="s">진료실에서는 큰 글씨로 보여 주고, 가족에게는 링크로 보낼 수 있어요.</p>
<p class="meta">로그인 없음 · 이 기기에만 저장 · 운영자도 볼 수 없어요</p>
</header>
<div id="wallet" class="wallet" data-base="{P}data/" data-portal="/find/drug/">
<noscript><div class="box warn">가족 약 지갑은 자바스크립트가 켜져 있어야 쓸 수 있어요.</div></noscript>
</div>
<div class="box src">약 이름·성분은 <b>식품의약품안전처 의약품 허가정보</b>, 겹치는 약 확인은 <b>식약처 의약품안전사용서비스(DUR) 병용금기·효능군 중복</b> 자료로 합니다 (매월 자동 갱신).<br>자료에 없는 약은 확인되지 않으며, 목록에 없다고 함께 먹어도 된다는 뜻은 아니에요.<br>약은 의사·약사와 상의 없이 끊거나 바꾸지 마세요.<br>감수: {e(REVIEWER)}</div>
{ad_slot()}
"""
page("my/wallet", "가족 약 지갑", wallet, cur="my",
     desc="부모님 약과 내 약을 사람별로 적어 두고, 겹치는 약을 식약처 DUR 자료로 확인하고, 가족에게 링크로 보내는 가족 약 지갑. 로그인 없이 기기에만 저장.",
     extra_head='<link rel="stylesheet" href="../../assets/wallet.css">\n<script src="../../assets/caution.js" defer></script>\n<script src="../../assets/wallet.js" defer></script>\n')


# ---------- 약봉투 읽어주기 (assets/read.js, 사진은 기기 안에서만 읽음) ----------
bag = f"""
<p class="crumb"><a href="../">내 약</a> › 약봉투 읽어주기</p>
<header class="mag-head">
<p class="kicker"><span class="en">Read My Bag</span><span class="ko">약봉투 읽어주기</span></p>
<h1>약봉투 읽어주기</h1>
<p class="lead">약봉투나 약 상자를 찍으면 어떤 약인지 쉬운 말로 풀어 드리고, 소리로 읽어 드려요. 찾은 약은 가족 약 지갑에 바로 넣을 수 있어요.</p>
<p class="meta">사진은 이 기기 안에서만 읽어요 · 저장하지도 보내지도 않아요</p>
</header>
<div id="bag" class="bag" data-base="{P}data/" data-ocr="{P}vendor/ocr/" data-portal="/find/drug/" data-easy="../../assets/easy.json">
<noscript><div class="box warn">약봉투 읽어주기는 자바스크립트가 켜져 있어야 쓸 수 있어요.</div></noscript>
</div>
<div class="box warn">사진 속 글자를 기계가 읽기 때문에 <b>이름이 틀리거나 빠질 수 있어요.</b><br>꼭 약봉투와 맞춰 보세요.<br>먹는 시간과 양은 약봉투에 적힌 대로 드시고, 약은 스스로 끊거나 바꾸지 마세요.</div>
<div class="box src">약 이름·성분·분류는 <b>식품의약품안전처 의약품 허가정보</b>, 생길 수 있는 증상은 <b>식약처 허가사항의 이상반응</b>에서 가져와 매월 자동으로 갱신합니다.<br>‘무엇에 쓰는 약’과 증상의 쉬운 말은 신경과 전문의가 감수했어요.<br>자세한 내용은 ‘부작용 자세히’에서 허가사항 원문으로 확인할 수 있어요.<br>글자 읽기에는 공개 프로그램 Tesseract(Apache 2.0)를 씁니다.<br>감수: {e(REVIEWER)} (진행 중)</div>
{ad_slot()}
"""
page("my/read", "약봉투 읽어주기", bag, cur="my",
     desc="약봉투·약 상자 사진을 찍으면 어떤 약인지 쉬운 말로 풀고 소리로 읽어 주는 램플릿 약봉투 읽어주기. 사진은 기기 안에서만 읽고 보내지 않아요.",
     extra_head='<link rel="stylesheet" href="../../assets/wallet.css">\n<link rel="stylesheet" href="../../assets/read.css">\n<script src="../../assets/read.js" defer></script>\n')


# ---------- 지원제도 = 환자·가족 자료실 ----------
def res(id_, no, en, title, lead, body, links):
    ls = "".join(f'<li><a href="{u}" target="_blank" rel="noopener">{t} ↗</a></li>' for t, u in links)
    return f"""<article class="res" id="{id_}">
<p class="kicker"><span class="no">No. {no:02d}</span><span class="en">{en}</span></p>
<h2>{title}</h2>
<p class="lead">{lead}</p>
<div class="prose">{body}</div>
<ul class="reslinks">{ls}</ul>
</article>"""


share = f"""
<header class="mag-head">
<p class="kicker"><span class="en">Resources</span><span class="ko">지원제도 · 자료실</span></p>
<h1>진료실 밖에서 꼭 필요한 자료</h1>
<p class="lead">진단을 받은 뒤 환자와 가족이 실제로 알아보게 되는 제도를 쉬운 말로 정리했어요. 금액과 기준은 자주 바뀌니, 신청 전에 아래 기관에서 꼭 다시 확인하세요.</p>
<p class="meta">2026년 12월 20일 기준 · 감수: {e(REVIEWER)} · 감수일: {GUIDE_REVIEWED}</p>
</header>

<nav class="toc" aria-label="자료 차례"><ol>
<li><a href="#ltc"><span class="no">01</span><b>노인장기요양보험</b></a></li>
<li><a href="#dementia"><span class="no">02</span><b>치매 진단 뒤 지원</b></a></li>
<li><a href="#rare"><span class="no">03</span><b>희귀·중증난치질환 산정특례</b></a></li>
<li><a href="#cap"><span class="no">04</span><b>본인부담상한제</b></a></li>
<li><a href="#more"><span class="no">05</span><b>그 밖에 알아 둘 곳</b></a></li>
</ol></nav>

{res("ltc", 1, "Long-term Care", "노인장기요양보험",
 "혼자 생활하기 어려워진 부모님께 방문요양, 주야간보호, 요양원 같은 돌봄을 보험으로 받게 해 주는 제도예요.",
 """<p class="first"><b>누가</b> 65세 이상이거나, 65세가 안 되어도 치매·뇌혈관질환(뇌졸중)·파킨슨병 같은 노인성 질병이 있는 분이 신청할 수 있어요.</p>
<p><b>어떻게</b> 국민건강보험공단 지사(장기요양 운영센터)를 찾아가거나 우편·팩스로 <b>장기요양인정신청서</b>를 냅니다.</p>
<p>65세 이상은 공단 누리집에서도 신청할 수 있어요. 가족이 대신 신청할 수 있습니다.</p>
<p><b>그다음</b> 공단 직원이 집으로 와서 몸과 생활 상태를 살펴보고, <b>의사소견서</b>를 더해 등급을 정합니다. 등급은 1~5등급과 인지지원등급이 있어요.</p>
<p><b>진료실 팁</b> 의사소견서를 받으러 올 때는 공단에서 받은 안내문을 꼭 가져오세요.</p>""",
 [("노인장기요양보험 누리집", "https://www.longtermcare.or.kr"), ("국민건강보험공단 · 장기요양인정 신청 절차", "https://www.nhis.or.kr/static/html/wbda/c/wbdac02.html")])}

{res("dementia", 2, "Dementia", "치매 진단 뒤 받을 수 있는 지원",
 "치매 진단을 받았다면 가까운 보건소의 치매안심센터부터 등록하세요. 여러 지원이 여기서 시작돼요.",
 """<p class="first"><b>치매안심센터</b> 시·군·구 보건소마다 있어요. 상담, 검사, 인지 프로그램, 가족 모임, 실종 예방(배회 인식표) 등을 안내받을 수 있어요.</p>
<p><b>치매치료관리비</b> 치매안심센터에 등록하고 소득 기준(보통 기준 중위소득 140% 이하, 지역마다 다름)을 충족하면 치매약값과 그날 진료비의 본인부담금을 <b>월 3만 원, 1년 36만 원까지</b> 지원받을 수 있어요.</p>
<p>처방전이나 약국 영수증, 통장 사본을 챙겨 보건소에 신청합니다.</p>
<p><b>장기요양</b> 치매가 있으면 65세 전이라도 장기요양을 신청할 수 있어요(위 01).</p>
<p><b>상담 전화</b> 치매상담콜센터 1899-9988 (24시간)</p>""",
 [("중앙치매센터", "https://www.nid.or.kr"), ("찾기 쉬운 생활법령 · 치매치료관리비", "https://www.easylaw.go.kr/CSA/template/hwp/csm/854/2-1-1-15/parsed/content.view.html")])}

{res("rare", 3, "Rare & Intractable", "희귀·중증난치질환 산정특례",
 "파킨슨병처럼 오래 치료해야 하는 병으로 등록되면 건강보험 진료비의 본인부담이 크게 줄어요.",
 """<p class="first"><b>무엇</b> 정해진 희귀·중증난치질환으로 진단받고 등록하면, 그 병으로 받는 건강보험 진료의 본인부담률이 낮아집니다.</p>
<p>2026년 12월 1일 진료분부터 10%에서 <b>7%</b>로 낮아졌고, 정부는 2028년 상반기까지 5%로 낮출 계획이에요.</p>
<p>비급여와 입원 식대는 해당되지 않아요.</p>
<p><b>신경과에서 흔한 예</b> 파킨슨병, 근위축성 측삭경화증(루게릭병), 다발경화증, 중증근무력증 등 — 질환마다 진단 기준을 충족해야 해요.</p>
<p><b>어떻게</b> 진단한 병원에서 <b>산정특례 등록 신청서</b>를 작성해 공단에 내요. 대개 병원 원무과가 도와줍니다. 등록은 정해진 기간마다 다시 해야 해요.</p>
<p><b>뇌졸중</b> 뇌졸중으로 입원해 치료받을 때도 일정 기간 본인부담을 줄여 주는 산정특례가 있으니 원무과에 물어보세요.</p>""",
 [("국민건강보험공단", "https://www.nhis.or.kr"), ("대한민국 정책브리핑 · 본인부담률 7% 인하", "https://www.korea.kr/news/policyNewsView.do?newsId=148974989"), ("질병관리청 희귀질환 헬프라인", "https://helpline.kdca.go.kr")])}

{res("cap", 4, "Out-of-pocket Cap", "본인부담상한제",
 "한 해 동안 낸 건강보험 진료비 본인부담금이 소득에 따라 정해진 상한을 넘으면, 넘은 만큼을 공단이 돌려줘요.",
 """<p class="first"><b>어떻게</b> 대상이 되면 공단이 안내문을 보내요. 따로 계산할 필요는 없고, 안내를 받으면 신청해 돌려받습니다.</p>
<p>비급여, 선별급여, 상급병실료 등은 빠져요.</p>
<p><b>주의</b> 공단을 사칭한 환급 문자가 많아요. 문자 속 링크는 누르지 말고 공단 대표번호 1577-1000으로 직접 확인하세요.</p>""",
 [("국민건강보험공단", "https://www.nhis.or.kr")])}

{res("more", 5, "Elsewhere", "그 밖에 알아 둘 곳",
 "우리 가족이 받을 수 있는 복지를 한 번에 찾거나, 약 부작용을 알리는 곳이에요.",
 """<p class="first"><b>복지로</b> 나이, 소득, 장애, 질환을 넣으면 받을 수 있는 복지 서비스를 찾아 줘요. 장애인 등록(뇌병변 등)도 주민센터와 복지로에서 안내합니다.</p>
<p><b>의약품 부작용 신고·피해구제</b> 약을 먹고 생긴 부작용을 알리거나, 정상적으로 쓴 약 때문에 생긴 심한 피해를 보상받는 제도를 한국의약품안전관리원에서 안내해요.</p>""",
 [("복지로", "https://www.bokjiro.go.kr"), ("한국의약품안전관리원", "https://www.drugsafe.or.kr"), ("보건복지상담센터 129", "https://www.129.go.kr")])}

<div class="box src">이 자료는 일반적인 안내예요. 실제 대상 여부와 금액은 기관의 판단을 따릅니다. 틀린 곳이나 더 필요한 자료가 있으면 <a href="../about/#report">알려 주세요</a>.</div>
{ad_slot()}
"""
page("share", "지원제도 · 자료실", share, cur="share", desc="장기요양보험, 치매 지원, 산정특례 등 진단 뒤 환자와 가족에게 필요한 제도를 쉬운 말로 정리한 자료실.")


# ---------- 의료진 ----------
_FEEDS = json.load(open(os.path.join(ROOT, "tools", "pronews_feeds.json"), encoding="utf-8"))
PRONEWS = "https://raw.githubusercontent.com/Jeremiah-84/lamplit/news-data/news.json"  # .github/workflows/pronews.yml 이 3시간마다 갱신
PRO_API = "https://lamplit-pro.kyoungwookim84.workers.dev"  # worker/ 배포 주소
pro = f"""
<div class="pro-area" style="padding-top:12px">
<h1>의료진 영역</h1>
<p class="lead">의료계와 AI, 증시, 그날의 주요 뉴스를 한눈에 보고, 진료 중 쓰는 도구를 엽니다.</p>
</div>
<section class="pnhome">
<div class="pnhead"><h2>오늘의 소식</h2><span id="pnmeta" class="nmeta"></span><a href="news/">모두 보기</a></div>
<div id="pronews" data-mode="home" data-src="{PRONEWS}"><p class="nmeta">소식을 불러오는 중이에요…</p></div>
</section>
<script src="../assets/pronews.js" defer></script>
<div id="proapp" class="prohome" data-view="home" data-api="{e(PRO_API)}" data-base="../"><p class="small"><a href="login/">의료진 로그인 · 가입 신청</a></p></div>
<script src="../assets/pro.js" defer></script>
<h2>AI 배우기</h2>
<div class="grid">
{item("../ai/pro/", "의료진의 AI 첫걸음", "환자 정보 입력 기준, 질문 쓰는 틀, 논문 읽기, 환자 안내문까지 여섯 장. 로그인 없이 봅니다.")}
</div>
<div id="prolocked" hidden>
<h2>진료 도구</h2>
<div class="grid">
{item("mediscan/", "메디스캔 프로 (웹 버전)", "설치 없이 바로: 약 부작용·신기능·간기능·상호작용 확인")}
{item(CHROME, "메디스캔 프로 (크롬)", "처방 화면 옆 사이드패널에서 약 부작용·상호작용 확인", ext=True)}
{item(EDGE, "메디스캔 프로 (엣지)", "같은 확장프로그램, Microsoft Edge용", ext=True)}
{item("criteria/", "급여체크", "검사·약제 급여기준 원문 검색")}
</div>
</div>
"""
page("pro", "의료진", pro, cur="pro", extra_head='<link rel="stylesheet" href="../assets/pro.css">\n')

# 의료진 소식 (로그인 없이 공개). 제목을 누르면 언론사 제공 요약, 그 아래 원문 링크.
pronews = f"""
<div class="pro-area" style="padding-top:12px">
<p class="small"><a href="../">← 의료진 영역</a></p>
<h1>의료진 소식</h1>
<p class="lead">의료계, AI, 증시와 정치·경제·국제·스포츠 소식 가운데 화제가 된 것만 3시간마다 고릅니다. 제목을 누르면 요약이 먼저 펼쳐지고, 원문은 그 아래 링크로 볼 수 있어요.</p>
</div>
<div class="pillopt" role="group" aria-label="분야">
<button type="button" class="pchip" data-sec="med" aria-pressed="true">의료계</button>
<button type="button" class="pchip" data-sec="ai" aria-pressed="false">AI</button>
<button type="button" class="pchip" data-sec="stock" aria-pressed="false">증시</button>
<button type="button" class="pchip" data-sec="pol" aria-pressed="false">정치</button>
<button type="button" class="pchip" data-sec="eco" aria-pressed="false">경제</button>
<button type="button" class="pchip" data-sec="world" aria-pressed="false">국제</button>
<button type="button" class="pchip" data-sec="sports" aria-pressed="false">스포츠</button>
</div>
<p class="nmeta">여러 언론사가 함께 다룬 소식과 언론사별 인기기사를 먼저 보여 줍니다. <span id="pnmeta"></span></p>
<p id="pnstock" class="nmeta" hidden>언론사 기사를 모은 것이며, 투자 권유가 아닙니다.</p>
<div id="pronews" data-mode="full" data-src="{PRONEWS}"><p class="nmeta">소식을 불러오는 중이에요…</p></div>
<p class="nmeta" style="margin-top:24px">요약은 언론사가 제공한 기사 앞부분이나 부제를 그대로 옮긴 것입니다. 기사의 저작권과 책임은 각 언론사·기관에 있습니다.<br>출처: {", ".join(dict.fromkeys(f["name"] for f in _FEEDS))}</p>
<script src="../../assets/pronews.js" defer></script>
{ad_slot()}
"""
page("pro/news", "의료진 소식", pronews, cur="pro", desc="의료계와 AI, 증시, 정치, 경제, 국제, 스포츠 소식을 요약으로 먼저 보고 원문으로 연결합니다.",
     extra_head='<link rel="stylesheet" href="../../assets/pro.css">\n')

# 예전 라운지·삭감 사례 주소 (2026-12-22 없앰) → 소식으로
for _k in ("lounge", "cut"):
    os.makedirs(os.path.join(ROOT, "pro", _k), exist_ok=True)
    with open(os.path.join(ROOT, "pro", _k, "index.html"), "w", encoding="utf-8") as _f:
        _f.write('<!DOCTYPE html>\n<html lang="ko"><head><meta charset="utf-8"><title>의료진 소식 | 램플릿</title>'
                 '<meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=../news/">'
                 '</head><body><p><a href="../news/">의료진 소식으로 옮겼습니다</a></p></body></html>\n')

# 로그인이 필요한 페이지 (서버: worker/)
_PRO_HEAD = '<meta name="robots" content="noindex,nofollow">\n<link rel="stylesheet" href="../../assets/pro.css">\n'
for _k, _t, _lead in [
    ("login", "의료진 로그인", "급여체크 등 진료 도구는 면허 확인을 거친 의사만 쓸 수 있어요. 소식은 로그인 없이 볼 수 있어요."),
    ("admin", "가입 승인", "가입 신청을 확인하고 승인하거나 반려합니다."),
    ("account", "내 정보", "비밀번호를 바꾸거나 탈퇴할 수 있어요."),
]:
    page("pro/" + _k, _t, f"""
<div class="pro-area" style="padding-top:12px">
<p class="small"><a href="../">← 의료진 영역</a></p>
<h1>{_t}</h1>
<p class="lead">{_lead}</p>
</div>
<div id="proapp" data-view="{_k}" data-api="{e(PRO_API)}" data-base="../../"><noscript>자바스크립트를 켜야 쓸 수 있어요.</noscript></div>
<script src="../../assets/pro.js" defer></script>
""", cur="pro", extra_head=_PRO_HEAD)

# ---------- 개인정보처리방침 (lamplit.kr 전용) ----------
privacy = f"""
<header class="mag-head">
<p class="kicker"><span class="en">Privacy</span><span class="ko">개인정보처리방침</span></p>
<h1>램플릿은 개인정보를 거의 모으지 않습니다</h1>
<p class="lead">일반 이용자에게는 회원 가입과 로그인이 없고, 램플릿은 쿠키를 쓰지 않습니다. 광고 칸에서는 쿠팡이 쿠키를 쓸 수 있습니다(<a href="#ads">6번</a>). 몇 명이 어느 페이지를 봤는지만 쿠키 없이 셉니다(<a href="#stats">11번</a>). 의사만 쓰는 <a href="#pro">의료진 공간</a>에 가입할 때만 확인에 필요한 정보를 받습니다. 이 페이지는 lamplit.kr에만 적용됩니다.</p>
<p class="meta">시행일 2026년 12월 22일 (메디스캔 프로 사용 통계 항목 추가, 광고 쿠키 설명 보완) · 운영 노트랩(NoteLab) · 개인정보 보호책임자 {e(REVIEWER)} · 연락 <a href="mailto:neuro.md.kr@gmail.com">neuro.md.kr@gmail.com</a></p>
</header>
<div class="prose" style="max-width:860px">
<h2>1. 모으는 개인정보</h2>
<p>일반 이용자에게서는 없습니다(의료진 공간 가입자는 <a href="#pro">9번</a>을 보세요).</p>
<p>운영자는 이름, 연락처, 나이, 병명, 먹는 약처럼 나를 알아볼 수 있는 정보를 받거나 서버에 저장하지 않습니다.</p>
<p>쿠키를 쓰지 않고, 사람을 따라다니는 통계 도구(구글 애널리틱스 등)도 넣지 않았습니다. 방문 수만 <a href="#stats">11번</a>처럼 셉니다.</p>
<p>다만 의료진용 <b>메디스캔 프로</b> 화면은 동의한 분에게서만 사용 통계를 받습니다(<a href="#mediscan">12번</a>).</p>
<h2>2. 이 기기 안에만 남는 것</h2>
<p>편하게 쓰도록 아래 내용을 <b>여러분의 브라우저 안</b>(로컬 저장소)에만 적어 둡니다. 운영자 서버로 보내지 않으며, 운영자는 볼 수 없습니다.</p>
<ul class="steps">
<li><b>글씨 크기</b> — 오른쪽 위 가가 버튼으로 고른 크기</li>
<li><b>첫 화면 그림의 멈춤·재생</b> — 버튼으로 고른 상태</li>
<li><b>가족 약 지갑에 적은 내용</b> — 사람 이름(예: 어머니), 약 이름·성분, 먹는 때, 메모. 약 이름 자료와 겹치는 약 확인 자료는 GitHub Pages에서 받아 와 <b>기기 안에서</b> 비교하며, 적은 내용을 밖으로 보내지 않습니다.</li>
<li><b>AI 배우기의 ‘해 봤어요’ 표시</b> — 어느 장까지 했는지</li>
</ul>
<p>브라우저 설정에서 이 사이트의 데이터(사이트 데이터, 쿠키 및 사이트 데이터)를 지우면 함께 지워집니다.</p>
<p><b>약봉투 읽어주기의 사진</b>은 기기 안에서 글자로만 읽고 저장하지 않으며, 램플릿을 포함해 어디로도 보내지 않습니다.</p>
<p>글자 읽기 프로그램과 한글 글자 자료는 GitHub Pages에서 받아 와 기기에서 실행됩니다.</p>
<h2>3. 페이지를 여는 과정에서 다른 회사로 가는 정보</h2>
<p>인터넷 페이지를 열면 기기의 IP 주소와 브라우저 종류가 그 파일을 보내 주는 곳에 자동으로 전달됩니다.</p>
<p>램플릿은 아래 서비스를 쓰며, 그 기록은 각 회사의 방침에 따라 처리됩니다. 운영자는 이 기록을 받지 않습니다.</p>
<ul class="steps">
<li><b>GitHub</b> — 사이트 파일과 약 자료(jeremiah-84.github.io), 의료진 소식 목록(raw.githubusercontent.com)을 보내 주는 곳</li>
<li><b>Google Fonts</b> — 제목 글꼴</li>
<li><b>위키백과</b> — 약 이야기에서 약을 눌러 관련 그림·영상 목록을 볼 때</li>
</ul>
<h2>4. 가족에게 보내기와 백업 파일</h2>
<p>가족 약 지갑의 ‘가족에게 보내기’는 약 목록을 링크 주소의 <b>#</b> 뒷부분에 담습니다.</p>
<p>이 부분은 인터넷 주소의 규칙상 사이트 서버로 전송되지 않아 램플릿과 GitHub는 받지 않습니다.</p>
<p>다만 링크를 보내는 카카오톡·문자 같은 메신저에는 링크가 그대로 남으니, 믿을 수 있는 가족에게만 보내세요.</p>
<p>‘백업 파일로 저장’은 기기에 파일 하나를 만들 뿐 어디로도 보내지 않습니다.</p>
<h2>5. 읽어주기</h2>
<p>설명 카드·약봉투 읽어주기·가족 약 지갑의 ‘읽어주기’는 휴대폰·컴퓨터에 들어 있는 음성 기능을 씁니다. 램플릿 서버로 글을 보내지 않습니다.</p>
<p>다만 기기에 따라 음성 기능을 만든 회사(구글, 애플, 마이크로소프트 등)의 서비스를 거칠 수 있습니다.</p>
<h2 id="ads">6. 광고</h2>
<p>페이지 맨 아래 광고 칸에 <b>쿠팡 파트너스</b> 배너가 나옵니다. 이 광고는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.</p>
<p>배너는 램플릿과 다른 주소의 틀(쿠팡 주소) 안에서 열리므로 쿠팡은 이 사이트에 저장한 약 지갑·질문 노트 같은 정보를 읽을 수 없습니다.</p>
<p>다만 쿠팡은 배너를 보여 주고 누른 횟수를 세기 위해 쿠키 등으로 기기 정보를 처리할 수 있으며, 이는 쿠팡의 개인정보처리방침을 따릅니다.</p>
<p>광고 상품 분류는 건강·의약품이 아닌 것으로 정해 두었습니다.</p>
<h2>7. 다른 사이트로 가는 링크</h2>
<p>네이버 블로그, 인스타그램, 공공기관, 약 사전·내약노트·메디스캔 프로 같은 링크를 누르면 그 사이트의 방침이 적용됩니다. 내약노트와 메디스캔 프로는 <a href="{P}privacy.html" target="_blank" rel="noopener">별도 개인정보처리방침</a>을 따릅니다.</p>
<h2>8. 상담·질문</h2>
<p>램플릿은 개별 건강 상담이나 질문을 받지 않습니다. 내 몸에 대한 판단은 진료실에서 의사와 함께 하세요.</p>
<p>이 방침이나 사이트 내용의 오류에 관한 문의는 <a href="mailto:neuro.md.kr@gmail.com">neuro.md.kr@gmail.com</a>로 보내 주세요. 보내 주신 메일은 답장과 오류 수정에만 쓰고, 처리가 끝나면 지웁니다.</p>
<h2 id="pro">9. 의료진 공간 (의사 회원)</h2>
<p>급여체크 등 의료진 도구는 의사 면허가 있는 분만 가입 신청 뒤 운영자 승인을 거쳐 씁니다.</p>
<ul class="steps">
<li><b>받는 정보</b> — 이메일(로그인 아이디), 비밀번호(복원할 수 없는 형태로 바꿔 저장), 이름, 의사 면허번호, 근무 기관, 진료과(선택), 화면에 보일 이름. 면허증 사진은 받지 않습니다.</li>
<li><b>쓰는 곳</b> — 의사인지 확인(근무 기관 홈페이지·전화로 이름과 진료과 확인), 로그인 유지. 받은 정보는 운영자만 봅니다. 광고나 마케팅에 쓰지 않고 다른 곳에 주지 않습니다.</li>
<li><b>보관 기간</b> — 탈퇴하면 이메일·이름·면허번호·근무 기관·진료과를 바로 지우고, 없어진 라운지·삭감 사례 게시판에 쓴 글이 있으면 이름 없이 서버에만 남습니다. 승인되지 않은 신청과 반려된 신청은 30일 뒤 자동으로 지웁니다. 로그인 실패 기록(이메일·IP)은 15분 뒤 지웁니다.</li>
<li><b>저장하는 곳(처리 위탁)</b> — Cloudflare, Inc.의 Workers·D1(서버와 데이터베이스), Resend(미국, 비밀번호 재설정 메일 발송 — 받는 이메일 주소와 메일 내용만 전달). 데이터는 해외(Cloudflare 데이터센터)에 저장될 수 있습니다. 로그인 상태는 브라우저 로컬 저장소에 무작위 열쇠 하나로만 남기며 쿠키는 쓰지 않습니다.</li>
<li><b>내 정보 보기·고치기·지우기</b> — 로그인 후 ‘내 정보’에서 비밀번호를 바꾸거나 탈퇴할 수 있고, 비밀번호를 잊으면 로그인 화면의 ‘비밀번호를 잊었어요’로 가입 이메일에 재설정 링크(30분 유효)를 받을 수 있습니다. 그 밖의 요청은 <a href="../about/#report">운영자에게 알려</a> 주세요.</li>
</ul>
<h2>10. 바뀌는 경우</h2>
<p>모으는 정보가 생기면(예: 방문 통계를 넣거나 이용자 의견을 서버에 모으기) 시작하기 전에 이 방침을 고치고, 바뀐 내용과 시행일을 이 페이지 맨 위에 적습니다.</p>
<h2 id="stats">11. 방문 수 세기</h2>
<p>사이트를 고치는 데 쓰려고 Cloudflare Web Analytics로 방문 수와 많이 본 페이지를 셉니다.</p>
<ul class="steps">
<li><b>받는 것</b> — 본 페이지 주소, 들어온 경로(이전 사이트), 브라우저·기기 종류, 나라, 페이지가 뜨는 데 걸린 시간.</li>
<li><b>받지 않는 것</b> — 쿠키나 로컬 저장소를 쓰지 않고, 사람이나 기기를 알아볼 수 있는 표시를 남기지 않습니다. 가족 약 지갑·질문 노트에 적은 내용은 보내지 않습니다.</li>
<li><b>처리하는 곳</b> — Cloudflare, Inc.(데이터는 해외에 저장될 수 있음). 운영자는 합계 숫자만 봅니다.</li>
<li><b>막는 법</b> — 광고·추적 차단 기능을 켜면 세지 않으며, 사이트는 그대로 쓸 수 있습니다.</li>
</ul>
<h2 id="mediscan">12. 메디스캔 프로 사용 통계 (동의한 분만)</h2>
<p>의료진용 <a href="../pro/mediscan/">메디스캔 프로</a> 화면에서 ‘익명 사용 통계 보내기’를 직접 켠 경우에만 구글 애널리틱스(Google LLC, 미국)로 보냅니다. 켜지 않아도 모든 기능을 쓸 수 있습니다.</p>
<ul class="steps">
<li><b>받는 것</b> — 브라우저마다 무작위로 만든 번호, 사용 시각, 쓴 기능의 종류, 추가한 약의 성분 이름, 고른 문제 항목, 찾은 약의 개수, 광고 노출·클릭 여부.</li>
<li><b>받지 않는 것</b> — 직접 입력한 문장, 사진·화면에서 읽은 글자, 환자 정보.</li>
<li><b>끄는 법</b> — 메디스캔 프로 화면 맨 아래 ‘끄기’를 누르세요.</li>
</ul>
</div>
"""
page("privacy", "개인정보처리방침", privacy, desc="lamplit.kr은 일반 이용자에게 회원 가입·로그인·쿠키가 없습니다. 방문 수만 쿠키 없이 셉니다. 의료진 공간 가입 정보, 기기에 남는 것, 외부 서비스를 안내합니다.")


# ---------- 만든 사람 ----------
about = f"""
<h1>만든 사람과 원칙</h1>
<style>
.bio{{display:grid;grid-template-columns:auto 1fr;column-gap:20px;width:fit-content;max-width:100%;box-sizing:border-box}}
.bio img{{grid-row:1/3;width:200px;height:200px;border-radius:12px}}
.bio p{{margin:0}}
.bio .bio__name{{align-self:end;margin-bottom:10px;font-size:1.25rem}}
.bio .bio__text{{align-self:start}}
@media (max-width:1049px){{.bio br{{display:none}}}}
@media (max-width:700px){{
.bio{{column-gap:14px;row-gap:14px}}
.bio img{{grid-row:1;width:88px;height:88px}}
.bio .bio__name{{align-self:center;margin:0}}
.bio .bio__text{{grid-column:1/3}}
}}
</style>
<div class="box bio">
<img src="../assets/kim-kyoungwoo.jpg" alt="신경과 전문의 김경우 (그림)" width="200" height="200">
<p class="bio__name"><b>신경과 전문의 김경우</b></p>
<p class="bio__text">진료실에서 짧은 시간으로 인해 못다 한 설명을, <br>댁에서 큰 글씨로 다시 볼 수 있게 만들었습니다. <br>약 사전의 부작용과 조합 확인은 식약처 공식 자료입니다. <br>설명 카드는 제가 직접 쓰고, 감수하였습니다. <br>안전하고, 건강한 일상을 위해 노력합니다.</p>
</div>
<h2>어떤 일을 해 왔나요</h2>
<ul>
<li>2019년부터 서울의 종합병원 신경과에서 진료하고 있습니다.</li>
<li>연세대학교 의과대학 신경과학교실 외래조교수</li>
<li>연세대학교 세브란스병원 신경과 전임의 (세부 전공: 말초신경·근육 질환)</li>
<li>국군양주병원 신경과 과장(군의관)</li>
<li>한림대학교 대학원 석사</li>
<li>한림대학교 성심병원 신경과 수련, 신경과 전문의</li>
</ul>
<h2>주로 보는 증상</h2>
<p>두통·편두통, 어지럼증, 손발저림, 건망증·치매, 손떨림·파킨슨병, 뇌졸중, 안면마비, 뇌전증·실신</p>
<h2>방송·언론</h2>
<ul class="media">
<li>2026.11 매일경제 — 쉴 때 떨리는 손, 파킨슨병 초기 신호 <a href="https://www.mk.co.kr/news/it/12194927" target="_blank" rel="noopener">기사 보기</a></li>
<li>2026.03 메디소비자뉴스 — 힌트를 줘도 기억 못 한다면? 치매 초기 신호와 경도인지장애 <a href="https://www.medisobizanews.com/news/articleView.html?idxno=136108" target="_blank" rel="noopener">기사 보기</a></li>
<li>2024.05 MBN 특집다큐H — 잘 자야 건강하다, 수면의 질과 멜라토닌 <a href="https://blog.naver.com/happydrh/223452151011" target="_blank" rel="noopener">보기</a></li>
<li>2024.03 MBC 다큐프라임 — 알츠하이머형 치매와 베타아밀로이드 <a href="https://blog.naver.com/happydrh/223394507573" target="_blank" rel="noopener">보기</a></li>
<li>2021.04 데일리팜 — 편두통 치료, CGRP 차단제 예방요법이 대세될 것 <a href="https://www.dailypharm.com/Users/News/NewsView.html?ID=274926" target="_blank" rel="noopener">기사 보기</a></li>
<li>2021.04 메디칼타임즈 — 편두통 CGRP 억제제 등장으로 치료율 높아질 것 <a href="https://www.medicaltimes.com/Main/News/NewsView.html?ID=1139780" target="_blank" rel="noopener">기사 보기</a></li>
<li>2020.04 유튜브 「비온뒤」 — 두통, 오해와 진실 (만성두통·편두통 라이브) <a href="https://www.youtube.com/live/_bWhpCGUHhI" target="_blank" rel="noopener">영상 보기</a></li>
</ul>
<h2>블로그와 인스타그램</h2>
<div class="grid">
{item(BLOG, "📝 네이버 블로그", "「신경과 전문의의 건강노트」 (필명 신경노트)", ext=True)}
{item(INSTA, "📷 인스타그램 @neuro.md.kr", "그림 카드로 보는 신경과·약 이야기", ext=True)}
</div>
<h2 id="report">내용이 틀렸을 때</h2>
<div class="box">카드·약 사전·가이드에서 틀린 내용이나 오래된 정보를 보셨다면 <a href="mailto:neuro.md.kr@gmail.com?subject=%5B%EB%9E%A8%ED%94%8C%EB%A6%BF%20%EC%98%A4%EB%A5%98%5D">neuro.md.kr@gmail.com</a>로 알려 주세요. 어느 페이지인지(주소)와 무엇이 틀렸는지 적어 주시면 확인해서 고칩니다. 개인 건강 상담에는 답하지 못해요.</div>
<p id="credits" style="margin-top:40px;font-size:.85rem;color:var(--quiet)">그림: 첫 화면 표지·약통·펜라이트·프로필·가정혈압 카드는 AI 생성 이미지 · 아이콘: Lucide (ISC 라이선스)</p>
"""
page("about", "만든 사람과 원칙", about)

# ---------- AI 배우기 (글은 tools/ai.py) ----------
import ai  # tools/ai.py
AI_N = ai.build(page, REVIEWER)

print("built", 8 + len(CARDS) + AI_N, "pages")
