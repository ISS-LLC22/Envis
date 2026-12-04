from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from ..database import get_db
from ..models import ISLogEntry, HitMissEnum
from ..schemas import NCEIVerificationRequest
from ..services.ncei_verification import fetch_storm_events, verify_prediction

router = APIRouter(prefix="/verification", tags=["verification"])


@router.get("/storm-events")
async def storm_events(
    event_type: str = "Tornado",
    state: str = None,
    begin_year: int = None,
    end_year: int = None,
):
    return await fetch_storm_events(event_type, state, begin_year, end_year)


@router.post("/verify/{entry_id}")
async def verify_islog_entry(entry_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(ISLogEntry).where(ISLogEntry.id == entry_id))
    entry = result.scalar_one_or_none()
    if not entry:
        raise HTTPException(status_code=404, detail="IS-Log entry not found")

    verification = await verify_prediction(
        prediction_text=entry.prediction,
        confidence_score=entry.confidence_score,
        observed_outcome=entry.observed_outcome,
    )

    if verification["status"] == "verified":
        entry.brier_score = verification.get("brier_score")
        entry.hit_miss = HitMissEnum(verification.get("hit_miss", "pending"))
        entry.learning_delta = verification.get("learning_delta")
        await db.flush()

    return verification


@router.get("/leaderboard")
async def accuracy_leaderboard():
    # Existing scores may be manually entered or produced by the former
    # keyword matcher. Preserve those records; do not rank them as evidence.
    return {
        "status": "unavailable",
        "verification_status": "NOT_VERIFIED",
        "rows": [],
        "note": "Accuracy ranking is unavailable because no independently verified outcome provenance is bound to these records. Recorded scores remain unchanged and are not validation evidence.",
    }
