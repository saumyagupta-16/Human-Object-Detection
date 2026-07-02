#!/usr/bin/env python
import os
import sys
import cv2
import numpy as np
import math
import time
import sqlite3

# Ensure we can import from python_detection
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

try:
    from python_detection.human_ssd import HumanSSDDetector
except ImportError:
    HumanSSDDetector = None

class ShapeAndLineDetector:
    @staticmethod
    def detect_shapes_and_lines(frame, target="all"):
        """
        Detects circles, squares, rectangles, triangles, pentagons, cubes, and lined objects.
        target: 'all', 'circle', 'square', 'rectangle', 'triangle', 'pentagon', 'cube', 'line'
        """
        output_frame = frame.copy()
        h, w = frame.shape[:2]
        
        target = target.lower()
        detection_count = 0
        detected_list = []

        # 1. LINE DETECTION (HOUGH TRANSFORMS)
        if target in ("all", "line"):
            # Line detection pipeline
            gray_line = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            blurred_line = cv2.GaussianBlur(gray_line, (5, 5), 0)
            edges_line = cv2.Canny(blurred_line, 50, 150)
            
            # Probabilistic Hough Line Transform
            lines = cv2.HoughLinesP(
                edges_line, 
                rho=1, 
                theta=np.pi / 180, 
                threshold=50, 
                minLineLength=60, 
                maxLineGap=10
            )
            
            if lines is not None:
                for line in lines:
                    x1, y1, x2, y2 = line[0]
                    # Draw red lines for lined objects
                    cv2.line(output_frame, (x1, y1), (x2, y2), (0, 0, 255), 3)
                    detection_count += 1
                    detected_list.append("line")
                
                # Add overall text label for lines
                if target == "line":
                    cv2.putText(output_frame, f"DETECTED LINES: {len(lines)}", (20, 40),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 255), 2)

        # 2. SHAPE GEOMETRY DETECTION
        if target != "line":
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            blurred = cv2.GaussianBlur(gray, (5, 5), 0)
            edged = cv2.Canny(blurred, 50, 150)
            
            kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
            dilated = cv2.dilate(edged, kernel, iterations=1)
            
            contours, _ = cv2.findContours(dilated.copy(), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            
            for contour in contours:
                area = cv2.contourArea(contour)
                if area < 1000:
                    continue
                    
                perimeter = cv2.arcLength(contour, True)
                approx = cv2.approxPolyDP(contour, 0.04 * perimeter, True)
                num_vertices = len(approx)
                
                x, y, cw, ch = cv2.boundingRect(approx)
                aspect_ratio = float(cw) / ch
                
                circularity = 0.0
                if perimeter > 0:
                    circularity = (4 * math.pi * area) / (perimeter * perimeter)
                    
                shape_name = "unknown"
                
                # Decision rules
                if circularity > 0.82:
                    shape_name = "circle"
                elif num_vertices == 3:
                    shape_name = "triangle"
                elif num_vertices == 4:
                    if 0.9 <= aspect_ratio <= 1.1:
                        shape_name = "square"
                    else:
                        shape_name = "rectangle"
                elif num_vertices == 5:
                    shape_name = "pentagon"
                elif num_vertices == 6:
                    shape_name = "cube"
                elif 6 < num_vertices <= 10:
                    if circularity > 0.65:
                        shape_name = "circle"
                    else:
                        shape_name = "cube"
                
                if shape_name == "unknown":
                    continue
                    
                # Filter shape
                if target != "all" and shape_name != target:
                    continue
                    
                detection_count += 1
                detected_list.append(shape_name)
                
                # Visual Feedback
                color = (0, 255, 242)  # Neon yellow/cyan
                if shape_name == "circle":
                    color = (0, 255, 100) # Greenish
                elif shape_name == "square":
                    color = (255, 100, 0) # Blueish
                elif shape_name == "rectangle":
                    color = (255, 0, 180) # Purple/Pink
                
                cv2.drawContours(output_frame, [approx], -1, color, 2)
                cv2.rectangle(output_frame, (x, y), (x + cw, y + ch), (100, 100, 100), 1)
                cv2.putText(output_frame, shape_name.upper(), (x, y - 10), 
                            cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 2)
                            
        return output_frame, detection_count, detected_list

def scan_local_cameras():
    """Probes the system for active webcams (0 to 4)."""
    print("\n[+] Scanning for local cameras...")
    active_devices = []
    # Probe index 0 to 4
    for index in range(5):
        cap = cv2.VideoCapture(index, cv2.CAP_DSHOW if sys.platform == 'win32' else cv2.CAP_ANY)
        if cap.isOpened():
            ret, _ = cap.read()
            if ret:
                active_devices.append(index)
            cap.release()
    return active_devices

def get_registered_cameras():
    """Queries the backend SQLite database to fetch registered cameras."""
    db_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "backend", "camera_platform_dev.db")
    if not os.path.exists(db_path):
        return []
    
    cameras = []
    try:
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        # Check if cameras table exists
        cursor.execute("SELECT name, sqlite_version();")
        cursor.execute("SELECT name, type, source FROM cameras;")
        rows = cursor.fetchall()
        for row in rows:
            cameras.append({
                "name": row[0],
                "type": row[1],
                "source": row[2]
            })
        conn.close()
    except Exception as e:
        print(f"[!] Warning reading database: {e}")
    return cameras

