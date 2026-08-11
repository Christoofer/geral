/**
 * Serviço "Monitoramentos" — agentes de endpoint na rede local.
 * Recebe relatórios dos agentes instalados nas máquinas:
 * nome do equipamento, IP, tipo de conexão (rede/wifi), AP conectado
 * (SSID, BSSID, sinal, canal, banda, taxas) e tempo de funcionamento.
 */
const express = require('express');
const fs = require('fs');
const path = require('path');

module.exports = function (db, authMiddleware, requirePerm) {
  const router = express.Router();
  const requireWrite = typeof requirePerm === 'function' ? requirePerm('monitors.write') : (req, res, next) => next();

  db.exec(`
    CREATE TABLE IF NOT EXISTS endpoint_agents (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab', abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))),
      machine_key TEXT NOT NULL UNIQUE,
      hostname TEXT NOT NULL DEFAULT '',
      ip_address TEXT NOT NULL DEFAULT '',
      mac_address TEXT NOT NULL DEFAULT '',
      connection_type TEXT NOT NULL DEFAULT 'unknown',
      interface_name TEXT NOT NULL DEFAULT '',
      link_speed TEXT NOT NULL DEFAULT '',
      wifi_ssid TEXT NOT NULL DEFAULT '',
      ap_bssid TEXT NOT NULL DEFAULT '',
      ap_name TEXT NOT NULL DEFAULT '',
      ap_signal INTEGER NOT NULL DEFAULT 0,
      ap_channel TEXT NOT NULL DEFAULT '',
      ap_band TEXT NOT NULL DEFAULT '',
      ap_radio TEXT NOT NULL DEFAULT '',
      ap_auth TEXT NOT NULL DEFAULT '',
      ap_rx_rate TEXT NOT NULL DEFAULT '',
      ap_tx_rate TEXT NOT NULL DEFAULT '',
      uptime_seconds INTEGER NOT NULL DEFAULT 0,
      boot_time TEXT NOT NULL DEFAULT '',
      os_name TEXT NOT NULL DEFAULT '',
      logged_user TEXT NOT NULL DEFAULT '',
      agent_version TEXT NOT NULL DEFAULT '',
      last_seen TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_endpoint_agents_seen ON endpoint_agents(last_seen);`);

  const AGENT_KEY = process.env.AGENT_KEY || '';

  function agentAuth(req, res, next) {
    if (!AGENT_KEY) return next();
    const key = req.headers['x-upty-agent-key'];
    if (key && String(key) === AGENT_KEY) return next();
    return authMiddleware(req, res, next);
  }

  const s = (v, max = 200) => String(v === undefined || v === null ? '' : v).slice(0, max);
  const n = (v) => {
    const i = parseInt(v);
    return Number.isFinite(i) ? i : 0;
  };

  // ── Recebe relatório do agente ──
  router.post('/report', agentAuth, (req, res) => {
    const d = req.body || {};
    const machineKey = s(d.machine_key || d.hostname, 120);
    if (!machineKey) return res.status(400).json({ error: 'machine_key ou hostname é obrigatório' });

    const type = ['wifi', 'ethernet', 'unknown'].includes(String(d.connection_type)) ? d.connection_type : 'unknown';

    const row = {
      machine_key: machineKey,
      hostname: s(d.hostname, 120),
      ip_address: s(d.ip_address, 60),
      mac_address: s(d.mac_address, 40),
      connection_type: type,
      interface_name: s(d.interface_name, 120),
      link_speed: s(d.link_speed, 40),
      wifi_ssid: s(d.wifi_ssid, 80),
      ap_bssid: s(d.ap_bssid, 40),
      ap_name: s(d.ap_name || d.ap_bssid, 120),
      ap_signal: n(d.ap_signal),
      ap_channel: s(d.ap_channel, 20),
      ap_band: s(d.ap_band, 20),
      ap_radio: s(d.ap_radio, 40),
      ap_auth: s(d.ap_auth, 60),
      ap_rx_rate: s(d.ap_rx_rate, 20),
      ap_tx_rate: s(d.ap_tx_rate, 20),
      uptime_seconds: n(d.uptime_seconds),
      boot_time: s(d.boot_time, 40),
      os_name: s(d.os_name, 120),
      logged_user: s(d.logged_user, 120),
      agent_version: s(d.agent_version, 20),
    };

    const cols = Object.keys(row);
    const placeholders = cols.map(() => '?').join(', ');
    const updates = cols.filter(c => c !== 'machine_key').map(c => `${c} = excluded.${c}`).join(', ');

    db.prepare(
      `INSERT INTO endpoint_agents (${cols.join(', ')}, last_seen)
       VALUES (${placeholders}, datetime('now','localtime'))
       ON CONFLICT(machine_key) DO UPDATE SET ${updates}, last_seen = datetime('now','localtime')`
    ).run(...cols.map(c => row[c]));

    res.json({ ok: true });
  });

  // ── Listagem ──
  router.get('/', authMiddleware, (req, res) => {
    const rows = db.prepare('SELECT * FROM endpoint_agents ORDER BY hostname ASC').all();
    res.json(rows);
  });

  router.delete('/:id', authMiddleware, requireWrite, (req, res) => {
    db.prepare('DELETE FROM endpoint_agents WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // ── Download do agente (para instalar nas máquinas da rede) ──
  router.get('/agent-script', authMiddleware, (req, res) => {
    const file = path.join(__dirname, '..', 'endpoint-agent.js');
    if (!fs.existsSync(file)) return res.status(404).json({ error: 'Arquivo do agente não encontrado' });
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="upty-endpoint-agent.js"');
    res.send(fs.readFileSync(file, 'utf8'));
  });

  return router;
};
