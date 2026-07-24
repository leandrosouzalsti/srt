// api/discord.js — Vercel Serverless Function (Node.js 18+)
// Envia mensagem + comprovante para webhook do Discord

const handler = async function (req, res) {
  // CORS
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const { webhookUrl, botToken, discordId, payload, filename, fileBase64 } = req.body;

  if (!webhookUrl) {
    return res.status(400).json({ error: 'webhookUrl é obrigatória.' });
  }

  console.log('[SRT Discord] Recebido envio:', {
    hasWebhook: !!webhookUrl,
    hasFile: !!(filename && fileBase64),
    filename: filename || 'nenhum',
    fileBase64Length: fileBase64 ? fileBase64.length : 0
  });

  // ----------------------------------------------------------------
  // 1. Envia para o Webhook do Discord
  // ----------------------------------------------------------------
  let webhookOk = false;
  let webhookError = '';

  try {
    if (filename && fileBase64) {
      const base64Data = fileBase64.includes(',') ? fileBase64.split(',')[1] : fileBase64;
      const fileBuffer = Buffer.from(base64Data, 'base64');

      const MAX_SIZE = 8 * 1024 * 1024; // 8 MB
      if (fileBuffer.length > MAX_SIZE) {
        console.warn(`[SRT Discord] Arquivo grande (${fileBuffer.length} bytes), enviando sem anexo.`);
        const textRes = await fetch(webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
          },
          body: JSON.stringify(payload)
        });
        webhookOk = textRes.ok;
        if (!webhookOk) {
          webhookError = `Discord rejeitou (modo texto): ${textRes.status} — ${await textRes.text()}`;
        }
      } else {
        // Garante que o embed aponte para a imagem em anexo no Discord
        if (payload && Array.isArray(payload.embeds) && payload.embeds.length > 0) {
          payload.embeds[0].image = { url: `attachment://${filename}` };
        }

        const formData = new FormData();
        formData.append('payload_json', JSON.stringify(payload));

        const blob = new Blob([fileBuffer], { type: 'image/jpeg' });
        // Discord API v10 exige files[0]
        formData.append('files[0]', blob, filename);

        const discordRes = await fetch(webhookUrl, {
          method: 'POST',
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
          },
          body: formData
        });

        const responseText = await discordRes.text();
        console.log(`[SRT Discord] Resposta Discord: ${discordRes.status} — ${responseText}`);

        webhookOk = discordRes.ok;
        if (!webhookOk) {
          webhookError = `Discord rejeitou o webhook: ${discordRes.status} — ${responseText}`;

          // Fallback: tentar enviar sem o arquivo se multipart falhar
          console.warn('[SRT Discord] Tentando fallback sem arquivo...');
          try {
            const fallbackRes = await fetch(webhookUrl, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
              },
              body: JSON.stringify(payload)
            });
            const fallbackText = await fallbackRes.text();
            if (fallbackRes.ok) {
              webhookOk = true;
              webhookError += ' | Mensagem enviada sem anexo (fallback).';
            }
          } catch (fbErr) {
            webhookError += ` | Fallback também falhou: ${fbErr.message}`;
          }
        }
      }
    } else {
      // Envio sem arquivo
      const textRes = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        },
        body: JSON.stringify(payload)
      });
      const responseText = await textRes.text();
      webhookOk = textRes.ok;
      if (!webhookOk) {
        webhookError = `Discord rejeitou (modo texto): ${textRes.status} — ${responseText}`;
      }
    }
  } catch (err) {
    webhookError = `Erro de rede ao contatar Discord: ${err.message}`;
    console.error('[SRT Discord] Erro:', err);
  }

  // ----------------------------------------------------------------
  // 2. Envia DM ao usuário via Bot Token (opcional)
  // ----------------------------------------------------------------
  let dmOk = false;
  if (botToken && discordId && /^\d+$/.test(discordId)) {
    try {
      const dmRes = await fetch('https://discord.com/api/v10/users/@me/channels', {
        method: 'POST',
        headers: {
          'Authorization': `Bot ${botToken}`,
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        },
        body: JSON.stringify({ recipient_id: discordId })
      });

      if (dmRes.ok) {
        const dmData = await dmRes.json();
        if (dmData.id) {
          const msgRes = await fetch(`https://discord.com/api/v10/channels/${dmData.id}/messages`, {
            method: 'POST',
            headers: {
              'Authorization': `Bot ${botToken}`,
              'Content-Type': 'application/json',
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            },
            body: JSON.stringify({ content: payload?.content || 'Você recebeu uma notificação da SRT Motors.' })
          });
          dmOk = msgRes.ok;
        }
      }
    } catch (e) {
      console.error('[SRT Discord] Erro ao enviar DM:', e.message);
    }
  }

  if (webhookOk) {
    return res.status(200).json({ ok: true, dm_sent: dmOk });
  } else {
    return res.status(502).json({ ok: false, error: webhookError, dm_sent: dmOk });
  }
};

handler.config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb'
    }
  }
};

module.exports = handler;
