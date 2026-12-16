/*
 * Copyright 2026, Salesforce, Inc.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { chromium, type Browser, type Page } from 'playwright';
import { TestSession } from '@salesforce/cli-plugins-testkit';
import { Org } from '@salesforce/core';

/**
 * Returns the access token for frontdoor sid authentication. Required for
 * Playwright testing. Reads the token directly from the org connection via the
 * core Org API rather than shelling out to `sf org display user --json`, which
 * now redacts secrets by default (returning a "[REDACTED] ..." placeholder
 * instead of the real token, which would make frontdoor auth fail with a 401).
 *
 * @param session - TestSession with a default scratch org.
 * @returns The session ID string.
 */
async function getAccessToken(session: TestSession): Promise<string> {
  const scratchOrg = session.orgs.get('default');
  const username = scratchOrg?.username ?? '';
  if (!username) {
    throw new Error('Session has no default scratch org username');
  }
  const org = await Org.create({ aliasOrUsername: username });
  const accessToken = org.getConnection().accessToken ?? '';
  if (!accessToken) {
    throw new Error(`Could not resolve an access token for org '${username}'`);
  }
  return accessToken;
}

/**
 * Establishes a browser session by opening the Salesforce front-door URL with the access token.
 * The server redirects and sets session cookies (sid, sid_Client, etc.), so the LWR preview app
 * accepts the session. No password or form fill required.
 *
 * @param page - Playwright page.
 * @param previewOrigin - Org origin (e.g. from new URL(previewUrl).origin).
 * @param accessToken - Org access token (sid).
 */
async function establishSessionViaFrontDoor(page: Page, previewOrigin: string, accessToken: string): Promise<void> {
  const frontDoorUrl = `${previewOrigin}/secur/frontdoor.jsp?sid=${accessToken}`;
  await page.goto(frontDoorUrl, { waitUntil: 'commit' });
}

/**
 * Logs browser console errors and warnings, uncaught page errors, failed requests, and
 * HTTP error responses to the test runner's stderr, so CI logs show why a preview failed
 * to render.
 *
 * @param page - Playwright page.
 */
function logPageDiagnostics(page: Page): void {
  const log = (message: string): boolean => process.stderr.write(`[browser] ${message}\n`);
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') log(`console.${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (error) => log(`pageerror: ${error.stack ?? error.message}`));
  page.on('requestfailed', (request) => log(`requestfailed: ${request.url()} ${request.failure()?.errorText ?? ''}`));
  page.on('response', (response) => {
    if (response.status() >= 400) log(`response ${response.status()}: ${response.url()}`);
  });
}

/**
 * Launches a headless (or headed, if HEADED env is set) browser, establishes an authenticated
 * session (front-door URL first; falls back to form login if needed), then navigates to the preview URL.
 *
 * @param previewUrl - Full URL of the LWC component preview (e.g. from getPreviewURL).
 * @param session - TestSession with default scratch org.
 * @param options - Optional. Use form login only (skip front-door) by setting useFormLogin: true.
 * @returns Promise resolving to the Playwright browser and page; caller must close them when done.
 */
export async function getPreview(previewUrl: string, session: TestSession): Promise<{ browser: Browser; page: Page }> {
  const accessToken = await getAccessToken(session);
  const previewOrigin = new URL(previewUrl).origin;
  const headed = process.env.HEADED === 'true' || process.env.HEADED === '1';
  const browser = await chromium.launch({ headless: !headed });
  // The org-hosted preview page opens a WebSocket to the dev server on localhost. Chromium's Local
  // Network Access checks block that unless granted, and headless mode can't show the prompt.
  const context = await browser.newContext({ permissions: ['local-network-access'] });
  const page = await context.newPage();
  logPageDiagnostics(page);

  await establishSessionViaFrontDoor(page, previewOrigin, accessToken);
  await page.goto(previewUrl, { waitUntil: 'load' });
  return new Promise((r) => r({ browser, page }));
}
