/* ============ homestead-ui.js — 宝可梦家园独立局外界面 ============ */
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

  async function playAttemptModal(entry, ballId, res) {
    const mon = G.DEX_BY[entry.dex];
    const ball = G.Capture.BALLS.find(b => b.id === ballId) || G.Capture.BALLS[0];
    const ballSvg = G.CaptureUI?.ballSvg || (() => '');

    const overlay = document.createElement('div');
    overlay.id = 'homestead-attempt-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9500;display:flex;align-items:center;justify-content:center;background:rgba(8,14,28,.88);padding:16px;';

    const card = document.createElement('div');
    card.style.cssText = 'width:min(420px,100%);background:linear-gradient(160deg,#162038,#0f172a);border:2px solid rgba(148,163,184,.35);border-radius:18px;padding:20px;color:#f1f5f9;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.6);';

    const title = document.createElement('h3');
    title.style.cssText = 'margin:0 0 10px;font-size:20px;';
    title.textContent = (entry.shiny ? '★ ' : '') + G.T(mon.name) + (entry.shiny ? ' (' + L('Shiny', 'Shiny', '闪光') + ')' : '');

    const stage = document.createElement('div');
    stage.style.cssText = 'position:relative;height:164px;display:flex;align-items:center;justify-content:center;overflow:hidden;border-radius:12px;background:radial-gradient(circle at 50% 70%,rgba(255,255,255,.08),transparent 65%);margin-bottom:14px;';
    const sprite = G.UI.spriteCanvas(entry.dex, 136, 136, { lively: true, scale: 3, shiny: entry.shiny });
    sprite.style.transition = 'transform .32s ease, opacity .32s ease, filter .32s ease';
    stage.appendChild(sprite);

    const proj = document.createElement('div');
    proj.innerHTML = ballSvg(ball);
    proj.style.cssText = 'position:absolute;bottom:-12px;left:50%;transform:translateX(-50%) scale(.85);transition:all .38s cubic-bezier(.2,.8,.3,1);';
    stage.appendChild(proj);

    const status = document.createElement('div');
    status.style.cssText = 'min-height:26px;font-size:14px;font-weight:700;color:#fde68a;';
    status.textContent = L('¡Poké Ball lanzada!', 'Poké Ball thrown!', '投出了' + L(ball.name.es, ball.name.en, ball.name.zh) + '！');

    const extra = document.createElement('div');
    extra.className = 'hs-attempt-extra';

    card.append(title, stage, status, extra);
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    const lang = G.I18n?.lang === 'zh' ? 'zh' : G.I18n?.lang === 'en' ? 'en' : 'es';
    const medalText = res.medals
      ? L(
          `+${res.medals.total} Medallas de la Liga` + (res.medals.bonus ? ` (base ${res.medals.base} + calidad +${res.medals.bonus})` : ''),
          `+${res.medals.total} League Medals` + (res.medals.bonus ? ` (base ${res.medals.base} + tier +${res.medals.bonus})` : ''),
          `获得 +${res.medals.total} 联盟勋章` + (res.medals.bonus ? `（基础 ${res.medals.base} + 品质奖励 +${res.medals.bonus}）` : '')
        )
      : '';
    const lvUpNote = res.nobility?.leveledUp > 0
      ? L(
          `¡Rango de Nobleza subió a Nv.${res.nobility.after.level}!`,
          `League Nobility reached Lv.${res.nobility.after.level}!`,
          `联盟训练家爵位提升至 Lv.${res.nobility.after.level}！`
        )
      : '';

    G.Audio?.sfx?.('dash');
    await wait(30);
    proj.style.bottom = '58px';
    proj.style.transform = 'translateX(-50%) scale(1.15) rotate(360deg)';
    await wait(380);

    sprite.style.filter = 'brightness(3)';
    sprite.style.transform = 'scale(0.1)';
    sprite.style.opacity = '0';
    G.Audio?.sfx?.('hit');
    await wait(280);

    for (let s = 0; s < res.shakes; s++) {
      status.textContent = '.'.repeat(s + 1);
      proj.style.transform = `translateX(-50%) scale(1.1) rotate(${s % 2 === 0 ? -18 : 18}deg)`;
      G.Audio?.sfx?.('tick');
      await wait(280);
      proj.style.transform = 'translateX(-50%) scale(1.1) rotate(0deg)';
      await wait(200);
    }

    if (res.caught) {
      proj.remove();
      sprite.style.filter = '';
      sprite.style.transform = 'scale(1.06)';
      sprite.style.opacity = '1';
      G.Audio?.sfx?.(entry.shiny ? 'shinyGet' : 'legend');
      status.style.color = '#86efac';
      status.textContent = L(
        `¡${G.T(mon.name)} capturado! Familia desbloqueada.`,
        `Caught ${G.T(mon.name)}! Family unlocked.`,
        `成功捕捉 ${G.T(mon.name)}！已永久解锁该家族。`
      );
      G.Progress?.checkAch?.();

      const tiers = G.Nobility?.IV_TIERS || [];
      const targetTierId = res.ivTier?.id || 'common';
      const targetIdx = Math.max(0, tiers.findIndex(t => t.id === targetTierId));
      const tierBadge = document.createElement('div');
      tierBadge.className = 'hs-tier-badge';
      extra.appendChild(tierBadge);

      if (tiers.length) {
        for (let step = 0; step <= targetIdx; step++) {
          const t = tiers[step];
          tierBadge.dataset.tier = t.id;
          tierBadge.style.setProperty('--tier-color', t.color);
          tierBadge.style.setProperty('--tier-glow', t.glow);
          tierBadge.innerHTML = `<span class="hs-tier-name">${t.label[lang] || t.label.zh}</span>`
            + (step === targetIdx ? `<span class="hs-tier-avg">${L('Media IV', 'Avg IV', '个体均值')} ${res.ivAvg.toFixed(1)}</span>` : '');
          card.style.borderColor = t.color;
          card.style.boxShadow = `0 0 ${14 + step * 10}px ${t.glow}, 0 20px 60px rgba(0,0,0,.65)`;
          stage.style.background = `radial-gradient(circle at 50% 60%, ${t.glow}, transparent 70%)`;
          tierBadge.classList.remove('jump');
          void tierBadge.offsetWidth;
          tierBadge.classList.add('jump');
          G.Audio?.sfx?.(step === targetIdx ? (targetIdx >= 3 ? 'legend' : 'confirm') : 'tick');
          await wait(step === targetIdx ? 420 : 380 + step * 60);
        }
      }

      if (Array.isArray(res.iv) && res.iv.length === 8) {
        const labels = G.I18n?.lang === 'zh'
          ? ['生命', '攻击', '防御', '特攻', '特防', '速度', '暴击', '射程']
          : G.I18n?.lang === 'en'
            ? ['HP', 'ATK', 'DEF', 'SPA', 'SPD', 'SPE', 'CRIT', 'RNG']
            : ['PS', 'ATQ', 'DEF', 'AT.E', 'DF.E', 'VEL', 'CRIT', 'ALC'];
        const ivGrid = document.createElement('div');
        ivGrid.className = 'hs-iv-grid';
        res.iv.forEach((v, idx) => {
          const cell = document.createElement('div');
          cell.className = 'hs-iv-cell' + (v >= 30 ? ' max' : '') + (res.grant?.ivRaised?.includes(idx) ? ' up' : '');
          cell.innerHTML = `<small>${labels[idx]}</small><b>${v}</b>`;
          ivGrid.appendChild(cell);
        });
        extra.appendChild(ivGrid);
      }

      if (medalText) {
        const mBox = document.createElement('div');
        mBox.className = 'hs-medal-gain';
        mBox.innerHTML = `<b>${medalText}</b>` + (lvUpNote ? `<div class="hs-lvup">${lvUpNote}</div>` : '');
        extra.appendChild(mBox);
      }

      await new Promise(resolve => {
        const doneBtn = document.createElement('button');
        doneBtn.type = 'button';
        doneBtn.className = 'btn small gold';
        doneBtn.style.marginTop = '12px';
        doneBtn.textContent = L('Confirmar', 'Confirm', '确认');
        const finish = () => resolve();
        doneBtn.onclick = finish;
        overlay.addEventListener('click', e => { if (e.target === overlay) finish(); });
        extra.appendChild(doneBtn);
      });
    } else {
      proj.remove();
      sprite.style.filter = '';
      sprite.style.transform = 'scale(1)';
      sprite.style.opacity = '1';
      G.Audio?.sfx?.('error');
      status.style.color = '#fca5a5';
      status.textContent = L(
        `¡${G.T(mon.name)} se escapó y abandonó el Hogar!`,
        `${G.T(mon.name)} broke free and left the Homestead!`,
        `${G.T(mon.name)} 挣脱了！它已立即离开宝可梦家园。`
      );
      if (medalText) {
        const mBox = document.createElement('div');
        mBox.className = 'hs-medal-gain fail';
        mBox.innerHTML = `<b>${medalText}</b>` + (lvUpNote ? `<div class="hs-lvup">${lvUpNote}</div>` : '');
        extra.appendChild(mBox);
      }
      await new Promise(resolve => {
        const t = setTimeout(resolve, 1450);
        overlay.addEventListener('click', () => { clearTimeout(t); resolve(); }, { once: true });
      });
    }
    G.NobilityUI?.refreshBadge?.();
    overlay.remove();
  }

  function render() {
    const body = $('homestead-body');
    if (!body) return;
    const save = G.DB.save;
    const items = G.Homestead.list(save);
    const pity = G.Homestead.pityInfo(save);
    const balls = save?.pokeballs || { pokeball: 0, masterball: 0 };
    const ballSvg = G.CaptureUI?.ballSvg || (() => '');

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
        ${nob ? `<button type="button" class="homestead-pill nobility" id="hs-nobility-btn">${L(`Nobleza Nv.${nob.level} (${nob.xp}/${nob.xpNext})`, `Nobility Lv.${nob.level} (${nob.xp}/${nob.xpNext})`, `联盟爵位 Lv.${nob.level}（${nob.xp}/${nob.xpNext} 勋章）`)}</button>` : ''}`;
      $('hs-nobility-btn')?.addEventListener('click', () => G.NobilityUI?.open?.());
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
        <p>${L('Derrota Pokémon en combate para aturdirlos o quédate 5 s junto a un jefe debilitado.', 'Defeat foes in battle to stun them here, or stand 5s beside a fainted Boss.', '在战斗中击败普通/精英宝可梦有概率眩晕直接移送，击败首领晕倒后靠近 5 秒即可移送。')}</p>`;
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
        const res = G.Homestead.attempt(entry.id, ballId, save);
        if (!res) { busy = false; render(); return; }
        if (res.expired) {
          busy = false;
          G.UI.toast(L('Este Pokémon ya se marchó.', 'That Pokémon already left.', '该宝可梦已超时离开家园。'));
          render();
          return;
        }
        try {
          await playAttemptModal(entry, ballId, res);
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
