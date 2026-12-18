"""Main Application Window for SNSI Manager modeled after Microsoft Excel / Office 365 (Fluent UI)."""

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
    get_windows_dpi_scale,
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
from .widgets import AvatarBadge, ExcelSearchBox, ToastBanner


class SNSIManagerApp(ctk.CTk):
    """
    Root desktop window launching in Fullscreen with Microsoft Fluent / Office 365 shell,
    mandatory account selection & password login, top command bar, and 24px Office status bar.
    """

    def __init__(self) -> None:
        super().__init__()

        self._db = DatabaseManager()
        self._logger = configure_logging(self._db.db_path.parent)
        self._logger.info("SNSI Manager started with database at %s", self._db.db_path)

        self._theme_name = self._db.get_setting("theme", "light")
        if self._theme_name not in THEMES:
            self._theme_name = "light"

        raw_preset = self._db.get_setting("theme_preset", "fluent_blue")
        if raw_preset in ("royal", "sapphire"):
            raw_preset = "fluent_blue"
        elif raw_preset == "emerald":
            raw_preset = "excel_green"
        self._preset_name = raw_preset if raw_preset in THEME_PRESETS else "fluent_blue"

        self._lang = self._db.get_setting("language", "ar")
        if self._lang not in ("ar", "en"):
            self._lang = "ar"
        self._motion_mode = self._db.get_setting("motion_mode", MOTION_90FPS)
        if self._motion_mode not in MOTION_INTERVAL_MS:
            self._motion_mode = MOTION_90FPS

        self._theme: Dict[str, str] = get_theme_palette(self._theme_name, self._preset_name)
        ctk.set_appearance_mode(self._theme["mode"])

        self.title(f"{APP_NAME}  {APP_VERSION}")
        sw = max(1024, int(self.winfo_screenwidth() or 1920))
        sh = max(680, int(self.winfo_screenheight() or 1080))
        win_dpi_scale = get_windows_dpi_scale()
        try:
            cur_scale = float(ctk.ScalingTracker.get_window_scaling(self))
        except Exception:
            cur_scale = 1.0

        # Synchronize CustomTkinter + Tk DPI scaling cleanly without double-scaling
        target_scale = max(win_dpi_scale, cur_scale)
        if sw >= 2500 and target_scale <= 1.08:
            target_scale = 1.40
        elif sw >= 1900 and target_scale <= 1.04:
            target_scale = 1.12
        if abs(target_scale - cur_scale) > 0.05:
            try:
                ctk.set_widget_scaling(target_scale)
                ctk.set_window_scaling(target_scale)
            except Exception:
                pass
        try:
            self.tk.call("tk", "scaling", (target_scale * 96.0) / 72.0)
        except Exception:
            pass

        init_w = max(1080, min(1920, int(sw * 0.90)))
        init_h = max(700, min(1140, int(sh * 0.90)))
        pos_x = max(0, (sw - init_w) // 2)
        pos_y = max(0, (sh - init_h) // 2)
        self.geometry(f"{init_w}x{init_h}+{pos_x}+{pos_y}")
        self.minsize(960, 640)
        self.configure(fg_color=self._theme.get("bg_chrome", self._theme["bg_root"]))

        self._breathing = BreathingCoordinator(self, period_seconds=7.0, motion_mode=self._motion_mode)
        self._breathing.start()

        self._authenticated = False
        self._active_route = "dashboard"
        self._active_view: Optional[ctk.CTkFrame] = None
        self._nav_buttons: Dict[str, ctk.CTkButton] = {}
        self._nav_meta: Dict[str, str] = {}
        self._nav_icons: Dict[str, tuple[Any, Any]] = {}
        self._nav_indicators: Dict[str, ctk.CTkFrame] = {}
        self._sidebar: Optional[ctk.CTkFrame] = None
        self._menu_caption_lbl: Optional[ctk.CTkLabel] = None
        self._fs_top_btn: Optional[ctk.CTkButton] = None
        self._top_search_box: Optional[ExcelSearchBox] = None
        self._top_search_entry: Optional[ctk.CTkEntry] = None
        self._status_bar_state_lbl: Optional[ctk.CTkLabel] = None
        self._status_bar_records_lbl: Optional[ctk.CTkLabel] = None
        self._sidebar_mode: str = ""
        self._resize_after_id: Optional[str] = None
        self._toast: Optional[ToastBanner] = None

        # Launch automatically in fullscreen mode with F11 toggle & clean Escape exit
        self._is_fullscreen = True
        self._set_fullscreen(True)
        self.after(60, lambda: self._set_fullscreen(True) if self._is_fullscreen else None)

        self.bind("<Configure>", self._on_window_configure)
        self.bind("<F11>", self._toggle_fullscreen)
        self.bind("<Escape>", self._on_escape_key)
        self.bind("<Control-f>", self._on_ctrl_f)
        self.bind("<Control-F>", self._on_ctrl_f)
        self.protocol("WM_DELETE_WINDOW", self._on_close)

        # Always show Mandatory Sign-In screen on every launch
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
        if event is not None and event.widget is not None:
            try:
                if event.widget.winfo_toplevel() is not self:
                    return
            except Exception:
                pass
        if self._is_fullscreen:
            self._set_fullscreen(False)

    def _on_ctrl_f(self, _event: Any = None) -> str:
        """Focus the active view's search input (if available) or the global top search entry."""
        view = self._active_view
        if view is not None and hasattr(view, "focus_search"):
            try:
                view.focus_search()  # type: ignore[attr-defined]
                return "break"
            except Exception:
                pass
        if self._top_search_entry is not None:
            try:
                if self._top_search_entry.winfo_exists():
                    self._top_search_entry.focus_set()
                    return "break"
            except Exception:
                pass
        return "break"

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
        self._nav_indicators.clear()
        self._active_view = None
        self._sidebar = None
        self._menu_caption_lbl = None
        self._fs_top_btn = None
        self._top_search_box = None
        self._top_search_entry = None
        self._status_bar_state_lbl = None
        self._status_bar_records_lbl = None
        self._sidebar_mode = ""

    def _apply_account_preferences(self) -> Optional[Dict[str, Any]]:
        user = self._db.get_primary_user()
        if not user:
            return None
        lang = str(user.get("language") or "ar")
        theme_name = str(user.get("theme") or "light")
        preset_name = str(user.get("theme_preset") or "fluent_blue")
        if preset_name in ("royal", "sapphire"):
            preset_name = "fluent_blue"
        elif preset_name == "emerald":
            preset_name = "excel_green"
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
        self.configure(fg_color=self._theme.get("bg_chrome", self._theme["bg_root"]))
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
            self.configure(fg_color=self._theme.get("bg_chrome", self._theme["bg_root"]))
            self._show_welcome_login()

    def _unlock_and_enter(self, account_id: int) -> None:
        self._authenticated = True
        self._db.set_active_account(account_id)
        user = self._apply_account_preferences()
        self._build_shell()
        self._navigate("dashboard")
        if user:
            msg = (
                f"مرحباً {user['first_name']} {user['last_name']}"
                if self._lang == "ar"
                else f"Welcome back, {user['first_name']} {user['last_name']}"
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
            self.configure(fg_color=self._theme.get("bg_chrome", self._theme["bg_root"]))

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
        chrome_bg = t.get("bg_chrome", t["bg_root"])
        self.configure(fg_color=chrome_bg)

        shell = ctk.CTkFrame(self, fg_color=chrome_bg, corner_radius=0)
        shell.pack(fill="both", expand=True)

        # 1. Top Office Title & Utility Chrome Bar (#F3F3F3 light / #1F1F1F dark)
        topbar = ctk.CTkFrame(shell, height=54, corner_radius=0, fg_color=chrome_bg)
        topbar.pack(side="top", fill="x")
        topbar.pack_propagate(False)

        brand_side = "right" if lang == "ar" else "left"
        ctrl_side = "left" if lang == "ar" else "right"

        brand_box = ctk.CTkFrame(topbar, fg_color="transparent")
        brand_box.pack(side=brand_side, padx=16, pady=8)

        crest_img = get_brand_crest(30, t["accent_primary"], t["accent_secondary"])
        if crest_img is not None:
            ctk.CTkLabel(brand_box, text="", image=crest_img, width=30, height=30).pack(
                side=brand_side, padx=(0, 8) if lang == "en" else (8, 0)
            )
        ctk.CTkLabel(
            brand_box,
            text=APP_NAME,
            font=font_spec("en", 16, "bold"),
            text_color=t["text_primary"],
        ).pack(side=brand_side)
        ctk.CTkLabel(
            brand_box,
            text=f"  ·  {APP_VERSION}",
            font=font_spec("en", 12),
            text_color=t["text_muted"],
        ).pack(side=brand_side)

        # Unified Global Search Entry in Top Office Header
        self._top_search_box = ExcelSearchBox(
            topbar,
            theme=t,
            lang=lang,
            placeholder=tr(lang, "search_dash_placeholder"),
            width=360,
            height=34,
            on_enter=self._run_global_search,
        )
        self._top_search_box.pack(side=brand_side, padx=16, pady=10)
        self._top_search_var = self._top_search_box.var
        self._top_search_entry = self._top_search_box.entry

        # Top Right/Left Account + Window Controls
        top_actions = ctk.CTkFrame(topbar, fg_color="transparent")
        top_actions.pack(side=ctrl_side, padx=14, pady=9)

        primary_user = self._db.get_primary_user()
        if primary_user:
            user_pill = ctk.CTkFrame(
                top_actions,
                fg_color=t["bg_surface"],
                corner_radius=4,
                border_width=1,
                border_color=t["border_subtle"],
                height=34,
            )
            user_pill.pack(side=brand_side, padx=4)

            AvatarBadge(
                user_pill,
                first_name=str(primary_user["first_name"]),
                last_name=str(primary_user["last_name"]),
                username=str(primary_user["username"]),
                avatar_data=str(primary_user.get("avatar_data", "preset:sapphire")),
                size=26,
                bg_color=t["bg_surface"],
                border_color=t["accent_primary"],
            ).pack(side=brand_side, padx=6, pady=3)

            full_name = f"{primary_user['first_name']} {primary_user['last_name']}"
            ctk.CTkLabel(
                user_pill,
                text=full_name,
                font=font_spec(lang, 13, "bold", text=full_name),
                text_color=t["text_primary"],
            ).pack(side=brand_side, padx=(0, 10) if lang == "en" else (10, 0))

        next_theme = "dark" if t["mode"] == "light" else "light"
        theme_icon = "moon" if t["mode"] == "light" else "sun"
        ctk.CTkButton(
            top_actions,
            text="",
            image=get_vector_icon(theme_icon, t["text_primary"], 16),
            width=36,
            height=34,
            corner_radius=4,
            fg_color=t["bg_surface"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            command=lambda m=next_theme: self._set_theme(m),
        ).pack(side=brand_side, padx=3)

        next_lang = "en" if lang == "ar" else "ar"
        ctk.CTkButton(
            top_actions,
            text="EN" if lang == "ar" else "AR",
            width=44,
            height=34,
            corner_radius=4,
            fg_color=t["bg_surface"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            font=font_spec("en", 12, "bold"),
            command=lambda l=next_lang: self._set_language(l),
        ).pack(side=brand_side, padx=3)

        fs_txt = tr(lang, "btn_exit_fullscreen") if self._is_fullscreen else tr(lang, "btn_fullscreen")
        self._fs_top_btn = ctk.CTkButton(
            top_actions,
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
            command=self._toggle_fullscreen,
        )
        self._fs_top_btn.pack(side=brand_side, padx=3)

        ctk.CTkButton(
            top_actions,
            text=tr(lang, "btn_lock_app"),
            image=get_vector_icon("lock", t["text_primary"], 15),
            compound=brand_side,
            height=34,
            corner_radius=4,
            fg_color=t["bg_surface"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12, "bold"),
            command=self._lock_session,
        ).pack(side=brand_side, padx=3)

        # Hairline border under topbar
        ctk.CTkFrame(shell, height=1, fg_color=t["border_subtle"], corner_radius=0).pack(side="top", fill="x")

        # 2. Clean 28px Bottom Office Status Bar (pinned before main body pack)
        ctk.CTkFrame(shell, height=1, fg_color=t["border_subtle"], corner_radius=0).pack(side="bottom", fill="x")
        status_bar = ctk.CTkFrame(shell, height=28, corner_radius=0, fg_color=chrome_bg)
        status_bar.pack(side="bottom", fill="x")
        status_bar.pack_propagate(False)

        connected = self._db.is_connected()
        self._status_bar_state_lbl = ctk.CTkLabel(
            status_bar,
            text=tr(lang, "status_bar_state") if connected else tr(lang, "status_bar_disconnected"),
            font=font_spec(lang, 12, "bold"),
            text_color=t["accent_success"] if connected else t["accent_danger"],
        )
        self._status_bar_state_lbl.pack(side=brand_side, padx=14)

        ctk.CTkFrame(status_bar, width=1, height=16, fg_color=t["border_subtle"]).pack(side=brand_side, padx=2, pady=6)

        path_txt = f"{tr(lang, 'status_bar_path')}: {self._db.db_path}"
        ctk.CTkLabel(
            status_bar,
            text=path_txt,
            font=font_spec(lang, 12, text=path_txt),
            text_color=t["text_secondary"],
        ).pack(side=brand_side, padx=12)

        ctk.CTkFrame(status_bar, width=1, height=16, fg_color=t["border_subtle"]).pack(side=brand_side, padx=2, pady=6)

        self._status_bar_records_lbl = ctk.CTkLabel(
            status_bar,
            text=f"{tr(lang, 'status_bar_records')}: 0",
            font=font_spec(lang, 12, "bold"),
            text_color=t["text_primary"],
        )
        self._status_bar_records_lbl.pack(side=brand_side, padx=12)

        ver_txt = f"{tr(lang, 'status_bar_version')}: {APP_VERSION}"
        ctk.CTkLabel(
            status_bar,
            text=ver_txt,
            font=font_spec(lang, 12),
            text_color=t["text_secondary"],
        ).pack(side=ctrl_side, padx=14)

        # 3. Main Body (Sidebar Rail + Hairline + Crisp Content Workspace)
        body = ctk.CTkFrame(shell, fg_color="transparent", corner_radius=0)
        body.pack(fill="both", expand=True)

        sidebar_side = "right" if lang == "ar" else "left"
        content_side = "left" if lang == "ar" else "right"

        sidebar = ctk.CTkFrame(
            body,
            width=236,
            corner_radius=0,
            fg_color=t.get("bg_sidebar", chrome_bg),
        )
        sidebar.pack(side=sidebar_side, fill="y")
        sidebar.pack_propagate(False)
        self._sidebar = sidebar

        # Crisp 1px vertical hairline separating sidebar from white data workspace
        ctk.CTkFrame(body, width=1, fg_color=t["border_subtle"], corner_radius=0).pack(side=sidebar_side, fill="y")

        self._menu_caption_lbl = ctk.CTkLabel(
            sidebar,
            text="التنقل" if lang == "ar" else "Navigation",
            font=font_spec(lang, 12, "bold"),
            text_color=t["text_muted"],
            anchor="e" if lang == "ar" else "w",
        )
        self._menu_caption_lbl.pack(fill="x", padx=16, pady=(14, 8))

        nav_items = [
            ("dashboard", tr(lang, "nav_dashboard")),
            ("assets", tr(lang, "nav_assets")),
            ("beneficiaries", tr(lang, "nav_beneficiaries")),
            ("maintenance", tr(lang, "nav_maintenance")),
            ("settings", tr(lang, "nav_settings")),
        ]
        nav_compound = "right" if lang == "ar" else "left"
        for route, label in nav_items:
            row_wrap = ctk.CTkFrame(sidebar, fg_color="transparent")
            row_wrap.pack(fill="x", padx=8, pady=3)

            ind = ctk.CTkFrame(row_wrap, width=3, height=26, corner_radius=1, fg_color="transparent")
            ind.pack_propagate(False)
            ind.pack(side=sidebar_side, padx=(0, 4) if lang == "en" else (4, 0), pady=8)
            self._nav_indicators[route] = ind

            active_ico = get_vector_icon(route, t["accent_primary"], 19)
            inactive_ico = get_vector_icon(route, t["text_secondary"], 19)
            btn = ctk.CTkButton(
                row_wrap,
                text=f"  {label}",
                image=inactive_ico,
                compound=nav_compound,
                height=42,
                corner_radius=4,
                anchor="e" if lang == "ar" else "w",
                font=font_spec(lang, 14, "bold"),
                fg_color="transparent",
                hover_color=t["bg_card_hover"],
                text_color=t["text_secondary"],
                command=lambda r=route: self._navigate(r),
            )
            btn.pack(side=sidebar_side, fill="x", expand=True)
            self._nav_buttons[route] = btn
            self._nav_meta[route] = label
            self._nav_icons[route] = (active_ico, inactive_ico)

        # Clean White Data Workspace (#FFFFFF in light mode, #2B2B2B in dark mode)
        self._content_host = ctk.CTkFrame(body, fg_color=t["bg_surface"], corner_radius=0)
        self._content_host.pack(side=content_side, fill="both", expand=True)

        self._apply_responsive_sidebar()
        self._refresh_status_bar()

    def _refresh_status_bar(self) -> None:
        lang = self._lang
        t = self._theme
        if self._status_bar_state_lbl is not None:
            try:
                if self._status_bar_state_lbl.winfo_exists():
                    connected = self._db.is_connected()
                    self._status_bar_state_lbl.configure(
                        text=tr(lang, "status_bar_state") if connected else tr(lang, "status_bar_disconnected"),
                        text_color=t["accent_success"] if connected else t["accent_danger"],
                    )
            except Exception:
                pass
        if self._status_bar_records_lbl is not None:
            try:
                if self._status_bar_records_lbl.winfo_exists():
                    cnt = len(self._db.list_assets())
                    self._status_bar_records_lbl.configure(text=f"{tr(lang, 'status_bar_records')}: {cnt}")
            except Exception:
                pass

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
            self._sidebar.configure(width=68)
            if self._menu_caption_lbl and self._menu_caption_lbl.winfo_exists():
                self._menu_caption_lbl.pack_forget()
            for _route, btn in self._nav_buttons.items():
                btn.configure(text="", anchor="center")
        else:
            side_w = 210 if mode == "medium" else 236
            self._sidebar.configure(width=side_w)
            if self._menu_caption_lbl and self._menu_caption_lbl.winfo_exists() and not self._menu_caption_lbl.winfo_ismapped():
                self._menu_caption_lbl.pack(fill="x", padx=16, pady=(14, 8))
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
            ind = self._nav_indicators.get(r)
            if r == route:
                btn.configure(
                    fg_color=t.get("bg_row_selected", t["accent_soft"]),
                    hover_color=t.get("bg_row_selected", t["accent_soft"]),
                    text_color=t["accent_primary"],
                    image=act_ico,
                    border_width=0,
                )
                if ind is not None:
                    ind.configure(fg_color=t["accent_primary"])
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
        self._refresh_status_bar()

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
        self._refresh_status_bar()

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
        self._toast.place(relx=0.5, rely=0.94, anchor="s")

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
