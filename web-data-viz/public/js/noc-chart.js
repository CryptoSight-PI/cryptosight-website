
// Charts will be populated from the backend. Default farmId can be overridden with ?farmId=ID in the URL

function getQueryParam(name) {
  const url = new URL(window.location.href);
  return url.searchParams.get(name);
}

const DEFAULT_FARM_ID = Number(getQueryParam('farmId')) || 1;

let labels = [];
let dataHashrate = [];
let dataRtt = [];
let dataShares = [];
let refreshIntervalId = null;
let isUpdating = false;
// current computed status snapshot (updated by polling or WS)
window.nocStatus = window.nocStatus || {};

// Centralized KPI thresholds and helpers so logic is not duplicated.
const KPI_COLORS = { ideal: '#2dd4a7', alerta: '#FFAE00', critico: '#E00027' };

// If DB timestamps are stored without timezone (e.g. "2026-11-30T15:00:00"),
// assume they are in UTC-03:00 (Brasília) and append that offset so parsing
// yields the correct absolute instant. This avoids the browser treating the
// timestamp as local and shifting it unexpectedly when using getUTC*.
const ASSUMED_TZ_OFFSET = 'Z';
// DB correction: set to non-zero milliseconds to shift parsed instants when
// the source timestamps are known to be offset relative to real time.
// Default to 0 (no adjustment). If your DB timestamps are stored in a
// different timezone/offset you can set this value accordingly.
const DB_CORRECTION_MS = 0; // no DB instant shift by default

function parseTimestamp(ts) {
  if (ts === null || ts === undefined) return new Date(NaN);
  if (ts instanceof Date) return ts;
  if (typeof ts === 'number') return new Date(ts);
  const s = String(ts).trim();
  // pure numeric strings likely represent epoch ms
  if (/^\d+$/.test(s)) return new Date(Number(s));
  // If string already contains timezone info (Z or ±HH:MM), parse directly
  let d;
  if (/[Zz]$/.test(s) || /[+\-]\d{2}:?\d{2}$/.test(s)) {
    d = new Date(s);
  } else {
    // Normalize DB datetime strings to a strict ISO-like format before
    // appending timezone offset. Some browsers parse "YYYY-MM-DD HH:mm:ss"
    // differently; replacing the space with 'T' produces a more portable
    // input for Date parsing when we append an explicit offset.
    const normalized = s.replace(' ', 'T');
    d = new Date(normalized + ASSUMED_TZ_OFFSET);
  }
  // Apply DB correction (shift the instant) when configured.
  if (typeof DB_CORRECTION_MS === 'number' && DB_CORRECTION_MS !== 0 && !isNaN(d.getTime())) {
    return new Date(d.getTime() + DB_CORRECTION_MS);
  }
  return d;
}

function getRejStatus(pct) {
  const support = 'Saudável <2% · Atenção ≥2% · Incidente ≥3%';
  if (pct == null || isNaN(pct)) return { state: 'ideal', color: KPI_COLORS.ideal, supportText: support };
  if (pct >= 3.0) return { state: 'critico', color: KPI_COLORS.critico, supportText: support };
  if (pct >= 2.0) return { state: 'alerta', color: KPI_COLORS.alerta, supportText: support };
  return { state: 'ideal', color: KPI_COLORS.ideal, supportText: support };
}

function getStaleStatus(pct) {
  const support = 'Saudável <0.5% · Atenção ≥0.5% · Incidente ≥1%';
  if (pct == null || isNaN(pct)) return { state: 'ideal', color: KPI_COLORS.ideal, supportText: support };
  if (pct >= 1.0) return { state: 'critico', color: KPI_COLORS.critico, supportText: support };
  if (pct >= 0.5) return { state: 'alerta', color: KPI_COLORS.alerta, supportText: support };
  return { state: 'ideal', color: KPI_COLORS.ideal, supportText: support };
}

function getLatStatus(ms) {
  const support = 'Saudável <100ms · Atenção ≥100ms · Incidente ≥200ms';
  if (ms == null || isNaN(ms)) return { state: 'ideal', color: KPI_COLORS.ideal, supportText: support };
  if (ms >= 200) return { state: 'critico', color: KPI_COLORS.critico, supportText: support };
  if (ms >= 100) return { state: 'alerta', color: KPI_COLORS.alerta, supportText: support };
  return { state: 'ideal', color: KPI_COLORS.ideal, supportText: support };
}

// Determine hashrate status using same business rule as "shares aceitos":
// compare current total to an expected reference and use thresholds 95%/90%.
function getHashrateStatus(currentMH, expectedMH) {
  const support = expectedMH == null ? 'Referência não disponível' : `Base ${((expectedMH||0)/100).toFixed(1)} GH/s`;
  if (currentMH == null || isNaN(currentMH)) return { state: 'ideal', color: KPI_COLORS.ideal, supportText: support };
  if (!expectedMH || expectedMH <= 0) return { state: 'ideal', color: KPI_COLORS.ideal, supportText: support };
  const ratio = currentMH / expectedMH;
  if (ratio >= 0.95) return { state: 'ideal', color: KPI_COLORS.ideal, supportText: support };
  if (ratio >= 0.90) return { state: 'alerta', color: KPI_COLORS.alerta, supportText: support };
  return { state: 'critico', color: KPI_COLORS.critico, supportText: support };
}

