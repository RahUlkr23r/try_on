# AI Service Architecture & Implementation

## Overview

**Framework**: FastAPI (Python 3.11+)
**ML Framework**: PyTorch 2.0+
**Infrastructure**: AWS GPU Instances (g4dn.xlarge, p3.2xlarge)
**Port**: 8000

---

## AI Service Architecture

### System Design

```
┌────────────────────────────────────────────────────────────┐
│                    FastAPI Server                          │
│              (async/await with uvicorn)                    │
└────────────────┬──────────────────────────────────────────┘
                 │
    ┌────────────┼────────────┬─────────────┐
    │            │            │             │
    ▼            ▼            ▼             ▼
┌─────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐
│Segment  │ │Pose Est  │ │Cloth     │ │Recommend │
│Engine   │ │(MediaPipe)│ │Warp      │ │Engine    │
│(U-Net)  │ └──────────┘ │(VITON)   │ │(CLIP)    │
└────┬────┘              └──────────┘ └──────────┘
     │
     ├─► PyTorch Models (loaded in memory)
     │
     ├─► TensorRT Engine (optimized inference)
     │
     └─► GPU Memory Management
         ├─► Model quantization (FP16)
         ├─► Batch processing
         └─► Memory pooling
```

### Request Flow

```
Try-On Service (Spring Boot)
    │
    ├─ Job created in MongoDB
    ├─ Image uploaded to S3
    │
    ▼
Publish to Kafka/SQS:
{
  "job_id": "uuid",
  "user_id": "uuid",
  "image_s3_url": "s3://bucket/path/image.jpg",
  "clothing_item_id": "uuid"
}
    │
    ▼
AI Worker Service (FastAPI)
    │
    ├─ Download image from S3
    ├─ Load from cache if available
    │
    ▼
Processing Pipeline:
    │
    ├─ Step 1: Human Segmentation
    │   └─ Extract person foreground
    │
    ├─ Step 2: Pose Estimation
    │   └─ Get body landmarks
    │
    ├─ Step 3: Clothing Segmentation
    │   └─ Detect garment boundaries
    │
    ├─ Step 4: Clothing Warp
    │   └─ Fit clothing to body
    │
    └─ Step 5: Image Composition
        └─ Blend results
    │
    ▼
Upload result to S3
    │
    ▼
Generate CLIP embedding
    │
    ▼
Store metadata in MongoDB
    │
    ▼
Publish result event to Kafka
    │
    ▼
Try-On Service updates job status
    │
    ▼
WebSocket notification to user
```

---

## Model Architecture

### 1. Human Segmentation (U-Net)

**Purpose**: Extract person from background

**Model**: U-Net / DeepLab v3+

```
Input: (3, 384, 384) - RGB image

┌─ Encoder Path ──────────────────┐
│  Conv 64 → Conv 64 → MaxPool    │
│  Conv 128 → Conv 128 → MaxPool  │
│  Conv 256 → Conv 256 → MaxPool  │
│  Conv 512 → Conv 512 → MaxPool  │
│                                 │
│      Bottleneck                 │
│      Conv 1024 → Conv 1024      │
│                                 │
│  Decoder Path ──────────────────┤
│  UpSample + Conv 512 → Conv 512 │
│  UpSample + Conv 256 → Conv 256 │
│  UpSample + Conv 128 → Conv 128 │
│  UpSample + Conv 64 → Conv 64   │
│                                 │
│  Final Conv → Sigmoid            │
└─────────────────────────────────┘

Output: (1, 384, 384) - Binary mask

Performance:
- Inference: 50-100ms (V100/A100)
- Accuracy: 95%+ IoU on COCO dataset
```

**Weights**: Pretrained on COCO segmentation (transfer learning)

### 2. Pose Estimation (MediaPipe)

**Purpose**: Detect 33 body landmarks for clothing fitting

**Model**: MediaPipe BlazePose

```
Input: (3, 192, 256) - RGB image

Pipeline:
1. Detector (BlazePose Detector)
   - Lightweight landmark detector
   - Detects 33 3D landmarks
   
2. Refinement (Optional)
   - Full body tracking
   - Multi-frame tracking for stability

Output: 33 landmarks with (x, y, z, visibility)
[
  0: nose
  1: left_eye_inner
  2: left_eye
  ...
  26: left_heel
  27: left_foot_index
  28: right_heel
  29: right_foot_index
  30: right_foot_index
  31: nose
  32: head
]

Performance:
- Inference: 10-20ms
- Accuracy: ~95% on various poses
```

**Pre-trained weights**: MediaPipe official model

