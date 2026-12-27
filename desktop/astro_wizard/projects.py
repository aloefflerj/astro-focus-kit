"""Opening the apps of a project, and asking "What's next?" when stopping."""
import os
from datetime import datetime

from PySide6.QtCore import QObject
from PySide6.QtWidgets import QFileDialog

from . import launcher, store
from .astro import Project
from .projects_bubble import ProjectsBubble

PROGRAMS = "Programs (*.exe *.lnk *.url)" if launcher.WINDOWS else "Programs (*)"
PROGRAMS_FOLDER = os.path.join(os.environ.get("ProgramData", ""), r"Microsoft\Windows\Start Menu\Programs") \
    if launcher.WINDOWS else "/usr/bin"


class Projects(QObject):
    def __init__(self, wizard):
        super().__init__(wizard)
        self.wizard = wizard
        self.bubble = ProjectsBubble()
        self.forget()

    def forget(self) -> None:
        """Another account, or none."""
        self.projects: list[Project] | None = None
        self.view = "list"  # or "setup", or "question"
        self.project: Project | None = None  # that the setup or the question is about
        self.open_after: Project | None = None  # once the question is answered
        self.stop_after_load = False
        self.loading = self.saving = False
        self.problem = ""
        self.bubble.input.clear()

    # ---------- saved on this computer ----------
    def _local(self) -> dict:
        return store.load_projects(self.wizard.astro.uid)

    @property
    def opened(self) -> dict | None:
        return self._local()["open"]

    def _set_opened(self, project: Project | None) -> None:
        opened = {"id": project.id, "name": project.name} if project else None
        store.save_projects(self.wizard.astro.uid, {**self._local(), "open": opened})

    def _items(self, project: Project) -> list[dict]:
        return self._local()["items"].get(project.id, [])

    def _set_items(self, items: list[dict]) -> None:
        local = self._local()
        local["items"][self.project.id] = items
        store.save_projects(self.wizard.astro.uid, local)
        self.draw()

    # ---------- the bubble ----------
    def show(self, stop: bool = False) -> None:
        wizard = self.wizard
        if not wizard.astro:
            wizard.open_panel()  # asks to connect
            return
        wizard._stop_talking()
        wizard.mascot.still = True
        if self.view == "setup":
            self.view = "list"
        self.stop_after_load = stop and self.view == "list"
        self.bubble.show()
        wizard.panel.hide()
        self.draw()
        self.bubble.activateWindow()
        self.load()

    def load(self) -> None:
        astro = self.wizard.astro
        if self.loading or not astro:
            return
        self.loading = True

        def loaded(projects, error):
            if astro is not self.wizard.astro:
                return  # another account since then
            self.loading = False
            self.problem = "I can't reach Astro right now." if error else ""
            if projects is not None:
                self.projects = projects
                opened = next((p for p in projects if self.opened and p.id == self.opened["id"]), None)
                if self.opened and not opened:
                    self._set_opened(None)  # deleted on the website
                if opened and self.stop_after_load:
                    self.ask(opened)
            self.stop_after_load = False
            self.draw()
        self.wizard._run(astro.load_projects, loaded)

    def draw(self, notice: str = "") -> None:
        if not self.bubble.isVisible():
            return
        loading = "Loading..." if self.projects is None and not self.problem else ""
        note = " ".join(filter(None, [notice, self.problem, loading]))
        if self.view == "question":
            self.bubble.show_question(self, self.project, note, self.saving)
        elif self.view == "setup":
            self.bubble.show_setup(self, self.project, self._items(self.project), note)
        else:
            self.bubble.show_list(self, self.projects or [], self.opened, note, self.projects is not None)
        self.wizard._place()

    def back(self) -> None:
        self.view, self.open_after = "list", None
        self.bubble.input.clear()
        self.draw()

    # ---------- opening ----------
    def open(self, project: Project) -> None:
        if not self._items(project):
            self.set_up(project, "Add what this project needs, then open it.")
            return
        opened = self.opened
        other = next((p for p in self.projects if opened and p.id == opened["id"]), None)
        if other and other.id != project.id:
            self.ask(other, project)
            return
        self._launch(project)

    def open_for_phone(self, project_id: str, answer) -> None:
        """Opens at once, because nobody may be here to say what's next in the one before. That
        question waits for the next time the bubble opens."""
        astro = self.wizard.astro

        def loaded(projects, error):
            if astro is not self.wizard.astro:
                return
            project = next((p for p in projects or [] if p.id == project_id), None)
            if not project:
                answer("failed")
                self.wizard.say("I could not open what your phone asked for. Try again.", "problem")
                return
            self.projects = projects
            if not self._items(project):
                answer("noApps")
                self.wizard.say(f"Your phone asked for {project.name}. Choose what it opens first.", actions=[
                    ("Choose", lambda: self._show_setup(project)), ("Later", lambda: None)])
                return
            opened = self.opened
            before = next((p for p in projects if opened and p.id == opened["id"] and p.id != project_id), None)
            answering = self.view == "question" and self.project.id != project_id
            self._launch(project, answer, keep_view=answering)
            if before and not answering:
                self.view, self.project, self.open_after = "question", before, None
                self.bubble.input.clear()
        self.wizard._run(astro.load_projects, loaded)

    def _launch(self, project: Project, answer=lambda status: None, keep_view: bool = False) -> None:
        if not keep_view:
            self.view = "list"
        self._set_opened(project)
        self.bubble.hide()
        self.wizard.say(f"Opening {project.name}." + (f" Next: {project.next}" if project.next else ""))
        items = self._items(project)

        def launched(failed, _error):
            answer("opened" if failed == [] else "failed")
            if failed is None or failed:
                self.wizard.say(f"Could not open {', '.join(failed or [project.name])}.", "problem", [
                    ("Change the list", lambda: self._show_setup(project)), ("Close", lambda: None)])
        self.wizard._run(lambda: launcher.open_all(items), launched)

    # ---------- stopping ----------
    def ask(self, project: Project, open_after: Project | None = None) -> None:
        self.view, self.project, self.open_after = "question", project, open_after
        self.bubble.input.clear()
        self.draw()
        self.bubble.input.setFocus()

    def answer(self) -> None:
        text, project, astro = self.bubble.input.text().strip(), self.project, self.wizard.astro
        if not text or self.saving:
            return
        self.saving = True
        finished = project.next  # the step that was on screen

        def saved(ok):
            if astro is not self.wizard.astro:
                return
            self.saving = False
            if ok:
                project.last, project.next = finished or project.last, text
                self.wizard.mascot.celebrate()
                self._stopped()
            self.draw()
        self.draw()
        self.wizard._save(
            lambda: astro.finish_step(project.id, finished, text, datetime.now().astimezone()), saved)

    def same_step(self) -> None:
        self._stopped()

    def _stopped(self) -> None:
        if self.opened and self.opened["id"] == self.project.id:  # the phone can open another meanwhile
            self._set_opened(None)
        following = self.open_after
        self.back()
        if following:
            self._launch(following)

    # ---------- what a project opens ----------
    def set_up(self, project: Project, notice: str = "") -> None:
        self.view, self.project = "setup", project
        self.bubble.input.clear()
        self.draw(notice)

    def _show_setup(self, project: Project) -> None:
        self.show()
        self.set_up(project)

    def _add(self, kind: str, target: str) -> None:
        item = {"kind": kind, "target": target}
        items = self._items(self.project)
        if item not in items:
            self._set_items([*items, item])

    def _pick(self, choose) -> str:
        """Runs a file dialog without closing the bubble behind it."""
        self.bubble.stay_open = True
        try:
            picked = choose()
        finally:
            self.bubble.stay_open = False
        self.bubble.activateWindow()
        path = picked[0] if isinstance(picked, tuple) else picked
        return os.path.normpath(path) if path and self.view == "setup" else ""

    def add_folder(self) -> None:
        if folder := self._pick(lambda: QFileDialog.getExistingDirectory(self.bubble, "Folder for VS Code")):
            self._add("code", folder)

    def add_app(self) -> None:
        if app := self._pick(lambda: QFileDialog.getOpenFileName(self.bubble, "App", PROGRAMS_FOLDER, PROGRAMS)):
            self._add("app", app)

    def add_file(self) -> None:
        if file := self._pick(lambda: QFileDialog.getOpenFileName(self.bubble, "File")):
            self._add("file", file)

    def add_link(self) -> None:
        link = launcher.read_link(self.bubble.input.text())
        if not link:
            self.draw("Type a web address in the box first.")
            self.bubble.input.setFocus()
            return
        self.bubble.input.clear()
        self._add("link", link)

    def add_app_file(self, item: dict) -> None:
        if file := self._pick(lambda: QFileDialog.getOpenFileName(self.bubble, "File to open with the app")):
            self._set_items([{**other, "file": file} if other == item else other
                             for other in self._items(self.project)])

    def remove(self, item: dict) -> None:
        self._set_items([other for other in self._items(self.project) if other != item])
