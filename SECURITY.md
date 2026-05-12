# Security & Compliance Guide

## Security Overview

This document outlines the security architecture, best practices, and compliance requirements for the Virtual Try-On SaaS platform.

**Security Levels**:
- 🟢 Public: No authentication required
- 🟡 User: Requires valid JWT token
- 🔴 Admin: Requires admin role + 2FA
- 🔒 System: Only microservice-to-microservice communication

---

## 1. Authentication & Authorization

### 1.1 JWT Token Structure

```json
{
  "alg": "HS256",
  "typ": "JWT"
}
{
  "sub": "user:12345",
  "email": "user@example.com",
  "roles": ["user", "premium"],
  "tenant_id": "tenant:xyz",
  "iat": 1692345600,
  "exp": 1692349200,
  "scope": "read write"
}
```

### 1.2 Token Management

```python
# token_service.py
from datetime import datetime, timedelta
import jwt
import secrets

class TokenService:
    def __init__(self, secret_key: str):
        self.secret_key = secret_key
        self.algorithm = "HS256"
    
    def generate_tokens(self, user_id: str, roles: List[str]) -> Dict:
        """Generate access and refresh tokens"""
        
        now = datetime.utcnow()
        
        # Access token (15 minutes)
        access_payload = {
            "sub": f"user:{user_id}",
            "roles": roles,
            "type": "access",
            "iat": now,
            "exp": now + timedelta(minutes=15),
            "jti": secrets.token_hex(16)  # Unique ID for revocation
        }
        
        access_token = jwt.encode(
            access_payload,
            self.secret_key,
            algorithm=self.algorithm
        )
        
        # Refresh token (7 days)
        refresh_payload = {
            "sub": f"user:{user_id}",
            "type": "refresh",
            "iat": now,
            "exp": now + timedelta(days=7),
            "jti": secrets.token_hex(16)
        }
        
        refresh_token = jwt.encode(
            refresh_payload,
            self.secret_key,
            algorithm=self.algorithm
        )
        
        return {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "Bearer",
            "expires_in": 900  # 15 minutes
        }
    
    def verify_token(self, token: str) -> Dict:
        """Verify and decode JWT token"""
        try:
            payload = jwt.decode(
                token,
                self.secret_key,
                algorithms=[self.algorithm]
            )
            
            # Check token revocation
            if self._is_token_revoked(payload["jti"]):
                raise jwt.InvalidTokenError("Token revoked")
            
            return payload
        
        except jwt.ExpiredSignatureError:
            raise jwt.InvalidTokenError("Token expired")
        except jwt.InvalidSignatureError:
            raise jwt.InvalidTokenError("Invalid token signature")
    
    def _is_token_revoked(self, jti: str) -> bool:
        """Check if token has been revoked (logout)"""
        # Check Redis for revocation list
        return redis_client.exists(f"token:revoked:{jti}")
    
    def revoke_token(self, jti: str, ttl: int = 3600):
        """Revoke a token (logout)"""
        redis_client.setex(f"token:revoked:{jti}", ttl, "1")
```

### 1.3 Role-Based Access Control (RBAC)

```python
# rbac.py

ROLE_PERMISSIONS = {
    "user": {
        "read_own_profile",
        "update_own_profile",
        "create_tryon_job",
        "read_tryon_history",
        "create_payment"
    },
    "premium": {
        "*user",  # Inherit user permissions
        "unlimited_tryon",
        "api_access"
    },
    "admin": {
        "*premium",  # Inherit premium permissions
        "manage_users",
        "manage_content",
        "view_analytics",
        "manage_payments"
    },
    "support": {
        "view_user_info",
        "view_user_history",
        "create_support_ticket"
    }
}

def require_permission(permission: str):
    """Decorator to check permissions"""
    def decorator(func):
        @functools.wraps(func)
        async def wrapper(request: Request, *args, **kwargs):
            token = request.headers.get("Authorization", "").replace("Bearer ", "")
            
            try:
                payload = token_service.verify_token(token)
            except jwt.InvalidTokenError:
                raise HTTPException(status_code=401, detail="Invalid token")
            
            user_roles = payload.get("roles", [])
            
            # Check if user has permission
            has_permission = any(
                permission in ROLE_PERMISSIONS.get(role, set())
                for role in user_roles
            )
            
            if not has_permission:
                raise HTTPException(status_code=403, detail="Insufficient permissions")
            
            # Add user context to request
            request.state.user_id = payload["sub"].replace("user:", "")
            request.state.roles = user_roles
            
            return await func(request, *args, **kwargs)
        
        return wrapper
    return decorator
```

