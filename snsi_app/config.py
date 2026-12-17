"""Application configuration, PyInstaller-safe paths, Reference themes, script-aware typography, and bilingual labels."""

from __future__ import annotations

import logging
import os
import sys
from pathlib import Path
from typing import Dict, List, Optional, Tuple, Union

APP_NAME = "SNSI Manager"
APP_VERSION = "v1.0.0"
APP_SUBTITLE_EN = "IT Asset & Maintenance Management Suite"
APP_SUBTITLE_AR = "منظومة إدارة عتاد وتجهيزات تقنية المعلومات والصيانة"

PRIMARY_DB_DIR = r"C:\IT_Asset_Manager"
DB_FILENAME = "it_assets.db"

# Script-aware typography constants (with safe cross-platform OS fallback handled by Tk/PDF)
FONT_ARABIC = "Calibri"
FONT_LATIN = "Times New Roman"

# Motion / FPS cadence settings
MOTION_90FPS = "90fps"
MOTION_60FPS = "60fps"
MOTION_OFF = "off"
MOTION_INTERVAL_MS: Dict[str, int] = {
    MOTION_90FPS: 11,  # ~90 FPS
    MOTION_60FPS: 16,  # ~60 FPS
    MOTION_OFF: 0,
}

# Exact Device Categories (صنف الجهاز)
DEFAULT_DEVICE_TYPE = "وحدة مركزية"
DEVICE_TYPES: List[str] = [
    "شاشة",
    "وحدة مركزية",
    "طابعة",
    "لوحة مفاتيح",
    "فأرة",
    "ماسح ضوئي",
    "Switch",
    "قرص صلب",
    "Flash disque",
]

DEVICE_TYPE_NORMALIZATION_MAP: Dict[str, str] = {
    "شاشة": "شاشة",
    "monitor": "شاشة",
    "screen": "شاشة",
    "display": "شاشة",
    "ecran": "شاشة",
    "وحدة مركزية": "وحدة مركزية",
    "uc": "وحدة مركزية",
    "pc": "وحدة مركزية",
    "desktop": "وحدة مركزية",
    "computer": "وحدة مركزية",
    "unite centrale": "وحدة مركزية",
    "unit centrale": "وحدة مركزية",
    "طابعة": "طابعة",
    "printer": "طابعة",
    "imprimante": "طابعة",
    "لوحة مفاتيح": "لوحة مفاتيح",
    "keyboard": "لوحة مفاتيح",
    "clavier": "لوحة مفاتيح",
    "فأرة": "فأرة",
    "فارة": "فأرة",
    "mouse": "فأرة",
    "souris": "فأرة",
    "ماسح ضوئي": "ماسح ضوئي",
    "scanner": "ماسح ضوئي",
    "switch": "Switch",
    "سويتش": "Switch",
    "قرص صلب": "قرص صلب",
    "hdd": "قرص صلب",
    "ssd": "قرص صلب",
    "hard drive": "قرص صلب",
    "hard disk": "قرص صلب",
    "disque dur": "قرص صلب",
    "flash disque": "Flash disque",
    "flash disk": "Flash disque",
    "usb": "Flash disque",
    "flash": "Flash disque",
    "فلاش ديسك": "Flash disque",
    "قرص فلاش": "Flash disque",
}

# Canonical statuses stored in SQLite (Arabic primary values + English equivalents)
STATUS_IN_STOCK = "في المخزن"
STATUS_ASSIGNED = "قيد الاستغلال"
STATUS_MAINTENANCE = "قيد الصيانة"
STATUS_RETIRED = "خارج الخدمة"

ASSET_STATUSES: List[str] = [
    STATUS_IN_STOCK,
    STATUS_ASSIGNED,
    STATUS_MAINTENANCE,
    STATUS_RETIRED,
]

