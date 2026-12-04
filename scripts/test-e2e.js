#!/usr/bin/env node
/**
 * Casa Clara — Automated End-to-End & Responsive QA Suite (Edge Headless CDP)
 * Zero external npm dependencies; runs against http://127.0.0.1:8000/ (or custom URL).
 */
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const BASE_URL = process.argv[2] || 'http://127.0.0.1:8000';
const SCREENSHOT_DIR = process.argv[3] || '';
const EDGE_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
];
const BROWSER_PATH = EDGE_CANDIDATES.find((p) => fs.existsSync(p));
if (!BROWSER_PATH) {
  console.error('No se encontró Microsoft Edge ni Google Chrome para ejecutar E2E.');
  process.exit(1);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(evt.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method && this.listeners.has(msg.method)) {
        for (const fn of this.listeners.get(msg.method)) fn(msg.params);
      }
    });
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression: `(async () => { ${expression} })()`,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error(`Eval error: ${res.exceptionDetails.text} ${res.exceptionDetails.exception?.description || ''}`);
    }
    return res.result?.value;
  }
  async navigate(url) {
    await this.send('Page.navigate', { url });
    await wait(1400);
  }
  async setViewport(width, height, mobile = width <= 768) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile
    });
    await wait(220);
  }
  async screenshot(filepath) {
    if (!SCREENSHOT_DIR) return;
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, filepath), Buffer.from(data, 'base64'));
  }
  close() {
    try { this.ws?.close(); } catch {}
  }
}

