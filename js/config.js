// ===================================================
// SRT MOTORS - CONFIGURAÇÃO DAS APIS E CREDENCIAIS
// ===================================================

const DEFAULT_CONFIG = {
  SUPABASE_URL: "SUA_URL_DO_SUPABASE",
  SUPABASE_ANON_KEY: "sb_secret__hVlJYXCmNCHioErAD3bpw_NW_oYM2J",
  DISCORD_WEBHOOK_URL: "https://discord.com/api/webhooks/1529193833252786278/LnUJmPBVseSMAaxSCyEvA_m-hdC6nFRyoEzphAz9XAVn4oOWYbSInNVkqFarOVqXFVfm",
  DISCORD_BOT_TOKEN: ""
};

// ------------------------------------------------------------------
// Carrega configurações salvas do localStorage (sincronamente)
// ------------------------------------------------------------------
let savedConfig = {};
try {
  const stored = window.localStorage.getItem('srt_admin_config');
  if (stored) {
    savedConfig = JSON.parse(stored);
  }
} catch (e) {
  console.warn("Não foi possível carregar as configurações locais.");
}

const CONFIG = { ...DEFAULT_CONFIG, ...savedConfig };

const STORAGE_KEY = "srt_motors_participantes";

// ------------------------------------------------------------------
// Carrega do servidor local APENAS se estiver rodando localmente
// Em produção (Vercel), usa somente localStorage + DEFAULT_CONFIG
// ------------------------------------------------------------------
const _isLocal = window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';

if (_isLocal) {
  (async function sincronizarConfigDoServidor() {
    try {
      const res = await fetch('http://127.0.0.1:8001/api/config');
      if (!res.ok) return;
      const data = await res.json();

      if (data.sorteio_ativo) {
        window.localStorage.setItem('srt_sorteio_ativo', JSON.stringify(data.sorteio_ativo));
      }
      if (data.admin_config) {
        window.localStorage.setItem('srt_admin_config', JSON.stringify(data.admin_config));
        Object.assign(CONFIG, data.admin_config);
      }
    } catch (e) {
      // Servidor local indisponível — usa localStorage
    }
  })();
}

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------

function isSupabaseConfigured() {
  return Boolean(
    CONFIG.SUPABASE_URL &&
    CONFIG.SUPABASE_URL !== "SUA_URL_DO_SUPABASE" &&
    CONFIG.SUPABASE_ANON_KEY &&
    CONFIG.SUPABASE_ANON_KEY !== "SUA_CHAVE_ANON_PUBLICA"
  );
}

function getLocalParticipants() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch (error) {
    console.warn("Falha ao ler armazenamento local:", error);
    return window.__SRT_PARTICIPANTES || [];
  }
}

function saveLocalParticipants(participantes) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(participantes));
  } catch (error) {
    console.warn("Falha ao salvar armazenamento local (Possível limite excedido):", error);
    try {
      const participantesLeves = participantes.map(p => ({
        ...p,
        comprovante_url: p.comprovante_url && p.comprovante_url.length > 1000 ? "imagem_muito_grande_para_salvar_localmente" : p.comprovante_url
      }));
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(participantesLeves));
    } catch (e2) {
      console.error("Erro crítico ao salvar localmente:", e2);
    }
  }

  window.__SRT_PARTICIPANTES = participantes;
  return participantes;
}

async function uploadComprovante(file) {
  if (window.supabase && isSupabaseConfigured()) {
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;

      const { data: uploadData, error: uploadError } = await supabaseClient.storage
        .from('comprovantes')
        .upload(fileName, file);

      if (!uploadError) {
        const { data: urlData } = supabaseClient.storage.from('comprovantes').getPublicUrl(fileName);
        return urlData.publicUrl;
      }
    } catch (error) {
      console.warn("Falha no upload para Supabase, usando fallback local:", error);
    }
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 800;
        const MAX_HEIGHT = 800;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        // Comprime como JPEG com qualidade 0.7 para ficar leve
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
      img.onerror = () => reject(new Error("Erro ao processar imagem."));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error("Não foi possível ler o comprovante."));
    reader.readAsDataURL(file);
  });
}

async function salvarParticipante(participante) {
  if (window.supabase && isSupabaseConfigured() && supabaseClient) {
    try {
      const { error } = await supabaseClient
        .from('participantes')
        .insert([participante]);

      if (!error) {
        return { ok: true, mode: "supabase" };
      }
    } catch (error) {
      console.warn("Falha ao salvar no Supabase, usando fallback local:", error);
    }
  }

  const participantes = getLocalParticipants();
  participantes.push(participante);
  saveLocalParticipants(participantes);
  return { ok: true, mode: "local" };
}

async function listarParticipantes() {
  if (window.supabase && isSupabaseConfigured() && supabaseClient) {
    try {
      const { data, error } = await supabaseClient.from('participantes').select('*');
      if (!error && data) {
        return data;
      }
    } catch (error) {
      console.warn("Falha ao buscar no Supabase, usando fallback local:", error);
    }
  }

  return getLocalParticipants();
}

const supabaseClient = window.supabase && isSupabaseConfigured()
  ? window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY)
  : null;
