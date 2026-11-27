from django.db.models import Prefetch
from django.db.models import Max
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.accounts.permissions import IsAdminOrAuditor, IsAdminOrTechnician, IsAnyRole
from .models import Location, MovementEvent, Pallet, Shuttle
from .serializers import MovementEventSerializer, PalletSerializer, ShuttleSerializer
from .services import load_pallet, unload_pallet
from config.exceptions import DomainError


class WarehouseView(APIView):
    permission_classes = [IsAnyRole]

    def get(self, request):
        locations = Location.objects.prefetch_related(
            Prefetch("pallets", queryset=Pallet.objects.filter(status=Pallet.Status.IN_STOCK).select_related("loaded_by"))
        ).order_by("row", "col")
        payload = []
        occupied = 0
        for location in locations:
            pallet = next(iter(location.pallets.all()), None)
            occupied += int(not location.is_transfer and pallet is not None)
            payload.append({
                "code": location.code, "row": location.row, "col": location.col,
                "is_transfer": location.is_transfer, "occupied": pallet is not None,
                "pallet": PalletSerializer(pallet).data if pallet else None,
            })
        last_event = MovementEvent.objects.aggregate(last=Max("timestamp"))["last"]
        last_location_update = Location.objects.aggregate(last=Max("updated_at"))["last"]
        updated_at = max(
            (value for value in (last_event, last_location_update) if value is not None),
            default=timezone.now(),
        )
        return Response({
            "locations": payload,
            "summary": {"occupied": occupied, "free": 24 - occupied, "total_storage": 24},
            "updated_at": updated_at,
        })


class PalletListView(generics.ListAPIView):
    serializer_class = PalletSerializer
    permission_classes = [IsAnyRole]

    def get_queryset(self):
        queryset = Pallet.objects.filter(status=Pallet.Status.IN_STOCK).select_related("location", "loaded_by")
        search = self.request.query_params.get("search", "").strip()
        if search:
            from django.db.models import Q
            queryset = queryset.filter(
                Q(pallet_number__icontains=search) | Q(barcode__icontains=search) |
                Q(product_name__icontains=search)
            )
        return queryset


class PalletDetailView(generics.RetrieveAPIView):
    serializer_class = PalletSerializer
    permission_classes = [IsAnyRole]
    queryset = Pallet.objects.select_related("location", "loaded_by")


class LoadView(APIView):
    permission_classes = [IsAdminOrTechnician]

    def post(self, request):
        pallet = load_pallet(request.user, request.data)
        return Response(PalletSerializer(pallet).data, status=status.HTTP_201_CREATED)


class UnloadView(APIView):
    permission_classes = [IsAdminOrTechnician]

    def post(self, request):
        if "location" not in request.data:
            raise DomainError("VALIDATION_ERROR", "Request validation failed.", 400,
                              {"location": ["This field is required."]})
        pallet = unload_pallet(request.user, request.data["location"])
        return Response(PalletSerializer(pallet).data)


class MovementListView(generics.ListAPIView):
    serializer_class = MovementEventSerializer
    permission_classes = [IsAdminOrAuditor]
    queryset = MovementEvent.objects.select_related("location", "user").all()


class ShuttleView(APIView):
    permission_classes = [IsAnyRole]

    def get(self, request):
        shuttle = Shuttle.objects.order_by("id").first()
        if shuttle is None:
            raise DomainError("SHUTTLE_UNAVAILABLE", "Shuttle status has not been initialized.", 503)
        return Response(ShuttleSerializer(shuttle).data)
