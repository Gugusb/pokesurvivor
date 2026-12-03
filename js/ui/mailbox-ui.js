/* ============ mailbox-ui.js — 联盟补给邮箱界面 ============ */
G.MailboxUI = (() => {
  const $ = id => document.getElementById(id);
  const L = (es, en, zh) => G.I18n?.lang === 'zh' ? zh : G.I18n?.lang === 'en' ? en : es;

  function refreshBadge() {
    const unread = G.Mailbox?.unreadCount?.(G.DB?.save) || 0;
    const dot = $('mail-dot');
    if (dot) dot.classList.toggle('hidden', unread <= 0);
    const sub = $('menu-mail-sub');
    if (sub) {
      sub.textContent = unread > 0
        ? L(`${unread} correo sin reclamar`, `${unread} unread reward(s)`, `${unread} 封未领取邮件`)
        : L('Recompensas diarias por rango', 'Daily League Nobility supplies', '每日爵位精灵球补给');
      sub.classList.toggle('gold', unread > 0);
    }
  }

  function open() {
    if (!G.DB?.save) return;
    G.Mailbox?.ensureDaily(G.DB.save);
    G.UI.show('scr-mail');
    render();
    refreshBadge();
  }

  function close() {
    G.MenuUI?.open?.();
  }

  function init() {
    $('mail-close')?.addEventListener('click', close);
    $('btn-mail')?.addEventListener('click', open);
    $('mail-claim-all')?.addEventListener('click', () => {
      const res = G.Mailbox?.claimAll(G.DB.save);
      if (res && res.count > 0) {
        G.Audio?.sfx?.('confirm');
        G.UI.toast(L(
          `Recogidas ${res.totalBalls} Poké Ball(s).`,
          `Claimed ${res.totalBalls} Poké Ball(s).`,
          `已全部领取！获得精灵球 ×${res.totalBalls}`
        ), 2800);
        render();
        refreshBadge();
      }
    });
  }

  function render() {
    const body = $('mail-body');
    if (!body || !G.DB?.save) return;
    const save = G.DB.save;
    const items = G.Mailbox.list(save);
    const nob = G.Nobility?.view ? G.Nobility.view(save) : { level: 1 };
    const dailyBalls = G.Nobility?.dailyPokeballs ? G.Nobility.dailyPokeballs(nob.level) : 10;
    const unread = items.filter(m => !m.claimed).length;

    const btnAll = $('mail-claim-all');
    if (btnAll) {
      btnAll.disabled = unread <= 0;
      btnAll.textContent = L('Recoger todo', 'Claim All', '一键领取');
    }

    const ballSvg = G.CaptureUI?.ballSvg ? G.CaptureUI.ballSvg(G.Capture.BALLS[0]) : '⚪';
    body.replaceChildren();

    const tip = document.createElement('p');
    tip.className = 'homestead-note';
    tip.textContent = L(
      `Rango de Nobleza actual: Nv.${nob.level} · Suministro diario: ${dailyBalls} Poké Ball(s) (+10 cada 20 niveles sobre Nv.20).`,
      `Current Nobility Lv.${nob.level} · Daily Supply: ${dailyBalls} Poké Ball(s) (+10 per 20 levels above Lv.20).`,
      `当前联盟爵位 Lv.${nob.level}：每日登录可获精灵球 ×${dailyBalls}（1-20级固定 10 个，之后每提升 20 级 +10 个）。`
    );
    body.appendChild(tip);

    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'homestead-empty';
      empty.innerHTML = `<b>${L('Buzón vacío', 'Inbox empty', '暂无邮件')}</b>`;
      body.appendChild(empty);
      return;
    }

    const listEl = document.createElement('div');
    listEl.className = 'mail-list';

    for (const m of items) {
      const row = document.createElement('div');
      row.className = 'mail-item' + (m.claimed ? '' : ' unread');

      const info = document.createElement('div');
      info.innerHTML = `<b>${L(`Suministro diario de la Liga (${m.date})`, `Daily League Supply (${m.date})`, `每日联盟爵位补给（${m.date}）`)}</b>
        <div style="font-size:12px;color:#94a3b8;margin-top:3px">${L(`Rango Nv.${m.level}`, `Nobility Lv.${m.level}`, `发放时爵位 Lv.${m.level}`)} · <span style="color:#fde68a;font-weight:700">${ballSvg} ${L('Poké Ball', 'Poké Ball', '精灵球')} ×${m.balls}</span></div>`;

      const act = document.createElement('div');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn small' + (m.claimed ? ' ghost' : ' gold');
      btn.disabled = !!m.claimed;
      btn.textContent = m.claimed ? L('Recogido', 'Claimed', '已领取') : L('Recoger', 'Claim', '领取');
      btn.onclick = () => {
        const res = G.Mailbox.claim(m.id, save);
        if (!res) return;
        G.Audio?.sfx?.('confirm');
        G.UI.toast(L(`Recibido: Poké Ball ×${res.balls}`, `Claimed Poké Ball ×${res.balls}`, `已领取：精灵球 ×${res.balls}`), 2500);
        render();
        refreshBadge();
      };
      act.appendChild(btn);
      row.append(info, act);
      listEl.appendChild(row);
    }
    body.appendChild(listEl);
  }

  return { init, open, close, render, refreshBadge };
})();
