# Microservices Architecture & API Design

## Table of Contents
1. [Service Inventory](#service-inventory)
2. [Individual Service Designs](#individual-service-designs)
3. [API Gateway Design](#api-gateway-design)
4. [Inter-Service Communication](#inter-service-communication)
5. [Service Dependencies](#service-dependencies)

---

## Service Inventory

### Core Services (Spring Boot)

| Service | Port | Purpose | Instances | DB |
|---------|------|---------|-----------|-----|
| **Auth Service** | 8001 | Authentication & Authorization | 2-5 | PostgreSQL |
| **User Service** | 8002 | User profiles & management | 2-5 | PostgreSQL |
| **Try-On Service** | 8003 | Try-on processing & orchestration | 2-5 | PostgreSQL |
| **Payment Service** | 8004 | Billing & payments | 2-3 | PostgreSQL |
| **Recommendation Service** | 8005 | Product recommendations | 2-5 | MongoDB |
| **Admin Service** | 8006 | Admin operations & analytics | 1-3 | PostgreSQL |
| **API Gateway** | 8080 | Request routing & validation | 2-5 | - |

### AI Service (FastAPI)

| Service | Port | Purpose | Workers | GPU |
|---------|------|---------|---------|-----|
| **AI Worker** | 8000 | Image processing & inference | 1-20 | g4dn/p3 |

---

## Individual Service Designs

### 1. Auth Service (Port 8001)

```
Purpose: JWT token generation, OAuth integration, 2FA/MFA, session management

Endpoints:
POST   /auth/register          - User registration
POST   /auth/login             - Email/password login
POST   /auth/oauth/google      - Google OAuth callback
POST   /auth/oauth/apple       - Apple OAuth callback
POST   /auth/oauth/facebook    - Facebook OAuth callback
POST   /auth/refresh           - Refresh JWT token
POST   /auth/logout            - Revoke token
POST   /auth/2fa/enable        - Enable 2FA
POST   /auth/2fa/verify        - Verify 2FA code
GET    /auth/verify            - Verify token validity
POST   /auth/password/reset    - Password reset request
POST   /auth/password/confirm  - Confirm password reset

Database Tables:
- users
- oauth_tokens
- refresh_tokens
- 2fa_configs
- password_resets

JWT Token Structure:
{
  "sub": "user_id",
  "tenant_id": "tenant_id",
  "email": "user@example.com",
  "tier": "premium",
  "permissions": ["read:profile", "write:profile", "upload:image"],
  "iat": 1234567890,
  "exp": 1234571490,
  "iss": "auth-service",
  "aud": "api-gateway"
}

Dependencies:
- Redis (session store)
- PostgreSQL (user accounts)
- External: Google OAuth, Apple, Facebook

Security:
- Password: bcrypt + salt
- Rate limiting: 10 attempts / 15 minutes per IP
- 2FA: TOTP (Time-based One-Time Password)
- HTTPS only, Secure cookies
```

### 2. User Service (Port 8002)

```
Purpose: User profile management, subscription tracking, usage limits

Endpoints:
GET    /users/{id}                   - Get user profile
PUT    /users/{id}                   - Update profile
DELETE /users/{id}                   - Delete account (soft delete)
GET    /users/{id}/subscription      - Get subscription details
POST   /users/{id}/subscription      - Create/upgrade subscription
PUT    /users/{id}/subscription      - Update subscription
DELETE /users/{id}/subscription      - Cancel subscription
GET    /users/{id}/usage             - Get usage statistics
GET    /users/{id}/preferences       - Get user preferences
PUT    /users/{id}/preferences       - Update preferences
GET    /users/{id}/billing-history   - Billing transactions

Database Tables:
- user_profiles
- subscriptions
- usage_tracking
- user_preferences
- billing_history

Subscription Tiers:
┌─────────────┬──────────┬────────────┬──────────────┐
│ Tier        │ Price    │ Try-ons/mo │ Features     │
├─────────────┼──────────┼────────────┼──────────────┤
│ Free        │ $0       │ 5          │ Basic        │
│ Basic       │ $4.99    │ 50         │ History      │
│ Pro         │ $9.99    │ 500        │ Custom+Rec   │
│ Enterprise  │ Custom   │ Unlimited  │ All + API    │
└─────────────┴──────────┴────────────┴──────────────┘

Usage Tracking:
- Try-ons performed: count, last reset date
- Storage used: MB of images
- API calls: monthly quota
- Custom uploads: count

Dependencies:
- Auth Service (user validation)
- Payment Service (subscription sync)
- PostgreSQL (primary data)

Rate Limiting:
- 100 requests / minute per user
- Burst: 10 requests / second
```

### 3. Try-On Service (Port 8003)

```
Purpose: Virtual try-on orchestration, processing pipeline, job management

Endpoints:
POST   /tryon/process                   - Start try-on job
GET    /tryon/jobs/{id}                 - Get job status
GET    /tryon/history                   - List user's try-ons
DELETE /tryon/history/{id}              - Delete try-on result
GET    /tryon/results/{id}              - Get try-on image
POST   /tryon/results/{id}/share        - Share result
POST   /tryon/results/{id}/bookmark     - Save favorite try-on
GET    /tryon/bookmarks                 - List saved try-ons
POST   /tryon/clothing/upload           - Upload custom clothing
GET    /tryon/clothing/catalog          - Get catalog items
POST   /tryon/compare                   - Compare multiple try-ons

Processing Pipeline:
1. Validate user subscription quota
2. Upload image to S3
3. Create job record in MongoDB
4. Publish to Kafka queue
5. AI service picks up job
6. Return job ID immediately (async)
7. WebSocket notification when complete

Job Status Tracking:
- pending (queued)
- processing (in progress)
- completed (success)
- failed (error)
- cancelled (user cancelled)

Database Tables (MongoDB):
- tryon_jobs
- tryon_results
- clothing_catalog
- user_uploads

Returned JSON Structure:
{
  "job_id": "uuid",
  "status": "processing",
  "user_id": "uuid",
  "input_image": "s3://bucket/user-id/uuid.jpg",
  "clothing_item": {
    "id": "uuid",
    "name": "Blue Shirt",
    "category": "shirt",
    "image": "s3://bucket/catalog/item-id.jpg"
  },
  "result": {
    "image_url": "s3://bucket/results/result-id.jpg",
    "mask": "s3://bucket/results/result-id-mask.png",
    "processing_time": 8.5,
    "confidence": 0.94
  },
  "created_at": "2026-05-03T10:30:00Z",
  "completed_at": "2026-05-03T10:30:08Z"
}

Dependencies:
- Auth Service (user validation)
- User Service (quota checking)
- Payment Service (usage billing)
- AI Service (processing)
- Kafka/Redis (job queue)

Rate Limiting:
- 5 concurrent processing per user (free tier)
- 50 concurrent processing per user (pro tier)
- 10 jobs/minute per user
```

### 4. Payment Service (Port 8004)

```
Purpose: Razorpay integration, subscription management, invoicing, refunds

Endpoints:
POST   /payments/create-order          - Create Razorpay order
POST   /payments/verify                - Verify payment
GET    /payments/orders/{id}           - Get payment details
POST   /payments/refund                - Initiate refund
GET    /payments/invoices              - List invoices
GET    /payments/invoices/{id}         - Download invoice
POST   /payments/subscription          - Create subscription
PUT    /payments/subscription/{id}     - Update subscription
DELETE /payments/subscription/{id}     - Cancel subscription
GET    /payments/webhook/razorpay      - Webhook receiver

Razorpay Integration:
- API Key stored in AWS Secrets Manager
- Webhook signature verification
- Idempotent operations (via order_id)

Webhook Events Handled:
- payment.authorized
- payment.failed
- payment.captured
- subscription.activated
- subscription.halted
- subscription.cancelled

Refund Policy:
- 7 days full refund
- 30 days refund minus usage fees
- Prorated refunds for cancellations

Database Tables:
- payments
- subscriptions
- invoices
- refunds

Returned JSON:
{
  "order_id": "order_123",
  "amount": 999,
  "currency": "INR",
  "status": "created",
  "razorpay_order_id": "order_xxx",
  "payment_url": "https://checkout.razorpay.com/...",
  "expires_at": "2026-05-03T11:30:00Z"
}

Security:
- PCI compliance via Razorpay
- Encrypted payment data
- No direct credit card handling
- Webhook signature verification with secret

Dependencies:
- External: Razorpay API
- PostgreSQL (transactions)
- User Service (user data)
- Email Service (invoices)

Rate Limiting:
- 10 payment attempts per 24 hours per user
- 1 refund per 24 hours per user
```

### 5. Recommendation Service (Port 8005)

```
Purpose: Product recommendations using CLIP embeddings, similarity search

Endpoints:
POST   /recommendations/generate       - Get recommendations
GET    /recommendations/trending       - Trending items
GET    /recommendations/similar        - Similar products
GET    /recommendations/personalized   - Personalized recommendations
POST   /recommendations/feedback       - User feedback on recommendations
GET    /embeddings/{item_id}           - Get item embedding

Recommendation Algorithm:
1. Generate CLIP embedding from try-on image
2. Store in Milvus vector DB
3. Search for similar clothing embeddings
4. Fetch from external APIs (Flipkart, Myntra, Ajio)
5. Rank by similarity + user rating + stock availability
6. Cache results for 1 hour

CLIP Embedding:
- 512-dim vector
- Pre-trained ViT-B/32 model
- Normalized to unit length
- Updated every try-on

External API Integration:
┌────────────┬──────────────┬─────────────┐
│ Platform   │ API Type     │ Commission  │
├────────────┼──────────────┼─────────────┤
│ Flipkart   │ Affiliate    │ 4-6%        │
│ Myntra     │ Affiliate    │ 2-4%        │
│ Ajio       │ Affiliate    │ 3-5%        │
└────────────┴──────────────┴─────────────┘

Fallback Strategy:
If API fails → Use scraped data (Selenium/Puppeteer)
If scraping fails → Return trending items

Database:
- MongoDB: recommendations, user_feedback
- Milvus: CLIP embeddings
- Redis: cache (1 hour TTL)

Returned Recommendations:
{
  "query_embedding_id": "uuid",
  "similarity_score": 0.92,
  "recommendations": [
    {
      "rank": 1,
      "product_id": "flipkart_sku",
      "name": "Blue Denim Shirt",
      "image": "https://images-na.ssl-images.jpg",
      "price": 1299,
      "platform": "flipkart",
      "affiliate_link": "https://affiliate.flipkart.com/...",
      "similarity": 0.92,
      "in_stock": true,
      "rating": 4.5,
      "reviews": 245
    },
    // More recommendations...
  ],
  "personalization_score": 0.85
}

Dependencies:
- AI Service (embedding generation)
- MongoDB (storage)
- Milvus (vector search)
- External APIs (product data)

Rate Limiting:
- 20 recommendations per minute
- 100 searches per day per user (free)
- Unlimited (premium)
```

### 6. Admin Service (Port 8006)

```
Purpose: Admin dashboard, analytics, content moderation, user management

Endpoints:
GET    /admin/analytics/dashboard      - Dashboard metrics
GET    /admin/analytics/users          - User statistics
GET    /admin/analytics/revenue        - Revenue analytics
GET    /admin/analytics/performance    - System performance
POST   /admin/content/moderate         - Flag content
GET    /admin/content/flagged          - List flagged content
DELETE /admin/content/{id}             - Remove content
GET    /admin/users                    - List users
PUT    /admin/users/{id}               - Edit user
DELETE /admin/users/{id}               - Ban/suspend user
GET    /admin/subscriptions            - Subscription analytics
POST   /admin/promotions               - Create promo code
GET    /admin/audit-logs               - Audit trail
POST   /admin/notifications            - Send notifications

Analytics Tracked:
- Daily active users (DAU)
- Monthly active users (MAU)
- Try-on volume per day
- Revenue per day/month
- Churn rate
- LTV (Lifetime Value)
- Error rates per service
- API latency percentiles
- GPU utilization
- Storage usage

Database:
- PostgreSQL: analytics, audit logs
- MongoDB: detailed events
- CloudWatch: metrics

Dashboard Widgets:
┌─────────────────────────────────────┐
│ Revenue     │ Users Active Today    │
│ $45,200     │ 12,450                │
├─────────────────────────────────────┤
│ Try-Ons     │ Churn Rate            │
│ 54,230      │ 2.1%                  │
├─────────────────────────────────────┤
│ GPU Usage   │ API Errors            │
│ 78%         │ 0.02%                 │
├─────────────────────────────────────┤
│ Avg Latency │ Pending Queue         │
│ 1.2s        │ 245 jobs              │
└─────────────────────────────────────┘

Moderation:
- Automated flagging (NSFW detection)
- Manual review queue
- User appeals process
- Content removal with user notification

Access Control (RBAC):
- Super Admin (all access)
- Admin (limited access)
- Analyst (read-only analytics)
- Moderator (content moderation)

Dependencies:
- Auth Service (admin verification)
- PostgreSQL (analytics)
- MongoDB (event logs)
- CloudWatch (metrics)

Rate Limiting:
- Unlimited for admins
- Log all admin actions
```

### 7. API Gateway (Port 8080)

```
Purpose: Central request routing, authentication, rate limiting, logging

Architecture:
┌─────────────┐
│  Client     │
└──────┬──────┘
       │ HTTPS
┌──────▼────────────────────────────────────┐
│        API GATEWAY (Spring Cloud)         │
├────────────────────────────────────────────┤
│ 1. SSL/TLS Termination                     │
│ 2. Authentication (JWT Validation)        │
│ 3. Rate Limiting (Redis Token Bucket)     │
│ 4. Request Validation                     │
│ 5. Logging & Monitoring                   │
│ 6. Circuit Breaker                        │
│ 7. Retry Logic                            │
│ 8. CORS Handling                          │
│ 9. Request ID Injection                   │
│ 10. Response Transformation                │
└──────┬────────────────────────────────────┘
       │
       ├──> Auth Service (8001)
       ├──> User Service (8002)
       ├──> Try-On Service (8003)
       ├──> Payment Service (8004)
       ├──> Recommendation Service (8005)
       └──> Admin Service (8006)

Key Features:
- Service discovery (Spring Cloud Consul/Eureka)
- Load balancing (Round-robin, least connections)
- Circuit breaker (Hystrix/Resilience4j)
  - Open: fail fast
  - Half-open: test recovery
  - Closed: normal operation
- Retry with exponential backoff
- Request timeout: 30 seconds
- Connection pooling

Rate Limiting Strategy:
Tier 1 (Per IP): 1000 requests/minute
Tier 2 (Per User): 100 requests/minute
Tier 3 (Per Endpoint):
  - Auth: 10 req/sec
  - Try-On: 5 req/sec
  - Payment: 2 req/sec
  - Recommendation: 20 req/sec

Request Header Injection:
X-Request-ID: unique-id
X-Tenant-ID: tenant-id
X-User-ID: user-id
X-Forwarded-For: client-ip
X-Processing-Time: milliseconds

Response Headers:
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: timestamp
X-Response-Time: 1234ms
Cache-Control: max-age=300
```

---

## API Gateway Design

### Request/Response Pipeline

```
Incoming Request
    │
    ▼
Cloudflare Edge (cache, DDoS)
    │
    ▼
AWS ALB (SSL termination)
    │
    ▼
API Gateway Service
    │
    ├─► Validate HTTPS
    ├─► Extract JWT Token
    ├─► Verify Token Signature
    ├─► Check Token Expiry
    ├─► Extract User ID & Tenant ID
    ├─► Apply Rate Limit
    ├─► Validate Request Body
    ├─► Add X-Request-ID
    └─► Log Request
    │
    ▼
Service Discovery
    │
    ├─ Service Registry (Consul/Eureka)
    └─ Select healthy instance
    │
    ▼
Service Invocation
    │
    ├─ Connection Pooling
    ├─ Circuit Breaker Check
    ├─ Set Timeout (30s)
    └─ Add Request ID
    │
    ▼
Service Response / Timeout / Error
    │
    ├─ Success (200-299)
    │   └─ Transform response
    │
    ├─ Client Error (400-499)
    │   └─ Return error
    │
    ├─ Server Error (500+)
    │   ├─ Retry logic
    │   ├─ Circuit breaker open?
    │   └─ Return error
    │
    ▼
Response Transformation
    │
    ├─ Add response headers
    ├─ Set cache headers
    ├─ Add CORS headers
    └─ Log response
    │
    ▼
Client Response
```

### Error Handling Strategy

```
Error Handling in API Gateway
│
├─ Validation Errors (400)
│  {
│    "error": "ValidationException",
│    "message": "Invalid email format",
│    "field": "email",
│    "timestamp": "2026-05-03T10:30:00Z"
│  }
│
├─ Authentication Errors (401)
│  {
│    "error": "UnauthorizedException",
│    "message": "Invalid or expired token",
│    "timestamp": "2026-05-03T10:30:00Z"
│  }
│
├─ Authorization Errors (403)
│  {
│    "error": "ForbiddenException",
│    "message": "User lacks permission",
│    "timestamp": "2026-05-03T10:30:00Z"
│  }
│
├─ Rate Limit Errors (429)
│  {
│    "error": "RateLimitException",
│    "message": "Rate limit exceeded",
│    "retry_after": 60,
│    "timestamp": "2026-05-03T10:30:00Z"
│  }
│
├─ Service Unavailable (503)
│  {
│    "error": "ServiceUnavailableException",
│    "message": "Service is temporarily down",
│    "retry_after": 30,
│    "timestamp": "2026-05-03T10:30:00Z"
│  }
│
└─ Internal Server Error (500)
   {
     "error": "InternalServerException",
     "message": "An unexpected error occurred",
     "request_id": "req-uuid",
     "timestamp": "2026-05-03T10:30:00Z"
   }
```

---

## Inter-Service Communication

### Synchronous (REST/gRPC)

```
API Gateway → Auth Service
    │ Verify JWT
    ▼
API Gateway → User Service
    │ Get user profile
    ▼
User Service → Payment Service (sync)
    │ Check subscription status
    ▼
Return user profile with subscription
```

### Asynchronous (Kafka/SQS)

```
Try-On Service
    │
    ├─ Publish to Kafka: "tryon.job.created"
    │  {
    │    "job_id": "uuid",
    │    "user_id": "uuid",
    │    "image_url": "s3://bucket/image.jpg",
    │    "clothing_item_id": "uuid",
    │    "priority": "normal"
    │  }
    │
    ▼
AI Worker Service
    │
    ├─ Consume event
    ├─ Process image
    └─ Publish result: "tryon.job.completed"
       {
         "job_id": "uuid",
         "status": "completed",
         "result_url": "s3://bucket/result.jpg",
         "processing_time": 8.5
       }
    │
    ▼
Try-On Service
    │
    ├─ Update job status
    └─ WebSocket notification to user
```

### Service Mesh (Istio)

```
Benefits:
- Automatic retry logic
- Circuit breaking
- Load balancing
- Distributed tracing
- mTLS encryption
- Traffic management

Configuration:
apiVersion: networking.istio.io/v1beta1
kind: VirtualService
metadata:
  name: auth-service
spec:
  hosts:
  - auth-service
  http:
  - match:
    - uri:
        prefix: "/auth/verify"
    route:
    - destination:
        host: auth-service
        port:
          number: 8001
    timeout: 5s
    retries:
      attempts: 3
      perTryTimeout: 2s
```

---

## Service Dependencies

### Dependency Graph

```
API Gateway
    │
    ├─► Auth Service
    │   └─► PostgreSQL
    │   └─► Redis
    │   └─► External OAuth
    │
    ├─► User Service
    │   ├─► Auth Service
    │   ├─► PostgreSQL
    │   └─► Payment Service
    │
    ├─► Try-On Service
    │   ├─► Auth Service
    │   ├─► User Service
    │   ├─► PostgreSQL
    │   ├─► MongoDB
    │   ├─► Kafka
    │   ├─► Redis (job queue)
    │   ├─► S3
    │   └─► AI Service
    │
    ├─► Payment Service
    │   ├─► Auth Service
    │   ├─► User Service
    │   ├─► PostgreSQL
    │   └─► External Razorpay
    │
    ├─► Recommendation Service
    │   ├─► Auth Service
    │   ├─► MongoDB
    │   ├─► Milvus (vector DB)
    │   ├─► Redis (cache)
    │   └─► External APIs (Flipkart, Myntra, Ajio)
    │
    └─► Admin Service
        ├─► Auth Service
        ├─► PostgreSQL
        ├─► MongoDB
        ├─► CloudWatch
        └─► All other services (read-only)

AI Service
    └─► MongoDB
    └─► S3
    └─► Milvus
    └─► Redis
    └─► Kafka (job queue)
```

### Deployment Order

```
1. PostgreSQL (primary DB)
2. MongoDB (NoSQL DB)
3. Redis (cache & queue)
4. Milvus (vector DB)
5. Kafka (message queue)
6. Auth Service
7. Payment Service (depends on Razorpay API key)
8. User Service
9. Recommendation Service
10. Try-On Service
11. AI Service
12. Admin Service
13. API Gateway
```

---

## Spring Boot Configuration

### application.yml Template

```yaml
spring:
  application:
    name: auth-service
  profiles:
    active: ${PROFILE:dev}
  
  datasource:
    url: jdbc:postgresql://${DB_HOST}:5432/${DB_NAME}
    username: ${DB_USER}
    password: ${DB_PASSWORD}
    hikari:
      maximum-pool-size: 20
      minimum-idle: 5
      connection-timeout: 20000
  
  jpa:
    hibernate:
      ddl-auto: validate
    properties:
      hibernate:
        format_sql: true
        dialect: org.hibernate.dialect.PostgreSQL15Dialect
  
  redis:
    host: ${REDIS_HOST}
    port: 6379
    password: ${REDIS_PASSWORD}
    database: 0
    timeout: 60000ms
  
  kafka:
    bootstrap-servers: ${KAFKA_BROKER}
    producer:
      value-serializer: org.springframework.kafka.support.serializer.JsonSerializer
    consumer:
      value-deserializer: org.springframework.kafka.support.serializer.JsonDeserializer
      group-id: auth-service-group

management:
  endpoints:
    web:
      exposure:
        include: health,metrics,prometheus
  metrics:
    export:
      cloudwatch:
        enabled: true

logging:
  level:
    root: INFO
    com.yourdomain: DEBUG
  pattern:
    console: "%d{yyyy-MM-dd HH:mm:ss} - %logger{36} - %msg%n"
    file: "%d{yyyy-MM-dd HH:mm:ss} [%thread] %-5level %logger{36} - %msg%n"
  file:
    name: logs/service.log
    max-size: 10MB
    max-history: 10

server:
  servlet:
    context-path: /
  port: 8001
  tomcat:
    threads:
      max: 200
      min-spare: 10
```

---

See [Database Schema](./DATABASE_SCHEMA.md) for data models and [API Documentation](./API_DOCS.md) for complete endpoint specifications.
