"""Settings view for Profile & Password Management (up to 4 accounts), Theme, Fullscreen, 90/60/Off Motion, and Drive C Backup."""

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
from .icons import get_gradient_strip, get_icon_medallion, get_vector_icon
from .widgets import (
    AvatarBadge,
    BreathingCard,
    BreathingStatusDot,
    ChangePasswordDialog,
    EditProfileDialog,
    make_hairline_divider,
)


class SettingsView(ctk.CTkScrollableFrame):
    """Settings, profile/password editor, 90 FPS motion cadence, fullscreen toggle, and Drive C SQLite backup."""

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
        super().__init__(master, fg_color="transparent")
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
        anchor = "e" if lang == "ar" else "w"

        hdr_banner = ctk.CTkFrame(self, fg_color="transparent")
        hdr_banner.pack(fill="x", padx=24, pady=(20, 14))

        sett_med = get_icon_medallion(
            "settings",
            accent=t["accent_primary"],
            bg_surface=t["bg_root"],
            size=40,
            dark_mode=(t["mode"] == "dark"),
        )
        if sett_med is not None:
            ctk.CTkLabel(hdr_banner, text="", image=sett_med, width=40, height=40).pack(
                side="right" if lang == "ar" else "left",
                padx=(0, 12) if lang == "en" else (12, 0),
            )

        title_col = ctk.CTkFrame(hdr_banner, fg_color="transparent")
        title_col.pack(side="right" if lang == "ar" else "left", fill="x", expand=True)
        ctk.CTkLabel(
            title_col,
            text=tr(lang, "nav_settings"),
            font=font_spec(lang, 24, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="x")
        sett_sub = (
            "إدارة الحساب، المظهر، الحركة، والنسخ الاحتياطي لقاعدة البيانات"
            if lang == "ar"
            else "Workspace profile, appearance, motion cadence, and local SQLite backup"
        )
        ctk.CTkLabel(
            title_col,
            text=sett_sub,
            font=font_spec(lang, 12),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", pady=(2, 0))

        primary_user = self._db.get_primary_user()
        all_accounts = self._db.list_user_accounts()
        if primary_user:
            acct_card = BreathingCard(
                self,
                breathing=self._breathing,
                breath_key="settings_profile",
                theme=t,
                glow_color=t["accent_primary"],
                phase_offset=0.0,
            )
            acct_card.pack(fill="x", padx=24, pady=(0, 14))

            acct_strip = get_gradient_strip(900, 3, t["accent_primary"], t["accent_secondary"], radius=2)
            if acct_strip is not None:
                ctk.CTkLabel(acct_card, text="", image=acct_strip, height=3).pack(fill="x", padx=18, pady=(0, 2))

            hdr_row = ctk.CTkFrame(acct_card, fg_color="transparent")
            hdr_row.pack(fill="x", padx=20, pady=(14, 8))
            ctk.CTkLabel(
                hdr_row,
                text=f"{tr(lang, 'settings_account')}  ·  {len(all_accounts)} / {MAX_ACCOUNTS}",
                font=font_spec(lang, 16, "bold"),
                text_color=t["accent_primary"],
            ).pack(side="right" if lang == "ar" else "left")

            profile_row = ctk.CTkFrame(acct_card, fg_color="transparent")
            profile_row.pack(fill="x", padx=20, pady=(4, 12))

            AvatarBadge(
                profile_row,
                first_name=str(primary_user["first_name"]),
                last_name=str(primary_user["last_name"]),
                username=str(primary_user["username"]),
                avatar_data=str(primary_user.get("avatar_data", "preset:sapphire")),
                size=72,
                bg_color=t["bg_card"],
                border_color=t["accent_primary"],
            ).pack(side="right" if lang == "ar" else "left")

            info_col = ctk.CTkFrame(profile_row, fg_color="transparent")
            info_col.pack(side="right" if lang == "ar" else "left", fill="x", expand=True, padx=16)
            full_name = f"{primary_user['first_name']} {primary_user['last_name']}"
            ctk.CTkLabel(
                info_col,
                text=full_name,
                font=font_spec(lang, 18, "bold", text=full_name),
                text_color=t["text_primary"],
                anchor=anchor,
            ).pack(fill="x")
            meta = f"@{primary_user['username']}"
            if primary_user.get("role"):
                meta += f"  ·  {primary_user['role']}"
            ctk.CTkLabel(
                info_col,
                text=meta,
                font=font_spec(lang, 13, text=meta),
                text_color=t["text_secondary"],
                anchor=anchor,
            ).pack(fill="x")

            make_hairline_divider(acct_card, t, padx=20, pady=(2, 10))

            btn_bar = ctk.CTkFrame(acct_card, fg_color="transparent")
            btn_bar.pack(fill="x", padx=20, pady=(2, 18))

            ctk.CTkButton(
                btn_bar,
                text=tr(lang, "btn_edit_profile"),
                image=get_vector_icon("edit", t["text_on_accent"], 16),
                compound="right" if lang == "ar" else "left",
                height=40,
                corner_radius=10,
                fg_color=t["accent_primary"],
                hover_color=t["accent_primary_bright"],
                text_color=t["text_on_accent"],
                cursor="hand2",
                font=font_spec(lang, 13, "bold"),
                command=lambda u=primary_user: self._open_edit_profile(u),
            ).pack(side="right" if lang == "ar" else "left", padx=4)

            ctk.CTkButton(
                btn_bar,
                text=tr(lang, "btn_change_password"),
                image=get_vector_icon("lock", t["text_primary"], 16),
                compound="right" if lang == "ar" else "left",
                height=40,
                corner_radius=10,
                fg_color=t["bg_input"],
                hover_color=t["bg_card_hover"],
                border_width=1,
                border_color=t["border_subtle"],
                text_color=t["text_primary"],
                cursor="hand2",
                font=font_spec(lang, 13, "bold"),
                command=lambda u=primary_user: self._open_change_password(u),
            ).pack(side="right" if lang == "ar" else "left", padx=4)

            ctk.CTkButton(
                btn_bar,
                text=tr(lang, "btn_switch_account"),
                image=get_vector_icon("shield", t["text_primary"], 16),
                compound="right" if lang == "ar" else "left",
                height=40,
                corner_radius=10,
                fg_color=t["bg_input"],
                hover_color=t["bg_card_hover"],
                border_width=1,
                border_color=t["border_subtle"],
                text_color=t["text_primary"],
                cursor="hand2",
                font=font_spec(lang, 13, "bold"),
                command=self._on_lock_session,
            ).pack(side="right" if lang == "ar" else "left", padx=4)

            if len(all_accounts) < MAX_ACCOUNTS:
                ctk.CTkButton(
                    btn_bar,
                    text=tr(lang, "btn_new_account"),
                    image=get_vector_icon("plus", "#FFFFFF", 16),
                    compound="right" if lang == "ar" else "left",
                    height=40,
                    corner_radius=10,
                    fg_color=t["accent_secondary"],
                    text_color="#FFFFFF",
                    cursor="hand2",
                    font=font_spec(lang, 13, "bold"),
                    command=self._on_create_account,
                ).pack(side="right" if lang == "ar" else "left", padx=4)

        # 1. Appearance, Language & Fullscreen Card
        app_card = BreathingCard(
            self,
            breathing=self._breathing,
            breath_key="settings_appearance",
            theme=t,
            glow_color=t["accent_primary"],
            phase_offset=0.2,
        )
        app_card.pack(fill="x", padx=24, pady=(0, 14))

        app_strip = get_gradient_strip(900, 3, t["accent_primary"], t["accent_secondary"], radius=2)
        if app_strip is not None:
            ctk.CTkLabel(app_card, text="", image=app_strip, height=3).pack(fill="x", padx=18, pady=(0, 2))

        ctk.CTkLabel(
            app_card,
            text=tr(lang, "settings_appearance"),
            font=font_spec(lang, 16, "bold"),
            text_color=t["accent_primary"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(14, 8))

        make_hairline_divider(app_card, t, padx=20, pady=(0, 6))

        theme_row = ctk.CTkFrame(app_card, fg_color="transparent")
        theme_row.pack(fill="x", padx=20, pady=8)
        ctk.CTkLabel(
            theme_row,
            text=tr(lang, "settings_theme"),
            font=font_spec(lang, 14),
            text_color=t["text_primary"],
        ).pack(side="right" if lang == "ar" else "left")

        light_lbl = tr(lang, "settings_theme_light")
        dark_lbl = tr(lang, "settings_theme_dark")
        self._theme_map = {light_lbl: "light", dark_lbl: "dark"}
        self._theme_var = ctk.StringVar(value=dark_lbl if self._current_theme_name == "dark" else light_lbl)

        ctk.CTkSegmentedButton(
            theme_row,
            values=[light_lbl, dark_lbl],
            variable=self._theme_var,
            height=36,
            selected_color=t["accent_primary"],
            selected_hover_color=t["accent_primary_bright"],
            unselected_color=t["bg_input"],
            text_color=t["text_primary"],
            font=font_spec(lang, 13, "bold"),
            command=lambda val: self._on_change_theme(self._theme_map[val]),
        ).pack(side="left" if lang == "ar" else "right")

        make_hairline_divider(app_card, t, padx=20, pady=2)

        preset_row = ctk.CTkFrame(app_card, fg_color="transparent")
        preset_row.pack(fill="x", padx=20, pady=8)
        ctk.CTkLabel(
            preset_row,
            text=tr(lang, "settings_preset"),
            font=font_spec(lang, 14),
            text_color=t["text_primary"],
        ).pack(side="right" if lang == "ar" else "left")

        roy_lbl = tr(lang, "preset_royal")
        em_lbl = tr(lang, "preset_emerald")
        grp_lbl = tr(lang, "preset_graphite")
        self._preset_map = {roy_lbl: "royal", em_lbl: "emerald", grp_lbl: "graphite"}
        inv_preset = {"royal": roy_lbl, "sapphire": roy_lbl, "emerald": em_lbl, "graphite": grp_lbl}
        self._preset_var = ctk.StringVar(value=inv_preset.get(self._current_preset, roy_lbl))

        ctk.CTkSegmentedButton(
            preset_row,
            values=[roy_lbl, em_lbl, grp_lbl],
            variable=self._preset_var,
            height=36,
            selected_color=t["accent_primary"],
            selected_hover_color=t["accent_primary_bright"],
            unselected_color=t["bg_input"],
            text_color=t["text_primary"],
            font=font_spec(lang, 13, "bold"),
            command=lambda val: self._on_change_preset(self._preset_map[val]),
        ).pack(side="left" if lang == "ar" else "right")

        make_hairline_divider(app_card, t, padx=20, pady=2)

        lang_row = ctk.CTkFrame(app_card, fg_color="transparent")
        lang_row.pack(fill="x", padx=20, pady=8)
        ctk.CTkLabel(
            lang_row,
            text=tr(lang, "settings_language"),
            font=font_spec(lang, 14),
            text_color=t["text_primary"],
        ).pack(side="right" if lang == "ar" else "left")

        ar_lbl = tr(lang, "settings_lang_ar")
        en_lbl = tr(lang, "settings_lang_en")
        self._lang_map = {ar_lbl: "ar", en_lbl: "en"}
        self._lang_var = ctk.StringVar(value=ar_lbl if lang == "ar" else en_lbl)

        ctk.CTkSegmentedButton(
            lang_row,
            values=[ar_lbl, en_lbl],
            variable=self._lang_var,
            height=36,
            selected_color=t["accent_primary"],
            selected_hover_color=t["accent_primary_bright"],
            unselected_color=t["bg_input"],
            text_color=t["text_primary"],
            font=font_spec(lang, 13, "bold"),
            command=lambda val: self._on_change_lang(self._lang_map[val]),
        ).pack(side="left" if lang == "ar" else "right")

        make_hairline_divider(app_card, t, padx=20, pady=2)

        fs_row = ctk.CTkFrame(app_card, fg_color="transparent")
        fs_row.pack(fill="x", padx=20, pady=(8, 18))
        ctk.CTkLabel(
            fs_row,
            text=tr(lang, "settings_fullscreen"),
            font=font_spec(lang, 14),
            text_color=t["text_primary"],
        ).pack(side="right" if lang == "ar" else "left")

        ctk.CTkButton(
            fs_row,
            text=tr(lang, "btn_exit_fullscreen") if self._is_fullscreen else tr(lang, "btn_fullscreen"),
            image=get_vector_icon("fullscreen", t["accent_primary"], 16),
            compound="right" if lang == "ar" else "left",
            height=40,
            width=200,
            corner_radius=10,
            fg_color=t["accent_soft"],
            hover_color=t["bg_card_hover"],
            border_width=1,
            border_color=t["accent_primary"],
            text_color=t["accent_primary"],
            cursor="hand2",
            font=font_spec(lang, 13, "bold"),
            command=self._on_toggle_fullscreen,
        ).pack(side="left" if lang == "ar" else "right")

        # 2. 90 FPS Luxury Motion & Backdrop Selector Card
        motion_card = BreathingCard(
            self,
            breathing=self._breathing,
            breath_key="settings_motion",
            theme=t,
            glow_color=t["accent_secondary"],
            phase_offset=1.4,
        )
        motion_card.pack(fill="x", padx=24, pady=(0, 14))

        mot_strip = get_gradient_strip(900, 3, t["accent_secondary"], t["accent_primary"], radius=2)
        if mot_strip is not None:
            ctk.CTkLabel(motion_card, text="", image=mot_strip, height=3).pack(fill="x", padx=18, pady=(0, 2))

        ctk.CTkLabel(
            motion_card,
            text=tr(lang, "settings_motion"),
            font=font_spec(lang, 16, "bold"),
            text_color=t["accent_primary"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(14, 8))

        make_hairline_divider(motion_card, t, padx=20, pady=(0, 8))

        motion_row = ctk.CTkFrame(motion_card, fg_color="transparent")
        motion_row.pack(fill="x", padx=20, pady=(4, 18))

        ctk.CTkLabel(
            motion_row,
            text=tr(lang, "settings_breathing_toggle"),
            font=font_spec(lang, 14),
            text_color=t["text_primary"],
        ).pack(side="right" if lang == "ar" else "left")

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
            height=36,
            selected_color=t["accent_primary"],
            selected_hover_color=t["accent_primary_bright"],
            unselected_color=t["bg_input"],
            text_color=t["text_primary"],
            font=font_spec(lang, 13, "bold"),
            command=lambda val: self._on_change_motion_mode(self._motion_map[val]),
        ).pack(side="left" if lang == "ar" else "right")

        # 3. Database & One-Click Backup Card
        db_card = BreathingCard(
            self,
            breathing=self._breathing,
            breath_key="settings_db",
            theme=t,
            glow_color=t["accent_success"],
            phase_offset=2.6,
        )
        db_card.pack(fill="x", padx=24, pady=(0, 14))

        db_strip = get_gradient_strip(900, 3, t["accent_success"], t["accent_primary"], radius=2)
        if db_strip is not None:
            ctk.CTkLabel(db_card, text="", image=db_strip, height=3).pack(fill="x", padx=18, pady=(0, 2))

        ctk.CTkLabel(
            db_card,
            text=tr(lang, "settings_database"),
            font=font_spec(lang, 16, "bold"),
            text_color=t["accent_success"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(14, 8))

        make_hairline_divider(db_card, t, padx=20, pady=(0, 10))

        status_row = ctk.CTkFrame(db_card, fg_color=t["bg_input"], corner_radius=10)
        status_row.pack(fill="x", padx=20, pady=(0, 10))

        connected = self._db.is_connected()
        dot = BreathingStatusDot(
            status_row,
            breathing=self._breathing,
            breath_key="settings_db_dot",
            color_dim=t["border_subtle"],
            color_bright=t["accent_success"] if connected else t["accent_danger"],
            size=10,
        )
        dot.pack(side="right" if lang == "ar" else "left", padx=14, pady=12)

        status_text = tr(lang, "db_connected") if connected else "Disconnected"
        ctk.CTkLabel(
            status_row,
            text=f"SQLite3  ·  {status_text}  ({self._db.resolution_note})",
            font=font_spec(lang, 13, "bold"),
            text_color=t["text_primary"],
        ).pack(side="right" if lang == "ar" else "left", pady=10)

        ctk.CTkLabel(
            db_card,
            text=tr(lang, "db_path_label"),
            font=font_spec(lang, 13, "bold"),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(4, 2))

        path_box = ctk.CTkEntry(
            db_card,
            height=40,
            fg_color=t["bg_input"],
            border_color=t["border_subtle"],
            text_color=t["accent_primary"],
            font=font_spec("en", 12),
        )
        path_box.insert(0, str(self._db.db_path))
        path_box.configure(state="readonly")
        path_box.pack(fill="x", padx=20, pady=(0, 14))

        ctk.CTkButton(
            db_card,
            text=tr(lang, "btn_backup_db"),
            image=get_vector_icon("download", t["text_on_accent"], 16),
            compound="right" if lang == "ar" else "left",
            height=42,
            corner_radius=10,
            fg_color=t["accent_primary"],
            hover_color=t["accent_primary_bright"],
            text_color=t["text_on_accent"],
            cursor="hand2",
            font=font_spec(lang, 13, "bold"),
            command=self._backup_db,
        ).pack(anchor="e" if lang == "ar" else "w", padx=20, pady=(0, 18))

        # 4. App Info Card
        info_card = ctk.CTkFrame(
            self,
            fg_color=t["bg_card"],
            corner_radius=12,
            border_width=1,
            border_color=t["border_subtle"],
        )
        info_card.pack(fill="x", padx=24, pady=(0, 24))

        info_strip = get_gradient_strip(900, 3, t["accent_primary"], t["accent_secondary"], radius=2)
        if info_strip is not None:
            ctk.CTkLabel(info_card, text="", image=info_strip, height=3).pack(fill="x", padx=18, pady=(0, 2))

        ctk.CTkLabel(
            info_card,
            text=f"{APP_NAME}  ·  {APP_VERSION}",
            font=font_spec("en", 17, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="x", padx=20, pady=(14, 4))

        ctk.CTkLabel(
            info_card,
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
