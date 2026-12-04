import React, { useState, useEffect, useRef } from 'react';
import { Activity, AlertTriangle, Database, Zap, TrendingUp, Globe } from 'lucide-react';

const API = process.env.REACT_APP_API_URL || 'http://localhost:8000';
const count = (value) => Number.isSafeInteger(value) && value >= 0 ? value : 'Unavailable';

async function readResponse(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('The data request failed');
  return response.json();
}

export default function SystemOverview() {
  const [alertSummary, setAlertSummary] = useState(null);
  const [islogStats, setIslogStats] = useState(null);
  const [activeAlerts, setActiveAlerts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [privateAccess, setPrivateAccess] = useState('checking');
  const requestId = useRef(0);

  const fetchData = async () => {
    const request = ++requestId.current;
    setLoading(true);
    setLastRefresh(null);
    setLoadError('');
    setPrivateAccess('checking');
    try {
      const readPrivateSummary = async () => {
        const capabilities = await readResponse(`${API}/capabilities`);
        if (capabilities?.private_records === 'unavailable') return { access: 'unavailable', stats: null };
        if (capabilities?.private_records !== 'available') throw new Error('Private capability was not confirmed');
        return { access: 'available', stats: await readResponse(`${API}/islog/stats`) };
      };
      const [alertRes, privateRes, alertListRes] = await Promise.allSettled([
        readResponse(`${API}/alerts/summary`),
        readPrivateSummary(),
        readResponse(`${API}/alerts/active?limit=10`),
      ]);
      if (request !== requestId.current) return;
      const alertData = alertRes.status === 'fulfilled' && count(alertRes.value?.total_active) !== 'Unavailable' ? alertRes.value : null;
      const privateState = privateRes.status === 'fulfilled' ? privateRes.value : { access: 'unknown', stats: null };
      const statsData = count(privateState.stats?.total_entries) !== 'Unavailable' ? privateState.stats : null;
      const alertList = alertListRes.status === 'fulfilled' && Array.isArray(alertListRes.value) ? alertListRes.value : null;
      setAlertSummary(alertData);
      setIslogStats(statsData);
      setActiveAlerts(alertList);
      setPrivateAccess(privateState.access);
      const errors = [];
      if (alertData && alertList) setLastRefresh(new Date().toLocaleTimeString());
      else errors.push('Some public alert records could not be loaded. Unavailable values are not zero. Refresh to retry.');
      if (privateState.access === 'unknown') errors.push('Private record availability or its response could not be confirmed. Refresh to retry.');
      else if (privateState.access === 'available' && !statsData) errors.push('The private record summary could not be confirmed. Refresh to retry.');
      setLoadError(errors.join(' '));
    } catch (err) {
      if (request === requestId.current) setLoadError('Records could not be loaded. Refresh to retry.');
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 60000);
    return () => { requestId.current += 1; clearInterval(interval); };
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <SectionHeader
        title="System Overview"
        subtitle="Stored NWS alerts · Recorded outcomes · Availability status"
        action={
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            {lastRefresh && (
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                Public alerts retrieved {lastRefresh}
              </span>
            )}
            <button className="btn-secondary" disabled style={{ fontSize: '0.7rem' }}>
              Ingestion unavailable
            </button>
            <button className="btn-secondary" onClick={fetchData} style={{ fontSize: '0.7rem' }}>
              Refresh
            </button>
          </div>
        }
      />
      {loadError && <div className="envis-card" role="alert">{loadError}</div>}
      {privateAccess === 'unavailable' && <div className="envis-card" role="status">Private records are unavailable pending verified authorization. No private record request was made.</div>}
      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Private records and changes are unavailable pending verified authorization. Automatic ingestion is disabled. Retrieving stored public alerts does not verify current source freshness; recorded outcome scores do not establish forecast accuracy.</p>

      <div className="grid-4">
        <StatCard
          icon={<AlertTriangle size={18} />}
          label="Stored Active NWS Alerts"
          value={loading ? '—' : count(alertSummary?.total_active)}
          color="var(--accent-amber)"
        />
        <StatCard
          icon={<Database size={18} />}
          label="IS-Log Entries"
          value={loading ? '—' : count(islogStats?.total_entries)}
          color="var(--accent-cyan)"
        />
        <StatCard
          icon={<TrendingUp size={18} />}
          label="Recorded Hit Rate (Unverified)"
          value={loading ? '—' : (typeof islogStats?.hit_rate === 'number' && Number.isFinite(islogStats.hit_rate) ? `${(islogStats.hit_rate * 100).toFixed(1)}%` : 'Unavailable')}
          color="var(--accent-green)"
        />
        <StatCard
          icon={<Activity size={18} />}
          label="Recorded Avg Brier (Unverified)"
          value={loading ? '—' : (typeof islogStats?.avg_brier_score === 'number' && Number.isFinite(islogStats.avg_brier_score) ? islogStats.avg_brier_score.toFixed(3) : 'Unavailable')}
          color="var(--accent-teal)"
          subtitle="Recorded values, not verified accuracy"
        />
      </div>

      <div className="grid-2">
        <AlertBySeverityCard data={alertSummary} loading={loading} />
        <ISLogPerformanceCard data={islogStats} loading={loading} />
      </div>

      <ActiveAlertsTable alerts={activeAlerts} loading={loading} />

      <div className="grid-2">
        <DataSourcesCard />
        <PlatformHealthCard />
      </div>
    </div>
  );
}

function SectionHeader({ title, subtitle, action }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <div>
        <h2 style={{ fontFamily: 'Syne, sans-serif', fontSize: '1.4rem', fontWeight: 700, color: 'var(--text-primary)' }}>
          {title}
        </h2>
        {subtitle && (
          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>{subtitle}</p>
        )}
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}

function StatCard({ icon, label, value, color, subtitle }) {
  return (
    <div className="envis-card" style={{ textAlign: 'center' }}>
      <div style={{ color, marginBottom: '0.5rem', display: 'flex', justifyContent: 'center' }}>{icon}</div>
      <div className="stat-value" style={{ color }}>{value}</div>
      <div className="stat-label">{label}</div>
      {subtitle && <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: 2 }}>{subtitle}</div>}
    </div>
  );
}

