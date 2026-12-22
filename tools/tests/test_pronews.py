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

    def test_entity_feed_refused(self):
        with self.assertRaises(ValueError):
            p.parse_feed(b'<!DOCTYPE r [<!ENTITY a "b">]><rss/>', MED, NOW)

    def test_merge(self):
        x = lambda t, u, d: {"s": "med", "t": t, "u": u, "src": "가", "d": d}
        r = p.merge([x("새 글", "u1", "2026-12-21T10:00+09:00")],
                    [x("새 글!", "u2", "2026-12-20T10:00+09:00"), x("옛 글", "u3", "2026-10-01T10:00+09:00"),
                     x("지난 글", "u4", "2026-12-19T10:00+09:00")], NOW)
        self.assertEqual([i["u"] for i in r], ["u1", "u4"])


if __name__ == "__main__":
    unittest.main()
