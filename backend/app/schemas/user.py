import re
from datetime import datetime
from enum import Enum
from pydantic import BaseModel, Field, field_validator

class UserRole(str, Enum):
    INSPECTOR = "INSPECTOR"
    ADMIN = "ADMIN"

class UserBase(BaseModel):
    username: str = Field(..., min_length=3, max_length=50, description="Unique username")
    email: str = Field(..., description="User email address")
    full_name: str = Field(..., min_length=1, max_length=100, description="Full name of the user")
    role: UserRole = Field(default=UserRole.INSPECTOR, description="System role: INSPECTOR or ADMIN")

class UserRegisterRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=50, description="Unique username")
    email: str = Field(..., max_length=255, description="Valid user email address")
    full_name: str = Field(..., min_length=1, max_length=100, description="Full name of the user")
    password: str = Field(..., min_length=8, description="Plaintext password (minimum 8 characters)")

    @field_validator("password")
    @classmethod
    def check_new_password(cls, value: str) -> str:
        common = {"password", "password1", "password123", "password123!", "12345678", "123456789",
                  "1234567890", "qwerty123", "qwertyuiop", "letmein123", "admin123", "welcome123", "drishti123"}
        if value.strip().casefold() in common or len(set(value.strip())) < 3:
            raise ValueError("Choose a less predictable passphrase.")
        return value

    @field_validator("username", "email", "full_name", mode="before")
    @classmethod
    def strip_identity(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("email")
    @classmethod
    def validate_email_format(cls, v: str) -> str:
        clean = v.strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", clean):
            raise ValueError("Invalid email address format.")
        return clean

class UserCreate(UserRegisterRequest):
    role: UserRole = UserRole.INSPECTOR


class UserResponse(UserBase):
    user_id: str = Field(..., description="Unique UUID of the user")
    is_active: bool = Field(True, description="Whether the user account is active")
    created_at: datetime = Field(..., description="Account creation timestamp")

    model_config = {"from_attributes": True}

class LoginRequest(BaseModel):
    model_config = {"extra": "forbid"}
    username: str = Field(..., max_length=255, description="Username or email")
    password: str = Field(..., max_length=65536, description="Password")

class TokenResponse(BaseModel):
    access_token: str = Field(..., description="JWT Bearer access token")
    token_type: str = Field(default="bearer", description="Token type")
    user: UserResponse = Field(..., description="Authenticated user profile")
