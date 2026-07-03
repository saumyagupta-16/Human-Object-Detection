import cv2
import numpy as np

def process_frame(frame, params=None):
    """
    Adjusts exposure, brightness, contrast, saturation, warmth, clarity, vignette, and tone glowup.
    All inputs from UI are mapped from 0-100 range.
    """
    if not params:
        params = {}

    # Extract sliders (default values mapped to midpoint 50)
    brightness = float(params.get("brightness", 50)) - 50       # -50 to 50
    contrast = float(params.get("contrast", 50)) - 50           # -50 to 50
    saturation = float(params.get("saturation", 50)) - 50       # -50 to 50
    exposure = float(params.get("exposure", 50)) - 50           # -50 to 50
    warmth = float(params.get("warmth", 50)) - 50               # -50 to 50
    clarity = float(params.get("clarity", 50)) - 50             # -50 to 50
    vignette = float(params.get("vignette", 0))                 # 0 to 100
    glow = float(params.get("tone_glowup", 0))                   # 0 to 100

    processed = frame.copy()

    # 1. Exposure and Brightness
    # factor maps exposure to range [0.5, 1.5]
    factor = 1.0 + (exposure / 100.0)
    processed = cv2.convertScaleAbs(processed, alpha=factor, beta=int(brightness))

    # 2. Contrast
    if contrast != 0:
        f = 131 * (contrast + 127) / (127 * (131 - contrast))
        processed = cv2.convertScaleAbs(processed, alpha=f, beta=int(127 * (1 - f)))

    # 3. Saturation (HSV space)
    if saturation != 0:
        hsv = cv2.cvtColor(processed, cv2.COLOR_BGR2HSV)
        h, s, v = cv2.split(hsv)
        s = cv2.add(s, int(saturation))
        s = np.clip(s, 0, 255)
        hsv = cv2.merge([h, s, v])
        processed = cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR)

    # 4. Warmth (adjust color balance)
    if warmth != 0:
        b, g, r = cv2.split(processed)
        r = cv2.add(r, int(warmth * 0.4))
        b = cv2.subtract(b, int(warmth * 0.4))
        r = np.clip(r, 0, 255)
        b = np.clip(b, 0, 255)
        processed = cv2.merge([b, g, r])

    # 5. Clarity (Sharpening / Softening)
    if clarity > 0:
        # High-pass filter for sharpening
        blurred = cv2.GaussianBlur(processed, (0, 0), 1.0)
        processed = cv2.addWeighted(processed, 1.5 + (clarity/100.0), blurred, -0.5 - (clarity/100.0), 0)
    elif clarity < 0:
        # Soften
        k = int(-clarity * 0.1) * 2 + 1
        k = max(1, k)
        processed = cv2.GaussianBlur(processed, (k, k), 0)

    # 6. Vignette Effect (Dark edges)
    if vignette > 0:
        h, w = processed.shape[:2]
        kernel_x = cv2.getGaussianKernel(w, w/2.0)
        kernel_y = cv2.getGaussianKernel(h, h/2.0)
        kernel = kernel_y * kernel_x.T
        mask = 255 * kernel / np.linalg.norm(kernel)
        mask = np.clip(mask * (vignette/100.0) + (1.0 - vignette/100.0)*255, 0, 255).astype(np.uint8)
        for i in range(3):
            processed[:, :, i] = cv2.multiply(processed[:, :, i], mask, scale=1.0/255.0)

    # 7. Tone Glowup (Soft glowing lights)
    if glow > 0:
        blurred_glow = cv2.GaussianBlur(processed, (25, 25), 0)
        processed = cv2.addWeighted(processed, 1.0, blurred_glow, glow / 120.0, 0)

    return processed, 1, ["adjusted"]
