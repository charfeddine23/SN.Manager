"""Microsoft Office / Fluent UI Executive Dashboard View using shared Excel grid components (zero duplicate search)."""

from __future__ import annotations

from typing import Any, Callable, Dict, List, Optional

import customtkinter as ctk

from ..breathing import BreathingCoordinator
from ..config import DEFAULT_DEVICE_TYPE, font_spec, tr
from ..database import DatabaseManager
from .icons import device_type_to_icon_name, get_vector_icon
from .widgets import (
    AssetHistoryDialog,
    CircularProgressRing,
    DeviceDistributionDonut,
    ExcelGridHeader,
    FleetHealthCard,
    StatusPillBadge,
    build_excel_row_frame,
    make_ribbon_button,
    set_hand_cursor,
)


class DashboardView(ctk.CTkFrame):
    """Executive Overview modeled after Microsoft Office / Excel Fluent UI with crisp 1px borders and dense grid."""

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
        super().__init__(master, fg_color=theme.get("bg_chrome", theme["bg_root"]), corner_radius=0)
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
        brand_side = "right" if lang == "ar" else "left"
        ctrl_side = "left" if lang == "ar" else "right"
        anchor = "e" if lang == "ar" else "w"

        # Top Office Command Header Bar
        cmd_bar = ctk.CTkFrame(self, fg_color=t.get("bg_toolbar", t["bg_chrome"]), corner_radius=0, height=52)
        cmd_bar.pack(fill="x")
        cmd_bar.pack_propagate(False)

        title_wrap = ctk.CTkFrame(cmd_bar, fg_color="transparent")
        title_wrap.pack(side=brand_side, padx=16, pady=8)

        ctk.CTkLabel(
            title_wrap,
            text=tr(lang, "nav_dashboard"),
            font=font_spec(lang, 17, "bold"),
            text_color=t["text_primary"],
        ).pack(side=brand_side)

        sub_txt = (
            "نظرة تنفيذية على حظيرة العتاد والصيانة"
            if lang == "ar"
            else "Fleet overview across hardware inventory and maintenance"
        )
        ctk.CTkLabel(
            title_wrap,
            text=f"  ·  {sub_txt}",
            font=font_spec(lang, 12),
            text_color=t["text_secondary"],
        ).pack(side=brand_side)

        make_ribbon_button(
            cmd_bar, t, lang,
            text=f"+ {tr(lang, 'btn_add_asset')}",
            icon_name="plus",
            command=self._on_quick_add,
            primary=True,
            pack_side=ctrl_side,
            padx=14,
            pady=9,
        )

        ctk.CTkFrame(self, height=1, fg_color=t["border_subtle"], corner_radius=0).pack(fill="x")

        self._scroll = ctk.CTkScrollableFrame(self, fg_color="transparent")
        self._scroll.pack(fill="both", expand=True)

        # 4 Crisp Fluent KPI Summary Cards
        self._kpi_grid = ctk.CTkFrame(self._scroll, fg_color="transparent")
        self._kpi_grid.pack(fill="x", padx=14, pady=(14, 10))

        kpi_specs = [
            ("total", tr(lang, "kpi_total"), t["accent_primary"], "assets"),
            ("assigned", tr(lang, "kpi_assigned"), t["accent_primary"], "beneficiaries"),
            ("in_stock", tr(lang, "kpi_in_stock"), t["accent_success"], "shield"),
            ("maintenance", tr(lang, "kpi_maintenance"), t["text_secondary"], "maintenance"),
        ]
        if lang == "ar":
            kpi_specs = list(reversed(kpi_specs))

        for col_idx, (key, title, accent, icon_name) in enumerate(kpi_specs):
            card = ctk.CTkFrame(
                self._kpi_grid,
                fg_color=t["bg_surface"],
                corner_radius=6,
                border_width=1,
                border_color=t["border_subtle"],
                height=116,
            )
            card.grid(row=0, column=col_idx, sticky="ew", padx=5, pady=2)
            card.grid_propagate(False)
            self._kpi_cards.append(card)

            ctk.CTkFrame(card, height=2, fg_color=accent, corner_radius=0).pack(fill="x")

            top_row = ctk.CTkFrame(card, fg_color="transparent")
            top_row.pack(fill="x", padx=14, pady=(10, 4))

            ctk.CTkLabel(
                top_row,
                text="",
                image=get_vector_icon(icon_name, accent, 18),
                width=22,
            ).pack(side=brand_side, padx=(0, 6) if lang == "en" else (6, 0))

            ctk.CTkLabel(
                top_row,
                text=title,
                font=font_spec(lang, 13, "bold"),
                text_color=t["text_secondary"],
                anchor=anchor,
            ).pack(side=brand_side, fill="x", expand=True)

            body_row = ctk.CTkFrame(card, fg_color="transparent")
            body_row.pack(fill="x", padx=14, pady=(2, 8))

            ring = CircularProgressRing(
                body_row,
                bg_color=t["bg_surface"],
                track_color=t["border_subtle"],
                arc_color=accent,
                text_color=t["text_secondary"],
                size=50,
            )
            ring.pack(side=ctrl_side)
            self._kpi_rings[key] = ring

            val_lbl = ctk.CTkLabel(
                body_row,
                text="0",
                font=font_spec("en", 28, "bold"),
                text_color=t["text_primary"],
                anchor=anchor,
            )
            val_lbl.pack(side=brand_side, fill="x", expand=True)
            self._kpi_value_labels[key] = val_lbl

            dest_route = "maintenance" if key == "maintenance" else "assets"

            def _bind_kpi_click(w: Any, route: str = dest_route, card_ref: Any = card) -> None:
                try:
                    w.bind("<Button-1>", lambda _e, r=route: self._on_navigate(r), add="+")
                    w.bind("<Enter>", lambda _e, c=card_ref: c.configure(border_color=t["accent_primary"]), add="+")
                    w.bind("<Leave>", lambda _e, c=card_ref: c.configure(border_color=t["border_subtle"]), add="+")
                    for sub in w.winfo_children():
                        _bind_kpi_click(sub, route, card_ref)
                except Exception:
                    pass

            _bind_kpi_click(card)
            set_hand_cursor(card, recursive=True)

        # Analytics Row (Donut + Fleet Health)
        self._analytics_grid = ctk.CTkFrame(self._scroll, fg_color="transparent")
        self._analytics_grid.pack(fill="x", padx=14, pady=(0, 10))

        self._donut_card = DeviceDistributionDonut(self._analytics_grid, theme=t, lang=lang)
        self._health_card = FleetHealthCard(self._analytics_grid, theme=t, lang=lang)

        self._apply_responsive_layout()

        # Recent Assets Card (uses Global Search bar above rather than duplicating a second search bar)
        table_card = ctk.CTkFrame(
            self._scroll,
            fg_color=t["bg_surface"],
            corner_radius=6,
            border_width=1,
            border_color=t["border_subtle"],
        )
        table_card.pack(fill="both", expand=True, padx=18, pady=(0, 18))

        tbl_header = ctk.CTkFrame(table_card, fg_color=t.get("bg_toolbar", t["bg_chrome"]), corner_radius=0)
        tbl_header.pack(fill="x")

        hdr_inner = ctk.CTkFrame(tbl_header, fg_color="transparent")
        hdr_inner.pack(fill="x", padx=14, pady=9)

        self._results_title = ctk.CTkLabel(
            hdr_inner,
            text="أحدث سجلات العتاد" if lang == "ar" else "Recent Assets",
            font=font_spec(lang, 15, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        )
        self._results_title.pack(side=brand_side)

        self._count_badge = ctk.CTkLabel(
            hdr_inner,
            text="0",
            font=font_spec("en", 12, "bold"),
            text_color=t["accent_primary"],
            fg_color=t["accent_soft"],
            corner_radius=4,
            height=26,
            padx=10,
        )
        self._count_badge.pack(side=brand_side, padx=10)

        make_ribbon_button(
            hdr_inner, t, lang,
            text=tr(lang, "nav_assets"),
            icon_name="assets",
            command=lambda: self._on_navigate("assets"),
            outlined=True,
            height=32,
            icon_size=15,
            pack_side=ctrl_side,
            padx=0,
            pady=0,
        )

        grid_col = t.get("bg_gridline", t["border_subtle"])
        ctk.CTkFrame(table_card, height=1, fg_color=grid_col, corner_radius=0).pack(fill="x")

        headers = [
            ("id", tr(lang, "col_id"), 1, "center"),
            ("serial", tr(lang, "col_serial"), 2, anchor),
            ("designation", tr(lang, "col_designation"), 3, anchor),
            ("dtype", tr(lang, "col_device_type"), 2, "center"),
            ("beneficiary", tr(lang, "col_beneficiary"), 2, anchor),
            ("c12", tr(lang, "col_c12"), 2, "center"),
            ("status", tr(lang, "col_status"), 2, "center"),
        ]
        if lang == "ar":
            headers = list(reversed(headers))
        self._recent_cols = headers

        ExcelGridHeader(
            table_card,
            theme=t,
            lang=lang,
            col_specs=headers,
            uniform_key="dash_cols",
            on_sort=None,
            height=36,
        ).pack(fill="x")

        self._recent_rows_container = ctk.CTkFrame(table_card, fg_color="transparent", corner_radius=0)
        self._recent_rows_container.pack(fill="both", expand=True)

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
        kpi_mode = "2x2" if w < 860 else "4col"
        if kpi_mode != self._kpi_layout_mode:
            self._kpi_layout_mode = kpi_mode
            if kpi_mode == "2x2":
                for i in range(4):
                    self._kpi_grid.grid_columnconfigure(i, weight=1 if i < 2 else 0, uniform="kpi" if i < 2 else "")
                for idx, card in enumerate(self._kpi_cards):
                    card.grid_configure(row=idx // 2, column=idx % 2, sticky="ew", padx=5, pady=4)
            else:
                for i in range(4):
                    self._kpi_grid.grid_columnconfigure(i, weight=1, uniform="kpi")
                for idx, card in enumerate(self._kpi_cards):
                    card.grid_configure(row=0, column=idx, sticky="ew", padx=5, pady=2)

        an_mode = "stack" if w < 900 else "split"
        if an_mode != self._analytics_mode:
            self._analytics_mode = an_mode
            self._donut_card.grid_forget()
            self._health_card.grid_forget()
            if an_mode == "stack":
                self._analytics_grid.grid_columnconfigure(0, weight=1, uniform="")
                self._analytics_grid.grid_columnconfigure(1, weight=0, uniform="")
                self._donut_card.grid(row=0, column=0, sticky="nsew", padx=5, pady=4)
                self._health_card.grid(row=1, column=0, sticky="nsew", padx=5, pady=4)
            else:
                self._analytics_grid.grid_columnconfigure(0, weight=1, uniform="an")
                self._analytics_grid.grid_columnconfigure(1, weight=1, uniform="an")
                if self._lang == "ar":
                    self._health_card.grid(row=0, column=0, sticky="nsew", padx=5, pady=4)
                    self._donut_card.grid(row=0, column=1, sticky="nsew", padx=5, pady=4)
                else:
                    self._donut_card.grid(row=0, column=0, sticky="nsew", padx=5, pady=4)
                    self._health_card.grid(row=0, column=1, sticky="nsew", padx=5, pady=4)

    def refresh(self) -> None:
        kpis = self._db.get_kpis()
        total = max(1, kpis.get("total", 0))
        for key, lbl in self._kpi_value_labels.items():
            target_val = kpis.get(key, 0)
            self._kpi_prev[key] = target_val
            ratio = (1.0 if kpis.get("total", 0) > 0 else 0.0) if key == "total" else (target_val / total)
            if key in self._kpi_rings:
                self._kpi_rings[key].set_progress(ratio)
            self._safe_set_text(lbl, str(target_val))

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

        rows = self._db.list_assets()[:12]
        self._count_badge.configure(text=str(len(rows)))

        t = self._theme
        lang = self._lang

        if not rows:
            ctk.CTkLabel(
                self._recent_rows_container,
                text=tr(lang, "empty_assets"),
                font=font_spec(lang, 13),
                text_color=t["text_muted"],
            ).pack(pady=36)
            return

        for idx, r in enumerate(rows):
            self._build_excel_row(r, row_idx=idx)

    def _build_excel_row(self, asset: Dict[str, Any], row_idx: int) -> None:
        t = self._theme
        lang = self._lang
        aid = int(asset["id"])
        dtype = str(asset.get("device_type") or DEFAULT_DEVICE_TYPE)
        anchor = "e" if lang == "ar" else "w"

        _row_box, cells, finalize = build_excel_row_frame(
            self._recent_rows_container,
            theme=t,
            lang=lang,
            col_specs=self._recent_cols,
            uniform_key="dash_cols",
            row_idx=row_idx,
            selected=False,
            height=38,
            on_click=lambda i=aid: self._open_asset_history(i),
        )

        ctk.CTkLabel(
            cells["id"],
            text=str(aid),
            font=font_spec("en", 13),
            text_color=t["text_secondary"],
            anchor="center",
        ).pack(fill="both", expand=True, padx=4)

        ctk.CTkLabel(
            cells["serial"],
            text=str(asset["serial_number"]),
            font=font_spec("en", 13, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="both", expand=True, padx=8)

        des = str(asset["designation"])
        ctk.CTkLabel(
            cells["designation"],
            text=des,
            font=font_spec(lang, 13, text=des),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="both", expand=True, padx=8)

        ctk.CTkLabel(
            cells["dtype"],
            text=dtype,
            image=get_vector_icon(device_type_to_icon_name(dtype), t["accent_primary"], 15),
            compound="right" if lang == "ar" else "left",
            font=font_spec(lang, 13, text=dtype),
            text_color=t["text_secondary"],
            anchor="center",
        ).pack(fill="both", expand=True, padx=6)

        ben = str(asset.get("beneficiary") or "").strip() or "—"
        ctk.CTkLabel(
            cells["beneficiary"],
            text=ben,
            font=font_spec(lang, 13, text=ben),
            text_color=t["text_primary"] if ben != "—" else t["text_muted"],
            anchor=anchor,
        ).pack(fill="both", expand=True, padx=8)

        c12 = str(asset.get("c12_voucher_no") or "").strip() or "—"
        ctk.CTkLabel(
            cells["c12"],
            text=c12,
            font=font_spec("en", 13, "bold" if c12 != "—" else "normal"),
            text_color=t["text_secondary"],
            anchor="center",
        ).pack(fill="both", expand=True, padx=4)

        StatusPillBadge(cells["status"], str(asset["status"]), t, lang).pack(expand=True, pady=2)

        finalize()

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
