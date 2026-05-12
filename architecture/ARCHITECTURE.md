# Detailed System Architecture

## 1. Complete System Architecture Diagram

```
                              ┌─────────────────────────────────────┐
                              │   CLIENT LAYER                      │
                              │  iOS/Android App + Web Dashboard    │
                              └────────────┬────────────────────────┘
                                           │ HTTPS/WSS
                    ┌──────────────────────▼──────────────────────┐
                    │       CLOUDFLARE CDN + DDoS Protection      │
                    │  ┌────────────────────────────────────────┐ │
                    │  │ Global Edge Caching | Rate Limiting    │ │
                    │  │ Image Optimization | Web Security      │ │
                    │  └────────────────────────────────────────┘ │
                    └──────────────────────┬──────────────────────┘
                                           │
                    ┌──────────────────────▼──────────────────────┐
                    │   AWS API GATEWAY + ALB                     │
                    │  ┌────────────────────────────────────────┐ │
                    │  │ Rate Limiting | Throttling | Auth      │ │
                    │  │ Request Validation | CORS              │ │
                    │  └────────────────────────────────────────┘ │
                    └──────────────────────┬──────────────────────┘
                                           │
        ┌──────────────────────────────────┼──────────────────────────────────┐
        │                                  │                                  │
        ▼                                  ▼                                  ▼
┌──────────────────┐            ┌──────────────────┐            ┌──────────────────┐
│ Auth Service     │            │ User Service     │            │ Try-On Service   │
│ ┌──────────────┐ │            │ ┌──────────────┐ │            │ ┌──────────────┐ │
│ │ JWT & OAuth2 │ │            │ │ Profile Mgmt │ │            │ │ Orchestrator │ │
│ │ 2FA/MFA      │ │            │ │ Subscription │ │            │ │ Job Queue    │ │
│ │ Session Mgmt │ │            │ │ Usage Track  │ │            │ │ Processing   │ │
│ └──────────────┘ │            │ └──────────────┘ │            │ └──────────────┘ │
└────────┬─────────┘            └────────┬─────────┘            └────────┬─────────┘
         │                               │                               │
         └───────────────┬───────────────┴───────────────┬───────────────┘
                         │                               │
                 ┌───────▼────────────┐        ┌────────▼──────────┐
                 │   PostgreSQL       │        │    Redis Cache    │
                 │  ┌──────────────┐  │        │  ┌──────────────┐ │
                 │  │ User Accounts│  │        │  │ Session Store│ │
                 │  │ Transactions │  │        │  │ Rate Limits  │ │
                 │  │ Subscriptions│  │        │  │ Job Queue    │ │
                 │  │ Settings     │  │        │  └──────────────┘ │
                 │  └──────────────┘  │        └───────────────────┘
                 └────────────────────┘
                         │                    
        ┌────────────────┼────────────────┐
        │                │                │
        ▼                ▼                ▼
┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐
│ Payment Service  │ │ Recommendation   │ │ Admin Service    │
│ ┌──────────────┐ │ │ Service          │ │ ┌──────────────┐ │
│ │ Razorpay Int │ │ │ ┌──────────────┐ │ │ │ Analytics    │ │
│ │ Billing      │ │ │ │ CLIP Model   │ │ │ │ Moderation   │ │
│ │ Invoicing    │ │ │ │ Similarity   │ │ │ │ User Mgmt    │ │
│ │ Refunds      │ │ │ │ Search       │ │ │ │ Content Mgmt │ │
│ └──────────────┘ │ │ │ Trending     │ │ │ └──────────────┘ │
└────────┬─────────┘ │ └──────────────┘ │ └────────┬─────────┘
         │           └────────┬─────────┘          │
         │                    │                    │
         └────────┬───────────┴────────────┬───────┘
                  │                        │
                  ▼                        ▼
          ┌──────────────────┐    ┌──────────────────┐
          │    MongoDB       │    │   Kafka/SQS      │
          │  ┌────────────┐  │    │  ┌────────────┐  │
          │  │ Try-On     │  │    │  │ AI Jobs    │  │
          │  │ History    │  │    │  │ Webhooks   │  │
          │  │ Logs       │  │    │  │ Analytics  │  │
          │  │ Analytics  │  │    │  └────────────┘  │
          │  └────────────┘  │    └────────┬─────────┘
          └──────────────────┘             │
                                          │
                    ┌─────────────────────▼─────────────────────┐
                    │   AI SERVICE LAYER (FastAPI + PyTorch)   │
                    │       GPU Instances (g4dn/p3)             │
                    │  ┌─────────────────────────────────────┐ │
                    │  │ ┌──────────────┐ ┌──────────────┐  │ │
                    │  │ │ Segmentation │ │ Pose Model   │  │ │
                    │  │ │ Engine       │ │ (MediaPipe)  │  │ │
                    │  │ └──────────────┘ └──────────────┘  │ │
                    │  │ ┌──────────────┐ ┌──────────────┐  │ │
                    │  │ │ Cloth Warp   │ │ Recommendation│ │
                    │  │ │ (VITON-HD)   │ │ (CLIP+Search)│ │
                    │  │ └──────────────┘ └──────────────┘  │ │
                    │  └─────────────────────────────────────┘ │
                    └─────────────────────┬─────────────────────┘
                                         │
                    ┌────────────────────┬┴────────────────────┐
                    │                    │                    │
                    ▼                    ▼                    ▼
            ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
            │     AWS S3       │  │   CloudFront     │  │   Embedding DB   │
            │  ┌────────────┐  │  │   (CDN)          │  │  ┌────────────┐  │
            │  │ Original   │  │  │  ┌────────────┐  │  │  │ CLIP Vecs  │  │
            │  │ Images     │  │  │  │ Image Cache│  │  │  │ (Milvus)   │  │
            │  │ Processed  │  │  │  │ Global     │  │  │  │ Vector DB  │  │
            │  │ Try-Ons    │  │  │  │ Delivery   │  │  │  └────────────┘  │
            │  └────────────┘  │  │  └────────────┘  │  └──────────────────┘
            └──────────────────┘  └──────────────────┘
```

