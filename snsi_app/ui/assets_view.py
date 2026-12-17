"""Completely redesigned Assets Registry view with 5 unified top-bar action groups: Import & Restore, Add, Edit, Print, Filter."""

from __future__ import annotations

from pathlib import Path
from tkinter import filedialog
from typing import Any, Callable, Dict, List, Optional

import customtkinter as ctk

from ..breathing import BreathingCoordinator
from ..config import (
    ASSET_STATUSES,
    DEFAULT_DEVICE_TYPE,
    DEVICE_TYPES,
    font_spec,
    format_status_display,
    tr,
)
from ..database import DatabaseManager
from ..importers_exporters import (
    DuplicatePolicy,
    export_assets_to_csv,
    export_assets_to_excel,
    export_assets_to_pdf,
    import_assets_from_json,
    print_assets_a4_landscape,
)
from .icons import device_type_to_icon_name, get_gradient_strip, get_icon_medallion, get_vector_icon
from .widgets import (
    AssetFormDialog,
    AssetHistoryDialog,
    AvatarBadge,
    ConfirmDialog,
    DeviceQuickInspector,
    DuplicatePolicyDialog,
    ImportSummaryDialog,
    PaginationBar,
    StatusPillBadge,
    attach_focus_glow,
    make_hairline_divider,
    set_hand_cursor,
)

PAGE_SIZE = 12


