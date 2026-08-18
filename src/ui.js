// ============================================================
// UI: 画面描画・遷移・モーダル
// ============================================================
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rankCls = (r) => `rk rk-${r}`;
const rankTag = (r) => `<span class="${rankCls(r)}">${r}</span>`;
const attrTag = (a) => `<span class="attr" style="--c:${ATTRS[a].color}">${img(ATTRS[a].icon, 'ico')}${ATTRS[a].name}</span>`;
const typeName = (m) => m.typeShown ? TYPES[m.typeShown].name : (RANK_VAL[m.rank] <= 2 ? '(面接なし)' : '未診断');
const condBar = (v, cls = '') => `<span class="bar ${cls}"><i style="width:${clamp(v, 0, 100)}%"></i></span>`;
const dateStr = (d) => `${Math.floor((d - 1) / 360) + 1}年目 ${Math.floor(((d - 1) % 360) / 30) + 1}月 ${((d - 1) % 30) + 1}日`;

const UI = {
  modalStack: [], battleTimer: null,

  init() {
    $('#app').innerHTML = `
      <div id="title" class="screen title" ${bgStyle('ui.bg_map')}>
        <div class="title-box">
          <div class="title-logo">${img('ui.title_logo', 'logo')}</div>
          <p class="title-sub">人間でお困りのそこのあなたへ、ドラゴン貸します。</p>
          <button class="btn primary big" onclick="UI.startGame()">営業開始</button>
          <p class="title-note">魔王の側近として、魔物の配置・面接・研修・労務管理を回すリアルタイム経営シム</p>
        </div>
      </div>
      <div id="game" class="screen hidden">
        <header id="top"></header>
        <div id="body"><main id="main"></main><aside id="side"></aside></div>
        <div id="tipbar" class="hidden"></div>
        <div id="modal-root"></div>
        <div id="toast"></div>
      </div>`;
    Sound.bgm('bgm.title');
  },
  startGame() { newGame(); $('#title').classList.add('hidden'); $('#game').classList.remove('hidden'); this.renderAll(); Sound.bgm('bgm.map'); popEvent(); },

  renderAll() { this.renderTop(); this.renderMain(); this.renderSide(); },
  renderTop() {
    const t = $('#top'); if (!t) return;
    const spd = (s, l) => `<button class="btn tiny ${G.speed === s ? 'on' : ''}" onclick="G.speed=${s};UI.renderTop()">${l}</button>`;
    t.innerHTML = `
      <div class="top-left"><span class="brand">魔王軍、営業中。</span><span class="date">${dateStr(G.day)}</span>
        <span class="speed">${spd(0, '⏸')}${spd(1, '▶')}${spd(2, '▶▶')}${spd(4, '▶▶▶')}</span>${G.pauseDepth > 0 ? '<span class="paused">イベント中: 進行停止</span>' : ''}</div>
      <div class="top-right">
        <span class="stat money">💰 ${G.money}G</span>
        <span class="stat" title="労働環境の評判。低いと召喚の質が落ちる">評判 ${Math.round(G.reputation)}</span>
        <span class="stat" title="魔王からの信頼">魔王 ${G.maouTrust}</span>
        <span class="stat gauge-mini" title="侵攻度"><b>侵攻</b>${condBar(G.invasion, 'red')}</span>
        <span class="stat gauge-mini" title="和解度"><b>和解</b>${condBar(G.reconcile, 'blue')}</span>
        <button class="btn tiny" onclick="Sound.toggle();UI.renderTop()">${Sound.enabled ? '🔊' : '🔇'}</button>
      </div>`;
  },
  renderSide() {
    const s = $('#side'); if (!s) return;
    const idle = mons(m => m.status === 'idle').length, dep = mons(m => m.status === 'deployed').length, tr = mons(m => m.status === 'training').length, rest = mons(m => m.status === 'rest').length;
    s.innerHTML = `
      <div class="side-head"><button class="btn small" onclick="UI.openRoster()">魔物一覧 (${mons().length})</button>
        <span class="mini">待機${idle} / 配置${dep} / 研修${tr} / 休養${rest}${G.candidates.length ? ` / <b class="hl">面接待ち${G.candidates.length}</b>` : ''}</span></div>
      ${G.tut.active ? `<div class="goals"><b>はじめの手引き</b>${TUTORIAL_GOALS.map(g => `<div class="${G.tut.goals[g.key] ? 'done' : ''}">${G.tut.goals[g.key] ? '☑' : '☐'} ${g.text}</div>`).join('')}<button class="btn tiny" onclick="UI.openTutorial()">説明をもう一度</button></div>` : ''}
      <div class="log">${G.log.slice(0, 60).map(l => `<div class="l ${l.cls}"><span class="d">${l.day}日</span>${esc(l.text)}</div>`).join('')}</div>`;
  },
  renderMain() { if (G.view === 'world') this.renderWorld(); else this.renderBase(); },
  renderWorld() {
    const m = $('#main');
    const cards = G.regions.filter(r => r.unlocked).map(r => {
      const st = STAGE_INFO[r.stage]; const fc = r.forecast;
      const px = clamp(r.x, 11, 89), py = clamp(r.y, 13, 87);
      return `<div class="region ${st.cls} ${r.threat ? 'fighting' : ''}" style="left:${px}%;top:${py}%" onclick="UI.openRegion('${r.id}')">
        <div class="rg-head">${img(st.icon, 'ico')}<b>${r.name}</b>${attrTag(r.attr)}</div>
        <div class="rg-row">脅威度 ${rankTag(r.base)} <span class="stname">${st.name}</span> ${r.threat ? `<span class="hp">敵 ${Math.max(0, Math.round(r.threat.hp))}%</span>` : ''}</div>
        ${fc ? `<div class="rg-row fc">${img('ui.st_forecast', 'ico')}予告: ${rankTag(fc.rank)}${attrTag(fc.attr)} ${fc.days}日後</div>` : ''}
        ${r.threat ? `<div class="rg-row fc">${r.threat.kind.name} ${rankTag(r.threat.rank)}${attrTag(r.threat.attr)}</div>` : ''}
        <div class="rg-row">配置 ${r.deployed.length}体 ${r.deployed.map(id => rankTag(G.monsters[id].rank)).join('')}</div>
        ${r.lost ? `<div class="rg-row bad">消滅中 — 奪還 ${condBar(r.reclaim, 'purple')}</div>` : `<div class="rg-row">信頼 ${condBar(r.trust, 'gold')}</div>`}
      </div>`; }).join('');
    m.innerHTML = `<div class="world"><div class="map-frame" ${bgStyle('ui.bg_map')}>
      <div class="castle" onclick="UI.setView('base')">${img('ui.icon_castle', 'castle-img')}<div>魔王城<br><small>ズームイン ▸ 拠点</small></div></div>
      ${cards}
      <div class="hint">全地方ダッシュボード — 地方をタップで配置/戦況、魔王城をタップで拠点内へ</div></div></div>`;
  },
  renderBase() {
    const m = $('#main');
    const F = [
      ['summon', 'ui.fac_summon', '召喚の間', `面接待ち ${G.candidates.length}`],
      ['interview', 'ui.fac_interview', '面接室', G.candidates.length ? `候補 ${G.candidates.length}体` : '候補なし'],
      ['training', 'ui.fac_training', '研修所', `研修中 ${mons(x => x.status === 'training').length}`],
      ['tavern', 'ui.fac_tavern', '酒場', G.execs.tavern.alive ? '関係性構築' : '<span class="bad">マスター不在</span>'],
      ['medical', 'ui.fac_medical', '医務室', `休養中 ${mons(x => x.status === 'rest').length}`],
      ['finance', 'ui.fac_finance', '財務室', `${G.money}G`],
      ['throne', 'ui.fac_throne', '魔王の間', `次回報告会 ${G.nextReportDay - G.day}日後`],
    ];
    m.innerHTML = `<div class="base" ${bgStyle('ui.bg_base')}>
      <button class="btn small back" onclick="UI.setView('world')">◂ ズームアウト(全体マップ)</button>
      <div class="facilities">${F.map(f => `<div class="fac" onclick="UI.openFacility('${f[0]}')">${img(f[1], 'fac-img')}<b>${f[2]}</b><small>${f[3]}</small></div>`).join('')}</div></div>`;
  },
  setView(v) { G.view = v; this.renderMain(); Sound.bgm(v === 'world' ? 'bgm.map' : 'bgm.base'); },

  // ---------- モーダル ----------
  openModal(html, opts = {}) {
    const root = $('#modal-root'); const id = 'm' + Date.now();
    const div = document.createElement('div'); div.className = 'overlay'; div.id = id;
    div.innerHTML = `<div class="modal ${opts.cls || ''}" ${opts.bg ? bgStyle(opts.bg) : ''}>${opts.noClose ? '' : `<button class="close" onclick="UI.closeModal()">✕</button>`}<div class="modal-body">${html}</div></div>`;
    root.appendChild(div); this.modalStack.push({ id, refresh: opts.refresh, pause: !!opts.pause });
    if (opts.pause) G.pauseDepth++;
    this.renderTop();
  },
  closeModal() {
    const m = this.modalStack.pop(); if (!m) return; const el = document.getElementById(m.id); if (el) el.remove();
    if (m.pause) G.pauseDepth = Math.max(0, G.pauseDepth - 1);
    if (this.battleTimer && !this.modalStack.length) { clearInterval(this.battleTimer); this.battleTimer = null; }
    this.renderTop(); this.renderMain();
  },
  setModal(html) { const m = this.modalStack[this.modalStack.length - 1]; if (!m) return; const el = document.querySelector(`#${m.id} .modal-body`); if (el) el.innerHTML = html; },
  tipBanner(t) { const el = $('#tipbar'); if (!el) return; el.innerHTML = `💡 ${esc(t)} <button class="btn tiny" onclick="this.parentNode.classList.add('hidden')">✕</button>`; el.classList.remove('hidden'); clearTimeout(this._tb); this._tb = setTimeout(() => el.classList.add('hidden'), 12000); },
  toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(this._tt); this._tt = setTimeout(() => el.classList.remove('show'), 1800); },

  // ---------- 地方パネル(配置 + サイドビュー戦闘) ----------
  openRegion(rid) { G.selectedRegion = rid; this.openModal(this.regionHtml(rid), { cls: 'wide', refresh: () => this.setModal(this.regionHtml(rid)) }); this.startBattleAnim(rid); },
  regionHtml(rid) {
    const r = G.regions.find(x => x.id === rid); const st = STAGE_INFO[r.stage];
    const dep = r.deployed.map(id => G.monsters[id]);
    const idle = mons(m => m.status === 'idle');
    const t = r.threat;
    const power = t ? `戦力比 <b>${(regionPower(r) / threatPower(t)).toFixed(2)}</b>` : `戦力 ${Math.round(regionPower(r))}`;
    const battle = t ? `
      <div class="battle ${bgStyle('btl.bg_' + t.attr) ? '' : ''}" ${bgStyle('btl.bg_' + t.attr)}>
        <div class="team allies">${dep.map(m => `<div class="unit" data-id="${m.id}">${img(monImgKeys(m, 'btl'), 'sprite')}<div class="uname">${rankTag(m.rank)}${m.name}</div>${condBar(m.cond, m.cond < 30 ? 'red' : 'green')}</div>`).join('') || '<div class="empty">防衛戦力なし</div>'}</div>
        <div class="vs">VS</div>
        <div class="team enemies"><div class="unit enemy">${img(t.kind.asset, 'sprite big')}<div class="uname">${t.kind.name} ×${t.count} ${rankTag(t.rank)}${attrTag(t.attr)}</div>${condBar(t.hp, 'red')}</div></div>
      </div>
      <div class="battle-log">${(r.battleLog || []).slice(-4).map(x => `<div>${esc(x)}</div>`).join('')}</div>
      ${(r.stage === 'severe' || r.stage === 'critical') ? `<div class="cmds"><b>緊急コマンド(ノーコスト・各1回)</b> ${dep.flatMap(m => m.skills.map(s => `<button class="btn small ${r.cmdUsed[m.id + ':' + s] ? 'used' : 'primary'}" onclick="fireCommand('${rid}',${m.id},'${s}');UI.refresh()">${m.name}: ${SKILLS[s].name}</button>`)).join('') || '<span class="mini">スキル持ちの魔物がいない(研修所で習得可)</span>'}</div>` : ''}`
      : `<div class="calm-view">${r.forecast ? `${img('ui.st_forecast', 'ico')} 予告: ${r.forecast.days}日後に${r.forecast.kind.name}(${rankTag(r.forecast.rank)}${attrTag(r.forecast.attr)}、規模×${r.forecast.count})が接近。予告と実際にはブレがある` : '現在この地方に脅威はない。平常運転中'}</div>`;
    return `
      <h2>${img(st.icon, 'ico')} ${r.name} <span class="mini">脅威度${rankTag(r.base)} 必要属性${attrTag(r.attr)} 状態 <b class="${st.cls}">${st.name}</b> 信頼度 ${Math.round(r.trust)} ${condBar(r.trust, 'gold')} ${power}</span></h2>
      ${r.lost ? `<div class="calm-view"><b class="bad">この地方は消滅している。</b> 魔物を配置すると<b>奪還遠征</b>が始まる。占領軍の目安戦力 <b>${occupyPower(r)}</b>(現在 ${Math.round(regionPower(r))})。優勢な状態を${RECLAIM_DAYS}日維持すると奪還。<br>奪還進捗 ${condBar(r.reclaim, 'purple')} ${Math.round(r.reclaim)}%</div>` : battle}
      <div class="cols">
        <div><h3>配置中 (${dep.length}/5)</h3>${dep.map(m => this.monRow(m, `<button class="btn tiny" onclick="undeploy(${m.id});UI.refresh()">戻す</button>`)).join('') || '<p class="mini">未配置</p>'}</div>
        <div><h3>待機列から配置</h3><div class="scroll">${idle.map(m => this.monRow(m, `<button class="btn tiny primary" onclick="deploy(${m.id},'${rid}');UI.refresh()">配置</button>`)).join('') || '<p class="mini">待機中の魔物なし。召喚の間へ</p>'}</div>
          <div class="emg"><b>緊急求魔</b> <span class="mini">高額だが即着任(ランク値×${BAL.emergencyBase}G)</span><br>
            ${RANKS.map(k => `<button class="btn tiny" onclick="emergencyRecruit('${k}','${r.threat ? r.threat.attr : r.attr}');UI.refresh()">${k} ${RANK_VAL[k] * BAL.emergencyBase}G</button>`).join('')} <span class="mini">属性: ${ATTRS[r.threat ? r.threat.attr : r.attr].name}</span></div>
        </div>
      </div>`;
  },
  monRow(m, action = '') {
    const lim = workLimit(m); const over = lim != null && m.workDays > lim;
    return `<div class="mrow"><span class="mr-name">${rankTag(m.rank)}${attrTag(m.attr)}<b>${m.name}</b> <small>${m.species}</small></span>
      <span class="mr-type">${typeName(m)}</span>
      <span class="mr-cond" title="コンディション">${condBar(m.cond, m.cond < 30 ? 'red' : 'green')}</span>
      <span class="mr-work ${over ? 'bad' : ''}" title="連続勤務日数/規定">${m.workDays}${lim != null ? '/' + lim : ''}日</span>
      <span class="mr-skill">${m.skills.map(s => SKILLS[s].name).join('・') || '-'}</span>
      <span class="mr-act">${action}</span></div>`;
  },
  refresh() { const m = this.modalStack[this.modalStack.length - 1]; if (m && m.refresh) m.refresh(); this.renderTop(); this.renderSide(); },
  startBattleAnim(rid) {
    if (this.battleTimer) clearInterval(this.battleTimer);
    this.battleTimer = setInterval(() => {
      const r = G.regions.find(x => x.id === rid); if (!r || !r.threat) return;
      const units = document.querySelectorAll('.battle .allies .unit'); const en = document.querySelector('.battle .enemy');
      if (!units.length || !en) return;
      const u = units[rnd(units.length)]; const ratio = regionPower(r) / threatPower(r.threat);
      const atkAlly = chance(ratio / (ratio + 1));
      const src = atkAlly ? u : en, dst = atkAlly ? en : u;
      src.classList.add('lunge'); setTimeout(() => src.classList.remove('lunge'), 350);
      setTimeout(() => { dst.classList.add('hit'); const dm = document.createElement('div'); dm.className = 'dmg' + (atkAlly ? '' : ' bad'); dm.textContent = (atkAlly ? '' : '-') + (3 + rnd(12)); dst.appendChild(dm); setTimeout(() => { dst.classList.remove('hit'); dm.remove(); }, 700); }, 200);
    }, 1200);
  },

  // ---------- 施設 ----------
  openFacility(f) {
    const map = { summon: () => this.openSummon(), interview: () => this.openInterviewRoom(), training: () => this.openTraining(), tavern: () => this.openTavern(), medical: () => this.openMedical(), finance: () => this.openFinance(), throne: () => this.openThrone() };
    map[f]();
  },
  openSummon() { const h = () => `<h2>${img('ui.fac_summon', 'ico')} 召喚の間 <span class="mini">${G.execs.summoner.alive ? '' : '<b class="bad">召喚士不在: 高ランクが出ない</b>'}</span></h2>
    <p>ランダム召喚。S〜Cランクは面接室で面接してから採用。D〜Eは面接不要で即戦力。${G.reputation < 40 ? '<b class="bad">評判が悪く、召喚の質が低下中</b>' : ''}</p>
    <div class="row"><button class="btn primary" onclick="summon();UI.refresh()">召喚する (${BAL.summonCost}G)</button>
    <button class="btn" onclick="bulkSummon();UI.refresh()">D〜Eをまとめて${BAL.bulkCount}体 (${BAL.bulkCost}G)</button></div>
    <h3>面接待ちの候補 (${G.candidates.length})</h3>${G.candidates.map(id => G.monsters[id]).map(m => this.monRow(m, `<button class="btn tiny primary" onclick="UI.openInterview(${m.id})">面接へ (${INTERVIEW_COST[m.rank]}G)</button>`)).join('') || '<p class="mini">なし</p>'}`;
    this.openModal(h(), { refresh: () => this.setModal(h()) }); },
  openInterviewRoom() { const h = () => `<h2>${img('ui.fac_interview', 'ico')} 面接室</h2><p>ES(資格欄)を確認し、チャット面接で性格タイプを見極める。高ランクほど質問数が多く、面接中も現場は進行する。</p>
    ${G.candidates.map(id => G.monsters[id]).map(m => this.monRow(m, `<button class="btn tiny primary" onclick="UI.openInterview(${m.id})">面接 (${INTERVIEW_COST[m.rank]}G / ${INTERVIEW_QUESTIONS[m.rank]}問)</button>`)).join('') || '<p class="mini">候補者がいない。召喚の間で召喚を</p>'}`;
    this.openModal(h(), { refresh: () => this.setModal(h()) }); },
  openInterview(id) {
    if (!startInterview(id)) return; const m = G.monsters[id];
    const st = monStats(m);
    const h = () => { const iv = G.interview; if (!iv) return '';
      return `<div class="iv" ${bgStyle('ui.bg_interview')}>
        <div class="es"><h3>ES(資格欄)</h3>${img(monImgKeys(m, 'chr'), 'portrait')}<div><b>${m.name}</b> <small>${m.species}</small><br>${rankTag(m.rank)} ${attrTag(m.attr)} <span class="mini">${m.spNote || ''}</span><br>
          ${Object.entries(st).map(([k, v]) => `${k}${rankTag(v)}`).join(' ')}<br>スキル: ${m.skills.map(s => SKILLS[s].name).join('・') || 'なし'}<br>
          性格タイプ: <b>${iv.done ? TYPES[m.typeShown].name : `診断中(残り${iv.remaining}問)`}</b></div>
          ${iv.done ? `<p class="mini">${TYPES[m.typeShown].desc}</p><div class="row"><button class="btn primary" onclick="hireDecision(true);UI.closeModal();UI.refresh()">採用</button><button class="btn" onclick="hireDecision(false);UI.closeModal();UI.refresh()">不採用</button></div>` : ''}</div>
        <div class="chat"><h3>面接チャット</h3><div class="chatlog">${iv.history.map(x => `<div class="me">${esc(x.q)}</div><div class="them">${esc(x.a)}</div>`).join('') || '<div class="mini">質問を選んでください。答え方に本音が滲む(嘘をつく個体もいる)</div>'}</div>
          ${iv.done ? '' : `<div class="qs">${INTERVIEW_Q.map((q, i) => iv.asked.includes(i) ? '' : `<button class="btn small" onclick="askQuestion(${i});UI.refresh()">${q.q}</button>`).join('')}</div>`}</div></div>`; };
    this.openModal(h(), { cls: 'wide', refresh: () => this.setModal(h()) });
  },
  openTraining() { const h = () => { const cand = mons(m => m.status === 'idle' || m.status === 'deployed'); const tr = mons(m => m.status === 'training');
    return `<h2>${img('ui.fac_training', 'ico')} 研修所 <span class="mini">${TRAINING_COST}G / ${G.welfare.training ? 4 : TRAINING_DAYS}日 ${G.execs.training.alive ? '' : '<b class="bad">所長不在: 日数2倍</b>'}</span></h2>
    <p>スキル習得。研修中は実戦投入不可。研修修了直後は魔王に引き抜かれやすい。</p>
    <h3>研修中</h3>${tr.map(m => this.monRow(m, `<span class="mini">${SKILLS[m.training.skill].name} 残${m.training.left}日</span>`)).join('') || '<p class="mini">なし</p>'}
    <h3>受講させる</h3><div class="scroll">${cand.map(m => `<div class="mrow"><span class="mr-name">${rankTag(m.rank)}<b>${m.name}</b> <small>${m.skills.map(s => SKILLS[s].name).join('・') || 'スキルなし'}</small></span><span class="mr-act">${SKILL_KEYS.filter(s => !m.skills.includes(s)).map(s => `<button class="btn tiny" title="${SKILLS[s].desc}" onclick="startTraining(${m.id},'${s}');UI.refresh()">${SKILLS[s].name}</button>`).join('')}</span></div>`).join('') || '<p class="mini">対象なし</p>'}</div>
    <p class="mini">${SKILL_KEYS.map(s => `<b>${SKILLS[s].name}</b>: ${SKILLS[s].desc}`).join(' ／ ')}</p>`; };
    this.openModal(h(), { cls: 'wide', refresh: () => this.setModal(h()) }); },
  openTavern() { const h = () => { const list = mons(m => m.status !== 'candidate' && m.status !== 'training').sort((a, b) => a.rel - b.rel);
    return `<h2>${img('ui.fac_tavern', 'ico')} 酒場 <span class="mini">${G.execs.tavern.alive ? '' : '<b class="bad">マスター不在: 部下からの誘いは来ない</b>'}</span></h2>
      <p>魔物を<b>差し飲みに誘う</b>(${TAVERN_COST}G・1日1回)と短い会話が始まる。相手のタイプに合った返しをすると関係性が大きく上がり、<b>本性(性格タイプ)が判明</b>する。面接なしで採用したD〜E魔物や、面接で見抜けなかった相手の正体を知る手段でもある。関係性が高い魔物は辞めにくく、退職相談も収まりやすい。${G.tavernDay === G.day ? '<br><b class="hl">今日はもう飲みに行った</b>' : ''}</p>
      <h3>関係性の低い順</h3><div class="scroll tall">${list.map(m => `<div class="mrow"><span class="mr-name">${rankTag(m.rank)}<b>${m.name}</b> <small>${typeName(m)}</small></span><span class="mr-cond">${condBar(m.rel, 'gold')}</span><span class="mini">${m.rel}</span><span></span><span></span><span class="mr-act"><button class="btn tiny primary" ${G.tavernDay === G.day || G.money < TAVERN_COST ? 'disabled' : ''} onclick="tavernInvite(${m.id})">誘う</button></span></div>`).join('')}</div>`; };
    this.openModal(h(), { bg: 'ui.bg_tavern', cls: 'wide', refresh: () => this.setModal(h()) }); },
  openTavernScene() { const h = () => { const sc = G.tavernScene; const m = G.monsters[sc.id]; const scene = TAVERN_SCENES[m.type];
    return `<div class="novel" ${bgStyle('ui.bg_tavern')}>${img(monImgKeys(m, 'chr'), 'portrait')}<div><h3>差し飲み — ${m.name}(${m.rank}・${m.species})</h3>
      <p class="line">${esc(scene.open)}</p>
      ${sc.step === 0 ? `<div class="row" style="flex-direction:column;align-items:stretch">${scene.choices.map((c, i) => `<button class="btn" onclick="tavernChoose(${i});UI.setModal(UI._tsh())">${esc(c.t)}</button>`).join('')}</div>`
        : `<p class="line me">${esc(scene.choices[sc.picked].t)}</p><p class="line">${esc(scene.choices[sc.picked].r)}</p><p class="mini">${scene.choices[sc.picked].good ? esc(scene.close) : '(まあ、飲めただけでも良しとしよう)'}${sc.revealed ? `<br><b class="hl">本性が見えた: ${TYPES[m.type].name}</b> — ${TYPES[m.type].desc}` : ''}</p><div class="row"><button class="btn primary" onclick="UI.closeModal();UI.refresh()">店を出る</button></div>`}
      </div></div>`; };
    this._tsh = h; this.openModal(h(), { noClose: true }); Sound.bgm('bgm.tavern'); },
  openMedical() { const h = () => `<h2>${img('ui.fac_medical', 'ico')} 医務室 <span class="mini">${G.execs.medical.alive ? '' : '<b class="bad">室長不在: 回復半減</b>'}</span></h2>
    <h3>福利厚生(制度投資)</h3>
    <div class="row">${[['vacation', '休暇制度', '待機中の回復+2、離職率-40%。稼働率は下がる'], ['medical', '医務室拡充', '待機中の回復+3'], ['training', '研修制度拡充', '研修日数6→4日。教官引き抜きリスクと表裏一体']].map(([k, n, d]) => `<button class="btn ${G.welfare[k] ? 'used' : ''}" onclick="buyWelfare('${k}');UI.refresh()" title="${d}">${n} ${G.welfare[k] ? '導入済' : BAL.welfare[k] + 'G'}</button>`).join('')}</div>
    <h3>休暇を与える(3日・コンディション大回復・勤務日数リセット)</h3><div class="scroll">${mons(m => m.status === 'idle' || m.status === 'deployed').map(m => this.monRow(m, `<button class="btn tiny" onclick="giveRest(${m.id});UI.refresh()">休暇</button>`)).join('')}</div>
    <h3>休養中</h3>${mons(m => m.status === 'rest').map(m => this.monRow(m, `<span class="mini">残${m.rest}日</span>`)).join('') || '<p class="mini">なし</p>'}`;
    this.openModal(h(), { cls: 'wide', refresh: () => this.setModal(h()) }); },
  openFinance() { const h = () => { const safe = G.regions.filter(r => r.unlocked && !r.lost);
    return `<h2>${img('ui.fac_finance', 'ico')} 財務室 <span class="mini">${G.execs.finance.alive ? '' : '<b class="bad">財務担当不在: 税収-25%</b>'}</span></h2>
    <div class="kv"><div>資金<b>${G.money}G</b></div><div>累計税収<b>${G.stats.taxTotal}G</b></div><div>管轄地方<b>${safe.length}</b></div><div>消滅地方<b>${G.stats.regionsLost}</b></div><div>撃退数<b>${G.stats.threatsWon}</b></div><div>累計離職<b>${G.quitTotal}</b></div><div>評判<b>${Math.round(G.reputation)}</b></div><div>魔王信頼<b>${G.maouTrust}</b></div></div>
    <h3>地方別 信頼度と日次税収</h3>${safe.map(r => `<div class="mrow"><span class="mr-name"><b>${r.name}</b></span><span class="mr-cond">${condBar(r.trust, 'gold')}</span><span class="mini">${Math.round(BAL.taxPerRegion * (1 + r.trust / 100))}G/日</span></div>`).join('')}
    <p class="mini">基礎税収は守っている地方数に比例。長く守るほど信頼度→税収レートが上がる。深刻/壊滅まで放置すると信頼度が毀損。</p>`; };
    this.openModal(h(), { refresh: () => this.setModal(h()) }); },
  openThrone() { const h = () => `<h2>${img('ui.fac_throne', 'ico')} 魔王の間</h2>
    <div class="throne">${img('chr.maou', 'portrait tall')}<div><p>魔王「よう。現場は順調か? 俺は今忙しい」<br><small>(魔導砲の設計図に没頭している)</small></p>
    <div class="kv"><div>魔王の信頼<b>${G.maouTrust}</b></div><div>次回幹部報告会<b>${G.nextReportDay - G.day}日後</b></div><div>勇者襲来<b>${G.heroCount}回 / 次 ${Math.max(0, G.nextHeroDay - G.day)}日後</b></div></div>
    <p>侵攻度 ${condBar(G.invasion, 'red')} ${Math.round(G.invasion)} ／ 和解度 ${condBar(G.reconcile, 'blue')} ${Math.round(G.reconcile)}</p>
    ${G.invasion >= 60 ? `<button class="btn danger" onclick="if(confirm('教会を直接叩く。人間側との交渉は永久に閉ざされる。実行しますか?'))strikeChurch()">教会を直接叩く(侵攻エンドへ)</button>` : '<p class="mini">侵攻度60以上で「教会を直接叩く」決断が可能になる</p>'}
    <h3>エンディングへの道</h3>
    <div class="cols"><div class="route inv"><b>侵攻度を上げる</b><ul><li>魔王の無茶振りに適性のある魔物を供出(+3〜)</li><li>勇者を倒す(+4)</li><li>捕虜を魔王に献上・行商人の荷を没収・村人を脅す(+2〜3)</li><li>脅威の撃退そのものも少しずつ蓄積(+0.15)</li><li>侵攻度60以上で「教会を直接叩く」決断が可能</li></ul></div>
    <div class="route rec"><b>和解度を上げる</b><ul><li>勇者戦で<b>交渉</b>を重ね、警戒度0で撤退させる(+12)</li><li>勇者のHPが3割以下になったら<b>見逃す</b>(+8)</li><li>撃退後の捕虜を村へ帰す(+2.4)</li><li>行商人の護衛依頼を受ける・村人の使者に不戦を伝える(+3)</li><li>無茶振りを拒否する(+1)</li></ul></div></div>
    <p class="mini">どちらも閾値(100)に届かなければ、防衛経営を続けるサバイバル継続エンド。</p>
    <h3>無茶振り履歴</h3>${G.maouLog.slice(-6).reverse().map(x => `<div class="mini">${x.day}日 ${x.title}: ${x.result}</div>`).join('') || '<p class="mini">まだ無茶振りは来ていない(来る)</p>'}</div></div>`;
    this.openModal(h(), { bg: 'ui.bg_throne', refresh: () => this.setModal(h()) }); },
  openRoster() { const h = () => `<h2>魔物一覧</h2><div class="scroll tall">${mons(m => m.status !== 'candidate').sort((a, b) => RANK_VAL[b.rank] - RANK_VAL[a.rank]).map(m => this.monRow(m, `<span class="mini">${{ idle: '待機', deployed: G.regions.find(r => r.id === m.region)?.name, training: '研修中', rest: '休養' }[m.status]}</span>`)).join('')}</div>`;
    this.openModal(h(), { cls: 'wide', refresh: () => this.setModal(h()) }); },

  // ---------- イベント ----------
  openEvent(e) {
    if (e.type === 'tavern') { const m = G.monsters[e.id]; if (!m || m.status === 'gone') return closeEvent();
      this.openModal(`<div class="novel" ${bgStyle('ui.bg_tavern')}>${img(monImgKeys(m, 'chr'), 'portrait')}<div><h3>退勤後 — ${m.name}(${m.rank})</h3><p class="line">${esc(pick(TAVERN_LINES))}</p><p class="mini">付き合うと関係性UP・翌日のコンディション回復ボーナス。ただし飲んでいる間もダッシュボードは止まらない。</p>
        <div class="row"><button class="btn primary" onclick="resolveTavern(${m.id},true)">付き合う</button><button class="btn" onclick="resolveTavern(${m.id},false)">断る</button></div></div></div>`, { noClose: true }); Sound.bgm('bgm.tavern'); return; }
    if (e.type === 'quit') { const m = G.monsters[e.id]; if (!m || m.status === 'gone') return closeEvent();
      this.openModal(`<div class="novel">${img(monImgKeys(m, 'chr'), 'portrait')}<div><h3>退職相談 — ${m.name}(${m.rank}・${typeName(m)})</h3><p class="mini">理由: ${esc(e.reason)}。関係性 ${m.rel}</p><p class="line">${esc(pick(QUIT_LINES))}</p>
        <div class="row"><button class="btn primary" onclick="resolveQuit(${m.id},'vacation')">休暇を与える</button><button class="btn primary" onclick="resolveQuit(${m.id},'raise')">待遇改善 (80G)</button><button class="btn" onclick="resolveQuit(${m.id},'spirit')">精神論で慰留</button><button class="btn" onclick="resolveQuit(${m.id},'letgo')">見送る</button></div></div></div>`, { noClose: true, pause: true }); return; }
    if (e.type === 'maou') { const req = pick(MAOU_REQUESTS); const n = maouRequestCount(); const sel = new Set();
      const h = () => `<div class="novel" ${bgStyle('ui.bg_throne')}>${img('chr.maou', 'portrait tall')}<div><h3>魔王の無茶振り — ${req.title}(要求 ${n}体)</h3><p class="line">${esc(req.line)}</p>
        <p class="mini">適性: ${req.types.map(t => TYPES[t].name).join('・')} / スキル「${SKILL_KEYS.filter(k => SKILLS[k].tags.includes(req.tag)).map(k => SKILLS[k].name).join('')}」。適性が揃えば信頼UP・臨時ボーナス・<b>侵攻度加算</b>。供出した魔物は戻らない。</p>
        <div class="scroll">${mons(m => ['idle', 'deployed', 'training'].includes(m.status)).map(m => `<div class="mrow ${sel.has(m.id) ? 'sel' : ''}" onclick="UI._maouToggle(${m.id})"><span class="mr-name">${rankTag(m.rank)}<b>${m.name}</b> <small>${typeName(m)} ${m.status === 'training' ? '研修中' : m.status === 'deployed' ? '配置中' : ''}${m.justTrained && G.day - m.justTrained < 10 ? ' <b class="hl">研修修了直後</b>' : ''}</small></span><span class="mr-skill">${m.skills.map(s => SKILLS[s].name).join('・')}</span><span class="mini">適性${'★'.repeat(aptitude(m, req)) || '-'}</span></div>`).join('')}</div>
        <div class="row"><button class="btn primary" onclick="UI._maouSend()">選んだ${sel.size}体を差し出す</button><button class="btn" onclick="UI._maouRefuse()">拒否する</button></div></div></div>`;
      this._maou = { req, sel, h }; this._maouToggle = (id) => { if (sel.has(id)) sel.delete(id); else if (sel.size < n) sel.add(id); this.setModal(h()); };
      this._maouSend = () => resolveMaou(req, [...sel]); this._maouRefuse = () => resolveMaou(req, null);
      this.openModal(h(), { noClose: true, pause: true }); Sound.bgm('bgm.throne'); return; }
    if (e.type === 'report') { const rep = buildReport(); if (rep.budgetCut) { G.money -= 100; log('魔王「予算削減な。信頼が足りん」(-100G)', 'bad'); }
      const h = () => `<div class="report" ${bgStyle('ui.bg_report')}><h2>幹部報告会 — ${dateStr(G.day)}</h2>
        <div class="execs">${EXECS.map(x => `<div class="exec ${G.execs[x.id].alive ? '' : 'gone'}">${img(x.asset, 'face')}<b>${x.name}</b><small>${G.execs[x.id].alive ? x.facility : '離職'}</small></div>`).join('')}</div>
        <div class="kv"><div>資金<b>${G.money}G</b></div><div>累計税収<b>${G.stats.taxTotal}G</b></div><div>撃退<b>${G.stats.threatsWon}</b></div><div>消滅地方<b>${G.stats.regionsLost}</b></div><div>離職<b>${G.quitTotal}</b></div><div>評判<b>${Math.round(G.reputation)}</b></div><div>魔王信頼<b>${G.maouTrust}</b></div><div>侵攻/和解<b>${Math.round(G.invasion)}/${Math.round(G.reconcile)}</b></div></div>
        ${rep.signals.filter(id => G.execs[id].alive).map(id => { const x = EXECS.find(z => z.id === id); return `<div class="novel small">${img(x.asset, 'face')}<div><b>${x.name}</b>「……この環境では、私も潮時かと」<br><small>離職すると: ${x.penalty}</small><div class="row"><button class="btn primary" onclick="resolveExec('${id}','raise');UI._rep.signals=UI._rep.signals.filter(z=>z!=='${id}');UI.setModal(UI._reph())">待遇改善 (150G)</button><button class="btn" onclick="resolveExec('${id}','spirit');UI._rep.signals=UI._rep.signals.filter(z=>z!=='${id}');UI.setModal(UI._reph())">精神論</button><button class="btn" onclick="resolveExec('${id}','letgo');UI._rep.signals=UI._rep.signals.filter(z=>z!=='${id}');UI.setModal(UI._reph())">見送る</button></div></div></div>`; }).join('') || '<p>幹部一同「特に問題ありません」魔王「じゃ、解散」</p>'}
        ${rep.signals.filter(id => G.execs[id].alive).length ? '' : `<button class="btn primary" onclick="closeEvent()">報告会を終える</button>`}</div>`;
      this._rep = rep; this._reph = h; this.openModal(h(), { noClose: true, pause: true }); Sound.bgm('bgm.throne'); return; }
    if (e.type === 'tutorial') { this.openTutorial(true); return; }
    if (e.type === 'human') { const ev = HUMAN_EVENTS.find(x => x.key === e.key); G.humanResult = null; this.openModal(this.humanHtml(ev, false), { noClose: true, pause: true }); return; }
    if (e.type === 'hero') { tip('hero', '勇者襲来。攻撃/スキルは警戒度を上げ、交渉は下げます。HPを削れば完全防衛、警戒度0で交渉撤退(和解度大幅UP)。瀕死なら見逃すことも'); startHero(); if (!G.hero) return; this.openModal(this.heroHtml(), { cls: 'wide', noClose: true, pause: true }); return; }
  },
  humanHtml(ev, done) {
    return `<div class="novel">${img('chr.hero_face', 'portrait', ev.title)}<div><h3>${ev.title}</h3><p class="line">${esc(ev.line)}</p>
      ${done ? `<p class="line">${esc(G.humanResult)}</p><div class="row"><button class="btn primary" onclick="closeEvent()">閉じる</button></div>`
        : `<div class="row" style="flex-direction:column;align-items:stretch">${ev.choices.map((c, i) => `<button class="btn" onclick="resolveHuman(HUMAN_EVENTS.find(x=>x.key==='${ev.key}'),${i})">${esc(c.t)} <small class="mini">${c.eff.reconcile ? `和解+${c.eff.reconcile}` : ''} ${c.eff.invasion ? `侵攻+${c.eff.invasion}` : ''} ${c.eff.money ? `${c.eff.money > 0 ? '+' : ''}${c.eff.money}G` : ''}</small></button>`).join('')}</div>`}</div></div>`;
  },
  openTutorial(isEvent) { let page = 0; const h = () => { const p = TUTORIAL_PAGES[page]; return `<div class="tut"><div class="mini">${page + 1} / ${TUTORIAL_PAGES.length}</div><h2>${p.h}</h2><p>${p.b}</p>
      <div class="row">${page > 0 ? `<button class="btn" onclick="UI._tutGo(-1)">◂ 戻る</button>` : ''}${page < TUTORIAL_PAGES.length - 1 ? `<button class="btn primary" onclick="UI._tutGo(1)">次へ ▸</button>` : `<button class="btn primary" onclick="${isEvent ? 'closeEvent()' : 'UI.closeModal()'}">営業を始める</button>`}<button class="btn small" onclick="${isEvent ? 'closeEvent()' : 'UI.closeModal()'}">スキップ</button></div></div>`; };
    this._tutGo = (d) => { page = clamp(page + d, 0, TUTORIAL_PAGES.length - 1); this.setModal(h()); };
    this.openModal(h(), { noClose: true, pause: true }); },
  heroHtml() {
    const h = G.hero; const r = G.regions.find(x => x.id === h.region); const dep = r.deployed.map(id => G.monsters[id]);
    return `<div class="hero-scene"><h2>⚠ 勇者襲来 — ${r.name}(${G.heroCount + 1}回目)</h2>
      <p class="mini">通常の脅威と異なり、配置だけでは対処できない。あなたが現地に赴くため他地方の進行は停止中。攻撃/スキルは警戒度を上げ、交渉は下げる。HPを削り切れば完全防衛、警戒度を0にすれば交渉撤退。</p>
      <div class="battle hero" ${bgStyle('btl.bg_' + r.attr)}>
        <div class="team allies"><div class="unit">${img('btl.player', 'sprite')}<div class="uname">あなた</div>${condBar(h.playerHp, 'green')}</div>${dep.map(m => `<div class="unit">${img(monImgKeys(m, 'btl'), 'sprite')}<div class="uname">${rankTag(m.rank)}${m.name}</div>${condBar(m.cond, m.cond < 30 ? 'red' : 'green')}</div>`).join('')}</div>
        <div class="vs">VS</div>
        <div class="team enemies"><div class="unit enemy">${img('btl.enemy_hero', 'sprite big')}<div class="uname">勇者</div>HP ${condBar(h.hp / h.maxHp * 100, 'red')}<br>警戒度 ${condBar(h.alert, 'purple')} ${h.alert}</div></div>
      </div>
      <div class="battle-log tall">${h.log.slice(-6).map(x => `<div>${esc(x)}</div>`).join('')}</div>
      ${h.done ? `<div class="row"><button class="btn primary" onclick="endHero()">${{ win: '完全防衛 — 戦闘終了', talk: '交渉で撤退 — 戦闘終了', lose: '敗北 — 戦闘終了', spare: '見逃した — 戦闘終了' }[h.done]}</button></div>` : `
      <div class="hero-cmds"><div class="row"><b>ターン${h.turn}</b>
        <button class="btn danger" onclick="heroAct('attack');UI.setModal(UI.heroHtml())">攻撃(全員)</button>
        ${h.hp <= h.maxHp * 0.3 ? `<button class="btn primary" onclick="heroAct('spare');UI.setModal(UI.heroHtml())">見逃す(和解度UP)</button>` : ''}
        ${dep.flatMap(m => m.skills.map(s => `<button class="btn" onclick="heroAct('skill',{id:${m.id},skill:'${s}'});UI.setModal(UI.heroHtml())">スキル: ${m.name}の${SKILLS[s].name}</button>`)).join('')}</div>
        <div class="talks"><b>交渉</b> ${HERO_TALK.map((t, i) => h.talkUsed.includes(i) ? '' : `<button class="btn small" onclick="heroAct('talk',${i});UI.setModal(UI.heroHtml())">${esc(t.t)}</button>`).join('')}</div></div>`}
    </div>`;
  },
  showEnding(kind) {
    const E = { invade: ['侵攻エンド', 'ui.bg_ending_invade', '魔王軍は教会を落とし、人間の国々は次々と魔物領に塗り替えられていった。魔王「思ったより早かったな。おまえのおかげだ、側近」——あなたは、最後まで残業していた。'],
      peace: ['和解エンド', 'ui.bg_ending_peace', '勇者は剣を置き、人間社会への橋渡し役となった。「魔物は害獣ではない」——その認識が広まるには何年もかかるだろう。だが今日も魔王軍は営業中だ。人間からの依頼も、少しずつ増えている。'],
      survive: ['サバイバル継続', 'ui.bg_ending_survive', '侵攻もせず、和解もせず。魔王軍は今日も地方を守り、面接をし、飲み会に付き合い、無茶振りをかわしている。それはそれで、悪くない日々かもしれない。(ゲームは続行できます)'],
      fired: ['解任エンド', 'ui.bg_ending_invade', '管轄する地方はすべて消滅した。魔王「……で、おまえ何やってたの?」——側近は解任された。'] };
    const [t, bg, txt] = E[kind];
    this.openModal(`<div class="ending"><h1>${t}</h1><p>${txt}</p><div class="kv"><div>到達日<b>${dateStr(G.day)}</b></div><div>侵攻/和解<b>${Math.round(G.invasion)}/${Math.round(G.reconcile)}</b></div><div>撃退<b>${G.stats.threatsWon}</b></div><div>離職<b>${G.quitTotal}</b></div></div>
      <div class="row">${kind === 'survive' ? `<button class="btn primary" onclick="G.ended=null;UI.closeModal();Sound.bgm('bgm.map')">営業を続ける</button>` : ''}<button class="btn" onclick="location.reload()">タイトルへ</button></div></div>`, { bg, noClose: true, pause: true });
  },
};

// ---------- メインループ ----------
window.addEventListener('DOMContentLoaded', () => {
  UI.init();
  let last = performance.now(), frame = 0;
  setInterval(() => {
    const now = performance.now(); const dt = now - last; last = now;
    if (!G) return; const dayBefore = G.day; tick(dt);
    frame++;
    if (G.day !== dayBefore || frame % 2 === 0) { UI.renderTop(); if (G.day !== dayBefore) { UI.renderMain(); UI.renderSide(); const m = UI.modalStack[UI.modalStack.length - 1]; if (m && m.refresh && !G.modalEvent) m.refresh(); } }
  }, 250);
});
