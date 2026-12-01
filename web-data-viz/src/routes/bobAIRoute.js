const express = require("express");

const router = express.Router();

// POST /bobIA/perguntar
// Recebe JSON com 'pergunta' (payload NOC). Consulta Gemini e retorna resultado.
router.post('/perguntar', async (req, res) => {
  const pergunta = req.body.pergunta || '';
  const chave = process.env.CHAVE_GEMINI || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;

  if (!chave) {
    res.status(501).json({ resultado: null, error: 'CHAVE_GEMINI não configurada no servidor' });
    return;
  }

  const endpoints = [
    `https://generativelanguage.googleapis.com/v1/models/gemini-2.5:generate`,
    `https://generativelanguage.googleapis.com/v1beta2/models/gemini-2.5:generate`,
    `https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generate`
  ];

  function extractText(data) {
    if (!data) return null;
    if (data.candidates && data.candidates.length) return data.candidates.map(c => c.content || c.text || '').join('\n');
    if (data.output && data.output[0] && data.output[0].content) return data.output[0].content;
    if (data.result) return data.result;
    if (data.reply && data.reply.content) return data.reply.content;
    if (data.generatedText) return data.generatedText;
    const jsonStr = JSON.stringify(data);
    const m = jsonStr.match(/"text"\s*:\s*"([^\"]+)"/);
    if (m) return m[1];
    return JSON.stringify(data);
  }

  let lastError = null;
  for (const url of endpoints) {
    try {
      const promptText = `Você é um analista NOC especialista.\n\nDado o seguinte payload JSON de status, retorne APENAS um objeto JSON com as chaves:\n- diagnosis: diagnóstico muito breve (1 linha) resumindo o principal problema.\n- steps: array com ATÉ 3 passos de remediação muito breves (cada passo em uma frase curta).\n\nPayload de status (JSON):\n${pergunta}`;

      const body = { prompt: { text: promptText }, temperature: 0.2, maxOutputTokens: 512 };

      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${chave}`
        },
        body: JSON.stringify(body)
      });

      if (!resp.ok) { lastError = await resp.text(); continue; }

      const data = await resp.json();
      const text = extractText(data) || JSON.stringify(data);
      let parsed = null;
      try { parsed = JSON.parse(text); } catch (e) { parsed = null; }
      res.json({ resultado: text, resultado_json: parsed, raw: data });
      return;
    } catch (err) {
      lastError = err;
    }
  }

  // fallback local
  try {
    const payloadStr = pergunta || '{}';
    let payload = {};
    try { payload = JSON.parse(payloadStr); } catch (e) { }

    function num(v) { return v == null || v === '' ? null : Number(v); }
    const pctRej = num(payload.pct_shares_rejeitados || payload.pct_shares_rejected || payload.rejeitados);
    const pctStale = num(payload.pct_shares_stale || payload.pct_shares_staled || payload.stale);
    const lat = num(payload.latencia_pool || payload.latencia || payload.latencia_pool_ms);

    const parts = [];
    if (lat != null) parts.push(`latência ${lat}ms`);
    if (pctRej != null) parts.push(`rejeitados ${pctRej}%`);
    if (pctStale != null) parts.push(`stale ${pctStale}%`);

    let diagnosis = parts.length ? parts.join(' · ') : 'Sem dados suficientes.';

    const origins = [];
    if (lat != null && lat >= 100) origins.push('rota/pool (latência elevada)');
    if ((pctRej != null && pctRej >= 2) || (pctStale != null && pctStale >= 0.5)) origins.push('configuração do minerador / autenticação');
    if ((pctRej != null && pctRej >= 3) || (pctStale != null && pctStale >= 1)) origins.push('problema de rede local ou hardware');
    if (origins.length) diagnosis += ' · Prováveis origens: ' + Array.from(new Set(origins)).join(', ');

    const steps = [];
    if (lat != null && lat >= 200) {
      steps.push('1) Testar rota até a pool: ping -c 5 <pool> ; traceroute -n <pool>.');
      steps.push('2) Isolar origem: testar de outro host/farm e trocar temporariamente para outra pool.');
      steps.push('3) Recolher evidências e escalar.');
    } else if (lat != null && lat >= 100) {
      steps.push('1) Executar ping -c 10 <pool> e traceroute -n <pool>.');
      steps.push('2) Reiniciar minerador e monitorar logs.');
      steps.push('3) Testar de outra máquina/farm e escalar se comum.');
    } else if ((pctRej != null && pctRej >= 3) || (pctStale != null && pctStale >= 1)) {
      steps.push('1) Verificar configuração do minerador (URL/credenciais).');
      steps.push('2) Reiniciar minerador e revisar logs.');
      steps.push('3) Isolar máquina e validar hardware/rede.');
    } else if (parts.length) {
      steps.push('1) Validar conectividade: ping -c 5 <pool>.');
      steps.push('2) Revisar logs do minerador.');
      steps.push('3) Monitorar por 10 minutos.');
    } else {
      steps.push('1) Confirmar período e collectors ativos.');
      steps.push('2) Forçar coleta/refresh.');
      steps.push('3) Verificar serviços de coleta e logs do servidor.');
    }

    const out = { diagnosis, steps };
    res.json({ resultado: JSON.stringify(out), resultado_json: out, raw: null, fallback: true });
    return;
  } catch (e) {
    res.status(500).json({ error: 'Falha ao consultar Gemini', detail: String(lastError) });
    return;
  }
});

module.exports = router;
