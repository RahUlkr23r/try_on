# Database Schema & Data Models

## Overview

**Primary Database**: PostgreSQL 15+ (Relational data)
**Secondary Database**: MongoDB 7.0+ (Document data, logs, analytics)
**Vector Database**: Milvus (CLIP embeddings for recommendations)
**Cache**: Redis 7.0+ (Session, queues, temporary data)

---

## PostgreSQL Schema

### 1. Users & Authentication

```sql
-- Users table
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  username VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  first_name VARCHAR(100),
  last_name VARCHAR(100),
  phone VARCHAR(20),
  country_code VARCHAR(3),
  profile_image_url VARCHAR(500),
  bio TEXT,
  gender VARCHAR(20),
  date_of_birth DATE,
  is_active BOOLEAN DEFAULT TRUE,
  email_verified BOOLEAN DEFAULT FALSE,
  phone_verified BOOLEAN DEFAULT FALSE,
  is_admin BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  INDEX idx_tenant_email (tenant_id, email),
  INDEX idx_active (is_active),
  INDEX idx_created (created_at DESC)
);

-- Tenants (for multi-tenancy)
CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(100) NOT NULL UNIQUE,
  description TEXT,
  logo_url VARCHAR(500),
  website_url VARCHAR(500),
  is_active BOOLEAN DEFAULT TRUE,
  storage_quota_gb INT DEFAULT 100,
  storage_used_gb DECIMAL(10,2) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP,
  INDEX idx_active (is_active)
);

-- OAuth tokens
CREATE TABLE oauth_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  provider VARCHAR(50) NOT NULL, -- 'google', 'apple', 'facebook'
  provider_user_id VARCHAR(255) NOT NULL,
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  id_token TEXT,
  token_type VARCHAR(50),
  expires_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE(provider, provider_user_id),
  INDEX idx_user (user_id)
);

-- JWT refresh tokens
CREATE TABLE refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  token_hash VARCHAR(255) NOT NULL UNIQUE,
  expires_at TIMESTAMP NOT NULL,
  revoked_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user (user_id),
  INDEX idx_expiry (expires_at)
);

-- 2FA configurations
CREATE TABLE two_fa_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  is_enabled BOOLEAN DEFAULT FALSE,
  secret_key VARCHAR(32) NOT NULL,
  backup_codes TEXT[], -- Encrypted JSON array
  verified_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Password resets
CREATE TABLE password_resets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  token_hash VARCHAR(255) NOT NULL UNIQUE,
  expires_at TIMESTAMP NOT NULL,
  used_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_expires (expires_at),
  INDEX idx_used (used_at)
);
```

### 2. Subscriptions & Payments

