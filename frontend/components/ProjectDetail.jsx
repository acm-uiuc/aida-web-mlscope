"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, hasProjectApi } from "../lib/api";
import { SignIn, useSession } from "./Session";
import Writeup from "./Writeup";

function Demo({ url, title }) {
  if (!url) return null;
  const source = new URL(url);
  const parts = source.pathname.split("/").filter(Boolean);
  let embed;
  if (["youtu.be", "youtube.com", "www.youtube.com", "m.youtube.com"].includes(source.hostname)) {
    const id = source.searchParams.get("v") || parts.at(-1);
    if (/^[\w-]{11}$/.test(id)) embed = `https://www.youtube-nocookie.com/embed/${id}`;
  } else if (["vimeo.com", "www.vimeo.com", "player.vimeo.com"].includes(source.hostname)) {
    const id = parts[0] === "video" ? parts[1] : parts[0];
    const hash = source.searchParams.get("h") || (parts[0] === id && parts[1]);
    if (/^\d+$/.test(id)) embed = `https://player.vimeo.com/video/${id}${hash ? "?h=" + encodeURIComponent(hash) : ""}`;
  }
  return (
    <section className="demo-section">
      <h2>Video demo</h2>
      {embed
        ? <iframe className="video" src={embed} title={`${title} video demo`} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen loading="lazy" />
        : <video className="video" controls preload="metadata" src={url} aria-label={`${title} video demo`} />}
      <a className="text-link demo-source" href={url}>Open video at source</a>
    </section>
  );
}

function ProjectEditor({ project, token, onSave, onCancel }) {
  const [published, setPublished] = useState(project.published);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const writeup = useRef(project.writeup);
  const baseVersion = useRef(project.version);

  async function save(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setError("");
    try {
      const updated = await api(`/projects/${project.id}`, {
        token, method: "PUT", body: {
          ...fields,
          contributors: fields.contributors.split("\n"),
          demo_url: fields.demo_url || null,
          github_url: fields.github_url || null,
          website_url: fields.website_url || null,
          writeup: writeup.current,
          published,
          version: baseVersion.current,
        },
      });
      onSave(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="edit-form" onSubmit={save}>
      <fieldset disabled={saving} className="edit-fields">
        <div className="panel publish-controls">
          <label className="switch"><input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} /> Make project viewable</label>
          <p>{published ? "Anyone can see this project after you save." : "Only your team and moderators can see this project after you save."}</p>
        </div>
        <div className="editor-fields">
          <label>Project title <input name="title" defaultValue={project.title} required maxLength={120} /></label>
          <label>Semester <input name="semester" defaultValue={project.semester} required maxLength={32} /></label>
          <label className="wide">Contributors <textarea name="contributors" rows={4} defaultValue={project.contributors.join("\n")} placeholder="One name per line" /></label>
          <label className="wide">Video demo URL <input type="url" name="demo_url" defaultValue={project.demo_url || ""} placeholder="YouTube, Vimeo, or a direct video link" /></label>
          <label>GitHub URL <input type="url" name="github_url" defaultValue={project.github_url || ""} /></label>
          <label>Website URL (optional) <input type="url" name="website_url" defaultValue={project.website_url || ""} /></label>
        </div>
        <h2>Project writeup</h2>
        <Writeup projectId={project.id} token={token} content={project.writeup} editable
          onChange={(value) => { writeup.current = value; }} onUploading={setUploading} />
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="actions">
        <button className="button primary" disabled={saving || uploading}>{saving ? "Saving…" : "Save project"}</button>
        <button type="button" className="button" disabled={saving || uploading} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

export default function ProjectDetail() {
  const id = useSearchParams().get("id");
  const { session, ready } = useSession();
  const token = session?.access_token;
  const userId = session?.user.id;
  const scope = `${id}:${userId || "visitor"}`;
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState("");
  const validId = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id || "");

  useEffect(() => {
    if (!ready || !validId || !hasProjectApi) return;
    const controller = new AbortController();
    api(`/projects/${id}`, { token, signal: controller.signal })
      .then((project) => {
        setResult({ scope, project });
        setError(null);
      }).catch((err) => {
        if (err.name !== "AbortError") {
          setResult(null);
          setError({ scope, message: err.message });
        }
      });
    return () => controller.abort();
  }, [id, scope, token, ready, validId]);

  const project = result?.scope === scope ? result.project : null;
  const failure = !validId ? "Choose a project from the archive." :
    !hasProjectApi ? "The project archive will open once its server is connected." :
    error?.scope === scope ? error.message : "";
  const edit = editing === scope && project?.can_edit && !!session;

  function view() {
    setEditing(null);
  }

  function save(updated) {
    setResult({ scope, project: updated });
    setNotice("Project saved.");
    view();
  }

  return (
    <div className="shell page detail">
      <Link href="/projects/" className="text-link back">All projects</Link>
      {failure && <div className="panel">
        <p role="alert">{failure}</p>
        {hasProjectApi && validId && ready && !session && <SignIn />}
      </div>}
      {!project && !failure && <p role="status">Loading project…</p>}
      {project && (
        <>
          <div className="page-heading detail-heading">
            <div>
              <div className="eyebrow">{project.semester} {!project.published && <span className="status-tag">Private</span>}</div>
              <h1>{project.title}</h1>
              {project.contributors.length > 0 && <p className="page-intro">{project.contributors.join(", ")}</p>}
            </div>
            {project.can_edit && session && <div className="actions mode" role="group" aria-label="Project mode">
              <button type="button" className={!edit ? "button primary" : "button"} aria-pressed={!edit} disabled={!edit} onClick={view}>View</button>
              <button type="button" className={edit ? "button primary" : "button"} aria-pressed={!!edit} disabled={!!edit} onClick={() => {
                setEditing(scope);
                setNotice("");
              }}>Edit</button>
            </div>}
          </div>
          {notice && <p role="status">{notice}</p>}
          {edit ? <ProjectEditor key={scope} project={project} token={token} onSave={save} onCancel={view} /> : (
            <>
              {(project.github_url || project.website_url) && <div className="actions resource-links">
                {project.github_url && <a className="button" href={project.github_url}>GitHub repository</a>}
                {project.website_url && <a className="button" href={project.website_url}>Project website</a>}
              </div>}
              <Demo url={project.demo_url} title={project.title} />
              <Writeup key={`${scope}:${project.version}`} projectId={project.id} token={token} content={project.writeup} />
            </>
          )}
        </>
      )}
    </div>
  );
}
