terraform {
  required_version = ">= 1.5.0"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.0" }
  }
  backend "s3" {
    bucket = "virtualtryon-terraform-state"
    key    = "prod/terraform.tfstate"
    region = "ap-south-1"
  }
}

provider "aws" {
  region = var.aws_region
  default_tags { tags = { Project = "VirtualTryOn", Environment = var.environment, ManagedBy = "Terraform" } }
}

variable "aws_region" { default = "ap-south-1" }
variable "environment" { default = "production" }
variable "vpc_cidr" { default = "10.0.0.0/16" }

# ─── VPC ───
resource "aws_vpc" "main" {
  cidr_block = var.vpc_cidr
  enable_dns_hostnames = true
  enable_dns_support = true
  tags = { Name = "virtualtryon-vpc" }
}

resource "aws_subnet" "public" {
  count             = 2
  vpc_id            = aws_vpc.main.id
  cidr_block        = cidrsubnet(var.vpc_cidr, 4, count.index)
  availability_zone = data.aws_availability_zones.available.names[count.index]
  map_public_ip_on_launch = true
  tags = { Name = "public-${count.index}" }
}

resource "aws_subnet" "private" {
  count             = 2
  vpc_id            = aws_vpc.main.id
  cidr_block        = cidrsubnet(var.vpc_cidr, 4, count.index + 2)
  availability_zone = data.aws_availability_zones.available.names[count.index]
  tags = { Name = "private-${count.index}" }
}

data "aws_availability_zones" "available" { state = "available" }

resource "aws_internet_gateway" "igw" {
  vpc_id = aws_vpc.main.id
  tags = { Name = "virtualtryon-igw" }
}

# ─── EKS Cluster ───
resource "aws_eks_cluster" "main" {
  name     = "virtualtryon-cluster"
  role_arn = aws_iam_role.eks.arn
  version  = "1.29"
  vpc_config {
    subnet_ids = concat(aws_subnet.public[*].id, aws_subnet.private[*].id)
  }
}

resource "aws_eks_node_group" "api" {
  cluster_name    = aws_eks_cluster.main.name
  node_group_name = "api-nodes"
  node_role_arn   = aws_iam_role.node.arn
  subnet_ids      = aws_subnet.private[*].id
  instance_types  = ["t3.xlarge"]
  scaling_config { desired_size = 3; max_size = 10; min_size = 2 }
}

resource "aws_eks_node_group" "gpu" {
  cluster_name    = aws_eks_cluster.main.name
  node_group_name = "gpu-nodes"
  node_role_arn   = aws_iam_role.node.arn
  subnet_ids      = aws_subnet.private[*].id
  instance_types  = ["g4dn.xlarge"]
  ami_type        = "AL2_x86_64_GPU"
  scaling_config { desired_size = 2; max_size = 10; min_size = 1 }
  labels = { "workload" = "ai" }
  taint { key = "nvidia.com/gpu"; value = "true"; effect = "NO_SCHEDULE" }
}

# ─── RDS PostgreSQL ───
resource "aws_db_instance" "postgres" {
  identifier        = "virtualtryon-db"
  engine            = "postgres"
  engine_version    = "15.4"
  instance_class    = "db.r6i.xlarge"
  allocated_storage = 100
  storage_type      = "gp3"
  db_name           = "virtualtryon"
  username          = "admin"
  password          = var.db_password
  multi_az          = true
  vpc_security_group_ids = [aws_security_group.db.id]
  db_subnet_group_name   = aws_db_subnet_group.main.name
  backup_retention_period = 7
  skip_final_snapshot = false
  final_snapshot_identifier = "virtualtryon-final"
}

variable "db_password" { sensitive = true }

resource "aws_db_subnet_group" "main" {
  name       = "virtualtryon-db-subnet"
  subnet_ids = aws_subnet.private[*].id
}

# ─── ElastiCache Redis ───
resource "aws_elasticache_cluster" "redis" {
  cluster_id      = "virtualtryon-redis"
  engine          = "redis"
  node_type       = "cache.r6g.large"
  num_cache_nodes = 1
  port            = 6379
  subnet_group_name = aws_elasticache_subnet_group.main.name
  security_group_ids = [aws_security_group.redis.id]
}

resource "aws_elasticache_subnet_group" "main" {
  name       = "virtualtryon-redis-subnet"
  subnet_ids = aws_subnet.private[*].id
}

# ─── S3 + CloudFront ───
resource "aws_s3_bucket" "assets" {
  bucket = "virtualtryon-assets-${var.environment}"
}

resource "aws_s3_bucket_versioning" "assets" {
  bucket = aws_s3_bucket.assets.id
  versioning_configuration { status = "Enabled" }
}

resource "aws_cloudfront_distribution" "cdn" {
  origin {
    domain_name = aws_s3_bucket.assets.bucket_regional_domain_name
    origin_id   = "s3-assets"
  }
  enabled = true
  default_cache_behavior {
    allowed_methods  = ["GET", "HEAD"]
    cached_methods   = ["GET", "HEAD"]
    target_origin_id = "s3-assets"
    viewer_protocol_policy = "redirect-to-https"
    forwarded_values { query_string = false; cookies { forward = "none" } }
    min_ttl = 0; default_ttl = 86400; max_ttl = 31536000
  }
  restrictions { geo_restriction { restriction_type = "none" } }
  viewer_certificate { cloudfront_default_certificate = true }
}

# ─── Security Groups ───
resource "aws_security_group" "db" {
  vpc_id = aws_vpc.main.id
  ingress { from_port = 5432; to_port = 5432; protocol = "tcp"; cidr_blocks = [var.vpc_cidr] }
  egress { from_port = 0; to_port = 0; protocol = "-1"; cidr_blocks = ["0.0.0.0/0"] }
}

resource "aws_security_group" "redis" {
  vpc_id = aws_vpc.main.id
  ingress { from_port = 6379; to_port = 6379; protocol = "tcp"; cidr_blocks = [var.vpc_cidr] }
  egress { from_port = 0; to_port = 0; protocol = "-1"; cidr_blocks = ["0.0.0.0/0"] }
}

# ─── IAM ───
resource "aws_iam_role" "eks" {
  name = "virtualtryon-eks-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{ Action = "sts:AssumeRole"; Effect = "Allow"; Principal = { Service = "eks.amazonaws.com" } }]
  })
}

resource "aws_iam_role_policy_attachment" "eks" {
  for_each   = toset(["arn:aws:iam::aws:policy/AmazonEKSClusterPolicy", "arn:aws:iam::aws:policy/AmazonEKSVPCResourceController"])
  role       = aws_iam_role.eks.name
  policy_arn = each.value
}

resource "aws_iam_role" "node" {
  name = "virtualtryon-node-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{ Action = "sts:AssumeRole"; Effect = "Allow"; Principal = { Service = "ec2.amazonaws.com" } }]
  })
}

resource "aws_iam_role_policy_attachment" "node" {
  for_each   = toset(["arn:aws:iam::aws:policy/AmazonEKSWorkerNodePolicy", "arn:aws:iam::aws:policy/AmazonEKS_CNI_Policy", "arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryReadOnly"])
  role       = aws_iam_role.node.name
  policy_arn = each.value
}

# ─── Outputs ───
output "eks_endpoint" { value = aws_eks_cluster.main.endpoint }
output "rds_endpoint" { value = aws_db_instance.postgres.endpoint }
output "redis_endpoint" { value = aws_elasticache_cluster.redis.cache_nodes[0].address }
output "s3_bucket" { value = aws_s3_bucket.assets.bucket }
output "cdn_domain" { value = aws_cloudfront_distribution.cdn.domain_name }
