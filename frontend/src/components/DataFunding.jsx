import React, { useState, useEffect, useRef } from 'react';
import { Database, DollarSign, BarChart3, ExternalLink } from 'lucide-react';

const API = process.env.REACT_APP_API_URL || 'http://localhost:8000';

const DATA_SOURCES = [
  {
    name: 'NWS Alerts API',
    agency: 'National Weather Service',
    url: 'https://api.weather.gov',
    status: 'implemented',
    cost: 'Free',
    type: 'API',
    endpoint: '/alerts/active',
    latency: 'Real-time (5 min poll)',
    domains: ['meteorology', 'hydrology'],
    notes: 'No API key required. Uses User-Agent header for identification.',
  },
  {
    name: 'NCEI Storm Events',
    agency: 'National Centers for Environmental Information',
    url: 'https://www.ncdc.noaa.gov/stormevents/',
    status: 'unavailable',
    cost: 'Free',
    type: 'API / CSV',
    endpoint: 'Adapter not implemented',
    latency: 'No observations retrieved',
    domains: ['meteorology', 'hydrology', 'wildfire'],
    notes: 'The former placeholder did not retrieve Storm Events observations. A key alone does not enable verification.',
  },
  {
    name: 'Anthropic Claude API',
    agency: 'Anthropic',
    url: 'https://www.anthropic.com',
    status: 'disabled',
    cost: 'Pay-per-token',
    type: 'LLM API',
    endpoint: '/v1/messages',
    latency: 'No model requests enabled',
    domains: ['multi_domain'],
    notes: 'Processing is blocked pending verified operator authorization, consent and spending controls. No request is sent.',
  },
  {
    name: 'EPA AirNow API',
    agency: 'Environmental Protection Agency',
    url: 'https://www.airnowapi.org',
    status: 'planned',
    cost: 'Free',
    type: 'API',
    endpoint: '/aq/observation/zipCode/current/',
    latency: 'Hourly',
    domains: ['air_quality', 'public_health'],
    notes: 'Free API key required. AQI data for 400+ monitoring stations.',
  },
  {
    name: 'USGS StreamStats',
    agency: 'US Geological Survey',
    url: 'https://streamstats.usgs.gov',
    status: 'planned',
    cost: 'Free',
    type: 'API',
    endpoint: '/streamstats/v3/streamflow',
    latency: 'Real-time (15 min)',
    domains: ['hydrology'],
    notes: 'Stream gauge data for flood prediction and water resource management.',
  },
  {
    name: 'NOAA Climate Data Online',
    agency: 'NOAA',
    url: 'https://www.ncdc.noaa.gov/cdo-web/',
    status: 'planned',
    cost: 'Free',
    type: 'API',
    endpoint: '/cdo-web/api/v2/',
    latency: 'Daily (climate records)',
    domains: ['meteorology', 'agriculture'],
    notes: 'Historical climate normals, station data, temperature/precipitation.',
  },
  {
    name: 'NASA FIRMS (Wildfire)',
    agency: 'NASA',
    url: 'https://firms.modaps.eosdis.nasa.gov',
    status: 'planned',
    cost: 'Free',
    type: 'API / GeoJSON',
    endpoint: '/api/area/csv/',
    latency: '3–12 hour satellite pass',
    domains: ['wildfire'],
    notes: 'Near real-time active fire data from MODIS and VIIRS satellites.',
  },
  {
    name: 'USDA NASS CropScape',
    agency: 'USDA National Agricultural Statistics Service',
    url: 'https://nassgeodata.gmu.edu/CropScape/',
    status: 'planned',
    cost: 'Free',
    type: 'API / WMS',
    endpoint: '/wms/services/',
    latency: 'Annual (updated seasonally)',
    domains: ['agriculture'],
    notes: 'Cropland data layer, planting dates, yield forecasts by county.',
  },
];

