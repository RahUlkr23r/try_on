# AWS Deployment Guide

## Pre-Deployment Checklist

- [ ] AWS Account created with billing alerts
- [ ] IAM user with programmatic access
- [ ] AWS CLI configured (`aws configure`)
- [ ] Terraform installed (1.6+)
- [ ] Docker installed for local testing
- [ ] Kubectl installed
- [ ] All secrets prepared:
  - Database credentials
  - API keys (Razorpay, OAuth providers, etc.)
  - JWT secret key
  - AWS access keys
  - SSL certificates

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│         AWS Account (Multi-AZ Deployment)              │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  Region: us-east-1                                     │
│  ┌──────────────────────────────────────────────────┐  │
│  │ VPC: 10.0.0.0/16                                │  │
│  │ ┌─────────────────────────────────────────────┐ │  │
│  │ │ AZ: us-east-1a                             │ │  │
│  │ │ Public Subnet: 10.0.1.0/24                 │ │  │
│  │ │ Private Subnet: 10.0.10.0/24               │ │  │
│  │ │ ┌─────────────────────────────────────┐   │ │  │
│  │ │ │ EKS Cluster Nodes                   │   │ │  │
│  │ │ │ - API Servers (t3.xlarge)          │   │ │  │
│  │ │ │ - AI Workers (g4dn.xlarge)         │   │ │  │
│  │ │ └─────────────────────────────────────┘   │ │  │
│  │ └─────────────────────────────────────────────┘ │  │
│  │ ┌─────────────────────────────────────────────┐ │  │
│  │ │ AZ: us-east-1b (Replica)                   │ │  │
│  │ │ Private Subnet: 10.0.20.0/24               │ │  │
│  │ └─────────────────────────────────────────────┘ │  │
│  │ ┌─────────────────────────────────────────────┐ │  │
│  │ │ AZ: us-east-1c (Replica)                   │ │  │
│  │ │ Private Subnet: 10.0.30.0/24               │ │  │
│  │ └─────────────────────────────────────────────┘ │  │
│  └──────────────────────────────────────────────────┘  │
│                                                          │
│  ┌──────────────────────────────────────────────────┐  │
│  │ RDS: PostgreSQL (Multi-AZ)                      │  │
│  │ Primary: us-east-1a                            │  │
│  │ Standby: us-east-1b (automatic failover)      │  │
│  └──────────────────────────────────────────────────┘  │
│                                                          │
│  ┌──────────────────────────────────────────────────┐  │
│  │ ElastiCache: Redis (3-node cluster)             │  │
│  └──────────────────────────────────────────────────┘  │
│                                                          │
│  ┌──────────────────────────────────────────────────┐  │
│  │ MSK: Kafka Cluster (3 brokers)                  │  │
│  └──────────────────────────────────────────────────┘  │
│                                                          │
│  ┌──────────────────────────────────────────────────┐  │
│  │ DocumentDB: MongoDB (Multi-AZ)                  │  │
│  └──────────────────────────────────────────────────┘  │
│                                                          │
│  ┌──────────────────────────────────────────────────┐  │
│  │ S3 Buckets: Images, Logs, Backups               │  │
│  └──────────────────────────────────────────────────┘  │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

---

## Step 1: Infrastructure Setup with Terraform

### Directory Structure

```
deployment/
├── terraform/
│   ├── main.tf
│   ├── variables.tf
│   ├── outputs.tf
│   ├── vpc.tf
│   ├── eks.tf
│   ├── rds.tf
│   ├── elasticache.tf
│   ├── msk.tf
│   ├── documentdb.tf
│   ├── s3.tf
│   ├── iam.tf
│   └── terraform.tfvars
├── kubernetes/
│   ├── namespace.yml
│   ├── configmap.yml
│   ├── secrets.yml
│   ├── api-gateway.yml
│   ├── services.yml
│   ├── ai-workers.yml
│   └── ingress.yml
├── scripts/
│   ├── deploy.sh
│   ├── setup-rds.sh
│   ├── setup-documentdb.sh
│   └── healthcheck.sh
└── monitoring/
    ├── prometheus.yml
    ├── grafana.yml
    └── alerts.yml
```

### 1.1 VPC Setup (vpc.tf)

