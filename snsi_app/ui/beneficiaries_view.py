"""Beneficiaries management view for creating, editing, and deleting asset beneficiaries."""

from __future__ import annotations

from tkinter import ttk
from typing import Any, Callable, Dict, Optional

import customtkinter as ctk

from ..breathing import BreathingCoordinator
from ..config import font_spec, tr
from ..database import DatabaseManager
from .widgets import (
    BeneficiaryFormDialog,
    BreathingCard,
    ConfirmDialog,
    apply_treeview_theme,
)


class BeneficiariesView(ctk.CTkFrame):
    """Manage user-defined beneficiaries and inspect assigned asset counts."""

    def __init__(
        self,
        master: Any,
        db: DatabaseManager,
        breathing: BreathingCoordinator,
        theme: Dict[str, str],
        lang: str,
        on_notify: Callable[[str, str], None],
    ) -> None:
        super().__init__(master, fg_color="transparent")
        self._db = db
        self._breathing = breathing
        self._theme = theme
        self._lang = lang
        self._on_notify = on_notify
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
            text=tr(lang, "nav_beneficiaries"),
            font=font_spec(lang, 22, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        )
        self._title_lbl.pack(side="right" if lang == "ar" else "left")

        self._btn_box = ctk.CTkFrame(header, fg_color="transparent")
        self._btn_box.pack(side="left" if lang == "ar" else "right")

        ctk.CTkButton(
            self._btn_box,
            text=f"+  {tr(lang, 'btn_add_beneficiary')}",
            height=36,
            corner_radius=9,
            fg_color=t["accent_primary"],
            hover_color=t["accent_primary_bright"],
            text_color=t["text_on_accent"],
            font=font_spec(lang, 12, "bold"),
            command=self._add_beneficiary,
        ).pack(side="left", padx=4)

        ctk.CTkButton(
            self._btn_box,
            text=tr(lang, "btn_edit_asset"),
            height=36,
            corner_radius=9,
            fg_color=t["bg_card"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12, "bold"),
            command=self._edit_selected,
        ).pack(side="left", padx=4)

        ctk.CTkButton(
            self._btn_box,
            text=tr(lang, "btn_delete_asset"),
            height=36,
            corner_radius=9,
            fg_color=t["accent_danger"],
            text_color="#FFFFFF",
            font=font_spec(lang, 12, "bold"),
            command=self._delete_selected,
        ).pack(side="left", padx=4)

        self._apply_responsive_header()

        search_card = BreathingCard(
            self,
            breathing=self._breathing,
            breath_key="ben_search_card",
            theme=t,
            glow_color=t["accent_primary"],
            phase_offset=0.8,
        )
        search_card.pack(fill="x", padx=24, pady=(0, 12))

        self._search_var = ctk.StringVar()
        self._search_var.trace_add("write", lambda *_: self.refresh())

        ctk.CTkEntry(
            search_card,
            textvariable=self._search_var,
            placeholder_text="بحث باسم المستفيد أو القسم..." if lang == "ar" else "Search by beneficiary or department...",
            height=36,
            fg_color=t["bg_input"],
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            justify="right" if lang == "ar" else "left",
            font=font_spec(lang, 12),
        ).pack(fill="x", padx=14, pady=10)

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
        apply_treeview_theme(style, t, "Ben.Treeview", lang=lang)

        cols = ("id", "name", "department", "phone", "notes", "asset_count")
        if lang == "ar":
            cols = tuple(reversed(cols))
        self._cols = cols

        titles = {
            "id": tr(lang, "col_id"),
            "name": tr(lang, "col_beneficiary"),
            "department": tr(lang, "col_department"),
            "phone": tr(lang, "col_phone"),
            "notes": tr(lang, "col_notes"),
            "asset_count": tr(lang, "col_asset_count"),
        }
        widths = {
            "id": 60,
            "name": 190,
            "department": 170,
            "phone": 140,
            "notes": 220,
            "asset_count": 100,
        }

        self._tree = ttk.Treeview(wrap, columns=cols, show="headings", style="Ben.Treeview")
        for c in cols:
            self._tree.heading(c, text=titles[c])
            self._tree.column(c, width=widths[c], minwidth=50, anchor="e" if lang == "ar" else "w")

        vsb = ttk.Scrollbar(wrap, orient="vertical", command=self._tree.yview)
        self._tree.configure(yscrollcommand=vsb.set)
        self._tree.pack(side="left", fill="both", expand=True)
        vsb.pack(side="right", fill="y")

        self._tree.bind("<Double-1>", lambda _e: self._edit_selected())

        self._empty_label = ctk.CTkLabel(
            wrap,
            text=tr(lang, "empty_beneficiaries"),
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
                "name": r["name"],
                "department": r["department"] or "—",
                "phone": r["phone"] or "—",
                "notes": r["notes"] or "—",
                "asset_count": r["asset_count"],
            }
            self._tree.insert("", "end", iid=str(r["id"]), values=[row_map[c] for c in self._cols])

    def _get_selected_id(self) -> Optional[int]:
        sel = self._tree.selection()
        if not sel:
            return None
        try:
            return int(sel[0])
        except ValueError:
            return None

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
        bid = self._get_selected_id()
        if bid is None:
            self._on_notify(
                "يرجى تحديد مستفيد أولاً" if self._lang == "ar" else "Please select a beneficiary first",
                "warning",
            )
            return
        row = self._rows_by_id.get(bid)
        if not row:
            return

        def submit(payload: Dict[str, str]) -> None:
            self._db.update_beneficiary(beneficiary_id=bid, **payload)
            self.refresh()
            self._on_notify(
                "تم تحديث بيانات المستفيد" if self._lang == "ar" else "Beneficiary updated",
                "success",
            )

        BeneficiaryFormDialog(self.winfo_toplevel(), self._theme, self._lang, beneficiary=row, on_submit=submit)

    def _delete_selected(self) -> None:
        bid = self._get_selected_id()
        if bid is None:
            self._on_notify(
                "يرجى تحديد مستفيد للحذف" if self._lang == "ar" else "Please select a beneficiary to delete",
                "warning",
            )
            return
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
            self.refresh()
            self._on_notify(
                "تم حذف المستفيد" if self._lang == "ar" else "Beneficiary deleted",
                "info",
            )

    def destroy(self) -> None:
        if self._resize_after_id is not None:
            try:
                self.after_cancel(self._resize_after_id)
            except Exception:
                pass
            self._resize_after_id = None
        super().destroy()
