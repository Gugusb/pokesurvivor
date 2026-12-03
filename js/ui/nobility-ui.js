/* ============ nobility-ui.js — 联盟训练家爵位与每 5 级奖励面板 ============ */
G.NobilityUI = (() => {
  const $ = id => document.getElementById(id);
  const L = (es, en, zh) => G.I18n?.lang === 'zh' ? zh : G.I18n?.lang === 'en' ? en : es;

  function refreshBadge() {
    if (!G.DB?.save || !G.Nobility) return;
    const v = G.Nobility.view(G.DB.save);
    const topEl = $('nobility-lv-text');
    if (topEl) topEl.textContent = `Lv.${v.level}`;
    const sub = $('menu-nobility-sub');
    if (sub) {
      sub.textContent = L(
        `Nv.${v.level} · Aturdimiento +${(v.stunBoost * 100).toFixed(1)}% · Diario ×${v.dailyBalls}`,
        `Lv.${v.level} · Stun +${(v.stunBoost * 100).toFixed(1)}% · Daily ×${v.dailyBalls}`,
        `Lv.${v.level} · 眩晕 +${(v.stunBoost * 100).toFixed(1)}% · 每日×${v.dailyBalls}球`
      );
    }
  }

  function open() {
    if (!G.DB?.save) return;
    G.UI.show('scr-nobility');
    render();
  }

  function close() {
    G.MenuUI?.open?.();
  }

  function init() {
    $('nobility-close')?.addEventListener('click', close);
    $('btn-nobility')?.addEventListener('click', open);
  }

  function render() {
    const body = $('nobility-body');
    if (!body || !G.DB?.save || !G.Nobility) return;
    const save = G.DB.save;
    const v = G.Nobility.view(save);
    const lang = G.I18n?.lang === 'zh' ? 'zh' : G.I18n?.lang === 'en' ? 'en' : 'es';
    const xpNext = v.xpNext || v.need || 50;
    const dailyBalls = v.dailyBalls ?? v.dailyPokeballs ?? 10;
    const pct = Math.min(100, Math.round((v.xp / Math.max(1, xpNext)) * 1000) / 10);
    const normalPct = (0.0005 * (1 + v.stunBoost) * 100).toFixed(4);
    const elitePct = (0.005 * (1 + v.stunBoost) * 100).toFixed(3);
    const toNext5 = 5 - (v.level % 5);
    const nextStepPct = (v.level + toNext5) <= 100 ? '+2%' : '+0.5%';

    body.replaceChildren();

    const hero = document.createElement('div');
    hero.className = 'nobility-hero';
    hero.innerHTML = `
      <div class="nobility-lv-badge">
        <small>${L('Rango Liga', 'Nobility Rank', '联盟爵位')}</small>
        <b>Lv.${v.level}</b>
      </div>
      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700">
          <span>${L('Medallas de la Liga', 'League Medals EXP', '爵位升级经验（联盟勋章）')}</span>
          <span style="color:#fde68a">${v.xp} / ${xpNext}</span>
        </div>
        <div class="nobility-bar-track"><div class="nobility-bar-fill" style="width:${pct}%"></div></div>
        <div style="font-size:12px;color:#94a3b8;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <span>${L(`Acumulado total: ${v.totalMedals.toLocaleString()}`, `Total Earned: ${v.totalMedals.toLocaleString()}`, `累计勋章：${v.totalMedals.toLocaleString()}`)}</span>
          <span>${L('Nv.1-20: 50→1000 · Nv.20+: 1200/nivel', 'Lv.1-20: 50→1000 · Lv.20+: 1200/lv', '升级需求：1-20 级由 50 递增至 1000，20+ 级固定 1200')}</span>
        </div>
      </div>`;
    body.appendChild(hero);

    const grid = document.createElement('div');
    grid.className = 'nobility-stats-grid';
    const stats = [
      {
        label: L('Bono de aturdimiento (cada 5 Nv.)', 'Every-5-Lv Stun Boost', '每 5 级眩晕概率提升总计'),
        val: `+${(v.stunBoost * 100).toFixed(1)}%`,
        sub: L(`Siguiente en ${toNext5} Nv. (${nextStepPct})`, `Next in ${toNext5} lv (${nextStepPct})`, `距离下次奖励还有 ${toNext5} 级（${nextStepPct}）`)
      },
      {
        label: L('Aturdimiento Normal (directo)', 'Normal Stun (direct)', '普通怪击败直接眩晕进家园'),
        val: `${normalPct}%`,
        sub: L('Base 0.05% · sin acercarse', 'Base 0.05% · auto transfer', '基础 0.05% · 无需靠近')
      },
      {
        label: L('Aturdimiento Élite (directo)', 'Elite Stun (direct)', '精英怪击败直接眩晕进家园'),
        val: `${elitePct}%`,
        sub: L('Base 0.5% · sin acercarse', 'Base 0.5% · auto transfer', '基础 0.50% · 无需靠近')
      },
      {
        label: L('Correo diario (Poké Balls)', 'Daily Login Mail', '每日登录邮件精灵球'),
        val: `×${dailyBalls}`,
        sub: L('1-20: 10 · +10 cada 20 Nv.', '1-20: 10 · +10 per 20 Lv.', '1-20级 10 球 · 每升 20 级 +10 球')
      }
    ];
    for (const st of stats) {
      const card = document.createElement('div');
      card.className = 'nobility-stat-card';
      card.innerHTML = `<small>${st.label}</small><b>${st.val}</b><div style="font-size:11px;color:#93c5fd;margin-top:3px">${st.sub}</div>`;
      grid.appendChild(card);
    }
    body.appendChild(grid);

    const rules = document.createElement('p');
    rules.className = 'homestead-note';
    rules.textContent = L(
      'Medallas en Hogar: Fallar +50 · Captura +200 · Épico +200 · Legendario +500 · Mítico +3000 (Legendario ×5 / Singular ×3; además +10× Monedas Liga). Cada 5 Nv.: +2% (Nv.1-100) / +0.5% (Nv.100+).',
      'Homestead Medals: Fail +50 · Catch +200 · >=Epic +200 · >=Legendary +500 · >=Mythic +3000 (Legendary ×5 / Mythical ×3; also grants 10× League Coins). Every 5 Lv.: +2% (Lv.1-100) / +0.5% (Lv.100+).',
      '家园捕捉勋章：失败 +50；成功 +200（≥史诗 +200、≥传说 +500、≥神话 +3000），神兽翻 5 倍、幻兽翻 3 倍，且获勋章时额外奖励 10 倍联盟币！1-100 级每 5 级 +2%，100+ 级每 5 级 +0.5%。'
    );
    body.appendChild(rules);

    const titleHead = document.createElement('h4');
    titleHead.style.cssText = 'margin:10px 0 8px;color:#fde68a;font-size:14px;';
    titleHead.textContent = L('Títulos exclusivos de Nobleza (Nv.40 / 80 / 120 / 160 / 200)', 'Nobility Titles (Every 40 levels up to Lv.200)', '爵位专属称号（1-200 级每 40 级解锁 1 个，可在玩家名片佩戴）');
    body.appendChild(titleHead);

    const tList = document.createElement('div');
    tList.className = 'nobility-titles-list';
    for (const t of G.Nobility.TITLES) {
      const unlocked = v.level >= t.level;
      const row = document.createElement('div');
      row.className = 'nobility-title-row' + (unlocked ? ' unlocked' : '');
      row.innerHTML = `
        <div>
          <b style="color:${unlocked ? t.color : '#94a3b8'}">${unlocked ? '✦ ' : '🔒 '}Lv.${t.level} · ${t.label[lang] || t.label.zh}</b>
          <div style="font-size:12px;color:#94a3b8">${L(`Alcanza Nv.${t.level} de Nobleza`, `Reach Nobility Lv.${t.level}`, `联盟爵位达到 Lv.${t.level} 解锁`)}</div>
        </div>
        <span class="nc-title-tag" style="border:1px solid ${t.color};color:${t.color}">${unlocked ? L('Desbloqueado', 'Unlocked', '已解锁') : L('Bloqueado', 'Locked', '未解锁')}</span>`;
      tList.appendChild(row);
    }
    body.appendChild(tList);
  }

  return { init, open, close, render, refreshBadge };
})();