```hcl
# deployment/terraform/vpc.tf
provider "aws" {
  region = var.aws_region
}

# VPC
resource "aws_vpc" "main" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name        = "${var.project_name}-vpc"
    Environment = var.environment
  }
}

# Public Subnets (for ALB)
resource "aws_subnet" "public" {
  count                   = 3
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.0.${count.index + 1}.0/24"
  availability_zone       = data.aws_availability_zones.available.names[count.index]
  map_public_ip_on_launch = true

  tags = {
    Name = "${var.project_name}-public-subnet-${count.index + 1}"
  }
}

# Private Subnets (for EKS)
resource "aws_subnet" "private" {
  count             = 3
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.${count.index + 10}.0/24"
  availability_zone = data.aws_availability_zones.available.names[count.index]

  tags = {
    Name = "${var.project_name}-private-subnet-${count.index + 1}"
  }
}

# Internet Gateway
resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id

  tags = {
    Name = "${var.project_name}-igw"
  }
}

# NAT Gateway (for private subnet internet access)
resource "aws_nat_gateway" "main" {
  count         = 3
  allocation_id = aws_eip.nat[count.index].id
  subnet_id     = aws_subnet.public[count.index].id

  depends_on = [aws_internet_gateway.main]

  tags = {
    Name = "${var.project_name}-nat-${count.index + 1}"
  }
}

resource "aws_eip" "nat" {
  count  = 3
  domain = "vpc"

  tags = {
    Name = "${var.project_name}-eip-${count.index + 1}"
  }
}

# Route Tables
resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block      = "0.0.0.0/0"
    gateway_id      = aws_internet_gateway.main.id
  }

  tags = {
    Name = "${var.project_name}-public-rt"
  }
}

resource "aws_route_table_association" "public" {
  count          = 3
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}

resource "aws_route_table" "private" {
  count  = 3
  vpc_id = aws_vpc.main.id

  route {
    cidr_block     = "0.0.0.0/0"
    nat_gateway_id = aws_nat_gateway.main[count.index].id
  }

  tags = {
    Name = "${var.project_name}-private-rt-${count.index + 1}"
  }
}

resource "aws_route_table_association" "private" {
  count          = 3
  subnet_id      = aws_subnet.private[count.index].id
  route_table_id = aws_route_table.private[count.index].id
}

# Security Groups
resource "aws_security_group" "alb" {
  name   = "${var.project_name}-alb-sg"
  vpc_id = aws_vpc.main.id

  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${var.project_name}-alb-sg"
  }
}

resource "aws_security_group" "eks_nodes" {
  name   = "${var.project_name}-eks-sg"
  vpc_id = aws_vpc.main.id

  ingress {
    from_port       = 0
    to_port         = 65535
    protocol        = "tcp"
    security_groups = [aws_security_group.alb.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${var.project_name}-eks-sg"
  }
}
```

### 1.2 EKS Cluster Setup (eks.tf)

