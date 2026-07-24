// ===================================================
// SRT MOTORS - LÓGICA DE CADASTRO E DISCORD WEBHOOK
// ===================================================

function updateFileName(input) {
  const fileNameDiv = document.getElementById('fileName');
  const fileTextDiv = document.getElementById('fileText');
  if (input.files && input.files[0]) {
    fileNameDiv.innerText = input.files[0].name;
    fileTextDiv.innerText = "Arquivo Selecionado:";
  }
}

function gerarNumeroCota(usados = new Set()) {
  let numero;
  do {
    numero = Math.floor(1000 + Math.random() * 9000);
  } while (usados.has(numero));

  usados.add(numero);
  return numero;
}

// Detecta se está em produção (Vercel) ou local
const IS_LOCAL = window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
const CONFIG_API_URL = IS_LOCAL ? 'http://127.0.0.1:8001/api/config' : '/api/config-not-available';

document.addEventListener('DOMContentLoaded', async () => {
  const form = document.getElementById('sorteioForm');

  // -------------------------------------------------------
  // Carrega configurações do sorteio: localStorage -> padrão
  // -------------------------------------------------------
  let sorteioAtivo = {
    titulo: "SRT MOTORS",
    desc: "Sorteio Exclusivo de Veículo",
    valor: 1,
    moeda: "KK"
  };

  if (IS_LOCAL) {
    try {
      const res = await fetch(CONFIG_API_URL);
      if (res.ok) {
        const data = await res.json();
        if (data && data.sorteio_ativo) {
          sorteioAtivo = data.sorteio_ativo;
          window.localStorage.setItem('srt_sorteio_ativo', JSON.stringify(sorteioAtivo));
        }
      }
    } catch (e) {
      // servidor offline
    }
  }

  try {
    const stored = window.localStorage.setItem ? window.localStorage.getItem('srt_sorteio_ativo') : null;
    if (stored) {
      const parsed = JSON.parse(stored);
      if (!IS_LOCAL || !sorteioAtivo.titulo || sorteioAtivo.titulo === 'SRT MOTORS') {
        sorteioAtivo = parsed;
      }
    }
  } catch (_) { /* usa padrão */ }

  const displayTitulo = document.getElementById('displayTitulo');
  const displayDesc   = document.getElementById('displayDesc');
  const labelValorPago = document.getElementById('labelValorPago');

  if (displayTitulo) displayTitulo.innerHTML = sorteioAtivo.titulo;
  if (displayDesc)   displayDesc.innerText   = sorteioAtivo.desc;
  if (labelValorPago) labelValorPago.innerText = `Quantidade de ${sorteioAtivo.moeda} (${sorteioAtivo.valor} ${sorteioAtivo.moeda} = 1 Cota)`;

  if (!form) return;

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    const btn = document.getElementById('btnSubmit');
    btn.disabled  = true;
    btn.innerText = "ENVIANDO DADOS...";

    const nome       = document.getElementById('nome').value.trim();
    const idGame     = document.getElementById('idGame').value.trim();
    const discordId  = document.getElementById('discordId').value.trim();
    const valorPago  = parseFloat(document.getElementById('valorPago').value);
    const file       = document.getElementById('comprovante').files[0];

    if (!nome || !idGame || !discordId || !valorPago || !file) {
      alert("Preencha todos os campos e selecione o comprovante.");
      btn.disabled  = false;
      btn.innerText = "GARANTIR MINHA COTA";
      return;
    }

    try {
      // 1. Upload e compressão do comprovante
      const comprovanteUrl = await uploadComprovante(file);

      // 2. Calcula cotas
      let quantidadeCotas = Math.max(1, Math.floor(valorPago / sorteioAtivo.valor));
      if (quantidadeCotas > 1000) {
        alert(`O valor informado gerou ${quantidadeCotas} cotas! Limite máximo de 1000 cotas por compra.`);
        quantidadeCotas = 1000;
      }

      // 3. Gera números da sorte e salva participantes
      const numerosSorte = [];
      const jaUsados = new Set();

      for (let index = 0; index < quantidadeCotas; index++) {
        let numeroSorte;
        do {
          numeroSorte = Math.floor(100000 + Math.random() * 900000);
        } while (jaUsados.has(numeroSorte));
        jaUsados.add(numeroSorte);
        numerosSorte.push(numeroSorte);

        const result = await salvarParticipante({
          nome,
          id_game:         idGame,
          discord_id:      discordId,
          valor_pago:      valorPago / quantidadeCotas,
          numero_sorte:    numeroSorte,
          comprovante_url: comprovanteUrl
        });

        if (!result.ok) throw new Error("Não foi possível salvar a inscrição.");
      }

      // 4. Formata a lista de números
      const numerosSorteStr = numerosSorte.length > 30
        ? numerosSorte.slice(0, 30).map(n => '#' + n).join(', ') + ` ... e mais ${numerosSorte.length - 30} números`
        : numerosSorte.map(n => '#' + n).join(', ');

      // 5. Determina a URL do Webhook do Discord
      let webhookUrl = (typeof CONFIG !== 'undefined' && CONFIG.DISCORD_WEBHOOK_URL) ? CONFIG.DISCORD_WEBHOOK_URL : '';
      if (!webhookUrl || webhookUrl === 'SUA_URL_WEBHOOK_DISCORD') {
        try {
          const storedAdmin = JSON.parse(window.localStorage.getItem('srt_admin_config') || '{}');
          if (storedAdmin.DISCORD_WEBHOOK_URL) {
            webhookUrl = storedAdmin.DISCORD_WEBHOOK_URL;
          }
        } catch (_) {}
      }

      // 6. Envia para o Discord com o comprovante de pagamento
      if (webhookUrl && webhookUrl !== "SUA_URL_WEBHOOK_DISCORD") {
        await enviarParaDiscord({
          webhookUrl,
          botToken:   (typeof CONFIG !== 'undefined' && CONFIG.DISCORD_BOT_TOKEN) ? CONFIG.DISCORD_BOT_TOKEN : '',
          discordId,
          nome,
          idGame,
          quantidadeCotas,
          numerosSorteStr,
          sorteioAtivo,
          comprovanteUrl,
          file
        });
      }

      // 7. Exibe a caixa de sucesso
      document.getElementById('sorteioForm').style.display = 'none';
      document.getElementById('numSorte').innerText        = `#${numerosSorte[0]}`;
      document.getElementById('cotasResumo').innerText     = `Você recebeu ${quantidadeCotas} cota(s). Os números foram gerados e enviados ao sistema.`;
      document.getElementById('resultBox').style.display   = 'block';

    } catch (err) {
      console.error("Erro no cadastro:", err);
      alert("Ocorreu um erro ao registrar sua cota. Tente novamente.");
      btn.disabled  = false;
      btn.innerText = "GARANTIR MINHA COTA";
    }
  });
});

