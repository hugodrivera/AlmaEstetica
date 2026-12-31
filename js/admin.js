// ============================================================================
// Alma Estética — Panel de Administración Completo (Turnos, Servicios, Tienda, Equipo, Nube)
// ============================================================================

import { db } from './db.js';
import { generateGiftVoucherPNG, generateReceiptPNG } from './voucher-generator.js';
import {
  formatARS,
  formatDuration,
  generateCode,
  cleanWhatsAppUrl,
  getCloudConfig,
  saveCloudConfig,
  clearCloudConfig,
  normalizeSearchText,
  formatPersonName,
  parsePersonName,
  formatServiceName,
  formatCategoryName,
  formatBrandName,
  formatProductName,
  formatProductFormat
} from './config.js';

const POST_CARE_TEMPLATES = {
  laser: {
    label: '✨ Post-Depilación Láser',
    text: '¡Hola {name}! 🦋 Gracias por venir a Alma Estética. Cuidados post Depilación Láser:\n• Evitá sol directo, cama solar y calor intenso por 48 hs.\n• Usá protector solar FPS 50+ en zonas expuestas.\n• Hidratá con gel de aloe vera o crema neutra.\n• No depiles con cera ni pinza entre sesiones (solo rasurado si necesitás).\n¡Cualquier duda escribinos!'
  },
  hifu: {
    label: '💎 Post-HIFU 25D / Morpheus 8',
    text: '¡Hola {name}! ✨ Cuidados después de tu sesión de HIFU / Morpheus 8:\n• Hidratá muy bien tu piel y tomá abundante agua.\n• Usá protector solar FPS 50+ todos los días.\n• Evitá sauna, calor directo y maquillaje pesado las primeras 24 hs.\n• Recordá que el tensado y colágeno siguen mejorando semana a semana. ¡Cualquier consulta estamos para vos!'
  },
  facial: {
    label: '🧴 Post-Limpieza / Peeling Facial',
    text: '¡Hola {name}! 🌸 Cuidados post tratamiento facial:\n• Aplicá protector solar FPS 50+ cada 3 hs.\n• Evitá exfoliantes, ácidos o maquillaje por 24 hs.\n• No toques ni retires pielcita si hubo peeling.\n• Mantené la piel fresca e hidratada. ¡Gracias por elegirnos!'
  },
  headspa: {
    label: '💧 Post-Head Spa Coreano',
    text: '¡Hola {name}! 💧 Esperamos que hayas disfrutado tu ritual de Head Spa Coreano.\n• Evitá lavar el cabello por 24 hs para que los activos sigan actuando.\n• Evitá planchita o calor extremo hoy.\n• Recomendamos repetir el ritual cada 30 días para mantener tu cuero cabelludo sano y brillante ✨'
  },
  corporal: {
    label: '🌿 Post-Vela Slim / Corporales',
    text: '¡Hola {name}! 🌿 Tips para potenciar tu sesión corporal:\n• Tomá al menos 2 litros de agua hoy para favorecer el drenaje.\n• Una caminata suave de 20–30 min potencia muchísimo los resultados.\n• Evitá comidas muy saladas hoy para reducir retención.\n¡Nos vemos en la próxima sesión!'
  },
  tattoo: {
    label: '🎯 Post-Remoción de Tatuajes',
    text: '¡Hola {name}! Cuidados post sesión de Remoción Láser:\n• Mantené la zona limpia, seca y aplicá crema cicatrizante recomendada.\n• No rasques ni quites costritas.\n• Cero sol directo y usá FPS 50+ cuando cicatrice.\n• Evitá pileta/sauna por 7 días. ¡Cualquier duda nos escribís!'
  }
};

const state = {
  tab: 'dashboard',
  settings: {},
  professionals: [],
  services: [],
  products: [],
  equipment: [],
  appointments: [],
  orders: [],
  clients: [],
  packs: [],
  stockMovements: [],
  coupons: [],
  courses: [],
  gallery: [],
  blocks: [],
  expenses: [],
  staffProfile: { email: '', full_name: 'Admin', role: 'owner', professional_id: null, professional_name: '', monthly_turns_goal: 30, monthly_revenue_goal: 0 },
  staffUsers: [],
  timeClock: [],
  checklistTemplates: [],
  checklistLogs: [],
  cabinSupplies: [],
  apptViewMode: 'calendar',
  serviceSearch: '',
  serviceCat: 'ALL',
  productSearch: '',
  productCat: 'ALL',
  productStockFilter: 'ACTIVE',
  productPage: 1,
  clientSearch: '',
  clientPage: 1,
  statsPeriod: 'month',
  apptDate: new Date().toISOString().slice(0, 10),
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
  const todayISO = new Date().toISOString().slice(0, 10);
  const profile = await db.getCurrentStaffProfile();
  state.staffProfile = profile;
  applyRolePermissions(profile);

  const isOwner = profile.role === 'owner';

  const [
    settings,
    professionals,
    services,
    products,
    equipment,
    appointments,
    orders,
    clients,
    packs,
    stockMovements,
    coupons,
    courses,
    gallery,
    blocks,
    expenses,
    staffUsers,
    timeClock,
    checklistTemplates,
    checklistLogs,
    cabinSupplies
  ] = await Promise.all([
    db.getSettings(),
    db.getProfessionals(true),
    db.getServices(true),
    db.getProducts(true),
    db.getEquipment(true),
    db.getAppointments(),
    db.getOrders(),
    db.getClients(),
    db.getClientPacks(),
    isOwner ? db.getStockMovements() : Promise.resolve([]),
    isOwner ? db.getCoupons() : Promise.resolve([]),
    db.getCourses(true),
    db.getGallery(true),
    db.getScheduleBlocks(),
    isOwner ? db.getExpenses() : Promise.resolve([]),
    isOwner ? db.getStaffUsers() : Promise.resolve([]),
    db.getTimeClock(150),
    db.getChecklistTemplates(),
    db.getChecklistLogs(todayISO),
    db.getCabinSupplies()
  ]);
  state.settings = settings;
  state.professionals = professionals;
  state.services = services;
  state.products = products;
  state.equipment = equipment;
  state.appointments = appointments;
  state.orders = orders;
  state.clients = clients;
  state.packs = packs;
  state.stockMovements = stockMovements;
  state.coupons = coupons;
  state.courses = courses;
  state.gallery = gallery;
  state.blocks = blocks;
  state.expenses = expenses;
  state.staffUsers = staffUsers;
  state.timeClock = timeClock;
  state.checklistTemplates = checklistTemplates;
  state.checklistLogs = checklistLogs;
  state.cabinSupplies = cabinSupplies;

  const roleLabels = { owner: 'Dueño / Admin', reception: 'Recepción', staff: 'Empleada' };
  $('sidebarCloudStatus').textContent = `${db.isCloud() ? '☁️' : '💻'} ${roleLabels[profile.role] || 'Admin'} · ${profile.full_name}`;

  renderDashboard();
  renderMyBoard();
  renderAppointments();
  renderClientsAndPacks();
  if (isOwner) {
    renderTeamControl();
    renderStats();
    renderServices();
    renderEquipmentAdmin();
    renderProducts();
    renderCoursesAndGallery();
    renderCoupons();
    renderProfessionals();
    renderBranding();
    renderSettings();
  }
  renderOrders();
}

function applyRolePermissions(profile) {
  const role = profile?.role || 'owner';
  document.querySelectorAll('.admin-nav-btn[data-roles]').forEach((btn) => {
    const allowed = String(btn.dataset.roles || 'owner').split(',');
    btn.style.display = allowed.includes(role) ? 'flex' : 'none';
  });
  const curBtn = document.querySelector(`.admin-nav-btn[data-tab="${state.tab}"]`);
  if (curBtn && curBtn.style.display === 'none') {
    switchTab(role === 'staff' ? 'my-board' : 'dashboard');
  }
}

function closeAdminDrawer() {
  $('adminSidebar')?.classList.remove('open');
  $('adminDrawerBackdrop')?.classList.remove('open');
}

