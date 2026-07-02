import cv2
import numpy as np

class ORBFeatureDetector:
    def __init__(self):
        # Initialize ORB detector
        self.orb = cv2.ORB_create(nfeatures=500)
        # Brute-force matcher with Hamming distance (perfect for binary descriptors like ORB)
        self.bf = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)
        
        # Internal registry of target objects
        self.targets = {}

    def register_target(self, name: str, image_path: str):
        """
        Loads a reference template image, extracts ORB keypoints/descriptors,
        and caches them for comparison.
        """
        img = cv2.imread(image_path, cv2.IMREAD_GRAYSCALE)
        if img is None:
            print(f"Error: Unable to load template {image_path}")
            return False
            
        kp, des = self.orb.detectAndCompute(img, None)
        if des is not None:
            self.targets[name] = {"kp": kp, "des": des, "img_shape": img.shape}
            print(f"Target registered: {name} ({len(kp)} keypoints detected)")
            return True
        return False

    def detect_and_match(self, frame, match_threshold=15):
        """
        Detects ORB keypoints on the live frame and tries to match them against cached templates.
        Returns: (processed_frame, detection_count, detected_list)
        """
        output_frame = frame.copy()
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        
        # Detect live keypoints
        kp_scene, des_scene = self.orb.detectAndCompute(gray, None)
        
        detection_count = 0
        detected_list = []

        if des_scene is None or len(self.targets) == 0:
            # Simply draw keypoints on the frame to show the model is active
            if kp_scene:
                cv2.drawKeypoints(output_frame, kp_scene, output_frame, 
                                  color=(0, 255, 242), flags=0)
            return output_frame, 0, []

        for name, target in self.targets.items():
            des_target = target["des"]
            matches = self.bf.match(des_target, des_scene)
            # Sort them by distance (smaller distance means better match)
            matches = sorted(matches, key=lambda x: x.distance)
            
            # Filter good matches
            good_matches = [m for m in matches if m.distance < 50]
            
            if len(good_matches) >= match_threshold:
                detection_count += 1
                detected_list.append(name)
                
                # Draw keypoint circles
                cv2.drawKeypoints(output_frame, kp_scene, output_frame, 
                                  color=(0, 255, 135), flags=0)
                
                # Overlay matching tag on the frame
                h, w = frame.shape[:2]
                cv2.putText(output_frame, f"MATCH: {name.upper()} ({len(good_matches)} pts)", 
                            (20, 40 + (detection_count * 30)), 
                            cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 135), 2)
                
        return output_frame, detection_count, detected_list

# Instantiate global ORB detector
orb_detector = ORBFeatureDetector()
