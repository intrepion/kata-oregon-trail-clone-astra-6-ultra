import test from 'node:test';
import assert from 'node:assert/strict';

test('a blocked save does not stop play; storage recovery and the journal export keep the current journey', async t => {
  const app = {innerHTML: '', handlers: {}, addEventListener(name, fn) { this.handlers[name] = fn; }};
  const dialog = {innerHTML: '', addEventListener() {}, showModal() {}, close() {}};
  const link = {click() { this.clicked = true; }};
  let readable = false;
  let value;
  let blob;
  let scheduled;
  let revoked;
  const objects = {
    document: {
      activeElement: null,
      querySelector(id) { return {'#app': app, '#game-dialog': dialog, '#announcer': {}}[id] ?? null; },
      createElement(tag) { assert.equal(tag, 'a'); return link; },
    },
    window: {addEventListener() {}, scrollTo() {}},
    localStorage: {
      getItem() { if (!readable) throw Error('Storage blocked'); return value; },
      setItem(_key, data) { if (!readable) throw Error('Storage blocked'); value = data; },
    },
    URL: class extends URL {
      static createObjectURL(data) { blob = data; return 'blob:journal-test'; }
      static revokeObjectURL(address) { revoked = address; }
    },
    setTimeout(fn, ms) { assert.equal(ms, 1000); scheduled = fn; },
  };
  for (const [name, value] of Object.entries(objects)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {value, configurable: true});
    t.after(() => {
      if (prior) Object.defineProperty(globalThis, name, prior);
      else delete globalThis[name];
    });
  }
  const click = dataset => app.handlers.click({
    preventDefault() {},
    target: {closest: selector => selector === 'button, a[data-view]' ? {dataset, hasAttribute: () => false} : null},
  });
  await import('../../../src/main.ts');
  assert.match(app.innerHTML, /Session only/);
  assert.match(app.innerHTML, /Saving is unavailable/);
  click({action:'rest'});
  assert.match(app.innerHTML, /DAY 03 ON THE TRAIL/);
  assert.equal(value, undefined);
  readable = true;
  click({action:'rest'});
  const saved = JSON.parse(value);
  assert.equal(saved.day, 5);
  assert.match(app.innerHTML, /Journey autosaved/);
  assert.doesNotMatch(app.innerHTML, /Saving is unavailable/);
  click({view:'journal'});
  click({action:'download'});
  assert.equal(link.href, 'blob:journal-test');
  assert.equal(link.download, 'westward-trail-journal.txt');
  assert.equal(link.clicked, true);
  const journal = await blob.text();
  assert.ok(journal.includes(saved.partyName));
  assert.match(journal, /0 miles in 5 days/);
  for (const entry of saved.log) assert.ok(journal.includes(entry.title));
  scheduled();
  assert.equal(revoked, link.href);
});
