<div align="left">

# API Reference

API-Genius exposes its backend as a versionless FastAPI JSON API. Interactive OpenAPI documentation is available from `/docs` and `/redoc` while the application is running.

</div>

## Base URL

| Environment | Base URL |
|---|---|
| Local development | `http://localhost:8000` |
| Configured frontend | `VITE_API_URL` |

## Authentication

Protected endpoints accept a bearer token:

```http
Authorization: Bearer <access-token>
```

Obtain a token through `POST /auth/login` or `POST /auth/register`.

## System Endpoints

### Health Check

```http
GET /health
```

Response:

```json
{
  "status": "ok"
}
```

## Authentication Endpoints

### Register

```http
POST /auth/register
Content-Type: application/json
```

```json
{
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "password": "minimum-8-characters"
}
```

- `201` — user created
- `409` — email already registered
- `422` — invalid payload

### Login

```http
POST /auth/login
Content-Type: application/json
```

```json
{
  "email": "ada@example.com",
  "password": "minimum-8-characters"
}
```

```json
{
  "access_token": "signed-bearer-token",
  "token_type": "bearer",
  "expires_in": 86400
}
```

### Current User

```http
GET /auth/me
Authorization: Bearer <access-token>
```

## Project Endpoints

### Create Project

```http
POST /projects
Authorization: Bearer <access-token>
Content-Type: application/json
```

```json
{
  "name": "Developer Portal"
}
```

- `201` — project created
- `409` — project name already exists for the user

### List Projects

```http
GET /projects
Authorization: Bearer <access-token>
```

### Read Project

```http
GET /projects/{project_id}
Authorization: Bearer <access-token>
```

### Delete Project

```http
DELETE /projects/{project_id}
Authorization: Bearer <access-token>
```

Returns `204 No Content`. Deletion removes owned threads and their documentation.

## Thread Endpoints

Thread endpoints live below the owned project resource:

```text
/projects/{project_id}/threads
```

### Create Thread

```http
POST /projects/{project_id}/threads
Authorization: Bearer <access-token>
Content-Type: application/json
```

```json
{
  "github_url": "https://github.com/owner/repository",
  "documentation_type": "technical"
}
```

`documentation_type` must be `technical` or `public_api`.

GitHub URLs may use HTTP or HTTPS and may include `/tree/<branch>`.

### List Threads

```http
GET /projects/{project_id}/threads
Authorization: Bearer <access-token>
```

### Read Thread

```http
GET /projects/{project_id}/threads/{thread_id}
Authorization: Bearer <access-token>
```

Thread metadata includes:

- Documentation type
- Processing status
- Review status
- Reviewer feedback
- Creation and update timestamps
- Completion timestamp

### Retrieve Documentation

```http
GET /projects/{project_id}/threads/{thread_id}/documentation
Authorization: Bearer <access-token>
```

Technical documentation response:

```json
{
  "thread_id": "uuid",
  "documentation_type": "technical",
  "documentation": {
    "01_overview.md": "# Overview...",
    "02_architecture.md": "# Architecture..."
  }
}
```

Public documentation response:

```json
{
  "thread_id": "uuid",
  "documentation_type": "public_api",
  "documentation": "<!doctype html>..."
}
```

A `404` is returned if documentation has not yet been generated.

### Delete Thread

```http
DELETE /projects/{project_id}/threads/{thread_id}
Authorization: Bearer <access-token>
```

Returns `204 No Content`.

## Workflow Endpoints

Workflow endpoints use the thread UUID independently of the project URL:

```text
/threads/{thread_id}
```

### Run Workflow

```http
POST /threads/{thread_id}/run
Authorization: Bearer <access-token>
```

Starts repository analysis or resumes an existing workflow when appropriate. The thread status is set to `processing` during execution.

Possible result:

```json
{
  "thread_id": "uuid",
  "status": "in_review",
  "message": "Documentation is awaiting human review",
  "review": {
    "documentation_type": "technical",
    "documentation": {},
    "message": "Review the generated documentation.",
    "options": ["approved", "feedback"]
  }
}
```

- `409` — another run is already processing
- `500` — workflow execution failed

### Read Pending Review

```http
GET /threads/{thread_id}/review
Authorization: Bearer <access-token>
```

```json
{
  "thread_id": "uuid",
  "pending": true,
  "review": {
    "documentation_type": "public_api",
    "documentation": "<!doctype html>...",
    "message": "Review the generated documentation.",
    "options": ["approved", "feedback"]
  }
}
```

### Submit Review

```http
POST /threads/{thread_id}/review
Authorization: Bearer <access-token>
Content-Type: application/json
```

Approve:

```json
{
  "status": "approved",
  "feedback": null
}
```

Request revision:

```json
{
  "status": "feedback",
  "feedback": "Add authentication examples and an endpoint index."
}
```

- `200` — workflow approved or revised and returned to review
- `409` — no active review interrupt exists

### Read Workflow State

```http
GET /threads/{thread_id}/workflow
Authorization: Bearer <access-token>
```

```json
{
  "thread_id": "uuid",
  "active_nodes": ["human_review"]
}
```

## Thread Status Values

| Status | Meaning |
|---|---|
| `pending` | Thread created but not run |
| `processing` | Agent workflow is running |
| `in_review` | Generated content is awaiting human decision |
| `approved` | Content was approved and committed |
| `failed` | Workflow execution failed |

## Review Status Values

| Status | Meaning |
|---|---|
| `approved` | Reviewer approved generated documentation |
| `feedback` | Reviewer submitted revision instructions |

## Error Format

FastAPI HTTP errors generally use:

```json
{
  "detail": "Human-readable error message"
}
```

Validation errors use FastAPI's standard array format under `detail`.

## Ownership and Access Rules

- Projects are scoped to their creating user.
- Threads are scoped to a project owned by the current user.
- Cross-user project and thread access is not exposed and is treated as not found.
- Authentication failures return `401`.
- Resource and workflow conflicts return `409`.
- Missing resources or generated documentation return `404`.
