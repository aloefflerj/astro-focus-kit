"""What the wizard keeps on this computer: his settings and the sign-in."""
import json
import os
import sys
from pathlib import Path

DEFAULTS = {"scale": 3, "wander": True, "walk_speed": 1.2,
            "remote": "",  # this computer's id, while it opens projects for the phone
            "focus_until": 0}  # seconds since 1970, or 0


def folder() -> Path:
    if "ASTRO_WIZARD_HOME" in os.environ:
        path = Path(os.environ["ASTRO_WIZARD_HOME"])
    elif sys.platform == "win32":
        path = Path(os.environ["APPDATA"]) / "AstroWizard"
    else:
        path = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config") / "astro-wizard"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _dpapi(data: bytes, protect: bool) -> bytes:
    """Windows encrypts for the current user, so a copied file is useless elsewhere."""
    import ctypes
    from ctypes import wintypes

    class Blob(ctypes.Structure):
        _fields_ = [("size", wintypes.DWORD), ("data", ctypes.c_void_p)]

    crypt32, kernel32 = ctypes.WinDLL("crypt32", use_last_error=True), ctypes.WinDLL("kernel32")
    kernel32.LocalFree.argtypes = [ctypes.c_void_p]
    buffer = ctypes.create_string_buffer(data, len(data))
    source, result = Blob(len(data), ctypes.addressof(buffer)), Blob()
    call = crypt32.CryptProtectData if protect else crypt32.CryptUnprotectData
    if not call(ctypes.byref(source), None, None, None, None, 1, ctypes.byref(result)):
        raise ctypes.WinError(ctypes.get_last_error())
    try:
        return ctypes.string_at(result.data, result.size)
    finally:
        kernel32.LocalFree(result.data)


def _write(name: str, data: bytes) -> None:
    """Replaces the file in one go, readable only by this user on Linux."""
    path = folder() / name
    temporary = path.with_suffix(".tmp")
    temporary.unlink(missing_ok=True)
    with open(os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0), 0o600),
              "wb") as file:
        file.write(data)
    os.replace(temporary, path)


def load_settings() -> dict:
    try:
        return {**DEFAULTS, **json.loads((folder() / "settings.json").read_text("utf-8"))}
    except (OSError, ValueError):
        return dict(DEFAULTS)


def save_settings(settings: dict) -> None:
    _write("settings.json", json.dumps(settings).encode())


def load_session() -> dict | None:
    try:
        data = (folder() / "session").read_bytes()
        return json.loads(_dpapi(data, False) if sys.platform == "win32" else data)
    except (OSError, ValueError):
        return None


def save_session(session: dict | None) -> None:
    if session is None:
        (folder() / "session").unlink(missing_ok=True)
        return
    data = json.dumps(session).encode()
    _write("session", _dpapi(data, True) if sys.platform == "win32" else data)


def load_projects(uid: str) -> dict:
    """What each project opens on this computer, and which one is open. Never sent to Astro."""
    try:
        saved = json.loads((folder() / "projects.json").read_text("utf-8")).get(uid, {})
    except (OSError, ValueError, AttributeError):
        saved = {}
    return {"items": {}, "open": None, **saved}


def save_projects(uid: str, projects: dict) -> None:
    try:
        everyone = json.loads((folder() / "projects.json").read_text("utf-8"))
    except (OSError, ValueError):
        everyone = {}
    _write("projects.json", json.dumps({**everyone, uid: projects}, indent=2).encode())
