/** Render flight shadows with the map, beneath the token meshes. */
export class FlightShadows {
  #layers = new Map();
  #shadows = new Map();

  constructor(canvas) { this.canvas = canvas; }

  sync(token) {
    const { document, mesh } = token;
    const level = document.parent.levels.get(document.level) ?? this.canvas.level;
    const ground = level?.elevation.bottom ?? mesh.elevation;
    // Foundry compares elevation before layer, including for tokens below the scene floor.
    const elevation = Math.min(ground, mesh.elevation);
    let layer = this.#layers.get(elevation);
    if (!layer) {
      layer = new foundry.canvas.primary.PrimaryCanvasContainer();
      layer.name = 'range-finder.flight-shadows';
      layer.eventMode = 'none';
      layer.elevation = elevation;
      layer.sortLayer = foundry.canvas.groups.PrimaryCanvasGroup.SORT_LAYERS.TOKENS - 1;
      this.canvas.primary.addChild(layer);
      this.#layers.set(elevation, layer);
    }

    let shadow = this.#shadows.get(document.uuid);
    if (!shadow) {
      shadow = new PIXI.Sprite(mesh.texture);
      shadow.tint = 0x000000;
      shadow.filters = [new PIXI.BlurFilter(2)];
      this.#shadows.set(document.uuid, shadow);
    }
    const previousLayer = shadow.parent;
    if (previousLayer !== layer) {
      layer.addChild(shadow);
      this.#removeEmptyLayer(previousLayer);
    }

    shadow.visible = token.visible && mesh.visible && mesh.renderable && !mesh.occluded
      && (!document.hidden || game.user.isGM);
    shadow.alpha = document.hidden ? 0.25 : 0.5;
    shadow.texture = mesh.texture;
    shadow.anchor.copyFrom(mesh.anchor);
    shadow.position.copyFrom(token.center);
    shadow.width = mesh.width * 0.9;
    shadow.height = mesh.height * 0.9;
    shadow.scale.x = Math.abs(shadow.scale.x) * Math.sign(mesh.scale.x);
    shadow.scale.y = Math.abs(shadow.scale.y) * Math.sign(mesh.scale.y);
    shadow.angle = document.lockRotation ? 0 : document.rotation;
  }

  remove(uuid) {
    const shadow = this.#shadows.get(uuid);
    if (!shadow) return;
    const layer = shadow.parent;
    for (const filter of shadow.filters) filter.destroy();
    shadow.destroy();
    this.#shadows.delete(uuid);
    this.#removeEmptyLayer(layer);
  }

  destroy() {
    for (const uuid of this.#shadows.keys()) this.remove(uuid);
  }

  #removeEmptyLayer(layer) {
    if (!layer || layer.children.length) return;
    this.#layers.delete(layer.elevation);
    layer.destroy();
  }
}
