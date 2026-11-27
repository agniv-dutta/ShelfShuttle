import secrets
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient, APITestCase
from .models import Location, MovementEvent, Pallet
from .services import load_pallet, unload_pallet

User = get_user_model()


class WarehouseServiceTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="loader", password="unused", role=User.Role.TECHNICIAN
        )
        self.transfer = Location.objects.create(code="A1", row=1, col="A", is_transfer=True)
        self.slot = Location.objects.create(code="B2", row=2, col="B")
        self.other = Location.objects.create(code="C2", row=2, col="C")

    def body(self, **overrides):
        payload = {
            "pallet_number": "PLT-01", "barcode": "BARC-1234", "product_name": "Widget",
            "quantity": 12, "location": "b2",
        }
        payload.update(overrides)
        return payload

    def test_load_unload_event_and_reuse(self):
        pallet = load_pallet(self.user, self.body())
        self.assertEqual(pallet.location, self.slot)
        self.assertEqual(MovementEvent.objects.count(), 1)
        unloaded = unload_pallet(self.user, "b2")
        self.assertEqual(unloaded.status, Pallet.Status.UNLOADED)
        self.assertIsNone(unloaded.location)
        self.assertEqual(MovementEvent.objects.count(), 2)
        reloaded = load_pallet(self.user, self.body(location="C2"))
        self.assertEqual(reloaded.pallet_number, "PLT-01")
        self.assertEqual(reloaded.location, self.other)

    def test_load_validates_required_formats_lengths_and_quantity(self):
        bad_inputs = [
            {"pallet_number": "bad value"}, {"pallet_number": "x" * 33},
            {"barcode": "abc"}, {"barcode": "bad value"},
            {"product_name": "   "}, {"product_name": "x" * 121},
            {"quantity": 0}, {"quantity": 100001}, {"quantity": 1.5},
            {"location": "Z9"}, {"location": " "},
        ]
        for overrides in bad_inputs:
            with self.subTest(overrides=overrides):
                with self.assertRaises(Exception) as context:
                    load_pallet(self.user, self.body(**overrides))
                self.assertEqual(getattr(context.exception, "status_code", None), 400)
        self.assertEqual(Pallet.objects.count(), 0)

    def test_load_conflicts_and_a1_is_not_storage(self):
        from config.exceptions import DomainError
        with self.assertRaises(DomainError) as transfer_error:
            load_pallet(self.user, self.body(location="A1"))
        self.assertEqual(transfer_error.exception.error_code, "INVALID_DESTINATION")
        load_pallet(self.user, self.body())
        with self.assertRaises(DomainError) as occupied_error:
            load_pallet(self.user, self.body(pallet_number="PLT-02", barcode="BARC-5678"))
        self.assertEqual(occupied_error.exception.error_code, "LOCATION_OCCUPIED")
        with self.assertRaises(DomainError) as pallet_error:
            load_pallet(self.user, self.body(location="C2"))
        self.assertEqual(pallet_error.exception.error_code, "DUPLICATE_PALLET")
        with self.assertRaises(DomainError) as barcode_error:
            load_pallet(self.user, self.body(
                location="C2", pallet_number="PLT-02", barcode="BARC-1234"
            ))
        self.assertEqual(barcode_error.exception.error_code, "DUPLICATE_BARCODE")

    def test_unload_empty_and_transfer_point_rejected(self):
        from config.exceptions import DomainError
        with self.assertRaises(DomainError) as empty_error:
            unload_pallet(self.user, "b2")
        self.assertEqual(empty_error.exception.error_code, "LOCATION_EMPTY")
        with self.assertRaises(DomainError) as transfer_error:
            unload_pallet(self.user, "A1")
        self.assertEqual(transfer_error.exception.error_code, "INVALID_DESTINATION")

    def test_api_load_normalizes_and_has_standard_conflict_error(self):
        client = APIClient()
        client.force_authenticate(self.user)
        response = client.post("/api/operations/load/", self.body(), format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["location"], "B2")
        conflict = client.post("/api/operations/load/", self.body(
            pallet_number="PLT-02", barcode="BARC-5678"
        ), format="json")
        self.assertEqual(conflict.status_code, 409)
        self.assertEqual(conflict.data["error"]["code"], "LOCATION_OCCUPIED")
