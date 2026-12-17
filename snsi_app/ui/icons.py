"""Crisp anti-aliased supersampled vector icon generator for SNSI Manager (Pillow + CustomTkinter)."""

from __future__ import annotations

from typing import Dict, Optional, Tuple

import customtkinter as ctk

_ICON_CACHE: Dict[Tuple[str, int, str], Optional[ctk.CTkImage]] = {}


def _hex_to_rgba(hex_color: str, alpha: int = 255) -> Tuple[int, int, int, int]:
    cleaned = (hex_color or "#2563EB").strip().lstrip("#")
    if len(cleaned) != 6:
        return (37, 99, 235, alpha)
    return (
        int(cleaned[0:2], 16),
        int(cleaned[2:4], 16),
        int(cleaned[4:6], 16),
        alpha,
    )


def device_type_to_icon_name(device_type_or_text: str) -> str:
    """Map canonical device_type (صنف الجهاز) to a vector icon key."""
    txt = (device_type_or_text or "").lower()
    if any(k in txt for k in ("شاشة", "monitor", "screen", "display")):
        return "monitor"
    if any(k in txt for k in ("طابعة", "printer", "laserjet")):
        return "printer"
    if any(k in txt for k in ("لوحة مفاتيح", "keyboard")):
        return "keyboard"
    if any(k in txt for k in ("فأرة", "فارة", "mouse")):
        return "mouse"
    if any(k in txt for k in ("ماسح", "scanner")):
        return "scanner"
    if any(k in txt for k in ("switch", "سويتش", "router")):
        return "switch"
    if any(k in txt for k in ("قرص صلب", "hdd", "ssd", "hard")):
        return "hdd"
    if any(k in txt for k in ("flash", "usb", "فلاش")):
        return "usb"
    return "desktop"


