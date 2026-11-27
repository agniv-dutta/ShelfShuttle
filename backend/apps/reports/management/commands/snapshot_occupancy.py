from django.core.management.base import BaseCommand
from django.utils import timezone
from apps.warehouse.models import Location, Pallet
from apps.reports.models import OccupancySnapshot


class Command(BaseCommand):
    help = "Upsert today's end-of-day occupancy snapshot."

    def handle(self, *args, **options):
        total = Location.objects.filter(is_transfer=False).count() or 24
        occupied = Pallet.objects.filter(
            status=Pallet.Status.IN_STOCK, location__is_transfer=False
        ).count()
        OccupancySnapshot.objects.update_or_create(
            date=timezone.localdate(),
            defaults={
                "occupied": occupied, "free": total - occupied, "total_storage": total,
                "source": OccupancySnapshot.Source.JOB,
            },
        )
        self.stdout.write(self.style.SUCCESS(f"Saved occupancy for {timezone.localdate()}."))
