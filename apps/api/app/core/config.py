from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    DATABASE_URL: str = "sqlite+aiosqlite:///./roji.db"
    REDIS_URL: str = "redis://localhost:6379/0"
    APP_ENV: str = "development"
    LOG_LEVEL: str = "info"
    CLERK_SECRET_KEY: str = ""
    SENTRY_DSN: str = ""

    # Ollama (local and/or cloud)
    OLLAMA_MODE: str = "local"  # local | cloud | auto
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_CLOUD_BASE_URL: str = ""
    OLLAMA_API_KEY: str = ""
    OLLAMA_MODEL: str = "qwen2.5:7b"
    OLLAMA_FALLBACK_MODEL: str = ""
    OLLAMA_TIMEOUT_SECONDS: int = 60
    OLLAMA_KEEP_ALIVE: str = "5m"

    # AI caps / limits
    AI_DAILY_REQUEST_CAP: int = 50
    AI_DAILY_TOKEN_CAP: int = 20000
    AI_MAX_INPUT_CHARS: int = 2000
    AI_MAX_OUTPUT_TOKENS: int = 512
    AI_TEMPERATURE: float = 0.7
    AI_CACHE_TTL_SECONDS: int = 86400
    AI_LOG_CONTENT: bool = False

    @property
    def is_dev(self) -> bool:
        return self.APP_ENV == "development"


settings = Settings()
