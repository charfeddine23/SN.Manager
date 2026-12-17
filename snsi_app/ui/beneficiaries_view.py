"""Beneficiaries management view with Custom SaaS rows, circular AvatarBadges, live asset pills, and pagination."""

from __future__ import annotations

from typing import Any, Callable, Dict, List, Optional

import customtkinter as ctk

from ..breathing import BreathingCoordinator
from ..config import font_spec, tr
from ..database import DatabaseManager
from .icons import get_gradient_strip, get_icon_medallion, get_vector_icon
from .widgets import (
    AVATAR_PRESETS,
    AvatarBadge,
    BeneficiaryFormDialog,
    BreathingCard,
    ConfirmDialog,
    PaginationBar,
    set_hand_cursor,
)

PAGE_SIZE = 12
_PRESET_KEYS = list(AVATAR_PRESETS.keys())


class BeneficiariesView(ctk.CTkFrame):
    """Manage user-defined beneficiaries with Reference SaaS Avatar rows and live assigned asset counts."""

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

        ben_med = get_icon_medallion(
            "beneficiaries",
            accent=t["accent_secondary"],
            bg_surface=t["bg_root"],
            size=38,
            dark_mode=(t["mode"] == "dark"),
        )
        if ben_med is not None:
            ctk.CTkLabel(self._title_wrap, text="", image=ben_med, width=38, height=38).pack(
                side="right" if lang == "ar" else "left",
                padx=(0, 10) if lang == "en" else (10, 0),
            )

        ctk.CTkLabel(
            self._title_wrap,
            text=tr(lang, "nav_beneficiaries"),
            font=font_spec(lang, 24, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(side="right" if lang == "ar" else "left")

        self._count_pill = ctk.CTkLabel(
            self._title_wrap,
            text="0",
            font=font_spec("en", 13, "bold"),
            text_color=t["accent_primary"],
            fg_color=t["accent_soft"],
            corner_radius=9,
            width=48,
            height=28,
        )
        self._count_pill.pack(side="right" if lang == "ar" else "left", padx=10)

        self._btn_box = ctk.CTkFrame(header, fg_color="transparent")
        self._btn_box.pack(side="left" if lang == "ar" else "right")

        ctk.CTkButton(
            self._btn_box,
            text=tr(lang, "btn_add_beneficiary"),
            image=get_vector_icon("plus", t["text_on_accent"], 16),
            compound="right" if lang == "ar" else "left",
            height=40,
            corner_radius=10,
            fg_color=t["accent_primary"],
            hover_color=t["accent_primary_bright"],
            text_color=t["text_on_accent"],
            font=font_spec(lang, 13, "bold"),
            command=self._add_beneficiary,
        ).pack(side="left", padx=4)

        ctk.CTkButton(
            self._btn_box,
            text=tr(lang, "btn_edit_asset"),
            image=get_vector_icon("edit", t["text_primary"], 16),
            compound="right" if lang == "ar" else "left",
            height=40,
            corner_radius=10,
            fg_color=t["bg_card"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            font=font_spec(lang, 13, "bold"),
            command=self._edit_selected,
        ).pack(side="left", padx=4)

        ctk.CTkButton(
            self._btn_box,
            text=tr(lang, "btn_delete_asset"),
            image=get_vector_icon("trash", "#FFFFFF", 16),
            compound="right" if lang == "ar" else "left",
            height=40,
            corner_radius=10,
            fg_color=t["accent_danger"],
            text_color="#FFFFFF",
            font=font_spec(lang, 13, "bold"),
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

        search_inner = ctk.CTkFrame(search_card, fg_color="transparent")
        search_inner.pack(fill="x", padx=16, pady=12)

        ctk.CTkLabel(
            search_inner,
            text="",
            image=get_vector_icon("search", t["text_secondary"], 18),
            width=26,
        ).pack(side="right" if lang == "ar" else "left", padx=(0, 8) if lang == "en" else (8, 0))

        self._search_var = ctk.StringVar()
        self._search_var.trace_add("write", lambda *_: self._on_search())

        ben_search = ctk.CTkEntry(
            search_inner,
            textvariable=self._search_var,
            placeholder_text="بحث باسم المستفيد أو القسم..." if lang == "ar" else "Search by beneficiary or department...",
            height=42,
            fg_color=t["bg_input"],
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            justify="right" if lang == "ar" else "left",
            font=font_spec(lang, 13),
        )
        ben_search.pack(side="right" if lang == "ar" else "left", fill="x", expand=True)
        ben_search.bind("<FocusIn>", lambda _e: ben_search.configure(border_color=t["accent_primary"], border_width=2))
        ben_search.bind("<FocusOut>", lambda _e: ben_search.configure(border_color=t["border_subtle"], border_width=1))

        # SaaS Beneficiaries List Card
        table_card = ctk.CTkFrame(
            self,
            fg_color=t["bg_card"],
            corner_radius=14,
            border_width=1,
            border_color=t["border_subtle"],
        )
        table_card.pack(fill="both", expand=True, padx=24, pady=(0, 20))

        tbl_strip = get_gradient_strip(900, 3, t["accent_secondary"], t["accent_primary"], radius=2)
        if tbl_strip is not None:
            ctk.CTkLabel(table_card, text="", image=tbl_strip, height=3).pack(fill="x", padx=18, pady=(0, 2))

        col_bar = ctk.CTkFrame(table_card, fg_color=t["bg_input"], corner_radius=9, height=38)
        col_bar.pack(fill="x", padx=14, pady=(10, 4))
        col_bar.pack_propagate(False)

        col_specs = [
            ("id", tr(lang, "col_id"), 1),
            ("name", f"{tr(lang, 'col_beneficiary')} / {tr(lang, 'col_department')}", 3),
            ("phone", tr(lang, "col_phone"), 2),
            ("notes", tr(lang, "col_notes"), 3),
            ("asset_count", tr(lang, "col_asset_count"), 1),
            ("actions", "", 1),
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
                anchor=anchor if ckey in ("name", "notes") else "center",
            ).grid(row=0, column=idx, sticky="ew", padx=8, pady=7)

        self._scroll_area = ctk.CTkScrollableFrame(table_card, fg_color="transparent")
        self._scroll_area.pack(fill="both", expand=True, padx=12, pady=(0, 4))

        ctk.CTkFrame(table_card, height=1, fg_color=t["border_subtle"]).pack(fill="x", padx=14)
        self._pagination = PaginationBar(table_card, t, lang, on_page_change=self._go_to_page)
        self._pagination.pack(fill="x", padx=14, pady=(2, 8))

    def _on_search(self) -> None:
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
                text=tr(lang, "empty_beneficiaries"),
                font=font_spec(lang, 13),
                text_color=t["text_muted"],
            ).pack(pady=48)
            return

        for idx, r in enumerate(page_rows):
            self._build_row(r, is_last=(idx == len(page_rows) - 1))

    def _select_row(self, bid: int) -> None:
        self._selected_id = bid
        self._render_rows()

    def _build_row(self, row: Dict[str, Any], is_last: bool) -> None:
        t = self._theme
        lang = self._lang
        anchor = "e" if lang == "ar" else "w"
        bid = int(row["id"])
        selected = bid == self._selected_id
        preset = _PRESET_KEYS[bid % len(_PRESET_KEYS)]

        row_box = ctk.CTkFrame(
            self._scroll_area,
            fg_color=t["accent_soft"] if selected else "transparent",
            corner_radius=11,
            border_width=1 if selected else 0,
            border_color=t["accent_primary"] if selected else t["border_subtle"],
            height=66,
        )
        row_box.pack(fill="x", pady=1)
        row_box.pack_propagate(False)

        def on_enter(_e: Any) -> None:
            if bid != self._selected_id:
                row_box.configure(fg_color=t["bg_card_hover"])

        def on_leave(_e: Any) -> None:
            if bid != self._selected_id:
                row_box.configure(fg_color="transparent")

        def on_click(_e: Any = None) -> None:
            self._select_row(bid)

        def on_dbl(_e: Any = None) -> None:
            self._selected_id = bid
            self._edit_by_id(bid)

        for c_i, (ckey, _ctitle, wt) in enumerate(self._col_specs):
            row_box.grid_columnconfigure(c_i, weight=wt)
            cell = ctk.CTkFrame(row_box, fg_color="transparent")
            cell.grid(row=0, column=c_i, sticky="nsew", padx=6, pady=6)

            if ckey == "id":
                ctk.CTkLabel(
                    cell,
                    text=f"#{bid}",
                    font=font_spec("en", 12, "bold"),
                    text_color=t["accent_primary"] if selected else t["text_muted"],
                ).pack(expand=True)
            elif ckey == "name":
                name_str = str(row["name"])
                dept_str = str(row.get("department") or "").strip() or ("قسم غير محدد" if lang == "ar" else "No department")
                parts = name_str.split()
                AvatarBadge(
                    cell,
                    first_name=parts[0] if parts else name_str,
                    last_name=parts[1] if len(parts) > 1 else "",
                    username=name_str,
                    avatar_data=preset,
                    size=38,
                    bg_color=t["bg_card"],
                    border_color=t["accent_primary"] if selected else t["border_subtle"],
                ).pack(side="right" if lang == "ar" else "left", padx=(0, 9) if lang == "en" else (9, 0), pady=4)

                txt_col = ctk.CTkFrame(cell, fg_color="transparent")
                txt_col.pack(side="right" if lang == "ar" else "left", fill="x", expand=True)
                ctk.CTkLabel(
                    txt_col,
                    text=name_str,
                    font=font_spec(lang, 13, "bold", text=name_str),
                    text_color=t["text_primary"],
                    anchor=anchor,
                ).pack(fill="x")
                ctk.CTkLabel(
                    txt_col,
                    text=dept_str,
                    font=font_spec(lang, 11, text=dept_str),
                    text_color=t["text_secondary"],
                    anchor=anchor,
                ).pack(fill="x")
            elif ckey == "phone":
                ph = str(row.get("phone") or "").strip() or "—"
                ctk.CTkLabel(
                    cell,
                    text=ph,
                    font=font_spec("en", 12),
                    text_color=t["text_primary"] if ph != "—" else t["text_muted"],
                ).pack(expand=True)
            elif ckey == "notes":
                notes = str(row.get("notes") or "").strip() or "—"
                ctk.CTkLabel(
                    cell,
                    text=notes,
                    font=font_spec(lang, 12, text=notes),
                    text_color=t["text_secondary"] if notes != "—" else t["text_muted"],
                    anchor=anchor,
                ).pack(fill="x", expand=True)
            elif ckey == "asset_count":
                cnt = int(row.get("asset_count") or 0)
                ctk.CTkLabel(
                    cell,
                    text=str(cnt),
                    font=font_spec("en", 12, "bold"),
                    fg_color=t["accent_soft"] if cnt > 0 else t["bg_input"],
                    text_color=t["accent_primary"] if cnt > 0 else t["text_muted"],
                    corner_radius=11,
                    width=42,
                    height=28,
                ).pack(expand=True)
            elif ckey == "actions":
                act = ctk.CTkFrame(cell, fg_color="transparent")
                act.pack(expand=True)
                ctk.CTkButton(
                    act,
                    text="",
                    image=get_vector_icon("edit", t["text_primary"], 15),
                    width=32,
                    height=32,
                    corner_radius=8,
                    fg_color=t["bg_input"],
                    hover_color=t["bg_card_hover"],
                    cursor="hand2",
                    command=lambda b=bid: self._edit_by_id(b),
                ).pack(side="left", padx=3)
                ctk.CTkButton(
                    act,
                    text="",
                    image=get_vector_icon("trash", t["accent_danger"], 15),
                    width=32,
                    height=32,
                    corner_radius=8,
                    fg_color=t["bg_input"],
                    hover_color=t["badge_retired_bg"],
                    cursor="hand2",
                    command=lambda b=bid: self._delete_by_id(b),
                ).pack(side="left", padx=3)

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
        row_box.bind("<Leave>", on_leave)
        set_hand_cursor(row_box, recursive=True)

        if not is_last:
            ctk.CTkFrame(self._scroll_area, height=1, fg_color=t["border_subtle"]).pack(fill="x", padx=6)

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

    def destroy(self) -> None:
        if self._resize_after_id is not None:
            try:
                self.after_cancel(self._resize_after_id)
            except Exception:
                pass
            self._resize_after_id = None
        super().destroy()