function AlertBySeverityCard({ data, loading }) {
  const SEVERITY_COLORS = {
    Extreme: 'var(--accent-red)',
    Severe: '#ff8c42',
    Moderate: 'var(--accent-amber)',
    Minor: 'var(--accent-teal)',
    Unknown: 'var(--text-muted)',
  };

  return (
    <div className="envis-card">
      <h3 style={{ fontFamily: 'Syne, sans-serif', fontSize: '0.95rem', marginBottom: '1rem' }}>
        Alerts by Severity
      </h3>
      {loading ? (
        <div className="loading-pulse" style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Loading...</div>
      ) : data?.by_severity ? (
        Object.entries(data.by_severity).map(([sev, count]) => (
          <div key={sev} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.8rem', color: SEVERITY_COLORS[sev] || 'var(--text-secondary)' }}>{sev}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{
                width: `${Math.min(count * 10, 120)}px`,
                height: '6px',
                background: SEVERITY_COLORS[sev] || 'var(--text-muted)',
                borderRadius: '3px',
                opacity: 0.7,
              }} />
              <span style={{ fontSize: '0.8rem', color: 'var(--text-primary)', minWidth: '24px', textAlign: 'right' }}>{count}</span>
            </div>
          </div>
        ))
      ) : (
        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No alert data — ingest from NWS to populate</div>
      )}
    </div>
  );
}