### 3. Clothing Segmentation (DeepLab)

**Purpose**: Segment different clothing pieces (shirt, pants, etc.)

**Model**: DeepLab v3+ with ResNet backbone

```
Input: (3, 512, 512) - RGB image

Network:
1. ResNet-50 backbone (pretrained on ImageNet)
2. Atrous Spatial Pyramid Pooling (ASPP)
3. Decoder with skip connections
4. Output: pixel-level clothing classification

Classes:
0: background
1: face
2: hair
3: upper_body (shirt/top)
4: lower_body (pants/skirt)
5: arms
6: hands
...
25: shoes/boots

Output: (25, 512, 512) - Class probability map

Performance:
- Inference: 200-300ms
- mIoU: 92%+
```

### 4. Cloth Warping (VITON-HD or similar)

**Purpose**: Warp clothing to fit human pose

**Model**: VITON-HD (Virtual Try-On with High Definition)

```
Architecture:

Input:
- Person image (3, 512, 512)
- Person mask
- Person pose landmarks
- Clothing image (3, 512, 512)
- Clothing mask

┌─────────────────────────────────┐
│  Encoder (ResNet-18)            │
│  Extract features from both     │
│  person and clothing images     │
└────┬────────────────────────────┘
     │
┌────▼────────────────────────────┐
│  Warping Module                 │
│  - Compute spatial transformation│
│  - Using pose landmarks         │
│  - Generate thin-plate spline   │
│    transformation               │
└────┬────────────────────────────┘
     │
┌────▼────────────────────────────┐
│  Refinement Module              │
│  - Blend warped clothing        │
│  - Remove artifacts             │
│  - Generate try-on image        │
└────┬────────────────────────────┘
     │
     ▼
Output: (3, 512, 512) - Try-on image

Performance:
- Inference: 500-800ms (single person)
- Quality: High resolution (512x512)
- Batch processing: 2-4 images concurrently
```

**Checkpoint**: pretrained_model.pth (~2GB)

### 5. CLIP Embedding (Recommendations)

**Purpose**: Generate embeddings for similarity search

**Model**: OpenAI CLIP (Vision Transformer)

```
Input:
- Image (3, 224, 224) from try-on result
- Text descriptions (optional)

Architecture:
┌────────────────────────────┐
│  Vision Transformer        │
│  (ViT-B/32)                │
│  - Patch embedding         │
│  - Transformer blocks      │
│  - Global average pool     │
└────┬───────────────────────┘
     │
     ▼
  (512,) embedding vector
     │
     ├─ Normalize to unit length
     └─ Store in Milvus

Performance:
- Inference: 50-100ms
- Embedding: 512-dimensional
- Similarity: Cosine distance
```

**Model**: ViT-B/32 from OpenAI (pretrained on 400M image-text pairs)

---

## FastAPI Service Implementation

### Main Application Structure

```python
# main.py
from fastapi import FastAPI, BackgroundTasks, HTTPException
from fastapi.responses import FileResponse
import torch
import asyncio
from concurrent.futures import ThreadPoolExecutor
import logging

app = FastAPI(title="Virtual Try-On AI Service")

# Initialize models (on startup)
@app.on_event("startup")
async def load_models():
    global segmentation_model, pose_estimator, clothing_seg_model
    global warp_engine, clip_model, device
    
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    
    # Load models with error handling
    try:
        segmentation_model = load_segmentation_model(device)
        pose_estimator = init_pose_estimator()
        clothing_seg_model = load_clothing_segmentation(device)
        warp_engine = load_warp_model(device)
        clip_model = load_clip_model(device)
        logger.info("All models loaded successfully")
    except Exception as e:
        logger.error(f"Error loading models: {e}")
        raise

# API Endpoints
@app.post("/health")
async def health_check():
    return {
        "status": "healthy",
        "gpu_available": torch.cuda.is_available(),
        "gpu_name": torch.cuda.get_device_name(0) if torch.cuda.is_available() else "None",
        "cuda_memory": torch.cuda.memory_allocated() / 1e9 if torch.cuda.is_available() else 0
    }

@app.post("/process")
async def process_tryon(job_id: str, s3_image_url: str, clothing_id: str):
    """
    Async endpoint to process try-on job
    """
    try:
        # Validate inputs
        if not job_id or not s3_image_url:
            raise ValueError("Missing required parameters")
        
        # Process in background
        asyncio.create_task(
            process_tryon_job(job_id, s3_image_url, clothing_id)
        )
        
        return {
            "job_id": job_id,
            "status": "processing",
            "message": "Try-on job queued for processing"
        }
    except Exception as e:
        logger.error(f"Error in /process: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/embedding/{item_id}")
async def get_embedding(item_id: str):
    """
    Get CLIP embedding for a clothing item
    """
    # Fetch from cache or generate
    embedding = await generate_embedding(item_id)
    return {"item_id": item_id, "embedding": embedding.tolist()}

@app.post("/batch-process")
async def batch_process(jobs: List[Dict]):
    """
    Process multiple jobs in batch for efficiency
    """
    results = []
    for job in jobs:
        asyncio.create_task(
            process_tryon_job(job["job_id"], job["s3_url"], job["clothing_id"])
        )
        results.append({"job_id": job["job_id"], "status": "queued"})
    
    return {"batch_id": str(uuid4()), "jobs": results}
```

