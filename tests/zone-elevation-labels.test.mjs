import assert from 'node:assert/strict';
import test from 'node:test';
import { ZoneElevationLabels } from '../scripts/canvas/ZoneElevationLabels.mjs';
import { Container, fakePIXI } from './fake-pixi.mjs';

test('zone elevation labels are white and centered on templates and Regions', () => {
  const { PIXI } = fakePIXI();
  const labels = [];
  const layer = new ZoneElevationLabels({
    parent: new Container(), PIXI,
    makeText: (text, style) => {
      const label = new Container();
      label.text = text;
      label.style = style;
      return label;
    }
  });
  const template = { center: { x: 100, y: 200 }, document: { getFlag: () => 15 } };
  const region = { center: { x: 300, y: 400 }, document: { getFlag: () => 0 } };
  layer.draw({ templates: [template], regions: [region], units: 'ft', zoom: 2 });
  labels.push(...layer.container.children);
  assert.deepEqual(labels.map(label => label.text), ['15 ft', '0 ft']);
  assert.deepEqual(labels.map(label => [label.position.x, label.position.y]), [[100, 200], [300, 400]]);
  assert.ok(labels.every(label => label.style.fill === '#ffffff'));
  assert.ok(labels.every(label => label.style.fontSize === 13 && label.scale.value === 0.5));
});
