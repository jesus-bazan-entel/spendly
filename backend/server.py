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
    active_workspace_id: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Workspace(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    name: str
    type: str  # "personal" or "business"
    tax_id: Optional[str] = None  # e.g. RUC for Peruvian business
    description: Optional[str] = None
    exchange_rate_pen_per_usd: float = 3.75  # manual rate; 1 USD = X PEN
    is_default: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Activity(BaseModel):
    """Project / Venture / Consultancy inside a business workspace."""
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    workspace_id: str
    user_id: str
    name: str
    type: str  # "project" | "venture" | "consultancy"
    client: Optional[str] = None
    description: Optional[str] = None
    status: str = "active"  # active | completed | paused | cancelled
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    budget_amount: Optional[float] = None
    budget_currency: Optional[str] = None  # PEN | USD
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Budget(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    workspace_id: str
    user_id: str
    category: str
    currency: str  # PEN | USD
    amount: float
    period: str = "month"  # "month" | "week"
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
    workspace_id: Optional[str] = None
    name: str
    is_default: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Transaction(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    workspace_id: Optional[str] = None
    activity_id: Optional[str] = None  # optional link to project/venture/consultancy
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
    activity_id: Optional[str] = None

class TransactionUpdate(BaseModel):
    type: Optional[str] = None
    amount: Optional[float] = None
    currency: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    date: Optional[str] = None
    activity_id: Optional[str] = None

class WorkspaceCreate(BaseModel):
    name: str
    type: str  # "personal" | "business"
    tax_id: Optional[str] = None
    description: Optional[str] = None

class WorkspaceUpdate(BaseModel):
    name: Optional[str] = None
    tax_id: Optional[str] = None
    description: Optional[str] = None
    exchange_rate_pen_per_usd: Optional[float] = None

class ActivityCreate(BaseModel):
    name: str
    type: str  # project | venture | consultancy
    client: Optional[str] = None
    description: Optional[str] = None
    status: str = "active"
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    budget_amount: Optional[float] = None
    budget_currency: Optional[str] = None

class ActivityUpdate(BaseModel):
    name: Optional[str] = None
    client: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    budget_amount: Optional[float] = None
    budget_currency: Optional[str] = None

class BudgetCreate(BaseModel):
    category: str
    currency: str
    amount: float
    period: str = "month"

class BudgetUpdate(BaseModel):
    category: Optional[str] = None
    currency: Optional[str] = None
    amount: Optional[float] = None
    period: Optional[str] = None

class ExchangeRateUpdate(BaseModel):
    exchange_rate_pen_per_usd: float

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

# ==================== WORKSPACE HELPERS ====================

async def _insert_workspace(user_id: str, name: str, wtype: str, tax_id: Optional[str] = None,
                            is_default: bool = False) -> Workspace:
    ws = Workspace(
        user_id=user_id,
        name=name,
        type=wtype,
        tax_id=tax_id,
        is_default=is_default,
    )
    doc = ws.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    await db.workspaces.insert_one(doc)
    return ws

async def ensure_default_workspaces(user_id: str) -> str:
    """Guarantees the user has a Personal + Apolo Next SAC workspace.

    Returns the id of the active workspace (creates/sets one if missing).
    Also migrates legacy transactions/categories without workspace_id into Personal.
    """
    existing = await db.workspaces.find({"user_id": user_id}, {"_id": 0}).to_list(100)

    personal = next((w for w in existing if w["type"] == "personal"), None)
    if not personal:
        ws = await _insert_workspace(user_id, "Personal", "personal", is_default=True)
        personal = ws.model_dump()

    business_exists = any(w["type"] == "business" for w in existing)
    if not business_exists:
        await _insert_workspace(user_id, "Apolo Next SAC", "business", is_default=False)

    # Migrate legacy docs without workspace_id into Personal
    personal_id = personal["id"]
    await db.categories.update_many(
        {"user_id": user_id, "workspace_id": {"$in": [None, ""]}},
        {"$set": {"workspace_id": personal_id}},
    )
    await db.categories.update_many(
        {"user_id": user_id, "workspace_id": {"$exists": False}},
        {"$set": {"workspace_id": personal_id}},
    )
    await db.transactions.update_many(
        {"user_id": user_id, "workspace_id": {"$in": [None, ""]}},
        {"$set": {"workspace_id": personal_id}},
    )
    await db.transactions.update_many(
        {"user_id": user_id, "workspace_id": {"$exists": False}},
        {"$set": {"workspace_id": personal_id}},
    )

    # Ensure user has active_workspace_id set
    user_doc = await db.users.find_one({"id": user_id}, {"_id": 0})
    if user_doc and not user_doc.get("active_workspace_id"):
        await db.users.update_one(
            {"id": user_id}, {"$set": {"active_workspace_id": personal_id}}
        )
        return personal_id
    return user_doc.get("active_workspace_id") if user_doc else personal_id

async def get_active_workspace(user: User) -> Workspace:
    ws_id = user.active_workspace_id
    if not ws_id:
        ws_id = await ensure_default_workspaces(user.id)
    ws_doc = await db.workspaces.find_one(
        {"id": ws_id, "user_id": user.id}, {"_id": 0}
    )
    if not ws_doc:
        # fall back to any workspace
        ws_id = await ensure_default_workspaces(user.id)
        ws_doc = await db.workspaces.find_one(
            {"id": ws_id, "user_id": user.id}, {"_id": 0}
        )
        if not ws_doc:
            raise HTTPException(status_code=404, detail="Workspace no encontrado")
    if isinstance(ws_doc["created_at"], str):
        ws_doc["created_at"] = datetime.fromisoformat(ws_doc["created_at"])
    return Workspace(**ws_doc)

async def create_default_categories_for_workspace(user_id: str, workspace_id: str,
                                                   wtype: str) -> None:
    """Seed default categories depending on workspace type."""
    if wtype == "business":
        defaults = [
            "Sueldos", "Servicios", "Impuestos", "Marketing",
            "Equipos", "Software", "Honorarios", "Logística",
            "Proveedores", "Oficina", "Otros",
        ]
    else:
        defaults = [
            "Comida", "Salud", "Movilidad", "Entretenimiento",
            "Educación", "Vivienda", "Servicios", "Compras", "Otros",
        ]
    for name in defaults:
        cat = Category(user_id=user_id, workspace_id=workspace_id,
                       name=name, is_default=True)
        doc = cat.model_dump()
        doc["created_at"] = doc["created_at"].isoformat()
        await db.categories.insert_one(doc)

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
    """Create default workspaces (Personal + Apolo Next SAC) and seed categories for both."""
    personal_ws = await _insert_workspace(user_id, "Personal", "personal", is_default=True)
    business_ws = await _insert_workspace(
        user_id, "Apolo Next SAC", "business",
        tax_id=None, is_default=False,
    )
    await create_default_categories_for_workspace(user_id, personal_ws.id, "personal")
    await create_default_categories_for_workspace(user_id, business_ws.id, "business")

    # Set personal as the active workspace
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"active_workspace_id": personal_ws.id}},
    )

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
    """Get current user (lazy-migrates legacy accounts to the workspace model)."""
    user = await get_current_user(request, authorization)
    if not user.active_workspace_id:
        active_id = await ensure_default_workspaces(user.id)
        user.active_workspace_id = active_id
    return user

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
    """Get all categories for the current workspace"""
    user = await get_current_user(request, authorization)
    ws = await get_active_workspace(user)

    categories = await db.categories.find(
        {"user_id": user.id, "workspace_id": ws.id}, {"_id": 0}
    ).sort("name", 1).to_list(1000)

    for cat in categories:
        if isinstance(cat['created_at'], str):
            cat['created_at'] = datetime.fromisoformat(cat['created_at'])

    return categories

