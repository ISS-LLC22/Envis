from fastapi import APIRouter, HTTPException
from ..schemas import WizardRequest
from ..services.ai_wizard import MODEL_UNAVAILABLE_REASON


router = APIRouter(prefix="/wizard", tags=["wizard"])


@router.post("/query")
async def wizard_query(payload: WizardRequest):
    # No database dependency or provider invocation before the authority gate.
    raise HTTPException(status_code=503, detail=MODEL_UNAVAILABLE_REASON)
