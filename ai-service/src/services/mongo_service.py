"""MongoDB Service for job metadata"""
import logging
from motor.motor_asyncio import AsyncIOMotorClient
from datetime import datetime

logger = logging.getLogger(__name__)

class MongoService:
    def __init__(self, uri: str):
        self.client = AsyncIOMotorClient(uri)
        self.db = self.client.virtualtryon
        self.jobs = self.db.tryon_jobs

    async def update_job_status(self, job_id: str, status: str, error: str = None):
        update = {"$set": {"status": status, "updatedAt": datetime.utcnow()}}
        if status == "processing":
            update["$set"]["startedAt"] = datetime.utcnow()
        if error:
            update["$set"]["error"] = {"message": error}
        await self.jobs.update_one({"jobId": job_id}, update)

    async def update_job_result(self, job_id: str, result: dict):
        await self.jobs.update_one({"jobId": job_id}, {
            "$set": {
                "status": result.get("status", "completed"),
                "result": {"imageUrl": result.get("result_image_url"),
                           "thumbnailUrl": result.get("thumbnail_url"),
                           "qualityScore": result.get("quality_score"),
                           "confidence": result.get("confidence")},
                "processing": {"processingTimeMs": result.get("processing_time_ms")},
                "completedAt": datetime.utcnow()
            }
        })