---

## 2. Request Flow Diagrams

### Virtual Try-On Processing Flow
```
Mobile App
    │
    ├─ Upload User Photo
    │      │
    │      ▼
    ├─ API Gateway Validation
    │      │
    │      ▼
    ├─ Auth Service (Verify JWT)
    │      │
    │      ▼
    ├─ Try-On Service (Create Job)
    │      │
    │      ▼
    ├─ Kafka/SQS Publish
    │      │
    │      ▼
    ├─ AI Worker Pool (Multiple GPUs)
    │      │
    │      ├─ Human Segmentation (U-Net)
    │      │
    │      ├─ Pose Estimation (MediaPipe)
    │      │
    │      ├─ Cloth Selection
    │      │
    │      ├─ Cloth Warping (VITON-HD)
    │      │
    │      └─ Result Compositing
    │      │
    │      ▼
    ├─ Upload Result to S3
    │      │
    │      ▼
    ├─ Invalidate CloudFront Cache
    │      │
    │      ▼
    ├─ Save to MongoDB (Metadata)
    │      │
    │      ▼
    ├─ Update PostgreSQL (Usage)
    │      │
    │      ▼
    ├─ WebSocket Notification
    │      │
    │      ▼
    └─ Mobile App Updates UI
```

### Recommendation Engine Flow
```
User Views Try-On Result
    │
    ▼
Extract CLIP Embedding (FastAPI)
    │
    ▼
Store in Milvus Vector DB
    │
    ▼
Query Similar Products
    │
    ├─ Flipkart API (Affiliate)
    ├─ Myntra API (Affiliate)
    └─ Ajio API (Affiliate)
    │
    ▼
Rank by Similarity + Popularity
    │
    ▼
Cache Results in Redis (1 hour TTL)
    │
    ▼
Return to Mobile App
```

