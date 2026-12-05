# ADR-02: Elección de base de datos y aislamiento de datos en Amazon RDS

- **Estado:** Aceptado
- **Fecha:** 2026-12-04

## Contexto
Cada microservicio debe ser dueño de sus propios datos sin leer directamente las tablas de otro servicio. Además, el proyecto opera bajo el plan gratuito de AWS con restricción estricta de créditos.

## Opciones evaluadas
1. **Tres instancias RDS separadas (una por microservicio):** Aislamiento físico total, pero triplica el costo de RDS (~3 × \$15/mes) y excede los límites del plan gratuito.
2. **Una única instancia Amazon RDS PostgreSQL (`db.t4g.micro`, Single-AZ, privada) con esquemas separados (`clientes`, `catalogo`, `reservas`):** Aislamiento lógico estricto por esquema dentro de la misma instancia.
3. **Base de datos dentro de Kubernetes (StatefulSet):** No recomendado en producción por gestión manual de backups y porque la práctica exige Amazon RDS privado.

## Decisión
Se eligió la **opción 2**: una instancia privada de **Amazon RDS PostgreSQL 16 (`db.t4g.micro`, 20 GB gp3, Single-AZ)** ubicada en subredes privadas, accesible únicamente desde el Security Group de los nodos EKS. Cada microservicio recibe su variable `DB_SCHEMA` (`clientes`, `catalogo`, `reservas`) y solo consulta su propio esquema.

## Consecuencias
- **Positivas:** Cumple el principio de propiedad de datos por microservicio, se protege con AWS Secrets Manager + External Secrets Operator y mantiene la base de datos fuera de Internet (`Publicly accessible: No`).
- **Negativas:** Si se requiere migrar un esquema a una instancia física dedicada en el futuro, se deberá hacer dump/restore lógico, aunque el código ya está desacoplado por `DB_SCHEMA`.

## Costo
`db.t4g.micro` (20 GB gp3, Single-AZ) entra en la capa gratuita de AWS (750 horas/mes durante el primer año) o cuesta ~\$13–15 USD/mes fuera de capa gratuita, ahorrando ~\$30/mes frente a 3 instancias separadas.
