import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { FontProject } from "./types/font";
import { createEmptyProject } from "./types/font";
import { loadAllProjects, saveProjectToDisk, deleteProjectFromDisk } from "./lib/projectStore";
import { checkForUpdate, type AvailableUpdate } from "./lib/updater";
import HomeScreen from "./components/HomeScreen";
import GlyphEditor from "./components/GlyphEditor";
import UpdateBanner from "./components/UpdateBanner";

/** Swaps screens through the browser's native View Transition so the change cross-fades instead of cutting instantly — falls back to a plain update wherever it isn't supported. */
function navigate(update: () => void) {
  if (typeof document.startViewTransition !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    update();
    return;
  }
  // the DOM update already happens synchronously above; a transition can still get
  // superseded/aborted (e.g. React StrictMode's dev-only double-mount), which is just
  // a skipped animation, not a real failure — but it rejects three independent promises,
  // not just one, so don't let any of them surface as an unhandled rejection
  const transition = document.startViewTransition(() => flushSync(update));
  transition.updateCallbackDone.catch(() => {});
  transition.ready.catch(() => {});
  transition.finished.catch(() => {});
}

const SAVE_DEBOUNCE_MS = 500;

export default function App() {
  const [projects, setProjects] = useState<FontProject[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [update, setUpdate] = useState<AvailableUpdate | null>(null);
  const saveTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    loadAllProjects()
      .then(setProjects)
      .finally(() => setLoaded(true));
    checkForUpdate()
      .then(setUpdate)
      .catch((err) => console.error("Update check failed", err));
  }, []);

  function scheduleSave(project: FontProject) {
    const timers = saveTimers.current;
    const existing = timers.get(project.id);
    if (existing) clearTimeout(existing);
    timers.set(
      project.id,
      setTimeout(() => {
        timers.delete(project.id);
        saveProjectToDisk(project).catch((err) => console.error("Failed to save project", err));
      }, SAVE_DEBOUNCE_MS),
    );
  }

  function createProject(name: string) {
    const project = createEmptyProject(name.trim() || "Untitled");
    navigate(() => {
      setProjects((prev) => [project, ...prev]);
      setActiveId(project.id);
    });
    scheduleSave(project);
  }

  function updateProject(id: string, updater: (p: FontProject) => FontProject) {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const next = { ...updater(p), updatedAt: Date.now() };
        scheduleSave(next);
        return next;
      }),
    );
  }

  function deleteProject(id: string) {
    setProjects((prev) => prev.filter((p) => p.id !== id));
    if (activeId === id) setActiveId(null);
    deleteProjectFromDisk(id).catch((err) => console.error("Failed to delete project", err));
  }

  const activeProject = projects.find((p) => p.id === activeId) ?? null;

  if (!loaded) return null;

  return (
    <>
      {update && <UpdateBanner version={update.version} onInstall={update.install} onDismiss={() => setUpdate(null)} />}
      {activeProject ? (
        <GlyphEditor
          project={activeProject}
          onChange={(updater) => updateProject(activeProject.id, updater)}
          onBack={() => navigate(() => setActiveId(null))}
        />
      ) : (
        <HomeScreen
          projects={projects}
          onCreate={createProject}
          onOpen={(id) => navigate(() => setActiveId(id))}
          onDelete={deleteProject}
        />
      )}
    </>
  );
}
