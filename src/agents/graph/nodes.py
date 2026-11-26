import io
import os
import re
import subprocess
import sys
import tempfile
import uuid
import zipfile
from html.parser import HTMLParser
from pathlib import PurePosixPath

import requests  # pip install requests
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.runnables import RunnableConfig
from langgraph.types import interrupt

from database.connection import SessionLocal
from database.operations import save_documentation
from utilis.exception import FraudShieldException
from utilis.logging import logger

from src.agents.graph.state import DocumentationAgentState
from src.agents.llm.model import codebase_llm

from config.prompts import (
    API_IMPROVER_SYSTEM_PROMPT,
    API_REVIEWER_SYSTEM_PROMPT,
    ARCHITECT_SYSTEM_PROMPT,
    CODEBASE_UNDERSTANDING_SYSTEM_PROMPT,
    DOC_OPTIMIZER_PUBLIC_SYSTEM_PROMPT,
    DOC_OPTIMIZER_TECHNICAL_SYSTEM_PROMPT,
    FRONTEND_DEV_SYSTEM_PROMPT,
    TECHNICAL_DOC_SYSTEM_PROMPT,
)

# ---------------------------------------------------------------------------
# Settings (lower the *_CHARS values if your LLM provider rejects large prompts)
# ---------------------------------------------------------------------------

MAX_CONTEXT_CHARS = 80_000       # code sent to codebase_understanding / architect / technical docs
FRONTEND_CONTEXT_CHARS = 40_000  # code sent to the HTML page builder
OPTIMIZER_CONTEXT_CHARS = 30_000 # code sent to the documentation optimizer
MAX_PER_FILE_CHARS = 8_000
MAX_TEST_ROUNDS = 2              # test -> improve cycles for the HTML page

CODE_EXTENSIONS = {
    ".py", ".js", ".ts", ".jsx", ".tsx", ".java", ".c", ".h", ".cpp", ".hpp",
    ".cs", ".go", ".rs", ".rb", ".php", ".swift", ".kt", ".scala", ".sh",
    ".html", ".css", ".scss", ".sql", ".r", ".lua", ".dart", ".vue",
    ".json", ".yaml", ".yml", ".toml", ".md",
}
SKIP_DIRS = {"node_modules", ".git", "dist", "build", "__pycache__", "venv", ".venv"}
_SKIP_FILES = {"package-lock.json", "yarn.lock", "poetry.lock", "pnpm-lock.yaml", "pipfile.lock"}
_HIGH_VALUE_HINTS = (
    "route", "router", "controller", "endpoint", "handler", "view", "api", "urls",
    "schema", "openapi", "swagger", "proto", "model", "middleware", "auth",
    "main", "app", "server", "index", "config", "settings", "readme",
)

# ---------------------------------------------------------------------------
# LLM / context helpers
# ---------------------------------------------------------------------------


def _priority(path: str) -> int:
    """Higher score = more likely to describe how the API is built."""
    p = path.lower()
    score = sum(2 for hint in _HIGH_VALUE_HINTS if hint in p)
    if "test" in p or "spec" in p:
        score -= 3
    return score


def build_codebase_context(
    codebase: dict[str, str],
    max_chars: int = MAX_CONTEXT_CHARS,
    per_file: int = MAX_PER_FILE_CHARS,
) -> str:
    """File tree + the most API-relevant files, trimmed to fit the LLM context window."""
    paths = [p for p in codebase if p.split("/")[-1].lower() not in _SKIP_FILES]
    parts = ["## FILE TREE\n" + "\n".join(sorted(paths)), "\n## FILE CONTENTS"]
    used, included = sum(len(p) for p in parts), 0

    for path in sorted(paths, key=_priority, reverse=True):
        content = codebase[path]
        truncated = len(content) > per_file
        block = f"\n### FILE: {path}{' (truncated)' if truncated else ''}\n```\n{content[:per_file]}\n```"
        if used + len(block) > max_chars:
            continue
        parts.append(block)
        used += len(block)
        included += 1

    parts.append(f"\n[{included} of {len(paths)} files included; the rest were omitted for size]")
    return "\n".join(parts)


def _text(response) -> str:
    """Normalize LangChain message content (str or list of blocks) to a string."""
    content = response.content
    if isinstance(content, list):
        return "".join(b.get("text", "") if isinstance(b, dict) else str(b) for b in content)
    return content


