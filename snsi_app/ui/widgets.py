"""Reusable 90 FPS animated backdrop, breathing UI widgets, Treeview styling, and modal dialogs."""

from __future__ import annotations

import base64
import io
import math
import tkinter as tk
from datetime import datetime
from tkinter import filedialog, ttk
from typing import Any, Callable, Dict, List, Optional, Tuple

import customtkinter as ctk

from ..breathing import BreathingCoordinator, compute_breath_phase, interpolate_hex
from ..config import (
    ASSET_STATUSES,
    DEFAULT_DEVICE_TYPE,
    DEVICE_TYPES,
    MAINTENANCE_STATUS_DONE,
    MAINTENANCE_STATUS_OPEN,
    STATUS_ASSIGNED,
    STATUS_IN_STOCK,
    STATUS_LABELS,
    STATUS_MAINTENANCE,
    STATUS_RETIRED,
    font_spec,
    format_status_display,
    get_ui_font,
    tr,
)
from ..importers_exporters import DuplicatePolicy, ImportSummary
from .icons import device_type_to_icon_name, get_gradient_strip, get_icon_medallion, get_segmented_health_bar, get_vector_icon


def attach_focus_glow(entry: Any, theme: Dict[str, str], target: Optional[Any] = None) -> None:
    """Attach Adobe Spectrum / Apple Pro keyboard focus ring highlight to a CTkEntry or CTkComboBox."""
    box = target or entry

    def _on_focus_in(_e: Any = None) -> None:
        try:
            box.configure(border_color=theme["accent_primary"], border_width=2)
        except Exception:
            pass

    def _on_focus_out(_e: Any = None) -> None:
        try:
            box.configure(border_color=theme["border_subtle"], border_width=1)
        except Exception:
            pass

    try:
        entry.bind("<FocusIn>", _on_focus_in, add="+")
        entry.bind("<FocusOut>", _on_focus_out, add="+")
    except Exception:
        pass


def make_hairline_divider(parent: Any, theme: Dict[str, str], padx: Any = 0, pady: Any = 0) -> ctk.CTkFrame:
    """Create and pack a crisp 1px horizontal hairline divider separating stacked surface groups."""
    div = ctk.CTkFrame(parent, height=1, fg_color=theme["border_subtle"], corner_radius=0)
    div.pack(fill="x", padx=padx, pady=pady)
    return div


def set_hand_cursor(widget: Any, recursive: bool = True) -> None:
    """Safely apply hand2 pointer cursor to clickable CTkFrame/CTkLabel rows and cards."""
    try:
        tk.Widget.configure(widget, cursor="hand2")
    except Exception:
        try:
            widget.configure(cursor="hand2")
        except Exception:
            pass
    if recursive:
        try:
            for child in widget.winfo_children():
                set_hand_cursor(child, recursive=True)
        except Exception:
            pass


def apply_treeview_theme(
    style: ttk.Style,
    theme: Dict[str, str],
    widget_name: str = "SNSI.Treeview",
    lang: str = "ar",
) -> None:
    """Style ttk.Treeview seamlessly to match the Reference Light UI or Dark Mode."""
    try:
        style.theme_use("clam")
    except Exception:
        pass

    family = get_ui_font(lang=lang)
    style.configure(
        widget_name,
        background=theme["bg_card"],
        foreground=theme["text_primary"],
        fieldbackground=theme["bg_card"],
        bordercolor=theme["border_subtle"],
        borderwidth=0,
        rowheight=46,
        font=(family, 13),
    )
    style.map(
        widget_name,
        background=[("selected", theme["accent_soft"] if theme["mode"] == "light" else theme["accent_primary"])],
        foreground=[("selected", theme["accent_primary"] if theme["mode"] == "light" else theme["text_on_accent"])],
    )
    style.configure(
        f"{widget_name}.Heading",
        background=theme["bg_input"],
        foreground=theme["text_secondary"],
        bordercolor=theme["border_subtle"],
        relief="flat",
        padding=(12, 11),
        font=(family, 13, "bold"),
    )
    style.map(
        f"{widget_name}.Heading",
        background=[("active", theme["bg_card_hover"])],
        foreground=[("active", theme["text_primary"])],
    )


class LuxuryAnimatedBackdrop(tk.Canvas):
    """
    Lightweight ~90 FPS luxury animated atmospheric backdrop rendering soft drifting
    ambient light orbs, layered halo rings, and calm breathing gradients using pre-allocated
    Tk canvas items and delta-time kinematics (zero per-frame allocations).
    """

    def __init__(
        self,
        master: Any,
        breathing: BreathingCoordinator,
        breath_key: str,
        theme: Dict[str, str],
        intensity: float = 1.0,
    ) -> None:
        super().__init__(
            master,
            bg=theme["bg_root"],
            highlightthickness=0,
            bd=0,
        )
        self._breathing = breathing
        self._breath_key = breath_key
        self._theme = theme
        self._intensity = max(0.35, min(1.3, intensity))
        self._width = 1280
        self._height = 720
        self._time = 0.0

        # Pre-defined ambient orb descriptors: (base_nx, base_ny, radius_ratio, speed_x, speed_y, phase, color_key)
        self._orb_specs: List[Tuple[float, float, float, float, float, float, str]] = [
            (0.16, 0.22, 0.30, 0.23, 0.17, 0.0, "orb_1"),
            (0.84, 0.20, 0.27, 0.19, 0.25, 1.7, "orb_2"),
            (0.74, 0.80, 0.32, 0.16, 0.21, 3.1, "orb_3"),
            (0.24, 0.78, 0.24, 0.21, 0.15, 4.5, "orb_1"),
        ]
        # Each orb uses 4 concentric ovals for an ultra-smooth diffused 4K luxury glow
        self._orb_layers: List[List[int]] = []
        self._band_id: int = 0
        self._accent_line_id: int = 0
        self._create_items()
        self._update_colors()

        self.bind("<Configure>", self._on_resize)
        self._breathing.register_frame(self._breath_key, self._on_frame)

    def _create_items(self) -> None:
        self._band_id = self.create_rectangle(0, 0, self._width, 5, outline="", width=0)
        self._accent_line_id = self.create_rectangle(0, 0, 320, 4, outline="", width=0)
        for _ in self._orb_specs:
            layers = [
                self.create_oval(0, 0, 10, 10, outline="", width=0),
                self.create_oval(0, 0, 10, 10, outline="", width=0),
                self.create_oval(0, 0, 10, 10, outline="", width=0),
                self.create_oval(0, 0, 10, 10, outline="", width=0),
            ]
            self._orb_layers.append(layers)

    def update_theme(self, theme: Dict[str, str]) -> None:
        self._theme = theme
        try:
            self.configure(bg=theme["bg_root"])
        except Exception:
            pass
        self._update_colors()

    def _update_colors(self, breath_phase: float = 0.45) -> None:
        t = self._theme
        bg = t["bg_root"]
        self.itemconfig(self._band_id, fill=interpolate_hex(bg, t["accent_soft"], 0.55))
        self.itemconfig(
            self._accent_line_id,
            fill=interpolate_hex(t["accent_primary"], t["accent_secondary"], breath_phase),
        )
        for idx, (_nx, _ny, _rr, _sx, _sy, _ph, ckey) in enumerate(self._orb_specs):
            target = t.get(ckey, t["orb_1"])
            strength = (0.30 + 0.16 * breath_phase) * self._intensity
            c_outer = interpolate_hex(bg, target, min(0.85, strength * 0.28))
            c_mid1 = interpolate_hex(bg, target, min(0.88, strength * 0.52))
            c_mid2 = interpolate_hex(bg, target, min(0.92, strength * 0.78))
            c_core = interpolate_hex(bg, target, min(0.96, strength))
            layers = self._orb_layers[idx]
            self.itemconfig(layers[0], fill=c_outer)
            self.itemconfig(layers[1], fill=c_mid1)
            self.itemconfig(layers[2], fill=c_mid2)
            self.itemconfig(layers[3], fill=c_core)

    def _on_resize(self, event: Any) -> None:
        self._width = max(320, int(event.width or 1280))
        self._height = max(240, int(event.height or 720))
        self._position_items(self._time)

    def _on_frame(self, dt: float, elapsed: float) -> None:
        if not self.winfo_exists():
            return
        self._time = elapsed if elapsed > 0 else self._time + dt
        self._position_items(self._time)

    def _position_items(self, t_sec: float) -> None:
        w = self._width
        h = self._height
        base_dim = min(w, h)

        # Gentle breathing accent ribbon along top
        breath = compute_breath_phase(t_sec, 6.5)
        self.coords(self._band_id, 0, 0, w, 5)
        beam_w = max(220, int(w * (0.28 + 0.08 * breath)))
        beam_x = (w - beam_w) * 0.5 + math.sin(t_sec * 0.35) * (w * 0.14)
        self.coords(self._accent_line_id, beam_x, 0, beam_x + beam_w, 4)

        for idx, (nx, ny, rr, sx, sy, phase, _ckey) in enumerate(self._orb_specs):
            cx = (nx * w) + math.sin(t_sec * sx + phase) * (w * 0.065)
            cy = (ny * h) + math.cos(t_sec * sy + phase) * (h * 0.065)
            pulse = 1.0 + 0.09 * math.sin(t_sec * 0.85 + phase)
            r_outer = base_dim * rr * pulse
            r_mid1 = r_outer * 0.76
            r_mid2 = r_outer * 0.52
            r_core = r_outer * 0.28

            layers = self._orb_layers[idx]
            self.coords(layers[0], cx - r_outer, cy - r_outer, cx + r_outer, cy + r_outer)
            self.coords(layers[1], cx - r_mid1, cy - r_mid1, cx + r_mid1, cy + r_mid1)
            self.coords(layers[2], cx - r_mid2, cy - r_mid2, cx + r_mid2, cy + r_mid2)
            self.coords(layers[3], cx - r_core, cy - r_core, cx + r_core, cy + r_core)

        self._update_colors(breath)

    def destroy(self) -> None:
        self._breathing.unregister_frame(self._breath_key)
        super().destroy()


class BreathingCard(ctk.CTkFrame):
    """Card container with continuous sine-wave ambient border glow and smooth hover feedback."""

    def __init__(
        self,
        master: Any,
        breathing: BreathingCoordinator,
        breath_key: str,
        theme: Dict[str, str],
        glow_color: Optional[str] = None,
        phase_offset: float = 0.0,
        interactive: bool = False,
        **kwargs: Any,
    ) -> None:
        self._theme = theme
        self._glow_target = glow_color or theme["accent_primary"]
        self._breathing = breathing
        self._breath_key = breath_key
        self._hovered = False

        kwargs.setdefault("fg_color", theme["bg_card"])
        kwargs.setdefault("corner_radius", 12)
        kwargs.setdefault("border_width", 1)
        kwargs.setdefault("border_color", theme["border_subtle"])
        super().__init__(master, **kwargs)

        self._base_border = theme["border_subtle"]
        self._soft_glow = interpolate_hex(self._base_border, self._glow_target, 0.30)
        self._hover_glow = interpolate_hex(self._base_border, self._glow_target, 0.65)

        if interactive:
            self.bind("<Enter>", self._on_enter)
            self.bind("<Leave>", self._on_leave)

        self._breathing.register(self._breath_key, self._on_breath_tick, phase_offset=phase_offset)

    def _on_enter(self, _event: Any = None) -> None:
        self._hovered = True
        try:
            self.configure(fg_color=self._theme["bg_card_hover"], border_color=self._hover_glow)
        except Exception:
            pass

    def _on_leave(self, _event: Any = None) -> None:
        self._hovered = False
        try:
            self.configure(fg_color=self._theme["bg_card"])
        except Exception:
            pass

    def _on_breath_tick(self, phase: float) -> None:
        if self._hovered:
            return
        try:
            if self.winfo_exists():
                color = interpolate_hex(self._base_border, self._soft_glow, phase)
                self.configure(border_color=color)
        except Exception:
            pass

    def destroy(self) -> None:
        self._breathing.unregister(self._breath_key)
        super().destroy()


class BreathingStatusDot(ctk.CTkFrame):
    """Small circular status beacon that gently breathes in luminance."""

    def __init__(
        self,
        master: Any,
        breathing: BreathingCoordinator,
        breath_key: str,
        color_dim: str,
        color_bright: str,
        size: int = 10,
        phase_offset: float = 0.0,
    ) -> None:
        super().__init__(
            master,
            width=size,
            height=size,
            corner_radius=size // 2,
            fg_color=color_bright,
        )
        self.pack_propagate(False)
        self._breathing = breathing
        self._breath_key = breath_key
        self._color_dim = color_dim
        self._color_bright = color_bright
        self._breathing.register(self._breath_key, self._on_breath_tick, phase_offset=phase_offset)

    def _on_breath_tick(self, phase: float) -> None:
        try:
            if self.winfo_exists():
                self.configure(fg_color=interpolate_hex(self._color_dim, self._color_bright, phase))
        except Exception:
            pass

    def destroy(self) -> None:
        self._breathing.unregister(self._breath_key)
        super().destroy()


