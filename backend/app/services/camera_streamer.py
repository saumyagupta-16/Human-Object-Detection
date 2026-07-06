import cv2
import threading
import time
import os
from collections import deque
from datetime import datetime
from app.core.config import settings
from app.db.database import SessionLocal
from app.db.models import Camera, SystemTask
from python_detection.shape_classifier import ShapeClassifier
from python_detection.human_ssd import human_detector
from python_detection.feature_descriptor import orb_detector
from app.services.async_storage import submit_save_task
from app.services.websocket_manager import manager
import asyncio

class ThreadedCameraWorker:
    def __init__(self, camera_id: int, name: str, source: str, cam_type: str = "usb"):
        self.camera_id = camera_id
        self.name = name
        self.source = source
        self.cam_type = cam_type
        
        try:
            self.video_source = int(self.source)
        except ValueError:
            self.video_source = self.source
            
        # Thread-safe ring buffer queue
        self.buffer_size = getattr(settings, "PIPELINE_MAX_BUFFER", 15)
        self.frame_queue = deque(maxlen=self.buffer_size)
        self.encoded_frame = None
        
        self.is_running = False
        self.thread = None
        self.lock = threading.Lock()
        
        # Telemetry metrics
        self.fps = 0.0
        self.latency_ms = 0.0
        self.throughput_kbps = 0.0
        self.jpeg_quality = getattr(settings, "DEFAULT_JPEG_QUALITY", 70)
        
        # AI Detection settings
        self.detection_enabled = False
        self.detection_mode = "none"  # 'human', 'shape', 'orb'
        self.target_filter = "all"
        self.stream_owner = "none"
        
        # Cooldown management
        self.last_detection_time = 0
        self.cooldown_seconds = 3.0
        self.tracked_persons = []
        self.custom_script_params = {}

    def start(self):
        if not self.is_running:
            self.is_running = True
            self.thread = threading.Thread(target=self._capture_loop, daemon=True)
            self.thread.start()

    def stop(self):
        self.is_running = False
        if self.thread:
            self.thread.join(timeout=1.0)
        self._update_db_status("disconnected")

    def enable_detection(self, mode: str, target: str = "all"):
        self.detection_mode = mode
        self.target_filter = target
        self.detection_enabled = True

    def disable_detection(self):
        self.detection_enabled = False
        self.detection_mode = "none"

    def update_pipeline_params(self, quality: int, buffer_size: int):
        """
        Dynamically updates pipeline parameters from Control Tower
        """
        with self.lock:
            self.jpeg_quality = max(10, min(100, quality))
            if buffer_size != self.buffer_size:
                self.buffer_size = max(2, min(100, buffer_size))
                # Create a new deque with updated maxlen
                new_queue = deque(list(self.frame_queue), maxlen=self.buffer_size)
                self.frame_queue = new_queue

    def _update_db_status(self, status: str):
        db = SessionLocal()
        try:
            camera = db.query(Camera).filter(Camera.id == self.camera_id).first()
            if camera:
                camera.status = status
                db.commit()
        except Exception as e:
            print(f"Error updating DB status: {e}")
        finally:
            db.close()

    def _capture_loop(self):
        self._update_db_status("connected")
        self._log_task(f"Initializing {self.name} Pipeline", "running", 20)

        cap = None
        reconnect_attempts = 0
        max_reconnects = 5
        
        frame_times = deque(maxlen=30)
        
        while self.is_running:
            if cap is None or not cap.isOpened():
                self._update_db_status("disconnected")
                cap = cv2.VideoCapture(self.video_source)
                if not cap.isOpened():
                    reconnect_attempts += 1
                    time.sleep(2)
                    if reconnect_attempts >= max_reconnects:
                        self._update_db_status("error")
                        self._log_task(f"Failed connection to {self.name}", "failed", 100)
                        break
                    continue
                else:
                    self._update_db_status("connected")
                    reconnect_attempts = 0
                    self._log_task(f"{self.name} processing pipeline active", "completed", 100)
                    
            start_time = time.time()
            ret, frame = cap.read()
            if not ret:
                time.sleep(0.01)
                continue
                
            # Apply dynamic digital zoom if zoom_level parameter is set
            if hasattr(self, "custom_script_params") and self.custom_script_params and "zoom_level" in self.custom_script_params:
                try:
                    zoom_level = float(self.custom_script_params["zoom_level"])
                    if zoom_level > 1.0:
                        h_z, w_z = frame.shape[:2]
                        cw_z = int(w_z / zoom_level)
                        ch_z = int(h_z / zoom_level)
                        x_z = (w_z - cw_z) // 2
                        y_z = (h_z - ch_z) // 2
                        cropped = frame[y_z:y_z+ch_z, x_z:x_z+cw_z]
                        frame = cv2.resize(cropped, (w_z, h_z))
                except Exception:
                    pass

            processed_frame = frame
            detected_list = []
            count = 0
            
            # AI Inference pipeline selection
            if self.detection_enabled:
                if self.detection_mode == "shape":
                    processed_frame, count, detected_list = ShapeClassifier.classify_frame(
                        frame, target_shape=self.target_filter
                    )
                elif self.detection_mode == "custom":
                    try:
                        import importlib
                        sanitized_script = "".join(c for c in self.target_filter if c.isalnum() or c == "_")
                        module = importlib.import_module(f"python_detection.custom_scripts.{sanitized_script}")
                        importlib.reload(module)
                        try:
                            processed_frame, count, detected_list = module.process_frame(frame, self.custom_script_params)
                        except TypeError:
                            processed_frame, count, detected_list = module.process_frame(frame)
                    except Exception as e:
                        processed_frame = frame.copy()
                        cv2.putText(processed_frame, f"SCRIPT ERROR: {str(e)[:35]}", (15, 60),
                                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 0, 255), 1, cv2.LINE_AA)
                        count = 0
                        detected_list = []
                elif self.detection_mode == "human":
                    processed_frame, count, detected_list, bounding_boxes = human_detector.detect(
                        frame, target_type=self.target_filter
                    )
                    
                    # Bounding Box overlap (IoU) and HSV re-identification tracking
                    current_time = time.time()
                    new_tracked_persons = []
                    
                    # Keep track of active profiles (expire tracks if unseen for more than 10 seconds)
                    self.tracked_persons = [p for p in self.tracked_persons if current_time - p["last_seen"] < 10.0]
                    
                    for bx in bounding_boxes:
                        # Crop candidate
                        crop = frame[max(0, bx[1]):min(frame.shape[0], bx[3]), max(0, bx[0]):min(frame.shape[1], bx[2])]
                        if crop.size == 0:
                            continue
                        
                        # Compute color histogram
                        crop_resized = cv2.resize(crop, (64, 128))
                        hsv = cv2.cvtColor(crop_resized, cv2.COLOR_BGR2HSV)
                        hist = cv2.calcHist([hsv], [0, 1], None, [8, 8], [0, 180, 0, 256])
                        cv2.normalize(hist, hist, 0, 1, cv2.NORM_MINMAX)
                        
                        # 1. Search spatial overlap (IoU) with active tracked persons
                        matched_person = None
                        best_iou = 0.0
                        for p in self.tracked_persons:
                            x1 = max(bx[0], p["box"][0])
                            y1 = max(bx[1], p["box"][1])
                            x2 = min(bx[2], p["box"][2])
                            y2 = min(bx[3], p["box"][3])
                            
                            intersection = max(0, x2 - x1) * max(0, y2 - y1)
                            area1 = (bx[2] - bx[0]) * (bx[3] - bx[1])
                            area2 = (p["box"][2] - p["box"][0]) * (p["box"][3] - p["box"][1])
                            union = area1 + area2 - intersection
                            iou = intersection / max(1.0, union)
                            
                            if iou > 0.25 and iou > best_iou:
                                best_iou = iou
                                matched_person = p
                                
                        if matched_person is not None:
                            # Actively matched spatial box. Update position and timestamp.
                            matched_person["box"] = bx
                            matched_person["last_seen"] = current_time
                            new_tracked_persons.append(matched_person)
                        else:
                            # 2. Check feature similarity (re-identification)
                            is_returning = False
                            for p in self.tracked_persons:
                                similarity = cv2.compareHist(p["hist"], hist, cv2.HISTCMP_CORREL)
                                if similarity > 0.75:
                                    p["box"] = bx
                                    p["last_seen"] = current_time
                                    new_tracked_persons.append(p)
                                    is_returning = True
                                    break
                                    
                            if not is_returning:
                                # 3. New unique person! Add to tracker and save immediately.
                                new_person = {
                                    "box": bx,
                                    "hist": hist,
                                    "last_seen": current_time
                                }
                                new_tracked_persons.append(new_person)
                                self.tracked_persons.append(new_person)
                                
                                # Log immediately
                                submit_save_task(
                                    self.camera_id, 
                                    self.name, 
                                    "human", 
                                    [detected_list[0] if detected_list else "human"], 
                                    processed_frame
                                )
                                
                    self.tracked_persons = new_tracked_persons
                    # Suppress the default asynchronous save task block
                    count = 0
                    detected_list = []
                elif self.detection_mode == "mixture":
                    # target_filter is a comma-separated list of active indicators: e.g. "human,circle"
                    filters = [f.strip().lower() for f in self.target_filter.split(",")] if self.target_filter else []
                    
                    h_count = 0
                    h_list = []
                    bounding_boxes = []
                    s_count = 0
                    s_list = []
                    
                    # Run human detection only if 'human' is selected (or if list is empty/all)
                    if not filters or "human" in filters or "all" in filters:
                        processed_frame, h_count, h_list, bounding_boxes = human_detector.detect(
                            frame, target_type="all"
                        )
                    else:
                        processed_frame = frame.copy()
                        
                    # Run shape detection only if any shape is selected (or if list is empty/all)
                    shape_keywords = {"circle", "square", "rectangle", "triangle", "pentagon", "cube"}
                    active_shapes = [f for f in filters if f in shape_keywords]
                    if not filters or "all" in filters or active_shapes:
                        # Construct a comma-separated target shape filter string for target drawing inside classify_frame
                        target_shape_str = ",".join(active_shapes) if active_shapes and "all" not in filters else "all"
                        processed_frame, s_count, raw_s_list = ShapeClassifier.classify_frame(
                            processed_frame, target_shape=target_shape_str
                        )
                        s_list = raw_s_list
                        s_count = len(raw_s_list)
                    
                    current_time = time.time()
                    
                    # Track humans and trigger notifications
                    new_tracked_persons = []
                    self.tracked_persons = [p for p in self.tracked_persons if current_time - p["last_seen"] < 10.0]
                    for bx in bounding_boxes:
                        crop = frame[max(0, bx[1]):min(frame.shape[0], bx[3]), max(0, bx[0]):min(frame.shape[1], bx[2])]
                        if crop.size == 0:
                            continue
                        crop_resized = cv2.resize(crop, (64, 128))
                        hsv = cv2.cvtColor(crop_resized, cv2.COLOR_BGR2HSV)
                        hist = cv2.calcHist([hsv], [0, 1], None, [8, 8], [0, 180, 0, 256])
                        cv2.normalize(hist, hist, 0, 1, cv2.NORM_MINMAX)
                        
                        matched_person = None
                        best_iou = 0.0
                        for p in self.tracked_persons:
                            x1 = max(bx[0], p["box"][0])
                            y1 = max(bx[1], p["box"][1])
                            x2 = min(bx[2], p["box"][2])
                            y2 = min(bx[3], p["box"][3])
                            intersection = max(0, x2 - x1) * max(0, y2 - y1)
                            area1 = (bx[2] - bx[0]) * (bx[3] - bx[1])
                            area2 = (p["box"][2] - p["box"][0]) * (p["box"][3] - p["box"][1])
                            union = area1 + area2 - intersection
                            iou = intersection / max(1.0, union)
                            if iou > 0.25 and iou > best_iou:
                                best_iou = iou
                                matched_person = p
                                
                        if matched_person is not None:
                            matched_person["box"] = bx
                            matched_person["last_seen"] = current_time
                            new_tracked_persons.append(matched_person)
                        else:
                            is_returning = False
                            for p in self.tracked_persons:
                                similarity = cv2.compareHist(p["hist"], hist, cv2.HISTCMP_CORREL)
                                if similarity > 0.75:
                                    p["box"] = bx
                                    p["last_seen"] = current_time
                                    new_tracked_persons.append(p)
                                    is_returning = True
                                    break
                            if not is_returning:
                                new_person = {
                                    "box": bx,
                                    "hist": hist,
                                    "last_seen": current_time
                                }
                                new_tracked_persons.append(new_person)
                                self.tracked_persons.append(new_person)
                                # Log human detection immediately
                                submit_save_task(
                                    self.camera_id, 
                                    self.name, 
                                    "human", 
                                    [h_list[0]] if h_list else ["human"], 
                                    processed_frame
                                )
                    self.tracked_persons = new_tracked_persons
                    
                    # Submit shape classification saves on cooldown
                    if s_count > 0:
                        if current_time - self.last_detection_time > self.cooldown_seconds:
                            self.last_detection_time = current_time
                            submit_save_task(self.camera_id, self.name, "shape", s_list, processed_frame)
                            
                    count = 0
                    detected_list = []
                elif self.detection_mode == "orb":
                    processed_frame, count, detected_list = orb_detector.detect_and_match(
                        frame
                    )
                    
                # Queue storage save asynchronously to prevent main pipeline blocks
                if count > 0 and self.detection_mode != "custom":
                    current_time = time.time()
                    if current_time - self.last_detection_time > self.cooldown_seconds:
                        self.last_detection_time = current_time
                        submit_save_task(self.camera_id, self.name, self.detection_mode, detected_list, processed_frame)

            # Burn date, time, year overlay directly onto the processed frame
            now = datetime.now()
            timestamp_str = now.strftime("%Y-%m-%d %H:%M:%S")
            cv2.rectangle(processed_frame, (10, 10), (200, 35), (7, 10, 19), -1)
            cv2.putText(processed_frame, timestamp_str, (15, 27), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 242, 254), 1, cv2.LINE_AA)

            # Push processed frame to queue (thread-safe ring buffer)
            self.frame_queue.append(processed_frame)
            
            # Compress and encode latest frame
            with self.lock:
                _, buffer = cv2.imencode('.jpg', processed_frame, [cv2.IMWRITE_JPEG_QUALITY, self.jpeg_quality])
                self.encoded_frame = buffer.tobytes()
                
            # Telemetry diagnostics calculation
            end_time = time.time()
            self.latency_ms = (end_time - start_time) * 1000.0
            
            frame_times.append(end_time)
            if len(frame_times) > 1:
                self.fps = len(frame_times) / (frame_times[-1] - frame_times[0])
                
            if self.encoded_frame:
                self.throughput_kbps = (len(self.encoded_frame) * 8) / (1024.0 * max(0.001, end_time - start_time))
                
            # Broadcaster telemetry socket report (throttled rate ~every 30 frames to avoid spam)
            if len(frame_times) % 30 == 0:
                self._broadcast_pipeline_telemetry()
                
            # Frame rate cap ~30 FPS
            time_limit = 0.033
            elapsed = time.time() - start_time
            if elapsed < time_limit:
                time.sleep(time_limit - elapsed)
            
        if cap:
            cap.release()

    def _broadcast_pipeline_telemetry(self):
        manager.broadcast_threadsafe({
            "event": "telemetry",
            "camera_id": self.camera_id,
            "fps": round(self.fps, 1),
            "latency": round(self.latency_ms, 2),
            "throughput": round(self.throughput_kbps, 1),
            "buffer_depth": len(self.frame_queue),
            "quality": self.jpeg_quality
        })

    def _log_task(self, details: str, status: str, progress: int):
        db = SessionLocal()
        try:
            task_name = f"Camera Worker - {self.name}"
            task = db.query(SystemTask).filter(SystemTask.name == task_name).first()
            if not task:
                task = SystemTask(name=task_name)
                db.add(task)
            task.details = details
            task.status = status
            task.progress = progress
            db.commit()
            
            manager.broadcast_threadsafe({
                "event": "task_update",
                "task": {
                    "id": task.id,
                    "name": task.name,
                    "status": task.status,
                    "progress": task.progress,
                    "details": task.details,
                    "started_at": task.started_at.isoformat()
                }
            })
        except Exception as e:
            print(f"Error logging task: {e}")
        finally:
            db.close()


class CameraRegistry:
    def __init__(self):
        self.workers = {}

    def register_camera(self, camera_id: int, name: str, source: str, cam_type: str = "usb"):
        if camera_id in self.workers:
            self.workers[camera_id].stop()
        worker = ThreadedCameraWorker(camera_id, name, source, cam_type)
        self.workers[camera_id] = worker
        return worker

    def get_worker(self, camera_id: int) -> ThreadedCameraWorker:
        return self.workers.get(camera_id)

    def remove_camera(self, camera_id: int):
        if camera_id in self.workers:
            self.workers[camera_id].stop()
            del self.workers[camera_id]

    def stop_all(self):
        for worker in self.workers.values():
            worker.stop()
        self.workers.clear()

camera_registry = CameraRegistry()
