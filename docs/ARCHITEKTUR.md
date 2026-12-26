# Architektur (verbindlicher Vertrag)

Stand: 16.11.2026. Namen, Pakete, Funktionen und Pfade in diesem Dokument sind exakt so zu verwenden.
Wer davon abweichen muss, ändert zuerst dieses Dokument. Was die App können soll, steht in
[ANFORDERUNGEN.md](ANFORDERUNGEN.md).

## 0. Leitplanken (nicht verhandelbar)

| Regel | Folge |
|---|---|
| F-Droid-tauglich | In der Ausgabe `fdroid` nur freie Bibliotheken von Maven Central und Google Maven. Verboten: Firebase, Google Play Services (`com.google.android.gms`), ML Kit, AICore, Play-Bibliotheken, Analyse-, Absturz- und Werbe-SDKs, das Plugin `foojay-resolver`, eingecheckte JAR/AAR-Dateien (außer `gradle-wrapper.jar`). |
| Kostenlos | Kein eigener Server. Alles außer Cloud-Sicherung und Abend-Kommentator arbeitet ohne Internet. |
| Tatsachen speichern, Rest berechnen | Gespeichert werden die Einträge eines Abends. Beträge, Salden, Plätze, Geber und Bock-Zähler berechnet `EveningCalculator` jedes Mal neu. Statistiken werden nie gespeichert. |
| Ganze Cent | Beträge sind `Int` in Cent. Kein Gleitkomma in der Abrechnung. Jedes Spiel ist ein Nullsummenspiel. In Euro formatiert wird nur in der Oberfläche (`:app`). |
| Nichts geht verloren | Jede Eingabe wird sofort in einer Datenbank-Transaktion gespeichert. Fehler beim Lesen führen nie zum Absturz. |
| Regelwerk je Abend | Jeder Abend trägt eine eigene Kopie des Regelwerks. Änderungen an der Vorlage verändern alte Abende nicht. |
| Minimale Rechte | Einzige Berechtigung: `INTERNET`, nur für die freiwilligen Zusätze Abend-Kommentator und Sicherung in Google Drive. Die Sicherung in eine Datei schreibt über die Dateiauswahl von Android (Storage Access Framework) und braucht keine. |
| Barrierefrei | Dunkles Design als Standard. Tippziele mindestens 48 dp, Hauptaktionen 56 dp und mehr, Schrift bis 200 %, hoher Kontrast, keine Information nur über Farbe, Diagramme zusätzlich als Text, `contentDescription` bzw. Semantik überall. |
| Sprache | Oberfläche Deutsch, alle Texte in `strings*.xml`. Kommentare Deutsch. Bezeichner Englisch mit deutschen Fachbegriffen (Rufspiel, Laufende, Bock; Abend heißt `Evening`). |
| Keine Namen | Namen von Personen stehen nie im Quelltext, in Tests, Issues oder Commit-Nachrichten. Tests verwenden Beispielnamen. |
| Eigene Grafiken | Symbole sind selbst gezeichnete Vektorgrafiken (CC0). |

## 1. Module

| Modul | Art | Paket | Inhalt |
|---|---|---|---|
| `:domain` | Kotlin/JVM | `io.github.q0ochen.schafkopf.domain` | Modelle, Regelwerk, `ScoreCalculator`, `PayoutCalculator`, Abend-Logik, `StatisticEngine`, Zusammenfassung, Ports |
| `:data` | Kotlin/JVM | `io.github.q0ochen.schafkopf.data` | Sicherung als JSON, CSV, Netzanbindungen (Sprachmodell, Google Drive REST v3), Dateiformat der ersten Testversionen (`FileStorage`) |
| `:database` | Android-Bibliothek | `io.github.q0ochen.schafkopf.database` | Room: Tabellen, DAOs mit `Flow`, Repositories |
| `:app` | Android-App | `io.github.q0ochen.schafkopf.app` | Compose-Oberfläche, ViewModels (MVVM), Navigation, Koin-Module, Android-Adapter |
| `:wear` | Wear-OS-App (geplant) | `io.github.q0ochen.schafkopf.wear` | Kachel und Schnelleingabe auf der Uhr |
| `web/` | Web-App (TypeScript, Preact; kein Gradle-Modul) | `web/src` | Zwischenlösung fürs iPhone: Port von `:domain` und vom Dateiformat aus `:data`, eigene Oberfläche, Speicher im Browser (Abschnitt 7) |

Abhängigkeiten: `:app` → `:database`, `:data`, `:domain`; `:database` → `:domain`; `:data` → `:domain`;
`:domain` hängt von keinem Projektmodul ab und kennt kein Android.

- **Dependency Injection:** Koin. Verdrahtet wird ausschließlich in `app/di/` (Kompositionswurzel). Alle Klassen
  bekommen ihre Abhängigkeiten über den Konstruktor; `:domain`, `:data` und `:database` kennen Koin nicht.
- **Uhrzeit und Kennungen** werden injiziert (`java.time.Clock`, `IdGenerator`); in der Fachlogik steht nirgends
  `Instant.now()` oder `UUID.randomUUID()`.
- **Ausgaben (Flavors)** der App: `fdroid` (nur freie Software) und `full` (zusätzlich Abgleich mit der Uhr über
  Google Play Services).
- `:domain`, `:data` und `:database` bauen mit „Warnungen sind Fehler“.

## 2. Fachlogik (`:domain`)

Paket `domain.model`: `PlayerId`, `EveningId`, `EntryId` (Wertklassen um `String`), `IdGenerator`, `Player`,
`AppSettings`, `AiSettings`, `ThemeMode`, `AiProvider`, `AmountFormatter` (macht aus Cent einen Text; die Umsetzung
`Money` liegt in `:app`, weil in Euro nur in der Oberfläche formatiert wird).

Paket `domain.rules`: `GameType` (RUFSPIEL, UEBER_KREUZ, FARBSOLO, WENZ, GEIER; `isSolo`, `hasDeclarer`), `Suit`, `ResultLevel`
(NORMAL, SCHNEIDER, SCHWARZ), `Announcement` (NONE, TOUT, SIE), `KontraLevel` (NONE, KONTRA, RETOUR),
`BockRules`, `BockStacking`, `PayoutRule`, `RuleSet` (Vorlagen `RuleSet.standard()` und `RuleSet.sauspiel()`),
`GameFacts`, `ValueBreakdown`, `RuleViolation`, `ScoreCalculator`, `PayoutCalculator` mit `SchafkopfPayout` und
`PotSplitPayout`.

Paket `domain.evening`: `EveningEntry` (versiegelt) mit `GameEntry`, `ThrownInEntry`, `BockTriggerEntry`,
`ManualEntry`; `Evening`; `EveningCalculator.compute(evening): EveningState`; `EveningEditor`; `SettleUp`.

Paket `domain.stats`: `StatisticEngine` als Einstieg für alle Auswertungen (ein Abend oder alle Abende, siehe
Abschnitt „Statistik“); darunter `EveningStatistics.compute(state)`, `HistoryStatistics.compute(evenings)`,
`Progression` (Verlauf von Saldo und Platz eines Abends) und `PlayerStats`.

Paket `domain.summary`: Fakten eines Abends (`SummaryFactsBuilder.build(state, names, formatter[, zone])`),
Zusammenfassung aus Textbausteinen (`TemplateSummary`), Anfrage an ein Sprachmodell (`SummaryPrompt`, `SummaryService`).

Paket `domain.ports`: `PlayerRepository`, `EveningRepository`, `SettingsRepository`, `SecretStore`, `TextGenerator`.

### Abrechnung

```
Spielwert T = (Grundwert + Laufende × Einheit + Schneider + Schwarz) × Bock × 2^(Anzahl gelegt) × Kontra × Ansage
```

| Größe | Standard (`RuleSet.standard()`) |
|---|---|
| Grundwert | Rufspiel 10, Über Kreuz 10, Farbsolo 50, Wenz 50, Geier 50 Cent |
| Einheit | 10 Cent je Laufendem, 10 für Schneider, weitere 10 für Schwarz |
| Laufende | 0 bis 8 (Wenz und Geier bis 4); gezählt ab 3 bzw. ab 2 bei Wenz und Geier |
| Bock | Faktor 2 |
| Gelegt | jeder der 0 bis 4 Spieler, die gelegt haben, verdoppelt |
| Kontra, Ansage | Kontra ×2, Retour ×4 (beide im Regelwerk abschaltbar); Tout ×2 und Sie (ohne Schneider und Schwarz; ein eigener Schalter fehlt noch) |

Verteilung (`PayoutCalculator`):

- `SchafkopfPayout` (Standard): zwei gegen zwei je ±T; einer gegen drei: Solist ±3 T, jeder Gegner ∓T.
- `PotSplitPayout`: einer gegen drei: Solist ±T, die drei Gegner teilen sich T (Rest-Cent an die vorderen Plätze).

Referenzfälle für Tests: Rufspiel ohne Zusätze = je ±10. Farbsolo mit 3 Laufenden, schwarz, zweimal gelegt
= (50 + 30 + 20) × 4 = 400 je Gegner, 1200 für den Solisten. Weitere von Hand gerechnete Fälle stehen in
`HandCalculatedCasesTest` und `HandCalculatedEveningTest`.

Beschädigte Daten (zum Beispiel aus einer verfälschten Datei) bringen die Abrechnung weder zum Absturz noch zu
falschen Summen:

- Der Spielwert wird ohne Überlauf gerechnet. Liegt er unter 0 oder über `ScoreCalculator.MAX_VALUE` (ein Drittel
  des größten `Int`, damit auch der dreifache Betrag des Solisten passt), meldet `ScoreCalculator.validate`
  `RuleViolation.VALUE_OUT_OF_RANGE`, und `ScoreCalculator.amounts` verteilt nichts.
- Jede Verteilung ist ein Nullsummenspiel. Wo sich nichts sinnvoll verteilen lässt (keine Gegenseite, ein Spieler
  doppelt genannt), bekommen alle 0. Geht eine Summe nicht auf (nur bei falscher Spielerzahl möglich), wird der Rest
  vorn beginnend centweise verteilt.

### Abend

- Geber: beginnt bei `firstDealer`, wechselt nach jedem Spiel im Uhrzeigersinn (`seating`).
- Bock: Jedes Spiel hat einen Bock-Schalter. Der Bock-Zähler belegt ihn vor: „6 Nixer“ (`BockTriggerEntry`) legt
  `gamesPerTrigger` Bockspiele in den Zähler, jedes gespielte Spiel verbraucht eines. Von Hand lässt sich der
  Schalter je Spiel umstellen (`BockOverride`).
- Wird während einer Bockrunde wieder eine ausgelöst, entscheidet `BockRules.stacking`: `STACK` (Doppelbock) beginnt
  sofort eine zweite Bockrunde, und solange sich beide überschneiden, zählt jedes Spiel vierfach (`bockExponent` 2,
  bei drei Runden 3 und so weiter); `APPEND` hängt die Spiele hinten an die laufende an; `IGNORE` lässt die neue weg.
  Seit dem 26.12.2026 ist `STACK` die Vorgabe (`BockRules()`, beide Vorlagen, Standardwert des Dateiformats; Wunsch
  des Nutzers: „Doppelte Bockrunden müssen auch möglich sein“). Abende und Vorlagen, die schon `append` gespeichert
  haben, behalten es (das Dateiformat schreibt das Feld immer). `EveningState.bockOutlook` beschreibt die kommenden
  Bockspiele als Abschnitte (`BockStretch(exponent, games)`), zum Beispiel zwei Spiele Doppelbock, danach zwei Spiele
  Bock; die Summe ist `bockGamesRemaining`. Von Hand lässt sich der Bock-Schalter nur an- oder ausschalten: an heißt
  die Stufe des Zählers, mindestens einfacher Bock (`FORCE_ON`), aus heißt kein Bock. Doppelbock von Hand, ohne dass
  sich zwei Bockrunden überschneiden, gibt es nicht.
- Gewinner eines Spiels (`GameEntry.winners(seating)`) ergeben sich aus Ansager, Mitspieler und Ausgang.
- Über Kreuz kennt keinen Ansager (`GameType.hasDeclarer` ist `false`): `declarer` und `partner` bezeichnen dort nur
  das eine der beiden Paare, `declarerWon` sagt, ob dieses Paar gewonnen hat.
- Ein Spiel, bei dem nicht feststeht, wer auf welcher Seite stand (Ansager unbekannt, Mitspieler fehlt oder ist der
  Ansager selbst), bekommt eine Nummer, bucht aber nichts und wird als Regelverstoß angezeigt. Dasselbe gilt, wenn
  jemand doppelt am Tisch sitzt oder der Spielwert außerhalb des Bereichs liegt (`VALUE_OUT_OF_RANGE`).
- `EveningCalculator.compute` wirft nie, auch nicht bei leerer oder falscher Sitzordnung; ohne Sitzordnung gilt
  `firstDealer` als Geber. Jeder Eintrag bucht entweder ein Nullsummenspiel oder nichts; was nichts bucht, ist
  markiert (`EntryResult.issues`). Nur eine als fehlerhaft markierte freie Buchung kann von der Nullsumme abweichen.
- `EntryIssue`: `RULE_VIOLATION`, `AMOUNTS_NOT_ZERO_SUM`, `UNKNOWN_PLAYER` (freie Buchung an jemanden oder gelegt von
  jemandem, der nicht am Tisch sitzt) und `BALANCE_OUT_OF_RANGE` (mit dem Eintrag verließe ein Saldo den
  Zahlenbereich; er wird dann nicht gebucht).
- `SettleUp.transfers` („wer zahlt wem“) wirft nie und rechnet ohne Überlauf; `SettleUp.isBalanced` sagt, ob die
  Salden aufgehen.
