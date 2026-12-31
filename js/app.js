// ============================================================================
// Alma Estética — Lógica Principal de Clientes (Inicio, Turnos, Tienda, Carrito)
// ============================================================================

import { db } from './db.js';
import {
  formatARS,
  formatDuration,
  generateCode,
  cleanWhatsAppUrl,
  normalizeSearchText,
  formatPersonName,
  formatFullNameInput,
  normalizeArPhone
} from './config.js';
import { SEED_REVIEWS } from './data-seed.js';

const state = {
  view: 'inicio',
  settings: {},
  professionals: [],
  services: [],
  products: [],
  equipment: [],
  courses: [],
  gallery: [],
  appointments: [],
  // Equipment state
  equipmentCategory: 'ALL',
  selectedEquipmentSlug: null,
  // Booking state
  bookingStep: 1,
  serviceCategory: 'ALL',
  serviceSearch: '',
  selectedServices: [],
  selectedProfessionalId: 'ANY',
  selectedDate: '',
  selectedTime: '',
  bookingPayment: 'transferencia',
  bookingCoupon: null,
  // Store state
  productCategory: 'ALL',
  productSearch: '',
  productInStockOnly: false,
  storeVisibleLimit: 24,
  cart: JSON.parse(localStorage.getItem('alma_cart') || '[]'),
  checkoutPayment: 'transferencia',
  checkoutDelivery: 'retiro',
  storeCoupon: null
};

// ---------- Helpers ----------
function $(id) {
  return document.getElementById(id);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toast(msg) {
  const box = $('toastContainer');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function saveCart() {
  localStorage.setItem('alma_cart', JSON.stringify(state.cart));
  updateCartBadges();
}

function updateCartBadges() {
  const totalQty = state.cart.reduce((acc, item) => acc + item.qty, 0);
  $('cartBadge').textContent = totalQty;
  const sc = $('storeCartCount');
  if (sc) sc.textContent = totalQty;
}

function parseMinutes(hhmm) {
  const [h, m] = String(hhmm || '08:00').split(':').map(Number);
  return h * 60 + (m || 0);
}

function minutesToHHMM(totalMin) {
  const h = String(Math.floor(totalMin / 60)).padStart(2, '0');
  const m = String(totalMin % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function getNextWorkingDateISO() {
  const d = new Date();
  for (let i = 0; i < 14; i++) {
    const candidate = new Date(d);
    candidate.setDate(d.getDate() + i);
    if (candidate.getDay() !== 0) {
      return candidate.toISOString().slice(0, 10);
    }
  }
  return d.toISOString().slice(0, 10);
}

function formatDateNice(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });
}

window.copyText = (text, label) => {
  navigator.clipboard?.writeText(text);
  toast(`${label} copiado: ${text}`);
};

// ---------- Navigation ----------
function setView(viewName) {
  state.view = viewName;
  document.querySelectorAll('.view-panel').forEach((p) => p.classList.remove('active'));
  const target = $(`view-${viewName}`);
  if (target) target.classList.add('active');

  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.nav === viewName);
  });

  updateFloatingBookingBar();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

// ---------- Render Settings & Home ----------
function applySettingsUI() {
  const s = state.settings;
  $('headerBusinessName').textContent = s.business_name || 'Alma Estética';
  $('headerSlogan').textContent = s.slogan || 'Salud y Bienestar';
  $('heroHours').textContent = `Lun–Vie ${s.hours_weekdays} · Sáb ${s.hours_saturday}`;
  $('heroServiceCount').textContent = state.services.length;
  $('allServicesBtnCount').textContent = state.services.length;

  const logoSrc = s.logo_url || './assets/logo.jpg';
  if ($('headerLogoImg')) $('headerLogoImg').src = logoSrc;
  if ($('heroFloatLogo')) $('heroFloatLogo').src = logoSrc;
  if ($('heroPhotoImg')) $('heroPhotoImg').src = s.hero_image_url || './assets/hero-spa.jpg';
  if (s.hero_badge && $('heroBadge')) $('heroBadge').textContent = s.hero_badge;
  if (s.hero_title && $('heroTitle')) $('heroTitle').textContent = s.hero_title;
  if (s.hero_subtitle && $('heroSubtitle')) $('heroSubtitle').textContent = s.hero_subtitle;

  $('contactAddress').textContent = s.address;
  $('contactPhone').textContent = `+${s.whatsapp}`;
  $('contactInstagram').textContent = s.instagram;
  if (s.instagram_url) $('contactInstagram').href = s.instagram_url;
  if (s.mercadolibre_url && $('mlStoreLink')) $('mlStoreLink').href = s.mercadolibre_url;
  $('contactWeekdays').textContent = s.hours_weekdays;
  $('contactSaturday').textContent = s.hours_saturday;
  $('contactAboutText').textContent =
    s.about_text ||
    'En Alma Estética nos especializamos en tratamientos innovadores y efectivos para resaltar tu belleza natural y cuidar tu bienestar: Head Spa Coreano, HIFU 25D, Morpheus 8, Vela Slim, Maderoterapia, Depilación Láser y Dermatocosmiatría.';

  const waLink = cleanWhatsAppUrl(s.whatsapp, '¡Hola Alma Estética! Quería hacer una consulta 😊');
  $('waFloatBtn').href = waLink;
  $('contactWhatsAppBtn').href = waLink;

  const dot = $('cloudIndicator');
  if (db.isCloud()) {
    dot.className = 'cloud-dot online';
    dot.title = 'Conectado a Supabase (Nube)';
  } else {
    dot.className = 'cloud-dot local';
    dot.title = 'Modo Local (Listo para conectar Supabase en Admin)';
  }
}

function getEquipmentImage(eq) {
  if (eq.image_url) return eq.image_url;
  const slug = String(eq.slug || '').toLowerCase();
  if (slug.includes('spa')) return './assets/eq-head-spa.jpg';
  if (slug.includes('hifu') || slug.includes('morpheus') || slug.includes('crio')) return './assets/eq-facial.jpg';
  return './assets/eq-corporal.jpg';
}

function renderEquipmentCardHtml(eq) {
  const img = getEquipmentImage(eq);
  return `
    <article class="equip-card">
      <div class="equip-media">
        <img src="${escapeHtml(img)}" alt="${escapeHtml(eq.name)}" loading="lazy" onerror="this.src='./assets/logo.jpg'" />
        <span class="pill-badge">${escapeHtml(eq.category)}</span>
      </div>
      <div class="equip-body">
        <h3>${escapeHtml(eq.name)}</h3>
        <p class="equip-tagline">${escapeHtml(eq.tagline)}</p>
        <p class="equip-summary">${escapeHtml(eq.summary)}</p>
        <div style="display:flex; gap:0.5rem; margin-top:auto;">
          <button class="btn btn-primary btn-sm btn-block" data-open-equipment="${escapeHtml(eq.slug)}">Conocer funciones →</button>
        </div>
      </div>
    </article>`;
}

function renderEquipmentCatalog() {
  const homeGrid = $('homeEquipmentGrid');
  if (homeGrid) {
    const featuredEq = state.equipment.filter((e) => e.featured !== false).slice(0, 4);
    homeGrid.innerHTML = featuredEq.map(renderEquipmentCardHtml).join('');
  }

  const pills = $('equipmentCategoryPills');
  const grid = $('equipmentCatalogGrid');
  if (!pills || !grid) return;

  const cats = [...new Set(state.equipment.map((e) => e.category))];
  pills.innerHTML = [
    `<button class="cat-pill ${state.equipmentCategory === 'ALL' ? 'active' : ''}" data-eq-cat="ALL">Todos los equipos (${state.equipment.length})</button>`,
    ...cats.map(
      (c) =>
        `<button class="cat-pill ${state.equipmentCategory === c ? 'active' : ''}" data-eq-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`
    )
  ].join('');

  const filtered =
    state.equipmentCategory === 'ALL'
      ? state.equipment
      : state.equipment.filter((e) => e.category === state.equipmentCategory);

  grid.innerHTML = filtered.length
    ? filtered.map(renderEquipmentCardHtml).join('')
    : '<div class="card" style="grid-column:1/-1; text-align:center; color:var(--muted);">No hay equipos cargados en esta categoría.</div>';
}

