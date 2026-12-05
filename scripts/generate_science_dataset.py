"""Generate the elementary science (理科) dataset for the Explore topics tab.

Input:  curated unit definitions in this file
Output: data/explore/science-units.json

Each unit follows the Japanese elementary science loop:
  問い (inquiry question) -> 観察・実験 -> 考察 (check questions + hints)

Usage:
  python scripts/generate_science_dataset.py
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "explore" / "science-units.json"


def T(ja: str, en: str, vi: str) -> dict:
    return {"ja": ja, "en": en, "vi": vi}


def C(term: str, kana: str, en: str, vi: str, note: str) -> dict:
    return {"termJa": term, "kana": kana, "term": {"en": en, "vi": vi}, "noteJa": note}


def Q(ja: str, en: str, vi: str, choices: list[tuple[str, str, str]], answer: int,
      hint: tuple[str, str, str]) -> dict:
    return {
        "q": T(ja, en, vi),
        "choices": [T(*c) for c in choices],
        "answer": answer,
        "hint": T(*hint),
    }


UNITS = [
    {
        "id": "plant-reproduction", "grade": "小学5年", "field": "生物", "diagramId": "flower",
        "nameJa": "植物の受精と種子", "nameKana": "しょくぶつのじゅせいとたね",
        "name": {"en": "Plant Reproduction and Seeds", "vi": "Sinh sản và hạt của thực vật"},
        "description": T("花のめしべとおしべのはたらきを調べ、種ができるまでを追う単元。",
                         "Trace how pollination leads to seed formation, from pistil and stamen to the ovary.",
                         "Tìm hiểu vai trò của nhụy và nhị, quá trình thụ phấn tạo hạt."),
        "question": T("花はどうやって種になるの？", "How does a flower become a seed?", "Hoa trở thành hạt như thế nào?"),
        "concepts": [
            C("めしべ", "めしべ", "pistil", "nhụy", "花の中心にあり、先に花粉がつく。"),
            C("おしべ", "おしべ", "stamen", "nhị", "花粉を作る部分。"),
            C("子房", "しぼう", "ovary", "bầu noãn", "めしべの下のふくらんだ部分。種はここで育つ。"),
            C("受精", "じゅせい", "fertilization", "thụ tinh", "花粉と胚珠が結びつくこと。"),
        ],
        "observe": [
            T("花をじょうぶに取り、がくと花びらを観察する。", "Carefully pick a flower and observe its sepals and petals.", "Hái một bông hoa, quan sát đài và cánh hoa."),
            T("めしべの先に白い粉（花粉）がついているか調べる。", "Check whether pollen sticks to the tip of the pistil.", "Kiểm tra phấn hoa có dính trên đầu nhụy không."),
            T("おしべの花粉をめしべの先に軽くつける。", "Gently brush stamen pollen onto the pistil tip.", "Chạm nhẹ phấn hoa từ nhị vào đầu nhụy."),
            T("数日後、子房がふくらんで種になる様子を記録する。", "Record how the ovary swells and becomes a seed over several days.", "Ghi lại sự phát triển của bầu noãn thành hạt sau vài ngày."),
        ],
        "check": [
            Q("花粉がつくのは花のどの部分？", "Which part of the flower receives pollen?",
              "Phấn hoa dính vào bộ phận nào của hoa?",
              [("めしべの先", "tip of the pistil", "đầu nhụy"), ("花びら", "petal", "cánh hoa"), ("根", "root", "rễ")],
              0, ("めしべの先は少し粘り気があって、花粉がつきやすいよ。",
                  "The pistil tip is slightly sticky, so pollen attaches easily.",
                  "Đầu nhụy hơi dính nên phấn hoa dễ bám.")),
            Q("種ができる場所はどこ？", "Where does the seed form?", "Hạt hình thành ở đâu?",
              [("子房の中", "inside the ovary", "trong bầu noãn"), ("花びら", "petal", "cánh hoa"), ("葉", "leaf", "lá")],
              0, ("花の中心のめしべの下、子房の中で種が育つよ。",
                  "The seed grows inside the ovary, below the pistil at the flower's centre.",
                  "Hạt phát triển trong bầu noãn, dưới nhụy ở giữa hoa.")),
        ],
        "topicIds": [], "galleryIds": [],
    },
    {
        "id": "animal-body", "grade": "小学5年", "field": "生物", "diagramId": None,
        "nameJa": "動物のからだと環境", "nameKana": "どうぶつのからだとかんきょう",
        "name": {"en": "Animal Bodies and Their Environment", "vi": "Cơ thể động vật và môi trường"},
        "description": T("動物のからだの形や感覚が、暮らす場所と食べものにどう関係するかを調べる。",
                         "Examine how an animal's shape and senses relate to where it lives and what it eats.",
                         "Tìm hiểu hình dáng và giác quan của động vật liên quan thế nào đến nơi sống và thức ăn."),
        "question": T("動物のからだは、暮らし方に合わせてどう変わっているの？",
                      "How do animals' bodies change to fit their way of life?",
                      "Cơ thể động vật thay đổi thế nào để phù hợp với cách sống?"),
        "concepts": [
            C("適応", "てきおう", "adaptation", "thích nghi", "暮らしに合ったからだの形や習性。"),
            C("えら", "えら", "gills", "mang", "魚が水中で酸素を取り込む器官。"),
            C("肺", "はい", "lungs", "phổi", "陸上動物が空気中の酸素を取り込む器官。"),
            C("五感", "ごかん", "five senses", "năm giác quan", "視覚・聴覚・嗅覚・味覚・触覚。"),
        ],
        "observe": [
            T("鳥のくちばしの形を3種類比べる。", "Compare the beaks of three kinds of birds.", "So sánh mỏ của ba loại chim."),
            T("魚のえらと陸上動物の肺を比べる。", "Compare fish gills with the lungs of land animals.", "So sánh mang cá với phổi của động vật trên cạn."),
            T("自分の五感で得られる情報をリストにする。", "List information you get through your five senses.", "Liệt kê thông tin nhận được qua năm giác quan."),
            T("からだの形と暮らしの関係をまとめる。", "Summarise how body shape relates to lifestyle.", "Tóm tắt mối liên hệ giữa hình dáng cơ thể và cách sống."),
        ],
        "check": [
            Q("魚が水中で酸素をとる器官は？", "Which organ do fish use to take oxygen in water?",
              "Cá dùng cơ quan nào để lấy oxy trong nước?",
              [("えら", "gills", "mang"), ("肺", "lungs", "phổi"), ("皮膚", "skin", "da")],
              0, ("魚はえらで水中の酸素を取り出しているよ。", "Fish extract dissolved oxygen through their gills.", "Cá lấy oxy hòa tan qua mang.")),
            Q("細く長いくちばしは、何に向いている？", "What is a long, thin beak good for?",
              "Mỏ dài và mảnh phù hợp với việc gì?",
              [("泥の中の虫をつかまえる", "catching worms in mud", "bắt sâu trong bùn"),
               ("種を割る", "cracking seeds", "bẻ hạt"), ("肉を切る", "cutting meat", "cắt thịt")],
              0, ("シギなどは細いくちばしで泥の中の小さな生き物をつかまえるよ。",
                  "Sandpipers use thin beaks to pick small creatures out of mud.",
                  "Dên biển dùng mỏ mảnh để bắt sinh vật nhỏ trong bùn.")),
        ],
        "topicIds": [], "galleryIds": [],
    },
    {
        "id": "light", "grade": "小学5年", "field": "物理", "diagramId": None,
        "nameJa": "光の性質", "nameKana": "ひかりのせいしつ",
        "name": {"en": "Properties of Light", "vi": "Tính chất của ánh sáng"},
        "description": T("光の直進・反射・屈折を調べ、影や見え方の不思議を考える。",
                         "Investigate straight-line travel, reflection and refraction, and explain shadows and appearances.",
                         "Tìm hiểu sự truyền thẳng, phản xạ và khúc xạ của ánh sáng."),
        "question": T("光はどんなふうに進むの？", "How does light travel?", "Ánh sáng truyền đi như thế nào?"),
        "concepts": [
            C("直進", "ちょくしん", "rectilinear propagation", "truyền thẳng", "光は同じ向きにまっすぐ進む。"),
            C("反射", "はんしゃ", "reflection", "phản xạ", "物体に当たった光が戻ってくること。"),
            C("屈折", "くっせつ", "refraction", "khúc xạ", "空気と水などで光の向きが変わること。"),
            C("影", "かげ", "shadow", "bóng", "光が遮られてできる暗い部分。"),
        ],
        "observe": [
            T("暗い部屋で懐中電灯の光を紙に当てる。", "Shine a torch on paper in a dark room.", "Chiếu đèn pin vào giấy trong phòng tối."),
            T("鏡に光を当てて、向きが変わることを見る。", "Shine light on a mirror and watch it change direction.", "Chiếu sáng vào gương và quan sát hướng đổi."),
            T("水を入れたコップに鉛筆を入れて見え方を比べる。", "Put a pencil in a glass of water and compare how it looks.", "Đặt bút chì vào cốc nước và so sánh cách nhìn."),
            T("光の進み方を矢印で図に書く。", "Draw arrows to show how the light travelled.", "Vẽ mũi tên thể hiện đường đi của ánh sáng."),
        ],
        "check": [
            Q("光が物体に当たって戻ってくることを何という？", "What is light bouncing back called?",
              "Ánh sáng bật lại khi chạm vật gọi là gì?",
              [("反射", "reflection", "phản xạ"), ("屈折", "refraction", "khúc xạ"), ("直進", "straight travel", "truyền thẳng")],
              0, ("鏡や水面で光が跳ね返るのが反射だよ。", "Light bouncing off a mirror or water is reflection.", "Ánh sáng bật lại trên gương hoặc mặt nước là phản xạ.")),
            Q("水の中の鉛筆が曲がって見えるのはなぜ？", "Why does a pencil in water look bent?",
              "Vì sao bút chì trong nước trông bị gãy?",
              [("光が屈折するから", "light refracts", "ánh sáng bị khúc xạ"),
               ("光が消えるから", "light disappears", "ánh sáng biến mất"),
               ("鉛筆が本当に曲がるから", "the pencil really bends", "bút chì thật sự bị cong")],
              0, ("空気と水の境で光の向きが変わるため、曲がって見えるよ。",
                  "Light changes direction at the air–water boundary, so it looks bent.",
                  "Ánh sáng đổi hướng ở ranh giới không khí–nước nên trông bút bị gãy.")),
        ],
        "topicIds": [], "galleryIds": [],
    },
    {
        "id": "sound", "grade": "小学5年", "field": "物理", "diagramId": None,
        "nameJa": "音の性質", "nameKana": "おとのせいしつ",
        "name": {"en": "Properties of Sound", "vi": "Tính chất của âm thanh"},
        "description": T("音が振動で生まれ、空気などを伝わって届くことを実験で確かめる。",
                         "Use experiments to show that sound comes from vibration and travels through air and solids.",
                         "Thực nghiệm chứng minh âm thanh phát sinh từ dao động và truyền qua không khí."),
        "question": T("音はどうやって伝わるの？", "How does sound travel?", "Âm thanh truyền đi như thế nào?"),
        "concepts": [
            C("振動", "しんどう", "vibration", "dao động", "物体が小さく繰り返し動くこと。"),
            C("音の高さ", "おとのたかさ", "pitch", "độ cao của âm", "振動の速さで決まる。"),
            C("音量", "おんりょう", "volume", "độ to", "振動の大きさで決まる。"),
            C("伝播", "でんぱ", "propagation", "sự truyền", "音が周りへ広がっていくこと。"),
        ],
        "observe": [
            T("ピアノやギターの弦を弾き、振動を見る。", "Pluck a piano or guitar string and watch it vibrate.", "Gảy dây đàn và quan sát sự dao động."),
            T("コップに水を入れ、指でこすって音を出す。", "Rub a wet finger around a glass rim to make a sound.", "Dùng ngón tay ướt chà miệng ly để tạo âm."),
            T("糸電話で音が伝わることを確かめる。", "Use a string telephone to show sound travelling.", "Dùng điện thoại dây để kiểm tra âm truyền đi."),
            T("高い音と低い音の違いを振動の速さと結びつける。", "Relate high and low sounds to speed of vibration.", "Liên hệ âm cao/thấp với tốc độ dao động."),
        ],
        "check": [
            Q("音のもとは何？", "What produces sound?", "Nguồn gốc của âm thanh là gì?",
              [("振動", "vibration", "dao động"), ("光", "light", "ánh sáng"), ("熱", "heat", "nhiệt")],
              0, ("物体が振動すると周りの空気も揺れて音になるよ。",
                  "A vibrating object shakes the surrounding air, making sound.",
                  "Vật dao động làm không khí rung và tạo ra âm thanh.")),
            Q("振動が速くなると音はどうなる？", "What happens when vibration gets faster?",
              "Dao động nhanh hơn thì âm thanh thế nào?",
              [("高くなる", "it gets higher", "cao hơn"), ("低くなる", "it gets lower", "thấp hơn"), ("大きくなる", "it gets louder", "to hơn")],
              0, ("1秒間の振動数が多いほど高い音になるよ。",
                  "More vibrations per second make a higher pitch.",
                  "Dao động nhiều lần mỗi giây tạo cao độ cao hơn.")),
        ],
        "topicIds": [], "galleryIds": [],
    },
    {
        "id": "moon-sun", "grade": "小学5年", "field": "宇宙", "diagramId": "moon",
        "nameJa": "月と太陽", "nameKana": "つきとたいよう",
        "name": {"en": "The Moon and the Sun", "vi": "Mặt trăng và Mặt trời"},
        "description": T("月の満ち欠けを観察し、太陽の光の反射と月の公転で説明する。",
                         "Observe the phases of the Moon and explain them by reflected sunlight and orbit.",
                         "Quan sát các pha của Mặt trăng và giải thích bằng ánh sáng phản xạ và quỹ đạo."),
        "question": T("月の形はなぜ毎日変わるの？", "Why does the Moon look different each day?",
                      "Vì sao Mặt trăng trông khác mỗi ngày?"),
        "concepts": [
            C("満ち欠け", "みちかけ", "phases of the Moon", "các pha của Mặt trăng", "月の見え方が変わること。"),
            C("反射", "はんしゃ", "reflection", "phản xạ", "月は太陽の光を反射して光る。"),
            C("公転", "こうてん", "revolution", "quỹ đạo", "月が地球のまわりを回ること。"),
            C("新月", "しんげつ", "new moon", "trăng mới", "月が太陽と地球の間にあるとき。"),
        ],
        "observe": [
            T("8日間、同じ時間に月の形をスケッチする。", "Sketch the Moon at the same time for eight days.", "Vẽ Mặt trăng vào cùng một giờ trong tám ngày."),
            T("球と懐中電灯で太陽・地球・月の関係を再現する。", "Model Sun–Earth–Moon with a ball and torch.", "Mô phỏng Mặt trời–Trái Đất–Mặt trăng bằng bóng và đèn."),
            T("月が太陽の光を反射して光ることを確認する。", "Confirm that the Moon shines by reflected sunlight.", "Kiểm tra Mặt trăng sáng do phản xạ ánh sáng Mặt trời."),
            T("満月と新月の位置を図にまとめる。", "Draw the positions of full moon and new moon.", "Vẽ vị trí trăng tròn và trăng mới."),
        ],
        "check": [
            Q("月が光って見える理由は？", "Why does the Moon appear to shine?", "Vì sao Mặt trăng trông sáng?",
              [("太陽の光を反射している", "it reflects sunlight", "phản xạ ánh sáng Mặt trời"),
               ("自分で光っている", "it makes its own light", "tự phát sáng"),
               ("地球の光を受けている", "it receives light from Earth", "nhận sáng từ Trái Đất")],
              0, ("月は自分では光らず、太陽の光を反射しているよ。",
                  "The Moon does not glow on its own; it reflects sunlight.",
                  "Mặt trăng không tự phát sáng mà phản xạ ánh sáng Mặt trời.")),
            Q("月が地球のまわりを一周するのは約何日？", "About how long is one Moon orbit?",
              "Mặt trăng đi hết một vòng quanh Trái Đất trong bao lâu?",
              [("約27日", "about 27 days", "khoảng 27 ngày"), ("約7日", "about 7 days", "khoảng 7 ngày"), ("約365日", "about 365 days", "khoảng 365 ngày")],
              0, ("月は約27日かけて地球のまわりを一周するよ。",
                  "The Moon takes about 27 days to orbit Earth.",
                  "Mặt trăng mất khoảng 27 ngày để đi một vòng quanh Trái Đất.")),
        ],
        "topicIds": [], "galleryIds": [],
    },
    {
        "id": "solutions-combustion", "grade": "小学5年", "field": "化学", "diagramId": "combustion",
        "nameJa": "水溶液と燃焼", "nameKana": "すいようえきとねんしょう",
        "name": {"en": "Solutions and Combustion", "vi": "Dung dịch và sự cháy"},
        "description": T("ものが溶けることと燃えることを、酸素や二酸化炭素の視点から調べる。",
                         "Study dissolving and burning through the roles of oxygen and carbon dioxide.",
                         "Tìm hiểu hòa tan và cháy qua vai trò của oxy và carbon dioxide."),
        "question": T("ものが燃えるとき、何が起きているの？", "What happens when something burns?",
                      "Chuyện gì xảy ra khi vật cháy?"),
        "concepts": [
            C("酸素", "さんそ", "oxygen", "oxy", "燃焼を支える気体。"),
            C("二酸化炭素", "にさんかたんそ", "carbon dioxide", "carbon dioxide", "燃焼で多く生じる気体。"),
            C("燃焼", "ねんしょう", "combustion", "sự cháy", "酸素と結びついて熱と光を出すこと。"),
            C("水溶液", "すいようえき", "aqueous solution", "dung dịch nước", "物質が水に溶けたもの。"),
        ],
        "observe": [
            T("ロウソクをガラス瓶で覆い、火が消えるまで見る。", "Cover a candle with a jar and watch the flame go out.", "Úp bình thủy tinh lên nến và xem ngọn lửa tắt."),
            T("燃えた後の気体を石灰水で調べる。", "Test the gas after burning with limewater.", "Thử khí sau khi cháy bằng nước vôi trong."),
            T("塩や砂糖を水に溶かして違いを比べる。", "Dissolve salt and sugar in water and compare.", "Hòa muối và đường vào nước rồi so sánh."),
            T("燃えるために必要なものをまとめる。", "Summarise what is needed for burning.", "Tóm tắt điều kiện cần để cháy."),
        ],
        "check": [
            Q("燃焼に必要な気体は？", "Which gas is needed for burning?", "Khí nào cần cho sự cháy?",
              [("酸素", "oxygen", "oxy"), ("窒素", "nitrogen", "nitơ"), ("二酸化炭素", "carbon dioxide", "carbon dioxide")],
              0, ("酸素がなければ火は続かないよ。", "A flame cannot continue without oxygen.", "Không có oxy thì lửa không cháy tiếp.")),
            Q("燃えた後に多くできる気体は？", "Which gas is produced in large amounts by burning?",
              "Khí nào tạo ra nhiều sau khi cháy?",
              [("二酸化炭素", "carbon dioxide", "carbon dioxide"), ("酸素", "oxygen", "oxy"), ("水素", "hydrogen", "hydro")],
              0, ("木炭やロウソクが燃えると二酸化炭素ができるよ。",
                  "Burning charcoal or wax produces carbon dioxide.",
                  "Than hoặc sáp cháy tạo ra carbon dioxide.")),
        ],
        "topicIds": [], "galleryIds": [],
    },
    {
        "id": "plants-environment", "grade": "小学6年", "field": "生物", "diagramId": None,
        "nameJa": "植物と環境", "nameKana": "しょくぶつとかんきょう",
        "name": {"en": "Plants and Their Environment", "vi": "Thực vật và môi trường"},
        "description": T("光合成・蒸散・葉の並びなど、植物が環境に適応する仕組みを調べる。",
                         "Investigate photosynthesis, transpiration and leaf arrangement as plant adaptations.",
                         "Tìm hiểu quang hợp, thoát hơi nước và cách xếp lá như sự thích nghi của thực vật."),
        "question": T("植物は環境に合わせてどんな工夫をしているの？",
                      "How do plants adapt to their environment?",
                      "Thực vật thích nghi với môi trường bằng cách nào?"),
        "concepts": [
            C("光合成", "こうごうせい", "photosynthesis", "quang hợp", "光を使って栄養分を作ること。"),
            C("蒸散", "じょうさん", "transpiration", "thoát hơi nước", "葉から水が蒸発すること。"),
            C("でんぷん", "でんぷん", "starch", "tinh bột", "光合成で作られる栄養分。"),
            C("適応", "てきおう", "adaptation", "thích nghi", "環境に合った形や働き。"),
        ],
        "observe": [
            T("日当たりの違う場所の葉の色と大きさを比べる。", "Compare leaf colour and size in sunny and shady places.", "So sánh màu và kích thước lá ở nơi nắng và bóng râm."),
            T("葉にビニール袋をかぶせ、水滴を観察する。", "Bag a leaf and observe water droplets inside.", "Bọc túi ni lông vào lá và quan sát giọt nước."),
            T("水生植物と陸生植物の葉の形を比べる。", "Compare leaves of aquatic and land plants.", "So sánh lá thực vật nước và thực vật cạn."),
            T("光を受ける葉の並びを観察する。", "Observe how leaves are arranged to catch light.", "Quan sát cách xếp lá để nhận ánh sáng."),
        ],
        "check": [
            Q("光合成で作られる栄養分は？", "What nutrient is made by photosynthesis?",
              "Chất dinh dưỡng tạo ra trong quang hợp là gì?",
              [("でんぷん", "starch", "tinh bột"), ("たんぱく質", "protein", "đạm"), ("脂肪", "fat", "chất béo")],
              0, ("葉緑体が光を使ってでんぷんを作るよ。",
                  "Chloroplasts use light to make starch.",
                  "Lục lạp dùng ánh sáng để tạo tinh bột.")),
            Q("葉から水が蒸発することを何という？", "What is water evaporating from leaves called?",
              "Nước bay hơi từ lá gọi là gì?",
              [("蒸散", "transpiration", "thoát hơi nước"), ("呼吸", "respiration", "hô hấp"), ("発酵", "fermentation", "lên men")],
              0, ("葉の気孔から水が出ていくのが蒸散だよ。",
                  "Water leaves through stomata in a process called transpiration.",
                  "Nước thoát qua khí khổng trên lá gọi là thoát hơi nước.")),
        ],
        "topicIds": [], "galleryIds": [],
    },
    {
        "id": "electricity", "grade": "小学6年", "field": "物理", "diagramId": "circuit",
        "nameJa": "電気の性質", "nameKana": "でんきのせいしつ",
        "name": {"en": "Electricity: Series and Parallel Circuits", "vi": "Điện: mạch nối tiếp và song song"},
        "description": T("直列・並列の回路を作り、電球の明るさと電流の違いを調べる。",
                         "Build series and parallel circuits and compare brightness and current.",
                         "Lắp mạch nối tiếp và song song, so sánh độ sáng và dòng điện."),
        "question": T("直列と並列、回路はどう違うの？", "How do series and parallel circuits differ?",
                      "Mạch nối tiếp và song song khác nhau thế nào?"),
        "concepts": [
            C("直列", "ちょくれつ", "series circuit", "mạch nối tiếp", "部品を一列に続げた回路。"),
            C("並列", "へいれつ", "parallel circuit", "mạch song song", "部品を分岐してつないだ回路。"),
            C("電流", "でんりゅう", "electric current", "dòng điện", "電気の流れ。"),
            C("電圧", "でんあつ", "voltage", "điện áp", "電気を押し出す力。"),
        ],
        "observe": [
            T("電池と豆電球で直列回路を作る。", "Build a series circuit with a battery and bulb.", "Lắp mạch nối tiếp bằng pin và bóng đèn."),
            T("並列回路を作り、球の明るさを比べる。", "Build a parallel circuit and compare bulb brightness.", "Lắp mạch song song và so sánh độ sáng."),
            T("一つの球を外したときの変化を観察する。", "Observe what happens when one bulb is removed.", "Quan sát điều gì xảy ra khi tháo một bóng đèn."),
            T("スイッチの位置による違いを調べる。", "Test how switch position affects the circuit.", "Kiểm tra vị trí công tắc ảnh hưởng thế nào."),
        ],
        "check": [
            Q("一つの電球が切れても他の電球がつくのはどちらの回路？",
              "Which circuit keeps other bulbs lit if one fails?",
              "Mạch nào giữ các bóng khác sáng khi một bóng hỏng?",
              [("並列", "parallel", "song song"), ("直列", "series", "nối tiếp"), ("どちらも同じ", "both the same", "cả hai như nhau")],
              0, ("並列は分岐しているので、一つが切れてもほかには電流が流れるよ。",
                  "Parallel branches let current flow through the others.",
                  "Mạch song song có nhánh riêng nên dòng vẫn chạy qua bóng khác.")),
            Q("直列で電球を増やすと明るさはどうなる？", "What happens to brightness as more bulbs are added in series?",
              "Thêm bóng vào mạch nối tiếp thì độ sáng thế nào?",
              [("暗くなる", "they get dimmer", "tối hơn"), ("明るくなる", "they get brighter", "sáng hơn"), ("変わらない", "unchanged", "không đổi")],
              0, ("電圧が分けられるので、電球が増えると一つずつ暗くなるよ。",
                  "Voltage is shared, so each bulb gets dimmer.",
                  "Điện áp được chia nên mỗi bóng mờ dần.")),
        ],
        "topicIds": [], "galleryIds": [],
    },
    {
        "id": "heat", "grade": "小学6年", "field": "物理", "diagramId": None,
        "nameJa": "熱の伝わり方", "nameKana": "ねつのつたわりかた",
        "name": {"en": "How Heat Moves", "vi": "Sự truyền nhiệt"},
        "description": T("伝導・対流・放射の違いを、身近な実験で確かめる。",
                         "Distinguish conduction, convection and radiation with everyday experiments.",
                         "Phân biệt dẫn nhiệt, đối lưu và bức xạ bằng thí nghiệm quen thuộc."),
        "question": T("熱はどのように伝わるの？", "How does heat move?", "Nhiệt truyền đi như thế nào?"),
        "concepts": [
            C("伝導", "でんどう", "conduction", "dẫn nhiệt", "物体の中を熱が伝わること。"),
            C("対流", "たいりゅう", "convection", "đối lưu", "液体・気体の流れで熱が運ばれること。"),
            C("放射", "ほうしゃ", "radiation", "bức xạ", "光や赤外線で熱が伝わること。"),
            C("熱膨張", "ねつぼうちょう", "thermal expansion", "giãn nở nhiệt", "温めると大きくなること。"),
        ],
        "observe": [
            T("金属の棒の一端を熱し、反対端の蝋が落ちるまで見る。", "Heat one end of a metal rod and watch wax fall from the other.", "Đốt một đầu thanh kim loại và xem sáp ở đầu kia rơi."),
            T("水を温め、色の違いで対流の流れを見る。", "Warm water and watch convection using colour differences.", "Đun nước và quan sát dòng đối lưu qua màu."),
            T("太陽の暖かさを手で感じ、放射を確認する。", "Feel the Sun's warmth to confirm radiation.", "Cảm nhận sự ấm áp của Mặt trời để nhận biết bức xạ."),
            T("バイメタルのふきとけを観察する。", "Observe a bimetal strip bending when heated.", "Quan sát thanh song kim loại uốn khi nóng."),
        ],
        "check": [
            Q("金属の棒の中を伝わる熱の移動は？", "Heat travelling along a metal rod is mainly?",
              "Nhiệt truyền trong thanh kim loại chủ yếu là?",
              [("伝導", "conduction", "dẫn nhiệt"), ("対流", "convection", "đối lưu"), ("放射", "radiation", "bức xạ")],
              0, ("金属は熱を伝えやすいので、伝導で熱が移るよ。",
                  "Metal conducts heat well, so heat moves by conduction.",
                  "Kim loại dẫn nhiệt tốt nên nhiệt truyền bằng dẫn nhiệt.")),
            Q("温かい水が上へ、冷たい水が下へ動くことを何という？",
              "What is warm water rising and cold water sinking called?",
              "Nước nóng dâng lên, nước lạnh chìm xuống gọi là gì?",
              [("対流", "convection", "đối lưu"), ("伝導", "conduction", "dẫn nhiệt"), ("蒸発", "evaporation", "bay hơi")],
              0, ("水の流れによって熱が運ばれるのが対流だよ。",
                  "Heat carried by the movement of water is convection.",
                  "Nhiệt được mang theo dòng nước gọi là đối lưu.")),
        ],
        "topicIds": [], "galleryIds": [],
    },
    {
        "id": "lever-pulley", "grade": "小学6年", "field": "物理", "diagramId": "lever",
        "nameJa": "てこ・滑車", "nameKana": "てこ・かっしゃ",
        "name": {"en": "Levers and Pulleys", "vi": "Đòn bẩy và ròng rọc"},
        "description": T("てこや滑車を使うと、少ない力で重い物を持ち上げられる仕組みを調べる。",
                         "Explore how levers and pulleys let a small force lift a heavy load.",
                         "Tìm hiểu đòn bẩy và ròng rọc giúp nâng vật nặng với lực nhỏ."),
        "question": T("てこを使うと、なぜ重いものが軽く持ち上がるの？",
                      "Why does a lever make a heavy load easier to lift?",
                      "Vì sao đòn bẩy giúp nhấc vật nặng dễ hơn?"),
        "concepts": [
            C("支点", "してん", "fulcrum", "điểm tựa", "てこが回る中心の点。"),
            C("力点", "りょくてん", "effort point", "điểm tác dụng lực", "力を加える場所。"),
            C("作用点", "さようてん", "load point", "điểm chịu tải", "重い物を置く場所。"),
            C("滑車", "かっしゃ", "pulley", "ròng rọc", "車輪とロープで力の向きを変える道具。"),
        ],
        "observe": [
            T("定規と消しゴムでてこを作る。", "Make a lever with a ruler and an eraser.", "Làm đòn bẩy bằng thước và cục tẩy."),
            T("支点の位置を変えて、必要な力を比べる。", "Move the fulcrum and compare the force needed.", "Dời điểm tựa và so sánh lực cần thiết."),
            T("動滑車で重りを持ち上げてみる。", "Lift a weight using a movable pulley.", "Nâng vật bằng ròng rọc di động."),
            T("力×腕の長さの関係を数値で確認する。", "Check the force × arm-length relation numerically.", "Kiểm tra quan hệ lực × cánh tay đòn bằng số."),
        ],
        "check": [
            Q("てこが回る中心の点を何という？", "What is the pivot point of a lever called?",
              "Điểm mà đòn bẩy xoay quanh gọi là gì?",
              [("支点", "fulcrum", "điểm tựa"), ("力点", "effort point", "điểm tác dụng lực"), ("作用点", "load point", "điểm chịu tải")],
              0, ("消しゴムなどを置いた、てこの中心になる点が支点だよ。",
                  "The point the lever turns around is the fulcrum.",
                  "Điểm mà đòn bẩy xoay quanh là điểm tựa.")),
            Q("重い物を支点の近くに置くと、必要な力はどうなる？",
              "If the load is placed close to the fulcrum, what happens to the effort?",
              "Đặt vật nặng gần điểm tựa thì lực cần thế nào?",
              [("大きくなる", "it gets larger", "lớn hơn"), ("小さくなる", "it gets smaller", "nhỏ hơn"), ("変わらない", "unchanged", "không đổi")],
              0, ("作用点が支点に近いほど、重い物には大きな力が必要だよ。",
                  "The closer the load is to the fulcrum, the more force is needed.",
                  "Vật càng gần điểm tựa thì cần lực càng lớn.")),
        ],
        "topicIds": [], "galleryIds": [],
    },
    {
        "id": "strata-earthquakes", "grade": "小学6年", "field": "地学", "diagramId": "strata",
        "nameJa": "地層・地震・火山", "nameKana": "ちそう・じしん・かざん",
        "name": {"en": "Strata, Earthquakes and Volcanoes", "vi": "Tầng địa chất, động đất và núi lửa"},
        "description": T("地層や化石から過去を読み取り、地震・火山の分布と仕組みを考える。",
                         "Read the past from strata and fossils, and examine where and why earthquakes and volcanoes occur.",
                         "Đọc quá khứ qua tầng địa chất và hóa thạch, tìm hiểu động đất và núi lửa."),
        "question": T("地層から、昔の日本のことが何がわかるの？",
                      "What can strata tell us about ancient Japan?",
                      "Tầng địa chất cho biết gì về Nhật Bản cổ đại?"),
        "concepts": [
            C("地層", "ちそう", "stratum", "tầng địa chất", "砂や泥が積み重なってできた層。"),
            C("化石", "かせき", "fossil", "hóa thạch", "地層に残る昔の生物の痕跡。"),
            C("堆積", "たいせき", "deposition", "trầm tích", "土砂が積み重なること。"),
            C("地震", "じしん", "earthquake", "động đất", "地盤が揺れること。"),
        ],
        "observe": [
            T("色の違う砂を重ねて、地層を作る。", "Layer coloured sands to model strata.", "Xếp các lớp cát màu để mô phỏng tầng địa chất."),
            T("化石のレプリカを観察し、昔の環境を推測する。", "Observe fossil replicas and infer the ancient environment.", "Quan sát bản sao hóa thạch và suy luận môi trường xưa."),
            T("下の層ほど古いことを確認する。", "Confirm that lower layers are older.", "Xác nhận lớp dưới cùng là lớp cổ nhất."),
            T("地震と火山の分布を日本地図にプロットする。", "Plot earthquakes and volcanoes on a map of Japan.", "Đánh dấu động đất và núi lửa trên bản đồ Nhật Bản."),
        ],
        "check": [
            Q("一般的に、地層の下のほうの層は？", "Generally, the lower layers of strata are?",
              "Nhìn chung, lớp địa chất ở dưới là?",
              [("古い", "older", "cổ hơn"), ("新しい", "newer", "mới hơn"), ("同じ", "the same age", "cùng tuổi")],
              0, ("先に積み重なったものが下になるので、下ほど古いよ。",
                  "What was deposited first lies at the bottom, so lower layers are older.",
                  "Vật liệu lắng đọng trước nằm dưới cùng nên lớp dưới cổ hơn.")),
            Q("地層に残る生物の痕跡を何という？", "What is a trace of ancient life in strata called?",
              "Dấu vết sinh vật cổ trong tầng địa chất gọi là gì?",
              [("化石", "fossil", "hóa thạch"), ("鉱物", "mineral", "khoáng vật"), ("結晶", "crystal", "tinh thể")],
              0, ("貝殻や骨が地層の中で化石として残ることがあるよ。",
                  "Shells and bones can survive in strata as fossils.",
                  "Vỏ sò và xương có thể còn lại trong tầng địa chất thành hóa thạch.")),
        ],
        "topicIds": [], "galleryIds": [],
    },
    {
        "id": "classification-evolution", "grade": "小学6年", "field": "生物", "diagramId": None,
        "nameJa": "生物の分類と進化", "nameKana": "せいぶつのぶんるいとしんか",
        "name": {"en": "Classification and Evolution of Living Things", "vi": "Phân loại và tiến hóa của sinh vật"},
        "description": T("生物を特徴で分類し、化石の記録から長い時間の変化をたどる。",
                         "Classify living things by features and trace long-term change through the fossil record.",
                         "Phân loại sinh vật theo đặc điểm và theo dõi sự thay đổi qua hóa thạch."),
        "question": T("生物はどうやって分類され、どう変わってきたの？",
                      "How are living things classified, and how have they changed?",
                      "Sinh vật được phân loại thế nào và đã thay đổi ra sao?"),
        "concepts": [
            C("分類", "ぶんるい", "classification", "phân loại", "共通の特徴でグループに分けること。"),
            C("進化", "しんか", "evolution", "tiến hóa", "長い時間で生物が変わっていくこと。"),
            C("脊椎動物", "せきついどうぶつ", "vertebrates", "động vật có xương sống", "背骨を持つ動物。"),
            C("適応", "てきおう", "adaptation", "thích nghi", "環境に合った形になること。"),
        ],
        "observe": [
            T("身近な生物を「花が咲く／咲かない」などで分ける。", "Group familiar organisms by features such as flowering.", "Nhóm sinh vật quen thuộc theo đặc điểm như có hoa hay không."),
            T("骨格標本を見て脊椎動物の共通点を探す。", "Examine skeletons to find features shared by vertebrates.", "Xem bộ xương để tìm điểm chung của động vật có xương sống."),
            T("馬の化石の連続性を図で追う。", "Trace the sequence of horse fossils in a diagram.", "Theo dõi chuỗi hóa thạch ngựa bằng sơ đồ."),
            T("分類の基準による違いを話し合う。", "Discuss how results change with different criteria.", "Thảo luận cách kết quả thay đổi theo tiêu chí phân loại."),
        ],
        "check": [
            Q("分類の基準として不適切なものは？", "Which is a poor criterion for classification?",
              "Tiêu chí nào không phù hợp để phân loại?",
              [("名前の長さ", "length of the name", "độ dài của tên"),
               ("からだの特徴", "body features", "đặc điểm cơ thể"),
               ("花が咲くか", "whether it flowers", "có hoa hay không")],
              0, ("分類には生物の特徴を使うよ。名前の長さは関係ないね。",
                  "Classification uses biological features, not the length of a name.",
                  "Phân loại dựa trên đặc điểm sinh học, không phải độ dài tên.")),
            Q("馬の祖先が少しずつ変わってきたことを何という？",
              "What do we call the gradual change in horses over time?",
              "Sự thay đổi dần dần của tổ tiên ngựa gọi là gì?",
              [("進化", "evolution", "tiến hóa"), ("分類", "classification", "phân loại"), ("繁殖", "reproduction", "sinh sản")],
              0, ("長い時間をかけて形が変わっていくのが進化だよ。",
                  "Change in form over long periods is evolution.",
                  "Sự thay đổi hình dạng qua thời gian dài là tiến hóa.")),
        ],
        "topicIds": [], "galleryIds": [],
    },
]

FIELDS = [
    ("生物", "せいぶつ", "Living things", "Sinh vật"),
    ("物理", "ぶつり", "Physics", "Vật lý"),
    ("化学", "かがく", "Chemistry", "Hóa học"),
    ("地学", "ちがく", "Earth science", "Địa chất"),
    ("宇宙", "うちゅう", "Space", "Vũ trụ"),
]


def main() -> None:
    payload = {
        "metadata": {
            "name": "Roji Science Units",
            "description": "Elementary science (理科) inquiry units for grades 5 and 6.",
            "count": len(UNITS),
            "grades": ["小学5年", "小学6年"],
            "fields": [f[0] for f in FIELDS],
            "diagrams": ["flower", "moon", "combustion", "circuit", "lever", "strata"],
            "sources": ["Curated editorial content for Roji, based on Japanese elementary science units."],
        },
        "fields": [
            {"id": f[0], "nameKana": f[1], "name": {"en": f[2], "vi": f[3]}} for f in FIELDS
        ],
        "units": UNITS,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KB)")
    print(f"  {len(UNITS)} units: {sum(u['grade'] == '小学5年' for u in UNITS)} grade 5, "
          f"{sum(u['grade'] == '小学6年' for u in UNITS)} grade 6")


if __name__ == "__main__":
    main()
