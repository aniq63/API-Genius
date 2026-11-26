from typing import Literal, NotRequired, TypedDict


class DocumentationAgentState(TypedDict):
    # User Input
    github_url: str
    documentation_type: Literal["technical", "public_api"]

    # Repository Analysis
    fetched_codebase: NotRequired[dict[str, str]]
    codebase_understanding: NotRequired[str]

    # Documentation Outputs
    technical_api_documentation: NotRequired[dict[str, str]]
    api_architecture_analysis: NotRequired[str]
    public_api_documentation: NotRequired[str]

    # Human Review
    review_status: NotRequired[Literal["approved", "feedback"]]
    reviewer_feedback: NotRequired[str]