# Accept both English and Arabic status inputs during import or editing
STATUS_NORMALIZATION_MAP: Dict[str, str] = {
    "في المخزن": STATUS_IN_STOCK,
    "in stock": STATUS_IN_STOCK,
    "stock": STATUS_IN_STOCK,
    "available": STATUS_IN_STOCK,
    "قيد الاستغلال": STATUS_ASSIGNED,
    "assigned": STATUS_ASSIGNED,
    "in use": STATUS_ASSIGNED,
    "active": STATUS_ASSIGNED,
    "قيد الصيانة": STATUS_MAINTENANCE,
    "maintenance": STATUS_MAINTENANCE,
    "under maintenance": STATUS_MAINTENANCE,
    "repair": STATUS_MAINTENANCE,
    "خارج الخدمة": STATUS_RETIRED,
    "retired": STATUS_RETIRED,
    "decommissioned": STATUS_RETIRED,
    "disposed": STATUS_RETIRED,
}

MAINTENANCE_STATUS_OPEN = "مفتوح"
MAINTENANCE_STATUS_DONE = "منجز"
MAINTENANCE_STATUSES: List[str] = [
    MAINTENANCE_STATUS_OPEN,
    MAINTENANCE_STATUS_DONE,
]

STATUS_LABELS: Dict[str, Dict[str, str]] = {
    STATUS_IN_STOCK: {"ar": "في المخزن", "en": "In Stock"},
    STATUS_ASSIGNED: {"ar": "قيد الاستغلال", "en": "Assigned"},
    STATUS_MAINTENANCE: {"ar": "قيد الصيانة", "en": "Maintenance"},
    STATUS_RETIRED: {"ar": "خارج الخدمة", "en": "Retired"},
    MAINTENANCE_STATUS_OPEN: {"ar": "مفتوح", "en": "Open"},
    MAINTENANCE_STATUS_DONE: {"ar": "منجز", "en": "Resolved"},
}


def has_arabic(text: str) -> bool:
    """Return True when text contains Arabic Unicode characters."""
    return any("\u0600" <= ch <= "\u06FF" or "\u0750" <= ch <= "\u077F" or "\u08A0" <= ch <= "\u08FF" for ch in (text or ""))


def get_ui_font(lang: str = "ar", text: Optional[str] = None, force_script: Optional[str] = None) -> str:
    """
    Resolve script-aware font family:
    - Calibri for Arabic text / Arabic UI
    - Times New Roman for English / Latin text
    """
    if force_script == "ar":
        return FONT_ARABIC
    if force_script == "en":
        return FONT_LATIN
    if text is not None and text.strip():
        return FONT_ARABIC if has_arabic(text) else FONT_LATIN
    return FONT_ARABIC if lang == "ar" else FONT_LATIN


def font_spec(
    lang: str = "ar",
    size: int = 12,
    weight: str = "normal",
    text: Optional[str] = None,
    force_script: Optional[str] = None,
) -> Union[Tuple[str, int], Tuple[str, int, str]]:
    """Build a CustomTkinter/Tkinter font tuple using Calibri (AR) or Times New Roman (EN)."""
    family = get_ui_font(lang=lang, text=text, force_script=force_script)
    if weight and weight != "normal":
        return (family, size, weight)
    return (family, size)


def normalize_device_type(raw_type: Optional[str]) -> str:
    """Normalize incoming device_type to one of the 9 canonical values, defaulting to 'وحدة مركزية'."""
    cleaned = (raw_type or "").strip()
    if not cleaned:
        return DEFAULT_DEVICE_TYPE
    if cleaned in DEVICE_TYPES:
        return cleaned
    return DEVICE_TYPE_NORMALIZATION_MAP.get(cleaned.lower(), cleaned)


def get_resource_path(relative_path: str) -> Path:
    """Resolve bundled resource paths safely both in source mode and PyInstaller --onefile."""
    base_path = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent.parent))
    return base_path / relative_path


def _is_dir_writable(directory: Path) -> bool:
    """Verify directory creation and actual file write permission without leaving artifacts."""
    try:
        directory.mkdir(parents=True, exist_ok=True)
        probe_file = directory / ".snsi_write_test"
        with open(probe_file, "w", encoding="utf-8") as handle:
            handle.write("ok")
        probe_file.unlink(missing_ok=True)
        return True
    except OSError:
        return False


