/*
 * „Bildschirm anlassen“ über die Screen Wake Lock API (docs/ARCHITEKTUR.md, 4.5).
 *
 * Der Browser darf eine Sperre jederzeit ablehnen oder wieder lösen: immer, wenn die Seite verdeckt wird, und am
 * iPhone auch sonst. In der App vom Home-Bildschirm wirkte sie vor iOS 18.4 gar nicht (WebKit-Fehler 254545), und
 * nach einem Wechsel zum Home-Bildschirm scheitert das erneute Anfordern manchmal (WebKit-Fehler 255363). Deshalb
 * fordert diese Steuerung eine fehlende Sperre wieder an: sobald die Seite wieder sichtbar ist, bei jedem Antippen und
 * nach einer Ablehnung oder einem stillen Lösen noch zweimal kurz danach. Mehr als diese zwei Versuche ohne Zutun gibt
 * es nicht, damit ein Browser, der immer ablehnt, nicht ständig gefragt wird.
 */

/** Die gehaltene Sperre, so weit diese Steuerung sie braucht (`WakeLockSentinel`). */
export interface ScreenLock {
  readonly released: boolean;
  release(): Promise<void>;
  addEventListener?(type: "release", listener: () => void): void;
  removeEventListener?(type: "release", listener: () => void): void;
}

interface Listeners {
  addEventListener(type: string, listener: () => void, options?: AddEventListenerOptions): void;
  removeEventListener(type: string, listener: () => void, options?: EventListenerOptions): void;
}

/** Was die Steuerung vom Browser braucht; in Tests nachgestellt. */
export interface WakeLockEnvironment {
  readonly document: Listeners & { readonly visibilityState: DocumentVisibilityState };
  readonly window: Listeners;
  /** `navigator.wakeLock`; fehlt, wenn der Browser die Schnittstelle nicht kennt (iOS vor 16.4). */
  readonly wakeLock?: { request(type: "screen"): Promise<ScreenLock> };
  readonly setTimeout: (callback: () => void, delayMs: number) => unknown;
  readonly clearTimeout: (handle: unknown) => void;
}

/** Pausen vor den Versuchen ohne Zutun, nachdem eine Anforderung abgelehnt oder die Sperre still gelöst wurde. */
export const RETRY_DELAYS_MS: readonly number[] = [1_000, 5_000];

/** Antippen und Tasten: Danach fordert die Steuerung eine fehlende Sperre an (mit Nutzeraktion, falls das zählt). */
export const INTERACTION_EVENTS: readonly string[] = ["pointerup", "touchend", "click", "keydown"];

/** Seite wieder sichtbar oder wieder im Vordergrund. */
const VISIBLE_AGAIN_EVENTS: readonly string[] = ["pageshow", "focus"];

const CAPTURE: AddEventListenerOptions = { capture: true, passive: true };

/**
 * Hält den Bildschirm an, bis die zurückgegebene Funktion aufgerufen wird. Ohne Wake Lock API geschieht nichts; Fehler
 * des Browsers verschluckt die Steuerung (dann geht der Bildschirm eben aus wie sonst auch).
 */
