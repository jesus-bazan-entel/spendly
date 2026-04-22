from fastapi import FastAPI, APIRouter, HTTPException, Header, Response, Request
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr, field_validator
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import requests
import bcrypt

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# ==================== MODELS ====================

class User(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: str
    name: str
    picture: Optional[str] = None
    password_hash: Optional[str] = None  # For email auth
    auth_type: str = "google"  # "google" or "email"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class UserSession(BaseModel):
    model_config = ConfigDict(extra="ignore")
    user_id: str
    session_token: str
    expires_at: datetime
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Category(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    name: str
    is_default: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Transaction(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    type: str  # "income" or "expense"
    amount: float
    currency: str  # "PEN" or "USD"
    category: str
    description: Optional[str] = None
    date: str  # YYYY-MM-DD format
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class SessionCreate(BaseModel):
    session_id: str

class EmailRegister(BaseModel):
    email: EmailStr
    password: str
    name: str

    @field_validator("password")
    @classmethod
    def password_min_length(cls, v: str) -> str:
        if len(v) < 6:
            raise ValueError("La contraseña debe tener al menos 6 caracteres")
        return v

    @field_validator("name")
    @classmethod
    def name_not_empty(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("El nombre es requerido")
        return v.strip()

class EmailLogin(BaseModel):
    email: EmailStr
    password: str

class CategoryCreate(BaseModel):
    name: str

class TransactionCreate(BaseModel):
    type: str
    amount: float
    currency: str
    category: str
    description: Optional[str] = None
    date: str

class TransactionUpdate(BaseModel):
    type: Optional[str] = None
    amount: Optional[float] = None
    currency: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    date: Optional[str] = None

# ==================== HELPER FUNCTIONS ====================

def hash_password(password: str) -> str:
    """Hash a password using bcrypt"""
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode('utf-8'), salt).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    """Verify a password against its hash"""
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

# ==================== AUTH DEPENDENCY ====================

async def get_current_user(request: Request, authorization: Optional[str] = Header(None)) -> User:
    # First check cookie
    session_token = request.cookies.get("session_token")
    
    # Fallback to Authorization header
    if not session_token and authorization:
        if authorization.startswith("Bearer "):
            session_token = authorization.replace("Bearer ", "")
    
    if not session_token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    # Find session
    session = await db.user_sessions.find_one({"session_token": session_token})
    if not session:
        raise HTTPException(status_code=401, detail="Invalid session")
    
    # Check expiration
    expires_at = session["expires_at"]
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    # Ensure expires_at is timezone-aware
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        await db.user_sessions.delete_one({"session_token": session_token})
        raise HTTPException(status_code=401, detail="Session expired")
    
    # Find user
    user_doc = await db.users.find_one({"id": session["user_id"]}, {"_id": 0})
    if not user_doc:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Convert timestamp if needed
    if isinstance(user_doc['created_at'], str):
        user_doc['created_at'] = datetime.fromisoformat(user_doc['created_at'])
    
    return User(**user_doc)

# ==================== AUTH ROUTES ====================

@api_router.post("/auth/session")
async def create_session(data: SessionCreate, response: Response):
    """Process session_id from Google OAuth and create session_token"""
    try:
        # Call Emergent auth API
        headers = {"X-Session-ID": data.session_id}
        auth_response = requests.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers=headers,
            timeout=10
        )
        
        if auth_response.status_code != 200:
            raise HTTPException(status_code=400, detail="Invalid session ID")
        
        auth_data = auth_response.json()
        
        # Check if user exists
        existing_user = await db.users.find_one({"email": auth_data["email"]}, {"_id": 0})
        
        if existing_user:
            user = User(**existing_user)
        else:
            # Create new user
            user = User(
                id=auth_data["id"],
                email=auth_data["email"],
                name=auth_data["name"],
                picture=auth_data.get("picture"),
                auth_type="google"
            )
            user_doc = user.model_dump()
            user_doc["created_at"] = user_doc["created_at"].isoformat()
            await db.users.insert_one(user_doc)
            
            # Create default categories for new user
            await create_default_categories(user.id)
        
        # Create session
        session_token = auth_data["session_token"]
        expires_at = datetime.now(timezone.utc) + timedelta(days=7)
        
        session = UserSession(
            user_id=user.id,
            session_token=session_token,
            expires_at=expires_at
        )
        
        session_doc = session.model_dump()
        session_doc["expires_at"] = session_doc["expires_at"].isoformat()
        session_doc["created_at"] = session_doc["created_at"].isoformat()
        await db.user_sessions.insert_one(session_doc)
        
        # Set cookie
        response.set_cookie(
            key="session_token",
            value=session_token,
            httponly=True,
            secure=True,
            samesite="none",
            path="/",
            max_age=7*24*60*60
        )
        
        return {"user": user.model_dump(), "session_token": session_token}
    
    except requests.RequestException as e:
        raise HTTPException(status_code=500, detail=f"Auth service error: {str(e)}")

async def create_default_categories(user_id: str):
    """Create default categories for a new user"""
    default_categories = [
        "Comida",
        "Salud",
        "Movilidad",
        "Entretenimiento",
        "Educación",
        "Vivienda",
        "Servicios",
        "Compras",
        "Otros"
    ]
    
    for cat_name in default_categories:
        category = Category(
            user_id=user_id,
            name=cat_name,
            is_default=True
        )
        cat_doc = category.model_dump()
        cat_doc["created_at"] = cat_doc["created_at"].isoformat()
        await db.categories.insert_one(cat_doc)

@api_router.post("/auth/register")
async def register(data: EmailRegister, response: Response):
    """Register a new user with email and password"""
    # Validate password length
    if len(data.password) < 6:
        raise HTTPException(status_code=400, detail="La contraseña debe tener al menos 6 caracteres")
    
    # Check if user already exists
    existing_user = await db.users.find_one({"email": data.email}, {"_id": 0})
    if existing_user:
        raise HTTPException(status_code=400, detail="El email ya está registrado")
    
    # Create new user
    user = User(
        email=data.email,
        name=data.name,
        password_hash=hash_password(data.password),
        auth_type="email"
    )
    
    user_doc = user.model_dump()
    user_doc["created_at"] = user_doc["created_at"].isoformat()
    await db.users.insert_one(user_doc)
    
    # Create default categories
    await create_default_categories(user.id)
    
    # Create session
    session_token = str(uuid.uuid4())
    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    
    session = UserSession(
        user_id=user.id,
        session_token=session_token,
        expires_at=expires_at
    )
    
    session_doc = session.model_dump()
    session_doc["expires_at"] = session_doc["expires_at"].isoformat()
    session_doc["created_at"] = session_doc["created_at"].isoformat()
    await db.user_sessions.insert_one(session_doc)
    
    # Set cookie
    response.set_cookie(
        key="session_token",
        value=session_token,
        httponly=True,
        secure=True,
        samesite="none",
        path="/",
        max_age=7*24*60*60
    )
    
    return {"user": user.model_dump(), "session_token": session_token}

@api_router.post("/auth/login")
async def login(data: EmailLogin, response: Response):
    """Login with email and password"""
    # Find user
    user_doc = await db.users.find_one({"email": data.email}, {"_id": 0})
    if not user_doc:
        raise HTTPException(status_code=401, detail="Email o contraseña incorrectos")
    
    # Verify password
    if not user_doc.get("password_hash"):
        raise HTTPException(status_code=401, detail="Esta cuenta usa autenticación de Google")
    
    if not verify_password(data.password, user_doc["password_hash"]):
        raise HTTPException(status_code=401, detail="Email o contraseña incorrectos")
    
    # Convert timestamp if needed
    if isinstance(user_doc['created_at'], str):
        user_doc['created_at'] = datetime.fromisoformat(user_doc['created_at'])
    
    user = User(**user_doc)
    
    # Create session
    session_token = str(uuid.uuid4())
    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    
    session = UserSession(
        user_id=user.id,
        session_token=session_token,
        expires_at=expires_at
    )
    
    session_doc = session.model_dump()
    session_doc["expires_at"] = session_doc["expires_at"].isoformat()
    session_doc["created_at"] = session_doc["created_at"].isoformat()
    await db.user_sessions.insert_one(session_doc)
    
    # Set cookie
    response.set_cookie(
        key="session_token",
        value=session_token,
        httponly=True,
        secure=True,
        samesite="none",
        path="/",
        max_age=7*24*60*60
    )
    
    return {"user": user.model_dump(), "session_token": session_token}

@api_router.get("/auth/me", response_model=User)
async def get_me(request: Request, authorization: Optional[str] = Header(None)):
    """Get current user"""
    return await get_current_user(request, authorization)

@api_router.post("/auth/logout")
async def logout(request: Request, response: Response, authorization: Optional[str] = Header(None)):
    """Logout user"""
    session_token = request.cookies.get("session_token")
    if not session_token and authorization:
        if authorization.startswith("Bearer "):
            session_token = authorization.replace("Bearer ", "")
    
    if session_token:
        await db.user_sessions.delete_one({"session_token": session_token})
    
    response.delete_cookie("session_token", path="/", samesite="none", secure=True)
    return {"message": "Logged out successfully"}

# ==================== CATEGORY ROUTES ====================

@api_router.get("/categories", response_model=List[Category])
async def get_categories(request: Request, authorization: Optional[str] = Header(None)):
    """Get all categories for the current user"""
    user = await get_current_user(request, authorization)
    
    categories = await db.categories.find({"user_id": user.id}, {"_id": 0}).sort("name", 1).to_list(1000)
    
    # Convert timestamps
    for cat in categories:
        if isinstance(cat['created_at'], str):
            cat['created_at'] = datetime.fromisoformat(cat['created_at'])
    
    return categories

@api_router.post("/categories", response_model=Category)
async def create_category(data: CategoryCreate, request: Request, authorization: Optional[str] = Header(None)):
    """Create a new category"""
    user = await get_current_user(request, authorization)
    
    # Check if category already exists for this user
    existing = await db.categories.find_one({"user_id": user.id, "name": data.name.strip()}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Ya existe una categoría con este nombre")
    
    category = Category(
        user_id=user.id,
        name=data.name.strip(),
        is_default=False
    )
    
    cat_doc = category.model_dump()
    cat_doc["created_at"] = cat_doc["created_at"].isoformat()
    await db.categories.insert_one(cat_doc)
    
    return category

@api_router.put("/categories/{category_id}", response_model=Category)
async def update_category(category_id: str, data: CategoryCreate, request: Request, authorization: Optional[str] = Header(None)):
    """Update a category name"""
    user = await get_current_user(request, authorization)
    
    # Find category
    category = await db.categories.find_one({"id": category_id, "user_id": user.id}, {"_id": 0})
    if not category:
        raise HTTPException(status_code=404, detail="Categoría no encontrada")
    
    # Don't allow editing default categories
    if category.get("is_default"):
        raise HTTPException(status_code=400, detail="No se pueden editar las categorías predeterminadas")
    
    # Check if new name already exists for this user
    existing = await db.categories.find_one({
        "user_id": user.id,
        "name": data.name.strip(),
        "id": {"$ne": category_id}
    }, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Ya existe una categoría con este nombre")
    
    # Update category
    await db.categories.update_one(
        {"id": category_id},
        {"$set": {"name": data.name.strip()}}
    )
    
    # Get updated category
    updated = await db.categories.find_one({"id": category_id}, {"_id": 0})
    if isinstance(updated['created_at'], str):
        updated['created_at'] = datetime.fromisoformat(updated['created_at'])
    
    return Category(**updated)

@api_router.delete("/categories/{category_id}")
async def delete_category(category_id: str, request: Request, authorization: Optional[str] = Header(None)):
    """Delete a category"""
    user = await get_current_user(request, authorization)
    
    # Find category
    category = await db.categories.find_one({"id": category_id, "user_id": user.id}, {"_id": 0})
    if not category:
        raise HTTPException(status_code=404, detail="Categoría no encontrada")
    
    # Don't allow deleting default categories
    if category.get("is_default"):
        raise HTTPException(status_code=400, detail="No se pueden eliminar las categorías predeterminadas")
    
    await db.categories.delete_one({"id": category_id})
    return {"message": "Categoría eliminada"}

# ==================== TRANSACTION ROUTES ====================

@api_router.post("/transactions", response_model=Transaction)
async def create_transaction(data: TransactionCreate, request: Request, authorization: Optional[str] = Header(None)):
    """Create a new transaction"""
    user = await get_current_user(request, authorization)
    
    transaction = Transaction(
        user_id=user.id,
        type=data.type,
        amount=data.amount,
        currency=data.currency,
        category=data.category,
        description=data.description,
        date=data.date
    )
    
    transaction_doc = transaction.model_dump()
    transaction_doc["created_at"] = transaction_doc["created_at"].isoformat()
    transaction_doc["updated_at"] = transaction_doc["updated_at"].isoformat()
    
    await db.transactions.insert_one(transaction_doc)
    return transaction

@api_router.get("/transactions", response_model=List[Transaction])
async def get_transactions(
    request: Request,
    authorization: Optional[str] = Header(None),
    type: Optional[str] = None,
    currency: Optional[str] = None,
    category: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None
):
    """Get user transactions with filters"""
    user = await get_current_user(request, authorization)
    
    query = {"user_id": user.id}
    
    if type:
        query["type"] = type
    if currency:
        query["currency"] = currency
    if category:
        query["category"] = category
    if start_date:
        query["date"] = {"$gte": start_date}
    if end_date:
        if "date" not in query:
            query["date"] = {}
        query["date"]["$lte"] = end_date
    
    transactions = await db.transactions.find(query, {"_id": 0}).sort("date", -1).to_list(1000)
    
    # Convert timestamps
    for t in transactions:
        if isinstance(t['created_at'], str):
            t['created_at'] = datetime.fromisoformat(t['created_at'])
        if isinstance(t['updated_at'], str):
            t['updated_at'] = datetime.fromisoformat(t['updated_at'])
    
    return transactions

@api_router.put("/transactions/{transaction_id}", response_model=Transaction)
async def update_transaction(
    transaction_id: str,
    data: TransactionUpdate,
    request: Request,
    authorization: Optional[str] = Header(None)
):
    """Update a transaction"""
    user = await get_current_user(request, authorization)
    
    # Check if transaction exists and belongs to user
    existing = await db.transactions.find_one({"id": transaction_id, "user_id": user.id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Transaction not found")
    
    # Update fields
    update_data = {k: v for k, v in data.model_dump().items() if v is not None}
    if update_data:
        update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
        await db.transactions.update_one({"id": transaction_id}, {"$set": update_data})
    
    # Get updated transaction
    updated = await db.transactions.find_one({"id": transaction_id}, {"_id": 0})
    
    # Convert timestamps
    if isinstance(updated['created_at'], str):
        updated['created_at'] = datetime.fromisoformat(updated['created_at'])
    if isinstance(updated['updated_at'], str):
        updated['updated_at'] = datetime.fromisoformat(updated['updated_at'])
    
    return Transaction(**updated)

@api_router.delete("/transactions/{transaction_id}")
async def delete_transaction(transaction_id: str, request: Request, authorization: Optional[str] = Header(None)):
    """Delete a transaction"""
    user = await get_current_user(request, authorization)
    
    result = await db.transactions.delete_one({"id": transaction_id, "user_id": user.id})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Transaction not found")
    
    return {"message": "Transaction deleted successfully"}

# ==================== ANALYTICS ROUTES ====================

@api_router.get("/analytics/summary")
async def get_summary(
    request: Request,
    authorization: Optional[str] = Header(None),
    period: str = "month",  # day, week, month
    currency: Optional[str] = None,
    category: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None
):
    """Get analytics summary"""
    user = await get_current_user(request, authorization)
    
    query = {"user_id": user.id}
    
    if currency:
        query["currency"] = currency
    if category:
        query["category"] = category
    if start_date:
        query["date"] = {"$gte": start_date}
    if end_date:
        if "date" not in query:
            query["date"] = {}
        query["date"]["$lte"] = end_date
    
    transactions = await db.transactions.find(query, {"_id": 0}).to_list(10000)
    
    # Calculate totals
    totals = {
        "PEN": {"income": 0, "expense": 0, "balance": 0},
        "USD": {"income": 0, "expense": 0, "balance": 0}
    }
    
    by_category = {}
    by_date = {}
    
    for t in transactions:
        curr = t["currency"]
        amount = t["amount"]
        t_type = t["type"]
        cat = t["category"]
        date = t["date"]
        
        # Totals
        if t_type == "income":
            totals[curr]["income"] += amount
        else:
            totals[curr]["expense"] += amount
        
        # By category
        key = f"{cat}_{curr}"
        if key not in by_category:
            by_category[key] = {"category": cat, "currency": curr, "income": 0, "expense": 0}
        
        if t_type == "income":
            by_category[key]["income"] += amount
        else:
            by_category[key]["expense"] += amount
        
        # By date
        date_key = f"{date}_{curr}"
        if date_key not in by_date:
            by_date[date_key] = {"date": date, "currency": curr, "income": 0, "expense": 0}
        
        if t_type == "income":
            by_date[date_key]["income"] += amount
        else:
            by_date[date_key]["expense"] += amount
    
    # Calculate balances
    for curr in totals:
        totals[curr]["balance"] = totals[curr]["income"] - totals[curr]["expense"]
    
    return {
        "totals": totals,
        "by_category": list(by_category.values()),
        "by_date": sorted(by_date.values(), key=lambda x: x["date"])
    }

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()