### Processing Pipeline Implementation

```python
# processing.py
import cv2
import torch
import numpy as np
from PIL import Image
import requests
from io import BytesIO

async def process_tryon_job(job_id: str, s3_url: str, clothing_id: str):
    """
    Main processing pipeline
    """
    try:
        logger.info(f"Processing job {job_id}")
        
        # Step 1: Download image
        person_image = await download_image_from_s3(s3_url)
        clothing_image = await get_clothing_image(clothing_id)
        
        # Step 2: Segmentation
        logger.info("Running human segmentation...")
        person_mask = await segment_human(person_image)
        
        # Step 3: Pose estimation
        logger.info("Running pose estimation...")
        pose_landmarks = await estimate_pose(person_image)
        
        # Step 4: Clothing segmentation
        logger.info("Running clothing segmentation...")
        clothing_mask = await segment_clothing(clothing_image)
        
        # Step 5: Cloth warping
        logger.info("Running cloth warping...")
        warped_clothing = await warp_cloth(
            person_image,
            person_mask,
            pose_landmarks,
            clothing_image,
            clothing_mask
        )
        
        # Step 6: Composition
        logger.info("Compositing...")
        result_image = await compose_result(
            person_image,
            warped_clothing,
            person_mask
        )
        
        # Step 7: Generate embedding
        logger.info("Generating CLIP embedding...")
        embedding = await generate_embedding_from_image(result_image)
        
        # Step 8: Upload result
        logger.info("Uploading result...")
        result_s3_url = await upload_to_s3(result_image, f"results/{job_id}.jpg")
        
        # Step 9: Save metadata
        await save_job_result(
            job_id,
            result_s3_url,
            embedding,
            {"confidence": 0.95, "processing_time": 8.5}
        )
        
        logger.info(f"Job {job_id} completed successfully")
        
    except Exception as e:
        logger.error(f"Error processing job {job_id}: {e}")
        await save_job_error(job_id, str(e))

async def segment_human(image: np.ndarray) -> np.ndarray:
    """
    U-Net segmentation for human extraction
    """
    # Preprocess
    input_tensor = preprocess_image(image)
    
    with torch.no_grad():
        mask_logits = segmentation_model(input_tensor)
        mask = torch.sigmoid(mask_logits)
        mask = mask.squeeze().cpu().numpy()
    
    # Post-process
    mask = cv2.threshold(mask, 0.5, 1, cv2.THRESH_BINARY)[1]
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    
    return mask

async def estimate_pose(image: np.ndarray) -> List[Dict]:
    """
    MediaPipe pose estimation
    """
    results = pose_estimator.process(image)
    
    landmarks = []
    if results.pose_landmarks:
        for landmark in results.pose_landmarks.landmark:
            landmarks.append({
                "x": landmark.x,
                "y": landmark.y,
                "z": landmark.z,
                "visibility": landmark.visibility
            })
    
    return landmarks

async def warp_cloth(person_image, person_mask, pose_landmarks, 
                    clothing_image, clothing_mask) -> np.ndarray:
    """
    VITON-HD cloth warping
    """
    # Prepare inputs
    person_tensor = preprocess_image(person_image)
    clothing_tensor = preprocess_image(clothing_image)
    
    with torch.no_grad():
        # Forward pass through VITON
        warped = warp_engine(
            person_tensor,
            clothing_tensor,
            person_mask,
            clothing_mask,
            pose_landmarks
        )
    
    # Post-process
    result = postprocess_image(warped)
    
    return result

async def generate_embedding_from_image(image: np.ndarray) -> List[float]:
    """
    Generate CLIP embedding
    """
    input_tensor = preprocess_for_clip(image)
    
    with torch.no_grad():
        embedding = clip_model.encode_image(input_tensor)
        embedding = torch.nn.functional.normalize(embedding, p=2, dim=1)
    
    return embedding.squeeze().cpu().numpy().tolist()
```

