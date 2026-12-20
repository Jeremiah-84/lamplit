#!/usr/bin/env python3
"""lamplit.kr 정적 페이지 생성기.

실행: python3 tools/build.py   (저장소 루트에서)
- 공통 머리/꼬리는 여기서 한 번만 고치면 모든 페이지에 반영된다.
- 설명 카드 목록은 tools/cards.json. 카드 본문은 cards/<slug>/body.html 이 있으면 그것을 넣고,
  없으면 '감수 중' 자리를 보여 준다. (본문은 감수 뒤에 body.html 로만 넣으면 됨)
"""
import html
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = "https://jeremiah-84.github.io/drug-adr/"  # 기존 도구 주소는 바꾸지 않고 링크만
CHROME = "https://chromewebstore.google.com/detail/emhhmiaaeimebffdpeniddlafgbjkijo"
EDGE = "https://microsoftedge.microsoft.com/addons/detail/oegapkabbhciakmphphaojkebpmddnbi"
SLOGAN = "바쁜 진료실과 집 사이,<br>약과 의료 정보의 바로 다음 한 걸음을 비추다"
REVIEWER = "신경과 전문의 [실명 자리]"  # 실명 공개로 결정됨 — 이름은 사용자 확인 후 넣기

CARDS = json.load(open(os.path.join(ROOT, "tools", "cards.json"), encoding="utf-8"))
CATS = ["약 먹는 법", "신경과 증상", "신경과 약", "만성질환 약", "노인·가족", "검사·진료"]

NAV = [("find", "찾기"), ("my", "내 약"), ("share", "나누기"), ("pro", "의료진")]


def e(s):
    return html.escape(s, quote=True)


def page(path, title, body, cur=None, desc=None, extra_head="", cards_js=False):
    depth = path.count("/") + 1 if path else 0
    base = "../" * depth
    nav = "".join(
        f'<a href="{base}{k}/"{" aria-current=\"page\"" if k == cur else ""}'
        f'{" class=\"pro\"" if k == "pro" else ""}>{n}</a>'
        for k, n in NAV
    )
    full_title = f"{title} | 램플릿" if title else "램플릿 Lamplit — 약과 의료 정보의 바로 다음 한 걸음"
    d = desc or "신경과 전문의가 만들고 감수하는 약·의료 정보. 진료실에서 들은 설명을 집에서 다시 보는 곳, 램플릿."
    cj = ""
    if cards_js:
        data = [{k: c[k] for k in ("slug", "short", "title", "gist")} for c in CARDS]
        cj = f"<script>window.LAMPLIT_CARDS={json.dumps(data, ensure_ascii=False)};</script>\n"
    doc = f"""<!DOCTYPE html>
<html lang="ko" data-size="m">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(full_title)}</title>
<meta name="description" content="{e(d)}">
<link rel="stylesheet" href="{base}assets/site.css">
<script>try{{var s=localStorage.getItem('lamplit.size');if(s)document.documentElement.setAttribute('data-size',s)}}catch(e){{}}</script>
{extra_head}</head>
<body>
<a class="skip" href="#main">본문으로 바로 가기</a>
<header class="top"><div class="in">
<a class="logo" href="{base or './'}">램플릿 <span>Lamplit</span></a>
<nav class="main" aria-label="주 메뉴">{nav}</nav>
<button class="sizebtn" type="button" aria-label="글씨 크기 바꾸기">가<b>가</b></button>
</div></header>
<main id="main">
{body}
</main>
<footer class="site"><div class="in">
<a href="{base}about/">만든 사람과 원칙</a><a href="{P}privacy.html">개인정보처리방침</a><a href="{base}about/#report">오류 알리기</a><br>
이 사이트의 정보는 일반적인 안내이며 진료를 대신하지 않습니다. 약은 의사·약사와 상의 없이 끊거나 바꾸지 마세요.<br>
운영: 노트랩(NoteLab) · 감수: {e(REVIEWER)}
</div></footer>
{cj}<script src="{base}assets/site.js"></script>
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


def ad_slot():
    return ('<aside class="ad" aria-label="광고"><span class="label">광고</span>'
            '<div class="slot" style="margin:0">광고 자리 (본문과 섞이지 않게 맨 아래에만 · 의약품·건강기능식품·병원 광고는 싣지 않음)</div></aside>')


def search_box(base):
    return f"""<form id="cardsearch" class="search" role="search" data-base="{base}" autocomplete="off">
