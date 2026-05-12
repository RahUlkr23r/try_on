# Complete API Documentation

## API Overview

**Base URL**: `https://api.yourdomain.com`  
**API Version**: `v1`  
**Authentication**: JWT Bearer Token  
**Response Format**: JSON  
**Rate Limit**: 100 req/min per user

---

## Authentication Endpoints

### 1. Register User
```
POST /v1/auth/register
Content-Type: application/json

Request:
{
  "email": "user@example.com",
  "password": "SecurePassword123!",
  "first_name": "John",
  "last_name": "Doe",
  "country_code": "IN",
  "phone": "9876543210"
}

Response (201):
{
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "user@example.com",
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expires_in": 3600,
  "token_type": "Bearer"
}

Error (400):
{
  "error": "ValidationException",
  "message": "Password must contain uppercase, lowercase, number, and special character",
  "field": "password"
}
```

### 2. Login
```
POST /v1/auth/login
Content-Type: application/json

Request:
{
  "email": "user@example.com",
  "password": "SecurePassword123!"
}

Response (200):
{
  "access_token": "eyJhbGc...",
  "refresh_token": "eyJhbGc...",
  "expires_in": 3600,
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "user@example.com",
    "first_name": "John",
    "subscription_tier": "free",
    "subscription_status": "active"
  }
}
```

### 3. Refresh Token
```
POST /v1/auth/refresh
Authorization: Bearer <refresh_token>

Response (200):
{
  "access_token": "eyJhbGc...",
  "expires_in": 3600
}
```

### 4. OAuth Login (Google)
```
POST /v1/auth/oauth/google
Content-Type: application/json

Request:
{
  "id_token": "eyJhbGc...",
  "code": "4/0AY..." (optional alternative)
}

Response (200):
{
  "access_token": "...",
  "refresh_token": "...",
  "user": {...},
  "is_new_user": false
}
```

### 5. Enable 2FA
```
POST /v1/auth/2fa/enable
Authorization: Bearer <token>

Response (200):
{
  "secret": "JBSWY3DPEBLW64TMMQ6A2LJCV45HKZBV",
  "qr_code": "data:image/png;base64,iVBORw0KG...",
  "backup_codes": ["ABCD-1234", "EFGH-5678", ...],
  "message": "Scan QR code and verify with code below"
}
```

### 6. Verify 2FA
```
POST /v1/auth/2fa/verify
Authorization: Bearer <token>
Content-Type: application/json

Request:
{
  "code": "123456"
}

Response (200):
{
  "verified": true,
  "backup_codes": ["ABCD-1234", "EFGH-5678", ...]
}
```

---

## User Management Endpoints

### 1. Get Profile
```
GET /v1/users/me
Authorization: Bearer <token>

Response (200):
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "user@example.com",
  "username": "johndoe",
  "first_name": "John",
  "last_name": "Doe",
  "phone": "9876543210",
  "profile_image_url": "https://cdn.yourdomain.com/profiles/user-id.jpg",
  "bio": "Fashion enthusiast",
  "created_at": "2026-05-01T10:30:00Z",
  "updated_at": "2026-05-03T15:45:00Z"
}
```

### 2. Update Profile
```
PUT /v1/users/me
Authorization: Bearer <token>
Content-Type: application/json

Request:
{
  "first_name": "John",
  "last_name": "Doe",
  "bio": "Updated bio",
  "profile_image_url": "https://..."
}

Response (200):
{
  "id": "550e8400...",
  "email": "user@example.com",
  "first_name": "John",
  "last_name": "Doe",
  "bio": "Updated bio",
  "updated_at": "2026-05-03T16:00:00Z"
}
```

### 3. Get Subscription Status
```
GET /v1/users/me/subscription
Authorization: Bearer <token>

Response (200):
{
  "subscription_id": "sub_123",
  "plan": "pro",
  "status": "active",
  "price": 9.99,
  "billing_cycle_start": "2026-05-01",
  "billing_cycle_end": "2026-06-01",
  "auto_renew": true,
  "cancel_at_period_end": false,
  "payment_method": {
    "type": "card",
    "last4": "4242"
  }
}
```

### 4. Get Usage
```
GET /v1/users/me/usage
Authorization: Bearer <token>

Response (200):
{
  "period": {
    "start": "2026-05-01",
    "end": "2026-05-31",
    "days_remaining": 28
  },
  "try_ons": {
    "used": 45,
    "limit": 500,
    "percentage": 9
  },
  "storage": {
    "used_mb": 250,
    "limit_gb": 10,
    "percentage": 2.5
  },
  "api_calls": {
    "used": 2500,
    "limit": 50000,
    "percentage": 5
  }
}
```

