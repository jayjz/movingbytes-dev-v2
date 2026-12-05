// Development-only browser smoke checks. npm ci && npm run qa:install && npm run qa.
const { chromium } = require('playwright');
const AxeBuilder = require('@axe-core/playwright').default;
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const base = process.env.PORTFOLIO_BASE_URL || 'http://127.0.0.1:4173';
const out = path.resolve(process.env.PORTFOLIO_QA_OUTPUT || 'test-results/portfolio');
let preview;
let browser;
const authoredSource = fs.readFileSync(path.resolve(__dirname, '../docs/authored/reflections-2026-10-29.md'), 'utf8');
const normalizeText = text => text.replace(/\s+/g, ' ').trim();
function originalReflection(heading) {
    return authoredSource
        .split(`## ${heading} — verbatim`)[1]
        .split('\n## ')[0]
        .split('\n')
        .filter(line => line.startsWith('>'))
        .map(line => line.replace(/^> ?/, '').trim())
        .filter(Boolean);
}
const jonahReflection = originalReflection('BibleMap / Jonah');
const intelligenceReflection = originalReflection('Intelligence / human future');
const originalSketch = fs.readFileSync(path.resolve(__dirname, '../assets/authored/sinai-golden-calf-original.png'));
const sketchDimensions = [originalSketch.readUInt32BE(16), originalSketch.readUInt32BE(20)];

async function checkAuthoredMaterial(page, capture, mode = 'normal') {
    const sketch = page.locator('#sinai-sketch img');
    await sketch.scrollIntoViewIfNeeded();
    assert.equal(await sketch.getAttribute('loading'), 'lazy');
    assert.equal(await sketch.getAttribute('decoding'), 'async');
    assert.match(await sketch.getAttribute('alt'), /Jay.*hand-drawn.*tablets.*calf/);
    assert.match(await page.locator('#sinai-sketch figcaption').textContent(), /Original drawing · Jay/);
    assert.match(await page.locator('#sinai-sketch figcaption').textContent(), /symbolic duality/);
    if (mode !== 'blocked-authored-image') await sketch.evaluate(img => img.decode());
    const geometry = await sketch.evaluate(img => {
        const rect = img.getBoundingClientRect();
        return {
            natural: [img.naturalWidth, img.naturalHeight],
            intrinsic: [Number(img.getAttribute('width')), Number(img.getAttribute('height'))],
            ratio: rect.width / rect.height,
            left: rect.left,
            right: rect.right,
            viewport: innerWidth,
            objectFit: getComputedStyle(img).objectFit
        };
    });
    assert.deepEqual(geometry.intrinsic, sketchDimensions);
    assert.ok(geometry.left >= 0 && geometry.right <= geometry.viewport, `Sketch reflow: ${capture}`);
    assert.notEqual(geometry.objectFit, 'cover');
    if (mode !== 'blocked-authored-image') {
        assert.deepEqual(geometry.natural, sketchDimensions);
        assert.ok(Math.abs(geometry.ratio - sketchDimensions[0] / sketchDimensions[1]) < 0.001, `Uncropped sketch: ${capture}`);
    } else assert.deepEqual(geometry.natural, [0, 0]);
    const original = page.locator('#sinai-sketch a');
    assert.equal(await original.getAttribute('href'), 'assets/authored/sinai-golden-calf-original.png');
    await original.focus();
    assert.equal(await original.evaluate(el => el === document.activeElement), true);
    assert.equal(await original.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
    assert.equal(await page.locator('#sinai-sketch figcaption').isVisible(), true);
    assert.equal(await original.isVisible(), true);

    assert.equal(normalizeText(await page.locator('.jonah-reflection-preview blockquote').textContent()), jonahReflection[1]);
    const reflection = page.locator('#jonah-reflection');
    assert.deepEqual((await reflection.locator('blockquote p').allTextContents()).map(normalizeText), jonahReflection);
    assert.match(await reflection.locator('.authored-reflection__context').textContent(), /personal interpretation/);
    const summary = reflection.locator('summary');
    await summary.focus();
    assert.equal(await summary.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
    assert.equal(await reflection.locator('blockquote').isVisible(), false);
    await page.keyboard.press('Enter');
    assert.equal(await reflection.locator('blockquote').isVisible(), true, `Full reflection available: ${capture}`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `Expanded reflow: ${capture}`);
    if (mode !== 'no-js') {
        const axe = await new AxeBuilder({ page })
            .include('#sinai-sketch')
            .include('.jonah-invitation')
            .include('#intelligence-reflection')
            .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
            .analyze();
        assert.deepEqual(
            axe.violations.map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) })),
            [],
            `Authored a11y: ${capture}`
        );
    }
    const reflectionCapture = path.join(out, `reflection-open-${capture}.png`);
    // No-JS element capture stalls in Chromium's stability wait with normal motion.
    // A full-page capture preserves the open disclosure without changing motion.
    if (mode === 'no-js') await page.screenshot({ path: reflectionCapture, fullPage: true });
    else await reflection.screenshot({ path: reflectionCapture });
    await summary.focus();
    await page.keyboard.press('Space');
    assert.equal(await reflection.locator('blockquote').isVisible(), false);
    const intelligence = page.locator('#intelligence-reflection');
    assert.deepEqual((await intelligence.locator('blockquote p').allTextContents()).map(normalizeText), intelligenceReflection);
    assert.match(await intelligence.locator('figcaption').textContent(), /personal thesis & open question/);
    assert.match(await intelligence.locator('figcaption').textContent(), /does not test this broader thesis/);
    assert.equal(await intelligence.isVisible(), true);
    assert.equal(
        await page.evaluate(() =>
            Boolean(
                document.getElementById('intelligence-reflection').compareDocumentPosition(document.getElementById('model-question')) & 4
            )
        ),
        true,
        'The personal question precedes the limited TEMPER exploration'
    );
    if (mode !== 'no-js') {
        await page.locator('#sinai-sketch').screenshot({ path: path.join(out, `sketch-${capture}.png`) });
        await intelligence.screenshot({ path: path.join(out, `intelligence-${capture}.png`) });
    }
}
async function startPreview() {
    if (process.env.PORTFOLIO_BASE_URL) return;
    preview = spawn(process.execPath, ['scripts/serve.cjs'], { env: { ...process.env, PORT: '4173' }, stdio: ['ignore', 'pipe', 'pipe'] });
    await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Preview startup timed out')), 10000);
        preview.once('error', reject);
        preview.once('exit', code => {
            clearTimeout(timer);
            reject(new Error(`Preview exited: ${code}`));
        });
        preview.stdout.once('data', () => {
            clearTimeout(timer);
            resolve();
        });
    });
}