function formatGH(valueGH) {
  if (valueGH == null || isNaN(valueGH)) return '—';
  // show 1 decimal for reasonable readability
  return Number(valueGH).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

// Aggregation helpers: choose bucket based on span and desired max points
function chooseBucketSeconds(rows, period, targetMaxPoints = 200) {
  if (!rows || rows.length < 2) return 1;
  // parse timestamps to ms (respect DB-assumed timezone)
  const times = rows.map(r => parseTimestamp(r.timestamp_medicao).getTime()).filter(t => !isNaN(t)).sort((a,b)=>a-b);
  if (times.length < 2) return 1;
  const spanSeconds = (times[times.length-1] - times[0]) / 1000;
  if (spanSeconds <= 0) return 1;

  const candidates = [1, 60, 300, 900, 1800, 86400];
  for (let c of candidates) {
    const pts = Math.ceil(spanSeconds / c);
    if (pts <= targetMaxPoints) return c;
  }
  return candidates[candidates.length-1];
}

function aggregateEficiencia(rows, bucketSeconds) {
  if (!rows || rows.length === 0) return [];
  if (!bucketSeconds || bucketSeconds <= 1) return rows.map(r => ({
    timestamp_medicao: r.timestamp_medicao,
    hashrate: Number(r.hashrate) || 0,
    shares_aceitos: Number(r.shares_aceitos) || 0,
    shares_rejeitados: Number(r.shares_rejeitados) || 0,
    shares_stale: Number(r.shares_stale) || 0
  }));

  const map = new Map();
  rows.forEach(r => {
    const t = parseTimestamp(r.timestamp_medicao).getTime();
    if (isNaN(t)) return;
    const key = Math.floor(t / (bucketSeconds*1000));
    if (!map.has(key)) map.set(key, {count:0, sumHash:0, sumAccepted:0, sumRej:0, sumStale:0, firstTs: t});
    const g = map.get(key);
    g.count += 1;
    g.sumHash += Number(r.hashrate) || 0;
    g.sumAccepted += Number(r.shares_aceitos) || 0;
    g.sumRej += Number(r.shares_rejeitados) || 0;
    g.sumStale += Number(r.shares_stale) || 0;
    if (t < g.firstTs) g.firstTs = t;
  });

  const out = Array.from(map.entries()).map(([k,v]) => ({
    timestamp_medicao: new Date(v.firstTs).toISOString(),
    hashrate: v.sumHash / v.count,
    shares_aceitos: v.sumAccepted,
    shares_rejeitados: v.sumRej,
    shares_stale: v.sumStale
  }));
  // sort by timestamp
  out.sort((a,b)=> parseTimestamp(a.timestamp_medicao) - parseTimestamp(b.timestamp_medicao));
  return out;
}

function aggregateMedicao(rows, bucketSeconds) {
  if (!rows || rows.length === 0) return [];
  if (!bucketSeconds || bucketSeconds <= 1) return rows.map(r => ({timestamp_medicao: r.timestamp_medicao, latencia_pool: Number(r.latencia_pool)||0}));
  const map = new Map();
  rows.forEach(r => {
    const t = parseTimestamp(r.timestamp_medicao).getTime();
    if (isNaN(t)) return;
    const key = Math.floor(t / (bucketSeconds*1000));
    if (!map.has(key)) map.set(key, {count:0, sumLat:0, firstTs: t});
    const g = map.get(key);
    g.count += 1;
    g.sumLat += Number(r.latencia_pool) || 0;
    if (t < g.firstTs) g.firstTs = t;
  });
  const out = Array.from(map.entries()).map(([k,v]) => ({
    timestamp_medicao: new Date(v.firstTs).toISOString(),
    latencia_pool: v.sumLat / v.count
  }));
  out.sort((a,b)=> parseTimestamp(a.timestamp_medicao) - parseTimestamp(b.timestamp_medicao));
  return out;
}

// apply styles to KPI cards - global helper used by both polling and WS paths
function applyCardStyle(kpiId, status, options) {
  const el = document.getElementById(kpiId);
  if (!el) return;
  // card is two levels up from the strong element: strong -> div.flex -> card
  const card = el.closest('div.flex.min-h-28') || (el.parentElement && el.parentElement.parentElement) ? el.parentElement.parentElement : null;
  if (!card) return;
  // border and strong (value)
  card.style.borderColor = status.color;
  el.style.color = status.color;
  // badge
  const badge = card.querySelector('.kpi-badge');
  if (badge) badge.style.background = status.color;
  // supporting text (specific class)
  const support = card.querySelector('.kpi-support-text');
  if (support) {
    support.textContent = (options && options.supportText) || (status.state === 'ideal' ? (options && options.idealText) || 'bom' : (status.state === 'alerta' ? 'Em atenção · ' + (options && options.limitText || '') : 'ruim · ' + (options && options.limitText || '')));
    support.style.color = status.color;
  }
}

const hipoteses = [
  { titulo: 'Rede local', estado: 'descartada',
    detalhe: 'gateway 2 ms · DNS 18 ms · eth0 ativa · 0 erros de entrada/saída' },
  { titulo: 'Pool / rota externa', estado: 'provavel',
    detalhe: 'RTT 212 ms (limite 150) · perda 5,8% · Stratum 880 ms, perto do limite de 1 000' },
  { titulo: 'Hardware', estado: 'descartada',
    detalhe: 'temperatura GPU 68 °C · utilização 97% · sem alerta de recursos' }
]

const estadoHipotese = {
  descartada: { rotulo: '✓ DESCARTADA', cor: 'text-[#2dd4a7]' },
  provavel:   { rotulo: '! PROVÁVEL',   cor: 'text-red-400' }
}

const ctxHashrate = document.getElementById('grafico-hashrate-efetivo').getContext('2d')
const ctxRtt = document.getElementById('grafico-latencia-pool').getContext('2d')
const ctxShares = document.getElementById('grafico-shares-rejeitados').getContext('2d')

const cores = {
  hashrate: '#2dd4a7',
  // latência (amarelo)
  rtt: '#f5b301',
  // shares (stale + rejeitados) em vermelho
  shares: '#E00027',
  limite: '#f5b301',
  base: 'rgba(255, 208, 0, 0.8)',

  grade: 'rgba(255,255,255,.03)',
  texto: '#9CA3AF'
};

function hexToRgba(hex, alpha) {
  if (!hex) return `rgba(122,162,247,${alpha})`;
  // remove #
  const h = hex.replace('#','');
  const bigint = parseInt(h, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

const linhaFixa = (valor, cor, etiqueta) => ({
  label: etiqueta,
  // dataset will be resized on updateChart by checking isConstantLine
  data: labels.map(() => valor),
  borderColor: cor,
  borderWidth: 1,
  borderDash: [6, 4],
  pointRadius: 0,
  // custom marker so updateChart can detect and re-fill data when labels change
  isConstantLine: true,
  constValue: valor,
});

let chartHashrate = new Chart(ctxHashrate, {
type: 'line',
  data: {
    labels: labels,
    datasets: [{
      label: 'Hashrate efetivo (MH/s)',
      data: dataHashrate,
      borderColor: cores.hashrate,
      backgroundColor: 'rgba(45,212,167,.1)',
      fill: true,
      borderWidth: 1,
      pointRadius: 0,
      tension: 0.1
    },
    // single minimal anchor line for hashrate (yellow)
    linhaFixa(15, '#FFAE00', 'valor mínimo'),
  ]
  },
options: {
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 300, easing: 'linear' },
  interaction: { mode: 'index', intersect: false },
  elements: { point: { radius: 0, hoverRadius: 5 } },
  plugins: { 
    legend: {
      display: true,
      position: 'top',
      align: 'end',

      labels: {
        color: cores.texto,               
        color: '#2dd4a7',
        usePointStyle: true,
        pointStyle: 'line',
        boxWidth: 20,
        font: { family: "'Space Mono', monospace", size: 14, weight: 800 },
        generateLabels: chart => {
          const itens = Chart.defaults.plugins.legend.labels.generateLabels(chart)
          itens[0].fontColor = cores.hashrate
          itens[1].fontColor = cores.texto  
          return itens
        }
      }
    },

    tooltip: {
      backgroundColor: 'rgba(8,24,20,.95)',
      borderColor: 'rgba(255,255,255,.15)',
      borderWidth: 1,
      titleFont: { family: "'Space Mono', monospace", size: 14 },
      bodyFont: { family: "'Space Mono', monospace", size: 14 },
      callbacks: {
        title: items => {
          if (!items || !items.length) return '';
          return formatTimestamp(items[0].label || (items[0].parsed && items[0].parsed.x));
        }
      }
    }
  },
  scales: {
      x: {
        grid: {display: false},
          ticks: {
           color: cores.texto,
           autoSkip: true,
           maxRotation: 25,
           minRotation: 25,
           sampleSize: 10,
           font: { family: "'Space Mono', monospace", size: 12 },
           callback: function(val, idx) {
             // Chart.js may pass a numeric index for category scales. Resolve to the actual label when that happens.
             const resolved = (typeof val === 'number') ? (chartHashrate && chartHashrate.data && chartHashrate.data.labels ? chartHashrate.data.labels[val] : val) : val;
             return formatLabelForChart(resolved, chartHashrate._period || '30d', chartHashrate._forceDay);
           }
         }
      },
    y: {
      grid: { color: cores.grade },
      ticks: {
          color: cores.texto,
          font: { family: "'Space Mono', monospace", size: 12 }
      },
      border: { display:false }
    }
  }
}
});

let chartRtt = new Chart(ctxRtt, {
type: 'line',
data: {
  labels: labels,
  datasets: [{
    label: 'Latência até o pool (ms)',
    data: dataRtt,
    borderColor: cores.rtt,
    backgroundColor: hexToRgba(cores.rtt, 0.12),
    fill: true,
    borderWidth: 1,
    pointRadius: 0,
    tension: 0.1
  },
  // single yellow limit anchor for latency
  linhaFixa(100, '#FFAE00', 'limite')
]
},
options: {
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 300, easing: 'linear' },
  interaction: { mode: 'index', intersect: false },
  elements: { point: { radius: 0, hoverRadius: 5 } },
  plugins: { 
    legend: {
      display: true,
      position: 'top',
      align: 'end',

      labels: {
        color: cores.texto,               
        color: '#2dd4a7',
        usePointStyle: true,
        pointStyle: 'line',
        boxWidth: 20,
        font: { family: "'Space Mono', monospace", size: 14, weight: 800 },
        generateLabels: chart => {
          const itens = Chart.defaults.plugins.legend.labels.generateLabels(chart)
          itens[0].fontColor = cores.rtt
          itens[1].fontColor = cores.texto  
          return itens
        }
      }
    },

    tooltip: {
      backgroundColor: 'rgba(8,24,20,.95)',
      borderColor: 'rgba(255,255,255,.15)',
      borderWidth: 1,
      titleFont: { family: "'Space Mono', monospace", size: 14 },
      bodyFont: { family: "'Space Mono', monospace", size: 14 },
      callbacks: {
        title: items => {
          if (!items || !items.length) return '';
          return formatTimestamp(items[0].label || (items[0].parsed && items[0].parsed.x));
        }
      }
    }
  },
  scales: {
      x: {
        grid: {display: false},
          ticks: {
           color: cores.texto,
           autoSkip: true,
           maxRotation: 25,
           minRotation: 25,
           sampleSize: 10,
           font: { family: "'Space Mono', monospace", size: 12 },
           callback: function(val, idx) {
             const resolved = (typeof val === 'number') ? (chartRtt && chartRtt.data && chartRtt.data.labels ? chartRtt.data.labels[val] : val) : val;
             return formatLabelForChart(resolved, chartRtt._period || '30d', chartRtt._forceDay);
           }
         }
      },
    y: {
      grid: { color: cores.grade },
      ticks: {
          color: cores.texto,
          font: { family: "'Space Mono', monospace", size: 12 }
      },
      border: { display:false }
    }
  }
}
});

let chartShares = new Chart(ctxShares, {
  type: 'line',
  data: {
    labels: labels,
    datasets: [{
      label: 'Shares rejeitados + Stale (%)',
      data: dataShares,
      borderColor: cores.shares,
      backgroundColor: hexToRgba(cores.shares, 0.12),
      fill: true,
      borderWidth: 1,
      pointRadius: 0,
      tension: 0.1
    },
    // single yellow limit anchor for shares (rej+stale combined)
    { ...linhaFixa(2, '#FFAE00', 'limite'), type: 'line' },
  ]
  },
  options: {
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 300, easing: 'linear' },
  interaction: { mode: 'index', intersect: false },
  elements: { point: { radius: 0, hoverRadius: 5 } },
  plugins: { 
    legend: {
      display: true,
      position: 'top',
      align: 'end',

      labels: {
        color: cores.texto,               
        color: '#2dd4a7',
        usePointStyle: true,
        pointStyle: 'line',
        boxWidth: 20,
        font: { family: "'Space Mono', monospace", size: 14, weight: 800 },
        generateLabels: chart => {
          const itens = Chart.defaults.plugins.legend.labels.generateLabels(chart)
          itens[0].fontColor = cores.shares
          itens[1].fontColor = cores.texto  
          return itens
        }
      }
    },

      tooltip: {
        backgroundColor: 'rgba(8,24,20,.95)',
        borderColor: 'rgba(255,255,255,.15)',
        borderWidth: 1,
        titleFont: { family: "'Space Mono', monospace", size: 14 },
        bodyFont: { family: "'Space Mono', monospace", size: 14 },
        callbacks: {
          title: items => {
            if (!items || !items.length) return '';
            return formatTimestamp(items[0].label || (items[0].parsed && items[0].parsed.x));
          }
        }
      }
  },
  scales: {
        x: {
        grid: {display: false},
          ticks: {
           color: cores.texto,
           autoSkip: true,
           maxRotation: 25,
           minRotation: 25,
           sampleSize: 10,
           font: { family: "'Space Mono', monospace", size: 12 },
           callback: function(val, idx) {
             const resolved = (typeof val === 'number') ? (chartShares && chartShares.data && chartShares.data.labels ? chartShares.data.labels[val] : val) : val;
             return formatLabelForChart(resolved, chartShares._period || '30d', chartShares._forceDay);
           }
         }
      },
    y: {
      grid: { color: cores.grade },
      ticks: {
          color: cores.texto,
          font: { family: "'Space Mono', monospace", size: 12 }
      },
      border: { display:false }
    }
  }
}
});


