#!/bin/sh
# Waits for the database, migrates it, seeds an empty demo database, then starts the API.
set -e

MAX_ATTEMPTS=30
RETRY_SECONDS=2

attempt=1
until node src/db/ping.js; do
  if [ "$attempt" -ge "$MAX_ATTEMPTS" ]; then
    echo "Database not reachable after $MAX_ATTEMPTS attempts, giving up" >&2
    exit 1
  fi
  echo "Waiting for the database ($attempt/$MAX_ATTEMPTS)"
  attempt=$((attempt + 1))
  sleep "$RETRY_SECONDS"
done

npx knex migrate:latest

if [ "$DEMO_MODE" = "true" ]; then
  users_state=$(node src/db/usersState.js)
  if [ "$users_state" = "empty" ]; then
    node src/db/seed.js
  else
    echo "Seeds skipped: users table is $users_state"
  fi
fi

exec node src/server.js