def resolve_database_path() -> Tuple[Path, bool, str]:
    """
    Resolve the SQLite database file path.

    Priority:
    1. C:\\IT_Asset_Manager\\it_assets.db
    2. os.path.join(os.environ.get("LOCALAPPDATA", "C:\\Temp"), "IT_Asset_Manager", "it_assets.db")

    Returns:
        (db_path, is_fallback, resolution_note)
    """
    if os.name == "nt":
        primary_dir = Path(PRIMARY_DB_DIR)
        if _is_dir_writable(primary_dir):
            return primary_dir / DB_FILENAME, False, r"Primary Drive C:\ storage active"

        fallback_path = Path(
            os.path.join(os.environ.get("LOCALAPPDATA", r"C:\Temp"), "IT_Asset_Manager", DB_FILENAME)
        )
        fallback_path.parent.mkdir(parents=True, exist_ok=True)
        return (
            fallback_path,
            True,
            r"Drive C:\ write permission denied — fallback to %LOCALAPPDATA%",
        )

    # Non-Windows development/CI testing fallback
    dev_dir = Path(os.environ.get("SNSI_DB_DIR", Path.home() / ".local" / "share" / "IT_Asset_Manager"))
    dev_dir.mkdir(parents=True, exist_ok=True)
    return dev_dir / DB_FILENAME, True, "Local environment storage active"


def configure_logging(db_dir: Path) -> logging.Logger:
    """Configure crash-safe logging when running under PyInstaller --noconsole."""
    logger = logging.getLogger("snsi_manager")
    if logger.handlers:
        return logger

    logger.setLevel(logging.INFO)
    formatter = logging.Formatter("%(asctime)s [%(levelname)s] %(name)s: %(message)s")

    try:
        log_dir = db_dir / "logs"
        log_dir.mkdir(parents=True, exist_ok=True)
        file_handler = logging.FileHandler(log_dir / "snsi_manager.log", encoding="utf-8")
        file_handler.setFormatter(formatter)
        logger.addHandler(file_handler)
    except OSError:
        logger.addHandler(logging.NullHandler())

    if sys.stdout is not None:
        stream_handler = logging.StreamHandler(sys.stdout)
        stream_handler.setFormatter(formatter)
        logger.addHandler(stream_handler)

    return logger


THEMES: Dict[str, Dict[str, str]] = {
    "light": {
        "mode": "light",
        "bg_root": "#F4F6F9",
        "bg_sidebar": "#FFFFFF",
        "bg_surface": "#FFFFFF",
        "bg_card": "#FFFFFF",
        "bg_card_hover": "#F8FAFC",
        "bg_elevated": "#F1F5F9",
        "bg_input": "#F8FAFC",
        "bg_table_alt": "#F8FAFC",
        "border_subtle": "#E5E7EB",
        "border_glow": "#2563EB",
        "accent_primary": "#2563EB",
        "accent_primary_bright": "#1D4ED8",
        "accent_secondary": "#3B82F6",
        "accent_soft": "#EFF6FF",
        "accent_amber": "#D97706",
        "accent_danger": "#DC2626",
        "accent_success": "#10B981",
        "text_primary": "#0F172A",
        "text_secondary": "#64748B",
        "text_muted": "#94A3B8",
        "text_on_accent": "#FFFFFF",
        "orb_1": "#DBEAFE",
        "orb_2": "#E0E7FF",
        "orb_3": "#D1FAE5",
        "hero_start": "#0B1528",
        "hero_end": "#172E59",
        "hero_glow": "#3B82F6",
        "badge_stock_bg": "#D1FAE5",
        "badge_stock_fg": "#065F46",
        "badge_assigned_bg": "#DBEAFE",
        "badge_assigned_fg": "#1E40AF",
        "badge_maint_bg": "#FEF3C7",
        "badge_maint_fg": "#92400E",
        "badge_retired_bg": "#FEE2E2",
        "badge_retired_fg": "#991B1B",
    },
    "dark": {
        "mode": "dark",
        "bg_root": "#0B111B",
        "bg_sidebar": "#111827",
        "bg_surface": "#131C2E",
        "bg_card": "#172235",
        "bg_card_hover": "#1E2B42",
        "bg_elevated": "#1D2A42",
        "bg_input": "#0F172A",
        "bg_table_alt": "#131D30",
        "border_subtle": "#263349",
        "border_glow": "#3B82F6",
        "accent_primary": "#2563EB",
        "accent_primary_bright": "#3B82F6",
        "accent_secondary": "#60A5FA",
        "accent_soft": "#172554",
        "accent_amber": "#F59E0B",
        "accent_danger": "#F43F5E",
        "accent_success": "#10B981",
        "text_primary": "#F8FAFC",
        "text_secondary": "#94A3B8",
        "text_muted": "#64748B",
        "text_on_accent": "#FFFFFF",
        "orb_1": "#172554",
        "orb_2": "#1E1B4B",
        "orb_3": "#064E3B",
        "hero_start": "#080E1A",
        "hero_end": "#172554",
        "hero_glow": "#3B82F6",
        "badge_stock_bg": "#064E3B",
        "badge_stock_fg": "#6EE7B7",
        "badge_assigned_bg": "#1E3A8A",
        "badge_assigned_fg": "#93C5FD",
        "badge_maint_bg": "#78350F",
        "badge_maint_fg": "#FCD34D",
        "badge_retired_bg": "#4C0519",
        "badge_retired_fg": "#FDA4AF",
    },
}

