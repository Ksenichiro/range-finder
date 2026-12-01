import { tokenElevation } from './elevation.mjs';
import { templateElevation } from './template-elevation.mjs';

const EPSILON = 0.001;

function distancePixels(canvas = globalThis.canvas) {
  const direct = Number(canvas?.dimensions?.distancePixels);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const size = Number(canvas?.grid?.size ?? canvas?.dimensions?.size);
  const distance = Number(canvas?.grid?.distance ?? canvas?.dimensions?.distance);
  return Number.isFinite(size) && Number.isFinite(distance) && distance > 0 ? size / distance : 1;
}

function templateDocument(template) { return template?.document ?? template; }

function firstShape(document) {
  const shapes = document?.shapes;
  return shapes?.at?.(0) ?? shapes?.[0] ?? null;
}

/**
 * Collect the placeables that Foundry presents as measured areas.
 *
 * Foundry v14's measurement tools create Region documents with displayMeasurements enabled. Those Regions do not
 * necessarily carry the legacy core.MeasuredTemplate flag, so the flag can only be used as a compatibility signal.
 */
export function templateTargetPlaceables({ regions = [], templates = [] } = {}) {
  const placeables = [], seen = new Set();
  const add = (placeable, region = false) => {
    if (!placeable) return;
    const document = templateDocument(placeable);
    const legacyMeasuredTemplate = Boolean(document?.t)
      || Boolean(document?.flags?.core?.MeasuredTemplate)
      || Boolean(document?.getFlag?.('core', 'MeasuredTemplate'));
    const measuredRegion = region && Boolean(firstShape(document)) && document?.displayMeasurements === true;
    const id = placeable.id ?? document?.id;
    if ((!legacyMeasuredTemplate && !measuredRegion) || (id && seen.has(id))) return;
    if (id) seen.add(id);
    placeables.push(placeable);
  };
  for (const region of regions) add(region, true);
  for (const template of templates) add(template, false);
  return placeables;
}

function templateGeometry(template, scale) {
  const document = templateDocument(template);
  if (document?.t) return {
    document,
    type: String(document.t).toLowerCase(),
    originX: Number(document.x ?? 0),
    originY: Number(document.y ?? 0),
    distance: Number(document.distance),
    direction: Number(document.direction ?? 0),
    angle: Number(document.angle ?? 53.13),
    width: Number(document.width)
  };
  const shape = template?.animationState?.shapes?.[0] ?? firstShape(document);
  const type = { rectangle: 'rect', line: 'ray' }[shape?.type] ?? String(shape?.type ?? '').toLowerCase();
  const origin = shape?.origin ?? shape;
  const radius = Number(shape?.radius) / scale;
  const length = Number(shape?.length) / scale;
  const diagonal = Math.hypot(Number(shape?.width), Number(shape?.height)) / scale;
  return {
    document, shape, type,
    originX: Number(origin?.x ?? shape?.x ?? 0),
    originY: Number(origin?.y ?? shape?.y ?? 0),
    distance: type === 'circle' || type === 'cone' ? radius : type === 'ray' ? length : diagonal,
    direction: Number(shape?.rotation ?? 0),
    angle: Number(shape?.angle ?? 53.13),
    width: Number(shape?.width) / scale
  };
}

