import {defineConfig,devices} from '@playwright/test';
import {generateKeyPairSync,createPublicKey} from 'node:crypto';
if(!process.env.PLAYWRIGHT_INGEST_KEY)process.env.PLAYWRIGHT_INGEST_KEY=generateKeyPairSync('ed25519').privateKey.export({type:'pkcs8',format:'pem'});
const verifier=createPublicKey(process.env.PLAYWRIGHT_INGEST_KEY).export({format:'jwk'}).x;
export default defineConfig({
  testDir:'./e2e',testMatch:'**/*.e2e.mjs',workers:1,retries:0,timeout:45000,
  use:{baseURL:'http://127.0.0.1:8793'},
  projects:[{name:'iphone-webkit',use:{...devices['iPhone 13'],browserName:'webkit'}},{name:'mobile-chromium',use:{...devices['Pixel 7'],browserName:'chromium'}}],
  webServer:{command:'npx wrangler dev --local --ip 127.0.0.1 --port 8793 --persist-to .wrangler/e2e --var AGENT_TOKEN:synthetic-12 --var INGEST_PUBLIC_KEY:'+verifier+' --var ALLOW_INSECURE_LOCAL_TESTS:true',url:'http://127.0.0.1:8793/health',timeout:90000,reuseExistingServer:false}
});
