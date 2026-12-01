import assert from 'node:assert/strict';
import test from 'node:test';
import { adjustElevation, elevationStep, hoveredElevationTarget, hoveredZoneTarget, setZoneElevation, targetElevation } from '../scripts/ui/ElevationControls.mjs';

test('hoveredElevationTarget prefers a measured template and otherwise returns a token', () => {
  const token = { id: 'token' };
  const template = { id: 'template' };
  assert.deepEqual(hoveredElevationTarget({ templates: { hover: template }, tokens: { hover: token } }), { type: 'template', placeable: template });
  assert.deepEqual(hoveredElevationTarget({ templates: {}, tokens: { hover: token } }), { type: 'token', placeable: token });
  assert.equal(hoveredElevationTarget({ templates: {}, tokens: {} }), null);
});

test('hoveredElevationTarget supports Regions and the active layer selection fallback', () => {
  const region = { id: 'region' };
  const template = { id: 'template' };
  const regions = { controlled: [region] };
  const templates = { hover: template };
  assert.deepEqual(hoveredElevationTarget({ activeLayer: regions, regions, templates, tokens: {} }), { type: 'region', placeable: region });
  assert.deepEqual(hoveredZoneTarget({ regions: { hover: region }, templates: {}, tokens: {} }), { type: 'region', placeable: region });
});

test('elevationStep is always five feet regardless of the scene grid', () => {
  assert.equal(elevationStep({ grid: { distance: 10 } }), 5);
  assert.equal(elevationStep({ grid: { distance: 0 } }), 5);
});

test('adjustElevation updates token documents and template flags', async () => {
  let tokenUpdate;
  const token = { document: { elevation: 10, update: data => { tokenUpdate = data; } } };
  assert.equal(targetElevation({ type: 'token', placeable: token }), 10);
  await adjustElevation({ type: 'token', placeable: token }, -5);
  assert.deepEqual(tokenUpdate, { elevation: 5 });

  let templateFlag;
  const template = { document: { getFlag: () => 15, setFlag: (...args) => { templateFlag = args; } } };
  assert.equal(targetElevation({ type: 'template', placeable: template }), 15);
  await adjustElevation({ type: 'template', placeable: template }, 5);
  assert.deepEqual(templateFlag, ['range-finder', 'elevation', 20]);

  let regionFlag;
  const region = { document: { getFlag: () => 30, setFlag: (...args) => { regionFlag = args; } } };
  await adjustElevation({ type: 'region', placeable: region }, -10);
  assert.deepEqual(regionFlag, ['range-finder', 'elevation', 20]);
});

test('setZoneElevation saves an exact elevation without a dialog', async () => {
  let saved;
  const template = { getFlag: () => 5, setFlag: (...args) => { saved = args; } };
  await setZoneElevation(template, '25');
  assert.deepEqual(saved, ['range-finder', 'elevation', 25]);
});

test('setZoneElevation keeps Foundry template and Region elevation data in sync with the Range Finder flag', async () => {
  let templateUpdate, regionUpdate;
  await setZoneElevation({ document: { t: 'rect', elevation: 0, update: data => { templateUpdate = data; } } }, 15);
  await setZoneElevation({ document: { elevation: { bottom: 0, top: null }, update: data => { regionUpdate = data; } } }, -10);
  assert.deepEqual(templateUpdate, { elevation: 15, 'flags.range-finder.elevation': 15 });
  assert.deepEqual(regionUpdate, { 'elevation.bottom': -10, 'flags.range-finder.elevation': -10 });
});
