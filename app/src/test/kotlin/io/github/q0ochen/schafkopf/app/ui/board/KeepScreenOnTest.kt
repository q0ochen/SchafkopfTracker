package io.github.q0ochen.schafkopf.app.ui.board

import android.view.View
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.core.app.ApplicationProvider
import io.github.q0ochen.schafkopf.app.TestSchafkopfApp
import io.github.q0ochen.schafkopf.app.ui.TestEvenings
import io.github.q0ochen.schafkopf.app.ui.editevening.EditEveningScreen
import io.github.q0ochen.schafkopf.app.ui.gameform.GameFormScreen
import io.github.q0ochen.schafkopf.app.ui.navigation.Navigator
import io.github.q0ochen.schafkopf.app.ui.theme.SchafkopfTheme
import io.github.q0ochen.schafkopf.app.ui.waitForText
import io.github.q0ochen.schafkopf.domain.model.ThemeMode
import io.github.q0ochen.schafkopf.domain.ports.EveningRepository
import io.github.q0ochen.schafkopf.domain.ports.PlayerRepository
import io.github.q0ochen.schafkopf.domain.ports.SettingsRepository
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.koin.core.context.GlobalContext
import org.koin.core.context.stopKoin
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * „Bildschirm anlassen“: Nur in der Abendansicht und in „Spiel eintragen“ eines laufenden Abends geht der Bildschirm
 * nicht aus (docs/ARCHITEKTUR.md, 4.5), auf allen anderen Bildschirmen gilt die Einstellung des Handys.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], application = TestSchafkopfApp::class)
class KeepScreenOnTest {

    @get:Rule
    val compose = createComposeRule()

    private val app: TestSchafkopfApp get() = ApplicationProvider.getApplicationContext()

    /** Die Bildschirme, zwischen denen der Test wechselt wie die Navigation. */
    private enum class Shown { BOARD, FORM, EDIT }

    private var shown by mutableStateOf(Shown.BOARD)

    /** Die Ansicht, an der Android „Bildschirm anlassen“ festmacht. */
    private lateinit var view: View

    @After
    fun stopDependencyInjection() = stopKoin()

    private fun showBoard(finished: Boolean = false, keepScreenOn: Boolean = true) {
        runBlocking {
            app
            val koin = GlobalContext.get()
            TestEvenings.players.forEach { koin.get<PlayerRepository>().save(it) }
            koin.get<EveningRepository>().save(TestEvenings.evening(finished = finished))
            if (!keepScreenOn) koin.get<SettingsRepository>().update { it.copy(keepScreenOn = false) }
        }
        compose.setContent {
            view = LocalView.current
            SchafkopfTheme(ThemeMode.DARK) {
                Surface(modifier = Modifier.fillMaxSize()) {
                    when (shown) {
                        Shown.BOARD -> BoardScreen("abend-1", Navigator())
                        Shown.FORM -> GameFormScreen("abend-1", null, Navigator())
                        Shown.EDIT -> EditEveningScreen("abend-1", Navigator())
                    }
                }
            }
        }
        compose.waitForIdle()
        // Erst mit den geladenen Daten steht fest, ob der Abend läuft.
        compose.waitForText(if (finished) "Dieser Abend ist beendet." else "Spiel eintragen")
        compose.waitForIdle()
    }

    /** Wechselt den Bildschirm und wartet, bis er seine Daten hat. */
    private fun open(screen: Shown, loadedText: String) {
        compose.runOnIdle { shown = screen }
        compose.waitForText(loadedText)
        compose.waitForIdle()
    }

    @Test
    fun `in der Abendansicht und beim Eintragen eines laufenden Abends bleibt der Bildschirm an`() {
        showBoard()
        assertTrue("In der Abendansicht muss der Bildschirm anbleiben", view.keepScreenOn)

        // Im Formular „Spiel eintragen“ ebenso (Wunsch des Nutzers vom 26.12.2026).
        open(Shown.FORM, "Wer spielt?")
        assertTrue("Beim Eintragen muss der Bildschirm anbleiben", view.keepScreenOn)

        open(Shown.BOARD, "Spiel eintragen")
        assertTrue("Zurück in der Abendansicht muss der Bildschirm anbleiben", view.keepScreenOn)

        // Auf anderen Bildschirmen, etwa „Abend bearbeiten“, gilt wieder die Einstellung des Handys.
        open(Shown.EDIT, "Datum")
        assertFalse("Außerhalb von Abendansicht und Formular darf der Bildschirm ausgehen", view.keepScreenOn)
    }

    @Test
    fun `bei einem beendeten Abend darf der Bildschirm ausgehen`() {
        showBoard(finished = true)
        assertFalse(view.keepScreenOn)
        open(Shown.FORM, "Wer spielt?")
        assertFalse(view.keepScreenOn)
    }

    @Test
    fun `ohne die Einstellung Bildschirm anlassen darf der Bildschirm ausgehen`() {
        showBoard(keepScreenOn = false)
        assertFalse(view.keepScreenOn)
        open(Shown.FORM, "Wer spielt?")
        assertFalse(view.keepScreenOn)
    }
}