@api_router.post("/categories", response_model=Category)
async def create_category(data: CategoryCreate, request: Request,
                          authorization: Optional[str] = Header(None)):
    """Create a new category in the active workspace"""
    user = await get_current_user(request, authorization)
    ws = await get_active_workspace(user)

    existing = await db.categories.find_one({
        "user_id": user.id,
        "workspace_id": ws.id,
        "name": data.name.strip(),
    }, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Ya existe una categoría con este nombre")

    category = Category(
        user_id=user.id,
        workspace_id=ws.id,
        name=data.name.strip(),
        is_default=False,
    )
    cat_doc = category.model_dump()
    cat_doc["created_at"] = cat_doc["created_at"].isoformat()
    await db.categories.insert_one(cat_doc)
    return category

@api_router.put("/categories/{category_id}", response_model=Category)
async def update_category(category_id: str, data: CategoryCreate, request: Request,
                          authorization: Optional[str] = Header(None)):
    """Update a category name (scoped to current workspace)"""
    user = await get_current_user(request, authorization)
    ws = await get_active_workspace(user)

    category = await db.categories.find_one(
        {"id": category_id, "user_id": user.id, "workspace_id": ws.id}, {"_id": 0}
    )
    if not category:
        raise HTTPException(status_code=404, detail="Categoría no encontrada")
    if category.get("is_default"):
        raise HTTPException(status_code=400, detail="No se pueden editar las categorías predeterminadas")

    existing = await db.categories.find_one({
        "user_id": user.id,
        "workspace_id": ws.id,
        "name": data.name.strip(),
        "id": {"$ne": category_id},
    }, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Ya existe una categoría con este nombre")

    await db.categories.update_one(
        {"id": category_id}, {"$set": {"name": data.name.strip()}}
    )
    updated = await db.categories.find_one({"id": category_id}, {"_id": 0})
    if isinstance(updated['created_at'], str):
        updated['created_at'] = datetime.fromisoformat(updated['created_at'])
    return Category(**updated)

@api_router.delete("/categories/{category_id}")
async def delete_category(category_id: str, request: Request,
                          authorization: Optional[str] = Header(None)):
    """Delete a category from the active workspace"""
    user = await get_current_user(request, authorization)
    ws = await get_active_workspace(user)

    category = await db.categories.find_one(
        {"id": category_id, "user_id": user.id, "workspace_id": ws.id}, {"_id": 0}
    )
    if not category:
        raise HTTPException(status_code=404, detail="Categoría no encontrada")
    if category.get("is_default"):
        raise HTTPException(status_code=400, detail="No se pueden eliminar las categorías predeterminadas")

    await db.categories.delete_one({"id": category_id})
    return {"message": "Categoría eliminada"}

# ==================== TRANSACTION ROUTES ====================

@api_router.post("/transactions", response_model=Transaction)
async def create_transaction(data: TransactionCreate, request: Request,
                             authorization: Optional[str] = Header(None)):
    """Create a new transaction in the active workspace"""
    user = await get_current_user(request, authorization)
    ws = await get_active_workspace(user)

    if data.type not in ("income", "expense"):
        raise HTTPException(status_code=400, detail="Tipo inválido")
    if data.currency not in ("PEN", "USD"):
        raise HTTPException(status_code=400, detail="Moneda inválida")
    if data.amount < 0:
        raise HTTPException(status_code=400, detail="El monto no puede ser negativo")

    if data.activity_id:
        activity = await db.activities.find_one(
            {"id": data.activity_id, "user_id": user.id, "workspace_id": ws.id},
            {"_id": 0},
        )
        if not activity:
            raise HTTPException(status_code=400, detail="Actividad inválida para este workspace")

    transaction = Transaction(
        user_id=user.id,
        workspace_id=ws.id,
        activity_id=data.activity_id,
        type=data.type,
        amount=data.amount,
        currency=data.currency,
        category=data.category,
        description=data.description,
        date=data.date,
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
    activity_id: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
):
    """Get transactions in the active workspace with filters"""
    user = await get_current_user(request, authorization)
    ws = await get_active_workspace(user)

    query = {"user_id": user.id, "workspace_id": ws.id}
    if type:
        query["type"] = type
    if currency:
        query["currency"] = currency
    if category:
        query["category"] = category
    if activity_id:
        query["activity_id"] = activity_id
    if start_date:
        query["date"] = {"$gte": start_date}
    if end_date:
        if "date" not in query:
            query["date"] = {}
        query["date"]["$lte"] = end_date

    transactions = await db.transactions.find(query, {"_id": 0}).sort("date", -1).to_list(1000)

    for t in transactions:
        if isinstance(t['created_at'], str):
            t['created_at'] = datetime.fromisoformat(t['created_at'])
        if isinstance(t['updated_at'], str):
            t['updated_at'] = datetime.fromisoformat(t['updated_at'])

    return transactions

@api_router.get("/transactions/export")
async def export_transactions_csv(
    request: Request,
    authorization: Optional[str] = Header(None),
    type: Optional[str] = None,
    currency: Optional[str] = None,
    category: Optional[str] = None,
    activity_id: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
):
    """Export transactions of the active workspace as CSV."""
    import csv
    import io
    from fastapi.responses import StreamingResponse

    user = await get_current_user(request, authorization)
    ws = await get_active_workspace(user)

    query = {"user_id": user.id, "workspace_id": ws.id}
    if type:
        query["type"] = type
    if currency:
        query["currency"] = currency
    if category:
        query["category"] = category
    if activity_id:
        query["activity_id"] = activity_id
    if start_date:
        query["date"] = {"$gte": start_date}
    if end_date:
        if "date" not in query:
            query["date"] = {}
        query["date"]["$lte"] = end_date

    transactions = await db.transactions.find(query, {"_id": 0}).sort("date", -1).to_list(100000)

    # Build lookup for activity names
    activity_ids = list({t.get("activity_id") for t in transactions if t.get("activity_id")})
    activities_lookup: dict = {}
    if activity_ids:
        acts = await db.activities.find(
            {"id": {"$in": activity_ids}, "user_id": user.id}, {"_id": 0}
        ).to_list(1000)
        activities_lookup = {a["id"]: a for a in acts}

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "date", "type", "amount", "currency", "category",
        "description", "activity", "activity_type", "activity_client",
    ])
    for t in transactions:
        act = activities_lookup.get(t.get("activity_id") or "", {})
        writer.writerow([
            t.get("date", ""),
            t.get("type", ""),
            f"{t.get('amount', 0):.2f}",
            t.get("currency", ""),
            t.get("category", ""),
            (t.get("description") or "").replace("\n", " "),
            act.get("name", ""),
            act.get("type", ""),
            act.get("client", ""),
        ])
    buf.seek(0)

    filename = f"transactions_{ws.name.replace(' ', '_')}.csv"
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

