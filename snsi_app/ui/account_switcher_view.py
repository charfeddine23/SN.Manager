"""Split-Screen Luxury Welcome & Mandatory Password Login Screen with 90 FPS backdrop and vector icons."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Callable, Dict, List, Optional

import customtkinter as ctk

from ..breathing import BreathingCoordinator
from ..config import APP_NAME, APP_SUBTITLE_AR, APP_SUBTITLE_EN, APP_VERSION, font_spec, tr
from ..database import MAX_ACCOUNTS, DatabaseManager
from .icons import get_brand_crest, get_hero_artwork, get_icon_medallion, get_vector_icon
from .widgets import AvatarBadge, BreathingStatusDot, ConfirmDialog, LuxuryAnimatedBackdrop


class AccountSwitcherView(ctk.CTkFrame):
    """
    Split-Screen Luxury Welcome + Account Selector + Mandatory Password Verification view
    shown on every application startup and whenever the user locks/logs out.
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
        self._split_wrap: Optional[ctk.CTkFrame] = None
        self._hero_panel: Optional[ctk.CTkFrame] = None
        self._auth_panel: Optional[ctk.CTkFrame] = None
        self._cols_mode: int = 0
        self._split_mode: str = ""
        self._resize_after_id: Optional[str] = None

        self._backdrop = LuxuryAnimatedBackdrop(
            self,
            breathing=self._breathing,
            breath_key="welcome_90fps_backdrop",
            theme=self._theme,
            intensity=1.08,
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
        self._split_mode = ""

        self._accounts = self._db.list_user_accounts()
        if self._accounts and (
            self._selected_id is None
            or all(int(a["id"]) != self._selected_id for a in self._accounts)
        ):
            self._selected_id = int(self._accounts[0]["id"])

        t = self._theme
        lang = self._lang
        anchor = "e" if lang == "ar" else "w"

        # Floating Top Bar
        top_bar = ctk.CTkFrame(
            self,
            height=60,
            corner_radius=14,
            fg_color=t["bg_card"],
            border_width=1,
            border_color=t["border_subtle"],
        )
        top_bar.pack(fill="x", padx=28, pady=(18, 12))
        top_bar.pack_propagate(False)

        brand_wrap = ctk.CTkFrame(top_bar, fg_color="transparent")
        brand_wrap.pack(side="right" if lang == "ar" else "left", padx=18)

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
            text=f"{APP_NAME}  •  {APP_VERSION}",
            font=font_spec("en", 16, "bold"),
            text_color=t["text_primary"],
        ).pack(side="right" if lang == "ar" else "left")

        ctrl_wrap = ctk.CTkFrame(top_bar, fg_color="transparent")
        ctrl_wrap.pack(side="left" if lang == "ar" else "right", padx=14)

        fs_txt = tr(lang, "btn_exit_fullscreen") if self._is_fullscreen else tr(lang, "btn_fullscreen")
        ctk.CTkButton(
            ctrl_wrap,
            text=fs_txt,
            image=get_vector_icon("fullscreen", t["text_primary"], 16),
            compound="right" if lang == "ar" else "left",
            height=38,
            corner_radius=10,
            fg_color=t["bg_input"],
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
            image=get_vector_icon(theme_icon, t["text_primary"], 16),
            compound="right" if lang == "ar" else "left",
            height=38,
            corner_radius=10,
            fg_color=t["bg_input"],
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
            height=38,
            width=96,
            corner_radius=10,
            fg_color=t["accent_soft"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["accent_primary"],
            text_color=t["accent_primary"],
            font=font_spec("en" if next_lang == "en" else "ar", 12, "bold"),
            command=lambda: self._on_toggle_lang(next_lang),
        ).pack(side="left", padx=4)

        # Split-Screen Main Container
        split_wrap = ctk.CTkFrame(
            self,
            corner_radius=20,
            fg_color=t["bg_card"],
            border_width=1,
            border_color=t["border_subtle"],
        )
        split_wrap.pack(expand=True, fill="both", padx=32, pady=(4, 24))
        self._split_wrap = split_wrap

        # Hero Showcase Panel (Executive Architectural Gradient + Glow Artwork)
        hero_bg = t.get("hero_start", "#0B1528")
        hero_panel = ctk.CTkFrame(
            split_wrap,
            corner_radius=16,
            fg_color=hero_bg,
            border_width=1,
            border_color="#1E293B",
        )
        self._hero_panel = hero_panel

        hero_art = get_hero_artwork(
            width=480,
            height=760,
            start_hex=t.get("hero_start", "#0B1528"),
            end_hex=t.get("hero_end", "#172E59"),
            glow_hex=t.get("hero_glow", "#3B82F6"),
            radius=16,
        )
        if hero_art is not None:
            self._hero_art_lbl = ctk.CTkLabel(hero_panel, text="", image=hero_art)
            self._hero_art_lbl.place(relx=0.5, rely=0.5, anchor="center", relwidth=1.0, relheight=1.0)

        hero_inner = ctk.CTkFrame(hero_panel, fg_color="transparent")
        hero_inner.pack(fill="both", expand=True, padx=28, pady=28)

        crest_row = ctk.CTkFrame(hero_inner, fg_color="transparent")
        crest_row.pack(fill="x", pady=(4, 18))

        crest_img = get_brand_crest(52, t["accent_primary"], t.get("hero_glow", t["accent_secondary"]))
        if crest_img is not None:
            ctk.CTkLabel(crest_row, text="", image=crest_img, width=52, height=52).pack(
                side="right" if lang == "ar" else "left",
                padx=(0, 12) if lang == "en" else (12, 0),
            )

        badge = ctk.CTkFrame(crest_row, fg_color="#172554", corner_radius=10, border_width=1, border_color=t.get("hero_glow", "#2563EB"))
        badge.pack(side="right" if lang == "ar" else "left", pady=6)
        ctk.CTkLabel(
            badge,
            text="  SNSI ENTERPRISE SUITE  ",
            image=get_vector_icon("shield", "#93C5FD", 16),
            compound="left",
            font=font_spec("en", 11, "bold"),
            text_color="#BFDBFE",
        ).pack(padx=10, pady=6)

        ctk.CTkLabel(
            hero_inner,
            text=APP_NAME,
            font=font_spec("en", 36, "bold"),
            text_color="#FFFFFF",
            anchor=anchor,
        ).pack(fill="x", pady=(4, 6))

        ctk.CTkLabel(
            hero_inner,
            text=APP_SUBTITLE_AR if lang == "ar" else APP_SUBTITLE_EN,
            font=font_spec(lang, 15),
            text_color="#CBD5E1",
            anchor=anchor,
            wraplength=370,
            justify="right" if lang == "ar" else "left",
        ).pack(fill="x", pady=(0, 24))

        highlights = (
            [
                ("shield", "حماية إلزامية بكلمة السر", "تشفير PBKDF2-SHA256 مع عزل كامل لبيانات كل حساب"),
                ("assets", "سجل شامل بـ 9 حقول وأصناف", "متابعة أجهزة تكنولوجيا المعلومات وسندات C12 والصيانة"),
                ("history", "سجل الجهاز والتصدير الفوري", "طباعة A4 عرضية، PDF، Excel، ونسخ احتياطي على القرص C"),
            ]
            if lang == "ar"
            else [
                ("shield", "Mandatory Password Gate", "Salted PBKDF2-SHA256 verification on every launch"),
                ("assets", "9-Field Registry & Categories", "Track devices, C12 vouchers, beneficiaries & repairs"),
                ("history", "Per-Device History & Exports", "A4 Landscape Print, PDF, Excel, JSON & C-Drive Backup"),
            ]
        )
        glow_col = t.get("hero_glow", "#60A5FA")
        for icon_key, h_title, h_sub in highlights:
            card_item = ctk.CTkFrame(hero_inner, fg_color="#111C33", corner_radius=12, border_width=1, border_color="#1E3A8A")
            card_item.pack(fill="x", pady=7)

            med = get_icon_medallion(icon_key, accent=glow_col, bg_surface="#111C33", size=44, dark_mode=True)
            if med is not None:
                ctk.CTkLabel(card_item, text="", image=med, width=44, height=44).pack(
                    side="right" if lang == "ar" else "left", padx=12, pady=12
                )
            else:
                ic_box = ctk.CTkFrame(card_item, width=42, height=42, corner_radius=11, fg_color="#1E3A8A")
                ic_box.pack_propagate(False)
                ic_box.pack(side="right" if lang == "ar" else "left", padx=12, pady=12)
                ctk.CTkLabel(ic_box, text="", image=get_vector_icon(icon_key, "#60A5FA", 21)).place(relx=0.5, rely=0.5, anchor="center")

            txt_col = ctk.CTkFrame(card_item, fg_color="transparent")
            txt_col.pack(side="right" if lang == "ar" else "left", fill="x", expand=True, padx=(0, 10) if lang == "ar" else (0, 12), pady=10)
            ctk.CTkLabel(
                txt_col,
                text=h_title,
                font=font_spec(lang, 13, "bold"),
                text_color="#F8FAFC",
                anchor=anchor,
            ).pack(fill="x")
            ctk.CTkLabel(
                txt_col,
                text=h_sub,
                font=font_spec(lang, 11),
                text_color="#94A3B8",
                anchor=anchor,
                wraplength=280,
                justify="right" if lang == "ar" else "left",
            ).pack(fill="x")

        now_label = datetime.now().strftime("%Y-%m-%d  •  %H:%M")
        footer_bar = ctk.CTkFrame(hero_inner, fg_color="#131F36", corner_radius=10)
        footer_bar.pack(side="bottom", fill="x", pady=(14, 0))
        ctk.CTkLabel(
            footer_bar,
            text=f"{now_label}  •  SQLite Local ({len(self._accounts)}/{MAX_ACCOUNTS})",
            font=font_spec("en", 11, "bold"),
            text_color="#60A5FA",
        ).pack(padx=12, pady=9)

        # Auth Panel (Right/Left Account Cards + Password Verification)
        auth_panel = ctk.CTkFrame(split_wrap, fg_color="transparent")
        self._auth_panel = auth_panel

        scroll = ctk.CTkScrollableFrame(auth_panel, fg_color="transparent")
        scroll.pack(fill="both", expand=True, padx=18, pady=14)

        ctk.CTkLabel(
            scroll,
            text=tr(lang, "accounts_hub_title"),
            font=font_spec(lang, 26, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="x", padx=12, pady=(8, 3))

        ctk.CTkLabel(
            scroll,
            text=f"{tr(lang, 'accounts_hub_sub')}  ({len(self._accounts)} / {MAX_ACCOUNTS})",
            font=font_spec(lang, 13),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=12, pady=(0, 14))

        if self._db.has_default_admin_notice():
            hint_box = ctk.CTkFrame(
                scroll,
                fg_color=t["accent_soft"],
                corner_radius=10,
                border_width=1,
                border_color=t["accent_primary"],
            )
            hint_box.pack(fill="x", pady=(0, 14), padx=12)
            hint_txt = (
                "الحساب الافتراضي الأولي: اسم المستخدم admin  |  كلمة السر: admin1234 (يُنصح بتغييرها من الإعدادات)"
                if lang == "ar"
                else "Initial Admin: username 'admin'  |  password 'admin1234' (change in Settings)"
            )
            ctk.CTkLabel(
                hint_box,
                text=hint_txt,
                font=font_spec(lang, 12, "bold"),
                text_color=t["accent_primary"],
                wraplength=600,
            ).pack(padx=14, pady=9)

        grid = ctk.CTkFrame(scroll, fg_color="transparent")
        grid.pack(fill="x", padx=6, pady=(0, 12))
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

        # Inline Mandatory Password Login Box
        login_panel = ctk.CTkFrame(
            scroll,
            fg_color=t["bg_input"],
            corner_radius=14,
            border_width=1,
            border_color=t["border_subtle"],
        )
        login_panel.pack(fill="x", pady=(6, 12), padx=12)

        selected_acc = next(
            (a for a in self._accounts if int(a["id"]) == self._selected_id),
            self._accounts[0] if self._accounts else None,
        )
        if selected_acc:
            self._selected_user_lbl = ctk.CTkLabel(
                login_panel,
                text=f"{selected_acc['first_name']} {selected_acc['last_name']}  (@{selected_acc['username']})",
                font=font_spec(lang, 17, "bold", text=str(selected_acc["first_name"])),
                text_color=t["text_primary"],
                anchor=anchor,
            )
            self._selected_user_lbl.pack(fill="x", padx=20, pady=(16, 3))

            ctk.CTkLabel(
                login_panel,
                text="أدخل كلمة السر للتحقق والدخول *" if lang == "ar" else "Enter account password to unlock *",
                font=font_spec(lang, 12, "bold"),
                text_color=t["text_secondary"],
                anchor=anchor,
            ).pack(fill="x", padx=20, pady=(0, 8))

            pw_row = ctk.CTkFrame(login_panel, fg_color="transparent")
            pw_row.pack(fill="x", padx=20)

            self._pw_entry = ctk.CTkEntry(
                pw_row,
                height=44,
                corner_radius=10,
                fg_color=t["bg_card"],
                border_color=t["border_subtle"],
                text_color=t["text_primary"],
                show="" if self._show_pw else "*",
                placeholder_text=tr(lang, "onb_password"),
                font=font_spec("en", 14),
            )
            self._pw_entry.pack(side="right" if lang == "ar" else "left", fill="x", expand=True)
            self._pw_entry.bind("<Return>", lambda _e: self._submit_login())
            self._pw_entry.bind("<FocusIn>", lambda _e: self._pw_entry.configure(border_color=t["accent_primary"], border_width=2))
            self._pw_entry.bind("<FocusOut>", lambda _e: self._pw_entry.configure(border_color=t["border_subtle"], border_width=1))
            self.after(100, self._safe_focus_pw)

            ctk.CTkButton(
                pw_row,
                text="فتح الجلسة والدخول" if lang == "ar" else "Unlock & Enter",
                image=get_vector_icon("lock", "#FFFFFF", 17),
                compound="right" if lang == "ar" else "left",
                height=44,
                width=185,
                corner_radius=10,
                fg_color=t["accent_primary"],
                hover_color=t["accent_primary_bright"],
                text_color="#FFFFFF",
                font=font_spec(lang, 13, "bold"),
                command=self._submit_login,
            ).pack(side="left" if lang == "ar" else "right", padx=(10, 0) if lang == "en" else (0, 10))

            self._show_pw_var = ctk.BooleanVar(value=self._show_pw)
            ctk.CTkCheckBox(
                login_panel,
                text="إظهار كلمة السر" if lang == "ar" else "Show password",
                variable=self._show_pw_var,
                font=font_spec(lang, 12),
                text_color=t["text_secondary"],
                fg_color=t["accent_primary"],
                command=self._toggle_pw,
            ).pack(anchor=anchor, padx=20, pady=(10, 2))

            self._login_err = ctk.CTkLabel(
                login_panel,
                text="",
                font=font_spec(lang, 13, "bold"),
                text_color=t["accent_danger"],
                anchor=anchor,
            )
            self._login_err.pack(fill="x", padx=20, pady=(2, 12))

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
                font=font_spec(self._lang, 17, "bold", text=str(account["first_name"])),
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
        if self._resize_after_id is not None:
            try:
                self.after_cancel(self._resize_after_id)
            except Exception:
                pass
        self._resize_after_id = self.after(75, self._apply_responsive_grid)

    def _apply_responsive_grid(self) -> None:
        self._resize_after_id = None
        if not self._split_wrap or not self._hero_panel or not self._auth_panel:
            return
        w = int(self.winfo_width() or 1280)

        split_mode = "side" if w >= 1100 else "stack"
        if split_mode != self._split_mode:
            self._split_mode = split_mode
            self._hero_panel.pack_forget()
            self._auth_panel.pack_forget()
            if split_mode == "side":
                hero_side = "right" if self._lang == "ar" else "left"
                auth_side = "left" if self._lang == "ar" else "right"
                self._hero_panel.configure(width=430)
                self._hero_panel.pack_propagate(False)
                self._hero_panel.pack(side=hero_side, fill="y", padx=14, pady=14)
                self._auth_panel.pack(side=auth_side, fill="both", expand=True, padx=(0, 10), pady=8)
            else:
                self._auth_panel.pack(fill="both", expand=True, padx=10, pady=8)

        if not self._grid or not self._grid.winfo_exists():
            return
        children = self._grid.winfo_children()
        if not children:
            return
        cols = 1 if w < 860 else 2
        if cols == self._cols_mode:
            return
        self._cols_mode = cols

        for c in range(2):
            self._grid.grid_columnconfigure(c, weight=1 if c < cols else 0)
        for idx, card in enumerate(children):
            card.grid_configure(row=idx // cols, column=idx % cols, padx=7, pady=6, sticky="nsew")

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
            height=148,
            corner_radius=14,
            fg_color=t["accent_soft"] if (is_sel and t["mode"] == "light") else (t["bg_card_hover"] if is_sel else t["bg_card"]),
            border_width=2 if is_sel else 1,
            border_color=t["accent_primary"] if is_sel else t["border_subtle"],
        )
        card.grid(row=row, column=col, padx=7, pady=6, sticky="nsew")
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
            size=54,
            bg_color=t["bg_card"],
            border_color=t["accent_primary"] if is_sel else t["border_subtle"],
        ).pack(side="right" if lang == "ar" else "left")

        info = ctk.CTkFrame(top, fg_color="transparent")
        info.pack(side="right" if lang == "ar" else "left", fill="both", expand=True, padx=10)

        anchor = "e" if lang == "ar" else "w"
        full_name = f"{acc['first_name']} {acc['last_name']}"
        ctk.CTkLabel(
            info,
            text=full_name,
            font=font_spec(lang, 15, "bold", text=full_name),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="x")

        role_txt = str(acc.get("role") or "").strip()
        sub = f"@{acc['username']}" + (f"  •  {role_txt}" if role_txt else "")
        ctk.CTkLabel(
            info,
            text=sub,
            font=font_spec(lang, 12, text=sub),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x")

        cnt = int(acc.get("asset_count", 0))
        badge_txt = f"{cnt} عتاد مسجل" if lang == "ar" else f"{cnt} Asset(s)"
        ctk.CTkLabel(
            info,
            text=badge_txt,
            font=font_spec(lang, 12, "bold"),
            text_color=t["accent_primary"],
            anchor=anchor,
        ).pack(fill="x", pady=(1, 0))

        bottom = ctk.CTkFrame(card, fg_color="transparent")
        bottom.pack(fill="x", padx=14, pady=(2, 12))

        ctk.CTkButton(
            bottom,
            text="اختيار الحساب" if lang == "ar" else "Select Account",
            height=34,
            corner_radius=9,
            fg_color=t["accent_primary"] if is_sel else t["bg_input"],
            hover_color=t["accent_primary_bright"],
            border_width=0 if is_sel else 1,
            border_color=t["border_subtle"],
            text_color="#FFFFFF" if is_sel else t["text_primary"],
            font=font_spec(lang, 12, "bold"),
            command=lambda a=acc: self._select_account(a),
        ).pack(side="right" if lang == "ar" else "left", fill="x", expand=True)

        if total_accounts > 1:
            ctk.CTkButton(
                bottom,
                text="",
                image=get_vector_icon("trash", t["accent_danger"], 16),
                width=38,
                height=34,
                corner_radius=9,
                fg_color="transparent",
                hover_color=t["bg_card_hover"],
                border_width=1,
                border_color=t["accent_danger"],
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
            height=148,
            corner_radius=14,
            fg_color=t["bg_input"],
            border_width=1,
            border_color=t["accent_primary"],
        )
        card.grid(row=row, column=col, padx=7, pady=6, sticky="nsew")
        card.pack_propagate(False)

        inner = ctk.CTkFrame(card, fg_color="transparent")
        inner.place(relx=0.5, rely=0.5, anchor="center")

        ctk.CTkLabel(
            inner,
            text=(
                f"إنشاء حساب جديد ({count}/{MAX_ACCOUNTS})"
                if lang == "ar"
                else f"Create New Account ({count}/{MAX_ACCOUNTS})"
            ),
            font=font_spec(lang, 13, "bold"),
            text_color=t["text_primary"],
        ).pack(pady=(0, 10))
        ctk.CTkButton(
            inner,
            text=tr(lang, "btn_new_account"),
            image=get_vector_icon("plus", "#FFFFFF", 16),
            compound="right" if lang == "ar" else "left",
            height=38,
            width=175,
            corner_radius=9,
            fg_color=t["accent_primary"],
            hover_color=t["accent_primary_bright"],
            text_color="#FFFFFF",
            font=font_spec(lang, 12, "bold"),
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