// -------------------------------------------------------
// Envio do comprovante de pagamento para o Discord (idêntico ao ganhador)
// -------------------------------------------------------
async function enviarParaDiscord({
  webhookUrl, botToken, discordId, nome, idGame,
  quantidadeCotas, numerosSorteStr, sorteioAtivo,
  comprovanteUrl, file
}) {
  const mentionText = discordId.match(/^\d+$/) ? `<@${discordId}>` : discordId;

  const payload = {
    content: `🚨 **NOVAS COTAS REGISTRADAS!** ${mentionText} - ${quantidadeCotas} cota(s) confirmada(s)!\n👤 Nome: ${nome}\n🆔 ID: ${idGame}\n🎟️ Cotas: ${quantidadeCotas}\n🔢 Números: ${numerosSorteStr}`,
    embeds: [{
      title:  `🏎️ ${sorteioAtivo.titulo} - Comprovante de Pagamento`,
      color:  14752840,
      fields: [
        { name: "👤 Nome no RP",           value: nome,                         inline: true  },
        { name: "🆔 ID no Jogo",           value: idGame,                       inline: true  },
        { name: "💬 Usuário Discord",      value: mentionText,                  inline: false },
        { name: "🎟️ Quantidade de Cotas", value: `**${quantidadeCotas}**`,     inline: true  },
        { name: "🔢 Números da Sorte",    value: numerosSorteStr,              inline: false }
      ],
      footer:    { text: `${sorteioAtivo.titulo} • Sistema de Autenticação` },
      timestamp: new Date().toISOString()
    }]
  };

  const postData = {
    webhookUrl,
    botToken: botToken || "",
    discordId: discordId,
    payload
  };

  // Trata a imagem do comprovante de pagamento exatamente igual ao admin.js (vencedor)
  if (comprovanteUrl && comprovanteUrl.startsWith('data:image')) {
    const filename = `comprovante_${idGame}.jpg`;
    postData.fileBase64 = comprovanteUrl;
    postData.filename = filename;
    payload.embeds[0].image = { url: `attachment://${filename}` };
  } else if (comprovanteUrl && comprovanteUrl.startsWith('http')) {
    payload.embeds[0].image = { url: comprovanteUrl };
  } else if (file) {
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload  = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Erro ao ler arquivo.'));
        reader.readAsDataURL(file);
      });
      const filename = `comprovante_${idGame}.jpg`;
      postData.fileBase64 = base64;
      postData.filename = filename;
      payload.embeds[0].image = { url: `attachment://${filename}` };
    } catch (readErr) {
      console.warn('Erro ao preparar comprovante para Discord:', readErr);
    }
  }

  try {
    const discordResponse = await fetch('/api/discord', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(postData)
    });

    if (discordResponse.ok) {
      const result = await discordResponse.json();
      console.log('✅ Comprovante de pagamento enviado ao Discord!', result);
    } else {
      const errorText = await discordResponse.text();
      console.warn('⚠️ Discord /api/discord retornou erro:', discordResponse.status, errorText);
    }
  } catch (discordErr) {
    console.warn('Erro de rede ao contatar /api/discord:', discordErr.message);
  }
}
