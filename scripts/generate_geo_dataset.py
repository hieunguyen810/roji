"""Generate interactive-map datasets for the Explore geography tab.

Inputs:
  - Japan prefecture polygons: dataofjapan/land japan.geojson
    (geometry from 地球地図日本 / Global Map Japan; non-commercial use requires
    the credit "出典: 地球地図日本"). Downloaded to a cache dir on first run.
  - data/explore/topics.json, data/explore/gallery.json (existing content)

Outputs (all under data/explore/):
  - japan-regions.json       8 regions
  - japan-prefectures.json   47 prefectures with simplified SVG paths
  - geo-points.json          landmark points with coordinates + content links
  - geo-links.json           prefecture/region/layer cross-reference index
  - topics.json / gallery.json enriched in place with optional `geo` fields

The script is idempotent: re-running never duplicates fields.

Usage:
  python scripts/generate_geo_dataset.py
  python scripts/generate_geo_dataset.py --geojson /path/to/japan.geojson
"""
from __future__ import annotations

import argparse
import json
import math
import shutil
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "explore"
GEOJSON_URL = "https://raw.githubusercontent.com/dataofjapan/land/master/japan.geojson"

# ---------------------------------------------------------------------------
# Region definitions (8 regions; 九州 and 沖縄 are combined)
# ---------------------------------------------------------------------------

REGIONS = [
    ("hokkaido", "北海道", "ほっかいどう", "Hokkaido", "Hokkaido", "#7c9cc4", [1]),
    ("tohoku", "東北", "とうほく", "Tohoku", "Đông Bắc", "#a3bfe0", [2, 3, 4, 5, 6, 7]),
    ("kanto", "関東", "かんとう", "Kanto", "Kanto", "#d9a86c", [8, 9, 10, 11, 12, 13, 14]),
    ("chubu", "中部", "ちゅうぶ", "Chubu", "Chubu", "#8fbf9f", list(range(15, 25))),
    ("kinki", "近畿", "きんき", "Kinki", "Kinki", "#c58fb5", list(range(25, 31))),
    ("chugoku", "中国", "ちゅうごく", "Chugoku", "Chugoku", "#93b6a0", list(range(31, 36))),
    ("shikoku", "四国", "しこく", "Shikoku", "Shikoku", "#c9a5d8", list(range(36, 40))),
    ("kyushu-okinawa", "九州・沖縄", "きゅうしゅう・おきなわ", "Kyushu & Okinawa", "Kyushu & Okinawa", "#e0a08c", list(range(40, 48))),
]

REGION_BY_ID = {r[0]: r for r in REGIONS}
PREF_REGION = {pid: reg[0] for reg in REGIONS for pid in reg[6]}

# English proper names. The source GeoJSON uses romanized Japanese labels such
# as "Kyoto Fu" / "Ibaraki Ken", which are not proper English names.
EN_PREF_NAMES = {
    1: "Hokkaido", 2: "Aomori Prefecture", 3: "Iwate Prefecture",
    4: "Miyagi Prefecture", 5: "Akita Prefecture", 6: "Yamagata Prefecture",
    7: "Fukushima Prefecture", 8: "Ibaraki Prefecture", 9: "Tochigi Prefecture",
    10: "Gunma Prefecture", 11: "Saitama Prefecture", 12: "Chiba Prefecture",
    13: "Tokyo Metropolis", 14: "Kanagawa Prefecture", 15: "Niigata Prefecture",
    16: "Toyama Prefecture", 17: "Ishikawa Prefecture", 18: "Fukui Prefecture",
    19: "Yamanashi Prefecture", 20: "Nagano Prefecture", 21: "Gifu Prefecture",
    22: "Shizuoka Prefecture", 23: "Aichi Prefecture", 24: "Mie Prefecture",
    25: "Shiga Prefecture", 26: "Kyoto Prefecture", 27: "Osaka Prefecture",
    28: "Hyogo Prefecture", 29: "Nara Prefecture", 30: "Wakayama Prefecture",
    31: "Tottori Prefecture", 32: "Shimane Prefecture", 33: "Okayama Prefecture",
    34: "Hiroshima Prefecture", 35: "Yamaguchi Prefecture", 36: "Tokushima Prefecture",
    37: "Kagawa Prefecture", 38: "Ehime Prefecture", 39: "Kochi Prefecture",
    40: "Fukuoka Prefecture", 41: "Saga Prefecture", 42: "Nagasaki Prefecture",
    43: "Kumamoto Prefecture", 44: "Oita Prefecture", 45: "Miyazaki Prefecture",
    46: "Kagoshima Prefecture", 47: "Okinawa Prefecture",
}

EN_CAPITALS = {
    1: "Sapporo", 2: "Aomori", 3: "Morioka", 4: "Sendai", 5: "Akita",
    6: "Yamagata", 7: "Fukushima", 8: "Mito", 9: "Utsunomiya", 10: "Maebashi",
    11: "Saitama", 12: "Chiba", 13: "Shinjuku, Tokyo", 14: "Yokohama",
    15: "Niigata", 16: "Toyama", 17: "Kanazawa", 18: "Fukui", 19: "Kofu",
    20: "Nagano", 21: "Gifu", 22: "Shizuoka", 23: "Nagoya", 24: "Tsu",
    25: "Otsu", 26: "Kyoto", 27: "Osaka", 28: "Kobe", 29: "Nara",
    30: "Wakayama", 31: "Tottori", 32: "Matsue", 33: "Okayama", 34: "Hiroshima",
    35: "Yamaguchi", 36: "Tokushima", 37: "Takamatsu", 38: "Matsuyama",
    39: "Kochi", 40: "Fukuoka", 41: "Saga", 42: "Nagasaki", 43: "Kumamoto",
    44: "Oita", 45: "Miyazaki", 46: "Kagoshima", 47: "Naha",
}

