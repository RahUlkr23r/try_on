# Monitoring & Observability Guide

## Overview

Complete monitoring strategy for 1M+ user production system with 99.95% uptime SLA.

**Stack**:
- Metrics: CloudWatch + Prometheus
- Logs: CloudWatch Logs + ELK Stack
- Traces: AWS X-Ray + Jaeger
- Dashboards: Grafana
- Alerting: CloudWatch Alarms + PagerDuty

---

## 1. Metrics Collection

### 1.1 Application Metrics

```python
# metrics_collector.py
from prometheus_client import Counter, Histogram, Gauge, start_http_server
import time

# Request metrics
request_count = Counter(
    'http_requests_total',
    'Total HTTP requests',
    ['method', 'endpoint', 'status']
)

request_duration = Histogram(
    'http_request_duration_seconds',
    'HTTP request duration',
    ['method', 'endpoint'],
    buckets=(0.01, 0.05, 0.1, 0.5, 1.0, 2.5, 5.0)
)

# Business metrics
tryon_jobs_total = Counter(
    'tryon_jobs_total',
    'Total try-on jobs processed',
    ['status', 'tier']
)

tryon_job_duration = Histogram(
    'tryon_job_duration_seconds',
    'Try-on processing duration',
    buckets=(1.0, 5.0, 10.0, 30.0, 60.0)
)

# Resource metrics
gpu_memory_usage = Gauge(
    'gpu_memory_usage_bytes',
    'GPU memory usage',
    ['gpu_id']
)

# Middleware to track metrics
from fastapi import Request
from fastapi.middleware import Middleware
from starlette.middleware.base import BaseHTTPMiddleware

class MetricsMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        start_time = time.time()
        
        response = await call_next(request)
        
        duration = time.time() - start_time
        
        request_count.labels(
            method=request.method,
            endpoint=request.url.path,
            status=response.status_code
        ).inc()
        
        request_duration.labels(
            method=request.method,
            endpoint=request.url.path
        ).observe(duration)
        
        return response

# Start Prometheus metrics server
start_http_server(8001)
```

### 1.2 CloudWatch Custom Metrics

```python
# cloudwatch_metrics.py
import boto3

cloudwatch = boto3.client('cloudwatch')

def publish_metric(metric_name: str, value: float, unit: str = 'Count'):
    """Publish custom metric to CloudWatch"""
    
    cloudwatch.put_metric_data(
        Namespace='VirtualTryOn',
        MetricData=[
            {
                'MetricName': metric_name,
                'Value': value,
                'Unit': unit,
                'Dimensions': [
                    {'Name': 'Environment', 'Value': 'production'},
                    {'Name': 'Service', 'Value': 'backend'},
                    {'Name': 'Region', 'Value': 'us-east-1'}
                ]
            }
        ]
    )

# Usage
async def process_tryon(job: TryOnJob):
    start = time.time()
    
    result = await tryon_service.process(job)
    
    duration = time.time() - start
    
    # Publish metrics
    publish_metric('TryOnJobDuration', duration, 'Seconds')
    publish_metric('TryOnJobsProcessed', 1, 'Count')
    
    return result
```

### 1.3 Database Metrics

```python
# database_metrics.py

class DatabaseMetrics:
    def __init__(self):
        self.query_duration = Histogram(
            'database_query_duration_seconds',
            'Database query duration',
            ['database', 'query_type']
        )
        
        self.connection_pool_size = Gauge(
            'database_connection_pool_size',
            'Active database connections',
            ['database']
        )
        
        self.query_errors = Counter(
            'database_query_errors_total',
            'Total database query errors',
            ['database', 'error_type']
        )
    
    async def track_query(self, database: str, query_type: str):
        """Context manager to track database queries"""
        
        class QueryTracker:
            def __init__(self, metrics):
                self.metrics = metrics
                self.database = database
                self.query_type = query_type
            
            async def __aenter__(self):
                self.start = time.time()
                return self
            
            async def __aexit__(self, exc_type, exc_val, exc_tb):
                duration = time.time() - self.start
                
                self.metrics.query_duration.labels(
                    database=self.database,
                    query_type=self.query_type
                ).observe(duration)
                
                if exc_type:
                    self.metrics.query_errors.labels(
                        database=self.database,
                        error_type=exc_type.__name__
                    ).inc()
        
        return QueryTracker(self)

# Usage
metrics = DatabaseMetrics()

async def get_user(user_id: str):
    async with metrics.track_query('postgres', 'select'):
        return await db.users.find_one({"id": user_id})
```

