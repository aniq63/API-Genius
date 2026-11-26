import uuid
from datetime import datetime, timezone
from enum import Enum

from sqlalchemy import (
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def _enum_values(enum_type: type[Enum]) -> list[str]:
    return [member.value for member in enum_type]


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class DocumentationType(str, Enum):
    TECHNICAL = "technical"
    PUBLIC_API = "public_api"


class ReviewStatus(str, Enum):
    APPROVED = "approved"
    FEEDBACK = "feedback"


class ThreadStatus(str, Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    IN_REVIEW = "in_review"
    APPROVED = "approved"
    FAILED = "failed"


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(
        primary_key=True,
        default=uuid.uuid4,
    )

    name: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    email: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        nullable=False,
    )

    password: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
    )

    projects: Mapped[list["Project"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )


class Project(Base):
    __tablename__ = "projects"

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_projects_user_id_name"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        primary_key=True,
        default=uuid.uuid4,
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    name: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
        onupdate=_utc_now,
    )

    user: Mapped["User"] = relationship(
        back_populates="projects",
    )

    threads: Mapped[list["DocumentationAgentThread"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
    )


class DocumentationAgentThread(Base):
    __tablename__ = "threads"

    id: Mapped[uuid.UUID] = mapped_column(
        primary_key=True,
        default=uuid.uuid4,
    )

    project_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    github_url: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    documentation_type: Mapped[DocumentationType] = mapped_column(
        SAEnum(
            DocumentationType,
            name="documentation_type",
            values_callable=_enum_values,
        ),
        nullable=False,
    )

    status: Mapped[ThreadStatus] = mapped_column(
        SAEnum(ThreadStatus, name="thread_status", values_callable=_enum_values),
        nullable=False,
        default=ThreadStatus.PENDING,
    )

    fetched_codebase: Mapped[dict[str, str] | None] = mapped_column(
        JSON,
        nullable=True,
    )

    codebase_understanding: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    api_architecture_analysis: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    technical_api_documentation: Mapped[dict[str, str] | None] = mapped_column(
        JSON,
        nullable=True,
    )

    public_api_documentation: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    review_status: Mapped[ReviewStatus | None] = mapped_column(
        SAEnum(ReviewStatus, name="review_status", values_callable=_enum_values),
        nullable=True,
    )

    reviewer_feedback: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
        onupdate=_utc_now,
    )

    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    project: Mapped["Project"] = relationship(
        back_populates="threads",
    )
