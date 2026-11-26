from functools import lru_cache

from langgraph.checkpoint.postgres import PostgresSaver
from langgraph.graph import END, START, StateGraph
from psycopg_pool import ConnectionPool

from database.connection import get_psycopg_url
from src.agents.graph.nodes import (
    codebase_understanding,
    database_commit,
    documentation_optimizer,
    human_review,
    repo_analyzer,
    route_after_review,
    route_documentation,
    senior_frontend_developer,
    senior_software_architect,
    technical_doc_generator,
    test_improve_api,
)
from src.agents.graph.state import DocumentationAgentState


_checkpoint_pool = ConnectionPool(
    conninfo=get_psycopg_url(),
    min_size=1,
    max_size=5,
    kwargs={
        "autocommit": True,
        "prepare_threshold": 0,
    },
    open=False,
)
postgres_checkpointer = PostgresSaver(_checkpoint_pool)


def setup_checkpointer() -> None:
    if _checkpoint_pool.closed:
        _checkpoint_pool.open(wait=True, timeout=10)
    postgres_checkpointer.setup()


def close_checkpointer() -> None:
    if not _checkpoint_pool.closed:
        _checkpoint_pool.close()


def build_documentation_graph(checkpointer=None):
    """
    START -> repo_analyzer -> codebase_understanding -> route_documentation
      technical  : technical_doc_generator (Markdown) -------------------------------> human_review
      public_api : senior_software_architect -> senior_frontend_developer (HTML/CSS/JS)
                   -> test_improve_api -----------------------------------------------> human_review
    human_review
      approved -> database_commit -> END
      feedback -> documentation_optimizer -> human_review   (loops until approved)
    """
    builder = StateGraph(DocumentationAgentState)

    # Nodes
    builder.add_node("repo_analyzer", repo_analyzer)
    builder.add_node("codebase_understanding", codebase_understanding)
    builder.add_node("technical_doc_generator", technical_doc_generator)
    builder.add_node("senior_software_architect", senior_software_architect)
    builder.add_node("senior_frontend_developer", senior_frontend_developer)
    builder.add_node("test_improve_api", test_improve_api)
    builder.add_node("human_review", human_review)
    builder.add_node("documentation_optimizer", documentation_optimizer)
    builder.add_node("database_commit", database_commit)

    # Initial workflow
    builder.add_edge(START, "repo_analyzer")
    builder.add_edge("repo_analyzer", "codebase_understanding")

    # Documentation type routing
    builder.add_conditional_edges(
        "codebase_understanding",
        route_documentation,
        {
            "technical": "technical_doc_generator",
            "public_api": "senior_software_architect",
        },
    )

    # Technical documentation path (Markdown)
    builder.add_edge("technical_doc_generator", "human_review")

    # Public API documentation path (single-file HTML/CSS/JS)
    builder.add_edge("senior_software_architect", "senior_frontend_developer")
    builder.add_edge("senior_frontend_developer", "test_improve_api")
    builder.add_edge("test_improve_api", "human_review")

    # Human review: approve, or send feedback to the optimizer and review again
    builder.add_conditional_edges(
        "human_review",
        route_after_review,
        {
            "approved": "database_commit",
            "feedback": "documentation_optimizer",
        },
    )
    builder.add_edge("documentation_optimizer", "human_review")

    # Final step
    builder.add_edge("database_commit", END)

    return builder.compile(checkpointer=checkpointer or postgres_checkpointer)


@lru_cache(maxsize=1)
def get_documentation_graph():
    return build_documentation_graph()