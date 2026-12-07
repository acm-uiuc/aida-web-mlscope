import json
import re
from urllib.parse import urlsplit
from uuid import UUID

from pydantic import BaseModel, Field, HttpUrl, field_validator

IMAGE_PATH = re.compile(r"project-image:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}")
IMAGE_TYPES = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp", "GIF": "image/gif"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_PRESENTATION_BYTES = 4 * 1024 * 1024
GOOGLE_SLIDES_PATH = re.compile(r"/presentation/(?:u/\d+/)?d/(?:e/)?[\w-]+(?:/.*)?")

DEFAULT_WRITEUP = {
    "type": "doc",
    "content": [
        {"type": "heading", "attrs": {"level": 2}, "content": [{"type": "text", "text": title}]}
        for title in ("What we did", "Our methodology")
    ],
}

BLOCKS = {
    "doc", "paragraph", "heading", "blockquote", "bulletList", "orderedList",
    "listItem", "codeBlock", "horizontalRule", "hardBreak", "text", "image",
}
MARKS = {"bold", "italic", "strike", "code", "underline", "link"}


def validate_writeup(doc):
    """Keep the formats supported by the editor and allow only project-owned image paths."""
    def visit(node, depth=0):
        if depth > 30 or not isinstance(node, dict) or not isinstance(node.get("type"), str) or node["type"] not in BLOCKS:
            raise ValueError("Unsupported document content")
        attrs = node.get("attrs") or {}
        if not isinstance(attrs, dict):
            raise ValueError("Invalid document attributes")
        if node["type"] == "image" and not IMAGE_PATH.fullmatch(str(attrs.get("src", ""))):
            raise ValueError("Use the editor to upload project images")
        children = node.get("content", [])
        marks = node.get("marks", [])
        if not isinstance(children, list) or not isinstance(marks, list):
            raise ValueError("Invalid document content")
        for mark in marks:
            if not isinstance(mark, dict) or not isinstance(mark.get("type"), str) or mark["type"] not in MARKS:
                raise ValueError("Unsupported text formatting")
            if mark["type"] == "link":
                attributes = mark.get("attrs")
                href = attributes.get("href") if isinstance(attributes, dict) else None
                if not isinstance(href, str):
                    raise ValueError("Links must use HTTP or HTTPS")
                address = urlsplit(href)
                if address.scheme not in {"http", "https"} or not address.hostname:
                    raise ValueError("Links must use HTTP or HTTPS")
                mark["attrs"] = {"href": href, "target": "_blank", "rel": "noopener noreferrer nofollow"}
        for child in children:
            visit(child, depth + 1)

    if doc.get("type") != "doc":
        raise ValueError("Expected a document")
    visit(doc)
    if len(json.dumps(doc).encode()) > 500_000:
        raise ValueError("Writeup is too large")
    return doc


class ProjectBasics(BaseModel, str_strip_whitespace=True):
    title: str = Field(min_length=1, max_length=120)
    semester: str = Field(min_length=1, max_length=32)


class ProjectEdit(ProjectBasics):
    contributors: list[str] = Field(max_length=60)
    demo_url: HttpUrl | None = None
    github_url: HttpUrl | None = None
    website_url: HttpUrl | None = None
    google_slides_url: HttpUrl | None = None
    presentation_pdf_id: UUID | None = None
    writeup: dict
    published: bool
    version: int = Field(ge=1)

    @field_validator("writeup")
    @classmethod
    def check_writeup(cls, value):
        return validate_writeup(value)

    @field_validator("contributors")
    @classmethod
    def check_contributors(cls, values):
        names = [name.strip() for name in values if name.strip()]
        if any(len(name) > 100 for name in names):
            raise ValueError("Contributor names must be 100 characters or fewer")
        return names

    @field_validator("demo_url")
    @classmethod
    def check_demo(cls, value):
        if value is None:
            return value
        host = value.host
        path = value.path or ""
        youtube = (
            (host == "youtu.be" and re.fullmatch(r"/[\w-]{11}/?", path))
            or (host in {"youtube.com", "www.youtube.com", "m.youtube.com"} and (
                (path == "/watch" and re.search(r"(?:^|&)v=[\w-]{11}(?:&|$)", value.query or ""))
                or re.fullmatch(r"/(?:embed|shorts|live)/[\w-]{11}/?", path)
            ))
        )
        vimeo = host in {"vimeo.com", "www.vimeo.com", "player.vimeo.com"} and re.fullmatch(
            r"/(?:video/)?\d+(?:/[\w-]+)?/?", path
        )
        direct = path.lower().endswith((".mp4", ".webm", ".ogg"))
        if value.scheme != "https" or not (youtube or vimeo or direct):
            raise ValueError("Use an HTTPS YouTube, Vimeo, MP4, WebM, or Ogg video link")
        return value

    @field_validator("google_slides_url")
    @classmethod
    def check_google_slides(cls, value):
        if value is not None and (
            value.scheme != "https" or value.host != "docs.google.com"
            or not GOOGLE_SLIDES_PATH.fullmatch(value.path or "")
        ):
            raise ValueError("Use an HTTPS Google Slides presentation link")
        return value


class JoinProject(BaseModel, str_strip_whitespace=True):
    code: str = Field(min_length=1, max_length=80)


class ShowcaseAwards(BaseModel):
    first: UUID | None
    second: UUID | None
    third: UUID | None