async function checkServicesContact(page) {
    const reviewLinks = page.getByRole('link', { name: 'Request a free workflow review', exact: true });
    assert.equal(await reviewLinks.count(), 2);
    for (const link of await reviewLinks.all()) {
        assert.equal(await link.isVisible(), true);
        const uri = new URL(await link.getAttribute('href'));
        assert.equal(uri.protocol, 'mailto:');
        assert.equal(uri.pathname, 'wizardordinals@gmail.com');
        assert.equal(uri.searchParams.get('subject'), 'Workflow review');
        assert.match(uri.searchParams.get('body'), /Company:.*\r\nRepetitive workflow:.*\r\nCurrent tools:.*\r\nDesired improvement:/);
    }
    await page.keyboard.press('Tab');
    const active = page.locator(':focus');
    assert.equal(await active.getAttribute('href'), await reviewLinks.first().getAttribute('href'));
    assert.equal(await active.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
}

// Mirror the catch-all Vercel header on local documents in a separate context.
async function checkContentSecurityPolicy(browser) {
    const config = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../vercel.json'), 'utf8'));
    const rules = config.headers.find(rule => rule.source === '/(.*)').headers;
    const policy = rules.find(header => header.key.toLowerCase() === 'content-security-policy').value;
    assert.ok(!policy.includes('unsafe-inline') && !policy.includes('unsafe-eval'));
    assert.ok(!rules.some(header => header.key.toLowerCase() === 'x-xss-protection'));

    const context = await browser.newContext();
    try {
        await context.route('**/*', async route => {
            const request = route.request();
            if (request.resourceType() !== 'document' || new URL(request.url()).origin !== new URL(base).origin) {
                await route.continue();
                return;
            }
            const response = await route.fetch();
            await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': policy } });
        });
        await context.addInitScript(() => {
            window.cspViolations = [];
            document.addEventListener('securitypolicyviolation', event => {
                window.cspViolations.push([event.effectiveDirective, event.blockedURI]);
            });
        });
        const page = await context.newPage();
        for (const route of [
            '/',
            '/services.html',
            '/research.html',
            '/work/',
            '/work/evidence.html',
            '/case-studies/cipherloop.html',
            '/case-studies/shadow.html'
        ]) {
            const response = await page.goto(base + route, { waitUntil: 'networkidle' });
            assert.equal(response.status(), 200);
            assert.equal(response.headers()['content-security-policy'], policy);
            assert.deepEqual(await page.evaluate(() => window.cspViolations), [], `Policy violations on ${route}`);
            if (route === '/') {
                for (const [index, height] of [95, 90, 60, 40].entries()) {
                    const fill = page.locator('.sample-meter span').nth(index);
                    const ratio = await fill.evaluate(
                        el => el.getBoundingClientRect().height / el.parentElement.getBoundingClientRect().height
                    );
                    assert.ok(Math.abs(ratio - height / 100) < 0.01, `Meter height under CSP: ${height}%`);
                }
                const origins = await page
                    .locator('.observer-eye')
                    .evaluateAll(eyes => eyes.map(eye => getComputedStyle(eye).transformOrigin));
                assert.deepEqual(origins, ['127px 129px', '212px 123px']);
            }
        }
    } finally {
        await context.close();
    }
}

fs.mkdirSync(out, { recursive: true });

(async () => {
    await startPreview();
    browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), headless: true });
    if (!process.env.PORTFOLIO_QA_PAGE) await checkContentSecurityPolicy(browser);
    const results = [];
    let researchArgument;
    for (const [label, route] of [
        ['research', '/research.html'],
        ['home', '/'],
        ['services', '/services.html'],
        ['evidence', '/work/evidence.html'],
        ['case', '/case-studies/cipherloop.html'],
        ['shadow', '/case-studies/shadow.html']
    ]) {
        if (process.env.PORTFOLIO_QA_PAGE && process.env.PORTFOLIO_QA_PAGE !== label) continue;
        for (const width of [320, 390, 768, 1280, 1440]) {
            const height = label === 'services' ? ({ 320: 568, 390: 700 }[width] ?? 900) : 900;
            const context = await browser.newContext({ viewport: { width, height } });
            const page = await context.newPage();
            const errors = [];
            const researchRequests = [];
            const localFailures = [];
            const originalImageRequests = [];
            page.on('pageerror', error => errors.push(error.message));
            if (label === 'home')
                page.on('request', request => {
                    if (request.url().endsWith('/sinai-golden-calf-original.png')) originalImageRequests.push(request.url());
                });
            if (label === 'research' || label === 'home') {
                page.on('request', request => researchRequests.push(request.url()));
                page.on('requestfailed', request => {
                    if (request.url().startsWith(base)) localFailures.push(request.url());
                });
                page.on('response', response => {
                    if (response.url().startsWith(base) && response.status() >= 400) localFailures.push(response.url());
                });
            }
            await page.addInitScript(() => {
                window.layoutShift = 0;
                window.lcp = 0;
                new PerformanceObserver(list =>
                    list.getEntries().forEach(e => {
                        if (!e.hadRecentInput) window.layoutShift += e.value;
                    })
                ).observe({ type: 'layout-shift', buffered: true });
                new PerformanceObserver(list =>
                    list.getEntries().forEach(e => {
                        window.lcp = e.startTime;
                    })
                ).observe({ type: 'largest-contentful-paint', buffered: true });
            });
            const response = await page.goto(base + route, { waitUntil: 'networkidle' });
            assert.equal(response.status(), 200);
            assert.equal(await page.locator('link[rel="icon"]').getAttribute('href'), '/favicon.svg');
            const icon = await page.request.get(base + '/favicon.svg');
            assert.equal(icon.status(), 200);
            assert.ok(icon.headers()['content-type'].includes('image/svg+xml'));
            await page.evaluate(() => document.fonts.ready);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${label} overflow ${width}`);
            const metrics = await page.evaluate(() => ({
                lcpMs: Math.round(window.lcp),
                cls: window.layoutShift,
                resourceBytes: performance.getEntriesByType('resource').reduce((n, e) => n + e.transferSize, 0),
                fonts: document.fonts.check('16px "Space Grotesk"'),
                fontFaces: document.fonts.size
            }));
            if (label === 'services' && (width === 320 || width === 390)) {
                for (const selector of ['h1', '.services-lead', '.services-byline', '#services-intro .button--primary']) {
                    const bounds = await page.locator(selector).boundingBox();
                    assert.ok(bounds && bounds.y >= 0 && bounds.y + bounds.height <= height, `${selector} in the first mobile viewport`);
                }
            }
            await page.keyboard.press('Tab');
            assert.equal(await page.locator(':focus').textContent(), 'Skip to content');
            assert.equal(await page.locator('.skip-link').evaluate(el => getComputedStyle(el).clipPath), 'none');
            await page.keyboard.press('Enter');
            await page.waitForFunction(() => location.hash === '#main' && document.activeElement.id === 'main');
            const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
            assert.deepEqual(
                axe.violations.map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) })),
                [],
                `${label} axe ${width}`
            );
            if (label === 'services') {
                await checkServicesContact(page);
                if (width === 390) {
                    const evidenceLinks = await page.locator('#engineering dt a').evaluateAll(links => links.map(link => link.href));
                    assert.ok(evidenceLinks.length > 0);
                    for (const url of evidenceLinks) assert.equal((await page.request.get(url)).status(), 200, url);
                }
            }
            if (label === 'home') {
                const opening = await page.evaluate(() => {
                    const ids = ['top', 'about', 'now', 'curiosity', 'principles', 'work'];
                    const sections = [...document.querySelectorAll('main > section')];
                    return {
                        order: ids.map(id => sections.indexOf(document.getElementById(id))),
                        githubInOpening: document.querySelectorAll('.site-header a[href*="github.com"], #top a[href*="github.com"]').length
                    };
                });
                assert.ok(
                    opening.order.every((n, i, list) => n >= 0 && (i === 0 || n > list[i - 1])),
                    'Personal opening, Jonah and curiosity lead into principles and three engineering doors'
                );
                assert.equal(opening.githubInOpening, 0);
                assert.equal(await page.locator('.system-door').count(), 3);
                assert.equal(await page.locator('.evidence-flow, .af-instrument, .project-registry').count(), 0);
                assert.match(await page.locator('.mastery-intro').textContent(), /HVAC and construction/);
                assert.equal(await page.locator('h1 .hero-name').textContent(), 'Jay');
                assert.equal(await page.locator('.hero-projects').count(), 0);
                assert.equal(await page.locator('#principles li').count(), 4);
                assert.equal(await page.locator('#now > .container > article').count(), 1);
                assert.equal(await page.locator('#curiosity .now-questions li').count(), 3);
                assert.equal(await page.locator('#curiosity > .container > article, #curiosity > .container > section').count(), 2);
                assert.equal(await page.locator('#curiosity #model-question + #field-note').count(), 1);
                assert.equal(await page.locator('#now #model-question').count(), 0);
                await checkAuthoredMaterial(page, `${width}`);
                assert.deepEqual(originalImageRequests, [], 'The full PNG is only loaded on request');
                assert.deepEqual(localFailures, [], 'Homepage assets load without local errors');
                const webImage = await page.request.get(base + '/assets/authored/sinai-golden-calf.webp');
                assert.equal(webImage.status(), 200);
                assert.ok(webImage.headers()['content-type'].includes('image/webp'));
                const png = await page.request.get(base + '/assets/authored/sinai-golden-calf-original.png');
                assert.equal(png.status(), 200);
                assert.ok(png.headers()['content-type'].includes('image/png'));
                assert.deepEqual(await png.body(), originalSketch, 'The original is served unchanged');
                const onward = page.locator('.jonah-onward');
                await onward.focus();
                assert.equal(await onward.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
                await page.keyboard.press('Enter');
                await page.waitForFunction(() => location.hash === '#curiosity');
                assert.equal(await page.locator('#curiosity').isVisible(), true);
                await page.goBack();
                await page.waitForFunction(() => location.hash === '#main');
                assert.equal(await page.locator('#jonah .ledger-link').getAttribute('href'), 'https://biblemap-pink.vercel.app/jonah/');
                await page.locator('.jonah-artwork img').scrollIntoViewIfNeeded();
                await page.locator('.jonah-artwork img').evaluate(img => img.decode());
                assert.equal(await page.locator('.jonah-artwork img').evaluate(img => img.complete && img.naturalWidth > 0), true);
                assert.match(await page.locator('.jonah-artwork figcaption').textContent(), /later artistic interpretation/);
                assert.match(await page.locator('#model-question').textContent(), /no cost or reliability\s+advantage/);
                assert.equal(
                    await page.locator('.exploration-links a[href*="/blob/0747730d18cdb692142d9c2b50f9e8bc1ff0c45f/"]').count(),
                    1
                );
                assert.equal(await page.locator('.threshold-instrument a[href$="/tests/unit/test_metrics.py"]').count(), 1);
                const slider = page.locator('#confidence-threshold');
                assert.deepEqual(
                    await page
                        .locator('[data-confidence]')
                        .evaluateAll(nodes => nodes.map(n => [Number(n.dataset.confidence), n.dataset.correct])),
                    [
                        [0.95, 'true'],
                        [0.9, 'false'],
                        [0.6, 'true'],
                        [0.4, 'true']
                    ]
                );
                // Expected values derive from the pinned four-input fixture, including >= ties and the empty set.
                for (const [threshold, count, coverage, risk] of [
                    ['0', 4, '100%', '25%'],
                    ['0.4', 4, '100%', '25%'],
                    ['0.6', 3, '75%', '33.3%'],
                    ['0.8', 2, '50%', '50%'],
                    ['0.9', 2, '50%', '50%'],
                    ['0.95', 1, '25%', '0%'],
                    ['1', 0, '0%', 'Undefined']
                ]) {
                    await slider.fill(threshold);
                    assert.equal(await page.locator('[data-accepted="true"]').count(), count);
                    assert.equal(await page.locator('[data-coverage]').textContent(), coverage);
                    assert.equal(await page.locator('[data-risk]').textContent(), risk);
                }
                await slider.focus();
                assert.equal(await slider.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
                await page.keyboard.press('Home');
                assert.equal(await slider.inputValue(), '0');
                await page.keyboard.press('End');
                assert.equal(await slider.inputValue(), '1');
                await page.keyboard.press('ArrowLeft');
                assert.equal(await slider.inputValue(), '0.95');
                assert.equal(await page.locator('[data-risk]').textContent(), '0%');
                await slider.scrollIntoViewIfNeeded();
                await slider.click();
                assert.notEqual(await slider.inputValue(), '0.95', 'Pointer adjusts the same native slider');
                await slider.fill('0.8');
                assert.equal(await page.locator('#field-note').getAttribute('data-editorial-status'), 'owner-review');
                assert.equal(await page.locator('.mastery-intro a[href="#now"]').count(), 1);
                assert.equal(await page.locator('.mastery-intro a[href="#work"]').count(), 1);
                const action = page.locator('.mastery-intro .ledger-link');
                await action.focus();
                assert.equal(await action.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
                if (width === 1440) {
                    await page.locator('.mastery-hero').dispatchEvent('pointermove', {
                        clientX: -10000,
                        clientY: -10000,
                        pointerType: 'mouse',
                        buttons: 0
                    });
                    await page.waitForFunction(() => {
                        const matrix = new DOMMatrix(getComputedStyle(document.querySelector('.observer-pupil')).transform);
                        return matrix.e < -6.9;
                    });
                    const offsets = await page.locator('.observer-pupil').evaluateAll(pupils =>
                        pupils.map(el => {
                            const matrix = new DOMMatrix(getComputedStyle(el).transform);
                            return { x: matrix.e, y: matrix.f };
                        })
                    );
                    offsets.forEach((offset, i) => {
                        assert.ok(Math.abs(offset.x) <= (i === 0 ? 7 : 4));
                        assert.ok(Math.abs(offset.y) <= (i === 0 ? 4.55 : 2.6));
                    });
                    await page.locator('.mastery-hero').dispatchEvent('pointerleave');
                    await page.waitForFunction(
                        () => Math.abs(new DOMMatrix(getComputedStyle(document.querySelector('.observer-pupil')).transform).e) < 0.02
                    );
                }
                const overlap = await page.evaluate(() => {
                    const mount = document.querySelector('.observer-mount').getBoundingClientRect();
                    return ['h1', '.mastery-intro', '.mastery-identity p'].some(selector => {
                        const text = document.querySelector(selector).getBoundingClientRect();
                        return mount.left < text.right && mount.right > text.left && mount.top < text.bottom && mount.bottom > text.top;
                    });
                });
                assert.equal(overlap, false, `Observer overlaps text at ${width}`);
                await page.locator('.site-nav a[href="#work"]').click();
                await page.waitForFunction(() => location.hash === '#work');
                await page.goBack();
                assert.equal(new URL(page.url()).hash, '#main');
                await page.locator('#curiosity a[href="/research.html"]').click();
                assert.equal(new URL(page.url()).pathname, '/research.html');
                await page.goBack();
                assert.equal(await page.locator('.mastery-intro a[href^="mailto:"]').isVisible(), true);
                assert.equal(await page.locator('#contact h2').isVisible(), true);
            } else if (label === 'evidence') {
                for (const repo of [
                    'CipherLoop',
                    'TraceForge',
                    'truck-ready-hvac',
                    'aetherforge',
                    'unhinged-agent',
                    'sightglass',
                    'SHAD0W',
                    'evidence-strategy-skills',
                    'fracture'
                ]) {
                    assert.ok((await page.locator(`a[href="https://github.com/jayjz/${repo}"]`).count()) >= 1);
                }

                assert.equal(await page.locator('#work .project-summary').count(), 1);
                assert.equal(await page.locator('#shadow .project-summary').count(), 1);
                assert.equal(await page.locator('#work .evidence-flow').count(), 0);
                assert.equal(await page.locator('#engineering-details .evidence-flow').count(), 1);
                for (const id of ['focus-title', 'systems-map', 'recent-work', 'evidence-ledger', 'project-registry']) {
                    assert.equal(await page.locator(`#${id}`).isVisible(), true);
                }
                const registry = page.locator('#registry-temper');
                await registry.locator('summary').focus();
                await page.keyboard.press('Enter');
                assert.equal(await registry.locator('.registry-body').isVisible(), true);
                assert.ok((await registry.textContent()).includes('not executed'));
                await page.keyboard.press('Enter');
                const snapshot = page.locator('.metadata-snapshot');
                await snapshot.locator('summary').focus();
                await page.keyboard.press('Enter');
                assert.equal(await snapshot.locator('li').count(), JSON.parse(fs.readFileSync('data/activity.json')).repositories.length);
                await snapshot.locator('summary').focus();
                await page.keyboard.press('Enter');

                await page.locator('.featured a[href="/case-studies/cipherloop.html#current-contract"]').click();
                assert.equal(new URL(page.url()).pathname, '/case-studies/cipherloop.html');
                assert.equal(new URL(page.url()).hash, '#current-contract');
                await page.goBack();
                await page.locator('.shadow-feature a[href="/case-studies/shadow.html"]').click();
                assert.equal(new URL(page.url()).pathname, '/case-studies/shadow.html');
                await page.goBack();
            } else if (label === 'case') {
                const summary = page.locator('.diagram-equivalent summary');
                await summary.focus();
                await page.keyboard.press('Enter');
                assert.equal(await page.locator('.diagram-equivalent').getAttribute('open'), '');
                assert.equal(await page.locator('.diagram-equivalent ol').isVisible(), true);
                await page.keyboard.press('Enter');
                assert.equal(await page.locator('.diagram-equivalent').getAttribute('open'), null);
                await page.locator('.case-nav a[href="#evidence"]').click();
                await page.waitForFunction(() => location.hash === '#evidence');
                await page.waitForTimeout(800);
                assert.ok(await page.locator('#evidence').evaluate(el => el.getBoundingClientRect().top >= 0));
            }
            if (label === 'shadow') {
                await page.locator('.case-nav a[href="#evidence"]').click();
                await page.waitForFunction(() => location.hash === '#evidence');
            }
            if (label === 'research') {
                const argument = await page.locator('main').innerText();
                researchArgument ??= argument;
                assert.equal(argument, researchArgument, 'Same research argument at every width');
                assert.equal(await page.locator('.research-spine > li').count(), 4);
                assert.equal(await page.locator('.research-questions > li').count(), 5);
                assert.ok((await page.locator('#e7-1').innerText()).includes('D / inconclusive'));
                assert.ok((await page.locator('#frontier').innerText()).includes('Not run'));
                assert.equal(await page.locator('script[src]').count(), 0);
                assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://www.jaysystems.dev/research');
                for (const anchor of await page.locator('.research-contents a').all()) {
                    const href = await anchor.getAttribute('href');
                    await anchor.focus();
                    assert.equal(await anchor.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
                    await page.keyboard.press('Enter');
                    await page.waitForFunction(hash => location.hash === hash, href);
                    assert.equal(await page.locator(href).isVisible(), true);
                }
                assert.ok(
                    (await page.locator('#evidence a[href*="github.com/jayjz/machine-native-systems"]').count()) >= 10,
                    'Canonical evidence remains inspectable'
                );
                assert.deepEqual(
                    researchRequests.filter(url => /api\.github\.com|\/data\/.*\.json|\.js(?:\?|$)/.test(url)),
                    []
                );
                const researchURL = page.url();
                for (const href of ['/index.html#work', '/index.html#top']) {
                    // Finish the destination document before traversing its history.
                    await Promise.all([
                        page.waitForURL(base + href, { waitUntil: 'load' }),
                        page.locator(`.site-header a[href="${href}"]`).click()
                    ]);
                    assert.equal(new URL(page.url()).pathname, '/index.html');
                    assert.equal(new URL(page.url()).hash, href.split('.html')[1]);
                    await page.locator(new URL(href, base).hash).waitFor({ state: 'visible' });
                    await Promise.all([page.waitForURL(researchURL, { waitUntil: 'load' }), page.goBack()]);
                    assert.equal(page.url(), researchURL);
                    assert.equal(await page.locator('main').innerText(), researchArgument);
                }
                assert.deepEqual(localFailures, []);
            }
            if (label === 'evidence' || label === 'shadow') {
                assert.equal(await page.locator('.decision-timeline li').count(), 4);
                assert.equal(await page.locator('.timeline-rejected').isVisible(), true);
            }
            await page.emulateMedia({ reducedMotion: 'reduce' });
            assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), 'auto');
            if (label === 'home') {
                await page.waitForFunction(() => getComputedStyle(document.querySelector('.observer-head')).transform === 'none');
                assert.equal(await page.locator('.observer-mount').evaluate(el => el.getAnimations({ subtree: true }).length), 0);
            }
            if (label === 'case')
                assert.equal(await page.locator('.system-figure').evaluate(el => getComputedStyle(el, '::after').animationName), 'none');
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            await page.goto(base + route, { waitUntil: 'networkidle' });
            const capture =
                label === 'services'
                    ? width === 320 || width === 1440
                    : label === 'home' || width === 320 || width === 390 || width === 1440 || (label === 'research' && width === 768);
            if (capture) {
                if (label === 'home') {
                    await page.locator('.jonah-artwork img').scrollIntoViewIfNeeded();
                    await page.locator('.jonah-artwork img').evaluate(img => img.decode());
                    await page.evaluate(() => window.scrollTo(0, 0));
                }
                await page.screenshot({ path: path.join(out, `after-${label}-${width}.png`), fullPage: true });
                await page.screenshot({ path: path.join(out, `viewport-${label}-${width}.png`) });
                if (label === 'home') {
                    for (const section of ['about', 'principles', 'now', 'jonah', 'curiosity', 'model-question', 'field-note', 'work']) {
                        await page.locator(`#${section}`).screenshot({ path: path.join(out, `${section}-${width}.png`) });
                    }
                }
                if (label === 'evidence') {
                    for (const section of ['systems-map', 'recent-work', 'evidence-ledger', 'project-registry'])
                        await page.locator(`#${section}`).screenshot({ path: path.join(out, `${section}-${width}.png`) });
                }
                const featureVisual = {
                    home: '.doors-threshold',
                    evidence: '.evidence-flow',
                    shadow: '.decision-timeline',
                    research: '.research-spine',
                    case: '.system-figure'
                }[label];
                if (featureVisual) await page.locator(featureVisual).screenshot({ path: path.join(out, `diagram-${label}-${width}.png`) });
                if (label === 'research') {
                    for (const id of ['position', 'e4', 'e4-1', 'e7', 'e7-1', 'frontier', 'questions', 'limits', 'evidence']) {
                        await page.locator(`#${id}`).screenshot({ path: path.join(out, `${id}-research-${width}.png`) });
                    }
                }
                if (label === 'case') await page.locator('.evidence-output').screenshot({ path: path.join(out, `evidence-${width}.png`) });
            }
            assert.deepEqual(errors, []);
            results.push({ page: label, width, axeViolations: axe.violations.length, ...metrics });
            await context.close();
        }
        const modes =
            label === 'research'
                ? ['no-js', 'blocked-fonts', 'reduced-at-load', 'large-text', 'large-text-320', 'offline']
                : [
                      'no-js',
                      'no-observer',
                      'blocked-fonts',
                      'reduced-at-load',
                      'blocked-image',
                      'large-text',
                      'large-text-320',
                      ...(label === 'home'
                          ? [
                                'blocked-character-script',
                                'blocked-threshold-script',
                                'blocked-jonah-image',
                                'blocked-authored-image',
                                'missing-character',
                                'touch'
                            ]
                          : [])
                  ];
        for (const mode of label === 'services' ? ['no-js', 'blocked-fonts', 'large-text-320'] : modes) {
            const context = await browser.newContext({
                viewport: { width: mode === 'large-text-320' ? 320 : 390, height: 844 },
                javaScriptEnabled: mode !== 'no-js' && mode !== 'offline',
                hasTouch: mode === 'touch',
                isMobile: mode === 'touch',
                reducedMotion: mode === 'reduced-at-load' ? 'reduce' : 'no-preference'
            });
            if (mode === 'no-observer')
                await context.addInitScript(() => {
                    delete window.IntersectionObserver;
                });
            if (mode === 'blocked-fonts') await context.route('https://fonts.**/*', route => route.abort());
            if (mode === 'offline') await context.route('https://**/*', route => route.abort());
            if (mode === 'blocked-image') await context.route('**/assets/diagrams/**', route => route.abort());
            if (mode === 'blocked-character-script') await context.route('**/js/observer.js', route => route.abort());
            if (mode === 'blocked-threshold-script') await context.route('**/js/threshold.js', route => route.abort());
            if (mode === 'blocked-jonah-image') await context.route('**/assets/jonah/*.jpg', route => route.abort());
            if (mode === 'blocked-authored-image') await context.route('**/assets/authored/*.webp', route => route.abort());
            if (mode === 'missing-character')
                await context.route(base + '/', async route => {
                    const response = await route.fetch();
                    const html = (await response.text()).replace(/<div class="observer-mount"[\s\S]*?<\/div>/, '');
                    await route.fulfill({ response, body: html });
                });
            const page = await context.newPage();
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            await page.goto(base + route, { waitUntil: 'networkidle' });
            if (mode.startsWith('large-text')) await page.addStyleTag({ content: 'html { font-size: 200%; }' });
            assert.equal(await page.locator('h1').isVisible(), true);
            if (label === 'home') {
                await checkAuthoredMaterial(page, mode, mode);
                assert.equal(await page.locator('.threshold-instrument').isVisible(), true);
                if (mode === 'no-js' || mode === 'blocked-threshold-script') {
                    assert.equal(await page.locator('.instrument-controls').isVisible(), false);
                    assert.equal(await page.locator('[data-confidence]').count(), 4);
                    assert.equal(await page.locator('[data-coverage]').textContent(), '50%');
                    assert.equal(await page.locator('[data-risk]').textContent(), '50%');
                    assert.match(await page.locator('.instrument-summary').textContent(), /At threshold 0.80, 2 of 4/);
                }
                if (mode === 'reduced-at-load') {
                    await page.locator('#confidence-threshold').fill('1');
                    assert.equal(await page.locator('[data-risk]').textContent(), 'Undefined');
                    assert.equal(await page.locator('.threshold-instrument').evaluate(el => el.getAnimations({ subtree: true }).length), 0);
                    await page.locator('#confidence-threshold').fill('0.8');
                }
                if (mode === 'blocked-jonah-image') {
                    assert.equal(await page.locator('.jonah-artwork figcaption').isVisible(), true);
                    assert.equal(await page.locator('#jonah .ledger-link').isVisible(), true);
                }
                for (const id of ['about', 'principles', 'now', 'jonah', 'curiosity', 'model-question', 'field-note'])
                    assert.equal(await page.locator(`#${id}`).isVisible(), true);
                if (mode.startsWith('large-text')) {
                    assert.equal(
                        await page.evaluate(() => {
                            const brand = document.querySelector('.brand').getBoundingClientRect();
                            const nav = document.querySelector('.site-nav').getBoundingClientRect();
                            return brand.bottom <= nav.top;
                        }),
                        true,
                        'Enlarged brand overlaps navigation'
                    );
                    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
                    assert.deepEqual(
                        axe.violations.map(violation => violation.id),
                        [],
                        `${mode} accessibility`
                    );
                }
                if (mode !== 'missing-character') assert.equal(await page.locator('.observer-mount svg').isVisible(), true);
                if (mode === 'touch') {
                    await page.locator('#confidence-threshold').tap();
                    assert.notEqual(await page.locator('#confidence-threshold').inputValue(), '0.8');
                    await page.locator('#confidence-threshold').fill('0.8');
                    await page.locator('.mastery-hero').dispatchEvent('pointermove', { pointerType: 'touch', clientX: 0, clientY: 0 });
                    assert.equal(
                        await page
                            .locator('.observer-pupil')
                            .first()
                            .evaluate(el => new DOMMatrix(getComputedStyle(el).transform).e),
                        0
                    );
                }
            }
            if (label === 'evidence') {
                assert.equal(await page.locator('.evidence-flow').isVisible(), true);
                assert.equal(await page.locator('#systems-map').isVisible(), true);
                assert.equal(await page.locator('#evidence-ledger').isVisible(), true);
                assert.equal(await page.locator('.fixture-table').isVisible(), true);
                if (mode.startsWith('large-text')) {
                    assert.equal(await page.locator('.fixture-cell-label').first().isVisible(), true);
                    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
                    assert.deepEqual(
                        axe.violations.map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) })),
                        []
                    );
                }
            }
            if (label === 'research') {
                assert.equal(await page.locator('main').innerText(), researchArgument, `Full research argument in ${mode}`);
                assert.equal(await page.locator('.research-spine > li').count(), 4);
                assert.equal(await page.locator('#frontier').isVisible(), true);
                assert.equal(await page.locator('#limits').isVisible(), true);
                if (mode.startsWith('large-text')) {
                    assert.equal(
                        await page
                            .locator('.brand__name')
                            .evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight),
                        true,
                        'Research brand must contain enlarged text'
                    );
                    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
                    assert.deepEqual(
                        axe.violations.map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) })),
                        [],
                        `${mode} research axe`
                    );
                }
                if (mode === 'reduced-at-load') {
                    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), 'auto');
                    assert.equal(await page.locator('main').evaluate(el => el.getAnimations({ subtree: true }).length), 0);
                }
                for (const anchor of await page.locator('.research-contents a').all()) {
                    await anchor.focus();
                    await page.keyboard.press('Enter');
                    await page.waitForFunction(expected => location.hash === expected, await anchor.getAttribute('href'));
                    assert.equal(new URL(page.url()).hash, await anchor.getAttribute('href'));
                }
                await page.locator('.brand').focus();
                await page.keyboard.press('Enter');
                await page.waitForURL('**/index.html#top');
                assert.equal(new URL(page.url()).pathname, '/index.html');
                await page.goBack();
                await page.goto(base + route, { waitUntil: 'networkidle' });
                if (mode.startsWith('large-text')) await page.addStyleTag({ content: 'html { font-size: 200%; }' });
            }
            if (label === 'evidence' || label === 'shadow') {
                assert.equal(await page.locator('.decision-timeline').isVisible(), true);
                const bounds = await page.locator('.decision-timeline li').evaluateAll(items =>
                    items.map(el => {
                        const r = el.getBoundingClientRect();
                        return { left: r.left, right: r.right };
                    })
                );
                assert.ok(
                    bounds.every(r => r.left >= 0 && r.right <= (mode === 'large-text-320' ? 320 : 390)),
                    'Timeline reflow'
                );
            }
            if (label === 'case')
                assert.equal(
                    await page.locator('.system-figure img').evaluate(el => el.complete && el.naturalWidth > 0),
                    mode !== 'blocked-image'
                );
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
            // Instrument checks may leave focus on the range. Restart keyboard navigation at the document.
            await page.evaluate(() => {
                document.body.tabIndex = -1;
                document.body.focus();
                document.body.removeAttribute('tabindex');
            });
            await page.keyboard.press('Tab');
            assert.equal(await page.locator(':focus').textContent(), 'Skip to content');
            await page.keyboard.press('Enter');
            await page.waitForFunction(() => location.hash === '#main' && document.activeElement.id === 'main');
            assert.equal(await page.locator('#main').evaluate(el => el === document.activeElement), true);
            if (label === 'evidence') {
                const temperSummary = page.locator('#registry-temper summary');
                await temperSummary.focus();
                await page.keyboard.press('Enter');
                assert.equal(await page.locator('#registry-temper .registry-body').isVisible(), true);
                await page.keyboard.press('Enter');
            }
            assert.equal(await page.locator('a[href="mailto:wizardordinals@gmail.com"]').first().isVisible(), true);
            if (label === 'services') {
                assert.equal(await page.locator('#workflow-review ol > li').count(), 4);
                assert.equal(await page.getByRole('link', { name: 'wizardordinals@gmail.com', exact: true }).isVisible(), true);
                await checkServicesContact(page);
            }
            if (label === 'evidence')
                assert.equal(
                    await page.locator('.work-card').evaluateAll(cards => cards.every(el => getComputedStyle(el).opacity === '1')),
                    true
                );
            results.push({ page: label, mode, result: 'pass' });
            assert.deepEqual(errors, [], `${label} page errors in ${mode}`);
            if (label === 'home') await page.screenshot({ path: path.join(out, `${mode}-home.png`), fullPage: true });
            if (label === 'home' && mode === 'no-js') {
                const entrance = page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Work with me', exact: true });
                await entrance.focus();
                assert.equal(await entrance.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
                await Promise.all([page.waitForURL(base + '/services.html'), page.keyboard.press('Enter')]);
            }
            if (label === 'research') {
                await page.goto(base + route, { waitUntil: 'networkidle' });
                if (mode.startsWith('large-text')) await page.addStyleTag({ content: 'html { font-size: 200%; }' });
                await page.screenshot({ path: path.join(out, `${mode}-research.png`), fullPage: true });
                await page.screenshot({ path: path.join(out, `${mode}-research-viewport.png`) });
                for (const id of ['position', 'frontier', 'limits']) {
                    await page.locator(`#${id}`).scrollIntoViewIfNeeded();
                    await page.screenshot({ path: path.join(out, `${mode}-${id}-research-viewport.png`) });
                }
            }
            await context.close();
        }
    }
    await browser.close();
    browser = null;
    preview?.kill();
    fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 2) + '\n');
    console.log(JSON.stringify(results, null, 2));
})().catch(async error => {
    console.error(error);
    await browser?.close();
    preview?.kill();
    process.exitCode = 1;
});
