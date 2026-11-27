from rest_framework import serializers
from .models import Location, MovementEvent, Pallet, Shuttle


class PalletSerializer(serializers.ModelSerializer):
    location = serializers.CharField(source="location.code", allow_null=True, read_only=True)
    loaded_by = serializers.CharField(source="loaded_by.username", allow_null=True, read_only=True)

    class Meta:
        model = Pallet
        fields = (
            "id", "pallet_number", "barcode", "product_name", "quantity", "location",
            "status", "loaded_at", "unloaded_at", "loaded_by",
        )


class MovementEventSerializer(serializers.ModelSerializer):
    location = serializers.CharField(source="location.code")
    user = serializers.CharField(source="user.username", allow_null=True)

    class Meta:
        model = MovementEvent
        fields = ("id", "type", "pallet_number", "product_name", "quantity", "location", "user", "timestamp")


class ShuttleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Shuttle
        fields = ("identifier", "status", "battery_percent", "updated_at")
