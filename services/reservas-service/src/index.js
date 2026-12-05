const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 8003;
const DB_SCHEMA = process.env.DB_SCHEMA || 'reservas';
const CLIENTES_SERVICE_URL = process.env.CLIENTES_SERVICE_URL || 'http://clientes-service:8001';
const CATALOGO_SERVICE_URL = process.env.CATALOGO_SERVICE_URL || 'http://catalogo-service:8002';

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'elparaiso',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
});

async function initDb(retries = 10, delayMs = 3000) {
  for (let i = 1; i <= retries; i++) {
    try {
      await pool.query(`CREATE SCHEMA IF NOT EXISTS ${DB_SCHEMA}`);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS ${DB_SCHEMA}.reservas (
          id SERIAL PRIMARY KEY,
          cliente_id INT NOT NULL,
          cliente_nombre VARCHAR(120) NOT NULL,
          paquete_id INT NOT NULL,
          paquete_nombre VARCHAR(150) NOT NULL,
          categoria VARCHAR(50) NOT NULL,
          fecha_evento DATE NOT NULL,
          direccion_evento VARCHAR(200) NOT NULL,
          invitados INT NOT NULL,
          monto_total NUMERIC(12, 2) NOT NULL,
          estado VARCHAR(30) DEFAULT 'PENDIENTE',
          notas TEXT DEFAULT '',
          creado_en TIMESTAMP DEFAULT NOW()
        )
      `);
      console.log(`[reservas-service] Base de datos inicializada (esquema: ${DB_SCHEMA})`);
      return;
    } catch (err) {
      console.error(`[reservas-service] Intento ${i}/${retries} fallido al conectar a BD:`, err.message);
      if (i === retries) throw err;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({
      status: 'ok',
      service: 'reservas-service',
      db: 'connected',
      dependencies: {
        clientes: CLIENTES_SERVICE_URL,
        catalogo: CATALOGO_SERVICE_URL
      }
    });
  } catch (err) {
    res.status(503).json({ status: 'error', service: 'reservas-service', error: err.message });
  }
});

app.get('/api/reservas', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, cliente_id, cliente_nombre, paquete_id, paquete_nombre, categoria,
              TO_CHAR(fecha_evento, 'YYYY-MM-DD') AS fecha_evento,
              direccion_evento, invitados, monto_total::float, estado, notas, creado_en
       FROM ${DB_SCHEMA}.reservas
       ORDER BY id DESC`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Error al listar reservas', detalle: err.message });
  }
});

// Caso de uso principal: agendar un evento o catering (orquesta llamadas a clientes-service y catalogo-service)
app.post('/api/reservas', async (req, res) => {
  const {
    cliente_id,
    paquete_id,
    fecha_evento,
    direccion_evento,
    invitados,
    notas = ''
  } = req.body;

  if (!cliente_id || !paquete_id || !fecha_evento || !direccion_evento || !invitados) {
    return res.status(400).json({
      error: 'cliente_id, paquete_id, fecha_evento, direccion_evento e invitados son obligatorios'
    });
  }

  const numInvitados = Number(invitados);
  if (!Number.isInteger(numInvitados) || numInvitados <= 0) {
    return res.status(400).json({ error: 'invitados debe ser un entero positivo' });
  }

  try {
    // 1. Validar cliente llamando a clientes-service vía Kubernetes Service / DNS interno
    const clienteResp = await fetch(`${CLIENTES_SERVICE_URL}/api/clientes/${Number(cliente_id)}`);
    if (clienteResp.status === 404) {
      return res.status(404).json({ error: `Cliente con ID ${cliente_id} no existe` });
    }
    if (!clienteResp.ok) {
      return res.status(502).json({ error: 'Error comunicando con clientes-service' });
    }
    const cliente = await clienteResp.json();

    // 2. Obtener paquete llamando a catalogo-service vía Kubernetes Service / DNS interno
    const paqueteResp = await fetch(`${CATALOGO_SERVICE_URL}/api/catalogo/${Number(paquete_id)}`);
    if (paqueteResp.status === 404) {
      return res.status(404).json({ error: `Paquete con ID ${paquete_id} no existe` });
    }
    if (!paqueteResp.ok) {
      return res.status(502).json({ error: 'Error comunicando con catalogo-service' });
    }
    const paquete = await paqueteResp.json();

    if (numInvitados < paquete.capacidad_min || numInvitados > paquete.capacidad_max) {
      return res.status(400).json({
        error: `El paquete "${paquete.nombre}" admite entre ${paquete.capacidad_min} y ${paquete.capacidad_max} invitados`
      });
    }

    const montoTotal = Number((numInvitados * paquete.precio_por_persona).toFixed(2));

    // 3. Guardar reserva en el esquema propio de reservas-service
    const { rows } = await pool.query(
      `INSERT INTO ${DB_SCHEMA}.reservas
       (cliente_id, cliente_nombre, paquete_id, paquete_nombre, categoria, fecha_evento, direccion_evento, invitados, monto_total, notas)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, cliente_id, cliente_nombre, paquete_id, paquete_nombre, categoria,
                 TO_CHAR(fecha_evento, 'YYYY-MM-DD') AS fecha_evento,
                 direccion_evento, invitados, monto_total::float, estado, notas, creado_en`,
      [
        cliente.id,
        cliente.nombre,
        paquete.id,
        paquete.nombre,
        paquete.categoria,
        fecha_evento,
        direccion_evento.trim(),
        numInvitados,
        montoTotal,
        notas.trim()
      ]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error al agendar reserva', detalle: err.message });
  }
});

app.patch('/api/reservas/:id/estado', async (req, res) => {
  const id = Number(req.params.id);
  const { estado } = req.body;
  const permitidos = ['PENDIENTE', 'CONFIRMADA', 'CANCELADA', 'COMPLETADA'];

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID de reserva inválido' });
  }
  if (!permitidos.includes(estado)) {
    return res.status(400).json({ error: `Estado inválido. Permitidos: ${permitidos.join(', ')}` });
  }

  try {
    const { rows } = await pool.query(
      `UPDATE ${DB_SCHEMA}.reservas
       SET estado = $1
       WHERE id = $2
       RETURNING id, cliente_id, cliente_nombre, paquete_id, paquete_nombre, categoria,
                 TO_CHAR(fecha_evento, 'YYYY-MM-DD') AS fecha_evento,
                 direccion_evento, invitados, monto_total::float, estado, notas, creado_en`,
      [estado, id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Reserva no encontrada' });
    }
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error al actualizar estado de reserva', detalle: err.message });
  }
});

initDb()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`[reservas-service] Escuchando en puerto ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('[reservas-service] Error fatal de inicio:', err);
    process.exit(1);
  });
