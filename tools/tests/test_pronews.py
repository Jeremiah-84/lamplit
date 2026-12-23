import os
import sys
import unittest
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import pronews as p

NOW = datetime(2026, 12, 22, 9, 0, tzinfo=p.KST)
MED = {"name": "가", "section": "med", "url": ""}


def rss(*items):
    return ("<rss><channel><title>x</title>" + "".join(
        f"<item><title><![CDATA[{t}]]></title><link>{u}</link><pubDate>{d}</pubDate></item>" for t, u, d in items
    ) + "</channel></rss>").encode()


class T(unittest.TestCase):
    def test_rss_dates_and_ai_routing(self):
        r = p.parse_feed(rss(("수가 협상 &amp; 결과", "https://a/1", "2026-12-21 10:00:00"),
                             ("AI 판독 급여", "https://a/2", "Mon, 21 Dec 2026 01:00:00 GMT")), MED, NOW)
        self.assertEqual([(x["t"], x["s"], x["d"]) for x in r],
                         [("수가 협상 & 결과", "med", "2026-12-21T10:00+09:00"),
                          ("AI 판독 급여", "ai", "2026-12-21T10:00+09:00")])

    def test_drops_notices_bad_links_and_undated(self):
        r = p.parse_feed(rss(("[부고] 홍길동", "https://a/1", "2026-12-21"), ("정상", "javascript:alert(1)", "2026-12-21"),
                             ("날짜 없음", "https://a/3", ""), ("오늘의 추천주", "https://a/4", "2026-12-21")), MED, NOW)
        self.assertEqual(r, [])

    def test_ai_only_and_word_boundary(self):
        r = p.parse_feed(rss(("Pain in AIDS", "https://a/1", "2026-12-21"), ("Machine learning for EEG", "https://a/2", "2026-12-21")),
                         {**MED, "section": "ai", "ai_only": True}, NOW)
        self.assertEqual([x["u"] for x in r], ["https://a/2"])

    def test_atom_and_rdf(self):
        atom = b'<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>A</title><link rel="self" href="https://x/s"/><link href="https://x/1"/><updated>2026-12-20T00:00:00Z</updated></entry></feed>'
        rdf = b'<rdf:RDF xmlns:rdf="r" xmlns="http://purl.org/rss/1.0/" xmlns:dc="d"><item><title>B</title><link>https://x/2</link><dc:date>2026-12-20</dc:date></item></rdf:RDF>'
        self.assertEqual(p.parse_feed(atom, MED, NOW)[0]["u"], "https://x/1")
        self.assertEqual(p.parse_feed(rdf, MED, NOW)[0]["d"], "2026-12-20T00:00+09:00")

    def test_brief(self):
        self.assertEqual(p.brief("[히트뉴스=김 기자] 용량을 3.5배 늘렸다.회사는 \"문제없다\"고 했다.이번 변경은 임상 1상 용"),
                         '용량을 3.5배 늘렸다. 회사는 "문제없다"고 했다.')
        self.assertEqual(p.brief("하나다. 둘이다. 셋이다. 넷이다."), "하나다. 둘이다. 셋이다.")
        self.assertEqual(p.brief("신주 발행에 따른 기존 주주의 지분가치 희석을 방지하기 위한 .."), "신주 발행에 따른 기존 주주의 지분가치 희석을 방지하기 위한…")
        self.assertEqual(p.brief("npj Digital Medicine, Published online: 21 December 2026; doi:10.1038/x"), "")
        self.assertEqual(p.brief("목표주가를 올렸다.", stock=True), "")

    def test_drop_empty(self):
        L = [{"s": "pol", "u": i, "x": "" if i in (0, 5, 6) else "요약", "n": 2 if i == 0 else 1} for i in range(7)]
        self.assertEqual([x["u"] for x in p.drop_empty(L)], [0, 1, 2, 3, 4])   # 화제 기사(0)는 요약이 없어도 남는다
        self.assertEqual(len(p.drop_empty(L[5:])), 2)                           # 너무 적어지면 빼지 않는다

    def test_photo_and_donation_dropped(self):
        r = p.parse_feed(rss(("이재도 레이업 [MK포토]", "https://a/1", "2026-12-21"), ("성금 250억 기탁", "https://a/2", "2026-12-21"), ("법안 국회 전달", "https://a/3", "2026-12-21")), MED, NOW)
        self.assertEqual([x["u"] for x in r], ["https://a/3"])

    def test_og(self):
        h = '<meta property="og:description" content="AI > 사람, 서울아산병원 등 3곳서 임상연구 &quot;비교 평가&quot; 진행" />'.encode()
        self.assertEqual(p.brief(p.og(h), "AI > 사람"), '서울아산병원 등 3곳서 임상연구 "비교 평가" 진행…')
        self.assertEqual(p.brief("유전자 검사株 급등, 오현아 기자, 증권", "유전자 검사株 급등"), "")

    def test_entity_feed_refused(self):
        with self.assertRaises(ValueError):
            p.parse_feed(b'<!DOCTYPE r [<!ENTITY a "b">]><rss/>', MED, NOW)

    def test_stock_drops_trade_calls(self):
        r = p.parse_feed(rss(("삼성전자 목표가 상향", "https://a/1", "2026-12-21"), ("코스피 상승 마감", "https://a/2", "2026-12-21"), ('"위성통신 주목"-IBK', "https://a/3", "2026-12-21")),
                         {**MED, "section": "stock"}, NOW)
        self.assertEqual([x["u"] for x in r], ["https://a/2"])

    def test_select(self):
        def x(t, u, src, d="2026-12-21T10:00+09:00", **k):
            return {"s": "med", "t": t, "u": u, "src": src, "d": d, **k}
        filler = [x(w, f"f{i}", "다") for i, w in enumerate(["독감 유행", "전공의 모집", "간호법 시행", "치매 국가책임"])]
        r = p.select([x("미세먼지 예보로 응급의료비 1000억 절감", "u1", "가"), x("미세먼지 예보 효과, 응급의료비 1000억 줄여", "u2", "나"),
                      x("병원 당직 휴식 실태", "u3", "가"), x("병원 당직 휴식 실태", "u3", "가", hot=6),
                      x("오래된 인기 글", "u4", "가", "2026-12-10T10:00+09:00", hot=6)] + filler, NOW)
        u = [i["u"] for i in r]
        self.assertEqual(set(u[:2]) - {"u1", "u2", "u3"}, set())   # 화제 두 건이 맨 앞
        self.assertEqual(sum(i["n"] == 2 for i in r), 1)            # 같은 소식은 하나로
        self.assertEqual(len({"u1", "u2"} & set(u)), 1)
        self.assertNotIn("u4", u)
        self.assertEqual(u.count("u3"), 1)

    def test_one_source_cannot_fill(self):
        pool = [{"s": "med", "t": f"{w} 소식", "u": w, "src": "가", "d": "2026-12-21T10:00+09:00", "hot": 3}
                for w in "감기 두통 수면 치매 간염 당뇨 비만 골절 천식 중풍".split()]
        self.assertEqual(len(p.select(pool, NOW)), p.MAX_PER_SOURCE)
        self.assertEqual(len(p.select([{**x, "s": "pol"} for x in pool], NOW)), 3)


if __name__ == "__main__":
    unittest.main()
