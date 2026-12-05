# Informe Final — S13 | AP10: Despliegue de Arquitectura Cloud en AWS

**Curso:** OAS – Orquestadores y Automatización de Software  
**Actividad:** S13 · AP10 – Práctica Calificada Final  
**Caso de Negocio:** El Paraíso — Catering y Organización de Eventos  
**Estudiante:** Carolina Daria Ortiz Castillo  
**Fecha:** 4 de diciembre de 2026  
**Región AWS:** `us-east-1`  
**Enlace al Video (6–8 min):** `[PEGAR ENLACE DE YOUTUBE NO LISTADO / GOOGLE DRIVE]`  

---

## 1. Caso de Negocio y Casos de Uso

### 1.1 Descripción del problema y usuarios
**El Paraíso** es una empresa dedicada a la organización integral de eventos (bodas, aniversarios, eventos corporativos) y servicios de catering gourmet. Antes de esta solución, la gestión de clientes, cotizaciones y agendamiento de fechas se realizaba de forma manual en hojas de cálculo y mensajes, generando cruces de horarios, errores en el cálculo de presupuestos por cantidad de invitados y falta de trazabilidad sobre el estado de cada reserva.

**Usuarios del sistema:**
- **Clientes particulares y empresas:** Consultan el catálogo de paquetes de catering y eventos, registran sus datos y agendan reservas indicando fecha, ubicación y número de invitados.
- **Coordinadores de eventos de El Paraíso:** Registran nuevos paquetes en el catálogo, revisan las reservas agendadas y actualizan su estado (`PENDIENTE`, `CONFIRMADA`, `CANCELADA`, `COMPLETADA`).

### 1.2 Casos de uso demostrables de punta a punta
1. **CU-01 · Registrar un nuevo cliente:** Desde el frontend, se envía `POST /api/clientes` a `clientes-service`, que valida y guarda al cliente en el esquema `clientes`.
2. **CU-02 · Consultar y crear paquetes de catering/eventos:** Se listan los paquetes (`GET /api/catalogo`) y se crean nuevos (`POST /api/catalogo`) en `catalogo-service` (esquema `catalogo`).
3. **CU-03 · Agendar un evento o catering (flujo multi-microservicio):** El usuario envía `POST /api/reservas` a `reservas-service`. Este microservicio **se comunica vía DNS interno de Kubernetes** con `clientes-service` (para validar la existencia del cliente) y con `catalogo-service` (para verificar el aforo permitido y calcular `monto_total = invitados × precio_por_persona`), registrando la reserva en su propio esquema `reservas`.
4. **CU-04 · Confirmar o cancelar una reserva:** El coordinador actualiza el estado de una reserva mediante `PATCH /api/reservas/:id/estado`.
5. **CU-05 · Monitoreo de salud (`/health`):** Cada microservicio expone `/health` para las sondas `readinessProbe` y `livenessProbe` de Kubernetes.

### 1.3 Tabla de microservicios

| Microservicio | Puerto | Responsabilidad | Endpoints REST | Esquema RDS |
| :--- | :---: | :--- | :--- | :--- |
| `clientes-service` | 8001 | Gestión y validación de clientes | `GET /health`, `GET /api/clientes`, `GET /api/clientes/:id`, `POST /api/clientes` | `clientes` (`clientes.clientes`) |
| `catalogo-service` | 8002 | Catálogo de paquetes y tarifas | `GET /health`, `GET /api/catalogo`, `GET /api/catalogo/:id`, `POST /api/catalogo` | `catalogo` (`catalogo.paquetes`) |
| `reservas-service` | 8003 | Agendamiento y orquestación de reservas | `GET /health`, `GET /api/reservas`, `POST /api/reservas`, `PATCH /api/reservas/:id/estado` | `reservas` (`reservas.reservas`) |

---

## 2. Diagrama de Arquitectura y Tabla de Componentes

<img width="1213" height="832" alt="Arquitectura drawio" src="https://github.com/user-attachments/assets/ec86265f-295b-45e0-abaa-56c45ac9cbf0" />

### Tabla de componentes

