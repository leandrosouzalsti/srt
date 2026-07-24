// ===================================================
// SRT MOTORS - LÓGICA DA PÁGINA DE CONFIGURAÇÃO
// ===================================================

const API_CONFIG_URL = 'http://127.0.0.1:8001/api/config';

// Valores padrão
const DEFAULT_SORTEIO = {
  titulo: "SRT MOTORS",
  desc: "Sorteio Exclusivo de Veículo",
  valor: 1,
  moeda: "KK"
};

/**
 * Carrega configurações: tenta servidor primeiro, depois localStorage.
 */
async function carregarConfiguracoes() {
  try {
    const res = await fetch(API_CONFIG_URL);
    if (res.ok) {
      const data = await res.json();
      if (data && data.sorteio_ativo) {
        window.localStorage.setItem('srt_sorteio_ativo', JSON.stringify(data.sorteio_ativo));
        if (data.admin_config) {
          window.localStorage.setItem('srt_admin_config', JSON.stringify(data.admin_config));
        }
        return {
          sorteio: data.sorteio_ativo,
          admin: data.admin_config || {}
        };
      }
    }
  } catch (e) {
    console.warn('Servidor indisponível, carregando do localStorage:', e.message);
  }

  // Fallback: localStorage
  let sorteio = DEFAULT_SORTEIO;
  let admin = {};

  try {
    const storedSorteio = window.localStorage.getItem('srt_sorteio_ativo');
    if (storedSorteio) sorteio = JSON.parse(storedSorteio);
    const storedAdmin = window.localStorage.getItem('srt_admin_config');
    if (storedAdmin) admin = JSON.parse(storedAdmin);
  } catch (e) { /* ignore */ }

  return { sorteio, admin };
}

/**
 * Salva configurações: envia para o servidor E localStorage.
 */
