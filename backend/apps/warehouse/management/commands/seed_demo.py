import os
import random
import re
from datetime import timedelta
from django.contrib.auth import password_validation
from django.core.management.base import BaseCommand, CommandError
from django.core.exceptions import ValidationError
from django.utils import timezone
from apps.accounts.models import User
from apps.reports.models import OccupancySnapshot
from apps.warehouse.models import Location, MovementEvent, Pallet, Shuttle


class Command(BaseCommand):
    help = "Create or update reproducible ShelfShuttle evaluation data."

    def handle(self, *args, **options):
        definitions = [
            ("ADMIN", "demo_admin", User.Role.ADMIN),
            ("AUDITOR", "demo_auditor", User.Role.AUDITOR),
            ("TECHNICIAN", "demo_technician", User.Role.TECHNICIAN),
        ]
        credentials = []
        for suffix, default_username, role in definitions:
            username = os.getenv(f"EVAL_{suffix}_USERNAME", default_username).strip()
            password = os.getenv(f"EVAL_{suffix}_PASSWORD")
            if not username or not password:
                raise CommandError(
                    f"EVAL_{suffix}_PASSWORD is required; set EVAL_{suffix}_USERNAME optionally."
                )
            if len(password) < 12 or len(password) > 128 or re.search(r"\s", password):
                raise CommandError(f"EVAL_{suffix}_PASSWORD must be 12-128 characters with no whitespace.")
            credentials.append((username, password, role))

        for username, password, role in credentials:
            user = User.objects.filter(username__iexact=username).first()
            if user is None:
                user = User(username=username)
            user.username = username
            user.role = role
            user.is_active = True
            try:
                password_validation.validate_password(password, user=user)
            except ValidationError as exc:
                # The policy is length and whitespace based; Django's similarity/common-password
                # checks are intentionally reported, not bypassed.
                raise CommandError(f"Password for {username} is rejected: {'; '.join(exc.messages)}")
            user.set_password(password)
            user.save()

        for row in range(1, 6):
            for col_index, col in enumerate("ABCDE", start=1):
                code = f"{col}{row}"
                Location.objects.update_or_create(
                    code=code,
                    defaults={"row": row, "col": col, "is_transfer": code == "A1"},
                )
        shuttle, created = Shuttle.objects.get_or_create(
            identifier="SHUTTLE-01",
            defaults={"status": "IDLE", "battery_percent": 87},
        )

        self._seed_pallets()
        rng = random.Random(20261127)
        today = timezone.localdate()
        for offset in range(6, 0, -1):
            date = today - timedelta(days=offset)
            occupied = rng.randint(6, 17)
            OccupancySnapshot.objects.get_or_create(
                date=date,
                defaults={
                    "occupied": occupied, "free": 24 - occupied, "total_storage": 24,
                    "source": OccupancySnapshot.Source.SEED,
                },
            )
        self.stdout.write(self.style.SUCCESS(
            f"Seed complete: {Location.objects.count()} locations, "
            f"{Pallet.objects.filter(status=Pallet.Status.IN_STOCK).count()} in-stock pallets, "
            f"{OccupancySnapshot.objects.count()} snapshots."
        ))

    def _seed_pallets(self):
        technician = User.objects.filter(role=User.Role.TECHNICIAN).order_by("id").first()
        if technician is None:
            return
        product_names = [
            "Packing Tape", "Shipping Labels", "Bubble Wrap", "Cardboard Boxes",
            "Stretch Film", "Mailers", "Safety Gloves", "Thermal Paper",
        ]
        storage_locations = list(Location.objects.filter(is_transfer=False).order_by("code"))
        for index, product_name in enumerate(product_names, start=1):
            pallet_number = f"DEMO-PALLET-{index:02d}"
            if Pallet.objects.filter(pallet_number=pallet_number).exists():
                continue
            occupied_ids = Pallet.objects.filter(status=Pallet.Status.IN_STOCK).values_list(
                "location_id", flat=True
            )
            available = next((loc for loc in storage_locations if loc.pk not in occupied_ids), None)
            if available is None:
                break
            pallet = Pallet.objects.create(
                pallet_number=pallet_number, barcode=f"DEMO-BARCODE-{index:02d}",
                product_name=product_name, quantity=10 * index, location=available,
                status=Pallet.Status.IN_STOCK, loaded_at=timezone.now(), loaded_by=technician,
            )
            MovementEvent.objects.create(
                type=MovementEvent.EventType.LOAD, pallet=pallet, location=available, user=technician,
                pallet_number=pallet.pallet_number, product_name=pallet.product_name,
                quantity=pallet.quantity,
            )
