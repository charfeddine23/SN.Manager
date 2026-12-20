"""Application configuration, PyInstaller-safe paths, Reference themes, script-aware typography, and bilingual labels."""

from __future__ import annotations

import ctypes
import logging
import os
import sys
from pathlib import Path
from typing import Dict, List, Optional, Tuple, Union

APP_NAME = "S Manager"
APP_VERSION = "v1.0.0"
APP_SUBTITLE_EN = "IT Asset & Maintenance Management Suite"
APP_SUBTITLE_AR = "منظومة إدارة عتاد الإعلام الآلي والصيانة"

PRIMARY_DB_DIR = r"C:\IT_Asset_Manager"
DB_FILENAME = "it_assets.db"

# Crisp ClearType Fluent UI desktop typography (Arabic & Latin both sharp on Windows GDI)
FONT_ARABIC = "Segoe UI"
FONT_LATIN = "Segoe UI"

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
    """Resolve crisp ClearType UI font family (Segoe UI for both Arabic and Latin on Windows)."""
    if force_script == "ar":
        return FONT_ARABIC
    if force_script == "en":
        return FONT_LATIN
    if text is not None and text.strip():
        return FONT_ARABIC if has_arabic(text) else FONT_LATIN
    return FONT_ARABIC if lang == "ar" else FONT_LATIN


def font_spec(
    lang: str = "ar",
    size: int = 13,
    weight: str = "normal",
    text: Optional[str] = None,
    force_script: Optional[str] = None,
) -> Union[Tuple[str, int], Tuple[str, int, str]]:
    """Build a legible CustomTkinter/Tkinter font tuple (minimum 12pt) using ClearType Segoe UI."""
    family = get_ui_font(lang=lang, text=text, force_script=force_script)
    resolved_size = max(12, int(size))
    if weight and weight != "normal":
        return (family, resolved_size, weight)
    return (family, resolved_size)


def get_windows_dpi_scale() -> float:
    """Query the active Windows display DPI scale factor (e.g., 1.0, 1.25, 1.5, 2.0)."""
    if os.name != "nt":
        return 1.0
    try:
        user32 = ctypes.windll.user32
        if hasattr(user32, "GetDpiForSystem"):
            dpi = int(user32.GetDpiForSystem())
            if dpi >= 96:
                return max(1.0, min(3.0, round(dpi / 96.0, 2)))
    except Exception:
        pass
    try:
        user32 = ctypes.windll.user32
        gdi32 = ctypes.windll.gdi32
        hdc = user32.GetDC(0)
        if hdc:
            try:
                dpi = int(gdi32.GetDeviceCaps(hdc, 88))
                if dpi >= 96:
                    return max(1.0, min(3.0, round(dpi / 96.0, 2)))
            finally:
                user32.ReleaseDC(0, hdc)
    except Exception:
        pass
    return 1.0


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


def get_default_database_path() -> Path:
    """Return the platform default SQLite database file path without reading custom overrides."""
    if os.name == "nt":
        primary_dir = Path(PRIMARY_DB_DIR)
        if _is_dir_writable(primary_dir):
            return primary_dir / DB_FILENAME
        return Path(
            os.path.join(os.environ.get("LOCALAPPDATA", r"C:\Temp"), "IT_Asset_Manager", DB_FILENAME)
        )
    dev_dir = Path(os.environ.get("SNSI_DB_DIR", Path.home() / ".local" / "share" / "IT_Asset_Manager"))
    return dev_dir / DB_FILENAME


def get_pointer_file_path() -> Path:
    """Return the persistent config file storing the user-selected primary database path."""
    if os.environ.get("SNSI_CONFIG_DIR"):
        cfg_dir = Path(os.environ["SNSI_CONFIG_DIR"])
    elif os.name == "nt":
        cfg_dir = Path(os.environ.get("LOCALAPPDATA", r"C:\Temp")) / "S_Manager"
    else:
        cfg_dir = Path(os.environ.get("SNSI_DB_DIR", Path.home() / ".local" / "share" / "IT_Asset_Manager"))
    cfg_dir.mkdir(parents=True, exist_ok=True)
    return cfg_dir / "db_location.json"


def load_custom_db_path() -> Optional[Path]:
    """Load the user-chosen database file path from db_location.json, if set and valid."""
    import json

    pointer = get_pointer_file_path()
    if not pointer.is_file():
        return None
    try:
        data = json.loads(pointer.read_text(encoding="utf-8"))
        raw = str(data.get("db_path") or "").strip()
        if not raw:
            return None
        candidate = Path(raw).expanduser()
        if candidate.suffix.lower() not in (".db", ".sqlite", ".sqlite3"):
            candidate = candidate / DB_FILENAME
        return candidate
    except Exception:
        return None


