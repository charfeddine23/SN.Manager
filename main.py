"""Entry point for SNSI Manager — Offline-First IT Asset Management Desktop App."""

from __future__ import annotations

import ctypes
import os


def _enable_windows_high_dpi() -> None:
    """Ensure razor-sharp Per-Monitor v2 HiDPI rendering on Windows 10/11 BEFORE Tk/CustomTkinter loads."""
    if os.name == "nt":
        try:
            user32 = ctypes.windll.user32
            if hasattr(user32, "SetProcessDpiAwarenessContext"):
                # DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = -4
                if user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4)):
                    return
        except Exception:
            pass
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(2)
            return
        except Exception:
            pass
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(1)
            return
        except Exception:
            pass
        try:
            ctypes.windll.user32.SetProcessDPIAware()
        except Exception:
            pass


_enable_windows_high_dpi()

from snsi_app.ui.app_window import SNSIManagerApp  # noqa: E402


def main() -> None:
    _enable_windows_high_dpi()
    app = SNSIManagerApp()
    app.mainloop()


if __name__ == "__main__":
    main()
