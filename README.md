# ENVIS — Environmental Intelligence Platform

A development environmental-intelligence application with NWS ingestion code, recorded prediction logs and stakeholder views. Runtime availability and current source freshness are not established by this repository. AI processing, historical Storm Events observations and independent prediction verification are unavailable.

## Current integrity boundary

The AI endpoint returns HTTP 503 before model or database work. A configured provider key does not enable it. Verified operator authorization, consent and spending controls must exist before processing can be enabled.

Private IS-Log records, stakeholder record views, verification writes and ingestion requests also return HTTP 503 before their body or database dependency is read. There is no header, role label or environment switch that enables access. Startup does not create tables, start a scheduler or ingest records. Public source descriptions, explicit capability/status endpoints and read-only stored NWS alerts remain available; their availability does not establish current source freshness.

The Storm Events adapter returns an explicit unavailable response without making the former unrelated precipitation request or substituting fixed example numbers. Text such as “not confirmed,” “incorrect,” or “occurred” never becomes a verified observation. Existing recorded outcomes and scores are preserved; the verification endpoint does not change them, and they are not presented as an accuracy ranking.

Source-level tests and a successful frontend build do not establish production readiness, measured human acceptance, forecast calibration or implementation outcomes. Private processing remains closed until real authorization exists. The recorded frontend and backend dependency graphs pass their current audits; deployment and human acceptance gates remain open. See [the scoped repair record](docs/runtime-integrity-2026-12-03.md).

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, IBM Plex Mono + Syne (Google Fonts) |
| Backend | FastAPI (Python 3.11+), async |
| Database | PostgreSQL 15 + SQLAlchemy async + Alembic |
| AI | Provider processing disabled pending authority, consent and cost controls |
| NWS Ingest | Existing adapter code retained; manual and scheduled ingestion disabled |
| Verification | Storm Events adapter and verified outcome provenance unavailable |
| Deploy | Existing configuration retained; deployed availability not verified |

---

## Quick Start

### 1. Prerequisites

- Python 3.12 for the locked and tested backend environment
- Node.js 22.23.5 and npm 10.9.9 for the locked and tested frontend environment
- PostgreSQL 15+
- No provider API key is needed for the disabled AI path or local regression tests

### 2. Database Setup

```sql
CREATE DATABASE envis;
```

### 3. Backend

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --require-hashes --only-binary=:all: -r backend/bootstrap.lock
python -m pip install --require-hashes -r backend/requirements.lock
cp .env.template .env
# Edit the root .env with a local development DATABASE_URL

