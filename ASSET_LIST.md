# アセット一覧 & 差し替えガイド — 『魔王軍、営業中。』

## 現況: すべてのアセットが揃っています(v0.3)

外部ファイルを1つも置かなくても、絵と音が全部出る状態です。

| 種別 | 供給元 | 点数 |
|---|---|---|
| 全体マップ背景 | `assets/ui/bg_map.png`(AI生成の実画像・組み込み済み) | 1 |
| UIアイコン(施設7・状態6・属性5・城・ロゴ) | `src/art.js` がSVGをコード生成 | 20 |
| 背景(拠点・酒場・魔王の間・面接室・報告会・エンディング3・戦闘6) | `src/art.js` | 14 |
| キャラ(魔王・勇者・側近・幹部5・敵4・エフェクト3) | `src/art.js` | 15 |
| 魔物 40種族 × (戦闘スプライト+立ち絵) | `src/art_species.js` | 80 |
| 効果音 7種 | `src/sfx.js` がWebAudioで合成 | 7 |
| BGM 8曲 | `assets/audio/bgm/*.wav`(`tools/make_bgm.py` で生成した仮曲) | 8 |

コード生成の絵は「Flat な SVG イラスト」です。手描き/AI生成の絵に差し替えたい場合は下記の手順で**1行足すだけ**で置き換わります。

---

## 差し替え方法

### 画像
1. 画像を `assets/` 以下に置く(場所・名前は自由。推奨は下の表)
2. `src/assets.js` の `FILE_IMG` にキーとパスを追加

```js
const FILE_IMG = {
  'chr.sp_dragon': 'assets/characters/monster_dragon.png',   // ドラゴンの立ち絵
  'btl.sp_dragon': 'assets/battle/sprite_dragon.png',        // ドラゴンの戦闘スプライト
  'ui.fac_tavern': 'assets/ui/facility_tavern.png',          // 酒場アイコン
};
```
背景(`ui.bg_*` / `btl.bg_*`)は同じファイルの `FILE_BG` に追加。

### 音
- **BGM**: `assets/audio/bgm/bgm_<シーン>.wav` を同名で上書きするだけ(mp3にする場合は `src/assets.js` の `AUDIO` の拡張子を変更)
- **SE**: 合成音のまま使うか、`src/assets.js` の `Sound.se()` を `new Audio(path)` 方式に戻す

### 魔物の種族を増やす
`src/data.js` の `SPECIES` に `[key, 表示名, {p,d,q,r}, 一言]` を1行追加すると、
種族専用の絵が無くても属性共通の絵で動きます。専用の絵を足すなら `src/art_species.js` の `SPECIES_ART` に
`key: () => A_quad(PAL.xxx, {...})` を追加(体型5種: A_quad四足 / A_biped人型 / A_serpent蛇体 / A_wing有翼 / A_mass巨躯)。

---

## キー一覧(差し替え時の参照名)

### UI — 推奨パス `assets/ui/`
| キー | 内容 | 推奨ファイル名 / サイズ |
|---|---|---|
| `ui.bg_map` | 全体マップ背景 | `bg_map.png` 1920×1080 ✅組み込み済 |
| `ui.bg_base` | 拠点内部 | `bg_base.png` 1920×1080 |
| `ui.title_logo` | タイトルロゴ | `title_logo.png` 1040×300 透過 |
| `ui.icon_castle` | 魔王城アイコン | `icon_castle.png` 256×256 |
| `ui.fac_summon` `ui.fac_interview` `ui.fac_training` `ui.fac_tavern` `ui.fac_medical` `ui.fac_finance` `ui.fac_throne` | 施設アイコン7 | `facility_<name>.png` 256×256 透過 |
| `ui.st_calm` `ui.st_warn` `ui.st_severe` `ui.st_critical` `ui.st_lost` `ui.st_forecast` | 地方状態6 | `status_<name>.png` 64×64 透過 |
| `ui.attr_fire` `ui.attr_water` `ui.attr_wind` `ui.attr_earth` `ui.attr_giant` | 属性5 | `attr_<name>.png` 64×64 透過 |
| `ui.bg_tavern` `ui.bg_throne` `ui.bg_interview` `ui.bg_report` | イベント背景 | `bg_<name>.png` 1280×720 |
| `ui.bg_ending_invade` `ui.bg_ending_peace` `ui.bg_ending_survive` | エンド背景 | 1920×1080 |

