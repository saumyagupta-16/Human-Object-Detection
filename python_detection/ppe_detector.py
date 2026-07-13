import cv2
import numpy as np

class PPEDetector:
    def __init__(self):
        self.yolo_model = None
        # Try loading ultralytics YOLO model if available
        try:
            from ultralytics import YOLO
            import os
            # If the user has a custom ppe model or wants to load one
            model_path = os.path.join(os.path.dirname(__file__), "models", "ppe_yolov8n.pt")
            if os.path.exists(model_path):
                self.yolo_model = YOLO(model_path)
                print("Loaded custom YOLOv8 PPE model.")
        except Exception:
            pass

    def detect_ppe(self, crop_frame):
        """
        Analyze a crop of a person to check for PPE Compliance.
        Returns: {
            "helmet": True/False,
            "vest": True/False,
            "labels": list of classes e.g. ["helmet", "vest"] or ["no-helmet", "no-vest"]
        }
        """
        if self.yolo_model is not None:
            try:
                results = self.yolo_model(crop_frame, verbose=False)
                # Parse YOLO results classes
                # Assume classes: 0: helmet, 1: no-helmet, 2: vest, 3: no-vest, etc.
                helmet = False
                vest = False
                for r in results:
                    for box in r.boxes:
                        cls = int(box.cls[0])
                        conf = float(box.conf[0])
                        if conf > 0.4:
                            # Map class name based on common PPE dataset structures
                            name = self.yolo_model.names[cls].lower()
                            if "helmet" in name or "hard-hat" in name or "hard_hat" in name:
                                if "no" not in name:
                                    helmet = True
                            elif "vest" in name or "jacket" in name:
                                if "no" not in name:
                                    vest = True
                
                labels = []
                labels.append("helmet" if helmet else "no-helmet")
                labels.append("vest" if vest else "no-vest")
                return {"helmet": helmet, "vest": vest, "labels": labels}
            except Exception:
                pass

        # Fallback to robust HSV color-based heuristic
        h, w = crop_frame.shape[:2]
        if h < 20 or w < 20:
            return {"helmet": False, "vest": False, "labels": ["no-helmet", "no-vest"]}

        # 1. Helmet detection in the top 22% of the cropped human bounding box
        head_crop = crop_frame[0:int(h * 0.22), :]
        helmet_detected = self._detect_helmet_heuristics(head_crop)

        # 2. Vest detection in the middle region (22% to 65% of height)
        torso_crop = crop_frame[int(h * 0.22):int(h * 0.65), :]
        vest_detected = self._detect_vest_heuristics(torso_crop)

        labels = []
        labels.append("helmet" if helmet_detected else "no-helmet")
        labels.append("vest" if vest_detected else "no-vest")

        return {
            "helmet": helmet_detected,
            "vest": vest_detected,
            "labels": labels
        }

    def _detect_helmet_heuristics(self, head_crop):
        if head_crop.size == 0:
            return False
        
        # Convert to HSV
        hsv = cv2.cvtColor(head_crop, cv2.COLOR_BGR2HSV)
        
        # Safety helmet colors: Yellow, Orange, White, Blue
        # Yellow/Orange/Red:
        lower_yellow = np.array([15, 80, 80])
        upper_yellow = np.array([35, 255, 255])
        
        lower_orange = np.array([5, 80, 80])
        upper_orange = np.array([15, 255, 255])

        # Blue helmets:
        lower_blue = np.array([90, 80, 80])
        upper_blue = np.array([125, 255, 255])

        # White helmets: Low saturation, high value
        lower_white = np.array([0, 0, 180])
        upper_white = np.array([180, 45, 255])

        mask_yellow = cv2.inRange(hsv, lower_yellow, upper_yellow)
        mask_orange = cv2.inRange(hsv, lower_orange, upper_orange)
        mask_blue = cv2.inRange(hsv, lower_blue, upper_blue)
        mask_white = cv2.inRange(hsv, lower_white, upper_white)

        combined_mask = mask_yellow | mask_orange | mask_blue | mask_white
        pixel_count = cv2.countNonZero(combined_mask)
        total_pixels = head_crop.shape[0] * head_crop.shape[1]
        
        ratio = pixel_count / max(1.0, total_pixels)
        return ratio > 0.08  # if > 8% of head crop matches safety helmet colors

    def _detect_vest_heuristics(self, torso_crop):
        if torso_crop.size == 0:
            return False
        
        hsv = cv2.cvtColor(torso_crop, cv2.COLOR_BGR2HSV)

        # High visibility vests: Lime/Fluorescent Yellow/Green, Safety Orange/Red
        # Fluorescent Green/Yellow
        lower_green = np.array([25, 60, 60])
        upper_green = np.array([75, 255, 255])

        # Orange
        lower_orange = np.array([5, 70, 70])
        upper_orange = np.array([18, 255, 255])

        mask_green = cv2.inRange(hsv, lower_green, upper_green)
        mask_orange = cv2.inRange(hsv, lower_orange, upper_orange)

        combined_mask = mask_green | mask_orange
        pixel_count = cv2.countNonZero(combined_mask)
        total_pixels = torso_crop.shape[0] * torso_crop.shape[1]

        ratio = pixel_count / max(1.0, total_pixels)
        return ratio > 0.12  # if > 12% of torso contains safety vest colors

ppe_detector = PPEDetector()
