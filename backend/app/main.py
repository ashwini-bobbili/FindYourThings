
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from pwdlib import PasswordHash

import os
from datetime import datetime, timedelta, timezone

import jwt
from dotenv import load_dotenv
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

load_dotenv()

SECRET_KEY = os.getenv("SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError("SECRET_KEY is missing from .env")

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 30

security = HTTPBearer()

from app.database import engine, Base, get_db
from app.models import ItemRecord, User
app = FastAPI()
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
password_hash = PasswordHash.recommended()

# Create tables if they do not already exist
Base.metadata.create_all(bind=engine)

def create_access_token(user_id: int):
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    payload = {
        "sub": str(user_id),
        "exp": expire
    }

    token = jwt.encode(
        payload,
        SECRET_KEY,
        algorithm=ALGORITHM
    )

    return token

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

    return current_user


@app.get("/profile")
def get_profile(
    current_user: User = Depends(get_current_user)
):
    return {
        "message": "You are authenticated!",
        "user_id": current_user.id,
        "full_name": current_user.full_name,
        "email": current_user.email
    }


# Validate incoming item data
class ItemCreate(BaseModel):
    name: str
    category: str
    type: str
    location: str
class UserCreate(BaseModel):
    full_name: str
    email: str
    password: str
class UserLogin(BaseModel):
    email: str
    password: str


@app.get("/")
def home():
    return {"message": "Welcome to FindYourThings!"}


# Retrieve items from MySQL
@app.get("/items")
def get_items(db: Session = Depends(get_db)):

    items = db.query(ItemRecord).all()

    return [
        {
            "id": item.id,
            "name": item.name,
            "category": item.category,
            "type": item.type,
            "location": item.location
        }
        for item in items
    ]



@app.get("/my-items")
def get_my_items(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    items = db.query(ItemRecord).filter(
        ItemRecord.owner_id == current_user.id
    ).all()

    return [
        {
            "id": item.id,
            "name": item.name,
            "category": item.category,
            "type": item.type,
            "location": item.location,
            "owner_id": item.owner_id
        }
        for item in items
    ]


    

# Save a new item in MySQL

@app.post("/items")
def create_item(
    item: ItemCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    new_item = ItemRecord(
        name=item.name,
        category=item.category,
        type=item.type,
        location=item.location,
        owner_id=current_user.id
    )

    db.add(new_item)
    db.commit()
    db.refresh(new_item)

    return {
        "message": "Item reported successfully!",
        "item": {
            "id": new_item.id,
            "name": new_item.name,
            "category": new_item.category,
            "type": new_item.type,
            "location": new_item.location,
            "owner_id": new_item.owner_id
        }
    }



# Update an existing item

@app.put("/items/{item_id}")
def update_item(
    item_id: int,
    item: ItemCreate,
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

    existing_item.name = item.name
    existing_item.category = item.category
    existing_item.type = item.type
    existing_item.location = item.location

    db.commit()
    db.refresh(existing_item)

    return {
        "message": "Item updated successfully!",
        "id": existing_item.id,
        "owner_id": existing_item.owner_id
    }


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

    db.delete(existing_item)
    db.commit()

    return {
        "message": "Item deleted successfully!",
        "id": item_id
    }


@app.post("/register")
def register_user(user: UserCreate, db: Session = Depends(get_db)):

    # Check whether email already exists
    existing_user = db.query(User).filter(
        User.email == user.email
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=409,
            detail="Email already registered"
        )

    # Hash the password
    hashed_password = password_hash.hash(user.password)

    # Create new user
    new_user = User(
        full_name=user.full_name,
        email=user.email,
        hashed_password=hashed_password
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

    return {
        "message": "User registered successfully!",
        "user_id": new_user.id,
        "full_name": new_user.full_name,
        "email": new_user.email
    }
@app.post("/login")
def login_user(user: UserLogin, db: Session = Depends(get_db)):

    # Find user by email
    existing_user = db.query(User).filter(
        User.email == user.email
    ).first()

    # Check whether user exists
    if existing_user is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    # Verify password
    if not password_hash.verify(
        user.password,
        existing_user.hashed_password
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )
    access_token = create_access_token(existing_user.id)

    return {
    "access_token": access_token,
    "token_type": "bearer",
    "user_id": existing_user.id,
    "full_name": existing_user.full_name
    }