### キャラクター — 推奨パス `assets/characters/`
| キー | 内容 | 推奨サイズ |
|---|---|---|
| `chr.maou` `chr.hero` | 立ち絵 | 720×1080 透過 |
| `chr.maou_face` `chr.hero_face` `chr.player_face` | 顔 | 256×256 |
| `chr.exec_finance` `chr.exec_training` `chr.exec_medical` `chr.exec_summoner` `chr.exec_tavern` | 幹部5(円形トリミング) | 256×256 |
| `chr.mon_<attr>` | 属性共通の魔物立ち絵(種族専用が無い時の代替) | 480×640 透過 |
| `chr.sp_<species>` | 種族別立ち絵(40) | 480×640 透過 |

### 戦闘 — 推奨パス `assets/battle/`
| キー | 内容 | 推奨サイズ |
|---|---|---|
| `btl.sp_<species>` | 種族別スプライト(40)。**右向き**で用意(敵側は自動反転) | 128×128 透過 |
| `btl.mon_<attr>` | 属性共通スプライト | 同上 |
| `btl.player` | 側近 | 同上 |
| `btl.enemy_squad` `btl.enemy_bounty` `btl.enemy_adventurer` | 人間側3 | 192×192 |
| `btl.enemy_hero` | 勇者 | 224×224 |
| `btl.bg_fire` `btl.bg_water` `btl.bg_wind` `btl.bg_earth` `btl.bg_giant` `btl.bg_church` | 戦闘背景 | 1280×400 |
| `btl.fx_hit` `btl.fx_heal` `btl.fx_talk` | エフェクト | 128×128 |

### 種族キー(40)
| 属性 | key(表示名) |
|---|---|
| 火 | salamander(サラマンダー) hellhound(ヘルハウンド) ifrit(イフリート) magma_golem(マグマゴーレム) fire_imp(ファイアインプ) phoenix(フェニックス) cinder_wolf(シンダーウルフ) ash_wraith(アッシュレイス) |
| 水 | siren(セイレーン) kraken(クラーケン) undine(ウンディーネ) mizuchi(ミズチ) merrow(マーロウ) frost_serpent(フロストサーペント) slime_king(スライムキング) leviathan_whelp(リヴァイアサンの仔) |
| 風 | harpy(ハーピー) wyvern(ワイバーン) sylph(シルフ) griffon(グリフォン) thunderbird(サンダーバード) gale_fox(ゲイルフォックス) storm_djinn(ストームジン) cloud_ray(クラウドレイ) |
| 土 | orc(オーク) troll(トロール) golem(ゴーレム) antlion(アントライオン) goblin(ゴブリン) dwarf_zombie(ドワーフゾンビ) treant(トレント) basilisk(バジリスク) |
| 対大型 | dragon(ドラゴン) behemoth(ベヒモス) gigas(ギガース) hydra(ヒュドラ) cyclops(サイクロプス) bone_colossus(ボーンコロッサス) ancient_turtle(エンシェントタートル) titan_ape(タイタンエイプ) |

### 音
| キー | ファイル |
|---|---|
| `bgm.title` `bgm.map` `bgm.base` `bgm.battle` `bgm.hero` `bgm.tavern` `bgm.throne` `bgm.ending` | `assets/audio/bgm/bgm_<name>.wav` |
| `se.click` `se.alert` `se.hit` `se.coin` `se.summon` `se.quit` `se.levelup` | 合成音(`src/sfx.js`) |

AI生成で差し替える際のプロンプト集は `PROMPTS_assets.md` を参照。