```sql
-- Subscription plans
CREATE TABLE subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(50) NOT NULL UNIQUE,
  description TEXT,
  price_inr DECIMAL(10,2) NOT NULL,
  price_usd DECIMAL(10,2) NOT NULL,
  billing_period VARCHAR(20), -- 'monthly', 'yearly', 'lifetime'
  try_ons_per_month INT NOT NULL,
  storage_gb INT NOT NULL,
  api_calls_per_month INT NOT NULL,
  custom_uploads BOOLEAN DEFAULT FALSE,
  recommendations BOOLEAN DEFAULT FALSE,
  affiliate_commission_percent DECIMAL(5,2),
  is_active BOOLEAN DEFAULT TRUE,
  display_order INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  INDEX idx_active (is_active)
);

-- User subscriptions
CREATE TABLE user_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  plan_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  status VARCHAR(50) DEFAULT 'active', -- 'active', 'cancelled', 'suspended', 'expired'
  razorpay_subscription_id VARCHAR(255),
  razorpay_plan_id VARCHAR(255),
  started_at TIMESTAMP NOT NULL,
  renewal_date TIMESTAMP,
  cancelled_at TIMESTAMP,
  auto_renew BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (plan_id) REFERENCES subscription_plans(id),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  UNIQUE(user_id, tenant_id),
  INDEX idx_status (status),
  INDEX idx_renewal (renewal_date)
);

-- Usage tracking
CREATE TABLE usage_tracking (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  try_ons_used INT DEFAULT 0,
  try_ons_limit INT NOT NULL,
  storage_used_mb DECIMAL(10,2) DEFAULT 0,
  storage_limit_mb DECIMAL(10,2) NOT NULL,
  api_calls_used INT DEFAULT 0,
  api_calls_limit INT NOT NULL,
  custom_uploads_used INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  UNIQUE(user_id, period_start),
  INDEX idx_period (period_start, period_end)
);

-- Payments
CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  razorpay_order_id VARCHAR(255) NOT NULL UNIQUE,
  razorpay_payment_id VARCHAR(255),
  amount_paise BIGINT NOT NULL, -- Amount in paise (1/100 INR)
  currency VARCHAR(10) DEFAULT 'INR',
  status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'captured', 'failed', 'refunded'
  payment_method VARCHAR(50), -- 'card', 'upi', 'wallet', etc
  receipt_number VARCHAR(100),
  notes JSONB, -- JSON notes from Razorpay
  error_message TEXT,
  captured_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  INDEX idx_status (status),
  INDEX idx_user (user_id),
  INDEX idx_captured (captured_at)
);

-- Invoices
CREATE TABLE invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  payment_id UUID,
  subscription_id UUID,
  invoice_number VARCHAR(50) NOT NULL UNIQUE,
  amount_inr DECIMAL(10,2) NOT NULL,
  tax_amount DECIMAL(10,2) DEFAULT 0,
  total_amount DECIMAL(10,2) NOT NULL,
  status VARCHAR(50) DEFAULT 'issued', -- 'issued', 'paid', 'cancelled'
  issue_date DATE NOT NULL,
  due_date DATE,
  paid_date DATE,
  pdf_url VARCHAR(500),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (payment_id) REFERENCES payments(id),
  FOREIGN KEY (subscription_id) REFERENCES user_subscriptions(id),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  INDEX idx_user (user_id),
  INDEX idx_status (status)
);

-- Refunds
CREATE TABLE refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL,
  user_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  razorpay_refund_id VARCHAR(255) UNIQUE,
  amount_paise BIGINT NOT NULL,
  reason VARCHAR(255),
  status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'processed', 'failed'
  notes JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (payment_id) REFERENCES payments(id),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  INDEX idx_status (status)
);

-- Promotions & coupons
CREATE TABLE promotions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  code VARCHAR(50) NOT NULL UNIQUE,
  description TEXT,
  discount_type VARCHAR(20), -- 'percentage', 'fixed'
  discount_value DECIMAL(10,2) NOT NULL,
  max_discount_amount DECIMAL(10,2),
  usage_limit INT,
  usage_count INT DEFAULT 0,
  valid_from TIMESTAMP NOT NULL,
  valid_until TIMESTAMP NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  INDEX idx_code (code),
  INDEX idx_active (is_active),
  INDEX idx_valid (valid_from, valid_until)
);
```

### 3. Try-On & Clothing

```sql
-- Clothing catalog
CREATE TABLE clothing_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  category VARCHAR(50) NOT NULL, -- 'shirt', 'pants', 'dress', etc
  subcategory VARCHAR(50),
  brand VARCHAR(100),
  color VARCHAR(50),
  size VARCHAR(20),
  image_url VARCHAR(500) NOT NULL,
  thumbnail_url VARCHAR(500),
  mask_url VARCHAR(500), -- Pre-computed segmentation mask
  embedding_id BIGINT, -- Milvus vector ID
  metadata JSONB, -- Additional attributes
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  INDEX idx_category (category),
  INDEX idx_brand (brand),
  INDEX idx_active (is_active)
);

-- User uploaded clothing
CREATE TABLE user_clothing (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  name VARCHAR(255),
  category VARCHAR(50) NOT NULL,
  image_url VARCHAR(500) NOT NULL,
  mask_url VARCHAR(500),
  embedding_id BIGINT,
  metadata JSONB,
  is_public BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  INDEX idx_user (user_id),
  INDEX idx_public (is_public)
);

-- User photos
CREATE TABLE user_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  title VARCHAR(255),
  image_url VARCHAR(500) NOT NULL,
  thumbnail_url VARCHAR(500),
  height INT,
  width INT,
  pose_landmarks JSONB, -- MediaPipe landmarks
  human_mask_url VARCHAR(500), -- Segmentation mask
  is_default BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  INDEX idx_user (user_id),
  INDEX idx_default (is_default)
);
```