<label for="q" class="skip">설명 카드 이름</label>
<input id="q" name="q" type="search" placeholder="카드 이름 (예: 두통약)">
<button type="submit">찾기</button>
</form>
<ul id="hits" aria-live="polite"></ul>"""


def cards_list(base, only_first=False):
    out = []
    for cat in CATS:
        cs = [c for c in CARDS if c["cat"] == cat and (c.get("first") or not only_first)]
        if not cs:
            continue
        out.append(f"<h2>{cat}</h2><div class=\"grid\">")
        for c in cs:
            t = tag("먼저 만드는 10개", "new") if c.get("first") and not only_first else ""
            out.append(item(f"{base}cards/{c['slug']}/", f"{e(c['short'])} 카드", f"{e(c['title'])} — {e(c['gist'])}", t))
        out.append("</div>")
    return "\n".join(out)


# ---------- 첫 화면 ----------
home = f"""
<p class="slogan">{SLOGAN}</p>
<p class="lead">신경과 전문의가 만들고 직접 감수하는 약·의료 정보입니다. 로그인 없이 바로 쓰세요.</p>

<h2 style="margin-top:8px">진료실에서 카드 이름을 들으셨나요?</h2>
{search_box("")}

<h2>무엇을 하시겠어요?</h2>
<div class="paths">
<a class="path" href="find/"><b>🔎 찾기</b><span>설명 카드, 약 부작용, 알약 모양, 같이 먹으면 안 되는 약</span></a>
<a class="path" href="my/"><b>💊 내 약</b><span>내 약과 부모님 약 목록, 복약 알림, 진료 전에 적어 둘 질문</span></a>
<a class="path" href="share/"><b>🤝 나누기</b><span>'나도 그랬어요' — 같은 경험을 한 사람이 몇 명인지 보기</span></a>
</div>

<h2>먼저 많이 찾는 설명 카드</h2>
{cards_list("", only_first=True)}
<p><a class="btn ghost" href="cards/">설명 카드 전체 보기 (25개)</a></p>

<h2>오늘의 한 가지</h2>
<div class="slot">매일 바뀌는 약 이야기·퀴즈 한 개가 여기 들어옵니다. (내약노트의 50개를 가져올 예정 · 준비 중)</div>

<h2>부모님 휴대폰에 램플릿 넣어 드리기</h2>
<div class="box">
<p style="margin-top:0">부모님 휴대폰에서 <b>네이버</b>를 열고 <b>“램플릿”</b>을 검색해 이 사이트에 들어온 뒤,</p>
<ul>
<li><b>갤럭시(삼성 인터넷·크롬):</b> 오른쪽 아래(또는 위) 메뉴 ☰ → <b>“현재 페이지 추가” 또는 “홈 화면에 추가”</b></li>
<li><b>아이폰(사파리):</b> 아래 가운데 공유 버튼 → <b>“홈 화면에 추가”</b></li>
</ul>
<p style="margin-bottom:0">홈 화면에 생긴 램플릿 아이콘을 누르면 바로 들어옵니다. 오른쪽 위 <b>가가</b> 버튼으로 글씨를 크게 할 수 있어요.</p>
</div>

<div class="box pro-area">
<b>의료진이신가요?</b> 진료 중 쓰는 도구(약 부작용 확장프로그램, 급여체크, 설명 카드 화면 보기)는 따로 모아 두었습니다.
<p style="margin-bottom:0"><a class="btn" href="pro/">의료진 영역으로</a></p>
</div>

