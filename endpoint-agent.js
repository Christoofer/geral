/**
 * Upty Endpoint Agent v3.1.0
 *
 * Roda dentro da rede (em cada máquina) e envia ao servidor Upty:
 *   - nome do equipamento (hostname) e usuário logado
 *   - IP e MAC da interface ativa
 *   - tipo de conexão: rede (ethernet) ou wifi
 *   - se wifi: nome do AP (SSID/BSSID), sinal, canal, banda, rádio, taxas
 *   - tempo de funcionamento (uptime) e horário de boot
 *
 * Uso:
 *   node upty-endpoint-agent.js
 *   UPTY_SERVER=http://192.168.1.10:3000 node upty-endpoint-agent.js
 *
 * Variáveis:
 *   UPTY_SERVER     URL do servidor Upty (padrão http://127.0.0.1:3000)
 *   UPTY_AGENT_KEY  Chave compartilhada (igual a AGENT_KEY no servidor)
 *   POLL_INTERVAL   Intervalo de envio em segundos (padrão 60)
 */

const http = require('http');
const https = require('https');
const os = require('os');
const { execFile } = require('child_process');

const AGENT_VERSION = '3.1.0';
const UPTY_SERVER = (process.env.UPTY_SERVER || 'http://127.0.0.1:3000').replace(/\/$/, '');
const AGENT_KEY = process.env.UPTY_AGENT_KEY || '';
const POLL_INTERVAL = Math.max(15, parseInt(process.env.POLL_INTERVAL || '60')) * 1000;

function run(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 15000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      resolve(err ? '' : String(stdout || ''));
    });
  });
}

// ───────── Interface ativa (IP + MAC) ─────────
function primaryInterface() {
  const ifaces = os.networkInterfaces() || {};
  const candidates = [];
  for (const [name, list] of Object.entries(ifaces)) {
    for (const i of list || []) {
      if (i.family === 'IPv4' && !i.internal && i.address) candidates.push({ name, address: i.address, mac: i.mac });
    }
  }
  // Prefere endereços privados de LAN
  const lan = candidates.find(c => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(c.address));
  return lan || candidates[0] || { name: '', address: '', mac: '' };
}

// ───────── Wi-Fi: Windows (netsh) ─────────
async function wifiWindows() {
  const out = await run('netsh', ['wlan', 'show', 'interfaces']);
  if (!out) return null;
  const get = (labels) => {
    for (const label of labels) {
      const re = new RegExp(`^\\s*${label}\\s*:\\s*(.+)$`, 'im');
      const m = out.match(re);
      if (m) return m[1].trim();
    }
    return '';
  };
  const state = get(['State', 'Estado']);
  const ssid = get(['SSID']);
  if (!ssid || !/connected|conectado/i.test(state)) return null;

  const signal = parseInt((get(['Signal', 'Sinal']) || '').replace('%', '')) || 0;
  const channel = get(['Channel', 'Canal']);
  const radio = get(['Radio type', 'Tipo de r\u00e1dio']);
  const band = get(['Band', 'Banda']) || (parseInt(channel) > 14 ? '5 GHz' : '2.4 GHz');

  return {
    connection_type: 'wifi',
    interface_name: get(['Name', 'Nome']),
    wifi_ssid: ssid,
    ap_bssid: get(['BSSID']),
    ap_name: ssid,
    ap_signal: signal,
    ap_channel: channel,
    ap_band: band,
    ap_radio: radio,
    ap_auth: get(['Authentication', 'Autentica\u00e7\u00e3o']),
    ap_rx_rate: get(['Receive rate \\(Mbps\\)', 'Taxa de recebimento \\(Mbps\\)']),
    ap_tx_rate: get(['Transmit rate \\(Mbps\\)', 'Taxa de transmiss\u00e3o \\(Mbps\\)']),
  };
}

// ───────── Wi-Fi: Linux (nmcli / iw) ─────────
async function wifiLinux() {
  const nm = await run('nmcli', ['-t', '-f', 'active,ssid,bssid,signal,chan,freq,rate,security', 'dev', 'wifi']);
  if (nm) {
    const line = nm.split('\n').find(l => l.startsWith('yes:'));
    if (line) {
      const parts = line.split(':');
      // bssid contém ':' — reconstrói
      const active = parts.shift();
      const ssid = parts.shift();
      const bssid = parts.splice(0, 6).join(':');
      const [signal, chan, freq, rate, security] = parts;
      const freqNum = parseInt(freq) || 0;
      return {
        connection_type: 'wifi',
        interface_name: '',
        wifi_ssid: ssid || '',
        ap_bssid: bssid || '',
        ap_name: ssid || '',
        ap_signal: parseInt(signal) || 0,
        ap_channel: chan || '',
        ap_band: freqNum >= 5000 ? '5 GHz' : freqNum ? '2.4 GHz' : '',
        ap_radio: '',
        ap_auth: security || '',
        ap_rx_rate: (rate || '').replace(/[^0-9]/g, ''),
        ap_tx_rate: (rate || '').replace(/[^0-9]/g, ''),
      };
    }
  }
  const iw = await run('iw', ['dev']);
  const dev = (iw.match(/Interface\s+(\S+)/) || [])[1];
  if (!dev) return null;
  const link = await run('iw', ['dev', dev, 'link']);
  if (!link || /Not connected/i.test(link)) return null;
  const pick = (re) => ((link.match(re) || [])[1] || '').trim();
  const freqNum = parseInt(pick(/freq:\s*(\d+)/)) || 0;
  return {
    connection_type: 'wifi',
    interface_name: dev,
    wifi_ssid: pick(/SSID:\s*(.+)/),
    ap_bssid: pick(/Connected to\s*([0-9a-f:]+)/i),
    ap_name: pick(/SSID:\s*(.+)/),
    ap_signal: parseInt(pick(/signal:\s*(-?\d+)/)) || 0,
    ap_channel: '',
    ap_band: freqNum >= 5000 ? '5 GHz' : freqNum ? '2.4 GHz' : '',
    ap_radio: '',
    ap_auth: '',
    ap_rx_rate: pick(/rx bitrate:\s*([\d.]+)/),
    ap_tx_rate: pick(/tx bitrate:\s*([\d.]+)/),
  };
}

