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
    Draws at 12x supersampling, downscales smoothly to a 4x HiDPI buffer via LANCZOS,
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

    supersample = 12
    hi_dpi_scale = 4
    s = logical_size * supersample
    hi_s = logical_size * hi_dpi_scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    fg = _hex_to_rgba(color, 255)
    soft = _hex_to_rgba(color, 55)
    lw = max(5, int(round(s * 0.085)))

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


_GRAPHIC_CACHE: Dict[Tuple[Any, ...], Optional[ctk.CTkImage]] = {}


def _hex_to_rgb(hex_color: str) -> Tuple[int, int, int]:
    r, g, b, _ = _hex_to_rgba(hex_color, 255)
    return (r, g, b)


def _draw_vector_glyph_on(
    d: Any,
    name: str,
    fg: Tuple[int, int, int, int],
    soft: Tuple[int, int, int, int],
    offset_x: float,
    offset_y: float,
    glyph_s: float,
    lw: int,
) -> None:
    """Draw a scaled vector icon glyph onto an existing Pillow ImageDraw surface."""

    def gp(nx: float, ny: float) -> Tuple[float, float]:
        return (offset_x + nx * glyph_s, offset_y + ny * glyph_s)

    def gbox(x1: float, y1: float, x2: float, y2: float) -> Tuple[float, float, float, float]:
        return (
            offset_x + x1 * glyph_s,
            offset_y + y1 * glyph_s,
            offset_x + x2 * glyph_s,
            offset_y + y2 * glyph_s,
        )

    r = max(2, int(glyph_s * 0.08))
    if name in ("assets", "desktop"):
        d.rounded_rectangle(gbox(0.14, 0.16, 0.86, 0.66), radius=r, fill=soft, outline=fg, width=lw)
        d.line([gp(0.50, 0.66), gp(0.50, 0.82)], fill=fg, width=lw)
        d.line([gp(0.30, 0.84), gp(0.70, 0.84)], fill=fg, width=lw)
    elif name == "beneficiaries":
        d.ellipse(gbox(0.33, 0.16, 0.67, 0.50), fill=soft, outline=fg, width=lw)
        d.arc(gbox(0.16, 0.54, 0.84, 1.05), start=190, end=350, fill=fg, width=lw)
    elif name == "maintenance":
        d.line([gp(0.22, 0.78), gp(0.76, 0.24)], fill=fg, width=lw)
        d.arc(gbox(0.54, 0.10, 0.90, 0.46), start=45, end=315, fill=fg, width=lw)
        d.ellipse(gbox(0.16, 0.64, 0.34, 0.82), fill=soft, outline=fg, width=lw)
    elif name == "shield":
        poly = [gp(0.50, 0.12), gp(0.84, 0.26), gp(0.80, 0.62), gp(0.50, 0.88), gp(0.20, 0.62), gp(0.16, 0.26)]
        d.polygon(poly, fill=soft)
        d.line([*poly, poly[0]], fill=fg, width=lw, joint="curve")
        d.line([gp(0.36, 0.52), gp(0.47, 0.63), gp(0.66, 0.39)], fill=fg, width=lw, joint="curve")
    elif name == "history":
        d.arc(gbox(0.16, 0.16, 0.84, 0.84), start=45, end=330, fill=fg, width=lw)
        d.line([gp(0.50, 0.30), gp(0.50, 0.52), gp(0.66, 0.60)], fill=fg, width=lw)
    elif name == "dashboard":
        d.rounded_rectangle(gbox(0.14, 0.14, 0.45, 0.45), radius=r, fill=soft, outline=fg, width=lw)
        d.rounded_rectangle(gbox(0.55, 0.14, 0.86, 0.45), radius=r, outline=fg, width=lw)
        d.rounded_rectangle(gbox(0.14, 0.55, 0.45, 0.86), radius=r, outline=fg, width=lw)
        d.rounded_rectangle(gbox(0.55, 0.55, 0.86, 0.86), radius=r, fill=soft, outline=fg, width=lw)
    else:
        d.ellipse(gbox(0.20, 0.20, 0.80, 0.80), fill=soft, outline=fg, width=lw)


