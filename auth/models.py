from typing import Optional
from pydantic import BaseModel


class UserCreate(BaseModel):
    """Schema for creating a new user."""
    username: str
    password: str
    role: str = "analyst"


class UserUpdate(BaseModel):
    """Schema for updating a user's role or active status."""
    role: Optional[str] = None
    is_active: Optional[bool] = None


class PasswordChangeRequest(BaseModel):
    """Schema for password change request."""
    current_password: Optional[str] = None
    new_password: str


class UserResponse(BaseModel):
    """Schema for user data returned to clients (no password hash)."""
    id: int
    username: str
    role: str
    is_active: bool
    created_at: str
    updated_at: str


class TokenResponse(BaseModel):
    """Schema for JWT token response."""
    access_token: str
    token_type: str = "bearer"
