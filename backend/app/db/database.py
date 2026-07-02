from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from app.core.config import settings

# Setup database engine with robust connection pool configuration
engine = create_engine(
    settings.DATABASE_URL,
    connect_args={"check_same_thread": False, "timeout": 30} if "sqlite" in settings.DATABASE_URL else {},
    pool_size=10,          # Keep up to 10 persistent connections open
    max_overflow=20,       # Allow bursting up to 20 additional connections
    pool_recycle=3600,     # Recycle connections older than 1 hour to prevent leaks
    pool_pre_ping=True     # Auto-verify connection viability before executing queries
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
