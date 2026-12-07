"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, auth, projectHref, hasProjectApi } from "../lib/api";
import { publicPath } from "../lib/site";
import Modal from "./Modal";
import { SignIn, useSession } from "./Session";

const showcaseSemester = "Fall 2026";
const awards = [
  { rank: 1, label: "1st", color: "gold", field: "first" },
  { rank: 2, label: "2nd", color: "silver", field: "second" },
  { rank: 3, label: "3rd", color: "bronze", field: "third" },
];

function isShowcaseProject(project) {
  return project.published && project.semester.toLowerCase() === showcaseSemester.toLowerCase();
}

function ProjectCard({ project, award }) {
  return (
    <Link className="project-card" href={projectHref(project.id)}>
      {award && <span className="award-badge">{award.label} place</span>}
      {!project.published && <span className="status-tag">Private</span>}
      <h3>{project.title}</h3>
      {project.contributors.length > 0 && <p>{project.contributors.join(", ")}</p>}
      {!project.published && <p>{project.semester}</p>}
    </Link>
  );
}

function ProjectCards({ projects }) {
  return (
    <ul className="card-grid">
      {projects.map((project) => <li key={project.id}><ProjectCard project={project} /></li>)}
    </ul>
  );
}

function ShowcaseAwards({ projects }) {
  return (
    <ul className="card-grid award-grid" aria-label="Fall 2026 awards">
      {awards.map((award) => {
        const winner = projects.find((project) => project.award_place === award.rank);
        return (
          <li key={award.rank} className={`award-card award-${award.color}`}>
            {winner ? <ProjectCard project={winner} award={award} /> :
              <div className="award-empty" aria-label={`${award.label} place, unassigned`}>
                <span>{award.label}</span>
              </div>}
          </li>
        );
      })}
    </ul>
  );
}

