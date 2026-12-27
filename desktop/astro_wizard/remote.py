"""Opening projects that were asked for on the phone. Astro only says which project: what it
opens is the list on this computer."""
import platform
import uuid

from PySide6.QtCore import QObject

from .astro import NotChosen


class Remote(QObject):
    def __init__(self, wizard):
        super().__init__(wizard)
        self.wizard = wizard
        self.asking = False

    @property
    def on(self) -> bool:
        return bool(self.wizard.settings["remote"])

    def turn(self, on: bool) -> None:
        astro, computer = self.wizard.astro, self.wizard.settings["remote"]
        if not on:
            self.wizard._set("remote", "")
            self.wizard._run(lambda: astro.forget_computer(computer), lambda *_: None)
            return
        computer, name = uuid.uuid4().hex, platform.node()[:60] or "Windows PC"

        def chosen(_result, error):
            if astro is not self.wizard.astro:
                return
            if error:
                self.wizard.say("Could not save. Try again.", "problem")
                return
            self.wizard._set("remote", computer)
            self.wizard.say(f'Done! On the phone, press "Open on {name}" on a project.', duration=9000)
        self.wizard._run(lambda: astro.choose_computer(computer, name), chosen)

    def check(self) -> None:
        astro, computer = self.wizard.astro, self.wizard.settings["remote"]
        if not astro or not computer or self.asking:
            return
        self.asking = True

        def checked(request, error):
            self.asking = False
            if astro is not self.wizard.astro or computer != self.wizard.settings["remote"]:
                return
            if isinstance(error, NotChosen):
                self.wizard._set("remote", "")
                self.wizard.say("This computer doesn't open projects for your phone any more.")
            elif request:
                self.wizard.projects.open_for_phone(
                    request.project_id, lambda status: self._answer(astro, request, status))
        self.wizard._run(lambda: astro.next_request(computer), checked)

    def _answer(self, astro, request, status: str) -> None:
        self.wizard._run(lambda: astro.answer_request(request, status), lambda *_: None)