function switchTab(tab) {
  state.tab = tab;
  document.querySelectorAll('.admin-tab').forEach((s) => (s.style.display = 'none'));
  const target = $(`tab-${tab}`);
  if (target) target.style.display = 'block';
  document.querySelectorAll('.admin-nav-btn[data-tab]').forEach((b) => {
    const isAct = b.dataset.tab === tab;
    b.classList.toggle('active', isAct);
    if (isAct && $('mobileAdminTitle')) {
      $('mobileAdminTitle').textContent = b.textContent.replace(/^[^\wÁÉÍÓÚáéíóúñÑ]+\s*/, '');
    }
  });
  closeAdminDrawer();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function getTomorrowISO() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

// ---------- DASHBOARD ----------
function renderDashboard() {
  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = getTomorrowISO();
  const todayAppts = state.appointments.filter((a) => a.appointment_date === today && a.status !== 'cancelado');
  const tomorrowAppts = state.appointments.filter((a) => a.appointment_date === tomorrow && a.status !== 'cancelado');
  const pendingAppts = state.appointments.filter((a) => a.status === 'pendiente');
  const activeOrders = state.orders.filter((o) => o.status !== 'entregado' && o.status !== 'cancelado');
  const lowStock = state.products.filter((p) => !p.is_voucher && Number(p.stock) <= Number(p.min_stock ?? 3));
  const flaggedServices = state.services.filter((s) => s.review_note || (Number(s.price) > 0 && Number(s.price) < 500));

  $('dashboardKpis').innerHTML = `
    <div class="kpi-card">
      <div class="kpi-label">Turnos de hoy / mañana</div>
      <div class="kpi-value">${todayAppts.length} <span style="font-size:1rem; color:var(--aqua-mid);">/ ${tomorrowAppts.length}</span></div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Clientes registrados</div>
      <div class="kpi-value">${state.clients.length}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Packs activos</div>
      <div class="kpi-value">${state.packs.filter((p) => p.status === 'activo').length}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Pedidos abiertos / Pendientes</div>
      <div class="kpi-value">${activeOrders.length} <span style="font-size:1rem; color:var(--warning);">(${pendingAppts.length} turnos)</span></div>
    </div>
  `;

  $('dashboardWidgets').innerHTML = `
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; margin-bottom:0.75rem;">
        <h3 style="margin:0; color:var(--aqua-ink);">⏰ Turnos de Mañana (${tomorrow})</h3>
        <span class="status-badge status-confirmado">${tomorrowAppts.length} turnos</span>
      </div>
      <p style="font-size:0.83rem; color:var(--muted); margin-top:0;">Recordá confirmar en 1 clic por WhatsApp para evitar ausencias.</p>
      ${
        tomorrowAppts.length
          ? tomorrowAppts
              .map((a) => {
                const msg = `¡Hola ${a.client_name}! 😊 Te recordamos tu turno mañana (${a.appointment_date}) a las ${a.start_time} hs en Alma Estética (Sarmiento 407) con ${a.professional_name} para ${(a.services_json || []).map((s) => s.name).join(', ')}. ¿Nos confirmás asistencia? 🦋`;
                const waUrl = cleanWhatsAppUrl(a.client_phone, msg);
                return `
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; padding:0.65rem 0; border-bottom:1px solid var(--border); font-size:0.86rem;">
                    <div>
                      <strong>${escapeHtml(a.start_time)} hs</strong> · ${escapeHtml(a.client_name)}
                      <div style="color:var(--muted); font-size:0.79rem;">${escapeHtml(a.professional_name)} · ${(a.services_json || []).map((x) => escapeHtml(x.name)).join(', ')}</div>
                    </div>
                    <a href="${waUrl}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">💬 Recordar</a>
                  </div>`;
              })
              .join('')
          : '<p style="color:var(--muted);">No hay turnos agendados para mañana todavía.</p>'
      }
    </div>
    <div class="card">
      <h3 style="margin-top:0; color:var(--aqua-ink);">⚠️ Alertas de gestión rápida</h3>
      ${
        lowStock.length
          ? `<div style="margin-bottom:1rem;">
              <strong style="font-size:0.85rem; color:var(--danger);">📦 Productos con stock bajo:</strong>
              ${lowStock
                .map(
                  (p) =>
                    `<div style="display:flex; justify-content:space-between; align-items:center; padding:0.4rem 0; border-bottom:1px solid var(--border); font-size:0.84rem;">
                      <span>${escapeHtml(p.name)} (quedan <strong>${p.stock}</strong>)</span>
                      <button class="btn btn-outline btn-sm" data-stock-prod="${p.id}">Reponer</button>
                    </div>`
                )
                .join('')}
            </div>`
          : ''
      }
      ${
        flaggedServices.length
          ? `<p style="font-size:0.84rem; color:var(--warning); margin-bottom:0.4rem;">Servicios con precio inusual (revisar):</p>` +
            flaggedServices
              .map(
                (s) => `
                <div style="display:flex; justify-content:space-between; align-items:center; padding:0.45rem 0; border-bottom:1px solid var(--border); font-size:0.84rem;">
                  <span><strong>${escapeHtml(s.name)}</strong> (${formatARS(s.price)})</span>
                  <button class="btn btn-outline btn-sm" data-edit-srv="${s.id}">Corregir</button>
                </div>`
              )
              .join('')
          : '<p style="color:var(--success); font-weight:600; margin:0;">✓ Todos los precios del catálogo están revisados.</p>'
      }
    </div>
  `;
}

function formatHoursMin(totalMinutes) {
  const m = Math.max(0, Number(totalMinutes) || 0);
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return h > 0 ? `${h} h ${rem} min` : `${rem} min`;
}

// ---------- MI TABLERO PERSONAL, FICHAJE, CHECKLISTS E INSUMOS ----------
function renderMyBoard() {
  const prof = state.staffProfile;
  const isStaffOnly = prof.role === 'staff';
  const myEmail = (prof.email || '').toLowerCase();
  const todayISO = new Date().toISOString().slice(0, 10);
  const monthPrefix = todayISO.slice(0, 7);

  if ($('myBoardGreeting')) {
    $('myBoardGreeting').textContent = `Hola, ${prof.full_name} 👋`;
    $('myBoardRoleSubtitle').textContent = isStaffOnly
      ? `Rol: Profesional (${prof.professional_name || prof.full_name}) · Fichaje, checklist diario, insumos y tus metas del mes.`
      : `Fichaje diario, checklist de apertura/cabinas/cierre, insumos y metas personales.`;
  }

  // Filter appointments for this user if linked to a professional
  const myLinkedName = (prof.professional_name || '').toLowerCase();
  const myMonthAppts = state.appointments.filter((a) => {
    if (a.status === 'cancelado') return false;
    if (!String(a.appointment_date || '').startsWith(monthPrefix)) return false;
    if (myLinkedName) {
      return (
        a.professional_id === prof.professional_id ||
        String(a.professional_name || '').toLowerCase().includes(myLinkedName)
      );
    }
    return true;
  });

  const myTurnsCount = myMonthAppts.length;
  const myRevenue = myMonthAppts.reduce((acc, a) => acc + Number(a.total_price || 0), 0);
  const matchedProf = state.professionals.find(
    (p) => p.id === prof.professional_id || (myLinkedName && p.name.toLowerCase() === myLinkedName)
  );
  const commPct = Number(matchedProf?.commission_percent ?? 30);
  const myCommission = Math.round((myRevenue * commPct) / 100);

  // My time clock entries
  const myClocks = state.timeClock.filter((t) => (t.user_email || '').toLowerCase() === myEmail);
  const openShift = myClocks.find((t) => !t.clock_out);
  const monthWorkedMin = myClocks
    .filter((t) => String(t.work_date || '').startsWith(monthPrefix))
    .reduce((acc, t) => acc + Number(t.worked_minutes || 0), 0);

  // Checklist progress today
  const totalTasks = state.checklistTemplates.length;
  const doneToday = state.checklistLogs.length;

  $('myBoardKpis').innerHTML = `
    <div class="kpi-card">
      <div class="kpi-label">Estado de Fichaje</div>
      <div class="kpi-value" style="font-size:1.35rem; color:${openShift ? 'var(--success)' : 'var(--muted)'};">
        ${openShift ? '🟢 En turno' : '⚪ Fuera de turno'}
      </div>
      <small style="color:var(--muted);">Horas del mes: ${formatHoursMin(monthWorkedMin)}</small>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Turnos del Mes</div>
      <div class="kpi-value">${myTurnsCount} <span style="font-size:1rem; color:var(--muted);">/ ${prof.monthly_turns_goal || 30}</span></div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Mi Comisión Est. (${commPct}%)</div>
      <div class="kpi-value" style="color:var(--aqua-deep);">${formatARS(myCommission)}</div>
      <small style="color:var(--muted);">Sobre ${formatARS(myRevenue)} en tus turnos</small>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Checklist de Hoy</div>
      <div class="kpi-value">${doneToday} / ${totalTasks}</div>
    </div>
  `;

  // Clock In / Out card
  const openTimeStr = openShift
    ? new Date(openShift.clock_in).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
    : '';
  $('myClockCard').innerHTML = `
    <h3 style="margin-top:0; color:var(--aqua-ink);">🕒 Fichaje de Entrada y Salida</h3>
    ${
      openShift
        ? `<div style="background:var(--success-bg); color:var(--success); padding:0.85rem 1rem; border-radius:12px; margin-bottom:1rem; font-weight:600;">
            🟢 Jornada iniciada hoy a las <strong>${openTimeStr} hs</strong>
          </div>
          <button class="btn btn-danger btn-block" id="btnClockOut" data-clock-id="${openShift.id}">🔴 Marcar Salida Ahora</button>`
        : `<p style="color:var(--muted); font-size:0.88rem; margin-top:0;">Marcá tu entrada al llegar al local para registrar tu horario y horas trabajadas del mes.</p>
          <button class="btn btn-primary btn-block" id="btnClockIn">🟢 Marcar Entrada Ahora</button>`
    }
    <div style="margin-top:1rem; font-size:0.82rem; color:var(--muted);">
      <strong>Tus últimos fichajes:</strong>
      ${
        myClocks.length
          ? myClocks
              .slice(0, 4)
              .map((c) => {
                const cin = new Date(c.clock_in).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
                const cout = c.clock_out
                  ? new Date(c.clock_out).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
                  : 'En curso';
                return `<div style="display:flex; justify-content:space-between; padding:0.35rem 0; border-bottom:1px solid var(--border);">
                  <span>${escapeHtml(c.work_date)} · ${cin} – ${cout}</span>
                  <strong>${c.worked_minutes ? formatHoursMin(c.worked_minutes) : 'Activo'}</strong>
                </div>`;
              })
              .join('')
          : '<div style="margin-top:0.35rem;">Sin fichajes aún.</div>'
      }
    </div>
  `;

  // Personal Goals card
  const turnsGoal = Number(prof.monthly_turns_goal || 30);
  const turnsPct = Math.min(100, Math.round((myTurnsCount / Math.max(1, turnsGoal)) * 100));
  const revGoal = Number(prof.monthly_revenue_goal || 0);
  const revPct = revGoal > 0 ? Math.min(100, Math.round((myRevenue / revGoal) * 100)) : 0;

  $('myGoalsCard').innerHTML = `
    <h3 style="margin-top:0; color:var(--aqua-ink);">🎯 Mis Metas del Mes (${monthPrefix})</h3>
    <div style="margin-bottom:1.1rem;">
      <div style="display:flex; justify-content:space-between; font-size:0.86rem;">
        <strong>Meta de Turnos</strong>
        <span>${myTurnsCount} / ${turnsGoal} (${turnsPct}%)</span>
      </div>
      <div class="progress-track"><div class="progress-fill" style="width:${turnsPct}%"></div></div>
    </div>
    ${
      revGoal > 0
        ? `<div style="margin-bottom:1rem;">
            <div style="display:flex; justify-content:space-between; font-size:0.86rem;">
              <strong>Meta de Facturación</strong>
              <span>${formatARS(myRevenue)} / ${formatARS(revGoal)} (${revPct}%)</span>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${revPct}%"></div></div>
          </div>`
        : `<p style="font-size:0.83rem; color:var(--muted);">Facturación generada este mes: <strong>${formatARS(myRevenue)}</strong> · Comisión estimada: <strong>${formatARS(myCommission)}</strong>.</p>`
    }
    <div style="font-size:0.82rem; color:var(--aqua-deep); background:var(--aqua-mist); border:1px solid var(--aqua-border); padding:0.7rem 0.9rem; border-radius:10px;">
      💡 Recordá cargar fotos de evolución en la ficha de cada cliente y registrar cualquier insumo retirado para cabina.
    </div>
  `;

  // Daily Checklist Grid
  $('checklistDateBadge').textContent = `Hoy: ${todayISO} (${doneToday}/${totalTasks} completadas)`;
  const logByTpl = new Map(state.checklistLogs.map((l) => [l.template_id, l]));
  const shifts = [
    { key: 'apertura', title: '🌅 Apertura' },
    { key: 'cabinas', title: '✨ Cabinas y Equipos' },
    { key: 'cierre', title: '🌙 Cierre del Local' }
  ];
  $('dailyChecklistGrid').innerHTML = shifts
    .map((sh) => {
      const items = state.checklistTemplates.filter((t) => t.shift === sh.key);
      return `
        <div style="background:var(--aqua-mist); border:1px solid var(--aqua-border); border-radius:14px; padding:1rem;">
          <h4 style="margin:0 0 0.7rem; color:var(--aqua-ink);">${sh.title}</h4>
          ${
            items.length
              ? items
                  .map((tpl) => {
                    const done = logByTpl.get(tpl.id);
                    const doneTime = done
                      ? new Date(done.completed_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
                      : '';
                    return `
                      <label style="display:flex; align-items:flex-start; gap:0.55rem; padding:0.5rem 0; border-bottom:1px dashed var(--aqua-border); cursor:pointer; font-size:0.85rem;">
                        <input type="checkbox" data-toggle-chk="${tpl.id}" ${done ? 'checked' : ''} style="margin-top:3px;" />
                        <span style="${done ? 'text-decoration:line-through; color:var(--muted);' : ''}">
                          ${escapeHtml(tpl.task_title)}
                          ${done ? `<div style="font-size:0.74rem; color:var(--success); text-decoration:none; font-weight:700;">✓ ${escapeHtml(done.completed_by)} · ${doneTime} hs</div>` : ''}
                        </span>
                      </label>`;
                  })
                  .join('')
              : '<small style="color:var(--muted);">Sin tareas en este turno.</small>'
          }
        </div>`;
    })
    .join('');

  // My recent supplies
  const mySups = state.cabinSupplies.filter(
    (s) => prof.role === 'owner' || (s.staff_email || '').toLowerCase() === myEmail
  );
  $('mySuppliesWrap').innerHTML = mySups.length
    ? `<table class="data-table">
        <thead><tr><th>Fecha</th><th>Insumo</th><th>Cantidad</th><th>Responsable</th><th>Notas</th></tr></thead>
        <tbody>
          ${mySups
            .slice(0, 15)
            .map(
              (s) => `
              <tr>
                <td>${escapeHtml(s.supply_date)}</td>
                <td><strong>${escapeHtml(s.item_name)}</strong></td>
                <td>${s.quantity} ${escapeHtml(s.unit)}</td>
                <td>${escapeHtml(s.staff_name)}</td>
                <td><small>${escapeHtml(s.notes || '—')}</small></td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>`
    : '<div style="padding:1.25rem; color:var(--muted);">Todavía no registraste retiros de insumos de cabina.</div>';
}

function openLogSupplyModal() {
  const today = new Date().toISOString().slice(0, 10);
  openModal(
    '🧴 Registrar Retiro de Insumo de Cabina',
    `
    <form id="supplyForm">
      <div class="form-field"><label>Insumo / Producto usado *</label><input id="spItem" class="input-control" required placeholder="Ej: Gel neutro / Papel camilla / Ampolla Exosomas / Guantes" /></div>
      <div class="form-grid">
        <div class="form-field"><label>Cantidad *</label><input type="number" step="0.5" min="0.5" id="spQty" class="input-control" value="1" required /></div>
        <div class="form-field"><label>Unidad</label>
          <select id="spUnit" class="input-control">
            <option value="unidad">unidad</option>
            <option value="bidón">bidón</option>
            <option value="rollo">rollo</option>
            <option value="caja">caja</option>
            <option value="ampolla">ampolla</option>
            <option value="ml">ml</option>
          </select>
        </div>
      </div>
      <div class="form-grid">
        <div class="form-field"><label>Fecha</label><input type="date" id="spDate" class="input-control" value="${today}" /></div>
        <div class="form-field"><label>Costo estimado ($ ARS, opcional)</label><input type="number" id="spCost" class="input-control" value="0" min="0" /></div>
      </div>
      <div class="form-field"><label>Cabina / Notas</label><input id="spNotes" class="input-control" placeholder="Ej: Cabina 2 - Láser / Head Spa" /></div>
      <button type="submit" class="btn btn-primary btn-block">Registrar Retiro ✓</button>
    </form>`
  );

  $('supplyForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await db.saveCabinSupply({
      supply_date: $('spDate').value,
      staff_name: state.staffProfile.full_name,
      staff_email: state.staffProfile.email,
      item_name: $('spItem').value.trim(),
      quantity: Number($('spQty').value),
      unit: $('spUnit').value,
      estimated_cost: Number($('spCost').value) || 0,
      notes: $('spNotes').value.trim()
    });
    closeModal();
    toast('Retiro de insumo registrado ✓');
    await refreshAll();
  });
}

// ---------- CONTROL DE EQUIPO (SOLO DUEÑO) ----------
function renderTeamControl() {
  if (!$('staffUsersTableWrap')) return;
  const roleBadge = {
    owner: '<span class="status-badge status-pagado">👑 Dueño (Total)</span>',
    reception: '<span class="status-badge status-confirmado">📋 Recepción</span>',
    staff: '<span class="status-badge status-pendiente">👩‍⚕️ Empleada</span>'
  };

  $('staffUsersTableWrap').innerHTML = state.staffUsers.length
    ? `<table class="data-table">
        <thead><tr><th>Nombre / Email</th><th>Rol</th><th>Profesional Vinculada</th><th>Metas del Mes</th><th>Acciones</th></tr></thead>
        <tbody>
          ${state.staffUsers
            .map(
              (u) => `
              <tr>
                <td><strong>${escapeHtml(u.full_name)}</strong><br/><small style="color:var(--muted);">${escapeHtml(u.email)}</small></td>
                <td>${roleBadge[u.role] || u.role}</td>
                <td>${escapeHtml(u.professional_name || '—')}</td>
                <td><small>${u.monthly_turns_goal || 0} turnos${u.monthly_revenue_goal ? ` · ${formatARS(u.monthly_revenue_goal)}` : ''}</small></td>
                <td>
                  <div style="display:flex; gap:0.35rem;">
                    <button class="btn btn-outline btn-sm" data-edit-staff="${u.id}">Editar</button>
                    <button class="btn btn-outline btn-sm" data-del-staff="${u.id}" style="color:var(--danger);">🗑</button>
                  </div>
                </td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>`
    : `<div style="padding:1.25rem; color:var(--muted);">
        Todavía no cargaste usuarios del equipo. <strong>Importante:</strong> agregá primero tu propio email como <strong>Dueño (owner)</strong> antes de agregar a tus empleadas como <strong>Empleada (staff)</strong> o <strong>Recepción</strong>.
      </div>`;

  // Attendance table
  $('ownerClockTableWrap').innerHTML = state.timeClock.length
    ? `<table class="data-table">
        <thead><tr><th>Fecha</th><th>Empleada</th><th>Entrada / Salida</th><th>Horas</th></tr></thead>
        <tbody>
          ${state.timeClock
            .slice(0, 35)
            .map((c) => {
              const cin = new Date(c.clock_in).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
              const cout = c.clock_out
                ? new Date(c.clock_out).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
                : '<span class="status-badge status-pagado">En turno</span>';
              return `
                <tr>
                  <td>${escapeHtml(c.work_date)}</td>
                  <td><strong>${escapeHtml(c.staff_name)}</strong></td>
                  <td>${cin} – ${cout}</td>
                  <td><strong>${c.worked_minutes ? formatHoursMin(c.worked_minutes) : '—'}</strong></td>
                </tr>`;
            })
            .join('')}
        </tbody>
      </table>`
    : '<div style="padding:1.25rem; color:var(--muted);">Aún no hay fichajes registrados.</div>';

  // Supplies audit table
  const totalSupCost = state.cabinSupplies.reduce((acc, s) => acc + Number(s.estimated_cost || 0), 0);
  $('ownerSuppliesTableWrap').innerHTML = state.cabinSupplies.length
    ? `<div style="padding:0.65rem 0.9rem; background:var(--aqua-mist); font-size:0.84rem; border-bottom:1px solid var(--aqua-border);">
        Costo estimado acumulado en retiros: <strong>${formatARS(totalSupCost)}</strong>
      </div>
      <table class="data-table">
        <thead><tr><th>Fecha</th><th>Empleada</th><th>Insumo</th><th>Cant.</th><th></th></tr></thead>
        <tbody>
          ${state.cabinSupplies
            .slice(0, 35)
            .map(
              (s) => `
              <tr>
                <td><small>${escapeHtml(s.supply_date)}</small></td>
                <td><strong>${escapeHtml(s.staff_name)}</strong></td>
                <td>${escapeHtml(s.item_name)}${s.estimated_cost ? `<br/><small style="color:var(--muted);">${formatARS(s.estimated_cost)}</small>` : ''}</td>
                <td>${s.quantity} ${escapeHtml(s.unit)}</td>
                <td><button class="btn btn-outline btn-sm" data-del-sup="${s.id}" style="color:var(--danger);">🗑</button></td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>`
    : '<div style="padding:1.25rem; color:var(--muted);">Aún no hay retiros de insumos registrados.</div>';

  // Checklist template manager
  $('ownerChecklistTemplatesWrap').innerHTML = `
    <table class="data-table">
      <thead><tr><th>Turno</th><th>Tarea diaria</th><th></th></tr></thead>
      <tbody>
        ${state.checklistTemplates
          .map(
            (t) => `
            <tr>
              <td><span class="status-badge status-confirmado">${escapeHtml(t.shift)}</span></td>
              <td>${escapeHtml(t.task_title)}</td>
              <td style="text-align:right;"><button class="btn btn-outline btn-sm" data-del-chk-tpl="${t.id}" style="color:var(--danger);">🗑</button></td>
            </tr>`
          )
          .join('')}
      </tbody>
    </table>`;
}

function openStaffUserModal(user = null) {
  openModal(
    user ? `Editar Acceso: ${user.full_name}` : 'Crear Acceso para Empleada / Equipo',
    `
    <form id="staffUserForm">
      <div class="form-grid">
        <div class="form-field"><label>Nombre completo *</label><input id="suName" class="input-control" value="${escapeHtml(user?.full_name || '')}" required placeholder="Ej: Alis" /></div>
        <div class="form-field"><label>Email de ingreso *</label><input type="email" id="suEmail" class="input-control" value="${escapeHtml(user?.email || '')}" required placeholder="alis@almaestetica.com" /></div>
      </div>
      <div class="form-field">
        <label>${user ? 'Nueva contraseña (opcional — completá para crear/cambiar clave)' : 'Contraseña de acceso (mínimo 6 caracteres) *'}</label>
        <input type="text" id="suPassword" class="input-control" ${user ? '' : 'required'} minlength="6" placeholder="${user ? 'Dejar vacío si ya tiene clave, o escribí una nueva (ej: alma2026)' : 'Ej: alma2026'}" />
        <small style="color:var(--muted);">Se crea automáticamente el acceso en el sistema: tu empleada podrá entrar al instante a <strong>almaestetica.vercel.app/admin.html</strong> con este email y contraseña.</small>
      </div>
      <div class="form-grid">
        <div class="form-field"><label>Rol / Permisos *</label>
          <select id="suRole" class="input-control">
            <option value="staff" ${user?.role === 'staff' ? 'selected' : ''}>👩‍⚕️ Profesional / Empleada (solo su agenda, fichas, fichaje, checklist)</option>
            <option value="reception" ${user?.role === 'reception' ? 'selected' : ''}>📋 Recepción (agenda completa, clientes, pedidos, sin caja)</option>
            <option value="owner" ${user?.role === 'owner' ? 'selected' : ''}>👑 Dueño / Admin (acceso total a caja, gastos y precios)</option>
          </select>
        </div>
        <div class="form-field"><label>Vincular a Profesional de agenda</label>
          <select id="suProf" class="input-control">
            <option value="">Ninguna / General</option>
            ${state.professionals.map((p) => `<option value="${p.id}" ${user?.professional_id === p.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-grid">
        <div class="form-field"><label>Meta mensual de turnos</label><input type="number" id="suGoalTurns" class="input-control" value="${user?.monthly_turns_goal ?? 30}" min="0" /></div>
        <div class="form-field"><label>Meta mensual de facturación ($ ARS, opcional)</label><input type="number" id="suGoalRev" class="input-control" value="${user?.monthly_revenue_goal ?? 0}" min="0" /></div>
      </div>
      <button type="submit" class="btn btn-primary btn-block" id="suSubmitBtn">Guardar y Crear Acceso ✓</button>
    </form>`
  );

  $('staffUserForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('suSubmitBtn');
    btn.disabled = true;
    btn.textContent = 'Creando acceso...';
    try {
      const profId = $('suProf').value || null;
      const prof = state.professionals.find((p) => p.id === profId);
      const res = await db.saveStaffUser({
        id: user?.id,
        full_name: $('suName').value.trim(),
        email: $('suEmail').value.trim().toLowerCase(),
        password: $('suPassword').value.trim(),
        role: $('suRole').value,
        professional_id: profId,
        professional_name: prof ? prof.name : '',
        monthly_turns_goal: Number($('suGoalTurns').value) || 0,
        monthly_revenue_goal: Number($('suGoalRev').value) || 0,
        active: true
      });
      closeModal();
      if (res?.authStatus === 'created') {
        toast('✅ Acceso creado: ya puede iniciar sesión en /admin.html con ese email y contraseña');
      } else if (res?.authStatus === 'password_updated') {
        toast('✅ Contraseña y rol actualizados: ya puede iniciar sesión');
      } else {
        toast('Rol y metas actualizados ✓');
      }
      await refreshAll();
    } catch (err) {
      toast('Error: ' + err.message);
      btn.disabled = false;
      btn.textContent = 'Guardar y Crear Acceso ✓';
    }
  });
}

function openAddChecklistTaskModal() {
  openModal(
    '+ Nueva Tarea para el Checklist Diario',
    `
    <form id="chkTplForm">
      <div class="form-field"><label>Momento del día *</label>
        <select id="ctShift" class="input-control">
          <option value="apertura">🌅 Apertura</option>
          <option value="cabinas">✨ Cabinas y Equipos</option>
          <option value="cierre">🌙 Cierre del Local</option>
        </select>
      </div>
      <div class="form-field"><label>Descripción de la tarea *</label><input id="ctTitle" class="input-control" required placeholder="Ej: Limpiar filtros de aparatología" /></div>
      <button type="submit" class="btn btn-primary btn-block">Agregar Tarea ✓</button>
    </form>`
  );

  $('chkTplForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await db.saveChecklistTemplate({
      shift: $('ctShift').value,
      task_title: $('ctTitle').value.trim(),
      sort_order: state.checklistTemplates.length + 1
    });
    closeModal();
    toast('Tarea agregada al checklist diario ✓');
    await refreshAll();
  });
}

