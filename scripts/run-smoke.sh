#!/bin/sh
# Start server on PORT (default 4100), wait for health, run smoke, clean up.
set -u
cd "$(dirname "$0")/.." || exit 1
PORT="${PORT:-4100}"
export PORT
timeout 30 node src/server.js > smoke-server.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT INT TERM
i=0
while [ $i -lt 20 ]; do
  if node -e "fetch('http://localhost:$PORT/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then
    echo "server healthy after ${i} tries"
    break
  fi
  i=$((i+1)); sleep 0.5
done
BASE_URL="http://localhost:$PORT" node scripts/smoke.js
RC=$?
echo "--- server log ---"
cat smoke-server.log
exit $RC