```hcl
# deployment/terraform/eks.tf

# EKS Cluster
resource "aws_eks_cluster" "main" {
  name            = "${var.project_name}-cluster"
  version         = "1.28"
  role_arn        = aws_iam_role.eks_cluster_role.arn
  
  vpc_config {
    subnet_ids              = concat(aws_subnet.public[*].id, aws_subnet.private[*].id)
    security_groups         = [aws_security_group.eks_nodes.id]
    endpoint_private_access = true
    endpoint_public_access  = true
  }

  depends_on = [
    aws_iam_role_policy_attachment.eks_cluster_policy,
    aws_iam_role_policy_attachment.eks_vpc_resource_controller
  ]

  tags = {
    Name = "${var.project_name}-eks-cluster"
  }
}

# Node Group for API Servers (compute-optimized)
resource "aws_eks_node_group" "api_servers" {
  cluster_name    = aws_eks_cluster.main.name
  node_group_name = "${var.project_name}-api-servers"
  node_role_arn   = aws_iam_role.eks_node_role.arn
  subnet_ids      = aws_subnet.private[*].id

  scaling_config {
    desired_size = 3
    max_size     = 10
    min_size     = 2
  }

  instance_types = ["t3.xlarge"]
  disk_size      = 50

  tags = {
    Name = "${var.project_name}-api-servers"
  }
}

# Node Group for AI Workers (GPU)
resource "aws_eks_node_group" "ai_workers" {
  cluster_name    = aws_eks_cluster.main.name
  node_group_name = "${var.project_name}-ai-workers"
  node_role_arn   = aws_iam_role.eks_node_role.arn
  subnet_ids      = aws_subnet.private[*].id

  scaling_config {
    desired_size = 3
    max_size     = 20
    min_size     = 1
  }

  instance_types = ["g4dn.xlarge"]
  disk_size      = 100

  # GPU support
  ami_type = "AL2_x86_64_GPU"

  tags = {
    Name = "${var.project_name}-ai-workers"
  }
}

# OIDC Provider for IRSA (IAM Roles for Service Accounts)
data "tls_certificate" "cluster" {
  url = aws_eks_cluster.main.identity[0].oidc[0].issuer
}

resource "aws_iam_openid_connect_provider" "cluster" {
  client_id_list  = ["sts.amazonaws.com"]
  thumbprint_list = [data.tls_certificate.cluster.certificates[0].sha1_fingerprint]
  url             = aws_eks_cluster.main.identity[0].oidc[0].issuer

  tags = {
    Name = "${var.project_name}-oidc"
  }
}

# IAM Role for EKS Cluster
resource "aws_iam_role" "eks_cluster_role" {
  name = "${var.project_name}-eks-cluster-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "eks.amazonaws.com"
        }
      }
    ]
  })
}

resource "aws_iam_role_policy_attachment" "eks_cluster_policy" {
  policy_arn = "arn:aws:iam::aws:policy/AmazonEKSClusterPolicy"
  role       = aws_iam_role.eks_cluster_role.name
}

resource "aws_iam_role_policy_attachment" "eks_vpc_resource_controller" {
  policy_arn = "arn:aws:iam::aws:policy/AmazonEKSVPCResourceController"
  role       = aws_iam_role.eks_cluster_role.name
}

# IAM Role for EKS Nodes
resource "aws_iam_role" "eks_node_role" {
  name = "${var.project_name}-eks-node-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "ec2.amazonaws.com"
        }
      }
    ]
  })
}

resource "aws_iam_role_policy_attachment" "eks_worker_node_policy" {
  policy_arn = "arn:aws:iam::aws:policy/AmazonEKSWorkerNodePolicy"
  role       = aws_iam_role.eks_node_role.name
}

resource "aws_iam_role_policy_attachment" "eks_cni_policy" {
  policy_arn = "arn:aws:iam::aws:policy/AmazonEKS_CNI_Policy"
  role       = aws_iam_role.eks_node_role.name
}

resource "aws_iam_role_policy_attachment" "eks_container_registry_policy" {
  policy_arn = "arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryReadOnly"
  role       = aws_iam_role.eks_node_role.name
}

# Custom policy for S3 access
resource "aws_iam_role_policy" "s3_access" {
  name = "${var.project_name}-s3-access"
  role = aws_iam_role.eks_node_role.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "s3:GetObject",
          "s3:PutObject",
          "s3:DeleteObject",
          "s3:ListBucket"
        ]
        Resource = [
          "${aws_s3_bucket.app_bucket.arn}",
          "${aws_s3_bucket.app_bucket.arn}/*"
        ]
      }
    ]
  })
}

# ALB
resource "aws_lb" "main" {
  name               = "${var.project_name}-alb"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [aws_security_group.alb.id]
  subnets            = aws_subnet.public[*].id

  tags = {
    Name = "${var.project_name}-alb"
  }
}

# ALB Target Group
resource "aws_lb_target_group" "main" {
  name        = "${var.project_name}-tg"
  port        = 8080
  protocol    = "HTTP"
  vpc_id      = aws_vpc.main.id
  target_type = "ip"

  health_check {
    healthy_threshold   = 2
    unhealthy_threshold = 2
    timeout             = 3
    interval            = 30
    path                = "/health"
    matcher             = "200"
  }

  tags = {
    Name = "${var.project_name}-tg"
  }
}

# ALB Listener
resource "aws_lb_listener" "main" {
  load_balancer_arn = aws_lb.main.arn
  port              = "80"
  protocol          = "HTTP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.main.arn
  }
}

output "eks_cluster_endpoint" {
  value = aws_eks_cluster.main.endpoint
}

output "eks_cluster_name" {
  value = aws_eks_cluster.main.name
}

output "alb_dns_name" {
  value = aws_lb.main.dns_name
}
```

