import re
from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy.orm import Session

from database import operations
from database.connection import get_db
from database.models import (
    DocumentationAgentThread,
    DocumentationType,
    Project,
    ReviewStatus,
    ThreadStatus,
)
from routes.authentication import get_current_user
from routes.dependencies import get_owned_project, get_owned_thread, internal_error

router = APIRouter()


class ThreadCreate(BaseModel):
    github_url: str = Field(max_length=2048)
    documentation_type: Literal["technical", "public_api"]

    @field_validator("github_url")
    @classmethod
    def validate_github_url(cls, value: str) -> str:
        value = value.strip()
        if not re.fullmatch(
            r"https?://github\.com/[^/]+/[^/#?]+(?:\.git)?(?:/tree/[^/#?]+)?/?",
            value,
        ):
            raise ValueError("Enter a valid GitHub repository URL")
        return value


class ThreadResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    github_url: str
    documentation_type: DocumentationType
    status: ThreadStatus
    review_status: ReviewStatus | None = None
    reviewer_feedback: str | None = None
    created_at: datetime
    updated_at: datetime
    completed_at: datetime | None = None


class DocumentationResponse(BaseModel):
    thread_id: UUID
    documentation_type: DocumentationType
    documentation: dict[str, str] | str


@router.post(
    "",
    response_model=ThreadResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_thread(
    request: ThreadCreate,
    project: Project = Depends(get_owned_project),
    db: Session = Depends(get_db),
) -> DocumentationAgentThread:
    try:
        thread = operations.create_thread(
            db,
            project_id=project.id,
            github_url=request.github_url,
            documentation_type=request.documentation_type,
        )
    except Exception as exc:
        raise internal_error(exc, "create thread") from exc
    return thread


@router.get("", response_model=list[ThreadResponse])
def list_threads(
    project_id: UUID,
    db: Session = Depends(get_db),
    project=Depends(get_owned_project),
) -> list[DocumentationAgentThread]:
    try:
        return operations.list_threads(db, project_id)
    except Exception as exc:
        raise internal_error(exc, "list threads") from exc


@router.get("/{thread_id}", response_model=ThreadResponse)
def read_thread(
    thread: DocumentationAgentThread = Depends(get_owned_thread),
) -> DocumentationAgentThread:
    return thread


@router.get("/{thread_id}/documentation", response_model=DocumentationResponse)
def read_documentation(
    thread: DocumentationAgentThread = Depends(get_owned_thread),
) -> DocumentationResponse:
    if thread.documentation_type == DocumentationType.TECHNICAL:
        documentation = thread.technical_api_documentation
    else:
        documentation = thread.public_api_documentation

    if documentation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Documentation has not been generated yet",
        )

    return DocumentationResponse(
        thread_id=thread.id,
        documentation_type=thread.documentation_type,
        documentation=documentation,
    )


@router.delete("/{thread_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_thread(
    thread_id: UUID,
    db: Session = Depends(get_db),
    thread: DocumentationAgentThread = Depends(get_owned_thread),
) -> Response:
    try:
        operations.delete_thread(db, thread_id)
    except Exception as exc:
        raise internal_error(exc, "delete thread") from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
