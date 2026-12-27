import os
import sys
import tempfile
import unittest
from unittest.mock import patch

from astro_wizard import launcher


class Launcher(unittest.TestCase):
    def test_links_are_only_for_the_web(self):
        for text, link in {
            "https://example.com/a?b=c": "https://example.com/a?b=c",
            " example.com ": "https://example.com",
            "http://localhost:5173": "http://localhost:5173",
            "": None, "hello": None, "two words.com": None, "https://": None, "https://[": None,
            "file:///C:/Windows/system32/calc.exe": None, "steam://run/1.2": None,
            "javascript://x.y": None,
        }.items():
            with self.subTest(text):
                self.assertEqual(launcher.read_link(text), link)

    def test_vs_code_opens_wsl_folders_inside_wsl(self):
        for folder in (r"\\wsl.localhost\Ubuntu-24.04\home\ana\my game", "//WSL$/Ubuntu-24.04/home/ana/my game"):
            self.assertEqual(launcher.folder_uri(folder),
                             "vscode-remote://wsl+Ubuntu-24.04/home/ana/my%20game")
        self.assertEqual(launcher.folder_uri(r"\\wsl.localhost\Debian"), "vscode-remote://wsl+Debian/")
        folder = r"C:\my games" if sys.platform == "win32" else "/my games"
        self.assertTrue(launcher.folder_uri(folder).endswith("/my%20games"))

    def test_names(self):
        for item, name in (
            ({"kind": "code", "target": r"\\wsl.localhost\Debian\home\ana\game"}, "VS Code: game"),
            ({"kind": "app", "target": r"C:\Apps\Aseprite.exe"}, "Aseprite"),
            ({"kind": "app", "target": "/usr/bin/godot", "file": "/game/project.godot"}, "godot: project.godot"),
            ({"kind": "file", "target": r"C:\art\ant.aseprite"}, "ant.aseprite"),
        ):
            self.assertEqual(launcher.name(item), name)

    def test_opens_the_rest_when_one_fails(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(launcher, "_start") as start, \
                patch.object(launcher.webbrowser, "open", return_value=True) as web:
            app, file = os.path.join(folder, "app.exe"), os.path.join(folder, "a & b.txt")
            for path in (app, file):
                open(path, "w").close()
            failed = launcher.open_all([
                {"kind": "app", "target": os.path.join(folder, "gone.exe")},
                {"kind": "app", "target": app, "file": os.path.join(folder, "gone.txt")},
                {"kind": "link", "target": "file:///etc/passwd"},
                {"kind": "unknown", "target": app},
                {"kind": "app", "target": app, "file": file},
                {"kind": "link", "target": "https://example.com"},
            ])
        self.assertEqual(failed, ["gone", "app: gone.txt", "file:///etc/passwd", "app.exe"])
        start.assert_called_once_with(app, file)
        web.assert_called_once_with("https://example.com")