def save_custom_db_path(db_path: Optional[Path]) -> None:
    """Persist or clear the user-chosen primary database file path across restarts."""
    import json

    pointer = get_pointer_file_path()
    if db_path is None:
        try:
            pointer.unlink(missing_ok=True)
        except OSError:
            pass
        return
    pointer.parent.mkdir(parents=True, exist_ok=True)
    payload = {"db_path": str(Path(db_path).expanduser().resolve())}
    tmp = pointer.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(pointer)


def resolve_database_path() -> Tuple[Path, bool, str]:
    """
    Resolve the SQLite database file path.

    Priority:
    1. User-selected custom storage path saved in db_location.json (if writable)
    2. C:\\IT_Asset_Manager\\it_assets.db
    3. os.path.join(os.environ.get("LOCALAPPDATA", "C:\\Temp"), "IT_Asset_Manager", "it_assets.db")

    Returns:
        (db_path, is_fallback, resolution_note)
    """
    custom_path = load_custom_db_path()
    if custom_path is not None and _is_dir_writable(custom_path.parent):
        return custom_path, False, "Custom storage path active"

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
        "bg_chrome": "#F3F3F3",
        "bg_toolbar": "#F8F9FA",
        "bg_sidebar": "#FFFFFF",
        "bg_surface": "#FFFFFF",
        "bg_card": "#FFFFFF",
        "bg_card_hover": "#F5F5F5",
        "bg_elevated": "#F8F9FA",
        "bg_input": "#FFFFFF",
        "bg_header": "#F3F3F3",
        "bg_gridline": "#E1E1E1",
        "bg_row_selected": "#E8F3FF",
        "bg_table_alt": "#FAFAFA",
        "border_subtle": "#E5E7EB",
        "border_hairline": "#E5E5E5",
        "border_glow": "#2563EB",
        "accent_primary": "#2563EB",
        "accent_primary_bright": "#1D4ED8",
        "accent_secondary": "#107C41",
        "accent_soft": "#E8F3FF",
        "accent_amber": "#9A6700",
        "accent_danger": "#C42B1C",
        "accent_success": "#107C41",
        "text_primary": "#0F172A",
        "text_secondary": "#64748B",
        "text_muted": "#8A8886",
        "text_on_accent": "#FFFFFF",
        "orb_1": "#F3F3F3",
        "orb_2": "#F8F9FA",
        "orb_3": "#E8F3FF",
        "hero_start": "#F3F3F3",
        "hero_end": "#FFFFFF",
        "hero_glow": "#0078D4",
        "badge_stock_bg": "#DFF6DD",
        "badge_stock_fg": "#107C41",
        "badge_assigned_bg": "#E8F3FF",
        "badge_assigned_fg": "#0078D4",
        "badge_maint_bg": "#FFF4CE",
        "badge_maint_fg": "#795E00",
        "badge_retired_bg": "#FDE7E9",
        "badge_retired_fg": "#A80000",
    },
    "dark": {
        "mode": "dark",
        "bg_root": "#1F1F1F",
        "bg_chrome": "#1F1F1F",
        "bg_toolbar": "#252525",
        "bg_sidebar": "#1F1F1F",
        "bg_surface": "#2B2B2B",
        "bg_card": "#2B2B2B",
        "bg_card_hover": "#333333",
        "bg_elevated": "#2F2F2F",
        "bg_input": "#252525",
        "bg_header": "#262626",
        "bg_gridline": "#383838",
        "bg_row_selected": "#1A3A5C",
        "bg_table_alt": "#262626",
        "border_subtle": "#3D3D3D",
        "border_hairline": "#363636",
        "border_glow": "#0078D4",
        "accent_primary": "#0078D4",
        "accent_primary_bright": "#2B88D8",
        "accent_secondary": "#21A366",
        "accent_soft": "#1A3A5C",
        "accent_amber": "#C19C00",
        "accent_danger": "#D13438",
        "accent_success": "#107C41",
        "text_primary": "#F3F3F3",
        "text_secondary": "#C8C6C4",
        "text_muted": "#8A8886",
        "text_on_accent": "#FFFFFF",
        "orb_1": "#1F1F1F",
        "orb_2": "#252525",
        "orb_3": "#2B2B2B",
        "hero_start": "#1F1F1F",
        "hero_end": "#2B2B2B",
        "hero_glow": "#0078D4",
        "badge_stock_bg": "#153621",
        "badge_stock_fg": "#6CCB5F",
        "badge_assigned_bg": "#1A3A5C",
        "badge_assigned_fg": "#6CB8F6",
        "badge_maint_bg": "#3A2F11",
        "badge_maint_fg": "#FCE100",
        "badge_retired_bg": "#441A1D",
        "badge_retired_fg": "#FF99A4",
    },
}

