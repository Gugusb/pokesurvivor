/* ============ capture.js — 晕倒宝可梦家园安置与双球捕捉系统 ============ */
G.Capture = (() => {
  const MAX_PER_BATTLE = { normal: Infinity, elite: Infinity, boss: 1 };
  const CHANCE = { normal: 0.0005, elite: 0.005, boss: 1 };
  const TTL = 20;
  const DWELL_NEED = 5;
  const RADIUS = 38;

  const BALLS = [
    { id: 'pokeball', name: { es: 'Poké Ball', en: 'Poké Ball', zh: '精灵球' }, rate: 0.10, color: '#ef5350', top: '#e53935' },
    { id: 'masterball', name: { es: 'Master Ball', en: 'Master Ball', zh: '大师球' }, rate: 1, color: '#d946ef', top: '#7e22ce' }
  ];

  let list = [];
  let counts = { normal: 0, elite: 0, boss: 0 };
  let transferred = [];
  let seq = 0;
  const uid = () => {
    seq = (seq + 1) % 1679616;
    return Date.now().toString(36) + '-' + seq.toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  };

  function reset() {
    list = [];
    counts = { normal: 0, elite: 0, boss: 0 };
  }

  function resetRun() {
    reset();
    transferred = [];
  }

  function restoreTransferred(entries) {
    transferred = Array.isArray(entries)
      ? entries.filter(e => e && G.DEX_BY?.[+e.dex]).map(e => ({
          id: e.id || ('t-' + Math.random().toString(36).slice(2, 7)),
          dex: +e.dex,
          name: e.name || G.DEX_BY[+e.dex].name,
          shiny: !!e.shiny,
          cat: e.cat === 'boss' || e.cat === 'elite' ? e.cat : 'normal'
        }))
      : [];
  }

  function categoryOf(enemy) {
    if (enemy.boss || enemy.legend) return 'boss';
    if (enemy.elite) return 'elite';
    return 'normal';
  }

  function stunChance(cat, save = G.DB?.save) {
    const base = CHANCE[cat] || 0;
    if (cat === 'boss') return base;
    const lv = G.Nobility?.view ? G.Nobility.view(save).level : 1;
    const boost = G.Nobility?.stunBoost ? G.Nobility.stunBoost(lv) : 0;
    return Math.min(1, base * (1 + boost));
  }

  function transferToHomestead(entry, x, y) {
    const L = (es, en, zh) => G.I18n?.lang === 'zh' ? zh : G.I18n?.lang === 'en' ? en : es;
    const stored = G.Homestead?.add ? G.Homestead.add(entry) : entry;
    if (G.Homestead?.add && !stored) {
      const cap = G.Homestead.MAX_ENTRIES || 100;
      G.UI?.toast(L(
        `El Hogar Pokémon está lleno (${cap}/${cap}, todos bloqueados).`,
        `Pokémon Homestead is full (${cap}/${cap}, all locked).`,
        `宝可梦家园已满（${cap}/${cap}，且全部已锁定），无法继续移送。`
      ), 3000);
      return null;
    }
    const rec = {
      id: (stored && stored.id) || entry.id,
      dex: +entry.dex,
      name: entry.name || G.DEX_BY?.[entry.dex]?.name,
      shiny: !!entry.shiny,
      cat: entry.cat === 'boss' || entry.cat === 'elite' ? entry.cat : 'normal'
    };
    if (!transferred.some(t => t.id === rec.id)) transferred.push(rec);
    if (x != null && y != null) G.FX?.ring(x, y, 8, 56, rec.shiny ? '#9ae6ff' : '#7dffb0', 0.55, 3);
    G.Audio?.sfx?.('confirm');
    G.UI?.toast(L(
      `¡${G.T(rec.name)} ha sido trasladado al Hogar Pokémon para descansar!`,
      `${G.T(rec.name)} has been moved to Pokémon Homestead to rest!`,
      `${G.T(rec.name)}已经被移送到宝可梦家园中休息`
    ), 3200);
    return rec;
  }

  function trySpawn(enemy) {
    if (!enemy || enemy.remote || enemy.judge || enemy.expeditionArceus) return false;
    if (!G.DEX_BY?.[enemy.dex] || !G.SPRITE_META?.[enemy.dex]) return false;
    const cat = categoryOf(enemy);
    if (counts[cat] >= MAX_PER_BATTLE[cat]) return false;
    if (Math.random() >= stunChance(cat)) return false;
    counts[cat]++;
    const entry = {
      id: uid(),
      dex: enemy.dex,
      name: G.DEX_BY[enemy.dex].name,
      shiny: !!enemy.shiny,
      cat
    };
    if (cat !== 'boss') {
      transferToHomestead(entry, enemy.x, enemy.y);
      return true;
    }
    const anim = new G.Sprites.Animator(enemy.dex, 1, !!enemy.shiny);
    if (G.Sprites.animMeta(enemy.dex, 'Faint', !!enemy.shiny)) anim.play('Faint', { hold: true });
    list.push({
      ...entry,
      x: enemy.x,
      y: enemy.y,
      ttl: TTL,
      dwell: 0,
      anim
    });
    G.FX?.ring(enemy.x, enemy.y, 6, 48, enemy.shiny ? '#9ae6ff' : '#ffd23f', 0.6, 3);
    const L = (es, en, zh) => G.I18n?.lang === 'zh' ? zh : G.I18n?.lang === 'en' ? en : es;
    G.UI?.toast(L(
      `¡${G.T(enemy.name)} se ha debilitado! Acércate 5 s para enviarlo al Hogar.`,
      `${G.T(enemy.name)} fainted! Stand near it for 5 s to move it to Homestead.`,
      `${G.T(enemy.name)} 晕倒了！在其位置停留 5 秒即可移送到宝可梦家园。`
    ), 3500);
    return true;
  }

  function update(dt, pl) {
    if (!list.length || !pl || pl.dead) return;
    for (let i = list.length - 1; i >= 0; i--) {
      const f = list[i];
      f.anim.update(dt);
      f.ttl -= dt;
      if (f.ttl <= 0) {
        list.splice(i, 1);
        continue;
      }
      const d2 = G.U.dist2(pl.x, pl.y, f.x, f.y);
      if (d2 <= RADIUS * RADIUS) {
        f.dwell += dt;
        if (f.dwell >= DWELL_NEED) {
          list.splice(i, 1);
          transferToHomestead(f, f.x, f.y);
        }
      } else {
        f.dwell = Math.max(0, f.dwell - dt * 0.5);
      }
    }
  }

  function draw(ctx) {
    if (!list.length) return;
    for (const f of list) {
      if (G.Camera?.sees && !G.Camera.sees(f.x, f.y, 80)) continue;
      ctx.save();
      G.Sprites.drawShadow(ctx, f.dex, f.x, f.y);
      ctx.globalAlpha = f.ttl < 3 ? 0.5 + 0.5 * Math.sin(f.ttl * 12) : 1;
      f.anim.draw(ctx, f.x, f.y);

      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = f.shiny ? '#80e5ff' : '#ffd23f';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(f.x, f.y, RADIUS, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      if (f.dwell > 0) {
        ctx.strokeStyle = '#7dffb0';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(f.x, f.y, RADIUS + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, f.dwell / DWELL_NEED));
        ctx.stroke();
      }

      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(Math.ceil(f.ttl) + 's', f.x + 1, f.y - 34);
      ctx.fillStyle = f.ttl < 5 ? '#ff7a7a' : '#fff';
      ctx.fillText(Math.ceil(f.ttl) + 's', f.x, f.y - 35);
      ctx.restore();
    }
  }

  function catchChance(ballId, faintedOrSave = G.DB?.save) {
    if (ballId === 'masterball') return 1;
    const save = (faintedOrSave && ('pokeballFails' in faintedOrSave || 'pokeballs' in faintedOrSave))
      ? faintedOrSave
      : G.DB?.save;
    const fails = Math.max(0, Math.floor(save?.pokeballFails || 0));
    return fails < 20 ? 0.10 : Math.min(1, 0.10 + (fails - 19) * 0.02);
  }

  function attempt(ballId, fainted, save = G.DB?.save) {
    if (!save?.pokeballs || !(save.pokeballs[ballId] > 0)) return null;
    if (ballId !== 'pokeball' && ballId !== 'masterball') return null;
    save.pokeballs[ballId]--;
    const rate = catchChance(ballId, save);
    const caught = ballId === 'masterball' ? true : Math.random() < rate;
    if (ballId === 'pokeball') {
      save.pokeballFails = caught ? 0 : Math.min(9999, (save.pokeballFails || 0) + 1);
    }
    let grant = null;
    let rolledIv = null;
    let ivInfo = null;
    if (caught) {
      rolledIv = Array.from({ length: 8 }, () => 1 + Math.floor(Math.random() * 31));
      grant = fainted.shiny
        ? G.DB.grantShiny(fainted.dex, 'capture', save, rolledIv)
        : G.DB.grantFamily(fainted.dex, 'capture', save, rolledIv);
      if (fainted.shiny) save.stats.shinies = (save.stats.shinies || 0) + 1;
      ivInfo = G.Nobility?.classifyIv ? G.Nobility.classifyIv(rolledIv) : null;
    }
    const medals = G.Nobility?.captureMedals ? G.Nobility.captureMedals(caught, rolledIv, fainted.dex) : null;
    const nobility = medals && G.Nobility?.addMedals ? G.Nobility.addMedals(save, medals.total) : null;
    G.DB.commit(true);
    if (save === G.DB?.save) G.UI?.refreshCoins?.();
    return {
      caught,
      rate,
      grant,
      shakes: caught ? 3 : 1 + Math.floor(Math.random() * 2),
      iv: rolledIv,
      ivTier: ivInfo?.tier || null,
      ivAvg: ivInfo?.avg || 0,
      ivHighCount: ivInfo?.highCount || 0,
      medals,
      nobility
    };
  }

  return {
    BALLS,
    reset,
    resetRun,
    restoreTransferred,
    runTransferred: () => transferred.slice(),
    stunChance,
    trySpawn,
    update,
    draw,
    catchChance,
    attempt,
    hasActive: () => list.length > 0,
    isModalOpen: () => false,
    list: () => list
  };
})();
