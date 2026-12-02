import assert from 'node:assert/strict';
import test from 'node:test';
import { FlightAnimation, updateFlightTag } from '../scripts/canvas/FlightAnimation.mjs';

function setGlobal(t, name, value) {
  globalThis[name] = value;
  t.after(() => { delete globalThis[name]; });
}

test('flight uses the live mesh, keeps its shadow on the ground, and ends only its own playback', async t => {
  const sequences = [], endedMotions = [];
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
  setGlobal(t, 'Sequencer', { MotionManager: { endMotions: (...args) => endedMotions.push(args) } });

  class Container {
    children = [];
    addChild(child) {
      child.parent?.removeChild(child);
      child.parent = this;
      this.children.push(child);
    }
    removeChild(child) {
      this.children.splice(this.children.indexOf(child), 1);
      child.parent = null;
    }
    destroy() {
      this.parent?.removeChild(this);
      this.destroyed = true;
    }
  }
  const point = (x, y) => ({ x, y, copyFrom(other) { this.x = other.x; this.y = other.y; } });
  setGlobal(t, 'PIXI', {
    Sprite: class extends Container {
      anchor = point(0, 0);
      position = point(0, 0);
      scale = point(1, 1);
    },
    BlurFilter: class {
      constructor(strength) { this.strength = strength; }
      destroy() { this.destroyed = true; }
    }
  });
  setGlobal(t, 'foundry', { canvas: {
    primary: { PrimaryCanvasContainer: Container },
    groups: { PrimaryCanvasGroup: { SORT_LAYERS: { TOKENS: 700 } } }
  } });

  const scene = { levels: new Map([['floor', { elevation: { bottom: 0 } }]]) };
  const document = { uuid: 'Scene.test.Token.flyer', parent: scene, level: 'floor', movementAction: 'walk' };
  const mesh = {
    alpha: 0.7, elevation: 5, sortLayer: 700, position: point(100, 175), anchor: point(0.5, 0.5),
    scale: point(1, 1), texture: {}, width: 100, height: 80, visible: true, renderable: true
  };
  const token = { document, visible: true, mesh, center: point(100, 200) };
  const primary = new Container();
  primary.addChild(mesh);
  const canvas = { ready: true, scene, primary, tokens: { placeables: [token] } };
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
  const [motion] = first.sections;
  assert.equal(first.sections.length, 1);
  assert.equal(motion.target, token);
  assert.equal(motion.calls.get('moveBy')[0].y, -25);
  assert.equal(motion.calls.has('persist'), true);
  const layer = primary.children[1];
  const [shadow] = layer.children;
  assert.equal(layer.elevation, 0);
  assert.equal(shadow.position.y, token.center.y);
  assert.equal(shadow.texture, mesh.texture);
  assert.equal(shadow.tint, 0x000000);
  assert.equal(shadow.width, 90);
  assert.equal(shadow.height, 72);
  const [blur] = shadow.filters;
  assert.equal(blur.strength, 2);
  assert.deepEqual(first.playOptions, { local: true });

  // A token below the floor can still overlap its shadow. Foundry sorts elevation first.
  mesh.elevation = -5;
  mesh.position.copyFrom(token.center);
  flight.sync(token);
  assert.equal(shadow.parent.elevation, mesh.elevation);
  assert.ok(shadow.parent.sortLayer < mesh.sortLayer);
  assert.equal(shadow.position.y, mesh.position.y);
  assert.equal(mesh.alpha, 0.7);
  assert.equal(primary.children.length, 2);

  token.visible = false;
  flight.sync(token);
  assert.equal(shadow.visible, false);

  document.movementAction = 'walk';
  flight.sync(token);
  assert.deepEqual(endedMotions, [[document.uuid, { sequenceId: first.id, settle: 300 }, false]]);
  assert.equal(primary.children.length, 1);
  assert.equal(shadow.destroyed, true);
  assert.equal(blur.destroyed, true);

  document.movementAction = 'fly';
  flight.reset();
  flight.setup(canvas);
  const second = sequences[1];
  assert.equal(second.sections[0].calls.get('moveBy')[1].duration > 0, true);
  first.afterStart();
  assert.equal(endedMotions.at(-1)[1].sequenceId, first.id);
  assert.equal(primary.children.length, 2);
  flight.reset();
  assert.equal(primary.children.length, 1);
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
