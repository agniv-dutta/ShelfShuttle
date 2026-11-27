from django.urls import path
from .views import LoginView, MeView, RefreshView, UserDetailView, UserListCreateView, SetPasswordView

urlpatterns = [
    path("auth/login/", LoginView.as_view(), name="login"),
    path("auth/refresh/", RefreshView.as_view(), name="token-refresh"),
    path("auth/me/", MeView.as_view(), name="me"),
    path("users/", UserListCreateView.as_view(), name="user-list"),
    path("users/<int:pk>/", UserDetailView.as_view(), name="user-detail"),
    path("users/<int:pk>/set-password/", SetPasswordView.as_view(), name="user-set-password"),
]
