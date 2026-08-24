import { useEffect, useRef, useState } from "react";
import type { FontProject } from "../types/font";
import { glyphsDrawnCount } from "../types/font";
import { useLiveFontFace } from "../lib/useLiveFontFace";
import "./HomeScreen.css";

const TITLE_FONTS = [
  { family: "'Fraunces', serif", weight: 600, style: "normal" },
  { family: "'Bricolage Grotesque', sans-serif", weight: 800, style: "normal" },
  { family: "'Instrument Serif', serif", weight: 400, style: "italic" },
  { family: "'Unbounded', sans-serif", weight: 800, style: "normal" },
  { family: "'Newsreader', serif", weight: 500, style: "italic" },
  { family: "'Big Shoulders Display', serif", weight: 800, style: "normal" },
  { family: "'Caveat', cursive", weight: 700, style: "normal" },
  { family: "'Syne', sans-serif", weight: 800, style: "normal" },
] as const;

function pickRandomFont() {
  return TITLE_FONTS[Math.floor(Math.random() * TITLE_FONTS.length)];
}

function relativeTime(ts: number): string {
  const diffMs = Date.now() - ts;
  const min = Math.round(diffMs / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hrs = Math.round(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
}

function ProjectCard({
  project,
  onOpen,
  onDelete,
}: {
  project: FontProject;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const family = useLiveFontFace(project);
  const drawn = glyphsDrawnCount(project);
  return (
    <article className="card" onClick={onOpen}>
      <button
        className="card-delete"
        type="button"
        aria-label={`Delete ${project.meta.familyName}`}
        onClick={(e) => {
          e.stopPropagation();
          if (confirm(`Delete "${project.meta.familyName}"? This can't be undone.`)) onDelete();
        }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      <div className="preview" style={{ fontFamily: `"${family}", var(--font-ui)` }}>
        {drawn > 0 ? "Ab" : <span className="preview-empty">Empty</span>}
      </div>
      <div className="card-body">
        <p className="card-name">{project.meta.familyName}</p>
        <div className="card-meta">
          <span className="status">
            <span className={`dot ${drawn === 0 ? "draft" : "progress"}`} />
            {drawn === 0 ? "Empty" : "In progress"}
          </span>
          <span>
            {drawn} glyph{drawn === 1 ? "" : "s"} · {relativeTime(project.updatedAt)}
          </span>
        </div>
      </div>
    </article>
  );
}

export default function HomeScreen({
  projects,
  onCreate,
  onOpen,
  onDelete,
}: {
  projects: FontProject[];
  onCreate: (name: string) => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [wordmarkFont] = useState(pickRandomFont);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [displayFont, setDisplayFont] = useState(pickRandomFont);
  const triggerRef = useRef<HTMLInputElement>(null);
  const workspaceRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.documentElement.classList.toggle("lock-scroll", workspaceOpen);
  }, [workspaceOpen]);

  function openWorkspace(name: string) {
    if (workspaceOpen) return;
    setDisplayFont(pickRandomFont());
    if (workspaceRef.current) workspaceRef.current.value = name;
    setWorkspaceOpen(true);
    requestAnimationFrame(() => {
      workspaceRef.current?.focus();
      const end = name.length;
      workspaceRef.current?.setSelectionRange(end, end);
    });
  }

  function closeWorkspace() {
    setWorkspaceOpen(false);
    if (triggerRef.current) triggerRef.current.value = "";
    if (workspaceRef.current) workspaceRef.current.value = "";
    workspaceRef.current?.blur();
  }

  function submitCreate() {
    const name = workspaceRef.current?.value.trim();
    if (!name) return;
    onCreate(name);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && workspaceOpen) closeWorkspace();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceOpen]);

  return (
    <div className="home">
      <div className={`topbar ${workspaceOpen ? "dim" : ""}`}>
        <div className="mark">
          <span className="mark-badge">Fm</span> FontMaster
        </div>
      </div>

      <main className="stage">
        <section className={`hero ${workspaceOpen ? "dim" : ""}`}>
          <div className="guide cap">
            <span>cap-height</span>
          </div>
          <div className="guide x">
            <span>x-height</span>
          </div>
          <div className="guide baseline">
            <span>baseline</span>
          </div>
          <h1
            className="wordmark"
            style={{ fontFamily: wordmarkFont.family, fontWeight: wordmarkFont.weight, fontStyle: wordmarkFont.style }}
          >
            FontMaster
          </h1>
          <p className="tagline">Design typefaces, start to finish — one glyph at a time.</p>

          <div className="field-trigger">
            <input
              ref={triggerRef}
              type="text"
              placeholder="Name your font…"
              autoComplete="off"
              onChange={(e) => {
                if (e.target.value.trim().length > 0) openWorkspace(e.target.value);
              }}
            />
          </div>
        </section>

        <div className={`section-head ${workspaceOpen ? "dim" : ""}`}>
          <h2>Your projects</h2>
          <span className="count">{projects.length} project{projects.length === 1 ? "" : "s"}</span>
        </div>

        <div className={`grid ${workspaceOpen ? "dim" : ""}`}>
          {projects.length === 0 && <p className="empty-hint">No fonts yet — name one above to start.</p>}
          {projects.map((p) => (
            <ProjectCard key={p.id} project={p} onOpen={() => onOpen(p.id)} onDelete={() => onDelete(p.id)} />
          ))}
        </div>
      </main>

      <div className={`workspace-panel ${workspaceOpen ? "open" : ""}`}>
        <div className="field-row">
          <button className="field-close" type="button" aria-label="Close" onClick={closeWorkspace}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          <input
            ref={workspaceRef}
            type="text"
            placeholder="Name your font…"
            autoComplete="off"
            onKeyDown={(e) => {
              if (e.key === "Enter") submitCreate();
            }}
          />
          <button className="field-create" type="button" onClick={submitCreate}>
            Create font →
          </button>
        </div>
        <div className="name-preview">
          <span style={{ fontFamily: displayFont.family, fontWeight: displayFont.weight, fontStyle: displayFont.style }}>
            <NamePreviewText inputRef={workspaceRef} open={workspaceOpen} />
          </span>
        </div>
      </div>
      <div className={`kbd-hint ${workspaceOpen ? "open" : ""}`}>Esc to close</div>
    </div>
  );
}

/** Mirrors the workspace input's live value into the big preview without lifting it to state on every keystroke. */
function NamePreviewText({ inputRef, open }: { inputRef: React.RefObject<HTMLInputElement | null>; open: boolean }) {
  const [value, setValue] = useState("");
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const sync = () => setValue(el.value);
    sync();
    el.addEventListener("input", sync);
    return () => el.removeEventListener("input", sync);
  }, [inputRef, open]);
  return <>{value || "…"}</>;
}
