import cv2
import numpy as np

def process_frame(frame):
    """
    Applies Sobel Edge filter.
    Returns (processed_frame, detection_count, detected_items_list)
    """
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    blurred = cv2.GaussianBlur(gray, (3, 3), 0)
    
    # Sobel X and Y derivatives
    sobel_x = cv2.Sobel(blurred, cv2.CV_64F, 1, 0, ksize=3)
    sobel_y = cv2.Sobel(blurred, cv2.CV_64F, 0, 1, ksize=3)
    
    # Magnitude of gradient
    magnitude = np.sqrt(sobel_x**2 + sobel_y**2)
    magnitude = np.uint8(np.clip(magnitude, 0, 255))
    
    processed = cv2.cvtColor(magnitude, cv2.COLOR_GRAY2BGR)
    return processed, 1, ["sobel"]