REGION_EN_DESCRIPTIONS = {
    "hokkaido": "Japan's northernmost region: vast plains, wetlands, volcanoes and a subarctic climate. Known for dairy farming and snow tourism.",
    "tohoku": "Northern Honshu, facing the Japan Sea and Pacific. Famous for heavy snowfall, rice, apples and hot springs.",
    "kanto": "The plain around Tokyo, Japan's largest urban area. Flat land, four distinct seasons and a dense transport network.",
    "chubu": "Central Honshu, home to the Japanese Alps, Mt. Fuji and the Chubu industrial belt. Climate varies greatly by area.",
    "kinki": "The Kyoto–Osaka–Kobe heartland: ancient temples, mountain-ringed basins and Japan's second-largest metro area.",
    "chugoku": "Western Honshu along the Seto Inland Sea, with a mild, dry climate and historic cities such as Hiroshima.",
    "shikoku": "The smallest of Japan's four main islands, known for pilgrimage routes, mountains and the Seto Inland Sea.",
    "kyushu-okinawa": "Southern Japan: volcanic islands, subtropical Okinawa, warm climate and distinct local cultures.",
}

# ---------------------------------------------------------------------------
# Curated prefecture facts.
# tuple: (kana, capitalJa, areaKm2, population, climateZone,
#         terrain[ja,en,vi], climate[ja,en,vi], specialty[ja,en,vi])
# Population figures are approximate 2020-census values.
# ---------------------------------------------------------------------------

