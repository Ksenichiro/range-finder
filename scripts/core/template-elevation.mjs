/** Elevation stored by Range Finder for the center point of a measured template. */
import { MODULE_ID } from '../settings.mjs';

export const TEMPLATE_ELEVATION_FLAG = 'elevation';

/** Read a template document or placeable's configured center elevation, defaulting safely to ground level. */
export function templateElevation(template) {
  const document = template?.document ?? template;
  const flagged = typeof document?.getFlag === 'function'
    ? document.getFlag(MODULE_ID, TEMPLATE_ELEVATION_FLAG)
    : document?.flags?.[MODULE_ID]?.[TEMPLATE_ELEVATION_FLAG];
  const elevation = Number(flagged ?? 0);
  return Number.isFinite(elevation) ? elevation : 0;
}
