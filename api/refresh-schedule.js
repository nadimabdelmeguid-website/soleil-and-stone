import { handleSchedule } from '@vercel/schedules';

const productionHookPath = /^\/v1\/integrations\/deploy\/prj_[A-Za-z0-9]+\/[A-Za-z0-9_-]+$/;

function deploymentHook() {
  let url;
  try {
    url = new URL(process.env.SOLEIL_DAILY_DEPLOY_HOOK ?? '');
  } catch {
    throw new Error('The production refresh hook is missing or invalid.');
  }
  if (url.origin !== 'https://api.vercel.com' || !productionHookPath.test(url.pathname) ||
      url.username || url.password || url.search || url.hash) {
    throw new Error('The production refresh hook is invalid.');
  }
  return url;
}

export const POST = handleSchedule(async ({ scheduledAt, executionId }) => {
  if (process.env.VERCEL_ENV !== 'production') {
    console.info('Skipping the production rebuild outside Production.');
    return;
  }
  const url = deploymentHook();
  const observedAt = new Date();
  let response;
  try {
    response = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
    });
  } catch {
    // A timeout is ambiguous. Retrying here could queue a second build.
    throw new Error('The deploy hook did not return a response.');
  }
  if (!response.ok) throw new Error(`Deploy hook returned HTTP ${response.status}.`);
  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error('The deploy hook did not return a job receipt.');
  }
  const jobId = body?.job?.id;
  if (typeof jobId !== 'string' || !/^[A-Za-z0-9_-]+$/.test(jobId)) {
    throw new Error('The deploy hook did not return a valid job ID.');
  }
  console.info(JSON.stringify({
    event: 'daily-rebuild-hook-accepted', jobId, executionId,
    scheduledAt: scheduledAt.toISOString(), observedAt: observedAt.toISOString(),
  }));
});
