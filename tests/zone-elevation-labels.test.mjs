import assert from 'node:assert/strict';
import test from 'node:test';
import { ZoneElevationLabels, zoneElevationAnchor } from '../scripts/canvas/ZoneElevationLabels.mjs';
import { Container, fakePIXI } from './fake-pixi.mjs';

test('zone elevation labels use the native measurement factory, scale, and primary control point', () => {
  const { PIXI } = fakePIXI();
  const calls = [];
  const layer = new ZoneElevationLabels({
    parent: new Container(), PIXI,
    makeText: (...args) => {
      calls.push(args);
      const label = new Container();
      label.text = args[0];
      return label;
    }
  });
  const template = { id: 'template', center: { x: 150, y: 250 }, document: { x: 100, y: 200, getFlag: () => 15 } };
  const nativeStyle = { fontFamily: 'Signika', fontSize: 28 };
  const nativeLabel = new Container();
  nativeLabel.style = nativeStyle;
  nativeLabel.scale.x = 0.75;
  nativeLabel.scale.y = 0.75;
  const region = { id: 'region', center: { x: 350, y: 450 }, document: {
    getFlag: () => 0, shapes: [{ type: 'rectangle', x: 300, y: 400, origin: { x: 300, y: 400 } }]
  }, _measurementLabels: { children: [nativeLabel] } };
  layer.draw({ templates: [template], regions: [region], units: 'ft', uiScale: 1.25 });
  const labels = layer.container.children;
  assert.deepEqual(labels.map(label => label.text), ['0 ft', '15 ft']);
  assert.deepEqual(labels.map(label => [label.position.x, label.position.y]), [[300, 400], [100, 200]]);
  assert.equal(calls[0][1], nativeStyle, 'the live Foundry measurement style is reused');
  assert.equal(labels[0].scale.value, 0.75, 'the live Foundry measurement size adjustment is reused');
  assert.equal(labels[1].scale.value, 1.25, 'templates without a live label use Foundry UI scale');
});

test('zoneElevationAnchor maps circle center, cone start, and rectangle control corner to the document origin', () => {
  for (const t of ['circle', 'cone', 'rect', 'ray']) {
    assert.deepEqual(zoneElevationAnchor({ center: { x: 99, y: 99 }, document: { t, x: 10, y: 20 } }), { x: 10, y: 20 });
  }
});
