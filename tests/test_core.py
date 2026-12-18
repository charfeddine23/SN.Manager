"""Automated unit tests for SNSI Manager core DB, JSON import, auth, typography, and 90 FPS motion."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from snsi_app.breathing import compute_breath_phase, interpolate_hex, resolve_interval_ms
from snsi_app.config import (
    DEFAULT_DEVICE_TYPE,
    DEVICE_TYPES,
    FONT_ARABIC,
    FONT_LATIN,
    MAINTENANCE_STATUS_DONE,
    MAINTENANCE_STATUS_OPEN,
    MOTION_60FPS,
    MOTION_90FPS,
    MOTION_OFF,
    STATUS_ASSIGNED,
    STATUS_IN_STOCK,
    STATUS_MAINTENANCE,
    font_spec,
    get_device_glyph,
    get_theme_palette,
    get_ui_font,
    get_windows_dpi_scale,
    normalize_device_type,
)
from snsi_app.database import (
    DEFAULT_ADMIN_INITIAL_SECRET,
    DEFAULT_ADMIN_USERNAME,
    DatabaseManager,
)
from snsi_app.importers_exporters import (
    export_assets_to_csv,
    export_assets_to_printable_html,
    import_assets_from_json,
)


class SNSICoreTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self._tmp.name) / "test_assets.db"
        self.db = DatabaseManager(db_path=self.db_path)

    def tearDown(self) -> None:
        self.db.close()
        self._tmp.cleanup()

    def test_empty_initial_assets_and_default_admin_seed(self) -> None:
        self.assertTrue(self.db.is_connected())
        self.assertEqual(self.db.list_assets(), [])
        self.assertEqual(
            self.db.get_kpis(),
            {"total": 0, "assigned": 0, "in_stock": 0, "maintenance": 0},
        )
        # Default initial admin is seeded ONLY when user_accounts has zero users
        accounts = self.db.list_user_accounts()
        self.assertEqual(len(accounts), 1)
        admin_acc = accounts[0]
        self.assertEqual(admin_acc["username"], DEFAULT_ADMIN_USERNAME)
        self.assertTrue(self.db.has_default_admin_notice())
        self.assertTrue(self.db.verify_account_password(admin_acc["id"], DEFAULT_ADMIN_INITIAL_SECRET))
        self.assertFalse(self.db.verify_account_password(admin_acc["id"], "wrong-pass"))

        # Changing the admin password clears the first-run notice cleanly
        self.db.change_user_password(admin_acc["id"], DEFAULT_ADMIN_INITIAL_SECRET, "N3wStrongPass!")
        self.assertFalse(self.db.has_default_admin_notice())
        self.assertTrue(self.db.verify_account_password(admin_acc["id"], "N3wStrongPass!"))
        self.assertFalse(self.db.verify_account_password(admin_acc["id"], DEFAULT_ADMIN_INITIAL_SECRET))

    def test_crud_device_type_and_maintenance_status_restore(self) -> None:
        asset_id = self.db.create_asset(
            serial_number="SN-1001",
            designation="Dell Latitude 5440",
            beneficiary="Ahmed Ali",
            supplier="TechCorp",
            status=STATUS_ASSIGNED,
            receipt_date="2026-01-10",
            c12_voucher_no="C12-2026-01",
            device_type="Switch",
        )
        asset = self.db.get_asset_by_id(asset_id)
        self.assertIsNotNone(asset)
        assert asset is not None
        self.assertEqual(asset["status"], STATUS_ASSIGNED)
        self.assertEqual(asset["device_type"], "Switch")

        # Default device_type fallback check
        default_id = self.db.create_asset(
            serial_number="SN-1002",
            designation="OptiPlex 7010",
            beneficiary="",
            supplier="Dell",
            status=STATUS_IN_STOCK,
            receipt_date="2026-01-12",
            c12_voucher_no="C12-2026-02",
        )
        self.assertEqual(self.db.get_asset_by_id(default_id)["device_type"], DEFAULT_DEVICE_TYPE)

        # Opening a maintenance ticket must set asset status to Maintenance
        ticket_id = self.db.open_maintenance_ticket(
            asset_id=asset_id,
            issue_date="2026-02-01",
            description="Port failure",
            cost=45.0,
        )
        self.assertEqual(self.db.get_asset_by_id(asset_id)["status"], STATUS_MAINTENANCE)

        logs = self.db.list_maintenance_logs(status_filter=MAINTENANCE_STATUS_OPEN)
        self.assertEqual(len(logs), 1)
        self.assertEqual(logs[0]["device_type"], "Switch")

        # Resolving must mark ticket done and restore original Assigned status
        restored = self.db.resolve_maintenance_ticket(
            ticket_id=ticket_id,
            action_taken="Replaced SFP module",
            cost=50.0,
        )
        self.assertEqual(restored, STATUS_ASSIGNED)
        self.assertEqual(self.db.get_asset_by_id(asset_id)["status"], STATUS_ASSIGNED)
        done_logs = self.db.list_maintenance_logs(status_filter=MAINTENANCE_STATUS_DONE)
        self.assertEqual(len(done_logs), 1)

    def test_json_import_bilingual_validation_and_duplicate_policy(self) -> None:
        json_file = Path(self._tmp.name) / "import.json"
        payload = [
            {
                "id": 999,
                "serial_number": "SN-2001",
                "designation": "HP EliteBook 840",
                "device_type": "وحدة مركزية",
                "beneficiary": "",
                "supplier": "Alpha IT",
                "status": "In Stock",
                "receipt_date": "2026-03-01",
                "c12_voucher_no": "C12-90",
            },
            {
                "الرقم": 888,
                "الرقم التسلسلي": "SN-2002",
                "التعيين": "طابعة ليزر",
                "صنف الجهاز": "طابعة",
                "المستفيد": "مصلحة المالية",
                "المزود": "المزود الوطني",
                "الحالة": "قيد الاستغلال",
                "تاريخ الاستلام": "2026-03-05",
                "رقم سند ال C12": "C12-91",
            },
            {
                "الرقم التسلسلي": "SN-2003",
                "التعيين": "SanDisk Extreme",
                "صنف الجهاز": "Flash disque",
                "الحالة": "في المخزن",
                "رقم سند الـ C12": "C12-92",
            },
            {
                "serial_number": "",
                "designation": "Missing Serial",
                "status": "In Stock",
            },
        ]
        json_file.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")

        summary = import_assets_from_json(self.db, json_file)
        self.assertEqual(summary.imported, 3)
        self.assertEqual(summary.invalid, 1)
        self.assertEqual(summary.skipped, 0)

        # Verify incoming IDs (999, 888) were ignored and AUTOINCREMENT assigned 1, 2, 3
        assets = self.db.list_assets()
        ids = sorted(a["id"] for a in assets)
        self.assertEqual(ids, [1, 2, 3])
        self.assertEqual(self.db.get_asset_by_serial("SN-2001")["status"], STATUS_IN_STOCK)
        self.assertEqual(self.db.get_asset_by_serial("SN-2002")["device_type"], "طابعة")
        self.assertEqual(self.db.get_asset_by_serial("SN-2003")["device_type"], "Flash disque")
        self.assertEqual(self.db.get_asset_by_serial("SN-2003")["c12_voucher_no"], "C12-92")

        # Re-import with updated beneficiary using "skip" policy
        payload[0]["beneficiary"] = "New User"
        json_file.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        skip_summary = import_assets_from_json(
            self.db, json_file, duplicate_resolver=lambda _c, _s: "skip"
        )
        self.assertEqual(skip_summary.skipped, 3)
        self.assertEqual(skip_summary.updated, 0)
        self.assertEqual(self.db.get_asset_by_serial("SN-2001")["beneficiary"], "")

        # Re-import using "update" policy
        upd_summary = import_assets_from_json(
            self.db, json_file, duplicate_resolver=lambda _c, _s: "update"
        )
        self.assertEqual(upd_summary.updated, 3)
        self.assertEqual(self.db.get_asset_by_serial("SN-2001")["beneficiary"], "New User")

    def test_backup_and_csv_export(self) -> None:
        self.db.create_asset(
            serial_number="SN-3001",
            designation="ThinkPad T14",
            beneficiary="Sara",
            supplier="Lenovo Partner",
            status=STATUS_IN_STOCK,
            receipt_date="2026-04-01",
            c12_voucher_no="C12-301",
            device_type="قرص صلب",
        )
        backup_dir = Path(self._tmp.name) / "backups"
        backup_file = self.db.backup_to_directory(backup_dir)
        self.assertTrue(backup_file.exists())
        self.assertGreater(backup_file.stat().st_size, 0)

        csv_out = export_assets_to_csv(self.db.list_assets(), Path(self._tmp.name) / "out.csv")
        self.assertTrue(csv_out.exists())
        content = csv_out.read_text(encoding="utf-8-sig")
        self.assertIn("SN-3001", content)
        self.assertIn("صنف الجهاز", content)
        self.assertIn("قرص صلب", content)
        self.assertIn("رقم سند ال C12", content)

    def test_breathing_math_and_motion_cadence(self) -> None:
        for t in (0.0, 1.75, 3.5, 5.25, 7.0):
            phase = compute_breath_phase(t, period_seconds=7.0)
            self.assertGreaterEqual(phase, 0.0)
            self.assertLessEqual(phase, 1.0)
        self.assertAlmostEqual(compute_breath_phase(0.0, 7.0), 0.0, places=5)
        self.assertAlmostEqual(compute_breath_phase(3.5, 7.0), 1.0, places=5)
        self.assertEqual(interpolate_hex("#000000", "#ffffff", 0.0), "#000000")
        self.assertEqual(interpolate_hex("#000000", "#ffffff", 1.0), "#ffffff")
        self.assertEqual(resolve_interval_ms(MOTION_90FPS), 11)
        self.assertEqual(resolve_interval_ms(MOTION_60FPS), 16)
        self.assertEqual(resolve_interval_ms(MOTION_OFF), 0)

    def test_beneficiaries_crud_and_sync(self) -> None:
        bid = self.db.create_beneficiary("مصلحة الموارد البشرية", department="الإدارة", phone="0550000000")
        self.db.create_asset(
            serial_number="SN-4001",
            designation="Monitor 24",
            beneficiary="مصلحة الموارد البشرية",
            supplier="LG",
            status=STATUS_ASSIGNED,
            receipt_date="2026-05-01",
            c12_voucher_no="C12-400",
            device_type="شاشة",
        )
        rows = self.db.list_beneficiaries()
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["asset_count"], 1)

        self.db.update_beneficiary(bid, "مصلحة الشؤون الإدارية", department="الإدارة", phone="0550000001")
        asset = self.db.get_asset_by_serial("SN-4001")
        self.assertEqual(asset["beneficiary"], "مصلحة الشؤون الإدارية")

        self.db.delete_beneficiary(bid)
        self.assertEqual(self.db.list_beneficiaries(), [])

    def test_per_device_history(self) -> None:
        aid = self.db.create_asset(
            serial_number="SN-5001",
            designation="ThinkPad X1",
            beneficiary="خالد",
            supplier="Lenovo",
            status=STATUS_ASSIGNED,
            receipt_date="2026-01-05",
            c12_voucher_no="C12-501",
            device_type="وحدة مركزية",
        )
        self.db.update_asset(
            asset_id=aid,
            serial_number="SN-5001",
            designation="ThinkPad X1",
            beneficiary="ياسين",
            supplier="Lenovo",
            status=STATUS_ASSIGNED,
            receipt_date="2026-01-05",
            c12_voucher_no="C12-501",
            device_type="وحدة مركزية",
        )
        tid = self.db.open_maintenance_ticket(aid, "2026-03-01", "Fan noise", cost=20.0)
        self.db.resolve_maintenance_ticket(tid, "Cleaned fan", cost=25.0)

        history = self.db.get_asset_history(aid)
        self.assertEqual(len(history["beneficiary_history"]), 2)
        names = [h["beneficiary_name"] for h in history["beneficiary_history"]]
        self.assertEqual(names, ["ياسين", "خالد"])
        self.assertEqual(history["beneficiary_history"][0]["unassigned_at"], "")
        self.assertNotEqual(history["beneficiary_history"][1]["unassigned_at"], "")
        self.assertEqual(len(history["maintenance_logs"]), 1)
        self.assertNotEqual(history["maintenance_logs"][0]["resolved_date"], "")

    def test_asset_filtering_by_beneficiary_status_designation_and_device_type(self) -> None:
        self.db.create_asset("SN-6001", "Dell Latitude", "علي", "Dell", STATUS_ASSIGNED, "2026-01-01", "C12-1", "وحدة مركزية")
        self.db.create_asset("SN-6002", "HP LaserJet", "نور", "HP", STATUS_IN_STOCK, "2026-01-02", "C12-2", "طابعة")
        self.db.create_asset("SN-6003", "Dell Latitude", "نور", "Dell", STATUS_MAINTENANCE, "2026-01-03", "C12-3", "شاشة")

        opts = self.db.get_filter_options()
        self.assertEqual(opts["designations"], ["Dell Latitude", "HP LaserJet"])
        self.assertEqual(set(opts["device_types"]), {"وحدة مركزية", "طابعة", "شاشة"})

        by_ben = self.db.list_assets(beneficiary_filter="نور")
        self.assertEqual({r["serial_number"] for r in by_ben}, {"SN-6002", "SN-6003"})

        by_status = self.db.list_assets(status_filter=STATUS_MAINTENANCE)
        self.assertEqual([r["serial_number"] for r in by_status], ["SN-6003"])

        by_des = self.db.list_assets(designation_filter="Dell Latitude")
        self.assertEqual({r["serial_number"] for r in by_des}, {"SN-6001", "SN-6003"})

        by_type = self.db.list_assets(device_type_filter="طابعة")
        self.assertEqual([r["serial_number"] for r in by_type], ["SN-6002"])

        html_out = export_assets_to_printable_html(
            by_des,
            Path(self._tmp.name) / "print_a4.html",
            lang="ar",
            filter_summary="التعيين: Dell Latitude",
        )
        html_txt = html_out.read_text(encoding="utf-8")
        self.assertIn("size: A4 landscape", html_txt)
        self.assertIn("Calibri", html_txt)
        self.assertIn("Times New Roman", html_txt)
        self.assertIn("صنف الجهاز", html_txt)
        self.assertIn("SN-6001", html_txt)

    def test_reference_palette_typography_and_device_categories(self) -> None:
        ref_light = get_theme_palette("light", "royal")
        self.assertEqual(ref_light["bg_root"], "#F4F6F9")
        self.assertEqual(ref_light["bg_surface"], "#FFFFFF")
        self.assertEqual(ref_light["border_subtle"], "#E5E7EB")
        self.assertEqual(ref_light["text_primary"], "#0F172A")
        self.assertEqual(ref_light["text_secondary"], "#64748B")
        self.assertEqual(ref_light["accent_primary"], "#2563EB")

        self.assertEqual(len(DEVICE_TYPES), 9)
        self.assertEqual(normalize_device_type("mouse"), "فأرة")
        self.assertEqual(normalize_device_type("Flash disque"), "Flash disque")
        self.assertEqual(normalize_device_type(""), DEFAULT_DEVICE_TYPE)

        self.assertEqual(get_ui_font(lang="ar", text="سجل العتاد"), FONT_ARABIC)
        self.assertEqual(get_ui_font(lang="en", text="SNSI Manager"), FONT_LATIN)
        self.assertEqual(font_spec("ar", 14, "bold", text="مرحباً"), ("Segoe UI", 14, "bold"))
        self.assertEqual(font_spec("en", 14, "bold", text="Welcome"), ("Segoe UI", 14, "bold"))
        self.assertGreaterEqual(font_spec("ar", 10)[1], 12)
        self.assertGreaterEqual(get_windows_dpi_scale(), 1.0)

        self.assertEqual(get_device_glyph("طابعة"), "🖨")
        self.assertEqual(get_device_glyph("وحدة مركزية"), "💻")
        self.assertEqual(get_device_glyph("شاشة"), "🖥")
        self.assertEqual(get_device_glyph("Switch"), "📡")
        self.assertEqual(get_device_glyph("قرص صلب"), "💾")
        self.assertEqual(get_device_glyph("Flash disque"), "🔌")

    def test_fresh_onboarding_without_seed_and_user_account(self) -> None:
        clean_path = Path(self._tmp.name) / "clean_onb.db"
        clean_db = DatabaseManager(db_path=clean_path, auto_seed_admin=False)
        try:
            self.assertFalse(clean_db.is_onboarding_completed())
            self.assertIsNone(clean_db.get_primary_user())

            uid = clean_db.create_user_account("أحمد", "بن علي", "ahmed.admin", "Secret123")
            self.assertGreater(uid, 0)
            self.assertTrue(clean_db.is_onboarding_completed())

            user = clean_db.get_primary_user()
            self.assertIsNotNone(user)
            assert user is not None
            self.assertEqual(user["first_name"], "أحمد")
            self.assertEqual(user["last_name"], "بن علي")
            self.assertEqual(user["username"], "ahmed.admin")
            self.assertTrue(clean_db.verify_user_password("ahmed.admin", "Secret123"))
            self.assertFalse(clean_db.verify_user_password("ahmed.admin", "WrongPass"))
        finally:
            clean_db.close()

    def test_multi_account_isolation_and_limit_of_four(self) -> None:
        clean_path = Path(self._tmp.name) / "multi_acc.db"
        mdb = DatabaseManager(db_path=clean_path, auto_seed_admin=False)
        try:
            id1 = mdb.create_user_account(
                "سارة",
                "أحمد",
                "sara.it",
                "Pass1111",
                role="IT Lead",
                avatar_data="preset:emerald",
                language="ar",
                theme="dark",
                motion_mode=MOTION_90FPS,
            )
            mdb.create_beneficiary("قسم المالية")
            mdb.create_asset("SN-A1-01", "Latitude 7440", "قسم المالية", "Dell", STATUS_ASSIGNED, "2026-06-01", "C12-101")

            id2 = mdb.create_user_account(
                "Karim",
                "Mansour",
                "karim.ops",
                "Pass2222",
                role="Ops",
                avatar_data="data:image/png;base64,iVBORw0KGgo=",
                language="en",
                theme="light",
                motion_mode=MOTION_60FPS,
            )
            self.assertEqual(mdb.active_account_id, id2)
            # Account 2 starts cleanly with zero assets or beneficiaries from Account 1
            self.assertEqual(mdb.list_assets(), [])
            self.assertEqual(mdb.list_beneficiaries(), [])
            self.assertEqual(mdb.get_kpis()["total"], 0)

            mdb.create_asset("SN-A2-01", "HP ZBook", "Ops Team", "HP", STATUS_IN_STOCK, "2026-06-02", "C12-202")
            self.assertEqual(len(mdb.list_assets()), 1)

            # Switch back to Account 1 and verify isolation
            mdb.set_active_account(id1)
            a1_assets = mdb.list_assets()
            self.assertEqual([a["serial_number"] for a in a1_assets], ["SN-A1-01"])

            # Profile update & preferences update including 90fps/60fps/off motion mode
            mdb.update_user_profile(id1, "سارة", "محمد", role="مديرة النظم", avatar_data="preset:sapphire")
            mdb.update_account_preferences(
                id1,
                language="en",
                theme="light",
                theme_preset="sapphire",
                breathing_enabled=False,
                motion_mode=MOTION_OFF,
            )
            u1 = mdb.get_user_by_id(id1)
            assert u1 is not None
            self.assertEqual(u1["last_name"], "محمد")
            self.assertEqual(u1["role"], "مديرة النظم")
            self.assertEqual(u1["avatar_data"], "preset:sapphire")
            self.assertEqual(u1["language"], "en")
            self.assertEqual(u1["theme"], "light")
            self.assertEqual(u1["breathing_enabled"], 0)
            self.assertEqual(u1["motion_mode"], MOTION_OFF)

            # Create accounts 3 and 4 -> 5th must fail with ValueError
            id3 = mdb.create_user_account("Nadia", "Khelifi", "nadia3", "Pass3333")
            id4 = mdb.create_user_account("Youssef", "Haddad", "youssef4", "Pass4444")
            self.assertEqual(len(mdb.list_user_accounts()), 4)
            self.assertGreater(id3, 0)
            self.assertGreater(id4, 0)

            with self.assertRaises(ValueError):
                mdb.create_user_account("Fifth", "User", "user5", "Pass5555")

            # Deleting Account 2 leaves Account 1's assets intact and frees a slot
            mdb.delete_user_account(id2)
            self.assertEqual(len(mdb.list_user_accounts()), 3)
            mdb.set_active_account(id1)
            self.assertEqual([a["serial_number"] for a in mdb.list_assets()], ["SN-A1-01"])
        finally:
            mdb.close()

    def test_database_backup_and_restore(self) -> None:
        aid = self.db.create_asset(
            "SN-BK-001",
            "Dell Optiplex 7010",
            "السكرتارية",
            "Dell",
            STATUS_ASSIGNED,
            "2026-07-01",
            "C12-901",
            "وحدة مركزية",
        )
        self.assertGreater(aid, 0)
        bdir = Path(self._tmp.name) / "backups"
        backup_path = self.db.backup_to_directory(bdir)
        self.assertTrue(backup_path.is_file())

        # Mutate DB after backup, then restore from backup snapshot
        self.db.delete_asset(aid)
        self.assertEqual(self.db.list_assets(), [])

        self.db.restore_from_backup(backup_path)
        restored = self.db.list_assets()
        self.assertEqual(len(restored), 1)
        self.assertEqual(restored[0]["serial_number"], "SN-BK-001")

        # Non-SNSI file must raise cleanly
        invalid_file = Path(self._tmp.name) / "invalid.db"
        invalid_file.write_bytes(b"not a valid sqlite database")
        with self.assertRaises(Exception):
            self.db.restore_from_backup(invalid_file)


if __name__ == "__main__":
    unittest.main()
