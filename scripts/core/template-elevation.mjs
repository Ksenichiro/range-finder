/** Elevation stored by Range Finder for a measured template's primary control point. */
import { MODULE_ID } from '../settings.mjs';

export const TEMPLATE_ELEVATION_FLAG = 'elevation';

/** Read a template document or placeable's configured elevation, defaulting safely to ground level. */
export function templateElevation(template) {
  const document = template?.document ?? template;
  const flagged = typeof document?.getFlag === 'function'
    ? document.getFlag(MODULE_ID, TEMPLATE_ELEVATION_FLAG)
    : document?.flags?.[MODULE_ID]?.[TEMPLATE_ELEVATION_FLAG];
  const native = typeof document?.elevation === 'object' ? document.elevation?.bottom : document?.elevation;
  const elevation = Number(flagged ?? native ?? 0);
  return Number.isFinite(elevation) ? elevation : 0;
}
