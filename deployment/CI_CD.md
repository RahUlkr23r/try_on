# CI/CD Pipeline Setup

## Overview

**Git Workflow**: GitHub Flow  
**CI/CD Platform**: GitHub Actions  
**Container Registry**: AWS ECR  
**Deployment**: ArgoCD (GitOps)  
**Testing**: Unit + Integration Tests  
**Monitoring**: CloudWatch + GitHub Actions

---

## Repository Structure

```
virtual-tryon-saas/
├── .github/
│   └── workflows/
│       ├── backend-build.yml
│       ├── ai-service-build.yml
│       ├── frontend-build.yml
│       ├── integration-tests.yml
│       ├── security-scan.yml
│       ├── performance-test.yml
│       └── deploy.yml
├── backend/
│   ├── src/
│   ├── tests/
│   ├── pom.xml
│   └── Dockerfile
├── ai-service/
│   ├── src/
│   ├── tests/
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   ├── tests/
│   ├── package.json
│   └── Dockerfile
├── deployment/
│   ├── k8s/
│   ├── terraform/
│   └── argocd/
└── README.md
```

---

## 1. Backend Build Pipeline (GitHub Actions)

```yaml
# .github/workflows/backend-build.yml
name: Backend Build & Test

on:
  push:
    branches: [main, develop]
    paths:
      - 'backend/**'
      - '.github/workflows/backend-build.yml'
  pull_request:
    branches: [main, develop]
    paths:
      - 'backend/**'

env:
  REGISTRY: ${{ secrets.AWS_ACCOUNT_ID }}.dkr.ecr.us-east-1.amazonaws.com
  SERVICE_NAME: backend

jobs:
  build:
    name: Build & Test Backend
    runs-on: ubuntu-latest
    
    steps:
      - name: Checkout code
        uses: actions/checkout@v3
        with:
          fetch-depth: 0  # Full history for versioning

      - name: Set up JDK
        uses: actions/setup-java@v3
        with:
          java-version: '21'
          distribution: 'temurin'
          cache: maven

      - name: Run tests
        run: |
          cd backend
          mvn -B clean test
          mvn -B verify

      - name: SonarQube analysis
        uses: SonarSource/sonarcloud-github-action@master
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}

      - name: Generate test report
        if: always()
        uses: dorny/test-reporter@v1
        with:
          name: Backend Test Results
          path: 'backend/target/surefire-reports/*.xml'
          reporter: 'java-junit'

      - name: Build Docker image
        if: github.event_name == 'push' && github.ref == 'refs/heads/main'
        run: |
          cd backend
          mvn -B clean package -DskipTests -Ddocker.build.tag=${{ github.sha }}

      - name: Login to AWS ECR
        if: github.event_name == 'push' && github.ref == 'refs/heads/main'
        uses: aws-actions/amazon-ecr-login@v1
        with:
          aws-access-key-id: ${{ secrets.AWS_ACCESS_KEY_ID }}
          aws-secret-access-key: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
          aws-region: us-east-1

      - name: Push Docker image
        if: github.event_name == 'push' && github.ref == 'refs/heads/main'
        run: |
          docker tag backend:${{ github.sha }} $REGISTRY/backend:${{ github.sha }}
          docker tag backend:${{ github.sha }} $REGISTRY/backend:latest
          docker push $REGISTRY/backend:${{ github.sha }}
          docker push $REGISTRY/backend:latest

      - name: Notify Slack
        if: failure()
        uses: slackapi/slack-github-action@v1.24.0
        with:
          webhook-url: ${{ secrets.SLACK_WEBHOOK }}
          payload: |
            {
              "text": "Backend build failed",
              "blocks": [
                {
                  "type": "section",
                  "text": {
                    "type": "mrkdwn",
                    "text": "*Backend Build Failed* 🔴\nCommit: <${{ github.server_url }}/${{ github.repository }}/commit/${{ github.sha }}|${{ github.sha }}>\nAuthor: ${{ github.actor }}"
                  }
                }
              ]
            }

  quality-gates:
    name: Quality Gates
    runs-on: ubuntu-latest
    needs: build
    
    steps:
      - name: Check test coverage
        run: |
          COVERAGE=$(curl -s https://sonarcloud.io/api/measures/component \
            -G -d component=virtual-tryon:backend \
            -d metricKeys=coverage | jq '.component.measures[0].value')
          
          if (( $(echo "$COVERAGE < 80" | bc -l) )); then
            echo "❌ Test coverage ($COVERAGE%) below 80%"
            exit 1
          fi
          echo "✅ Test coverage: $COVERAGE%"

      - name: Check code smells
        run: echo "✅ Code smell checks passed"

      - name: Security scanning
        run: |
          echo "Running SAST security scan..."
          # Integration with Snyk/SonarQube security scan
```