// ---------- APPOINTMENTS (CALENDAR COLUMNS + LIST + BLOCKS + POST-CARE) ----------
function renderAppointments() {
  const calWrap = $('appointmentsCalendarWrap');
  const listWrap = $('appointmentsTableWrap');
  if ($('apptFilterDate') && state.apptDate && $('apptFilterDate').value !== state.apptDate) {
    $('apptFilterDate').value = state.apptDate;
  }

  $('viewCalendarBtn')?.classList.toggle('active', state.apptViewMode === 'calendar');
  $('viewListBtn')?.classList.toggle('active', state.apptViewMode === 'list');

  let list = [...state.appointments];
  // Si es rol Empleada vinculada a una profesional, mostrar solo su agenda
  if (state.staffProfile.role === 'staff' && state.staffProfile.professional_name) {
    const pName = state.staffProfile.professional_name.toLowerCase();
    list = list.filter(
      (a) => a.professional_id === state.staffProfile.professional_id || String(a.professional_name || '').toLowerCase().includes(pName)
    );
  }
  if (state.apptDate) list = list.filter((a) => a.appointment_date === state.apptDate);
  if (state.apptStatus !== 'ALL') list = list.filter((a) => a.status === state.apptStatus);

  if (state.apptViewMode === 'calendar') {
    calWrap.style.display = 'block';
    listWrap.style.display = 'none';
    const day = state.apptDate || new Date().toISOString().slice(0, 10);
    const dayAppts = state.appointments.filter((a) => a.appointment_date === day && (state.apptStatus === 'ALL' || a.status === state.apptStatus));
    const dayBlocks = state.blocks.filter((b) => b.block_date === day);
    const wholeBlocks = dayBlocks.filter((b) => !b.professional_id);

    const visibleProfs =
      state.staffProfile.role === 'staff' && state.staffProfile.professional_id
        ? state.professionals.filter((p) => p.id === state.staffProfile.professional_id)
        : state.professionals;

    const bannerHtml = wholeBlocks.length
      ? wholeBlocks
          .map(
            (b) => `
            <div class="cal-event block" style="margin-bottom:0.85rem; display:flex; justify-content:space-between; align-items:center;">
              <div><strong>🚫 Bloqueo general del local:</strong> ${escapeHtml(b.start_time)} – ${escapeHtml(b.end_time)} · ${escapeHtml(b.reason)}</div>
              <button class="btn btn-outline btn-sm" data-del-block="${b.id}" style="color:var(--danger);">Quitar</button>
            </div>`
          )
          .join('')
      : '';

    const cols = visibleProfs.map((p) => {
      const pAppts = dayAppts.filter((a) => a.professional_id === p.id || a.professional_name.startsWith(p.name));
      const pBlocks = dayBlocks.filter((b) => b.professional_id === p.id);
      const events = [
        ...pAppts.map((a) => ({ sort: a.start_time, kind: 'appt', data: a })),
        ...pBlocks.map((b) => ({ sort: b.start_time, kind: 'block', data: b }))
      ].sort((x, y) => String(x.sort).localeCompare(String(y.sort)));

      return `
        <div class="cal-col">
          <div class="cal-col-head">
            <div>
              <strong style="color:var(--aqua-ink);">${escapeHtml(p.name)}</strong>
              <div style="font-size:0.75rem; color:var(--muted);">${escapeHtml(p.start_hour || '08:00')} – ${escapeHtml(p.end_hour || '20:00')}</div>
            </div>
            <span class="status-badge status-confirmado">${pAppts.length}</span>
          </div>
          <div class="cal-col-body">
            ${
              events.length
                ? events
                    .map((ev) => {
                      if (ev.kind === 'block') {
                        const b = ev.data;
                        return `
                          <div class="cal-event block">
                            <div style="display:flex; justify-content:space-between; align-items:center;">
                              <strong>🚫 ${escapeHtml(b.start_time)} – ${escapeHtml(b.end_time)}</strong>
                              <button class="btn btn-ghost btn-sm" data-del-block="${b.id}" style="padding:2px 6px; color:var(--danger);">✕</button>
                            </div>
                            <small>${escapeHtml(b.reason)}</small>
                          </div>`;
                      }
                      const a = ev.data;
                      return `
                        <div class="cal-event ${escapeHtml(a.status)}">
                          <div style="display:flex; justify-content:space-between; align-items:center; gap:0.35rem;">
                            <strong>${escapeHtml(a.start_time)} – ${escapeHtml(a.end_time)}</strong>
                            <span class="status-badge status-${escapeHtml(a.status)}">${escapeHtml(a.status)}</span>
                          </div>
                          <div style="font-weight:700; margin:2px 0;">${escapeHtml(a.client_name)}</div>
                          <div style="font-size:0.78rem; color:var(--muted);">${(a.services_json || []).map((s) => escapeHtml(s.name)).join(', ')}</div>
                          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:0.45rem; gap:0.3rem; flex-wrap:wrap;">
                            <strong style="color:var(--aqua-ink);">${formatARS(a.total_price)}</strong>
                            <div style="display:flex; gap:0.25rem;">
                              <button class="btn btn-outline btn-sm" style="padding:3px 7px;" data-postcare-appt="${a.id}" title="Enviar cuidados post-tratamiento">📲</button>
                              <button class="btn btn-outline btn-sm" style="padding:3px 7px;" data-receipt-appt="${a.id}" title="Descargar comprobante">🧾</button>
                            </div>
                          </div>
                        </div>`;
                    })
                    .join('')
                : `<div style="text-align:center; padding:1.5rem 0.5rem; color:var(--muted); font-size:0.83rem;">Agenda libre el ${day}</div>`
            }
          </div>
        </div>`;
    });

    calWrap.innerHTML = `${bannerHtml}<div class="cal-grid">${cols.join('')}</div>`;
    return;
  }

  calWrap.style.display = 'none';
  listWrap.style.display = 'block';

  if (!list.length) {
    listWrap.innerHTML =
      '<div style="padding:2rem; text-align:center; color:var(--muted);">No hay turnos para los filtros seleccionados.</div>';
    return;
  }

  listWrap.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Fecha / Hora</th>
          <th>Cliente</th>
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
                  <strong>${formatARS(a.total_price)}</strong>
                  ${a.coupon_code ? `<br/><small style="color:var(--success); font-weight:700;">🎟 ${escapeHtml(a.coupon_code)} (−${formatARS(a.discount_amount)})</small>` : ''}
                  <br/><small>${escapeHtml(a.payment_method)}</small><br/>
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
                  <div style="display:flex; gap:0.3rem; flex-wrap:wrap;">
                    <a href="${waUrl}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm" title="Recordatorio WhatsApp">💬</a>
                    <button class="btn btn-aqua-soft btn-sm" data-postcare-appt="${a.id}" title="Cuidados post-tratamiento">📲</button>
                    <button class="btn btn-outline btn-sm" data-receipt-appt="${a.id}" title="Descargar comprobante PNG">🧾</button>
                    ${state.staffProfile.role === 'owner' ? `<button class="btn btn-outline btn-sm" data-del-appt="${a.id}" style="color:var(--danger);">🗑</button>` : ''}
                  </div>
                </td>
              </tr>`;
          })
          .join('')}
      </tbody>
    </table>`;
}

function openBlockModal() {
  const day = state.apptDate || new Date().toISOString().slice(0, 10);
  openModal(
    '🚫 Bloquear Horario / Feriado / Vacaciones',
    `
    <form id="blockForm">
      <div class="form-field">
        <label>¿A quién aplica el bloqueo?</label>
        <select id="blkProf" class="input-control">
          <option value="ALL">Todo el local (feriado / cierre)</option>
          ${state.professionals.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('')}
        </select>
      </div>
      <div class="form-field"><label>Fecha *</label><input type="date" id="blkDate" class="input-control" value="${day}" required /></div>
      <div class="form-grid">
        <div class="form-field"><label>Desde *</label><input type="time" id="blkStart" class="input-control" value="08:00" required /></div>
        <div class="form-field"><label>Hasta *</label><input type="time" id="blkEnd" class="input-control" value="20:00" required /></div>
      </div>
      <div class="form-field"><label>Motivo</label><input id="blkReason" class="input-control" placeholder="Ej: Feriado / Almuerzo / Capacitación" value="Horario bloqueado" /></div>
      <button type="submit" class="btn btn-primary btn-block">Guardar Bloqueo ✓</button>
    </form>`
  );

  $('blockForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const profVal = $('blkProf').value;
    const prof = profVal === 'ALL' ? null : state.professionals.find((p) => p.id === profVal);
    await db.saveScheduleBlock({
      professional_id: prof ? prof.id : null,
      professional_name: prof ? prof.name : 'Todo el local',
      block_date: $('blkDate').value,
      start_time: $('blkStart').value,
      end_time: $('blkEnd').value,
      reason: $('blkReason').value.trim()
    });
    closeModal();
    toast('Horario bloqueado en la agenda online ✓');
    await refreshAll();
  });
}

function openPostCareModal(appt) {
  openModal(
    `📲 Cuidados Post-Tratamiento — ${appt.client_name}`,
    `
    <p style="font-size:0.86rem; color:var(--muted); margin-top:0;">Elegí la plantilla para abrir WhatsApp con las recomendaciones listas para enviar:</p>
    <div style="display:grid; gap:0.65rem;">
      ${Object.entries(POST_CARE_TEMPLATES)
        .map(([key, tpl]) => {
          const msg = tpl.text.replace('{name}', appt.client_name);
          const url = cleanWhatsAppUrl(appt.client_phone, msg);
          return `<a href="${url}" target="_blank" rel="noopener" class="btn btn-outline btn-block" style="justify-content:space-between;"><span>${tpl.label}</span><span>Enviar WhatsApp ↗</span></a>`;
        })
        .join('')}
    </div>`
  );
}

function openVoucherGeneratorModal(prefill = {}) {
  const in60 = new Date();
  in60.setDate(in60.getDate() + 60);
  const defaultExp = in60.toLocaleDateString('es-AR');
  openModal(
    '🎁 Generador de Gift Voucher (PNG para WhatsApp)',
    `
    <form id="voucherGenForm">
      <div class="form-grid">
        <div class="form-field"><label>Para (quien recibe el regalo) *</label><input id="vgRecipient" class="input-control" required value="${escapeHtml(prefill.recipient || '')}" placeholder="Ej: Sofía Martínez" /></div>
        <div class="form-field"><label>De parte de (opcional)</label><input id="vgSender" class="input-control" value="${escapeHtml(prefill.sender || '')}" placeholder="Ej: Tu familia / Lucía" /></div>
      </div>
      <div class="form-field"><label>Tratamiento o Monto del regalo *</label><input id="vgGift" class="input-control" required value="${escapeHtml(prefill.giftText || 'Experiencia Head Spa Coreano Premium')}" /></div>
      <div class="form-grid">
        <div class="form-field"><label>Código único</label><input id="vgCode" class="input-control" value="${escapeHtml(prefill.code || generateCode('GIFT'))}" /></div>
        <div class="form-field"><label>Válido hasta</label><input id="vgValid" class="input-control" value="${defaultExp}" /></div>
      </div>
      <button type="submit" class="btn btn-gold btn-block">⬇ Descargar Gift Voucher HD (.png)</button>
    </form>`
  );

  $('voucherGenForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await generateGiftVoucherPNG({
      recipient: $('vgRecipient').value.trim(),
      sender: $('vgSender').value.trim(),
      giftText: $('vgGift').value.trim(),
      code: $('vgCode').value.trim(),
      validUntil: $('vgValid').value.trim(),
      settings: state.settings
    });
    toast('Gift Voucher descargado en HD 🎁');
    closeModal();
  });
}

