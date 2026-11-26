import sys
import uuid

from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session

from database import operations
from database.connection import get_db
from database.models import DocumentationAgentThread, Project, User
from routes.authentication import get_current_user
from utilis.exception import FraudShieldException


def internal_error(exc: Exception, action: str) -> HTTPException:
    FraudShieldException(f"Failed to {action}: {exc}", sys)
    return HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Internal server error",
    )


def get_owned_project(
    project_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Project:
    project = operations.get_project(db, project_id)
    if project is None or project.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )
    return project


def get_owned_thread(
    thread_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DocumentationAgentThread:
    thread = operations.get_thread(db, thread_id)
    if thread is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Thread not found",
        )
    project = operations.get_project(db, thread.project_id)
    if project is None or project.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Thread not found",
        )
    return thread
