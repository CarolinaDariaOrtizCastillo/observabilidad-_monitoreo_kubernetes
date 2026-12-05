const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 8001;
const DB_SCHEMA = process.env.DB_SCHEMA || 'clientes';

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
        CREATE TABLE IF NOT EXISTS ${DB_SCHEMA}.clientes (
          id SERIAL PRIMARY KEY,
          nombre VARCHAR(120) NOT NULL,
          email VARCHAR(120) UNIQUE NOT NULL,
          telefono VARCHAR(30) NOT NULL,
          empresa VARCHAR(120) DEFAULT '',
          creado_en TIMESTAMP DEFAULT NOW()
        )
      `);

      const { rows } = await pool.query(`SELECT COUNT(*)::int AS total FROM ${DB_SCHEMA}.clientes`);
      if (rows[0].total === 0) {
        await pool.query(`
          INSERT INTO ${DB_SCHEMA}.clientes (nombre, email, telefono, empresa) VALUES
          ('María Fernanda López', 'maria.lopez@ejemplo.com', '987654321', 'Corporación Andina SAC'),
          ('Carlos Eduardo Mendoza', 'carlos.mendoza@ejemplo.com', '912345678', 'Familia Mendoza')
        `);
      }
      console.log(`[clientes-service] Base de datos inicializada (esquema: ${DB_SCHEMA})`);
      return;
    } catch (err) {
      console.error(`[clientes-service] Intento ${i}/${retries} fallido al conectar a BD:`, err.message);
      if (i === retries) throw err;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', service: 'clientes-service', db: 'connected' });
  } catch (err) {
    res.status(503).json({ status: 'error', service: 'clientes-service', error: err.message });
  }
});

app.get('/api/clientes', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, nombre, email, telefono, empresa, creado_en FROM ${DB_SCHEMA}.clientes ORDER BY id DESC`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Error al listar clientes', detalle: err.message });
  }
});

app.get('/api/clientes/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID de cliente inválido' });
  }
  try {
    const { rows } = await pool.query(
      `SELECT id, nombre, email, telefono, empresa, creado_en FROM ${DB_SCHEMA}.clientes WHERE id = $1`,
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Cliente no encontrado' });
    }
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error al obtener cliente', detalle: err.message });
  }
});

app.post('/api/clientes', async (req, res) => {
  const { nombre, email, telefono, empresa = '' } = req.body;
  if (!nombre || !email || !telefono) {
    return res.status(400).json({ error: 'nombre, email y telefono son obligatorios' });
  }
  try {
    const { rows } = await pool.query(
      `INSERT INTO ${DB_SCHEMA}.clientes (nombre, email, telefono, empresa)
       VALUES ($1, $2, $3, $4)
       RETURNING id, nombre, email, telefono, empresa, creado_en`,
      [nombre.trim(), email.trim().toLowerCase(), telefono.trim(), empresa.trim()]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Ya existe un cliente registrado con ese email' });
    }
    res.status(500).json({ error: 'Error al registrar cliente', detalle: err.message });
  }
});

initDb()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`[clientes-service] Escuchando en puerto ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('[clientes-service] Error fatal de inicio:', err);
    process.exit(1);
  });
