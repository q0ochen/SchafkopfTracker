/* Einstellungen: Erscheinungsbild, Bildschirm anlassen, Regel-Vorlage, Sicherung und Version. */
import { useRef, useState } from "preact/hooks";
import { backupFileName, hasAnythingToImport, importPlan, importSummary, type ImportPreview } from "../../app/backup";
import type { ThemeMode } from "../../core/model";
import { ChoiceRow, Dialog, Hint, SectionHeading, SwitchRow, TopBar } from "../components";
import { useAppState, useRoundState, useServices } from "../context";
import { formatDateTime, THEME_LABELS } from "../format";
import { RoundRow } from "../round";

const THEMES: readonly ThemeMode[] = ["DARK", "LIGHT", "SYSTEM"];
/** Größere Dateien sind sicher keine Sicherung dieser App (schützt vor dem Einfrieren der Seite). */
const MAX_BACKUP_BYTES = 50 * 1024 * 1024;

/**
 * Die Rückfrage vor dem Einlesen einer Sicherung.
 *
 * @param linked Das Gerät gehört zu einer gemeinsamen Runde: Was eingelesen wird, erscheint bei allen, und die Namen
 *   der Spieler kommen aus der Runde (ein Umbenennen aus der Sicherung träfe alle).
 */
function ImportDialog({ preview, linked, onClose }: { preview: ImportPreview; linked: boolean; onClose: (message: string | null) => void }) {
  const { store } = useServices();
  const { players, settings } = useAppState();
  const [takeNames, setTakeNames] = useState(true);
  const [takeRules, setTakeRules] = useState(false);
  const [busy, setBusy] = useState(false);
  const readable = preview.error === null;
  const nameChanges = linked
    ? []
    : preview.differingPlayers.map((player) => {
        const before = players.find((it) => it.id === player.id)?.name ?? "?";
        return before === player.name ? player.name : `${before} → ${player.name}`;
      });
  const rulesDiffer = preview.defaultRules !== null && JSON.stringify(preview.defaultRules) !== JSON.stringify(settings.defaultRules);
  const canImport = hasAnythingToImport(preview, { renames: !linked });

  const apply = async () => {
    setBusy(true);
    const plan = importPlan(preview, { takeNames: takeNames && !linked, takeRules: takeRules && rulesDiffer });
    await store.importData(plan.players, plan.evenings);
    const rules = plan.defaultRules;
    if (rules !== null) await store.updateSettings((it) => ({ ...it, defaultRules: rules }));
    const failed = store.getState().saveError !== null;
    onClose(failed ? "Die Sicherung ließ sich nicht vollständig speichern. Ist der Speicher voll?" : "Sicherung eingelesen.");
  };

  return (
    <Dialog
      title={readable ? "Sicherung einlesen?" : "Sicherung nicht lesbar"}
      onClose={() => onClose(null)}
      actions={
        canImport ? (
          <>
            <button type="button" class="text-button" onClick={() => onClose(null)}>
              Abbrechen
            </button>
            <button type="button" class="button primary" disabled={busy} onClick={() => void apply()}>
              Einlesen
            </button>
          </>
        ) : (
          <button type="button" class="button primary" onClick={() => onClose(null)}>
            OK
          </button>
        )
      }
    >
      {readable && preview.exportedAt !== null ? (
        <p class="hint">
          Erstellt am {formatDateTime(preview.exportedAt)}
          {preview.appVersion !== "" ? ` (Version ${preview.appVersion})` : ""}
        </p>
      ) : null}
      {readable && linked ? (
        <p class="error-text">Dieses Gerät gehört zu einer gemeinsamen Runde. Was du einliest, erscheint bei allen.</p>
      ) : null}
      {importSummary(preview).map((line, index) => (
        <p key={index}>{line}</p>
      ))}
      {readable && nameChanges.length > 0 ? (
        <label class="check-row">
          <input type="checkbox" checked={takeNames} onChange={(event) => setTakeNames((event.currentTarget as HTMLInputElement).checked)} />
          <span>Spieler wie in der Sicherung benennen: {nameChanges.join(", ")}</span>
        </label>
      ) : null}
      {readable && rulesDiffer ? (
        <label class="check-row">
          <input type="checkbox" checked={takeRules} onChange={(event) => setTakeRules((event.currentTarget as HTMLInputElement).checked)} />
          <span>Regeln für neue Abende aus der Sicherung übernehmen („{preview.defaultRules?.name}“)</span>
        </label>
      ) : null}
      {readable && !canImport ? <p>Alles aus dieser Sicherung ist schon da.</p> : null}
    </Dialog>
  );
}

