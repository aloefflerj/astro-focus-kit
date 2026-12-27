"""Starting with the computer."""
import os
import sys
from pathlib import Path

SCRIPT = Path(__file__).parents[1] / "wizard.py"
RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
NAME = "AstroWizard"


def _command() -> str:
    python = Path(sys.executable)
    if sys.platform == "win32":
        python = python.with_name("pythonw.exe")  # without a console window
    return f'"{python}" "{SCRIPT}"'


def _desktop_file() -> Path:
    config = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config")
    return config / "autostart" / "astro-wizard.desktop"


def enabled() -> bool:
    if sys.platform != "win32":
        return _desktop_file().exists()
    import winreg
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as key:
            return bool(winreg.QueryValueEx(key, NAME))
    except OSError:
        return False


def set_enabled(on: bool) -> None:
    if sys.platform != "win32":
        path = _desktop_file()
        if on:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("[Desktop Entry]\nType=Application\nName=Astro wizard\n"
                            f"Exec={_command()}\nX-GNOME-Autostart-Delay=5\n", "utf-8")
        else:
            path.unlink(missing_ok=True)
        return
    import winreg
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as key:
        if on:
            winreg.SetValueEx(key, NAME, 0, winreg.REG_SZ, _command())
        elif enabled():
            winreg.DeleteValue(key, NAME)
