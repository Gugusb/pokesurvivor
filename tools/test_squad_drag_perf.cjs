/* Verifies ReorderGrid drag coalescing/cached hit-testing and G.UI.tick dirty-frame skipping. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function makeClassList(initial = []) {
  const set = new Set(initial);
  return {
    add: (...names) => names.forEach(n => set.add(n)),
    remove: (...names) => names.forEach(n => set.delete(n)),
    contains: name => set.has(name),
    toggle: (name, force) => (force === undefined ? (set.has(name) ? (set.delete(name), false) : (set.add(name), true)) : (force ? (set.add(name), true) : (set.delete(name), false))),
  };
}

function createFakeEl(opts = {}) {
  const listeners = new Map();
  const children = [];
  const el = {
    dataset: Object.assign({}, opts.dataset || {}),
    className: opts.className || '',
    classList: makeClassList((opts.className || '').split(/\s+/).filter(Boolean)),
    style: {},
    children,
    scrollTop: opts.scrollTop || 0,
    scrollLeft: opts.scrollLeft || 0,
    parentElement: null,
    isConnected: opts.isConnected !== false,
    offsetParent: opts.offsetParent !== undefined ? opts.offsetParent : {},
    width: opts.width || 94,
    height: opts.height || 94,
    _rect: opts.rect || { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 },
    _selectors: opts.selectors || [],
    _rectReads: 0,
    _offsetReads: 0,
    append(...nodes) {
      for (const n of nodes) { n.parentElement = el; children.push(n); }
    },
    remove() {
      if (el.parentElement) {
        const i = el.parentElement.children.indexOf(el);
        if (i >= 0) el.parentElement.children.splice(i, 1);
      }
      el.parentElement = null;
    },
    contains(other) {
      let cur = other;
      while (cur) { if (cur === el) return true; cur = cur.parentElement; }
      return false;
    },
    closest(selector) {
      const parts = selector.split(',').map(s => s.trim());
      let cur = el;
      while (cur) {
        for (const p of parts) {
          if (p === '[data-drag-key]' && cur.dataset.dragKey !== undefined) return cur;
          if (p === '[data-squad-drop]' && cur.dataset.squadDrop !== undefined) return cur;
          if (p.startsWith('.') && cur.classList.contains(p.slice(1))) return cur;
        }
        cur = cur.parentElement;
      }
      return null;
    },
    getBoundingClientRect() {
      el._rectReads++;
      return { ...el._rect };
    },
    querySelectorAll(sel) {
      if (sel === 'canvas') return [];
      const out = [];
      const visit = node => {
        for (const c of node.children) {
          if (sel === '[data-squad-drop]' && c.dataset.squadDrop !== undefined) out.push(c);
          if (sel.includes('.squad-battle-scroll') && (c.classList.contains('squad-battle-scroll') || c.classList.contains('squad-warehouse-strip'))) out.push(c);
          visit(c);
        }
      };
      visit(el);
      return out;
    },
    cloneNode() {
      const clone = createFakeEl({ dataset: el.dataset, className: el.className, rect: el._rect });
      clone.dataset._isClone = '1';
      return clone;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = listeners.get(type);
      if (arr) { const i = arr.indexOf(fn); if (i >= 0) arr.splice(i, 1); }
    },
    dispatch(type, evt) {
      for (const fn of [...(listeners.get(type) || [])]) fn(evt);
    },
  };
  Object.defineProperty(el, 'offsetWidth', { get() { el._offsetReads++; return el._rect.width || 100; } });
  Object.defineProperty(el, 'offsetHeight', { get() { el._offsetReads++; return el._rect.height || 100; } });
  return el;
}

// 1. Test G.ReorderGrid performance behaviors and correctness.
{
  let nextRafId = 1;
  const rafQueue = new Map();
  let nowMs = 100;
  let elementFromPointCalls = 0;

  const body = createFakeEl({ className: 'body' });
  const win = createFakeEl({ className: 'window' });
  win.window = win;
  win.performance = { now: () => nowMs };
  win.requestAnimationFrame = fn => { const id = nextRafId++; rafQueue.set(id, fn); return id; };
  win.cancelAnimationFrame = id => rafQueue.delete(id);
  win.document = {
    body,
    elementFromPoint() { elementFromPointCalls++; return null; },
  };
  win.G = {};

  const code = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui', 'reorder-grid.js'), 'utf8');
  vm.runInNewContext(code, win);

  const root = createFakeEl({ className: 'squad-box' });
  const scrollPane = createFakeEl({
    className: 'squad-battle-scroll',
    rect: { left: 0, top: 0, right: 500, bottom: 300, width: 500, height: 300 },
  });
  const slot1 = createFakeEl({
    className: 'squad-field-slot',
    dataset: { squadDrop: 'slot:1' },
    rect: { left: 20, top: 20, right: 120, bottom: 120, width: 100, height: 100 },
  });
  const unitA = createFakeEl({
    className: 'squad-unit',
    dataset: { dragKey: 'u1', squadDrop: 'unit:u1' },
    rect: { left: 25, top: 25, right: 115, bottom: 115, width: 90, height: 90 },
  });
  const slot2 = createFakeEl({
    className: 'squad-field-slot',
    dataset: { squadDrop: 'slot:2' },
    rect: { left: 160, top: 20, right: 260, bottom: 120, width: 100, height: 100 },
  });
  const lockedSlot = createFakeEl({
    className: 'squad-field-slot locked',
    dataset: { squadDrop: 'locked' },
    rect: { left: 300, top: 20, right: 400, bottom: 120, width: 100, height: 100 },
  });
  slot1.append(unitA);
  scrollPane.append(slot1, slot2, lockedSlot);
  root.append(scrollPane);

  const drops = [];
  const binding = win.G.ReorderGrid.bind(root, { onDrop: (k, d) => drops.push([k, d]) });

  // Pointer down on unitA, small move (< 7px) does not start drag.
  root.dispatch('pointerdown', { button: 0, pointerId: 1, pointerType: 'mouse', target: unitA, clientX: 50, clientY: 50 });
  win.dispatch('pointermove', { pointerId: 1, clientX: 52, clientY: 52, preventDefault() {} });
  assert.equal(body.children.length, 0);
  assert.equal(body.classList.contains('squad-drag-active'), false);

  // Move >= 7px creates ghost using transform (never offsetWidth/offsetHeight or left/top).
  win.dispatch('pointermove', { pointerId: 1, clientX: 70, clientY: 50, preventDefault() {} });
  assert.equal(body.children.length, 1);
  const ghost = body.children[0];
  assert.equal(body.classList.contains('squad-drag-active'), true);
  assert.match(ghost.style.transform, /translate3d\(/);
  assert.equal(ghost.style.left, undefined);

  const readsAfterStart = slot1._rectReads + slot2._rectReads + unitA._rectReads + scrollPane._rectReads;

  // Burst 40 high-frequency pointermove events before the next animation frame.
  for (let i = 0; i < 40; i++) {
    win.dispatch('pointermove', { pointerId: 1, clientX: 170 + (i % 40), clientY: 60, preventDefault() {} });
  }
  // Only 1 rAF should be queued during the burst, zero extra rect reads, zero offset reads, zero elementFromPoint!
  assert.equal(rafQueue.size, 1);
  assert.equal(ghost._offsetReads, 0);
  assert.equal(elementFromPointCalls, 0);
  assert.equal(slot1._rectReads + slot2._rectReads + unitA._rectReads + scrollPane._rectReads, readsAfterStart);

  // Flush the animation frame: ghost transforms to latest cursor, slot2 gets highlighted, and idle rAF stops!
  const firstRaf = [...rafQueue.values()][0];
  rafQueue.clear();
  firstRaf();
  assert.equal(rafQueue.size, 0, 'idle pointer not near edge should not schedule continuous rAF');
  assert.equal(ghost.style.transform, 'translate3d(164px,15px,0) rotate(-4deg)');
  assert.equal(slot2.classList.contains('drop-target'), true);
  assert.equal(elementFromPointCalls, 0);

  // Moving over locked slot clears drop target.
  win.dispatch('pointermove', { pointerId: 1, clientX: 350, clientY: 60, preventDefault() {} });
  const secondRaf = [...rafQueue.values()][0];
  rafQueue.clear();
  secondRaf();
  assert.equal(slot2.classList.contains('drop-target'), false);
  assert.equal(lockedSlot.classList.contains('drop-target'), false);

  // Dropping on slot2 succeeds and cleans up body classes & ghost.
  win.dispatch('pointerup', { pointerId: 1, clientX: 200, clientY: 60, preventDefault() {} });
  assert.deepEqual(drops, [['u1', 'slot:2']]);
  assert.equal(body.children.length, 0);
  assert.equal(body.classList.contains('squad-drag-active'), false);
  assert.equal(elementFromPointCalls, 0);

  // Fallback test when element rects are 0x0 (e.g. headless DOM mocks without layout).
  let fallbackHits = 0;
  win.document.elementFromPoint = () => { fallbackHits++; return slot2; };
  const zeroUnit = createFakeEl({ className: 'squad-unit', dataset: { dragKey: 'u0' } });
  const zeroRoot = createFakeEl({});
  zeroRoot.append(zeroUnit, slot2);
  const oldRect = slot2._rect;
  slot2._rect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  const fallbackDrops = [];
  const binding2 = win.G.ReorderGrid.bind(zeroRoot, { onDrop: (k, d) => fallbackDrops.push([k, d]) });
  zeroRoot.dispatch('pointerdown', { button: 0, pointerId: 2, pointerType: 'mouse', target: zeroUnit, clientX: 10, clientY: 10 });
  win.dispatch('pointermove', { pointerId: 2, clientX: 30, clientY: 30, preventDefault() {} });
  win.dispatch('pointerup', { pointerId: 2, clientX: 30, clientY: 30, preventDefault() {} });
  assert.ok(fallbackHits >= 1);
  assert.deepEqual(fallbackDrops, [['u0', 'slot:2']]);
  slot2._rect = oldRect;

  binding.destroy();
  binding2.destroy();
}

// 2. Test G.UI.tick dirty-frame skip & active-drag pause.
{
  const body = createFakeEl({ className: 'body' });
  let frameNum = 0;
  let clearCalls = 0;
  let drawCalls = 0;
  let sheetReady = true;

  class MockAnimator {
    constructor(dex, scale, shiny) {
      this.dex = dex; this.scale = scale; this.shiny = shiny;
      this.cur = 'Idle'; this.frame = 0; this.dir = 0;
    }
    loop(name) { this.cur = name; }
    play(name) { this.cur = name; }
    update() { this.frame = frameNum; }
    draw() { drawCalls++; }
  }

  const sandbox = {
    window: null,
    document: {
      body,
      getElementById: () => null,
      createElement: tag => {
        if (tag === 'canvas') {
          return createFakeEl({ width: 94, height: 94 });
        }
        return createFakeEl();
      },
    },
    get G() { return sandbox._G; },
    set G(v) { sandbox._G = v; },
    addEventListener() {},
  };
  sandbox.window = sandbox;
  sandbox._G = {
    Sprites: {
      PX: 32,
      Animator: MockAnimator,
      sheet: () => ({ ready: sheetReady, img: {} }),
      animMeta: () => ({ w: 32, h: 32, n: 4, r: 8, ay: 20 }),
    },
    Icons: { twinkle() {} },
    U: { rand: (a, b) => (a + b) / 2, pick: arr => arr[0] },
  };
  // Load ui.js
  const uiCode = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui', 'ui.js'), 'utf8');
  vm.runInNewContext(uiCode, sandbox);

  const cv = {
    isConnected: true,
    offsetParent: {},
    width: 94,
    height: 94,
    getContext: () => ({
      setTransform() {},
      clearRect() { clearCalls++; },
      beginPath() {},
      ellipse() {},
      fill() {},
      drawImage() {},
    }),
  };
  sandbox._G.UI.sprite(cv, '0025', { scale: 2, shadow: true });

  // Tick 1 at frame 0: draws once.
  sandbox._G.UI.tick(0.016);
  assert.equal(clearCalls, 1);
  assert.equal(drawCalls, 1);

  // Ticks 2..10 at SAME frame 0: must skip canvas clear & draw completely!
  for (let i = 0; i < 9; i++) sandbox._G.UI.tick(0.016);
  assert.equal(clearCalls, 1, 'identical animation frame should not repaint');
  assert.equal(drawCalls, 1);

  // Frame advances to 1: repaints once.
  frameNum = 1;
  sandbox._G.UI.tick(0.016);
  assert.equal(clearCalls, 2);
  assert.equal(drawCalls, 2);

  // While squad drag is active, even frame advances pause background portrait repaints.
  body.classList.add('squad-drag-active');
  frameNum = 2;
  sandbox._G.UI.tick(0.016);
  assert.equal(clearCalls, 2, 'drag active pauses background portrait repaints');
  assert.equal(drawCalls, 2);

  // Once drag ends, resumes smoothly and catches up to frame 2.
  body.classList.remove('squad-drag-active');
  sandbox._G.UI.tick(0.016);
  assert.equal(clearCalls, 3);
  assert.equal(drawCalls, 3);

  // Shiny sprite continues redrawing sparkles smoothly when not dragging.
  const shinyCv = {
    isConnected: true,
    offsetParent: {},
    width: 94,
    height: 94,
    getContext: () => ({
      setTransform() {},
      clearRect() { clearCalls++; },
      beginPath() {},
      ellipse() {},
      fill() {},
      drawImage() {},
    }),
  };
  sandbox._G.UI.sprite(shinyCv, '0025', { scale: 2, shiny: true });
  sandbox._G.UI.tick(0.016);
  sandbox._G.UI.tick(0.016);
  assert.equal(clearCalls, 5);
  assert.equal(drawCalls, 5);
}

console.log('test_squad_drag_perf: all assertions passed');
