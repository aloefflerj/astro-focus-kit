"""The windows, without a screen. Skipped where PySide6 isn't installed."""
import os
import tempfile
import unittest
from datetime import datetime, timedelta
from unittest.mock import patch

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
try:
    from PySide6.QtCore import Qt
    from PySide6.QtTest import QTest
    from PySide6.QtWidgets import QApplication, QLabel, QPushButton
except ImportError as error:
    raise unittest.SkipTest("PySide6 isn't installed") from error

from astro_wizard import store
from astro_wizard.app import OFFLINE, Wizard
from astro_wizard.astro import NotChosen, Project, Request, Routine, Task, Today
from astro_wizard.firebase import SignedOut
from astro_wizard.panel import MAX_ROWS_HEIGHT
from astro_wizard.today import Row

qt = QApplication.instance() or QApplication([])
DAY = datetime.now().date().isoformat()


class Now:
    """Runs the work at once, instead of in another thread. Or later, when `waiting` is a list."""
    waiting = None

    def submit(self, job):
        job() if self.waiting is None else self.waiting.append(job)


class FakeAstro:
    uid = "u"

    def __init__(self):
        self.today = Today(DAY, [Task("t", "<b>Dentist</b>", False)],
                           [Routine("r", "Exercise", "00:00", False, 3)], [("Book", "Today, pages: 20")])
        self.projects = [Project("ants", "Ants & co", "fix the queen's path", "tunnels"),
                         Project("site", "Site", "", "")]
        self.calls, self.error, self.request = [], None, None

    def _call(self, *call):
        if self.error:
            raise self.error
        self.calls.append(call)

    def load_today(self, day):
        if self.error:
            raise self.error
        return self.today

    def load_projects(self):
        if self.error:
            raise self.error
        return list(self.projects)

    def finish_step(self, project_id, finished, next_step, _now):
        self._call("step", project_id, finished, next_step)

    def set_task_done(self, task_id, done, _now):
        self._call("task", task_id, done)

    def set_routine_done(self, routine_id, day, done):
        self._call("routine", routine_id, day, done)

    def add_to_inbox(self, text, _now):
        self._call("inbox", text)

    def choose_computer(self, computer, name):
        self._call("choose", computer, name)

    def forget_computer(self, computer):
        self._call("forget", computer)

    def set_focus(self, until):
        self._call("focus", until)

    def next_request(self, _computer):
        if self.error:
            raise self.error
        request, self.request = self.request, None
        return request

    def answer_request(self, request, status):
        self._call("answer", request.project_id, status)


