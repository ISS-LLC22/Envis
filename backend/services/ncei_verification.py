"""Truth boundary for the unfinished Storm Events and outcome-verification adapters.

No keyed weather request or free-text outcome is sufficient evidence that a
specific prediction occurred. Preserve that unknown state until the observation,
event definition, location, time window and independent review can be bound.
"""
import math
from typing import Optional


async def fetch_storm_events(
    event_type: str,
    state: Optional[str] = None,
    begin_year: Optional[int] = None,
    end_year: Optional[int] = None,
) -> dict:
    # The previous adapter queried GHCND precipitation, not Storm Events, and
    # substituted fixed example numbers on failure. Neither is an observation
    # of the requested storm type. Do not issue that request or invent data.
    return {
        "event_type": event_type,
        "state": state,
        "begin_year": begin_year,
        "end_year": end_year,
        "status": "unavailable",
        "verification_status": "NOT_VERIFIED",
        "source": "NCEI Storm Events Database",
        "url": "https://www.ncdc.noaa.gov/stormevents/",
        "data": None,
        "note": "The Storm Events adapter is not implemented. No historical observations were retrieved. An API key alone does not enable this capability.",
    }


async def calculate_brier_score(
    predicted_probability: float,
    observed_outcome: bool,
) -> float:
    """Arithmetic only; callers must independently establish a binary outcome.

    This utility does not verify an observation or establish calibration. It is
    deliberately not called by the free-text verification endpoint.
    """
    if isinstance(predicted_probability, bool) or not isinstance(predicted_probability, (int, float)):
        raise ValueError("Predicted probability must be a finite number from 0 to 1")
    if not math.isfinite(predicted_probability) or not 0 <= predicted_probability <= 1:
        raise ValueError("Predicted probability must be a finite number from 0 to 1")
    if type(observed_outcome) is not bool:
        raise ValueError("An explicit boolean outcome is required; text is not an observation")
    return round((predicted_probability - int(observed_outcome)) ** 2, 4)


async def verify_prediction(
    prediction_text: str,
    confidence_score: float,
    observed_outcome: Optional[str],
) -> dict:
    # Preserve the public signature, but do not promote words such as
    # "incorrect" or "did not occur" to a verified event, score or learning.
    return {
        "status": "pending",
        "verification_status": "NOT_VERIFIED",
        "brier_score": None,
        "hit_miss": "pending",
        "learning_delta": None,
        "verification_note": "Verification is unavailable: free-text outcome notes are not independently verified observations. Define the predicted event and time/location, bind a source observation and review it before scoring. Existing records were not changed.",
    }
