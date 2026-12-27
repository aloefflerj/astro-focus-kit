"""Ties the wizard, his bubbles, the tray icon, the timers and Astro together."""
import argparse
import getpass
import hashlib
import json
import os
import sys
import time
import traceback
import webbrowser
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

from PySide6.QtCore import QObject, Qt, QTimer, Signal
from PySide6.QtGui import QGuiApplication, QIcon
from PySide6.QtNetwork import QLocalServer, QLocalSocket
from PySide6.QtWidgets import QApplication, QMenu, QSystemTrayIcon

from . import autostart, launcher, store
from .astro import Astro, Routine, Task, Today
from .bubble import Bubble
from .firebase import ConnectServer, Firebase, SignedOut
from .focus import Focus
from .fullscreen import is_covered
from .mascot import Mascot
from .ontop import keep_on_top
from .projects import Projects
from .reminders import Reminders
from .remote import Remote
from .sprites import asset
from .today import TodayBubble

WEBSITE = os.environ.get("ASTRO_WEB_URL", "https://astro-focus-kit.web.app")
EMULATORS = os.environ.get("ASTRO_EMULATORS") == "1"
REFRESH = 300  # seconds between reads
RETRY = 60
SIZES = {"Small": 2, "Medium": 3, "Large": 4}
OFFLINE = "I can't reach Astro right now."