P = {
    1: ("ほっかいどう", "札幌市", 83424, 5220000, "subarctic",
        ("広大な平原と湿原、火山が連なる", "Vast plains, wetlands and a chain of volcanoes", "Đồng bằng rộng, đầm lầy và dãy núi lửa"),
        ("亜寒帯気候で冬は厳しい寒さ", "Subarctic; winters are severe", "Khí hậu cận hàn đới, mùa đông khắc nghiệt"),
        ("乳製品・じゃがいも・小麦", "Dairy, potatoes, wheat", "Sữa, khoai tây, lúa mì")),
    2: ("あおもりけん", "青森市", 9646, 1240000, "snow",
        ("津軽平原と岩手山に囲まれる", "Tsugaru plain surrounded by Mt. Iwaki", "Đồng bằng Tsugaru, núi Iwaki bao quanh"),
        ("寒さが厳しく雪が非常に多い", "Cold with very heavy snowfall", "Lạnh, tuyết rơi rất nhiều"),
        ("りんご・にんにく", "Apples, garlic", "Táo, tỏi")),
    3: ("いわてけん", "盛岡市", 15275, 1180000, "snow",
        ("北上川が流れる山地の県", "Mountainous prefecture along the Kitakami River", "Vùng núi, sông Kitakami chảy qua"),
        ("内陸部は冬の寒さが厳しい", "Cold continental winters inland", "Mùa đông lạnh khắc nghiệt trong đất liền"),
        ("わんこそば・南部鉄器", "Wanko soba, Nambu ironware", "Mì soba wanko, đồ gang Nambu")),
    4: ("みやぎけん", "仙台市", 7282, 2330000, "temperate",
        ("仙台平野と松島の入り江", "Sendai plain and the bay of Matsushima", "Đồng bằng Sendai và vịnh Matsushima"),
        ("海洋性で比較的温暖", "Maritime and relatively mild", "Khí hậu biển, khá ôn hòa"),
        ("仙台牛・ずんだ", "Sendai beef, zunda", "Thịt bò Sendai, đậu zunda")),
    5: ("あきたけん", "秋田市", 11802, 950000, "snow",
        ("雄物川と米代川の平野", "Plains of the Omono and Yoneshiro rivers", "Đồng bằng sông Omono và Yoneshiro"),
        ("雪が多く湿気が高い", "Heavy snow and high humidity", "Nhiều tuyết, độ ẩm cao"),
        ("秋田米・秋田杉", "Akita rice, Akita cedar", "Gạo Akita, tùng Akita")),
    6: ("やまがたけん", "山形市", 9342, 1060000, "snow",
        ("最上川が盆地を流れる", "The Mogami River crosses the basin", "Sông Mogami chảy qua lưu vực"),
        ("寒暖の差が大きい", "Large temperature difference across the year", "Chênh lệch nhiệt độ lớn"),
        ("さくらんぼ・米", "Cherries, rice", "Anh đào, gạo")),
    7: ("ふくしまけん", "福島市", 13784, 1840000, "temperate",
        ("磐梯山と阿武隈川", "Mt. Bandai and the Abukuma River", "Núi Bandai và sông Abukuma"),
        ("地域によって気候が大きく異なる", "Climate varies greatly by area", "Khí hậu khác nhau theo vùng"),
        ("桃・日本酒", "Peaches, sake", "Đào, rượu sake")),
    8: ("いばらきけん", "水戸市", 6097, 2870000, "temperate",
        ("関東平野と霞ヶ浦", "Kanto plain and Lake Kasumigaura", "Đồng bằng Kanto, hồ Kasumigaura"),
        ("温帯で雨は少なめ", "Temperate with relatively little rain", "Ôn đới, ít mưa"),
        ("納豆・梅", "Natto, plums", "Đậu natto, mận")),
    9: ("とちぎけん", "宇都宮市", 6438, 1930000, "temperate",
        ("那須岳と関東平野", "Mt. Nasu and the Kanto plain", "Núi Nasu và đồng bằng Kanto"),
        ("冬は乾いた寒さ", "Dry cold winters", "Mùa đông lạnh và khô"),
        ("宇都宮餃子・いちご", "Utsunomiya gyoza, strawberries", "Bánh gyoza Utsunomiya, dâu")),
    10: ("ぐんまけん", "前橋市", 6362, 1950000, "temperate",
        ("赤城山と利根川", "Mt. Akagi and the Tone River", "Núi Akagi và sông Tone"),
        ("からっ風と呼ばれる乾いた風が吹く", "Dry wind called karakaze blows", "Gió khô gọi là karakaze"),
        ("こんにゃく・温泉", "Konjac, hot springs", "Khoai konjac, suối nóng")),
    11: ("さいたまけん", "さいたま市", 3797, 7330000, "temperate",
        ("関東平野の内陸部", "Inland part of the Kanto plain", "Nội địa đồng bằng Kanto"),
        ("夏は暑く冬は寒い", "Hot summers and cold winters", "Mùa hè nóng, mùa đông lạnh"),
        ("草加せんべい・ねぎ", "Soka senbei, scallions", "Bánh senbei Soka, hành lá")),
    12: ("ちばけん", "千葉市", 5157, 6260000, "temperate",
        ("房総半島と東京湾", "Boso peninsula and Tokyo Bay", "Bán đảo Boso và vịnh Tokyo"),
        ("海洋性で温暖", "Mild maritime climate", "Khí hậu biển ôn hòa"),
        ("落花生・梨", "Peanuts, pears", "Đậu phộng, lê")),
    13: ("とうきょうと", "新宿区", 2194, 14060000, "temperate",
        ("関東平野・多摩丘陵・伊豆諸島", "Kanto plain, Tama hills and Izu islands", "Đồng bằng Kanto, đồi Tama, quần đảo Izu"),
        ("都市部はヒートアイランド現象", "Urban heat island effect", "Hiệu ứng đảo nhiệt đô thị"),
        ("江戸前寿司・伝統工芸", "Edomae sushi, traditional crafts", "Sushi Edomae, thủ công truyền thống")),
    14: ("かながわけん", "横浜市", 2416, 9230000, "temperate",
        ("相模湾と丹沢山地", "Sagami Bay and the Tanzawa mountains", "Vịnh Sagami và núi Tanzawa"),
        ("海洋性で温和", "Mild maritime climate", "Khí hậu biển, ôn hòa"),
        ("横浜シウマイ・鎌倉野菜", "Yokohama shumai, Kamakura vegetables", "Shumai Yokohama, rau Kamakura")),
    15: ("にいがたけん", "新潟市", 12582, 2200000, "snow",
        ("信濃川の平野と越後山脈", "Chikuma plain and Echigo mountains", "Đồng bằng sông Chikuma, núi Echigo"),
        ("日本海側で雪が非常に多い", "Heavy snow on the Japan Sea side", "Rất nhiều tuyết phía biển Nhật Bản"),
        ("米・日本酒", "Rice, sake", "Gạo, rượu sake")),
    16: ("とやまけん", "富山市", 4247, 1020000, "snow",
        ("立山連峰と富山平野", "Tateyama range and Toyama plain", "Dãy Tateyama và đồng bằng Toyama"),
        ("日本海側の豪雪地帯", "Heavy-snow zone by the Japan Sea", "Vùng nhiều tuyết bên biển Nhật Bản"),
        ("白えび・富山湾の魚", "Shiroebi shrimp, Toyama Bay fish", "Tép trắng, cá vịnh Toyama")),
    17: ("いしかわけん", "金沢市", 4186, 1130000, "snow",
        ("白山と能登半島", "Mt. Haku and the Noto peninsula", "Núi Haku và bán đảo Noto"),
        ("雪が多く湿潤な気候", "Snowy and humid", "Nhiều tuyết, ẩm ướt"),
        ("金箔・加賀料理", "Gold leaf, Kaga cuisine", "Lá vàng, ẩm thực Kaga")),
    18: ("ふくいけん", "福井市", 4189, 760000, "snow",
        ("越前海岸と山地", "Echizen coast and mountains", "Bờ biển Echizen và núi"),
        ("冬に雪が多い", "Snowy winters", "Mùa đông nhiều tuyết"),
        ("越前がに・眼鏡", "Echizen crab, eyeglasses", "Cua Echizen, kính mắt")),
    19: ("やまなしけん", "甲府市", 4465, 830000, "temperate",
        ("富士山と甲府盆地", "Mt. Fuji and the Kofu basin", "Núi Fuji và lưu vực Kofu"),
        ("内陸で寒暖差が大きい", "Inland, with a wide temperature range", "Nội địa, chênh lệch nhiệt lớn"),
        ("ぶどう・ワイン", "Grapes, wine", "Nho, rượu vang")),
    20: ("ながのけん", "長野市", 13585, 2050000, "snow",
        ("日本アルプスと高原が広がる", "Japanese Alps and high plateaus", "Dãy Alps Nhật và cao nguyên"),
        ("高地で夏も涼しい", "Cool highlands even in summer", "Cao nguyên mát mẻ cả mùa hè"),
        ("りんご・そば", "Apples, buckwheat", "Táo, kiều mạch")),
    21: ("ぎふけん", "岐阜市", 10621, 1960000, "temperate",
        ("飛騨山地と濃尾平野", "Hida mountains and Nobi plain", "Núi Hida và đồng bằng Nobi"),
        ("地域によって気候差が大きい", "Big climate differences between areas", "Khí hậu khác biệt giữa các vùng"),
        ("岐阜提灯・鮎", "Gifu lanterns, sweetfish", "Đèn lồng Gifu, cá ayu")),
    22: ("しずおかけん", "静岡市", 7779, 3600000, "temperate",
        ("富士山と駿河湾", "Mt. Fuji and Suruga Bay", "Núi Fuji và vịnh Suruga"),
        ("温暖で雨が多い", "Warm and rainy", "Ấm áp, nhiều mưa"),
        ("茶・みかん", "Tea, mandarins", "Trà, quýt")),
    23: ("あいちけん", "名古屋市", 5173, 7500000, "temperate",
        ("濃尾平野と知多半島", "Nobi plain and Chita peninsula", "Đồng bằng Nobi, bán đảo Chita"),
        ("温帯で温暖", "Warm temperate climate", "Ôn đới ấm áp"),
        ("自動車産業・味噌カツ", "Automobile industry, miso katsu", "Công nghiệp ô tô, thịt cốt lết miso")),
    24: ("みえけん", "津市", 5765, 1770000, "temperate",
        ("伊勢半島と紀伊山地", "Ise peninsula and Kii mountains", "Bán đảo Ise và núi Kii"),
        ("海洋性で温暖", "Mild maritime climate", "Khí hậu biển ôn hòa"),
        ("伊勢茶・松阪牛", "Ise tea, Matsusaka beef", "Trà Ise, bò Matsusaka")),
    25: ("しがけん", "大津市", 4017, 1410000, "temperate",
        ("琵琶湖と周辺の山地", "Lake Biwa and surrounding mountains", "Hồ Biwa và núi bao quanh"),
        ("温暖で雨が多い", "Warm and rainy", "Ấm áp, nhiều mưa"),
        ("近江牛・琵琶湖", "Omi beef, Lake Biwa", "Bò Omi, hồ Biwa")),
    26: ("きょうとふ", "京都市", 4613, 2540000, "temperate",
        ("京都盆地と丹波山地", "Kyoto basin and Tamba mountains", "Lưu vực Kyoto và núi Tamba"),
        ("夏は暑く冬は寒い", "Hot summers and cold winters", "Mùa hè nóng, mùa đông lạnh"),
        ("寺社・抹茶・京菓子", "Temples, matcha, Kyoto sweets", "Đền chùa, trà matcha, bánh kẹo Kyoto")),
    27: ("おおさかふ", "大阪市", 1899, 8830000, "temperate",
        ("大阪平野と淀川", "Osaka plain and the Yodo River", "Đồng bằng Osaka và sông Yodo"),
        ("温暖で湿度が高い", "Warm and humid", "Ấm, độ ẩm cao"),
        ("たこ焼き・お好み焼き", "Takoyaki, okonomiyaki", "Bánh takoyaki, bánh okonomiyaki")),
    28: ("ひょうごけん", "神戸市", 8394, 5460000, "temperate",
        ("六甲山と淡路島", "Mt. Rokko and Awaji island", "Núi Rokko và đảo Awaji"),
        ("地域によって気候が異なる", "Climate differs by region", "Khí hậu khác nhau theo vùng"),
        ("神戸牛・日本酒", "Kobe beef, sake", "Bò Kobe, rượu sake")),
    29: ("ならけん", "奈良市", 3692, 1320000, "temperate",
        ("奈良盆地と吉野山地", "Nara basin and Yoshino mountains", "Lưu vực Nara và núi Yoshino"),
        ("内陸で寒暖差が大きい", "Inland, with a wide temperature range", "Nội địa, chênh lệch nhiệt lớn"),
        ("奈良漬・奈良の鹿", "Nara pickles, Nara deer", "Dưa muối Nara, hươu Nara")),
    30: ("わかやまけん", "和歌山市", 4725, 920000, "temperate",
        ("紀伊山地と太平洋岸", "Kii mountains and Pacific coast", "Núi Kii và bờ Thái Bình Dương"),
        ("温暖で雨が多い", "Warm and rainy", "Ấm áp, nhiều mưa"),
        ("みかん・梅干し", "Mandarins, pickled plums", "Quýt, mận muối")),
    31: ("とっとりけん", "鳥取市", 3507, 560000, "snow",
        ("中国山地と鳥取砂丘", "Chugoku mountains and Tottori dunes", "Núi Chugoku và cồn cát Tottori"),
        ("日本海側で雪が多い", "Snowy Japan Sea side", "Nhiều tuyết phía biển Nhật Bản"),
        ("鳥取梨・砂丘", "Tottori pears, sand dunes", "Lê Tottori, cồn cát")),
    32: ("しまねけん", "松江市", 6707, 670000, "snow",
        ("中国山地と宍道湖", "Chugoku mountains and Lake Shinji", "Núi Chugoku và hồ Shinji"),
        ("日本海側気候", "Japan Sea climate", "Khí hậu biển Nhật Bản"),
        ("出雲大社・しじみ", "Izumo Taisha, freshwater clams", "Đền Izumo, sò nước ngọt")),
    33: ("おかやまけん", "岡山市", 7114, 1900000, "temperate",
        ("岡山平野と瀬戸内海", "Okayama plain and Seto Inland Sea", "Đồng bằng Okayama và biển nội địa Seto"),
        ("晴れの日が多い", "Many clear days", "Nhiều ngày nắng"),
        ("桃・デミカツ", "Peaches, demi-katsu", "Đào, thịt cốt lết demi")),
    34: ("ひろしまけん", "広島市", 8478, 2800000, "temperate",
        ("瀬戸内海と中国山地", "Seto Inland Sea and Chugoku mountains", "Biển nội địa Seto và núi Chugoku"),
        ("温暖で雨は少なめ", "Warm with little rain", "Ấm, ít mưa"),
        ("お好み焼き・牡蠣", "Okonomiyaki, oysters", "Okonomiyaki, hàu")),
    35: ("やまぐちけん", "山口市", 6110, 1340000, "temperate",
        ("中国山地と周防灘", "Chugoku mountains and the Suo Sea", "Núi Chugoku và biển Suo"),
        ("温暖な気候", "Warm climate", "Khí hậu ấm áp"),
        ("ふぐ・日本酒", "Fugu, sake", "Cá nóc, rượu sake")),
    36: ("とくしまけん", "徳島市", 4147, 720000, "temperate",
        ("四国山地と吉野川", "Shikoku mountains and the Yoshino River", "Núi Shikoku và sông Yoshino"),
        ("温暖で雨が多い", "Warm and rainy", "Ấm áp, nhiều mưa"),
        ("阿波おどり・すだち", "Awa dance, sudachi citrus", "Múa Awa, cam sudachi")),
    37: ("かがわけん", "高松市", 1876, 950000, "temperate",
        ("讃岐平野と瀬戸内海", "Sanuki plain and Seto Inland Sea", "Đồng bằng Sanuki và biển Seto"),
        ("晴れが多く雨が少ない", "Sunny and dry", "Nhiều nắng, ít mưa"),
        ("さぬきうどん", "Sanuki udon", "Mì udon Sanuki")),
    38: ("えひめけん", "松山市", 5676, 1330000, "temperate",
        ("四国山地と瀬戸内海", "Shikoku mountains and Seto Inland Sea", "Núi Shikoku và biển Seto"),
        ("温暖な気候", "Warm climate", "Khí hậu ấm áp"),
        ("みかん・道後温泉", "Mandarins, Dogo hot springs", "Quýt, suối nóng Dogo")),
    39: ("こうちけん", "高知市", 7104, 690000, "temperate",
        ("四国山地と太平洋", "Shikoku mountains and Pacific Ocean", "Núi Shikoku và Thái Bình Dương"),
        ("温暖多雨", "Warm and very rainy", "Ấm và nhiều mưa"),
        ("かつお・よさこい", "Bonito, Yosakoi festival", "Cá ngừ, lễ hội Yosakoi")),
    40: ("ふくおかけん", "福岡市", 4983, 5110000, "temperate",
        ("福岡平野と玄界灘", "Fukuoka plain and Genkai Sea", "Đồng bằng Fukuoka và biển Genkai"),
        ("温暖で雨が多い", "Warm and rainy", "Ấm áp, nhiều mưa"),
        ("屋台・明太子", "Food stalls, mentaiko", "Quán ăn dạo, trứng cá mentaiko")),
    41: ("さがけん", "佐賀市", 2441, 810000, "temperate",
        ("佐賀平野と有明海", "Saga plain and Ariake Sea", "Đồng bằng Saga và biển Ariake"),
        ("温暖で雨が多い", "Warm and rainy", "Ấm áp, nhiều mưa"),
        ("佐賀牛・有田焼", "Saga beef, Arita porcelain", "Bò Saga, sứ Arita")),
    42: ("ながさきけん", "長崎市", 4130, 1310000, "temperate",
        ("半島と多くの島々", "Peninsulas and many islands", "Các bán đảo và nhiều đảo"),
        ("海洋性で温暖", "Mild maritime climate", "Khí hậu biển ôn hòa"),
        ("ちゃんぽん・カステラ", "Champon, castella", "Mì champon, bánh castella")),
    43: ("くまもとけん", "熊本市", 7082, 1740000, "temperate",
        ("阿蘇山と熊本平野", "Mt. Aso and Kumamoto plain", "Núi Aso và đồng bằng Kumamoto"),
        ("温暖な気候", "Warm climate", "Khí hậu ấm áp"),
        ("馬刺し・すいか", "Horse meat sashimi, watermelon", "Thịt ngựa sashimi, dưa hấu")),
    44: ("おおいたけん", "大分市", 6340, 1130000, "temperate",
        ("由布岳と別府湾", "Mt. Yufu and Beppu Bay", "Núi Yufu và vịnh Beppu"),
        ("温暖で過ごしやすい", "Warm and comfortable", "Ấm áp, dễ chịu"),
        ("温泉・とり天", "Hot springs, toriten", "Suối nóng, gà chiên toriten")),
    45: ("みやざきけん", "宮崎市", 7735, 1070000, "temperate",
        ("日向灘と九州山地", "Hyuga Sea and Kyushu mountains", "Biển Hyuga và núi Kyushu"),
        ("温暖で日当たりがよい", "Warm and sunny", "Ấm, nhiều nắng"),
        ("マンゴー・宮崎牛", "Mango, Miyazaki beef", "Xoài, bò Miyazaki")),
    46: ("かごしまけん", "鹿児島市", 9197, 1600000, "subtropical",
        ("桜島と薩摩半島", "Mt. Sakurajima and Satsuma peninsula", "Núi Sakurajima và bán đảo Satsuma"),
        ("亜熱帯に近い温暖な気候", "Warm, nearly subtropical", "Ấm, gần cận nhiệt đới"),
        ("さつまいも・焼酎", "Sweet potatoes, shochu", "Khoai lang, rượu shochu")),
    47: ("おきなわけん", "那覇市", 2283, 1470000, "subtropical",
        ("琉球諸島に広がる島々", "Islands of the Ryukyu archipelago", "Các đảo của quần đảo Ryukyu"),
        ("亜熱帯海洋性で台風が多い", "Subtropical maritime; frequent typhoons", "Cận nhiệt đới biển, nhiều bão"),
        ("三線・琉球ガラス", "Sanshin, Ryukyu glass", "Đàn sanshin, thủy tinh Ryukyu")),
}

