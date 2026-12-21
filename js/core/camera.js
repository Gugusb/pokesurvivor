/* ============ camera.js — vista y transformación mundo<->pantalla ============
 * El ancho visible del mundo es constante (VIEW_W) sea cual sea el tamaño de
 * ventana, así el juego se siente igual en cualquier pantalla.
 */
G.Camera = {
  x: 0, y: 0,
  scale: 1,
  viewMultiplier: 1,
  VIEW_W: 614,              // +25% zoom-in; keeps max visible area within 25%-35% of 60x40 arena
  shake: 0,
  _sx: 0, _sy: 0,

  /** Recalcula la escala para el tamaño actual del canvas. */
  dpr: 1,

  // En pantallas más anchas que 16:9 (móviles en horizontal) se asegura
  // también un alto mínimo de mundo, para no ver una franja estrecha.
  MIN_VIEW_H: 336,

  resize(cssW, cssH, dpr = 1) {
    this.cssW = cssW; this.cssH = cssH;
    this.dpr = dpr;
    this.scale = Math.min(cssW / this.VIEW_W, cssH / this.MIN_VIEW_H) / this.viewMultiplier;
    this.w = cssW / this.scale;
    this.h = cssH / this.scale;
  },

  setViewMultiplier(value) {
    if (!Number.isFinite(value)) return;
    this.viewMultiplier = Math.max(2 / 3, Math.min(2, value));
    if (this.cssW > 0 && this.cssH > 0) this.resize(this.cssW, this.cssH, this.dpr);
  },

  follow(tx, ty, dt) {
    const view = G.Dev && G.Dev.canUse() ? G.Dev.viewMultiplier : 1 / (G.Settings?.get('zoom') || 1);
    if (this.viewMultiplier !== view) this.setViewMultiplier(view);
    this.x = G.U.damp(this.x, tx, 9, dt);
    this.y = G.U.damp(this.y, ty, 9, dt);
    if (G.World?.arena?.shape === 'rect') {
      const margin = 2.5 * G.World.TS;
      const maxX = Math.max(0, G.World.arena.halfW * G.World.TS + margin - this.w / 2);
      const maxY = Math.max(0, G.World.arena.halfH * G.World.TS + margin - this.h / 2);
      this.x = G.U.clamp(this.x, -maxX, maxX);
      this.y = G.U.clamp(this.y, -maxY, maxY);
    }
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.4);
      const a = this.shake * 7;
      this._sx = G.U.rand(-a, a);
      this._sy = G.U.rand(-a, a);
    } else { this._sx = this._sy = 0; }
  },

  kick(amount) {
    if (G.Settings.get('calm')) amount *= 0.25;      // "menos sacudidas"
    this.shake = Math.min(1.2, this.shake + amount);
  },

  /** Aplica la transformación de cámara al contexto. */
  apply(ctx) {
    // Redondea a píxeles físicos de pantalla: sin esto aparecen juntas de
    // 1 px entre chunks y los sprites "tiemblan" al moverse.
    const k = this.scale * this.dpr;
    ctx.translate(Math.round((-this.left() + this._sx) * k) / k,
                  Math.round((-this.top() + this._sy) * k) / k);
  },

  left() { return this.x - this.w / 2; },
  top() { return this.y - this.h / 2; },

  /** ¿Está el punto dentro de la vista (con margen)? */
  sees(x, y, pad = 60) {
    return x > this.left() - pad && x < this.left() + this.w + pad &&
           y > this.top() - pad && y < this.top() + this.h + pad;
  },

  /** Radio del círculo que envuelve la vista: usado para spawnear fuera. */
  outerRadius() { return Math.hypot(this.w, this.h) / 2 + 40; }
};
