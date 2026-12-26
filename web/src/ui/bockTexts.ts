import type { BockStretch } from "../core/evening/EveningCalculator";
import type { BockStacking } from "../core/model";
import { plural } from "./format";

// Texte rund um Bock und Doppelbock, wörtlich wie in der Android-App (docs/ARCHITEKTUR.md, 4.6;
// Kotlin: app/ui/common/BockTexts.kt).

/** Name einer Bock-Stufe: „Bock“, „Doppelbock“ (zwei Bockrunden überschneiden sich), ab drei „Bock ×8“ und so weiter. */
export function bockLevelLabel(exponent: number): string {
  if (exponent <= 1) return "Bock";
  if (exponent === 2) return "Doppelbock";
  return `Bock ×${2 ** exponent}`;
}

/**
 * Die kommenden Bockspiele für die Statuszeile, zum Beispiel „Doppelbock: noch 2 Spiele, danach Bock: 2 Spiele“;
 * `null`, solange keine Bockrunde läuft.
 */
export function bockOutlookText(outlook: readonly BockStretch[]): string | null {
  if (outlook.length === 0) return null;
  return outlook
    .map((stretch, index) => {
      const games = plural(stretch.games, "Spiel", "Spiele");
      const label = bockLevelLabel(stretch.exponent);
      return index === 0 ? `${label}: noch ${games}` : `danach ${label}: ${games}`;
    })
    .join(", ");
}

/** Beschriftung des Bock-Schalters in „Spiel eintragen“ für die Stufe, die gerade für das Spiel gilt. */
export function bockSwitchLabel(exponent: number): string {
  if (exponent <= 1) return "Bock (zählt doppelt)";
  if (exponent === 2) return "Doppelbock (zählt vierfach)";
  const factor = 2 ** exponent;
  return `Bock ×${factor} (zählt ${factor}-fach)`;
}

/** Warum der Bock-Schalter vorbelegt ist; `runningRounds` ist die Stufe laut Zähler (mindestens 1). */
export function bockSwitchHint(runningRounds: number): string {
  if (runningRounds <= 1) return "Vorbelegt, weil eine Bockrunde läuft.";
  if (runningRounds === 2) return "Vorbelegt, weil sich zwei Bockrunden überschneiden.";
  return `Vorbelegt, weil sich ${runningRounds} Bockrunden überschneiden.`;
}

/**
 * Hinweis im Dialog „Bockrunde auslösen“, wenn schon `runningRounds` Bockrunden laufen: was nach den Regeln dieses
 * Abends mit der neuen passiert, und wo sich das ändern lässt. `null`, solange keine läuft.
 */
export function bockTriggerNote(stacking: BockStacking, runningRounds: number): string | null {
  if (runningRounds <= 0) return null;
  let what: string;
  switch (stacking) {
    case "STACK":
      what =
        runningRounds === 1
          ? "Es läuft schon eine Bockrunde. Die neue beginnt sofort: Solange sich beide überschneiden, zählt jedes Spiel vierfach (Doppelbock)."
          : `Es laufen schon ${runningRounds} Bockrunden. Die neue beginnt sofort und verdoppelt noch einmal, solange sie sich überschneiden.`;
      break;
    case "APPEND":
      what = "Es läuft schon eine Bockrunde. Die neue wird hinten angehängt (kein Doppelbock).";
      break;
    case "IGNORE":
      what = "Es läuft schon eine Bockrunde. Eine weitere zählt an diesem Abend nicht.";
      break;
  }
  return `${what} Ändern lässt sich das unter „Regeln dieses Abends“.`;
}
