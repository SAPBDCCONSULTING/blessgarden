import { expect, test } from '@playwright/test';

test('login screen renders and exposes OTP access', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: /sign in to blessed garden/i })).toBeVisible();
  await expect(page.getByLabel(/mobile number/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /send otp/i })).toBeVisible();
  await page.getByRole('button', { name: 'हिन्दी' }).click();
  await expect(page.getByRole('heading', { name: /blessed garden में साइन इन करें/i })).toBeVisible();
});

test('private route returns unauthenticated visitors to login', async ({ page }) => {
  await page.goto('/complaints');
  await expect(page).toHaveURL(/\/login/);
});

test('demo persona login opens the authenticated home screen', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: /demo persona/i }).click();
  await page.getByRole('button', { name: /Kavita Iyer resident/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: /hello, kavita/i })).toBeVisible();
});

test('demo seed fills community, activity, complaint, and board screens', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: /demo persona/i }).click();
  await page.getByRole('button', { name: /Kavita Iyer resident/i }).click();

  await page.goto('/community');
  await expect(page.getByRole('heading', { name: 'Updated water supply timings this week' })).toBeVisible();
  await page.goto('/activities');
  await expect(page.getByRole('heading', { name: 'Sunday morning yoga in the park' })).toBeVisible();
  await page.goto('/complaints');
  await expect(page.getByRole('heading', { name: 'Street light flickering near C-14' })).toBeVisible();
  await page.goto('/board');
  await page.getByRole('link', { name: /Children's storybooks in good condition/ }).click();
  const save = page.getByRole('button', { name: /Save listing|Remove saved listing/ });
  const wasSaved = (await save.innerText()).includes('Remove saved');
  await save.click();
  await expect(page.getByRole('button', { name: wasSaved ? 'Save listing' : 'Remove saved listing' })).toBeVisible();
  await page.getByRole('button', { name: wasSaved ? 'Save listing' : 'Remove saved listing' }).click();
});

test('resident RSVP and community reaction actions can be applied and reversed', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: /demo persona/i }).click();
  await page.getByRole('button', { name: /Kavita Iyer resident/i }).click();

  await page.goto('/activities/cmx1q2sxe009brp5vo6z7ch4p');
  const rsvp = page.getByRole('button', { name: /I’m going|Cancel RSVP/ });
  await expect(rsvp).toBeVisible();
  const wasGoing = (await rsvp.innerText()).includes('Cancel RSVP');
  await rsvp.click();
  await expect(page.getByRole('button', { name: wasGoing ? 'I’m going' : 'Cancel RSVP' })).toBeVisible();
  await page.getByRole('button', { name: wasGoing ? 'I’m going' : 'Cancel RSVP' }).click();

  await page.goto('/community/cmx1q2swh0082rp5vvd17pmha');
  const reaction = page.getByRole('button', { name: /Like|Unlike/ });
  const wasLiked = (await reaction.innerText()).includes('Unlike');
  await reaction.click();
  await expect(page.getByRole('button', { name: wasLiked ? 'Like' : 'Unlike' })).toBeVisible();
  await page.getByRole('button', { name: wasLiked ? 'Like' : 'Unlike' }).click();
});

test('demo Super Admin can open seeded admin workspaces', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: /demo persona/i }).click();
  await page.getByRole('button', { name: /^Super Admin super_admin$/i }).click();

  await page.goto('/admin/complaints');
  await expect(page.getByRole('heading', { name: /complaints/i }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Low water pressure in C lane' })).toBeVisible();
  await page.goto('/admin/moderation');
  await expect(page.getByRole('heading', { name: /moderation/i }).first()).toBeVisible();
  await page.goto('/admin/announcements');
  await expect(page.getByRole('heading', { name: /announcements/i }).first()).toBeVisible();
});

test('offline page is available as the navigation fallback', async ({ page }) => {
  await page.goto('/offline.html');
  await expect(page.getByRole('heading', { name: /you’re offline/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /try again/i })).toBeVisible();
});

test('registration page requires an OTP registration token and displays consent fields', async ({ page }) => {
  await page.goto('/register?token=smoke-token');
  await expect(page.getByRole('heading', { name: /join your community/i })).toBeVisible();
  await expect(page.getByLabel(/full name/i)).toBeVisible();
  await expect(page.getByLabel(/privacy notice/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /submit registration/i })).toBeDisabled();
});