class WizardTest(unittest.TestCase):
    def setUp(self):
        home = tempfile.TemporaryDirectory()
        self.addCleanup(home.cleanup)
        for patched in (patch.dict(os.environ, ASTRO_WIZARD_HOME=home.name),
                        patch("astro_wizard.app.is_covered", return_value=False),
                        patch("astro_wizard.app.keep_on_top"),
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
        for window in (self.wizard.panel, self.wizard.projects.bubble, self.wizard.bubble, self.wizard.mascot):
            window.hide()
        self.wizard.tray.hide()


class Drawing(WizardTest):
    def test_every_frame_is_drawn(self):
        sprites = self.wizard.mascot.sprites
        for name, animation in sprites.meta["anims"].items():
            for index in range(animation["frames"]):
                mask = sprites.get(name, index).toImage().createAlphaMask()
                pixels = {mask.pixelIndex(x, y) for x in range(mask.width()) for y in range(mask.height())}
                self.assertEqual(len(pixels), 2, f"{name} {index}")

    def test_his_feet_touch_the_ground_at_any_size(self):
        mascot = self.wizard.mascot
        for scale in (2, 3, 5):
            mascot.set_scale(scale)
            image = mascot.sprites.get("idle", 0).toImage()
            feet = max(y for y in range(image.height()) for x in range(image.width())
                       if image.pixelColor(x, y).alpha())
            self.assertEqual(mascot.ground_y() + feet, mascot.screen_rect().bottom())


class App(WizardTest):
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
        qt.processEvents()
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

    def test_starting_him_again_shows_him(self):
        self.wizard.toggle_hidden()
        self.assertFalse(self.wizard.mascot.isVisible())
        self.wizard.on_message({"show": True})
        self.assertTrue(self.wizard.mascot.isVisible())
        self.assertEqual(self.wizard.bubble.current[0], "I'm here!")

    def test_keeps_what_is_on_screen_on_top(self):
        with patch("astro_wizard.app.keep_on_top") as keep:
            self.wizard.check_cover()
            self.wizard.open_panel()
            self.wizard.check_cover()
        mascot, panel = int(self.wizard.mascot.winId()), int(self.wizard.panel.winId())
        self.assertEqual([call.args[0] for call in keep.call_args_list], [[mascot], [mascot, panel]])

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


class WithProjects(WizardTest):
    """Opening apps is replaced, so nothing starts on the computer that runs the tests."""

    def setUp(self):
        super().setUp()
        self.started = []
        self.failing = []
        patched = patch("astro_wizard.launcher.open_all",
                        side_effect=lambda items: self.started.append(items) or self.failing)
        patched.start()
        self.addCleanup(patched.stop)
        self.wizard.greeted = True
        self.projects, self.bubble = self.wizard.projects, self.wizard.projects.bubble
        self.link = {"kind": "link", "target": "https://example.com"}
        store.save_projects("u", {"items": {"ants": [self.link], "site": [self.link]}, "open": None})

    def button(self, name):
        return next(b for b in self.bubble.findChildren(QPushButton)
                    if b.accessibleName() == name and b.isVisible())

    def press(self, name):
        QTest.mouseClick(self.button(name), Qt.LeftButton)

    def shown(self):
        return [label.text() for label in self.bubble.findChildren(QLabel) if label.isVisible()]


class ProjectsTest(WithProjects):
    def test_opens_from_today_and_says_the_next_step(self):
        self.wizard.open_panel()
        self.wizard.panel.projects.emit()
        self.assertFalse(self.wizard.panel.isVisible())
        self.assertTrue(self.wizard.mascot.still)
        self.assertIn("Next: fix the queen's path", self.shown())
        self.assertIn("Next: not decided yet", self.shown())
        self.press("Open Ants & co")
        self.assertEqual(self.started, [[self.link]])
        self.assertFalse(self.bubble.isVisible())
        self.assertFalse(self.wizard.mascot.still)
        self.assertEqual(self.wizard.bubble.current[0], "Opening Ants & co. Next: fix the queen's path")
        self.assertEqual(store.load_projects("u")["open"], {"id": "ants", "name": "Ants & co"})

    def test_asks_what_is_next_when_stopping(self):
        self.projects.show()
        self.press("Open Ants & co")
        self.projects.show()
        self.press("Stop Ants & co")
        QTest.keyClick(self.bubble.input, Qt.Key_Return)  # nothing typed yet
        self.assertEqual(self.astro.calls, [])
        QTest.keyClicks(self.bubble.input, " test it with 50 ants ")
        QTest.keyClick(self.bubble.input, Qt.Key_Return)
        self.assertEqual(self.astro.calls, [("step", "ants", "fix the queen's path", "test it with 50 ants")])
        self.assertIsNone(self.projects.opened)
        self.assertIn("Next: test it with 50 ants", self.shown())

    def test_the_same_step_changes_nothing_in_astro(self):
        self.projects.show()
        self.press("Open Ants & co")
        self.projects.show(stop=True)  # from the menu
        self.press("Same step")
        self.assertEqual(self.astro.calls, [])
        self.assertIsNone(self.projects.opened)

    def test_keeps_the_answer_when_it_cannot_be_saved(self):
        self.projects.show()
        self.press("Open Ants & co")
        self.projects.show(stop=True)
        self.bubble.input.setText("test it")
        self.astro.error = OSError("offline")
        self.press("Save")
        self.assertIn("Could not save. Try again.", self.shown())
        self.bubble.hide()  # a click somewhere else
        self.projects.show()
        self.assertEqual(self.bubble.input.text(), "test it")
        self.assertIsNotNone(self.projects.opened)
        self.astro.error = None
        self.press("Save")
        self.assertEqual(self.astro.calls, [("step", "ants", "fix the queen's path", "test it")])

    def test_asks_about_the_open_project_before_opening_another(self):
        self.projects.show()
        self.press("Open Ants & co")
        self.projects.show()
        self.press("Open Site")
        self.assertEqual(len(self.started), 1)
        self.press("Same step")
        self.assertEqual(len(self.started), 2)
        self.assertEqual(self.projects.opened["id"], "site")

    def test_a_project_without_apps_asks_for_them(self):
        store.save_projects("u", {"items": {}, "open": None})
        self.projects.show()
        self.press("Open Site")
        self.assertEqual(self.started, [])
        self.press("+ Link")
        self.assertIn("Type a web address in the box first.", self.shown())
        self.bubble.input.setText("example.com/x")
        self.press("+ Link")
        with patch("astro_wizard.projects.QFileDialog.getExistingDirectory", return_value="/work/site"):
            self.press("+ VS Code folder")
        with patch("astro_wizard.projects.QFileDialog.getOpenFileName", return_value=("", "")):
            self.press("+ App")  # cancelled
        items = store.load_projects("u")["items"]["site"]
        self.assertEqual([item["kind"] for item in items], ["link", "code"])
        self.press("Remove https://example.com/x")
        self.press("Done")
        self.press("Open Site")
        self.assertEqual([item["kind"] for item in self.started[0]], ["code"])

    def test_says_what_could_not_be_opened(self):
        self.failing = ["Godot"]
        self.projects.show()
        self.press("Open Ants & co")
        self.assertIn("Could not open Godot.", [message[0] for message in self.wizard.bubble.queue])

    def test_everything_fits_in_each_view(self):
        self.projects.show()
        for change in (lambda: None, lambda: self.press("Apps of Site"), lambda: self.press("Done"),
                       lambda: self.press("Open Ants & co"), lambda: self.projects.show(stop=True)):
            change()
            qt.processEvents()
            if self.bubble.isVisible():
                self.assertEqual(self.bubble.size(), self.bubble.body.sizeHint())
                rows = self.bubble.area.widget()
                self.assertEqual(rows.height(), rows.sizeHint().height())
                self.assertEqual(self.bubble.area.verticalScrollBar().maximum(), 0)
                for button in self.bubble.findChildren(QPushButton):
                    self.assertGreaterEqual(button.width(), button.sizeHint().width(), button.text())

    def test_a_deleted_project_is_not_open_any_more(self):
        self.projects.show()
        self.press("Open Ants & co")
        self.astro.projects = self.astro.projects[1:]
        self.projects.show(stop=True)
        self.assertIsNone(self.projects.opened)
        self.assertEqual(self.projects.view, "list")

    def test_nothing_is_left_after_disconnecting(self):
        self.projects.show()
        self.wizard.disconnect_astro()
        self.assertFalse(self.bubble.isVisible())
        self.assertIsNone(self.projects.projects)
        self.wizard._fill_menu(self.wizard.menu)
        self.assertEqual(self.wizard.menu.actions()[0].text(), "Connect to Astro")

    def test_the_menu_offers_to_stop(self):
        self.projects.show()
        self.press("Open Ants & co")
        self.wizard._fill_menu(self.wizard.menu)
        self.assertIn("Stop Ants && co", [action.text() for action in self.wizard.menu.actions()])


class RemoteTest(WithProjects):
    def setUp(self):
        super().setUp()
        self.wizard._set("remote", "c1")

    def ask(self, project_id):
        self.astro.request = Request(project_id, "1")
        self.wizard.remote.check()

    def test_is_chosen_and_forgotten_in_the_menu(self):
        self.wizard._set("remote", "")
        with patch("astro_wizard.launcher.WINDOWS", True), patch("platform.node", return_value="DESKTOP"):
            for on in (True, False):
                self.wizard._fill_menu(self.wizard.menu)
                item = next(a for a in self.wizard.menu.actions() if a.text() == "Open projects from my phone")
                self.assertEqual(item.isChecked(), not on)
                item.trigger()
                self.assertEqual(bool(store.load_settings()["remote"]), on)
        (choose, computer, name), forget = self.astro.calls
        self.assertEqual((choose, name, forget), ("choose", "DESKTOP", ("forget", computer)))

    def test_stays_off_when_choosing_fails(self):
        self.wizard._set("remote", "")
        self.astro.error = OSError("offline")
        self.wizard.remote.turn(True)
        self.assertFalse(self.wizard.remote.on)
        self.assertEqual(self.wizard.bubble.current[0], "Could not save. Try again.")

    def test_does_not_ask_astro_when_it_is_off(self):
        self.wizard._set("remote", "")
        self.ask("ants")
        self.assertIsNotNone(self.astro.request)

    def test_opens_what_the_phone_asks(self):
        self.ask("ants")
        self.assertEqual(self.started, [[self.link]])
        self.assertEqual(self.astro.calls, [("answer", "ants", "opened")])
        self.assertEqual(self.projects.opened["id"], "ants")
        self.wizard.remote.check()
        self.assertEqual(len(self.started), 1)

    def test_asks_later_about_the_project_that_was_open(self):
        self.ask("ants")
        self.ask("site")
        self.assertEqual(len(self.started), 2)
        self.projects.show()
        self.assertIn("ants", self.projects.project.id)
        self.press("Same step")
        self.assertEqual(self.projects.opened["id"], "site")
        self.assertEqual(len(self.started), 2)

    def test_keeps_an_answer_that_is_being_typed(self):
        self.ask("ants")
        self.projects.show(stop=True)
        self.bubble.input.setText("test it")
        self.ask("site")
        self.projects.show()
        self.assertEqual(self.bubble.input.text(), "test it")
        self.press("Save")
        self.assertIn(("step", "ants", "fix the queen's path", "test it"), self.astro.calls)
        self.assertEqual(self.projects.opened["id"], "site")

    def test_answers_when_it_cannot_open(self):
        store.save_projects("u", {"items": {"ants": [self.link]}, "open": None})
        self.ask("site")
        self.assertEqual(self.started, [])
        self.wizard.bubble.current[2][0][1]()
        self.assertEqual(self.projects.view, "setup")
        self.ask("deleted")
        self.failing = ["Godot"]
        self.ask("ants")
        self.assertEqual([call[2] for call in self.astro.calls], ["noApps", "failed", "failed"])

    def test_stops_when_another_computer_was_chosen(self):
        self.astro.error = OSError("offline")
        self.wizard.remote.check()
        self.assertTrue(self.wizard.remote.on)
        self.astro.error = NotChosen()
        self.wizard.remote.check()
        self.assertFalse(self.wizard.remote.on)

    def test_disconnecting_forgets_this_computer(self):
        self.wizard._disconnect()
        self.assertEqual(self.astro.calls, [("forget", "c1")])
        self.assertFalse(self.wizard.remote.on)


class FocusTest(WizardTest):
    def setUp(self):
        super().setUp()
        self.wizard.greeted = True
        self.focus = self.wizard.focus

    def menu(self):
        self.wizard._fill_menu(self.wizard.menu)
        return {action.text(): action for action in self.wizard.menu.actions()}

    def test_starts_from_today_and_stops_early(self):
        self.wizard.open_panel()
        self.wizard.panel.focus.emit()
        self.assertFalse(self.wizard.panel.isVisible())
        text, _, actions, _ = self.wizard.bubble.current
        self.assertIn("how long", text)
        self.assertEqual([name for name, _ in actions], ["25 min", "50 min", "Not now"])
        self.wizard.bubble.clear()
        before = datetime.now().astimezone()
        actions[1][1]()
        (_, end), = self.astro.calls
        self.assertLess(abs(end - before - timedelta(minutes=50)), timedelta(seconds=5))
        self.assertTrue(self.wizard.mascot.focusing)
        self.assertIn(f"Focus until {end:%H:%M}", self.wizard.bubble.current[0])
        self.menu()[f"Stop focusing (until {end:%H:%M})"].trigger()
        self.assertEqual(self.astro.calls[1:], [("focus", None)])
        self.assertFalse(self.wizard.mascot.focusing)
        self.assertIn("Focus", self.menu())

    def test_does_not_start_when_it_cannot_be_saved(self):
        self.astro.error = OSError("offline")
        self.focus.start(25)
        self.assertFalse(self.focus.on)
        self.assertEqual(self.wizard.bubble.current[0], "Could not save. Try again.")

    def test_does_not_start_twice(self):
        self.pool.waiting = jobs = []
        self.focus.start(25)
        self.focus.start(50)
        self.assertEqual(len(jobs), 1)

    def test_ends_by_itself_also_after_restarting_him(self):
        self.focus.start(25)
        self.assertGreater(store.load_settings()["focus_until"], 0)
        self.wizard.bubble.clear()
        self.focus.check()
        self.assertTrue(self.focus.on)
        self.wizard._set("focus_until", datetime.now().timestamp() - 1)
        self.focus.check()
        self.assertFalse(self.focus.on)
        self.assertIn("over", self.wizard.bubble.current[0])
        self.assertEqual(len(self.astro.calls), 1)

    def test_says_it_ended_while_he_is_hidden(self):
        self.focus.start(25)
        self.wizard.toggle_hidden()
        self.wizard._set("focus_until", datetime.now().timestamp() - 1)
        with patch.object(self.wizard.tray, "showMessage") as message:
            self.focus.check()
        self.assertIn("over", message.call_args.args[1])

    def test_disconnecting_ends_it(self):
        self.focus.start(25)
        self.wizard._disconnect()
        self.assertEqual(self.astro.calls[1:], [("focus", None)])
        self.assertFalse(self.focus.on)
        self.assertFalse(self.wizard.mascot.focusing)

    def test_the_buttons_fit(self):
        self.wizard.open_panel()
        qt.processEvents()
        for button in self.wizard.panel.findChildren(QPushButton):
            self.assertGreaterEqual(button.width(), button.sizeHint().width(), button.text())