### 4. Settings & Configuration

```sql
-- User preferences
CREATE TABLE user_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  tenant_id UUID NOT NULL,
  theme VARCHAR(20) DEFAULT 'light', -- 'light', 'dark', 'auto'
  language VARCHAR(10) DEFAULT 'en',
  notifications_enabled BOOLEAN DEFAULT TRUE,
  email_on_try_on_complete BOOLEAN DEFAULT TRUE,
  email_on_recommendations BOOLEAN DEFAULT FALSE,
  email_on_promotions BOOLEAN DEFAULT TRUE,
  push_notifications_enabled BOOLEAN DEFAULT TRUE,
  allow_analytics BOOLEAN DEFAULT TRUE,
  allow_marketing BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);

-- Settings
CREATE TABLE settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  key VARCHAR(255) NOT NULL,
  value JSONB NOT NULL,
  description TEXT,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_by UUID,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  FOREIGN KEY (updated_by) REFERENCES users(id),
  UNIQUE(tenant_id, key)
);
```

### 5. Audit & Logging

```sql
-- Audit logs
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  user_id UUID,
  action VARCHAR(255) NOT NULL,
  resource_type VARCHAR(100),
  resource_id UUID,
  old_values JSONB,
  new_values JSONB,
  ip_address INET,
  user_agent TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_tenant (tenant_id),
  INDEX idx_user (user_id),
  INDEX idx_created (created_at DESC),
  INDEX idx_resource (resource_type, resource_id)
);
```

---

## MongoDB Collections

### 1. Try-On Data

```javascript
// tryon_jobs collection
db.createCollection("tryon_jobs", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["_id", "user_id", "tenant_id", "status", "created_at"],
      properties: {
        _id: { bsonType: "objectId" },
        job_id: { bsonType: "string", description: "UUID for external reference" },
        user_id: { bsonType: "string", description: "UUID" },
        tenant_id: { bsonType: "string", description: "UUID" },
        status: { 
          enum: ["pending", "processing", "completed", "failed", "cancelled"],
          description: "Job status"
        },
        input: {
          bsonType: "object",
          properties: {
            image_url: { bsonType: "string" },
            image_s3_key: { bsonType: "string" },
            clothing_item_id: { bsonType: "string", description: "UUID or catalog ID" },
            clothing_image_url: { bsonType: "string" }
          }
        },
        processing: {
          bsonType: "object",
          properties: {
            segmentation_mask: { bsonType: "string", description: "S3 URL" },
            pose_landmarks: {
              bsonType: "array",
              items: {
                bsonType: "object",
                properties: {
                  x: { bsonType: "double" },
                  y: { bsonType: "double" },
                  z: { bsonType: "double" },
                  visibility: { bsonType: "double" }
                }
              }
            },
            cloth_warping: {
              bsonType: "object",
              properties: {
                model: { bsonType: "string", description: "e.g., 'VITON-HD'" },
                parameters: { bsonType: "object" }
              }
            },
            processing_time_ms: { bsonType: "int" },
            gpu_used: { bsonType: "string", description: "Instance ID" }
          }
        },
        result: {
          bsonType: "object",
          properties: {
            image_url: { bsonType: "string", description: "S3 URL of result" },
            thumbnail_url: { bsonType: "string" },
            mask_url: { bsonType: "string", description: "Try-on area mask" },
            confidence: { bsonType: "double", minimum: 0, maximum: 1 },
            quality_score: { bsonType: "double", minimum: 0, maximum: 100 }
          }
        },
        error: {
          bsonType: "object",
          properties: {
            code: { bsonType: "string" },
            message: { bsonType: "string" },
            traceback: { bsonType: "string" }
          }
        },
        metadata: { bsonType: "object" },
        created_at: { bsonType: "date" },
        started_at: { bsonType: "date" },
        completed_at: { bsonType: "date" },
        expires_at: { bsonType: "date", description: "TTL for old jobs" }
      }
    }
  }
});

// Create TTL index to auto-delete old jobs after 30 days
db.tryon_jobs.createIndex(
  { "created_at": 1 },
  { "expireAfterSeconds": 2592000 }
);

// Performance indexes
db.tryon_jobs.createIndex({ "user_id": 1, "created_at": -1 });
db.tryon_jobs.createIndex({ "status": 1, "created_at": -1 });
db.tryon_jobs.createIndex({ "tenant_id": 1, "created_at": -1 });
```

