import cv2
import numpy as np
import math

class ShapeDetector:
    @staticmethod
    def detect_shapes(frame, target_shape=None):
        """
        Detects geometric shapes in the frame.
        target_shape: filter for specific shape ('circle', 'square', 'rectangle', 'cube', 'triangle', 'pentagon')
        Returns: (processed_frame, detection_count, detected_list)
        """
        # Create a copy of the frame to draw on
        output_frame = frame.copy()
        
        # Convert to grayscale and blur to remove noise
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        blurred = cv2.GaussianBlur(gray, (5, 5), 0)
        
        # Canny Edge Detection
        edged = cv2.Canny(blurred, 50, 150)
        
        # Dilate to close gaps between edges
        dilated = cv2.dilate(edged, None, iterations=1)
        
        # Find contours
        contours, _ = cv2.findContours(dilated.copy(), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        
        detection_count = 0
        detected_list = []

        for contour in contours:
            # Skip very small contours (noise)
            area = cv2.contourArea(contour)
            if area < 1000:
                continue
                
            # Approximate the contour shape
            peri = cv2.arcLength(contour, True)
            approx = cv2.approxPolyDP(contour, 0.04 * peri, True)
            num_vertices = len(approx)
            
            # Calculate metrics
            x, y, w, h = cv2.boundingRect(approx)
            aspect_ratio = float(w) / h
            
            # Calculate circularity
            circularity = 0.0
            if peri > 0:
                circularity = (4 * math.pi * area) / (peri * peri)
            
            shape_name = "unknown"
            
            # Classification rules
            if circularity > 0.82:
                shape_name = "circle"
            elif num_vertices == 3:
                shape_name = "triangle"
            elif num_vertices == 4:
                # Square vs Rectangle
                if 0.9 <= aspect_ratio <= 1.1:
                    shape_name = "square"
                else:
                    shape_name = "rectangle"
            elif num_vertices == 5:
                shape_name = "pentagon"
            elif num_vertices == 6:
                # A 3D cube projection is represented as a hexagon with internal lines,
                # or a simple 6-sided contour. Let's classify hexagon shape as a "cube" representation.
                shape_name = "cube"
            elif num_vertices > 6 and num_vertices <= 10:
                # Could be a complex shape, if circularity is lower
                if circularity > 0.65:
                    shape_name = "circle"
                else:
                    shape_name = "cube"  # Cube or 3D block
            
            # Filter by target shape if specified
            if target_shape and target_shape.lower() != "all" and shape_name != target_shape.lower():
                continue
                
            if shape_name != "unknown":
                detection_count += 1
                detected_list.append(shape_name)
                
                # Draw bounding box and label
                cv2.drawContours(output_frame, [approx], -1, (0, 255, 242), 2)
                cv2.rectangle(output_frame, (x, y), (x + w, y + h), (0, 180, 255), 1)
                
                text = f"{shape_name.upper()} ({int(circularity*100)}%)"
                cv2.putText(output_frame, text, (x, y - 10), 
                            cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 242), 2)
                
        return output_frame, detection_count, detected_list