---

## Try-On Processing Endpoints

### 1. Start Try-On Job
```
POST /v1/tryon/process
Authorization: Bearer <token>
Content-Type: multipart/form-data

Request:
{
  "image": <file>,           // User photo (JPEG/PNG, max 50MB)
  "clothing_id": "catalog-item-uuid",
  "gender": "male",          // Optional: assists pose estimation
  "orientation": "vertical"  // Optional: portrait/landscape
}

Response (202):
{
  "job_id": "job-123-456",
  "status": "processing",
  "message": "Try-on job queued for processing",
  "estimated_wait_time": 8,
  "webhook_url": "wss://api.yourdomain.com/ws/jobs/job-123-456"
}

Error (400):
{
  "error": "ValidationException",
  "message": "File size exceeds 50MB limit"
}

Error (429):
{
  "error": "RateLimitException",
  "message": "Maximum concurrent try-ons (5) reached",
  "retry_after": 60
}
```

### 2. Get Job Status
```
GET /v1/tryon/jobs/{job_id}
Authorization: Bearer <token>

Response (200):
{
  "job_id": "job-123-456",
  "status": "completed",
  "created_at": "2026-05-03T10:30:00Z",
  "started_at": "2026-05-03T10:30:05Z",
  "completed_at": "2026-05-03T10:30:13Z",
  "processing_time_seconds": 8,
  "input": {
    "image_url": "https://s3.amazonaws.com/bucket/uploads/image.jpg",
    "clothing_item_id": "catalog-123"
  },
  "result": {
    "image_url": "https://cdn.yourdomain.com/results/result-id.jpg",
    "thumbnail_url": "https://cdn.yourdomain.com/results/result-id-thumb.jpg",
    "quality_score": 94,
    "confidence": 0.96
  },
  "error": null
}

Error (404):
{
  "error": "NotFoundException",
  "message": "Job not found"
}
```

### 3. Get Try-On History
```
GET /v1/tryon/history?limit=10&offset=0&status=completed
Authorization: Bearer <token>

Response (200):
{
  "total": 45,
  "limit": 10,
  "offset": 0,
  "items": [
    {
      "job_id": "job-123-456",
      "clothing_item": {
        "id": "catalog-123",
        "name": "Blue Denim Shirt",
        "image_url": "..."
      },
      "result_image_url": "...",
      "created_at": "2026-05-03T10:30:00Z",
      "quality_score": 94,
      "is_bookmarked": true
    },
    ...
  ]
}
```

### 4. Save/Bookmark Try-On
```
POST /v1/tryon/results/{job_id}/bookmark
Authorization: Bearer <token>

Response (200):
{
  "job_id": "job-123-456",
  "is_bookmarked": true
}
```

### 5. Delete Try-On
```
DELETE /v1/tryon/history/{job_id}
Authorization: Bearer <token>

Response (204): No Content

Error (404):
{
  "error": "NotFoundException",
  "message": "Try-on not found"
}
```

### 6. Upload Custom Clothing
```
POST /v1/tryon/clothing/upload
Authorization: Bearer <token>
Content-Type: multipart/form-data

Request:
{
  "image": <file>,
  "name": "Blue T-Shirt",
  "category": "shirt",
  "color": "blue"
}

Response (201):
{
  "id": "user-clothing-456",
  "name": "Blue T-Shirt",
  "category": "shirt",
  "image_url": "https://s3.amazonaws.com/bucket/user-uploads/item-id.jpg",
  "created_at": "2026-05-03T16:00:00Z"
}
```

### 7. Get Catalog Items
```
GET /v1/tryon/clothing/catalog?category=shirt&page=1&limit=20
Authorization: Bearer <token>

Response (200):
{
  "total": 450,
  "page": 1,
  "limit": 20,
  "items": [
    {
      "id": "catalog-123",
      "name": "Blue Denim Shirt",
      "brand": "Levi's",
      "category": "shirt",
      "color": "blue",
      "image_url": "https://cdn.yourdomain.com/catalog/item-123.jpg",
      "price_inr": 2999,
      "available_colors": ["blue", "red", "black"]
    },
    ...
  ]
}
```

---

## Recommendation Endpoints

