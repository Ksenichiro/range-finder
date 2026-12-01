import { tokenElevation } from '../core/elevation.mjs';
import { templateElevation, TEMPLATE_ELEVATION_FLAG } from '../core/template-elevation.mjs';
import { MODULE_ID } from '../settings.mjs';

function hoveredIn(layer) {
  return layer?.hover ?? layer?.placeables?.find(placeable => placeable?.hover) ?? null;
}

function activeLayerTarget(layer, type, activeLayer) {
  const hovered = hoveredIn(layer);
  if (hovered) return { type, placeable: hovered };
  const controlled = layer === activeLayer && layer?.controlled;
  if (controlled?.length === 1) return { type, placeable: controlled[0] };
  return null;
}

/** Return the elevated canvas object beneath the pointer, favoring zones over a token. */
export function hoveredElevationTarget(canvas = globalThis.canvas) {
  const activeLayer = canvas?.activeLayer;
  const targets = [[canvas?.templates, 'template'], [canvas?.regions, 'region'], [canvas?.tokens, 'token']];
  for (const [layer, type] of targets) {
    if (layer === activeLayer) {
      const target = activeLayerTarget(layer, type, activeLayer);
      if (target) return target;
    }
  }
  for (const [layer, type] of targets) {
    const target = hoveredIn(layer);
    if (target) return { type, placeable: target };
  }
  return null;
}

/** Get the current measurement template or Region beneath the pointer. */
export function hoveredZoneTarget(canvas = globalThis.canvas) {
  const target = hoveredElevationTarget(canvas);
  return target?.type === 'template' || target?.type === 'region' ? target : null;
}

/** Elevation adjustment always uses fixed five-foot increments, independent of grid size or units. */
export function elevationStep() { return 5; }

export function targetElevation(target) {
  if (!target?.placeable) return 0;
  return target.type === 'token' ? tokenElevation(target.placeable) : templateElevation(target.placeable);
}

/** Set a measured template or Region's Range Finder elevation. */
export async function setZoneElevation(placeable, elevation) {
  const value = Number(elevation);
  if (!Number.isFinite(value)) throw new Error('Zone elevation must be a valid number.');
  const document = placeable?.document ?? placeable;
  if (!document) return null;
  const flag = `flags.${MODULE_ID}.${TEMPLATE_ELEVATION_FLAG}`;
  if (typeof document.update === 'function' && document.t) return document.update({ elevation: value, [flag]: value });
  if (typeof document.update === 'function' && typeof document.elevation === 'object') {
    return document.update({ 'elevation.bottom': value, [flag]: value });
  }
  if (typeof document.setFlag === 'function') return document.setFlag(MODULE_ID, TEMPLATE_ELEVATION_FLAG, value);
  return document.update?.({ [flag]: value });
}

/** Apply an elevation offset to a token or to Range Finder's zone elevation. */
export async function adjustElevation(target, offset) {
  const amount = Number(offset);
  if (!target?.placeable || !Number.isFinite(amount) || amount === 0) return null;
  const document = target.placeable.document ?? target.placeable;
  const next = targetElevation(target) + amount;
  if (target.type !== 'token') return setZoneElevation(target.placeable, next);
  return document?.update?.({ elevation: next });
}

function clientPosition(point, canvas) {
  const view = canvas?.app?.view;
  const rect = view?.getBoundingClientRect?.();
  if (!rect || !point) return null;
  const projected = canvas?.stage?.toGlobal?.(point)
    ?? { x: (canvas?.stage?.position?.x ?? 0) + point.x * (canvas?.stage?.scale?.x ?? 1), y: (canvas?.stage?.position?.y ?? 0) + point.y * (canvas?.stage?.scale?.y ?? 1) };
  const width = Number(view.width) || rect.width;
  const height = Number(view.height) || rect.height;
  return { left: rect.left + projected.x * rect.width / width, top: rect.top + projected.y * rect.height / height };
}

/** A compact, canvas-positioned editor for a zone elevation. */
export class ZoneElevationEditor {
  constructor({ doc = globalThis.document, onError = console.error } = {}) {
    this.doc = doc;
    this.onError = onError;
    this.element = null;
  }

  close() {
    this.element?.remove();
    this.element = null;
  }

  open(placeable, canvas = globalThis.canvas) {
    const document = placeable?.document ?? placeable;
    const shape = document?.shapes?.at?.(0) ?? document?.shapes?.[0];
    const anchor = Number.isFinite(Number(document?.x)) && Number.isFinite(Number(document?.y))
      ? document
      : shape?.origin ?? shape ?? placeable?.center;
    const point = clientPosition(anchor, canvas);
    if (!placeable || !point || !this.doc?.body) return false;
    this.close();
    const form = this.doc.createElement('form');
    form.className = 'range-finder-elevation-editor';
    form.style.left = `${point.left}px`;
    form.style.top = `${point.top}px`;
    const input = this.doc.createElement('input');
    input.type = 'number';
    input.step = 'any';
    input.value = String(templateElevation(placeable));
    input.setAttribute('aria-label', 'Template elevation');
    form.append(input);
    let cancelled = false;
    let submitted = false;
    const save = async () => {
      if (cancelled || submitted) return;
      submitted = true;
      try { await setZoneElevation(placeable, input.value); }
      catch (error) { this.onError(error); }
      finally { this.close(); }
    };
    form.addEventListener('submit', event => { event.preventDefault(); void save(); });
    input.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      cancelled = true;
      event.preventDefault();
      this.close();
    });
    input.addEventListener('blur', () => { void save(); });
    this.doc.body.append(form);
    this.element = form;
    input.focus();
    input.select();
    return true;
  }
}