export function holdScreenWakeLock(env: WakeLockEnvironment): () => void {
  const wakeLock = env.wakeLock;
  if (wakeLock === undefined) return () => {};
  const api: NonNullable<WakeLockEnvironment["wakeLock"]> = wakeLock;
  const doc = env.document;

  let lock: ScreenLock | null = null;
  let requesting = false;
  let stopped = false;
  let timer: unknown = null;
  /** Versuche ohne Zutun, die noch erlaubt sind; jedes Antippen und jedes Wiederkommen füllt sie wieder auf. */
  let retriesLeft = RETRY_DELAYS_MS.length;

  const holding = (): boolean => lock !== null && !lock.released;

  function cancelTimer(): void {
    if (timer === null) return;
    env.clearTimeout(timer);
    timer = null;
  }

  /** Der nächste Versuch ohne Zutun, solange noch welche erlaubt sind. */
  function retryLater(): void {
    if (stopped || timer !== null || retriesLeft === 0) return;
    const delay = RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - retriesLeft] ?? 0;
    retriesLeft -= 1;
    timer = env.setTimeout(() => {
      timer = null;
      void acquire();
    }, delay);
  }

  function onReleased(): void {
    // Verdeckt löst der Browser die Sperre immer; dann hilft erst das Wiederkommen.
    if (!stopped && doc.visibilityState === "visible") retryLater();
  }

  async function acquire(): Promise<void> {
    if (stopped || requesting || holding() || doc.visibilityState !== "visible") return;
    requesting = true;
    try {
      const granted = await api.request("screen");
      if (stopped) {
        await granted.release().catch(() => {});
        return;
      }
      lock = granted;
      cancelTimer();
      granted.addEventListener?.("release", onReleased);
    } catch {
      // Abgelehnt (zum Beispiel Energiesparmodus oder iOS nach dem Home-Bildschirm): gleich noch einmal versuchen.
      retryLater();
    } finally {
      requesting = false;
    }
  }

  /** Antippen, Wiederkommen: wieder volle Versuche ohne Zutun, und sofort anfordern, falls keine Sperre gilt. */
  function renew(): void {
    if (stopped || holding()) return;
    retriesLeft = RETRY_DELAYS_MS.length;
    cancelTimer();
    void acquire();
  }

  const onVisibility = (): void => {
    if (doc.visibilityState === "visible") renew();
  };

  doc.addEventListener("visibilitychange", onVisibility);
  for (const type of VISIBLE_AGAIN_EVENTS) env.window.addEventListener(type, onVisibility);
  for (const type of INTERACTION_EVENTS) doc.addEventListener(type, renew, CAPTURE);
  void acquire();

  return () => {
    if (stopped) return;
    stopped = true;
    cancelTimer();
    doc.removeEventListener("visibilitychange", onVisibility);
    for (const type of VISIBLE_AGAIN_EVENTS) env.window.removeEventListener(type, onVisibility);
    for (const type of INTERACTION_EVENTS) doc.removeEventListener(type, renew, CAPTURE);
    const held = lock;
    lock = null;
    if (held !== null) {
      held.removeEventListener?.("release", onReleased);
      if (!held.released) held.release().catch(() => {});
    }
  };
}

/**
 * So lange gilt eine Sperre nach der letzten Freigabe noch. Beim Wechsel von der Abendansicht zu „Spiel eintragen“ und
 * zurück gibt der alte Bildschirm frei, bevor der neue anfordert; in dieser Zeit übernimmt der neue die Sperre, statt
 * sie neu anzufordern (was am iPhone scheitern kann).
 */
export const HANDOVER_MS = 1_000;

/**
 * Teilt eine Sperre zwischen Bildschirmen. Die erste Anforderung ruft `start`, die letzte Freigabe beendet die Sperre
 * erst nach `handoverMs`; fordert bis dahin ein anderer Bildschirm an, läuft dieselbe Sperre weiter. Jede Freigabe
 * zählt nur einmal.
 */
export function shareScreenLock(
  start: () => () => void,
  timers: Pick<WakeLockEnvironment, "setTimeout" | "clearTimeout">,
  handoverMs: number = HANDOVER_MS,
): () => () => void {
  let holders = 0;
  let stop: (() => void) | null = null;
  let pending: unknown = null;

  function cancelPending(): void {
    if (pending === null) return;
    timers.clearTimeout(pending);
    pending = null;
  }

  return () => {
    holders += 1;
    cancelPending();
    if (stop === null) stop = start();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      holders -= 1;
      if (holders > 0) return;
      cancelPending();
      pending = timers.setTimeout(() => {
        pending = null;
        if (holders > 0 || stop === null) return;
        const end = stop;
        stop = null;
        end();
      }, handoverMs);
    };
  };
}