const FUNDING_SOURCES = [
  {
    category: 'Federal Grants',
    items: [
      { name: 'NOAA Climate & Societal Interactions', amount: '$50K–$500K', deadline: 'Rolling', url: 'https://cpo.noaa.gov/Divisions-Programs/Earth-System-Science-and-Modeling/Climate-and-Societal-Interactions' },
      { name: 'FEMA BRIC Program', amount: '$1M–$50M', deadline: 'Annual (Oct)', url: 'https://www.fema.gov/grants/mitigation/building-resilient-infrastructure-communities' },
      { name: 'NSF Convergence Accelerator', amount: '$750K–$5M', deadline: 'Rolling solicitations', url: 'https://www.nsf.gov/od/oia/convergenceaccelerator/' },
      { name: 'EPA STAR Grants', amount: '$100K–$1.5M', deadline: 'Annual', url: 'https://www.epa.gov/research-grants' },
    ],
  },
  {
    category: 'State & Regional Programs',
    items: [
      { name: 'State Emergency Mgmt. Hazard Mitigation', amount: 'Varies', deadline: 'State-specific', url: null },
      { name: 'Regional Climate Resilience Funds', amount: '$25K–$250K', deadline: 'Rolling', url: null },
      { name: 'Utility Partnership R&D Programs', amount: '$10K–$100K', deadline: 'Ongoing', url: null },
    ],
  },
  {
    category: 'Private & Foundation',
    items: [
      { name: 'Bezos Earth Fund', amount: '$1M+', deadline: 'By invitation', url: 'https://www.bezosearthfund.org' },
      { name: 'Bloomberg Philanthropies (Climate)', amount: '$500K+', deadline: 'Annual', url: 'https://www.bloomberg.org/environment/' },
      { name: 'Schmidt Futures (AI + Climate)', amount: '$100K–$2M', deadline: 'Rolling', url: 'https://www.schmidtfutures.com' },
    ],
  },
];

