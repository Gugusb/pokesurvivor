/* ============ hud.js — interfaz dentro del canvas ============
 * Se dibuja en coordenadas de PANTALLA (sin la transformación de cámara).
 */
G.HUD = (() => {
  const F = (w, s) => `${w} ${s}px Pixelify,"Segoe UI",system-ui,sans-serif`;

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function bar(ctx, x, y, w, h, frac, col, bg = 'rgba(0,0,0,.55)') {
    roundRect(ctx, x, y, w, h, h / 2); ctx.fillStyle = bg; ctx.fill();
    if (frac > 0) {
      ctx.save();
      roundRect(ctx, x, y, w, h, h / 2); ctx.clip();
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w * G.U.clamp(frac, 0, 1), h);
      ctx.restore();
    }
  }

  let xpGrad = null, xpGradW = 0;
  function draw(ctx, w, h, pl, st) {
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    G.Touch.clearButtons();
    const touch = G.Touch.active;
    const compact = h <= 520;

    // ---------- barra de experiencia (borde superior) ----------
    const xpF = pl.xp / pl.xpNext;
    const xpH = compact ? 5 : 7;
    ctx.fillStyle = 'rgba(0,0,0,.5)';
    ctx.fillRect(0, 0, w, xpH);
    if (xpGradW !== w || !xpGrad) {
      xpGradW = w;
      xpGrad = ctx.createLinearGradient(0, 0, w, 0);
      xpGrad.addColorStop(0, '#4fd1ff'); xpGrad.addColorStop(1, '#a98bff');
    }
    ctx.fillStyle = xpGrad;
    ctx.fillRect(0, 0, w * G.U.clamp(xpF, 0, 1), xpH);

    // ---------- vida + nivel ----------
    const px = compact ? 10 : 16, py = compact ? 11 : 20;
    ctx.font = F(800, compact ? 11 : 13);
    ctx.fillStyle = '#eaf2ff';
    ctx.textAlign = 'left';
    ctx.fillText(pl.megaForm ? G.MegaPreview.label(G.MegaPreview.BY_ID[pl.megaForm]) + (G.Mega && G.Mega.active(pl) ? ' · Mega ' + Math.ceil(pl.megaState.left) + 's' : ' · ' + G.T('Vista previa de recursos')) : pl.mon.name, px, py + (compact ? 9 : 10));

    ctx.font = F(700, compact ? 9 : 11);
    ctx.fillStyle = '#ffcb3d';
    ctx.fillText('Nv. ' + pl.level, px, py + (compact ? 21 : 26));

    const hpBarX = px + (compact ? 38 : 48), hpBarW = compact ? 124 : 168, hpBarH = compact ? 9 : 11;
    bar(ctx, hpBarX, py + (compact ? 14 : 17), hpBarW, hpBarH, pl.hp / pl.maxHp, '#ff5f6d');
    ctx.font = F(700, compact ? 8 : 10);
    ctx.fillStyle = 'rgba(255,255,255,.95)';
    ctx.textAlign = 'center';
    ctx.fillText(Math.ceil(pl.hp) + ' / ' + Math.ceil(pl.maxHp), hpBarX + hpBarW / 2, py + (compact ? 21 : 26));

    // buffs activos
    const COL = { atk: '#ff6b4d', spd: '#7fe0ff', def: '#b0b8c8', regen: '#5fe08a' };
    const LBL = { atk: 'ATK', spd: 'VEL', def: 'DEF', regen: 'REG' };
    const buffY = py + (compact ? 26 : 34), buffH = compact ? 13 : 15;
    let bx = px;
    ctx.textAlign = 'left';
    for (const k in pl.buffs) {
      const b = pl.buffs[k];
      if (b.n <= 0) continue;
      ctx.font = F(800, compact ? 8 : 9);
      const txt = LBL[k] + ' ×' + pl.buffStacks(b);
      const tw = ctx.measureText(txt).width + (compact ? 9 : 12);
      roundRect(ctx, bx, buffY, tw, buffH, 6);
      ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fill();
      ctx.fillStyle = COL[k];
      ctx.fillText(txt, bx + (compact ? 4 : 6), buffY + buffH - 4);
      bx += tw + 4;
    }

    ctx.font = F(700, compact ? 9 : 10); ctx.fillStyle = '#e8c5ff';
    ctx.fillText(G.Abilities.status(pl), px, py + (compact ? 50 : 70));

    // ---------- reloj / bioma / kills ----------
    if (!G.Expedition?.active) {
      ctx.textAlign = 'center';
      ctx.font = F(800, 26);
      ctx.fillStyle = 'rgba(255,255,255,.95)';
      ctx.fillText(G.U.mmss(st.time), w / 2, 42);
      if (G.Difficulty) {
        ctx.font = F(700, 10); ctx.fillStyle = '#ffd46b';
        ctx.fillText(G.T('Dificultad') + ' ' + (st.difficulty || G.Difficulty.current) + '★ · ' + (G.Game.speed || 1) + '×', w / 2, 16);
      }
      ctx.font = F(600, 10);
      ctx.fillStyle = '#8fa3c4';
      ctx.fillText(G.World.biomeName().toUpperCase() + '  ·  ' + pl.kills + ' DERROTADOS  ·  ' + pl.coins + ' MONEDAS', w / 2, 58);
    }

    // Live score stays clear of the health bar, boss bar and touch controls.
    if(G.Game.runScore){
      const score=G.Game.runScore();ctx.textAlign='right';ctx.font=F(800,12);
      const label=G.T('Puntuación estimada')+' '+score.total.toLocaleString();
      const width=ctx.measureText(label).width+16;
      roundRect(ctx,w-width-12,98,width,24,8);ctx.fillStyle='rgba(15,24,52,.8)';ctx.fill();
      ctx.fillStyle='#ffe19b';ctx.fillText(label,w-20,114);
    }

    // ---------- clima (arriba a la derecha) ----------
    const wx = G.Weather.current;
    if (wx) {
      ctx.font = F(800, compact ? 9 : 11);
      ctx.textAlign = 'left';
      const txt = wx.name.toUpperCase() + ' · ' + Math.ceil(wx.left) + 's' + (G.Weather.suppressed ? ' · ' + G.T('Clima anulado') : '');
      const icoS = compact ? 15 : 20, pillH = compact ? 20 : 26;
      const tw = ctx.measureText(txt).width + (compact ? 28 : 40);
      const x0 = w - tw - (compact ? 10 : 16) - (touch ? (compact ? 42 : 56) : 0), y0 = compact ? 9 : 14;
      roundRect(ctx, x0, y0, tw, pillH, compact ? 7 : 9);
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fill();
      G.Icons.draw(ctx, wx.icon, x0 + 5, y0 + (pillH - icoS) / 2, icoS);
      ctx.fillStyle = wx.color;
      ctx.fillText(txt, x0 + (compact ? 24 : 32), y0 + (compact ? 13 : 17));
    }

    // ---------- barra del jefe ----------
    const boss = G.EnemyMgr.all().find(e => e.boss && !e.dead);
    if (boss) {
      let bossY = compact ? 36 : 70;
      const jsEl = G.Expedition?.active ? document.getElementById('journey-status') : null;
      if (jsEl && !jsEl.hidden) {
        const r = jsEl.getBoundingClientRect();
        if (r.height > 0) bossY = Math.max(bossY, Math.ceil(r.bottom + (compact ? 4 : 8)));
      }
      ctx.textAlign='center';
      const bw = Math.min(compact ? 300 : 420, w - (compact ? 220 : 80));
      const bh = compact ? 10 : 12;
      bar(ctx, (w - bw) / 2, bossY, bw, bh, boss.hp / boss.maxHp, '#ffcb3d');
      ctx.font = F(800, compact ? 8 : 10);
      ctx.fillStyle = '#20160a';
      ctx.fillText((boss.name+(boss.bossGuard?.resistance>.1?' · '+G.T('Guardia furiosa'):'')).toUpperCase(), w / 2, bossY + bh - 2);
      const is = G.BossCombat?.innate?.(boss);
      if (is) {
        const sy = bossY + bh + 3, sh = compact ? 9 : 11;
        const frac = is.state === 'active' ? is.hp / is.max : is.state === 'stunned' ? is.stunT / 8 : is.charge / is.max;
        const col = is.state === 'active' ? '#63e0ff' : is.state === 'stunned' ? '#ffb347' : '#b993ff';
        const lbl = is.state === 'active'
          ? (G.I18n.lang === 'zh' ? '生得护盾 ' : 'INNATE SHIELD ') + Math.ceil(is.hp) + '/' + is.max
          : is.state === 'stunned'
            ? (G.I18n.lang === 'zh' ? '破盾眩晕 ' : 'BROKEN ') + is.stunT.toFixed(1) + 's (+20%)'
            : (G.I18n.lang === 'zh' ? '护盾充能 ' : 'CHARGING ') + Math.floor(is.charge) + '/' + is.max;
        bar(ctx, (w - bw) / 2, sy, bw, sh, frac, col, 'rgba(8,18,32,.75)');
        ctx.font = F(800, compact ? 8 : 9);
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = 'rgba(8,16,28,.85)';
        ctx.strokeText(lbl, w / 2, sy + sh - 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(lbl, w / 2, sy + sh - 2);
      }
    }

    // ---------- aviso ----------
    const cam = G.Camera;

    // Poder de altar activo.
    if (pl.power) {
      const pw = pl.power, txt = pw.def.name.toUpperCase() + ' ' + Math.ceil(pw.t) + 's';
      ctx.font = F(800, 9);
      ctx.textAlign = 'left';
      const tw = ctx.measureText(txt).width + 12;
      roundRect(ctx, bx, py + 34, tw, 15, 7);
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fill();
      ctx.fillStyle = pw.def.color;
      ctx.fillText(txt, bx + 6, py + 45);
      bx += tw + 5;
    }

    if (G.Coop.active) drawCoop(ctx, w, h, pl, px, py + (bx > px ? 56 : 40));

    // Grieta: flecha grande que late en el borde si no se ve, y si se ve, una
    // flecha que bota encima; en la arena, cuenta atrás.
    const rift = G.Rift.rift;
    if (rift) {
      const sx = (rift.x - cam.left()) * cam.scale, sy = (rift.y - 40 - cam.top()) * cam.scale;
      const now = performance.now() / 1000, beat = 0.5 + Math.sin(now * 7) * 0.5;
      const label = 'GRIETA · ' + Math.round(G.U.dist(pl.x, pl.y, rift.x, rift.y) / 32) + ' m · ' + Math.ceil(rift.ttl) + ' s';
      const off = sx < 0 || sx > w || sy < 0 || sy > h;
      ctx.save();
      if (off) {
        const M = 52, ex = G.U.clamp(sx, M, w - M), ey = G.U.clamp(sy, M + 70, h - M - 80);
        const a = Math.atan2(sy - ey, sx - ex), ca = Math.cos(a), sa = Math.sin(a);
        ctx.translate(ex, ey);
        // Halo que late.
        ctx.globalAlpha = 0.18 + beat * 0.22;
        ctx.fillStyle = '#b48aff';
        ctx.beginPath(); ctx.arc(0, 0, 30 + beat * 8, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = 1;
        const tri = (k) => {
          ctx.beginPath();
          ctx.moveTo(ca * 40 * k, sa * 40 * k);
          ctx.lineTo(Math.cos(a + 2.45) * 20 * k, Math.sin(a + 2.45) * 20 * k);
          ctx.lineTo(Math.cos(a - 2.45) * 20 * k, Math.sin(a - 2.45) * 20 * k);
          ctx.closePath();
        };
        tri(1.12); ctx.fillStyle = '#1a0b33'; ctx.fill();
        tri(1); ctx.fillStyle = beat > 0.5 ? '#e2d0ff' : '#a06bff'; ctx.fill();
        ctx.font = F(800, 12);
        ctx.textAlign = ca > 0.3 ? 'right' : ca < -0.3 ? 'left' : 'center';
        const lx = -ca * 34, ly = -sa * 30 + 4;
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.85)';
        ctx.strokeText(label, lx, ly);
        ctx.fillStyle = '#e2d0ff';
        ctx.fillText(label, lx, ly);
      } else {
        // Encima de la grieta: flecha hacia abajo que bota.
        const by = sy - 46 - Math.abs(Math.sin(now * 4)) * 10;
        ctx.translate(sx, by);
        ctx.beginPath(); ctx.moveTo(-15, -12); ctx.lineTo(15, -12); ctx.lineTo(0, 8); ctx.closePath();
        ctx.lineWidth = 4; ctx.strokeStyle = '#1a0b33'; ctx.stroke();
        ctx.fillStyle = beat > 0.5 ? '#e2d0ff' : '#a06bff'; ctx.fill();
        ctx.font = F(800, 11); ctx.textAlign = 'center';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.85)';
        const l2 = 'GRIETA · ' + Math.ceil(rift.ttl) + ' s';
        ctx.strokeText(l2, 0, -18); ctx.fillStyle = '#e2d0ff'; ctx.fillText(l2, 0, -18);
      }
      ctx.restore();
    }
    if (G.Rift.inArena) {
      ctx.textAlign = 'center';
      ctx.font = F(800, 12);
      ctx.fillStyle = '#d9c2ff';
      ctx.fillText('GRIETA · ' + G.U.mmss(G.Rift.timeLeft), w / 2, boss ? 98 : 76);
    }

    // Eventos: cuenta atrás, flecha al Pokémon perdido / a la marca y a los duendes.
    G.Events.drawHud(ctx, w, h, pl, F);

    // Aviso propio al abrirse una grieta (no lo tapan los otros avisos).
    if (rift && rift.t < 4.5) {
      const a = Math.min(1, rift.t * 4, (4.5 - rift.t) * 2), pop = 1 + Math.max(0, 0.25 - rift.t) * 1.6;
      const y0 = h * 0.2;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(w / 2, y0); ctx.scale(pop, pop);
      ctx.font = F(800, 20);
      const t1 = '¡SE HA ABIERTO UNA GRIETA!', t2 = 'Sigue la flecha morada: dentro te espera un legendario';
      const bw = Math.min(w - 24, Math.max(ctx.measureText(t1).width, (ctx.font = F(700, 11), ctx.measureText(t2).width)) + 36);
      roundRect(ctx, -bw / 2, -26, bw, 52, 10);
      ctx.fillStyle = 'rgba(26,11,51,.88)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#b48aff'; ctx.stroke();
      ctx.textAlign = 'center';
      ctx.font = F(800, 20); ctx.fillStyle = '#e2d0ff'; ctx.fillText(t1, 0, -2);
      ctx.font = F(700, 11); ctx.fillStyle = '#c9b0ff'; ctx.fillText(t2, 0, 16);
      ctx.restore();
    }

    const ban = G.Spawner.banner();
    if (ban) {
      const a = Math.min(1, ban.t * 1.6);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = F(800, 22);
      ctx.fillStyle = '#ffcb3d';
      ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 4;
      ctx.strokeText(ban.text, w / 2, h * 0.3);
      ctx.fillText(ban.text, w / 2, h * 0.3);
      ctx.restore();
    }

    if(G.Targeting?.manual(pl)){
      const x=(pl.x-cam.left())*cam.scale,y=(pl.y-cam.top())*cam.scale,r=Math.max(18,pl.r*cam.scale+8),a=pl.aim;
      ctx.save();ctx.strokeStyle='#8be8ff';ctx.fillStyle='#8be8ff';ctx.lineWidth=2;ctx.globalAlpha=.85;ctx.beginPath();ctx.moveTo(x+Math.cos(a)*r,y+Math.sin(a)*r);ctx.lineTo(x+Math.cos(a)*(r+26),y+Math.sin(a)*(r+26));ctx.stroke();ctx.beginPath();ctx.arc(x+Math.cos(a)*(r+30),y+Math.sin(a)*(r+30),3,0,Math.PI*2);ctx.fill();ctx.restore();
    }
    // ---------- ranura de movimientos ----------
    const mobile=touch?G.Touch.controls(w,h):null;
    const S = mobile?mobile.size:(compact?42:54), GAP = compact?7:9;
    const n = touch?4:Math.max(1, pl.slots.length);
    const hasZ = !!(G.ZMoves && G.ZMoves.hasStone(pl));
    const hasMega = hasZ || !!(pl.megaState && pl.megaState.id);
    const activeItem=!hasMega&&G.Items?.ACTIVE[pl.activeItem];
    const hasEquipment=hasMega||!!activeItem;
    const hasLeader=G.LeaderAbilities?.active();const totalW = (n + Number(hasEquipment)+Number(hasLeader)) * S + (n - 1 + Number(hasEquipment)+Number(hasLeader)) * GAP;
    let sx = mobile?mobile.item.x:(w - totalW) / 2;
    // Por encima de la barra de inicio del iPhone (allí los toques a veces no llegan).
    const sy = mobile?mobile.item.y:h-S-(compact?14:18);
    if(hasLeader){const lx=mobile?(mobile.compact?(hasEquipment?mobile.item.x-S-GAP:mobile.item.x):mobile.item.x-S-GAP):sx,ly=mobile?(mobile.compact?mobile.item.y:Math.max(12,mobile.item.y-S-GAP)):sy;G.LeaderAbilitiesUI.hud(ctx,pl,lx,ly,S);if(!mobile)sx+=S+GAP;}
    const slotIcon = Math.round(S * 0.56);
    if (hasZ) {
      const zs=G.ZMoves.state(pl),ready=zs.phase==='ready'&&zs.charges>0,choosing=zs.phase==='choose',casting=zs.phase==='cast';
      roundRect(ctx,sx,sy,S,S,compact?9:12);ctx.fillStyle='rgba(40,30,10,.95)';ctx.fill();
      ctx.strokeStyle=ready||choosing?'#fff0a0':'#a7a2b8';ctx.lineWidth=choosing?3:1.8;ctx.stroke();
      const zsSize = Math.round(S * 0.50);
      G.ZMoves.drawStone(ctx,sx+(S-zsSize)/2,sy+2,zsSize,zs.type);
      ctx.font=F(800,compact?8:9);ctx.fillStyle='#fff';ctx.textAlign='center';
      ctx.fillText(choosing?G.T('Elegir Z'):casting?'Z…':zs.phase==='cooldown'?Math.ceil(zs.cooldown)+'s':zs.charges+'/3',sx+S/2,sy+S-(compact?6:10));
      ctx.textAlign='right';ctx.fillText(zs.charges+'/3',sx+S-3,sy+(compact?9:11));ctx.textAlign='center';
      ctx.fillText('Z',sx+6,sy+(compact?9:11));
      G.Touch.addButton(sx,sy,S,S,()=>G.ZMoves.arm(pl),GAP/2);sx+=S+GAP;
    } else if (hasMega) {
      const ms = pl.megaState, running = G.Mega.active(pl), ready = !running && G.Mega.eligible(pl) && ms.energy >= G.Mega.CAP;
      roundRect(ctx, sx, sy, S, S, compact?9:12); ctx.fillStyle = running ? 'rgba(30,27,75,.95)' : 'rgba(26,20,56,.95)'; ctx.fill();
      ctx.strokeStyle = running ? '#93c5fd' : ready ? '#fff2a0' : '#818cf8'; ctx.lineWidth = (ready || running) ? 2.5 : 1.5; ctx.stroke();
      G.Icons.draw(ctx, 'megaStone', sx + (S - slotIcon) / 2, sy + 3, slotIcon);
      ctx.font = F(800, compact?8:9); ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.fillText(running ? Math.ceil(ms.left) + 's' : ready ? G.T('Lista') : Math.floor(ms.energy) + '/' + G.Mega.CAP, sx + S / 2, sy + S - (compact?7:10));
      ctx.fillText('F', sx + 6, sy + (compact?9:11));
      bar(ctx, sx + 4, sy + S - 5, S - 8, 3, running ? ms.left / G.Mega.DURATION : ms.energy / G.Mega.CAP, running ? '#60a5fa' : '#7c6cff');
      G.Touch.addButton(sx, sy, S, S, () => G.Mega.activate(pl), GAP / 2);
      sx += S + GAP;
    }
    if(activeItem){
      const ix=sx,iy=sy;
      roundRect(ctx,ix,iy,S,S,compact?9:12);ctx.fillStyle='rgba(20,35,45,.9)';ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle=pl.activeItemCd<=0?'#9ef5c1':'#63708b';ctx.stroke();
      ctx.font=F(700,compact?8:9);ctx.textAlign='center';ctx.fillStyle='#c6efda';if(!touch)ctx.fillText(G.T(activeItem.name),ix+S/2,iy-5);
      G.Icons.draw(ctx,activeItem.icon,ix+(S-slotIcon)/2,iy+3,slotIcon);ctx.font=F(800,compact?8:9);ctx.textAlign='center';ctx.fillStyle='#d8f4ff';
      ctx.fillText(pl.activeItemCd>0?Math.ceil(pl.activeItemCd)+'s':G.T(pl.ppPotionReady?'PP preparados':'Lista'),ix+S/2,iy+S-(compact?6:7));
      bar(ctx,ix+4,iy+S-4,S-8,3,1-pl.activeItemCd/activeItem.cooldown,'#82e8b0');
      G.Touch.addButton(ix,iy,S,S,()=>G.Items.useActive(pl),GAP/2);
      ctx.font=F(800,compact?8:10);ctx.textAlign='left';ctx.fillStyle='#fff';ctx.fillText('0',ix+4,iy+(compact?9:11));
      sx+=S+GAP;
    }

    const BOND = '#ff8ad8';
    const cdOf = m => m.kind === 'orbit' ? 0 : G.U.clamp(m.t / (m.cd * pl.cdMul), 0, 1);
    const ppOf=m=>G.MovePP?G.MovePP.state(pl,m):null;
    if(pl.tempPP>0){
      ctx.font=F(700,10);ctx.textAlign='center';ctx.fillStyle='#a0efff';
      ctx.fillText(G.T('PP de reserva')+' '+pl.tempPP,w/2,sy-32);
    }

    for (let i = 0; i < n; i++) {
      const g = pl.slots[i] || [];
      const m = g[0];
      const fused = g.length > 1;
      const on = i === pl.active;
      const x = mobile?mobile.moves[i].x:sx+i*(S+GAP);
      const y = mobile?mobile.moves[i].y:on?sy-6:sy;
      // Tocar (o hacer clic en) un icono activa ese movimiento.
      G.Touch.addButton(x,y,S,S,()=>{if(m&&G.Game.state==='playing'){G.MoveControl?G.MoveControl.input(pl,i):pl.setActive(i);G.Audio.sfx('click');}},touch?3:GAP/2+3);
      const col = m ? G.U.TYPE_COLOR[m.type] : '#4a5468';

      // fondo
      roundRect(ctx, x, y, S, S, 12);
      ctx.fillStyle = on ? 'rgba(20,30,50,.95)' : 'rgba(10,16,28,.8)';
      ctx.fill();
      ctx.lineWidth = on ? 2.5 : fused || (m && m.evolved) ? 2 : 1.2;
      // Vínculo: borde rosa. Evolucionado: dorado.
      ctx.strokeStyle = fused ? BOND : m && m.evolved ? '#ffd23f' : on ? col : 'rgba(140,170,210,.22)';
      ctx.stroke();

      if(hasZ && G.ZMoves.busy(pl)){
        const compatible=G.ZMoves.eligible(pl,i).length>0;
        if(compatible){ctx.strokeStyle='#fff3a1';ctx.lineWidth=3+Math.sin(performance.now()/85);ctx.stroke();
          if(!on){ctx.font=F(800,12);ctx.fillStyle='#fff3a1';ctx.textAlign='center';ctx.fillText('Z',x+S/2,y-8);}
        }else{ctx.fillStyle='rgba(0,0,0,.65)';ctx.fill();}
      }

      if (!m) {if(touch){ctx.font=F(800,12);ctx.fillStyle='#8190a8';ctx.textAlign='center';ctx.fillText(String(i+1),x+S/2,y+S/2+4);}continue;}

      if (fused) {
        // Vínculo: los movimientos en una cuadrícula de 2×2, cada uno con su recarga.
        const C = touch?18:22, P = (S - C * 2) / 3;
        g.forEach((gm, k) => {
          const cx = x + P + (k % 2) * (C + P), cy = y + P + Math.floor(k / 2) * (C + P);
          G.Icons.draw(ctx, 'move:' + gm.id, cx, cy, C);
          const f = cdOf(gm);
          if (f > 0) { ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(cx, cy, C, C * f); }
          if (gm.evolved) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 1; ctx.strokeRect(cx + 0.5, cy + 0.5, C - 1, C - 1); }
          // Destello al lanzarse.
          const fl = 1 - (performance.now() - (gm.castAt || 0)) / 180;
          if (fl > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (fl * 0.55).toFixed(2) + ')'; ctx.fillRect(cx, cy, C, C); }
          const pp=ppOf(gm);
          if(pp){
            bar(ctx,cx,cy+C-3,C,3,pp.current/pp.max,pp.current<1?'#ff8a7b':pp.current>pp.max?'#ffd23f':'#77e1f4');
            ctx.font=F(800,7);ctx.textAlign='center';ctx.fillStyle='#fff';ctx.strokeStyle='#081625';ctx.lineWidth=2;
            const text=Math.floor(pp.current+1e-8)+'/'+pp.max;
            ctx.strokeText(text,cx+C/2,cy+C-4);ctx.fillText(text,cx+C/2,cy+C-4);
          }
        });
      } else {
        // recarga: se vacía de abajo a arriba
        const cdFrac = cdOf(m);
        if (cdFrac > 0) {
          ctx.save();
          roundRect(ctx, x, y, S, S, 12); ctx.clip();
          ctx.fillStyle = 'rgba(0,0,0,.6)';
          ctx.fillRect(x, y, S, S * cdFrac);
          ctx.restore();
        }

        // emblema del tipo + insignia de la familia
        const mvIcon = Math.round(S * 0.58);
        G.Icons.draw(ctx, 'move:' + m.id, x + (S - mvIcon) / 2, y + (S - mvIcon) / 2 - 2, mvIcon);

        // nivel del movimiento (puntitos)
        const dots = m.def.maxLvl;
        const dw = compact ? 3 : 4, dgap = compact ? 1.5 : 2;
        const tw = dots * dw + (dots - 1) * dgap;
        for (let d = 0; d < dots; d++) {
          ctx.fillStyle = d < m.lvl ? col : 'rgba(255,255,255,.18)';
          ctx.fillRect(x + (S - tw) / 2 + d * (dw + dgap), y + S - (compact ? 8 : 9), dw, compact ? 2.5 : 3);
        }
        const pp=ppOf(m);
        if(pp){
          bar(ctx,x+4,y+S-4,S-8,compact?2.5:3,pp.current/pp.max,pp.current<1?'#ff8a7b':pp.current>pp.max?'#ffd23f':'#77e1f4');
          ctx.font=F(800,compact?8:9);ctx.fillStyle=pp.current<1?'#ffad9d':'#b7f4ff';ctx.textAlign='center';
          ctx.fillText((compact?'':'PP ')+Math.floor(pp.current+1e-8)+'/'+pp.max,x+S/2,y+S+(compact?9:11));
        }
      }

      if(G.MoveControl&&G.MoveControl.mode()!=='auto'&&!g.some(gm=>G.MoveControl.releasing(pl,gm))){ctx.fillStyle='rgba(0,0,0,.4)';ctx.fillRect(x+3,y+3,S-6,S-6);ctx.font=F(800,10);ctx.fillStyle='#fff';ctx.textAlign='right';ctx.fillText('Ⅱ',x+S-5,y+12);}
      // tecla
      ctx.font = F(800, 9);
      ctx.fillStyle = fused ? BOND : on ? col : 'rgba(180,200,230,.6)';
      ctx.textAlign = 'left';
      ctx.fillText(String(i + 1), x + 3, y + 10);

      ctx.font=F(800,9);ctx.textAlign='right';ctx.fillStyle=on?'#ffe4a0':'#9bb2cf';ctx.fillText(touch?(G.I18n.lang==='zh'?(on?'主':'副'):(on?'P':'S')):G.T(on?'Principal':'Secundario'),x+S-4,y+11);

      // nombre encima del activo (con un vínculo: "Ascuas +2")
      if (on&&!touch) {
        ctx.font = F(700, 10);
        ctx.textAlign = 'center';
        ctx.fillStyle = fused ? BOND : col;
        ctx.fillText((hasZ && G.ZMoves.busy(pl) ? 'Z · ' : '') + (fused ? m.name + ' +' + (g.length - 1) : m.name) + ' · ' + G.Moves.classLabel(m), x + S / 2, y - 7);
      }
    }

    // ---------- vínculo guardado (aún no hay dos movimientos sueltos) ----------
    if (pl.bonds > 0) {
      const bx = mobile?mobile.moves[0].x: (w+totalW)/2+12, by=mobile?mobile.moves[0].y-38:sy+S/2-12;
      G.Icons.draw(ctx, 'bond', bx, by, 24);
      if (pl.bonds > 1) {
        ctx.font = F(800, 10);
        ctx.textAlign = 'left';
        ctx.fillStyle = BOND;
        ctx.fillText('×' + pl.bonds, bx + 25, by + 20);
      }
    }

    // ---------- botón de modo automático ----------
    if (G.AutoMode) {
      const autoOn = G.AutoMode.isOn();
      const autoLbl = G.I18n.lang === 'zh'
        ? ('自动: ' + (autoOn ? '开' : '关') + (touch ? '' : ' · H'))
        : ('AUTO: ' + (autoOn ? 'ON' : 'OFF') + (touch ? '' : ' · H'));
      ctx.font = F(800, compact ? 9 : 11);
      const aw = Math.ceil(ctx.measureText(autoLbl).width + (compact ? 14 : 18));
      const ah = compact ? 22 : 26;
      const ax = touch ? hpBarX + hpBarW + 8 : px;
      const ay = touch ? py + (compact ? 10 : 12) : h - ah - (compact ? 14 : 18);
      roundRect(ctx, ax, ay, aw, ah, 8);
      ctx.fillStyle = autoOn ? 'rgba(22,74,48,.9)' : 'rgba(12,18,34,.78)';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = autoOn ? '#6df2a6' : 'rgba(140,170,210,.45)';
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = autoOn ? '#c8ffe0' : '#c6d6ee';
      ctx.fillText(autoLbl, ax + aw / 2, ay + (compact ? 14 : 17));
      G.Touch.addButton(ax, ay, aw, ah, () => G.AutoMode.toggle(), 6);
    }

    // ---------- botón de pausa (táctil) ----------
    if (touch) {
      const sa = G.Touch.safeArea();
      const bs = compact ? 32 : 40;
      const bx = w - bs - (compact ? 8 : 12) - Math.min(44, sa.right), by = (compact ? 8 : 12) + Math.min(20, sa.top);
      roundRect(ctx, bx, by, bs, bs, compact ? 8 : 10);
      ctx.fillStyle = 'rgba(10,16,28,.7)'; ctx.fill();
      ctx.lineWidth = 1.8; ctx.strokeStyle = 'rgba(244,248,255,.8)'; ctx.stroke();
      ctx.fillStyle = '#f4f8ff';
      const pw = compact ? 4 : 5, ph = compact ? 14 : 18, py0 = by + (bs - ph) / 2;
      ctx.fillRect(bx + Math.round(bs * 0.31), py0, pw, ph); ctx.fillRect(bx + Math.round(bs * 0.56), py0, pw, ph);
      G.Touch.addButton(bx, by, bs, bs, () => G.Game.togglePause(), 8);
    }

    // pista de controles
    if (st.time < 14) {
      ctx.font = F(600, 10);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(180,200,230,.55)';
      ctx.fillText(touch ? G.T(G.Settings.get('manualAim')?'Izquierda: moverse · derecha: apuntar':'Arrastra para moverte · habilidades a la derecha')
                         : 'WASD moverse  ·  1-4 / Q / Tab o clic en un ataque para cambiarlo  ·  E mochila  ·  Esc pausa', w/2,touch?Math.max(140,h*.55):sy-48);
    }

    ctx.restore();
  }

  // ---------------- cooperativo ----------------

  /**
   * - Vida de cada compañero debajo de la tuya.
   * - Flecha en el borde de la pantalla hacia los que no se ven, con su nombre
   *   y a cuántos metros están (roja y parpadeando si está caído).
   * - Si has caído tú: aviso y barra de "te están levantando".
   */
  function drawCoop(ctx, w, h, pl, px, top) {
    const cam = G.Camera;
    const t = performance.now() / 1000;
    let y = top;
    ctx.textAlign = 'left';
    for (const m of G.Coop.mates) {
      if (!m.connected) continue;
      const o = m.pl;
      ctx.font = F(800, 10);
      ctx.fillStyle = m.color;
      ctx.fillText(m.name, px, y + 9);
      const lx = px + 78;
      bar(ctx, lx, y + 1, 110, 8, o.dead ? 0 : o.hp / o.maxHp, o.dead ? '#ff5f6d' : '#5fe08a');
      if (o.dead) {
        ctx.font = F(800, 9);
        ctx.fillStyle = Math.sin(t * 8) > 0 ? '#ff8a96' : '#ffd0d5';
        ctx.fillText('CAÍDO', lx + 116, y + 9);
      } else if (G.Net.transport === 'p2p') {
        const viaHost=!G.Coop.isHost&&m.uid!==G.Net.hostUid,link=G.Coop.isHost?m.uid:G.Net.hostUid;
        const rtt = G.Net.metrics(link)?.rttMs;
        ctx.font = F(600, 9); ctx.fillStyle = '#a8c9df';
        ctx.fillText(G.Net.mode(link) === 'direct' ? viaHost?G.T('Vía anfitrión'):'P2P' + (rtt == null ? '' : ' ' + rtt + 'ms') : G.T('Conectando…'), lx + 116, y + 9);
      }
      y += 15;
    }

    // Flechas hacia los compañeros fuera de la vista.
    for (const m of G.Coop.mates) {
      if (!m.connected) continue;
      const o = m.pl;
      const sx = (o.x - cam.left()) * cam.scale, sy = (o.y - o.bodyH * 0.5 - cam.top()) * cam.scale;
      if (sx > 0 && sx < w && sy > 0 && sy < h) continue;
      const M = 42;
      const ex = G.U.clamp(sx, M, w - M), ey = G.U.clamp(sy, M + 70, h - M - 80);
      const a = Math.atan2(sy - ey, sx - ex);
      const metres = Math.round(G.U.dist(pl.x, pl.y, o.x, o.y) / 32);
      const col = o.dead ? (Math.sin(t * 8) > 0 ? '#ff5f6d' : '#ffd0d5') : m.color;
      ctx.save();
      ctx.translate(ex, ey);
      // Flecha
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, 6.2832); ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 28, Math.sin(a) * 28);
      ctx.lineTo(Math.cos(a + 2.4) * 14, Math.sin(a + 2.4) * 14);
      ctx.lineTo(Math.cos(a - 2.4) * 14, Math.sin(a - 2.4) * 14);
      ctx.closePath(); ctx.fill();
      // Inicial del compañero dentro del círculo
      ctx.font = F(800, 14);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.fillText(m.name.charAt(0).toUpperCase(), 0, 5);
      // Nombre y distancia: al lado contrario de la flecha, para que no se salga
      const lx = -Math.cos(a) * 30, ly = -Math.sin(a) * 26 + 4;
      ctx.font = F(800, 12);
      const label = (o.dead ? '¡' + m.name + ' necesita ayuda! ' : m.name + ' ') + '· ' + metres + ' m';
      ctx.textAlign = Math.cos(a) > 0.3 ? 'right' : Math.cos(a) < -0.3 ? 'left' : 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)';
      ctx.strokeText(label, lx, ly);
      ctx.fillStyle = col;
      ctx.fillText(label, lx, ly);
      ctx.restore();
    }

    // Tú, caído.
    if (pl.dead) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = F(800, 20);
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.75)';
      const msg = G.Coop.players().every(p => p.dead) ? 'Habéis caído todos…' : 'Has caído: un compañero puede levantarte';
      ctx.strokeText(msg, w / 2, h * 0.62);
      ctx.fillStyle = '#ffb0b8';
      ctx.fillText(msg, w / 2, h * 0.62);
      const f = (pl.reviveT || 0) / G.Player.REVIVE_TIME;
      if (f > 0) bar(ctx, w / 2 - 110, h * 0.62 + 12, 220, 10, f, '#5fe08a');
      ctx.restore();
    }
  }

  return { draw, roundRect, bar };
})();
