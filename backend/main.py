import io
import os
import secrets
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated
from uuid import UUID, uuid4

import httpx
import psycopg
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from PIL import Image, UnidentifiedImageError
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from content import (
    DEFAULT_WRITEUP, IMAGE_TYPES, MAX_IMAGE_BYTES, MAX_PRESENTATION_BYTES, JoinProject, ProjectBasics, ProjectEdit,
    ShowcaseAwards,
)

load_dotenv(Path(__file__).with_name(".env"))
app = FastAPI(title="SIGAIDA Projects API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip() for origin in os.getenv("FRONTEND_ORIGINS", "http://localhost:3000").split(",")
        if origin.strip()
    ],
    allow_methods=["GET", "POST", "PUT"],
    allow_headers=["Authorization", "Content-Type"],
)
bearer = HTTPBearer(auto_error=False)


@app.middleware("http")
async def no_shared_cache(request: Request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


@dataclass(frozen=True)
class Actor:
    id: UUID | None = None
    moderator: bool = False


def setting(name):
    value = os.getenv(name)
    if not value:
        raise HTTPException(503, "The project service is not configured")
    return value


def database():
    try:
        with psycopg.connect(setting("DATABASE_URL"), row_factory=dict_row, connect_timeout=5) as db:
            yield db
    except psycopg.OperationalError as exc:
        raise HTTPException(503, "Project database unavailable") from exc


DB = Annotated[psycopg.Connection, Depends(database, scope="function")]


def supabase_request(method, path, key, token=None, **kwargs):
    headers = {"apikey": key, **kwargs.pop("headers", {})}
    if token or key.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {token or key}"
    try:
        return httpx.request(method, setting("SUPABASE_URL").rstrip("/") + path,
                             headers=headers, timeout=15, **kwargs)
    except httpx.RequestError as exc:
        raise HTTPException(503, "Supabase unavailable") from exc


def current_actor(db: DB, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]):
    if credentials is None:
        return Actor()
    response = supabase_request("GET", "/auth/v1/user", setting("SUPABASE_PUBLISHABLE_KEY"),
                                credentials.credentials)
    if response.status_code in {400, 401, 403}:
        raise HTTPException(401, "Please sign in again")
    if not response.is_success:
        raise HTTPException(503, "Sign-in service unavailable")
    user_id = UUID(response.json()["id"])
    moderator = db.execute("select 1 from sigaida.moderators where user_id = %s", (user_id,)).fetchone()
    return Actor(user_id, moderator is not None)


User = Annotated[Actor, Depends(current_actor)]


def require_user(actor):
    if actor.id is None:
        raise HTTPException(401, "Sign in to continue")


def require_moderator(actor):
    if not actor.moderator:
        raise HTTPException(403, "Moderator access required")


def can_edit(db, actor, project_id):
    if actor.moderator:
        return True
    if actor.id is None:
        return False
    return db.execute(
        "select 1 from sigaida.project_members where project_id = %s and user_id = %s",
        (project_id, actor.id),
    ).fetchone() is not None


def get_project(db, actor, project_id, *, edit=False):
    row = db.execute(
        """select id, title, semester, contributors, demo_url, github_url, website_url,
                  writeup, published, version, google_slides_url, presentation_pdf_id
           from sigaida.projects where id = %s""",
        (project_id,),
    ).fetchone()
    allowed = can_edit(db, actor, project_id) if row else False
    if row is None or (not row["published"] and not allowed):
        raise HTTPException(404, "Project not found")
    if edit and not allowed:
        raise HTTPException(403, "Only the project team and moderators can edit")
    return {**row, "can_edit": allowed}


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/projects")
def projects(db: DB, actor: User):
    rows = db.execute(
        """select id, title, semester, contributors, published, award_place
           from sigaida.projects p
           where p.published or %s or exists (
             select 1 from sigaida.project_members m where m.project_id = p.id and m.user_id = %s
           )
           order by p.published asc, p.created_at desc""",
        (actor.moderator, actor.id),
    ).fetchall()
    return {"is_moderator": actor.moderator, "projects": rows}


