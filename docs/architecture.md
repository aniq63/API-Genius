<div align="left">

# System Architecture

This document describes the runtime architecture, agent workflow, persistence model, and request lifecycle of API-Genius.

</div>

## 1. Architectural Style

API-Genius is a full-stack, modular monolith organized as a Python FastAPI backend and a React single-page application. It is not a collection of independently deployed microservices.

The backend owns:

- Authentication and bearer-token verification
- Project and thread authorization
- PostgreSQL persistence
- GitHub repository retrieval
- LangGraph workflow execution
- LangChain model integration
- Human-review state
- Generated documentation storage

The frontend owns:

- Session and user state
- Workspace navigation
- Project and thread management
- Workflow progress presentation
- Review interaction
- Markdown and HTML output presentation

## 2. Component Diagram

```mermaid
flowchart TB
    User[User] --> Browser[React 19 Browser Application]
    Browser -->|HTTP JSON| API[FastAPI Application]

    subgraph FastAPI
        Auth[Authentication Router]
        Projects[Projects Router]
        Threads[Threads Router]
        Workflow[Workflow Router]
        Guards[Ownership Dependencies]
        API --> Auth
        API --> Projects
        API --> Threads
        API --> Workflow
        Projects --> Guards
        Threads --> Guards
        Workflow --> Guards
    end

    Guards --> ORM[SQLAlchemy Operations]
    ORM --> PG[(PostgreSQL)]

    Workflow --> Graph[LangGraph Documentation Graph]
    Graph --> GitHub[GitHub Repository Archive]
    Graph --> Gemini[Google Gemini]
    Graph --> Checkpoints[PostgreSQL Checkpointer]
    Checkpoints --> PG

    Graph --> Commit[Documentation Persistence]
    Commit --> ORM
```

## 3. Application Startup

The FastAPI application in `main.py` performs startup initialization through its lifespan context:

1. Create any missing SQLAlchemy tables using `Base.metadata.create_all`.
2. Open the PostgreSQL connection pool for LangGraph.
3. Initialize LangGraph checkpoint tables using `PostgresSaver.setup`.
4. Register authentication, project, thread, and workflow routers.
5. Configure CORS from `CORS_ORIGINS`.
6. Close the checkpointer pool during application shutdown.

Startup fails when database initialization or checkpointer setup fails. There is no in-process fallback for LangGraph checkpoint state.

## 4. Documentation Graph

The workflow is compiled in `src/agents/graph/workflow.py`.

```mermaid
stateDiagram-v2
    [*] --> RepoAnalyzer
    RepoAnalyzer --> CodebaseUnderstanding

    CodebaseUnderstanding --> TechnicalGenerator: technical
    CodebaseUnderstanding --> SoftwareArchitect: public_api

    TechnicalGenerator --> HumanReview

    SoftwareArchitect --> FrontendDeveloper
    FrontendDeveloper --> HTMLValidation
    HTMLValidation --> HumanReview

    HumanReview --> DatabaseCommit: approved
    HumanReview --> Optimizer: feedback
    Optimizer --> HumanReview

    DatabaseCommit --> [*]
```

### Graph Nodes

| Node | Responsibility |
|---|---|
| `repo_analyzer` | Download and filter repository code |
| `codebase_understanding` | Produce repository-level architectural analysis |
| `technical_doc_generator` | Generate six technical Markdown sections |
| `senior_software_architect` | Analyze the public API architecture |
| `senior_frontend_developer` | Generate a single-file HTML/CSS/JavaScript website |
| `test_improve_api` | Run structural checks and an LLM review pass |
| `human_review` | Pause the graph and expose review information |
| `documentation_optimizer` | Apply reviewer feedback to Markdown or HTML |
| `database_commit` | Save approved documentation to the thread |

## 5. Repository Analysis Pipeline

The repository analyzer:

1. Validates the GitHub URL.
2. Resolves an optional repository branch from `/tree/<branch>`.
3. Requests a repository ZIP archive.
4. Selects supported source, configuration, documentation, and data files.
5. Excludes dependency, build, test cache, generated, and binary directories.
6. Prioritizes files according to repository purpose and documentation relevance.
7. Truncates oversized repository context to fit model limits.

Supported context is stored as a dictionary of file paths and file contents. The state and database retain the fetched codebase for regeneration and feedback operations.

## 6. Human Review Lifecycle

Human review is implemented with a LangGraph interrupt.

```mermaid
sequenceDiagram
    participant User
    participant API
    participant Graph
    participant DB

    User->>API: POST /threads/{id}/run
    API->>DB: Set thread status to processing
    API->>Graph: Invoke with GitHub URL and output type
    Graph-->>API: Interrupt with generated documentation
    API->>DB: Set status to in_review
    API-->>User: Review payload

    alt Approved
        User->>API: POST /threads/{id}/review {approved}
        API->>Graph: Resume workflow
        Graph->>DB: Commit final documentation
        API-->>User: Approved result
    else Feedback
        User->>API: POST /threads/{id}/review {feedback}
        API->>Graph: Resume workflow
        Graph->>Graph: Optimize and revisit review
        API-->>User: Updated review payload
    end
```

The run route prevents two application-level executions for the same thread while the status is `processing`. If a workflow fails, the thread status becomes `failed` and the database rollback is performed before the error response.

## 7. Database and Checkpoint Architecture

API-Genius uses one PostgreSQL database for two purposes:

- SQLAlchemy application entities: users, projects, threads, and documentation
- LangGraph checkpoint and graph state tables

This coupling makes workflow resumption possible after an HTTP interrupt. It also means database availability is required for both normal API operations and agent execution.

## 8. Authentication and Authorization

Passwords are hashed with PBKDF2-HMAC-SHA256 using 210,000 iterations and per-password random salts.

Bearer tokens are custom signed strings:

- Base64-URL encoded JSON payload
- HMAC-SHA256 signature
- Issued timestamp and 24-hour expiry
- User UUID subject

The backend verifies the signature and expiry on every protected request. Project and thread dependencies confirm resource ownership and generally return `404` for resources that are not owned by the current user.

## 9. Frontend Architecture

The React application is organized around:

- `App.jsx` for route composition and project state
- `AuthContext.jsx` for session restoration and authentication state
- `api.js` for request, bearer-token, and error handling
- `ProtectedRoute.jsx` for authentication guards
- `WorkspaceLayout.jsx` for workspace navigation
- `ThreadPage.jsx` for generation and human review
- `ProjectPage.jsx` for thread management

The frontend polls or loads review and workflow state after generation and review actions. Authentication state persists through `api_genius_token` in local storage.

## 10. Scaling and Operational Boundaries

The current design is suitable for a single application instance or low-volume deployments. A production scale-out deployment must add:

- A shared PostgreSQL database and connection configuration
- Worker isolation for long-running LangGraph invocations
- Distributed job locking or database-backed job claims
- Retry, timeout, and cancellation policies
- LLM usage limits and request budget controls
- Output safety and generated-site sandboxing
- Migration tooling for schema evolution
- CI validation for backend, frontend, and generated documentation