@api_router.put("/transactions/{transaction_id}", response_model=Transaction)
async def update_transaction(
    transaction_id: str,
    data: TransactionUpdate,
    request: Request,
    authorization: Optional[str] = Header(None),
):
    """Update a transaction in the active workspace"""
    user = await get_current_user(request, authorization)
    ws = await get_active_workspace(user)

    existing = await db.transactions.find_one(
        {"id": transaction_id, "user_id": user.id, "workspace_id": ws.id}, {"_id": 0}
    )
    if not existing:
        raise HTTPException(status_code=404, detail="Transaction not found")

    update_data = {k: v for k, v in data.model_dump().items() if v is not None}
    if "type" in update_data and update_data["type"] not in ("income", "expense"):
        raise HTTPException(status_code=400, detail="Tipo inválido")
    if "currency" in update_data and update_data["currency"] not in ("PEN", "USD"):
        raise HTTPException(status_code=400, detail="Moneda inválida")
    if "activity_id" in update_data and update_data["activity_id"]:
        activity = await db.activities.find_one(
            {"id": update_data["activity_id"], "user_id": user.id, "workspace_id": ws.id},
            {"_id": 0},
        )
        if not activity:
            raise HTTPException(status_code=400, detail="Actividad inválida para este workspace")

    if update_data:
        update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
        await db.transactions.update_one({"id": transaction_id}, {"$set": update_data})

    updated = await db.transactions.find_one({"id": transaction_id}, {"_id": 0})
    if isinstance(updated['created_at'], str):
        updated['created_at'] = datetime.fromisoformat(updated['created_at'])
    if isinstance(updated['updated_at'], str):
        updated['updated_at'] = datetime.fromisoformat(updated['updated_at'])
    return Transaction(**updated)