| Componente del diagrama | Servicio / Tecnología AWS | Justificación de elección |
| :--- | :--- | :--- |
| Red y aislamiento | **Amazon VPC** (2 AZs, subredes públicas y privadas, 1 NAT Gateway) | Separa el tráfico público (ALB) de los nodos EKS y RDS privados, usando 1 solo NAT Gateway para controlar costos. |
| Orquestación de contenedores | **Amazon EKS** (2 nodos `t3.small`) | Orquesta los microservicios con auto-reparación, `Service` DNS interno, probes y `HorizontalPodAutoscaler`. |
| Balanceo y enrutamiento | **AWS Application Load Balancer** (ALB Ingress Controller) | Expone `/api/clientes`, `/api/catalogo`, `/api/reservas` y `/` bajo un único punto de entrada HTTP. |
| Base de datos | **Amazon RDS PostgreSQL 16** (`db.t4g.micro`, 20 GB `gp3`, Single-AZ, privada) | Base de datos gestionada y privada (sin IP pública), con esquemas aislados por microservicio. |
| Registro de imágenes | **Amazon ECR** (3 repositorios) | Almacena de forma privada las imágenes Docker multi-stage sin usuario root. |
| Gestión de secretos | **AWS Secrets Manager** + External Secrets Operator | Evita credenciales en Git o manifiestos; sincroniza el secreto `el-paraiso/rds/credentials` hacia Kubernetes. |
| Infraestructura como código | **Terraform >= 1.10** (backend S3 con `use_lockfile = true`) | Permite crear y destruir toda la infraestructura de forma reproducible sin pasos manuales. |
| CI/CD | **GitHub Actions** | Automatiza build, push a ECR y actualización del Deployment en EKS al hacer push a `main`. |
| Monitoreo y costos | **Amazon CloudWatch + SNS + AWS Budgets** | Notifica por correo ante anomalías en RDS/ALB y alerta si el gasto mensual supera los \$10 USD. |

> **Nota de coherencia:** En el diseño inicial se contempló S3 + CloudFront (OAC) para el frontend y OIDC para GitHub Actions; sin embargo, la cuenta educativa de AWS Academy (`voclabs`) bloquea `cloudfront:CreateDistribution` y `iam:CreateOpenIDConnectProvider`, por lo que el frontend se desplegó como contenedor Nginx en EKS detrás del mismo ALB Ingress y el pipeline usó credenciales temporales en GitHub Secrets.

---

## 3. Evidencias de las 6 Fases

### Fase 1 · Caso y diseño
- **Comentario en Classroom:**
<img width="957" height="72" alt="Captura de pantalla 2026-12-04 221634" src="https://github.com/user-attachments/assets/7d686639-e3c4-4cd1-af16-c5add5f0b9d1" />

### Fase 2 · Microservicios y Docker (Local)
- **Contenedores en ejecución (`docker compose ps`):**
<img width="1508" height="301" alt="Captura de pantalla 2026-12-04 182533" src="https://github.com/user-attachments/assets/6fab15e4-e423-4f8b-9edd-1b04915dc10d" />

- **Caso de uso funcionando en local (`http://localhost:8080`):**
<img width="1592" height="967" alt="Captura de pantalla 2026-12-04 182611" src="https://github.com/user-attachments/assets/5f7217cb-eb90-4781-b57d-1aef34a8867b" />

### Fase 3 · Infraestructura con Terraform
- **Salida de `terraform apply`:**
<img width="876" height="671" alt="Captura de pantalla 2026-12-04 193748" src="https://github.com/user-attachments/assets/b9e1a656-bd3a-4b04-b144-8c17ab20d47d" />


- **Recursos creados en la consola de AWS (VPC, EKS, ECR):**
<img width="1917" height="863" alt="Captura de pantalla 2026-12-04 222547" src="https://github.com/user-attachments/assets/a5692653-c46a-4d17-8f29-bae1f01ce24c" />

<img width="1916" height="860" alt="Captura de pantalla 2026-12-04 222234" src="https://github.com/user-attachments/assets/67e71e35-3c82-4b97-ad7b-faba1be44db6" />

<img width="1917" height="595" alt="Captura de pantalla 2026-12-04 222453" src="https://github.com/user-attachments/assets/df4a6054-fa6e-4dbb-be43-4a090f7dce03" />

- **Amazon RDS privado (`Publicly accessible: No`):**
<img width="1916" height="847" alt="Captura de pantalla 2026-12-04 222331" src="https://github.com/user-attachments/assets/ccb0bda0-92f6-4b4e-b256-8ce2c0b9a245" />


### Fase 4 · Despliegue en EKS
- **Estado del clúster (`kubectl get all -n el-paraiso` y `kubectl get externalsecret -n el-paraiso`):**
<img width="1390" height="648" alt="Captura de pantalla 2026-12-04 194845" src="https://github.com/user-attachments/assets/be8c3171-f5ed-4c65-bdb9-4031b766d2f4" />

- **Casos de uso funcionando en AWS (URL del ALB):**
<img width="1917" height="962" alt="Captura de pantalla 2026-12-04 223020" src="https://github.com/user-attachments/assets/913e7da1-1dc0-4db1-8f78-6a321daa19bb" />

