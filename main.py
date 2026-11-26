import os
import sys
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from database.connection import engine
from database.models import Base
from routes.authentication import router as authentication_router
from routes.projects import router as projects_router
from routes.threads import router as threads_router
from routes.workflow import router as workflow_router
from src.agents.graph.workflow import close_checkpointer, setup_checkpointer
from utilis.exception import FraudShieldException
from utilis.logging import logger


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        Base.metadata.create_all(bind=engine)
        setup_checkpointer()
        logger.info("Database tables and checkpointer are ready")
    except Exception as exc:
        wrapped = FraudShieldException(exc, sys)
        logger.error("Database initialization failed: %s", wrapped)
        raise
    yield
    close_checkpointer()
    logger.info("API-Genius shutdown complete")


app = FastAPI(
    title="API-Genius",
    description="Agentic API documentation generation platform",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS", "http://localhost:5173,http://localhost:3000"
        ).split(",")
        if origin.strip()
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(authentication_router, prefix="/auth", tags=["authentication"])
app.include_router(projects_router, prefix="/projects", tags=["projects"])
app.include_router(
    threads_router, prefix="/projects/{project_id}/threads", tags=["threads"]
)
app.include_router(workflow_router, prefix="/threads", tags=["workflow"])


@app.get("/health", tags=["system"])
def health() -> dict[str, str]:
    return {"status": "ok"}