@app.post("/projects/join")
def join_project(data: JoinProject, db: DB, actor: User):
    require_user(actor)
    row = db.execute(
        """insert into sigaida.project_members (project_id, user_id)
           select id, %s from sigaida.projects where join_code = %s
           on conflict (project_id, user_id) do update set user_id = excluded.user_id
           returning project_id as id""",
        (actor.id, data.code),
    ).fetchone()
    if row is None:
        raise HTTPException(404, "That project code was not recognized")
    return row


@app.get("/moderator/projects")
def moderator_projects(db: DB, actor: User):
    require_moderator(actor)
    return db.execute(
        """select id, title, semester, published, join_code, award_place from sigaida.projects
           order by published asc, created_at desc"""
    ).fetchall()


@app.put("/moderator/awards/fall-2026")
def save_showcase_awards(data: ShowcaseAwards, db: DB, actor: User):
    require_moderator(actor)
    places = (data.first, data.second, data.third)
    winners = [project_id for project_id in places if project_id is not None]
    if len(winners) != len(set(winners)):
        raise HTTPException(422, "A project can hold only one place")

    db.execute("select pg_advisory_xact_lock(hashtext('sigaida.fall-2026-awards'))")
    eligible = db.execute(
        """select id from sigaida.projects
           where id = any(%s::uuid[]) and published and lower(semester) = 'fall 2026'
           order by id for update""",
        (winners,),
    ).fetchall()
    if len(eligible) != len(winners):
        raise HTTPException(422, "Choose only published Fall 2026 projects")

    db.execute("update sigaida.projects set award_place = null where award_place is not null")
    for place, project_id in enumerate(places, start=1):
        if project_id is not None:
            db.execute("update sigaida.projects set award_place = %s where id = %s", (place, project_id))
    return {"places": places}


@app.post("/moderator/projects", status_code=201)
def create_project(data: ProjectBasics, db: DB, actor: User):
    require_moderator(actor)
    return db.execute(
        """insert into sigaida.projects (title, semester, writeup, join_code)
           values (%s, %s, %s, %s) returning id, title, semester, published, join_code""",
        (data.title, data.semester, Jsonb(DEFAULT_WRITEUP), secrets.token_urlsafe(16)),
    ).fetchone()


@app.post("/moderator/projects/{project_id}/rotate-code")
def rotate_code(project_id: UUID, db: DB, actor: User):
    require_moderator(actor)
    row = db.execute(
        "update sigaida.projects set join_code = %s where id = %s returning join_code",
        (secrets.token_urlsafe(16), project_id),
    ).fetchone()
    if row is None:
        raise HTTPException(404, "Project not found")
    return row


@app.get("/projects/{project_id}")
def project(project_id: UUID, db: DB, actor: User):
    return get_project(db, actor, project_id)


@app.put("/projects/{project_id}")
def update_project(project_id: UUID, data: ProjectEdit, db: DB, actor: User):
    require_user(actor)
    current = get_project(db, actor, project_id, edit=True)
    slides_url = current["google_slides_url"]
    if "google_slides_url" in data.model_fields_set:
        slides_url = str(data.google_slides_url) if data.google_slides_url else None
    pdf_id = current["presentation_pdf_id"]
    if "presentation_pdf_id" in data.model_fields_set:
        pdf_id = data.presentation_pdf_id
    if pdf_id is not None and pdf_id != current["presentation_pdf_id"]:
        pdf = presentation_storage("HEAD", project_id, pdf_id)
        if not pdf.is_success:
            raise HTTPException(422, "Upload the presentation PDF before saving")
    result = db.execute(
        """update sigaida.projects
           set title = %s, semester = %s, contributors = %s, demo_url = %s, github_url = %s,
               website_url = %s, writeup = %s, published = %s, google_slides_url = %s,
               presentation_pdf_id = %s,
               award_place = case when %s and lower(%s) = 'fall 2026' then award_place end,
               version = version + 1
           where id = %s and version = %s""",
        (data.title, data.semester, data.contributors, *[
            str(url) if url else None for url in (data.demo_url, data.github_url, data.website_url)
        ], Jsonb(data.writeup), data.published, slides_url, pdf_id,
         data.published, data.semester, project_id, data.version),
    )
    if result.rowcount == 0:
        raise HTTPException(409, "Someone saved a newer version. Copy your changes before reloading.")
    return get_project(db, actor, project_id)


