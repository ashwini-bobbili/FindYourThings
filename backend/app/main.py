
import os
import secrets
from pathlib import Path
from typing import Optional
from uuid import uuid4
from datetime import datetime, timedelta, timezone, date, time
from email.message import EmailMessage
from email.utils import formataddr

import jwt
import aiosmtplib

from dotenv import load_dotenv
from pydantic import BaseModel, EmailStr

from fastapi import (
    FastAPI,
    Depends,
    HTTPException,
    UploadFile,
    File,
    Form
)

from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.staticfiles import StaticFiles

from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from pwdlib import PasswordHash

from app.database import engine, Base, get_db
from app.models import ItemRecord, User, ContactRequest


# ==========================================
# CONFIGURATION
# ==========================================

load_dotenv()

SECRET_KEY = os.getenv("SECRET_KEY")
EMAIL_ADDRESS = os.getenv("EMAIL_ADDRESS")
EMAIL_APP_PASSWORD = os.getenv("EMAIL_APP_PASSWORD")

if not SECRET_KEY:
    raise RuntimeError("SECRET_KEY is missing from .env")

if not EMAIL_ADDRESS or not EMAIL_APP_PASSWORD:
    raise RuntimeError("Email configuration is missing from .env")

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 30

OTP_EXPIRY_MINUTES = 5
OTP_MAX_ATTEMPTS = 5
OTP_RESEND_COOLDOWN_SECONDS = 60

security = HTTPBearer()
password_hash = PasswordHash.recommended()