<div class="box src">근거: 식약처 의약품 허가정보 · 심평원 급여기준 · DUR · {e(REVIEWER)} 감수</div>
{ad_slot()}
"""
page("", "", home, cards_js=True)

# ---------- 찾기 ----------
find = f"""
<h1>찾기</h1>
<p class="lead">처음 오셨다면 여기서 시작하세요. 진료실에서 들은 설명, 내 약의 부작용, 모르는 알약을 찾습니다.</p>
{search_box("../")}
<h2>진료실 설명 카드</h2>
<div class="grid">
{item("../cards/", "설명 카드 25개", "의사가 진료실에서 자주 하는 설명을 큰 글씨로. 카드 이름으로 찾으세요.")}
</div>
<h2>약 찾기</h2>
<div class="grid">
{item(P + "portal/drug.html", "약 사전 · 부작용", "약 이름을 넣으면 식약처 허가사항의 부작용을 쉬운 말로", ext=True)}
{item(P + "portal/check.html", "같이 먹으면 안 되는 약", "먹는 약 여러 개를 넣고 병용금기·겹치는 약 확인", ext=True)}
{item(P, "알약 모양 · 약봉투 사진 · 바코드", "모르는 알약을 모양으로, 약봉투는 사진으로 찾기", ext=True)}
{item("", "증상 신호등", "두통·어지럼·저림·떨림을 빨강(바로 119)·노랑·초록으로", SOON)}
</div>
{ad_slot()}
"""
page("find", "찾기", find, cur="find", cards_js=True)

# ---------- 설명 카드 목록 ----------
cards = f"""
<div class="crumb"><a href="../find/">찾기</a> › 설명 카드</div>
<h1>진료실 설명 카드</h1>
<p class="lead">진료실에서 의사가 자주 하는 설명을 큰 글씨로 정리했습니다. 의사에게 들은 카드 이름(예: “두통약 카드”)을 찾아보세요.</p>
{search_box("../")}
{cards_list("../")}
<div class="box src">카드 내용은 첨부문서와 진료지침을 확인하고 {e(REVIEWER)}가 감수한 뒤 올립니다. 지금은 감수 중인 카드가 많습니다.</div>
{ad_slot()}
"""
page("cards", "설명 카드", cards, cur="find", cards_js=True)

# ---------- 카드 한 장씩 ----------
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
    body = f"""
