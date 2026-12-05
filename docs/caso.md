# Caso de Negocio: El Paraíso — Catering y Organización de Eventos

## 1. Descripción del problema y usuarios

**El Paraíso** es una empresa dedicada a la organización integral de eventos (bodas, aniversarios, eventos corporativos) y servicios de catering gourmet. Actualmente, la empresa gestiona las cotizaciones, el registro de clientes y el agendamiento de fechas mediante hojas de cálculo y mensajes de WhatsApp, lo que genera cruces de horarios, errores al calcular presupuestos por cantidad de invitados y pérdida de seguimiento sobre qué reservas han sido confirmadas o canceladas.

**Usuarios del sistema:**
- **Clientes particulares y empresas:** Consultan el catálogo de paquetes de catering y eventos, registran sus datos y agendan reservas indicando fecha, ubicación y número de invitados.
- **Coordinadores de eventos de El Paraíso:** Registran nuevos paquetes o menús en el catálogo, revisan las reservas agendadas y actualizan su estado (`PENDIENTE`, `CONFIRMADA`, `CANCELADA`, `COMPLETADA`).

El sistema resuelve este problema centralizando el catálogo, la base de clientes y el motor de agendamiento en una arquitectura de microservicios desacoplada sobre AWS, accesible desde una única interfaz web servida por CloudFront.

---

## 2. Casos de uso (demostrables de punta a punta)

1. **CU-01 · Registrar un nuevo cliente:** Un usuario registra sus datos (nombre, correo único, teléfono y empresa) desde el frontend. La petición llega a `clientes-service`, que valida y almacena el registro en su esquema `clientes`.
2. **CU-02 · Consultar y crear paquetes de catering/eventos:** El usuario visualiza los paquetes disponibles con su tarifa por persona y aforo permitido (`catalogo-service`), y el coordinador puede agregar nuevos paquetes.
3. **CU-03 · Agendar un evento o servicio de catering (flujo multi-microservicio):** El usuario selecciona un cliente, un paquete, la fecha, dirección y cantidad de invitados. `reservas-service` recibe la solicitud y **se comunica vía Service de Kubernetes** con `clientes-service` (para verificar que el cliente existe) y con `catalogo-service` (para validar el aforo mínimo/máximo y calcular el `monto_total = invitados × precio_por_persona`), guardando finalmente la reserva en su propio esquema `reservas`.
4. **CU-04 · Confirmar o cancelar una reserva agendada:** El coordinador consulta la tabla de reservas y actualiza el estado de una reserva (`CONFIRMADA` o `CANCELADA`) mediante `PATCH /api/reservas/:id/estado`.
5. **CU-05 · Monitoreo de salud de microservicios:** El frontend consulta el estado de los servicios y Kubernetes ejecuta `readinessProbe` y `livenessProbe` sobre `/health` en cada pod.

---

## 3. Tabla de microservicios

| Microservicio | Responsabilidad | Endpoints REST | Esquema / Datos en RDS |
| :--- | :--- | :--- | :--- |
| `clientes-service` (Puerto 8001) | Gestión y validación de clientes | `GET /health`<br>`GET /api/clientes`<br>`GET /api/clientes/:id`<br>`POST /api/clientes` | Esquema `clientes`<br>Tabla `clientes.clientes` |
| `catalogo-service` (Puerto 8002) | Catálogo de paquetes de catering y eventos | `GET /health`<br>`GET /api/catalogo`<br>`GET /api/catalogo/:id`<br>`POST /api/catalogo` | Esquema `catalogo`<br>Tabla `catalogo.paquetes` |
| `reservas-service` (Puerto 8003) | Agendamiento y estado de reservas (orquesta a los otros 2 servicios) | `GET /health`<br>`GET /api/reservas`<br>`POST /api/reservas`<br>`PATCH /api/reservas/:id/estado` | Esquema `reservas`<br>Tabla `reservas.reservas` |
