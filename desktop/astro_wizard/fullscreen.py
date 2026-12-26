"""Whether the window in use fills the screen that the wizard is on."""
import re
import subprocess
import sys

WS_CAPTION = 0x00C00000
MONITOR_NEAREST = 2


def _windows(wizard: int) -> bool:
    import ctypes
    from ctypes import wintypes

    class MonitorInfo(ctypes.Structure):
        _fields_ = [("size", wintypes.DWORD), ("screen", wintypes.RECT),
                    ("work", wintypes.RECT), ("flags", wintypes.DWORD)]

    user32 = ctypes.WinDLL("user32")
    user32.GetForegroundWindow.restype = wintypes.HWND
    user32.MonitorFromWindow.restype = ctypes.c_void_p
    user32.MonitorFromWindow.argtypes = [wintypes.HWND, wintypes.DWORD]
    user32.GetMonitorInfoW.argtypes = [ctypes.c_void_p, ctypes.POINTER(MonitorInfo)]
    user32.GetWindowLongW.argtypes = [wintypes.HWND, ctypes.c_int]
    user32.GetWindowRect.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.RECT)]
    user32.GetClassNameW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]

    window = user32.GetForegroundWindow()
    if not window:
        return False
    monitor = user32.MonitorFromWindow(window, MONITOR_NEAREST)
    if monitor != user32.MonitorFromWindow(wizard, MONITOR_NEAREST):
        return False
    name = ctypes.create_unicode_buffer(64)
    user32.GetClassNameW(window, name, 64)
    if name.value in ("Progman", "WorkerW"):  # the desktop itself
        return False
    # A maximized window also covers the screen when the taskbar hides, but keeps its title bar
    if user32.GetWindowLongW(window, -16) & WS_CAPTION == WS_CAPTION:
        return False
    info, rect = MonitorInfo(), wintypes.RECT()
    info.size = ctypes.sizeof(info)
    user32.GetMonitorInfoW(monitor, ctypes.byref(info))
    user32.GetWindowRect(window, ctypes.byref(rect))
    screen = info.screen
    return (rect.left <= screen.left and rect.top <= screen.top
            and rect.right >= screen.right and rect.bottom >= screen.bottom)


def _xprop(*args: str) -> str:
    return subprocess.run(["xprop", *args], capture_output=True, text=True, timeout=1).stdout


def _linux(_wizard: int) -> bool:
    active = re.search(r"0x[0-9a-f]+", _xprop("-root", "_NET_ACTIVE_WINDOW"))
    return bool(active) and "_NET_WM_STATE_FULLSCREEN" in _xprop("-id", active[0], "_NET_WM_STATE")


def is_covered(wizard: int) -> bool:
    try:
        return _windows(wizard) if sys.platform == "win32" else _linux(wizard)
    except (OSError, subprocess.SubprocessError):
        return False  # for example without xprop
