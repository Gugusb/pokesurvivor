/* Once-per-run Divine Grace comeback moment when trainer hearts reach 0. */
G.DivineGrace = (() => {
  const L = (zh, en, es) => (G.I18n?.lang === 'zh' ? zh : G.I18n?.lang === 'en' ? en : es);
  const T = s => (G.T ? G.T(s) : s);

  const OPTIONS = [
    {
      id: 'transform',
      icon: 'star',
      accent: '#ff9d6e',
      title: { zh: '改头换面', en: 'Metamorphosis', es: 'Metamorfosis' },
      tag: { zh: '阵容蜕变', en: 'Squad Transform', es: 'Transformación' },
      desc: {
        zh: '将持有的所有伙伴宝可梦变为 +1 星的随机宝可梦（受当前训练家等级的品质上限约束）。',
        en: 'Transform all owned companion Pokémon into random +1★ Pokémon (capped by current trainer quality odds).',
        es: 'Transforma todos tus compañeros en Pokémon aleatorios con +1★ (respetando el límite de calidad actual).'
      }
    },
    {
      id: 'rally',
      icon: 'bag',
      accent: '#ffd166',
      title: { zh: '重振旗鼓', en: 'Rally Supplies', es: 'Reagrupamiento' },
      tag: { zh: '豪华补给', en: 'Supply Surge', es: 'Suministros' },
      desc: {
        zh: '随机获得 5 个特殊道具（具有一定阵容偏好）、30 枚金币以及 10 点训练家经验。',
        en: 'Gain 5 random special items (biased toward your squad), +30 gold, and +10 trainer XP.',
        es: 'Obtén 5 objetos especiales aleatorios (afines al equipo), +30 de oro y +10 EXP de entrenador.'
      }
    },
    {
      id: 'reinforce',
      icon: 'legend',
      accent: '#7fe2ff',
      title: { zh: '强劲增援', en: 'Mythic Reinforcement', es: 'Refuerzo Legendario' },
      tag: { zh: '三星神兽', en: '3★ Legendary', es: 'Legendario 3★' },
      desc: {
        zh: '随机获得一只 3★ 神兽宝可梦加入队伍（若出战与候补皆满，将保留待领取直至你整理出空位）。',
        en: 'Gain a random 3★ Legendary companion (if formation & reserves are full, it waits until you free a slot).',
        es: 'Consigue un compañero Legendario 3★ aleatorio (si no hay hueco, esperará hasta que liberes espacio).'
      }
    }
  ];

  function maxQualityCap(run) {
    const row = G.Economy?.levelRow?.(run?.trainerLevel || 1);
    const odds = row?.odds || [100, 0, 0, 0, 0];
    let cap = 1;
    for (let i = 0; i < odds.length; i++) if (odds[i] > 0) cap = i + 1;
    return cap;
  }

  function trigger(run) {
    if (!run || run.divineGraceUsed) return false;
    run.divineGraceUsed = true;
    run.divineGracePending = true;
    const maxHearts = G.TrainerTalents?.maxHp?.(run) || G.ExpeditionSupplies?.maxHp?.(run) || 4;
    run.squadHp = Math.min(maxHearts, 1);
    if (run.captain?.dead) {
      run.captain.dead = false;
      run.captain.hp = Math.max(1, run.captain.maxHp * 0.5);
    }
    G.Audio?.sfx?.('legend');
    G.UI?.toast?.(L('神眷时刻降临！恢复 1 点训练家生命', 'Divine Grace activated! Restored 1 Trainer HP', '¡Gracia Divina! +1 PS de entrenador'), 3500);
    return true;
  }

  function applyTransform(run, rng = Math.random) {
    const capQ = maxQualityCap(run);
    const maxRank = G.EconomyConfig?.compatibility?.maxRank || 3;
    const poolBase = run.pool?.length ? run.pool : G.DEX;
    let candidates = G.ExpeditionRules.shopFamilies(poolBase).filter(m => (!G.SPRITE_META || G.SPRITE_META[m.dex]) && (G.ExpeditionQuality?.quality(m) || 1) <= capQ);
    if (!candidates.length) candidates = G.ExpeditionRules.shopFamilies(G.DEX).filter(m => (!G.SPRITE_META || G.SPRITE_META[m.dex]) && (G.ExpeditionQuality?.quality(m) || 1) <= capQ);
    if (!candidates.length) return { count: 0, list: [] };

    const roster = G.Squad.roster;
    const formation = G.Squad.formation;
    const results = [];
    for (let i = 0; i < roster.length; i++) {
      const old = roster[i];
      if (!old) continue;
      const targetRank = Math.min(maxRank, (old.rank || 1) + 1);
      const chosen = candidates[Math.floor(rng() * candidates.length)];
      const newDex = G.ExpeditionRules.formForRank(chosen.dex, targetRank, rng);
      const mon = G.DEX_BY[newDex] || chosen;
      const moveId = G.FIXED_SKILLS?.[newDex] || G.Moves?.startFor?.(mon) || null;
      const next = new G.Squad.Member(newDex, targetRank, moveId);
      next.poolCopies = 0;
      next.x = old.x;
      next.y = old.y;
      next.dead = old.dead;
      next.hp = old.dead ? 0 : next.maxHp;
      G.Projectiles?.clearOrbs?.(old);
      roster[i] = next;
      const fi = formation.indexOf(old);
      if (fi >= 0) formation[fi] = next;
      results.push({ from: old.dex, to: newDex, rank: targetRank, name: T(mon.name) });
    }
    G.Squad.refresh();
    G.Sprites?.preload?.(results.map(r => r.to));
    return { count: results.length, list: results };
  }

  function pickBiasedItem(pool, run, rng = Math.random) {
    if (!pool.length) return null;
    const actors = G.Squad?.actors?.() || (run.captain ? [run.captain] : []);
    const tagWeights = new Map();
    for (const p of actors) {
      for (const tp of (p.mon?.types || [])) tagWeights.set(tp, (tagWeights.get(tp) || 0) + 2);
      for (const m of (p.moves || [])) {
        const g = G.SquadBonds?.group?.(m.kind) || m.kind;
        tagWeights.set(g, (tagWeights.get(g) || 0) + 2);
        if (m.kind) tagWeights.set(m.kind, (tagWeights.get(m.kind) || 0) + 2);
      }
    }
    const weighted = pool.map(it => {
      const tags = it.tags || [];
      const matchScore = tags.reduce((sum, tg) => sum + (tagWeights.get(tg) || 0), 0);
      return { it, w: 1 + matchScore * 1.5 };
    });
    const total = weighted.reduce((s, x) => s + x.w, 0);
    let r = rng() * total;
    for (const x of weighted) {
      r -= x.w;
      if (r <= 0) return x.it;
    }
    return weighted.at(-1).it;
  }

  function applyRally(run, rng = Math.random) {
    run.gold = (run.gold || 0) + 30;
    const leveled = G.Economy?.addXp?.(run, 10) || null;
    G.Squad?.syncTrainer?.();
    const granted = [];
    for (let i = 0; i < 5; i++) {
      const canGet = id => (!G.ExpeditionSupplies?.canGain || G.ExpeditionSupplies.canGain(run.captain, id));
      let pool = G.Items.LIST.filter(it => !it.boss && G.Items.permitted(it) && canGet(it.id));
      if (!pool.length) pool = G.Items.LIST.filter(it => !it.boss && it.infinite !== false && canGet(it.id));
      if (!pool.length) break;
      const picked = pickBiasedItem(pool, run, rng);
      if (!picked) break;
      if (G.Items.gain(run.captain, picked.id)) granted.push(picked.id);
    }
    return { gold: 30, xp: 10, leveled, items: granted };
  }

  function applyReinforce(run, rng = Math.random) {
    const poolBase = run.pool?.length ? run.pool : G.DEX;
    let legs = G.ExpeditionRules.shopFamilies(poolBase).filter(m => m.leg && (!G.SPRITE_META || G.SPRITE_META[m.dex]) && m.dex !== 493);
    if (!legs.length) legs = G.ExpeditionRules.shopFamilies(G.DEX).filter(m => m.leg && (!G.SPRITE_META || G.SPRITE_META[m.dex]) && m.dex !== 493);
    if (!legs.length) return { pending: false, dex: null };
    const chosen = legs[Math.floor(rng() * legs.length)];
    const dex = G.ExpeditionRules.formForRank(chosen.dex, 3, rng);
    const moveId = G.FIXED_SKILLS?.[dex] || G.Moves?.startFor?.(G.DEX_BY[dex]) || null;
    if (G.Squad.canRecruit(dex, 3)) {
      const rec = G.Squad.recruit(dex, moveId, 3, { poolCopies: 0 });
      if (rec) {
        G.Sprites?.preload?.([dex]);
        return { pending: false, dex, rank: 3, name: T(G.DEX_BY[dex]?.name || '') };
      }
    }
    run.pendingDivineReinforcement = { dex, rank: 3, moveId };
    G.Sprites?.preload?.([dex]);
    return { pending: true, dex, rank: 3, name: T(G.DEX_BY[dex]?.name || '') };
  }

  function claimReinforcement(run) {
    const p = run?.pendingDivineReinforcement;
    if (!p) return false;
    if (!G.Squad.canRecruit(p.dex, p.rank || 3)) return false;
    const got = G.Squad.recruit(p.dex, p.moveId || null, p.rank || 3, { poolCopies: 0 });
    if (!got) return false;
    run.pendingDivineReinforcement = null;
    G.UI?.toast?.(L('三星神兽已入队：', '3★ Legendary joined: ', 'Legendario 3★ unido: ') + T(got.mon.name), 3200);
    return true;
  }

  function choose(run, id, rng = Math.random) {
    if (!run || !run.divineGracePending) return null;
    if (!OPTIONS.some(o => o.id === id)) return null;
    run.divineGracePending = false;
    run.divineGraceChoice = id;
    if (id === 'transform') return { id, detail: applyTransform(run, rng) };
    if (id === 'rally') return { id, detail: applyRally(run, rng) };
    return { id, detail: applyReinforce(run, rng) };
  }

  let modal = null, keyHandler = null;
  function closeModal() {
    if (keyHandler) { removeEventListener('keydown', keyHandler, true); keyHandler = null; }
    if (modal) { modal.remove(); modal = null; }
  }

  function openModal(run, onDone) {
    if (!run?.divineGracePending || typeof document === 'undefined') { onDone?.(); return; }
    closeModal();
    const el = document.createElement('div');
    el.id = 'divine-grace-modal';
    el.className = 'talent-overlay divine-grace-overlay' + (G.Settings?.get?.('calm') ? ' talent-calm' : '');
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');

    const panel = document.createElement('div');
    panel.className = 'talent-panel divine-grace-panel';
    const head = document.createElement('div');
    head.className = 'talent-hero divine-grace-hero';
    head.innerHTML =
      `<small class="talent-eyebrow">${L('神眷时刻 · 绝境逢生', 'DIVINE GRACE · SECOND CHANCE', 'GRACIA DIVINA · SEGUNDA OPORTUNIDAD')}</small>` +
      `<h2>${L('命运垂青 · 恢复 1 点训练家生命', 'Restored 1 Trainer HP', 'Gracia Divina · +1 PS de entrenador')}</h2>` +
      `<p>${L('全部训练家生命耗尽时每局可触发一次神眷时刻，请从三项神眷潜能中选择一项助你绝境翻盘', 'Once per expedition when Trainer HP falls to zero, claim one Divine Grace potential to turn the tide.', 'Una vez por expedición al caer a 0 PS de entrenador, elige un potencial de Gracia Divina para cambiar las tornas.')}</p>`;

    const grid = document.createElement('div');
    grid.className = 'talent-grid divine-grace-grid';
    let locked = false;
    const pick = optId => {
      if (locked) return;
      locked = true;
      G.Audio?.sfx?.('levelup');
      const res = choose(run, optId);
      closeModal();
      if (res?.id === 'transform') {
        G.UI?.toast?.(L(`改头换面完成：${res.detail.count} 位伙伴已升星蜕变！`, `Transformed ${res.detail.count} companions (+1★)!`, `¡${res.detail.count} compañeros transformados (+1★)!`), 3400);
      } else if (res?.id === 'rally') {
        G.UI?.toast?.(L(`重振旗鼓：+${res.detail.items.length} 道具 / +30 金币 / +10 经验！`, `Rally: +${res.detail.items.length} items, +30G, +10 XP!`, `¡+${res.detail.items.length} objetos, +30G y +10 EXP!`), 3400);
      } else if (res?.id === 'reinforce') {
        if (res.detail.pending) G.UI?.toast?.(L(`已召唤 3★ ${res.detail.name}，队伍满额请在界面中整理空位后领取！`, `3★ ${res.detail.name} awaits—free a slot to claim!`, `¡${res.detail.name} 3★ te espera; libera un hueco!`), 4500);
        else G.UI?.toast?.(L(`强劲增援：3★ ${res.detail.name} 已加入队伍！`, `3★ ${res.detail.name} joined your squad!`, `¡${res.detail.name} 3★ se unió al equipo!`), 3600);
      }
      onDone?.(res);
    };

    OPTIONS.forEach((opt, i) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'talent-card divine-grace-card';
      card.dataset.divine = opt.id;
      card.style.setProperty('--tier-accent', opt.accent);
      const lang = G.I18n?.lang || 'zh';
      card.innerHTML =
        `<div class="talent-card-top"><span class="talent-rarity">${opt.tag[lang] || opt.tag.en}</span><span class="talent-key">${i + 1}</span></div>` +
        `<div class="divine-grace-ico">${G.Icons?.html ? G.Icons.html(opt.icon, 36) : '✦'}</div>` +
        `<h3>${opt.title[lang] || opt.title.en}</h3>` +
        `<p class="talent-desc">${opt.desc[lang] || opt.desc.en}</p>` +
        `<div class="talent-card-cta">${L('选择此神眷', 'Claim Grace', '选择神眷')}</div>`;
      card.onclick = () => pick(opt.id);
      grid.append(card);
    });

    keyHandler = e => {
      const idx = ['Digit1', 'Numpad1'].includes(e.code) ? 0 : ['Digit2', 'Numpad2'].includes(e.code) ? 1 : ['Digit3', 'Numpad3'].includes(e.code) ? 2 : -1;
      if (idx >= 0 && OPTIONS[idx]) {
        e.preventDefault();
        e.stopPropagation();
        pick(OPTIONS[idx].id);
      }
    };
    addEventListener('keydown', keyHandler, true);

    panel.append(head, grid);
    el.append(panel);
    document.body.append(el);
    modal = el;
    grid.querySelector('button')?.focus?.();
  }

  function pendingBanner(run, onChanged) {
    const p = run?.pendingDivineReinforcement;
    if (!p || typeof document === 'undefined') return null;
    const box = document.createElement('section');
    box.className = 'divine-pending-banner';
    const mon = G.DEX_BY?.[p.dex];
    const title = T(mon?.name || String(p.dex));
    const head = document.createElement('div');
    head.className = 'divine-pending-info';
    if (G.UI?.spriteCanvas) head.append(G.UI.spriteCanvas(p.dex, 48, 48, { scale: 1 }));
    const txt = document.createElement('div');
    txt.innerHTML = `<strong>${L('待领取神眷增援', 'Pending Divine Reinforcement', 'Refuerzo pendiente')} · ★★★ ${title}</strong><small>${L('整理队伍或放生一位候补腾出空位后即可领取。', 'Free 1 squad or reserve slot to claim.', '整理队列或放生伙伴腾出空位后即可领取。')}</small>`;
    head.append(txt);

    const acts = document.createElement('div');
    acts.className = 'divine-pending-actions';
    const can = G.Squad?.canRecruit?.(p.dex, p.rank || 3);
    const claimBtn = document.createElement('button');
    claimBtn.type = 'button';
    claimBtn.className = 'btn small gold';
    claimBtn.textContent = can ? L('立即领取 3★ 神兽', 'Claim 3★ Legendary', '立即领取神兽') : L('队伍已满 · 整理小队', 'Squad full · Manage', '队伍已满 · 整理小队');
    claimBtn.onclick = () => {
      if (claimReinforcement(run)) {
        onChanged?.();
      } else {
        G.Game?.toggleSquad?.();
      }
    };
    acts.append(claimBtn);
    box.append(head, acts);
    return box;
  }

  return { OPTIONS, maxQualityCap, trigger, applyTransform, applyRally, applyReinforce, claimReinforcement, choose, openModal, closeModal, pendingBanner };
})();
