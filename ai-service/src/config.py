"""Configuration settings for AI service"""
from pydantic_settings import BaseSettings
import torch


class Settings(BaseSettings):
    # Device
    MODEL_DEVICE: str = "cuda" if torch.cuda.is_available() else "cpu"

    # Kafka
    KAFKA_SERVERS: str = "localhost:9092"
    KAFKA_ENABLED: bool = False  # Disabled by default for local dev
    KAFKA_CONSUMER_GROUP: str = "ai-worker"
    KAFKA_TOPIC_JOBS: str = "tryon.jobs"
    KAFKA_TOPIC_RESULTS: str = "tryon.results"

    # MongoDB
    MONGO_URI: str = "mongodb://localhost:27017/virtualtryon"

    # Redis
    REDIS_HOST: str = "localhost"
    REDIS_PORT: int = 6379

    # AWS S3
    S3_BUCKET: str = "virtualtryon-assets"
    S3_REGION: str = "ap-south-1"
    AWS_ACCESS_KEY: str = ""
    AWS_SECRET_KEY: str = ""

    # Model paths
    MODELS_DIR: str = "./models"
    SEGMENTATION_MODEL: str = "u2net"
    POSE_MODEL: str = "mediapipe"
    CLIP_MODEL: str = "ViT-B-32"

    # Processing
    MAX_IMAGE_SIZE: int = 1024
    JPEG_QUALITY: int = 90
    PROCESSING_TIMEOUT: int = 60

    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()