class CircularProgressRing(ctk.CTkFrame):
    """Razor-sharp 4x Retina HiDPI circular percentage ring with crisp ClearType text overlay."""

    def __init__(
        self,
        master: Any,
        bg_color: str,
        track_color: str,
        arc_color: str,
        text_color: str,
        size: int = 56,
    ) -> None:
        super().__init__(master, width=size, height=size, fg_color="transparent")
        self.pack_propagate(False)
        self._size = max(32, int(size))
        self._bg_color = bg_color
        self._track_color = track_color
        self._arc_color = arc_color
        self._text_color = text_color
        self._ring_img: Optional[ctk.CTkImage] = None
        self._ring_lbl: Optional[ctk.CTkLabel] = None
        self._canvas: Optional[ctk.CTkCanvas] = None

        try:
            from PIL import Image, ImageDraw  # noqa: F401

            self._has_pil = True
            self._ring_lbl = ctk.CTkLabel(
                self,
                text="0%",
                compound="center",
                width=self._size,
                height=self._size,
                text_color=text_color,
                font=font_spec("en", max(10, int(round(self._size * 0.21))), "bold"),
            )
            self._ring_lbl.pack(fill="both", expand=True)
        except Exception:
            self._has_pil = False
            self._canvas = ctk.CTkCanvas(
                self,
                width=self._size,
                height=self._size,
                bg=bg_color,
                highlightthickness=0,
                bd=0,
            )
            self._canvas.pack(fill="both", expand=True)

        self.set_progress(0.0)

    def set_progress(self, ratio: float) -> None:
        clamped = max(0.0, min(1.0, float(ratio)))
        pct = f"{int(round(clamped * 100))}%"
        s = self._size

        if self._has_pil and self._ring_lbl is not None:
            try:
                from PIL import Image, ImageDraw  # type: ignore

                ss = 8
                hi_scale = 4
                ds = s * ss
                hi_s = s * hi_scale
                pad = max(8, int(round(ds * 0.11)))
                stroke = max(6, int(round(ds * 0.088)))

                img = Image.new("RGBA", (ds, ds), (0, 0, 0, 0))
                d = ImageDraw.Draw(img)
                # Subtle background track + soft arc halo + rounded arc end-caps
                d.ellipse((pad, pad, ds - pad, ds - pad), outline=self._track_color, width=stroke)
                if clamped > 0.0:
                    sweep = max(4.0, clamped * 360.0)
                    d.arc(
                        (pad, pad, ds - pad, ds - pad),
                        start=-90.0,
                        end=-90.0 + sweep,
                        fill=self._arc_color,
                        width=stroke,
                    )
                    # Crisp rounded end-caps at -90 deg and (-90 + sweep) deg
                    r_mid = (ds - 2 * pad) / 2.0
                    cx_c = cy_c = ds / 2.0
                    cap_r = stroke / 2.0
                    for deg in (-90.0, -90.0 + sweep):
                        rad = math.radians(deg)
                        ex = cx_c + r_mid * math.cos(rad)
                        ey = cy_c + r_mid * math.sin(rad)
                        d.ellipse((ex - cap_r, ey - cap_r, ex + cap_r, ey + cap_r), fill=self._arc_color)
                hi_img = img.resize((hi_s, hi_s), Image.Resampling.LANCZOS)
                self._ring_img = ctk.CTkImage(light_image=hi_img, dark_image=hi_img, size=(s, s))
                self._ring_lbl.configure(image=self._ring_img, text=pct)
                return
            except Exception:
                pass

        if self._canvas is not None:
            pad = 5
            self._canvas.delete("all")
            self._canvas.create_oval(
                pad, pad, s - pad, s - pad, outline=self._track_color, width=4
            )
            if clamped > 0.0:
                extent = -359.9 * clamped
                self._canvas.create_arc(
                    pad,
                    pad,
                    s - pad,
                    s - pad,
                    start=90,
                    extent=extent,
                    style="arc",
                    outline=self._arc_color,
                    width=4,
                )
            self._canvas.create_text(
                s // 2,
                s // 2,
                text=pct,
                fill=self._text_color,
                font=font_spec("en", 10, "bold"),
            )


class ToastBanner(ctk.CTkFrame):
    """Non-blocking toast notification banner sized cleanly for 4K readability."""

    def __init__(
        self,
        master: Any,
        breathing: BreathingCoordinator,
        theme: Dict[str, str],
        message: str,
        kind: str = "info",
    ) -> None:
        accent = {
            "success": theme["accent_success"],
            "warning": theme["accent_amber"],
            "error": theme["accent_danger"],
        }.get(kind, theme["accent_primary"])

        super().__init__(
            master,
            fg_color=theme["bg_card"],
            border_width=2,
            border_color=accent,
            corner_radius=12,
        )
        dot = ctk.CTkFrame(self, width=10, height=10, corner_radius=5, fg_color=accent)
        dot.pack(side="left", padx=(16, 10), pady=12)

        label = ctk.CTkLabel(
            self,
            text=message,
            font=font_spec(size=13, weight="bold", text=message),
            text_color=theme["text_primary"],
        )
        label.pack(side="left", padx=(0, 18), pady=10)

        breathing.schedule_once(3800, self._safe_destroy)

    def _safe_destroy(self) -> None:
        try:
            if self.winfo_exists():
                self.destroy()
        except Exception:
            pass


