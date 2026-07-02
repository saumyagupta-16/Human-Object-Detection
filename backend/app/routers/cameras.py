from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from app.db.database import get_db
from app.db.models import Camera, User
from app.routers.auth import get_current_user, require_role
from app.services.camera_streamer import camera_registry
from app.services.websocket_manager import manager
import cv2
from python_detection.camera_radar import CameraRadar
import time
import asyncio
from pydantic import BaseModel

router = APIRouter(prefix="/api/cameras", tags=["cameras"])

class CameraCreate(BaseModel):
    name: str
    type: str  # usb, rtsp
    source: str

class DetectionConfig(BaseModel):
    mode: str  # human, shape, none
    target: str  # e.g., 'all', 'circle', 'full_body'

@router.get("")
def get_cameras(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return db.query(Camera).all()

@router.post("")
def create_camera(
    camera_data: CameraCreate, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(require_role(["Admin", "Engineer"]))
):
    camera = Camera(
        name=camera_data.name,
        type=camera_data.type,
        source=camera_data.source,
        status="disconnected"
    )
    db.add(camera)
    db.commit()
    db.refresh(camera)
    
    # Register in active camera registry
    camera_registry.register_camera(camera.id, camera.name, camera.source, camera.type)
    
    # Broadcast WS event
    try:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        loop.run_until_complete(manager.broadcast({
            "event": "camera_registered",
            "camera_id": camera.id
        }))
        loop.close()
    except Exception as e:
        print(f"Error broadcasting camera registration: {e}")
        
    return camera

@router.delete("/{camera_id}")
def delete_camera(
    camera_id: int, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(require_role(["Admin"]))
):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(status_code=404, detail="Camera not found")
        
    camera_registry.remove_camera(camera_id)
    db.delete(camera)
    db.commit()
    
    # Broadcast WS event
    try:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        loop.run_until_complete(manager.broadcast({
            "event": "camera_deleted",
            "camera_id": camera_id
        }))
        loop.close()
    except Exception as e:
        print(f"Error broadcasting camera deletion: {e}")
        
    return {"message": "Camera deleted successfully"}

@router.post("/{camera_id}/start")
async def start_camera(camera_id: int, db: Session = Depends(get_db)):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(status_code=404, detail="Camera not found")
        
    worker = camera_registry.get_worker(camera_id)
    if not worker:
        worker = camera_registry.register_camera(camera.id, camera.name, camera.source, camera.type)
    
    worker.start()
    
    # Broadcast status change immediately from the main thread event loop
    await manager.broadcast({
        "event": "camera_status_update",
        "camera_id": camera_id,
        "status": "connected"
    })
    return {"status": "started"}

@router.post("/{camera_id}/stop")
async def stop_camera(camera_id: int):
    worker = camera_registry.get_worker(camera_id)
    if worker:
        worker.stop()
        
    # Broadcast status change immediately from the main thread event loop
    await manager.broadcast({
        "event": "camera_status_update",
        "camera_id": camera_id,
        "status": "disconnected"
    })
    return {"status": "stopped"}

@router.post("/{camera_id}/detection")
def set_detection(camera_id: int, config: DetectionConfig):
    worker = camera_registry.get_worker(camera_id)
    if not worker:
        raise HTTPException(status_code=400, detail="Camera stream is not running")
        
    if config.mode == "none":
        worker.disable_detection()
    else:
        worker.enable_detection(config.mode, config.target)
        
    return {"status": "configured", "detection": config.mode, "target": config.target}

# Auto detect active webcams
@router.get("/scan")
def scan_webcams(current_user: User = Depends(get_current_user)):
    """
    Scans to detect active built-in or USB webcams using CameraRadar.
    """
    return CameraRadar.scan_local_devices()

# MJPEG Stream generator
def generate_mjpeg_stream(worker):
    while worker.is_running:
        with worker.lock:
            if worker.encoded_frame is None:
                # Wait briefly for a frame
                time.sleep(0.01)
                continue
            frame_bytes = worker.encoded_frame
            
        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')
        time.sleep(0.04)  # ~25 FPS output limit

@router.get("/{camera_id}/stream")
def get_stream(camera_id: int):
    worker = camera_registry.get_worker(camera_id)
    if not worker or not worker.is_running:
        raise HTTPException(status_code=400, detail="Camera is not streaming. Start it first.")
        
    return StreamingResponse(
        generate_mjpeg_stream(worker),
        media_type="multipart/x-mixed-replace; boundary=frame"
    )

class PipelineParamsConfig(BaseModel):
    quality: int
    buffer_size: int

@router.post("/{camera_id}/params")
def update_pipeline_params(camera_id: int, config: PipelineParamsConfig):
    worker = camera_registry.get_worker(camera_id)
    if not worker:
        raise HTTPException(status_code=400, detail="Camera is not streaming")
    worker.update_pipeline_params(config.quality, config.buffer_size)
    return {"status": "updated", "quality": config.quality, "buffer_size": config.buffer_size}
