#!/usr/bin/env python3
"""의료진 소식: 공개 RSS에서 제목·출처·날짜·원문 주소와 언론사가 제공한 짧은 요약을 모아, 화제가 된 것만 골라 JSON 하나로 만든다.

실행: python3 tools/pronews.py <내보낼 파일> [이전 파일]
- 출처 목록은 tools/pronews_feeds.json. 기사 본문·사진은 저장하지 않는다.
- 요약(x)은 언론사가 RSS에 넣어 준 기사 앞부분에서 온전한 문장만 최대 3개. 새로 지어 쓰지 않는다.
  RSS에 요약이 없거나 사진 설명이 섞여 오는 곳("og": true)은 고른 기사만 열어 공유용 설명(og:description)을 쓴다. 그래도 없으면 비워 둔다.
  popular 는 언론사가 직접 제공하는 '인기기사' RSS.
- 화제성 = 언론사 인기기사에 든 순위 + 같은 소식을 다룬 다른 언론사 수 + 비슷한 주제의 기사 수 - 지난 시간. AI는 쓰지 않는다.
- 어떤 출처가 실패하면 그 출처의 지난 항목을 후보로 쓴다. 모두 실패하면 오류로 끝난다.
"""
import html
import json
import math
import os
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
KST = timezone(timedelta(hours=9))
KEEP_DAYS = 3         # 이보다 오래된 기사는 후보에서 뺀다
TOP = 15              # 분야마다 보여 줄 개수
MIN = 8               # 화제 기사가 이보다 적으면 비슷한 주제가 많은 새 기사로 채운다
MAX_PER_SOURCE = 6    # 한 언론사가 한 분야를 채우지 않게
MAX_IN = {"pol": 3}   # 정치는 한 신문의 시각으로 기울지 않게 더 적게
SAME = 0.34           # 제목이 이만큼 비슷하면 같은 소식으로 본다
THEME = 0.15          # 이만큼 비슷하면 같은 주제로 본다 (예: 산타랠리 기사들)
NO_BRIEF = 2          # 언론사 요약이 없는 기사는 이만큼 뒤로 (눌러도 볼 것이 없으므로)
MAX_BYTES = 5_000_000
SECTIONS = ("med", "ai", "stock", "pol", "eco", "world", "sports")  # 이름은 assets/pronews.js 의 SEC

# 인사·부고 같은 알림과, 투자 권유로 읽힐 수 있는 제목은 뺀다.
DROP = re.compile(r"부고|\[인사\]|\[동정\]|\[모집\]|\[(?:MK ?)?포토[^\]]*\]|\[광고\]|추천주|급등주|리딩방|무료 ?추천|매수 ?추천|성금|기탁|나눔 봉사|(?:개|원|박스|장) 전달$|(?:선임|취임|위촉|임명)$")
# 증시 칸에서는 종목을 사고팔라는 뜻으로 읽힐 제목도 뺀다.
DROP_STOCK = re.compile(r"목표주?가|(?:매수|매도) ?신호|MK시그널|증권가 콜|주도주|수익률 상위|인기검색|주식 초고수|마켓라이브|[\"”]-\S+$")
AI = re.compile(r"인공지능|생성형|챗GPT|챗봇|딥러닝|머신러닝|(?<![A-Za-z])(?:AI|LLM|GPT|ChatGPT|Claude|Gemini)(?![A-Za-z])"
                r"|artificial intelligence|machine learning|deep learning|large language model", re.I)


def clean(s):
    s = re.sub(r"<[^>]+>", "", html.unescape(s or ""))
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def brief(s, title="", stock=False):
    """언론사 제공 설명 → 온전한 문장 최대 3개 (없으면 빈 문자열)"""
    s = re.sub(r"^\s*\[[^\]]*기자\]\s*", "", clean(s))
    if title and s.startswith(title):          # 공유용 설명은 '제목, 부제' 꼴이라 제목은 뺀다
        s = s[len(title):].lstrip(" ,")
    if re.match(r"npj .{0,40}Published online", s) or re.match(r"\S{2,5} 기자(?:,|$)", s):
        return ""                               # 서지 정보나 기자 이름뿐인 것
    if stock and DROP_STOCK.search(s):
        return ""
    s = re.sub(r"([가-힣][.?!][\"'”’]?)(?=[가-힣A-Z0-9\"'“‘▲])", r"\1 ", s)  # 문단이 붙어 온 곳을 띄운다
    done = re.findall(r".+?(?<!\d)(?<!\.)[.?!][\"'”’)]?(?=\s|$)", s)
    if done:
        return " ".join(x.strip() for x in done[:3])[:400]
    s = re.sub(r"[\s.…]+$", "", s)
    return s[:300] + "…" if len(s) >= 8 else ""