### 2. Recommendation Data

```javascript
// recommendations collection
db.createCollection("recommendations", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["_id", "user_id", "tenant_id", "created_at"],
      properties: {
        _id: { bsonType: "objectId" },
        user_id: { bsonType: "string" },
        tenant_id: { bsonType: "string" },
        query_embedding_id: { bsonType: "long", description: "Milvus vector ID" },
        clothing_item_id: { bsonType: "string" },
        similarity_score: { bsonType: "double", minimum: 0, maximum: 1 },
        recommendation_source: { 
          enum: ["flipkart", "myntra", "ajio", "catalog"],
          description: "Source platform"
        },
        product: {
          bsonType: "object",
          properties: {
            name: { bsonType: "string" },
            price: { bsonType: "double" },
            image_url: { bsonType: "string" },
            affiliate_link: { bsonType: "string" },
            sku: { bsonType: "string" },
            in_stock: { bsonType: "bool" },
            rating: { bsonType: "double" },
            reviews_count: { bsonType: "int" }
          }
        },
        user_feedback: {
          bsonType: "object",
          properties: {
            liked: { bsonType: "bool" },
            purchased: { bsonType: "bool" },
            clicked: { bsonType: "bool" }
          }
        },
        created_at: { bsonType: "date" },
        clicked_at: { bsonType: "date" }
      }
    }
  }
});

db.recommendations.createIndex({ "user_id": 1, "created_at": -1 });
db.recommendations.createIndex({ "similarity_score": -1 });
```

### 3. Analytics Events

```javascript
// events collection
db.createCollection("events", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["_id", "user_id", "tenant_id", "event_type", "created_at"],
      properties: {
        _id: { bsonType: "objectId" },
        user_id: { bsonType: "string" },
        tenant_id: { bsonType: "string" },
        event_type: { 
          enum: ["app_open", "tryon_started", "tryon_completed", "product_clicked", 
                 "product_purchased", "subscription_upgraded", "error_occurred"],
          description: "Type of event"
        },
        event_properties: { bsonType: "object" },
        session_id: { bsonType: "string" },
        device_info: {
          bsonType: "object",
          properties: {
            os: { bsonType: "string" },
            os_version: { bsonType: "string" },
            device_model: { bsonType: "string" },
            app_version: { bsonType: "string" }
          }
        },
        created_at: { bsonType: "date" }
      }
    }
  }
});

db.events.createIndex({ "user_id": 1, "created_at": -1 });
db.events.createIndex({ "event_type": 1, "created_at": -1 });
db.events.createIndex(
  { "created_at": 1 },
  { "expireAfterSeconds": 7776000 } // 90 days TTL
);
```

---

## Milvus Vector Database

```python
# CLIP Embedding Storage (Milvus)

from pymilvus import Collection, FieldSchema, CollectionSchema, DataType

# Define schema
fields = [
    FieldSchema(
        name="id",
        dtype=DataType.INT64,
        description="unique id",
        is_primary=True,
        auto_id=True
    ),
    FieldSchema(
        name="item_id",
        dtype=DataType.VARCHAR,
        max_length=255,
        description="UUID of clothing item"
    ),
    FieldSchema(
        name="embedding",
        dtype=DataType.FLOAT_VECTOR,
        dim=512,  # CLIP embedding dimension
        description="CLIP text+image embedding"
    ),
    FieldSchema(
        name="item_type",
        dtype=DataType.VARCHAR,
        max_length=50,
        description="'catalog', 'user_uploaded', 'tryon_result'"
    ),
    FieldSchema(
        name="metadata",
        dtype=DataType.JSON,
        description="Metadata as JSON"
    ),
    FieldSchema(
        name="created_at",
        dtype=DataType.INT64,
        description="Unix timestamp"
    )
]

schema = CollectionSchema(fields, "CLIP embeddings for recommendations")

# Create collection
collection = Collection("clip_embeddings", schema)

# Create index
index_params = {
    "metric_type": "COSINE",
    "index_type": "HNSW",
    "params": {"M": 30, "efConstruction": 360, "ef": 360}
}
collection.create_index("embedding", index_params)

# Collections needed:
# 1. clip_embeddings - Product embeddings
# 2. user_embedding_cache - Cache of user search queries
```

