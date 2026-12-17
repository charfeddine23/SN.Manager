"""Full CRUD Assets Registry view with all 9 required columns, device_type filters, JSON import, and Excel/CSV/PDF/A4 Print export."""

from __future__ import annotations

from pathlib import Path
from tkinter import filedialog, ttk
from typing import Any, Callable, Dict, List, Optional

import customtkinter as ctk

from ..breathing import BreathingCoordinator
from ..config import (
    ASSET_STATUSES,
    DEFAULT_DEVICE_TYPE,
    DEVICE_TYPES,
    font_spec,
    format_status_display,
    get_device_glyph,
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
from .widgets import (
    AssetFormDialog,
    AssetHistoryDialog,
    BreathingCard,
    ConfirmDialog,
    DuplicatePolicyDialog,
    ImportSummaryDialog,
    apply_treeview_theme,
)


class AssetsView(ctk.CTkFrame):
    """Assets Registry displaying all 9 required columns with CRUD, filters, JSON import, and exports."""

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
        self._action_buttons: List[ctk.CTkButton] = []
        self._filter_items: List[tuple[Optional[ctk.CTkLabel], Any]] = []
        self._layout_mode: str = ""
        self._resize_after_id: Optional[str] = None

        self._build_ui()
        self.bind("<Configure>", self._on_configure)
        self.refresh()

    def _build_ui(self) -> None:
        t = self._theme
        lang = self._lang
        anchor = "e" if lang == "ar" else "w"
        justify = "right" if lang == "ar" else "left"

        # Page Title + Live Count Pill
        header = ctk.CTkFrame(self, fg_color="transparent")
        header.pack(fill="x", padx=24, pady=(18, 6))

        title_row = ctk.CTkFrame(header, fg_color="transparent")
        title_row.pack(fill="x")

        ctk.CTkLabel(
            title_row,
            text=tr(lang, "nav_assets"),
            font=font_spec(lang, 22, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(side="right" if lang == "ar" else "left")

        self._count_pill = ctk.CTkLabel(
            title_row,
            text="0",
            font=font_spec("en", 12, "bold"),
            text_color=t["accent_primary"],
            fg_color=t["accent_soft"],
            corner_radius=8,
            width=46,
            height=24,
        )
        self._count_pill.pack(side="right" if lang == "ar" else "left", padx=10)

        self._actions_frame = ctk.CTkFrame(self, fg_color="transparent")
        self._actions_frame.pack(fill="x", padx=21, pady=(4, 10))

        btn_specs = [
            (f"+ {tr(lang, 'btn_add_asset')}", t["accent_primary"], t["text_on_accent"], self.open_add_dialog),
            (tr(lang, "btn_edit_asset"), t["bg_card"], t["text_primary"], self._open_edit_selected),
            ("سجل الجهاز" if lang == "ar" else "Device History", t["bg_card"], t["accent_primary"], self._open_history_selected),
            (tr(lang, "btn_delete_asset"), t["accent_danger"], "#FFFFFF", self._delete_selected),
            (tr(lang, "btn_import_json"), t["accent_secondary"], "#FFFFFF", self._import_json),
            (tr(lang, "btn_export_pdf"), t["bg_card"], t["text_primary"], self._export_pdf),
            (tr(lang, "btn_print_a4"), t["bg_card"], t["text_primary"], self._print_a4),
            (tr(lang, "btn_export_xlsx"), t["bg_card"], t["text_primary"], self._export_excel),
            (tr(lang, "btn_export_csv"), t["bg_card"], t["text_primary"], self._export_csv),
        ]
        for text, bg, fg, cmd in btn_specs:
            btn = ctk.CTkButton(
                self._actions_frame,
                text=text,
                height=35,
                corner_radius=9,
                fg_color=bg,
                hover_color=t["bg_card_hover"] if bg == t["bg_card"] else t["accent_primary_bright"],
                border_width=1 if bg == t["bg_card"] else 0,
                border_color=t["border_subtle"],
                text_color=fg,
                font=font_spec(lang, 11, "bold", text=text),
                command=cmd,
            )
            self._action_buttons.append(btn)

        # Search & Multi-Filter Card (includes Device Type / صنف الجهاز)
        filter_card = BreathingCard(
            self,
            breathing=self._breathing,
            breath_key="assets_filter_card",
            theme=t,
            glow_color=t["accent_primary"],
            phase_offset=1.0,
        )
        filter_card.pack(fill="x", padx=24, pady=(0, 12))

        self._filter_row = ctk.CTkFrame(filter_card, fg_color="transparent")
        self._filter_row.pack(fill="x", padx=12, pady=10)

        lbl_serial = ctk.CTkLabel(self._filter_row, text=tr(lang, "col_serial"), font=font_spec(lang, 11, "bold"), text_color=t["text_secondary"], anchor=anchor)
        lbl_c12 = ctk.CTkLabel(self._filter_row, text=tr(lang, "filter_c12"), font=font_spec(lang, 11, "bold"), text_color=t["text_secondary"], anchor=anchor)
        lbl_dtype = ctk.CTkLabel(self._filter_row, text=tr(lang, "filter_device_type"), font=font_spec(lang, 11, "bold"), text_color=t["text_secondary"], anchor=anchor)
        lbl_status = ctk.CTkLabel(self._filter_row, text=tr(lang, "filter_status"), font=font_spec(lang, 11, "bold"), text_color=t["text_secondary"], anchor=anchor)
        lbl_ben = ctk.CTkLabel(self._filter_row, text=tr(lang, "filter_beneficiary"), font=font_spec(lang, 11, "bold"), text_color=t["text_secondary"], anchor=anchor)
        lbl_des = ctk.CTkLabel(self._filter_row, text=tr(lang, "filter_designation"), font=font_spec(lang, 11, "bold"), text_color=t["text_secondary"], anchor=anchor)
        lbl_sup = ctk.CTkLabel(self._filter_row, text=tr(lang, "filter_supplier"), font=font_spec(lang, 11, "bold"), text_color=t["text_secondary"], anchor=anchor)

        self._serial_var = ctk.StringVar()
        self._c12_var = ctk.StringVar()
        self._dtype_var = ctk.StringVar(value=tr(lang, "filter_all"))
        self._status_var = ctk.StringVar(value=tr(lang, "filter_all"))
        self._beneficiary_var = ctk.StringVar(value=tr(lang, "filter_all"))
        self._designation_var = ctk.StringVar(value=tr(lang, "filter_all"))
        self._supplier_var = ctk.StringVar(value=tr(lang, "filter_all"))

        self._serial_var.trace_add("write", lambda *_: self._apply_filters())
        self._c12_var.trace_add("write", lambda *_: self._apply_filters())

        self._serial_entry = ctk.CTkEntry(
            self._filter_row,
            textvariable=self._serial_var,
            placeholder_text=tr(lang, "search_serial_placeholder"),
            height=34,
            fg_color=t["bg_input"],
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            justify=justify,
            font=font_spec("en", 11),
        )

        self._c12_entry = ctk.CTkEntry(
            self._filter_row,
            textvariable=self._c12_var,
            placeholder_text=tr(lang, "filter_c12"),
            height=34,
            fg_color=t["bg_input"],
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            justify=justify,
            font=font_spec("en", 11),
        )

        self._dtype_menu = ctk.CTkOptionMenu(
            self._filter_row,
            values=[tr(lang, "filter_all"), *DEVICE_TYPES],
            variable=self._dtype_var,
            height=34,
            fg_color=t["bg_input"],
            button_color=t["accent_primary"],
            text_color=t["text_primary"],
            font=font_spec(lang, 11),
            command=lambda _v: self._apply_filters(),
        )

        self._status_display_to_canon: Dict[str, str] = {tr(lang, "filter_all"): ""}
        status_opts = [tr(lang, "filter_all")]
        for s in ASSET_STATUSES:
            disp = format_status_display(s, lang)
            self._status_display_to_canon[disp] = s
            status_opts.append(disp)

        self._status_menu = ctk.CTkOptionMenu(
            self._filter_row,
            values=status_opts,
            variable=self._status_var,
            height=34,
            fg_color=t["bg_input"],
            button_color=t["accent_primary"],
            text_color=t["text_primary"],
            font=font_spec(lang, 11),
            command=lambda _v: self._apply_filters(),
        )

        self._beneficiary_menu = ctk.CTkOptionMenu(
            self._filter_row,
            values=[tr(lang, "filter_all")],
            variable=self._beneficiary_var,
            height=34,
            fg_color=t["bg_input"],
            button_color=t["accent_primary"],
            text_color=t["text_primary"],
            font=font_spec(lang, 11),
            command=lambda _v: self._apply_filters(),
        )

        self._designation_menu = ctk.CTkOptionMenu(
            self._filter_row,
            values=[tr(lang, "filter_all")],
            variable=self._designation_var,
            height=34,
            fg_color=t["bg_input"],
            button_color=t["accent_primary"],
            text_color=t["text_primary"],
            font=font_spec(lang, 11),
            command=lambda _v: self._apply_filters(),
        )

        self._supplier_menu = ctk.CTkOptionMenu(
            self._filter_row,
            values=[tr(lang, "filter_all")],
            variable=self._supplier_var,
            height=34,
            fg_color=t["bg_input"],
            button_color=t["accent_primary"],
            text_color=t["text_primary"],
            font=font_spec(lang, 11),
            command=lambda _v: self._apply_filters(),
        )

        reset_btn = ctk.CTkButton(
            self._filter_row,
            text=tr(lang, "btn_reset_filters"),
            height=34,
            fg_color=t["bg_card"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_secondary"],
            font=font_spec(lang, 11, "bold"),
            command=self._reset_filters,
        )

        self._filter_items = [
            (lbl_serial, self._serial_entry),
            (lbl_c12, self._c12_entry),
            (lbl_dtype, self._dtype_menu),
            (lbl_status, self._status_menu),
            (lbl_ben, self._beneficiary_menu),
            (lbl_des, self._designation_menu),
            (lbl_sup, self._supplier_menu),
            (None, reset_btn),
        ]
        self._apply_responsive_layout()

        # Data Table Container (All 9 Required Columns)
        table_card = ctk.CTkFrame(
            self,
            fg_color=t["bg_card"],
            corner_radius=12,
            border_width=1,
            border_color=t["border_subtle"],
        )
        table_card.pack(fill="both", expand=True, padx=24, pady=(0, 20))

        tree_wrap = ctk.CTkFrame(table_card, fg_color="transparent")
        tree_wrap.pack(fill="both", expand=True, padx=12, pady=12)

        style = ttk.Style()
        apply_treeview_theme(style, t, "Assets.Treeview", lang=lang)

        cols = (
            "id",
            "serial_number",
            "designation",
            "device_type",
            "beneficiary",
            "supplier",
            "status",
            "receipt_date",
            "c12_voucher_no",
        )
        if lang == "ar":
            cols = tuple(reversed(cols))
        self._cols = cols

        self._tree = ttk.Treeview(tree_wrap, columns=cols, show="headings", style="Assets.Treeview")

        col_titles = {
            "id": tr(lang, "col_id"),
            "serial_number": tr(lang, "col_serial"),
            "designation": tr(lang, "col_designation"),
            "device_type": tr(lang, "col_device_type"),
            "beneficiary": tr(lang, "col_beneficiary"),
            "supplier": tr(lang, "col_supplier"),
            "status": tr(lang, "col_status"),
            "receipt_date": tr(lang, "col_receipt_date"),
            "c12_voucher_no": tr(lang, "col_c12"),
        }
        col_widths = {
            "id": 56,
            "serial_number": 140,
            "designation": 180,
            "device_type": 130,
            "beneficiary": 135,
            "supplier": 130,
            "status": 140,
            "receipt_date": 110,
            "c12_voucher_no": 120,
        }
        for c in cols:
            self._tree.heading(c, text=col_titles[c])
            self._tree.column(c, width=col_widths[c], minwidth=55, anchor="e" if lang == "ar" else "w")

        vsb = ttk.Scrollbar(tree_wrap, orient="vertical", command=self._tree.yview)
        hsb = ttk.Scrollbar(tree_wrap, orient="horizontal", command=self._tree.xview)
        self._tree.configure(yscrollcommand=vsb.set, xscrollcommand=hsb.set)

        self._tree.grid(row=0, column=0, sticky="nsew")
        vsb.grid(row=0, column=1, sticky="ns")
        hsb.grid(row=1, column=0, sticky="ew")
        tree_wrap.grid_rowconfigure(0, weight=1)
        tree_wrap.grid_columnconfigure(0, weight=1)

        self._tree.bind("<Double-1>", lambda _e: self._open_edit_selected())

        self._empty_label = ctk.CTkLabel(
            tree_wrap,
            text=tr(lang, "empty_assets"),
            font=font_spec(lang, 13),
            text_color=t["text_muted"],
        )

    def apply_external_search(self, query: str) -> None:
        self._serial_var.set(query)

    def _on_configure(self, event: Any) -> None:
        if event.widget is not self:
            return
        if self._resize_after_id is not None:
            try:
                self.after_cancel(self._resize_after_id)
            except Exception:
                pass
        self._resize_after_id = self.after(75, self._apply_responsive_layout)

    def _apply_responsive_layout(self) -> None:
        self._resize_after_id = None
        if not self._action_buttons or not self._filter_items:
            return
        w = int(self.winfo_width() or 1160)
        mode = "wide" if w >= 1140 else ("medium" if w >= 820 else "compact")
        if mode == self._layout_mode:
            return
        self._layout_mode = mode

        btn_cols = 9 if mode == "wide" else (5 if mode == "medium" else 3)
        for c in range(9):
            self._actions_frame.grid_columnconfigure(c, weight=1 if c < btn_cols else 0)
        for idx, btn in enumerate(self._action_buttons):
            btn.grid(row=idx // btn_cols, column=idx % btn_cols, sticky="ew", padx=3, pady=3)

        flt_cols = 8 if mode == "wide" else (4 if mode == "medium" else 2)
        for c in range(8):
            self._filter_row.grid_columnconfigure(
                c,
                weight=1 if c < flt_cols else 0,
                uniform="flt" if c < flt_cols else "",
            )
        for idx, (lbl, widget) in enumerate(self._filter_items):
            r_pair = (idx // flt_cols) * 2
            col = idx % flt_cols
            if lbl is not None:
                lbl.grid(row=r_pair, column=col, sticky="ew", padx=6, pady=(4 if r_pair > 0 else 0, 2))
            widget.grid(row=r_pair + 1, column=col, sticky="ew", padx=4, pady=(0, 4))

    def refresh(self) -> None:
        all_lbl = tr(self._lang, "filter_all")
        opts = self._db.get_filter_options()
        dtype_vals = [all_lbl, *dict.fromkeys([*DEVICE_TYPES, *opts.get("device_types", [])])]
        self._dtype_menu.configure(values=dtype_vals)
        self._beneficiary_menu.configure(values=[all_lbl, *opts["beneficiaries"]])
        self._designation_menu.configure(values=[all_lbl, *opts["designations"]])
        self._supplier_menu.configure(values=[all_lbl, *opts["suppliers"]])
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

        for item in self._tree.get_children():
            self._tree.delete(item)

        if not rows:
            self._empty_label.place(relx=0.5, rely=0.5, anchor="center")
            return

        self._empty_label.place_forget()
        for r in rows:
            d_type = r.get("device_type") or DEFAULT_DEVICE_TYPE
            row_map = {
                "id": r["id"],
                "serial_number": r["serial_number"],
                "designation": r["designation"],
                "device_type": f"{get_device_glyph(d_type)}  {d_type}",
                "beneficiary": r["beneficiary"] or "—",
                "supplier": r["supplier"] or "—",
                "status": format_status_display(r["status"], self._lang),
                "receipt_date": r["receipt_date"] or "—",
                "c12_voucher_no": r["c12_voucher_no"] or "—",
            }
            self._tree.insert("", "end", iid=str(r["id"]), values=[row_map[c] for c in self._cols])

    def _get_selected_asset_id(self) -> Optional[int]:
        sel = self._tree.selection()
        if not sel:
            return None
        try:
            return int(sel[0])
        except ValueError:
            return None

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
        asset_id = self._get_selected_asset_id()
        if asset_id is None:
            self._on_notify(
                "يرجى تحديد سجل أولاً" if self._lang == "ar" else "Please select an asset row first",
                "warning",
            )
            return
        asset = self._db.get_asset_by_id(asset_id)
        if not asset:
            return

        def submit(payload: Dict[str, str]) -> None:
            self._db.update_asset(asset_id=asset_id, **payload)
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
        asset_id = self._get_selected_asset_id()
        if asset_id is None:
            self._on_notify(
                "يرجى تحديد جهاز لعرض سجله" if self._lang == "ar" else "Please select a device first",
                "warning",
            )
            return
        history = self._db.get_asset_history(asset_id)
        AssetHistoryDialog(self.winfo_toplevel(), self._theme, self._lang, history)

    def _delete_selected(self) -> None:
        asset_id = self._get_selected_asset_id()
        if asset_id is None:
            self._on_notify(
                "يرجى تحديد سجل للحذف" if self._lang == "ar" else "Please select an asset row to delete",
                "warning",
            )
            return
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
