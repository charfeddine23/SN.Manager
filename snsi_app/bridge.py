"""Thread-safe PyWebView JS <-> Python bridge connecting the React Fluent UI directly to SQLite."""

from __future__ import annotations

import threading
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

from .config import (
    APP_NAME,
    APP_VERSION,
    DEFAULT_DEVICE_TYPE,
    DEVICE_TYPES,
    normalize_device_type,
)
from .database import DEFAULT_ADMIN_USERNAME, MAX_ACCOUNTS, DatabaseManager
from .importers_exporters import (
    DuplicatePolicy,
    _extract_field,
    export_assets_to_csv,
    export_assets_to_excel,
    export_assets_to_pdf,
    parse_json_asset_file,
    print_assets_a4_landscape,
)


def _ok(data: Any = None) -> Dict[str, Any]:
    return {"ok": True, "data": data}


def _err(exc: Exception | str) -> Dict[str, Any]:
    return {"ok": False, "error": str(exc)}


def _open_file_dialog(
    window: Any,
    dialog_mode: str,
    file_types: tuple[str, ...] = (),
    save_filename: str = "",
) -> Optional[str]:
    """Open a native PyWebView file/folder dialog compatible across pywebview 4.x / 5.x / 6.x."""
    if window is None:
        return None
    try:
        import webview  # type: ignore[import-not-found]

        file_dialog_enum = getattr(webview, "FileDialog", None)
        if file_dialog_enum is not None:
            mode_map = {
                "open": file_dialog_enum.OPEN,
                "save": file_dialog_enum.SAVE,
                "folder": file_dialog_enum.FOLDER,
            }
            dlg_type = mode_map[dialog_mode]
        else:
            legacy_map = {
                "open": getattr(webview, "OPEN_DIALOG"),
                "save": getattr(webview, "SAVE_DIALOG"),
                "folder": getattr(webview, "FOLDER_DIALOG"),
            }
            dlg_type = legacy_map[dialog_mode]

        kwargs: Dict[str, Any] = {"allow_multiple": False}
        if file_types and dialog_mode in ("open", "save"):
            kwargs["file_types"] = file_types
        if save_filename and dialog_mode == "save":
            kwargs["save_filename"] = save_filename

        result = window.create_file_dialog(dlg_type, **kwargs)
    except Exception:
        return None

    if not result:
        return None
    if isinstance(result, (list, tuple)):
        return str(result[0]) if result else None
    return str(result)


