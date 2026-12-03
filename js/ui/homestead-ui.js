/* ============ homestead-ui.js — 宝可梦家园独立局外界面（含 2D 捕捉剧场 & 十连同屏捕捉） ============ */
G.HomesteadUI = (() => {
  G.I18n?.add?.({ 'Hogar Pokémon': 'Pokémon Homestead', 'Pokémon debilitados (24 h)': 'Fainted Pokémon (24h stay)' });
  G.I18n?.addChinese?.({ 'Hogar Pokémon': '宝可梦家园', 'Pokémon debilitados (24 h)': '战斗晕倒宝可梦（24 小时安置）' });
  const $ = id => document.getElementById(id);
  const L = (es, en, zh) => G.I18n?.lang === 'zh' ? zh : G.I18n?.lang === 'en' ? en : es;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let ticker = null;
  let busy = false;

  function fmtLeft(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return [h, m, s].map(v => String(v).padStart(2, '0')).join(':');
  }

  function stopTicker() {
    if (ticker) { clearInterval(ticker); ticker = null; }
  }

  function updateCountdowns() {
    if (!G.UI?.isOpen?.('scr-homestead')) { stopTicker(); return; }
    const now = Date.now();
    let expiredAny = false;
    document.querySelectorAll('#homestead-grid [data-expires]').forEach(el => {
      const left = Number(el.dataset.expires) - now;
      if (left <= 0) expiredAny = true;
      else el.textContent = L('Queda ', 'Left ', '剩余 ') + fmtLeft(left);
    });
    if (expiredAny) {
      G.Homestead.prune();
      G.DB.commit(true);
      render();
    }
  }

  function open() {
    busy = false;
    G.Homestead.prune();
    G.UI.show('scr-homestead');
    render();
    stopTicker();
    ticker = setInterval(updateCountdowns, 1000);
  }

  function close() {
    if (busy) return;
    stopTicker();
    G.MenuUI?.open?.();
  }

  function init() {
    $('homestead-close')?.addEventListener('click', close);
  }

  function attachEdgeControls(topBar, onCloseGuard) {
    const btnSound = topBar.querySelector('[data-cap-sound]');
    const btnMotion = topBar.querySelector('[data-cap-motion]');
    const btnClose = topBar.querySelector('[data-cap-close]');
    const sync = () => {
      if (btnSound && G.CaptureStage?.audio) {
        btnSound.textContent = G.CaptureStage.audio.isMuted()
          ? L('🔇 Silencio', '🔇 Muted', '🔇 音效：关')
          : L('🔊 Sonido', '🔊 Sound', '🔊 音效：开');
      }
      if (btnMotion && G.CaptureStage) {
        btnMotion.textContent = G.CaptureStage.prefersReducedMotion()
          ? L('✨ Menos FX', '✨ Low FX', '✨ 减震减闪：开')
          : L('✨ FX normal', '✨ Full FX', '✨ 减震减闪：关');
      }
    };
    sync();
    btnSound?.addEventListener('click', () => {
      if (!G.CaptureStage?.audio) return;
      const next = !G.CaptureStage.audio.isMuted();
      G.CaptureStage.audio.setMuted(next);
      if (!next) G.CaptureStage.audio.unlock();
      sync();
    });
    btnMotion?.addEventListener('click', () => {
      if (!G.CaptureStage) return;
      G.CaptureStage.setReduceMotion(!G.CaptureStage.prefersReducedMotion());
      sync();
    });
    btnClose?.addEventListener('click', () => onCloseGuard?.());
    return { sync };
  }

  // 单只宝可梦 2D 剧场捕捉（点击“投出精灵球”时结算结果并驱动 2D 舞台演出）
  async function playSingleCaptureModal(entry, ballId, save) {
    const mon = G.DEX_BY[entry.dex];
    const ball = G.Capture.BALLS.find(b => b.id === ballId) || G.Capture.BALLS[0];
    const lang = G.I18n?.lang === 'zh' ? 'zh' : G.I18n?.lang === 'en' ? 'en' : 'es';

    const overlay = document.createElement('div');
    overlay.id = 'homestead-attempt-overlay';
    overlay.className = 'capture-modal-backdrop';

    const shell = document.createElement('div');
    shell.className = 'capture-modal-shell';

    const topBar = document.createElement('div');
    topBar.className = 'capture-edge-bar top';
    topBar.innerHTML = `
      <span class="capture-edge-title">${entry.shiny ? '★ ' : ''}${G.T(mon.name)}${entry.shiny ? ' (' + L('Shiny', 'Shiny', '闪光') + ')' : ''}</span>
      <div class="capture-edge-toggles">
        <button type="button" class="capture-pill-btn" data-cap-sound></button>
        <button type="button" class="capture-pill-btn" data-cap-motion></button>
        <button type="button" class="capture-pill-btn" data-cap-close>✕</button>
      </div>`;

    const viewport = document.createElement('div');
    viewport.className = 'capture-stage-viewport';

    const throwBtn = document.createElement('button');
    throwBtn.type = 'button';
    throwBtn.id = 'hs-throw-btn';
    throwBtn.className = 'capture-throw-btn' + (ballId === 'masterball' ? ' master' : '');
    throwBtn.textContent = ballId === 'masterball'
      ? L('Lanzar Master Ball', 'Throw Master Ball', '投出大师球')
      : L('Lanzar Poké Ball', 'Throw Poké Ball', '投出精灵球');
    viewport.appendChild(throwBtn);

    const extra = document.createElement('div');
    extra.className = 'hs-attempt-extra';

    shell.append(topBar, viewport, extra);
    overlay.appendChild(shell);
    document.body.appendChild(overlay);

    const stage = G.CaptureStage.create(viewport, {
      dex: entry.dex,
      shiny: entry.shiny,
      ballId
    });

    let thrown = false;
    let finished = false;
    let res = null;

    return new Promise(resolve => {
      const cleanup = () => {
        stage.destroy();
        G.NobilityUI?.refreshBadge?.();
        overlay.remove();
        resolve(res);
      };

      attachEdgeControls(topBar, () => {
        if (!thrown || finished) cleanup();
      });

      overlay.addEventListener('click', e => {
        if (e.target === overlay && (!thrown || finished)) cleanup();
      });

      throwBtn.onclick = async () => {
        if (thrown) return;
        thrown = true;

        // 3. 结果与动画严格分离：在投球动画第 1 帧前立即完成捕捉判定与掉落结算
        res = G.Homestead.attempt(entry.id, ballId, save);
        if (!res || res.expired) {
          if (res?.expired) G.UI.toast(L('Este Pokémon ya se marchó.', 'That Pokémon already left.', '该宝可梦已超时离开家园。'));
          cleanup();
          return;
        }

        const seed = ((Date.now() & 0x7fffffff) ^ (entry.dex * 2654435761)) >>> 0 || 13579;
        throwBtn.classList.add('fading');
        topBar.querySelector('[data-cap-close]').disabled = true;

        await stage.playCapture({ success: !!res.caught, seed, ballId });
        topBar.querySelector('[data-cap-close]').disabled = false;

        const medalText = res.medals
          ? L(
              `+${res.medals.total} Medallas de la Liga` + (res.medals.bonus ? ` (base ${res.medals.base} + calidad +${res.medals.bonus})` : ''),
              `+${res.medals.total} League Medals` + (res.medals.bonus ? ` (base ${res.medals.base} + tier +${res.medals.bonus})` : ''),
              `获得 +${res.medals.total} 联盟勋章` + (res.medals.bonus ? `（基础 ${res.medals.base} + 品质奖励 +${res.medals.bonus}）` : '')
            )
          : '';
        const lvUpNote = res.nobility?.leveledUp
          ? L(
              `¡Rango de Nobleza subió a Nv.${res.nobility.after.level}!`,
              `League Nobility reached Lv.${res.nobility.after.level}!`,
              `联盟训练家爵位提升至 Lv.${res.nobility.after.level}！`
            )
          : '';

        if (res.caught) {
          G.Progress?.checkAch?.();
          const tiers = G.Nobility?.IV_TIERS || [];
          const targetTierId = res.ivTier?.id || 'common';
          const targetIdx = Math.max(0, tiers.findIndex(t => t.id === targetTierId));
          const tierBadge = document.createElement('div');
          tierBadge.className = 'hs-tier-badge';
          extra.appendChild(tierBadge);

          for (let step = 0; step <= targetIdx; step++) {
            const t = tiers[step];
            tierBadge.dataset.tier = t.id;
            tierBadge.style.setProperty('--tier-color', t.color);
            tierBadge.style.setProperty('--tier-glow', t.glow);
            tierBadge.innerHTML = `<span class="hs-tier-name">${t.label[lang] || t.label.zh}</span>`
              + (step === targetIdx ? `<span class="hs-tier-avg">${L('Media IV', 'Avg IV', '个体均值')} ${res.ivAvg.toFixed(1)}</span>` : '');
            shell.style.borderColor = t.color;
            shell.style.boxShadow = `0 0 ${14 + step * 10}px ${t.glow}, 0 20px 60px rgba(0,0,0,.65)`;
            tierBadge.classList.remove('jump');
            void tierBadge.offsetWidth;
            tierBadge.classList.add('jump');
            G.Audio?.sfx?.(step === targetIdx ? (targetIdx >= 3 ? 'legend' : 'confirm') : 'tick');
            await wait(step === targetIdx ? 360 : 320 + step * 50);
          }

          if (Array.isArray(res.iv) && res.iv.length === 8) {
            // Match Pokédex (dex-ui.js & progression-mon.js) exact IV mapping:
            // iv[0]=HP, iv[1]=ATK, iv[3]=SPA, iv[4]=DEF, iv[5]=SPD, iv[2]=SPE, iv[6]=AGI, iv[7]=STA
            const statDefs = [
              { idx: 0, zh: '生命', en: 'HP', es: 'PS' },
              { idx: 1, zh: '物攻', en: 'ATK', es: 'AT.F' },
              { idx: 3, zh: '特攻', en: 'SPA', es: 'AT.E' },
              { idx: 4, zh: '物防', en: 'DEF', es: 'DF.F' },
              { idx: 5, zh: '特防', en: 'SPD', es: 'DF.E' },
              { idx: 2, zh: '速度', en: 'SPE', es: 'VEL' },
              { idx: 6, zh: '敏捷', en: 'AGI', es: 'AGI' },
              { idx: 7, zh: '耐力', en: 'STA', es: 'RES' }
            ];
            const ivGrid = document.createElement('div');
            ivGrid.className = 'hs-iv-grid';
            for (const st of statDefs) {
              const v = res.iv[st.idx];
              const cell = document.createElement('div');
              cell.className = 'hs-iv-cell' + (v >= 30 ? ' max' : '') + (res.grant?.ivRaised?.includes(st.idx) ? ' up' : '');
              cell.innerHTML = `<small>${st[lang] || st.zh}</small><b>${v}</b>`;
              ivGrid.appendChild(cell);
            }
            extra.appendChild(ivGrid);
          }
        } else {
          const leaveNote = document.createElement('div');
          leaveNote.style.cssText = 'font-size:13px;color:#fda4af;font-weight:700;';
          leaveNote.textContent = L(
            `¡${G.T(mon.name)} se escapó y abandonó el Hogar!`,
            `${G.T(mon.name)} broke free and left the Homestead!`,
            `${G.T(mon.name)} 挣脱后离开了宝可梦家园。`
          );
          extra.appendChild(leaveNote);
        }

        if (medalText) {
          const mBox = document.createElement('div');
          mBox.className = 'hs-medal-gain' + (res.caught ? '' : ' fail');
          mBox.innerHTML = `<b>${medalText}</b>` + (lvUpNote ? `<div class="hs-lvup">${lvUpNote}</div>` : '');
          extra.appendChild(mBox);
        }

        finished = true;
        const btnRow = document.createElement('div');
        btnRow.className = 'capture-result-actions';

        const replayBtn = document.createElement('button');
        replayBtn.type = 'button';
        replayBtn.className = 'btn small ghost';
        replayBtn.textContent = L('Repetir animación', 'Replay', '重播演出');
        replayBtn.onclick = async () => {
          if (stage.isPlaying) return;
          replayBtn.disabled = true;
          await stage.replay();
          replayBtn.disabled = false;
        };

        const doneBtn = document.createElement('button');
        doneBtn.type = 'button';
        doneBtn.id = 'hs-confirm-btn';
        doneBtn.className = 'btn small gold';
        doneBtn.textContent = L('Confirmar', 'Confirm', '确认');
        doneBtn.onclick = cleanup;

        btnRow.append(replayBtn, doneBtn);
        extra.appendChild(btnRow);
      };
    });
  }

  // 多实例同屏捕捉（最高十连捕捉同时播放）
  async function playBatchCaptureModal(entries, save) {
    const count = entries.length;
    if (!count) return;

    const overlay = document.createElement('div');
    overlay.id = 'homestead-attempt-overlay';
    overlay.className = 'capture-modal-backdrop';

    const shell = document.createElement('div');
    shell.className = 'capture-modal-shell batch-mode';

    const topBar = document.createElement('div');
    topBar.className = 'capture-edge-bar top';
    topBar.innerHTML = `
      <span class="capture-edge-title">${L(`Captura múltiple ×${count}`, `Multi-Capture ×${count}`, `同屏批量捕捉 ×${count}`)}</span>
      <div class="capture-edge-toggles">
        <button type="button" class="capture-pill-btn" data-cap-sound></button>
        <button type="button" class="capture-pill-btn" data-cap-motion></button>
        <button type="button" class="capture-pill-btn" data-cap-close>✕</button>
      </div>`;

    const viewport = document.createElement('div');
    viewport.className = 'capture-stage-viewport multi-grid';

    const stages = entries.map((entry, idx) => {
      const cell = document.createElement('div');
      cell.className = 'capture-multi-cell';
      const label = document.createElement('span');
      label.className = 'capture-multi-name';
      label.textContent = (entry.shiny ? '★ ' : '') + G.T(G.DEX_BY[entry.dex]?.name || '');
      cell.appendChild(label);
      viewport.appendChild(cell);
      return G.CaptureStage.create(cell, {
        dex: entry.dex,
        shiny: entry.shiny,
        ballId: 'pokeball',
        compact: true,
        audioGain: idx === 0 ? 0.9 : 0
      });
    });

    const extra = document.createElement('div');
    extra.className = 'hs-attempt-extra';

    const throwAllBtn = document.createElement('button');
    throwAllBtn.type = 'button';
    throwAllBtn.id = 'hs-throw-all-btn';
    throwAllBtn.className = 'btn gold';
    throwAllBtn.textContent = L(`Lanzar ${count} Poké Balls`, `Throw ${count} Poké Balls`, `同时投出 ${count} 颗精灵球`);
    extra.appendChild(throwAllBtn);

    shell.append(topBar, viewport, extra);
    overlay.appendChild(shell);
    document.body.appendChild(overlay);

    let thrown = false;
    let finished = false;
    const results = [];

    return new Promise(resolve => {
      const cleanup = () => {
        for (const s of stages) s.destroy();
        G.NobilityUI?.refreshBadge?.();
        overlay.remove();
        resolve(results);
      };

      attachEdgeControls(topBar, () => {
        if (!thrown || finished) cleanup();
      });

      throwAllBtn.onclick = async () => {
        if (thrown) return;
        thrown = true;
        throwAllBtn.remove();
        topBar.querySelector('[data-cap-close]').disabled = true;

        const baseSeed = (Date.now() & 0x7fffffff) || 98765;
        const promises = entries.map((entry, idx) => {
          const r = G.Homestead.attempt(entry.id, 'pokeball', save);
          const ok = !!(r && !r.expired && r.caught);
          if (r && !r.expired) results.push({ entry, res: r });
          const seed = (baseSeed + (idx + 1) * 104729) >>> 0;
          return stages[idx].playCapture({ success: ok, seed, ballId: 'pokeball' });
        });

        await Promise.all(promises);
        topBar.querySelector('[data-cap-close]').disabled = false;
        finished = true;

        const caughtList = results.filter(x => x.res.caught);
        const totalMedals = results.reduce((sum, x) => sum + (x.res.medals?.total || 0), 0);
        if (caughtList.length) G.Progress?.checkAch?.();

        const summary = document.createElement('div');
        summary.className = 'hs-medal-gain';
        const caughtNames = caughtList.map(x => `${G.T(G.DEX_BY[x.entry.dex].name)}(${x.res.ivTier?.label?.zh || '普通'})`).join('、');
        summary.innerHTML = `<b>${L(
          `Capturados ${caughtList.length}/${results.length} · +${totalMedals} Medallas de la Liga`,
          `Caught ${caughtList.length}/${results.length} · +${totalMedals} League Medals`,
          `批量结果：成功捕获 ${caughtList.length} / ${results.length} 只 · 共获 +${totalMedals} 联盟勋章`
        )}</b>${caughtNames ? `<div style="font-size:12px;color:#86efac;margin-top:4px">${L('Capturas: ', 'Caught: ', '捕获名单：')}${caughtNames}</div>` : ''}`;
        extra.appendChild(summary);

        const btnRow = document.createElement('div');
        btnRow.className = 'capture-result-actions';
        const replayBtn = document.createElement('button');
        replayBtn.type = 'button';
        replayBtn.className = 'btn small ghost';
        replayBtn.textContent = L('Repetir ×' + count, 'Replay ×' + count, '重播同屏演出');
        replayBtn.onclick = async () => {
          if (stages.some(s => s.isPlaying)) return;
          replayBtn.disabled = true;
          await Promise.all(stages.map(s => s.replay()));
          replayBtn.disabled = false;
        };

        const doneBtn = document.createElement('button');
        doneBtn.type = 'button';
        doneBtn.id = 'hs-confirm-btn';
        doneBtn.className = 'btn small gold';
        doneBtn.textContent = L('Confirmar', 'Confirm', '确认');
        doneBtn.onclick = cleanup;

        btnRow.append(replayBtn, doneBtn);
        extra.appendChild(btnRow);
      };
    });
  }

  function render() {
    const body = $('homestead-body');
    if (!body) return;
    const save = G.DB.save;
    const items = G.Homestead.list(save);
    const pity = G.Homestead.pityInfo(save);
    const balls = save?.pokeballs || { pokeball: 0, masterball: 0 };
    const ballSvg = G.CaptureUI?.ballSvg || (() => '');
    const batchCount = Math.min(10, items.length, balls.pokeball || 0);

    const bar = $('homestead-balls-bar');
    if (bar) {
      const pokeDef = G.Capture.BALLS[0], masterDef = G.Capture.BALLS[1];
      const nob = G.Nobility?.view ? G.Nobility.view(save) : null;
      bar.innerHTML = `
        <span class="homestead-pill">${ballSvg(pokeDef)}<b>${L('Poké Ball', 'Poké Ball', '精灵球')} ×${balls.pokeball || 0}</b></span>
        <span class="homestead-pill master">${ballSvg(masterDef)}<b>${L('Master Ball', 'Master Ball', '大师球')} ×${balls.masterball || 0}</b></span>
        <span class="homestead-pill pity ${pity.boosted ? 'boosted' : ''}">
          ${pity.boosted
            ? L(`Garantía activa: ${pity.pct}% (${pity.fails} fallos)`, `Pity active: ${pity.pct}% (${pity.fails} fails)`, `精灵球捕获率 ${pity.pct}%（保底已触发 · 失败 ${pity.fails} 次）`)
            : L(`Probabilidad base: 2% (${pity.fails}/50 fallos)`, `Base rate: 2% (${pity.fails}/50 fails)`, `精灵球捕获率 2%（已累计失败 ${pity.fails}/50 次，满 50 次后每次 +2%）`)}
        </span>
        ${nob ? `<button type="button" class="homestead-pill nobility" id="hs-nobility-btn">${L(`Nobleza Nv.${nob.level} (${nob.xp}/${nob.xpNext})`, `Nobility Lv.${nob.level} (${nob.xp}/${nob.xpNext})`, `联盟爵位 Lv.${nob.level}（${nob.xp}/${nob.xpNext} 勋章）`)}</button>` : ''}
        ${batchCount >= 2 ? `<button type="button" class="homestead-pill batch" id="hs-batch-btn">⚡ ${L(`Capturar ×${batchCount}`, `Multi-Catch ×${batchCount}`, batchCount === 10 ? '十连精灵球捕捉' : `批量捕捉 ×${batchCount}`)}</button>` : ''}
        <button type="button" class="homestead-pill demo" id="hs-demo-btn">🎬 ${L('Demo de Captura', 'Capture Demo', '捕捉演出演示')}</button>`;
      $('hs-nobility-btn')?.addEventListener('click', () => G.NobilityUI?.open?.());
      $('hs-demo-btn')?.addEventListener('click', () => {
        if (busy) return;
        G.CaptureStage?.openDemo?.({ dex: items[0]?.dex || save?.partner || 25, shiny: !!items[0]?.shiny });
      });
      $('hs-batch-btn')?.addEventListener('click', async () => {
        if (busy || batchCount < 2) return;
        busy = true;
        try {
          await playBatchCaptureModal(items.slice(0, batchCount), save);
        } finally {
          busy = false;
          render();
        }
      });
    }

    body.replaceChildren();

    const tip = document.createElement('p');
    tip.className = 'homestead-note';
    tip.textContent = L(
      'Normales/Élite aturdidos entran directo al Hogar; Jefes requieren 5 s cerca. Permanecen 24 h con 1 intento: capturar da IV y Medallas de la Liga; fallar da 50 Medallas y hace que se marche.',
      'Stunned normal/elite foes transfer straight here; bosses need 5s nearby. Each stays 24h for 1 attempt: catching rolls IVs & grants League Medals; failing gives 50 Medals and it leaves.',
      '普通/精英击败眩晕后自动进入家园，首领晕倒后靠近 5 秒移送。每只停留 24 小时且仅可捕捉 1 次：捕获成功随机个体并获联盟勋章，失败获 50 勋章并立即离开。'
    );
    body.appendChild(tip);

    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'homestead-empty';
      empty.innerHTML = `<b>${L('No hay Pokémon en el Hogar', 'No Pokémon resting here yet', '家园里还没有待捕捉的宝可梦')}</b>
        <p>${L('Derrota Pokémon en combate para aturdirlos o usa «Demo de Captura» arriba para probar la escena 2D.', 'Defeat foes in battle to stun them here, or click "Capture Demo" above to preview the 2D animation.', '在战斗中击败宝可梦触发眩晕即可入驻；也可点击上方「🎬 捕捉演出演示」随时体验 2D 捕捉动画与十连同屏演出。')}</p>`;
      body.appendChild(empty);
      return;
    }

    const grid = document.createElement('div');
    grid.id = 'homestead-grid';
    grid.className = 'homestead-grid';
    const now = Date.now();
    const catLabel = { normal: L('Normal', 'Normal', '普通'), elite: L('Élite', 'Elite', '精英'), boss: L('Jefe', 'Boss', '首领') };

    for (const entry of items) {
      const mon = G.DEX_BY[entry.dex];
      if (!mon) continue;
      const owned = !!G.DB?.owns(entry.dex);
      const card = document.createElement('article');
      card.className = 'homestead-card' + (entry.shiny ? ' shiny' : '');

      const top = document.createElement('div');
      top.className = 'homestead-card-top';
      top.innerHTML = `<span class="hs-cat ${entry.cat}">${catLabel[entry.cat] || ''}</span>
        <span class="hs-timer" data-expires="${entry.expiresAt}">${L('Queda ', 'Left ', '剩余 ')}${fmtLeft(entry.expiresAt - now)}</span>`;

      const cv = G.UI.spriteCanvas(entry.dex, 104, 96, { lively: true, scale: 2.5, shiny: entry.shiny });
      const title = document.createElement('h4');
      title.textContent = (entry.shiny ? '★ ' : '') + G.T(mon.name);

      const meta = document.createElement('div');
      meta.className = 'hs-meta';
      meta.innerHTML = G.UI.typeChips(mon.types) + (owned ? `<span class="hs-owned">${L('Ya registrado', 'Owned', '已拥有')}</span>` : '');

      const actions = document.createElement('div');
      actions.className = 'homestead-actions';

      const tryCatch = async ballId => {
        if (busy) return;
        if (!(save.pokeballs?.[ballId] > 0)) return;
        busy = true;
        try {
          await playSingleCaptureModal(entry, ballId, save);
        } finally {
          busy = false;
          render();
        }
      };

      const bPoke = document.createElement('button');
      bPoke.type = 'button';
      bPoke.className = 'btn small';
      bPoke.disabled = !(balls.pokeball > 0);
      bPoke.textContent = L(`Poké Ball (${pity.pct}%)`, `Poké Ball (${pity.pct}%)`, `精灵球 (${pity.pct}%)`);
      bPoke.onclick = () => tryCatch('pokeball');

      const bMaster = document.createElement('button');
      bMaster.type = 'button';
      bMaster.className = 'btn small gold';
      bMaster.disabled = !(balls.masterball > 0);
      bMaster.textContent = L('Master Ball (100%)', 'Master Ball (100%)', '大师球 (100%)');
      bMaster.onclick = () => tryCatch('masterball');

      const bDrop = document.createElement('button');
      bDrop.type = 'button';
      bDrop.className = 'btn small ghost';
      bDrop.textContent = L('Soltar', 'Dismiss', '放归');
      bDrop.onclick = () => {
        if (busy) return;
        G.Homestead.dismiss(entry.id, save);
        G.Audio?.sfx?.('click');
        render();
      };

      actions.append(bPoke, bMaster, bDrop);
      card.append(top, cv, title, meta, actions);
      grid.appendChild(card);
    }
    body.appendChild(grid);
  }

  return { init, open, close, render, stopTicker };
})();
