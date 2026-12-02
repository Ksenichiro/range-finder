import { MODULE_ID } from '../settings.mjs';

const FLY = 'fly';
const FLYING_TAG = 'Flying';
const SHADOW_PREFIX = `${MODULE_ID}.flight-shadow.`;
const PUFF_MODULE = 'animated-spell-effects-cartoon';
const PUFF_FILE = 'spell-effects/cartoon/air/air_puff_CIRCLE_03.webm';

function shadowName(sequence) { return `${SHADOW_PREFIX}${sequence.id}`; }

async function findPuff() {
  if (!game.modules.has(PUFF_MODULE)) return null;
  for (const directory of ['assets/', '']) {
    const path = `modules/${PUFF_MODULE}/${directory}${PUFF_FILE}`;
    const response = await fetch(foundry.utils.getRoute(path), { method: 'HEAD' }).catch(() => null);
    if (response?.ok && response.headers.get('content-type')?.includes('video/')) return path;
  }
  return null;
}

/** Keep the macro's optional Tagger integration in the same update as the movement choice. */
export function updateFlightTag(document, changes) {
  if (changes.movementAction === undefined || !globalThis.Tagger) return;
  const flying = (changes.movementAction ?? document._inferMovementAction()) === FLY;
  if ((document.movementAction === FLY) === flying) return;
  const tags = changes.flags?.tagger?.tags ?? Tagger.getTags(document);
  if (tags.includes(FLYING_TAG) === flying) return;
  foundry.utils.setProperty(changes, 'flags.tagger.tags', flying
    ? [...tags, FLYING_TAG]
    : tags.filter(tag => tag !== FLYING_TAG));
}

/** Rebuild local visuals from the shared TokenDocument movement action. */
export class FlightAnimation {
  #scene = null;
  #flights = new Map();
  #puff;

  constructor({ onError }) { this.onError = onError; }

  setup(canvas) {
    if (!canvas.ready || this.#scene === canvas.scene) return;
    this.#scene = canvas.scene;
    for (const token of canvas.tokens.placeables) this.sync(token);
  }

  reset() {
    // Sequencer destroys the playing motions and effects during canvas teardown.
    this.#scene = null;
    this.#flights.clear();
  }

  sync(token, { takeoff = false } = {}) {
    if (!this.#scene || token?.isPreview || token?.document?.parent !== this.#scene) return;
    const { document } = token;
    if (document.movementAction !== FLY) {
      this.stop(document);
      return;
    }
    if (!token.mesh || token.mesh.destroyed || this.#flights.has(document.uuid)) return;

    const scene = this.#scene;
    const sequence = new Sequence(MODULE_ID);
    const active = () => this.#flights.get(document.uuid) === sequence;
    const riseDuration = takeoff ? 500 : 1;
    // Move the real mesh so template outlines retain its silhouette, ring and live transform.
    sequence.motion(token)
      .moveBy({ y: -25 }, { duration: riseDuration, return: true, returnDuration: 300 })
      .oscillate({ period: 5000, waveform: 'sine', y: { amplitude: 25 }, delay: riseDuration, fadeOutDuration: 300 })
      .persist()
      .playIf(active);

    sequence.effect()
      .copySprite(token)
      .name(shadowName(sequence))
      .attachTo(token, { ignoreMotion: true, bindAlpha: false })
      .scaleToObject(0.9)
      .opacity(0.5)
      .filter('ColorMatrix', { brightness: -1 })
      .filter('Blur', { blurX: 5, blurY: 10 })
      .belowTokens()
      .persist()
      .temporary()
      .playIf(active);

    this.#flights.set(document.uuid, sequence);
    // Sequencer can queue a section before a second movement selection arrives.
    sequence.thenDo(() => {
      if (!active() && this.#scene === scene) this.#end(document.uuid, sequence);
    });
    sequence.play({ local: true }).catch(this.onError);

    if (takeoff && token.visible && !document.hidden) {
      this.#puff ??= findPuff();
      this.#puff.then(path => {
        if (!path || !active() || !token.visible || document.hidden) return;
        const puff = new Sequence({ moduleName: MODULE_ID, softFail: true });
        puff.effect().file(path).atLocation(token, { ignoreMotion: true }).scaleToObject(1.75).belowTokens().playIf(active);
        return puff.play({ local: true });
      }).catch(this.onError);
    }
  }

  canCreateEffect(data) {
    if (data.moduleName !== MODULE_ID || !data.name?.startsWith(SHADOW_PREFIX)) return true;
    return this.#flights.get(data.source)?.id === data.sequenceId;
  }

  stop(document) {
    const sequence = this.#flights.get(document.uuid);
    if (!sequence) return;
    this.#flights.delete(document.uuid);
    this.#end(document.uuid, sequence);
  }

  #end(uuid, sequence) {
    Sequencer.MotionManager.endMotions(uuid, { sequenceId: sequence.id, settle: 300 }, false);
    Sequencer.EffectManager.endEffects({ name: shadowName(sequence) }, false).catch(this.onError);
  }
}