def get_brand_crest(
    size: int = 42,
    primary: str = "#2563EB",
    secondary: str = "#60A5FA",
) -> Optional[ctk.CTkImage]:
    """Generate a 4x Retina metallic luxury shield crest emblem for SNSI Manager."""
    logical = max(24, int(size))
    key = ("crest", logical, primary.lower(), secondary.lower())
    if key in _GRAPHIC_CACHE:
        return _GRAPHIC_CACHE[key]

    try:
        from PIL import Image, ImageDraw, ImageOps  # type: ignore
    except Exception:
        _GRAPHIC_CACHE[key] = None
        return None

    ss = 10
    hi = 4
    s = logical * ss
    hi_s = logical * hi

    # Smooth diagonal sapphire gradient base clipped to a rounded luxury crest badge
    grad_l = Image.linear_gradient("L").resize((s, s), Image.Resampling.BILINEAR).rotate(-35, expand=False)
    base_grad = ImageOps.colorize(grad_l, black=_hex_to_rgb(primary), white=_hex_to_rgb(secondary)).convert("RGBA")

    mask = Image.new("L", (s, s), 0)
    md = ImageDraw.Draw(mask)
    rad = int(round(s * 0.26))
    pad = max(2, int(round(s * 0.04)))
    md.rounded_rectangle((pad, pad, s - pad, s - pad), radius=rad, fill=255)
    base_grad.putalpha(mask)

    overlay = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    # Upper glass specular sheen
    od.pieslice((-s * 0.2, -s * 0.45, s * 1.2, s * 0.52), start=0, end=180, fill=(255, 255, 255, 48))
    # Crisp inner metallic highlight rim
    rim_lw = max(3, int(round(s * 0.04)))
    od.rounded_rectangle((pad, pad, s - pad, s - pad), radius=rad, outline=(255, 255, 255, 110), width=rim_lw)

    # Geometric Shield + Precision Core inside crest
    lw = max(4, int(round(s * 0.068)))
    shield_poly = [
        (0.50 * s, 0.20 * s),
        (0.76 * s, 0.30 * s),
        (0.72 * s, 0.58 * s),
        (0.50 * s, 0.80 * s),
        (0.28 * s, 0.58 * s),
        (0.24 * s, 0.30 * s),
    ]
    od.polygon(shield_poly, fill=(255, 255, 255, 36))
    od.line([*shield_poly, shield_poly[0]], fill=(255, 255, 255, 240), width=lw, joint="curve")
    # Stylized geometric "S" / data wave across center
    od.line(
        [
            (0.60 * s, 0.39 * s),
            (0.42 * s, 0.39 * s),
            (0.42 * s, 0.50 * s),
            (0.58 * s, 0.50 * s),
            (0.58 * s, 0.61 * s),
            (0.40 * s, 0.61 * s),
        ],
        fill=(255, 255, 255, 250),
        width=max(4, int(round(s * 0.062))),
        joint="curve",
    )

    combined = Image.alpha_composite(base_grad, overlay)
    hi_img = combined.resize((hi_s, hi_s), Image.Resampling.LANCZOS)
    ctk_img = ctk.CTkImage(light_image=hi_img, dark_image=hi_img, size=(logical, logical))
    _GRAPHIC_CACHE[key] = ctk_img
    return ctk_img


