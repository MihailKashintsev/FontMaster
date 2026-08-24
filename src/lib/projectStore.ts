import type { FontProject } from "../types/font";

const PROJECTS_DIR = "projects";

function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function ensureDir() {
  const { exists, mkdir, BaseDirectory } = await import("@tauri-apps/plugin-fs");
  if (!(await exists(PROJECTS_DIR, { baseDir: BaseDirectory.AppData }))) {
    await mkdir(PROJECTS_DIR, { baseDir: BaseDirectory.AppData, recursive: true });
  }
}

export async function loadAllProjects(): Promise<FontProject[]> {
  if (!isTauri()) return [];
  const { readDir, readTextFile, BaseDirectory } = await import("@tauri-apps/plugin-fs");
  await ensureDir();
  const entries = await readDir(PROJECTS_DIR, { baseDir: BaseDirectory.AppData });
  const projects: FontProject[] = [];
  for (const entry of entries) {
    if (!entry.name?.endsWith(".json")) continue;
    try {
      const text = await readTextFile(`${PROJECTS_DIR}/${entry.name}`, { baseDir: BaseDirectory.AppData });
      projects.push(JSON.parse(text));
    } catch (err) {
      console.error(`Failed to load project file ${entry.name}`, err);
    }
  }
  return projects.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveProjectToDisk(project: FontProject): Promise<void> {
  if (!isTauri()) return;
  const { writeTextFile, BaseDirectory } = await import("@tauri-apps/plugin-fs");
  await ensureDir();
  await writeTextFile(`${PROJECTS_DIR}/${project.id}.json`, JSON.stringify(project), {
    baseDir: BaseDirectory.AppData,
  });
}

export async function deleteProjectFromDisk(id: string): Promise<void> {
  if (!isTauri()) return;
  const { remove, BaseDirectory } = await import("@tauri-apps/plugin-fs");
  try {
    await remove(`${PROJECTS_DIR}/${id}.json`, { baseDir: BaseDirectory.AppData });
  } catch (err) {
    console.error(`Failed to delete project file ${id}`, err);
  }
}
