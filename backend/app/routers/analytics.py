from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
import os
from app.db.database import get_db
from app.db.models import Camera, DetectionLog, SystemTask, User
from app.routers.auth import get_current_user

router = APIRouter(prefix="/api/analytics", tags=["analytics"])

@router.get("/dashboard")
def get_dashboard_stats(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    # Total cameras count
    total_cameras = db.query(Camera).count()
    active_cameras = db.query(Camera).filter(Camera.status == "connected").count()
    
    # Total detections
    total_detections = db.query(DetectionLog).count()
    human_detections = db.query(DetectionLog).filter(DetectionLog.detection_type == "human").count()
    shape_detections = db.query(DetectionLog).filter(DetectionLog.detection_type == "shape").count()
    
    # Task list
    tasks = db.query(SystemTask).order_by(SystemTask.started_at.desc()).all()
    
    # Let's aggregate historical detections for charts (last 7 days or hourly for demo)
    # We can group by classification
    log_types = db.query(
        DetectionLog.appearance_type, 
        func.count(DetectionLog.id)
    ).group_by(DetectionLog.appearance_type).all()
    
    distribution = {t[0]: t[1] for t in log_types}
    
    # Fetch all camera objects for client-side name resolutions
    cams = db.query(Camera).all()
    cams_list = [{"id": c.id, "name": c.name} for c in cams]
    
    return {
        "cameras": {
            "total": total_cameras,
            "active": active_cameras,
            "list": cams_list
        },
        "detections": {
            "total": total_detections,
            "human": human_detections,
            "shape": shape_detections,
            "distribution": distribution
        },
        "tasks": [
            {
                "id": t.id,
                "name": t.name,
                "status": t.status,
                "progress": t.progress,
                "details": t.details,
                "started_at": t.started_at.isoformat()
            } for t in tasks
        ]
    }

@router.get("/logs")
def get_detection_logs(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    logs = db.query(DetectionLog).order_by(DetectionLog.timestamp.desc()).limit(100).all()
    
    result = []
    for log in logs:
        result.append({
            "id": log.id,
            "camera_name": log.camera.name if log.camera else "Unknown",
            "detection_type": log.detection_type,
            "appearance_type": log.appearance_type,
            "screenshot_path": log.screenshot_path,
            "timestamp": log.timestamp.isoformat()
        })
        
    return result

@router.delete("/logs/delete")
def delete_detection_logs(
    log_ids: str = None,  # comma separated e.g. "1,2,3" or "all"
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if not log_ids:
        return {"message": "No IDs provided"}
    
    if log_ids == "all":
        # Delete all files
        logs = db.query(DetectionLog).all()
        for log in logs:
            if log.screenshot_path:
                clean_path = log.screenshot_path.replace("/static/", "storage/")
                if os.path.exists(clean_path):
                    try:
                        os.remove(clean_path)
                    except Exception:
                        pass
        db.query(DetectionLog).delete()
        db.commit()
        return {"message": "All saved snapshots deleted"}
        
    ids = [int(x) for x in log_ids.split(",") if x.strip()]
    logs = db.query(DetectionLog).filter(DetectionLog.id.in_(ids)).all()
    for log in logs:
        if log.screenshot_path:
            clean_path = log.screenshot_path.replace("/static/", "storage/")
            if os.path.exists(clean_path):
                try:
                    os.remove(clean_path)
                except Exception:
                    pass
        db.delete(log)
    db.commit()
    return {"message": f"Successfully deleted {len(logs)} snapshots"}
