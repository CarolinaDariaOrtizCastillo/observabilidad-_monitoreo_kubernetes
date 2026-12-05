terraform {
  required_version = ">= 1.10.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
    helm = {
      source  = "hashicorp/helm"
      version = "~> 2.16"
    }
  }

  # Estado remoto en S3 con bloqueo nativo (Terraform >= 1.10)
  # Inicializar con: terraform init -backend-config="bucket=<TU_BUCKET_TFSTATE>"
  backend "s3" {
    key          = "el-paraiso/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Proyecto = "AP10"
      Alumno   = var.alumno
      Negocio  = "ElParaiso"
    }
  }
}

data "aws_caller_identity" "current" {}
data "aws_availability_zones" "available" {
  state = "available"
}
