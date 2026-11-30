from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

_ENV_PATH = Path(__file__).resolve().parents[1] / ".env"

class Settings(BaseSettings):
    APP_NAME:str="BharatBiz AI API"
    DATABASE_URL:str="sqlite:///./bharatbiz.db"
    SECRET_KEY:str="replace-with-a-long-random-secret-before-use"
    CORS_ORIGINS:str="http://localhost:5173"
    OLLAMA_BASE_URL:str="http://localhost:11434"
    OLLAMA_MODEL:str="llama3.2:3b"
    OLLAMA_TIMEOUT:float=90.0
    GEMINI_API_KEY:str=""
    GEMINI_MODEL:str="gemini-flash-lite-latest"
    WHISPER_MODEL:str="small"
    WHISPER_DEVICE:str="cpu"
    WHISPER_COMPUTE_TYPE:str="int8"
    model_config=SettingsConfigDict(env_file=str(_ENV_PATH),extra="ignore")
settings=Settings()
