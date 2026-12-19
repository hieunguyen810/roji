"""Generate a chronological era dataset for the Explore history tab.

Input:  data/explore/topics.json, data/explore/gallery.json
Output: data/explore/history-eras.json (+ optional `era` fields on topics/gallery)

The era list is curated editorial data; the script only attaches content links
so the timeline can be rebuilt reproducibly. Re-running is idempotent.

Usage:
  python scripts/generate_history_dataset.py
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "explore"


# id, nameJa, kana, en, vi, epoch, yearsJa, yearsEn, color, summary[ja,en,vi],
# keyEvents[[ja,en,vi], ...], topicIds, galleryIds
ERAS = [
    ("jomon", "縄文時代", "じょうもんじだい", "Jomon Period", "Thời Jōmon",
     "古代", "約1万4000年前〜紀元前5世紀", "c. 14,000–300 BCE", "#b7845a",
     ("狩りや漁、木の実集めで生活し、土器と竪穴住居を使った時代。",
      "People hunted, fished and gathered nuts, using pottery and pit dwellings.",
      "Thời kỳ con người săn bắt, đánh cá, hái lượm, dùng đồ gốm và nhà hầm."),
     [("土器の使用", "Use of pottery", "Dùng đồ gốm"),
      ("竪穴住居", "Pit dwellings", "Nhà hầm"),
      ("自然との共生", "Living with nature", "Sống hòa hợp với thiên nhiên")],
     ["EX-HIST-00001"], []),

    ("yayoi", "弥生時代", "やよいじだい", "Yayoi Period", "Thời Yayoi",
     "古代", "紀元前5世紀〜紀元後5世紀", "c. 500 BCE–500 CE", "#c99b63",
     ("稲作が伝わり、水田と金属器を使う社会が生まれた。",
      "Rice farming arrived; wet-field agriculture and metal tools spread.",
      "Nghề trồng lúa du nhập; ruộng nước và công cụ kim loại xuất hiện."),
     [("稲作の伝来", "Arrival of rice cultivation", "Kỹ thuật trồng lúa du nhập"),
      ("水田の開拓", "Development of paddy fields", "Khai hoang ruộng lúa"),
      ("金属器の普及", "Spread of metal tools", "Phổ biến công cụ kim loại")],
     ["EX-HIST-00002"], []),

    ("kofun", "古墳時代", "こふんじだい", "Kofun Period", "Thời Kofun",
     "古代", "5世紀〜8世紀初頭", "5th–early 8th century", "#a8849e",
     ("大王が権力を持ち、前方後円墳と埴輪が作られた。",
      "Great rulers held power; keyhole-shaped tombs and haniwa figures were made.",
      "Các đại vương nắm quyền; lăng mô hình chìa khóa và tượng haniwa được tạo."),
     [("前方後円墳", "Keyhole-shaped tombs", "Lăng hình chìa khóa"),
      ("埴輪", "Haniwa clay figures", "Tượng đất haniwa"),
      ("大王の支配", "Rule of the great kings", "Sự cai trị của đại vương")],
     ["EX-HIST-00003"], []),

    ("asuka", "飛鳥時代", "あすかじだい", "Asuka Period", "Thời Asuka",
     "古代", "592年〜710年", "592–710", "#8fa7c4",
     ("仏教が広まり、律令国家の基礎が作られた。",
      "Buddhism spread and the foundations of a centralized state were laid.",
      "Phật giáo lan rộng; nền tảng nhà nước tập quyền được thiết lập."),
     [("仏教の伝来", "Introduction of Buddhism", "Phật giáo du nhập"),
      ("聖徳太子", "Prince Shotoku", "Thái tử Shōtoku"),
      ("律令制", "Ritsuryo system", "Chế độ luật lệnh")],
     ["EX-HIST-00011"], []),

    ("nara", "奈良時代", "ならじだい", "Nara Period", "Thời Nara",
     "古代", "710年〜794年", "710–794", "#9db6a0",
     ("平城京に都が置かれ、唐の文化が取り入れられた。",
      "The capital moved to Heijo-kyo and Tang culture was adopted.",
      "Kinh đô dời到 Heijō-kyō, tiếp thu văn hóa nhà Đường."),
     [("平城京", "Heijo-kyo capital", "Kinh đô Heijō-kyō"),
      ("遣唐使", "Envoys to Tang China", "Sứ giả sang nhà Đường"),
      ("万葉集", "Man'yoshu anthology", "Tập thơ Man'yōshū")],
     ["EX-HIST-00012"], []),

    ("heian", "平安時代", "へいあんじだい", "Heian Period", "Thời Heian",
     "古代", "794年〜1185年", "794–1185", "#c58fb5",
     ("京都に都が移り、和歌や物語など独自の文化が栄えた。",
      "The capital moved to Kyoto; waka poetry and classical literature flourished.",
      "Kinh đô dời về Kyoto; thơ waka và văn học cổ điển phát triển."),
     [("平安京", "Heian-kyo (Kyoto)", "Kinh đô Heian-kyō"),
      ("和歌と物語", "Waka and tales", "Thơ waka và truyện kể"),
      ("貴族文化", "Aristocratic culture", "Văn hóa quý tộc")],
     ["EX-HIST-00004", "EX-HIST-00016"], []),

    ("kamakura", "鎌倉時代", "かまくらじだい", "Kamakura Period", "Thời Kamakura",
     "中世", "1185年〜1333年", "1185–1333", "#d09a7a",
     ("武士が実権を握り、鎌倉に幕府が置かれた。",
      "Warriors took power and a shogunate was established in Kamakura.",
      "Võ sĩ nắm quyền; Mạc phủ được lập ở Kamakura."),
     [("鎌倉幕府", "Kamakura shogunate", "Mạc phủ Kamakura"),
      ("元寇", "Mongol invasions", "Cuộc xâm lược của Mông Cổ"),
      ("武士の台頭", "Rise of the samurai", "Sự trỗi dậy của võ sĩ")],
     ["EX-HIST-00005"], []),

    ("muromachi", "室町時代", "むろまちじだい", "Muromachi Period", "Thời Muromachi",
     "中世", "1336年〜1573年", "1336–1573", "#a99cc0",
     ("禅文化や枯山水が広まり、戦国時代には多くの大名が争った。",
      "Zen culture and dry gardens developed; the Sengoku era saw warring lords.",
      "Văn hóa Thiền và vườn khô phát triển; thời Chiến Quốc có nhiều lãnh chúa tranh đấu."),
     [("禅と枯山水", "Zen and dry gardens", "Thiền và vườn khô"),
      ("戦国時代", "Sengoku (warring states)", "Thời Chiến Quốc"),
      ("商業と都市", "Commerce and cities", "Thương mại và đô thị")],
     ["EX-HIST-00006", "EX-HIST-00013"], ["JP-cobas-66131", "JP-cobas-155416",
                            "JP-cb1-96a73f8e_9f7c_46ff_aa89_a2236d2f34fc",
                            "JP-cb1-fcbc06fd_46da_4594_a810_35dc8f8bfe5b"]),

    ("edo", "江戸時代", "えどじだい", "Edo Period", "Thời Edo",
     "近世", "1603年〜1868年", "1603–1868", "#7fa8bd",
     ("江戸に幕府が置かれ、鎖国政策のもとで文化が成熟した。",
      "The shogunate moved to Edo; culture matured under the closed-country policy.",
      "Mạc phủ đặt ở Edo; văn hóa phát triển dưới chính sách bế quan tỏa cảng."),
     [("鎖国", "Closed country policy", "Chính sách bế quan"),
      ("浮世絵", "Ukiyo-e prints", "Tranh ukiyo-e"),
      ("参勤交代", "Alternate attendance", "Chế độ phiên phiệt luân phiên")],
     ["EX-HIST-00007"], ["JP-dignl-2542938", "JP-miemu02-172618"]),

    ("meiji", "明治時代", "めいじじだい", "Meiji Era", "Thời Meiji",
     "近代", "1868年〜1912年", "1868–1912", "#8f9fc4",
     ("明治維新で近代化が進み、憲法が制定された。",
      "The Meiji Restoration drove modernization and a constitution was enacted.",
      "Cải cách Minh Trị thúc đẩy hiện đại hóa; hiến pháp được ban hành."),
     [("明治維新", "Meiji Restoration", "Cải cách Minh Trị"),
      ("近代化", "Modernization", "Hiện đại hóa"),
      ("憲法発布", "Promulgation of the constitution", "Ban hành hiến pháp")],
     ["EX-HIST-00008"], ["JP-arc_nishikie-arcUP4955", "JP-cobas-124524",
                            "JP-michi-D0004990962_00000", "JP-michi-D0004500016_00000",
                            "JP-fcm_db-696751"]),

    ("taisho", "大正時代", "たいしょうじだい", "Taisho Era", "Thời Taishō",
     "近代", "1912年〜1926年", "1912–1926", "#a7bcc4",
     ("民主主義の機運が高まり、都市生活が変わった。",
      "Democratic movements grew and urban life changed.",
      "Phong trào dân chủ phát triển; đời sống đô thị thay đổi."),
     [("大正デモクラシー", "Taisho Democracy", "Dân chủ Taishō"),
      ("都市文化", "Urban culture", "Văn hóa đô thị")],
     ["EX-HIST-00014", "EX-HIST-00015"], []),

    ("wwii", "第二次世界大戦", "だいにじせかいたいせん", "World War II", "Chiến tranh thế giới thứ hai",
     "近代", "1931年〜1945年", "1931–1945", "#b58a8a",
     ("戦争が拡大し、日本は1945年に無条件降伏した。",
      "The war expanded and Japan surrendered unconditionally in 1945.",
      "Chiến tranh lan rộng; Nhật Bản đầu hàng vô điều kiện năm 1945."),
     [("太平洋戦争", "Pacific War", "Chiến tranh Thái Bình Dương"),
      ("原子爆弾", "Atomic bombs", "Bom nguyên tử"),
      ("無条件降伏", "Unconditional surrender", "Đầu hàng vô điều kiện")],
     ["EX-HIST-00009"], []),

    ("postwar", "戦後・高度経済成長", "せんご・こうどけいざいせいちょう", "Postwar & High-Growth Era", "Thời hậu chiến và tăng trưởng cao",
     "現代", "1945年〜1973年", "1945–1973", "#8bb59a",
     ("復興から高度経済成長へ。新幹線や家電が広まった。",
      "From reconstruction to rapid growth; shinkansen and home appliances spread.",
      "Từ tái thiết đến tăng trưởng nhanh; shinkansen và đồ điện gia dụng phổ biến."),
     [("復興", "Reconstruction", "Tái thiết"),
      ("高度経済成長", "High economic growth", "Tăng trưởng kinh tế cao"),
      ("新幹線", "Shinkansen", "Đường sắt cao tốc")],
     ["EX-HIST-00010", "EX-HIST-00017", "EX-HIST-00018", "EX-HIST-00019", "EX-HIST-00020"], []),
]


def write_json(path: Path, payload: dict) -> None:
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"  wrote {path.relative_to(ROOT)} ({path.stat().st_size // 1024} KB)")


def main() -> None:
    eras = []
    for (eid, ja, kana, en, vi, epoch, years_ja, years_en, color,
         summary, events, topic_ids, gallery_ids) in ERAS:
        eras.append({
            "id": eid, "nameJa": ja, "nameKana": kana,
            "name": {"en": en, "vi": vi},
            "epoch": epoch, "yearsJa": years_ja,
            "years": {"en": years_en, "vi": years_en},
            "color": color,
            "summary": {"ja": summary[0], "en": summary[1], "vi": summary[2]},
            "keyEvents": [
                {"ja": e[0], "en": e[1], "vi": e[2]} for e in events
            ],
            "topicIds": topic_ids, "galleryIds": gallery_ids,
            "grade": "小学6年",
        })

    write_json(OUT / "history-eras.json", {
        "metadata": {
            "name": "Roji History Eras",
            "description": "Chronological timeline of Japanese history for the Explore tab.",
            "count": len(eras),
            "epochs": ["古代", "中世", "近世", "近代", "現代"],
            "sources": ["Curated editorial content for Roji; linked content from topics.json / gallery.json"],
        },
        "eras": eras,
    })

    topic_path = OUT / "topics.json"
    gallery_path = OUT / "gallery.json"
    topics = json.load(open(topic_path, encoding="utf-8"))
    gallery = json.load(open(gallery_path, encoding="utf-8"))

    era_by_topic = {t: e["id"] for e in eras for t in e["topicIds"]}
    era_by_gallery = {g: e["id"] for e in eras for g in e["galleryIds"]}
    for t in topics["topics"]:
        if t["id"] in era_by_topic:
            t["era"] = era_by_topic[t["id"]]
        t["audience"] = {"grade": "小学6年"}
    for g in gallery["items"]:
        if g["id"] in era_by_gallery:
            g["era"] = era_by_gallery[g["id"]]

    write_json(topic_path, topics)
    write_json(gallery_path, gallery)


if __name__ == "__main__":
    main()
