# Quick Start Guide

## 5-Minute Setup for Local Development

### Prerequisites
- Docker & Docker Compose
- Git
- 16GB+ RAM
- 50GB+ free disk space

### Step 1: Clone & Setup (1 min)
```bash
git clone https://github.com/yourepo/virtual-tryon-saas.git
cd virtual-tryon-saas
cp .env.example .env
```

### Step 2: Start Services with Docker Compose (3 min)
```bash
docker-compose -f docker-compose.dev.yml up -d

# Wait for services to start
docker-compose logs -f

# Verify all services are healthy
docker-compose ps
```

### Step 3: Test API (1 min)
```bash
# Health check
curl http://localhost:8080/health

# Register user
curl -X POST http://localhost:8080/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "Test1234!",
    "first_name": "Test",
    "last_name": "User"
  }'

# Get your token from response
export TOKEN="<access_token_from_response>"

# Check your profile
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:8080/v1/users/me
```

**You're ready to develop!** 🚀

---

## Project Structure Overview

```
virtual-tryon-saas/
│
├── 📁 backend/                 (Spring Boot Microservices)
│   ├── src/main/java/
│   │   ├── auth/              (Auth Service)
│   │   ├── user/              (User Service)
│   │   ├── tryon/             (Try-On Service)
│   │   ├── payment/           (Payment Service)
│   │   └── ...
│   ├── pom.xml
│   └── Dockerfile
│
├── 📁 ai-service/             (FastAPI + PyTorch)
│   ├── src/
│   │   ├── models/            (PyTorch models)
│   │   ├── services/          (Processing logic)
│   │   └── api/               (FastAPI endpoints)
│   ├── requirements.txt
│   └── Dockerfile
│
├── 📁 frontend/               (React Native / React Web)
│   ├── src/
│   ├── package.json
│   └── Dockerfile
│
├── 📁 architecture/           (Design docs)
├── 📁 deployment/             (Terraform, K8s, CI/CD)
├── 📁 docker-compose.dev.yml  (Local development)
│
└── 📁 docs/                   (Documentation)
    ├── API_DOCS.md
    ├── ARCHITECTURE.md
    ├── DATABASE_SCHEMA.md
    └── ...
```

---

## Common Development Tasks

### 1. Backend Development

#### Start backend only
```bash
cd backend
mvn spring-boot:run
```

#### Run tests
```bash
cd backend
mvn test                    # Unit tests
mvn verify                  # All tests + coverage
```

#### Debug in IDE
- Open `backend/` in VS Code/IntelliJ
- Right-click `src/main/java/Application.java` → Run with Debug
- Set breakpoints and start debugging

### 2. AI Service Development

#### Start AI service
```bash
cd ai-service
python -m uvicorn src.main:app --reload --port 8000
```

#### Test endpoint
```bash
curl -X POST http://localhost:8000/process \
  -F "image=@test_image.jpg" \
  -F "clothing_id=catalog-123"
```

#### Run tests
```bash
cd ai-service
pytest tests/ -v
```

### 3. Frontend Development

#### Start frontend
```bash
cd frontend
npm start
```

#### Web app will open at: http://localhost:3000

---

## Database Access

### PostgreSQL
```bash
# Connect to DB
docker exec -it tryon-postgres psql -U admin -d tryon_db

# Useful commands
\dt                          # List tables
SELECT * FROM users LIMIT 5; # Query
\q                           # Exit
```

### MongoDB
```bash
# Connect to MongoDB
docker exec -it tryon-mongodb mongosh

# Useful commands
db.tryon_jobs.find().limit(5)  # Query
db.tryon_jobs.drop()           # Drop collection
exit                           # Exit
```

### Redis
```bash
# Connect to Redis
docker exec -it tryon-redis redis-cli

# Useful commands
KEYS *                    # List all keys
GET session:123          # Get value
DEL session:123          # Delete key
FLUSHDB                  # Clear database
```

---

## API Testing

### Using cURL
```bash
# Export token
export TOKEN=$(curl -s http://localhost:8080/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"Test1234!"}' \
  | jq -r '.access_token')

# Make authenticated request
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:8080/v1/users/me | jq
```

### Using Postman
1. Import `./postman-collection.json` into Postman
2. Create environment with: `api_url=http://localhost:8080`
3. Run requests with auto token management

### Using Thunder Client (VS Code)
1. Install Thunder Client extension
2. Import collection: Thunder Client → Collections → Import
3. Select `./thunder-collection.json`

---

## Debugging Tips

### 1. View Service Logs
```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f backend
docker-compose logs -f ai-service
docker-compose logs -f postgres
```

### 2. Check Service Health
```bash
# All services
curl http://localhost:8080/health

# Individual services
curl http://localhost:8001/health  # Auth
curl http://localhost:8003/health  # Try-On
curl http://localhost:8000/health  # AI Service
```

### 3. Inspect Database
```bash
# PostgreSQL
docker exec -it tryon-postgres pg_dump -U admin tryon_db > backup.sql

# MongoDB
docker exec -it tryon-mongodb mongodump --out /tmp/backup

# Redis
docker exec -it tryon-redis redis-cli --rdb backup.rdb
```

