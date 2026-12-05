locals {
  microservices = ["clientes-service", "catalogo-service", "reservas-service"]
}

resource "aws_ecr_repository" "services" {
  for_each             = toset(local.microservices)
  name                 = "${var.project_name}/${each.value}"
  image_tag_mutability = "MUTABLE"
  force_delete         = true

  image_scanning_configuration {
    scan_on_push = true
  }
}
