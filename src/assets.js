// ============================================================
// assets.js — アセット供給層
// 画像: art.js のコード生成SVG(外部ファイル不要)
// 効果音: sfx.js のWebAudio合成(外部ファイル不要)
// BGM: assets/audio/bgm/*.mp3 のみ外部ファイル(差し替え対象)
// ============================================================

// --- 画像 ---
// インライン表示(アイコン・スプライト・立ち絵)
// 実ファイルで差し替えたい画像はここに登録する(コード生成SVGより優先)
// 例: FILE_IMG['chr.sp_dragon'] = 'assets/characters/monster_dragon.png';
const FILE_IMG = {};
function img(key, cls = '', _label = '') {
  if (FILE_IMG[key]) return `<img src="${FILE_IMG[key]}" class="art ${cls}" alt="">`;
  const f = ART[key];
  if (!f) return `<span class="art ${cls}" data-missing="${key}"></span>`;
  return `<span class="art ${cls}" role="img">${f()}</span>`;
}
// 背景表示(data URIとして style に埋め込む)
const _bgCache = {};
function bgURL(key) {
  if (_bgCache[key] !== undefined) return _bgCache[key];
  const f = ART[key];
  _bgCache[key] = f ? `data:image/svg+xml,${encodeURIComponent(f())}` : null;
  return _bgCache[key];
}
// 実ファイルで差し替え済みの背景(ここに登録したものはSVGより優先)
const FILE_BG = { 'ui.bg_map': 'assets/ui/bg_map.png' };
function bgStyle(key) {
  if (FILE_BG[key]) return `style="background-image:url('${FILE_BG[key]}')"`;
  const u = bgURL(key);
  return u ? `style="background-image:url(&quot;${u}&quot;)"` : '';
}

// 魔物の絵のキー解決: 種族専用の絵があればそれを、無ければ属性共通の絵を返す
// ns = 'chr'(立ち絵) | 'btl'(戦闘スプライト)
function monImgKeys(m, ns) {
  const sp = `${ns}.sp_${m.speciesKey}`;
  return ART[sp] ? sp : `${ns}.mon_${m.attr}`;
}

// --- BGM(唯一の外部ファイル) ---
const AUDIO = {
  'bgm.title': 'assets/audio/bgm/bgm_title.wav',
  'bgm.map': 'assets/audio/bgm/bgm_map.wav',
  'bgm.base': 'assets/audio/bgm/bgm_base.wav',
  'bgm.battle': 'assets/audio/bgm/bgm_battle.wav',
  'bgm.hero': 'assets/audio/bgm/bgm_hero.wav',
  'bgm.tavern': 'assets/audio/bgm/bgm_tavern.wav',
  'bgm.throne': 'assets/audio/bgm/bgm_throne.wav',
  'bgm.ending': 'assets/audio/bgm/bgm_ending.wav',
};

const Sound = {
  enabled: true, current: null, currentKey: null, volume: 0.4,
  bgm(key) {
    if (!this.enabled || this.currentKey === key) return;
    const src = AUDIO[key]; if (!src) return;
    if (this.current) this.fadeOut(this.current);
    const a = new Audio(src); a.loop = true; a.volume = 0;
    a.play().then(() => this.fadeIn(a)).catch(() => { /* ファイル未配置/自動再生制限。無音で継続 */ });
    this.current = a; this.currentKey = key;
  },
  fadeIn(a) { let v = 0; const t = setInterval(() => { v = Math.min(this.volume, v + 0.04); a.volume = v; if (v >= this.volume) clearInterval(t); }, 60); },
  fadeOut(a) { let v = a.volume; const t = setInterval(() => { v = Math.max(0, v - 0.06); a.volume = v; if (v <= 0) { a.pause(); clearInterval(t); } }, 50); },
  // 効果音はすべて合成音(sfx.js)
  se(key) {
    if (!this.enabled) return;
    const name = key.replace('se.', '');
    if (typeof SFX !== 'undefined' && SFX[name]) SFX[name]();
  },
  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) { if (this.current) this.current.pause(); this.currentKey = null; }
    else if (typeof SFX !== 'undefined') SFX.ac();
  },
};