---

## 2. Logging Strategy

### 2.1 Structured Logging

```python
# logger_config.py
import logging
import json
from pythonjsonlogger import jsonlogger

# Configure JSON logger
logHandler = logging.StreamHandler()
formatter = jsonlogger.JsonFormatter()
logHandler.setFormatter(formatter)

logger = logging.getLogger()
logger.addHandler(logHandler)
logger.setLevel(logging.INFO)

# Usage with context
import logging.config
from contextvars import ContextVar

request_id = ContextVar('request_id')
user_id = ContextVar('user_id')

class ContextFilter(logging.Filter):
    def filter(self, record):
        record.request_id = request_id.get(None)
        record.user_id = user_id.get(None)
        return True

logger.addFilter(ContextFilter())

# Log with context
async def process_request(job_id: str, user: User):
    request_id.set(job_id)
    user_id.set(user.id)
    
    logger.info("Processing try-on job", extra={
        "job_id": job_id,
        "user_id": user.id,
        "tier": user.tier,
        "timestamp": datetime.utcnow().isoformat()
    })
    
    # Process...
    
    logger.info("Try-on job completed", extra={
        "job_id": job_id,
        "duration_ms": duration,
        "status": "success"
    })
```

### 2.2 Log Aggregation Pipeline

```yaml
# docker-compose.logging.yml
version: '3'

services:
  # Log aggregation
  elasticsearch:
    image: docker.elastic.co/elasticsearch/elasticsearch:8.5.0
    environment:
      discovery.type: single-node
      xpack.security.enabled: false
    volumes:
      - elasticsearch_data:/usr/share/elasticsearch/data
    ports:
      - "9200:9200"

  logstash:
    image: docker.elastic.co/logstash/logstash:8.5.0
    ports:
      - "5000:5000"
    volumes:
      - ./logstash.conf:/usr/share/logstash/pipeline/logstash.conf
    depends_on:
      - elasticsearch

  kibana:
    image: docker.elastic.co/kibana/kibana:8.5.0
    ports:
      - "5601:5601"
    depends_on:
      - elasticsearch

  filebeat:
    image: docker.elastic.co/beats/filebeat:8.5.0
    volumes:
      - ./filebeat.yml:/usr/share/filebeat/filebeat.yml
      - /var/lib/docker/containers:/var/lib/docker/containers:ro
      - /var/run/docker.sock:/var/run/docker.sock:ro
    depends_on:
      - logstash

volumes:
  elasticsearch_data:
```

### 2.3 CloudWatch Logs Integration

```python
# cloudwatch_logger.py
import watchtower
import logging

# Create CloudWatch logger
cloudwatch_handler = watchtower.CloudWatchLogHandler(
    log_group='virtual-tryon/backend',
    log_stream='api-server'
)

logger = logging.getLogger('virtual-tryon')
logger.addHandler(cloudwatch_handler)
logger.setLevel(logging.INFO)

# Log exceptions
try:
    await process_tryon(job)
except Exception as e:
    logger.exception(f"Failed to process try-on job: {e}")
```

---

## 3. Distributed Tracing

### 3.1 X-Ray Integration

```python
# xray_trace.py
from aws_xray_sdk.core import xray_recorder
from aws_xray_sdk.core import patch_all

# Patch AWS SDK and database libraries
patch_all()

# Manually create segments for complex operations
@xray_recorder.capture('process_tryon_job')
async def process_tryon(job: TryOnJob):
    # AWS X-Ray automatically creates subsegments
    
    segment = xray_recorder.current_segment()
    
    # Add metadata
    segment.put_annotation('user_id', job.user_id)
    segment.put_annotation('job_id', job.id)
    segment.put_metadata('tier', job.user_tier)
    
    # Step 1: Download image
    with xray_recorder.capture('download_image'):
        image = await download_from_s3(job.image_url)
    
    # Step 2: Process with AI service
    with xray_recorder.capture('ai_inference'):
        result = await ai_service.process(image)
    
    # Step 3: Save result
    with xray_recorder.capture('save_result'):
        await save_to_mongodb(result)
    
    return result
```

### 3.2 Service Map

```python
# service_map.py
# X-Ray automatically generates service maps showing:
# - Request flow between microservices
# - Response times (p50, p90, p99)
# - Error rates
# - Throttling events

# View in AWS Console:
# CloudWatch → X-Ray → Service Map
```

