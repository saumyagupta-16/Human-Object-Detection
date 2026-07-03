# Cross-Platform & Architecture Guidelines (x64 and ARM64)

This project is built to support deployment across multiple architectures, including **x64** (Intel/AMD desktops, servers, cloud instances) and **ARM64** (Apple Silicon Macs, Vicharak Edge Gateways, Raspberry Pi, Jetson Nano).

To ensure future changes do not break ("burst") compatibilities, follow these development guidelines.

---

## 1. Operating System & File Paths

* **Avoid hardcoded backslashes (`\`) or forward slashes (`/`)** in paths. Windows uses `\`, whereas Linux and macOS use `/`.
* **Standard Practice**: Always use `os.path.join()` or Python's native `pathlib.Path` class.
  ```python
  from pathlib import Path
  
  # Correct
  model_dir = Path(__file__).parent / "models"
  ```

---

## 2. Dependencies & Package Installation

* Do not pin dependencies to platform-locked wheel versions in `requirements.txt`.
* **Standard Practice**: Use minimum version boundaries (e.g., `opencv-python>=4.8.0`) rather than pinning to a specific release hash or OS-compiled wheel. Pip will automatically retrieve the correct native wheel (e.g., AMD64 vs AArch64) during `setup_environment.py`.

---

## 3. Architecture-Specific Logic

If you introduce features that use specialized hardware (such as CUDA GPU acceleration on x64 vs. Apple Neural Engine / ARM NEON on ARM64):
* **Standard Practice**: Detect the CPU/OS architecture dynamically at runtime and load the configuration conditionally.
  ```python
  import platform

  system = platform.system()          # 'Windows', 'Linux', 'Darwin' (macOS)
  arch = platform.machine().lower()   # 'amd64', 'x86_64', 'arm64', 'aarch64'

  if "arm" in arch or "aarch" in arch:
      # ARM64/Apple Silicon specific loader
      pass
  else:
      # x64 specific loader
      pass
  ```

---

## 4. Native OS Libraries (OpenCV/OpenGL)

On headless Linux environments or ARM64 boards (e.g., Vicharak):
* GUI systems are often absent. Standard OpenCV (`opencv-python`) requires system-level drawing libraries.
* If a new dependency needs native packages, document the setup commands in the installation script or `PLATFORMS.md` so that the setup script can inform the user automatically.