### 1.3 RDS PostgreSQL (rds.tf)

```hcl
# deployment/terraform/rds.tf

resource "aws_db_subnet_group" "main" {
  name       = "${var.project_name}-db-subnet-group"
  subnet_ids = aws_subnet.private[*].id

  tags = {
    Name = "${var.project_name}-db-subnet-group"
  }
}

resource "aws_security_group" "rds" {
  name   = "${var.project_name}-rds-sg"
  vpc_id = aws_vpc.main.id

  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.eks_nodes.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${var.project_name}-rds-sg"
  }
}

resource "aws_db_instance" "main" {
  identifier            = "${var.project_name}-db"
  engine               = "postgres"
  engine_version       = "15.3"
  instance_class       = "db.r6i.2xlarge"
  allocated_storage    = 100
  storage_type         = "gp3"
  storage_encrypted    = true
  multi_az             = true
  publicly_accessible  = false

  db_name  = var.db_name
  username = var.db_username
  password = var.db_password

  db_subnet_group_name   = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.rds.id]

  backup_retention_period = 30
  backup_window           = "03:00-04:00"
  maintenance_window      = "sun:04:00-sun:05:00"
  
  skip_final_snapshot         = false
  final_snapshot_identifier   = "${var.project_name}-final-snapshot"
  copy_tags_to_snapshot       = true

  enabled_cloudwatch_logs_exports = ["postgresql"]

  tags = {
    Name = "${var.project_name}-postgres"
  }
}

# Read replica for high availability
resource "aws_db_instance" "read_replica" {
  count              = 1
  identifier         = "${var.project_name}-db-read-replica"
  replicate_source_db = aws_db_instance.main.identifier
  instance_class    = "db.r6i.xlarge"
  
  skip_final_snapshot = true

  tags = {
    Name = "${var.project_name}-postgres-read-replica"
  }
}

output "rds_endpoint" {
  value = aws_db_instance.main.endpoint
}

output "rds_reader_endpoint" {
  value = aws_db_instance.main.reader_endpoint
}
```

### 1.4 ElastiCache Redis (elasticache.tf)

```hcl
# deployment/terraform/elasticache.tf

resource "aws_elasticache_subnet_group" "main" {
  name       = "${var.project_name}-redis-subnet-group"
  subnet_ids = aws_subnet.private[*].id
}

resource "aws_security_group" "redis" {
  name   = "${var.project_name}-redis-sg"
  vpc_id = aws_vpc.main.id

  ingress {
    from_port       = 6379
    to_port         = 6379
    protocol        = "tcp"
    security_groups = [aws_security_group.eks_nodes.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${var.project_name}-redis-sg"
  }
}

resource "aws_elasticache_cluster" "main" {
  cluster_id           = "${var.project_name}-redis"
  engine               = "redis"
  node_type            = "cache.r6g.xlarge"
  num_cache_nodes      = 3
  parameter_group_name = "default.redis7"
  engine_version       = "7.0"
  port                 = 6379
  
  subnet_group_name       = aws_elasticache_subnet_group.main.name
  security_group_ids      = [aws_security_group.redis.id]
  automatic_failover_enabled = true
  
  at_rest_encryption_enabled = true
  transit_encryption_enabled = false  # Enable after API gateway update
  
  multi_az_enabled = true
  
  snapshot_retention_limit = 7
  snapshot_window          = "03:00-05:00"
  maintenance_window       = "sun:05:00-sun:07:00"

  log_delivery_configuration {
    destination      = aws_cloudwatch_log_group.redis.name
    destination_type = "cloudwatch-logs"
    log_format       = "json"
    enabled          = true
  }

  tags = {
    Name = "${var.project_name}-redis"
  }
}

resource "aws_cloudwatch_log_group" "redis" {
  name              = "/aws/elasticache/${var.project_name}-redis"
  retention_in_days = 7
}

output "redis_endpoint" {
  value = aws_elasticache_cluster.main.cache_nodes[0].address
}

output "redis_port" {
  value = aws_elasticache_cluster.main.port
}
```

### 1.5 S3 Buckets (s3.tf)