export default function DataFunding() {
  const [leaderboard, setLeaderboard] = useState(null);
  const stormRequest = useRef(0);
  const [stormType, setStormType] = useState('Tornado');
  const [stormData, setStormData] = useState(null);
  const [loadingStorm, setLoadingStorm] = useState(false);
  const [activeTab, setActiveTab] = useState('sources');

  useEffect(() => {
    fetch(`${API}/verification/leaderboard`)
      .then(r => { if (!r.ok) throw new Error('Ranking status could not be loaded'); return r.json(); })
      .then(data => setLeaderboard(data))
      .catch(() => setLeaderboard({ status: 'error' }));
  }, []);

  const loadStormData = async () => {
    const request = ++stormRequest.current;
    const eventType = stormType;
    setLoadingStorm(true);
    setStormData(null);
    try {
      const resp = await fetch(`${API}/verification/storm-events?event_type=${encodeURIComponent(eventType)}`);
      if (!resp.ok) throw new Error('Historical lookup status could not be loaded');
      await resp.json();
      // Older servers may return fixed mock values or unrelated observations.
      // This adapter has no verified Storm Events data contract to display.
      if (request === stormRequest.current) setStormData({ status: 'unavailable', event_type: eventType });
    } catch (err) {
      if (request === stormRequest.current) setStormData({ status: 'error', event_type: eventType });
    } finally {
      if (request === stormRequest.current) setLoadingStorm(false);
    }
  };

  const changeStormType = (value) => {
    stormRequest.current += 1;
    setStormType(value);
    setStormData(null);
    setLoadingStorm(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div>
        <h2 style={{ fontFamily: 'Syne, sans-serif', fontSize: '1.4rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Database size={22} color="var(--accent-cyan)" /> Data & Funding
        </h2>
        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>
          Data source capabilities, historical lookup status, verification limits, and funding references
        </p>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {[
          { id: 'sources', label: 'Data Sources' },
          { id: 'ncei', label: 'NCEI Verification' },
          { id: 'leaderboard', label: 'Accuracy Leaderboard' },
          { id: 'funding', label: 'Funding Directory' },
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={activeTab === t.id ? 'btn-primary' : 'btn-secondary'}
            style={{ fontSize: '0.78rem' }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'sources' && <DataSourcesPanel sources={DATA_SOURCES} />}
      {activeTab === 'ncei' && <NCEIPanel stormType={stormType} setStormType={changeStormType} stormData={stormData} loading={loadingStorm} onLoad={loadStormData} />}
      {activeTab === 'leaderboard' && <LeaderboardPanel data={leaderboard} />}
      {activeTab === 'funding' && <FundingPanel sources={FUNDING_SOURCES} />}
    </div>
  );
}

function DataSourcesPanel({ sources }) {
  const [filter, setFilter] = useState('all');
  const filtered = filter === 'all' ? sources : sources.filter(s => s.status === filter);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        {['all', 'implemented', 'unavailable', 'disabled', 'planned'].map(f => (
          <button key={f} className={filter === f ? 'btn-primary' : 'btn-secondary'} onClick={() => setFilter(f)} style={{ fontSize: '0.72rem', padding: '0.3rem 0.8rem', textTransform: 'capitalize' }}>
            {f}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {filtered.map(src => (
          <div key={src.name} className="envis-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                  <span style={{ fontFamily: 'Syne, sans-serif', fontWeight: 700, fontSize: '0.9rem' }}>{src.name}</span>
                  <span className={`badge ${src.status === 'implemented' ? 'badge-cyan' : 'badge-amber'}`}>{src.status}</span>
                  <span className="badge badge-cyan">{src.type}</span>
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '0.4rem' }}>{src.agency}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>{src.notes}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                  {src.domains.map(d => (
                    <span key={d} style={{ fontSize: '0.65rem', background: 'var(--navy-600)', color: 'var(--accent-purple)', border: '1px solid #9b59b644', borderRadius: '3px', padding: '1px 6px', textTransform: 'capitalize' }}>
                      {d.replace('_', ' ')}
                    </span>
                  ))}
                </div>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div style={{ fontSize: '0.75rem', color: src.cost === 'Free' ? 'var(--accent-green)' : 'var(--accent-amber)', fontWeight: 600 }}>{src.cost}</div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>{src.latency}</div>
                <code style={{ fontSize: '0.65rem', color: 'var(--text-muted)', display: 'block', marginTop: '0.25rem' }}>{src.endpoint}</code>
                <a href={src.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-cyan)', fontSize: '0.68rem', display: 'flex', alignItems: 'center', gap: '3px', justifyContent: 'flex-end', marginTop: '0.4rem', textDecoration: 'none' }} onClick={e => e.stopPropagation()}>
                  Docs <ExternalLink size={10} />
                </a>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function NCEIPanel({ stormType, setStormType, stormData, loading, onLoad }) {
  const STORM_TYPES = ['Tornado', 'Hurricane', 'Flood', 'Blizzard', 'Drought', 'Wildfire', 'Thunderstorm Wind', 'Hail', 'Winter Storm', 'Lightning'];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="envis-card">
        <h3 style={{ fontFamily: 'Syne, sans-serif', fontSize: '0.9rem', marginBottom: '0.75rem' }}>NCEI Storm Events Lookup Status</h3>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: '160px' }}>
            <label htmlFor="storm-event-type" style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em', display: 'block', marginBottom: '0.3rem' }}>
              Event Type
            </label>
            <select id="storm-event-type" value={stormType} onChange={e => setStormType(e.target.value)}>
              {STORM_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <button className="btn-primary" onClick={onLoad} disabled={loading}>
            {loading ? 'Checking...' : 'Check lookup status'}
          </button>
        </div>
      </div>

      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
        Historical observations are unavailable. The Storm Events adapter is not implemented; configuring an API key does not complete it.
      </p>
      {stormData && (
        <div className="envis-card" role="status" aria-live="polite">
          <h3>{stormData.status === 'error' ? 'Lookup status could not be loaded' : 'Historical observations unavailable'}</h3>
          <p>{stormData.event_type}: {stormData.status === 'error' ? 'Reconnect and retry the status check.' : 'No Storm Events observations were retrieved. Example numbers and unrelated climate records are not displayed as historical evidence.'}</p>
          <a href="https://www.ncdc.noaa.gov/stormevents/" target="_blank" rel="noopener noreferrer">Open the NCEI Storm Events source</a>
        </div>
      )}
    </div>
  );
}

function LeaderboardPanel({ data }) {
  return (
    <div className="envis-card" role="status">
      <h3><BarChart3 size={16} /> Accuracy ranking unavailable</h3>
      <p>No independently verified outcome provenance is bound to the recorded scores. Existing entries are preserved, but they are not ranked as validation evidence.</p>
      <p>{data === null ? 'Checking verification status…' : data?.status === 'error' ? 'The status request failed. Reopen this view to retry.' : 'Free-text outcome notes do not establish an observed event or a calibrated probability.'}</p>
    </div>
  );
}

function FundingPanel({ sources }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {sources.map(cat => (
        <div key={cat.category} className="envis-card">
          <h3 style={{ fontFamily: 'Syne, sans-serif', fontSize: '0.95rem', color: 'var(--accent-cyan)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <DollarSign size={15} /> {cat.category}
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {cat.items.map(item => (
              <div key={item.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', padding: '0.5rem 0', borderBottom: '1px solid var(--border)' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-primary)' }}>{item.name}</span>
                    {item.url && (
                      <a href={item.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-cyan)' }}>
                        <ExternalLink size={11} />
                      </a>
                    )}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>Deadline: {item.deadline}</div>
                </div>
                <span className="badge badge-green" style={{ flexShrink: 0 }}>{item.amount}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
