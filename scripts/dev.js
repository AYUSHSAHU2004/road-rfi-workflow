import { spawn } from 'node:child_process';

const WORKSPACES = ['@rfi/api', '@rfi/web'];

/**
 * Starts the dev server of one workspace, sharing this terminal's output.
 * A failing server sets the exit code but does not stop the others.
 * @param {string} workspace npm workspace name
 */
function startDevServer(workspace) {
  const child = spawn(`npm run dev -w ${workspace} --if-present`, {
    shell: true,
    stdio: 'inherit',
  });
  child.on('exit', (code) => {
    if (code) process.exitCode = code;
  });
}

WORKSPACES.forEach(startDevServer);
