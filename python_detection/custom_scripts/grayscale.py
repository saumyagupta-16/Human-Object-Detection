import cv2

def process_frame(frame, params=None):
    """
    Converts frame to grayscale.
    Supports blending ratio parameter: grayscale_ratio (0 to 100)
    """
    ratio = 100.0
    if params and "grayscale_ratio" in params:
        try:
            ratio = float(params["grayscale_ratio"])
        except ValueError:
            pass

    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    gray_bgr = cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR)
    
    alpha = ratio / 100.0
    processed = cv2.addWeighted(gray_bgr, alpha, frame, 1.0 - alpha, 0)
    return processed, 1, ["grayscale"]