THEME_PRESETS: Dict[str, Dict[str, Dict[str, str]]] = {
    "royal": {"dark": {}, "light": {}},
    "sapphire": {"dark": {}, "light": {}},
    "emerald": {
        "dark": {
            "border_glow": "#2DD4BF",
            "accent_primary": "#0D9488",
            "accent_primary_bright": "#14B8A6",
            "accent_secondary": "#38BDF8",
            "accent_soft": "#042F2E",
            "hero_start": "#041B1E",
            "hero_end": "#0F3D3E",
            "hero_glow": "#14B8A6",
        },
        "light": {
            "border_glow": "#0D9488",
            "accent_primary": "#0F766E",
            "accent_primary_bright": "#0D9488",
            "accent_secondary": "#0284C7",
            "accent_soft": "#F0FDFA",
            "hero_start": "#062326",
            "hero_end": "#114B4F",
            "hero_glow": "#14B8A6",
        },
    },
    "graphite": {
        "dark": {
            "bg_root": "#111215",
            "bg_sidebar": "#17191E",
            "bg_surface": "#1C1F26",
            "bg_card": "#21252E",
            "bg_card_hover": "#2A2F3A",
            "bg_elevated": "#2C313D",
            "border_subtle": "#343A46",
            "border_glow": "#F59E0B",
            "accent_primary": "#D97706",
            "accent_primary_bright": "#F59E0B",
            "accent_secondary": "#94A3B8",
            "accent_soft": "#451A03",
            "text_on_accent": "#111215",
            "hero_start": "#141519",
            "hero_end": "#2B2111",
            "hero_glow": "#F59E0B",
        },
        "light": {
            "border_glow": "#D97706",
            "accent_primary": "#B45309",
            "accent_primary_bright": "#D97706",
            "accent_secondary": "#475569",
            "accent_soft": "#FFFBEB",
            "hero_start": "#18181B",
            "hero_end": "#3F2B10",
            "hero_glow": "#F59E0B",
        },
    },
}


def get_theme_palette(mode: str = "light", preset: str = "royal") -> Dict[str, str]:
    """Build resolved color palette combining Light/Dark base with Theme Preset."""
    base = dict(THEMES.get(mode, THEMES["light"]))
    overrides = THEME_PRESETS.get(preset, {}).get(base["mode"], {})
    base.update(overrides)
    return base


