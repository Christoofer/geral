import { useMemo, useState } from 'react';
import { Radio, Cable, Wifi, Clock, Monitor as MonitorIcon, Trash2, RefreshCw, Download, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { SortIndicator, compareValues, type SortDir } from '@/components/monitoring/SortIndicator';
import { useEndpointAgents, useDeleteEndpointAgent, formatUptime, isOnline, type EndpointAgent } from '@/hooks/useEndpointAgents';
import { IS_LOCAL } from '@/lib/api';

type SortKey = keyof EndpointAgent;

const MonitoringPage = () => {
  const { data: agents = [], isLoading, refetch, isRefetching } = useEndpointAgents();
  const del = useDeleteEndpointAgent();
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('hostname');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = agents.filter((a) =>
      !term ||
      [a.hostname, a.ip_address, a.wifi_ssid, a.ap_name, a.ap_bssid, a.logged_user]
        .some((v) => String(v || '').toLowerCase().includes(term)),
    );
    return [...filtered].sort((a, b) => compareValues(a[sortKey], b[sortKey], sortDir));
  }, [agents, search, sortKey, sortDir]);

  const wifiCount = agents.filter((a) => a.connection_type === 'wifi').length;
  const onlineCount = agents.filter((a) => isOnline(a.last_seen)).length;

  const SortableHead = ({ label, k, className }: { label: string; k: SortKey; className?: string }) => (
    <TableHead className={className}>
      <button onClick={() => toggleSort(k)} className="flex items-center gap-1.5 hover:text-foreground transition-colors">
        {label}
        <SortIndicator active={sortKey === k} dir={sortDir} />
      </button>
    </TableHead>
  );

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Radio className="h-6 w-6 text-primary" /> Monitoramentos
          </h1>
          <p className="text-sm text-muted-foreground">
            Agente de rede: equipamento, IP, tipo de conexão, ponto de acesso Wi-Fi e tempo de funcionamento.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching} className="gap-1.5">
            <RefreshCw className={`h-4 w-4 ${isRefetching ? 'animate-spin' : ''}`} /> Atualizar
          </Button>
          {IS_LOCAL && (
            <Button variant="outline" size="sm" asChild className="gap-1.5">
              <a href="/api/endpoints/agent-script" download>
                <Download className="h-4 w-4" /> Baixar agente
              </a>
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Equipamentos com agente', value: agents.length, icon: MonitorIcon },
          { label: 'Online (últimos 5 min)', value: onlineCount, icon: Radio },
          { label: 'Conectados por Wi-Fi', value: wifiCount, icon: Wifi },
        ].map((s) => (
          <div key={s.label} className="glass-card rounded-lg p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <s.icon className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-2xl font-bold">{s.value}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="glass-card rounded-lg p-4 flex items-start gap-3">
        <Info className="h-4 w-4 text-primary mt-0.5 shrink-0" />
        <div className="text-xs text-muted-foreground space-y-1">
          <p>
            Instale o agente em cada máquina da rede e execute:
            <code className="text-primary ml-1">
              UPTY_SERVER=http://SEU-SERVIDOR:3000 node upty-endpoint-agent.js
            </code>
          </p>
          <p>
            No Windows: <code className="text-primary">set UPTY_SERVER=http://SEU-SERVIDOR:3000 &amp;&amp; node upty-endpoint-agent.js</code>.
            O agente reporta a cada 60 segundos (variável <code>POLL_INTERVAL</code>).
          </p>
        </div>
      </div>

      <div className="glass-card rounded-lg overflow-hidden">
        <div className="p-4 border-b border-border">
          <Input
            placeholder="Buscar por equipamento, IP, SSID ou AP..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-sm"
          />
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <SortableHead label="Equipamento" k="hostname" />
                <SortableHead label="IP" k="ip_address" />
                <SortableHead label="Conexão" k="connection_type" />
                <SortableHead label="AP / Rede" k="ap_name" />
                <TableHead>Informações do AP</TableHead>
                <SortableHead label="Em funcionamento" k="uptime_seconds" />
                <SortableHead label="Usuário" k="logged_user" />
                <SortableHead label="Último contato" k="last_seen" />
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-sm text-muted-foreground py-10">
                    Carregando...
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-sm text-muted-foreground py-10">
                    Nenhum agente reportou ainda. Instale o agente nas máquinas da rede.
                  </TableCell>
                </TableRow>
              )}
              {rows.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${isOnline(a.last_seen) ? 'bg-success' : 'bg-muted-foreground'}`} />
                      <div>
                        <p className="font-medium">{a.hostname || '—'}</p>
                        <p className="text-xs text-muted-foreground">{a.os_name}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {a.ip_address || '—'}
                    {a.mac_address && <p className="text-muted-foreground">{a.mac_address}</p>}
                  </TableCell>
                  <TableCell>
                    {a.connection_type === 'wifi' ? (
                      <Badge variant="outline" className="gap-1 text-primary border-primary/30">
                        <Wifi className="h-3 w-3" /> Wi-Fi
                      </Badge>
                    ) : a.connection_type === 'ethernet' ? (
                      <Badge variant="outline" className="gap-1">
                        <Cable className="h-3 w-3" /> Rede
                      </Badge>
                    ) : (
                      <Badge variant="outline">Desconhecida</Badge>
                    )}
                    {a.interface_name && <p className="text-xs text-muted-foreground mt-1">{a.interface_name}</p>}
                  </TableCell>
                  <TableCell>
                    {a.connection_type === 'wifi' ? (
                      <div>
                        <p className="text-sm font-medium">{a.ap_name || a.wifi_ssid || '—'}</p>
                        <p className="text-xs text-muted-foreground font-mono">{a.ap_bssid || '—'}</p>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">{a.link_speed || 'Cabeada'}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {a.connection_type === 'wifi' ? (
                      <div className="space-y-0.5">
                        <p>Sinal: <span className="text-foreground">{a.ap_signal ? `${a.ap_signal}%` : '—'}</span></p>
                        <p>Canal {a.ap_channel || '—'} · {a.ap_band || '—'} · {a.ap_radio || '—'}</p>
                        <p>{a.ap_auth || '—'} · RX {a.ap_rx_rate || '—'} / TX {a.ap_tx_rate || '—'} Mbps</p>
                      </div>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5 text-sm">
                      <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                      {formatUptime(a.uptime_seconds)}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">{a.logged_user || '—'}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{a.last_seen || '—'}</TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => del.mutate(a.id)}
                      title="Remover registro"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
};

export default MonitoringPage;