function iniciarGraficos () {
  // Prefer the company id saved at login (sessionStorage.ID_EMPRESA), then the noc-specific saved id,
  // then the URL query param, then fallback to 1.
  const companyId = Number(
    sessionStorage.getItem('ID_EMPRESA') ||
    sessionStorage.getItem('noc_company_id') ||
    getQueryParam('companyId') ||
    1
  );
  // persist selected company in sessionStorage so it can be reused by other pages
  sessionStorage.setItem('noc_company_id', companyId);

  // populate farms select
  window.nocService.fetchFarmsByCompany(companyId).then(farms => {
    try {
      const select = document.querySelector('select[name="farm"]');
      if (!select) return;
      select.innerHTML = '';
      farms.forEach(f => {
        const opt = document.createElement('option');
        opt.value = f.id;
        opt.textContent = f.nome;
        select.appendChild(opt);
      });

      // restore last selection or default
      const savedFarm = localStorage.getItem('noc_selected_farm') || select.options[0].value;
      select.value = savedFarm;

      // wire events
      select.addEventListener('change', () => {
        localStorage.setItem('noc_selected_farm', select.value);
        atualizarGraficos();
      });

      const radios = document.querySelectorAll('input[name="periodo"]');
      const savedPeriod = localStorage.getItem('noc_selected_period') || '30d';
      radios.forEach(r => {
        if (r.value === savedPeriod) r.checked = true;
        r.addEventListener('change', () => {
          if (r.checked) {
            localStorage.setItem('noc_selected_period', r.value);
            atualizarGraficos();
          }
        });
      });

      // initial render
      atualizarGraficos();

      // wire Consultar Agente button
      const consultBtn = document.getElementById('consult-agent');
      if (consultBtn) {
        consultBtn.addEventListener('click', () => {
          consultarAgente();
        });
      }

  // start automatic refresh every 1 second, avoid duplicate intervals
      if (refreshIntervalId) clearInterval(refreshIntervalId);
       refreshIntervalId = setInterval(() => {
         if (!isUpdating) {
           atualizarGraficos();
         }
       }, 60000);

      // start websocket client (if available) to receive realtime updates
      try {
        if (window.nocWs && window.nocWs.connectNocWebSocket) {
          const client = window.nocWs.connectNocWebSocket({
            url: (window.NOC_API_BASE || 'http://localhost:3333').replace('http','ws').replace('https','wss') + '/ws',
            onOpen: () => {
              const el = document.getElementById('ws-status');
              if (el) { el.textContent = 'WS: conectado'; el.style.color = '#2dd4a7'; }
              // stop polling when websocket is active
              try {
                if (refreshIntervalId) { clearInterval(refreshIntervalId); refreshIntervalId = null; }
                window._noc_ws_connected = true;
              } catch (e) { console.warn('Erro ao pausar polling', e); }
            },
            onClose: () => {
              const el = document.getElementById('ws-status');
              if (el) { el.textContent = 'WS: desconectado'; el.style.color = '#f97316'; }
              // resume polling when websocket disconnects
              try {
                window._noc_ws_connected = false;
                if (!refreshIntervalId) {
                   refreshIntervalId = setInterval(() => { if (!isUpdating) atualizarGraficos(); }, 60000);
                }
              } catch (e) { console.warn('Erro ao reiniciar polling', e); }
            },
            onMessage: payload => {
              // payload: { type, data }
              if (!payload || !payload.type) return;
              if (payload.type === 'kpi') {
                // merge with KPI handling: update DOM and colors based on payload.data
                try { processIncomingKPI(payload.data); } catch (e) { console.warn('WS KPI proc error', e); }
              } else if (payload.type === 'eficiencia') {
                // replace charts with fresh eficiency data
                try { processIncomingEficiencia(payload.data); } catch (e) { console.warn('WS Eficiencia proc error', e); }
              } else if (payload.type === 'medicao') {
                try { processIncomingMedicao(payload.data); } catch (e) { console.warn('WS Medicao proc error', e); }
              }
            }
          });
          // attach to window so it can be stopped later
          window._nocWsClient = client;
          client.start();
        }
      } catch (e) {
        console.warn('Erro ao iniciar WS client', e);
      }

    } catch (e) {
      console.warn('Erro ao popular select de farms', e);
    }
  }).catch(err => console.warn('Erro ao buscar farms', err));
}