def get_icon_medallion(
    icon_name: str,
    accent: str = "#2563EB",
    bg_surface: str = "#FFFFFF",
    size: int = 42,
    dark_mode: bool = False,
) -> Optional[ctk.CTkImage]:
    """Generate a 4x Retina luminous dual-tone squircle medallion containing a crisp vector glyph."""
    logical = max(24, int(size))
    key = ("medallion", icon_name, logical, accent.lower(), bg_surface.lower(), dark_mode)
    if key in _GRAPHIC_CACHE:
        return _GRAPHIC_CACHE[key]

    try:
        from PIL import Image, ImageDraw  # type: ignore
    except Exception:
        _GRAPHIC_CACHE[key] = None
        return None

    ss = 10
    hi = 4
    s = logical * ss
    hi_s = logical * hi
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    pad = max(2, int(round(s * 0.04)))
    rad = int(round(s * 0.28))
    fill_alpha = 52 if dark_mode else 34
    ring_alpha = 115 if dark_mode else 85

    d.rounded_rectangle(
        (pad, pad, s - pad, s - pad),
        radius=rad,
        fill=_hex_to_rgba(accent, fill_alpha),
        outline=_hex_to_rgba(accent, ring_alpha),
        width=max(2, int(round(s * 0.032))),
    )
    # Soft inner specular halo near top
    d.rounded_rectangle(
        (pad + s * 0.06, pad + s * 0.05, s - pad - s * 0.06, s * 0.48),
        radius=max(2, int(rad * 0.65)),
        fill=(255, 255, 255, 24 if dark_mode else 85),
    )

    fg = _hex_to_rgba(accent, 255)
    soft = _hex_to_rgba(accent, 60)
    glyph_s = s * 0.56
    offset = (s - glyph_s) * 0.5
    lw = max(3, int(round(glyph_s * 0.088)))
    _draw_vector_glyph_on(d, icon_name, fg, soft, offset, offset, glyph_s, lw)

    hi_img = img.resize((hi_s, hi_s), Image.Resampling.LANCZOS)
    ctk_img = ctk.CTkImage(light_image=hi_img, dark_image=hi_img, size=(logical, logical))
    _GRAPHIC_CACHE[key] = ctk_img
    return ctk_img


def get_gradient_strip(
    width: int = 360,
    height: int = 4,
    color_left: str = "#2563EB",
    color_right: str = "#60A5FA",
    radius: int = 2,
) -> Optional[ctk.CTkImage]:
    """Generate a smooth horizontal 2x/4x HiDPI gradient accent ribbon."""
    lw = max(32, int(width))
    lh = max(2, int(height))
    key = ("grad_strip", lw, lh, color_left.lower(), color_right.lower(), int(radius))
    if key in _GRAPHIC_CACHE:
        return _GRAPHIC_CACHE[key]

    try:
        from PIL import Image, ImageDraw, ImageOps  # type: ignore
    except Exception:
        _GRAPHIC_CACHE[key] = None
        return None

    scale = 4
    pw, ph = lw * scale, lh * scale
    grad_l = Image.linear_gradient("L").rotate(90, expand=True).resize((pw, ph), Image.Resampling.BICUBIC)
    colored = ImageOps.colorize(grad_l, black=_hex_to_rgb(color_left), white=_hex_to_rgb(color_right)).convert("RGBA")
    if radius > 0:
        mask = Image.new("L", (pw, ph), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, pw, ph), radius=min(ph // 2, radius * scale), fill=255)
        colored.putalpha(mask)

    ctk_img = ctk.CTkImage(light_image=colored, dark_image=colored, size=(lw, lh))
    _GRAPHIC_CACHE[key] = ctk_img
    return ctk_img


def get_hero_artwork(
    width: int = 460,
    height: int = 720,
    start_hex: str = "#0B1528",
    end_hex: str = "#172E59",
    glow_hex: str = "#3B82F6",
    radius: int = 16,
) -> Optional[ctk.CTkImage]:
    """Generate a high-resolution executive architectural backdrop artwork for the Welcome Hero Panel."""
    lw = max(240, int(width))
    lh = max(320, int(height))
    key = ("hero_art", lw, lh, start_hex.lower(), end_hex.lower(), glow_hex.lower(), int(radius))
    if key in _GRAPHIC_CACHE:
        return _GRAPHIC_CACHE[key]

    try:
        from PIL import Image, ImageDraw, ImageOps  # type: ignore
    except Exception:
        _GRAPHIC_CACHE[key] = None
        return None

    scale = 2
    pw, ph = lw * scale, lh * scale

    grad_l = Image.linear_gradient("L").resize((pw, ph), Image.Resampling.BILINEAR)
    base = ImageOps.colorize(grad_l, black=_hex_to_rgb(start_hex), white=_hex_to_rgb(end_hex)).convert("RGBA")

    # Soft radial ambient glow bloom + architectural orbital rings & precision dot matrix
    glow_layer = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    rg = Image.radial_gradient("L").resize((int(pw * 1.15), int(pw * 1.15)), Image.Resampling.BILINEAR)
    rg_inv = ImageOps.invert(rg)
    glow_rgb = _hex_to_rgb(glow_hex)
    bloom = Image.new("RGBA", rg_inv.size, (*glow_rgb, 0))
    bloom.putalpha(rg_inv.point(lambda v: int(v * 0.24)))
    glow_layer.alpha_composite(bloom, dest=(-int(pw * 0.22), -int(ph * 0.10)))
    glow_layer.alpha_composite(bloom, dest=(int(pw * 0.18), int(ph * 0.45)))

    gd = ImageDraw.Draw(glow_layer)
    # Fine concentric telemetry rings
    cx, cy = int(pw * 0.85), int(ph * 0.16)
    for mult, alpha in ((0.28, 36), (0.44, 24), (0.62, 16)):
        rad = int(min(pw, ph) * mult)
        gd.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), outline=(*glow_rgb, alpha), width=2)

    # Precision architectural dot matrix in lower corner
    step = int(26 * scale)
    for gx in range(int(pw * 0.52), pw - 20, step):
        for gy in range(int(ph * 0.68), ph - 20, step):
            gd.ellipse((gx - 2, gy - 2, gx + 2, gy + 2), fill=(255, 255, 255, 24))

    # Crisp glass rim
    gd.rounded_rectangle(
        (1, 1, pw - 2, ph - 2),
        radius=radius * scale,
        outline=(255, 255, 255, 34),
        width=2,
    )

    art = Image.alpha_composite(base, glow_layer)
    if radius > 0:
        mask = Image.new("L", (pw, ph), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, pw, ph), radius=radius * scale, fill=255)
        art.putalpha(mask)

    ctk_img = ctk.CTkImage(light_image=art, dark_image=art, size=(lw, lh))
    _GRAPHIC_CACHE[key] = ctk_img
    return ctk_img


