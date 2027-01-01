# VESTRA

VESTRA is an open library of 3D clothing sets. People post a `.glb` model, orbit it in 3D, like it, and download it.

**Live site:** https://vestra-a4p4ds.freebuff.site

## How the live site works

- **Front end:** React 19, Vite 8, and Three.js. Vite builds it into `dist/`.
- **API:** a Cloudflare Worker in `worker/index.js`.
- **Database:** Cloudflare D1, bound as `DB`. It stores set records and likes.
- **File storage:** Cloudflare R2, bound as `FILES`. It stores the `.glb` model files.
- **Hosting:** Freebuff Sites, free plan. The site uses HTTPS and works in a phone browser.

The Worker serves the front end, the API, and the model files from one address.

## Requirements

- Node.js 20 or newer and npm.
- A Freebuff account to deploy online.

## Run locally

Install the dependencies first:

```bash
npm install
```

### Quick UI development

```bash
npm run dev
```

Open http://localhost:5173. The front end proxies `/api` and `/uploads` to the local Node API on port 3000.

This mode saves data to local files in `data/sets.json` and `data/uploads/`. It does **not** use D1 or R2.

### Worker mode (same code as the live site)

```bash
npm run build:site
npm run dev:worker
```

Open http://localhost:8787. Wrangler runs the Worker and serves the built front end from `dist/`. It simulates D1 and R2 locally under `.wrangler/`.

Run `npm run build:site` again after you change the Worker or the front end.

### Rebuild the starter models

```bash
npm run generate:seeds
npm run build:site
```

This rebuilds the five starter `.glb` files and `data/sets.json`. It changes local files only. Live data stays in D1 and R2.

## Deploy to Freebuff Sites

Production: https://vestra-a4p4ds.freebuff.site

1. Open this project in Freebuff.
2. Check that each environment you use has a D1 database named `DB` and an R2 bucket named `FILES`. Preview and Production have separate resources. The live site already has both.
3. Run the build:

   ```bash
   npm run build:site
   ```

   This builds the front end into `dist/`, copies the starter models to `dist/seeds/`, generates `worker/seed-data.js`, and bundles the Worker into `worker-dist/worker.js`.
4. Press **Publish** in Freebuff and choose **Preview** or **Production**. The project manifest is `sites.manifest.json`. You can also ask the coding agent to deploy that manifest, then publish the environment.
5. Open `https://<your-site>/api/health`. A new database returns `{"ok":true,"sets":5}`.

Preview is for tests. Production is for visitors. A test post in Preview does not appear in Production.

### What happens on first request

- The Worker creates the `sets` table in D1.
- If the table is empty, the Worker adds the five starter set records.
- The starter `.glb` files come from `dist/seeds/`. The Worker copies each file into R2 the first time someone requests it.
- A new post is saved to R2 first, then its record is saved to D1. If the database write fails, the Worker removes the new R2 file.

To update the live site, run `npm run build:site` again and deploy again. Existing D1 rows and R2 files stay in place.

## API

| Method | Path | Use |
| --- | --- | --- |
| `GET` | `/api/health` | Check the API and count the sets. |
| `GET` | `/api/sets` | List sets, newest first. |
| `POST` | `/api/sets` | Post a set. Send multipart form data with a `model` `.glb` file and the set fields. |
| `POST` | `/api/sets/:id/like` | Add one like to a set. |
| `GET` | `/uploads/:key` | Get a model file from R2. |

Uploads must be binary glTF (`.glb`) files, 30 MB or smaller.

## Project layout

```text
worker/index.js          Live Worker API and model file handler
worker/seed-data.js      Generated starter data (not tracked by git)
scripts/prepare-site.js  Copies starter models and writes worker/seed-data.js
scripts/generate-seeds.js Builds the five starter GLB files
sites.manifest.json      Freebuff Sites deploy manifest
wrangler.jsonc           Local Worker, D1, and R2 test setup
src/                     React front end
server/                  Local Node API used by npm run dev
data/                    Local starter models and local Node data
```

## Limits and notes

- The free Freebuff Sites plan sets limits on requests, database size, file storage, and writes. Check **Sites → Limits** in Freebuff.
- There are no user accounts. Anyone with the link can post a set and like a set.
- Each browser can like a set once. The browser keeps that state in `localStorage`; the count is saved in D1.
- `npm run dev` uses local disk storage. The live site uses D1 and R2 only.
