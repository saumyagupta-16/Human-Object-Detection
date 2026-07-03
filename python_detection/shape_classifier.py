import cv2
import numpy as np
import math

class ShapeClassifier:
    @staticmethod
    def classify_frame(frame, target_shape=None):
        """
        Processes image frame using morphology, Canny thresholding, and contour geometry.
        """
        output_frame = frame.copy()
        
        # Preprocessing pipeline
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        blurred = cv2.GaussianBlur(gray, (5, 5), 0)
        
        # Edge extraction
        edged = cv2.Canny(blurred, 50, 150)
        
        # Morphological Dilate/Close
        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
        dilated = cv2.dilate(edged, kernel, iterations=1)
        
        contours, _ = cv2.findContours(dilated.copy(), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        
        detection_count = 0
        detected_list = []

        for contour in contours:
            area = cv2.contourArea(contour)
            if area < 1000:
                continue
                
            perimeter = cv2.arcLength(contour, True)
            approx = cv2.approxPolyDP(contour, 0.04 * perimeter, True)
            num_vertices = len(approx)
            
            x, y, w, h = cv2.boundingRect(approx)
            aspect_ratio = float(w) / h
            
            circularity = 0.0
            if perimeter > 0:
                circularity = (4 * math.pi * area) / (perimeter * perimeter)
                
            shape_name = "unknown"
            
            # Contour shape verification rules
            if circularity > 0.82:
                shape_name = "circle"
            elif num_vertices == 3:
                shape_name = "triangle"
            elif num_vertices == 4:
                # Check aspect ratio for square vs rectangle
                if 0.9 <= aspect_ratio <= 1.1:
                    shape_name = "square"
                else:
                    shape_name = "rectangle"
            elif num_vertices == 5:
                shape_name = "pentagon"
            elif num_vertices == 6:
                shape_name = "cube"
            elif num_vertices > 6 and num_vertices <= 10:
                if circularity > 0.65:
                    shape_name = "circle"
                else:
                    shape_name = "cube"

            # Filter shape list
            if target_shape:
                targets = [t.strip().lower() for t in target_shape.split(",")] if isinstance(target_shape, str) else [t.lower() for t in target_shape]
                if "all" not in targets and shape_name.lower() not in targets:
                    continue
                
            if shape_name != "unknown":
                detection_count += 1
                detected_list.append(shape_name)
                
                # Draw visual bounding box overlays
                cv2.drawContours(output_frame, [approx], -1, (0, 255, 242), 2)
                cv2.rectangle(output_frame, (x, y), (x + w, y + h), (0, 180, 255), 1)
                
                cv2.putText(output_frame, shape_name.upper(), (x, y - 10), 
                            cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 242), 2)
                
        return output_frame, detection_count, detected_list
