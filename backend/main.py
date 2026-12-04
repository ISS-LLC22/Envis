from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .access_boundary import DataAccessBoundary
from .config import settings
from .routers import alerts, islog, wizard, stakeholders, verification

@asynccontextmanager
async def lifespan(app: FastAPI):
    # No schema creation, background ingestion or recorded-data mutation until
    # a verified operator and authorized operating path have been implemented.
    yield


app = FastAPI(
    title="ENVIS API",
    description="Environmental Intelligence Platform",
    version="1.0.0",
    lifespan=lifespan,
)

origins = [o.strip() for o in settings.CORS_ORIGINS.split(",")]
app.add_middleware(DataAccessBoundary)
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(alerts.router)
app.include_router(islog.router)
app.include_router(wizard.router)
app.include_router(stakeholders.router)
app.include_router(verification.router)


@app.get("/")
async def root():
    return {
        "name": "ENVIS API",
        "version": "1.0.0",
        "endpoints": ["/alerts", "/islog", "/wizard", "/stakeholders", "/verification"],
        "docs": "/docs",
    }


@app.get("/health")
async def health():
    return {
        'status': 'limited',
        'process': 'available',
        'private_data_access': 'unavailable',
        'scheduled_ingestion': 'disabled',
        'live_source_freshness': 'NOT_VERIFIED',
    }


@app.get('/capabilities')
async def capabilities():
    return {
        'private_records': 'unavailable',
        'record_changes': 'unavailable',
        'model_processing': 'unavailable',
        'historical_observations': 'unavailable',
        'independent_verification': 'unavailable',
        'stored_public_alerts': 'read_only',
        'live_source_freshness': 'NOT_VERIFIED',
    }
