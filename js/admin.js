// ============================================================================
// Alma Estética — Panel de Administración Completo (Turnos, Servicios, Tienda, Equipo, Nube)
// ============================================================================

import { db } from './db.js';
import {
  formatARS,
  formatDuration,
  generateCode,
  cleanWhatsAppUrl,
  getCloudConfig,
  saveCloudConfig,
  clearCloudConfig
} from './config.js';

const state = {
  tab: 'dashboard',
  settings: {},
  professionals: [],
  services: [],
  products: [],
  equipment: [],
  appointments: [],
  orders: [],
  serviceSearch: '',
  serviceCat: 'ALL',
  apptDate: '',
  apptStatus: 'ALL'
};

const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  $('toastContainer').appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function openModal(title, html) {
  $('adminModalTitle').textContent = title;
  $('adminModalBody').innerHTML = html;
  $('adminModal').classList.add('open');
}

function closeModal() {
  $('adminModal').classList.remove('open');
}

async function refreshAll() {
  const [settings, professionals, services, products, equipment, appointments, orders] = await Promise.all([
    db.getSettings(),
    db.getProfessionals(true),
    db.getServices(true),
    db.getProducts(true),
    db.getEquipment(true),
    db.getAppointments(),
    db.getOrders()
  ]);
  state.settings = settings;
  state.professionals = professionals;
  state.services = services;
  state.products = products;
  state.equipment = equipment;
  state.appointments = appointments;
  state.orders = orders;

  $('sidebarCloudStatus').textContent = db.isCloud() ? '☁️ Conectado a Supabase' : '💻 Modo Local';

  renderDashboard();
  renderAppointments();
  renderServices();
  renderEquipmentAdmin();
  renderProducts();
  renderOrders();
  renderProfessionals();
  renderBranding();
  renderSettings();
}

