from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from database import operations
from database.connection import get_db
from database.models import Project, User
from routes.authentication import get_current_user
from routes.dependencies import get_owned_project, internal_error

router = APIRouter()


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)


class ProjectResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    created_at: datetime
    updated_at: datetime


@router.post(
    "",
    response_model=ProjectResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_project(
    request: ProjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Project:
    try:
        project = operations.create_project(
            db, user_id=current_user.id, name=request.name.strip()
        )
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Project with this name already exists",
        ) from exc
    except Exception as exc:
        raise internal_error(exc, "create project") from exc
    return project


@router.get("", response_model=list[ProjectResponse])
def list_projects(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[Project]:
    try:
        return operations.list_projects(db, current_user.id)
    except Exception as exc:
        raise internal_error(exc, "list projects") from exc


@router.get("/{project_id}", response_model=ProjectResponse)
def read_project(project: Project = Depends(get_owned_project)) -> Project:
    return project


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: UUID,
    db: Session = Depends(get_db),
    project: Project = Depends(get_owned_project),
) -> Response:
    try:
        operations.delete_project(db, project_id)
    except Exception as exc:
        raise internal_error(exc, "delete project") from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
