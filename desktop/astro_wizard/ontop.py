"""Windows can leave a window that is always on top behind the others, still marked as on top."""
import sys

PREVIOUS = 3
EX_STYLE = -20
TOPMOST = 0x8
CLOAKED = 14  # on another virtual desktop, or suspended
KEEP_PLACE = 0x1 | 0x2 | 0x10  # no resizing, moving or activating


def is_behind(window: int) -> bool:
    """Whether a normal window is above this one."""
    import ctypes
    from ctypes import wintypes

    user32, dwmapi = ctypes.WinDLL("user32"), ctypes.WinDLL("dwmapi")
    user32.GetWindow.restype = wintypes.HWND
    user32.GetWindow.argtypes = [wintypes.HWND, wintypes.UINT]
    user32.IsWindowVisible.argtypes = [wintypes.HWND]
    user32.GetWindowLongW.argtypes = [wintypes.HWND, ctypes.c_int]
    dwmapi.DwmGetWindowAttribute.argtypes = [wintypes.HWND, wintypes.DWORD, ctypes.c_void_p, wintypes.DWORD]
    above = user32.GetWindow(window, PREVIOUS)
    while above:
        cloaked = wintypes.DWORD()
        dwmapi.DwmGetWindowAttribute(above, CLOAKED, ctypes.byref(cloaked), ctypes.sizeof(cloaked))
        if user32.IsWindowVisible(above) and not cloaked.value \
                and not user32.GetWindowLongW(above, EX_STYLE) & TOPMOST:
            return True
        above = user32.GetWindow(above, PREVIOUS)
    return False


def keep_on_top(windows: list[int]) -> None:
    """Only moves a window that fell behind, so that menus and other apps on top stay there."""
    if sys.platform != "win32":
        return
    import ctypes
    from ctypes import wintypes

    set_position = ctypes.WinDLL("user32").SetWindowPos
    set_position.argtypes = [wintypes.HWND, wintypes.HWND, *[ctypes.c_int] * 4, wintypes.UINT]
    for window in windows:
        if is_behind(window):
            set_position(window, wintypes.HWND(-1), 0, 0, 0, 0, KEEP_PLACE)
