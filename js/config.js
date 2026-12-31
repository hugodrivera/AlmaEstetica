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

// ============================================================================
// Formateo Automático de Nombres, Servicios, Categorías y Teléfonos (Argentina)
// ============================================================================

const ES_NAME_CONNECTORS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'da', 'do', 'dos', 'das', 'van', 'von']);
const ES_LOWER_WORDS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'en', 'con', 'por', 'para', 'a', 'al', 'o', 'u', 'hasta', 'una', 'un', 'sin']);

const SERVICE_WORD_FIXES = {
  hifu: 'HIFU',
  '25d': '25D',
  led: 'LED',
  prn: 'PRN',
  rf: 'RF',
  fps: 'FPS',
  morpheus: 'Morpheus',
  morpheus8: 'Morpheus 8',
  exo: 'EXO',
  reset: 'Reset',
  glow: 'Glow',
  up: 'Up',
  shine: 'Shine',
  firminess: 'Firminess',
  radiant: 'Radiant',
  dermalift: 'Dermalift',
  hidralips: 'Hidralips',
  body: 'Body',
  vela: 'Vela',
  slim: 'Slim',
  crio: 'Crio',
  move: 'Move',
  hair: 'Hair',
  recovery: 'Recovery',
  golden: 'Golden',
  premium: 'Premium',
  teen: 'Teen',
  doc: 'Doc',
  hollywood: 'Hollywood',
  yellow: 'Yellow',
  yelow: 'Yellow',
  peel: 'Peel',
  peeling: 'Peeling',
  peelig: 'Peeling',
  spa: 'Spa',
  coreano: 'Coreano',
  expres: 'Express',
  express: 'Express',
  extenciones: 'Extensiones',
  extensiones: 'Extensiones',
  clasicas: 'clásicas',
  ondulacion: 'Ondulación',
  microblanding: 'Microblading',
  depilacion: 'Depilación',
  laser: 'Láser',
  lase: 'Láser',
  lipolaser: 'Lipoláser',
  cvado: 'cavado',
  gluteos: 'glúteos',
  linfatico: 'Linfático',
  quirurgico: 'Quirúrgico',
  ultracavictacion: 'Ultracavitación',
  ultracavitacion: 'Ultracavitación',
  radiodiofrecuencia: 'Radiofrecuencia',
  electroestimulacion: 'Electroestimulación',
  criolipolisis: 'Criolipólisis',
  despigmentacion: 'Despigmentación',
  basica: 'Básica',
  extraccion: 'Extracción',
  micropigmentacion: 'Micropigmentación',
  recuperacion: 'Recuperación',
  lesion: 'lesión',
  omoplato: 'omóplato',
  sesion: 'sesión',
  metodo: 'Método',
  microespiculas: 'Microespículas',
  salmon: 'Salmón',
  remocion: 'Remoción',
  vacumterapia: 'Vacumterapia',
  vacum: 'Vacum',
  pos: 'Post',
  post: 'Post',
  depi: 'Depi',
  mujer: 'Mujer',
  hombre: 'Hombre',
  combo: 'Combo',
  pack: 'Pack'
};

const CATEGORY_WORD_FIXES = {
  hifu: 'HIFU',
  '25d': '25D',
  led: 'LED',
  rf: 'RF',
  depilacion: 'Depilación',
  laser: 'Láser',
  remocion: 'Remoción',
  pestanas: 'Pestañas'
};

function cleanSpaces(str) {
  return String(str || '').replace(/\s+/g, ' ').trim();
}