def get_device_glyph(designation_or_type: str) -> str:
    """Return a clean category icon glyph matching the asset category or designation."""
    txt = (designation_or_type or "").lower()
    if any(k in txt for k in ("شاشة", "monitor", "screen", "display", "tv")):
        return "🖥"
    if any(k in txt for k in ("طابعة", "printer", "laserjet", "epson", "canon")):
        return "🖨"
    if any(k in txt for k in ("لوحة مفاتيح", "keyboard", "clavier")):
        return "⌨"
    if any(k in txt for k in ("فأرة", "فارة", "mouse", "souris")):
        return "🖱"
    if any(k in txt for k in ("ماسح", "scanner")):
        return "📠"
    if any(k in txt for k in ("switch", "سويتش", "router", "راوتر", "modem", "wifi", "cisco")):
        return "📡"
    if any(k in txt for k in ("قرص صلب", "hdd", "ssd", "hard drive", "disque dur", "server", "rack", "nas")):
        return "💾"
    if any(k in txt for k in ("flash", "usb", "فلاش")):
        return "🔌"
    if any(k in txt for k in ("وحدة مركزية", "laptop", "محمول", "latitude", "thinkpad", "elitebook", "macbook", "pc", "حاسوب", "كمبيوتر")):
        return "💻"
    return "⚙"