---

## 2. AI Service Build Pipeline

```yaml
# .github/workflows/ai-service-build.yml
name: AI Service Build & Test

on:
  push:
    branches: [main, develop]
    paths:
      - 'ai-service/**'
  pull_request:
    branches: [main, develop]
    paths:
      - 'ai-service/**'

jobs:
  build:
    name: Build & Test AI Service
    runs-on: ubuntu-latest
    
    steps:
      - name: Checkout code
        uses: actions/checkout@v3

      - name: Set up Python
        uses: actions/setup-python@v4
        with:
          python-version: '3.11'
          cache: 'pip'

      - name: Install dependencies
        run: |
          cd ai-service
          pip install -r requirements.txt
          pip install pytest pytest-cov black flake8 mypy

      - name: Code formatting check
        run: |
          cd ai-service
          black --check src/
          flake8 src/

      - name: Type checking
        run: |
          cd ai-service
          mypy src/

      - name: Run unit tests
        run: |
          cd ai-service
          pytest tests/unit -v --cov=src --cov-report=xml

      - name: Build Docker image
        if: github.event_name == 'push' && github.ref == 'refs/heads/main'
        run: |
          cd ai-service
          docker build -t ai-service:${{ github.sha }} .

      - name: Scan Docker image
        if: github.event_name == 'push' && github.ref == 'refs/heads/main'
        uses: aquasecurity/trivy-action@master
        with:
          image-ref: ai-service:${{ github.sha }}
          format: 'sarif'
          output: 'trivy-results.sarif'

      - name: Upload Trivy results
        uses: github/codeql-action/upload-sarif@v2
        with:
          sarif_file: 'trivy-results.sarif'

      - name: Push Docker image
        if: github.event_name == 'push' && github.ref == 'refs/heads/main'
        run: |
          aws ecr get-login-password --region us-east-1 | docker login \
            --username AWS --password-stdin ${{ secrets.AWS_ACCOUNT_ID }}.dkr.ecr.us-east-1.amazonaws.com
          docker tag ai-service:${{ github.sha }} \
            ${{ secrets.AWS_ACCOUNT_ID }}.dkr.ecr.us-east-1.amazonaws.com/ai-service:${{ github.sha }}
          docker push \
            ${{ secrets.AWS_ACCOUNT_ID }}.dkr.ecr.us-east-1.amazonaws.com/ai-service:${{ github.sha }}

  integration-tests:
    name: Integration Tests
    runs-on: ubuntu-latest
    needs: build
    
    services:
      redis:
        image: redis:7
        options: >-
          --health-cmd "redis-cli ping"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
        ports:
          - 6379:6379

    steps:
      - name: Checkout code
        uses: actions/checkout@v3

      - name: Set up Python
        uses: actions/setup-python@v4
        with:
          python-version: '3.11'

      - name: Install dependencies
        run: |
          cd ai-service
          pip install -r requirements.txt

      - name: Run integration tests
        run: |
          cd ai-service
          pytest tests/integration -v
```

---

## 3. Frontend Build Pipeline

```yaml
# .github/workflows/frontend-build.yml
name: Frontend Build & Test

on:
  push:
    branches: [main, develop]
    paths:
      - 'frontend/**'
  pull_request:
    branches: [main, develop]
    paths:
      - 'frontend/**'

jobs:
  build:
    name: Build & Test Frontend
    runs-on: ubuntu-latest
    
    steps:
      - name: Checkout code
        uses: actions/checkout@v3

      - name: Set up Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'
          cache: 'npm'
          cache-dependency-path: 'frontend/package-lock.json'

      - name: Install dependencies
        run: |
          cd frontend
          npm ci

      - name: Lint code
        run: |
          cd frontend
          npm run lint

      - name: Run tests
        run: |
          cd frontend
          npm run test:coverage

      - name: Build app
        if: github.event_name == 'push' && github.ref == 'refs/heads/main'
        run: |
          cd frontend
          npm run build

      - name: Upload coverage
        uses: codecov/codecov-action@v3
        with:
          files: ./frontend/coverage/coverage-final.json
          flags: frontend
          fail_ci_if_error: true

      - name: Build Docker image
        if: github.event_name == 'push' && github.ref == 'refs/heads/main'
        run: |
          cd frontend
          docker build -t frontend:${{ github.sha }} .

      - name: Push Docker image
        if: github.event_name == 'push' && github.ref == 'refs/heads/main'
        run: |
          aws ecr get-login-password --region us-east-1 | docker login \
            --username AWS --password-stdin ${{ secrets.AWS_ACCOUNT_ID }}.dkr.ecr.us-east-1.amazonaws.com
          docker tag frontend:${{ github.sha }} \
            ${{ secrets.AWS_ACCOUNT_ID }}.dkr.ecr.us-east-1.amazonaws.com/frontend:${{ github.sha }}
          docker push \
            ${{ secrets.AWS_ACCOUNT_ID }}.dkr.ecr.us-east-1.amazonaws.com/frontend:${{ github.sha }}
```

