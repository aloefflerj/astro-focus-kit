"""The frame of the bubbles that open when he is clicked: a title, a note and rows that scroll."""
from PySide6.QtCore import QEvent, QRect, Qt, Signal
from PySide6.QtWidgets import (QFrame, QLabel, QLayout, QPushButton, QScrollArea, QVBoxLayout,
                               QWidget)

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

def make_label(text: str, width: int, size: int = 10, bold: bool = False, space: int = 0) -> QLabel:
    label = QLabel(text)
    label.setTextFormat(Qt.PlainText)  # it shows what people typed
    label.setWordWrap(True)
    label.setFont(pixel_font(size, bold))
    label.setFixedWidth(width)
    label.setContentsMargins(0, space, 0, 0)
    label.setFixedHeight(label.heightForWidth(width))
    return label

def make_button(text: str, action, name: str = "") -> QPushButton:
    button = QPushButton(text)
    button.setAccessibleName(name or text)
    button.setFont(pixel_font(9))
    button.setCursor(Qt.PointingHandCursor)
    button.clicked.connect(lambda: action())
    return button


class Panel(QWidget):
    closed = Signal()

    def __init__(self, title: str, unit: int = 3):
        super().__init__(None, Qt.FramelessWindowHint | Qt.WindowStaysOnTopHint | Qt.Tool)
        self.setAttribute(Qt.WA_TranslucentBackground)
        self.setWindowTitle(f"Astro {title.lower()}")
        self.setStyleSheet(STYLE)
        self.unit, self.tail_x = unit, 40
        self.stay_open = False  # while a file dialog is in front

        self.title = make_label(title, WIDTH, 13, True)
        self.note = QLabel()
        self.note.setTextFormat(Qt.PlainText)
        self.note.setWordWrap(True)
        self.note.setFixedWidth(WIDTH)
        self.note.setFont(pixel_font(9, False))
        self.area = QScrollArea()
        self.area.setFrameShape(QFrame.NoFrame)
        self.area.setHorizontalScrollBarPolicy(Qt.ScrollBarAlwaysOff)
        self.area.setFixedWidth(WIDTH + 14)
        self.body = QVBoxLayout(self)
        pad = 5 * unit
        self.body.setContentsMargins(pad, pad, pad, pad + 4 * unit)  # room for the tail
        self.body.setSpacing(8)
        self.body.setSizeConstraint(QLayout.SetFixedSize)
        for widget in (self.title, self.note, self.area):
            self.body.addWidget(widget)

    def show_rows(self, widgets: list[QWidget], note: str = "") -> None:
        """Draws the rows again, at the same place of the scroll."""
        self.note.setText(note)
        self.note.setVisible(bool(note))
        rows = QWidget(objectName="rows")
        layout = QVBoxLayout(rows)
        layout.setContentsMargins(0, 0, 0, 0)
        layout.setSpacing(2)
        for widget in widgets:
            layout.addWidget(widget)
        scrolled = self.area.verticalScrollBar().value()
        # Not deleted at once: this can run inside a click on one of the old rows
        if old := self.area.takeWidget():
            old.deleteLater()
        self.area.setWidget(rows)
        for widget in rows.findChildren(QWidget):
            widget.ensurePolished()  # the style changes the sizes
        layout.invalidate()
        rows.adjustSize()
        self.area.setFixedHeight(min(rows.sizeHint().height(), MAX_ROWS_HEIGHT))
        self.area.setVisible(bool(widgets))
        self.adjustSize()
        self.area.verticalScrollBar().setValue(scrolled)

    def place(self, anchor: QRect, screen: QRect) -> None:
        self.tail_x = place_above(self, anchor, screen, self.unit)

    def paintEvent(self, _):
        paint_bubble(self, self.unit, ACCENT["info"], self.tail_x)

    def keyPressEvent(self, event):
        if event.key() == Qt.Key_Escape:
            self.hide()

    def event(self, event):
        if event.type() == QEvent.WindowDeactivate and not self.stay_open:  # a click anywhere else
            self.hide()
        return super().event(event)

    def hideEvent(self, _):
        self.closed.emit()
