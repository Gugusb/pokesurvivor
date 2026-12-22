/* ============ research.js — 宝可梦研究系统与二段式称号/头像奖励 ============ */
G.Research = (() => {
  const L = (es, en, zh) => G.I18n?.lang === 'zh' ? zh : G.I18n?.lang === 'en' ? en : es;
  const rootOf = dex => (G.MonProgression?.rootFor(+dex)) || +dex;
  const TASK_LEAGUE_COINS = 2000;
  const TM_TASK_ID = 'diff5';

  function familyInnateIds(dex) {
    const r = rootOf(dex);
    const rawForms = G.MonProgression?.familyFor ? G.MonProgression.familyFor(r) : [r];
    const ordered = [r, ...rawForms.filter(d => d !== r)];
    const out = [];
    for (const d of ordered) {
      const id = G.FIXED_SKILLS?.[d];
      if (id && G.Moves?.BY_ID?.[id] && !out.includes(id)) out.push(id);
    }
    return out;
  }

  function tmInfoForFamily(dex, save = G.DB?.save) {
    const root = rootOf(dex);
    const moveIds = familyInnateIds(root);
    const preferred = G.FIXED_SKILLS?.[+dex];
    const primaryMoveId = (preferred && moveIds.includes(preferred)) ? preferred : (moveIds[0] || null);
    const moves = moveIds.map(id => G.Moves?.BY_ID?.[id]).filter(Boolean);
    const unlocked = !!save?.research?.[root]?.claimed?.[TM_TASK_ID]
      || moveIds.some(id => !!save?.tmUnlocked?.[id]);
    return { root, moveIds, primaryMoveId, primaryMove: primaryMoveId ? G.Moves?.BY_ID?.[primaryMoveId] || null : null, moves, unlocked };
  }

  function unlockedInnateTMs(save = G.DB?.save) {
    const seen = new Set();
    const out = [];
    if (save?.research && typeof save.research === 'object') {
      for (const [rootKey, rec] of Object.entries(save.research)) {
        if (!rec?.claimed?.[TM_TASK_ID]) continue;
        const root = +rootKey;
        if (!(root > 0)) continue;
        for (const id of familyInnateIds(root)) {
          if (seen.has(id)) continue;
          seen.add(id);
          out.push(id);
        }
      }
    }
    if (save?.tmUnlocked && typeof save.tmUnlocked === 'object') {
      for (const [moveId, rec] of Object.entries(save.tmUnlocked)) {
        if (!rec || seen.has(moveId)) continue;
        if (G.Moves?.BY_ID?.[moveId]) {
          seen.add(moveId);
          out.push(moveId);
        }
      }
    }
    return out;
  }

  function tmRewardLabel(mon) {
    const ids = mon ? familyInnateIds(mon.dex) : [];
    const first = ids[0] ? G.Moves?.BY_ID?.[ids[0]] : null;
    const moveName = first ? (G.T ? G.T(first.name) : first.name) : L('Habilidad innata', 'Innate Skill', '生得技能');
    const extra = ids.length > 1
      ? L(` (+${ids.length - 1} formas)`, ` (+${ids.length - 1} forms)`, `（含 +${ids.length - 1} 形态）`)
      : '';
    return L(`MT: ${moveName}${extra}`, `TM: ${moveName}${extra}`, `技能学习机：${moveName}${extra}`) + ' · +' + TASK_LEAGUE_COINS + ' ' + L('Monedas Liga', 'League Coins', '联盟币');
  }

  const TASKS = [
    {
      id: 'diff1', star: 1, goal: 1, rewardType: 'coins',
      label: () => L('Ganar 1 partida en dificultad 1★ como capitán', 'Win 1 expedition in 1★ difficulty as captain', '作为队长获得 1 次 1 星难度游戏'),
      rewardLabel: () => L('+', '+', '+') + TASK_LEAGUE_COINS + ' ' + L('Monedas Liga', 'League Coins', '联盟币')
    },
    {
      id: 'diff3', star: 3, goal: 1, rewardType: 'coins',
      label: () => L('Ganar 1 partida en dificultad 3★ como capitán', 'Win 1 expedition in 3★ difficulty as captain', '作为队长获得 1 次 3 星难度游戏'),
      rewardLabel: () => L('+', '+', '+') + TASK_LEAGUE_COINS + ' ' + L('Monedas Liga', 'League Coins', '联盟币')
    },
    {
      id: 'diff5', star: 5, goal: 1, rewardType: 'tm',
      label: () => L('Ganar 1 partida en dificultad 5★ como capitán', 'Win 1 expedition in 5★ difficulty as captain', '作为队长获得 1 次 5 星难度游戏'),
      rewardLabel: mon => tmRewardLabel(mon)
    },
    {
      id: 'diff6', star: 6, goal: 1, rewardType: 'coins',
      label: () => L('Ganar 1 partida en dificultad 6★ como capitán', 'Win 1 expedition in 6★ difficulty as captain', '作为队长获得 1 次 6 星难度游戏'),
      rewardLabel: () => L('+', '+', '+') + TASK_LEAGUE_COINS + ' ' + L('Monedas Liga', 'League Coins', '联盟币')
    },
    {
      id: 'diff7', star: 7, goal: 1, rewardType: 'coins',
      label: () => L('Ganar 1 partida en dificultad 7★ como capitán', 'Win 1 expedition in 7★ difficulty as captain', '作为队长获得 1 次 7 星难度游戏'),
      rewardLabel: () => L('+', '+', '+') + TASK_LEAGUE_COINS + ' ' + L('Monedas Liga', 'League Coins', '联盟币')
    },
    {
      id: 'diff8', star: 8, goal: 1, rewardType: 'avatar',
      label: () => L('Ganar 1 partida en dificultad 8★ como capitán', 'Win 1 expedition in 8★ difficulty as captain', '作为队长获得 1 次 8 星难度游戏'),
      rewardLabel: mon => L('Avatar de ' + mon.name, mon.name + ' Avatar', G.T(mon.name) + ' 专属头像') + ' · +' + TASK_LEAGUE_COINS + ' ' + L('Monedas Liga', 'League Coins', '联盟币')
    },
    {
      id: 'star3', stat: 'star3', goal: 10, rewardType: 'coins',
      label: () => L('Alcanzar 3★ como compañero 10 veces', 'Reach 3★ form as a squad member 10 times', '作为队员提升为三星形态 10 次'),
      rewardLabel: () => L('+', '+', '+') + TASK_LEAGUE_COINS + ' ' + L('Monedas Liga', 'League Coins', '联盟币')
    },
    {
      id: 'rift10', stat: 'riftBosses', goal: 10, rewardType: 'coins',
      label: () => L('Derrotar a 10 jefes de grieta como capitán', 'Defeat 10 Rift Bosses as captain', '作为队长击败 10 次裂缝 BOSS'),
      rewardLabel: () => L('+', '+', '+') + TASK_LEAGUE_COINS + ' ' + L('Monedas Liga', 'League Coins', '联盟币')
    },
    {
      id: 'z1000', stat: 'zCasts', goal: 1000, rewardType: 'title', titleSlot: 'suffix',
      label: () => L('Usar Movimientos Z 1.000 veces', 'Cast Z-Moves 1,000 times', '释放 Z 招式 1000 次'),
      rewardLabel: mon => L('Título sufijo: Entrenador de ' + mon.name, 'Suffix Title: ' + mon.name + ' Trainer', '后缀称号：' + G.T(mon.name) + '训练家') + ' · +' + TASK_LEAGUE_COINS + ' ' + L('Monedas Liga', 'League Coins', '联盟币')
    },
    {
      id: 'iv30', kind: 'iv30', goal: 1, rewardType: 'title', titleSlot: 'prefix',
      label: () => L('Alcanzar 30+ en todos los IVs del Pokémon', 'Reach 30+ in all Pokémon IVs', '宝可梦个体均达到 30 以上'),
      rewardLabel: mon => L('Título prefijo: Favorito de ' + mon.name, 'Prefix Title: ' + mon.name + '\'s Favorite', '前缀称号：' + G.T(mon.name) + '最爱的') + ' · +' + TASK_LEAGUE_COINS + ' ' + L('Monedas Liga', 'League Coins', '联盟币')
    },
    {
      id: 'innate100k', stat: 'innateCasts', goal: 100000, rewardType: 'title', titleSlot: 'suffix',
      label: () => L('Lanzar movimientos innatos 100.000 veces', 'Cast Innate Skills 100,000 times', '释放生得技能 100000 次'),
      rewardLabel: mon => L('Título sufijo: Amigo de ' + mon.name, 'Suffix Title: ' + mon.name + '\'s Friend', '后缀称号：' + G.T(mon.name) + '之友') + ' · +' + TASK_LEAGUE_COINS + ' ' + L('Monedas Liga', 'League Coins', '联盟币')
    }
  ];

  let dirty = false;

  function entry(save, dex) {
    save.research ||= {};
    const r = rootOf(dex);
    const e = save.research[r] ||= { diff: {}, star3: 0, riftBosses: 0, zCasts: 0, innateCasts: 0, claimed: {} };
    if (!e.diff || typeof e.diff !== 'object' || Array.isArray(e.diff)) e.diff = {};
    if (!e.claimed || typeof e.claimed !== 'object' || Array.isArray(e.claimed)) e.claimed = {};
    return e;
  }

  function ownsFamilyOrDex(dex, save = G.DB?.save) {
    if (!save || !dex) return false;
    if (G.DB?.owns && save === G.DB.save) return !!G.DB.owns(dex);
    return !!save.owned?.[dex];
  }

  function hasAllIv30(save, root) {
    if (!save?.owned) return false;
    const forms = G.MonProgression?.familyFor ? G.MonProgression.familyFor(root) : [root];
    const checkList = forms.includes(root) ? forms : [root, ...forms];
    for (const d of checkList) {
      const rec = save.owned[d];
      if (!rec) continue;
      const iv = G.MonProgression?.normalizeIV ? G.MonProgression.normalizeIV(rec.iv) : (Array.isArray(rec.iv) ? rec.iv : []);
      if (iv.length >= 8 && iv.every(v => v >= 30)) return true;
    }
    return false;
  }

  function recordDifficultyWin(dex, stars, save = G.DB?.save) {
    const st = Math.floor(Number(stars) || 0);
    if (!save || !dex || st < 1 || st > 8 || !ownsFamilyOrDex(dex, save)) return;
    const e = entry(save, dex);
    e.diff[st] = (e.diff[st] || 0) + 1;
    if (save === G.DB?.save) { dirty = false; G.DB.commit(true); }
  }

  function recordSquadStar3(dex, save = G.DB?.save) {
    if (!save || !dex || !ownsFamilyOrDex(dex, save)) return;
    const e = entry(save, dex);
    e.star3 = (e.star3 || 0) + 1;
    if (save === G.DB?.save) { dirty = false; G.DB.commit(true); }
  }

  function recordRiftBoss(dex, save = G.DB?.save) {
    if (!save || !dex || !ownsFamilyOrDex(dex, save)) return;
    const e = entry(save, dex);
    e.riftBosses = (e.riftBosses || 0) + 1;
    if (save === G.DB?.save) { dirty = false; G.DB.commit(true); }
  }

  function recordZCast(dex, count = 1, save = G.DB?.save) {
    if (!save || !dex || !ownsFamilyOrDex(dex, save)) return;
    const e = entry(save, dex);
    e.zCasts = (e.zCasts || 0) + Math.max(1, Math.floor(count));
    if (save === G.DB?.save) dirty = true;
  }

  function recordInnateCast(dex, count = 1, save = G.DB?.save) {
    if (!save || !dex || !ownsFamilyOrDex(dex, save)) return;
    const e = entry(save, dex);
    e.innateCasts = (e.innateCasts || 0) + Math.max(1, Math.floor(count));
    if (save === G.DB?.save) dirty = true;
  }

  function flush() {
    if (!dirty || !G.DB?.commit) return;
    dirty = false;
    G.DB.commit(true);
  }

  function recordBattle(run, cleared, save = G.DB?.save) {
    const cap = run?.captain;
    if (!save || !cap || !ownsFamilyOrDex(cap.dex, save)) { flush(); return; }
    const e = entry(save, cap.dex);
    e.battles = (e.battles || 0) + 1;
    e.kills = (e.kills || 0) + (run.kills || 0);
    if (run.kind === 'rift' && cleared) e.riftBosses = (e.riftBosses || 0) + 1;
    if (cleared && run.arceus && run.kind === 'boss' && run.day >= 60 && run.day % 60 === 0) {
      const stars = Math.max(1, Math.min(8, Math.floor(Number(run.stars ?? G.Difficulty?.current ?? 1))));
      e.diff[stars] = (e.diff[stars] || 0) + 1;
    }
    e.maxLv = Math.max(e.maxLv || 0, cap.level || 1);
    if (save === G.DB?.save) { dirty = false; G.DB.commit(true); }
  }

  function titleName(dex, task) {
    const mon = G.DEX_BY?.[rootOf(dex)] || G.DEX_BY?.[dex];
    if (!mon) return '';
    const lang = G.I18n?.lang || 'es';
    const name = G.T ? G.T(mon.name) : mon.name;
    if (task.id === 'iv30') {
      return lang === 'zh' ? `${name}最爱的` : lang === 'en' ? `${name}'s Favorite` : `Favorito de ${name}`;
    }
    if (task.id === 'z1000') {
      return lang === 'zh' ? `${name}训练家` : lang === 'en' ? `${name} Trainer` : `Entrenador de ${name}`;
    }
    return lang === 'zh' ? `${name}之友` : lang === 'en' ? `${name}'s Friend` : `Amigo de ${name}`;
  }

  function tasksFor(dex, save = G.DB?.save) {
    const r = rootOf(dex);
    const mon = G.DEX_BY?.[r] || G.DEX_BY?.[dex];
    const owned = ownsFamilyOrDex(dex, save);
    const e = save?.research?.[r] || { diff: {}, star3: 0, riftBosses: 0, zCasts: 0, innateCasts: 0, claimed: {} };
    return TASKS.map(t => {
      let value = 0;
      if (t.star) value = e.diff?.[t.star] || 0;
      else if (t.kind === 'iv30') value = hasAllIv30(save, r) ? 1 : 0;
      else value = e[t.stat] || 0;
      const done = owned && value >= t.goal;
      const claimed = !!e.claimed?.[t.id];
      const rewardId = t.rewardType === 'avatar' ? r : `research:${r}:${t.id}`;
      return {
        id: t.id,
        label: t.label(),
        rewardLabel: t.rewardLabel(mon),
        leagueCoins: TASK_LEAGUE_COINS,
        rewardType: t.rewardType,
        titleSlot: t.titleSlot || null,
        rewardId,
        titleText: t.rewardType === 'title' ? titleName(r, t) : null,
        value: Math.min(t.goal, value),
        goal: t.goal,
        done,
        claimed
      };
    });
  }

  function claim(dex, taskId, save = G.DB?.save) {
    if (!save || !ownsFamilyOrDex(dex, save)) return false;
    const r = rootOf(dex);
    const list = tasksFor(dex, save);
    const item = list.find(t => t.id === taskId);
    if (!item || !item.done || item.claimed) return false;
    const e = entry(save, dex);
    e.claimed ||= {};
    e.claimed[taskId] = true;
    save.leagueCoins = (save.leagueCoins || 0) + TASK_LEAGUE_COINS;
    if (item.rewardType === 'avatar') {
      save.avatars ||= [];
      if (!save.avatars.includes(r)) save.avatars.push(r);
      save.profile ||= { favs: [], title: '', titlePrefix: '', titleSuffix: '', avatar: 0 };
      if (!save.profile.avatar) {
        save.profile.avatarType = 'pokemon';
        save.profile.avatarId = String(r);
        save.profile.avatar = r;
      }
    } else if (item.rewardType === 'title') {
      save.titles ||= [];
      if (!save.titles.includes(item.rewardId)) save.titles.push(item.rewardId);
      save.profile ||= { favs: [], title: '', titlePrefix: '', titleSuffix: '', avatar: 0 };
      if (item.titleSlot === 'prefix') {
        if (!save.profile.titlePrefix) save.profile.titlePrefix = item.rewardId;
      } else if (!save.profile.titleSuffix) {
        save.profile.titleSuffix = item.rewardId;
      }
      G.Namecard?.normalize?.(save);
    }
    G.UI?.refreshCoins?.();
    if (save === G.DB?.save) { dirty = false; G.DB.commit(true); }
    return true;
  }

  function equipTitle(titleToken, save = G.DB?.save, slot = null) {
    if (!save) return false;
    save.profile ||= { favs: [], title: '', titlePrefix: '', titleSuffix: '', avatar: 0 };
    const inferredSlot = slot || (typeof titleToken === 'string' && titleToken.endsWith(':iv30') ? 'prefix' : 'suffix');
    if (inferredSlot === 'prefix') save.profile.titlePrefix = titleToken || '';
    else save.profile.titleSuffix = titleToken || '';
    const p = save.profile.titlePrefix || '', u = save.profile.titleSuffix || '';
    save.profile.title = p && u ? `pair:${p}|${u}` : (p || u || '');
    G.Namecard?.normalize?.(save);
    if (save === G.DB?.save) G.DB.commit(true);
    return true;
  }

  function equipAvatar(dex, save = G.DB?.save) {
    if (!save) return false;
    save.profile ||= { favs: [], title: '', avatar: 0 };
    const d = +dex || 0;
    save.profile.avatar = d;
    if (d > 0) {
      save.profile.avatarType = 'pokemon';
      save.profile.avatarId = String(d);
    }
    G.Namecard?.normalize?.(save);
    if (save === G.DB?.save) G.DB.commit(true);
    return true;
  }

  return {
    TASKS, TASK_LEAGUE_COINS, TM_TASK_ID, rootOf, hasAllIv30,
    familyInnateIds, tmInfoForFamily, unlockedInnateTMs,
    recordDifficultyWin, recordSquadStar3, recordRiftBoss, recordZCast, recordInnateCast, flush,
    recordBattle, tasksFor, claim, equipTitle, equipAvatar
  };
})();
