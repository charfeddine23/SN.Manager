"""Executive Dashboard view featuring vector-badged KPI cards, 3x Donut & Fleet Health charts, instant lookup, and Custom SaaS Recent Assets."""

from __future__ import annotations

from typing import Any, Callable, Dict, List, Optional

import customtkinter as ctk

from ..breathing import BreathingCoordinator
from ..config import DEFAULT_DEVICE_TYPE, font_spec, tr
from ..database import DatabaseManager
from .icons import device_type_to_icon_name, get_brand_crest, get_gradient_strip, get_icon_medallion, get_vector_icon
from .widgets import (
    AssetHistoryDialog,
    AvatarBadge,
    BreathingCard,
    BreathingStatusDot,
    CircularProgressRing,
    DeviceDistributionDonut,
    FleetHealthCard,
    StatusPillBadge,
    set_hand_cursor,
)


class DashboardView(ctk.CTkFrame):
    """Executive Overview with breathing KPI cards, analytics charts, instant lookup, and SaaS Recent Assets rows."""

    def __init__(
        self,
        master: Any,
        db: DatabaseManager,
        breathing: BreathingCoordinator,
        theme: Dict[str, str],
        lang: str,
        on_navigate: Callable[[str], None],
        on_quick_add: Callable[[], None],
    ) -> None:
        super().__init__(master, fg_color="transparent")
        self._db = db
        self._breathing = breathing
        self._theme = theme
        self._lang = lang
        self._on_navigate = on_navigate
        self._on_quick_add = on_quick_add
        self._kpi_value_labels: Dict[str, ctk.CTkLabel] = {}
        self._kpi_rings: Dict[str, CircularProgressRing] = {}
        self._kpi_prev: Dict[str, int] = {"total": 0, "assigned": 0, "in_stock": 0, "maintenance": 0}
        self._kpi_cards: List[ctk.CTkFrame] = []
        self._kpi_layout_mode: str = ""
        self._analytics_mode: str = ""
        self._resize_after_id: Optional[str] = None
        self._recent_rows_container: Optional[ctk.CTkFrame] = None

        self._build_ui()
        self.bind("<Configure>", self._on_configure)
        self.refresh()

    def _build_ui(self) -> None:
        t = self._theme
        lang = self._lang
        anchor = "e" if lang == "ar" else "w"
        justify = "right" if lang == "ar" else "left"

        self._scroll = ctk.CTkScrollableFrame(self, fg_color="transparent")
        self._scroll.pack(fill="both", expand=True)

        # Executive Command Header Banner Card
        header_card = ctk.CTkFrame(
            self._scroll,
            fg_color=t["bg_card"],
            corner_radius=14,
            border_width=1,
            border_color=t["border_subtle"],
        )
        header_card.pack(fill="x", padx=24, pady=(18, 12))

        top_ribbon = get_gradient_strip(900, 4, t["accent_primary"], t["accent_secondary"], radius=2)
        if top_ribbon is not None:
            ctk.CTkLabel(header_card, text="", image=top_ribbon, height=4).pack(fill="x", padx=18, pady=(0, 2))

        header = ctk.CTkFrame(header_card, fg_color="transparent")
        header.pack(fill="x", padx=20, pady=(14, 16))

        crest = get_brand_crest(42, t["accent_primary"], t["accent_secondary"])
        if crest is not None:
            ctk.CTkLabel(header, text="", image=crest, width=42, height=42).pack(
                side="right" if lang == "ar" else "left",
                padx=(0, 14) if lang == "en" else (14, 0),
            )

        title_box = ctk.CTkFrame(header, fg_color="transparent")
        title_box.pack(side="right" if lang == "ar" else "left", fill="x", expand=True)

        ctk.CTkLabel(
            title_box,
            text=tr(lang, "nav_dashboard"),
            font=font_spec(lang, 26, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="x")

        sub_txt = (
            "نظرة تنفيذية حية على حظيرة العتاد، توزيع الأصناف، والصيانة الفورية"
            if lang == "ar"
            else "Live executive pulse across fleet distribution, maintenance health, and instant lookup"
        )
        ctk.CTkLabel(
            title_box,
            text=sub_txt,
            font=font_spec(lang, 13),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", pady=(3, 0))

        ctk.CTkButton(
            header,
            text=tr(lang, "btn_add_asset"),
            image=get_vector_icon("plus", t["text_on_accent"], 17),
            compound="right" if lang == "ar" else "left",
            height=42,
            corner_radius=10,
            fg_color=t["accent_primary"],
            hover_color=t["accent_primary_bright"],
            text_color=t["text_on_accent"],
            font=font_spec(lang, 13, "bold"),
            command=self._on_quick_add,
        ).pack(side="left" if lang == "ar" else "right", padx=4)

        # 4 Breathing KPI Cards with 4x luminous icon medallions & gradient accents
        self._kpi_grid = ctk.CTkFrame(self._scroll, fg_color="transparent")
        self._kpi_grid.pack(fill="x", padx=20, pady=(0, 14))

        kpi_specs = [
            ("total", tr(lang, "kpi_total"), t["accent_primary"], "assets", 0.0),
            ("assigned", tr(lang, "kpi_assigned"), t["accent_secondary"], "beneficiaries", 1.1),
            ("in_stock", tr(lang, "kpi_in_stock"), t["accent_success"], "shield", 2.2),
            ("maintenance", tr(lang, "kpi_maintenance"), t["accent_amber"], "maintenance", 3.3),
        ]
        if lang == "ar":
            kpi_specs = list(reversed(kpi_specs))

        dark_mode = t["mode"] == "dark"
        for col_idx, (key, title, accent, icon_name, offset) in enumerate(kpi_specs):
            card = BreathingCard(
                self._kpi_grid,
                breathing=self._breathing,
                breath_key=f"dash_kpi_{key}",
                theme=t,
                glow_color=accent,
                phase_offset=offset,
                interactive=True,
                height=140,
            )
            card.grid(row=0, column=col_idx, sticky="ew", padx=6, pady=4)
            card.grid_propagate(False)
            self._kpi_cards.append(card)

            kpi_strip = get_gradient_strip(220, 3, accent, t["bg_card"], radius=2)
            if kpi_strip is not None:
                ctk.CTkLabel(card, text="", image=kpi_strip, height=3).pack(fill="x", padx=14, pady=(1, 0))

            top_row = ctk.CTkFrame(card, fg_color="transparent")
            top_row.pack(fill="x", padx=16, pady=(12, 6))

            medallion = get_icon_medallion(icon_name, accent=accent, bg_surface=t["bg_card"], size=38, dark_mode=dark_mode)
            if medallion is not None:
                ctk.CTkLabel(top_row, text="", image=medallion, width=38, height=38).pack(
                    side="right" if lang == "ar" else "left",
                    padx=(0, 10) if lang == "en" else (10, 0),
                )
            else:
                icon_pill = ctk.CTkFrame(top_row, width=36, height=36, corner_radius=9, fg_color=t["bg_input"])
                icon_pill.pack_propagate(False)
                icon_pill.pack(side="right" if lang == "ar" else "left", padx=(0, 9) if lang == "en" else (9, 0))
                ctk.CTkLabel(
                    icon_pill,
                    text="",
                    image=get_vector_icon(icon_name, accent, 18),
                ).place(relx=0.5, rely=0.5, anchor="center")

            dot = BreathingStatusDot(
                top_row,
                breathing=self._breathing,
                breath_key=f"dash_dot_{key}",
                color_dim=t["border_subtle"],
                color_bright=accent,
                size=9,
                phase_offset=offset,
            )
            dot.pack(side="left" if lang == "ar" else "right", padx=2)

            ctk.CTkLabel(
                top_row,
                text=title,
                font=font_spec(lang, 13, "bold"),
                text_color=t["text_secondary"],
                anchor=anchor,
            ).pack(side="right" if lang == "ar" else "left", fill="x", expand=True)

            body_row = ctk.CTkFrame(card, fg_color="transparent")
            body_row.pack(fill="x", padx=16, pady=(2, 12))

            ring = CircularProgressRing(
                body_row,
                bg_color=t["bg_card"],
                track_color=t["border_subtle"],
                arc_color=accent,
                text_color=t["text_secondary"],
                size=54,
            )
            ring.pack(side="left" if lang == "ar" else "right")
            self._kpi_rings[key] = ring

            val_lbl = ctk.CTkLabel(
                body_row,
                text="0",
                font=font_spec("en", 32, "bold"),
                text_color=t["text_primary"],
                anchor=anchor,
            )
            val_lbl.pack(side="right" if lang == "ar" else "left", fill="x", expand=True)
            self._kpi_value_labels[key] = val_lbl

            dest_route = "maintenance" if key == "maintenance" else "assets"

            def _bind_kpi_click(w: Any, route: str = dest_route, card_ref: Any = card) -> None:
                try:
                    w.bind("<Button-1>", lambda _e, r=route: self._on_navigate(r), add="+")
                    w.bind("<Enter>", lambda _e, c=card_ref: c._on_enter(), add="+")
                    w.bind("<Leave>", lambda _e, c=card_ref: c._on_leave(), add="+")
                    for sub in w.winfo_children():
                        _bind_kpi_click(sub, route, card_ref)
                except Exception:
                    pass

            _bind_kpi_click(card)
            set_hand_cursor(card, recursive=True)

        # Executive Analytics Row (3x PIL Donut Chart + Fleet Health & Maintenance Spend)
        self._analytics_grid = ctk.CTkFrame(self._scroll, fg_color="transparent")
        self._analytics_grid.pack(fill="x", padx=20, pady=(0, 12))

        self._donut_card = DeviceDistributionDonut(self._analytics_grid, theme=t, lang=lang)
        self._health_card = FleetHealthCard(self._analytics_grid, theme=t, lang=lang)

        self._apply_responsive_layout()

        # Instant Lookup Card
        search_card = BreathingCard(
            self._scroll,
            breathing=self._breathing,
            breath_key="dash_search_card",
            theme=t,
            glow_color=t["accent_primary"],
            phase_offset=0.6,
        )
        search_card.pack(fill="x", padx=24, pady=(0, 12))

        search_inner = ctk.CTkFrame(search_card, fg_color="transparent")
        search_inner.pack(fill="x", padx=16, pady=13)

        s_icon_lbl = ctk.CTkLabel(
            search_inner,
            text="",
            image=get_vector_icon("search", t["text_secondary"], 20),
            width=28,
        )
        s_icon_lbl.pack(side="right" if lang == "ar" else "left", padx=(0, 8) if lang == "en" else (8, 0))

        self._search_var = ctk.StringVar()
        self._search_var.trace_add("write", lambda *_: self._refresh_results())

        self._search_entry = ctk.CTkEntry(
            search_inner,
            textvariable=self._search_var,
            placeholder_text=tr(lang, "search_dash_placeholder"),
            height=44,
            fg_color=t["bg_input"],
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            justify=justify,
            font=font_spec(lang, 14),
        )
        self._search_entry.pack(
            side="right" if lang == "ar" else "left",
            fill="x",
            expand=True,
            padx=(0, 12) if lang == "en" else (12, 0),
        )
        self._search_entry.bind("<FocusIn>", lambda _e: self._search_entry.configure(border_color=t["accent_primary"], border_width=2))
        self._search_entry.bind("<FocusOut>", lambda _e: self._search_entry.configure(border_color=t["border_subtle"], border_width=1))

        ctk.CTkButton(
            search_inner,
            text=tr(lang, "nav_assets"),
            image=get_vector_icon("assets", t["text_primary"], 17),
            compound="right" if lang == "ar" else "left",
            height=44,
            width=176,
            corner_radius=10,
            fg_color=t["bg_input"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            font=font_spec(lang, 13, "bold"),
            command=lambda: self._on_navigate("assets"),
        ).pack(side="left" if lang == "ar" else "right")

        # Custom SaaS Recent Assets Table Card
        table_card = ctk.CTkFrame(
            self._scroll,
            fg_color=t["bg_card"],
            corner_radius=14,
            border_width=1,
            border_color=t["border_subtle"],
        )
        table_card.pack(fill="both", expand=True, padx=24, pady=(0, 22))

        tbl_strip = get_gradient_strip(900, 3, t["accent_primary"], t["accent_secondary"], radius=2)
        if tbl_strip is not None:
            ctk.CTkLabel(table_card, text="", image=tbl_strip, height=3).pack(fill="x", padx=18, pady=(0, 2))

        tbl_header = ctk.CTkFrame(table_card, fg_color="transparent")
        tbl_header.pack(fill="x", padx=18, pady=(14, 12))

        self._results_title = ctk.CTkLabel(
            tbl_header,
            text="أحدث السجلات" if lang == "ar" else "Recent Assets",
            font=font_spec(lang, 17, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        )
        self._results_title.pack(side="right" if lang == "ar" else "left")

        self._count_badge = ctk.CTkLabel(
            tbl_header,
            text="0",
            font=font_spec("en", 13, "bold"),
            text_color=t["accent_primary"],
            fg_color=t["accent_soft"],
            corner_radius=9,
            width=46,
            height=28,
        )
        self._count_badge.pack(side="left" if lang == "ar" else "right")

        # SaaS Column Header Strip
        col_bar = ctk.CTkFrame(table_card, fg_color=t["bg_input"], corner_radius=9, height=38)
        col_bar.pack(fill="x", padx=14, pady=(0, 4))
        col_bar.pack_propagate(False)

        headers = (
            [
                (tr(lang, "col_status"), 130, "center"),
                (tr(lang, "col_c12"), 115, "center"),
                (tr(lang, "col_beneficiary"), 165, anchor),
                (tr(lang, "col_device_type"), 125, "center"),
                (f"{tr(lang, 'col_designation')} / {tr(lang, 'col_serial')}", 230, anchor),
                (tr(lang, "col_id"), 52, "center"),
            ]
            if lang == "ar"
            else [
                (tr(lang, "col_id"), 52, "center"),
                (f"{tr(lang, 'col_designation')} / {tr(lang, 'col_serial')}", 230, anchor),
                (tr(lang, "col_device_type"), 125, "center"),
                (tr(lang, "col_beneficiary"), 165, anchor),
                (tr(lang, "col_c12"), 115, "center"),
                (tr(lang, "col_status"), 130, "center"),
            ]
        )
        for idx, (h_txt, _w, h_anc) in enumerate(headers):
            weight = 2 if (idx == (4 if lang == "ar" else 1)) else 1
            col_bar.grid_columnconfigure(idx, weight=weight)
            ctk.CTkLabel(
                col_bar,
                text=h_txt,
                font=font_spec(lang, 12, "bold"),
                text_color=t["text_secondary"],
                anchor=h_anc,
            ).grid(row=0, column=idx, sticky="ew", padx=10, pady=7)

        self._recent_rows_container = ctk.CTkFrame(table_card, fg_color="transparent")
        self._recent_rows_container.pack(fill="both", expand=True, padx=14, pady=(0, 14))

    def _on_configure(self, event: Any) -> None:
        if event.widget is not self:
            return
        if self._resize_after_id is not None:
            try:
                self.after_cancel(self._resize_after_id)
            except Exception:
                pass
        self._resize_after_id = self.after(70, self._apply_responsive_layout)

    def _apply_responsive_layout(self) -> None:
        self._resize_after_id = None
        if not self._kpi_cards:
            return
        w = int(self.winfo_width() or 1160)
        kpi_mode = "2x2" if w < 860 else ("4col_md" if w < 1160 else "4col_lg")
        if kpi_mode != self._kpi_layout_mode:
            self._kpi_layout_mode = kpi_mode
            if kpi_mode == "2x2":
                for i in range(4):
                    self._kpi_grid.grid_columnconfigure(i, weight=1 if i < 2 else 0, uniform="kpi" if i < 2 else "")
                for idx, card in enumerate(self._kpi_cards):
                    card.configure(height=118)
                    card.grid_configure(row=idx // 2, column=idx % 2, sticky="ew", padx=5, pady=4)
                for lbl in self._kpi_value_labels.values():
                    lbl.configure(font=font_spec("en", 26, "bold"))
            else:
                for i in range(4):
                    self._kpi_grid.grid_columnconfigure(i, weight=1, uniform="kpi")
                card_h = 124 if kpi_mode == "4col_md" else 136
                font_sz = 28 if kpi_mode == "4col_md" else 32
                for idx, card in enumerate(self._kpi_cards):
                    card.configure(height=card_h)
                    card.grid_configure(row=0, column=idx, sticky="ew", padx=6, pady=4)
                for lbl in self._kpi_value_labels.values():
                    lbl.configure(font=font_spec("en", font_sz, "bold"))

        an_mode = "stack" if w < 900 else "split"
        if an_mode != self._analytics_mode:
            self._analytics_mode = an_mode
            self._donut_card.grid_forget()
            self._health_card.grid_forget()
            if an_mode == "stack":
                self._analytics_grid.grid_columnconfigure(0, weight=1, uniform="")
                self._analytics_grid.grid_columnconfigure(1, weight=0, uniform="")
                self._donut_card.grid(row=0, column=0, sticky="nsew", padx=6, pady=4)
                self._health_card.grid(row=1, column=0, sticky="nsew", padx=6, pady=4)
            else:
                self._analytics_grid.grid_columnconfigure(0, weight=1, uniform="an")
                self._analytics_grid.grid_columnconfigure(1, weight=1, uniform="an")
                if self._lang == "ar":
                    self._health_card.grid(row=0, column=0, sticky="nsew", padx=6, pady=4)
                    self._donut_card.grid(row=0, column=1, sticky="nsew", padx=6, pady=4)
                else:
                    self._donut_card.grid(row=0, column=0, sticky="nsew", padx=6, pady=4)
                    self._health_card.grid(row=0, column=1, sticky="nsew", padx=6, pady=4)

    def refresh(self) -> None:
        kpis = self._db.get_kpis()
        total = max(1, kpis.get("total", 0))
        for idx, (key, lbl) in enumerate(self._kpi_value_labels.items()):
            target_val = kpis.get(key, 0)
            start_val = self._kpi_prev.get(key, 0)
            self._kpi_prev[key] = target_val
            ratio = (1.0 if kpis.get("total", 0) > 0 else 0.0) if key == "total" else (target_val / total)
            if key in self._kpi_rings:
                self._kpi_rings[key].set_progress(ratio)
            if start_val == target_val or not self._breathing.enabled:
                self._breathing.schedule_once(idx * 35, lambda l=lbl, v=target_val: self._safe_set_text(l, str(v)))
            else:
                steps = 10
                for step in range(1, steps + 1):
                    val_step = int(round(start_val + (target_val - start_val) * (step / steps)))
                    self._breathing.schedule_once(
                        idx * 35 + step * 28,
                        lambda l=lbl, v=val_step: self._safe_set_text(l, str(v)),
                    )

        all_assets = self._db.list_assets()
        maint_logs = self._db.list_maintenance_logs()
        self._donut_card.update_data(all_assets)
        self._health_card.update_data(kpis, maint_logs)
        self._refresh_results()

    def _safe_set_text(self, label: ctk.CTkLabel, value: str) -> None:
        try:
            if label.winfo_exists():
                label.configure(text=value)
        except Exception:
            pass

    def _refresh_results(self) -> None:
        if self._recent_rows_container is None:
            return
        for child in self._recent_rows_container.winfo_children():
            child.destroy()

        query = self._search_var.get().strip()
        rows = self._db.list_assets(quick_search=query)
        rows = rows[:12] if not query else rows[:20]
        self._count_badge.configure(text=str(len(rows)))

        t = self._theme
        lang = self._lang
        anchor = "e" if lang == "ar" else "w"

        if not rows:
            ctk.CTkLabel(
                self._recent_rows_container,
                text=tr(lang, "empty_assets"),
                font=font_spec(lang, 13),
                text_color=t["text_muted"],
            ).pack(pady=36)
            return

        for idx, r in enumerate(rows):
            self._build_saas_row(r, is_last=(idx == len(rows) - 1), anchor=anchor)

    def _build_saas_row(self, asset: Dict[str, Any], is_last: bool, anchor: str) -> None:
        t = self._theme
        lang = self._lang
        aid = int(asset["id"])
        dtype = str(asset.get("device_type") or DEFAULT_DEVICE_TYPE)

        row_box = ctk.CTkFrame(
            self._recent_rows_container,
            fg_color="transparent",
            corner_radius=11,
            height=66,
        )
        row_box.pack(fill="x", pady=1)
        row_box.pack_propagate(False)

        def on_enter(_e: Any) -> None:
            row_box.configure(fg_color=t["bg_card_hover"])

        def on_leave(_e: Any) -> None:
            row_box.configure(fg_color="transparent")

        def open_hist(_e: Any = None) -> None:
            self._open_asset_history(aid)

        # Columns order mirrors col_bar
        cols = ["status", "c12", "beneficiary", "dtype", "device", "id"] if lang == "ar" else ["id", "device", "dtype", "beneficiary", "c12", "status"]
        for c_i, key in enumerate(cols):
            weight = 2 if key == "device" else 1
            row_box.grid_columnconfigure(c_i, weight=weight)

            cell = ctk.CTkFrame(row_box, fg_color="transparent")
            cell.grid(row=0, column=c_i, sticky="nsew", padx=8, pady=6)

            if key == "id":
                ctk.CTkLabel(
                    cell,
                    text=f"#{aid}",
                    font=font_spec("en", 12, "bold"),
                    text_color=t["text_muted"],
                ).pack(expand=True)
            elif key == "device":
                dev_med = get_icon_medallion(
                    device_type_to_icon_name(dtype),
                    accent=t["accent_primary"],
                    bg_surface=t["bg_card"],
                    size=36,
                    dark_mode=(t["mode"] == "dark"),
                )
                if dev_med is not None:
                    ctk.CTkLabel(cell, text="", image=dev_med, width=36, height=36).pack(
                        side="right" if lang == "ar" else "left",
                        padx=(0, 9) if lang == "en" else (9, 0),
                        pady=4,
                    )
                else:
                    icon_box = ctk.CTkFrame(cell, width=38, height=38, corner_radius=10, fg_color=t["accent_soft"])
                    icon_box.pack_propagate(False)
                    icon_box.pack(side="right" if lang == "ar" else "left", padx=(0, 8) if lang == "en" else (8, 0), pady=4)
                    ctk.CTkLabel(
                        icon_box,
                        text="",
                        image=get_vector_icon(device_type_to_icon_name(dtype), t["accent_primary"], 20),
                    ).place(relx=0.5, rely=0.5, anchor="center")

                txt_col = ctk.CTkFrame(cell, fg_color="transparent")
                txt_col.pack(side="right" if lang == "ar" else "left", fill="x", expand=True)
                des = str(asset["designation"])
                ctk.CTkLabel(
                    txt_col,
                    text=des,
                    font=font_spec(lang, 13, "bold", text=des),
                    text_color=t["text_primary"],
                    anchor=anchor,
                ).pack(fill="x")
                ctk.CTkLabel(
                    txt_col,
                    text=str(asset["serial_number"]),
                    font=font_spec("en", 11),
                    text_color=t["text_secondary"],
                    anchor=anchor,
                ).pack(fill="x")
            elif key == "dtype":
                chip = ctk.CTkLabel(
                    cell,
                    text=dtype,
                    font=font_spec(lang, 12, "bold", text=dtype),
                    fg_color=t["bg_input"],
                    text_color=t["text_secondary"],
                    corner_radius=7,
                    padx=9,
                    pady=4,
                )
                chip.pack(expand=True)
            elif key == "beneficiary":
                ben = str(asset.get("beneficiary") or "").strip()
                if ben:
                    parts = ben.split()
                    fn = parts[0]
                    ln = parts[1] if len(parts) > 1 else ""
                    AvatarBadge(
                        cell,
                        first_name=fn,
                        last_name=ln,
                        username=ben,
                        avatar_data="preset:sapphire",
                        size=30,
                        bg_color=t["bg_card"],
                        border_color=t["border_subtle"],
                    ).pack(side="right" if lang == "ar" else "left", padx=(0, 7) if lang == "en" else (7, 0), pady=8)
                ctk.CTkLabel(
                    cell,
                    text=ben or "—",
                    font=font_spec(lang, 13, text=ben or "—"),
                    text_color=t["text_primary"] if ben else t["text_muted"],
                    anchor=anchor,
                ).pack(side="right" if lang == "ar" else "left", fill="x", expand=True)
            elif key == "c12":
                c12 = str(asset.get("c12_voucher_no") or "").strip() or "—"
                ctk.CTkLabel(
                    cell,
                    text=c12,
                    font=font_spec("en", 12, "bold"),
                    text_color=t["text_secondary"],
                ).pack(expand=True)
            elif key == "status":
                StatusPillBadge(cell, str(asset["status"]), t, lang).pack(expand=True)

            cell.bind("<Enter>", on_enter)
            cell.bind("<Leave>", on_leave)
            cell.bind("<Button-1>", open_hist)
            for sub in cell.winfo_children():
                sub.bind("<Button-1>", open_hist)
                sub.bind("<Enter>", on_enter)
                sub.bind("<Leave>", on_leave)

        row_box.bind("<Enter>", on_enter)
        row_box.bind("<Leave>", on_leave)
        row_box.bind("<Button-1>", open_hist)
        set_hand_cursor(row_box, recursive=True)

        if not is_last:
            ctk.CTkFrame(self._recent_rows_container, height=1, fg_color=t["border_subtle"]).pack(fill="x", padx=6)

    def _open_asset_history(self, asset_id: int) -> None:
        history = self._db.get_asset_history(asset_id)
        AssetHistoryDialog(self.winfo_toplevel(), self._theme, self._lang, history)

    def destroy(self) -> None:
        if self._resize_after_id is not None:
            try:
                self.after_cancel(self._resize_after_id)
            except Exception:
                pass
            self._resize_after_id = None
        super().destroy()
