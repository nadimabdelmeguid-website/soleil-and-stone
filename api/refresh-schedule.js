import { handleSchedule } from '@vercel/schedules';

// This private function only measures delivery in Preview. It cannot rebuild the site.
export const POST = handleSchedule(async ({ name, scheduledAt, executionId }) => {
  const observedAt = new Date();
  console.info(JSON.stringify({
    event: 'refresh-schedule-probe',
    name,
    executionId,
    scheduledAt: scheduledAt.toISOString(),
    observedAt: observedAt.toISOString(),
    latenessSeconds: Math.round((observedAt.getTime() - scheduledAt.getTime()) / 1000),
  }));
});
