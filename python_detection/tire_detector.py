import csv
import os
import sqlite3
import time
import urllib.request
from datetime import datetime

import cv2
import numpy as np


class TireDetector:
    """YOLO tire detector with a tire-track-only, user-configured line counter."""

    def __init__(self, line_axis="vertical", line_position_ratio=0.5, line=None,
                 polygon=None, direction="a_to_b", confidence_threshold=0.20,
                 iou_threshold=0.35, imgsz=None, **_unused):
        self.line_axis = line_axis
        self.line_position_ratio = float(line_position_ratio)
        self.line = self._validate_line(line)
        self.polygon = polygon or []
        self.direction = direction
        self.confidence_threshold = confidence_threshold
        self.iou_threshold = iou_threshold
        self.tire_count = 0
        self.counted_ids = set()
        self.track_sides = {}  # stable signed side (-1 or 1) for each YOLO tire track
        self.armed_track_ids = set()
        self.active_tracks = {}
        self.next_local_track_id = -1
        self.max_track_history = 30
        self._frame_index = 0
        self.prev_time = time.time()
        self.crossing_indicator_frames = 0
        self.db_path = os.path.abspath(os.path.join("backend", "camera_platform_dev.db"))
        self.csv_path = os.path.abspath("tire_counts.csv")
        self._init_sqlite_db()

        self.device = "cuda" if self._is_cuda_available() else "cpu"
        self.imgsz = imgsz or (640 if self.device == "cuda" else 480)
        # Counting is safety-critical: inspect every frame so a fast tire is not skipped.
        self.yolo_interval = 1
        self.tire_model = None
        self.tire_class_id = None
        model_path = self._check_and_download_model(
            "tire_detector.pt",
            "https://huggingface.co/suniltvl/truck-wheel-detector-yolov8-model/resolve/main/best.pt",
        )
        try:
            from ultralytics import YOLO
            self.tire_model = YOLO(model_path)
            self.tire_model.to(self.device)
            for class_id, name in self.tire_model.names.items():
                if any(term in str(name).lower() for term in ("tire", "tyre", "wheel")):
                    self.tire_class_id = int(class_id)
                    break
            if self.tire_class_id is None:
                raise RuntimeError("The configured model has no tire/wheel class.")
            print(f"[TireDetector] Loaded tire-only model on {self.device}; class={self.tire_class_id}")
        except Exception as exc:
            self.tire_model = None
            print(f"[TireDetector] Tire model unavailable: {exc}")

    @staticmethod
    def _validate_line(line):
        if not isinstance(line, dict):
            return None
        start, end = line.get("start"), line.get("end")
        if not (isinstance(start, (list, tuple)) and isinstance(end, (list, tuple)) and len(start) == 2 and len(end) == 2):
            return None
        try:
            points = [[max(0.0, min(1.0, float(v))) for v in point] for point in (start, end)]
        except (TypeError, ValueError):
            return None
        if np.hypot(points[1][0] - points[0][0], points[1][1] - points[0][1]) < 0.02:
            return None
        return {"start": points[0], "end": points[1]}

    def _is_cuda_available(self):
        try:
            import torch
            return torch.cuda.is_available()
        except ImportError:
            return False

    def _check_and_download_model(self, name, url):
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models", name)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        if not os.path.exists(path):
            try:
                urllib.request.urlretrieve(url, path)
            except Exception as exc:
                print(f"[TireDetector] Could not download weights: {exc}")
        return path

    def _init_sqlite_db(self):
        try:
            os.makedirs(os.path.dirname(self.db_path), exist_ok=True)
            with sqlite3.connect(self.db_path) as conn:
                conn.execute("""CREATE TABLE IF NOT EXISTS tire_crossings (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, timestamp TEXT, track_id INTEGER,
                    confidence REAL, centroid_x INTEGER, centroid_y INTEGER,
                    line_x TEXT, total_count INTEGER)""")
        except Exception as exc:
            print(f"[TireDetector] Database init error: {exc}")

    def _line_pixels(self, width, height):
        if self.line:
            start, end = self.line["start"], self.line["end"]
            return (int(start[0] * width), int(start[1] * height)), (int(end[0] * width), int(end[1] * height))
        if self.line_axis == "horizontal":
            y = int(self.line_position_ratio * height)
            return (0, y), (width - 1, y)
        x = int(self.line_position_ratio * width)
        return (x, 0), (x, height - 1)

    def _in_roi(self, point, width, height):
        if len(self.polygon) < 3:
            return True
        polygon = np.array([(int(x * width), int(y * height)) for x, y in self.polygon], dtype=np.int32)
        return cv2.pointPolygonTest(polygon, point, False) >= 0

    @staticmethod
    def _iou(box_a, box_b):
        ax1, ay1, ax2, ay2 = box_a
        bx1, by1, bx2, by2 = box_b
        ix1, iy1, ix2, iy2 = max(ax1, bx1), max(ay1, by1), min(ax2, bx2), min(ay2, by2)
        intersection = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
        union = (ax2 - ax1) * (ay2 - ay1) + (bx2 - bx1) * (by2 - by1) - intersection
        return intersection / union if union > 0 else 0.0

    def _local_track_id(self, box, centroid, already_matched):
        """Associate a current-frame YOLO tire with one previous local track."""
        best_id, best_score = None, 0.0
        for track_id, track in self.active_tracks.items():
            if track_id in already_matched or track["lost"] > 4:
                continue
            distance = np.hypot(centroid[0] - track["centroid"][0], centroid[1] - track["centroid"][1])
            box_diagonal = np.hypot(box[2] - box[0], box[3] - box[1])
            max_distance = max(140.0, min(360.0, box_diagonal * 0.75))
            score = max(self._iou(box, track["box"]), max(0.0, 1.0 - distance / max_distance) * 0.20)
            if (score >= 0.15 or distance <= max_distance) and score > best_score:
                best_id, best_score = track_id, score
        if best_id is not None:
            return best_id
        track_id = self.next_local_track_id
        self.next_local_track_id -= 1
        return track_id

    def _log_crossing_event(self, track_id, confidence, cx, cy, line_start, line_end):
        timestamp = datetime.now().isoformat()
        line_value = f"{line_start[0]},{line_start[1]}:{line_end[0]},{line_end[1]}"
        try:
            exists = os.path.exists(self.csv_path)
            with open(self.csv_path, "a", newline="", encoding="utf-8") as output:
                writer = csv.writer(output)
                if not exists:
                    writer.writerow(["Timestamp", "Track_ID", "Confidence", "Centroid_X", "Centroid_Y", "Line", "Total_Count"])
                writer.writerow([timestamp, track_id, round(confidence, 4), cx, cy, line_value, self.tire_count])
            with sqlite3.connect(self.db_path) as conn:
                conn.execute("INSERT INTO tire_crossings (timestamp, track_id, confidence, centroid_x, centroid_y, line_x, total_count) VALUES (?, ?, ?, ?, ?, ?, ?)",
                             (timestamp, track_id, confidence, cx, cy, line_value, self.tire_count))
        except Exception as exc:
            print(f"[TireDetector] Crossing log error: {exc}")

    def process_frame(self, frame):
        self._frame_index += 1
        height, width = frame.shape[:2]
        line_start, line_end = self._line_pixels(width, height)
        annotated = frame.copy()
        fps = 1.0 / max(time.time() - self.prev_time, 1e-5)
        self.prev_time = time.time()
        if self.tire_model is None:
            cv2.line(annotated, line_start, line_end, (0, 0, 255), 2)
            cv2.putText(annotated, "TIRE MODEL UNAVAILABLE", (20, 40), cv2.FONT_HERSHEY_SIMPLEX, .7, (0, 0, 255), 2)
            return annotated, self.tire_count, [], False

        run_yolo = self._frame_index == 1 or self._frame_index % self.yolo_interval == 0
        detected_ids = set()
        if run_yolo:
            try:
                # Do not use ByteTrack here. It can omit IDs for valid, partly occluded tires;
                # this detector has one local, deterministic tire-only tracker below.
                results = self.tire_model(source=frame, conf=self.confidence_threshold,
                                          iou=self.iou_threshold, classes=[self.tire_class_id], device=self.device,
                                          verbose=False, imgsz=self.imgsz)
                boxes = results[0].boxes if results and results[0].boxes is not None else None
                matched_track_ids = set()
                if boxes is not None:
                    for index in range(len(boxes)):
                        x1, y1, x2, y2 = boxes.xyxy[index].cpu().numpy().tolist()
                        centroid = (int((x1 + x2) / 2), int((y1 + y2) / 2))
                        if not self._in_roi(centroid, width, height):
                            continue
                        box = (x1, y1, x2, y2)
                        track_id = self._local_track_id(box, centroid, matched_track_ids)
                        matched_track_ids.add(track_id)
                        prior = self.active_tracks.get(track_id, {})
                        history = (prior.get("history") or []) + [centroid]
                        self.active_tracks[track_id] = {"box": box, "centroid": centroid,
                            "confidence": float(boxes.conf[index]), "history": history[-self.max_track_history:], "seen": prior.get("seen", 0) + 1,
                            "lost": 0}
                        detected_ids.add(track_id)
            except Exception as exc:
                print(f"[TireDetector] YOLO tire inference error: {exc}")

        for track_id in list(self.active_tracks):
            if track_id not in detected_ids:
                self.active_tracks[track_id]["lost"] += 1
                if self.active_tracks[track_id]["lost"] > 12:
                    self.active_tracks.pop(track_id, None)
                    self.track_sides.pop(track_id, None)
                    self.armed_track_ids.discard(track_id)

        counted = False
        detections = []
        dx, dy = line_end[0] - line_start[0], line_end[1] - line_start[1]
        length = max(np.hypot(dx, dy), 1.0)
        dead_band = max(6.0, min(width, height) * 0.012)
        # Only objects moving through this local gate are relevant. This removes stationary
        # tire stacks/fans and prevents activity elsewhere in the warehouse from appearing.
        gate_distance = max(100.0, min(width, height) * 0.18)
        min_normal_travel = max(24.0, min(width, height) * 0.025)
        for track_id, track in self.active_tracks.items():
            x1, y1, x2, y2 = track["box"]
            cx, cy = track["centroid"]
            signed_distance = ((cx - line_start[0]) * dy - (cy - line_start[1]) * dx) / length
            current_side = 1 if signed_distance > dead_band else -1 if signed_distance < -dead_band else 0
            previous_side = self.track_sides.get(track_id)
            normal_history = [((point[0] - line_start[0]) * dy - (point[1] - line_start[1]) * dx) / length for point in track["history"]]
            normal_travel = normal_history[-1] - normal_history[0] if len(normal_history) > 1 else 0.0
            moving_in_direction = (
                (self.direction == "a_to_b" and normal_travel >= min_normal_travel) or
                (self.direction == "b_to_a" and normal_travel <= -min_normal_travel) or
                (self.direction == "either" and abs(normal_travel) >= min_normal_travel)
            )

            # A candidate must originate on the entry side, then genuinely move toward the line.
            if current_side == -1 and (self.direction != "b_to_a"):
                self.armed_track_ids.add(track_id)
            elif current_side == 1 and self.direction == "b_to_a":
                self.armed_track_ids.add(track_id)

            # Draw only moving tire candidates inside the line gate; do not draw stationary items.
            show_candidate = track["lost"] == 0 and moving_in_direction and abs(signed_distance) <= gate_distance
            if show_candidate:
                detections.append([int(x1), int(y1), int(x2 - x1), int(y2 - y1)])
                color = (0, 255, 0)
                cv2.rectangle(annotated, (int(x1), int(y1)), (int(x2), int(y2)), color, 2)
                cv2.putText(annotated, f"MOVING TIRE #{abs(track_id)}", (int(x1), max(18, int(y1) - 6)), cv2.FONT_HERSHEY_SIMPLEX, .5, color, 2)
                cv2.circle(annotated, (cx, cy), 4, (0, 255, 255), -1)

            # Count only an observed, armed tire that crosses the finite line segment.
            if track["lost"] != 0 or track["seen"] < 2:
                continue
            if current_side == 0:
                continue
            self.track_sides[track_id] = current_side
            if (previous_side is None or previous_side == current_side or track_id in self.counted_ids or
                    track_id not in self.armed_track_ids or not moving_in_direction or len(track["history"]) < 2):
                continue
            p0, p1 = track["history"][-2], track["history"][-1]
            s0 = ((p0[0] - line_start[0]) * dy - (p0[1] - line_start[1]) * dx) / length
            s1 = ((p1[0] - line_start[0]) * dy - (p1[1] - line_start[1]) * dx) / length
            fraction = s0 / (s0 - s1) if s0 != s1 else 0.5
            hit = (p0[0] + fraction * (p1[0] - p0[0]), p0[1] + fraction * (p1[1] - p0[1]))
            projection = ((hit[0] - line_start[0]) * dx + (hit[1] - line_start[1]) * dy) / (length * length)
            direction_ok = self.direction == "either" or (self.direction == "a_to_b" and previous_side < current_side) or (self.direction == "b_to_a" and previous_side > current_side)
            if -0.08 <= projection <= 1.08 and direction_ok:
                self.tire_count += 1
                self.counted_ids.add(track_id)
                counted = True
                self.crossing_indicator_frames = 10
                self._log_crossing_event(track_id, track["confidence"], cx, cy, line_start, line_end)
                print(f"[TireDetector] Tire #{track_id} crossed configured line. Count={self.tire_count}")

        line_color = (0, 255, 0) if self.crossing_indicator_frames else (0, 0, 255)
        cv2.line(annotated, line_start, line_end, line_color, 4 if self.crossing_indicator_frames else 2)
        if self.crossing_indicator_frames:
            self.crossing_indicator_frames -= 1
        cv2.putText(annotated, "TIRE COUNT LINE", (line_start[0] + 8, max(24, line_start[1] - 8)), cv2.FONT_HERSHEY_SIMPLEX, .55, line_color, 2)
        cv2.rectangle(annotated, (10, 10), (360, 128), (20, 20, 20), -1)
        cv2.putText(annotated, "TIRE COUNTING SYSTEM", (20, 35), cv2.FONT_HERSHEY_SIMPLEX, .6, (255, 255, 255), 2)
        cv2.putText(annotated, f"Tires Counted: {self.tire_count}", (20, 62), cv2.FONT_HERSHEY_SIMPLEX, .65, (0, 255, 100), 2)
        cv2.putText(annotated, f"YOLO tire tracks: {len(self.active_tracks)} | FPS: {fps:.1f}", (20, 88), cv2.FONT_HERSHEY_SIMPLEX, .45, (0, 242, 254), 1)
        cv2.putText(annotated, f"Tire confidence threshold: {self.confidence_threshold:.2f}", (20, 112), cv2.FONT_HERSHEY_SIMPLEX, .42, (0, 242, 254), 1)
        return annotated, self.tire_count, detections, counted

    def detect_static(self, frame):
        annotated = frame.copy()
        if self.tire_model is None:
            return annotated, 0, []
        detections = []
        try:
            results = self.tire_model(frame, conf=self.confidence_threshold, iou=self.iou_threshold, device=self.device, verbose=False, imgsz=self.imgsz)
            boxes = results[0].boxes if results and results[0].boxes is not None else None
            if boxes is not None:
                for i in range(len(boxes)):
                    if int(boxes.cls[i]) != self.tire_class_id:
                        continue
                    x1, y1, x2, y2 = boxes.xyxy[i].cpu().numpy().tolist()
                    x, y, w, h = int(x1), int(y1), int(x2-x1), int(y2-y1)
                    centroid = (x + w // 2, y + h // 2)
                    if self._in_roi(centroid, frame.shape[1], frame.shape[0]):
                        detections.append({"x": x, "y": y, "w": w, "h": h, "centroid": centroid, "area": float(w*h)})
                        cv2.rectangle(annotated, (x, y), (x+w, y+h), (0, 255, 0), 2)
                        cv2.putText(annotated, "TIRE", (x, max(18, y-5)), cv2.FONT_HERSHEY_SIMPLEX, .5, (0, 255, 0), 2)
        except Exception as exc:
            print(f"[TireDetector] Static detection error: {exc}")
        return annotated, len(detections), detections
