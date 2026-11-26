<div align="center">

# API-Genius

**Agentic API documentation generation for modern software teams**

[![Python](https://img.shields.io/badge/Python-3.10+-3776AB?style=flat&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?style=flat&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat&logo=react&logoColor=1A1A1A)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-4169E1?style=flat&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![LangGraph](https://img.shields.io/badge/LangGraph-Agent_Workflow-111111?style=flat)](https://langchain-ai.github.io/langgraph/)

API-Genius analyzes a GitHub repository and produces either structured technical Markdown documentation or a complete, single-file public API documentation website. A human review loop allows reviewers to approve generated content or request targeted revisions.

</div>

## Overview

API-Genius combines repository analysis, a LangGraph agent workflow, persistent application state, and a React workspace. The system downloads source code from GitHub, extracts a prioritized code context, generates an architectural understanding, produces documentation, and submits the result for human approval before saving the final version.

### Documentation Modes

| Mode | Output | Intended Audience |
|---|---|---|
| `technical` | Six structured Markdown sections | Maintainers, developers, and internal engineering teams |
| `public_api` | A self-contained HTML, CSS, and JavaScript website | API consumers and external developers |

## Key Features

- Repository import from public or authenticated GitHub URLs
- Technical documentation generation across architecture, endpoints, data models, security, and conventions
- Public API documentation generated as a single portable HTML file
- Automated HTML structure and JavaScript syntax validation
- Human approval and iterative feedback workflow
- PostgreSQL-backed LangGraph checkpoints for resumable execution
- Project and thread isolation for authenticated users
- Protected React workspace with project, thread, status, review, preview, and deletion views
- PBKDF2-SHA256 password hashing and signed bearer tokens

## Architecture

```mermaid
flowchart LR
    A[React 19 and Vite] -->|Bearer token and JSON| B[FastAPI Application]
    B --> C[Authentication and Ownership Dependencies]
    C --> D[SQLAlchemy Operations]
    D --> E[(PostgreSQL)]

    B --> F[LangGraph Workflow]
    F --> G[GitHub Repository Archive]
    F --> H[Google Gemini]
    F -->|Resume state and interrupts| E

    F --> I[Markdown Documentation]
    F --> J[Single-file HTML Documentation]
    I --> K[Human Review]
    J --> K
    K -->|Approved| D
    K -->|Feedback| F
```

```mermaid
flowchart TD
    START --> Analyze[Repository Analyzer]
    Analyze --> Understand[Codebase Understanding]
    Understand --> Route{Documentation Type}

    Route -->|Technical| Technical[Technical Section Generator]
    Route -->|Public API| Architect[Software Architect]
    Architect --> Frontend[Frontend Developer]
    Frontend --> Improve[HTML and JavaScript Validator]

    Technical --> Review[Human Review Interrupt]
    Improve --> Review
    Review -->|Approved| Commit[Database Commit]
    Review -->|Feedback| Optimize[Documentation Optimizer]
    Optimize --> Review
```

Detailed design documentation is available in [`docs/architecture.md`](docs/architecture.md), [`docs/api-reference.md`](docs/api-reference.md), [`docs/data-model.md`](docs/data-model.md), and [`docs/development.md`](docs/development.md).

## Technology Stack

### Backend

- Python 3.10 or later
- FastAPI and Uvicorn
- SQLAlchemy
- PostgreSQL and psycopg
- LangGraph and LangGraph PostgreSQL Checkpoint
- LangChain Google Generative AI
- Pydantic
- python-dotenv
- Requests

### Frontend

- React 19
- React Router DOM 7
- Vite 7
- Browser Fetch API
- Local storage session persistence

## Repository Structure

```text
.
├── main.py                     # FastAPI application and lifecycle setup
├── routes/                     # Authentication, projects, threads, and workflow APIs
├── database/                   # SQLAlchemy engine, models, and CRUD operations
├── src/agents/                 # LangGraph workflow, state, nodes, and model integration
├── config/                     # Agent prompts
├── frontend/                   # React and Vite application
├── docs/                       # Technical project documentation
├── tests/                      # PostgreSQL and application tests
├── utilis/                     # Logging and exception helpers
├── demo.py                     # Standalone legacy demonstration
└── .env_example                # Backend environment template
```

## Prerequisites

Before running API-Genius, ensure the following are installed:

- Python 3.10 or later
- PostgreSQL 14 or later
- Node.js 20 or later
- npm
- A Google API key with access to the configured Gemini model
- A GitHub personal access token, recommended for private repositories and higher API limits

## Installation

### 1. Clone the repository

```powershell
git clone <repository-url>
cd API-Genius
```

### 2. Create a Python environment

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

### 3. Configure backend environment variables

Copy the template:

```powershell
Copy-Item .env_example .env
```

Update `.env` with environment-specific values:

```dotenv
DATABASE_URL=postgresql+psycopg://user:password@localhost:5432/api_genius
GOOGLE_API_KEY=your-google-api-key
GITHUB_TOKEN=your-github-token
SECRET_KEY=replace-with-a-long-random-secret
CORS_ORIGINS=http://localhost:5173,http://localhost:3000
```

### 4. Configure the frontend

```powershell
Copy-Item frontend/.env.example frontend/.env
```

```dotenv
VITE_API_URL=http://localhost:8000
```

### 5. Start the backend

```powershell
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Backend documentation is available at:

- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`
- Health check: `http://localhost:8000/health`

### 6. Start the frontend

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | SQLAlchemy PostgreSQL connection URL. PostgreSQL is used for application data and LangGraph checkpoint state. |
| `SECRET_KEY` | Yes | Signing key used for bearer token verification. Use a long, cryptographically random value. |
| `GOOGLE_API_KEY` | Yes | Authentication key for the active Google Gemini LangChain integration. |
| `GITHUB_TOKEN` | Recommended | GitHub bearer token used for repository downloads and API rate-limit headroom. |
| `CORS_ORIGINS` | No | Comma-separated browser origins. Defaults to `http://localhost:5173,http://localhost:3000`. |
| `GROQ_API_KEY` | No | Legacy demonstration variable; the active agent uses Google Gemini. |
| `VITE_API_URL` | No | Frontend API origin. Defaults to `http://localhost:8000`. |

## API Surface

### System

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Application health status |

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/auth/register` | Create an account |
| `POST` | `/auth/login` | Authenticate and return a bearer token |
| `GET` | `/auth/me` | Return the current authenticated user |

### Projects

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/projects` | Create a project |
| `GET` | `/projects` | List owned projects |
| `GET` | `/projects/{project_id}` | Read an owned project |
| `DELETE` | `/projects/{project_id}` | Delete a project and its threads |

### Threads

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/projects/{project_id}/threads` | Create a documentation thread |
| `GET` | `/projects/{project_id}/threads` | List project threads |
| `GET` | `/projects/{project_id}/threads/{thread_id}` | Read thread metadata |
| `GET` | `/projects/{project_id}/threads/{thread_id}/documentation` | Retrieve generated documentation |
| `DELETE` | `/projects/{project_id}/threads/{thread_id}` | Delete a thread |

### Workflow

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/threads/{thread_id}/run` | Start or resume generation |
| `GET` | `/threads/{thread_id}/review` | Read the pending review state |
| `POST` | `/threads/{thread_id}/review` | Approve or submit feedback |
| `GET` | `/threads/{thread_id}/workflow` | Inspect upcoming graph nodes |

Protected endpoints require:

```http
Authorization: Bearer <access-token>
```

## Typical Workflow

1. Register or log in.
2. Create a project.
3. Add a GitHub repository URL and select `technical` or `public_api`.
4. Start the workflow.
5. The repository is analyzed and documentation is generated.
6. Review the generated result.
7. Approve it or submit specific feedback.
8. Feedback regenerates the affected sections or HTML and returns to review.
9. Preview or retrieve the approved result from the thread.

## Testing

Run the test suite from the repository root:

```powershell
pytest
```

The current test suite includes PostgreSQL connection checks. Additional tests are recommended for authentication, ownership enforcement, CRUD operations, workflow interruption/resumption, prompt output structure, and frontend routes.

## Production Considerations

- Use an external, managed PostgreSQL database for application data and LangGraph checkpoints.
- Replace development CORS settings with explicit production origins.
- Inject `SECRET_KEY`, `GOOGLE_API_KEY`, `GITHUB_TOKEN`, and `DATABASE_URL` through a secret manager.
- Serve the React build behind the same origin or configure it with a production API origin.
- Terminate HTTPS at a reverse proxy or platform ingress.
- Add database migrations before schema changes; startup currently uses SQLAlchemy `create_all`.
- Use a worker or queue for long-running generations in a horizontally scaled deployment.
- Restrict GitHub token scope to the minimum required repository access.
- Add automated evaluation for generated Markdown and public HTML output.

## Current Implementation Notes

- Startup creates missing SQLAlchemy tables and initializes the LangGraph PostgreSQL checkpointer.
- The LangGraph workflow uses thread-scoped checkpoints keyed by thread UUID.
- Repository context is filtered and size-limited to fit model and prompt constraints.
- Public HTML is validated for basic structure and JavaScript syntax before human review.
- The application has no refresh-token or token-revocation model.
- `demo.py` is a legacy standalone Groq demonstration and is separate from the FastAPI application workflow.

## Documentation

- [`Architecture`](docs/architecture.md)
- [`API Reference`](docs/api-reference.md)
- [`Data Model`](docs/data-model.md)
- [`Development and Deployment`](docs/development.md)

## License

See [`LICENSE`](LICENSE) for license information.