async function salvarConfiguracoes(sorteioAtivo, webhookUrl) {
  // Salva no localStorage como backup
  window.localStorage.setItem('srt_sorteio_ativo', JSON.stringify(sorteioAtivo));

  let adminConfig = {};
  try {
    const storedAdmin = window.localStorage.getItem('srt_admin_config');
    if (storedAdmin) adminConfig = JSON.parse(storedAdmin);
  } catch (_) {}

  if (webhookUrl) {
    adminConfig.DISCORD_WEBHOOK_URL = webhookUrl;
    window.localStorage.setItem('srt_admin_config', JSON.stringify(adminConfig));
    if (typeof CONFIG !== 'undefined') {
      CONFIG.DISCORD_WEBHOOK_URL = webhookUrl;
    }
  }

  // Tenta salvar no servidor (persistência permanente)
  try {
    let configAtual = {};
    try {
      const getRes = await fetch(API_CONFIG_URL);
      if (getRes.ok) configAtual = await getRes.json();
    } catch (e) { /* usa {} se falhar */ }

    const payload = {
      ...configAtual,
      sorteio_ativo: sorteioAtivo,
      admin_config: adminConfig
    };

    const res = await fetch(API_CONFIG_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (res.ok) {
      return { ok: true, mode: 'servidor' };
    } else {
      console.warn('Servidor retornou erro ao salvar. Dados salvos apenas localmente.');
      return { ok: true, mode: 'local' };
    }
  } catch (e) {
    console.warn('Servidor indisponível. Dados salvos apenas localmente:', e.message);
    return { ok: true, mode: 'local' };
  }
}

// ===================================================
// INICIALIZAÇÃO DA PÁGINA DE CONFIGURAÇÃO
// ===================================================

document.addEventListener('DOMContentLoaded', async () => {
  const sorteioTitulo   = document.getElementById('sorteioTitulo');
  const sorteioDesc     = document.getElementById('sorteioDesc');
  const sorteioValor    = document.getElementById('sorteioValor');
  const sorteioMoeda    = document.getElementById('sorteioMoeda');
  const discordWebhook  = document.getElementById('discordWebhook');
  const configForm      = document.getElementById('configForm');
  const btnZerar        = document.getElementById('btnZerar');
  const statusMsg       = document.getElementById('statusMsg');

  if (statusMsg) {
    statusMsg.textContent = '⏳ Carregando configurações...';
    statusMsg.style.color = 'var(--text-muted)';
  }

  const { sorteio, admin } = await carregarConfiguracoes();

  if (sorteioTitulo)  sorteioTitulo.value  = sorteio.titulo;
  if (sorteioDesc)    sorteioDesc.value    = sorteio.desc;
  if (sorteioValor)   sorteioValor.value   = sorteio.valor;
  if (sorteioMoeda)   sorteioMoeda.value   = sorteio.moeda;
  if (discordWebhook) discordWebhook.value = admin.DISCORD_WEBHOOK_URL || (typeof CONFIG !== 'undefined' ? CONFIG.DISCORD_WEBHOOK_URL : '');

  if (statusMsg) {
    statusMsg.textContent = '✅ Configurações carregadas com sucesso!';
    statusMsg.style.color = 'var(--accent-green)';
    setTimeout(() => { statusMsg.textContent = ''; }, 3000);
  }

  if (configForm) {
    configForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const btnSubmit = configForm.querySelector('button[type="submit"]');
      if (btnSubmit) {
        btnSubmit.disabled  = true;
        btnSubmit.innerText = 'Salvando...';
      }

      const novoSorteio = {
        titulo: sorteioTitulo.value.trim(),
        desc:   sorteioDesc.value.trim(),
        valor:  parseFloat(sorteioValor.value),
        moeda:  sorteioMoeda.value.trim()
      };

      const webhookVal = discordWebhook ? discordWebhook.value.trim() : '';

      const resultado = await salvarConfiguracoes(novoSorteio, webhookVal);

      if (statusMsg) {
        if (resultado.mode === 'servidor') {
          statusMsg.textContent = '✅ Configurações salvas permanentemente!';
          statusMsg.style.color = 'var(--accent-green)';
        } else {
          statusMsg.textContent = '⚠️ Salvo no navegador (servidor offline).';
          statusMsg.style.color = '#f0a500';
        }
        setTimeout(() => { statusMsg.textContent = ''; }, 4000);
      }

      if (btnSubmit) {
        btnSubmit.disabled  = false;
        btnSubmit.innerText = 'Cadastrar / Atualizar Sorteio';
      }
    });
  }

  if (btnZerar) {
    btnZerar.addEventListener('click', async () => {
      const confirmacao1 = confirm("CUIDADO! Você tem certeza que deseja apagar todos os registros de cotas? Esta ação não pode ser desfeita.");
      if (!confirmacao1) return;

      const confirmacao2 = prompt("Para confirmar a exclusão de TUDO, digite a palavra: ZERAR");
      if (confirmacao2 !== "ZERAR") {
        alert("Operação cancelada.");
        return;
      }

      btnZerar.disabled   = true;
      btnZerar.innerText  = "Apagando...";

      try {
        window.localStorage.removeItem("srt_motors_participantes");
        window.__SRT_PARTICIPANTES = [];

        if (window.supabase && isSupabaseConfigured() && supabaseClient) {
          const { error } = await supabaseClient
            .from('participantes')
            .delete()
            .neq('id', '00000000-0000-0000-0000-000000000000');

          if (error) {
            console.error("Erro ao apagar supabase:", error);
            alert("Registros locais foram apagados, mas houve um erro ao tentar limpar o Supabase.");
            btnZerar.disabled  = false;
            btnZerar.innerText = "Zerar Todas as Bases de Dados";
            return;
          }
        }

        alert("Todas as bases foram zeradas com sucesso!");
      } catch (err) {
        console.error("Erro geral ao zerar:", err);
        alert("Ocorreu um erro ao zerar as bases.");
      }

      btnZerar.disabled  = false;
      btnZerar.innerText = "Zerar Todas as Bases de Dados";
    });
  }
});