class _BaseModal(ctk.CTkToplevel):
    """Centered modal dialog helper with screen-clamped 4K sizing and keyboard Escape support."""

    def __init__(self, parent: Any, theme: Dict[str, str], title: str, width: int = 580, height: int = 600) -> None:
        super().__init__(parent)
        self._theme = theme
        self.title(title)
        self.configure(fg_color=theme["bg_root"])
        self.resizable(False, False)
        self.transient(parent)
        self.grab_set()

        parent.update_idletasks()
        sw = max(960, int(parent.winfo_screenwidth() or 1920))
        sh = max(640, int(parent.winfo_screenheight() or 1080))
        w = min(int(width), max(420, int(sw * 0.90)))
        h = min(int(height), max(360, int(sh * 0.88)))
        px = parent.winfo_rootx() + max(0, (parent.winfo_width() - w) // 2)
        py = parent.winfo_rooty() + max(0, (parent.winfo_height() - h) // 2)
        self.geometry(f"{w}x{h}+{px}+{py}")
        self.bind("<Escape>", lambda _e: self.destroy())


class AssetFormDialog(_BaseModal):
    """Modal dialog for Creating or Editing an IT Asset (all 9 required fields including device_type)."""

    def __init__(
        self,
        parent: Any,
        theme: Dict[str, str],
        lang: str,
        asset: Optional[Dict[str, Any]] = None,
        on_submit: Optional[Callable[[Dict[str, str]], None]] = None,
        beneficiary_options: Optional[List[str]] = None,
        on_quick_add_beneficiary: Optional[Callable[[str], None]] = None,
    ) -> None:
        is_edit = asset is not None
        title = (
            ("تعديل بيانات العتاد" if is_edit else "إضافة عتاد جديد")
            if lang == "ar"
            else ("Edit IT Asset" if is_edit else "Add New IT Asset")
        )
        super().__init__(parent, theme, title, width=660, height=760)
        self._on_submit = on_submit
        self._on_quick_add_beneficiary = on_quick_add_beneficiary
        self._lang = lang

        container = ctk.CTkFrame(
            self,
            fg_color=theme["bg_surface"],
            corner_radius=16,
            border_width=1,
            border_color=theme["border_subtle"],
        )
        container.pack(fill="both", expand=True, padx=20, pady=20)

        top_strip = get_gradient_strip(600, 3, theme["accent_primary"], theme["accent_secondary"], radius=2)
        if top_strip is not None:
            ctk.CTkLabel(container, text="", image=top_strip, height=3).pack(fill="x", padx=20, pady=(0, 2))

        anchor = "e" if lang == "ar" else "w"
        justify = "right" if lang == "ar" else "left"

        ctk.CTkLabel(
            container,
            text=title,
            font=font_spec(lang, 19, "bold", text=title),
            text_color=theme["text_primary"],
            anchor=anchor,
        ).pack(fill="x", padx=22, pady=(14, 10))

        make_hairline_divider(container, theme, padx=22, pady=(0, 6))

        form_frame = ctk.CTkScrollableFrame(container, fg_color="transparent")
        form_frame.pack(fill="both", expand=True, padx=16, pady=(0, 8))

        def add_entry(label_key: str, default_val: str = "", required: bool = False, script: Optional[str] = None) -> ctk.CTkEntry:
            label_text = tr(lang, label_key) + (" *" if required else "")
            ctk.CTkLabel(
                form_frame,
                text=label_text,
                font=font_spec(lang, 13, "bold", text=label_text),
                text_color=theme["text_secondary"],
                anchor=anchor,
            ).pack(fill="x", padx=8, pady=(10, 4))
            entry = ctk.CTkEntry(
                form_frame,
                height=42,
                fg_color=theme["bg_input"],
                border_width=1,
                border_color=theme["border_subtle"],
                text_color=theme["text_primary"],
                justify=justify,
                font=font_spec(lang, 13, force_script=script),
            )
            if default_val:
                entry.insert(0, default_val)
            entry.pack(fill="x", padx=8)
            attach_focus_glow(entry, theme)
            return entry

        self._serial_entry = add_entry("col_serial", str(asset["serial_number"]) if asset else "", required=True, script="en")
        self._designation_entry = add_entry("col_designation", str(asset["designation"]) if asset else "", required=True)

        # Device Type (صنف الجهاز) ComboBox/Menu
        ctk.CTkLabel(
            form_frame,
            text=f"{tr(lang, 'col_device_type')} *",
            font=font_spec(lang, 13, "bold"),
            text_color=theme["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=8, pady=(10, 4))

        current_dtype = str(asset.get("device_type", DEFAULT_DEVICE_TYPE)) if asset else DEFAULT_DEVICE_TYPE
        dtype_values = list(DEVICE_TYPES)
        if current_dtype and current_dtype not in dtype_values:
            dtype_values.insert(0, current_dtype)
        self._dtype_var = ctk.StringVar(value=current_dtype or DEFAULT_DEVICE_TYPE)
        self._dtype_menu = ctk.CTkOptionMenu(
            form_frame,
            values=dtype_values,
            variable=self._dtype_var,
            height=42,
            fg_color=theme["bg_input"],
            button_color=theme["accent_primary"],
            button_hover_color=theme["accent_primary_bright"],
            text_color=theme["text_primary"],
            font=font_spec("ar", 13),
        )
        self._dtype_menu.pack(fill="x", padx=8)

        # Beneficiary ComboBox + Quick-Add Button
        ctk.CTkLabel(
            form_frame,
            text=tr(lang, "col_beneficiary"),
            font=font_spec(lang, 13, "bold"),
            text_color=theme["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=8, pady=(10, 4))

        ben_row = ctk.CTkFrame(form_frame, fg_color="transparent")
        ben_row.pack(fill="x", padx=8)

        self._beneficiary_options: List[str] = list(beneficiary_options or [])
        current_ben = str(asset.get("beneficiary", "")) if asset else ""
        if current_ben and current_ben not in self._beneficiary_options:
            self._beneficiary_options.insert(0, current_ben)

        self._beneficiary_combo = ctk.CTkComboBox(
            ben_row,
            values=self._beneficiary_options if self._beneficiary_options else [""],
            height=42,
            fg_color=theme["bg_input"],
            border_width=1,
            border_color=theme["border_subtle"],
            button_color=theme["accent_primary"],
            text_color=theme["text_primary"],
            justify=justify,
            font=font_spec(lang, 13),
        )
        self._beneficiary_combo.set(current_ben)
        attach_focus_glow(self._beneficiary_combo, theme)
        self._beneficiary_combo.pack(side="right" if lang == "ar" else "left", fill="x", expand=True)

        ctk.CTkButton(
            ben_row,
            text="+",
            width=44,
            height=42,
            fg_color=theme["accent_primary"],
            hover_color=theme["accent_primary_bright"],
            text_color=theme["text_on_accent"],
            font=font_spec("en", 17, "bold"),
            command=self._quick_add_beneficiary_prompt,
        ).pack(side="left" if lang == "ar" else "right", padx=(8, 0) if lang == "en" else (0, 8))

        self._supplier_entry = add_entry("col_supplier", str(asset.get("supplier", "")) if asset else "")

        # Status dropdown
        ctk.CTkLabel(
            form_frame,
            text=f"{tr(lang, 'col_status')} *",
            font=font_spec(lang, 13, "bold"),
            text_color=theme["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=8, pady=(10, 4))

        self._status_display_to_canon: Dict[str, str] = {}
        display_values: List[str] = []
        for s in ASSET_STATUSES:
            disp = format_status_display(s, lang)
            self._status_display_to_canon[disp] = s
            display_values.append(disp)

        current_canon = str(asset["status"]) if asset else STATUS_IN_STOCK
        default_disp = format_status_display(current_canon, lang)
        if default_disp not in self._status_display_to_canon:
            self._status_display_to_canon[default_disp] = current_canon
            display_values.append(default_disp)

        self._status_var = ctk.StringVar(value=default_disp)
        self._status_menu = ctk.CTkOptionMenu(
            form_frame,
            values=display_values,
            variable=self._status_var,
            height=42,
            fg_color=theme["bg_input"],
            button_color=theme["accent_primary"],
            button_hover_color=theme["accent_primary_bright"],
            text_color=theme["text_primary"],
            font=font_spec(lang, 13),
        )
        self._status_menu.pack(fill="x", padx=8)

        default_date = str(asset.get("receipt_date", "")) if asset else datetime.now().strftime("%Y-%m-%d")
        self._receipt_date_entry = add_entry("col_receipt_date", default_date, script="en")
        self._c12_entry = add_entry("col_c12", str(asset.get("c12_voucher_no", "")) if asset else "", script="en")

        self._error_label = ctk.CTkLabel(
            container,
            text="",
            font=font_spec(lang, 12, "bold"),
            text_color=theme["accent_danger"],
        )
        self._error_label.pack(fill="x", padx=22, pady=(2, 4))

        make_hairline_divider(container, theme, padx=22, pady=(2, 4))

        btn_row = ctk.CTkFrame(container, fg_color="transparent")
        btn_row.pack(fill="x", padx=22, pady=(6, 18))

        ctk.CTkButton(
            btn_row,
            text=tr(lang, "btn_save"),
            height=44,
            fg_color=theme["accent_primary"],
            hover_color=theme["accent_primary_bright"],
            text_color=theme["text_on_accent"],
            font=font_spec(lang, 13, "bold"),
            command=self._handle_save,
        ).pack(side="right" if lang == "ar" else "left", expand=True, fill="x", padx=5)

        ctk.CTkButton(
            btn_row,
            text=tr(lang, "btn_cancel"),
            height=44,
            fg_color=theme["bg_card"],
            hover_color=theme["bg_card_hover"],
            border_width=1,
            border_color=theme["border_subtle"],
            text_color=theme["text_primary"],
            font=font_spec(lang, 13),
            command=self.destroy,
        ).pack(side="left" if lang == "ar" else "right", expand=True, fill="x", padx=5)

    def _handle_save(self) -> None:
        serial = self._serial_entry.get().strip()
        designation = self._designation_entry.get().strip()
        status_canon = self._status_display_to_canon.get(self._status_var.get(), STATUS_IN_STOCK)
        device_type = self._dtype_var.get().strip() or DEFAULT_DEVICE_TYPE

        if not serial or not designation or not status_canon:
            msg = (
                "يرجى ملء الحقول الإلزامية: الرقم التسلسلي، التعيين، والحالة."
                if self._lang == "ar"
                else "Please fill required fields: Serial Number, Designation, and Status."
            )
            self._error_label.configure(text=msg)
            return

        payload = {
            "serial_number": serial,
            "designation": designation,
            "device_type": device_type,
            "beneficiary": self._beneficiary_combo.get().strip(),
            "supplier": self._supplier_entry.get().strip(),
            "status": status_canon,
            "receipt_date": self._receipt_date_entry.get().strip(),
            "c12_voucher_no": self._c12_entry.get().strip(),
        }
        try:
            if self._on_submit:
                self._on_submit(payload)
            self.destroy()
        except Exception as exc:
            self._error_label.configure(text=str(exc))

    def _quick_add_beneficiary_prompt(self) -> None:
        def on_created(data: Dict[str, str]) -> None:
            name = data["name"]
            if self._on_quick_add_beneficiary:
                self._on_quick_add_beneficiary(name)
            if name not in self._beneficiary_options:
                self._beneficiary_options.append(name)
                self._beneficiary_combo.configure(values=self._beneficiary_options)
            self._beneficiary_combo.set(name)

        BeneficiaryFormDialog(self, self._theme, self._lang, beneficiary=None, on_submit=on_created)


class DuplicatePolicyDialog(_BaseModal):
    """Prompt user to Skip or Update existing records when serial_number already exists during JSON import."""

    def __init__(
        self,
        parent: Any,
        theme: Dict[str, str],
        lang: str,
        duplicate_count: int,
        sample_serials: List[str],
    ) -> None:
        title = "تعارض في الأرقام التسلسلية" if lang == "ar" else "Duplicate Serial Numbers Detected"
        super().__init__(parent, theme, title, width=560, height=360)
        self.choice: Optional[DuplicatePolicy] = None

        box = ctk.CTkFrame(
            self,
            fg_color=theme["bg_surface"],
            corner_radius=16,
            border_width=1,
            border_color=theme["border_subtle"],
        )
        box.pack(fill="both", expand=True, padx=20, pady=20)

        samples_text = ", ".join(sample_serials)
        if duplicate_count > len(sample_serials):
            samples_text += " ..."

        if lang == "ar":
            body = (
                f"تم العثور على {duplicate_count} سجل(سجلات) برقم تسلسلي موجود مسبقاً في قاعدة البيانات.\n\n"
                f"أمثلة: {samples_text}\n\n"
                "كيف تود التعامل مع السجلات المكررة؟"
            )
            skip_txt = "تخطي المكرر (Skip)"
            update_txt = "تحديث الموجود (Update)"
            cancel_txt = "إلغاء الاستيراد"
        else:
            body = (
                f"Found {duplicate_count} record(s) whose Serial Number already exists in the database.\n\n"
                f"Examples: {samples_text}\n\n"
                "How would you like to handle existing records?"
            )
            skip_txt = "Skip Existing"
            update_txt = "Update Existing"
            cancel_txt = "Cancel Import"

        ctk.CTkLabel(
            box,
            text=title,
            font=font_spec(lang, 18, "bold"),
            text_color=theme["accent_amber"],
        ).pack(padx=20, pady=(20, 12))

        ctk.CTkLabel(
            box,
            text=body,
            font=font_spec(lang, 13),
            text_color=theme["text_primary"],
            wraplength=470,
            justify="right" if lang == "ar" else "left",
        ).pack(padx=20, pady=(0, 18))

        btn_row = ctk.CTkFrame(box, fg_color="transparent")
        btn_row.pack(fill="x", padx=20, pady=(4, 18))

        ctk.CTkButton(
            btn_row,
            text=update_txt,
            height=42,
            fg_color=theme["accent_primary"],
            hover_color=theme["accent_primary_bright"],
            text_color=theme["text_on_accent"],
            font=font_spec(lang, 13, "bold"),
            command=lambda: self._select("update"),
        ).pack(side="left", expand=True, fill="x", padx=5)

        ctk.CTkButton(
            btn_row,
            text=skip_txt,
            height=42,
            fg_color=theme["accent_secondary"],
            text_color="#FFFFFF",
            font=font_spec(lang, 13, "bold"),
            command=lambda: self._select("skip"),
        ).pack(side="left", expand=True, fill="x", padx=5)

        ctk.CTkButton(
            btn_row,
            text=cancel_txt,
            height=42,
            fg_color=theme["bg_card"],
            border_width=1,
            border_color=theme["border_subtle"],
            text_color=theme["text_primary"],
            font=font_spec(lang, 13),
            command=self.destroy,
        ).pack(side="left", expand=True, fill="x", padx=5)

    def _select(self, policy: DuplicatePolicy) -> None:
        self.choice = policy
        self.destroy()


class ImportSummaryDialog(_BaseModal):
    """Display clean summary counts after JSON import."""

    def __init__(self, parent: Any, theme: Dict[str, str], lang: str, summary: ImportSummary) -> None:
        title = "ملخص استيراد JSON" if lang == "ar" else "JSON Import Summary"
        super().__init__(parent, theme, title, width=500, height=380)

        box = ctk.CTkFrame(
            self,
            fg_color=theme["bg_surface"],
            corner_radius=16,
            border_width=1,
            border_color=theme["border_subtle"],
        )
        box.pack(fill="both", expand=True, padx=20, pady=20)

        ctk.CTkLabel(
            box,
            text=title,
            font=font_spec(lang, 18, "bold"),
            text_color=theme["accent_primary"],
        ).pack(pady=(18, 14))

        rows = (
            [
                ("سجلات مستوردة جديدة", summary.imported, theme["accent_success"]),
                ("سجلات تم تحديثها", summary.updated, theme["accent_secondary"]),
                ("سجلات تم تخطيها (مكررة)", summary.skipped, theme["accent_amber"]),
                ("سجلات غير صالحة / ناقصة", summary.invalid, theme["accent_danger"]),
            ]
            if lang == "ar"
            else [
                ("Imported (New)", summary.imported, theme["accent_success"]),
                ("Updated (Existing)", summary.updated, theme["accent_secondary"]),
                ("Skipped (Duplicates)", summary.skipped, theme["accent_amber"]),
                ("Invalid / Missing Fields", summary.invalid, theme["accent_danger"]),
            ]
        )

        for label, val, color in rows:
            line = ctk.CTkFrame(box, fg_color=theme["bg_input"], corner_radius=9)
            line.pack(fill="x", padx=20, pady=5)
            ctk.CTkLabel(line, text=label, font=font_spec(lang, 13), text_color=theme["text_primary"]).pack(
                side="right" if lang == "ar" else "left", padx=14, pady=9
            )
            ctk.CTkLabel(line, text=str(val), font=font_spec("en", 14, "bold"), text_color=color).pack(
                side="left" if lang == "ar" else "right", padx=14, pady=9
            )

        ctk.CTkButton(
            box,
            text="حسناً" if lang == "ar" else "OK",
            height=42,
            fg_color=theme["accent_primary"],
            text_color=theme["text_on_accent"],
            font=font_spec(lang, 13, "bold"),
            command=self.destroy,
        ).pack(pady=(16, 16), padx=20, fill="x")


class ConfirmDialog(_BaseModal):
    """Clean themed confirmation modal."""

    def __init__(self, parent: Any, theme: Dict[str, str], lang: str, title: str, message: str) -> None:
        super().__init__(parent, theme, title, width=480, height=260)
        self.confirmed = False

        box = ctk.CTkFrame(
            self,
            fg_color=theme["bg_surface"],
            corner_radius=16,
            border_width=1,
            border_color=theme["border_subtle"],
        )
        box.pack(fill="both", expand=True, padx=18, pady=18)

        ctk.CTkLabel(
            box,
            text=message,
            font=font_spec(lang, 14),
            text_color=theme["text_primary"],
            wraplength=410,
        ).pack(padx=20, pady=(28, 20))

        row = ctk.CTkFrame(box, fg_color="transparent")
        row.pack(fill="x", padx=20, pady=(4, 16))

        ctk.CTkButton(
            row,
            text="تأكيد الحذف" if lang == "ar" else "Confirm",
            height=42,
            fg_color=theme["accent_danger"],
            text_color="#FFFFFF",
            font=font_spec(lang, 13, "bold"),
            command=self._accept,
        ).pack(side="left", expand=True, fill="x", padx=5)

        ctk.CTkButton(
            row,
            text=tr(lang, "btn_cancel"),
            height=42,
            fg_color=theme["bg_card"],
            border_width=1,
            border_color=theme["border_subtle"],
            text_color=theme["text_primary"],
            font=font_spec(lang, 13),
            command=self.destroy,
        ).pack(side="left", expand=True, fill="x", padx=5)

    def _accept(self) -> None:
        self.confirmed = True
        self.destroy()


class OpenMaintenanceDialog(_BaseModal):
    """Dialog to open a new maintenance ticket and set asset status to Maintenance."""

    def __init__(
        self,
        parent: Any,
        theme: Dict[str, str],
        lang: str,
        assets: List[Dict[str, Any]],
        on_submit: Callable[[int, str, str, str, float], None],
        preselected_asset_id: Optional[int] = None,
    ) -> None:
        title = tr(lang, "btn_new_ticket")
        super().__init__(parent, theme, title, width=600, height=580)
        self._lang = lang
        self._on_submit = on_submit

        box = ctk.CTkFrame(
            self,
            fg_color=theme["bg_surface"],
            corner_radius=16,
            border_width=1,
            border_color=theme["border_subtle"],
        )
        box.pack(fill="both", expand=True, padx=18, pady=18)

        top_strip = get_gradient_strip(540, 3, theme["accent_amber"], theme["accent_primary"], radius=2)
        if top_strip is not None:
            ctk.CTkLabel(box, text="", image=top_strip, height=3).pack(fill="x", padx=18, pady=(0, 2))

        anchor = "e" if lang == "ar" else "w"
        justify = "right" if lang == "ar" else "left"

        ctk.CTkLabel(
            box,
            text=title,
            font=font_spec(lang, 18, "bold"),
            text_color=theme["text_primary"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(14, 10))

        make_hairline_divider(box, theme, padx=20, pady=(0, 8))

        self._label_to_id: Dict[str, int] = {}
        options: List[str] = []
        default_opt = ""
        for a in assets:
            lbl = f"{a['serial_number']} — {a['designation']} ({STATUS_LABELS.get(a['status'], {}).get(lang, a['status'])})"
            self._label_to_id[lbl] = int(a["id"])
            options.append(lbl)
            if preselected_asset_id and int(a["id"]) == preselected_asset_id:
                default_opt = lbl

        if not options:
            options = ["—"]
        if not default_opt:
            default_opt = options[0]

        ctk.CTkLabel(
            box,
            text="العتاد المستهدف" if lang == "ar" else "Target Asset",
            font=font_spec(lang, 13, "bold"),
            text_color=theme["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(4, 3))

        self._asset_var = ctk.StringVar(value=default_opt)
        ctk.CTkOptionMenu(
            box,
            values=options,
            variable=self._asset_var,
            height=40,
            fg_color=theme["bg_input"],
            button_color=theme["accent_primary"],
            text_color=theme["text_primary"],
            font=font_spec(lang, 13),
        ).pack(fill="x", padx=20)

        ctk.CTkLabel(
            box,
            text="تاريخ العطل" if lang == "ar" else "Issue Date",
            font=font_spec(lang, 13, "bold"),
            text_color=theme["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(12, 3))

        self._date_entry = ctk.CTkEntry(
            box,
            height=40,
            fg_color=theme["bg_input"],
            border_width=1,
            border_color=theme["border_subtle"],
            text_color=theme["text_primary"],
            justify=justify,
            font=font_spec("en", 13),
        )
        self._date_entry.insert(0, datetime.now().strftime("%Y-%m-%d"))
        self._date_entry.pack(fill="x", padx=20)
        attach_focus_glow(self._date_entry, theme)

        ctk.CTkLabel(
            box,
            text="وصف العطل *" if lang == "ar" else "Issue Description *",
            font=font_spec(lang, 13, "bold"),
            text_color=theme["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(12, 3))

        self._desc_entry = ctk.CTkEntry(
            box,
            height=40,
            fg_color=theme["bg_input"],
            border_width=1,
            border_color=theme["border_subtle"],
            text_color=theme["text_primary"],
            justify=justify,
            font=font_spec(lang, 13),
        )
        self._desc_entry.pack(fill="x", padx=20)
        attach_focus_glow(self._desc_entry, theme)

        ctk.CTkLabel(
            box,
            text="الإجراء الأولي (اختياري)" if lang == "ar" else "Initial Action (Optional)",
            font=font_spec(lang, 13, "bold"),
            text_color=theme["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(12, 3))

        self._action_entry = ctk.CTkEntry(
            box,
            height=40,
            fg_color=theme["bg_input"],
            border_width=1,
            border_color=theme["border_subtle"],
            text_color=theme["text_primary"],
            justify=justify,
            font=font_spec(lang, 13),
        )
        self._action_entry.pack(fill="x", padx=20)
        attach_focus_glow(self._action_entry, theme)

        ctk.CTkLabel(
            box,
            text="التكلفة التقديرية" if lang == "ar" else "Estimated Cost",
            font=font_spec(lang, 13, "bold"),
            text_color=theme["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(12, 3))

        self._cost_entry = ctk.CTkEntry(
            box,
            height=40,
            fg_color=theme["bg_input"],
            border_width=1,
            border_color=theme["border_subtle"],
            text_color=theme["text_primary"],
            justify=justify,
            font=font_spec("en", 13),
        )
        self._cost_entry.insert(0, "0")
        self._cost_entry.pack(fill="x", padx=20)
        attach_focus_glow(self._cost_entry, theme)

        self._err = ctk.CTkLabel(box, text="", font=font_spec(lang, 12, "bold"), text_color=theme["accent_danger"])
        self._err.pack(fill="x", padx=20, pady=4)

        row = ctk.CTkFrame(box, fg_color="transparent")
        row.pack(fill="x", padx=20, pady=(8, 16))
        ctk.CTkButton(
            row,
            text=tr(lang, "btn_save"),
            height=42,
            fg_color=theme["accent_amber"],
            text_color="#FFFFFF",
            font=font_spec(lang, 13, "bold"),
            command=self._submit,
        ).pack(side="left", expand=True, fill="x", padx=5)
        ctk.CTkButton(
            row,
            text=tr(lang, "btn_cancel"),
            height=42,
            fg_color=theme["bg_card"],
            border_width=1,
            border_color=theme["border_subtle"],
            text_color=theme["text_primary"],
            font=font_spec(lang, 13),
            command=self.destroy,
        ).pack(side="left", expand=True, fill="x", padx=5)

    def _submit(self) -> None:
        asset_id = self._label_to_id.get(self._asset_var.get())
        if not asset_id:
            self._err.configure(text="لا يوجد عتاد متاح." if self._lang == "ar" else "No asset available.")
            return
        desc = self._desc_entry.get().strip()
        if not desc:
            self._err.configure(text="يرجى إدخال وصف العطل." if self._lang == "ar" else "Issue description is required.")
            return
        try:
            cost_val = float(self._cost_entry.get().strip() or "0")
        except ValueError:
            self._err.configure(text="يرجى إدخال رقم صحيح للتكلفة." if self._lang == "ar" else "Invalid cost value.")
            return

        self._on_submit(asset_id, self._date_entry.get().strip(), desc, self._action_entry.get().strip(), cost_val)
        self.destroy()


class ResolveMaintenanceDialog(_BaseModal):
    """Dialog to resolve a maintenance ticket and cleanly restore asset status."""

    def __init__(
        self,
        parent: Any,
        theme: Dict[str, str],
        lang: str,
        ticket: Dict[str, Any],
        on_submit: Callable[[int, str, float], None],
    ) -> None:
        title = tr(lang, "btn_resolve_ticket")
        super().__init__(parent, theme, title, width=540, height=420)
        self._ticket = ticket
        self._on_submit = on_submit
        self._lang = lang

        box = ctk.CTkFrame(
            self,
            fg_color=theme["bg_surface"],
            corner_radius=16,
            border_width=1,
            border_color=theme["border_subtle"],
        )
        box.pack(fill="both", expand=True, padx=18, pady=18)

        top_strip = get_gradient_strip(480, 3, theme["accent_success"], theme["accent_primary"], radius=2)
        if top_strip is not None:
            ctk.CTkLabel(box, text="", image=top_strip, height=3).pack(fill="x", padx=18, pady=(0, 2))

        anchor = "e" if lang == "ar" else "w"
        justify = "right" if lang == "ar" else "left"

        ctk.CTkLabel(
            box,
            text=f"{ticket['serial_number']} · {ticket['designation']}",
            font=font_spec(lang, 16, "bold", text=ticket["designation"]),
            text_color=theme["accent_primary"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(14, 8))

        make_hairline_divider(box, theme, padx=20, pady=(0, 6))

        ctk.CTkLabel(
            box,
            text="الإجراء المتخذ / الإصلاح *" if lang == "ar" else "Action Taken / Resolution *",
            font=font_spec(lang, 13, "bold"),
            text_color=theme["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(8, 3))

        self._action_entry = ctk.CTkEntry(
            box,
            height=42,
            fg_color=theme["bg_input"],
            border_width=1,
            border_color=theme["border_subtle"],
            text_color=theme["text_primary"],
            justify=justify,
            font=font_spec(lang, 13),
        )
        if ticket.get("action_taken"):
            self._action_entry.insert(0, str(ticket["action_taken"]))
        self._action_entry.pack(fill="x", padx=20)
        attach_focus_glow(self._action_entry, theme)

        ctk.CTkLabel(
            box,
            text="التكلفة النهائية" if lang == "ar" else "Final Cost",
            font=font_spec(lang, 13, "bold"),
            text_color=theme["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(12, 3))

        self._cost_entry = ctk.CTkEntry(
            box,
            height=42,
            fg_color=theme["bg_input"],
            border_width=1,
            border_color=theme["border_subtle"],
            text_color=theme["text_primary"],
            justify=justify,
            font=font_spec("en", 13),
        )
        self._cost_entry.insert(0, str(ticket.get("cost", 0.0)))
        self._cost_entry.pack(fill="x", padx=20)
        attach_focus_glow(self._cost_entry, theme)

        self._err = ctk.CTkLabel(box, text="", font=font_spec(lang, 12, "bold"), text_color=theme["accent_danger"])
        self._err.pack(fill="x", padx=20, pady=4)

        row = ctk.CTkFrame(box, fg_color="transparent")
        row.pack(fill="x", padx=20, pady=(12, 16))
        ctk.CTkButton(
            row,
            text="تأكيد الإنهاء واستعادة الحالة" if lang == "ar" else "Resolve & Restore Status",
            height=42,
            fg_color=theme["accent_success"],
            text_color="#FFFFFF",
            font=font_spec(lang, 13, "bold"),
            command=self._submit,
        ).pack(side="left", expand=True, fill="x", padx=5)
        ctk.CTkButton(
            row,
            text=tr(lang, "btn_cancel"),
            height=42,
            fg_color=theme["bg_card"],
            border_width=1,
            border_color=theme["border_subtle"],
            text_color=theme["text_primary"],
            font=font_spec(lang, 13),
            command=self.destroy,
        ).pack(side="left", expand=True, fill="x", padx=5)

    def _submit(self) -> None:
        action = self._action_entry.get().strip()
        if not action:
            self._err.configure(text="يرجى إدخال الإجراء المتخذ." if self._lang == "ar" else "Please enter the action taken.")
            return
        try:
            cost_val = float(self._cost_entry.get().strip() or "0")
        except ValueError:
            self._err.configure(text="قيمة التكلفة غير صالحة." if self._lang == "ar" else "Invalid cost value.")
            return

        self._on_submit(int(self._ticket["id"]), action, cost_val)
        self.destroy()


class BeneficiaryFormDialog(_BaseModal):
    """Modal dialog to Create or Edit a Beneficiary record."""

    def __init__(
        self,
        parent: Any,
        theme: Dict[str, str],
        lang: str,
        beneficiary: Optional[Dict[str, Any]] = None,
        on_submit: Optional[Callable[[Dict[str, str]], None]] = None,
    ) -> None:
        is_edit = beneficiary is not None
        title = (
            ("تعديل بيانات المستفيد" if is_edit else "إضافة مستفيد جديد")
            if lang == "ar"
            else ("Edit Beneficiary" if is_edit else "Add New Beneficiary")
        )
        super().__init__(parent, theme, title, width=540, height=520)
        self._lang = lang
        self._on_submit = on_submit

        box = ctk.CTkFrame(
            self,
            fg_color=theme["bg_surface"],
            corner_radius=16,
            border_width=1,
            border_color=theme["border_subtle"],
        )
        box.pack(fill="both", expand=True, padx=18, pady=18)

        top_strip = get_gradient_strip(480, 3, theme["accent_primary"], theme["accent_secondary"], radius=2)
        if top_strip is not None:
            ctk.CTkLabel(box, text="", image=top_strip, height=3).pack(fill="x", padx=18, pady=(0, 2))

        anchor = "e" if lang == "ar" else "w"
        justify = "right" if lang == "ar" else "left"

        ctk.CTkLabel(
            box,
            text=title,
            font=font_spec(lang, 18, "bold"),
            text_color=theme["text_primary"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(14, 10))

        make_hairline_divider(box, theme, padx=20, pady=(0, 6))

        def add_field(label_text: str, default_val: str = "") -> ctk.CTkEntry:
            ctk.CTkLabel(
                box,
                text=label_text,
                font=font_spec(lang, 13, "bold"),
                text_color=theme["text_secondary"],
                anchor=anchor,
            ).pack(fill="x", padx=20, pady=(9, 3))
            ent = ctk.CTkEntry(
                box,
                height=42,
                fg_color=theme["bg_input"],
                border_width=1,
                border_color=theme["border_subtle"],
                text_color=theme["text_primary"],
                justify=justify,
                font=font_spec(lang, 13),
            )
            if default_val:
                ent.insert(0, default_val)
            ent.pack(fill="x", padx=20)
            attach_focus_glow(ent, theme)
            return ent

        name_lbl = "اسم المستفيد *" if lang == "ar" else "Beneficiary Name *"
        self._name_entry = add_field(name_lbl, str(beneficiary["name"]) if beneficiary else "")
        self._dept_entry = add_field(tr(lang, "col_department"), str(beneficiary.get("department", "")) if beneficiary else "")
        self._phone_entry = add_field(tr(lang, "col_phone"), str(beneficiary.get("phone", "")) if beneficiary else "")
        self._notes_entry = add_field(tr(lang, "col_notes"), str(beneficiary.get("notes", "")) if beneficiary else "")

        self._err = ctk.CTkLabel(box, text="", font=font_spec(lang, 12, "bold"), text_color=theme["accent_danger"])
        self._err.pack(fill="x", padx=20, pady=(4, 2))

        row = ctk.CTkFrame(box, fg_color="transparent")
        row.pack(fill="x", padx=20, pady=(10, 16))
        ctk.CTkButton(
            row,
            text=tr(lang, "btn_save"),
            height=42,
            fg_color=theme["accent_primary"],
            hover_color=theme["accent_primary_bright"],
            text_color=theme["text_on_accent"],
            font=font_spec(lang, 13, "bold"),
            command=self._submit,
        ).pack(side="right" if lang == "ar" else "left", expand=True, fill="x", padx=5)
        ctk.CTkButton(
            row,
            text=tr(lang, "btn_cancel"),
            height=42,
            fg_color=theme["bg_card"],
            border_width=1,
            border_color=theme["border_subtle"],
            text_color=theme["text_primary"],
            font=font_spec(lang, 13),
            command=self.destroy,
        ).pack(side="left" if lang == "ar" else "right", expand=True, fill="x", padx=5)

    def _submit(self) -> None:
        name = self._name_entry.get().strip()
        if not name:
            self._err.configure(
                text="يرجى إدخال اسم المستفيد." if self._lang == "ar" else "Beneficiary name is required."
            )
            return
        payload = {
            "name": name,
            "department": self._dept_entry.get().strip(),
            "phone": self._phone_entry.get().strip(),
            "notes": self._notes_entry.get().strip(),
        }
        try:
            if self._on_submit:
                self._on_submit(payload)
            self.destroy()
        except Exception as exc:
            self._err.configure(text=str(exc))


class AssetHistoryDialog(_BaseModal):
    """Per-device complete history modal showing previous beneficiaries, device_type, and maintenance periods."""

    def __init__(
        self,
        parent: Any,
        theme: Dict[str, str],
        lang: str,
        history: Dict[str, Any],
    ) -> None:
        asset = history["asset"]
        title = (
            f"سجل الجهاز — {asset['serial_number']}"
            if lang == "ar"
            else f"Device History — {asset['serial_number']}"
        )
        super().__init__(parent, theme, title, width=840, height=700)

        box = ctk.CTkFrame(
            self,
            fg_color=theme["bg_surface"],
            corner_radius=16,
            border_width=1,
            border_color=theme["border_subtle"],
        )
        box.pack(fill="both", expand=True, padx=18, pady=18)

        anchor = "e" if lang == "ar" else "w"

        summary_card = ctk.CTkFrame(
            box,
            fg_color=theme["bg_card"],
            corner_radius=12,
            border_width=1,
            border_color=theme["border_subtle"],
        )
        summary_card.pack(fill="x", padx=18, pady=(18, 12))

        hist_strip = get_gradient_strip(760, 3, theme["accent_primary"], theme["accent_secondary"], radius=2)
        if hist_strip is not None:
            ctk.CTkLabel(summary_card, text="", image=hist_strip, height=3).pack(fill="x", padx=14, pady=(0, 2))

        ctk.CTkLabel(
            summary_card,
            text=f"{asset['designation']}  ({asset['serial_number']})",
            font=font_spec(lang, 17, "bold", text=asset["designation"]),
            text_color=theme["accent_primary"],
            anchor=anchor,
        ).pack(fill="x", padx=16, pady=(10, 3))

        dtype = asset.get("device_type") or DEFAULT_DEVICE_TYPE
        meta_txt = (
            f"الصنف: {dtype}  ·  الحالة: {format_status_display(asset['status'], lang)}  ·  المستفيد الحالي: {asset.get('beneficiary') or '—'}  ·  سند C12: {asset.get('c12_voucher_no') or '—'}"
            if lang == "ar"
            else f"Type: {dtype}  ·  Status: {format_status_display(asset['status'], lang)}  ·  Beneficiary: {asset.get('beneficiary') or '—'}  ·  C12: {asset.get('c12_voucher_no') or '—'}"
        )
        ctk.CTkLabel(
            summary_card,
            text=meta_txt,
            font=font_spec(lang, 12, text=meta_txt),
            text_color=theme["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=16, pady=(0, 12))

        scroll = ctk.CTkScrollableFrame(box, fg_color="transparent")
        scroll.pack(fill="both", expand=True, padx=16, pady=(0, 10))

        ben_title = (
            "سجل المستفيدين السابقين والحالي"
            if lang == "ar"
            else "Beneficiaries History (Previous & Current)"
        )
        ctk.CTkLabel(
            scroll,
            text=ben_title,
            font=font_spec(lang, 15, "bold"),
            text_color=theme["accent_primary"],
            anchor=anchor,
        ).pack(fill="x", padx=6, pady=(6, 8))

        ben_hist: List[Dict[str, Any]] = history.get("beneficiary_history", [])
        if not ben_hist:
            ctk.CTkLabel(
                scroll,
                text="لا يوجد سجل مستفيدين مسجل لهذا الجهاز بعد." if lang == "ar" else "No beneficiary history recorded yet.",
                font=font_spec(lang, 12),
                text_color=theme["text_muted"],
                anchor=anchor,
            ).pack(fill="x", padx=8, pady=(0, 10))
        else:
            for item in ben_hist:
                end_str = item["unassigned_at"] or ("المستفيد الحالي" if lang == "ar" else "Current")
                card = ctk.CTkFrame(
                    scroll,
                    fg_color=theme["bg_card"],
                    corner_radius=10,
                    border_width=1,
                    border_color=theme["border_subtle"],
                )
                card.pack(fill="x", padx=6, pady=4)
                ctk.CTkLabel(
                    card,
                    text=item["beneficiary_name"],
                    font=font_spec(lang, 13, "bold", text=item["beneficiary_name"]),
                    text_color=theme["text_primary"],
                    anchor=anchor,
                ).pack(side="right" if lang == "ar" else "left", padx=14, pady=10)
                period_lbl = (
                    f"من {item['assigned_at']}  ←  {end_str}"
                    if lang == "ar"
                    else f"{item['assigned_at']}  →  {end_str}"
                )
                ctk.CTkLabel(
                    card,
                    text=period_lbl,
                    font=font_spec(lang, 12, text=period_lbl),
                    text_color=theme["accent_success"] if not item["unassigned_at"] else theme["text_secondary"],
                ).pack(side="left" if lang == "ar" else "right", padx=14, pady=10)

        maint_title = (
            "فترات الصيانة المسجلة لهذا الجهاز"
            if lang == "ar"
            else "Maintenance Periods for This Device"
        )
        ctk.CTkLabel(
            scroll,
            text=maint_title,
            font=font_spec(lang, 15, "bold"),
            text_color=theme["accent_amber"],
            anchor=anchor,
        ).pack(fill="x", padx=6, pady=(16, 8))

        maint_list: List[Dict[str, Any]] = history.get("maintenance_logs", [])
        if not maint_list:
            ctk.CTkLabel(
                scroll,
                text="لا توجد فترات صيانة مسجلة لهذا الجهاز." if lang == "ar" else "No maintenance periods logged for this device.",
                font=font_spec(lang, 12),
                text_color=theme["text_muted"],
                anchor=anchor,
            ).pack(fill="x", padx=8, pady=(0, 10))
        else:
            for m in maint_list:
                end_dt = m.get("resolved_date") or ("قيد الصيانة حالياً" if lang == "ar" else "Ongoing")
                card = ctk.CTkFrame(
                    scroll,
                    fg_color=theme["bg_card"],
                    corner_radius=10,
                    border_width=1,
                    border_color=theme["border_subtle"],
                )
                card.pack(fill="x", padx=6, pady=5)

                top = ctk.CTkFrame(card, fg_color="transparent")
                top.pack(fill="x", padx=14, pady=(10, 3))
                ctk.CTkLabel(
                    top,
                    text=f"{m['description']}",
                    font=font_spec(lang, 13, "bold", text=m["description"]),
                    text_color=theme["text_primary"],
                    anchor=anchor,
                ).pack(side="right" if lang == "ar" else "left")
                ctk.CTkLabel(
                    top,
                    text=f"{format_status_display(m['status'], lang)}  ·  {float(m['cost']):.2f}",
                    font=font_spec(lang, 12, "bold"),
                    text_color=theme["accent_amber"] if m["status"] == "مفتوح" else theme["accent_success"],
                ).pack(side="left" if lang == "ar" else "right")

                period_txt = (
                    f"الفترة: {m['issue_date']}  ←  {end_dt}  |  الإجراء: {m['action_taken'] or '—'}"
                    if lang == "ar"
                    else f"Period: {m['issue_date']}  →  {end_dt}  |  Action: {m['action_taken'] or '—'}"
                )
                ctk.CTkLabel(
                    card,
                    text=period_txt,
                    font=font_spec(lang, 12, text=period_txt),
                    text_color=theme["text_secondary"],
                    anchor=anchor,
                ).pack(fill="x", padx=14, pady=(0, 10))

        ctk.CTkButton(
            box,
            text="إغلاق" if lang == "ar" else "Close",
            height=42,
            fg_color=theme["bg_card"],
            border_width=1,
            border_color=theme["border_subtle"],
            text_color=theme["text_primary"],
            font=font_spec(lang, 13, "bold"),
            command=self.destroy,
        ).pack(padx=18, pady=(0, 16), fill="x")


AVATAR_PRESETS: Dict[str, tuple[str, str]] = {
    "preset:sapphire": ("#3B82F6", "#1D4ED8"),
    "preset:emerald": ("#10B981", "#0F766E"),
    "preset:amber": ("#F59E0B", "#B45309"),
    "preset:rose": ("#FB7185", "#BE123C"),
    "preset:violet": ("#A78BFA", "#6D28D9"),
    "preset:cyan": ("#22D3EE", "#0E7490"),
}


def compute_initials(first_name: str, last_name: str, username: str = "") -> str:
    fn = (first_name or "").strip()
    ln = (last_name or "").strip()
    if fn and ln:
        return f"{fn[0]}{ln[0]}".upper()
    if fn:
        return fn[:2].upper()
    if username:
        return username[:2].upper()
    return "SN"


def encode_avatar_file_to_data_url(file_path: str, size: int = 384) -> str:
    """Read an image file, crop to centered square, resize cleanly at 4K detail, and return base64 PNG."""
    try:
        from PIL import Image, ImageOps  # type: ignore

        with Image.open(file_path) as img:
            img = ImageOps.exif_transpose(img).convert("RGBA")
            w, h = img.size
            side = min(w, h)
            left = (w - side) // 2
            top = (h - side) // 2
            cropped = img.crop((left, top, left + side, top + side)).resize(
                (size, size), Image.Resampling.LANCZOS
            )
            buf = io.BytesIO()
            cropped.save(buf, format="PNG", optimize=True)
            b64 = base64.b64encode(buf.getvalue()).decode("ascii")
            return f"data:image/png;base64,{b64}"
    except ImportError:
        with open(file_path, "rb") as f:
            raw = f.read()
        b64 = base64.b64encode(raw).decode("ascii")
        ext = "png" if file_path.lower().endswith(".png") else "jpeg"
        return f"data:image/{ext};base64,{b64}"


def _decode_avatar_ctk_image(avatar_data: str, size: int) -> Optional[ctk.CTkImage]:
    if not avatar_data or not avatar_data.startswith("data:image/"):
        return None
    try:
        _, encoded = avatar_data.split(",", 1)
        raw = base64.b64decode(encoded)
        from PIL import Image, ImageDraw  # type: ignore

        logical = max(16, int(size))
        hi_s = logical * 4
        img = Image.open(io.BytesIO(raw)).convert("RGBA").resize((hi_s, hi_s), Image.Resampling.LANCZOS)
        mask = Image.new("L", (hi_s, hi_s), 0)
        draw = ImageDraw.Draw(mask)
        draw.ellipse((0, 0, hi_s - 1, hi_s - 1), fill=255)
        img.putalpha(mask)
        return ctk.CTkImage(light_image=img, dark_image=img, size=(logical, logical))
    except Exception:
        return None


class AvatarBadge(ctk.CTkFrame):
    """4x Retina HiDPI circular profile avatar displaying an uploaded circular photo or smooth vector monogram."""

    def __init__(
        self,
        master: Any,
        first_name: str,
        last_name: str,
        username: str = "",
        avatar_data: str = "preset:sapphire",
        size: int = 64,
        bg_color: str = "#FFFFFF",
        border_color: str = "#2563EB",
    ) -> None:
        super().__init__(master, width=size, height=size, fg_color="transparent")
        self.pack_propagate(False)
        self._size = max(20, int(size))
        self._bg_color = bg_color
        self._border_color = border_color
        self._ctk_img: Optional[ctk.CTkImage] = None
        self.update_avatar(first_name, last_name, username, avatar_data, bg_color, border_color)

    def update_avatar(
        self,
        first_name: str,
        last_name: str,
        username: str = "",
        avatar_data: str = "preset:sapphire",
        bg_color: Optional[str] = None,
        border_color: Optional[str] = None,
    ) -> None:
        for child in self.winfo_children():
            child.destroy()

        if bg_color:
            self._bg_color = bg_color
        if border_color:
            self._border_color = border_color

        s = self._size
        ctk_img = _decode_avatar_ctk_image(avatar_data, s)
        if ctk_img is not None:
            self._ctk_img = ctk_img
            ctk.CTkLabel(self, text="", image=ctk_img, width=s, height=s).pack(fill="both", expand=True)
            return

        top_hex, bot_hex = AVATAR_PRESETS.get(avatar_data, AVATAR_PRESETS["preset:sapphire"])
        initials = compute_initials(first_name, last_name, username)
        font_sz = max(10, int(round(s * 0.35)))

        try:
            from PIL import Image, ImageDraw, ImageOps  # type: ignore

            def _rgb(hx: str) -> Tuple[int, int, int]:
                c = hx.strip().lstrip("#")
                return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16)) if len(c) == 6 else (37, 99, 235)

            ss = 8
            hi_scale = 4
            ds = s * ss
            hi_s = s * hi_scale
            pad = max(4, int(round(ds * 0.03)))
            ring_w = max(5, int(round(ds * 0.055)))

            # True diagonal gradient avatar disc + glass sheen + crisp metallic rim
            grad_l = Image.linear_gradient("L").resize((ds, ds), Image.Resampling.BILINEAR).rotate(-28, expand=False)
            disc = ImageOps.colorize(grad_l, black=_rgb(top_hex), white=_rgb(bot_hex)).convert("RGBA")

            mask = Image.new("L", (ds, ds), 0)
            inset = pad + max(6, int(round(ds * 0.055)))
            ImageDraw.Draw(mask).ellipse((inset, inset, ds - inset, ds - inset), fill=255)
            disc.putalpha(mask)

            overlay = Image.new("RGBA", (ds, ds), (0, 0, 0, 0))
            od = ImageDraw.Draw(overlay)
            # Outer metallic halo ring
            od.ellipse((pad, pad, ds - pad, ds - pad), outline=self._border_color, width=ring_w)
            # Soft upper glass crescent reflection inside disc
            od.pieslice((inset, inset - ds * 0.14, ds - inset, ds * 0.56), start=0, end=180, fill=(255, 255, 255, 42))
            od.ellipse((inset, inset, ds - inset, ds - inset), outline=(255, 255, 255, 95), width=max(2, int(round(ds * 0.025))))

            combined = Image.alpha_composite(disc, overlay)
            hi_img = combined.resize((hi_s, hi_s), Image.Resampling.LANCZOS)
            self._ctk_img = ctk.CTkImage(light_image=hi_img, dark_image=hi_img, size=(s, s))
            ctk.CTkLabel(
                self,
                text=initials,
                image=self._ctk_img,
                compound="center",
                width=s,
                height=s,
                text_color="#FFFFFF",
                font=font_spec("en", font_sz, "bold", text=initials),
            ).pack(fill="both", expand=True)
            return
        except Exception:
            pass

        self._ctk_img = None
        canvas = ctk.CTkCanvas(
            self,
            width=s,
            height=s,
            bg=self._bg_color,
            highlightthickness=0,
            bd=0,
        )
        canvas.pack(fill="both", expand=True)
        pad = 2
        canvas.create_oval(
            pad, pad, s - pad, s - pad, fill=bot_hex, outline=self._border_color, width=2
        )
        canvas.create_oval(
            pad + 3, pad + 3, s - pad - 3, s - pad - 3, fill=top_hex, outline=""
        )
        canvas.create_text(
            s // 2,
            s // 2,
            text=initials,
            fill="#FFFFFF",
            font=font_spec("en", font_sz, "bold", text=initials),
        )


class PasswordUnlockDialog(_BaseModal):
    """Modal prompt verifying account password before entering/switching workspace."""

    def __init__(
        self,
        parent: Any,
        theme: Dict[str, str],
        lang: str,
        account: Dict[str, Any],
        verify_fn: Callable[[str, str], bool],
        on_unlocked: Callable[[], None],
    ) -> None:
        title = tr(lang, "unlock_title")
        super().__init__(parent, theme, title, width=500, height=400)
        self._lang = lang
        self._account = account
        self._verify_fn = verify_fn
        self._on_unlocked = on_unlocked

        box = ctk.CTkFrame(
            self,
            fg_color=theme["bg_surface"],
            corner_radius=16,
            border_width=1,
            border_color=theme["border_subtle"],
        )
        box.pack(fill="both", expand=True, padx=18, pady=18)

        top_strip = get_gradient_strip(440, 3, theme["accent_primary"], theme["accent_secondary"], radius=2)
        if top_strip is not None:
            ctk.CTkLabel(box, text="", image=top_strip, height=3).pack(fill="x", padx=18, pady=(0, 2))

        AvatarBadge(
            box,
            first_name=str(account["first_name"]),
            last_name=str(account["last_name"]),
            username=str(account["username"]),
            avatar_data=str(account.get("avatar_data", "preset:sapphire")),
            size=76,
            bg_color=theme["bg_surface"],
            border_color=theme["accent_primary"],
        ).pack(pady=(16, 10))

        full_name = f"{account['first_name']} {account['last_name']}"
        ctk.CTkLabel(
            box,
            text=full_name,
            font=font_spec(lang, 17, "bold", text=full_name),
            text_color=theme["text_primary"],
        ).pack()
        ctk.CTkLabel(
            box,
            text=f"@{account['username']}  ·  {tr(lang, 'unlock_prompt')}",
            font=font_spec(lang, 12),
            text_color=theme["text_secondary"],
        ).pack(pady=(2, 14))

        self._pw_entry = ctk.CTkEntry(
            box,
            height=44,
            fg_color=theme["bg_input"],
            border_width=1,
            border_color=theme["border_subtle"],
            text_color=theme["text_primary"],
            show="*",
            placeholder_text=tr(lang, "onb_password"),
            font=font_spec("en", 13),
        )
        self._pw_entry.pack(fill="x", padx=26)
        attach_focus_glow(self._pw_entry, theme)
        self._pw_entry.bind("<Return>", lambda _e: self._submit())
        self.after(80, self._pw_entry.focus_set)

        self._err = ctk.CTkLabel(box, text="", font=font_spec(lang, 12, "bold"), text_color=theme["accent_danger"])
        self._err.pack(fill="x", padx=26, pady=(6, 4))

        row = ctk.CTkFrame(box, fg_color="transparent")
        row.pack(fill="x", padx=26, pady=(6, 18))
        ctk.CTkButton(
            row,
            text="دخول" if lang == "ar" else "Unlock",
            height=42,
            fg_color=theme["accent_primary"],
            hover_color=theme["accent_primary_bright"],
            text_color=theme["text_on_accent"],
            font=font_spec(lang, 13, "bold"),
            command=self._submit,
        ).pack(side="right" if lang == "ar" else "left", expand=True, fill="x", padx=5)
        ctk.CTkButton(
            row,
            text=tr(lang, "btn_cancel"),
            height=42,
            fg_color=theme["bg_card"],
            border_width=1,
            border_color=theme["border_subtle"],
            text_color=theme["text_primary"],
            font=font_spec(lang, 13),
            command=self.destroy,
        ).pack(side="left" if lang == "ar" else "right", expand=True, fill="x", padx=5)

    def _submit(self) -> None:
        pw = self._pw_entry.get()
        if not self._verify_fn(str(self._account["username"]), pw):
            self._err.configure(
                text="كلمة السر غير صحيحة." if self._lang == "ar" else "Incorrect password."
            )
            return
        self.destroy()
        self._on_unlocked()


class ChangePasswordDialog(_BaseModal):
    """Modal dialog for changing the active user's salted password safely."""

    def __init__(
        self,
        parent: Any,
        theme: Dict[str, str],
        lang: str,
        account: Dict[str, Any],
        on_submit: Callable[[str, str], None],
    ) -> None:
        title = tr(lang, "btn_change_password")
        super().__init__(parent, theme, title, width=520, height=440)
        self._lang = lang
        self._on_submit = on_submit

        box = ctk.CTkFrame(
            self,
            fg_color=theme["bg_surface"],
            corner_radius=16,
            border_width=1,
            border_color=theme["border_subtle"],
        )
        box.pack(fill="both", expand=True, padx=18, pady=18)

        top_strip = get_gradient_strip(460, 3, theme["accent_primary"], theme["accent_secondary"], radius=2)
        if top_strip is not None:
            ctk.CTkLabel(box, text="", image=top_strip, height=3).pack(fill="x", padx=18, pady=(0, 2))

        anchor = "e" if lang == "ar" else "w"
        ctk.CTkLabel(
            box,
            text=f"{title}  ·  @{account['username']}",
            font=font_spec(lang, 18, "bold"),
            text_color=theme["text_primary"],
            anchor=anchor,
        ).pack(fill="x", padx=22, pady=(14, 10))

        make_hairline_divider(box, theme, padx=22, pady=(0, 6))

        def add_pw_field(lbl_txt: str) -> ctk.CTkEntry:
            ctk.CTkLabel(
                box,
                text=lbl_txt,
                font=font_spec(lang, 13, "bold"),
                text_color=theme["text_secondary"],
                anchor=anchor,
            ).pack(fill="x", padx=22, pady=(8, 3))
            ent = ctk.CTkEntry(
                box,
                height=42,
                fg_color=theme["bg_input"],
                border_width=1,
                border_color=theme["border_subtle"],
                text_color=theme["text_primary"],
                show="*",
                font=font_spec("en", 13),
            )
            ent.pack(fill="x", padx=22)
            attach_focus_glow(ent, theme)
            return ent

        self._cur_pw = add_pw_field("كلمة السر الحالية *" if lang == "ar" else "Current Password *")
        self._new_pw = add_pw_field("كلمة السر الجديدة (4+ أحرف) *" if lang == "ar" else "New Password (min 4 chars) *")
        self._conf_pw = add_pw_field("تأكيد كلمة السر الجديدة *" if lang == "ar" else "Confirm New Password *")

        self._err = ctk.CTkLabel(box, text="", font=font_spec(lang, 12, "bold"), text_color=theme["accent_danger"])
        self._err.pack(fill="x", padx=22, pady=(8, 4))

        row = ctk.CTkFrame(box, fg_color="transparent")
        row.pack(fill="x", padx=22, pady=(8, 18))
        ctk.CTkButton(
            row,
            text=tr(lang, "btn_save"),
            height=42,
            fg_color=theme["accent_primary"],
            hover_color=theme["accent_primary_bright"],
            text_color=theme["text_on_accent"],
            font=font_spec(lang, 13, "bold"),
            command=self._submit,
        ).pack(side="right" if lang == "ar" else "left", expand=True, fill="x", padx=5)
        ctk.CTkButton(
            row,
            text=tr(lang, "btn_cancel"),
            height=42,
            fg_color=theme["bg_card"],
            border_width=1,
            border_color=theme["border_subtle"],
            text_color=theme["text_primary"],
            font=font_spec(lang, 13),
            command=self.destroy,
        ).pack(side="left" if lang == "ar" else "right", expand=True, fill="x", padx=5)

    def _submit(self) -> None:
        cur = self._cur_pw.get()
        new_pw = self._new_pw.get()
        conf = self._conf_pw.get()
        if len(new_pw) < 4:
            self._err.configure(
                text="كلمة السر الجديدة يجب أن تكون 4 أحرف على الأقل."
                if self._lang == "ar"
                else "New password must be at least 4 characters."
            )
            return
        if new_pw != conf:
            self._err.configure(
                text="كلمتا السر غير متطابقتين."
                if self._lang == "ar"
                else "New password confirmation does not match."
            )
            return
        try:
            self._on_submit(cur, new_pw)
            self.destroy()
        except Exception as exc:
            self._err.configure(text=str(exc))


class EditProfileDialog(_BaseModal):
    """Modal dialog to edit current account's name, role, and profile photo/avatar."""

    def __init__(
        self,
        parent: Any,
        theme: Dict[str, str],
        lang: str,
        account: Dict[str, Any],
        on_submit: Callable[[str, str, str, str], None],
    ) -> None:
        title = tr(lang, "btn_edit_profile")
        super().__init__(parent, theme, title, width=560, height=600)
        self._lang = lang
        self._theme = theme
        self._on_submit = on_submit
        self._avatar_data = str(account.get("avatar_data") or "preset:sapphire")

        box = ctk.CTkFrame(
            self,
            fg_color=theme["bg_surface"],
            corner_radius=16,
            border_width=1,
            border_color=theme["border_subtle"],
        )
        box.pack(fill="both", expand=True, padx=18, pady=18)

        top_strip = get_gradient_strip(500, 3, theme["accent_primary"], theme["accent_secondary"], radius=2)
        if top_strip is not None:
            ctk.CTkLabel(box, text="", image=top_strip, height=3).pack(fill="x", padx=18, pady=(0, 2))

        anchor = "e" if lang == "ar" else "w"
        justify = "right" if lang == "ar" else "left"

        ctk.CTkLabel(
            box,
            text=title,
            font=font_spec(lang, 18, "bold"),
            text_color=theme["text_primary"],
            anchor=anchor,
        ).pack(fill="x", padx=22, pady=(14, 10))

        make_hairline_divider(box, theme, padx=22, pady=(0, 10))

        av_row = ctk.CTkFrame(
            box,
            fg_color=theme["bg_card"],
            corner_radius=12,
            border_width=1,
            border_color=theme["border_subtle"],
        )
        av_row.pack(fill="x", padx=22, pady=(0, 14))

        self._preview = AvatarBadge(
            av_row,
            first_name=str(account["first_name"]),
            last_name=str(account["last_name"]),
            username=str(account["username"]),
            avatar_data=self._avatar_data,
            size=76,
            bg_color=theme["bg_card"],
            border_color=theme["accent_primary"],
        )
        self._preview.pack(side="right" if lang == "ar" else "left", padx=16, pady=14)

        controls = ctk.CTkFrame(av_row, fg_color="transparent")
        controls.pack(side="left" if lang == "ar" else "right", fill="both", expand=True, padx=10, pady=12)

        btn_line = ctk.CTkFrame(controls, fg_color="transparent")
        btn_line.pack(fill="x", pady=(0, 10))
        ctk.CTkButton(
            btn_line,
            text=tr(lang, "btn_upload_photo"),
            height=34,
            fg_color=theme["accent_primary"],
            hover_color=theme["accent_primary_bright"],
            text_color=theme["text_on_accent"],
            font=font_spec(lang, 12, "bold"),
            command=self._pick_photo,
        ).pack(side="right" if lang == "ar" else "left", padx=4)

        ctk.CTkButton(
            btn_line,
            text=tr(lang, "btn_clear_photo"),
            height=34,
            fg_color=theme["bg_input"],
            hover_color=theme["bg_card_hover"],
            text_color=theme["text_secondary"],
            font=font_spec(lang, 12),
            command=lambda: self._set_avatar("preset:sapphire"),
        ).pack(side="right" if lang == "ar" else "left", padx=4)

        swatches = ctk.CTkFrame(controls, fg_color="transparent")
        swatches.pack(fill="x")
        for key, (top_hex, _bot) in AVATAR_PRESETS.items():
            ctk.CTkButton(
                swatches,
                text="",
                width=26,
                height=26,
                corner_radius=13,
                fg_color=top_hex,
                hover_color=top_hex,
                cursor="hand2",
                command=lambda k=key: self._set_avatar(k),
            ).pack(side="right" if lang == "ar" else "left", padx=4)

        def add_input(label_key: str, default_val: str) -> ctk.CTkEntry:
            ctk.CTkLabel(
                box,
                text=tr(lang, label_key),
                font=font_spec(lang, 13, "bold"),
                text_color=theme["text_secondary"],
                anchor=anchor,
            ).pack(fill="x", padx=22, pady=(8, 3))
            ent = ctk.CTkEntry(
                box,
                height=42,
                fg_color=theme["bg_input"],
                border_width=1,
                border_color=theme["border_subtle"],
                text_color=theme["text_primary"],
                justify=justify,
                font=font_spec(lang, 13, text=default_val),
            )
            if default_val:
                ent.insert(0, default_val)
            ent.pack(fill="x", padx=22)
            attach_focus_glow(ent, theme)
            return ent

        self._fn_entry = add_input("onb_first_name", str(account["first_name"]))
        self._ln_entry = add_input("onb_last_name", str(account["last_name"]))
        self._role_entry = add_input("onb_role", str(account.get("role", "")))

        self._err = ctk.CTkLabel(box, text="", font=font_spec(lang, 12, "bold"), text_color=theme["accent_danger"])
        self._err.pack(fill="x", padx=22, pady=(6, 2))

        row = ctk.CTkFrame(box, fg_color="transparent")
        row.pack(fill="x", padx=22, pady=(10, 18))
        ctk.CTkButton(
            row,
            text=tr(lang, "btn_save"),
            height=42,
            fg_color=theme["accent_primary"],
            hover_color=theme["accent_primary_bright"],
            text_color=theme["text_on_accent"],
            font=font_spec(lang, 13, "bold"),
            command=self._submit,
        ).pack(side="right" if lang == "ar" else "left", expand=True, fill="x", padx=5)
        ctk.CTkButton(
            row,
            text=tr(lang, "btn_cancel"),
            height=42,
            fg_color=theme["bg_card"],
            border_width=1,
            border_color=theme["border_subtle"],
            text_color=theme["text_primary"],
            font=font_spec(lang, 13),
            command=self.destroy,
        ).pack(side="left" if lang == "ar" else "right", expand=True, fill="x", padx=5)

    def _set_avatar(self, avatar_data: str) -> None:
        self._avatar_data = avatar_data
        self._preview.update_avatar(
            first_name=self._fn_entry.get().strip() or "S",
            last_name=self._ln_entry.get().strip() or "N",
            avatar_data=self._avatar_data,
        )

    def _pick_photo(self) -> None:
        path = filedialog.askopenfilename(
            title=tr(self._lang, "onb_photo"),
            filetypes=[("Image Files", "*.png *.jpg *.jpeg *.webp *.bmp"), ("All Files", "*.*")],
        )
        if not path:
            return
        try:
            data_url = encode_avatar_file_to_data_url(path)
            self._set_avatar(data_url)
        except Exception as exc:
            self._err.configure(text=str(exc))

    def _submit(self) -> None:
        fn = self._fn_entry.get().strip()
        ln = self._ln_entry.get().strip()
        role = self._role_entry.get().strip()
        if not fn or not ln:
            self._err.configure(
                text="يرجى إدخال الاسم واللقب." if self._lang == "ar" else "First and last name are required."
            )
            return
        self._on_submit(fn, ln, role, self._avatar_data)
        self.destroy()


def resolve_status_colors(status: str, theme: Dict[str, str]) -> Tuple[str, str, str]:
    """Return (pill_bg, pill_fg, dot_hex) matching the Reference SaaS UI."""
    if status in (STATUS_IN_STOCK, MAINTENANCE_STATUS_DONE):
        return (theme["badge_stock_bg"], theme["badge_stock_fg"], theme["accent_success"])
    if status == STATUS_ASSIGNED:
        return (theme["badge_assigned_bg"], theme["badge_assigned_fg"], theme["accent_primary"])
    if status in (STATUS_MAINTENANCE, MAINTENANCE_STATUS_OPEN):
        return (theme["badge_maint_bg"], theme["badge_maint_fg"], theme["accent_amber"])
    if status == STATUS_RETIRED:
        return (theme["badge_retired_bg"], theme["badge_retired_fg"], theme["accent_danger"])
    return (theme["bg_input"], theme["text_secondary"], theme["text_muted"])


class StatusPillBadge(ctk.CTkFrame):
    """Crisp Reference SaaS status pill with glowing 7px colored dot and localized text."""

    def __init__(
        self,
        master: Any,
        status: str,
        theme: Dict[str, str],
        lang: str,
        compact: bool = True,
    ) -> None:
        bg, fg, dot_hex = resolve_status_colors(status, theme)
        super().__init__(
            master,
            fg_color=bg,
            corner_radius=14,
            height=28 if compact else 32,
        )
        dot = ctk.CTkFrame(self, width=7, height=7, corner_radius=4, fg_color=dot_hex)
        dot.pack_propagate(False)
        dot.pack(side="right" if lang == "ar" else "left", padx=(7, 10) if lang == "ar" else (10, 6), pady=5)

        lbl_map = STATUS_LABELS.get(status)
        label_txt = lbl_map[lang] if lbl_map else status
        ctk.CTkLabel(
            self,
            text=label_txt,
            font=font_spec(lang, 12, "bold", text=label_txt),
            text_color=fg,
        ).pack(side="right" if lang == "ar" else "left", padx=(10, 0) if lang == "ar" else (0, 11), pady=3)


_DONUT_PALETTE: List[str] = [
    "#2563EB",
    "#10B981",
    "#0284C7",
    "#F59E0B",
    "#8B5CF6",
    "#EC4899",
    "#14B8A6",
    "#64748B",
    "#EF4444",
]


class DeviceDistributionDonut(ctk.CTkFrame):
    """Executive 4x Retina HiDPI Donut Chart displaying IT asset breakdown by device_type."""

    def __init__(
        self,
        master: Any,
        theme: Dict[str, str],
        lang: str,
    ) -> None:
        super().__init__(
            master,
            fg_color=theme["bg_card"],
            corner_radius=14,
            border_width=1,
            border_color=theme["border_subtle"],
        )
        self._theme = theme
        self._lang = lang
        self._chart_img: Optional[ctk.CTkImage] = None
        anchor = "e" if lang == "ar" else "w"

        hdr = ctk.CTkFrame(self, fg_color="transparent")
        hdr.pack(fill="x", padx=20, pady=(16, 8))
        ctk.CTkLabel(
            hdr,
            text="توزيع العتاد حسب الصنف" if lang == "ar" else "Fleet Breakdown by Device Type",
            font=font_spec(lang, 16, "bold"),
            text_color=theme["text_primary"],
            anchor=anchor,
        ).pack(side="right" if lang == "ar" else "left")

        self._total_lbl = ctk.CTkLabel(
            hdr,
            text="0",
            font=font_spec("en", 13, "bold"),
            text_color=theme["accent_primary"],
            fg_color=theme["accent_soft"],
            corner_radius=9,
            width=48,
            height=26,
        )
        self._total_lbl.pack(side="left" if lang == "ar" else "right")

        body = ctk.CTkFrame(self, fg_color="transparent")
        body.pack(fill="both", expand=True, padx=18, pady=(4, 16))

        self._img_holder = ctk.CTkLabel(body, text="", width=184, height=184, compound="center")
        self._img_holder.pack(side="right" if lang == "ar" else "left", padx=(12, 8) if lang == "ar" else (8, 14))

        self._legend = ctk.CTkFrame(body, fg_color="transparent")
        self._legend.pack(side="left" if lang == "ar" else "right", fill="both", expand=True)

    def update_data(self, assets: List[Dict[str, Any]]) -> None:
        counts: Dict[str, int] = {}
        for row in assets:
            dt = str(row.get("device_type") or DEFAULT_DEVICE_TYPE).strip() or DEFAULT_DEVICE_TYPE
            counts[dt] = counts.get(dt, 0) + 1

        total = sum(counts.values())
        self._total_lbl.configure(text=str(total))

        sorted_items = sorted(counts.items(), key=lambda kv: kv[1], reverse=True)
        self._render_donut_image(sorted_items, total)

        for child in self._legend.winfo_children():
            child.destroy()

        t = self._theme
        lang = self._lang
        if not sorted_items:
            ctk.CTkLabel(
                self._legend,
                text="لا توجد أجهزة مسجلة بعد" if lang == "ar" else "No devices registered yet",
                font=font_spec(lang, 12),
                text_color=t["text_muted"],
                anchor="e" if lang == "ar" else "w",
            ).pack(fill="x", pady=18)
            return

        for idx, (dtype, cnt) in enumerate(sorted_items[:6]):
            color = _DONUT_PALETTE[idx % len(_DONUT_PALETTE)]
            row_wrap = ctk.CTkFrame(self._legend, fg_color="transparent")
            row_wrap.pack(fill="x", pady=3)

            row_f = ctk.CTkFrame(row_wrap, fg_color="transparent")
            row_f.pack(fill="x")

            swatch = ctk.CTkFrame(row_f, width=10, height=10, corner_radius=5, fg_color=color)
            swatch.pack_propagate(False)
            swatch.pack(side="right" if lang == "ar" else "left", padx=7, pady=5)

            ctk.CTkLabel(
                row_f,
                text=dtype,
                font=font_spec(lang, 12, "bold", text=dtype),
                text_color=t["text_primary"],
            ).pack(side="right" if lang == "ar" else "left")

            ratio = cnt / max(1, total)
            pct = int(round(ratio * 100))
            ctk.CTkLabel(
                row_f,
                text=f"{cnt} ({pct}%)",
                font=font_spec("en", 12, "bold"),
                text_color=t["text_secondary"],
            ).pack(side="left" if lang == "ar" else "right")

            # Subtle proportional visual progress bar per category
            bar_bg = ctk.CTkFrame(row_wrap, height=4, corner_radius=2, fg_color=t["bg_input"])
            bar_bg.pack(fill="x", padx=7, pady=(1, 2))
            bar_bg.pack_propagate(False)
            bar_fill = ctk.CTkFrame(bar_bg, height=4, corner_radius=2, fg_color=color)
            fill_rel = max(0.06, min(1.0, ratio))
            bar_fill.place(relx=(1.0 - fill_rel) if lang == "ar" else 0.0, rely=0.0, relwidth=fill_rel, relheight=1.0)

    def _render_donut_image(self, items: List[Tuple[str, int]], total: int) -> None:
        t = self._theme
        size = 184
        try:
            from PIL import Image, ImageDraw  # type: ignore

            supersample = 8
            hi_scale = 4
            s = size * supersample
            hi_s = size * hi_scale
            img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
            d = ImageDraw.Draw(img)
            pad = int(round(s * 0.055))
            ring_w = int(round(s * 0.145))

            # Subtle outer halo ring for graphic depth
            halo_pad = int(round(s * 0.025))
            d.ellipse((halo_pad, halo_pad, s - halo_pad, s - halo_pad), outline=t["border_subtle"], width=max(2, int(s * 0.006)))

            if total <= 0 or not items:
                d.ellipse((pad, pad, s - pad, s - pad), outline=t["border_subtle"], width=ring_w)
            else:
                start = -90.0
                for idx, (_dtype, cnt) in enumerate(items):
                    sweep = (cnt / total) * 360.0
                    if sweep <= 0:
                        continue
                    col = _DONUT_PALETTE[idx % len(_DONUT_PALETTE)]
                    gap = 2.6 if len(items) > 1 else 0.0
                    d.arc(
                        (pad, pad, s - pad, s - pad),
                        start=start,
                        end=start + max(1.0, sweep - gap),
                        fill=col,
                        width=ring_w,
                    )
                    start += sweep

            inner_pad = pad + ring_w + int(round(s * 0.025))
            d.ellipse((inner_pad, inner_pad, s - inner_pad, s - inner_pad), fill=t["bg_card"], outline=t["border_subtle"], width=max(2, int(s * 0.008)))

            hi_img = img.resize((hi_s, hi_s), Image.Resampling.LANCZOS)
            self._chart_img = ctk.CTkImage(light_image=hi_img, dark_image=hi_img, size=(size, size))
            self._img_holder.configure(
                image=self._chart_img,
                text=f"{total}" if total else "0",
                font=font_spec("en", 24, "bold"),
                text_color=t["text_primary"],
            )
        except Exception:
            self._img_holder.configure(image=None, text=f"{total}", font=font_spec("en", 24, "bold"), text_color=t["text_primary"])


class FleetHealthCard(ctk.CTkFrame):
    """Executive Fleet Health & Maintenance Spend Card with segmented status bar."""

    def __init__(self, master: Any, theme: Dict[str, str], lang: str) -> None:
        super().__init__(
            master,
            fg_color=theme["bg_card"],
            corner_radius=14,
            border_width=1,
            border_color=theme["border_subtle"],
        )
        self._theme = theme
        self._lang = lang
        self._bar_img: Optional[ctk.CTkImage] = None
        anchor = "e" if lang == "ar" else "w"

        hdr = ctk.CTkFrame(self, fg_color="transparent")
        hdr.pack(fill="x", padx=20, pady=(16, 8))

        medallion = get_icon_medallion(
            "shield",
            accent=theme["accent_success"],
            bg_surface=theme["bg_card"],
            size=30,
            dark_mode=(theme["mode"] == "dark"),
        )
        if medallion is not None:
            ctk.CTkLabel(hdr, text="", image=medallion, width=30).pack(
                side="right" if lang == "ar" else "left",
                padx=(0, 8) if lang == "en" else (8, 0),
            )

        ctk.CTkLabel(
            hdr,
            text="مؤشر جاهزية الحظيرة والصيانة" if lang == "ar" else "Fleet Readiness & Maintenance Pulse",
            font=font_spec(lang, 16, "bold"),
            text_color=theme["text_primary"],
            anchor=anchor,
        ).pack(side="right" if lang == "ar" else "left")

        self._readiness_lbl = ctk.CTkLabel(
            hdr,
            text="100%",
            font=font_spec("en", 16, "bold"),
            text_color=theme["accent_success"],
        )
        self._readiness_lbl.pack(side="left" if lang == "ar" else "right")

        self._bar_wrap = ctk.CTkFrame(
            self,
            height=18,
            corner_radius=9,
            fg_color=theme["bg_input"],
        )
        self._bar_wrap.pack(fill="x", padx=20, pady=(6, 14))
        self._bar_wrap.pack_propagate(False)

        self._stats_grid = ctk.CTkFrame(self, fg_color="transparent")
        self._stats_grid.pack(fill="both", expand=True, padx=16, pady=(0, 16))
        self._stats_grid.grid_columnconfigure(0, weight=1)
        self._stats_grid.grid_columnconfigure(1, weight=1)

        self._tiles: Dict[str, ctk.CTkLabel] = {}
        tile_defs = [
            ("util", "نسبة الاستغلال" if lang == "ar" else "Utilization Rate", theme["accent_primary"]),
            ("open_t", "تذاكر صيانة مفتوحة" if lang == "ar" else "Open Tickets", theme["accent_amber"]),
            ("done_t", "عمليات صيانة منجزة" if lang == "ar" else "Resolved Repairs", theme["accent_success"]),
            ("cost", "إجمالي تكلفة الصيانة" if lang == "ar" else "Total Maint. Cost", theme["accent_secondary"]),
        ]
        for idx, (k, title_txt, col_hex) in enumerate(tile_defs):
            tile = ctk.CTkFrame(
                self._stats_grid,
                fg_color=theme["bg_input"],
                corner_radius=12,
                border_width=1,
                border_color=theme["border_subtle"],
            )
            tile.grid(row=idx // 2, column=idx % 2, sticky="nsew", padx=5, pady=5)

            top_t = ctk.CTkFrame(tile, fg_color="transparent")
            top_t.pack(fill="x", padx=12, pady=(9, 2))
            accent_dot = ctk.CTkFrame(top_t, width=8, height=8, corner_radius=4, fg_color=col_hex)
            accent_dot.pack_propagate(False)
            accent_dot.pack(side="right" if lang == "ar" else "left", padx=(0, 6) if lang == "en" else (6, 0), pady=4)
            ctk.CTkLabel(
                top_t,
                text=title_txt,
                font=font_spec(lang, 12),
                text_color=theme["text_secondary"],
                anchor=anchor,
            ).pack(side="right" if lang == "ar" else "left", fill="x", expand=True)

            val = ctk.CTkLabel(
                tile,
                text="0",
                font=font_spec("en", 17, "bold"),
                text_color=col_hex,
                anchor=anchor,
            )
            val.pack(fill="x", padx=12, pady=(0, 9))
            self._tiles[k] = val

    def update_data(self, kpis: Dict[str, int], maint_logs: List[Dict[str, Any]]) -> None:
        total = max(0, int(kpis.get("total", 0)))
        assigned = int(kpis.get("assigned", 0))
        in_stock = int(kpis.get("in_stock", 0))
        maint = int(kpis.get("maintenance", 0))
        healthy = assigned + in_stock
        readiness = 100 if total == 0 else int(round((healthy / total) * 100))
        util = 0 if total == 0 else int(round((assigned / total) * 100))

        open_cnt = sum(1 for m in maint_logs if m.get("status") == MAINTENANCE_STATUS_OPEN)
        done_cnt = sum(1 for m in maint_logs if m.get("status") == MAINTENANCE_STATUS_DONE)
        total_cost = sum(float(m.get("cost", 0.0) or 0.0) for m in maint_logs)

        self._readiness_lbl.configure(text=f"{readiness}%")
        self._tiles["util"].configure(text=f"{util}%")
        self._tiles["open_t"].configure(text=str(open_cnt))
        self._tiles["done_t"].configure(text=str(done_cnt))
        self._tiles["cost"].configure(text=f"{total_cost:,.0f}")

        for c in self._bar_wrap.winfo_children():
            c.destroy()
        t = self._theme
        if total == 0:
            self._bar_img = None
            return
        raw_segments = [
            (assigned, t["accent_primary"]),
            (in_stock, t["accent_success"]),
            (maint, t["accent_amber"]),
            (max(0, total - assigned - in_stock - maint), t["accent_danger"]),
        ]
        norm_segments: List[Tuple[float, str]] = []
        used = 0.0
        for cnt, seg_col in raw_segments:
            if cnt <= 0:
                continue
            ratio = max(0.02, cnt / total)
            if used + ratio > 1.0:
                ratio = max(0.0, 1.0 - used)
            if ratio > 0:
                norm_segments.append((ratio, seg_col))
                used += ratio
        if self._lang == "ar":
            norm_segments.reverse()

        bar_img = get_segmented_health_bar(480, 18, tuple(norm_segments), t["bg_input"])
        if bar_img is not None:
            self._bar_img = bar_img
            ctk.CTkLabel(self._bar_wrap, text="", image=bar_img).pack(fill="both", expand=True)
            return

        offset = 0.0
        for ratio, seg_col in norm_segments:
            seg = ctk.CTkFrame(self._bar_wrap, fg_color=seg_col, corner_radius=0, height=18)
            seg.place(relx=offset, rely=0.0, relwidth=ratio, relheight=1.0)
            offset += ratio


class PaginationBar(ctk.CTkFrame):
    """Reference SaaS pagination bar (Previous   1 2 3 ... N   Next + range counter)."""

    def __init__(
        self,
        master: Any,
        theme: Dict[str, str],
        lang: str,
        on_page_change: Callable[[int], None],
    ) -> None:
        super().__init__(master, fg_color="transparent", height=52)
        self._theme = theme
        self._lang = lang
        self._on_page_change = on_page_change
        self.pack_propagate(False)

    def update_state(self, page: int, total_items: int, page_size: int) -> None:
        for child in self.winfo_children():
            child.destroy()

        t = self._theme
        lang = self._lang
        total_pages = max(1, (total_items + page_size - 1) // page_size)
        page = max(1, min(page, total_pages))

        start_i = 0 if total_items == 0 else ((page - 1) * page_size) + 1
        end_i = min(total_items, page * page_size)
        summary_txt = (
            f"عرض {start_i}–{end_i}  ·  من {total_items}"
            if lang == "ar"
            else f"Showing {start_i}–{end_i}  ·  of {total_items}"
        )
        ctk.CTkLabel(
            self,
            text=summary_txt,
            font=font_spec(lang, 12),
            text_color=t["text_secondary"],
        ).pack(side="right" if lang == "ar" else "left", padx=10)

        nav = ctk.CTkFrame(self, fg_color="transparent")
        nav.pack(side="left" if lang == "ar" else "right", padx=8)

        prev_txt = "السابق" if lang == "ar" else "← Previous"
        next_txt = "التالي" if lang == "ar" else "Next →"

        prev_btn = ctk.CTkButton(
            nav,
            text=prev_txt,
            width=96,
            height=34,
            corner_radius=9,
            fg_color=t["bg_input"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"] if page > 1 else t["text_muted"],
            state="normal" if page > 1 else "disabled",
            cursor="hand2" if page > 1 else "arrow",
            font=font_spec(lang, 12, "bold"),
            command=lambda p=page - 1: self._on_page_change(p),
        )
        prev_btn.pack(side="left", padx=(0, 6))

        if total_pages <= 6:
            page_tokens: List[Optional[int]] = list(range(1, total_pages + 1))
        else:
            tokens_set = {1, 2, page - 1, page, page + 1, total_pages}
            valid = sorted(p for p in tokens_set if 1 <= p <= total_pages)
            page_tokens = []
            prev_p = 0
            for p_num in valid:
                if prev_p and p_num - prev_p > 1:
                    page_tokens.append(None)
                page_tokens.append(p_num)
                prev_p = p_num

        for tok in page_tokens:
            if tok is None:
                ctk.CTkLabel(
                    nav,
                    text="...",
                    font=font_spec("en", 12, "bold"),
                    text_color=t["text_muted"],
                    width=26,
                ).pack(side="left", padx=2)
                continue
            active = tok == page
            ctk.CTkButton(
                nav,
                text=str(tok),
                width=34,
                height=34,
                corner_radius=9,
                fg_color=t["accent_primary"] if active else "transparent",
                hover_color=t["accent_primary_bright"] if active else t["bg_card_hover"],
                border_width=1 if active else 0,
                border_color=t["accent_primary_bright"] if active else t["border_subtle"],
                text_color=t["text_on_accent"] if active else t["text_secondary"],
                cursor="hand2",
                font=font_spec("en", 12, "bold"),
                command=lambda p=tok: self._on_page_change(p),
            ).pack(side="left", padx=2)

        next_btn = ctk.CTkButton(
            nav,
            text=next_txt,
            width=96,
            height=34,
            corner_radius=9,
            fg_color=t["bg_input"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"] if page < total_pages else t["text_muted"],
            state="normal" if page < total_pages else "disabled",
            cursor="hand2" if page < total_pages else "arrow",
            font=font_spec(lang, 12, "bold"),
            command=lambda p=page + 1: self._on_page_change(p),
        )
        next_btn.pack(side="left", padx=(6, 0))


class DeviceQuickInspector(ctk.CTkFrame):
    """Sleek floating right/left Quick Inspector drawer displaying all 9 fields + 1-click actions."""

    def __init__(
        self,
        master: Any,
        theme: Dict[str, str],
        lang: str,
        on_edit: Callable[[int], None],
        on_history: Callable[[int], None],
        on_delete: Callable[[int], None],
        on_close: Callable[[], None],
    ) -> None:
        super().__init__(
            master,
            width=350,
            fg_color=theme["bg_card"],
            corner_radius=14,
            border_width=1,
            border_color=theme["border_subtle"],
        )
        self.pack_propagate(False)
        self._theme = theme
        self._lang = lang
        self._on_edit = on_edit
        self._on_history = on_history
        self._on_delete = on_delete
        self._on_close = on_close
        self._asset_id: Optional[int] = None

    def show_asset(self, asset: Dict[str, Any]) -> None:
        self._asset_id = int(asset["id"])
        for child in self.winfo_children():
            child.destroy()

        t = self._theme
        lang = self._lang
        anchor = "e" if lang == "ar" else "w"
        dtype = str(asset.get("device_type") or DEFAULT_DEVICE_TYPE)

        top_strip = get_gradient_strip(320, 3, t["accent_primary"], t["accent_secondary"], radius=2)
        if top_strip is not None:
            ctk.CTkLabel(self, text="", image=top_strip, height=3).pack(fill="x", padx=18, pady=(0, 2))

        top = ctk.CTkFrame(self, fg_color="transparent")
        top.pack(fill="x", padx=18, pady=(12, 8))

        ctk.CTkLabel(
            top,
            text="معاينة الجهاز" if lang == "ar" else "Device Inspector",
            font=font_spec(lang, 14, "bold"),
            text_color=t["text_secondary"],
        ).pack(side="right" if lang == "ar" else "left")

        ctk.CTkButton(
            top,
            text="✕",
            width=30,
            height=30,
            corner_radius=9,
            fg_color=t["bg_input"],
            hover_color=t["bg_card_hover"],
            text_color=t["text_secondary"],
            cursor="hand2",
            font=font_spec("en", 12, "bold"),
            command=self._on_close,
        ).pack(side="left" if lang == "ar" else "right")

        hero = ctk.CTkFrame(
            self,
            fg_color=t.get("bg_elevated", t["bg_input"]),
            corner_radius=12,
            border_width=1,
            border_color=t["border_subtle"],
        )
        hero.pack(fill="x", padx=16, pady=(2, 10))

        dark_mode = t["mode"] == "dark"
        med = get_icon_medallion(
            device_type_to_icon_name(dtype),
            accent=t["accent_primary"],
            bg_surface=t.get("bg_elevated", t["bg_input"]),
            size=56,
            dark_mode=dark_mode,
        )
        if med is not None:
            ctk.CTkLabel(hero, text="", image=med, width=56, height=56).pack(pady=(14, 8))
        else:
            icon_img = get_vector_icon(device_type_to_icon_name(dtype), t["accent_primary"], 30)
            icon_badge = ctk.CTkFrame(hero, width=56, height=56, corner_radius=14, fg_color=t["accent_soft"])
            icon_badge.pack_propagate(False)
            icon_badge.pack(pady=(14, 8))
            ctk.CTkLabel(icon_badge, text="" if icon_img else "⚙", image=icon_img).place(relx=0.5, rely=0.5, anchor="center")

        ctk.CTkLabel(
            hero,
            text=str(asset["designation"]),
            font=font_spec(lang, 16, "bold", text=str(asset["designation"])),
            text_color=t["text_primary"],
            wraplength=280,
        ).pack(padx=12)
        ctk.CTkLabel(
            hero,
            text=f"#{asset['id']}  ·  {asset['serial_number']}",
            font=font_spec("en", 12, "bold"),
            text_color=t["accent_primary"],
        ).pack(pady=(2, 8))

        StatusPillBadge(hero, str(asset["status"]), t, lang).pack(pady=(0, 14))

        scroll = ctk.CTkScrollableFrame(self, fg_color="transparent")
        scroll.pack(fill="both", expand=True, padx=14, pady=(0, 8))

        fields = [
            (tr(lang, "col_id"), f"#{asset['id']}", "en"),
            (tr(lang, "col_device_type"), dtype, None),
            (tr(lang, "col_beneficiary"), asset.get("beneficiary") or "—", None),
            (tr(lang, "col_supplier"), asset.get("supplier") or "—", None),
            (tr(lang, "col_receipt_date"), asset.get("receipt_date") or "—", "en"),
            (tr(lang, "col_c12"), asset.get("c12_voucher_no") or "—", "en"),
        ]
        for idx_f, (lbl_txt, val_txt, script) in enumerate(fields):
            line = ctk.CTkFrame(scroll, fg_color="transparent")
            line.pack(fill="x", pady=5)
            ctk.CTkLabel(
                line,
                text=lbl_txt,
                font=font_spec(lang, 12),
                text_color=t["text_muted"],
                anchor=anchor,
            ).pack(fill="x")
            ctk.CTkLabel(
                line,
                text=str(val_txt),
                font=font_spec(lang, 13, "bold", text=str(val_txt), force_script=script),
                text_color=t["text_primary"],
                anchor=anchor,
                wraplength=275,
            ).pack(fill="x")
            if idx_f < len(fields) - 1:
                make_hairline_divider(scroll, t, pady=(3, 0))

        make_hairline_divider(self, t, padx=16, pady=(2, 6))

        btns = ctk.CTkFrame(self, fg_color="transparent")
        btns.pack(fill="x", padx=16, pady=(4, 16))

        ctk.CTkButton(
            btns,
            text="سجل الجهاز الكامل" if lang == "ar" else "Full Device History",
            image=get_vector_icon("history", "#FFFFFF", 16),
            compound="right" if lang == "ar" else "left",
            height=40,
            corner_radius=10,
            fg_color=t["accent_primary"],
            hover_color=t["accent_primary_bright"],
            text_color="#FFFFFF",
            cursor="hand2",
            font=font_spec(lang, 13, "bold"),
            command=lambda aid=self._asset_id: self._on_history(aid),
        ).pack(fill="x", pady=(0, 8))

        sub_row = ctk.CTkFrame(btns, fg_color="transparent")
        sub_row.pack(fill="x")
        ctk.CTkButton(
            sub_row,
            text=tr(lang, "btn_edit_asset"),
            image=get_vector_icon("edit", t["text_primary"], 15),
            compound="right" if lang == "ar" else "left",
            height=36,
            corner_radius=9,
            fg_color=t["bg_input"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            cursor="hand2",
            font=font_spec(lang, 12, "bold"),
            command=lambda aid=self._asset_id: self._on_edit(aid),
        ).pack(side="right" if lang == "ar" else "left", fill="x", expand=True, padx=3)

        ctk.CTkButton(
            sub_row,
            text=tr(lang, "btn_delete_asset"),
            image=get_vector_icon("trash", "#FFFFFF", 15),
            compound="right" if lang == "ar" else "left",
            height=36,
            corner_radius=9,
            fg_color=t["accent_danger"],
            text_color="#FFFFFF",
            cursor="hand2",
            font=font_spec(lang, 12, "bold"),
            command=lambda aid=self._asset_id: self._on_delete(aid),
        ).pack(side="left" if lang == "ar" else "right", fill="x", expand=True, padx=3)

