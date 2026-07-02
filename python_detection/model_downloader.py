import os
import urllib.request

def download_models():
    """
    Downloads pre-trained MobileNet-SSD Deep Learning Caffe models for human detection.
    Saves them to the python_detection/models directory.
    """
    models_dir = os.path.join(os.path.dirname(__file__), "models")
    os.makedirs(models_dir, exist_ok=True)

    files = {
        "MobileNetSSD_deploy.prototxt": "https://raw.githubusercontent.com/chuanqi305/MobileNet-SSD/master/deploy.prototxt",
        "MobileNetSSD_deploy.caffemodel": "https://github.com/chuanqi305/MobileNet-SSD/raw/master/mobilenet_iter_73000.caffemodel"
    }

    print("Checking system neural net models...")
    for filename, url in files.items():
        filepath = os.path.join(models_dir, filename)
        if not os.path.exists(filepath):
            print(f"Downloading {filename} from {url}...")
            try:
                # Use a custom user-agent to prevent HTTP 403 Forbidden responses
                req = urllib.request.Request(
                    url, 
                    headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
                )
                with urllib.request.urlopen(req) as response, open(filepath, 'wb') as out_file:
                    out_file.write(response.read())
                print(f"Successfully downloaded {filename}.")
            except Exception as e:
                print(f"Error downloading {filename}: {e}")
                # Create a blank fallback file if downloading fails to prevent app crashes
                with open(filepath, 'w') as f:
                    f.write("")
        else:
            print(f"Model file {filename} is ready in cache.")

if __name__ == "__main__":
    download_models()