---

## 3. Data Flow Architecture

### Multi-Tenant Request Processing
```
┌────────────────────────────────────────────────────┐
│  Request comes with JWT Token                      │
│  Token contains: user_id, tenant_id, tier          │
└─────────────────┬──────────────────────────────────┘
                  │
                  ▼
        ┌─────────────────────┐
        │  Extract Tenant ID  │
        │  from JWT           │
        └────────┬────────────┘
                 │
        ┌────────▼────────────────────────────────┐
        │  Apply Tenant Context to All DBs:       │
        │  - PostgreSQL: WHERE tenant_id = X      │
        │  - MongoDB: {"tenant_id": X}            │
        │  - Redis Key: tenant:X:key              │
        │  - S3 Path: s3://bucket/tenant-x/       │
        └────────┬────────────────────────────────┘
                 │
                 ▼
        Process within Tenant Isolation
                 │
                 ▼
        Return Tenant-Scoped Data
```

---

## 4. Scalability & Performance

### Auto-Scaling Strategy
```
Load Increases
    │
    ▼
CloudWatch Metrics (CPU, Memory, Requests)
    │
    ├─ API Servers CPU > 70% → Scale Up (+2 instances)
    │
    ├─ AI Workers GPU > 80% → Scale Up GPU Pool
    │
    ├─ Queue Depth > 1000 → Scale Up Workers
    │
    └─ Database Connections > 80% → Read Replicas
    │
    ▼
Target Group Health Checks
    │
    ▼
New Instances Start
    │
    ├─ Download Code from ECR
    ├─ Load Environment Config
    ├─ Connect to Databases
    └─ Register with ALB
    │
    ▼
Scale Down (if usage drops for 5 minutes)
```

### Request Rate Limiting
```
Request → Cloudflare Rate Limit (1000 req/min per IP)
  │
  ▼
Request → API Gateway (100 req/sec per user)
  │
  ▼
Request → Service Level (50 req/sec per endpoint)
  │
  ├─ Authentication: 10 req/sec per user
  ├─ AI Processing: 5 concurrent per user
  ├─ Payment: 2 req/sec per user
  └─ Admin: 50 req/sec per admin
  │
  ▼
Redis Token Bucket Algorithm
```

---

## 5. High Availability & Failover

### Multi-AZ Deployment
```
Region: us-east-1
│
├─ AZ 1: us-east-1a
│  ├─ API Server 1
│  ├─ AI Worker 1
│  └─ PostgreSQL Primary
│
├─ AZ 2: us-east-1b
│  ├─ API Server 2
│  ├─ AI Worker 2
│  └─ PostgreSQL Standby
│
└─ AZ 3: us-east-1c
   ├─ API Server 3
   ├─ AI Worker 3
   └─ MongoDB Replica
```

### Database Failover
```
PostgreSQL Primary Fails
    │
    ▼
PgBouncer Health Check (5 sec interval)
    │
    ▼
Standby Promoted to Primary (30-60 sec)
    │
    ▼
Connection Pool Redirected
    │
    ▼
Application Continues (with ~30-60 sec downtime)
```

---

