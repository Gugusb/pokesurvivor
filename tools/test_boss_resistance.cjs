const test = require('node:test');
const assert = require('node:assert/strict');
const { context } = require('./battle_fixture.cjs');

test('boss control windows are independent, expire at 2x duration and never refresh on rejection', () => {
  const s = context(), {G} = s, e = s.enemy(), E = G.Enemy;
  e.boss = true;
  assert.ok(E.control(e,'stun',2));
  E.tickResistance(e,1);
  assert.equal(E.control(e,'stun',10),false);
  assert.equal(e.classStunT,2);
  assert.ok(E.control(e,'freeze',1));
  assert.ok(E.control(e,'paralyze',1));
  assert.ok(e.applySlow(.2,2));
  assert.equal(e.applySlow(.8,3),false);
  assert.equal(e.slow,.2);
  E.tickResistance(e,2);
  assert.ok(E.control(e,'freeze',1));
  assert.equal(E.control(e,'stun',2),false);
  E.tickResistance(e,1);
  assert.ok(E.control(e,'stun',2));
  assert.equal(E.acceptControl(s.enemy(),'root',1),true);
  const other=s.enemy();
  E.control(other,'stun',1);
  E.control(other,'stun',4);
  assert.equal(other.classStunT,4);
  assert.ok(!other.controlResistance);
});

test('only fractional damage on bosses scales after caps, including real poison ticks', () => {
  const s=context(),{G}=s,p=s.player(25),e=s.enemy();
  e.maxHp=e.hp=10000;
  const hit=attack=>e.hurt(200,'#fff',0,0,0,null,p,attack);
  assert.equal(hit({typeBondFraction:true}),200);
  e.boss=true;
  assert.equal(hit({typeBondFraction:true}),30);
  assert.equal(hit({typeBondFraction:true,statusCap:100}),15);
  assert.equal(hit({typeBondDirect:true}),200);
  assert.equal(hit({typeBondDot:true}),200);
  e.applyPoison(1,p);
  G.Enemy.control(e,'stun',2);
  const initial=e.hp;
  e.update(.1,p);
  assert.equal(initial-e.hp,18);
  assert.equal(e.controlResistance.get('stun'),3.9);
});
