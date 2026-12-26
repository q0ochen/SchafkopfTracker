/*
 * „Bildschirm anlassen“ (docs/ARCHITEKTUR.md, 4.5) mit nachgestelltem Browser: Die Sperre lässt sich gewähren,
 * ablehnen oder still lösen, die Seite verdecken und wieder zeigen, und die Uhr läuft nur, wenn der Test es sagt.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  HANDOVER_MS,
  holdScreenWakeLock,
  INTERACTION_EVENTS,
  RETRY_DELAYS_MS,
  shareScreenLock,
  type ScreenLock,
  type WakeLockEnvironment,
} from "./wakeLock";

type Listener = () => void;

/** Ein Ziel für Ereignisse wie `document` oder `window`, das mitschreibt, wer zuhört. */
class FakeTarget {
  private readonly listeners = new Map<string, Set<Listener>>();

  addEventListener(type: string, listener: Listener): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)?.add(listener);
  }

  removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener);
  }

  dispatch(type: string): void {
    for (const listener of [...(this.listeners.get(type) ?? [])]) listener();
  }

  /** Wie viele Zuhörer insgesamt noch angemeldet sind. */
  count(): number {
    let total = 0;
    for (const set of this.listeners.values()) total += set.size;
    return total;
  }
}

class FakeDocument extends FakeTarget {
  visibilityState: DocumentVisibilityState = "visible";
}

class FakeLock implements ScreenLock {
  released = false;
  private readonly target = new FakeTarget();

  addEventListener(type: "release", listener: Listener): void {
    this.target.addEventListener(type, listener);
  }

  removeEventListener(type: "release", listener: Listener): void {
    this.target.removeEventListener(type, listener);
  }

  release(): Promise<void> {
    if (!this.released) {
      this.released = true;
      this.target.dispatch("release");
    }
    return Promise.resolve();
  }
}

/** Was der nachgestellte Browser auf die nächsten Anforderungen antwortet; danach gewährt er immer. */
type Answer = "grant" | "deny" | "hang";

function fakeBrowser() {
  const document = new FakeDocument();
  const window = new FakeTarget();
  const locks: FakeLock[] = [];
  const answers: Answer[] = [];
  let requests = 0;
  let resolveHanging: ((lock: FakeLock) => void) | null = null;
  const wakeLock = {
    request(type: "screen"): Promise<ScreenLock> {
      expect(type).toBe("screen");
      requests += 1;
      const answer = answers.shift() ?? "grant";
      if (answer === "deny") return Promise.reject(new DOMException("Abgelehnt", "NotAllowedError"));
      const lock = new FakeLock();
      if (answer === "hang") {
        return new Promise((resolve) => {
          resolveHanging = (granted) => {
            locks.push(granted);
            resolve(granted);
          };
        });
      }
      locks.push(lock);
      return Promise.resolve(lock);
    },
  };
  const env: WakeLockEnvironment = {
    document,
    window,
    wakeLock,
    setTimeout: (callback, delayMs) => setTimeout(callback, delayMs),
    clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  };
  return {
    env,
    document,
    window,
    answers,
    get requests() {
      return requests;
    },
    /** Die Sperren, die gerade gelten. */
    held(): FakeLock[] {
      return locks.filter((it) => !it.released);
    },
    /** Der Browser löst die geltende Sperre von sich aus. */
    releaseBySystem(): void {
      for (const lock of locks) void lock.release();
    },
    /** Die zurückgehaltene Anforderung bekommt jetzt ihre Sperre. */
    grantHanging(): void {
      resolveHanging?.(new FakeLock());
      resolveHanging = null;
    },
    hide(): void {
      document.visibilityState = "hidden";
      // Verdeckt löst der Browser jede Sperre.
      this.releaseBySystem();
      document.dispatch("visibilitychange");
    },
    show(): void {
      document.visibilityState = "visible";
      document.dispatch("visibilitychange");
    },
    tap(): void {
      for (const type of INTERACTION_EVENTS) document.dispatch(type);
    },
  };
}

/** Lässt angefangene Anforderungen fertig werden, ohne die Uhr weiterzudrehen. */
async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

