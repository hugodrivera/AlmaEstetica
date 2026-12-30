// ============================================================================
// Capa de Datos Unificada: Supabase (Nube) + LocalStorage (Demo / Offline)
// ============================================================================

import { getCloudConfig, DEFAULT_CONFIG } from './config.js';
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
      category: String(srv.category || 'OTROS').trim(),
      name: String(srv.name || '').trim(),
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
    const payload = {
      category: String(prod.category || 'Alma Skin · Facial').trim(),
      name: String(prod.name || '').trim(),
      description: String(prod.description || '').trim(),
      price: Number(prod.price) || 0,
      compare_price: prod.compare_price ? Number(prod.compare_price) : null,
      stock: Number(prod.stock ?? 0),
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

  async uploadImage(file, folder = 'media') {
    if (!file) return '';
    if (this.isCloud()) {
      const ext = file.name.split('.').pop().toLowerCase() || 'jpg';
      const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const { error } = await supabaseClient.storage.from('alma-media').upload(path, file, {
        contentType: file.type,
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
      reader.readAsDataURL(file);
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
      products: await this.getProducts(true),
      appointments: await this.getAppointments(),
      orders: await this.getOrders()
    };
  },

  resetLocalDemo() {
    Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
    ensureLocalSeed();
  }
};