app = FastAPI(title="FindYourThings API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5500",
        "http://localhost:5500"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

# Create tables if they do not already exist.
# Existing tables are NOT automatically altered.
Base.metadata.create_all(bind=engine)


# ==========================================
# EMAIL OTP FUNCTION
# ==========================================

async def send_otp_email(receiver_email: str, otp: str):

    message = EmailMessage()

    message["Subject"] = "Verify Your FindYourThings Account"
    message["From"] = formataddr(
        ("FindYourThings", EMAIL_ADDRESS)
    )
    message["To"] = receiver_email

    message.set_content(f"""
Hello!

Welcome to FindYourThings.

Your email verification OTP is: {otp}

This OTP is valid for 5 minutes.

Do not share this code with anyone.

Thank you,
FindYourThings Team
""")

    html_content = f"""
    <!DOCTYPE html>
    <html>
    <body style="
        margin:0;
        padding:30px 15px;
        background-color:#f1f4fb;
        font-family:Arial,sans-serif;
    ">

        <div style="
            max-width:500px;
            margin:auto;
            background:white;
            border-radius:18px;
            overflow:hidden;
        ">

            <div style="
                background:#315fe8;
                padding:30px 20px;
                text-align:center;
                color:white;
            ">
                <h1 style="margin:0;font-size:28px;">
                    FindYourThings
                </h1>
                <p style="margin:10px 0 0;">
                    Lost something? Find it here.
                </p>
            </div>

            <div style="padding:35px 25px;text-align:center;">

                <div style="font-size:45px;">✉️</div>

                <h2 style="color:#202b45;">
                    Verify Your Email
                </h2>

                <p style="
                    color:#68738a;
                    line-height:1.7;
                    font-size:15px;
                ">
                    Welcome to FindYourThings!
                    Use the verification code below
                    to activate your account.
                </p>

                <div style="
                    background:#eef2ff;
                    border:1px dashed #647bea;
                    border-radius:12px;
                    padding:22px;
                    margin:25px 0;
                ">
                    <p style="
                        color:#596783;
                        margin:0 0 10px;
                    ">
                        YOUR VERIFICATION CODE
                    </p>

                    <h1 style="
                        color:#315fe8;
                        font-size:36px;
                        letter-spacing:10px;
                        margin:0;
                    ">
                        {otp}
                    </h1>
                </div>

                <p style="color:#e08a24;font-size:14px;">
                    ⏱ This OTP expires in 5 minutes.
                </p>

                <p style="
                    color:#68738a;
                    font-size:13px;
                    line-height:1.6;
                ">
                    Do not share this code with anyone.
                    If you did not request this verification,
                    please ignore this email.
                </p>

            </div>

            <div style="
                background:#f7f8fc;
                padding:20px;
                text-align:center;
                color:#8992a5;
                font-size:12px;
            ">
                © FindYourThings Team
                <br>
                Helping campus communities reconnect with
                their belongings.
            </div>

        </div>

    </body>
    </html>
    """


    message.add_alternative(
        html_content,
        subtype="html"
    )

    await aiosmtplib.send(
        message,
        hostname="smtp.gmail.com",
        port=587,
        start_tls=True,
        username=EMAIL_ADDRESS,
        password=EMAIL_APP_PASSWORD.replace(" ", "")
    )


# ==========================================
# PASSWORD RESET EMAIL FUNCTION
# ==========================================

async def send_password_reset_email(receiver_email: str, otp: str):

    message = EmailMessage()

    message["Subject"] = "Reset Your FindYourThings Password"
    message["From"] = formataddr(
        ("FindYourThings", EMAIL_ADDRESS)
    )
    message["To"] = receiver_email

    message.set_content(f"""
Hello!

We received a request to reset your FindYourThings password.

Your password reset OTP is: {otp}

This OTP is valid for 5 minutes.

Do not share this code with anyone.

If you did not request a password reset, you can ignore this email.

Thank you,
FindYourThings Team
""")

    await aiosmtplib.send(
        message,
        hostname="smtp.gmail.com",
        port=587,
        start_tls=True,
        username=EMAIL_ADDRESS,
        password=EMAIL_APP_PASSWORD.replace(" ", "")
    )

# ==========================================
# PYDANTIC MODELS
# ==========================================

class UserCreate(BaseModel):
    full_name: str
    email: EmailStr
    password: str


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class VerifyOTP(BaseModel):
    email: EmailStr
    otp: str


class ResendOTP(BaseModel):
    email: EmailStr

class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    otp: str
    new_password: str


class ContactRequestCreate(BaseModel):
    item_id: int
    message: str


class ContactRequestRespond(BaseModel):
    status: str
    share_email: bool = False
    share_phone: bool = False

class ProfileUpdate(BaseModel):
    phone_number: str

# ==========================================
# PHOTO STORAGE
# ==========================================

BASE_DIR = Path(__file__).resolve().parent.parent
UPLOAD_DIR = BASE_DIR / "uploads"

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

app.mount(
    "/uploads",
    StaticFiles(directory=str(UPLOAD_DIR)),
    name="uploads"
)

MAX_PHOTO_SIZE = 5 * 1024 * 1024

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp"
}


async def save_photo(photo: Optional[UploadFile]):

    if photo is None or not photo.filename:
        return None

    extension = ALLOWED_IMAGE_TYPES.get(photo.content_type)

    if extension is None:
        raise HTTPException(
            status_code=400,
            detail="Only JPG, PNG and WEBP photos are allowed"
        )

    content = await photo.read()

    if len(content) == 0:
        raise HTTPException(
            status_code=400,
            detail="Uploaded photo is empty"
        )

    if len(content) > MAX_PHOTO_SIZE:
        raise HTTPException(
            status_code=400,
            detail="Photo size must not exceed 5 MB"
        )

    valid_signatures = {
        "image/jpeg": content.startswith(b"\xff\xd8\xff"),
        "image/png": content.startswith(b"\x89PNG\r\n\x1a\n"),
        "image/webp": (
            content.startswith(b"RIFF")
            and content[8:12] == b"WEBP"
        )
    }

    if not valid_signatures[photo.content_type]:
        raise HTTPException(
            status_code=400,
            detail="Invalid image file"
        )

    filename = f"{uuid4().hex}{extension}"
    file_path = UPLOAD_DIR / filename

    try:
        file_path.write_bytes(content)

    except OSError:
        raise HTTPException(
            status_code=500,
            detail="Could not save uploaded photo"
        )

    return filename