function ISLogPerformanceCard({ data, loading }) {
  const hits = count(data?.hits);
  const misses = count(data?.misses);
  const pending = count(data?.pending);

  return (
    <div className="envis-card">
      <h3 style={{ fontFamily: 'Syne, sans-serif', fontSize: '0.95rem', marginBottom: '1rem' }}>
        Recorded IS-Log Outcomes (Unverified)
      </h3>
      {loading ? (
        <div className="loading-pulse" style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Loading...</div>
      ) : (
        <>
          <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
            {[
              { label: 'Hits', value: hits, color: 'var(--accent-green)' },
              { label: 'Misses', value: misses, color: 'var(--accent-red)' },
              { label: 'Pending', value: pending, color: 'var(--accent-amber)' },
            ].map(({ label, value, color }) => (
              <div key={label} style={{ textAlign: 'center', flex: 1 }}>
                <div style={{ fontFamily: 'Syne, sans-serif', fontSize: '1.4rem', fontWeight: 700, color }}>{value}</div>
                <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>{label}</div>
              </div>
            ))}
          </div>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
              <span>Entered Avg Confidence (Uncalibrated)</span>
              <span>{data?.avg_confidence != null ? (data.avg_confidence * 100).toFixed(1) + '%' : 'N/A'}</span>
            </div>
            <div className="confidence-bar">
              <div className="confidence-fill" style={{ width: `${(data?.avg_confidence || 0) * 100}%` }} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function ActiveAlertsTable({ alerts, loading }) {
  const SEVERITY_BADGE = {
    Extreme: 'badge-red',
    Severe: 'badge-amber',
    Moderate: 'badge-amber',
    Minor: 'badge-cyan',
  };

  return (
    <div className="envis-card">
      <h3 style={{ fontFamily: 'Syne, sans-serif', fontSize: '0.95rem', marginBottom: '1rem' }}>
        Recent Active Alerts
      </h3>
      {loading ? (
        <div className="loading-pulse" style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Loading...</div>
      ) : !Array.isArray(alerts) ? (
        <div role="status">Stored alerts are unavailable. Refresh to retry.</div>
      ) : alerts.length === 0 ? (
        <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', padding: '1rem 0' }}>
          No active alerts were returned from the stored records. This does not establish that no current alerts exist.
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)' }}>
                {['Event', 'Severity', 'Urgency', 'Area', 'Expires'].map(h => (
                  <th key={h} style={{ padding: '0.5rem 0.75rem', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 500, fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {alerts.map((alert) => (
                <tr key={alert.id} style={{ borderBottom: '1px solid var(--border)', opacity: 0.9 }}>
                  <td style={{ padding: '0.6rem 0.75rem', color: 'var(--text-primary)' }}>{alert.event}</td>
                  <td style={{ padding: '0.6rem 0.75rem' }}>
                    <span className={`badge ${SEVERITY_BADGE[alert.severity] || 'badge-cyan'}`}>{alert.severity || '—'}</span>
                  </td>
                  <td style={{ padding: '0.6rem 0.75rem', color: 'var(--text-secondary)' }}>{alert.urgency || '—'}</td>
                  <td style={{ padding: '0.6rem 0.75rem', color: 'var(--text-secondary)', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{alert.area_desc || '—'}</td>
                  <td style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                    {alert.expires ? new Date(alert.expires).toLocaleString() : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function DataSourcesCard() {
  const sources = [
    { name: 'NWS Alerts API', url: 'api.weather.gov', status: 'implemented', color: 'var(--accent-green)' },
    { name: 'NCEI Storm Events', url: 'ncdc.noaa.gov/stormevents', status: 'unavailable', color: 'var(--accent-amber)' },
    { name: 'Anthropic Claude', url: 'anthropic.com', status: 'disabled', color: 'var(--accent-amber)' },
    { name: 'PostgreSQL DB', url: 'DATABASE_URL', status: 'implemented', color: 'var(--accent-green)' },
    { name: 'EPA AQI', url: 'airnowapi.org', status: 'planned', color: 'var(--accent-amber)' },
    { name: 'USGS StreamStats', url: 'streamstats.usgs.gov', status: 'planned', color: 'var(--accent-amber)' },
  ];

  return (
    <div className="envis-card">
      <h3 style={{ fontFamily: 'Syne, sans-serif', fontSize: '0.95rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <Globe size={16} /> Data Sources
      </h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {sources.map(src => (
          <div key={src.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-primary)' }}>{src.name}</div>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>{src.url}</div>
            </div>
            <span className="badge" style={{ color: src.color, background: `${src.color}22`, border: `1px solid ${src.color}44`, fontSize: '0.6rem' }}>
              {src.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PlatformHealthCard() {
  return (
    <div className="envis-card">
      <h3 style={{ fontFamily: 'Syne, sans-serif', fontSize: '0.95rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <Zap size={16} /> Platform Health
      </h3>
      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
        Runtime availability is not monitored by this dashboard.
      </p>
    </div>
  );
}
