// ============================================================
// ゲーム状態とシステム(配置/防衛・労務・資金・無茶振り・勇者・エンド分岐)
// ============================================================
const rnd = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[rnd(arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const chance = (p) => Math.random() < p;

let G = null;

function newGame() {
  G = {
    day: 1, acc: 0, speed: 1, pauseDepth: 0,
    money: BAL.startMoney, invasion: 0, reconcile: 0,
    reputation: 60, quitStreak: 0, lastQuitDay: -99, quitTotal: 0,
    maouTrust: 50, maouLog: [],
    regions: REGION_MASTER.map((r, i) => ({ ...r, unlocked: REGION_UNLOCK_DAYS[i] === 0, stage: 'calm', stageTimer: 0, trust: 20, threat: null, forecast: null, deployed: [], lost: false, wins: 0, cmdUsed: {}, reclaim: 0 })),
    monsters: {}, nextId: 1, candidates: [],
    execs: Object.fromEntries(EXECS.map(e => [e.id, { alive: true, morale: 70 }])),
    welfare: { vacation: false, medical: false, training: false },
    heroCount: 0, nextHeroDay: BAL.heroFirstDay, heroTalkScore: 0, hero: null,
    nextReportDay: BAL.reportInterval,
    queue: [], log: [], ended: null, view: 'world', selectedRegion: null,
    stats: { taxTotal: 0, threatsWon: 0, regionsLost: 0, summoned: 0, reclaimed: 0 },
    tut: { goals: {}, tips: {}, active: true }, tavernDay: -1,
  };
  // 初期戦力: Cランク2体 + D/E 6体
  addMonster(makeMonster('B', 'fire', 'loyal'), 'idle').typeShown = 'loyal';
  for (let i = 0; i < 3; i++) addMonster(makeMonster('C', ATTR_KEYS[i]), 'idle');
  for (let i = 0; i < 6; i++) addMonster(makeMonster(pick(['D', 'E'])), 'idle');
  log('魔王軍、本日より営業開始。側近殿、現場は任せた。(魔王談)', 'sys');
  log('拠点にズームインすると各施設に入れます。地方をタップすると配置画面へ。', 'sys');
  queueEvent({ type: 'tutorial' });
}

// ---------- 魔物 ----------
function makeMonster(rank, attr, type) {
  attr = attr || pick(ATTR_KEYS);
  type = type || pick(TYPE_KEYS);
  const sp = pick(SPECIES[attr]);
  const title = RANK_VAL[rank] >= 4 ? pick(NAME_TITLES) : '';
  const skills = [];
  if (RANK_VAL[rank] >= 4 && chance(0.6)) skills.push(pick(SKILL_KEYS));
  if (rank === 'S' && chance(0.7)) skills.push(pick(SKILL_KEYS.filter(k => !skills.includes(k))));
  return { id: 0, name: title + pick(NAME_HEAD.concat(NAME_HEAD2)) + pick(NAME_TAIL.concat(NAME_TAIL2)), species: sp[1], speciesKey: sp[0], spTrait: sp[2], spNote: sp[3], rank, attr, type, typeShown: null,
    skills, cond: 100, region: null, workDays: 0, idleDays: 0, rel: 30, status: 'candidate', training: null, rest: 0, kills: 0 };
}
function addMonster(m, status) { m.id = G.nextId++; m.status = status; G.monsters[m.id] = m; G.stats.summoned++; return m; }
function mons(filter) { return Object.values(G.monsters).filter(m => m.status !== 'gone' && (!filter || filter(m))); }
function statLetter(v) { return v >= 6 ? 'S' : v >= 5 ? 'A' : v >= 4 ? 'B' : v >= 3 ? 'C' : v >= 2 ? 'D' : 'E'; }
function monStats(m) {
  const t = TYPES[m.type]; const r = RANK_VAL[m.rank];
  return { 攻撃: statLetter(r + (t.solo > 1.1 ? 1 : 0)), 統率: statLetter(r + (t.group > 1.2 ? 1 : t.group < 0.9 ? -1 : 0)), 耐久: statLetter(r + (t.condDrain < 0.9 ? 1 : t.condDrain > 1.3 ? -1 : 0)), 忠誠: statLetter(clamp(Math.round(7 - t.quit * 3), 1, 6)) };
}
function workLimit(m) { const b = RANK_WORK_LIMIT[m.rank]; if (b == null) return null; return b + (m.skills.includes('endure') ? 4 : 0); }
function monPower(m, region, threat) {
  const t = TYPES[m.type];
  let p = RANK_VAL[m.rank] * 10 * (m.spTrait ? m.spTrait.p : 1);
  const allies = region.deployed.length;
  p *= allies >= 3 ? t.group : allies === 1 ? t.solo : 1;
  p *= 0.4 + 0.6 * (m.cond / 100);
  m.skills.forEach(s => { if (SKILLS[s].power) p *= 1 + SKILLS[s].power; });
  region.deployed.forEach(id => { const o = G.monsters[id]; if (o !== m && o.skills.includes('rally')) p *= 1.10; });
  if (threat) {
    const match = m.attr === threat.attr || (threat.attr === 'giant' && m.skills.includes('giantslayer'));
    if (!match) p *= RANK_VAL[m.rank] <= 2 ? 0.9 : RANK_VAL[m.rank] >= 4 ? 0.55 : 0.75;
  }
  return p;
}
function regionPower(r) { return r.deployed.reduce((s, id) => s + monPower(G.monsters[id], r, r.threat), 0); }
function threatPower(t) { return RANK_VAL[t.rank] * 8 * t.count; }

// ---------- 召喚 ----------
function rollRank() {
  const w = { ...SUMMON_WEIGHTS };
  if (G.reputation < 40) { w.S *= 0.2; w.A *= 0.4; w.B *= 0.7; w.D *= 1.5; w.E *= 1.8; }
  if (!G.execs.summoner.alive) { w.S = 0; w.A *= 0.3; w.B *= 0.6; }
  const tot = Object.values(w).reduce((a, b) => a + b, 0); let x = Math.random() * tot;
  for (const k of RANKS) { x -= w[k]; if (x <= 0) return k; }
  return 'E';
}
function goal(k) { if (G.tut && !G.tut.goals[k]) { G.tut.goals[k] = true; if (TUTORIAL_GOALS.every(g => G.tut.goals[g.key])) { G.tut.active = false; log('はじめの手引きをすべて達成! ここからは自由に経営を', 'ok'); } } }
function tip(key, text) { if (!G.tut.tips[key]) { G.tut.tips[key] = true; log('💡 ' + text, 'tip'); UI.tipBanner(text); } }

function summon() {
  if (G.money < BAL.summonCost) return toast('予算不足');
  goal('summon');
  G.money -= BAL.summonCost; Sound.se('summon');
  const rank = rollRank(); const m = makeMonster(rank);
  if (RANK_VAL[rank] <= 2) { addMonster(m, 'idle'); log(`召喚: ${m.rank}ランク ${m.species}「${m.name}」が現れた(面接不要・即戦力)`, 'ok'); }
  else { addMonster(m, 'candidate'); G.candidates.push(m.id); log(`召喚: ${m.rank}ランクの${m.species}が現れた。面接室で面接できる`, 'ok'); }
  return m;
}
function bulkSummon() {
  if (G.money < BAL.bulkCost) return toast('予算不足');
  G.money -= BAL.bulkCost; Sound.se('summon'); goal('summon');
  for (let i = 0; i < BAL.bulkCount; i++) addMonster(makeMonster(pick(['D', 'D', 'E'])), 'idle');
  log(`まとめ召喚: D〜Eランク ${BAL.bulkCount}体を待機列に追加`, 'ok');
}
function emergencyRecruit(rank, attr) {
  const cost = RANK_VAL[rank] * BAL.emergencyBase;
  if (G.money < cost) return toast('予算不足');
  G.money -= cost; const m = addMonster(makeMonster(rank, attr, pick(['loyal', 'steady', 'charge'])), 'idle'); m.typeShown = m.type;
  log(`緊急求魔: ${rank}ランク/${ATTRS[attr].name} ${m.species}「${m.name}」が即着任 (-${cost}G)`, 'warn'); Sound.se('coin');
  return m;
}

// ---------- 面接 ----------
function startInterview(id) {
  const m = G.monsters[id]; const cost = INTERVIEW_COST[m.rank];
  if (G.money < cost) return toast('面接費用が足りません');
  G.money -= cost;
  const mask = RANK_VAL[m.rank] >= 5 ? 0.1 : 0.3;
  G.interview = { id, remaining: INTERVIEW_QUESTIONS[m.rank], scores: Object.fromEntries(TYPE_KEYS.map(k => [k, 0])), asked: [], history: [], mask };
  return G.interview;
}
function askQuestion(qi) {
  const iv = G.interview; const m = G.monsters[iv.id]; const q = INTERVIEW_Q[qi];
  const shownType = chance(iv.mask) ? pick(TYPE_KEYS) : m.type;
  iv.scores[shownType] += 2; iv.scores[pick(TYPE_KEYS)] += 0.5;
  iv.asked.push(qi); iv.history.push({ q: q.q, a: q.a[shownType] }); iv.remaining--;
  if (iv.remaining <= 0) {
    const best = TYPE_KEYS.reduce((a, b) => iv.scores[a] >= iv.scores[b] ? a : b);
    m.typeShown = best; iv.done = true;
  }
}
function hireDecision(hire) {
  const m = G.monsters[G.interview.id];
  G.candidates = G.candidates.filter(x => x !== m.id);
  if (hire) { m.status = 'idle'; goal('interview'); log(`採用: ${m.rank}ランク「${m.name}」(診断: ${TYPES[m.typeShown].name})`, 'ok'); }
  else { m.status = 'gone'; log(`不採用: ${m.rank}ランク「${m.name}」`, 'sys'); }
  G.interview = null;
}

// ---------- 配置 ----------
function deploy(id, rid) {
  const m = G.monsters[id]; const r = G.regions.find(x => x.id === rid);
  if (r.deployed.length >= 5) return toast('この地方は満員(5体まで)');
  goal('deploy');
  if (m.region) undeploy(id);
  m.region = rid; m.status = 'deployed'; m.idleDays = 0; r.deployed.push(id);
  log(`配置: 「${m.name}」→ ${r.name}`, 'sys');
}
function undeploy(id) {
  const m = G.monsters[id]; if (!m.region) return;
  const r = G.regions.find(x => x.id === m.region); r.deployed = r.deployed.filter(x => x !== id);
  m.region = null; m.status = 'idle';
}
function startTraining(id, skill) {
  const m = G.monsters[id]; if (G.money < TRAINING_COST) return toast('予算不足');
  if (m.skills.includes(skill)) return toast('習得済み');
  G.money -= TRAINING_COST; if (m.region) undeploy(id);
  let days = G.welfare.training ? 4 : TRAINING_DAYS; if (!G.execs.training.alive) days *= 2;
  m.status = 'training'; m.training = { skill, left: days }; goal('training');
  log(`研修開始: 「${m.name}」が${SKILLS[skill].name}を習得中 (${days}日)`, 'sys');
}
function giveRest(id) { const m = G.monsters[id]; if (m.region) undeploy(id); m.status = 'rest'; m.rest = 3; m.workDays = 0; log(`休暇: 「${m.name}」に3日の休暇`, 'sys'); }
function buyWelfare(k) {
  const cost = BAL.welfare[k]; if (G.welfare[k]) return; if (G.money < cost) return toast('予算不足');
  G.money -= cost; G.welfare[k] = true; G.reputation = clamp(G.reputation + 10, 0, 100);
  log(`制度導入: ${{ vacation: '休暇制度', medical: '医務室拡充', training: '研修制度拡充' }[k]} (評判+10)`, 'ok');
}
function fireCommand(rid, mid, skill) {
  const r = G.regions.find(x => x.id === rid); const m = G.monsters[mid]; const t = r.threat; if (!t) return;
  const key = mid + ':' + skill; if (r.cmdUsed[key]) return toast('この段階では使用済み');
  r.cmdUsed[key] = true; const s = SKILLS[skill];
  if (s.cmd === 'atk') { t.hp -= 18; r.battleLog.push(`⚡「${m.name}」の${s.name}! 敵に大打撃`); Sound.se('hit'); }
  if (s.cmd === 'def') { r.shield = 2; r.battleLog.push(`🛡「${m.name}」の${s.name}! 2日間被害軽減`); }
  if (s.cmd === 'heal') { r.deployed.forEach(id => G.monsters[id].cond = clamp(G.monsters[id].cond + 20, 0, 100)); r.battleLog.push(`✨「${m.name}」の${s.name}! 全員のコンディション回復`); Sound.se('levelup'); }
  if (t.hp <= 0) resolveWin(r);
}

// ---------- 日次処理 ----------
function processDay() {
  G.day++;
  REGION_UNLOCK_DAYS.forEach((d, i) => { if (!G.regions[i].unlocked && G.day >= d) { G.regions[i].unlocked = true; log(`新たな地方「${G.regions[i].name}」が魔王軍の管轄になった`, 'warn'); } });
  // 税収
  let tax = 0;
  G.regions.filter(r => r.unlocked && !r.lost).forEach(r => {
    if (r.stage === 'calm' || r.stage === 'warn') { tax += BAL.taxPerRegion * (1 + r.trust / 100 * BAL.trustTaxBonus) * (r.stage === 'calm' && r.deployed.some(id => G.monsters[id].skills.includes('taxman')) ? 1.3 : 1); if (r.stage === 'calm') r.trust = clamp(r.trust + 0.5, 0, 100); }
  });
  if (!G.execs.finance.alive) tax *= 0.75; tax = Math.round(tax); G.money += tax; G.stats.taxTotal += tax;
  // 脅威
  G.regions.filter(r => r.unlocked && !r.lost).forEach(r => {
    if (!r.threat && !r.forecast && chance(BAL.threatChancePerDay * (r.stage === 'calm' ? 1 : 0.3))) {
      const shift = chance(0.25) ? (chance(0.5) ? -1 : 1) : 0;
      const rank = RANKS[clamp(RANKS.indexOf(r.base) - shift, 0, 5)];
      const attr = chance(0.8) ? r.attr : pick(ATTR_KEYS);
      r.forecast = { rank, attr, count: RANK_VAL[rank] <= 2 ? 3 + rnd(2) : RANK_VAL[rank] <= 4 ? 1 + rnd(2) : 1, days: BAL.forecastMin + rnd(BAL.forecastMax - BAL.forecastMin + 1), kind: pick(ENEMY_KINDS) };
      tip('forecast', '予告が出ました。到着前に地方をタップして魔物を配置しましょう。属性が合う魔物が理想、低ランクなら属性不問');
      log(`予告: ${r.name}に${rank}ランク級の${r.forecast.kind.name}(${ATTRS[attr].name}属性)が${r.forecast.days}日後に接近`, 'warn'); Sound.se('alert');
    }
    if (r.forecast) {
      r.forecast.days--;
      if (r.forecast.days <= 0) {
        const f = r.forecast; r.forecast = null;
        const scout = r.deployed.some(id => G.monsters[id].skills.includes('scout'));
        let rank = f.rank; if (chance(scout ? 0.08 : 0.25)) rank = RANKS[clamp(RANKS.indexOf(rank) - 1, 0, 5)];
        r.threat = { rank, attr: f.attr, count: f.count, kind: f.kind, hp: 100, arrivedDay: G.day };
        r.stage = 'warn'; r.stageTimer = 0; r.cmdUsed = {}; r.battleLog = [`${f.kind.name}が${r.name}に到達。実際の規模: ${rank}ランク級`];
        log(`⚔ ${r.name}: ${f.kind.name}が到達(${rank}ランク級)。交戦開始`, rank !== f.rank ? 'bad' : 'warn'); Sound.se('alert');
      }
    }
    if (r.threat) resolveBattleDay(r);
  });
  // 消滅地方の奪還遠征
  G.regions.filter(r => r.lost && r.deployed.length).forEach(r => resolveReclaimDay(r));
  // 魔物
  mons().forEach(m => {
    if (m.status === 'deployed') {
      const r = G.regions.find(x => x.id === m.region);
      if (r.threat) m.workDays++; else { m.workDays = Math.max(0, m.workDays - 1); m.cond = clamp(m.cond + 2, 0, 100); }
      const lim = workLimit(m);
      if (lim != null && m.workDays > lim) {
        let p = RANK_QUIT_BASE[m.rank] * TYPES[m.type].quit * (m.spTrait ? m.spTrait.q : 1) * (G.welfare.vacation ? 0.6 : 1) * (0.5 + m.rel / 100);
        if (r.deployed.some(id => id !== m.id && G.monsters[id].skills.includes('charisma'))) p *= 0.7;
        if (chance(p * 0.5)) queueEvent({ type: 'quit', id: m.id, reason: `規定勤務(${lim}日)を超えて${m.workDays}日連続の前線` });
      }
      if (m.cond < 20 && chance(0.06 * TYPES[m.type].quit)) queueEvent({ type: 'quit', id: m.id, reason: 'コンディション悪化' });
    } else if (m.status === 'idle') {
      let rec = BAL.condRecoverIdle + (G.welfare.medical ? BAL.condRecoverMed : 0) + (G.welfare.vacation ? 2 : 0); if (!G.execs.medical.alive) rec /= 2; if (m.skills.includes('regen')) rec *= 1.5;
      m.cond = clamp(m.cond + rec, 0, 100); m.workDays = Math.max(0, m.workDays - 2); m.idleDays++;
      if (m.type === 'ambit' && m.idleDays > 25 && chance(0.1)) queueEvent({ type: 'quit', id: m.id, reason: '「評価されていない」という不満' });
    } else if (m.status === 'training') {
      m.training.left--; if (m.training.left <= 0) { m.skills.push(m.training.skill); log(`研修修了: 「${m.name}」が${SKILLS[m.training.skill].name}を習得。現場配属可能`, 'ok'); m.training = null; m.status = 'idle'; m.justTrained = G.day; Sound.se('levelup'); }
    } else if (m.status === 'rest') {
      m.rest--; m.cond = clamp(m.cond + 15, 0, 100); if (m.rest <= 0) m.status = 'idle';
    }
    if (m.status !== 'deployed' && m.status !== 'training') { /* 関係性は少しずつ冷える */ if (G.day % 10 === 0) m.rel = clamp(m.rel - 1, 0, 100); }
  });
  // イベント
  if (G.execs.tavern.alive && chance(BAL.tavernChancePerDay) && mons(m => m.status === 'idle' || m.status === 'deployed').length) queueEvent({ type: 'tavern', id: pick(mons(m => m.status === 'idle' || m.status === 'deployed')).id });
  if (chance(BAL.maouChancePerDay) && mons(m => ['idle', 'deployed', 'training'].includes(m.status)).length >= 2) queueEvent({ type: 'maou' });
  if (chance(HUMAN_EVENT_CHANCE) && G.day > 20) queueEvent({ type: 'human', key: pick(['merchant', 'villager']) });
  if (G.day >= G.nextHeroDay) { G.nextHeroDay = G.day + BAL.heroInterval; queueEvent({ type: 'hero' }); }
  if (G.day >= G.nextReportDay) { G.nextReportDay += BAL.reportInterval; queueEvent({ type: 'report' }); }
  // 評判
  if (G.day - G.lastQuitDay > 30) G.quitStreak = 0;
  if (G.reputation < 60 && (G.welfare.vacation || G.welfare.medical) && G.day % 5 === 0) G.reputation++;
  // エンド
  checkEnding();
  if (G.queue.length && !G.modalEvent) popEvent();
}

function resolveBattleDay(r) {
  const t = r.threat;
  const ap = regionPower(r), ep = threatPower(t); const ratio = ep ? ap / ep : 9;
  const drainMul = (ratio < 1 ? 1.5 : 1) * (r.stage === 'critical' ? 1.4 : 1) * (r.shield > 0 ? 0.5 : 1);
  if (r.shield > 0) r.shield--;
  r.deployed.slice().forEach(id => {
    const m = G.monsters[id]; const match = m.attr === t.attr || (t.attr === 'giant' && m.skills.includes('giantslayer'));
    let d = BAL.condDrainBase * TYPES[m.type].condDrain * (m.spTrait ? m.spTrait.d : 1) * (match ? 1 : 1.6) * drainMul; if (m.skills.includes('guard')) d *= 0.75;
    m.cond = clamp(m.cond - d, 0, 100);
    if (m.cond <= 0) { undeploy(id); m.status = 'rest'; m.rest = 5; log(`負傷離脱: 「${m.name}」が${r.name}から医務室へ運ばれた`, 'bad'); r.battleLog.push(`「${m.name}」が倒れた!`); }
  });
  if (r.deployed.length && ratio >= 1) {
    t.hp -= Math.round(100 / BAL.winDays * Math.min(ratio, 2)); r.battleLog.push(`優勢。敵の残存 ${Math.max(0, Math.round(t.hp))}%`);
    if (t.hp <= 0) return resolveWin(r);
  } else {
    r.stageTimer++; r.battleLog.push(r.deployed.length ? `劣勢(戦力比 ${ratio.toFixed(2)})。押し込まれている` : '防衛戦力なし! 敵が進軍中');
    if (r.deployed.length && ratio > 0.5) t.hp -= Math.round(8 * ratio);
    const lim = BAL.stageDays[r.stage] || 99;
    if (r.stageTimer > lim) {
      const nx = STAGES[STAGES.indexOf(r.stage) + 1];
      if (!nx) return resolveLost(r);
      r.stage = nx; r.stageTimer = 0; r.cmdUsed = {};
      if (nx === 'severe') { tip('severe', '深刻段階です。地方画面で緊急コマンド(スキル)が使えます。増援か緊急求魔で立て直しを'); r.trust = Math.round(r.trust * 0.7); log(`🆘 ${r.name}: 深刻! 増援求む。信頼度低下`, 'bad'); }
      if (nx === 'critical') { r.trust = 0; log(`💀 ${r.name}: 壊滅寸前! ${BAL.stageDays.critical}日以内に立て直せなければ消滅`, 'bad'); r.deployed.forEach(id => G.monsters[id].cond = clamp(G.monsters[id].cond - 10, 0, 100)); }
      Sound.se('alert');
    }
  }
}
function resolveWin(r) {
  const t = r.threat; r.threat = null; r.stage = 'calm'; r.wins++; G.stats.threatsWon++; goal('win');
  if (chance(0.3)) queueEvent({ type: 'human', key: 'captive' });
  const bonus = RANK_VAL[t.rank] * 10; G.money += bonus; r.trust = clamp(r.trust + 6, 0, 100);
  r.deployed.forEach(id => { const m = G.monsters[id]; m.kills++; m.rel = clamp(m.rel + 2, 0, 100); if (m.type === 'ambit') m.rel = clamp(m.rel + 3, 0, 100); });
  log(`🏆 ${r.name}: ${t.kind.name}を撃退! 信頼度+6、報奨 ${bonus}G`, 'ok'); Sound.se('coin');
  G.invasion = clamp(G.invasion + 0.15, 0, 100); // 人間側被害の蓄積
}
function resolveLost(r) {
  r.threat = null; r.stage = 'lost'; r.lost = true; r.trust = 0; G.stats.regionsLost++;
  r.deployed.slice().forEach(id => { const m = G.monsters[id]; undeploy(id); m.cond = clamp(m.cond - 50, 0, 100); m.status = 'rest'; m.rest = 6; });
  log(`💥 ${r.name}が消滅した。派遣先を失い、配置魔物は大ダメージ`, 'bad'); G.reputation = clamp(G.reputation - 8, 0, 100);
  if (G.regions.filter(x => x.unlocked && !x.lost).length === 0) { G.ended = 'fired'; UI.showEnding('fired'); }
}

// ---------- イベント ----------
function queueEvent(e) { if (e.type === 'quit' && G.queue.some(q => q.type === 'quit' && q.id === e.id)) return; G.queue.push(e); }
function popEvent() { if (G.modalEvent || !G.queue.length) return; const e = G.queue.shift(); G.modalEvent = e; UI.openEvent(e); }
function closeEvent() { G.modalEvent = null; UI.closeModal(); if (G.queue.length) setTimeout(popEvent, 300); }

function monsterQuits(m, why) {
  undeploy(m.id); m.status = 'gone'; G.quitTotal++;
  if (G.day - G.lastQuitDay <= 30) G.quitStreak++; else G.quitStreak = 1; G.lastQuitDay = G.day;
  log(`😥 離職: 「${m.name}」が魔王軍を去った(${why})`, 'bad'); Sound.se('quit');
  if (G.quitStreak >= 2) { G.reputation = clamp(G.reputation - 6, 0, 100); log('「魔王軍は労働環境が悪い」との評判が広がった。召喚の質が低下する', 'bad'); }
}
function resolveQuit(id, choice) {
  const m = G.monsters[id]; if (!m || m.status === 'gone') return closeEvent();
  const q = TYPES[m.type].quit;
  if (choice === 'vacation') { giveRest(id); m.rel = clamp(m.rel + 8, 0, 100); if (chance(0.15 * q)) monsterQuits(m, '休暇では足りなかった'); else log(`慰留成功: 「${m.name}」に休暇。ひとまず落ち着いた`, 'ok'); }
  else if (choice === 'raise') { if (G.money < 80) return toast('予算不足'); G.money -= 80; m.rel = clamp(m.rel + 15, 0, 100); m.workDays = 0; log(`慰留成功: 「${m.name}」の待遇を改善(-80G)。関係性が上がった`, 'ok'); }
  else if (choice === 'spirit') { if (chance(0.5 * q + 0.15)) monsterQuits(m, '精神論では響かなかった'); else { log(`慰留成功…? 「${m.name}」は一応納得した(再発リスクあり)`, 'warn'); m.rel = clamp(m.rel - 5, 0, 100); } }
  else if (choice === 'letgo') monsterQuits(m, '本人の希望');
  closeEvent();
}
function resolveTavern(id, go) {
  const m = G.monsters[id]; if (!m || m.status === 'gone') return closeEvent();
  if (go) { m.rel = clamp(m.rel + Math.round(12 * (m.spTrait ? m.spTrait.r : 1)), 0, 100); m.cond = clamp(m.cond + 10, 0, 100); G.reputation = clamp(G.reputation + 1, 0, 100); log(`🍺 「${m.name}」と飲みに行った。関係性UP、明日のコンディション回復ボーナス`, 'ok'); }
  else { m.rel = clamp(m.rel - 6, 0, 100); log(`「${m.name}」の誘いを断った。少し寂しそうだ`, 'sys'); }
  closeEvent();
}
function maouRequestCount() { return clamp(1 + Math.floor(G.day / 120), 1, 5); }
function aptitude(m, req) { let s = 0; if (req.types.includes(m.type)) s++; if (m.skills.some(k => SKILLS[k].tags.includes(req.tag))) s++; return s; }
function resolveMaou(req, ids) {
  const n = maouRequestCount();
  if (ids === null) { G.maouTrust = clamp(G.maouTrust - 15, 0, 100); G.reconcile = clamp(G.reconcile + 1, 0, 100); log(`魔王の${req.title}要請を拒否した。魔王「……ふーん」(信頼度DOWN)`, 'warn'); G.maouLog.push({ day: G.day, title: req.title, result: '拒否' }); return closeEvent(); }
  let apt = 0; ids.forEach(id => { const m = G.monsters[id]; apt += aptitude(m, req); undeploy(id); m.status = 'gone'; if (m.justTrained && G.day - m.justTrained < 10) log(`（研修を終えたばかりの「${m.name}」が持っていかれた…）`, 'bad'); });
  if (apt >= n) { const bonus = 60 * apt; G.money += bonus; G.maouTrust = clamp(G.maouTrust + 10, 0, 100); G.invasion = clamp(G.invasion + 3 + 2 * apt, 0, 100); log(`魔王の${req.title}に${ids.length}体を供出。適性◎ 魔王「おお、使えるな」臨時ボーナス ${bonus}G。侵攻度が上昇`, 'warn'); G.maouLog.push({ day: G.day, title: req.title, result: `供出${ids.length}体/適性◎` }); Sound.se('coin'); }
  else { G.maouTrust = clamp(G.maouTrust - 10 + (ids.length ? 5 : 0), 0, 100); G.invasion = clamp(G.invasion + ids.length * 0.5, 0, 100); log(`魔王の${req.title}に${ids.length}体を供出。適性△ 魔王「まあいい」`, 'sys'); G.maouLog.push({ day: G.day, title: req.title, result: `供出${ids.length}体/適性△` }); }
  closeEvent();
}
function strikeChurch() { G.invasion = 100; log('魔王軍は教会を直接叩く決断をした。もう後戻りはできない', 'bad'); checkEnding(); UI.closeModal(); }

// ---------- 奪還遠征(消滅地方) ----------
function occupyPower(r) { return RANK_VAL[r.base] * 8 * 2; }
function resolveReclaimDay(r) {
  const ratio = r.deployed.reduce((s, id) => s + monPower(G.monsters[id], r, { attr: r.attr }), 0) / occupyPower(r);
  r.deployed.slice().forEach(id => { const m = G.monsters[id]; m.cond = clamp(m.cond - BAL.condDrainBase * TYPES[m.type].condDrain * (ratio < 1 ? 1.5 : 0.8), 0, 100); m.workDays++; if (m.cond <= 0) { undeploy(id); m.status = 'rest'; m.rest = 5; log(`負傷離脱: 「${m.name}」が${r.name}の奪還遠征から戻された`, 'bad'); } });
  if (ratio >= 1) { r.reclaim = clamp(r.reclaim + 100 / RECLAIM_DAYS, 0, 100); if (r.reclaim >= 100) { r.lost = false; r.stage = 'calm'; r.trust = 5; r.reclaim = 0; G.stats.reclaimed++; G.reputation = clamp(G.reputation + 4, 0, 100); log(`🏴 ${r.name}を奪還した! 信頼度は一からやり直し`, 'ok'); Sound.se('coin'); } }
  else r.reclaim = clamp(r.reclaim - 5, 0, 100);
}

// ---------- 酒場: 差し飲み ----------
function tavernInvite(id) {
  const m = G.monsters[id]; if (!m) return;
  if (G.tavernDay === G.day) return toast('今日はもう飲みに行った(1日1回)');
  if (G.money < TAVERN_COST) return toast('予算不足');
  G.money -= TAVERN_COST; G.tavernDay = G.day; goal('tavern');
  G.tavernScene = { id, step: 0, picked: null };
  UI.openTavernScene();
}
function tavernChoose(ci) {
  const sc = G.tavernScene; const m = G.monsters[sc.id]; const scene = TAVERN_SCENES[m.type]; const c = scene.choices[ci];
  sc.picked = ci; sc.step = 1;
  m.rel = clamp(m.rel + Math.round((c.good ? 15 : 5) * (m.spTrait ? m.spTrait.r : 1)), 0, 100); m.cond = clamp(m.cond + 6, 0, 100);
  if (c.good && m.typeShown !== m.type) { m.typeShown = m.type; sc.revealed = true; }
  log(`🍺 「${m.name}」と差し飲み。関係性${c.good ? '大幅' : '少し'}UP${sc.revealed ? `。本性が見えた: ${TYPES[m.type].name}` : ''}`, 'ok');
}
function resolveHuman(ev, ci) {
  const c = ev.choices[ci]; const e = c.eff;
  if (e.needIdle) { const idle = mons(m => m.status === 'idle'); if (!idle.length) return toast('待機中の魔物がいない'); const m = idle[0]; m.status = 'rest'; m.rest = 3; }
  if (e.money) G.money += e.money; if (e.reconcile) G.reconcile = clamp(G.reconcile + e.reconcile * 0.6, 0, 100); if (e.invasion) G.invasion = clamp(G.invasion + e.invasion * 0.6, 0, 100); if (e.maouTrust) G.maouTrust = clamp(G.maouTrust + e.maouTrust, 0, 100);
  log(`${ev.title}: ${c.t} → ${e.reconcile ? `和解+${e.reconcile} ` : ''}${e.invasion ? `侵攻+${e.invasion} ` : ''}${e.money ? `${e.money > 0 ? '+' : ''}${e.money}G` : ''}`, e.reconcile ? 'ok' : e.invasion ? 'warn' : 'sys');
  G.humanResult = c.r; UI.setModal(UI.humanHtml(ev, true)); checkEnding();
}

// ---------- 幹部報告会 ----------
function buildReport() {
  const bad = G.reputation < 40 || G.stats.regionsLost >= 2 || G.money < 0;
  const signals = EXECS.filter(e => G.execs[e.id].alive && bad && chance(0.4)).map(e => e.id);
  return { signals, budgetCut: G.maouTrust < 20 };
}
function resolveExec(execId, choice) {
  const e = G.execs[execId]; const meta = EXECS.find(x => x.id === execId);
  if (choice === 'raise') { if (G.money < 150) return toast('予算不足'); G.money -= 150; e.morale = 90; log(`幹部慰留: ${meta.name}の待遇を改善(-150G)`, 'ok'); }
  else if (choice === 'spirit') { if (chance(0.5)) { e.alive = false; log(`幹部離職: ${meta.name}が去った。${meta.penalty}`, 'bad'); Sound.se('quit'); } else log(`${meta.name}は思いとどまった(再発リスク)`, 'warn'); }
  else { e.alive = false; log(`幹部離職: ${meta.name}が去った。${meta.penalty}`, 'bad'); Sound.se('quit'); }
}

// ---------- 勇者 ----------
function startHero() {
  const cands = G.regions.filter(r => r.unlocked && !r.lost); if (!cands.length) { G.modalEvent = null; return; }
  const r = pick(cands.filter(x => x.deployed.length).length ? cands.filter(x => x.deployed.length) : cands);
  const n = G.heroCount;
  G.hero = { region: r.id, hp: 100 + 25 * n, maxHp: 100 + 25 * n, alert: clamp(75 - G.heroTalkScore * 4, 25, 90), playerHp: 100, turn: 1, log: [HERO_INTRO[Math.min(n, HERO_INTRO.length - 1)]], talkUsed: [], phase: 'player', done: null };
  Sound.bgm('bgm.hero');
}
function heroAct(action, arg) {
  const h = G.hero; const r = G.regions.find(x => x.id === h.region); if (h.done) return;
  const allies = r.deployed.map(id => G.monsters[id]);
  const allyPow = allies.reduce((s, m) => s + monPower(m, r, null), 0);
  if (action === 'attack') { const d = Math.round(12 + allyPow * 0.35 + rnd(8)); h.hp -= d; h.alert = clamp(h.alert + 8, 0, 100); h.log.push(`⚔ 総攻撃! 勇者に${d}ダメージ。警戒度+8`); Sound.se('hit'); }
  if (action === 'skill') { const m = G.monsters[arg.id]; const s = SKILLS[arg.skill]; const d = Math.round(20 + monPower(m, r, null) * 0.6); h.hp -= d; h.alert = clamp(h.alert + 6, 0, 100); h.log.push(`⚡「${m.name}」の${s.name}! 勇者に${d}ダメージ。警戒度+6`); Sound.se('hit'); }
  if (action === 'spare') { h.log.push('あなたは剣を収めさせた。「今日はここまでだ。帰れ」'); return heroFinish('spare'); }
  if (action === 'talk') { const t = HERO_TALK[arg]; h.talkUsed.push(arg); h.alert = clamp(h.alert + t.d + (G.heroCount > 0 ? -3 : 0), 0, 100); h.log.push(`💬 ${t.t}`); h.log.push(`勇者 ${t.r}`); }
  if (h.hp <= 0) return heroFinish('win');
  if (h.alert <= 0) return heroFinish('talk');
  // 勇者の反撃(交渉中は控えめ)
  const dmg = action === 'talk' ? 4 + rnd(6) : 10 + rnd(10) + G.heroCount * 3;
  if (allies.length) { const tgt = pick(allies); tgt.cond = clamp(tgt.cond - dmg, 0, 100); h.log.push(`勇者の斬撃! 「${tgt.name}」に${dmg}ダメージ`); if (tgt.cond <= 0) { undeploy(tgt.id); tgt.status = 'rest'; tgt.rest = 5; h.log.push(`「${tgt.name}」が倒れた!`); } }
  else { h.playerHp -= dmg; h.log.push(`勇者の斬撃! あなたに${dmg}ダメージ`); if (h.playerHp <= 0) return heroFinish('lose'); }
  h.turn++;
}
function heroFinish(result) {
  const h = G.hero; const r = G.regions.find(x => x.id === h.region); const n = Math.min(G.heroCount, 2);
  h.done = result;
  if (result === 'win') { h.log.push(`勇者 ${HERO_RESULT_LINES.win[n]}`); G.invasion = clamp(G.invasion + 4, 0, 100); G.reconcile = clamp(G.reconcile + 2, 0, 100); G.heroTalkScore += 1; r.trust = clamp(r.trust + 10, 0, 100); log(`勇者を撃退した(完全防衛)。勇者は教会で復活するだろう`, 'ok'); }
  if (result === 'talk') { h.log.push(`勇者 ${HERO_RESULT_LINES.talk[n]}`); G.reconcile = clamp(G.reconcile + 12, 0, 100); G.heroTalkScore += 3; log(`勇者を説得し、戦わずに撤退させた。和解度が大きく上昇`, 'ok'); }
  if (result === 'spare') { h.log.push('勇者「……殺せる、はずだ。なぜ……」勇者はふらつきながら退いた'); G.reconcile = clamp(G.reconcile + 8, 0, 100); G.heroTalkScore += 2; r.trust = clamp(r.trust + 6, 0, 100); log(`瀕死の勇者を見逃した。和解度が上昇`, 'ok'); }
  if (result === 'lose') { h.log.push('あなたは膝をついた。勇者は魔物たちを一瞥し、去っていった'); r.trust = 0; G.reputation = clamp(G.reputation - 5, 0, 100); log(`勇者に敗北。${r.name}の信頼度がリセットされた`, 'bad'); }
  G.heroCount++;
}
function endHero() { G.hero = null; Sound.bgm(G.view === 'world' ? 'bgm.map' : 'bgm.base'); closeEvent(); checkEnding(); }

// ---------- エンディング ----------
function checkEnding() {
  if (G.ended) return;
  if (G.invasion >= BAL.endThreshold) G.ended = 'invade';
  else if (G.reconcile >= BAL.endThreshold) G.ended = 'peace';
  else if (G.day >= 540 && !G.survivalShown) { G.survivalShown = true; G.ended = 'survive'; }
  if (G.ended) { Sound.bgm('bgm.ending'); UI.showEnding(G.ended); }
}

// ---------- ログ / ループ ----------
function log(text, cls = 'sys') { G.log.unshift({ day: G.day, text, cls }); if (G.log.length > 120) G.log.pop(); }
function toast(t) { UI.toast(t); }
function paused() { return G.pauseDepth > 0 || G.speed === 0 || !!G.ended; }
function tick(ms) { if (!G || paused()) return; G.acc += ms * G.speed; while (G.acc >= BAL.dayMs) { G.acc -= BAL.dayMs; processDay(); if (paused()) break; } }
