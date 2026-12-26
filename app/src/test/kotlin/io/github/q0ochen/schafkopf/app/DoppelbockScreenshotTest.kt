package io.github.q0ochen.schafkopf.app

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.core.app.ApplicationProvider
import com.github.takahirom.roborazzi.captureRoboImage
import io.github.q0ochen.schafkopf.app.ui.TestEvenings
import io.github.q0ochen.schafkopf.app.ui.board.BoardScreen
import io.github.q0ochen.schafkopf.app.ui.gameform.GameFormScreen
import io.github.q0ochen.schafkopf.app.ui.navigation.Navigator
import io.github.q0ochen.schafkopf.app.ui.settings.RulesScreen
import io.github.q0ochen.schafkopf.app.ui.theme.SchafkopfTheme
import io.github.q0ochen.schafkopf.app.ui.waitForText
import io.github.q0ochen.schafkopf.domain.evening.BockReason
import io.github.q0ochen.schafkopf.domain.evening.BockTriggerEntry
import io.github.q0ochen.schafkopf.domain.evening.Evening
import io.github.q0ochen.schafkopf.domain.evening.GameEntry
import io.github.q0ochen.schafkopf.domain.model.EntryId
import io.github.q0ochen.schafkopf.domain.model.EveningId
import io.github.q0ochen.schafkopf.domain.model.ThemeMode
import io.github.q0ochen.schafkopf.domain.ports.EveningRepository
import io.github.q0ochen.schafkopf.domain.ports.PlayerRepository
import io.github.q0ochen.schafkopf.domain.rules.BockStacking
import io.github.q0ochen.schafkopf.domain.rules.GameType
import io.github.q0ochen.schafkopf.domain.rules.RuleSet
import io.github.q0ochen.schafkopf.domain.rules.Suit
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.koin.core.context.GlobalContext
import org.koin.core.context.stopKoin
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.time.Instant

