import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, validateSave} from '../../../src/game.ts';

test('a saved loss remains reviewable, but cannot spend supplies or take another travel day', async t => {
  const state = createGame({seed:42, partyName:'Juniper Crossing'});
  state.oxen = 0;
  state.status = 'lost';
  state.members[0] = {...state.members[0], alive:false, health:0};
  assert.deepEqual(validateSave(state), state);
  let saved = JSON.stringify(state);
  const app = {innerHTML:'', handlers:{}, addEventListener(name, fn) {this.handlers[name] = fn;}};
  const dialog = {innerHTML:'', addEventListener() {}, showModal() {this.open = true;}, close() {this.open = false;}};
  const descriptors = {
    document: {activeElement:null, querySelector(id) {return {'#app':app,'#game-dialog':dialog,'#announcer':{}}[id] ?? null;}},
    window: {addEventListener() {}, scrollTo() {}},
    localStorage: {getItem() {return saved;}, setItem(_key, value) {saved = value;}},
  };
  for (const [name, value] of Object.entries(descriptors)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {value, configurable:true});
    t.after(() => {if (prior) Object.defineProperty(globalThis, name, prior); else delete globalThis[name];});
  }
  const click = (dataset, disabled = false) => app.handlers.click({
    preventDefault() {},
    target:{closest(selector) {
      return selector === 'button, a[data-view]' ? {dataset, hasAttribute: name => name === 'disabled' && disabled} : null;
    }},
  });
  await import('../../../src/main.ts');
  assert.match(app.innerHTML, /Your journey has ended/);
  assert.match(app.innerHTML, /4 survivors/);
  assert.match(app.innerHTML, /Remembered always/);
  assert.match(app.innerHTML, /data-action="travel" disabled/);
  assert.match(app.innerHTML, /data-action="trade" disabled/);
  click({action:'travel'}, true);
  click({action:'trade'}, true);
  assert.deepEqual(JSON.parse(saved), state);
  click({view:'journal'});
  assert.match(app.innerHTML, /COLLECTED MEMORIES/);
  click({action:'new'});
  assert.equal(dialog.open, true);
  assert.match(dialog.innerHTML, /new-expedition-form/);
});