function openEquipmentDetail(slug) {
  const eq = state.equipment.find((e) => e.slug === slug);
  if (!eq) return;
  state.selectedEquipmentSlug = slug;

  const img = getEquipmentImage(eq);
  const benefits = Array.isArray(eq.benefits_json) ? eq.benefits_json : [];
  const zones = Array.isArray(eq.zones_json) ? eq.zones_json : [];

  // Match real services from Supabase catalog (accent-insensitive)
  const q = normalizeSearchText(eq.related_service_query || eq.name || '');
  const relatedServices = q
    ? state.services.filter(
        (s) => normalizeSearchText(s.name).includes(q) || normalizeSearchText(s.category).includes(q)
      )
    : [];

  // Build video/Instagram embed block if video_url provided
  let mediaHtml = `<img src="${escapeHtml(img)}" alt="${escapeHtml(eq.name)}" onerror="this.src='./assets/logo.jpg'" />`;
  let videoActionHtml = '';
  if (eq.video_url) {
    if (eq.video_url.includes('instagram.com')) {
      videoActionHtml = `<a href="${escapeHtml(eq.video_url)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">▶ Ver video real en Instagram ↗</a>`;
    } else if (eq.video_url.endsWith('.mp4') || eq.video_url.endsWith('.webm')) {
      mediaHtml = `<video src="${escapeHtml(eq.video_url)}" controls playsinline poster="${escapeHtml(img)}"></video>`;
    } else {
      videoActionHtml = `<a href="${escapeHtml(eq.video_url)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">▶ Ver video demostrativo ↗</a>`;
    }
  }

  const waConsult = cleanWhatsAppUrl(
    state.settings.whatsapp,
    `¡Hola Alma Estética! Quería consultar por el equipo ${eq.name} ✨`
  );

  $('equipmentDetailContainer').innerHTML = `
    <div class="equip-detail-hero">
      <div>
        <span class="eyebrow">${escapeHtml(eq.category)}</span>
        <h1 style="font-family:var(--font-display); font-size:clamp(2.2rem,4vw,3.3rem); margin:0 0 0.45rem; color:var(--aqua-ink); line-height:1.05;">${escapeHtml(eq.name)}</h1>
        <p style="font-size:1.05rem; font-weight:600; color:var(--aqua-mid); margin:0 0 1rem;">${escapeHtml(eq.tagline)}</p>
        <p style="color:var(--muted); margin:0 0 1.25rem;">${escapeHtml(eq.summary)}</p>
        ${eq.session_info ? `<div style="background:rgba(255,255,255,0.85); border:1px solid var(--aqua-border); padding:0.75rem 1rem; border-radius:var(--radius-sm); font-size:0.88rem; margin-bottom:1.25rem;"><strong>⏱ Protocolo y sesiones:</strong> ${escapeHtml(eq.session_info)}</div>` : ''}
        <div style="display:flex; gap:0.7rem; flex-wrap:wrap;">
          ${relatedServices.length ? `<a href="#equipo-tratamientos" class="btn btn-primary btn-sm">📅 Ver tratamientos y reservar (${relatedServices.length})</a>` : `<button class="btn btn-primary btn-sm" data-nav="turnos">📅 Reservar turno</button>`}
          <a href="${waConsult}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">💬 Consultar por WhatsApp</a>
          ${videoActionHtml}
        </div>
      </div>
      <div class="equip-detail-media">${mediaHtml}</div>
    </div>

    <div class="grid-2" style="margin-bottom:2rem; align-items:start;">
      <div class="card">
        <span class="section-kicker">Explicación profesional</span>
        <h3 style="font-family:var(--font-display); font-size:1.8rem; margin:0 0 0.75rem; color:var(--aqua-ink);">¿Cómo funciona ${escapeHtml(eq.name)}?</h3>
        <p style="color:var(--muted); margin:0 0 1.25rem;">${escapeHtml(eq.how_it_works || eq.summary)}</p>
        ${
          zones.length
            ? `<h4 style="margin:0 0 0.65rem; color:var(--aqua-deep);">Zonas de aplicación</h4>
               <div class="zone-chips">${zones.map((z) => `<span class="zone-chip">✨ ${escapeHtml(z)}</span>`).join('')}</div>`
            : ''
        }
      </div>

      <div class="card">
        <span class="section-kicker">Resultados visibles</span>
        <h3 style="font-family:var(--font-display); font-size:1.8rem; margin:0 0 0.75rem; color:var(--aqua-ink);">Beneficios principales</h3>
        <ul class="benefit-list">
          ${benefits.map((b) => `<li><span class="benefit-check">✓</span><span>${escapeHtml(b)}</span></li>`).join('')}
        </ul>
      </div>
    </div>

    <div id="equipo-tratamientos" class="card" style="background:var(--aqua-mist);">
      <div class="section-header" style="margin-bottom:1.25rem;">
        <div>
          <span class="section-kicker">Turnero online directo</span>
          <h3 style="font-family:var(--font-display); font-size:2rem; margin:0; color:var(--aqua-ink);">Tratamientos con ${escapeHtml(eq.name)}</h3>
          <p>Precios actualizados directo desde nuestra agenda online.</p>
        </div>
      </div>
      ${
        relatedServices.length
          ? `<div class="service-list">
              ${relatedServices
                .map(
                  (s) => `
                  <div class="service-card">
                    <div>
                      <span class="service-cat-tag">${escapeHtml(s.category)}</span>
                      <h4 class="service-name">${escapeHtml(s.name)}</h4>
                      <div class="service-meta">
                        <span>⏱ ${formatDuration(s.duration_min)}</span>
                        ${s.sessions > 1 ? `<span>· ${s.sessions} sesiones</span>` : ''}
                        <span class="service-price">${formatARS(s.price)}</span>
                      </div>
                    </div>
                    <button class="btn btn-primary btn-sm" data-quick-book="${s.id}">Reservar →</button>
                  </div>`
                )
                .join('')}
            </div>`
          : `<p style="color:var(--muted);">Consultanos por WhatsApp o explorá el turnero completo para agendar tu evaluación personalizada.</p>`
      }
    </div>
  `;

  setView('equipo-detalle');
}

function renderGalleryCardHtml(g) {
  return `
    <article class="ba-card">
      <div class="ba-split">
        <div class="ba-slot">
          ${
            g.before_image_url
              ? `<img src="${escapeHtml(g.before_image_url)}" alt="Antes - ${escapeHtml(g.title)}" loading="lazy" />`
              : `<div style="text-align:center; padding:1rem; color:var(--muted);"><span style="font-size:1.7rem; display:block;">📷</span><small>Foto Antes<br/>(Subir en Admin)</small></div>`
          }
          <span class="ba-label">ANTES</span>
        </div>
        <div class="ba-slot">
          ${
            g.after_image_url
              ? `<img src="${escapeHtml(g.after_image_url)}" alt="Después - ${escapeHtml(g.title)}" loading="lazy" />`
              : `<div style="text-align:center; padding:1rem; color:var(--aqua-deep);"><span style="font-size:1.7rem; display:block;">✨</span><small>Foto Después<br/>(Subir en Admin)</small></div>`
          }
          <span class="ba-label after">DESPUÉS</span>
        </div>
      </div>
      <div style="padding:1.15rem 1.25rem;">
        <span class="service-cat-tag">${escapeHtml(g.category)}</span>
        <h3 style="margin:0.15rem 0 0.4rem; color:var(--aqua-ink); font-size:1.12rem;">${escapeHtml(g.title)}</h3>
        <p style="margin:0; font-size:0.87rem; color:var(--muted);">${escapeHtml(g.description || '')}</p>
      </div>
    </article>`;
}

function renderResultsAndCourses() {
  const homePrev = $('homeGalleryPreview');
  if (homePrev) {
    const items = state.gallery.slice(0, 2);
    homePrev.innerHTML = items.length
      ? items.map(renderGalleryCardHtml).join('')
      : '<div class="card" style="grid-column:1/-1; text-align:center; color:var(--muted);">Próximamente galería de resultados Antes y Después.</div>';
  }

  const gGrid = $('galleryGrid');
  if (gGrid) {
    gGrid.innerHTML = state.gallery.length
      ? state.gallery.map(renderGalleryCardHtml).join('')
      : '<div class="card" style="grid-column:1/-1; text-align:center; color:var(--muted);">Aún no hay casos cargados en la galería.</div>';
  }

  const cGrid = $('coursesGrid');
  if (cGrid) {
    cGrid.innerHTML = state.courses.length
      ? state.courses
          .map((c) => {
            const wa = cleanWhatsAppUrl(
              state.settings.whatsapp,
              `¡Hola Alma Estética! Quiero info e inscripción para el curso "${c.title}" 🎓`
            );
            return `
              <article class="equip-card">
                ${c.image_url ? `<div class="equip-media"><img src="${escapeHtml(c.image_url)}" alt="${escapeHtml(c.title)}" loading="lazy" /></div>` : ''}
                <div class="equip-body">
                  <span class="service-cat-tag">🎓 ${escapeHtml(c.modality || 'Capacitación')}</span>
                  <h3>${escapeHtml(c.title)}</h3>
                  ${c.subtitle ? `<p class="equip-tagline">${escapeHtml(c.subtitle)}</p>` : ''}
                  <p class="equip-summary">${escapeHtml(c.description || '')}</p>
                  <div style="display:flex; flex-wrap:wrap; gap:0.75rem; font-size:0.84rem; color:var(--muted); margin-bottom:1rem;">
                    ${c.duration_text ? `<span>⏱ ${escapeHtml(c.duration_text)}</span>` : ''}
                    ${c.next_date ? `<span>📅 ${escapeHtml(c.next_date)}</span>` : ''}
                  </div>
                  <div style="display:flex; align-items:center; justify-content:space-between; gap:0.75rem; flex-wrap:wrap;">
                    <strong class="service-price" style="font-size:1.25rem;">${formatARS(c.price)}</strong>
                    <a href="${wa}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">💬 Inscribirme por WhatsApp</a>
                  </div>
                </div>
              </article>`;
          })
          .join('')
      : '<div class="card" style="grid-column:1/-1; text-align:center; color:var(--muted);">Consultanos por próximos cursos y talleres.</div>';
  }
}