def og(raw):
    """기사 HTML → og:description"""
    for tag in re.findall(r"<meta\b(?:\"[^\"]*\"|'[^']*'|[^>\"'])*>", raw.decode("utf-8", "replace"), re.I):
        if re.search(r"property=[\"']og:description[\"']", tag, re.I):
            m = re.search(r"content=(\"[^\"]*\"|'[^']*')", tag, re.I)
            return m.group(1)[1:-1] if m else ""
    return ""


def fill_og(items, feeds, old):
    """"og" 출처: 고른 기사만 열어 채운다. 지난번에 받은 것은 다시 열지 않는다."""
    hosts = {f["name"]: urlsplit(f["url"]).netloc for f in feeds if f.get("og")}
    had = {x["u"]: x["x"] for x in old if x.get("x")}

    def one(x):
        if hosts.get(x["src"]) != urlsplit(x["u"]).netloc:
            return
        x["x"] = ""
        try:
            x["x"] = had.get(x["u"]) or brief(og(fetch(x["u"])), x["t"], x["s"] == "stock")
        except Exception as ex:  # 요약이 없어도 제목과 원문 링크는 보여 준다
            print("요약 실패", x["u"], ex)

    with ThreadPoolExecutor(4) as pool:
        list(pool.map(one, items))


def drop_empty(items, least=5):
    """눌러도 요약이 없는 기사는 뺀다. 화제 기사이거나, 빼면 그 분야가 least개보다 적어질 때는 둔다."""
    left = {s: sum(x["s"] == s for x in items) for s in SECTIONS}
    out = []
    for x in reversed(items):       # 순위가 낮은 것부터
        if not x.get("x") and x.get("n", 1) == 1 and not x.get("hot") and left[x["s"]] > least:
            left[x["s"]] -= 1
        else:
            out.append(x)
    return out[::-1]


def parse_date(s, now):
    s = (s or "").strip()
    d = None
    try:
        d = datetime.fromisoformat(s.replace("Z", "+00:00"))
    except ValueError:
        try:
            d = parsedate_to_datetime(s)
        except (TypeError, ValueError, IndexError):
            return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=KST)
    return min(d.astimezone(KST), now)


def local(el):
    return el.tag.rsplit("}", 1)[-1].lower()


def parse_feed(raw, feed, now):
    """RSS 2.0 / RSS 1.0(RDF) / Atom → 항목 목록"""
    if re.search(rb"<!ENTITY", raw[:4000], re.I):
        raise ValueError("ENTITY 선언이 있는 피드는 읽지 않음")
    raw = re.sub(rb"[\x00-\x08\x0b\x0c\x0e-\x1f]", b"", raw).lstrip()
    out = []
    for el in ET.fromstring(raw).iter():
        if local(el) not in ("item", "entry"):
            continue
        f, link = {}, ""
        for c in el:
            n = local(c)
            if n == "link":
                if c.get("href"):
                    if c.get("rel", "alternate") == "alternate":
                        link = c.get("href")
                else:
                    link = link or (c.text or "").strip()
            elif n not in f:
                f[n] = "".join(c.itertext())
        title = clean(f.get("title"))
        d = next((x for x in (parse_date(f.get(k), now) for k in ("pubdate", "published", "date", "updated")) if x), None)
        if not title or not d or not re.match(r"https?://", link) or DROP.search(title):
            continue
        sec = feed["section"]
        if sec == "stock" and DROP_STOCK.search(title):
            continue
        if feed.get("ai_only") and not AI.search(title):
            continue
        if sec == "med" and AI.search(title):
            sec = "ai"
        out.append({"s": sec, "t": title[:200], "u": link, "src": feed["name"], "d": d.isoformat(timespec="minutes"),
                    "x": brief(f.get("description") or f.get("summary"), title, sec == "stock")})
    return out


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "lamplit-news/1.0 (RSS reader)"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read(MAX_BYTES)