def main():
    print("=" * 60)
    print("      MULTI-PROTOCOL CAMERA DETECTION & VISION SYSTEM      ")
    print("=" * 60)
    
    # 1. Camera Source Selection
    print("\n--- [STEP 1] CAMERA SOURCE SELECTION ---")
    print("1) Auto-detect Local Built-In Webcam (Checks indices automatically)")
    print("2) Select registered camera from Database Registry")
    print("3) Manually enter Camera Source (e.g. 0, 1, RTSP/HTTP URL)")
    
    try:
        choice = input("\nEnter choice (1-3): ").strip()
    except KeyboardInterrupt:
        print("\nExiting...")
        return
        
    camera_source = None
    camera_name = "Camera Feed"
    
    if choice == "1":
        active_list = scan_local_cameras()
        if not active_list:
            print("[!] No active webcams detected automatically. Falling back to default index 0.")
            camera_source = 0
        else:
            print(f"[+] Automatically detected webcam(s) at index(es): {active_list}")
            camera_source = active_list[0]
            print(f"[+] Using webcam index {camera_source}")
            
    elif choice == "2":
        registered = get_registered_cameras()
        if not registered:
            print("[!] No registered cameras found in SQLite database. Creating dynamic demo option.")
            registered = [
                {"name": "Default Virtual/Builtin Cam", "type": "usb", "source": "0"},
                {"name": "Local Network Stream (Test)", "type": "rtsp", "source": "rtsp://127.0.0.1:554/live"}
            ]
        
        print("\nRegistered Cameras:")
        for idx, cam in enumerate(registered):
            print(f"  {idx + 1}) {cam['name']} [{cam['type'].upper()} - Source: {cam['source']}]")
            
        try:
            cam_idx_input = input(f"Select camera number (1-{len(registered)}): ").strip()
            cam_idx = int(cam_idx_input) - 1
            if 0 <= cam_idx < len(registered):
                selected = registered[cam_idx]
                camera_source = selected["source"]
                camera_name = selected["name"]
                # Convert string digit to integer if it is local
                if camera_source.isdigit():
                    camera_source = int(camera_source)
            else:
                print("[!] Invalid selection. Defaulting to local webcam index 0.")
                camera_source = 0
        except Exception:
            print("[!] Invalid input. Defaulting to local webcam index 0.")
            camera_source = 0
            
    else:
        try:
            manual_src = input("Enter camera source (e.g., 0, 1, or rtsp://IP/stream): ").strip()
            if manual_src.isdigit():
                camera_source = int(manual_src)
            else:
                camera_source = manual_src
        except KeyboardInterrupt:
            print("\nExiting...")
            return
            
    # 2. Object Detection Mode Selection
    print("\n--- [STEP 2] DETECTION MODE SELECTION ---")
    print("1) Shape Detection (Circle, Square, Rectangle, Lined Object, Triangle, etc.)")
    print("2) Human Detection (SSD MobileNet / HOG Person Detector)")
    print("3) Hybrid Mode (Run both Shape & Human Detectors simultaneously)")
    
    try:
        det_choice = input("\nEnter choice (1-3): ").strip()
    except KeyboardInterrupt:
        print("\nExiting...")
        return
        
    detection_mode = "shape"
    target_shape = "all"
    
    if det_choice == "2":
        detection_mode = "human"
    elif det_choice == "3":
        detection_mode = "hybrid"
    else:
        # Shapes Sub-menu
        print("\n  --- Select Shape Target ---")
        print("  1) All Shapes & Lines (Default)")
        print("  2) Circle")
        print("  3) Square")
        print("  4) Rectangle")
        print("  5) Lined Object")
        print("  6) Triangle")
        print("  7) Pentagon")
        print("  8) Cube")
        
        try:
            shape_choice = input("  Select shape (1-8): ").strip()
        except KeyboardInterrupt:
            print("\nExiting...")
            return
            
        shape_map = {
            "1": "all",
            "2": "circle",
            "3": "square",
            "4": "rectangle",
            "5": "line",
            "6": "triangle",
            "7": "pentagon",
            "8": "cube"
        }
        target_shape = shape_map.get(shape_choice, "all")
        
    # Initialize Detector
    human_det = None
    if detection_mode in ("human", "hybrid"):
        if HumanSSDDetector:
            print("[+] Initializing Human Detector...")
            human_det = HumanSSDDetector()
        else:
            print("[!] HumanSSDDetector module not found. Human detection will use fallback HOG.")
            
    # Start Camera Feed
    print(f"\n[+] Opening stream: {camera_source}...")
    cap = cv2.VideoCapture(camera_source, cv2.CAP_DSHOW if (sys.platform == 'win32' and isinstance(camera_source, int)) else cv2.CAP_ANY)
    
    if not cap.isOpened():
        print(f"[!] Error: Could not connect to camera source '{camera_source}'.")
        print("[!] Please check connection/permissions and try again.")
        return
        
    print("\n" + "=" * 60)
    print("                  STREAM STARTED SUCCESSFULLY             ")
    print("  Controls:")
    print("   - Press 'q' key on the video window to quit.")
    print("   - Press 's' to save a screenshot of current frame.")
    print("   - Press 'c' to switch target to Circle.")
    print("   - Press 'r' to switch target to Rectangle.")
    print("   - Press 'g' to switch target to Square.")
    print("   - Press 'l' to switch target to Line.")
    print("   - Press 'a' to switch target to All.")
    print("=" * 60)
    
    prev_time = time.time()
    
    while True:
        ret, frame = cap.read()
        if not ret:
            print("[!] Lost connection to camera stream. Exiting feed...")
            break
            
        # Clone frame for processing
        processed_frame = frame.copy()
        total_detections = 0
        detections_desc = []
        
        # Calculate FPS
        curr_time = time.time()
        fps = 1.0 / (curr_time - prev_time)
        prev_time = curr_time
        
        # Run Shape and Line Detector
        if detection_mode in ("shape", "hybrid"):
            processed_frame, s_count, s_list = ShapeAndLineDetector.detect_shapes_and_lines(processed_frame, target=target_shape)
            total_detections += s_count
            detections_desc.extend(s_list)
            
        # Run Human Detector
        if detection_mode in ("human", "hybrid"):
            if human_det:
                processed_frame, h_count, h_list = human_det.detect(processed_frame)
                total_detections += h_count
                detections_desc.extend(h_list)
            else:
                # Basic standard OpenCV HOG person fallback
                hog = cv2.HOGDescriptor()
                hog.setSVMDetector(cv2.HOGDescriptor_getDefaultPeopleDetector())
                boxes, _ = hog.detectMultiScale(processed_frame, winStride=(8, 8), padding=(8, 8), scale=1.05)
                for (x, y, bw, bh) in boxes:
                    cv2.rectangle(processed_frame, (x, y), (x + bw, y + bh), (0, 255, 0), 2)
                    cv2.putText(processed_frame, "PERSON", (x, y - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 0), 2)
                    total_detections += 1
                    detections_desc.append("person")
        
        # Overlay UI Information
        cv2.rectangle(processed_frame, (10, 10), (320, 110), (0, 0, 0), -1)
        # Add translucent border
        cv2.rectangle(processed_frame, (10, 10), (320, 110), (0, 180, 255), 1)
        
        cv2.putText(processed_frame, f"Source: {camera_name}", (20, 30), 
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)
        cv2.putText(processed_frame, f"Mode: {detection_mode.upper()} ({target_shape.upper()})", (20, 50), 
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)
        cv2.putText(processed_frame, f"FPS: {fps:.1f}", (20, 70), 
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 242), 1)
        cv2.putText(processed_frame, f"Detections: {total_detections}", (20, 90), 
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 0) if total_detections > 0 else (0, 180, 255), 1)
        
        # Display
        cv2.imshow("Multi-Protocol Camera Detection System", processed_frame)
        
        key = cv2.waitKey(1) & 0xFF
        if key == ord('q'):
            break
        elif key == ord('s'):
            filename = f"screenshot_{int(time.time())}.jpg"
            cv2.imwrite(filename, frame)
            print(f"[+] Saved screenshot to '{filename}'")
        elif key == ord('c'):
            target_shape = "circle"
            print("[+] Switched target shape to Circle")
        elif key == ord('r'):
            target_shape = "rectangle"
            print("[+] Switched target shape to Rectangle")
        elif key == ord('g'):
            target_shape = "square"
            print("[+] Switched target shape to Square")
        elif key == ord('l'):
            target_shape = "line"
            print("[+] Switched target shape to Lined Object (Lines)")
        elif key == ord('a'):
            target_shape = "all"
            print("[+] Switched target shape to All Shapes/Lines")
            
    cap.release()
    cv2.destroyAllWindows()
    print("\n[+] Feed closed. Goodbye!")

if __name__ == "__main__":
    main()