@api_router.delete("/transactions/{transaction_id}")
async def delete_transaction(transaction_id: str, request: Request,
                             authorization: Optional[str] = Header(None)):
    """Delete a transaction in the active workspace"""
    user = await get_current_user(request, authorization)
    ws = await get_active_workspace(user)

    result = await db.transactions.delete_one(
        {"id": transaction_id, "user_id": user.id, "workspace_id": ws.id}
    )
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
    activity_id: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
):
    """Analytics summary scoped to the active workspace.

    Adds a `consolidated` block that converts USD to PEN using the workspace
    exchange rate so the user sees a single-currency bottom line.
    """
    user = await get_current_user(request, authorization)
    ws = await get_active_workspace(user)

    query = {"user_id": user.id, "workspace_id": ws.id}
    if currency:
        query["currency"] = currency
    if category:
        query["category"] = category
    if activity_id:
        query["activity_id"] = activity_id
    if start_date:
        query["date"] = {"$gte": start_date}
    if end_date:
        if "date" not in query:
            query["date"] = {}
        query["date"]["$lte"] = end_date

    transactions = await db.transactions.find(query, {"_id": 0}).to_list(10000)

    totals = {
        "PEN": {"income": 0, "expense": 0, "balance": 0},
        "USD": {"income": 0, "expense": 0, "balance": 0},
    }
    by_category: dict = {}
    by_date: dict = {}
    by_activity: dict = {}

    for t in transactions:
        curr = t["currency"]
        amount = t["amount"]
        t_type = t["type"]
        cat = t["category"]
        date = t["date"]
        act_id = t.get("activity_id")

        if t_type == "income":
            totals[curr]["income"] += amount
        else:
            totals[curr]["expense"] += amount

        key = f"{cat}_{curr}"
        if key not in by_category:
            by_category[key] = {"category": cat, "currency": curr, "income": 0, "expense": 0}
        by_category[key]["income" if t_type == "income" else "expense"] += amount

        date_key = f"{date}_{curr}"
        if date_key not in by_date:
            by_date[date_key] = {"date": date, "currency": curr, "income": 0, "expense": 0}
        by_date[date_key]["income" if t_type == "income" else "expense"] += amount

        if act_id:
            ak = f"{act_id}_{curr}"
            if ak not in by_activity:
                by_activity[ak] = {
                    "activity_id": act_id, "currency": curr,
                    "income": 0, "expense": 0,
                }
            by_activity[ak]["income" if t_type == "income" else "expense"] += amount

    for curr in totals:
        totals[curr]["balance"] = totals[curr]["income"] - totals[curr]["expense"]

    # Enrich by_activity with activity metadata
    if by_activity:
        acts = await db.activities.find(
            {"id": {"$in": [v["activity_id"] for v in by_activity.values()]},
             "user_id": user.id},
            {"_id": 0},
        ).to_list(1000)
        meta = {a["id"]: a for a in acts}
        for row in by_activity.values():
            a = meta.get(row["activity_id"], {})
            row["activity_name"] = a.get("name")
            row["activity_type"] = a.get("type")
            row["activity_status"] = a.get("status")
            row["activity_client"] = a.get("client")

    rate = ws.exchange_rate_pen_per_usd or 0
    consolidated = {
        "currency": "PEN",
        "exchange_rate_pen_per_usd": rate,
        "income": totals["PEN"]["income"] + totals["USD"]["income"] * rate,
        "expense": totals["PEN"]["expense"] + totals["USD"]["expense"] * rate,
    }
    consolidated["balance"] = consolidated["income"] - consolidated["expense"]

    return {
        "workspace": {"id": ws.id, "name": ws.name, "type": ws.type},
        "totals": totals,
        "consolidated": consolidated,
        "by_category": list(by_category.values()),
        "by_date": sorted(by_date.values(), key=lambda x: x["date"]),
        "by_activity": list(by_activity.values()),
    }

