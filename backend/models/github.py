from pydantic import BaseModel


class IssueTask(BaseModel):
    title: str
    date: str | None = None
    time: str | None = None
    notes: str = ""


class GithubIssuesRequest(BaseModel):
    passcode: str
    notice_title: str
    tasks: list[IssueTask]


class CreatedIssue(BaseModel):
    title: str
    number: int
    url: str
    label: str | None = None


class GithubIssuesResponse(BaseModel):
    repo: str
    created: list[CreatedIssue]
    failed: list[str]


class GithubStatus(BaseModel):
    configured: bool
    repo: str | None = None