export function normalizeSearchText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function titleCaseEs(str) {
  const s = cleanSpaces(str);
  if (!s) return '';
  return s
    .split(' ')
    .map((word, idx) => {
      const lw = word.toLowerCase();
      if (idx > 0 && ES_NAME_CONNECTORS.has(lw)) return lw;
      return lw
        .split(/([-'])/)
        .map((part) => (part === '-' || part === "'" || !part ? part : part.charAt(0).toUpperCase() + part.slice(1)))
        .join('');
    })
    .join(' ');
}

export function formatPersonName(firstName, lastName) {
  const first = titleCaseEs(firstName);
  const last = cleanSpaces(lastName).toUpperCase();
  if (last && first) return `${last}, ${first}`;
  if (last) return last;
  return first;
}

export function parsePersonName(fullName) {
  const s = cleanSpaces(fullName);
  if (!s) return { lastName: '', firstName: '' };
  if (s.includes(',')) {
    const [last, ...rest] = s.split(',');
    return { lastName: cleanSpaces(last), firstName: cleanSpaces(rest.join(',')) };
  }
  const parts = s.split(' ');
  if (parts.length === 1) return { lastName: '', firstName: parts[0] };
  return { lastName: parts[parts.length - 1], firstName: parts.slice(0, -1).join(' ') };
}

export function formatFullNameInput(raw) {
  const s = cleanSpaces(raw);
  if (!s) return '';
  if (s.includes(',')) {
    const { lastName, firstName } = parsePersonName(s);
    return formatPersonName(firstName, lastName);
  }
  const parts = s.split(' ');
  if (parts.length === 1) return titleCaseEs(parts[0]);
  return formatPersonName(parts.slice(0, -1).join(' '), parts[parts.length - 1]);
}

export function normalizeArPhone(raw) {
  const s = String(raw || '').trim();
  let digits = s.replace(/\D/g, '');
  if (!digits) return { display: '', normalized: '' };
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 10 && ['1', '2', '3'].includes(digits[0])) {
    digits = '54' + digits;
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = '54' + digits.slice(1);
  } else if (digits.length === 11 && digits.startsWith('9') && ['1', '2', '3'].includes(digits[1])) {
    digits = '54' + digits;
  }
  return { display: `+${digits}`, normalized: digits };
}

export function formatCategoryName(raw) {
  const s = cleanSpaces(raw);
  if (!s) return 'Otros';
  return s
    .split(' ')
    .map((word, idx) => {
      const lw = word.toLowerCase();
      if (word === '·' || word === '/' || word === '-' || word === '&') return word;
      if (CATEGORY_WORD_FIXES[lw]) return CATEGORY_WORD_FIXES[lw];
      if (idx > 0 && ES_LOWER_WORDS.has(lw)) return lw;
      return lw.charAt(0).toUpperCase() + lw.slice(1);
    })
    .join(' ');
}

export function formatServiceName(raw) {
  let s = cleanSpaces(raw);
  if (!s) return '';
  s = s
    .replace(/\bmas\b/gi, '+')
    .replace(/\s*\+\s*/g, ' + ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/([A-Za-zÁÉÍÓÚÑáéíóúñ0-9])\(/g, '$1 (')
    .replace(/\s+/g, ' ')
    .trim();

  const tokens = s.split(/(\s+|[,()+!:])/);
  const out = [];
  let wordIdx = 0;

  for (const tok of tokens) {
    if (!tok || /^(\s+|[,()+!:])$/.test(tok)) {
      out.push(tok);
      continue;
    }
    const low = tok.toLowerCase();
    const prevNonSpace = [...out].reverse().find((t) => t && !/^\s+$/.test(t)) || '';
    if (/^x\d+$/i.test(low)) {
      out.push(low);
    } else if (SERVICE_WORD_FIXES[low]) {
      let fixed = SERVICE_WORD_FIXES[low];
      if (wordIdx === 0 || prevNonSpace === '+' || prevNonSpace === ':' || prevNonSpace === '(') {
        fixed = fixed.charAt(0).toUpperCase() + fixed.slice(1);
      }
      out.push(fixed);
    } else if (wordIdx > 0 && ES_LOWER_WORDS.has(low) && prevNonSpace !== '(' && prevNonSpace !== ':') {
      out.push(low);
    } else if (wordIdx === 0 || prevNonSpace === '+' || prevNonSpace === ':' || prevNonSpace === '(') {
      out.push(low.charAt(0).toUpperCase() + low.slice(1));
    } else {
      out.push(low);
    }
    wordIdx += 1;
  }
  return out.join('').replace(/\s+/g, ' ').trim();
}

const KNOWN_BRANDS = {
  'tierra sagrada': 'Tierra Sagrada',
  sueltos: 'Sueltos',
  sphirus: 'Saphirus',
  saphyrus: 'Saphirus',
  saphirus: 'Saphirus',
  'sagrada madre': 'Sagrada Madre',
  'sacred scents': 'Sacred Scents',
  ambar: 'Ámbar',
  lidherma: 'Lidherma',
  idraet: 'Idraet',
  'amiin by idraet': 'Amiin by Idraet',
  'la roche-posay': 'La Roche-Posay',
  'the ordinary.': 'The Ordinary',
  'the ordinary': 'The Ordinary',
  'alma skin': 'Alma Skin',
  medicube: 'Medicube',
  exel: 'Exel',
  novamed: 'Novamed',
  'cera ve': 'CeraVe',
  cerave: 'CeraVe',
  depimiel: 'Depimiel',
  isdin: 'ISDIN',
  vichy: 'Vichy',
  eucerin: 'Eucerin',
  kiki: 'Kiki',
  artistry: 'Artistry',
  'doc glove': 'Doc Glove',
  'beauty now': 'Beauty Now',
  icono: 'Ícono',
  suvanza: 'Suvanza',
  'alma beauty': 'Alma Beauty',
  'alma estetica': 'Alma Estética',
  eloise: 'Eloise',
  revlon: 'Revlon',
  maybelline: 'Maybelline',
  ktex: 'Ktex'
};

const PRODUCT_WORD_FIXES = {
  '4d': '4D',
  b3: 'B3',
  b5: 'B5',
  'b5+': 'B5+',
  b12: 'B12',
  'b12+': 'B12+',
  'n12+': 'B12+',
  q10: 'Q10',
  uv: 'UV',
  uvmune: 'UVmune',
  pdrn: 'PDRN',
  nad: 'NAD',
  isdin: 'ISDIN',
  fps: 'FPS',
  spf: 'SPF',
  'a+': 'A+',
  '50+': '50+',
  c: 'C',
  e: 'E',
  m: 'M',
  s: 'S',
  insienso: 'Incienso',
  incienso: 'Incienso',
  sadalo: 'Sándalo',
  sandalo: 'Sándalo',
  indu: 'Hindú',
  hindu: 'Hindú',
  limon: 'Limón',
  energia: 'Energía',
  chacras: 'Chakras',
  arruda: 'Ruda',
  ambar: 'Ámbar',
  rocio: 'Rocío',
  hiervas: 'Hierbas',
  jjoba: 'Jojoba',
  roship: 'Rosehip',
  reverastrol: 'Resveratrol',
  glycolyc: 'Glycolic',
  hidrating: 'Hydrating',
  photosging: 'Photoaging',
  contro: 'Control',
  nutricion: 'Nutrición',
  jabon: 'Jabón',
  liquido: 'Líquido',
  emulsion: 'Emulsión',
  tonico: 'Tónico',
  karite: 'Karité',
  hialuronico: 'Hialurónico',
  acido: 'Ácido',
  salicilico: 'Salicílico',
  glicolico: 'Glicólico',
  colageno: 'Colágeno',
  cabsula: 'Cápsulas',
  cabsulas: 'Cápsulas',
  curcuma: 'Cúrcuma',
  magnecio: 'Magnesio',
  mascara: 'Máscara',
  boul: 'Bowl',
  tolla: 'Toalla',
  bicha: 'Vincha',
  orsi: 'Ursi',
  serum: 'Sérum',
  vitamina: 'Vitamina',
  cerave: 'CeraVe',
  'reti-c': 'Reti-C',
  'ferulic-c': 'Ferulic-C',
  'gel-crema': 'Gel-Crema',
  'niacinamide+': 'Niacinamide+',
  'collagen+': 'Collagen+',
  'exosome+': 'Exosome+'
};

export function formatBrandName(raw) {
  const s = cleanSpaces(raw);
  if (!s) return '';
  const key = normalizeSearchText(s);
  if (KNOWN_BRANDS[key]) return KNOWN_BRANDS[key];
  return titleCaseEs(s);
}

export function formatProductFormat(raw) {
  const s = cleanSpaces(raw);
  if (!s) return '';
  if (/^\d+\s*mlg$/i.test(s)) return s.replace(/\s*mlg$/i, ' ml');
  if (/^\d+(?:[.,]\d+)?\s*ml$/i.test(s)) return s.replace(/\s*ml$/i, ' ml');
  if (/^\d+(?:[.,]\d+)?\s*g$/i.test(s)) return s.replace(/\s*g$/i, ' g');
  if (/^\d+\s*u$/i.test(s)) return s.replace(/\s*u$/i, ' unidades');
  if (/^\d+\s*unidades$/i.test(s)) return s.replace(/\s*unidades$/i, ' unidades');
  if (/^1\s*unidad$/i.test(s) || /^unidad$/i.test(s)) return '1 unidad';
  if (/^caja\s*x\s*\d+$/i.test(s)) return s.replace(/^caja\s*x\s*(\d+)$/i, 'Caja x$1');
  return titleCaseEs(s);
}

export function formatProductName(raw) {
  let s = cleanSpaces(raw);
  if (!s) return '';
  s = s
    .replace(/\s*\+\s*(?=\w)/g, ' + ')
    .replace(/\b([A-Za-z0-9]+)\s*\+(?=\s|$)/g, '$1+')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/([A-Za-zÁÉÍÓÚÑáéíóúñ0-9])\(/g, '$1 (')
    .replace(/\s+/g, ' ')
    .trim();

  const tokens = s.split(/(\s+|[,()&:\/—])/);
  const out = [];
  let wordIdx = 0;

  for (const tok of tokens) {
    if (!tok || /^(\s+|[,()&:\/—])$/.test(tok)) {
      out.push(tok);
      continue;
    }
    if (tok === '+') {
      out.push('+');
      continue;
    }
    const low = tok.toLowerCase();
    const prevNonSpace = [...out].reverse().find((t) => t && !/^\s+$/.test(t)) || '';
    if (/^x\d+$/i.test(low)) {
      out.push(low);
    } else if (PRODUCT_WORD_FIXES[low]) {
      out.push(PRODUCT_WORD_FIXES[low]);
    } else if (wordIdx > 0 && ES_LOWER_WORDS.has(low) && prevNonSpace !== '(' && prevNonSpace !== '—') {
      out.push(low);
    } else {
      out.push(low.charAt(0).toUpperCase() + low.slice(1));
    }
    wordIdx += 1;
  }
  return out.join('').replace(/\s+/g, ' ').trim();
}
