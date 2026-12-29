"""How he moves. The clock is moved by hand, so nothing here depends on how fast the computer is."""
import os
import unittest
from unittest.mock import patch

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")

try:
    from PySide6.QtCore import QEvent, QPointF, Qt
    from PySide6.QtGui import QMouseEvent
    from PySide6.QtWidgets import QApplication
except ImportError as error:
    raise unittest.SkipTest("PySide6 isn't installed") from error

from astro_wizard import mascot
from astro_wizard.mascot import Mascot


qt = QApplication.instance() or QApplication([])


class Throw(unittest.TestCase):
    def setUp(self):
        self.now = 100.0
        clock = patch.object(mascot.time, "perf_counter", lambda: self.now)
        clock.start()
        self.addCleanup(clock.stop)
        self.mascot = Mascot({"scale": 3, "wander": False})
        self.mascot.tick_timer.stop()
        self.addCleanup(self.mascot.deleteLater)
        self.rect = self.mascot.screen_rect()
        self.right = self.rect.right() - self.mascot.width()

    def tick(self, seconds: float) -> None:
        self.now += seconds
        self.mascot.tick()

    def mouse(self, kind, x: float, y: float) -> None:
        point = QPointF(x, y)
        event = QMouseEvent(kind, point, point, Qt.LeftButton, Qt.LeftButton, Qt.NoModifier)
        {QEvent.MouseButtonPress: self.mascot.mousePressEvent, QEvent.MouseMove: self.mascot.mouseMoveEvent,
         QEvent.MouseButtonRelease: self.mascot.mouseReleaseEvent}[kind](event)

    def drag(self, step: float, steps: int, pixels: float) -> None:
        """Moves the mouse to the right, `pixels` every `step` seconds."""
        x, y = self.mascot.x() + 20.0, self.mascot.y() + 20.0
        self.mouse(QEvent.MouseButtonPress, x, y)
        for _ in range(steps):
            self.now += step
            x += pixels
            self.mouse(QEvent.MouseMove, x, y)
        self.end = x, y

    def release(self) -> None:
        self.mouse(QEvent.MouseButtonRelease, *self.end)

    def land(self, step: float) -> float:
        self.mascot.fx, self.mascot.fy = self.rect.left() + 50.0, self.rect.top() + 50.0
        self.mascot.throw(200.0, 0.0)
        for _ in range(2000):
            self.tick(step)
            if not self.mascot.airborne:
                return self.mascot.fx
        self.fail("He never landed")

    def test_moves_often_only_while_in_the_air(self):
        timer = self.mascot.tick_timer
        calm = timer.interval()
        self.mascot.fy = float(self.rect.top())
        self.mascot.throw(100.0, 0.0)
        self.assertLessEqual(timer.interval(), 8)
        self.assertEqual(timer.timerType(), Qt.PreciseTimer)
        self.tick(0.008)
        self.assertLessEqual(timer.interval(), 8)
        while self.mascot.airborne:
            self.tick(0.03)
        self.assertEqual(timer.interval(), calm)
        self.assertEqual(timer.timerType(), Qt.CoarseTimer)

    def test_jumps_as_smoothly(self):
        self.mascot.celebrate()
        self.assertLessEqual(self.mascot.tick_timer.interval(), 8)

    def test_lands_in_about_the_same_place_however_often_he_moves(self):
        self.assertAlmostEqual(self.land(0.008), self.land(0.032), delta=12)

    def test_bounces_off_the_edge_once(self):
        for edge, speed in ((self.right, 1200.0), (self.rect.left(), -1200.0)):
            for step in (0.008, 0.033):
                self.mascot.fx, self.mascot.fy = float(edge), float(self.rect.top())
                self.mascot.throw(speed, -300.0)
                self.tick(step)
                for _ in range(10):
                    self.assertLess(self.mascot.vx_throw * speed, 0, (edge, step))
                    self.tick(step / 4)
                self.assertTrue(self.rect.left() <= self.mascot.fx <= self.right)

    def test_goes_as_fast_as_the_hand_with_any_mouse(self):
        for step in (0.001, 0.008, 0.016):
            self.mascot.move(self.rect.left() + 10, self.rect.top() + 10)
            self.drag(step, int(0.2 / step), 600 * step)
            self.release()
            self.assertAlmostEqual(self.mascot.vx_throw, 600, delta=40, msg=step)

    def test_only_falls_when_the_hand_stopped_first(self):
        self.drag(0.008, 20, 8)
        self.now += 0.3
        self.release()
        self.assertEqual(self.mascot.vx_throw, 0)
        self.assertEqual(self.mascot.vy, 0)
        self.assertTrue(self.mascot.airborne)
