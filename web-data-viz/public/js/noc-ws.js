// WebSocket client skeleton for NOC real-time updates
// This file provides a small wrapper to connect to a backend WebSocket and receive
// incremental updates for KPIs, eficiencia and medicao_rede. It is not enabled by
// default; use it later to replace polling with push updates.

function connectNocWebSocket({url = 'ws://localhost:3333/ws', onMessage = null, onOpen = null, onClose = null} = {}) {
  let ws = null;
  function start() {
    ws = new WebSocket(url);
    ws.onopen = e => {
      console.log('NOC WS connected', url);
      if (onOpen) onOpen(e);
    };
    ws.onmessage = e => {
      try {
        const payload = JSON.parse(e.data);
        // payload expected shape: { type: 'kpi'|'eficiencia'|'medicao', data: ... }
        if (onMessage) onMessage(payload);
      } catch (err) {
        console.warn('Invalid WS message', err);
      }
    };
    ws.onclose = e => {
      console.log('NOC WS closed, will not auto-reconnect (skeleton)');
      if (onClose) onClose(e);
    };
    ws.onerror = e => console.warn('NOC WS error', e);
    return ws;
  }

  function stop() {
    if (ws) { ws.close(); ws = null; }
  }

  return { start, stop };
}

// expose to global for manual use
window.nocWs = { connectNocWebSocket };

/*
Usage (example):
const client = window.nocWs.connectNocWebSocket({
  url: 'ws://localhost:3333/ws',
  onMessage: (payload) => {
    // payload: { type, data }
    // update charts/KPIs accordingly
  }
});
client.start();
*/
