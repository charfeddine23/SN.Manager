"""Windows 11 / Office 365 Settings View for Profile, Theme, Accent, Language, Fullscreen & Drive C SQLite."""

from __future__ import annotations

from pathlib import Path
from tkinter import filedialog
from typing import Any, Callable, Dict

import customtkinter as ctk

from ..breathing import BreathingCoordinator
from ..config import (
    APP_NAME,
    APP_SUBTITLE_AR,
    APP_SUBTITLE_EN,
    APP_VERSION,
    MOTION_60FPS,
    MOTION_90FPS,
    MOTION_OFF,
    font_spec,
    tr,
)
from ..database import MAX_ACCOUNTS, DatabaseManager
from .icons import get_vector_icon
from .widgets import (
    AvatarBadge,
    ChangePasswordDialog,
    EditProfileDialog,
    make_hairline_divider,
    make_ribbon_button,
)


class SettingsView(ctk.CTkScrollableFrame):
    """Clean Office 365 / Windows 11 Settings sections for Account, Theme, Language, and SQLite."""

    def __init__(
        self,
        master: Any,
        db: DatabaseManager,
        breathing: BreathingCoordinator,
        theme: Dict[str, str],
        lang: str,
        current_theme_name: str,
        current_preset: str,
        current_motion_mode: str,
        is_fullscreen: bool,
        on_change_theme: Callable[[str], None],
        on_change_preset: Callable[[str], None],
        on_change_lang: Callable[[str], None],
        on_change_motion_mode: Callable[[str], None],
        on_toggle_fullscreen: Callable[[], None],
        on_lock_session: Callable[[], None],
        on_create_account: Callable[[], None],
        on_profile_updated: Callable[[], None],
        on_notify: Callable[[str, str], None],
    ) -> None:
        super().__init__(master, fg_color=theme.get("bg_chrome", theme["bg_root"]), corner_radius=0)
        self._db = db
        self._breathing = breathing
        self._theme = theme
        self._lang = lang
        self._current_theme_name = current_theme_name
        self._current_preset = current_preset
        self._current_motion_mode = current_motion_mode
        self._is_fullscreen = is_fullscreen
        self._on_change_theme = on_change_theme
        self._on_change_preset = on_change_preset
        self._on_change_lang = on_change_lang
        self._on_change_motion_mode = on_change_motion_mode
        self._on_toggle_fullscreen = on_toggle_fullscreen
        self._on_lock_session = on_lock_session
        self._on_create_account = on_create_account
        self._on_profile_updated = on_profile_updated
        self._on_notify = on_notify

        self._build_ui()

    def _build_ui(self) -> None:
        t = self._theme
        lang = self._lang
        brand_side = "right" if lang == "ar" else "left"
        ctrl_side = "left" if lang == "ar" else "right"
        anchor = "e" if lang == "ar" else "w"

        # Header
        hdr = ctk.CTkFrame(self, fg_color="transparent")
        hdr.pack(fill="x", padx=24, pady=(20, 14))
        ctk.CTkLabel(
            hdr,
            text=tr(lang, "nav_settings"),
            font=font_spec(lang, 22, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="x")
        ctk.CTkLabel(
            hdr,
            text=(
                "إدارة الحساب، المظهر، لغة الواجهة، وقاعدة البيانات المحلية"
                if lang == "ar"
                else "Manage account security, Office theme, language, and Drive C database"
            ),
            font=font_spec(lang, 13),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", pady=(2, 0))

        def make_section(title_txt: str) -> ctk.CTkFrame:
            sec = ctk.CTkFrame(
                self,
                fg_color=t["bg_surface"],
                corner_radius=6,
                border_width=1,
                border_color=t["border_subtle"],
            )
            sec.pack(fill="x", padx=24, pady=(0, 14))
            ctk.CTkLabel(
                sec,
                text=title_txt,
                font=font_spec(lang, 14, "bold"),
                text_color=t["accent_primary"],
                anchor=anchor,
            ).pack(fill="x", padx=20, pady=(14, 8))
            make_hairline_divider(sec, t, padx=20, pady=(0, 8))
            return sec

        # 1. User Account & Password Security
        primary_user = self._db.get_primary_user()
        all_accounts = self._db.list_user_accounts()
        if primary_user:
            acct_sec = make_section(f"{tr(lang, 'settings_account')}  ·  {len(all_accounts)} / {MAX_ACCOUNTS}")

            profile_row = ctk.CTkFrame(acct_sec, fg_color="transparent")
            profile_row.pack(fill="x", padx=20, pady=(6, 12))

            AvatarBadge(
                profile_row,
                first_name=str(primary_user["first_name"]),
                last_name=str(primary_user["last_name"]),
                username=str(primary_user["username"]),
                avatar_data=str(primary_user.get("avatar_data", "preset:sapphire")),
                size=64,
                bg_color=t["bg_surface"],
                border_color=t["accent_primary"],
            ).pack(side=brand_side)

            info_col = ctk.CTkFrame(profile_row, fg_color="transparent")
            info_col.pack(side=brand_side, fill="x", expand=True, padx=14)
            full_name = f"{primary_user['first_name']} {primary_user['last_name']}"
            ctk.CTkLabel(
                info_col,
                text=full_name,
                font=font_spec(lang, 16, "bold", text=full_name),
                text_color=t["text_primary"],
                anchor=anchor,
            ).pack(fill="x")
            meta = f"@{primary_user['username']}" + (f" · {primary_user['role']}" if primary_user.get("role") else "")
            ctk.CTkLabel(
                info_col,
                text=meta,
                font=font_spec(lang, 13, text=meta),
                text_color=t["text_secondary"],
                anchor=anchor,
            ).pack(fill="x")

            btn_bar = ctk.CTkFrame(acct_sec, fg_color="transparent")
            btn_bar.pack(fill="x", padx=20, pady=(4, 16))

            make_ribbon_button(
                btn_bar,
                theme=t,
                lang=lang,
                text=tr(lang, "btn_edit_profile"),
                icon_name="edit",
                primary=True,
                height=36,
                icon_size=15,
                font_size=13,
                command=lambda u=primary_user: self._open_edit_profile(u),
            ).pack(side=brand_side, padx=4)

            for btn_key, icon_name, cmd in (
                ("btn_change_password", "lock", lambda u=primary_user: self._open_change_password(u)),
                ("btn_switch_account", "shield", self._on_lock_session),
            ):
                make_ribbon_button(
                    btn_bar,
                    theme=t,
                    lang=lang,
                    text=tr(lang, btn_key),
                    icon_name=icon_name,
                    outlined=True,
                    height=36,
                    icon_size=15,
                    font_size=13,
                    command=cmd,
                ).pack(side=brand_side, padx=4)

            if len(all_accounts) < MAX_ACCOUNTS:
                make_ribbon_button(
                    btn_bar,
                    theme=t,
                    lang=lang,
                    text=f"+ {tr(lang, 'btn_new_account')}",
                    icon_name=None,
                    outlined=True,
                    accent_text=True,
                    height=36,
                    font_size=13,
                    command=self._on_create_account,
                ).pack(side=brand_side, padx=4)

        # 2. Appearance, Accent, Language & Fullscreen
        app_sec = make_section(tr(lang, "settings_appearance"))

        # Theme row
        theme_row = ctk.CTkFrame(app_sec, fg_color="transparent")
        theme_row.pack(fill="x", padx=20, pady=8)
        ctk.CTkLabel(
            theme_row,
            text=tr(lang, "settings_theme"),
            font=font_spec(lang, 13, "bold"),
            text_color=t["text_primary"],
        ).pack(side=brand_side)

        light_lbl = tr(lang, "settings_theme_light")
        dark_lbl = tr(lang, "settings_theme_dark")
        self._theme_map = {light_lbl: "light", dark_lbl: "dark"}
        self._theme_var = ctk.StringVar(value=dark_lbl if self._current_theme_name == "dark" else light_lbl)

        ctk.CTkSegmentedButton(
            theme_row,
            values=[light_lbl, dark_lbl],
            variable=self._theme_var,
            height=34,
            corner_radius=4,
            selected_color=t["accent_primary"],
            selected_hover_color=t["accent_primary_bright"],
            unselected_color=t["bg_toolbar"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12, "bold"),
            command=lambda val: self._on_change_theme(self._theme_map[val]),
        ).pack(side=ctrl_side)

        make_hairline_divider(app_sec, t, padx=20, pady=2)

        # Primary Accent Color row
        preset_row = ctk.CTkFrame(app_sec, fg_color="transparent")
        preset_row.pack(fill="x", padx=20, pady=8)
        ctk.CTkLabel(
            preset_row,
            text=tr(lang, "settings_preset"),
            font=font_spec(lang, 13, "bold"),
            text_color=t["text_primary"],
        ).pack(side=brand_side)

        blue_lbl = tr(lang, "preset_fluent_blue")
        green_lbl = tr(lang, "preset_excel_green")
        grp_lbl = tr(lang, "preset_graphite")
        self._preset_map = {blue_lbl: "fluent_blue", green_lbl: "excel_green", grp_lbl: "graphite"}
        inv_preset = {
            "fluent_blue": blue_lbl,
            "royal": blue_lbl,
            "sapphire": blue_lbl,
            "excel_green": green_lbl,
            "emerald": green_lbl,
            "graphite": grp_lbl,
        }
        self._preset_var = ctk.StringVar(value=inv_preset.get(self._current_preset, blue_lbl))

        ctk.CTkSegmentedButton(
            preset_row,
            values=[blue_lbl, green_lbl, grp_lbl],
            variable=self._preset_var,
            height=34,
            corner_radius=4,
            selected_color=t["accent_primary"],
            selected_hover_color=t["accent_primary_bright"],
            unselected_color=t["bg_toolbar"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12, "bold"),
            command=lambda val: self._on_change_preset(self._preset_map[val]),
        ).pack(side=ctrl_side)

        make_hairline_divider(app_sec, t, padx=20, pady=2)

        # Language row
        lang_row = ctk.CTkFrame(app_sec, fg_color="transparent")
        lang_row.pack(fill="x", padx=20, pady=8)
        ctk.CTkLabel(
            lang_row,
            text=tr(lang, "settings_language"),
            font=font_spec(lang, 13, "bold"),
            text_color=t["text_primary"],
        ).pack(side=brand_side)

        ar_lbl = tr(lang, "settings_lang_ar")
        en_lbl = tr(lang, "settings_lang_en")
        self._lang_map = {ar_lbl: "ar", en_lbl: "en"}
        self._lang_var = ctk.StringVar(value=ar_lbl if lang == "ar" else en_lbl)

        ctk.CTkSegmentedButton(
            lang_row,
            values=[ar_lbl, en_lbl],
            variable=self._lang_var,
            height=34,
            corner_radius=4,
            selected_color=t["accent_primary"],
            selected_hover_color=t["accent_primary_bright"],
            unselected_color=t["bg_toolbar"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12, "bold"),
            command=lambda val: self._on_change_lang(self._lang_map[val]),
        ).pack(side=ctrl_side)

        make_hairline_divider(app_sec, t, padx=20, pady=2)

        # Fullscreen row
        fs_row = ctk.CTkFrame(app_sec, fg_color="transparent")
        fs_row.pack(fill="x", padx=20, pady=8)
        ctk.CTkLabel(
            fs_row,
            text=tr(lang, "settings_fullscreen"),
            font=font_spec(lang, 13, "bold"),
            text_color=t["text_primary"],
        ).pack(side=brand_side)

        ctk.CTkButton(
            fs_row,
            text=tr(lang, "btn_exit_fullscreen") if self._is_fullscreen else tr(lang, "btn_fullscreen"),
            image=get_vector_icon("fullscreen", t["accent_primary"], 15),
            compound=brand_side,
            height=36,
            width=190,
            corner_radius=4,
            fg_color=t["accent_soft"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["accent_primary"],
            text_color=t["accent_primary"],
            font=font_spec(lang, 13, "bold"),
            command=self._on_toggle_fullscreen,
        ).pack(side=ctrl_side)

        make_hairline_divider(app_sec, t, padx=20, pady=2)

        # Fluent Micro-Transitions row
        motion_row = ctk.CTkFrame(app_sec, fg_color="transparent")
        motion_row.pack(fill="x", padx=20, pady=(8, 16))
        ctk.CTkLabel(
            motion_row,
            text=tr(lang, "settings_motion"),
            font=font_spec(lang, 13, "bold"),
            text_color=t["text_primary"],
        ).pack(side=brand_side)

        m90 = tr(lang, "motion_90fps")
        m60 = tr(lang, "motion_60fps")
        moff = tr(lang, "motion_off")
        self._motion_map = {m90: MOTION_90FPS, m60: MOTION_60FPS, moff: MOTION_OFF}
        inv_motion = {MOTION_90FPS: m90, MOTION_60FPS: m60, MOTION_OFF: moff}
        self._motion_var = ctk.StringVar(value=inv_motion.get(self._current_motion_mode, m90))

        ctk.CTkSegmentedButton(
            motion_row,
            values=[m90, m60, moff],
            variable=self._motion_var,
            height=34,
            corner_radius=4,
            selected_color=t["accent_primary"],
            selected_hover_color=t["accent_primary_bright"],
            unselected_color=t["bg_toolbar"],
            text_color=t["text_primary"],
            font=font_spec(lang, 12, "bold"),
            command=lambda val: self._on_change_motion_mode(self._motion_map[val]),
        ).pack(side=ctrl_side)

        # 3. Local SQLite Database (Drive C)
        db_sec = make_section(tr(lang, "settings_database"))

        status_row = ctk.CTkFrame(db_sec, fg_color=t["bg_toolbar"], corner_radius=4, border_width=1, border_color=t["border_subtle"])
        status_row.pack(fill="x", padx=20, pady=(4, 10))

        connected = self._db.is_connected()
        ctk.CTkFrame(
            status_row,
            width=10,
            height=10,
            corner_radius=5,
            fg_color=t["accent_success"] if connected else t["accent_danger"],
        ).pack(side=brand_side, padx=12, pady=12)

        status_text = (
            tr(lang, "db_connected")
            if connected
            else ("غير متصل" if lang == "ar" else "Disconnected")
        )
        ctk.CTkLabel(
            status_row,
            text=f"SQLite3  ·  {status_text}  ({self._db.resolution_note})",
            font=font_spec(lang, 13, "bold"),
            text_color=t["text_primary"],
        ).pack(side=brand_side, pady=8)

        ctk.CTkLabel(
            db_sec,
            text=tr(lang, "db_path_label"),
            font=font_spec(lang, 13, "bold"),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(2, 4))

        path_box = ctk.CTkEntry(
            db_sec,
            height=36,
            corner_radius=4,
            fg_color=t["bg_input"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["accent_primary"],
            font=font_spec("en", 13),
        )
        path_box.insert(0, str(self._db.db_path))
        path_box.configure(state="readonly")
        path_box.pack(fill="x", padx=20, pady=(0, 12))

        make_ribbon_button(
            db_sec,
            theme=t,
            lang=lang,
            text=tr(lang, "btn_backup_db"),
            icon_name="download",
            primary=True,
            height=36,
            icon_size=15,
            font_size=13,
            command=self._backup_db,
        ).pack(anchor=anchor, padx=20, pady=(0, 16))

        # 4. Application Info
        info_sec = make_section(tr(lang, "settings_about"))
        ctk.CTkLabel(
            info_sec,
            text=f"{APP_NAME}  ·  {APP_VERSION}",
            font=font_spec("en", 15, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(4, 4))
        ctk.CTkLabel(
            info_sec,
            text=APP_SUBTITLE_AR if lang == "ar" else APP_SUBTITLE_EN,
            font=font_spec(lang, 13),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(0, 16))

    def _open_edit_profile(self, user: Dict[str, Any]) -> None:
        def on_save(fn: str, ln: str, role: str, avatar_data: str) -> None:
            self._db.update_user_profile(
                account_id=int(user["id"]),
                first_name=fn,
                last_name=ln,
                role=role,
                avatar_data=avatar_data,
            )
            self._on_profile_updated()

        EditProfileDialog(
            self,
            theme=self._theme,
            lang=self._lang,
            account=user,
            on_submit=on_save,
        )

    def _open_change_password(self, user: Dict[str, Any]) -> None:
        def on_save(current_pw: str, new_pw: str) -> None:
            self._db.change_user_password(int(user["id"]), current_pw, new_pw)
            self._on_notify(
                "تم تحديث كلمة السر بنجاح" if self._lang == "ar" else "Password updated successfully",
                "success",
            )

        ChangePasswordDialog(
            self,
            theme=self._theme,
            lang=self._lang,
            account=user,
            on_submit=on_save,
        )

    def _backup_db(self) -> None:
        folder = filedialog.askdirectory(
            title="اختر مجلد حفظ النسخة الاحتياطية" if self._lang == "ar" else "Select Backup Directory"
        )
        if not folder:
            return
        try:
            backup_file = self._db.backup_to_directory(Path(folder))
            self._on_notify(
                f"تم إنشاء النسخة الاحتياطية: {backup_file.name}"
                if self._lang == "ar"
                else f"Database backup saved: {backup_file.name}",
                "success",
            )
        except Exception as exc:
            self._on_notify(f"Backup failed: {exc}", "error")
