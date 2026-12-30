// ============================================================================
// Configuración de Alma Estética
// Si dejás SUPABASE_URL y SUPABASE_ANON_KEY vacíos, la web funciona en modo
// local (guardando todo en el navegador) para que pruebes el 100% al instante.
// Cuando pegues tus claves de Supabase (acá o desde Panel Admin -> Nube),
// se conecta automáticamente a tu base de datos en la nube.
// ============================================================================

export const DEFAULT_CONFIG = {
  SUPABASE_URL: 'https://vcvlwvnhzzcwoqzfismk.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_VOvo9wSjVgX5ChG8hL-BLA__fswlWEo',
  ADMIN_LOCAL_PIN: 'alma2026'
};

export function getCloudConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem('alma_cloud_config') || '{}');
    return {
      url: (saved.url || DEFAULT_CONFIG.SUPABASE_URL || '').trim(),
      anonKey: (saved.anonKey || DEFAULT_CONFIG.SUPABASE_ANON_KEY || '').trim()
    };
  } catch {
    return {
      url: DEFAULT_CONFIG.SUPABASE_URL,
      anonKey: DEFAULT_CONFIG.SUPABASE_ANON_KEY
    };
  }
}

export function saveCloudConfig(url, anonKey) {
  localStorage.setItem(
    'alma_cloud_config',
    JSON.stringify({ url: (url || '').trim(), anonKey: (anonKey || '').trim() })
  );
}

export function clearCloudConfig() {
  localStorage.removeItem('alma_cloud_config');
}

export function formatARS(amount) {
  const num = Number(amount) || 0;
  if (num === 0) return 'Gratis';
  return '$' + Math.round(num).toLocaleString('es-AR');
}

export function formatDuration(minutes) {
  const m = Number(minutes) || 0;
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h} h ${rem} min` : `${h} h`;
}

export function generateCode(prefix = 'ALMA') {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${code}`;
}

export function cleanWhatsAppUrl(phone, message) {
  const digits = String(phone || '543813314511').replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
