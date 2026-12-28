#!/usr/bin/env node
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildOutputs, writeOutputs, MARKER } = require('./build-catalog');

const root = path.resolve(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'catalog/products.json'), 'utf8'));
const expectedCore = new Map([['924885',59900],['1899391',114900],['1976352',74900],['700560',79900],['2241912',79900],['2146043',74900]]);
const published = data.products.filter((p) => p.status === 'published');
const drafts = data.products.filter((p) => p.status === 'draft');
const totalProducts = published.length;

assert.equal(published.length, 150, 'los 150 productos del catálogo están publicados');
assert.equal(drafts.length, 0, 'no quedan productos en estado borrador');
for (const [id, price] of expectedCore) {
  const item = published.find((p) => p.dropiId === id);
  assert.ok(item, `se conserva producto original ${id}`);
  assert.equal(item.salePriceCop, price, `precio intacto para ${id}`);
}

const shoeProduct = published.find((p) => p.dropiId === '1829387');
assert.ok(shoeProduct && shoeProduct.salePriceCop === 111000, 'zapatero plegable publicado en $111.000');
assert.deepEqual(shoeProduct.selectVariants.options.map((o) => o.priceCop), [111000, 111000], 'ambos colores del zapatero mantienen $111.000');

const mattressProduct = published.find((p) => p.dropiId === '2073846');
assert.ok(mattressProduct && mattressProduct.salePriceCop === 64900 && mattressProduct.priceLabel === 'Desde', 'protector termosellado conserva precio Desde $64.900');

assert.ok(!fs.existsSync(path.join(root,'admin/calculadora.html')) && !fs.existsSync(path.join(root,'admin/vista-previa-dropi.html')), 'se retiraron las páginas de administración');
assert.ok(!fs.existsSync(path.join(root,'js/dropi-preview.js')), 'se retiró el script de vista previa');
assert.ok(!fs.existsSync(path.join(root,'css/dropi-preview.css')), 'se retiraron los estilos de vista previa');
assert.ok(!fs.existsSync(path.join(root,'js/calculator.js')) && !fs.existsSync(path.join(root,'js/pricing.js')) && !fs.existsSync(path.join(root,'css/calculator.css')), 'se retiró la interfaz y lógica de calculadora del proyecto');

const ids = new Set(data.products.map((p) => p.id));
assert.equal(ids.size, data.products.length, 'no hay productos duplicados');

const privateKeys = /^(supplierCost|supplierId|stockReported|suggestedPriceCop|storefrontPriceCop|notes|supplier_cost_cop|supplier_id|stock_reported|suggested_price_cop|storefront_price_cop)$/i;
const checkKeys = (value) => {
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    assert.ok(!privateKeys.test(key), `el catálogo no copia el campo privado ${key}`);
    checkKeys(child);
  }
};
checkKeys(data);
assert.ok(!JSON.stringify(data).includes('internal_note'), 'el catálogo no incluye notas internas de Dropi');
assert.ok(!data.products.some((p) => p.dropiId === '2118677'), '2118677 no aparece en el catálogo');

for (const p of published) {
  assert.ok(p.images.length >= 1, `${p.id} tiene al menos una imagen`);
  for (const image of p.images) {
    assert.ok(!/^https?:/i.test(image.src), `${p.id} usa imagen local: ${image.src}`);
    assert.ok(fs.existsSync(path.join(root, image.src)), `existe la imagen ${image.src}`);
  }
}