### 1. Get Recommendations
```
POST /v1/recommendations/generate
Authorization: Bearer <token>
Content-Type: application/json

Request:
{
  "job_id": "job-123-456",  // From try-on result
  "limit": 10,
  "include_external": true  // Include Flipkart, Myntra, Ajio
}

Response (200):
{
  "query_job_id": "job-123-456",
  "recommendations": [
    {
      "rank": 1,
      "product_id": "flipkart_sku_123",
      "name": "Blue Denim Shirt Premium",
      "image": "https://images-na.ssl-images-amazon.com/...",
      "platform": "flipkart",
      "price": 1299,
      "original_price": 1999,
      "discount": 35,
      "affiliate_link": "https://affiliate.flipkart.com/...",
      "in_stock": true,
      "rating": 4.5,
      "reviews": 245,
      "similarity": 0.94,
      "commission_earned": 52
    },
    ...
  ],
  "total": 45,
  "generated_at": "2026-05-03T16:00:00Z"
}
```

### 2. Get Trending Items
```
GET /v1/recommendations/trending?period=week&limit=20
Authorization: Bearer <token>

Response (200):
{
  "period": "week",
  "trending": [
    {
      "product_id": "catalog-123",
      "name": "White T-Shirt",
      "trend_score": 0.92,
      "searches": 5000,
      "try_ons": 2500,
      "image_url": "..."
    },
    ...
  ]
}
```

### 3. Submit Recommendation Feedback
```
POST /v1/recommendations/{product_id}/feedback
Authorization: Bearer <token>
Content-Type: application/json

Request:
{
  "action": "clicked",  // clicked, purchased, liked, disliked
  "job_id": "job-123-456"
}

Response (200):
{
  "feedback_recorded": true,
  "product_id": "flipkart_sku_123",
  "action": "clicked"
}
```

---

## Payment Endpoints

### 1. Create Order
```
POST /v1/payments/create-order
Authorization: Bearer <token>
Content-Type: application/json

Request:
{
  "plan_id": "pro_monthly",
  "promo_code": "SUMMER20"  // Optional
}

Response (201):
{
  "order_id": "order_1234567890",
  "amount": 799,  // In paise
  "currency": "INR",
  "status": "created",
  "razorpay_order_id": "order_DBJOWzybf0sJ3t",
  "payment_url": "https://checkout.razorpay.com/...",
  "expires_at": "2026-05-03T11:30:00Z"
}
```

### 2. Verify Payment
```
POST /v1/payments/verify
Authorization: Bearer <token>
Content-Type: application/json

Request:
{
  "razorpay_order_id": "order_DBJOWzybf0sJ3t",
  "razorpay_payment_id": "pay_DBJOWzybf0sJ3t",
  "razorpay_signature": "9ef4dffbfd84f1318f6739a3ce19f9d85851857ae648f114332d8401e0949a3d"
}

Response (200):
{
  "payment_id": "pay_123",
  "status": "captured",
  "amount": 799,
  "subscription": {
    "id": "sub_123",
    "plan": "pro",
    "status": "active",
    "renewal_date": "2026-06-03"
  },
  "invoice_url": "https://cdn.yourdomain.com/invoices/inv_123.pdf"
}
```

### 3. Get Invoices
```
GET /v1/payments/invoices?limit=10
Authorization: Bearer <token>

Response (200):
{
  "invoices": [
    {
      "id": "inv_123",
      "invoice_number": "INV-2026-001",
      "amount": 799,
      "tax": 143,
      "total": 942,
      "status": "paid",
      "issue_date": "2026-05-01",
      "due_date": "2026-05-15",
      "paid_date": "2026-05-02",
      "pdf_url": "https://cdn.yourdomain.com/invoices/inv_123.pdf"
    },
    ...
  ]
}
```

---

## Admin Endpoints

### 1. Dashboard Metrics
```
GET /v1/admin/analytics/dashboard
Authorization: Bearer <admin_token>

Response (200):
{
  "today": {
    "active_users": 12450,
    "revenue": 45200,
    "try_ons": 54230,
    "errors": 12
  },
  "month_to_date": {
    "active_users": 450000,
    "revenue": 1250000,
    "try_ons": 1250000,
    "churn_rate": 2.1
  },
  "growth": {
    "dau_growth": 5.2,
    "revenue_growth": 12.5,
    "user_growth": 8.3
  }
}
```

