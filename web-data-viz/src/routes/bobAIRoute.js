const express = require("express");

const router = express.Router();

// POST /bobIA/perguntar
// Expects JSON body: { pergunta: string }
router.post('/perguntar', async (req, res) => {
  const pergunta = req.body.pergunta || '';
  const chave = process.env.CHAVE_GEMINI || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;

  if (!chave) {
    // Not configured: return friendly message so frontend can fallback
    res.status(501).json({ resultado: null, error: 'CHAVE_GEMINI não configurada no servidor' });
    return;
  }

  // Try calling Google Generative Language REST endpoint
  const endpoints = [
    `https://generativelanguage.googleapis.com/v1/models/gemini-2.5:generate`,
    `https://generativelanguage.googleapis.com/v1beta2/models/gemini-2.5:generate`,
    `https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generate`
  ];

  let lastError = null;
  for (const url of endpoints) {
    try {
      const promptText = `Você é um analista NOC especialista.\n\nDado o seguinte payload JSON de status, retorne APENAS um objeto JSON com as chaves:\n- diagnosis: diagnóstico muito breve (1 linha) resumindo o principal problema.\n- steps: array com ATÉ 3 passos de remediação muito breves (cada passo em uma frase curta).\n\nResponda com JSON VÁLIDO e estrito (sem texto fora do JSON).\n\nPayload de status (JSON):\n${pergunta}\n\nFim do payload.`;

      const body = {
        prompt: { text: promptText },
        temperature: 0.2,
        maxOutputTokens: 512
      };

      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${chave}`
        },
        body: JSON.stringify(body)
      });

      if (!resp.ok) {
        lastError = await resp.text();
        continue;
      }

      const data = await resp.json();
      // attempt to extract text from known response shapes
      let text = null;
      if (data.candidates && data.candidates.length) {
        text = data.candidates.map(c => c.content || c.text || '').join('\n');
      } else if (data.output && data.output[0] && data.output[0].content) {
        text = data.output[0].content;
      } else if (data.result) {
        text = data.result;
      } else if (data.reply && data.reply.content) {
        text = data.reply.content;
      } else if (data.generatedText) {
        text = data.generatedText;
      } else {
        // try deep scan for any string
        const jsonStr = JSON.stringify(data);
        const m = jsonStr.match(/"text"\s*:\s*"([^"]+)"/);
        if (m) text = m[1];
      }

      if (!text) text = JSON.stringify(data);
      // attempt to parse JSON returned by the model
      let parsed = null;
      try {
        parsed = JSON.parse(text);
      } catch (e) {
        parsed = null;
      }
      res.json({ resultado: text, resultado_json: parsed, raw: data });
      return;
    } catch (err) {
      lastError = err;
    }
  }

  // If external Gemini call failed, fall back to a small local diagnoser so BobIA
  // still provides a brief diagnosis + 3-step remediation.
  try {
    const payloadStr = pergunta || '{}';
    let payload = {};
    try { payload = JSON.parse(payloadStr); } catch (e) { /* payload might already be an object string */ }

    function num(v) { return v == null || v === '' ? null : Number(v); }
    const pctRej = num(payload.pct_shares_rejeitados || payload.pct_shares_rejected || payload.rejeitados);
    const pctStale = num(payload.pct_shares_stale || payload.pct_shares_staled || payload.stale);
    const lat = num(payload.latencia_pool || payload.latencia || payload.latencia_pool_ms);

    const parts = [];
    if (lat != null) parts.push(`latência ${lat}ms`);
    if (pctRej != null) parts.push(`rejeitados ${pctRej}%`);
    if (pctStale != null) parts.push(`stale ${pctStale}%`);

    // Build a concise diagnostic headline
    let diagnosis = 'Sem dados suficientes.';
    if (parts.length) {
      diagnosis = parts.join(' · ');
    }

    // Add likely origins to the diagnosis to help the analyst triage quickly
    const origins = [];
    if (lat != null && lat >= 100) origins.push('rota/pool (latência elevada)');
    if ((pctRej != null && pctRej >= 2) || (pctStale != null && pctStale >= 0.5)) origins.push('configuração do minerador / autenticação');
    if ((pctRej != null && pctRej >= 3) || (pctStale != null && pctStale >= 1)) origins.push('problema de rede local ou hardware');
    if (origins.length) {
      diagnosis += ' · Prováveis origens: ' + Array.from(new Set(origins)).join(', ');
    }

    // Compose 3 practical steps for a NOC analyst with short command hints
    const steps = [];
    if (lat != null && lat >= 200) {
      steps.push('1) Testar rota até a pool: ping -c 5 <pool> ; traceroute -n <pool>. Verifique perda/variação de RTT.');
      steps.push('2) Isolar origem: testar de outro host/farm e trocar temporariamente para outra pool. Reiniciar interface de rede no minerador (ifdown/ifup ou systemctl restart network).');
      steps.push('3) Recolher evidências e escalar: coletar traceroute, tcpdump (tcpdump -n -s 0 -c 200 host <pool_ip>) e abrir chamado com o provedor se a rota mostrar perda/latência alta.');
    } else if (lat != null && lat >= 100) {
      steps.push('1) Executar ping -c 10 <pool> e traceroute -n <pool> para confirmar aumento de RTT.');
      steps.push('2) Reiniciar minerador (systemctl restart <miner>) e monitorar logs (tail -n 200 /var/log/<miner>.log ou journalctl -u <miner> -n 200).');
      steps.push('3) Se latência persistir, testar de outra máquina/farm e coletar traceroute para comparar; se for comum, escalar ao provedor.');
    } else if ((pctRej != null && pctRej >= 3) || (pctStale != null && pctStale >= 1)) {
      steps.push('1) Verificar configuração do minerador: valide URL/porta/worker credentials e corrige se necessário. Comando: cat /etc/<miner>/config | grep -E "pool|stratum".');
      steps.push('2) Reiniciar processo do minerador e revisar logs (journalctl -u <miner> -n 200; tail -n 200 /var/log/<miner>.log) procurando por auth/timeout/errors.');
      steps.push('3) Isolar máquina afetada, testar rede local (ethtool, iperf) e trocar cabo/porta se suspeita de hardware.');
    } else if (parts.length) {
      // minor anomalies: provide lightweight triage steps
      steps.push('1) Validar conectividade: ping -c 5 <pool> e verificar perda/variação.');
      steps.push('2) Revisar logs do minerador por erros recentes (tail -n 200).');
      steps.push('3) Monitorar por 10 minutos; coletar amostras (logs, traceroute) se agravar.');
    } else {
      steps.push('1) Sem dados suficientes localmente: confirmar período selecionado e garantir que os collectors estejam ativos.');
      steps.push('2) Forçar uma coleta/refresh e tentar novamente.');
      steps.push('3) Se continuar sem dados, verifique serviços de coleta (processos/DB) e consulte logs do servidor.');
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