def get_vector_icon(name: str, color: str = "#0F172A", size: int = 18) -> Optional[ctk.CTkImage]:
    """
    Generate (and cache) a razor-sharp 4x Retina HiDPI vector CTkImage icon.
    Draws at 8x supersampling, downscales smoothly to a 4x HiDPI buffer via LANCZOS,
    and preserves the full 4x bitmap inside CTkImage so Windows 4K/150%-250% scaling stays sharp.
    """
    logical_size = max(12, int(size))
    key = (name, logical_size, color.lower())
    if key in _ICON_CACHE:
        return _ICON_CACHE[key]

    try:
        from PIL import Image, ImageDraw  # type: ignore
    except Exception:
        _ICON_CACHE[key] = None
        return None

    supersample = 8
    hi_dpi_scale = 4
    s = logical_size * supersample
    hi_s = logical_size * hi_dpi_scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    fg = _hex_to_rgba(color, 255)
    soft = _hex_to_rgba(color, 55)
    lw = max(4, int(round(s * 0.082)))

    def p(nx: float, ny: float) -> Tuple[float, float]:
        return (nx * s, ny * s)

    def box(x1: float, y1: float, x2: float, y2: float) -> Tuple[float, float, float, float]:
        return (x1 * s, y1 * s, x2 * s, y2 * s)

    if name == "dashboard":
        r = max(3, int(s * 0.08))
        d.rounded_rectangle(box(0.14, 0.14, 0.45, 0.45), radius=r, fill=soft, outline=fg, width=lw)
        d.rounded_rectangle(box(0.55, 0.14, 0.86, 0.45), radius=r, outline=fg, width=lw)
        d.rounded_rectangle(box(0.14, 0.55, 0.45, 0.86), radius=r, outline=fg, width=lw)
        d.rounded_rectangle(box(0.55, 0.55, 0.86, 0.86), radius=r, fill=soft, outline=fg, width=lw)

    elif name in ("assets", "desktop"):
        r = max(3, int(s * 0.08))
        d.rounded_rectangle(box(0.14, 0.16, 0.86, 0.66), radius=r, fill=soft, outline=fg, width=lw)
        d.line([p(0.50, 0.66), p(0.50, 0.82)], fill=fg, width=lw)
        d.line([p(0.30, 0.84), p(0.70, 0.84)], fill=fg, width=lw)

    elif name == "monitor":
        r = max(3, int(s * 0.08))
        d.rounded_rectangle(box(0.10, 0.18, 0.90, 0.68), radius=r, fill=soft, outline=fg, width=lw)
        d.line([p(0.50, 0.68), p(0.50, 0.84)], fill=fg, width=lw)
        d.line([p(0.32, 0.84), p(0.68, 0.84)], fill=fg, width=lw)

    elif name == "printer":
        r = max(3, int(s * 0.07))
        d.rounded_rectangle(box(0.26, 0.14, 0.74, 0.34), radius=r, outline=fg, width=lw)
        d.rounded_rectangle(box(0.14, 0.34, 0.86, 0.68), radius=r, fill=soft, outline=fg, width=lw)
        d.rounded_rectangle(box(0.28, 0.56, 0.72, 0.84), radius=r, fill=(255, 255, 255, 0), outline=fg, width=lw)

    elif name == "keyboard":
        r = max(3, int(s * 0.08))
        d.rounded_rectangle(box(0.10, 0.28, 0.90, 0.72), radius=r, fill=soft, outline=fg, width=lw)
        for kx in (0.24, 0.41, 0.59, 0.76):
            d.ellipse(box(kx - 0.03, 0.41, kx + 0.03, 0.47), fill=fg)
        d.line([p(0.28, 0.59), p(0.72, 0.59)], fill=fg, width=lw)

    elif name == "mouse":
        d.rounded_rectangle(box(0.28, 0.14, 0.72, 0.86), radius=int(s * 0.22), fill=soft, outline=fg, width=lw)
        d.line([p(0.50, 0.28), p(0.50, 0.44)], fill=fg, width=lw)

    elif name == "scanner":
        r = max(3, int(s * 0.07))
        d.line([p(0.20, 0.24), p(0.84, 0.48)], fill=fg, width=lw)
        d.rounded_rectangle(box(0.14, 0.52, 0.86, 0.80), radius=r, fill=soft, outline=fg, width=lw)
        d.line([p(0.24, 0.66), p(0.76, 0.66)], fill=fg, width=lw)

    elif name == "switch":
        r = max(3, int(s * 0.07))
        d.rounded_rectangle(box(0.12, 0.30, 0.88, 0.70), radius=r, fill=soft, outline=fg, width=lw)
        for px in (0.26, 0.42, 0.58, 0.74):
            d.ellipse(box(px - 0.04, 0.46, px + 0.04, 0.54), fill=fg)

    elif name == "hdd":
        r = max(3, int(s * 0.08))
        d.rounded_rectangle(box(0.18, 0.16, 0.82, 0.84), radius=r, fill=soft, outline=fg, width=lw)
        d.ellipse(box(0.32, 0.28, 0.68, 0.64), outline=fg, width=lw)
        d.ellipse(box(0.46, 0.42, 0.54, 0.50), fill=fg)

    elif name == "usb":
        r = max(3, int(s * 0.06))
        d.rounded_rectangle(box(0.34, 0.14, 0.66, 0.34), radius=r, outline=fg, width=lw)
        d.rounded_rectangle(box(0.28, 0.34, 0.72, 0.84), radius=r, fill=soft, outline=fg, width=lw)
        d.line([p(0.50, 0.50), p(0.50, 0.68)], fill=fg, width=lw)

    elif name == "beneficiaries":
        d.ellipse(box(0.33, 0.16, 0.67, 0.50), fill=soft, outline=fg, width=lw)
        d.arc(box(0.16, 0.54, 0.84, 1.05), start=190, end=350, fill=fg, width=lw)

    elif name == "maintenance":
        d.line([p(0.22, 0.78), p(0.76, 0.24)], fill=fg, width=lw)
        d.arc(box(0.54, 0.10, 0.90, 0.46), start=45, end=315, fill=fg, width=lw)
        d.ellipse(box(0.16, 0.64, 0.34, 0.82), fill=soft, outline=fg, width=lw)

    elif name == "settings":
        d.ellipse(box(0.34, 0.34, 0.66, 0.66), fill=soft, outline=fg, width=lw)
        d.ellipse(box(0.18, 0.18, 0.82, 0.82), outline=fg, width=lw)
        for angle_pt in [(0.5, 0.08), (0.5, 0.92), (0.08, 0.5), (0.92, 0.5)]:
            d.ellipse(box(angle_pt[0] - 0.05, angle_pt[1] - 0.05, angle_pt[0] + 0.05, angle_pt[1] + 0.05), fill=fg)

    elif name == "plus":
        d.line([p(0.50, 0.20), p(0.50, 0.80)], fill=fg, width=lw)
        d.line([p(0.20, 0.50), p(0.80, 0.50)], fill=fg, width=lw)

    elif name == "edit":
        poly = [p(0.20, 0.80), p(0.24, 0.62), p(0.68, 0.18), p(0.82, 0.32), p(0.38, 0.76)]
        d.polygon(poly, fill=soft)
        d.line([*poly, poly[0]], fill=fg, width=lw, joint="curve")
        d.line([p(0.20, 0.80), p(0.68, 0.32)], fill=fg, width=lw)

    elif name == "history":
        d.arc(box(0.16, 0.16, 0.84, 0.84), start=45, end=330, fill=fg, width=lw)
        d.line([p(0.50, 0.30), p(0.50, 0.52), p(0.66, 0.60)], fill=fg, width=lw)

    elif name == "trash":
        r = max(3, int(s * 0.05))
        d.line([p(0.20, 0.26), p(0.80, 0.26)], fill=fg, width=lw)
        d.line([p(0.38, 0.16), p(0.62, 0.16)], fill=fg, width=lw)
        d.rounded_rectangle(box(0.26, 0.26, 0.74, 0.84), radius=r, fill=soft, outline=fg, width=lw)

    elif name == "search":
        d.ellipse(box(0.16, 0.16, 0.68, 0.68), fill=soft, outline=fg, width=lw)
        d.line([p(0.62, 0.62), p(0.84, 0.84)], fill=fg, width=lw)

    elif name == "upload":
        d.line([p(0.50, 0.68), p(0.50, 0.18)], fill=fg, width=lw)
        d.line([p(0.30, 0.38), p(0.50, 0.18), p(0.70, 0.38)], fill=fg, width=lw)
        d.line([p(0.18, 0.82), p(0.82, 0.82)], fill=fg, width=lw)

    elif name == "download":
        d.line([p(0.50, 0.18), p(0.50, 0.68)], fill=fg, width=lw)
        d.line([p(0.30, 0.48), p(0.50, 0.68), p(0.70, 0.48)], fill=fg, width=lw)
        d.line([p(0.18, 0.82), p(0.82, 0.82)], fill=fg, width=lw)

    elif name == "lock":
        r = max(3, int(s * 0.08))
        d.arc(box(0.30, 0.14, 0.70, 0.56), start=180, end=360, fill=fg, width=lw)
        d.rounded_rectangle(box(0.22, 0.42, 0.78, 0.86), radius=r, fill=soft, outline=fg, width=lw)

    elif name == "fullscreen":
        for sx, sy, dx, dy in [(0.18, 0.18, 1, 1), (0.82, 0.18, -1, 1), (0.18, 0.82, 1, -1), (0.82, 0.82, -1, -1)]:
            d.line([p(sx + dx * 0.20, sy), p(sx, sy), p(sx, sy + dy * 0.20)], fill=fg, width=lw)

    elif name == "list":
        for ny in (0.28, 0.50, 0.72):
            d.ellipse(box(0.16, ny - 0.05, 0.26, ny + 0.05), fill=fg)
            d.line([p(0.36, ny), p(0.84, ny)], fill=fg, width=lw)

    elif name == "grid":
        r = max(3, int(s * 0.06))
        d.rounded_rectangle(box(0.16, 0.16, 0.44, 0.44), radius=r, fill=soft, outline=fg, width=lw)
        d.rounded_rectangle(box(0.56, 0.16, 0.84, 0.44), radius=r, fill=soft, outline=fg, width=lw)
        d.rounded_rectangle(box(0.16, 0.56, 0.44, 0.84), radius=r, fill=soft, outline=fg, width=lw)
        d.rounded_rectangle(box(0.56, 0.56, 0.84, 0.84), radius=r, fill=soft, outline=fg, width=lw)

    elif name == "shield":
        poly = [p(0.50, 0.12), p(0.84, 0.26), p(0.80, 0.62), p(0.50, 0.88), p(0.20, 0.62), p(0.16, 0.26)]
        d.polygon(poly, fill=soft)
        d.line([*poly, poly[0]], fill=fg, width=lw, joint="curve")
        d.line([p(0.36, 0.52), p(0.47, 0.63), p(0.66, 0.39)], fill=fg, width=lw, joint="curve")

    elif name == "sun":
        d.ellipse(box(0.32, 0.32, 0.68, 0.68), fill=soft, outline=fg, width=lw)
        for pt1, pt2 in [
            ((0.50, 0.10), (0.50, 0.22)),
            ((0.50, 0.78), (0.50, 0.90)),
            ((0.10, 0.50), (0.22, 0.50)),
            ((0.78, 0.50), (0.90, 0.50)),
        ]:
            d.line([p(*pt1), p(*pt2)], fill=fg, width=lw)

    elif name == "moon":
        d.arc(box(0.18, 0.16, 0.84, 0.84), start=45, end=295, fill=fg, width=lw)
        d.arc(box(0.38, 0.20, 0.84, 0.70), start=70, end=270, fill=fg, width=lw)

    elif name == "filter":
        poly = [p(0.14, 0.20), p(0.86, 0.20), p(0.58, 0.52), p(0.58, 0.82), p(0.42, 0.74), p(0.42, 0.52)]
        d.polygon(poly, fill=soft)
        d.line([*poly, poly[0]], fill=fg, width=lw, joint="curve")

    elif name == "restore":
        d.arc(box(0.16, 0.16, 0.84, 0.84), start=25, end=315, fill=fg, width=lw)
        d.polygon([p(0.16, 0.24), p(0.34, 0.18), p(0.28, 0.38)], fill=fg)
        d.line([p(0.50, 0.34), p(0.50, 0.52), p(0.64, 0.58)], fill=fg, width=lw)

    else:
        d.ellipse(box(0.22, 0.22, 0.78, 0.78), fill=soft, outline=fg, width=lw)

    # Retain full 4x high-DPI buffer inside CTkImage while displaying at logical_size
    hi_dpi_img = img.resize((hi_s, hi_s), Image.Resampling.LANCZOS)
    ctk_img = ctk.CTkImage(light_image=hi_dpi_img, dark_image=hi_dpi_img, size=(logical_size, logical_size))
    _ICON_CACHE[key] = ctk_img
    return ctk_img
