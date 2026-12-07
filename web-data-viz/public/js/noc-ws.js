// // WebSocket client wrapper
// function connectNocWebSocket({ url = 'ws://localhost:3333/ws', onMessage = null, onOpen = null, onClose = null } = {}) {
//   let ws = null;
//   function start() {
//     ws = new WebSocket(url);
//     ws.onopen = e => { if (onOpen) onOpen(e); };
//     ws.onmessage = e => {
//       try { const payload = JSON.parse(e.data); if (onMessage) onMessage(payload); } catch (err) { console.warn('Invalid WS message', err); }
//     };
//     ws.onclose = e => { if (onClose) onClose(e); };
//     ws.onerror = e => console.warn('NOC WS error', e);
//     return ws;
//   }
//   function stop() { if (ws) { ws.close(); ws = null; } }
//   return { start, stop };
// }

// // expose to global
// window.nocWs = { connectNocWebSocket };