// ensure the charts initialize when the page loads
window.addEventListener('DOMContentLoaded', function () {
  try {
    iniciarGraficos();
  } catch (e) {
    console.warn('Erro ao iniciar graficos automaticamente', e);
  }
});

async function atualizarGraficos () {
  if (isUpdating) return;
  isUpdating = true;
  const select = document.querySelector('select[name="farm"]');
  const farmId = select && select.value ? Number(select.value) : (Number(getQueryParam('farmId')) || DEFAULT_FARM_ID);

  const period = localStorage.getItem('noc_selected_period') || (document.querySelector('input[name="periodo"]:checked') ? document.querySelector('input[name="periodo"]:checked').value : '30d');

  try {
    // fetch KPIs and update the kpi cards
    let kpi = null;
    try {
      kpi = await window.nocService.fetchKPIs(farmId, period);
    } catch (e) {
      console.warn('Erro ao buscar KPIs', e);
      kpi = null;
    }

    if (kpi && Object.keys(kpi).length) {
      const accepted = Number(kpi.shares_aceitos) || 0;
      const pctRej = Number(kpi.pct_shares_rejeitados) || 0; // percent (0-100)
      const pctStale = Number(kpi.pct_shares_stale) || 0; // percent (0-100)
      const maquinasCount = Number(kpi.maquinas_count) || 0;

      // write raw values first
      const elAccepted = document.getElementById('kpi-shares-aceitos');
      const elRej = document.getElementById('kpi-shares-rejeitados');
      const elStale = document.getElementById('kpi-shares-stale');
      const elHash = document.getElementById('kpi-latencia-pool'); // repurposed element for hashrate
      if (elAccepted) elAccepted.textContent = accepted;
      if (elRej) elRej.textContent = (pctRej ? pctRej + '%' : '0%');
      if (elStale) elStale.textContent = (pctStale ? pctStale + '%' : '0%');

      // display hashrate value provided by KPI (backend returns hashrate in MH/s)
      const hashTotalMH = (kpi.hashrate == null) ? null : Number(kpi.hashrate);
      const hashTotalGH = hashTotalMH != null ? (hashTotalMH / 1000) : null;
      if (elHash) elHash.textContent = (hashTotalGH != null ? formatGH(hashTotalGH) + ' GH/s' : '—');

      // number of captures (medicoes) in the interval is returned by the backend
      const medicoesCount = Number(kpi.medicoes_count) || 0;

      // determine shares accepted status using expected = maquinas * medicoes_count (unchanged)
      let acceptedStatus = { state: 'ideal', color: KPI_COLORS.ideal, label: 'bom', limitText: '' };
      const expected = maquinasCount * medicoesCount;
      if (expected > 0) {
        const ratio = accepted / expected;
        if (ratio >= 0.95) acceptedStatus.state = 'ideal';
        else if (ratio >= 0.90) acceptedStatus.state = 'alerta';
        else acceptedStatus.state = 'critico';
        acceptedStatus.color = KPI_COLORS[acceptedStatus.state === 'ideal' ? 'ideal' : (acceptedStatus.state === 'alerta' ? 'alerta' : 'critico')];
        acceptedStatus.limitText = `esperado ${Math.round(expected).toLocaleString()}`;
      } else {
        acceptedStatus = { state: 'ideal', color: KPI_COLORS.ideal, label: 'bom', limitText: 'sem máquinas' };
      }

      // shares rejected/stale statuses using centralized helpers
      const rejStatus = getRejStatus(pctRej);
      const staleStatus = getStaleStatus(pctStale);

      // apply styles to KPI cards (use supportText provided by helpers)
      applyCardStyle('kpi-shares-aceitos', acceptedStatus, { supportText: acceptedStatus.limitText });
      applyCardStyle('kpi-shares-rejeitados', rejStatus, { supportText: rejStatus.supportText });
      applyCardStyle('kpi-shares-stale', staleStatus, { supportText: staleStatus.supportText });

      // update shares chart color based on status (shares chart uses worst of rej/stale)
      const overallSharesState = (rejStatus.state === 'critico' || staleStatus.state === 'critico') ? 'critico' : ((rejStatus.state === 'alerta' || staleStatus.state === 'alerta') ? 'alerta' : 'ideal');
      const sharesColor = KPI_COLORS[overallSharesState === 'ideal' ? 'ideal' : (overallSharesState === 'alerta' ? 'alerta' : 'critico')];
      cores.shares = sharesColor;
      if (chartShares && chartShares.data && chartShares.data.datasets && chartShares.data.datasets[0]) {
        chartShares.data.datasets[0].borderColor = sharesColor;
        chartShares.data.datasets[0].backgroundColor = hexToRgba(sharesColor, 0.12);
        chartShares.update();
      }
    }

    // fetch eficiencia and medicao_rede, then update charts
    let eficienciaRows = [];
    let medicaoRows = [];
      try {
        // prefer non-aggregated endpoints so we get the original capture timestamps
        [eficienciaRows, medicaoRows] = await Promise.all([
          window.nocService.fetchEficiencia(farmId, period),
          window.nocService.fetchMedicaoRede(farmId, period)
        ]);
      } catch (err) {
        console.warn('Erro ao buscar dados NOC (não-agrupados), tentando endpoints agregados como fallback', err);
        try {
          eficienciaRows = await window.nocService.fetchEficienciaAgg(farmId, period);
        } catch (e) { eficienciaRows = []; }
        try {
          medicaoRows = await window.nocService.fetchMedicaoRedeAgg(farmId, period);
        } catch (e) { medicaoRows = []; }
      }

    // build labels from timestamps (if present) or index
    if (eficienciaRows && eficaciaExists(eficienciaRows)) {
      // determine bucket based on both eficiencia and medicao rows to avoid too many points
      const combined = (eficienciaRows || []).concat(medicaoRows || []);
      // Do not aggregate by buckets: preserve original capture timestamps (bucket = 1)
      const bucket = 1;
      const aggEfic = aggregateEficiencia(eficienciaRows, bucket);
      const aggMed = medicaoRows && medicaoRows.length ? aggregateMedicao(medicaoRows, bucket) : [];

      // build unified timeline (sorted unique timestamps) from both aggregated sets
      const tsSet = new Set();
      aggEfic.forEach(r => tsSet.add(parseTimestamp(r.timestamp_medicao).toISOString()));
      aggMed.forEach(r => tsSet.add(parseTimestamp(r.timestamp_medicao).toISOString()));
      const unified = Array.from(tsSet).sort((a,b)=> parseTimestamp(a) - parseTimestamp(b));

      const forceDay = (period === '7d' && unified.length > 48);
      // store ISO timestamps as internal labels; ticks callback will render them compactly
      labels = unified;
      // attach period/forceDay to charts so ticks callback can format labels without changing stored values
      chartHashrate._period = period; chartHashrate._forceDay = forceDay;
      chartRtt._period = period; chartRtt._forceDay = forceDay;
      chartShares._period = period; chartShares._forceDay = forceDay;

      // map aggregated data into unified timeline (carry-forward for rtt, 0 for others)
      const eficMap = new Map(aggEfic.map(r => [parseTimestamp(r.timestamp_medicao).toISOString(), r]));
      const medMap = new Map(aggMed.map(r => [parseTimestamp(r.timestamp_medicao).toISOString(), r]));

      dataHashrate = [];
      dataShares = [];
      dataRtt = [];

      let lastRtt = null;
      unified.forEach(ts => {
        const e = eficMap.get(ts);
        const m = medMap.get(ts);
        // hashrate avg
        dataHashrate.push(e ? Number(e.hashrate) || 0 : 0);
        // shares pct from sums in e
        if (e) {
          const ace = Number(e.shares_aceitos) || 0;
          const rej = Number(e.shares_rejeitados) || 0;
          const stale = Number(e.shares_stale) || 0;
          const denom = ace + rej + stale;
          dataShares.push(denom ? +(((rej + stale) * 100) / denom).toFixed(2) : 0);
        } else {
          dataShares.push(0);
        }
        // rtt: use measured avg or carry-forward last known
        if (m) {
          lastRtt = Number(m.latencia_pool) || 0;
          dataRtt.push(lastRtt);
        } else {
          dataRtt.push(lastRtt != null ? lastRtt : 0);
        }
      });
    } else if (medicaoRows && medicaoRows.length) {
      // preserve original capture timestamps for medicao
      const bucket = 1;
      const aggMed = aggregateMedicao(medicaoRows, bucket);
      const forceDay = (period === '7d' && aggMed.length > 48);
      labels = aggMed.map(r => parseTimestamp(r.timestamp_medicao).toISOString());
      chartHashrate._period = period; chartHashrate._forceDay = forceDay;
      chartRtt._period = period; chartRtt._forceDay = forceDay;
      chartShares._period = period; chartShares._forceDay = forceDay;
      dataHashrate = [];
      dataShares = [];
      dataRtt = aggMed.map(r => Number(r.latencia_pool) || 0);
    } else {
      // nothing to show
      labels = [];
      dataHashrate = [];
      dataShares = [];
      dataRtt = [];
    }

    // if medicaoRows present and not already set from aggregated medicao, aggregate medicao to align with labels
    if (medicaoRows && medicaoRows.length && (!dataRtt || dataRtt.length === 0)) {
      // preserve original capture timestamps when aligning medicao
      const bucket = 1;
      const aggMed = aggregateMedicao(medicaoRows, bucket);
      dataRtt = aggMed.map(r => Number(r.latencia_pool) || 0);
    }

    // compute hashrate reference (expected) from eficienciaRows: total per timestamp
    try {
      if (Array.isArray(eficienciaRows) && eficienciaRows.length) {
        const totalsMap = new Map();
        eficienciaRows.forEach(r => {
          try {
            const ts = parseTimestamp(r.timestamp_medicao).toISOString();
            const v = Number(r.hashrate) || 0; // MH/s
            totalsMap.set(ts, (totalsMap.get(ts) || 0) + v);
          } catch (e) { /* ignore bad rows */ }
        });
        const totals = Array.from(totalsMap.values());
        const expectedTotalMH = totals.length ? Math.max(...totals) : null; // reference: peak total observed in period (MH/s)
        // store for future WS / incoming KPI processing
        window.nocExpectedHashTotal = expectedTotalMH;

        // compute status for hashrate KPI using same thresholds as shares aceitos
        const currentHashMH = (kpi && kpi.hashrate) ? Number(kpi.hashrate) : ((window.nocStatus && window.nocStatus.hashrate) ? Number(window.nocStatus.hashrate) : 0);
        const hashStatus = getHashrateStatus(currentHashMH, expectedTotalMH);
        applyCardStyle('kpi-latencia-pool', hashStatus, { supportText: hashStatus.supportText });
        // apply color to hashrate chart
        cores.hashrate = hashStatus.color;
        if (chartHashrate && chartHashrate.data && chartHashrate.data.datasets && chartHashrate.data.datasets[0]) {
          chartHashrate.data.datasets[0].borderColor = hashStatus.color;
          chartHashrate.data.datasets[0].backgroundColor = hexToRgba(hashStatus.color, 0.12);
        }
      }
    } catch (e) {
      console.warn('Erro ao calcular referência de hashrate', e);
    }

    // update charts safely
    updateChart(chartHashrate, labels, dataHashrate);
    updateChart(chartRtt, labels, dataRtt);
    updateChart(chartShares, labels, dataShares);

  } catch (e) {
    console.warn('Erro ao atualizar gráficos', e);
  } finally {
    isUpdating = false;
  }
}