class Wizard(QObject):
    finished = Signal(object)  # from the worker thread
    session_received = Signal(object)

    def __init__(self, app: QApplication, astro: Astro | None = None, pool=None):
        super().__init__()
        self.app = app
        self.settings = store.load_settings()
        self.pool = pool or ThreadPoolExecutor(max_workers=1)  # one, so that writes come before reads
        session = store.load_session() if astro is None else None
        self.astro = astro or (Astro(Firebase(session, EMULATORS)) if session else None)
        self.today: Today | None = None
        self.offline = False
        self.loading = False
        self.saving = 0
        self.notice = ""  # said inside the Today bubble while it is open
        self.asking: list[Routine] = []  # reminders on screen, without an answer
        self.last_load = float("-inf")
        self.greeted = False
        self.hidden = False  # by the user
        self.covered = 0  # checks in a row with something in full screen
        self.connecting: ConnectServer | None = None
        self.reminders = Reminders()
        self.finished.connect(self._on_finished)
        self.session_received.connect(self._on_session)

        self.mascot = Mascot(self.settings)
        self.bubble = Bubble()
        self.panel = TodayBubble()
        self.projects = Projects(self)
        self.remote = Remote(self)
        self.focus = Focus(self)
        self.mascot.clicked.connect(self.toggle_panel)
        self.mascot.menu_requested.connect(self.show_menu)
        self.mascot.moved.connect(self._place)
        self.bubble.finished.connect(lambda: self.mascot.set_talking(False))
        self.panel.closed.connect(self._panel_closed)
        self.projects.bubble.closed.connect(self._panel_closed)
        self.panel.projects.connect(self.projects.show)
        self.panel.focus.connect(self.focus.ask)
        self.panel.task_ticked.connect(self.tick_task)
        self.panel.routine_ticked.connect(self.tick_routine)
        self.panel.written.connect(self.write_down)
        self.panel.website.connect(self.open_website)

        self.tray = QSystemTrayIcon(QIcon(asset("icon.png")), app)
        self.tray.setToolTip("Astro wizard")
        self.tray_menu = QMenu()
        self.tray_menu.aboutToShow.connect(lambda: self._fill_menu(self.tray_menu))
        self._fill_menu(self.tray_menu)
        self.tray.setContextMenu(self.tray_menu)
        self.tray.activated.connect(self._tray_clicked)
        self.tray.show()
        self.menu = QMenu()

        self.clock = QTimer(self)
        self.clock.timeout.connect(self.check)
        self.clock.start(15_000)
        self.cover_clock = QTimer(self)
        self.cover_clock.timeout.connect(self.check_cover)
        self.cover_clock.start(1500)
        self.mascot.show()

    def start(self) -> None:
        if self.astro:
            self.load()
        else:
            self._ask_to_connect("Hello! Connect me to Astro and I'll show you what today has.")

    # ---------- speaking ----------
    def say(self, text: str, kind: str = "info", actions=None, duration: int = 6000) -> None:
        if self.panel.isVisible():
            self.notice = text
            self._draw_panel()
            return
        if self.projects.bubble.isVisible():
            self.projects.draw(text)
            return
        if not self.mascot.isVisible():
            return
        self.mascot.set_talking(True)
        self.bubble.say(text, kind, actions, duration)
        self._place()

    def _place(self) -> None:
        anchor, screen = self.mascot.anchor_rect(), self.mascot.screen_rect()
        if self.bubble.isVisible():
            self.bubble.place_above(anchor, screen)
        for panel in (self.panel, self.projects.bubble):
            if panel.isVisible():
                panel.place(anchor, screen)

    def _panel_open(self) -> bool:
        return self.panel.isVisible() or self.projects.bubble.isVisible()

    def _hide_panels(self) -> None:
        self.panel.hide()
        self.projects.bubble.hide()

    # ---------- Astro, away from the window's thread ----------
    def _run(self, work, then) -> None:
        def job():
            try:
                self.finished.emit((then, work(), None))
            except Exception as error:  # told apart in _on_finished
                self.finished.emit((then, None, error))
        self.pool.submit(job)

    def _on_finished(self, message) -> None:
        then, result, error = message
        if isinstance(error, SignedOut):
            self.disconnect_astro()
            self._ask_to_connect("Astro asks you to sign in again.")
        elif error and not isinstance(error, OSError):
            print("".join(traceback.format_exception(error)), file=sys.stderr)
        then(result, error)

    def load(self) -> None:
        if not self.astro or self.loading:
            return
        self.loading, self.last_load = True, time.monotonic()
        astro, day = self.astro, datetime.now().date().isoformat()

        def loaded(today, error):
            self.loading = False
            if astro is not self.astro:  # another account since then
                self.load()
                return
            self.offline = error is not None
            if self.saving:
                return  # what it read can already be old; it loads again after saving
            if today:
                self.today = today
                done = {routine.id for routine in today.routines if routine.done}
                if any(routine.id in done for routine in self.asking):
                    self._stop_talking()  # ticked somewhere else
                self._greet()
            self._draw_panel()
            self.remind()
        self._run(lambda: astro.load_today(day), loaded)

    def _save(self, work, then) -> None:
        self.notice = ""
        self.saving += 1

        def saved(_result, error):
            self.saving -= 1
            then(error is None)
            if error and self.astro:
                self.say("Could not save. Try again.", "problem")
            self._draw_panel()
            if not self.saving:
                self.load()
        self._run(work, saved)

    def _tick(self, item: Task | Routine, done: bool, work) -> None:
        def then(saved):
            if not saved:
                item.done = not done
            elif done:
                self.mascot.celebrate()
        item.done = done
        self._save(work, then)
        self._draw_panel()

    def tick_task(self, task: Task, done: bool) -> None:
        astro = self.astro
        self._tick(task, done, lambda: astro.set_task_done(task.id, done, datetime.now().astimezone()))

    def tick_routine(self, routine: Routine, done: bool) -> None:
        # The day on screen, which can be yesterday just after midnight
        astro, day = self.astro, self.today.day
        self._tick(routine, done, lambda: astro.set_routine_done(routine.id, day, done))

    def write_down(self, text: str) -> None:
        astro = self.astro
        self._save(lambda: astro.add_to_inbox(text, datetime.now().astimezone()),
                   self.panel.write_finished)

    # ---------- today ----------
    def _greet(self) -> None:
        if self.greeted:
            return
        self.greeted = True
        if self._panel_open():
            return
        hour, left = datetime.now().hour, self.today.left
        hello = "Good morning" if hour < 12 else "Good afternoon" if hour < 18 else "Good evening"
        rest = f"Left for today: {left}." if left else "Nothing left for today."
        self.say(f"{hello}! {rest}", actions=[("Show me", self.open_panel)] if left else None)

    def _draw_panel(self) -> None:
        if not self.panel.isVisible():
            return
        notes = [self.notice, OFFLINE if self.offline else "" if self.today else "Loading..."]
        self.panel.show_today(self.today, " ".join(filter(None, notes)))
        self._place()

    def toggle_panel(self) -> None:
        if self._panel_open():
            self._hide_panels()
        else:
            self.open_panel()

    def open_panel(self) -> None:
        if not self.astro:
            self._ask_to_connect("Connect me to Astro first.")
            return
        self._stop_talking()
        self.notice = ""
        self.mascot.still = True
        self.panel.show()
        self.projects.bubble.hide()
        self._draw_panel()
        self.panel.activateWindow()
        self.panel.input.setFocus()
        self.load()

    def _panel_closed(self) -> None:
        if self._panel_open():
            return  # one opened the other
        self.mascot.still = False
        QTimer.singleShot(0, self.remind)  # after what he says about closing it

    # ---------- timers ----------
    def check(self) -> None:
        age = time.monotonic() - self.last_load
        new_day = self.today and self.today.day != datetime.now().date().isoformat()
        if age >= REFRESH or ((new_day or self.offline) and age >= RETRY):
            self.load()
        self.remote.check()
        self.focus.check()
        self.remind()

    def remind(self) -> None:
        if not self.astro or not self.today or self.covered >= 2 or self.mascot.sleeping \
                or self._panel_open():
            return
        for routine in self.reminders.due(self.today, datetime.now()):
            text = f"It's time: {routine.name}"
            if self.hidden:
                self.tray.showMessage("Astro", text, self.tray.icon())
                continue
            self.asking.append(routine)
            self.say(text, "reminder", [
                ("Done!", lambda r=routine: self._answer(r, True)),
                ("In 15 min", lambda r=routine: self._answer(r, False))])

    def _answer(self, routine: Routine, done: bool) -> None:
        self.asking = [other for other in self.asking if other is not routine]
        if done:
            self.tick_routine(routine, True)
        else:
            self.reminders.later(routine, datetime.now())

    def _stop_talking(self) -> None:
        """Closes his bubbles. Reminders without an answer come back if still needed."""
        for routine in self.asking:
            self.reminders.later(routine, datetime.now(), timedelta(0))
        self.asking = []
        self.bubble.clear()

    def check_cover(self) -> None:
        self.covered = self.covered + 1 if is_covered(int(self.mascot.winId())) else 0
        self._show_or_hide()
        keep_on_top([int(window.winId()) for window in (self.mascot, self.bubble, self.panel, self.projects.bubble)
                     if window.isVisible()])

    def _show_or_hide(self) -> None:
        # Twice in a row, because switching windows can cover the screen for a moment
        visible = not self.hidden and self.covered < 2
        if visible == self.mascot.isVisible():
            return
        self.mascot.setVisible(visible)
        self.bubble.setVisible(visible and self.bubble.busy())
        if not visible:
            self._hide_panels()
            self.bubble.hide()
        self._place()

    # ---------- connecting ----------
    def _ask_to_connect(self, text: str) -> None:
        self.say(text, actions=[("Connect", self.connect_astro), ("Later", lambda: None)])

    def connect_astro(self) -> None:
        if self.connecting:
            self.connecting.stop()
        self.connecting = ConnectServer(self.session_received.emit)
        self.connecting.start()
        webbrowser.open(f"{WEBSITE}/connect?port={self.connecting.port}&state={self.connecting.state}")

    def _on_session(self, session: dict) -> None:
        store.save_session(session)
        self._stop_talking()  # he may still be asking to connect
        self.astro = Astro(Firebase(session, EMULATORS))
        self.today, self.greeted = None, False
        self.projects.forget()
        self.mascot.celebrate()
        self.load()

    def _disconnect(self) -> None:
        if self.remote.on:
            self.remote.turn(False)
        if self.focus.on:
            self.focus.stop()  # nobody could stop it afterwards
        self.disconnect_astro()

    def disconnect_astro(self) -> None:
        store.save_session(None)
        self.astro = self.today = None
        self._hide_panels()
        self.projects.forget()
        self.focus.forget()
        self._stop_talking()

    # ---------- menu ----------
    def _fill_menu(self, menu: QMenu) -> None:
        menu.clear()
        if self.astro:
            menu.addAction("Today", self._show_and_open)
            menu.addAction("Projects", lambda: self._show_projects(False))
            if opened := self.projects.opened:
                menu.addAction(f"Stop {opened['name']}".replace("&", "&&"), lambda: self._show_projects(True))
            self.focus.fill_menu(menu)
        else:
            menu.addAction("Connect to Astro", self.connect_astro)
        menu.addAction("Open Astro", self.open_website)
        menu.addSeparator()
        menu.addAction("Show him" if self.hidden else "Hide him", self.toggle_hidden)
        menu.addAction("Wake up" if self.mascot.sleeping else "Sleep",
                       self.mascot.wake if self.mascot.sleeping else self.mascot.sleep)
        sizes = menu.addMenu("Size")
        for name, scale in SIZES.items():
            self._checkable(sizes, name, self.settings["scale"] == scale,
                            lambda _=False, scale=scale: self._resize(scale))
        self._checkable(menu, "Walk around", self.settings["wander"],
                        lambda on: self._set("wander", on))
        self._checkable(menu, "Start with the computer", autostart.enabled(), autostart.set_enabled)
        if self.astro and launcher.WINDOWS:
            self._checkable(menu, "Open projects from my phone", self.remote.on, self.remote.turn)
        menu.addSeparator()
        if self.astro:
            menu.addAction("Disconnect from Astro", self._disconnect)
        menu.addAction("Quit", self.quit)

    @staticmethod
    def _checkable(menu: QMenu, text: str, checked: bool, action) -> None:
        item = menu.addAction(text)
        item.setCheckable(True)
        item.setChecked(checked)
        item.triggered.connect(action)

    def show_menu(self, position) -> None:
        self._fill_menu(self.menu)
        self.menu.popup(position)

    def _tray_clicked(self, reason) -> None:
        if reason == QSystemTrayIcon.Trigger:
            self._show_and_open()

    def _show_and_open(self) -> None:
        self.hidden = False
        self._show_or_hide()
        self.open_panel()

    def _show_projects(self, stop: bool) -> None:
        self.hidden = False
        self._show_or_hide()
        self.projects.show(stop)

    def toggle_hidden(self) -> None:
        self.hidden = not self.hidden
        self._show_or_hide()

    def _set(self, name: str, value) -> None:
        self.settings[name] = value
        store.save_settings(self.settings)

    def _resize(self, scale: int) -> None:
        self._set("scale", scale)
        self.mascot.set_scale(scale)

    def open_website(self) -> None:
        webbrowser.open(WEBSITE)

    def quit(self) -> None:
        if self.connecting:
            self.connecting.stop()
        self.tray.hide()
        self.app.quit()

    def on_message(self, message: dict) -> None:
        if message.get("quit"):
            self.quit()
        elif message.get("show"):  # started again, for example from his icon on the desktop
            self.hidden = False
            self._show_or_hide()
            self.say("I'm here!")
        elif "say" in message:
            self.say(str(message["say"])[:500])


