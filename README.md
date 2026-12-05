# El Paraíso — Catering y Organización de Eventos (S13 | AP10)

Arquitectura cloud en **AWS** basada en microservicios (Node.js + Express), contenedores Docker multi-stage sin usuario root, Amazon EKS, Amazon RDS PostgreSQL privado, S3 + CloudFront (OAC), AWS Secrets Manager, Terraform con estado remoto en S3, CI/CD con GitHub Actions (OIDC) y monitoreo con CloudWatch + SNS.

- **Video de demostración (6 a 8 min):** `[Enlace a YouTube no listado o Google Drive aquí]`
- **Caso de negocio:** [docs/caso.md](docs/caso.md)
- **Diagrama de arquitectura:** [docs/arquitectura.drawio](docs/arquitectura.drawio) / `docs/arquitectura.png`
- **ADRs:** [docs/adr/](docs/adr/)
- **Registro de créditos y costos:** [docs/costos.md](docs/costos.md)

---

## Estructura del repositorio

```text
├── services/
│   ├── clientes-service/     # Puerto 8001 (esquema PostgreSQL: clientes)
│   ├── catalogo-service/     # Puerto 8002 (esquema PostgreSQL: catalogo)
│   └── reservas-service/     # Puerto 8003 (esquema PostgreSQL: reservas; llama a clientes y catalogo)
├── frontend/                 # Interfaz web estática (HTML/CSS/JS)
├── docker-compose.yml        # Entorno local completo con PostgreSQL 16
├── infra/                    # 100% Terraform (VPC, EKS, RDS, ECR, S3, CloudFront, SNS, OIDC)
│   └── bootstrap/            # Bucket S3 para el estado remoto de Terraform
├── k8s/                      # Manifiestos Kubernetes (EKS) y k8s/local/ para kind/minikube
├── .github/workflows/        # Pipeline CI/CD con GitHub Actions + OIDC
└── docs/                     # Caso, costos, diagrama, ADRs e informe PDF
```

---

## 1. Desarrollo y pruebas en local (sin costo en AWS)

### Con Docker Compose
```bash
docker compose up --build -d
docker compose ps
```
Abrir `http://localhost:8080` en el navegador y probar los 4 casos de uso. Para apagar:
```bash
docker compose down -v
```

### Con Kubernetes local (`kind` o `minikube`)
```bash
kubectl apply -f k8s/00-namespace.yaml
kubectl apply -f k8s/local/postgres-local.yaml
# (Asegurar imágenes cargadas en kind/minikube si se prueba con tags locales)
```

---

## 2. Despliegue en AWS con Terraform y EKS

### Paso 1: Crear el bucket S3 para estado remoto (una sola vez)
```bash
cd infra/bootstrap
terraform init
terraform apply -auto-approve
# Anota el output tfstate_bucket_name
```

### Paso 2: Levantar la infraestructura base en AWS
```bash
cd ..
cp terraform.tfvars.example terraform.tfvars
# Edita terraform.tfvars con tu alumno, alert_email y github_repo (NO subir terraform.tfvars a Git)

terraform init -backend-config="bucket=<TU_TFSTATE_BUCKET>"
terraform apply
```
> Confirma la suscripción al correo de **AWS SNS** que llegará a tu bandeja de entrada.

### Paso 3: Construir y subir imágenes a ECR (`v1.0.0`)
```bash
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin $ACCOUNT_ID.dkr.ecr.us-east-1.amazonaws.com

for svc in clientes-service catalogo-service reservas-service; do
  docker build -t $ACCOUNT_ID.dkr.ecr.us-east-1.amazonaws.com/el-paraiso/$svc:v1.0.0 ./services/$svc
  docker push $ACCOUNT_ID.dkr.ecr.us-east-1.amazonaws.com/el-paraiso/$svc:v1.0.0
done
```

### Paso 4: Desplegar manifiestos en Amazon EKS
```bash
aws eks update-kubeconfig --region us-east-1 --name el-paraiso-eks
```
Reemplaza `<ACCOUNT_ID>` y `<EXTERNAL_SECRETS_IRSA_ROLE_ARN>` en los manifiestos de `k8s/` (con el output de Terraform) y aplica:
```bash
kubectl apply -f k8s/
kubectl get all -n el-paraiso
kubectl describe ingress el-paraiso-ingress -n el-paraiso
```

### Paso 5: Subir Frontend a S3 y conectar CloudFront `/api/*` con el ALB
```bash
# Obtener DNS del ALB creado por el Ingress
ALB_DNS=$(kubectl get ingress el-paraiso-ingress -n el-paraiso -o jsonpath='{.status.loadBalancer.ingress[0].hostname}')

# Conectar /api/* en CloudFront mediante Terraform
terraform -chdir=infra apply -var="alb_dns_name=$ALB_DNS"

# Subir frontend al bucket S3 privado
FRONTEND_BUCKET=$(terraform -chdir=infra output -raw frontend_s3_bucket)
aws s3 sync ./frontend s3://$FRONTEND_BUCKET --delete --exclude "nginx.conf"

# Mostrar URL final de CloudFront
terraform -chdir=infra output -raw cloudfront_domain_name
```

---

## 3. Pruebas de carga (HPA) y alarma de CloudWatch

### Prueba de carga del HPA (mínimo 3 minutos)
En una terminal observa el HPA:
```bash
kubectl get hpa -n el-paraiso -w
```
En otra terminal ejecuta carga contra `/api/reservas` (usando `hey` o `k6`):
```bash
CLOUDFRONT_URL=$(terraform -chdir=infra output -raw cloudfront_domain_name)
hey -z 3m -c 25 "$CLOUDFRONT_URL/api/reservas"
```

### Configurar CI/CD en GitHub
En tu repositorio de GitHub → **Settings → Secrets and variables → Actions**:
- Secret `AWS_ROLE_ARN`: valor de `terraform -chdir=infra output -raw github_actions_role_arn`
- Variable `FRONTEND_S3_BUCKET`: valor de `terraform -chdir=infra output -raw frontend_s3_bucket`
- Variable `CLOUDFRONT_DIST_ID`: valor de `terraform -chdir=infra output -raw cloudfront_distribution_id`

---

## 4. Destrucción limpia de la infraestructura

1. Elimina el Ingress de Kubernetes primero para que el AWS Load Balancer Controller borre el ALB y sus Security Groups antes del `destroy`:
   ```bash
   kubectl delete -f k8s/07-ingress.yaml
   ```
2. Destruye toda la infraestructura con Terraform:
   ```bash
   cd infra
   terraform destroy
   ```
3. Verifica en la consola de AWS que no queden **ALB**, **NAT Gateway**, **EKS**, **RDS**, **volúmenes EBS**, **snapshots** ni distribuciones de **CloudFront** activas.
