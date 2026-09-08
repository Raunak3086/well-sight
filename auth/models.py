"""Pydantic models for the NWIS authentication system."""

from pydantic import BaseModel


class UserCreate(BaseModel):
    """Schema for creating a new user."""
    username: str
    password: str
    role: str = "analyst"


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