class SNSIDesktopBridge:
    """Exposed to JavaScript as ``window.pywebview.api`` inside the WebView2 desktop shell."""

    def __init__(self, db_path: Optional[Path] = None) -> None:
        self._lock = threading.RLock()
        self._db = DatabaseManager(db_path=db_path)
        self._window: Any = None
        self._authenticated = False
        self._is_fullscreen = False
        self._staged_import: Optional[Dict[str, Any]] = None

    def attach_window(self, window: Any) -> None:
        self._window = window

    def close(self) -> None:
        with self._lock:
            self._db.close()

    # ------------------------------------------------------------------
    # Internal Helpers
    # ------------------------------------------------------------------
    def _serialize_account(self, raw: Dict[str, Any]) -> Dict[str, Any]:
        preset = str(raw.get("theme_preset") or "fluent_blue")
        # Normalize legacy theme preset names gracefully
        if preset == "sapphire":
            preset = "fluent_blue"
        elif preset == "emerald":
            preset = "excel_green"
        raw_lang = str(raw.get("language") or "ar")
        lang = raw_lang if raw_lang in ("ar", "en", "fr") else "ar"
        return {
            "id": str(raw["id"]),
            "firstName": str(raw.get("first_name") or ""),
            "lastName": str(raw.get("last_name") or ""),
            "username": str(raw.get("username") or ""),
            "role": str(raw.get("role") or ""),
            "avatarUrl": str(raw.get("avatar_data") or "preset:sapphire"),
            "language": lang,
            "theme": "dark" if raw.get("theme") == "dark" else "light",
            "preset": preset if preset in ("fluent_blue", "excel_green") else "fluent_blue",
            "breathingEnabled": bool(raw.get("breathing_enabled", 1)),
            "createdAt": str(raw.get("created_at") or ""),
            "assetCount": int(raw.get("asset_count") or 0),
        }

    def _query_filtered_assets(self, filters: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
        f = filters or {}
        return self._db.list_assets(
            serial_query=str(f.get("serial_query") or ""),
            c12_query=str(f.get("c12_query") or ""),
            status_filter=str(f.get("status_filter") or ""),
            beneficiary_filter=str(f.get("beneficiary_filter") or ""),
            designation_filter=str(f.get("designation_filter") or ""),
            supplier_filter=str(f.get("supplier_filter") or ""),
            device_type_filter=str(f.get("device_type_filter") or ""),
            quick_search=str(f.get("quick_search") or ""),
        )

    def _require_auth(self) -> None:
        if not self._authenticated:
            raise PermissionError("يرجى تسجيل الدخول أولاً.")

    def _safe(self, fn: Callable[[], Any]) -> Dict[str, Any]:
        with self._lock:
            try:
                return _ok(fn())
            except Exception as exc:
                return _err(exc)

    def _workspace_snapshot(self) -> Dict[str, Any]:
        return {
            "kpis": self._db.get_kpis(),
            "assets": self._db.list_assets(),
            "beneficiaries": self._db.list_beneficiaries(),
            "suppliers": self._db.list_suppliers(),
            "maintenance_logs": self._db.list_maintenance_logs(),
            "filter_options": self._db.get_filter_options(),
        }

    def _mutate_and_backup(self) -> Dict[str, Any]:
        auto_res = self._db.perform_auto_backup()
        return {
            "workspace": self._workspace_snapshot(),
            "backup_meta": {
                "last_backup_at": auto_res.get("last_backup_at") or self._db.get_setting("last_backup_at", ""),
                "last_backup_path": auto_res.get("last_backup_path") or self._db.get_setting("last_backup_path", ""),
                "auto_backup_error": auto_res.get("error") if not auto_res.get("ok") else "",
            },
        }

    # ------------------------------------------------------------------
    # Bootstrap & Window Controls
    # ------------------------------------------------------------------
    def get_bootstrap(self) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            raw_accounts = self._db.list_user_accounts()
            accounts = [self._serialize_account(a) for a in raw_accounts]
            workspace = None
            active_id: Optional[str] = None
            if raw_accounts:
                target_aid = self._db.active_account_id
                valid_ids = {int(a["id"]) for a in raw_accounts}
                if target_aid not in valid_ids:
                    target_aid = int(raw_accounts[0]["id"])
                self._db.set_active_account(target_aid)
                self._authenticated = True
                active_id = str(target_aid)
                workspace = self._workspace_snapshot()
            return {
                "app_name": APP_NAME,
                "version": APP_VERSION,
                "db_path": str(self._db.db_path),
                "is_connected": self._db.is_connected(),
                "is_fallback": self._db.is_fallback,
                "resolution_note": self._db.resolution_note,
                "max_accounts": MAX_ACCOUNTS,
                "device_types": DEVICE_TYPES,
                "accounts": accounts,
                "active_account_id": active_id,
                "workspace": workspace,
                "has_default_admin_notice": self._db.has_default_admin_notice(),
                "default_admin_username": DEFAULT_ADMIN_USERNAME,
                "is_fullscreen": self._is_fullscreen,
                "settings": self._db.get_all_app_settings(),
            }

        return self._safe(_run)

    def toggle_fullscreen(self) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            if self._window is not None:
                self._window.toggle_fullscreen()
            self._is_fullscreen = not self._is_fullscreen
            return {"is_fullscreen": self._is_fullscreen}

        return self._safe(_run)

    def set_fullscreen(self, enabled: bool) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            target = bool(enabled)
            if self._window is not None and target != self._is_fullscreen:
                self._window.toggle_fullscreen()
            self._is_fullscreen = target
            return {"is_fullscreen": self._is_fullscreen}

        return self._safe(_run)

    def get_fullscreen(self) -> Dict[str, Any]:
        return _ok({"is_fullscreen": self._is_fullscreen})

    # ------------------------------------------------------------------
    # Accounts & Authentication (Mandatory Login, Max 4)
    # ------------------------------------------------------------------
    def list_accounts(self) -> Dict[str, Any]:
        return self._safe(lambda: [self._serialize_account(a) for a in self._db.list_user_accounts()])

    def unlock_account(self, account_id: str, password: str) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            aid = int(account_id)
            if not self._db.verify_account_password(aid, str(password or "")):
                raise ValueError("كلمة المرور غير صحيحة.")
            self._db.set_active_account(aid)
            self._authenticated = True
            user = self._db.get_user_by_id(aid)
            if not user:
                raise ValueError("الحساب غير موجود.")
            return {
                "account": self._serialize_account(user),
                "workspace": self._workspace_snapshot(),
                "has_default_admin_notice": self._db.has_default_admin_notice(),
            }

        return self._safe(_run)

    def lock_session(self) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._authenticated = False
            self._staged_import = None
            return {"locked": True}

        return self._safe(_run)

    def create_account(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            aid = self._db.create_user_account(
                first_name=str(payload.get("firstName") or ""),
                last_name=str(payload.get("lastName") or ""),
                username=str(payload.get("username") or ""),
                password=str(payload.get("password") or ""),
                role=str(payload.get("role") or ""),
                avatar_data=str(payload.get("avatarUrl") or "preset:sapphire"),
                language=str(payload.get("language") or "ar"),
                theme=str(payload.get("theme") or "light"),
                theme_preset=str(payload.get("preset") or "fluent_blue"),
            )
            self._db.set_active_account(aid)
            self._authenticated = True
            user = self._db.get_user_by_id(aid)
            if not user:
                raise RuntimeError("Failed to read created account.")
            return {
                "account": self._serialize_account(user),
                "accounts": [self._serialize_account(a) for a in self._db.list_user_accounts()],
                "workspace": self._workspace_snapshot(),
            }

        return self._safe(_run)

    def update_profile(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            aid = self._db.active_account_id
            self._db.update_user_profile(
                account_id=aid,
                first_name=str(payload.get("firstName") or ""),
                last_name=str(payload.get("lastName") or ""),
                role=str(payload.get("role") or ""),
                avatar_data=str(payload.get("avatarUrl") or "preset:sapphire"),
            )
            user = self._db.get_user_by_id(aid)
            return {
                "account": self._serialize_account(user) if user else None,
                "accounts": [self._serialize_account(a) for a in self._db.list_user_accounts()],
            }

        return self._safe(_run)

    def change_password(self, current_password: str, new_password: str) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            self._db.change_user_password(
                account_id=self._db.active_account_id,
                current_password=str(current_password or ""),
                new_password=str(new_password or ""),
            )
            return {"has_default_admin_notice": self._db.has_default_admin_notice()}

        return self._safe(_run)

    def update_preferences(self, prefs: Dict[str, Any]) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            aid = self._db.active_account_id
            self._db.update_account_preferences(
                account_id=aid,
                language=prefs.get("language"),
                theme=prefs.get("theme"),
                theme_preset=prefs.get("preset"),
                breathing_enabled=prefs.get("breathingEnabled"),
            )
            if "sidebarOpen" in prefs and prefs.get("sidebarOpen") is not None:
                self._db.set_setting("sidebar_open", "1" if prefs.get("sidebarOpen") else "0")
            user = self._db.get_user_by_id(aid)
            return {
                "account": self._serialize_account(user) if user else None,
                "settings": self._db.get_all_app_settings(),
            }

        return self._safe(_run)

    def delete_account(self, account_id: str) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            aid = int(account_id)
            if self._authenticated and aid == self._db.active_account_id:
                self._authenticated = False
            self._db.delete_user_account(aid)
            return {
                "accounts": [self._serialize_account(a) for a in self._db.list_user_accounts()],
                "has_default_admin_notice": self._db.has_default_admin_notice(),
            }

        return self._safe(_run)

    # ------------------------------------------------------------------
    # Workspace Snapshot & CRUD
    # ------------------------------------------------------------------
    def get_workspace_data(self) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            return self._workspace_snapshot()

        return self._safe(_run)

    def create_asset(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            asset_id = self._db.create_asset(
                serial_number=str(payload.get("serial_number") or ""),
                designation=str(payload.get("designation") or ""),
                beneficiary=str(payload.get("beneficiary") or ""),
                supplier=str(payload.get("supplier") or ""),
                status=str(payload.get("status") or ""),
                receipt_date=str(payload.get("receipt_date") or ""),
                c12_voucher_no=str(payload.get("c12_voucher_no") or ""),
                device_type=str(payload.get("device_type") or DEFAULT_DEVICE_TYPE),
            )
            return {"id": asset_id, **self._mutate_and_backup()}

        return self._safe(_run)

    def update_asset(self, asset_id: int, payload: Dict[str, Any]) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            self._db.update_asset(
                asset_id=int(asset_id),
                serial_number=str(payload.get("serial_number") or ""),
                designation=str(payload.get("designation") or ""),
                beneficiary=str(payload.get("beneficiary") or ""),
                supplier=str(payload.get("supplier") or ""),
                status=str(payload.get("status") or ""),
                receipt_date=str(payload.get("receipt_date") or ""),
                c12_voucher_no=str(payload.get("c12_voucher_no") or ""),
                device_type=str(payload.get("device_type") or DEFAULT_DEVICE_TYPE),
            )
            return self._mutate_and_backup()

        return self._safe(_run)

    def delete_asset(self, asset_id: int) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            self._db.delete_asset(int(asset_id))
            return self._mutate_and_backup()

        return self._safe(_run)

    def get_asset_history(self, asset_id: int) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            return self._db.get_asset_history(int(asset_id))

        return self._safe(_run)

    def create_beneficiary(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            bid = self._db.create_beneficiary(
                name=str(payload.get("name") or ""),
                department=str(payload.get("department") or ""),
                phone=str(payload.get("phone") or ""),
                notes=str(payload.get("notes") or ""),
            )
            return {"id": bid, **self._mutate_and_backup()}

        return self._safe(_run)

    def update_beneficiary(self, beneficiary_id: int, payload: Dict[str, Any]) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            self._db.update_beneficiary(
                beneficiary_id=int(beneficiary_id),
                name=str(payload.get("name") or ""),
                department=str(payload.get("department") or ""),
                phone=str(payload.get("phone") or ""),
                notes=str(payload.get("notes") or ""),
            )
            return self._mutate_and_backup()

        return self._safe(_run)

    def delete_beneficiary(self, beneficiary_id: int) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            self._db.delete_beneficiary(int(beneficiary_id))
            return self._mutate_and_backup()

        return self._safe(_run)

    def create_supplier(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            sid = self._db.create_supplier(
                name=str(payload.get("name") or ""),
                contact_info=str(payload.get("contact_info") or ""),
                phone=str(payload.get("phone") or ""),
                notes=str(payload.get("notes") or ""),
            )
            return {"id": sid, **self._mutate_and_backup()}

        return self._safe(_run)

    def update_supplier(self, supplier_id: int, payload: Dict[str, Any]) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            self._db.update_supplier(
                supplier_id=int(supplier_id),
                name=str(payload.get("name") or ""),
                contact_info=str(payload.get("contact_info") or ""),
                phone=str(payload.get("phone") or ""),
                notes=str(payload.get("notes") or ""),
            )
            return self._mutate_and_backup()

        return self._safe(_run)

    def delete_supplier(self, supplier_id: int) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            self._db.delete_supplier(int(supplier_id))
            return self._mutate_and_backup()

        return self._safe(_run)

    def open_maintenance_ticket(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            tid = self._db.open_maintenance_ticket(
                asset_id=int(payload.get("asset_id") or 0),
                issue_date=str(payload.get("issue_date") or ""),
                description=str(payload.get("description") or ""),
                action_taken=str(payload.get("action_taken") or ""),
                cost=float(payload.get("cost") or 0.0),
            )
            return {"id": tid, **self._mutate_and_backup()}

        return self._safe(_run)

    def resolve_maintenance_ticket(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            restored = self._db.resolve_maintenance_ticket(
                ticket_id=int(payload.get("ticket_id") or 0),
                action_taken=str(payload.get("action_taken") or ""),
                cost=float(payload.get("cost") or 0.0),
            )
            return {"restored_status": restored, **self._mutate_and_backup()}

        return self._safe(_run)

    # ------------------------------------------------------------------
    # Import / Export / Print / Backup / Restore (Native Dialogs)
    # ------------------------------------------------------------------
    def _stage_json_from_path(self, path_str: str) -> Dict[str, Any]:
        raw_items = parse_json_asset_file(Path(path_str))
        valid_records: List[Dict[str, str]] = []
        seen_in_file: set[str] = set()
        invalid_count = 0
        in_file_skipped = 0

        for item in raw_items:
            if not isinstance(item, dict):
                invalid_count += 1
                continue
            serial_number = _extract_field(item, "serial_number")
            designation = _extract_field(item, "designation")
            raw_status = _extract_field(item, "status")
            if not serial_number or not designation or not raw_status:
                invalid_count += 1
                continue
            if serial_number in seen_in_file:
                in_file_skipped += 1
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
                    "status": self._db.normalize_status(raw_status),
                    "receipt_date": _extract_field(item, "receipt_date"),
                    "c12_voucher_no": _extract_field(item, "c12_voucher_no"),
                }
            )

        existing = self._db.get_existing_serials()
        duplicate_serials = [r["serial_number"] for r in valid_records if r["serial_number"] in existing]

        self._staged_import = {
            "path": path_str,
            "valid_records": valid_records,
            "invalid_count": invalid_count,
            "in_file_skipped": in_file_skipped,
            "duplicate_serials": duplicate_serials,
        }
        return {
            "cancelled": False,
            "file_name": Path(path_str).name,
            "valid_count": len(valid_records),
            "invalid_count": invalid_count,
            "in_file_skipped": in_file_skipped,
            "duplicate_serials": duplicate_serials,
        }

    def analyze_json_file(self, explicit_path: Optional[str] = None) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            path_str = explicit_path or _open_file_dialog(
                self._window,
                "open",
                file_types=("JSON Files (*.json)", "All Files (*.*)"),
            )
            if not path_str:
                return {"cancelled": True}
            return self._stage_json_from_path(path_str)

        return self._safe(_run)

    def apply_json_import(self, policy: str = "skip") -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            if not self._staged_import:
                raise ValueError("لا يوجد ملف استيراد جاهز.")
            chosen: DuplicatePolicy = "update" if policy == "update" else "skip"
            staged = self._staged_import
            self._staged_import = None

            existing = self._db.get_existing_serials()
            imported = 0
            updated = 0
            skipped = int(staged["in_file_skipped"])

            for rec in staged["valid_records"]:
                serial = rec["serial_number"]
                if serial in existing:
                    if chosen == "update":
                        self._db.update_asset_by_serial(
                            serial_number=serial,
                            designation=rec["designation"],
                            beneficiary=rec["beneficiary"],
                            supplier=rec["supplier"],
                            status=rec["status"],
                            receipt_date=rec["receipt_date"],
                            c12_voucher_no=rec["c12_voucher_no"],
                            device_type=rec["device_type"],
                        )
                        updated += 1
                    else:
                        skipped += 1
                else:
                    self._db.create_asset(
                        serial_number=serial,
                        designation=rec["designation"],
                        beneficiary=rec["beneficiary"],
                        supplier=rec["supplier"],
                        status=rec["status"],
                        receipt_date=rec["receipt_date"],
                        c12_voucher_no=rec["c12_voucher_no"],
                        device_type=rec["device_type"],
                    )
                    existing.add(serial)
                    imported += 1

            return {
                "summary": {
                    "imported": imported,
                    "updated": updated,
                    "skipped": skipped,
                    "invalid": int(staged["invalid_count"]),
                },
                **self._mutate_and_backup(),
            }

        return self._safe(_run)

    def export_excel(
        self,
        filters: Optional[Dict[str, Any]] = None,
        explicit_path: Optional[str] = None,
    ) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            out_str = explicit_path or _open_file_dialog(
                self._window,
                "save",
                file_types=("Excel Workbook (*.xlsx)",),
                save_filename="it_assets_export.xlsx",
            )
            if not out_str:
                return {"cancelled": True}
            if not out_str.lower().endswith(".xlsx"):
                out_str += ".xlsx"
            assets = self._query_filtered_assets(filters)
            saved = export_assets_to_excel(assets, Path(out_str))
            return {"cancelled": False, "path": str(saved), "count": len(assets)}

        return self._safe(_run)

    def export_csv(
        self,
        filters: Optional[Dict[str, Any]] = None,
        explicit_path: Optional[str] = None,
    ) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            out_str = explicit_path or _open_file_dialog(
                self._window,
                "save",
                file_types=("CSV Files (*.csv)",),
                save_filename="it_assets_export.csv",
            )
            if not out_str:
                return {"cancelled": True}
            if not out_str.lower().endswith(".csv"):
                out_str += ".csv"
            assets = self._query_filtered_assets(filters)
            saved = export_assets_to_csv(assets, Path(out_str))
            return {"cancelled": False, "path": str(saved), "count": len(assets)}

        return self._safe(_run)

    def export_pdf(
        self,
        filters: Optional[Dict[str, Any]] = None,
        lang: str = "ar",
        filter_summary: str = "",
        explicit_path: Optional[str] = None,
    ) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            out_str = explicit_path or _open_file_dialog(
                self._window,
                "save",
                file_types=("PDF Document (*.pdf)",),
                save_filename="it_assets_a4_landscape.pdf",
            )
            if not out_str:
                return {"cancelled": True}
            if not out_str.lower().endswith(".pdf"):
                out_str += ".pdf"
            assets = self._query_filtered_assets(filters)
            saved = export_assets_to_pdf(
                assets,
                Path(out_str),
                lang=lang if lang in ("ar", "en", "fr") else "ar",
                filter_summary=filter_summary,
            )
            return {"cancelled": False, "path": str(saved), "count": len(assets)}

        return self._safe(_run)

    def print_a4(
        self,
        filters: Optional[Dict[str, Any]] = None,
        lang: str = "ar",
        filter_summary: str = "",
    ) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            assets = self._query_filtered_assets(filters)
            saved = print_assets_a4_landscape(
                assets,
                lang=lang if lang in ("ar", "en", "fr") else "ar",
                filter_summary=filter_summary,
            )
            return {"path": str(saved), "count": len(assets)}

        return self._safe(_run)

    def choose_db_dir(self) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            picked = _open_file_dialog(self._window, "folder")
            if not picked:
                return {"cancelled": True}
            target = self._db.relocate_database(picked)
            mutated = self._mutate_and_backup()
            return {
                "cancelled": False,
                "db_path": str(target),
                "settings": self._db.get_all_app_settings(),
                "backup_meta": mutated.get("backup_meta"),
            }

        return self._safe(_run)

    def set_db_dir(self, path_str: str = "") -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            target = self._db.relocate_database(str(path_str or ""))
            mutated = self._mutate_and_backup()
            return {
                "db_path": str(target),
                "settings": self._db.get_all_app_settings(),
                "backup_meta": mutated.get("backup_meta"),
            }

        return self._safe(_run)

    def open_db_dir(self) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            import os
            import subprocess
            import sys

            self._require_auth()
            target = self._db.db_path.parent
            target.mkdir(parents=True, exist_ok=True)
            if sys.platform.startswith("win"):
                os.startfile(str(target))  # type: ignore[attr-defined]
            elif sys.platform == "darwin":
                subprocess.Popen(["open", str(target)])
            else:
                subprocess.Popen(["xdg-open", str(target)])
            return {"opened": str(target)}

        return self._safe(_run)

    def choose_backup_dir(self) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            picked = _open_file_dialog(self._window, "folder")
            if not picked:
                return {"cancelled": True}
            target = self._db.set_backup_dir(picked)
            return {
                "cancelled": False,
                "backup_dir": str(target),
                "settings": self._db.get_all_app_settings(),
            }

        return self._safe(_run)

    def set_backup_dir(self, path_str: str = "") -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            target = self._db.set_backup_dir(str(path_str or ""))
            return {
                "backup_dir": str(target),
                "settings": self._db.get_all_app_settings(),
            }

        return self._safe(_run)

    def set_auto_backup_enabled(self, enabled: bool) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            self._db.set_auto_backup_enabled(bool(enabled))
            return {"settings": self._db.get_all_app_settings()}

        return self._safe(_run)

    def open_backup_dir(self) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            import os
            import subprocess
            import sys

            self._require_auth()
            target = self._db.get_backup_dir()
            target.mkdir(parents=True, exist_ok=True)
            if sys.platform.startswith("win"):
                os.startfile(str(target))  # type: ignore[attr-defined]
            elif sys.platform == "darwin":
                subprocess.Popen(["open", str(target)])
            else:
                subprocess.Popen(["xdg-open", str(target)])
            return {"opened": str(target)}

        return self._safe(_run)

    def backup_db(self, explicit_dir: Optional[str] = None, pick_folder: bool = False) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            if explicit_dir:
                target_dir = explicit_dir
            elif pick_folder:
                picked = _open_file_dialog(self._window, "folder")
                if not picked:
                    return {"cancelled": True}
                target_dir = picked
            else:
                target_dir = str(self._db.get_backup_dir())
            saved = self._db.backup_to_directory(Path(target_dir))
            return {
                "cancelled": False,
                "path": str(saved),
                "settings": self._db.get_all_app_settings(),
            }

        return self._safe(_run)

    def restore_db(self, explicit_path: Optional[str] = None) -> Dict[str, Any]:
        def _run() -> Dict[str, Any]:
            self._require_auth()
            src_str = explicit_path or _open_file_dialog(
                self._window,
                "open",
                file_types=("SQLite Database (*.db;*.sqlite;*.sqlite3)", "All Files (*.*)"),
            )
            if not src_str:
                return {"cancelled": True}
            # Preserve current backup folder & auto-backup preferences across restore
            prev_backup_dir = self._db.get_setting("backup_dir", "")
            prev_auto = self._db.get_setting("auto_backup_enabled", "1")
            self._db.restore_from_backup(Path(src_str))
            self._db.set_setting("backup_dir", prev_backup_dir)
            self._db.set_setting("auto_backup_enabled", prev_auto)
            mutated = self._mutate_and_backup()
            return {
                "cancelled": False,
                "path": src_str,
                "accounts": [self._serialize_account(a) for a in self._db.list_user_accounts()],
                "settings": self._db.get_all_app_settings(),
                **mutated,
            }

        return self._safe(_run)