- Nachträglich ändern (`EveningEdit.apply(current, original, edited)` mit `EveningDetails`: Beginn, Ort, Sitzordnung,
  erster Geber; Port in `web/src/core/evening/EveningEdit.ts`, Golden-Abschnitt `edits`): Übernommen wird nur, was
  zwischen `original` (Stand beim Öffnen von „Abend bearbeiten“) und `edited` geändert wurde; alles andere bleibt wie
  in `current`, denn in der gemeinsamen Runde kann ein anderes Handy den Abend inzwischen geändert haben. Ein neuer
  Beginn verschiebt ein vorhandenes Ende um dieselbe Zeitspanne, wie `Instant.plus(Duration)`: erst die Sekunden,
  dann die Nanosekunden; verlässt ein Schritt den Bereich von `Instant`, bleibt das Ende;
  die Einträge behalten ihre Zeiten. Der Ort wird ohne Leerraum an den Rändern (Kotlins `trim`) auf höchstens 40
  Zeichen gekürzt und danach noch einmal getrimmt. Eine Sitzordnung gilt nur, wenn sie genau die Spieler am Tisch
  enthält, jeden einmal; ein erster Geber nur, wenn er danach am Tisch sitzt. Wer am Tisch sitzt, die Einträge und das
  Regelwerk ändert diese Funktion nie (das Regelwerk hat einen eigenen Bildschirm). Beträge hängen weder von der
  Sitzordnung noch vom ersten Geber ab; neu berechnet wird nur, wer gibt.

### Statistik (`StatisticEngine`, Issues #10 bis #13)

```kotlin
object StatisticEngine {
    fun forEvening(evening: Evening): Statistics            // ein einzelner Abend
    fun forEvenings(evenings: List<Evening>): Statistics    // „ewige Tabelle“; Reihenfolge der Liste egal
}
```

`Statistics` enthält (alle Beträge in Cent; Quoten als `Double?`, `null` ohne Fälle; alles deterministisch).
Ausgewertet wird in zeitlicher Reihenfolge, bei gleichem Beginn nach der Kennung. Derselbe Abend doppelt in der
Liste zählt nur einmal; jede Kennung darf nur einen Abend bezeichnen (von zwei verschiedenen Fassungen unter einer
Kennung zählt die zuerst übergebene).

- `eveningCount` (Abende mit mindestens einem abgerechneten Spiel), `gameCount` (nur abgerechnete Spiele) und
  `players` (alle, die an einem der Abende am Tisch saßen): bei `forEvening` in Sitzreihenfolge, bei `forEvenings`
  Saldo absteigend und bei Gleichstand nach Kennung, auch wenn die Liste nur einen Abend enthält. Alle Listen
  „je Spieler“ haben diese Reihenfolge (nur `history.playerStats` steht immer nach Saldo); wo unten „weiter vorn“
  steht, ist diese Reihenfolge gemeint.
- `finance: FinanceOverview` (Finanz-Übersicht): `standings` (`Standing` mit `player`, `balance`, `rank`; Gleichstand
  teilt den Platz); `balanceSeries: Map<PlayerId, List<Int>>` für das Liniendiagramm (Index 0 ist 0, danach der Stand
  nach jedem abgerechneten Spiel über alle Abende in zeitlicher Reihenfolge; Länge `gameCount + 1`; letzter Punkt =
  Saldo; wer an einem Abend nicht am Tisch saß, bleibt waagerecht); `eveningStarts` und `eveningIds` (wo im Verlauf ein
  Abend beginnt: der Index des Punktes vor seinem ersten Spiel; nur Abende mit abgerechnetem Spiel); `turnover`.
  Freie Buchungen zählen zum nächsten Spiel desselben Abends, hinter dem letzten Spiel zu dessen Punkt. Buchungen
  eines Abends ohne Spiel zählen zum nächsten Spiel eines späteren Abends, sonst zum letzten Punkt (ohne ein
  einziges Spiel ist das der einzige Punkt der Reihe); nur dadurch kann sich die Linie eines Spielers an einem
  Abend bewegen, an dem er nicht am Tisch saß.
- `gameModes: List<PlayerGameModes>` (Analyse je Spielart, je Spieler): `atTable` und `asPlayer` als
  `Map<GameType, ModeRecord>` (jede Spielart enthalten) mit `games`, `won`, `balance`, `winRate` und `averageAmount`
  (`Int?`, kaufmännisch gerundet, `null` ohne Spiel). `asPlayer` zählt nur selbst gespielte Spiele (Ansager,
  Mitspieler, Alleinspieler); bei Über Kreuz ist es gleich `atTable`.
- `gelegt: List<GelegtRecord>` („Sollte-er-es-lassen?“-Index, je Spieler): `count`, `won`, `winRate`, `netBalance`
  (Summe der eigenen Beträge aus Spielen, in denen er gelegt hat), `effect` (was das eigene Legen gekostet oder
  gebracht hat, exakt nachgerechnet), `badge` und `shouldLeaveIt`. Abzeichen (`GelegtBadge.of`, Quoten ganzzahlig
  verglichen): `count == 0` STREICHHOLZ_SPARER; `count < 3` NOCH_OFFEN; `winRate >= 0.6` und `netBalance >= 0`
  SICHERE_BANK; `winRate <= 0.4` und `netBalance < 0` BRANDSTIFTER (nur dann `shouldLeaveIt`); sonst bei
  `netBalance > 0` GLUECKSRITTER; sonst WACKELKANDIDAT.
- `bock: BockOverview` (Bock-König): `records` (`BockRecord` je Spieler mit `games`, `won`, `balance` aus
  Bockspielen); `king` = höchster Saldo, nur wenn über 0; bei Gleichstand der weiter vorn Stehende.
- `solo: SoloOverview` (Solo-Spezialist und Mauerblümchen): `records` (`SoloRecord` je Spieler mit `solos`, `calls` =
  Rufspiele als Ansager, `announced`, `soloShare`); `specialist` = meiste Einzelspiele (mindestens 1; bei Gleichstand
  der weiter vorn Stehende); `wallflower` = kleinster Solo-Anteil unter den Spielern mit mindestens 3 angesagten
  Spielen ohne den Spezialisten, nur wenn höchstens 0,2 (bei gleichem Anteil der mit mehr angesagten Spielen, dann
  der weiter vorn Stehende).
- `partners: PartnerOverview` (Lieblingspartner): `pairs` (`PartnerPair` mit `first`, `second`, `games`, `won`,
  `winRate`, `balance`): alle Zweiergespanne aus Rufspiel und Über Kreuz, die auf derselben Seite standen (auch als
  Gegenspielerpaar); sortiert nach Saldo, dann Quote, dann Kennungen; `favorite` = das erste Gespann mit mindestens
  3 gemeinsamen Spielen, nur wenn sein Saldo über 0 liegt („erfolgreichstes Zweiergespann“).
- `history: HistoryStats`: die übrigen Kennzahlen (Rollen, Serien, Schneider, teuerstes Spiel und so weiter).

Für die gesamte Statistik (`EveningStatistics`, `HistoryStatistics`, `StatisticEngine`) gilt:

- `klopferEffect` bzw. `effect` wird exakt nachgerechnet (`ScoreCalculator.amounts` mit einem Leger weniger), nicht
  halbiert: Mit der Topf-Teilung stimmt die Hälfte nicht auf den Cent.
- Über Kreuz kennt keinen Ansager und zählt deshalb nicht in `asDeclarer`, `asPartner`, `asOpponent`,
  `declarerByType` und `toutPlayed`.
- Ein Spiel, das sich nicht abrechnen ließ, zählt nirgends mit, auch nicht bei den Führungswechseln. (Der Verlauf
  des Abend-Bildschirms, `Progression`, folgt dagegen den Spielnummern und hat für ein solches Spiel einen Punkt.)
- Ein Abend ohne abgerechnetes Spiel zählt nicht als gespielter Abend (`eveningCount`, `evenings`, Abendsiege, bester
  und schlechtester Abend). Was dort eingetragen wurde, zählt aber mit, damit kein gebuchter Betrag verloren geht:
  freie Buchungen (Saldo und Umsatz), zusammengeworfene Blätter und ausgelöste Bockrunden. So lässt sich auch ein
  alter Kontostand als Abend mit einer einzigen freien Buchung übernehmen.

## 3. Datenhaltung

### Room (`:database`)

Tabellen `players`, `evenings`, `entries` (Fremdschlüssel auf den Abend, Löschen mit `CASCADE`) und `settings`
(eine Zeile, die Einstellungen als JSON in der Schreibweise der früheren `settings.json`, `SettingsJson`). DAOs liefern
`Flow`s, sodass sich jede Änderung von selbst bei allen Bildschirmen meldet. Ein Abend wird samt Einträgen in einer
Transaktion gespeichert. Aufzählungen stehen mit ihrem Namen in der Datenbank: Die Namen der Enum-Werte sind Teil des
Schemas. Das Schema jeder Version liegt unter `database/schemas/`; jede Änderung braucht eine Migration mit Test.

Die ersten Testversionen speicherten JSON-Dateien im Ordner `daten` (`FileStorage` in `:data`). Beim Start übernimmt
`LegacyFileImport` (`app/storage`) sie einmalig mit `importMissing`: in einer Transaktion, ohne Vorhandenes zu
überschreiben, bei einem Fehler beim nächsten Start erneut. Danach heißt der Ordner `daten-uebernommen` und bleibt
als Rückfall liegen.

### Sicherung (`:data`)

Eine UTF-8-JSON-Datei mit Kopf (`format`, `schemaVersion`, `appVersion`, `exportedAt`), festen Schlüsseln und
Beträgen in Cent. Der Import führt zusammen und löscht nichts; ein Abend, der in sich nicht stimmig ist (falsche
Sitzordnung, unbekannte Spieler, Buchungen, die nicht aufgehen, Beträge außerhalb des Bereichs, mit dem die App
rechnet), wird mit Begründung ausgelassen (`EveningCheck`, `EveningProblem`). Schlüssel und Anmeldedaten stehen nie in
der Sicherung.

Automatische Sicherung (`app/backup`): Der Nutzer wählt einmal eine Datei in der Dateiauswahl von Android, zum
Beispiel in Google Drive (`DocumentAccess`, dauerhaftes Lese- und Schreibrecht). Jede Änderung an Spielern, Abenden
oder der Regel-Vorlage stößt `AutoBackupWorker` an (WorkManager, eindeutiger Auftrag, 3 Sekunden gebündelt, bei
Fehlern mit wachsendem Abstand ab 30 Sekunden, höchstens 10 Versuche, beim nächsten Start erneut). Das Hochladen
übernimmt die App des Anbieters, auch später ohne Netz. Ziel und Verlauf stehen nur auf dem Gerät
(`AutoBackupStore`), nie in der Sicherung.

Google Drive direkt (`AutoBackupKind.GOOGLE_DRIVE`): Anmeldung im Browser mit AppAuth (`app/drive/DriveAccount.kt`;
OAuth 2.0 mit PKCE, Android-Client mit eigenem URI-Schema `io.github.q0ochen.schafkopf:/oauth2redirect`, Freigaben
`openid`, `email`, `drive.file`), Aufrufe über `GoogleDriveClient` und `DriveBackup` (`:data`, Ordner
`SchafkopfTracker_Backups`, Datei `schafkopf-sicherung.json`, Ersetzen per `PATCH`). Der Auftrag an WorkManager wartet
auf Netz. Einrichtung des Google-Cloud-Projekts: [GOOGLE-CLOUD.md](GOOGLE-CLOUD.md).

Geheimnisse (Schlüssel des Abend-Kommentators, Anmeldestand bei Google) liegen AES-GCM-verschlüsselt mit einem
Schlüssel aus dem Android Keystore in `geheimnisse.xml` (`app/security`); diese Datei und das Ziel der automatischen
Sicherung sind von der Datensicherung von Android ausgenommen (`res/xml/backup_rules.xml`,
`data_extraction_rules.xml`).

### Sprachmodell (`:data`, Paket `data.llm`)

`GeminiTextGenerator` und `OpenAiCompatibleTextGenerator` setzen den Port `TextGenerator` über REST um (OkHttp, ohne
Bibliothek eines Anbieters); die gemeinsame Netzanbindung ist `LlmTransport`. Zugesagt und mit Tests belegt:

- Der Schlüssel reist nur in einer Kopfzeile, nie in der Adresse. Er steht in keinem Fehler, keinem `toString` und
  keinem Protokoll; als Zusatz zu einem Fehler dient nur ein kurzes Kürzel wie „HTTP 429 RESOURCE_EXHAUSTED“.
- Gesendet wird nur an Adressen, die die `EndpointPolicy` erlaubt: `https` überall, `http` nur zum eigenen Gerät und
  ins eigene Netz (als Zahlenadresse). Weiterleitungen werden nie befolgt, und unverschlüsselte Aufrufe laufen nie
  über einen Proxy.
- Aus jedem Fehler wird ein `LlmResult.Failure`, nie eine Ausnahme; nur ein echter Abbruch der Coroutine wird
  durchgereicht. Bei Überlastung (HTTP 429, 500, 502, 503, 504) folgt genau ein zweiter Versuch.
- Antworten über 8 MiB werden verworfen. Jede Verbindung wird nach ihrem Aufruf geschlossen, auch über HTTP/2.
- Zeitlimits (`defaultHttpClient`): 10 Sekunden Verbindungsaufbau, 60 Sekunden je Lesevorgang, 3 Minuten für einen
  Aufruf insgesamt.

Wichtig für später: An dem gemeinsamen Client darf nie ein Baustein hängen, der Anfragen mitschreibt (die
Kopfzeile `x-goog-api-key` wird von OkHttp nicht geschwärzt).

## 4. App (`:app`)

- MVVM: je Bildschirm ein ViewModel mit `StateFlow` als Zustand; die Oberfläche liest nur diesen Zustand.
- Navigation: eigener Stapel aus `Screen`-Werten (`Navigator`), je Eintrag ein eigener ViewModel-Speicher.
- Bildschirme: Start, Neuer Abend (Datum 4.2, Ortsvorschläge 4.3), Abend (Bildschirm anlassen 4.5), Abend bearbeiten (4.1), Spiel eintragen, Abend teilen (4.4, bis 21.11.2026 „Abschluss“), Statistik (ein Abend oder alle Abende, oben
  wählbar; Vermögensverlauf als selbst gezeichnetes Liniendiagramm mit Tabelle als Alternative; Spielarten als
  Balkendiagramm `GameModeChart` mit eigenem Maßstab je Spielart, `BarScale`), Spieler, Einstellungen, Regelwerk,
  Sicherung, Abend-Kommentator.
