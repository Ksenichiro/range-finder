import { templateElevation } from '../core/template-elevation.mjs';
import { MODULE_ID } from '../settings.mjs';

const rootOf = html => globalThis.HTMLElement && html instanceof globalThis.HTMLElement ? html : html?.[0] ?? null;

/** Add Range Finder's center-elevation field to Foundry's measured-template configuration form. */
export function attachTemplateElevationControl(app, html, { localize = key => key, units = () => 'ft', doc = globalThis.document } = {}) {
  const root = rootOf(html);
  const template = app?.document ?? app?.object;
  const form = root?.matches?.('form') ? root : root?.querySelector?.('form');
  if (!template || !form || form.querySelector('.range-finder-template-elevation')) return false;

  const group = doc.createElement('div');
  group.className = 'form-group range-finder-template-elevation';
  const label = doc.createElement('label');
  label.textContent = localize('RANGE_FINDER.TemplateElevation.Name');
  const input = doc.createElement('input');
  input.type = 'number';
  input.name = `flags.${MODULE_ID}.elevation`;
  input.value = String(templateElevation(template));
  input.step = 'any';
  input.setAttribute('aria-label', label.textContent);
  const fields = doc.createElement('div');
  fields.className = 'form-fields';
  const unit = doc.createElement('span');
  unit.className = 'units';
  unit.textContent = units();
  const hint = doc.createElement('p');
  hint.className = 'hint';
  hint.textContent = localize('RANGE_FINDER.TemplateElevation.Hint');
  fields.append(input, unit);
  group.append(label, fields, hint);

  const footer = form.querySelector('footer.form-footer');
  if (footer) footer.before(group);
  else form.append(group);
  return true;
}
