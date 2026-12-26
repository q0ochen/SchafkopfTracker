import { describe, expect, it } from "vitest";
import { bockLevelLabel, bockOutlookText, bockSwitchHint, bockSwitchLabel, bockTriggerNote } from "./bockTexts";

// Dieselben Texte wie in der Android-App (app/ui/common/BockTexts.kt, docs/ARCHITEKTUR.md, 4.6). Zahl und Wort hält
// die Web-App mit einem geschützten Leerzeichen zusammen (`plural`); verglichen wird hier mit einem normalen.
const outlook = (stretches: Parameters<typeof bockOutlookText>[0]) => bockOutlookText(stretches)?.replaceAll("\u00A0", " ") ?? null;

describe("bockTexts", () => {
  it("nennt die Bock-Stufen: Bock, Doppelbock, danach mit Faktor", () => {
    expect(bockLevelLabel(1)).toBe("Bock");
    expect(bockLevelLabel(2)).toBe("Doppelbock");
    expect(bockLevelLabel(3)).toBe("Bock ×8");
    expect(bockLevelLabel(4)).toBe("Bock ×16");
  });

  it("beschreibt die kommenden Bockspiele für die Statuszeile", () => {
    expect(outlook([])).toBeNull();
    expect(outlook([{ exponent: 1, games: 3 }])).toBe("Bock: noch 3 Spiele");
    expect(outlook([{ exponent: 1, games: 1 }])).toBe("Bock: noch 1 Spiel");
    expect(
      outlook([
        { exponent: 2, games: 2 },
        { exponent: 1, games: 2 },
      ]),
    ).toBe("Doppelbock: noch 2 Spiele, danach Bock: 2 Spiele");
    expect(
      outlook([
        { exponent: 3, games: 1 },
        { exponent: 2, games: 2 },
        { exponent: 1, games: 1 },
      ]),
    ).toBe("Bock ×8: noch 1 Spiel, danach Doppelbock: 2 Spiele, danach Bock: 1 Spiel");
  });

  it("beschriftet den Bock-Schalter nach der Stufe des Spiels und sagt, warum er vorbelegt ist", () => {
    expect(bockSwitchLabel(0)).toBe("Bock (zählt doppelt)");
    expect(bockSwitchLabel(1)).toBe("Bock (zählt doppelt)");
    expect(bockSwitchLabel(2)).toBe("Doppelbock (zählt vierfach)");
    expect(bockSwitchLabel(3)).toBe("Bock ×8 (zählt 8-fach)");
    expect(bockSwitchHint(1)).toBe("Vorbelegt, weil eine Bockrunde läuft.");
    expect(bockSwitchHint(2)).toBe("Vorbelegt, weil sich zwei Bockrunden überschneiden.");
    expect(bockSwitchHint(3)).toBe("Vorbelegt, weil sich 3 Bockrunden überschneiden.");
  });

  it("sagt im Dialog nur bei laufender Bockrunde, was nach den Regeln des Abends passiert", () => {
    const rules = " Ändern lässt sich das unter „Regeln dieses Abends“.";
    expect(bockTriggerNote("STACK", 0)).toBeNull();
    expect(bockTriggerNote("APPEND", 0)).toBeNull();
    expect(bockTriggerNote("STACK", 1)).toBe(
      "Es läuft schon eine Bockrunde. Die neue beginnt sofort: Solange sich beide überschneiden, zählt jedes Spiel vierfach (Doppelbock)." +
        rules,
    );
    expect(bockTriggerNote("STACK", 2)).toBe(
      "Es laufen schon 2 Bockrunden. Die neue beginnt sofort und verdoppelt noch einmal, solange sie sich überschneiden." + rules,
    );
    expect(bockTriggerNote("APPEND", 1)).toBe("Es läuft schon eine Bockrunde. Die neue wird hinten angehängt (kein Doppelbock)." + rules);
    expect(bockTriggerNote("IGNORE", 1)).toBe("Es läuft schon eine Bockrunde. Eine weitere zählt an diesem Abend nicht." + rules);
  });
});