describe("holdScreenWakeLock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("hält den Bildschirm an und gibt ihn beim Verlassen wieder frei; danach hört nichts mehr zu", async () => {
    const browser = fakeBrowser();
    const stop = holdScreenWakeLock(browser.env);
    await settle();
    expect(browser.requests).toBe(1);
    expect(browser.held()).toHaveLength(1);

    stop();
    expect(browser.held()).toHaveLength(0);
    expect(browser.document.count()).toBe(0);
    expect(browser.window.count()).toBe(0);
    stop();
  });

  it("ohne Wake Lock API geschieht nichts, und nichts geht schief", () => {
    const browser = fakeBrowser();
    const stop = holdScreenWakeLock({ ...browser.env, wakeLock: undefined });
    expect(browser.document.count()).toBe(0);
    stop();
  });

  it("verdeckt fordert sie nichts an, erst wenn die Seite sichtbar wird", async () => {
    const browser = fakeBrowser();
    browser.document.visibilityState = "hidden";
    holdScreenWakeLock(browser.env);
    await settle();
    expect(browser.requests).toBe(0);

    browser.show();
    await settle();
    expect(browser.held()).toHaveLength(1);
  });

  it("nach dem Verdecken (etwa Home-Bildschirm) fordert sie die Sperre beim Wiederkommen neu an", async () => {
    const browser = fakeBrowser();
    holdScreenWakeLock(browser.env);
    await settle();

    browser.hide();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(browser.requests).toBe(1);
    expect(browser.held()).toHaveLength(0);

    browser.show();
    await settle();
    expect(browser.requests).toBe(2);
    expect(browser.held()).toHaveLength(1);
  });

  it("auch pageshow und focus zählen als Wiederkommen", async () => {
    const browser = fakeBrowser();
    browser.answers.push("deny", "deny", "deny");
    holdScreenWakeLock(browser.env);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(browser.requests).toBe(3);

    browser.window.dispatch("pageshow");
    await settle();
    expect(browser.held()).toHaveLength(1);
    browser.window.dispatch("focus");
    await settle();
    expect(browser.requests).toBe(4);
  });

  it("lehnt der Browser ab (wie iOS nach dem Home-Bildschirm), versucht sie es nach 1 und 5 Sekunden noch einmal", async () => {
    const browser = fakeBrowser();
    browser.answers.push("deny", "deny");
    holdScreenWakeLock(browser.env);
    await settle();
    expect(browser.requests).toBe(1);

    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0] - 1);
    expect(browser.requests).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(browser.requests).toBe(2);

    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[1]);
    expect(browser.requests).toBe(3);
    expect(browser.held()).toHaveLength(1);
  });

  it("lehnt der Browser immer ab, fragt sie nach zwei Versuchen erst beim nächsten Antippen wieder", async () => {
    const browser = fakeBrowser();
    browser.answers.push("deny", "deny", "deny", "deny");
    holdScreenWakeLock(browser.env);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(browser.requests).toBe(3);
    expect(browser.held()).toHaveLength(0);

    // Antippen: ein Versuch (mit Nutzeraktion); er scheitert noch einmal, der Versuch eine Sekunde später klappt.
    browser.tap();
    await settle();
    expect(browser.requests).toBe(4);
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]);
    expect(browser.requests).toBe(5);
    expect(browser.held()).toHaveLength(1);
  });

  it("löst der Browser die Sperre still, obwohl die Seite sichtbar ist, holt sie sie eine Sekunde später zurück", async () => {
    const browser = fakeBrowser();
    holdScreenWakeLock(browser.env);
    await settle();

    browser.releaseBySystem();
    await settle();
    expect(browser.held()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]);
    expect(browser.requests).toBe(2);
    expect(browser.held()).toHaveLength(1);
  });

  it("löst der Browser die Sperre immer wieder, hört sie nach zwei Versuchen auf, bis jemand tippt", async () => {
    const browser = fakeBrowser();
    holdScreenWakeLock(browser.env);
    await settle();
    for (let round = 0; round < 5; round++) {
      browser.releaseBySystem();
      await vi.advanceTimersByTimeAsync(10_000);
    }
    expect(browser.requests).toBe(3);
    expect(browser.held()).toHaveLength(0);

    browser.tap();
    await settle();
    expect(browser.requests).toBe(4);
    expect(browser.held()).toHaveLength(1);
  });

  it("solange eine Sperre gilt, fordert Antippen keine weitere an", async () => {
    const browser = fakeBrowser();
    holdScreenWakeLock(browser.env);
    await settle();
    browser.tap();
    browser.tap();
    await settle();
    expect(browser.requests).toBe(1);
    expect(browser.held()).toHaveLength(1);
  });

  it("während eine Anforderung läuft, kommt keine zweite dazu", async () => {
    const browser = fakeBrowser();
    browser.answers.push("hang");
    holdScreenWakeLock(browser.env);
    await settle();
    browser.tap();
    browser.show();
    await settle();
    expect(browser.requests).toBe(1);

    browser.grantHanging();
    await settle();
    expect(browser.held()).toHaveLength(1);
  });

  it("wer den Abend verlässt, bevor der Browser antwortet, behält keine Sperre", async () => {
    const browser = fakeBrowser();
    browser.answers.push("hang");
    const stop = holdScreenWakeLock(browser.env);
    await settle();
    stop();

    browser.grantHanging();
    await settle();
    expect(browser.held()).toHaveLength(0);
    browser.tap();
    browser.show();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(browser.requests).toBe(1);
  });

  it("nach dem Verlassen gibt es keine Versuche ohne Zutun mehr", async () => {
    const browser = fakeBrowser();
    browser.answers.push("deny");
    const stop = holdScreenWakeLock(browser.env);
    await settle();
    stop();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(browser.requests).toBe(1);
  });
});