function renderHome() {
  renderEquipmentCatalog();
  renderResultsAndCourses();
  // Featured Services
  const featured = state.services.filter((s) => s.featured).slice(0, 8);
  const fList = featured.length ? featured : state.services.slice(0, 8);
  $('featuredServicesGrid').innerHTML = fList
    .map(
      (srv) => `
      <div class="card" style="display:flex; flex-direction:column; justify-content:space-between; overflow:hidden; ${srv.image_url ? 'padding:0;' : ''}">
        ${srv.image_url ? `<img src="${escapeHtml(srv.image_url)}" alt="${escapeHtml(srv.name)}" style="width:100%; height:140px; object-fit:cover;" loading="lazy" />` : ''}
        <div style="${srv.image_url ? 'padding:1.1rem;' : ''} display:flex; flex-direction:column; flex:1; justify-content:space-between;">
          <div>
            <span class="service-cat-tag">${escapeHtml(srv.category)}</span>
            <h3 class="service-name">${escapeHtml(srv.name)}</h3>
            <div class="service-meta" style="margin-bottom:0.85rem;">
              <span>⏱ ${formatDuration(srv.duration_min)}</span>
              ${srv.sessions > 1 ? `<span>· ${srv.sessions} sesiones</span>` : ''}
            </div>
          </div>
          <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem;">
            <span class="service-price">${formatARS(srv.price)}</span>
            <button class="btn btn-outline btn-sm" data-quick-book="${srv.id}">Reservar</button>
          </div>
        </div>
      </div>`
    )
    .join('');

  // Featured Products
  const fProds = state.products.filter((p) => p.featured).slice(0, 4);
  const pList = fProds.length ? fProds : state.products.slice(0, 4);
  $('featuredProductsGrid').innerHTML = pList.map(renderProductCardHtml).join('');

  // Team
  $('homeTeamGrid').innerHTML = state.professionals
    .map(
      (p) => `
      <div class="card">
        <div style="display:flex; align-items:center; gap:0.9rem; margin-bottom:0.75rem;">
          ${
            p.avatar_url
              ? `<img src="${escapeHtml(p.avatar_url)}" alt="${escapeHtml(p.name)}" style="width:56px; height:56px; border-radius:50%; object-fit:cover; border:2px solid var(--aqua-pastel);" />`
              : `<div class="prof-avatar">${escapeHtml(p.name[0])}</div>`
          }
          <div>
            <h3 style="margin:0; color:var(--aqua-ink);">${escapeHtml(p.name)}</h3>
            <small style="color:var(--gold); font-weight:700;">${escapeHtml(p.role)}</small>
          </div>
        </div>
        <p style="margin:0; font-size:0.88rem; color:var(--muted);">${escapeHtml(p.bio || 'Profesional de Alma Estética.')}</p>
        ${p.instagram ? `<div style="margin-top:0.65rem; font-size:0.82rem; color:var(--aqua-deep); font-weight:700;">📸 ${escapeHtml(p.instagram)}</div>` : ''}
      </div>`
    )
    .join('');

  // Reviews
  const reviews =
    Array.isArray(state.settings.reviews_json) && state.settings.reviews_json.length
      ? state.settings.reviews_json
      : SEED_REVIEWS;
  $('homeReviewsGrid').innerHTML = reviews
    .map(
      (r) => `
      <div class="card">
        <div style="color: var(--gold); margin-bottom:0.4rem;">${'★'.repeat(Number(r.calificacion || 5))}</div>
        <p style="margin:0 0 0.75rem; font-style:italic;">"${escapeHtml(r.comentario)}"</p>
        <div style="font-size:0.84rem; color:var(--muted);">
          <strong style="color:var(--ink);">${escapeHtml(r.autor)}</strong> · ${escapeHtml(r.servicio)}
        </div>
      </div>`
    )
    .join('');
}

// ---------- Booking Flow ----------
function getBookingTotals() {
  const subtotal = state.selectedServices.reduce((acc, s) => acc + Number(s.price || 0), 0);
  const discountPct = state.bookingCoupon ? Number(state.bookingCoupon.discount_percent || 0) : 0;
  const discountAmount = Math.round((subtotal * discountPct) / 100);
  const totalPrice = Math.max(0, subtotal - discountAmount);
  const totalDuration = state.selectedServices.reduce((acc, s) => acc + Number(s.duration_min || 30), 0);
  const depositPct = Number(state.settings.deposit_percent || 30);
  const depositAmount = Math.round((totalPrice * depositPct) / 100);
  return { subtotal, discountPct, discountAmount, totalPrice, totalDuration, depositPct, depositAmount };
}

function updateFloatingBookingBar() {
  const bar = $('floatingBookingBar');
  const shouldShow = state.view === 'turnos' && state.bookingStep === 1 && state.selectedServices.length > 0;
  bar.classList.toggle('visible', shouldShow);
  if (shouldShow) {
    const { totalPrice, totalDuration } = getBookingTotals();
    const n = state.selectedServices.length;
    $('barCountLabel').textContent = `${n} ${n === 1 ? 'servicio seleccionado' : 'servicios seleccionados'}`;
    $('barMetaLabel').textContent = `Duración aprox.: ${formatDuration(totalDuration)} · Total: ${formatARS(totalPrice)}`;
  }
}

