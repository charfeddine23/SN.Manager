"""Main Application Window for SNSI Manager with Fullscreen startup, 90 FPS backdrop, mandatory auth, and Reference layout."""

from __future__ import annotations

from typing import Any, Dict, Optional

import customtkinter as ctk

from ..breathing import BreathingCoordinator
from ..config import (
    APP_NAME,
    APP_VERSION,
    MOTION_90FPS,
    MOTION_INTERVAL_MS,
    THEME_PRESETS,
    THEMES,
    configure_logging,
    font_spec,
    get_theme_palette,
    tr,
)
from ..database import MAX_ACCOUNTS, DatabaseManager
from .account_switcher_view import AccountSwitcherView
from .assets_view import AssetsView
from .beneficiaries_view import BeneficiariesView
from .dashboard_view import DashboardView
from .icons import get_brand_crest, get_vector_icon
from .maintenance_view import MaintenanceView
from .onboarding_view import OnboardingWizardView
from .settings_view import SettingsView
from .widgets import AvatarBadge, BreathingStatusDot, LuxuryAnimatedBackdrop, ToastBanner


class SNSIManagerApp(ctk.CTk):
    """
    Root desktop window launching in Fullscreen with a 90 FPS luxury animated backdrop,
    mandatory welcome + account password login on every launch/lock, and Reference Light UI.
    """

    def __init__(self) -> None:
        super().__init__()

        self._db = DatabaseManager()
        self._logger = configure_logging(self._db.db_path.parent)
        self._logger.info("SNSI Manager started with database at %s", self._db.db_path)

        self._theme_name = self._db.get_setting("theme", "light")
        if self._theme_name not in THEMES:
            self._theme_name = "light"
        self._preset_name = self._db.get_setting("theme_preset", "royal")
        if self._preset_name not in THEME_PRESETS:
            self._preset_name = "royal"
        self._lang = self._db.get_setting("language", "ar")
        if self._lang not in ("ar", "en"):
            self._lang = "ar"
        self._motion_mode = self._db.get_setting("motion_mode", MOTION_90FPS)
        if self._motion_mode not in MOTION_INTERVAL_MS:
            self._motion_mode = MOTION_90FPS

        self._theme: Dict[str, str] = get_theme_palette(self._theme_name, self._preset_name)
        ctk.set_appearance_mode(self._theme["mode"])

        self.title(f"{APP_NAME}  {APP_VERSION}")
        sw = max(1024, int(self.winfo_screenwidth() or 1440))
        sh = max(680, int(self.winfo_screenheight() or 900))
        try:
            cur_scale = float(ctk.ScalingTracker.get_window_scaling(self))
        except Exception:
            cur_scale = 1.0
        if sw >= 2500 and cur_scale <= 1.05:
            try:
                ctk.set_widget_scaling(1.25)
            except Exception:
                pass
        init_w = max(1040, min(1920, int(sw * 0.90)))
        init_h = max(680, min(1140, int(sh * 0.90)))
        pos_x = max(0, (sw - init_w) // 2)
        pos_y = max(0, (sh - init_h) // 2)
        self.geometry(f"{init_w}x{init_h}+{pos_x}+{pos_y}")
        self.minsize(920, 620)
        self.configure(fg_color=self._theme["bg_root"])

        self._breathing = BreathingCoordinator(self, period_seconds=7.0, motion_mode=self._motion_mode)
        self._breathing.start()

        self._authenticated = False
        self._active_route = "dashboard"
        self._active_view: Optional[ctk.CTkFrame] = None
        self._nav_buttons: Dict[str, ctk.CTkButton] = {}
        self._nav_meta: Dict[str, str] = {}
        self._nav_icons: Dict[str, tuple[Any, Any]] = {}
        self._sidebar: Optional[ctk.CTkFrame] = None
        self._shell_backdrop: Optional[LuxuryAnimatedBackdrop] = None
        self._brand_sub_lbl: Optional[ctk.CTkLabel] = None
        self._brand_title_lbl: Optional[ctk.CTkLabel] = None
        self._prof_card: Optional[ctk.CTkFrame] = None
        self._db_footer: Optional[ctk.CTkFrame] = None
        self._fs_top_btn: Optional[ctk.CTkButton] = None
        self._sidebar_mode: str = ""
        self._resize_after_id: Optional[str] = None
        self._toast: Optional[ToastBanner] = None
        self._pending_quick_search: str = ""

        # Launch automatically in fullscreen mode with F11 toggle & clean Escape exit
        self._is_fullscreen = True
        self._set_fullscreen(True)
        self.after(60, lambda: self._set_fullscreen(True) if self._is_fullscreen else None)

        self.bind("<Configure>", self._on_window_configure)
        self.bind("<F11>", self._toggle_fullscreen)
        self.bind("<Escape>", self._on_escape_key)
        self.protocol("WM_DELETE_WINDOW", self._on_close)

        # Always show Luxury Welcome + Mandatory Password Login on every launch
        self._show_welcome_login()

    def _set_fullscreen(self, enabled: bool) -> None:
        self._is_fullscreen = bool(enabled)
        try:
            self.attributes("-fullscreen", self._is_fullscreen)
        except Exception:
            if self._is_fullscreen:
                try:
                    self.state("zoomed")
                except Exception:
                    pass
        btn = getattr(self, "_fs_top_btn", None)
        if btn is not None:
            try:
                if btn.winfo_exists():
                    txt = tr(self._lang, "btn_exit_fullscreen") if self._is_fullscreen else tr(self._lang, "btn_fullscreen")
                    btn.configure(text=txt)
            except Exception:
                pass

    def _toggle_fullscreen(self, _event: Any = None) -> None:
        self._set_fullscreen(not self._is_fullscreen)

    def _on_escape_key(self, event: Any = None) -> None:
        # Exit fullscreen cleanly without closing the application (and without interfering with modals)
        if event is not None and event.widget is not None:
            try:
                if event.widget.winfo_toplevel() is not self:
                    return
            except Exception:
                pass
        if self._is_fullscreen:
            self._set_fullscreen(False)

    def _clear_root_widgets(self) -> None:
        if self._resize_after_id is not None:
            try:
                self.after_cancel(self._resize_after_id)
            except Exception:
                pass
            self._resize_after_id = None
        self._breathing.clear_view_callbacks()
        for child in list(self.winfo_children()):
            child.destroy()
        self._nav_buttons.clear()
        self._nav_meta.clear()
        self._nav_icons.clear()
        self._active_view = None
        self._sidebar = None
        self._shell_backdrop = None
        self._brand_sub_lbl = None
        self._brand_title_lbl = None
        self._prof_card = None
        self._db_footer = None
        self._fs_top_btn = None
        self._sidebar_mode = ""

    def _apply_account_preferences(self) -> Optional[Dict[str, Any]]:
        user = self._db.get_primary_user()
        if not user:
            return None
        lang = str(user.get("language") or "ar")
        theme_name = str(user.get("theme") or "light")
        preset_name = str(user.get("theme_preset") or "royal")
        motion_mode = str(user.get("motion_mode") or MOTION_90FPS)

        if lang in ("ar", "en"):
            self._lang = lang
        if theme_name in THEMES:
            self._theme_name = theme_name
        if preset_name in THEME_PRESETS:
            self._preset_name = preset_name
        if motion_mode in MOTION_INTERVAL_MS:
            self._motion_mode = motion_mode

        self._theme = get_theme_palette(self._theme_name, self._preset_name)
        ctk.set_appearance_mode(self._theme["mode"])
        self.configure(fg_color=self._theme["bg_root"])
        self._breathing.set_motion_mode(self._motion_mode)
        return user

    def _show_welcome_login(self) -> None:
        self._authenticated = False
        self._clear_root_widgets()

        switcher = AccountSwitcherView(
            self,
            db=self._db,
            breathing=self._breathing,
            theme=self._theme,
            lang=self._lang,
            on_unlock_account=self._unlock_and_enter,
            on_create_new=lambda: self._show_onboarding(can_cancel=True),
            on_toggle_lang=self._set_welcome_language,
            on_toggle_theme=self._set_welcome_theme,
            on_toggle_fullscreen=self._toggle_fullscreen,
            is_fullscreen=self._is_fullscreen,
        )
        switcher.pack(fill="both", expand=True)

    def _set_welcome_language(self, lang: str) -> None:
        if lang in ("ar", "en"):
            self._lang = lang
            self._db.set_setting("language", lang)
            self._show_welcome_login()

    def _set_welcome_theme(self, theme_name: str) -> None:
        if theme_name in THEMES:
            self._theme_name = theme_name
            self._db.set_setting("theme", theme_name)
            self._theme = get_theme_palette(self._theme_name, self._preset_name)
            ctk.set_appearance_mode(self._theme["mode"])
            self.configure(fg_color=self._theme["bg_root"])
            self._show_welcome_login()

    def _unlock_and_enter(self, account_id: int) -> None:
        self._authenticated = True
        self._db.set_active_account(account_id)
        user = self._apply_account_preferences()
        self._build_shell()
        self._navigate("dashboard")
        if user:
            msg = (
                f"مرحباً {user['first_name']} {user['last_name']}!"
                if self._lang == "ar"
                else f"Welcome back, {user['first_name']} {user['last_name']}!"
            )
            self._show_toast(msg, "success")

    def _lock_session(self) -> None:
        self._show_welcome_login()

    def _show_onboarding(self, can_cancel: bool = True) -> None:
        accounts = self._db.list_user_accounts()
        if len(accounts) >= MAX_ACCOUNTS:
            self._show_toast(
                f"الحد الأقصى هو {MAX_ACCOUNTS} حسابات." if self._lang == "ar" else f"Maximum of {MAX_ACCOUNTS} accounts reached.",
                "warning",
            )
            return

        self._clear_root_widgets()
        existing = [str(a["username"]) for a in accounts]
        wizard = OnboardingWizardView(
            self,
            breathing=self._breathing,
            initial_lang=self._lang,
            initial_theme_name=self._theme_name,
            preset_name=self._preset_name,
            on_preview_theme=self._preview_onboarding_theme,
            on_complete=self._complete_onboarding,
            existing_usernames=existing,
            can_cancel=can_cancel,
            on_cancel=(self._show_welcome_login if not self._authenticated else (lambda: self._enter_current_shell())),
        )
        wizard.pack(fill="both", expand=True)

    def _enter_current_shell(self) -> None:
        self._apply_account_preferences()
        self._build_shell()
        self._navigate(self._active_route)

    def _preview_onboarding_theme(self, theme_name: str) -> None:
        if theme_name in THEMES:
            self._theme_name = theme_name
            self._theme = get_theme_palette(self._theme_name, self._preset_name)
            ctk.set_appearance_mode(self._theme["mode"])
            self.configure(fg_color=self._theme["bg_root"])

    def _complete_onboarding(
        self,
        first_name: str,
        last_name: str,
        username: str,
        password: str,
        role: str,
        avatar_data: str,
        lang: str,
        theme_name: str,
    ) -> None:
        self._lang = lang if lang in ("ar", "en") else "ar"
        self._theme_name = theme_name if theme_name in THEMES else "light"
        self._db.create_user_account(
            first_name=first_name,
            last_name=last_name,
            username=username,
            password=password,
            role=role,
            avatar_data=avatar_data,
            language=self._lang,
            theme=self._theme_name,
            theme_preset=self._preset_name,
            motion_mode=self._motion_mode,
        )
        self._db.set_setting("language", self._lang)
        self._db.set_setting("theme", self._theme_name)
        self._authenticated = True
        self._theme = get_theme_palette(self._theme_name, self._preset_name)
        ctk.set_appearance_mode(self._theme["mode"])
        self._build_shell()
        self._navigate("dashboard")
        welcome = (
            f"مرحباً {first_name} {last_name}! تم إنشاء حسابك بنجاح"
            if self._lang == "ar"
            else f"Welcome, {first_name} {last_name}! Account created"
        )
        self._show_toast(welcome, "success")

    def _build_shell(self) -> None:
        self._clear_root_widgets()

        t = self._theme
        lang = self._lang
        self.configure(fg_color=t["bg_root"])

        # 90 FPS Luxury Animated Background behind shell perimeter & header ribbon
        self._shell_backdrop = LuxuryAnimatedBackdrop(
            self,
            breathing=self._breathing,
            breath_key="shell_90fps_backdrop",
            theme=t,
            intensity=0.72,
        )
        self._shell_backdrop.place(x=0, y=0, relwidth=1.0, relheight=1.0)

        shell = ctk.CTkFrame(
            self,
            fg_color=t["bg_root"],
            corner_radius=12,
            border_width=1,
            border_color=t["border_subtle"],
        )
        shell.pack(fill="both", expand=True, padx=8, pady=(8, 8))

        sidebar_side = "right" if lang == "ar" else "left"
        content_side = "left" if lang == "ar" else "right"

        # Reference White Sidebar (#FFFFFF in light mode)
        sidebar = ctk.CTkFrame(
            shell,
            width=276,
            corner_radius=0,
            fg_color=t["bg_sidebar"],
            border_width=1,
            border_color=t["border_subtle"],
        )
        sidebar.pack(side=sidebar_side, fill="y")
        sidebar.pack_propagate(False)
        self._sidebar = sidebar

        # Brand Header
        brand_box = ctk.CTkFrame(sidebar, fg_color="transparent")
        brand_box.pack(fill="x", padx=18, pady=(20, 14))

        brand_row = ctk.CTkFrame(brand_box, fg_color="transparent")
        brand_row.pack(fill="x")

        crest_img = get_brand_crest(42, t["accent_primary"], t["accent_secondary"])
        if crest_img is not None:
            self._brand_crest_lbl = ctk.CTkLabel(brand_row, text="", image=crest_img, width=42, height=42)
            self._brand_crest_lbl.pack(side="right" if lang == "ar" else "left", padx=(0, 10) if lang == "en" else (10, 0))
        else:
            logo_badge = ctk.CTkFrame(
                brand_row,
                width=40,
                height=40,
                corner_radius=10,
                fg_color=t["accent_primary"],
            )
            logo_badge.pack_propagate(False)
            logo_badge.pack(side="right" if lang == "ar" else "left", padx=(0, 10) if lang == "en" else (10, 0))
            ctk.CTkLabel(
                logo_badge,
                text="S",
                font=font_spec("en", 18, "bold"),
                text_color="#FFFFFF",
            ).place(relx=0.5, rely=0.5, anchor="center")

        self._brand_title_lbl = ctk.CTkLabel(
            brand_row,
            text=APP_NAME,
            font=font_spec("en", 20, "bold"),
            text_color=t["text_primary"],
        )
        self._brand_title_lbl.pack(side="right" if lang == "ar" else "left")

        self._brand_sub_lbl = ctk.CTkLabel(
            brand_box,
            text=f"IT Asset Suite  •  {APP_VERSION}",
            font=font_spec("en", 12),
            text_color=t["text_secondary"],
            anchor="e" if lang == "ar" else "w",
        )
        self._brand_sub_lbl.pack(fill="x", pady=(5, 0))

        # Section caption ("Menu" / "القائمة")
        ctk.CTkLabel(
            sidebar,
            text="القائمة الرئيسية" if lang == "ar" else "Menu",
            font=font_spec(lang, 12, "bold"),
            text_color=t["text_muted"],
            anchor="e" if lang == "ar" else "w",
        ).pack(fill="x", padx=18, pady=(6, 6))

        # Navigation Buttons (Reference Royal Blue #2563EB active pill + crisp 4x Retina vector icons)
        nav_items = [
            ("dashboard", tr(lang, "nav_dashboard")),
            ("assets", tr(lang, "nav_assets")),
            ("beneficiaries", tr(lang, "nav_beneficiaries")),
            ("maintenance", tr(lang, "nav_maintenance")),
            ("settings", tr(lang, "nav_settings")),
        ]
        self._nav_indicators: Dict[str, ctk.CTkFrame] = {}
        nav_compound = "right" if lang == "ar" else "left"
        ind_side = "right" if lang == "ar" else "left"
        for route, label in nav_items:
            row_wrap = ctk.CTkFrame(sidebar, fg_color="transparent")
            row_wrap.pack(fill="x", padx=12, pady=3)

            ind = ctk.CTkFrame(row_wrap, width=4, height=28, corner_radius=2, fg_color="transparent")
            ind.pack_propagate(False)
            ind.pack(side=ind_side, padx=(0, 4) if lang == "en" else (4, 0), pady=10)
            self._nav_indicators[route] = ind

            active_ico = get_vector_icon(route, t["text_on_accent"], 20)
            inactive_ico = get_vector_icon(route, t["text_secondary"], 20)
            btn = ctk.CTkButton(
                row_wrap,
                text=f"  {label}",
                image=inactive_ico,
                compound=nav_compound,
                height=48,
                corner_radius=11,
                anchor="e" if lang == "ar" else "w",
                font=font_spec(lang, 14, "bold"),
                fg_color="transparent",
                hover_color=t["bg_card_hover"],
                text_color=t["text_secondary"],
                command=lambda r=route: self._navigate(r),
            )
            btn.pack(side=ind_side, fill="x", expand=True)
            self._nav_buttons[route] = btn
            self._nav_meta[route] = label
            self._nav_icons[route] = (active_ico, inactive_ico)

        # Hairline Divider + Sidebar Footer: Local DB Connection + Lock Session
        db_footer = ctk.CTkFrame(
            sidebar,
            fg_color=t["bg_input"],
            corner_radius=12,
            border_width=1,
            border_color=t["border_subtle"],
        )
        db_footer.pack(side="bottom", fill="x", padx=14, pady=16)
        self._db_footer = db_footer

        ctk.CTkFrame(sidebar, height=1, fg_color=t["border_subtle"]).pack(side="bottom", fill="x", padx=18, pady=(0, 4))

        status_line = ctk.CTkFrame(db_footer, fg_color="transparent")
        status_line.pack(fill="x", padx=12, pady=(12, 4))

        BreathingStatusDot(
            status_line,
            breathing=self._breathing,
            breath_key="footer_db_dot",
            color_dim=t["border_subtle"],
            color_bright=t["accent_success"] if self._db.is_connected() else t["accent_danger"],
            size=9,
            phase_offset=2.0,
        ).pack(side="right" if lang == "ar" else "left", padx=4)

        ctk.CTkLabel(
            status_line,
            text=tr(lang, "db_connected"),
            font=font_spec(lang, 12, "bold"),
            text_color=t["accent_success"],
        ).pack(side="right" if lang == "ar" else "left")

        ctk.CTkLabel(
            db_footer,
            text=str(self._db.db_path),
            font=font_spec("en", 10),
            text_color=t["text_muted"],
            wraplength=228,
            justify="right" if lang == "ar" else "left",
        ).pack(fill="x", padx=12, pady=(0, 10))

        ctk.CTkButton(
            db_footer,
            text=tr(lang, "btn_lock_app"),
            image=get_vector_icon("lock", t["text_primary"], 16),
            compound="right" if lang == "ar" else "left",
            height=38,
            corner_radius=9,
            fg_color=t["bg_card"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12, "bold"),
            command=self._lock_session,
        ).pack(fill="x", padx=12, pady=(0, 12))

        # Right/Left Workspace Column (Top Reference Bar + View Content Host)
        right_col = ctk.CTkFrame(shell, fg_color="transparent")
        right_col.pack(side=content_side, fill="both", expand=True)

        # Reference White Top Bar
        topbar = ctk.CTkFrame(
            right_col,
            height=68,
            corner_radius=0,
            fg_color=t["bg_sidebar"],
            border_width=1,
            border_color=t["border_subtle"],
        )
        topbar.pack(fill="x")
        topbar.pack_propagate(False)

        # Quick Global Search Entry (Left in EN, Right in AR)
        search_wrap = ctk.CTkFrame(
            topbar,
            height=42,
            corner_radius=10,
            fg_color=t["bg_input"],
            border_width=1,
            border_color=t["border_subtle"],
        )
        search_wrap.pack(side="right" if lang == "ar" else "left", padx=20, pady=13)
        search_wrap.pack_propagate(False)
        search_wrap.configure(width=380)

        ctk.CTkLabel(
            search_wrap,
            text="",
            image=get_vector_icon("search", t["text_secondary"], 18),
            width=26,
        ).pack(side="right" if lang == "ar" else "left", padx=(10, 4) if lang == "en" else (4, 10))

        self._top_search_var = ctk.StringVar()
        top_search = ctk.CTkEntry(
            search_wrap,
            textvariable=self._top_search_var,
            height=38,
            border_width=0,
            fg_color="transparent",
            text_color=t["text_primary"],
            justify="right" if lang == "ar" else "left",
            placeholder_text=tr(lang, "search_dash_placeholder"),
            font=font_spec(lang, 13),
        )
        top_search.pack(side="right" if lang == "ar" else "left", fill="both", expand=True, padx=4)
        top_search.bind("<Return>", lambda _e: self._run_global_search())
        top_search.bind("<FocusIn>", lambda _e: search_wrap.configure(border_color=t["accent_primary"], border_width=2))
        top_search.bind("<FocusOut>", lambda _e: search_wrap.configure(border_color=t["border_subtle"], border_width=1))

        # User Pill + Controls on opposite side
        top_actions = ctk.CTkFrame(topbar, fg_color="transparent")
        top_actions.pack(side="left" if lang == "ar" else "right", padx=18, pady=12)

        primary_user = self._db.get_primary_user()
        if primary_user:
            user_pill = ctk.CTkFrame(
                top_actions,
                fg_color=t["bg_input"],
                corner_radius=20,
                border_width=1,
                border_color=t["border_subtle"],
            )
            user_pill.pack(side="right" if lang == "ar" else "left", padx=5)

            AvatarBadge(
                user_pill,
                first_name=str(primary_user["first_name"]),
                last_name=str(primary_user["last_name"]),
                username=str(primary_user["username"]),
                avatar_data=str(primary_user.get("avatar_data", "preset:sapphire")),
                size=34,
                bg_color=t["bg_input"],
                border_color=t["accent_primary"],
            ).pack(side="right" if lang == "ar" else "left", padx=(7, 7), pady=4)

            full_name = f"{primary_user['first_name']} {primary_user['last_name']}"
            ctk.CTkLabel(
                user_pill,
                text=full_name,
                font=font_spec(lang, 13, "bold", text=full_name),
                text_color=t["text_primary"],
            ).pack(side="right" if lang == "ar" else "left", padx=(0, 12) if lang == "en" else (12, 0))

        fs_txt = tr(lang, "btn_exit_fullscreen") if self._is_fullscreen else tr(lang, "btn_fullscreen")
        self._fs_top_btn = ctk.CTkButton(
            top_actions,
            text=fs_txt,
            image=get_vector_icon("fullscreen", t["text_primary"], 16),
            compound="right" if lang == "ar" else "left",
            height=40,
            corner_radius=10,
            fg_color=t["bg_input"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12, "bold"),
            command=self._toggle_fullscreen,
        )
        self._fs_top_btn.pack(side="right" if lang == "ar" else "left", padx=5)

        next_lang = "en" if lang == "ar" else "ar"
        ctk.CTkButton(
            top_actions,
            text="EN" if lang == "ar" else "AR",
            width=54,
            height=40,
            corner_radius=10,
            fg_color=t["bg_input"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            font=font_spec("en", 12, "bold"),
            command=lambda l=next_lang: self._set_language(l),
        ).pack(side="right" if lang == "ar" else "left", padx=5)

        self._content_host = ctk.CTkFrame(right_col, fg_color=t["bg_root"], corner_radius=0)
        self._content_host.pack(fill="both", expand=True)
        self._apply_responsive_sidebar()

    def _run_global_search(self) -> None:
        q = self._top_search_var.get().strip()
        if not q:
            return
        self._navigate("assets")
        if isinstance(self._active_view, AssetsView):
            self._active_view.apply_external_search(q)

    def _on_window_configure(self, event: Any) -> None:
        if event.widget is not self:
            return
        if self._resize_after_id is not None:
            try:
                self.after_cancel(self._resize_after_id)
            except Exception:
                pass
        self._resize_after_id = self.after(75, self._apply_responsive_sidebar)

    def _apply_responsive_sidebar(self) -> None:
        self._resize_after_id = None
        if not self._sidebar or not self._sidebar.winfo_exists():
            return
        w = int(self.winfo_width() or 1280)
        mode = "compact" if w < 900 else ("medium" if w < 1140 else "wide")
        if mode == self._sidebar_mode:
            return
        self._sidebar_mode = mode
        lang = self._lang

        if mode == "compact":
            self._sidebar.configure(width=84)
            for lbl in (self._brand_title_lbl, self._brand_sub_lbl):
                if lbl and lbl.winfo_exists():
                    lbl.pack_forget()
            if self._db_footer and self._db_footer.winfo_exists():
                self._db_footer.pack_forget()
            for route, btn in self._nav_buttons.items():
                btn.configure(text="", anchor="center")
        else:
            side_w = 226 if mode == "medium" else 276
            self._sidebar.configure(width=side_w)
            if self._brand_title_lbl and self._brand_title_lbl.winfo_exists() and not self._brand_title_lbl.winfo_ismapped():
                self._brand_title_lbl.pack(side="right" if lang == "ar" else "left")
            if self._brand_sub_lbl and self._brand_sub_lbl.winfo_exists() and not self._brand_sub_lbl.winfo_ismapped():
                self._brand_sub_lbl.pack(fill="x", pady=(5, 0))
            if self._db_footer and self._db_footer.winfo_exists() and not self._db_footer.winfo_ismapped():
                self._db_footer.pack(side="bottom", fill="x", padx=14, pady=16)
            nav_compound = "right" if lang == "ar" else "left"
            for route, btn in self._nav_buttons.items():
                label = self._nav_meta[route]
                btn.configure(
                    text=f"  {label}",
                    compound=nav_compound,
                    anchor="e" if lang == "ar" else "w",
                    font=font_spec(lang, 13 if mode == "medium" else 14, "bold"),
                )

    def _navigate(self, route: str) -> None:
        self._active_route = route
        t = self._theme

        for r, btn in self._nav_buttons.items():
            act_ico, inact_ico = self._nav_icons.get(r, (None, None))
            ind = self._nav_indicators.get(r) if hasattr(self, "_nav_indicators") else None
            if r == route:
                btn.configure(
                    fg_color=t["accent_primary"],
                    hover_color=t["accent_primary_bright"],
                    text_color=t["text_on_accent"],
                    image=act_ico,
                    border_width=0,
                )
                if ind is not None:
                    ind.configure(fg_color=t["accent_secondary"])
            else:
                btn.configure(
                    fg_color="transparent",
                    hover_color=t["bg_card_hover"],
                    text_color=t["text_secondary"],
                    image=inact_ico,
                    border_width=0,
                )
                if ind is not None:
                    ind.configure(fg_color="transparent")

        if self._active_view is not None:
            self._active_view.destroy()
            self._active_view = None

        if route == "dashboard":
            view: ctk.CTkFrame = DashboardView(
                self._content_host,
                db=self._db,
                breathing=self._breathing,
                theme=t,
                lang=self._lang,
                on_navigate=self._navigate,
                on_quick_add=self._quick_add_from_dashboard,
            )
        elif route == "assets":
            view = AssetsView(
                self._content_host,
                db=self._db,
                breathing=self._breathing,
                theme=t,
                lang=self._lang,
                on_notify=self._show_toast,
                on_data_changed=self._on_data_changed,
            )
        elif route == "beneficiaries":
            view = BeneficiariesView(
                self._content_host,
                db=self._db,
                breathing=self._breathing,
                theme=t,
                lang=self._lang,
                on_notify=self._show_toast,
            )
        elif route == "maintenance":
            view = MaintenanceView(
                self._content_host,
                db=self._db,
                breathing=self._breathing,
                theme=t,
                lang=self._lang,
                on_notify=self._show_toast,
                on_data_changed=self._on_data_changed,
            )
        else:
            view = SettingsView(
                self._content_host,
                db=self._db,
                breathing=self._breathing,
                theme=t,
                lang=self._lang,
                current_theme_name=self._theme_name,
                current_preset=self._preset_name,
                current_motion_mode=self._motion_mode,
                is_fullscreen=self._is_fullscreen,
                on_change_theme=self._set_theme,
                on_change_preset=self._set_preset,
                on_change_lang=self._set_language,
                on_change_motion_mode=self._set_motion_mode,
                on_toggle_fullscreen=self._toggle_fullscreen,
                on_lock_session=self._lock_session,
                on_create_account=lambda: self._show_onboarding(can_cancel=True),
                on_profile_updated=self._on_profile_updated,
                on_notify=self._show_toast,
            )

        self._active_view = view
        view.pack(fill="both", expand=True)

    def _on_profile_updated(self) -> None:
        self._build_shell()
        self._navigate("settings")
        self._show_toast(
            "تم تحديث بيانات الحساب والصورة." if self._lang == "ar" else "Profile & photo updated.",
            "success",
        )

    def _quick_add_from_dashboard(self) -> None:
        self._navigate("assets")
        if isinstance(self._active_view, AssetsView):
            self._breathing.schedule_once(40, self._active_view.open_add_dialog)

    def _on_data_changed(self) -> None:
        pass

    def _set_theme(self, theme_name: str) -> None:
        if theme_name not in THEMES or theme_name == self._theme_name:
            return
        self._theme_name = theme_name
        self._db.set_setting("theme", theme_name)
        self._db.update_account_preferences(self._db.active_account_id, theme=theme_name)
        self._theme = get_theme_palette(self._theme_name, self._preset_name)
        ctk.set_appearance_mode(self._theme["mode"])
        self._build_shell()
        self._navigate(self._active_route)

    def _set_preset(self, preset_name: str) -> None:
        if preset_name not in THEME_PRESETS or preset_name == self._preset_name:
            return
        self._preset_name = preset_name
        self._db.set_setting("theme_preset", preset_name)
        self._db.update_account_preferences(self._db.active_account_id, theme_preset=preset_name)
        self._theme = get_theme_palette(self._theme_name, self._preset_name)
        self._build_shell()
        self._navigate(self._active_route)

    def _set_language(self, lang: str) -> None:
        if lang not in ("ar", "en") or lang == self._lang:
            return
        self._lang = lang
        self._db.set_setting("language", lang)
        self._db.update_account_preferences(self._db.active_account_id, language=lang)
        self._build_shell()
        self._navigate(self._active_route)

    def _set_motion_mode(self, mode: str) -> None:
        if mode not in MOTION_INTERVAL_MS:
            return
        self._motion_mode = mode
        self._db.set_setting("motion_mode", mode)
        self._db.update_account_preferences(self._db.active_account_id, motion_mode=mode)
        self._breathing.set_motion_mode(mode)

    def _show_toast(self, message: str, kind: str = "info") -> None:
        if self._toast is not None:
            try:
                if self._toast.winfo_exists():
                    self._toast.destroy()
            except Exception:
                pass
        self._toast = ToastBanner(self, self._breathing, self._theme, message=message, kind=kind)
        self._toast.place(relx=0.5, rely=0.95, anchor="s")

    def _on_close(self) -> None:
        self._logger.info("Shutting down SNSI Manager cleanly...")
        if self._resize_after_id is not None:
            try:
                self.after_cancel(self._resize_after_id)
            except Exception:
                pass
        self._breathing.stop_all()
        self._db.close()
        self.destroy()