// ───────── Wi-Fi: macOS (airport) ─────────
async function wifiMac() {
  const out = await run('/System/Library/PrivateFrameworks/Apple80211.framework/Versions/Current/Resources/airport', ['-I']);
  if (!out || /AirPort: Off/i.test(out)) return null;
  const pick = (label) => ((out.match(new RegExp(`^\\s*${label}:\\s*(.+)$`, 'im')) || [])[1] || '').trim();
  const ssid = pick('SSID');
  if (!ssid) return null;
  const channel = pick('channel');
  return {
    connection_type: 'wifi',
    interface_name: 'en0',
    wifi_ssid: ssid,
    ap_bssid: pick('BSSID'),
    ap_name: ssid,
    ap_signal: parseInt(pick('agrCtlRSSI')) || 0,
    ap_channel: channel,
    ap_band: parseInt(channel) > 14 ? '5 GHz' : '2.4 GHz',
    ap_radio: '',
    ap_auth: pick('link auth'),
    ap_rx_rate: pick('lastTxRate'),
    ap_tx_rate: pick('maxRate'),
  };
}

async function detectWifi() {
  try {
    if (process.platform === 'win32') return await wifiWindows();
    if (process.platform === 'darwin') return await wifiMac();
    return await wifiLinux();
  } catch {
    return null;
  }
}

async function linkSpeedEthernet(ifaceName) {
  try {
    if (process.platform === 'win32') {
      const out = await run('powershell', ['-NoProfile', '-Command',
        `(Get-NetAdapter | Where-Object {$_.Status -eq 'Up' -and $_.InterfaceDescription -notmatch 'Wi-Fi|Wireless'} | Select-Object -First 1 -ExpandProperty LinkSpeed)`]);
      return out.trim();
    }
    const out = await run('cat', [`/sys/class/net/${ifaceName}/speed`]);
    const v = parseInt(out);
    return v ? `${v} Mbps` : '';
  } catch {
    return '';
  }
}

async function loggedUser() {
  if (process.env.USERNAME) return `${process.env.USERDOMAIN || ''}\\${process.env.USERNAME}`.replace(/^\\/, '');
  if (process.env.USER) return process.env.USER;
  try { return (os.userInfo().username || ''); } catch { return ''; }
}

// ───────── Coleta ─────────
async function collect() {
  const iface = primaryInterface();
  const wifi = await detectWifi();
  const uptime = Math.round(os.uptime());
  const boot = new Date(Date.now() - uptime * 1000).toISOString();

  const base = {
    machine_key: `${os.hostname()}`.toLowerCase(),
    hostname: os.hostname(),
    ip_address: iface.address,
    mac_address: iface.mac || '',
    interface_name: iface.name,
    uptime_seconds: uptime,
    boot_time: boot,
    os_name: `${os.type()} ${os.release()}`,
    logged_user: await loggedUser(),
    agent_version: AGENT_VERSION,
  };

  if (wifi) return { ...base, ...wifi, interface_name: wifi.interface_name || base.interface_name };

  return {
    ...base,
    connection_type: iface.address ? 'ethernet' : 'unknown',
    link_speed: await linkSpeedEthernet(iface.name),
  };
}

// ───────── Envio ─────────
function post(payload) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${UPTY_SERVER}/api/endpoints/report`);
    const mod = url.protocol === 'https:' ? https : http;
    const body = JSON.stringify(payload);
    const headers = { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) };
    if (AGENT_KEY) headers['X-Upty-Agent-Key'] = AGENT_KEY;

    const req = mod.request({
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      method: 'POST',
      headers,
      timeout: 15000,
    }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => (res.statusCode >= 200 && res.statusCode < 300)
        ? resolve(data)
        : reject(new Error(`HTTP ${res.statusCode}: ${data.slice(0, 200)}`)));
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    req.write(body);
    req.end();
  });
}

async function cycle() {
  try {
    const data = await collect();
    await post(data);
    const conn = data.connection_type === 'wifi'
      ? `WiFi "${data.wifi_ssid}" (AP ${data.ap_bssid || '?'} / ${data.ap_signal}%)`
      : `Rede cabeada ${data.link_speed || ''}`.trim();
    console.log(`[${new Date().toLocaleString()}] ${data.hostname} ${data.ip_address} — ${conn} — uptime ${Math.floor(data.uptime_seconds / 3600)}h`);
  } catch (err) {
    console.error(`[${new Date().toLocaleString()}] Falha ao enviar:`, err.message);
  }
}

console.log(`Upty Endpoint Agent v${AGENT_VERSION} → ${UPTY_SERVER} (cada ${POLL_INTERVAL / 1000}s)`);
cycle();
setInterval(cycle, POLL_INTERVAL);
