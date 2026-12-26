"""The bubble that opens when he is clicked: what today has, and a box to write things down."""
from PySide6.QtCore import QEvent, QRect, Qt, Signal
from PySide6.QtWidgets import (QCheckBox, QFrame, QHBoxLayout, QLabel, QLayout, QLineEdit,
                               QPushButton, QScrollArea, QVBoxLayout, QWidget)

from .astro import Today
from .bubble import ACCENT, INK, paint_bubble, pixel_font, place_above

WIDTH = 300
MAX_ROWS_HEIGHT = 380
STYLE = f"""
QLabel, QCheckBox {{ color: {INK.name()}; background: transparent; }}
QScrollArea, QWidget#rows {{ background: transparent; }}
QLineEdit {{ color: {INK.name()}; background: white; border: 2px solid {INK.name()}; padding: 5px; }}
QCheckBox::indicator {{ width: 14px; height: 14px; background: white; border: 2px solid {INK.name()}; }}
QCheckBox::indicator:focus, QCheckBox::indicator:hover {{ border-color: {ACCENT['info'].name()}; }}
QCheckBox::indicator:checked {{ background: {ACCENT['done'].name()}; }}
QPushButton {{ color: white; background: {ACCENT['info'].name()}; border: 2px solid {INK.name()};
    padding: 5px 10px; }}
QPushButton:hover, QPushButton:focus {{ background: {ACCENT['info'].lighter(125).name()}; }}
QPushButton:disabled {{ background: #9a93ab; }}
"""


def _label(text: str, width: int, size: int = 10, bold: bool = False) -> QLabel:
    label = QLabel(text)
    label.setTextFormat(Qt.PlainText)  # it shows what people typed
    label.setWordWrap(True)
    label.setFont(pixel_font(size, bold))
    label.setFixedWidth(width)
    label.setFixedHeight(label.heightForWidth(width))
    return label


class Row(QWidget):
    ticked = Signal(bool)

    def __init__(self, text: str, done: bool):
        super().__init__()
        self.box = QCheckBox()
        self.box.setChecked(done)
        self.box.setAccessibleName(text)
        self.box.clicked.connect(self.ticked)
        label = _label(text, WIDTH - 30)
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


class TodayBubble(QWidget):
    closed = Signal()
    task_ticked = Signal(object, bool)
    routine_ticked = Signal(object, bool)
    written = Signal(str)
    website = Signal()

    def __init__(self, unit: int = 3):
        super().__init__(None, Qt.FramelessWindowHint | Qt.WindowStaysOnTopHint | Qt.Tool)
        self.setAttribute(Qt.WA_TranslucentBackground)
        self.setWindowTitle("Astro today")
        self.setStyleSheet(STYLE)
        self.unit, self.tail_x = unit, 40

        self.title = _label("Today", WIDTH, 13, True)
        self.note = QLabel()
        self.note.setWordWrap(True)
        self.note.setFixedWidth(WIDTH)
        self.note.setFont(pixel_font(9, False))
        self.area = QScrollArea()
        self.area.setFrameShape(QFrame.NoFrame)
        self.area.setHorizontalScrollBarPolicy(Qt.ScrollBarAlwaysOff)
        self.area.setFixedWidth(WIDTH + 14)
        self.input = QLineEdit()
        self.input.setPlaceholderText("Write it down for later")
        self.input.setAccessibleName("Write it down for later")
        self.input.setMaxLength(200)
        self.input.setFont(pixel_font(10, False))
        self.input.returnPressed.connect(self._write)
        self.save = QPushButton("Save")
        self.save.clicked.connect(self._write)
        open_site = QPushButton("Open Astro")
        open_site.clicked.connect(self.website)
        for button in (self.save, open_site):
            button.setFont(pixel_font(9))
            button.setCursor(Qt.PointingHandCursor)

        writing = QHBoxLayout()
        writing.addWidget(self.input, 1)
        writing.addWidget(self.save)
        layout = QVBoxLayout(self)
        pad = 5 * unit
        layout.setContentsMargins(pad, pad, pad, pad + 4 * unit)  # room for the tail
        layout.setSpacing(8)
        layout.setSizeConstraint(QLayout.SetFixedSize)
        for widget in (self.title, self.note, self.area):
            layout.addWidget(widget)
        layout.addLayout(writing)
        layout.addWidget(open_site, 0, Qt.AlignLeft)

    def show_today(self, today: Today | None, note: str = "") -> None:
        """Draws the lists again. What is being typed stays."""
        self.note.setText(note)
        self.note.setVisible(bool(note))
        rows = QWidget(objectName="rows")
        layout = QVBoxLayout(rows)
        layout.setContentsMargins(0, 0, 0, 0)
        layout.setSpacing(2)
        if today:
            self._add_lists(layout, today)
        scrolled = self.area.verticalScrollBar().value()
        focused = [box is self.focusWidget() for box in self._boxes()]
        # Not deleted at once: this can run inside a click on one of the old rows
        if old := self.area.takeWidget():
            old.deleteLater()
        self.area.setWidget(rows)
        for widget in rows.findChildren(QWidget):
            widget.ensurePolished()  # the style changes the sizes
        layout.invalidate()
        rows.adjustSize()
        self.area.setFixedHeight(min(rows.sizeHint().height(), MAX_ROWS_HEIGHT))
        self.area.setVisible(today is not None)
        self.adjustSize()
        self.area.verticalScrollBar().setValue(scrolled)
        for box, had_focus in zip(self._boxes(), focused):
            if had_focus:  # so that Tab and the space bar go on from the same place
                box.setFocus()

    def _boxes(self) -> list[QCheckBox]:
        rows = self.area.widget()
        return rows.findChildren(QCheckBox) if rows else []

    def _add_lists(self, layout: QVBoxLayout, today: Today) -> None:
        def heading(text):
            layout.addSpacing(6)
            layout.addWidget(_label(text, WIDTH, 10, True))

        def row(text, item, signal):
            line = Row(text, item.done)
            line.ticked.connect(lambda done: signal.emit(item, done))
            layout.addWidget(line)

        heading("Tasks")
        if not today.tasks:
            layout.addWidget(_label("Nothing here.", WIDTH))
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
            layout.addWidget(_label(f"{name}\n{text}", WIDTH))

    def _write(self) -> None:
        text = self.input.text().strip()
        if text and self.save.isEnabled():
            self.save.setEnabled(False)
            self.written.emit(text)

    def write_finished(self, saved: bool) -> None:
        self.save.setEnabled(True)
        if saved:
            self.input.clear()

    def place(self, anchor: QRect, screen: QRect) -> None:
        self.tail_x = place_above(self, anchor, screen, self.unit)

    def paintEvent(self, _):
        paint_bubble(self, self.unit, ACCENT["info"], self.tail_x)

    def keyPressEvent(self, event):
        if event.key() == Qt.Key_Escape:
            self.hide()

    def event(self, event):
        if event.type() == QEvent.WindowDeactivate:  # a click anywhere else
            self.hide()
        return super().event(event)

    def hideEvent(self, _):
        self.closed.emit()
