const snmp = require('net-snmp');

// ───────── OID Catalog ─────────
const SYS_OIDS = {
  sysDescr: '1.3.6.1.2.1.1.1.0',
  sysObjectID: '1.3.6.1.2.1.1.2.0',
  sysUpTime: '1.3.6.1.2.1.1.3.0',
  sysName: '1.3.6.1.2.1.1.5.0',
  sysServices: '1.3.6.1.2.1.1.7.0',
};

const UCD_OIDS = {
  cpuUser: '1.3.6.1.4.1.2021.11.9.0',
  cpuSystem: '1.3.6.1.4.1.2021.11.10.0',
  cpuIdle: '1.3.6.1.4.1.2021.11.11.0',
  memTotal: '1.3.6.1.4.1.2021.4.5.0',
  memAvail: '1.3.6.1.4.1.2021.4.6.0',
  memBuffer: '1.3.6.1.4.1.2021.4.14.0',
  memCached: '1.3.6.1.4.1.2021.4.15.0',
  diskTotal: '1.3.6.1.4.1.2021.9.1.6.1',
  diskUsed: '1.3.6.1.4.1.2021.9.1.8.1',
  diskPercent: '1.3.6.1.4.1.2021.9.1.9.1',
  load1: '1.3.6.1.4.1.2021.10.1.3.1',
  load5: '1.3.6.1.4.1.2021.10.1.3.2',
  load15: '1.3.6.1.4.1.2021.10.1.3.3',
  ioRead: '1.3.6.1.4.1.2021.11.58.0',
  ioWrite: '1.3.6.1.4.1.2021.11.59.0',
};

const HR_OIDS = {
  hrMemorySize: '1.3.6.1.2.1.25.2.2.0',
  hrProcessorLoad: '1.3.6.1.2.1.25.3.3.1.2',
  hrStorageType: '1.3.6.1.2.1.25.2.3.1.2',
  hrStorageDescr: '1.3.6.1.2.1.25.2.3.1.3',
  hrStorageUnits: '1.3.6.1.2.1.25.2.3.1.4',
  hrStorageSize: '1.3.6.1.2.1.25.2.3.1.5',
  hrStorageUsed: '1.3.6.1.2.1.25.2.3.1.6',
};

// hrStorageType enumeration
const HR_TYPE_RAM = '1.3.6.1.2.1.25.2.1.2';
const HR_TYPE_VIRTUAL_MEM = '1.3.6.1.2.1.25.2.1.3';
const HR_TYPE_FIXED_DISK = '1.3.6.1.2.1.25.2.1.4';

// Vendor MIBs
const MIKROTIK_OIDS = {
  cpuLoad: '1.3.6.1.2.1.25.3.3.1.2.1',                  // HR processor
  memTotal: '1.3.6.1.2.1.25.2.3.1.5.65536',            // hrStorage RAM index typical
  memUsed: '1.3.6.1.2.1.25.2.3.1.6.65536',
};

const CISCO_OIDS = {
  cpu5sec: '1.3.6.1.4.1.9.9.109.1.1.1.1.6.1',          // cpmCPUTotal5secRev
  cpu1min: '1.3.6.1.4.1.9.9.109.1.1.1.1.7.1',
  memPoolUsed: '1.3.6.1.4.1.9.9.48.1.1.1.5.1',         // ciscoMemoryPoolUsed
  memPoolFree: '1.3.6.1.4.1.9.9.48.1.1.1.6.1',
};

const FORTINET_OIDS = {
  cpu: '1.3.6.1.4.1.12356.101.4.1.3.0',                // fgSysCpuUsage
  mem: '1.3.6.1.4.1.12356.101.4.1.4.0',                // fgSysMemUsage
  disk: '1.3.6.1.4.1.12356.101.4.1.6.0',               // fgSysDiskUsage
};

const STORAGE_TABLE_OID = '1.3.6.1.2.1.25.2.3.1';
const SOFTWARE_INSTALLED_NAME_OID = '1.3.6.1.2.1.25.6.3.1.2';
const INTERFACE_OIDS = {
  ifDescr: '1.3.6.1.2.1.2.2.1.2',
  ifPhysAddress: '1.3.6.1.2.1.2.2.1.6',
  ipAdEntIfIndex: '1.3.6.1.2.1.4.20.1.2',
};

