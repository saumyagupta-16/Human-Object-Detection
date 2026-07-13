import time
from app.services.websocket_manager import manager

class GlobalTracker:
    def __init__(self):
        # List of active global tracks
        # Each track is a dict: {
        #    "global_id": int,
        #    "last_seen_camera_id": int,
        #    "last_seen_camera_name": str,
        #    "last_seen_time": float,
        #    "feature_vector": np.ndarray (or list),
        #    "history": [{"camera_id": int, "camera_name": str, "timestamp": float}]
        # }
        self.global_tracks = []
        self.next_global_id = 1

    def report_appearance(self, camera_id: int, camera_name: str, feature_vector) -> int:
        """
        Reports that an entity with a feature_vector (HSV histogram) was spotted at camera_id.
        Associates it with an existing global track, or registers a new global track.
        Returns the associated global_id.
        """
        import cv2
        import numpy as np

        current_time = time.time()
        
        # Clean up stale tracks (older than 30 seconds)
        self.global_tracks = [t for t in self.global_tracks if current_time - t["last_seen_time"] < 30.0]

        best_match = None
        best_similarity = -1.0

        for track in self.global_tracks:
            # Compare feature vectors using correlation metric (histograms)
            # If feature_vector is a list/numpy array
            try:
                sim = cv2.compareHist(np.array(track["feature_vector"], dtype=np.float32), 
                                      np.array(feature_vector, dtype=np.float32), 
                                      cv2.HISTCMP_CORREL)
                if sim > 0.78 and sim > best_similarity:
                    best_similarity = sim
                    best_match = track
            except Exception:
                pass

        if best_match is not None:
            # Check if this is a cross-camera transition!
            old_cam_id = best_match["last_seen_camera_id"]
            if old_cam_id != camera_id:
                # Trigger cross-camera Re-ID transition alert!
                transition_msg = f"Global ID {best_match['global_id']} moved from {best_match['last_seen_camera_name']} to {camera_name}"
                print(transition_msg)
                
                # Broadcast transition event
                manager.broadcast_threadsafe({
                    "event": "reid_transition",
                    "global_id": best_match["global_id"],
                    "from_camera_id": old_cam_id,
                    "from_camera_name": best_match["last_seen_camera_name"],
                    "to_camera_id": camera_id,
                    "to_camera_name": camera_name,
                    "timestamp": current_time,
                    "details": transition_msg
                })

                # Append to history
                best_match["history"].append({
                    "camera_id": camera_id,
                    "camera_name": camera_name,
                    "timestamp": current_time
                })

            best_match["last_seen_camera_id"] = camera_id
            best_match["last_seen_camera_name"] = camera_name
            best_match["last_seen_time"] = current_time
            best_match["feature_vector"] = feature_vector
            return best_match["global_id"]
        else:
            # Create a new global track
            new_id = self.next_global_id
            self.next_global_id += 1
            
            new_track = {
                "global_id": new_id,
                "last_seen_camera_id": camera_id,
                "last_seen_camera_name": camera_name,
                "last_seen_time": current_time,
                "feature_vector": feature_vector,
                "history": [{
                    "camera_id": camera_id,
                    "camera_name": camera_name,
                    "timestamp": current_time
                }]
            }
            self.global_tracks.append(new_track)
            
            # Broadcast new track event
            manager.broadcast_threadsafe({
                "event": "reid_new_track",
                "global_id": new_id,
                "camera_id": camera_id,
                "camera_name": camera_name,
                "timestamp": current_time
            })
            
            return new_id

    def get_active_tracks(self):
        """
        Returns serializable active global tracks for the dashboard.
        """
        current_time = time.time()
        # Clean up stale tracks
        self.global_tracks = [t for t in self.global_tracks if current_time - t["last_seen_time"] < 30.0]
        
        result = []
        for t in self.global_tracks:
            result.append({
                "global_id": t["global_id"],
                "last_seen_camera_id": t["last_seen_camera_id"],
                "last_seen_camera_name": t["last_seen_camera_name"],
                "last_seen_time": t["last_seen_time"],
                "history": t["history"]
            })
        return result

global_tracker = GlobalTracker()
