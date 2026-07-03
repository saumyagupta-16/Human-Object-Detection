import cv2

prev_gray = None

def process_frame(frame):
    """
    Stateful motion detection using absolute difference between consecutive frames.
    Returns (processed_frame, detection_count, detected_items_list)
    """
    global prev_gray
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    gray = cv2.GaussianBlur(gray, (21, 21), 0)
    
    if prev_gray is None or prev_gray.shape != gray.shape:
        prev_gray = gray.copy()
        return frame.copy(), 0, []
        
    frame_delta = cv2.absdiff(prev_gray, gray)
    thresh = cv2.threshold(frame_delta, 25, 255, cv2.THRESH_BINARY)[1]
    thresh = cv2.dilate(thresh, None, iterations=2)
    
    contours, _ = cv2.findContours(thresh.copy(), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    
    processed = frame.copy()
    motion_detected = 0
    for contour in contours:
        if cv2.contourArea(contour) < 800:
            continue
        (x, y, w, h) = cv2.boundingRect(contour)
        cv2.rectangle(processed, (x, y), (x + w, y + h), (0, 0, 255), 2)
        motion_detected += 1
        
    prev_gray = gray.copy()
    return processed, motion_detected, ["motion"] if motion_detected > 0 else []
