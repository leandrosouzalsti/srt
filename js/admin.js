// ===================================================
// SRT MOTORS - LÓGICA DO PAINEL ADMIN E ARRECADACÃO
// ===================================================

async function carregarMetricas() {
  try {
    const participantes = await listarParticipantes();

    if (participantes) {
      const totalCotas = participantes.length;
      // Multiplica o valor (em KK) por 1.000.000 para exibir no painel
      const totalArrecadado = participantes.reduce((sum, item) => sum + ((parseFloat(item.valor_pago) || 0) * 1000000), 0);

      document.getElementById('metricCotas').innerText = totalCotas;
      document.getElementById('metricTotal').innerText = totalArrecadado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    }
  } catch (err) {
    console.error("Erro ao carregar métricas:", err);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  carregarMetricas();

  const btnSortear = document.getElementById('btnSortear');
  if (!btnSortear) return;

  btnSortear.addEventListener('click', async () => {
    btnSortear.disabled = true;
    btnSortear.innerText = "SORTEANDO VENCEDOR...";

    try {
      const participantes = await listarParticipantes();

      if (!participantes || participantes.length === 0) {
        alert("Nenhum participante encontrado para realizar o sorteio.");
        btnSortear.disabled = false;
        btnSortear.innerText = "LIBERAR SORTEIO";
        return;
      }

      // Prepara a tela para animação
      document.getElementById('winnerBox').style.display = 'block';
      const winNumEl = document.getElementById('winNum');
      const winDetailsEl = document.getElementById('winDetails');
      const winComp = document.getElementById('winComp');
      
      winDetailsEl.style.display = 'none';
      winComp.style.display = 'none';
      
      const sorteado = participantes[Math.floor(Math.random() * participantes.length)];

      // Efeito de roleta/expectativa
      let counter = 0;
      const interval = setInterval(() => {
        const randomNum = Math.floor(100000 + Math.random() * 900000);
        winNumEl.innerText = `#${randomNum}`;
        counter++;
        
        if (counter >= 30) { // 30 vezes = ~3 segundos (a 100ms cada)
          clearInterval(interval);
          
          // Revelar vencedor verdadeiro
          winNumEl.innerText = `#${sorteado.numero_sorte}`;
          
          winDetailsEl.innerHTML = `
            <strong>Nome RP:</strong> ${sorteado.nome}<br>
            <strong>ID RP:</strong> ${sorteado.id_game}<br>
            <strong>Discord:</strong> ${sorteado.discord_id}<br>
            <strong>Valor Contribuído:</strong> ${(parseFloat(sorteado.valor_pago) * 1000000).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
          `;
          winDetailsEl.style.display = 'block';
          
          winComp.href = sorteado.comprovante_url;
          if (sorteado.comprovante_url.startsWith('data:image')) {
            winComp.download = `comprovante_${sorteado.id_game}.jpg`;
            winComp.removeAttribute('target');
          } else {
            winComp.removeAttribute('download');
            winComp.target = '_blank';
          }
          winComp.style.display = 'inline-block';
          
          btnSortear.disabled = false;
          btnSortear.innerText = "REALIZAR NOVO SORTEIO";

          // Enviar resultado para o Discord (mantendo a mesma lógica)
          if (CONFIG.DISCORD_WEBHOOK_URL && CONFIG.DISCORD_WEBHOOK_URL !== "SUA_URL_WEBHOOK_DISCORD") {
            const sorteioAtivo = JSON.parse(window.localStorage.getItem('srt_sorteio_ativo')) || { titulo: "Sorteio" };
            const mentionText = sorteado.discord_id.match(/^\d+$/) ? `<@${sorteado.discord_id}>` : sorteado.discord_id;
            
            const payload = {
              content: `🎉 **TEMOS UM VENCEDOR!** 🎉\nO número **#${sorteado.numero_sorte}** foi sorteado! Parabéns ${mentionText}!`,
              embeds: [{
                title: `🏆 Resultado: ${sorteioAtivo.titulo}`,
                color: 15105570,
                fields: [
                  { name: "👤 Vencedor (RP)", value: sorteado.nome, inline: true },
                  { name: "🆔 ID no Jogo", value: sorteado.id_game, inline: true },
                  { name: "🎟️ Número Sorteado", value: `**#${sorteado.numero_sorte}**`, inline: false }
                ]
              }]
            };

            const postData = {
              webhookUrl: CONFIG.DISCORD_WEBHOOK_URL,
              botToken: CONFIG.DISCORD_BOT_TOKEN || "",
              discordId: sorteado.discord_id,
              payload
            };

            if (sorteado.comprovante_url.startsWith('data:image')) {
              postData.fileBase64 = sorteado.comprovante_url;
              postData.filename = "comprovante_vencedor.jpg";
              payload.embeds[0].image = { url: "attachment://comprovante_vencedor.jpg" };
            } else if (sorteado.comprovante_url.startsWith('http')) {
              payload.embeds[0].image = { url: sorteado.comprovante_url };
            }

            fetch('/api/discord', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(postData)
            }).catch(e => console.warn("Não foi possível enviar webhook:", e));
          }
        }
      }, 100);

    } catch (err) {
      console.error("Erro ao sortear:", err);
      alert("Erro ao consultar participantes.");
      btnSortear.disabled = false;
      btnSortear.innerText = "LIBERAR SORTEIO";
    }
  });
});