TRANSLATIONS: Dict[str, Dict[str, str]] = {
    "ar": {
        "nav_dashboard": "لوحة القيادة",
        "nav_assets": "سجل العتاد",
        "nav_beneficiaries": "المستفيدون",
        "nav_maintenance": "الصيانة",
        "nav_settings": "الإعدادات",
        "kpi_total": "إجمالي العتاد",
        "kpi_assigned": "قيد الاستغلال",
        "kpi_in_stock": "في المخزن",
        "kpi_maintenance": "قيد الصيانة",
        "search_dash_placeholder": "بحث فوري بالرقم التسلسلي أو رقم سند ال C12 أو الصنف...",
        "search_serial_placeholder": "بحث بالرقم التسلسلي...",
        "filter_status": "الحالة",
        "filter_device_type": "صنف الجهاز",
        "filter_beneficiary": "المستفيد",
        "filter_designation": "التعيين",
        "filter_supplier": "المزود",
        "filter_c12": "رقم سند ال C12",
        "filter_all": "الكل",
        "btn_add_asset": "إضافة عتاد",
        "btn_edit_asset": "تعديل",
        "btn_delete_asset": "حذف",
        "btn_import_json": "استيراد JSON",
        "btn_export_xlsx": "تصدير Excel",
        "btn_export_csv": "تصدير CSV",
        "btn_export_pdf": "تحميل PDF",
        "btn_print_a4": "طباعة A4 عرضي",
        "btn_backup_db": "نسخ احتياطي للقاعدة",
        "btn_new_ticket": "فتح تذكرة صيانة",
        "btn_resolve_ticket": "إغلاق / تسوية التذكرة",
        "btn_save": "حفظ",
        "btn_cancel": "إلغاء",
        "btn_reset_filters": "مسح الفلاتر",
        "col_id": "الرقم",
        "col_serial": "الرقم التسلسلي",
        "col_designation": "التعيين",
        "col_device_type": "صنف الجهاز",
        "col_beneficiary": "المستفيد",
        "col_supplier": "المزود",
        "col_status": "الحالة",
        "col_receipt_date": "تاريخ الاستلام",
        "col_c12": "رقم سند ال C12",
        "db_connected": "متصل محلياً",
        "db_path_label": "مسار قاعدة البيانات النشطة",
        "settings_appearance": "المظهر واللغة والشاشة",
        "settings_theme": "الوضع النهاري / الليلي",
        "settings_theme_dark": "الوضع الليلي",
        "settings_theme_light": "الوضع النهاري (المرجعي)",
        "settings_preset": "باقة الألوان",
        "preset_royal": "أزرق ملكي",
        "preset_emerald": "زمردي",
        "preset_sapphire": "ياقوتي",
        "preset_graphite": "كربوني",
        "settings_language": "لغة الواجهة والاتجاه",
        "settings_lang_ar": "العربية (RTL)",
        "settings_lang_en": "English (LTR)",
        "settings_fullscreen": "وضع ملء الشاشة (F11 / Esc)",
        "btn_fullscreen": "ملء الشاشة",
        "btn_exit_fullscreen": "إلغاء ملء الشاشة",
        "settings_motion": "الحركة والخلفية الفاخرة (90 FPS)",
        "settings_breathing_toggle": "معدل الإطارات وتنفس الواجهة",
        "motion_90fps": "90 FPS سلس",
        "motion_60fps": "60 FPS متوازن",
        "motion_off": "إيقاف الحركة",
        "settings_database": "قاعدة البيانات المحلية على القرص C",
        "settings_about": "حول التطبيق",
        "empty_assets": "لا توجد سجلات عتاد حالياً. أضف عتاداً يدوياً أو استورد ملف JSON.",
        "empty_maintenance": "لا توجد تذاكر صيانة مسجلة بعد.",
        "empty_beneficiaries": "لا يوجد مستفيدون مسجلون حالياً. أضف مستفيداً جديداً للبدء.",
        "btn_add_beneficiary": "إضافة مستفيد",
        "col_department": "القسم / المصلحة",
        "col_phone": "الهاتف / التواصل",
        "col_notes": "ملاحظات",
        "col_asset_count": "عدد العتاد",
        "settings_account": "حساب المستخدم وإدارة كلمات السر",
        "btn_change_password": "تغيير كلمة السر",
        "btn_lock_app": "قفل الجلسة",
        "onb_step1_title": "إنشاء حساب جديد",
        "onb_step1_sub": "أدخل بياناتك الشخصية لتهيئة مساحتك الخاصة في التطبيق",
        "onb_first_name": "الاسم",
        "onb_last_name": "اللقب",
        "onb_username": "اسم المستخدم",
        "onb_password": "كلمة السر",
        "onb_step2_title": "اختيار لغة التطبيق",
        "onb_step2_sub": "اختر اللغة والاتجاه المناسب لواجهة العمل",
        "onb_step3_title": "اختيار المظهر",
        "onb_step3_sub": "اختر بين الوضع النهاري المشرق أو الوضع الليلي المريح",
        "onb_step4_title": "جاري إنشاء الحساب...",
        "onb_step4_sub": "يتم الآن حفظ بياناتك وتجهيز التطبيق للدخول",
        "onb_next": "التالي",
        "onb_back": "السابق",
        "onb_finish": "إنشاء الحساب والدخول",
        "onb_role": "الصفة الوظيفية (اختياري)",
        "onb_photo": "صورة الملف الشخصي",
        "btn_upload_photo": "رفع صورة",
        "btn_clear_photo": "حذف الصورة",
        "btn_switch_account": "تبديل / قفل الحساب",
        "btn_edit_profile": "تعديل الملف والصورة",
        "btn_new_account": "حساب جديد",
        "accounts_hub_title": "مرحباً بك في SNSI Manager",
        "accounts_hub_sub": "اختر حسابك وأدخل كلمة السر للمتابعة (مطلوب عند كل تشغيل)",
        "unlock_title": "تسجيل الدخول المطلوب",
        "unlock_prompt": "أدخل كلمة السر للدخول إلى حساب",
    },
    "en": {
        "nav_dashboard": "Dashboard",
        "nav_assets": "Assets Registry",
        "nav_beneficiaries": "Beneficiaries",
        "nav_maintenance": "Maintenance",
        "nav_settings": "Settings",
        "kpi_total": "Total Assets",
        "kpi_assigned": "Assigned",
        "kpi_in_stock": "In Stock",
        "kpi_maintenance": "Maintenance",
        "search_dash_placeholder": "Instant search by Serial Number, C12 Voucher, or Device Type...",
        "search_serial_placeholder": "Search by Serial Number...",
        "filter_status": "Status",
        "filter_device_type": "Device Type",
        "filter_beneficiary": "Beneficiary",
        "filter_designation": "Designation",
        "filter_supplier": "Supplier",
        "filter_c12": "C12 Voucher No",
        "filter_all": "All",
        "btn_add_asset": "Add Asset",
        "btn_edit_asset": "Edit",
        "btn_delete_asset": "Delete",
        "btn_import_json": "Import JSON",
        "btn_export_xlsx": "Export Excel",
        "btn_export_csv": "Export CSV",
        "btn_export_pdf": "Export PDF",
        "btn_print_a4": "Print A4 Landscape",
        "btn_backup_db": "Backup DB",
        "btn_new_ticket": "Open Maintenance Ticket",
        "btn_resolve_ticket": "Resolve Ticket",
        "btn_save": "Save",
        "btn_cancel": "Cancel",
        "btn_reset_filters": "Clear Filters",
        "col_id": "ID",
        "col_serial": "Serial Number",
        "col_designation": "Designation",
        "col_device_type": "Device Type",
        "col_beneficiary": "Beneficiary",
        "col_supplier": "Supplier",
        "col_status": "Status",
        "col_receipt_date": "Receipt Date",
        "col_c12": "C12 Voucher No",
        "db_connected": "Connected Locally",
        "db_path_label": "Active Database Path",
        "settings_appearance": "Appearance, Language & Display",
        "settings_theme": "Color Mode",
        "settings_theme_dark": "Dark Mode",
        "settings_theme_light": "Light Mode (Reference)",
        "settings_preset": "Color Accent",
        "preset_royal": "Royal Blue",
        "preset_emerald": "Emerald",
        "preset_sapphire": "Sapphire",
        "preset_graphite": "Graphite",
        "settings_language": "Interface Language & Direction",
        "settings_lang_ar": "العربية (RTL)",
        "settings_lang_en": "English (LTR)",
        "settings_fullscreen": "Fullscreen Window (F11 / Esc)",
        "btn_fullscreen": "Fullscreen",
        "btn_exit_fullscreen": "Exit Fullscreen",
        "settings_motion": "90 FPS Luxury Motion & Backdrop",
        "settings_breathing_toggle": "Animation Frame Rate",
        "motion_90fps": "90 FPS Smooth",
        "motion_60fps": "60 FPS Balanced",
        "motion_off": "Animations Off",
        "settings_database": "Local SQLite Database (Drive C)",
        "settings_about": "Application Info",
        "empty_assets": "No asset records yet. Add an asset or import a JSON file to get started.",
        "empty_maintenance": "No maintenance tickets logged yet.",
        "empty_beneficiaries": "No beneficiaries added yet. Add a beneficiary to assign assets cleanly.",
        "btn_add_beneficiary": "Add Beneficiary",
        "col_department": "Department",
        "col_phone": "Phone / Contact",
        "col_notes": "Notes",
        "col_asset_count": "Assets Count",
        "settings_account": "User Account & Password Security",
        "btn_change_password": "Change Password",
        "btn_lock_app": "Lock Session",
        "onb_step1_title": "Create Account",
        "onb_step1_sub": "Enter your personal details to set up your local workspace",
        "onb_first_name": "First Name",
        "onb_last_name": "Last Name",
        "onb_username": "Username",
        "onb_password": "Password",
        "onb_step2_title": "Choose Language",
        "onb_step2_sub": "Select your preferred interface language and direction",
        "onb_step3_title": "Choose Appearance",
        "onb_step3_sub": "Select Clean Light Mode or Dark Mode",
        "onb_step4_title": "Creating Your Account...",
        "onb_step4_sub": "Saving your profile and preparing the workspace",
        "onb_next": "Next",
        "onb_back": "Back",
        "onb_finish": "Create Account & Enter",
        "onb_role": "Job Title / Role (Optional)",
        "onb_photo": "Profile Photo",
        "btn_upload_photo": "Upload Photo",
        "btn_clear_photo": "Remove Photo",
        "btn_switch_account": "Switch / Lock",
        "btn_edit_profile": "Edit Profile & Photo",
        "btn_new_account": "New Account",
        "accounts_hub_title": "Welcome to SNSI Manager",
        "accounts_hub_sub": "Select an account and enter its password to unlock (required on every launch)",
        "unlock_title": "Authentication Required",
        "unlock_prompt": "Enter password to unlock account",
    },
}


def tr(lang: str, key: str) -> str:
    """Lookup localized label with bilingual fallback."""
    bucket = TRANSLATIONS.get(lang, TRANSLATIONS["ar"])
    return bucket.get(key, TRANSLATIONS["en"].get(key, key))


def format_status_display(status: str, lang: str) -> str:
    """Format canonical DB status cleanly."""
    labels = STATUS_LABELS.get(status)
    if not labels:
        return status
    if lang == "ar":
        return f"{labels['ar']} ({labels['en']})"
    return f"{labels['en']} ({labels['ar']})"
