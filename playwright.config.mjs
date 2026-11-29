import {defineConfig,devices} from '@playwright/test';
export default defineConfig({
  testDir:'./e2e',testMatch:'**/*.e2e.mjs',workers:1,retries:0,timeout:45000,
  use:{baseURL:'http://127.0.0.1:8793'},
  projects:[{name:'iphone-webkit',use:{...devices['iPhone 13'],browserName:'webkit'}},{name:'mobile-chromium',use:{...devices['Pixel 7'],browserName:'chromium'}}],
  webServer:{command:'npx wrangler dev --local --ip 127.0.0.1 --port 8793 --persist-to .wrangler/e2e --var AGENT_TOKEN:synthetic-ci-only-token-not-a-real-secret-123456',url:'http://127.0.0.1:8793/health',timeout:90000,reuseExistingServer:false}
});
