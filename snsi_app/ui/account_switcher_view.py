"""Luxury Welcome & Mandatory Password Login Screen with 90 FPS animated backdrop and up to 4 accounts."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Callable, Dict, List, Optional

import customtkinter as ctk

from ..breathing import BreathingCoordinator
from ..config import APP_NAME, APP_SUBTITLE_AR, APP_SUBTITLE_EN, APP_VERSION, font_spec, tr
from ..database import MAX_ACCOUNTS, DatabaseManager
from .widgets import AvatarBadge, BreathingStatusDot, ConfirmDialog, LuxuryAnimatedBackdrop


class AccountSwitcherView(ctk.CTkFrame):
    """
    Mandatory Welcome + Account Selector + Password Verification view shown on every
    application startup and whenever the user locks/logs out of the session.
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
        super().__init__(master, fg_color=theme["bg_root"])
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
        self._account_cards: Dict[int, ctk.CTkFrame] = {}
        self._show_pw = False
        self._grid: Optional[ctk.CTkFrame] = None
        self._cols_mode: int = 0
        self._resize_after_id: Optional[str] = None

        self._backdrop = LuxuryAnimatedBackdrop(
            self,
            breathing=self._breathing,
            breath_key="welcome_90fps_backdrop",
            theme=self._theme,
            intensity=1.05,
        )
        self._backdrop.place(x=0, y=0, relwidth=1.0, relheight=1.0)

        self._build_ui()
        self.bind("<Configure>", self._on_configure)

    def _build_ui(self) -> None:
        for child in list(self.winfo_children()):
            if child is not self._backdrop:
                child.destroy()
        self._account_cards.clear()
        self._cols_mode = 0

        self._accounts = self._db.list_user_accounts()
        if self._accounts and (
            self._selected_id is None
            or all(int(a["id"]) != self._selected_id for a in self._accounts)
        ):
            self._selected_id = int(self._accounts[0]["id"])

        t = self._theme
        lang = self._lang
        anchor = "e" if lang == "ar" else "w"

        # Top Luxury Utility Strip
        top_bar = ctk.CTkFrame(
            self,
            height=54,
            corner_radius=12,
            fg_color=t["bg_card"],
            border_width=1,
            border_color=t["border_subtle"],
        )
        top_bar.pack(fill="x", padx=28, pady=(20, 8))
        top_bar.pack_propagate(False)

        brand_wrap = ctk.CTkFrame(top_bar, fg_color="transparent")
        brand_wrap.pack(side="right" if lang == "ar" else "left", padx=16)

        BreathingStatusDot(
            brand_wrap,
            breathing=self._breathing,
            breath_key="welcome_brand_dot",
            color_dim=t["border_subtle"],
            color_bright=t["accent_primary"],
            size=10,
        ).pack(side="right" if lang == "ar" else "left", padx=6)

        ctk.CTkLabel(
            brand_wrap,
            text=f"{APP_NAME}  {APP_VERSION}",
            font=font_spec("en", 15, "bold"),
            text_color=t["text_primary"],
        ).pack(side="right" if lang == "ar" else "left")

        ctrl_wrap = ctk.CTkFrame(top_bar, fg_color="transparent")
        ctrl_wrap.pack(side="left" if lang == "ar" else "right", padx=12)

        fs_txt = tr(lang, "btn_exit_fullscreen") if self._is_fullscreen else tr(lang, "btn_fullscreen")
        ctk.CTkButton(
            ctrl_wrap,
            text=f"⛶  {fs_txt}",
            height=32,
            width=124,
            corner_radius=8,
            fg_color=t["bg_input"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            font=font_spec(lang, 11, "bold"),
            command=self._on_toggle_fullscreen,
        ).pack(side="left", padx=4)

        next_theme = "dark" if t["mode"] == "light" else "light"
        theme_lbl = "🌙" if t["mode"] == "light" else "☀"
        ctk.CTkButton(
            ctrl_wrap,
            text=f"{theme_lbl}  {tr(lang, 'settings_theme_dark' if next_theme == 'dark' else 'settings_theme_light')}",
            height=32,
            corner_radius=8,
            fg_color=t["bg_input"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            font=font_spec(lang, 11, "bold"),
            command=lambda: self._on_toggle_theme(next_theme),
        ).pack(side="left", padx=4)

        next_lang = "en" if lang == "ar" else "ar"
        ctk.CTkButton(
            ctrl_wrap,
            text="English" if lang == "ar" else "العربية",
            height=32,
            width=84,
            corner_radius=8,
            fg_color=t["accent_soft"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["accent_primary"],
            text_color=t["accent_primary"],
            font=font_spec("en" if next_lang == "en" else "ar", 11, "bold"),
            command=lambda: self._on_toggle_lang(next_lang),
        ).pack(side="left", padx=4)

        # Centered Welcome + Mandatory Login Card
        main_card = ctk.CTkFrame(
            self,
            corner_radius=18,
            fg_color=t["bg_card"],
            border_width=1,
            border_color=t["border_subtle"],
        )
        main_card.pack(expand=True, fill="both", padx=48, pady=(8, 28))

        scroll = ctk.CTkScrollableFrame(main_card, fg_color="transparent")
        scroll.pack(fill="both", expand=True, padx=20, pady=16)

        now_label = datetime.now().strftime("%Y-%m-%d  •  %H:%M")
        ctk.CTkLabel(
            scroll,
            text=f"{now_label}  •  {APP_SUBTITLE_AR if lang == 'ar' else APP_SUBTITLE_EN}",
            font=font_spec(lang, 12, "bold"),
            text_color=t["accent_primary"],
        ).pack(pady=(6, 4))

        ctk.CTkLabel(
            scroll,
            text=tr(lang, "accounts_hub_title"),
            font=font_spec(lang, 26, "bold"),
            text_color=t["text_primary"],
        ).pack(pady=(0, 4))

        ctk.CTkLabel(
            scroll,
            text=f"{tr(lang, 'accounts_hub_sub')}  ({len(self._accounts)} / {MAX_ACCOUNTS})",
            font=font_spec(lang, 13),
            text_color=t["text_secondary"],
        ).pack(pady=(0, 14))

        if self._db.has_default_admin_notice():
            hint_box = ctk.CTkFrame(
                scroll,
                fg_color=t["accent_soft"],
                corner_radius=10,
                border_width=1,
                border_color=t["accent_primary"],
            )
            hint_box.pack(pady=(0, 14), padx=20)
            hint_txt = (
                "الحساب الافتراضي الأولي: اسم المستخدم admin  |  كلمة السر: admin1234 (يُنصح بتغييرها من الإعدادات)"
                if lang == "ar"
                else "Initial Default Admin Account: username 'admin'  |  password 'admin1234' (change in Settings)"
            )
            ctk.CTkLabel(
                hint_box,
                text=hint_txt,
                font=font_spec(lang, 12, "bold"),
                text_color=t["accent_primary"],
            ).pack(padx=16, pady=8)

        # Accounts Grid (Selectable Cards + New Account Slot up to 4)
        grid = ctk.CTkFrame(scroll, fg_color="transparent")
        grid.pack(pady=(0, 14))
        self._grid = grid

        slots: List[Optional[Dict[str, Any]]] = list(self._accounts)
        if len(slots) < MAX_ACCOUNTS:
            slots.append(None)

        for idx, acc in enumerate(slots):
            r = idx // 2
            c = idx % 2
            if acc is not None:
                self._build_account_card(grid, r, c, acc, len(self._accounts), t, lang)
            else:
                self._build_add_slot(grid, r, c, len(self._accounts), t, lang)

        # Mandatory Password Login Box for Selected Account
        login_panel = ctk.CTkFrame(
            scroll,
            fg_color=t["bg_input"],
            corner_radius=14,
            border_width=1,
            border_color=t["border_subtle"],
            width=520,
        )
        login_panel.pack(pady=(4, 14), padx=16)

        selected_acc = next(
            (a for a in self._accounts if int(a["id"]) == self._selected_id),
            self._accounts[0] if self._accounts else None,
        )
        if selected_acc:
            self._selected_user_lbl = ctk.CTkLabel(
                login_panel,
                text=f"{selected_acc['first_name']} {selected_acc['last_name']}  (@{selected_acc['username']})",
                font=font_spec(lang, 15, "bold", text=str(selected_acc["first_name"])),
                text_color=t["text_primary"],
                anchor=anchor,
            )
            self._selected_user_lbl.pack(fill="x", padx=22, pady=(16, 4))

            ctk.CTkLabel(
                login_panel,
                text="أدخل كلمة السر للتحقق والدخول *" if lang == "ar" else "Enter account password to unlock *",
                font=font_spec(lang, 12, "bold"),
                text_color=t["text_secondary"],
                anchor=anchor,
            ).pack(fill="x", padx=22, pady=(2, 6))

            pw_row = ctk.CTkFrame(login_panel, fg_color="transparent")
            pw_row.pack(fill="x", padx=22)

            self._pw_entry = ctk.CTkEntry(
                pw_row,
                width=320,
                height=40,
                corner_radius=10,
                fg_color=t["bg_card"],
                border_color=t["border_subtle"],
                text_color=t["text_primary"],
                show="" if self._show_pw else "*",
                placeholder_text=tr(lang, "onb_password"),
                font=font_spec("en", 13),
            )
            self._pw_entry.pack(side="right" if lang == "ar" else "left", fill="x", expand=True)
            self._pw_entry.bind("<Return>", lambda _e: self._submit_login())
            self.after(100, self._safe_focus_pw)

            ctk.CTkButton(
                pw_row,
                text="دخول" if lang == "ar" else "Unlock & Enter",
                height=40,
                width=148,
                corner_radius=10,
                fg_color=t["accent_primary"],
                hover_color=t["accent_primary_bright"],
                text_color=t["text_on_accent"],
                font=font_spec(lang, 13, "bold"),
                command=self._submit_login,
            ).pack(side="left" if lang == "ar" else "right", padx=(10, 0) if lang == "en" else (0, 10))

            self._show_pw_var = ctk.BooleanVar(value=self._show_pw)
            ctk.CTkCheckBox(
                login_panel,
                text="إظهار كلمة السر" if lang == "ar" else "Show password",
                variable=self._show_pw_var,
                font=font_spec(lang, 11),
                text_color=t["text_secondary"],
                fg_color=t["accent_primary"],
                command=self._toggle_pw,
            ).pack(anchor=anchor, padx=22, pady=(8, 4))

            self._login_err = ctk.CTkLabel(
                login_panel,
                text="",
                font=font_spec(lang, 12, "bold"),
                text_color=t["accent_danger"],
                anchor=anchor,
            )
            self._login_err.pack(fill="x", padx=22, pady=(2, 12))

        self._apply_responsive_grid()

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
        for aid, card in self._account_cards.items():
            is_sel = aid == self._selected_id
            card.configure(
                border_width=2 if is_sel else 1,
                border_color=t["accent_primary"] if is_sel else t["border_subtle"],
                fg_color=t["accent_soft"] if (is_sel and t["mode"] == "light") else (t["bg_card_hover"] if is_sel else t["bg_card"]),
            )
        if hasattr(self, "_selected_user_lbl") and self._selected_user_lbl.winfo_exists():
            self._selected_user_lbl.configure(
                text=f"{account['first_name']} {account['last_name']}  (@{account['username']})",
                font=font_spec(self._lang, 15, "bold", text=str(account["first_name"])),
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
                text="يرجى إدخال كلمة السر للمتابعة." if self._lang == "ar" else "Please enter your password to unlock."
            )
            return
        if not self._db.verify_user_password(str(account["username"]), pw):
            self._login_err.configure(
                text="كلمة السر غير صحيحة. حاول مرة أخرى." if self._lang == "ar" else "Incorrect password. Please try again."
            )
            return
        self._on_unlock_account(int(account["id"]))

    def _on_configure(self, event: Any) -> None:
        if event.widget is not self:
            return
        if self._resize_after_id is not None:
            try:
                self.after_cancel(self._resize_after_id)
            except Exception:
                pass
        self._resize_after_id = self.after(75, self._apply_responsive_grid)

    def _apply_responsive_grid(self) -> None:
        self._resize_after_id = None
        if not self._grid or not self._grid.winfo_exists():
            return
        children = self._grid.winfo_children()
        if not children:
            return
        w = int(self.winfo_width() or 1100)
        cols = 1 if w < 820 else 2
        if cols == self._cols_mode:
            return
        self._cols_mode = cols

        card_w = min(440, max(290, w - 160)) if cols == 1 else 340
        for c in range(2):
            self._grid.grid_columnconfigure(c, weight=1 if c < cols else 0, minsize=card_w if c < cols else 0)
        for idx, card in enumerate(children):
            card.configure(width=card_w)
            card.grid_configure(row=idx // cols, column=idx % cols, padx=10, pady=7, sticky="nsew")

    def _build_account_card(
        self,
        grid: ctk.CTkFrame,
        row: int,
        col: int,
        acc: Dict[str, Any],
        total_accounts: int,
        t: Dict[str, str],
        lang: str,
    ) -> None:
        aid = int(acc["id"])
        is_sel = aid == self._selected_id
        card = ctk.CTkFrame(
            grid,
            width=340,
            height=134,
            corner_radius=14,
            fg_color=t["accent_soft"] if (is_sel and t["mode"] == "light") else (t["bg_card_hover"] if is_sel else t["bg_card"]),
            border_width=2 if is_sel else 1,
            border_color=t["accent_primary"] if is_sel else t["border_subtle"],
        )
        card.grid(row=row, column=col, padx=10, pady=7, sticky="nsew")
        card.pack_propagate(False)
        self._account_cards[aid] = card

        top = ctk.CTkFrame(card, fg_color="transparent")
        top.pack(fill="x", padx=14, pady=(14, 6))

        AvatarBadge(
            top,
            first_name=str(acc["first_name"]),
            last_name=str(acc["last_name"]),
            username=str(acc["username"]),
            avatar_data=str(acc.get("avatar_data", "preset:sapphire")),
            size=52,
            bg_color=t["bg_card"],
            border_color=t["accent_primary"] if is_sel else t["border_subtle"],
        ).pack(side="right" if lang == "ar" else "left")

        info = ctk.CTkFrame(top, fg_color="transparent")
        info.pack(side="right" if lang == "ar" else "left", fill="both", expand=True, padx=12)

        anchor = "e" if lang == "ar" else "w"
        full_name = f"{acc['first_name']} {acc['last_name']}"
        ctk.CTkLabel(
            info,
            text=full_name,
            font=font_spec(lang, 14, "bold", text=full_name),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="x")

        role_txt = str(acc.get("role") or "").strip()
        sub = f"@{acc['username']}" + (f"  •  {role_txt}" if role_txt else "")
        ctk.CTkLabel(
            info,
            text=sub,
            font=font_spec(lang, 11, text=sub),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x")

        cnt = int(acc.get("asset_count", 0))
        badge_txt = f"{cnt} عتاد مسجل" if lang == "ar" else f"{cnt} Asset(s)"
        ctk.CTkLabel(
            info,
            text=badge_txt,
            font=font_spec(lang, 11, "bold"),
            text_color=t["accent_primary"],
            anchor=anchor,
        ).pack(fill="x", pady=(2, 0))

        bottom = ctk.CTkFrame(card, fg_color="transparent")
        bottom.pack(fill="x", padx=14, pady=(2, 10))

        ctk.CTkButton(
            bottom,
            text="اختيار الحساب" if lang == "ar" else "Select Account",
            height=30,
            corner_radius=8,
            fg_color=t["accent_primary"] if is_sel else t["bg_input"],
            hover_color=t["accent_primary_bright"],
            border_width=0 if is_sel else 1,
            border_color=t["border_subtle"],
            text_color="#FFFFFF" if is_sel else t["text_primary"],
            font=font_spec(lang, 11, "bold"),
            command=lambda a=acc: self._select_account(a),
        ).pack(side="right" if lang == "ar" else "left", fill="x", expand=True)

        if total_accounts > 1:
            ctk.CTkButton(
                bottom,
                text="حذف" if lang == "ar" else "Delete",
                width=62,
                height=30,
                corner_radius=8,
                fg_color="transparent",
                hover_color=t["bg_card_hover"],
                border_width=1,
                border_color=t["accent_danger"],
                text_color=t["accent_danger"],
                font=font_spec(lang, 11, "bold"),
                command=lambda a=acc: self._confirm_delete(a),
            ).pack(side="left" if lang == "ar" else "right", padx=(6 if lang == "en" else 0, 6 if lang == "ar" else 0))

        for widget in (card, top, info):
            widget.bind("<Button-1>", lambda _e, a=acc: self._select_account(a))

    def _build_add_slot(
        self,
        grid: ctk.CTkFrame,
        row: int,
        col: int,
        count: int,
        t: Dict[str, str],
        lang: str,
    ) -> None:
        card = ctk.CTkFrame(
            grid,
            width=340,
            height=134,
            corner_radius=14,
            fg_color=t["bg_input"],
            border_width=1,
            border_color=t["accent_primary"],
        )
        card.grid(row=row, column=col, padx=10, pady=7, sticky="nsew")
        card.pack_propagate(False)

        inner = ctk.CTkFrame(card, fg_color="transparent")
        inner.place(relx=0.5, rely=0.5, anchor="center")

        ctk.CTkLabel(
            inner,
            text="+",
            font=font_spec("en", 24, "bold"),
            text_color=t["accent_primary"],
        ).pack()
        ctk.CTkLabel(
            inner,
            text=(
                f"إنشاء حساب جديد ({count}/{MAX_ACCOUNTS})"
                if lang == "ar"
                else f"Create New Account ({count}/{MAX_ACCOUNTS})"
            ),
            font=font_spec(lang, 12, "bold"),
            text_color=t["text_primary"],
        ).pack(pady=(0, 6))
        ctk.CTkButton(
            inner,
            text=tr(lang, "btn_new_account"),
            height=30,
            width=145,
            corner_radius=8,
            fg_color=t["accent_primary"],
            hover_color=t["accent_primary_bright"],
            text_color="#FFFFFF",
            font=font_spec(lang, 11, "bold"),
            command=self._on_create_new,
        ).pack()

    def _confirm_delete(self, account: Dict[str, Any]) -> None:
        msg = (
            f"هل أنت متأكد من حذف الحساب «{account['first_name']} {account['last_name']}» وجميع بيانات العتاد والصيانة الخاصة به؟"
            if self._lang == "ar"
            else f"Delete account '{account['first_name']} {account['last_name']}' and all its isolated workspace data?"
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

    def destroy(self) -> None:
        if self._resize_after_id is not None:
            try:
                self.after_cancel(self._resize_after_id)
            except Exception:
                pass
            self._resize_after_id = None
        super().destroy()
