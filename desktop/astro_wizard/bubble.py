"""Pixel-style speech bubble that floats above the wizard."""
from PySide6.QtCore import QPoint, QRect, Qt, QTimer, Signal
from PySide6.QtGui import QColor, QFont, QPainter
from PySide6.QtWidgets import QHBoxLayout, QLabel, QLayout, QPushButton, QVBoxLayout, QWidget

ACCENT = {
    "info": QColor(110, 78, 196),
    "done": QColor(90, 170, 90),
    "reminder": QColor(200, 70, 110),
    "problem": QColor(230, 120, 60),
}
INK = QColor(34, 26, 56)
PAPER = QColor(255, 250, 235)


def pixel_font(size=10, bold=True):
    f = QFont()
    for fam in ("Press Start 2P", "VT323", "Silkscreen", "Consolas", "DejaVu Sans Mono", "Monospace"):
        f.setFamily(fam)
        if QFont(fam).exactMatch():
            break
    f.setStyleHint(QFont.Monospace)
    f.setPointSize(size)
    f.setBold(bold)
    f.setStyleStrategy(QFont.NoAntialias)
    return f


def place_above(widget: QWidget, anchor: QRect, screen: QRect, unit: int) -> int:
    """Puts a bubble over the wizard, inside his screen. Returns where its tail goes."""
    w, h = widget.width(), widget.height()
    x = max(screen.left() + 4, min(anchor.center().x() - w // 2, screen.right() - w - 4))
    y = max(screen.top(), anchor.top() - h + 2 * unit)
    if widget.pos() != QPoint(x, y):
        widget.move(x, y)
        widget.update()
    return max(6 * unit, min(anchor.center().x() - x - unit * 3, w - 9 * unit))


def paint_bubble(widget: QWidget, u: int, accent: QColor, tail_x: int) -> None:
    p = QPainter(widget)
    p.setRenderHint(QPainter.Antialiasing, False)
    w, h = widget.width(), widget.height() - 4 * u

    def box(x, y, bw, bh, c):
        p.fillRect(x, y, bw, bh, c)

    # outline (cut corners for a pixel look)
    box(u, 0, w - 2 * u, h, INK)
    box(0, u, w, h - 2 * u, INK)
    # accent ring
    box(2 * u, u, w - 4 * u, h - 2 * u, accent)
    box(u, 2 * u, w - 2 * u, h - 4 * u, accent)
    # paper
    box(3 * u, 2 * u, w - 6 * u, h - 4 * u, PAPER)
    box(2 * u, 3 * u, w - 4 * u, h - 6 * u, PAPER)
    # tail (stepped triangle)
    tx = tail_x
    for i in range(4):
        y = h - u + i * u
        box(tx + i * u, y, (8 - 2 * i) * u, u, INK)
        if 6 - 2 * i > 0:
            box(tx + (i + 1) * u, y, (6 - 2 * i) * u, u, accent)
    p.end()


class Bubble(QWidget):
    finished = Signal()

    def __init__(self, unit=3):
        super().__init__(None, Qt.FramelessWindowHint | Qt.WindowStaysOnTopHint | Qt.Tool
                         | Qt.WindowDoesNotAcceptFocus)
        self.setAttribute(Qt.WA_TranslucentBackground)
        self.setAttribute(Qt.WA_ShowWithoutActivating)
        self.u = unit
        self.kind = "info"
        self.tail_x = 40
        self.queue = []
        self.current = None

        self.label = QLabel()
        self.label.setWordWrap(True)
        self.label.setTextFormat(Qt.PlainText)  # it shows what people typed
        self.label.setFont(pixel_font(10))
        self.label.setStyleSheet(f"color: {INK.name()}; background: transparent;")
        self.label.setMaximumWidth(280)
        self.label.setMinimumWidth(190)
        self.label.setAlignment(Qt.AlignCenter)

        self.btn_row = QHBoxLayout()
        self.btn_row.setSpacing(10)

        lay = QVBoxLayout(self)
        pad = 4 * self.u
        lay.setContentsMargins(pad, pad, pad, pad + 4 * self.u)  # room for tail
        lay.setSpacing(6)
        lay.setSizeConstraint(QLayout.SetFixedSize)
        lay.addWidget(self.label)
        lay.addLayout(self.btn_row)

        self.timer = QTimer(self)
        self.timer.setSingleShot(True)
        self.timer.timeout.connect(self.dismiss)

    # ---------- queue ----------
    def say(self, text, kind="info", actions=None, duration=6000):
        self.queue.append((text, kind, actions or [], duration))
        if self.current is None:
            self._next()

    def busy(self):
        return self.current is not None

    def _next(self):
        if not self.queue:
            self.current = None
            self.hide()
            self.finished.emit()
            return
        self.current = self.queue.pop(0)
        text, kind, actions, duration = self.current
        self.kind = kind
        self.label.setText(text)
        while self.btn_row.count():
            w = self.btn_row.takeAt(0).widget()
            if w:
                w.hide()
                w.setParent(None)
                w.deleteLater()
        for label, cb in actions:
            b = QPushButton(label)
            b.setFont(pixel_font(9))
            b.setCursor(Qt.PointingHandCursor)
            b.setMinimumWidth(b.fontMetrics().horizontalAdvance(label) + 28)
            acc = ACCENT.get(kind, ACCENT["info"])
            b.setStyleSheet(
                f"QPushButton {{ background: {acc.name()}; color: white; border: 2px solid {INK.name()};"
                f" padding: 3px 8px; }} QPushButton:hover {{ background: {acc.lighter(120).name()}; }}")
            b.clicked.connect(lambda _=False, cb=cb: self._action(cb))
            self.btn_row.addWidget(b)
        self.adjustSize()
        self.show()
        self.raise_()
        # with buttons, wait longer (user may be away)
        self.timer.start(duration if not actions else max(duration, 45000))

    def _action(self, cb):
        self.dismiss()
        cb()

    def clear(self):
        self.queue.clear()
        self.dismiss()

    def dismiss(self):
        self.timer.stop()
        self.current = None
        self._next()

    # ---------- placement ----------
    def place_above(self, anchor: QRect, screen_rect: QRect):
        self.tail_x = place_above(self, anchor, screen_rect, self.u)

    # ---------- painting ----------
    def mousePressEvent(self, e):
        if e.button() == Qt.LeftButton and not (self.current and self.current[2]):
            self.dismiss()

    def paintEvent(self, _):
        paint_bubble(self, self.u, ACCENT.get(self.kind, ACCENT["info"]), self.tail_x)
