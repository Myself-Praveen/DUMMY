# app/core/config.py
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # SQLite — no installation needed, db file created automatically
    DATABASE_URL: str = "sqlite+aiosqlite:///./solasta.db"
    OPENAI_API_KEY: str = "ollama"
    OPENAI_BASE_URL: str = "http://localhost:11434/v1"
    OPENAI_MODEL: str = "llama3.2"
    SECRET_KEY: str = "change_this"
    DEBUG: bool = True

    class Config:
        env_file = ".env"


settings = Settings()