- Abend-Kommentator (`app/ai`): `Commentator` mit `SummaryService` und `TemplateSummary`; Zustimmung je Dienst
  (`AiSettings.consentHost`), Platzhalter statt Namen als Standard, Standardmodell `gemini-flash-latest`. Für einen
  Abend `SummaryFactsBuilder` und `SummaryPrompt.SYSTEM_PROMPT`, für alle Abende `HistoryFactsBuilder` (auf der
  `StatisticEngine`) und `SummaryPrompt.HISTORY_SYSTEM_PROMPT`. Abschluss und Statistik teilen sich den Ablauf
  (`ui/ai/Commentary.kt`: `CommentaryFlow`, `CommentarySection`, Zustimmungsdialog).
- Teilen: „Abend teilen“ (4.4) und Statistik als Bild (Compose-Ansicht über `GraphicsLayer` als PNG im Cache,
  weitergegeben über `FileProvider`, nur der Ordner `cache/geteilt`) und als Text (`ACTION_SEND`).
- Texte der Oberfläche stehen in `res/values/strings*.xml`; Beträge formatiert ausschließlich `:app`.

### 4.1 Abend bearbeiten (Android-App und Web-App gleich, Texte wörtlich)

- Menü des Abends, in dieser Reihenfolge: „Statistik dieses Abends“, „Abend teilen“ (4.4), **„Abend bearbeiten“**, „Regeln
  dieses Abends“, „Abend beenden“ bzw. „Abend wieder öffnen“, „Abend löschen“. Für laufende und beendete Abende.
- Bildschirm „Abend bearbeiten“. Beim Öffnen wird der Abend einmal gelesen; das ist `original` für
  `EveningEdit.apply`. Gibt es ihn nicht (mehr): „Diesen Abend gibt es nicht mehr.“
- **Datum:** Überschrift „Datum“. Android zeigt das Datum wie im Titel des Abends und daneben den Knopf „Datum
  ändern“; er öffnet die Datumsauswahl mit „Übernehmen“ und „Abbrechen“. Die Web-App nimmt ein Datumsfeld des Browsers
  mit der Beschriftung „Datum“. Jeder Tag lässt sich wählen, auch einer nach heute (dann ist der Abend geplant, 4.2;
  bis zum 21.11.2026 waren Tage nach heute gesperrt). Die Uhrzeit des Beginns bleibt (dieselbe Ortszeit am neuen Tag);
  ist der Tag derselbe wie vorher, bleibt der Beginn genau, wie er war.
- **Ort:** Feld „Ort (freiwillig)“, höchstens 100 Zeichen (`EveningDetails.MAX_LOCATION_LENGTH`, bis zum 21.11.2026
  40), mit Ortsvorschlägen (4.3).
- **Sitzordnung und erster Geber** wie bei „Neuer Abend“: Überschrift „Sitzordnung im Uhrzeigersinn“, darunter „In
  dieser Reihenfolge wechselt der Geber. Antippen legt fest, wer zuerst gibt.“; je Spieler eine Zeile „1. ‹Name›“ mit
  Auswahlknopf, beim ersten Geber „gibt zuerst“, und die Pfeile „‹Name› einen Platz nach vorn“ bzw. „‹Name› einen Platz
  nach hinten“. Die Spieler selbst lassen sich hier nicht austauschen.
- Darunter: „Eingetragene Spiele und Beträge bleiben unverändert. Wer gibt, ergibt sich aus Sitzordnung und erstem
  Geber.“ Mit verbundener gemeinsamer Runde zusätzlich: „Die Änderungen gelten für alle in der gemeinsamen Runde.“
- Unten der Knopf „Speichern“ (mindestens 56 dp hoch), nur aktiv, wenn sich etwas geändert hat. Der Ort zählt als
  geändert, wenn `cleanLocation` des Entwurfs anders ist als `cleanLocation` des ursprünglichen Orts; sonst geht der
  ursprüngliche Ort unverändert als `edited.location` hinein (so überschreibt ein bloß getrimmter Ort nie, was ein
  anderes Handy inzwischen eingetragen hat). Speichern übernimmt die Änderungen mit
  `EveningEdit.apply` über den Editor des Abends (in der Web-App über das Speichern des Abends) und kehrt zum Abend
  zurück; doppeltes Antippen speichert nur einmal. Zurück ohne Speichern verwirft die Änderungen ohne Rückfrage.

### 4.2 Datum beim neuen Abend und geplante Abende (Android-App und Web-App gleich, Texte wörtlich)

Wunsch des Projektinhabers vom 21.11.2026: einen Abend schon vorab anlegen können, bevor man sich trifft.

- „Neuer Abend“ hat nach der Sitzordnung die Überschrift „Datum“ und darunter das Datum wie in 4.1 (Android: Datum wie
  im Titel des Abends und daneben der Knopf „Datum ändern“, Datumsauswahl mit „Übernehmen“ und „Abbrechen“; Web-App:
  Datumsfeld des Browsers mit der Beschriftung „Datum“). Vorbelegt ist heute; jeder Tag lässt sich wählen. Danach folgt
  wie bisher das Feld „Ort (freiwillig)“.
- Beginn des neuen Abends: Ist der gewählte Tag heute, der Zeitpunkt des Antippens wie bisher; sonst dieselbe Ortszeit
  wie beim Antippen, aber an dem gewählten Tag.
- Liegt der gewählte Tag nach heute, steht unter dem Datum „Der Abend ist geplant. Bis zu diesem Tag steht er unter
  „Abende“ als „geplant“.“, und der Hauptknopf heißt „Abend anlegen“ statt „Abend starten“ (fehlen noch Spieler, bleibt
  es bei „Noch ‹n› auswählen“). Danach öffnet sich der Abend wie bisher.
- **Geplant** ist ein Abend, der nicht beendet ist und dessen Tag des Beginns (Ortszeit des Geräts) nach heute liegt.
  Gespeichert wird dafür nichts Zusätzliches; sonst gilt alles wie für jeden anderen Abend (eintragen, bearbeiten,
  beenden, gemeinsame Runde). Ein Abend ohne Spiele zählt in der Statistik ohnehin nicht.
- Startseite: Die Karte „Abend läuft“ zeigt den neuesten Abend, der läuft und nicht geplant ist (ohne einen solchen
  keine Karte). In der Liste „Abende“ trägt ein geplanter Abend die Marke „geplant“ statt „läuft“. Am Tag selbst gilt
  er als laufend.

### 4.3 Ortsvorschläge (Android-App und Web-App gleich, Texte wörtlich)

Beim Feld „Ort (freiwillig)“ in „Neuer Abend“ und „Abend bearbeiten“ schlägt die App Orte aus OpenStreetMap vor.
Entscheidung des Projektinhabers vom 21.11.2026: Suche per Name, ohne Standort des Geräts; OpenStreetMap statt Google
(Google verlangt ein Rechnungskonto, OpenStreetMap ist kostenlos, ohne Konto und passt zu F-Droid).

- **Dienst:** Photon von komoot, `GET https://photon.komoot.io/api/?q=‹Text›&lang=de&limit=8` (`q` URL-kodiert), ohne
  Schlüssel, ohne Konto und ohne eigene Kopfzeilen (keine Kennung von App, Gerät oder Nutzer). Gesendet wird nur der
  eingetippte Text. Antwort: GeoJSON-`FeatureCollection`; gelesen werden nur `features[].properties`, unbekannte
  Felder zählen nicht. Status nicht 200, kein JSON-Objekt oder `features` keine Liste: Fehler. Ein Eintrag von
  `features`, der kein Objekt ist oder dessen `properties` kein Objekt ist, entfällt.
- **Wann:** Nur nach einer Eingabe des Nutzers in das Feld, nie für einen vorhandenen Ort beim Öffnen. Hat der
  getrimmte Text mindestens 3 Zeichen, wird 400 ms nach der letzten Eingabe gesucht, und zwar nach dem getrimmten Text.
  Jede neue Eingabe verwirft die geplante oder laufende Suche; es zählt nur die Antwort auf die letzte Eingabe. Unter 3
  Zeichen: keine Suche, Vorschläge und Hinweis verschwinden. Höchstens 10 Sekunden je Suche.
- **Ein Vorschlag aus `properties`** (`PhotonPlaces.suggestions`): Jeder Wert wird getrimmt; fehlt er, ist er kein
  Text oder ist er danach leer, zählt er als leer.
  - `straße` = `street`, mit einem Leerzeichen und `housenumber` dahinter, wenn es eine Hausnummer gibt; ohne `street`
    leer (auch wenn es eine Hausnummer gibt).
  - `ort` = `city`, sonst `locality`, sonst `district`.
  - `ortszeile` = `postcode` und `ort`, durch ein Leerzeichen getrennt, soweit vorhanden.
  - `land` = `country`, wenn `countrycode` nicht leer und (ohne Unterschied von Groß- und Kleinbuchstaben) nicht `DE`
    ist; sonst leer.
  - `titel` = das erste nicht leere aus `name`, `straße`, `ort`, `state`, `country`. Ist alles leer, entfällt der
    Vorschlag.
  - `details` = `straße`, `ortszeile` und `land`, jeweils nur, wenn nicht leer und nicht gleich `titel`, mit „, “
    verbunden (kann leer sein).
  - `text` = `titel` und `details` (wenn nicht leer) mit „, “ verbunden, dann gesäubert wie jeder Ort
    (`EveningEdit.cleanLocation`: getrimmt, höchstens 100 Zeichen). Ist `text` danach leer, entfällt der Vorschlag.
  - In der Reihenfolge der Antwort; ein Vorschlag, dessen `text` schon vorkam, entfällt; höchstens 5 Vorschläge.
- **Anzeige:** Direkt unter dem Feld eine Liste, je Vorschlag eine antippbare Zeile (mindestens 56 dp hoch) mit
  `titel` und darunter kleiner `details` (wenn nicht leer). Unter der Liste klein:
  „Vorschläge: © OpenStreetMap-Mitwirkende, über photon.komoot.io“. Antippen setzt `text` als Ort und schließt die
  Liste; dafür wird nicht gesucht, bis der Nutzer wieder tippt. Ohne Vorschläge (auch bei leerer Antwort) keine Liste.
- **Fehler** (kein Netz, Zeitüberschreitung, Antwort unbrauchbar): keine Liste, stattdessen klein unter dem Feld
  „Ortsvorschläge gibt es nur mit Internet.“ bis zur nächsten Eingabe. Der Ort lässt sich immer frei eintippen; nichts
  davon hält Anlegen oder Speichern auf.
- **Länge:** Ein Ort hat seitdem höchstens 100 Zeichen (vorher 40). Das Dateiformat prüft die Länge nicht: Ältere
  Versionen zeigen längere Orte und kürzen sie erst, wenn man dort den Ort bearbeitet.
- **Kotlin:** Port `PlaceSearch` mit `PlaceSuggestion(title, details, text)` in `domain.ports` (wirft bei Fehlern),
  `PhotonPlaceSearch` und die reine Funktion `PhotonPlaces.suggestions(json)` in `data/place`; die Steuerung (Warten,
  Verwerfen, Zustand) teilen sich beide ViewModels (`app/ui/place`). Golden-Abschnitt `places` in
  `web/src/data/golden/kotlin-format-golden.json` (Antworttext → Vorschläge oder Fehler).
- **Web:** dieselbe reine Funktion in `web/src/data/place` gegen den Golden-Abschnitt `places`; `connect-src` der
  Content-Security-Policy enthält immer `https://photon.komoot.io`. Der Service Worker lässt fremde Herkünfte ohnehin
  durch.

### 4.4 Abend teilen (Android-App und Web-App gleich, Texte wörtlich)

Wunsch des Projektinhabers vom 21.11.2026: „Abschluss soll "Abend teilen" heißen und dann soll man die Statistik auch
als Bild teilen können in dem dann auch ein aussagekräftiges Diagramm mit den Spielernamen enthalten ist“ (Vorbild:
ein „Geldverlauf“ mit einer farbigen Linie je Spieler und einer Legende mit den Namen).

- **Name:** Menüpunkt und Bildschirm heißen „Abend teilen“ (bis 21.11.2026 „Abschluss“). „Abend beenden“ führt wie
  bisher dorthin.
- **Bildschirm**, von oben: Datum wie im Titel des Abends, mit Ort „‹Datum› · ‹Ort›“; „‹n› Spiele“ (läuft der Abend
  noch, dahinter „ · Der Abend läuft noch.“ bzw. in Android die Zeile „Der Abend läuft noch.“ wie bisher); „Endstand“
  mit „‹Platz›. ‹Name›“ und Betrag je Spieler; **neu: „Vermögensverlauf“** mit dem Diagramm dieses Abends wie in der
  Statistik (eine Linie je Spieler in seiner Farbe, Start und nach jedem Spiel, Beträge an der senkrechten Achse, die
  Null deutlich, darunter die Legende mit Farbe und Name je Spieler; ohne Spiele „Der Verlauf erscheint nach dem
  ersten Spiel.“); „Wer zahlt wem“ wie bisher. Darunter die Knöpfe „Als Bild teilen“ (Hauptaktion, zuerst) und „Als
  Text teilen“, dann „Statistik dieses Abends“ (Android danach wie bisher der Abend-Kommentator).
- **Das Bild** zeigt genau diesen oberen Teil, vom Datum bis „Wer zahlt wem“, ohne Knöpfe, in den Farben des
  eingestellten Designs (dunkel oder hell). Android nimmt den Bildschirmausschnitt (`captureInto`); die Web-App zeichnet
  dasselbe in einem Canvas, 1080 Pixel breit, und gibt es als PNG weiter. Dateiname `schafkopf-abend.png`. Der geteilte
  Text bleibt, wie er ist.
- **Diagramm im Bild:** Linien, die auf einem Stück genau gleich verlaufen (etwa die Partner eines Rufspiels), liegen
  dort nebeneinander statt übereinander, damit jede Farbe zu sehen ist. Rechts neben den Linienenden steht je Spieler
  ein Punkt in seiner Farbe und sein Name; liegen Enden nah beieinander, werden Punkt und Name auseinandergeschoben, und
  eine feine Linie in seiner Farbe führt vom Ende seiner Linie zum Punkt. Android zeichnet sein Diagramm (auch in der
  Statistik) seit dem 21.11.2026 abends ebenso (`ChartMath.chartPaths`, wie `chartPaths` in `web/src/ui/shareImage.ts`);
  das Diagramm auf dem Bildschirm der Web-App behält die Punkte am Linienende.
