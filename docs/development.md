<div align="left">

# Development and Deployment

This guide covers local setup, test execution, project conventions, and deployment guidance for API-Genius.

</div>

## Local Development Prerequisites

- Python 3.10 or later
- PostgreSQL
- Node.js 20 or later
- npm
- Google Gemini API key
- GitHub token for private repositories or predictable rate limits

## Backend Setup

```powershell
cd D:\API-Genius
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env_example .env
```

Configure `.env`:

```dotenv
DATABASE_URL=postgresql+psycopg://user:password@localhost:5432/api_genius
GOOGLE_API_KEY=your-google-api-key
GITHUB_TOKEN=your-github-token
SECRET_KEY=replace-with-a-random-secret
CORS_ORIGINS=http://localhost:5173,http://localhost:3000
```

Start the API:

```powershell
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Verify startup:

```powershell
Invoke-RestMethod http://localhost:8000/health
```

## Frontend Setup

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

The frontend defaults to port `5173` and defaults `VITE_API_URL` to `http://localhost:8000`.

Create a production bundle:

```powershell
npm run build
npm run preview
```

## PostgreSQL Setup

API-Genius requires PostgreSQL for SQLAlchemy entities and LangGraph checkpoints.

Example database URL:

```text
postgresql+psycopg://api_genius_user:password@localhost:5432/api_genius
```

The application normalizes the URL for both SQLAlchemy and `psycopg` and URL-encodes username and password components.

Database startup behavior:

- Missing application tables are created with `create_all`.
- LangGraph checkpoint tables are initialized through `PostgresSaver.setup`.
- No migration framework is currently configured.

## Testing

Run all tests:

```powershell
pytest
```

Run verbose output:

```powershell
pytest -v
```

The existing suite is primarily a PostgreSQL connection test. Recommended additions include:

- User registration and login
- Password verification
- Token expiry and signature validation
- Project ownership and isolation
- Thread ownership and cascading deletion
- GitHub URL validation
- Workflow run and interrupt behavior
- Feedback resumption
- Failure handling
- Technical Markdown section structure
- Public HTML structure and JavaScript syntax
- Frontend authentication and routing

## Code Organization

### Backend Routers

- `routes/authentication.py`: registration, login, bearer verification
- `routes/projects.py`: project CRUD
- `routes/threads.py`: thread CRUD and documentation retrieval
- `routes/workflow.py`: LangGraph execution and review
- `routes/dependencies.py`: ownership and dependency helpers

### Agent System

- `src/agents/graph/state.py`: workflow state
- `src/agents/graph/workflow.py`: graph and checkpoint setup
- `src/agents/graph/nodes.py`: repository, generation, review, and commit nodes
- `src/agents/llm/model.py`: model integration
- `config/prompts.py`: agent system prompts

### Database

- `database/connection.py`: engine and database sessions
- `database/models.py`: SQLAlchemy entities and enums
- `database/operations.py`: database CRUD functions

### Frontend

- `frontend/src/App.jsx`: application routes and project state
- `frontend/src/api.js`: API client and session token handling
- `frontend/src/AuthContext.jsx`: authentication context
- `frontend/src/pages/`: page-level views
- `frontend/src/components/`: reusable UI components

## Dependency Notes

The active agent model imports `langchain_google_genai.ChatGoogleGenerativeAI`, and `GOOGLE_API_KEY` is required for real generation.

The repository dependency file should explicitly include `langchain-google-genai` and `langchain-core` if they are not resolved by the package environment. Before deploying, verify all imports against the selected Python environment.

Groq integration remains in the codebase as a demonstration or legacy alternative, but the active model is configured for Google Gemini.

## Logging and Errors

Application logging is implemented in `utilis/logging.py`. Wrapped internal exceptions are implemented in `utilis/exception.py` and routers return sanitized HTTP responses for authentication and internal failures.

When changing error behavior:

- Do not expose database credentials or exception internals.
- Preserve ownership privacy through `404` responses where appropriate.
- Log enough context for diagnosis without storing secrets or passwords.
- Roll back database sessions after workflow or transaction failures.

## Development Conventions

- Keep route ownership checks in FastAPI dependencies.
- Keep SQLAlchemy CRUD in `database/operations.py`.
- Keep LangGraph node side effects explicit and state-driven.
- Use Pydantic models for request and response contracts.
- Preserve UTC-aware timestamps.
- Keep generated technical output keyed by stable section filenames.
- Keep public output as one complete HTML document.
- Pass the minimum necessary state to each agent node.

## Deployment Layout

A basic production deployment uses:

```mermaid
flowchart LR
    Browser[Browser] --> Proxy[HTTPS Reverse Proxy]
    Proxy --> Frontend[React Static Assets]
    Proxy --> API[FastAPI Application]
    API --> DB[(PostgreSQL)]
    API --> Gemini[Google Gemini]
    API --> GitHub[GitHub API]
```

Recommended process split:

- Reverse proxy for TLS and routing
- Static frontend build under a CDN or web server
- Multiple FastAPI API instances behind a load balancer
- Dedicated worker processes for long-running graph invocations
- Managed PostgreSQL for application data and checkpoints
- Secret manager for environment variables

## Deployment Checklist

- Create a production PostgreSQL database and restricted database user.
- Configure HTTPS-only CORS origins.
- Set a cryptographically random `SECRET_KEY`.
- Set `GOOGLE_API_KEY` and `GITHUB_TOKEN` through platform secrets.
- Configure `VITE_API_URL` for the frontend build.
- Add migrations for all schema changes.
- Configure API and frontend health checks.
- Set process restart and graceful shutdown policies.
- Add request limits, timeouts, and workflow concurrency controls.
- Monitor LLM and GitHub API quota usage.
- Add structured application logs and error reporting.
- Add generated documentation validation and content safety checks.
- Use artifact builds for both backend and frontend releases.

## Known Production Gaps

The current repository does not include:

- Docker or Compose configuration
- Database migration scripts
- CI workflow configuration
- Kubernetes or platform deployment manifests
- A distributed task queue
- Rate limiting
- Refresh tokens or token revocation
- End-to-end browser tests
- Persistent object storage for large generated artifacts

These areas should be addressed according to deployment scale and reliability requirements.