function tokenCenter(token) {
  const document = token?.document ?? token;
  const movement = document?.getMovementOrigin?.();
  const center = movement ?? token?.center ?? document?.getCenterPoint?.();
  const x = Number(center?.x);
  const y = Number(center?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (Number.isFinite(movement?.elevation)) return { x, y, elevation: movement.elevation };
  const depth = Number(document?.depth ?? token?.depth ?? 0);
  const gridDistance = Number(document?.parent?.grid?.distance ?? globalThis.canvas?.grid?.distance ?? 0);
  const halfDepth = Number.isFinite(depth) && Number.isFinite(gridDistance) ? depth * gridDistance / 2 : 0;
  return { x, y, elevation: tokenElevation(token) + halfDepth };
}

function horizontalContains(template, point) {
  const document = templateDocument(template);
  const polygonTree = template?.animationState?.polygonTree ?? document?.polygonTree;
  // Match Foundry's grid coverage tolerance and apply the template volume's elevation separately.
  if (typeof polygonTree?.testPoint === 'function') return Boolean(polygonTree.testPoint(point, 0.75));
  if (typeof template?.testPoint === 'function') return Boolean(template.testPoint(point));
  const x = point.x - Number(document?.x ?? 0);
  const y = point.y - Number(document?.y ?? 0);
  return Boolean(template?.shape?.contains?.(x, y));
}

function templateCoordinates(template, point, scale) {
  const geometry = templateGeometry(template, scale);
  return {
    ...geometry,
    x: (point.x - geometry.originX) / scale,
    y: (point.y - geometry.originY) / scale,
    z: point.elevation - templateElevation(template)
  };
}

function rectangularHeight(template, { document, shape }, scale) {
  const dimensions = document?.flags?.dnd5e?.dimensions;
  for (const value of [dimensions?.height, dimensions?.size]) {
    const height = Number(value);
    if (Number.isFinite(height) && height > 0) return height;
  }
  const ray = template?.ray;
  const raySides = [Math.abs(Number(ray?.dx)) / scale, Math.abs(Number(ray?.dy)) / scale]
    .filter(value => Number.isFinite(value) && value > EPSILON);
  if (raySides.length) return Math.min(...raySides);
  const shapeSides = [Math.abs(Number(shape?.width)) / scale, Math.abs(Number(shape?.height)) / scale]
    .filter(value => Number.isFinite(value) && value > EPSILON);
  if (shapeSides.length) return Math.min(...shapeSides);
  const width = Number(document?.width);
  if (Number.isFinite(width) && width > 0) return width;
  const diagonal = Number(document?.distance);
  return Number.isFinite(diagonal) && diagonal > 0 ? diagonal / Math.SQRT2 : 0;
}

/** Test the token's 3D center against a measured template volume. */
export function templateContainsToken(template, token, { scale = distancePixels(), epsilon = EPSILON } = {}) {
  const point = tokenCenter(token);
  if (!point || !Number.isFinite(scale) || scale <= 0 || !horizontalContains(template, point)) return false;
  const geometry = templateCoordinates(template, point, scale);
  const { shape, type, distance, direction, angle, width, x, y, z } = geometry;
  if (!Number.isFinite(distance) || distance < 0) return false;

  // A circular template is the horizontal cross-section of a sphere centered on its control point.
  if (type === 'circle') return Math.hypot(x, y, z) <= distance + epsilon;

  // Foundry stores a cone's plan direction; its elevation supplies the apex of the corresponding 3D cone.
  if (type === 'cone') {
    const rotation = direction * Math.PI / 180;
    const forward = x * Math.cos(rotation) + y * Math.sin(rotation);
    const sideways = -x * Math.sin(rotation) + y * Math.cos(rotation);
    const radial = Math.hypot(sideways, z);
    const reach = shape?.curvature === 'flat' ? forward : Math.hypot(forward, radial);
    const halfAngle = angle * Math.PI / 360;
    return reach <= distance + epsilon && Math.atan2(radial, forward) <= halfAngle + epsilon;
  }

  // A rectangle represents a cube whose configured elevation is its lowest horizontal plane.
  if (type === 'rect') {
    const height = rectangularHeight(template, geometry, scale);
    return height > 0 && z >= -epsilon && z <= height + epsilon;
  }

  // Rays/lines are width-thick prisms centered vertically on their origin elevation.
  if (type === 'ray') {
    return Number.isFinite(width) && width > 0 && Math.abs(z) <= width / 2 + epsilon;
  }

  return Math.abs(z) <= epsilon;
}

/** Produce every visible template/token pair whose token center is in the template's 3D volume. */
export function affectedTemplateTargets(templates = [], tokens = [], options = {}) {
  const affected = [];
  for (const template of templates) {
    if (template?.isPreview || template?.visible === false || template?.document?.hidden) continue;
    for (const token of tokens) {
      if (token?.visible === false || token?.renderable === false || !templateContainsToken(template, token, options)) continue;
      affected.push({ template, token });
    }
  }
  return affected;
}
