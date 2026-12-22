#!/usr/bin/env python3
"""의료진 소식: 공개 RSS에서 제목·출처·날짜·원문 주소만 모아 JSON 하나로 만든다.

실행: python3 tools/pronews.py <내보낼 파일> [이전 파일]
- 출처 목록은 tools/pronews_feeds.json. 기사 본문·요약·사진은 저장하지 않는다.
- 어떤 출처가 실패하면 그 출처의 지난 항목을 그대로 둔다. 모두 실패하면 오류로 끝난다.
"""
import html
import json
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
KEEP_DAYS = 30
MAX_PER_SECTION = 80
MAX_PER_SOURCE = 25
MAX_BYTES = 5_000_000
SECTIONS = ("med", "ai", "stock")

# 인사·부고 같은 알림과, 투자 권유로 읽힐 수 있는 제목은 뺀다.
DROP = re.compile(r"부고|\[인사\]|\[동정\]|\[모집\]|\[포토\]|\[광고\]|추천주|급등주|리딩방|무료 ?추천|매수 ?추천")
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


def merge(new, old, now):
    """새 항목 + 이전 항목 → 중복·오래된 것 제거, 최신순"""
    since = (now - timedelta(days=KEEP_DAYS)).isoformat()
    seen_u, seen_t, count, items = set(), set(), {}, []
    for x in sorted(new + old, key=lambda x: x["d"], reverse=True):
        key = re.sub(r"[\W_]+", "", x["t"]).lower()
        if x["d"] < since or x["u"] in seen_u or key in seen_t:
            continue
        seen_u.add(x["u"])
        seen_t.add(key)
        a, b = (x["s"], x["src"]), x["s"]
        if count.get(a, 0) >= MAX_PER_SOURCE or count.get(b, 0) >= MAX_PER_SECTION:
            continue
        count[a] = count.get(a, 0) + 1
        count[b] = count.get(b, 0) + 1
        items.append(x)
    return items


def main(out, prev=None):
    now = datetime.now(KST)
    feeds = json.load(open(os.path.join(HERE, "pronews_feeds.json"), encoding="utf-8"))
    old = []
    if prev and os.path.exists(prev):
        names = {f["name"] for f in feeds}
        old = [x for x in json.load(open(prev, encoding="utf-8")).get("items", []) if x["src"] in names]

    def one(feed):
        try:
            return feed, parse_feed(fetch(feed["url"]), feed, now), None
        except Exception as ex:  # 한 곳의 문제로 전체가 멈추지 않게
            return feed, [], ex

    new, ok = [], 0
    with ThreadPoolExecutor(8) as pool:
        for feed, got, ex in pool.map(one, feeds):
            print(f"{'실패' if ex else 'ok':4} {feed['name']} {len(got)}건 {ex or ''}")
            ok += not ex
            new += got
    if not ok:
        sys.exit("모든 출처를 읽지 못했습니다.")
    data = {"updated": now.isoformat(timespec="minutes"), "items": merge(new, old, now)}
    with open(out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print({s: sum(x["s"] == s for x in data["items"]) for s in SECTIONS})


if __name__ == "__main__":
    main(*sys.argv[1:3])
