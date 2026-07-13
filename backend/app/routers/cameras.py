from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from app.db.database import get_db
from app.db.models import Camera, User
from app.routers.auth import get_current_user, require_role
from app.services.camera_streamer import camera_registry
from app.services.websocket_manager import manager
import cv2
import time
import asyncio
from concurrent.futures import ThreadPoolExecutor
from pydantic import BaseModel

router = APIRouter(prefix="/api/cameras", tags=["cameras"])

# Thread pool for blocking camera operations (cv2 I/O)
_scan_executor = ThreadPoolExecutor(max_workers=2)

class CameraCreate(BaseModel):
    name: str
    type: str  # usb, rtsp
    source: str

class DetectionConfig(BaseModel):
    mode: str  # human, shape, tire, none
    target: str  # e.g., 'all', 'circle', 'full_body', 'vertical', 'horizontal'
    ppe_enabled: bool = False
    geofence_enabled: bool = False
    reid_enabled: bool = False

@router.get("")
def get_cameras(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    cameras = db.query(Camera).all()
    result = []
    for c in cameras:
        worker = camera_registry.get_worker(c.id)
        result.append({
            "id": c.id,
            "name": c.name,
            "type": c.type,
            "source": c.source,
            "status": c.status,
            "detection_mode": worker.detection_mode if (worker and worker.is_running) else "none",
            "target_filter": worker.target_filter if (worker and worker.is_running) else "all",
            "stream_owner": getattr(worker, "stream_owner", "none") if (worker and worker.is_running) else "none"
        })
    return result

@router.get("/custom-scripts")
def get_custom_scripts(current_user: User = Depends(get_current_user)):
    """
    Scans python_detection/custom_scripts for python files and returns details.
    """
    import os
    scripts_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "python_detection", "custom_scripts")
    if not os.path.exists(scripts_dir):
        return []
    
    scripts = []
    for file in os.listdir(scripts_dir):
        if file.endswith(".py") and not file.startswith("__"):
            name = file[:-3]
            display_name = name.replace("_", " ").title()
            scripts.append({
                "id": name,
                "name": display_name,
                "filename": file
            })
    return scripts

# ───────────────────────────────────────────────────
# IMPORTANT: /scan MUST be defined before /{camera_id}
# Otherwise FastAPI will try to parse "scan" as int
# and return 422 Unprocessable Entity before reaching here.
# ───────────────────────────────────────────────────
@router.get("/scan")
async def scan_webcams(current_user: User = Depends(get_current_user)):
    """
    Scans local hardware indices (0-4) to discover active built-in or USB webcams.
    Runs in a thread pool to avoid blocking the async event loop.
    """
    def _do_scan():
        import sys
        active_devices = []
        for index in range(5):
            try:
                # Use DSHOW on Windows for faster device enumeration
                backend = cv2.CAP_DSHOW if sys.platform == "win32" else cv2.CAP_ANY
                cap = cv2.VideoCapture(index, backend)
                if cap.isOpened():
                    ret, _ = cap.read()
                    if ret:
                        active_devices.append({
                            "name": f"Local Webcam {index}",
                            "source": str(index),
                            "type": "usb"
                        })
                cap.release()
            except Exception:
                pass
        return active_devices

    loop = asyncio.get_event_loop()
    devices = await loop.run_in_executor(_scan_executor, _do_scan)
    return devices

def extract_and_normalize_url(source: str) -> str:
    import re
    from urllib.parse import urlparse, urlunparse
    source_str = source.strip()
    # Find HTTP/HTTPS URL within the source string (handles parenthetical comments/IPv4 labels)
    url_match = re.search(r'(https?://[^\s\)]+)', source_str)
    if url_match:
        url = url_match.group(1)
        try:
            parsed = urlparse(url)
            # If there's no path, or just a slash, append /video for standard IP webcam feeds
            if not parsed.path or parsed.path == "/":
                new_path = "/video"
                url = urlunparse((parsed.scheme, parsed.netloc, new_path, parsed.params, parsed.query, parsed.fragment))
            return url
        except Exception:
            return url
    return source_str

@router.post("")
async def create_camera(
    camera_data: CameraCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["Admin", "Engineer", "Operator"]))
):
    # Validate USB source is a valid integer index
    source_val = camera_data.source.strip()
    if camera_data.type == "usb":
        try:
            int(source_val)
        except ValueError:
            raise HTTPException(status_code=400, detail="USB source must be a numeric index (e.g. 0, 1, 2)")
    else:
        source_val = extract_and_normalize_url(source_val)

    camera = Camera(
        name=camera_data.name,
        type=camera_data.type,
        source=source_val,
        status="disconnected"
    )
    db.add(camera)
    db.commit()
    db.refresh(camera)

    # Register in active camera registry (in-memory workers dict)
    camera_registry.register_camera(camera.id, camera.name, camera.source, camera.type)

    # Broadcast WS event
    try:
        await manager.broadcast({
            "event": "camera_registered",
            "camera_id": camera.id
        })
    except Exception as e:
        print(f"Error broadcasting camera registration: {e}")

    return camera

