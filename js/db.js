// ============================================================================
// Capa de Datos Unificada: Supabase (Nube) + LocalStorage (Demo / Offline)
// ============================================================================

import {
  getCloudConfig,
  DEFAULT_CONFIG,
  formatFullNameInput,
  formatServiceName,
  formatCategoryName,
  formatBrandName,
  formatProductName,
  formatProductFormat,
  normalizeArPhone
} from './config.js';
import {
  SEED_SETTINGS,
  SEED_PROFESSIONALS,
  SEED_SERVICES,
  SEED_PRODUCTS
} from './data-seed.js';

const STORAGE_KEYS = {
  settings: 'alma_v1_settings',
  professionals: 'alma_v1_professionals',
  services: 'alma_v1_services',
  appointments: 'alma_v1_appointments',
  products: 'alma_v1_products',
  orders: 'alma_v1_orders',
  localPin: 'alma_v1_local_pin',
  localSession: 'alma_v1_local_session'
};

let supabaseClient = null;
let cloudActive = false;

function readLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      localStorage.setItem(key, JSON.stringify(fallback));
      return structuredClone(fallback);
    }
    return JSON.parse(raw);
  } catch {
    return structuredClone(fallback);
  }
}

function writeLocal(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function ensureLocalSeed() {
  if (!localStorage.getItem(STORAGE_KEYS.settings)) {
    writeLocal(STORAGE_KEYS.settings, SEED_SETTINGS);
  }
  if (!localStorage.getItem(STORAGE_KEYS.professionals)) {
    writeLocal(STORAGE_KEYS.professionals, SEED_PROFESSIONALS);
  }
  if (!localStorage.getItem(STORAGE_KEYS.services)) {
    writeLocal(STORAGE_KEYS.services, SEED_SERVICES);
  }
  if (!localStorage.getItem(STORAGE_KEYS.products)) {
    writeLocal(STORAGE_KEYS.products, SEED_PRODUCTS);
  }
  if (!localStorage.getItem(STORAGE_KEYS.appointments)) {
    writeLocal(STORAGE_KEYS.appointments, []);
  }
  if (!localStorage.getItem(STORAGE_KEYS.orders)) {
    writeLocal(STORAGE_KEYS.orders, []);
  }
}

function uid(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

async function createSupabase(url, anonKey) {
  const mod = await import('https://esm.sh/@supabase/supabase-js@2');
  return mod.createClient(url, anonKey);
}

export const db = {
  async init() {
    ensureLocalSeed();
    const { url, anonKey } = getCloudConfig();
    if (url && anonKey) {
      try {
        supabaseClient = await createSupabase(url, anonKey);
        cloudActive = true;
      } catch (err) {
        console.error('No se pudo inicializar Supabase, usando modo local:', err);
        supabaseClient = null;
        cloudActive = false;
      }
    } else {
      supabaseClient = null;
      cloudActive = false;
    }
    return cloudActive;
  },

  isCloud() {
    return cloudActive && Boolean(supabaseClient);
  },

  async testConnection(url, anonKey) {
    const client = await createSupabase(url, anonKey);
    const { error } = await client.from('settings').select('id').limit(1);
    if (error) throw new Error(error.message);
    return true;
  },

  // ---------- AUTH ----------
  async getSession() {
    if (this.isCloud()) {
      const { data } = await supabaseClient.auth.getSession();
      return data?.session || null;
    }
    return sessionStorage.getItem(STORAGE_KEYS.localSession) === 'ok'
      ? { user: { email: 'admin@almaestetica.local' }, local: true }
      : null;
  },

  async signIn({ email, password, pin }) {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message);
      return data.session;
    }
    const expected = localStorage.getItem(STORAGE_KEYS.localPin) || DEFAULT_CONFIG.ADMIN_LOCAL_PIN;
    if ((pin || password) !== expected) {
      throw new Error('Clave incorrecta. (Clave inicial por defecto: alma2026)');
    }
    sessionStorage.setItem(STORAGE_KEYS.localSession, 'ok');
    return { user: { email: 'admin@almaestetica.local' }, local: true };
  },

  async signOut() {
    if (this.isCloud()) {
      await supabaseClient.auth.signOut();
    }
    sessionStorage.removeItem(STORAGE_KEYS.localSession);
  },

  // ---------- SETTINGS ----------
  async getSettings() {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient.from('settings').select('*').eq('id', 1).maybeSingle();
      if (!error && data) return data;
    }
    return readLocal(STORAGE_KEYS.settings, SEED_SETTINGS);
  },

  async updateSettings(patch) {
    if (this.isCloud()) {
      const payload = { ...patch, id: 1, updated_at: new Date().toISOString() };
      const { data, error } = await supabaseClient.from('settings').upsert(payload).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const current = readLocal(STORAGE_KEYS.settings, SEED_SETTINGS);
    const updated = { ...current, ...patch };
    writeLocal(STORAGE_KEYS.settings, updated);
    return updated;
  },

  // ---------- PROFESSIONALS ----------
  async getProfessionals(includeInactive = false) {
    if (this.isCloud()) {
      let q = supabaseClient.from('professionals').select('*').order('name');
      if (!includeInactive) q = q.eq('active', true);
      const { data, error } = await q;
      if (!error && data) return data;
    }
    const list = readLocal(STORAGE_KEYS.professionals, SEED_PROFESSIONALS);
    return includeInactive ? list : list.filter((p) => p.active !== false);
  },

  async saveProfessional(prof) {
    if (this.isCloud()) {
      const payload = {
        name: prof.name,
        role: prof.role || 'Especialista',
        instagram: prof.instagram || '',
        bio: prof.bio || '',
        avatar_url: prof.avatar_url || '',
        commission_percent: Number(prof.commission_percent ?? 30),
        work_days: prof.work_days || [1, 2, 3, 4, 5, 6],
        start_hour: prof.start_hour || '08:00',
        end_hour: prof.end_hour || '20:00',
        active: prof.active !== false
      };
      if (prof.id) {
        const { data, error } = await supabaseClient
          .from('professionals')
          .update(payload)
          .eq('id', prof.id)
          .select()
          .single();
        if (error) throw new Error(error.message);
        return data;
      }
      const { data, error } = await supabaseClient.from('professionals').insert(payload).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal(STORAGE_KEYS.professionals, SEED_PROFESSIONALS);
    if (prof.id) {
      const idx = list.findIndex((p) => p.id === prof.id);
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...prof };
        writeLocal(STORAGE_KEYS.professionals, list);
        return list[idx];
      }
    }
    const created = { ...prof, id: uid('prof'), active: prof.active !== false };
    list.push(created);
    writeLocal(STORAGE_KEYS.professionals, list);
    return created;
  },

  async deleteProfessional(id) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('professionals').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    const list = readLocal(STORAGE_KEYS.professionals, SEED_PROFESSIONALS).filter((p) => p.id !== id);
    writeLocal(STORAGE_KEYS.professionals, list);
  },

  // ---------- SERVICES ----------
  async getServices(includeInactive = false) {
    if (this.isCloud()) {
      let q = supabaseClient.from('services').select('*').order('category').order('name');
      if (!includeInactive) q = q.eq('active', true);
      const { data, error } = await q;
      if (!error && data) return data;
    }
    const list = readLocal(STORAGE_KEYS.services, SEED_SERVICES);
    return includeInactive ? list : list.filter((s) => s.active !== false);
  },

  async saveService(srv) {
    const payload = {
      category: formatCategoryName(srv.category || 'Otros'),
      name: formatServiceName(srv.name || ''),
      description: String(srv.description || '').trim(),
      image_url: srv.image_url || '',
      duration_min: Number(srv.duration_min) || 30,
      sessions: Number(srv.sessions) || 1,
      price: Number(srv.price) || 0,
      featured: Boolean(srv.featured),
      active: srv.active !== false,
      review_note: srv.review_note || ''
    };
    if (this.isCloud()) {
      if (srv.id) {
        const { data, error } = await supabaseClient
          .from('services')
          .update(payload)
          .eq('id', srv.id)
          .select()
          .single();
        if (error) throw new Error(error.message);
        return data;
      }
      const { data, error } = await supabaseClient.from('services').insert(payload).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal(STORAGE_KEYS.services, SEED_SERVICES);
    if (srv.id) {
      const idx = list.findIndex((s) => s.id === srv.id);
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...payload };
        writeLocal(STORAGE_KEYS.services, list);
        return list[idx];
      }
    }
    const created = { id: uid('srv'), ...payload };
    list.unshift(created);
    writeLocal(STORAGE_KEYS.services, list);
    return created;
  },

  async deleteService(id) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('services').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    const list = readLocal(STORAGE_KEYS.services, SEED_SERVICES).filter((s) => s.id !== id);
    writeLocal(STORAGE_KEYS.services, list);
  },

  async bulkUpdatePrices(category, percent, roundTo = 500) {
    const services = await this.getServices(true);
    const factor = 1 + Number(percent) / 100;
    const targets = services.filter((s) => {
      if (category !== 'ALL' && s.category !== category) return false;
      return Number(s.price) > 0;
    });
    const roundPrice = (val) => {
      const step = Number(roundTo) || 1;
      return Math.round((val * factor) / step) * step;
    };

    if (this.isCloud()) {
      for (const s of targets) {
        const newPrice = roundPrice(Number(s.price));
        const { error } = await supabaseClient.from('services').update({ price: newPrice }).eq('id', s.id);
        if (error) throw new Error(error.message);
      }
      return targets.length;
    }

    const updated = services.map((s) => {
      if (category !== 'ALL' && s.category !== category) return s;
      if (Number(s.price) <= 0) return s;
      return { ...s, price: roundPrice(Number(s.price)) };
    });
    writeLocal(STORAGE_KEYS.services, updated);
    return targets.length;
  },

  // ---------- APPOINTMENTS ----------
  async getBookedSlots(dateISO) {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient.rpc('get_booked_slots', { p_date: dateISO });
      if (!error && data) return data;
    }
    const list = readLocal(STORAGE_KEYS.appointments, []);
    return list.filter((a) => a.appointment_date === dateISO && a.status !== 'cancelado');
  },

  async getAppointments(dateFilter = null) {
    if (this.isCloud()) {
      let q = supabaseClient
        .from('appointments')
        .select('*')
        .order('appointment_date', { ascending: true })
        .order('start_time', { ascending: true });
      if (dateFilter) q = q.eq('appointment_date', dateFilter);
      const { data, error } = await q;
      if (!error && data) return data;
    }
    const list = readLocal(STORAGE_KEYS.appointments, []);
    const filtered = dateFilter ? list.filter((a) => a.appointment_date === dateFilter) : list;
    return filtered.sort((a, b) =>
      `${a.appointment_date} ${a.start_time}`.localeCompare(`${b.appointment_date} ${b.start_time}`)
    );
  },

  async createAppointment(appt) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('appointments').insert(appt);
      if (error) throw new Error(error.message);
      return appt;
    }
    const list = readLocal(STORAGE_KEYS.appointments, []);
    const created = { id: uid('appt'), created_at: new Date().toISOString(), ...appt };
    list.push(created);
    writeLocal(STORAGE_KEYS.appointments, list);
    return created;
  },

  async updateAppointment(id, patch) {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient
        .from('appointments')
        .update(patch)
        .eq('id', id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal(STORAGE_KEYS.appointments, []);
    const idx = list.findIndex((a) => a.id === id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...patch };
      writeLocal(STORAGE_KEYS.appointments, list);
      return list[idx];
    }
    return null;
  },

  async deleteAppointment(id) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('appointments').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    const list = readLocal(STORAGE_KEYS.appointments, []).filter((a) => a.id !== id);
    writeLocal(STORAGE_KEYS.appointments, list);
  },

  // ---------- PRODUCTS ----------
  async getProducts(includeInactive = false) {
    if (this.isCloud()) {
      let q = supabaseClient.from('products').select('*').order('featured', { ascending: false }).order('name');
      if (!includeInactive) q = q.eq('active', true);
      const { data, error } = await q;
      if (!error && data) return data;
    }
    const list = readLocal(STORAGE_KEYS.products, SEED_PRODUCTS);
    return includeInactive ? list : list.filter((p) => p.active !== false);
  },

  async saveProduct(prod) {
    const cleanBrand = formatBrandName(prod.brand || '');
    const cleanFormat = formatProductFormat(prod.format || '');
    const autoDesc =
      String(prod.description || '').trim() ||
      [cleanBrand ? `Marca: ${cleanBrand}` : '', cleanFormat ? `Presentación: ${cleanFormat}` : ''].filter(Boolean).join(' · ');
    const payload = {
      category: formatCategoryName(prod.category || 'Alma Skin · Facial'),
      brand: cleanBrand,
      sku: String(prod.sku || '').trim(),
      format: cleanFormat,
      name: prod.is_voucher ? String(prod.name || '').trim() : formatProductName(prod.name || ''),
      description: autoDesc,
      price: Number(prod.price) || 0,
      compare_price: prod.compare_price ? Number(prod.compare_price) : null,
      cost_price: Number(prod.cost_price ?? 0),
      min_stock: Number(prod.min_stock ?? 2),
      stock: Math.max(0, Number(prod.stock ?? 0)),
      image_url: prod.image_url || '',
      is_voucher: Boolean(prod.is_voucher),
      featured: Boolean(prod.featured),
      active: prod.active !== false
    };
    if (this.isCloud()) {
      if (prod.id) {
        const { data, error } = await supabaseClient
          .from('products')
          .update(payload)
          .eq('id', prod.id)
          .select()
          .single();
        if (error) throw new Error(error.message);
        return data;
      }
      const { data, error } = await supabaseClient.from('products').insert(payload).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal(STORAGE_KEYS.products, SEED_PRODUCTS);
    if (prod.id) {
      const idx = list.findIndex((p) => p.id === prod.id);
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...payload };
        writeLocal(STORAGE_KEYS.products, list);
        return list[idx];
      }
    }
    const created = { id: uid('prod'), ...payload };
    list.unshift(created);
    writeLocal(STORAGE_KEYS.products, list);
    return created;
  },

  async deleteProduct(id) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('products').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    const list = readLocal(STORAGE_KEYS.products, SEED_PRODUCTS).filter((p) => p.id !== id);
    writeLocal(STORAGE_KEYS.products, list);
  },

  async updateProductImage(id, imageUrl) {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient
        .from('products')
        .update({ image_url: String(imageUrl || '').trim() })
        .eq('id', id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal(STORAGE_KEYS.products, SEED_PRODUCTS);
    const idx = list.findIndex((p) => p.id === id);
    if (idx >= 0) {
      list[idx].image_url = String(imageUrl || '').trim();
      writeLocal(STORAGE_KEYS.products, list);
      return list[idx];
    }
    return null;
  },

  async uploadImage(file, folder = 'media') {
    if (!file) return '';
    // Comprimir fotos grandes del celular/PC para carga instantánea en 4G
    let uploadBlob = file;
    let uploadExt = (file.name?.split('.').pop() || 'jpg').toLowerCase();
    let uploadType = file.type || 'image/jpeg';

    if (
      typeof document !== 'undefined' &&
      file.type &&
      file.type.startsWith('image/') &&
      !file.type.includes('svg') &&
      !file.type.includes('gif')
    ) {
      try {
        const compressed = await new Promise((resolve) => {
          const img = new Image();
          const url = URL.createObjectURL(file);
          img.onload = () => {
            URL.revokeObjectURL(url);
            const MAX_DIM = 1000;
            let { width, height } = img;
            if (width > MAX_DIM || height > MAX_DIM) {
              const scale = Math.min(MAX_DIM / width, MAX_DIM / height);
              width = Math.round(width * scale);
              height = Math.round(height * scale);
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.84);
          };
          img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve(null);
          };
          img.src = url;
        });
        if (compressed && compressed.size > 0 && compressed.size < file.size) {
          uploadBlob = compressed;
          uploadExt = 'jpg';
          uploadType = 'image/jpeg';
        }
      } catch {
        // Fallback al archivo original si el navegador no soporta compresión
      }
    }

    if (this.isCloud()) {
      const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${uploadExt}`;
      const { error } = await supabaseClient.storage.from('alma-media').upload(path, uploadBlob, {
        contentType: uploadType,
        upsert: true
      });
      if (error) throw new Error(error.message);
      const { data } = supabaseClient.storage.from('alma-media').getPublicUrl(path);
      return data.publicUrl;
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
      reader.readAsDataURL(uploadBlob);
    });
  },

  // ---------- ORDERS ----------
  async getOrders() {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) return data;
    }
    return readLocal(STORAGE_KEYS.orders, []).sort((a, b) =>
      String(b.created_at || '').localeCompare(String(a.created_at || ''))
    );
  },

  async createOrder(order) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('orders').insert(order);
      if (error) throw new Error(error.message);
      return order;
    }
    const list = readLocal(STORAGE_KEYS.orders, []);
    const created = { id: uid('ord'), created_at: new Date().toISOString(), ...order };
    list.unshift(created);
    writeLocal(STORAGE_KEYS.orders, list);

    // Descontar stock localmente
    const prods = readLocal(STORAGE_KEYS.products, SEED_PRODUCTS);
    for (const item of order.items_json || []) {
      const p = prods.find((x) => x.id === item.id);
      if (p) p.stock = Math.max(0, Number(p.stock || 0) - Number(item.qty || 1));
    }
    writeLocal(STORAGE_KEYS.products, prods);
    return created;
  },

  // ---------- EQUIPMENT / APARATOLOGÍA ----------
  async getEquipment(includeInactive = false) {
    if (this.isCloud()) {
      let q = supabaseClient.from('equipment').select('*').order('sort_order', { ascending: true });
      if (!includeInactive) q = q.eq('active', true);
      const { data, error } = await q;
      if (!error && data) return data;
    }
    return readLocal('alma_v1_equipment', []);
  },

  async saveEquipment(item) {
    const payload = {
      slug: String(item.slug || item.name || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, ''),
      name: String(item.name || '').trim(),
      tagline: String(item.tagline || '').trim(),
      category: String(item.category || 'Aparatología Estética').trim(),
      summary: String(item.summary || '').trim(),
      how_it_works: String(item.how_it_works || '').trim(),
      benefits_json: Array.isArray(item.benefits_json) ? item.benefits_json : [],
      zones_json: Array.isArray(item.zones_json) ? item.zones_json : [],
      session_info: String(item.session_info || '').trim(),
      image_url: item.image_url || '',
      video_url: item.video_url || '',
      related_service_query: item.related_service_query || '',
      sort_order: Number(item.sort_order ?? 10),
      featured: item.featured !== false,
      active: item.active !== false
    };
    if (this.isCloud()) {
      if (item.id) {
        const { data, error } = await supabaseClient
          .from('equipment')
          .update(payload)
          .eq('id', item.id)
          .select()
          .single();
        if (error) throw new Error(error.message);
        return data;
      }
      const { data, error } = await supabaseClient.from('equipment').insert(payload).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal('alma_v1_equipment', []);
    if (item.id) {
      const idx = list.findIndex((x) => x.id === item.id);
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...payload };
        writeLocal('alma_v1_equipment', list);
        return list[idx];
      }
    }
    const created = { id: uid('eq'), ...payload };
    list.push(created);
    writeLocal('alma_v1_equipment', list);
    return created;
  },

  async deleteEquipment(id) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('equipment').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    const list = readLocal('alma_v1_equipment', []).filter((x) => x.id !== id);
    writeLocal('alma_v1_equipment', list);
  },

  // ---------- CLIENTS (CRM) & SESSION PACKS ----------
  async getClients() {
    if (this.isCloud()) {
      const PAGE_SIZE = 1000;
      const all = [];
      for (let from = 0; from < 20000; from += PAGE_SIZE) {
        const { data, error } = await supabaseClient
          .from('clients')
          .select('*')
          .order('full_name', { ascending: true })
          .range(from, from + PAGE_SIZE - 1);
        if (error || !data) break;
        all.push(...data);
        if (data.length < PAGE_SIZE) break;
      }
      if (all.length) return all;
    }
    return readLocal('alma_v1_clients', []);
  },

  async saveClient(client) {
    const parsedPhone = normalizeArPhone(client.phone);
    const formattedName = formatFullNameInput(client.full_name);
    const payload = {
      full_name: formattedName,
      dni: String(client.dni || '').trim(),
      phone: parsedPhone.display || String(client.phone || '').trim(),
      phone_normalized:
        client.phone_normalized && !parsedPhone.normalized
          ? client.phone_normalized
          : parsedPhone.normalized || uid('sin-tel'),
      email: String(client.email || '').trim().toLowerCase(),
      birthdate: String(client.birthdate || '').trim(),
      gender: String(client.gender || '').trim(),
      address: String(client.address || '').trim(),
      instagram_handle: String(client.instagram_handle || '').trim(),
      referral_source: String(client.referral_source || '').trim(),
      emergency_contact: String(client.emergency_contact || '').trim(),
      skin_type: String(client.skin_type || '').trim(),
      phototype: String(client.phototype || '').trim(),
      scalp_hair_type: String(client.scalp_hair_type || '').trim(),
      allergies: String(client.allergies || '').trim(),
      medications: String(client.medications || '').trim(),
      medical_conditions: String(client.medical_conditions || '').trim(),
      previous_treatments: String(client.previous_treatments || '').trim(),
      client_goals: String(client.client_goals || '').trim(),
      home_care_routine: String(client.home_care_routine || '').trim(),
      cosmetic_notes: String(client.cosmetic_notes || '').trim(),
      updated_at: new Date().toISOString()
    };
    if (this.isCloud()) {
      if (client.id) {
        const updatePayload = { ...payload };
        if (client.preserve_phone_normalized) {
          updatePayload.phone_normalized = client.preserve_phone_normalized;
        }
        const { data, error } = await supabaseClient.from('clients').update(updatePayload).eq('id', client.id).select().single();
        if (error) throw new Error(error.message);
        return data;
      }
      const { data, error } = await supabaseClient
        .from('clients')
        .upsert(payload, { onConflict: 'phone_normalized' })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal('alma_v1_clients', []);
    if (client.id) {
      const idx = list.findIndex((c) => c.id === client.id);
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...payload };
        writeLocal('alma_v1_clients', list);
        return list[idx];
      }
    }
    const created = { id: uid('cli'), created_at: new Date().toISOString(), ...payload };
    list.push(created);
    writeLocal('alma_v1_clients', list);
    return created;
  },

  async deleteClient(id) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('clients').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    writeLocal('alma_v1_clients', readLocal('alma_v1_clients', []).filter((c) => c.id !== id));
  },

  async getClientPacks() {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient.from('client_packs').select('*').order('created_at', { ascending: false });
      if (!error && data) return data;
    }
    return readLocal('alma_v1_packs', []);
  },

  async saveClientPack(pack) {
    const total = Math.max(1, Number(pack.total_sessions) || 10);
    const used = Math.max(0, Math.min(total, Number(pack.used_sessions) || 0));
    const status = pack.status === 'cancelado' ? 'cancelado' : used >= total ? 'completado' : 'activo';
    const payload = {
      client_id: pack.client_id || null,
      client_name: String(pack.client_name || '').trim(),
      client_phone: String(pack.client_phone || '').trim(),
      pack_name: String(pack.pack_name || '').trim(),
      total_sessions: total,
      used_sessions: used,
      notes: String(pack.notes || '').trim(),
      status,
      updated_at: new Date().toISOString()
    };
    if (this.isCloud()) {
      if (pack.id) {
        const { data, error } = await supabaseClient.from('client_packs').update(payload).eq('id', pack.id).select().single();
        if (error) throw new Error(error.message);
        return data;
      }
      const { data, error } = await supabaseClient.from('client_packs').insert(payload).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal('alma_v1_packs', []);
    if (pack.id) {
      const idx = list.findIndex((p) => p.id === pack.id);
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...payload };
        writeLocal('alma_v1_packs', list);
        return list[idx];
      }
    }
    const created = { id: uid('pack'), created_at: new Date().toISOString(), ...payload };
    list.unshift(created);
    writeLocal('alma_v1_packs', list);
    return created;
  },

  async deleteClientPack(id) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('client_packs').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    writeLocal('alma_v1_packs', readLocal('alma_v1_packs', []).filter((p) => p.id !== id));
  },

  // ---------- STOCK MOVEMENTS ----------
  async getStockMovements() {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient
        .from('stock_movements')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(120);
      if (!error && data) return data;
    }
    return readLocal('alma_v1_stock_movs', []);
  },

  async adjustProductStock(product, deltaQty, reason = 'reposicion', notes = '') {
    const newStock = Math.max(0, Number(product.stock || 0) + Number(deltaQty || 0));
    await this.saveProduct({ ...product, stock: newStock });
    const mov = {
      product_id: product.id,
      product_name: product.name,
      change_qty: Number(deltaQty),
      reason,
      unit_cost: Number(product.cost_price || 0),
      unit_price: Number(product.price || 0),
      reference_code: 'ADMIN',
      client_name: '',
      notes: String(notes || '').trim()
    };
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('stock_movements').insert(mov);
      if (error) throw new Error(error.message);
      return;
    }
    const list = readLocal('alma_v1_stock_movs', []);
    list.unshift({ id: uid('mov'), created_at: new Date().toISOString(), ...mov });
    writeLocal('alma_v1_stock_movs', list);
  },

  // ---------- COUPONS ----------
  async validateCoupon(code, scope = 'all') {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) return null;
    if (this.isCloud()) {
      const { data, error } = await supabaseClient.rpc('validate_coupon', { p_code: clean, p_scope: scope });
      if (error) throw new Error(error.message);
      return Array.isArray(data) && data.length ? data[0] : null;
    }
    const list = readLocal('alma_v1_coupons', [{ code: 'ALMA10', description: '10% OFF bienvenida', discount_percent: 10, applies_to: 'all', active: true }]);
    return list.find((c) => c.active && c.code.toUpperCase() === clean && (c.applies_to === 'all' || c.applies_to === scope)) || null;
  },

  async getCoupons() {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient.from('coupons').select('*').order('created_at', { ascending: false });
      if (!error && data) return data;
    }
    return readLocal('alma_v1_coupons', []);
  },

  async saveCoupon(coupon) {
    const payload = {
      code: String(coupon.code || '').trim().toUpperCase().replace(/\s+/g, ''),
      description: String(coupon.description || '').trim(),
      discount_percent: Math.min(100, Math.max(1, Number(coupon.discount_percent) || 10)),
      applies_to: coupon.applies_to || 'all',
      max_uses: coupon.max_uses ? Number(coupon.max_uses) : null,
      expires_at: coupon.expires_at || null,
      active: coupon.active !== false
    };
    if (this.isCloud()) {
      if (coupon.id) {
        const { data, error } = await supabaseClient.from('coupons').update(payload).eq('id', coupon.id).select().single();
        if (error) throw new Error(error.message);
        return data;
      }
      const { data, error } = await supabaseClient.from('coupons').insert(payload).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal('alma_v1_coupons', []);
    list.unshift({ id: uid('cup'), used_count: 0, ...payload });
    writeLocal('alma_v1_coupons', list);
    return payload;
  },

  async deleteCoupon(id) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('coupons').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    writeLocal('alma_v1_coupons', readLocal('alma_v1_coupons', []).filter((c) => c.id !== id));
  },

  // ---------- COURSES & BEFORE/AFTER GALLERY ----------
  async getCourses(includeInactive = false) {
    if (this.isCloud()) {
      let q = supabaseClient.from('courses').select('*').order('created_at', { ascending: false });
      if (!includeInactive) q = q.eq('active', true);
      const { data, error } = await q;
      if (!error && data) return data;
    }
    return readLocal('alma_v1_courses', []);
  },

  async saveCourse(course) {
    const payload = {
      title: String(course.title || '').trim(),
      subtitle: String(course.subtitle || '').trim(),
      description: String(course.description || '').trim(),
      duration_text: String(course.duration_text || '').trim(),
      modality: String(course.modality || 'Presencial en Concepción').trim(),
      next_date: String(course.next_date || '').trim(),
      price: Number(course.price) || 0,
      image_url: course.image_url || '',
      featured: course.featured !== false,
      active: course.active !== false
    };
    if (this.isCloud()) {
      if (course.id) {
        const { data, error } = await supabaseClient.from('courses').update(payload).eq('id', course.id).select().single();
        if (error) throw new Error(error.message);
        return data;
      }
      const { data, error } = await supabaseClient.from('courses').insert(payload).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal('alma_v1_courses', []);
    list.unshift({ id: uid('crs'), ...payload });
    writeLocal('alma_v1_courses', list);
    return payload;
  },

  async deleteCourse(id) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('courses').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    writeLocal('alma_v1_courses', readLocal('alma_v1_courses', []).filter((c) => c.id !== id));
  },

  async getGallery(includeInactive = false) {
    if (this.isCloud()) {
      let q = supabaseClient.from('gallery_items').select('*').order('created_at', { ascending: false });
      if (!includeInactive) q = q.eq('active', true);
      const { data, error } = await q;
      if (!error && data) return data;
    }
    return readLocal('alma_v1_gallery', []);
  },

  async saveGalleryItem(item) {
    const payload = {
      title: String(item.title || '').trim(),
      category: String(item.category || 'Tratamientos Faciales').trim(),
      description: String(item.description || '').trim(),
      before_image_url: item.before_image_url || '',
      after_image_url: item.after_image_url || '',
      featured: item.featured !== false,
      active: item.active !== false
    };
    if (this.isCloud()) {
      if (item.id) {
        const { data, error } = await supabaseClient.from('gallery_items').update(payload).eq('id', item.id).select().single();
        if (error) throw new Error(error.message);
        return data;
      }
      const { data, error } = await supabaseClient.from('gallery_items').insert(payload).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal('alma_v1_gallery', []);
    list.unshift({ id: uid('gal'), ...payload });
    writeLocal('alma_v1_gallery', list);
    return payload;
  },

  async deleteGalleryItem(id) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('gallery_items').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    writeLocal('alma_v1_gallery', readLocal('alma_v1_gallery', []).filter((g) => g.id !== id));
  },

  // ---------- CLINICAL PROGRESS PHOTOS (PRIVATE BUCKET) ----------
  async uploadClinicalPhoto(file, clientId) {
    if (!file) return '';
    if (this.isCloud()) {
      const ext = file.name.split('.').pop().toLowerCase() || 'jpg';
      const path = `${clientId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const { error } = await supabaseClient.storage.from('alma-clinical').upload(path, file, {
        contentType: file.type,
        upsert: true
      });
      if (error) throw new Error(error.message);
      return path;
    }
    return this.uploadImage(file, 'clinical');
  },

  async getSignedClinicalUrl(path) {
    if (!path) return '';
    if (path.startsWith('data:') || path.startsWith('http')) return path;
    if (this.isCloud()) {
      const { data, error } = await supabaseClient.storage.from('alma-clinical').createSignedUrl(path, 3600);
      if (!error && data?.signedUrl) return data.signedUrl;
    }
    return '';
  },

  async getClientProgress(clientId) {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient
        .from('client_progress')
        .select('*')
        .eq('client_id', clientId)
        .order('session_date', { ascending: false })
        .order('session_number', { ascending: false });
      if (!error && data) {
        for (const row of data) {
          row.signed_url = row.photo_path ? await this.getSignedClinicalUrl(row.photo_path) : '';
        }
        return data;
      }
    }
    return readLocal('alma_v1_progress', []).filter((x) => x.client_id === clientId);
  },

  async saveClientProgress(entry) {
    const payload = {
      client_id: entry.client_id,
      session_date: entry.session_date || new Date().toISOString().slice(0, 10),
      session_number: Number(entry.session_number) || 1,
      treatment_name: String(entry.treatment_name || '').trim(),
      zone: String(entry.zone || '').trim(),
      measurements: String(entry.measurements || '').trim(),
      device_params: String(entry.device_params || '').trim(),
      notes: String(entry.notes || '').trim(),
      photo_path: entry.photo_path || ''
    };
    if (this.isCloud()) {
      const { data, error } = await supabaseClient.from('client_progress').insert(payload).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal('alma_v1_progress', []);
    const created = { id: uid('prg'), signed_url: payload.photo_path, ...payload };
    list.unshift(created);
    writeLocal('alma_v1_progress', list);
    return created;
  },

  async deleteClientProgress(id) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('client_progress').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    writeLocal('alma_v1_progress', readLocal('alma_v1_progress', []).filter((x) => x.id !== id));
  },

  // ---------- DIGITAL CONSENTS & ANAMNESIS ----------
  async getClientConsents(clientId) {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient
        .from('client_consents')
        .select('*')
        .eq('client_id', clientId)
        .order('signed_at', { ascending: false });
      if (!error && data) return data;
    }
    return readLocal('alma_v1_consents', []).filter((x) => x.client_id === clientId);
  },

  async saveClientConsent(consent) {
    const payload = {
      client_id: consent.client_id,
      client_name: String(consent.client_name || '').trim(),
      client_dni: String(consent.client_dni || '').trim(),
      treatment_category: String(consent.treatment_category || '').trim(),
      answers_json: consent.answers_json || {},
      signature_data_url: consent.signature_data_url || ''
    };
    if (this.isCloud()) {
      const { data, error } = await supabaseClient.from('client_consents').insert(payload).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal('alma_v1_consents', []);
    const created = { id: uid('cns'), signed_at: new Date().toISOString(), ...payload };
    list.unshift(created);
    writeLocal('alma_v1_consents', list);
    return created;
  },

  // ---------- SCHEDULE BLOCKS ----------
  async getScheduleBlocks() {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient
        .from('schedule_blocks')
        .select('*')
        .order('block_date', { ascending: true })
        .order('start_time', { ascending: true });
      if (!error && data) return data;
    }
    return readLocal('alma_v1_blocks', []);
  },

  async saveScheduleBlock(block) {
    const payload = {
      professional_id: block.professional_id || null,
      professional_name: block.professional_name || 'Todo el local',
      block_date: block.block_date,
      start_time: block.start_time || '08:00',
      end_time: block.end_time || '20:00',
      reason: String(block.reason || 'Bloqueado').trim()
    };
    if (this.isCloud()) {
      const { data, error } = await supabaseClient.from('schedule_blocks').insert(payload).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal('alma_v1_blocks', []);
    const created = { id: uid('blk'), ...payload };
    list.push(created);
    writeLocal('alma_v1_blocks', list);
    return created;
  },

  async deleteScheduleBlock(id) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('schedule_blocks').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    writeLocal('alma_v1_blocks', readLocal('alma_v1_blocks', []).filter((x) => x.id !== id));
  },

  // ---------- EXPENSES ----------
  async getExpenses() {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient
        .from('expenses')
        .select('*')
        .order('expense_date', { ascending: false });
      if (!error && data) return data;
    }
    return readLocal('alma_v1_expenses', []);
  },

  async saveExpense(exp) {
    const payload = {
      expense_date: exp.expense_date || new Date().toISOString().slice(0, 10),
      category: exp.category || 'insumos',
      description: String(exp.description || '').trim(),
      amount: Number(exp.amount) || 0,
      payment_method: exp.payment_method || 'transferencia'
    };
    if (this.isCloud()) {
      const { data, error } = await supabaseClient.from('expenses').insert(payload).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal('alma_v1_expenses', []);
    const created = { id: uid('exp'), ...payload };
    list.unshift(created);
    writeLocal('alma_v1_expenses', list);
    return created;
  },

  async deleteExpense(id) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('expenses').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    writeLocal('alma_v1_expenses', readLocal('alma_v1_expenses', []).filter((x) => x.id !== id));
  },

  // ---------- PUBLIC CLIENT PORTAL ----------
  async lookupClientPortal(query) {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient.rpc('lookup_client_portal', { p_query: String(query || '').trim() });
      if (error) throw new Error(error.message);
      return data || { appointments: [], packs: [] };
    }
    return { appointments: [], packs: [] };
  },

  // ---------- STAFF ROLES, TIME CLOCK, CHECKLISTS & CABIN SUPPLIES ----------
  async getCurrentStaffProfile() {
    const session = await this.getSession();
    const email = (session?.user?.email || 'admin@almaestetica.local').toLowerCase();
    if (!this.isCloud()) {
      return { email, full_name: 'Administrador Local', role: 'owner', professional_id: null, professional_name: '', monthly_turns_goal: 30, monthly_revenue_goal: 0 };
    }
    const { data: role } = await supabaseClient.rpc('get_my_staff_role');
    const { data: row } = await supabaseClient
      .from('staff_users')
      .select('*')
      .ilike('email', email)
      .maybeSingle();
    if (row) return { ...row, role: role || row.role };
    return {
      email,
      full_name: email.split('@')[0],
      role: role || 'owner',
      professional_id: null,
      professional_name: '',
      monthly_turns_goal: 30,
      monthly_revenue_goal: 0
    };
  },

  async getStaffUsers() {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient.from('staff_users').select('*').order('role').order('full_name');
      if (!error && data) return data;
    }
    return readLocal('alma_v1_staff_users', []);
  },

  async saveStaffUser(u) {
    const payload = {
      id: u.id || undefined,
      email: String(u.email || '').trim().toLowerCase(),
      password: String(u.password || '').trim(),
      full_name: String(u.full_name || '').trim(),
      role: u.role || 'staff',
      professional_id: u.professional_id || null,
      professional_name: u.professional_name || '',
      monthly_turns_goal: Number(u.monthly_turns_goal ?? 30),
      monthly_revenue_goal: Number(u.monthly_revenue_goal ?? 0),
      active: u.active !== false
    };
    if (this.isCloud()) {
      const { data: sessData } = await supabaseClient.auth.getSession();
      const accessToken = sessData?.session?.access_token;
      const { url, anonKey } = getCloudConfig();
      const resp = await fetch(`${url}/functions/v1/manage-staff-auth`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: anonKey,
          Authorization: `Bearer ${accessToken}`
        },
        body: JSON.stringify(payload)
      });
      const json = await resp.json();
      if (!resp.ok || json.error) {
        throw new Error(json.error || 'No se pudo guardar el usuario y contraseña.');
      }
      return json;
    }
    const list = readLocal('alma_v1_staff_users', []);
    list.push({ id: uid('stf'), ...payload });
    writeLocal('alma_v1_staff_users', list);
    return { ok: true, authStatus: 'created', user: payload };
  },

  async deleteStaffUser(id) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('staff_users').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    writeLocal('alma_v1_staff_users', readLocal('alma_v1_staff_users', []).filter((x) => x.id !== id));
  },

  // Time Clock
  async getTimeClock(limit = 120) {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient
        .from('time_clock')
        .select('*')
        .order('clock_in', { ascending: false })
        .limit(limit);
      if (!error && data) return data;
    }
    return readLocal('alma_v1_time_clock', []);
  },

  async clockIn(email, staffName, notes = '') {
    const payload = {
      user_email: String(email || '').toLowerCase(),
      staff_name: staffName || email,
      work_date: new Date().toISOString().slice(0, 10),
      clock_in: new Date().toISOString(),
      notes: String(notes || '').trim()
    };
    if (this.isCloud()) {
      const { data, error } = await supabaseClient.from('time_clock').insert(payload).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal('alma_v1_time_clock', []);
    const created = { id: uid('clk'), clock_out: null, worked_minutes: 0, ...payload };
    list.unshift(created);
    writeLocal('alma_v1_time_clock', list);
    return created;
  },

  async clockOut(entry) {
    const out = new Date();
    const start = new Date(entry.clock_in);
    const worked = Math.max(1, Math.round((out.getTime() - start.getTime()) / 60000));
    const patch = { clock_out: out.toISOString(), worked_minutes: worked };
    if (this.isCloud()) {
      const { data, error } = await supabaseClient.from('time_clock').update(patch).eq('id', entry.id).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal('alma_v1_time_clock', []);
    const idx = list.findIndex((x) => x.id === entry.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...patch };
      writeLocal('alma_v1_time_clock', list);
    }
    return patch;
  },

  // Daily Checklists
  async getChecklistTemplates() {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient
        .from('checklist_templates')
        .select('*')
        .eq('active', true)
        .order('sort_order', { ascending: true });
      if (!error && data) return data;
    }
    return readLocal('alma_v1_chk_tpl', []);
  },

  async saveChecklistTemplate(tpl) {
    const payload = {
      shift: tpl.shift || 'apertura',
      task_title: String(tpl.task_title || '').trim(),
      sort_order: Number(tpl.sort_order ?? 10),
      active: true
    };
    if (this.isCloud()) {
      const { data, error } = await supabaseClient.from('checklist_templates').insert(payload).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal('alma_v1_chk_tpl', []);
    list.push({ id: uid('cht'), ...payload });
    writeLocal('alma_v1_chk_tpl', list);
    return payload;
  },

  async deleteChecklistTemplate(id) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('checklist_templates').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    writeLocal('alma_v1_chk_tpl', readLocal('alma_v1_chk_tpl', []).filter((x) => x.id !== id));
  },

  async getChecklistLogs(dateISO) {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient
        .from('checklist_logs')
        .select('*')
        .eq('log_date', dateISO)
        .order('completed_at', { ascending: false });
      if (!error && data) return data;
    }
    return readLocal('alma_v1_chk_logs', []).filter((l) => l.log_date === dateISO);
  },

  async toggleChecklistTask(tpl, dateISO, completedBy, completedEmail, existingLog) {
    if (existingLog) {
      if (this.isCloud()) {
        const { error } = await supabaseClient.from('checklist_logs').delete().eq('id', existingLog.id);
        if (error) throw new Error(error.message);
        return false;
      }
      writeLocal('alma_v1_chk_logs', readLocal('alma_v1_chk_logs', []).filter((l) => l.id !== existingLog.id));
      return false;
    }
    const payload = {
      template_id: tpl.id,
      task_title: tpl.task_title,
      shift: tpl.shift,
      log_date: dateISO,
      completed_by: completedBy,
      completed_email: String(completedEmail || '').toLowerCase()
    };
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('checklist_logs').insert(payload);
      if (error) throw new Error(error.message);
      return true;
    }
    const list = readLocal('alma_v1_chk_logs', []);
    list.push({ id: uid('chl'), completed_at: new Date().toISOString(), ...payload });
    writeLocal('alma_v1_chk_logs', list);
    return true;
  },

  // Cabin Supplies
  async getCabinSupplies() {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient
        .from('cabin_supplies')
        .select('*')
        .order('supply_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(120);
      if (!error && data) return data;
    }
    return readLocal('alma_v1_supplies', []);
  },

  async saveCabinSupply(sup) {
    const payload = {
      supply_date: sup.supply_date || new Date().toISOString().slice(0, 10),
      staff_name: sup.staff_name,
      staff_email: String(sup.staff_email || '').toLowerCase(),
      item_name: String(sup.item_name || '').trim(),
      quantity: Number(sup.quantity) || 1,
      unit: String(sup.unit || 'unidad').trim(),
      estimated_cost: Number(sup.estimated_cost) || 0,
      notes: String(sup.notes || '').trim()
    };
    if (this.isCloud()) {
      const { data, error } = await supabaseClient.from('cabin_supplies').insert(payload).select().single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal('alma_v1_supplies', []);
    list.unshift({ id: uid('sup'), ...payload });
    writeLocal('alma_v1_supplies', list);
    return payload;
  },

  async deleteCabinSupply(id) {
    if (this.isCloud()) {
      const { error } = await supabaseClient.from('cabin_supplies').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    writeLocal('alma_v1_supplies', readLocal('alma_v1_supplies', []).filter((x) => x.id !== id));
  },

  async updateOrder(id, patch) {
    if (this.isCloud()) {
      const { data, error } = await supabaseClient
        .from('orders')
        .update(patch)
        .eq('id', id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    }
    const list = readLocal(STORAGE_KEYS.orders, []);
    const idx = list.findIndex((o) => o.id === id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...patch };
      writeLocal(STORAGE_KEYS.orders, list);
      return list[idx];
    }
    return null;
  },

  // ---------- BACKUP ----------
  async exportBackup() {
    return {
      exported_at: new Date().toISOString(),
      settings: await this.getSettings(),
      professionals: await this.getProfessionals(true),
      services: await this.getServices(true),
      equipment: await this.getEquipment(true),
      products: await this.getProducts(true),
      appointments: await this.getAppointments(),
      orders: await this.getOrders(),
      clients: await this.getClients(),
      client_packs: await this.getClientPacks(),
      stock_movements: await this.getStockMovements(),
      coupons: await this.getCoupons(),
      courses: await this.getCourses(true),
      gallery_items: await this.getGallery(true)
    };
  },

  resetLocalDemo() {
    Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
    ensureLocalSeed();
  }
};
