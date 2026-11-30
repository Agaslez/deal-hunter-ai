import http from 'node:http';

const origin = 'https://deal-hunter-ai-gpt.stt-pitek.workers.dev';
const routes = new Set(['/api/guide/runner/context', '/api/guide/runner/answer', '/api/bridge/alerts']);

// Only the executor configures egress. Never accept a target or proxy from a task.
if (process.env.HTTPS_PROXY || process.env.https_proxy) {
  if (typeof http.setGlobalProxyFromEnv === 'function') {
    http.setGlobalProxyFromEnv();
  } else if (process.env.NODE_USE_ENV_PROXY !== '1' && !process.execArgv.includes('--use-env-proxy')) {
    throw Error('managed_https_proxy_requires_supported_node');
  }
}

export async function postToWorker(path, headers, body, timeout) {
  if (!routes.has(path)) throw Error('unknown_worker_route');
  try {
    return await fetch(new URL(path, origin), {
      method: 'POST', redirect: 'error', headers, body, signal: AbortSignal.timeout(timeout)
    });
  } catch (error) {
    const code = error.cause?.code;
    if (code === 'EAI_AGAIN' || code === 'ENOTFOUND') throw Error('worker_dns_unavailable');
    if (error.name === 'TimeoutError') throw Error('worker_timeout');
    throw Error('worker_https_unavailable');
  }
}