function eficaciaExists(rows) {
  return Array.isArray(rows) && rows.length > 0 && rows[0].hasOwnProperty('hashrate');
}

function formatTimestamp(ts) {
  if (!ts) return '';
  // Display timestamps in America/Sao_Paulo so the UI shows Brasilia time (UTC-3)
  const sp = getSaoPauloParts(ts);
  if (!sp) return ts;
  const pad = n => (n < 10 ? '0' + n : n);
  return `${sp.year}-${pad(sp.month+1)}-${pad(Number(sp.day))} ${pad(Number(sp.hour))}:${pad(Number(sp.minute))} -03:00`;
}

// Return a short, human-friendly label for chart x axis based on selected period
function formatLabelForChart(ts, period, forceDay) {
  if (!ts) return '';
  const sp = getSaoPauloParts(ts);
  if (!sp) return ts;
  const pad = n => (n < 10 ? '0' + n : n);
  const hhmm = pad(Number(sp.hour)) + ':' + pad(Number(sp.minute));
  const monthNames = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
  if (period === '24h' && !forceDay) {
    return hhmm;
  }
  return `${Number(sp.day)} ${monthNames[sp.month]} ${hhmm}`;
}

// Return date components for America/Sao_Paulo timezone using Intl to handle DST
function getSaoPauloParts(ts) {
  const d = parseTimestamp(ts);
  if (!d || isNaN(d.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(d);
    const map = {};
    parts.forEach(p => { if (p.type && p.type !== 'literal') map[p.type] = p.value; });
    return {
      year: map.year,
      month: Number(map.month) - 1,
      day: map.day,
      hour: map.hour,
      minute: map.minute
    };
  } catch (e) {
    // Fallback: compute using offset -03:00 (naive)
    try {
      // create a Date representing the instant, then shift by -3 hours
      const utcMs = d.getTime();
      const spMs = utcMs - (3 * 3600 * 1000);
      const sd = new Date(spMs);
      return { year: sd.getUTCFullYear(), month: sd.getUTCMonth(), day: sd.getUTCDate(), hour: sd.getUTCHours(), minute: sd.getUTCMinutes() };
    } catch (e2) {
      return null;
    }
  }
}

function updateChart(chart, newLabels, newData) {
  // decide whether we can append/shift (smooth live) or must replace full data
  const MAX_POINTS = 300;
  const oldLabels = Array.isArray(chart.data.labels) ? chart.data.labels.slice() : [];
  const appended = (oldLabels.length > 0 && newLabels.length === oldLabels.length + 1 && newLabels.slice(0, oldLabels.length).every((v,i)=>v === oldLabels[i]));
  if (appended && chart.data.datasets && chart.data.datasets[0]) {
    // push only the last point and label for smooth movement
    chart.data.labels.push(newLabels[newLabels.length - 1]);
    chart.data.datasets[0].data.push(newData[newData.length - 1]);
    // keep max points reasonable
    if (chart.data.labels.length > MAX_POINTS) {
      chart.data.labels.shift();
      chart.data.datasets[0].data.shift();
    }
  } else {
    // replace full arrays
    chart.data.labels = newLabels;
    if (chart.data.datasets && chart.data.datasets[0]) {
      chart.data.datasets[0].data = newData;
    }
  }
  // update any constant line datasets (isConstantLine) so their length matches labels
  if (chart.data.datasets && chart.data.datasets.length) {
    chart.data.datasets.forEach(ds => {
      if (ds && ds.isConstantLine) {
        ds.data = newLabels.map(() => ds.constValue);
      }
    });
  }
  // adjust tick visibility: show up to maxTicksLimit for readability
  try {
    if (chart.options && chart.options.scales && chart.options.scales.x && Array.isArray(newLabels)) {
      chart.options.scales.x.ticks = chart.options.scales.x.ticks || {};
      // avoid overlapping labels: enable autoSkip and limit visible ticks
      chart.options.scales.x.ticks.autoSkip = true;
      chart.options.scales.x.ticks.maxTicksLimit = Math.min(newLabels.length, 12);
    }
  } catch (e) {
    // ignore
  }
  chart.update();
}

// Functions used by WebSocket incoming messages to update UI without polling
function processIncomingKPI(kpi) {
  if (!kpi) return;
  // reuse the same logic present in atualizarGraficos for KPI part
  try {
    const accepted = Number(kpi.shares_aceitos) || 0;
    const pctRej = Number(kpi.pct_shares_rejeitados) || 0;
    const pctStale = Number(kpi.pct_shares_stale) || 0;
    const maquinasCount = Number(kpi.maquinas_count) || 0;
    // hashrate from KPI (backend: MH/s)
    const hashTotalMH = (kpi.hashrate == null) ? null : Number(kpi.hashrate);
    const hashTotalGH = hashTotalMH != null ? (hashTotalMH / 1000) : null;

    const elAccepted = document.getElementById('kpi-shares-aceitos');
    const elRej = document.getElementById('kpi-shares-rejeitados');
    const elStale = document.getElementById('kpi-shares-stale');
    const elHash = document.getElementById('kpi-latencia-pool');
    if (elAccepted) elAccepted.textContent = accepted;
    if (elRej) elRej.textContent = (pctRej ? pctRej + '%' : '0%');
    if (elStale) elStale.textContent = (pctStale ? pctStale + '%' : '0%');
    if (elHash) elHash.textContent = (hashTotalGH != null ? formatGH(hashTotalGH) + ' GH/s' : '—');

    // follow same color/status logic using central helpers for shares
    const medicoesCount = Number(kpi.medicoes_count) || 0;
    const expected = maquinasCount * medicoesCount;
    let acceptedStatus = { state: 'ideal', color: KPI_COLORS.ideal, limitText: '' };
    if (expected > 0) {
      const ratio = accepted / expected;
      if (ratio >= 0.95) acceptedStatus.state = 'ideal';
      else if (ratio >= 0.90) acceptedStatus.state = 'alerta';
      else acceptedStatus.state = 'critico';
      acceptedStatus.color = KPI_COLORS[acceptedStatus.state === 'ideal' ? 'ideal' : (acceptedStatus.state === 'alerta' ? 'alerta' : 'critico')];
      acceptedStatus.limitText = `esperado ${Math.round(expected).toLocaleString()}`;
    }

    const rejStatus = getRejStatus(pctRej);
    const staleStatus = getStaleStatus(pctStale);

    applyCardStyle('kpi-shares-aceitos', acceptedStatus, { supportText: acceptedStatus.limitText });
    applyCardStyle('kpi-shares-rejeitados', rejStatus, { supportText: rejStatus.supportText });
    applyCardStyle('kpi-shares-stale', staleStatus, { supportText: staleStatus.supportText });

    // determine hashrate status using stored expected if available
    const expectedTotalMH = window.nocExpectedHashTotal || null;
    const hashStatus = getHashrateStatus(hashTotalMH, expectedTotalMH);
    applyCardStyle('kpi-latencia-pool', hashStatus, { supportText: hashStatus.supportText });

    // publish status snapshot (single object, used by BobIA and UI)
    try {
      const select = document.querySelector('select[name="farm"]');
      const currentFarmId = select && select.value ? Number(select.value) : (Number(getQueryParam('farmId')) || DEFAULT_FARM_ID);
      window.nocStatus = {
        timestamp: new Date().toISOString(),
        farmId: currentFarmId,
        maquinasCount: maquinasCount,
        medicoesCount: medicoesCount,
        shares_aceitos: accepted,
        pct_shares_rejeitados: pctRej,
        pct_shares_stale: pctStale,
        hashrate: hashTotalMH,
        status: {
          shares_aceitos: acceptedStatus.state,
          shares_rejeitados: rejStatus.state,
          shares_stale: staleStatus.state,
          hashrate: hashStatus.state
        }
      };
    } catch (e) { /* ignore snapshot failures */ }

    // update chart colors
    const overallSharesState = (rejStatus.state === 'critico' || staleStatus.state === 'critico') ? 'critico' : ((rejStatus.state === 'alerta' || staleStatus.state === 'alerta') ? 'alerta' : 'ideal');
    const sharesColor = KPI_COLORS[overallSharesState === 'ideal' ? 'ideal' : (overallSharesState === 'alerta' ? 'alerta' : 'critico')];
    cores.shares = sharesColor;
    if (chartShares && chartShares.data && chartShares.data.datasets && chartShares.data.datasets[0]) {
      chartShares.data.datasets[0].borderColor = sharesColor;
      chartShares.data.datasets[0].backgroundColor = hexToRgba(sharesColor, 0.12);
      chartShares.update();
    }
    // apply hashrate color to hashrate chart
    cores.hashrate = hashStatus.color;
    if (chartHashrate && chartHashrate.data && chartHashrate.data.datasets && chartHashrate.data.datasets[0]) {
      chartHashrate.data.datasets[0].borderColor = hashStatus.color;
      chartHashrate.data.datasets[0].backgroundColor = hexToRgba(hashStatus.color, 0.12);
      chartHashrate.update();
    }
  } catch (e) {
    console.warn('processIncomingKPI error', e);
  }
}

function processIncomingEficiencia(rows) {
  if (!rows) return;
  // aggregate and update charts similarly to polling path
  try {
    // preserve original capture timestamps (no aggregation)
    const bucket = 1;
    const agg = aggregateEficiencia(rows, bucket);
    const period = localStorage.getItem('noc_selected_period') || '30d';
    const forceDay = (period === '7d' && agg.length > 48);
    labels = agg.map(r => parseTimestamp(r.timestamp_medicao).toISOString());
    chartHashrate._period = period; chartHashrate._forceDay = forceDay;
    chartShares._period = period; chartShares._forceDay = forceDay;
    dataHashrate = agg.map(r => Number(r.hashrate) || 0);
    dataShares = agg.map(r => {
      const ace = Number(r.shares_aceitos) || 0;
      const rej = Number(r.shares_rejeitados) || 0;
      const stale = Number(r.shares_stale) || 0;
      const denom = ace + rej + stale;
      return denom ? +(((rej + stale) * 100) / denom).toFixed(2) : 0;
    });
    updateChart(chartHashrate, labels, dataHashrate);
    updateChart(chartShares, labels, dataShares);
  } catch (e) { console.warn('processIncomingEficiencia error', e); }
}

function processIncomingMedicao(rows) {
  if (!rows) return;
  try {
    // preserve original capture timestamps (no aggregation)
    const bucket = 1;
    const agg = aggregateMedicao(rows, bucket);
    const period = localStorage.getItem('noc_selected_period') || '30d';
    const forceDay = (period === '7d' && agg.length > 48);
    labels = agg.map(r => parseTimestamp(r.timestamp_medicao).toISOString());
    chartRtt._period = period; chartRtt._forceDay = forceDay;
    dataRtt = agg.map(r => Number(r.latencia_pool) || 0);
    updateChart(chartRtt, labels, dataRtt);
  } catch (e) { console.warn('processIncomingMedicao error', e); }
}

// Build a short 3-step remediation plan based on current nocStatus
function generateRemediationPlan(statusSnapshot) {
  if (!statusSnapshot) return ['Sem dados disponíveis', 'Verificar fontes', 'Aguardar novas medições'];
  const steps = [];
  // prioritize criticals
  const s = statusSnapshot.status || {};
  if (s.latencia_pool === 'critico' || s.latencia_pool === 'alerta') {
    steps.push('1) Testar rota até a pool (ping/traceroute) e verificar perda/RTT.');
    steps.push('2) Trocar temporariamente para pool alternativa ou reiniciar a interface de rede do minerador.');
    steps.push('3) Se continuar crítico, abrir chamado com provedor/infraestrutura e coletar traceroute e logs.');
    return steps;
  }
  if (s.shares_rejeitados === 'critico' || s.shares_stale === 'critico' || s.shares_aceitos === 'critico') {
    steps.push('1) Verificar configuração do minerador (URL, porta, credenciais) e latência para o pool.');
    steps.push('2) Reiniciar processo/minerador no worker afetado e observar mudanças em 5 minutos.');
    steps.push('3) Se persistir, isolar a máquina e validar hardware/rede (cabo, switch, DNS).');
    return steps;
  }
  // if multiple alerts
  const alertCount = [s.shares_aceitos, s.shares_rejeitados, s.shares_stale, s.latencia_pool].filter(x=>x==='alerta').length;
  if (alertCount >= 2) {
    steps.push('1) Validar consistência de rede e latência para o pool (ping, dns).');
    steps.push('2) Revisar configurações de pool e reiniciar minerador se necessário.');
    steps.push('3) Monitorar por 10 minutos e escalar se degradar.');
    return steps;
  }
  // default healthy guidance
  steps.push('1) Monitorar métricas; nenhum evento crítico detectado.');
  steps.push('2) Confirmar backups e rotas alternativas do pool.');
  steps.push('3) Revisar logs semanalmente ou ao primeiro sinal de degradação.');
  return steps;
}

// Consultar Agente: send snapshot to BobIA (if available) and update the INDÍCIO box with result or fallback plan
async function consultarAgente() {
  const snapshot = window.nocStatus || null;
  const indicioBox = document.querySelector('.flex.flex-col.gap-2.md\\:col-span-1.bg-\\[#ffae0015\\].border.border-\\[#FFAE00\\].rounded-lg.p-6.h-fit');
  // fallback element selection if class changes
  const indicio = indicioBox || document.querySelector('div[aria-hidden]') || document.querySelector('.flex.flex-col.gap-2');

  // prepare fallback plan
  const fallback = generateRemediationPlan(snapshot);

  // try BobIA endpoint
  try {
    // clear previous result immediately so repeated clicks replace the card
    const content = document.getElementById('indicio-content');
    if (content) content.innerHTML = '<p class="text-gray-200 mb-3">Consultando agente...</p>';
    // Ensure we send latest KPIs to the agent. Prefer live fetch so user gets current values.
    const select = document.querySelector('select[name="farm"]');
    const farmId = select && select.value ? Number(select.value) : (Number(getQueryParam('farmId')) || DEFAULT_FARM_ID);
    const period = localStorage.getItem('noc_selected_period') || (document.querySelector('input[name="periodo"]:checked') ? document.querySelector('input[name="periodo"]:checked').value : '30d');
    let liveKpi = null;
    try {
      liveKpi = await window.nocService.fetchKPIs(farmId, period);
    } catch (e) {
      // fallback to existing window.nocStatus if fetch fails
      liveKpi = null;
    }

    // build payload: prefer liveKpi, then window.nocStatus, then empty
    const payloadObj = liveKpi && Object.keys(liveKpi).length ? {
      timestamp: new Date().toISOString(),
      maquinas_count: liveKpi.maquinas_count,
      medicoes_count: liveKpi.medicoes_count,
      shares_aceitos: liveKpi.shares_aceitos,
      pct_shares_rejeitados: liveKpi.pct_shares_rejeitados,
      pct_shares_stale: liveKpi.pct_shares_stale,
      latencia_pool: liveKpi.latencia_pool
    } : (snapshot || {});

    const pergunta = JSON.stringify(payloadObj || {});
    // payload prepared for agent
    // Use AbortController to avoid hanging indefinitely
    const controller = new AbortController();
    const timeoutMs = 8000; // 8s timeout for agent calls
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    let resp = null;
    try {
      resp = await fetch('/bobIA/perguntar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pergunta }),
        signal: controller.signal
      });
    } catch (fetchErr) {
      // Abort or network error: show immediate feedback and rethrow to be handled below
      console.warn('Erro na chamada ao agente (fetch):', fetchErr);
      const content = document.getElementById('indicio-content');
      if (content) content.innerHTML = `<p class="text-gray-200 mb-3">Erro ao consultar agente: ${fetchErr && fetchErr.name === 'AbortError' ? 'tempo esgotado' : 'falha de rede'}. Aguardando fallback...</p>`;
      // clear timeout and allow outer catch/fallback to run
      clearTimeout(timeoutId);
      throw fetchErr;
    } finally {
      // ensure timeout cleared if fetch resolved/failed
      clearTimeout(timeoutId);
    }
    if (resp.ok) {
      const data = await resp.json();
      // prefer structured JSON result if provided by server
      if (data && data.resultado_json) {
        const parsed = data.resultado_json;
        // expect { diagnosis: string, steps: [..] }
        if (parsed.steps && Array.isArray(parsed.steps)) {
          // Render the structured JSON result directly (diagnosis + steps)
          renderAgentOutput(parsed, snapshot);
          return;
        } else if (parsed.diagnosis) {
          updateIndicioWithText(parsed.diagnosis);
          return;
        }
      }
        const resultText = data && (data.resultado || data.result) ? (data.resultado || data.result) : null;
        if (resultText) {
          // Sometimes the server returns a JSON string inside resultado. Try to parse it and render structured output if possible.
          try {
            const maybeJson = JSON.parse(resultText);
            if (maybeJson && (maybeJson.diagnosis || maybeJson.steps)) {
              renderAgentOutput(maybeJson, snapshot);
              window._nocAgentRendered = true;
              return;
            }
          } catch (e) {
            // not JSON, continue to render as text
          }
          // update indicio box with result from BobIA (wrap into short 3 steps if necessary)
          updateIndicioWithText(resultText);
          return;
        }
    }
  } catch (e) {
    console.warn('Erro ao consultar BobIA', e);
  }

  // fallback: show generated short plan
  updateIndicioWithPlan(fallback, snapshot);
}

