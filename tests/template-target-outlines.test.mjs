import assert from 'node:assert/strict';
import test from 'node:test';
import { TemplateTargetOutlines } from '../scripts/canvas/TemplateTargetOutlines.mjs';
import { Container } from './fake-pixi.mjs';

test('affected tokens get a thicker template-colored filter of the live token mesh', () => {
  class Filter {
    constructor(_vertex, _fragment, uniforms) { this.uniforms = uniforms; }
    destroy() { this.destroyed = true; }
  }
  const PIXI = { Container, Filter };
  const outlines = new TemplateTargetOutlines({ parent: new Container(), PIXI });
  const template = {
    shape: { contains: () => true },
    document: { t: 'circle', x: 0, y: 0, distance: 10, fillColor: '#4fc3f7', getFlag: () => 0 }
  };
  const bounds = { x: 95, y: 192, width: 120, height: 110 };
  const renders = [];
  const mesh = { visible: true, renderable: true, getBounds: () => bounds, render: renderer => renders.push(renderer) };
  const token = { id: 'token', mesh, center: { x: 5, y: 0 }, document: { elevation: 0 } };
  const options = { templates: [template], tokens: [token], distancePixels: 1, zoom: 2 };
  outlines.draw(options);
  assert.equal(outlines.container.children.length, 1);
  const [outline] = outlines.container.children;
  const [filter] = outline.filters;
  assert.equal(outline.getBounds(true), bounds);
  const renderer = {};
  outline._render(renderer);
  assert.deepEqual(renders, [renderer]);
  bounds.y -= 30; // Flight moves the mesh while the token's measurement point stays put.
  assert.equal(outline.getBounds(true).y, 162);
  outline._render(renderer);
  assert.deepEqual(renders, [renderer, renderer]);
  assert.deepEqual(filter.uniforms.outlineColor, new Float32Array([0x4f / 255, 0xc3 / 255, 0xf7 / 255]));
  assert.equal(filter.uniforms.outlineAlpha, 0.75);
  assert.equal(filter.uniforms.radius, 9);
  assert.equal(filter.padding, 10);
  outlines.draw(options);
  assert.equal(outlines.container.children.length, 1);

  token.document.elevation = 30;
  outlines.draw(options);
  assert.equal(outline.destroyed, true);
  assert.equal(filter.destroyed, true);
});