- **Statistik:** Auch dort heißen die Knöpfe „Als Bild teilen“ (zuerst) und „Als Text teilen“ (Android wie bisher;
  die Web-App bekommt nur „Als Bild teilen“). Das Bild zeigt den oberen Teil der Statistik: Auswahl („Abend vom …“ bzw.
  „Alle Abende (ewige Tabelle)“; Android nennt einen Abend wie in seiner Auswahl nur mit Datum und Ort), Kontostand und
  Vermögensverlauf mit Legende (bei allen Abenden mit den feinen Linien, wo ein Abend beginnt). Dateiname
  `schafkopf-statistik.png`. Die Adresse der Web-App bleibt `#/abend/<id>/abschluss` (Lesezeichen und der von iOS
  wiederhergestellte letzte Bildschirm funktionieren weiter).
- **Safari:** `navigator.share` geht dort nur direkt nach dem Antippen. Die Web-App zeichnet das Bild deshalb im Klick
  selbst und macht es mit `toDataURL` zur Datei; bis zum Teilen-Menü wird auf nichts gewartet (der Oberflächentest prüft,
  dass das Teilen noch im Klick geschieht). Ein zweites Antippen, solange das Teilen-Menü offen ist, tut nichts.
- **Weitergeben:** Android über den Teilen-Dialog wie bisher. Die Web-App über das Teilen-Menü des Browsers
  (`navigator.share` mit der Datei, auf dem iPhone also direkt in WhatsApp und Co.); kann der Browser keine Dateien
  teilen, wird das Bild heruntergeladen. Meldungen: „Das Bild ist heruntergeladen.“ bzw. „Das Bild ließ sich nicht
  erstellen.“; Abbrechen im Teilen-Menü meldet nichts.

### 4.5 Bildschirm anlassen (Android-App und Web-App gleich, Texte wörtlich)

Am Tisch liegt das Handy mit der Abendansicht oft minutenlang unberührt da. Wünsche des Nutzers vom 26.12.2026: „dass
der Bildschirm nicht mehr aus geht, wenn man in der Abendansicht ist. Aber nur in der Abendansicht“, danach „auch beim
spiel eintragen soll der Bildschirm nicht ausgehen“.

- **Wann:** Nur solange die Abendansicht (Bildschirm „Abend“) oder „Spiel eintragen“ (auch „Spiel ändern“) eines
  laufenden Abends offen ist und die Einstellung „Bildschirm anlassen“ an ist (ab Werk an). Auf allen anderen
  Bildschirmen und bei einem beendeten Abend gilt die Einstellung des Handys.
- **Einstellung:** „Bildschirm anlassen“, darunter „In der Abendansicht und beim Eintragen geht der Bildschirm nicht
  aus, solange der Abend läuft.“; die Web-App hängt „(soweit der Browser das erlaubt)“ an.
- **Android:** `View.keepScreenOn` über `KeepScreenOn` in `BoardScreen` und `GameFormScreen` (keine Berechtigung
  nötig; `GameFormUiState.keepScreenOn` liest die Einstellung). Test: `KeepScreenOnTest` (Abendansicht, Eintragen,
  Ändern).
- **Web-App:** Screen Wake Lock API (`navigator.wakeLock`), gesteuert von `web/src/platform/wakeLock.ts`; beide
  Bildschirme rufen `useKeepScreenOn(evening)` (`web/src/ui/keepScreenOn.ts`). Die Bildschirme teilen sich eine Sperre
  (`shareScreenLock` zählt, wer sie braucht): Beim Wechsel von der Abendansicht zu „Spiel eintragen“ und zurück wird
  sie erst eine Sekunde nach dem letzten Abmelden gelöst, damit der Browser nicht bei jedem Wechsel neu gefragt
  wird (iOS lehnt das manchmal ab). Der Browser
  darf die Sperre ablehnen oder still lösen. In der App vom Home-Bildschirm wirkte sie vor iOS 18.4 gar nicht
  (WebKit-Fehler 254545), und nach einem Wechsel zum Home-Bildschirm scheitert das erneute Anfordern dort manchmal
  (WebKit-Fehler 255363; ob das noch so ist, ist nicht geprüft). Deshalb fordert die Web-App eine
  fehlende Sperre erneut an: wenn die Seite wieder sichtbar wird (`visibilitychange`, `pageshow`, `focus`), bei jedem
  Antippen und jeder Taste, und nach einer Ablehnung oder einem stillen Lösen noch zweimal ohne Zutun (nach 1 und 5
  Sekunden). Ohne Wake Lock API geschieht nichts. Tests: `wakeLock.test.ts` und zwei Oberflächentests mit
  nachgestellter Wake Lock API (`stubWakeLock` in `e2e/support.ts`).

### 4.6 Bock und Doppelbock (Android-App und Web-App gleich, Texte wörtlich)

Wunsch des Nutzers vom 26.12.2026: „Doppelte Bockrunden müssen auch möglich sein“. Rechnung siehe Abschnitt 2,
„Abend“. Die Texte stehen in Android in `app/ui/common/BockTexts.kt` (dazu `strings.xml`), in der Web-App in
`web/src/ui/bockTexts.ts` und `web/src/ui/format.ts`.

- **Stufen:** Exponent 1 „Bock“, 2 „Doppelbock“, ab 3 „Bock ×8“, „Bock ×16“ und so weiter (der Faktor ist 2 hoch
  Exponent; die Einträge der Liste schreiben weiterhin „Bock ×4“ usw.).
- **Statuszeile der Abendansicht:** je Abschnitt von `bockOutlook`, mit „, “ verbunden: der erste „‹Stufe›: noch 1
  Spiel“ bzw. „‹Stufe›: noch N Spiele“, jeder weitere „danach ‹Stufe›: 1 Spiel“ bzw. „danach ‹Stufe›: N Spiele“.
  Beispiel: „Doppelbock: noch 2 Spiele, danach Bock: 2 Spiele“. Ohne laufende Bockrunde steht dort nichts zu Bock.
- **Dialog „Bockrunde auslösen“:** Läuft schon eine Bockrunde, steht vor „Wer hatte die 6 Nixer?“ ein Hinweis nach
  `stacking`, danach immer „ Ändern lässt sich das unter „Regeln dieses Abends“.“:
  - `STACK`, eine Runde läuft: „Es läuft schon eine Bockrunde. Die neue beginnt sofort: Solange sich beide
    überschneiden, zählt jedes Spiel vierfach (Doppelbock).“
  - `STACK`, N ≥ 2 Runden laufen: „Es laufen schon N Bockrunden. Die neue beginnt sofort und verdoppelt noch einmal,
    solange sie sich überschneiden.“
  - `APPEND`: „Es läuft schon eine Bockrunde. Die neue wird hinten angehängt (kein Doppelbock).“
  - `IGNORE`: „Es läuft schon eine Bockrunde. Eine weitere zählt an diesem Abend nicht.“
  Android lässt den Inhalt des Dialogs schieben (mit Hinweis und großer Schrift passt er sonst nicht auf kleine
  Handys).
- **„Spiel eintragen“:** Der Bock-Schalter heißt nach der Stufe des Spiels „Bock (zählt doppelt)“, „Doppelbock (zählt
  vierfach)“ bzw. „Bock ×8 (zählt 8-fach)“. Belegt der Zähler ihn vor, steht darunter „Vorbelegt, weil eine Bockrunde
  läuft.“, „Vorbelegt, weil sich zwei Bockrunden überschneiden.“ bzw. „Vorbelegt, weil sich N Bockrunden
  überschneiden.“
- **Regeln:** „Wird während einer Bockrunde wieder eine ausgelöst“ mit „anhängen“, „Doppelbock (×4)“, „ignorieren“
  untereinander (nebeneinander bräche „Doppelbock“ auf schmalen Handys mitten im Wort um), darunter je nach Wahl
  „Die neue Bockrunde beginnt, wenn die laufende vorbei ist.“, „Die neue Bockrunde beginnt sofort. Solange sich beide
  überschneiden, zählt jedes Spiel vierfach.“ bzw. „Während einer Bockrunde lösen 6 Nixer keine weitere aus.“
- **Ältere Apps:** Neue Werte im Dateiformat gibt es nicht (`stack` gab es schon), ältere Apps rechnen Doppelbock
  also gleich, zeigen aber die alten Texte (in den Regeln „stapeln (×4)“).
- Tests: `DoppelbockScreenshotTest` (Bildschirmfotos 72 bis 75), `bockTexts.test.ts`, Oberflächentest „Doppelbock“
  in `e2e/app.spec.ts`; Rechnung: `EveningCalculatorTest`, `HandCalculatedEveningTest` (von Hand nachgerechnet).

## 5. Tests

- `:domain`: JUnit Jupiter, MockK, Turbine; Ziel über 90 % Abdeckung (gemessen mit Kover).
  Pflicht: Preisberechnung aller Spielarten, Potenzen aus Bock und Gelegt, Verteilung der Spielschuld, Nullsumme.
- `:data`: Sicherung hin und zurück, Import-Prüfungen, CSV, Netzanbindungen gegen einen Testserver.
- `:database`: Room mit SQLite im Arbeitsspeicher (Robolectric), DAOs, Repositories, Einstellungen, Übernahme,
  Schema-Wächter.
- `:app`: Bildschirmfotos der wichtigsten Bildschirme (Roborazzi) als Sichtprüfung; eigene UI-Tests sind nicht
  verlangt. Dazu Tests einzelner ViewModels ohne Oberfläche, mit Ablagen im Arbeitsspeicher (`GameFormViewModelTest`).

## 6. Bauen und prüfen

```bash
./gradlew :domain:test :data:test :domain:koverVerify
```

`koverVerify` schlägt fehl, wenn die Tests weniger als 90 % der Zeilen von `:domain` durchlaufen. Sobald `:database`
eingebunden ist, kommt `:database:testDebugUnitTest` dazu.

```bash
./gradlew :app:testFdroidDebugUnitTest :app:assembleFdroidDebug
```

Der Build-Cache von Gradle ist ausgeschaltet (`gradle.properties`), weil mit ihm nach Änderungen an öffentlichen
Schnittstellen Tests unbemerkt wegfielen. Ohne Android-SDK lassen sich `:domain` und `:data` mit
`tools/jvm-build.sh` bauen und testen; `tools/cloud-setup.sh` richtet das SDK auf einer frischen Linux-Maschine ein.

## 7. Web-App (`web/`)

Zwischenlösung fürs iPhone, solange es nur die Android-App gibt. Sie läuft im Browser (Safari: „Zum
Home-Bildschirm“), braucht keinen Server und wird von `main` aus auf GitHub Pages veröffentlicht
(`.github/workflows/web.yml`). Einzelheiten und Befehle: [web/README.md](../web/README.md).

| Regel | Umsetzung |
|---|---|
| Gleiche Rechnung | `web/src/core` ist ein Port von `:domain` (Regelwerk, `ScoreCalculator`, `PayoutCalculator`, `EveningCalculator`, `SettleUp`, `StatisticEngine`) mit denselben Namen. Kotlin-Objekte werden gleichnamige Objekte, abgeleitete Eigenschaften fertig berechnete Felder, Maps `ReadonlyMap` in derselben Reihenfolge; wo Kotlin mit `Int` überläuft, läuft der Port genauso über. |
| Gleiche Dateien | `web/src/data/format` ist ein Port des Dateiformats und der Sicherung aus `:data` (gleiche Texte, gleiche Prüfungen, gleiche Meldungen). Eine Sicherung vom iPhone liest die Android-App und umgekehrt. |
| Golden-Tests | Kotlin-Tests (`WebGoldenTest` in `:domain`, `WebFormatGoldenTest` in `:data`) lassen den echten Kotlin-Code viele Fälle rechnen und schreiben die Ergebnisse nach `web/src/core/golden/kotlin-golden.json` bzw. `web/src/data/golden/kotlin-format-golden.json`. Die TypeScript-Tests vergleichen jedes Feld. Ändert sich der Kotlin-Code, schlägt der Kotlin-Test fehl, bis die Datei mit `-PgoldenWrite=true` neu erzeugt und der Port angepasst ist. |
| Speicher | IndexedDB (`web/src/data/repository.ts`): je Abend, für die Spielerliste und für die Einstellungen ein JSON-Text im Dateiformat der Android-App. Daten verlassen das Gerät nur mit der gemeinsamen Runde (Abschnitt 8); für Ortsvorschläge geht nur der eingetippte Ort an photon.komoot.io (4.3). |
| Gleiche Spieler | Die vorbelegte Runde hat dieselben Kennungen wie in der Android-App (`spieler-1` bis `spieler-4`). |
| Navigation | Adressen mit Anker (`#/abend/<id>`, `web/src/app/router.ts`). „Zurück“ geht einen Schritt in der Geschichte des Browsers zurück; gibt es in der App keinen Schritt davor, geht es zum übergeordneten Bildschirm (`parentOf`). Dorthin geht es auch, wenn der Browser nach 400 ms nichts bewegt hat: iOS stellt die App vom Home-Bildschirm nach dem Neuladen am letzten Bildschirm samt Zustand wieder her, aber ohne die Schritte davor. Ein Bildschirm, der schon offen ist, wird nicht ein zweites Mal in die Geschichte gelegt (doppeltes Antippen). |
| Oberfläche | Logik der Bildschirme als reine Funktionen nach dem Vorbild der ViewModels (`web/src/ui/gameForm.ts`, `newEvening.ts`, `board.ts`, `editEvening.ts`, `placeSuggestions.ts`, `localDate.ts`, `shareImage.ts`; Ortsvorschläge in `web/src/data/place/photon.ts` und `web/src/ui/LocationField.tsx`; das Bild zum Teilen zeichnet `web/src/ui/shareImageCanvas.ts` in einem Canvas, `ShareImageButton.tsx` gibt es ohne Warten über `navigator.share` weiter), Oberflächen-Tests mit Playwright in iPhone-Größe und Prüfung mit axe. Spielerfarben aus einer auf Farbfehlsichtigkeit geprüften Palette, als Punkt neben dem Namen. |
| Leitplanken | Dieselben wie oben, sinngemäß: nur freie Bibliotheken (`preact`, `idb`), keine Analyse, Content-Security-Policy mit nur zwei fremden Zielen für Anfragen (`connect-src`: `https://photon.komoot.io` für die Ortsvorschläge, mit gemeinsamer Runde deren Server), Start ohne Netz über den Service Worker. Die KI-Zusammenfassung gibt es in der Web-App nicht. |


