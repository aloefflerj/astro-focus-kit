"""Opens what a project needs. The list of items never leaves this computer.

An item is {"kind", "target"}, and an app can also have the "file" to open with it.
"""
import os
import re
import shutil
import subprocess
import sys
import webbrowser
from pathlib import Path
from urllib.parse import quote, urlsplit

WINDOWS = sys.platform == "win32"
WSL_FOLDER = re.compile(r"[\\/]{2}(?:wsl\.localhost|wsl\$)[\\/]([^\\/]+)(.*)", re.IGNORECASE)


def _last_part(path: str) -> str:
    return re.split(r"[\\/]", path.rstrip("\\/"))[-1]


def name(item: dict) -> str:
    """How the item is shown to the user."""
    target = item["target"]
    if item["kind"] == "link":
        return target
    last = _last_part(target)
    if item["kind"] == "code":
        return f"VS Code: {last}"
    if item["kind"] == "app":
        last = re.sub(r"\.(exe|lnk|url)$", "", last, flags=re.IGNORECASE)
        return f"{last}: {_last_part(item['file'])}" if item.get("file") else last
    return last


def read_link(text: str) -> str | None:
    """A web address, or None. Other schemes could start programs."""
    text = text.strip()
    link = text if "://" in text else f"https://{text}"
    try:
        parts = urlsplit(link)
        valid = parts.scheme in ("http", "https") and parts.hostname and not re.search(r"\s", link)
    except ValueError:
        return None
    return link if valid and ("." in parts.hostname or parts.hostname == "localhost") else None


def folder_uri(folder: str) -> str:
    """The address VS Code uses, which opens WSL folders inside WSL."""
    if wsl := WSL_FOLDER.fullmatch(folder):
        path = wsl[2].replace("\\", "/") or "/"
        return f"vscode-remote://wsl+{quote(wsl[1])}{quote(path)}"
    return Path(folder).as_uri()


def _find_code() -> str:
    if not WINDOWS:
        found = shutil.which("code")
    else:
        command = shutil.which("code")  # ...\Microsoft VS Code\bin\code.cmd
        places = [Path(command).parents[1]] if command else []
        places += [Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "Microsoft VS Code",
                   Path(os.environ.get("ProgramFiles", "")) / "Microsoft VS Code"]
        found = next((str(place / "Code.exe") for place in places if (place / "Code.exe").exists()), None)
    if not found:
        raise FileNotFoundError("VS Code")
    return found


def _start(program: str, *arguments: str) -> None:
    if WINDOWS:
        os.startfile(program, "open", subprocess.list2cmdline(arguments), os.path.dirname(program))
        return
    # The wizard's own display setting isn't for other apps
    environment = {key: value for key, value in os.environ.items() if key != "QT_QPA_PLATFORM"}
    subprocess.Popen([program, *arguments], env=environment, start_new_session=True,
                     stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def _open(item: dict) -> None:
    kind, target = item["kind"], item["target"]
    if kind == "link":
        if read_link(target) != target or not webbrowser.open(target):
            raise OSError(target)
        return
    for path in filter(None, (target, item.get("file"))):
        if not os.path.exists(path):
            raise FileNotFoundError(path)
    if kind == "code":
        _start(_find_code(), "--folder-uri", folder_uri(target))
    elif kind == "app":
        _start(target, *filter(None, [item.get("file")]))
    elif kind == "file" and WINDOWS:
        os.startfile(target)
    elif kind == "file":
        _start("xdg-open", target)
    else:
        raise ValueError(kind)


def open_all(items: list[dict]) -> list[str]:
    """Opens each one, and returns the names of those that failed."""
    failed = []
    for item in items:
        try:
            _open(item)
        except (OSError, ValueError):
            failed.append(name(item))
    return failed
