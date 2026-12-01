import { affectedTemplateTargets } from '../core/template-targets.mjs';
import { LABEL_Z_INDEX } from './RangeOverlay.mjs';

const OUTLINE_ALPHA = 0.75;
const OUTLINE_WIDTH = 4.5;

const OUTLINE_FRAGMENT = `
  varying vec2 vTextureCoord;
  uniform sampler2D uSampler;
  uniform vec4 inputSize;
  uniform vec4 inputClamp;
  uniform vec3 outlineColor;
  uniform float outlineAlpha;
  uniform float radius;

  float sampleAlpha(vec2 uv) {
    return texture2D(uSampler, clamp(uv, inputClamp.xy, inputClamp.zw)).a;
  }

  void main() {
    vec2 spread = radius * inputSize.zw;
    float center = sampleAlpha(vTextureCoord);
    float expanded = center;
    for (int i = 0; i < 16; i++) {
      float angle = float(i) * 0.39269908;
      vec2 offset = spread * vec2(cos(angle), sin(angle));
      expanded = max(expanded, sampleAlpha(vTextureCoord + offset));
      expanded = max(expanded, sampleAlpha(vTextureCoord + offset * 0.5));
    }

    // Draw only the added coverage, with a soft edge at partially transparent pixels.
    float alpha = outlineAlpha * (smoothstep(0.06, 0.75, expanded) - smoothstep(0.06, 0.75, center));
    gl_FragColor = vec4(outlineColor * alpha, alpha);
  }
`;

function colorNumber(value, fallback = 0xffffff) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const numeric = Number(value?.valueOf?.());
  if (Number.isFinite(numeric)) return numeric;
  if (typeof value === 'string') {
    const parsed = Number.parseInt(value.replace(/^#/, ''), 16);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function templateColor(template) {
  const document = template?.document ?? template;
  return colorNumber(document?.fillColor ?? document?.color ?? template?.fillColor);
}

/** Draw a colored stroke around the alpha silhouette of each affected token's rendered mesh. */
export class TemplateTargetOutlines {
  constructor({ parent, PIXI = globalThis.PIXI }) {
    this.PIXI = PIXI;
    this.outlines = new Map();
    this.container = new PIXI.Container();
    this.container.eventMode = 'none';
    this.container.zIndex = LABEL_Z_INDEX - 1;
    parent.addChild(this.container);
  }

  destroy() {
    for (const outlines of this.outlines.values()) {
      for (const outline of outlines) this.#removeOutline(outline);
    }
    this.outlines.clear();
    this.container.destroy({ children: true });
  }

  #addOutline(token) {
    const outline = new this.PIXI.Container();
    const filter = new this.PIXI.Filter(undefined, OUTLINE_FRAGMENT, {
      outlineColor: new Float32Array(3),
      outlineAlpha: OUTLINE_ALPHA,
      radius: 0
    });
    outline.filters = [filter];
    // Render the live token into the filter's input, including Foundry's ring and texture transforms.
    // The filter outputs only the stroke, so the token's primary rendering stays independent.
    outline.getBounds = (skipUpdate, rect) => token.mesh && !token.mesh.destroyed
      ? token.mesh.getBounds(skipUpdate, rect)
      : this.PIXI.Rectangle.EMPTY;
    outline._render = renderer => {
      if (token.mesh && !token.mesh.destroyed) token.mesh.render(renderer);
    };
    this.container.addChild(outline);
    return outline;
  }

  #removeOutline(outline) {
    for (const filter of outline.filters) filter.destroy();
    outline.destroy();
  }

  draw({ templates = [], tokens = [], distancePixels, uiScale = 1, zoom = 1 } = {}) {
    const groups = new Map();
    for (const { token, template } of affectedTemplateTargets(templates, tokens, { scale: distancePixels })) {
      if (!token.mesh || token.mesh.destroyed || !token.mesh.visible || !token.mesh.renderable) continue;
      if (!groups.has(token)) groups.set(token, []);
      groups.get(token).push(template);
    }

    for (const [token, outlines] of this.outlines) {
      const count = groups.get(token)?.length ?? 0;
      while (outlines.length > count) this.#removeOutline(outlines.pop());
      if (!count) this.outlines.delete(token);
    }

    for (const [token, matches] of groups) {
      const outlines = this.outlines.get(token) ?? [];
      this.outlines.set(token, outlines);
      // Draw the wider silhouettes first so multiple template colors remain visible.
      matches.forEach((template, index) => {
        const outline = outlines[index] ??= this.#addOutline(token);
        const filter = outline.filters[0];
        const radius = (matches.length - index) * OUTLINE_WIDTH * uiScale * zoom;
        const color = templateColor(template);
        filter.uniforms.outlineColor[0] = ((color >> 16) & 0xff) / 255;
        filter.uniforms.outlineColor[1] = ((color >> 8) & 0xff) / 255;
        filter.uniforms.outlineColor[2] = (color & 0xff) / 255;
        filter.uniforms.radius = radius;
        filter.padding = Math.ceil(radius) + 1;
      });
    }
  }
}