## 8. Gemeinsame Runde (Abgleich über Supabase)

Verbindlicher Vertrag für Server (`supabase/`), Kotlin (`:domain`, `:data`, `:database`, `:app`) und Web-App.
**Namen, Tabellen, Spalten, Funktionen und Fehlercodes sind genau so zu verwenden.** Vorbild für Server und
Anmeldung ist das Schwesterprojekt DrinkWithMe (dort `docs/ARCHITEKTUR.md`, Abschnitt 2 bis 4).

### 8.1 Grundsätze

| Regel | Folge |
|---|---|
| Lokal zuerst | Jedes Gerät hält alle Abende und Spieler selbst und funktioniert ohne Netz und ohne Server. Abgeglichen wird im Hintergrund. Ein pausiertes oder unerreichbares Supabase-Projekt hält einen Abend nie auf. |
| Server ist die gemeinsame Fassung | Je Abend liegt auf dem Server **ein** JSON-Dokument mit Versionsnummer. Geschrieben wird nur mit „erwartete Version“ (Vergleichen und Ersetzen). Wer zu spät kommt, führt zusammen (8.5) und versucht es erneut. Alle Geräte übernehmen am Ende die Fassung des Servers. |
| Nur Tatsachen | Hochgeladen werden Abende im Dateiformat der Sicherung (`StorageCodec.encodeEvening`), Spieler und das Regelwerk für neue Abende. Stand, Geber, Bock-Zähler und Statistik rechnet jedes Gerät selbst. |
| Anmeldung | Nur Google über Supabase Auth (PKCE im Browser, nie WebView). Zustimmungsbildschirm bei Google „In Produktion“, Bereiche nur `openid email profile`. Google fragt bei jeder Anmeldung, welches Konto (`prompt=select_account`), damit sich ein falsch gewähltes Konto korrigieren lässt. |
| Eine Runde je Gerät | Ein Gerät hängt an höchstens einer Runde. Wer eine Runde anlegt, bringt die Daten seines Geräts mit; wer beitritt, übernimmt die Daten der Runde (die eigenen werden nach Rückfrage ersetzt). Ein Konto kann mehreren Runden angehören und auf dem Gerät zwischen ihnen wechseln (8.7, seit dem 21.11.2026): Das Gerät hält dann die Daten der gewählten Runde, die der anderen bleiben auf dem Server. |
| Eigener Name | Jedes Mitglied legt seinen Namen selbst fest („Das bin ich“). Danach ist er fest; andere können ihn nicht ändern. Spieler ohne Konto (Gäste) kann jedes Mitglied anlegen und umbenennen. |
| Jeder darf eintragen | Es gibt keine Sperre. Die App zeigt nur, wer gibt („Du gibst – trag dieses Spiel ein“), und weist auf vermutlich doppelt eingetragene Spiele hin. |
| Kein Realtime | Im Vordergrund fragt die App alle 4 Sekunden die Versionsnummer der Runde ab (eine kleine Anfrage). |
| Freie Bausteine | Android: OkHttp und `androidx.browser`, keine Supabase-Bibliothek. Web: `@supabase/supabase-js`. |

Öffentliche Konfiguration (kein Geheimnis): Projekt-URL und Publishable Key. Android: `app/supabase.properties`
(`supabaseUrl`, `supabasePublishableKey`) → `BuildConfig.SUPABASE_URL`, `BuildConfig.SUPABASE_PUBLISHABLE_KEY`. Web:
`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (im Workflow aus den GitHub-Variablen `SUPABASE_URL` und
`SUPABASE_PUBLISHABLE_KEY`). Fehlt die Konfiguration, zeigt „Gemeinsame Runden“ nur „Der Server ist noch nicht
eingerichtet“; alles andere funktioniert.

Adressen: Rückkehr aus der Anmeldung Android `schafkopftracker://auth-callback`, Web die Start-Adresse der Web-App
(`https://q0ochen.github.io/SchafkopfTracker/`). Einladung: `<Web-App>#/einladung/<token>`; die Seite bietet „In der
Android-App öffnen“ (`schafkopftracker://einladung/<token>`) und „Hier beitreten“. In beiden Apps lässt sich der Link
oder der bloße Code auch einfügen (`InviteLinks.tokenFrom(text)`: die erste Folge aus genau 32 Zeichen `0-9a-f`
im Text, also beide Link-Formen und der bloße Code, auch mitten in einer Nachricht; sonst `null`).

### 8.2 Tabellen (Schema `public`, RLS auf jeder Tabelle, Schreiben nur über die Funktionen aus 8.3)

```sql
rounds(id uuid PK default gen_random_uuid(), name text 1..40, created_by uuid null → auth.users ON DELETE SET NULL,
       created_at timestamptz default now(), rev bigint not null default 0, rules jsonb null)
  -- rev: zählt jede Änderung der Runde (Abende, Spieler, Regeln, Mitglieder). rules: Regelwerk für neue Abende
  -- im Format von RuleSetJson.encode.
round_players(round_id uuid → rounds ON DELETE CASCADE, id text 1..64, name text 1..24, color_index int 0..31,
       archived boolean, position int, owner uuid null → auth.users ON DELETE SET NULL, name_locked boolean,
       deleted boolean, rev bigint, PK (round_id, id))
  -- owner: das Mitglied, dem der Spieler gehört (null = Gast). Namen sind je Runde eindeutig, ohne Groß/Klein
  -- (eindeutiger Index auf (round_id, lower(name)) für nicht gelöschte Zeilen). position: Reihenfolge des Anlegens.
round_members(round_id uuid → rounds ON DELETE CASCADE, user_id uuid → auth.users ON DELETE CASCADE,
       player_id text null, joined_at timestamptz default now(), PK (round_id, user_id),
       UNIQUE (round_id, player_id), FK (round_id, player_id) → round_players)
round_evenings(round_id uuid → rounds ON DELETE CASCADE, id text 1..64, doc jsonb, version int, deleted boolean,
       rev bigint, updated_at timestamptz, updated_by uuid null → auth.users ON DELETE SET NULL, PK (round_id, id))
round_invites(token_hash text PK, round_id uuid → rounds ON DELETE CASCADE, created_by uuid → auth.users ON DELETE
       CASCADE, created_at timestamptz default now(), expires_at timestamptz)
  -- token_hash = hex(sha256(token)); der Token selbst wird nie gespeichert. Keine Zugriffsregel: nur über Funktionen.
```

Lesen (RLS `SELECT` für `authenticated`): nur Mitglieder der jeweiligen Runde (`is_round_member(round_id)`,
`SECURITY DEFINER`). `anon` darf nichts. Direkte `INSERT`/`UPDATE`/`DELETE` gibt es für niemanden.

Jede schreibende Funktion erhöht zuerst `rounds.rev` (`UPDATE rounds SET rev = rev + 1 … RETURNING rev`; die
Zeilensperre reiht alle Schreiber einer Runde hintereinander) und stempelt die geänderten Zeilen mit diesem Wert.
Dadurch gilt: Wer Zeilen mit `rev > n` liest, hat danach alles bis zum größten gelesenen `rev` vollständig.

Grenzen: höchstens 5 Runden je Konto, 12 Mitglieder, 40 nicht gelöschte Spieler und 3000 Abende je Runde, ein
Abend-Dokument höchstens 300 000 Bytes, höchstens 20 gültige Einladungen je Runde.

### 8.3 Funktionen (`SECURITY DEFINER`, `search_path = ''`, nur für `authenticated`)

Fehler: `RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = '<code>'` (PostgREST antwortet mit 400 und
`{"code":"P0001","message":"<code>"}`). Codes: `not_member`, `invalid_name`, `name_taken`, `name_locked`,
`already_claimed`, `player_taken`, `player_owned`, `invalid_invite`, `limit_reached`, `too_large`, `invalid_doc`.
Wer kein Mitglied der genannten Runde ist, bekommt immer `not_member`.

| Funktion | Verhalten |
|---|---|
| `create_round(p_name text) → uuid` | Legt die Runde an (Name beschnitten, 1 bis 40 Zeichen, sonst `invalid_name`) und macht den Aufrufer zum Mitglied. Die neue Runde hat `rev = 1`. Gehört der Aufrufer schon einer Runde mit demselben Namen an (bereinigt, ohne Groß/Klein), `name_taken` (seit dem 21.11.2026). |
| `my_rounds() → table(id uuid, name text, rev bigint, member_count int, my_player_id text, is_creator boolean, member_names text[])` | Alle Runden des Aufrufers, älteste Mitgliedschaft zuerst. `member_names` (seit dem 21.11.2026): die Namen der Spieler, die Mitglieder mit „Das bin ich“ übernommen haben (auch der eigene), nach Namen ohne Groß/Klein sortiert; Mitglieder ohne Spieler fehlen. Fehlt die Spalte (älterer Server), gilt sie als leer. |
| `create_invite(p_round uuid) → text` | Neuer Token (32 Zeichen `0-9a-f`), gültig 14 Tage; abgelaufene Einladungen der Runde werden dabei gelöscht. |
| `invite_info(p_token text) → table(round_id uuid, round_name text, member_count int, already_member boolean)` | Unbekannt oder abgelaufen → `invalid_invite`. |
| `join_round(p_token text) → uuid` | Macht den Aufrufer zum Mitglied (schon Mitglied: nichts weiter). Gehört ihm in der Runde bereits ein Spieler (`owner`), wird er wieder verknüpft. |
| `leave_round(p_round uuid) → void` | Entfernt die Mitgliedschaft; der eigene Spieler bleibt mit `owner`. Verlässt das letzte Mitglied die Runde, wird sie gelöscht. |
| `claim_player(p_round uuid, p_player text, p_name text, p_color_index int) → void` | „Das bin ich“: Hat der Aufrufer schon einen anderen Spieler → `already_claimed` (derselbe Spieler noch einmal ist kein Fehler). Gibt es `p_player` (nicht gelöscht): gehört er einem anderen → `player_taken`, sonst wird er übernommen. Gibt es ihn nicht (oder nur gelöscht), wird er angelegt. Gesetzt werden `owner`, `name = p_name` (1 bis 24 Zeichen nach Beschneiden, sonst `invalid_name`; vergeben → `name_taken`), `name_locked = true`, die Farbe (`p_color_index mod 32`) und `round_members.player_id`. Gehörte der Spieler dem Aufrufer schon, bleibt der Name. |
| `save_player(p_round uuid, p_id text, p_name text, p_color_index int, p_archived boolean, p_deleted boolean) → bigint` | Gäste anlegen und ändern (eine gelöschte Zeile lebt als Gast wieder auf); für alle Spieler Farbe (`mod 32`) und „archiviert“. Namensänderung bei `name_locked` → `name_locked` (Ausnahme: der Ersteller der Runde darf korrigieren). `p_deleted`: nur Gäste (`owner` null), sonst `player_owned`; die Zeile bleibt mit `deleted = true`; gibt es den Spieler nicht (mehr), passiert nichts und `rev` bleibt. Kennung 1 bis 64 Zeichen, sonst `invalid_doc`. Liefert das (neue) `rev`. |
| `save_rules(p_round uuid, p_rules jsonb) → bigint` | Setzt `rounds.rules` (muss ein JSON-Objekt sein, sonst `invalid_doc`). |
| `save_evening(p_round uuid, p_id text, p_doc jsonb, p_expected_version int, p_deleted boolean) → table(version int, rev bigint)` | Gibt es den Abend noch nicht: `p_expected_version` muss 0 sein, die neue Version ist 1. Sonst muss `version = p_expected_version` gelten; dann `doc`, `deleted`, `version + 1`. Passt die Version nicht, kommt **kein Fehler**, sondern eine leere Ergebnismenge (der Aufrufer liest den Abend neu), und `rev` bleibt. `p_doc` muss ein JSON-Objekt mit `"id" = p_id` sein (`invalid_doc`); zu groß → `too_large`, mehr als 3000 Abende → `limit_reached`. |

Lesen über PostgREST (`apikey` = Publishable Key, `Authorization: Bearer <Access-Token>`):

- `rounds?id=eq.<runde>&select=id,name,rev,rules,created_by` (leer: Runde gelöscht oder kein Mitglied mehr)
- `round_members?round_id=eq.<runde>&select=user_id,player_id,joined_at&order=joined_at.asc`
- `round_players?round_id=eq.<runde>&rev=gt.<n>&select=id,name,color_index,archived,position,owner,name_locked,deleted,rev&order=rev.asc`
- `round_evenings?round_id=eq.<runde>&rev=gt.<n>&select=id,doc,version,deleted,rev&order=rev.asc&limit=100`
  (seitenweise: solange 100 Zeilen kommen, mit dem größten gelesenen `rev` weiter) und einzeln mit `&id=eq.<abend>`.

### 8.4 Gerätezustand (`RoundStore`: Room bzw. IndexedDB)

- `RoundLink(roundId, roundName, userId, playerId?, isCreator, cursor, rulesBase?, members, unreadable)`: die
  verbundene Runde; `cursor` ist das größte verarbeitete `rev`, `rulesBase` das zuletzt abgeglichene Regelwerk
  (JSON-Text), `members` die Mitglieder (`userId`, `playerId?`), `unreadable` die Kennungen der Abende des Servers,
  die dieses Gerät nicht lesen oder nicht speichern konnte (fehlt die Angabe in einem gespeicherten Stand: keine).
- `EveningBase(eveningId, version, evening)`: je Abend die zuletzt gesehene Fassung des Servers.
- Je Spieler der letzte Stand des Servers (`RemotePlayer`: `id`, `name`, `colorIndex`, `archived`, `position`,
  `owner?`, `nameLocked`, `rev`).

Ein Abend ist „geändert“, wenn er von seiner Basis abweicht oder keine hat; „gelöscht“, wenn es die Basis noch gibt,
den Abend aber nicht mehr. Für Spieler gilt dasselbe. Die Sitzung (Refresh-Token) liegt getrennt: in Android
verschlüsselt (Android Keystore), in der Web-App im `localStorage`. Bekannte Grenze der Web-App: Alle Seiten unter
`https://q0ochen.github.io/` (auch die Web-App von Drink With Me) sind für den Browser dieselbe Herkunft und könnten
Sitzung und Daten der anderen lesen; abhilft nur eine eigene Adresse (eigene Domain oder eigenes Konto für GitHub
Pages). Auf dem iPhone hat jede App vom Home-Bildschirm ohnehin ihren eigenen Speicher.

