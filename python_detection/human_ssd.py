import cv2
import numpy as np
import os

class HumanSSDDetector:
    def __init__(self):
        self.models_dir = os.path.join(os.path.dirname(__file__), "models")
        self.proto_path = os.path.join(self.models_dir, "MobileNetSSD_deploy.prototxt")
        self.model_path = os.path.join(self.models_dir, "MobileNetSSD_deploy.caffemodel")
        
        self.net = None
        self.fallback_hog = None
        
        # Load DNN Net if files are present and not empty
        if (os.path.exists(self.proto_path) and os.path.getsize(self.proto_path) > 0 and 
                os.path.exists(self.model_path) and os.path.getsize(self.model_path) > 0):
            try:
                self.net = cv2.dnn.readNetFromCaffe(self.proto_path, self.model_path)
                print("MobileNet-SSD DNN Model loaded successfully.")
            except Exception as e:
                print(f"Failed to load DNN. Fallback to HOG: {e}")
                self._init_fallback()
        else:
            print("DNN model files not found. Initializing OpenCV HOG/SVM fallback.")
            self._init_fallback()

    def _init_fallback(self):
        self.fallback_hog = cv2.HOGDescriptor()
        self.fallback_hog.setSVMDetector(cv2.HOGDescriptor_getDefaultPeopleDetector())

    def detect(self, frame, min_confidence=0.4, target_type="all"):
        """
        Runs DNN inference to find 'person' classes.
        target_type: 'all', 'full_body', 'half_body'
        Returns: (processed_frame, detection_count, detected_list, bounding_boxes)
        """
        h, w = frame.shape[:2]
        output_frame = frame.copy()
        detected_list = []
        detection_count = 0
        bounding_boxes = []

        # DNN Path
        if self.net is not None:
            # Preprocess frame for MobileNet-SSD (300x300 size, mean subtraction)
            blob = cv2.dnn.blobFromImage(cv2.resize(frame, (300, 300)), 0.007843, (300, 300), 127.5)
            self.net.setInput(blob)
            detections = self.net.forward()

            for i in range(detections.shape[2]):
                confidence = detections[0, 0, i, 2]
                if confidence > min_confidence:
                    class_id = int(detections[0, 0, i, 1])
                    
                    # Class 15 is 'person' in MobileNet-SSD
                    if class_id == 15:
                        box = detections[0, 0, i, 3:7] * np.array([w, h, w, h])
                        (startX, startY, endX, endY) = box.astype("int")
                        
                        # Boundary corrections
                        startX = max(0, startX)
                        startY = max(0, startY)
                        endX = min(w, endX)
                        endY = min(h, endY)
                        
                        box_w = endX - startX
                        box_h = endY - startY
                        
                        # Geometric classification: Full-body vs Half-body
                        # Tall aspect ratios indicate full-body
                        aspect_ratio = float(box_h) / max(1, box_w)
                        label = "full_body" if aspect_ratio > 1.3 else "half_body"
                        
                        if target_type != "all" and label != target_type:
                            continue
                            
                        detection_count += 1
                        detected_list.append(label)
                        bounding_boxes.append((startX, startY, endX, endY))
                        
                        color = (0, 255, 0) if label == "full_body" else (255, 255, 0)
                        cv2.rectangle(output_frame, (startX, startY), (endX, endY), color, 2)
                        
                        text = f"{label.replace('_', ' ').upper()} ({int(confidence * 100)}%)"
                        cv2.putText(output_frame, text, (startX, startY - 10),
                                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 2)
                                    
        # Fallback HOG path
        elif self.fallback_hog is not None:
            boxes, weights = self.fallback_hog.detectMultiScale(frame, winStride=(8, 8), padding=(8, 8), scale=1.05)
            for (x, y, bw, bh) in boxes:
                aspect_ratio = float(bh) / max(1, bw)
                label = "full_body" if aspect_ratio > 1.3 else "half_body"
                
                if target_type != "all" and label != target_type:
                    continue
                    
                detection_count += 1
                detected_list.append(label)
                bounding_boxes.append((x, y, x + bw, y + bh))
                
                color = (0, 255, 0) if label == "full_body" else (255, 255, 0)
                cv2.rectangle(output_frame, (x, y), (x + bw, y + bh), color, 2)
                cv2.putText(output_frame, label.replace('_', ' ').upper(), (x, y - 10),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 2)

        return output_frame, detection_count, detected_list, bounding_boxes

human_detector = HumanSSDDetector()
