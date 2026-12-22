/* ============ homestead-ui.js — 宝可梦家园新版布局（爵位进度条、竖向列表+全览锁定、横向轮播主舞台、三色捕捉钮与勋章飞入动效） ============ */
G.HomesteadUI = (() => {
  G.I18n?.add?.({ 'Hogar Pokémon': 'Pokémon Homestead', 'Pokémon debilitados (24 h)': 'Fainted Pokémon (24h stay)' });
  G.I18n?.addChinese?.({ 'Hogar Pokémon': '宝可梦家园', 'Pokémon debilitados (24 h)': '战斗晕倒宝可梦（24 小时安置）' });
  const $ = id => document.getElementById(id);
  const L = (es, en, zh) => G.I18n?.lang === 'zh' ? zh : G.I18n?.lang === 'en' ? en : es;
  const wait = ms => new Promise(r => setTimeout(r, ms));

  let ticker = null;
  let busy = false;
  let selectedId = null;
  let keysBound = false;
  let activeMedalFxCancel = null;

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

  function cancelMedalFx() {
    if (activeMedalFxCancel) {
      const fn = activeMedalFxCancel;
      activeMedalFxCancel = null;
      fn();
    }
  }

  function updateCountdowns() {
    if (!G.UI?.isOpen?.('scr-homestead')) { stopTicker(); cancelMedalFx(); return; }
    const now = Date.now();
    let expiredAny = false;
    document.querySelectorAll('#scr-homestead [data-expires], #homestead-overview-overlay [data-expires]').forEach(el => {
      const left = Number(el.dataset.expires) - now;
      if (left <= 0) expiredAny = true;
      else el.textContent = (el.dataset.prefix || '') + fmtLeft(left);
    });
    if (expiredAny) {
      G.Homestead.prune();
      G.DB.commit(true);
      render();
      if ($('homestead-overview-overlay')) renderOverviewGrid();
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
    cancelMedalFx();
    $('homestead-overview-overlay')?.remove();
    G.MenuUI?.open?.();
  }

  function stepSelection(delta) {
    if (busy) return;
    const items = G.Homestead.list(G.DB?.save);
    if (items.length <= 1) return;
    const curIdx = Math.max(0, items.findIndex(x => x.id === selectedId));
    const nextIdx = (curIdx + delta + items.length) % items.length;
    selectedId = items[nextIdx].id;
    G.Audio?.sfx?.('click');
    render();
  }

  function init() {
    $('homestead-close')?.addEventListener('click', close);
    if (!keysBound) {
      keysBound = true;
      document.addEventListener('keydown', e => {
        if (!G.UI?.isOpen?.('scr-homestead') || busy) return;
        if ($('homestead-attempt-overlay') || $('homestead-overview-overlay')) return;
        if (e.key === 'ArrowLeft') { e.preventDefault(); stepSelection(-1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); stepSelection(1); }
      });
    }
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

  // ---------------- 5. 勋章飞向爵位进度条动效 ----------------
  function setNobilityBarDisplay(level, xp) {
    const lvEl = $('hs-nob-lv');
    const xpEl = $('hs-nob-xp-text');
    const fillEl = $('hs-nob-fill');
    const need = G.Nobility?.xpForLevel ? G.Nobility.xpForLevel(level) : 50;
    const pct = Math.min(100, (Math.max(0, xp) / Math.max(1, need)) * 100);
    if (lvEl) lvEl.textContent = `Lv.${level}`;
    if (xpEl) xpEl.textContent = `${Math.floor(xp)} / ${need}`;
    if (fillEl) fillEl.style.width = `${pct.toFixed(2)}%`;
  }

  function playMedalFlyAnimation(beforeNob, afterNob, gainedMedals, originPoint) {
    cancelMedalFx();
    if (!beforeNob || !afterNob || !(gainedMedals > 0)) return;
    if (!G.UI?.isOpen?.('scr-homestead')) return;

    const track = $('hs-nob-track');
    const barWrap = $('hs-nobility-bar');
    if (!track || !barWrap) return;

    // Reset display back to pre-capture values before animating increase
    setNobilityBarDisplay(beforeNob.level, beforeNob.xp);

    const reduced = !!G.CaptureStage?.prefersReducedMotion?.();
    const targetRect = track.getBoundingClientRect();
    const bodyRect = ($('hs-main-stage') || $('homestead-body'))?.getBoundingClientRect();
    const sx = originPoint?.x ?? (bodyRect ? bodyRect.left + bodyRect.width * 0.5 : window.innerWidth * 0.58);
    const sy = originPoint?.y ?? (bodyRect ? bodyRect.top + bodyRect.height * 0.48 : window.innerHeight * 0.52);
    const tx = targetRect.left + targetRect.width * 0.55;
    const ty = targetRect.top + targetRect.height * 0.5;

    // Build flat progress timeline across any level-ups (before -> after)
    const segments = [];
    let curLv = beforeNob.level;
    let curXp = beforeNob.xp;
    let rem = gainedMedals;
    while (rem > 0 && curLv < 10000) {
      const need = G.Nobility.xpForLevel(curLv);
      const room = Math.max(0, need - curXp);
      if (rem >= room) {
        segments.push({ lv: curLv, from: curXp, to: need, need, levelUp: true });
        rem -= room;
        curLv++;
        curXp = 0;
      } else {
        segments.push({ lv: curLv, from: curXp, to: curXp + rem, need, levelUp: false });
        rem = 0;
      }
      if (segments.length >= 12) {
        // Compress massive multi-level jumps cleanly into final segment
        segments.push({ lv: afterNob.level, from: 0, to: afterNob.xp, need: G.Nobility.xpForLevel(afterNob.level), levelUp: false });
        break;
      }
    }
    if (!segments.length) return;

    // Floating gain popup near progress bar
    const layer = document.createElement('div');
    layer.className = 'hs-medal-fx-layer';
    document.body.appendChild(layer);

    const popLabel = document.createElement('div');
    popLabel.className = 'hs-medal-pop-tag';
    popLabel.textContent = `+${gainedMedals} ${L('Medallas', 'Medals', '联盟勋章')}`;
    popLabel.style.left = `${Math.round(tx)}px`;
    popLabel.style.top = `${Math.max(18, Math.round(ty - 24))}px`;
    layer.appendChild(popLabel);

    let stopped = false;
    let rafId = 0;
    const finishAll = () => {
      if (stopped) return;
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
      barWrap.classList.remove('receiving');
      setNobilityBarDisplay(afterNob.level, afterNob.xp);
      layer.remove();
      activeMedalFxCancel = null;
    };
    activeMedalFxCancel = finishAll;

    if (reduced) {
      barWrap.classList.add('receiving');
      setNobilityBarDisplay(afterNob.level, afterNob.xp);
      const t = setTimeout(finishAll, 720);
      activeMedalFxCancel = () => { clearTimeout(t); finishAll(); };
      return;
    }

    const medalCount = Math.min(26, Math.max(12, Math.round(Math.log2(gainedMedals + 1) * 2.5)));
    const coins = [];
    for (let i = 0; i < medalCount; i++) {
      const el = document.createElement('div');
      el.className = 'hs-fly-medal';
      el.innerHTML = '<span>★</span>';
      layer.appendChild(el);
      const ang = -Math.PI * 0.92 + Math.random() * Math.PI * 0.84;
      const burstR = 46 + Math.random() * 88;
      const midX = sx + Math.cos(ang) * burstR;
      const midY = sy + Math.sin(ang) * burstR - (24 + Math.random() * 34);
      const ctrlX = (midX + tx) * 0.5 + (Math.random() - 0.5) * 140;
      const ctrlY = Math.min(midY, ty) - (30 + Math.random() * 70);
      coins.push({
        el,
        delay: (i / medalCount) * 0.24 + Math.random() * 0.05,
        burstDur: 0.28 + Math.random() * 0.08,
        flyDur: 0.44 + Math.random() * 0.14,
        midX,
        midY,
        ctrlX,
        ctrlY,
        rotSpd: (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 320),
        arrived: false
      });
    }

    const startTime = performance.now();
    const fillStart = 0.56;
    const fillDur = Math.min(1.15, 0.48 + segments.length * 0.14);
    let lastSoundAt = 0;
    let lastLvShown = beforeNob.level;

    function tick(now) {
      if (stopped) return;
      const elapsed = (now - startTime) / 1000;
      let anyActive = false;

      for (const c of coins) {
        const t = elapsed - c.delay;
        if (t < 0) {
          c.el.style.opacity = '0';
          anyActive = true;
          continue;
        }
        if (t < c.burstDur) {
          const u = t / c.burstDur;
          const ease = 1 - Math.pow(1 - u, 3);
          const x = sx + (c.midX - sx) * ease;
          const y = sy + (c.midY - sy) * ease;
          const sc = 0.45 + 0.68 * Math.sin(u * Math.PI * 0.65);
          c.el.style.opacity = '1';
          c.el.style.transform = `translate3d(${x - 12}px,${y - 12}px,0) scale(${sc.toFixed(2)}) rotate(${(t * c.rotSpd).toFixed(0)}deg)`;
          anyActive = true;
        } else if (t < c.burstDur + c.flyDur) {
          const u = (t - c.burstDur) / c.flyDur;
          const ease = u * u * (3 - 2 * u);
          const inv = 1 - ease;
          const x = inv * inv * c.midX + 2 * inv * ease * c.ctrlX + ease * ease * tx;
          const y = inv * inv * c.midY + 2 * inv * ease * c.ctrlY + ease * ease * ty;
          const sc = 1.05 - ease * 0.45;
          c.el.style.opacity = String(u > 0.85 ? (1 - u) / 0.15 : 1);
          c.el.style.transform = `translate3d(${x - 12}px,${y - 12}px,0) scale(${sc.toFixed(2)}) rotate(${(t * c.rotSpd).toFixed(0)}deg)`;
          anyActive = true;
        } else if (!c.arrived) {
          c.arrived = true;
          c.el.style.opacity = '0';
          barWrap.classList.add('receiving');
          if (now - lastSoundAt > 65) {
            lastSoundAt = now;
            G.Audio?.sfx?.('tick');
          }
        }
      }

      // Smoothly animate Nobility bar & XP counter as medals land
      if (elapsed >= fillStart) {
        const fu = Math.min(1, (elapsed - fillStart) / fillDur);
        const eased = 1 - Math.pow(1 - fu, 3);
        const segFloat = eased * segments.length;
        const segIdx = Math.min(segments.length - 1, Math.floor(segFloat));
        const localU = segIdx === segments.length - 1 && fu >= 1 ? 1 : segFloat - segIdx;
        const seg = segments[segIdx];
        const xpVal = seg.from + (seg.to - seg.from) * localU;
        setNobilityBarDisplay(seg.lv, xpVal);
        if (seg.lv > lastLvShown) {
          lastLvShown = seg.lv;
          G.Audio?.sfx?.('confirm');
          const lvBadge = $('hs-nob-lv-badge');
          if (lvBadge) {
            lvBadge.classList.remove('lv-pop');
            void lvBadge.offsetWidth;
            lvBadge.classList.add('lv-pop');
          }
        }
        if (fu < 1) anyActive = true;
        else setNobilityBarDisplay(afterNob.level, afterNob.xp);
      } else {
        anyActive = true;
      }

      if (anyActive && elapsed < fillStart + fillDur + 0.35) {
        rafId = requestAnimationFrame(tick);
      } else {
        finishAll();
      }
    }

    rafId = requestAnimationFrame(tick);
  }

  // ---------------- 通用捕获结果详情渲染（个体品质逐级跃迁 + 8 项个体 + 勋章与联盟币） ----------------
  async function renderOutcomeDetails(entry, res, shell, extra) {
    const mon = G.DEX_BY[entry.dex];
    const lang = G.I18n?.lang === 'zh' ? 'zh' : G.I18n?.lang === 'en' ? 'en' : 'es';
    const medalDetail = [];
    if (res.medals?.bonus) {
      medalDetail.push(L(
        `base ${res.medals.base} + calidad +${res.medals.bonus}`,
        `base ${res.medals.base} + tier +${res.medals.bonus}`,
        `基础 ${res.medals.base} + 品质 +${res.medals.bonus}`
      ));
    }
    if (res.medals?.speciesMult > 1) {
      const kLabel = res.medals.speciesKind === 'legendary'
        ? L(`Legendario ×${res.medals.speciesMult}`, `Legendary ×${res.medals.speciesMult}`, `神兽 ×${res.medals.speciesMult}`)
        : L(`Singular ×${res.medals.speciesMult}`, `Mythical ×${res.medals.speciesMult}`, `幻兽 ×${res.medals.speciesMult}`);
      medalDetail.push(kLabel);
    }
    const coinGain = res.medals ? (res.medals.leagueCoins ?? res.medals.total * 10) : 0;
    const medalText = res.medals
      ? L(
          `+${res.medals.total} Medallas de la Liga` + (medalDetail.length ? ` (${medalDetail.join(' · ')})` : '') + ` · +${coinGain} Monedas Liga`,
          `+${res.medals.total} League Medals` + (medalDetail.length ? ` (${medalDetail.join(' · ')})` : '') + ` · +${coinGain} League Coins`,
          `获得 +${res.medals.total} 联盟勋章` + (medalDetail.length ? `（${medalDetail.join(' · ')}）` : '') + ` · +${coinGain} 联盟币`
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
        const highTag = (res.ivHighCount || 0) > 0 ? ` · ≥29×${res.ivHighCount}` : '';
        tierBadge.innerHTML = `<span class="hs-tier-name">${t.label[lang] || t.label.zh}</span>`
          + (step === targetIdx ? `<span class="hs-tier-avg">${L('Media IV', 'Avg IV', '个体均值')} ${res.ivAvg.toFixed(1)}${highTag}</span>` : '');
        shell.style.borderColor = t.color;
        shell.style.boxShadow = `0 0 ${14 + step * 10}px ${t.glow}, 0 20px 60px rgba(0,0,0,.65)`;
        tierBadge.classList.remove('jump');
        void tierBadge.offsetWidth;
        tierBadge.classList.add('jump');
        G.Audio?.sfx?.(step === targetIdx ? (targetIdx >= 3 ? 'legend' : 'confirm') : 'tick');
        await wait(step === targetIdx ? 360 : 320 + step * 50);
      }

      if (Array.isArray(res.iv) && res.iv.length === 8) {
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
  }

  // ---------------- 单只宝可梦 2D 剧场捕捉 ----------------
  async function playSingleCaptureModal(entry, ballId, save) {
    const mon = G.DEX_BY[entry.dex];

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
        G.UI?.refreshCoins?.();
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

        await renderOutcomeDetails(entry, res, shell, extra);

        finished = true;
        const btnRow = document.createElement('div');
        btnRow.className = 'capture-result-actions';

        const doneBtn = document.createElement('button');
        doneBtn.type = 'button';
        doneBtn.id = 'hs-confirm-btn';
        doneBtn.className = 'btn small gold';
        doneBtn.textContent = L('Confirmar', 'Confirm', '确认');
        doneBtn.onclick = cleanup;

        btnRow.appendChild(doneBtn);
        extra.appendChild(btnRow);
      };
    });
  }

  // ---------------- 多实例同屏十连捕捉（自动排除锁定与闪光） ----------------
  async function playBatchCaptureModal(entries, save) {
    const count = entries.length;
    if (!count) return [];

    const overlay = document.createElement('div');
    overlay.id = 'homestead-attempt-overlay';
    overlay.className = 'capture-modal-backdrop';

    const shell = document.createElement('div');
    shell.className = 'capture-modal-shell batch-mode';

    const topBar = document.createElement('div');
    topBar.className = 'capture-edge-bar top';
    topBar.innerHTML = `
      <span class="capture-edge-title">${L(`Captura múltiple ×${count}`, `Multi-Capture ×${count}`, count === 10 ? '十连同屏捕捉' : `批量同屏捕捉 ×${count}`)}</span>
      <div class="capture-edge-toggles">
        <button type="button" class="capture-pill-btn" data-cap-sound></button>
        <button type="button" class="capture-pill-btn" data-cap-motion></button>
        <button type="button" class="capture-pill-btn" data-cap-close>✕</button>
      </div>`;
    const titleSpan = topBar.querySelector('.capture-edge-title');
    const closeIconBtn = topBar.querySelector('[data-cap-close]');

    const viewport = document.createElement('div');
    viewport.className = 'capture-stage-viewport multi-grid';

    let stages = entries.map((entry, idx) => {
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
    let showcaseStage = null;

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
        stages = [];
        if (showcaseStage) { showcaseStage.destroy(); showcaseStage = null; }
        G.UI?.refreshCoins?.();
        G.NobilityUI?.refreshBadge?.();
        overlay.remove();
        resolve(results);
      };

      attachEdgeControls(topBar, () => {
        if (!thrown || finished) cleanup();
      });

      overlay.addEventListener('click', e => {
        if (e.target === overlay && (!thrown || finished)) cleanup();
      });

      throwAllBtn.onclick = async () => {
        if (thrown) return;
        thrown = true;
        throwAllBtn.remove();
        closeIconBtn.disabled = true;

        const baseSeed = (Date.now() & 0x7fffffff) || 98765;
        const promises = entries.map((entry, idx) => {
          const r = G.Homestead.attempt(entry.id, 'pokeball', save);
          const ok = !!(r && !r.expired && r.caught);
          const seed = (baseSeed + (idx + 1) * 104729) >>> 0;
          if (r && !r.expired) results.push({ entry, res: r, seed });
          return stages[idx].playCapture({ success: ok, seed, ballId: 'pokeball' });
        });

        await Promise.all(promises);

        const caughtList = results.filter(x => x.res.caught);
        const totalMedals = results.reduce((sum, x) => sum + (x.res.medals?.total || 0), 0);

        if (caughtList.length > 0) {
          await wait(320);
          for (const s of stages) s.destroy();
          stages = [];
          shell.classList.remove('batch-mode');
          viewport.classList.remove('multi-grid');
          viewport.replaceChildren();
          showcaseStage = G.CaptureStage.create(viewport, {
            dex: caughtList[0].entry.dex,
            shiny: caughtList[0].entry.shiny,
            ballId: 'pokeball'
          });

          for (let i = 0; i < caughtList.length; i++) {
            const item = caughtList[i];
            const mon = G.DEX_BY[item.entry.dex];
            extra.replaceChildren();
            shell.style.borderColor = '';
            shell.style.boxShadow = '';
            titleSpan.textContent = `${item.entry.shiny ? '★ ' : ''}${G.T(mon.name)} · ` + L(
              `Capturado (${i + 1}/${caughtList.length})`,
              `Caught (${i + 1}/${caughtList.length})`,
              `捕获成功 (${i + 1}/${caughtList.length})`
            );
            showcaseStage.showSuccessIdle({
              dex: item.entry.dex,
              shiny: item.entry.shiny,
              ballId: 'pokeball',
              seed: item.seed
            });

            await renderOutcomeDetails(item.entry, item.res, shell, extra);

            const isLast = i === caughtList.length - 1;
            if (isLast) {
              finished = true;
              closeIconBtn.disabled = false;
              const totalCoins = totalMedals * 10;
              const totalBox = document.createElement('div');
              totalBox.style.cssText = 'font-size:12px;color:#cbd5e1;';
              totalBox.textContent = L(
                `Resumen del lote: ${caughtList.length}/${results.length} capturados · Total +${totalMedals} Medallas y +${totalCoins} Monedas Liga`,
                `Batch total: ${caughtList.length}/${results.length} caught · Total +${totalMedals} Medals & +${totalCoins} League Coins`,
                `本次批量汇总：成功捕获 ${caughtList.length} / ${results.length} 只 · 合计 +${totalMedals} 联盟勋章 · +${totalCoins} 联盟币`
              );
              extra.appendChild(totalBox);
            }

            await new Promise(nextStep => {
              const btnRow = document.createElement('div');
              btnRow.className = 'capture-result-actions';
              const actionBtn = document.createElement('button');
              actionBtn.type = 'button';
              actionBtn.id = isLast ? 'hs-confirm-btn' : 'hs-next-caught-btn';
              actionBtn.className = 'btn small gold';
              actionBtn.textContent = isLast
                ? L('Confirmar', 'Confirm', '确认')
                : L(`Siguiente (${i + 1}/${caughtList.length})`, `Next (${i + 1}/${caughtList.length})`, `下一只 (${i + 1}/${caughtList.length})`);
              actionBtn.onclick = () => {
                if (isLast) cleanup();
                nextStep();
              };
              btnRow.appendChild(actionBtn);
              extra.appendChild(btnRow);
            });
          }
          return;
        }

        closeIconBtn.disabled = false;
        finished = true;

        const totalCoins = totalMedals * 10;
        const summary = document.createElement('div');
        summary.className = 'hs-medal-gain fail';
        summary.innerHTML = `<b>${L(
          `Capturados 0/${results.length} · +${totalMedals} Medallas · +${totalCoins} Monedas Liga`,
          `Caught 0/${results.length} · +${totalMedals} Medals · +${totalCoins} League Coins`,
          `批量结果：成功捕获 0 / ${results.length} 只 · 共获 +${totalMedals} 联盟勋章 · +${totalCoins} 联盟币`
        )}</b>`;
        extra.appendChild(summary);

        const btnRow = document.createElement('div');
        btnRow.className = 'capture-result-actions';
        const doneBtn = document.createElement('button');
        doneBtn.type = 'button';
        doneBtn.id = 'hs-confirm-btn';
        doneBtn.className = 'btn small gold';
        doneBtn.textContent = L('Confirmar', 'Confirm', '确认');
        doneBtn.onclick = cleanup;
        btnRow.appendChild(doneBtn);
        extra.appendChild(btnRow);
      };
    });
  }

  // ---------------- 2. 家园全览弹窗（原卡片网格浏览 + 锁定/解锁 + 快速定位） ----------------
  function renderOverviewGrid() {
    const body = $('hs-overview-body');
    const summaryEl = $('hs-overview-sub');
    if (!body) return;
    const save = G.DB.save;
    const items = G.Homestead.list(save);
    const lockedCount = items.filter(e => e.locked).length;
    const batchEligible = G.Homestead.batchCandidates(save, 999).length;
    const cap = G.Homestead.MAX_ENTRIES || 100;
    if (summaryEl) {
      summaryEl.textContent = L(
        `Capacidad ${items.length}/${cap} · Bloqueados ${lockedCount} · Elegibles ×10: ${batchEligible} (excluye bloqueados y shinies)`,
        `Capacity ${items.length}/${cap} · Locked ${lockedCount} · 10× Eligible: ${batchEligible} (excludes locked & shiny)`,
        `容量 ${items.length}/${cap} · 已锁定 ${lockedCount} 只 · 可参与十连 ${batchEligible} 只（自动跳过锁定与闪光）`
      );
    }

    body.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'homestead-empty';
      empty.innerHTML = `<b>${L('No hay Pokémon en el Hogar', 'No Pokémon resting here yet', '家园里还没有待捕捉的宝可梦')}</b>`;
      body.appendChild(empty);
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'homestead-grid';
    const now = Date.now();
    const catLabel = { normal: L('Normal', 'Normal', '普通'), elite: L('Élite', 'Elite', '精英'), boss: L('Jefe', 'Boss', '首领') };

    for (const entry of items) {
      const mon = G.DEX_BY[entry.dex];
      if (!mon) continue;
      const owned = !!G.DB?.owns(entry.dex);
      const card = document.createElement('article');
      card.className = 'homestead-card' + (entry.shiny ? ' shiny' : '') + (entry.locked ? ' locked' : '') + (entry.id === selectedId ? ' selected' : '');

      const top = document.createElement('div');
      top.className = 'homestead-card-top';
      top.innerHTML = `<span class="hs-cat ${entry.cat}">${catLabel[entry.cat] || ''}</span>
        <span class="hs-timer" data-expires="${entry.expiresAt}" data-prefix="${L('Queda ', 'Left ', '剩余 ')}">${L('Queda ', 'Left ', '剩余 ')}${fmtLeft(entry.expiresAt - now)}</span>`;

      const cv = G.UI.spriteCanvas(entry.dex, 96, 88, { lively: true, scale: 2.3, shiny: entry.shiny });
      const title = document.createElement('h4');
      title.textContent = (entry.locked ? '🔒 ' : '') + (entry.shiny ? '★ ' : '') + G.T(mon.name);

      const meta = document.createElement('div');
      meta.className = 'hs-meta';
      meta.innerHTML = G.UI.typeChips(mon.types)
        + (owned ? `<span class="hs-owned">${L('Ya registrado', 'Owned', '已拥有')}</span>` : '')
        + (entry.shiny ? `<span class="hs-shiny-tag">${L('Shiny', 'Shiny', '闪光')}</span>` : '');

      const actions = document.createElement('div');
      actions.className = 'homestead-actions';

      const bLock = document.createElement('button');
      bLock.type = 'button';
      bLock.className = 'btn small hs-lock-btn' + (entry.locked ? ' locked' : ' ghost');
      bLock.textContent = entry.locked ? L('🔒 Bloqueado', '🔒 Locked', '🔒 已锁定') : L('🔓 Bloquear', '🔓 Lock', '🔓 锁定');
      bLock.onclick = () => {
        G.Homestead.toggleLock(entry.id, save);
        G.Audio?.sfx?.('click');
        renderOverviewGrid();
        render();
      };

      const bSelect = document.createElement('button');
      bSelect.type = 'button';
      bSelect.className = 'btn small gold';
      bSelect.textContent = L('Seleccionar', 'Select', '选中操作');
      bSelect.onclick = () => {
        selectedId = entry.id;
        G.Audio?.sfx?.('click');
        $('homestead-overview-overlay')?.remove();
        render();
      };

      const bDrop = document.createElement('button');
      bDrop.type = 'button';
      bDrop.className = 'btn small ghost';
      bDrop.textContent = L('Soltar', 'Dismiss', '放归');
      bDrop.onclick = () => {
        if (entry.locked) {
          G.UI.toast(L('Desbloquea primero este Pokémon.', 'Unlock this Pokémon first.', '请先解除锁定再放归。'));
          return;
        }
        G.Homestead.dismiss(entry.id, save);
        G.Audio?.sfx?.('click');
        renderOverviewGrid();
        render();
      };

      actions.append(bLock, bSelect, bDrop);
      card.append(top, cv, title, meta, actions);
      grid.appendChild(card);
    }
    body.appendChild(grid);
  }

  function openOverviewModal() {
    if (busy) return;
    $('homestead-overview-overlay')?.remove();

    const ov = document.createElement('div');
    ov.id = 'homestead-overview-overlay';
    ov.className = 'capture-modal-backdrop';

    const shell = document.createElement('div');
    shell.className = 'capture-modal-shell hs-overview-shell';
    shell.innerHTML = `
      <div class="capture-edge-bar top">
        <div>
          <span class="capture-edge-title">${L('Vista general del Hogar', 'Homestead Overview', '家园全览')}</span>
          <div id="hs-overview-sub" class="hs-overview-sub"></div>
        </div>
        <button type="button" class="btn small ghost" id="hs-overview-close">${L('Cerrar', 'Close', '关闭')}</button>
      </div>
      <div id="hs-overview-body" class="hs-overview-body"></div>`;

    ov.appendChild(shell);
    document.body.appendChild(ov);
    ov.querySelector('#hs-overview-close').onclick = () => ov.remove();
    ov.addEventListener('click', e => { if (e.target === ov) ov.remove(); });
    renderOverviewGrid();
  }

  // ---------------- 主渲染（绿条爵位 + 左黄竖向列表 + 右浅蓝轮播舞台/三色钮/底资源栏） ----------------
  function render() {
    const body = $('homestead-body');
    if (!body) return;
    const save = G.DB.save;
    const items = G.Homestead.list(save);
    const balls = save?.pokeballs || { pokeball: 0, masterball: 0 };
    const ballSvg = G.CaptureUI?.ballSvg || (b => {
      if (!b) return '';
      const bgTop = b.id === 'masterball' ? (b.top || '#7e22ce') : (b.top || '#e53935');
      const center = b.id === 'masterball' ? '#f5d0fe' : (b.color || '#ef5350');
      const emblem = b.id === 'masterball'
        ? '<text x="32" y="21" text-anchor="middle" font-size="13" font-weight="900" fill="#fff">M</text><circle cx="17" cy="18" r="4" fill="#f472b6"/><circle cx="47" cy="18" r="4" fill="#f472b6"/>'
        : '';
      return `<svg viewBox="0 0 64 64" width="26" height="26" aria-hidden="true"><circle cx="32" cy="32" r="28" fill="#f8fafc" stroke="#1e293b" stroke-width="4"/><path d="M4 32a28 28 0 0 1 56 0z" fill="${bgTop}" stroke="#1e293b" stroke-width="4"/>${emblem}<rect x="4" y="29" width="56" height="6" fill="#1e293b"/><circle cx="32" cy="32" r="9" fill="#fff" stroke="#1e293b" stroke-width="4"/><circle cx="32" cy="32" r="4" fill="${center}"/></svg>`;
    });
    const nob = G.Nobility?.view ? G.Nobility.view(save) : { level: 1, xp: 0, xpNext: 50, pct: 0 };

    const countPill = $('homestead-count-pill');
    const maxCap = G.Homestead.MAX_ENTRIES || 100;
    if (countPill) {
      countPill.textContent = L(`Descansando: ${items.length}/${maxCap}`, `Resting: ${items.length}/${maxCap}`, `休息中 · ${items.length} / ${maxCap}`);
    }

    // Keep selectedId valid
    let curIdx = items.findIndex(x => x.id === selectedId);
    if (curIdx < 0) {
      curIdx = 0;
      selectedId = items[0]?.id || null;
    }

    body.replaceChildren();

    // 1. Green Zone: League Trainer Nobility Rank & Progress ONLY (no stun boost, no daily balls, no next-reward gap!)
    const nobBar = document.createElement('section');
    nobBar.id = 'hs-nobility-bar';
    nobBar.className = 'hs-nobility-strip';
    const pct = Math.min(100, Math.round((nob.xp / Math.max(1, nob.xpNext || nob.need || 50)) * 1000) / 10);
    nobBar.innerHTML = `
      <div class="hs-nob-left">
        <div class="hs-nob-lv-badge" id="hs-nob-lv-badge">
          <small>${L('Nobleza', 'Nobility', '联盟爵位')}</small>
          <b id="hs-nob-lv">Lv.${nob.level}</b>
        </div>
        <div class="hs-nob-prog-wrap">
          <div class="hs-nob-prog-head">
            <span>${L('Progreso de Nobleza de la Liga', 'League Trainer Nobility Progress', '联盟训练家爵位进度')}</span>
            <b id="hs-nob-xp-text">${nob.xp} / ${nob.xpNext || nob.need || 50}</b>
          </div>
          <div class="hs-nob-track" id="hs-nob-track">
            <div class="hs-nob-fill" id="hs-nob-fill" style="width:${pct}%"></div>
          </div>
        </div>
      </div>
      <button type="button" class="btn small ghost hs-nob-detail-btn" id="hs-nobility-btn">${L('Detalles ▸', 'Details ▸', '爵位详情 ▸')}</button>`;
    body.appendChild(nobBar);
    $('hs-nobility-btn')?.addEventListener('click', () => G.NobilityUI?.open?.());

    // 2. Main Split Workspace: Left Yellow Vertical Roster + Right Light-Blue Stage & Controls
    const workspace = document.createElement('div');
    workspace.className = 'hs-workspace';

    // ---- Left Yellow Zone ----
    const rosterPane = document.createElement('aside');
    rosterPane.className = 'hs-roster-pane';

    const rosterHead = document.createElement('div');
    rosterHead.className = 'hs-roster-head';
    rosterHead.innerHTML = `
      <div class="hs-roster-title-group">
        <b>${L('Pokémon en Hogar', 'Homestead Roster', '家园宝可梦列表')}</b>
        <span class="hs-roster-counter">${items.length ? `${curIdx + 1} / ${items.length}` : '0 / 0'}</span>
      </div>
      <button type="button" class="btn small hs-overview-btn" id="hs-overview-btn">${L('Vista general', 'Overview', '家园全览')}</button>`;
    rosterPane.appendChild(rosterHead);

    const rosterList = document.createElement('div');
    rosterList.id = 'hs-roster-list';
    rosterList.className = 'hs-roster-list';

    const now = Date.now();
    const catLabel = { normal: L('Normal', 'Normal', '普通'), elite: L('Élite', 'Elite', '精英'), boss: L('Jefe', 'Boss', '首领') };

    if (!items.length) {
      rosterList.innerHTML = `<div class="hs-roster-empty">${L('Sin Pokémon', 'Empty', '暂无宝可梦')}</div>`;
    } else {
      items.forEach(entry => {
        const mon = G.DEX_BY[entry.dex];
        if (!mon) return;
        const active = entry.id === selectedId;
        const owned = !!G.DB?.owns(entry.dex);
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'hs-roster-item' + (active ? ' active' : '') + (entry.shiny ? ' shiny' : '') + (entry.locked ? ' locked' : '');
        row.dataset.id = entry.id;

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'hs-roster-thumb';
        thumbWrap.appendChild(G.UI.spriteCanvas(entry.dex, 48, 44, { portrait: true, shiny: entry.shiny }));

        const info = document.createElement('div');
        info.className = 'hs-roster-info';
        info.innerHTML = `
          <div class="hs-roster-row1">
            <span class="hs-roster-name">${entry.locked ? '🔒 ' : ''}${entry.shiny ? '★ ' : ''}${G.T(mon.name)}</span>
            <span class="hs-cat ${entry.cat}">${catLabel[entry.cat] || ''}</span>
          </div>
          <div class="hs-roster-row2">
            <span class="hs-timer" data-expires="${entry.expiresAt}">${fmtLeft(entry.expiresAt - now)}</span>
            <span class="hs-roster-own ${owned ? 'owned' : ''}">${owned ? L('Registrado', 'Owned', '已拥有') : L('Nuevo', 'New', '未收录')}</span>
          </div>`;

        row.append(thumbWrap, info);
        row.onclick = () => {
          if (busy || selectedId === entry.id) return;
          selectedId = entry.id;
          G.Audio?.sfx?.('click');
          render();
        };
        rosterList.appendChild(row);
      });
    }
    rosterPane.appendChild(rosterList);

    // ---- Right Light-Blue Zone ----
    const deck = document.createElement('section');
    deck.className = 'hs-deck-pane';

    const cur = items[curIdx] || null;
    const eligibleBatch = G.Homestead.batchCandidates(save, 10);
    const batchCount = Math.min(10, eligibleBatch.length, balls.pokeball || 0);

    // Helper: capture with medal fly animation after modal closes
    const runSingleCatch = async (entry, ballId) => {
      if (busy || !entry || !(save.pokeballs?.[ballId] > 0)) return;
      busy = true;
      const beforeNob = G.Nobility?.view ? G.Nobility.view(save) : null;
      const stageRect = $('hs-main-stage')?.getBoundingClientRect();
      const originPoint = stageRect ? { x: stageRect.left + stageRect.width * 0.5, y: stageRect.top + stageRect.height * 0.46 } : null;
      let res = null;
      try {
        res = await playSingleCaptureModal(entry, ballId, save);
      } finally {
        busy = false;
        render();
        if (res && !res.expired && res.medals?.total > 0 && beforeNob && G.Nobility?.view) {
          const afterNob = G.Nobility.view(save);
          playMedalFlyAnimation(beforeNob, afterNob, res.medals.total, originPoint);
        }
      }
    };

    const runBatchCatch = async () => {
      const cands = G.Homestead.batchCandidates(save, 10);
      const n = Math.min(10, cands.length, save.pokeballs?.pokeball || 0);
      if (busy || n < 2) return;
      busy = true;
      const beforeNob = G.Nobility?.view ? G.Nobility.view(save) : null;
      const stageRect = $('hs-main-stage')?.getBoundingClientRect();
      const originPoint = stageRect ? { x: stageRect.left + stageRect.width * 0.5, y: stageRect.top + stageRect.height * 0.46 } : null;
      let results = [];
      try {
        results = await playBatchCaptureModal(cands.slice(0, n), save);
      } finally {
        busy = false;
        render();
        const gained = (results || []).reduce((sum, x) => sum + (x.res?.medals?.total || 0), 0);
        if (gained > 0 && beforeNob && G.Nobility?.view) {
          const afterNob = G.Nobility.view(save);
          playMedalFlyAnimation(beforeNob, afterNob, gained, originPoint);
        }
      }
    };

    if (!cur) {
      const empty = document.createElement('div');
      empty.className = 'homestead-empty hs-deck-empty';
      empty.innerHTML = `<b>${L('No hay Pokémon en el Hogar', 'No Pokémon resting here yet', '家园里还没有待捕捉的宝可梦')}</b>
        <p>${L('Derrota Pokémon en combate para aturdirlos o quédate 5 s junto a un jefe debilitado.', 'Defeat foes in battle to stun them here, or stand 5s beside a fainted Boss.', '在战斗中击败普通/精英宝可梦有概率眩晕直接移送，击败首领晕倒后靠近 5 秒即可移送。')}</p>`;
      deck.appendChild(empty);
    } else {
      const mon = G.DEX_BY[cur.dex];
      const owned = !!G.DB?.owns(cur.dex);
      const spKind = G.Nobility?.speciesKind ? G.Nobility.speciesKind(cur.dex) : 'normal';
      const bonusTag = spKind === 'legendary'
        ? L('Legendario · Medallas ×5', 'Legendary · Medals ×5', '神兽 · 勋章 ×5')
        : spKind === 'mythical'
          ? L('Singular · Medallas ×3', 'Mythical · Medals ×3', '幻兽 · 勋章 ×3')
          : '';

      // 3-Card Carousel Row
      const carousel = document.createElement('div');
      carousel.className = 'hs-carousel-row';

      const makeNeighborCard = (entry, labelText, delta, id) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = id;
        btn.className = 'hs-neighbor-card' + (items.length <= 1 ? ' is-single' : '');
        if (items.length > 1 && entry && G.DEX_BY[entry.dex]) {
          const nm = G.DEX_BY[entry.dex];
          const topLbl = document.createElement('span');
          topLbl.className = 'hs-neighbor-lbl';
          topLbl.textContent = labelText;
          const cv = G.UI.spriteCanvas(entry.dex, 72, 66, { portrait: true, shiny: entry.shiny });
          const foot = document.createElement('div');
          foot.className = 'hs-neighbor-foot';
          foot.innerHTML = `<b>${entry.locked ? '🔒 ' : ''}${entry.shiny ? '★ ' : ''}${G.T(nm.name)}</b><small>${catLabel[entry.cat] || ''}</small>`;
          btn.append(topLbl, cv, foot);
          btn.onclick = () => stepSelection(delta);
        } else {
          btn.disabled = true;
        }
        return btn;
      };

      const prevEntry = items.length > 1 ? items[(curIdx - 1 + items.length) % items.length] : null;
      const nextEntry = items.length > 1 ? items[(curIdx + 1) % items.length] : null;

      const prevCard = makeNeighborCard(prevEntry, L('Anterior', 'Prev', '上一只'), -1, 'hs-prev-card');
      const nextCard = makeNeighborCard(nextEntry, L('Siguiente', 'Next', '下一只'), 1, 'hs-next-card');

      const btnPrev = document.createElement('button');
      btnPrev.type = 'button';
      btnPrev.id = 'hs-prev-btn';
      btnPrev.className = 'hs-arrow-btn prev';
      btnPrev.disabled = items.length <= 1;
      btnPrev.setAttribute('aria-label', L('Anterior', 'Previous', '切换上一只'));
      btnPrev.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M15.5 4.5 7 12l8.5 7.5v-4.2H21v-6.6h-5.5V4.5z"/></svg>';
      btnPrev.onclick = () => stepSelection(-1);

      const btnNext = document.createElement('button');
      btnNext.type = 'button';
      btnNext.id = 'hs-next-btn';
      btnNext.className = 'hs-arrow-btn next';
      btnNext.disabled = items.length <= 1;
      btnNext.setAttribute('aria-label', L('Siguiente', 'Next', '切换下一只'));
      btnNext.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8.5 4.5 17 12l-8.5 7.5v-4.2H3v-6.6h5.5V4.5z"/></svg>';
      btnNext.onclick = () => stepSelection(1);

      // Center Active Pokémon Spotlight Stage
      const mainStage = document.createElement('div');
      mainStage.id = 'hs-main-stage';
      mainStage.className = 'hs-main-stage' + (cur.shiny ? ' shiny' : '');

      const stageTop = document.createElement('div');
      stageTop.className = 'hs-stage-top';
      stageTop.innerHTML = `
        <div class="hs-stage-badges">
          <span class="hs-cat ${cur.cat}">${catLabel[cur.cat] || ''}</span>
          ${cur.shiny ? `<span class="hs-shiny-tag">★ ${L('Shiny', 'Shiny', '闪光')}</span>` : ''}
          ${owned ? `<span class="hs-owned">${L('Ya registrado', 'Owned', '已拥有')}</span>` : ''}
          ${cur.locked ? `<span class="hs-locked-tag">🔒 ${L('Bloqueado', 'Locked', '已锁定')}</span>` : ''}
        </div>
        <div class="hs-stage-top-right">
          <span class="hs-timer hs-stage-timer" data-expires="${cur.expiresAt}" data-prefix="${L('Queda ', 'Left ', '剩余 ')}">${L('Queda ', 'Left ', '剩余 ')}${fmtLeft(cur.expiresAt - now)}</span>
          <button type="button" class="hs-mini-btn ${cur.locked ? 'is-locked' : ''}" id="hs-stage-lock-btn">${cur.locked ? '🔒' : '🔓'}</button>
          <button type="button" class="hs-mini-btn danger" id="hs-stage-drop-btn">${L('Soltar', 'Dismiss', '放归')}</button>
        </div>`;

      const spriteBox = document.createElement('div');
      spriteBox.className = 'hs-stage-sprite-wrap';
      const cvMain = G.UI.spriteCanvas(cur.dex, 140, 128, { lively: true, scale: 3.1, shiny: cur.shiny });
      cvMain.className = 'hs-stage-sprite-cv';
      const shadow = document.createElement('div');
      shadow.className = 'hs-stage-shadow';
      spriteBox.append(cvMain, shadow);

      const stageFoot = document.createElement('div');
      stageFoot.className = 'hs-stage-foot';
      stageFoot.innerHTML = `
        <div class="hs-stage-ident">
          <h3>${cur.shiny ? '★ ' : ''}${G.T(mon.name)}</h3>
          <div class="hs-meta">${G.UI.typeChips(mon.types)}</div>
        </div>
        ${bonusTag ? `<span class="hs-stage-bonus">${bonusTag}</span>` : ''}`;

      mainStage.append(stageTop, spriteBox, stageFoot);
      carousel.append(prevCard, btnPrev, mainStage, btnNext, nextCard);
      deck.appendChild(carousel);

      // Wire stage Lock & Drop buttons
      mainStage.querySelector('#hs-stage-lock-btn').onclick = () => {
        if (busy) return;
        const locked = G.Homestead.toggleLock(cur.id, save);
        G.Audio?.sfx?.('click');
        G.UI.toast(locked
          ? L('Bloqueado (excluido de ×10).', 'Locked (excluded from 10× catch).', '已锁定：不会加入十连捕捉')
          : L('Desbloqueado.', 'Unlocked.', '已解除锁定'), 1800);
        render();
      };
      mainStage.querySelector('#hs-stage-drop-btn').onclick = () => {
        if (busy) return;
        if (cur.locked) {
          G.UI.toast(L('Desbloquea primero este Pokémon.', 'Unlock this Pokémon first.', '请先解除锁定再放归。'));
          return;
        }
        G.Homestead.dismiss(cur.id, save);
        G.Audio?.sfx?.('click');
        render();
      };

      // 3 Action Buttons: Deep Red (Poké Ball) | Pink (10× Batch) | Purple (Master Ball)
      const pokeDef = G.Capture.BALLS[0], masterDef = G.Capture.BALLS[1];
      const btnGrid = document.createElement('div');
      btnGrid.className = 'hs-action-row';

      const bPoke = document.createElement('button');
      bPoke.type = 'button';
      bPoke.id = 'hs-btn-pokeball';
      bPoke.className = 'hs-act-btn red';
      bPoke.disabled = !(balls.pokeball > 0);
      bPoke.innerHTML = `${ballSvg(pokeDef)}<div><b>${L('Poké Ball', 'Poké Ball', '精灵球捕捉')}</b><small>${L('Usa 1 Poké Ball', 'Uses 1 Poké Ball', '消耗 1 精灵球')}</small></div>`;
      bPoke.onclick = () => runSingleCatch(cur, 'pokeball');

      const bTen = document.createElement('button');
      bTen.type = 'button';
      bTen.id = 'hs-btn-batch';
      bTen.className = 'hs-act-btn pink';
      bTen.disabled = batchCount < 2;
      bTen.innerHTML = `<span class="hs-ten-ico">⚡</span><div><b>${L('Captura ×10', '10× Catch', '十连捕捉')}</b><small>${
        batchCount >= 2
          ? L(`Lanzar ×${batchCount} (sin shinies/bloqueados)`, `Throw ×${batchCount} (no shiny/locked)`, `同屏投出 ×${batchCount} 精灵球`)
          : L('Requiere ≥2 elegibles', 'Needs ≥2 eligible', '需 ≥2 只未锁非闪光')
      }</small></div>`;
      bTen.onclick = runBatchCatch;

      const bMaster = document.createElement('button');
      bMaster.type = 'button';
      bMaster.id = 'hs-btn-masterball';
      bMaster.className = 'hs-act-btn purple';
      bMaster.disabled = !(balls.masterball > 0);
      bMaster.innerHTML = `${ballSvg(masterDef)}<div><b>${L('Master Ball', 'Master Ball', '大师球捕捉')}</b><small>100% ${L('seguro', 'catch', '必中')}</small></div>`;
      bMaster.onclick = () => runSingleCatch(cur, 'masterball');

      btnGrid.append(bPoke, bTen, bMaster);
      deck.appendChild(btnGrid);
    }

    // Bottom Resource Bar inside Light-Blue Area: Poké Ball & Master Ball counts ONLY (NO pity displayed!)
    const pokeDef = G.Capture.BALLS[0], masterDef = G.Capture.BALLS[1];
    const resBar = document.createElement('div');
    resBar.id = 'hs-resource-bar';
    resBar.className = 'hs-resource-bar';
    resBar.innerHTML = `
      <div class="hs-res-pills">
        <span class="homestead-pill">${ballSvg(pokeDef)}<b>${L('Poké Ball', 'Poké Ball', '精灵球')} ×${balls.pokeball || 0}</b></span>
        <span class="homestead-pill master">${ballSvg(masterDef)}<b>${L('Master Ball', 'Master Ball', '大师球')} ×${balls.masterball || 0}</b></span>
      </div>
      <span class="hs-res-hint">${L('×10 omite bloqueados y shinies', '10× skips locked & shiny Pokémon', '十连捕捉自动跳过已锁定与闪光宝可梦')}</span>`;
    deck.appendChild(resBar);

    workspace.append(rosterPane, deck);
    body.appendChild(workspace);

    $('hs-overview-btn')?.addEventListener('click', openOverviewModal);

    // Ensure active roster item is visible in vertical list
    const activeRow = rosterList.querySelector('.hs-roster-item.active');
    if (activeRow && activeRow.scrollIntoView) {
      try { activeRow.scrollIntoView({ block: 'nearest' }); } catch {}
    }
  }

  return { init, open, close, render, openOverviewModal, playMedalFlyAnimation, stopTicker };
})();