### 2. User Analytics
```
GET /v1/admin/analytics/users?start_date=2026-05-01&end_date=2026-05-31
Authorization: Bearer <admin_token>

Response (200):
{
  "total_users": 500000,
  "active_users": 450000,
  "new_users": 15000,
  "churned_users": 5000,
  "by_subscription": {
    "free": 350000,
    "basic": 80000,
    "pro": 70000
  }
}
```

### 3. Flag Content
```
POST /v1/admin/content/moderate
Authorization: Bearer <admin_token>
Content-Type: application/json

Request:
{
  "content_id": "job-123-456",
  "content_type": "try-on",
  "reason": "inappropriate",
  "notes": "Nudity detected by NSFW model"
}

Response (200):
{
  "flag_id": "flag_123",
  "status": "flagged",
  "review_status": "pending"
}
```

---

## WebSocket Connections

### Real-time Job Updates
```
WebSocket URL: wss://api.yourdomain.com/ws/jobs/{job_id}

Headers:
Authorization: Bearer <token>

Server sends:
{
  "event": "status_update",
  "job_id": "job-123-456",
  "status": "processing",
  "progress": 50,
  "message": "Running cloth warping..."
}

Final update:
{
  "event": "completed",
  "job_id": "job-123-456",
  "status": "completed",
  "result": {
    "image_url": "...",
    "quality_score": 94
  }
}
```

---

## Error Responses

### Standard Error Format
```json
{
  "error": "ErrorCode",
  "message": "Human-readable message",
  "request_id": "req-uuid",
  "timestamp": "2026-05-03T16:00:00Z"
}
```

### Common HTTP Status Codes
```
200 OK                   - Success
201 Created             - Resource created
202 Accepted            - Job accepted (async)
204 No Content          - Success (no body)
400 Bad Request         - Validation error
401 Unauthorized        - Auth required
403 Forbidden           - Permission denied
404 Not Found           - Resource not found
409 Conflict            - Duplicate/conflict
429 Too Many Requests   - Rate limited
500 Internal Error      - Server error
503 Service Unavailable - Maintenance/overload
```

---

## Rate Limiting

```
Rate Limit Headers:
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1620000000

When rate limited (429):
{
  "error": "RateLimitException",
  "message": "Rate limit exceeded",
  "retry_after": 60
}
```

---

## API Client Example (JavaScript)

```javascript
// api-client.js
class VirtualTryOnAPI {
  constructor(baseURL, token) {
    this.baseURL = baseURL;
    this.token = token;
  }

  async request(method, endpoint, data = null) {
    const url = `${this.baseURL}/v1${endpoint}`;
    const options = {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.token}`
      }
    };

    if (data) options.body = JSON.stringify(data);

    const response = await fetch(url, options);
    if (!response.ok) throw new Error(await response.text());
    return response.json();
  }

  // Try-on methods
  async startTryOn(imageFile, clothingId) {
    const formData = new FormData();
    formData.append('image', imageFile);
    formData.append('clothing_id', clothingId);

    const response = await fetch(`${this.baseURL}/v1/tryon/process`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${this.token}` },
      body: formData
    });
    return response.json();
  }

  async getJobStatus(jobId) {
    return this.request('GET', `/tryon/jobs/${jobId}`);
  }

  async getRecommendations(jobId, limit = 10) {
    return this.request('POST', '/recommendations/generate', {
      job_id: jobId,
      limit,
      include_external: true
    });
  }

  // Subscription methods
  async getSubscription() {
    return this.request('GET', '/users/me/subscription');
  }

  async upgradeSubscription(planId) {
    return this.request('POST', '/payments/create-order', {
      plan_id: planId
    });
  }
}

// Usage
const api = new VirtualTryOnAPI('https://api.yourdomain.com', userToken);
const job = await api.startTryOn(imageFile, 'catalog-123');
console.log(`Try-on started: ${job.job_id}`);
```

---

## API Testing

### Postman Collection
Import from: `./postman-collection.json`

### cURL Examples
```bash
# Register
curl -X POST https://api.yourdomain.com/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"Pass123!"}'

# Start try-on
curl -X POST https://api.yourdomain.com/v1/tryon/process \
  -H "Authorization: Bearer $TOKEN" \
  -F "image=@photo.jpg" \
  -F "clothing_id=catalog-123"

# Get recommendations
curl -X POST https://api.yourdomain.com/v1/recommendations/generate \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"job_id":"job-123-456","limit":10}'
```

---

See [Postman Collection](./postman-collection.json) for interactive API testing and [Backend Setup](../backend/SETUP.md) for implementation details.
