"""Entry point for S Manager — PyWebView (Edge WebView2) Desktop App with crisp Fluent UI."""

from __future__ import annotations

import ctypes
import os
import sys
from pathlib import Path

from snsi_app.config import APP_NAME, APP_VERSION, get_resource_path


def _enable_windows_high_dpi() -> None:
    """Ensure razor-sharp Per-Monitor v2 HiDPI rendering on Windows 10/11."""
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


def _show_fatal_error(title: str, message: str) -> None:
    if os.name == "nt":
        try:
            ctypes.windll.user32.MessageBoxW(None, message, title, 0x10)
            return
        except Exception:
            pass
    sys.stderr.write(f"[{title}] {message}\n")


def _resolve_web_entry() -> Path:
    candidates = [
        get_resource_path("dist/index.html"),
        Path(__file__).resolve().parent / "dist" / "index.html",
    ]
    for candidate in candidates:
        if candidate.is_file():
            return candidate.resolve()
    return candidates[0]


def _run_webview() -> None:
    import webview  # type: ignore[import-not-found]
    from snsi_app.bridge import SNSIDesktopBridge

    entry_html = _resolve_web_entry()
    if not entry_html.is_file():
        _show_fatal_error(
            f"{APP_NAME} — Error",
            f"Frontend bundle not found:\n{entry_html}\n\nPlease rebuild with `npm run build`.",
        )
        sys.exit(1)

    bridge = SNSIDesktopBridge()
    window = webview.create_window(
        title=f"{APP_NAME} {APP_VERSION}",
        url=str(entry_html),
        js_api=bridge,
        width=1366,
        height=820,
        min_size=(1024, 680),
        fullscreen=False,
        resizable=True,
        text_select=True,
        background_color="#F3F3F3",
        confirm_close=False,
    )
    bridge.attach_window(window)

    def _on_closed() -> None:
        bridge.close()

    try:
        window.events.closed += _on_closed
    except Exception:
        pass

    icon_path: Path | None = None
    for candidate in (
        get_resource_path("snsi_app/assets/s_manager.ico"),
        get_resource_path("dist/assets/s_manager_icon.png"),
        Path(__file__).resolve().parent / "snsi_app" / "assets" / "s_manager.ico",
    ):
        if candidate.is_file():
            icon_path = candidate.resolve()
            break

    start_kwargs: dict = {"http_server": True, "debug": False}
    if os.name == "nt":
        start_kwargs["gui"] = "edgechromium"
    if icon_path is not None:
        start_kwargs["icon"] = str(icon_path)

    try:
        webview.start(**start_kwargs)
    except TypeError:
        start_kwargs.pop("icon", None)
        try:
            webview.start(**start_kwargs)
        except Exception:
            webview.start(http_server=True, debug=False)
    except Exception:
        # Retry with platform default GUI backend if edgechromium is unavailable
        webview.start(http_server=True, debug=False)
    finally:
        bridge.close()


def _run_legacy_tk() -> None:
    from snsi_app.ui.app_window import SNSIManagerApp

    app = SNSIManagerApp()
    app.mainloop()


def main() -> None:
    _enable_windows_high_dpi()
    if "--legacy-tk" in sys.argv:
        _run_legacy_tk()
        return

    try:
        import webview  # type: ignore[import-not-found]  # noqa: F401
    except ImportError:
        _show_fatal_error(
            f"{APP_NAME} — Missing Dependency",
            "PyWebView (WebView2) is not installed.\nInstall with: pip install pywebview",
        )
        sys.exit(1)

    _run_webview()


if __name__ == "__main__":
    main()
