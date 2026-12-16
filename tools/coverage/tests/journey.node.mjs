import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, LANDMARKS, TOTAL_MILES, validateSave } from '../../../src/game.ts';

async function withJourney(name, original, run) {
  const app = { innerHTML: '', handlers: {}, addEventListener(type, handler) { this.handlers[type] = handler; } };
  const dialog = {
    innerHTML: '', open: false, handlers: {},
    addEventListener(type, handler) { this.handlers[type] = handler; },
    showModal() { this.open = true; },
    close() { this.open = false; },
  };
  const window = { handlers: {}, scrollTo() {}, addEventListener(type, handler) { this.handlers[type] = handler; } };
  const nodes = new Map([['#app', app], ['#game-dialog', dialog], ['#announcer', {}], ['#form-error', {}]]);
  const focused = { count: 0, focus(options) { assert.equal(options.preventScroll, true); this.count++; } };
  const document = {
    activeElement: null,
    querySelector(selector) {
      return /^button\[data-action=/.test(selector) ? focused : nodes.get(selector) ?? null;
    },
  };
  let saved = typeof original === 'string' ? original : JSON.stringify(original);
  let tick;
  const globals = {
    document, window, CSS: { escape: (action) => action },
    localStorage: { getItem: () => saved, setItem: (_key, value) => { saved = value; } },
    setInterval(handler) { assert.equal(tick, undefined); tick = handler; return 1; },
    clearInterval(id) { assert.equal(id, 1); tick = undefined; },
    FormData: class { constructor(form) { this.data = form.data; } get(key) { return this.data[key]; } },
  };
  const descriptors = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, value });
  const click = (dataset, { disabled = false, hit = null } = {}) => app.handlers.click({
    preventDefault() {},
    target: {
      closest(selector) {
        if (selector === 'button, a[data-view]') return dataset ? { dataset, hasAttribute: () => disabled } : null;
        if (selector === '#hunting-field') return hit !== null ? {} : null;
        if (selector === '#deer-target') return hit ? {} : null;
        return null;
      },
    },
  });
  try {
    await import('../../../src/main.ts?scenario=' + name);
    await run({ app, dialog, window, nodes, focused, document, click, save: () => JSON.parse(saved), tick: () => tick?.() });
  } finally {
    for (const [key, prior] of Object.entries(descriptors)) {
      if (prior) Object.defineProperty(globalThis, key, prior);
      else delete globalThis[key];
    }
  }
}

test('a late expedition with low supplies shows actionable warnings, restores focus and recovers its party', async () => {
  const state = createGame({ seed: 42 });
  Object.assign(state, { day: 183, food: 75, wagon: 20, money: 0, ammunition: 4, pace: 'grueling', rations: 'bare' });
  state.members.forEach((member) => { member.health = 20; });
  assert.deepEqual(validateSave(state), state);
  await withJourney('low-supplies', state, ({ app, dialog, document, focused, click, save }) => {
    assert.match(app.innerHTML, /Food is running low/);
    assert.match(app.innerHTML, /resource-warning/);
    assert.match(app.innerHTML, /Fast miles take a heavy toll/);
    assert.match(app.innerHTML, /An emergency measure/);
    assert.match(app.innerHTML, /data-action="hunt" disabled/);
    click({ action: 'hunt' }, { disabled: true });
    assert.equal(dialog.open, false);
    document.activeElement = { dataset: { action: 'repair' } };
    click({ action: 'repair' });
    assert.equal(focused.count, 1);
    assert.equal(save().wagon, 55);
    assert.equal(save().parts, state.parts - 1);
    click({ action: 'heal' });
    assert.equal(save().medicine, state.medicine - 1);
    assert.ok(save().members.every((member) => member.health === 45));
    assert.match(app.innerHTML, /Fair health/);
    click({ action: 'trade' });
    assert.match(dialog.innerHTML, /data-buy="food" disabled/);
    const before = save();
    click({ buy: 'food' }, { disabled: true });
    assert.deepEqual(save(), before);
  });
});

test('separate saved journeys explain the winter deadline, wagon damage, and poor health', async () => {
  const cases = [
    ['winter', { day: 200 }, /Winter is approaching.*20 days left/],
    ['wagon', { wagon: 23 }, /Your wagon is close to breaking/],
    ['health', { memberHealth: 23 }, /Your party needs care/],
  ];
  for (const [name, { memberHealth, ...fields }, message] of cases) {
    const state = Object.assign(createGame({ seed: 42 }), fields);
    if (memberHealth) state.members.forEach((member) => { member.health = memberHealth; });
    assert.deepEqual(validateSave(state), state);
    await withJourney(name, state, ({ app }) => assert.match(app.innerHTML, message));
  }
});

