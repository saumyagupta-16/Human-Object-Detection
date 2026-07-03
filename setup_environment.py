import os
import sys
import platform
import subprocess
import shutil

def log(message):
    print(f"[SETUP] {message}")

def check_runtimes():
    log("Checking system runtimes...")
    # Check Python version
    py_version = platform.python_version_tuple()
    if int(py_version[0]) < 3 or (int(py_version[0]) == 3 and int(py_version[1]) < 9):
        log("WARNING: Python 3.9+ is highly recommended. Current version is " + platform.python_version())
    else:
        log(f"Python version check passed: {platform.python_version()}")

    # Check Node.js/npm availability
    npm_path = shutil.which("npm")
    if not npm_path:
        log("WARNING: 'npm' was not found in PATH. Make sure Node.js is installed to run the frontend UI.")
    else:
        log(f"npm found at: {npm_path}")

def get_platform_info():
    system = platform.system()  # 'Windows', 'Linux', 'Darwin' (macOS)
    machine = platform.machine().lower()  # 'amd64', 'x86_64', 'arm64', 'aarch64'
    
    is_arm = "arm" in machine or "aarch" in machine
    is_x64 = "amd64" in machine or "x86_64" in machine
    
    log(f"System detected: {system} ({platform.release()})")
    log(f"Architecture detected: {platform.machine()} (Is ARM64: {is_arm}, Is x64: {is_x64})")
    
    return system, machine, is_arm

def setup_venv(system):
    log("Checking Python virtual environment...")
    venv_dir = os.path.join(os.path.dirname(__file__), ".venv")
    
    # Check if a virtual environment exists
    if not os.path.exists(venv_dir):
        log("No virtual environment found. Creating one at .venv/...")
        try:
            subprocess.run([sys.executable, "-m", "venv", venv_dir], check=True)
            log("Virtual environment created successfully.")
        except subprocess.CalledProcessError as e:
            log(f"ERROR: Failed to create virtual environment: {e}")
            sys.exit(1)
    else:
        log("Existing virtual environment found.")
        
    # Get correct python executable path for the current platform
    if system == "Windows":
        python_exe = os.path.join(venv_dir, "Scripts", "python.exe")
        pip_exe = os.path.join(venv_dir, "Scripts", "pip.exe")
    else:
        python_exe = os.path.join(venv_dir, "bin", "python")
        pip_exe = os.path.join(venv_dir, "bin", "pip")
        
    if not os.path.exists(python_exe):
        log(f"ERROR: Python executable not found at expected path: {python_exe}")
        sys.exit(1)
        
    return python_exe, pip_exe

def install_python_dependencies(pip_exe, system, is_arm):
    log("Installing and verifying Python dependencies...")
    
    # 1. Upgrade pip, setuptools, and wheel (crucial for building from source on ARM64)
    log("Upgrading pip, setuptools, and wheel...")
    try:
        subprocess.run([pip_exe, "install", "--upgrade", "pip", "setuptools", "wheel"], check=True)
    except subprocess.CalledProcessError as e:
        log(f"Warning: Failed to upgrade basic packaging tools: {e}")

    # 2. Install requirements
    reqs_path = os.path.join(os.path.dirname(__file__), "backend", "requirements.txt")
    if os.path.exists(reqs_path):
        log(f"Installing requirements from {reqs_path}...")
        try:
            subprocess.run([pip_exe, "install", "-r", reqs_path], check=True)
            log("Python dependencies installed successfully.")
        except subprocess.CalledProcessError as e:
            log(f"ERROR: Failed to install Python dependencies: {e}")
            sys.exit(1)
    else:
        log("WARNING: requirements.txt not found in backend directory.")

    # 3. Handle specific system warnings (Linux OpenCV runtime libraries check)
    if system == "Linux":
        log("Checking Linux-specific graphics package requirements...")
        # Check if apt-get is available to warn/guide users on Debian/Ubuntu systems
        apt_path = shutil.which("apt-get")
        if apt_path:
            # We check if dpkg lists libgl1 or similar
            try:
                result = subprocess.run(["dpkg", "-l"], capture_output=True, text=True)
                if "libgl1" not in result.stdout:
                    log("WARNING: 'libgl1' (OpenGL support library) may be missing.")
                    log("Please run: sudo apt-get install -y libgl1-mesa-glx libglib2.0-0")
            except Exception:
                # Fallback print if dpkg check fails
                log("NOTE: If running on a headless server or edge device (like Vicharak), make sure to install:")
                log("      sudo apt-get install -y libgl1-mesa-glx libglib2.0-0")

def install_frontend_dependencies():
    log("Checking React frontend dependencies...")
    frontend_dir = os.path.join(os.path.dirname(__file__), "frontend")
    node_modules = os.path.join(frontend_dir, "node_modules")
    
    if not os.path.exists(node_modules):
        log("node_modules folder not found. Running npm install...")
        npm_path = shutil.which("npm")
        if npm_path:
            try:
                # Run npm install inside frontend directory
                subprocess.run([npm_path, "install"], cwd=frontend_dir, check=True)
                log("Frontend npm dependencies installed successfully.")
            except subprocess.CalledProcessError as e:
                log(f"WARNING: npm install failed: {e}")
        else:
            log("WARNING: Cannot run 'npm install' because npm is not available.")
    else:
        log("Frontend node_modules folder already exists. Skipping npm install.")

def main():
    log("=========================================")
    log("   CAMERA AI PLATFORM SETUP AUTOMATOR")
    log("=========================================")
    
    check_runtimes()
    system, machine, is_arm = get_platform_info()
    python_exe, pip_exe = setup_venv(system)
    install_python_dependencies(pip_exe, system, is_arm)
    install_frontend_dependencies()
    
    log("=========================================")
    log("   ENVIRONMENT SETUP COMPLETED CLEANLY!")
    log("=========================================")

if __name__ == "__main__":
    main()
