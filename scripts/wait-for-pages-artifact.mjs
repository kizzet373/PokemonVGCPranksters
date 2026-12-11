import { setTimeout as sleep } from 'node:timers/promises';

const { GH_TOKEN, GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID, PAGES_ARTIFACT_ID } = process.env;

if (!GH_TOKEN || !GITHUB_API_URL || !GITHUB_REPOSITORY || !GITHUB_RUN_ID || !/^\d+$/.test(PAGES_ARTIFACT_ID ?? '')) {
  throw new Error('Missing GitHub Actions context or uploaded Pages artifact ID.');
}

const artifactUrl = `${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}/artifacts?name=github-pages`;
const deadline = Date.now() + 90_000;

while (Date.now() < deadline) {
  let response;
  let pendingReason = 'artifact is not listed yet';

  try {
    response = await fetch(artifactUrl, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${GH_TOKEN}`,
      },
      signal: AbortSignal.timeout(Math.min(8_000, Math.max(1, deadline - Date.now()))),
    });
  } catch (error) {
    pendingReason = error.message;
  }

  if (response?.ok) {
    const { artifacts } = await response.json();
    if (artifacts.some(({ id, name, expired }) => (
      String(id) === PAGES_ARTIFACT_ID && name === 'github-pages' && !expired
    ))) {
      console.log(`Pages artifact ${PAGES_ARTIFACT_ID} is visible for run ${GITHUB_RUN_ID}.`);
      process.exit(0);
    }
  } else if (response) {
    pendingReason = `artifact listing returned HTTP ${response.status}`;
    if (response.status !== 429 && response.status < 500) {
      throw new Error(pendingReason);
    }
  }

  console.log(`Waiting for Pages artifact ${PAGES_ARTIFACT_ID}: ${pendingReason}.`);
  await sleep(Math.min(3_000, Math.max(0, deadline - Date.now())));
}

throw new Error(`Pages artifact ${PAGES_ARTIFACT_ID} did not become visible for run ${GITHUB_RUN_ID} within 90 seconds.`);