# ---------------------------------------------------------------------------
# Curated landmark points. Coordinates are WGS84 (lon, lat order in the file
# follows GeoJSON convention; the API returns both explicitly).
# ---------------------------------------------------------------------------

POINTS = [
    ("fuji", "富士山", "ふじさん", "Mt. Fuji", "Núi Phú Sĩ", 35.3606, 138.7274, "山", ["地形"], [19, 22], ["EX-GEO-00002", "EX-GEO-00009"], ["JP-michi-D0004040011_00000"]),
    ("kanto-plain", "関東平野", "かんとうへいや", "Kanto Plain", "Đồng bằng Kanto", 35.9, 139.5, "平野", ["地形"], [11, 12, 13, 14], ["EX-GEO-00003"], []),
    ("seto-inland-sea", "瀬戸内海", "せとないかい", "Seto Inland Sea", "Biển nội địa Seto", 34.2, 133.5, "海", ["地形", "名産"], [33, 34, 35, 37, 38], ["EX-GEO-00005"], []),
    ("kushiro-marsh", "釧路湿原", "くしろしつげん", "Kushiro Marsh", "Đầm lầy Kushiro", 43.1, 144.4, "湿原", ["地形", "気候"], [1], ["EX-GEO-00004"], ["JP-michi-D0004430171_00000"]),
    ("japan-alps", "日本アルプス", "にほんあるぷす", "Japanese Alps", "Dãy Alps Nhật Bản", 36.2, 137.9, "山脈", ["地形"], [20, 21], ["EX-GEO-00009", "EX-GEO-00014"], []),
    ("asama", "浅間山", "あさまやま", "Mt. Asama", "Núi Asama", 36.4, 138.6, "火山", ["地形"], [20], ["EX-GEO-00009"], []),
    ("asoyama", "阿蘇山", "あそやま", "Mt. Aso", "Núi Aso", 32.9, 131.1, "火山", ["地形"], [43], ["EX-GEO-00009", "EX-GEO-00018"], []),
    ("sakurajima", "桜島", "さくらじま", "Mt. Sakurajima", "Núi Sakurajima", 31.6, 130.7, "火山", ["地形", "気候"], [46], ["EX-GEO-00009", "EX-GEO-00018"], []),
    ("tokyo", "東京", "とうきょう", "Tokyo", "Tokyo", 35.6895, 139.6917, "都市", ["名産"], [13], ["EX-GEO-00008"], []),
    ("osaka", "大阪", "おおさか", "Osaka", "Osaka", 34.6937, 135.5023, "都市", ["名産"], [27], ["EX-GEO-00008"], []),
    ("kyoto", "京都", "きょうと", "Kyoto", "Kyoto", 35.0116, 135.7681, "都市", ["名産"], [26], ["EX-GEO-00007"], ["JP-michi-D0004990741_00000", "JP-michi-D0004500389_00000"]),
    ("hokkaido-dairy", "北海道の酪農", "ほっかいどうのらくのう", "Hokkaido dairy farming", "Chăn nuôi bò sữa Hokkaido", 43.0, 142.8, "産業", ["名産", "気候"], [1], ["EX-GEO-00004"], ["JP-hdm-2213"]),
    ("kyoto-temples", "京都の寺社", "きょうとのじしゃ", "Kyoto temples", "Đền chùa Kyoto", 35.0, 135.8, "文化", ["名産"], [26], ["EX-GEO-00007"], ["JP-cobas-58264"]),
    ("okinawa", "沖縄", "おきなわ", "Okinawa", "Okinawa", 26.2, 127.7, "島", ["気候", "名産"], [47], ["EX-GEO-00010"], []),
    ("shuri", "首里城", "しゅりじょう", "Shuri Castle", "Thành Shuri", 26.214, 127.719, "文化", ["名産"], [47], ["EX-GEO-00010"], []),
    ("sanshin", "三線", "さんしん", "Sanshin", "Đàn sanshin", 26.2, 127.68, "文化", ["名産"], [47], ["EX-GEO-00010"], []),
    ("nara", "奈良", "なら", "Nara", "Nara", 34.6851, 135.8048, "都市", ["名産"], [29], ["EX-GEO-00012"], []),
    ("sanriku", "三陸海岸", "さんりくかいがん", "Sanriku Coast", "Bờ biển Sanriku", 39.0, 141.9, "海岸", ["地形", "名産"], [2, 3, 4, 5], ["EX-GEO-00011"], []),
    ("biwa", "琵琶湖", "びわこ", "Lake Biwa", "Hồ Biwa", 35.25, 136.07, "湖", ["地形"], [25], ["EX-GEO-00013"], []),
    ("shirakami", "白神山地", "しらかみさんち", "Shirakami Mountains", "Dãy Shirakami", 40.48, 140.13, "山地", ["地形"], [2, 5], ["EX-GEO-00020"], []),
    ("yakushima", "屋久島", "やくしま", "Yakushima Island", "Đảo Yakushima", 30.36, 130.53, "島", ["地形", "気候"], [46], ["EX-GEO-00020"], []),
]