/**
 * Doppelbock (docs/ARCHITEKTUR.md, 4.6): Überschneiden sich zwei Bockrunden, zählt jedes Spiel vierfach. Die Abendansicht
 * sagt, wie lange noch, der Dialog „Bockrunde auslösen“, was mit einer weiteren passiert, „Spiel eintragen“ belegt den
 * Schalter als Doppelbock vor. Bildschirmfotos 72 bis 75.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], application = TestSchafkopfApp::class)
class DoppelbockScreenshotTest {

    @get:Rule
    val compose = createComposeRule()

    private val start: Instant = Instant.parse("2026-12-26T18:00:00Z")

    @After
    fun stopDependencyInjection() = stopKoin()

    private fun rufspiel(id: String) = GameEntry(
        EntryId(id), start, GameType.RUFSPIEL, Suit.EICHEL,
        declarer = TestEvenings.anna, partner = TestEvenings.cilli, declarerWon = true,
    )

    private fun sixNixer(id: String, thrownIn: Boolean) =
        BockTriggerEntry(EntryId(id), start, BockReason.SECHS_NIXER, player = TestEvenings.bert, handThrownIn = thrownIn)

    /**
     * Ein Spiel, dann sechs Nixer (Blatt zusammengeworfen) und zwei Bockspiele; mit [secondTrigger] noch einmal sechs
     * Nixer. Mit Doppelbock zählen danach die nächsten zwei Spiele vierfach und die zwei danach doppelt.
     */
    private fun seed(rules: RuleSet = RuleSet.standard(), secondTrigger: Boolean = true) = runBlocking {
        ApplicationProvider.getApplicationContext<TestSchafkopfApp>()
        val koin = GlobalContext.get()
        TestEvenings.players.forEach { koin.get<PlayerRepository>().save(it) }
        koin.get<EveningRepository>().save(
            Evening(
                id = EveningId("abend-1"),
                startedAt = start,
                location = "Wirtshaus zur Post",
                seating = TestEvenings.seating,
                firstDealer = TestEvenings.anna,
                rules = rules,
                entries = listOfNotNull(
                    rufspiel("g1"),
                    sixNixer("b1", thrownIn = true),
                    rufspiel("g2"),
                    rufspiel("g3"),
                    sixNixer("b2", thrownIn = false).takeIf { secondTrigger },
                ),
            ),
        )
    }

    private fun show(ready: String, content: @Composable () -> Unit) {
        compose.setContent {
            SchafkopfTheme(ThemeMode.DARK) {
                Surface(modifier = Modifier.fillMaxSize()) { content() }
            }
        }
        compose.waitForIdle()
        compose.waitForText(ready)
        compose.waitForIdle()
    }

    private fun capture(name: String) {
        compose.waitForIdle()
        compose.onRoot().captureRoboImage("build/outputs/roborazzi/$name.png")
    }

    @Test
    fun doppelbock_in_der_abendansicht() {
        seed()
        show("Doppelbock: noch 2 Spiele, danach Bock: 2 Spiele") { BoardScreen("abend-1", Navigator()) }
        capture("72_doppelbock_abendansicht")

        // Läuft schon Doppelbock, sagt der Dialog, dass eine dritte Runde noch einmal verdoppelt.
        compose.onNodeWithText("6 Nixer – Bock").performClick()
        compose.waitForText("Wer hatte die 6 Nixer?")
        compose.onNodeWithText(
            "Es laufen schon 2 Bockrunden. Die neue beginnt sofort und verdoppelt noch einmal, solange sie sich " +
                "überschneiden. Ändern lässt sich das unter „Regeln dieses Abends“.",
        ).assertExists()
    }

    @Test
    fun der_dialog_sagt_was_eine_zweite_bockrunde_bewirkt_und_danach_laeuft_doppelbock() {
        seed(secondTrigger = false)
        show("Bock: noch 2 Spiele") { BoardScreen("abend-1", Navigator()) }

        compose.onNodeWithText("6 Nixer – Bock").performClick()
        compose.waitForText("Wer hatte die 6 Nixer?")
        compose.onNodeWithText(
            "Es läuft schon eine Bockrunde. Die neue beginnt sofort: Solange sich beide überschneiden, zählt jedes " +
                "Spiel vierfach (Doppelbock). Ändern lässt sich das unter „Regeln dieses Abends“.",
        ).assertExists()
        capture("73_doppelbock_dialog")

        compose.onNodeWithText("Bockrunde starten").performClick()
        compose.waitForText("Doppelbock: noch 2 Spiele, danach Bock: 2 Spiele")
    }

    @Test
    fun beim_eintragen_ist_doppelbock_vorbelegt() {
        seed()
        show("Wer spielt?") { GameFormScreen("abend-1", null, Navigator()) }
        compose.onNodeWithText("Doppelbock (zählt vierfach)", substring = true).performScrollTo().assertIsOn()
        compose.onNodeWithText("Vorbelegt, weil sich zwei Bockrunden überschneiden.", substring = true).assertExists()
        capture("74_doppelbock_eintragen")
    }

    @Test
    fun die_regeln_nennen_doppelbock_und_erklaeren_ihn() {
        seed()
        // Der Titel steht schon vor den Regeln da; erst mit „Bockrunde bei 6 Nixern“ sind sie geladen.
        show("Bockrunde bei 6 Nixern") { RulesScreen("abend-1", Navigator()) }
        compose.onNodeWithText("Doppelbock (×4)").performScrollTo().assertIsSelected()
        compose.onNodeWithText(
            "Die neue Bockrunde beginnt sofort. Solange sich beide überschneiden, zählt jedes Spiel vierfach.",
        ).performScrollTo().assertExists()
        capture("75_regeln_doppelbock")
    }

    @Test
    fun mit_anhaengen_gibt_es_keinen_doppelbock_und_der_dialog_sagt_das() {
        val standard = RuleSet.standard()
        seed(standard.copy(bock = standard.bock.copy(stacking = BockStacking.APPEND)))
        show("Bock: noch 6 Spiele") { BoardScreen("abend-1", Navigator()) }

        compose.onNodeWithText("6 Nixer – Bock").performClick()
        compose.waitForText("Wer hatte die 6 Nixer?")
        compose.onNodeWithText(
            "Es läuft schon eine Bockrunde. Die neue wird hinten angehängt (kein Doppelbock). Ändern lässt sich das " +
                "unter „Regeln dieses Abends“.",
        ).assertExists()
    }
}