function openManualApptModal() {
  const today = new Date().toISOString().slice(0, 10);
  openModal(
    'Cargar Turno Manual',
    `
    <form id="manualApptForm">
      <div class="form-grid">
        <div class="form-field"><label>Nombre Cliente *</label><input id="maName" class="input-control" required /></div>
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

// ---------- CLIENTS CRM & SESSION PACKS ----------
function normPhone(p) {
  return String(p || '').replace(/\D/g, '');
}

function getClientHistory(client) {
  const pn = normPhone(client.phone);
  const appts = state.appointments.filter((a) => (pn && normPhone(a.client_phone) === pn) || a.client_name.toLowerCase() === client.full_name.toLowerCase());
  const orders = state.orders.filter((o) => (pn && normPhone(o.client_phone) === pn) || o.client_name.toLowerCase() === client.full_name.toLowerCase());
  const packs = state.packs.filter((pk) => pk.client_id === client.id || (pn && normPhone(pk.client_phone) === pn));
  return { appts, orders, packs };
}

function renderClientsAndPacks() {
  const wrap = $('clientsTableWrap');
  if (!wrap) return;
  const q = normalizeSearchText(state.clientSearch);
  const sorted = [...state.clients].sort((a, b) =>
    String(a.full_name || '').localeCompare(String(b.full_name || ''), 'es', { sensitivity: 'base' })
  );
  const filtered = sorted.filter((c) => {
    if (!q) return true;
    return (
      normalizeSearchText(c.full_name).includes(q) ||
      normalizeSearchText(c.dni || '').includes(q) ||
      normalizeSearchText(c.phone || '').includes(q) ||
      normalizeSearchText(c.email || '').includes(q) ||
      normalizeSearchText(c.instagram_handle || '').includes(q) ||
      normalizeSearchText(c.client_goals || '').includes(q) ||
      normalizeSearchText(c.cosmetic_notes || '').includes(q)
    );
  });

  if (!filtered.length) {
    wrap.innerHTML = q
      ? `<div style="padding:2rem; text-align:center; color:var(--muted);">No encontramos clientes que coincidan con "<strong>${escapeHtml(state.clientSearch)}</strong>".</div>`
      : '<div style="padding:2rem; text-align:center; color:var(--muted);">Aún no hay clientes registrados. Se crean solos al sacar un turno o comprar, o podés cargarlos con "+ Nuevo Cliente".</div>';
  } else {
    const PAGE_SIZE = 50;
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    state.clientPage = Math.min(Math.max(1, Number(state.clientPage) || 1), totalPages);
    const startIdx = (state.clientPage - 1) * PAGE_SIZE;
    const pageRows = filtered.slice(startIdx, startIdx + PAGE_SIZE);
    const fromNum = startIdx + 1;
    const toNum = Math.min(startIdx + PAGE_SIZE, filtered.length);

    const pagerHtml =
      totalPages > 1
        ? `<div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.5rem; padding:0.65rem 0.25rem; font-size:0.84rem; color:var(--muted);">
             <span>Mostrando <strong>${fromNum}–${toNum}</strong> de <strong>${filtered.length}</strong> clientes ${q ? `(filtrados de ${state.clients.length})` : ''} · Orden alfabético A–Z</span>
             <div style="display:flex; align-items:center; gap:0.4rem;">
               <button class="btn btn-outline btn-sm" data-client-page="${state.clientPage - 1}" ${state.clientPage <= 1 ? 'disabled' : ''}>← Anterior</button>
               <span style="padding:0 0.45rem; font-weight:700; color:var(--aqua-ink);">Pág. ${state.clientPage} / ${totalPages}</span>
               <button class="btn btn-outline btn-sm" data-client-page="${state.clientPage + 1}" ${state.clientPage >= totalPages ? 'disabled' : ''}>Siguiente →</button>
             </div>
           </div>`
        : `<div style="padding:0.45rem 0.25rem; font-size:0.84rem; color:var(--muted);">Mostrando <strong>${filtered.length}</strong> ${filtered.length === 1 ? 'cliente' : 'clientes'} ${q ? `(filtrados de ${state.clients.length})` : ''} · Orden alfabético A–Z</div>`;

    const formatDisplayNameHtml = (fullName) => {
      if (String(fullName || '').includes(',')) {
        const [last, ...rest] = String(fullName).split(',');
        return `<strong>${escapeHtml(last.trim())}</strong>, ${escapeHtml(rest.join(',').trim())}`;
      }
      return `<strong>${escapeHtml(fullName)}</strong>`;
    };

    wrap.innerHTML = `
      ${pagerHtml}
      <table class="data-table">
        <thead>
          <tr>
            <th>Cliente (APELLIDO, Nombre)</th>
            <th>Contacto / Redes</th>
            <th>Perfil Clínico y Estético</th>
            <th>Historial</th>
            <th>Packs Activos</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${pageRows
            .map((c) => {
              const { appts, orders, packs } = getClientHistory(c);
              const activePacks = packs.filter((p) => p.status === 'activo');
              const hasMedAlert = Boolean((c.allergies || '').trim() || (c.medications || '').trim() || (c.medical_conditions || '').trim());
              const greetingName = parsePersonName(c.full_name).firstName || c.full_name;
              const waUrl = c.phone ? cleanWhatsAppUrl(c.phone, `¡Hola ${greetingName}! Te escribimos de Alma Estética 🦋`) : '';
              return `
                <tr>
                  <td>
                    ${formatDisplayNameHtml(c.full_name)}
                    ${c.dni ? `<br/><small style="color:var(--muted);">DNI: ${escapeHtml(c.dni)}</small>` : ''}
                    ${c.birthdate ? `<br/><small style="color:var(--muted);">🎂 ${escapeHtml(c.birthdate)}</small>` : ''}
                  </td>
                  <td>
                    ${c.phone ? escapeHtml(c.phone) : '<small style="color:var(--muted);">Sin teléfono</small>'}
                    ${c.instagram_handle ? `<br/><small style="color:var(--aqua-deep); font-weight:600;">📸 ${escapeHtml(c.instagram_handle)}</small>` : ''}
                    ${c.email ? `<br/><small style="color:var(--muted);">${escapeHtml(c.email)}</small>` : ''}
                  </td>
                  <td>
                    ${hasMedAlert ? '<span class="status-badge status-cancelado" style="margin-bottom:3px;">⚠️ Alerta médica</span> ' : ''}
                    ${c.skin_type ? `<span class="status-badge status-confirmado">${escapeHtml(c.skin_type)}</span> ` : ''}
                    ${c.phototype ? `<span class="status-badge status-pendiente">Fototipo ${escapeHtml(c.phototype)}</span>` : ''}
                    ${c.client_goals ? `<div style="font-size:0.78rem; color:var(--ink); margin-top:3px;">🎯 ${escapeHtml(c.client_goals.slice(0, 65))}</div>` : ''}
                    ${c.cosmetic_notes ? `<div style="font-size:0.76rem; color:var(--muted);">${escapeHtml(c.cosmetic_notes.slice(0, 60))}</div>` : ''}
                  </td>
                  <td><small>${appts.length} turnos · ${orders.length} compras</small></td>
                  <td>${activePacks.length ? activePacks.map((pk) => `<span class="status-badge status-pendiente">${escapeHtml(pk.pack_name)}: ${pk.used_sessions}/${pk.total_sessions}</span>`).join('<br/>') : '<small style="color:var(--muted);">—</small>'}</td>
                  <td>
                    <div style="display:flex; gap:0.35rem; flex-wrap:wrap;">
                      <button class="btn btn-primary btn-sm" data-view-client="${c.id}">Ver Ficha</button>
                      <button class="btn btn-outline btn-sm" data-edit-client="${c.id}">Editar</button>
                      ${waUrl ? `<a href="${waUrl}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">💬</a>` : ''}
                    </div>
                  </td>
                </tr>`;
            })
            .join('')}
        </tbody>
      </table>
      ${totalPages > 1 ? pagerHtml : ''}`;
  }

  const packsGrid = $('activePacksGrid');
  if (packsGrid) {
    const active = state.packs.filter((p) => p.status === 'activo');
    packsGrid.innerHTML = active.length
      ? active
          .map((pk) => {
            const pct = Math.min(100, Math.round((pk.used_sessions / Math.max(1, pk.total_sessions)) * 100));
            const rem = Math.max(0, pk.total_sessions - pk.used_sessions);
            return `
              <div class="card" style="background:var(--aqua-mist);">
                <strong style="color:var(--aqua-ink); display:block;">${escapeHtml(pk.pack_name)}</strong>
                <small style="color:var(--muted);">👤 ${escapeHtml(pk.client_name)} (${escapeHtml(pk.client_phone)})</small>
                <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
                <div style="display:flex; justify-content:space-between; font-size:0.82rem; margin-bottom:0.75rem;">
                  <span>Sesión <strong>${pk.used_sessions}</strong> de <strong>${pk.total_sessions}</strong></span>
                  <span style="color:var(--aqua-deep); font-weight:700;">Quedan ${rem}</span>
                </div>
                <div style="display:flex; gap:0.4rem; flex-wrap:wrap;">
                  <button class="btn btn-primary btn-sm" data-pack-inc="${pk.id}">+1 Sesión realizada</button>
                  <button class="btn btn-outline btn-sm" data-pack-dec="${pk.id}">−1</button>
                  <button class="btn btn-outline btn-sm" data-del-pack="${pk.id}" style="color:var(--danger);">🗑</button>
                </div>
              </div>`;
          })
          .join('')
      : '<p style="color:var(--muted); grid-column:1/-1;">No hay packs activos registrados todavía. Creá uno cuando un cliente compre un paquete x4, x5 o x10 sesiones.</p>';
  }
}

function openClientFormModal(client = null) {
  const skinOpts = ['', 'Normal', 'Seca', 'Grasa', 'Mixta', 'Sensible', 'Acnéica', 'Rosácea', 'Madura / Fotoenvejecida'];
  const photoOpts = ['', 'I (Muy clara, siempre se quema)', 'II (Clara, se quema fácil)', 'III (Intermedia, broncea gradual)', 'IV (Trigueña, broncea fácil)', 'V (Morena oscura)', 'VI (Muy oscura)'];
  const refOpts = ['', 'Instagram', 'Recomendación de conocido/a', 'Google / Maps', 'Pasó por el local', 'WhatsApp / Promo', 'AgendaPro', 'Otro'];
  const parsedName = parsePersonName(client?.full_name || '');
  openModal(
    client ? `Editar Ficha: ${client.full_name}` : 'Nuevo Cliente — Ficha Completa',
    `
    <form id="clientForm">
      <h4 style="margin:0 0 0.65rem; color:var(--aqua-ink); border-bottom:1px solid var(--aqua-border); padding-bottom:0.3rem;">1. Datos Personales y Contacto</h4>
      <div class="form-grid">
        <div class="form-field"><label>Apellido(s) *</label><input id="cfLastName" class="input-control" value="${escapeHtml(parsedName.lastName)}" required placeholder="Ej: Gómez" /></div>
        <div class="form-field"><label>Nombre(s) *</label><input id="cfFirstName" class="input-control" value="${escapeHtml(parsedName.firstName)}" required placeholder="Ej: María José" /></div>
      </div>
      <div id="cfNamePreview" style="font-size:0.8rem; color:var(--aqua-deep); margin:-0.35rem 0 0.75rem; font-weight:600;">✨ Se guardará ordenado como: <span id="cfNamePreviewVal">${escapeHtml(formatPersonName(parsedName.firstName, parsedName.lastName) || 'APELLIDO, Nombre')}</span></div>
      <div class="form-grid">
        <div class="form-field"><label>WhatsApp</label><input id="cfPhone" class="input-control" value="${escapeHtml(client?.phone || '')}" placeholder="Ej: 3865506946" /></div>
        <div class="form-field"><label>DNI / Documento</label><input id="cfDni" class="input-control" value="${escapeHtml(client?.dni || '')}" placeholder="Ej: 35.123.456" /></div>
      </div>
      <div class="form-grid">
        <div class="form-field"><label>Email</label><input type="email" id="cfEmail" class="input-control" value="${escapeHtml(client?.email || '')}" /></div>
        <div class="form-field"><label>Fecha de nacimiento</label><input id="cfBirth" class="input-control" value="${escapeHtml(client?.birthdate || '')}" placeholder="Ej: 15/05/1992" /></div>
      </div>
      <div class="form-grid">
        <div class="form-field"><label>Género (opcional)</label>
          <select id="cfGender" class="input-control">
            <option value="" ${!client?.gender ? 'selected' : ''}>Sin especificar</option>
            <option value="Femenino" ${client?.gender === 'Femenino' ? 'selected' : ''}>Femenino</option>
            <option value="Masculino" ${client?.gender === 'Masculino' ? 'selected' : ''}>Masculino</option>
            <option value="Otro / No binario" ${client?.gender === 'Otro / No binario' ? 'selected' : ''}>Otro / No binario</option>
          </select>
        </div>
        <div class="form-field"><label>Instagram del cliente</label><input id="cfIg" class="input-control" value="${escapeHtml(client?.instagram_handle || '')}" placeholder="@usuario" /></div>
      </div>
      <div class="form-grid">
        <div class="form-field"><label>¿Cómo nos conoció?</label>
          <select id="cfRef" class="input-control">
            ${refOpts.map((o) => `<option value="${escapeHtml(o)}" ${client?.referral_source === o ? 'selected' : ''}>${o || 'Seleccionar...'}</option>`).join('')}
          </select>
        </div>
        <div class="form-field"><label>Dirección / Localidad</label><input id="cfAddress" class="input-control" value="${escapeHtml(client?.address || '')}" placeholder="Ej: Concepción, Tucumán" /></div>
      </div>
      <div class="form-field"><label>Contacto de emergencia</label><input id="cfEmergency" class="input-control" value="${escapeHtml(client?.emergency_contact || '')}" placeholder="Nombre y teléfono" /></div>

      <h4 style="margin:1rem 0 0.65rem; color:var(--danger); border-bottom:1px solid var(--danger-bg); padding-bottom:0.3rem;">2. Historia Clínica y Contraindicaciones</h4>
      <div class="form-grid">
        <div class="form-field"><label>Alergias (activos, látex, fármacos)</label><input id="cfAllergies" class="input-control" value="${escapeHtml(client?.allergies || '')}" placeholder="Dejar vacío si no refiere" /></div>
        <div class="form-field"><label>Medicación actual</label><input id="cfMeds" class="input-control" value="${escapeHtml(client?.medications || '')}" placeholder="Ej: Isotretinoína, anticoagulantes..." /></div>
      </div>
      <div class="form-field"><label>Antecedentes médicos / Contraindicaciones</label><input id="cfCond" class="input-control" value="${escapeHtml(client?.medical_conditions || '')}" placeholder="Ej: Diabetes, tiroides, marcapasos, queloides, herpes, embarazo/lactancia" /></div>
      <div class="form-field"><label>Tratamientos estéticos o cirugías previas</label><input id="cfPrev" class="input-control" value="${escapeHtml(client?.previous_treatments || '')}" placeholder="Ej: Botox, ácido hialurónico, lipo post-quirúrgico, láser previo" /></div>

      <h4 style="margin:1rem 0 0.65rem; color:var(--aqua-ink); border-bottom:1px solid var(--aqua-border); padding-bottom:0.3rem;">3. Perfil Estético, Piel y Cabello</h4>
      <div class="form-grid">
        <div class="form-field"><label>Biotipo cutáneo (Tipo de piel)</label>
          <select id="cfSkin" class="input-control">
            ${skinOpts.map((o) => `<option value="${escapeHtml(o)}" ${client?.skin_type === o ? 'selected' : ''}>${o || 'Sin definir'}</option>`).join('')}
          </select>
        </div>
        <div class="form-field"><label>Fototipo Fitzpatrick (Láser / Peeling)</label>
          <select id="cfPhoto" class="input-control">
            ${photoOpts.map((o) => `<option value="${escapeHtml(o)}" ${client?.phototype === o ? 'selected' : ''}>${o || 'Sin evaluar'}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-field"><label>Cuero cabelludo / Cabello (Head Spa &amp; Capilar)</label><input id="cfScalp" class="input-control" value="${escapeHtml(client?.scalp_hair_type || '')}" placeholder="Ej: Cuero cabelludo graso, puntas secas, caída, decolorado" /></div>
      <div class="form-field"><label>Objetivos del cliente</label><input id="cfGoals" class="input-control" value="${escapeHtml(client?.client_goals || '')}" placeholder="Ej: Reducir papada con HIFU, modelar abdomen, depilación definitiva" /></div>
      <div class="form-field"><label>Rutina domiciliaria / Productos recomendados</label><textarea id="cfRoutine" class="input-control" rows="2" placeholder="Limpiador, sérum, FPS 50+, cremas que usa en casa...">${escapeHtml(client?.home_care_routine || '')}</textarea></div>
      <div class="form-field"><label>Notas generales y preferencias</label><textarea id="cfNotes" class="input-control" rows="2" placeholder="Preferencias de trato, sensibilidad al dolor, observaciones...">${escapeHtml(client?.cosmetic_notes || '')}</textarea></div>

      <button type="submit" class="btn btn-primary btn-block">Guardar Ficha Completa ✓</button>
    </form>`
  );

  const updateNamePreview = () => {
    const formatted = formatPersonName($('cfFirstName').value, $('cfLastName').value);
    $('cfNamePreviewVal').textContent = formatted || 'APELLIDO, Nombre';
  };
  $('cfLastName')?.addEventListener('input', updateNamePreview);
  $('cfFirstName')?.addEventListener('input', updateNamePreview);

  $('clientForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formattedFullName = formatPersonName($('cfFirstName').value, $('cfLastName').value);
    const phoneInput = $('cfPhone').value.trim();
    const phoneUnchanged = Boolean(client?.id && phoneInput === (client?.phone || '').trim());
    await db.saveClient({
      id: client?.id,
      full_name: formattedFullName,
      dni: $('cfDni').value.trim(),
      phone: phoneInput,
      preserve_phone_normalized: phoneUnchanged ? client.phone_normalized : undefined,
      email: $('cfEmail').value.trim(),
      birthdate: $('cfBirth').value.trim(),
      gender: $('cfGender').value,
      address: $('cfAddress').value.trim(),
      instagram_handle: $('cfIg').value.trim(),
      referral_source: $('cfRef').value,
      emergency_contact: $('cfEmergency').value.trim(),
      skin_type: $('cfSkin').value,
      phototype: $('cfPhoto').value,
      scalp_hair_type: $('cfScalp').value.trim(),
      allergies: $('cfAllergies').value.trim(),
      medications: $('cfMeds').value.trim(),
      medical_conditions: $('cfCond').value.trim(),
      previous_treatments: $('cfPrev').value.trim(),
      client_goals: $('cfGoals').value.trim(),
      home_care_routine: $('cfRoutine').value.trim(),
      cosmetic_notes: $('cfNotes').value.trim()
    });
    closeModal();
    toast(`Ficha guardada: ${formattedFullName} ✓`);
    await refreshAll();
  });
}

function openNewPackModal(preClient = null) {
  openModal(
    'Registrar Pack de Sesiones',
    `
    <form id="packForm">
      <div class="form-field">
        <label>Cliente *</label>
        <select id="pkClient" class="input-control" required>
          <option value="">Seleccionar cliente...</option>
          ${state.clients.map((c) => `<option value="${c.id}" ${preClient?.id === c.id ? 'selected' : ''}>${escapeHtml(c.full_name)} (${escapeHtml(c.phone)})</option>`).join('')}
        </select>
      </div>
      <div class="form-field"><label>Nombre del Pack *</label><input id="pkName" class="input-control" required placeholder="Ej: Vela Slim x4 + Maderoterapia x10" /></div>
      <div class="form-grid">
        <div class="form-field"><label>Total de sesiones *</label><input type="number" id="pkTotal" class="input-control" value="10" min="1" required /></div>
        <div class="form-field"><label>Sesiones ya realizadas</label><input type="number" id="pkUsed" class="input-control" value="0" min="0" /></div>
      </div>
      <div class="form-field"><label>Notas (zonas, fechas)</label><input id="pkNotes" class="input-control" placeholder="Opcional" /></div>
      <button type="submit" class="btn btn-primary btn-block">Guardar Pack ✓</button>
    </form>`
  );

  $('packForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const cli = state.clients.find((c) => c.id === $('pkClient').value);
    if (!cli) return toast('Seleccioná un cliente primero.');
    await db.saveClientPack({
      client_id: cli.id,
      client_name: cli.full_name,
      client_phone: cli.phone,
      pack_name: $('pkName').value.trim(),
      total_sessions: Number($('pkTotal').value),
      used_sessions: Number($('pkUsed').value) || 0,
      notes: $('pkNotes').value.trim()
    });
    closeModal();
    toast('Pack creado ✓');
    await refreshAll();
  });
}