const ENTERPRISE_VENDORS = [
  ['1.3.6.1.4.1.9', 'Cisco'],
  ['1.3.6.1.4.1.11', 'HPE'],
  ['1.3.6.1.4.1.311', 'Microsoft'],
  ['1.3.6.1.4.1.6876', 'VMware'],
  ['1.3.6.1.4.1.2011', 'Huawei'],
  ['1.3.6.1.4.1.2636', 'Juniper'],
  ['1.3.6.1.4.1.4526', 'Netgear'],
  ['1.3.6.1.4.1.8072', 'Net-SNMP'],
  ['1.3.6.1.4.1.11863', 'Aruba'],
  ['1.3.6.1.4.1.14988', 'MikroTik'],
  ['1.3.6.1.4.1.171', 'D-Link'],
  ['1.3.6.1.4.1.890', 'Zyxel'],
  ['1.3.6.1.4.1.12356', 'Fortinet'],
  ['1.3.6.1.4.1.25506', 'H3C'],
  ['1.3.6.1.4.1.41112', 'Ubiquiti'],
  ['1.3.6.1.4.1.8767', 'Moxa'],
];

const TEXT_VENDOR_PATTERNS = [
  [/cisco/i, 'Cisco'],
  [/ubiquiti|unifi|airmax|airfiber/i, 'Ubiquiti'],
  [/mikrotik|routeros|routerboard/i, 'MikroTik'],
  [/fortinet|fortigate/i, 'Fortinet'],
  [/juniper/i, 'Juniper'],
  [/aruba|procurve/i, 'Aruba'],
  [/hewlett packard|hpe|hp /i, 'HPE'],
  [/d-?link/i, 'D-Link'],
  [/tp-?link|omada/i, 'TP-Link'],
  [/netgear/i, 'Netgear'],
  [/huawei/i, 'Huawei'],
  [/intelbras/i, 'Intelbras'],
  [/dell/i, 'Dell'],
  [/lenovo/i, 'Lenovo'],
  [/asus/i, 'ASUS'],
  [/acer/i, 'Acer'],
  [/apple|macbook|imac/i, 'Apple'],
  [/microsoft|windows/i, 'Microsoft'],
  [/vmware|esxi/i, 'VMware'],
];

// ───────── Helpers ─────────
function normalizeValue(value) {
  if (Buffer.isBuffer(value)) return value.toString().trim();
  if (value && typeof value === 'object' && typeof value.toString === 'function') {
    const str = value.toString();
    return str === '[object Object]' ? value : str.trim();
  }
  return value;
}

function toNumber(value) {
  const normalized = normalizeValue(value);
  const num = typeof normalized === 'number' ? normalized : parseFloat(normalized);
  return Number.isFinite(num) ? num : 0;
}

function clampPercent(value) {
  return Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
}

function normalizeMacAddress(value) {
  if (Buffer.isBuffer(value)) {
    return Array.from(value).map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':');
  }
  const normalized = String(normalizeValue(value) || '').trim();
  if (!normalized) return '';
  const octets = normalized.match(/[0-9a-f]{2}/gi);
  if (!octets || octets.length < 6) return '';
  return octets.slice(0, 6).map((i) => i.toUpperCase()).join(':');
}

function splitHostnameAndDomain(value) {
  const raw = String(value || '').trim();
  if (!raw) return { hostname: '', domain: '' };
  const parts = raw.split('.').filter(Boolean);
  if (parts.length < 2) return { hostname: raw, domain: '' };
  return { hostname: parts[0], domain: parts.slice(1).join('.') };
}

function inferCpuModel({ sysDescr = '', model = '' }) {
  const raw = `${sysDescr} ${model}`.replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  const patterns = [
    /(Intel[^,;()]*?(?:Xeon|Core|Pentium|Celeron|Atom)[^,;()]*)/i,
    /(AMD[^,;()]*?(?:Ryzen|EPYC|Opteron|Athlon)[^,;()]*)/i,
    /((?:Apple|ARM)[^,;()]*?(?:M1|M2|M3|Cortex)[^,;()]*)/i,
  ];
  for (const p of patterns) { const m = raw.match(p); if (m) return m[1].trim(); }
  return '';
}

function withTimeout(promise, ms, fallback = null) {
  let timer;
  return Promise.race([
    promise,
    new Promise((resolve) => { timer = setTimeout(() => resolve(fallback), ms); }),
  ]).finally(() => clearTimeout(timer));
}

function createSession(target, community = 'public', version = '2c', port = 161, options = {}) {
  const snmpVersion = version === '1' ? snmp.Version1 : snmp.Version2c;
  return snmp.createSession(target, community, {
    port: parseInt(port, 10) || 161,
    version: snmpVersion,
    timeout: options.timeout ?? 5000,
    retries: options.retries ?? 1,
    backoff: 1,
  });
}

function getOidMap(target, community, version, port, oidMap, options = {}) {
  return new Promise((resolve) => {
    const session = createSession(target, community, version, port, options);
    const keys = Object.keys(oidMap);
    const oids = Object.values(oidMap);
    let done = false;
    const finish = (val) => { if (done) return; done = true; try { session.close(); } catch(_){} resolve(val); };
    try {
      session.get(oids, (error, varbinds) => {
        if (error || !Array.isArray(varbinds)) return finish(null);
        const result = {};
        const responded = [];
        const failed = [];
        varbinds.forEach((vb, i) => {
          if (!vb || snmp.isVarbindError(vb)) { failed.push(oids[i]); return; }
          result[keys[i]] = normalizeValue(vb.value);
          responded.push(oids[i]);
        });
        result.__responded = responded;
        result.__failed = failed;
        finish(result);
      });
    } catch (err) { finish(null); }
  });
}

