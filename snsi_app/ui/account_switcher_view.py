"""Microsoft 365-style Sign-In & Mandatory Account Switcher screen (Fluent UI)."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Callable, Dict, List, Optional

import customtkinter as ctk

from ..breathing import BreathingCoordinator
from ..config import APP_NAME, APP_SUBTITLE_AR, APP_SUBTITLE_EN, APP_VERSION, font_spec, tr
from ..database import MAX_ACCOUNTS, DatabaseManager
from .icons import get_brand_crest, get_vector_icon
from .widgets import AvatarBadge, ConfirmDialog, attach_focus_glow, make_hairline_divider, set_hand_cursor


class AccountSwitcherView(ctk.CTkFrame):
    """
    Centered Microsoft 365 Sign-In Card with account list, mandatory password verification,
    and clean Fluent utility bar. Shown on launch and whenever the session is locked.
    """

    def __init__(
        self,
        master: Any,
        db: DatabaseManager,
        breathing: BreathingCoordinator,
        theme: Dict[str, str],
        lang: str,
        on_unlock_account: Callable[[int], None],
        on_create_new: Callable[[], None],
        on_toggle_lang: Callable[[str], None],
        on_toggle_theme: Callable[[str], None],
        on_toggle_fullscreen: Callable[[], None],
        is_fullscreen: bool = True,
    ) -> None:
        chrome_bg = theme.get("bg_chrome", theme["bg_root"])
        super().__init__(master, fg_color=chrome_bg, corner_radius=0)
        self._db = db
        self._breathing = breathing
        self._theme = theme
        self._lang = lang
        self._on_unlock_account = on_unlock_account
        self._on_create_new = on_create_new
        self._on_toggle_lang = on_toggle_lang
        self._on_toggle_theme = on_toggle_theme
        self._on_toggle_fullscreen = on_toggle_fullscreen
        self._is_fullscreen = is_fullscreen

        self._accounts: List[Dict[str, Any]] = self._db.list_user_accounts()
        self._selected_id: Optional[int] = int(self._accounts[0]["id"]) if self._accounts else None
        self._account_rows: Dict[int, ctk.CTkFrame] = {}
        self._account_bars: Dict[int, ctk.CTkFrame] = {}
        self._show_pw = False

        self._build_ui()

    def _build_ui(self) -> None:
        for child in list(self.winfo_children()):
            child.destroy()
        self._account_rows.clear()
        self._account_bars.clear()

        self._accounts = self._db.list_user_accounts()
        if self._accounts and (
            self._selected_id is None
            or all(int(a["id"]) != self._selected_id for a in self._accounts)
        ):
            self._selected_id = int(self._accounts[0]["id"])

        t = self._theme
        lang = self._lang
        chrome_bg = t.get("bg_chrome", t["bg_root"])
        anchor = "e" if lang == "ar" else "w"
        brand_side = "right" if lang == "ar" else "left"
        ctrl_side = "left" if lang == "ar" else "right"

        # 1. Clean 50px Top Utility Chrome Bar
        top_bar = ctk.CTkFrame(self, height=50, corner_radius=0, fg_color=chrome_bg)
        top_bar.pack(side="top", fill="x")
        top_bar.pack_propagate(False)

        brand_wrap = ctk.CTkFrame(top_bar, fg_color="transparent")
        brand_wrap.pack(side=brand_side, padx=16, pady=8)

        crest_sm = get_brand_crest(30, t["accent_primary"], t["accent_secondary"])
        if crest_sm is not None:
            ctk.CTkLabel(brand_wrap, text="", image=crest_sm, width=30, height=30).pack(
                side=brand_side, padx=(0, 10) if lang == "en" else (10, 0)
            )
        ctk.CTkLabel(
            brand_wrap,
            text=f"{APP_NAME}  ·  {APP_VERSION}",
            font=font_spec("en", 14, "bold"),
            text_color=t["text_primary"],
        ).pack(side=brand_side)

        ctrl_wrap = ctk.CTkFrame(top_bar, fg_color="transparent")
        ctrl_wrap.pack(side=ctrl_side, padx=14, pady=8)

        fs_txt = tr(lang, "btn_exit_fullscreen") if self._is_fullscreen else tr(lang, "btn_fullscreen")
        ctk.CTkButton(
            ctrl_wrap,
            text=fs_txt,
            image=get_vector_icon("fullscreen", t["text_primary"], 15),
            compound=brand_side,
            height=34,
            corner_radius=4,
            fg_color=t["bg_surface"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12, "bold"),
            command=self._on_toggle_fullscreen,
        ).pack(side="left", padx=4)

        next_theme = "dark" if t["mode"] == "light" else "light"
        theme_icon = "moon" if t["mode"] == "light" else "sun"
        ctk.CTkButton(
            ctrl_wrap,
            text=tr(lang, "settings_theme_dark" if next_theme == "dark" else "settings_theme_light"),
            image=get_vector_icon(theme_icon, t["text_primary"], 15),
            compound=brand_side,
            height=34,
            corner_radius=4,
            fg_color=t["bg_surface"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12, "bold"),
            command=lambda: self._on_toggle_theme(next_theme),
        ).pack(side="left", padx=4)

        next_lang = "en" if lang == "ar" else "ar"
        ctk.CTkButton(
            ctrl_wrap,
            text="English" if lang == "ar" else "العربية",
            height=34,
            width=92,
            corner_radius=4,
            fg_color=t["bg_surface"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["accent_primary"],
            font=font_spec("en" if next_lang == "en" else "ar", 13, "bold"),
            command=lambda: self._on_toggle_lang(next_lang),
        ).pack(side="left", padx=4)

        ctk.CTkFrame(self, height=1, fg_color=t["border_subtle"], corner_radius=0).pack(side="top", fill="x")

        # Bottom thin status strip on sign-in screen
        ctk.CTkFrame(self, height=1, fg_color=t["border_subtle"], corner_radius=0).pack(side="bottom", fill="x")
        foot_bar = ctk.CTkFrame(self, height=28, corner_radius=0, fg_color=chrome_bg)
        foot_bar.pack(side="bottom", fill="x")
        foot_bar.pack_propagate(False)
        ctk.CTkLabel(
            foot_bar,
            text=tr(lang, "status_bar_state") if self._db.is_connected() else tr(lang, "status_bar_disconnected"),
            font=font_spec(lang, 12, "bold"),
            text_color=t["accent_success"] if self._db.is_connected() else t["accent_danger"],
        ).pack(side=brand_side, padx=14)
        ctk.CTkLabel(
            foot_bar,
            text=f"{tr(lang, 'status_bar_path')}: {self._db.db_path}",
            font=font_spec("en", 12),
            text_color=t["text_secondary"],
        ).pack(side=brand_side, padx=12)
        ctk.CTkLabel(
            foot_bar,
            text=f"{datetime.now().strftime('%Y-%m-%d')}  ·  {APP_VERSION}",
            font=font_spec("en", 12),
            text_color=t["text_muted"],
        ).pack(side=ctrl_side, padx=14)

        # 2. Centered Microsoft 365 Sign-In Card
        scroll = ctk.CTkScrollableFrame(self, fg_color="transparent")
        scroll.pack(fill="both", expand=True)

        center_wrap = ctk.CTkFrame(scroll, fg_color="transparent")
        center_wrap.pack(expand=True, fill="x", pady=32)

        card = ctk.CTkFrame(
            center_wrap,
            width=580,
            corner_radius=8,
            fg_color=t["bg_surface"],
            border_width=1,
            border_color=t["border_subtle"],
        )
        card.pack(padx=20, pady=12)

        # Thin 3px Microsoft Blue/Green top rule
        ctk.CTkFrame(card, height=3, fg_color=t["accent_primary"], corner_radius=0).pack(fill="x")

        body = ctk.CTkFrame(card, fg_color="transparent")
        body.pack(fill="both", expand=True, padx=34, pady=26)

        # Brand identity header inside Sign-In Card
        hdr_row = ctk.CTkFrame(body, fg_color="transparent")
        hdr_row.pack(fill="x", pady=(0, 14))

        crest_lg = get_brand_crest(40, t["accent_primary"], t["accent_secondary"])
        if crest_lg is not None:
            ctk.CTkLabel(hdr_row, text="", image=crest_lg, width=40, height=40).pack(
                side=brand_side, padx=(0, 12) if lang == "en" else (12, 0)
            )
        hdr_txt = ctk.CTkFrame(hdr_row, fg_color="transparent")
        hdr_txt.pack(side=brand_side, fill="x", expand=True)
        ctk.CTkLabel(
            hdr_txt,
            text=APP_NAME,
            font=font_spec("en", 17, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="x")
        ctk.CTkLabel(
            hdr_txt,
            text=APP_SUBTITLE_AR if lang == "ar" else APP_SUBTITLE_EN,
            font=font_spec(lang, 13),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x")

        ctk.CTkLabel(
            body,
            text=tr(lang, "accounts_hub_title"),
            font=font_spec(lang, 23, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="x", pady=(4, 2))
        ctk.CTkLabel(
            body,
            text=f"{tr(lang, 'accounts_hub_sub')}  ({len(self._accounts)} / {MAX_ACCOUNTS})",
            font=font_spec(lang, 13),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", pady=(0, 14))

        if self._db.has_default_admin_notice():
            hint_box = ctk.CTkFrame(
                body,
                fg_color=t["accent_soft"],
                corner_radius=4,
                border_width=1,
                border_color=t["accent_primary"],
            )
            hint_box.pack(fill="x", pady=(0, 14))
            hint_txt = (
                "الحساب الافتراضي الأولي: اسم المستخدم admin  |  كلمة السر: admin1234"
                if lang == "ar"
                else "Initial Admin: username 'admin'  |  password 'admin1234'"
            )
            ctk.CTkLabel(
                hint_box,
                text=hint_txt,
                font=font_spec(lang, 12, "bold"),
                text_color=t["accent_primary"],
                wraplength=500,
                anchor=anchor,
            ).pack(fill="x", padx=14, pady=9)

        # Clean Microsoft Account Picker List
        list_wrap = ctk.CTkFrame(body, fg_color="transparent")
        list_wrap.pack(fill="x", pady=(0, 10))

        for acc in self._accounts:
            self._build_account_row(list_wrap, acc, len(self._accounts), t, lang)

        if len(self._accounts) < MAX_ACCOUNTS:
            add_row = ctk.CTkButton(
                list_wrap,
                text=f"+  {tr(lang, 'btn_new_account')} ({len(self._accounts)}/{MAX_ACCOUNTS})",
                height=40,
                corner_radius=4,
                anchor=anchor,
                fg_color=t["bg_toolbar"],
                hover_color=t["bg_card_hover"],
                border_width=1,
                border_color=t["border_subtle"],
                text_color=t["accent_primary"],
                font=font_spec(lang, 13, "bold"),
                command=self._on_create_new,
            )
            add_row.pack(fill="x", pady=(6, 0))

        make_hairline_divider(body, t, pady=(8, 14))

        # Mandatory Password Verification Section
        selected_acc = next(
            (a for a in self._accounts if int(a["id"]) == self._selected_id),
            self._accounts[0] if self._accounts else None,
        )
        if selected_acc:
            self._selected_user_lbl = ctk.CTkLabel(
                body,
                text=f"{selected_acc['first_name']} {selected_acc['last_name']}  (@{selected_acc['username']})",
                font=font_spec(lang, 15, "bold", text=str(selected_acc["first_name"])),
                text_color=t["text_primary"],
                anchor=anchor,
            )
            self._selected_user_lbl.pack(fill="x", pady=(0, 2))

            ctk.CTkLabel(
                body,
                text="أدخل كلمة السر للمتابعة *" if lang == "ar" else "Enter password *",
                font=font_spec(lang, 13, "bold"),
                text_color=t["text_secondary"],
                anchor=anchor,
            ).pack(fill="x", pady=(0, 6))

            self._pw_entry = ctk.CTkEntry(
                body,
                height=40,
                width=512,
                corner_radius=4,
                fg_color=t["bg_input"],
                border_width=1,
                border_color=t["border_subtle"],
                text_color=t["text_primary"],
                show="" if self._show_pw else "*",
                placeholder_text=tr(lang, "onb_password"),
                font=font_spec("en", 14),
            )
            self._pw_entry.pack(fill="x")
            self._pw_entry.bind("<Return>", lambda _e: self._submit_login())
            attach_focus_glow(self._pw_entry, t)
            self.after(100, self._safe_focus_pw)

            opts_row = ctk.CTkFrame(body, fg_color="transparent")
            opts_row.pack(fill="x", pady=(10, 4))

            self._show_pw_var = ctk.BooleanVar(value=self._show_pw)
            ctk.CTkCheckBox(
                opts_row,
                text="إظهار كلمة السر" if lang == "ar" else "Show password",
                variable=self._show_pw_var,
                font=font_spec(lang, 12),
                text_color=t["text_secondary"],
                fg_color=t["accent_primary"],
                border_width=1,
                command=self._toggle_pw,
            ).pack(side=brand_side)

            self._login_err = ctk.CTkLabel(
                body,
                text="",
                font=font_spec(lang, 13, "bold"),
                text_color=t["accent_danger"],
                anchor=anchor,
            )
            self._login_err.pack(fill="x", pady=(2, 8))

            ctk.CTkButton(
                body,
                text="تسجيل الدخول" if lang == "ar" else "Sign in",
                image=get_vector_icon("lock", "#FFFFFF", 16),
                compound=brand_side,
                height=42,
                corner_radius=4,
                fg_color=t["accent_primary"],
                hover_color=t["accent_primary_bright"],
                text_color="#FFFFFF",
                font=font_spec(lang, 14, "bold"),
                command=self._submit_login,
            ).pack(fill="x")

    def _build_account_row(
        self,
        parent: ctk.CTkFrame,
        acc: Dict[str, Any],
        total_accounts: int,
        t: Dict[str, str],
        lang: str,
    ) -> None:
        aid = int(acc["id"])
        is_sel = aid == self._selected_id
        brand_side = "right" if lang == "ar" else "left"
        ctrl_side = "left" if lang == "ar" else "right"
        anchor = "e" if lang == "ar" else "w"

        row = ctk.CTkFrame(
            parent,
            height=64,
            corner_radius=4,
            fg_color=t.get("bg_row_selected", t["accent_soft"]) if is_sel else t["bg_toolbar"],
            border_width=1,
            border_color=t["accent_primary"] if is_sel else t["border_subtle"],
        )
        row.pack(fill="x", pady=3)
        row.pack_propagate(False)
        self._account_rows[aid] = row

        indicator = ctk.CTkFrame(
            row,
            width=3,
            corner_radius=0,
            fg_color=t["accent_primary"] if is_sel else "transparent",
        )
        indicator.pack(side=brand_side, fill="y")
        self._account_bars[aid] = indicator

        AvatarBadge(
            row,
            first_name=str(acc["first_name"]),
            last_name=str(acc["last_name"]),
            username=str(acc["username"]),
            avatar_data=str(acc.get("avatar_data", "preset:sapphire")),
            size=38,
            bg_color=t["bg_surface"],
            border_color=t["accent_primary"] if is_sel else t["border_subtle"],
        ).pack(side=brand_side, padx=12, pady=12)

        info = ctk.CTkFrame(row, fg_color="transparent")
        info.pack(side=brand_side, fill="both", expand=True, pady=10)

        full_name = f"{acc['first_name']} {acc['last_name']}"
        ctk.CTkLabel(
            info,
            text=full_name,
            font=font_spec(lang, 14, "bold", text=full_name),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="x")

        role_txt = str(acc.get("role") or "").strip()
        cnt = int(acc.get("asset_count", 0))
        cnt_lbl = f"{cnt} عتاد" if lang == "ar" else f"{cnt} assets"
        sub = f"@{acc['username']}" + (f" · {role_txt}" if role_txt else "") + f" · {cnt_lbl}"
        ctk.CTkLabel(
            info,
            text=sub,
            font=font_spec(lang, 12, text=sub),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x")

        if total_accounts > 1:
            ctk.CTkButton(
                row,
                text="",
                image=get_vector_icon("trash", t["accent_danger"], 15),
                width=34,
                height=34,
                corner_radius=4,
                fg_color="transparent",
                hover_color=t["bg_card_hover"],
                command=lambda a=acc: self._confirm_delete(a),
            ).pack(side=ctrl_side, padx=8)

        def on_pick(_e: Any = None, a: Dict[str, Any] = acc) -> None:
            self._select_account(a)

        for w in (row, info, *info.winfo_children()):
            try:
                w.bind("<Button-1>", on_pick)
            except Exception:
                pass
        set_hand_cursor(row, recursive=True)

    def _safe_focus_pw(self) -> None:
        try:
            if hasattr(self, "_pw_entry") and self._pw_entry.winfo_exists():
                self._pw_entry.focus_set()
        except Exception:
            pass

    def _toggle_pw(self) -> None:
        self._show_pw = bool(self._show_pw_var.get())
        self._pw_entry.configure(show="" if self._show_pw else "*")

    def _select_account(self, account: Dict[str, Any]) -> None:
        self._selected_id = int(account["id"])
        t = self._theme
        for aid, row in self._account_rows.items():
            is_sel = aid == self._selected_id
            row.configure(
                fg_color=t.get("bg_row_selected", t["accent_soft"]) if is_sel else t["bg_toolbar"],
                border_color=t["accent_primary"] if is_sel else t["border_subtle"],
            )
            bar = self._account_bars.get(aid)
            if bar is not None:
                bar.configure(fg_color=t["accent_primary"] if is_sel else "transparent")
        if hasattr(self, "_selected_user_lbl") and self._selected_user_lbl.winfo_exists():
            self._selected_user_lbl.configure(
                text=f"{account['first_name']} {account['last_name']}  (@{account['username']})",
                font=font_spec(self._lang, 14, "bold", text=str(account["first_name"])),
            )
        if hasattr(self, "_login_err"):
            self._login_err.configure(text="")
        if hasattr(self, "_pw_entry"):
            self._pw_entry.delete(0, "end")
            self._pw_entry.focus_set()

    def _submit_login(self) -> None:
        if self._selected_id is None:
            return
        account = next((a for a in self._accounts if int(a["id"]) == self._selected_id), None)
        if not account:
            return
        pw = self._pw_entry.get()
        if not pw:
            self._login_err.configure(
                text="يرجى إدخال كلمة السر للمتابعة." if self._lang == "ar" else "Please enter your password."
            )
            return
        if not self._db.verify_user_password(str(account["username"]), pw):
            self._login_err.configure(
                text="كلمة السر غير صحيحة. حاول مرة أخرى." if self._lang == "ar" else "Incorrect password. Please try again."
            )
            return
        self._on_unlock_account(int(account["id"]))

    def _confirm_delete(self, account: Dict[str, Any]) -> None:
        msg = (
            f"هل أنت متأكد من حذف الحساب «{account['first_name']} {account['last_name']}» وجميع بياناته؟"
            if self._lang == "ar"
            else f"Delete account '{account['first_name']} {account['last_name']}' and all its workspace data?"
        )
        dlg = ConfirmDialog(
            self,
            self._theme,
            self._lang,
            title="حذف الحساب" if self._lang == "ar" else "Delete Account",
            message=msg,
        )
        self.wait_window(dlg)
        if dlg.confirmed:
            self._db.delete_user_account(int(account["id"]))
            self._build_ui()
