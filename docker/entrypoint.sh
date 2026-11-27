#!/bin/sh
# The container's one job: serve the scoring API (task T-602, simplified by D-038).
#
# This file used to switch between three modes — `api`, `dashboard` and `both` — because the
# image carried a Streamlit dashboard as well as the API. The dashboard is gone; the browser
# front end is a separate Node app in `web/` and a client of this service over HTTP. One
# process, one port, no mode argument to get wrong.
#
# **`$PORT` is honoured first and that is not optional.** Cloud Run assigns a port and
# injects it as `PORT`; a container that ignores it binds to the wrong one and is killed for
# failing its health check, with nothing in the logs to say why (see deploy/cloudrun).
set -eu

PORT="${PORT:-${LEADSCORE_API_PORT:-8000}}"
HOST="${LEADSCORE_API_HOST:-0.0.0.0}"

# A leftover mode argument from an older `docker run ... dashboard` should fail loudly
# rather than be ignored, so nobody spends an afternoon wondering why the dashboard is the
# API. `api` is still accepted, because that is what the Dockerfile's CMD passes.
MODE="${1:-api}"
if [ "${MODE}" != "api" ]; then
    echo "unknown mode '${MODE}'. This image serves the API only; the front end is the" >&2
    echo "separate Node app in web/ (D-038)." >&2
    exit 2
fi

echo "starting the API on ${HOST}:${PORT}"
exec python -m uvicorn leadscore.api.main:app --host "${HOST}" --port "${PORT}"