function switchTab(tab) {
  state.tab = tab;
  document.querySelectorAll('.admin-tab').forEach((s) => (s.style.display = 'none'));
  const target = $(`tab-${tab}`);
  if (target) target.style.display = 'block';
  document.querySelectorAll('.admin-nav-btn[data-tab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
}

// ---------- DASHBOARD ----------
function renderDashboard() {
  const today = new Date().toISOString().slice(0, 10);
  const todayAppts = state.appointments.filter((a) => a.appointment_date === today && a.status !== 'cancelado');
  const pendingAppts = state.appointments.filter((a) => a.status === 'pendiente');
  const activeOrders = state.orders.filter((o) => o.status !== 'entregado' && o.status !== 'cancelado');
  const flaggedServices = state.services.filter((s) => s.review_note || (Number(s.price) > 0 && Number(s.price) < 500));

  $('dashboardKpis').innerHTML = `
    <div class="kpi-card">
      <div class="kpi-label">Turnos de hoy</div>
      <div class="kpi-value">${todayAppts.length}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Turnos pendientes</div>
      <div class="kpi-value">${pendingAppts.length}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Pedidos abiertos</div>
      <div class="kpi-value">${activeOrders.length}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Servicios activos</div>
      <div class="kpi-value">${state.services.filter((s) => s.active !== false).length}</div>
    </div>
  `;

  const nextAppts = state.appointments
    .filter((a) => a.status !== 'cancelado' && a.appointment_date >= today)
    .slice(0, 5);

  $('dashboardWidgets').innerHTML = `
    <div class="card">
      <h3 style="margin-top:0; color:var(--teal-deep);">📅 Próximos turnos</h3>
      ${
        nextAppts.length
          ? nextAppts
              .map(
                (a) => `
                <div style="display:flex; justify-content:space-between; gap:0.5rem; padding:0.65rem 0; border-bottom:1px solid var(--border); font-size:0.88rem;">
                  <div>
                    <strong>${escapeHtml(a.appointment_date)} ${escapeHtml(a.start_time)}</strong> · ${escapeHtml(a.client_name)}
                    <div style="color:var(--muted); font-size:0.8rem;">${escapeHtml(a.professional_name)} · ${(a.services_json || []).map((x) => escapeHtml(x.name)).join(', ')}</div>
                  </div>
                  <span class="status-badge status-${escapeHtml(a.status)}">${escapeHtml(a.status)}</span>
                </div>`
              )
              .join('')
          : '<p style="color:var(--muted);">Todavía no hay turnos próximos cargados.</p>'
      }
    </div>
    <div class="card">
      <h3 style="margin-top:0; color:var(--teal-deep);">⚠️ Alertas de revisión rápida</h3>
      ${
        flaggedServices.length
          ? `<p style="font-size:0.86rem; color:var(--warning);">Detectamos servicios importados de AgendaPro con precios inusuales (posibles errores de tipeo):</p>` +
            flaggedServices
              .map(
                (s) => `
                <div style="display:flex; justify-content:space-between; align-items:center; padding:0.55rem 0; border-bottom:1px solid var(--border); font-size:0.86rem;">
                  <span><strong>${escapeHtml(s.name)}</strong> (${formatARS(s.price)})</span>
                  <button class="btn btn-outline btn-sm" data-edit-srv="${s.id}">Corregir</button>
                </div>`
              )
              .join('')
          : '<p style="color:var(--success); font-weight:600;">✓ Todo el catálogo tiene precios consistentes.</p>'
      }
    </div>
  `;
}

// ---------- APPOINTMENTS ----------
function renderAppointments() {
  let list = [...state.appointments];
  if (state.apptDate) list = list.filter((a) => a.appointment_date === state.apptDate);
  if (state.apptStatus !== 'ALL') list = list.filter((a) => a.status === state.apptStatus);

  if (!list.length) {
    $('appointmentsTableWrap').innerHTML =
      '<div style="padding:2rem; text-align:center; color:var(--muted);">No hay turnos para los filtros seleccionados.</div>';
    return;
  }

  $('appointmentsTableWrap').innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Fecha / Hora</th>
          <th>Clienta</th>
          <th>Servicios</th>
          <th>Profesional</th>
          <th>Total / Pago</th>
          <th>Estado</th>
          <th>Acciones</th>
        </tr>
      </thead>
      <tbody>
        ${list
          .map((a) => {
            const waMsg = `¡Hola ${a.client_name}! Te recordamos tu turno en Alma Estética el ${a.appointment_date} a las ${a.start_time} hs (${(a.services_json || []).map((s) => s.name).join(', ')}). ¡Te esperamos!`;
            const waUrl = cleanWhatsAppUrl(a.client_phone, waMsg);
            return `
              <tr>
                <td><strong>${escapeHtml(a.appointment_date)}</strong><br/>${escapeHtml(a.start_time)} – ${escapeHtml(a.end_time)}<br/><small style="color:var(--muted);">${escapeHtml(a.code)}</small></td>
                <td><strong>${escapeHtml(a.client_name)}</strong><br/><small>${escapeHtml(a.client_phone)}</small></td>
                <td>${(a.services_json || []).map((s) => escapeHtml(s.name)).join('<br/>')}</td>
                <td>${escapeHtml(a.professional_name)}</td>
                <td>
                  <strong>${formatARS(a.total_price)}</strong><br/>
                  <small>${escapeHtml(a.payment_method)}</small><br/>
                  <select class="input-control" style="padding:0.25rem; font-size:0.78rem; margin-top:0.25rem;" data-appt-pay-status="${a.id}">
                    <option value="pendiente" ${a.payment_status === 'pendiente' ? 'selected' : ''}>Pago pendiente</option>
                    <option value="senado" ${a.payment_status === 'senado' ? 'selected' : ''}>Señado</option>
                    <option value="pagado" ${a.payment_status === 'pagado' ? 'selected' : ''}>Pagado 100%</option>
                  </select>
                </td>
                <td>
                  <select class="input-control" style="padding:0.3rem; font-size:0.8rem;" data-appt-status="${a.id}">
                    <option value="pendiente" ${a.status === 'pendiente' ? 'selected' : ''}>Pendiente</option>
                    <option value="confirmado" ${a.status === 'confirmado' ? 'selected' : ''}>Confirmado</option>
                    <option value="completado" ${a.status === 'completado' ? 'selected' : ''}>Completado</option>
                    <option value="cancelado" ${a.status === 'cancelado' ? 'selected' : ''}>Cancelado</option>
                  </select>
                </td>
                <td>
                  <div style="display:flex; gap:0.35rem; flex-wrap:wrap;">
                    <a href="${waUrl}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm" title="Enviar recordatorio WhatsApp">💬</a>
                    <button class="btn btn-outline btn-sm" data-del-appt="${a.id}" style="color:var(--danger);">🗑</button>
                  </div>
                </td>
              </tr>`;
          })
          .join('')}
      </tbody>
    </table>`;
}

function openManualApptModal() {
  const today = new Date().toISOString().slice(0, 10);
  openModal(
    'Cargar Turno Manual',
    `
    <form id="manualApptForm">
      <div class="form-grid">
        <div class="form-field"><label>Nombre Clienta *</label><input id="maName" class="input-control" required /></div>
        <div class="form-field"><label>WhatsApp *</label><input id="maPhone" class="input-control" required /></div>
      </div>
      <div class="form-field">
        <label>Servicio *</label>
        <select id="maService" class="input-control" required>
          ${state.services.map((s) => `<option value="${s.id}">${escapeHtml(s.category)} — ${escapeHtml(s.name)} (${formatARS(s.price)})</option>`).join('')}
        </select>
      </div>
      <div class="form-grid">
        <div class="form-field">
          <label>Profesional *</label>
          <select id="maProf" class="input-control" required>
            ${state.professionals.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label>Forma de pago</label>
          <select id="maPay" class="input-control">
            <option value="local">En el Local</option>
            <option value="transferencia">Transferencia</option>
            <option value="mercadopago">Mercado Pago</option>
          </select>
        </div>
      </div>
      <div class="form-grid">
        <div class="form-field"><label>Fecha *</label><input type="date" id="maDate" class="input-control" value="${today}" required /></div>
        <div class="form-field"><label>Hora *</label><input type="time" id="maTime" class="input-control" value="10:00" required /></div>
      </div>
      <button type="submit" class="btn btn-primary btn-block">Guardar Turno</button>
    </form>`
  );

  $('manualApptForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const srv = state.services.find((s) => s.id === $('maService').value);
    const prof = state.professionals.find((p) => p.id === $('maProf').value);
    const start = $('maTime').value;
    const [h, m] = start.split(':').map(Number);
    const endMin = h * 60 + m + (srv?.duration_min || 30);
    const endTime = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;
    await db.createAppointment({
      code: generateCode('ALMA'),
      client_name: $('maName').value.trim(),
      client_phone: $('maPhone').value.trim(),
      client_email: '',
      notes: 'Cargado desde Admin',
      professional_id: prof?.id || null,
      professional_name: prof?.name || 'Equipo',
      services_json: srv ? [{ id: srv.id, name: srv.name, price: srv.price, duration_min: srv.duration_min }] : [],
      total_duration_min: srv?.duration_min || 30,
      total_price: srv?.price || 0,
      appointment_date: $('maDate').value,
      start_time: start,
      end_time: endTime,
      payment_method: $('maPay').value,
      payment_status: 'pendiente',
      status: 'confirmado'
    });
    closeModal();
    toast('Turno cargado en la agenda');
    await refreshAll();
  });
}

// ---------- SERVICES ----------
function renderServices() {
  const cats = [...new Set(state.services.map((s) => s.category))].sort();
  const sel = $('adminServiceCatFilter');
  sel.innerHTML =
    `<option value="ALL">Todas las categorías (${state.services.length})</option>` +
    cats.map((c) => `<option value="${escapeHtml(c)}" ${state.serviceCat === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('');

  const q = state.serviceSearch.trim().toLowerCase();
  const filtered = state.services.filter((s) => {
    if (state.serviceCat !== 'ALL' && s.category !== state.serviceCat) return false;
    if (!q) return true;
    return s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q);
  });

  $('servicesTableWrap').innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Categoría</th>
          <th>Servicio</th>
          <th>Duración</th>
          <th>Sesiones</th>
          <th>Precio</th>
          <th>Estado</th>
          <th>Acciones</th>
        </tr>
      </thead>
      <tbody>
        ${filtered
          .map(
            (s) => `
            <tr>
              <td><small style="font-weight:700; color:var(--teal);">${escapeHtml(s.category)}</small></td>
              <td>
                <strong>${escapeHtml(s.name)}</strong>
                ${s.featured ? '<span class="status-badge status-confirmado" style="margin-left:0.35rem;">Destacado</span>' : ''}
                ${s.review_note ? `<div style="color:var(--warning); font-size:0.78rem;">⚠️ ${escapeHtml(s.review_note)}</div>` : ''}
              </td>
              <td>${formatDuration(s.duration_min)}</td>
              <td>${s.sessions || 1}</td>
              <td><strong>${formatARS(s.price)}</strong></td>
              <td><span class="status-badge ${s.active !== false ? 'status-pagado' : 'status-cancelado'}">${s.active !== false ? 'Activo' : 'Oculto'}</span></td>
              <td>
                <div style="display:flex; gap:0.35rem;">
                  <button class="btn btn-outline btn-sm" data-edit-srv="${s.id}">Editar</button>
                  <button class="btn btn-outline btn-sm" data-del-srv="${s.id}" style="color:var(--danger);">🗑</button>
                </div>
              </td>
            </tr>`
          )
          .join('')}
      </tbody>
    </table>`;
}

function openServiceModal(srv = null) {
  const cats = [...new Set(state.services.map((s) => s.category))].sort();
  openModal(
    srv ? 'Editar Servicio' : 'Nuevo Servicio',
    `
    <form id="serviceForm">
      <div class="form-field">
        <label>Categoría *</label>
        <input id="sfCat" list="catList" class="input-control" value="${escapeHtml(srv?.category || '')}" required placeholder="Ej: TRATAMIENTOS FACIALES" />
        <datalist id="catList">${cats.map((c) => `<option value="${escapeHtml(c)}">`).join('')}</datalist>
      </div>
      <div class="form-field"><label>Nombre del servicio *</label><input id="sfName" class="input-control" value="${escapeHtml(srv?.name || '')}" required /></div>
      <div class="form-field"><label>Descripción breve</label><textarea id="sfDesc" class="input-control" rows="2">${escapeHtml(srv?.description || '')}</textarea></div>
      <div class="form-grid">
        <div class="form-field"><label>Precio ($ ARS) *</label><input type="number" id="sfPrice" class="input-control" value="${srv?.price ?? 0}" min="0" required /></div>
        <div class="form-field"><label>Duración (minutos) *</label><input type="number" id="sfDur" class="input-control" value="${srv?.duration_min ?? 30}" min="5" required /></div>
      </div>
      <div class="form-field">
        <label>Foto del tratamiento (opcional)</label>
        <div style="display:flex; align-items:center; gap:0.75rem; flex-wrap:wrap;">
          ${srv?.image_url ? `<img id="sfImgPreview" src="${escapeHtml(srv.image_url)}" style="width:68px; height:52px; border-radius:8px; object-fit:cover; border:1px solid var(--aqua-border);" />` : `<img id="sfImgPreview" style="display:none; width:68px; height:52px; border-radius:8px; object-fit:cover; border:1px solid var(--aqua-border);" />`}
          <input type="file" id="sfFile" class="input-control" accept="image/*" style="flex:1;" />
          ${srv?.image_url ? `<button type="button" class="btn btn-ghost btn-sm" id="sfClearImg">Quitar</button>` : ''}
        </div>
        <input type="hidden" id="sfImageUrl" value="${escapeHtml(srv?.image_url || '')}" />
      </div>
      <div class="form-grid">
        <div class="form-field"><label>Cantidad de sesiones</label><input type="number" id="sfSessions" class="input-control" value="${srv?.sessions ?? 1}" min="1" /></div>
        <div class="form-field" style="justify-content:center; padding-top:1.2rem;">
          <label><input type="checkbox" id="sfFeatured" ${srv?.featured ? 'checked' : ''} /> Mostrar en Destacados</label>
          <label><input type="checkbox" id="sfActive" ${srv?.active !== false ? 'checked' : ''} /> Visible para reservas</label>
        </div>
      </div>
      <button type="submit" class="btn btn-primary btn-block">Guardar Servicio</button>
    </form>`
  );

  $('sfFile')?.addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) {
      $('sfImgPreview').src = URL.createObjectURL(f);
      $('sfImgPreview').style.display = 'block';
    }
  });
  $('sfClearImg')?.addEventListener('click', () => {
    $('sfImageUrl').value = '';
    $('sfImgPreview').style.display = 'none';
  });

  $('serviceForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    let imgUrl = $('sfImageUrl').value;
    const file = $('sfFile').files[0];
    if (file) imgUrl = await db.uploadImage(file, 'services');
    await db.saveService({
      id: srv?.id,
      category: $('sfCat').value.trim(),
      name: $('sfName').value.trim(),
      description: $('sfDesc').value.trim(),
      image_url: imgUrl,
      price: Number($('sfPrice').value),
      duration_min: Number($('sfDur').value),
      sessions: Number($('sfSessions').value) || 1,
      featured: $('sfFeatured').checked,
      active: $('sfActive').checked,
      review_note: ''
    });
    closeModal();
    toast('Servicio guardado ✓');
    await refreshAll();
  });
}

function openBulkPriceModal() {
  const cats = [...new Set(state.services.map((s) => s.category))].sort();
  openModal(
    'Actualización Masiva de Precios',
    `
    <form id="bulkPriceForm">
      <p style="font-size:0.88rem; color:var(--muted); margin-top:0;">Aumentá o ajustá precios por porcentaje en segundos (con redondeo limpio).</p>
      <div class="form-field">
        <label>Aplicar a</label>
        <select id="bpCat" class="input-control">
          <option value="ALL">Todos los servicios (${state.services.length})</option>
          ${cats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
        </select>
      </div>
      <div class="form-grid">
        <div class="form-field"><label>Porcentaje (% ej: 10 o -5)</label><input type="number" id="bpPercent" class="input-control" value="10" step="1" required /></div>
        <div class="form-field">
          <label>Redondear a múltiplos de</label>
          <select id="bpRound" class="input-control">
            <option value="500">$500</option>
            <option value="1000">$1.000</option>
            <option value="100">$100</option>
            <option value="1">Sin redondeo</option>
          </select>
        </div>
      </div>
      <button type="submit" class="btn btn-gold btn-block">Aplicar Ajuste de Precios</button>
    </form>`
  );

  $('bulkPriceForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const cat = $('bpCat').value;
    const pct = Number($('bpPercent').value);
    const roundTo = Number($('bpRound').value);
    if (!confirm(`¿Aplicar un ${pct > 0 ? '+' : ''}${pct}% a ${cat === 'ALL' ? 'TODOS los servicios' : cat}?`)) return;
    const count = await db.bulkUpdatePrices(cat, pct, roundTo);
    closeModal();
    toast(`¡Se actualizaron ${count} servicios!`);
    await refreshAll();
  });
}

// ---------- EQUIPMENT / APARATOLOGÍA ----------
function getDefaultEqThumb(eq) {
  if (eq.image_url) return eq.image_url;
  const slug = String(eq.slug || '').toLowerCase();
  if (slug.includes('spa')) return './assets/eq-head-spa.jpg';
  if (slug.includes('hifu') || slug.includes('morpheus') || slug.includes('crio')) return './assets/eq-facial.jpg';
  return './assets/eq-corporal.jpg';
}

function renderEquipmentAdmin() {
  const grid = $('adminEquipmentGrid');
  if (!grid) return;
  grid.innerHTML = state.equipment
    .map(
      (eq) => `
      <div class="card" style="display:flex; flex-direction:column; padding:0; overflow:hidden;">
        <div style="height:150px; background:var(--aqua-soft); position:relative; overflow:hidden;">
          <img src="${escapeHtml(getDefaultEqThumb(eq))}" alt="${escapeHtml(eq.name)}" style="width:100%; height:100%; object-fit:cover;" />
          <span class="pill-badge">${eq.image_url ? '📸 Foto real' : '🖼 Foto base'}</span>
        </div>
        <div style="padding:1.15rem; display:flex; flex-direction:column; flex:1;">
          <span class="service-cat-tag">${escapeHtml(eq.category)}</span>
          <h3 style="margin:0.15rem 0 0.25rem; color:var(--aqua-ink);">${escapeHtml(eq.name)}</h3>
          <p style="font-size:0.83rem; color:var(--aqua-mid); font-weight:600; margin:0 0 0.5rem;">${escapeHtml(eq.tagline)}</p>
          <p style="font-size:0.83rem; color:var(--muted); margin:0 0 0.85rem; flex:1;">${escapeHtml((eq.summary || '').slice(0, 110))}...</p>
          <div style="font-size:0.78rem; color:var(--muted); margin-bottom:0.85rem;">
            ${eq.video_url ? '▶ Video / Reel vinculado' : 'Sin video aún'}
          </div>
          <div style="display:flex; gap:0.45rem;">
            <button class="btn btn-primary btn-sm" data-edit-eq="${eq.id}">Editar foto y ficha</button>
            <button class="btn btn-outline btn-sm" data-del-eq="${eq.id}" style="color:var(--danger);">🗑</button>
          </div>
        </div>
      </div>`
    )
    .join('');
}

function openEquipmentModal(eq = null) {
  const benefitsText = Array.isArray(eq?.benefits_json) ? eq.benefits_json.join('\n') : '';
  const zonesText = Array.isArray(eq?.zones_json) ? eq.zones_json.join(', ') : '';
  const thumb = eq ? getDefaultEqThumb(eq) : './assets/eq-corporal.jpg';
  openModal(
    eq ? `Editar Equipo: ${eq.name}` : 'Nuevo Equipo / Aparatología',
    `
    <form id="equipmentForm">
      <div style="display:flex; align-items:center; gap:1rem; background:var(--aqua-mist); border:1px solid var(--aqua-border); border-radius:var(--radius-sm); padding:0.85rem; margin-bottom:1rem; flex-wrap:wrap;">
        <img id="efImgPreview" src="${escapeHtml(thumb)}" style="width:110px; height:82px; object-fit:cover; border-radius:10px; border:2px solid #fff; box-shadow:var(--shadow-sm);" />
        <div style="flex:1; min-width:200px;">
          <label style="display:block; font-size:0.83rem; font-weight:700; margin-bottom:0.35rem;">Foto real del aparato</label>
          <input type="file" id="efFile" class="input-control" accept="image/*" style="padding:0.45rem; font-size:0.82rem;" />
          ${eq?.image_url ? `<button type="button" class="btn btn-ghost btn-sm" id="efClearImg" style="margin-top:0.3rem;">Volver a imagen por defecto</button>` : ''}
          <input type="hidden" id="efImageUrl" value="${escapeHtml(eq?.image_url || '')}" />
        </div>
      </div>

      <div class="form-grid">
        <div class="form-field"><label>Nombre del equipo *</label><input id="efName" class="input-control" value="${escapeHtml(eq?.name || '')}" required placeholder="Ej: Vela Slim Plus" /></div>
        <div class="form-field"><label>Categoría *</label><input id="efCat" class="input-control" value="${escapeHtml(eq?.category || 'Aparatología Corporal')}" required /></div>
      </div>
      <div class="form-field"><label>Subtítulo / Promesa</label><input id="efTagline" class="input-control" value="${escapeHtml(eq?.tagline || '')}" placeholder="Ej: Modelado corporal sin cirugía" /></div>
      <div class="form-field"><label>Resumen promocional</label><textarea id="efSummary" class="input-control" rows="2">${escapeHtml(eq?.summary || '')}</textarea></div>
      <div class="form-field"><label>¿Cómo funciona? (explicación detallada)</label><textarea id="efHow" class="input-control" rows="3">${escapeHtml(eq?.how_it_works || '')}</textarea></div>
      <div class="form-field"><label>Beneficios (uno por renglón)</label><textarea id="efBenefits" class="input-control" rows="4" placeholder="Reduce celulitis&#10;Activa el drenaje linfático">${escapeHtml(benefitsText)}</textarea></div>
      <div class="form-grid">
        <div class="form-field"><label>Zonas de aplicación (separadas por coma)</label><input id="efZones" class="input-control" value="${escapeHtml(zonesText)}" placeholder="Abdomen, Glúteos, Piernas" /></div>
        <div class="form-field"><label>Palabra clave para enlazar turnos</label><input id="efQuery" class="input-control" value="${escapeHtml(eq?.related_service_query || '')}" placeholder="Ej: Vela Slim" /></div>
      </div>
      <div class="form-field"><label>Duración / Protocolo de sesiones</label><input id="efSession" class="input-control" value="${escapeHtml(eq?.session_info || '')}" placeholder="Ej: Sesiones de 30 min · Packs x4" /></div>
      <div class="form-grid">
        <div class="form-field"><label>Subir video corto (.mp4, opcional)</label><input type="file" id="efVideoFile" class="input-control" accept="video/mp4,video/webm" style="padding:0.45rem; font-size:0.82rem;" /></div>
        <div class="form-field"><label>O pegar link de Reel / Video Instagram</label><input id="efVideo" class="input-control" value="${escapeHtml(eq?.video_url || '')}" placeholder="https://www.instagram.com/reel/..." /></div>
      </div>
      <div style="display:flex; gap:1rem; margin-bottom:1rem;">
        <label><input type="checkbox" id="efFeatured" ${eq?.featured !== false ? 'checked' : ''} /> Destacar en Inicio</label>
        <label><input type="checkbox" id="efActive" ${eq?.active !== false ? 'checked' : ''} /> Visible en la web</label>
      </div>
      <button type="submit" class="btn btn-primary btn-block" id="efSubmitBtn">Guardar Ficha del Equipo</button>
    </form>`
  );

  $('efFile')?.addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) $('efImgPreview').src = URL.createObjectURL(f);
  });
  $('efClearImg')?.addEventListener('click', () => {
    $('efImageUrl').value = '';
    $('efImgPreview').src = './assets/eq-corporal.jpg';
  });

  $('equipmentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('efSubmitBtn').disabled = true;
    $('efSubmitBtn').textContent = 'Subiendo y guardando...';
    try {
      let imgUrl = $('efImageUrl').value;
      const file = $('efFile').files[0];
      if (file) imgUrl = await db.uploadImage(file, 'equipment');

      let vidUrl = $('efVideo').value.trim();
      const vidFile = $('efVideoFile').files[0];
      if (vidFile) vidUrl = await db.uploadImage(vidFile, 'equipment-videos');

      const benefits = $('efBenefits')
        .value.split('\n')
        .map((x) => x.trim())
        .filter(Boolean);
      const zones = $('efZones')
        .value.split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      await db.saveEquipment({
        id: eq?.id,
        slug: eq?.slug || $('efName').value.trim(),
        name: $('efName').value.trim(),
        category: $('efCat').value.trim(),
        tagline: $('efTagline').value.trim(),
        summary: $('efSummary').value.trim(),
        how_it_works: $('efHow').value.trim(),
        benefits_json: benefits,
        zones_json: zones,
        session_info: $('efSession').value.trim(),
        image_url: imgUrl,
        video_url: vidUrl,
        related_service_query: $('efQuery').value.trim(),
        sort_order: eq?.sort_order ?? state.equipment.length + 1,
        featured: $('efFeatured').checked,
        active: $('efActive').checked
      });
      closeModal();
      toast('Ficha del equipo guardada ✓');
      await refreshAll();
    } catch (err) {
      toast('Error guardando equipo: ' + err.message);
    } finally {
      if ($('efSubmitBtn')) {
        $('efSubmitBtn').disabled = false;
        $('efSubmitBtn').textContent = 'Guardar Ficha del Equipo';
      }
    }
  });
}

// ---------- PRODUCTS ----------
function renderProducts() {
  $('productsTableWrap').innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Producto</th>
          <th>Categoría</th>
          <th>Precio</th>
          <th>Stock</th>
          <th>Tipo</th>
          <th>Acciones</th>
        </tr>
      </thead>
      <tbody>
        ${state.products
          .map(
            (p) => `
            <tr>
              <td>
                <div style="display:flex; align-items:center; gap:0.65rem;">
                  ${
                    p.image_url
                      ? `<img src="${escapeHtml(p.image_url)}" style="width:42px; height:42px; border-radius:8px; object-fit:cover;" />`
                      : `<span style="font-size:1.5rem;">${p.is_voucher ? '🎁' : '🧴'}</span>`
                  }
                  <div>
                    <strong>${escapeHtml(p.name)}</strong>
                    <div style="font-size:0.78rem; color:var(--muted);">${escapeHtml((p.description || '').slice(0, 75))}</div>
                  </div>
                </div>
              </td>
              <td>${escapeHtml(p.category)}</td>
              <td><strong>${formatARS(p.price)}</strong>${p.compare_price ? `<br/><small style="text-decoration:line-through; color:var(--muted);">${formatARS(p.compare_price)}</small>` : ''}</td>
              <td><strong>${p.stock}</strong></td>
              <td>${p.is_voucher ? '<span class="status-badge status-pendiente">Voucher</span>' : '<span class="status-badge status-confirmado">Producto</span>'}</td>
              <td>
                <div style="display:flex; gap:0.35rem;">
                  <button class="btn btn-outline btn-sm" data-edit-prod="${p.id}">Editar</button>
                  <button class="btn btn-outline btn-sm" data-del-prod="${p.id}" style="color:var(--danger);">🗑</button>
                </div>
              </td>
            </tr>`
          )
          .join('')}
      </tbody>
    </table>`;
}

function openProductModal(prod = null) {
  openModal(
    prod ? 'Editar Producto' : 'Nuevo Producto / Gift Voucher',
    `
    <form id="productForm">
      <div class="form-grid">
        <div class="form-field"><label>Categoría *</label><input id="pfCat" class="input-control" value="${escapeHtml(prod?.category || 'Alma Skin · Facial')}" required /></div>
        <div class="form-field"><label>Stock *</label><input type="number" id="pfStock" class="input-control" value="${prod?.stock ?? 10}" min="0" required /></div>
      </div>
      <div class="form-field"><label>Nombre *</label><input id="pfName" class="input-control" value="${escapeHtml(prod?.name || '')}" required /></div>
      <div class="form-field"><label>Descripción</label><textarea id="pfDesc" class="input-control" rows="2">${escapeHtml(prod?.description || '')}</textarea></div>
      <div class="form-grid">
        <div class="form-field"><label>Precio ($ ARS) *</label><input type="number" id="pfPrice" class="input-control" value="${prod?.price ?? 0}" min="0" required /></div>
        <div class="form-field"><label>Precio anterior (tachado, opcional)</label><input type="number" id="pfCompare" class="input-control" value="${prod?.compare_price ?? ''}" min="0" /></div>
      </div>
      <div class="form-field">
        <label>Foto del producto</label>
        <div style="display:flex; align-items:center; gap:0.75rem; flex-wrap:wrap;">
          ${prod?.image_url ? `<img id="pfImgPreview" src="${escapeHtml(prod.image_url)}" style="width:68px; height:68px; border-radius:10px; object-fit:cover; border:1px solid var(--aqua-border);" />` : `<img id="pfImgPreview" style="display:none; width:68px; height:68px; border-radius:10px; object-fit:cover; border:1px solid var(--aqua-border);" />`}
          <input type="file" id="pfFile" class="input-control" accept="image/*" style="flex:1;" />
          ${prod?.image_url ? `<button type="button" class="btn btn-ghost btn-sm" id="pfClearImg">Quitar</button>` : ''}
        </div>
        <input type="hidden" id="pfImageUrl" value="${escapeHtml(prod?.image_url || '')}" />
      </div>
      <div style="display:flex; gap:1rem; flex-wrap:wrap; margin-bottom:1rem;">
        <label><input type="checkbox" id="pfVoucher" ${prod?.is_voucher ? 'checked' : ''} /> Es Gift Voucher</label>
        <label><input type="checkbox" id="pfFeatured" ${prod?.featured ? 'checked' : ''} /> Destacar en Inicio</label>
        <label><input type="checkbox" id="pfActive" ${prod?.active !== false ? 'checked' : ''} /> Activo en tienda</label>
      </div>
      <button type="submit" class="btn btn-primary btn-block">Guardar Producto</button>
    </form>`
  );

  $('pfFile')?.addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) {
      $('pfImgPreview').src = URL.createObjectURL(f);
      $('pfImgPreview').style.display = 'block';
    }
  });
  $('pfClearImg')?.addEventListener('click', () => {
    $('pfImageUrl').value = '';
    $('pfImgPreview').style.display = 'none';
  });

  $('productForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    let imgUrl = $('pfImageUrl').value;
    const file = $('pfFile').files[0];
    if (file) {
      imgUrl = await db.uploadImage(file, 'products');
    }
    await db.saveProduct({
      id: prod?.id,
      category: $('pfCat').value.trim(),
      name: $('pfName').value.trim(),
      description: $('pfDesc').value.trim(),
      price: Number($('pfPrice').value),
      compare_price: $('pfCompare').value ? Number($('pfCompare').value) : null,
      stock: Number($('pfStock').value),
      image_url: imgUrl,
      is_voucher: $('pfVoucher').checked,
      featured: $('pfFeatured').checked,
      active: $('pfActive').checked
    });
    closeModal();
    toast('Producto guardado ✓');
    await refreshAll();
  });
}