```hcl
# deployment/terraform/s3.tf

resource "aws_s3_bucket" "app_bucket" {
  bucket = "${var.project_name}-app-${data.aws_caller_identity.current.account_id}"

  tags = {
    Name = "${var.project_name}-app-bucket"
  }
}

resource "aws_s3_bucket_versioning" "app_bucket" {
  bucket = aws_s3_bucket.app_bucket.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_public_access_block" "app_bucket" {
  bucket = aws_s3_bucket.app_bucket.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "app_bucket" {
  bucket = aws_s3_bucket.app_bucket.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# CloudFront distribution for CDN
resource "aws_cloudfront_distribution" "app" {
  origin {
    domain_name = aws_s3_bucket.app_bucket.bucket_regional_domain_name
    origin_id   = "S3-AppBucket"

    s3_origin_config {
      origin_access_identity = aws_cloudfront_origin_access_identity.app.cloudfront_access_identity_path
    }
  }

  enabled = true
  default_root_object = "index.html"

  default_cache_behavior {
    cache_policy_id = "658327ea-f89d-4fab-a63d-7e88639e58f6"  # CachingOptimized
    compress        = true

    allowed_methods = ["GET", "HEAD", "OPTIONS"]
    cached_methods  = ["GET", "HEAD"]

    forwarded_values {
      query_string = false

      cookies {
        forward = "none"
      }
    }

    viewer_protocol_policy = "redirect-to-https"
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  tags = {
    Name = "${var.project_name}-cdn"
  }
}

resource "aws_cloudfront_origin_access_identity" "app" {
  comment = "${var.project_name}-OAI"
}

data "aws_caller_identity" "current" {}

output "s3_bucket_name" {
  value = aws_s3_bucket.app_bucket.id
}

output "cloudfront_domain_name" {
  value = aws_cloudfront_distribution.app.domain_name
}
```

### 1.6 Deploy Infrastructure

```bash
#!/bin/bash
# deployment/scripts/deploy.sh

set -e

echo "=== Virtual Try-On Infrastructure Deployment ==="
echo

# Variables
ENVIRONMENT=${1:-dev}
REGION="us-east-1"
PROJECT_NAME="virtual-tryon"

echo "Environment: $ENVIRONMENT"
echo "Region: $REGION"
echo

cd deployment/terraform

# Initialize Terraform
echo "Initializing Terraform..."
terraform init

# Validate
echo "Validating Terraform configuration..."
terraform validate

# Plan
echo "Planning infrastructure changes..."
terraform plan -var="environment=$ENVIRONMENT" -out=tfplan

# Apply
echo "Applying infrastructure changes..."
terraform apply tfplan

# Get outputs
echo "Retrieving outputs..."
CLUSTER_NAME=$(terraform output -raw eks_cluster_name)
ALB_DNS=$(terraform output -raw alb_dns_name)
RDS_ENDPOINT=$(terraform output -raw rds_endpoint)
REDIS_ENDPOINT=$(terraform output -raw redis_endpoint)

echo
echo "=== Deployment Complete ==="
echo "EKS Cluster: $CLUSTER_NAME"
echo "ALB DNS: $ALB_DNS"
echo "RDS Endpoint: $RDS_ENDPOINT"
echo "Redis Endpoint: $REDIS_ENDPOINT"
echo

# Configure kubectl
echo "Configuring kubectl..."
aws eks update-kubeconfig --region $REGION --name $CLUSTER_NAME

echo "✓ Infrastructure deployed successfully!"
```

---

## Step 2: Kubernetes Deployment

### 2.1 Namespace & Secrets

```yaml
# deployment/kubernetes/namespace.yml
apiVersion: v1
kind: Namespace
metadata:
  name: tryon-prod
  labels:
    environment: production

---
# deployment/kubernetes/secrets.yml
apiVersion: v1
kind: Secret
metadata:
  name: app-secrets
  namespace: tryon-prod
type: Opaque
stringData:
  DATABASE_URL: "postgresql://user:pass@rds-endpoint:5432/tryon_db"
  REDIS_URL: "redis://redis-endpoint:6379"
  JWT_SECRET: "your-super-secret-key"
  RAZORPAY_KEY: "your-razorpay-key"
  RAZORPAY_SECRET: "your-razorpay-secret"
  OAUTH_GOOGLE_CLIENT_ID: "your-google-client-id"
  OAUTH_GOOGLE_CLIENT_SECRET: "your-google-secret"
  AWS_ACCESS_KEY_ID: "your-aws-access-key"
  AWS_SECRET_ACCESS_KEY: "your-aws-secret-key"
  S3_BUCKET: "your-s3-bucket-name"
```