Zuletzt erzeugte Einladung je Runde (Kennung der Runde, Code, Zeitpunkt): Sie wird wiederverwendet, solange sie
jünger als 13 Tage ist (gültig sind 14), damit wiederholtes „Einladen“ nicht an die Grenze von 20 gültigen
Einladungen je Runde stößt.

### 8.5 Zusammenführen (`EveningMerge.merge3(base, local, remote)`, reine Funktion, Port in `web/src/core/round`)

Kopf (`startedAt`, `finishedAt`, `location`, `seating`, `firstDealer`, `rules`), je Feld: ohne Basis das Feld des
Servers; ist das lokale Feld gleich der Basis, das des Servers; sonst das lokale (eine lokale Änderung gewinnt).

Einträge, mit `B`, `L`, `R` als Einträge von Basis, lokal und Server nach Kennung; „gleich“ heißt: alle Felder gleich.

1. Für jeden Eintrag `r` des Servers in dessen Reihenfolge, `l = L[r.id]`, `b = B[r.id]`:
   - `l` vorhanden: `l == r` → `l`; `b` vorhanden und `l == b` → `r`; sonst `l`.
   - `l` fehlt: `b` vorhanden und `r == b` → entfällt (lokal gelöscht); sonst `r` (neu vom Server, oder die Änderung
     des Servers gewinnt gegen das lokale Löschen).
2. Danach jeder lokale Eintrag `l` in lokaler Reihenfolge, den der Server nicht hat, `b = B[l.id]`:
   - `b` vorhanden und `l == b` → entfällt (auf dem Server gelöscht).
   - sonst einfügen (lokal neu, oder die lokale Änderung gewinnt gegen das Löschen): hinter den letzten Eintrag des
     Ergebnisses, der in der lokalen Liste vor `l` steht (sonst an den Anfang); von dort weiter nach hinten über alle
     direkt folgenden Einträge, die neu vom Server sind (Kennung weder in `L` noch in `B`) und nach
     `(recordedAt, id)` vor `l` liegen.

Bei doppelten Kennungen in einer Liste (beschädigte Daten) zählt jeweils der erste Eintrag; das Ergebnis enthält
jede Kennung höchstens einmal. Ohne Basis bleibt damit alles von beiden Seiten, bei gleicher Kennung der Eintrag von
hier.

Es gilt unter anderem: `merge3(b, l, l) == l`, `merge3(b, b, r) == r`, `merge3(b, l, b) == l` (solange die
gemeinsamen Einträge in derselben Reihenfolge stehen; sonst gilt für sie die des Servers); nichts, was auf einer
Seite neu ist, geht verloren; das Ergebnis erneut mit dem Server zusammengeführt ändert sich nicht
(`merge3(b, m, r) == m` und `merge3(r, m, r) == m` für `m = merge3(b, l, r)`); ohne Konflikt ist es gleich, welches
Gerät zuerst abgleicht, wenn jedes seine neuen Einträge mit fortlaufender Zeit aufschreibt.

`DuplicateCheck.suspects(evening): Set<EntryId>`: Zwei in der Liste direkt aufeinander folgende Spiele, die bis auf
`id`, `recordedAt` und `note` gleich sind und deren `recordedAt` höchstens 120 Sekunden auseinanderliegen; gemeldet
wird das hintere.

### 8.6 Ein Abgleich (`RoundSync.sync(quick)`, höchstens einer gleichzeitig)

Ein Abgleich besteht aus höchstens zwei Durchgängen. Ein Durchgang:

1. Ohne `RoundLink` → `NotLinked`. Kopf der Runde lesen. Gibt es ihn nicht, `my_rounds()` gegenprüfen: Fehlt die
   Runde auch dort → `Detached` (Verbindung und Basen löschen, die Daten bleiben auf dem Gerät); steht sie dort →
   `Failed`. Mit `quick` und `rev == cursor` endet der Abgleich hier mit `Unchanged` (eine Anfrage; ob auf dem
   Gerät etwas wartet, wird dann nicht geprüft).
2. Ist `rev` größer als `cursor`: Mitglieder, geänderte Spieler und geänderte Abende lesen (`rev > cursor`).
   Ist `rev` kleiner als `cursor` (Server neu aufgesetzt), vorher `cursor = 0`.
3. **Spieler vom Server:** Zeilen in der Reihenfolge `position`. Weicht eine Zeile inhaltlich (Name, Farbe,
   „archiviert“) von der Basis ab oder gibt es keine Basis, gilt der Server (auch gegen eine Änderung von hier);
   stimmt sie mit der Basis überein, bleibt eine Änderung von hier bestehen. Die Basis ist danach die Zeile.
   Gelöschte Zeilen werden vorgemerkt (Schritt 7).
4. **Spieler von hier:** Was von der Basis abweicht oder keine hat, hochladen (`save_player`). Vorher lokal in die
   Form des Servers bringen: Name ohne Leerraum außen, Leerraum innen einfach, höchstens 24 Zeichen; Farbnummer
   `colorIndex mod 32`. Lehnt der Server ab (`name_locked`, `name_taken`, `invalid_name`, `player_owned`,
   `limit_reached`, `invalid_doc`): mit Basis zurück auf die Basis; ohne Basis und in keinem Abend
   gebraucht → Spieler entfernen; ohne Basis, gebraucht und `name_taken` → umbenennen („Name 2“, „Name 3“ …,
   auf 24 Zeichen gekürzt) und im nächsten Durchgang hochladen; sonst bleibt er und wird in dieser Sitzung nicht
   erneut versucht. Jede Ablehnung ergibt einen Hinweis (`SyncNotice`).
5. **Regelwerk für neue Abende:** Kann die App das Regelwerk des Servers nicht lesen, passiert nichts. Hat der
   Server keines → das lokale hochladen. Hat er ein anderes als `rulesBase` → übernehmen (Server gewinnt). Sonst
   ein lokal geändertes hochladen (`save_rules`). Lehnt der Server es ab (`too_large`, `invalid_doc`), wird
   dasselbe Regelwerk in dieser Sitzung nicht erneut versucht.
6. **Abende**, für jeden vom Server geänderten, lokal geänderten oder lokal gelöschten Abend (höchstens 3 Versuche;
   kommt ein Abend beim Lesen mehrfach, zählt die höchste Version):
   - Nicht mitgelesen (der Server hat noch die Basis oder kennt den Abend nicht): lokal vorhanden und geändert →
     `save_evening` mit der Version der Basis (ohne Basis 0); lokal gelöscht → als gelöscht hochladen.
   - Mitgelesen, nicht gelöscht: unter der Sperre des `EveningEditor` lokal durch `merge3(basis, lokal, server)`
     ersetzen, **danach** die Basis auf die Fassung des Servers setzen, dann – weicht das Ergebnis vom Server ab –
     hochladen mit der Version des Servers. Lokal gelöscht (Basis da, Abend weg): hat der Server noch die Version
     der Basis → als gelöscht hochladen; sonst die Fassung des Servers wieder anlegen. Lokal unbekannt → anlegen.
     Ist die Version des Servers kleiner als die der Basis, wird ohne Basis zusammengeführt.
   - Mitgelesen, gelöscht: lokal unverändert oder schon weg → lokal löschen; lokal geändert → wieder hochladen
     (`deleted = false`, Version des Servers).
   - Leere Antwort von `save_evening` (Version passt nicht): den Abend einzeln neu lesen und wiederholen; kennt
     der Server ihn gar nicht, die Basis löschen. Danach folgt in jedem Fall ein zweiter Durchgang.
   - Nach jedem Erfolg ist die Basis die hochgeladene Fassung. Ein Dokument, das sich nicht lesen lässt, wird
     übersprungen; es wird nie überschrieben. Seine Kennung merkt sich das Gerät im `RoundLink` (`unreadable`),
     denn der Abend liegt danach hinter dem `cursor` und käme sonst nie wieder: Gemerkte Abende werden in jedem
     Durchgang einzeln neu gelesen (`evening`), bis sie sich lesen lassen (zum Beispiel nach einem Update der App)
     oder es sie nicht mehr gibt. Dasselbe gilt für einen Abend, den das Gerät nicht speichern kann.
   - Lehnt der Server einen Abend ab (`too_large`, `invalid_doc`, `limit_reached`), bleibt er auf dem Gerät und wird
     in dieser Sitzung erst wieder versucht, wenn er sich geändert hat. Die übrigen Abende laufen weiter.
7. **Spieler löschen**, erst jetzt und nie, solange ein Abend auf dem Gerät den Spieler nennt: Vom Server als
   gelöscht gemeldet → lokal löschen; wird er gebraucht, bleibt er, verliert die Basis und geht im nächsten
   Durchgang als neu wieder hoch. Lokal gelöscht (Basis da, Spieler weg) → `save_player(…, p_deleted = true)`;
   wird er inzwischen gebraucht oder lehnt der Server ab, kommt er aus der Basis zurück.
8. `cursor`: der beim Lesen des Kopfes gesehene `rev`, erhöht um die eigenen Änderungen, solange deren `rev`
   lückenlos anschließt (dann hat niemand dazwischen geschrieben). Schließt ein `rev` nicht an, wurde ein
   Hochladen abgelehnt oder ist in Schritt 4 oder 7 etwas für den nächsten Durchgang entstanden, folgt der zweite
   Durchgang. Ein eingetragenes Spiel kostet so zwei Anfragen (Kopf und `save_evening`).

Ergebnis: `Synced(pulled, pushed, pending, unreadable, refused, notices)`, `Unchanged`, `NotLinked`, `Detached`, `SignedOut`
(Sitzung ungültig), `Offline` (keine Verbindung), `Failed` (Server antwortet mit Fehler, zum Beispiel pausiert).
`pendingCount()` zählt geänderte und gelöschte Abende und Spieler sowie ein geändertes Regelwerk. `unreadable` ist
die Zahl der gemerkten unlesbaren Abende, `refused` die Zahl der Abende, die der Server in dieser Sitzung abgelehnt
hat und die seitdem unverändert auf dem Gerät liegen (beide gelten also auch dann, wenn dieser Abgleich sie nicht
angefasst hat). Was der Server abgelehnt hat (Spieler, Abende, Regelwerk), gilt nur für die Runde, die es abgelehnt
hat: Nach dem Wechsel der Runde wird alles neu versucht.

Bricht ein Abgleich mittendrin ab, ist nichts verloren: `cursor` steht dann noch auf dem alten Wert, das Gelesene
kommt noch einmal und ändert nichts. Bekannte Grenze: Geht die Antwort auf ein Hochladen verloren und löscht ein
anderes Gerät vor dem nächsten Abgleich einen dabei neu angelegten Eintrag, taucht dieser Eintrag einmal wieder auf
(das Gerät kann nicht wissen, dass er schon auf dem Server war; im Zweifel bleibt ein Spiel lieber erhalten).

Ausgelöst wird: beim Öffnen der App, 0,5 Sekunden nach jeder lokalen Änderung, alle 4 Sekunden im Vordergrund
(`quick`, solange auf dem Gerät nichts wartet), bei Fehlern mit wachsendem Abstand (4, 8, 16, 32, 60 Sekunden).
Android zusätzlich über WorkManager (mit Netz), damit Wartendes auch nach dem Schließen ankommt; Web bei `online`
und wenn die App wieder sichtbar wird.

### 8.7 Verbinden und Trennen

Umgesetzt in `RoundConnection` (`create`, `join`, `use`, `claim`, `leave`, `disconnect`, `hasOwnData`) und
`RoundNames` (Vorgabe und Vergleich der Namen von Runden).

- **Runde anlegen:** Vorbelegte Spieler (`spieler-1` bis `spieler-4`), die noch „Spieler N“ heißen und in keinem
  Abend vorkommen, werden lokal entfernt. `create_round`, `RoundLink` mit `cursor = 0` ohne Basen, dann Abgleich:
  Alles Lokale geht als neu hoch. Hat das Konto schon eine eigene, noch leere Runde dieses Namens (`my_rounds`:
  selbst angelegt, ein Mitglied, `rev = 1`), wird sie verwendet statt eine zweite anzulegen: Sie stammt von einem
  Versuch, dessen Antwort verloren ging. Ist das Gerät schon mit einer Runde verbunden, gilt stattdessen „Neue Runde
  anlegen, während das Gerät verbunden ist“ (unten).
- **Eindeutige Namen** (seit dem 21.11.2026): Ein Konto hat keine zwei Runden desselben Namens. Verglichen wird wie
  auf dem Server: Folgen von Leer- und Steuerzeichen werden zu einem Leerzeichen, außen beschnitten, ohne Groß/Klein
  (`RoundNames.same`; das gilt genau für ASCII, bei anderen Leer- und Sonderzeichen entscheidet der Server). Vor
  `create_round` prüft `create` gegen `my_rounds` (nach der Suche nach der eigenen leeren Runde oben) und meldet
  `name_taken`; der Server prüft dasselbe. Eine eigene, noch leere Runde (`RoundNames.reusable`: selbst angelegt, ein
  Mitglied, `rev = 1`) blockiert ihren Namen nicht, denn das Anlegen nähme sie wieder; die verbundene Runde blockiert
  ihn immer und wird nie wiederverwendet (`RoundNames.blocking`). Genauso prüft die Oberfläche vorab und bildet ihre
  Vorgabe im Feld „Name der Runde“: „Schafkopfrunde“, ist der Name schon vergeben, die erste freie Fassung von
  „Schafkopfrunde 2“, „Schafkopfrunde 3“ … (`RoundNames.suggest`). Durch Beitreten kann ein Konto trotzdem zwei Runden
  desselben Namens haben (angelegt haben sie verschiedene Leute); Listen nennen deshalb die Mitglieder (8.9).
- **Einer Runde beitreten / eine Runde des Kontos auf diesem Gerät verwenden:** Hat das Gerät Abende oder
  umbenannte Spieler, wird nachgefragt („… werden durch die Daten der Runde ersetzt“). Dann zuerst den Kopf der
  Runde lesen: Antwortet der Server nicht, bleibt das Gerät, wie es ist (Fehler `offline` oder `server`); gibt es
  die Runde für dieses Konto nicht, `not_member`. Erst danach Verbindung und Basen löschen, lokale Abende und
  Spieler löschen, `RoundLink` mit `cursor = 0`, Abgleich. (Ohne diese Reihenfolge bliebe ohne Netz ein leeres,
  verbundenes Gerät zurück; und mit Basen sähe das Leeren aus wie Löschen.)
