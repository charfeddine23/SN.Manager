"""Excel-grade Beneficiaries Management View using shared Fluent ribbon, grid, and keyboard nav."""

from __future__ import annotations

from typing import Any, Callable, Dict, List, Optional

import customtkinter as ctk

from ..breathing import BreathingCoordinator
from ..config import font_spec, tr
from ..database import DatabaseManager
from .widgets import (
    BeneficiaryFormDialog,
    ConfirmDialog,
    ExcelGridHeader,
    ExcelSearchBox,
    PaginationBar,
    TableKeyboardNavigator,
    build_excel_row_frame,
    make_ribbon_button,
    make_vertical_divider,
)

PAGE_SIZE = 20


class BeneficiariesView(ctk.CTkFrame):
    """Manage beneficiaries in a Microsoft Excel-style grid with Office Command Bar and keyboard nav."""

    def __init__(
        self,
        master: Any,
        db: DatabaseManager,
        breathing: BreathingCoordinator,
        theme: Dict[str, str],
        lang: str,
        on_notify: Callable[[str, str], None],
    ) -> None:
        super().__init__(master, fg_color=theme["bg_surface"], corner_radius=0)
        self._db = db
        self._breathing = breathing
        self._theme = theme
        self._lang = lang
        self._on_notify = on_notify
        self._rows: List[Dict[str, Any]] = []
        self._page_rows: List[Dict[str, Any]] = []
        self._rows_by_id: Dict[int, Dict[str, Any]] = {}
        self._selected_id: Optional[int] = None
        self._current_page: int = 1
        self._sort_col: str = "id"
        self._sort_desc: bool = True

        self._build_ui()
        self._nav = TableKeyboardNavigator(
            self,
            get_ids=lambda: [int(r["id"]) for r in self._page_rows],
            get_selected_id=lambda: self._selected_id,
            on_select=self._select_row,
            on_activate=self._edit_by_id,
            on_delete=self._delete_by_id,
        )
        self.refresh()

    def _build_ui(self) -> None:
        t = self._theme
        lang = self._lang
        brand_side = "right" if lang == "ar" else "left"
        ctrl_side = "left" if lang == "ar" else "right"
        anchor = "e" if lang == "ar" else "w"

        # 1. Unified Office Command Bar
        ribbon = ctk.CTkFrame(self, fg_color=t.get("bg_toolbar", t["bg_chrome"]), corner_radius=0)
        ribbon.pack(fill="x")

        flow = ctk.CTkFrame(ribbon, fg_color="transparent")
        flow.pack(fill="x", padx=14, pady=8)
        setattr(flow, "_snsi_rtl", lang == "ar")

        ctk.CTkLabel(
            flow,
            text=tr(lang, "nav_beneficiaries"),
            font=font_spec(lang, 16, "bold"),
            text_color=t["text_primary"],
        ).pack(side=brand_side, padx=(0, 10) if lang == "en" else (10, 0))

        make_vertical_divider(flow, t, padx=8, pady=4)

        make_ribbon_button(
            flow, t, lang,
            text=f"+ {tr(lang, 'btn_add_beneficiary')}",
            icon_name="plus",
            command=self._add_beneficiary,
            primary=True,
            pack_side=brand_side,
        )
        make_ribbon_button(
            flow, t, lang,
            text=tr(lang, "cmd_edit"),
            icon_name="edit",
            command=self._edit_selected,
            pack_side=brand_side,
        )
        make_ribbon_button(
            flow, t, lang,
            text=tr(lang, "cmd_delete"),
            icon_name="trash",
            command=self._delete_selected,
            danger=True,
            pack_side=brand_side,
        )

        make_vertical_divider(flow, t, padx=8, pady=4)

        self._search_box = ExcelSearchBox(
            flow,
            theme=t,
            lang=lang,
            placeholder="بحث باسم المستفيد أو القسم (Ctrl+F)..." if lang == "ar" else "Search beneficiary or department (Ctrl+F)...",
            width=290,
            height=34,
            on_change=self._on_search,
        )
        self._search_box.pack(side=brand_side, padx=4)
        self._search_var = self._search_box.var

        self._count_badge = ctk.CTkLabel(
            flow,
            text="0",
            font=font_spec("en", 12, "bold"),
            text_color=t["accent_primary"],
            fg_color=t["accent_soft"],
            corner_radius=4,
            height=30,
            padx=10,
        )
        self._count_badge.pack(side=ctrl_side)

        ctk.CTkFrame(self, height=1, fg_color=t.get("bg_gridline", t["border_subtle"]), corner_radius=0).pack(fill="x")

        # 2. Excel-Grade Data Grid
        col_specs = [
            ("id", tr(lang, "col_id"), 1, "center"),
            ("name", tr(lang, "col_beneficiary"), 3, anchor),
            ("department", tr(lang, "col_department"), 2, anchor),
            ("phone", tr(lang, "col_phone"), 2, "center"),
            ("notes", tr(lang, "col_notes"), 3, anchor),
            ("asset_count", tr(lang, "col_asset_count"), 1, "center"),
        ]
        if lang == "ar":
            col_specs = list(reversed(col_specs))
        self._col_specs = col_specs

        self._header = ExcelGridHeader(
            self,
            theme=t,
            lang=lang,
            col_specs=col_specs,
            uniform_key="ben_cols",
            sort_col=self._sort_col,
            sort_desc=self._sort_desc,
            on_sort=self._toggle_sort,
            height=38,
        )
        self._header.pack(fill="x")

        self._scroll_area = ctk.CTkScrollableFrame(self, fg_color=t["bg_surface"], corner_radius=0)
        self._scroll_area.pack(fill="both", expand=True)

        ctk.CTkFrame(self, height=1, fg_color=t["border_subtle"], corner_radius=0).pack(fill="x")
        self._pagination = PaginationBar(self, t, lang, on_page_change=self._go_to_page)
        self._pagination.pack(fill="x", padx=12, pady=4)

    def _toggle_sort(self, col_key: str) -> None:
        if self._sort_col == col_key:
            self._sort_desc = not self._sort_desc
        else:
            self._sort_col = col_key
            self._sort_desc = False
        self._header.update_sort_indicators(self._sort_col, self._sort_desc)
        self._apply_sort()
        self._current_page = 1
        self._render_rows()

    def _apply_sort(self) -> None:
        key = self._sort_col
        if key in ("id", "asset_count"):
            self._rows.sort(key=lambda r: int(r.get(key) or 0), reverse=self._sort_desc)
        else:
            self._rows.sort(key=lambda r: str(r.get(key) or "").lower(), reverse=self._sort_desc)

    def focus_search(self) -> None:
        self._search_box.focus_search()

    def _on_search(self) -> None:
        self._current_page = 1
        self.refresh()

    def _go_to_page(self, page: int) -> None:
        self._current_page = max(1, page)
        self._render_rows()

    def refresh(self) -> None:
        query = self._search_var.get().strip().lower()
        rows = self._db.list_beneficiaries()
        if query:
            rows = [
                r
                for r in rows
                if query in str(r["name"]).lower()
                or query in str(r["department"]).lower()
                or query in str(r["phone"]).lower()
            ]
        self._rows = rows
        self._apply_sort()
        self._rows_by_id = {int(r["id"]): r for r in rows}
        cnt_suffix = "مستفيد" if self._lang == "ar" else "records"
        self._count_badge.configure(text=f"{len(rows)} {cnt_suffix}")
        if self._selected_id is not None and self._selected_id not in self._rows_by_id:
            self._selected_id = None
        self._render_rows()

    def _render_rows(self) -> None:
        for child in self._scroll_area.winfo_children():
            child.destroy()

        total_items = len(self._rows)
        total_pages = max(1, (total_items + PAGE_SIZE - 1) // PAGE_SIZE)
        self._current_page = max(1, min(self._current_page, total_pages))
        start = (self._current_page - 1) * PAGE_SIZE
        page_rows = self._rows[start : start + PAGE_SIZE]
        self._page_rows = page_rows
        self._pagination.update_state(self._current_page, total_items, PAGE_SIZE)

        t = self._theme
        lang = self._lang
        if not page_rows:
            ctk.CTkLabel(
                self._scroll_area,
                text=tr(lang, "empty_beneficiaries"),
                font=font_spec(lang, 13),
                text_color=t["text_muted"],
            ).pack(pady=48)
            return

        for idx, r in enumerate(page_rows):
            self._build_row(r, row_idx=idx)

    def _select_row(self, bid: int) -> None:
        self._selected_id = bid
        self._render_rows()
        try:
            self._scroll_area.focus_set()
        except Exception:
            pass

    def _build_row(self, row: Dict[str, Any], row_idx: int) -> None:
        t = self._theme
        lang = self._lang
        bid = int(row["id"])
        selected = bid == self._selected_id
        anchor = "e" if lang == "ar" else "w"

        _row_box, cells, finalize = build_excel_row_frame(
            self._scroll_area,
            theme=t,
            lang=lang,
            col_specs=self._col_specs,
            uniform_key="ben_cols",
            row_idx=row_idx,
            selected=selected,
            height=38,
            on_click=lambda i=bid: self._select_row(i),
            on_dbl=lambda i=bid: self._edit_by_id(i),
        )

        ctk.CTkLabel(
            cells["id"],
            text=str(bid),
            font=font_spec("en", 13, "bold" if selected else "normal"),
            text_color=t["accent_primary"] if selected else t["text_secondary"],
            anchor="center",
        ).pack(fill="both", expand=True, padx=4)

        name_str = str(row["name"])
        ctk.CTkLabel(
            cells["name"],
            text=name_str,
            font=font_spec(lang, 13, "bold", text=name_str),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="both", expand=True, padx=8)

        dept_str = str(row.get("department") or "").strip() or "—"
        ctk.CTkLabel(
            cells["department"],
            text=dept_str,
            font=font_spec(lang, 13, text=dept_str),
            text_color=t["text_secondary"] if dept_str != "—" else t["text_muted"],
            anchor=anchor,
        ).pack(fill="both", expand=True, padx=8)

        ph = str(row.get("phone") or "").strip() or "—"
        ctk.CTkLabel(
            cells["phone"],
            text=ph,
            font=font_spec("en", 13),
            text_color=t["text_primary"] if ph != "—" else t["text_muted"],
            anchor="center",
        ).pack(fill="both", expand=True, padx=6)

        notes = str(row.get("notes") or "").strip() or "—"
        ctk.CTkLabel(
            cells["notes"],
            text=notes,
            font=font_spec(lang, 13, text=notes),
            text_color=t["text_secondary"] if notes != "—" else t["text_muted"],
            anchor=anchor,
        ).pack(fill="both", expand=True, padx=8)

        cnt = int(row.get("asset_count") or 0)
        ctk.CTkLabel(
            cells["asset_count"],
            text=str(cnt),
            font=font_spec("en", 13, "bold"),
            text_color=t["accent_primary"] if cnt > 0 else t["text_muted"],
            anchor="center",
        ).pack(fill="both", expand=True, padx=4)

        finalize()

    def _add_beneficiary(self) -> None:
        def submit(payload: Dict[str, str]) -> None:
            self._db.create_beneficiary(**payload)
            self.refresh()
            self._on_notify(
                "تمت إضافة المستفيد بنجاح" if self._lang == "ar" else "Beneficiary added",
                "success",
            )

        BeneficiaryFormDialog(self.winfo_toplevel(), self._theme, self._lang, beneficiary=None, on_submit=submit)

    def _edit_selected(self) -> None:
        if self._selected_id is None:
            self._on_notify(
                "يرجى تحديد مستفيد أولاً" if self._lang == "ar" else "Please select a beneficiary first",
                "warning",
            )
            return
        self._edit_by_id(self._selected_id)

    def _edit_by_id(self, bid: int) -> None:
        row = self._rows_by_id.get(bid)
        if not row:
            return

        def submit(payload: Dict[str, str]) -> None:
            self._db.update_beneficiary(beneficiary_id=bid, **payload)
            self._selected_id = bid
            self.refresh()
            self._on_notify(
                "تم تحديث بيانات المستفيد" if self._lang == "ar" else "Beneficiary updated",
                "success",
            )

        BeneficiaryFormDialog(self.winfo_toplevel(), self._theme, self._lang, beneficiary=row, on_submit=submit)

    def _delete_selected(self) -> None:
        if self._selected_id is None:
            self._on_notify(
                "يرجى تحديد مستفيد للحذف" if self._lang == "ar" else "Please select a beneficiary to delete",
                "warning",
            )
            return
        self._delete_by_id(self._selected_id)

    def _delete_by_id(self, bid: int) -> None:
        row = self._rows_by_id.get(bid)
        if not row:
            return

        msg = (
            f"هل أنت متأكد من حذف المستفيد ({row['name']})؟"
            if self._lang == "ar"
            else f"Delete beneficiary ({row['name']})?"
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
            self._db.delete_beneficiary(bid)
            if self._selected_id == bid:
                self._selected_id = None
            self.refresh()
            self._on_notify(
                "تم حذف المستفيد" if self._lang == "ar" else "Beneficiary deleted",
                "info",
            )