### 2.2 ConfigMap

```yaml
# deployment/kubernetes/configmap.yml
apiVersion: v1
kind: ConfigMap
metadata:
  name: app-config
  namespace: tryon-prod
data:
  ENVIRONMENT: "production"
  LOG_LEVEL: "INFO"
  DATABASE_POOL_SIZE: "20"
  REDIS_DB: "0"
  AI_WORKER_TIMEOUT: "30"
  MAX_IMAGE_SIZE_MB: "50"
  SUPPORTED_FORMATS: "jpg,jpeg,png"
```

### 2.3 API Gateway Deployment

```yaml
# deployment/kubernetes/api-gateway.yml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: api-gateway
  namespace: tryon-prod
spec:
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  selector:
    matchLabels:
      app: api-gateway
  template:
    metadata:
      labels:
        app: api-gateway
    spec:
      serviceAccountName: api-gateway
      containers:
      - name: api-gateway
        image: your-registry/api-gateway:latest
        imagePullPolicy: Always
        ports:
        - containerPort: 8080
          name: http
        env:
        - name: ENVIRONMENT
          valueFrom:
            configMapKeyRef:
              name: app-config
              key: ENVIRONMENT
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: app-secrets
              key: DATABASE_URL
        - name: REDIS_URL
          valueFrom:
            secretKeyRef:
              name: app-secrets
              key: REDIS_URL
        resources:
          requests:
            memory: "512Mi"
            cpu: "500m"
          limits:
            memory: "1Gi"
            cpu: "2"
        livenessProbe:
          httpGet:
            path: /health
            port: 8080
          initialDelaySeconds: 30
          periodSeconds: 10
          timeoutSeconds: 5
          failureThreshold: 3
        readinessProbe:
          httpGet:
            path: /ready
            port: 8080
          initialDelaySeconds: 10
          periodSeconds: 5
          timeoutSeconds: 3
          failureThreshold: 3

---
apiVersion: v1
kind: Service
metadata:
  name: api-gateway
  namespace: tryon-prod
spec:
  selector:
    app: api-gateway
  type: ClusterIP
  ports:
  - port: 80
    targetPort: 8080
    protocol: TCP
    name: http

---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: api-gateway-hpa
  namespace: tryon-prod
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: api-gateway
  minReplicas: 3
  maxReplicas: 10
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
```

### 2.4 AI Worker Deployment

```yaml
# deployment/kubernetes/ai-workers.yml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ai-worker
  namespace: tryon-prod
spec:
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 1
  selector:
    matchLabels:
      app: ai-worker
  template:
    metadata:
      labels:
        app: ai-worker
    spec:
      nodeSelector:
        workload: gpu
      containers:
      - name: ai-worker
        image: your-registry/ai-service:latest
        imagePullPolicy: Always
        ports:
        - containerPort: 8000
          name: http
        env:
        - name: ENVIRONMENT
          valueFrom:
            configMapKeyRef:
              name: app-config
              key: ENVIRONMENT
        - name: REDIS_URL
          valueFrom:
            secretKeyRef:
              name: app-secrets
              key: REDIS_URL
        resources:
          requests:
            nvidia.com/gpu: 1
            memory: "10Gi"
            cpu: "4"
          limits:
            nvidia.com/gpu: 1
            memory: "15Gi"
            cpu: "8"
        livenessProbe:
          httpGet:
            path: /health
            port: 8000
          initialDelaySeconds: 60
          periodSeconds: 30
          timeoutSeconds: 10
          failureThreshold: 3
        volumeMounts:
        - name: model-cache
          mountPath: /models
      volumes:
      - name: model-cache
        emptyDir:
          sizeLimit: 50Gi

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
  minReplicas: 1
  maxReplicas: 20
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 80
```

### 2.5 Ingress Configuration

