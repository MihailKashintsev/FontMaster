import { useEffect, useRef, useState } from "react";
import type { FontProject } from "./types/font";
import { createEmptyProject } from "./types/font";
import { loadAllProjects, saveProjectToDisk, deleteProjectFromDisk } from "./lib/projectStore";
import HomeScreen from "./components/HomeScreen";
import GlyphEditor from "./components/GlyphEditor";

const SAVE_DEBOUNCE_MS = 500;

export default function App() {
  const [projects, setProjects] = useState<FontProject[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const saveTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    loadAllProjects()
      .then(setProjects)
      .finally(() => setLoaded(true));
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
    setProjects((prev) => [project, ...prev]);
    setActiveId(project.id);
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

  if (activeProject) {
    return (
      <GlyphEditor
        project={activeProject}
        onChange={(updater) => updateProject(activeProject.id, updater)}
        onBack={() => setActiveId(null)}
      />
    );
  }

  return (
    <HomeScreen
      projects={projects}
      onCreate={createProject}
      onOpen={(id) => setActiveId(id)}
      onDelete={deleteProject}
    />
  );
}
