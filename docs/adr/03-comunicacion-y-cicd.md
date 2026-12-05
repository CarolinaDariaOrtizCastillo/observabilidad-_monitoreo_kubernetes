# ADR-03: Comunicación entre servicios, exposición por CloudFront y CI/CD con OIDC

- **Estado:** Aceptado
- **Fecha:** 2026-12-04

## Contexto
Se necesita comunicar `reservas-service` con `clientes-service` y `catalogo-service`, exponer frontend y backend bajo un mismo dominio HTTPS sin CORS complejo, y automatizar despliegues desde GitHub Actions sin almacenar llaves IAM estáticas.

## Opciones evaluadas
1. **Exposición directa por ALB HTTP + llaves IAM en GitHub Secrets:** Más simple al inicio, pero expone tráfico sin TLS en el frontend y crea riesgo de fuga de credenciales estáticas.
2. **CloudFront (OAC sobre S3 + `/api/*` hacia ALB) + comunicación síncrona REST por Kubernetes DNS + GitHub Actions con OIDC:** Todo bajo un solo dominio `*.cloudfront.net` HTTPS y autenticación federada temporal con AWS STS.

## Decisión
Se eligió la **opción 2**:
- **Comunicación interna:** REST sobre HTTP usando los nombres DNS de Kubernetes (`http://clientes-service:8001` y `http://catalogo-service:8002`), ya que la validación de cliente y cálculo de tarifa al agendar requiere respuesta inmediata.
- **Exposición:** CloudFront sirve el frontend desde un bucket S3 privado (vía OAC) y redirige `/api/*` al Application Load Balancer creado por el Ingress de EKS.
- **CI/CD:** GitHub Actions asume un rol IAM mediante **OIDC** (`token.actions.githubusercontent.com`), evitando `AWS_ACCESS_KEY_ID` y `AWS_SECRET_ACCESS_KEY`.

## Consecuencias
- **Positivas:** Cero llaves estáticas en GitHub, un único dominio HTTPS para el usuario final y arquitectura fiel al entorno productivo.
- **Negativas:** Requiere configurar el comportamiento `/api/*` en CloudFront una vez que el Ingress crea el ALB (resuelto con un segundo `terraform apply -var="alb_dns_name=..."`).

## Costo
OIDC e IAM no tienen costo. CloudFront tiene capa gratuita de 1 TB/mes de transferencia saliente; el ALB cuesta ~\$16/mes en operación 24/7 (~$0.0225/hora mientras esté encendido).