# Run (from project root)
uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```

Startup does not create or change database tables. Use a separately authorized migration and operating procedure before any future data processing is enabled. Public alert queries can read an existing local database; this repair does not create, seed or rewrite one.

### 4. Frontend

```bash
cd frontend
npm install --global npm@10.9.9 --ignore-scripts --no-audit --no-fund
npm ci --ignore-scripts
# Copy REACT_APP_API_URL=http://localhost:8000 into frontend/.env.local
npm start
```

App runs at **http://localhost:3000**

The development launcher retains the CRA application compiler and uses the patched development server. It binds to `127.0.0.1`, rejects foreign hosts/origins, and does not expose wildcard CORS. `HOST` and the legacy host-check escape hatch cannot widen this listener. This is a local development boundary, not authentication for the backend. Run `npm run test:development` to compile the actual app and exercise these request boundaries.

API docs at **http://localhost:8000/docs**

---

## Features

### 6 Navigation Tabs

| Tab | Description |
|---|---|
| System Overview | Stored NWS alerts, unverified recorded outcome summaries, explicit availability states |
| Claude Code | Architecture reference, API endpoints, data models, deployment guide |
| AI Wizard | Disabled processing with visible requirements and no provider request |
| IS-Log | Recorded prediction/outcome entries; no automatic outcome verification |
| Stakeholder Views | Route IS-Log entries to 8 audience-specific views |
| Data & Funding | Source capability registry, unavailable lookup/ranking status, funding references |

### IS-Log Fields

| Field | Type | Description |
|---|---|---|
| `id` | int | Auto-increment primary key |
| `domain` | enum | meteorology, hydrology, air_quality, wildfire, public_health, infrastructure, agriculture, multi_domain |
| `timestamp_issued` | datetime | When the prediction was made |
| `prediction` | text | The prediction statement |
| `data_sources` | JSON array | Named sources used |
| `confidence_score` | float 0–1 | Entered or historical value; calibration is not established |
| `uncertainty_band` | JSON `{low, high}` | Uncertainty range |
| `missing_data_flags` | JSON array | Identified data gaps |
| `era_stratum` | string | Historical time period of primary data |
| `stakeholder_outputs` | JSON dict | Per-stakeholder summaries |
| `observed_outcome` | text | Entered outcome note; independent provenance is not established |
| `hit_miss` | enum | hit / miss / partial / pending |
| `brier_score` | float 0–1 | (predicted - observed)² |
| `gap_flags_post` | JSON array | Post-event gap analysis |
| `learning_delta` | float | 0.5 - brier_score |
| `cross_domain_chain` | JSON array | Linked IS-Log entry IDs |

### AI Wizard — design requirements, not verified behavior

These historical requirements do not demonstrate that a model follows them. The provider service is disabled. Self-reported model confidence cannot establish a calibrated probability or uncertainty interval.

1. **Cite Sources** — Named data sources for every claim
2. **Show Confidence** — Explicit probability 0.0–1.0
3. **Separate Fact from Inference** — `[FACT]` / `[INFERENCE]` / `[ESTIMATE]` labels
4. **Name Data Gaps** — Missing data that would change the assessment
5. **No False Certainty** — Calibrated language ("may" not "will")
6. **Historical Comparison** — Baseline comparison required
7. **IS-Log provenance** — Any future log requires authorized processing and traceable evidence
8. **Flag Outside Confidence Range** — Explicit flag when beyond data bounds

### Stakeholder Types

| ID | Label | Jargon Level |
|---|---|---|
| `meteorologist` | Meteorologist | Technical |
| `emergency_manager` | Emergency Manager | Operational |
| `hospital` | Hospital / Healthcare | Medical-Operational |
| `school` | School Administrator | Administrative |
| `utility` | Utility / Infrastructure | Engineering-Operational |
| `agriculture` | Agriculture | Agronomic |
| `family` | Family / Public | Plain English |
| `researcher` | Researcher / Academic | Scientific |

---

## API Reference

See full interactive docs at `/docs` when the backend is running.

Key endpoints:

```
POST /alerts/ingest              Unavailable (503); no ingestion
GET  /alerts/active              List active alerts
GET  /alerts/summary             Alert summary by severity
POST /islog/                     Unavailable (503); no creation
GET  /islog/                     Unavailable (503); private records blocked
GET  /islog/stats                Unavailable (503); private statistics blocked
PATCH /islog/{id}                Unavailable (503); no changes
POST /wizard/query               Unavailable (503); no processing or log
GET  /stakeholders/types         Public audience descriptions
GET  /stakeholders/islog/{id}/{type}  Unavailable (503); private views blocked
GET  /verification/storm-events  Unavailable status; no historical observations
POST /verification/verify/{id}   Unavailable (503); no score changes
GET  /verification/leaderboard   Unavailable ranking; no verified provenance
GET  /capabilities              Explicit current capability restrictions
GET  /health                    Process available; limited operation, freshness unverified
```

---

## Deployment

The following inherited configuration notes are not deployment approval or proof of an operating service. Keep private processing closed until real authorization, operational receipts and the existing release gates are satisfied. No infrastructure or paid service was provisioned by this repair.

### Vercel (Frontend)

1. Connect GitHub repo to Vercel
2. Set root directory to `frontend`
3. Add env var: `REACT_APP_API_URL=https://your-backend.railway.app`

### Railway (Backend)

1. Connect GitHub repo
2. Set start command: `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`
3. Add env vars from `.env.template`
4. Provision a PostgreSQL plugin

### Environment Variables

See `.env.template` in the project root for all required variables.

---

## Data Sources

| Source | Agency | Cost | Status |
|---|---|---|---|
| NWS Alerts API | National Weather Service | Free | Ingestion code present; runtime and freshness unverified |
| NCEI Storm Events | NOAA | Free | Adapter unavailable; no observations returned |
| EPA AirNow | EPA | Free (key required) | Planned |
| USGS StreamStats | USGS | Free | Planned |
| NASA FIRMS Wildfire | NASA | Free | Planned |

---

## License

MIT
