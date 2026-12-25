from sqlalchemy import (
    Column, Integer, String, ForeignKey,
    Text, Date, Time, Boolean, DateTime
)
from sqlalchemy.orm import relationship

from app.database import Base


class ItemRecord(Base):
    __tablename__ = "items"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)

    name = Column(String(100), nullable=False)
    category = Column(String(50), nullable=False)
    type = Column(String(20), nullable=False)
    location = Column(String(150), nullable=False)

    # New report fields
    description = Column(Text, nullable=True)
    report_date = Column(Date, nullable=True)
    report_time = Column(Time, nullable=True)
    photo_filename = Column(String(255), nullable=True)
    status = Column(String(20), nullable=False, default="Active")

    # Foreign key connecting item to its owner
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    # Relationship with User model
    owner = relationship("User", back_populates="items")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    full_name = Column(String(100), nullable=False)
    email = Column(String(150), unique=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)

    # Email verification fields
    is_verified = Column(Boolean, nullable=False, default=False)
    verification_otp_hash = Column(String(255), nullable=True)
    otp_expiry = Column(DateTime, nullable=True)
    otp_attempts = Column(Integer, nullable=False, default=0)
    last_otp_sent_at = Column(DateTime, nullable=True)

    items = relationship("ItemRecord", back_populates="owner")