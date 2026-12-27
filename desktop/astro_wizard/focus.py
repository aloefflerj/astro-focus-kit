"""Focus time: he stands still, and the Chrome extension blocks the listed sites until it ends."""
from datetime import datetime, timedelta

from PySide6.QtCore import QObject
from PySide6.QtWidgets import QMenu

MINUTES = (25, 50)


class Focus(QObject):
    def __init__(self, wizard):
        super().__init__(wizard)
        self.wizard = wizard
        self.saving = False
        self._show()

    @property
    def end(self) -> datetime | None:
        """Kept on this computer too, so that it goes on after he is restarted."""
        seconds = self.wizard.settings["focus_until"]
        return datetime.fromtimestamp(seconds).astimezone() if seconds else None

    @property
    def on(self) -> bool:
        return self.end is not None

    def _set_end(self, end: datetime | None) -> None:
        self.wizard._set("focus_until", end.timestamp() if end else 0)
        self._show()

    def _show(self) -> None:
        self.wizard.mascot.focusing = self.on

    def forget(self) -> None:
        """Another account, or none."""
        if self.on:
            self._set_end(None)

    # ---------- choosing ----------
    def ask(self) -> None:
        self.wizard._hide_panels()
        if self.on:
            self.wizard.say(f"Focusing until {self.end:%H:%M}.", actions=[
                ("Stop focusing", self.stop), ("Keep going", lambda: None)])
            return
        self.wizard.say("Focus for how long? Your listed sites stay blocked in Chrome.", actions=[
            *((f"{minutes} min", lambda minutes=minutes: self.start(minutes)) for minutes in MINUTES),
            ("Not now", lambda: None)])

    def fill_menu(self, menu: QMenu) -> None:
        if self.on:
            menu.addAction(f"Stop focusing (until {self.end:%H:%M})", self.stop)
            return
        lengths = menu.addMenu("Focus")
        for minutes in MINUTES:
            lengths.addAction(f"{minutes} minutes", lambda minutes=minutes: self.start(minutes))

    # ---------- starting and ending ----------
    def _save(self, end: datetime | None, then) -> None:
        astro = self.wizard.astro
        if self.saving or not astro:
            return
        self.saving = True

        def saved(_result, error):
            self.saving = False
            if astro is not self.wizard.astro:
                return  # another account since then
            if error:
                self.wizard.say("Could not save. Try again.", "problem")
                return
            self._set_end(end)
            then()
        self.wizard._run(lambda: astro.set_focus(end), saved)

    def start(self, minutes: int) -> None:
        end = datetime.now().astimezone() + timedelta(minutes=minutes)
        self._save(end, lambda: self.wizard.say(
            f"Focus until {end:%H:%M}! Sites that are already open are blocked within a minute."))

    def stop(self) -> None:
        self._save(None, lambda: self.wizard.say("Focus stopped."))

    def check(self) -> None:
        if not self.on or datetime.now().astimezone() < self.end:
            return
        self._set_end(None)  # in Astro it ended by itself
        text = "Focus time is over. Well done!"
        if self.wizard.mascot.isVisible():
            self.wizard.mascot.celebrate()
            self.wizard.say(text, "done")
        else:
            self.wizard.tray.showMessage("Astro", text, self.wizard.tray.icon())
