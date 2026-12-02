import assert from 'node:assert/strict';
import test from 'node:test';
import { FlightAnimation, updateFlightTag } from '../scripts/canvas/FlightAnimation.mjs';

function setGlobal(t, name, value) {
  globalThis[name] = value;
  t.after(() => { delete globalThis[name]; });
}

test('flight uses the live mesh, keeps its shadow on the ground, and ends only its own playback', async t => {
  const sequences = [], endedMotions = [], endedEffects = [];
  t.mock.method(globalThis, 'fetch', () => assert.fail('no asset request without the optional pack'));
  setGlobal(t, 'game', { modules: new Map() });
  setGlobal(t, 'Sequence', class {
    constructor(moduleName) {
      this.id = String(sequences.push(this));
      this.moduleName = moduleName;
      this.sections = [];
    }
    section(kind, target) {
      const calls = new Map();
      const section = new Proxy({}, { get: (_, method) => (...args) => { calls.set(method, args); return section; } });
      this.sections.push({ kind, target, calls });
      return section;
    }
    motion(target) { return this.section('motion', target); }
    effect() { return this.section('effect'); }
    thenDo(callback) { this.afterStart = callback; }
    async play(options) { this.playOptions = options; }
  });
  setGlobal(t, 'Sequencer', {
    MotionManager: { endMotions: (...args) => endedMotions.push(args) },
    EffectManager: { endEffects: async (...args) => endedEffects.push(args) }
  });

  const scene = {};
  const document = { uuid: 'Scene.test.Token.flyer', parent: scene, movementAction: 'walk' };
  const token = { document, visible: true, mesh: { alpha: 0.7 } };
  const canvas = { ready: true, scene, tokens: { placeables: [token] } };
  const flight = new FlightAnimation({ onError: assert.fail });
  flight.setup(canvas);
  assert.equal(sequences.length, 0);

  document.movementAction = 'fly';
  flight.sync({ ...token, isPreview: true });
  assert.equal(sequences.length, 0);
  flight.sync(token, { takeoff: true });
  flight.sync(token);
  assert.equal(sequences.length, 1);
  const [first] = sequences;
  const [motion, shadow] = first.sections;
  assert.equal(motion.target, token);
  assert.equal(motion.calls.get('moveBy')[0].y, -25);
  assert.equal(motion.calls.has('persist'), true);
  assert.equal(token.mesh.alpha, 0.7);
  assert.equal(shadow.calls.get('attachTo')[1].ignoreMotion, true);
  assert.deepEqual(first.playOptions, { local: true });
  const name = shadow.calls.get('name')[0];
  const effect = { name, moduleName: first.moduleName, sequenceId: first.id, source: document.uuid };
  assert.equal(flight.canCreateEffect(effect), true);

  document.movementAction = 'walk';
  flight.sync(token);
  assert.equal(flight.canCreateEffect(effect), false);
  assert.deepEqual(endedMotions, [[document.uuid, { sequenceId: first.id, settle: 300 }, false]]);
  assert.deepEqual(endedEffects, [[{ name }, false]]);

  document.movementAction = 'fly';
  flight.reset();
  flight.setup(canvas);
  const second = sequences[1];
  assert.equal(second.sections[0].calls.get('moveBy')[1].duration > 0, true);
  first.afterStart();
  assert.equal(endedMotions.at(-1)[1].sequenceId, first.id);
  assert.equal(flight.canCreateEffect({ ...effect, name: second.sections[1].calls.get('name')[0], sequenceId: second.id }), true);
});

test('Tagger changes the Flying tag alongside the movement mode and retains other tags', t => {
  const document = { movementAction: 'walk', _inferMovementAction: () => 'walk' };
  let tags = ['NPC'];
  setGlobal(t, 'Tagger', { getTags: () => tags });
  setGlobal(t, 'foundry', { utils: { setProperty: (changes, _, value) => { changes.flags = { tagger: { tags: value } }; } } });
  const takeoff = { movementAction: 'fly' };
  updateFlightTag(document, takeoff);
  assert.deepEqual(takeoff.flags.tagger.tags, ['NPC', 'Flying']);

  tags = takeoff.flags.tagger.tags;
  document.movementAction = 'fly';
  const landing = { movementAction: null };
  updateFlightTag(document, landing);
  assert.deepEqual(landing.flags.tagger.tags, ['NPC']);
});