async function main() {
  const port = 9222 + Math.floor(Math.random() * 400);
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-e2e-'));
  const browser = spawn(BROWSER_PATH, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDir}`,
    'about:blank'
  ], { stdio: 'ignore' });

  let client = null;
  const consoleErrors = [];
  const pageErrors = [];
  const failedLocalRequests = [];

  try {
    let wsUrl = null;
    for (let i = 0; i < 30; i++) {
      try {
        const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
        const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
      } catch {}
      await wait(200);
    }
    assert.ok(wsUrl, 'Edge CDP endpoint disponible');

    client = new CDPClient(wsUrl);
    await client.connect();
    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Network.enable');

    client.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') consoleErrors.push(p.args.map((a) => a.value || a.description).join(' '));
    });
    client.on('Runtime.exceptionThrown', (p) => {
      pageErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'Unknown exception');
    });
    client.on('Network.responseReceived', (p) => {
      if (p.response.url.startsWith(BASE_URL) && p.response.status >= 400) {
        failedLocalRequests.push(`${p.response.status} ${p.response.url}`);
      }
    });

    // 1. Desktop Home Load & Core Checks
    await client.setViewport(1440, 1080, false);
    await client.navigate(`${BASE_URL}/`);

    const homeMetrics = await client.eval(`
      const cards = [...document.querySelectorAll('.catalog-card')];
      const ids = new Set(cards.map(c => c.dataset.productId));
      const visibleInitially = cards.filter(c => !c.hidden).length;
      const cats = [...document.querySelectorAll('[data-catalog-filter]')].map(b => b.dataset.catalogFilter);
      const imgs = [...document.querySelectorAll('img')].filter(i => i.complete && i.naturalWidth === 0 && !i.hidden);
      return {
        title: document.title,
        h1: document.querySelector('h1')?.textContent.replace(/\\s+/g, ' ').trim(),
        totalCards: cards.length,
        uniqueIds: ids.size,
        visibleInitially,
        categoriesCount: cats.length,
        hasGsap: typeof window.gsap === 'object',
        hasScrollTrigger: typeof window.ScrollTrigger === 'function',
        brokenVisibleImages: imgs.map(i => i.getAttribute('src')),
        whatsappGeneralHref: document.querySelector('[data-whatsapp-general]')?.getAttribute('href'),
        footerCols: document.querySelectorAll('.site-footer .footer-col').length
      };
    `);

    assert.equal(homeMetrics.totalCards, 150, '150 tarjetas cargadas en DOM');
    assert.equal(homeMetrics.uniqueIds, 150, '150 IDs únicos en catálogo');
    assert.equal(homeMetrics.visibleInitially, 24, 'paginación inicial muestra 24 tarjetas');
    assert.equal(homeMetrics.categoriesCount, 9, 'filtro Todos + 8 categorías');
    assert.equal(homeMetrics.hasGsap, true, 'GSAP cargado correctamente');
    assert.equal(homeMetrics.hasScrollTrigger, true, 'ScrollTrigger cargado correctamente');
    assert.equal(homeMetrics.h1, 'Tu hogar, tu espacio, tu estilo.', 'H1 principal correcto');
    assert.equal(homeMetrics.brokenVisibleImages.length, 0, `sin imágenes rotas: ${homeMetrics.brokenVisibleImages}`);
    assert.match(homeMetrics.whatsappGeneralHref || '', /^https:\/\/wa\.me\/573146593348\?text=/, 'WhatsApp general configurado');
    assert.equal(homeMetrics.footerCols, 4, 'footer con 4 columnas');

    await client.screenshot('e2e-home-1440.png');

    // 2. Categories Dropdown & Keyboard Escape
    const dropdownTest = await client.eval(`
      const trigger = document.querySelector('[data-nav-dropdown-trigger]');
      const panel = document.getElementById('categories-dropdown-panel');
      trigger.click();
      await new Promise(r => setTimeout(r, 80));
      const opened = trigger.getAttribute('aria-expanded') === 'true' && !panel.hidden;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await new Promise(r => setTimeout(r, 250));
      const closed = trigger.getAttribute('aria-expanded') === 'false' && panel.hidden;
      return { opened, closed };
    `);
    assert.equal(dropdownTest.opened, true, 'menú desplegable de categorías se abre');
    assert.equal(dropdownTest.closed, true, 'menú desplegable de categorías cierra con Escape');

    // 3. Search (by name, ID, empty state), Filters, Sort, Pagination
    const catalogFlow = await client.eval(`
      const search = document.querySelector('[data-catalog-search]');
      const sort = document.querySelector('[data-catalog-sort]');
      const cocinaBtn = document.querySelector('[data-catalog-filter="cocina"]');
      const loadMore = document.querySelector('[data-catalog-load-more]');
      const emptyEl = document.getElementById('catalog-empty');
      const resetBtn = document.querySelector('[data-catalog-reset]');

      // Pagination: 24 -> 48
      loadMore.click();
      const afterLoadMore = [...document.querySelectorAll('.catalog-card')].filter(c => !c.hidden).length;

      // Filter: Cocina (43 items -> 24 shown first page)
      cocinaBtn.click();
      const cocinaStatus = document.getElementById('catalog-filter-status')?.textContent;
      const cocinaVisible = [...document.querySelectorAll('.catalog-card')].filter(c => !c.hidden);
      const allCocina = cocinaVisible.every(c => c.dataset.category === 'cocina');

      // Sort: price-asc inside Cocina
      sort.value = 'price-asc';
      sort.dispatchEvent(new Event('change', { bubbles: true }));
      const pricesAsc = [...document.querySelectorAll('.catalog-card')].filter(c => !c.hidden).map(c => Number(c.dataset.price));
      const isSortedAsc = pricesAsc.every((v, i, arr) => i === 0 || arr[i - 1] <= v);

      // Search by ID (924885 = Escurridor de platos metálico)
      search.value = '924885';
      search.dispatchEvent(new Event('input', { bubbles: true }));
      const idMatches = [...document.querySelectorAll('.catalog-card')].filter(c => !c.hidden).length;

      // Empty state
      search.value = 'producto_que_no_existe_99999';
      search.dispatchEvent(new Event('input', { bubbles: true }));
      const emptyVisible = !emptyEl.hidden;

      // Reset
      resetBtn.click();
      const afterReset = [...document.querySelectorAll('.catalog-card')].filter(c => !c.hidden).length;

      return { afterLoadMore, cocinaStatus, allCocina, isSortedAsc, idMatches, emptyVisible, afterReset };
    `);

    assert.equal(catalogFlow.afterLoadMore, 48, 'paginación carga 48 tarjetas sin duplicar');
    assert.equal(catalogFlow.allCocina, true, 'filtro Cocina muestra solo Cocina');
    assert.equal(catalogFlow.isSortedAsc, true, 'ordenamiento precio menor a mayor correcto');
    assert.equal(catalogFlow.idMatches, 1, 'búsqueda por ID Dropi 924885 encuentra producto exacto');
    assert.equal(catalogFlow.emptyVisible, true, 'estado vacío se muestra cuando no hay coincidencias');
    assert.equal(catalogFlow.afterReset, 24, 'botón restablecer restaura el catálogo');

    // 4. Scroll editorial & FAQ screenshot + FAQ keyboard/click toggle
    const faqResult = await client.eval(`
      const secondFaq = document.querySelectorAll('.faq-item')[1];
      const summary = secondFaq.querySelector('summary');
      summary.click();
      await new Promise(r => setTimeout(r, 380));
      const opened = secondFaq.open;
      summary.click();
      await new Promise(r => setTimeout(r, 340));
      const closed = !secondFaq.open;
      document.getElementById('editorial-title')?.scrollIntoView({ behavior: 'instant', block: 'center' });
      await new Promise(r => setTimeout(r, 350));
      return { opened, closed };
    `);
    assert.equal(faqResult.opened, true, 'acordeón FAQ abre correctamente');
    assert.equal(faqResult.closed, true, 'acordeón FAQ cierra correctamente');
    await client.screenshot('e2e-editorial-1440.png');

    // 5. Responsive check across ALL 9 required viewports (360..1920)
    const viewports = [
      [360, 800, true],
      [375, 812, true],
      [390, 844, true],
      [430, 932, true],
      [768, 1024, true],
      [1024, 900, false],
      [1280, 900, false],
      [1440, 1080, false],
      [1920, 1080, false]
    ];
    for (const [w, h, mob] of viewports) {
      await client.setViewport(w, h, mob);
      const overflow = await client.eval(`
        window.scrollTo(0, 0);
        await new Promise(r => setTimeout(r, 120));
        return {
          innerWidth: window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth
        };
      `);
      assert.ok(
        overflow.scrollWidth <= overflow.innerWidth + 1,
        `Sin scroll horizontal en ${w}px (scrollWidth=${overflow.scrollWidth}, innerWidth=${overflow.innerWidth})`
      );
      if (w === 390) {
        await client.screenshot('e2e-home-390.png');
        // Test Mobile Drawer at 390px
        const mobileNav = await client.eval(`
          const openBtn = document.querySelector('[data-mobile-menu-open]');
          const drawer = document.getElementById('mobile-nav-drawer');
          openBtn.click();
          await new Promise(r => setTimeout(r, 120));
          const isOpen = !drawer.hidden && drawer.classList.contains('is-open');
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          await new Promise(r => setTimeout(r, 340));
          const isClosed = drawer.hidden;
          return { isOpen, isClosed };
        `);
        assert.equal(mobileNav.isOpen, true, 'menú móvil hamburguesa se abre en 390px');
        assert.equal(mobileNav.isClosed, true, 'menú móvil se cierra con Escape');
      }
    }

    // 6. Product Detail Page: Quantity selector + Cart + WhatsApp + Variants
    await client.setViewport(1440, 1080, false);
    await client.navigate(`${BASE_URL}/productos/escurridor-de-platos.html`);
    await client.screenshot('e2e-product-1440.png');

    const detailCartTest = await client.eval(`
      localStorage.removeItem('casa_clara_cart_v1');
      const incBtn = document.querySelector('[data-detail-qty-inc]');
      const decBtn = document.querySelector('[data-detail-qty-dec]');
      const qtyInput = document.querySelector('[data-detail-qty-input]');
      decBtn.click(); // should stay >= 1
      const minClamped = Number(qtyInput.value);
      incBtn.click(); // becomes 2
      const afterInc = Number(qtyInput.value);
      const waHref = document.querySelector('.product-detail-actions [data-whatsapp-product]')?.getAttribute('href') || '';

      // Add to cart with qty=2
      document.querySelector('.product-detail-actions [data-add-to-cart]').click();
      await new Promise(r => setTimeout(r, 120));
      const badgeAfterAdd = document.querySelector('[data-cart-count]')?.textContent;

      // Open cart drawer & verify subtotal = 2 * 59900 = 119.800
      document.querySelector('[data-cart-open]').click();
      await new Promise(r => setTimeout(r, 180));
      const drawerTotalText = document.querySelector('.cart-summary-total strong')?.textContent || '';

      // Test checkout validation + summary
      document.querySelector('[data-go-checkout]').click();
      await new Promise(r => setTimeout(r, 80));
      document.querySelector('[data-confirm-order]').click();
      const validationShown = !document.getElementById('checkout-error')?.hidden;

      // Clear cart
      document.querySelector('[data-go-cart]').click();
      document.querySelector('[data-cart-clear]').click();
      const emptyCartShown = Boolean(document.querySelector('.cart-empty'));
      return { minClamped, afterInc, waHref, badgeAfterAdd, drawerTotalText, validationShown, emptyCartShown };
    `);

    assert.equal(detailCartTest.minClamped, 1, 'cantidad nunca baja de 1');
    assert.equal(detailCartTest.afterInc, 2, 'selector de cantidad incrementa a 2');
    assert.match(detailCartTest.waHref, /Cantidad%3A%202/, 'WhatsApp incluye cantidad seleccionada');
    assert.equal(detailCartTest.badgeAfterAdd, '2', 'carrito refleja cantidad 2');
    assert.ok(detailCartTest.drawerTotalText.includes('119.800'), `subtotal real correcto: ${detailCartTest.drawerTotalText}`);
    assert.equal(detailCartTest.validationShown, true, 'validación de checkout muestra error si faltan datos');
    assert.equal(detailCartTest.emptyCartShown, true, 'estado vacío del carrito funciona');

    // 7. Variant Product Detail (color picker validation)
    await client.navigate(`${BASE_URL}/productos/parlante-som023.html`);
    const variantTest = await client.eval(`
      const waBtn = document.querySelector('.product-detail-actions [data-whatsapp-product]');
      const disabledBefore = waBtn.getAttribute('aria-disabled') === 'true';
      const firstColor = document.querySelector('[data-color-value]');
      firstColor.click();
      const enabledAfter = waBtn.getAttribute('aria-disabled') === null;
      const hrefAfter = waBtn.getAttribute('href') || '';
      return { disabledBefore, enabledAfter, hrefAfter };
    `);
    assert.equal(variantTest.disabledBefore, true, 'WhatsApp exige elegir color antes de habilitarse');
    assert.equal(variantTest.enabledAfter, true, 'WhatsApp se habilita tras elegir color');
    assert.match(variantTest.hrefAfter, /Color%20consultado/, 'mensaje WhatsApp incluye color elegido');

    assert.equal(consoleErrors.length, 0, `cero errores de consola: ${consoleErrors.join('; ')}`);
    assert.equal(pageErrors.length, 0, `cero excepciones JS: ${pageErrors.join('; ')}`);
    assert.equal(failedLocalRequests.length, 0, `cero recursos locales 404/500: ${failedLocalRequests.join('; ')}`);

    console.log('OK E2E: Todas las 21 pruebas funcionales, variantes, carrito, WhatsApp, GSAP, teclado y responsive (360px-1920px) pasaron sin errores.');
  } finally {
    client?.close();
    try { browser.kill('SIGKILL'); } catch {}
    await wait(250);
    try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error('FALLO E2E:', err.message);
  process.exit(1);
});
