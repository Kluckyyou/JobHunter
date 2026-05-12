async page => {
  const sourceUrl = __LINKEDIN_JOBS_URL__;
  const maxPages = __LINKEDIN_MAX_PAGES__;
  const initialWaitMs = __LINKEDIN_INITIAL_WAIT_MS__;
  const pageSettleWaitMs = __LINKEDIN_PAGE_SETTLE_WAIT_MS__;
  const pageAdvanceProbeWaitMs = __LINKEDIN_PAGE_ADVANCE_PROBE_WAIT_MS__;
  const pageAdvanceProbeCount = __LINKEDIN_PAGE_ADVANCE_PROBE_COUNT__;
  const fetchDescriptions = __LINKEDIN_FETCH_DESCRIPTIONS__;
  const stagnantScrollLimit = 4;
  const scrapeStartedAt = new Date();

  function cleanLines(text) {
    return String(text || '')
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      .filter(line => line !== '\u00b7');
  }

  function stripVerificationSuffix(text) {
    return String(text || '')
      .replace(/\s*\(Verified job\)\s*/gi, '')
      .replace(/\s+with verification$/i, '')
      .trim();
  }

  function extractLinkedInJobId(rawUrl) {
    if (!rawUrl) {
      return null;
    }

    const absoluteUrl = new URL(rawUrl, 'https://www.linkedin.com');
    const path = absoluteUrl.pathname;
    const directMatch = path.match(/\/jobs\/view\/(\d+)(?:\/|$)/);
    if (directMatch) {
      return directMatch[1];
    }

    const slugMatch = path.match(/\/jobs\/view\/[^/]*?(\d+)(?:\/|$)/);
    return slugMatch ? slugMatch[1] : null;
  }

  function formatLocalDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function normalizePostedDate(postedText) {
    if (!postedText) {
      return null;
    }

    const text = String(postedText).trim().toLowerCase();
    const date = new Date(scrapeStartedAt.getTime());
    const numberMatch = text.match(/^(\d+)/);
    const amount = numberMatch ? Number.parseInt(numberMatch[1], 10) : 0;

    if (/just now|^now$|minute|hour|\u5206\u949f|\u5c0f\u65f6/.test(text)) {
      return formatLocalDate(date);
    }
    if (/day|\u5929/.test(text)) {
      date.setDate(date.getDate() - amount);
      return formatLocalDate(date);
    }
    if (/week|\u5468|\u661f\u671f/.test(text)) {
      date.setDate(date.getDate() - amount * 7);
      return formatLocalDate(date);
    }
    if (/month|\u6708/.test(text)) {
      date.setMonth(date.getMonth() - amount);
      return formatLocalDate(date);
    }

    return null;
  }

  function parseCard(card) {
    const lines = cleanLines(card.rawText);
    const flags = {
      selected: false,
      verified: false,
      easyApply: false,
      viewed: false,
      activelyReviewingApplicants: false,
      earlyApplicant: false,
    };

    let titleLine = stripVerificationSuffix(card.domTitle || lines[0] || '');
    if (titleLine.startsWith('Selected,')) {
      flags.selected = true;
      titleLine = titleLine.replace(/^Selected,\s*/, '').trim();
    }

    if (/\(Verified job\)|with verification/i.test(lines[0] || '') || /with verification/i.test(card.domLabel || '')) {
      flags.verified = true;
    }

    let cursor = 1;
    let title = titleLine;
    if (lines[1]) {
      if (/with verification/i.test(lines[1])) {
        flags.verified = true;
      }
      const secondLine = stripVerificationSuffix(lines[1]);
      if (secondLine && secondLine === titleLine) {
        title = secondLine;
        cursor = 2;
      }
    }

    const company = lines[cursor] || null;
    const location = lines[cursor + 1] || null;
    const metadataLines = lines.slice(cursor + 2);

    let salary = null;
    let postedText = null;
    const metadata = [];

    for (const line of metadataLines) {
      if (/^\$|CAD\/yr|\/yr|\/hr|\/hour/i.test(line) && !salary) {
        salary = line;
        continue;
      }
      if (/^Posted /i.test(line) && !postedText) {
        postedText = line.replace(/^Posted\s+/i, '').trim();
        continue;
      }
      if (/^\d+\s+(minute|hour|day|week|month)s?\s+ago$/i.test(line) && !postedText) {
        postedText = line;
        continue;
      }
      if (/^\d+\s*(\u5206\u949f|\u5c0f\u65f6|\u5929|\u5468|\u661f\u671f|\u6708)\u524d$/i.test(line) && !postedText) {
        postedText = line;
        continue;
      }
      if (/^just now$/i.test(line) && !postedText) {
        postedText = line;
        continue;
      }
      if (postedText && line === postedText) {
        continue;
      }
      if (/^now$/i.test(line) && !postedText) {
        postedText = 'now';
        continue;
      }
      if (/^Easy Apply$/i.test(line) || /^\u7b80\u6613\u7533\u8bf7$/i.test(line)) {
        flags.easyApply = true;
        continue;
      }
      if (/^Viewed$/i.test(line)) {
        flags.viewed = true;
        continue;
      }
      if (/^Actively reviewing applicants$/i.test(line) || /^\u6b63\u5728\u62db\u8058$/i.test(line)) {
        flags.activelyReviewingApplicants = true;
        continue;
      }
      if (/^Be an early applicant$/i.test(line) || /^\u62a2\u5148\u7533\u8bf7$/i.test(line)) {
        flags.earlyApplicant = true;
        continue;
      }
      metadata.push(line);
    }

    const postedDate = normalizePostedDate(postedText);

    return {
      jobId: card.jobId,
      jobUrl: card.jobId ? `https://www.linkedin.com/jobs/view/${card.jobId}/` : null,
      detailUrl: card.detailUrl || card.jobUrl || null,
      title: title || null,
      company,
      location,
      salary,
      posted: postedDate,
      postedText,
      postedDate,
      metadata: metadata.join(' | '),
      selected: flags.selected,
      verified: flags.verified,
      easyApply: flags.easyApply,
      viewed: flags.viewed,
      activelyReviewingApplicants: flags.activelyReviewingApplicants,
      earlyApplicant: flags.earlyApplicant,
      description: null,
      descriptionSource: null,
      descriptionError: null,
      rawText: card.rawText,
    };
  }

  async function extractPageCards() {
    return await page.evaluate(() => {
      const normalizeLinkedInJobUrl = rawUrl => {
        if (!rawUrl) {
          return null;
        }

        const absoluteUrl = new URL(rawUrl, location.origin);
        const path = absoluteUrl.pathname;
        const directMatch = path.match(/\/jobs\/view\/(\d+)(?:\/|$)/);
        const slugMatch = path.match(/\/jobs\/view\/[^/]*?(\d+)(?:\/|$)/);
        const jobId = directMatch?.[1] || slugMatch?.[1] || null;
        if (!jobId) {
          return null;
        }

        return {
          jobId,
          jobUrl: `https://www.linkedin.com/jobs/view/${jobId}/`,
          detailUrl: absoluteUrl.href,
        };
      };

      const getDirectJobCardItems = root => {
        const candidateItems = [...root.querySelectorAll('li')].filter(item => {
          const owningList = item.parentElement;
          if (!owningList) {
            return false;
          }
          const nearestList = item.closest('ul, ol, [role="list"]');
          return nearestList === root;
        });

        return candidateItems.filter(item => item.querySelector('a[href*="/jobs/view/"]'));
      };

      const lists = [...document.querySelectorAll('main ul, main ol, main [role="list"]')];
      let bestRoot = null;
      let bestScore = -1;

      for (const root of lists) {
        const items = getDirectJobCardItems(root);
        const uniqueIds = new Set();

        for (const item of items) {
          const link = item.querySelector('a[href*="/jobs/view/"]');
          const normalized = normalizeLinkedInJobUrl(link?.getAttribute('href') || '');
          if (!normalized) {
            continue;
          }
          uniqueIds.add(normalized.jobId);
        }

        if (uniqueIds.size === 0) {
          continue;
        }

        const rootText = (root.innerText || '').trim();
        const hasSearchSignals = /results|Easy Apply|ago|Remote|Hybrid|On-site|\u524d|\u7533\u8bf7/i.test(rootText);
        const score = uniqueIds.size * 100 + (hasSearchSignals ? 25 : 0);
        if (score > bestScore) {
          bestRoot = root;
          bestScore = score;
        }
      }

      const resultItems = bestRoot ? getDirectJobCardItems(bestRoot) : [];
      const cards = [];
      const seen = new Set();

      for (const item of resultItems) {
        const link = item.querySelector('a[href*="/jobs/view/"]');
        const normalized = normalizeLinkedInJobUrl(link?.getAttribute('href') || '');
        if (!normalized || seen.has(normalized.jobId)) {
          continue;
        }

        const rawText = (item.innerText || '').trim();
        if (!rawText || rawText.length > 2500) {
          continue;
        }

        seen.add(normalized.jobId);
        cards.push({
          jobId: normalized.jobId,
          jobUrl: normalized.jobUrl,
          detailUrl: normalized.detailUrl,
          rawText,
          domTitle: (item.querySelector('a[href*="/jobs/view/"] strong')?.innerText || link?.innerText || '').trim(),
          domLabel: (link?.innerText || '').trim(),
        });
      }

      return {
        cards,
        pageText: ((bestRoot?.innerText || document.body.innerText || '').trim()).slice(0, 1200),
        currentUrl: location.href,
        title: document.title,
        listRootTag: bestRoot?.tagName || null,
        listRootClass: bestRoot?.className || null,
      };
    });
  }

  async function enrichJobDescriptions(jobs) {
    if (!fetchDescriptions || jobs.length === 0) {
      return jobs;
    }

    const details = [];
    for (const job of jobs) {
      if (!job.jobId) {
        continue;
      }

      const selected = await page.evaluate(jobId => {
        const links = [...document.querySelectorAll('a[href*="/jobs/view/"]')];
        const link = links.find(candidate => {
          const href = candidate.getAttribute('href') || candidate.href || '';
          return href.includes(jobId);
        });

        if (!link) {
          return false;
        }

        link.scrollIntoView({ block: 'center', inline: 'nearest' });
        link.click();
        return true;
      }, job.jobId);

      if (!selected) {
        details.push({
          jobId: job.jobId,
          description: null,
          source: null,
          error: 'Card link not found in current results DOM',
        });
        continue;
      }

      await page.waitForTimeout(650);
      const detail = await page.evaluate(() => {
        const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
        const selectors = [
          '#job-details',
          '.jobs-description',
          '.jobs-box__html-content',
          '.jobs-description__container',
          '.jobs-description__content',
          '[class*="jobs-description"]',
          '[class*="description__text"]',
          '[data-test-id="job-description"]',
        ];

        for (const selector of selectors) {
          const element = document.querySelector(selector);
          const text = clean(element?.innerText || element?.textContent || '');
          if (text.length > 80) {
            return {
              description: text.slice(0, 12000),
              source: `detail-panel:${selector}`,
              error: null,
            };
          }
        }

        return {
          description: null,
          source: null,
          error: 'No description found in detail panel',
        };
      });

      details.push({
        jobId: job.jobId,
        ...detail,
      });
    }

    const detailByJobId = new Map(details.map(item => [item.jobId, item]));
    return jobs.map(job => {
      const detail = detailByJobId.get(job.jobId);
      if (!detail) {
        return job;
      }
      return {
        ...job,
        description: detail.description,
        descriptionSource: detail.source,
        descriptionError: detail.error,
      };
    });
  }

  async function waitForCards(maxAttempts = 6) {
    let lastProbe = null;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      lastProbe = await extractPageCards();
      if (lastProbe.cards.length > 0) {
        return lastProbe;
      }
      await page.waitForTimeout(pageAdvanceProbeWaitMs);
    }

    return lastProbe || {
      cards: [],
      pageText: null,
      currentUrl: page.url(),
      title: await page.title(),
      listRootTag: null,
      listRootClass: null,
    };
  }

  async function scrollResultsPane() {
    return await page.evaluate(() => {
      const normalizeLinkedInJobId = rawUrl => {
        if (!rawUrl) {
          return null;
        }
        const absoluteUrl = new URL(rawUrl, location.origin);
        const path = absoluteUrl.pathname;
        const directMatch = path.match(/\/jobs\/view\/(\d+)(?:\/|$)/);
        const slugMatch = path.match(/\/jobs\/view\/[^/]*?(\d+)(?:\/|$)/);
        return directMatch?.[1] || slugMatch?.[1] || null;
      };

      const getDirectJobCardItems = root => {
        return [...root.querySelectorAll('li')].filter(item => {
          const nearestList = item.closest('ul, ol, [role="list"]');
          return nearestList === root && item.querySelector('a[href*="/jobs/view/"]');
        });
      };

      const lists = [...document.querySelectorAll('main ul, main ol, main [role="list"]')];
      let bestRoot = null;
      let bestCount = -1;

      for (const root of lists) {
        const items = getDirectJobCardItems(root);
        const uniqueIds = new Set(
          items
            .map(item => normalizeLinkedInJobId(item.querySelector('a[href*="/jobs/view/"]')?.getAttribute('href') || ''))
            .filter(Boolean)
        );

        if (uniqueIds.size > bestCount) {
          bestRoot = root;
          bestCount = uniqueIds.size;
        }
      }

      let target = null;
      let node = bestRoot;
      while (node) {
        if (node === document.body || node === document.documentElement) {
          break;
        }

        const style = getComputedStyle(node);
        const isScrollable = /(auto|scroll)/.test(style.overflowY) || node.scrollHeight > node.clientHeight + 120;
        if (isScrollable) {
          target = node;
          break;
        }

        node = node.parentElement;
      }

      if (!target) {
        target = document.scrollingElement || document.documentElement;
      }

      const previousTop = target.scrollTop;
      const amount = Math.max(Math.floor((target.clientHeight || window.innerHeight) * 0.85), 500);

      if (target === document.scrollingElement || target === document.documentElement || target === document.body) {
        window.scrollBy(0, amount);
      } else {
        target.scrollTop = Math.min(target.scrollTop + amount, target.scrollHeight);
      }

      return {
        scrolled: target.scrollTop !== previousTop,
        scrollTop: target.scrollTop,
        scrollHeight: target.scrollHeight,
        clientHeight: target.clientHeight,
        tagName: target.tagName || null,
      };
    });
  }

  async function getFirstVisibleJobId() {
    return await page.evaluate(() => {
      const firstLink = document.querySelector('main a[href*="/jobs/view/"]');
      const href = firstLink?.getAttribute('href') || '';
      if (!href) {
        return null;
      }
      const absoluteUrl = new URL(href, location.origin);
      const path = absoluteUrl.pathname;
      const directMatch = path.match(/\/jobs\/view\/(\d+)(?:\/|$)/);
      const slugMatch = path.match(/\/jobs\/view\/[^/]*?(\d+)(?:\/|$)/);
      return directMatch?.[1] || slugMatch?.[1] || null;
    });
  }

  async function goToNextResultsPage(previousFirstJobId) {
    const clicked = await page.evaluate(() => {
      const buttons = [...document.querySelectorAll('button')];
      const nextButton = buttons.find(button => {
        const label = button.getAttribute('aria-label') || '';
        const text = (button.innerText || '').trim();
        return /view next page|next|\u4e0b\u4e00\u9875|\u4e0b\u4e00\u9801/i.test(label) || /^next$/i.test(text);
      });

      if (!nextButton || nextButton.disabled || nextButton.getAttribute('aria-disabled') === 'true') {
        return false;
      }

      nextButton.click();
      return true;
    });

    if (!clicked) {
      return false;
    }

    await page.waitForTimeout(pageAdvanceProbeWaitMs);
    await page
      .waitForFunction(
        previousJobId => {
          const firstLink = document.querySelector('main a[href*="/jobs/view/"]');
          const href = firstLink?.getAttribute('href') || '';
          if (!href) {
            return false;
          }
          const absoluteUrl = new URL(href, location.origin);
          const path = absoluteUrl.pathname;
          const directMatch = path.match(/\/jobs\/view\/(\d+)(?:\/|$)/);
          const slugMatch = path.match(/\/jobs\/view\/[^/]*?(\d+)(?:\/|$)/);
          const jobId = directMatch?.[1] || slugMatch?.[1] || null;
          return !!jobId && jobId !== previousJobId;
        },
        previousFirstJobId,
        { timeout: 20000 }
      )
      .catch(() => {});
    await page.waitForTimeout(pageSettleWaitMs);
    return true;
  }

  const jobs = [];
  const pages = [];
  const seen = new Set();

  await page.goto(sourceUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(initialWaitMs);
  await page
    .waitForFunction(
      () => document.querySelectorAll('main a[href*="/jobs/view/"]').length > 0 || document.querySelectorAll('a[href*="/jobs/view/"]').length > 0,
      { timeout: 30000 }
    )
    .catch(() => {});
  await page.waitForTimeout(pageSettleWaitMs);

  let lastCurrentUrl = page.url();
  let lastTitle = await page.title();

  for (let pageNumber = 1; pageNumber <= maxPages; pageNumber += 1) {
    const pageJobs = new Map();
    let stagnantPasses = 0;
    let lastProbe = null;

    for (let probePass = 1; probePass <= pageAdvanceProbeCount; probePass += 1) {
      const probe = await waitForCards();
      lastProbe = probe;
      lastCurrentUrl = probe.currentUrl;
      lastTitle = probe.title;

      let addedThisProbe = 0;
      for (const card of probe.cards) {
        const parsedCard = parseCard(card);
        const normalizedCard = {
          ...parsedCard,
          title: parsedCard.title || card.domTitle || null,
          jobUrl: card.jobUrl || parsedCard.jobUrl,
          detailUrl: card.detailUrl || parsedCard.detailUrl,
        };
        const key = normalizedCard.jobId || `${normalizedCard.title}__${normalizedCard.company}__${normalizedCard.location}`;
        if (pageJobs.has(key)) {
          continue;
        }
        pageJobs.set(key, normalizedCard);
        addedThisProbe += 1;
      }

      if (addedThisProbe === 0) {
        stagnantPasses += 1;
      } else {
        stagnantPasses = 0;
      }

      if (stagnantPasses >= stagnantScrollLimit) {
        break;
      }

      const scrollState = await scrollResultsPane();
      if (!scrollState.scrolled) {
        stagnantPasses += 1;
        if (stagnantPasses >= stagnantScrollLimit) {
          break;
        }
      }

      await page.waitForTimeout(pageAdvanceProbeWaitMs);
    }

    const parsed = await enrichJobDescriptions([...pageJobs.values()]);
    pages.push({
      pageNumber,
      cardCount: parsed.length,
      totalUniqueJobs: jobs.length + parsed.filter(job => !seen.has(job.jobId || `${job.title}__${job.company}__${job.location}`)).length,
      firstJobId: parsed[0]?.jobId || lastProbe?.cards[0]?.jobId || null,
      pageText: lastProbe?.pageText || null,
      listRootTag: lastProbe?.listRootTag || null,
      listRootClass: lastProbe?.listRootClass || null,
    });

    let addedThisPage = 0;
    for (const job of parsed) {
      const key = job.jobId || `${job.title}__${job.company}__${job.location}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      jobs.push(job);
      addedThisPage += 1;
    }

    if (pageNumber >= maxPages) {
      break;
    }

    const previousFirstJobId = parsed[0]?.jobId || (await getFirstVisibleJobId());
    if (!previousFirstJobId) {
      break;
    }

    const navigated = await goToNextResultsPage(previousFirstJobId);
    if (!navigated) {
      break;
    }

    if (addedThisPage === 0 && jobs.length > 0) {
      break;
    }
  }

  return {
    scrapedAt: scrapeStartedAt.toISOString(),
    sourceUrl,
    currentUrl: lastCurrentUrl,
    title: lastTitle,
    totalJobs: jobs.length,
    pages,
    jobs,
  };
}
