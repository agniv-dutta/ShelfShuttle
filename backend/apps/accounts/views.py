from django.contrib.auth import get_user_model
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenRefreshView
from rest_framework_simplejwt.authentication import JWTAuthentication
from config.exceptions import DomainError
from .permissions import IsAdmin
from .serializers import (
    ActiveUserTokenRefreshSerializer, AdminUserSerializer, LoginSerializer, PublicUserSerializer, SetPasswordSerializer,
    UserPatchSerializer,
)

User = get_user_model()


class LoginView(APIView):
    permission_classes = []
    authentication_classes = [JWTAuthentication]

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        return Response(serializer.validated_data)


class RefreshView(TokenRefreshView):
    permission_classes = []
    authentication_classes = []
    serializer_class = ActiveUserTokenRefreshSerializer


class MeView(APIView):
    def get(self, request):
        return Response(PublicUserSerializer(request.user).data)


class UserListCreateView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        return Response(PublicUserSerializer(
            User.objects.all().order_by("username"), many=True
        ).data)

    def post(self, request):
        serializer = AdminUserSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(PublicUserSerializer(serializer.save()).data, status=status.HTTP_201_CREATED)


class UserDetailView(APIView):
    permission_classes = [IsAdmin]

    def patch(self, request, pk):
        user = get_object_or_404(User, pk=pk)
        if user.pk == request.user.pk and request.data.get("is_active") is False:
            raise DomainError("SELF_DEACTIVATION_BLOCKED", "An admin cannot deactivate their own account.", 400)
        serializer = UserPatchSerializer(user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        if user.pk == request.user.pk and serializer.validated_data.get("is_active") is False:
            raise DomainError("SELF_DEACTIVATION_BLOCKED", "An admin cannot deactivate their own account.", 400)
        serializer.save()
        return Response(PublicUserSerializer(user).data)

    @transaction.atomic
    def delete(self, request, pk):
        user = get_object_or_404(User.objects.select_for_update(), pk=pk)
        if user.pk == request.user.pk:
            raise DomainError("SELF_DELETE_BLOCKED", "An admin cannot delete their own account.", 400)
        if user.role == User.Role.ADMIN and user.is_active and User.objects.filter(
            role=User.Role.ADMIN, is_active=True
        ).count() <= 1:
            raise DomainError("LAST_ADMIN", "The last active admin cannot be removed.", 400)
        user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class SetPasswordView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        user = get_object_or_404(User, pk=pk)
        serializer = SetPasswordSerializer(data=request.data, context={"user": user})
        serializer.is_valid(raise_exception=True)
        user.set_password(serializer.validated_data["password"])
        user.save(update_fields=("password",))
        return Response(PublicUserSerializer(user).data)