class AssetsView(ctk.CTkFrame):
    """Streamlined Assets Registry putting all controls neatly inside 5 grouped top-bar menus."""

    def __init__(
        self,
        master: Any,
        db: DatabaseManager,
        breathing: BreathingCoordinator,
        theme: Dict[str, str],
        lang: str,
        on_notify: Callable[[str, str], None],
        on_data_changed: Callable[[], None],
    ) -> None:
        super().__init__(master, fg_color="transparent")
        self._db = db
        self._breathing = breathing
        self._theme = theme
        self._lang = lang
        self._on_notify = on_notify
        self._on_data_changed = on_data_changed

        self._current_rows: List[Dict[str, Any]] = []
        self._selected_asset_id: Optional[int] = None
        self._view_mode: str = "list"
        self._current_page: int = 1
        self._inspector_visible: bool = False

        # Active popover state
        self._active_popover_key: Optional[str] = None
        self._popover_frame: Optional[ctk.CTkFrame] = None
        self._top_group_buttons: List[ctk.CTkButton] = []
        self._topbar_mode: str = ""
        self._resize_after_id: Optional[str] = None

        # Persistent Filter State (edited inside the Filter popover)
        all_lbl = tr(lang, "filter_all")
        self._serial_var = ctk.StringVar()
        self._c12_var = ctk.StringVar()
        self._dtype_var = ctk.StringVar(value=all_lbl)
        self._status_var = ctk.StringVar(value=all_lbl)
        self._beneficiary_var = ctk.StringVar(value=all_lbl)
        self._designation_var = ctk.StringVar(value=all_lbl)
        self._supplier_var = ctk.StringVar(value=all_lbl)

        self._status_display_to_canon: Dict[str, str] = {all_lbl: ""}
        for st in ASSET_STATUSES:
            self._status_display_to_canon[format_status_display(st, lang)] = st

        self._filter_opts_cache: Dict[str, List[str]] = {
            "beneficiaries": [],
            "designations": [],
            "suppliers": [],
            "device_types": list(DEVICE_TYPES),
        }

        self._serial_var.trace_add("write", lambda *_: self._on_filter_changed())
        self._c12_var.trace_add("write", lambda *_: self._on_filter_changed())

        self._build_ui()
        self.bind("<Configure>", self._on_configure)
        self.refresh()

    def _build_ui(self) -> None:
        t = self._theme
        lang = self._lang
        anchor = "e" if lang == "ar" else "w"

        # ------------------------------------------------------------------
        # 1. Unified Clean Top Header Bar (Title + Count + ONLY 5 Grouped Buttons)
        # ------------------------------------------------------------------
        self._topbar_card = ctk.CTkFrame(
            self,
            fg_color=t["bg_card"],
            corner_radius=14,
            border_width=1,
            border_color=t["border_subtle"],
        )
        self._topbar_card.pack(fill="x", padx=24, pady=(18, 12))

        top_ribbon = get_gradient_strip(900, 3, t["accent_primary"], t["accent_secondary"], radius=2)
        if top_ribbon is not None:
            ctk.CTkLabel(self._topbar_card, text="", image=top_ribbon, height=3).pack(fill="x", padx=18, pady=(0, 2))

        self._title_cluster = ctk.CTkFrame(self._topbar_card, fg_color="transparent")
        self._title_cluster.pack(side="right" if lang == "ar" else "left", padx=16, pady=12)

        assets_med = get_icon_medallion(
            "assets",
            accent=t["accent_primary"],
            bg_surface=t["bg_card"],
            size=38,
            dark_mode=(t["mode"] == "dark"),
        )
        if assets_med is not None:
            ctk.CTkLabel(self._title_cluster, text="", image=assets_med, width=38, height=38).pack(
                side="right" if lang == "ar" else "left",
                padx=(0, 10) if lang == "en" else (10, 0),
            )

        ctk.CTkLabel(
            self._title_cluster,
            text=tr(lang, "nav_assets"),
            font=font_spec(lang, 23, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(side="right" if lang == "ar" else "left")

        self._count_pill = ctk.CTkLabel(
            self._title_cluster,
            text="0",
            font=font_spec("en", 13, "bold"),
            text_color=t["accent_primary"],
            fg_color=t["accent_soft"],
            corner_radius=9,
            width=50,
            height=28,
        )
        self._count_pill.pack(side="right" if lang == "ar" else "left", padx=10)

        self._groups_bar = ctk.CTkFrame(self._topbar_card, fg_color="transparent")
        self._groups_bar.pack(side="left" if lang == "ar" else "right", padx=16, pady=12)

        # Group 1: Import & Restore
        self._btn_import_restore = ctk.CTkButton(
            self._groups_bar,
            text="Import & Restore  ▾",
            image=get_vector_icon("upload", t["text_primary"], 17),
            compound="left",
            height=42,
            corner_radius=10,
            fg_color=t["bg_input"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            font=font_spec("en", 13, "bold"),
            command=lambda: self._toggle_popover("import_restore"),
        )

        # Group 2: Add
        self._btn_add = ctk.CTkButton(
            self._groups_bar,
            text="Add",
            image=get_vector_icon("plus", t["text_on_accent"], 17),
            compound="left",
            height=42,
            width=100,
            corner_radius=10,
            fg_color=t["accent_primary"],
            hover_color=t["accent_primary_bright"],
            text_color=t["text_on_accent"],
            font=font_spec("en", 13, "bold"),
            command=self._handle_add_click,
        )

        # Group 3: Edit
        self._btn_edit = ctk.CTkButton(
            self._groups_bar,
            text="Edit  ▾",
            image=get_vector_icon("edit", t["text_primary"], 17),
            compound="left",
            height=42,
            width=104,
            corner_radius=10,
            fg_color=t["bg_input"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            font=font_spec("en", 13, "bold"),
            command=lambda: self._toggle_popover("edit"),
        )

        # Group 4: Print
        self._btn_print = ctk.CTkButton(
            self._groups_bar,
            text="Print  ▾",
            image=get_vector_icon("printer", t["text_primary"], 17),
            compound="left",
            height=42,
            width=108,
            corner_radius=10,
            fg_color=t["bg_input"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            font=font_spec("en", 13, "bold"),
            command=lambda: self._toggle_popover("print"),
        )

        # Group 5: Filter
        self._btn_filter = ctk.CTkButton(
            self._groups_bar,
            text="Filter  ▾",
            image=get_vector_icon("filter", t["text_primary"], 17),
            compound="left",
            height=42,
            width=112,
            corner_radius=10,
            fg_color=t["bg_input"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            font=font_spec("en", 13, "bold"),
            command=lambda: self._toggle_popover("filter"),
        )

        self._top_group_buttons = [
            self._btn_import_restore,
            self._btn_add,
            self._btn_edit,
            self._btn_print,
            self._btn_filter,
        ]
        self._apply_responsive_topbar()

        # ------------------------------------------------------------------
        # 2. Full-Height Clean SaaS Registry Surface + Quick Inspector Drawer
        # ------------------------------------------------------------------
        self._body_split = ctk.CTkFrame(self, fg_color="transparent")
        self._body_split.pack(fill="both", expand=True, padx=24, pady=(0, 18))

        self._table_card = ctk.CTkFrame(
            self._body_split,
            fg_color=t["bg_card"],
            corner_radius=14,
            border_width=1,
            border_color=t["border_subtle"],
        )
        self._table_card.pack(side="right" if lang == "ar" else "left", fill="both", expand=True)

        tbl_strip = get_gradient_strip(900, 3, t["accent_primary"], t["accent_secondary"], radius=2)
        if tbl_strip is not None:
            ctk.CTkLabel(self._table_card, text="", image=tbl_strip, height=3).pack(fill="x", padx=18, pady=(0, 2))

        # Column Header Strip (shown in List view)
        self._col_bar = ctk.CTkFrame(self._table_card, fg_color=t["bg_input"], corner_radius=9, height=40)
        self._col_bar.pack(fill="x", padx=14, pady=(10, 4))
        self._col_bar.pack_propagate(False)

        col_specs = [
            ("id", tr(lang, "col_id"), 1),
            ("device", f"{tr(lang, 'col_designation')} / {tr(lang, 'col_serial')}", 3),
            ("dtype", tr(lang, "col_device_type"), 1),
            ("beneficiary", tr(lang, "col_beneficiary"), 2),
            ("supplier", tr(lang, "col_supplier"), 1),
            ("status", tr(lang, "col_status"), 2),
            ("receipt", tr(lang, "col_receipt_date"), 1),
            ("c12", tr(lang, "col_c12"), 1),
        ]
        if lang == "ar":
            col_specs = list(reversed(col_specs))
        self._list_col_specs = col_specs

        for idx, (ckey, ctitle, wt) in enumerate(col_specs):
            self._col_bar.grid_columnconfigure(idx, weight=wt)
            ctk.CTkLabel(
                self._col_bar,
                text=ctitle,
                font=font_spec(lang, 12, "bold"),
                text_color=t["text_secondary"],
                anchor=anchor if ckey in ("device", "beneficiary") else "center",
            ).grid(row=0, column=idx, sticky="ew", padx=8, pady=8)

        self._scroll_area = ctk.CTkScrollableFrame(self._table_card, fg_color="transparent")
        self._scroll_area.pack(fill="both", expand=True, padx=12, pady=(0, 4))
        self._scroll_area.bind("<Button-1>", lambda _e: self._close_popover())

        ctk.CTkFrame(self._table_card, height=1, fg_color=t["border_subtle"]).pack(fill="x", padx=14)
        self._pagination = PaginationBar(self._table_card, t, lang, on_page_change=self._go_to_page)
        self._pagination.pack(fill="x", padx=14, pady=(2, 8))

        self._inspector = DeviceQuickInspector(
            self._body_split,
            theme=t,
            lang=lang,
            on_edit=self._edit_by_id,
            on_history=self._history_by_id,
            on_delete=self._delete_by_id,
            on_close=self._hide_inspector,
        )

    # ------------------------------------------------------------------
    # Responsive Header & Floating Popovers
    # ------------------------------------------------------------------
    def _on_configure(self, event: Any) -> None:
        if event.widget is not self:
            return
        if self._resize_after_id is not None:
            try:
                self.after_cancel(self._resize_after_id)
            except Exception:
                pass
        self._resize_after_id = self.after(75, self._handle_resize)

    def _handle_resize(self) -> None:
        self._resize_after_id = None
        self._apply_responsive_topbar()
        if self._view_mode == "grid" and self._current_rows:
            self._render_current_page()
        if self._active_popover_key is not None and self._popover_frame is not None:
            self._reposition_popover(self._active_popover_key)

    def _apply_responsive_topbar(self) -> None:
        if not self._top_group_buttons:
            return
        w = int(self.winfo_width() or 1200)
        mode = "stacked" if w < 940 else "inline"
        if mode == self._topbar_mode:
            return
        self._topbar_mode = mode
        lang = self._lang

        self._title_cluster.pack_forget()
        self._groups_bar.pack_forget()
        for btn in self._top_group_buttons:
            btn.pack_forget()
            btn.grid_forget()

        if mode == "stacked":
            self._title_cluster.pack(fill="x", padx=16, pady=(12, 4))
            self._groups_bar.pack(fill="x", padx=14, pady=(0, 10))
            cols = 3 if w < 640 else 5
            for c in range(5):
                self._groups_bar.grid_columnconfigure(c, weight=1 if c < cols else 0)
            for idx, btn in enumerate(self._top_group_buttons):
                btn.grid(row=idx // cols, column=idx % cols, sticky="ew", padx=4, pady=3)
        else:
            self._title_cluster.pack(side="right" if lang == "ar" else "left", padx=16, pady=12)
            self._groups_bar.pack(side="left" if lang == "ar" else "right", padx=14, pady=10)
            for btn in self._top_group_buttons:
                btn.pack(side="left", padx=4)

    def _close_popover(self) -> None:
        if self._popover_frame is not None:
            try:
                self._popover_frame.destroy()
            except Exception:
                pass
            self._popover_frame = None
        self._active_popover_key = None

    def _toggle_popover(self, key: str) -> None:
        if self._active_popover_key == key:
            self._close_popover()
            return
        self._close_popover()
        self._active_popover_key = key

        t = self._theme
        pop_w = 520 if key == "filter" else 290
        self._popover_frame = ctk.CTkFrame(
            self,
            width=pop_w,
            fg_color=t["bg_surface"],
            corner_radius=14,
            border_width=2,
            border_color=t["accent_primary"],
        )

        if key == "import_restore":
            self._populate_import_restore_menu(self._popover_frame)
        elif key == "edit":
            self._populate_edit_menu(self._popover_frame)
        elif key == "print":
            self._populate_print_menu(self._popover_frame)
        elif key == "filter":
            self._populate_filter_popover(self._popover_frame)

        self._reposition_popover(key, pop_w)
        self._popover_frame.lift()

    def _reposition_popover(self, key: str, pop_w: Optional[int] = None) -> None:
        if self._popover_frame is None:
            return
        btn_map = {
            "import_restore": self._btn_import_restore,
            "edit": self._btn_edit,
            "print": self._btn_print,
            "filter": self._btn_filter,
        }
        anchor_btn = btn_map.get(key)
        if anchor_btn is None:
            return
        self.update_idletasks()
        pw = pop_w or int(self._popover_frame.cget("width") or 290)
        max_w = max(240, int(self.winfo_width() or 1100))
        bx = anchor_btn.winfo_rootx() - self.winfo_rootx()
        by = anchor_btn.winfo_rooty() - self.winfo_rooty() + anchor_btn.winfo_height() + 6
        if bx + pw > max_w - 16:
            bx = anchor_btn.winfo_rootx() - self.winfo_rootx() + anchor_btn.winfo_width() - pw
        bx = max(14, min(bx, max_w - pw - 14))
        self._popover_frame.place(x=bx, y=by)

    def _add_menu_action(
        self,
        parent: ctk.CTkFrame,
        label: str,
        icon_name: str,
        command: Callable[[], None],
        color: Optional[str] = None,
        hover_bg: Optional[str] = None,
    ) -> None:
        t = self._theme
        lang = self._lang
        fg = color or t["text_primary"]

        def run() -> None:
            self._close_popover()
            command()

        ctk.CTkButton(
            parent,
            text=label,
            image=get_vector_icon(icon_name, fg, 17),
            compound="right" if lang == "ar" else "left",
            height=42,
            corner_radius=10,
            anchor="e" if lang == "ar" else "w",
            fg_color="transparent",
            hover_color=hover_bg or t["bg_card_hover"],
            text_color=fg,
            font=font_spec(lang, 13, "bold", text=label),
            command=run,
        ).pack(fill="x", padx=8, pady=3)

    def _populate_import_restore_menu(self, box: ctk.CTkFrame) -> None:
        t = self._theme
        lang = self._lang
        ctk.CTkLabel(
            box,
            text="الاستيراد والنسخ الاحتياطي" if lang == "ar" else "Import & Database Backup",
            font=font_spec(lang, 12, "bold"),
            text_color=t["text_muted"],
            anchor="e" if lang == "ar" else "w",
        ).pack(fill="x", padx=14, pady=(12, 6))

        self._add_menu_action(box, tr(lang, "btn_import_json"), "upload", self._import_json, color=t["accent_primary"])
        ctk.CTkFrame(box, height=1, fg_color=t["border_subtle"]).pack(fill="x", padx=12, pady=4)
        self._add_menu_action(
            box,
            tr(lang, "btn_backup_db"),
            "download",
            self._backup_db,
        )
        self._add_menu_action(
            box,
            "استعادة نسخة احتياطية (.db)" if lang == "ar" else "Restore DB Backup (.db)",
            "restore",
            self._restore_db,
            color=t["accent_amber"],
        )
        ctk.CTkFrame(box, height=6, fg_color="transparent").pack()

    def _populate_edit_menu(self, box: ctk.CTkFrame) -> None:
        t = self._theme
        lang = self._lang
        sel_asset = (
            next((r for r in self._current_rows if int(r["id"]) == self._selected_asset_id), None)
            if self._selected_asset_id is not None
            else None
        )

        badge_txt = (
            f"{sel_asset['serial_number']} — {sel_asset['designation']}"
            if sel_asset
            else ("لم يتم تحديد جهاز بعد" if lang == "ar" else "No asset row selected")
        )
        pill = ctk.CTkFrame(box, fg_color=t["bg_input"], corner_radius=9)
        pill.pack(fill="x", padx=10, pady=(10, 6))
        ctk.CTkLabel(
            pill,
            text=badge_txt,
            font=font_spec(lang, 12, "bold", text=badge_txt),
            text_color=t["accent_primary"] if sel_asset else t["text_muted"],
            anchor="e" if lang == "ar" else "w",
        ).pack(fill="x", padx=10, pady=7)

        self._add_menu_action(box, tr(lang, "btn_edit_asset"), "edit", self._open_edit_selected)
        self._add_menu_action(
            box,
            "سجل الجهاز الكامل" if lang == "ar" else "Device History",
            "history",
            self._open_history_selected,
            color=t["accent_primary"],
        )
        self._add_menu_action(
            box,
            "معاينة تفاصيل الجهاز" if lang == "ar" else "Inspect Selected Device",
            "assets",
            self._inspect_selected,
        )
        ctk.CTkFrame(box, height=1, fg_color=t["border_subtle"]).pack(fill="x", padx=12, pady=4)
        self._add_menu_action(
            box,
            tr(lang, "btn_delete_asset"),
            "trash",
            self._delete_selected,
            color=t["accent_danger"],
            hover_bg=t["badge_retired_bg"],
        )
        ctk.CTkFrame(box, height=6, fg_color="transparent").pack()

    def _populate_print_menu(self, box: ctk.CTkFrame) -> None:
        t = self._theme
        lang = self._lang
        ctk.CTkLabel(
            box,
            text="الطباعة والتصدير" if lang == "ar" else "Print & Export Options",
            font=font_spec(lang, 12, "bold"),
            text_color=t["text_muted"],
            anchor="e" if lang == "ar" else "w",
        ).pack(fill="x", padx=14, pady=(12, 6))

        self._add_menu_action(box, tr(lang, "btn_print_a4"), "printer", self._print_a4, color=t["accent_primary"])
        self._add_menu_action(box, tr(lang, "btn_export_pdf"), "download", self._export_pdf)
        ctk.CTkFrame(box, height=1, fg_color=t["border_subtle"]).pack(fill="x", padx=12, pady=4)
        self._add_menu_action(box, tr(lang, "btn_export_xlsx"), "download", self._export_excel)
        self._add_menu_action(box, tr(lang, "btn_export_csv"), "download", self._export_csv)
        ctk.CTkFrame(box, height=6, fg_color="transparent").pack()

    def _populate_filter_popover(self, box: ctk.CTkFrame) -> None:
        t = self._theme
        lang = self._lang
        anchor = "e" if lang == "ar" else "w"
        justify = "right" if lang == "ar" else "left"
        all_lbl = tr(lang, "filter_all")

        hdr = ctk.CTkFrame(box, fg_color="transparent")
        hdr.pack(fill="x", padx=16, pady=(14, 8))
        ctk.CTkLabel(
            hdr,
            text="تصفية العتاد ونمط العرض" if lang == "ar" else "Filter Assets & View Mode",
            font=font_spec(lang, 16, "bold"),
            text_color=t["text_primary"],
        ).pack(side="right" if lang == "ar" else "left")

        ctk.CTkButton(
            hdr,
            text="✕",
            width=30,
            height=30,
            corner_radius=8,
            fg_color=t["bg_input"],
            hover_color=t["bg_card_hover"],
            text_color=t["text_secondary"],
            font=font_spec("en", 12, "bold"),
            command=self._close_popover,
        ).pack(side="left" if lang == "ar" else "right")

        make_hairline_divider(box, t, padx=14, pady=(0, 6))

        grid = ctk.CTkFrame(box, fg_color="transparent")
        grid.pack(fill="x", padx=14, pady=4)
        grid.grid_columnconfigure(0, weight=1, uniform="fp")
        grid.grid_columnconfigure(1, weight=1, uniform="fp")

        def field_label(r: int, c: int, txt: str) -> None:
            ctk.CTkLabel(
                grid,
                text=txt,
                font=font_spec(lang, 12, "bold"),
                text_color=t["text_secondary"],
                anchor=anchor,
            ).grid(row=r * 2, column=c, sticky="ew", padx=6, pady=(7, 2))

        field_label(0, 0, tr(lang, "col_serial"))
        serial_entry = ctk.CTkEntry(
            grid,
            textvariable=self._serial_var,
            placeholder_text=tr(lang, "search_serial_placeholder"),
            height=38,
            fg_color=t["bg_input"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            justify=justify,
            font=font_spec("en", 12),
        )
        serial_entry.grid(row=1, column=0, sticky="ew", padx=6)
        attach_focus_glow(serial_entry, t)

        field_label(0, 1, tr(lang, "filter_c12"))
        c12_entry = ctk.CTkEntry(
            grid,
            textvariable=self._c12_var,
            placeholder_text=tr(lang, "filter_c12"),
            height=38,
            fg_color=t["bg_input"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            justify=justify,
            font=font_spec("en", 12),
        )
        c12_entry.grid(row=1, column=1, sticky="ew", padx=6)
        attach_focus_glow(c12_entry, t)

        dtype_vals = [all_lbl, *dict.fromkeys([*DEVICE_TYPES, *self._filter_opts_cache.get("device_types", [])])]
        field_label(1, 0, tr(lang, "filter_device_type"))
        ctk.CTkOptionMenu(
            grid,
            values=dtype_vals,
            variable=self._dtype_var,
            height=38,
            fg_color=t["bg_input"],
            button_color=t["accent_primary"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12),
            command=lambda _v: self._on_filter_changed(),
        ).grid(row=3, column=0, sticky="ew", padx=6)

        status_opts = list(self._status_display_to_canon.keys())
        field_label(1, 1, tr(lang, "filter_status"))
        ctk.CTkOptionMenu(
            grid,
            values=status_opts,
            variable=self._status_var,
            height=38,
            fg_color=t["bg_input"],
            button_color=t["accent_primary"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12),
            command=lambda _v: self._on_filter_changed(),
        ).grid(row=3, column=1, sticky="ew", padx=6)

        field_label(2, 0, tr(lang, "filter_beneficiary"))
        ctk.CTkOptionMenu(
            grid,
            values=[all_lbl, *self._filter_opts_cache.get("beneficiaries", [])],
            variable=self._beneficiary_var,
            height=38,
            fg_color=t["bg_input"],
            button_color=t["accent_primary"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12),
            command=lambda _v: self._on_filter_changed(),
        ).grid(row=5, column=0, sticky="ew", padx=6)

        field_label(2, 1, tr(lang, "filter_designation"))
        ctk.CTkOptionMenu(
            grid,
            values=[all_lbl, *self._filter_opts_cache.get("designations", [])],
            variable=self._designation_var,
            height=38,
            fg_color=t["bg_input"],
            button_color=t["accent_primary"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12),
            command=lambda _v: self._on_filter_changed(),
        ).grid(row=5, column=1, sticky="ew", padx=6)

        field_label(3, 0, tr(lang, "filter_supplier"))
        ctk.CTkOptionMenu(
            grid,
            values=[all_lbl, *self._filter_opts_cache.get("suppliers", [])],
            variable=self._supplier_var,
            height=38,
            fg_color=t["bg_input"],
            button_color=t["accent_primary"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12),
            command=lambda _v: self._on_filter_changed(),
        ).grid(row=7, column=0, sticky="ew", padx=6)

        field_label(3, 1, "نمط العرض" if lang == "ar" else "View Mode")
        list_lbl = "قائمة" if lang == "ar" else "List"
        grid_lbl = "بطاقات" if lang == "ar" else "Grid"
        view_var = ctk.StringVar(value=list_lbl if self._view_mode == "list" else grid_lbl)
        ctk.CTkSegmentedButton(
            grid,
            values=[list_lbl, grid_lbl],
            variable=view_var,
            height=38,
            selected_color=t["accent_primary"],
            selected_hover_color=t["accent_primary_bright"],
            unselected_color=t["bg_input"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12, "bold"),
            command=lambda val: self._set_view_mode("list" if val == list_lbl else "grid"),
        ).grid(row=7, column=1, sticky="ew", padx=6)

        foot = ctk.CTkFrame(box, fg_color="transparent")
        foot.pack(fill="x", padx=16, pady=(14, 16))
        ctk.CTkButton(
            foot,
            text=tr(lang, "btn_reset_filters"),
            height=38,
            corner_radius=9,
            fg_color=t["bg_input"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_secondary"],
            font=font_spec(lang, 12, "bold"),
            command=self._reset_filters,
        ).pack(side="right" if lang == "ar" else "left", fill="x", expand=True, padx=4)

        ctk.CTkButton(
            foot,
            text="تطبيق وإغلاق" if lang == "ar" else "Done",
            height=38,
            corner_radius=9,
            fg_color=t["accent_primary"],
            hover_color=t["accent_primary_bright"],
            text_color=t["text_on_accent"],
            font=font_spec(lang, 12, "bold"),
            command=self._close_popover,
        ).pack(side="left" if lang == "ar" else "right", fill="x", expand=True, padx=4)

    # ------------------------------------------------------------------
    # Filtering, View Mode & Pagination
    # ------------------------------------------------------------------
    def _handle_add_click(self) -> None:
        self._close_popover()
        self.open_add_dialog()

    def _on_filter_changed(self) -> None:
        self._current_page = 1
        self._apply_filters()

    def _update_filter_badge(self) -> None:
        all_lbl = tr(self._lang, "filter_all")
        active = 0
        if self._serial_var.get().strip():
            active += 1
        if self._c12_var.get().strip():
            active += 1
        for v in (self._dtype_var, self._status_var, self._beneficiary_var, self._designation_var, self._supplier_var):
            if v.get() != all_lbl:
                active += 1

        t = self._theme
        if active > 0:
            self._btn_filter.configure(
                text=f"Filter ({active})  ▾",
                fg_color=t["accent_soft"],
                border_color=t["accent_primary"],
                text_color=t["accent_primary"],
                image=get_vector_icon("filter", t["accent_primary"], 17),
            )
        else:
            self._btn_filter.configure(
                text="Filter  ▾",
                fg_color=t["bg_input"],
                border_color=t["border_subtle"],
                text_color=t["text_primary"],
                image=get_vector_icon("filter", t["text_primary"], 17),
            )

    def _set_view_mode(self, mode: str) -> None:
        if mode == self._view_mode:
            return
        self._view_mode = mode
        if mode == "list":
            self._col_bar.pack(fill="x", padx=14, pady=(14, 4), before=self._scroll_area)
        else:
            self._col_bar.pack_forget()
        self._render_current_page()

    def _go_to_page(self, page: int) -> None:
        self._close_popover()
        self._current_page = max(1, page)
        self._render_current_page()

    def apply_external_search(self, query: str) -> None:
        self._serial_var.set(query)

    def refresh(self) -> None:
        all_lbl = tr(self._lang, "filter_all")
        opts = self._db.get_filter_options()
        self._filter_opts_cache = opts
        dtype_vals = [all_lbl, *dict.fromkeys([*DEVICE_TYPES, *opts.get("device_types", [])])]
        if self._dtype_var.get() not in dtype_vals:
            self._dtype_var.set(all_lbl)
        if self._beneficiary_var.get() not in [all_lbl, *opts["beneficiaries"]]:
            self._beneficiary_var.set(all_lbl)
        if self._designation_var.get() not in [all_lbl, *opts["designations"]]:
            self._designation_var.set(all_lbl)
        if self._supplier_var.get() not in [all_lbl, *opts["suppliers"]]:
            self._supplier_var.set(all_lbl)
        self._apply_filters()

    def _reset_filters(self) -> None:
        all_lbl = tr(self._lang, "filter_all")
        self._current_page = 1
        self._serial_var.set("")
        self._c12_var.set("")
        self._dtype_var.set(all_lbl)
        self._status_var.set(all_lbl)
        self._beneficiary_var.set(all_lbl)
        self._designation_var.set(all_lbl)
        self._supplier_var.set(all_lbl)
        self._apply_filters()

    def _apply_filters(self) -> None:
        all_lbl = tr(self._lang, "filter_all")
        dtype = "" if self._dtype_var.get() == all_lbl else self._dtype_var.get()
        status_canon = self._status_display_to_canon.get(self._status_var.get(), "")
        ben = "" if self._beneficiary_var.get() == all_lbl else self._beneficiary_var.get()
        des = "" if self._designation_var.get() == all_lbl else self._designation_var.get()
        sup = "" if self._supplier_var.get() == all_lbl else self._supplier_var.get()

        rows = self._db.list_assets(
            serial_query=self._serial_var.get(),
            c12_query=self._c12_var.get(),
            status_filter=status_canon,
            beneficiary_filter=ben,
            designation_filter=des,
            supplier_filter=sup,
            device_type_filter=dtype,
        )
        self._current_rows = rows
        self._count_pill.configure(text=str(len(rows)))
        self._update_filter_badge()

        if self._selected_asset_id is not None:
            match = next((r for r in rows if int(r["id"]) == self._selected_asset_id), None)
            if match is None:
                self._hide_inspector()
            elif self._inspector_visible:
                self._inspector.show_asset(match)

        self._render_current_page()

    def _render_current_page(self) -> None:
        for child in self._scroll_area.winfo_children():
            child.destroy()

        total_items = len(self._current_rows)
        total_pages = max(1, (total_items + PAGE_SIZE - 1) // PAGE_SIZE)
        self._current_page = max(1, min(self._current_page, total_pages))
        start = (self._current_page - 1) * PAGE_SIZE
        page_rows = self._current_rows[start : start + PAGE_SIZE]
        self._pagination.update_state(self._current_page, total_items, PAGE_SIZE)

        t = self._theme
        lang = self._lang
        if not page_rows:
            ctk.CTkLabel(
                self._scroll_area,
                text=tr(lang, "empty_assets"),
                font=font_spec(lang, 13),
                text_color=t["text_muted"],
            ).pack(pady=56)
            return

        if self._view_mode == "list":
            for idx, r in enumerate(page_rows):
                self._build_list_row(r, is_last=(idx == len(page_rows) - 1))
        else:
            self._build_grid_cards(page_rows)

    def _select_row(self, asset: Dict[str, Any]) -> None:
        self._close_popover()
        aid = int(asset["id"])
        self._selected_asset_id = aid
        if not self._inspector_visible:
            self._inspector_visible = True
            side = "left" if self._lang == "ar" else "right"
            pad = (0, 12) if self._lang == "ar" else (12, 0)
            self._inspector.pack(side=side, fill="y", padx=pad)
        self._inspector.show_asset(asset)
        self._render_current_page()

    def _hide_inspector(self) -> None:
        self._inspector_visible = False
        self._inspector.pack_forget()

    def _build_list_row(self, asset: Dict[str, Any], is_last: bool) -> None:
        t = self._theme
        lang = self._lang
        anchor = "e" if lang == "ar" else "w"
        aid = int(asset["id"])
        selected = aid == self._selected_asset_id
        dtype = str(asset.get("device_type") or DEFAULT_DEVICE_TYPE)

        row_bg = t["accent_soft"] if selected else "transparent"
        row_box = ctk.CTkFrame(
            self._scroll_area,
            fg_color=row_bg,
            corner_radius=11,
            border_width=1 if selected else 0,
            border_color=t["accent_primary"] if selected else t["border_subtle"],
            height=68,
        )
        row_box.pack(fill="x", pady=1)
        row_box.pack_propagate(False)

        def on_enter(_e: Any) -> None:
            if aid != self._selected_asset_id:
                row_box.configure(fg_color=t["bg_card_hover"])

        def on_leave(_e: Any) -> None:
            if aid != self._selected_asset_id:
                row_box.configure(fg_color="transparent")

        def on_click(_e: Any = None) -> None:
            self._select_row(asset)

        def on_dbl(_e: Any = None) -> None:
            self._close_popover()
            self._selected_asset_id = aid
            self._open_edit_selected()

        for c_i, (ckey, _ctitle, wt) in enumerate(self._list_col_specs):
            row_box.grid_columnconfigure(c_i, weight=wt)
            cell = ctk.CTkFrame(row_box, fg_color="transparent")
            cell.grid(row=0, column=c_i, sticky="nsew", padx=6, pady=6)

            if ckey == "id":
                ctk.CTkLabel(
                    cell,
                    text=f"#{aid}",
                    font=font_spec("en", 12, "bold"),
                    text_color=t["accent_primary"] if selected else t["text_muted"],
                ).pack(expand=True)
            elif ckey == "device":
                row_med = get_icon_medallion(
                    device_type_to_icon_name(dtype),
                    accent=t["accent_primary"],
                    bg_surface=t["accent_soft"] if selected else t["bg_card"],
                    size=36,
                    dark_mode=(t["mode"] == "dark"),
                )
                if row_med is not None:
                    ctk.CTkLabel(cell, text="", image=row_med, width=36, height=36).pack(
                        side="right" if lang == "ar" else "left",
                        padx=(0, 9) if lang == "en" else (9, 0),
                        pady=4,
                    )
                else:
                    badge = ctk.CTkFrame(cell, width=38, height=38, corner_radius=10, fg_color=t["accent_soft"])
                    badge.pack_propagate(False)
                    badge.pack(side="right" if lang == "ar" else "left", padx=(0, 8) if lang == "en" else (8, 0), pady=4)
                    ctk.CTkLabel(
                        badge,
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
            elif ckey == "dtype":
                ctk.CTkLabel(
                    cell,
                    text=dtype,
                    font=font_spec(lang, 11, "bold", text=dtype),
                    fg_color=t["bg_input"],
                    text_color=t["text_secondary"],
                    corner_radius=7,
                    padx=9,
                    pady=4,
                ).pack(expand=True)
            elif ckey == "beneficiary":
                ben = str(asset.get("beneficiary") or "").strip()
                if ben:
                    parts = ben.split()
                    AvatarBadge(
                        cell,
                        first_name=parts[0],
                        last_name=parts[1] if len(parts) > 1 else "",
                        username=ben,
                        avatar_data="preset:sapphire",
                        size=30,
                        bg_color=t["bg_card"],
                        border_color=t["border_subtle"],
                    ).pack(side="right" if lang == "ar" else "left", padx=(0, 7) if lang == "en" else (7, 0), pady=8)
                ctk.CTkLabel(
                    cell,
                    text=ben or "—",
                    font=font_spec(lang, 12, text=ben or "—"),
                    text_color=t["text_primary"] if ben else t["text_muted"],
                    anchor=anchor,
                ).pack(side="right" if lang == "ar" else "left", fill="x", expand=True)
            elif ckey == "supplier":
                sup = str(asset.get("supplier") or "").strip() or "—"
                ctk.CTkLabel(
                    cell,
                    text=sup,
                    font=font_spec(lang, 12, text=sup),
                    text_color=t["text_secondary"],
                ).pack(expand=True)
            elif ckey == "status":
                StatusPillBadge(cell, str(asset["status"]), t, lang).pack(expand=True)
            elif ckey == "receipt":
                rd = str(asset.get("receipt_date") or "").strip() or "—"
                ctk.CTkLabel(
                    cell,
                    text=rd,
                    font=font_spec("en", 12),
                    text_color=t["text_secondary"],
                ).pack(expand=True)
            elif ckey == "c12":
                c12 = str(asset.get("c12_voucher_no") or "").strip() or "—"
                ctk.CTkLabel(
                    cell,
                    text=c12,
                    font=font_spec("en", 12, "bold"),
                    text_color=t["text_primary"] if c12 != "—" else t["text_muted"],
                ).pack(expand=True)

            cell.bind("<Button-1>", on_click)
            cell.bind("<Double-1>", on_dbl)
            cell.bind("<Enter>", on_enter)
            cell.bind("<Leave>", on_leave)
            for sub in cell.winfo_children():
                sub.bind("<Button-1>", on_click)
                sub.bind("<Double-1>", on_dbl)
                sub.bind("<Enter>", on_enter)
                sub.bind("<Leave>", on_leave)

        row_box.bind("<Button-1>", on_click)
        row_box.bind("<Double-1>", on_dbl)
        row_box.bind("<Enter>", on_enter)
        row_box.bind("<Leave>", on_leave)
        set_hand_cursor(row_box, recursive=True)

        if not is_last:
            ctk.CTkFrame(self._scroll_area, height=1, fg_color=t["border_subtle"]).pack(fill="x", padx=6)

    def _build_grid_cards(self, page_rows: List[Dict[str, Any]]) -> None:
        t = self._theme
        lang = self._lang
        anchor = "e" if lang == "ar" else "w"
        w = int(self.winfo_width() or 1160)
        cols = 1 if w < 780 else (2 if w < 1180 else 3)

        grid_host = ctk.CTkFrame(self._scroll_area, fg_color="transparent")
        grid_host.pack(fill="both", expand=True, padx=4, pady=4)
        for c in range(cols):
            grid_host.grid_columnconfigure(c, weight=1, uniform="ag")

        dark_mode = t["mode"] == "dark"
        for idx, asset in enumerate(page_rows):
            aid = int(asset["id"])
            selected = aid == self._selected_asset_id
            dtype = str(asset.get("device_type") or DEFAULT_DEVICE_TYPE)

            card = ctk.CTkFrame(
                grid_host,
                fg_color=t["accent_soft"] if selected else t.get("bg_elevated", t["bg_input"]),
                corner_radius=13,
                border_width=2 if selected else 1,
                border_color=t["accent_primary"] if selected else t["border_subtle"],
            )
            card.grid(row=idx // cols, column=idx % cols, sticky="nsew", padx=6, pady=6)

            top = ctk.CTkFrame(card, fg_color="transparent")
            top.pack(fill="x", padx=14, pady=(14, 8))

            card_bg = t["accent_soft"] if selected else t.get("bg_elevated", t["bg_input"])
            card_med = get_icon_medallion(
                device_type_to_icon_name(dtype),
                accent=t["accent_primary"],
                bg_surface=card_bg,
                size=42,
                dark_mode=dark_mode,
            )
            if card_med is not None:
                ctk.CTkLabel(top, text="", image=card_med, width=42, height=42).pack(
                    side="right" if lang == "ar" else "left"
                )
            else:
                badge = ctk.CTkFrame(top, width=44, height=44, corner_radius=11, fg_color=t["bg_card"])
                badge.pack_propagate(False)
                badge.pack(side="right" if lang == "ar" else "left")
                ctk.CTkLabel(
                    badge,
                    text="",
                    image=get_vector_icon(device_type_to_icon_name(dtype), t["accent_primary"], 22),
                ).place(relx=0.5, rely=0.5, anchor="center")

            StatusPillBadge(top, str(asset["status"]), t, lang).pack(side="left" if lang == "ar" else "right")

            ctk.CTkLabel(
                card,
                text=str(asset["designation"]),
                font=font_spec(lang, 15, "bold", text=str(asset["designation"])),
                text_color=t["text_primary"],
                anchor=anchor,
                wraplength=280,
            ).pack(fill="x", padx=14)
            ctk.CTkLabel(
                card,
                text=f"#{aid}  ·  {asset['serial_number']}  ·  {dtype}",
                font=font_spec(lang, 12, text=dtype),
                text_color=t["text_secondary"],
                anchor=anchor,
            ).pack(fill="x", padx=14, pady=(2, 8))

            ben = str(asset.get("beneficiary") or "").strip() or "—"
            c12 = str(asset.get("c12_voucher_no") or "").strip() or "—"
            meta = f"{tr(lang, 'col_beneficiary')}: {ben}  ·  C12: {c12}"
            ctk.CTkLabel(
                card,
                text=meta,
                font=font_spec(lang, 12, text=meta),
                text_color=t["text_secondary"],
                anchor=anchor,
                wraplength=280,
            ).pack(fill="x", padx=14, pady=(0, 14))

            def _bind_card(w: Any, a_ref: Dict[str, Any] = asset, id_ref: int = aid, c_ref: Any = card, is_sel: bool = selected, base_bg: str = card_bg) -> None:
                def on_c(_e: Any = None) -> None:
                    self._select_row(a_ref)

                def on_d(_e: Any = None) -> None:
                    self._edit_by_id(id_ref)

                def on_in(_e: Any = None) -> None:
                    if not is_sel:
                        try:
                            c_ref.configure(fg_color=t["bg_card_hover"], border_color=t["accent_primary"])
                        except Exception:
                            pass

                def on_out(_e: Any = None) -> None:
                    if not is_sel:
                        try:
                            c_ref.configure(fg_color=base_bg, border_color=t["border_subtle"])
                        except Exception:
                            pass

                w.bind("<Button-1>", on_c, add="+")
                w.bind("<Double-1>", on_d, add="+")
                w.bind("<Enter>", on_in, add="+")
                w.bind("<Leave>", on_out, add="+")
                for sub in w.winfo_children():
                    _bind_card(sub, a_ref, id_ref, c_ref, is_sel, base_bg)

            _bind_card(card)
            set_hand_cursor(card, recursive=True)

    # ------------------------------------------------------------------
    # CRUD, History, Import & Restore, Print & Export
    # ------------------------------------------------------------------
    def _get_selected_asset_id(self) -> Optional[int]:
        return self._selected_asset_id

    def open_add_dialog(self) -> None:
        def submit(payload: Dict[str, str]) -> None:
            self._db.create_asset(**payload)
            self.refresh()
            self._on_data_changed()
            self._on_notify(
                "تمت إضافة العتاد بنجاح" if self._lang == "ar" else "Asset added successfully",
                "success",
            )

        def quick_add_ben(name: str) -> None:
            try:
                self._db.create_beneficiary(name=name)
            except Exception:
                pass
            self.refresh()

        AssetFormDialog(
            self.winfo_toplevel(),
            self._theme,
            self._lang,
            asset=None,
            on_submit=submit,
            beneficiary_options=self._db.get_beneficiary_names(),
            on_quick_add_beneficiary=quick_add_ben,
        )

    def _inspect_selected(self) -> None:
        aid = self._get_selected_asset_id()
        if aid is None:
            self._on_notify(
                "يرجى تحديد سجل أولاً" if self._lang == "ar" else "Please select an asset row first",
                "warning",
            )
            return
        asset = self._db.get_asset_by_id(aid)
        if asset:
            self._select_row(asset)

    def _open_edit_selected(self) -> None:
        aid = self._get_selected_asset_id()
        if aid is None:
            self._on_notify(
                "يرجى تحديد سجل أولاً" if self._lang == "ar" else "Please select an asset row first",
                "warning",
            )
            return
        self._edit_by_id(aid)

    def _edit_by_id(self, asset_id: int) -> None:
        asset = self._db.get_asset_by_id(asset_id)
        if not asset:
            return

        def submit(payload: Dict[str, str]) -> None:
            self._db.update_asset(asset_id=asset_id, **payload)
            self._selected_asset_id = asset_id
            self.refresh()
            self._on_data_changed()
            self._on_notify(
                "تم تحديث بيانات العتاد" if self._lang == "ar" else "Asset updated successfully",
                "success",
            )

        def quick_add_ben(name: str) -> None:
            try:
                self._db.create_beneficiary(name=name)
            except Exception:
                pass
            self.refresh()

        AssetFormDialog(
            self.winfo_toplevel(),
            self._theme,
            self._lang,
            asset=asset,
            on_submit=submit,
            beneficiary_options=self._db.get_beneficiary_names(),
            on_quick_add_beneficiary=quick_add_ben,
        )

    def _open_history_selected(self) -> None:
        aid = self._get_selected_asset_id()
        if aid is None:
            self._on_notify(
                "يرجى تحديد جهاز لعرض سجله" if self._lang == "ar" else "Please select a device first",
                "warning",
            )
            return
        self._history_by_id(aid)

    def _history_by_id(self, asset_id: int) -> None:
        history = self._db.get_asset_history(asset_id)
        AssetHistoryDialog(self.winfo_toplevel(), self._theme, self._lang, history)

    def _delete_selected(self) -> None:
        aid = self._get_selected_asset_id()
        if aid is None:
            self._on_notify(
                "يرجى تحديد سجل للحذف" if self._lang == "ar" else "Please select an asset row to delete",
                "warning",
            )
            return
        self._delete_by_id(aid)

    def _delete_by_id(self, asset_id: int) -> None:
        asset = self._db.get_asset_by_id(asset_id)
        if not asset:
            return

        msg = (
            f"هل أنت متأكد من حذف العتاد ذي الرقم التسلسلي ({asset['serial_number']})؟"
            if self._lang == "ar"
            else f"Delete asset with Serial Number ({asset['serial_number']})?"
        )
        dlg = ConfirmDialog(
            self.winfo_toplevel(),
            self._theme,
            self._lang,
            title="تأكيد الحذف" if self._lang == "ar" else "Confirm Deletion",
            message=msg,
        )
        self.wait_window(dlg)
        if dlg.confirmed:
            self._db.delete_asset(asset_id)
            if self._selected_asset_id == asset_id:
                self._selected_asset_id = None
                self._hide_inspector()
            self.refresh()
            self._on_data_changed()
            self._on_notify(
                "تم حذف السجل" if self._lang == "ar" else "Asset deleted",
                "info",
            )

    def _import_json(self) -> None:
        file_path = filedialog.askopenfilename(
            title="اختر ملف JSON" if self._lang == "ar" else "Select JSON File",
            filetypes=[("JSON Files", "*.json"), ("All Files", "*.*")],
        )
        if not file_path:
            return

        def resolve_duplicates(dup_count: int, sample_serials: List[str]) -> Optional[DuplicatePolicy]:
            dlg = DuplicatePolicyDialog(
                self.winfo_toplevel(),
                self._theme,
                self._lang,
                duplicate_count=dup_count,
                sample_serials=sample_serials,
            )
            self.wait_window(dlg)
            return dlg.choice

        try:
            summary = import_assets_from_json(
                self._db,
                Path(file_path),
                duplicate_resolver=resolve_duplicates,
            )
            self.refresh()
            self._on_data_changed()
            ImportSummaryDialog(self.winfo_toplevel(), self._theme, self._lang, summary)
        except Exception as exc:
            self._on_notify(f"Import failed: {exc}", "error")

    def _backup_db(self) -> None:
        folder = filedialog.askdirectory(
            title="اختر مجلد حفظ النسخة الاحتياطية" if self._lang == "ar" else "Select Backup Directory"
        )
        if not folder:
            return
        try:
            backup_file = self._db.backup_to_directory(Path(folder))
            self._on_notify(
                f"تم حفظ النسخة الاحتياطية: {backup_file.name}"
                if self._lang == "ar"
                else f"Database backup saved: {backup_file.name}",
                "success",
            )
        except Exception as exc:
            self._on_notify(f"Backup failed: {exc}", "error")

    def _restore_db(self) -> None:
        file_path = filedialog.askopenfilename(
            title="اختر ملف النسخة الاحتياطية (.db)" if self._lang == "ar" else "Select Database Backup (.db)",
            filetypes=[("SQLite Database", "*.db"), ("All Files", "*.*")],
        )
        if not file_path:
            return
        msg = (
            f"سيتم استبدال بيانات القاعدة الحالية بمحتوى الملف ({Path(file_path).name}). هل تريد المتابعة؟"
            if self._lang == "ar"
            else f"Replace current database contents with backup ({Path(file_path).name})?"
        )
        dlg = ConfirmDialog(
            self.winfo_toplevel(),
            self._theme,
            self._lang,
            title="تأكيد استعادة القاعدة" if self._lang == "ar" else "Confirm Database Restore",
            message=msg,
        )
        self.wait_window(dlg)
        if not dlg.confirmed:
            return
        try:
            self._db.restore_from_backup(Path(file_path))
            self._selected_asset_id = None
            self._hide_inspector()
            self.refresh()
            self._on_data_changed()
            self._on_notify(
                "تمت استعادة قاعدة البيانات بنجاح" if self._lang == "ar" else "Database restored successfully",
                "success",
            )
        except Exception as exc:
            self._on_notify(f"Restore failed: {exc}", "error")

    def _export_excel(self) -> None:
        if not self._current_rows:
            self._on_notify(
                "لا توجد بيانات للتصدير" if self._lang == "ar" else "No records to export",
                "warning",
            )
            return
        file_path = filedialog.asksaveasfilename(
            title="تصدير إلى Excel" if self._lang == "ar" else "Export to Excel",
            defaultextension=".xlsx",
            initialfile="it_assets_export.xlsx",
            filetypes=[("Excel Workbook", "*.xlsx")],
        )
        if not file_path:
            return
        try:
            out = export_assets_to_excel(self._current_rows, Path(file_path))
            self._on_notify(
                f"تم التصدير إلى {out.name}" if self._lang == "ar" else f"Exported to {out.name}",
                "success",
            )
        except Exception as exc:
            self._on_notify(f"Export failed: {exc}", "error")

    def _build_filter_summary(self) -> str:
        all_lbl = tr(self._lang, "filter_all")
        parts: List[str] = []
        if self._dtype_var.get() != all_lbl:
            parts.append(f"{tr(self._lang, 'filter_device_type')}: {self._dtype_var.get()}")
        if self._status_var.get() != all_lbl:
            parts.append(f"{tr(self._lang, 'filter_status')}: {self._status_var.get()}")
        if self._beneficiary_var.get() != all_lbl:
            parts.append(f"{tr(self._lang, 'filter_beneficiary')}: {self._beneficiary_var.get()}")
        if self._designation_var.get() != all_lbl:
            parts.append(f"{tr(self._lang, 'filter_designation')}: {self._designation_var.get()}")
        if self._supplier_var.get() != all_lbl:
            parts.append(f"{tr(self._lang, 'filter_supplier')}: {self._supplier_var.get()}")
        return " | ".join(parts)

    def _export_pdf(self) -> None:
        if not self._current_rows:
            self._on_notify(
                "لا توجد بيانات للتصدير" if self._lang == "ar" else "No records to export",
                "warning",
            )
            return
        file_path = filedialog.asksaveasfilename(
            title="حفظ بصيغة PDF (A4 عرضي)" if self._lang == "ar" else "Export A4 Landscape PDF",
            defaultextension=".pdf",
            initialfile="it_assets_a4_landscape.pdf",
            filetypes=[("PDF Document", "*.pdf")],
        )
        if not file_path:
            return
        try:
            out = export_assets_to_pdf(
                self._current_rows,
                Path(file_path),
                lang=self._lang,
                filter_summary=self._build_filter_summary(),
            )
            self._on_notify(
                f"تم حفظ PDF بنجاح: {out.name}" if self._lang == "ar" else f"Saved PDF: {out.name}",
                "success",
            )
        except Exception as exc:
            self._on_notify(f"PDF export failed: {exc}", "error")

    def _print_a4(self) -> None:
        if not self._current_rows:
            self._on_notify(
                "لا توجد بيانات للطباعة" if self._lang == "ar" else "No records to print",
                "warning",
            )
            return
        try:
            print_assets_a4_landscape(
                self._current_rows,
                lang=self._lang,
                filter_summary=self._build_filter_summary(),
            )
            self._on_notify(
                "تم تجهيز القائمة للطباعة بحجم A4 عرضي"
                if self._lang == "ar"
                else "Sent A4 Landscape list to print",
                "success",
            )
        except Exception as exc:
            self._on_notify(f"Print failed: {exc}", "error")

    def _export_csv(self) -> None:
        if not self._current_rows:
            self._on_notify(
                "لا توجد بيانات للتصدير" if self._lang == "ar" else "No records to export",
                "warning",
            )
            return
        file_path = filedialog.asksaveasfilename(
            title="تصدير إلى CSV" if self._lang == "ar" else "Export to CSV",
            defaultextension=".csv",
            initialfile="it_assets_export.csv",
            filetypes=[("CSV File", "*.csv")],
        )
        if not file_path:
            return
        try:
            out = export_assets_to_csv(self._current_rows, Path(file_path))
            self._on_notify(
                f"تم التصدير إلى {out.name}" if self._lang == "ar" else f"Exported to {out.name}",
                "success",
            )
        except Exception as exc:
            self._on_notify(f"Export failed: {exc}", "error")

    def destroy(self) -> None:
        self._close_popover()
        if self._resize_after_id is not None:
            try:
                self.after_cancel(self._resize_after_id)
            except Exception:
                pass
            self._resize_after_id = None
        super().destroy()