def delete_photo(filename: Optional[str]):

    if not filename:
        return

    safe_name = Path(filename).name

    if safe_name != filename:
        return

    file_path = UPLOAD_DIR / safe_name

    if file_path.exists() and file_path.is_file():
        file_path.unlink()


# ==========================================
# JWT AUTHENTICATION
# ==========================================

def create_access_token(user_id: int):

    expire = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    payload = {
        "sub": str(user_id),
        "exp": expire
    }

    return jwt.encode(
        payload,
        SECRET_KEY,
        algorithm=ALGORITHM
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):

    token = credentials.credentials

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        user_id = int(payload["sub"])

    except (jwt.InvalidTokenError, KeyError, ValueError):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token"
        )

    current_user = db.query(User).filter(
        User.id == user_id
    ).first()

    if current_user is None:
        raise HTTPException(
            status_code=401,
            detail="User not found"
        )

    if not current_user.is_verified:
        raise HTTPException(
            status_code=403,
            detail="Please verify your email first"
        )

    return current_user


# ==========================================
# ITEM RESPONSE HELPER
# ==========================================

def item_response(item: ItemRecord):

    return {
        "id": item.id,
        "name": item.name,
        "category": item.category,
        "type": item.type,
        "location": item.location,
        "description": item.description,

        "report_date": (
            item.report_date.isoformat()
            if item.report_date else None
        ),

        "report_time": (
            item.report_time.isoformat()
            if item.report_time else None
        ),

        "photo_filename": item.photo_filename,

        "photo_url": (
            f"/uploads/{item.photo_filename}"
            if item.photo_filename else None
        ),

        "status": item.status,
        "owner_id": item.owner_id
    }


# ==========================================
# CONTACT REQUEST RESPONSE HELPER
# ==========================================

def contact_request_response(
    request: ContactRequest,
    current_user: User
):

    result = {
        "id": request.id,
        "item_id": request.item_id,
        "item_name": request.item.name,
        "requester_id": request.requester_id,
        "requester_name": request.requester.full_name,
        "owner_id": request.owner_id,
        "owner_name": request.owner.full_name,
        "message": request.message,
        "status": request.status,
        "share_email": request.share_email,
        "share_phone": request.share_phone,
        "created_at": (
            request.created_at.isoformat()
            if request.created_at else None
        )
    }

    # Only the requester sees the owner's approved contact details.
    if (
        current_user.id == request.requester_id
        and request.status == "Accepted"
    ):

        shared_contact = {}

        if request.share_email:
            shared_contact["email"] = request.owner.email

        if request.share_phone:
            shared_contact["phone_number"] = request.owner.phone_number

        result["shared_contact"] = shared_contact

    return result


# ==========================================
# HOME AND PROFILE
# ==========================================

@app.get("/")
def home():

    return {
        "message": "Welcome to FindYourThings!"
    }


@app.get("/profile")
def get_profile(
    current_user: User = Depends(get_current_user)
):
    return {
        "id": current_user.id,
        "user_id": current_user.id,
        "full_name": current_user.full_name,
        "email": current_user.email,
        "phone_number": current_user.phone_number
    }