const seoTitles = [];
for (const p of published) {
  const page = fs.readFileSync(path.join(root, `productos/${p.slug}.html`), 'utf8');
  assert.ok(page.includes(MARKER), `${p.slug} está marcada como generada`);
  assert.ok(page.includes(`data-whatsapp-product="${p.name}"`), `WhatsApp identifica ${p.name}`);
  assert.ok(page.includes(new Intl.NumberFormat('es-CO').format(p.salePriceCop)), `la ficha publica el precio correcto de ${p.name}`);
  assert.ok(page.includes('"@type":"Product"') && page.includes('"@type":"Offer"'), `${p.name} tiene Schema.org Product/Offer`);
  assert.ok(page.includes('"@type":"BreadcrumbList"'), `${p.name} tiene Schema.org BreadcrumbList`);
  assert.ok(page.includes('class="related-section"'), `${p.name} incluye productos relacionados`);

  const schemaText = page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
  const schema = JSON.parse(schemaText);
  assert.equal(schema.offers.price, String(p.salePriceCop), `${p.dropiId} estructura el precio mostrado`);
  assert.equal(schema.offers.priceCurrency, 'COP', `${p.dropiId} usa moneda COP`);
  assert.ok(!Object.hasOwn(schema.offers, 'availability'), `${p.dropiId} no inventa disponibilidad`);

  const title = page.match(/<title>([^<]+)<\/title>/)?.[1];
  assert.ok(title && !title.includes('(borrador)'), `${p.dropiId} tiene título SEO publicado`);
  seoTitles.push(title);
  assert.equal((page.match(/<h1\b/g) || []).length, 1, `${p.dropiId} tiene un H1`);
  assert.match(page, /<link rel="canonical" href="https:\/\/casaclara\.com\.co\/productos\//, `${p.dropiId} tiene canonical absoluta`);
  assert.match(page, /width="\d+" height="\d+"/, `${p.dropiId} declara dimensiones de imagen`);
  assert.ok(page.includes('href="../index.html#productos"'), `${p.dropiId} puede volver al catálogo`);
}
assert.equal(new Set(seoTitles).size, seoTitles.length, 'no hay títulos SEO duplicados');

const publicFiles = ['index.html', 'sitemap.xml', ...published.map((p) => `productos/${p.slug}.html`)];
for (const filename of publicFiles) {
  const content = fs.readFileSync(path.join(root, filename), 'utf8');
  assert.ok(!/(supplierCost|providerCost|shippingCost|commissionRate|fixedFee|targetProfit|costo del proveedor|flete estimado|comisión porcentual)/i.test(content), `sin datos/campos de calculadora en ${filename}`);
}

for (const filename of ['index.html', 'politica-de-devoluciones.html', ...published.map((p) => `productos/${p.slug}.html`)]) {
  const html = fs.readFileSync(path.join(root, filename), 'utf8');
  for (const match of html.matchAll(/<(?:img|source)\b[^>]*>/g)) assert.match(match[0], /\balt="[^"]*"/, `${filename}: cada imagen tiene alt`);
  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const ref = match[1];
    if (/^(?:#|https?:|mailto:|tel:|data:|javascript:)/i.test(ref)) continue;
    const cleanRef = decodeURIComponent(ref.split(/[?#]/, 1)[0]);
    const target = path.resolve(root, path.dirname(filename), cleanRef);
    assert.ok(fs.existsSync(target), `${filename} apunta a una ruta local existente: ${ref}`);
  }
}

const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const homepage = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.ok(fs.existsSync(path.join(root, 'politica-de-devoluciones.html')), 'existe la página de política de devoluciones');
assert.ok(sitemap.includes('https://casaclara.com.co/politica-de-devoluciones.html'), 'sitemap incluye la política de devoluciones');
assert.ok(homepage.includes('href="politica-de-devoluciones.html"'), 'portada enlaza a la política de devoluciones');
assert.equal((sitemap.match(/<loc>/g) || []).length, totalProducts + 2, `sitemap incluye portada, política de devoluciones y ${totalProducts} fichas enlazadas`);
assert.ok(sitemap.includes('xmlns:image=') && sitemap.includes('<image:loc>'), 'el sitemap incluye imágenes de productos para Google Images');
assert.equal((homepage.match(/class="catalog-card"/g) || []).length, totalProducts, `portada muestra ${totalProducts} productos publicados`);
assert.ok(!homepage.includes('preview-card'), 'no quedan tarjetas en modo borrador');
assert.ok(!homepage.includes('Pendientes de confirmar'), 'no quedan textos de borrador pendientes en portada');
assert.equal((homepage.match(/data-catalog-filter=/g) || []).length, 9, 'portada ofrece filtro general y ocho categorías');
assert.match(homepage, /hero-product[\s\S]*img\/(?:optimized\/)?imagenDrop1\.(?:jpg|webp)/);
assert.equal((fs.readFileSync(path.join(root,'templates/index.html'),'utf8').match(/data-hero-title/g) || []).length, 1, 'el pie del carrusel no duplica el título');
assert.equal((homepage.match(/data-hero-slide(?:\s|>)/g) || []).length, 12, 'carrusel hero optimizado a 12 productos destacados');
for (const control of ['data-hero-previous','data-hero-next','data-hero-toggle','data-hero-count']) assert.ok(homepage.includes(control), `carrusel incluye control ${control}`);
assert.ok(homepage.includes('data-hero-product-id="escurridor-platos"') && homepage.includes('id="product-escurridor-platos"'), 'carrusel enlaza a la tarjeta del producto activo');
assert.equal((homepage.match(/data-category="(?:cocina|bano|limpieza|tecnologia|hogar|mascotas|bienestar|herramientas)"/g) || []).length, totalProducts, 'todas las tarjetas tienen categoría filtrable');
assert.ok(homepage.includes('data-catalog-load-more'), 'portada incluye paginación Cargar más para rendimiento en publicidad');

const mainScript = fs.readFileSync(path.join(root,'js/main.js'),'utf8');
assert.match(mainScript, /const caption = heroCarousel\.querySelector\('\.hero-product-caption'\)/, 'el carrusel limita las actualizaciones al pie del producto');
for (const field of ['data-hero-category','data-hero-title','data-hero-price-label','data-hero-price']) assert.ok(mainScript.includes(`caption?.querySelector('[${field}]')`), `el carrusel no reemplaza la diapositiva al actualizar ${field}`);
assert.match(mainScript, /card\.hidden = !show/);
assert.match(mainScript, /data-whatsapp-variant-select/);
assert.match(mainScript, /button\.target = "_blank"/, 'WhatsApp se abre en una pestaña aparte');
assert.ok(!mainScript.includes('.submit('), 'no se envían pedidos automáticamente');

const shoeCardStart = homepage.indexOf('data-product-id="dropi-1829387"');
const shoeCard = homepage.slice(shoeCardStart, homepage.indexOf('</article>', shoeCardStart));
assert.equal((shoeCard.match(/data-price-text="\$111\.000 COP"/g) || []).length, 2, 'ambos colores del zapatero usan $111.000 COP en WhatsApp');

assert.ok(homepage.includes('no crea pedidos automáticamente'), 'WhatsApp no crea pedidos automáticamente');
assert.ok(!/(horarios internos|generaci[oó]n de gu[ií]as|instrucciones log[ií]sticas|internal_note)/i.test(homepage), 'la portada no expone notas internas ni logística');
assert.ok(!sitemap.includes('set-utensilios'), 'set no agregado');
assert.ok(homepage.includes('img/logo-casa-clara-mark.png'), 'la portada integra el logo oficial de Casa Clara');
assert.ok(homepage.includes('"@type":"Organization"') && homepage.includes('"@type":"WebSite"') && homepage.includes('"@type":"ItemList"') && homepage.includes('"@type":"FAQPage"'), 'la portada incluye datos estructurados completos para Google');
assert.ok(homepage.includes('data-catalog-search') && homepage.includes('data-catalog-sort'), 'la portada incluye buscador y selector de ordenamiento');
assert.match(homepage, /js\/main\.js\?v=20261202-3/, 'la portada carga la versión actualizada del JavaScript');
assert.match(homepage, /js\/config\.js\?v=20261202-3/, 'la portada carga la versión actualizada de config.js');
assert.match(homepage, /js\/cart\.js\?v=20261202-3/, 'la portada carga el módulo de carrito y checkout');
assert.ok(homepage.includes('id="cart-drawer"') && homepage.includes('data-add-to-cart'), 'la portada incluye el carrito deslizable y botones para agregar');
assert.ok(homepage.includes('data-offers-slider') && homepage.includes('class="spaces-grid"'), 'la portada incluye el carrusel de ofertas destacadas y explorador de espacios');

const gridCss = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8');
const draftCss = fs.readFileSync(path.join(root, 'css/draft-catalog.css'), 'utf8');
assert.match(draftCss, /\.catalog-card\[hidden\]\{display:none!important\}/, 'los filtros ocultan visualmente las tarjetas fuera de la categoría');
assert.match(gridCss, /catalog-grid\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)\}/);
assert.match(gridCss, /@media\(max-width:980px\)\{\.catalog-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}\}/);
assert.match(gridCss, /@media\(max-width:760px\)\{\.catalog-grid\{grid-template-columns:1fr\}\}/);

const outputsA = buildOutputs(root), outputsB = buildOutputs(root);
assert.deepEqual([...outputsA], [...outputsB], 'dos generaciones producen exactamente las mismas salidas');
assert.equal([...outputsA.keys()].length, totalProducts + 2, `el generador gestiona portada, ${totalProducts} fichas y sitemap`);

// Prueba aislada de flujo automático de filas y seguridad de escritura
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'casa-clara-grid-'));
try {
  fs.mkdirSync(path.join(temp, 'catalog'), { recursive: true });
  fs.mkdirSync(path.join(temp, 'templates'), { recursive: true });
  fs.mkdirSync(path.join(temp, 'productos'), { recursive: true });
  fs.writeFileSync(path.join(temp, 'templates/index.html'), '<html><div class="catalog-grid">{{PRODUCT_CARDS}}</div></html>');
  fs.writeFileSync(path.join(temp, 'templates/product.html'), '<html>{{SEO_TITLE}} {{NAME}} {{PRICE}} {{WHATSAPP_NAME}} {{SEO_DESCRIPTION}} {{CANONICAL}} {{CATEGORY}} {{GALLERY_CLASS}} {{GALLERY_ATTRIBUTES}} {{GALLERY_CONTENT}} {{DESCRIPTION_BLOCK}} {{FEATURES_BLOCK}} {{NOTICES_BLOCK}} {{VARIANTS_BLOCK}} {{SOCIAL_IMAGE}} {{TWITTER_CARD}} {{TWITTER_IMAGE}} {{VARIANT_ATTRIBUTE}}</html>');
  fs.writeFileSync(path.join(temp, 'catalog/products.json'), JSON.stringify({products:published.slice(0,4).map((p) => ({...p, images:[]}))}));
  assert.equal((buildOutputs(temp).get('index.html').match(/class="catalog-card"/g)||[]).length,4,'producto 4 pasa a una nueva fila automática');
  const four = buildOutputs(temp); writeOutputs(four,temp);
  const generatedIndex = path.join(temp,'index.html');
  const firstWrite = fs.readFileSync(generatedIndex,'utf8');
  writeOutputs(four,temp);
  assert.equal(fs.readFileSync(generatedIndex,'utf8'),firstWrite,'repetir escritura no altera salidas idénticas');
  fs.writeFileSync(generatedIndex,'archivo editado sin marcador');
  assert.throws(() => writeOutputs(four,temp),/Se rechaza sobrescribir archivo no generado/,'no sobrescribe una salida sin marcador');
} finally {
  fs.rmSync(temp, { recursive:true, force:true });
}

console.log(`OK: ${totalProducts} productos publicados con imágenes locales optimizadas, precios, WhatsApp, logo, SEO completo y sitemap verificados.`);