### 4. Check Docker Container
```bash
# View running containers
docker-compose ps

# Inspect container
docker inspect tryon-backend

# View resource usage
docker stats

# Stop everything
docker-compose down
```

---

## Troubleshooting

### Backend won't start
```bash
# Clear Maven cache
rm -rf ~/.m2/repository

# Rebuild
cd backend && mvn clean install
```

### Port already in use
```bash
# Kill process on port
lsof -ti:8080 | xargs kill -9

# Or use different port
docker-compose -f docker-compose.dev.yml up -e BACKEND_PORT=8081
```

### Out of memory
```bash
# Increase Docker memory
# Docker Desktop → Preferences → Resources → Memory: 16GB
```

### Database migration errors
```bash
# Reset database
docker-compose down -v    # Remove volumes
docker-compose up -d      # Restart
```

### Models not loading in AI service
```bash
# Download models manually
cd ai-service
python scripts/download_models.py

# Check GPU availability
python -c "import torch; print(torch.cuda.is_available())"
```

---

## Performance Optimization Tips

### 1. Reduce Build Time
```bash
# Skip tests during build
mvn clean package -DskipTests

# Use Maven cache
mvn clean install -o

# Parallel builds
mvn -T 1C clean install
```

### 2. Faster Database Queries
```bash
# Check indexes
SELECT * FROM pg_stat_user_indexes;

# Explain query plan
EXPLAIN ANALYZE SELECT * FROM users WHERE email = 'test@example.com';
```

### 3. AI Model Inference
```python
# Enable FP16 precision
model = model.half()

# Batch processing
batch_size = 4
outputs = model(batch_of_images)
```

---

## Contributing Workflow

### 1. Create Feature Branch
```bash
git checkout -b feature/my-feature
```

### 2. Make Changes
```bash
# Edit files
# Run tests
npm test / mvn test / pytest

# Commit
git add .
git commit -m "feat: add new feature"
```

### 3. Push & Create PR
```bash
git push origin feature/my-feature

# Create PR on GitHub
```

### 4. CI/CD Checks
- GitHub Actions runs tests
- Code review required
- Merge to main triggers deployment

---

## Environment Variables

### Backend
```bash
# Database
DATABASE_URL=postgresql://admin:password@localhost:5432/tryon_db
REDIS_URL=redis://localhost:6379

# JWT
JWT_SECRET=your-super-secret-key-change-in-production

# External APIs
RAZORPAY_KEY=your-razorpay-key
OAUTH_GOOGLE_CLIENT_ID=your-google-id
AWS_ACCESS_KEY_ID=your-aws-key
AWS_SECRET_ACCESS_KEY=your-aws-secret
S3_BUCKET=your-s3-bucket
```

### AI Service
```bash
# Redis
REDIS_URL=redis://localhost:6379

# Logging
LOG_LEVEL=INFO

# Model paths
MODEL_PATH=/models
```

---

## Resources

### Documentation
- [Architecture](./architecture/ARCHITECTURE.md)
- [API Docs](./backend/API_DOCS.md)
- [Database Schema](./architecture/DATABASE_SCHEMA.md)
- [AI Service Guide](./architecture/AI_SERVICE.md)

### External Resources
- [Spring Boot Docs](https://spring.io/projects/spring-boot)
- [FastAPI Docs](https://fastapi.tiangolo.com/)
- [React Native Docs](https://reactnative.dev/)
- [PostgreSQL Docs](https://www.postgresql.org/docs/)
- [Docker Docs](https://docs.docker.com/)

### Community
- GitHub Issues: Report bugs and suggest features
- GitHub Discussions: Ask questions
- Slack Channel: Chat with team

---

## Next Steps

1. **Understand Architecture**: Read [ARCHITECTURE.md](./architecture/ARCHITECTURE.md)
2. **Learn API Design**: Review [API_DOCS.md](./backend/API_DOCS.md)
3. **Explore Database**: Study [DATABASE_SCHEMA.md](./architecture/DATABASE_SCHEMA.md)
4. **Deploy locally**: Follow [AWS_DEPLOYMENT.md](./deployment/AWS_DEPLOYMENT.md)
5. **Set up CI/CD**: Configure [CI_CD.md](./deployment/CI_CD.md)

---

## Getting Help

- Check documentation first
- Search GitHub issues
- Ask in GitHub Discussions
- Reach out to team on Slack

---

## Quick Commands Reference

```bash
# Development
docker-compose up -d              # Start all services
docker-compose down               # Stop all services
docker-compose logs -f            # View logs

# Backend
cd backend && mvn test            # Run tests
cd backend && mvn spring-boot:run # Start service

# AI Service
cd ai-service && pytest -v        # Run tests
cd ai-service && python -m uvicorn src.main:app --reload

# Frontend
cd frontend && npm test           # Run tests
cd frontend && npm start          # Start development

# Database
docker exec -it tryon-postgres psql -U admin -d tryon_db
docker exec -it tryon-mongodb mongosh

# Cleanup
docker system prune -a            # Remove unused images
docker volume prune               # Remove unused volumes
docker-compose down -v            # Reset everything
```

---

**Happy coding! 🎉**

For questions, check the [FAQ](./FAQ.md) or open an issue on GitHub.
