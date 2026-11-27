from django.urls import path
from .views import (
    LoadView, MovementListView, PalletDetailView, PalletListView, ShuttleView, UnloadView, WarehouseView,
)

urlpatterns = [
    path("warehouse/", WarehouseView.as_view(), name="warehouse"),
    path("pallets/", PalletListView.as_view(), name="pallet-list"),
    path("pallets/<int:pk>/", PalletDetailView.as_view(), name="pallet-detail"),
    path("operations/load/", LoadView.as_view(), name="load"),
    path("operations/unload/", UnloadView.as_view(), name="unload"),
    path("operations/", MovementListView.as_view(), name="operations"),
    path("shuttle/", ShuttleView.as_view(), name="shuttle"),
]
