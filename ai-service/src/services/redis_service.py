"""Redis Service for caching"""
import logging, json, redis

logger = logging.getLogger(__name__)

class RedisService:
    def __init__(self, host: str, port: int):
        try:
            self.client = redis.Redis(host=host, port=port, decode_responses=True)
            self.client.ping()
            logger.info("Redis connected")
        except Exception as e:
            logger.warning(f"Redis unavailable: {e}")
            self.client = None

    def get(self, key: str):
        if self.client:
            val = self.client.get(key)
            return json.loads(val) if val else None
        return None

    def set(self, key: str, value, ttl: int = 3600):
        if self.client:
            self.client.setex(key, ttl, json.dumps(value))