### Model Loading & Optimization

```python
# models.py
import torch
import torch.nn as nn

def load_segmentation_model(device):
    """
    Load U-Net segmentation model with quantization
    """
    model = UNet(in_channels=3, out_channels=1)
    
    # Load pretrained weights
    checkpoint = torch.load("weights/unet_segmentation.pth", map_location=device)
    model.load_state_dict(checkpoint)
    
    # Optimization
    model.eval()
    model = model.to(device)
    
    # Quantize for faster inference (FP16)
    if device.type == 'cuda':
        model = model.half()
    
    return model

def load_warp_model(device):
    """
    Load VITON-HD with TensorRT optimization
    """
    model = VITONModel()
    model.load_state_dict(torch.load("weights/viton_hd.pth"))
    
    model.eval()
    model = model.to(device)
    
    # Optional: Convert to TensorRT for faster inference
    # import tensorrt
    # model = torch2trt(model, [torch.randn(1, 3, 512, 512).to(device)])
    
    return model

def load_clip_model(device):
    """
    Load pretrained CLIP model
    """
    import clip
    
    model, preprocess = clip.load("ViT-B/32", device=device)
    model.eval()
    
    return model

# Batch processing with memory management
class BatchProcessor:
    def __init__(self, batch_size=4, max_memory_gb=10):
        self.batch_size = batch_size
        self.max_memory_gb = max_memory_gb
        self.queue = []
    
    async def process_batch(self):
        """
        Process multiple images efficiently
        """
        if len(self.queue) >= self.batch_size:
            batch = self.queue[:self.batch_size]
            
            # Stack tensors
            images = torch.stack([b['image'] for b in batch])
            
            with torch.no_grad():
                results = self.model(images)
            
            # Save results
            for i, result in enumerate(results):
                await save_result(batch[i]['job_id'], result)
            
            # Remove processed items
            self.queue = self.queue[self.batch_size:]
```

---

## Integration with Message Queue

### Kafka Consumer (Job Processing)

```python
# kafka_consumer.py
from kafka import KafkaConsumer
import json

consumer = KafkaConsumer(
    'tryon.jobs',
    bootstrap_servers=['kafka:9092'],
    group_id='ai-worker-group',
    value_deserializer=lambda m: json.loads(m.decode('utf-8')),
    max_poll_records=5,  # Pull 5 jobs at a time
    session_timeout_ms=30000
)

async def consume_jobs():
    """
    Continuously consume and process jobs
    """
    for message in consumer:
        job = message.value
        
        # Queue for processing
        asyncio.create_task(
            process_tryon_job(
                job['job_id'],
                job['image_url'],
                job['clothing_id']
            )
        )

# Result producer
producer = KafkaProducer(
    bootstrap_servers=['kafka:9092'],
    value_serializer=lambda v: json.dumps(v).encode('utf-8')
)

async def publish_job_result(job_id: str, result_data: Dict):
    """
    Publish completed job result
    """
    producer.send('tryon.results', value={
        'job_id': job_id,
        'status': 'completed',
        'result_url': result_data['url'],
        'embedding': result_data['embedding'],
        'timestamp': datetime.now().isoformat()
    })
```

---

## Performance Optimization

### GPU Memory Management

```python
# memory_optimization.py
import torch

def optimize_memory():
    """
    Optimize GPU memory usage
    """
    # Clear cache
    torch.cuda.empty_cache()
    
    # Set memory fraction
    torch.cuda.set_per_process_memory_fraction(0.8)
    
    # Enable TF32 for faster computation (minor accuracy loss)
    torch.backends.cuda.matmul.allow_tf32 = True
    torch.backends.cudnn.allow_tf32 = True

def estimate_memory_usage(batch_size=1):
    """
    Estimate required GPU memory
    """
    # Per model estimates:
    # - Segmentation: 1GB
    # - Pose: 0.5GB
    # - Clothing seg: 1.5GB
    # - VITON: 3GB
    # - CLIP: 2GB
    # Total: ~8GB for single batch
    
    required_memory_gb = 8 * batch_size
    available_memory_gb = torch.cuda.get_device_properties(0).total_memory / 1e9
    
    return {
        'required_gb': required_memory_gb,
        'available_gb': available_memory_gb,
        'batch_size_recommended': int(available_memory_gb / 8)
    }

# Model quantization
def quantize_models():
    """
    Quantize models to INT8 for faster inference
    """
    for model_name in ['segmentation', 'clothing_seg']:
        model = globals()[f'{model_name}_model']
        quantized_model = torch.quantization.quantize_dynamic(
            model,
            {torch.nn.Linear},
            dtype=torch.qint8
        )
        globals()[f'{model_name}_model'] = quantized_model
```