<img width="1917" height="950" alt="Captura de pantalla 2026-12-04 223048" src="https://github.com/user-attachments/assets/8fd246bb-c950-417a-878b-82c3c012ce7e" />

### Fase 5 · CI/CD con GitHub Actions
- **Ejecución exitosa del workflow en GitHub Actions:**
<img width="1902" height="700" alt="Captura de pantalla 2026-12-04 223400" src="https://github.com/user-attachments/assets/1882df89-b9cf-4a71-a140-361bc6c603c3" />

### Fase 6 · Monitoreo, carga, costo y limpieza
- **Correo de alarma de CloudWatch vía SNS:**
<img width="1917" height="861" alt="Captura de pantalla 2026-12-04 204917" src="https://github.com/user-attachments/assets/d7bf608f-66f5-4da1-a380-e33d2e528b36" />

- **Prueba de carga del HPA (`kubectl get hpa -n el-paraiso -w`):**
<img width="957" height="665" alt="Captura de pantalla 2026-12-04 204224" src="https://github.com/user-attachments/assets/4fe6bf6c-5b7a-4612-9344-ff06289c5b94" />

- **Destrucción limpia (`terraform destroy` y consola vacía):**
<img width="975" height="427" alt="Captura de pantalla 2026-12-04 223549" src="https://github.com/user-attachments/assets/61d3a89d-a23b-461b-b1e4-c8321c1ee809" />

---

## 4. Resumen de Decisiones de Arquitectura (ADR)

1. **ADR-01 · División de microservicios:** Se dividió el dominio en 3 servicios (`clientes-service`, `catalogo-service`, `reservas-service`) para aislar responsabilidades y escalar independientemente `reservas-service` con HPA sin duplicar los demás servicios.
2. **ADR-02 · Base de datos en Amazon RDS:** Se eligió una instancia privada de PostgreSQL 16 (`db.t4g.micro`, Single-AZ) con 3 esquemas lógicos separados (`clientes`, `catalogo`, `reservas`) para cumplir el aislamiento de datos por servicio manteniendo el costo dentro del plan gratuito.
3. **ADR-03 · Comunicación y exposición:** Comunicación síncrona REST por DNS interno de Kubernetes (`http://clientes-service:8001` y `http://catalogo-service:8002`) para validar cliente y tarifa en tiempo real al agendar, expuesta mediante ALB Ingress.

---

## 6. Problemas Encontrados y Soluciones Aplicadas

1. **Bloqueo SCP `s3:GetBucketObjectLockConfiguration` en VocLabs:** Al crear buckets S3 con el recurso `aws_s3_bucket`, el proveedor AWS de Terraform v5 intentaba leer la configuración de Object Lock, bloqueada por la cuenta educativa. *Solución:* Se creó el bucket de estado remoto mediante AWS CLI (`aws s3api`) y se gestionó con `terraform_data`.
2. **Bloqueo de `iam:GetRole`, `iam:CreateRole` e `iam:CreateOpenIDConnectProvider` en VocLabs:** El módulo comunitario `eks` fallaba al consultar el rol `voclabs` y crear roles nuevos. *Solución:* Se reemplazó por recursos nativos (`aws_eks_cluster`, `aws_eks_node_group`) utilizando el rol preexistente **`LabRole`**, y en GitHub Actions se usaron credenciales temporales en **GitHub Secrets**.
3. **Bloqueo de `cloudfront:CreateDistribution` y `CreateOriginAccessControl` en VocLabs:** La cuenta educativa no permite crear distribuciones CloudFront ni OAC/OAI. *Solución:* Se desplegó el frontend estático con Nginx dentro de EKS (`frontend-service`) detrás del mismo ALB Ingress, manteniendo una única URL para frontend y APIs.
4. **Error `no EC2 IMDS role found` en pods de `aws-load-balancer-controller` y `external-secrets`:** Los nodos Amazon Linux 2023 tenían `http-put-response-hop-limit = 1`, impidiendo a los pods consultar `LabRole` por IMDSv2. *Solución:* Se actualizó el límite de saltos a `2` en las instancias EC2 con `aws ec2 modify-instance-metadata-options` y se reiniciaron ambos deployments.
5. **Versión `16.4` de PostgreSQL no encontrada en RDS:** *Solución:* Se cambió `engine_version = "16"` en `rds_secrets.tf` para seleccionar la versión vigente en `us-east-1`.
6. **Error `secrets is forbidden` en Helm durante `terraform destroy`:** Terraform eliminó el `aws_eks_access_policy_association` antes de desinstalar los charts de Helm. *Solución:* Se retiraron los `helm_release` del estado con `terraform state rm` y se completó la destrucción limpia de todo el clúster.