def _ask(system_prompt: str, user_prompt: str) -> str:
    response = codebase_llm.invoke([SystemMessage(content=system_prompt), HumanMessage(content=user_prompt)])
    return _text(response).strip()


# ---------------------------------------------------------------------------
# HTML helpers: extraction + automated testing
# ---------------------------------------------------------------------------

_VOID_TAGS = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
_OPTIONAL_END_TAGS = {"p", "li", "dt", "dd", "tr", "td", "th", "thead", "tbody", "tfoot", "option", "colgroup"}
_UNCHECKED_TAGS = _VOID_TAGS | _OPTIONAL_END_TAGS


class _TagChecker(HTMLParser):
    """Finds unclosed or unexpected tags."""

    def __init__(self):
        super().__init__()
        self.stack: list[str] = []
        self.errors: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag not in _UNCHECKED_TAGS:
            self.stack.append(tag)

    def handle_endtag(self, tag):
        if tag in _UNCHECKED_TAGS:
            return
        if tag in self.stack:
            while self.stack[-1] != tag:
                self.errors.append(f"<{self.stack.pop()}> is never closed")
            self.stack.pop()
        else:
            self.errors.append(f"unexpected </{tag}> with no matching opening tag")


def _extract_html(text: str) -> str:
    """Strip markdown fences / chatter so only the HTML document remains."""
    match = re.search(r"<!DOCTYPE html.*", text, re.IGNORECASE | re.DOTALL)
    html = match.group(0) if match else re.sub(r"^```[a-zA-Z]*\s*|\s*```$", "", text.strip())
    end = html.lower().rfind("</html>")
    if end != -1:
        html = html[: end + len("</html>")]
    return html.strip()


def _check_js_syntax(js: str) -> str | None:
    """Return a syntax error message, or None if the JS is valid (or Node.js isn't installed)."""
    path = None
    try:
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as f:
            f.write(js)
            path = f.name
        result = subprocess.run(["node", "--check", path], capture_output=True, text=True, timeout=20)
        return None if result.returncode == 0 else result.stderr.strip()[:500]
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return None
    finally:
        if path and os.path.exists(path):
            os.remove(path)


def validate_html(html: str) -> list[str]:
    """Deterministic checks on the single-file HTML page. Returns a list of problems (empty = passed)."""
    problems: list[str] = []

    if not html.lstrip().lower().startswith("<!doctype html"):
        problems.append("Document does not start with <!DOCTYPE html>.")
    if "</html>" not in html.lower():
        problems.append("Missing </html>: the output looks truncated.")
    if len(re.findall(r"<style\b", html, re.I)) != 1:
        problems.append("Expected exactly one <style> block.")

    scripts = re.findall(r"<script\b[^>]*>(.*?)</script>", html, re.I | re.S)
    if len(scripts) != 1:
        problems.append(f"Expected exactly one inline <script> block, found {len(scripts)}.")

    if (
        re.search(r"<script\b[^>]*\bsrc=", html, re.I)
        or re.search(r"<link\b[^>]*href=[\"']https?:", html, re.I)
        or "@import" in html
    ):
        problems.append("External resources found (script src, stylesheet link or @import); everything must be inline.")

    checker = _TagChecker()
    checker.feed(html)
    checker.close()
    tag_errors = checker.errors + [f"<{t}> is never closed" for t in checker.stack]
    problems += [f"HTML structure: {e}" for e in tag_errors[:10]]

    if scripts:
        js_error = _check_js_syntax(scripts[0])
        if js_error:
            problems.append(f"JavaScript syntax error: {js_error}")

    return problems


def _test_and_improve_html(html: str, architecture: str) -> str:
    """Run automated checks + an LLM code review, then rewrite the page until it passes (max MAX_TEST_ROUNDS)."""
    for _ in range(MAX_TEST_ROUNDS):
        automated = validate_html(html)
        automated_text = "\n".join(f"- {p}" for p in automated) or "All automated checks passed."

        review = _ask(
            API_REVIEWER_SYSTEM_PROMPT,
            f"## API ARCHITECTURE ANALYSIS\n{architecture}\n\n"
            f"## AUTOMATED CHECK RESULTS\n{automated_text}\n\n"
            f"## HTML TO TEST\n{html}",
        )
        if not automated and "NO ISSUES FOUND" in review.upper():
            break

        candidate = _extract_html(
            _ask(
                API_IMPROVER_SYSTEM_PROMPT,
                f"## API ARCHITECTURE ANALYSIS\n{architecture}\n\n"
                f"## CURRENT HTML\n{html}\n\n"
                f"## AUTOMATED CHECK RESULTS\n{automated_text}\n\n"
                f"## REVIEWER ISSUES\n{review}\n\n"
                "Return the complete corrected HTML document.",
            )
        )
        # Never accept a rewrite that is structurally worse than what we already have
        if len(validate_html(candidate)) > len(automated):
            break
        html = candidate

    return html


