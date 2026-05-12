async page => {
  const email = __LINKEDIN_EMAIL__;
  const password = __LINKEDIN_PASSWORD__;
  const targetUrl = __LINKEDIN_TARGET_URL__;

  function bodyText() {
    return (document.body?.innerText || '').trim();
  }

  async function getPageState() {
    return await page.evaluate(() => {
      const text = (document.body?.innerText || '').trim();
      return {
        url: location.href,
        title: document.title,
        text: text.slice(0, 2000),
        hasPasswordInput: !!document.querySelector('input[type="password"], input[name="session_password"], input#password'),
        hasLoginPrompt: /登录|登入|sign in|log in/i.test(text),
        hasChallenge: /captcha|验证码|verification|security check|two-step|2-step|authenticator|checkpoint|challenge/i.test(text),
      };
    });
  }

  async function isLoggedInEnough() {
    const state = await getPageState();
    if (/\/login|\/checkpoint|\/uas\/login/i.test(state.url)) {
      return false;
    }
    if (state.hasPasswordInput || state.hasChallenge) {
      return false;
    }
    const hasMemberChrome = await page.locator('a[href*="/feed/"], a[href*="/mynetwork/"], a[href*="/in/"], nav[aria-label]').count().catch(() => 0);
    const hasGuestPrompt = /登录帐号，即可|马上加入|join now|sign in to view/i.test(state.text);
    return hasMemberChrome > 0 && !hasGuestPrompt;
  }

  async function fillFirstAvailable(selectors, value) {
    for (const selector of selectors) {
      const locator = page.locator(selector).first();
      if ((await locator.count().catch(() => 0)) > 0) {
        await locator.fill(value);
        return selector;
      }
    }
    return null;
  }

  if (!email || !password) {
    return JSON.stringify({
      status: 'missing_credentials',
      message: 'No saved LinkedIn credentials were provided to the login helper.',
      page: await getPageState(),
    });
  }

  if (targetUrl && page.url() !== targetUrl) {
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded' }).catch(() => {});
  }
  await page.waitForTimeout(1500);

  if (await isLoggedInEnough()) {
    return JSON.stringify({
      status: 'already_logged_in',
      page: await getPageState(),
    });
  }

  const beforeLoginState = await getPageState();
  if (beforeLoginState.hasChallenge) {
    return JSON.stringify({
      status: 'blocked',
      reason: 'LinkedIn is showing captcha, checkpoint, or verification before login.',
      page: beforeLoginState,
    });
  }

  await page.goto('https://www.linkedin.com/login', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);

  const emailSelector = await fillFirstAvailable(
    [
      'input[name="session_key"]',
      'input#username',
      'input[type="email"]',
      'input[autocomplete="username"]',
      'input[name="email"]',
    ],
    email
  );
  const passwordSelector = await fillFirstAvailable(
    [
      'input[name="session_password"]',
      'input#password',
      'input[type="password"]',
      'input[autocomplete="current-password"]',
    ],
    password
  );

  if (!emailSelector || !passwordSelector) {
    return JSON.stringify({
      status: 'blocked',
      reason: 'Could not find LinkedIn login email/password fields.',
      page: await getPageState(),
    });
  }

  const submitButton = page.locator('button[type="submit"], button:has-text("Sign in"), button:has-text("登录"), button:has-text("登入")').first();
  await submitButton.click();
  await page.waitForLoadState('domcontentloaded').catch(() => {});
  await page.waitForTimeout(4000);

  const afterLoginState = await getPageState();
  if (afterLoginState.hasChallenge || /\/checkpoint|challenge/i.test(afterLoginState.url)) {
    return JSON.stringify({
      status: 'blocked',
      reason: 'LinkedIn requires captcha, 2FA, or checkpoint verification.',
      page: afterLoginState,
    });
  }

  if (!(await isLoggedInEnough())) {
    return JSON.stringify({
      status: 'failed',
      reason: 'Login did not reach an authenticated LinkedIn page. Credentials may be wrong or LinkedIn may require verification.',
      page: afterLoginState,
    });
  }

  if (targetUrl) {
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded' }).catch(() => {});
    await page.waitForTimeout(1800);
  }

  return JSON.stringify({
    status: 'logged_in',
    page: await getPageState(),
  });
}