function walkOidValues(target, community, version, port, oid, options = {}) {
  return new Promise((resolve) => {
    const values = [];
    const session = createSession(target, community, version, port, options);
    let done = false;
    const finish = () => { if (done) return; done = true; try { session.close(); } catch(_){} resolve(values); };
    try {
      session.walk(oid, options.maxRepetitions ?? 20, (varbinds) => {
        for (const vb of varbinds) {
          if (!vb || snmp.isVarbindError(vb)) continue;
          values.push(normalizeValue(vb.value));
        }
      }, finish);
    } catch (_) { finish(); }
  });
}

function walkOidEntries(target, community, version, port, oid, options = {}) {
  return new Promise((resolve) => {
    const entries = [];
    const session = createSession(target, community, version, port, options);
    let done = false;
    const finish = () => { if (done) return; done = true; try { session.close(); } catch(_){} resolve(entries); };
    try {
      session.walk(oid, options.maxRepetitions ?? 20, (varbinds) => {
        for (const vb of varbinds) {
          if (!vb || snmp.isVarbindError(vb)) continue;
          entries.push({ oid: vb.oid, value: vb.value });
        }
      }, finish);
    } catch (_) { finish(); }
  });
}

// Walk storage table column-by-column (more tolerant than tableColumns on Windows)
async function getStorageTable(target, community, version, port, options = {}) {
  const cols = ['hrStorageType', 'hrStorageDescr', 'hrStorageUnits', 'hrStorageSize', 'hrStorageUsed'];
  const oids = cols.map((k) => HR_OIDS[k]);
  const results = await Promise.all(
    oids.map((o) => walkOidEntries(target, community, version, port, o, options))
  );
  const rows = {};
  cols.forEach((col, ci) => {
    for (const entry of results[ci]) {
      const idx = entry.oid.split('.').pop();
      if (!rows[idx]) rows[idx] = {};
      if (col === 'hrStorageType') {
        // OID value
        rows[idx][col] = String(entry.value || '').replace(/^OID:\s*/, '').trim();
      } else if (col === 'hrStorageDescr') {
        rows[idx][col] = String(normalizeValue(entry.value) || '').trim();
      } else {
        rows[idx][col] = toNumber(entry.value);
      }
    }
  });
  return Object.values(rows);
}

function parseOsFromSysDescr(descr) {
  if (!descr) return { os_name: '', os_version: '', os_arch: '' };
  const raw = String(descr).trim();
  const lower = raw.toLowerCase();
  let os_name = '', os_version = '', os_arch = '';
  if (lower.includes('windows')) {
    os_name = 'Windows';
    const m = raw.match(/windows\s+([^;,]+)/i);
    if (m) os_version = m[1].trim();
  } else if (lower.includes('linux')) {
    os_name = 'Linux';
    const m = raw.match(/linux\s+\S+\s+(\S+)/i);
    if (m) os_version = m[1].trim();
  } else if (lower.includes('routeros')) os_name = 'RouterOS';
  else if (lower.includes('ios')) os_name = 'Cisco IOS';
  else if (lower.includes('mac os') || lower.includes('macos') || lower.includes('darwin')) os_name = 'macOS';
  else if (lower.includes('freebsd')) os_name = 'FreeBSD';
  else if (lower.includes('fortios')) os_name = 'FortiOS';
  else if (lower.includes('vmware') || lower.includes('esxi')) os_name = 'VMware ESXi';

  if (lower.includes('x86_64') || lower.includes('amd64')) os_arch = 'x86_64';
  else if (lower.includes('i386') || lower.includes('i686') || lower.includes('x86')) os_arch = 'x86';
  else if (lower.includes('aarch64') || lower.includes('arm64')) os_arch = 'arm64';
  else if (lower.includes('arm')) os_arch = 'arm';

  return { os_name, os_version, os_arch };
}

function detectManufacturer({ sysObjectID = '', sysDescr = '', model = '' }) {
  for (const [prefix, vendor] of ENTERPRISE_VENDORS) {
    if (String(sysObjectID).startsWith(prefix)) return vendor;
  }
  const text = `${sysDescr} ${model}`.trim();
  for (const [pattern, vendor] of TEXT_VENDOR_PATTERNS) {
    if (pattern.test(text)) return vendor;
  }
  return '';
}

