from sqlalchemy import Column, Integer, String, DateTime, Float, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from app.db.database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(String, nullable=False)  # Admin, Engineer, Operator
    created_at = Column(DateTime, default=datetime.now)

class Camera(Base):
    __tablename__ = "cameras"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    type = Column(String, default="usb")  # usb, rtsp, custom
    source = Column(String, nullable=False)  # '0' or RTSP URL
    status = Column(String, default="disconnected")  # connected, disconnected, error
    exclusion_zones = Column(String, nullable=True)  # JSON-encoded array of polygon coordinates
    created_at = Column(DateTime, default=datetime.now)
    
    logs = relationship("DetectionLog", back_populates="camera", cascade="all, delete-orphan")

class DetectionLog(Base):
    __tablename__ = "detection_logs"

    id = Column(Integer, primary_key=True, index=True)
    camera_id = Column(Integer, ForeignKey("cameras.id"), nullable=False)
    detection_type = Column(String, nullable=False)  # human, shape
    appearance_type = Column(String, nullable=False)  # full_body, half_body, circle, square, rectangle, cube, etc.
    screenshot_path = Column(String, nullable=True)
    timestamp = Column(DateTime, default=datetime.now)

    camera = relationship("Camera", back_populates="logs")

class SystemTask(Base):
    __tablename__ = "system_tasks"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    status = Column(String, default="running")  # running, completed, failed
    progress = Column(Integer, default=0)  # 0 to 100
    details = Column(String, nullable=True)
    started_at = Column(DateTime, default=datetime.now)
