# RFI Workflow

[![CI](https://github.com/<owner>/<repo>/actions/workflows/ci.yml/badge.svg)](https://github.com/<owner>/<repo>/actions/workflows/ci.yml)

Work in progress

## Run it

Needs Docker only; no `.env` file.

```bash
docker compose up
```

Open http://localhost:3000. The first start builds the images and takes a few minutes.

If a port is already in use on your machine, set another one in a `.env` file: `DB_PORT`, `API_PORT` or `WEB_PORT` (with `WEB_PORT`, also set `WEB_ORIGIN` to the new address).

Reset everything, including the database: `docker compose down -v`.
