"""Entry point for SNSI Manager — Offline-First IT Asset Management Desktop App."""

from __future__ import annotations

import ctypes
import os

from snsi_app.ui.app_window import SNSIManagerApp


def _enable_windows_high_dpi() -> None:
    """Ensure crisp text rendering on Windows 10/11 high-DPI displays."""
    if os.name == "nt":
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(1)
        except Exception:
            try:
                ctypes.windll.user32.SetProcessDPIAware()
            except Exception:
                pass


def main() -> None:
    _enable_windows_high_dpi()
    app = SNSIManagerApp()
    app.mainloop()


if __name__ == "__main__":
    main()
