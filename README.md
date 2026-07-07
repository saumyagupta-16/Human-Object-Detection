# Industrial Camera AI & Shape Analytics Platform

An enterprise-grade, highly scalable, multi-threaded computer vision and shape analysis platform. It pairs a high-performance **Python FastAPI** backend running real-time deep learning classifiers with a premium, responsive **React + Vite** frontend dashboard featuring a glassmorphic user interface.

---

## 🌟 Platform Overview & Core Concept
The platform is designed to connect to multiple camera feeds (including webcams, RTSP streams, and virtual simulation streams), process video frames in real-time using machine learning and shape analytics engines, and stream the annotated output directly to a web browser using low-latency WebSockets.

---

## 📂 System Architecture & Technologies

### 1. Backend Architecture (Python & Computer Vision)
* **Web Framework**: **FastAPI** (asynchronous event loop, high-performance ASGI server using Uvicorn).
* **Database & ORM**: **SQLAlchemy** over **SQLite** mapping system logs, camera registries, tasks, and users.
* **Authentication**: **JWT Tokens** with passwords hashed via `passlib[bcrypt]`.
* **Multi-threading**: Threaded background workers capture frames concurrently from multiple camera feeds without blocking the web request lifecycle.

### 🧠 Backend AI & Shape Detection Models
The backend employs a multi-tiered vision stack:
* **Deep Learning Human Detection**:
  * **Model**: **MobileNet-SSD** (Single Shot MultiBox Detector) trained on the COCO/VOC dataset.
  * **Engine**: OpenCV's Deep Neural Network module (`cv2.dnn.readNetFromCaffe`) loading pre-trained Caffe weights (`MobileNetSSD_deploy.caffemodel` and prototxt).
  * **Logic**: Specifically isolates class `15` (person). Evaluates bounding box aspect ratios to classify humans into **Full-Body** (height/width aspect ratio $> 1.3$) vs. **Half-Body** profiles.
  * **Fallback**: HOG (Histogram of Oriented Gradients) descriptor with a linear SVM default people detector if DNN weights are missing.
* **Geometric Shape Classifier**:
  * **Preprocessing**: Grayscale conversion, Gaussian blurring, and Canny Edge Extraction.
  * **Contour Estimation**: Uses contour tracing (`cv2.findContours`) and Douglas-Peucker polygon approximation (`cv2.approxPolyDP`).
  * **Classification Criteria**:
    * **Circularity**: $(4 \times \pi \times \text{Area}) / \text{Perimeter}^2$. Values $> 0.82$ identify **Circles**.
    * **Vertices**: Counts approximate polygon corners:
      * `3` vertices: **Triangles**
      * `4` vertices: **Squares / Rectangles**
      * `5` vertices: **Pentagons**
      * `6` or more: **Hexagons / Cubes**

---

### 2. Frontend Architecture (React & Modern UI)
* **Core & Bundler**: **React 18** with **Vite** for optimized assets, hot-module reloading, and extremely fast development builds.
* **Theme & Styling**: Custom **Glassmorphism** styling system utilizing CSS variables for theme customization, backdrop-blur filters (`backdrop-filter: blur()`), glowing border effects, and responsive grid layouts.
* **Visual Components**:
  * **Recharts**: For dynamic, real-time analytics graphs showing system load, frame rates, and historical logs.
  * **Lucide React**: High-quality SVG icons customized for industrial dashboards.
* **Networking**: Direct WebSockets integration for real-time frame streaming and JSON notifications, alongside standard REST fetches.

---

## 🛠️ Deep-Dive into Platform Features & Sections

The frontend is divided into nine modular sections, each mapping to specialized components:

### 1. 📊 Dashboard Home (`DashboardHome.jsx`)
* Provides an executive overview of the system state: active cameras, frame processing speeds (FPS), and CPU/memory analytics.
* Renders interactive activity charts using **Recharts** to visualize human and shape detections over time.
* Displays a live system activity log stream detailing analytical events as they occur.

### 2. 📹 Cameras Registry (`CamerasSection.jsx`)
* A full CRUD (Create, Read, Update, Delete) management dashboard for industrial cameras.
* Supports specifying RTSP URLs, USB webcam index IDs, or virtual test video feeds.
* Features a live "Test Camera Feed" modal with WebSocket-streamed visual validation.

### 3. 👥 Human Detection (`HumanDetection.jsx`)
* Live monitoring view focusing exclusively on human presence and security boundary validation.
* Draws custom bounding boxes with green (Full-Body) and cyan (Half-Body) overlays.
* Includes controls for confidence threshold adjustment.

### 4. 📐 Shape & Object Detection (`ObjectDetection.jsx`)
* Dedicated shape analytics viewport.
* Real-time contour highlighting overlay with color-coded polygon annotations.
* Tracks shape counts per category in real-time.

### 5. 🎛️ Mixture Detection (`MixtureDetection.jsx`)
* Combines the Deep Learning Human Detector and the Shape Classifier into a single unified stream processor.
* Ideal for complex environments requiring simultaneous human tracking and mechanical object tracking.

### 6. 🗼 Control Tower (`ControlTower.jsx`)
* The operational cockpit of the platform.
* Allows operators to view and manage background worker threads, start/stop camera stream buffers, and monitor thread health indicators.

### 7. 📜 Custom Scripts (`CustomScripts.jsx`)
* A script orchestrator that lets administrators trigger automated routines, run calibration processes, and test backend connections.

### 8. 📸 Saved Shots (`SavedShots.jsx`)
* An archive of saved detection snapshots.
* Features interactive filters, including a **Snapshot Date Filter** to query captures by specific calendar dates.
* Allows expanding snapshots to inspect higher resolution details and bounding box metadata.

### 9. ⚙️ Account Settings (`AccountSettings.jsx`)
* View credentials and update profile details.
* Explains active access-control policies based on roles:
  * **Admin**: Read, Write, Delete devices, Trigger Inferences.
  * **Engineer**: Read, Write devices, Trigger Inferences.
  * **Operator**: Read devices, Trigger Inferences.

---

## 🚀 Getting Started & Startup Instructions

### Quick Start (Windows Automated Script)
Simply double-click the **`run_platform.bat`** file in the root directory. This launches the Python backend virtual environment, installs dependencies, runs the Vite dev server, and hosts the FastAPI engine.

* **Frontend Dashboard**: [http://localhost:3000](http://localhost:3000)
* **Backend API Documentation**: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

### Manual Startup

#### Backend Setup
```bash
cd backend
python -m venv .venv
# Activate virtual environment
# Windows: .venv\Scripts\activate | Unix: source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

#### Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

### Predefined Authentication Profiles
Use the following credentials to sign in:

| Role Profile | Security Email | Password | Allowed Capabilities |
|---|---|---|---|
| **Admin** | `admin@industry` | `Admin123!` | Read, Write, Delete devices, Trigger Inferences |
| **Engineer** | `engineer@industry` | `Engineer123!` | Read, Write devices, Trigger Inferences |
| **Operator** | `operator@industry` | `Operator123!` | Read devices, Trigger Inferences |
