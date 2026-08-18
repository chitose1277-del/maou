#!/usr/bin/env python3
"""bg_map.png の構図リファレンス(レイアウトガイド)を生成する。
画像生成AIに「この配置で描いて」と渡すための下絵。
出力: assets/ui/_map_layout_guide.png (1920x1080)
"""
from PIL import Image, ImageDraw, ImageFont

W, H = 1920, 1080
CARD_W, CARD_H = 212, 118  # ゲーム内の地方カード実寸

REGIONS = [
    ("r6",  "朱炎火山",  "火",     48, 16, "溶岩流れる活火山。噴煙"),
    ("r11", "雷鳴高原",  "風",     19, 24, "雷雲の垂れこめる高原"),
    ("r12", "教会国境",  "土",     78, 21, "人間側の白い城塞・教会"),
    ("r1",  "灰燼平原",  "火",     14, 42, "火山灰の降る焼け野原"),
    ("r2",  "碧水湖畔",  "水",     80, 47, "湖と小島"),
    ("--",  "魔王城",    "拠点",   49, 46, "中央。全ての道の起点"),
    ("r5",  "巨獣谷",    "対大型", 10, 61, "巨大な骨の転がる裂け谷"),
    ("r7",  "沈没港",    "水",     68, 63, "沈没船の突き出た港町"),
    ("r3",  "黒森街道",  "土",     24, 78, "黒い針葉樹林を貫く街道"),
    ("r9",  "霧の湿原",  "水",      9, 90, "霧のかかる沼沢地"),
    ("r8",  "古竜の巣",  "対大型", 43, 88, "黒い岩山と竜の巣"),
    ("r4",  "疾風峠",    "風",     65, 88, "岩がちの吹きさらしの峠"),
    ("r10", "砂塵街道",  "土",     88, 87, "砂漠を貫く隊商路"),
]

COL = {"火": (200, 90, 60), "水": (77, 143, 209), "風": (127, 183, 126),
       "土": (184, 137, 74), "対大型": (156, 123, 214), "拠点": (217, 164, 65)}

FONT_B = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
FONT_R = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"


def main():
    img = Image.new("RGB", (W, H), (26, 22, 34))
    d = ImageDraw.Draw(img, "RGBA")
    f_big = ImageFont.truetype(FONT_B, 30)
    f_mid = ImageFont.truetype(FONT_B, 22)
    f_sm = ImageFont.truetype(FONT_R, 17)
    f_tiny = ImageFont.truetype(FONT_R, 15)

    # グリッド(10%刻み)
    for i in range(1, 10):
        d.line([(W * i / 10, 0), (W * i / 10, H)], fill=(60, 50, 76), width=1)
        d.line([(0, H * i / 10), (W, H * i / 10)], fill=(60, 50, 76), width=1)
        d.text((W * i / 10 + 4, 4), f"{i*10}%", font=f_tiny, fill=(110, 96, 130))
        d.text((4, H * i / 10 + 4), f"{i*10}%", font=f_tiny, fill=(110, 96, 130))

    # 中央から各地方への道(放射)
    cx, cy = W * 0.49, H * 0.46
    for _, name, _, x, y, _ in REGIONS:
        if name == "魔王城":
            continue
        d.line([(cx, cy), (W * x / 100, H * y / 100)], fill=(90, 76, 110), width=3)

    # 地方枠
    for rid, name, attr, x, y, desc in REGIONS:
        px, py = W * x / 100, H * y / 100
        c = COL[attr]
        box = [px - CARD_W / 2, py - CARD_H / 2, px + CARD_W / 2, py + CARD_H / 2]
        d.rectangle(box, fill=(*c, 40), outline=(*c, 255), width=3)
        d.ellipse([px - 6, py - 6, px + 6, py + 6], fill=(*c, 255))
        d.text((px, py - 40), name, font=f_mid, fill=(240, 232, 214), anchor="mm")
        d.text((px, py - 16), f"[{attr}]  ({x},{y})", font=f_tiny, fill=(*c, 255), anchor="mm")
        d.text((px, py + 12), desc, font=f_tiny, fill=(190, 178, 200), anchor="mm")
        d.text((px, py + 38), f"{rid} / カード実寸 {CARD_W}x{CARD_H}px", font=f_tiny,
               fill=(140, 126, 156), anchor="mm")

    # 凡例
    d.rectangle([600, H - 128, 1110, H - 12], fill=(16, 13, 22, 235), outline=(90, 76, 110))
    d.text((616, H - 118), "bg_map.png 構図ガイド (1920x1080)", font=f_mid, fill=(217, 164, 65))
    d.text((616, H - 84), "枠 = 地方カードが乗る位置。枠内は暗く平坦に、情報を描かない。", font=f_tiny, fill=(230, 222, 205))
    d.text((616, H - 60), "地形の見せ場は枠と枠の“間”に置く。", font=f_tiny, fill=(230, 222, 205))
    d.text((616, H - 36), "線 = 魔王城から各地方へ伸びる街道。文字・地名は描かない。", font=f_tiny, fill=(230, 222, 205))

    img.save("assets/ui/_map_layout_guide.png")
    print("wrote assets/ui/_map_layout_guide.png")


if __name__ == "__main__":
    main()
