"""SQLite3 database layer for SNSI Manager with Drive C storage, salted auth, device categories, and zero sample rows."""

from __future__ import annotations

import hashlib
import hmac
import secrets
import sqlite3
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

from .config import (
    DB_FILENAME,
    DEFAULT_DEVICE_TYPE,
    MAINTENANCE_STATUS_DONE,
    MAINTENANCE_STATUS_OPEN,
    MOTION_60FPS,
    MOTION_90FPS,
    MOTION_OFF,
    STATUS_ASSIGNED,
    STATUS_IN_STOCK,
    STATUS_MAINTENANCE,
    STATUS_NORMALIZATION_MAP,
    _is_dir_writable,
    get_default_database_path,
    normalize_device_type,
    resolve_database_path,
    save_custom_db_path,
)

MAX_ACCOUNTS = 4
DEFAULT_ADMIN_USERNAME = "admin"
DEFAULT_ADMIN_INITIAL_SECRET = "admin1234"


@dataclass
class AssetRecord:
    id: Optional[int]
    serial_number: str
    designation: str
    beneficiary: str
    supplier: str
    status: str
    receipt_date: str
    c12_voucher_no: str
    device_type: str = DEFAULT_DEVICE_TYPE


@dataclass
class MaintenanceLogRecord:
    id: Optional[int]
    asset_id: int
    issue_date: str
    description: str
    action_taken: str
    status: str
    cost: float
    serial_number: str = ""
    designation: str = ""


