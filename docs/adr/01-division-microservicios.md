# ADR-01: División de microservicios y fronteras de dominio

- **Estado:** Aceptado
- **Fecha:** 2026-12-04

## Contexto
El sistema para **El Paraíso (Catering y Organización de Eventos)** requiere gestionar clientes, paquetes de servicios (menús y eventos) y reservas agendadas. Se debía definir cuántas unidades desplegables crear y dónde trazar los límites para mantener baja complejidad operativa y alta cohesión.

## Opciones evaluadas
1. **Monolito modular:** Un único servicio Node.js con rutas `/clientes`, `/catalogo` y `/reservas`. Simple, pero incumple el requisito de arquitectura orientada a microservicios y acopla el escalado.
2. **Tres microservicios por dominio de negocio (`clientes-service`, `catalogo-service`, `reservas-service`):** Cada uno con su API REST independiente, Dockerfile multi-stage y escalado propio.
3. **Cinco microservicios granulares (separando catering, eventos, pagos, notificaciones):** Excesivo para el alcance y consumiría más memoria/CPU en nodos `t3.small`.

## Decisión
Se eligió la **opción 2**: dividir en 3 microservicios orientados al dominio:
- `clientes-service`: dueño del ciclo de vida del cliente.
- `catalogo-service`: dueño de los paquetes de catering/eventos y sus tarifas/aforos.
- `reservas-service`: orquestador del agendamiento que valida cliente y paquete vía HTTP interno.

## Consecuencias
- **Positivas:** Permite escalar `reservas-service` de forma independiente con `HorizontalPodAutoscaler` durante picos de agendamiento sin duplicar los otros servicios. Despliegues independientes en EKS.
- **Negativas:** Introduce latencia de red interna (HTTP entre pods) y requiere manejar errores de disponibilidad entre servicios (`502 Bad Gateway` si un servicio dependiente cae).

## Costo
Cero costo adicional de licenciamiento; los 3 servicios comparten el clúster EKS (`2 × t3.small`, ~\$30/mes en operación continua) y utilizan imágenes Alpine ligeras (~130 MB cada una) que minimizan el almacenamiento en ECR (< \$0.10/mes).
