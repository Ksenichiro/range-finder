import { templateElevation } from '../core/template-elevation.mjs';
import { LABEL_Z_INDEX } from './RangeOverlay.mjs';

function formatElevation(elevation, units) {
  const value = Number(elevation) || 0;
  return `${Number.isInteger(value) ? value : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')} ${units}`;
}

function finitePoint(point) {
  const x = Number(point?.x), y = Number(point?.y);
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

/** The origin/control point of a template's first shape. */
export function zoneElevationAnchor(placeable) {
  const document = placeable?.document ?? placeable;
  const documentOrigin = finitePoint(document);
  if (documentOrigin) return documentOrigin;
  const shapes = document?.shapes;
  const shape = shapes?.at?.(0) ?? shapes?.[0];
  return finitePoint(shape?.origin) ?? finitePoint(shape) ?? finitePoint(placeable?.center);
}

function nativeMeasurementLabel(placeable) {
  return placeable?._measurementLabels?.children?.find?.(label => label?.style) ?? placeable?.ruler ?? null;
}

/** Elevation labels styled exactly like Foundry's measurement values and placed at the shape origin. */
export class ZoneElevationLabels {
  constructor({ parent, PIXI = globalThis.PIXI, makeText }) {
    this.makeText = makeText;
    this.container = new PIXI.Container();
    this.container.eventMode = 'none';
    this.container.zIndex = LABEL_Z_INDEX;
    parent.addChild(this.container);
  }

  destroy() { this.container.destroy({ children: true }); }

  draw({ templates = [], regions = [], units = 'ft', uiScale = 1 } = {}) {
    for (const child of this.container.removeChildren()) child.destroy({ children: true });
    const seen = new Set();
    // Regions first: in Foundry v14 a measured template is backed by a Region, whose live label carries
    // the final size adjustment used for short radius/edge measurements.
    for (const placeable of [...regions, ...templates]) {
      if (placeable?.isPreview || placeable?.visible === false) continue;
      const id = placeable?.id ?? placeable?.document?.id;
      if (id && seen.has(id)) continue;
      if (id) seen.add(id);
      const anchor = zoneElevationAnchor(placeable);
      if (!anchor) continue;
      const nativeLabel = nativeMeasurementLabel(placeable);
      const text = this.makeText(formatElevation(templateElevation(placeable), units), nativeLabel?.style);
      text.anchor?.set?.(0.5, 0.5);
      const scaleX = Number(nativeLabel?.scale?.x);
      const scaleY = Number(nativeLabel?.scale?.y);
      text.scale?.set?.(Number.isFinite(scaleX) ? scaleX : uiScale, Number.isFinite(scaleY) ? scaleY : uiScale);
      text.position.set(anchor.x, anchor.y);
      this.container.addChild(text);
    }
  }
}