# ---------------------------------------------------------------------------
# Mapping of existing geography topics to map layers / prefectures / points.
# ---------------------------------------------------------------------------

TOPIC_GEO = {
    "EX-GEO-00001": (["地形"], [1, 13, 26, 40], ["hokkaido", "kanto", "kinki", "kyushu-okinawa"]),
    "EX-GEO-00002": (["地形"], [19, 22], ["chubu"], ["fuji"]),
    "EX-GEO-00003": (["地形"], [11, 12, 13, 14], ["kanto"], ["kanto-plain"]),
    "EX-GEO-00004": (["地形", "気候", "名産"], [1], ["hokkaido"], ["kushiro-marsh", "hokkaido-dairy"]),
    "EX-GEO-00005": (["地形", "名産"], [33, 34, 35, 37, 38], ["chugoku", "shikoku"], ["seto-inland-sea"]),
    "EX-GEO-00006": (["気候"], [], [], []),
    "EX-GEO-00007": (["名産"], [26], ["kinki"], ["kyoto", "kyoto-temples"]),
    "EX-GEO-00008": (["名産"], [13, 27], ["kanto", "kinki"], ["tokyo", "osaka"]),
    "EX-GEO-00009": (["地形"], [19, 20, 43, 46], ["chubu", "kyushu-okinawa"], ["fuji", "asama", "asoyama", "sakurajima"]),
    "EX-GEO-00010": (["地形", "気候", "名産"], [47], ["kyushu-okinawa"], ["okinawa", "shuri", "sanshin"]),
    "EX-GEO-00011": (["地形", "名産"], [2, 3, 4, 5, 6, 7], ["tohoku"]),
    "EX-GEO-00012": (["名産"], [29], ["kinki"]),
    "EX-GEO-00013": (["地形"], [25, 26, 27], ["kinki"]),
    "EX-GEO-00014": (["地形"], [20, 21], ["chubu"]),
    "EX-GEO-00015": (["気候"], [2, 5, 15], ["tohoku", "chubu"]),
    "EX-GEO-00016": (["地形", "名産"], [36, 37, 38, 39], ["shikoku"]),
    "EX-GEO-00017": (["地形", "気候"], [31, 32, 33, 34, 35], ["chugoku"]),
    "EX-GEO-00018": (["地形", "名産"], [43, 44, 45, 46], ["kyushu-okinawa"]),
    "EX-GEO-00019": (["名産"], [23, 21], ["chubu"]),
    "EX-GEO-00020": (["地形", "気候"], [2, 5, 13, 46], ["tohoku", "kanto", "kyushu-okinawa"]),
}

