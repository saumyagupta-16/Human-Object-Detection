import os
import sys
from pydantic_settings import BaseSettings
from pydantic import ConfigDict

# Append workspace root directory to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))))

# Dynamic profile config loading
env_profile = os.environ.get("ENV_PROFILE", "development")
env_filename = f".env.{env_profile}"
env_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), env_filename)

# Check if target profile exists, fall back to standard .env if not
if not os.path.exists(env_path):
    env_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".env")

class Settings(BaseSettings):
    APP_NAME: str = "Industrial Camera AI Platform"
    HOST: str = "127.0.0.1"
    PORT: int = 8000
    DATABASE_URL: str = "sqlite:///./camera_platform.db"
    JWT_SECRET: str = "965f7c32bf7e8284649b1062b8b9f9350619a9307d898a83424d852a32c25350"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 525600
    SCREENSHOTS_DIR: str = "storage/screenshots"
    PIPELINE_MAX_BUFFER: int = 15
    DEFAULT_JPEG_QUALITY: int = 70

    DEFAULT_ADMIN_EMAIL: str = "admin@industry"
    DEFAULT_ADMIN_PASSWORD: str = "Admin123!"
    DEFAULT_ENGINEER_EMAIL: str = "engineer@industry"
    DEFAULT_ENGINEER_PASSWORD: str = "Engineer123!"
    DEFAULT_OPERATOR_EMAIL: str = "operator@industry"
    DEFAULT_OPERATOR_PASSWORD: str = "Operator123!"


    model_config = ConfigDict(env_file=env_path, extra="ignore")

settings = Settings()

# Ensure screenshots directory exists
os.makedirs(settings.SCREENSHOTS_DIR, exist_ok=True)
