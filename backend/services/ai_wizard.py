"""Provider execution remains disabled until identity, authority and cost gates exist."""
from typing import Any, Optional


MODEL_UNAVAILABLE_REASON = (
    "AI processing is unavailable. This application has no verified operator "
    "authorization, consent or spending controls for model requests. Configuring "
    "an API key does not enable processing. No request was sent or logged."
)


class ModelProcessingUnavailable(RuntimeError):
    pass


async def run_wizard(
    query: str,
    domain: Optional[Any] = None,
    context: Optional[str] = None,
) -> dict:
    # Fail here as well as at the HTTP boundary so an internal caller cannot
    # bypass the gate. No SDK client, provider call, invented confidence or log.
    raise ModelProcessingUnavailable(MODEL_UNAVAILABLE_REASON)
