variable "aws_region" {
  description = "Región AWS donde se despliega la infraestructura"
  type        = string
  default     = "us-east-1"
}

variable "alumno" {
  description = "Etiqueta obligatoria: <apellido-nombre>"
  type        = string
  default     = "apellido-nombre"
}

variable "project_name" {
  description = "Prefijo para los recursos de AWS"
  type        = string
  default     = "el-paraiso"
}

variable "alert_email" {
  description = "Correo electrónico para alarmas de CloudWatch (SNS) y AWS Budget"
  type        = string
}

variable "github_repo" {
  description = "Repositorio de GitHub en formato usuario/repositorio para OIDC"
  type        = string
  default     = "usuario/oas-final-apellido"
}

variable "alb_dns_name" {
  description = "DNS del ALB creado por el Ingress de EKS (se pasa en el segundo apply para conectar CloudFront /api/*)"
  type        = string
  default     = ""
}

variable "alb_arn_suffix" {
  description = "ARN suffix del ALB (ej. app/k8s-elparaiso-.../123456) para alarma 5XX opcional"
  type        = string
  default     = ""
}
