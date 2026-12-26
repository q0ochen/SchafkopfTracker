/*
 * Gerätefunktionen hinter einer kleinen Schnittstelle (für Tests austauschbar): Bildschirm anlassen, Dateien und
 * Texte teilen, dauerhaften Speicher erbitten, Art des Geräts erkennen.
 */

import { holdScreenWakeLock, shareScreenLock } from "./wakeLock";

export type ShareOutcome = "shared" | "copied" | "downloaded" | "cancelled" | "failed";

/** Das Betriebssystem des Geräts, soweit es für Hinweise auf dem Bildschirm zählt. */
export type DeviceOs = "ios" | "android" | "other";

/**
 * Erkennt das Betriebssystem an der Kennung des Browsers. Das dient nur Hinweisen auf dem Bildschirm, nie der
 * Sicherheit. iPads melden sich seit iPadOS 13 wie ein Mac, haben aber einen Touchscreen.
 */
export function deviceOs(nav: { readonly userAgent: string; readonly maxTouchPoints?: number }): DeviceOs {
  const agent = nav.userAgent;
  if (/\b(iPhone|iPad|iPod)\b/.test(agent)) return "ios";
  if (/\bMacintosh\b/.test(agent) && (nav.maxTouchPoints ?? 0) > 1) return "ios";
  if (/\bAndroid\b/i.test(agent)) return "android";
  return "other";
}

/**
 * Ob die Seite als App vom Home-Bildschirm läuft (eigenes Fenster ohne Browserleiste): am iPhone `navigator.standalone`,
 * sonst die Anzeigeart aus dem Manifest. Links aus Nachrichten öffnen sich dagegen im Browser.
 */
export function runsStandalone(win: { readonly navigator: object; matchMedia?(query: string): { readonly matches: boolean } }): boolean {
  if ((win.navigator as { standalone?: unknown }).standalone === true) return true;
  try {
    return win.matchMedia?.("(display-mode: standalone)").matches === true;
  } catch {
    return false;
  }
}

export interface Platform {
  /** Das Betriebssystem des Geräts (für Hinweise: iPhone, Android oder anderes). */
  os(): DeviceOs;
  /** Ob die App vom Home-Bildschirm aus läuft und nicht in einem Browserfenster. */
  standalone(): boolean;
  /**
   * Lässt den Bildschirm an, soweit der Browser das erlaubt, und fordert die Sperre nach einer Ablehnung wieder an
   * (siehe `wakeLock.ts`). Gibt eine Funktion zum Freigeben zurück. Mehrere Bildschirme teilen sich eine Sperre; nach
   * der letzten Freigabe gilt sie noch kurz, damit der nächste Bildschirm sie übernehmen kann.
   */
  keepScreenOn(): () => void;
  /** Datei weitergeben: am iPhone über „Teilen“ (zum Beispiel „In Dateien sichern“), sonst als Download. */
  saveFile(file: File): Promise<ShareOutcome>;
  /** Text teilen oder, wenn das nicht geht, in die Zwischenablage kopieren. */
  shareText(title: string, text: string): Promise<ShareOutcome>;
  /** Ob der Browser ein „Teilen“ für Text anbietet (am Handy ja, am Desktop oft nicht). */
  canShareText(): boolean;
  /** Text in die Zwischenablage kopieren; `false`, wenn der Browser das nicht zulässt. */
  copyText(text: string): Promise<boolean>;
  /** Bittet den Browser, die Daten nicht bei Platzmangel zu löschen. Wirft nie. */
  requestPersistentStorage(): Promise<boolean>;
}

interface ShareNavigator {
  canShare?(data: ShareData): boolean;
  share?(data: ShareData): Promise<void>;
}

/** Ob der Browser diese Datei über „Teilen“ weitergeben kann (am iPhone ja, am Desktop meist nicht). */
function canShareFiles(share: ShareNavigator, file: File): boolean {
  try {
    return typeof share.share === "function" && typeof share.canShare === "function" && share.canShare({ files: [file] });
  } catch {
    return false;
  }
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export function browserPlatform(win: Window = window): Platform {
  const nav = win.navigator;
  const doc = win.document;
  const timers = {
    setTimeout: (callback: () => void, delayMs: number) => win.setTimeout(callback, delayMs),
    clearTimeout: (handle: unknown) => win.clearTimeout(handle as number),
  };
  const keepScreenOn = shareScreenLock(
    () =>
      holdScreenWakeLock({
        document: doc,
        window: win,
        wakeLock: "wakeLock" in nav && nav.wakeLock ? nav.wakeLock : undefined,
        ...timers,
      }),
    timers,
  );

  function download(file: File): void {
    const url = URL.createObjectURL(file);
    const link = doc.createElement("a");
    link.href = url;
    link.download = file.name;
    link.rel = "noopener";
    doc.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  return {
    os() {
      return deviceOs(nav);
    },

    standalone() {
      return runsStandalone(win);
    },

    keepScreenOn() {
      return keepScreenOn();
    },

    async saveFile(file) {
      const share = nav as ShareNavigator;
      if (canShareFiles(share, file)) {
        try {
          await share.share?.({ files: [file], title: file.name });
          return "shared";
        } catch (error) {
          if (isAbort(error)) return "cancelled";
          // Teilen ging schief (zum Beispiel ohne Nutzeraktion): dann herunterladen.
        }
      }
      try {
        download(file);
        return "downloaded";
      } catch {
        return "failed";
      }
    },

    async shareText(title, text) {
      const share = nav as ShareNavigator;
      if (typeof share.share === "function") {
        try {
          await share.share({ title, text });
          return "shared";
        } catch (error) {
          if (isAbort(error)) return "cancelled";
        }
      }
      try {
        await nav.clipboard.writeText(text);
        return "copied";
      } catch {
        return "failed";
      }
    },

    canShareText() {
      return typeof (nav as ShareNavigator).share === "function";
    },

    async copyText(text) {
      try {
        await nav.clipboard.writeText(text);
        return true;
      } catch {
        return false;
      }
    },

    async requestPersistentStorage() {
      try {
        const storage = nav.storage as StorageManager | undefined;
        if (!storage?.persist) return false;
        if (await storage.persisted?.()) return true;
        return (await storage.persist()) === true;
      } catch {
        return false;
      }
    },
  };
}
