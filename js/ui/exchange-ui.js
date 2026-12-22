/* ============ exchange-ui.js — 神秘商店界面（本期货架 / 分享商店 / 历史邀请） ============ */
G.ExchangeUI = (() => {
  const $ = G.UI.$;
  const L = (es, en, zh) => G.I18n?.lang === 'zh' ? zh : G.I18n?.lang === 'en' ? en : es;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let tab = 'shop'; // 'shop' | 'share' | 'invites'
  let activeHostUid = null;
  let data = null;
  let busy = false;
  let clockOffsetMs = 0;
  let timer = null;
  let autoRefreshing = false;

  function stopTimer() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  function startTimer() {
    stopTimer();
    updateCountdown();
    timer = setInterval(() => {
      const scr = $('scr-exchange');
      if (!scr || scr.classList.contains('hidden')) {
        stopTimer();
        return;
      }
      updateCountdown();
    }, 1000);
  }

  function updateCountdown() {
    const el = $('exchange-countdown');
    if (!el || !data?.nextRefreshAt) return;
    const nowMs = Date.now() + clockOffsetMs;
    const left = data.nextRefreshAt - nowMs;
    if (left <= 0) {
      el.textContent = L('Actualizando...', 'Refreshing...', '刷新中...');
      if (!autoRefreshing && !busy) {
        autoRefreshing = true;
        refresh(activeHostUid).finally(() => { autoRefreshing = false; });
      }
      return;
    }
    el.textContent = L(
      `Próxima renovación: ${G.Exchange.formatCountdown(left)} (10:00 / 22:00 UTC+8)`,
      `Next refresh: ${G.Exchange.formatCountdown(left)} (10:00 / 22:00 UTC+8)`,
      `距下次刷新 ${G.Exchange.formatCountdown(left)}（每日 10:00 / 22:00）`
    );
  }

  function updateBalance() {
    const bal = $('exchange-balance');
    if (!bal) return;
    const coins = Math.max(0, Math.floor(G.DB?.save?.leagueCoins || 0));
    bal.textContent = G.Exchange.formatPrice(coins);
    bal.title = coins.toLocaleString(G.I18n?.lang === 'en' ? 'en' : 'es');
  }

  function updateTabBadges() {
    const pendingCount = (data?.incomingInvites || []).filter(x => x.status === 'pending').length;
    const acceptedCount = Number(data?.myAcceptedCount || 0);
    const maxAccepted = Number(data?.maxAccepted || G.Exchange.MAX_ACCEPTED_INVITES);
    document.querySelectorAll('#exchange-tabs .gen-tab').forEach(b => {
      const t = b.dataset.t;
      b.classList.toggle('on', t === tab);
      if (t === 'shop') {
        b.textContent = L('Escaparate', 'Current Shelf', '本期货架');
      } else if (t === 'share') {
        b.textContent = L(`Compartir (${acceptedCount}/${maxAccepted})`, `Share (${acceptedCount}/${maxAccepted})`, `分享商店 (${acceptedCount}/${maxAccepted})`);
      } else if (t === 'invites') {
        b.innerHTML = esc(L('Invitaciones', 'Invite History', '历史邀请'))
          + (pendingCount > 0 ? ` <span class="ms-tab-badge">${pendingCount}</span>` : '');
      }
      b.onclick = () => {
        tab = t;
        updateTabBadges();
        render();
      };
    });
  }

  function open() {
    G.UI.show('scr-exchange', true);
    tab = 'shop';
    activeHostUid = null;
    refresh();
  }

  async function refresh(hostUid = activeHostUid) {
    const body = $('exchange-body');
    updateBalance();
    updateTabBadges();
    if (body && !data) {
      body.innerHTML = `<p class="note">${L('Cargando Tienda misteriosa...', 'Loading Mystery Shop...', '正在加载神秘商店...')}</p>`;
    }
    try {
      data = await G.Exchange.fetchShop(hostUid || undefined);
      activeHostUid = data.hostUid || null;
      clockOffsetMs = (typeof data.serverNow === 'number') ? (data.serverNow - Date.now()) : 0;
    } catch (e) {
      if (body) body.innerHTML = `<p class="err">${esc(e.message || String(e))}</p>`;
      return;
    }
    updateBalance();
    updateTabBadges();
    startTimer();
    render();
  }

  function render() {
    const body = $('exchange-body');
    if (!body || !data) return;
    updateBalance();
    updateTabBadges();
    body.innerHTML = '';

    if (tab === 'shop') renderShop(body);
    else if (tab === 'share') renderShare(body);
    else renderInvites(body);
  }

  function formatCycleLabel(cycleId) {
    if (!cycleId) return '';
    const m = /^(\d{4})-(\d{2})-(\d{2})-(\d{2})$/.exec(String(cycleId));
    if (!m) return String(cycleId);
    return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:00`;
  }

  function renderShop(body) {
    const shops = data.accessibleShops || [];
    if (shops.length > 1) {
      const switcher = document.createElement('div');
      switcher.className = 'ms-shop-switcher';
      for (const sh of shops) {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'ms-shop-pill' + (sh.hostUid === data.hostUid ? ' on' : '');
        pill.innerHTML = sh.isSelf
          ? `🏠 ${esc(L('Mi tienda', 'My Shop', '我的神秘商店'))}`
          : `✨ <span translate="no">${esc(sh.hostName)}</span>${esc(L(' (amigo)', "'s Shop", ' 的商店'))}`;
        pill.onclick = () => {
          if (sh.hostUid === data.hostUid || busy) return;
          activeHostUid = sh.hostUid;
          refresh(sh.hostUid);
        };
        switcher.appendChild(pill);
      }
      body.appendChild(switcher);
    }

    const banner = document.createElement('div');
    banner.className = 'ms-banner' + (data.isSelf ? '' : ' friend-shop');
    if (data.isSelf) {
      banner.innerHTML = `
        <div class="ms-banner-main">
          <b>${esc(L('Lote actual', 'Current Batch', '本期场次'))}：${esc(formatCycleLabel(data.cycleId))}</b>
          <span>${esc(L(
            '10 artículos exclusivos con descuento independiente por posición. Límite de compra propio por jugador.',
            '10 exclusive offers paired with independent position discounts. Every player enjoys independent purchase limits.',
            '本期共 10 件专属折扣商品，分享给好友后彼此限购次数完全独立。'
          ))}</span>
        </div>
        ${data.local ? `<span class="ms-mode-tag">${esc(L('Modo local', 'Local Mode', '本地试玩模式'))}</span>` : ''}`;
    } else {
      banner.innerHTML = `
        <div class="ms-banner-main">
          <b>✨ ${esc(L('Tienda compartida de ', 'Shared Mystery Shop of ', '好友共享商店：'))}<span translate="no">${esc(data.hostName)}</span></b>
          <span>${esc(L(
            'Tu límite de compra en esta tienda es completamente independiente del anfitrión y otros invitados.',
            'Your purchase limits here are completely independent from the host and other guests.',
            '你在好友商店中享有独立限购次数，互不占用好友与其他受邀者的购买额度。'
          ))}</span>
        </div>
        <button type="button" class="btn small ghost ms-back-self">${esc(L('Volver a mi tienda', 'My Shop', '返回我的商店'))}</button>`;
      banner.querySelector('.ms-back-self').onclick = () => {
        activeHostUid = null;
        refresh(null);
      };
    }
    body.appendChild(banner);

    const grid = document.createElement('div');
    grid.className = 'ms-grid';
    const save = G.DB.save;
    const coins = save?.leagueCoins || 0;

    for (const slot of (data.slots || [])) {
      const meta = G.Exchange.slotMeta(slot, save);
      const disc = G.Exchange.discountMeta(slot.discount);
      const soldOut = !meta.placeholder && !meta.owned && slot.remaining <= 0;
      const canBuyOne = !meta.placeholder && !meta.owned && slot.remaining > 0 && coins >= slot.finalPrice;
      const maxAffordable = slot.finalPrice > 0 ? Math.floor(coins / slot.finalPrice) : 0;
      const bulkQty = Math.min(slot.remaining, maxAffordable);

      const card = document.createElement('div');
      card.className = `ms-card rarity-${meta.rarity}`
        + (disc.isDiscount ? ` has-disc ${disc.tier}` : '')
        + (soldOut ? ' is-soldout' : '')
        + (meta.owned ? ' is-owned' : '')
        + (meta.placeholder ? ' is-placeholder' : '');

      const exactBase = slot.basePrice.toLocaleString(G.I18n?.lang === 'en' ? 'en' : 'es');
      const exactFinal = slot.finalPrice.toLocaleString(G.I18n?.lang === 'en' ? 'en' : 'es');

      card.innerHTML = `
        <div class="ms-card-top">
          <span class="ms-slot-pos">#${String(slot.poolPos + 1).padStart(3, '0')}</span>
          <span class="ms-disc-tag ${disc.tier}">${esc(disc.label)}</span>
        </div>
        <div class="ms-card-art">
          <div class="ms-ico-wrap">${meta.iconHtml}</div>
          ${meta.qtyBadge ? `<span class="ms-qty-badge">${esc(meta.qtyBadge)}</span>` : ''}
        </div>
        <div class="ms-card-info">
          <b class="ms-card-name" title="${esc(meta.name)}">${esc(meta.name)}</b>
          <small class="ms-card-sub" title="${esc(meta.sub || '')}">${esc(meta.sub || '')}</small>
        </div>
        <div class="ms-card-price">
          ${disc.isDiscount ? `<span class="ms-price-orig" title="${exactBase}">${esc(G.Exchange.formatPrice(slot.basePrice))}</span>` : ''}
          <span class="ms-price-final" title="${exactFinal} ${esc(L('Monedas Liga', 'League Coins', '联盟币'))}">🏅 ${esc(G.Exchange.formatPrice(slot.finalPrice))}</span>
        </div>
        <div class="ms-card-stock">
          ${meta.placeholder
            ? esc(L('Próximamente', 'Coming Soon', '功能占位'))
            : meta.owned
              ? esc(L('Ya obtenido', 'Already Owned', '已拥有'))
              : esc(L(`Restante: ${slot.remaining}/${slot.limit}`, `Left: ${slot.remaining}/${slot.limit}`, `限购 ${slot.remaining}/${slot.limit}`))}
        </div>
        <div class="ms-card-actions"></div>`;

      const actions = card.querySelector('.ms-card-actions');
      if (meta.placeholder) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn small ghost ms-buy-btn';
        b.disabled = true;
        b.textContent = L('Próximamente', 'Coming Soon', '敬请期待');
        actions.appendChild(b);
      } else if (meta.owned) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn small ghost ms-buy-btn';
        b.disabled = true;
        b.textContent = L('Obtenido', 'Owned', '已拥有');
        actions.appendChild(b);
      } else if (soldOut) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn small ghost ms-buy-btn';
        b.disabled = true;
        b.textContent = L('Agotado', 'Sold Out', '已售罄');
        actions.appendChild(b);
      } else {
        const buy1 = document.createElement('button');
        buy1.type = 'button';
        buy1.className = 'btn small gold ms-buy-btn';
        buy1.disabled = !canBuyOne || busy;
        buy1.textContent = L('Comprar', 'Buy', '购买');
        buy1.onclick = () => handleBuy(slot, meta, 1);
        actions.appendChild(buy1);

        if (slot.remaining > 1) {
          const buyMany = document.createElement('button');
          buyMany.type = 'button';
          buyMany.className = 'btn small ghost ms-buy-bulk';
          const targetQty = bulkQty >= 2 ? bulkQty : slot.remaining;
          buyMany.disabled = bulkQty < 2 || busy;
          buyMany.textContent = `×${targetQty}`;
          buyMany.title = L(
            `Comprar ×${targetQty} (${G.Exchange.formatPrice(slot.finalPrice * targetQty)})`,
            `Buy ×${targetQty} (${G.Exchange.formatPrice(slot.finalPrice * targetQty)})`,
            `一次购买 ×${targetQty}（共 ${G.Exchange.formatPrice(slot.finalPrice * targetQty)} 联盟币）`
          );
          buyMany.onclick = () => handleBuy(slot, meta, targetQty);
          actions.appendChild(buyMany);
        }
      }

      grid.appendChild(card);
    }
    body.appendChild(grid);
  }

  async function handleBuy(slot, meta, qty) {
    if (busy) return;
    busy = true;
    let ok = false;
    try {
      await G.Exchange.buySlot(data.hostUid, slot.slotIdx, qty);
      ok = true;
      G.Audio?.sfx?.('confirm');
      G.UI.toast(L(
        `¡Comprado: ${meta.name}${qty > 1 ? ' ×' + qty : ''}!`,
        `Purchased: ${meta.name}${qty > 1 ? ' ×' + qty : ''}!`,
        `购买成功：${meta.name}${qty > 1 ? ' ×' + qty : ''}`
      ));
    } catch (e) {
      G.Audio?.sfx?.('error');
      G.UI.toast(e.message || String(e));
    } finally {
      busy = false;
    }
    if (ok) await refresh(data.hostUid);
  }

  function renderShare(body) {
    if (!G.Exchange.isServerMode()) {
      body.innerHTML = `<div class="ms-empty-box"><b>${esc(L('Se requiere cuenta en línea', 'Online Account Required', '需要登录在线账号'))}</b><p class="note">${esc(L(
        'Inicia sesión con una cuenta registrada para compartir tu Tienda misteriosa con amigos.',
        'Sign in with a registered account to share your Mystery Shop with friends.',
        '游客与本地离线存档无法连接好友系统；登录在线账号后即可每期向好友分享神秘商店。'
      ))}</p></div>`;
      return;
    }

    const used = Number(data.myAcceptedCount || 0);
    const max = Number(data.maxAccepted || G.Exchange.MAX_ACCEPTED_INVITES);
    const quotaFull = used >= max;
    const sentMap = new Map((data.sentInvites || []).map(x => [x.guestUid, x]));

    const head = document.createElement('div');
    head.className = 'ms-quota-card';
    head.innerHTML = `
      <div class="ms-quota-top">
        <b>${esc(L('Invitaciones aceptadas esta rotación', 'Accepted Invites This Refresh', '本期好友接受进度'))}</b>
        <span class="ms-quota-num ${quotaFull ? 'full' : ''}">${used} / ${max}</span>
      </div>
      <div class="ms-quota-bar"><i style="width:${Math.min(100, Math.round((used / max) * 100))}%"></i></div>
      <p class="note" style="margin:6px 0 0">${esc(L(
        'Hasta 3 amigos pueden aceptar tu tienda en cada rotación (10:00 / 22:00 UTC+8). Cada amigo disfruta sus propios límites de compra.',
        'Up to 3 friends can accept your shop per refresh (10:00 / 22:00 UTC+8). Every friend gets independent purchase limits.',
        '每次刷新最多允许 3 名好友接受你的神秘商店邀请；好友接受后占用 1 次名额，且双方每件商品的限购次数完全独立。'
      ))}</p>`;
    body.appendChild(head);

    const friends = data.friends || [];
    if (!friends.length) {
      body.insertAdjacentHTML('beforeend', `<div class="ms-empty-box"><p class="note">${esc(L(
        'Todavía no tienes amigos agregados. Añade amigos en la pantalla de Amigos para compartir tu tienda.',
        'You have no friends yet. Add friends in the Friends menu to share your Mystery Shop.',
        '你还没有已添加的好友，快去「好友」页面结交伙伴吧！'
      ))}</p></div>`);
      return;
    }

    const list = document.createElement('div');
    list.className = 'ms-list';
    for (const f of friends) {
      const sent = sentMap.get(f.uid);
      const row = document.createElement('div');
      row.className = 'ms-row';
      row.innerHTML = `
        <div class="ms-row-main">
          <span class="ms-dot ${f.online ? 'on' : ''}"></span>
          <div>
            <b translate="no">${esc(f.name)}</b>
            <div class="note" style="margin:2px 0 0">${esc(
              sent?.status === 'accepted'
                ? L('Ya aceptó tu invitación esta rotación', 'Accepted your invite this refresh', '本期已接受邀请并解锁访问')
                : sent?.status === 'pending'
                  ? L('Invitación enviada · esperando respuesta', 'Invite sent · waiting for response', '已发送邀请，等待好友接受')
                  : (f.online ? L('En línea', 'Online', '当前在线') : L('Desconectado', 'Offline', '当前离线'))
            )}</div>
          </div>
        </div>`;

      const btn = document.createElement('button');
      btn.type = 'button';
      if (sent?.status === 'accepted') {
        btn.className = 'btn small ghost';
        btn.disabled = true;
        btn.textContent = L('Aceptada ✓', 'Accepted ✓', '已接受 ✓');
      } else if (sent?.status === 'pending') {
        btn.className = 'btn small ghost';
        btn.disabled = true;
        btn.textContent = L('Enviada', 'Sent', '已发送');
      } else if (quotaFull) {
        btn.className = 'btn small ghost';
        btn.disabled = true;
        btn.textContent = L('Cupo lleno', 'Quota Full', '本期已满额');
      } else {
        btn.className = 'btn small gold';
        btn.disabled = busy;
        btn.textContent = L('Compartir tienda', 'Share Shop', '分享商店');
        btn.onclick = async () => {
          if (busy) return;
          busy = true;
          let ok = false;
          try {
            await G.Exchange.shareToFriend(f.uid);
            ok = true;
            G.Audio?.sfx?.('confirm');
            G.UI.toast(L(`Invitación enviada a ${f.name}`, `Shared Mystery Shop with ${f.name}`, `已向 ${f.name} 发送神秘商店邀请！`));
          } catch (e) {
            G.Audio?.sfx?.('error');
            G.UI.toast(e.message || String(e));
          } finally {
            busy = false;
          }
          if (ok) await refresh(data.hostUid);
        };
      }
      row.appendChild(btn);
      list.appendChild(row);
    }
    body.appendChild(list);
  }

  function renderInvites(body) {
    if (!G.Exchange.isServerMode()) {
      body.innerHTML = `<div class="ms-empty-box"><b>${esc(L('Se requiere cuenta en línea', 'Online Account Required', '需要登录在线账号'))}</b><p class="note">${esc(L(
        'Aquí aparecerá el historial de invitaciones de Tienda misteriosa recibidas de tus amigos.',
        'Mystery Shop invitations received from friends will appear here once signed in online.',
        '登录后，好友分享给你的神秘商店邀请（含待接受、已接受、已满额失效、已过期记录）都会显示在这里。'
      ))}</p></div>`;
      return;
    }

    const invites = data.incomingInvites || [];
    if (!invites.length) {
      body.innerHTML = `<div class="ms-empty-box"><p class="note">${esc(L(
        'Aún no has recibido invitaciones de Tienda misteriosa.',
        'You have not received any Mystery Shop invitations yet.',
        '暂未收到好友分享的神秘商店邀请。'
      ))}</p></div>`;
      return;
    }

    const list = document.createElement('div');
    list.className = 'ms-list';
    for (const inv of invites) {
      const row = document.createElement('div');
      row.className = `ms-row inv-${inv.status}`;
      const statusText = inv.status === 'pending'
        ? L('Disponible para aceptar', 'Available to accept', '可接受邀请')
        : inv.status === 'accepted'
          ? L('Aceptada · tienda desbloqueada', 'Accepted · shop unlocked', '已接受 · 可随时进入')
          : inv.status === 'full'
            ? L('Cupo lleno (3/3)', 'Invalid · quota full (3/3)', '已满额失效 (3/3)')
            : L('Expirada', 'Expired', '已过期');

      row.innerHTML = `
        <div class="ms-row-main">
          <div class="ms-inv-badge ${inv.status}">${esc(
            inv.status === 'pending' ? L('Pendiente', 'Pending', '待接受')
              : inv.status === 'accepted' ? L('Activa', 'Active', '已接受')
                : inv.status === 'full' ? L('Llena', 'Full', '已满额')
                  : L('Expirada', 'Expired', '已过期')
          )}</div>
          <div>
            <b><span translate="no">${esc(inv.hostName)}</span>${esc(L(' te compartió su tienda', ' shared their Mystery Shop', ' 的神秘商店邀请'))}</b>
            <div class="note" style="margin:2px 0 0">${esc(formatCycleLabel(inv.cycleId))} · ${esc(statusText)} (${inv.acceptedCount}/${inv.maxAccepted})</div>
          </div>
        </div>`;

      const ctrl = document.createElement('div');
      ctrl.className = 'row';
      ctrl.style.gap = '6px';
      if (inv.status === 'pending') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn small gold';
        btn.disabled = busy;
        btn.textContent = L('Aceptar', 'Accept', '接受邀请');
        btn.onclick = async () => {
          if (busy) return;
          busy = true;
          let nextHost = data.hostUid;
          try {
            const res = await G.Exchange.acceptInvite(inv.id);
            G.Audio?.sfx?.('confirm');
            G.UI.toast(L(`¡Invitación de ${inv.hostName} aceptada!`, `Accepted ${inv.hostName}'s shop invite!`, `已接受 ${inv.hostName} 的邀请，正在进入其神秘商店！`));
            tab = 'shop';
            activeHostUid = res.hostUid || inv.hostUid;
            nextHost = activeHostUid;
          } catch (e) {
            G.Audio?.sfx?.('error');
            G.UI.toast(e.message || String(e));
          } finally {
            busy = false;
          }
          await refresh(nextHost);
        };
        ctrl.appendChild(btn);
      } else if (inv.status === 'accepted') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn small';
        btn.textContent = L('Entrar', 'Visit Shop', '进入商店');
        btn.onclick = () => {
          tab = 'shop';
          activeHostUid = inv.hostUid;
          refresh(inv.hostUid);
        };
        ctrl.appendChild(btn);
      } else {
        const tag = document.createElement('span');
        tag.className = 'ms-inv-dead';
        tag.textContent = inv.status === 'full' ? L('Llena', 'Full', '已满额失效') : L('Expirada', 'Expired', '已过期');
        ctrl.appendChild(tag);
      }
      row.appendChild(ctrl);
      list.appendChild(row);
    }
    body.appendChild(list);
  }

  return { open, refresh, stopTimer };
})();
G.MysteryShopUI = G.ExchangeUI;