@app.put("/profile/phone")
def update_phone_number(
    data: ProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    phone = data.phone_number.strip()

    # Allow users to remove their phone number
    if phone == "":
        current_user.phone_number = None

    else:
        digits = phone.replace("+", "").replace(" ", "").replace("-", "")

        if not digits.isdigit() or not (7 <= len(digits) <= 15):
            raise HTTPException(
                status_code=400,
                detail="Enter a valid phone number"
            )

        current_user.phone_number = phone

    db.commit()
    db.refresh(current_user)

    return {
        "message": "Phone number updated successfully!",
        "phone_number": current_user.phone_number
    }

# ==========================================
# GET ALL ITEMS
# ==========================================

@app.get("/items")
def get_items(db: Session = Depends(get_db)):

    items = db.query(ItemRecord).order_by(
        ItemRecord.id.desc()
    ).all()

    return [
        item_response(item)
        for item in items
    ]


# ==========================================
# GET ONE ITEM
# ==========================================

@app.get("/items/{item_id}")
def get_item(
    item_id: int,
    db: Session = Depends(get_db)
):

    item = db.query(ItemRecord).filter(
        ItemRecord.id == item_id
    ).first()

    if item is None:
        raise HTTPException(
            status_code=404,
            detail="Item not found"
        )

    return item_response(item)


# ==========================================
# GET MY ITEMS
# ==========================================

@app.get("/my-items")
def get_my_items(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    items = db.query(ItemRecord).filter(
        ItemRecord.owner_id == current_user.id
    ).order_by(ItemRecord.id.desc()).all()

    return [
        item_response(item)
        for item in items
    ]


# ==========================================
# CREATE NEW ITEM
# ==========================================

@app.post("/items")
async def create_item(
    name: str = Form(...),
    category: str = Form(...),
    type: str = Form(...),
    location: str = Form(...),
    description: Optional[str] = Form(None),
    report_date: Optional[date] = Form(None),
    report_time: Optional[time] = Form(None),
    photo: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    if type.strip().lower() not in ["lost", "found"]:
        raise HTTPException(
            status_code=400,
            detail="Type must be Lost or Found"
        )

    filename = await save_photo(photo)

    new_item = ItemRecord(
        name=name.strip(),
        category=category.strip(),
        type=type.strip().capitalize(),
        location=location.strip(),
        description=description.strip() if description else None,
        report_date=report_date,
        report_time=report_time,
        photo_filename=filename,
        status="Active",
        owner_id=current_user.id
    )

    try:
        db.add(new_item)
        db.commit()
        db.refresh(new_item)

    except Exception:
        db.rollback()
        delete_photo(filename)

        raise HTTPException(
            status_code=500,
            detail="Could not save report"
        )

    return {
        "message": "Item reported successfully!",
        "item": item_response(new_item)
    }


# ==========================================
# UPDATE EXISTING ITEM
# ==========================================

@app.put("/items/{item_id}")
async def update_item(
    item_id: int,
    name: str = Form(...),
    category: str = Form(...),
    type: str = Form(...),
    location: str = Form(...),
    description: Optional[str] = Form(None),
    report_date: Optional[date] = Form(None),
    report_time: Optional[time] = Form(None),
    status: str = Form("Active"),
    photo: Optional[UploadFile] = File(None),
    remove_photo: bool = Form(False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    existing_item = db.query(ItemRecord).filter(
        ItemRecord.id == item_id,
        ItemRecord.owner_id == current_user.id
    ).first()

    if existing_item is None:
        raise HTTPException(
            status_code=404,
            detail="Item not found or you are not authorized to update it"
        )

    if type.strip().lower() not in ["lost", "found"]:
        raise HTTPException(
            status_code=400,
            detail="Type must be Lost or Found"
        )

    if status not in ["Active", "Resolved"]:
        raise HTTPException(
            status_code=400,
            detail="Status must be Active or Resolved"
        )

    old_filename = existing_item.photo_filename
    new_filename = None

    if photo is not None and photo.filename:
        new_filename = await save_photo(photo)

    existing_item.name = name.strip()
    existing_item.category = category.strip()
    existing_item.type = type.strip().capitalize()
    existing_item.location = location.strip()

    existing_item.description = (
        description.strip() if description else None
    )

    existing_item.report_date = report_date
    existing_item.report_time = report_time
    existing_item.status = status

    if new_filename:
        existing_item.photo_filename = new_filename

    elif remove_photo:
        existing_item.photo_filename = None

    try:
        db.commit()
        db.refresh(existing_item)

    except Exception:
        db.rollback()
        delete_photo(new_filename)

        raise HTTPException(
            status_code=500,
            detail="Could not update report"
        )

    if new_filename or remove_photo:
        delete_photo(old_filename)

    return {
        "message": "Item updated successfully!",
        "item": item_response(existing_item)
    }


# ==========================================
# DELETE EXISTING ITEM
# ==========================================

@app.delete("/items/{item_id}")
def delete_item(
    item_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    existing_item = db.query(ItemRecord).filter(
        ItemRecord.id == item_id,
        ItemRecord.owner_id == current_user.id
    ).first()

    if existing_item is None:
        raise HTTPException(
            status_code=404,
            detail="Item not found or you are not authorized to delete it"
        )

    filename = existing_item.photo_filename

    db.delete(existing_item)
    db.commit()

    delete_photo(filename)

    return {
        "message": "Item deleted successfully!",
        "id": item_id
    }


# ==========================================
# SEND CONTACT REQUEST
# ==========================================

@app.post("/contact-requests")
def create_contact_request(
    data: ContactRequestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    message = data.message.strip()

    if not message:
        raise HTTPException(
            status_code=400,
            detail="Request message cannot be empty"
        )

    if len(message) > 1000:
        raise HTTPException(
            status_code=400,
            detail="Message cannot exceed 1000 characters"
        )

    item = db.query(ItemRecord).filter(
        ItemRecord.id == data.item_id
    ).first()

    if item is None:
        raise HTTPException(
            status_code=404,
            detail="Item not found"
        )

    if item.owner_id == current_user.id:
        raise HTTPException(
            status_code=400,
            detail="You cannot request contact for your own item"
        )

    if item.status != "Active":
        raise HTTPException(
            status_code=400,
            detail="This report is no longer active"
        )

    existing_request = db.query(ContactRequest).filter(
        ContactRequest.item_id == item.id,
        ContactRequest.requester_id == current_user.id,
        ContactRequest.status == "Pending"
    ).first()

    if existing_request:
        raise HTTPException(
            status_code=409,
            detail="You already have a pending request for this item"
        )

    new_request = ContactRequest(
        item_id=item.id,
        requester_id=current_user.id,
        owner_id=item.owner_id,
        message=message,
        status="Pending",
        share_email=False,
        share_phone=False
    )

    db.add(new_request)
    db.commit()
    db.refresh(new_request)

    return {
        "message": "Contact request sent successfully!",
        "request": contact_request_response(
            new_request,
            current_user
        )
    }


# ==========================================
# VIEW SENT CONTACT REQUESTS
# ==========================================

@app.get("/contact-requests/sent")
def get_sent_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    requests = db.query(ContactRequest).filter(
        ContactRequest.requester_id == current_user.id
    ).order_by(
        ContactRequest.id.desc()
    ).all()

    return [
        contact_request_response(request, current_user)
        for request in requests
    ]


# ==========================================
# VIEW RECEIVED CONTACT REQUESTS
# ==========================================

@app.get("/contact-requests/received")
def get_received_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    requests = db.query(ContactRequest).filter(
        ContactRequest.owner_id == current_user.id
    ).order_by(
        ContactRequest.id.desc()
    ).all()

    return [
        contact_request_response(request, current_user)
        for request in requests
    ]


# ==========================================
# ACCEPT OR DECLINE CONTACT REQUEST
# ==========================================

@app.put("/contact-requests/{request_id}/respond")
def respond_to_contact_request(
    request_id: int,
    data: ContactRequestRespond,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    contact_request = db.query(ContactRequest).filter(
        ContactRequest.id == request_id,
        ContactRequest.owner_id == current_user.id
    ).first()

    if contact_request is None:
        raise HTTPException(
            status_code=404,
            detail="Request not found or you are not authorized"
        )

    if contact_request.status != "Pending":
        raise HTTPException(
            status_code=400,
            detail="This request has already been processed"
        )

    if data.status not in ["Accepted", "Declined"]:
        raise HTTPException(
            status_code=400,
            detail="Status must be Accepted or Declined"
        )

    if data.status == "Declined":

        contact_request.status = "Declined"
        contact_request.share_email = False
        contact_request.share_phone = False

    else:

        if data.share_phone and not current_user.phone_number:
            raise HTTPException(
                status_code=400,
                detail="Please add your phone number before sharing it"
            )

        contact_request.status = "Accepted"
        contact_request.share_email = data.share_email
        contact_request.share_phone = data.share_phone

    db.commit()
    db.refresh(contact_request)

    return {
        "message": f"Contact request {data.status.lower()} successfully!",
        "request": contact_request_response(
            contact_request,
            current_user
        )
    }


# ==========================================
# REGISTER USER
# ==========================================

@app.post("/register")
async def register_user(
    user: UserCreate,
    db: Session = Depends(get_db)
):

    email = str(user.email).strip().lower()

    existing_user = db.query(User).filter(
        User.email == email
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=409,
            detail="Email already registered. If not verified, request a new OTP."
        )

    otp = str(secrets.randbelow(900000) + 100000)

    hashed_password = password_hash.hash(user.password)
    otp_hash = password_hash.hash(otp)

    now = datetime.now(timezone.utc).replace(tzinfo=None)

    new_user = User(
        full_name=user.full_name.strip(),
        email=email,
        hashed_password=hashed_password,
        is_verified=False,
        verification_otp_hash=otp_hash,
        otp_expiry=now + timedelta(minutes=OTP_EXPIRY_MINUTES),
        otp_attempts=0,
        last_otp_sent_at=now
    )

    db.add(new_user)

    try:
        db.commit()
        db.refresh(new_user)

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Email already registered"
        )

    try:
        await send_otp_email(email, otp)

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Account created, but email delivery failed. Please try Resend OTP."
        )

    return {
        "message": "Registration successful! Check your email for the OTP.",
        "email": email
    }


# ==========================================
# VERIFY EMAIL OTP
# ==========================================

@app.post("/verify-email")
def verify_email(
    data: VerifyOTP,
    db: Session = Depends(get_db)
):

    email = str(data.email).strip().lower()

    user = db.query(User).filter(
        User.email == email
    ).first()

    if user is None:
        raise HTTPException(
            status_code=404,
            detail="Account not found"
        )

    if user.is_verified:
        return {
            "message": "Email already verified"
        }

    if user.otp_attempts >= OTP_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=429,
            detail="Too many attempts. Request a new OTP."
        )

    now = datetime.now(timezone.utc).replace(tzinfo=None)

    if user.otp_expiry is None or now >= user.otp_expiry:
        raise HTTPException(
            status_code=400,
            detail="OTP expired. Please request a new OTP."
        )

    user.otp_attempts += 1

    if (
        not user.verification_otp_hash
        or not password_hash.verify(
            data.otp,
            user.verification_otp_hash
        )
    ):
        db.commit()

        raise HTTPException(
            status_code=400,
            detail="Incorrect OTP"
        )

    user.is_verified = True
    user.verification_otp_hash = None
    user.otp_expiry = None
    user.otp_attempts = 0

    db.commit()

    return {
        "message": "Email verified successfully! You can now log in."
    }


# ==========================================
# RESEND OTP
# ==========================================

@app.post("/resend-otp")
async def resend_otp(
    data: ResendOTP,
    db: Session = Depends(get_db)
):

    email = str(data.email).strip().lower()

    user = db.query(User).filter(
        User.email == email
    ).first()

    if user is None:
        raise HTTPException(
            status_code=404,
            detail="Account not found"
        )

    if user.is_verified:
        raise HTTPException(
            status_code=400,
            detail="Email is already verified"
        )

    now = datetime.now(timezone.utc).replace(tzinfo=None)

    if user.last_otp_sent_at:

        elapsed = (
            now - user.last_otp_sent_at
        ).total_seconds()

        if elapsed < OTP_RESEND_COOLDOWN_SECONDS:
            raise HTTPException(
                status_code=429,
                detail="Please wait before requesting another OTP."
            )

    otp = str(secrets.randbelow(900000) + 100000)

    user.verification_otp_hash = password_hash.hash(otp)
    user.otp_expiry = now + timedelta(minutes=OTP_EXPIRY_MINUTES)
    user.otp_attempts = 0
    user.last_otp_sent_at = now

    db.commit()

    try:
        await send_otp_email(email, otp)

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Email delivery failed. Please try again later."
        )

    return {
        "message": "A new OTP has been sent to your email."
    }


# ==========================================
# LOGIN USER
# ==========================================

@app.post("/login")
def login_user(
    user: UserLogin,
    db: Session = Depends(get_db)
):

    email = str(user.email).strip().lower()

    existing_user = db.query(User).filter(
        User.email == email
    ).first()

    if existing_user is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    if not password_hash.verify(
        user.password,
        existing_user.hashed_password
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    if not existing_user.is_verified:
        raise HTTPException(
            status_code=403,
            detail="Please verify your email before logging in."
        )

    access_token = create_access_token(existing_user.id)

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user_id": existing_user.id,
        "full_name": existing_user.full_name
    }


# ==========================================
# FORGOT PASSWORD
# ==========================================

@app.post("/forgot-password")
async def forgot_password(
    data: ForgotPasswordRequest,
    db: Session = Depends(get_db)
):

    email = str(data.email).strip().lower()

    user = db.query(User).filter(
        User.email == email
    ).first()

    # Same response whether the account exists or not.
    # This prevents exposing registered email addresses.
    generic_message = (
        "If an eligible account exists, a password reset OTP "
        "will be sent to its registered email."
    )

    if user is None or not user.is_verified:
        return {"message": generic_message}

    now = datetime.now(timezone.utc).replace(tzinfo=None)

    # Check resend cooldown
    if user.reset_otp_last_sent_at:

        elapsed = (
            now - user.reset_otp_last_sent_at
        ).total_seconds()

        if elapsed < OTP_RESEND_COOLDOWN_SECONDS:
            raise HTTPException(
                status_code=429,
                detail="Please wait before requesting another OTP."
            )

    # Generate a six-digit OTP
    otp = str(secrets.randbelow(900000) + 100000)

    user.reset_otp_hash = password_hash.hash(otp)

    user.reset_otp_expiry = (
        now + timedelta(minutes=OTP_EXPIRY_MINUTES)
    )

    user.reset_otp_attempts = 0
    user.reset_otp_last_sent_at = now

    db.commit()

    try:
        await send_password_reset_email(email, otp)

    except Exception:
        # Invalidate the OTP if email delivery fails.
        user.reset_otp_hash = None
        user.reset_otp_expiry = None
        user.reset_otp_attempts = 0

        db.commit()

        raise HTTPException(
            status_code=503,
            detail="Email delivery failed. Please try again later."
        )

    return {"message": generic_message}

# ==========================================
# RESET PASSWORD
# ==========================================

@app.post("/reset-password")
def reset_password(
    data: ResetPasswordRequest,
    db: Session = Depends(get_db)
):

    email = str(data.email).strip().lower()

    user = db.query(User).filter(
        User.email == email
    ).first()

    if user is None or not user.is_verified:
        raise HTTPException(
            status_code=400,
            detail="Invalid password reset request."
        )

    # Validate new password
    if len(data.new_password) < 8:
        raise HTTPException(
            status_code=400,
            detail="Password must contain at least 8 characters."
        )

    # Check OTP attempt limit
    if user.reset_otp_attempts >= OTP_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=429,
            detail="Too many attempts. Request a new OTP."
        )

    now = datetime.now(timezone.utc).replace(tzinfo=None)

    # Check OTP expiry
    if (
        user.reset_otp_expiry is None
        or now >= user.reset_otp_expiry
    ):
        raise HTTPException(
            status_code=400,
            detail="OTP expired. Please request a new OTP."
        )

    # Count this verification attempt
    user.reset_otp_attempts += 1

    # Verify OTP
    if (
        not user.reset_otp_hash
        or not password_hash.verify(
            data.otp,
            user.reset_otp_hash
        )
    ):

        db.commit()

        raise HTTPException(
            status_code=400,
            detail="Incorrect OTP."
        )

    # Update password using Argon2 hashing
    user.hashed_password = password_hash.hash(
        data.new_password
    )

    # Clear reset OTP after successful password update
    user.reset_otp_hash = None
    user.reset_otp_expiry = None
    user.reset_otp_attempts = 0
    user.reset_otp_last_sent_at = None

    db.commit()

    return {
        "message": "Password reset successfully! You can now log in."
    }