---

## 4. Alert Configuration

### 4.1 CloudWatch Alarms

```python
# cloudwatch_alarms.py
import boto3

cloudwatch = boto3.client('cloudwatch')

def create_alarms():
    # High error rate alarm
    cloudwatch.put_metric_alarm(
        AlarmName='HighErrorRate',
        ComparisonOperator='GreaterThanThreshold',
        EvaluationPeriods=2,
        MetricName='4XXError',
        Namespace='AWS/ApplicationELB',
        Period=60,
        Statistic='Sum',
        Threshold=100,
        ActionsEnabled=True,
        AlarmActions=['arn:aws:sns:us-east-1:123456789:alerts'],
        AlarmDescription='Alert when error rate exceeds 100/min'
    )
    
    # High latency alarm
    cloudwatch.put_metric_alarm(
        AlarmName='HighLatency',
        ComparisonOperator='GreaterThanThreshold',
        EvaluationPeriods=3,
        MetricName='TargetResponseTime',
        Namespace='AWS/ApplicationELB',
        Period=60,
        Statistic='Average',
        Threshold=1.0,  # 1 second
        ActionsEnabled=True,
        AlarmActions=['arn:aws:sns:us-east-1:123456789:alerts']
    )
    
    # Low disk space alarm
    cloudwatch.put_metric_alarm(
        AlarmName='LowDiskSpace',
        ComparisonOperator='LessThanThreshold',
        EvaluationPeriods=1,
        MetricName='AvailableStorageSpace',
        Namespace='AWS/EBS',
        Period=300,
        Statistic='Average',
        Threshold=10,  # GB
        ActionsEnabled=True,
        AlarmActions=['arn:aws:sns:us-east-1:123456789:alerts']
    )
    
    # Database connection pool exhaustion
    cloudwatch.put_metric_alarm(
        AlarmName='DBConnectionPoolExhausted',
        ComparisonOperator='GreaterThanThreshold',
        EvaluationPeriods=2,
        MetricName='DatabaseConnections',
        Namespace='VirtualTryOn',
        Period=60,
        Statistic='Average',
        Threshold=90,  # 90% utilization
        ActionsEnabled=True,
        AlarmActions=['arn:aws:sns:us-east-1:123456789:alerts']
    )
    
    # GPU memory exhaustion
    cloudwatch.put_metric_alarm(
        AlarmName='GPUMemoryExhausted',
        ComparisonOperator='GreaterThanThreshold',
        EvaluationPeriods=1,
        MetricName='gpu_memory_usage',
        Namespace='VirtualTryOn',
        Period=60,
        Statistic='Maximum',
        Threshold=7.5,  # 7.5GB out of 8GB
        ActionsEnabled=True,
        AlarmActions=['arn:aws:sns:us-east-1:123456789:critical-alerts']
    )

create_alarms()
```

### 4.2 PagerDuty Integration

```python
# pagerduty_integration.py
from pdpyras import APISession

# Configure PagerDuty
session = APISession(token=os.getenv('PAGERDUTY_TOKEN'))

async def trigger_incident(alert: CloudWatchAlarm):
    """Create PagerDuty incident from CloudWatch alarm"""
    
    incident = session.post(
        '/incidents',
        json={
            'incidents': [
                {
                    'type': 'incident_reference',
                    'title': alert.AlarmName,
                    'service': {
                        'type': 'service_reference',
                        'id': 'P123ABC'  # Virtual Try-On service ID
                    },
                    'body': {
                        'type': 'incident_body',
                        'description': alert.AlarmDescription,
                        'details': {
                            'metric': alert.MetricName,
                            'value': alert.StateValue,
                            'threshold': alert.Threshold
                        }
                    },
                    'urgency': 'high' if 'critical' in alert.AlarmName.lower() else 'medium'
                }
            ]
        }
    )
    
    return incident
```

---

## 5. Grafana Dashboards

### 5.1 Main System Dashboard