export function SettingsScreen() {
  const { store, router, platform, backup, version } = useServices();
  const { settings, players, evenings } = useAppState();
  // Mit verbundener Runde liegen die Daten nicht mehr nur auf diesem Gerät; die Hinweise sagen es dann.
  const linked = useRoundState().link !== null;
  const fileInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const saveBackup = async () => {
    const now = store.clock.now();
    const text = backup.write(players, evenings, settings.defaultRules, version, now);
    const file = new File([text], backupFileName(now), { type: "application/json" });
    const outcome = await platform.saveFile(file);
    if (outcome === "downloaded") setMessage("Die Sicherung wurde heruntergeladen.");
    else if (outcome === "failed") setMessage("Die Sicherung ließ sich nicht speichern.");
    else setMessage(null);
  };

  const readBackup = async (file: File) => {
    setMessage(null);
    if (file.size > MAX_BACKUP_BYTES) {
      setMessage("Diese Datei ist zu groß für eine Sicherung des Schafkopf Trackers.");
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      setMessage("Die Datei ließ sich nicht lesen.");
      return;
    }
    const current = store.getState();
    setPreview(backup.read(text, current.players, current.evenings));
  };

  return (
    <div class="screen">
      <TopBar title="Einstellungen" onBack={() => router.back()} />
      <main class="content">
        <SectionHeading>Erscheinungsbild</SectionHeading>
        <ChoiceRow<ThemeMode>
          groupLabel="Erscheinungsbild"
          options={THEMES}
          selected={settings.themeMode}
          label={(mode) => THEME_LABELS[mode]}
          onSelect={(themeMode) => void store.updateSettings((it) => ({ ...it, themeMode }))}
        />
        <SwitchRow
          label="Bildschirm anlassen"
          hint="In der Abendansicht und beim Eintragen geht der Bildschirm nicht aus, solange der Abend läuft (soweit der Browser das erlaubt)."
          checked={settings.keepScreenOn}
          onChange={(keepScreenOn) => void store.updateSettings((it) => ({ ...it, keepScreenOn }))}
        />
        <button type="button" class="button full-width spaced-top" onClick={() => router.open({ name: "rules", eveningId: null })}>
          Regeln für neue Abende
        </button>
        <RoundRow />

        <SectionHeading>Sicherung</SectionHeading>
        {linked ? (
          <Hint>
            Die Daten liegen in diesem Browser auf diesem Gerät und, solange die gemeinsame Runde verbunden ist, auch auf
            ihrem Server. Eine Sicherung als Datei schadet trotzdem nicht, zum Beispiel in „Dateien“ oder per Mail an dich
            selbst. Die Datei passt auch zur Android-App.
          </Hint>
        ) : (
          <Hint>
            Alle Daten liegen nur in diesem Browser auf diesem Gerät. Bitte ab und zu eine Sicherung speichern, zum Beispiel
            in „Dateien“ oder per Mail an dich selbst. Die Datei passt auch zur Android-App.
          </Hint>
        )}
        <div class="row">
          <button type="button" class="button main" onClick={() => void saveBackup()}>
            Sicherung speichern
          </button>
          <button type="button" class="button main" onClick={() => fileInput.current?.click()}>
            Sicherung einlesen
          </button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json,text/plain"
          class="visually-hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            const input = event.currentTarget as HTMLInputElement;
            const file = input.files?.[0];
            input.value = "";
            if (file) void readBackup(file);
          }}
        />
        {message ? (
          <p class="hint" role="status">
            {message}
          </p>
        ) : null}

        <SectionHeading>Über die App</SectionHeading>
        <Hint>Schafkopf Tracker {version} · Web-App für iPhone und Browser · freie Software (CC0 1.0)</Hint>
        {linked ? (
          <Hint>
            Mit der gemeinsamen Runde liegen Namen, Abende und Beträge auf einem Server in Frankfurt (Supabase). Für
            Ortsvorschläge geht der eingetippte Ort an photon.komoot.io (OpenStreetMap). Sonst verlässt nichts dieses Gerät,
            außer du gibst eine Sicherung selbst weiter.
          </Hint>
        ) : (
          <Hint>
            Es gibt keinen eigenen Server. Nur für Ortsvorschläge geht der eingetippte Ort an photon.komoot.io
            (OpenStreetMap). Sonst verlässt nichts dieses Gerät, außer du gibst eine Sicherung selbst weiter.
          </Hint>
        )}
      </main>
      {preview ? (
        <ImportDialog
          preview={preview}
          linked={linked}
          onClose={(result) => {
            setPreview(null);
            if (result !== null) setMessage(result);
          }}
        />
      ) : null}
    </div>
  );
}
