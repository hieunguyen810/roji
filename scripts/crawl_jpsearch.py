"""Crawl item metadata from Japan Search (jpsearch.go.jp) for Roji explore gallery.

Output: data/explore/jpsearch_raw.json
"""
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "explore" / "jpsearch_raw.json"

BASE = "https://jpsearch.go.jp/api/item/search/jps-cross"

QUERIES = {
    "history": ["日本史", "歴史 古文書", "戦国", "江戸時代", "明治"],
    "geography": ["地図 日本", "名所 風景", "富士山", "京都", "北海道"],
    "literature": ["文学", "俳句", "和歌", "物語", "小説"],
}

PER_QUERY = 15
SLEEP = 0.6


def fetch(keyword, size=PER_QUERY):
    params = {"keyword": keyword, "size": str(size)}
    url = BASE + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": "Roji-crawler/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp)


def main():
    seen = set()
    items = []
    for category, keywords in QUERIES.items():
        for kw in keywords:
            try:
                data = fetch(kw, PER_QUERY)
            except Exception as e:
                print("error", kw, e)
                continue
            for it in data.get("list", []):
                c = it.get("common", {})
                iid = c.get("id") or it.get("id")
                if not iid or iid in seen:
                    continue
                # require at least a title and (image or description)
                title = c.get("title")
                if not title:
                    continue
                thumbs = c.get("thumbnailUrl") or []
                contents = c.get("contentsUrl") or []
                desc = None
                # description may be in db-specific fields; try common 'description'
                desc = c.get("description")
                if not thumbs and not contents and not desc:
                    continue
                seen.add(iid)
                record = {
                    "id": iid,
                    "category": category,
                    "keyword": kw,
                    "title": title,
                    "titleYomi": c.get("titleYomi"),
                    "contributor": c.get("contributor"),
                    "temporal": c.get("temporal"),
                    "location": c.get("location"),
                    "thumbnailUrl": thumbs,
                    "contentsUrl": contents,
                    "linkUrl": c.get("linkUrl"),
                    "database": c.get("database"),
                    "rights": c.get("contentsRightsType") or c.get("rights"),
                    "description": desc,
                }
                items.append(record)
            print(f"{category} / {kw}: +{len(data.get('list', []))} (total {len(items)})")
            time.sleep(SLEEP)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump({"count": len(items), "items": items}, f, ensure_ascii=False, indent=2)
    print("wrote", len(items), "items to", OUT)


if __name__ == "__main__":
    main()