function inferModel({ sysDescr = '', manufacturer = '' }) {
  const raw = String(sysDescr).replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  const cleaned = raw
    .replace(/software.*$/i, '').replace(/version.*$/i, '')
    .replace(/kernel.*$/i, '').replace(/snmp.*$/i, '').trim();
  if (manufacturer && cleaned.toLowerCase().startsWith(manufacturer.toLowerCase())) {
    return cleaned.slice(manufacturer.length).replace(/^[-,:\s]+/, '').slice(0, 80).trim();
  }
  return cleaned.slice(0, 80);
}

function classifyDevice({ sysDescr = '', manufacturer = '', model = '', openPorts = [], os_name = '' }) {
  const text = `${sysDescr} ${manufacturer} ${model} ${os_name}`.toLowerCase();
  if (openPorts.includes(9100) || text.includes('printer')) return 'printer';
  if (text.includes('access point') || text.includes('wireless ap') || text.includes('wifi') || text.includes('wi-fi') || text.includes('wlan') || text.includes('unifi ap')) return 'access_point';
  if (text.includes('antenna') || text.includes('airmax') || text.includes('airfiber') || text.includes('rocket m') || text.includes('nano station')) return 'antenna';
  if (text.includes('switch') || text.includes('procurve') || text.includes('catalyst') || text.includes('arubaos-switch')) return 'switch';
  if (text.includes('router') || text.includes('gateway') || text.includes('routeros') || text.includes('edgerouter') || text.includes('mikrotik')) return 'router';
  if (text.includes('firewall') || text.includes('fortigate') || text.includes('pfsense') || text.includes('sophos')) return 'firewall';
  if (text.includes('notebook') || text.includes('laptop') || text.includes('macbook') || text.includes('thinkpad') || text.includes('latitude') || text.includes('elitebook')) return 'notebook';
  if (text.includes('desktop') || text.includes('optiplex') || text.includes('prodesk') || text.includes('veriton') || text.includes('imac')) return 'desktop';
  if (text.includes('server') || text.includes('vmware') || text.includes('hyper-v') || text.includes('proliant') || text.includes('poweredge') || openPorts.includes(22)) return 'server';
  if (openPorts.includes(3389) || openPorts.includes(445) || openPorts.includes(135)) return 'desktop';
  return 'workstation';
}

// ───────── Platform detection ─────────
function detectPlatform({ sysObjectID = '', sysDescr = '' }) {
  const oid = String(sysObjectID || '');
  const desc = String(sysDescr || '').toLowerCase();
  if (oid.startsWith('1.3.6.1.4.1.311') || desc.includes('windows')) return 'windows';
  if (oid.startsWith('1.3.6.1.4.1.14988') || desc.includes('routeros') || desc.includes('mikrotik')) return 'mikrotik';
  if (oid.startsWith('1.3.6.1.4.1.9') || desc.includes('cisco ios') || desc.includes('cisco nx-os')) return 'cisco';
  if (oid.startsWith('1.3.6.1.4.1.12356') || desc.includes('fortios') || desc.includes('fortigate')) return 'fortinet';
  if (oid.startsWith('1.3.6.1.4.1.6876') || desc.includes('vmware') || desc.includes('esxi')) return 'vmware';
  if (oid.startsWith('1.3.6.1.4.1.8072') || desc.includes('linux') || desc.includes('freebsd') || desc.includes('darwin')) return 'linux';
  return 'generic';
}

// ───────── Metric collectors ─────────
async function collectSystem(target, community, version, port, options = {}) {
  return getOidMap(target, community, version, port, SYS_OIDS, { timeout: options.timeout ?? 3500, retries: options.retries ?? 1 });
}

async function collectUcdMetrics(target, community, version, port) {
  const values = await getOidMap(target, community, version, port, UCD_OIDS, { timeout: 4000, retries: 1 });
  if (!values) return null;
  const responded = (values.__responded || []).length;
  if (responded === 0) return null;

  const memTotalKB = toNumber(values.memTotal);
  const memAvailKB = toNumber(values.memAvail);
  const memBufferKB = toNumber(values.memBuffer);
  const memCachedKB = toNumber(values.memCached);
  const memUsedKB = memTotalKB > 0 ? Math.max(0, memTotalKB - memAvailKB - memBufferKB - memCachedKB) : 0;
  const memPercent = memTotalKB > 0 ? (memUsedKB / memTotalKB) * 100 : 0;

  const cpuUser = toNumber(values.cpuUser);
  const cpuSystem = toNumber(values.cpuSystem);
  const cpuUsage = cpuUser + cpuSystem;

  return {
    cpu_usage: cpuUsage > 0 ? clampPercent(cpuUsage) : null,
    memory_total: memTotalKB > 0 ? Math.round(memTotalKB * 1024) : null,
    memory_used: memTotalKB > 0 ? Math.round(memUsedKB * 1024) : null,
    memory_percent: memTotalKB > 0 ? clampPercent(parseFloat(memPercent.toFixed(1))) : null,
    disk_total: toNumber(values.diskTotal) > 0 ? Math.round(toNumber(values.diskTotal) * 1024) : null,
    disk_used: toNumber(values.diskUsed) > 0 ? Math.round(toNumber(values.diskUsed) * 1024) : null,
    disk_percent: toNumber(values.diskPercent) > 0 ? clampPercent(toNumber(values.diskPercent)) : null,
    load_1: toNumber(values.load1),
    load_5: toNumber(values.load5),
    load_15: toNumber(values.load15),
    _raw_io_read: toNumber(values.ioRead),
    _raw_io_write: toNumber(values.ioWrite),
    _source: 'ucd',
  };
}