_FLUENT_LIGHT_BASE: Dict[str, str] = {
    "bg_root": "#F3F3F3",
    "bg_chrome": "#F3F3F3",
    "bg_toolbar": "#F8F9FA",
    "bg_sidebar": "#F3F3F3",
    "bg_surface": "#FFFFFF",
    "bg_card": "#FFFFFF",
    "bg_card_hover": "#F5F5F5",
    "bg_elevated": "#F8F9FA",
    "bg_input": "#FFFFFF",
    "bg_header": "#F3F3F3",
    "bg_gridline": "#E1E1E1",
    "bg_row_selected": "#E8F3FF",
    "bg_table_alt": "#FAFAFA",
    "border_subtle": "#D9D9D9",
    "border_hairline": "#E5E5E5",
    "text_primary": "#1F1F1F",
    "text_secondary": "#605E5C",
    "text_muted": "#8A8886",
    "text_on_accent": "#FFFFFF",
}

THEME_PRESETS: Dict[str, Dict[str, Dict[str, str]]] = {
    "fluent_blue": {
        "light": {
            **_FLUENT_LIGHT_BASE,
            "border_glow": "#0078D4",
            "accent_primary": "#0078D4",
            "accent_primary_bright": "#106EBE",
            "accent_secondary": "#107C41",
            "accent_soft": "#E8F3FF",
            "bg_row_selected": "#E8F3FF",
        },
        "dark": {
            "border_glow": "#2B88D8",
            "accent_primary": "#0078D4",
            "accent_primary_bright": "#2B88D8",
            "accent_secondary": "#21A366",
            "accent_soft": "#1A3A5C",
            "bg_row_selected": "#1A3A5C",
        },
    },
    "excel_green": {
        "light": {
            **_FLUENT_LIGHT_BASE,
            "border_glow": "#107C41",
            "accent_primary": "#107C41",
            "accent_primary_bright": "#0E6B38",
            "accent_secondary": "#0078D4",
            "accent_soft": "#E6F4EA",
            "bg_row_selected": "#E8F3FF",
        },
        "dark": {
            "border_glow": "#21A366",
            "accent_primary": "#107C41",
            "accent_primary_bright": "#21A366",
            "accent_secondary": "#2B88D8",
            "accent_soft": "#143B24",
            "bg_row_selected": "#1A3A5C",
        },
    },
    "royal": {"dark": {}, "light": {}},
    "sapphire": {
        "light": {
            **_FLUENT_LIGHT_BASE,
            "border_glow": "#0078D4",
            "accent_primary": "#0078D4",
            "accent_primary_bright": "#106EBE",
            "accent_secondary": "#107C41",
            "accent_soft": "#E8F3FF",
        },
        "dark": {},
    },
    "emerald": {
        "light": {
            **_FLUENT_LIGHT_BASE,
            "border_glow": "#107C41",
            "accent_primary": "#107C41",
            "accent_primary_bright": "#0E6B38",
            "accent_secondary": "#0078D4",
            "accent_soft": "#E6F4EA",
        },
        "dark": {
            "border_glow": "#21A366",
            "accent_primary": "#107C41",
            "accent_primary_bright": "#21A366",
            "accent_secondary": "#2B88D8",
            "accent_soft": "#143B24",
        },
    },
    "graphite": {
        "light": {
            **_FLUENT_LIGHT_BASE,
            "border_glow": "#484644",
            "accent_primary": "#484644",
            "accent_primary_bright": "#323130",
            "accent_secondary": "#0078D4",
            "accent_soft": "#EDEBE9",
            "bg_row_selected": "#E8F3FF",
        },
        "dark": {
            "bg_root": "#1F1F1F",
            "bg_sidebar": "#1F1F1F",
            "bg_surface": "#2B2B2B",
            "bg_card": "#2B2B2B",
            "bg_card_hover": "#343434",
            "bg_elevated": "#2F2F2F",
            "border_subtle": "#3D3D3D",
            "border_glow": "#8A8886",
            "accent_primary": "#5C5A58",
            "accent_primary_bright": "#797775",
            "accent_secondary": "#2B88D8",
            "accent_soft": "#323130",
            "bg_row_selected": "#1A3A5C",
            "text_on_accent": "#FFFFFF",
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
        "search_dash_placeholder": "بحث سريع بالرقم التسلسلي أو سند C12 أو التعيين (Ctrl+F)...",
        "search_serial_placeholder": "بحث بالرقم التسلسلي أو التعيين أو C12 (Ctrl+F)...",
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
        "btn_export_pdf": "PDF",
        "btn_print_a4": "طباعة A4",
        "btn_backup_db": "نسخ احتياطي",
        "btn_restore_db": "استعادة القاعدة",
        "cmd_add": "+ إضافة",
        "cmd_edit": "تعديل",
        "cmd_delete": "حذف",
        "cmd_history": "السجل",
        "cmd_import_json": "استيراد JSON",
        "cmd_export_excel": "تصدير Excel",
        "cmd_export_csv": "تصدير CSV",
        "cmd_export_pdf": "PDF",
        "cmd_print_a4": "طباعة A4",
        "cmd_backup_db": "نسخ احتياطي",
        "cmd_restore_db": "استعادة",
        "btn_new_ticket": "فتح تذكرة صيانة",
        "btn_resolve_ticket": "إغلاق / تسوية التذكرة",
        "btn_save": "حفظ",
        "btn_cancel": "إلغاء",
        "btn_reset_filters": "مسح التصفية",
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
        "status_bar_state": "الحالة: متصل محلياً",
        "status_bar_disconnected": "الحالة: غير متصل",
        "status_bar_path": "المسار",
        "status_bar_records": "عدد السجلات",
        "status_bar_version": "الإصدار",
        "settings_appearance": "المظهر واللغة والشاشة",
        "settings_theme": "نمط العرض (Office)",
        "settings_theme_dark": "Excel رمادي داكن",
        "settings_theme_light": "Office أبيض فاتح",
        "settings_preset": "لون التمييز الأساسي",
        "preset_fluent_blue": "أزرق Microsoft",
        "preset_excel_green": "أخضر Excel",
        "preset_royal": "أزرق Microsoft",
        "preset_emerald": "أخضر Excel",
        "preset_sapphire": "أزرق Microsoft",
        "preset_graphite": "رمادي محايد",
        "settings_language": "لغة الواجهة والاتجاه",
        "settings_lang_ar": "العربية (RTL)",
        "settings_lang_en": "English (LTR)",
        "settings_fullscreen": "وضع ملء الشاشة (F11 / Esc)",
        "btn_fullscreen": "ملء الشاشة",
        "btn_exit_fullscreen": "إلغاء ملء الشاشة",
        "settings_motion": "الاستجابة والانتقالات الدقيقة",
        "settings_breathing_toggle": "سلاسة واجهة العمل",
        "motion_90fps": "سريع ودقيق",
        "motion_60fps": "متوازن",
        "motion_off": "إيقاف الانتقالات",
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
        "onb_step3_sub": "اختر بين مظهر Office الأبيض الفاتح أو Excel الرمادي الداكن",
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
        "accounts_hub_title": "تسجيل الدخول",
        "accounts_hub_sub": "اختر حسابك وأدخل كلمة السر للمتابعة",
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
        "search_dash_placeholder": "Quick search by Serial, C12 Voucher, or Designation (Ctrl+F)...",
        "search_serial_placeholder": "Search Serial, Designation, or C12 (Ctrl+F)...",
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
        "btn_export_pdf": "PDF",
        "btn_print_a4": "Print A4",
        "btn_backup_db": "Backup",
        "btn_restore_db": "Restore DB",
        "cmd_add": "+ Add",
        "cmd_edit": "Edit",
        "cmd_delete": "Delete",
        "cmd_history": "History",
        "cmd_import_json": "Import JSON",
        "cmd_export_excel": "Export Excel",
        "cmd_export_csv": "Export CSV",
        "cmd_export_pdf": "PDF",
        "cmd_print_a4": "Print A4",
        "cmd_backup_db": "Backup",
        "cmd_restore_db": "Restore",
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
        "status_bar_state": "Status: Connected Locally",
        "status_bar_disconnected": "Status: Disconnected",
        "status_bar_path": "Path",
        "status_bar_records": "Records",
        "status_bar_version": "Version",
        "settings_appearance": "Appearance, Language & Display",
        "settings_theme": "Office Theme",
        "settings_theme_dark": "Excel Dark Gray",
        "settings_theme_light": "Office Light (White)",
        "settings_preset": "Primary Accent Color",
        "preset_fluent_blue": "Microsoft Blue",
        "preset_excel_green": "Excel Green",
        "preset_royal": "Microsoft Blue",
        "preset_emerald": "Excel Green",
        "preset_sapphire": "Microsoft Blue",
        "preset_graphite": "Neutral Slate",
        "settings_language": "Interface Language & Direction",
        "settings_lang_ar": "العربية (RTL)",
        "settings_lang_en": "English (LTR)",
        "settings_fullscreen": "Fullscreen Window (F11 / Esc)",
        "btn_fullscreen": "Fullscreen",
        "btn_exit_fullscreen": "Exit Fullscreen",
        "settings_motion": "Fluent Micro-Transitions",
        "settings_breathing_toggle": "UI Transitions",
        "motion_90fps": "Crisp & Smooth",
        "motion_60fps": "Balanced",
        "motion_off": "Transitions Off",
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
        "onb_step3_sub": "Select Office White Light Mode or Excel Dark Gray",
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
        "accounts_hub_title": "Sign in",
        "accounts_hub_sub": "Select your account and enter your password to continue",
        "unlock_title": "Sign in required",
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