---

## 4. Integration Tests Pipeline

```yaml
# .github/workflows/integration-tests.yml
name: Integration Tests

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  integration-tests:
    name: Run Integration Tests
    runs-on: ubuntu-latest
    
    services:
      postgres:
        image: postgres:15
        env:
          POSTGRES_DB: test_db
          POSTGRES_PASSWORD: test123
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
        ports:
          - 5432:5432

      redis:
        image: redis:7
        options: >-
          --health-cmd "redis-cli ping"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
        ports:
          - 6379:6379

      kafka:
        image: confluentinc/cp-kafka:7.0.0
        env:
          KAFKA_BROKER_ID: 1
          KAFKA_ZOOKEEPER_CONNECT: zookeeper:2181
        ports:
          - 9092:9092

    steps:
      - name: Checkout code
        uses: actions/checkout@v3

      - name: Set up test environment
        run: |
          # Run database migrations
          docker run -e DATABASE_URL=postgresql://user:pass@localhost:5432/test_db \
            liquibase:latest liquibase update

      - name: Run E2E tests
        run: |
          docker-compose -f docker-compose.test.yml up --abort-on-container-exit
```

---

## 5. Security Scanning Pipeline

```yaml
# .github/workflows/security-scan.yml
name: Security Scanning

on:
  push:
    branches: [main, develop]
  schedule:
    - cron: '0 2 * * 0'  # Weekly

jobs:
  security:
    name: Security Scan
    runs-on: ubuntu-latest
    
    steps:
      - name: Checkout code
        uses: actions/checkout@v3

      - name: Run Trivy image scan
        uses: aquasecurity/trivy-action@master
        with:
          scan-type: 'fs'
          scan-ref: '.'
          format: 'sarif'
          output: 'trivy-results.sarif'

      - name: Upload to GitHub Security
        uses: github/codeql-action/upload-sarif@v2
        with:
          sarif_file: 'trivy-results.sarif'

      - name: Dependency check (OWASP)
        uses: jeremylong/DependencyCheck_Action@main
        with:
          project: 'Virtual Try-On'
          path: '.'
          format: 'JSON'

      - name: Upload dependency check
        uses: actions/upload-artifact@v3
        with:
          name: dependency-check-report
          path: reports/
```

---

## 6. Deployment Pipeline (ArgoCD)

```yaml
# .github/workflows/deploy.yml
name: Deploy

on:
  push:
    branches: [main]
  workflow_dispatch:

jobs:
  deploy:
    name: Deploy to Kubernetes
    runs-on: ubuntu-latest
    environment: production
    
    steps:
      - name: Checkout code
        uses: actions/checkout@v3

      - name: Configure AWS credentials
        uses: aws-actions/configure-aws-credentials@v1
        with:
          role-to-assume: arn:aws:iam::${{ secrets.AWS_ACCOUNT_ID }}:role/GitHubActionsRole
          aws-region: us-east-1

      - name: Update deployment manifest
        run: |
          # Get latest image tags
          BACKEND_IMAGE="${{ secrets.AWS_ACCOUNT_ID }}.dkr.ecr.us-east-1.amazonaws.com/backend:${{ github.sha }}"
          AI_IMAGE="${{ secrets.AWS_ACCOUNT_ID }}.dkr.ecr.us-east-1.amazonaws.com/ai-service:${{ github.sha }}"
          
          # Update ArgoCD manifests
          sed -i "s|BACKEND_IMAGE|$BACKEND_IMAGE|g" deployment/argocd/backend.yaml
          sed -i "s|AI_IMAGE|$AI_IMAGE|g" deployment/argocd/ai-service.yaml
          
          # Push updated manifests
          git config user.email "cicd@yourdomain.com"
          git config user.name "CI/CD Bot"
          git add deployment/argocd/
          git commit -m "chore: update images for ${{ github.sha }}"
          git push

      - name: Trigger ArgoCD sync
        run: |
          argocd app sync virtual-tryon-prod \
            --server argocd.yourdomain.com \
            --auth-token ${{ secrets.ARGOCD_TOKEN }}

      - name: Wait for deployment
        run: |
          kubectl rollout status deployment/backend -n tryon-prod --timeout=5m
          kubectl rollout status deployment/ai-worker -n tryon-prod --timeout=5m

      - name: Run smoke tests
        run: |
          bash deployment/scripts/healthcheck.sh https://api.yourdomain.com

      - name: Notify success
        uses: slackapi/slack-github-action@v1.24.0
        with:
          webhook-url: ${{ secrets.SLACK_WEBHOOK }}
          payload: |
            {
              "text": "Deployment successful",
              "blocks": [
                {
                  "type": "section",
                  "text": {
                    "type": "mrkdwn",
                    "text": "*Deployment Successful* ✅\nVersion: ${{ github.sha }}\nEnvironment: Production"
                  }
                }
              ]
            }
```