<div class="crumb"><a href="../../find/">찾기</a> › <a href="../">설명 카드</a> › {e(c['short'])}</div>
<article id="card">
<h1>{e(c['title'])}</h1>
<div class="box src">출처: 식약처 허가사항 · 진료지침 &nbsp;|&nbsp; 감수: {e(REVIEWER)} &nbsp;|&nbsp; 날짜: {e(date)}</div>
<p><button class="read" type="button" data-read="#card">🔊 읽어주기</button></p>
{body_html}
<div class="box warn">약은 스스로 끊거나 양을 바꾸지 마세요. 궁금한 점은 처방한 의사나 약사에게 먼저 물어보세요.<br>
얼굴·팔다리에 힘이 빠지거나 말이 어눌해지면 바로 <b>119</b>.</div>
</article>
<div class="metoo">
<button type="button" data-id="card-{c['slug']}" aria-pressed="false">🙋 나도 그랬어요</button>
<small>같은 경험을 한 사람 수가 곧 여기에 보입니다. 이용자 공감 수이며 실제 부작용 빈도가 아닙니다.</small>
</div>
<p><a class="btn ghost" href="../">다른 카드 보기</a> <a class="btn ghost" href="../../about/#report">내용이 틀렸어요</a></p>
{ad_slot()}
"""
    page(f"cards/{c['slug']}", f"{c['short']} 카드", body, cur="find", desc=f"{c['title']} — {c['gist']}. 신경과 전문의 감수 설명 카드.")

# ---------- 내 약 ----------
my = f"""
<h1>내 약</h1>
<p class="lead">내 약과 부모님 약을 한곳에. 로그인 없이 이 휴대폰에 저장됩니다.</p>
<div class="grid">
{item(P + "m/", "내약노트 · 복약 알림과 달력", "먹는 약을 적어 두고, 먹을 시간에 알림 받기", ext=True)}
{item("", "가족 약 지갑", "부모님 약을 등록하고 가족과 함께 보기. 새 약이 들어오면 겹치는 약 자동 확인", SOON)}
{item("", "다음 진료 질문 노트", "증상과 궁금한 점을 적어 두었다가 진료실에서 한 화면으로 보여 주기", SOON)}
{item("", "오늘의 한 가지", "매일 1분, 약 이야기·퀴즈 한 개", SOON)}
</div>
<div class="box">처음이라면 <a href="../cards/caregiver/">부모님 약 챙기기 카드</a>와 <a href="../cards/before-visit/">진료 전 메모 카드</a>를 먼저 보세요.</div>
{ad_slot()}
"""
page("my", "내 약", my, cur="my")

# ---------- 나누기 ----------
share = f"""
<h1>나누기</h1>
<p class="lead">설명 카드와 약 페이지마다 <b>“🙋 나도 그랬어요”</b> 버튼이 있습니다. 같은 경험을 한 사람이 몇 명인지 보면서 혼자가 아니라는 걸 알 수 있어요.</p>
<div class="metoo">
<button type="button" data-id="sample" aria-pressed="false">🙋 나도 그랬어요</button>
<small>(예시 버튼) 글을 쓰지 않고 누르기만 합니다. 로그인이 필요 없고, 한 기기에서 한 번만 셉니다. 이용자 공감 수이며 실제 부작용 빈도가 아닙니다.</small>
</div>
<div class="grid">
{item("", "공감 많은 경험 보기", "많은 분이 ‘나도 그랬어요’를 누른 카드와 약", SOON)}
{item("https://www.drugsafe.or.kr", "부작용 신고하기", "‘이 약 먹고 이런 일이 있었어요’를 한국의약품안전관리원에 알리기", ext=True)}
</div>
<div class="box src">개별 상담·질문은 받지 않습니다. 내 몸에 대한 판단은 진료실에서 의사와 함께 하세요. 자유 게시판은 나중에 따로 검토합니다.</div>
{ad_slot()}
"""
page("share", "나누기", share, cur="share")

# ---------- 의료진 ----------
pro = f"""
<div class="pro-area" style="padding-top:12px">
<h1>의료진 영역</h1>
<p class="lead">진료 중 쓰는 도구입니다. 처방 화면 옆에서 빠르게, 근거는 식약처·심평원 원문으로.</p>
</div>
<h2>진료 도구</h2>
<div class="grid">
{item(CHROME, "메디스캔 프로 (크롬)", "처방 화면 옆 사이드패널에서 약 부작용·상호작용 확인", ext=True)}
{item(EDGE, "메디스캔 프로 (엣지)", "같은 확장프로그램, Microsoft Edge용", ext=True)}
{item(P + "criteria/", "급여체크", "검사·약제 급여기준 원문 검색", ext=True)}
{item("../cards/", "설명 카드 화면 보기", "진료실 모니터에 카드를 띄워 보여 주고, 환자에게는 “네이버에서 ‘램플릿 ○○’ 검색”이라고 안내")}
</div>
<h2>함께 나누기</h2>
<div class="grid">
{item("", "의료진 라운지", "면허 인증 후 진료 팁 공유", SOON)}
{item("", "삭감 사례 모음", "실제 삭감 사례와 피하는 법", SOON)}
</div>
<div class="box src">환자 안내 문구 예: “집에 가셔서 네이버에 <b>램플릿 두통약</b>이라고 치시면 오늘 설명이 그대로 나와요.”</div>
"""
page("pro", "의료진", pro, cur="pro")

# ---------- 만든 사람 ----------
about = f"""
<h1>만든 사람과 원칙</h1>
<div class="slot">만든 사람 소개 자리 — 실명, 신경과 전문의, 사진, 만든 이유. (병원 이름은 병원 동의가 있을 때만)</div>
<h2>세 가지 약속</h2>
<ol>
<li><b>출처가 보인다.</b> 모든 페이지에 출처·감수자·날짜를 적습니다.</li>
<li><b>누구나 쓴다.</b> 큰 글씨, 세 번 누르기 안에 답.</li>
<li><b>매일 올 이유가 있다.</b> 내 약, 오늘의 한 가지, 나도 그랬어요.</li>
</ol>
<h2>하지 않는 것</h2>
<ul>
<li>개별 진료 상담, 병원 소개·예약 연결</li>
<li>의약품·건강기능식품·병원 광고</li>
</ul>
<h2 id="report">내용이 틀렸을 때</h2>
<div class="slot">오류 알리기 창구 자리 (이메일 또는 양식 — 준비 중)</div>
"""
page("about", "만든 사람과 원칙", about)

print("built", 7 + len(CARDS), "pages")
