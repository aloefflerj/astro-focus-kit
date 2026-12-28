"""Loads the sprite sheet of a character and cuts it into scaled QPixmaps (pixel-perfect).
scripts/export-character.lua makes one from a drawing in Aseprite."""
import json
import os

from PySide6.QtCore import Qt
from PySide6.QtGui import QPixmap, QTransform

ASSETS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets")


def asset(name: str) -> str:
    return os.path.join(ASSETS, name)


class SpriteSheet:
    def __init__(self, scale: int = 3, character: str = "astrowizzy"):
        with open(asset("characters/sheet.json"), encoding="utf-8") as f:
            self.meta = json.load(f)
        self.sheet = QPixmap(asset(f"characters/{character}.png"))
        self.fw = self.meta["frame_w"]
        self.fh = self.meta["frame_h"]
        self.below_feet = self._below_feet()
        self.set_scale(scale)

    def _below_feet(self) -> int:
        """Empty rows under him when he stands. Each drawing leaves its own."""
        standing = self.sheet.copy(0, 0, self.fw, self.fh).toImage()
        for empty in range(self.fh):
            if any(standing.pixelColor(x, self.fh - 1 - empty).alpha() for x in range(self.fw)):
                return empty
        return 0

    def set_scale(self, scale: int):
        self.scale = max(1, int(scale))
        self.frames = {}  # (anim, flipped) -> [QPixmap]
        flip = QTransform().scale(-1, 1)
        for name, info in self.meta["anims"].items():
            right, left = [], []
            for i in range(info["frames"]):
                pm = self.sheet.copy(i * self.fw, info["row"] * self.fh, self.fw, self.fh)
                pm = pm.scaled(self.fw * self.scale, self.fh * self.scale,
                               Qt.IgnoreAspectRatio, Qt.FastTransformation)
                right.append(pm)
                left.append(pm.transformed(flip, Qt.FastTransformation))
            self.frames[(name, False)] = right
            self.frames[(name, True)] = left

    @property
    def size(self):
        return self.fw * self.scale, self.fh * self.scale

    def get(self, anim: str, index: int, flipped: bool = False) -> QPixmap:
        frames = self.frames.get((anim, flipped)) or self.frames[("idle", flipped)]
        return frames[index % len(frames)]

    def count(self, anim: str) -> int:
        return len(self.frames.get((anim, False), [1]))
