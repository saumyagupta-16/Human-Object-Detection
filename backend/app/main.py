from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import os
import shutil

from app.core.config import settings
from app.db.database import engine, Base, SessionLocal
from app.db.models import User, Camera, SystemTask
from app.core.security import get_password_hash
from app.routers import auth, cameras, analytics, tires
from app.services.websocket_manager import manager
from app.services.camera_streamer import camera_registry
from python_detection.model_downloader import download_models
from sqlalchemy import text

app = FastAPI(title=settings.APP_NAME)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Ensure folders exist
os.makedirs(settings.SCREENSHOTS_DIR, exist_ok=True)
# Mount static folder for screenshots
app.mount("/static", StaticFiles(directory="storage"), name="static")

# Include API Routers
app.include_router(auth.router)
app.include_router(cameras.router)
app.include_router(analytics.router)
app.include_router(tires.router)

# Seed database and setup tables
@app.on_event("startup")
def startup_event():
    # Run the model downloader
    download_models()
    
    # Create DB tables
    Base.metadata.create_all(bind=engine)
    
    db = SessionLocal()
    try:
        # Dynamically add exclusion_zones column to cameras if not exists
        try:
            db.execute(text("ALTER TABLE cameras ADD COLUMN exclusion_zones TEXT"))
            db.commit()
        except Exception:
            pass
            
        # Seed predefined roles/users if empty
        roles_to_seed = [
            (settings.DEFAULT_ADMIN_EMAIL, settings.DEFAULT_ADMIN_PASSWORD, "Admin"),
            (settings.DEFAULT_ENGINEER_EMAIL, settings.DEFAULT_ENGINEER_PASSWORD, "Engineer"),
            (settings.DEFAULT_OPERATOR_EMAIL, settings.DEFAULT_OPERATOR_PASSWORD, "Operator"),
        ]
        
        for email, password, role in roles_to_seed:
            user_exists = db.query(User).filter(User.email == email).first()
            if not user_exists:
                db.add(User(
                    email=email,
                    hashed_password=get_password_hash(password),
                    role=role
                ))
        
        # Seed a dummy system task to show on dashboard initialization
        task_exists = db.query(SystemTask).filter(SystemTask.name == "System Core Pipeline").first()
        if not task_exists:
            db.add(SystemTask(
                name="System Core Pipeline",
                status="running",
                progress=100,
                details="Background telemetry workers and security layers running active."
            ))
            
        # Seed a default webcam if none exist
        cam_exists = db.query(Camera).filter(Camera.source == "0").first()
        if not cam_exists:
            db.add(Camera(
                name="Built-In Webcam 1",
                type="usb",
                source="0",
                status="disconnected"
            ))
            
        db.commit()

        all_cameras = db.query(Camera).all()
        for cam in all_cameras:
            cam.status = "disconnected"
            camera_registry.register_camera(cam.id, cam.name, cam.source, cam.type)
            print(f"Re-registered camera: [{cam.id}] {cam.name} (source={cam.source})")
        db.commit()

    except Exception as e:
        print(f"Error seeding database: {e}")
    finally:
        db.close()

# Shutdown handler to close camera threads
@app.on_event("shutdown")
def shutdown_event():
    camera_registry.stop_all()

# WebSocket Endpoint
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            # Keep connection alive, listen for ping/messages
            data = await websocket.receive_text()
            # Echo back or process commands if needed
            await websocket.send_json({"event": "pong", "message": data})
    except WebSocketDisconnect:
        manager.disconnect(websocket)
