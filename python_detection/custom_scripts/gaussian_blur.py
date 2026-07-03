import cv2

def process_frame(frame, params=None):
    """
    Applies Gaussian Blur.
    Supports:
      - blur_level: 0 to 100
      - blur_target: "all", "background", "human"
    """
    blur_level = 50
    blur_target = "all"
    
    if params:
        if "blur_level" in params:
            try:
                blur_level = int(params["blur_level"])
            except ValueError:
                pass
        if "blur_target" in params:
            blur_target = str(params["blur_target"]).lower()

    # Kernel size must be odd and greater than 0
    k = int(blur_level * 0.5) * 2 + 1
    k = max(1, min(101, k))
    
    if k == 1:
        return frame.copy(), 0, []
        
    blurred = cv2.GaussianBlur(frame, (k, k), 0)
    
    if blur_target == "background":
        # Keep humans sharp, blur background
        try:
            from python_detection.human_ssd import human_detector
            _, _, _, bounding_boxes = human_detector.detect(frame, target_type="all")
        except Exception:
            bounding_boxes = []

        processed = blurred.copy()
        for (x1, y1, x2, y2) in bounding_boxes:
            if y2 > y1 and x2 > x1:
                # overlay original sharp human region onto blurred image
                processed[y1:y2, x1:x2] = frame[y1:y2, x1:x2]
        return processed, len(bounding_boxes), ["human_sharp"]
        
    elif blur_target == "human":
        # Blur only humans (privacy filter)
        try:
            from python_detection.human_ssd import human_detector
            _, _, _, bounding_boxes = human_detector.detect(frame, target_type="all")
        except Exception:
            bounding_boxes = []

        processed = frame.copy()
        for (x1, y1, x2, y2) in bounding_boxes:
            if y2 > y1 and x2 > x1:
                h_crop = frame[y1:y2, x1:x2]
                if h_crop.size > 0:
                    h_blurred = cv2.GaussianBlur(h_crop, (k, k), 0)
                    processed[y1:y2, x1:x2] = h_blurred
        return processed, len(bounding_boxes), ["human_blurred"]
        
    else:
        # Blur everything
        return blurred, 1, ["blurred_all"]