# ==================== WORKSPACE ROUTES ====================

@api_router.get("/workspaces", response_model=List[Workspace])
async def list_workspaces(request: Request, authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    await ensure_default_workspaces(user.id)
    workspaces = await db.workspaces.find(
        {"user_id": user.id}, {"_id": 0}
    ).sort("created_at", 1).to_list(100)
    for ws in workspaces:
        if isinstance(ws["created_at"], str):
            ws["created_at"] = datetime.fromisoformat(ws["created_at"])
    return workspaces

@api_router.get("/workspaces/current", response_model=Workspace)
async def get_current_workspace(request: Request, authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    return await get_active_workspace(user)

@api_router.post("/workspaces", response_model=Workspace)
async def create_workspace(data: WorkspaceCreate, request: Request,
                           authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    if data.type not in ("personal", "business"):
        raise HTTPException(status_code=400, detail="Tipo inválido. Use 'personal' o 'business'")

    ws = Workspace(
        user_id=user.id,
        name=data.name.strip(),
        type=data.type,
        tax_id=data.tax_id,
        description=data.description,
    )
    doc = ws.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    await db.workspaces.insert_one(doc)
    await create_default_categories_for_workspace(user.id, ws.id, data.type)
    return ws

@api_router.put("/workspaces/{workspace_id}", response_model=Workspace)
async def update_workspace(workspace_id: str, data: WorkspaceUpdate, request: Request,
                           authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    existing = await db.workspaces.find_one(
        {"id": workspace_id, "user_id": user.id}, {"_id": 0}
    )
    if not existing:
        raise HTTPException(status_code=404, detail="Workspace no encontrado")

    update_data = {k: v for k, v in data.model_dump().items() if v is not None}
    if update_data:
        await db.workspaces.update_one({"id": workspace_id}, {"$set": update_data})

    updated = await db.workspaces.find_one({"id": workspace_id}, {"_id": 0})
    if isinstance(updated["created_at"], str):
        updated["created_at"] = datetime.fromisoformat(updated["created_at"])
    return Workspace(**updated)

@api_router.delete("/workspaces/{workspace_id}")
async def delete_workspace(workspace_id: str, request: Request,
                           authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    ws = await db.workspaces.find_one(
        {"id": workspace_id, "user_id": user.id}, {"_id": 0}
    )
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace no encontrado")
    if ws.get("is_default"):
        raise HTTPException(status_code=400, detail="No se puede eliminar el workspace por defecto")

    count = await db.workspaces.count_documents({"user_id": user.id})
    if count <= 1:
        raise HTTPException(status_code=400, detail="Debes mantener al menos un workspace")

    # Cascade delete
    await db.categories.delete_many({"user_id": user.id, "workspace_id": workspace_id})
    await db.transactions.delete_many({"user_id": user.id, "workspace_id": workspace_id})
    await db.activities.delete_many({"user_id": user.id, "workspace_id": workspace_id})
    await db.budgets.delete_many({"user_id": user.id, "workspace_id": workspace_id})
    await db.workspaces.delete_one({"id": workspace_id})

    # If it was the active one, fall back to the first remaining
    if user.active_workspace_id == workspace_id:
        remaining = await db.workspaces.find_one(
            {"user_id": user.id}, {"_id": 0}, sort=[("created_at", 1)]
        )
        await db.users.update_one(
            {"id": user.id},
            {"$set": {"active_workspace_id": remaining["id"] if remaining else None}},
        )
    return {"message": "Workspace eliminado"}

@api_router.post("/workspaces/{workspace_id}/switch", response_model=Workspace)
async def switch_workspace(workspace_id: str, request: Request,
                           authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    ws = await db.workspaces.find_one(
        {"id": workspace_id, "user_id": user.id}, {"_id": 0}
    )
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace no encontrado")
    await db.users.update_one(
        {"id": user.id}, {"$set": {"active_workspace_id": workspace_id}}
    )
    if isinstance(ws["created_at"], str):
        ws["created_at"] = datetime.fromisoformat(ws["created_at"])
    return Workspace(**ws)

@api_router.put("/workspaces/{workspace_id}/exchange-rate", response_model=Workspace)
async def update_exchange_rate(workspace_id: str, data: ExchangeRateUpdate,
                               request: Request, authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    ws = await db.workspaces.find_one(
        {"id": workspace_id, "user_id": user.id}, {"_id": 0}
    )
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace no encontrado")
    if data.exchange_rate_pen_per_usd <= 0:
        raise HTTPException(status_code=400, detail="El tipo de cambio debe ser positivo")
    await db.workspaces.update_one(
        {"id": workspace_id},
        {"$set": {"exchange_rate_pen_per_usd": data.exchange_rate_pen_per_usd}},
    )
    updated = await db.workspaces.find_one({"id": workspace_id}, {"_id": 0})
    if isinstance(updated["created_at"], str):
        updated["created_at"] = datetime.fromisoformat(updated["created_at"])
    return Workspace(**updated)

# ==================== ACTIVITY ROUTES ====================

@api_router.get("/activities", response_model=List[Activity])
async def list_activities(
    request: Request,
    authorization: Optional[str] = Header(None),
    type: Optional[str] = None,
    status: Optional[str] = None,
):
    user = await get_current_user(request, authorization)
    ws = await get_active_workspace(user)
    query = {"user_id": user.id, "workspace_id": ws.id}
    if type:
        query["type"] = type
    if status:
        query["status"] = status
    items = await db.activities.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    for a in items:
        if isinstance(a["created_at"], str):
            a["created_at"] = datetime.fromisoformat(a["created_at"])
    return items

@api_router.post("/activities", response_model=Activity)
async def create_activity(data: ActivityCreate, request: Request,
                          authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    ws = await get_active_workspace(user)
    if data.type not in ("project", "venture", "consultancy"):
        raise HTTPException(status_code=400, detail="Tipo inválido. Use project/venture/consultancy")
    if data.status not in ("active", "completed", "paused", "cancelled"):
        raise HTTPException(status_code=400, detail="Estado inválido")
    if data.budget_currency and data.budget_currency not in ("PEN", "USD"):
        raise HTTPException(status_code=400, detail="Moneda inválida")

    activity = Activity(
        workspace_id=ws.id,
        user_id=user.id,
        name=data.name.strip(),
        type=data.type,
        client=data.client,
        description=data.description,
        status=data.status,
        start_date=data.start_date,
        end_date=data.end_date,
        budget_amount=data.budget_amount,
        budget_currency=data.budget_currency,
    )
    doc = activity.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    await db.activities.insert_one(doc)
    return activity

@api_router.put("/activities/{activity_id}", response_model=Activity)
async def update_activity(activity_id: str, data: ActivityUpdate, request: Request,
                          authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    existing = await db.activities.find_one(
        {"id": activity_id, "user_id": user.id}, {"_id": 0}
    )
    if not existing:
        raise HTTPException(status_code=404, detail="Actividad no encontrada")

    update_data = {k: v for k, v in data.model_dump().items() if v is not None}
    if "status" in update_data and update_data["status"] not in (
        "active", "completed", "paused", "cancelled"
    ):
        raise HTTPException(status_code=400, detail="Estado inválido")
    if update_data:
        await db.activities.update_one({"id": activity_id}, {"$set": update_data})

    updated = await db.activities.find_one({"id": activity_id}, {"_id": 0})
    if isinstance(updated["created_at"], str):
        updated["created_at"] = datetime.fromisoformat(updated["created_at"])
    return Activity(**updated)

@api_router.delete("/activities/{activity_id}")
async def delete_activity(activity_id: str, request: Request,
                          authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    existing = await db.activities.find_one(
        {"id": activity_id, "user_id": user.id}, {"_id": 0}
    )
    if not existing:
        raise HTTPException(status_code=404, detail="Actividad no encontrada")
    await db.activities.delete_one({"id": activity_id})
    # Unlink transactions that referenced this activity
    await db.transactions.update_many(
        {"user_id": user.id, "activity_id": activity_id},
        {"$set": {"activity_id": None}},
    )
    return {"message": "Actividad eliminada"}

# ==================== BUDGET ROUTES ====================

@api_router.get("/budgets", response_model=List[Budget])
async def list_budgets(request: Request, authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    ws = await get_active_workspace(user)
    items = await db.budgets.find(
        {"user_id": user.id, "workspace_id": ws.id}, {"_id": 0}
    ).sort("category", 1).to_list(1000)
    for b in items:
        if isinstance(b["created_at"], str):
            b["created_at"] = datetime.fromisoformat(b["created_at"])
    return items

@api_router.post("/budgets", response_model=Budget)
async def create_budget(data: BudgetCreate, request: Request,
                        authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    ws = await get_active_workspace(user)
    if data.currency not in ("PEN", "USD"):
        raise HTTPException(status_code=400, detail="Moneda inválida")
    if data.period not in ("month", "week"):
        raise HTTPException(status_code=400, detail="Período inválido")
    if data.amount <= 0:
        raise HTTPException(status_code=400, detail="El monto debe ser positivo")

    existing = await db.budgets.find_one({
        "user_id": user.id,
        "workspace_id": ws.id,
        "category": data.category,
        "currency": data.currency,
        "period": data.period,
    }, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Ya existe un presupuesto para esa combinación")

    budget = Budget(
        workspace_id=ws.id,
        user_id=user.id,
        category=data.category,
        currency=data.currency,
        amount=data.amount,
        period=data.period,
    )
    doc = budget.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    await db.budgets.insert_one(doc)
    return budget

@api_router.put("/budgets/{budget_id}", response_model=Budget)
async def update_budget(budget_id: str, data: BudgetUpdate, request: Request,
                        authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    existing = await db.budgets.find_one(
        {"id": budget_id, "user_id": user.id}, {"_id": 0}
    )
    if not existing:
        raise HTTPException(status_code=404, detail="Presupuesto no encontrado")

    update_data = {k: v for k, v in data.model_dump().items() if v is not None}
    if "currency" in update_data and update_data["currency"] not in ("PEN", "USD"):
        raise HTTPException(status_code=400, detail="Moneda inválida")
    if "period" in update_data and update_data["period"] not in ("month", "week"):
        raise HTTPException(status_code=400, detail="Período inválido")
    if "amount" in update_data and update_data["amount"] <= 0:
        raise HTTPException(status_code=400, detail="El monto debe ser positivo")
    if update_data:
        await db.budgets.update_one({"id": budget_id}, {"$set": update_data})

    updated = await db.budgets.find_one({"id": budget_id}, {"_id": 0})
    if isinstance(updated["created_at"], str):
        updated["created_at"] = datetime.fromisoformat(updated["created_at"])
    return Budget(**updated)

@api_router.delete("/budgets/{budget_id}")
async def delete_budget(budget_id: str, request: Request,
                        authorization: Optional[str] = Header(None)):
    user = await get_current_user(request, authorization)
    existing = await db.budgets.find_one(
        {"id": budget_id, "user_id": user.id}, {"_id": 0}
    )
    if not existing:
        raise HTTPException(status_code=404, detail="Presupuesto no encontrado")
    await db.budgets.delete_one({"id": budget_id})
    return {"message": "Presupuesto eliminado"}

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