### Inference Speed

| Model | FP32 | FP16 | INT8 | TensorRT |
|-------|------|------|------|----------|
| Segmentation | 100ms | 50ms | 35ms | 25ms |
| Pose | 20ms | 10ms | 8ms | 6ms |
| Clothing Seg | 300ms | 150ms | 100ms | 80ms |
| VITON | 800ms | 400ms | 300ms | 250ms |
| CLIP | 100ms | 50ms | 40ms | 35ms |
| **Total** | **1.32s** | **0.66s** | **0.48s** | **0.40s** |

**Notes**:
- FP16 (half precision) = 2x speedup
- INT8 quantization = 3-4x speedup (minor accuracy loss)
- TensorRT = 3-5x speedup (requires compilation)

---

## Scaling Strategy

### Horizontal Scaling

```yaml
# kubernetes-deployment.yml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ai-worker
spec:
  replicas: 5  # Start with 5 workers
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 2
      maxUnavailable: 1
  template:
    spec:
      containers:
      - name: ai-worker
        image: your-registry/ai-service:latest
        resources:
          requests:
            nvidia.com/gpu: 1
            memory: "12Gi"
            cpu: "4"
          limits:
            nvidia.com/gpu: 1
            memory: "15Gi"
            cpu: "8"
      nodeSelector:
        workload: gpu
        instance-type: g4dn.xlarge
```

### Auto-Scaling Based on Queue Depth

```python
# autoscaling.py
import boto3

cloudwatch = boto3.client('cloudwatch')

async def monitor_queue_depth():
    """
    Monitor Kafka queue and scale workers
    """
    while True:
        # Get queue depth
        depth = get_kafka_queue_depth('tryon.jobs')
        
        # Scale decision
        if depth > 100:
            scale_workers(target=10)
        elif depth > 50:
            scale_workers(target=7)
        elif depth < 10:
            scale_workers(target=2)
        
        await asyncio.sleep(30)  # Check every 30 seconds
```

---

## Monitoring & Logging

```python
# monitoring.py
from prometheus_client import Counter, Histogram, Gauge
import logging

# Metrics
jobs_completed = Counter('jobs_completed_total', 'Total jobs completed')
processing_time = Histogram('processing_time_seconds', 'Processing time')
gpu_memory_usage = Gauge('gpu_memory_usage_bytes', 'GPU memory in bytes')
queue_depth = Gauge('queue_depth', 'Current queue depth')

# Logging setup
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.get("/metrics")
async def metrics():
    """
    Prometheus metrics endpoint
    """
    return {
        'jobs_completed': jobs_completed._value.get(),
        'avg_processing_time': processing_time._sum.get() / max(1, processing_time._count.get()),
        'gpu_memory_gb': gpu_memory_usage._value.get() / 1e9,
        'queue_depth': queue_depth._value.get()
    }
```

---

## Error Handling & Retry Logic

```python
# error_handling.py
from tenacity import retry, stop_after_attempt, wait_exponential

@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=4, max=10)
)
async def download_image_with_retry(s3_url: str):
    """
    Download with exponential backoff retry
    """
    try:
        response = requests.get(s3_url, timeout=10)
        response.raise_for_status()
        return Image.open(BytesIO(response.content))
    except requests.RequestException as e:
        logger.error(f"Error downloading image: {e}")
        raise

async def handle_processing_error(job_id: str, error: Exception):
    """
    Handle errors and notify Try-On Service
    """
    logger.error(f"Job {job_id} failed: {error}")
    
    # Publish error event
    producer.send('tryon.errors', value={
        'job_id': job_id,
        'error': str(error),
        'timestamp': datetime.now().isoformat()
    })
    
    # Update MongoDB
    await update_job_status(job_id, 'failed', {'error': str(error)})
```

---

## Deployment & Configuration

See [AI Service Setup](../ai-service/SETUP.md) for Docker configuration and [AWS Deployment](../deployment/AWS_DEPLOYMENT.md) for infrastructure setup.

---

## References & Resources

- VITON-HD Paper: https://github.com/yisol/VITON-HD
- U-Net: https://arxiv.org/abs/1505.04597
- MediaPipe: https://mediapipe.dev/
- OpenAI CLIP: https://github.com/openai/CLIP
- PyTorch Documentation: https://pytorch.org/docs/
