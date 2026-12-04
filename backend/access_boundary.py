"""Contain private records and mutations until verified authorization exists."""
import re

from starlette.responses import JSONResponse


PUBLIC_READ_PATHS = frozenset({
    '/', '/health', '/capabilities', '/docs', '/docs/oauth2-redirect',
    '/redoc', '/openapi.json', '/stakeholders/types',
    '/verification/storm-events', '/verification/leaderboard',
})
PUBLIC_ALERT_PATH = re.compile(r'/alerts/(?:active|summary|[1-9][0-9]*)\Z')


class DataAccessBoundary:
    """An unavailable boundary, not an authentication or tenant implementation.

    The allowlist contains public source records and capability descriptions.
    No environment key, header or asserted role enables private access. Denial
    happens before request-body parsing and FastAPI database dependencies.
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] == 'websocket':
            await send({'type': 'websocket.close', 'code': 1008})
            return
        if scope['type'] != 'http':
            await self.app(scope, receive, send)
            return

        path = scope.get('path', '').rstrip('/') or '/'
        public_read = scope.get('method') in {'GET', 'HEAD'} and (
            path in PUBLIC_READ_PATHS or PUBLIC_ALERT_PATH.fullmatch(path) is not None
        )
        if not public_read:
            response = JSONResponse(
                status_code=503,
                content={
                    'status': 'unavailable',
                    'code': 'AUTHORIZED_DATA_ACCESS_UNAVAILABLE',
                    'detail': 'Private records and changes are unavailable until verified operator and tenant authorization is implemented. No request content was read or recorded.',
                },
                headers={'Cache-Control': 'no-store'},
            )
            await response(scope, receive, send)
            return

        async def no_store(message):
            if message['type'] == 'http.response.start':
                message = {**message, 'headers': [
                    (key, value) for key, value in message.get('headers', [])
                    if key.lower() != b'cache-control'
                ] + [(b'cache-control', b'no-store')]}
            await send(message)

        await self.app(scope, receive, no_store)
