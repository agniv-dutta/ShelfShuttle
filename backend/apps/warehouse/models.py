from django.conf import settings
from django.db import models
from django.db.models import Q


class Location(models.Model):
    code = models.CharField(max_length=2, unique=True)
    row = models.PositiveSmallIntegerField()
    col = models.CharField(max_length=1)
    is_transfer = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("row", "col")

    def __str__(self):
        return self.code


class Pallet(models.Model):
    class Status(models.TextChoices):
        IN_STOCK = "IN_STOCK", "In stock"
        UNLOADED = "UNLOADED", "Unloaded"

    pallet_number = models.CharField(max_length=32)
    barcode = models.CharField(max_length=64)
    product_name = models.CharField(max_length=120)
    quantity = models.PositiveIntegerField()
    location = models.ForeignKey(
        Location, null=True, blank=True, on_delete=models.PROTECT, related_name="pallets"
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.IN_STOCK)
    loaded_at = models.DateTimeField()
    unloaded_at = models.DateTimeField(null=True, blank=True)
    loaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="loaded_pallets"
    )
    unloaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="unloaded_pallets"
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("location",), condition=Q(status="IN_STOCK", location__isnull=False),
                name="one_in_stock_pallet_per_location",
            ),
            models.UniqueConstraint(
                fields=("pallet_number",), condition=Q(status="IN_STOCK"), name="unique_stock_pallet_number"
            ),
            models.UniqueConstraint(
                fields=("barcode",), condition=Q(status="IN_STOCK"), name="unique_stock_barcode"
            ),
            models.CheckConstraint(
                condition=(Q(status="IN_STOCK", location__isnull=False) |
                           Q(status="UNLOADED", location__isnull=True)),
                name="pallet_stock_requires_location",
            ),
        ]
        ordering = ("-loaded_at",)

    def __str__(self):
        return self.pallet_number


class MovementEvent(models.Model):
    class EventType(models.TextChoices):
        LOAD = "LOAD", "Load"
        UNLOAD = "UNLOAD", "Unload"

    type = models.CharField(max_length=8, choices=EventType.choices)
    pallet = models.ForeignKey(Pallet, on_delete=models.PROTECT, related_name="events")
    location = models.ForeignKey(Location, on_delete=models.PROTECT, related_name="events")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="movement_events"
    )
    timestamp = models.DateTimeField(auto_now_add=True)
    pallet_number = models.CharField(max_length=32)
    product_name = models.CharField(max_length=120)
    quantity = models.PositiveIntegerField()

    class Meta:
        ordering = ("-timestamp", "-id")


class Shuttle(models.Model):
    identifier = models.CharField(max_length=32, unique=True, default="SHUTTLE-01")
    status = models.CharField(
        max_length=16,
        choices=[("IDLE", "Idle"), ("MOVING", "Moving"), ("CHARGING", "Charging"), ("ERROR", "Error")],
        default="IDLE",
    )
    battery_percent = models.PositiveSmallIntegerField(default=87)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.CheckConstraint(
            condition=Q(battery_percent__gte=0) & Q(battery_percent__lte=100),
            name="shuttle_battery_0_100",
        )]
