"""The wizard window: walks along the bottom of the screen, can be dragged, petted, etc."""
import random
import sys
import time

from PySide6.QtCore import QPoint, QRect, Qt, QTimer, Signal
from PySide6.QtGui import QColor, QGuiApplication, QPainter, QRegion
from PySide6.QtWidgets import QWidget

from .sprites import SpriteSheet

FRAME_MS = {"idle": 380, "walk": 140, "talk": 170, "happy": 110, "sleep": 750, "cast": 260,
            "fall": 1000, "blink": 150}
GRAVITY = 1800.0  # px / s^2 (scaled by sprite scale / 3)
AIR = 0.65  # how much of the sideways speed is left after a second in the air
CALM_MS = 33  # Windows makes it about 47, which is enough for walking
FLYING_MS = 8  # so that every picture of a screen, also at 120 Hz, has him in a new place
HAND = 0.1  # seconds of the drag that say how fast he is thrown


class Mascot(QWidget):
    clicked = Signal()
    menu_requested = Signal(QPoint)
    moved = Signal()

    def __init__(self, settings: dict):
        super().__init__(None, Qt.FramelessWindowHint | Qt.WindowStaysOnTopHint | Qt.Tool
                         | Qt.WindowDoesNotAcceptFocus)
        self.setAttribute(Qt.WA_TranslucentBackground)
        self.setAttribute(Qt.WA_ShowWithoutActivating)
        self.setWindowTitle("Astro wizard")
        self.settings = settings
        self.sprites = SpriteSheet(settings.get("scale", 3))
        self.resize(*self.sprites.size)
        self.setCursor(Qt.PointingHandCursor)

        self.state = "idle"
        self.state_left = 2.0
        self.anim = "idle"
        self.frame = 0
        self.frame_acc = 0.0
        self.facing_left = False
        self.blink_left = 0.0
        self.talking = False
        self.still = False  # stops walking, while his bubble is open
        self.focusing = False  # so as not to distract
        self.sleeping = False
        self.target_x = None

        screen = QGuiApplication.primaryScreen().availableGeometry()
        self.fx = float(screen.left() + screen.width() * 0.75)
        self.fy = float(self.ground_y(screen))
        self.vy = 0.0
        self.airborne = False

        self._press_pos = None
        self._press_offset = None
        self._dragging = False
        self._last_drag = []  # (t, global pos) for throw velocity
        self.vx_throw = 0.0

        self._last_pm_key = None
        # In Windows, time.monotonic() can stay the same for 16 ms
        self._last_t = time.perf_counter()
        self.tick_timer = QTimer(self)
        self.tick_timer.timeout.connect(self.tick)
        self.tick_timer.start(CALM_MS)
        self.move(int(self.fx), int(self.fy))

    # ---------- geometry ----------
    def screen_rect(self) -> QRect:
        center = QPoint(int(self.fx) + self.width() // 2, int(self.fy) + self.height() // 2)
        scr = QGuiApplication.screenAt(center) or QGuiApplication.primaryScreen()
        return scr.availableGeometry()

    def ground_y(self, rect: QRect | None = None) -> int:
        rect = rect or self.screen_rect()
        return rect.bottom() - self.height() + self.sprites.below_feet * self.sprites.scale + 1

    def set_scale(self, scale: int):
        self.sprites.set_scale(scale)
        self.resize(*self.sprites.size)
        self.fy = float(self.ground_y())
        self._last_pm_key = None
        self.update()

    # ---------- behaviour api ----------
    def set_state(self, state, seconds=None):
        self.state = state
        self.state_left = seconds if seconds is not None else random.uniform(2.5, 7.0)
        self.frame = 0
        self.frame_acc = 0

    def celebrate(self, jump=True):
        if self.sleeping:
            self.wake()
        self.set_state("happy", 2.2)
        if jump and not self.airborne:
            self.throw(0.0, -620.0 * self.sprites.scale / 3)

    def throw(self, vx: float, vy: float):
        self.vx_throw, self.vy = vx, vy
        self.airborne = True
        self._last_t = time.perf_counter()  # the step begins now, not at the last calm one
        self._set_pace()

    def _set_pace(self):
        """Moving often takes more work, so only while it shows."""
        pace = FLYING_MS if self.airborne else CALM_MS
        if self.tick_timer.interval() != pace:
            self.tick_timer.setTimerType(Qt.PreciseTimer if self.airborne else Qt.CoarseTimer)
            self.tick_timer.setInterval(pace)

    def set_talking(self, on: bool):
        self.talking = on

    def sleep(self):
        self.sleeping = True
        self.set_state("sleep", 1e9)

    def wake(self):
        if self.sleeping:
            self.sleeping = False
            self.set_state("happy", 1.2)

    def walk_to(self, x):
        rect = self.screen_rect()
        self.target_x = max(rect.left(), min(x, rect.right() - self.width()))
        self.set_state("walk", 30)

    def anchor_rect(self) -> QRect:
        s = self.sprites.scale
        # top of the hat area, so the bubble tail points at the head
        return QRect(self.x() + 2 * s, self.y() + 2 * s, 18 * s, 28 * s)

    # ---------- main loop ----------
    def tick(self):
        now = time.perf_counter()
        dt = min(0.1, now - self._last_t)
        self._last_t = now
        rect = self.screen_rect()
        ground = self.ground_y(rect)

        if self._dragging:
            anim = "fall"
        else:
            if self.airborne or self.fy < ground - 1:
                self.airborne = True
                self.vy += GRAVITY * self.sprites.scale / 3 * dt
                self.fy += self.vy * dt
                self.fx += self.vx_throw * dt
                self.vx_throw *= AIR ** dt
                left, right = rect.left(), rect.right() - self.width()
                if not left <= self.fx <= right:
                    # Back inside, or the next step would turn him around again
                    self.vx_throw = abs(self.vx_throw) * (0.5 if self.fx < left else -0.5)
                    self.fx = max(left, min(self.fx, right))
                if self.fy >= ground:
                    self.fy = ground
                    if self.vy > 500:
                        self.vy = -self.vy * 0.28
                    else:
                        self.vy = 0
                        self.vx_throw = 0
                        self.airborne = False
            if self.fy > ground:  # taskbar moved / screen changed
                self.fy = ground
            anim = self._update_state(dt, rect)
        self._set_pace()

        self.fx = max(rect.left() - self.width() * 0.3, min(self.fx, rect.right() - self.width() * 0.7))

        # animation frames
        if anim != self.anim:
            self.anim = anim
            self.frame = 0
            self.frame_acc = 0
        self.frame_acc += dt * 1000
        step = FRAME_MS.get(self.anim, 300)
        while self.frame_acc >= step:
            self.frame_acc -= step
            self.frame += 1

        if self.anim == "idle" and not self.talking:
            self.blink_left -= dt
            if self.blink_left < -random.uniform(2.0, 5.0):
                self.blink_left = 0.15
        target = QPoint(int(self.fx), int(self.fy))
        if self.pos() != target:
            self.move(target)
            self.moved.emit()
        self.update()

    def _update_state(self, dt, rect) -> str:
        self.state_left -= dt
        if self.sleeping:
            return "sleep"
        if self.state == "happy":
            if self.state_left <= 0:
                self.set_state("idle")
            return "happy"
        if self.talking:
            return "talk"
        if self.still or self.focusing:
            return "idle"
        if self.state == "walk" and self.target_x is not None and not self.airborne:
            speed = 38.0 * self.settings.get("walk_speed", 1.2) * self.sprites.scale / 3
            dx = self.target_x - self.fx
            self.facing_left = dx < 0
            if abs(dx) <= speed * dt or self.state_left <= 0:
                self.fx = self.target_x if abs(dx) <= speed * dt else self.fx
                self.target_x = None
                self.set_state("idle")
            else:
                self.fx += speed * dt * (1 if dx > 0 else -1)
                return "walk"
        if self.state == "cast":
            if self.state_left <= 0:
                self.set_state("idle")
            return "cast"
        # idle: decide something new
        if self.state_left <= 0 and not self.airborne:
            r = random.random()
            if self.settings.get("wander", True) and r < 0.55:
                span = rect.width() - self.width()
                dist = random.uniform(80, max(120, span * 0.35)) * random.choice((-1, 1))
                self.walk_to(int(self.fx + dist))
            elif r < 0.7:
                self.set_state("cast", random.uniform(1.5, 2.5))
            else:
                self.set_state("idle")
        return "idle"

    # ---------- painting ----------
    def paintEvent(self, _):
        anim = self.anim
        if anim == "idle" and self.blink_left > 0:
            anim = "blink"
        pm = self.sprites.get(anim, self.frame, self.facing_left)
        p = QPainter(self)
        p.setRenderHint(QPainter.SmoothPixmapTransform, False)
        p.drawPixmap(0, 0, pm)
        if self.sleeping:
            self._draw_z(p)
        p.end()
        if sys.platform.startswith("linux"):
            key = (anim, self.frame % self.sprites.count(anim), self.facing_left, self.sleeping)
            if key != self._last_pm_key:
                self._last_pm_key = key
                region = QRegion(pm.mask())
                if self.sleeping:
                    region = region.united(QRegion(self._z_rect()))
                self.setMask(region)

    def _z_rect(self):
        s = self.sprites.scale
        return QRect(13 * s, 0, 8 * s, 10 * s)

    def _draw_z(self, p):
        s = self.sprites.scale
        phase = (self.frame % 2)
        ink = QColor(255, 250, 235)
        out = QColor(34, 26, 56)
        # little pixel "z" glyphs drifting up
        for i, (zx, zy) in enumerate(((13, 6), (17, 1))):
            zy -= phase
            pts = [(0, 0), (1, 0), (2, 0), (3, 0), (2, 1), (1, 2), (0, 3), (1, 3), (2, 3), (3, 3)]
            for (px, py) in pts:
                p.fillRect((zx + px) * s - 1, (zy + py) * s - 1, s + 2, s + 2, out)
            for (px, py) in pts:
                p.fillRect((zx + px) * s, (zy + py) * s, s, s, ink)

    # ---------- mouse ----------
    def mousePressEvent(self, e):
        if e.button() == Qt.LeftButton:
            self._press_pos = e.globalPosition().toPoint()
            self._press_offset = self._press_pos - self.pos()
            self._last_drag = [(time.perf_counter(), self._press_pos)]
        elif e.button() == Qt.RightButton:
            self.menu_requested.emit(e.globalPosition().toPoint())

    def mouseMoveEvent(self, e):
        if self._press_pos is None:
            return
        gp = e.globalPosition().toPoint()
        if not self._dragging and (gp - self._press_pos).manhattanLength() > 6:
            self._dragging = True
            self.wake()
            self.airborne = False
            self.vy = 0
        if self._dragging:
            np = gp - self._press_offset
            self.fx, self.fy = float(np.x()), float(np.y())
            self.move(np)
            self.moved.emit()
            now = time.perf_counter()
            self._last_drag = [(t, p) for t, p in self._last_drag if now - t <= HAND] + [(now, gp)]

    def mouseReleaseEvent(self, e):
        if e.button() != Qt.LeftButton:
            return
        if self._dragging:
            self._dragging = False
            self.throw(*self._hand_speed())
            self.set_state("idle", 1.5)
        elif self._press_pos is not None:
            self.wake()
            self.clicked.emit()
        self._press_pos = None

    def _hand_speed(self) -> tuple[float, float]:
        """Across and down. Nothing when the hand stopped before letting go."""
        now = time.perf_counter()
        recent = [(t, p) for t, p in self._last_drag if now - t <= HAND]
        if len(recent) < 2:
            return 0.0, 0.0
        (t0, p0), (t1, p1) = recent[0], recent[-1]
        dt = max(0.016, t1 - t0)
        return (max(-1500.0, min(1500.0, (p1.x() - p0.x()) / dt)),
                max(-1200.0, min(1200.0, (p1.y() - p0.y()) / dt)))
