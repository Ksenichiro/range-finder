import { templateElevation } from '../core/template-elevation.mjs';
import { LABEL_Z_INDEX, labelScale } from './RangeOverlay.mjs';

function formatElevation(elevation, units) {
  const value = Number(elevation) || 0;
  return `${Number.isInteger(value) ? value : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')} ${units}`;
}

/** White center-height labels for measured templates and Regions. */
export class ZoneElevationLabels {
  constructor({ parent, PIXI = globalThis.PIXI, makeText }) {
    this.makeText = makeText;
    this.container = new PIXI.Container();
    this.container.eventMode = 'none';
    this.container.zIndex = LABEL_Z_INDEX;
    parent.addChild(this.container);
  }

  destroy() { this.container.destroy({ children: true }); }

  draw({ templates = [], regions = [], units = 'ft', zoom = 1 } = {}) {
    for (const child of this.container.removeChildren()) child.destroy({ children: true });
    for (const placeable of [...templates, ...regions]) {
      if (placeable?.isPreview || placeable?.visible === false || !placeable?.center) continue;
      const text = this.makeText(formatElevation(templateElevation(placeable), units), {
        // Keep this exactly in step with RangeOverlay's radius labels.
        fontSize: 13, fill: '#ffffff'
      });
      text.anchor?.set?.(0.5, 0.5);
      text.scale?.set?.(labelScale(zoom));
      text.position.set(placeable.center.x, placeable.center.y);
      this.container.addChild(text);
    }
  }
}
