"""Kafka Consumer for processing try-on jobs asynchronously"""
import asyncio, json, logging
from src.config import settings

logger = logging.getLogger(__name__)

async def start_kafka_consumer(processor, mongo_service):
    """Start Kafka consumer for try-on job processing"""
    try:
        from confluent_kafka import Consumer, KafkaError
        conf = {
            'bootstrap.servers': settings.KAFKA_SERVERS,
            'group.id': settings.KAFKA_CONSUMER_GROUP,
            'auto.offset.reset': 'earliest'
        }
        consumer = Consumer(conf)
        consumer.subscribe([settings.KAFKA_TOPIC_JOBS])
        logger.info(f"Kafka consumer started on topic: {settings.KAFKA_TOPIC_JOBS}")

        while True:
            msg = consumer.poll(1.0)
            if msg is None:
                await asyncio.sleep(0.1)
                continue
            if msg.error():
                if msg.error().code() != KafkaError._PARTITION_EOF:
                    logger.error(f"Kafka error: {msg.error()}")
                continue

            try:
                data = json.loads(msg.value().decode('utf-8'))
                job_id = data.get("job_id")
                logger.info(f"Processing Kafka job: {job_id}")

                result = await processor.process(
                    image_url=data.get("image_s3_key", ""),
                    clothing_id=data.get("clothing_id", ""),
                    gender=data.get("gender", "unknown")
                )
                await mongo_service.update_job_result(job_id, {
                    "status": "completed",
                    "result_image_url": result.get("result_url"),
                    "quality_score": result.get("quality_score", 0.85),
                    "confidence": result.get("confidence", 0.92),
                    "processing_time_ms": result.get("steps", {}).get("total", 0)
                })
            except Exception as e:
                logger.error(f"Job processing failed: {e}")
                if job_id:
                    await mongo_service.update_job_status(job_id, "failed", str(e))

    except ImportError:
        logger.warning("confluent-kafka not available, Kafka consumer disabled")
    except Exception as e:
        logger.error(f"Kafka consumer failed: {e}")
