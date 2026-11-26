import uuid
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from langgraph.types import Command
from pydantic import BaseModel
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from database import operations
from database.connection import get_db
from database.models import DocumentationAgentThread, ThreadStatus
from routes.dependencies import get_owned_thread, internal_error
from src.agents.graph.workflow import get_documentation_graph

router = APIRouter()


class ReviewRequest(BaseModel):
    status: Literal["approved", "feedback"]
    feedback: str | None = None


class RunResponse(BaseModel):
    thread_id: uuid.UUID
    status: ThreadStatus
    message: str
    review: dict[str, Any] | None = None


class ReviewStateResponse(BaseModel):
    thread_id: uuid.UUID
    pending: bool
    review: dict[str, Any] | None = None


class WorkflowStateResponse(BaseModel):
    thread_id: uuid.UUID
    active_nodes: list[str]


def _config(thread_id: uuid.UUID) -> dict[str, dict[str, str]]:
    return {"configurable": {"thread_id": str(thread_id)}}


def _interrupt_details(result: dict[str, Any]) -> dict[str, Any] | None:
    interrupts = result.get("__interrupt__") or []
    if not interrupts:
        return None
    value = getattr(interrupts[0], "value", interrupts[0])
    return value if isinstance(value, dict) else {"message": str(value)}


def _snapshot_review(snapshot: Any) -> dict[str, Any] | None:
    for task in getattr(snapshot, "tasks", None) or []:
        interrupts = getattr(task, "interrupts", None) or []
        if interrupts:
            value = getattr(interrupts[0], "value", interrupts[0])
            return value if isinstance(value, dict) else {"message": str(value)}
    return None


def _sync_status(
    db: Session,
    thread: DocumentationAgentThread,
    awaiting_review: bool,
) -> None:
    changes: dict[str, Any] = {
        "status": ThreadStatus.IN_REVIEW if awaiting_review else ThreadStatus.APPROVED,
        "completed_at": None if awaiting_review else datetime.now(timezone.utc),
    }
    operations.update_thread(db, thread, **changes)


def _response(
    thread: DocumentationAgentThread,
    review: dict[str, Any] | None,
) -> RunResponse:
    return RunResponse(
        thread_id=thread.id,
        status=thread.status,
        message=(
            "Documentation is awaiting human review"
            if review is not None
            else "Documentation generated and saved successfully"
        ),
        review=review,
    )


@router.post("/{thread_id}/run", response_model=RunResponse)
async def run_workflow(
    thread: DocumentationAgentThread = Depends(get_owned_thread),
    db: Session = Depends(get_db),
    graph=Depends(get_documentation_graph),
) -> RunResponse:
    if thread.status == ThreadStatus.PROCESSING:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A run is already in progress for this thread",
        )

    state = {
        "github_url": thread.github_url,
        "documentation_type": thread.documentation_type.value,
    }

    try:
        operations.update_thread(
            db,
            thread,
            status=ThreadStatus.PROCESSING,
            completed_at=None,
        )
        result = await run_in_threadpool(
            graph.invoke, state, config=_config(thread.id)
        )
        review = _interrupt_details(result)
        _sync_status(db, thread, review is not None)
    except Exception as exc:
        db.rollback()
        try:
            operations.update_thread(db, thread, status=ThreadStatus.FAILED)
        except Exception:
            db.rollback()
        raise internal_error(exc, "run documentation workflow") from exc

    return _response(thread, review)


@router.get("/{thread_id}/review", response_model=ReviewStateResponse)
def read_review(
    thread: DocumentationAgentThread = Depends(get_owned_thread),
    graph=Depends(get_documentation_graph),
) -> ReviewStateResponse:
    try:
        snapshot = graph.get_state(_config(thread.id))
    except Exception:
        return ReviewStateResponse(
            thread_id=thread.id,
            pending=False,
            review=None,
        )

    review = _snapshot_review(snapshot)
    return ReviewStateResponse(
        thread_id=thread.id,
        pending=review is not None,
        review=review,
    )


@router.get("/{thread_id}/workflow", response_model=WorkflowStateResponse)
def read_workflow_state(
    thread: DocumentationAgentThread = Depends(get_owned_thread),
    graph=Depends(get_documentation_graph),
) -> WorkflowStateResponse:
    try:
        snapshot = graph.get_state(_config(thread.id))
    except Exception:
        return WorkflowStateResponse(thread_id=thread.id, active_nodes=[])

    nodes = getattr(snapshot, "next", None) or []
    return WorkflowStateResponse(
        thread_id=thread.id,
        active_nodes=[str(node) for node in nodes if node],
    )


@router.post("/{thread_id}/review", response_model=RunResponse)
async def review_workflow(
    request: ReviewRequest,
    thread: DocumentationAgentThread = Depends(get_owned_thread),
    db: Session = Depends(get_db),
    graph=Depends(get_documentation_graph),
) -> RunResponse:
    config = _config(thread.id)

    try:
        snapshot = graph.get_state(config)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No active workflow to review",
        ) from exc

    pending = any(
        getattr(task, "interrupts", None) for task in (snapshot.tasks or [])
    )
    if not pending:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No review is pending for this thread",
        )

    try:
        result = await run_in_threadpool(
            graph.invoke,
            Command(
                resume={
                    "status": request.status,
                    "feedback": request.feedback or "",
                }
            ),
            config=config,
        )
        review = _interrupt_details(result)
        _sync_status(db, thread, review is not None)
    except Exception as exc:
        db.rollback()
        try:
            operations.update_thread(
                db,
                thread,
                status=ThreadStatus.FAILED,
                completed_at=None,
            )
        except Exception:
            db.rollback()
        raise internal_error(exc, "submit review") from exc

    return _response(thread, review)