---

## 2. Two-Factor Authentication (2FA)

### 2.1 TOTP Setup

```python
# two_fa_service.py
import pyotp
import qrcode

class TwoFAService:
    async def enable_2fa(self, user_id: str) -> Dict:
        """Enable 2FA for user"""
        
        # Generate TOTP secret
        secret = pyotp.random_base32()
        
        # Generate QR code
        totp = pyotp.TOTP(secret)
        uri = totp.provisioning_uri(
            name=f"user:{user_id}",
            issuer_name="Virtual Try-On"
        )
        
        # Generate QR code image
        qr = qrcode.QRCode(version=1, box_size=10, border=5)
        qr.add_data(uri)
        qr.make(fit=True)
        
        img = qr.make_image(fill_color="black", back_color="white")
        img_str = io.BytesIO()
        img.save(img_str, format="PNG")
        img_str.seek(0)
        qr_code_base64 = base64.b64encode(img_str.getvalue()).decode()
        
        # Store pending 2FA setup
        await db.two_fa_pending.insert_one({
            "user_id": user_id,
            "secret": secret,
            "created_at": datetime.utcnow(),
            "verified": False
        })
        
        return {
            "secret": secret,
            "qr_code": f"data:image/png;base64,{qr_code_base64}",
            "manual_entry_key": secret
        }
    
    async def verify_2fa_setup(self, user_id: str, code: str) -> bool:
        """Verify 2FA code during setup"""
        
        setup = await db.two_fa_pending.find_one({"user_id": user_id})
        if not setup:
            return False
        
        # Verify TOTP code
        totp = pyotp.TOTP(setup["secret"])
        
        if not totp.verify(code, valid_window=1):
            return False
        
        # Save 2FA config
        await db.two_fa_configs.insert_one({
            "user_id": user_id,
            "secret": setup["secret"],
            "backup_codes": self._generate_backup_codes(),
            "enabled": True,
            "created_at": datetime.utcnow()
        })
        
        # Remove pending setup
        await db.two_fa_pending.delete_one({"user_id": user_id})
        
        return True
    
    async def verify_2fa_login(self, user_id: str, code: str) -> bool:
        """Verify 2FA code during login"""
        
        config = await db.two_fa_configs.find_one({"user_id": user_id})
        if not config or not config["enabled"]:
            return True  # 2FA not enabled
        
        # Try TOTP code
        totp = pyotp.TOTP(config["secret"])
        if totp.verify(code, valid_window=1):
            return True
        
        # Try backup codes
        if code in config["backup_codes"]:
            # Mark backup code as used
            await db.two_fa_configs.update_one(
                {"user_id": user_id},
                {"$pull": {"backup_codes": code}}
            )
            return True
        
        return False
    
    def _generate_backup_codes(self, count: int = 10) -> List[str]:
        """Generate backup codes"""
        return [
            f"{secrets.token_hex(4)}-{secrets.token_hex(4)}"
            for _ in range(count)
        ]
```

---

## 3. Data Encryption

### 3.1 At-Rest Encryption

```python
# encryption_service.py
from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2
import base64

class EncryptionService:
    def __init__(self, master_key: str):
        """Initialize with master key"""
        # Derive key from master key using PBKDF2
        salt = b"virtual-tryon-salt"  # In production, use per-field salt
        kdf = PBKDF2(
            algorithm=hashes.SHA256(),
            length=32,
            salt=salt,
            iterations=100000
        )
        key = base64.urlsafe_b64encode(
            kdf.derive(master_key.encode())
        )
        self.cipher = Fernet(key)
    
    def encrypt(self, plaintext: str) -> str:
        """Encrypt data"""
        encrypted = self.cipher.encrypt(plaintext.encode())
        return encrypted.decode()
    
    def decrypt(self, ciphertext: str) -> str:
        """Decrypt data"""
        decrypted = self.cipher.decrypt(ciphertext.encode())
        return decrypted.decode()

# Example: Encrypt sensitive fields in database
class UserRepository:
    async def create_user(self, user_data: Dict):
        """Create user with encrypted sensitive fields"""
        
        encrypted_user = {
            **user_data,
            "phone": encryption_service.encrypt(user_data["phone"]),
            "ssn": encryption_service.encrypt(user_data.get("ssn", "")),
            "created_at": datetime.utcnow()
        }
        
        result = await db.users.insert_one(encrypted_user)
        return result.inserted_id
    
    async def get_user(self, user_id: str) -> Dict:
        """Get user with decrypted fields"""
        
        user = await db.users.find_one({"_id": ObjectId(user_id)})
        
        if user:
            user["phone"] = encryption_service.decrypt(user["phone"])
            user["ssn"] = encryption_service.decrypt(user.get("ssn", ""))
        
        return user
```

