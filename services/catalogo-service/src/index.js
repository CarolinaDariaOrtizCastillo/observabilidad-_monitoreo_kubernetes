const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 8002;
const DB_SCHEMA = process.env.DB_SCHEMA || 'catalogo';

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
        CREATE TABLE IF NOT EXISTS ${DB_SCHEMA}.paquetes (
          id SERIAL PRIMARY KEY,
          nombre VARCHAR(150) NOT NULL,
          categoria VARCHAR(50) NOT NULL,
          descripcion TEXT DEFAULT '',
          precio_por_persona NUMERIC(10, 2) NOT NULL,
          capacidad_min INT NOT NULL DEFAULT 10,
          capacidad_max INT NOT NULL DEFAULT 300,
          disponible BOOLEAN DEFAULT TRUE,
          creado_en TIMESTAMP DEFAULT NOW()
        )
      `);

      const { rows } = await pool.query(`SELECT COUNT(*)::int AS total FROM ${DB_SCHEMA}.paquetes`);
      if (rows[0].total === 0) {
        await pool.query(`
          INSERT INTO ${DB_SCHEMA}.paquetes (nombre, categoria, descripcion, precio_por_persona, capacidad_min, capacidad_max) VALUES
          ('Catering Gourmet Corporativo', 'Catering', 'Buffet de 3 tiempos, estaciones de bebidas y personal de servicio.', 85.00, 20, 250),
          ('Organización Integral de Bodas El Paraíso', 'Evento', 'Decoración floral, sonido profesional, maestro de ceremonias y cena de gala.', 140.00, 50, 350),
          ('Coffee Break & Brunch Ejecutivo', 'Catering', 'Bocaditos artesanales, café de especialidad, jugos naturales y menaje.', 45.00, 15, 120),
          ('Fiesta Privada & Aniversarios', 'Evento', 'Toldo, iluminación ambiental, barra libre sin alcohol y catering criollo.', 95.00, 30, 200)
        `);
      }
      console.log(`[catalogo-service] Base de datos inicializada (esquema: ${DB_SCHEMA})`);
      return;
    } catch (err) {
      console.error(`[catalogo-service] Intento ${i}/${retries} fallido al conectar a BD:`, err.message);
      if (i === retries) throw err;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', service: 'catalogo-service', db: 'connected' });
  } catch (err) {
    res.status(503).json({ status: 'error', service: 'catalogo-service', error: err.message });
  }
});

app.get('/api/catalogo', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, nombre, categoria, descripcion, precio_por_persona::float, capacidad_min, capacidad_max, disponible, creado_en
       FROM ${DB_SCHEMA}.paquetes WHERE disponible = TRUE ORDER BY id ASC`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Error al listar paquetes', detalle: err.message });
  }
});

app.get('/api/catalogo/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID de paquete inválido' });
  }
  try {
    const { rows } = await pool.query(
      `SELECT id, nombre, categoria, descripcion, precio_por_persona::float, capacidad_min, capacidad_max, disponible, creado_en
       FROM ${DB_SCHEMA}.paquetes WHERE id = $1`,
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Paquete no encontrado' });
    }
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error al obtener paquete', detalle: err.message });
  }
});

app.post('/api/catalogo', async (req, res) => {
  const {
    nombre,
    categoria,
    descripcion = '',
    precio_por_persona,
    capacidad_min = 10,
    capacidad_max = 300
  } = req.body;

  if (!nombre || !categoria || precio_por_persona == null) {
    return res.status(400).json({ error: 'nombre, categoria y precio_por_persona son obligatorios' });
  }
  const precio = Number(precio_por_persona);
  if (Number.isNaN(precio) || precio <= 0) {
    return res.status(400).json({ error: 'precio_por_persona debe ser mayor a 0' });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO ${DB_SCHEMA}.paquetes (nombre, categoria, descripcion, precio_por_persona, capacidad_min, capacidad_max)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, nombre, categoria, descripcion, precio_por_persona::float, capacidad_min, capacidad_max, disponible, creado_en`,
      [nombre.trim(), categoria.trim(), descripcion.trim(), precio, Number(capacidad_min), Number(capacidad_max)]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error al crear paquete', detalle: err.message });
  }
});

initDb()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`[catalogo-service] Escuchando en puerto ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('[catalogo-service] Error fatal de inicio:', err);
    process.exit(1);
  });
