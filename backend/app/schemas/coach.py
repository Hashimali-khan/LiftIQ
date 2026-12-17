from typing import Annotated, Literal
from pydantic import Field, StringConstraints
from .food import Contract

Message = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class HistoryMessage(Contract):
    role: Literal["user", "assistant"]
    content: Message


class CoachRequest(Contract):
    message: Message
    history: list[HistoryMessage] = Field(default_factory=list, max_length=20)


class CoachResponse(Contract):
    reply: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]
    recommendations: list[Message] = Field(max_length=5)