function updateIndicioWithText(text) {
  // Render a simple diagnosis text using the common renderer
  renderAgentOutput({ diagnosis: text, steps: [] }, null);
}

function updateIndicioWithPlan(planSteps, snapshot) {
  // Build a summary from snapshot and render with the common renderer
  const summary = snapshot && snapshot.status ? Object.entries(snapshot.status).filter(([k,v])=>v!=='ideal').map(([k,v])=>`${k}: ${v}`).join(' · ') : '';
  const diagnosis = summary || 'Indício gerado pelo agente';
  renderAgentOutput({ diagnosis, steps: planSteps }, snapshot);
}

// Render agent output consistently: diagnosis and step-by-step list
function renderAgentOutput(resultObj, snapshot) {
  const content = document.getElementById('indicio-content');
  if (!content) return;
  // find nearest card header if present; do not require it to render content
  let title = null;
  try {
    const card = content.closest('.flex.flex-col.gap-2');
    if (card) title = card.querySelector('h3');
  } catch (e) {
    title = null;
  }
  if (title) title.textContent = 'Indício / Ação sugerida';

  const diagnosis = (resultObj && resultObj.diagnosis) ? resultObj.diagnosis : 'Sem diagnóstico disponível';
  const steps = (resultObj && Array.isArray(resultObj.steps)) ? resultObj.steps : [];

  // summary from snapshot for context
  const summary = snapshot && snapshot.status ? Object.entries(snapshot.status).filter(([k,v])=>v!=='ideal').map(([k,v])=>`${k}: ${v}`).join(' · ') : '';

  let html = '';
  // Diagnosis block (escaped)
  html += `<p class="text-gray-200 mb-3"><strong class="text-lg">${escapeHtml(diagnosis)}</strong></p>`;
  if (summary) html += `<p class="text-gray-400 mb-3 text-sm">Contexto: ${escapeHtml(summary)}</p>`;

  // Step-by-step section
  if (steps.length) {
    html += '<h4 class="text-sm text-[#FFAE00] mb-2">Passo a passo</h4>';
    html += '<ol class="ml-3 list-decimal space-y-2 text-sm text-gray-200">';
    steps.forEach(s => {
      const clean = String(s).replace(/^\s*\d+\)\s*/, '');
      html += `<li class="font-ibm-mono">${escapeHtml(clean)}</li>`;
    });
    html += '</ol>';
  } else {
    html += '<p class="text-sm text-gray-400">Nenhuma ação sugerida disponível.</p>';
  }

  html += '<p class="text-xs text-gray-500 mt-3">Clique em "Consultar Agente" novamente para atualizar o diagnóstico.</p>';

  content.innerHTML = html;
}

