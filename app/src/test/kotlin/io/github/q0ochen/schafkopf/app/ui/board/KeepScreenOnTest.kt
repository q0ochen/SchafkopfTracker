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
 * „Bildschirm anlassen“: Nur in der Abendansicht eines laufenden Abends geht der Bildschirm nicht aus
 * (docs/ARCHITEKTUR.md, 4.5), auf allen anderen Bildschirmen gilt die Einstellung des Handys.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], application = TestSchafkopfApp::class)
class KeepScreenOnTest {

    @get:Rule
    val compose = createComposeRule()

    private val app: TestSchafkopfApp get() = ApplicationProvider.getApplicationContext()

    /** Abendansicht oder Formular „Spiel eintragen“, wie beim Wechsel über die Navigation. */
    private var onBoard by mutableStateOf(true)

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
                    if (onBoard) BoardScreen("abend-1", Navigator()) else GameFormScreen("abend-1", null, Navigator())
                }
            }
        }
        compose.waitForIdle()
        // Erst mit den geladenen Daten steht fest, ob der Abend läuft.
        compose.waitForText(if (finished) "Dieser Abend ist beendet." else "Spiel eintragen")
        compose.waitForIdle()
    }

    @Test
    fun `in der Abendansicht eines laufenden Abends bleibt der Bildschirm an und sonst nicht`() {
        showBoard()
        assertTrue("In der Abendansicht muss der Bildschirm anbleiben", view.keepScreenOn)

        // Zum Formular „Spiel eintragen“: Dort gilt wieder die Einstellung des Handys.
        compose.runOnIdle { onBoard = false }
        compose.waitForText("Wer spielt?")
        compose.waitForIdle()
        assertFalse("Außerhalb der Abendansicht darf der Bildschirm ausgehen", view.keepScreenOn)

        // Zurück in der Abendansicht bleibt er wieder an.
        compose.runOnIdle { onBoard = true }
        compose.waitForText("Spiel eintragen")
        compose.waitForIdle()
        assertTrue("Zurück in der Abendansicht muss der Bildschirm wieder anbleiben", view.keepScreenOn)
    }

    @Test
    fun `bei einem beendeten Abend darf der Bildschirm ausgehen`() {
        showBoard(finished = true)
        assertFalse(view.keepScreenOn)
    }

    @Test
    fun `ohne die Einstellung Bildschirm anlassen darf der Bildschirm ausgehen`() {
        showBoard(keepScreenOn = false)
        assertFalse(view.keepScreenOn)
    }
}
