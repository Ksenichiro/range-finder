import assert from 'node:assert/strict';
import test from 'node:test';
import { templateElevation } from '../scripts/core/template-elevation.mjs';

test('templateElevation reads the Range Finder flag from documents and placeables', () => {
  assert.equal(templateElevation({ getFlag: (_scope, key) => key === 'elevation' ? 20 : null }), 20);
  assert.equal(templateElevation({ document: { flags: { 'range-finder': { elevation: '-15' } } } }), -15);
  assert.equal(templateElevation({ document: { elevation: 25 } }), 25);
  assert.equal(templateElevation({ document: { elevation: { bottom: -5, top: 10 } } }), -5);
  assert.equal(templateElevation({ flags: { 'range-finder': { elevation: 'not a number' } } }), 0);
  assert.equal(templateElevation(null), 0);
});
