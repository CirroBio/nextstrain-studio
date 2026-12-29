import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { execSync } from "node:child_process";
import pkg from "./package.json";

// The app's callback URL is origin + base, so the base is part of its Cirro registration. Local
// development signs in at http://localhost:5173/nextstrain-studio/; a production site with a domain
// of its own sets VITE_BASE=/.
const BASE = process.env.VITE_BASE ?? "/nextstrain-studio/";

// What a pipeline's registration in Cirro is made of: its code and configuration, and the record the
// app writes for it.
const REGISTRATION_PATHS = ["pipelines", "src/cirro/pipelines.ts", "src/cirro/setup.ts"];

const git = (command: string) => execSync(`git ${command}`).toString().trim();

// The commit Cirro reads the pipelines from, and the one a project's pipelines must be registered at
// (src/cirro/setup.ts): the last that changed a registration, so other changes to the app don't ask
// every project to set up again. It must be pushed to GitHub before Cirro can run it.
function pipelineVersion(): string {
  // A shallow clone's oldest commit seems to add every file, so git would name the wrong one.
  if (git("rev-parse --is-shallow-repository") !== "false") throw new Error("The pipeline version needs the full git history. Run: git fetch --unshallow");
  const commit = git(`log -1 --format=%H -- ${REGISTRATION_PATHS.join(" ")}`);
  if (!commit) throw new Error(`No commit changes ${REGISTRATION_PATHS.join(", ")}, so the pipelines have no version.`);
  return commit;
}

export default defineConfig({
  base: BASE,
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __PIPELINE_VERSION__: JSON.stringify(pipelineVersion()) },
  // The viewer runs in a sandboxed frame with an opaque origin ("null"), and fonts load only with
  // CORS; GitHub Pages answers any origin.
  server: { port: 5173, strictPort: true, host: "localhost", cors: { origin: "null" } },
  preview: { port: 5173, strictPort: true, host: "localhost", cors: { origin: "null" } },
});
