"""JSON import (Arabic/English keys + device_type, validation, duplicate policy) and Excel/CSV/PDF/A4 Print export."""

from __future__ import annotations

import csv
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Dict, List, Literal, Optional

from .config import DEFAULT_DEVICE_TYPE, has_arabic, normalize_device_type
from .database import DatabaseManager

DuplicatePolicy = Literal["skip", "update"]

# Support both English and Arabic keys cleanly (including optional Arabic Hamza/Lam variations)
FIELD_KEY_ALIASES: Dict[str, List[str]] = {
    "serial_number": ["serial_number", "الرقم التسلسلي", "serial", "sn"],
    "designation": ["designation", "التعيين", "name", "description"],
    "device_type": ["device_type", "صنف الجهاز", "category", "type"],
    "beneficiary": ["beneficiary", "المستفيد"],
    "supplier": ["supplier", "المزود", "vendor"],
    "status": ["status", "الحالة"],
    "receipt_date": ["receipt_date", "تاريخ الاستلام", "date"],
    "c12_voucher_no": [
        "c12_voucher_no",
        "رقم سند ال C12",
        "رقم سند الـ C12",
        "رقم سند C12",
        "c12",
    ],
}


@dataclass
class ImportSummary:
    imported: int = 0
    updated: int = 0
    skipped: int = 0
    invalid: int = 0
    total_rows: int = 0


def _extract_field(obj: Dict[str, Any], canonical_key: str) -> str:
    """Extract string value matching any English or Arabic alias, ignoring id/الرقم."""
    aliases = FIELD_KEY_ALIASES[canonical_key]
    for alias in aliases:
        if alias in obj and obj[alias] is not None:
            return str(obj[alias]).strip()
    lowered = {str(k).strip().lower(): v for k, v in obj.items()}
    for alias in aliases:
        val = lowered.get(alias.lower())
        if val is not None:
            return str(val).strip()
    return ""


def parse_json_asset_file(json_path: Path) -> List[Any]:
    """Load and validate that the JSON root structure is an array of records."""
    with open(json_path, "r", encoding="utf-8-sig") as handle:
        data = json.load(handle)
    if not isinstance(data, list):
        raise ValueError("JSON root must be an array ([...]) of asset objects.")
    return data


def import_assets_from_json(
    db: DatabaseManager,
    json_path: Path,
    duplicate_resolver: Optional[Callable[[int, List[str]], Optional[DuplicatePolicy]]] = None,
) -> ImportSummary:
    """
    Import assets from a JSON array file.

    - Supports English & Arabic field keys including `device_type` / `صنف الجهاز` and `رقم سند ال C12` / `رقم سند الـ C12`.
    - Ignores incoming `id` / `الرقم` so SQLite assigns `id` via AUTOINCREMENT.
    - Requires non-empty `serial_number`, `designation`, and `status`.
    - Prompts via `duplicate_resolver(dup_count, sample_serials)` when existing serials exist.
    """
    raw_items = parse_json_asset_file(json_path)
    summary = ImportSummary(total_rows=len(raw_items))

    valid_records: List[Dict[str, str]] = []
    seen_in_file: set[str] = set()

    for item in raw_items:
        if not isinstance(item, dict):
            summary.invalid += 1
            continue

        # Explicitly ignore incoming `id` / `الرقم`
        serial_number = _extract_field(item, "serial_number")
        designation = _extract_field(item, "designation")
        raw_status = _extract_field(item, "status")

        if not serial_number or not designation or not raw_status:
            summary.invalid += 1
            continue

        # Deduplicate repeated serial numbers within the same JSON file
        if serial_number in seen_in_file:
            summary.skipped += 1
            continue
        seen_in_file.add(serial_number)

        raw_dtype = _extract_field(item, "device_type")
        valid_records.append(
            {
                "serial_number": serial_number,
                "designation": designation,
                "device_type": normalize_device_type(raw_dtype or DEFAULT_DEVICE_TYPE),
                "beneficiary": _extract_field(item, "beneficiary"),
                "supplier": _extract_field(item, "supplier"),
                "status": db.normalize_status(raw_status),
                "receipt_date": _extract_field(item, "receipt_date"),
                "c12_voucher_no": _extract_field(item, "c12_voucher_no"),
            }
        )

    existing_serials = db.get_existing_serials()
    duplicates = [rec for rec in valid_records if rec["serial_number"] in existing_serials]

    policy: DuplicatePolicy = "skip"
    if duplicates:
        if duplicate_resolver is not None:
            chosen = duplicate_resolver(
                len(duplicates),
                [d["serial_number"] for d in duplicates[:5]],
            )
            if chosen is None:
                summary.skipped += len(valid_records)
                return summary
            policy = chosen

    for rec in valid_records:
        serial = rec["serial_number"]
        if serial in existing_serials:
            if policy == "update":
                db.update_asset_by_serial(
                    serial_number=serial,
                    designation=rec["designation"],
                    beneficiary=rec["beneficiary"],
                    supplier=rec["supplier"],
                    status=rec["status"],
                    receipt_date=rec["receipt_date"],
                    c12_voucher_no=rec["c12_voucher_no"],
                    device_type=rec["device_type"],
                )
                summary.updated += 1
            else:
                summary.skipped += 1
        else:
            db.create_asset(
                serial_number=serial,
                designation=rec["designation"],
                beneficiary=rec["beneficiary"],
                supplier=rec["supplier"],
                status=rec["status"],
                receipt_date=rec["receipt_date"],
                c12_voucher_no=rec["c12_voucher_no"],
                device_type=rec["device_type"],
            )
            existing_serials.add(serial)
            summary.imported += 1

    return summary