async function collectHostResourceMetrics(target, community, version, port) {
  const [baseInfo, processorLoads, storageRows] = await Promise.all([
    getOidMap(target, community, version, port, { hrMemorySize: HR_OIDS.hrMemorySize }, { timeout: 4000, retries: 1 }),
    walkOidValues(target, community, version, port, HR_OIDS.hrProcessorLoad, { timeout: 4000, retries: 1, maxRepetitions: 25 }),
    getStorageTable(target, community, version, port, { timeout: 5000, retries: 1, maxRepetitions: 25 }),
  ]);

  const cpuSamples = (processorLoads || []).map(toNumber).filter((v) => v >= 0);
  const hasStorage = storageRows && storageRows.length > 0;
  if (!hasStorage && cpuSamples.length === 0 && !baseInfo) return null;

  let memoryTotal = 0, memoryUsed = 0, diskTotal = 0, diskUsed = 0;

  // hrMemorySize fallback (KB)
  if (baseInfo && toNumber(baseInfo.hrMemorySize) > 0) {
    memoryTotal = toNumber(baseInfo.hrMemorySize) * 1024;
  }

  if (hasStorage) {
    for (const row of storageRows) {
      const type = String(row.hrStorageType || '').trim();
      const descr = String(row.hrStorageDescr || '').trim();
      const descLower = descr.toLowerCase();
      const units = toNumber(row.hrStorageUnits);
      const size = toNumber(row.hrStorageSize);
      const used = toNumber(row.hrStorageUsed);
      if (!units || !size) continue;
      const totalBytes = units * size;
      const usedBytes = units * Math.max(0, used);
      if (totalBytes <= 0) continue;

      const isRamByType = type === HR_TYPE_RAM;
      const isRamByDesc = !type && (descLower.includes('physical memory') || descLower.includes('real memory') || descLower === 'memory' || descLower.includes('ram'));
      const isVirtual = type === HR_TYPE_VIRTUAL_MEM || descLower.includes('virtual memory') || descLower.includes('swap') || descLower.includes('cached memory') || descLower.includes('buffer memory');
      const isFixedDisk = type === HR_TYPE_FIXED_DISK;
      const looksLikeDisk = !type && (/^[a-z]:\\?/i.test(descr) || descLower.startsWith('/') || descLower.includes('fixed disk') || descLower.includes('flash') || descLower.includes('storage') || descLower.includes('disk'));

      if (isRamByType || isRamByDesc) {
        // Prefer the RAM entry from storage table over hrMemorySize
        memoryTotal = totalBytes;
        memoryUsed = usedBytes;
        continue;
      }
      if (isVirtual) continue;
      if (isFixedDisk || looksLikeDisk) {
        diskTotal += totalBytes;
        diskUsed += usedBytes;
      }
    }
  }

  const cpuUsage = cpuSamples.length > 0 ? cpuSamples.reduce((s, v) => s + v, 0) / cpuSamples.length : null;
  const memoryPercent = memoryTotal > 0 ? (memoryUsed / memoryTotal) * 100 : null;
  const diskPercent = diskTotal > 0 ? (diskUsed / diskTotal) * 100 : null;

  return {
    cpu_usage: cpuUsage !== null ? clampPercent(parseFloat(cpuUsage.toFixed(1))) : null,
    memory_total: memoryTotal > 0 ? Math.round(memoryTotal) : null,
    memory_used: memoryTotal > 0 ? Math.round(memoryUsed) : null,
    memory_percent: memoryPercent !== null ? clampPercent(parseFloat(memoryPercent.toFixed(1))) : null,
    disk_total: diskTotal > 0 ? Math.round(diskTotal) : null,
    disk_used: diskTotal > 0 ? Math.round(diskUsed) : null,
    disk_percent: diskPercent !== null ? clampPercent(parseFloat(diskPercent.toFixed(1))) : null,
    load_1: 0, load_5: 0, load_15: 0,
    _source: 'host-resources',
    _cpu_cores: cpuSamples.length,
  };
}