class DatabaseManager:
    """Thread-safe local SQLite3 persistence engine supporting up to 4 accounts with salted password auth."""

    MAX_ACCOUNTS = MAX_ACCOUNTS

    def __init__(self, db_path: Optional[Path] = None, auto_seed_admin: bool = True) -> None:
        if db_path is not None:
            self.db_path = Path(db_path)
            self.db_path.parent.mkdir(parents=True, exist_ok=True)
            self.is_fallback = False
            self.resolution_note = "Custom database path active"
        else:
            self.db_path, self.is_fallback, self.resolution_note = resolve_database_path()

        self._conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._configure_pragmas()
        self._create_schema(auto_seed_admin=auto_seed_admin)

        # In-memory active workspace ID only; session is never auto-authenticated on launch.
        accounts = self.list_user_accounts()
        self._active_account_id: int = int(accounts[0]["id"]) if accounts else 1

    @property
    def active_account_id(self) -> int:
        return self._active_account_id

    def set_active_account(self, account_id: int) -> None:
        self._active_account_id = max(1, int(account_id))

    def _configure_pragmas(self) -> None:
        cur = self._conn.cursor()
        cur.execute("PRAGMA foreign_keys = ON;")
        try:
            cur.execute("PRAGMA journal_mode = WAL;")
        except sqlite3.DatabaseError:
            pass
        cur.close()

    def _ensure_column(self, table: str, column: str, definition: str) -> None:
        cols = {
            str(r["name"])
            for r in self._conn.execute(f"PRAGMA table_info({table});").fetchall()
        }
        if column not in cols:
            self._conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition};")

    def _create_schema(self, auto_seed_admin: bool = True) -> None:
        """Create required tables on first launch with zero dummy/sample asset rows."""
        with self._conn:
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS assets (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    account_id INTEGER NOT NULL DEFAULT 1,
                    serial_number TEXT NOT NULL,
                    designation TEXT NOT NULL,
                    beneficiary TEXT,
                    supplier TEXT,
                    status TEXT NOT NULL,
                    receipt_date TEXT,
                    c12_voucher_no TEXT,
                    device_type TEXT NOT NULL DEFAULT 'وحدة مركزية',
                    UNIQUE(account_id, serial_number)
                );
                """
            )
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS maintenance_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    account_id INTEGER NOT NULL DEFAULT 1,
                    asset_id INTEGER NOT NULL,
                    issue_date TEXT NOT NULL,
                    description TEXT NOT NULL,
                    action_taken TEXT,
                    status TEXT NOT NULL,
                    cost REAL DEFAULT 0.0,
                    resolved_date TEXT,
                    FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE
                );
                """
            )
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS app_settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );
                """
            )
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS asset_status_restore (
                    asset_id INTEGER PRIMARY KEY,
                    previous_status TEXT NOT NULL,
                    FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE
                );
                """
            )
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS beneficiaries (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    account_id INTEGER NOT NULL DEFAULT 1,
                    name TEXT NOT NULL,
                    department TEXT,
                    phone TEXT,
                    notes TEXT,
                    UNIQUE(account_id, name)
                );
                """
            )
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS suppliers (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    account_id INTEGER NOT NULL DEFAULT 1,
                    name TEXT NOT NULL,
                    contact_info TEXT,
                    phone TEXT,
                    notes TEXT,
                    UNIQUE(account_id, name)
                );
                """
            )
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS asset_beneficiary_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    account_id INTEGER NOT NULL DEFAULT 1,
                    asset_id INTEGER NOT NULL,
                    beneficiary_name TEXT NOT NULL,
                    assigned_at TEXT NOT NULL,
                    unassigned_at TEXT,
                    note TEXT,
                    FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE
                );
                """
            )
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS user_accounts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    first_name TEXT NOT NULL,
                    last_name TEXT NOT NULL,
                    username TEXT UNIQUE NOT NULL,
                    role TEXT DEFAULT '',
                    avatar_data TEXT DEFAULT 'preset:sapphire',
                    password_hash TEXT NOT NULL,
                    language TEXT DEFAULT 'ar',
                    theme TEXT DEFAULT 'light',
                    theme_preset TEXT DEFAULT 'fluent_blue',
                    breathing_enabled INTEGER DEFAULT 1,
                    motion_mode TEXT DEFAULT '90fps',
                    created_at TEXT NOT NULL
                );
                """
            )

            # Safe migrations for pre-existing databases
            self._ensure_column("assets", "account_id", "INTEGER NOT NULL DEFAULT 1")
            self._ensure_column("assets", "device_type", "TEXT NOT NULL DEFAULT 'وحدة مركزية'")
            self._ensure_column("beneficiaries", "account_id", "INTEGER NOT NULL DEFAULT 1")
            self._ensure_column("suppliers", "account_id", "INTEGER NOT NULL DEFAULT 1")
            self._ensure_column("maintenance_logs", "account_id", "INTEGER NOT NULL DEFAULT 1")
            self._ensure_column("maintenance_logs", "resolved_date", "TEXT")
            self._ensure_column("asset_beneficiary_history", "account_id", "INTEGER NOT NULL DEFAULT 1")
            self._ensure_column("user_accounts", "role", "TEXT DEFAULT ''")
            self._ensure_column("user_accounts", "avatar_data", "TEXT DEFAULT 'preset:sapphire'")
            self._ensure_column("user_accounts", "language", "TEXT DEFAULT 'ar'")
            self._ensure_column("user_accounts", "theme", "TEXT DEFAULT 'light'")
            self._ensure_column("user_accounts", "theme_preset", "TEXT DEFAULT 'fluent_blue'")
            self._ensure_column("user_accounts", "breathing_enabled", "INTEGER DEFAULT 1")
            self._ensure_column("user_accounts", "motion_mode", "TEXT DEFAULT '90fps'")

            self._conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_assets_account ON assets(account_id);"
            )
            self._conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_assets_serial ON assets(serial_number);"
            )
            self._conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_assets_c12 ON assets(c12_voucher_no);"
            )
            self._conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_assets_status ON assets(status);"
            )
            self._conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_assets_device_type ON assets(device_type);"
            )
            self._conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_ben_hist_asset ON asset_beneficiary_history(asset_id);"
            )

            if auto_seed_admin:
                self._ensure_default_admin_locked()

    def _ensure_default_admin_locked(self) -> None:
        """Create default initial admin account ONLY when user_accounts has zero users."""
        cnt_row = self._conn.execute("SELECT COUNT(*) AS cnt FROM user_accounts;").fetchone()
        if cnt_row and int(cnt_row["cnt"]) > 0:
            return
        pw_hash = self.hash_password(DEFAULT_ADMIN_INITIAL_SECRET)
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M")
        self._conn.execute(
            """
            INSERT INTO user_accounts (
                first_name, last_name, username, role, avatar_data,
                password_hash, language, theme, theme_preset, breathing_enabled, motion_mode, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, '90fps', ?);
            """,
            (
                "مدير",
                "النظام",
                DEFAULT_ADMIN_USERNAME,
                "System Admin",
                "preset:sapphire",
                pw_hash,
                "ar",
                "light",
                "fluent_blue",
                now_str,
            ),
        )
        self._conn.execute(
            """
            INSERT INTO app_settings (key, value)
            VALUES ('default_admin_notice', '1')
            ON CONFLICT(key) DO UPDATE SET value = excluded.value;
            """
        )

    def is_connected(self) -> bool:
        try:
            self._conn.execute("SELECT 1;").fetchone()
            return True
        except sqlite3.Error:
            return False

    def close(self) -> None:
        try:
            self._conn.commit()
            self._conn.close()
        except sqlite3.Error:
            pass

    @staticmethod
    def normalize_status(raw_status: str) -> str:
        cleaned = (raw_status or "").strip()
        if not cleaned:
            return STATUS_IN_STOCK
        return STATUS_NORMALIZATION_MAP.get(cleaned.lower(), cleaned)

    # ------------------------------------------------------------------
    # Settings
    # ------------------------------------------------------------------
    def get_setting(self, key: str, default: str) -> str:
        row = self._conn.execute(
            "SELECT value FROM app_settings WHERE key = ?;", (key,)
        ).fetchone()
        return str(row["value"]) if row else default

    def set_setting(self, key: str, value: str) -> None:
        with self._conn:
            self._conn.execute(
                """
                INSERT INTO app_settings (key, value)
                VALUES (?, ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value;
                """,
                (key, value),
            )

    def default_backup_dir(self) -> Path:
        return self.db_path.parent / "backups"

    def get_backup_dir(self) -> Path:
        raw = self.get_setting("backup_dir", "").strip()
        if raw:
            return Path(raw)
        return self.default_backup_dir()

    def set_backup_dir(self, raw_path: str) -> Path:
        cleaned = (raw_path or "").strip()
        if not cleaned:
            self.set_setting("backup_dir", "")
            target = self.default_backup_dir()
        else:
            target = Path(cleaned)
            # Validate directory creation/writability
            target.mkdir(parents=True, exist_ok=True)
            self.set_setting("backup_dir", str(target))
        target.mkdir(parents=True, exist_ok=True)
        return target

    def is_auto_backup_enabled(self) -> bool:
        return self.get_setting("auto_backup_enabled", "1") != "0"

    def set_auto_backup_enabled(self, enabled: bool) -> None:
        self.set_setting("auto_backup_enabled", "1" if enabled else "0")

    def get_all_app_settings(self) -> Dict[str, Any]:
        return {
            "db_path": str(self.db_path),
            "default_db_path": str(get_default_database_path()),
            "backup_dir": str(self.get_backup_dir()),
            "default_backup_dir": str(self.default_backup_dir()),
            "auto_backup_enabled": self.is_auto_backup_enabled(),
            "last_backup_at": self.get_setting("last_backup_at", ""),
            "last_backup_path": self.get_setting("last_backup_path", ""),
            "sidebar_open": self.get_setting("sidebar_open", "1") != "0",
            "language": self.get_setting("ui_language", "ar"),
            "theme": self.get_setting("ui_theme", "light"),
            "preset": self.get_setting("ui_preset", "fluent_blue"),
        }

    def relocate_database(self, raw_path: str) -> Path:
        """
        Safely copy the active SQLite database to a new folder (or file path),
        switch the live connection to it, and remember the new path across restarts.
        The previous file is preserved as a safety copy.
        """
        cleaned = (raw_path or "").strip()
        default_path = get_default_database_path()
        if not cleaned:
            target_file = default_path
        else:
            candidate = Path(cleaned).expanduser()
            if candidate.suffix.lower() in (".db", ".sqlite", ".sqlite3"):
                target_file = candidate
            else:
                target_file = candidate / (self.db_path.name or DB_FILENAME)

        target_dir = target_file.parent
        if not _is_dir_writable(target_dir):
            raise PermissionError(f"Directory is not writable: {target_dir}")

        if target_file.resolve() == self.db_path.resolve():
            return self.db_path

        # Atomic consistent SQLite snapshot to destination
        tmp_file = target_dir / f".{target_file.name}.relocate.tmp"
        dest_conn = sqlite3.connect(str(tmp_file))
        try:
            with dest_conn:
                self._conn.backup(dest_conn)
        finally:
            dest_conn.close()
        tmp_file.replace(target_file)

        old_path = self.db_path
        try:
            self._conn.close()
        except Exception:
            pass

        self.db_path = target_file
        self.is_fallback = False
        self.resolution_note = "Custom storage path active"
        self._conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._configure_pragmas()
        self._create_schema(auto_seed_admin=True)

        # Clean up stale WAL/SHM sidecars beside the old file safely
        for suffix in ("-wal", "-shm"):
            try:
                Path(f"{old_path}{suffix}").unlink(missing_ok=True)
            except OSError:
                pass

        # Persist pointer (or clear if returned to platform default)
        if target_file.resolve() == default_path.resolve():
            save_custom_db_path(None)
        else:
            save_custom_db_path(target_file)

        return self.db_path

    # ------------------------------------------------------------------
    # User Accounts & Salted Password Authentication (Up to 4 Accounts)
    # ------------------------------------------------------------------
    @staticmethod
    def hash_password(password: str) -> str:
        salt = secrets.token_hex(16)
        derived = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt.encode("utf-8"),
            100_000,
        ).hex()
        return f"pbkdf2_sha256${salt}${derived}"

    @staticmethod
    def verify_password_hash(password: str, stored_hash: str) -> bool:
        parts = stored_hash.split("$")
        if len(parts) != 3 or parts[0] != "pbkdf2_sha256":
            return False
        _, salt, expected = parts
        derived = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt.encode("utf-8"),
            100_000,
        ).hex()
        return hmac.compare_digest(derived, expected)

    def has_default_admin_notice(self) -> bool:
        if self.get_setting("default_admin_notice", "0") != "1":
            return False
        return self.verify_user_password(DEFAULT_ADMIN_USERNAME, DEFAULT_ADMIN_INITIAL_SECRET)

    def is_onboarding_completed(self) -> bool:
        user_cnt = self._conn.execute("SELECT COUNT(*) AS cnt FROM user_accounts;").fetchone()
        return bool(user_cnt and int(user_cnt["cnt"]) > 0)

    def list_user_accounts(self) -> List[Dict[str, Any]]:
        rows = self._conn.execute(
            """
            SELECT u.id, u.first_name, u.last_name, u.username,
                   COALESCE(u.role, '') AS role,
                   COALESCE(u.avatar_data, 'preset:sapphire') AS avatar_data,
                   COALESCE(u.language, 'ar') AS language,
                   COALESCE(u.theme, 'light') AS theme,
                   COALESCE(u.theme_preset, 'fluent_blue') AS theme_preset,
                   COALESCE(u.breathing_enabled, 1) AS breathing_enabled,
                   COALESCE(u.motion_mode, '90fps') AS motion_mode,
                   u.created_at,
                   (SELECT COUNT(*) FROM assets a WHERE a.account_id = u.id) AS asset_count
            FROM user_accounts u
            ORDER BY u.id ASC;
            """
        ).fetchall()
        return [dict(r) for r in rows]

    def create_user_account(
        self,
        first_name: str,
        last_name: str,
        username: str,
        password: str,
        role: str = "",
        avatar_data: str = "preset:sapphire",
        language: str = "ar",
        theme: str = "light",
        theme_preset: str = "fluent_blue",
        motion_mode: str = MOTION_90FPS,
    ) -> int:
        fn = first_name.strip()
        ln = last_name.strip()
        un = username.strip()
        if not fn or not ln or not un or len(password) < 4:
            raise ValueError("First name, last name, username, and password (min 4 chars) are required.")

        cnt_row = self._conn.execute("SELECT COUNT(*) AS cnt FROM user_accounts;").fetchone()
        if cnt_row and int(cnt_row["cnt"]) >= MAX_ACCOUNTS:
            raise ValueError(f"Maximum limit of {MAX_ACCOUNTS} accounts reached.")

        norm_motion = motion_mode if motion_mode in (MOTION_90FPS, MOTION_60FPS, MOTION_OFF) else MOTION_90FPS
        breath_flag = 0 if norm_motion == MOTION_OFF else 1
        pw_hash = self.hash_password(password)
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M")

        with self._conn:
            cur = self._conn.execute(
                """
                INSERT INTO user_accounts (
                    first_name, last_name, username, role, avatar_data,
                    password_hash, language, theme, theme_preset, breathing_enabled, motion_mode, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                """,
                (
                    fn,
                    ln,
                    un,
                    role.strip(),
                    avatar_data.strip() or "preset:sapphire",
                    pw_hash,
                    language if language in ("ar", "en") else "ar",
                    theme if theme in ("dark", "light") else "light",
                    theme_preset or "fluent_blue",
                    breath_flag,
                    norm_motion,
                    now_str,
                ),
            )
            account_id = int(cur.lastrowid)
            self._active_account_id = account_id
            return account_id

    def get_primary_user(self) -> Optional[Dict[str, Any]]:
        user = self.get_user_by_id(self._active_account_id)
        if user:
            return user
        accounts = self.list_user_accounts()
        return accounts[0] if accounts else None

    def get_user_by_id(self, account_id: int) -> Optional[Dict[str, Any]]:
        row = self._conn.execute(
            """
            SELECT id, first_name, last_name, username,
                   COALESCE(role, '') AS role,
                   COALESCE(avatar_data, 'preset:sapphire') AS avatar_data,
                   COALESCE(language, 'ar') AS language,
                   COALESCE(theme, 'light') AS theme,
                   COALESCE(theme_preset, 'fluent_blue') AS theme_preset,
                   COALESCE(breathing_enabled, 1) AS breathing_enabled,
                   COALESCE(motion_mode, '90fps') AS motion_mode,
                   created_at
            FROM user_accounts
            WHERE id = ?;
            """,
            (account_id,),
        ).fetchone()
        return dict(row) if row else None

    def update_user_profile(
        self,
        account_id: int,
        first_name: str,
        last_name: str,
        role: str = "",
        avatar_data: str = "preset:sapphire",
    ) -> None:
        fn = first_name.strip()
        ln = last_name.strip()
        if not fn or not ln:
            raise ValueError("First and last name are required.")
        with self._conn:
            self._conn.execute(
                """
                UPDATE user_accounts
                SET first_name = ?, last_name = ?, role = ?, avatar_data = ?
                WHERE id = ?;
                """,
                (fn, ln, role.strip(), avatar_data.strip() or "preset:sapphire", account_id),
            )

    def change_user_password(
        self,
        account_id: int,
        current_password: str,
        new_password: str,
    ) -> None:
        if len(new_password) < 4:
            raise ValueError("New password must be at least 4 characters.")
        row = self._conn.execute(
            "SELECT username, password_hash FROM user_accounts WHERE id = ?;",
            (account_id,),
        ).fetchone()
        if not row:
            raise ValueError("Account not found.")
        if not self.verify_password_hash(current_password, str(row["password_hash"])):
            raise ValueError("Current password is incorrect.")

        new_hash = self.hash_password(new_password)
        with self._conn:
            self._conn.execute(
                "UPDATE user_accounts SET password_hash = ? WHERE id = ?;",
                (new_hash, account_id),
            )
            if str(row["username"]) == DEFAULT_ADMIN_USERNAME:
                self._conn.execute(
                    """
                    INSERT INTO app_settings (key, value)
                    VALUES ('default_admin_notice', '0')
                    ON CONFLICT(key) DO UPDATE SET value = excluded.value;
                    """
                )

    def update_account_preferences(
        self,
        account_id: int,
        language: Optional[str] = None,
        theme: Optional[str] = None,
        theme_preset: Optional[str] = None,
        breathing_enabled: Optional[bool] = None,
        motion_mode: Optional[str] = None,
    ) -> None:
        fields: List[str] = []
        params: List[Any] = []
        if language in ("ar", "en", "fr"):
            fields.append("language = ?")
            params.append(language)
            self.set_setting("ui_language", language)
        if theme in ("dark", "light"):
            fields.append("theme = ?")
            params.append(theme)
            self.set_setting("ui_theme", theme)
        if theme_preset:
            fields.append("theme_preset = ?")
            params.append(theme_preset)
            self.set_setting("ui_preset", theme_preset)
        if motion_mode in (MOTION_90FPS, MOTION_60FPS, MOTION_OFF):
            fields.append("motion_mode = ?")
            params.append(motion_mode)
            fields.append("breathing_enabled = ?")
            params.append(0 if motion_mode == MOTION_OFF else 1)
        elif breathing_enabled is not None:
            fields.append("breathing_enabled = ?")
            params.append(1 if breathing_enabled else 0)
        if not fields:
            return
        params.append(account_id)
        with self._conn:
            self._conn.execute(
                f"UPDATE user_accounts SET {', '.join(fields)} WHERE id = ?;",
                params,
            )

    def delete_user_account(self, account_id: int) -> None:
        with self._conn:
            self._conn.execute("DELETE FROM assets WHERE account_id = ?;", (account_id,))
            self._conn.execute("DELETE FROM beneficiaries WHERE account_id = ?;", (account_id,))
            self._conn.execute("DELETE FROM user_accounts WHERE id = ?;", (account_id,))
            remaining = self._conn.execute(
                "SELECT id FROM user_accounts ORDER BY id ASC LIMIT 1;"
            ).fetchone()
            if remaining:
                self._active_account_id = int(remaining["id"])
            else:
                self._ensure_default_admin_locked()
                first = self._conn.execute(
                    "SELECT id FROM user_accounts ORDER BY id ASC LIMIT 1;"
                ).fetchone()
                self._active_account_id = int(first["id"]) if first else 1

    def verify_user_password(self, username: str, password: str) -> bool:
        row = self._conn.execute(
            "SELECT password_hash FROM user_accounts WHERE username = ?;",
            (username.strip(),),
        ).fetchone()
        if not row:
            return False
        return self.verify_password_hash(password, str(row["password_hash"]))

    def verify_account_password(self, account_id: int, password: str) -> bool:
        row = self._conn.execute(
            "SELECT password_hash FROM user_accounts WHERE id = ?;",
            (account_id,),
        ).fetchone()
        if not row:
            return False
        return self.verify_password_hash(password, str(row["password_hash"]))

    # ------------------------------------------------------------------
    # Assets CRUD & Queries (All 9 Required Fields Including device_type)
    # ------------------------------------------------------------------
    def get_kpis(self) -> Dict[str, int]:
        rows = self._conn.execute(
            "SELECT status, COUNT(*) AS cnt FROM assets WHERE account_id = ? GROUP BY status;",
            (self._active_account_id,),
        ).fetchall()
        total = 0
        assigned = 0
        in_stock = 0
        maintenance = 0
        for row in rows:
            cnt = int(row["cnt"])
            total += cnt
            norm = self.normalize_status(str(row["status"]))
            if norm == STATUS_ASSIGNED:
                assigned += cnt
            elif norm == STATUS_IN_STOCK:
                in_stock += cnt
            elif norm == STATUS_MAINTENANCE:
                maintenance += cnt
        return {
            "total": total,
            "assigned": assigned,
            "in_stock": in_stock,
            "maintenance": maintenance,
        }

    def list_assets(
        self,
        serial_query: str = "",
        c12_query: str = "",
        status_filter: str = "",
        beneficiary_filter: str = "",
        designation_filter: str = "",
        supplier_filter: str = "",
        device_type_filter: str = "",
        quick_search: str = "",
    ) -> List[Dict[str, Any]]:
        clauses: List[str] = ["account_id = ?"]
        params: List[Any] = [self._active_account_id]

        if quick_search.strip():
            like = f"%{quick_search.strip()}%"
            clauses.append(
                "(serial_number LIKE ? OR COALESCE(c12_voucher_no, '') LIKE ? OR designation LIKE ? OR COALESCE(beneficiary, '') LIKE ? OR COALESCE(device_type, '') LIKE ?)"
            )
            params.extend([like, like, like, like, like])

        if serial_query.strip():
            clauses.append("serial_number LIKE ?")
            params.append(f"%{serial_query.strip()}%")

        if c12_query.strip():
            clauses.append("COALESCE(c12_voucher_no, '') LIKE ?")
            params.append(f"%{c12_query.strip()}%")

        if status_filter.strip():
            clauses.append("status = ?")
            params.append(status_filter.strip())

        if beneficiary_filter.strip():
            clauses.append("COALESCE(beneficiary, '') = ?")
            params.append(beneficiary_filter.strip())

        if designation_filter.strip():
            clauses.append("COALESCE(designation, '') = ?")
            params.append(designation_filter.strip())

        if supplier_filter.strip():
            clauses.append("COALESCE(supplier, '') = ?")
            params.append(supplier_filter.strip())

        if device_type_filter.strip():
            clauses.append("COALESCE(device_type, ?) = ?")
            params.extend([DEFAULT_DEVICE_TYPE, device_type_filter.strip()])

        where_sql = f"WHERE {' AND '.join(clauses)}"
        sql = f"""
            SELECT id, serial_number, designation,
                   COALESCE(beneficiary, '') AS beneficiary,
                   COALESCE(supplier, '') AS supplier,
                   status,
                   COALESCE(receipt_date, '') AS receipt_date,
                   COALESCE(c12_voucher_no, '') AS c12_voucher_no,
                   COALESCE(NULLIF(TRIM(device_type), ''), ?) AS device_type
            FROM assets
            {where_sql}
            ORDER BY id DESC;
        """
        rows = self._conn.execute(sql, [DEFAULT_DEVICE_TYPE, *params]).fetchall()
        return [dict(r) for r in rows]

    def get_asset_by_id(self, asset_id: int) -> Optional[Dict[str, Any]]:
        row = self._conn.execute(
            """
            SELECT id, serial_number, designation,
                   COALESCE(beneficiary, '') AS beneficiary,
                   COALESCE(supplier, '') AS supplier,
                   status,
                   COALESCE(receipt_date, '') AS receipt_date,
                   COALESCE(c12_voucher_no, '') AS c12_voucher_no,
                   COALESCE(NULLIF(TRIM(device_type), ''), ?) AS device_type
            FROM assets
            WHERE id = ? AND account_id = ?;
            """,
            (DEFAULT_DEVICE_TYPE, asset_id, self._active_account_id),
        ).fetchone()
        return dict(row) if row else None

    def get_asset_by_serial(self, serial_number: str) -> Optional[Dict[str, Any]]:
        row = self._conn.execute(
            """
            SELECT id, serial_number, designation,
                   COALESCE(beneficiary, '') AS beneficiary,
                   COALESCE(supplier, '') AS supplier,
                   status,
                   COALESCE(receipt_date, '') AS receipt_date,
                   COALESCE(c12_voucher_no, '') AS c12_voucher_no,
                   COALESCE(NULLIF(TRIM(device_type), ''), ?) AS device_type
            FROM assets
            WHERE serial_number = ? AND account_id = ?;
            """,
            (DEFAULT_DEVICE_TYPE, serial_number.strip(), self._active_account_id),
        ).fetchone()
        return dict(row) if row else None

    def get_existing_serials(self) -> set[str]:
        rows = self._conn.execute(
            "SELECT serial_number FROM assets WHERE account_id = ?;",
            (self._active_account_id,),
        ).fetchall()
        return {str(r["serial_number"]) for r in rows}

    def get_filter_options(self) -> Dict[str, List[str]]:
        aid = self._active_account_id
        beneficiaries = [
            str(r[0])
            for r in self._conn.execute(
                """
                SELECT name FROM beneficiaries WHERE account_id = ? AND TRIM(name) != ''
                UNION
                SELECT DISTINCT beneficiary FROM assets WHERE account_id = ? AND beneficiary IS NOT NULL AND TRIM(beneficiary) != ''
                ORDER BY 1 ASC;
                """,
                (aid, aid),
            ).fetchall()
        ]
        designations = [
            str(r[0])
            for r in self._conn.execute(
                "SELECT DISTINCT designation FROM assets WHERE account_id = ? AND designation IS NOT NULL AND TRIM(designation) != '' ORDER BY designation ASC;",
                (aid,),
            ).fetchall()
        ]
        suppliers = [
            str(r[0])
            for r in self._conn.execute(
                """
                SELECT name FROM suppliers WHERE account_id = ? AND TRIM(name) != ''
                UNION
                SELECT DISTINCT supplier FROM assets WHERE account_id = ? AND supplier IS NOT NULL AND TRIM(supplier) != ''
                ORDER BY 1 ASC;
                """,
                (aid, aid),
            ).fetchall()
        ]
        c12_numbers = [
            str(r[0])
            for r in self._conn.execute(
                "SELECT DISTINCT c12_voucher_no FROM assets WHERE account_id = ? AND c12_voucher_no IS NOT NULL AND TRIM(c12_voucher_no) != '' ORDER BY c12_voucher_no ASC;",
                (aid,),
            ).fetchall()
        ]
        device_types = [
            str(r[0])
            for r in self._conn.execute(
                "SELECT DISTINCT COALESCE(NULLIF(TRIM(device_type), ''), ?) FROM assets WHERE account_id = ? ORDER BY 1 ASC;",
                (DEFAULT_DEVICE_TYPE, aid),
            ).fetchall()
        ]
        return {
            "beneficiaries": beneficiaries,
            "designations": designations,
            "suppliers": suppliers,
            "c12_numbers": c12_numbers,
            "device_types": device_types,
        }

    def create_asset(
        self,
        serial_number: str,
        designation: str,
        beneficiary: str,
        supplier: str,
        status: str,
        receipt_date: str,
        c12_voucher_no: str,
        device_type: str = DEFAULT_DEVICE_TYPE,
    ) -> int:
        serial_clean = serial_number.strip()
        designation_clean = designation.strip()
        status_clean = self.normalize_status(status)
        dtype_clean = normalize_device_type(device_type)
        if not serial_clean or not designation_clean or not status_clean:
            raise ValueError("serial_number, designation, and status are required.")

        aid = self._active_account_id
        ben_clean = beneficiary.strip()
        sup_clean = supplier.strip()
        with self._conn:
            if ben_clean:
                self._conn.execute(
                    "INSERT OR IGNORE INTO beneficiaries (account_id, name, department, phone, notes) VALUES (?, ?, '', '', '');",
                    (aid, ben_clean),
                )
            if sup_clean:
                self._conn.execute(
                    "INSERT OR IGNORE INTO suppliers (account_id, name, contact_info, phone, notes) VALUES (?, ?, '', '', '');",
                    (aid, sup_clean),
                )
            cur = self._conn.execute(
                """
                INSERT INTO assets (
                    account_id, serial_number, designation, beneficiary, supplier,
                    status, receipt_date, c12_voucher_no, device_type
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);
                """,
                (
                    aid,
                    serial_clean,
                    designation_clean,
                    ben_clean,
                    supplier.strip(),
                    status_clean,
                    receipt_date.strip(),
                    c12_voucher_no.strip(),
                    dtype_clean,
                ),
            )
            asset_id = int(cur.lastrowid)
            if ben_clean:
                now_str = datetime.now().strftime("%Y-%m-%d %H:%M")
                self._conn.execute(
                    """
                    INSERT INTO asset_beneficiary_history (account_id, asset_id, beneficiary_name, assigned_at, unassigned_at, note)
                    VALUES (?, ?, ?, ?, '', '');
                    """,
                    (aid, asset_id, ben_clean, receipt_date.strip() or now_str),
                )
            return asset_id

    def _sync_beneficiary_history_locked(self, asset_id: int, old_ben: str, new_ben: str) -> None:
        old_clean = (old_ben or "").strip()
        new_clean = (new_ben or "").strip()
        if old_clean == new_clean:
            return
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M")
        self._conn.execute(
            """
            UPDATE asset_beneficiary_history
            SET unassigned_at = ?
            WHERE asset_id = ? AND account_id = ? AND (unassigned_at IS NULL OR TRIM(unassigned_at) = '');
            """,
            (now_str, asset_id, self._active_account_id),
        )
        if new_clean:
            self._conn.execute(
                """
                INSERT INTO asset_beneficiary_history (account_id, asset_id, beneficiary_name, assigned_at, unassigned_at, note)
                VALUES (?, ?, ?, ?, '', '');
                """,
                (self._active_account_id, asset_id, new_clean, now_str),
            )

    def update_asset(
        self,
        asset_id: int,
        serial_number: str,
        designation: str,
        beneficiary: str,
        supplier: str,
        status: str,
        receipt_date: str,
        c12_voucher_no: str,
        device_type: str = DEFAULT_DEVICE_TYPE,
    ) -> None:
        serial_clean = serial_number.strip()
        designation_clean = designation.strip()
        status_clean = self.normalize_status(status)
        dtype_clean = normalize_device_type(device_type)
        if not serial_clean or not designation_clean or not status_clean:
            raise ValueError("serial_number, designation, and status are required.")

        aid = self._active_account_id
        prev = self.get_asset_by_id(asset_id)
        old_ben = str(prev.get("beneficiary", "")) if prev else ""
        ben_clean = beneficiary.strip()
        sup_clean = supplier.strip()
        with self._conn:
            if ben_clean:
                self._conn.execute(
                    "INSERT OR IGNORE INTO beneficiaries (account_id, name, department, phone, notes) VALUES (?, ?, '', '', '');",
                    (aid, ben_clean),
                )
            if sup_clean:
                self._conn.execute(
                    "INSERT OR IGNORE INTO suppliers (account_id, name, contact_info, phone, notes) VALUES (?, ?, '', '', '');",
                    (aid, sup_clean),
                )
            self._conn.execute(
                """
                UPDATE assets
                SET serial_number = ?,
                    designation = ?,
                    beneficiary = ?,
                    supplier = ?,
                    status = ?,
                    receipt_date = ?,
                    c12_voucher_no = ?,
                    device_type = ?
                WHERE id = ? AND account_id = ?;
                """,
                (
                    serial_clean,
                    designation_clean,
                    ben_clean,
                    supplier.strip(),
                    status_clean,
                    receipt_date.strip(),
                    c12_voucher_no.strip(),
                    dtype_clean,
                    asset_id,
                    aid,
                ),
            )
            self._sync_beneficiary_history_locked(asset_id, old_ben, ben_clean)

    def update_asset_by_serial(
        self,
        serial_number: str,
        designation: str,
        beneficiary: str,
        supplier: str,
        status: str,
        receipt_date: str,
        c12_voucher_no: str,
        device_type: str = DEFAULT_DEVICE_TYPE,
    ) -> None:
        serial_clean = serial_number.strip()
        designation_clean = designation.strip()
        status_clean = self.normalize_status(status)
        dtype_clean = normalize_device_type(device_type)
        if not serial_clean or not designation_clean or not status_clean:
            raise ValueError("serial_number, designation, and status are required.")

        aid = self._active_account_id
        prev = self.get_asset_by_serial(serial_clean)
        old_ben = str(prev.get("beneficiary") or "") if prev else ""
        ben_clean = beneficiary.strip()
        sup_clean = supplier.strip()
        with self._conn:
            if ben_clean:
                self._conn.execute(
                    "INSERT OR IGNORE INTO beneficiaries (account_id, name, department, phone, notes) VALUES (?, ?, '', '', '');",
                    (aid, ben_clean),
                )
            if sup_clean:
                self._conn.execute(
                    "INSERT OR IGNORE INTO suppliers (account_id, name, contact_info, phone, notes) VALUES (?, ?, '', '', '');",
                    (aid, sup_clean),
                )
            self._conn.execute(
                """
                UPDATE assets
                SET designation = ?,
                    beneficiary = ?,
                    supplier = ?,
                    status = ?,
                    receipt_date = ?,
                    c12_voucher_no = ?,
                    device_type = ?
                WHERE serial_number = ? AND account_id = ?;
                """,
                (
                    designation_clean,
                    ben_clean,
                    supplier.strip(),
                    status_clean,
                    receipt_date.strip(),
                    c12_voucher_no.strip(),
                    dtype_clean,
                    serial_clean,
                    aid,
                ),
            )
            if prev:
                self._sync_beneficiary_history_locked(int(prev["id"]), old_ben, ben_clean)

    def list_beneficiaries(self) -> List[Dict[str, Any]]:
        aid = self._active_account_id
        rows = self._conn.execute(
            """
            SELECT b.id,
                   b.name,
                   COALESCE(b.department, '') AS department,
                   COALESCE(b.phone, '') AS phone,
                   COALESCE(b.notes, '') AS notes,
                   (SELECT COUNT(*) FROM assets a WHERE a.account_id = ? AND COALESCE(a.beneficiary, '') = b.name) AS asset_count
            FROM beneficiaries b
            WHERE b.account_id = ?
            ORDER BY b.name ASC;
            """,
            (aid, aid),
        ).fetchall()
        return [dict(r) for r in rows]

    def get_beneficiary_names(self) -> List[str]:
        return self.get_filter_options()["beneficiaries"]

    def create_beneficiary(
        self,
        name: str,
        department: str = "",
        phone: str = "",
        notes: str = "",
    ) -> int:
        clean_name = name.strip()
        if not clean_name:
            raise ValueError("Beneficiary name is required.")
        with self._conn:
            cur = self._conn.execute(
                """
                INSERT INTO beneficiaries (account_id, name, department, phone, notes)
                VALUES (?, ?, ?, ?, ?);
                """,
                (self._active_account_id, clean_name, department.strip(), phone.strip(), notes.strip()),
            )
            return int(cur.lastrowid)

    def update_beneficiary(
        self,
        beneficiary_id: int,
        name: str,
        department: str = "",
        phone: str = "",
        notes: str = "",
    ) -> None:
        clean_name = name.strip()
        if not clean_name:
            raise ValueError("Beneficiary name is required.")
        aid = self._active_account_id
        old_row = self._conn.execute(
            "SELECT name FROM beneficiaries WHERE id = ? AND account_id = ?;",
            (beneficiary_id, aid),
        ).fetchone()
        old_name = str(old_row["name"]) if old_row else ""
        with self._conn:
            self._conn.execute(
                """
                UPDATE beneficiaries
                SET name = ?, department = ?, phone = ?, notes = ?
                WHERE id = ? AND account_id = ?;
                """,
                (clean_name, department.strip(), phone.strip(), notes.strip(), beneficiary_id, aid),
            )
            if old_name and old_name != clean_name:
                self._conn.execute(
                    "UPDATE assets SET beneficiary = ? WHERE beneficiary = ? AND account_id = ?;",
                    (clean_name, old_name, aid),
                )
                self._conn.execute(
                    "UPDATE asset_beneficiary_history SET beneficiary_name = ? WHERE beneficiary_name = ? AND account_id = ?;",
                    (clean_name, old_name, aid),
                )

    def delete_beneficiary(self, beneficiary_id: int) -> None:
        with self._conn:
            self._conn.execute(
                "DELETE FROM beneficiaries WHERE id = ? AND account_id = ?;",
                (beneficiary_id, self._active_account_id),
            )

    def list_suppliers(self) -> List[Dict[str, Any]]:
        aid = self._active_account_id
        rows = self._conn.execute(
            """
            SELECT s.id,
                   s.name,
                   COALESCE(s.contact_info, '') AS contact_info,
                   COALESCE(s.phone, '') AS phone,
                   COALESCE(s.notes, '') AS notes,
                   (SELECT COUNT(*) FROM assets a WHERE a.account_id = ? AND COALESCE(a.supplier, '') = s.name) AS asset_count
            FROM suppliers s
            WHERE s.account_id = ?
            ORDER BY s.name ASC;
            """,
            (aid, aid),
        ).fetchall()
        return [dict(r) for r in rows]

    def create_supplier(
        self,
        name: str,
        contact_info: str = "",
        phone: str = "",
        notes: str = "",
    ) -> int:
        clean_name = name.strip()
        if not clean_name:
            raise ValueError("Supplier name is required.")
        with self._conn:
            cur = self._conn.execute(
                """
                INSERT INTO suppliers (account_id, name, contact_info, phone, notes)
                VALUES (?, ?, ?, ?, ?);
                """,
                (self._active_account_id, clean_name, contact_info.strip(), phone.strip(), notes.strip()),
            )
            return int(cur.lastrowid)

    def update_supplier(
        self,
        supplier_id: int,
        name: str,
        contact_info: str = "",
        phone: str = "",
        notes: str = "",
    ) -> None:
        clean_name = name.strip()
        if not clean_name:
            raise ValueError("Supplier name is required.")
        aid = self._active_account_id
        old_row = self._conn.execute(
            "SELECT name FROM suppliers WHERE id = ? AND account_id = ?;",
            (supplier_id, aid),
        ).fetchone()
        old_name = str(old_row["name"]) if old_row else ""
        with self._conn:
            self._conn.execute(
                """
                UPDATE suppliers
                SET name = ?, contact_info = ?, phone = ?, notes = ?
                WHERE id = ? AND account_id = ?;
                """,
                (clean_name, contact_info.strip(), phone.strip(), notes.strip(), supplier_id, aid),
            )
            if old_name and old_name != clean_name:
                self._conn.execute(
                    "UPDATE assets SET supplier = ? WHERE supplier = ? AND account_id = ?;",
                    (clean_name, old_name, aid),
                )

    def delete_supplier(self, supplier_id: int) -> None:
        with self._conn:
            self._conn.execute(
                "DELETE FROM suppliers WHERE id = ? AND account_id = ?;",
                (supplier_id, self._active_account_id),
            )

    def delete_asset(self, asset_id: int) -> None:
        with self._conn:
            self._conn.execute(
                "DELETE FROM assets WHERE id = ? AND account_id = ?;",
                (asset_id, self._active_account_id),
            )

    # ------------------------------------------------------------------
    # Maintenance Logs & Status Synchronization
    # ------------------------------------------------------------------
    def list_maintenance_logs(self, status_filter: str = "") -> List[Dict[str, Any]]:
        clauses: List[str] = ["m.account_id = ?"]
        params: List[Any] = [self._active_account_id]
        if status_filter.strip():
            clauses.append("m.status = ?")
            params.append(status_filter.strip())

        where_sql = f"WHERE {' AND '.join(clauses)}"
        sql = f"""
            SELECT m.id,
                   m.asset_id,
                   a.serial_number,
                   a.designation,
                   COALESCE(NULLIF(TRIM(a.device_type), ''), ?) AS device_type,
                   COALESCE(a.beneficiary, '') AS beneficiary,
                   a.status AS asset_status,
                   m.issue_date,
                   m.description,
                   COALESCE(m.action_taken, '') AS action_taken,
                   m.status,
                   COALESCE(m.cost, 0.0) AS cost
            FROM maintenance_logs m
            INNER JOIN assets a ON a.id = m.asset_id
            {where_sql}
            ORDER BY CASE WHEN m.status = ? THEN 0 ELSE 1 END, m.id DESC;
        """
        rows = self._conn.execute(sql, [DEFAULT_DEVICE_TYPE, *params, MAINTENANCE_STATUS_OPEN]).fetchall()
        return [dict(r) for r in rows]

    def open_maintenance_ticket(
        self,
        asset_id: int,
        issue_date: str,
        description: str,
        action_taken: str = "",
        cost: float = 0.0,
    ) -> int:
        asset = self.get_asset_by_id(asset_id)
        if not asset:
            raise ValueError("Asset not found.")
        if not description.strip():
            raise ValueError("Issue description is required.")

        aid = self._active_account_id
        current_status = self.normalize_status(str(asset["status"]))

        with self._conn:
            if current_status != STATUS_MAINTENANCE:
                self._conn.execute(
                    """
                    INSERT INTO asset_status_restore (asset_id, previous_status)
                    VALUES (?, ?)
                    ON CONFLICT(asset_id) DO UPDATE SET previous_status = excluded.previous_status;
                    """,
                    (asset_id, current_status),
                )

            cur = self._conn.execute(
                """
                INSERT INTO maintenance_logs (
                    account_id, asset_id, issue_date, description, action_taken, status, cost
                ) VALUES (?, ?, ?, ?, ?, ?, ?);
                """,
                (
                    aid,
                    asset_id,
                    issue_date.strip() or datetime.now().strftime("%Y-%m-%d"),
                    description.strip(),
                    action_taken.strip(),
                    MAINTENANCE_STATUS_OPEN,
                    float(cost or 0.0),
                ),
            )

            self._conn.execute(
                "UPDATE assets SET status = ? WHERE id = ? AND account_id = ?;",
                (STATUS_MAINTENANCE, asset_id, aid),
            )
            return int(cur.lastrowid)

    def resolve_maintenance_ticket(
        self,
        ticket_id: int,
        action_taken: str,
        cost: float,
        restore_status_override: Optional[str] = None,
    ) -> str:
        aid = self._active_account_id
        row = self._conn.execute(
            "SELECT * FROM maintenance_logs WHERE id = ? AND account_id = ?;",
            (ticket_id, aid),
        ).fetchone()
        if not row:
            raise ValueError("Maintenance ticket not found.")

        asset_id = int(row["asset_id"])
        asset = self.get_asset_by_id(asset_id)

        resolved_now = datetime.now().strftime("%Y-%m-%d")
        with self._conn:
            self._conn.execute(
                """
                UPDATE maintenance_logs
                SET action_taken = ?, cost = ?, status = ?, resolved_date = ?
                WHERE id = ? AND account_id = ?;
                """,
                (
                    action_taken.strip(),
                    float(cost or 0.0),
                    MAINTENANCE_STATUS_DONE,
                    resolved_now,
                    ticket_id,
                    aid,
                ),
            )

            remaining_open = self._conn.execute(
                "SELECT COUNT(*) AS cnt FROM maintenance_logs WHERE asset_id = ? AND account_id = ? AND status = ?;",
                (asset_id, aid, MAINTENANCE_STATUS_OPEN),
            ).fetchone()
            open_count = int(remaining_open["cnt"]) if remaining_open else 0

            restored_status = STATUS_MAINTENANCE
            if open_count == 0:
                if restore_status_override:
                    restored_status = self.normalize_status(restore_status_override)
                else:
                    saved = self._conn.execute(
                        "SELECT previous_status FROM asset_status_restore WHERE asset_id = ?;",
                        (asset_id,),
                    ).fetchone()
                    if saved and saved["previous_status"]:
                        restored_status = str(saved["previous_status"])
                    elif asset and str(asset.get("beneficiary", "")).strip():
                        restored_status = STATUS_ASSIGNED
                    else:
                        restored_status = STATUS_IN_STOCK

                self._conn.execute(
                    "UPDATE assets SET status = ? WHERE id = ? AND account_id = ?;",
                    (restored_status, asset_id, aid),
                )
                self._conn.execute(
                    "DELETE FROM asset_status_restore WHERE asset_id = ?;",
                    (asset_id,),
                )

            return restored_status

    def get_asset_history(self, asset_id: int) -> Dict[str, Any]:
        """Return full per-device beneficiary history and all maintenance periods."""
        asset = self.get_asset_by_id(asset_id)
        if not asset:
            raise ValueError("Asset not found.")

        aid = self._active_account_id
        ben_rows = self._conn.execute(
            """
            SELECT id, asset_id, beneficiary_name, assigned_at,
                   COALESCE(unassigned_at, '') AS unassigned_at,
                   COALESCE(note, '') AS note
            FROM asset_beneficiary_history
            WHERE asset_id = ? AND account_id = ?
            ORDER BY id DESC;
            """,
            (asset_id, aid),
        ).fetchall()

        maint_rows = self._conn.execute(
            """
            SELECT id, asset_id, issue_date,
                   COALESCE(resolved_date, '') AS resolved_date,
                   description,
                   COALESCE(action_taken, '') AS action_taken,
                   status,
                   COALESCE(cost, 0.0) AS cost
            FROM maintenance_logs
            WHERE asset_id = ? AND account_id = ?
            ORDER BY id DESC;
            """,
            (asset_id, aid),
        ).fetchall()

        return {
            "asset": asset,
            "beneficiary_history": [dict(r) for r in ben_rows],
            "maintenance_logs": [dict(r) for r in maint_rows],
        }

    # ------------------------------------------------------------------
    # Backup
    # ------------------------------------------------------------------
    def backup_to_directory(self, target_dir: Path, filename: Optional[str] = None) -> Path:
        """Create a consistent atomic SQLite snapshot in target_dir with timestamp."""
        dest_dir = Path(target_dir)
        dest_dir.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_file = dest_dir / (filename or f"it_assets_backup_{stamp}.db")
        tmp_file = dest_dir / f".{backup_file.name}.tmp"
        dest_conn = sqlite3.connect(str(tmp_file))
        try:
            with dest_conn:
                self._conn.backup(dest_conn)
        finally:
            dest_conn.close()
        tmp_file.replace(backup_file)
        now_label = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        self.set_setting("last_backup_at", now_label)
        self.set_setting("last_backup_path", str(backup_file))
        return backup_file

    def perform_auto_backup(self, max_history: int = 20) -> Dict[str, Any]:
        """Immediately snapshot the DB into the configured backup dir (latest + rolling history)."""
        if not self.is_auto_backup_enabled():
            return {"ok": True, "skipped": True}
        try:
            dest_dir = self.get_backup_dir()
            dest_dir.mkdir(parents=True, exist_ok=True)
            latest_file = dest_dir / "it_assets_auto_latest.db"
            tmp_latest = dest_dir / ".it_assets_auto_latest.db.tmp"
            dest_conn = sqlite3.connect(str(tmp_latest))
            try:
                with dest_conn:
                    self._conn.backup(dest_conn)
            finally:
                dest_conn.close()
            tmp_latest.replace(latest_file)

            # Rolling timestamped snapshot (max 1 per second avoided cleanly by overwriting same second)
            stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            hist_file = dest_dir / f"it_assets_auto_{stamp}.db"
            tmp_hist = dest_dir / f".{hist_file.name}.tmp"
            hist_conn = sqlite3.connect(str(tmp_hist))
            try:
                with hist_conn:
                    self._conn.backup(hist_conn)
            finally:
                hist_conn.close()
            tmp_hist.replace(hist_file)

            # Prune old auto snapshots cleanly
            old_files = sorted(
                dest_dir.glob("it_assets_auto_????????_??????.db"),
                key=lambda p: p.stat().st_mtime,
                reverse=True,
            )
            for stale in old_files[max_history:]:
                try:
                    stale.unlink()
                except OSError:
                    pass

            now_label = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            self.set_setting("last_backup_at", now_label)
            self.set_setting("last_backup_path", str(latest_file))
            return {
                "ok": True,
                "last_backup_at": now_label,
                "last_backup_path": str(latest_file),
            }
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def restore_from_backup(self, backup_file: Path) -> None:
        """Validate a SQLite backup file and restore its contents cleanly into the active database."""
        src_path = Path(backup_file)
        if not src_path.is_file():
            raise FileNotFoundError(f"Backup file not found: {src_path}")

        src_conn = sqlite3.connect(str(src_path))
        try:
            tables = {
                str(r[0])
                for r in src_conn.execute("SELECT name FROM sqlite_master WHERE type = 'table';").fetchall()
            }
            if not {"assets", "user_accounts"}.issubset(tables):
                raise ValueError("Selected file is not a valid S Manager backup database.")
            src_conn.backup(self._conn)
        finally:
            src_conn.close()

        self._create_schema(auto_seed_admin=True)
        user = self.get_user_by_id(self._active_account_id)
        if user is None:
            accounts = self.list_user_accounts()
            if accounts:
                self._active_account_id = int(accounts[0]["id"])
