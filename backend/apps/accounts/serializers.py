import re
from django.contrib.auth import authenticate, password_validation
from django.contrib.auth.hashers import make_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from .models import User


def validate_password_value(password, user=None):
    if not isinstance(password, str) or not 12 <= len(password) <= 128 or re.search(r"\s", password):
        raise serializers.ValidationError(
            "Password must be 12-128 characters and contain no whitespace."
        )
    try:
        password_validation.validate_password(password, user=user)
    except DjangoValidationError as exc:
        raise serializers.ValidationError(list(exc.messages))
    return password


class PublicUserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ("id", "username", "role", "is_active")


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        user = authenticate(
            request=self.context.get("request"),
            username=attrs["username"],
            password=attrs["password"],
        )
        if not user or not user.is_active:
            raise AuthenticationFailed("Invalid username or password.")
        refresh = RefreshToken.for_user(user)
        return {
            "access": str(refresh.access_token),
            "refresh": str(refresh),
            "user": PublicUserSerializer(user).data,
        }


class ActiveUserTokenRefreshSerializer(TokenRefreshSerializer):
    def validate(self, attrs):
        token = RefreshToken(attrs["refresh"])
        user_id = token.get(api_settings.USER_ID_CLAIM)
        if not User.objects.filter(
            **{api_settings.USER_ID_FIELD: user_id, "is_active": True}
        ).exists():
            raise AuthenticationFailed("User account is inactive or unavailable.")
        return super().validate(attrs)


class AdminUserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=True, trim_whitespace=False)
    role = serializers.ChoiceField(choices=[("auditor", "Auditor"), ("technician", "Technician")])

    class Meta:
        model = User
        fields = ("id", "username", "password", "role", "is_active")
        read_only_fields = ("id",)

    def validate_username(self, value):
        if User.objects.filter(username__iexact=value).exclude(pk=getattr(self.instance, "pk", None)).exists():
            raise serializers.ValidationError("A user with this username already exists.")
        return value

    def validate_password(self, value):
        candidate = self.instance or User(username=self.initial_data.get("username", ""))
        return validate_password_value(value, candidate)

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        validated_data.pop("password", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save()
        return instance


class UserPatchSerializer(serializers.ModelSerializer):
    role = serializers.ChoiceField(
        choices=[("auditor", "Auditor"), ("technician", "Technician")],
        required=False,
    )

    class Meta:
        model = User
        fields = ("username", "role", "is_active")

    def validate_username(self, value):
        if User.objects.filter(username__iexact=value).exclude(pk=self.instance.pk).exists():
            raise serializers.ValidationError("A user with this username already exists.")
        return value

    def validate(self, attrs):
        user = self.instance
        next_role = attrs.get("role", user.role)
        next_active = attrs.get("is_active", user.is_active)
        if user.role == User.Role.ADMIN and user.is_active:
            demoting = next_role != User.Role.ADMIN
            deactivating = not next_active
            if (demoting or deactivating) and User.objects.filter(
                role=User.Role.ADMIN, is_active=True
            ).count() <= 1:
                raise serializers.ValidationError("The last active admin cannot be removed or demoted.")
        return attrs


class SetPasswordSerializer(serializers.Serializer):
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_password(self, value):
        return validate_password_value(value, self.context.get("user"))
