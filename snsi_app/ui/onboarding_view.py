"""4-step Onboarding Wizard for SNSI Manager desktop app with 90 FPS backdrop, script-aware typography, and profile photo."""

from __future__ import annotations

from tkinter import filedialog
from typing import Any, Callable, Dict, Iterable, Optional

import customtkinter as ctk

from ..breathing import BreathingCoordinator
from ..config import APP_NAME, APP_SUBTITLE_AR, APP_SUBTITLE_EN, APP_VERSION, font_spec, get_theme_palette, tr
from .icons import get_brand_crest, get_gradient_strip
from .widgets import (
    AVATAR_PRESETS,
    AvatarBadge,
    LuxuryAnimatedBackdrop,
    attach_focus_glow,
    encode_avatar_file_to_data_url,
    make_hairline_divider,
)


class OnboardingWizardView(ctk.CTkFrame):
    """Sequential 4-step setup: Account (+Photo & Role) -> Language -> Theme (Light/Dark) -> Loading & Enter."""

    def __init__(
        self,
        master: Any,
        breathing: BreathingCoordinator,
        initial_lang: str,
        initial_theme_name: str,
        preset_name: str,
        on_preview_theme: Callable[[str], None],
        on_complete: Callable[[str, str, str, str, str, str, str, str], None],
        existing_usernames: Optional[Iterable[str]] = None,
        can_cancel: bool = False,
        on_cancel: Optional[Callable[[], None]] = None,
    ) -> None:
        self._lang = initial_lang if initial_lang in ("ar", "en") else "ar"
        self._theme_name = initial_theme_name if initial_theme_name in ("light", "dark") else "light"
        self._preset_name = preset_name
        self._theme: Dict[str, str] = get_theme_palette(self._theme_name, self._preset_name)
        super().__init__(master, fg_color=self._theme["bg_root"])

        self._breathing = breathing
        self._on_preview_theme = on_preview_theme
        self._on_complete = on_complete
        self._existing_usernames = {u.strip().lower() for u in (existing_usernames or []) if u.strip()}
        self._can_cancel = can_cancel
        self._on_cancel = on_cancel

        self._step = 1
        self._first_name = ""
        self._last_name = ""
        self._username = ""
        self._role = ""
        self._avatar_data = "preset:sapphire"
        self._password = ""
        self._show_pw = False

        self._backdrop = LuxuryAnimatedBackdrop(
            self,
            breathing=self._breathing,
            breath_key="onboarding_backdrop",
            theme=self._theme,
            intensity=0.95,
        )
        self._backdrop.place(x=0, y=0, relwidth=1.0, relheight=1.0)

        self._build_ui()

    def _refresh_palette(self) -> None:
        self._theme = get_theme_palette(self._theme_name, self._preset_name)
        self.configure(fg_color=self._theme["bg_root"])
        self._backdrop.update_theme(self._theme)

    def _build_ui(self) -> None:
        for child in list(self.winfo_children()):
            if child is not self._backdrop:
                child.destroy()

        self._refresh_palette()
        t = self._theme
        lang = self._lang
        anchor = "e" if lang == "ar" else "w"
        justify = "right" if lang == "ar" else "left"

        scroll = ctk.CTkScrollableFrame(self, fg_color="transparent")
        scroll.pack(fill="both", expand=True, padx=24, pady=20)

        center = ctk.CTkFrame(scroll, fg_color="transparent")
        center.pack(expand=True, fill="x", pady=(10, 14))

        crest = get_brand_crest(52, t["accent_primary"], t["accent_secondary"])
        if crest is not None:
            ctk.CTkLabel(center, text="", image=crest, width=52, height=52).pack(pady=(0, 8))

        ctk.CTkLabel(
            center,
            text=f"{APP_NAME}  ·  {APP_VERSION}",
            font=font_spec("en", 26, "bold"),
            text_color=t["text_primary"],
        ).pack(pady=(0, 3))
        ctk.CTkLabel(
            center,
            text=APP_SUBTITLE_AR if lang == "ar" else APP_SUBTITLE_EN,
            font=font_spec(lang, 13),
            text_color=t["text_secondary"],
        ).pack(pady=(0, 16))

        card = ctk.CTkFrame(
            center,
            width=640,
            corner_radius=18,
            fg_color=t["bg_card"],
            border_width=1,
            border_color=t["border_subtle"],
        )
        card.pack(padx=16, pady=4)

        top_strip = get_gradient_strip(600, 4, t["accent_primary"], t["accent_secondary"], radius=2)
        if top_strip is not None:
            ctk.CTkLabel(card, text="", image=top_strip, height=4).pack(fill="x", padx=22, pady=(0, 2))

        prog_row = ctk.CTkFrame(card, fg_color="transparent")
        prog_row.pack(fill="x", padx=28, pady=(16, 6))
        step_txt = f"الخطوة {self._step} من 4" if lang == "ar" else f"Step {self._step} of 4"
        ctk.CTkLabel(
            prog_row,
            text=step_txt,
            font=font_spec(lang, 13, "bold"),
            text_color=t["text_secondary"],
        ).pack(side="right" if lang == "ar" else "left")
        ctk.CTkLabel(
            prog_row,
            text=f"{self._step * 25}%",
            font=font_spec("en", 13, "bold"),
            text_color=t["accent_primary"],
        ).pack(side="left" if lang == "ar" else "right")

        step_bar = ctk.CTkProgressBar(
            card,
            height=8,
            corner_radius=4,
            fg_color=t["bg_input"],
            progress_color=t["accent_primary"],
        )
        step_bar.set(self._step / 4.0)
        step_bar.pack(fill="x", padx=28, pady=(0, 12))

        make_hairline_divider(card, t, padx=28, pady=(0, 12))

        if self._step == 1:
            self._build_step1_account(card, t, lang, anchor, justify)
        elif self._step == 2:
            self._build_step2_language(card, t, lang, anchor)
        elif self._step == 3:
            self._build_step3_theme(card, t, lang, anchor)
        else:
            self._build_step4_creating(card, t, lang)

    def _build_step1_account(
        self,
        card: ctk.CTkFrame,
        t: Dict[str, str],
        lang: str,
        anchor: str,
        justify: str,
    ) -> None:
        ctk.CTkLabel(
            card,
            text=tr(lang, "onb_step1_title"),
            font=font_spec(lang, 20, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="x", padx=28)
        ctk.CTkLabel(
            card,
            text=tr(lang, "onb_step1_sub"),
            font=font_spec(lang, 13),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=28, pady=(3, 12))

        av_box = ctk.CTkFrame(
            card,
            fg_color=t["bg_input"],
            corner_radius=12,
            border_width=1,
            border_color=t["border_subtle"],
        )
        av_box.pack(fill="x", padx=26, pady=(0, 8))

        self._avatar_preview = AvatarBadge(
            av_box,
            first_name=self._first_name or "S",
            last_name=self._last_name or "N",
            username=self._username,
            avatar_data=self._avatar_data,
            size=64,
            bg_color=t["bg_input"],
            border_color=t["accent_primary"],
        )
        self._avatar_preview.pack(side="right" if lang == "ar" else "left", padx=14, pady=12)

        av_ctrl = ctk.CTkFrame(av_box, fg_color="transparent")
        av_ctrl.pack(side="left" if lang == "ar" else "right", fill="both", expand=True, padx=10, pady=10)

        btn_row = ctk.CTkFrame(av_ctrl, fg_color="transparent")
        btn_row.pack(fill="x", pady=(0, 8))
        ctk.CTkButton(
            btn_row,
            text=tr(lang, "btn_upload_photo"),
            height=34,
            fg_color=t["accent_primary"],
            hover_color=t["accent_primary_bright"],
            text_color=t["text_on_accent"],
            font=font_spec(lang, 12, "bold"),
            command=self._pick_photo,
        ).pack(side="right" if lang == "ar" else "left", padx=4)

        ctk.CTkButton(
            btn_row,
            text=tr(lang, "btn_clear_photo"),
            height=34,
            fg_color=t["bg_card"],
            text_color=t["text_secondary"],
            font=font_spec(lang, 12),
            command=lambda: self._select_avatar("preset:sapphire"),
        ).pack(side="right" if lang == "ar" else "left", padx=4)

        swatches = ctk.CTkFrame(av_ctrl, fg_color="transparent")
        swatches.pack(fill="x")
        for key, (top_hex, _bot) in AVATAR_PRESETS.items():
            ctk.CTkButton(
                swatches,
                text="",
                width=26,
                height=26,
                corner_radius=13,
                fg_color=top_hex,
                hover_color=top_hex,
                cursor="hand2",
                command=lambda k=key: self._select_avatar(k),
            ).pack(side="right" if lang == "ar" else "left", padx=4)

        names_row = ctk.CTkFrame(card, fg_color="transparent")
        names_row.pack(fill="x", padx=28, pady=(4, 4))
        names_row.grid_columnconfigure(0, weight=1)
        names_row.grid_columnconfigure(1, weight=1)

        fn_col = 1 if lang == "ar" else 0
        ln_col = 0 if lang == "ar" else 1

        fn_wrap = ctk.CTkFrame(names_row, fg_color="transparent")
        fn_wrap.grid(row=0, column=fn_col, sticky="ew", padx=(6 if fn_col == 1 else 0, 6 if fn_col == 0 else 0))
        ctk.CTkLabel(
            fn_wrap,
            text=f"{tr(lang, 'onb_first_name')} *",
            font=font_spec(lang, 12, "bold"),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", pady=(2, 3))
        self._fn_entry = ctk.CTkEntry(
            fn_wrap,
            height=40,
            corner_radius=10,
            fg_color=t["bg_input"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            justify=justify,
            font=font_spec(lang, 13),
        )
        if self._first_name:
            self._fn_entry.insert(0, self._first_name)
        self._fn_entry.pack(fill="x")
        attach_focus_glow(self._fn_entry, t)

        ln_wrap = ctk.CTkFrame(names_row, fg_color="transparent")
        ln_wrap.grid(row=0, column=ln_col, sticky="ew", padx=(6 if ln_col == 1 else 0, 6 if ln_col == 0 else 0))
        ctk.CTkLabel(
            ln_wrap,
            text=f"{tr(lang, 'onb_last_name')} *",
            font=font_spec(lang, 12, "bold"),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", pady=(2, 3))
        self._ln_entry = ctk.CTkEntry(
            ln_wrap,
            height=40,
            corner_radius=10,
            fg_color=t["bg_input"],
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_primary"],
            justify=justify,
            font=font_spec(lang, 13),
        )
        if self._last_name:
            self._ln_entry.insert(0, self._last_name)
        self._ln_entry.pack(fill="x")
        attach_focus_glow(self._ln_entry, t)

        def add_field(label_text: str, initial: str, is_pw: bool = False, script: Optional[str] = None) -> ctk.CTkEntry:
            ctk.CTkLabel(
                card,
                text=label_text,
                font=font_spec(lang, 12, "bold"),
                text_color=t["text_secondary"],
                anchor=anchor,
            ).pack(fill="x", padx=28, pady=(8, 3))
            entry = ctk.CTkEntry(
                card,
                height=40,
                corner_radius=10,
                fg_color=t["bg_input"],
                border_width=1,
                border_color=t["border_subtle"],
                text_color=t["text_primary"],
                justify=justify if not is_pw else "left",
                show="*" if (is_pw and not self._show_pw) else "",
                font=font_spec(lang, 13, force_script=script),
            )
            if initial:
                entry.insert(0, initial)
            entry.pack(fill="x", padx=28, pady=(0, 3))
            attach_focus_glow(entry, t)
            return entry

        self._un_entry = add_field(f"{tr(lang, 'onb_username')} *", self._username, script="en")
        self._role_entry = add_field(tr(lang, "onb_role"), self._role)
        self._pw_entry = add_field(f"{tr(lang, 'onb_password')} *", self._password, is_pw=True, script="en")

        self._show_pw_var = ctk.BooleanVar(value=self._show_pw)
        ctk.CTkCheckBox(
            card,
            text="إظهار كلمة السر" if lang == "ar" else "Show password",
            variable=self._show_pw_var,
            font=font_spec(lang, 12),
            text_color=t["text_secondary"],
            fg_color=t["accent_primary"],
            command=self._toggle_pw_visibility,
        ).pack(anchor=anchor, padx=28, pady=(6, 3))

        self._err_label = ctk.CTkLabel(
            card,
            text="",
            font=font_spec(lang, 12, "bold"),
            text_color=t["accent_danger"],
            anchor=anchor,
        )
        self._err_label.pack(fill="x", padx=28, pady=(3, 5))

        actions = ctk.CTkFrame(card, fg_color="transparent")
        actions.pack(fill="x", padx=28, pady=(6, 22))
        if self._can_cancel and self._on_cancel:
            ctk.CTkButton(
                actions,
                text=tr(lang, "btn_cancel"),
                width=130,
                height=44,
                corner_radius=10,
                fg_color="transparent",
                border_width=1,
                border_color=t["border_subtle"],
                text_color=t["text_secondary"],
                font=font_spec(lang, 13),
                command=self._on_cancel,
            ).pack(side="right" if lang == "ar" else "left", padx=(6 if lang == "en" else 0, 6 if lang == "ar" else 0))

        ctk.CTkButton(
            actions,
            text=tr(lang, "onb_next"),
            height=44,
            corner_radius=10,
            fg_color=t["accent_primary"],
            hover_color=t["accent_primary_bright"],
            text_color=t["text_on_accent"],
            font=font_spec(lang, 14, "bold"),
            command=self._submit_step1,
        ).pack(side="left" if lang == "ar" else "right", fill="x", expand=True)

    def _select_avatar(self, avatar_data: str) -> None:
        self._avatar_data = avatar_data
        fn = self._fn_entry.get().strip() if hasattr(self, "_fn_entry") else self._first_name
        ln = self._ln_entry.get().strip() if hasattr(self, "_ln_entry") else self._last_name
        self._avatar_preview.update_avatar(
            first_name=fn or "S",
            last_name=ln or "N",
            username=self._username,
            avatar_data=self._avatar_data,
        )

    def _pick_photo(self) -> None:
        path = filedialog.askopenfilename(
            title=tr(self._lang, "onb_photo"),
            filetypes=[("Image Files", "*.png *.jpg *.jpeg *.webp *.bmp"), ("All Files", "*.*")],
        )
        if not path:
            return
        try:
            data_url = encode_avatar_file_to_data_url(path)
            self._select_avatar(data_url)
        except Exception as exc:
            self._err_label.configure(text=str(exc))

    def _toggle_pw_visibility(self) -> None:
        self._show_pw = bool(self._show_pw_var.get())
        self._pw_entry.configure(show="" if self._show_pw else "*")

    def _submit_step1(self) -> None:
        fn = self._fn_entry.get().strip()
        ln = self._ln_entry.get().strip()
        un = self._un_entry.get().strip()
        role = self._role_entry.get().strip()
        pw = self._pw_entry.get()
        if not fn or not ln or not un:
            self._err_label.configure(
                text="يرجى إدخال الاسم واللقب واسم المستخدم."
                if self._lang == "ar"
                else "Please enter first name, last name, and username."
            )
            return
        if len(un) < 3 or " " in un:
            self._err_label.configure(
                text="اسم المستخدم يجب أن يكون 3 أحرف على الأقل بدون مسافات."
                if self._lang == "ar"
                else "Username must be at least 3 chars without spaces."
            )
            return
        if un.lower() in self._existing_usernames:
            self._err_label.configure(
                text="اسم المستخدم هذا مستخدم مسبقاً في حساب آخر."
                if self._lang == "ar"
                else "This username already exists in another profile."
            )
            return
        if len(pw) < 4:
            self._err_label.configure(
                text="كلمة السر يجب أن تكون 4 أحرف على الأقل."
                if self._lang == "ar"
                else "Password must be at least 4 characters."
            )
            return

        self._first_name = fn
        self._last_name = ln
        self._username = un
        self._role = role
        self._password = pw
        self._step = 2
        self._build_ui()

    def _build_step2_language(self, card: ctk.CTkFrame, t: Dict[str, str], lang: str, anchor: str) -> None:
        ctk.CTkLabel(
            card,
            text=tr(lang, "onb_step2_title"),
            font=font_spec(lang, 20, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="x", padx=28)
        ctk.CTkLabel(
            card,
            text=tr(lang, "onb_step2_sub"),
            font=font_spec(lang, 13),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=28, pady=(3, 18))

        def pick_lang(code: str) -> None:
            self._lang = code
            self._build_ui()

        for code, title_txt, sub_txt in (
            ("ar", "العربية (RTL)", "واجهة عربية كاملة من اليمين إلى اليسار بخط Calibri"),
            ("en", "English (LTR)", "Full English workspace from left to right in Times New Roman"),
        ):
            selected = self._lang == code
            btn = ctk.CTkButton(
                card,
                text=f"{title_txt}\n{sub_txt}",
                width=500,
                height=80,
                corner_radius=12,
                anchor=anchor,
                fg_color=t["accent_soft"] if selected else t["bg_input"],
                hover_color=t["bg_card_hover"],
                border_width=2 if selected else 1,
                border_color=t["accent_primary"] if selected else t["border_subtle"],
                text_color=t["text_primary"],
                cursor="hand2",
                font=font_spec(code, 14, "bold" if selected else "normal"),
                command=lambda c=code: pick_lang(c),
            )
            btn.pack(fill="x", padx=28, pady=7)
            if not selected:
                btn.bind("<Enter>", lambda _e, b=btn: b.configure(border_color=t["accent_primary"]), add="+")
                btn.bind("<Leave>", lambda _e, b=btn: b.configure(border_color=t["border_subtle"]), add="+")

        nav_row = ctk.CTkFrame(card, fg_color="transparent")
        nav_row.pack(fill="x", padx=28, pady=(18, 24))
        ctk.CTkButton(
            nav_row,
            text=tr(lang, "onb_back"),
            width=130,
            height=44,
            corner_radius=10,
            fg_color="transparent",
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_secondary"],
            font=font_spec(lang, 13),
            command=lambda: self._go_step(1),
        ).pack(side="left" if lang == "en" else "right")
        ctk.CTkButton(
            nav_row,
            text=tr(lang, "onb_next"),
            width=240,
            height=44,
            corner_radius=10,
            fg_color=t["accent_primary"],
            hover_color=t["accent_primary_bright"],
            text_color=t["text_on_accent"],
            font=font_spec(lang, 14, "bold"),
            command=lambda: self._go_step(3),
        ).pack(side="right" if lang == "en" else "left")

    def _build_step3_theme(self, card: ctk.CTkFrame, t: Dict[str, str], lang: str, anchor: str) -> None:
        ctk.CTkLabel(
            card,
            text=tr(lang, "onb_step3_title"),
            font=font_spec(lang, 20, "bold"),
            text_color=t["text_primary"],
            anchor=anchor,
        ).pack(fill="x", padx=28)
        ctk.CTkLabel(
            card,
            text=tr(lang, "onb_step3_sub"),
            font=font_spec(lang, 13),
            text_color=t["text_secondary"],
            anchor=anchor,
        ).pack(fill="x", padx=28, pady=(3, 18))

        def pick_theme(mode: str) -> None:
            self._theme_name = mode
            self._on_preview_theme(mode)
            self._build_ui()

        options = (
            ("light", tr(lang, "settings_theme_light"), "مظهر نهاري ناعم باللون الأزرق الملكي (#F4F6F9)" if lang == "ar" else "Crisp cool-grey reference layout (#F4F6F9)"),
            ("dark", tr(lang, "settings_theme_dark"), "مظهر داكن مريح للعمل الطويل" if lang == "ar" else "Deep low-glare dark canvas"),
        )
        for mode, title_txt, sub_txt in options:
            selected = self._theme_name == mode
            btn = ctk.CTkButton(
                card,
                text=f"{title_txt}\n{sub_txt}",
                width=500,
                height=80,
                corner_radius=12,
                anchor=anchor,
                fg_color=t["accent_soft"] if selected else t["bg_input"],
                hover_color=t["bg_card_hover"],
                border_width=2 if selected else 1,
                border_color=t["accent_primary"] if selected else t["border_subtle"],
                text_color=t["text_primary"],
                cursor="hand2",
                font=font_spec(lang, 14, "bold" if selected else "normal"),
                command=lambda m=mode: pick_theme(m),
            )
            btn.pack(fill="x", padx=28, pady=7)
            if not selected:
                btn.bind("<Enter>", lambda _e, b=btn: b.configure(border_color=t["accent_primary"]), add="+")
                btn.bind("<Leave>", lambda _e, b=btn: b.configure(border_color=t["border_subtle"]), add="+")

        nav_row = ctk.CTkFrame(card, fg_color="transparent")
        nav_row.pack(fill="x", padx=28, pady=(18, 24))
        ctk.CTkButton(
            nav_row,
            text=tr(lang, "onb_back"),
            width=130,
            height=44,
            corner_radius=10,
            fg_color="transparent",
            border_width=1,
            border_color=t["border_subtle"],
            text_color=t["text_secondary"],
            font=font_spec(lang, 13),
            command=lambda: self._go_step(2),
        ).pack(side="left" if lang == "en" else "right")
        ctk.CTkButton(
            nav_row,
            text=tr(lang, "onb_finish"),
            width=260,
            height=44,
            corner_radius=10,
            fg_color=t["accent_primary"],
            hover_color=t["accent_primary_bright"],
            text_color=t["text_on_accent"],
            font=font_spec(lang, 14, "bold"),
            command=lambda: self._go_step(4),
        ).pack(side="right" if lang == "en" else "left")

    def _build_step4_creating(self, card: ctk.CTkFrame, t: Dict[str, str], lang: str) -> None:
        AvatarBadge(
            card,
            first_name=self._first_name,
            last_name=self._last_name,
            username=self._username,
            avatar_data=self._avatar_data,
            size=76,
            bg_color=t["bg_card"],
            border_color=t["accent_primary"],
        ).pack(pady=(8, 10))

        ctk.CTkLabel(
            card,
            text=tr(lang, "onb_step4_title"),
            font=font_spec(lang, 20, "bold"),
            text_color=t["text_primary"],
        ).pack(padx=28, pady=(4, 4))
        ctk.CTkLabel(
            card,
            text=f"{self._first_name} {self._last_name}  ·  @{self._username}",
            font=font_spec(lang, 13, "bold", text=self._first_name),
            text_color=t["accent_primary"],
        ).pack(padx=28, pady=(0, 18))

        self._loading_bar = ctk.CTkProgressBar(
            card,
            width=460,
            height=11,
            corner_radius=5,
            fg_color=t["bg_input"],
            progress_color=t["accent_primary"],
        )
        self._loading_bar.set(0.15)
        self._loading_bar.pack(fill="x", padx=28, pady=(4, 12))

        self._stage_lbl = ctk.CTkLabel(
            card,
            text=tr(lang, "onb_step4_sub"),
            font=font_spec(lang, 13),
            text_color=t["text_secondary"],
        )
        self._stage_lbl.pack(padx=28, pady=(0, 28))

        self._breathing.schedule_once(380, lambda: self._advance_loading(0.45, "حفظ الصورة والملف الشخصي..." if lang == "ar" else "Saving profile & avatar..."))
        self._breathing.schedule_once(820, lambda: self._advance_loading(0.80, "إنشاء مساحة بيانات مستقلة للحساب..." if lang == "ar" else "Provisioning isolated workspace..."))
        self._breathing.schedule_once(1300, lambda: self._advance_loading(1.0, "تم إنشاء الحساب! جاري الدخول..." if lang == "ar" else "Account ready! Entering app..."))
        self._breathing.schedule_once(1650, self._finish_setup)

    def _advance_loading(self, ratio: float, text: str) -> None:
        if not self.winfo_exists():
            return
        self._loading_bar.set(ratio)
        self._stage_lbl.configure(text=text)

    def _finish_setup(self) -> None:
        if not self.winfo_exists():
            return
        self._on_complete(
            self._first_name,
            self._last_name,
            self._username,
            self._password,
            self._role,
            self._avatar_data,
            self._lang,
            self._theme_name,
        )

    def _go_step(self, step: int) -> None:
        self._step = step
        self._build_ui()