describe("shareScreenLock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Eine geteilte Sperre, die mitzählt, wie oft sie begonnen und beendet wurde. */
  function shared() {
    const counts = { started: 0, stopped: 0 };
    const hold = shareScreenLock(
      () => {
        counts.started += 1;
        return () => {
          counts.stopped += 1;
        };
      },
      { setTimeout: (callback, delayMs) => setTimeout(callback, delayMs), clearTimeout: (handle) => clearTimeout(handle as number) },
    );
    return { hold, counts };
  }

  it("Abendansicht → Spiel eintragen → zurück: eine einzige Sperre, ohne Lücke", async () => {
    const { hold, counts } = shared();
    const board = hold();
    board(); // Die Abendansicht schließt …
    await vi.advanceTimersByTimeAsync(100);
    const form = hold(); // … und das Formular übernimmt kurz danach.
    form();
    await vi.advanceTimersByTimeAsync(100);
    const boardAgain = hold();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(counts).toEqual({ started: 1, stopped: 0 });

    // Erst wenn keiner mehr hält und niemand übernimmt, endet sie nach der Übergabezeit.
    boardAgain();
    await vi.advanceTimersByTimeAsync(HANDOVER_MS - 1);
    expect(counts.stopped).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(counts).toEqual({ started: 1, stopped: 1 });
  });

  it("nach dem Ende beginnt die nächste Anforderung eine neue Sperre", async () => {
    const { hold, counts } = shared();
    hold()();
    await vi.advanceTimersByTimeAsync(HANDOVER_MS);
    expect(counts).toEqual({ started: 1, stopped: 1 });
    const again = hold();
    expect(counts.started).toBe(2);
    again();
    await vi.advanceTimersByTimeAsync(HANDOVER_MS);
    expect(counts).toEqual({ started: 2, stopped: 2 });
  });

  it("zwei gleichzeitig: die Sperre gilt, bis beide freigeben, und jede Freigabe zählt nur einmal", async () => {
    const { hold, counts } = shared();
    const first = hold();
    const second = hold();
    first();
    first();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(counts).toEqual({ started: 1, stopped: 0 });
    second();
    await vi.advanceTimersByTimeAsync(HANDOVER_MS);
    expect(counts).toEqual({ started: 1, stopped: 1 });
  });
});