- **Das bin ich:** Solange `playerId` fehlt, fragt die App nach: einen Spieler ohne Besitzer wählen oder „Ich bin
  neu“, dann den eigenen Namen eingeben und bestätigen („lässt sich danach nicht mehr ändern“) → `claim_player`.
- **Abmelden / Runde verlassen:** `RoundLink` und Basen löschen, die Daten bleiben als örtliche Kopie auf dem Gerät.
  Wartende Änderungen gehen dabei verloren (Rückfrage, wenn `pendingCount() > 0`).
- **Runde wechseln** (seit dem 21.11.2026; `use` mit einer anderen Runde, während das Gerät verbunden ist). Die
  Abende der bisherigen Runde bleiben auf dem Server; zurück geht es auf demselben Weg. Die Rückfrage „Daten dieses
  Geräts ersetzen?“ entfällt (die Daten sind ja in der bisherigen Runde). Ist die Zielrunde die verbundene, wird nur
  abgeglichen. Ablauf:
  1. *Vor der Rückfrage* gleicht die Oberfläche vollständig ab (Android `RoundCoordinator.prepareSwitch`) und merkt
     sich `SwitchFrom(roundId, acceptedLoss)`: die verbundene Runde und wie viel danach noch wartet
     (`pendingCount()`, etwa ein Abend, den der Server nicht annimmt; das ginge beim Wechseln verloren, die Rückfrage
     nennt die Zahl). Scheitert der Abgleich, kommt statt der Rückfrage der Fehler; bei `Detached` die Meldung.
  2. *Nach der Bestätigung* (`use(round, userId, from)`): Kopf der Zielrunde lesen (sonst `not_member`, `offline` …;
     das Gerät bleibt, wie es ist). Dann in einem Zug unter der Sperre des Abgleichs (`RoundSync.syncThen`): noch
     einmal vollständig abgleichen, damit auch ein eben eingetragenes Spiel oben ist (scheitert das: Fehler, nichts
     ändert sich; `Detached`: nicht wechseln, Ergebnis `Detached`, die Daten bleiben als Kopie); hängt das Gerät
     nicht mehr an `from.roundId` oder wartet mehr als `from.acceptedLoss`, nicht wechseln (Fehler
     `CHANGED_MEANWHILE`, kein Code des Servers); sonst leeren (Verbindung und Basen, dann Abende und Spieler) und
     verbinden. Dieser Zug läuft ohne Abbruch zu Ende, auch wenn die Oberfläche ihn abbricht (`NonCancellable`);
     danach der Abgleich der neuen Runde. Ohne `from` gelten die verbundene Runde beim Aufruf und `acceptedLoss = 0`.
  Ohne verbundene Runde („verwenden“, „beitreten“ nach „Daten dieses Geräts ersetzen?“) ist `from` =
  `SwitchFrom(null)`: Hängt das Gerät inzwischen an einer Runde, wird ebenso nicht gewechselt.
- **Einer weiteren Runde beitreten** (`join`, während das Gerät verbunden ist): erst `invite_info`; gehört die
  Einladung zur verbundenen Runde selbst, wird nur abgeglichen. Sonst `join_round`, dann wie „Runde wechseln“ ab
  Schritt 2. Die gemerkte Einladung ist danach erledigt, außer der Wechsel endete mit `Detached` (dann bleibt die
  Einladungskarte für einen neuen Versuch, jetzt ohne verbundene Runde).
- **Neue Runde anlegen, während das Gerät verbunden ist** (`create`): Die neue Runde beginnt leer. Prüfung des
  Namens, `create_round` (bzw. die eigene leere Runde dieses Namens), dann wie „Runde wechseln“ ab dem Zug unter der
  Sperre: abgleichen, prüfen, leeren und mit der neuen Runde verbinden. Die Abende der bisherigen Runde bleiben dort.
  Scheitert der Zug, bleibt die neue Runde leer auf dem Server; ein neuer Versuch mit demselben Namen nimmt sie wieder.
- Bekannte Grenze: Wird die App mitten im Leeren beendet (nicht nur der Bildschirm verlassen), bleibt das Gerät ohne
  Runde mit einem Teil der Daten als Kopie; auf dem Server fehlt nichts.
- Mit verbundener Runde legt die App keine vorbelegten Spieler mehr an.

### 8.8 Kotlin und Web

- `:domain`, Paket `domain.round`: Modelle, `RoundApi` und `RoundStore` (Ports), `EveningMerge`, `DuplicateCheck`,
  `InviteLinks`, `RoundSync`, `RoundConnection`, `RoundNames`, dazu `InMemoryRoundStore` und `InMemoryRoundServer` (ein Server im
  Speicher nach 8.2 und 8.3). Tests mit mehreren nachgestellten Geräten, Funklöchern, verlorenen Antworten und
  Zufallsläufen (`RoundSimulationTest`).
- `:data`, Paket `data.round`: `SupabaseAuthApi` (wie DrinkWithMe `AuthApi`: `authorize`, `token?grant_type=pkce`,
  `token?grant_type=refresh_token`, `logout?scope=local`), `SupabaseRoundApi` (PostgREST und Funktionen aus 8.3).
- `:database`: Room-Version 2 mit `round_link`, `evening_bases`, `player_bases` (`RoomRoundStore`), Migration 1 → 2.
- `:app`: `app.round` (Sitzung verschlüsselt über `EncryptedValues`, Rückkehr aus dem Browser in `MainActivity`
  mit `launchMode="singleTask"`, Abgleich im Vordergrund und per WorkManager), Bildschirm „Gemeinsame Runden“
  (`Screen.Round`), Hinweise und Runden-Auswahl auf dem Start-Bildschirm, Hinweise im Abend.
- Web: `web/src/core/round` (Port von `EveningMerge`, `DuplicateCheck`, `InviteLinks`, `RoundSync`, `RoundConnection`,
  `RoundNames` mit Golden-Tests
  aus `WebGoldenTest`), `web/src/round` (Supabase-Zugriff, `RoundStore` in IndexedDB), Seiten `#/runde` und
  `#/einladung/<token>`; Anmeldung mit `signInWithOAuth` (PKCE), Rückkehr auf die Start-Adresse. Weil der Browser
  anders speichert als Room, gilt dort zusätzlich:
  - Der Abgleich arbeitet nur mit Gespeichertem: Bevor er einen Abend liest oder ersetzt oder eine Basis setzt, ist
    alles in IndexedDB angekommen; scheitert das Speichern, bricht er ab. Eine Basis ist so nie neuer als das Gerät.
  - Was sich auf dem Gerät nicht lesen lässt (ein Abend, die Spielerliste, die Einstellungen), gilt nie als gelöscht
    oder leer: Basen unlesbarer Abende bleiben unberührt; ist die Spielerliste oder sind die Einstellungen unlesbar,
    ruht der Abgleich (Statuszeile wie bei „der Browser speichert nicht“).
  - Höchstens ein Abgleich gleichzeitig über alle Fenster (`navigator.locks`, wo es fehlt: wie bisher je Fenster;
    auf die Sperre wartet ein Fenster höchstens 15 Sekunden, dann fällt dieser Versuch aus);
    vor jedem Abgleich liest er den Gerätezustand frisch aus IndexedDB; Änderungen meldet ein Fenster den anderen als
    Ereignis (`BroadcastChannel`), damit keines mit einem veralteten Stand schreibt.
  - Einlösen der Anmeldung mit Zeitlimit (20 Sekunden); danach gilt es als „keine Verbindung“.
  - Scheitert eine Aktion (Anlegen, Beitreten …) am Speicher des Browsers, zeigt sie den Text der Statuszeile
    „Speichern auf diesem Gerät gescheitert – bitte die App neu laden“. Bekannte Grenze: Bearbeitet man denselben
    Abend gleichzeitig in zwei Fenstern desselben Geräts, kann dort eine Eingabe verloren gehen.

### 8.9 Oberfläche (Android-App und Web-App gleich, Texte wörtlich)

**Einstieg:** Auf dem Start-Bildschirm und in den Einstellungen eine Zeile „Gemeinsame Runden“ (bis zum 21.11.2026
„Gemeinsame Runde“); Tippen öffnet den Bildschirm „Gemeinsame Runden“. Ohne Runde mit dem Untertitel „Alle tragen vom
eigenen Handy ein“, mit Runde darunter „Runde: ‹Name›“ und die Statuszeile. Steht auf dem Start-Bildschirm die
Runden-Auswahl, entfällt dort „Runde: ‹Name›“ (die Auswahl zeigt den Namen).

**Runden-Auswahl auf dem Start-Bildschirm** (seit dem 21.11.2026, Wunsch des Nutzers): In der Zeile „Gemeinsame
Runden“, unter Überschrift und Statuszeile, eine Auswahlliste mit der Beschriftung „Runde“; nur die Überschrift mit der
Statuszeile öffnet den Bildschirm. Die Auswahl steht da, wenn das Gerät mit einer Runde verbunden ist, keine neue
Anmeldung nötig ist (`needsSignIn` gilt nicht), die Runden des Kontos gelesen sind und es außer der verbundenen
mindestens eine weitere gibt. Einträge: die Runden aus `my_rounds` in deren Reihenfolge; fehlt die verbundene darin,
steht sie vorn. Ausgewählt ist die verbundene. Jeder Eintrag heißt wie die Runde; haben zwei Einträge denselben Namen
(`RoundNames.same`), steht bei beiden dahinter „ (‹Mitglieder›)“: die `member_names` mit „, “ getrennt, ohne Namen
„‹n› Mitglieder“ (bei 1: „1 Mitglied“). Wer eine andere Runde wählt, bekommt die „Rückfrage vor dem Wechseln“
(unten); bis zum Wechsel zeigt die Auswahl weiter die verbundene Runde. Solange die App vorher abgleicht oder wechselt,
steht über allem „Einen Moment …“, und nichts lässt sich bedienen, auch „Zurück“ nicht (sonst ließe sich mitten im
Wechsel ein Spiel in die Runde eintragen, die das Gerät gerade verlässt). Web: Die Zurück-Taste des Browsers lässt sich
nicht sperren; „Einen Moment …“ steht deshalb über der ganzen App (Zustand in der Steuerung, `RoundState.switching`)
und bleibt auch auf dem nächsten Bildschirm stehen, bis der Wechsel fertig ist; abbrechen lässt sich ein Wechsel dort
ohnehin nicht. Fehler (Texte wie auf dem Bildschirm) und die
Meldung nach `Detached` stehen unter der Auswahl, bis man sie mit „OK“ wegtippt; andere Meldungen der Runde gehören auf
den Bildschirm „Gemeinsame Runden“. Gelesen werden die Runden, wenn der Start-Bildschirm
erscheint und jemand angemeldet ist, sowie nach jedem Anlegen, Beitreten, Wechseln und Verlassen. Scheitert das
Lesen, bleibt die zuletzt gelesene Liste; gab es noch keine, fehlt die Auswahl (ohne Fehlertext).

**Rückfrage vor dem Wechseln** (Start-Bildschirm und „Gemeinsame Runden“, nur mit verbundener Runde): Vorher gleicht
die App vollständig ab (Knöpfe gesperrt, „Einen Moment …“). Scheitert das, kommt statt der Rückfrage der Fehlertext;
gibt es die verbundene Runde nicht mehr, die Meldung nach `Detached`. Sonst je nach Anlass:

| Anlass | Titel | Erster Satz | Knopf |
|---|---|---|---|
| eine andere Runde wählen | „Zur Runde ‹Ziel› wechseln?“ | „Auf diesem Gerät stehen dann die Abende und Spieler von ‹Ziel›.“ | „Wechseln“ |
| einer weiteren Runde beitreten | „Der Runde ‹Ziel› beitreten?“ | „Auf diesem Gerät stehen dann die Abende und Spieler von ‹Ziel›.“ | „Beitreten“ |
| neue Runde anlegen | „Neue Runde ‹Ziel› anlegen?“ | „Auf diesem Gerät beginnt dann die neue, leere Runde.“ | „Anlegen“ |

Danach immer „Die Abende von ‹bisherige Runde› bleiben dort; du kannst jederzeit zurückwechseln.“ Wartet nach dem
Abgleich noch etwas, zusätzlich: „‹n› Änderungen sind noch nicht hochgeladen und gehen dabei verloren.“ (bei 1:
„1 Änderung ist noch nicht hochgeladen und geht dabei verloren.“) Android, wenn die automatische Sicherung
eingeschaltet ist, zusätzlich: „Die automatische Sicherung wird danach mit den Daten der Runde überschrieben.“ Zweiter
Knopf „Abbrechen“. Auch auf dem Bildschirm „Gemeinsame Runden“ steht, solange ein Wechsel vorbereitet wird oder läuft,
„Einen Moment …“ über allem. Hat sich das Gerät seit der Rückfrage geändert (`CHANGED_MEANWHILE`, 8.7), wird nicht
gewechselt, und es steht da: „Inzwischen hat sich auf diesem Gerät etwas geändert. Bitte noch einmal versuchen.“ ‹Ziel› beim Beitreten
ist der Name aus `invite_info`. Vor der Rückfrage zum Anlegen prüft die App den Namen (Fehlertexte unten), vor der
zum Beitreten die Einladung (`invite_info`); gehört sie zur verbundenen Runde, kommt statt der Rückfrage die Meldung
„Du bist schon in dieser Runde.“, und die Einladung wird vergessen.

**Abende auf dem Start-Bildschirm:** Ist das Gerät mit einer Runde verbunden, trägt jede Karte eines Abends (auch
„Abend läuft“) unter dem Titel die Marke „Runde: ‹Name›“ (eine Zeile, zu Lange endet mit „…“, umrandet, nicht nur
über Farbe). Ein Gerät hängt an höchstens einer Runde, und alle Abende darauf gehören zu ihr (8.1, „Eine Runde je
Gerät“); ohne Runde gibt es keine Marke. Seit dem 21.11.2026 (Wunsch des Nutzers, nachdem er die Runde gewechselt
hatte).

