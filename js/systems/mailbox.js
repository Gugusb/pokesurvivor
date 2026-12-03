/* ============ mailbox.js — 每日登录邮件与联盟爵位补给 ============ */
G.Mailbox = (() => {
  const MAX_MAILS = 30;
  const n0 = (v, max = 999999) => Math.max(0, Math.min(max, Number.isFinite(+v) ? Math.floor(+v) : 0));

  function todayKey(now = Date.now()) {
    const d = new Date(now);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function sanitizeEntry(m) {
    if (!m || typeof m !== 'object') return null;
    if (typeof m.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(m.date)) return null;
    const lv = Math.max(1, n0(m.level || 1, 9999));
    const balls = Math.max(1, n0(m.balls || 10, 9999));
    return {
      id: typeof m.id === 'string' && m.id ? m.id.slice(0, 40) : ('daily-' + m.date),
      date: m.date,
      kind: 'daily-nobility',
      level: lv,
      balls,
      createdAt: n0(m.createdAt || Date.now(), 9e15),
      claimed: !!m.claimed,
      claimedAt: m.claimed ? n0(m.claimedAt || Date.now(), 9e15) : 0
    };
  }

  function normalize(save) {
    if (!save) return [];
    const byDate = new Map();
    for (const raw of (Array.isArray(save.mailbox) ? save.mailbox : [])) {
      const m = sanitizeEntry(raw);
      if (!m) continue;
      const prev = byDate.get(m.date);
      if (!prev) { byDate.set(m.date, m); continue; }
      byDate.set(m.date, {
        ...prev,
        ...m,
        level: Math.max(prev.level, m.level),
        balls: Math.max(prev.balls, m.balls),
        claimed: !!(prev.claimed || m.claimed),
        claimedAt: prev.claimedAt || m.claimedAt || 0
      });
    }
    const list = [...byDate.values()].sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));
    if (list.length > MAX_MAILS) list.length = MAX_MAILS;
    save.mailbox = list;
    return list;
  }

  function ensureDaily(save = G.DB?.save, now = Date.now()) {
    if (!save) return { created: false, entry: null };
    const list = normalize(save);
    const date = todayKey(now);
    const existing = list.find(m => m.date === date && m.kind === 'daily-nobility');
    if (existing) return { created: false, entry: existing };
    const lv = G.Nobility?.view ? G.Nobility.view(save).level : 1;
    const balls = G.Nobility?.dailyPokeballs ? G.Nobility.dailyPokeballs(lv) : 10;
    const entry = {
      id: 'daily-' + date,
      date,
      kind: 'daily-nobility',
      level: lv,
      balls,
      createdAt: now,
      claimed: false,
      claimedAt: 0
    };
    list.unshift(entry);
    if (list.length > MAX_MAILS) list.length = MAX_MAILS;
    save.mailbox = list;
    if (save === G.DB?.save) G.DB.commit?.(true);
    return { created: true, entry };
  }

  function list(save = G.DB?.save) {
    return normalize(save);
  }

  function unreadCount(save = G.DB?.save) {
    if (!save) return 0;
    return normalize(save).filter(m => !m.claimed).length;
  }

  function claim(id, save = G.DB?.save, now = Date.now()) {
    if (!save) return null;
    const items = normalize(save);
    const mail = items.find(m => m.id === id);
    if (!mail || mail.claimed) return null;
    mail.claimed = true;
    mail.claimedAt = now;
    save.pokeballs ||= { pokeball: 5, masterball: 0 };
    save.pokeballs.pokeball = Math.min(9999, Math.max(0, Math.floor(+save.pokeballs.pokeball || 0)) + mail.balls);
    if (save === G.DB?.save) G.DB.commit?.(true);
    return { ok: true, mail, balls: mail.balls };
  }

  function claimAll(save = G.DB?.save, now = Date.now()) {
    if (!save) return { count: 0, totalBalls: 0 };
    const items = normalize(save);
    let count = 0;
    let totalBalls = 0;
    save.pokeballs ||= { pokeball: 5, masterball: 0 };
    for (const m of items) {
      if (m.claimed) continue;
      m.claimed = true;
      m.claimedAt = now;
      totalBalls += m.balls;
      count++;
    }
    if (totalBalls > 0) {
      save.pokeballs.pokeball = Math.min(9999, Math.max(0, Math.floor(+save.pokeballs.pokeball || 0)) + totalBalls);
      if (save === G.DB?.save) G.DB.commit?.(true);
    }
    return { count, totalBalls };
  }

  return { MAX_MAILS, todayKey, normalize, ensureDaily, list, unreadCount, claim, claimAll };
})();