# ---------------------------------------------------------------------------
# Nodes
# ---------------------------------------------------------------------------


def repo_analyzer(state: DocumentationAgentState):
    """Download the GitHub repo in state['github_url'] and store all code as {path: content}."""
    repo_url = state["github_url"].strip()
    match = re.match(
        r"https?://github\.com/([^/]+)/([^/#?]+?)(?:\.git)?(?:/tree/([^/#?]+))?/?$",
        repo_url,
    )
    if not match:
        raise ValueError(f"Not a valid GitHub repo URL: {repo_url}")
    owner, repo, branch = match.groups()

    headers = {"Accept": "application/vnd.github+json"}
    token = os.getenv("GITHUB_TOKEN")  # optional: needed for private repos / higher rate limits
    if token:
        headers["Authorization"] = f"Bearer {token}"

    response = requests.get(
        f"https://api.github.com/repos/{owner}/{repo}/zipball/{branch or 'HEAD'}",
        headers=headers,
        timeout=60,
    )
    response.raise_for_status()

    codebase: dict[str, str] = {}
    with zipfile.ZipFile(io.BytesIO(response.content)) as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            path = PurePosixPath(*PurePosixPath(info.filename).parts[1:])
            if any(part in SKIP_DIRS for part in path.parts) or path.suffix.lower() not in CODE_EXTENSIONS:
                continue
            try:
                codebase[str(path)] = zf.read(info).decode("utf-8")
            except UnicodeDecodeError:
                continue

    return {"fetched_codebase": codebase}


def codebase_understanding(state: DocumentationAgentState):
    context = build_codebase_context(state["fetched_codebase"])
    analysis = _ask(
        CODEBASE_UNDERSTANDING_SYSTEM_PROMPT,
        f"Repository: {state['github_url']}\n\nAnalyze this repository.\n\n{context}",
    )
    return {"codebase_understanding": analysis}


# ----- Technical documentation path (Markdown) -----

TECHNICAL_SECTIONS = {
    "01_overview.md": "Project overview: purpose, tech stack, how to install, configure, and run it locally.",
    "02_architecture.md": "System architecture: where and how the API is built, layers, request lifecycle, key design decisions.",
    "03_endpoints.md": "Endpoint reference: every endpoint with handler location, parameters, responses, and auth.",
    "04_data_models.md": "Data models and database schema: entities, fields, relationships, validation rules.",
    "05_auth_and_security.md": "Authentication, authorization, secrets handling, and security considerations.",
    "06_error_handling_and_conventions.md": "Error handling, logging, coding conventions, and how to extend the API (e.g. add a new endpoint).",
}


def technical_doc_generator(state: DocumentationAgentState):
    """Writes the technical documentation as Markdown: one entry per section in a dict."""
    context = build_codebase_context(state["fetched_codebase"])

    docs: dict[str, str] = {}
    for filename, instruction in TECHNICAL_SECTIONS.items():
        docs[filename] = _ask(
            TECHNICAL_DOC_SYSTEM_PROMPT,
            f"## Architecture analysis\n{state['codebase_understanding']}\n\n"
            f"{context}\n\n"
            f"## YOUR TASK\nWrite this documentation section: {instruction}",
        )

    return {"technical_api_documentation": docs}


# ----- Public API documentation path (HTML + CSS + JS in one string) -----


def senior_software_architect(state: DocumentationAgentState):
    context = build_codebase_context(state["fetched_codebase"])
    analysis = _ask(
        ARCHITECT_SYSTEM_PROMPT,
        f"## Architecture analysis\n{state['codebase_understanding']}\n\n{context}\n\n"
        "Analyze the public API surface of this repository.",
    )
    return {"api_architecture_analysis": analysis}


