import cv2

def process_frame(frame):
    """
    Inverts colors of the frame.
    Returns (processed_frame, detection_count, detected_items_list)
    """
    processed = cv2.bitwise_not(frame)
    return processed, 1, ["inverted"]