def get_segmented_health_bar(
    width: int,
    height: int,
    segments: Tuple[Tuple[float, str], ...],
    track_hex: str,
) -> Optional[ctk.CTkImage]:
    """Render an anti-aliased 4x Retina rounded multi-segment progress bar with specular sheen."""
    lw = max(80, int(width))
    lh = max(10, int(height))
    key = ("health_bar", lw, lh, segments, track_hex.lower())
    if key in _GRAPHIC_CACHE:
        return _GRAPHIC_CACHE[key]

    try:
        from PIL import Image, ImageDraw  # type: ignore
    except Exception:
        _GRAPHIC_CACHE[key] = None
        return None

    ss = 8
    hi_scale = 4
    pw, ph = lw * ss, lh * ss
    hi_w, hi_h = lw * hi_scale, lh * hi_scale
    img = Image.new("RGBA", (pw, ph), (*_hex_to_rgb(track_hex), 255))
    d = ImageDraw.Draw(img)

    cur_x = 0.0
    for ratio, col_hex in segments:
        if ratio <= 0.0:
            continue
        seg_w = ratio * pw
        d.rectangle((cur_x, 0, min(float(pw), cur_x + seg_w), float(ph)), fill=_hex_to_rgba(col_hex, 255))
        if cur_x > 2:
            d.line([(cur_x, 0), (cur_x, ph)], fill=(255, 255, 255, 95), width=max(2, ss))
        cur_x += seg_w

    # Subtle glass highlight along top third
    d.rectangle((0, 0, pw, max(2, int(ph * 0.34))), fill=(255, 255, 255, 42))

    # Rounded pill alpha mask
    mask = Image.new("L", (pw, ph), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, pw, ph), radius=ph // 2, fill=255)
    img.putalpha(mask)

    hi_img = img.resize((hi_w, hi_h), Image.Resampling.LANCZOS)
    ctk_img = ctk.CTkImage(light_image=hi_img, dark_image=hi_img, size=(lw, lh))
    _GRAPHIC_CACHE[key] = ctk_img
    return ctk_img