```yaml
# deployment/kubernetes/ingress.yml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: app-ingress
  namespace: tryon-prod
  annotations:
    kubernetes.io/ingress.class: alb
    alb.ingress.kubernetes.io/scheme: internet-facing
    alb.ingress.kubernetes.io/target-type: ip
    alb.ingress.kubernetes.io/certificate-arn: arn:aws:acm:us-east-1:ACCOUNT:certificate/CERT_ID
    alb.ingress.kubernetes.io/ssl-redirect: '443'
    alb.ingress.kubernetes.io/listen-ports: '[{"HTTP": 80}, {"HTTPS": 443}]'
spec:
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
              number: 80
```

### 2.6 Deploy to Kubernetes

```bash
#!/bin/bash
# deployment/scripts/deploy-k8s.sh

set -e

echo "=== Kubernetes Deployment ==="

NAMESPACE="tryon-prod"

# Create namespace
echo "Creating namespace..."
kubectl create namespace $NAMESPACE --dry-run=client -o yaml | kubectl apply -f -

# Apply configs
echo "Applying ConfigMaps and Secrets..."
kubectl apply -f deployment/kubernetes/configmap.yml
kubectl apply -f deployment/kubernetes/secrets.yml

# Deploy services
echo "Deploying services..."
kubectl apply -f deployment/kubernetes/api-gateway.yml
kubectl apply -f deployment/kubernetes/ai-workers.yml
kubectl apply -f deployment/kubernetes/ingress.yml

# Wait for rollout
echo "Waiting for deployments..."
kubectl rollout status deployment/api-gateway -n $NAMESPACE --timeout=5m
kubectl rollout status deployment/ai-worker -n $NAMESPACE --timeout=5m

echo "✓ Kubernetes deployment complete!"
```

---

## Step 3: Database Setup

```bash
#!/bin/bash
# deployment/scripts/setup-rds.sh

set -e

RDS_ENDPOINT=$1
DB_USER=$2
DB_PASSWORD=$3
DB_NAME=$4

echo "Setting up PostgreSQL database..."

# Connect and create schema
PGPASSWORD=$DB_PASSWORD psql -h $RDS_ENDPOINT -U $DB_USER -d $DB_NAME -f deployment/sql/schema.sql

echo "Creating indexes..."
PGPASSWORD=$DB_PASSWORD psql -h $RDS_ENDPOINT -U $DB_USER -d $DB_NAME -f deployment/sql/indexes.sql

echo "✓ Database setup complete!"
```

---

## Step 4: Health Checks

```bash
#!/bin/bash
# deployment/scripts/healthcheck.sh

set -e

API_URL=${1:-http://localhost:8080}

echo "=== Health Check ==="
echo "API URL: $API_URL"
echo

# API Health
echo "Checking API Gateway..."
API_HEALTH=$(curl -s "$API_URL/health" || echo "{}")
echo "API Status: $(echo $API_HEALTH | grep -o '"status":"[^"]*"' || echo 'Unknown')"

# Database Health (via API)
echo "Checking Database..."
DB_STATUS=$(curl -s "$API_URL/admin/health/database" 2>/dev/null || echo "Unknown")
echo "Database Status: $DB_STATUS"

# Redis Health
echo "Checking Redis..."
REDIS_STATUS=$(curl -s "$API_URL/admin/health/redis" 2>/dev/null || echo "Unknown")
echo "Redis Status: $REDIS_STATUS"

echo
echo "✓ Health check complete!"
```

---

## Monitoring & Logging

See [Monitoring Guide](./MONITORING.md) for:
- CloudWatch metrics setup
- Prometheus configuration
- Grafana dashboards
- Log aggregation (ELK/Datadog)
- Alerting policies

---

## Cost Optimization

See [Cost Optimization Guide](./COST_OPTIMIZATION.md) for:
- Reserved instances
- Spot instances for AI workers
- Savings plans
- Cost analysis

---

## Troubleshooting

### Check Pod Status
```bash
kubectl get pods -n tryon-prod
kubectl describe pod <pod-name> -n tryon-prod
kubectl logs <pod-name> -n tryon-prod
```

### Check Services
```bash
kubectl get services -n tryon-prod
kubectl get ingress -n tryon-prod
```

### Check Events
```bash
kubectl get events -n tryon-prod --sort-by='.lastTimestamp'
```

---

## Next Steps

1. Set up SSL certificates
2. Configure custom domain
3. Set up monitoring and alerting
4. Configure CI/CD pipeline
5. Perform load testing
6. Set up automated backups
7. Plan disaster recovery

See [Security Best Practices](./SECURITY.md) for security hardening.