async function openClientDetailModal(clientId) {
  const c = state.clients.find((x) => x.id === clientId);
  if (!c) return;
  const { appts, orders, packs } = getClientHistory(c);
  const totalSpent =
    appts.filter((a) => a.status !== 'cancelado').reduce((acc, a) => acc + Number(a.total_price || 0), 0) +
    orders.filter((o) => o.status !== 'cancelado').reduce((acc, o) => acc + Number(o.total_price || 0), 0);

  openModal(`Ficha de ${c.full_name}`, '<p style="color:var(--muted);">Cargando evolución clínica y consentimientos...</p>');

  const [progress, consents] = await Promise.all([
    db.getClientProgress(c.id),
    db.getClientConsents(c.id)
  ]);

  const photosOnly = progress.filter((p) => p.signed_url);
  const hasMedAlerts = Boolean((c.allergies || '').trim() || (c.medications || '').trim() || (c.medical_conditions || '').trim());

  $('adminModalBody').innerHTML = `
    <div style="display:grid; gap:1.15rem;">
      ${
        hasMedAlerts
          ? `<div style="background:var(--danger-bg); border:1px solid #f5c2be; border-radius:var(--radius-sm); padding:0.85rem 1rem; font-size:0.86rem; color:var(--danger);">
              <strong style="display:block; margin-bottom:0.3rem;">🚨 ALERTAS MÉDICAS / CONTRAINDICACIONES</strong>
              ${c.allergies ? `<div>• <strong>Alergias:</strong> ${escapeHtml(c.allergies)}</div>` : ''}
              ${c.medications ? `<div>• <strong>Medicación:</strong> ${escapeHtml(c.medications)}</div>` : ''}
              ${c.medical_conditions ? `<div>• <strong>Antecedentes:</strong> ${escapeHtml(c.medical_conditions)}</div>` : ''}
            </div>`
          : ''
      }

      <div style="background:var(--aqua-mist); border:1px solid var(--aqua-border); border-radius:var(--radius-sm); padding:0.95rem; font-size:0.86rem;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.5rem; margin-bottom:0.6rem; flex-wrap:wrap;">
          <div>
            <strong>📱 WhatsApp:</strong> ${escapeHtml(c.phone)}
            ${c.dni ? ` · <strong>DNI:</strong> ${escapeHtml(c.dni)}` : ''}
            ${c.birthdate ? ` · <strong>🎂 Nac.:</strong> ${escapeHtml(c.birthdate)}` : ''}
          </div>
          <button class="btn btn-outline btn-sm" id="modalEditClientFullBtn">✏️ Editar Ficha</button>
        </div>
        <div style="display:grid; gap:0.3rem;">
          <div>
            ${c.gender ? `<strong>Género:</strong> ${escapeHtml(c.gender)} · ` : ''}
            ${c.email ? `<strong>Email:</strong> ${escapeHtml(c.email)} · ` : ''}
            ${c.instagram_handle ? `<strong>Instagram:</strong> ${escapeHtml(c.instagram_handle)}` : ''}
          </div>
          ${c.address || c.referral_source || c.emergency_contact ? `<div>${c.address ? `<strong>📍 Dirección:</strong> ${escapeHtml(c.address)} · ` : ''}${c.referral_source ? `<strong>Origen:</strong> ${escapeHtml(c.referral_source)} · ` : ''}${c.emergency_contact ? `<strong>🚑 Emergencia:</strong> ${escapeHtml(c.emergency_contact)}` : ''}</div>` : ''}
          <hr style="border:none; border-top:1px dashed var(--aqua-border); margin:0.35rem 0;" />
          <div><strong>🧴 Biotipo piel:</strong> ${escapeHtml(c.skin_type || 'Sin evaluar')} · <strong>☀️ Fototipo:</strong> ${escapeHtml(c.phototype || 'Sin evaluar')}</div>
          ${c.scalp_hair_type ? `<div><strong>💧 Cuero cabelludo / Cabello:</strong> ${escapeHtml(c.scalp_hair_type)}</div>` : ''}
          ${c.client_goals ? `<div><strong>🎯 Objetivos:</strong> ${escapeHtml(c.client_goals)}</div>` : ''}
          ${c.previous_treatments ? `<div><strong>📜 Tratamientos/cirugías previas:</strong> ${escapeHtml(c.previous_treatments)}</div>` : ''}
          ${c.home_care_routine ? `<div><strong>🏠 Rutina en casa:</strong> ${escapeHtml(c.home_care_routine)}</div>` : ''}
          ${c.cosmetic_notes ? `<div><strong>📝 Notas:</strong> ${escapeHtml(c.cosmetic_notes)}</div>` : ''}
          <div style="margin-top:0.35rem; color:var(--aqua-ink);"><strong>💰 Total invertido histórico:</strong> ${formatARS(totalSpent)}</div>
        </div>
      </div>

      <!-- PROGRESO FOTOGRÁFICO PRIVADO -->
      <div>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap; margin-bottom:0.55rem;">
          <h4 style="margin:0; color:var(--aqua-ink);">📸 Progreso Clínico y Fotos Privadas (${progress.length})</h4>
          <div style="display:flex; gap:0.4rem; flex-wrap:wrap;">
            ${photosOnly.length >= 2 ? `<button class="btn btn-outline btn-sm" id="modalComparePhotosBtn">🔍 Comparar Fotos</button>` : ''}
            <button class="btn btn-primary btn-sm" id="modalAddProgressBtn">+ Evolución / Foto</button>
          </div>
        </div>
        ${
          progress.length
            ? `<div style="display:grid; gap:0.65rem;">
                ${progress
                  .map(
                    (pr) => `
                    <div style="border:1px solid var(--aqua-border); border-radius:12px; padding:0.75rem; display:flex; gap:0.85rem; align-items:flex-start;">
                      ${
                        pr.signed_url
                          ? `<a href="${escapeHtml(pr.signed_url)}" target="_blank" rel="noopener" title="Tocar para ver en tamaño completo"><img src="${escapeHtml(pr.signed_url)}" alt="Progreso" style="width:82px; height:82px; border-radius:10px; object-fit:cover; border:2px solid var(--aqua-pastel); flex-shrink:0;" /></a>`
                          : `<div style="width:82px; height:82px; border-radius:10px; background:var(--aqua-soft); display:flex; align-items:center; justify-content:center; flex-shrink:0;">📋</div>`
                      }
                      <div style="flex:1; font-size:0.83rem;">
                        <strong>Sesión #${pr.session_number} · ${escapeHtml(pr.treatment_name)}</strong> <small style="color:var(--muted);">(${escapeHtml(pr.session_date)})</small>
                        ${pr.zone ? `<div><strong>Zona:</strong> ${escapeHtml(pr.zone)}</div>` : ''}
                        ${pr.measurements ? `<div><strong>Medidas:</strong> ${escapeHtml(pr.measurements)}</div>` : ''}
                        ${pr.device_params ? `<div><strong>Parámetros equipo:</strong> ${escapeHtml(pr.device_params)}</div>` : ''}
                        ${pr.notes ? `<div style="color:var(--muted);">${escapeHtml(pr.notes)}</div>` : ''}
                      </div>
                      <button class="btn btn-ghost btn-sm" data-del-progress="${pr.id}" data-client-id="${c.id}" style="color:var(--danger);">🗑</button>
                    </div>`
                  )
                  .join('')}
              </div>`
            : '<small style="color:var(--muted);">Aún no hay fotos ni registros de evolución cargados (son 100% privados del consultorio).</small>'
        }
      </div>

      <!-- ANAMNESIS Y CONSENTIMIENTOS FIRMADOS -->
      <div>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; margin-bottom:0.5rem;">
          <h4 style="margin:0; color:var(--aqua-ink);">📋 Anamnesis y Consentimientos Firmados (${consents.length})</h4>
          <button class="btn btn-aqua-soft btn-sm" id="modalAddConsentBtn">+ Firmar Consentimiento</button>
        </div>
        ${
          consents.length
            ? consents
                .map(
                  (cn) => `
                  <div style="border:1px solid var(--aqua-border); border-radius:10px; padding:0.65rem 0.85rem; margin-bottom:0.5rem; display:flex; justify-content:space-between; align-items:center; gap:0.75rem; font-size:0.83rem;">
                    <div>
                      <strong>${escapeHtml(cn.treatment_category)}</strong> · DNI: ${escapeHtml(cn.client_dni || '-')}
                      <div style="color:var(--muted);">Firmado el ${escapeHtml(String(cn.signed_at || '').slice(0, 10))} · Fotos autorizadas: <strong>${cn.answers_json?.autoriza_fotos ? 'Sí' : 'No'}</strong></div>
                    </div>
                    ${cn.signature_data_url ? `<img src="${escapeHtml(cn.signature_data_url)}" style="height:38px; border:1px solid var(--border); border-radius:6px; background:#fff;" />` : ''}
                  </div>`
                )
                .join('')
            : '<small style="color:var(--muted);">Sin consentimientos firmados todavía.</small>'
        }
      </div>

      <!-- PACKS DE SESIONES -->
      <div>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
          <h4 style="margin:0; color:var(--aqua-ink);">🗓 Packs de Sesiones (${packs.length})</h4>
          <button class="btn btn-aqua-soft btn-sm" id="modalAddPackForClient">+ Agregar Pack</button>
        </div>
        ${
          packs.length
            ? packs
                .map(
                  (pk) => `
                  <div style="border:1px solid var(--aqua-border); border-radius:10px; padding:0.65rem 0.85rem; margin-bottom:0.5rem; display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap;">
                    <div>
                      <strong>${escapeHtml(pk.pack_name)}</strong>
                      <div style="font-size:0.8rem; color:var(--muted);">Sesión ${pk.used_sessions} de ${pk.total_sessions} · <span class="status-badge status-${pk.status === 'completado' ? 'pagado' : 'pendiente'}">${pk.status}</span></div>
                    </div>
                    ${pk.status === 'activo' ? `<button class="btn btn-primary btn-sm" data-pack-inc="${pk.id}">+1 Sesión</button>` : ''}
                  </div>`
                )
                .join('')
            : '<small style="color:var(--muted);">Sin packs cargados.</small>'
        }
      </div>

      <div>
        <h4 style="margin:0 0 0.45rem; color:var(--aqua-ink);">💆‍♀️ Historial de Tratamientos (${appts.length})</h4>
        ${
          appts.length
            ? appts
                .map(
                  (a) =>
                    `<div style="padding:0.45rem 0; border-bottom:1px solid var(--border); font-size:0.85rem; display:flex; justify-content:space-between; gap:0.5rem;">
                      <span><strong>${escapeHtml(a.appointment_date)}</strong> · ${(a.services_json || []).map((s) => escapeHtml(s.name)).join(', ')} (${escapeHtml(a.professional_name)})</span>
                      <strong>${formatARS(a.total_price)}</strong>
                    </div>`
                )
                .join('')
            : '<small style="color:var(--muted);">Sin turnos registrados.</small>'
        }
      </div>

      <div>
        <h4 style="margin:0 0 0.45rem; color:var(--aqua-ink);">🛍️ Historial de Productos Comprados (${orders.length})</h4>
        ${
          orders.length
            ? orders
                .map(
                  (o) =>
                    `<div style="padding:0.45rem 0; border-bottom:1px solid var(--border); font-size:0.85rem; display:flex; justify-content:space-between; gap:0.5rem;">
                      <span><strong>${escapeHtml(o.code)}</strong> · ${(o.items_json || []).map((i) => `${i.qty}x ${escapeHtml(i.name)}`).join(', ')}</span>
                      <strong>${formatARS(o.total_price)}</strong>
                    </div>`
                )
                .join('')
            : '<small style="color:var(--muted);">Sin compras en tienda registradas.</small>'
        }
      </div>
    </div>`;

  $('modalEditClientFullBtn')?.addEventListener('click', () => openClientFormModal(c));
  $('modalAddPackForClient')?.addEventListener('click', () => openNewPackModal(c));
  $('modalAddProgressBtn')?.addEventListener('click', () => openAddProgressModal(c, progress.length + 1));
  $('modalAddConsentBtn')?.addEventListener('click', () => openConsentModal(c));
  $('modalComparePhotosBtn')?.addEventListener('click', () => openComparePhotosModal(c, photosOnly));
}

function openAddProgressModal(client, nextSessionNum = 1) {
  const today = new Date().toISOString().slice(0, 10);
  openModal(
    `📸 Registrar Progreso — ${client.full_name}`,
    `
    <form id="progressForm">
      <div class="form-grid">
        <div class="form-field"><label>Fecha *</label><input type="date" id="pgDate" class="input-control" value="${today}" required /></div>
        <div class="form-field"><label>Número de sesión *</label><input type="number" id="pgNum" class="input-control" value="${nextSessionNum}" min="1" required /></div>
      </div>
      <div class="form-grid">
        <div class="form-field"><label>Tratamiento *</label><input id="pgTreat" class="input-control" required placeholder="Ej: HIFU 25D / Vela Slim" /></div>
        <div class="form-field"><label>Zona tratada</label><input id="pgZone" class="input-control" placeholder="Ej: Papada / Abdomen" /></div>
      </div>
      <div class="form-grid">
        <div class="form-field"><label>Medidas (opcional, cm)</label><input id="pgMeas" class="input-control" placeholder="Ej: Cintura 78 cm · Cadera 98 cm" /></div>
        <div class="form-field"><label>Parámetros del equipo</label><input id="pgParams" class="input-control" placeholder="Ej: Láser 14J / HIFU 4.5mm" /></div>
      </div>
      <div class="form-field"><label>Foto privada de evolución (solo visible en Admin)</label><input type="file" id="pgPhoto" class="input-control" accept="image/*" /></div>
      <div class="form-field"><label>Observaciones clínicas</label><textarea id="pgNotes" class="input-control" rows="2" placeholder="Reacción de la piel, evolución, próximos pasos..."></textarea></div>
      <button type="submit" class="btn btn-primary btn-block" id="pgSubmitBtn">Guardar Evolución Privada ✓</button>
    </form>`
  );

  $('progressForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('pgSubmitBtn').disabled = true;
    $('pgSubmitBtn').textContent = 'Subiendo foto segura...';
    try {
      let photoPath = '';
      const f = $('pgPhoto').files[0];
      if (f) photoPath = await db.uploadClinicalPhoto(f, client.id);
      await db.saveClientProgress({
        client_id: client.id,
        session_date: $('pgDate').value,
        session_number: Number($('pgNum').value) || 1,
        treatment_name: $('pgTreat').value.trim(),
        zone: $('pgZone').value.trim(),
        measurements: $('pgMeas').value.trim(),
        device_params: $('pgParams').value.trim(),
        notes: $('pgNotes').value.trim(),
        photo_path: photoPath
      });
      toast('Evolución clínica guardada 🔒');
      await openClientDetailModal(client.id);
    } catch (err) {
      toast('Error guardando evolución: ' + err.message);
      $('pgSubmitBtn').disabled = false;
      $('pgSubmitBtn').textContent = 'Guardar Evolución Privada ✓';
    }
  });
}

function openComparePhotosModal(client, photos) {
  const opts = photos
    .map((p, i) => `<option value="${i}">Sesión #${p.session_number} (${p.session_date}) — ${escapeHtml(p.treatment_name)}</option>`)
    .join('');
  openModal(
    `🔍 Comparador de Evolución — ${client.full_name}`,
    `
    <div class="form-grid" style="margin-bottom:0.85rem;">
      <div class="form-field"><label>Foto A (Antes)</label><select id="cmpA" class="input-control">${opts}</select></div>
      <div class="form-field"><label>Foto B (Después)</label><select id="cmpB" class="input-control">${opts}</select></div>
    </div>
    <div class="ba-split" style="border-radius:14px; overflow:hidden; border:1px solid var(--aqua-border);">
      <div class="ba-slot" style="height:290px;"><img id="cmpImgA" /><span class="ba-label" id="cmpLblA">ANTES</span></div>
      <div class="ba-slot" style="height:290px;"><img id="cmpImgB" /><span class="ba-label after" id="cmpLblB">DESPUÉS</span></div>
    </div>
    <div style="margin-top:0.85rem; text-align:right;">
      <button class="btn btn-outline btn-sm" id="backToClientFromCmp">← Volver a la ficha</button>
    </div>`
  );
  $('cmpA').value = String(photos.length - 1);
  $('cmpB').value = '0';
  const renderPair = () => {
    const a = photos[Number($('cmpA').value)];
    const b = photos[Number($('cmpB').value)];
    $('cmpImgA').src = a.signed_url;
    $('cmpLblA').textContent = `SESIÓN #${a.session_number} (${a.session_date})`;
    $('cmpImgB').src = b.signed_url;
    $('cmpLblB').textContent = `SESIÓN #${b.session_number} (${b.session_date})`;
  };
  $('cmpA').addEventListener('change', renderPair);
  $('cmpB').addEventListener('change', renderPair);
  $('backToClientFromCmp').addEventListener('click', () => openClientDetailModal(client.id));
  renderPair();
}

function openConsentModal(client) {
  openModal(
    `📋 Anamnesis y Consentimiento — ${client.full_name}`,
    `
    <form id="consentForm">
      <div class="form-grid">
        <div class="form-field"><label>DNI del cliente *</label><input id="cnDni" class="input-control" required placeholder="Ej: 35.123.456" /></div>
        <div class="form-field"><label>Tratamiento / Tecnología *</label>
          <select id="cnCat" class="input-control">
            <option>HIFU 25D / Morpheus 8</option>
            <option>Depilación Láser Definitiva</option>
            <option>Tratamientos Corporales (Vela Slim / Lipoláser / Crio)</option>
            <option>Tratamientos Faciales / Peeling / Exosomas</option>
            <option>Micropigmentación / Microblading</option>
            <option>Remoción de Tatuajes</option>
            <option>Head Spa Coreano</option>
          </select>
        </div>
      </div>
      <div style="background:var(--aqua-mist); border:1px solid var(--aqua-border); border-radius:12px; padding:0.85rem; margin-bottom:0.9rem; display:grid; gap:0.45rem; font-size:0.86rem;">
        <strong>Declaración de salud (marcar solo si corresponde):</strong>
        <label><input type="checkbox" id="cnEmb" /> Embarazo o sospecha de embarazo</label>
        <label><input type="checkbox" id="cnLact" /> Período de lactancia</label>
        <label><input type="checkbox" id="cnImpl" /> Marcapasos, prótesis metálicas o rellenos recientes en la zona</label>
        <label><input type="checkbox" id="cnMed" /> Toma medicación fotosensible / anticoagulantes / isotretinoína</label>
        <label><input type="checkbox" id="cnSol" /> Exposición solar intensa en los últimos 7 días</label>
        <hr style="border:none; border-top:1px solid var(--aqua-border); margin:0.25rem 0;" />
        <label><input type="checkbox" id="cnFotos" checked /> Autorizo el registro fotográfico clínico para seguimiento de mi evolución</label>
        <label><input type="checkbox" id="cnAce" required /> <strong>Declaro haber informado mi estado de salud real y autorizo el procedimiento estético.</strong></label>
      </div>
      <div class="form-field">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <label>✍️ Firma del cliente (con el dedo o mouse) *</label>
          <button type="button" class="btn btn-ghost btn-sm" id="clearSigBtn">Limpiar firma</button>
        </div>
        <canvas id="sigCanvas" class="sig-canvas" width="560" height="170"></canvas>
      </div>
      <button type="submit" class="btn btn-primary btn-block">Guardar Consentimiento Firmado ✓</button>
    </form>`
  );

  const canvas = $('sigCanvas');
  const ctx = canvas.getContext('2d');
  ctx.strokeStyle = '#0f4850';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  let drawing = false;
  let hasDrawn = false;

  const getPos = (e) => {
    const rect = canvas.getBoundingClientRect();
    const pt = e.touches ? e.touches[0] : e;
    return {
      x: ((pt.clientX - rect.left) * canvas.width) / rect.width,
      y: ((pt.clientY - rect.top) * canvas.height) / rect.height
    };
  };
  const start = (e) => {
    e.preventDefault();
    drawing = true;
    hasDrawn = true;
    const p = getPos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };
  const move = (e) => {
    if (!drawing) return;
    e.preventDefault();
    const p = getPos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };
  const end = () => {
    drawing = false;
  };
  canvas.addEventListener('mousedown', start);
  canvas.addEventListener('mousemove', move);
  window.addEventListener('mouseup', end);
  canvas.addEventListener('touchstart', start, { passive: false });
  canvas.addEventListener('touchmove', move, { passive: false });
  canvas.addEventListener('touchend', end);

  $('clearSigBtn').addEventListener('click', () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasDrawn = false;
  });

  $('consentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!hasDrawn) {
      toast('Pedile al cliente que firme en el recuadro antes de guardar.');
      return;
    }
    await db.saveClientConsent({
      client_id: client.id,
      client_name: client.full_name,
      client_dni: $('cnDni').value.trim(),
      treatment_category: $('cnCat').value,
      answers_json: {
        embarazo: $('cnEmb').checked,
        lactancia: $('cnLact').checked,
        implantes: $('cnImpl').checked,
        medicacion: $('cnMed').checked,
        sol_reciente: $('cnSol').checked,
        autoriza_fotos: $('cnFotos').checked
      },
      signature_data_url: canvas.toDataURL('image/png')
    });
    toast('Consentimiento firmado guardado ✓');
    await openClientDetailModal(client.id);
  });
}