# ---------- only one wizard at a time ----------
def _server_name() -> str:
    key = f"{getpass.getuser()} {store.folder()}"
    return "astro-wizard-" + hashlib.sha256(key.encode()).hexdigest()[:16]


def _send(message: dict) -> bool:
    socket = QLocalSocket()
    socket.connectToServer(_server_name())
    if not socket.waitForConnected(500):
        return False
    socket.write(json.dumps(message).encode() + b"\n")
    socket.waitForBytesWritten(1000)
    socket.disconnectFromServer()
    return True


def _listen(wizard: Wizard) -> QLocalServer:
    QLocalServer.removeServer(_server_name())
    server = QLocalServer(wizard)
    server.setSocketOptions(QLocalServer.UserAccessOption)
    server.listen(_server_name())

    def connected():
        socket = server.nextPendingConnection()

        def read():
            while socket.canReadLine():
                try:
                    wizard.on_message(json.loads(bytes(socket.readLine())))
                except (ValueError, AttributeError):
                    pass  # not one of our messages
        socket.readyRead.connect(read)
        socket.disconnected.connect(socket.deleteLater)
        read()
    server.newConnection.connect(connected)
    return server


def main() -> int:
    parser = argparse.ArgumentParser(description="The Astro wizard")
    parser.add_argument("--say", metavar="TEXT", help="make the running wizard say something")
    parser.add_argument("--quit", action="store_true", help="close the running wizard")
    args = parser.parse_args()

    if sys.stderr is None:  # started without a console: keep only the last run's errors
        sys.stderr = sys.stdout = open(store.folder() / "errors.log", "w", encoding="utf-8", buffering=1)
    if sys.platform.startswith("linux"):
        os.environ.setdefault("QT_QPA_PLATFORM", "xcb")  # Wayland doesn't let windows place themselves
    QGuiApplication.setHighDpiScaleFactorRoundingPolicy(
        Qt.HighDpiScaleFactorRoundingPolicy.RoundPreferFloor)  # keeps the pixels sharp
    app = QApplication(sys.argv[:1])
    app.setApplicationName("Astro wizard")
    app.setWindowIcon(QIcon(asset("icon.png")))
    app.setQuitOnLastWindowClosed(False)

    message = {"quit": True} if args.quit else {"say": args.say} if args.say else {"show": True}
    if _send(message) or args.quit:
        return 0
    wizard = Wizard(app)
    _listen(wizard)
    QTimer.singleShot(800, wizard.start)
    return app.exec()
