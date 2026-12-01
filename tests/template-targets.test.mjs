import assert from 'node:assert/strict';
import test from 'node:test';
import { affectedTemplateTargets, templateContainsToken, templateTargetPlaceables } from '../scripts/core/template-targets.mjs';

const token = ({ x = 0, y = 0, elevation = 0, depth = 0 } = {}) => ({
  id: `${x}:${y}:${elevation}`,
  center: { x, y },
  document: { elevation, depth, parent: { grid: { distance: 5 } } }
});

const template = ({ t, elevation = 0, distance = 10, direction = 0, angle = 90, width = 10, contains = () => true } = {}) => ({
  shape: { contains },
  document: { t, x: 0, y: 0, distance, direction, angle, width, getFlag: () => elevation }
});

test('circle templates are spheres centered on the configured elevation', () => {
  const sphere = template({ t: 'circle', elevation: 10, distance: 10 });
  assert.equal(templateContainsToken(sphere, token({ x: 6, y: 0, elevation: 18 }), { scale: 1 }), true);
  assert.equal(templateContainsToken(sphere, token({ x: 6, y: 0, elevation: 19 }), { scale: 1 }), false);
});

test('cone templates use the template origin as a three-dimensional apex', () => {
  const cone = template({ t: 'cone', elevation: 5, distance: 10, direction: 0, angle: 90 });
  assert.equal(templateContainsToken(cone, token({ x: 8, elevation: 8 }), { scale: 1 }), true);
  assert.equal(templateContainsToken(cone, token({ x: 8, elevation: 14 }), { scale: 1 }), false);
  assert.equal(templateContainsToken(cone, token({ x: -1, elevation: 5 }), { scale: 1 }), false);
});

test('rectangle templates are cubes extending upward from their configured elevation', () => {
  const cube = template({ t: 'rect', elevation: 20, width: 10 });
  assert.equal(templateContainsToken(cube, token({ x: 5, y: 5, elevation: 20 }), { scale: 1 }), true);
  assert.equal(templateContainsToken(cube, token({ x: 5, y: 5, elevation: 30 }), { scale: 1 }), true);
  assert.equal(templateContainsToken(cube, token({ x: 5, y: 5, elevation: 19 }), { scale: 1 }), false);
  assert.equal(templateContainsToken(cube, token({ x: 5, y: 5, elevation: 31 }), { scale: 1 }), false);
});

test('token depth is tested at its 3D center and visible footprint membership remains required', () => {
  const sphere = template({ t: 'circle', distance: 2.6, contains: (x, y) => Math.hypot(x, y) <= 10 });
  assert.equal(templateContainsToken(sphere, token({ depth: 1 }), { scale: 1 }), true);
  sphere.shape.contains = () => false;
  assert.equal(templateContainsToken(sphere, token({ depth: 1 }), { scale: 1 }), false);
});

test('affectedTemplateTargets excludes hidden templates and invisible tokens', () => {
  const visible = template({ t: 'circle' });
  const hidden = template({ t: 'circle' });
  hidden.document.hidden = true;
  const target = token();
  const invisible = { ...token({ x: 1 }), visible: false };
  const culled = { ...token({ x: 2 }), renderable: false };
  assert.deepEqual(affectedTemplateTargets([visible, hidden], [target, invisible, culled], { scale: 1 }), [{ template: visible, token: target }]);
});

test('Foundry v14 measured-template Regions use their polygon tree and Region shape geometry', () => {
  const region = {
    testPoint: () => assert.fail('Region#testPoint mixes the footprint with native Region elevation'),
    document: {
      flags: { core: { MeasuredTemplate: true } },
      elevation: { bottom: 10, top: null },
      shapes: [{ type: 'circle', x: 100, y: 200, radius: 100, origin: { x: 100, y: 200 } }],
      polygonTree: { testPoint: point => point.x >= 100 && point.x <= 200 && point.y === 200 }
    }
  };
  assert.equal(templateContainsToken(region, token({ x: 180, y: 200, elevation: 16 }), { scale: 10 }), true);
  assert.equal(templateContainsToken(region, token({ x: 180, y: 200, elevation: 17 }), { scale: 10 }), false);
  assert.equal(templateContainsToken(region, token({ x: 90, y: 200, elevation: 10 }), { scale: 10 }), false);
});

test('a v14 rectangle uses its shorter side as height and tests a dragged token at its current position', () => {
  const rectangle = {
    document: {
      displayMeasurements: true,
      elevation: { bottom: 10, top: null },
      shapes: [{ type: 'rectangle', x: 0, y: 0, width: 100, height: 200 }],
      polygonTree: { testPoint: ({ x, y }) => x >= 0 && x <= 100 && y >= 0 && y <= 200 }
    }
  };
  const preview = { ...token({ x: 50, y: 50, elevation: 20 }), isPreview: true };
  assert.deepEqual(affectedTemplateTargets([rectangle], [preview], { scale: 10 }), [{ template: rectangle, token: preview }]);
  preview.document.elevation = 21;
  assert.deepEqual(affectedTemplateTargets([rectangle], [preview], { scale: 10 }), []);
  preview.document.elevation = 9;
  assert.deepEqual(affectedTemplateTargets([rectangle], [preview], { scale: 10 }), []);
  preview.document.elevation = 10;
  assert.equal(templateContainsToken(rectangle, preview, { scale: 10 }), true);
});

test('Foundry v14 measurement Regions do not require the legacy core.MeasuredTemplate flag', () => {
  const measuredRegion = {
    id: 'measured-region',
    document: {
      displayMeasurements: true,
      shapes: [{ type: 'circle', x: 4700, y: 2200, radius: 450 }],
      flags: {}
    }
  };
  const ordinaryRegion = {
    id: 'ordinary-region',
    document: { displayMeasurements: false, shapes: [{ type: 'circle', x: 0, y: 0, radius: 100 }] }
  };
  const legacyTemplate = { id: 'legacy-template', document: { t: 'cone' } };
  assert.deepEqual(
    templateTargetPlaceables({ regions: [measuredRegion, ordinaryRegion], templates: [legacyTemplate] }),
    [measuredRegion, legacyTemplate]
  );
});