def grams(title):
    """제목 → 단어 안의 두 글자 조각 (조사가 달라도 겹치게)"""
    t = re.sub(r"\[[^\]]*\]", " ", title).lower()
    return {w[i:i + 2] for w in re.findall(r"[가-힣]+|[a-z]+|\d+", t) for i in range(max(1, len(w) - 1))}


def select(pool, now):
    """후보 → 같은 소식끼리 묶고, 화제성 점수로 분야마다 TOP개"""
    since = now - timedelta(days=KEEP_DAYS)
    uniq = {}
    for x in pool:
        if datetime.fromisoformat(x["d"]) < since:
            continue
        o = uniq.get(x["u"])
        if not o or x.get("hot", 0) > o.get("hot", 0):
            uniq[x["u"]] = {**x, "x": x.get("x") or (o or {}).get("x", "")}
    out = []
    for sec in SECTIONS:
        items = sorted((x for x in uniq.values() if x["s"] == sec), key=lambda x: x["d"], reverse=True)
        g = [grams(x["t"]) for x in items]
        df = {}
        for a in g:
            for w in a:
                df[w] = df.get(w, 0) + 1
        idf = {w: math.log((1 + len(items)) / n) for w, n in df.items()}
        norm = [math.sqrt(sum(idf[w] ** 2 for w in a)) or 1 for a in g]

        def sim(i, j):
            return sum(idf[w] ** 2 for w in g[i] & g[j]) / (norm[i] * norm[j])

        buzz = [min(4, sum(sim(i, j) >= THEME for j in range(len(items)) if j != i)) for i in range(len(items))]

        def score(i, n):
            age = (now - datetime.fromisoformat(items[i]["d"])).total_seconds() / 3600
            return items[i].get("hot", 0) + 4 * (n - 1) + buzz[i] / 2 - age / 12 - (0 if items[i].get("x") else NO_BRIEF)

        # 인기 순위가 높은 기사부터 대표로 삼아 묶는다
        left, groups = sorted(range(len(items)), key=lambda i: -score(i, 1)), []
        while left:
            i = left[0]
            grp = [j for j in left if j == i or sim(i, j) >= SAME]
            left = [j for j in left if j not in grp]
            groups.append((i, len({items[j]["src"] for j in grp})))
        groups.sort(key=lambda t: -score(*t))
        hot = [t for t in groups if t[1] > 1 or items[t[0]].get("hot")]
        rest = [t for t in groups if t not in hot]
        count, chosen = {}, []
        for i, n in hot + rest:
            x = items[i]
            is_hot = n > 1 or x.get("hot")
            if len(chosen) >= (TOP if is_hot else MIN) or count.get(x["src"], 0) >= MAX_IN.get(sec, MAX_PER_SOURCE):
                continue
            count[x["src"]] = count.get(x["src"], 0) + 1
            chosen.append({**x, "n": n})
        out += chosen
    return out


def main(out, prev=None):
    now = datetime.now(KST)
    feeds = json.load(open(os.path.join(HERE, "pronews_feeds.json"), encoding="utf-8"))
    old = []
    if prev and os.path.exists(prev):
        names = {f["name"] for f in feeds}
        old = [x for x in json.load(open(prev, encoding="utf-8")).get("items", []) if x["src"] in names]

    def one(feed):
        try:
            got = parse_feed(fetch(feed["url"]), feed, now)
            if feed.get("popular"):
                for rank, x in enumerate(parse_feed(fetch(feed["popular"]), feed, now)):
                    got.append({**x, "hot": max(1, 6 - rank // 2)})  # 1·2위 6점 … 9위부터 2점
            return feed, got, None
        except Exception as ex:  # 한 곳의 문제로 전체가 멈추지 않게
            return feed, [], ex

    new, ok = [], 0
    with ThreadPoolExecutor(8) as pool:
        for feed, got, ex in pool.map(one, feeds):
            print(f"{'실패' if ex else 'ok':4} {feed['name']} {len(got)}건 {ex or ''}")
            ok += not ex
            new += got or [x for x in old if x["src"] == feed["name"] and x["s"] == feed["section"]]
    if not ok:
        sys.exit("모든 출처를 읽지 못했습니다.")
    items = select(new, now)
    fill_og(items, feeds, old)
    items = drop_empty(items)
    data = {"updated": now.isoformat(timespec="minutes"), "items": items}
    with open(out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print({s: sum(x["s"] == s for x in items) for s in SECTIONS}, "요약 없음", sum(not x.get("x") for x in items))


if __name__ == "__main__":
    main(*sys.argv[1:3])
