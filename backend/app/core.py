from pydantic_settings import BaseSettings, SettingsConfigDict
class Settings(BaseSettings):
    APP_NAME:str="BharatBiz AI API"
    DATABASE_URL:str="sqlite:///./bharatbiz.db"
    SECRET_KEY:str="replace-me-with-a-long-secret"
    CORS_ORIGINS:str="http://localhost:5173"
    OLLAMA_BASE_URL:str="http://localhost:11434"
    OLLAMA_MODEL:str="llama3.2:3b"
    OLLAMA_TIMEOUT:float=90.0
    WHISPER_MODEL:str="small"
    WHISPER_DEVICE:str="cpu"
    WHISPER_COMPUTE_TYPE:str="int8"
    model_config=SettingsConfigDict(env_file=".env",extra="ignore")
settings=Settings()
