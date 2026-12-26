"""The windows, without a screen. Skipped where PySide6 isn't installed."""
import os
import tempfile
import unittest
from datetime import datetime
from unittest.mock import patch

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
try:
    from PySide6.QtCore import Qt
    from PySide6.QtTest import QTest
    from PySide6.QtWidgets import QApplication, QLabel
except ImportError as error:
    raise unittest.SkipTest("PySide6 isn't installed") from error

from astro_wizard import store
from astro_wizard.app import OFFLINE, Wizard
from astro_wizard.astro import Routine, Task, Today
from astro_wizard.firebase import SignedOut
from astro_wizard.today import MAX_ROWS_HEIGHT, Row

qt = QApplication.instance() or QApplication([])
DAY = datetime.now().date().isoformat()


class Now:
    """Runs the work at once, instead of in another thread. Or later, when `waiting` is a list."""
    waiting = None

    def submit(self, job):
        job() if self.waiting is None else self.waiting.append(job)


class FakeAstro:
    def __init__(self):
        self.today = Today(DAY, [Task("t", "<b>Dentist</b>", False)],
                           [Routine("r", "Exercise", "00:00", False, 3)], [("Book", "Today, pages: 20")])
        self.calls, self.error = [], None

    def _call(self, *call):
        if self.error:
            raise self.error
        self.calls.append(call)

    def load_today(self, day):
        if self.error:
            raise self.error
        return self.today

    def set_task_done(self, task_id, done, _now):
        self._call("task", task_id, done)

    def set_routine_done(self, routine_id, day, done):
        self._call("routine", routine_id, day, done)

    def add_to_inbox(self, text, _now):
        self._call("inbox", text)