@router.delete("/{camera_id}")
async def delete_camera(
    camera_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["Admin", "Engineer", "Operator"]))
):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(status_code=404, detail="Camera not found")

    camera_registry.remove_camera(camera_id)
    db.delete(camera)
    db.commit()

    # Broadcast WS event
    try:
        await manager.broadcast({
            "event": "camera_deleted",
            "camera_id": camera_id
        })
    except Exception as e:
        print(f"Error broadcasting camera deletion: {e}")

    return {"message": "Camera deleted successfully"}

@router.post("/{camera_id}/start")
async def start_camera(camera_id: int, owner: str = "none", db: Session = Depends(get_db)):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(status_code=404, detail="Camera not found")

    worker = camera_registry.get_worker(camera_id)
    if not worker:
        worker = camera_registry.register_camera(camera.id, camera.name, camera.source, camera.type)

    worker.stream_owner = owner
    worker.start()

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

    await manager.broadcast({
        "event": "camera_status_update",
        "camera_id": camera_id,
        "status": "disconnected"
    })
    return {"status": "stopped"}

import urllib.parse
import urllib.request

mobile_cam_state = {}

@router.post("/{camera_id}/flip-mobile")
async def flip_mobile_camera(camera_id: int, db: Session = Depends(get_db)):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(status_code=404, detail="Camera not found")
        
    if not camera.source.startswith("http"):
        return {"status": "skipped", "message": "Not a mobile IP network stream"}
        
    parsed = urllib.parse.urlparse(camera.source)
    base_url = f"{parsed.scheme}://{parsed.netloc}"
    
    current_front = mobile_cam_state.get(camera_id, False)
    new_front = not current_front
    mobile_cam_state[camera_id] = new_front
    
    success = False
    error_msg = ""
    
    # Try IP Webcam toggle (first on, then off)
    try:
        val = "on" if new_front else "off"
        url = f"{base_url}/settings/ffc?set={val}"
        req = urllib.request.Request(url, method="GET")
        with urllib.request.urlopen(req, timeout=2.0) as response:
            if response.status == 200:
                success = True
    except Exception as e:
        error_msg = str(e)
        
    if not success:
        # Try DroidCam toggle
        try:
            url = f"{base_url}/camera/toggle"
            req = urllib.request.Request(url, method="GET")
            with urllib.request.urlopen(req, timeout=2.0) as response:
                if response.status == 200:
                    success = True
        except Exception as e:
            error_msg = str(e)
            
    return {"status": "ok" if success else "failed", "front": new_front, "error": error_msg}

@router.post("/{camera_id}/detection")
def set_detection(camera_id: int, config: DetectionConfig):
    worker = camera_registry.get_worker(camera_id)
    if not worker:
        raise HTTPException(status_code=400, detail="Camera stream is not running")

    if config.mode == "none":
        worker.disable_detection()
    else:
        worker.enable_detection(config.mode, config.target)
        worker.ppe_enabled = config.ppe_enabled
        worker.geofence_enabled = config.geofence_enabled
        worker.reid_enabled = config.reid_enabled

    return {
        "status": "configured",
        "detection": config.mode,
        "target": config.target,
        "ppe_enabled": config.ppe_enabled,
        "geofence_enabled": config.geofence_enabled,
        "reid_enabled": config.reid_enabled
    }

# MJPEG Stream generator
def generate_mjpeg_stream(worker):
    while worker.is_running:
        with worker.lock:
            if worker.encoded_frame is None:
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

class ScriptParamsConfig(BaseModel):
    params: dict

@router.post("/{camera_id}/script-params")
def update_script_params(camera_id: int, config: ScriptParamsConfig):
    worker = camera_registry.get_worker(camera_id)
    if not worker:
        raise HTTPException(status_code=400, detail="Camera is not streaming")
    worker.custom_script_params = config.params
    return {"status": "updated", "params": config.params}

@router.post("/{camera_id}/snapshot")
def take_snapshot(camera_id: int):
    worker = camera_registry.get_worker(camera_id)
    if not worker or not worker.is_running:
        raise HTTPException(status_code=400, detail="Camera is not streaming")
    
    with worker.lock:
        if len(worker.frame_queue) == 0:
            raise HTTPException(status_code=400, detail="No frame available in buffer")
        frame = worker.frame_queue[-1].copy()
    
    from app.services.async_storage import submit_save_task
    submit_save_task(worker.camera_id, worker.name, "snapshot", ["manual_snapshot"], frame)
    return {"status": "saved"}

class GeofenceConfig(BaseModel):
    exclusion_zones: str

@router.get("/{camera_id}/geofence")
def get_geofence(camera_id: int, db: Session = Depends(get_db)):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(status_code=404, detail="Camera not found")
    return {"exclusion_zones": camera.exclusion_zones}

@router.post("/{camera_id}/geofence")
def update_geofence(camera_id: int, config: GeofenceConfig, db: Session = Depends(get_db)):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(status_code=404, detail="Camera not found")
    
    camera.exclusion_zones = config.exclusion_zones
    db.commit()
    
    worker = camera_registry.get_worker(camera_id)
    if worker:
        import json
        try:
            worker.exclusion_zones = json.loads(config.exclusion_zones)
        except Exception:
            worker.exclusion_zones = []
            
    return {"status": "updated", "exclusion_zones": config.exclusion_zones}

