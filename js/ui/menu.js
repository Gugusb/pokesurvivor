/* ============ menu.js — menú principal, colección y mejoras ============ */
G.MenuUI = (() => {
  G.I18n.add({'Modo invitado: colección y rango temporales; expedición guardada en este navegador.':'Guest mode: temporary collection and rank; expedition saved in this browser.'});G.I18n.addChinese({'Modo invitado: colección y rango temporales; expedición guardada en este navegador.':'游客模式：收藏和段位临时保存；远征存档保留在此浏览器。'});
  const $ = G.UI.$;
  const GEN_NAMES = ['Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Teselia', 'Kalos', 'Alola', 'Galar', 'Paldea'];

  function init() {    const ICON = {play:'pixel:307841',dex:'pixel:122611',homestead:'ball',nobility:'medal3',mail:'bag',nursery:'pixel:99032',upgrades:'pixel:1325047',gacha:'ball4','ability-gacha':'pixel:513338',exchange:'pixel:51963',namecard:'crown',goals:'pixel:1195424',offline:'pixel:625366',friends:'friends',rank:'trophy',settings:'gear'};
    document.querySelectorAll('#scr-menu [data-go]').forEach(b => {
      b.insertAdjacentHTML('afterbegin', `<span class="mi-ico">${G.Icons.html(ICON[b.dataset.go], 26)}</span>`);
      b.dataset.sfx = b.dataset.go === 'play' ? 'confirm' : 'click';
      b.onclick = () => {
        const go = b.dataset.go;
        if (go === 'play') { if (G.Social.room) G.LobbyUI.open(); else G.Flow.play(); }
        else if (go === 'dex') openDex();
        else if (go === 'homestead') G.HomesteadUI?.open?.();
        else if (go === 'nobility') G.NobilityUI?.open?.();
        else if (go === 'mail') G.MailboxUI?.open?.();
        else if (go === 'upgrades') openUpgrades();
        else if (go === 'gacha') G.GachaUI.open();
        else if (go === 'ability-gacha') G.GachaUI.open('ability');
        else if (go === 'exchange') G.ExchangeUI.open();
        else if (go === 'namecard') G.NamecardUI.open();
        else if (go === 'goals') G.GoalsUI.open();
        else if (go === 'offline') G.OfflineUI.open();
        else if (go === 'nursery') G.NurseryUI.open();
        else if (go === 'friends') G.FriendsUI.open();
        else if (go === 'rank') G.RankingUI.open();
        else if (go === 'settings') G.SettingsUI.open();
      };
    });
    G.HomesteadUI?.init?.();
    G.NobilityUI?.init?.();
    G.MailboxUI?.init?.();
    document.querySelectorAll('[data-back]').forEach(b => { b.onclick = open; });
    G.Social.on(() => { if (G.UI.isOpen('scr-menu')) socialLine(); });
    $('btn-logout').onclick = () => {
      if (G.DB.guest && !confirm('Eres invitado: se perderá todo el progreso. ¿Salir?')) return;
      G.Audio.music(null);
      G.DB.logout().then(() => G.Flow.toLogin());
    };
  }

  // ---------------- menú principal ----------------

  function open() {
    const s = G.DB.save;
    const mon = G.DEX_BY[s.partner];
    const shiny = !!s.partnerShiny && G.DB.ownsShiny(mon.dex);
    G.DexUI?.close?.();
    G.UI.chrome(true);
    G.UI.show('scr-menu');
    G.ExpeditionSave?.menu();G.LeagueRankUI?.menu();
    const lr = G.LeagueRank?.syncRewards(s);
    if (lr?.granted) { G.DB.commit(true); G.UI.refreshCoins(); }
    G.Mailbox?.ensureDaily?.(s);
    G.NobilityUI?.refreshBadge?.();
    G.MailboxUI?.refreshBadge?.();
    G.UI.sprite($('menu-partner'), mon.dex, { lively: true, scale: 4, hero: true, shiny });
    $('menu-partner').style.setProperty('--stage-c', shiny ? '#9ae6ff' : G.U.TYPE_COLOR[mon.types[0]]);
    $('menu-partner').classList.toggle('shiny', shiny);
    if (G.DifficultyUI) G.DifficultyUI.menu();
    $('menu-partner-name').innerHTML = mon.name + (shiny ? ' ' + G.Icons.html('shiny', 24) : '');
    $('menu-partner-info').innerHTML = G.UI.typeChips(mon.types) + ' ' + G.UI.stars(mon.rarity);
    const ability = G.Abilities.equipped(s, mon.dex);
    if (ability) $('menu-partner-info').insertAdjacentHTML('beforeend', '<br>' + G.Icons.html('medal3', 18) + ' ' + G.AbilityDefs.BY_ID[mon.dex + '-' + ability].name);
    const stone = s.megaEquipped && s.megaEquipped[mon.dex];
    if (G.Mega && G.Mega.owns(s, stone)) $('menu-partner-info').insertAdjacentHTML('beforeend', '<br>' + G.Icons.html('megaStone', 18) + ' ' + G.Mega.label(stone));
    // Normal / shiny a mano, aquí mismo (en el móvil no se encontraba en la ficha).
    const seg = $('menu-shiny');
    seg.classList.toggle('hidden', !G.DB.ownsShiny(mon.dex));
    seg.lastChild.innerHTML = G.Icons.html('shiny', 12) + ' Shiny';
    seg.querySelectorAll('button').forEach(b => {
      b.classList.toggle('on', (b.dataset.v === '1') === shiny);
      b.onclick = () => {
        if ((b.dataset.v === '1') === shiny) return;
        s.partnerShiny = b.dataset.v === '1';
        G.DB.commit();
        G.Audio.sfx('confirm');
        open();
      };
    });

    const owned = Object.keys(s.owned).filter(d => G.DEX_BY[d]).length;
    const shinies = Object.keys(s.shiny || {}).length;
    $('menu-community-number').textContent = G.Community.groupId;
    $('menu-dex-count').textContent = `${owned} / ${G.DEX.length}` + (shinies ? ` · ${shinies} shiny` : '');
    const hsEl = $('menu-homestead-sub');
    if (hsEl && G.Homestead) {
      const hsList = G.Homestead.list(s), pb = s.pokeballs || {}, hsCap = G.Homestead.MAX_ENTRIES || 100;
      const L = (es, en, zh) => G.I18n?.lang === 'zh' ? zh : G.I18n?.lang === 'en' ? en : es;
      hsEl.textContent = hsList.length
        ? L(`${hsList.length}/${hsCap} esperando · ⚪${pb.pokeball || 0}`, `${hsList.length}/${hsCap} waiting · ⚪${pb.pokeball || 0}`, `${hsList.length}/${hsCap} 只待捕捉 · 精灵球×${pb.pokeball || 0}`)
        : L(`0/${hsCap} · ⚪${pb.pokeball || 0}`, `0/${hsCap} · ⚪${pb.pokeball || 0}`, `0/${hsCap} 安置 · 精灵球×${pb.pokeball || 0}`);
      hsEl.classList.toggle('gold', hsList.length > 0);
    }

    const st = s.stats;
    if (G.OfflineUI) G.OfflineUI.menu();
    $('menu-stats').innerHTML =
      `Runs <b style="color:#fff">${st.runs}</b> · Mejor tiempo <b style="color:#fff">${G.U.mmss(st.bestTime)}</b><br>` +
      `Mejor nivel <b style="color:#fff">${st.bestLevel}</b> · Derrotados <b style="color:#fff">${st.totalKills.toLocaleString('es')}</b>` +
      (G.DB.guest ? '<br><span style="color:#ffb0b8">Modo invitado: colección y rango temporales; expedición guardada en este navegador.</span>' : '');

    socialLine();
    // Premios de misiones por recoger.
    G.Progress.checkAch();
    const pend = G.Progress.pending();
    $('menu-goals-sub').textContent = pend ? pend + (pend === 1 ? ' premio por recoger' : ' premios por recoger') : 'Misiones, logros y perfil';
    $('menu-goals-sub').classList.toggle('gold', pend > 0);
    // Con cuenta en la nube: amigos en línea, invitaciones y (una vez) el apodo.
    if (G.DB.online && !G.Social.started) {
      G.Social.start().then(r => {
        if (r === 'need-nick' && !G.NickUI.skipped && G.UI.isOpen('scr-menu')) G.NickUI.open();
        socialLine();
        G.LeagueUI?.applyLabels?.();
      });
    }
    G.InvitePop.refresh();
    G.LeagueUI?.applyLabels?.();
    G.LeagueUI?.refreshNotices?.();
    G.LeagueUI?.sync?.();
  }

  /** Texto bajo "Amigos" y "Jugar": quién está en línea, solicitudes, sala. */
  function socialLine() {
    const room = G.Social.room;
    const play = document.querySelector('#scr-menu [data-go=play] small');
    if (play) play.textContent = room ? 'Volver a tu sala (' + room.members.length + '/' + G.Social.MAX_PLAYERS + ')' : 'Entra en la mazmorra';
    const fr = G.Social.friends;
    const on = fr.filter(f => f.status === 'ok' && f.online).length;
    const req = fr.filter(f => f.status === 'in').length;
    const parts = [];
    $('menu-nursery-sub').textContent=G.Social.extras.nurseryReady?G.Server.text('¡Cría lista!','Offspring ready!','孵化已完成，可以收获！'):G.T('Huevos y crianza con amigos');
    if (on) parts.push(on + ' en línea');
    if (req) parts.push(req + (req === 1 ? ' solicitud' : ' solicitudes'));
    if(G.Social.extras.gifts.inbox.length)parts.push(G.Server.text('Regalos pendientes','Gifts waiting','有待领取礼物'));
    $('menu-friends-sub').textContent = parts.length ? parts.join(' · ') : G.Server.text('Guardería y regalos','Nursery and gifts','拜访孵蛋屋、赠送礼物');
    $('menu-friends-sub').classList.toggle('gold', req > 0);
  }

  // ---------------- colección ----------------

  function openDex() {
    G.DexUI.open();
  }

  // ---------------- mejoras ----------------

  let upgDex = null;

  function openUpgrades() {
    G.CardPacksUI.open();
  }

  function renderUpgrades(){G.CardPacksUI.refresh();}
  function preferences(box,dex){upgDex=dex;box.appendChild(bindPanel());const max=G.DB.upgradesOf(dex).ban||0;if(max)box.appendChild(banPicker(max));}

  // ---------------- atajos: hueco fijo para cada movimiento ----------------
  // save.pbind[dex] = [movimiento del hueco 1, del 2, del 3, del 4] (o null).
  function bindPanel() {
    const s = G.DB.save;
    s.pbind = s.pbind || {};
    const list = s.pbind[upgDex] || [null, null, null, null];
    const mon = G.DEX_BY[upgDex];
    const ids = G.Moves.poolFor(mon).concat([G.startMoveOf(upgDex)]).filter((v, i, a) => a.indexOf(v) === i)
      .sort((a, b) => G.Moves.BY_ID[a].name.localeCompare(G.Moves.BY_ID[b].name, 'es'));
    const el = document.createElement('div');
    el.className = 'panel bind-panel';
    el.innerHTML = `<b>Atajos de movimientos</b>
      <p class="sub" style="margin:2px 0 8px">Elige qué movimiento va siempre en cada hueco (teclas 1-4 o los iconos de abajo), para la memoria muscular. Si aún no tienes tantos movimientos, va al hueco más cercano.</p>
      <div class="bind-slots">${[0, 1, 2, 3].map(i => `<label class="bind-slot"><span>${i + 1}</span>
        <select class="field" data-slot="${i}"><option value="">Libre</option>${ids.map(id =>
          `<option value="${id}" ${list[i] === id ? 'selected' : ''}>${G.Moves.BY_ID[id].name}</option>`).join('')}</select></label>`).join('')}</div>`;
    el.querySelectorAll('select[data-slot]').forEach(sel => {
      sel.onchange = () => {
        const l = (s.pbind[upgDex] || [null, null, null, null]).slice(0, 4);
        while (l.length < 4) l.push(null);
        const i = +sel.dataset.slot, id = sel.value || null;
        // Un movimiento sólo puede estar en un hueco.
        for (let j = 0; j < 4; j++) if (id && l[j] === id) l[j] = null;
        l[i] = id;
        s.pbind[upgDex] = l;
        G.DB.commit();
        G.Audio.sfx('select');
        renderUpgrades();
      };
    });
    return el;
  }

  // ---------------- veto: movimientos bloqueados ----------------
  // Lista por Pokémon en save.pban[dex]; con N niveles de Veto, N movimientos.
  let banOpen = false;
  function banList() {
    const s = G.DB.save;
    s.pban = s.pban || {};
    return s.pban[upgDex] || (s.pban[upgDex] = []);
  }
  function banPicker(max) {
    const mon = G.DEX_BY[upgDex];
    const start = G.startMoveOf(upgDex);
    const ids = G.Moves.poolFor(mon).filter(id => id !== start)
      .sort((a, b) => G.Moves.BY_ID[a].name.localeCompare(G.Moves.BY_ID[b].name, 'es'));
    const list = banList();
    const el = document.createElement('div');
    el.className = 'panel ban-picker';
    el.innerHTML = `<p class="sub" style="margin:0 0 8px">Toca los movimientos que no quieres que te salgan en las cartas (${list.length}/${max}). El movimiento de inicio no se puede vetar.</p>
      <div class="ban-moves">${ids.map(id => { const d = G.Moves.BY_ID[id]; const on = list.includes(id);
        return `<button class="chip ${on ? 'on ban' : ''}" data-id="${id}">${G.Icons.html('move:' + id, 16)} ${d.name}${on ? ' ' + G.Icons.html('ban', 14) : ''}</button>`; }).join('')}</div>`;
    el.querySelectorAll('[data-id]').forEach(b => {
      b.onclick = () => {
        const l = banList(), id = b.dataset.id, i = l.indexOf(id);
        if (i >= 0) l.splice(i, 1);
        else if (l.length >= max) { G.UI.toast('Ya tienes ' + max + ' vetados: quita uno primero'); return; }
        else l.push(id);
        G.DB.commit();
        G.Audio.sfx('select');
        renderUpgrades();
      };
    });
    return el;
  }

  return { init, open, GEN_NAMES,preferences };
})();
