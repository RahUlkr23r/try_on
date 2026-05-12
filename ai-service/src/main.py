"""
Virtual Try-On AI Service
FastAPI application for processing virtual try-on requests
"""
import asyncio
import logging
from contextlib import asynccontextmanager

import torch
from fastapi import FastAPI, UploadFile, File, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List
import time
import uuid

from src.config import settings
from src.pipeline.processor import TryOnProcessor
from src.services.mongo_service import MongoService
from src.services.redis_service import RedisService
from src.workers.kafka_consumer import start_kafka_consumer

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown events"""
    logger.info("=" * 60)
    logger.info("Virtual Try-On AI Service Starting...")
    logger.info(f"Device: {settings.MODEL_DEVICE}")
    logger.info(f"CUDA Available: {torch.cuda.is_available()}")
    if torch.cuda.is_available():
        logger.info(f"GPU: {torch.cuda.get_device_name(0)}")
        logger.info(f"GPU Memory: {torch.cuda.get_device_properties(0).total_mem / 1e9:.1f} GB")
    logger.info("=" * 60)

    # Initialize services
    app.state.processor = TryOnProcessor(device=settings.MODEL_DEVICE)
    app.state.mongo = MongoService(settings.MONGO_URI)
    app.state.redis = RedisService(settings.REDIS_HOST, settings.REDIS_PORT)

    # Start Kafka consumer in background
    if settings.KAFKA_ENABLED:
        asyncio.create_task(start_kafka_consumer(app.state.processor, app.state.mongo))

    logger.info("AI Service ready!")
    yield

    # Cleanup
    logger.info("AI Service shutting down...")


app = FastAPI(
    title="Virtual Try-On AI Service",
    description="AI-powered virtual clothing try-on processing pipeline",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─────────────────── Models ───────────────────

class HealthResponse(BaseModel):
    status: str
    device: str
    cuda_available: bool
    gpu_name: Optional[str] = None
    gpu_memory_gb: Optional[float] = None
    models_loaded: bool
    uptime_seconds: float

class TryOnRequest(BaseModel):
    job_id: str
    user_id: str
    image_url: str
    clothing_id: str
    gender: str = "unknown"

class TryOnResult(BaseModel):
    job_id: str
    status: str
    result_image_url: Optional[str] = None
    thumbnail_url: Optional[str] = None
    quality_score: float = 0.0
    confidence: float = 0.0
    processing_time_ms: float = 0.0
    pipeline_steps: Optional[dict] = None

class EmbeddingRequest(BaseModel):
    image_url: str
    item_id: str

class EmbeddingResponse(BaseModel):
    item_id: str
    embedding: List[float]
    dimension: int


# ─────────────────── Endpoints ───────────────────

START_TIME = time.time()

@app.get("/health", response_model=HealthResponse)
async def health_check():
    """Health check endpoint"""
    gpu_name = None
    gpu_mem = None
    if torch.cuda.is_available():
        gpu_name = torch.cuda.get_device_name(0)
        gpu_mem = round(torch.cuda.get_device_properties(0).total_mem / 1e9, 1)

    return HealthResponse(
        status="healthy",
        device=settings.MODEL_DEVICE,
        cuda_available=torch.cuda.is_available(),
        gpu_name=gpu_name,
        gpu_memory_gb=gpu_mem,
        models_loaded=hasattr(app.state, 'processor'),
        uptime_seconds=round(time.time() - START_TIME, 1)
    )


@app.post("/process", response_model=TryOnResult)
async def process_tryon(request: TryOnRequest, background_tasks: BackgroundTasks):
    """Process a virtual try-on request (synchronous for testing, async via Kafka in prod)"""
    logger.info(f"Processing try-on job: {request.job_id}")
    start = time.time()

    try:
        # Update job status in MongoDB
        await app.state.mongo.update_job_status(request.job_id, "processing")

        # Run the pipeline
        result = await app.state.processor.process(
            image_url=request.image_url,
            clothing_id=request.clothing_id,
            gender=request.gender
        )

        processing_time = (time.time() - start) * 1000

        # Update MongoDB with results
        await app.state.mongo.update_job_result(request.job_id, {
            "status": "completed",
            "result_image_url": result.get("result_url", ""),
            "thumbnail_url": result.get("thumbnail_url", ""),
            "quality_score": result.get("quality_score", 0.85),
            "confidence": result.get("confidence", 0.92),
            "processing_time_ms": processing_time,
        })

        return TryOnResult(
            job_id=request.job_id,
            status="completed",
            result_image_url=result.get("result_url"),
            thumbnail_url=result.get("thumbnail_url"),
            quality_score=result.get("quality_score", 0.85),
            confidence=result.get("confidence", 0.92),
            processing_time_ms=processing_time,
            pipeline_steps=result.get("steps", {})
        )

    except Exception as e:
        logger.error(f"Try-on processing failed for job {request.job_id}: {e}")
        await app.state.mongo.update_job_status(request.job_id, "failed", str(e))
        raise HTTPException(status_code=500, detail=f"Processing failed: {str(e)}")


@app.post("/embedding", response_model=EmbeddingResponse)
async def generate_embedding(request: EmbeddingRequest):
    """Generate CLIP embedding for a clothing image"""
    try:
        embedding = await app.state.processor.generate_embedding(request.image_url)
        return EmbeddingResponse(
            item_id=request.item_id,
            embedding=embedding,
            dimension=len(embedding)
        )
    except Exception as e:
        logger.error(f"Embedding generation failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/models/info")
async def model_info():
    """Get loaded model information"""
    return {
        "device": settings.MODEL_DEVICE,
        "models": {
            "segmentation": "U-Net (human parsing)",
            "pose_estimation": "MediaPipe BlazePose",
            "clothing_segmentation": "DeepLab v3+ (clothing)",
            "cloth_warping": "VITON-HD (try-on)",
            "embedding": "CLIP ViT-B/32"
        },
        "gpu_memory_allocated_mb": round(torch.cuda.memory_allocated() / 1e6, 1) if torch.cuda.is_available() else 0,
        "gpu_memory_cached_mb": round(torch.cuda.memory_reserved() / 1e6, 1) if torch.cuda.is_available() else 0,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("src.main:app", host="0.0.0.0", port=8007, reload=True)
