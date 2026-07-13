import os
import time
import uuid
import json
import shutil
import cv2
import math
import asyncio
from fastapi import APIRouter, UploadFile, File, Form, Depends, HTTPException
from fastapi.responses import StreamingResponse
from app.routers.auth import get_current_user
from app.db.models import User
from python_detection.tire_detector import TireDetector

router = APIRouter(prefix="/api/tires", tags=["tires"])

STORAGE_DIR = os.path.join("storage", "tires")
os.makedirs(STORAGE_DIR, exist_ok=True)

# In-memory session telemetry state
sessions = {}

def cleanup_session_files(session_id: str):
    """
    Deletes all files from STORAGE_DIR that contain the session_id in their filename.
    """
    if os.path.exists(STORAGE_DIR):
        for filename in os.listdir(STORAGE_DIR):
            if session_id in filename:
                file_path = os.path.join(STORAGE_DIR, filename)
                try:
                    os.remove(file_path)
                except Exception as e:
                    print(f"Failed to remove {file_path}: {e}")

@router.post("/upload-init")
async def upload_init_media(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user)
):
    """
    Initializes a tire detection session by saving the uploaded file 
    and extracting the first frame to let the user select/draw their ROI.
    """
    ext = os.path.splitext(file.filename)[1].lower()
    is_image = ext in (".png", ".jpg", ".jpeg", ".webp")
    is_video = ext in (".mp4", ".avi", ".mov", ".mkv")
    
    if not is_image and not is_video:
        raise HTTPException(status_code=400, detail="Unsupported file format. Provide a valid video or image.")
        
    session_id = uuid.uuid4().hex
    input_filename = f"input_{session_id}{ext}"
    input_path = os.path.join(STORAGE_DIR, input_filename)
    
    try:
        with open(input_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save upload: {str(e)}")
        
    width, height, total_frames, fps = 960, 540, 1, 25.0
    preview_filename = f"preview_{session_id}.jpg"
    preview_path = os.path.join(STORAGE_DIR, preview_filename)
    
    try:
        if is_image:
            frame = cv2.imread(input_path)
            if frame is None:
                raise HTTPException(status_code=400, detail="Invalid image file.")
            height, width = frame.shape[:2]
            # Save first frame (which is the full image) as preview
            cv2.imwrite(preview_path, frame)
        else:
            cap = cv2.VideoCapture(input_path)
            if not cap.isOpened():
                raise HTTPException(status_code=400, detail="Invalid video file.")
            
            fps = cap.get(cv2.CAP_PROP_FPS)
            if fps <= 0 or math.isnan(fps):
                fps = 25.0
            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            orig_width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
            orig_height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
            
            # Read first frame
            ret, frame = cap.read()
            if not ret or frame is None:
                cap.release()
                raise HTTPException(status_code=400, detail="Empty or corrupted video file.")
                
            # Resize preview to keep it consistent (use 640 for CPU-bound speed or 960 if CUDA available)
            import torch
            device = "cuda" if torch.cuda.is_available() else "cpu"
            target_width = 640 if device == "cpu" else 960
            
            if orig_width > target_width:
                ratio = target_width / float(orig_width)
                target_height = int(orig_height * ratio)
                frame = cv2.resize(frame, (target_width, target_height))
            else:
                target_width = orig_width
                target_height = orig_height
                
            width = target_width
            height = target_height
            cv2.imwrite(preview_path, frame)
            cap.release()
            
        sessions[session_id] = {
            "session_id": session_id,
            "status": "initialized",
            "type": "image" if is_image else "video",
            "filename": file.filename,
            "input_path": input_path,
            "preview_url": f"/static/tires/{preview_filename}",
            "width": width,
            "height": height,
            "total_frames": total_frames,
            "fps": fps,
            "processed_frames": 0,
            "count": 0,
            "logs": []
        }
        
        return sessions[session_id]
        
    except Exception as e:
        if os.path.exists(input_path):
            os.remove(input_path)
        raise HTTPException(status_code=500, detail=f"Failed to initialize session: {str(e)}")

@router.get("/stream/{session_id}")
async def stream_processing(
    session_id: str,
    polygon: str = None, # JSON-encoded list: "[[x,y],[x,y],...]"
    line_axis: str = "vertical",
    line_position_ratio: float = 0.5,
    line: str = None, # JSON: {"start":[x,y],"end":[x,y]}; normalized coordinates
    direction: str = "a_to_b"
):
    """
    Returns an MJPEG stream showing the frame-by-frame tire detection process in real-time.
    """
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Processing session not found.")
        
    session = sessions[session_id]
    session["status"] = "processing"
    
    # Parse polygon coordinates
    polygon_list = None
    if polygon:
        try:
            polygon_list = json.loads(polygon)
        except Exception:
            polygon_list = None

    line_config = None
    if line:
        try:
            line_config = json.loads(line)
        except Exception:
            raise HTTPException(status_code=422, detail="Counting line must be valid JSON.")
    if direction not in ("either", "a_to_b", "b_to_a"):
        raise HTTPException(status_code=422, detail="Invalid counting direction.")
            
    input_path = session["input_path"]
    is_image = (session["type"] == "image")
    
    async def generator():
        start_time = time.time()
        # Instantiate TireDetector in a background thread to prevent event loop freeze during model load
        detector = await asyncio.to_thread(
            TireDetector,
            line_axis=line_axis, 
            line_position_ratio=line_position_ratio,
            line=line_config,
            polygon=polygon_list,
            direction=direction
        )
        
        if is_image:
            frame = await asyncio.to_thread(cv2.imread, input_path)
            if frame is not None:
                annotated, count, detections = await asyncio.to_thread(detector.detect_static, frame)
                output_filename = f"processed_{session_id}.png"
                output_path = os.path.join(STORAGE_DIR, output_filename)
                await asyncio.to_thread(cv2.imwrite, output_path, annotated)
                
                # Format static detections for logs
                formatted_dets = [
                    {
                        "x": det["x"], "y": det["y"], "w": det["w"], "h": det["h"],
                        "centroid": det["centroid"], "area": round(det["area"], 1)
                    }
                    for det in detections
                ]
                
                # Yield frame
                _, jpeg = await asyncio.to_thread(cv2.imencode, '.jpg', annotated)
                yield (b'--frame\r\n'
                       b'Content-Type: image/jpeg\r\n\r\n' + jpeg.tobytes() + b'\r\n')
                       
                session.update({
                    "status": "completed",
                    "processed_frames": 1,
                    "count": count,
                    "processed_url": f"/static/tires/{output_filename}",
                    "latency_ms": round((time.time() - start_time) * 1000.0, 2),
                    "average_processing_fps": 1.0,
                    "resolution": f"{frame.shape[1]}x{frame.shape[0]}",
                    "logs": formatted_dets
                })
        else:
            cap = cv2.VideoCapture(input_path)
            w, h = session["width"], session["height"]
            fps = session["fps"]
            total_frames = session["total_frames"]
            
            output_filename = f"processed_{session_id}.mp4"
            output_path = os.path.join(STORAGE_DIR, output_filename)
            
            fourcc = cv2.VideoWriter_fourcc(*'mp4v')
            out = cv2.VideoWriter(output_path, fourcc, fps, (w, h))
            
            frame_count = 0
            event_logs = []
            
            try:
                while cap.isOpened():
                    # Handle pausing state dynamically
                    while session.get("status") == "paused":
                        await asyncio.sleep(0.15)
                        if session.get("status") == "terminated":
                            break
                            
                    # Handle termination state dynamically
                    if session.get("status") == "terminated":
                        break
                        
                    ret, frame = await asyncio.to_thread(cap.read)
                    if not ret or frame is None:
                        break
                        
                    frame_count += 1
                    
                    # Resize to target
                    if frame.shape[1] != w or frame.shape[0] != h:
                        frame = await asyncio.to_thread(cv2.resize, frame, (w, h))
                        
                    annotated, current_count, unique_dets, counted_this_frame = await asyncio.to_thread(
                        detector.process_frame, frame
                    )
                    
                    if counted_this_frame:
                        event_logs.append({
                            "frame": frame_count,
                            "timestamp_offset_sec": round(frame_count / fps, 2),
                            "total_count": current_count
                        })
                        
                    await asyncio.to_thread(out.write, annotated)
                    
                    # Update session state in-memory
                    session.update({
                        "processed_frames": frame_count,
                        "count": current_count,
                        "logs": event_logs
                    })
                    
                    # Yield frame
                    _, jpeg = await asyncio.to_thread(cv2.imencode, '.jpg', annotated)
                    yield (b'--frame\r\n'
                           b'Content-Type: image/jpeg\r\n\r\n' + jpeg.tobytes() + b'\r\n')
                    
                    # Small sleep to yield control to the event loop
                    await asyncio.sleep(0.001)
                    
                session.update({
                    "status": "completed" if session.get("status") != "terminated" else "terminated",
                    "processed_url": f"/static/tires/{output_filename}",
                    "latency_ms": round((time.time() - start_time) * 1000.0, 2),
                    "average_processing_fps": round(frame_count / (time.time() - start_time), 1),
                    "resolution": f"{w}x{h}"
                })
                
            finally:
                cap.release()
                out.release()
                
                # Check if generator was terminated or finished, and do appropriate cleanup
                if session.get("status") == "terminated":
                    cleanup_session_files(session_id)
                    sessions.pop(session_id, None)
                else:
                    if os.path.exists(input_path):
                        try:
                            os.remove(input_path)
                        except Exception:
                            pass
                
    return StreamingResponse(
        generator(),
        media_type="multipart/x-mixed-replace; boundary=frame"
    )

@router.post("/pause/{session_id}")
def pause_session(session_id: str):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found.")
    sessions[session_id]["status"] = "paused"
    return {"status": "paused"}

@router.post("/resume/{session_id}")
def resume_session(session_id: str):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found.")
    sessions[session_id]["status"] = "processing"
    return {"status": "processing"}

@router.post("/terminate/{session_id}")
def terminate_session(session_id: str):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found.")
    
    status = sessions[session_id].get("status")
    if status in ("completed", "initialized", "terminated"):
        cleanup_session_files(session_id)
        sessions.pop(session_id, None)
    else:
        sessions[session_id]["status"] = "terminated"
        
    return {"status": "terminated"}

@router.get("/result/{session_id}")
def get_processing_result(session_id: str):
    """
    Returns the final verification results/conclusions for the uploaded file.
    """
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Processing session not found.")
    return sessions[session_id]
