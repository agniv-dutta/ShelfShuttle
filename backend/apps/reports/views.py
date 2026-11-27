from datetime import timedelta
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.accounts.permissions import IsAdminOrAuditor
from apps.warehouse.models import Location, MovementEvent, Pallet, Shuttle
from apps.warehouse.serializers import MovementEventSerializer, PalletSerializer, ShuttleSerializer
from .models import OccupancySnapshot

HISTORY_DEFINITION = (
    "Each daily value is the end-of-day (23:59) count of occupied storage locations; free = 24 - occupied.\n"
    "Today's value is LIVE (computed from the current state) and may change until the day ends.\n"
    "Previous 6 days come from stored snapshots. Historical rows are synthetic sample data generated\n"
    "by a deterministic seed (fixed random seed) and are not derived from the current pallets."
)


class DashboardView(APIView):
    permission_classes = [IsAdminOrAuditor]

    def get(self, request):
        today = timezone.localdate()
        occupied = Pallet.objects.filter(
            status=Pallet.Status.IN_STOCK, location__is_transfer=False
        ).count()
        total_storage = Location.objects.filter(is_transfer=False).count() or 24
        history_by_date = {
            row.date: row for row in OccupancySnapshot.objects.filter(
                date__gte=today - timedelta(days=6), date__lt=today
            )
        }
        history = []
        latest_value = None
        for offset in range(6, -1, -1):
            date = today - timedelta(days=offset)
            if date == today:
                value = occupied
                source = "LIVE"
            elif date in history_by_date:
                snapshot = history_by_date[date]
                value = snapshot.occupied
                source = snapshot.source
            else:
                earlier = [row for day, row in history_by_date.items() if day < date]
                if earlier:
                    value = max(earlier, key=lambda row: row.date).occupied
                elif latest_value is not None:
                    value = latest_value
                else:
                    later = [row for day, row in history_by_date.items() if day > date]
                    value = min(later, key=lambda row: row.date).occupied if later else 0
                source = "FILL"
            latest_value = value
            history.append({
                "date": date.isoformat(), "occupied": value,
                "free": total_storage - value, "total_storage": total_storage, "source": source,
            })
        shuttle = Shuttle.objects.order_by("id").first()
        return Response({
            "current": {
                "occupied": occupied, "free": total_storage - occupied,
                "total_storage": total_storage, "occupancy_percent": round(occupied * 100 / total_storage, 1),
            },
            "history": history,
            "pallets": PalletSerializer(
                Pallet.objects.filter(status=Pallet.Status.IN_STOCK).select_related("location", "loaded_by"),
                many=True,
            ).data,
            "recent_events": MovementEventSerializer(
                MovementEvent.objects.select_related("location", "user").all()[:20], many=True
            ).data,
            "shuttle": ShuttleSerializer(shuttle).data if shuttle else None,
            "definitions": HISTORY_DEFINITION,
        })
