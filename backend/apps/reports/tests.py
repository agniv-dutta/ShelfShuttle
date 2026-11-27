import os
import secrets
from datetime import timedelta
from unittest.mock import patch
from django.core.management import call_command, CommandError
from django.test import TestCase
from django.utils import timezone
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from apps.warehouse.models import Location, Pallet, MovementEvent, Shuttle
from .models import OccupancySnapshot

User = get_user_model()


def demo_env():
    environment = {}
    for role in ("ADMIN", "AUDITOR", "TECHNICIAN"):
        environment[f"EVAL_{role}_USERNAME"] = f"seed_{role.lower()}"
        environment[f"EVAL_{role}_PASSWORD"] = "N6!" + secrets.token_urlsafe(18) + "zP"
    return environment


class ReportsTests(TestCase):
    def test_dashboard_history_order_today_live_and_permissions(self):
        admin = User.objects.create_user(username="admin-report", password="unused", role="admin")
        auditor = User.objects.create_user(username="auditor-report", password="unused", role="auditor")
        technician = User.objects.create_user(username="tech-report", password="unused", role="technician")
        for row in range(1, 6):
            for col_index, col in enumerate("ABCDE", start=1):
                Location.objects.create(code=f"{col}{row}", row=row, col=col, is_transfer=row == 1 and col == "A")
        today = timezone.localdate()
        for offset in range(1, 7):
            OccupancySnapshot.objects.create(
                date=today - timedelta(days=offset), occupied=offset, free=24-offset,
                total_storage=24, source="SEED",
            )
        Pallet.objects.create(
            pallet_number="NOW-01", barcode="NOW-1234", product_name="Live pallet", quantity=1,
            location=Location.objects.get(code="B1"), loaded_at=timezone.now(), loaded_by=technician,
        )
        client = APIClient()
        client.force_authenticate(auditor)
        response = client.get("/api/dashboard/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["history"]), 7)
        self.assertEqual(response.data["history"][-1]["date"], today.isoformat())
        self.assertEqual(response.data["history"][-1]["occupied"], 1)
        self.assertEqual(response.data["history"][-1]["source"], "LIVE")
        self.assertEqual([x["occupied"] for x in response.data["history"][:-1]], [6, 5, 4, 3, 2, 1])
        self.assertIsInstance(response.data["definitions"], str)
        client.force_authenticate(technician)
        self.assertEqual(client.get("/api/dashboard/").status_code, 403)

    def test_seed_is_idempotent_and_requires_passwords(self):
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(CommandError):
                call_command("seed_demo")
        env = demo_env()
        with patch.dict(os.environ, env, clear=False):
            call_command("seed_demo", verbosity=0)
            first = (User.objects.count(), Location.objects.count(), Pallet.objects.count(),
                     MovementEvent.objects.count(), Shuttle.objects.count(), OccupancySnapshot.objects.count())
            call_command("seed_demo", verbosity=0)
            second = (User.objects.count(), Location.objects.count(), Pallet.objects.count(),
                      MovementEvent.objects.count(), Shuttle.objects.count(), OccupancySnapshot.objects.count())
        self.assertEqual(first, second)
        self.assertEqual(first[:5], (3, 25, 8, 8, 1))
        self.assertEqual(first[5], 6)

    def test_snapshot_command_upserts_today(self):
        user = User.objects.create_user(username="snapshot-user", password="unused", role="technician")
        for row in range(1, 6):
            for col_index, col in enumerate("ABCDE", start=1):
                Location.objects.create(
                    code=f"{col}{row}", row=row, col=col, is_transfer=row == 1 and col == "A"
                )
        Pallet.objects.create(
            pallet_number="SNAP-01", barcode="SNAP-1234", product_name="Sample", quantity=1,
            location=Location.objects.get(code="B1"), loaded_at=timezone.now(), loaded_by=user,
        )
        call_command("snapshot_occupancy", verbosity=0)
        snapshot = OccupancySnapshot.objects.get(date=timezone.localdate())
        self.assertEqual((snapshot.occupied, snapshot.free, snapshot.source), (1, 23, "JOB"))
        Pallet.objects.create(
            pallet_number="SNAP-02", barcode="SNAP-5678", product_name="Sample", quantity=1,
            location=Location.objects.get(code="C1"), loaded_at=timezone.now(), loaded_by=user,
        )
        call_command("snapshot_occupancy", verbosity=0)
        snapshot.refresh_from_db()
        self.assertEqual(OccupancySnapshot.objects.filter(date=timezone.localdate()).count(), 1)
        self.assertEqual(snapshot.occupied, 2)