// ---------- ORDERS ----------
function renderOrders() {
  if (!state.orders.length) {
    $('ordersTableWrap').innerHTML =
      '<div style="padding:2rem; text-align:center; color:var(--muted);">Aún no ingresaron pedidos desde la tienda.</div>';
    return;
  }
  $('ordersTableWrap').innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Código</th>
          <th>Clienta</th>
          <th>Productos</th>
          <th>Entrega</th>
          <th>Total / Pago</th>
          <th>Estado</th>
          <th>Contacto</th>
        </tr>
      </thead>
      <tbody>
        ${state.orders
          .map((o) => {
            const waUrl = cleanWhatsAppUrl(
              o.client_phone,
              `¡Hola ${o.client_name}! Te escribimos de Alma Estética por tu pedido ${o.code} 😊`
            );
            return `
              <tr>
                <td><strong>${escapeHtml(o.code)}</strong></td>
                <td><strong>${escapeHtml(o.client_name)}</strong><br/><small>${escapeHtml(o.client_phone)}</small></td>
                <td>${(o.items_json || []).map((i) => `${i.qty}x ${escapeHtml(i.name)}`).join('<br/>')}</td>
                <td>${escapeHtml(o.delivery_method)}${o.delivery_address ? `<br/><small>${escapeHtml(o.delivery_address)}</small>` : ''}</td>
                <td><strong>${formatARS(o.total_price)}</strong><br/><small>${escapeHtml(o.payment_method)}</small></td>
                <td>
                  <select class="input-control" style="padding:0.3rem; font-size:0.8rem;" data-order-status="${o.id}">
                    <option value="nuevo" ${o.status === 'nuevo' ? 'selected' : ''}>Nuevo</option>
                    <option value="confirmado" ${o.status === 'confirmado' ? 'selected' : ''}>Confirmado</option>
                    <option value="preparando" ${o.status === 'preparando' ? 'selected' : ''}>Preparando</option>
                    <option value="entregado" ${o.status === 'entregado' ? 'selected' : ''}>Entregado</option>
                    <option value="cancelado" ${o.status === 'cancelado' ? 'selected' : ''}>Cancelado</option>
                  </select>
                </td>
                <td><a href="${waUrl}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">💬</a></td>
              </tr>`;
          })
          .join('')}
      </tbody>
    </table>`;
}

// ---------- PROFESSIONALS ----------
function renderProfessionals() {
  $('adminProfsGrid').innerHTML = state.professionals
    .map(
      (p) => `
      <div class="card">
        <div style="display:flex; align-items:center; gap:0.85rem; margin-bottom:0.75rem;">
          ${
            p.avatar_url
              ? `<img src="${escapeHtml(p.avatar_url)}" alt="${escapeHtml(p.name)}" style="width:54px; height:54px; border-radius:50%; object-fit:cover; border:2px solid var(--aqua-pastel);" />`
              : `<div class="prof-avatar">${escapeHtml(p.name[0])}</div>`
          }
          <div>
            <strong>${escapeHtml(p.name)}</strong>
            <div style="font-size:0.8rem; color:var(--gold); font-weight:700;">${escapeHtml(p.role)}</div>
          </div>
        </div>
        <p style="font-size:0.85rem; color:var(--muted); margin:0 0 0.75rem;">${escapeHtml(p.bio || '')}</p>
        <div style="font-size:0.8rem; color:var(--muted); margin-bottom:0.9rem;">🕒 ${escapeHtml(p.start_hour || '08:00')} – ${escapeHtml(p.end_hour || '20:00')} · ${p.active !== false ? 'Activa' : 'Inactiva'}</div>
        <div style="display:flex; gap:0.45rem;">
          <button class="btn btn-outline btn-sm" data-edit-prof="${p.id}">Editar foto y datos</button>
          <button class="btn btn-outline btn-sm" data-del-prof="${p.id}" style="color:var(--danger);">Eliminar</button>
        </div>
      </div>`
    )
    .join('');
}

function openProfModal(prof = null) {
  openModal(
    prof ? 'Editar Profesional' : 'Agregar Profesional',
    `
    <form id="profForm">
      <div style="display:flex; align-items:center; gap:0.9rem; background:var(--aqua-mist); border:1px solid var(--aqua-border); border-radius:var(--radius-sm); padding:0.75rem; margin-bottom:1rem;">
        ${
          prof?.avatar_url
            ? `<img id="prImgPreview" src="${escapeHtml(prof.avatar_url)}" style="width:60px; height:60px; border-radius:50%; object-fit:cover; border:2px solid #fff;" />`
            : `<img id="prImgPreview" style="display:none; width:60px; height:60px; border-radius:50%; object-fit:cover; border:2px solid #fff;" />`
        }
        <div style="flex:1;">
          <label style="display:block; font-size:0.82rem; font-weight:700; margin-bottom:0.3rem;">Foto de perfil (opcional)</label>
          <input type="file" id="prFile" class="input-control" accept="image/*" style="padding:0.4rem; font-size:0.8rem;" />
          ${prof?.avatar_url ? `<button type="button" class="btn btn-ghost btn-sm" id="prClearImg" style="margin-top:0.25rem;">Quitar foto</button>` : ''}
          <input type="hidden" id="prAvatarUrl" value="${escapeHtml(prof?.avatar_url || '')}" />
        </div>
      </div>
      <div class="form-grid">
        <div class="form-field"><label>Nombre *</label><input id="prName" class="input-control" value="${escapeHtml(prof?.name || '')}" required /></div>
        <div class="form-field"><label>Especialidad / Rol</label><input id="prRole" class="input-control" value="${escapeHtml(prof?.role || 'Especialista')}" /></div>
      </div>
      <div class="form-field"><label>Instagram (opcional)</label><input id="prIg" class="input-control" value="${escapeHtml(prof?.instagram || '')}" placeholder="@usuario" /></div>
      <div class="form-field"><label>Bio breve</label><textarea id="prBio" class="input-control" rows="2">${escapeHtml(prof?.bio || '')}</textarea></div>
      <div class="form-grid">
        <div class="form-field"><label>Inicio jornada</label><input type="time" id="prStart" class="input-control" value="${prof?.start_hour || '08:00'}" /></div>
        <div class="form-field"><label>Fin jornada</label><input type="time" id="prEnd" class="input-control" value="${prof?.end_hour || '20:00'}" /></div>
      </div>
      <label style="display:block; margin-bottom:1rem;"><input type="checkbox" id="prActive" ${prof?.active !== false ? 'checked' : ''} /> Activa en el turnero online</label>
      <button type="submit" class="btn btn-primary btn-block">Guardar Profesional</button>
    </form>`
  );

  $('prFile')?.addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) {
      $('prImgPreview').src = URL.createObjectURL(f);
      $('prImgPreview').style.display = 'block';
    }
  });
  $('prClearImg')?.addEventListener('click', () => {
    $('prAvatarUrl').value = '';
    $('prImgPreview').style.display = 'none';
  });

  $('profForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    let avatarUrl = $('prAvatarUrl').value;
    const file = $('prFile').files[0];
    if (file) avatarUrl = await db.uploadImage(file, 'professionals');
    await db.saveProfessional({
      id: prof?.id,
      name: $('prName').value.trim(),
      role: $('prRole').value.trim(),
      instagram: $('prIg').value.trim(),
      bio: $('prBio').value.trim(),
      avatar_url: avatarUrl,
      start_hour: $('prStart').value,
      end_hour: $('prEnd').value,
      work_days: [1, 2, 3, 4, 5, 6],
      active: $('prActive').checked
    });
    closeModal();
    toast('Profesional guardada ✓');
    await refreshAll();
  });
}

// ---------- BRANDING / FOTOS, PORTADA Y RESEÑAS ----------
function renderBranding() {
  const s = state.settings;
  if (!$('brandHeroTitle')) return;
  $('brandLogoUrl').value = s.logo_url || '';
  $('previewLogo').src = s.logo_url || './assets/logo.jpg';
  $('brandHeroUrl').value = s.hero_image_url || '';
  $('previewHero').src = s.hero_image_url || './assets/hero-spa.jpg';
  $('brandHeroBadge').value = s.hero_badge || '🦋 Concepción, Tucumán · Head Spa Coreano & Estética de Vanguardia';
  $('brandHeroTitle').value = s.hero_title || 'Tu espacio de salud, belleza y bienestar';
  $('brandHeroSubtitle').value = s.hero_subtitle || '';
  $('brandAboutText').value = s.about_text || '';
  $('brandIgUrl').value = s.instagram_url || 'https://www.instagram.com/alma_esteticaoficial/';
  $('brandMlUrl').value = s.mercadolibre_url || 'https://meli.la/2JQzcZY';

  const reviews = Array.isArray(s.reviews_json) ? s.reviews_json : [];
  $('adminReviewsList').innerHTML = reviews.length
    ? reviews
        .map(
          (r, i) => `
          <div style="background:var(--aqua-mist); border:1px solid var(--aqua-border); border-radius:var(--radius-sm); padding:0.85rem; display:flex; justify-content:space-between; gap:0.75rem; align-items:flex-start;">
            <div>
              <div style="color:var(--gold); font-size:0.85rem;">${'★'.repeat(Number(r.calificacion || 5))}</div>
              <p style="margin:0.2rem 0; font-size:0.88rem;">"${escapeHtml(r.comentario)}"</p>
              <small style="color:var(--muted);"><strong>${escapeHtml(r.autor)}</strong> · ${escapeHtml(r.servicio)}</small>
            </div>
            <button type="button" class="btn btn-outline btn-sm" data-del-review="${i}" style="color:var(--danger);">🗑</button>
          </div>`
        )
        .join('')
    : '<p style="color:var(--muted);">Todavía no hay reseñas cargadas.</p>';
}

function openAddReviewModal() {
  openModal(
    'Agregar Reseña de Clienta',
    `
    <form id="reviewForm">
      <div class="form-grid">
        <div class="form-field"><label>Nombre de la clienta *</label><input id="rvAutor" class="input-control" required placeholder="Ej: Sofía" /></div>
        <div class="form-field"><label>Tratamiento *</label><input id="rvServicio" class="input-control" required placeholder="Ej: Head Spa Coreano" /></div>
      </div>
      <div class="form-field">
        <label>Calificación</label>
        <select id="rvStars" class="input-control">
          <option value="5">★★★★★ (5 estrellas)</option>
          <option value="4">★★★★ (4 estrellas)</option>
        </select>
      </div>
      <div class="form-field"><label>Comentario *</label><textarea id="rvComment" class="input-control" rows="3" required placeholder="Excelente atención y resultados..."></textarea></div>
      <button type="submit" class="btn btn-primary btn-block">Publicar Reseña</button>
    </form>`
  );

  $('reviewForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const current = Array.isArray(state.settings.reviews_json) ? [...state.settings.reviews_json] : [];
    current.unshift({
      autor: $('rvAutor').value.trim(),
      servicio: $('rvServicio').value.trim(),
      calificacion: Number($('rvStars').value) || 5,
      comentario: $('rvComment').value.trim()
    });
    await db.updateSettings({ reviews_json: current });
    closeModal();
    toast('Reseña agregada ✓');
    await refreshAll();
  });
}

// ---------- SETTINGS ----------
function renderSettings() {
  const s = state.settings;
  $('setBusinessName').value = s.business_name || '';
  $('setSlogan').value = s.slogan || '';
  $('setAddress').value = s.address || '';
  $('setWhatsApp').value = s.whatsapp || '';
  $('setHoursWeek').value = s.hours_weekdays || '';
  $('setHoursSat').value = s.hours_saturday || '';
  $('setAlias').value = s.transfer_alias || '';
  $('setCbu').value = s.transfer_cbu || '';
  $('setHolder').value = s.transfer_holder || '';
  $('setBank').value = s.transfer_bank || '';
  $('setMpLink').value = s.mp_payment_link || '';
  $('setDepositPct').value = s.deposit_percent ?? 30;

  const cloud = getCloudConfig();
  $('cloudUrl').value = cloud.url || '';
  $('cloudKey').value = cloud.anonKey || '';
}

// ---------- AUTH & BOOTSTRAP ----------
async function showAppIfLoggedIn() {
  const session = await db.getSession();
  if (session) {
    $('adminLoginScreen').style.display = 'none';
    $('adminAppShell').style.display = 'grid';
    await refreshAll();
  } else {
    $('adminLoginScreen').style.display = 'flex';
    $('adminAppShell').style.display = 'none';
    if (db.isCloud()) {
      $('loginEmailField').style.display = 'flex';
      $('loginPasswordLabel').textContent = 'Contraseña (Supabase Auth)';
      $('loginHint').textContent = 'Conectado a Supabase · Usá tu usuario administrador.';
    } else {
      $('loginEmailField').style.display = 'none';
      $('loginPasswordLabel').textContent = 'Clave de acceso';
      $('loginHint').innerHTML = 'Modo local activo · Clave inicial: <strong>alma2026</strong>';
    }
  }
}

function bindAdminEvents() {
  $('adminLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await db.signIn({
        email: $('loginEmail').value.trim(),
        password: $('loginPassword').value,
        pin: $('loginPassword').value
      });
      await showAppIfLoggedIn();
    } catch (err) {
      toast(err.message);
    }
  });

  $('adminLogoutBtn').addEventListener('click', async () => {
    await db.signOut();
    await showAppIfLoggedIn();
  });

  document.querySelectorAll('.admin-nav-btn[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  $('closeAdminModal').addEventListener('click', closeModal);
  $('adminModal').addEventListener('click', (e) => {
    if (e.target === $('adminModal')) closeModal();
  });

  $('quickNewApptBtn').addEventListener('click', openManualApptModal);
  $('addManualApptBtn').addEventListener('click', openManualApptModal);
  $('addServiceBtn').addEventListener('click', () => openServiceModal());
  $('openBulkPriceBtn').addEventListener('click', openBulkPriceModal);
  $('addEquipmentBtn')?.addEventListener('click', () => openEquipmentModal());
  $('addProductBtn').addEventListener('click', () => openProductModal());
  $('addProfBtn').addEventListener('click', () => openProfModal());
  $('addReviewBtn')?.addEventListener('click', openAddReviewModal);

  $('brandLogoFile')?.addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) $('previewLogo').src = URL.createObjectURL(f);
  });
  $('brandHeroFile')?.addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) $('previewHero').src = URL.createObjectURL(f);
  });
  $('clearLogoBtn')?.addEventListener('click', () => {
    $('brandLogoUrl').value = '';
    $('previewLogo').src = './assets/logo.jpg';
  });
  $('clearHeroBtn')?.addEventListener('click', () => {
    $('brandHeroUrl').value = '';
    $('previewHero').src = './assets/hero-spa.jpg';
  });

  $('brandingForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      let logoUrl = $('brandLogoUrl').value;
      const logoFile = $('brandLogoFile').files[0];
      if (logoFile) logoUrl = await db.uploadImage(logoFile, 'brand');

      let heroUrl = $('brandHeroUrl').value;
      const heroFile = $('brandHeroFile').files[0];
      if (heroFile) heroUrl = await db.uploadImage(heroFile, 'brand');

      await db.updateSettings({
        logo_url: logoUrl,
        hero_image_url: heroUrl,
        hero_badge: $('brandHeroBadge').value.trim(),
        hero_title: $('brandHeroTitle').value.trim(),
        hero_subtitle: $('brandHeroSubtitle').value.trim(),
        about_text: $('brandAboutText').value.trim(),
        instagram_url: $('brandIgUrl').value.trim(),
        mercadolibre_url: $('brandMlUrl').value.trim()
      });
      toast('Fotos y textos de la portada guardados ✓');
      await refreshAll();
    } catch (err) {
      toast('Error guardando portada: ' + err.message);
    }
  });

  $('apptFilterDate').addEventListener('change', (e) => {
    state.apptDate = e.target.value;
    renderAppointments();
  });
  $('apptFilterStatus').addEventListener('change', (e) => {
    state.apptStatus = e.target.value;
    renderAppointments();
  });
  $('clearApptFilters').addEventListener('click', () => {
    state.apptDate = '';
    state.apptStatus = 'ALL';
    $('apptFilterDate').value = '';
    $('apptFilterStatus').value = 'ALL';
    renderAppointments();
  });

  $('adminServiceSearch').addEventListener('input', (e) => {
    state.serviceSearch = e.target.value;
    renderServices();
  });
  $('adminServiceCatFilter').addEventListener('change', (e) => {
    state.serviceCat = e.target.value;
    renderServices();
  });

  // Delegated clicks & changes
  document.addEventListener('click', async (e) => {
    const editSrv = e.target.closest('[data-edit-srv]');
    if (editSrv) {
      const s = state.services.find((x) => x.id === editSrv.dataset.editSrv);
      if (s) openServiceModal(s);
      return;
    }
    const delSrv = e.target.closest('[data-del-srv]');
    if (delSrv) {
      if (confirm('¿Eliminar este servicio?')) {
        await db.deleteService(delSrv.dataset.delSrv);
        toast('Servicio eliminado');
        await refreshAll();
      }
      return;
    }
    const editEq = e.target.closest('[data-edit-eq]');
    if (editEq) {
      const eq = state.equipment.find((x) => x.id === editEq.dataset.editEq);
      if (eq) openEquipmentModal(eq);
      return;
    }
    const delEq = e.target.closest('[data-del-eq]');
    if (delEq) {
      if (confirm('¿Eliminar este equipo?')) {
        await db.deleteEquipment(delEq.dataset.delEq);
        toast('Equipo eliminado');
        await refreshAll();
      }
      return;
    }
    const editProd = e.target.closest('[data-edit-prod]');
    if (editProd) {
      const p = state.products.find((x) => x.id === editProd.dataset.editProd);
      if (p) openProductModal(p);
      return;
    }
    const delProd = e.target.closest('[data-del-prod]');
    if (delProd) {
      if (confirm('¿Eliminar este producto?')) {
        await db.deleteProduct(delProd.dataset.delProd);
        toast('Producto eliminado');
        await refreshAll();
      }
      return;
    }
    const editProf = e.target.closest('[data-edit-prof]');
    if (editProf) {
      const pr = state.professionals.find((x) => x.id === editProf.dataset.editProf);
      if (pr) openProfModal(pr);
      return;
    }
    const delProf = e.target.closest('[data-del-prof]');
    if (delProf) {
      if (confirm('¿Eliminar esta profesional?')) {
        await db.deleteProfessional(delProf.dataset.delProf);
        toast('Profesional eliminada');
        await refreshAll();
      }
      return;
    }
    const delReview = e.target.closest('[data-del-review]');
    if (delReview) {
      if (confirm('¿Eliminar esta reseña?')) {
        const idx = Number(delReview.dataset.delReview);
        const list = Array.isArray(state.settings.reviews_json) ? [...state.settings.reviews_json] : [];
        list.splice(idx, 1);
        await db.updateSettings({ reviews_json: list });
        toast('Reseña eliminada');
        await refreshAll();
      }
      return;
    }
    const delAppt = e.target.closest('[data-del-appt]');
    if (delAppt) {
      if (confirm('¿Eliminar este turno?')) {
        await db.deleteAppointment(delAppt.dataset.delAppt);
        toast('Turno eliminado');
        await refreshAll();
      }
    }
  });

  document.addEventListener('change', async (e) => {
    const apptSt = e.target.closest('[data-appt-status]');
    if (apptSt) {
      await db.updateAppointment(apptSt.dataset.apptStatus, { status: apptSt.value });
      toast('Estado del turno actualizado');
      await refreshAll();
      return;
    }
    const apptPay = e.target.closest('[data-appt-pay-status]');
    if (apptPay) {
      await db.updateAppointment(apptPay.dataset.apptPayStatus, { payment_status: apptPay.value });
      toast('Estado de pago actualizado');
      await refreshAll();
      return;
    }
    const ordSt = e.target.closest('[data-order-status]');
    if (ordSt) {
      await db.updateOrder(ordSt.dataset.orderStatus, { status: ordSt.value });
      toast('Estado del pedido actualizado');
      await refreshAll();
    }
  });

  $('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await db.updateSettings({
      business_name: $('setBusinessName').value.trim(),
      slogan: $('setSlogan').value.trim(),
      address: $('setAddress').value.trim(),
      whatsapp: $('setWhatsApp').value.trim(),
      hours_weekdays: $('setHoursWeek').value.trim(),
      hours_saturday: $('setHoursSat').value.trim(),
      transfer_alias: $('setAlias').value.trim(),
      transfer_cbu: $('setCbu').value.trim(),
      transfer_holder: $('setHolder').value.trim(),
      transfer_bank: $('setBank').value.trim(),
      mp_payment_link: $('setMpLink').value.trim(),
      deposit_percent: Number($('setDepositPct').value) || 30
    });
    toast('Configuración guardada ✓');
    await refreshAll();
  });

  $('cloudConfigForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = $('cloudUrl').value.trim();
    const key = $('cloudKey').value.trim();
    if (!url || !key) {
      toast('Completá URL y Anon Key de Supabase.');
      return;
    }
    try {
      await db.testConnection(url, key);
      saveCloudConfig(url, key);
      toast('¡Conexión exitosa con Supabase! Reiniciando sesión en la nube...');
      await db.init();
      await showAppIfLoggedIn();
    } catch (err) {
      toast('Error conectando a Supabase: ' + err.message);
    }
  });

  $('disconnectCloudBtn').addEventListener('click', async () => {
    clearCloudConfig();
    await db.init();
    toast('Modo local activado');
    await showAppIfLoggedIn();
  });

  $('exportBackupBtn').addEventListener('click', async () => {
    const data = await db.exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `alma-estetica-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    toast('Backup descargado');
  });

  $('resetDemoBtn').addEventListener('click', async () => {
    if (confirm('¿Restablecer todos los datos locales a los 192 servicios originales de AgendaPro?')) {
      db.resetLocalDemo();
      toast('Datos locales restablecidos');
      await refreshAll();
    }
  });
}

async function init() {
  await db.init();
  bindAdminEvents();
  await showAppIfLoggedIn();
}

init();
