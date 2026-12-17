"""Maintenance Logs View with Custom SaaS Ticket Rows, StatusPillBadges, automatic asset sync, and pagination."""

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
from .icons import device_type_to_icon_name, get_gradient_strip, get_icon_medallion, get_vector_icon
from .widgets import (
    BreathingCard,
    OpenMaintenanceDialog,
    PaginationBar,
    ResolveMaintenanceDialog,
    StatusPillBadge,
    set_hand_cursor,
)

PAGE_SIZE = 12


class MaintenanceView(ctk.CTkFrame):
    """Manage maintenance tickets with Custom SaaS rows, status pills, 1-click Resolve, and automatic asset sync."""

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
        self._rows: List[Dict[str, Any]] = []
        self._rows_by_id: Dict[int, Dict[str, Any]] = {}
        self._selected_id: Optional[int] = None
        self._current_page: int = 1
        self._header_mode: str = ""
        self._resize_after_id: Optional[str] = None

        self._build_ui()
        self.bind("<Configure>", self._on_configure)
        self.refresh()

    def _build_ui(self) -> None:
        t = self._theme
        lang = self._lang
        anchor = "e" if lang == "ar" else "w"

        header = ctk.CTkFrame(self, fg_color="transparent")
        header.pack(fill="x", padx=24, pady=(20, 12))

        self._title_wrap = ctk.CTkFrame(header, fg_color="transparent")
        self._title_wrap.pack(side="right" if lang == "ar" else "left")

        maint_med = get_icon_medallion(
            "maintenance",
            accent=t["accent_amber"],
            bg_surface=t["bg_root"],
            size=38,
            dark_mode=(t["mode"] == "dark"),
        )
        if maint_med is not None:
            ctk.CTkLabel(self._title_wrap, text="", image=maint_med, width=38, height=38).pack(
                side="right" if lang == "ar" else "left",
                padx=(0, 10) if lang == "en" else (10, 0),
            )

        ctk.CTkLabel(
            self._title_wrap,
            text=tr(lang, "nav_maintenance"),
            font=font_spec(lang, 24, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(side="right" if lang == "ar" else "left")

        self._count_pill = ctk.CTkLabel(
            self._title_wrap,
            text="0",
            font=font_spec("en", 13, "bold"),
            text_color=t["accent_amber"],
            fg_color=t["badge_maint_bg"],
            corner_radius=9,
            width=48,
            height=28,
        )
        self._count_pill.pack(side="right" if lang == "ar" else "left", padx=10)

        self._btn_box = ctk.CTkFrame(header, fg_color="transparent")
        self._btn_box.pack(side="left" if lang == "ar" else "right")

        ctk.CTkButton(
            self._btn_box,
            text=tr(lang, "btn_new_ticket"),
            image=get_vector_icon("maintenance", "#FFFFFF", 16),
            compound="right" if lang == "ar" else "left",
            height=40,
            corner_radius=10,
            fg_color=t["accent_amber"],
            hover_color="#B45309",
            text_color="#FFFFFF",
            font=font_spec(lang, 13, "bold"),
            command=self._open_ticket_dialog,
        ).pack(side="left", padx=4)

        ctk.CTkButton(
            self._btn_box,
            text=tr(lang, "btn_resolve_ticket"),
            image=get_vector_icon("shield", "#FFFFFF", 16),
            compound="right" if lang == "ar" else "left",
            height=40,
            corner_radius=10,
            fg_color=t["accent_success"],
            hover_color="#059669",
            text_color="#FFFFFF",
            font=font_spec(lang, 13, "bold"),
            command=self._resolve_selected,
        ).pack(side="left", padx=4)

        self._apply_responsive_header()

        flt_card = BreathingCard(
            self,
            breathing=self._breathing,
            breath_key="maint_filter_card",
            theme=t,
            glow_color=t["accent_amber"],
            phase_offset=1.8,
        )
        flt_card.pack(fill="x", padx=24, pady=(0, 12))

        flt_inner = ctk.CTkFrame(flt_card, fg_color="transparent")
        flt_inner.pack(fill="x", padx=16, pady=12)

        self._filter_var = ctk.StringVar(value=tr(lang, "filter_all"))
        self._filter_map: Dict[str, str] = {
            tr(lang, "filter_all"): "",
            format_status_display(MAINTENANCE_STATUS_OPEN, lang): MAINTENANCE_STATUS_OPEN,
            format_status_display(MAINTENANCE_STATUS_DONE, lang): MAINTENANCE_STATUS_DONE,
        }

        ctk.CTkLabel(
            flt_inner,
            text="تصفية التذاكر:" if lang == "ar" else "Filter Tickets:",
            font=font_spec(lang, 13, "bold"),
            text_color=t["text_secondary"],
        ).pack(side="right" if lang == "ar" else "left", padx=8)

        ctk.CTkSegmentedButton(
            flt_inner,
            values=list(self._filter_map.keys()),
            variable=self._filter_var,
            height=36,
            selected_color=t["accent_primary"],
            selected_hover_color=t["accent_primary_bright"],
            unselected_color=t["bg_input"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12, "bold"),
            command=lambda _v: self._on_filter_change(),
        ).pack(side="right" if lang == "ar" else "left", padx=6)

        # SaaS Maintenance List Card
        table_card = ctk.CTkFrame(
            self,
            fg_color=t["bg_card"],
            corner_radius=14,
            border_width=1,
            border_color=t["border_subtle"],
        )
        table_card.pack(fill="both", expand=True, padx=24, pady=(0, 20))

        tbl_strip = get_gradient_strip(900, 3, t["accent_amber"], t["accent_primary"], radius=2)
        if tbl_strip is not None:
            ctk.CTkLabel(table_card, text="", image=tbl_strip, height=3).pack(fill="x", padx=18, pady=(0, 2))

        col_bar = ctk.CTkFrame(table_card, fg_color=t["bg_input"], corner_radius=9, height=38)
        col_bar.pack(fill="x", padx=14, pady=(10, 4))
        col_bar.pack_propagate(False)

        des_ser_hdr = "التعيين / التسلسلي" if lang == "ar" else "Asset / Serial"
        desc_hdr = "وصف العطل / الإجراء" if lang == "ar" else "Issue & Action Taken"
        date_hdr = "تاريخ العطل" if lang == "ar" else "Issue Date"
        cost_hdr = "التكلفة" if lang == "ar" else "Cost"
        act_hdr = "إجراء" if lang == "ar" else "Resolve"

        col_specs = [
            ("id", "#", 1),
            ("asset", des_ser_hdr, 3),
            ("date", date_hdr, 1),
            ("desc", desc_hdr, 3),
            ("status", tr(lang, "col_status"), 2),
            ("cost", cost_hdr, 1),
            ("actions", act_hdr, 1),
        ]
        if lang == "ar":
            col_specs = list(reversed(col_specs))
        self._col_specs = col_specs

        for idx, (ckey, ctitle, wt) in enumerate(col_specs):
            col_bar.grid_columnconfigure(idx, weight=wt)
            ctk.CTkLabel(
                col_bar,
                text=ctitle,
                font=font_spec(lang, 12, "bold"),
                text_color=t["text_secondary"],
                anchor=anchor if ckey in ("asset", "desc") else "center",
            ).grid(row=0, column=idx, sticky="ew", padx=6, pady=7)

        self._scroll_area = ctk.CTkScrollableFrame(table_card, fg_color="transparent")
        self._scroll_area.pack(fill="both", expand=True, padx=12, pady=(0, 4))

        ctk.CTkFrame(table_card, height=1, fg_color=t["border_subtle"]).pack(fill="x", padx=14)
        self._pagination = PaginationBar(table_card, t, lang, on_page_change=self._go_to_page)
        self._pagination.pack(fill="x", padx=14, pady=(2, 8))

    def _on_filter_change(self) -> None:
        self._current_page = 1
        self.refresh()

    def _go_to_page(self, page: int) -> None:
        self._current_page = max(1, page)
        self._render_rows()

    def _on_configure(self, event: Any) -> None:
        if event.widget is not self:
            return
        if self._resize_after_id is not None:
            try:
                self.after_cancel(self._resize_after_id)
            except Exception:
                pass
        self._resize_after_id = self.after(75, self._apply_responsive_header)

    def _apply_responsive_header(self) -> None:
        self._resize_after_id = None
        w = int(self.winfo_width() or 1000)
        mode = "stacked" if w < 760 else "inline"
        if mode == self._header_mode:
            return
        self._header_mode = mode
        lang = self._lang
        self._title_wrap.pack_forget()
        self._btn_box.pack_forget()
        if mode == "stacked":
            self._title_wrap.pack(fill="x", pady=(0, 8))
            self._btn_box.pack(anchor="e" if lang == "ar" else "w")
        else:
            self._title_wrap.pack(side="right" if lang == "ar" else "left")
            self._btn_box.pack(side="left" if lang == "ar" else "right")

    def refresh(self) -> None:
        status_filter = self._filter_map.get(self._filter_var.get(), "")
        rows = self._db.list_maintenance_logs(status_filter=status_filter)
        self._rows = rows
        self._rows_by_id = {int(r["id"]): r for r in rows}
        self._count_pill.configure(text=str(len(rows)))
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
            self._build_row(r, is_last=(idx == len(page_rows) - 1))

    def _select_row(self, tid: int) -> None:
        self._selected_id = tid
        self._render_rows()

    def _build_row(self, ticket: Dict[str, Any], is_last: bool) -> None:
        t = self._theme
        lang = self._lang
        anchor = "e" if lang == "ar" else "w"
        tid = int(ticket["id"])
        selected = tid == self._selected_id
        dtype = str(ticket.get("device_type") or DEFAULT_DEVICE_TYPE)
        is_open = ticket.get("status") == MAINTENANCE_STATUS_OPEN

        row_box = ctk.CTkFrame(
            self._scroll_area,
            fg_color=t["accent_soft"] if selected else "transparent",
            corner_radius=11,
            border_width=1 if selected else 0,
            border_color=t["accent_primary"] if selected else t["border_subtle"],
            height=68,
        )
        row_box.pack(fill="x", pady=1)
        row_box.pack_propagate(False)

        def on_enter(_e: Any) -> None:
            if tid != self._selected_id:
                row_box.configure(fg_color=t["bg_card_hover"])

        def on_leave(_e: Any) -> None:
            if tid != self._selected_id:
                row_box.configure(fg_color="transparent")

        def on_click(_e: Any = None) -> None:
            self._select_row(tid)

        def on_dbl(_e: Any = None) -> None:
            self._selected_id = tid
            self._resolve_by_id(tid)

        for c_i, (ckey, _ctitle, wt) in enumerate(self._col_specs):
            row_box.grid_columnconfigure(c_i, weight=wt)
            cell = ctk.CTkFrame(row_box, fg_color="transparent")
            cell.grid(row=0, column=c_i, sticky="nsew", padx=6, pady=6)

            if ckey == "id":
                ctk.CTkLabel(
                    cell,
                    text=f"#{tid}",
                    font=font_spec("en", 12, "bold"),
                    text_color=t["accent_primary"] if selected else t["text_muted"],
                ).pack(expand=True)
            elif ckey == "asset":
                tick_accent = t["accent_amber"] if is_open else t["accent_success"]
                tick_med = get_icon_medallion(
                    device_type_to_icon_name(dtype),
                    accent=tick_accent,
                    bg_surface=t["accent_soft"] if selected else t["bg_card"],
                    size=36,
                    dark_mode=(t["mode"] == "dark"),
                )
                if tick_med is not None:
                    ctk.CTkLabel(cell, text="", image=tick_med, width=36, height=36).pack(
                        side="right" if lang == "ar" else "left",
                        padx=(0, 9) if lang == "en" else (9, 0),
                        pady=4,
                    )
                else:
                    badge = ctk.CTkFrame(
                        cell,
                        width=38,
                        height=38,
                        corner_radius=10,
                        fg_color=t["badge_maint_bg"] if is_open else t["badge_stock_bg"],
                    )
                    badge.pack_propagate(False)
                    badge.pack(side="right" if lang == "ar" else "left", padx=(0, 8) if lang == "en" else (8, 0), pady=4)
                    ctk.CTkLabel(
                        badge,
                        text="",
                        image=get_vector_icon(device_type_to_icon_name(dtype), tick_accent, 19),
                    ).place(relx=0.5, rely=0.5, anchor="center")

                txt_col = ctk.CTkFrame(cell, fg_color="transparent")
                txt_col.pack(side="right" if lang == "ar" else "left", fill="x", expand=True)
                des = str(ticket["designation"])
                ctk.CTkLabel(
                    txt_col,
                    text=des,
                    font=font_spec(lang, 13, "bold", text=des),
                    text_color=t["text_primary"],
                    anchor=anchor,
                ).pack(fill="x")
                sub = f"{ticket['serial_number']}  ·  {dtype}"
                ctk.CTkLabel(
                    txt_col,
                    text=sub,
                    font=font_spec(lang, 11, text=sub),
                    text_color=t["text_secondary"],
                    anchor=anchor,
                ).pack(fill="x")
            elif ckey == "date":
                ctk.CTkLabel(
                    cell,
                    text=str(ticket["issue_date"]),
                    font=font_spec("en", 12),
                    text_color=t["text_secondary"],
                ).pack(expand=True)
            elif ckey == "desc":
                desc = str(ticket["description"])
                act = str(ticket.get("action_taken") or "").strip() or ("بانتظار الإصلاح..." if lang == "ar" else "Awaiting resolution...")
                ctk.CTkLabel(
                    cell,
                    text=desc,
                    font=font_spec(lang, 13, "bold", text=desc),
                    text_color=t["text_primary"],
                    anchor=anchor,
                ).pack(fill="x")
                ctk.CTkLabel(
                    cell,
                    text=act,
                    font=font_spec(lang, 11, text=act),
                    text_color=t["text_secondary"],
                    anchor=anchor,
                ).pack(fill="x")
            elif ckey == "status":
                StatusPillBadge(cell, str(ticket["status"]), t, lang).pack(expand=True)
            elif ckey == "cost":
                cost_val = float(ticket.get("cost") or 0.0)
                ctk.CTkLabel(
                    cell,
                    text=f"{cost_val:,.0f}" if cost_val else "0",
                    font=font_spec("en", 12, "bold"),
                    fg_color=t["bg_input"],
                    text_color=t["text_primary"],
                    corner_radius=7,
                    padx=9,
                    pady=3,
                ).pack(expand=True)
            elif ckey == "actions":
                if is_open:
                    ctk.CTkButton(
                        cell,
                        text="إنهاء" if lang == "ar" else "Resolve",
                        height=32,
                        width=82,
                        corner_radius=8,
                        fg_color=t["accent_success"],
                        hover_color="#059669",
                        text_color="#FFFFFF",
                        cursor="hand2",
                        font=font_spec(lang, 11, "bold"),
                        command=lambda t_id=tid: self._resolve_by_id(t_id),
                    ).pack(expand=True)
                else:
                    ctk.CTkLabel(
                        cell,
                        text="",
                        image=get_vector_icon("shield", t["accent_success"], 18),
                    ).pack(expand=True)

            if ckey != "actions":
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
        set_hand_cursor(row_box, recursive=True)
        row_box.bind("<Leave>", on_leave)

        if not is_last:
            ctk.CTkFrame(self._scroll_area, height=1, fg_color=t["border_subtle"]).pack(fill="x", padx=6)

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

    def destroy(self) -> None:
        if self._resize_after_id is not None:
            try:
                self.after_cancel(self._resize_after_id)
            except Exception:
                pass
            self._resize_after_id = None
        super().destroy()
