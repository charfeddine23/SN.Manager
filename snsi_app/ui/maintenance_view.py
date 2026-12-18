"""Excel-grade Maintenance Logs View using shared Fluent ribbon, grid, and keyboard nav."""

from __future__ import annotations

from typing import Any, Callable, Dict, List, Optional

import customtkinter as ctk

from ..breathing import BreathingCoordinator
from ..config import (
    DEFAULT_DEVICE_TYPE,
    MAINTENANCE_STATUS_DONE,
    MAINTENANCE_STATUS_OPEN,
    font_spec,
    format_status_display,
    tr,
)
from ..database import DatabaseManager
from .widgets import (
    ExcelGridHeader,
    ExcelSearchBox,
    OpenMaintenanceDialog,
    PaginationBar,
    ResolveMaintenanceDialog,
    StatusPillBadge,
    TableKeyboardNavigator,
    build_excel_row_frame,
    make_ribbon_button,
    make_vertical_divider,
)

PAGE_SIZE = 20


class MaintenanceView(ctk.CTkFrame):
    """Manage maintenance tickets in an Excel-grade grid with Office Command Bar and clean Fluent controls."""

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
            on_activate=self._resolve_by_id,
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
            text=tr(lang, "nav_maintenance"),
            font=font_spec(lang, 16, "bold"),
            text_color=t["text_primary"],
        ).pack(side=brand_side, padx=(0, 10) if lang == "en" else (10, 0))

        make_vertical_divider(flow, t, padx=8, pady=4)

        make_ribbon_button(
            flow, t, lang,
            text=f"+ {tr(lang, 'btn_new_ticket')}",
            icon_name="maintenance",
            command=self._open_ticket_dialog,
            primary=True,
            pack_side=brand_side,
        )
        make_ribbon_button(
            flow, t, lang,
            text=tr(lang, "btn_resolve_ticket"),
            icon_name="shield",
            command=self._resolve_selected,
            pack_side=brand_side,
        )

        make_vertical_divider(flow, t, padx=8, pady=4)

        self._filter_var = ctk.StringVar(value=tr(lang, "filter_all"))
        self._filter_map: Dict[str, str] = {
            tr(lang, "filter_all"): "",
            format_status_display(MAINTENANCE_STATUS_OPEN, lang): MAINTENANCE_STATUS_OPEN,
            format_status_display(MAINTENANCE_STATUS_DONE, lang): MAINTENANCE_STATUS_DONE,
        }

        ctk.CTkSegmentedButton(
            flow,
            values=list(self._filter_map.keys()),
            variable=self._filter_var,
            height=34,
            corner_radius=4,
            selected_color=t["accent_primary"],
            selected_hover_color=t["accent_primary_bright"],
            unselected_color=t["bg_surface"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12, "bold"),
            command=lambda _v: self._on_filter_change(),
        ).pack(side=brand_side, padx=6)

        self._search_box = ExcelSearchBox(
            flow,
            theme=t,
            lang=lang,
            placeholder="بحث بالتسلسلي أو العطل..." if lang == "ar" else "Search serial or issue...",
            width=250,
            height=34,
            on_change=self._on_filter_change,
        )
        self._search_box.pack(side=brand_side, padx=6)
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

        # 2. Excel-Grade Maintenance Data Grid
        des_hdr = tr(lang, "col_designation")
        ser_hdr = tr(lang, "col_serial")
        desc_hdr = "وصف العطل / الإجراء" if lang == "ar" else "Issue & Action Taken"
        date_hdr = "تاريخ العطل" if lang == "ar" else "Issue Date"
        cost_hdr = "التكلفة" if lang == "ar" else "Cost"
        act_hdr = "إجراء" if lang == "ar" else "Action"

        col_specs = [
            ("id", tr(lang, "col_id"), 1, "center"),
            ("serial_number", ser_hdr, 2, anchor),
            ("designation", des_hdr, 2, anchor),
            ("issue_date", date_hdr, 2, "center"),
            ("description", desc_hdr, 3, anchor),
            ("status", tr(lang, "col_status"), 2, "center"),
            ("cost", cost_hdr, 1, "center"),
            ("actions", act_hdr, 1, "center"),
        ]
        if lang == "ar":
            col_specs = list(reversed(col_specs))
        self._col_specs = col_specs

        self._header = ExcelGridHeader(
            self,
            theme=t,
            lang=lang,
            col_specs=col_specs,
            uniform_key="maint_cols",
            sort_col=self._sort_col,
            sort_desc=self._sort_desc,
            non_sortable=("actions",),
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
        if col_key == "actions":
            return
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
        if key == "id":
            self._rows.sort(key=lambda r: int(r.get("id") or 0), reverse=self._sort_desc)
        elif key == "cost":
            self._rows.sort(key=lambda r: float(r.get("cost") or 0.0), reverse=self._sort_desc)
        else:
            self._rows.sort(key=lambda r: str(r.get(key) or "").lower(), reverse=self._sort_desc)

    def focus_search(self) -> None:
        self._search_box.focus_search()

    def _on_filter_change(self) -> None:
        self._current_page = 1
        self.refresh()

    def _go_to_page(self, page: int) -> None:
        self._current_page = max(1, page)
        self._render_rows()

    def refresh(self) -> None:
        status_filter = self._filter_map.get(self._filter_var.get(), "")
        rows = self._db.list_maintenance_logs(status_filter=status_filter)
        q = self._search_var.get().strip().lower() if hasattr(self, "_search_var") else ""
        if q:
            rows = [
                r
                for r in rows
                if q in str(r.get("serial_number", "")).lower()
                or q in str(r.get("designation", "")).lower()
                or q in str(r.get("description", "")).lower()
                or q in str(r.get("action_taken", "")).lower()
            ]
        self._rows = rows
        self._apply_sort()
        self._rows_by_id = {int(r["id"]): r for r in rows}
        cnt_suffix = "تذكرة" if self._lang == "ar" else "tickets"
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
                text=tr(lang, "empty_maintenance"),
                font=font_spec(lang, 13),
                text_color=t["text_muted"],
            ).pack(pady=48)
            return

        for idx, r in enumerate(page_rows):
            self._build_row(r, row_idx=idx)

    def _select_row(self, tid: int) -> None:
        self._selected_id = tid
        self._render_rows()
        try:
            self._scroll_area.focus_set()
        except Exception:
            pass

    def _build_row(self, ticket: Dict[str, Any], row_idx: int) -> None:
        t = self._theme
        lang = self._lang
        tid = int(ticket["id"])
        selected = tid == self._selected_id
        is_open = ticket.get("status") == MAINTENANCE_STATUS_OPEN
        anchor = "e" if lang == "ar" else "w"

        _row_box, cells, finalize = build_excel_row_frame(
            self._scroll_area,
            theme=t,
            lang=lang,
            col_specs=self._col_specs,
            uniform_key="maint_cols",
            row_idx=row_idx,
            selected=selected,
            height=38,
            on_click=lambda i=tid: self._select_row(i),
            on_dbl=lambda i=tid: self._resolve_by_id(i),
            skip_bind_keys=("actions",),
        )

        ctk.CTkLabel(
            cells["id"],
            text=str(tid),
            font=font_spec("en", 13, "bold" if selected else "normal"),
            text_color=t["accent_primary"] if selected else t["text_secondary"],
            anchor="center",
        ).pack(fill="both", expand=True, padx=4)

        ctk.CTkLabel(
            cells["serial_number"],
            text=str(ticket["serial_number"]),
            font=font_spec("en", 13, "bold" if selected else "normal"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="both", expand=True, padx=8)

        des = str(ticket["designation"])
        dtype = str(ticket.get("device_type") or DEFAULT_DEVICE_TYPE)
        ctk.CTkLabel(
            cells["designation"],
            text=f"{des} ({dtype})",
            font=font_spec(lang, 13, text=des),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="both", expand=True, padx=8)

        ctk.CTkLabel(
            cells["issue_date"],
            text=str(ticket["issue_date"]),
            font=font_spec("en", 13),
            text_color=t["text_secondary"],
            anchor="center",
        ).pack(fill="both", expand=True, padx=4)

        desc = str(ticket["description"])
        act = str(ticket.get("action_taken") or "").strip()
        full_txt = f"{desc} — {act}" if act else desc
        ctk.CTkLabel(
            cells["description"],
            text=full_txt,
            font=font_spec(lang, 13, text=full_txt),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="both", expand=True, padx=8)

        StatusPillBadge(cells["status"], str(ticket["status"]), t, lang).pack(expand=True, pady=2)

        cost_val = float(ticket.get("cost") or 0.0)
        ctk.CTkLabel(
            cells["cost"],
            text=f"{cost_val:,.0f}" if cost_val else "0",
            font=font_spec("en", 13, "bold"),
            text_color=t["text_primary"],
            anchor="center",
        ).pack(fill="both", expand=True, padx=4)

        if is_open:
            ctk.CTkButton(
                cells["actions"],
                text="إنهاء" if lang == "ar" else "Resolve",
                height=26,
                width=78,
                corner_radius=4,
                fg_color=t["accent_success"],
                hover_color="#0E6B38",
                text_color="#FFFFFF",
                cursor="hand2",
                font=font_spec(lang, 12, "bold"),
                command=lambda t_id=tid: self._resolve_by_id(t_id),
            ).pack(expand=True)
        else:
            ctk.CTkLabel(
                cells["actions"],
                text="✓",
                font=font_spec("en", 14, "bold"),
                text_color=t["accent_success"],
            ).pack(expand=True)

        finalize()

    def _open_ticket_dialog(self) -> None:
        assets = self._db.list_assets()
        if not assets:
            self._on_notify(
                "أضف عتاداً أولاً قبل فتح تذكرة صيانة"
                if self._lang == "ar"
                else "Add at least one asset before opening a maintenance ticket",
                "warning",
            )
            return

        def submit(asset_id: int, issue_date: str, desc: str, action: str, cost: float) -> None:
            self._db.open_maintenance_ticket(
                asset_id=asset_id,
                issue_date=issue_date,
                description=desc,
                action_taken=action,
                cost=cost,
            )
            self.refresh()
            self._on_data_changed()
            self._on_notify(
                "تم فتح تذكرة الصيانة وتحويل حالة العتاد إلى (قيد الصيانة)"
                if self._lang == "ar"
                else "Ticket opened — asset status set to Maintenance",
                "success",
            )

        OpenMaintenanceDialog(
            self.winfo_toplevel(),
            self._theme,
            self._lang,
            assets=assets,
            on_submit=submit,
        )

    def _resolve_selected(self) -> None:
        if self._selected_id is None:
            self._on_notify(
                "يرجى تحديد تذكرة صيانة" if self._lang == "ar" else "Please select a maintenance ticket first",
                "warning",
            )
            return
        self._resolve_by_id(self._selected_id)

    def _resolve_by_id(self, tid: int) -> None:
        ticket = self._rows_by_id.get(tid)
        if not ticket:
            return
        if ticket["status"] == MAINTENANCE_STATUS_DONE:
            self._on_notify(
                "هذه التذكرة منجزة بالفعل" if self._lang == "ar" else "This ticket is already resolved",
                "info",
            )
            return

        def submit(ticket_id: int, action: str, cost: float) -> None:
            restored = self._db.resolve_maintenance_ticket(ticket_id=ticket_id, action_taken=action, cost=cost)
            self.refresh()
            self._on_data_changed()
            restored_disp = format_status_display(restored, self._lang)
            self._on_notify(
                f"تم إغلاق التذكرة واستعادة الحالة إلى ({restored_disp})"
                if self._lang == "ar"
                else f"Ticket resolved — asset status restored to ({restored_disp})",
                "success",
            )

        ResolveMaintenanceDialog(self.winfo_toplevel(), self._theme, self._lang, ticket=ticket, on_submit=submit)
