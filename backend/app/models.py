
from sqlalchemy import (
    Column, Integer, String, ForeignKey,
    Text, Date, Time, Boolean, DateTime, func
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

    description = Column(Text, nullable=True)
    report_date = Column(Date, nullable=True)
    report_time = Column(Time, nullable=True)
    photo_filename = Column(String(255), nullable=True)
    status = Column(String(20), nullable=False, default="Active")

    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    owner = relationship("User", back_populates="items")

    contact_requests = relationship(
        "ContactRequest",
        back_populates="item",
        cascade="all, delete-orphan"
    )


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    full_name = Column(String(100), nullable=False)
    email = Column(String(150), unique=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)

    # Optional phone number
    phone_number = Column(String(20), nullable=True)

    # Email verification fields
    is_verified = Column(Boolean, nullable=False, default=False)
    verification_otp_hash = Column(String(255), nullable=True)
    otp_expiry = Column(DateTime, nullable=True)
    otp_attempts = Column(Integer, nullable=False, default=0)
    last_otp_sent_at = Column(DateTime, nullable=True)

    # Password reset OTP fields
    reset_otp_hash = Column(String(255), nullable=True)
    reset_otp_expiry = Column(DateTime, nullable=True)
    reset_otp_attempts = Column(Integer, nullable=False, default=0)
    reset_otp_last_sent_at = Column(DateTime, nullable=True)

    # Relationships
    items = relationship("ItemRecord", back_populates="owner")

    sent_contact_requests = relationship(
        "ContactRequest",
        foreign_keys="ContactRequest.requester_id",
        back_populates="requester"
    )

    received_contact_requests = relationship(
        "ContactRequest",
        foreign_keys="ContactRequest.owner_id",
        back_populates="owner"
    )


class ContactRequest(Base):
    __tablename__ = "contact_requests"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)

    item_id = Column(
        Integer,
        ForeignKey("items.id"),
        nullable=False
    )

    requester_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )

    owner_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )

    message = Column(Text, nullable=False)

    status = Column(
        String(20),
        nullable=False,
        default="Pending"
    )

    share_email = Column(Boolean, nullable=False, default=False)
    share_phone = Column(Boolean, nullable=False, default=False)

    created_at = Column(
        DateTime,
        nullable=False,
        server_default=func.now()
    )

    item = relationship(
        "ItemRecord",
        back_populates="contact_requests"
    )

    requester = relationship(
        "User",
        foreign_keys=[requester_id],
        back_populates="sent_contact_requests"
    )

    owner = relationship(
        "User",
        foreign_keys=[owner_id],
        back_populates="received_contact_requests"
    )