## 6. Security Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    CLIENT LAYER                         │
│  Certificate Pinning | HTTPS Only | App Signing       │
└────────────────────┬────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────┐
│          CLOUDFLARE SECURITY LAYER                      │
│  ┌──────────────────────────────────────────────────┐  │
│  │ DDoS Protection | WAF Rules | Rate Limiting      │  │
│  │ Bot Management | Geo-blocking | SSL/TLS 1.3     │  │
│  └──────────────────────────────────────────────────┘  │
└────────────────────┬────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────┐
│           AWS SECURITY LAYER                            │
│  ┌──────────────────────────────────────────────────┐  │
│  │ VPC | Security Groups | NACLs | VPC Endpoints   │  │
│  │ NLB with TLS Termination                        │  │
│  └──────────────────────────────────────────────────┘  │
└────────────────────┬────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────┐
│        APPLICATION SECURITY LAYER                       │
│  ┌──────────────────────────────────────────────────┐  │
│  │ JWT/OAuth2 | RBAC | Input Validation            │  │
│  │ CORS | CSRF Protection | Encryption at Rest     │  │
│  │ Secrets in AWS Secrets Manager                  │  │
│  └──────────────────────────────────────────────────┘  │
└────────────────────┬────────────────────────────────────┘
                     │
┌────────────────────▼────────────────────────────────────┐
│          DATABASE SECURITY LAYER                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │ Encryption at Rest | SSL/TLS for Connections    │  │
│  │ Network Isolation | IAM Database Auth           │  │
│  │ Automated Backups | Point-in-Time Recovery      │  │
│  └──────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────┘
```

---

## 7. Monitoring & Observability Stack

```
Application Metrics
    │
    ├─ CloudWatch Metrics
    │   └─ CPU, Memory, Network, Disk
    │
    ├─ Custom Metrics (via SDK)
    │   ├─ Request Latency
    │   ├─ Error Rates
    │   ├─ Queue Depth
    │   └─ AI Processing Time
    │
    ├─ Logs
    │   ├─ CloudWatch Logs (JSON format)
    │   ├─ Sent to Datadog/New Relic
    │   └─ Searchable by Request ID
    │
    └─ Traces (Distributed Tracing)
        └─ X-Ray / Jaeger
           ├─ End-to-end request flow
           ├─ Service dependencies
           └─ Performance bottlenecks
```

---

## 8. Cost Optimization Architecture

### Resource Allocation
```
On-Demand Instances (Peak Hours)
├─ API Servers: c6i.2xlarge (1-5 instances)
├─ AI Workers: g4dn.xlarge (1-20 instances)
└─ Bastion Hosts: t3.micro (1-2 instances)

Reserved Instances (Baseline)
├─ API Servers: c6i.xlarge × 2 (1-year commitment)
├─ Database: db.r6i.2xlarge × 2 (3-year commitment)
└─ Cache: cache.r6g.xlarge × 1

Spot Instances (AI Processing)
├─ g4dn.xlarge @ 60% on-demand price
├─ p3.2xlarge @ 50% on-demand price
└─ Fallback to on-demand if not available

Savings Plans
├─ Compute Savings Plan (20-35% discount)
├─ CloudFront commitment (50% discount for high usage)
└─ Data Transfer out (volume discounts)
```

### Monthly Cost Estimate (1M Active Users)
```
Compute
├─ API Servers: $2,000/month
├─ AI Processing: $8,000/month
├─ Database: $3,000/month
└─ Cache & Queue: $1,000/month

Data & Storage
├─ S3 Storage (1PB): $23,000/month
├─ S3 Transfer: $5,000/month
├─ CloudFront CDN: $8,000/month
└─ Backup & Archival: $2,000/month

Services
├─ RDS (PostgreSQL): $2,000/month
├─ MongoDB Atlas: $1,500/month
├─ Kafka/SQS: $500/month
├─ CloudWatch/Monitoring: $800/month
└─ Lambda & misc: $200/month

Network
├─ Data Transfer In: $0
├─ Data Transfer Out: $5,000/month
└─ Direct Connect: $500/month

Total: ~$62,500/month (~$0.06 per active user/month)
```

See [Cost Optimization Guide](./deployment/COST_OPTIMIZATION.md) for detailed analysis.

---

## References
- See [Microservices Design](./MICROSERVICES.md) for service details
- See [Database Schema](./DATABASE_SCHEMA.md) for data models
- See [AI Service Design](./AI_SERVICE.md) for AI architecture
