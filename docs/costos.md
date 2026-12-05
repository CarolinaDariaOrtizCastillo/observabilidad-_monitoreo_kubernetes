# Registro de Créditos y Estimación de Costos — El Paraíso (AP10)

## 1. Registro de sesiones en AWS (Créditos)

> Completa esta tabla cada vez que levantes y destruyas tu infraestructura en AWS.

| Sesión | Fecha | Horas encendido | Créditos al inicio (USD) | Créditos al final (USD) | Consumo (USD) | Notas |
| :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| 1 | 2026-12-04 | 0.0 h (por completar) | $___ | $___ | $___ | Despliegue inicial, pruebas y grabación de video |
| 2 | — | — | — | — | — | `terraform destroy` y verificación de consola vacía |

---

## 2. Estimación mensual 24/7 (AWS Pricing Calculator)

Estimación referencial en región `us-east-1` si la arquitectura estuviera encendida las **730 horas del mes**:

| Servicio AWS | Especificación | Costo mensual estimado (USD) |
| :--- | :--- | :---: |
| **Amazon EKS (Control Plane)** | 1 clúster EKS ($0.10/hora × 730 h) | \$73.00 |
| **Amazon EC2 (Nodos EKS)** | 2 × `t3.small` On-Demand ($0.0208/h × 2 × 730 h) | \$30.37 |
| **Amazon RDS (PostgreSQL)** | 1 × `db.t4g.micro`, Single-AZ, 20 GB gp3 (sujeto a Free Tier; fuera de Free Tier ~\$14/mes) | \$14.12 |
| **NAT Gateway** | 1 NAT Gateway ($0.045/h × 730 h + tráfico) | \$32.85 |
| **Application Load Balancer (ALB)** | 1 ALB creado por Ingress ($0.0225/h × 730 h + LCU) | \$16.43 |
| **Amazon ECR** | 3 repositorios (~500 MB totales, $0.10/GB-mes) | \$0.05 |
| **AWS Secrets Manager** | 1 secreto ($0.40/secreto-mes) | \$0.40 |
| **Amazon S3 + CloudFront** | Bucket frontend (< 10 MB) + distribución (Free Tier 1 TB/mes) | \$0.01 |
| **CloudWatch + SNS + Budget** | 2-3 alarmas estándar + 1 tópico SNS + 1 AWS Budget | \$0.30 |
| **Total estimado 24/7** | | **~\$167.53 / mes** (~\$5.58 / día) |

> **Nota de ahorro:** Trabajando bajo la estrategia *"desarrollar en local, desplegar, demostrar y destruir"*, una jornada de 4 horas consume aproximadamente **~\$1.00 – \$1.50 USD** en créditos.