### 3.2 In-Transit Encryption (TLS/HTTPS)

```yaml
# kubernetes/tls-certificate.yaml
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: api-tls
  namespace: tryon-prod
spec:
  secretName: api-tls-secret
  duration: 2160h  # 90 days
  renewBefore: 720h  # 30 days
  commonName: api.yourdomain.com
  dnsNames:
    - api.yourdomain.com
    - "*.yourdomain.com"
  issuerRef:
    name: letsencrypt-prod
    kind: ClusterIssuer

---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: api-ingress
  namespace: tryon-prod
spec:
  tls:
    - hosts:
        - api.yourdomain.com
      secretName: api-tls-secret
  rules:
    - host: api.yourdomain.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: api-gateway
                port:
                  number: 8080
```

---

## 4. API Security

### 4.1 Rate Limiting

```python
# rate_limiter.py
from slowapi import Limiter
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

limiter = Limiter(
    key_func=get_remote_address,
    default_limits=["100/minute"],
    storage_uri="redis://localhost:6379"
)

# Apply different limits per endpoint
@app.post("/v1/auth/login")
@limiter.limit("5/minute")  # Prevent brute force
async def login(credentials: LoginRequest):
    pass

@app.post("/v1/tryon/process")
@limiter.limit("20/hour")  # Expensive operation
async def process_tryon(job: TryOnJob):
    pass
```

### 4.2 CORS Configuration

```python
# cors_middleware.py
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://app.yourdomain.com",
        "https://admin.yourdomain.com"
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type", "Authorization"],
    max_age=3600
)
```

### 4.3 CSRF Protection

```python
# csrf_protection.py
from fastapi_csrf_protect import CsrfProtect

@app.post("/v1/tryon/process")
async def process_tryon(
    csrf_protect: CsrfProtect = Depends(),
    request: Request = None
):
    await csrf_protect.validate_csrf(request)
    # Process try-on
    pass
```

---

## 5. Input Validation & Sanitization

### 5.1 Schema Validation

```python
# request_models.py
from pydantic import BaseModel, EmailStr, validator, constr
import re

class UserRegisterRequest(BaseModel):
    email: EmailStr
    password: constr(min_length=12, regex=r"^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[@$!%*?&])")
    first_name: constr(min_length=2, max_length=50)
    last_name: constr(min_length=2, max_length=50)
    phone: str = None
    
    @validator('phone')
    def validate_phone(cls, v):
        if v and not re.match(r'^\+?1?\d{9,15}$', v):
            raise ValueError('Invalid phone number')
        return v
    
    class Config:
        json_schema_extra = {
            "example": {
                "email": "user@example.com",
                "password": "SecurePass123!@#",
                "first_name": "John",
                "last_name": "Doe",
                "phone": "+1234567890"
            }
        }
```

### 5.2 SQL Injection Prevention

```python
# Always use parameterized queries
from sqlalchemy import text

# ❌ WRONG - Vulnerable to SQL injection
query = f"SELECT * FROM users WHERE email = '{email}'"
db.execute(query)

# ✅ CORRECT - Using parameterized query
query = text("SELECT * FROM users WHERE email = :email")
db.execute(query, {"email": email})
```

### 5.3 XSS Prevention

```python
# XSS prevention
from html import escape
from bleach import clean

def sanitize_user_input(text: str) -> str:
    """Remove potentially dangerous content"""
    
    # Remove HTML tags
    cleaned = clean(text, tags=[], strip=True)
    
    # Escape special characters
    escaped = escape(cleaned)
    
    return escaped
```

---

## 6. Security Headers

### 6.1 HTTP Security Headers

