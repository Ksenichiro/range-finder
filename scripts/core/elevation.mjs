/** Elevation-aware token distance, independent from a system's own token-distance helper. */
import { DIAGONALS, diagonalDistance } from './cells.mjs';

export const ELEVATION_DIAGONALS = Object.freeze({
  CORE: 'core',
  EQUIDISTANT: 'equidistant',
  EXACT: 'exact',
  APPROXIMATE: 'approximate',
  RECTILINEAR: 'rectilinear',
  ALTERNATING_1: 'alternating1',
  ALTERNATING_2: 'alternating2',
  ILLEGAL: 'illegal'
});

const RULES = Object.freeze({
  [ELEVATION_DIAGONALS.EQUIDISTANT]: DIAGONALS.EQUIDISTANT,
  [ELEVATION_DIAGONALS.EXACT]: DIAGONALS.EXACT,
  [ELEVATION_DIAGONALS.APPROXIMATE]: DIAGONALS.APPROXIMATE,
  [ELEVATION_DIAGONALS.RECTILINEAR]: DIAGONALS.RECTILINEAR,
  [ELEVATION_DIAGONALS.ALTERNATING_1]: DIAGONALS.ALTERNATING_1,
  [ELEVATION_DIAGONALS.ALTERNATING_2]: DIAGONALS.ALTERNATING_2,
  [ELEVATION_DIAGONALS.ILLEGAL]: DIAGONALS.ILLEGAL
});
const VALID_RULES = new Set(Object.values(DIAGONALS));

/** A placeable token normally stores elevation on its document; accept token-like test data too. */
export function tokenElevation(token) {
  const elevation = Number(token?.document?.elevation ?? token?.elevation ?? 0);
  return Number.isFinite(elevation) ? elevation : 0;
}

export function elevationDifference(source, target) {
  return Math.abs(tokenElevation(source) - tokenElevation(target));
}

/** Use the scene's diagonal rule unless the module setting explicitly overrides it. */
export function elevationRule(setting = ELEVATION_DIAGONALS.CORE, coreRule = DIAGONALS.ALTERNATING_1) {
  const inherited = Number(coreRule);
  const fallback = VALID_RULES.has(inherited) ? inherited : DIAGONALS.ALTERNATING_1;
  return setting === ELEVATION_DIAGONALS.CORE ? fallback : (RULES[setting] ?? fallback);
}

/**
 * Combine a measured planar distance with a vertical token separation. The two are the legs of a
 * second diagonal, measured using the selected Foundry-compatible diagonal rule.
 */
export function elevationDistance(planarDistance, verticalDistance, unit = 5, rule = DIAGONALS.ALTERNATING_1) {
  const planar = Number(planarDistance);
  const vertical = Math.abs(Number(verticalDistance));
  const gridDistance = Number(unit);
  if (!Number.isFinite(planar) || !Number.isFinite(vertical) || !Number.isFinite(gridDistance) || gridDistance <= 0) return NaN;
  if (vertical === 0) return planar;
  return diagonalDistance({ i: 0, j: 0 }, { i: planar / gridDistance, j: vertical / gridDistance }, gridDistance, rule);
}