function JoinProject({ token }) {
  const codeInput = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function join(event) {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get("code");
    setBusy(true);
    setError("");
    try {
      const { id } = await api("/projects/join", { token, method: "POST", body: { code } });
      window.location.assign(publicPath(projectHref(id)));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Join a project" primary initialFocus={codeInput} onOpen={() => setError("")}>
      <form onSubmit={join} className="modal-form">
        <label>Project code <input ref={codeInput} name="code" required maxLength={80} autoComplete="off" /></label>
        <button className="button primary" disabled={busy}>{busy ? "Joining…" : "Join"}</button>
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}

function AwardEditor({ projects, token, onSaved }) {
  const eligible = projects.filter(isShowcaseProject);
  const [places, setPlaces] = useState(() => awards.map(
    (award) => eligible.find((project) => project.award_place === award.rank)?.id || "",
  ));
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const body = Object.fromEntries(awards.map((award, index) => [award.field, places[index] || null]));
      const result = await api("/moderator/awards/fall-2026", { token, method: "PUT", body });
      onSaved(result.places);
      setFeedback({ text: "Awards saved." });
    } catch (error) {
      setFeedback({ text: error.message, error: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="award-editor" onSubmit={save}>
      <h3>Fall 2026 awards</h3>
      <div className="inline-form">
        {awards.map((award, index) => (
          <label key={award.rank}>
            {`${award.label} place`}
            <select value={places[index]} disabled={saving} onChange={(event) => {
              const selected = event.target.value;
              setPlaces((previous) => previous.map((id, position) => {
                if (position === index) return selected;
                return id === selected ? "" : id;
              }));
              setFeedback(null);
            }}>
              <option value="">Unassigned</option>
              {eligible.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
            </select>
          </label>
        ))}
        <button className="button primary" disabled={saving || !eligible.length}>{saving ? "Saving…" : "Save awards"}</button>
      </div>
      {!eligible.length && <p>Publish a Fall 2026 project to assign it an award.</p>}
      {feedback && <p className={feedback.error ? "form-error" : ""} role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
    </form>
  );
}

function ModeratorPanel({ token, onChange }) {
  const [open, setOpen] = useState(false);
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api("/moderator/projects", { token, signal: controller.signal })
      .then(setProjects)
      .catch((err) => { if (err.name !== "AbortError") setError(err.message); });
    return () => controller.abort();
  }, [open, token]);

  async function create(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError("");
    try {
      const project = await api("/moderator/projects", { token, method: "POST", body });
      setProjects((previous) => [project, ...previous]);
      onChange();
      form.reset();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function rotate(id) {
    if (!window.confirm("Replace this join code? The old code will stop working.")) return;
    setBusy(true);
    setError("");
    setCopied("");
    try {
      const { join_code } = await api(`/moderator/projects/${id}/rotate-code`, { token, method: "POST" });
      setProjects((previous) => previous.map((project) => project.id === id ? { ...project, join_code } : project));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="panel moderator" onToggle={(event) => {
      const expanded = event.currentTarget.open;
      if (!expanded) {
        setProjects(null);
        setError("");
        setCopied("");
      }
      setOpen(expanded);
    }}>
      <summary>Moderator panel</summary>
      {open && (
        <div className="moderator-content">
          <form onSubmit={create} className="inline-form">
            <label>Project title <input name="title" required maxLength={120} /></label>
            <label>Semester <input name="semester" placeholder="Fall 2026" required maxLength={32} /></label>
            <button className="button primary" disabled={busy || !projects}>Create private project</button>
          </form>
          {error && <p className="form-error" role="alert">{error}</p>}
          {projects && <AwardEditor projects={projects} token={token} onSaved={(places) => {
            setProjects((previous) => previous?.map((project) => ({
              ...project,
              award_place: places.includes(project.id) ? places.indexOf(project.id) + 1 : null,
            })) ?? null);
            onChange();
          }} />}
          {projects ? (
            <ul className="moderator-list">
              {projects.map((project) => (
                <li key={project.id}>
                  <div><Link className="text-link" href={projectHref(project.id)}>{project.title}</Link> <small>{project.published ? "Published" : "Private"}</small></div>
                  <div className="code-actions">
                    <code>{project.join_code}</code>
                    <button type="button" className="button compact" onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(project.join_code);
                        setCopied(project.id);
                      } catch {
                        setError("Couldn’t copy the code. You can select and copy it manually.");
                      }
                    }}>{copied === project.id ? "Copied" : "Copy"}</button>
                    <button type="button" className="button compact" disabled={busy} onClick={() => rotate(project.id)}>Rotate code</button>
                  </div>
                </li>
              ))}
            </ul>
          ) : !error && <p role="status">Loading projects…</p>}
        </div>
      )}
    </details>
  );
}

export default function Projects() {
  const { session, ready } = useSession();
  const token = session?.access_token;
  const [result, setResult] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [accountError, setAccountError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!ready || !hasProjectApi) return;
    const controller = new AbortController();
    api("/projects", { token, signal: controller.signal })
      .then((data) => setResult({ token, reload, ...data }))
      .catch((error) => {
        if (error.name !== "AbortError") setLoadError({ token, reload, message: error.message });
      });
    return () => controller.abort();
  }, [ready, token, reload]);

  const data = result?.token === token ? result : null;
  const error = loadError?.token === token && loadError?.reload === reload ? loadError.message : "";
  const projects = data?.projects || [];
  const privateProjects = projects.filter((project) => !project.published);
  const published = projects.filter((project) => project.published);
  const semesters = [...new Set([
    ...published.map((project) => isShowcaseProject(project) ? showcaseSemester : project.semester),
    showcaseSemester,
  ])];

  return (
    <div className="shell page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">SIGAIDA showcase</p>
          <h1>Projects</h1>
          <p className="page-intro">See what SIGAIDA teams have built, from the demo to the methods behind it.</p>
        </div>
        <div className="actions project-actions">
          {hasProjectApi && ready && (session ? (
            <>
              <JoinProject token={token} />
              <button type="button" className="button" onClick={async () => {
                const { error: signOutError } = await auth.signOut();
                setAccountError(signOutError?.message || "");
              }}>Sign out</button>
            </>
          ) : <SignIn />)}
        </div>
      </div>
      {accountError && <p className="form-error" role="alert">{accountError}</p>}
      {data?.is_moderator && <ModeratorPanel token={token} onChange={() => setReload((value) => value + 1)} />}
      {error && <div className="panel"><p role="alert">{error}</p><button className="button" onClick={() => setReload(reload + 1)}>Retry</button></div>}
      {!hasProjectApi && <div className="panel"><p>The project archive will open once its server is connected.</p></div>}
      {hasProjectApi && !data && !error && <p role="status">Loading projects…</p>}
      {privateProjects.length > 0 && <section className="project-group"><h2>Private projects</h2><ProjectCards projects={privateProjects} /></section>}
      {data && published.length === 0 && <div className="panel"><p>No projects have been published yet.</p></div>}
      {data && semesters.map((semester) => {
        const showcase = semester === showcaseSemester;
        const entries = published.filter((project) => showcase ? isShowcaseProject(project) : project.semester === semester);
        const regular = entries.filter((project) => !project.award_place);
        return (
          <section className="project-group" key={semester}>
            <h2>{semester}</h2>
            {showcase && <ShowcaseAwards projects={entries} />}
            {regular.length > 0 && <ProjectCards projects={regular} />}
          </section>
        );
      })}
    </div>
  );
}