```json
{
  "dashboard": {
    "title": "Virtual Try-On System Overview",
    "panels": [
      {
        "title": "API Response Time (P95)",
        "targets": [
          {
            "expr": "histogram_quantile(0.95, http_request_duration_seconds)"
          }
        ]
      },
      {
        "title": "Error Rate",
        "targets": [
          {
            "expr": "rate(http_requests_total{status=~'5..'}[5m])"
          }
        ]
      },
      {
        "title": "Try-On Jobs Processed",
        "targets": [
          {
            "expr": "rate(tryon_jobs_total[5m])"
          }
        ]
      },
      {
        "title": "GPU Memory Usage",
        "targets": [
          {
            "expr": "gpu_memory_usage_bytes / 1024 / 1024 / 1024"
          }
        ]
      },
      {
        "title": "Database Connections",
        "targets": [
          {
            "expr": "database_connection_pool_size"
          }
        ]
      },
      {
        "title": "Queue Depth",
        "targets": [
          {
            "expr": "kafka_queue_depth"
          }
        ]
      }
    ]
  }
}
```

### 5.2 Service-Level Objectives (SLOs)

```
SLO Definition:
- Availability: 99.95% (52 minutes downtime/month max)
- Latency (P95): < 1 second
- Latency (P99): < 2 seconds
- Error Rate: < 0.1%

Target:
- Errors: < 100 per 1M requests
- Try-On Processing: 95% complete within 30 seconds
```

---

## 6. Capacity Planning

### 6.1 Resource Monitoring

```python
# capacity_monitor.py
class CapacityMonitor:
    async def check_capacity(self):
        """Monitor resource usage and predict scaling needs"""
        
        metrics = {
            'api_cpu': await get_api_cpu_usage(),
            'api_memory': await get_api_memory_usage(),
            'db_connections': await get_db_connections(),
            'gpu_memory': await get_gpu_memory(),
            'storage': await get_storage_usage(),
            'queue_depth': await get_queue_depth()
        }
        
        # Check thresholds
        alerts = []
        
        if metrics['api_cpu'] > 80:
            alerts.append("API CPU usage > 80%")
        
        if metrics['db_connections'] > 90:
            alerts.append("DB connections > 90%")
        
        if metrics['gpu_memory'] > 85:
            alerts.append("GPU memory > 85%")
        
        if metrics['storage'] > 80:
            alerts.append("Storage usage > 80%")
        
        if metrics['queue_depth'] > 10000:
            alerts.append("Queue depth > 10k jobs")
        
        if alerts:
            logger.warning(f"Capacity alerts: {alerts}")
            
            # Trigger auto-scaling if needed
            for alert in alerts:
                if "CPU" in alert or "queue" in alert:
                    await trigger_horizontal_scaling()
        
        return metrics
```

### 6.2 Auto-Scaling Triggers

```yaml
# kubernetes/autoscaling.yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: api-hpa
  namespace: tryon-prod
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: backend
  minReplicas: 3
  maxReplicas: 20
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 80
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300
      policies:
        - type: Percent
          value: 50
          periodSeconds: 60
    scaleUp:
      stabilizationWindowSeconds: 0
      policies:
        - type: Percent
          value: 100
          periodSeconds: 30
        - type: Pods
          value: 5
          periodSeconds: 60

---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: ai-worker-hpa
  namespace: tryon-prod
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: ai-worker
  minReplicas: 3
  maxReplicas: 20
  metrics:
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 75
    - type: Pods
      pods:
        metric:
          name: kafka_queue_depth
        target:
          type: AverageValue
          averageValue: "1000"  # Scale if avg queue > 1000
```

---

## 7. Health Checks

### 7.1 Liveness & Readiness Probes

```yaml
# kubernetes/health-checks.yaml
apiVersion: v1
kind: Pod
metadata:
  name: backend-pod
spec:
  containers:
    - name: backend
      image: backend:latest
      
      # Liveness probe (restart if unhealthy)
      livenessProbe:
        httpGet:
          path: /health/live
          port: 8080
        initialDelaySeconds: 30
        periodSeconds: 10
        timeoutSeconds: 5
        failureThreshold: 3
      
      # Readiness probe (remove from LB if not ready)
      readinessProbe:
        httpGet:
          path: /health/ready
          port: 8080
        initialDelaySeconds: 10
        periodSeconds: 5
        timeoutSeconds: 3
        failureThreshold: 2
      
      # Startup probe (for slow-starting apps)
      startupProbe:
        httpGet:
          path: /health/startup
          port: 8080
        failureThreshold: 30
        periodSeconds: 10
```

### 7.2 Health Check Endpoints