// simple HTML escaper to avoid injection when inserting strings
function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function apiFetch() {
  // FILTRO DE FARMS

  // FILTRO DE DATA HORA

  // BUSCA DE DADOS WORKERS
  const ws = new WebSocket('ws://localhost:3333/ws')
  ws.onmessage = e => {
  
  const { workers, sondas } = JSON.parse(e.data)
  
  setInterval(() => {
    console.log("======== DADOS ========");
    console.log("WORKERS: ", workers)
    console.log("SONDAS: ", sondas)
  }, 2000);
  // atualizar gráficos e KPIs aqui
}
  // BUSCA DE DADOS SONDA
  
  // PLOTAGEM DOS GRÁFICOS
}

// function connectWebSocketChannel() {

//   const client = new Client({
//   brokerURL: 'ws://localhost:8080/ws',
//   connectHeaders: {
//     login: 'usuario',
//     passcode: 'senha',
//     // ou Authorization: 'Bearer SEU_TOKEN'
//   },
// }



const respostaIA = document.getElementById('resposta-bobia')
let resumo = []

const contexto = 
`
`

async function gerarResposta() {
    const pergunta = contexto;

    const response = await fetch('/bobIA/perguntar', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ pergunta })
    });

    const data = await response.json();
    console.log("Dados da IA DATA.RESULTADO: ", data.resultado)
    console.log("Dados da IA DATA: ", data)

    respostaIA.innerHTML = data.resultado;
}