```python
# security_headers.py
from starlette.middleware import Middleware
from starlette.middleware.base import BaseHTTPMiddleware

class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        
        # Content Security Policy
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; "
            "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; "
            "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; "
            "img-src 'self' https: data:; "
            "font-src 'self' https://fonts.googleapis.com"
        )
        
        # X-Frame-Options (prevent clickjacking)
        response.headers["X-Frame-Options"] = "DENY"
        
        # X-Content-Type-Options
        response.headers["X-Content-Type-Options"] = "nosniff"
        
        # X-XSS-Protection
        response.headers["X-XSS-Protection"] = "1; mode=block"
        
        # Strict-Transport-Security (HSTS)
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        
        # Referrer-Policy
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        
        # Permissions-Policy
        response.headers["Permissions-Policy"] = (
            "geolocation=(), "
            "microphone=(), "
            "camera=()"
        )
        
        return response

app.add_middleware(
    SecurityHeadersMiddleware.__class__,
    app=app
)
```

---

## 7. Secrets Management

### 7.1 Environment Variables

```bash
# .env (NEVER commit to git)
DATABASE_URL=postgresql://user:pass@localhost:5432/db
REDIS_URL=redis://localhost:6379
JWT_SECRET=your-super-secret-key
AWS_ACCESS_KEY_ID=xxxx
AWS_SECRET_ACCESS_KEY=xxxx
RAZORPAY_KEY=xxxx
RAZORPAY_SECRET=xxxx

# .env.example (SAFE to commit - no actual values)
DATABASE_URL=postgresql://user:pass@localhost:5432/db
REDIS_URL=redis://localhost:6379
JWT_SECRET=change-me-in-production
AWS_ACCESS_KEY_ID=change-me
AWS_SECRET_ACCESS_KEY=change-me
RAZORPAY_KEY=change-me
RAZORPAY_SECRET=change-me
```

### 7.2 AWS Secrets Manager

```python
# secrets_manager.py
import boto3

class SecretsManager:
    def __init__(self):
        self.client = boto3.client('secretsmanager', region_name='us-east-1')
    
    def get_secret(self, secret_name: str) -> Dict:
        """Retrieve secret from AWS Secrets Manager"""
        try:
            response = self.client.get_secret_value(SecretId=secret_name)
            return json.loads(response['SecretString'])
        except Exception as e:
            logger.error(f"Failed to retrieve secret: {e}")
            raise
    
    def create_secret(self, name: str, value: Dict) -> str:
        """Create new secret"""
        response = self.client.create_secret(
            Name=name,
            SecretString=json.dumps(value),
            Tags=[
                {"Key": "Environment", "Value": "production"},
                {"Key": "Application", "Value": "virtual-tryon"}
            ]
        )
        return response['ARN']

# Initialize on app startup
secrets = SecretsManager()
db_credentials = secrets.get_secret("prod/database")
jwt_secret = secrets.get_secret("prod/jwt")
```

---

## 8. Audit Logging

### 8.1 Security Audit Trail

```python
# audit_logger.py
from datetime import datetime

class AuditLogger:
    async def log_event(
        self,
        event_type: str,
        user_id: str,
        action: str,
        resource: str,
        status: str,
        ip_address: str,
        details: Dict = None
    ):
        """Log security event"""
        
        audit_record = {
            "id": str(uuid4()),
            "timestamp": datetime.utcnow(),
            "event_type": event_type,  # login, logout, data_access, modification
            "user_id": user_id,
            "action": action,
            "resource": resource,
            "status": status,  # success, failure
            "ip_address": ip_address,
            "details": details or {}
        }
        
        # Log to database
        await db.audit_logs.insert_one(audit_record)
        
        # Log to CloudWatch for alerting
        logger.info(f"AUDIT: {event_type} - {action} on {resource} - {status}")

# Usage in endpoints
@app.post("/v1/tryon/process")
@require_permission("create_tryon_job")
async def process_tryon(
    job: TryOnJob,
    request: Request,
    audit_logger: AuditLogger = Depends()
):
    user_id = request.state.user_id
    ip_address = request.client.host
    
    try:
        result = await tryon_service.process(job)
        
        await audit_logger.log_event(
            event_type="data_processing",
            user_id=user_id,
            action="process_tryon",
            resource=f"job:{job.id}",
            status="success",
            ip_address=ip_address,
            details={"items_processed": len(result)}
        )
        
        return result
    
    except Exception as e:
        await audit_logger.log_event(
            event_type="data_processing",
            user_id=user_id,
            action="process_tryon",
            resource=f"job:{job.id}",
            status="failure",
            ip_address=ip_address,
            details={"error": str(e)}
        )
        raise
```