function goToBookingStep(step) {
  state.bookingStep = step;
  for (let i = 1; i <= 5; i++) {
    const el = $(`booking-step-${i}`);
    if (el) el.style.display = i === step ? 'block' : 'none';
  }
  document.querySelectorAll('#bookingStepper .step-item').forEach((item) => {
    const s = Number(item.dataset.step);
    item.classList.remove('active', 'done');
    if (s === step) item.classList.add('active');
    else if (s < step) item.classList.add('done');
  });

  if (step === 2) renderProfessionalsStep();
  if (step === 3) renderDateAndSlotsStep();
  if (step === 4) renderBookingCheckoutStep();
  updateFloatingBookingBar();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function renderServiceCatalog() {
  // Categories
  const counts = {};
  state.services.forEach((s) => {
    counts[s.category] = (counts[s.category] || 0) + 1;
  });
  const categories = Object.keys(counts).sort();

  const pillsHtml = [
    `<button class="cat-pill ${state.serviceCategory === 'ALL' ? 'active' : ''}" data-srv-cat="ALL">Todos (${state.services.length})</button>`,
    ...categories.map(
      (c) =>
        `<button class="cat-pill ${state.serviceCategory === c ? 'active' : ''}" data-srv-cat="${escapeHtml(c)}">${escapeHtml(c)} (${counts[c]})</button>`
    )
  ].join('');
  $('serviceCategoryPills').innerHTML = pillsHtml;

  // Filtered services (accent-insensitive)
  const q = normalizeSearchText(state.serviceSearch);
  const filtered = state.services.filter((s) => {
    if (state.serviceCategory !== 'ALL' && s.category !== state.serviceCategory) return false;
    if (!q) return true;
    return (
      normalizeSearchText(s.name).includes(q) ||
      normalizeSearchText(s.category).includes(q) ||
      normalizeSearchText(s.description || '').includes(q)
    );
  });

  if (!filtered.length) {
    $('serviceCatalogList').innerHTML =
      '<div class="card" style="grid-column:1/-1; text-align:center; color:var(--muted);">No encontramos tratamientos con esa búsqueda. Probá con otra palabra.</div>';
    return;
  }

  const selectedIds = new Set(state.selectedServices.map((s) => s.id));
  $('serviceCatalogList').innerHTML = filtered
    .map((s) => {
      const isSel = selectedIds.has(s.id);
      return `
        <div class="service-card ${isSel ? 'selected' : ''}">
          <div style="flex:1; min-width:0;">
            <span class="service-cat-tag">${escapeHtml(s.category)}</span>
            <h4 class="service-name">${escapeHtml(s.name)}</h4>
            ${s.description ? `<div style="font-size:0.82rem; color:var(--muted); margin-bottom:0.35rem;">${escapeHtml(s.description)}</div>` : ''}
            <div class="service-meta">
              <span>⏱ ${formatDuration(s.duration_min)}</span>
              ${s.sessions > 1 ? `<span>· ${s.sessions} sesiones</span>` : ''}
              <span class="service-price">${formatARS(s.price)}</span>
            </div>
          </div>
          <button class="btn ${isSel ? 'btn-primary' : 'btn-outline'} btn-sm" data-toggle-srv="${s.id}">
            ${isSel ? '✓ Agregado' : '+ Agregar'}
          </button>
        </div>`;
    })
    .join('');
}

function toggleServiceSelection(serviceId) {
  const idx = state.selectedServices.findIndex((s) => s.id === serviceId);
  if (idx >= 0) {
    state.selectedServices.splice(idx, 1);
  } else {
    const found = state.services.find((s) => s.id === serviceId);
    if (found) state.selectedServices.push(found);
  }
  renderServiceCatalog();
  updateFloatingBookingBar();
}

function renderProfessionalsStep() {
  const cards = [
    `<button type="button" class="prof-card ${state.selectedProfessionalId === 'ANY' ? 'selected' : ''}" data-select-prof="ANY">
      <div class="prof-avatar">✨</div>
      <div>
        <strong>Primer profesional disponible</strong>
        <div style="font-size:0.84rem; color:var(--muted);">Te mostramos la mayor cantidad de horarios libres.</div>
      </div>
    </button>`,
    ...state.professionals.map(
      (p) => `
      <button type="button" class="prof-card ${state.selectedProfessionalId === p.id ? 'selected' : ''}" data-select-prof="${p.id}">
        ${
          p.avatar_url
            ? `<img src="${escapeHtml(p.avatar_url)}" alt="${escapeHtml(p.name)}" style="width:54px; height:54px; border-radius:50%; object-fit:cover; border:2px solid var(--aqua-pastel); flex-shrink:0;" />`
            : `<div class="prof-avatar">${escapeHtml(p.name[0])}</div>`
        }
        <div>
          <strong>${escapeHtml(p.name)}</strong>
          <div style="font-size:0.82rem; color:var(--gold); font-weight:700;">${escapeHtml(p.role)}</div>
          <div style="font-size:0.82rem; color:var(--muted);">${escapeHtml(p.bio || '')}</div>
        </div>
      </button>`
    )
  ];
  $('professionalSelectGrid').innerHTML = cards.join('');
}

async function renderDateAndSlotsStep() {
  if (!state.selectedDate) state.selectedDate = getNextWorkingDateISO();
  $('customDatePicker').value = state.selectedDate;
  $('customDatePicker').min = new Date().toISOString().slice(0, 10);

  const prof =
    state.selectedProfessionalId === 'ANY'
      ? { name: 'Primer profesional disponible' }
      : state.professionals.find((p) => p.id === state.selectedProfessionalId) || { name: 'Profesional' };
  const { totalDuration } = getBookingTotals();
  $('step3SummaryHint').textContent = `${prof.name} · Duración estimada: ${formatDuration(totalDuration)}`;

  // 14-day strip (excluding Sunday)
  const today = new Date();
  const chips = [];
  const dowNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const monNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  for (let i = 0; i < 16; i++) {
    const dt = new Date(today);
    dt.setDate(today.getDate() + i);
    if (dt.getDay() === 0) continue; // Domingo cerrado
    const iso = dt.toISOString().slice(0, 10);
    chips.push(`
      <button type="button" class="date-chip ${state.selectedDate === iso ? 'active' : ''}" data-pick-date="${iso}">
        <span class="dow">${dowNames[dt.getDay()]}</span>
        <span class="day">${dt.getDate()}</span>
        <span class="mon">${monNames[dt.getMonth()]}</span>
      </button>`);
  }
  $('dateStrip').innerHTML = chips.join('');

  // Load occupied slots safely via RPC (no client PII exposed)
  const dayAppointments = await db.getBookedSlots(state.selectedDate);

  const [y, m, d] = state.selectedDate.split('-').map(Number);
  const pickedDateObj = new Date(y, m - 1, d);
  const dayOfWeek = pickedDateObj.getDay();

  if (dayOfWeek === 0) {
    $('timeSlotsContainer').innerHTML =
      '<div style="padding:1.5rem; text-align:center; color:var(--muted);">Los domingos permanecemos cerrados. Elegí un día de Lunes a Sábado.</div>';
    return;
  }

  const closeMin = dayOfWeek === 6 ? 19 * 60 : 20 * 60;
  const openMin = 8 * 60;
  const dur = Math.max(15, totalDuration);

  const isSlotBlocked = (startMin) => {
    const endMin = startMin + dur;
    if (endMin > closeMin) return true;
    // Bloqueo general del local (professional_id null) bloquea a todos
    const wholeSalonBlocked = dayAppointments.some((a) => {
      if (a.professional_id !== null && a.professional_name !== 'Todo el local') return false;
      const aStart = parseMinutes(a.start_time);
      const aEnd = parseMinutes(a.end_time);
      return startMin < aEnd && endMin > aStart;
    });
    if (wholeSalonBlocked) return true;

    if (state.selectedProfessionalId === 'ANY') {
      const activeProfs = state.professionals.length ? state.professionals : [{ id: 'any', name: 'Equipo' }];
      return activeProfs.every((p) =>
        dayAppointments.some((a) => {
          if (a.professional_id !== p.id && a.professional_name !== p.name) return false;
          const aStart = parseMinutes(a.start_time);
          const aEnd = parseMinutes(a.end_time);
          return startMin < aEnd && endMin > aStart;
        })
      );
    }
    return dayAppointments.some((a) => {
      if (a.professional_id !== state.selectedProfessionalId) return false;
      const aStart = parseMinutes(a.start_time);
      const aEnd = parseMinutes(a.end_time);
      return startMin < aEnd && endMin > aStart;
    });
  };

  const groups = { Mañana: [], Tarde: [], Noche: [] };
  for (let t = openMin; t <= closeMin - 20; t += 30) {
    const hhmm = minutesToHHMM(t);
    const blocked = isSlotBlocked(t);
    const item = { hhmm, blocked };
    if (t < 13 * 60) groups.Mañana.push(item);
    else if (t < 18 * 60) groups.Tarde.push(item);
    else groups.Noche.push(item);
  }

  $('timeSlotsContainer').innerHTML = Object.entries(groups)
    .map(
      ([label, slots]) => `
      <div style="margin-bottom:1.15rem;">
        <div style="font-size:0.82rem; font-weight:700; color:var(--muted); text-transform:uppercase; margin-bottom:0.5rem;">${label}</div>
        <div class="slots-grid">
          ${slots
            .map(
              (sl) =>
                `<button type="button" class="slot-btn ${state.selectedTime === sl.hhmm ? 'active' : ''}" data-pick-time="${sl.hhmm}" ${sl.blocked ? 'disabled' : ''}>${sl.hhmm}</button>`
            )
            .join('')}
        </div>
      </div>`
    )
    .join('');
}

function renderTransferBoxHtml(amountToPay) {
  const s = state.settings;
  return `
    <strong style="color: var(--teal-deep); display:block; margin-bottom:0.5rem;">🏦 Datos para Transferencia Bancaria / Billetera Virtual</strong>
    <div class="copy-row">
      <span><strong>Alias:</strong> ${escapeHtml(s.transfer_alias || 'Configurar en Admin')}</span>
      <button type="button" class="btn btn-outline btn-sm" onclick="copyText('${escapeHtml(s.transfer_alias || '')}', 'Alias')">Copiar</button>
    </div>
    ${
      s.transfer_cbu
        ? `<div class="copy-row">
            <span><strong>CBU / CVU:</strong> ${escapeHtml(s.transfer_cbu)}</span>
            <button type="button" class="btn btn-outline btn-sm" onclick="copyText('${escapeHtml(s.transfer_cbu)}', 'CBU')">Copiar</button>
          </div>`
        : ''
    }
    <div class="copy-row"><span><strong>Titular:</strong> ${escapeHtml(s.transfer_holder)} (${escapeHtml(s.transfer_bank)})</span></div>
    <small style="display:block; margin-top:0.5rem; color:var(--muted);">
      Monto sugerido de seña/pago: <strong>${formatARS(amountToPay)}</strong>. Al confirmar te abrimos WhatsApp para enviarnos el comprobante.
    </small>`;
}

function renderBookingCheckoutStep() {
  const { subtotal, discountPct, discountAmount, totalPrice, totalDuration, depositPct, depositAmount } = getBookingTotals();
  const prof =
    state.selectedProfessionalId === 'ANY'
      ? { name: 'Primer profesional disponible' }
      : state.professionals.find((p) => p.id === state.selectedProfessionalId) || { name: 'Equipo' };

  $('mpPayCardHint').textContent = `Aboná el total (${formatARS(totalPrice)}) o seña del ${depositPct}% (${formatARS(depositAmount)}) online.`;
  if ($('bookingPolicyText')) {
    $('bookingPolicyText').textContent =
      state.settings.booking_policy ||
      'Las reprogramaciones o cancelaciones se realizan avisando por WhatsApp con al menos 12 horas de anticipación.';
  }

  $('bookingFinalSummary').innerHTML = `
    <h3 style="margin-top:0; color:var(--aqua-ink);">Resumen de tu turno</h3>
    <div style="font-size:0.9rem; display:grid; gap:0.45rem; margin-bottom:1rem; padding-bottom:1rem; border-bottom:1px solid var(--border);">
      <div><strong>📅 Día:</strong> ${escapeHtml(formatDateNice(state.selectedDate))}</div>
      <div><strong>🕒 Hora:</strong> ${escapeHtml(state.selectedTime)} hs (${formatDuration(totalDuration)})</div>
      <div><strong>👩‍⚕️ Profesional:</strong> ${escapeHtml(prof.name)}</div>
      <div><strong>📍 Local:</strong> ${escapeHtml(state.settings.address)}</div>
    </div>
    <div style="display:grid; gap:0.5rem; margin-bottom:1rem;">
      ${state.selectedServices
        .map(
          (s) => `
          <div style="display:flex; justify-content:space-between; gap:0.5rem; font-size:0.88rem;">
            <span>${escapeHtml(s.name)}</span>
            <strong>${formatARS(s.price)}</strong>
          </div>`
        )
        .join('')}
    </div>
    ${
      discountAmount > 0
        ? `<div style="display:flex; justify-content:space-between; font-size:0.9rem; color:var(--success); margin-bottom:0.5rem;">
            <span>🎟️ Cupón ${escapeHtml(state.bookingCoupon.code)} (-${discountPct}%)</span>
            <strong>−${formatARS(discountAmount)}</strong>
          </div>`
        : ''
    }
    <div style="display:flex; justify-content:space-between; padding-top:0.85rem; border-top:1px solid var(--border); font-size:1.15rem;">
      <strong>Total</strong>
      <strong style="color:var(--aqua-ink);">${formatARS(totalPrice)}</strong>
    </div>
    <small style="display:block; margin-top:0.4rem; color:var(--muted);">Seña sugerida (${depositPct}%): ${formatARS(depositAmount)}${discountAmount > 0 ? ` (Subtotal original: ${formatARS(subtotal)})` : ''}</small>
  `;

  updateBookingPaymentUI();
}

function updateBookingPaymentUI() {
  document.querySelectorAll('#bookingPaymentOptions .pay-card').forEach((c) => {
    c.classList.toggle('selected', c.dataset.pay === state.bookingPayment);
  });
  const { totalPrice, depositAmount } = getBookingTotals();
  const box = $('bookingTransferBox');
  if (state.bookingPayment === 'transferencia') {
    box.style.display = 'block';
    box.innerHTML = renderTransferBoxHtml(depositAmount || totalPrice);
  } else if (state.bookingPayment === 'mercadopago') {
    box.style.display = 'block';
    box.innerHTML = `
      <strong style="color:var(--teal-deep); display:block; margin-bottom:0.35rem;">💳 Pago con Mercado Pago</strong>
      <small style="color:var(--muted);">Al confirmar tu reserva te habilitaremos el botón directo a Mercado Pago${
        state.settings.mp_payment_link ? '' : ' (o te enviaremos el link de cobro por WhatsApp al instante)'
      }.</small>`;
  } else {
    box.style.display = 'none';
  }
}

async function handleBookingSubmit(e) {
  e.preventDefault();
  const name = $('bkName').value.trim();
  const lastName = $('bkLastName').value.trim();
  const phone = $('bkPhone').value.trim();
  const email = $('bkEmail').value.trim();
  const notes = $('bkNotes').value.trim();

  if (!name || !lastName || !phone) {
    toast('Por favor completá nombre, apellido y WhatsApp.');
    return;
  }

  const { discountAmount, totalPrice, totalDuration } = getBookingTotals();
  const startMin = parseMinutes(state.selectedTime);
  const endTime = minutesToHHMM(startMin + Math.max(15, totalDuration));

  let assignedProf = state.professionals.find((p) => p.id === state.selectedProfessionalId);
  if (!assignedProf && state.professionals.length) {
    assignedProf = state.professionals[0];
  }

  const code = generateCode('ALMA');
  const formattedClientName = formatPersonName(name, lastName);
  const normalizedPhone = normalizeArPhone(phone).display || phone;
  const apptPayload = {
    code,
    client_name: formattedClientName,
    client_phone: normalizedPhone,
    client_email: email,
    notes,
    professional_id: assignedProf ? assignedProf.id : null,
    professional_name: state.selectedProfessionalId === 'ANY' ? `${assignedProf?.name || 'Equipo'} (Auto)` : assignedProf?.name || 'Equipo',
    services_json: state.selectedServices.map((s) => ({
      id: s.id,
      name: s.name,
      price: s.price,
      duration_min: s.duration_min
    })),
    total_duration_min: totalDuration,
    total_price: totalPrice,
    coupon_code: state.bookingCoupon?.code || '',
    discount_amount: discountAmount,
    appointment_date: state.selectedDate,
    start_time: state.selectedTime,
    end_time: endTime,
    payment_method: state.bookingPayment,
    payment_status: 'pendiente',
    status: 'pendiente'
  };

  try {
    $('submitBookingBtn').disabled = true;
    await db.createAppointment(apptPayload);
    toast('¡Turno registrado con éxito!');

    // Build Confirmation View
    $('confirmedCode').textContent = code;
    const payLabels = {
      transferencia: 'Transferencia Bancaria',
      mercadopago: 'Mercado Pago',
      local: 'Pago en el Local'
    };

    $('confirmedSummaryBox').innerHTML = `
      <div><strong>Cliente:</strong> ${escapeHtml(apptPayload.client_name)}</div>
      <div><strong>Fecha y hora:</strong> ${escapeHtml(formatDateNice(apptPayload.appointment_date))} a las ${escapeHtml(apptPayload.start_time)} hs</div>
      <div><strong>Profesional:</strong> ${escapeHtml(apptPayload.professional_name)}</div>
      <div><strong>Servicios:</strong> ${apptPayload.services_json.map((x) => escapeHtml(x.name)).join(', ')}</div>
      <div><strong>Total:</strong> ${formatARS(apptPayload.total_price)} · <strong>Forma de pago:</strong> ${payLabels[apptPayload.payment_method]}</div>
    `;

    const waText = [
      `¡Hola Alma Estética! Acabo de reservar un turno online ✨`,
      `🔖 Código: ${code}`,
      `👤 Nombre: ${apptPayload.client_name}`,
      `📅 Fecha: ${formatDateNice(apptPayload.appointment_date)} a las ${apptPayload.start_time} hs`,
      `👩‍⚕️ Profesional: ${apptPayload.professional_name}`,
      `💆‍♀️ Servicios: ${apptPayload.services_json.map((x) => x.name).join(' + ')}`,
      `💰 Total: ${formatARS(apptPayload.total_price)} (${payLabels[apptPayload.payment_method]})`,
      apptPayload.payment_method === 'transferencia' ? '📎 Enseguida les envío el comprobante de transferencia.' : ''
    ]
      .filter(Boolean)
      .join('\n');

    const waHref = cleanWhatsAppUrl(state.settings.whatsapp, waText);

    // Google Calendar link
    const calStart = `${apptPayload.appointment_date.replace(/-/g, '')}T${apptPayload.start_time.replace(':', '')}00`;
    const calEnd = `${apptPayload.appointment_date.replace(/-/g, '')}T${apptPayload.end_time.replace(':', '')}00`;
    const gcalUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
      'Turno en Alma Estética'
    )}&dates=${calStart}/${calEnd}&details=${encodeURIComponent(
      `Código: ${code} - ${apptPayload.services_json.map((x) => x.name).join(', ')}`
    )}&location=${encodeURIComponent(state.settings.address)}`;

    const actions = [];
    if (apptPayload.payment_method === 'mercadopago' && state.settings.mp_payment_link) {
      actions.push(
        `<a href="${escapeHtml(state.settings.mp_payment_link)}" target="_blank" rel="noopener" class="btn btn-primary btn-block">💳 Ir a pagar con Mercado Pago ↗</a>`
      );
    }
    actions.push(
      `<a href="${waHref}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-block">💬 Confirmar / Enviar Comprobante por WhatsApp</a>`
    );
    actions.push(
      `<a href="${gcalUrl}" target="_blank" rel="noopener" class="btn btn-outline btn-block">📅 Agregar recordatorio a Google Calendar</a>`
    );
    $('confirmedActions').innerHTML = actions.join('');

    goToBookingStep(5);
  } catch (err) {
    toast('Error al guardar el turno: ' + err.message);
  } finally {
    $('submitBookingBtn').disabled = false;
  }
}

// ---------- Store & Cart ----------
function getProductCategoryIcon(p) {
  if (p.is_voucher) return '🎁';
  const c = normalizeSearchText(p.category);
  if (c.includes('sahumerio') || c.includes('difusor') || c.includes('esfera')) return '🕯️';
  if (c.includes('protector') || c.includes('solar')) return '☀️';
  if (c.includes('serum')) return '💧';
  if (c.includes('colageno') || c.includes('suplemento')) return '💊';
  if (c.includes('maquillaje') || c.includes('labio')) return '💄';
  if (c.includes('insumo')) return '🧰';
  return '🧴';
}

function renderProductCardHtml(p) {
  const outOfStock = Number(p.stock) <= 0;
  const icon = getProductCategoryIcon(p);
  const metaLine = [p.brand, p.format].filter(Boolean).join(' · ');
  const hasPhoto = Boolean((p.image_url || '').trim());
  return `
    <article class="product-card">
      <div class="product-media ${p.is_voucher ? 'voucher' : ''} ${hasPhoto ? 'has-photo' : ''}" data-view-product="${p.id}" title="Tocá para ver el producto en detalle">
        ${
          hasPhoto
            ? `<img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" loading="lazy" />`
            : `<div class="product-placeholder">
                <span class="icon">${icon}</span>
                <strong style="font-size:0.84rem;">${escapeHtml(p.is_voucher ? 'ALMA GIFT VOUCHER' : p.brand || p.category)}</strong>
              </div>`
        }
        ${p.is_voucher ? '<span class="pill-badge gold">Voucher Regalo</span>' : ''}
        ${p.compare_price && p.compare_price > p.price ? '<span class="pill-badge">Oferta</span>' : ''}
      </div>
      <div class="product-body">
        <span class="service-cat-tag">${escapeHtml(p.category)}${p.brand ? ` · ${escapeHtml(p.brand)}` : ''}</span>
        <h3 data-view-product="${p.id}" style="cursor:pointer;">${escapeHtml(p.name)}</h3>
        <p class="product-desc">${escapeHtml(metaLine || p.description || '')}</p>
        <div class="price-row">
          <span class="price-current">${formatARS(p.price)}</span>
          ${p.compare_price && p.compare_price > p.price ? `<span class="price-old">${formatARS(p.compare_price)}</span>` : ''}
        </div>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem;">
          <small style="color:${outOfStock ? 'var(--muted)' : 'var(--success)'}; font-weight:700;">
            ${outOfStock ? 'Sin stock (consultar)' : `En stock (${p.stock})`}
          </small>
          <button class="btn btn-primary btn-sm" data-add-cart="${p.id}" ${outOfStock ? 'disabled' : ''}>
            ${outOfStock ? 'Agotado' : '+ Agregar'}
          </button>
        </div>
      </div>
    </article>`;
}

function openProductDetailModal(productId) {
  const p = state.products.find((x) => x.id === productId);
  if (!p) return;
  const outOfStock = Number(p.stock) <= 0;
  const hasPhoto = Boolean((p.image_url || '').trim());
  const icon = getProductCategoryIcon(p);
  const waMsg = outOfStock
    ? `¡Hola Alma Estética! Quería consultar cuándo ingresa stock de "${p.name}"${p.brand ? ` (${p.brand})` : ''} 🧴`
    : `¡Hola Alma Estética! Quería consultar por el producto "${p.name}"${p.brand ? ` (${p.brand})` : ''} (${formatARS(p.price)}) ✨`;
  const waHref = cleanWhatsAppUrl(state.settings.whatsapp, waMsg);

  $('productDetailTitle').textContent = p.brand ? `${p.brand} · ${p.category}` : p.category;
  $('productDetailBody').innerHTML = `
    <div style="background:${hasPhoto ? '#ffffff' : 'linear-gradient(135deg, var(--aqua-soft), var(--blush-soft))'}; border:1px solid var(--aqua-border); border-radius:14px; height:290px; display:flex; align-items:center; justify-content:center; overflow:hidden; margin-bottom:1rem; padding:0.75rem;">
      ${
        hasPhoto
          ? `<img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" style="max-width:100%; max-height:100%; object-fit:contain;" />`
          : `<div style="text-align:center;">
               <span style="font-size:3.2rem; display:block; margin-bottom:0.4rem;">${icon}</span>
               <strong style="color:var(--aqua-ink);">${escapeHtml(p.brand || p.category)}</strong>
             </div>`
      }
    </div>
    <span class="service-cat-tag">${escapeHtml(p.category)}${p.format ? ` · ${escapeHtml(p.format)}` : ''}</span>
    <h3 style="margin:0.35rem 0 0.5rem; color:var(--aqua-ink); font-size:1.3rem;">${escapeHtml(p.name)}</h3>
    ${p.description ? `<p style="color:var(--muted); font-size:0.92rem; margin:0 0 0.9rem;">${escapeHtml(p.description)}</p>` : ''}
    <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.5rem; margin-bottom:1rem; padding:0.75rem 1rem; border-radius:12px; background:var(--aqua-mist);">
      <div>
        <span style="font-size:1.45rem; font-weight:800; color:var(--aqua-deep);">${formatARS(p.price)}</span>
        ${p.compare_price && p.compare_price > p.price ? `<span class="price-old" style="margin-left:0.45rem;">${formatARS(p.compare_price)}</span>` : ''}
      </div>
      <span style="font-weight:700; font-size:0.86rem; color:${outOfStock ? 'var(--muted)' : 'var(--success)'};">
        ${outOfStock ? 'Sin stock momentáneamente' : `✓ Disponible (${p.stock} en stock)`}
      </span>
    </div>
    <div style="display:flex; gap:0.65rem; flex-wrap:wrap;">
      ${
        outOfStock
          ? ''
          : `<button class="btn btn-primary" style="flex:1;" id="detailAddCartBtn">+ Agregar al carrito</button>`
      }
      <a href="${waHref}" target="_blank" rel="noopener" class="btn btn-whatsapp" style="flex:1;">💬 ${outOfStock ? 'Consultar reposición' : 'Consultar por WhatsApp'}</a>
    </div>
  `;

  $('detailAddCartBtn')?.addEventListener('click', () => {
    addToCart(p.id);
    $('productDetailModal').classList.remove('open');
  });
  $('productDetailModal').classList.add('open');
}

function renderStore() {
  const counts = {};
  state.products.forEach((p) => {
    counts[p.category] = (counts[p.category] || 0) + 1;
  });
  const cats = Object.keys(counts).sort((a, b) => {
    if (a === 'Vouchers de Regalo') return -1;
    if (b === 'Vouchers de Regalo') return 1;
    return a.localeCompare(b, 'es', { sensitivity: 'base' });
  });

  $('productCategoryPills').innerHTML = [
    `<button class="cat-pill ${state.productCategory === 'ALL' ? 'active' : ''}" data-prod-cat="ALL">Todos (${state.products.length})</button>`,
    ...cats.map(
      (c) =>
        `<button class="cat-pill ${state.productCategory === c ? 'active' : ''}" data-prod-cat="${escapeHtml(c)}">${escapeHtml(c)} (${counts[c]})</button>`
    )
  ].join('');

  const q = normalizeSearchText(state.productSearch);
  const filtered = state.products
    .filter((p) => {
      if (state.productCategory !== 'ALL' && p.category !== state.productCategory) return false;
      if (state.productInStockOnly && Number(p.stock) <= 0) return false;
      if (!q) return true;
      return (
        normalizeSearchText(p.name).includes(q) ||
        normalizeSearchText(p.brand || '').includes(q) ||
        normalizeSearchText(p.category).includes(q) ||
        normalizeSearchText(p.format || '').includes(q) ||
        normalizeSearchText(p.sku || '').includes(q) ||
        normalizeSearchText(p.description || '').includes(q)
      );
    })
    .sort((a, b) => {
      // Vouchers y productos con stock primero, luego orden alfabético
      if (Boolean(b.is_voucher) !== Boolean(a.is_voucher)) return b.is_voucher ? 1 : -1;
      const aIn = Number(a.stock) > 0 ? 1 : 0;
      const bIn = Number(b.stock) > 0 ? 1 : 0;
      if (bIn !== aIn) return bIn - aIn;
      if (Boolean(b.featured) !== Boolean(a.featured)) return b.featured ? 1 : -1;
      return String(a.name || '').localeCompare(String(b.name || ''), 'es', { sensitivity: 'base' });
    });

  const visible = filtered.slice(0, state.storeVisibleLimit);
  const hint = $('storeCountHint');
  if (hint) {
    const inStockCount = filtered.filter((p) => Number(p.stock) > 0).length;
    hint.innerHTML = filtered.length
      ? `Mostrando <strong>${visible.length}</strong> de <strong>${filtered.length}</strong> productos (${inStockCount} disponibles en stock ahora)`
      : '';
  }

  $('storeProductsGrid').innerHTML = visible.length
    ? visible.map(renderProductCardHtml).join('')
    : '<div class="card" style="grid-column:1/-1; text-align:center; color:var(--muted);">No encontramos productos con ese filtro. Probá otra palabra o desactivá "Solo con stock".</div>';

  const loadWrap = $('storeLoadMoreWrap');
  if (loadWrap) {
    const remaining = filtered.length - visible.length;
    loadWrap.innerHTML =
      remaining > 0
        ? `<button class="btn btn-outline" id="storeLoadMoreBtn">Ver más productos (${remaining} restantes)</button>`
        : '';
  }
}

function addToCart(productId) {
  const prod = state.products.find((p) => p.id === productId);
  if (!prod || prod.stock <= 0) return;
  const existing = state.cart.find((c) => c.id === productId);
  if (existing) {
    if (existing.qty < prod.stock) existing.qty += 1;
    else {
      toast('Alcanzaste el stock disponible de este producto.');
      return;
    }
  } else {
    state.cart.push({ id: prod.id, name: prod.name, price: prod.price, qty: 1, is_voucher: prod.is_voucher });
  }
  saveCart();
  toast(`"${prod.name}" agregado al carrito 🛍️`);
}

function renderCartDrawer() {
  const body = $('cartDrawerBody');
  const footer = $('cartDrawerFooter');

  if (!state.cart.length) {
    body.innerHTML = `
      <div style="text-align:center; padding:3rem 1rem; color:var(--muted);">
        <div style="font-size:2.5rem; margin-bottom:0.5rem;">🛍️</div>
        <p>Tu carrito está vacío.</p>
        <button class="btn btn-outline btn-sm" id="cartGoStoreBtn">Explorar Tienda</button>
      </div>`;
    footer.innerHTML = '';
    $('cartGoStoreBtn')?.addEventListener('click', () => {
      closeCart();
      setView('tienda');
    });
    return;
  }

  const total = state.cart.reduce((acc, i) => acc + i.price * i.qty, 0);
  body.innerHTML = state.cart
    .map(
      (item) => `
      <div class="cart-item">
        <div style="flex:1;">
          <strong style="display:block; font-size:0.93rem;">${escapeHtml(item.name)}</strong>
          <small style="color:var(--muted);">${formatARS(item.price)} c/u</small>
        </div>
        <div style="display:flex; flex-direction:column; align-items:flex-end; gap:0.4rem;">
          <div class="qty-box">
            <button type="button" data-cart-dec="${item.id}">−</button>
            <span>${item.qty}</span>
            <button type="button" data-cart-inc="${item.id}">+</button>
          </div>
          <strong style="color:var(--teal-deep);">${formatARS(item.price * item.qty)}</strong>
        </div>
      </div>`
    )
    .join('');

  footer.innerHTML = `
    <div style="display:flex; justify-content:space-between; font-size:1.15rem; margin-bottom:1rem;">
      <strong>Total</strong>
      <strong style="color:var(--teal-deep);">${formatARS(total)}</strong>
    </div>
    <button class="btn btn-primary btn-block" id="openCheckoutBtn">Finalizar compra →</button>
  `;
  $('openCheckoutBtn')?.addEventListener('click', openCheckoutModal);
}

function openCart() {
  renderCartDrawer();
  $('cartBackdrop').classList.add('open');
}

function closeCart() {
  $('cartBackdrop').classList.remove('open');
}

function openCheckoutModal() {
  closeCart();
  state.storeCoupon = null;
  const calcStoreTotals = () => {
    const subtotal = state.cart.reduce((acc, i) => acc + i.price * i.qty, 0);
    const pct = state.storeCoupon ? Number(state.storeCoupon.discount_percent || 0) : 0;
    const discount = Math.round((subtotal * pct) / 100);
    return { subtotal, pct, discount, total: Math.max(0, subtotal - discount) };
  };
  const { total } = calcStoreTotals();
  $('checkoutModalBody').innerHTML = `
    <form id="storeCheckoutForm">
      <div class="form-grid">
        <div class="form-field">
          <label>Nombre y Apellido *</label>
          <input type="text" id="coName" class="input-control" required placeholder="Tu nombre completo" />
        </div>
        <div class="form-field">
          <label>WhatsApp *</label>
          <input type="tel" id="coPhone" class="input-control" required placeholder="Ej: 381 555 1234" />
        </div>
      </div>
      <div class="form-grid">
        <div class="form-field">
          <label>Entrega</label>
          <select id="coDelivery" class="input-control">
            <option value="retiro">Retiro gratis en Sarmiento 407 (o Voucher digital)</option>
            <option value="envio">Envío a domicilio (a coordinar)</option>
          </select>
        </div>
        <div class="form-field">
          <label>Medio de pago</label>
          <select id="coPayment" class="input-control">
            <option value="transferencia">🏦 Transferencia Bancaria (Alias/CBU)</option>
            <option value="mercadopago">💳 Mercado Pago</option>
            <option value="local">🏪 Efectivo / Tarjeta al retirar</option>
          </select>
        </div>
      </div>
      <div class="form-field" id="coAddressWrap" style="display:none;">
        <label>Dirección de envío</label>
        <input type="text" id="coAddress" class="input-control" placeholder="Calle, altura, localidad" />
      </div>
      <div class="form-field">
        <label>Notas (ej. nombre del agasajado si es Voucher)</label>
        <input type="text" id="coNotes" class="input-control" placeholder="Opcional" />
      </div>
      <div class="form-field">
        <label>🎟️ ¿Tenés un cupón de descuento?</label>
        <div class="coupon-row">
          <input type="text" id="coCouponInput" class="input-control" placeholder="Ej: ALMA10" style="text-transform:uppercase;" />
          <button type="button" class="btn btn-outline btn-sm" id="applyCoCouponBtn">Aplicar</button>
        </div>
        <small id="coCouponMsg" style="color:var(--muted);"></small>
      </div>
      <div id="coTransferInfo" class="transfer-box">${renderTransferBoxHtml(total)}</div>
      <div style="display:flex; justify-content:space-between; align-items:center; padding:0.75rem 0; border-top:1px solid var(--border); margin-bottom:0.85rem;">
        <strong>Total a abonar</strong>
        <strong id="coFinalTotal" style="font-size:1.25rem; color:var(--aqua-ink);">${formatARS(total)}</strong>
      </div>
      <button type="submit" class="btn btn-primary btn-block">Confirmar Pedido ✓</button>
    </form>
  `;

  $('applyCoCouponBtn').addEventListener('click', async () => {
    const code = $('coCouponInput').value.trim();
    const valid = await db.validateCoupon(code, 'tienda');
    if (valid) {
      state.storeCoupon = valid;
      const t = calcStoreTotals();
      $('coCouponMsg').innerHTML = `<span style="color:var(--success); font-weight:700;">✓ Cupón ${escapeHtml(valid.code)} aplicado (-${valid.discount_percent}% · Ahorrás ${formatARS(t.discount)})</span>`;
      $('coFinalTotal').textContent = formatARS(t.total);
      $('coTransferInfo').innerHTML = renderTransferBoxHtml(t.total);
    } else {
      state.storeCoupon = null;
      const t = calcStoreTotals();
      $('coCouponMsg').innerHTML = '<span style="color:var(--danger);">Cupón inválido o vencido.</span>';
      $('coFinalTotal').textContent = formatARS(t.total);
    }
  });

  $('coDelivery').addEventListener('change', (e) => {
    $('coAddressWrap').style.display = e.target.value === 'envio' ? 'flex' : 'none';
  });
  $('coPayment').addEventListener('change', (e) => {
    $('coTransferInfo').style.display = e.target.value === 'transferencia' ? 'block' : 'none';
  });
  $('storeCheckoutForm').addEventListener('submit', handleStoreCheckoutSubmit);
  $('checkoutModal').classList.add('open');
}

async function handleStoreCheckoutSubmit(e) {
  e.preventDefault();
  const subtotal = state.cart.reduce((acc, i) => acc + i.price * i.qty, 0);
  const pct = state.storeCoupon ? Number(state.storeCoupon.discount_percent || 0) : 0;
  const discount = Math.round((subtotal * pct) / 100);
  const total = Math.max(0, subtotal - discount);
  const code = generateCode('PED');
  const order = {
    code,
    client_name: formatFullNameInput($('coName').value),
    client_phone: normalizeArPhone($('coPhone').value).display || $('coPhone').value.trim(),
    client_email: '',
    delivery_method: $('coDelivery').value,
    delivery_address: $('coAddress')?.value.trim() || '',
    notes: $('coNotes').value.trim(),
    items_json: state.cart,
    total_price: total,
    coupon_code: state.storeCoupon?.code || '',
    discount_amount: discount,
    payment_method: $('coPayment').value,
    payment_status: 'pendiente',
    status: 'nuevo'
  };

  try {
    await db.createOrder(order);
    state.products = await db.getProducts();
    renderStore();
    renderHome();

    const itemsStr = state.cart.map((i) => `• ${i.qty}x ${i.name} (${formatARS(i.price * i.qty)})`).join('\n');
    const waText = [
      `¡Hola Alma Estética! Hice un pedido en la Tienda Online 🛍️`,
      `🔖 Pedido: ${code}`,
      `👤 Nombre: ${order.client_name}`,
      itemsStr,
      `💰 Total: ${formatARS(total)}`,
      `🚚 Entrega: ${order.delivery_method === 'retiro' ? 'Retiro en Sarmiento 407' : 'Envío: ' + order.delivery_address}`,
      `💳 Pago: ${order.payment_method}`
    ].join('\n');
    const waHref = cleanWhatsAppUrl(state.settings.whatsapp, waText);

    state.cart = [];
    saveCart();

    $('checkoutModalBody').innerHTML = `
      <div style="text-align:center; padding:1rem 0;">
        <div style="font-size:2.6rem;">🎉</div>
        <h3 style="color:var(--teal-deep); margin:0.5rem 0;">¡Pedido ${code} recibido!</h3>
        <p style="color:var(--muted);">Enviános el resumen (y el comprobante si transferiste) por WhatsApp para coordinar la entrega al instante.</p>
        <div style="display:flex; flex-direction:column; gap:0.65rem; margin-top:1.25rem;">
          ${
            order.payment_method === 'mercadopago' && state.settings.mp_payment_link
              ? `<a href="${escapeHtml(state.settings.mp_payment_link)}" target="_blank" rel="noopener" class="btn btn-primary btn-block">💳 Pagar con Mercado Pago ↗</a>`
              : ''
          }
          <a href="${waHref}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-block">💬 Enviar pedido por WhatsApp</a>
          <button class="btn btn-outline btn-block" id="doneCheckoutBtn">Seguir navegando</button>
        </div>
      </div>`;
    $('doneCheckoutBtn').addEventListener('click', () => $('checkoutModal').classList.remove('open'));
  } catch (err) {
    toast('Error al registrar el pedido: ' + err.message);
  }
}

// ---------- Event Listeners & Init ----------
function bindEvents() {
  document.addEventListener('click', (e) => {
    const navBtn = e.target.closest('[data-nav]');
    if (navBtn) {
      e.preventDefault();
      setView(navBtn.dataset.nav);
      return;
    }

    const openEq = e.target.closest('[data-open-equipment]');
    if (openEq) {
      openEquipmentDetail(openEq.dataset.openEquipment);
      return;
    }

    const eqCat = e.target.closest('[data-eq-cat]');
    if (eqCat) {
      state.equipmentCategory = eqCat.dataset.eqCat;
      renderEquipmentCatalog();
      return;
    }

    const quickBook = e.target.closest('[data-quick-book]');
    if (quickBook) {
      const srv = state.services.find((s) => s.id === quickBook.dataset.quickBook);
      if (srv) {
        state.selectedServices = [srv];
        setView('turnos');
        renderServiceCatalog();
        goToBookingStep(2);
      }
      return;
    }

    const catPill = e.target.closest('[data-srv-cat]');
    if (catPill) {
      state.serviceCategory = catPill.dataset.srvCat;
      renderServiceCatalog();
      return;
    }

    const toggleSrv = e.target.closest('[data-toggle-srv]');
    if (toggleSrv) {
      toggleServiceSelection(toggleSrv.dataset.toggleSrv);
      return;
    }

    const profBtn = e.target.closest('[data-select-prof]');
    if (profBtn) {
      state.selectedProfessionalId = profBtn.dataset.selectProf;
      renderProfessionalsStep();
      return;
    }

    const dateChip = e.target.closest('[data-pick-date]');
    if (dateChip) {
      state.selectedDate = dateChip.dataset.pickDate;
      state.selectedTime = '';
      renderDateAndSlotsStep();
      return;
    }

    const timeBtn = e.target.closest('[data-pick-time]');
    if (timeBtn && !timeBtn.disabled) {
      state.selectedTime = timeBtn.dataset.pickTime;
      document.querySelectorAll('.slot-btn').forEach((b) => b.classList.remove('active'));
      timeBtn.classList.add('active');
      return;
    }

    const payCard = e.target.closest('#bookingPaymentOptions .pay-card');
    if (payCard) {
      state.bookingPayment = payCard.dataset.pay;
      updateBookingPaymentUI();
      return;
    }

    const prodCat = e.target.closest('[data-prod-cat]');
    if (prodCat) {
      state.productCategory = prodCat.dataset.prodCat;
      state.storeVisibleLimit = 24;
      renderStore();
      return;
    }

    if (e.target.closest('#storeLoadMoreBtn')) {
      state.storeVisibleLimit += 36;
      renderStore();
      return;
    }

    const addCartBtn = e.target.closest('[data-add-cart]');
    if (addCartBtn) {
      addToCart(addCartBtn.dataset.addCart);
      return;
    }

    const viewProd = e.target.closest('[data-view-product]');
    if (viewProd) {
      openProductDetailModal(viewProd.dataset.viewProduct);
      return;
    }

    const incBtn = e.target.closest('[data-cart-inc]');
    if (incBtn) {
      const item = state.cart.find((c) => c.id === incBtn.dataset.cartInc);
      const prod = state.products.find((p) => p.id === incBtn.dataset.cartInc);
      if (item && (!prod || item.qty < prod.stock)) {
        item.qty += 1;
        saveCart();
        renderCartDrawer();
      }
      return;
    }

    const decBtn = e.target.closest('[data-cart-dec]');
    if (decBtn) {
      const idx = state.cart.findIndex((c) => c.id === decBtn.dataset.cartDec);
      if (idx >= 0) {
        state.cart[idx].qty -= 1;
        if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
        saveCart();
        renderCartDrawer();
      }
    }
  });

  $('serviceSearchInput').addEventListener('input', (e) => {
    state.serviceSearch = e.target.value;
    renderServiceCatalog();
  });

  $('productSearchInput').addEventListener('input', (e) => {
    state.productSearch = e.target.value;
    state.storeVisibleLimit = 24;
    renderStore();
  });

  $('storeInStockOnly')?.addEventListener('change', (e) => {
    state.productInStockOnly = e.target.checked;
    state.storeVisibleLimit = 24;
    renderStore();
  });

  $('closeProductDetailModal')?.addEventListener('click', () => {
    $('productDetailModal')?.classList.remove('open');
  });
  $('productDetailModal')?.addEventListener('click', (e) => {
    if (e.target === $('productDetailModal')) $('productDetailModal').classList.remove('open');
  });

  $('customDatePicker').addEventListener('change', (e) => {
    if (e.target.value) {
      state.selectedDate = e.target.value;
      state.selectedTime = '';
      renderDateAndSlotsStep();
    }
  });

  $('barClearBtn').addEventListener('click', () => {
    state.selectedServices = [];
    renderServiceCatalog();
    updateFloatingBookingBar();
  });

  $('barContinueBtn').addEventListener('click', () => goToBookingStep(2));
  $('backToStep1').addEventListener('click', () => goToBookingStep(1));
  $('goToStep3').addEventListener('click', () => goToBookingStep(3));
  $('backToStep2').addEventListener('click', () => goToBookingStep(2));
  $('goToStep4').addEventListener('click', () => {
    if (!state.selectedDate || !state.selectedTime) {
      toast('Seleccioná un día y un horario disponible para continuar.');
      return;
    }
    goToBookingStep(4);
  });
  $('backToStep3').addEventListener('click', () => goToBookingStep(3));

  const resetBooking = () => {
    state.selectedServices = [];
    state.selectedProfessionalId = 'ANY';
    state.selectedDate = getNextWorkingDateISO();
    state.selectedTime = '';
    state.bookingCoupon = null;
    if ($('bkCouponInput')) $('bkCouponInput').value = '';
    if ($('bkCouponMsg')) $('bkCouponMsg').textContent = '';
    $('bookingConfirmForm').reset();
    renderServiceCatalog();
    goToBookingStep(1);
  };
  $('resetBookingBtn').addEventListener('click', resetBooking);
  $('newBookingAfterSuccess').addEventListener('click', resetBooking);

  $('applyBkCouponBtn')?.addEventListener('click', async () => {
    const code = $('bkCouponInput').value.trim();
    try {
      const valid = await db.validateCoupon(code, 'turnos');
      if (valid) {
        state.bookingCoupon = valid;
        $('bkCouponMsg').innerHTML = `<span style="color:var(--success); font-weight:700;">✓ Cupón ${escapeHtml(valid.code)} aplicado (-${valid.discount_percent}%)</span>`;
      } else {
        state.bookingCoupon = null;
        $('bkCouponMsg').innerHTML = '<span style="color:var(--danger);">Cupón inválido, vencido o no aplicable a turnos.</span>';
      }
      renderBookingCheckoutStep();
    } catch (err) {
      toast('Error validando cupón: ' + err.message);
    }
  });

  $('bookingConfirmForm').addEventListener('submit', handleBookingSubmit);

  $('openCartBtn').addEventListener('click', openCart);
  $('openCartFromStore').addEventListener('click', openCart);
  $('closeCartBtn').addEventListener('click', closeCart);
  $('cartBackdrop').addEventListener('click', (e) => {
    if (e.target === $('cartBackdrop')) closeCart();
  });
  $('closeCheckoutModal').addEventListener('click', () => $('checkoutModal').classList.remove('open'));
  $('checkoutModal').addEventListener('click', (e) => {
    if (e.target === $('checkoutModal')) $('checkoutModal').classList.remove('open');
  });

  // Portal "Mis Turnos y Mis Packs"
  $('openPortalBtn')?.addEventListener('click', () => {
    $('portalResultsBox').innerHTML = '';
    $('portalModal').classList.add('open');
  });
  $('closePortalModal')?.addEventListener('click', () => $('portalModal').classList.remove('open'));
  $('portalModal')?.addEventListener('click', (e) => {
    if (e.target === $('portalModal')) $('portalModal').classList.remove('open');
  });
  $('portalSearchForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = $('portalQueryInput').value.trim();
    if (!q) return;
    $('portalResultsBox').innerHTML = '<p style="color:var(--muted);">Buscando...</p>';
    try {
      const res = await db.lookupClientPortal(q);
      const appts = res.appointments || [];
      const packs = res.packs || [];
      if (!appts.length && !packs.length) {
        $('portalResultsBox').innerHTML =
          '<div class="card" style="text-align:center; color:var(--muted);">No encontramos turnos ni packs activos con ese dato. Revisá el número de WhatsApp (sin espacios) o el código ALMA-XXXXX.</div>';
        return;
      }

      let html = '';
      if (packs.length) {
        html += `<h4 style="color:var(--aqua-ink); margin:0.5rem 0;">📋 Tus Packs de Sesiones</h4>`;
        html += packs
          .map((pk) => {
            const rem = Math.max(0, Number(pk.total_sessions) - Number(pk.used_sessions));
            const pct = Math.min(100, Math.round((Number(pk.used_sessions) / Math.max(1, Number(pk.total_sessions))) * 100));
            return `
              <div class="card" style="background:var(--aqua-mist); margin-bottom:0.75rem;">
                <strong>${escapeHtml(pk.pack_name)}</strong>
                <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
                <div style="display:flex; justify-content:space-between; font-size:0.84rem;">
                  <span>Realizadas: <strong>${pk.used_sessions} / ${pk.total_sessions}</strong></span>
                  <strong style="color:var(--aqua-deep);">Te quedan ${rem} sesiones</strong>
                </div>
              </div>`;
          })
          .join('');
      }
      if (appts.length) {
        html += `<h4 style="color:var(--aqua-ink); margin:0.75rem 0 0.5rem;">📅 Tus Turnos</h4>`;
        html += appts
          .map((a) => {
            const wa = cleanWhatsAppUrl(
              state.settings.whatsapp,
              `¡Hola Alma Estética! Quería consultar o reprogramar mi turno ${a.code} del ${a.appointment_date} a las ${a.start_time} hs.`
            );
            return `
              <div class="card" style="margin-bottom:0.65rem; padding:0.95rem;">
                <div style="display:flex; justify-content:space-between; gap:0.5rem; align-items:center; margin-bottom:0.3rem;">
                  <strong>${escapeHtml(a.appointment_date)} · ${escapeHtml(a.start_time)} hs</strong>
                  <span class="status-badge status-${escapeHtml(a.status)}">${escapeHtml(a.status)}</span>
                </div>
                <div style="font-size:0.85rem; color:var(--muted); margin-bottom:0.5rem;">
                  👩‍⚕️ ${escapeHtml(a.professional_name)} · ${(a.services || []).map((s) => escapeHtml(s.name)).join(', ')}
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem;">
                  <small>Código: <strong>${escapeHtml(a.code)}</strong> · ${formatARS(a.total_price)}</small>
                  <a href="${wa}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">💬 Reprogramar / Consultar</a>
                </div>
              </div>`;
          })
          .join('');
      }
      $('portalResultsBox').innerHTML = html;
    } catch (err) {
      $('portalResultsBox').innerHTML = `<p style="color:var(--danger);">Error consultando: ${escapeHtml(err.message)}</p>`;
    }
  });
}

async function init() {
  await db.init();
  const [settings, professionals, services, products, equipment, courses, gallery] = await Promise.all([
    db.getSettings(),
    db.getProfessionals(),
    db.getServices(),
    db.getProducts(),
    db.getEquipment(),
    db.getCourses(),
    db.getGallery()
  ]);
  state.settings = settings;
  state.professionals = professionals;
  state.services = services;
  state.products = products;
  state.equipment = equipment;
  state.courses = courses;
  state.gallery = gallery;
  state.selectedDate = getNextWorkingDateISO();

  applySettingsUI();
  renderHome();
  renderServiceCatalog();
  renderStore();
  updateCartBadges();
  bindEvents();
}

init();
