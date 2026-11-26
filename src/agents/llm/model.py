from langchain_groq import ChatGroq
from dotenv import load_dotenv
from langchain_google_genai import ChatGoogleGenerativeAI

load_dotenv()


# codebase_llm = ChatGroq(
#     model="openai/gpt-oss-20b",
#     temperature=0,
#     max_tokens=None,
#     max_retries=2,
# )

codebase_llm = ChatGoogleGenerativeAI(
    model="gemini-3.5-flash-lite",
    temperature=0,
    max_retries=3
)
