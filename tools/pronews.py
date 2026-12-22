#!/usr/bin/env python3
"""의료진 소식: 공개 RSS에서 제목·출처·날짜·원문 주소만 모아, 화제가 된 것만 골라 JSON 하나로 만든다.

실행: python3 tools/pronews.py <내보낼 파일> [이전 파일]
- 출처 목록은 tools/pronews_feeds.json. 기사 본문·요약·사진은 저장하지 않는다.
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

HERE = os.path.dirname(os.path.abspath(__file__))
KST = timezone(timedelta(hours=9))
KEEP_DAYS = 3         # 이보다 오래된 기사는 후보에서 뺀다
TOP = 15              # 분야마다 보여 줄 개수
MIN = 8               # 화제 기사가 이보다 적으면 비슷한 주제가 많은 새 기사로 채운다
MAX_PER_SOURCE = 6    # 한 언론사가 한 분야를 채우지 않게
SAME = 0.34           # 제목이 이만큼 비슷하면 같은 소식으로 본다
THEME = 0.15          # 이만큼 비슷하면 같은 주제로 본다 (예: 산타랠리 기사들)
MAX_BYTES = 5_000_000
SECTIONS = ("med", "ai", "stock")

# 인사·부고 같은 알림과, 투자 권유로 읽힐 수 있는 제목은 뺀다.
DROP = re.compile(r"부고|\[인사\]|\[동정\]|\[모집\]|\[포토\]|\[광고\]|추천주|급등주|리딩방|무료 ?추천|매수 ?추천|(?:선임|취임|위촉|임명)$")
# 증시 칸에서는 종목을 사고팔라는 뜻으로 읽힐 제목도 뺀다.
DROP_STOCK = re.compile(r"목표주?가|(?:매수|매도) ?신호|MK시그널|증권가 콜|주식 초고수|마켓라이브|[\"”]-\S+$")
AI = re.compile(r"인공지능|생성형|챗GPT|챗봇|딥러닝|머신러닝|(?<![A-Za-z])(?:AI|LLM|GPT|ChatGPT|Claude|Gemini)(?![A-Za-z])"
                r"|artificial intelligence|machine learning|deep learning|large language model", re.I)


def clean(s):
    s = re.sub(r"<[^>]+>", "", html.unescape(s or ""))
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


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
        out.append({"s": sec, "t": title[:200], "u": link, "src": feed["name"], "d": d.isoformat(timespec="minutes")})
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
            uniq[x["u"]] = x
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
            return items[i].get("hot", 0) + 4 * (n - 1) + buzz[i] / 2 - age / 12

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
            if len(chosen) >= (TOP if is_hot else MIN) or count.get(x["src"], 0) >= MAX_PER_SOURCE:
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
            new += got or [x for x in old if x["src"] == feed["name"]]
    if not ok:
        sys.exit("모든 출처를 읽지 못했습니다.")
    data = {"updated": now.isoformat(timespec="minutes"), "items": select(new, now)}
    with open(out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print({s: sum(x["s"] == s for x in data["items"]) for s in SECTIONS})


if __name__ == "__main__":
    main(*sys.argv[1:3])