---

## Redis Key Structure

```
# Session management
session:{session_id} → User session data (TTL: 7 days)
  {
    "user_id": "uuid",
    "tenant_id": "uuid",
    "ip_address": "x.x.x.x",
    "user_agent": "...",
    "created_at": timestamp,
    "last_activity": timestamp
  }

# Rate limiting (Token bucket)
ratelimit:{user_id}:{endpoint} → Count (TTL: 60s)
ratelimit:global:{ip} → Count (TTL: 60s)

# Job queue
tryon:queue:pending → List of job IDs (priority queue)
tryon:queue:processing:{worker_id} → Current job ID

# Cache
cache:catalog:items → Serialized catalog items (TTL: 1 hour)
cache:recommendations:{user_id} → Recommendations (TTL: 1 hour)
cache:user_profile:{user_id} → User profile (TTL: 30 minutes)

# Locks (Distributed locking)
lock:user:{user_id}:subscription → Lock (TTL: 30s)
lock:payment:{order_id} → Lock (TTL: 5 minutes)

# WebSocket connections
ws:user:{user_id}:connections → Set of connection IDs
```

---

## Database Indexes Strategy

### PostgreSQL Indexes
```sql
-- User lookups
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_username ON users(username);
CREATE INDEX idx_users_tenant_id ON users(tenant_id);

-- Subscription queries
CREATE INDEX idx_subscriptions_user ON user_subscriptions(user_id);
CREATE INDEX idx_subscriptions_status ON user_subscriptions(status, renewal_date);

-- Payment queries
CREATE INDEX idx_payments_user ON payments(user_id);
CREATE INDEX idx_payments_status ON payments(status, created_at DESC);

-- Audit logs
CREATE INDEX idx_audit_tenant ON audit_logs(tenant_id, created_at DESC);
CREATE INDEX idx_audit_user ON audit_logs(user_id, created_at DESC);

-- Usage tracking
CREATE INDEX idx_usage_user_period ON usage_tracking(user_id, period_start DESC);
```

### MongoDB Indexes
```javascript
// Tryon jobs
db.tryon_jobs.createIndex({ "user_id": 1, "created_at": -1 });
db.tryon_jobs.createIndex({ "status": 1, "created_at": -1 });
db.tryon_jobs.createIndex({ "tenant_id": 1 });

// Events
db.events.createIndex({ "user_id": 1, "created_at": -1 });
db.events.createIndex({ "event_type": 1, "created_at": -1 });

// TTL indexes
db.tryon_jobs.createIndex(
  { "created_at": 1 },
  { "expireAfterSeconds": 2592000 } // 30 days
);
db.events.createIndex(
  { "created_at": 1 },
  { "expireAfterSeconds": 7776000 } // 90 days
);
```

---

## Data Retention Policy

| Data Type | Retention | Archive | Notes |
|-----------|-----------|---------|-------|
| User Accounts | Indefinite | No | Active users retained |
| Try-On Jobs | 30 days | 90 days S3 | Results available 30 days |
| Events/Logs | 90 days | 1 year S3 Glacier | Compliance |
| Analytics Events | 2 years | Aggregated | Retention required |
| Audit Logs | 3 years | None | Compliance requirement |
| Backups | 30 days | 1 year Glacier | Point-in-time recovery |

---

## Migration Strategy

See [Deployment Guide](../deployment/AWS_DEPLOYMENT.md) for schema migration procedures and [Monitoring](../deployment/MONITORING.md) for query performance optimization.