def presentation_storage(method, project_id, pdf_id, **kwargs):
    prefix = "authenticated/" if method in {"GET", "HEAD"} else ""
    path = f"/storage/v1/object/{prefix}project-presentations/{project_id}/{pdf_id}.pdf"
    return supabase_request(method, path, setting("SUPABASE_SERVICE_ROLE_KEY"), **kwargs)


@app.post("/projects/{project_id}/presentation", status_code=201)
def upload_presentation(project_id: UUID, db: DB, actor: User, file: Annotated[UploadFile, File()]):
    require_user(actor)
    get_project(db, actor, project_id, edit=True)
    content = file.file.read(MAX_PRESENTATION_BYTES + 1)
    if len(content) > MAX_PRESENTATION_BYTES:
        raise HTTPException(413, "Choose a presentation PDF no larger than 4 MB")
    if not content.startswith(b"%PDF-") or not content.rstrip().endswith(b"%%EOF"):
        raise HTTPException(415, "Choose a valid PDF exported from your slide deck")
    pdf_id = uuid4()
    response = presentation_storage(
        "POST", project_id, pdf_id, content=content, headers={"Content-Type": "application/pdf"},
    )
    if not response.is_success:
        raise HTTPException(502, "Presentation upload failed")
    return {"id": pdf_id}


@app.get("/projects/{project_id}/presentation/{pdf_id}")
def read_presentation(project_id: UUID, pdf_id: UUID, db: DB, actor: User):
    current = get_project(db, actor, project_id)
    if current["presentation_pdf_id"] != pdf_id:
        raise HTTPException(404, "Presentation PDF not found")
    response = presentation_storage("GET", project_id, pdf_id)
    if not response.is_success:
        raise HTTPException(502, "Presentation storage unavailable")
    return Response(response.content, media_type="application/pdf",
                    headers={"X-Content-Type-Options": "nosniff"})


def image_path(project_id, image_id):
    return f"project-images/{project_id}/{image_id}"


@app.post("/projects/{project_id}/images", status_code=201)
def upload_image(project_id: UUID, db: DB, actor: User, file: Annotated[UploadFile, File()]):
    require_user(actor)
    get_project(db, actor, project_id, edit=True)
    content = file.file.read(MAX_IMAGE_BYTES + 1)
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Choose an image under 5 MB")
    try:
        with Image.open(io.BytesIO(content)) as image:
            mime = IMAGE_TYPES.get(image.format)
            image.verify()
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError):
        mime = None
    if mime is None:
        raise HTTPException(415, "Choose a JPEG, PNG, WebP, or GIF image")
    image_id = uuid4()
    response = supabase_request(
        "POST", f"/storage/v1/object/{image_path(project_id, image_id)}",
        setting("SUPABASE_SERVICE_ROLE_KEY"), content=content, headers={"Content-Type": mime},
    )
    if not response.is_success:
        raise HTTPException(502, "Image upload failed")
    return {"src": f"project-image:{image_id}"}


@app.get("/projects/{project_id}/images/{image_id}")
def read_image(project_id: UUID, image_id: UUID, db: DB, actor: User):
    get_project(db, actor, project_id)
    response = supabase_request(
        "GET", f"/storage/v1/object/authenticated/{image_path(project_id, image_id)}",
        setting("SUPABASE_SERVICE_ROLE_KEY"),
    )
    if response.status_code == 404:
        raise HTTPException(404, "Image not found")
    if not response.is_success:
        raise HTTPException(502, "Image storage unavailable")
    mime = response.headers.get("Content-Type", "").split(";")[0]
    if mime not in IMAGE_TYPES.values():
        raise HTTPException(502, "Unsupported image type in storage")
    return Response(response.content, media_type=mime, headers={"X-Content-Type-Options": "nosniff"})
