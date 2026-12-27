"""The bubble that opens when he is clicked: what today has, and a box to write things down."""
from PySide6.QtCore import Qt, Signal
from PySide6.QtWidgets import QCheckBox, QHBoxLayout, QLineEdit, QWidget

from .astro import Today
from .bubble import pixel_font
from .panel import WIDTH, Panel, make_button, make_label


class Row(QWidget):
    ticked = Signal(bool)

    def __init__(self, text: str, done: bool):
        super().__init__()
        self.box = QCheckBox()
        self.box.setChecked(done)
        self.box.setAccessibleName(text)
        self.box.clicked.connect(self.ticked)
        label = make_label(text, WIDTH - 30)
        font = label.font()
        font.setStrikeOut(done)
        label.setFont(font)
        layout = QHBoxLayout(self)
        layout.setContentsMargins(0, 3, 0, 3)
        layout.setSpacing(4)
        layout.addWidget(self.box, 0, Qt.AlignTop)
        layout.addWidget(label, 1)

    def mouseReleaseEvent(self, event):  # the text ticks too
        self.box.click()


class TodayBubble(Panel):
    task_ticked = Signal(object, bool)
    routine_ticked = Signal(object, bool)
    written = Signal(str)
    projects = Signal()
    focus = Signal()
    website = Signal()

    def __init__(self):
        super().__init__("Today")
        self.input = QLineEdit()
        self.input.setPlaceholderText("Write it down for later")
        self.input.setAccessibleName("Write it down for later")
        self.input.setMaxLength(200)
        self.input.setFont(pixel_font(10, False))
        self.input.returnPressed.connect(self._write)
        self.save = make_button("Save", self._write)
        writing = QHBoxLayout()
        writing.addWidget(self.input, 1)
        writing.addWidget(self.save)
        links = QHBoxLayout()
        links.addWidget(make_button("Projects", self.projects.emit))
        links.addWidget(make_button("Focus", self.focus.emit))
        links.addWidget(make_button("Open Astro", self.website.emit))
        links.addStretch()
        self.body.addLayout(writing)
        self.body.addLayout(links)

    def show_today(self, today: Today | None, note: str = "") -> None:
        """Draws the lists again. What is being typed stays."""
        focused = [box is self.focusWidget() for box in self._boxes()]
        self.show_rows(self._lists(today) if today else [], note)
        for box, had_focus in zip(self._boxes(), focused):
            if had_focus:  # so that Tab and the space bar go on from the same place
                box.setFocus()

    def _boxes(self) -> list[QCheckBox]:
        rows = self.area.widget()
        return rows.findChildren(QCheckBox) if rows else []

    def _lists(self, today: Today) -> list[QWidget]:
        rows = []

        def heading(text):
            rows.append(make_label(text, WIDTH, 10, True, space=6))

        def row(text, item, signal):
            line = Row(text, item.done)
            line.ticked.connect(lambda done: signal.emit(item, done))
            rows.append(line)

        heading("Tasks")
        if not today.tasks:
            rows.append(make_label("Nothing here.", WIDTH))
        for task in today.tasks:
            row(task.title, task, self.task_ticked)
        if today.routines:
            heading("Routines")
        for routine in today.routines:
            streak = f" ({routine.streak} in a row)" if routine.streak > 1 else ""
            row(f"{routine.time} {routine.name}{streak}".strip(), routine, self.routine_ticked)
        if today.tracks:
            heading("Study")
        for name, text in today.tracks:
            rows.append(make_label(f"{name}\n{text}", WIDTH))
        return rows

    def _write(self) -> None:
        text = self.input.text().strip()
        if text and self.save.isEnabled():
            self.save.setEnabled(False)
            self.written.emit(text)

    def write_finished(self, saved: bool) -> None:
        self.save.setEnabled(True)
        if saved:
            self.input.clear()