---

## 9. Vulnerability Management

### 9.1 Dependency Scanning

```yaml
# .github/workflows/security-scan.yml
- name: OWASP Dependency Check
  uses: jeremylong/DependencyCheck_Action@main
  with:
    project: 'virtual-tryon'
    path: '.'
    format: 'JSON'

- name: Trivy Image Scan
  uses: aquasecurity/trivy-action@master
  with:
    scan-type: 'fs'
    format: 'sarif'
    output: 'trivy-results.sarif'
```

### 9.2 CVE Monitoring

```python
# cve_checker.py
import subprocess

def check_dependencies_for_cve():
    """Check all dependencies for known CVEs"""
    
    # Check pip packages
    result = subprocess.run(
        ["safety", "check", "--json"],
        capture_output=True,
        text=True
    )
    
    vulnerabilities = json.loads(result.stdout)
    
    for vuln in vulnerabilities:
        logger.warning(
            f"CVE DETECTED: {vuln['package']} "
            f"{vuln['installed_version']} - {vuln['vulnerability']}"
        )
    
    # Check npm packages
    result = subprocess.run(
        ["npm", "audit", "--json"],
        capture_output=True,
        text=True
    )
    
    audit_results = json.loads(result.stdout)
    
    if audit_results['metadata']['vulnerabilities']['total'] > 0:
        logger.warning(f"Found {audit_results['metadata']['vulnerabilities']['total']} npm vulnerabilities")
```

---

## 10. Compliance Checklists

### GDPR Compliance

- [ ] Privacy Policy published
- [ ] Terms of Service updated
- [ ] User consent for data collection
- [ ] Right to be forgotten implemented
- [ ] Data portability implemented
- [ ] Privacy by design
- [ ] Data breach notification process
- [ ] DPA with third-party processors

### PCI DSS Compliance (if accepting payments)

- [ ] Do not store credit card data
- [ ] Use PCI-compliant payment processor (Razorpay)
- [ ] Encrypt cardholder data in transit
- [ ] Maintain firewall
- [ ] Protect against malware
- [ ] Regular security testing
- [ ] Access control policies
- [ ] Security monitoring

### SOC 2 Compliance

- [ ] Access controls documented
- [ ] Change management process
- [ ] Incident response plan
- [ ] Backup & disaster recovery
- [ ] Security monitoring & logging
- [ ] Annual security audit
- [ ] Employee security training

---

## Security Checklist

```markdown
Pre-Deployment:
- [ ] All API endpoints require authentication
- [ ] Rate limiting enabled
- [ ] CORS properly configured
- [ ] Input validation on all endpoints
- [ ] SQL injection prevention verified
- [ ] XSS prevention verified
- [ ] CSRF tokens implemented
- [ ] Security headers set
- [ ] TLS/HTTPS enabled
- [ ] Secrets stored securely
- [ ] Audit logging implemented
- [ ] 2FA available
- [ ] Password requirements enforced
- [ ] Dependencies scanned for CVEs
- [ ] Database encrypted at rest
- [ ] Backups encrypted & tested

Ongoing:
- [ ] Weekly vulnerability scans
- [ ] Monthly penetration testing
- [ ] Quarterly security review
- [ ] Annual SOC 2 audit
- [ ] Incident response drills
- [ ] Security training for team
```

---

## Incident Response Plan

### Breach Detection

1. Monitor logs for unusual activity
2. Check CloudWatch for anomalies
3. Review access patterns
4. Check for data exfiltration

### Response Steps

1. **Isolate**: Disconnect affected systems
2. **Assess**: Determine scope of breach
3. **Notify**: Alert stakeholders within 72 hours (GDPR)
4. **Contain**: Stop ongoing attack
5. **Investigate**: Find root cause
6. **Restore**: Recover from backup
7. **Document**: Create incident report

### Post-Incident

- [ ] Root cause analysis
- [ ] Implement preventive measures
- [ ] Update security practices
- [ ] Communicate lessons learned
- [ ] Train team on incident
- [ ] Update incident response plan

---

See [ARCHITECTURE.md](./ARCHITECTURE.md) for security architecture details.
