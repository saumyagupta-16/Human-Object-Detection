import cv2
import numpy as np
import os

class HumanDetector:
    def __init__(self):
        # Initialize OpenCV HOG descriptor for human detection
        self.hog = cv2.HOGDescriptor()
        self.hog.setSVMDetector(cv2.HOGDescriptor_getDefaultPeopleDetector())
        
        # Load Haar Cascades from cv2 data directory
        cascade_path = cv2.data.haarcascades
        self.full_body_cascade = cv2.CascadeClassifier(os.path.join(cascade_path, 'haarcascade_fullbody.xml'))
        self.upper_body_cascade = cv2.CascadeClassifier(os.path.join(cascade_path, 'haarcascade_upperbody.xml'))
        self.face_cascade = cv2.CascadeClassifier(os.path.join(cascade_path, 'haarcascade_frontalface_default.xml'))

    def detect_humans(self, frame, detection_type="all"):
        """
        Detects humans in the frame and classifies appearance.
        detection_type: 'full_body', 'half_body', or 'all'
        Returns: (processed_frame, detection_count, detected_list)
        """
        output_frame = frame.copy()
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        
        detected_list = []
        detection_count = 0
        
        # 1. Full Body Detection (Using HOG + Haar cascade fallback)
        full_bodies = []
        if detection_type in ["full_body", "all"]:
            # Run HOG
            boxes, weights = self.hog.detectMultiScale(frame, winStride=(8, 8), padding=(8, 8), scale=1.05)
            for (x, y, w, h) in boxes:
                # Filter low weight false positives
                full_bodies.append((x, y, w, h, "full_body"))
                
            # If HOG failed, try Haar Cascade full body
            if len(full_bodies) == 0 and not self.full_body_cascade.empty():
                bodies = self.full_body_cascade.detectMultiScale(gray, 1.1, 3)
                for (x, y, w, h) in bodies:
                    full_bodies.append((x, y, w, h, "full_body"))

        # 2. Half Body Detection (Using Upper Body Cascade or Frontal Face as secondary indicator)
        half_bodies = []
        if detection_type in ["half_body", "all"]:
            if not self.upper_body_cascade.empty():
                upper = self.upper_body_cascade.detectMultiScale(gray, 1.15, 3)
                for (x, y, w, h) in upper:
                    # Avoid overlapping with full bodies
                    is_overlapping = False
                    for (bx, by, bw, bh, _) in full_bodies:
                        if abs(x - bx) < w and abs(y - by) < h:
                            is_overlapping = True
                            break
                    if not is_overlapping:
                        half_bodies.append((x, y, w, h, "half_body"))
                        
            # If no upper body detected but faces found, infer half body (shoulders + head)
            if len(half_bodies) == 0 and not self.face_cascade.empty():
                faces = self.face_cascade.detectMultiScale(gray, 1.2, 4)
                for (x, y, w, h) in faces:
                    # Estimate a half body bounding box around face
                    bx = max(0, x - w)
                    by = max(0, y - h // 2)
                    bw = w * 3
                    bh = h * 4
                    # Limit to frame bounds
                    fh, fw_img = frame.shape[:2]
                    bw = min(bw, fw_img - bx)
                    bh = min(bh, fh - by)
                    
                    # Avoid overlapping
                    is_overlapping = False
                    for (fx, fy, fw, fh_b, _) in full_bodies:
                        if abs(bx - fx) < bw and abs(by - fy) < bh_b:
                            is_overlapping = True
                            break
                    if not is_overlapping:
                        half_bodies.append((bx, by, bw, bh, "half_body"))

        # Combine and Draw
        all_detections = full_bodies + half_bodies
        for (x, y, w, h, label) in all_detections:
            # Filter detections by target type
            if detection_type != "all" and label != detection_type:
                continue
                
            detection_count += 1
            detected_list.append(label)
            
            # Color coding: Green for Full Body, Cyan for Half Body
            color = (0, 255, 0) if label == "full_body" else (255, 255, 0)
            
            cv2.rectangle(output_frame, (x, y), (x + w, y + h), color, 2)
            cv2.putText(output_frame, label.replace("_", " ").upper(), (x, y - 10),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 2)
                        
        return output_frame, detection_count, detected_list

# Instantiate global detector
human_detector = HumanDetector()