test('an expedition at its destination shows its victory and preserves the finished log', async () => {
  const state = createGame({ seed: 42, partyName: 'Cedar Expedition' });
  Object.assign(state, {
    day: 140, miles: TOTAL_MILES, status: 'won', location: 'Oregon City',
    crossedRivers: LANDMARKS.filter((point) => point.type === 'river').map((point) => point.name),
  });
  assert.deepEqual(validateSave(state), state);
  await withJourney('arrival', state, ({ app, dialog, click, save }) => {
    assert.match(app.innerHTML, /Oregon, at last/);
    assert.match(app.innerHTML, /100% of the way/);
    assert.match(app.innerHTML, /5 survivors/);
    click({ action: 'supplies' });
    assert.match(dialog.innerHTML, /data-action="trade" disabled/);
    click({ action: 'close' });
    click({ view: 'journal' });
    assert.match(app.innerHTML, /Cedar Expedition sets out/);
    assert.deepEqual(save(), state);
  });
});

test('leaving or dismissing the hunt charges exactly once without requiring a target hit', async () => {
  const state = createGame({ seed: 42 });
  await withJourney('hunt-cancellation', state, ({ app, dialog, window, click, save, tick }) => {
    window.handlers.pagehide();
    assert.deepEqual(save(), state);
    assert.doesNotThrow(() => dialog.handlers.cancel({ preventDefault() { assert.fail('No active hunt'); } }));
    click({ action: 'hunt' });
    tick();
    let canceled = false;
    dialog.handlers.cancel({ preventDefault() { canceled = true; } });
    assert.equal(canceled, true);
    assert.match(dialog.innerHTML, /0 successful shots/);
    assert.equal(save().day, state.day + 1);
    assert.equal(save().ammunition, state.ammunition - 5);
    const after = save();
    click({ action: 'return' });
    window.handlers.pagehide();
    assert.deepEqual(save(), after);
    click({ action: 'close' });
    click({ action: 'hunt' });
    window.handlers.pagehide();
    assert.equal(save().day, state.day + 2);
    assert.match(app.innerHTML, /Journey autosaved/);
  });
});

test('well-formed but invalid saved data recovers and the travel button remains usable', async () => {
  await withJourney('invalid-save', '{"version":1,"partyName":"Corrupt","members":[]}', ({ app, click, save }) => {
    assert.match(app.innerHTML, /previous save could not be read/);
    assert.equal(save().miles, 0);
    app.handlers.submit({ preventDefault() {}, target: { id: 'unrelated-form' } });
    assert.equal(save().day, 1);
    click({ action: 'travel' });
    assert.equal(save().day, 4);
    assert.ok(save().miles > 0);
    assert.match(app.innerHTML, /Westward bound/);
  });
});

test('a shallow river offers free options but disables an unaffordable ferry', async () => {
  const state = Object.assign(createGame({ seed: 42 }), {
    status: 'river',
    miles: 140,
    location: 'Kansas River',
    money: 0,
    river: { name: 'Kansas River', depth: 2.2, width: 240, ferryCost: 25 },
  });
  assert.deepEqual(validateSave(state), state);
  await withJourney('unaffordable-ferry', state, ({ dialog, click, save }) => {
    click({ action: 'cross' });
    assert.match(dialog.innerHTML, /Risk depends on water depth/);
    assert.match(dialog.innerHTML, /data-cross="ferry" disabled/);
    click({ cross: 'ferry' }, { disabled: true });
    assert.deepEqual(save(), state);
    click({ cross: 'caulk' });
    assert.equal(save().day, state.day + 2);
    assert.equal(save().money, 0);
    assert.deepEqual(save().crossedRivers, [state.river.name]);
  });
});

test('a lost expedition with no surviving travelers reports zero health and locks settings', async () => {
  const state = Object.assign(createGame({ seed: 42 }), { status: 'lost' });
  state.members.forEach((member) => { member.health = 0; member.alive = false; });
  assert.deepEqual(validateSave(state), state);
  await withJourney('no-survivors', state, ({ app }) => {
    assert.match(app.innerHTML, /0 survivors/);
    assert.match(app.innerHTML, /0 travelers · 0% health/);
    assert.match(app.innerHTML, /<select id="pace" disabled>/);
    assert.match(app.innerHTML, /<select id="rations" disabled>/);
  });
});

test('an unknown icon keeps its style and uses the compass fallback', async () => {
  const { icon } = await import('../../../src/icons.ts');
  assert.equal(icon('unknown-trail-symbol', 'trail-symbol'), icon('compass', 'trail-symbol'));
  assert.match(icon('compass', 'trail-symbol'), /class="icon trail-symbol".*aria-hidden="true"/);
});
