import cv2
import time
import socket
import sys

class CameraRadar:
    @staticmethod
    def scan_local_devices():
        """
        Scans local video inputs 0 to 5 to discover operational built-in or USB webcams.
        """
        active_devices = []
        for index in range(5):
            # Quick probe check
            cap = cv2.VideoCapture(index, cv2.CAP_DSHOW if sys.platform == 'win32' else cv2.CAP_ANY)
            if cap.isOpened():
                ret, _ = cap.read()
                if ret:
                    active_devices.append({
                        "name": f"Local Webcam {index}",
                        "source": str(index),
                        "type": "usb"
                    })
                cap.release()
        return active_devices

    @staticmethod
    def scan_network_rtsps(ip_prefix="192.168.1.", ports=[554, 8554]):
        """
        Fast port scanner utility scanning common RTSP network stream ports.
        """
        discovered_rtsps = []
        # Query local hostname to get IP subnet in real system usage.
        # Probing a small range for demo responsiveness.
        for host_id in range(1, 20):
            target_ip = f"{ip_prefix}{host_id}"
            for port in ports:
                s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
                s.settimeout(0.05)
                result = s.connect_ex((target_ip, port))
                if result == 0:
                    discovered_rtsps.append({
                        "name": f"IP Camera ({target_ip})",
                        "source": f"rtsp://{target_ip}:{port}/live",
                        "type": "rtsp"
                    })
                s.close()
        return discovered_rtsps
