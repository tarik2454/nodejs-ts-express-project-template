# Express and TypeScript REST API template

The project uses Express 5, TypeScript, and Zod. Use Node.js 22.13 or later in the Node 22 line, or Node.js 24 and above. To select the Node.js 22 line declared in `.nvmrc`, run `nvm install` and `nvm use`.

```sh
npm ci
cp .env.example .env
npm run dev
```

By default the API listens on `http://127.0.0.1:3001`. Set `HOST` and `PORT` to change the address. Set `NODE_ENV=production` for production settings. Configure `CORS_ORIGINS` with a comma-separated list of allowed frontend origins when a separate origin needs access.

| Command                | Purpose                                      |
| ---------------------- | -------------------------------------------- |
| `npm run lint`         | Run ESLint, including Prettier for JS and TS |
| `npm run lint:fix`     | Apply ESLint fixes                           |
| `npm run lint:staged`  | Check staged files with ESLint and Prettier  |
| `npm run format:check` | Check formatting with Prettier               |
| `npm run format`       | Apply Prettier formatting                    |
| `npm run typecheck`    | Check application and test types             |
| `npm test`             | Run every `*.test.ts` file under `test/`     |
| `npm run build`        | Compile the application into `dist/`         |
| `npm start`            | Run the compiled server                      |

The CI workflow runs on pushes to `main` and on pull requests, using the Node.js version line from `.nvmrc` and the npm version from `package.json`. It installs locked dependencies, then runs lint, including JS and TS formatting, a separate Prettier check for other supported files, type checks, tests, and the build.

The `tsc` command uses TypeScript 7. The `typescript` alias supplies the TypeScript 6 API required by typescript-eslint.

## Pre-commit checks

Running `npm ci` in a Git clone installs the Husky hook. At commit time, lint-staged runs ESLint and its Prettier rule on staged JavaScript and TypeScript. Prettier checks other supported staged files directly. These checks report problems and leave the staged content intact. Use `npm run lint:fix` or `npm run format` to apply fixes, then stage the intended changes again.

## CI and dependency updates

CI scans the checked-out source with Gitleaks and redacts any secrets in the logs. It also audits production dependencies and checks that the Docker image builds. Dependabot checks npm packages, GitHub Actions, and the Docker base image weekly.

## Health and API documentation

- `GET /health/live` reports whether the HTTP server is up.
- `GET /health/ready` verifies that the events file can be read and validated. It responds with `503` when storage is unavailable.
- [Swagger UI](http://127.0.0.1:3001/swagger/) and [OpenAPI JSON](http://127.0.0.1:3001/openapi.json) are served in development on the configured port. The OpenAPI document describes the canonical events API and health endpoints. Its event schemas come from the Zod definitions.

## Run with Docker

```sh
docker build -t events-api .
docker run --rm -p 127.0.0.1:3001:3001 -v events-data:/app/data events-api
```

The production container runs as the `node` user and verifies readiness on `/health/ready`. The named volume stores the events file across restarts. The default container port is `3001`.

For a production deployment outside Docker, run `HUSKY=0 npm ci --include=dev`, build the app, and then run `npm prune --omit=dev` before starting it.

## Events API

The events collection is available at `/api/events`. The original path, `/api/contacts`, is an alias.

| Method and path          | Success                                         |
| ------------------------ | ----------------------------------------------- |
| `GET /api/events`        | `200` with the list of events                   |
| `GET /api/events/:id`    | `200` with one event                            |
| `POST /api/events`       | `201` with the created event and its `Location` |
| `PUT /api/events/:id`    | `200` with the replaced event                   |
| `DELETE /api/events/:id` | `204`                                           |

Send a complete JSON body for POST and PUT. The server assigns the ID on creation. Dates use `YYYY-MM-DD` on the API. Existing dates in the sample file are converted when read.

```json
{
  "title": "Community meetup",
  "img": "https://example.com/meetup.jpg",
  "description": "A meetup for local developers",
  "tags": ["community"],
  "date": "2027-01-15"
}
```

## Project layout

```text
src/
├── app.ts                    # Express setup and module registration
├── config.ts                 # Environment validation
├── server.ts                 # Server startup and shutdown
├── modules/events/
│   ├── events.routes.ts      # HTTP methods and paths
│   ├── events.controller.ts  # HTTP input and responses
│   ├── events.schema.ts      # Zod schemas and inferred types
│   └── events.service.ts     # Event operations and storage
├── modules/health/
│   └── health.routes.ts      # Liveness and readiness
├── openapi.ts                # API contract for Swagger UI
└── common/helpers/
    ├── error-handler.ts      # Central Express error middleware
    ├── http-error.ts         # Error type for HTTP responses
    └── validate-request.ts   # Request validation
```

Keep each API feature in its own folder under `src/modules/`. The events request flow is route → controller → service. Integration tests live in `test/`.

The demo data is stored in `db/events.json`. To run against a separate file, copy the sample file and set `EVENTS_FILE` to its path. Run a single application process per events file.
