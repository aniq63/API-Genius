import uuid
from collections.abc import Mapping
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from database.models import (
    DocumentationAgentThread,
    DocumentationType,
    Project,
    ReviewStatus,
    ThreadStatus,
    User,
)


def _save(db: Session, instance: Any) -> Any:
    try:
        db.add(instance)
        db.commit()
        db.refresh(instance)
    except Exception:
        db.rollback()
        raise
    return instance


def create_user(
    db: Session,
    *,
    name: str,
    email: str,
    password: str | None = None,
) -> User:
    user = User(name=name, email=email.strip().lower(), password=password)
    return _save(db, user)


def get_user(db: Session, user_id: uuid.UUID) -> User | None:
    return db.get(User, user_id)


def get_user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == email.strip().lower()))


def list_users(db: Session) -> list[User]:
    return list(db.scalars(select(User).order_by(User.created_at)))


def create_project(db: Session, *, user_id: uuid.UUID, name: str) -> Project:
    project = Project(user_id=user_id, name=name)
    return _save(db, project)


def get_project(db: Session, project_id: uuid.UUID) -> Project | None:
    return db.get(Project, project_id)


def delete_project(db: Session, project_id: uuid.UUID) -> bool:
    project = get_project(db, project_id)
    if project is None:
        return False
    try:
        db.delete(project)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return True


def list_projects(db: Session, user_id: uuid.UUID) -> list[Project]:
    return list(
        db.scalars(
            select(Project)
            .where(Project.user_id == user_id)
            .order_by(Project.created_at)
        )
    )


def create_thread(
    db: Session,
    *,
    project_id: uuid.UUID,
    github_url: str,
    documentation_type: str | DocumentationType,
    thread_id: uuid.UUID | None = None,
) -> DocumentationAgentThread:
    thread = DocumentationAgentThread(
        id=thread_id or uuid.uuid4(),
        project_id=project_id,
        github_url=github_url,
        documentation_type=DocumentationType(documentation_type),
    )
    return _save(db, thread)


def get_thread(db: Session, thread_id: uuid.UUID) -> DocumentationAgentThread | None:
    return db.get(DocumentationAgentThread, thread_id)


def list_threads(db: Session, project_id: uuid.UUID) -> list[DocumentationAgentThread]:
    return list(
        db.scalars(
            select(DocumentationAgentThread)
            .where(DocumentationAgentThread.project_id == project_id)
            .order_by(DocumentationAgentThread.created_at)
        )
    )


def update_thread(
    db: Session,
    thread: DocumentationAgentThread,
    **changes: Any,
) -> DocumentationAgentThread:
    for field, value in changes.items():
        if not hasattr(thread, field):
            raise ValueError(f"Unknown thread field: {field}")
        setattr(thread, field, value)
    return _save(db, thread)


def delete_thread(db: Session, thread_id: uuid.UUID) -> bool:
    thread = get_thread(db, thread_id)
    if thread is None:
        return False
    try:
        db.delete(thread)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return True


def save_documentation(
    db: Session,
    thread_id: uuid.UUID,
    state: Mapping[str, Any],
) -> DocumentationAgentThread:
    thread = get_thread(db, thread_id)
    if thread is None:
        raise LookupError(f"Documentation thread not found: {thread_id}")

    review_status = state.get("review_status")
    approved = review_status == "approved"

    thread.github_url = state["github_url"]
    thread.documentation_type = DocumentationType(state["documentation_type"])
    thread.status = ThreadStatus.APPROVED if approved else ThreadStatus.IN_REVIEW
    thread.fetched_codebase = state.get("fetched_codebase")
    thread.codebase_understanding = state.get("codebase_understanding")
    thread.api_architecture_analysis = state.get("api_architecture_analysis")
    thread.technical_api_documentation = state.get("technical_api_documentation")
    thread.public_api_documentation = state.get("public_api_documentation")
    thread.review_status = ReviewStatus(review_status) if review_status else None
    thread.reviewer_feedback = state.get("reviewer_feedback")
    thread.completed_at = datetime.now(timezone.utc) if approved else None

    return _save(db, thread)