async function collectMikrotikMetrics(target, community, version, port) {
  const vals = await getOidMap(target, community, version, port, MIKROTIK_OIDS, { timeout: 4000, retries: 1 });
  if (!vals) return null;
  const cpu = toNumber(vals.cpuLoad);
  const memTotal = toNumber(vals.memTotal);
  const memUsed = toNumber(vals.memUsed);
  if (!cpu && !memTotal) return null;
  return {
    cpu_usage: cpu > 0 ? clampPercent(cpu) : null,
    memory_total: memTotal > 0 ? memTotal : null,
    memory_used: memUsed > 0 ? memUsed : null,
    memory_percent: memTotal > 0 ? clampPercent((memUsed / memTotal) * 100) : null,
    disk_total: null, disk_used: null, disk_percent: null,
    load_1: 0, load_5: 0, load_15: 0,
    _source: 'mikrotik',
  };
}

async function collectCiscoMetrics(target, community, version, port) {
  const vals = await getOidMap(target, community, version, port, CISCO_OIDS, { timeout: 4000, retries: 1 });
  if (!vals) return null;
  const cpu = toNumber(vals.cpu5sec) || toNumber(vals.cpu1min);
  const used = toNumber(vals.memPoolUsed);
  const free = toNumber(vals.memPoolFree);
  const total = used + free;
  if (!cpu && !total) return null;
  return {
    cpu_usage: cpu > 0 ? clampPercent(cpu) : null,
    memory_total: total > 0 ? total : null,
    memory_used: total > 0 ? used : null,
    memory_percent: total > 0 ? clampPercent((used / total) * 100) : null,
    disk_total: null, disk_used: null, disk_percent: null,
    load_1: 0, load_5: 0, load_15: 0,
    _source: 'cisco',
  };
}

async function collectFortinetMetrics(target, community, version, port) {
  const vals = await getOidMap(target, community, version, port, FORTINET_OIDS, { timeout: 4000, retries: 1 });
  if (!vals) return null;
  const cpu = toNumber(vals.cpu);
  const mem = toNumber(vals.mem);
  const disk = toNumber(vals.disk);
  if (!cpu && !mem && !disk) return null;
  return {
    cpu_usage: cpu > 0 ? clampPercent(cpu) : null,
    memory_percent: mem > 0 ? clampPercent(mem) : null,
    memory_total: null, memory_used: null,
    disk_percent: disk > 0 ? clampPercent(disk) : null,
    disk_total: null, disk_used: null,
    load_1: 0, load_5: 0, load_15: 0,
    _source: 'fortinet',
  };
}

async function collectNetworkInterfaces(target, community, version, port) {
  const [descs, macs, ipIdx] = await Promise.all([
    walkOidEntries(target, community, version, port, INTERFACE_OIDS.ifDescr, { timeout: 3500, retries: 0, maxRepetitions: 25 }),
    walkOidEntries(target, community, version, port, INTERFACE_OIDS.ifPhysAddress, { timeout: 3500, retries: 0, maxRepetitions: 25 }),
    walkOidEntries(target, community, version, port, INTERFACE_OIDS.ipAdEntIfIndex, { timeout: 3500, retries: 0, maxRepetitions: 25 }),
  ]);
  const names = new Map(), macMap = new Map(), ipMap = new Map();
  for (const e of descs) { const i = e.oid.split('.').pop(); const n = String(normalizeValue(e.value) || '').trim(); if (i && n) names.set(i, n); }
  for (const e of macs) { const i = e.oid.split('.').pop(); const m = normalizeMacAddress(e.value); if (i && m) macMap.set(i, m); }
  for (const e of ipIdx) { const i = String(toNumber(e.value)); const ip = e.oid.split('.').slice(-4).join('.'); if (!i || i === '0' || !ip) continue; if (!ipMap.has(i)) ipMap.set(i, []); ipMap.get(i).push(ip); }
  const idxs = new Set([...names.keys(), ...macMap.keys(), ...ipMap.keys()]);
  return Array.from(idxs).map((i) => ({ name: names.get(i) || `if${i}`, ip: (ipMap.get(i) || [])[0] || '', mac: macMap.get(i) || '' })).filter((it) => it.name || it.ip || it.mac);
}

async function collectInstalledSoftware(target, community, version, port) {
  const values = await walkOidValues(target, community, version, port, SOFTWARE_INSTALLED_NAME_OID, { timeout: 4500, retries: 0, maxRepetitions: 25 });
  if (!Array.isArray(values) || values.length === 0) return [];
  return Array.from(new Set(values.map((v) => String(normalizeValue(v) || '').replace(/\s+/g, ' ').trim()).filter((v) => v.length >= 2))).slice(0, 200);
}

// Pick best value: prefer non-null/non-zero; never overwrite a real value with null
function pickBetter(a, b) {
  if (a === null || a === undefined) return b ?? null;
  if (b === null || b === undefined) return a;
  if (typeof a === 'number' && typeof b === 'number') {
    if (a > 0) return a;
    return b > 0 ? b : a;
  }
  return a;
}

