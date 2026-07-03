# Industrial Camera AI & Shape Analytics Platform

An enterprise-grade, highly scalable, multi-threaded computer vision and shape analysis platform. It features a Python FastAPI backend carrying real-time object/human appearance classifiers, paired with a modern glassmorphic React dashboard.

---

## 🚀 Quick Start

Ensure you have **Python 3.8+** and **Node.js 16+** installed.

1. **Automatic Startup (Windows)**:
   Simply double-click the **`run_platform.bat`** file in the root directory. This will spin up both backend and frontend servers in separate windows.
   - **Frontend Dashboard URL**: [http://localhost:3000](http://localhost:3000)
   - **Backend API Docs**: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

2. **Manual Startup**:
   - **Backend**:
     ```bash
     cd backend
     pip install -r requirements.txt
     python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --reload-dir app
     ```
   - **Frontend**:
     ```bash
     cd frontend
     npm install
     npm run dev
     ```

   - **Interactive CLI Camera & Object Detector**:
     You can run the standalone, interactive python detection script which supports local camera auto-detection, camera registry database queries, and custom camera streams (RTSP/HTTP):
     ```bash
     .venv\Scripts\python run_detection_script.py
     ```

---

## 🔒 Predefined Authentication Keys

Sign in on the workstation landing page using these role profiles:

| Workstation Role | Security Email | Password | Allowed Capabilities |
|---|---|---|---|
| **Admin** | `admin@industry` | `Admin123!` | Read, Write, Delete devices, Trigger Inferences |
| **Engineer** | `engineer@industry` | `Engineer123!` | Read, Write devices, Trigger Inferences |
| **Operator** | `operator@industry` | `Operator123!` | Read devices, Trigger Inferences |

---

## 📂 Project Architecture

```
├── backend/ (FastAPI API server & WebSocket dispatcher)
│   ├── app/
│   │   ├── core/
│   │   │   ├── config.py (Pydantic Settings loader)
│   │   │   └── security.py (JWT signing & Password hashes)
│   │   ├── db/
│   │   │   ├── database.py (SQLAlchemy connection manager)
│   │   │   └── models.py (SQL tables: User, Camera, Logs, Tasks)
│   │   ├── services/
│   │   │   ├── camera_streamer.py (Threaded camera pipeline worker)
│   │   │   └── websocket_manager.py (Broadcast notifications dispatcher)
│   │   └── main.py (FastAPI application engine)
│   └── .env (Environment configurations)
├── python_detection/ (Dedicated Python detection, computer vision & camera scanner engine)
│   ├── models/ (Caffe deep learning weights and configs folder)
│   ├── human_ssd.py (MobileNet-SSD DNN human body inference engine)
│   ├── shape_classifier.py (Contour geometry shape classifier)
│   ├── camera_radar.py (Legacy protocols scanner & webcam index prober)
│   └── model_downloader.py (Automated installer/downloader for ML/AI neural net models)
└── frontend/
    ├── src/
    │   ├── components/ (DashboardHome, CamerasSection, HumanDetection, ObjectDetection, AccountSettings)
    │   ├── App.jsx (Root coordinator & WS listener)
    │   └── index.css (Dark glassmorphic styling system)
    └── vite.config.js (Vite dev server and proxy rules)
```

---

## 🧠 Machine Learning & AI Inference Engines

1. **Shape Detection Engine (`python_detection/shape_classifier.py`)**:
   Uses advanced Canny edge extraction and contour polygon estimation.
   - **Circularity Filter**: Evaluates `(4 * pi * Area) / Perimeter^2`. A circle returns values `> 0.82`.
   - **Vertex Approximation**: Uses `approxPolyDP` to count polygon corners. 3 denotes *Triangles*, 4 denotes *Squares/Rectangles*, 5 denotes *Pentagons*, and 6 or complex projections identify *Cubes/Hexagons*.

2. **Human Appearance Classifier (`python_detection/human_ssd.py`)**:
   Leverages OpenCV DNN loading MobileNet-SSD. Performs deep learning inference on frame tensors, extracts class label 15 (person), filters by confidence, and classifies full-body vs. half-body profiles based on bounding box aspect ratios. Includes HOG/SVM fallback.
