package io.github.q0ochen.schafkopf.app.ui.common

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import io.github.q0ochen.schafkopf.R
import io.github.q0ochen.schafkopf.domain.evening.BockStretch
import io.github.q0ochen.schafkopf.domain.rules.BockStacking

// Texte rund um Bock und Doppelbock, wörtlich wie in der Web-App (docs/ARCHITEKTUR.md, 4.6).

/** Name einer Bock-Stufe: „Bock“, „Doppelbock“ (zwei Bockrunden überschneiden sich), ab drei „Bock ×8“ und so weiter. */
@Composable
fun bockLevelLabel(exponent: Int): String = when {
    exponent <= 1 -> stringResource(R.string.bock_level_single)
    exponent == 2 -> stringResource(R.string.bock_level_double)
    else -> stringResource(R.string.bock_level_multi, 1 shl exponent)
}

/**
 * Die kommenden Bockspiele für die Statuszeile, zum Beispiel „Doppelbock: noch 2 Spiele, danach Bock: 2 Spiele“;
 * `null`, solange keine Bockrunde läuft.
 */
@Composable
fun bockOutlookText(outlook: List<BockStretch>): String? {
    if (outlook.isEmpty()) return null
    val parts = outlook.mapIndexed { index, stretch ->
        val label = bockLevelLabel(stretch.exponent)
        val plural = if (index == 0) R.plurals.board_status_bock else R.plurals.board_status_bock_then
        pluralStringResource(plural, stretch.games, label, stretch.games)
    }
    return parts.joinToString(", ")
}

/** Beschriftung des Bock-Schalters in „Spiel eintragen“ für die Stufe, die gerade für das Spiel gilt. */
@Composable
fun bockSwitchLabel(exponent: Int): String = when {
    exponent <= 1 -> stringResource(R.string.form_bock)
    exponent == 2 -> stringResource(R.string.form_bock_double)
    else -> stringResource(R.string.form_bock_multi, 1 shl exponent)
}

/** Warum der Bock-Schalter vorbelegt ist; [runningRounds] ist die Stufe laut Zähler (mindestens 1). */
@Composable
fun bockSwitchHint(runningRounds: Int): String = when {
    runningRounds <= 1 -> stringResource(R.string.form_bock_hint_counter)
    runningRounds == 2 -> stringResource(R.string.form_bock_hint_double)
    else -> stringResource(R.string.form_bock_hint_multi, runningRounds)
}

/**
 * Hinweis im Dialog „Bockrunde auslösen“, wenn schon [runningRounds] Bockrunden laufen: was nach den Regeln dieses
 * Abends mit der neuen passiert, und wo sich das ändern lässt. `null`, solange keine läuft.
 */
@Composable
fun bockTriggerNote(stacking: BockStacking, runningRounds: Int): String? {
    if (runningRounds <= 0) return null
    val what = when (stacking) {
        BockStacking.STACK ->
            if (runningRounds == 1) {
                stringResource(R.string.bock_dialog_running_stack)
            } else {
                stringResource(R.string.bock_dialog_running_stack_multi, runningRounds)
            }
        BockStacking.APPEND -> stringResource(R.string.bock_dialog_running_append)
        BockStacking.IGNORE -> stringResource(R.string.bock_dialog_running_ignore)
    }
    return what + " " + stringResource(R.string.bock_dialog_running_rules)
}