function mergeMetricsArr(parts) {
  const out = {
    cpu_usage: null, memory_total: null, memory_used: null, memory_percent: null,
    disk_total: null, disk_used: null, disk_percent: null,
    disk_iops_read: 0, disk_iops_write: 0,
    load_1: 0, load_5: 0, load_15: 0,
    _raw_io_read: undefined, _raw_io_write: undefined,
    _sources: [],
  };
  for (const p of parts) {
    if (!p) continue;
    out._sources.push(p._source || 'unknown');
    out.cpu_usage = pickBetter(out.cpu_usage, p.cpu_usage);
    out.memory_total = pickBetter(out.memory_total, p.memory_total);
    out.memory_used = pickBetter(out.memory_used, p.memory_used);
    out.memory_percent = pickBetter(out.memory_percent, p.memory_percent);
    out.disk_total = pickBetter(out.disk_total, p.disk_total);
    out.disk_used = pickBetter(out.disk_used, p.disk_used);
    out.disk_percent = pickBetter(out.disk_percent, p.disk_percent);
    out.load_1 = out.load_1 || p.load_1 || 0;
    out.load_5 = out.load_5 || p.load_5 || 0;
    out.load_15 = out.load_15 || p.load_15 || 0;
    if (p._raw_io_read !== undefined) out._raw_io_read = p._raw_io_read;
    if (p._raw_io_write !== undefined) out._raw_io_write = p._raw_io_write;
  }
  return out;
}

// Auto-fallback v2c -> v1 for sysDescr probe
async function probeSysDescr(target, community, version, port) {
  let sys = await collectSystem(target, community, version, port, { timeout: 3000, retries: 1 });
  let usedVersion = version;
  if ((!sys || !sys.sysDescr) && version !== '1') {
    sys = await collectSystem(target, community, '1', port, { timeout: 3000, retries: 1 });
    if (sys && sys.sysDescr) usedVersion = '1';
  }
  return { sys: sys || {}, version: usedVersion };
}

async function collectServerMetrics(target, community, version, port) {
  const probe = await probeSysDescr(target, community, version, port);
  const sys = probe.sys || {};
  const v = probe.version;
  const platform = detectPlatform({ sysObjectID: sys.sysObjectID, sysDescr: sys.sysDescr });

  const tasks = [];
  // Always try HOST-RESOURCES (works on Windows + Linux + most devices)
  tasks.push(collectHostResourceMetrics(target, community, v, port));
  // UCD for Linux/BSD
  if (platform === 'linux' || platform === 'generic') tasks.push(collectUcdMetrics(target, community, v, port));
  if (platform === 'mikrotik') tasks.push(collectMikrotikMetrics(target, community, v, port));
  if (platform === 'cisco') tasks.push(collectCiscoMetrics(target, community, v, port));
  if (platform === 'fortinet') tasks.push(collectFortinetMetrics(target, community, v, port));
  // Generic: try vendor MIBs as well (cheap if not supported)
  if (platform === 'generic') {
    tasks.push(collectMikrotikMetrics(target, community, v, port));
    tasks.push(collectCiscoMetrics(target, community, v, port));
    tasks.push(collectFortinetMetrics(target, community, v, port));
  }

  const parts = await Promise.all(tasks.map((p) => withTimeout(p, 8000, null)));
  const merged = mergeMetricsArr(parts);

  // Require at least one real metric
  const hasAny = merged.cpu_usage !== null || merged.memory_percent !== null || merged.disk_percent !== null
    || merged.memory_total || merged.disk_total
    || merged.load_1 || merged.load_5 || merged.load_15;
  if (!hasAny) return null;

  // Normalize nulls to 0 only when sending out (backwards compat with API consumer)
  return {
    cpu_usage: merged.cpu_usage ?? 0,
    memory_total: merged.memory_total ?? 0,
    memory_used: merged.memory_used ?? 0,
    memory_percent: merged.memory_percent ?? 0,
    disk_total: merged.disk_total ?? 0,
    disk_used: merged.disk_used ?? 0,
    disk_percent: merged.disk_percent ?? 0,
    disk_iops_read: 0,
    disk_iops_write: 0,
    load_1: merged.load_1 || 0,
    load_5: merged.load_5 || 0,
    load_15: merged.load_15 || 0,
    _raw_io_read: merged._raw_io_read,
    _raw_io_write: merged._raw_io_write,
    _platform: platform,
    _sources: merged._sources,
    _version_used: v,
    _sysDescr: String(sys.sysDescr || ''),
  };
}

