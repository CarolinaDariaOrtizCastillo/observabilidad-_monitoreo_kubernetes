const API_BASE = '';

async function fetchJson(url, options = {}) {
  const res = await fetch(`${API_BASE}${url}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Error HTTP ${res.status}`);
  }
  return data;
}

async function checkHealth() {
  const services = [
    { name: 'clientes-service', url: '/api/clientes' },
    { name: 'catalogo-service', url: '/api/catalogo' },
    { name: 'reservas-service', url: '/api/reservas' }
  ];
  const bar = document.getElementById('health-bar');
  const results = await Promise.all(
    services.map(async (s) => {
      try {
        const res = await fetch(s.url);
        return { name: s.name, ok: res.ok };
      } catch {
        return { name: s.name, ok: false };
      }
    })
  );
  bar.innerHTML = results
    .map(
      (r) =>
        `<span class="health-pill ${r.ok ? 'up' : 'down'}">${r.name}: ${r.ok ? 'Activo' : 'Sin conexión'}</span>`
    )
    .join('');
}

async function cargarClientes() {
  const clientes = await fetchJson('/api/clientes');
  const select = document.getElementById('reserva-cliente');
  select.innerHTML = clientes
    .map((c) => `<option value="${c.id}">${c.nombre} (${c.empresa || c.email})</option>`)
    .join('');
}

async function cargarPaquetes() {
  const paquetes = await fetchJson('/api/catalogo');
  const select = document.getElementById('reserva-paquete');
  select.innerHTML = paquetes
    .map(
      (p) =>
        `<option value="${p.id}">[${p.categoria}] ${p.nombre} — S/ ${p.precio_por_persona}/pers (${p.capacidad_min}-${p.capacidad_max} inv.)</option>`
    )
    .join('');

  const lista = document.getElementById('lista-paquetes');
  lista.innerHTML = paquetes
    .map(
      (p) => `
      <div class="paquete-item">
        <strong>${p.nombre}</strong> (${p.categoria})<br/>
        <span>${p.descripcion || 'Sin descripción'}</span><br/>
        <small>Precio: S/ ${p.precio_por_persona} por persona · Aforo: ${p.capacidad_min} a ${p.capacidad_max} invitados</small>
      </div>`
    )
    .join('');
}

async function cargarReservas() {
  const reservas = await fetchJson('/api/reservas');
  const tbody = document.getElementById('tabla-reservas');
  if (reservas.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9">Aún no hay eventos o caterings agendados.</td></tr>';
    return;
  }
  tbody.innerHTML = reservas
    .map(
      (r) => `
      <tr>
        <td>#${r.id}</td>
        <td>${r.cliente_nombre}</td>
        <td>${r.paquete_nombre}</td>
        <td>${r.categoria}</td>
        <td>${r.fecha_evento}</td>
        <td>${r.invitados}</td>
        <td>S/ ${Number(r.monto_total).toFixed(2)}</td>
        <td><span class="estado-badge estado-${r.estado}">${r.estado}</span></td>
        <td>
          <button class="btn-secondary btn-sm" onclick="cambiarEstado(${r.id}, 'CONFIRMADA')">Confirmar</button>
          <button class="btn-outline btn-sm" onclick="cambiarEstado(${r.id}, 'CANCELADA')">Cancelar</button>
        </td>
      </tr>`
    )
    .join('');
}

window.cambiarEstado = async (id, estado) => {
  try {
    await fetchJson(`/api/reservas/${id}/estado`, {
      method: 'PATCH',
      body: JSON.stringify({ estado })
    });
    await cargarReservas();
  } catch (err) {
    alert(err.message);
  }
};

function setMsg(id, text, ok = true) {
  const el = document.getElementById(id);
  el.textContent = text;
  el.className = `msg ${ok ? 'ok' : 'err'}`;
}

document.getElementById('form-cliente').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const nuevo = await fetchJson('/api/clientes', {
      method: 'POST',
      body: JSON.stringify({
        nombre: document.getElementById('cliente-nombre').value,
        email: document.getElementById('cliente-email').value,
        telefono: document.getElementById('cliente-telefono').value,
        empresa: document.getElementById('cliente-empresa').value
      })
    });
    setMsg('cliente-msg', `Cliente "${nuevo.nombre}" registrado (ID #${nuevo.id}).`, true);
    e.target.reset();
    await cargarClientes();
  } catch (err) {
    setMsg('cliente-msg', err.message, false);
  }
});

document.getElementById('form-paquete').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await fetchJson('/api/catalogo', {
      method: 'POST',
      body: JSON.stringify({
        nombre: document.getElementById('paq-nombre').value,
        categoria: document.getElementById('paq-categoria').value,
        precio_por_persona: Number(document.getElementById('paq-precio').value),
        capacidad_min: Number(document.getElementById('paq-min').value),
        capacidad_max: Number(document.getElementById('paq-max').value),
        descripcion: document.getElementById('paq-desc').value
      })
    });
    e.target.reset();
    await cargarPaquetes();
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById('form-reserva').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const res = await fetchJson('/api/reservas', {
      method: 'POST',
      body: JSON.stringify({
        cliente_id: Number(document.getElementById('reserva-cliente').value),
        paquete_id: Number(document.getElementById('reserva-paquete').value),
        fecha_evento: document.getElementById('reserva-fecha').value,
        invitados: Number(document.getElementById('reserva-invitados').value),
        direccion_evento: document.getElementById('reserva-direccion').value,
        notas: document.getElementById('reserva-notas').value
      })
    });
    setMsg(
      'reserva-msg',
      `Reserva #${res.id} agendada para ${res.cliente_nombre} — Total: S/ ${res.monto_total.toFixed(2)}`,
      true
    );
    e.target.reset();
    await cargarReservas();
  } catch (err) {
    setMsg('reserva-msg', err.message, false);
  }
});

document.getElementById('btn-refrescar').addEventListener('click', cargarReservas);

// Inicializar fecha por defecto (+7 días)
const fechaInput = document.getElementById('reserva-fecha');
const d = new Date();
d.setDate(d.getDate() + 7);
fechaInput.value = d.toISOString().split('T')[0];

Promise.all([checkHealth(), cargarClientes(), cargarPaquetes(), cargarReservas()]).catch((err) => {
  console.error('Error inicializando:', err);
});
