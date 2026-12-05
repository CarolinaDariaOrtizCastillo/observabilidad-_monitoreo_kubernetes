output "eks_cluster_name" {
  value = aws_eks_cluster.main.name
}

output "eks_kubeconfig_command" {
  value = "aws eks update-kubeconfig --region ${var.aws_region} --name ${aws_eks_cluster.main.name}"
}

output "ecr_repositories" {
  value = { for k, v in aws_ecr_repository.services : k => v.repository_url }
}

output "rds_endpoint" {
  value = aws_db_instance.postgres.endpoint
}

output "rds_secret_name" {
  value = aws_secretsmanager_secret.rds_credentials.name
}

output "sns_topic_arn" {
  value = aws_sns_topic.alerts.arn
}
