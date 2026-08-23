import { useState } from "react";
import type { FontProject } from "./types/font";
import { createEmptyProject } from "./types/font";
import HomeScreen from "./components/HomeScreen";
import GlyphEditor from "./components/GlyphEditor";

export default function App() {
  const [projects, setProjects] = useState<FontProject[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  function createProject(name: string) {
    const project = createEmptyProject(name.trim() || "Untitled");
    setProjects((prev) => [project, ...prev]);
    setActiveId(project.id);
  }

  function updateProject(id: string, updater: (p: FontProject) => FontProject) {
    setProjects((prev) => prev.map((p) => (p.id === id ? { ...updater(p), updatedAt: Date.now() } : p)));
  }

  const activeProject = projects.find((p) => p.id === activeId) ?? null;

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
    />
  );
}
