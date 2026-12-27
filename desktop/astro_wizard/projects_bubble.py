"""How the projects look: the list, what each one opens, and "What's next?"."""
from PySide6.QtWidgets import QHBoxLayout, QLineEdit, QVBoxLayout, QWidget

from . import launcher
from .astro import Project
from .bubble import pixel_font
from .panel import WIDTH, Panel, make_button, make_label


def _buttons(*buttons) -> QWidget:
    row = QWidget()
    layout = QHBoxLayout(row)
    layout.setContentsMargins(0, 2, 0, 2)
    for button in buttons:
        layout.addWidget(button)
    layout.addStretch()
    return row


class ProjectsBubble(Panel):
    """`actions` is the Projects that owns it."""

    def __init__(self):
        super().__init__("Projects")
        self.input = QLineEdit()
        self.input.setFont(pixel_font(10, False))
        self.input.setFixedWidth(WIDTH)
        self.input.returnPressed.connect(lambda: self.on_enter())
        self.on_enter = lambda: None
        self.footer = QVBoxLayout()
        self.footer.setSpacing(0)
        self.body.addWidget(self.input)
        self.body.addLayout(self.footer)

    def _show(self, rows, note, footer, box: str = "", limit: int = 130, on_enter=None) -> None:
        while self.footer.count():
            old = self.footer.takeAt(0).widget()
            old.hide()
            old.deleteLater()
        for buttons in footer:
            row = _buttons(*buttons)
            self.footer.addWidget(row)
            row.show()  # now, so that the bubble gets the right size
        self.input.setVisible(bool(box))
        self.input.setPlaceholderText(box)
        self.input.setAccessibleName(box)
        self.input.setMaxLength(limit)
        self.on_enter = on_enter or (lambda: None)
        self.show_rows(rows, note)

    def show_list(self, actions, projects: list[Project], opened: dict | None, note: str, loaded: bool) -> None:
        rows = []
        for project in projects:
            is_open = bool(opened) and opened["id"] == project.id
            rows.append(make_label(project.name, WIDTH, 10, True, space=6))
            rows.append(make_label(f"Next: {project.next or 'not decided yet'}", WIDTH))
            if is_open and project.last:
                rows.append(make_label(f"Last time: {project.last}", WIDTH))
            buttons = [make_button("Open again" if is_open else "Open",
                                   lambda p=project: actions.open(p), f"Open {project.name}")]
            if is_open:
                buttons.insert(0, make_button("Stop", lambda p=project: actions.ask(p), f"Stop {project.name}"))
            buttons.append(make_button("Apps", lambda p=project: actions.set_up(p), f"Apps of {project.name}"))
            rows.append(_buttons(*buttons))
        if loaded and not projects:
            rows.append(make_label("No projects yet. Add them on the website.", WIDTH))
        self._show(rows, note, [[make_button("Today", actions.wizard.open_panel),
                                 make_button("Open Astro", actions.wizard.open_website)]])

    def show_question(self, actions, project: Project, note: str, saving: bool) -> None:
        rows = [make_label(project.name, WIDTH, 10, True)]
        if project.next:
            rows.append(make_label(f"Now: {project.next}", WIDTH))
        rows.append(make_label("Before you stop: what's next?", WIDTH, space=6))
        buttons = [make_button("Save", actions.answer),
                   make_button("Same step" if project.next else "Skip", actions.same_step),
                   make_button("Back", actions.back)]
        for button in buttons:
            button.setEnabled(not saving)
        self._show(rows, note, [buttons], "The next step", on_enter=actions.answer)

    def show_setup(self, actions, project: Project, items: list[dict], note: str) -> None:
        rows = [make_label(f"{project.name} opens", WIDTH, 10, True),
                make_label("This list stays on this computer.", WIDTH, 9)]
        for item in items:
            name = launcher.name(item)
            buttons = [make_button("Remove", lambda i=item: actions.remove(i), f"Remove {name}")]
            if item["kind"] == "app" and not item.get("file") and not item["target"].lower().endswith(".url"):
                buttons.insert(0, make_button("With a file", lambda i=item: actions.add_app_file(i),
                                              f"Open a file with {name}"))
            rows += [make_label(name, WIDTH, space=6), _buttons(*buttons)]
        self._show(rows, note, [
            [make_button("+ VS Code folder", actions.add_folder), make_button("+ App", actions.add_app)],
            [make_button("+ File", actions.add_file), make_button("+ Link", actions.add_link),
             make_button("Done", actions.back)]],
            "Web address, for + Link", 2000, actions.add_link)
