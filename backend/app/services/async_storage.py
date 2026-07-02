import cv2
import os
import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from app.core.config import settings
from app.db.database import SessionLocal
from app.db.models import DetectionLog
from app.services.websocket_manager import manager

# Thread pool for non-blocking I/O operations
executor = ThreadPoolExecutor(max_workers=4)

def _save_detection_blocking(camera_id: int, camera_name: str, mode: str, items: list, frame):
    """
    Synchronous function executing in a separate thread.
    Saves screenshot to disk and logs details to the SQLite Database.
    """
    timestamp_str = datetime.now().strftime("%Y%m%d_%H%M%S")
    filename = f"cam_{camera_id}_{timestamp_str}.jpg"
    filepath = os.path.join(settings.SCREENSHOTS_DIR, filename)
    
    # Save file to storage
    cv2.imwrite(filepath, frame)
    
    # Database Transaction
    db = SessionLocal()
    try:
        dir_name = os.path.basename(settings.SCREENSHOTS_DIR)
        for item in items:
            log = DetectionLog(
                camera_id=camera_id,
                detection_type=mode,
                appearance_type=item,
                screenshot_path=f"/static/{dir_name}/{filename}"
            )
            db.add(log)
        db.commit()
        
        # Broadcast real-time websocket alert event
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        loop.run_until_complete(manager.broadcast({
            "event": "detection",
            "camera_id": camera_id,
            "camera_name": camera_name,
            "type": mode,
            "count": len(items),
            "details": ", ".join(items),
            "screenshot": f"/static/{dir_name}/{filename}",
            "timestamp": datetime.now().isoformat()
        }))
        loop.close()
    except Exception as e:
        print(f"Async storage pipeline error: {e}")
    finally:
        db.close()


def submit_save_task(camera_id: int, camera_name: str, mode: str, items: list, frame):
    """
    Submits the save operations to the thread pool, returning immediately.
    """
    executor.submit(_save_detection_blocking, camera_id, camera_name, mode, items, frame)