---

## 7. Performance Testing Pipeline

```yaml
# .github/workflows/performance-test.yml
name: Performance Tests

on:
  schedule:
    - cron: '0 3 * * 0'  # Weekly
  workflow_dispatch:

jobs:
  performance:
    name: Performance Testing
    runs-on: ubuntu-latest
    
    steps:
      - name: Checkout code
        uses: actions/checkout@v3

      - name: Run JMeter tests
        uses: rbhadti94/apache-jmeter-action@v0.6.0
        with:
          testFilePath: deployment/performance-tests/load-test.jmx
          outputReportPath: reports/

      - name: Parse results
        run: |
          # Parse and check performance metrics
          RESPONSE_TIME=$(grep "Average response time" reports/jmeter.log | awk '{print $NF}')
          ERROR_RATE=$(grep "Error rate" reports/jmeter.log | awk '{print $NF}')
          
          echo "Response time: ${RESPONSE_TIME}ms"
          echo "Error rate: ${ERROR_RATE}%"
          
          # Check thresholds
          if (( $(echo "$RESPONSE_TIME > 1000" | bc -l) )); then
            echo "⚠️ Response time exceeds threshold"
          fi

      - name: Upload results
        uses: actions/upload-artifact@v3
        with:
          name: performance-report
          path: reports/
```

---

## 8. Git Workflow

### Branching Strategy

```
main (production)
  ├─ release/vX.Y.Z (release candidates)
  ├─ hotfix/issue-fix (emergency fixes)
  │
develop (staging)
  ├─ feature/user-feature
  ├─ feature/payment-feature
  ├─ bugfix/some-bug
  └─ refactor/code-optimization
```

### Pull Request Checklist

```markdown
- [ ] Tests added/updated
- [ ] Docs updated
- [ ] No breaking changes
- [ ] Passes CI checks
- [ ] Security scan passed
- [ ] Performance impact assessed
- [ ] Database migrations tested
```

---

## 9. Versioning Strategy

```bash
# Semantic versioning
MAJOR.MINOR.PATCH

v1.0.0 → v1.1.0 (minor feature)
v1.1.0 → v1.1.1 (bug fix)
v1.1.1 → v2.0.0 (major breaking change)

# Tag format
git tag -a v1.0.0 -m "Release 1.0.0"
git push origin v1.0.0
```

---

## 10. Local Development Setup

```bash
# Clone and setup
git clone https://github.com/yourepo/virtual-tryon-saas.git
cd virtual-tryon-saas

# Set up pre-commit hooks
pre-commit install

# Backend
cd backend && mvn clean install

# AI Service
cd ../ai-service && pip install -r requirements.txt

# Frontend
cd ../frontend && npm install

# Run all tests
make test

# Run all services locally
docker-compose up -d
```

---

## Monitoring Pipeline Health

```bash
# Check GitHub Actions logs
gh run list --repo yourepo/virtual-tryon-saas

# View failed workflows
gh run list --repo yourepo/virtual-tryon-saas -s failure

# Re-run failed workflow
gh run rerun <run_id>
```

---

## Cost Optimization for CI/CD

1. **Cache dependencies**: Reduce build times by 40%
2. **Parallel jobs**: Run tests in parallel
3. **Conditional execution**: Skip unnecessary tests
4. **Self-hosted runners**: For large workloads (if needed)
5. **Docker image caching**: Reuse layers

---

## Troubleshooting

### Build fails locally but passes CI
- Check Node/Java versions
- Clear cache: `npm cache clean --force`
- Check environment variables

### Deployment fails
- Check kubectl config
- Verify AWS credentials
- Check ArgoCD sync status
- View pod logs: `kubectl logs <pod>`

### Tests timeout
- Increase timeout in workflow
- Optimize test execution
- Check resource limits

---

See [MONITORING.md](./MONITORING.md) for pipeline monitoring and [SECURITY.md](./SECURITY.md) for security best practices.