def senior_frontend_developer(state: DocumentationAgentState):
    """Builds the public API docs website: ONE HTML string containing the CSS and JS."""
    context = build_codebase_context(state["fetched_codebase"], max_chars=FRONTEND_CONTEXT_CHARS)
    html = _extract_html(
        _ask(
            FRONTEND_DEV_SYSTEM_PROMPT,
            f"## API architecture analysis\n{state['api_architecture_analysis']}\n\n{context}\n\n"
            "Build the complete single-file HTML documentation website now.",
        )
    )
    return {"public_api_documentation": html}


def test_improve_api(state: DocumentationAgentState):
    """Tests the generated HTML/CSS/JS (automated checks + LLM review) and improves it."""
    html = _test_and_improve_html(state["public_api_documentation"], state["api_architecture_analysis"])
    return {"public_api_documentation": html}


# ----- Human review loop -----


def human_review(state: DocumentationAgentState):
    is_technical = state["documentation_type"] == "technical"

    decision = interrupt(
        {
            "documentation_type": state["documentation_type"],
            "documentation": (
                state.get("technical_api_documentation")
                if is_technical
                else state.get("public_api_documentation")
            ),
            "message": "Review the generated documentation.",
            "options": ["approved", "feedback"],
        }
    )

    return {
        "review_status": decision["status"],
        "reviewer_feedback": decision.get("feedback", ""),
    }


def documentation_optimizer(state: DocumentationAgentState):
    """Applies the human feedback. First checks which kind of documentation this is, then revises it."""
    feedback = state.get("reviewer_feedback", "").strip()
    if not feedback:
        return {}

    if state["documentation_type"] == "technical":
        return _optimize_technical_docs(state, feedback)
    return _optimize_public_docs(state, feedback)


def _optimize_technical_docs(state: DocumentationAgentState, feedback: str):
    """Technical docs are Markdown sections: rewrite only the sections the feedback affects."""
    context = build_codebase_context(state["fetched_codebase"], max_chars=OPTIMIZER_CONTEXT_CHARS)

    updated: dict[str, str] = {}
    for filename, section in state["technical_api_documentation"].items():
        reply = _ask(
            DOC_OPTIMIZER_TECHNICAL_SYSTEM_PROMPT,
            f"## ARCHITECTURE ANALYSIS\n{state['codebase_understanding']}\n\n{context}\n\n"
            f"## CURRENT SECTION ({filename})\n{section}\n\n"
            f"## HUMAN REVIEWER FEEDBACK\n{feedback}",
        )
        updated[filename] = section if reply.strip().upper() == "UNCHANGED" else reply

    return {"technical_api_documentation": updated}


def _optimize_public_docs(state: DocumentationAgentState, feedback: str):
    """Public docs are one HTML string: revise it, then run it through the same test/improve cycle."""
    context = build_codebase_context(state["fetched_codebase"], max_chars=OPTIMIZER_CONTEXT_CHARS)

    html = _extract_html(
        _ask(
            DOC_OPTIMIZER_PUBLIC_SYSTEM_PROMPT,
            f"## API ARCHITECTURE ANALYSIS\n{state['api_architecture_analysis']}\n\n{context}\n\n"
            f"## CURRENT HTML\n{state['public_api_documentation']}\n\n"
            f"## HUMAN REVIEWER FEEDBACK\n{feedback}\n\n"
            "Return the complete updated HTML document.",
        )
    )
    html = _test_and_improve_html(html, state["api_architecture_analysis"])
    return {"public_api_documentation": html}


# ----- Routing -----


def route_documentation(state: DocumentationAgentState):
    if state["documentation_type"] == "technical":
        return "technical"
    return "public_api"


def route_after_review(state: DocumentationAgentState):
    if state["review_status"] == "approved":
        return "approved"
    return "feedback"


# ----- Final step -----


def database_commit(
    state: DocumentationAgentState,
    config: RunnableConfig | None = None,
):
    thread_id = (config or {}).get("configurable", {}).get(
        "thread_id", state.get("thread_id")
    )
    if not thread_id:
        logger.warning("Skipping database commit: no thread_id in run config")
        return {}

    try:
        thread_uuid = uuid.UUID(str(thread_id))
    except (ValueError, TypeError):
        logger.warning("Skipping database commit: invalid thread_id %r", thread_id)
        return {}

    try:
        with SessionLocal() as db:
            save_documentation(db, thread_uuid, state)
    except Exception as exc:
        raise FraudShieldException(
            f"Failed to commit documentation: {exc}", sys
        ) from exc

    logger.info("Documentation committed for thread %s", thread_uuid)
    return {}