import secrets
from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase
from apps.warehouse.models import Location, Shuttle

User = get_user_model()


def new_password():
    return "V9!" + secrets.token_urlsafe(16) + "kQ"


class AccountApiTests(APITestCase):
    def setUp(self):
        self.admin_password = new_password()
        self.admin = User.objects.create_user(
            username="manager", password=self.admin_password, role=User.Role.ADMIN
        )
        self.auditor = User.objects.create_user(
            username="watcher", password=new_password(), role=User.Role.AUDITOR
        )
        self.technician = User.objects.create_user(
            username="operator", password=new_password(), role=User.Role.TECHNICIAN
        )

    def authenticate_as(self, user):
        self.client.force_authenticate(user=user)

    def test_login_success_failure_and_inactive_token_rejection(self):
        response = self.client.post("/api/auth/login/", {
            "username": "manager", "password": self.admin_password,
        }, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["role"], "admin")
        self.assertNotIn("password", response.data["user"])
        self.assertEqual(self.client.post("/api/auth/login/", {
            "username": "manager", "password": "wrong",
        }, format="json").status_code, 401)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
        self.admin.is_active = False
        self.admin.save(update_fields=("is_active",))
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)
        self.assertEqual(self.client.post("/api/auth/refresh/", {
            "refresh": response.data["refresh"],
        }, format="json").status_code, 401)

    def test_user_management_create_set_password_and_casefold_username(self):
        self.authenticate_as(self.admin)
        password = new_password()
        created = self.client.post("/api/users/", {
            "username": "New_Auditor", "password": password, "role": "auditor",
        }, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        self.assertNotIn("password", created.data)
        duplicate = self.client.post("/api/users/", {
            "username": "new_auditor", "password": new_password(), "role": "technician",
        }, format="json")
        self.assertEqual(duplicate.status_code, 400)
        new_user_id = created.data["id"]
        replacement = new_password()
        changed = self.client.post(f"/api/users/{new_user_id}/set-password/", {
            "password": replacement,
        }, format="json")
        self.assertEqual(changed.status_code, 200)
        self.assertTrue(User.objects.get(pk=new_user_id).check_password(replacement))
        self.assertEqual(self.client.post(f"/api/users/{new_user_id}/set-password/", {
            "password": "short",
        }, format="json").status_code, 400)

    def test_admin_cannot_delete_self_or_remove_last_admin(self):
        self.authenticate_as(self.admin)
        self.assertEqual(self.client.delete(f"/api/users/{self.admin.pk}/").status_code, 400)
        self.assertEqual(self.client.patch(
            f"/api/users/{self.admin.pk}/", {"is_active": False}, format="json"
        ).status_code, 400)
        self.assertEqual(self.client.patch(
            f"/api/users/{self.admin.pk}/", {"role": "auditor"}, format="json"
        ).status_code, 400)
        self.assertEqual(self.client.delete(f"/api/users/{self.auditor.pk}/").status_code, 204)

    def test_role_permissions_on_protected_routes(self):
        Location.objects.create(code="B2", row=2, col="B")
        Location.objects.create(code="C2", row=2, col="C")
        Shuttle.objects.create(identifier="SHUTTLE-01", status="IDLE", battery_percent=87)
        routes = ["/api/warehouse/", "/api/pallets/", "/api/shuttle/"]
        for user in (self.admin, self.auditor, self.technician):
            self.authenticate_as(user)
            for route in routes:
                self.assertEqual(self.client.get(route).status_code, 200, (user.role, route))

        self.authenticate_as(self.admin)
        self.assertEqual(self.client.get("/api/dashboard/").status_code, 200)
        self.assertEqual(self.client.get("/api/operations/").status_code, 200)
        self.assertEqual(self.client.get("/api/users/").status_code, 200)
        self.assertEqual(self.client.post("/api/operations/load/", {
            "pallet_number": "ADMIN-LOAD", "barcode": "ADMIN-1234", "product_name": "Box",
            "quantity": 1, "location": "B2",
        }, format="json").status_code, 201)

        self.authenticate_as(self.auditor)
        self.assertEqual(self.client.get("/api/dashboard/").status_code, 200)
        self.assertEqual(self.client.get("/api/operations/").status_code, 200)
        self.assertEqual(self.client.get("/api/users/").status_code, 403)
        self.assertEqual(self.client.post("/api/operations/load/", {
            "pallet_number": "AUDIT-LOAD", "barcode": "AUDIT-1234", "product_name": "Box",
            "quantity": 1, "location": "C2",
        }, format="json").status_code, 403)

        self.authenticate_as(self.technician)
        self.assertEqual(self.client.get("/api/dashboard/").status_code, 403)
        self.assertEqual(self.client.get("/api/operations/").status_code, 403)
        self.assertEqual(self.client.get("/api/users/").status_code, 403)
        self.assertEqual(self.client.post("/api/operations/load/", {
            "pallet_number": "TECH-LOAD", "barcode": "TECH-1234", "product_name": "Box",
            "quantity": 1, "location": "C2",
        }, format="json").status_code, 201)
        self.assertEqual(self.client.post("/api/operations/unload/", {"location": "C2"}).status_code, 200)

    def test_user_admin_only_endpoint_returns_standard_error(self):
        self.authenticate_as(self.auditor)
        response = self.client.get("/api/users/")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(set(response.data), {"error"})
        self.assertEqual(set(response.data["error"]), {"code", "message", "fields"})