class App(unittest.TestCase):
    def setUp(self):
        home = tempfile.TemporaryDirectory()
        self.addCleanup(home.cleanup)
        for patched in (patch.dict(os.environ, ASTRO_WIZARD_HOME=home.name),
                        patch("astro_wizard.app.is_covered", return_value=False),
                        patch("astro_wizard.autostart.enabled", return_value=False)):
            patched.start()
            self.addCleanup(patched.stop)
        self.astro = FakeAstro()
        self.pool = Now()
        self.wizard = Wizard(qt, self.astro, self.pool)
        self.addCleanup(self.close)

    def close(self):
        for timer in (self.wizard.clock, self.wizard.cover_clock, self.wizard.mascot.tick_timer):
            timer.stop()
        for window in (self.wizard.panel, self.wizard.bubble, self.wizard.mascot):
            window.hide()
        self.wizard.tray.hide()

    def rows(self):
        return self.wizard.panel.area.widget().findChildren(Row)

    def texts(self):
        return [label.text() for label in self.wizard.panel.findChildren(QLabel) if label.isVisible()]

    def test_shows_today_as_plain_text(self):
        self.wizard.open_panel()
        self.assertEqual(self.texts(), ["Today", "Tasks", "<b>Dentist</b>", "Routines",
                                        "00:00 Exercise (3 in a row)", "Study", "Book\nToday, pages: 20"])
        self.assertTrue(self.wizard.mascot.still)
        self.wizard.toggle_panel()
        self.assertFalse(self.wizard.mascot.still)

    def test_ticks(self):
        self.wizard.open_panel()
        QTest.mouseClick(self.rows()[0].box, Qt.LeftButton)
        QTest.mouseClick(self.rows()[1], Qt.LeftButton)  # the text ticks too
        self.assertEqual(self.astro.calls, [("task", "t", True), ("routine", "r", DAY, True)])

    def test_keeps_the_tick_and_the_text_honest_when_saving_fails(self):
        self.wizard.open_panel()
        self.astro.error = OSError("offline")
        self.rows()[0].box.click()
        self.assertFalse(self.rows()[0].box.isChecked())
        self.wizard.panel.input.setText("Buy ink")
        self.wizard.panel.save.click()
        self.assertEqual(self.wizard.panel.input.text(), "Buy ink")
        self.assertTrue(self.wizard.panel.save.isEnabled())
        self.assertIn(f"Could not save. Try again. {OFFLINE}", self.texts())
        self.astro.error = None
        self.wizard.panel.save.click()
        self.assertEqual(self.astro.calls, [("inbox", "Buy ink")])
        self.assertEqual(self.wizard.panel.input.text(), "")

    def test_the_keyboard_stays_on_the_same_row(self):
        self.wizard.open_panel()
        self.rows()[1].box.setFocus()
        QTest.keyClick(self.rows()[1].box, Qt.Key_Space)
        self.assertEqual(self.astro.calls, [("routine", "r", DAY, True)])
        self.assertIs(self.wizard.panel.focusWidget(), self.rows()[1].box)

    def test_a_short_day_fits(self):
        self.astro.today.tasks += [Task(str(i), "word " * 15, False) for i in range(2)]
        self.wizard.open_panel()
        for _ in range(2):  # also when it is drawn again
            qt.processEvents()
            rows = self.wizard.panel.area.widget()
            self.assertEqual(rows.height(), rows.sizeHint().height())
            self.assertEqual(self.wizard.panel.area.verticalScrollBar().maximum(), 0)
            self.wizard.load()

    def test_a_long_day_scrolls(self):
        self.astro.today = Today(DAY, [Task(str(i), "word " * 40, False) for i in range(30)])
        self.wizard.open_panel()
        self.assertEqual(self.wizard.panel.area.height(), MAX_ROWS_HEIGHT)

    def test_reminds_and_ticks_from_the_bubble(self):
        self.wizard.greeted = True
        self.wizard.load()
        text, kind, actions, _ = self.wizard.bubble.current
        self.assertEqual((text, kind), ("It's time: Exercise", "reminder"))
        actions[0][1]()
        self.assertEqual(self.astro.calls, [("routine", "r", DAY, True)])

    def test_ticks_two_things_before_the_first_is_saved(self):
        self.wizard.open_panel()
        self.pool.waiting = jobs = []
        self.wizard.load()
        self.rows()[0].box.click()
        self.rows()[1].box.click()
        self.astro.today = Today(DAY, [Task("t", "Dentist", False)], [Routine("r", "Exercise", "", False, 3)])
        jobs.pop(0)()  # a read from before the ticks
        self.assertEqual([row.box.isChecked() for row in self.rows()], [True, True])
        jobs.pop(0)()
        self.assertEqual(len(jobs), 1)  # reads again only after both are saved
        jobs.pop(0)()
        self.assertEqual(len(jobs), 1)
        self.assertEqual([row.box.isChecked() for row in self.rows()], [True, True])

    def test_a_reminder_goes_when_the_routine_is_ticked_elsewhere(self):
        self.wizard.greeted = True
        self.wizard.load()
        self.assertIsNotNone(self.wizard.bubble.current)
        self.astro.today = Today(DAY, [], [Routine("r", "Exercise", "00:00", True, 4)])
        self.wizard.load()
        self.assertIsNone(self.wizard.bubble.current)

    def test_a_reminder_comes_back_after_looking_at_today(self):
        self.wizard.greeted = True
        self.wizard.load()
        self.wizard.open_panel()
        self.assertIsNone(self.wizard.bubble.current)
        self.wizard.toggle_panel()
        self.assertEqual(self.wizard.bubble.current[0], "It's time: Exercise")

    def test_connecting_closes_the_question(self):
        self.wizard.disconnect_astro()
        self.wizard.start()
        self.assertIn("Connect me", self.wizard.bubble.current[0])
        with patch("astro_wizard.app.Astro", return_value=self.astro):
            self.wizard.session_received.emit({"uid": "u", "apiKey": "k", "projectId": "p", "refreshToken": "r"})
        self.assertIn("Left for today: 2", self.wizard.bubble.current[0])

    def test_hides_in_full_screen_and_reminds_after_it(self):
        self.wizard.greeted = True
        with patch("astro_wizard.app.is_covered", return_value=True):
            self.wizard.check_cover()
            self.assertTrue(self.wizard.mascot.isVisible())
            self.wizard.check_cover()
            self.assertFalse(self.wizard.mascot.isVisible())
            self.wizard.load()
            self.assertIsNone(self.wizard.bubble.current)
        self.wizard.check_cover()
        self.wizard.check()
        self.assertTrue(self.wizard.mascot.isVisible())
        self.assertIsNotNone(self.wizard.bubble.current)

    def test_asks_to_connect_again_when_the_sign_in_is_gone(self):
        store.save_session({"uid": "u"})
        self.assertEqual(store.load_session(), {"uid": "u"})
        self.astro.error = SignedOut()
        self.wizard.load()
        self.assertIsNone(self.wizard.astro)
        self.assertIsNone(store.load_session())
        self.assertIn("sign in again", self.wizard.bubble.current[0])
        self.wizard.toggle_panel()
        self.assertFalse(self.wizard.panel.isVisible())

    def test_the_saved_sign_in_is_not_readable(self):
        store.save_session({"refreshToken": "secret-token"})
        path = store.folder() / "session"
        if os.name == "nt":
            self.assertNotIn(b"secret-token", path.read_bytes())
        else:
            self.assertEqual(path.stat().st_mode & 0o777, 0o600)
        path.write_bytes(b"broken")
        self.assertIsNone(store.load_session())