// ---------- STATS & CAJA ----------
function renderStats() {
  const kpiWrap = $('statsKpiGrid');
  if (!kpiWrap) return;

  const now = new Date();
  const todayISO = now.toISOString().slice(0, 10);
  const weekAgo = new Date(now);
  weekAgo.setDate(now.getDate() - 7);
  const weekISO = weekAgo.toISOString().slice(0, 10);
  const monthPrefix = todayISO.slice(0, 7);

  const inRange = (isoDate) => {
    const d = String(isoDate || '').slice(0, 10);
    if (state.statsPeriod === 'today') return d === todayISO;
    if (state.statsPeriod === '7d') return d >= weekISO;
    if (state.statsPeriod === 'month') return d.startsWith(monthPrefix);
    return true;
  };

  const validAppts = state.appointments.filter((a) => a.status !== 'cancelado' && inRange(a.appointment_date));
  const validOrders = state.orders.filter((o) => o.status !== 'cancelado' && inRange(o.created_at));
  const periodExpenses = state.expenses.filter((ex) => inRange(ex.expense_date));

  const revAppts = validAppts.reduce((acc, a) => acc + Number(a.total_price || 0), 0);
  const revOrders = validOrders.reduce((acc, o) => acc + Number(o.total_price || 0), 0);
  const totalRev = revAppts + revOrders;
  const totalExpenses = periodExpenses.reduce((acc, ex) => acc + Number(ex.amount || 0), 0);

  // Payment methods breakdown
  const byPay = { transferencia: 0, mercadopago: 0, local: 0 };
  [...validAppts, ...validOrders].forEach((x) => {
    const k = x.payment_method || 'local';
    byPay[k] = (byPay[k] || 0) + Number(x.total_price || 0);
  });

  // By professional + commission
  const profCommissionMap = new Map(state.professionals.map((p) => [p.name.toLowerCase(), Number(p.commission_percent ?? 30)]));
  const profStats = {};
  let totalCommissions = 0;
  validAppts.forEach((a) => {
    const rawName = String(a.professional_name || 'Equipo').replace(' (Auto)', '').trim();
    const pct = profCommissionMap.get(rawName.toLowerCase()) ?? 30;
    const comm = Math.round((Number(a.total_price || 0) * pct) / 100);
    totalCommissions += comm;
    if (!profStats[rawName]) profStats[rawName] = { count: 0, total: 0, pct, commission: 0 };
    profStats[rawName].count += 1;
    profStats[rawName].total += Number(a.total_price || 0);
    profStats[rawName].commission += comm;
  });

  const netProfit = totalRev - totalExpenses - totalCommissions;

  kpiWrap.innerHTML = `
    <div class="kpi-card">
      <div class="kpi-label">Ingresos Brutos</div>
      <div class="kpi-value">${formatARS(totalRev)}</div>
      <small style="color:var(--muted);">Turnos: ${formatARS(revAppts)} · Tienda: ${formatARS(revOrders)}</small>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Gastos + Comisiones</div>
      <div class="kpi-value" style="color:var(--danger);">${formatARS(totalExpenses + totalCommissions)}</div>
      <small style="color:var(--muted);">Gastos: ${formatARS(totalExpenses)} · Comis.: ${formatARS(totalCommissions)}</small>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Ganancia Neta Real</div>
      <div class="kpi-value" style="color:${netProfit >= 0 ? 'var(--success)' : 'var(--danger)'};">${formatARS(netProfit)}</div>
      <small style="color:var(--muted);">Ingresos − Gastos − Comisiones</small>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Por Medio de Pago</div>
      <div style="font-size:0.83rem; margin-top:0.35rem; display:grid; gap:2px;">
        <span>🏦 Transf.: <strong>${formatARS(byPay.transferencia)}</strong></span>
        <span>💳 M. Pago: <strong>${formatARS(byPay.mercadopago)}</strong></span>
        <span>🏪 Local: <strong>${formatARS(byPay.local)}</strong></span>
      </div>
    </div>
  `;

  // Top services
  const srvCounts = {};
  validAppts.forEach((a) => {
    (a.services_json || []).forEach((s) => {
      srvCounts[s.name] = (srvCounts[s.name] || 0) + 1;
    });
  });
  const topServices = Object.entries(srvCounts).sort((a, b) => b[1] - a[1]).slice(0, 6);

  // Top products
  const prodCounts = {};
  validOrders.forEach((o) => {
    (o.items_json || []).forEach((i) => {
      prodCounts[i.name] = (prodCounts[i.name] || 0) + Number(i.qty || 1);
    });
  });
  const topProducts = Object.entries(prodCounts).sort((a, b) => b[1] - a[1]).slice(0, 6);

  // Inactive clients (>45 days since last appointment)
  const cutoff = new Date(now);
  cutoff.setDate(now.getDate() - 45);
  const cutoffISO = cutoff.toISOString().slice(0, 10);
  const inactiveClients = state.clients
    .map((c) => {
      const { appts } = getClientHistory(c);
      const lastDate = appts.map((a) => a.appointment_date).sort().pop() || '';
      return { ...c, lastDate };
    })
    .filter((c) => c.lastDate && c.lastDate < cutoffISO)
    .slice(0, 8);

  $('statsDetailGrid').innerHTML = `
    <div class="card">
      <h3 style="margin-top:0; color:var(--aqua-ink);">👩‍⚕️ Liquidación y Comisiones por Profesional</h3>
      ${
        Object.keys(profStats).length
          ? Object.entries(profStats)
              .sort((a, b) => b[1].total - a[1].total)
              .map(
                ([name, st]) => `
                <div style="display:flex; justify-content:space-between; padding:0.55rem 0; border-bottom:1px solid var(--border); font-size:0.86rem; gap:0.5rem;">
                  <div><strong>${escapeHtml(name)}</strong> · ${st.count} turnos<br/><small style="color:var(--muted);">Facturado: ${formatARS(st.total)} (${st.pct}% comisión)</small></div>
                  <div style="text-align:right;"><small style="color:var(--muted); display:block;">A liquidar</small><strong style="color:var(--aqua-ink);">${formatARS(st.commission)}</strong></div>
                </div>`
              )
              .join('')
          : '<p style="color:var(--muted);">Sin turnos en este período.</p>'
      }
    </div>
    <div class="card">
      <h3 style="margin-top:0; color:var(--aqua-ink);">🏆 Tratamientos más pedidos</h3>
      ${
        topServices.length
          ? topServices
              .map(
                ([name, qty]) => `
                <div style="display:flex; justify-content:space-between; padding:0.55rem 0; border-bottom:1px solid var(--border); font-size:0.88rem;">
                  <span>${escapeHtml(name)}</span>
                  <span class="status-badge status-confirmado">${qty} reservas</span>
                </div>`
              )
              .join('')
          : '<p style="color:var(--muted);">Todavía no hay datos en este período.</p>'
      }
    </div>
  `;

  $('statsBottomGrid').innerHTML = `
    <div class="card">
      <h3 style="margin-top:0; color:var(--aqua-ink);">🛍️ Productos más vendidos</h3>
      ${
        topProducts.length
          ? topProducts
              .map(
                ([name, qty]) => `
                <div style="display:flex; justify-content:space-between; padding:0.55rem 0; border-bottom:1px solid var(--border); font-size:0.88rem;">
                  <span>${escapeHtml(name)}</span>
                  <span class="status-badge status-pagado">${qty} unid.</span>
                </div>`
              )
              .join('')
          : '<p style="color:var(--muted);">Sin ventas en tienda en este período.</p>'
      }
    </div>
    <div class="card">
      <h3 style="margin-top:0; color:var(--aqua-ink);">💌 Clientes para reactivar (+45 días sin venir)</h3>
      ${
        inactiveClients.length
          ? inactiveClients
              .map((c) => {
                const wa = cleanWhatsAppUrl(
                  c.phone,
                  `¡Hola ${c.full_name}! 🦋 Te extrañamos en Alma Estética. Tenemos un 10% OFF con el cupón ALMA10 en tu próximo turno o producto. ¿Te reservamos un lugar?`
                );
                return `
                  <div style="display:flex; justify-content:space-between; align-items:center; padding:0.5rem 0; border-bottom:1px solid var(--border); font-size:0.86rem;">
                    <span><strong>${escapeHtml(c.full_name)}</strong> <small style="color:var(--muted);">(últ. turno ${c.lastDate})</small></span>
                    <a href="${wa}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">💬 Enviar promo</a>
                  </div>`;
              })
              .join('')
          : '<p style="color:var(--muted);">A medida que pasen los meses, acá te avisaremos qué clientes hace más de 45 días no reservan.</p>'
      }
    </div>
  `;

  const expWrap = $('expensesTableWrap');
  if (expWrap) {
    expWrap.innerHTML = periodExpenses.length
      ? `<table class="data-table">
          <thead><tr><th>Fecha</th><th>Categoría</th><th>Descripción</th><th>Pago</th><th>Monto</th><th></th></tr></thead>
          <tbody>
            ${periodExpenses
              .map(
                (ex) => `
                <tr>
                  <td>${escapeHtml(ex.expense_date)}</td>
                  <td><span class="status-badge status-pendiente">${escapeHtml(ex.category)}</span></td>
                  <td>${escapeHtml(ex.description)}</td>
                  <td><small>${escapeHtml(ex.payment_method)}</small></td>
                  <td><strong style="color:var(--danger);">−${formatARS(ex.amount)}</strong></td>
                  <td><button class="btn btn-outline btn-sm" data-del-exp="${ex.id}" style="color:var(--danger);">🗑</button></td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>`
      : '<div style="padding:1.25rem; color:var(--muted);">No cargaste gastos en este período. Usá "− Cargar Gasto" para calcular tu ganancia neta real.</div>';
  }
}

function openExpenseModal() {
  const today = new Date().toISOString().slice(0, 10);
  openModal(
    '💸 Cargar Gasto / Egreso del Local',
    `
    <form id="expenseForm">
      <div class="form-grid">
        <div class="form-field"><label>Fecha *</label><input type="date" id="exDate" class="input-control" value="${today}" required /></div>
        <div class="form-field"><label>Categoría *</label>
          <select id="exCat" class="input-control">
            <option value="insumos">Insumos / Cremas / Descartables</option>
            <option value="alquiler">Alquiler</option>
            <option value="servicios">Luz / Agua / Internet</option>
            <option value="equipamiento">Mantenimiento de Equipos</option>
            <option value="marketing">Publicidad / Instagram Ads</option>
            <option value="sueldos">Sueldos / Adelantos</option>
            <option value="otros">Otros</option>
          </select>
        </div>
      </div>
      <div class="form-field"><label>Descripción *</label><input id="exDesc" class="input-control" required placeholder="Ej: Gel conductor + toallas descartables" /></div>
      <div class="form-grid">
        <div class="form-field"><label>Monto ($ ARS) *</label><input type="number" id="exAmount" class="input-control" min="0" required /></div>
        <div class="form-field"><label>Medio de pago</label>
          <select id="exPay" class="input-control">
            <option value="transferencia">Transferencia</option>
            <option value="efectivo">Efectivo</option>
            <option value="mercadopago">Mercado Pago</option>
            <option value="tarjeta">Tarjeta</option>
          </select>
        </div>
      </div>
      <button type="submit" class="btn btn-primary btn-block">Registrar Gasto ✓</button>
    </form>`
  );

  $('expenseForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await db.saveExpense({
      expense_date: $('exDate').value,
      category: $('exCat').value,
      description: $('exDesc').value.trim(),
      amount: Number($('exAmount').value),
      payment_method: $('exPay').value
    });
    closeModal();
    toast('Gasto registrado en caja ✓');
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

  const q = normalizeSearchText(state.serviceSearch);
  const filtered = state.services.filter((s) => {
    if (state.serviceCat !== 'ALL' && s.category !== state.serviceCat) return false;
    if (!q) return true;
    return normalizeSearchText(s.name).includes(q) || normalizeSearchText(s.category).includes(q);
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
        <input id="sfCat" list="catList" class="input-control" value="${escapeHtml(srv?.category || '')}" required placeholder="Ej: Tratamientos Faciales" />
        <datalist id="catList">${cats.map((c) => `<option value="${escapeHtml(c)}">`).join('')}</datalist>
      </div>
      <div class="form-field"><label>Nombre del servicio *</label><input id="sfName" class="input-control" value="${escapeHtml(srv?.name || '')}" required placeholder="Ej: Limpieza Facial Premium" /></div>
      <div id="sfFormatPreview" style="font-size:0.79rem; color:var(--aqua-deep); margin:-0.35rem 0 0.7rem;">✨ Se ordena automáticamente (mayúsculas, tildes y siglas como HIFU, Láser, LED, x10): <strong id="sfFormatPreviewVal">${escapeHtml(srv?.name ? `${formatCategoryName(srv.category)} · ${formatServiceName(srv.name)}` : 'Escribí para ver cómo quedará')}</strong></div>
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

  const updateSrvPreview = () => {
    const c = formatCategoryName($('sfCat').value);
    const n = formatServiceName($('sfName').value);
    $('sfFormatPreviewVal').textContent = n ? `${c} · ${n}` : 'Escribí para ver cómo quedará';
  };
  $('sfCat')?.addEventListener('input', updateSrvPreview);
  $('sfName')?.addEventListener('input', updateSrvPreview);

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

// ---------- PRODUCTS & STOCK MOVEMENTS ----------
function renderProducts() {
  const activeProds = state.products.filter((p) => p.active !== false);
  const withPhotoCount = activeProds.filter((p) => Boolean((p.image_url || '').trim())).length;
  const cats = [...new Set(activeProds.map((p) => p.category))].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
  const catSel = $('adminProductCatFilter');
  if (catSel) {
    catSel.innerHTML =
      `<option value="ALL">Todas las categorías (${activeProds.length})</option>` +
      cats.map((c) => `<option value="${escapeHtml(c)}" ${state.productCat === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('');
  }

  const q = normalizeSearchText(state.productSearch);
  const filtered = state.products
    .filter((p) => {
      if (state.productStockFilter === 'HIDDEN') {
        if (p.active !== false) return false;
      } else {
        if (p.active === false) return false;
        if (state.productStockFilter === 'IN_STOCK' && Number(p.stock) <= 0) return false;
        if (state.productStockFilter === 'OUT_STOCK' && Number(p.stock) > 0) return false;
        if (state.productStockFilter === 'LOW_STOCK' && (p.is_voucher || Number(p.stock) > Number(p.min_stock ?? 2))) return false;
        if (state.productStockFilter === 'NO_PHOTO' && Boolean((p.image_url || '').trim())) return false;
        if (state.productStockFilter === 'WITH_PHOTO' && !Boolean((p.image_url || '').trim())) return false;
      }
      if (state.productCat !== 'ALL' && p.category !== state.productCat) return false;
      if (!q) return true;
      return (
        normalizeSearchText(p.name).includes(q) ||
        normalizeSearchText(p.brand || '').includes(q) ||
        normalizeSearchText(p.sku || '').includes(q) ||
        normalizeSearchText(p.category).includes(q) ||
        normalizeSearchText(p.format || '').includes(q)
      );
    })
    .sort((a, b) => {
      const cCmp = String(a.category || '').localeCompare(String(b.category || ''), 'es', { sensitivity: 'base' });
      if (cCmp !== 0) return cCmp;
      const bCmp = String(a.brand || '').localeCompare(String(b.brand || ''), 'es', { sensitivity: 'base' });
      if (bCmp !== 0) return bCmp;
      return String(a.name || '').localeCompare(String(b.name || ''), 'es', { sensitivity: 'base' });
    });

  const PAGE_SIZE = 50;
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  state.productPage = Math.min(Math.max(1, Number(state.productPage) || 1), totalPages);
  const startIdx = (state.productPage - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(startIdx, startIdx + PAGE_SIZE);
  const fromNum = filtered.length ? startIdx + 1 : 0;
  const toNum = Math.min(startIdx + PAGE_SIZE, filtered.length);

  const pagerHtml =
    totalPages > 1
      ? `<div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.5rem; padding:0.65rem 0.25rem; font-size:0.84rem; color:var(--muted);">
           <span>Mostrando <strong>${fromNum}–${toNum}</strong> de <strong>${filtered.length}</strong> productos · 📷 <strong>${withPhotoCount}/${activeProds.length}</strong> con foto</span>
           <div style="display:flex; align-items:center; gap:0.4rem;">
             <button class="btn btn-outline btn-sm" data-prod-page="${state.productPage - 1}" ${state.productPage <= 1 ? 'disabled' : ''}>← Anterior</button>
             <span style="padding:0 0.45rem; font-weight:700; color:var(--aqua-ink);">Pág. ${state.productPage} / ${totalPages}</span>
             <button class="btn btn-outline btn-sm" data-prod-page="${state.productPage + 1}" ${state.productPage >= totalPages ? 'disabled' : ''}>Siguiente →</button>
           </div>
         </div>`
      : `<div style="padding:0.45rem 0.25rem; font-size:0.84rem; color:var(--muted);">Mostrando <strong>${filtered.length}</strong> productos · 📷 <strong>${withPhotoCount}/${activeProds.length}</strong> con foto</div>`;

  $('productsTableWrap').innerHTML = filtered.length
    ? `${pagerHtml}
    <table class="data-table">
      <thead>
        <tr>
          <th>Producto / Marca</th>
          <th>Categoría / Presentación</th>
          <th>Precio / Costo</th>
          <th>Stock</th>
          <th>Acciones</th>
        </tr>
      </thead>
      <tbody>
        ${pageRows
          .map((p) => {
            const low = !p.is_voucher && Number(p.stock) > 0 && Number(p.stock) <= Number(p.min_stock ?? 2);
            const out = !p.is_voucher && Number(p.stock) <= 0;
            const margin = Number(p.price || 0) - Number(p.cost_price || 0);
            const hasImg = Boolean((p.image_url || '').trim());
            return `
            <tr>
              <td>
                <div style="display:flex; align-items:center; gap:0.65rem;">
                  <button type="button" data-quick-photo="${p.id}" title="Tocá para subir o cambiar la foto" style="padding:0; border:1px dashed var(--aqua-border); background:var(--white); border-radius:10px; width:48px; height:48px; min-width:48px; display:flex; align-items:center; justify-content:center; cursor:pointer; overflow:hidden;">
                    ${
                      hasImg
                        ? `<img src="${escapeHtml(p.image_url)}" style="width:100%; height:100%; object-fit:contain; background:#fff;" />`
                        : `<span style="font-size:1.3rem;">${p.is_voucher ? '🎁' : '📷'}</span>`
                    }
                  </button>
                  <div>
                    <strong>${escapeHtml(p.name)}</strong>
                    ${p.featured ? ' <span class="status-badge status-confirmado">Destacado</span>' : ''}
                    ${p.is_voucher ? ' <span class="status-badge status-pendiente">Voucher</span>' : ''}
                    <div style="font-size:0.78rem; color:var(--muted);">
                      ${p.brand ? `<strong>${escapeHtml(p.brand)}</strong>` : ''}${p.brand && p.sku ? ' · ' : ''}${p.sku ? `SKU: ${escapeHtml(p.sku)}` : ''}
                    </div>
                  </div>
                </div>
              </td>
              <td>
                <small style="font-weight:700; color:var(--teal);">${escapeHtml(p.category)}</small>
                ${p.format ? `<br/><small style="color:var(--muted);">${escapeHtml(p.format)}</small>` : ''}
              </td>
              <td>
                <strong>${formatARS(p.price)}</strong>
                ${p.cost_price ? `<br/><small style="color:var(--muted);">Costo: ${formatARS(p.cost_price)} · Gan.: ${formatARS(margin)}</small>` : ''}
              </td>
              <td>
                <strong style="color:${out || low ? 'var(--danger)' : 'var(--ink)'};">${p.stock}</strong>
                ${out ? '<br/><span class="status-badge status-cancelado">Sin stock</span>' : low ? '<br/><span class="status-badge status-pendiente">Stock bajo</span>' : ''}
              </td>
              <td>
                <div style="display:flex; gap:0.35rem; flex-wrap:wrap;">
                  <button class="btn ${hasImg ? 'btn-outline' : 'btn-primary'} btn-sm" data-quick-photo="${p.id}">📷 ${hasImg ? 'Cambiar foto' : 'Subir foto'}</button>
                  <button class="btn btn-aqua-soft btn-sm" data-stock-prod="${p.id}">± Stock</button>
                  <button class="btn btn-outline btn-sm" data-edit-prod="${p.id}">Editar</button>
                  <button class="btn btn-outline btn-sm" data-del-prod="${p.id}" style="color:var(--danger);">🗑</button>
                </div>
              </td>
            </tr>`;
          })
          .join('')}
      </tbody>
    </table>
    ${totalPages > 1 ? pagerHtml : ''}`
    : '<div style="padding:1.75rem; text-align:center; color:var(--muted);">No hay productos que coincidan con este filtro.</div>';

  const movWrap = $('stockMovementsWrap');
  if (movWrap) {
    movWrap.innerHTML = state.stockMovements.length
      ? `<table class="data-table">
          <thead><tr><th>Fecha</th><th>Producto</th><th>Movimiento</th><th>Motivo</th><th>Cliente / Ref</th></tr></thead>
          <tbody>
            ${state.stockMovements
              .slice(0, 40)
              .map(
                (m) => `
                <tr>
                  <td><small>${escapeHtml(String(m.created_at || '').slice(0, 16).replace('T', ' '))}</small></td>
                  <td><strong>${escapeHtml(m.product_name)}</strong></td>
                  <td><strong style="color:${m.change_qty >= 0 ? 'var(--success)' : 'var(--danger)'};">${m.change_qty >= 0 ? '+' : ''}${m.change_qty}</strong></td>
                  <td><span class="status-badge status-${m.reason === 'venta' ? 'confirmado' : 'pagado'}">${escapeHtml(m.reason)}</span></td>
                  <td><small>${escapeHtml(m.client_name || m.notes || m.reference_code || '—')}</small></td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>`
      : '<div style="padding:1.25rem; color:var(--muted);">Aún no hay movimientos de stock registrados. Se registran solos con cada venta o reposición.</div>';
  }
}

function openStockAdjustModal(prod) {
  openModal(
    `Ajustar Stock: ${prod.name}`,
    `
    <form id="stockAdjForm">
      <p style="margin-top:0; color:var(--muted);">Stock actual: <strong>${prod.stock}</strong> unidades.</p>
      <div class="form-grid">
        <div class="form-field"><label>Tipo de movimiento</label>
          <select id="saReason" class="input-control">
            <option value="reposicion">Reposición (entra mercadería +)</option>
            <option value="ajuste">Ajuste manual (+ o −)</option>
            <option value="venta">Venta en local (sale −)</option>
          </select>
        </div>
        <div class="form-field"><label>Cantidad *</label><input type="number" id="saQty" class="input-control" value="5" required /></div>
      </div>
      <div class="form-field"><label>Nota / Proveedor</label><input id="saNotes" class="input-control" placeholder="Ej: Reposición proveedor" /></div>
      <button type="submit" class="btn btn-primary btn-block">Registrar Movimiento ✓</button>
    </form>`
  );

  $('stockAdjForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const reason = $('saReason').value;
    let qty = Number($('saQty').value);
    if (reason === 'venta' && qty > 0) qty = -qty;
    await db.adjustProductStock(prod, qty, reason, $('saNotes').value.trim());
    closeModal();
    toast('Stock actualizado y registrado en historial ✓');
    await refreshAll();
  });
}

function openProductModal(prod = null) {
  const existingCats = [...new Set(state.products.filter((x) => x.active !== false).map((x) => x.category))].sort((a, b) => a.localeCompare(b, 'es'));
  const existingBrands = [...new Set(state.products.map((x) => x.brand).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  openModal(
    prod ? 'Editar Producto' : 'Nuevo Producto / Gift Voucher',
    `
    <form id="productForm">
      <div class="form-grid">
        <div class="form-field">
          <label>Categoría *</label>
          <input id="pfCat" list="prodCatList" class="input-control" value="${escapeHtml(prod?.category || '')}" required placeholder="Ej: Sérums, Cremas Faciales..." />
          <datalist id="prodCatList">${existingCats.map((c) => `<option value="${escapeHtml(c)}">`).join('')}</datalist>
        </div>
        <div class="form-field">
          <label>Marca</label>
          <input id="pfBrand" list="prodBrandList" class="input-control" value="${escapeHtml(prod?.brand || '')}" placeholder="Ej: Lidherma, Idraet, Alma Skin" />
          <datalist id="prodBrandList">${existingBrands.map((b) => `<option value="${escapeHtml(b)}">`).join('')}</datalist>
        </div>
      </div>
      <div class="form-field"><label>Nombre del producto *</label><input id="pfName" class="input-control" value="${escapeHtml(prod?.name || '')}" required placeholder="Ej: Sérum Vitamina C 15%" /></div>
      <div id="pfFormatPreview" style="font-size:0.79rem; color:var(--aqua-deep); margin:-0.35rem 0 0.7rem;">✨ Se ordena automáticamente: <strong id="pfFormatPreviewVal">${escapeHtml(prod?.name ? `${formatCategoryName(prod.category)} · ${formatProductName(prod.name)}` : 'Escribí para ver cómo quedará')}</strong></div>
      <div class="form-grid">
        <div class="form-field"><label>Presentación / Formato</label><input id="pfFormat" class="input-control" value="${escapeHtml(prod?.format || '')}" placeholder="Ej: 30 ml, 50 g, Caja x4" /></div>
        <div class="form-field"><label>SKU / Código de barras</label><input id="pfSku" class="input-control" value="${escapeHtml(prod?.sku || '')}" placeholder="Opcional" /></div>
      </div>
      <div class="form-field"><label>Descripción</label><textarea id="pfDesc" class="input-control" rows="2" placeholder="Si lo dejás vacío se completa automáticamente con marca y presentación">${escapeHtml(prod?.description || '')}</textarea></div>
      <div class="form-grid">
        <div class="form-field"><label>Precio venta ($ ARS) *</label><input type="number" id="pfPrice" class="input-control" value="${prod?.price ?? 0}" min="0" required /></div>
        <div class="form-field"><label>Precio anterior (tachado, opcional)</label><input type="number" id="pfCompare" class="input-control" value="${prod?.compare_price ?? ''}" min="0" /></div>
      </div>
      <div class="form-grid">
        <div class="form-field"><label>Costo unitario ($ ARS)</label><input type="number" id="pfCost" class="input-control" value="${prod?.cost_price ?? 0}" min="0" /></div>
        <div class="form-field"><label>Stock actual *</label><input type="number" id="pfStock" class="input-control" value="${prod?.stock ?? 1}" min="0" required /></div>
      </div>
      <div class="form-field"><label>Alerta de stock mínimo</label><input type="number" id="pfMinStock" class="input-control" value="${prod?.min_stock ?? 2}" min="0" /></div>
      <div class="form-field">
        <label>Foto del producto (desde celular/PC o link directo)</label>
        <div style="display:flex; align-items:center; gap:0.75rem; flex-wrap:wrap; margin-bottom:0.45rem;">
          ${prod?.image_url ? `<img id="pfImgPreview" src="${escapeHtml(prod.image_url)}" style="width:78px; height:78px; border-radius:10px; object-fit:contain; background:#fff; border:1px solid var(--aqua-border);" />` : `<img id="pfImgPreview" style="display:none; width:78px; height:78px; border-radius:10px; object-fit:contain; background:#fff; border:1px solid var(--aqua-border);" />`}
          <input type="file" id="pfFile" class="input-control" accept="image/*" style="flex:1;" />
          <button type="button" class="btn btn-ghost btn-sm" id="pfClearImg" style="${prod?.image_url ? '' : 'display:none;'}">Quitar</button>
        </div>
        <input type="url" id="pfImageUrl" class="input-control" value="${escapeHtml(prod?.image_url || '')}" placeholder="O pegá un link directo de imagen (https://...)" />
        <small style="color:var(--muted); font-size:0.76rem;">Se comprime automáticamente para que la Tienda cargue rapidísimo en celular.</small>
      </div>
      <div style="display:flex; gap:1rem; flex-wrap:wrap; margin-bottom:1rem;">
        <label><input type="checkbox" id="pfVoucher" ${prod?.is_voucher ? 'checked' : ''} /> Es Gift Voucher</label>
        <label><input type="checkbox" id="pfFeatured" ${prod?.featured ? 'checked' : ''} /> Destacar en Inicio</label>
        <label><input type="checkbox" id="pfActive" ${prod?.active !== false ? 'checked' : ''} /> Activo en tienda</label>
      </div>
      <button type="submit" class="btn btn-primary btn-block">Guardar Producto</button>
    </form>`
  );

  const updateProdPreview = () => {
    const c = formatCategoryName($('pfCat').value);
    const b = formatBrandName($('pfBrand').value);
    const n = $('pfVoucher').checked ? $('pfName').value.trim() : formatProductName($('pfName').value);
    const f = formatProductFormat($('pfFormat').value);
    $('pfFormatPreviewVal').textContent = n ? [c, b, n, f].filter(Boolean).join(' · ') : 'Escribí para ver cómo quedará';
  };
  ['pfCat', 'pfBrand', 'pfName', 'pfFormat'].forEach((id) => $(id)?.addEventListener('input', updateProdPreview));
  $('pfVoucher')?.addEventListener('change', updateProdPreview);

  $('pfFile')?.addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) {
      $('pfImgPreview').src = URL.createObjectURL(f);
      $('pfImgPreview').style.display = 'block';
      if ($('pfClearImg')) $('pfClearImg').style.display = 'inline-flex';
    }
  });
  $('pfImageUrl')?.addEventListener('input', (e) => {
    const v = e.target.value.trim();
    if (v) {
      $('pfImgPreview').src = v;
      $('pfImgPreview').style.display = 'block';
      if ($('pfClearImg')) $('pfClearImg').style.display = 'inline-flex';
    } else if (!$('pfFile')?.files?.length) {
      $('pfImgPreview').style.display = 'none';
      if ($('pfClearImg')) $('pfClearImg').style.display = 'none';
    }
  });
  $('pfClearImg')?.addEventListener('click', () => {
    $('pfImageUrl').value = '';
    if ($('pfFile')) $('pfFile').value = '';
    $('pfImgPreview').style.display = 'none';
    $('pfClearImg').style.display = 'none';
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
      brand: $('pfBrand').value.trim(),
      sku: $('pfSku').value.trim(),
      format: $('pfFormat').value.trim(),
      name: $('pfName').value.trim(),
      description: $('pfDesc').value.trim(),
      price: Number($('pfPrice').value),
      compare_price: $('pfCompare').value ? Number($('pfCompare').value) : null,
      cost_price: Number($('pfCost')?.value) || 0,
      min_stock: Number($('pfMinStock')?.value) || 2,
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
          <th>Cliente</th>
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
                <td>
                  <div style="display:flex; gap:0.35rem;">
                    <a href="${waUrl}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">💬</a>
                    <button class="btn btn-outline btn-sm" data-receipt-order="${o.id}" title="Descargar comprobante">🧾</button>
                    <button class="btn btn-gold btn-sm" data-voucher-order="${o.id}" title="Generar Gift Voucher">🎁</button>
                  </div>
                </td>
              </tr>`;
          })
          .join('')}
      </tbody>
    </table>`;
}

// ---------- COURSES & BEFORE/AFTER GALLERY ----------
function renderCoursesAndGallery() {
  const gGrid = $('adminGalleryGrid');
  if (gGrid) {
    gGrid.innerHTML = state.gallery.length
      ? state.gallery
          .map(
            (g) => `
            <div class="ba-card">
              <div class="ba-split">
                <div class="ba-slot" style="height:130px;">
                  ${g.before_image_url ? `<img src="${escapeHtml(g.before_image_url)}" />` : '<small style="color:var(--muted);">Sin foto Antes</small>'}
                  <span class="ba-label">ANTES</span>
                </div>
                <div class="ba-slot" style="height:130px;">
                  ${g.after_image_url ? `<img src="${escapeHtml(g.after_image_url)}" />` : '<small style="color:var(--aqua-deep);">Sin foto Después</small>'}
                  <span class="ba-label after">DESPUÉS</span>
                </div>
              </div>
              <div style="padding:0.9rem;">
                <span class="service-cat-tag">${escapeHtml(g.category)}</span>
                <strong style="display:block; margin-bottom:0.3rem;">${escapeHtml(g.title)}</strong>
                <div style="display:flex; gap:0.4rem; margin-top:0.6rem;">
                  <button class="btn btn-primary btn-sm" data-edit-gal="${g.id}">Subir fotos / Editar</button>
                  <button class="btn btn-outline btn-sm" data-del-gal="${g.id}" style="color:var(--danger);">🗑</button>
                </div>
              </div>
            </div>`
          )
          .join('')
      : '<p style="color:var(--muted);">No hay casos Antes/Después cargados aún.</p>';
  }

  const cGrid = $('adminCoursesGrid');
  if (cGrid) {
    cGrid.innerHTML = state.courses.length
      ? state.courses
          .map(
            (c) => `
            <div class="card">
              <span class="service-cat-tag">🎓 ${escapeHtml(c.modality)}</span>
              <h4 style="margin:0.2rem 0; color:var(--aqua-ink);">${escapeHtml(c.title)}</h4>
              <p style="font-size:0.84rem; color:var(--muted); margin:0 0 0.6rem;">${escapeHtml(c.description || '')}</p>
              <div style="font-size:0.85rem; margin-bottom:0.8rem;"><strong>${formatARS(c.price)}</strong> · ${escapeHtml(c.duration_text)} · ${escapeHtml(c.next_date)}</div>
              <div style="display:flex; gap:0.4rem;">
                <button class="btn btn-outline btn-sm" data-edit-course="${c.id}">Editar</button>
                <button class="btn btn-outline btn-sm" data-del-course="${c.id}" style="color:var(--danger);">🗑</button>
              </div>
            </div>`
          )
          .join('')
      : '<p style="color:var(--muted);">No hay cursos cargados aún.</p>';
  }
}

function openGalleryModal(item = null) {
  openModal(
    item ? 'Editar Antes y Después' : 'Nuevo Caso Antes y Después',
    `
    <form id="galleryForm">
      <div class="form-grid">
        <div class="form-field"><label>Título *</label><input id="gfTitle" class="input-control" value="${escapeHtml(item?.title || '')}" required placeholder="Ej: Lifting HIFU 25D" /></div>
        <div class="form-field"><label>Categoría</label><input id="gfCat" class="input-control" value="${escapeHtml(item?.category || 'Tratamientos Faciales')}" /></div>
      </div>
      <div class="form-field"><label>Descripción del resultado</label><textarea id="gfDesc" class="input-control" rows="2">${escapeHtml(item?.description || '')}</textarea></div>
      <div class="form-grid">
        <div class="form-field">
          <label>📷 Foto ANTES</label>
          <input type="file" id="gfBeforeFile" class="input-control" accept="image/*" />
          <input type="hidden" id="gfBeforeUrl" value="${escapeHtml(item?.before_image_url || '')}" />
        </div>
        <div class="form-field">
          <label>✨ Foto DESPUÉS</label>
          <input type="file" id="gfAfterFile" class="input-control" accept="image/*" />
          <input type="hidden" id="gfAfterUrl" value="${escapeHtml(item?.after_image_url || '')}" />
        </div>
      </div>
      <button type="submit" class="btn btn-primary btn-block">Guardar Caso ✓</button>
    </form>`
  );

  $('galleryForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    let bUrl = $('gfBeforeUrl').value;
    let aUrl = $('gfAfterUrl').value;
    if ($('gfBeforeFile').files[0]) bUrl = await db.uploadImage($('gfBeforeFile').files[0], 'gallery');
    if ($('gfAfterFile').files[0]) aUrl = await db.uploadImage($('gfAfterFile').files[0], 'gallery');
    await db.saveGalleryItem({
      id: item?.id,
      title: $('gfTitle').value.trim(),
      category: $('gfCat').value.trim(),
      description: $('gfDesc').value.trim(),
      before_image_url: bUrl,
      after_image_url: aUrl,
      featured: true,
      active: true
    });
    closeModal();
    toast('Caso Antes/Después guardado ✓');
    await refreshAll();
  });
}

function openCourseModal(course = null) {
  openModal(
    course ? 'Editar Curso / Taller' : 'Nuevo Curso / Taller',
    `
    <form id="courseForm">
      <div class="form-field"><label>Título del curso *</label><input id="crsTitle" class="input-control" value="${escapeHtml(course?.title || '')}" required /></div>
      <div class="form-field"><label>Subtítulo</label><input id="crsSub" class="input-control" value="${escapeHtml(course?.subtitle || '')}" /></div>
      <div class="form-field"><label>Descripción / Temario</label><textarea id="crsDesc" class="input-control" rows="3">${escapeHtml(course?.description || '')}</textarea></div>
      <div class="form-grid">
        <div class="form-field"><label>Precio ($ ARS)</label><input type="number" id="crsPrice" class="input-control" value="${course?.price ?? 0}" min="0" /></div>
        <div class="form-field"><label>Duración</label><input id="crsDur" class="input-control" value="${escapeHtml(course?.duration_text || '')}" placeholder="Ej: 2 horas intensivas" /></div>
      </div>
      <div class="form-grid">
        <div class="form-field"><label>Modalidad / Lugar</label><input id="crsMod" class="input-control" value="${escapeHtml(course?.modality || 'Presencial · Sarmiento 407')}" /></div>
        <div class="form-field"><label>Próxima fecha</label><input id="crsDate" class="input-control" value="${escapeHtml(course?.next_date || 'Inscripciones abiertas')}" /></div>
      </div>
      <div class="form-field">
        <label>Foto de portada del curso (opcional)</label>
        <input type="file" id="crsFile" class="input-control" accept="image/*" />
        <input type="hidden" id="crsImgUrl" value="${escapeHtml(course?.image_url || '')}" />
      </div>
      <button type="submit" class="btn btn-primary btn-block">Guardar Curso ✓</button>
    </form>`
  );

  $('courseForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    let img = $('crsImgUrl').value;
    if ($('crsFile').files[0]) img = await db.uploadImage($('crsFile').files[0], 'courses');
    await db.saveCourse({
      id: course?.id,
      title: $('crsTitle').value.trim(),
      subtitle: $('crsSub').value.trim(),
      description: $('crsDesc').value.trim(),
      price: Number($('crsPrice').value),
      duration_text: $('crsDur').value.trim(),
      modality: $('crsMod').value.trim(),
      next_date: $('crsDate').value.trim(),
      image_url: img,
      featured: true,
      active: true
    });
    closeModal();
    toast('Curso guardado ✓');
    await refreshAll();
  });
}

// ---------- COUPONS ----------
function renderCoupons() {
  const wrap = $('couponsTableWrap');
  if (!wrap) return;
  wrap.innerHTML = state.coupons.length
    ? `<table class="data-table">
        <thead><tr><th>Código</th><th>Descuento</th><th>Aplica a</th><th>Usos</th><th>Vencimiento</th><th>Estado</th><th>Acciones</th></tr></thead>
        <tbody>
          ${state.coupons
            .map(
              (c) => `
              <tr>
                <td><strong style="color:var(--aqua-ink); letter-spacing:0.05em;">${escapeHtml(c.code)}</strong><br/><small style="color:var(--muted);">${escapeHtml(c.description || '')}</small></td>
                <td><strong>${c.discount_percent}% OFF</strong></td>
                <td>${c.applies_to === 'all' ? 'Turnos y Tienda' : c.applies_to === 'turnos' ? 'Solo Turnos' : 'Solo Tienda'}</td>
                <td><strong>${c.used_count || 0}</strong>${c.max_uses ? ` / ${c.max_uses}` : ''}</td>
                <td>${escapeHtml(c.expires_at || 'Sin vencimiento')}</td>
                <td><span class="status-badge ${c.active ? 'status-pagado' : 'status-cancelado'}">${c.active ? 'Activo' : 'Pausado'}</span></td>
                <td>
                  <div style="display:flex; gap:0.35rem;">
                    <button class="btn btn-outline btn-sm" data-toggle-coupon="${c.id}">${c.active ? 'Pausar' : 'Activar'}</button>
                    <button class="btn btn-outline btn-sm" data-del-coupon="${c.id}" style="color:var(--danger);">🗑</button>
                  </div>
                </td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>`
    : '<div style="padding:1.5rem; color:var(--muted);">Aún no creaste cupones de descuento.</div>';
}

function openCouponModal() {
  openModal(
    'Crear Cupón de Descuento',
    `
    <form id="couponForm">
      <div class="form-grid">
        <div class="form-field"><label>Código *</label><input id="cpCode" class="input-control" required placeholder="Ej: VERANO15" style="text-transform:uppercase;" /></div>
        <div class="form-field"><label>% de Descuento *</label><input type="number" id="cpPct" class="input-control" value="10" min="1" max="100" required /></div>
      </div>
      <div class="form-field"><label>Descripción interna</label><input id="cpDesc" class="input-control" placeholder="Ej: Promo historias de Instagram" /></div>
      <div class="form-grid">
        <div class="form-field"><label>Aplica a</label>
          <select id="cpScope" class="input-control">
            <option value="all">Turnos y Tienda</option>
            <option value="turnos">Solo Turnos</option>
            <option value="tienda">Solo Tienda</option>
          </select>
        </div>
        <div class="form-field"><label>Límite de usos (opcional)</label><input type="number" id="cpMax" class="input-control" min="1" placeholder="Ilimitado" /></div>
      </div>
      <div class="form-field"><label>Fecha de vencimiento (opcional)</label><input type="date" id="cpExp" class="input-control" /></div>
      <button type="submit" class="btn btn-primary btn-block">Crear Cupón ✓</button>
    </form>`
  );

  $('couponForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await db.saveCoupon({
      code: $('cpCode').value.trim().toUpperCase(),
      description: $('cpDesc').value.trim(),
      discount_percent: Number($('cpPct').value),
      applies_to: $('cpScope').value,
      max_uses: $('cpMax').value ? Number($('cpMax').value) : null,
      expires_at: $('cpExp').value || null,
      active: true
    });
    closeModal();
    toast('Cupón creado ✓');
    await refreshAll();
  });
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
      <div class="form-field"><label>% Comisión por turno (para liquidación en Caja)</label><input type="number" id="prComm" class="input-control" value="${prof?.commission_percent ?? 30}" min="0" max="100" /></div>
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
      commission_percent: Number($('prComm')?.value ?? 30),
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
    'Agregar Reseña de Cliente',
    `
    <form id="reviewForm">
      <div class="form-grid">
        <div class="form-field"><label>Nombre del cliente *</label><input id="rvAutor" class="input-control" required placeholder="Ej: Sofía" /></div>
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
  if ($('setBookingPolicy')) $('setBookingPolicy').value = s.booking_policy || '';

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

  $('openAdminMenuBtn')?.addEventListener('click', () => {
    $('adminSidebar')?.classList.add('open');
    $('adminDrawerBackdrop')?.classList.add('open');
  });
  $('closeAdminMenuBtn')?.addEventListener('click', closeAdminDrawer);
  $('adminDrawerBackdrop')?.addEventListener('click', closeAdminDrawer);

  $('closeAdminModal').addEventListener('click', closeModal);
  $('adminModal').addEventListener('click', (e) => {
    if (e.target === $('adminModal')) closeModal();
  });

  $('quickNewApptBtn').addEventListener('click', openManualApptModal);
  $('openVoucherGenBtn')?.addEventListener('click', () => openVoucherGeneratorModal());
  $('addManualApptBtn').addEventListener('click', openManualApptModal);
  $('logSupplyBtn')?.addEventListener('click', openLogSupplyModal);
  $('addStaffUserBtn')?.addEventListener('click', () => openStaffUserModal());
  $('addChecklistTaskBtn')?.addEventListener('click', openAddChecklistTaskModal);
  $('addBlockBtn')?.addEventListener('click', openBlockModal);
  $('addExpenseBtn')?.addEventListener('click', openExpenseModal);
  $('viewCalendarBtn')?.addEventListener('click', () => {
    state.apptViewMode = 'calendar';
    renderAppointments();
  });
  $('viewListBtn')?.addEventListener('click', () => {
    state.apptViewMode = 'list';
    renderAppointments();
  });
  $('addServiceBtn').addEventListener('click', () => openServiceModal());
  $('openBulkPriceBtn').addEventListener('click', openBulkPriceModal);
  $('addEquipmentBtn')?.addEventListener('click', () => openEquipmentModal());
  $('addProductBtn').addEventListener('click', () => openProductModal());
  $('adminProductSearchInput')?.addEventListener('input', (e) => {
    state.productSearch = e.target.value;
    state.productPage = 1;
    renderProducts();
  });
  $('adminProductCatFilter')?.addEventListener('change', (e) => {
    state.productCat = e.target.value;
    state.productPage = 1;
    renderProducts();
  });
  $('adminProductStockFilter')?.addEventListener('change', (e) => {
    state.productStockFilter = e.target.value;
    state.productPage = 1;
    renderProducts();
  });

  // Subida rápida de foto en 1 clic desde la tabla de productos
  let quickPhotoProdId = null;
  $('quickProdPhotoInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !quickPhotoProdId) return;
    const targetId = quickPhotoProdId;
    quickPhotoProdId = null;
    try {
      toast('Subiendo y optimizando foto... 📷');
      const publicUrl = await db.uploadImage(file, 'products');
      await db.updateProductImage(targetId, publicUrl);
      const localProd = state.products.find((x) => x.id === targetId);
      if (localProd) localProd.image_url = publicUrl;
      renderProducts();
      toast('¡Foto guardada! Ya la ven tus clientes en la Tienda ✓');
    } catch (err) {
      toast('Error al subir foto: ' + err.message);
    }
  });
  window.__triggerQuickProdPhoto = (prodId) => {
    quickPhotoProdId = prodId;
    $('quickProdPhotoInput')?.click();
  };
  $('addProfBtn').addEventListener('click', () => openProfModal());
  $('addClientBtn')?.addEventListener('click', () => openClientFormModal());
  $('addPackGlobalBtn')?.addEventListener('click', () => openNewPackModal());
  $('addGalleryBtn')?.addEventListener('click', () => openGalleryModal());
  $('addCourseBtn')?.addEventListener('click', () => openCourseModal());
  $('addCouponBtn')?.addEventListener('click', openCouponModal);
  $('filterTomorrowApptsBtn')?.addEventListener('click', () => {
    state.apptDate = getTomorrowISO();
    $('apptFilterDate').value = state.apptDate;
    renderAppointments();
  });
  $('clientSearchInput')?.addEventListener('input', (e) => {
    state.clientSearch = e.target.value;
    state.clientPage = 1;
    renderClientsAndPacks();
  });
  $('statsPeriodSelect')?.addEventListener('change', (e) => {
    state.statsPeriod = e.target.value;
    renderStats();
  });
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
    if (e.target.closest('#btnClockIn')) {
      await db.clockIn(state.staffProfile.email, state.staffProfile.full_name);
      toast('🟢 Entrada registrada con éxito');
      await refreshAll();
      return;
    }
    const clockOutBtn = e.target.closest('#btnClockOut');
    if (clockOutBtn) {
      const entry = state.timeClock.find((c) => c.id === clockOutBtn.dataset.clockId);
      if (entry) {
        await db.clockOut(entry);
        toast('🔴 Salida registrada. ¡Buen descanso!');
        await refreshAll();
      }
      return;
    }
    const editStaff = e.target.closest('[data-edit-staff]');
    if (editStaff) {
      const u = state.staffUsers.find((x) => x.id === editStaff.dataset.editStaff);
      if (u) openStaffUserModal(u);
      return;
    }
    const delStaff = e.target.closest('[data-del-staff]');
    if (delStaff) {
      if (confirm('¿Quitar este usuario de la lista de roles?')) {
        await db.deleteStaffUser(delStaff.dataset.delStaff);
        toast('Usuario eliminado');
        await refreshAll();
      }
      return;
    }
    const delSup = e.target.closest('[data-del-sup]');
    if (delSup) {
      if (confirm('¿Eliminar este registro de insumo?')) {
        await db.deleteCabinSupply(delSup.dataset.delSup);
        toast('Registro eliminado');
        await refreshAll();
      }
      return;
    }
    const delChkTpl = e.target.closest('[data-del-chk-tpl]');
    if (delChkTpl) {
      if (confirm('¿Eliminar esta tarea del checklist diario?')) {
        await db.deleteChecklistTemplate(delChkTpl.dataset.delChkTpl);
        toast('Tarea eliminada');
        await refreshAll();
      }
      return;
    }
    const postcare = e.target.closest('[data-postcare-appt]');
    if (postcare) {
      const a = state.appointments.find((x) => x.id === postcare.dataset.postcareAppt);
      if (a) openPostCareModal(a);
      return;
    }
    const recAppt = e.target.closest('[data-receipt-appt]');
    if (recAppt) {
      const a = state.appointments.find((x) => x.id === recAppt.dataset.receiptAppt);
      if (a) {
        await generateReceiptPNG({
          code: a.code,
          date: `${a.appointment_date} ${a.start_time} hs`,
          clientName: a.client_name,
          clientPhone: a.client_phone,
          subtitle: `Profesional: ${a.professional_name}`,
          lines: (a.services_json || []).map((s) => ({ label: s.name, amount: s.price })),
          total: a.total_price,
          paymentMethod: a.payment_method,
          paymentStatus: a.payment_status,
          settings: state.settings
        });
        toast('Comprobante descargado 🧾');
      }
      return;
    }
    const recOrder = e.target.closest('[data-receipt-order]');
    if (recOrder) {
      const o = state.orders.find((x) => x.id === recOrder.dataset.receiptOrder);
      if (o) {
        await generateReceiptPNG({
          code: o.code,
          date: String(o.created_at || '').slice(0, 10),
          clientName: o.client_name,
          clientPhone: o.client_phone,
          subtitle: `Entrega: ${o.delivery_method}`,
          lines: (o.items_json || []).map((i) => ({ label: `${i.qty}x ${i.name}`, amount: i.price * i.qty })),
          total: o.total_price,
          paymentMethod: o.payment_method,
          paymentStatus: o.payment_status,
          settings: state.settings
        });
        toast('Comprobante de pedido descargado 🧾');
      }
      return;
    }
    const vchOrder = e.target.closest('[data-voucher-order]');
    if (vchOrder) {
      const o = state.orders.find((x) => x.id === vchOrder.dataset.voucherOrder);
      if (o) {
        openVoucherGeneratorModal({
          recipient: o.notes || o.client_name,
          sender: o.client_name,
          giftText: (o.items_json || []).map((i) => i.name).join(' + '),
          code: o.code
        });
      }
      return;
    }
    const delBlock = e.target.closest('[data-del-block]');
    if (delBlock) {
      await db.deleteScheduleBlock(delBlock.dataset.delBlock);
      toast('Bloqueo eliminado');
      await refreshAll();
      return;
    }
    const delExp = e.target.closest('[data-del-exp]');
    if (delExp) {
      if (confirm('¿Eliminar este gasto?')) {
        await db.deleteExpense(delExp.dataset.delExp);
        toast('Gasto eliminado');
        await refreshAll();
      }
      return;
    }
    const delProg = e.target.closest('[data-del-progress]');
    if (delProg) {
      if (confirm('¿Eliminar este registro de evolución?')) {
        await db.deleteClientProgress(delProg.dataset.delProgress);
        toast('Evolución eliminada');
        await openClientDetailModal(delProg.dataset.clientId);
      }
      return;
    }
    const cliPageBtn = e.target.closest('[data-client-page]');
    if (cliPageBtn && !cliPageBtn.disabled) {
      state.clientPage = Number(cliPageBtn.dataset.clientPage) || 1;
      renderClientsAndPacks();
      $('clientsTableWrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const viewCli = e.target.closest('[data-view-client]');
    if (viewCli) {
      openClientDetailModal(viewCli.dataset.viewClient);
      return;
    }
    const editCli = e.target.closest('[data-edit-client]');
    if (editCli) {
      const c = state.clients.find((x) => x.id === editCli.dataset.editClient);
      if (c) openClientFormModal(c);
      return;
    }
    const packInc = e.target.closest('[data-pack-inc]');
    if (packInc) {
      const pk = state.packs.find((x) => x.id === packInc.dataset.packInc);
      if (pk) {
        await db.saveClientPack({ ...pk, used_sessions: Number(pk.used_sessions) + 1 });
        toast(`Sesión registrada (${pk.used_sessions + 1}/${pk.total_sessions}) ✓`);
        closeModal();
        await refreshAll();
      }
      return;
    }
    const packDec = e.target.closest('[data-pack-dec]');
    if (packDec) {
      const pk = state.packs.find((x) => x.id === packDec.dataset.packDec);
      if (pk) {
        await db.saveClientPack({ ...pk, used_sessions: Math.max(0, Number(pk.used_sessions) - 1) });
        toast('Sesión descontada');
        await refreshAll();
      }
      return;
    }
    const delPack = e.target.closest('[data-del-pack]');
    if (delPack) {
      if (confirm('¿Eliminar este pack?')) {
        await db.deleteClientPack(delPack.dataset.delPack);
        toast('Pack eliminado');
        await refreshAll();
      }
      return;
    }
    const stockProd = e.target.closest('[data-stock-prod]');
    if (stockProd) {
      const p = state.products.find((x) => x.id === stockProd.dataset.stockProd);
      if (p) openStockAdjustModal(p);
      return;
    }
    const editGal = e.target.closest('[data-edit-gal]');
    if (editGal) {
      const g = state.gallery.find((x) => x.id === editGal.dataset.editGal);
      if (g) openGalleryModal(g);
      return;
    }
    const delGal = e.target.closest('[data-del-gal]');
    if (delGal) {
      if (confirm('¿Eliminar este caso Antes/Después?')) {
        await db.deleteGalleryItem(delGal.dataset.delGal);
        toast('Caso eliminado');
        await refreshAll();
      }
      return;
    }
    const editCourse = e.target.closest('[data-edit-course]');
    if (editCourse) {
      const c = state.courses.find((x) => x.id === editCourse.dataset.editCourse);
      if (c) openCourseModal(c);
      return;
    }
    const delCourse = e.target.closest('[data-del-course]');
    if (delCourse) {
      if (confirm('¿Eliminar este curso?')) {
        await db.deleteCourse(delCourse.dataset.delCourse);
        toast('Curso eliminado');
        await refreshAll();
      }
      return;
    }
    const toggleCoupon = e.target.closest('[data-toggle-coupon]');
    if (toggleCoupon) {
      const cp = state.coupons.find((x) => x.id === toggleCoupon.dataset.toggleCoupon);
      if (cp) {
        await db.saveCoupon({ ...cp, active: !cp.active });
        toast(cp.active ? 'Cupón pausado' : 'Cupón activado');
        await refreshAll();
      }
      return;
    }
    const delCoupon = e.target.closest('[data-del-coupon]');
    if (delCoupon) {
      if (confirm('¿Eliminar este cupón?')) {
        await db.deleteCoupon(delCoupon.dataset.delCoupon);
        toast('Cupón eliminado');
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
    const quickPhotoBtn = e.target.closest('[data-quick-photo]');
    if (quickPhotoBtn) {
      window.__triggerQuickProdPhoto?.(quickPhotoBtn.dataset.quickPhoto);
      return;
    }
    const prodPageBtn = e.target.closest('[data-prod-page]');
    if (prodPageBtn && !prodPageBtn.disabled) {
      state.productPage = Number(prodPageBtn.dataset.prodPage) || 1;
      renderProducts();
      $('productsTableWrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    const chk = e.target.closest('[data-toggle-chk]');
    if (chk) {
      const tpl = state.checklistTemplates.find((t) => t.id === chk.dataset.toggleChk);
      const todayISO = new Date().toISOString().slice(0, 10);
      const existing = state.checklistLogs.find((l) => l.template_id === tpl?.id);
      if (tpl) {
        await db.toggleChecklistTask(tpl, todayISO, state.staffProfile.full_name, state.staffProfile.email, existing);
        toast(existing ? 'Tarea desmarcada' : '✅ Tarea registrada en el checklist');
        await refreshAll();
      }
      return;
    }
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
      deposit_percent: Number($('setDepositPct').value) || 30,
      booking_policy: $('setBookingPolicy')?.value.trim() || ''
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
