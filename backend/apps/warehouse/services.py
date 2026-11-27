import re
from django.db import IntegrityError, OperationalError, connection, transaction
from django.utils import timezone
from rest_framework import serializers
from config.exceptions import DomainError
from .models import Location, MovementEvent, Pallet


def _trim_string(value, field, minimum, maximum, pattern=None):
    if not isinstance(value, str):
        raise serializers.ValidationError({field: ["This field must be a string."]})
    value = value.strip()
    if not minimum <= len(value) <= maximum:
        raise serializers.ValidationError({field: [f"Ensure this field is {minimum}-{maximum} characters long."]})
    if pattern and not re.fullmatch(pattern, value):
        raise serializers.ValidationError({field: ["Use only letters, numbers, hyphens, and underscores."]})
    return value


def _validated_load(data):
    errors = {}
    try:
        pallet_number = _trim_string(data.get("pallet_number"), "pallet_number", 1, 32, r"[A-Za-z0-9_-]+")
    except serializers.ValidationError as exc:
        errors["pallet_number"] = exc.detail["pallet_number"]
    try:
        barcode = _trim_string(data.get("barcode"), "barcode", 4, 64, r"[A-Za-z0-9_-]+")
    except serializers.ValidationError as exc:
        errors["barcode"] = exc.detail["barcode"]
    try:
        product_name = _trim_string(data.get("product_name"), "product_name", 1, 120)
    except serializers.ValidationError as exc:
        errors["product_name"] = exc.detail["product_name"]
    quantity = data.get("quantity")
    if isinstance(quantity, bool) or not (
        isinstance(quantity, int) or (isinstance(quantity, str) and quantity.isdigit())
    ):
        errors["quantity"] = ["A valid integer is required."]
    else:
        quantity = int(quantity)
        if not 1 <= quantity <= 100000:
            errors["quantity"] = ["Quantity must be between 1 and 100000."]
    location_code = data.get("location")
    if not isinstance(location_code, str) or not location_code.strip():
        errors["location"] = ["A location is required."]
    else:
        location_code = location_code.strip().upper()
        if not re.fullmatch(r"[A-E][1-5]", location_code):
            errors["location"] = ["Enter a valid location code such as B2."]
    if errors:
        raise serializers.ValidationError(errors)
    return pallet_number, barcode, product_name, quantity, location_code


@transaction.atomic
def load_pallet(user, data):
    pallet_number, barcode, product_name, quantity, location_code = _validated_load(data)
    try:
        location = Location.objects.select_for_update().get(code=location_code)
    except Location.DoesNotExist:
        raise DomainError("INVALID_DESTINATION", "The destination location does not exist.", 400,
                          {"location": ["Unknown location."]})
    if location.is_transfer:
        raise DomainError("INVALID_DESTINATION", "A1 is the transfer point, not a storage destination.", 400)
    if Pallet.objects.filter(location=location, status=Pallet.Status.IN_STOCK).exists():
        raise DomainError("LOCATION_OCCUPIED", "The destination location is occupied.", 409)
    if Pallet.objects.filter(pallet_number=pallet_number, status=Pallet.Status.IN_STOCK).exists():
        raise DomainError("DUPLICATE_PALLET", "This pallet number is already in stock.", 409)
    if Pallet.objects.filter(barcode=barcode, status=Pallet.Status.IN_STOCK).exists():
        raise DomainError("DUPLICATE_BARCODE", "This barcode is already in stock.", 409)
    try:
        pallet = Pallet.objects.create(
            pallet_number=pallet_number, barcode=barcode, product_name=product_name,
            quantity=quantity, location=location, status=Pallet.Status.IN_STOCK,
            loaded_at=timezone.now(), loaded_by=user,
        )
    except IntegrityError:
        raise DomainError("STATE_CONFLICT", "The warehouse state changed; retry the operation.", 409)
    except OperationalError:
        if connection.vendor != "sqlite":
            raise
        raise DomainError("STATE_CONFLICT", "The warehouse state changed; retry the operation.", 409)
    MovementEvent.objects.create(
        type=MovementEvent.EventType.LOAD, pallet=pallet, location=location, user=user,
        pallet_number=pallet.pallet_number, product_name=pallet.product_name, quantity=pallet.quantity,
    )
    return pallet


@transaction.atomic
def unload_pallet(user, location_code):
    if not isinstance(location_code, str) or not location_code.strip():
        raise serializers.ValidationError({"location": ["A location is required."]})
    location_code = location_code.strip().upper()
    if not re.fullmatch(r"[A-E][1-5]", location_code):
        raise serializers.ValidationError({"location": ["Enter a valid location code such as B2."]})
    try:
        location = Location.objects.select_for_update().get(code=location_code)
    except Location.DoesNotExist:
        raise DomainError("INVALID_DESTINATION", "The location does not exist.", 400,
                          {"location": ["Unknown location."]})
    if location.is_transfer:
        raise DomainError("INVALID_DESTINATION", "A1 is the transfer point, not a storage location.", 400)
    try:
        pallet = Pallet.objects.select_for_update().get(location=location, status=Pallet.Status.IN_STOCK)
    except Pallet.DoesNotExist:
        raise DomainError("LOCATION_EMPTY", "The location is empty.", 409)
    pallet.status = Pallet.Status.UNLOADED
    pallet.location = None
    pallet.unloaded_at = timezone.now()
    pallet.unloaded_by = user
    pallet.save(update_fields=("status", "location", "unloaded_at", "unloaded_by"))
    MovementEvent.objects.create(
        type=MovementEvent.EventType.UNLOAD, pallet=pallet, location=location, user=user,
        pallet_number=pallet.pallet_number, product_name=pallet.product_name, quantity=pallet.quantity,
    )
    return pallet
