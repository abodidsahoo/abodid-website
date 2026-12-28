import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import base from '../../playwright.config';

// Give temporary QA routes their own Astro watcher rather than sharing a
// developer's server (or a build writing its generated route manifest).
export default defineConfig({
    ...base,
    testDir: '.',
    testMatch: '**/*.spec.ts',
    workers: 1,
    use: { ...base.use, baseURL: 'http://127.0.0.1:4322' },
    webServer: {
        command: 'npm run dev -- --host 127.0.0.1 --port 4322',
        cwd: fileURLToPath(new URL('../../', import.meta.url)),
        url: 'http://127.0.0.1:4322',
        reuseExistingServer: false,
        timeout: 120000,
    },
});
