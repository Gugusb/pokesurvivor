/* ============ upgrades.js — mejoras permanentes entre runs ============
 * Se compran con Pokémonedas en el menú. `per` es lo que da cada nivel.
 */
G.Upgrades = (() => {
  const LIST = [
    { id: 'hp',     icon: 'pixel:590654', name: 'Vitalidad',      unit: '+3% vida base',            max: 10, base: 60,  grow: 1.35 },
    { id: 'atk',    icon: 'fist', name: 'Fuerza',         unit: '+4% a ambos ataques base',           max: 10, base: 80,  grow: 1.38 },
    { id: 'spd',    icon: 'pixel:1396107', name: 'Zancada',        unit: '+3% velocidad base',      max: 8,  base: 70,  grow: 1.4 },
    { id: 'cd',     icon: 'pixel:1380748', name: 'Reflejos',       unit: '+3% agilidad base',        max: 8,  base: 90,  grow: 1.42 },
    { id: 'def',    icon: 'pixel:1090643', name: 'Coraza',         unit: '+5% a ambas defensas base',        max: 8,  base: 80,  grow: 1.4 },
    { id: 'regen',  icon: 'pixel:588956', name: 'Síntesis',       unit: 'Recupera 0.2% de vida base/s',        max: 5,  base: 120, grow: 1.5 },
    { id: 'magnet', icon: 'pixel:622375', name: 'Imán',           unit: '+12% recogida',      max: 6,  base: 50,  grow: 1.4 },
    { id: 'xp',     icon: 'pixel:846319', name: 'Sabiduría',      unit: '+5% experiencia',    max: 8,  base: 100, grow: 1.42 },
    { id: 'coins',  icon: 'pixel:269975', name: 'Fortuna',        unit: '+8% Pokémonedas',    max: 8,  base: 120, grow: 1.45 },
    { id: 'moves',  icon: 'pixel:429998', name: 'Nivel inicial adicional', unit: '+1 nivel al empezar', max: 1, base: 1500, grow: 1 },
    { id: 'crit',   icon: 'pixel:92758', name: 'Golpe Crítico',  unit: '+3% de críticos (x1,5 de daño)', max: 10, base: 90, grow: 1.4 },
    { id: 'reroll', icon: 'pixel:1002150', name: 'Cambio de cartas', unit: '+1 cambio de cartas de nivel por run', max: 5, base: 150, grow: 1.6 },
    { id: 'ban',    icon: 'ban', name: 'Veto',           unit: 'Bloquea 1 movimiento: no te sale en las cartas', max: 3, base: 300, grow: 1.9 }
  ];
  const BY = {};
  for (const u of LIST) BY[u.id] = u;

  function cost(id, lvl) {
    const u = BY[id];
    return Math.round(u.base * Math.pow(u.grow, lvl) / 10) * 10;
  }

  function costToMax(id, lvl) {
    const u = BY[id];
    let total = 0;
    for (let n = Math.max(0, lvl | 0); n < u.max; n++) total += cost(id, n);
    return total;
  }

  function buy(dex, id, toMax = false) {
    return false; // Progression is now earned exclusively from finite packs.
  }

  /** Niveles comprados -> modificadores para G.Player. */
  function perks(levels = {}) {
    // Nunca por encima del máximo (una partida editada a mano no da más poder).
    const L = id => Math.max(0, Math.min(BY[id].max, Math.floor(+levels[id] || 0)));
    const skill=id=>Math.max(0,Math.min(6,Math.floor(+levels[id]||0)));
    return {
      maxPpBonus:skill('maxpp'),ppRetention:skill('retention')*.03,
      statGrowth:{hp:L('hp')*.03,atk:L('atk')*.04,spa:L('atk')*.04,spd:L('spd')*.03,agility:skill('agility')*.05,stamina:skill('stamina')*.05,defense:L('def')*.05,spdef:L('def')*.05},
      regenBase:L('regen')*.002,
      magnetMul: 1 + L('magnet') * 0.12,
      xpMul: 1 + L('xp') * 0.05,
      coinMul: 1 + L('coins') * 0.08,
      startLevels: L('moves'),
      crit: L('crit') * 0.03,
      rerolls: L('reroll'),
      bans: L('ban')
    };
  }

  return { LIST, BY, cost, costToMax, buy, perks };
})();