**Statuszeile** (auch als Beschreibung des Wolken-Symbols in der Kopfzeile eines Abends, dort mit „Gemeinsame
Runde: “ davor; Tippen öffnet „Gemeinsame Runden“). Es gilt die erste zutreffende Zeile:

| Lage | Text |
|---|---|
| Anmeldung abgelaufen | „Anmeldung abgelaufen – bitte neu anmelden“ |
| Abende, die diese Version nicht lesen kann | „‹n› Abende kann diese Version nicht lesen – bitte die App aktualisieren“ (bei 1: „1 Abend kann …“) |
| Abende, die der Server nicht annimmt | „‹n› Abende nimmt der Server nicht an“ (bei 1: „1 Abend nimmt der Server nicht an“) |
| keine Verbindung | „Kein Netz – ‹n› Änderungen warten“ (bei 1: „… 1 Änderung wartet“, bei 0: „Kein Netz“) |
| nur Web: der Browser speichert nicht (IndexedDB) | „Speichern auf diesem Gerät gescheitert – bitte die App neu laden“ |
| Server antwortet mit Fehler | „Server nicht erreichbar – ‹n› Änderungen warten“ (bei 0: „Server nicht erreichbar“) |
| es wartet etwas | „‹n› Änderungen warten“ (bei 1: „1 Änderung wartet“) |
| sonst | „Abgeglichen“ |

**Bildschirm „Gemeinsame Runden“**, je nach Lage:

- *Kein Server eingerichtet:* „Der Server ist noch nicht eingerichtet.“ – „Sobald er eingerichtet ist, können alle
  vom eigenen Handy eintragen.“
- *Nicht angemeldet:* Überschrift „Gemeinsam eintragen“. „Alle in der Runde tragen vom eigenen Handy ein und sehen
  denselben Stand.“ – „Namen, Abende und Beträge der Runde liegen dafür auf einem Server in Frankfurt (Supabase).
  Zum Anmelden brauchst du ein Google-Konto.“ Knopf „Mit Google anmelden“. Wartet eine Einladung: „Du bist
  eingeladen. Melde dich an, um beizutreten.“
- *Angemeldet, ohne Runde:* „Angemeldet als ‹E-Mail›“ (ohne bekannte Adresse nur „Angemeldet“). Wartet eine
  Einladung: Karte „Einladung in die Runde ‹Name›“ (‹n› Mitglieder; solange der Name noch geladen wird, „…“), Knopf
  „Beitreten“, darunter „Einladung verwerfen“. Hat das Konto Runden: „Deine Runden“, je Runde ‹Name› und
  „‹n› Mitglieder“ (bei 1: „1 Mitglied“), dahinter „: ‹Namen›“, wenn `member_names` nicht leer ist (mit „, “
  getrennt), Knöpfe „Auf diesem Gerät verwenden“ und „Verlassen“ (Rückfrage „‹Name› verlassen?“ – „Du gehörst
  danach nicht mehr zu dieser Runde. Auf diesem Gerät ändert sich nichts.“; ist das Konto das einzige Mitglied,
  zusätzlich „Du bist das letzte Mitglied: Die Runde wird mit allen Abenden auf dem Server gelöscht.“; Knöpfe
  „Verlassen“, „Abbrechen“). Ließen sich die Runden nicht laden: „Deine Runden ließen sich nicht laden.“ mit dem
  Knopf „Erneut versuchen“ (sonst sähe es auf einem neuen Handy aus, als gäbe es keine). „Neue Runde anlegen“: Feld
  „Name der Runde“ (Vorgabe nach 8.7, „Eindeutige Namen“), Hinweis „Alle Abende und Spieler dieses Geräts kommen mit
  in die Runde.“, Knopf „Runde anlegen“. „Einladung einlösen“: Feld „Link oder Code“, Knopf „Beitreten“. Unten „Abmelden“
  (Rückfrage „Abmelden?“ – „Dieses Gerät wird abgemeldet.“).
- *Rückfrage vor dem Beitreten oder Verwenden*, wenn `hasOwnData`: „Daten dieses Geräts ersetzen?“ – „Auf diesem
  Gerät liegen ‹n› Abende. Sie werden durch die Daten der Runde ersetzt. Sichere sie vorher, wenn du sie behalten
  willst.“ (bei 1: „Auf diesem Gerät liegt 1 Abend. Er wird durch die Daten der Runde ersetzt. Sichere ihn vorher,
  wenn du ihn behalten willst.“; ohne Abende: „Die Spieler dieses Geräts werden durch die der Runde ersetzt.“)
  Knöpfe „Ersetzen“, „Zur Sicherung“, „Abbrechen“. Android, wenn die automatische Sicherung eingeschaltet ist,
  zusätzlich: „Die automatische Sicherung wird danach mit den Daten der Runde überschrieben.“
- *Verbunden, „Das bin ich“ steht aus:* Karte „Wer bist du?“ mit den Spielern ohne Besitzer (nicht archiviert) und
  „Ich bin neu“ zur Auswahl, Feld „Dein Name“ (vorbelegt mit dem Namen des gewählten Spielers, außer er heißt noch
  „Spieler ‹N›“), Hinweis „Dein Name lässt sich danach nicht mehr ändern.“, Knopf „Das bin ich“. Rückfrage: „Als
  ‹Name› festlegen?“ – „Der Name lässt sich danach nicht mehr ändern.“ Knöpfe „Festlegen“, „Abbrechen“.
- *Verbunden:* ‹Name der Runde›, Statuszeile, Knopf „Jetzt abgleichen“. „Mitglieder“: je Mitglied der Name seines
  Spielers, das eigene mit „(du)“, ohne Spieler „Noch ohne Namen“. Knopf „Einladen“: erzeugt den Link und gibt ihn
  weiter (Android: Teilen; Web: Teilen oder Kopieren) mit dem Text „Komm in unsere Schafkopfrunde ‹Name›: ‹Link›“;
  darunter „Der Link gilt 14 Tage.“ (Ein Link, der jünger als 13 Tage ist, wird wieder angeboten, siehe 8.4.)
  Seit dem 21.11.2026 außerdem (wie die Rückfragen in „Rückfrage vor dem Wechseln“ oben): Wartet eine Einladung
  (geöffneter Link), steht ganz oben die Karte „Einladung in die Runde ‹Name›“ wie ohne Runde; „Beitreten“ führt zur
  Rückfrage „Der Runde ‹Ziel› beitreten?“. Unter „Einladen“: „Deine anderen Runden“, sobald sie gelesen sind und es
  welche gibt (je Runde wie bei „Deine Runden“, aber mit den Knöpfen „Wechseln“ und „Verlassen“); ließen sie sich nicht
  laden, „Deine Runden ließen sich nicht laden.“ mit „Erneut versuchen“. „Neue Runde anlegen“: Feld „Name der Runde“
  (Vorgabe nach 8.7; was man selbst getippt hat, bleibt, bis dahin folgt das Feld der Vorgabe), Hinweis „Die neue Runde
  beginnt leer. Die Abende von ‹Name der Runde› bleiben dort.“, Knopf „Runde anlegen“. „Einladung einlösen“: Feld „Link oder Code“, Knopf „Beitreten“. Unten
  „Runde verlassen“ (Rückfrage „Runde verlassen?“ – „Die Daten bleiben als Kopie auf diesem Gerät. Dein Name bleibt
  in der Runde.“; ist das Konto das einzige Mitglied, stattdessen „Du bist das letzte Mitglied: Die Runde wird mit
  allen Abenden auf dem Server gelöscht. Auf diesem Gerät bleiben sie als Kopie.“) und „Abmelden“ (Rückfrage
  „Abmelden?“ – „Dieses Gerät wird von der Runde getrennt. Die Daten bleiben als Kopie hier.“). Wartet noch etwas,
  steht in beiden Rückfragen
  zusätzlich: „‹n› Änderungen sind noch nicht hochgeladen und kommen nicht mehr in der Runde an.“ (bei 1: „1
  Änderung ist noch nicht hochgeladen und kommt nicht mehr in der Runde an.“)
- *Verbunden, Anmeldung abgelaufen:* statt „Jetzt abgleichen“, „Wer bist du?“, „Einladen“, der Einladungskarte,
  „Deine anderen Runden“, „Neue Runde anlegen“, „Einladung einlösen“ und „Runde verlassen“ nur der Knopf „Mit Google
  anmelden“; Mitglieder und „Abmelden“ bleiben.
- Solange eine Aktion läuft, sind die Knöpfe gesperrt, und unten steht „Einen Moment …“. Das gilt auch, während die
  Anmeldung nach der Rückkehr aus dem Browser eingelöst wird.

**Meldungen** (bleiben stehen, bis man sie mit „OK“ wegtippt): Anmeldung gescheitert „Die Anmeldung hat nicht
geklappt. Bitte noch einmal versuchen.“; im Browser abgelehnt (`access_denied`) „Die Anmeldung wurde abgebrochen.“;
mit einem anderen Konto angemeldet als dem der verbundenen Runde: Das Konto wird gleich wieder abgemeldet, die Runde
bleibt verbunden (was noch wartet, geht nicht verloren), und es steht da „Diese Runde gehört zu einem anderen
Google-Konto. Melde dich mit dem Konto an, mit dem du der Runde beigetreten bist.“ (wer das Gerät wirklich trennen
will, nimmt „Abmelden“); nach `Detached` „Die Runde gibt es nicht mehr, oder du gehörst nicht mehr dazu. Die Daten
bleiben als Kopie auf diesem Gerät.“; ein Einladungslink ohne gültigen Code „Das ist kein gültiger Einladungslink.“;
nur Android, wenn kein Browser da ist: „Für die Anmeldung braucht es einen Browser auf dem Handy.“ Eine geglückte
Anmeldung räumt ältere Meldungen zur Anmeldung weg.

**Fehlertexte:** `invalid_invite` „Die Einladung ist abgelaufen oder ungültig.“; kein Code im eingefügten Text „Das
ist kein gültiger Einladungslink.“; `name_taken` „Den Namen gibt es in der Runde schon.“ (beim Anlegen einer Runde:
„Du hast schon eine Runde mit diesem Namen.“); `invalid_name` „Bitte
einen Namen mit 1 bis 24 Zeichen eingeben.“ (Runde: „… 1 bis 40 Zeichen …“); `player_taken` „Diesen Spieler hat
gerade jemand anders gewählt.“; `already_claimed` „Du hast schon einen Namen in dieser Runde.“; `limit_reached`
„Mehr geht nicht: Die Grenze für Runden, Mitglieder oder Einladungen ist erreicht.“; keine Verbindung „Keine
Verbindung. Bitte später noch einmal versuchen.“; sonst „Das hat nicht geklappt. Bitte später noch einmal
versuchen.“

**Hinweise aus dem Abgleich** (`SyncNotice`, auf dem Bildschirm „Gemeinsame Runden“ unter der Überschrift
„Hinweise“, mit dem Knopf „Hinweise ausblenden“):
`name_locked` „‹nowName› hat den Namen selbst festgelegt. Er bleibt.“; `name_taken` ohne `nowName` „Den Namen
‹name› gibt es in der Runde schon. Der neue Spieler wurde nicht angelegt.“; `name_taken` mit `nowName` „Den Namen
‹name› gibt es in der Runde schon. Der Spieler heißt jetzt ‹nowName›.“; `player_owned` „‹name› gehört zu einem
Mitglied und lässt sich nicht löschen.“; `limit_reached` „Die Runde hat schon 40 Spieler. ‹name› wurde nicht
hochgeladen.“; `invalid_name` „Der Name ‹name› ist nicht erlaubt.“

**Abend:** Mit Runde und laufendem Abend steht über der Eingabe, wer gibt: ist es der eigene Spieler
(`RoundLink.playerId == EveningState.nextDealer`), „Du gibst – trag dieses Spiel ein.“, sonst „‹Geber› gibt und trägt
ein.“ Eintragen kann trotzdem jeder. Spiele aus `DuplicateCheck.suspects` tragen in der Liste die Markierung
„Doppelt eingetragen?“ (als Text, nicht nur als Farbe). Die Rückfrage „Abend löschen?“ sagt mit Runde zusätzlich:
„Der Abend wird für alle in der Runde gelöscht.“

**Sicherung einlesen** (mit Runde): Über der Zusammenfassung steht „Dieses Gerät gehört zu einer gemeinsamen Runde.
Was du einliest, erscheint bei allen.“ Die Auswahl „Spieler wie in der Sicherung benennen“ entfällt dann (die Namen
kommen aus der Runde).

**Spieler:** Ein fester Name (`nameLocked`) lässt sich nicht bearbeiten, darunter steht „Name selbst festgelegt“;
nur der Ersteller der Runde darf ihn korrigieren. Löschen lassen sich nur Spieler ohne Besitzer; sonst steht dort
„Dieser Spieler gehört zu einem Mitglied der Runde und lässt sich nicht löschen.“

**Einladungsseite der Web-App** (`#/einladung/‹Code›`): „Einladung in eine Schafkopfrunde“, darunter der Code und
der Knopf „Code kopieren“ (danach „Code kopiert“; klappt das Kopieren nicht: „Das Kopieren hat nicht geklappt. Bitte
den Code von Hand kopieren.“). Hervorgehoben ist auf dem iPhone im Browser „Code kopieren“, auf Android „In der
Android-App öffnen“. Auf einem iPhone, das die Seite nicht als App vom Home-Bildschirm
zeigt (Links aus Nachrichten öffnen sich in Safari, und die App vom Home-Bildschirm hat einen eigenen Speicher):
„Benutzt du den Schafkopf Tracker vom Home-Bildschirm? Dann kopiere den Code, öffne die App über ihr Symbol und füge
ihn unter „Gemeinsame Runden“ → „Einladung einlösen“ ein.“ Der Knopf „In der Android-App öffnen“ nur auf Android;
„Hier beitreten“ (weiter nach `#/runde`, der Code wird gemerkt) immer. Ist dieses Gerät schon mit einer Runde
verbunden, steht darüber „Dieses Gerät ist schon mit der Runde ‹Name› verbunden. Du kannst trotzdem beitreten und dann
zwischen den Runden wechseln.“ (bis zum 21.11.2026 gab es dann nur „Zur gemeinsamen Runde“). Ohne gültigen Code: „Das
ist kein gültiger Einladungslink.“