GRADE_BY_TOPIC_ID = {
    "EX-GEO-00001": "小学5年", "EX-GEO-00002": "小学5年", "EX-GEO-00003": "小学5年",
    "EX-GEO-00004": "小学5年", "EX-GEO-00005": "小学6年", "EX-GEO-00006": "小学5年",
    "EX-GEO-00007": "小学6年", "EX-GEO-00008": "小学6年", "EX-GEO-00009": "小学6年",
    "EX-GEO-00010": "小学6年",
    "EX-GEO-00011": "小学6年", "EX-GEO-00012": "小学5年", "EX-GEO-00013": "小学5年",
    "EX-GEO-00014": "小学6年", "EX-GEO-00015": "小学6年", "EX-GEO-00016": "小学6年",
    "EX-GEO-00017": "小学6年", "EX-GEO-00018": "小学5年", "EX-GEO-00019": "小学6年",
    "EX-GEO-00020": "小学6年",
}


# ---------------------------------------------------------------------------
# Geometry helpers
# ---------------------------------------------------------------------------

def _download_geojson(dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(GEOJSON_URL, timeout=120) as resp, open(dest, "wb") as f:
        shutil.copyfileobj(resp, f)


def _simplify(ring: list[tuple[float, float]], tol: float) -> list[tuple[float, float]]:
    """Douglas-Peucker simplification in projected pixel space."""
    if len(ring) <= 4:
        return ring
    keep = {0, len(ring) - 1}
    stack = [(0, len(ring) - 1)]
    while stack:
        a, b = stack.pop()
        x1, y1 = ring[a]
        x2, y2 = ring[b]
        dx, dy = x2 - x1, y2 - y1
        norm = math.hypot(dx, dy)
        worst, worst_i = -1.0, -1
        for i in range(a + 1, b):
            px, py = ring[i]
            if norm == 0:
                dist = math.hypot(px - x1, py - y1)
            else:
                dist = abs(dy * px - dx * py + x2 * y1 - y2 * x1) / norm
            if dist > worst:
                worst, worst_i = dist, i
        if worst > tol and worst_i != -1:
            keep.add(worst_i)
            stack.append((a, worst_i))
            stack.append((worst_i, b))
    return [ring[i] for i in sorted(keep)]


def _ring_area(ring: list[tuple[float, float]]) -> float:
    s = 0.0
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        s += x1 * y2 - x2 * y1
    return abs(s) / 2


def _project(lon: float, lat: float, lon0: float, lat1: float, scale: float, coslat: float) -> tuple[float, float]:
    return ((lon - lon0) * coslat * scale, (lat1 - lat) * scale)


def build_prefectures(geojson_path: Path) -> tuple[list[dict], list[dict]]:
    raw = json.load(open(geojson_path, encoding="utf-8"))
    by_id = {int(f["properties"]["id"]): f for f in raw["features"]}

    # Drop remote territories (Okinotorishima / Minamitorishima) that would
    # otherwise shrink the map to unreadable size.
    def usable_polygon(poly: list) -> bool:
        ring = poly[0]
        lons = [p[0] for p in ring]
        lats = [p[1] for p in ring]
        return max(lons) < 146.5 and min(lats) > 23.5

    polys_by_id: dict[int, list] = {}
    for pid, feat in by_id.items():
        geom = feat["geometry"]
        polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        polys_by_id[pid] = [p for p in polys if usable_polygon(p) and _ring_area(p[0]) > 0.0008]

    kept = [p for polys in polys_by_id.values() for p in polys]
    lons = [pt[0] for poly in kept for pt in poly[0]]
    lats = [pt[1] for poly in kept for pt in poly[0]]
    lon0, lon1, lat0, lat1 = min(lons), max(lons), min(lats), max(lats)
    coslat = math.cos(math.radians((lat0 + lat1) / 2))
    width, height = (lon1 - lon0) * coslat, (lat1 - lat0)
    scale = min(880 / width, 880 / height)
    offx = (900 - width * scale) / 2
    offy = (960 - height * scale) / 2

    def proj(pt):
        x, y = _project(pt[0], pt[1], lon0, lat1, scale, coslat)
        return (round(x + offx, 1), round(y + offy, 1))

    regions_out = []
    for rid, name_ja, kana, en, vi, color, pids in REGIONS:
        regions_out.append({
            "id": rid, "nameJa": name_ja, "nameKana": kana,
            "name": {"en": en, "vi": vi}, "color": color,
            "description": {"en": REGION_EN_DESCRIPTIONS[rid], "vi": ""},
            "prefectureIds": pids,
        })

    prefectures_out = []
    for pid in sorted(P):
        kana, capital, area, population, climate_zone, terrain, climate, specialty = P[pid]
        paths, pts, areas = [], [], []
        for poly in polys_by_id.get(pid, []):
            ring = [proj(pt) for pt in poly[0]]
            simple = _simplify(ring, 1.1)
            if len(simple) < 4:
                continue
            paths.append("M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in simple) + " Z")
            pts.extend(simple)
            areas.append(_ring_area(simple))
        if not pts:
            continue
        # Area-weighted centroid of the largest polygon, for label positioning.
        biggest = max(range(len(paths)), key=lambda i: areas[i])
        cx = sum(x for x, _ in pts) / len(pts)
        cy = sum(y for _, y in pts) / len(pts)
        prefectures_out.append({
            "id": pid,
            "nameJa": by_id[pid]["properties"]["nam_ja"],
            "nameKana": kana,
            "name": {"en": EN_PREF_NAMES[pid], "vi": by_id[pid]["properties"]["nam"]},
            "regionId": PREF_REGION[pid],
            "capitalJa": capital,
            "capital": {"en": EN_CAPITALS[pid], "vi": EN_CAPITALS[pid]},
            "areaKm2": area,
            "population": population,
            "populationAsOf": "2020 census (approximate)",
            "climateZone": climate_zone,
            "bbox": [round(min(x for x, _ in pts), 1), round(min(y for _, y in pts), 1),
                     round(max(x for x, _ in pts), 1), round(max(y for _, y in pts), 1)],
            "centroid": [round(cx, 1), round(cy, 1)],
            "path": " ".join(paths),
            "facts": {
                "terrain": {"ja": terrain[0], "en": terrain[1], "vi": terrain[2]},
                "climate": {"ja": climate[0], "en": climate[1], "vi": climate[2]},
                "specialty": {"ja": specialty[0], "en": specialty[1], "vi": specialty[2]},
            },
            "description": {
                "en": f"{EN_PREF_NAMES[pid]}: {terrain[1]}. {climate[1]}. Known for {specialty[1]}.",
                "vi": f"{EN_PREF_NAMES[pid]}: {terrain[2]}. {climate[2]}. Nổi tiếng với {specialty[2]}.",
            },
            "_largest": biggest,
        })
    for pref in prefectures_out:
        pref.pop("_largest", None)
    return regions_out, prefectures_out


def build_points() -> list[dict]:
    out = []
    for (pid, ja, kana, en, vi, lat, lon, typ, layers, pids, topic_ids, gallery_ids) in POINTS:
        out.append({
            "id": pid, "labelJa": ja, "labelKana": kana,
            "label": {"en": en, "vi": vi},
            "lat": lat, "lon": lon, "type": typ, "layers": layers,
            "prefectureIds": pids,
            "topicIds": topic_ids, "galleryIds": gallery_ids,
        })
    return out


def build_links(topics: list[dict], gallery: list[dict], places: list[dict]) -> dict:
    by_pref: dict[str, dict] = {}
    by_region: dict[str, dict] = {}

    def bucket(store, key, field, value):
        entry = store.setdefault(str(key), {"topicIds": [], "galleryIds": [], "placeIds": []})
        if value not in entry[field]:
            entry[field].append(value)

    for t in topics:
        geo = t.get("geo") or {}
        for pid in geo.get("prefectureIds", []):
            bucket(by_pref, pid, "topicIds", t["id"])
        for rid in geo.get("regionIds", []):
            bucket(by_region, rid, "topicIds", t["id"])
    for g in gallery:
        for pid in (g.get("geo") or {}).get("prefectureIds", []):
            bucket(by_pref, pid, "galleryIds", g["id"])
        for rid in (g.get("geo") or {}).get("regionIds", []):
            bucket(by_region, rid, "galleryIds", g["id"])
    for p in places:
        for pid in p.get("prefectureIds", []):
            bucket(by_pref, pid, "placeIds", p["id"])

    by_layer: dict[str, dict] = {}
    for layer in ("地形", "気候", "名産"):
        by_layer[layer] = {
            "topicIds": [t["id"] for t in topics if layer in (t.get("geo") or {}).get("layers", [])],
            "galleryIds": [g["id"] for g in gallery if layer in (g.get("geo") or {}).get("layers", [])],
        }
    return {"byPrefecture": by_pref, "byRegion": by_region, "byLayer": by_layer}


def enrich_content(topics_path: Path, gallery_path: Path, points: list[dict]) -> tuple[dict, dict]:
    topics = json.load(open(topics_path, encoding="utf-8"))
    gallery = json.load(open(gallery_path, encoding="utf-8"))

    point_by_topic: dict[str, list[str]] = {}
    for pt in points:
        for tid in pt["topicIds"]:
            point_by_topic.setdefault(tid, []).append(pt["id"])

    for t in topics["topics"]:
        if t["id"] in TOPIC_GEO:
            layers, pids, rids = TOPIC_GEO[t["id"]][:3]
            t["geo"] = {
                "layers": layers,
                "prefectureIds": pids,
                "regionIds": rids,
                "pointIds": point_by_topic.get(t["id"], []),
            }
        t["audience"] = {"grade": GRADE_BY_TOPIC_ID.get(t["id"], "小学6年")}

    # Derive gallery prefecture tags from the existing Japanese location strings.
    name_to_id = {P[pid][0]: pid for pid in P}
    for g in gallery["items"]:
        locs = " ".join(g.get("location") or [])
        pids = []
        for name, pid in name_to_id.items():
            if name.replace("県", "").replace("府", "").replace("都", "") in locs:
                pids.append(pid)
        # Explicit overrides for items whose location metadata is empty or ambiguous.
        overrides = {
            "JP-cobas-166763": [13], "JP-cobas-166747": [2, 3, 4, 5, 6, 7],
            "JP-cobas-166748": [31, 32, 33, 34, 35, 36, 37, 38, 39],
            "JP-cobas-166738": [15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30],
            "JP-cobas-166749": [40, 41, 42, 43, 44, 45, 46],
            "JP-cobas-166758": [43, 44, 45, 46], "JP-cobas-166757": [1],
            "JP-cobas-175660": [25, 26, 27, 28, 29, 30, 21, 22, 23, 24, 15, 16, 17, 18],
            "JP-hdm-2213": [1], "JP-adeac-R100000094_I000058677_00": [1],
            "JP-cobas-76821": [19, 22], "JP-cobas-58264": [26],
        }
        pids = overrides.get(g["id"], pids)
        if pids:
            g["geo"] = {
                "prefectureIds": sorted(set(pids)),
                "regionIds": sorted({PREF_REGION[pid] for pid in pids}),
                "layers": ["地形"] if "地図" in g.get("title_ja", "") else ["名産"],
            }
    return topics, gallery


def write_json(path: Path, payload: dict) -> None:
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"  wrote {path.relative_to(ROOT)} ({path.stat().st_size // 1024} KB)")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--geojson", type=Path, help="local path to japan.geojson")
    args = parser.parse_args()

    cache = Path(tempfile.gettempdir()) / "roji-japan-geojson"
    cache.mkdir(exist_ok=True)
    geojson_path = args.geojson or cache / "japan.geojson"
    if not geojson_path.exists():
        print(f"Downloading prefecture geometry from {GEOJSON_URL} ...")
        _download_geojson(geojson_path)

    print("Building geometry ...")
    regions, prefectures = build_prefectures(geojson_path)
    points = build_points()
    print(f"  {len(regions)} regions, {len(prefectures)} prefectures, {len(points)} points")

    sources = [
        "出典: 地球地図日本 (Global Map Japan) — via dataofjapan/land",
        "Prefecture facts: curated editorial data; population approx. 2020 census.",
    ]
    write_json(OUT / "japan-regions.json", {
        "metadata": {"name": "Roji Japan Regions", "count": len(regions), "sources": sources},
        "regions": regions,
    })
    write_json(OUT / "japan-prefectures.json", {
        "metadata": {
            "name": "Roji Japan Prefectures", "count": len(prefectures),
            "viewBox": "0 0 900 960", "sources": sources,
        },
        "prefectures": prefectures,
    })
    write_json(OUT / "geo-points.json", {
        "metadata": {"name": "Roji Geo Points", "count": len(points), "layers": ["地形", "気候", "名産"]},
        "points": points,
    })

    print("Enriching topics and gallery ...")
    topics_payload, gallery_payload = enrich_content(OUT / "topics.json", OUT / "gallery.json", points)
    write_json(OUT / "topics.json", topics_payload)
    write_json(OUT / "gallery.json", gallery_payload)
    topics, gallery = topics_payload["topics"], gallery_payload["items"]

    places = []
    place_dir = ROOT / "apps" / "web" / "public" / "scenes"
    # Prefecture tags stay editorial; the place ids come from the scene
    # registry so adding a scene does not require editing this script.
    place_prefectures = {
        "street": [13], "conbini": [13], "school": [13], "hospital": [13],
        "bank": [13], "restaurant": [26], "station": [13], "park": [13],
        "supermarket": [13], "airport": [13],
        "shrine": [26], "office": [13], "home": [13], "library": [13],
        "postoffice": [13], "onsen": [43],
    }
    index_path = place_dir / "index.json"
    if index_path.exists():
        place_ids = [entry["id"] for entry in json.load(open(index_path, encoding="utf-8"))]
    else:
        place_ids = [
            path.stem for path in place_dir.glob("*.json")
            if path.name not in ("dictionary.json", "index.json")
        ]
    for pid in place_ids:
        places.append({"id": pid, "prefectureIds": place_prefectures.get(pid, [])})
    write_json(OUT / "geo-links.json", {
        "metadata": {"name": "Roji Geo Cross-References", "sources": sources},
        **build_links(topics, gallery, places),
    })


if __name__ == "__main__":
    main()