async function collectDeviceFingerprint(target, community, version = '2c', port = 161) {
  const FT = 8000;
  const probe = await probeSysDescr(target, community, version, port);
  const sys = probe.sys || {};
  const v = probe.version;
  const [hostMetrics, networkInterfaces, softwareList] = await Promise.all([
    withTimeout(collectHostResourceMetrics(target, community, v, port), FT),
    withTimeout(collectNetworkInterfaces(target, community, v, port), FT, []),
    withTimeout(collectInstalledSoftware(target, community, v, port), FT, []),
  ]);

  if (!sys.sysDescr && !hostMetrics && (!networkInterfaces || networkInterfaces.length === 0)) return null;

  const sysDescr = String(sys.sysDescr || '');
  const sysNameRaw = String(sys.sysName || '');
  const identity = splitHostnameAndDomain(sysNameRaw);
  const manufacturer = detectManufacturer({ sysObjectID: sys.sysObjectID, sysDescr });
  const model = inferModel({ sysDescr, manufacturer });
  const osInfo = parseOsFromSysDescr(sysDescr);
  const primaryMac = (networkInterfaces || []).find((i) => i.mac)?.mac || '';
  const cpuModel = inferCpuModel({ sysDescr, model });

  return {
    sysDescr, sysName: sysNameRaw,
    hostname: identity.hostname || sysNameRaw, domain: identity.domain,
    sysObjectID: String(sys.sysObjectID || ''),
    sysServices: toNumber(sys.sysServices),
    sysUpTime: toNumber(sys.sysUpTime),
    manufacturer, model,
    os_name: osInfo.os_name, os_version: osInfo.os_version, os_arch: osInfo.os_arch,
    cpu_model: cpuModel,
    cpu_cores: hostMetrics?._cpu_cores || 0,
    ram_total_gb: hostMetrics?.memory_total ? Math.round((hostMetrics.memory_total / 1073741824) * 10) / 10 : 0,
    disk_total_gb: hostMetrics?.disk_total ? Math.round((hostMetrics.disk_total / 1073741824) * 10) / 10 : 0,
    mac_address: primaryMac,
    software_list: softwareList || [],
    network_interfaces: networkInterfaces || [],
  };
}

// ───────── Diagnose (full) ─────────
async function diagnoseTarget(target, community = 'public', version = '2c', port = 161) {
  const started = Date.now();
  const probe = await probeSysDescr(target, community, version, port);
  const sys = probe.sys || {};
  if (!sys.sysDescr) {
    return {
      reachable: false,
      version_tried: [version, version === '1' ? null : '1'].filter(Boolean),
      error: 'Sem resposta do alvo. Verifique: SNMP habilitado, community correta, firewall UDP/' + port + ' liberado, host alcançável.',
      elapsed_ms: Date.now() - started,
    };
  }
  const v = probe.version;
  const platform = detectPlatform({ sysObjectID: sys.sysObjectID, sysDescr: sys.sysDescr });
  const metrics = await withTimeout(collectServerMetrics(target, community, v, port), 12000);

  const status = {
    cpu: metrics && metrics.cpu_usage > 0,
    memory: metrics && metrics.memory_percent > 0,
    disk: metrics && metrics.disk_percent > 0,
  };

  const recs = [];
  if (!status.cpu) {
    if (platform === 'windows') recs.push('Windows: instale "SNMP Service" + "WMI SNMP Provider" e reinicie o serviço SNMP para expor CPU por core (HOST-RESOURCES).');
    else if (platform === 'linux') recs.push('Linux: instale net-snmp (snmpd) e habilite os módulos UCD-SNMP-MIB e HOST-RESOURCES-MIB.');
    else recs.push('CPU não reportada. Verifique se o dispositivo expõe hrProcessorLoad ou OID proprietário do vendor.');
  }
  if (!status.memory) recs.push('Memória não reportada. Em Windows requer "WMI SNMP Provider"; em Linux requer UCD-SNMP-MIB.');
  if (!status.disk && platform !== 'mikrotik' && platform !== 'cisco' && platform !== 'fortinet') {
    recs.push('Disco não reportado. Em Windows verifique se SNMP enxerga drives "Fixed Disk" (geralmente exige reinício do serviço após instalar WMI SNMP Provider).');
  }

  return {
    reachable: true,
    elapsed_ms: Date.now() - started,
    version_used: v,
    platform_detected: platform,
    sysDescr: sys.sysDescr,
    sysName: sys.sysName || '',
    sysObjectID: sys.sysObjectID || '',
    metrics_status: status,
    metrics_preview: metrics ? {
      cpu_usage: metrics.cpu_usage,
      memory_percent: metrics.memory_percent,
      memory_total_gb: metrics.memory_total ? +(metrics.memory_total / 1073741824).toFixed(2) : 0,
      disk_percent: metrics.disk_percent,
      disk_total_gb: metrics.disk_total ? +(metrics.disk_total / 1073741824).toFixed(2) : 0,
      load_1: metrics.load_1,
      sources: metrics._sources,
    } : null,
    recommendations: recs,
  };
}

module.exports = {
  classifyDevice,
  collectDeviceFingerprint,
  collectServerMetrics,
  detectManufacturer,
  detectPlatform,
  diagnoseTarget,
  parseOsFromSysDescr,
  UCD_OIDS,
  HOST_RESOURCE_OIDS: HR_OIDS,
};