```python
# health_service.py
@app.get("/health/live")
async def liveness():
    """Is the service alive?"""
    return {"status": "alive"}

@app.get("/health/ready")
async def readiness():
    """Is the service ready to receive traffic?"""
    
    checks = {
        "database": await check_database(),
        "redis": await check_redis(),
        "kafka": await check_kafka(),
        "s3": await check_s3()
    }
    
    all_healthy = all(checks.values())
    
    return {
        "ready": all_healthy,
        "checks": checks
    }

@app.get("/health/startup")
async def startup():
    """Has startup completed?"""
    
    # Check models are loaded, cache is ready, etc.
    return {
        "started": True,
        "models_loaded": True,
        "cache_ready": True
    }

async def check_database():
    try:
        await db.execute("SELECT 1")
        return True
    except:
        return False

async def check_redis():
    try:
        await redis.ping()
        return True
    except:
        return False
```

---

## 8. Maintenance Mode

### 8.1 Graceful Shutdown

```python
# graceful_shutdown.py
import signal
import asyncio

class GracefulShutdown:
    def __init__(self, app):
        self.app = app
        self.active_requests = 0
    
    def register_handlers(self):
        signal.signal(signal.SIGTERM, self._shutdown_handler)
        signal.signal(signal.SIGINT, self._shutdown_handler)
    
    def _shutdown_handler(self, signum, frame):
        logger.info("Shutdown signal received")
        
        # 1. Stop accepting new requests
        self.app.state.shutting_down = True
        
        # 2. Wait for active requests to complete (timeout 30s)
        loop = asyncio.get_event_loop()
        loop.run_until_complete(
            self._wait_for_active_requests(timeout=30)
        )
        
        # 3. Close database connections
        # 4. Close cache connections
        # 5. Exit
        
        sys.exit(0)
    
    async def _wait_for_active_requests(self, timeout: int):
        start = time.time()
        while self.active_requests > 0 and (time.time() - start) < timeout:
            logger.info(f"Waiting for {self.active_requests} requests to complete...")
            await asyncio.sleep(1)

# Middleware to track active requests
@app.middleware("http")
async def request_tracking(request: Request, call_next):
    if app.state.shutting_down:
        return JSONResponse(
            {"error": "Service is shutting down"},
            status_code=503
        )
    
    shutdown.active_requests += 1
    try:
        return await call_next(request)
    finally:
        shutdown.active_requests -= 1
```

---

## 9. On-Call Runbook

### 9.1 High Error Rate

```markdown
**Alert**: HighErrorRate (> 100 errors/min)

**Diagnosis**:
1. Check recent deployments: `kubectl rollout history deployment/backend`
2. View logs: `kubectl logs deployment/backend --tail=100 -f`
3. Check resources: `kubectl top nodes` and `kubectl top pods`
4. Check downstream services: RDS, Redis, Kafka

**Immediate Actions**:
- If deployment issue: Rollback `kubectl rollout undo deployment/backend`
- If resource issue: Scale up `kubectl scale deployment/backend --replicas=10`
- If dependency issue: Check service status
- Check database for locks: `SELECT * FROM pg_stat_activity WHERE query LIKE '%LOCK%'`

**Root Cause Analysis**:
- Check CloudWatch logs for error patterns
- Check X-Ray service map for failures
- Review recent code changes
- Check third-party API status
```

### 9.2 High Latency

```markdown
**Alert**: HighLatency (> 1 second P95)

**Diagnosis**:
1. Check CPU: `kubectl top pods --all-namespaces`
2. Check database connections: `SELECT count(*) FROM pg_stat_activity;`
3. Check queue depth: `kafka-consumer-groups.sh --list`
4. Check X-Ray traces for slow operations

**Immediate Actions**:
- Scale API servers if CPU > 80%
- Kill long-running queries in database
- Clear Redis cache if memory is high
- Restart pods if memory leak suspected
```

---

## Monitoring Checklist

```markdown
Daily:
- [ ] Check CloudWatch dashboard
- [ ] Review error logs
- [ ] Monitor queue depth

Weekly:
- [ ] Capacity review
- [ ] Performance trend analysis
- [ ] Cost review

Monthly:
- [ ] SLO review
- [ ] Incident postmortems
- [ ] Alert tuning

Quarterly:
- [ ] Disaster recovery drill
- [ ] Security audit
- [ ] Performance optimization review
```

---

See [AWS_DEPLOYMENT.md](./deployment/AWS_DEPLOYMENT.md) for infrastructure details.