EXPORT_HEADERS_AR = [
    "الرقم",
    "الرقم التسلسلي",
    "التعيين",
    "صنف الجهاز",
    "المستفيد",
    "المزود",
    "الحالة",
    "تاريخ الاستلام",
    "رقم سند ال C12",
]

EXPORT_HEADERS_EN = [
    "ID",
    "Serial Number",
    "Designation",
    "Device Type",
    "Beneficiary",
    "Supplier",
    "Status",
    "Receipt Date",
    "C12 Voucher No",
]


def _asset_row_values(row: Dict[str, Any], dash_empty: bool = False) -> List[Any]:
    empty = "—" if dash_empty else ""
    return [
        row.get("id", ""),
        row.get("serial_number", ""),
        row.get("designation", ""),
        row.get("device_type", DEFAULT_DEVICE_TYPE) or DEFAULT_DEVICE_TYPE,
        row.get("beneficiary", "") or empty,
        row.get("supplier", "") or empty,
        row.get("status", ""),
        row.get("receipt_date", "") or empty,
        row.get("c12_voucher_no", "") or empty,
    ]


def export_assets_to_csv(assets: List[Dict[str, Any]], output_path: Path) -> Path:
    """Export assets (all 9 columns) to UTF-8 BOM CSV so Windows Excel opens Arabic cleanly."""
    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    with open(out, "w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(EXPORT_HEADERS_AR)
        for row in assets:
            writer.writerow(_asset_row_values(row, dash_empty=False))
    return out


def export_assets_to_excel(assets: List[Dict[str, Any]], output_path: Path) -> Path:
    """Export assets to a styled .xlsx workbook using Calibri (Arabic) and Times New Roman (Latin)."""
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)

    wb = Workbook()
    ws = wb.active
    ws.title = "IT Assets"
    ws.views.sheetView[0].rightToLeft = True

    header_fill = PatternFill(start_color="2563EB", end_color="2563EB", fill_type="solid")
    header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    body_font_ar = Font(name="Calibri", size=11, color="0F172A")
    body_font_en = Font(name="Times New Roman", size=11, color="0F172A")
    alt_fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")

    ws.append(EXPORT_HEADERS_AR)
    for col_idx in range(1, len(EXPORT_HEADERS_AR) + 1):
        cell = ws.cell(row=1, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 26

    for idx, row in enumerate(assets, start=2):
        values = _asset_row_values(row, dash_empty=False)
        ws.append(values)
        for col_idx, val in enumerate(values, start=1):
            cell = ws.cell(row=idx, column=col_idx)
            cell.font = body_font_ar if has_arabic(str(val)) else body_font_en
            cell.alignment = Alignment(horizontal="center", vertical="center")
            if idx % 2 == 1:
                cell.fill = alt_fill

    for col_idx, header in enumerate(EXPORT_HEADERS_AR, start=1):
        max_len = len(header)
        for row_idx in range(2, len(assets) + 2):
            val = ws.cell(row=row_idx, column=col_idx).value
            if val is not None:
                max_len = max(max_len, len(str(val)))
        ws.column_dimensions[get_column_letter(col_idx)].width = min(max_len + 6, 42)

    ws.freeze_panes = "A2"
    wb.save(str(out))
    return out


def _find_ttf_font(prefer: str = "calibri") -> Optional[str]:
    """Locate Calibri, Times New Roman, or fallback TrueType fonts on Windows/Linux."""
    if prefer == "times":
        candidates = [
            r"C:\Windows\Fonts\times.ttf",
            r"C:\Windows\Fonts\calibri.ttf",
            r"C:\Windows\Fonts\tahoma.ttf",
            r"C:\Windows\Fonts\arial.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        ]
    else:
        candidates = [
            r"C:\Windows\Fonts\calibri.ttf",
            r"C:\Windows\Fonts\tahoma.ttf",
            r"C:\Windows\Fonts\arial.ttf",
            r"C:\Windows\Fonts\segoeui.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        ]
    for path_str in candidates:
        if Path(path_str).exists():
            return path_str
    return None


def _shape_rtl_text(text: Any) -> str:
    """Reshape and reorder Arabic text for ReportLab PDF rendering."""
    raw = str(text or "")
    if not raw:
        return ""
    if not has_arabic(raw):
        return raw
    try:
        import arabic_reshaper
        from bidi.algorithm import get_display

        reshaped = arabic_reshaper.reshape(raw)
        return str(get_display(reshaped))
    except Exception:
        return raw


def export_assets_to_pdf(
    assets: List[Dict[str, Any]],
    output_path: Path,
    lang: str = "ar",
    filter_summary: str = "",
) -> Path:
    """Export all 9 asset columns to an A4 Landscape PDF using Calibri (AR) & Times New Roman (EN)."""
    from datetime import datetime
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)

    ar_font_name = "Helvetica"
    en_font_name = "Times-Roman"

    ar_ttf = _find_ttf_font("calibri")
    if ar_ttf:
        try:
            pdfmetrics.registerFont(TTFont("SNSICalibri", ar_ttf))
            ar_font_name = "SNSICalibri"
        except Exception:
            pass

    en_ttf = _find_ttf_font("times")
    if en_ttf:
        try:
            pdfmetrics.registerFont(TTFont("SNSITimes", en_ttf))
            en_font_name = "SNSITimes"
        except Exception:
            en_font_name = ar_font_name

    is_ar = lang == "ar"
    primary_font = ar_font_name if is_ar else en_font_name

    page_size = landscape(A4)
    doc = SimpleDocTemplate(
        str(out),
        pagesize=page_size,
        leftMargin=10 * mm,
        rightMargin=10 * mm,
        topMargin=12 * mm,
        bottomMargin=12 * mm,
        title="SNSI Manager - IT Assets A4 Landscape",
    )

    title_style = ParagraphStyle(
        "SNSITitle",
        fontName=primary_font,
        fontSize=15,
        leading=20,
        alignment=2 if is_ar else 0,
        textColor=colors.HexColor("#0F172A"),
    )
    meta_style = ParagraphStyle(
        "SNSIMeta",
        fontName=primary_font,
        fontSize=9,
        leading=13,
        alignment=2 if is_ar else 0,
        textColor=colors.HexColor("#64748B"),
    )
    cell_ar_style = ParagraphStyle(
        "SNSICellAR",
        fontName=ar_font_name,
        fontSize=8.5,
        leading=11,
        alignment=1,
        textColor=colors.HexColor("#0F172A"),
    )
    cell_en_style = ParagraphStyle(
        "SNSICellEN",
        fontName=en_font_name,
        fontSize=8.5,
        leading=11,
        alignment=1,
        textColor=colors.HexColor("#0F172A"),
    )
    header_cell_style = ParagraphStyle(
        "SNSIHeaderCell",
        fontName=primary_font,
        fontSize=8.5,
        leading=11,
        alignment=1,
        textColor=colors.white,
    )

    title_raw = (
        "SNSI Manager — قائمة جرد عتاد تقنية المعلومات"
        if is_ar
        else "SNSI Manager — IT Assets Inventory Registry"
    )
    stamp = datetime.now().strftime("%Y-%m-%d %H:%M")
    meta_raw = (
        f"تاريخ الطباعة: {stamp} | إجمالي السجلات: {len(assets)}"
        if is_ar
        else f"Generated: {stamp} | Total Assets: {len(assets)}"
    )
    if filter_summary.strip():
        meta_raw += f" | {filter_summary.strip()}"

    elements: List[Any] = [
        Paragraph(_shape_rtl_text(title_raw), title_style),
        Spacer(1, 2 * mm),
        Paragraph(_shape_rtl_text(meta_raw), meta_style),
        Spacer(1, 4 * mm),
    ]

    cols_order = list(range(9))
    if is_ar:
        cols_order = list(reversed(cols_order))

    raw_headers = EXPORT_HEADERS_AR if is_ar else EXPORT_HEADERS_EN
    table_rows: List[List[Any]] = [
        [Paragraph(_shape_rtl_text(raw_headers[i]), header_cell_style) for i in cols_order]
    ]

    for row in assets:
        vals = [str(v) for v in _asset_row_values(row, dash_empty=True)]
        table_rows.append(
            [
                Paragraph(
                    _shape_rtl_text(vals[i]),
                    cell_ar_style if has_arabic(vals[i]) else cell_en_style,
                )
                for i in cols_order
            ]
        )

    # Usable width on A4 Landscape (297mm - 20mm margins = 277mm)
    base_widths_mm = [14, 33, 46, 28, 35, 32, 30, 27, 32]
    col_widths = [base_widths_mm[i] * mm for i in cols_order]

    tbl = Table(table_rows, colWidths=col_widths, repeatRows=1)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#2563EB")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#E5E7EB")),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 3),
                ("RIGHTPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    elements.append(tbl)
    doc.build(elements)
    return out


def export_assets_to_printable_html(
    assets: List[Dict[str, Any]],
    output_path: Path,
    lang: str = "ar",
    filter_summary: str = "",
) -> Path:
    """Create a standalone A4 Landscape print-ready HTML sheet using Calibri & Times New Roman."""
    import html as html_lib
    from datetime import datetime

    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    is_ar = lang == "ar"
    direction = "rtl" if is_ar else "ltr"
    headers = EXPORT_HEADERS_AR if is_ar else EXPORT_HEADERS_EN
    title = (
        "SNSI Manager — قائمة العتاد (A4 ورقة عريضة)"
        if is_ar
        else "SNSI Manager — IT Assets List (A4 Landscape)"
    )
    stamp = datetime.now().strftime("%Y-%m-%d %H:%M")

    def render_cell(val: Any) -> str:
        txt = str(val or "—")
        cls = "ar-cell" if has_arabic(txt) else "en-cell"
        return f"<td class='{cls}'>{html_lib.escape(txt)}</td>"

    rows_html = "\n".join(
        "<tr>" + "".join(render_cell(val) for val in _asset_row_values(r, dash_empty=True)) + "</tr>"
        for r in assets
    )

    body_font = "'Calibri', sans-serif" if is_ar else "'Times New Roman', serif"
    doc_html = f"""<!doctype html>
<html lang="{lang}" dir="{direction}">
<head>
<meta charset="utf-8" />
<title>{html_lib.escape(title)}</title>
<style>
  @page {{ size: A4 landscape; margin: 12mm; }}
  body {{ font-family: {body_font}; color: #0F172A; margin: 0; padding: 14px; background: #FFFFFF; }}
  .ar-cell {{ font-family: 'Calibri', sans-serif; }}
  .en-cell {{ font-family: 'Times New Roman', serif; }}
  .head {{ display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #2563EB; padding-bottom: 8px; margin-bottom: 12px; }}
  h1 {{ font-size: 18px; margin: 0; color: #0F172A; }}
  .meta {{ font-size: 12px; color: #64748B; }}
  table {{ width: 100%; border-collapse: collapse; font-size: 11px; }}
  th {{ background: #2563EB; color: #FFFFFF; padding: 7px 6px; border: 1px solid #2563EB; text-align: start; font-family: {body_font}; }}
  td {{ padding: 6px; border: 1px solid #E5E7EB; }}
  tr:nth-child(even) td {{ background: #F8FAFC; }}
  @media print {{ .no-print {{ display: none; }} body {{ padding: 0; }} }}
</style>
</head>
<body onload="window.print()">
  <div class="head">
    <h1>{html_lib.escape(title)}</h1>
    <div class="meta">{html_lib.escape(stamp)} | {len(assets)} {html_lib.escape(filter_summary)}</div>
  </div>
  <table>
    <thead><tr>{''.join(f'<th>{html_lib.escape(h)}</th>' for h in headers)}</tr></thead>
    <tbody>{rows_html}</tbody>
  </table>
</body>
</html>"""
    out.write_text(doc_html, encoding="utf-8")
    return out


def print_assets_a4_landscape(
    assets: List[Dict[str, Any]],
    lang: str = "ar",
    filter_summary: str = "",
) -> Path:
    """Generate an A4 Landscape document and send it to the system printer (or print dialog)."""
    import os
    import tempfile
    import webbrowser
    from datetime import datetime

    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    tmp_dir = Path(tempfile.gettempdir()) / "snsi_prints"
    tmp_dir.mkdir(parents=True, exist_ok=True)

    pdf_path = tmp_dir / f"it_assets_a4_{stamp}.pdf"
    try:
        export_assets_to_pdf(assets, pdf_path, lang=lang, filter_summary=filter_summary)
        if os.name == "nt":
            try:
                os.startfile(str(pdf_path), "print")  # type: ignore[attr-defined]
            except OSError:
                os.startfile(str(pdf_path))  # type: ignore[attr-defined]
        else:
            webbrowser.open(pdf_path.as_uri())
        return pdf_path
    except ImportError:
        html_path = tmp_dir / f"it_assets_a4_{stamp}.html"
        export_assets_to_printable_html(assets, html_path, lang=lang, filter_summary=filter_summary)
        if os.name == "nt":
            os.startfile(str(html_path))  # type: ignore[attr-defined]
        else:
            webbrowser.open(html_path.as_uri())
        return html_path
