"""Excel-grade Assets Registry View with Responsive Office Command Bar, Inline Filters, 9-Column Grid & Keyboard Nav."""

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
from .icons import device_type_to_icon_name, get_vector_icon
from .widgets import (
    AssetFormDialog,
    AssetHistoryDialog,
    ConfirmDialog,
    DeviceQuickInspector,
    DuplicatePolicyDialog,
    ExcelGridHeader,
    ExcelSearchBox,
    ImportSummaryDialog,
    PaginationBar,
    StatusPillBadge,
    TableKeyboardNavigator,
    attach_focus_glow,
    build_excel_row_frame,
    make_ribbon_button,
    make_vertical_divider,
    set_hand_cursor,
)

PAGE_SIZE = 20


class AssetsView(ctk.CTkFrame):
    """Enterprise Excel-grade Assets Registry preserving all 9 asset fields, exports, and keyboard navigation."""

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
        super().__init__(master, fg_color=theme["bg_surface"], corner_radius=0)
        self._db = db
        self._breathing = breathing
        self._theme = theme
        self._lang = lang
        self._on_notify = on_notify
        self._on_data_changed = on_data_changed

        self._current_rows: List[Dict[str, Any]] = []
        self._page_rows: List[Dict[str, Any]] = []
        self._selected_asset_id: Optional[int] = None
        self._view_mode: str = "list"
        self._current_page: int = 1
        self._inspector_visible: bool = False
        self._sort_col: str = "id"
        self._sort_desc: bool = True
        self._resize_after_id: Optional[str] = None
        self._ribbon_wrapped: Optional[bool] = None

        all_lbl = tr(lang, "filter_all")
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

        self._c12_var.trace_add("write", lambda *_: self._on_filter_changed())

        self._build_ui()
        self._nav = TableKeyboardNavigator(
            self,
            get_ids=lambda: [int(r["id"]) for r in self._page_rows],
            get_selected_id=lambda: self._selected_asset_id,
            on_select=self._select_asset_id,
            on_activate=self._edit_by_id,
            on_delete=self._delete_by_id,
        )
        self.bind("<Configure>", self._on_configure)
        self.refresh()

    def _build_ui(self) -> None:
        t = self._theme
        lang = self._lang
        brand_side = "right" if lang == "ar" else "left"
        ctrl_side = "left" if lang == "ar" else "right"
        anchor = "e" if lang == "ar" else "w"
        justify = "right" if lang == "ar" else "left"
        all_lbl = tr(lang, "filter_all")

        # ------------------------------------------------------------------
        # 1. Responsive Office Command Bar / Ribbon (auto-wraps cleanly when narrow)
        # ------------------------------------------------------------------
        self._ribbon_bar = ctk.CTkFrame(
            self,
            fg_color=t.get("bg_toolbar", t["bg_chrome"]),
            corner_radius=0,
        )
        self._ribbon_bar.pack(fill="x")

        self._ribbon_top = ctk.CTkFrame(self._ribbon_bar, fg_color="transparent")
        self._ribbon_top.pack(fill="x", padx=14, pady=(8, 6))
        setattr(self._ribbon_top, "_snsi_rtl", lang == "ar")

        self._ribbon_left = ctk.CTkFrame(self._ribbon_top, fg_color="transparent")
        self._ribbon_left.pack(side=brand_side, fill="x", expand=True)
        setattr(self._ribbon_left, "_snsi_rtl", lang == "ar")

        self._grp_primary = ctk.CTkFrame(self._ribbon_left, fg_color="transparent")
        setattr(self._grp_primary, "_snsi_rtl", lang == "ar")
        make_ribbon_button(self._grp_primary, t, lang, tr(lang, "cmd_add"), "plus", self.open_add_dialog, primary=True, pack_side=brand_side)
        make_ribbon_button(self._grp_primary, t, lang, tr(lang, "cmd_edit"), "edit", self._open_edit_selected, pack_side=brand_side)
        make_ribbon_button(self._grp_primary, t, lang, tr(lang, "cmd_delete"), "trash", self._delete_selected, danger=True, pack_side=brand_side)
        make_ribbon_button(self._grp_primary, t, lang, tr(lang, "cmd_history"), "history", self._open_history_selected, pack_side=brand_side)

        self._ribbon_div1 = ctk.CTkFrame(self._ribbon_left, width=1, fg_color=t["border_subtle"], corner_radius=0)

        self._grp_exports = ctk.CTkFrame(self._ribbon_left, fg_color="transparent")
        setattr(self._grp_exports, "_snsi_rtl", lang == "ar")
        make_ribbon_button(self._grp_exports, t, lang, tr(lang, "cmd_import_json"), "upload", self._import_json, pack_side=brand_side)
        make_ribbon_button(self._grp_exports, t, lang, tr(lang, "cmd_export_excel"), "download", self._export_excel, pack_side=brand_side)
        make_ribbon_button(self._grp_exports, t, lang, tr(lang, "cmd_export_csv"), "download", self._export_csv, pack_side=brand_side)
        make_ribbon_button(self._grp_exports, t, lang, tr(lang, "cmd_export_pdf"), "download", self._export_pdf, pack_side=brand_side)
        make_ribbon_button(self._grp_exports, t, lang, tr(lang, "cmd_print_a4"), "printer", self._print_a4, pack_side=brand_side)

        self._ribbon_div2 = ctk.CTkFrame(self._ribbon_left, width=1, fg_color=t["border_subtle"], corner_radius=0)

        self._grp_db = ctk.CTkFrame(self._ribbon_left, fg_color="transparent")
        setattr(self._grp_db, "_snsi_rtl", lang == "ar")
        make_ribbon_button(self._grp_db, t, lang, tr(lang, "cmd_backup_db"), "download", self._backup_db, pack_side=brand_side)
        make_ribbon_button(self._grp_db, t, lang, tr(lang, "cmd_restore_db"), "restore", self._restore_db, pack_side=brand_side)

        # Secondary ribbon row used only when viewport width < 1440px
        self._ribbon_row2 = ctk.CTkFrame(self._ribbon_bar, fg_color="transparent")
        setattr(self._ribbon_row2, "_snsi_rtl", lang == "ar")

        # Right/Left Cluster: Live Count & List/Cards Switcher
        self._ribbon_right = ctk.CTkFrame(self._ribbon_top, fg_color="transparent")
        self._ribbon_right.pack(side=ctrl_side, padx=(8, 0) if lang == "en" else (0, 8))

        list_lbl = "جدول" if lang == "ar" else "Grid"
        cards_lbl = "بطاقات" if lang == "ar" else "Cards"
        self._view_mode_var = ctk.StringVar(value=list_lbl)
        ctk.CTkSegmentedButton(
            self._ribbon_right,
            values=[list_lbl, cards_lbl],
            variable=self._view_mode_var,
            height=30,
            corner_radius=4,
            selected_color=t["accent_primary"],
            selected_hover_color=t["accent_primary_bright"],
            unselected_color=t["bg_surface"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12, "bold"),
            command=lambda val: self._set_view_mode("list" if val == list_lbl else "grid"),
        ).pack(side=ctrl_side, padx=(6, 0) if lang == "en" else (0, 6))

        self._count_badge = ctk.CTkLabel(
            self._ribbon_right,
            text="0",
            font=font_spec("en", 12, "bold"),
            text_color=t["accent_primary"],
            fg_color=t["accent_soft"],
            corner_radius=4,
            height=30,
            padx=10,
        )
        self._count_badge.pack(side=ctrl_side, padx=4)

        self._layout_ribbon(force_wide=True)

        ctk.CTkFrame(self, height=1, fg_color=t["border_subtle"], corner_radius=0).pack(fill="x")

        # ------------------------------------------------------------------
        # 2. Compact Inline Filter & Search Strip
        # ------------------------------------------------------------------
        filter_strip = ctk.CTkFrame(self, fg_color=t["bg_surface"], corner_radius=0)
        filter_strip.pack(fill="x")

        flt_row = ctk.CTkFrame(filter_strip, fg_color="transparent")
        flt_row.pack(fill="x", padx=14, pady=8)

        self._search_box = ExcelSearchBox(
            flt_row,
            theme=t,
            lang=lang,
            placeholder=tr(lang, "search_serial_placeholder"),
            width=260,
            height=34,
            on_change=self._on_filter_changed,
        )
        self._search_box.pack(side=brand_side, padx=(0, 6) if lang == "en" else (6, 0))
        self._search_var = self._search_box.var

        c12_entry = ctk.CTkEntry(
            flt_row,
            textvariable=self._c12_var,
            placeholder_text=tr(lang, "filter_c12"),
            height=34,
            width=128,
            corner_radius=4,
            fg_color=t["bg_input"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            justify=justify,
            font=font_spec(lang, 12),
        )
        c12_entry.pack(side=brand_side, padx=3)
        attach_focus_glow(c12_entry, t)

        def make_filter_menu(var: ctk.StringVar, values: List[str], width: int) -> ctk.CTkOptionMenu:
            menu = ctk.CTkOptionMenu(
                flt_row,
                values=values,
                variable=var,
                height=34,
                width=width,
                corner_radius=4,
                fg_color=t.get("bg_toolbar", t["bg_chrome"]),
                button_color=t.get("bg_header", t["bg_chrome"]),
                button_hover_color=t["bg_card_hover"],
                text_color=t["text_primary"],
                font=font_spec(lang, 12),
                command=lambda _v: self._on_filter_changed(),
            )
            menu.pack(side=brand_side, padx=3)
            return menu

        self._dtype_menu = make_filter_menu(self._dtype_var, [all_lbl, *DEVICE_TYPES], 130)
        self._status_menu = make_filter_menu(self._status_var, list(self._status_display_to_canon.keys()), 140)
        self._ben_menu = make_filter_menu(self._beneficiary_var, [all_lbl], 130)
        self._des_menu = make_filter_menu(self._designation_var, [all_lbl], 130)
        self._sup_menu = make_filter_menu(self._supplier_var, [all_lbl], 122)

        ctk.CTkButton(
            flt_row,
            text=tr(lang, "btn_reset_filters"),
            height=34,
            corner_radius=4,
            fg_color="transparent",
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_secondary"],
            font=font_spec(lang, 12, "bold"),
            command=self._reset_filters,
        ).pack(side=ctrl_side, padx=2)

        ctk.CTkFrame(self, height=1, fg_color=t.get("bg_gridline", t["border_subtle"]), corner_radius=0).pack(fill="x")

        # ------------------------------------------------------------------
        # 3. Excel-Grade 9-Column Data Grid + Optional Quick Inspector
        # ------------------------------------------------------------------
        self._body_split = ctk.CTkFrame(self, fg_color="transparent", corner_radius=0)
        self._body_split.pack(fill="both", expand=True)

        self._table_panel = ctk.CTkFrame(self._body_split, fg_color=t["bg_surface"], corner_radius=0)
        self._table_panel.pack(side=brand_side, fill="both", expand=True)

        # All 9 exact required asset columns
        col_specs = [
            ("id", tr(lang, "col_id"), 1, "center"),
            ("serial_number", tr(lang, "col_serial"), 3, anchor),
            ("designation", tr(lang, "col_designation"), 3, anchor),
            ("device_type", tr(lang, "col_device_type"), 2, "center"),
            ("beneficiary", tr(lang, "col_beneficiary"), 2, anchor),
            ("supplier", tr(lang, "col_supplier"), 2, "center"),
            ("status", tr(lang, "col_status"), 2, "center"),
            ("receipt_date", tr(lang, "col_receipt_date"), 2, "center"),
            ("c12_voucher_no", tr(lang, "col_c12"), 2, "center"),
        ]
        if lang == "ar":
            col_specs = list(reversed(col_specs))
        self._col_specs = col_specs

        self._col_bar = ExcelGridHeader(
            self._table_panel,
            theme=t,
            lang=lang,
            col_specs=col_specs,
            uniform_key="excel_cols",
            sort_col=self._sort_col,
            sort_desc=self._sort_desc,
            on_sort=self._toggle_sort,
            height=38,
        )
        self._col_bar.pack(fill="x")

        self._scroll_area = ctk.CTkScrollableFrame(
            self._table_panel,
            fg_color=t["bg_surface"],
            corner_radius=0,
        )
        self._scroll_area.pack(fill="both", expand=True)

        ctk.CTkFrame(self._table_panel, height=1, fg_color=t["border_subtle"], corner_radius=0).pack(fill="x")
        self._pagination = PaginationBar(self._table_panel, t, lang, on_page_change=self._go_to_page)
        self._pagination.pack(fill="x", padx=12, pady=4)

        self._inspector = DeviceQuickInspector(
            self._body_split,
            theme=t,
            lang=lang,
            on_edit=self._edit_by_id,
            on_history=self._history_by_id,
            on_delete=self._delete_by_id,
            on_close=self._hide_inspector,
        )

    def _layout_ribbon(self, force_wide: Optional[bool] = None) -> None:
        w = int(self.winfo_width() or 1500)
        wrap = (False if force_wide else (w < 1440))
        if wrap == self._ribbon_wrapped:
            return
        self._ribbon_wrapped = wrap
        brand_side = "right" if self._lang == "ar" else "left"

        for widget in (self._grp_primary, self._ribbon_div1, self._grp_exports, self._ribbon_div2, self._grp_db):
            widget.pack_forget()

        if wrap:
            self._ribbon_row2.pack(fill="x", padx=14, pady=(0, 8))
            self._grp_primary.pack(in_=self._ribbon_left, side=brand_side)
            self._ribbon_div1.pack(in_=self._ribbon_left, side=brand_side, fill="y", padx=8, pady=4)
            self._grp_db.pack(in_=self._ribbon_left, side=brand_side)
            self._grp_exports.pack(in_=self._ribbon_row2, side=brand_side)
        else:
            self._ribbon_row2.pack_forget()
            self._grp_primary.pack(in_=self._ribbon_left, side=brand_side)
            self._ribbon_div1.pack(in_=self._ribbon_left, side=brand_side, fill="y", padx=8, pady=4)
            self._grp_exports.pack(in_=self._ribbon_left, side=brand_side)
            self._ribbon_div2.pack(in_=self._ribbon_left, side=brand_side, fill="y", padx=8, pady=4)
            self._grp_db.pack(in_=self._ribbon_left, side=brand_side)

    def _toggle_sort(self, col_key: str) -> None:
        if self._sort_col == col_key:
            self._sort_desc = not self._sort_desc
        else:
            self._sort_col = col_key
            self._sort_desc = False
        self._col_bar.update_sort_indicators(self._sort_col, self._sort_desc)
        self._apply_sort()
        self._current_page = 1
        self._render_current_page()

    def _apply_sort(self) -> None:
        key = self._sort_col
        if key == "id":
            self._current_rows.sort(key=lambda r: int(r.get("id") or 0), reverse=self._sort_desc)
        else:
            self._current_rows.sort(key=lambda r: str(r.get(key) or "").lower(), reverse=self._sort_desc)

    def focus_search(self) -> None:
        self._search_box.focus_search()

    def _on_configure(self, event: Any) -> None:
        if event.widget is not self:
            return
        if self._resize_after_id is not None:
            try:
                self.after_cancel(self._resize_after_id)
            except Exception:
                pass
        self._resize_after_id = self.after(90, self._handle_resize)

    def _handle_resize(self) -> None:
        self._resize_after_id = None
        self._layout_ribbon()
        if self._view_mode == "grid" and self._current_rows:
            self._render_current_page()

    # ------------------------------------------------------------------
    # Filtering, View Mode & Pagination
    # ------------------------------------------------------------------
    def _on_filter_changed(self) -> None:
        self._current_page = 1
        self._apply_filters()

    def _set_view_mode(self, mode: str) -> None:
        if mode == self._view_mode:
            return
        self._view_mode = mode
        if mode == "list":
            self._col_bar.pack(fill="x", before=self._scroll_area)
        else:
            self._col_bar.pack_forget()
        self._render_current_page()

    def _go_to_page(self, page: int) -> None:
        self._current_page = max(1, page)
        self._render_current_page()

    def apply_external_search(self, query: str) -> None:
        self._search_var.set(query)

    def refresh(self) -> None:
        all_lbl = tr(self._lang, "filter_all")
        opts = self._db.get_filter_options()
        self._filter_opts_cache = opts

        dtype_vals = [all_lbl, *dict.fromkeys([*DEVICE_TYPES, *opts.get("device_types", [])])]
        ben_vals = [all_lbl, *opts.get("beneficiaries", [])]
        des_vals = [all_lbl, *opts.get("designations", [])]
        sup_vals = [all_lbl, *opts.get("suppliers", [])]

        self._dtype_menu.configure(values=dtype_vals)
        self._ben_menu.configure(values=ben_vals)
        self._des_menu.configure(values=des_vals)
        self._sup_menu.configure(values=sup_vals)

        if self._dtype_var.get() not in dtype_vals:
            self._dtype_var.set(all_lbl)
        if self._beneficiary_var.get() not in ben_vals:
            self._beneficiary_var.set(all_lbl)
        if self._designation_var.get() not in des_vals:
            self._designation_var.set(all_lbl)
        if self._supplier_var.get() not in sup_vals:
            self._supplier_var.set(all_lbl)
        self._apply_filters()

    def _reset_filters(self) -> None:
        all_lbl = tr(self._lang, "filter_all")
        self._current_page = 1
        self._search_var.set("")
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
            quick_search=self._search_var.get(),
            c12_query=self._c12_var.get(),
            status_filter=status_canon,
            beneficiary_filter=ben,
            designation_filter=des,
            supplier_filter=sup,
            device_type_filter=dtype,
        )
        self._current_rows = rows
        self._apply_sort()

        cnt_suffix = "سجل" if self._lang == "ar" else "records"
        self._count_badge.configure(text=f"{len(rows)} {cnt_suffix}")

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
        self._page_rows = page_rows
        self._pagination.update_state(self._current_page, total_items, PAGE_SIZE)

        t = self._theme
        lang = self._lang
        if not page_rows:
            ctk.CTkLabel(
                self._scroll_area,
                text=tr(lang, "empty_assets"),
                font=font_spec(lang, 13),
                text_color=t["text_muted"],
            ).pack(pady=48)
            return

        if self._view_mode == "list":
            for idx, r in enumerate(page_rows):
                self._build_excel_row(r, row_idx=idx)
        else:
            self._build_grid_cards(page_rows)

    def _select_asset_id(self, aid: int) -> None:
        asset = next((r for r in self._page_rows if int(r["id"]) == aid), None)
        if asset is not None:
            self._select_row(asset, open_inspector=self._inspector_visible)

    def _select_row(self, asset: Dict[str, Any], open_inspector: bool = True) -> None:
        aid = int(asset["id"])
        self._selected_asset_id = aid
        if open_inspector and not self._inspector_visible:
            self._inspector_visible = True
            side = "left" if self._lang == "ar" else "right"
            self._inspector.pack(side=side, fill="y")
        if self._inspector_visible:
            self._inspector.show_asset(asset)
        self._render_current_page()
        try:
            self._table_panel.focus_set()
        except Exception:
            pass

    def _hide_inspector(self) -> None:
        self._inspector_visible = False
        self._inspector.pack_forget()

    def _build_excel_row(self, asset: Dict[str, Any], row_idx: int) -> None:
        """Build a crisp 38px Excel-grade row with horizontal AND vertical 1px gridlines."""
        t = self._theme
        lang = self._lang
        anchor = "e" if lang == "ar" else "w"
        aid = int(asset["id"])
        selected = aid == self._selected_asset_id
        dtype = str(asset.get("device_type") or DEFAULT_DEVICE_TYPE)

        _row_box, cells, finalize = build_excel_row_frame(
            self._scroll_area,
            theme=t,
            lang=lang,
            col_specs=self._col_specs,
            uniform_key="excel_cols",
            row_idx=row_idx,
            selected=selected,
            height=38,
            on_click=lambda a=asset: self._select_row(a, open_inspector=True),
            on_dbl=lambda i=aid: self._edit_by_id(i),
        )

        ctk.CTkLabel(
            cells["id"],
            text=str(aid),
            font=font_spec("en", 13, "bold" if selected else "normal"),
            text_color=t["accent_primary"] if selected else t["text_secondary"],
            anchor="center",
        ).pack(fill="both", expand=True, padx=4)

        ctk.CTkLabel(
            cells["serial_number"],
            text=str(asset["serial_number"]),
            font=font_spec("en", 13, "bold" if selected else "normal"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="both", expand=True, padx=8)

        des = str(asset["designation"])
        ctk.CTkLabel(
            cells["designation"],
            text=des,
            font=font_spec(lang, 13, "bold" if selected else "normal", text=des),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="both", expand=True, padx=8)

        ctk.CTkLabel(
            cells["device_type"],
            text=dtype,
            image=get_vector_icon(device_type_to_icon_name(dtype), t["accent_primary"], 15),
            compound="right" if lang == "ar" else "left",
            font=font_spec(lang, 13, text=dtype),
            text_color=t["text_primary"],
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

        sup = str(asset.get("supplier") or "").strip() or "—"
        ctk.CTkLabel(
            cells["supplier"],
            text=sup,
            font=font_spec(lang, 13, text=sup),
            text_color=t["text_secondary"] if sup != "—" else t["text_muted"],
            anchor="center",
        ).pack(fill="both", expand=True, padx=6)

        StatusPillBadge(cells["status"], str(asset["status"]), t, lang).pack(expand=True, pady=2)

        rd = str(asset.get("receipt_date") or "").strip() or "—"
        ctk.CTkLabel(
            cells["receipt_date"],
            text=rd,
            font=font_spec("en", 13),
            text_color=t["text_secondary"] if rd != "—" else t["text_muted"],
            anchor="center",
        ).pack(fill="both", expand=True, padx=4)

        c12 = str(asset.get("c12_voucher_no") or "").strip() or "—"
        ctk.CTkLabel(
            cells["c12_voucher_no"],
            text=c12,
            font=font_spec("en", 13, "bold" if c12 != "—" else "normal"),
            text_color=t["text_primary"] if c12 != "—" else t["text_muted"],
            anchor="center",
        ).pack(fill="both", expand=True, padx=4)

        finalize()

    def _build_grid_cards(self, page_rows: List[Dict[str, Any]]) -> None:
        t = self._theme
        lang = self._lang
        anchor = "e" if lang == "ar" else "w"
        w = int(self.winfo_width() or 1160)
        cols = 1 if w < 780 else (2 if w < 1180 else 3)

        grid_host = ctk.CTkFrame(self._scroll_area, fg_color="transparent")
        grid_host.pack(fill="both", expand=True, padx=12, pady=10)
        for c in range(cols):
            grid_host.grid_columnconfigure(c, weight=1, uniform="ag")

        for idx, asset in enumerate(page_rows):
            aid = int(asset["id"])
            selected = aid == self._selected_asset_id
            dtype = str(asset.get("device_type") or DEFAULT_DEVICE_TYPE)

            card = ctk.CTkFrame(
                grid_host,
                fg_color=t.get("bg_row_selected", t["accent_soft"]) if selected else t["bg_surface"],
                corner_radius=6,
                border_width=2 if selected else 1,
                border_color=t["accent_primary"] if selected else t["border_subtle"],
            )
            card.grid(row=idx // cols, column=idx % cols, sticky="nsew", padx=6, pady=6)

            top = ctk.CTkFrame(card, fg_color="transparent")
            top.pack(fill="x", padx=14, pady=(12, 6))

            ctk.CTkLabel(
                top,
                text="",
                image=get_vector_icon(device_type_to_icon_name(dtype), t["accent_primary"], 20),
            ).pack(side="right" if lang == "ar" else "left")

            StatusPillBadge(top, str(asset["status"]), t, lang).pack(side="left" if lang == "ar" else "right")

            ctk.CTkLabel(
                card,
                text=str(asset["designation"]),
                font=font_spec(lang, 14, "bold", text=str(asset["designation"])),
                text_color=t["text_primary"],
                anchor=anchor,
                wraplength=290,
            ).pack(fill="x", padx=14)
            ctk.CTkLabel(
                card,
                text=f"#{aid} · {asset['serial_number']} · {dtype}",
                font=font_spec(lang, 12, text=dtype),
                text_color=t["text_secondary"],
                anchor=anchor,
            ).pack(fill="x", padx=14, pady=(3, 6))

            ben = str(asset.get("beneficiary") or "").strip() or "—"
            c12 = str(asset.get("c12_voucher_no") or "").strip() or "—"
            meta = f"{tr(lang, 'col_beneficiary')}: {ben} · C12: {c12}"
            ctk.CTkLabel(
                card,
                text=meta,
                font=font_spec(lang, 12, text=meta),
                text_color=t["text_secondary"],
                anchor=anchor,
                wraplength=290,
            ).pack(fill="x", padx=14, pady=(0, 12))

            def _bind_card(w_ref: Any, a_ref: Dict[str, Any] = asset, id_ref: int = aid) -> None:
                w_ref.bind("<Button-1>", lambda _e, a=a_ref: self._select_row(a, open_inspector=True), add="+")
                w_ref.bind("<Double-1>", lambda _e, i=id_ref: self._edit_by_id(i), add="+")
                for sub in w_ref.winfo_children():
                    _bind_card(sub, a_ref, id_ref)

            _bind_card(card)
            set_hand_cursor(card, recursive=True)

    # ------------------------------------------------------------------
    # CRUD, History, Import & Restore, Print & Export
    # ------------------------------------------------------------------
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

    def _open_edit_selected(self) -> None:
        if self._selected_asset_id is None:
            self._on_notify(
                "يرجى تحديد سجل من الجدول أولاً" if self._lang == "ar" else "Please select an asset row first",
                "warning",
            )
            return
        self._edit_by_id(self._selected_asset_id)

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
        if self._selected_asset_id is None:
            self._on_notify(
                "يرجى تحديد جهاز لعرض سجله" if self._lang == "ar" else "Please select a device first",
                "warning",
            )
            return
        self._history_by_id(self._selected_asset_id)

    def _history_by_id(self, asset_id: int) -> None:
        history = self._db.get_asset_history(asset_id)
        AssetHistoryDialog(self.winfo_toplevel(), self._theme, self._lang, history)

    def _delete_selected(self) -> None:
        if self._selected_asset_id is None:
            self._on_notify(
                "يرجى تحديد سجل للحذف" if self._lang == "ar" else "Please select an asset row to delete",
                "warning",
            )
            return
        self._delete_by_id(self._selected_asset_id)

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
        if self._resize_after_id is not None:
            try:
                self.after_cancel(self._resize_after_id)
            except Exception:
                pass
            self._resize_after_id = None
        super().destroy()
