import assert from 'node:assert/strict';
import test from 'node:test';
import { DIAGONALS } from '../scripts/core/cells.mjs';
import { ELEVATION_DIAGONALS, elevationDifference, elevationDistance, elevationRule, tokenElevation } from '../scripts/core/elevation.mjs';

test('token elevation reads document data and safely defaults to zero', () => {
  assert.equal(tokenElevation({ document: { elevation: 15 } }), 15);
  assert.equal(tokenElevation({ elevation: -10 }), -10);
  assert.equal(tokenElevation({ document: { elevation: 'not a number' } }), 0);
  assert.equal(tokenElevation(null), 0);
  assert.equal(elevationDifference({ document: { elevation: 20 } }, { document: { elevation: -5 } }), 25);
});

test('elevation distance leaves level tokens unchanged and applies the selected rule', () => {
  assert.equal(elevationDistance(15, 0, 5, DIAGONALS.EXACT), 15);
  assert.equal(elevationDistance(15, 20, 5, DIAGONALS.EQUIDISTANT), 20);
  assert.equal(elevationDistance(15, 20, 5, DIAGONALS.RECTILINEAR), 35);
  assert.equal(elevationDistance(15, 20, 5, DIAGONALS.EXACT), 5 * (4 + (Math.SQRT2 - 1) * 3));
  assert.equal(elevationDistance(10, 10, 5, DIAGONALS.APPROXIMATE), 15);
});

test('the elevation rule inherits the core scene rule unless overridden', () => {
  assert.equal(elevationRule(ELEVATION_DIAGONALS.CORE, DIAGONALS.EXACT), DIAGONALS.EXACT);
  assert.equal(elevationRule(ELEVATION_DIAGONALS.CORE, String(DIAGONALS.EXACT)), DIAGONALS.EXACT);
  assert.equal(elevationRule(ELEVATION_DIAGONALS.ALTERNATING_2, DIAGONALS.EXACT), DIAGONALS.ALTERNATING_2);
  assert.equal(elevationRule('unknown', DIAGONALS.RECTILINEAR), DIAGONALS.RECTILINEAR);
});
