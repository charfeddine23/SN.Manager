"""Dashboard view featuring breathing KPI cards, instant Serial/C12/Type search, and recent overview."""

from __future__ import annotations

from tkinter import ttk
from typing import Any, Callable, Dict, List, Optional

import customtkinter as ctk

from ..breathing import BreathingCoordinator
from ..config import DEFAULT_DEVICE_TYPE, font_spec, format_status_display, get_device_glyph, tr
from ..database import DatabaseManager
from .widgets import AssetHistoryDialog, BreathingCard, BreathingStatusDot, CircularProgressRing, apply_treeview_theme


class DashboardView(ctk.CTkFrame):
    """Overview screen with 4 breathing KPI cards and instant Serial/C12/Device Type search."""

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
        self._resize_after_id: Optional[str] = None

        self._build_ui()
        self.bind("<Configure>", self._on_configure)
        self.refresh()

    def _build_ui(self) -> None:
        t = self._theme
        lang = self._lang
        anchor = "e" if lang == "ar" else "w"
        justify = "right" if lang == "ar" else "left"

        # Header row
        header = ctk.CTkFrame(self, fg_color="transparent")
        header.pack(fill="x", padx=24, pady=(20, 14))

        title_box = ctk.CTkFrame(header, fg_color="transparent")
        title_box.pack(side="right" if lang == "ar" else "left", fill="x", expand=True)

        ctk.CTkLabel(
            title_box,
            text=tr(lang, "nav_dashboard"),
            font=font_spec(lang, 24, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="x")

        sub_txt = (
            "نظرة عامة حية على حالة العتاد والبحث الفوري في السجل"
            if lang == "ar"
            else "Live inventory pulse with instant Serial Number, C12 Voucher, and Device Type lookup"
        )
        ctk.CTkLabel(
            title_box,
            text=sub_txt,
            font=font_spec(lang, 12),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", pady=(2, 0))

        ctk.CTkButton(
            header,
            text=f"+  {tr(lang, 'btn_add_asset')}",
            height=38,
            corner_radius=10,
            fg_color=t["accent_primary"],
            hover_color=t["accent_primary_bright"],
            text_color=t["text_on_accent"],
            font=font_spec(lang, 12, "bold"),
            command=self._on_quick_add,
        ).pack(side="left" if lang == "ar" else "right", padx=4)

        # 4 Breathing KPI Cards
        self._kpi_grid = ctk.CTkFrame(self, fg_color="transparent")
        self._kpi_grid.pack(fill="x", padx=20, pady=(0, 14))

        kpi_specs = [
            ("total", tr(lang, "kpi_total"), t["accent_primary"], 0.0),
            ("assigned", tr(lang, "kpi_assigned"), t["accent_secondary"], 1.1),
            ("in_stock", tr(lang, "kpi_in_stock"), t["accent_success"], 2.2),
            ("maintenance", tr(lang, "kpi_maintenance"), t["accent_amber"], 3.3),
        ]
        if lang == "ar":
            kpi_specs = list(reversed(kpi_specs))

        for col_idx, (key, title, accent, offset) in enumerate(kpi_specs):
            card = BreathingCard(
                self._kpi_grid,
                breathing=self._breathing,
                breath_key=f"dash_kpi_{key}",
                theme=t,
                glow_color=accent,
                phase_offset=offset,
                interactive=True,
                height=116,
            )
            card.grid(row=0, column=col_idx, sticky="ew", padx=6, pady=4)
            card.grid_propagate(False)
            self._kpi_cards.append(card)

            top_row = ctk.CTkFrame(card, fg_color="transparent")
            top_row.pack(fill="x", padx=16, pady=(14, 4))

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
                font=font_spec(lang, 12, "bold"),
                text_color=t["text_secondary"],
                anchor=anchor,
            ).pack(side="right" if lang == "ar" else "left", fill="x", expand=True)

            body_row = ctk.CTkFrame(card, fg_color="transparent")
            body_row.pack(fill="x", padx=16, pady=(2, 10))

            ring = CircularProgressRing(
                body_row,
                bg_color=t["bg_card"],
                track_color=t["border_subtle"],
                arc_color=accent,
                text_color=t["text_secondary"],
                size=46,
            )
            ring.pack(side="left" if lang == "ar" else "right")
            self._kpi_rings[key] = ring

            val_lbl = ctk.CTkLabel(
                body_row,
                text="0",
                font=font_spec("en", 28, "bold"),
                text_color=t["text_primary"],
                anchor=anchor,
            )
            val_lbl.pack(side="right" if lang == "ar" else "left", fill="x", expand=True)
            self._kpi_value_labels[key] = val_lbl

        self._apply_responsive_layout()

        # Instant Search Bar
        search_card = BreathingCard(
            self,
            breathing=self._breathing,
            breath_key="dash_search_card",
            theme=t,
            glow_color=t["accent_primary"],
            phase_offset=0.6,
        )
        search_card.pack(fill="x", padx=24, pady=(0, 14))

        search_inner = ctk.CTkFrame(search_card, fg_color="transparent")
        search_inner.pack(fill="x", padx=14, pady=12)

        self._search_var = ctk.StringVar()
        self._search_var.trace_add("write", lambda *_: self._refresh_results())

        self._search_entry = ctk.CTkEntry(
            search_inner,
            textvariable=self._search_var,
            placeholder_text=tr(lang, "search_dash_placeholder"),
            height=40,
            fg_color=t["bg_input"],
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            justify=justify,
            font=font_spec(lang, 13),
        )
        self._search_entry.pack(side="right" if lang == "ar" else "left", fill="x", expand=True, padx=(0, 10) if lang == "en" else (10, 0))

        ctk.CTkButton(
            search_inner,
            text=tr(lang, "nav_assets"),
            height=40,
            width=148,
            fg_color=t["bg_card"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12, "bold"),
            command=lambda: self._on_navigate("assets"),
        ).pack(side="left" if lang == "ar" else "right")

        # Results / Recent Assets Table
        table_card = ctk.CTkFrame(
            self,
            fg_color=t["bg_card"],
            corner_radius=12,
            border_width=1,
            border_color=t["border_subtle"],
        )
        table_card.pack(fill="both", expand=True, padx=24, pady=(0, 20))

        tbl_header = ctk.CTkFrame(table_card, fg_color="transparent")
        tbl_header.pack(fill="x", padx=16, pady=(12, 8))

        self._results_title = ctk.CTkLabel(
            tbl_header,
            text="أحدث السجلات" if lang == "ar" else "Recent Assets",
            font=font_spec(lang, 14, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        )
        self._results_title.pack(side="right" if lang == "ar" else "left")

        self._count_badge = ctk.CTkLabel(
            tbl_header,
            text="0",
            font=font_spec("en", 12, "bold"),
            text_color=t["accent_primary"],
        )
        self._count_badge.pack(side="left" if lang == "ar" else "right")

        tree_wrap = ctk.CTkFrame(table_card, fg_color="transparent")
        tree_wrap.pack(fill="both", expand=True, padx=12, pady=(0, 12))

        style = ttk.Style()
        apply_treeview_theme(style, t, "Dash.Treeview", lang=lang)

        cols = ("id", "serial_number", "designation", "device_type", "beneficiary", "status", "c12_voucher_no")
        if lang == "ar":
            cols = tuple(reversed(cols))
        self._cols = cols

        self._tree = ttk.Treeview(tree_wrap, columns=cols, show="headings", style="Dash.Treeview")
        col_titles = {
            "id": tr(lang, "col_id"),
            "serial_number": tr(lang, "col_serial"),
            "designation": tr(lang, "col_designation"),
            "device_type": tr(lang, "col_device_type"),
            "beneficiary": tr(lang, "col_beneficiary"),
            "status": tr(lang, "col_status"),
            "c12_voucher_no": tr(lang, "col_c12"),
        }
        col_widths = {
            "id": 60,
            "serial_number": 150,
            "designation": 195,
            "device_type": 130,
            "beneficiary": 145,
            "status": 145,
            "c12_voucher_no": 125,
        }
        for c in cols:
            self._tree.heading(c, text=col_titles[c])
            self._tree.column(c, width=col_widths[c], anchor="e" if lang == "ar" else "w")

        vsb = ttk.Scrollbar(tree_wrap, orient="vertical", command=self._tree.yview)
        self._tree.configure(yscrollcommand=vsb.set)
        self._tree.pack(side="left", fill="both", expand=True)
        vsb.pack(side="right", fill="y")
        self._tree.bind("<Double-1>", lambda _e: self._open_selected_history())

        self._empty_label = ctk.CTkLabel(
            tree_wrap,
            text=tr(lang, "empty_assets"),
            font=font_spec(lang, 13),
            text_color=t["text_muted"],
        )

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
        w = int(self.winfo_width() or 1000)
        mode = "2x2" if w < 860 else ("4col_md" if w < 1160 else "4col_lg")
        if mode == self._kpi_layout_mode:
            return
        self._kpi_layout_mode = mode

        if mode == "2x2":
            for i in range(4):
                self._kpi_grid.grid_columnconfigure(i, weight=1 if i < 2 else 0, uniform="kpi" if i < 2 else "")
            for idx, card in enumerate(self._kpi_cards):
                card.configure(height=104)
                card.grid_configure(row=idx // 2, column=idx % 2, sticky="ew", padx=5, pady=4)
            for lbl in self._kpi_value_labels.values():
                lbl.configure(font=font_spec("en", 23, "bold"))
        else:
            for i in range(4):
                self._kpi_grid.grid_columnconfigure(i, weight=1, uniform="kpi")
            card_h = 110 if mode == "4col_md" else 120
            font_sz = 25 if mode == "4col_md" else 30
            for idx, card in enumerate(self._kpi_cards):
                card.configure(height=card_h)
                card.grid_configure(row=0, column=idx, sticky="ew", padx=6, pady=4)
            for lbl in self._kpi_value_labels.values():
                lbl.configure(font=font_spec("en", font_sz, "bold"))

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
        self._refresh_results()

    def _safe_set_text(self, label: ctk.CTkLabel, value: str) -> None:
        try:
            if label.winfo_exists():
                label.configure(text=value)
        except Exception:
            pass

    def _refresh_results(self) -> None:
        query = self._search_var.get().strip()
        rows = self._db.list_assets(quick_search=query)
        if not query:
            rows = rows[:25]

        for item in self._tree.get_children():
            self._tree.delete(item)

        if not rows:
            self._empty_label.place(relx=0.5, rely=0.5, anchor="center")
        else:
            self._empty_label.place_forget()
            for r in rows:
                d_type = r.get("device_type") or DEFAULT_DEVICE_TYPE
                row_map = {
                    "id": r["id"],
                    "serial_number": r["serial_number"],
                    "designation": r["designation"],
                    "device_type": f"{get_device_glyph(d_type)}  {d_type}",
                    "beneficiary": r["beneficiary"] or "—",
                    "status": format_status_display(r["status"], self._lang),
                    "c12_voucher_no": r["c12_voucher_no"] or "—",
                }
                self._tree.insert("", "end", iid=str(r["id"]), values=[row_map[c] for c in self._cols])

        self._count_badge.configure(text=f"{len(rows)}")

    def _open_selected_history(self) -> None:
        sel = self._tree.selection()
        if not sel:
            return
        try:
            asset_id = int(sel[0])
        except ValueError:
            return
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
