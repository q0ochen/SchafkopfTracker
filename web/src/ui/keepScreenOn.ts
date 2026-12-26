/*
 * „Bildschirm anlassen“ (docs/ARCHITEKTUR.md, 4.5): in der Abendansicht und in „Spiel eintragen“, solange der Abend
 * läuft und die Einstellung an ist. Beide Bildschirme teilen sich eine Sperre (`Platform.keepScreenOn`).
 */
import { useEffect } from "preact/hooks";
import { isRunning } from "../core/evening/Evening";
import type { Evening } from "../core/model";
import { useAppState, useServices } from "./context";

/** Ob der Bildschirm für diesen Abend anbleiben soll. */
export function keepsScreenOn(evening: Evening | undefined, setting: boolean): boolean {
  return setting && evening !== undefined && isRunning(evening);
}

/** Hält den Bildschirm an, solange dieser Bildschirm offen ist und [keepsScreenOn] gilt. */
export function useKeepScreenOn(evening: Evening | undefined): void {
  const { platform } = useServices();
  const { settings } = useAppState();
  const active = keepsScreenOn(evening, settings.keepScreenOn);
  useEffect(() => {
    if (!active) return;
    return platform.keepScreenOn();
  }, [active, platform]);
}
