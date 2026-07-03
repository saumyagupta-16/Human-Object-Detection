import cv2

def process_frame(frame):
    """
    Applies Canny edge detection.
    Returns (processed_frame, detection_count, detected_items_list)
    """
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    edges = cv2.Canny(blurred, 50, 150)
    # Convert back to BGR color space for video streaming format compatibility
    processed = cv2.cvtColor(edges, cv2.COLOR_GRAY2BGR)
    return processed, 1, ["edges"]
