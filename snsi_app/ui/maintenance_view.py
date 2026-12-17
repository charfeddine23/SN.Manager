"""Maintenance Logs View with automatic asset status sync and device_type visibility."""

from __future__ import annotations

from tkinter import ttk
from typing import Any, Callable, Dict, Optional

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
    BreathingCard,
    OpenMaintenanceDialog,
    ResolveMaintenanceDialog,
    apply_treeview_theme,
)


class MaintenanceView(ctk.CTkFrame):
    """Manage maintenance tickets per asset and sync asset status cleanly."""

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
        self._rows_by_id: Dict[int, Dict[str, Any]] = {}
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

        self._title_lbl = ctk.CTkLabel(
            header,
            text=tr(lang, "nav_maintenance"),
            font=font_spec(lang, 22, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        )
        self._title_lbl.pack(side="right" if lang == "ar" else "left")

        self._btn_box = ctk.CTkFrame(header, fg_color="transparent")
        self._btn_box.pack(side="left" if lang == "ar" else "right")

        ctk.CTkButton(
            self._btn_box,
            text=f"+  {tr(lang, 'btn_new_ticket')}",
            height=36,
            corner_radius=9,
            fg_color=t["accent_amber"],
            hover_color="#B45309",
            text_color="#FFFFFF",
            font=font_spec(lang, 12, "bold"),
            command=self._open_ticket_dialog,
        ).pack(side="left", padx=4)

        ctk.CTkButton(
            self._btn_box,
            text=tr(lang, "btn_resolve_ticket"),
            height=36,
            corner_radius=9,
            fg_color=t["accent_success"],
            hover_color="#059669",
            text_color="#FFFFFF",
            font=font_spec(lang, 12, "bold"),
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
        flt_inner.pack(fill="x", padx=14, pady=10)

        self._filter_var = ctk.StringVar(value=tr(lang, "filter_all"))
        self._filter_map: Dict[str, str] = {
            tr(lang, "filter_all"): "",
            format_status_display(MAINTENANCE_STATUS_OPEN, lang): MAINTENANCE_STATUS_OPEN,
            format_status_display(MAINTENANCE_STATUS_DONE, lang): MAINTENANCE_STATUS_DONE,
        }

        ctk.CTkLabel(
            flt_inner,
            text="تصفية التذاكر:" if lang == "ar" else "Filter Tickets:",
            font=font_spec(lang, 12, "bold"),
            text_color=t["text_secondary"],
        ).pack(side="right" if lang == "ar" else "left", padx=8)

        ctk.CTkSegmentedButton(
            flt_inner,
            values=list(self._filter_map.keys()),
            variable=self._filter_var,
            selected_color=t["accent_primary"],
            selected_hover_color=t["accent_primary_bright"],
            unselected_color=t["bg_input"],
            text_color=t["text_primary"],
            font=font_spec(lang, 11, "bold"),
            command=lambda _v: self.refresh(),
        ).pack(side="right" if lang == "ar" else "left", padx=6)

        table_card = ctk.CTkFrame(
            self,
            fg_color=t["bg_card"],
            corner_radius=12,
            border_width=1,
            border_color=t["border_subtle"],
        )
        table_card.pack(fill="both", expand=True, padx=24, pady=(0, 20))

        wrap = ctk.CTkFrame(table_card, fg_color="transparent")
        wrap.pack(fill="both", expand=True, padx=12, pady=12)

        style = ttk.Style()
        apply_treeview_theme(style, t, "Maint.Treeview", lang=lang)

        cols = ("id", "serial_number", "designation", "device_type", "issue_date", "description", "action_taken", "status", "cost")
        if lang == "ar":
            cols = tuple(reversed(cols))
        self._cols = cols

        titles = (
            {
                "id": "#",
                "serial_number": "الرقم التسلسلي",
                "designation": "التعيين",
                "device_type": tr(lang, "col_device_type"),
                "issue_date": "تاريخ العطل",
                "description": "وصف العطل",
                "action_taken": "الإجراء المتخذ",
                "status": "الحالة",
                "cost": "التكلفة",
            }
            if lang == "ar"
            else {
                "id": "ID",
                "serial_number": "Serial No.",
                "designation": "Designation",
                "device_type": tr(lang, "col_device_type"),
                "issue_date": "Issue Date",
                "description": "Description",
                "action_taken": "Action Taken",
                "status": "Status",
                "cost": "Cost",
            }
        )
        widths = {
            "id": 50,
            "serial_number": 130,
            "designation": 155,
            "device_type": 120,
            "issue_date": 100,
            "description": 185,
            "action_taken": 165,
            "status": 130,
            "cost": 85,
        }

        self._tree = ttk.Treeview(wrap, columns=cols, show="headings", style="Maint.Treeview")
        for c in cols:
            self._tree.heading(c, text=titles[c])
            self._tree.column(c, width=widths[c], minwidth=50, anchor="e" if lang == "ar" else "w")

        vsb = ttk.Scrollbar(wrap, orient="vertical", command=self._tree.yview)
        hsb = ttk.Scrollbar(wrap, orient="horizontal", command=self._tree.xview)
        self._tree.configure(yscrollcommand=vsb.set, xscrollcommand=hsb.set)
        self._tree.grid(row=0, column=0, sticky="nsew")
        vsb.grid(row=0, column=1, sticky="ns")
        hsb.grid(row=1, column=0, sticky="ew")
        wrap.grid_rowconfigure(0, weight=1)
        wrap.grid_columnconfigure(0, weight=1)

        self._tree.bind("<Double-1>", lambda _e: self._resolve_selected())

        self._empty_label = ctk.CTkLabel(
            wrap,
            text=tr(lang, "empty_maintenance"),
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
        self._resize_after_id = self.after(75, self._apply_responsive_header)

    def _apply_responsive_header(self) -> None:
        self._resize_after_id = None
        w = int(self.winfo_width() or 1000)
        mode = "stacked" if w < 760 else "inline"
        if mode == self._header_mode:
            return
        self._header_mode = mode
        lang = self._lang
        self._title_lbl.pack_forget()
        self._btn_box.pack_forget()
        if mode == "stacked":
            self._title_lbl.pack(fill="x", pady=(0, 8))
            self._btn_box.pack(anchor="e" if lang == "ar" else "w")
        else:
            self._title_lbl.pack(side="right" if lang == "ar" else "left")
            self._btn_box.pack(side="left" if lang == "ar" else "right")

    def refresh(self) -> None:
        status_filter = self._filter_map.get(self._filter_var.get(), "")
        rows = self._db.list_maintenance_logs(status_filter=status_filter)
        self._rows_by_id = {int(r["id"]): r for r in rows}

        for item in self._tree.get_children():
            self._tree.delete(item)

        if not rows:
            self._empty_label.place(relx=0.5, rely=0.5, anchor="center")
            return

        self._empty_label.place_forget()
        for r in rows:
            row_map = {
                "id": r["id"],
                "serial_number": r["serial_number"],
                "designation": r["designation"],
                "device_type": r.get("device_type") or DEFAULT_DEVICE_TYPE,
                "issue_date": r["issue_date"],
                "description": r["description"],
                "action_taken": r["action_taken"] or "—",
                "status": format_status_display(r["status"], self._lang),
                "cost": f"{float(r['cost']):.2f}",
            }
            self._tree.insert("", "end", iid=str(r["id"]), values=[row_map[c] for c in self._cols])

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
        sel = self._tree.selection()
        if not sel:
            self._on_notify(
                "يرجى تحديد تذكرة صيانة" if self._lang == "ar" else "Please select a maintenance ticket first",
                "warning",
            )
            return
        ticket = self._rows_by_id.get(int(sel[0]))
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
