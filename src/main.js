import { SUPABASE_URL, SUPABASE_ANON_KEY, DEMO_MODE } from "./config.js";
let createClient = null;
if (!DEMO_MODE) ({ createClient } = await import("https://esm.sh/@supabase/supabase-js@2"));

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const VALID_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const demoAds = [
  { id: "demo-1", slug: "kit-de-interface", title: "Kit de interface Rox", price_cents: 2990, short_description: "Componentes limpos para tirar ideias do papel.", description: "Exemplo demonstrativo de anúncio. Conecte o projeto a um banco Supabase para cadastrar seus anúncios reais, editar informações e publicar páginas individuais.", image_url: null, is_published: true, created_at: "2026-11-19T15:00:00.000Z", category: "Digital", deflow_url: null },
  { id: "demo-2", slug: "pacote-de-recursos", title: "Pacote de recursos", price_cents: 4990, short_description: "Um pacote digital para acelerar seu próximo projeto.", description: "Este item existe apenas para demonstrar a aparência do catálogo. Ele não está à venda e não recebe pagamentos até a configuração de produção.", image_url: null, is_published: true, created_at: "2026-11-18T15:00:00.000Z", category: "Recursos", deflow_url: null },
  { id: "demo-3", slug: "acesso-premium", title: "Acesso premium", price_cents: 1590, short_description: "Acesso digital em uma experiência simples.", description: "Anúncio de demonstração. No painel administrativo você poderá substituir o nome, o preço, as imagens e a descrição e sincronizar o checkout da DeFlow.", image_url: null, is_published: true, created_at: "2026-11-17T15:00:00.000Z", category: "Acesso", deflow_url: null },
];

const state = {
  supabase: DEMO_MODE ? null : createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true } }),
  ads: [], user: null, profile: null, query: "", category: "Tudo", sort: "recentes", authMode: "signin", editing: null,
  deflowConfigured: false, loadingAds: false, adminTab: "ads", mobileMenuOpen: false,
  reviews: [], stock: {}, editDelivery: null, orderPoll: null,
};

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}
function safeUrl(value) {
  if (!value) return "";
  try { const url = new URL(value, window.location.origin); return ["https:", "http:"].includes(url.protocol) ? url.href : ""; }
  catch { return ""; }
}
function money(cents) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format((Number(cents) || 0) / 100);
}
function slugify(value) {
  return String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "anuncio";
}
function isAdmin() { return !!state.user && state.profile?.role === "admin"; }
function safeCheckoutUrl(value) { try { const url = new URL(value); return url.protocol === "https:" && url.hostname === "deflow.exchange" && url.pathname.startsWith("/pay/") ? url.href : ""; } catch { return ""; } }
function isConfigured() { return !!state.supabase; }
function starsMarkup(n) { const v = Math.max(0, Math.min(5, Math.round(Number(n) || 0))); return `<span class="stars" role="img" aria-label="${v} de 5 estrelas">${"★".repeat(v)}<i>${"★".repeat(5 - v)}</i></span>`; }
function fmtDate(iso) { try { return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }); } catch { return ""; } }
function fmtDateTime(iso) { try { return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); } catch { return ""; } }
function linkify(text) { return esc(text).replace(/https?:\/\/[^\s<]+/g, url => `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`); }
const ORDER_STATUS = { pending: ["Aguardando pagamento", "warn"], delivered: ["Entregue", "good"], paid_no_stock: ["Pago · sem estoque", "warn"], expired: ["Expirado", "warn"], cancelled: ["Cancelado", "warn"] };
function statusPill(status) { const [label, kind] = ORDER_STATUS[status] || [status, ""]; return `<span class="pill ${kind}">${esc(label)}</span>`; }
async function copyText(text) { try { await navigator.clipboard.writeText(text); toast("Copiado.", "success"); } catch { toast("Não foi possível copiar. Selecione o texto e copie manualmente.", "error"); } }
// Todas as chamadas ao servidor passam por POST (Edge Functions): o login do cliente vai junto automaticamente.
async function invokeFn(name, payload) {
  if (!state.supabase || !state.user) return { ok: false, configured: false, message: "Conecte sua conta." };
  const { data, error } = await state.supabase.functions.invoke(name, { body: payload });
  if (error) {
    let msg = error.message || "Falha de comunicação com o servidor.";
    try { const ctx = error.context; if (ctx?.json) { const body = await ctx.json(); msg = body.message || body.error || msg; } } catch {}
    return { ok: false, configured: null, message: msg };
  }
  return data;
}
function goAfterLogin(fallback) { let next = null; try { next = sessionStorage.getItem("roxer_after_login"); sessionStorage.removeItem("roxer_after_login"); } catch {} location.hash = next || fallback; }
function rememberAfterLogin(hash) { try { sessionStorage.setItem("roxer_after_login", hash); } catch {} }
function toast(message, type = "") {
  const region = $("#toast-region");
  const el = document.createElement("div"); el.className = `toast ${type}`; el.textContent = message; region.append(el);
  setTimeout(() => el.remove(), 4800);
}
function imageMarkup(ad, className = "ad-image") {
  const url = safeUrl(ad.image_url || "");
  if (url) return `<img class="${className}" data-ad-image src="${esc(url)}" alt="${esc(ad.title || "Imagem do anúncio")}" loading="lazy" referrerpolicy="no-referrer">`;
  return `<div class="image-placeholder"><svg viewBox="0 0 40 40" aria-hidden="true"><rect x="5" y="5" width="30" height="30" rx="8"></rect><path d="M12 27V13h8c4 0 6 2 6 5 0 2-1 4-4 4l5 5h-6l-4-4h-1v4z"></path><path d="M25 14l3-2"></path></svg></div>`;
}
function adCard(ad) {
  const title = esc(ad.title); const price = money(ad.price_cents); const slug = esc(ad.slug);
  return `<article class="ad-card" data-ad-card="${slug}">
    <a href="#/anuncio/${slug}" class="ad-image-wrap" aria-label="Ver ${title}">${imageMarkup(ad)}<span class="ad-label">Roxer pick</span><span class="ad-save" aria-hidden="true">↗</span></a>
    <div class="ad-body"><div class="ad-meta"><span>ROXER / DIGITAL</span><span><span class="status-dot"></span> ${ad.deflow_url ? "CHECKOUT ATIVO" : "DISPONÍVEL"}</span></div>
      <h3 class="ad-title"><a href="#/anuncio/${slug}">${title}</a></h3><p class="ad-description">${esc(ad.short_description || "Confira os detalhes deste anúncio.")}</p>
      <div class="ad-card-bottom"><div><span class="price-label">VALOR</span><span class="price">${esc(price)}</span></div><a class="card-view" href="#/anuncio/${slug}" aria-label="Ver anúncio ${title}">↗</a></div>
    </div></article>`;
}
function getFilteredAds() {
  let ads = state.ads.filter(a => a.is_published !== false);
  const query = state.query.trim().toLocaleLowerCase("pt-BR");
  if (query) ads = ads.filter(a => [a.title, a.short_description, a.description].some(v => String(v || "").toLocaleLowerCase("pt-BR").includes(query)));
  if (state.category !== "Tudo") ads = ads.filter(a => (a.category || "Digital") === state.category);
  if (state.sort === "menor-preco") ads.sort((a,b) => Number(a.price_cents)-Number(b.price_cents));
  else if (state.sort === "maior-preco") ads.sort((a,b) => Number(b.price_cents)-Number(a.price_cents));
  else ads.sort((a,b) => new Date(b.created_at || 0)-new Date(a.created_at || 0));
  return ads;
}
function shellHome() {
  const all = state.ads.filter(a => a.is_published !== false);
  const categories = ["Tudo", ...new Set(all.map(a => a.category || "Digital").filter(Boolean))];
  const filtered = getFilteredAds();
  return `<div class="container">${recentReviewsStrip()}
    <section class="hero"><div class="hero-grid"><div>
      <span class="eyebrow">Seu próximo achado começa aqui</span>
      <h1>Menos procura.<br><em>Mais Roxer.</em></h1>
      <p class="hero-copy">Um lugar direto ao ponto para descobrir anúncios, comparar opções e encontrar aquilo que faz sentido para você. Sem ruído. Só o que importa.</p>
      <div class="hero-cta"><a class="button button-yellow" href="#/" id="explore-cta">Explorar anúncios <span>↘</span></a><a class="text-cta" href="#/admin">Vender no Roxer <span>↗</span></a></div>
      <div class="hero-stats"><div class="stat"><strong>${String(all.length).padStart(2,"0")}</strong><span>anúncios publicados</span></div><div class="stat"><strong>01</strong><span>página por anúncio</span></div><div class="stat"><strong>PIX</strong><span>via checkout DeFlow*</span></div></div>
    </div><div class="hero-visual"><div class="visual-grain"></div><div class="visual-top"><span class="mini-badge">ROXER / MARKETPLACE</span><span class="mini-badge">v1.0</span></div><div class="visual-ring"></div><div class="visual-orbit"></div><div class="visual-core">R.</div><div class="visual-bottom"><div><strong>Escolha com intenção.</strong><span>Uma experiência criada para ser rápida.</span></div><span class="visual-arrow">↗</span></div></div></div></section>
    <div class="ticker"><div class="ticker-inner"><span class="ticker-item"><b>01</b> Catálogo claro</span><span class="ticker-item"><b>02</b> Página individual</span><span class="ticker-item"><b>03</b> Checkout externo seguro</span><span class="ticker-item"><b>04</b> Gestão administrativa protegida</span></div></div>
    <section class="catalog-section" id="catalogo"><div class="section-heading"><div><span class="eyebrow">Catálogo</span><h2>Anúncios em destaque<span class="brand-period">.</span></h2><p>Abra um anúncio para ver informações, preço e opções de compra.</p></div><span class="results-count">${filtered.length} RESULTADO${filtered.length === 1 ? "" : "S"}</span></div>
      ${DEMO_MODE ? `<div class="demo-banner">Modo de demonstração: os itens abaixo são exemplos. Configure o Supabase para publicar e administrar anúncios reais.</div>` : ""}
      <div class="filter-row">${categories.map(c => `<button class="filter-chip ${state.category===c?"active":""}" data-category="${esc(c)}">${esc(c)}</button>`).join("")}<select id="sort-select" class="sort-select" aria-label="Ordenar anúncios"><option value="recentes" ${state.sort==="recentes"?"selected":""}>Mais recentes</option><option value="menor-preco" ${state.sort==="menor-preco"?"selected":""}>Menor preço</option><option value="maior-preco" ${state.sort==="maior-preco"?"selected":""}>Maior preço</option></select></div>
      <div class="ad-grid">${filtered.length ? filtered.map(adCard).join("") : `<div class="empty-state"><strong>Nenhum anúncio encontrado.</strong><p>Tente outro termo ou limpe os filtros.</p><button class="button button-dark" id="clear-search">Limpar busca</button></div>`}</div>
    </section>
    <section class="feature-band"><article class="feature-card"><div class="feature-icon">⌁</div><h3>Feito para achar rápido</h3><p>Busca direta, cards consistentes e uma página própria para cada anúncio. Nome, imagens, descrição e valor são gerenciados no painel.</p></article><article class="feature-card"><div class="feature-icon">♢</div><h3>Segurança não é detalhe</h3><p>As chaves de pagamento ficam no servidor, as permissões administrativas são verificadas no banco e o checkout é processado pelo provedor.</p></article></section>
  </div>`;
}
function renderHome() {
  $("#app").innerHTML = shellHome();
  const search = $("#search-input"); if (search && search.value !== state.query) search.value = state.query;
  $$('[data-category]').forEach(btn => btn.addEventListener("click", () => { state.category = btn.dataset.category; renderHome(); }));
  $("#sort-select")?.addEventListener("change", e => { state.sort = e.target.value; renderHome(); });
  $("#explore-cta")?.addEventListener("click", e => { e.preventDefault(); $("#catalogo")?.scrollIntoView({ behavior: "smooth" }); });
  $("#clear-search")?.addEventListener("click", () => { state.query = ""; state.category = "Tudo"; $("#search-input").value = ""; renderHome(); });
}
function findAd(slug) { return state.ads.find(a => a.slug === slug); }
function findAdById(id) { return state.ads.find(a => String(a.id) === String(id)); }
async function loadReviews() {
  if (!state.supabase) { state.reviews = []; return; }
  const { data } = await state.supabase.from("reviews").select("id,ad_id,rating,comment,author_name,created_at").order("created_at", { ascending: false }).limit(200);
  state.reviews = data || [];
}
async function loadStock() {
  if (!state.supabase) { state.stock = {}; return; }
  const { data } = await state.supabase.rpc("roxer_stock_counts");
  state.stock = Object.fromEntries((data || []).map(r => [r.ad_id, r.available]));
}
function reviewCard(r, ad) {
  const where = ad ? ` · <a href="#/anuncio/${esc(ad.slug)}">${esc(ad.title)}</a>` : "";
  return `<article class="review-card"><div class="review-top">${starsMarkup(r.rating)}<time datetime="${esc(r.created_at)}">${esc(fmtDate(r.created_at))}</time></div>${r.comment ? `<p>${esc(r.comment)}</p>` : ""}<div class="review-by"><strong>${esc(r.author_name || "Cliente")}</strong>${where}</div></article>`;
}
function recentReviewsStrip() {
  const items = state.reviews.map(r => ({ r, ad: findAdById(r.ad_id) })).filter(x => x.ad && x.ad.is_published !== false).slice(0, 8);
  if (!items.length) return "";
  return `<section class="recent-reviews"><div class="section-heading"><div><span class="eyebrow">Quem comprou, aprovou</span><h2>Avaliações recentes<span class="brand-period">.</span></h2></div><span class="results-count">${state.reviews.length} AVALIAÇ${state.reviews.length === 1 ? "ÃO" : "ÕES"}</span></div><div class="review-strip">${items.map(({ r, ad }) => reviewCard(r, ad)).join("")}</div></section>`;
}
function renderProduct(slug) {
  const ad = findAd(slug);
  if (!ad || ad.is_published === false) { renderNotFound(); return; }
  const img = safeUrl(ad.image_url || "");
  const reviews = state.reviews.filter(r => r.ad_id === ad.id);
  const average = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;
  const isStock = ad.delivery_type === "stock";
  const available = state.stock[ad.id] ?? 0;
  const soldOut = isStock && available <= 0;
  const deliveryInfo = { text: "Entrega por texto (instruções, código ou senha) logo após o pagamento.", link: "Entrega com texto e link de download/acesso logo após o pagamento.", stock: "Entrega automática de um item único: cada compra recebe um item diferente." }[ad.delivery_type] || "";
  $("#app").innerHTML = `<div class="page-shell"><a class="back-link" href="#/">← Voltar ao catálogo</a><div class="product-layout"><div class="product-gallery">${img ? `<img data-product-image src="${esc(img)}" alt="${esc(ad.title)}" referrerpolicy="no-referrer">` : `<div class="image-placeholder"><svg viewBox="0 0 40 40"><rect x="5" y="5" width="30" height="30" rx="8"></rect><path d="M12 27V13h8c4 0 6 2 6 5 0 2-1 4-4 4l5 5h-6l-4-4h-1v4z"></path></svg></div>`}</div><div class="product-info"><span class="eyebrow">Anúncio Roxer / ${esc(ad.category || "Digital")}</span><h1>${esc(ad.title)}</h1>
    ${reviews.length ? `<a class="rating-line" href="#/anuncio/${esc(ad.slug)}" id="goto-reviews">${starsMarkup(average)} <strong>${esc(average.toFixed(1).replace(".", ","))}</strong> <span>(${reviews.length} avaliaç${reviews.length === 1 ? "ão" : "ões"})</span></a>` : `<span class="rating-line muted">Ainda sem avaliações</span>`}
    <p class="ad-description">${esc(ad.short_description || "")}</p><div class="product-price"><small>PREÇO DO ANÚNCIO</small>${esc(money(ad.price_cents))}</div>
    <div class="purchase-row">${soldOut ? `<button class="button button-yellow" disabled>Esgotado</button>` : `<button class="button button-yellow" id="buy-button">${state.user ? "Comprar com PIX" : "Entrar para comprar"} <span>↗</span></button>`}<a class="button button-dark" href="#catalogo" id="back-catalog">Continuar explorando</a></div>
    ${isStock ? `<div class="pill ${soldOut ? "warn" : "good"}"><span class="status-dot"></span>${soldOut ? "Esgotado no momento" : `${available} disponíve${available === 1 ? "l" : "is"}`}</div>` : ""}
    <p class="fine-print">O pagamento é concluído na página do provedor. Depois de pagar, volte aqui: seu produto aparece na página do pedido e em Minha conta. Nunca compartilhe senhas ou códigos de verificação.</p>
    <div class="long-description">${esc(ad.description || "Sem descrição adicional.")}</div><div class="pill good"><span class="status-dot"></span>${esc(deliveryInfo)}</div></div></div>
    <section class="reviews-section" id="avaliacoes"><h2>Avaliações${reviews.length ? ` <small>${reviews.length}</small>` : ""}</h2>${reviews.length ? `<div class="review-list">${reviews.slice(0, 30).map(r => reviewCard(r)).join("")}</div>` : `<p class="panel-subtitle">Ainda ninguém avaliou. Quem comprar pode deixar a primeira avaliação.</p>`}</section></div>`;
  $("#back-catalog")?.addEventListener("click", e => { e.preventDefault(); location.hash = "#/"; setTimeout(() => $("#catalogo")?.scrollIntoView({ behavior: "smooth" }), 30); });
  $("#buy-button")?.addEventListener("click", () => startCheckout(ad));
}
async function startCheckout(ad) {
  if (!isConfigured()) { renderAuth(); return; }
  if (!state.user) { rememberAfterLogin(`#/anuncio/${ad.slug}`); state.authMode = "signin"; location.hash = "#/login"; return; }
  const btn = $("#buy-button"); const old = btn.innerHTML; btn.disabled = true; btn.textContent = "Criando seu pedido...";
  try {
    const result = await invokeFn("roxer-checkout", { adId: ad.id });
    if (!result?.ok) {
      toast(result?.message || "Não foi possível iniciar a compra.", "error");
      if (result?.code === "sold_out") { await loadStock(); renderRoute(); }
      return;
    }
    location.hash = `#/pedido/${result.orderId}`;
  } finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = old; } }
}
function clearOrderPoll() { if (state.orderPoll) { clearInterval(state.orderPoll); state.orderPoll = null; } }
function reviewFormMarkup(order) {
  return `<form class="review-form" data-review-form data-order="${esc(order.id)}" data-ad="${esc(order.ad_id || "")}"><span class="eyebrow">Avalie sua compra</span><div class="star-input" role="group" aria-label="Nota de 1 a 5">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="star-btn" data-star="${n}" aria-label="${n} estrela${n > 1 ? "s" : ""}">★</button>`).join("")}</div><textarea maxlength="500" placeholder="Conte como foi (opcional)"></textarea><div class="form-actions"><button class="button button-yellow" type="submit">Enviar avaliação ↗</button></div></form>`;
}
function bindReviewForms(onDone) {
  $$("[data-review-form]").forEach(form => {
    const stars = $$(".star-btn", form);
    const paint = n => stars.forEach(s => s.classList.toggle("on", Number(s.dataset.star) <= n));
    stars.forEach(s => s.addEventListener("click", () => { form.dataset.rating = s.dataset.star; paint(Number(s.dataset.star)); }));
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const rating = Number(form.dataset.rating || 0);
      if (!rating) return toast("Escolha de 1 a 5 estrelas.", "error");
      if (!form.dataset.ad) return toast("O anúncio desta compra não existe mais.", "error");
      const btn = $("button[type=submit]", form); btn.disabled = true;
      const { error } = await state.supabase.from("reviews").insert({ ad_id: form.dataset.ad, order_id: form.dataset.order, rating, comment: $("textarea", form).value.trim().slice(0, 500) });
      if (error) { btn.disabled = false; return toast(/duplicate|unique/i.test(error.message) ? "Você já avaliou esta compra." : friendlyError(error), "error"); }
      toast("Obrigado pela avaliação!", "success");
      await loadReviews(); await onDone();
    });
  });
}
function orderMarkup(order, review) {
  const shortId = order.id.slice(0, 8).toUpperCase();
  const thumb = safeUrl(order.ad_image_url || "");
  const head = `<span class="eyebrow">Pedido #${esc(shortId)}</span>`;
  const item = `<div class="order-item">${thumb ? `<img data-ad-image src="${esc(thumb)}" alt="" referrerpolicy="no-referrer">` : `<div class="admin-thumb-placeholder">R.</div>`}<div><strong>${esc(order.ad_title)}</strong><span>${esc(money(order.price_cents))} · ${esc(fmtDateTime(order.created_at))}</span></div>${statusPill(order.status)}</div>`;
  const back = `<div class="form-actions"><a class="button button-dark" href="#/conta">Minhas compras</a><a class="button button-ghost" href="#/">Voltar ao catálogo</a></div>`;
  if (order.status === "pending") {
    const url = safeCheckoutUrl(order.checkout_url || "");
    return `<div class="page-shell"><div class="order-card">${head}<h1>Aguardando pagamento<span class="brand-period">.</span></h1>${item}<ol class="order-steps"><li><b>1</b> Pague com PIX na página do provedor</li><li><b>2</b> A confirmação chega aqui sozinha</li><li><b>3</b> Seu produto aparece nesta página</li></ol>${url ? `<a class="button button-yellow" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Abrir pagamento PIX <span>↗</span></a>` : `<div class="alert">Link de pagamento indisponível. Volte ao anúncio e tente de novo.</div>`}<div class="poll-status"><span class="status-dot"></span> Verificando o pagamento automaticamente. Pode deixar esta página aberta.</div><div class="form-actions"><button class="button button-ghost" id="order-refresh">Já paguei, atualizar</button></div></div></div>`;
  }
  if (order.status === "delivered") {
    const linkUrl = safeUrl(order.delivered_link || "");
    const text = order.delivered_text ? `<div class="delivery-box"><div class="delivery-label">SEU PRODUTO</div><div class="delivery-text">${linkify(order.delivered_text)}</div><button class="small-button" data-copy="text">Copiar texto</button></div>` : "";
    const link = linkUrl ? `<div class="delivery-box"><div class="delivery-label">LINK DE ACESSO / DOWNLOAD</div><a class="button button-yellow" href="${esc(linkUrl)}" target="_blank" rel="noopener noreferrer">Abrir link <span>↗</span></a><button class="small-button" data-copy="link">Copiar link</button></div>` : "";
    const empty = !text && !link ? `<div class="alert">Pagamento confirmado. O vendedor vai enviar os detalhes por contato.</div>` : "";
    const reviewBlock = review ? `<div class="review-done"><span class="eyebrow">Sua avaliação</span>${starsMarkup(review.rating)}${review.comment ? `<p>${esc(review.comment)}</p>` : ""}</div>` : reviewFormMarkup(order);
    return `<div class="page-shell"><div class="order-card">${head}<h1>Pagamento confirmado<span class="brand-period">.</span></h1>${item}${text}${link}${empty}<div class="alert success">Guarde estas informações. Elas também ficam salvas em Minha conta.</div>${reviewBlock}${back}</div></div>`;
  }
  if (order.status === "paid_no_stock") {
    return `<div class="page-shell"><div class="order-card">${head}<h1>Pagamento recebido<span class="brand-period">.</span></h1>${item}<div class="alert">O estoque deste produto acabou antes da entrega. O vendedor vai resolver com você (reposição ou reembolso). Guarde o número do pedido: <strong>#${esc(shortId)}</strong>.</div><div class="form-actions"><button class="button button-ghost" id="order-refresh">Atualizar</button></div>${back}</div></div>`;
  }
  if (order.status === "expired") {
    const ad = findAdById(order.ad_id);
    return `<div class="page-shell"><div class="order-card">${head}<h1>Pedido expirado<span class="brand-period">.</span></h1>${item}<div class="alert">O tempo para pagar acabou. Se você já pagou, aguarde alguns minutos e toque em atualizar: um pagamento tardio também é confirmado. Se não pagou, faça um novo pedido.</div><div class="form-actions"><button class="button button-ghost" id="order-refresh">Atualizar</button>${ad ? `<a class="button button-yellow" href="#/anuncio/${esc(ad.slug)}">Fazer novo pedido ↗</a>` : ""}</div>${back}</div></div>`;
  }
  return `<div class="page-shell"><div class="order-card">${head}<h1>Pedido cancelado<span class="brand-period">.</span></h1>${item}${back}</div></div>`;
}
async function renderOrder(id) {
  if (!isConfigured()) { renderAuth(); return; }
  if (!state.user) { rememberAfterLogin(`#/pedido/${id}`); state.authMode = "signin"; renderAuth("Entre na conta que fez a compra para ver este pedido."); return; }
  $("#app").innerHTML = `<div class="page-shell"><div class="order-card"><div class="loading-state" style="height:160px"><div class="spinner"></div><span>Carregando pedido...</span></div></div></div>`;
  let lastKey = "";
  const draw = async (silent) => {
    const { data: order, error } = await state.supabase.from("orders").select("id,ad_id,ad_title,ad_image_url,price_cents,status,checkout_url,delivered_text,delivered_link,created_at").eq("id", id).maybeSingle();
    if (!$(".order-card")) return;
    if (error || !order) { clearOrderPoll(); $("#app").innerHTML = `<div class="page-shell not-found"><span class="eyebrow">404 / não encontrado</span><h1>Pedido não encontrado.</h1><p>Confira se você está logado na mesma conta que fez a compra.</p><a class="button button-yellow" href="#/conta">Minhas compras ↗</a></div>`; return; }
    let review = null;
    if (order.status === "delivered") { const r = await state.supabase.from("reviews").select("id,rating,comment").eq("order_id", order.id).maybeSingle(); review = r.data || null; }
    if (!$(".order-card")) return;
    const key = `${order.status}|${review?.id || ""}`;
    if (!(silent && key === lastKey)) {
      lastKey = key;
      $("#app").innerHTML = orderMarkup(order, review);
      $$("[data-copy]").forEach(b => b.addEventListener("click", () => copyText(b.dataset.copy === "text" ? order.delivered_text : order.delivered_link)));
      $("#order-refresh")?.addEventListener("click", async e => { e.currentTarget.disabled = true; await draw(false); });
      bindReviewForms(() => draw(false));
      if (order.status === "delivered" && silent) toast("Pagamento confirmado! Seu produto chegou.", "success");
    }
    if (order.status === "pending") { if (!state.orderPoll) state.orderPoll = setInterval(() => draw(true), 5000); }
    else clearOrderPoll();
  };
  await draw(false);
}
function renderNotFound() { $("#app").innerHTML = `<div class="page-shell not-found"><span class="eyebrow">404 / não encontrado</span><h1>Esse anúncio não existe.</h1><p>Ele pode ter sido removido ou ainda não foi publicado.</p><a class="button button-yellow" href="#/">Voltar para o Roxer ↗</a></div>`; }
function renderAuth(message = "Entre na sua conta para continuar.") {
  if (!isConfigured()) { $("#app").innerHTML = `<div class="page-shell"><div class="auth-wrap"><div class="auth-card"><span class="eyebrow">Conta Roxer</span><h1>Conecte o Supabase.</h1><p>Configure as credenciais públicas em <code>src/config.js</code> para habilitar cadastro, login por e-mail e Google.</p><div class="alert">Não coloque a chave secreta da DeFlow ou a chave service-role do Supabase no frontend.</div><a class="button button-yellow" href="#/">Voltar para o catálogo</a></div></div></div>`; return; }
  $("#app").innerHTML = `<div class="page-shell"><div class="auth-wrap"><div class="auth-card"><span class="eyebrow">Conta Roxer</span><h1>${state.authMode === "signup" ? "Crie sua conta." : state.authMode === "reset" ? "Recuperar acesso." : state.authMode === "new-password" ? "Crie uma nova senha." : "Bem-vindo de volta."}</h1><p>${esc(message)}</p><form id="auth-form" class="auth-form">${state.authMode === "new-password" ? "" : `<div class="field"><label for="auth-email">E-MAIL</label><input id="auth-email" type="email" autocomplete="email" required maxlength="254" placeholder="voce@exemplo.com"></div>`}${state.authMode === "reset" ? "" : `<div class="field"><label for="auth-password">${state.authMode === "new-password" ? "NOVA SENHA" : "SENHA"}</label><input id="auth-password" type="password" autocomplete="${state.authMode === "signup" || state.authMode === "new-password" ? "new-password" : "current-password"}" required minlength="8" maxlength="128" placeholder="Mínimo de 8 caracteres"></div>`}<button class="button button-yellow" type="submit" id="auth-submit">${state.authMode === "signup" ? "Criar conta" : state.authMode === "reset" ? "Enviar link de recuperação" : state.authMode === "new-password" ? "Salvar nova senha" : "Entrar com e-mail"} <span>↗</span></button></form>${state.authMode === "reset" || state.authMode === "new-password" ? `<p class="auth-toggle"><button id="auth-back">Voltar ao login</button></p>` : `<p class="auth-toggle">${state.authMode === "signup" ? "Já tem conta?" : "Ainda não tem conta?"} <button id="auth-toggle">${state.authMode === "signup" ? "Entrar" : "Criar conta"}</button><br><br><button id="auth-reset" class="text-button">Esqueci minha senha</button></p>`}<p class="fine-print">Ao continuar, você concorda com os <a href="#/termos">termos de uso</a> e a <a href="#/privacidade">política de privacidade</a>.</p></div></div></div>`;
  $("#auth-form")?.addEventListener("submit", submitAuth);
  $("#auth-toggle")?.addEventListener("click", () => { state.authMode = state.authMode === "signup" ? "signin" : "signup"; renderAuth(state.authMode === "signup" ? "Crie uma conta com seu e-mail e senha." : "Entre na sua conta para continuar."); });
  $("#auth-reset")?.addEventListener("click", () => { state.authMode = "reset"; renderAuth("Vamos enviar um link de recuperação ao e-mail informado."); });
  $("#auth-back")?.addEventListener("click", () => { state.authMode = "signin"; renderAuth(); });
}
async function submitAuth(event) {
  event.preventDefault(); const button = $("#auth-submit"); const email = $("#auth-email")?.value.trim() || ""; const pass = $("#auth-password")?.value;
  button.disabled = true; const oldText = button.textContent; button.textContent = "Processando...";
  try {
    let result;
    if (state.authMode === "signup") result = await state.supabase.auth.signUp({ email, password: pass, options: { emailRedirectTo: window.location.origin + window.location.pathname } });
    else if (state.authMode === "reset") result = await state.supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname });
    else if (state.authMode === "new-password") result = await state.supabase.auth.updateUser({ password: pass });
    else result = await state.supabase.auth.signInWithPassword({ email, password: pass });
    if (result.error) throw result.error;
    if (state.authMode === "signup") { toast("Conta criada. Confira seu e-mail se a confirmação estiver habilitada.", "success"); state.authMode = "signin"; renderAuth("Conta criada. Se o projeto exigir confirmação de e-mail, confirme antes de entrar."); }
    else if (state.authMode === "reset") { toast("Se esse e-mail estiver cadastrado, você receberá instruções.", "success"); state.authMode = "signin"; renderAuth("Confira sua caixa de entrada e a pasta de spam."); }
    else if (state.authMode === "new-password") { toast("Senha atualizada. Entre novamente com a nova senha.", "success"); state.authMode = "signin"; location.hash = "#/login"; renderAuth("Senha atualizada. Entre com sua nova senha."); }
    else { state.user = result.data.user; await loadProfile(); goAfterLogin("#/conta"); }
  } catch (err) { toast(friendlyError(err), "error"); }
  finally { if (button.isConnected) { button.disabled = false; button.textContent = oldText; } }
}
async function loadProfile() {
  state.profile = null;
  if (!state.supabase || !state.user) return;
  const { data, error } = await state.supabase.from("profiles").select("id,email,display_name,avatar_url,role").eq("id", state.user.id).maybeSingle();
  if (!error) state.profile = data;
}
async function renderAccount() {
  if (!state.user) { state.authMode = "signin"; renderAuth(); return; }
  $("#app").innerHTML = `<div class="page-shell"><div class="auth-wrap"><div class="auth-card"><span class="eyebrow">Sua conta</span><h1>Você está conectado.</h1><p>Gerencie sua sessão Roxer e confira suas compras.</p><div class="field"><label>E-MAIL</label><input readonly value="${esc(state.user.email || "")}"></div><div class="field" style="margin-top:14px"><label>ACESSO</label><input readonly value="${isAdmin() ? "Administrador" : "Usuário"}"></div>${DEMO_MODE ? `<div class="alert">Modo de demonstração: autenticação real ainda não foi configurada.</div>` : ""}<div class="form-actions"><a href="#/" class="button button-dark">Voltar ao catálogo</a>${isAdmin() ? `<a href="#/admin" class="button button-yellow">Abrir painel ↗</a>` : ""}<button id="sign-out" class="button button-ghost">Sair da conta</button></div></div></div>
    <section class="orders-section"><div class="section-heading"><div><span class="eyebrow">Histórico</span><h2>Minhas compras<span class="brand-period">.</span></h2></div></div><div id="order-history"><div class="loading-state" style="height:120px"><div class="spinner"></div><span>Carregando compras...</span></div></div></section></div>`;
  $("#sign-out")?.addEventListener("click", async () => { const { error } = await state.supabase.auth.signOut(); if (error) toast(error.message, "error"); else { state.user = null; state.profile = null; toast("Sessão encerrada.", "success"); location.hash = "#/"; } });
  if (!isConfigured()) { const t = $("#order-history"); if (t) t.innerHTML = `<div class="empty-state"><strong>Sem compras no modo de demonstração.</strong></div>`; return; }
  const [ordersRes, mineRes] = await Promise.all([
    state.supabase.from("orders").select("id,ad_id,ad_title,ad_image_url,price_cents,status,created_at").neq("status", "cancelled").order("created_at", { ascending: false }).limit(50),
    state.supabase.from("reviews").select("order_id,rating").eq("user_id", state.user.id)]);
  const target = $("#order-history"); if (!target) return;
  const orders = ordersRes.data || []; const rated = new Map((mineRes.data || []).map(r => [r.order_id, r.rating]));
  if (ordersRes.error) { target.innerHTML = `<div class="alert error">${esc(friendlyError(ordersRes.error))}</div>`; return; }
  if (!orders.length) { target.innerHTML = `<div class="empty-state"><strong>Você ainda não comprou nada.</strong><p>Quando comprar, o pedido e o produto ficam salvos aqui.</p><a class="button button-yellow" href="#/">Ver anúncios ↗</a></div>`; return; }
  target.innerHTML = `<div class="order-list">${orders.map(o => {
    const thumb = safeUrl(o.ad_image_url || "");
    const action = o.status === "delivered" ? (rated.has(o.id) ? "Ver produto" : "Ver e avaliar ★") : o.status === "pending" ? "Pagar / acompanhar" : "Detalhes";
    return `<div class="order-row">${thumb ? `<img data-ad-image src="${esc(thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<div class="admin-thumb-placeholder">R.</div>`}<div class="grow"><strong>${esc(o.ad_title)}</strong><span>${esc(money(o.price_cents))} · ${esc(fmtDate(o.created_at))} · #${esc(o.id.slice(0, 8).toUpperCase())}</span>${rated.has(o.id) ? starsMarkup(rated.get(o.id)) : ""}</div>${statusPill(o.status)}<a class="small-button" href="#/pedido/${esc(o.id)}">${action}</a></div>`;
  }).join("")}</div>`;
}
function renderAdminLogin() {
  $("#app").innerHTML = `<div class="page-shell"><div class="admin-heading"><div><span class="eyebrow">Acesso restrito</span><h1>Painel administrativo<span class="brand-period">.</span></h1><p>O painel exige uma conta autenticada e função de administrador validada no banco de dados.</p></div><span class="pill"><span class="status-dot"></span> AUTORIZAÇÃO NO SERVIDOR</span></div>${!isConfigured() ? `<div class="alert">Configure o Supabase para liberar o login. Não existe senha mestra embutida neste site.</div><a href="#/" class="button button-yellow">Voltar ao Roxer</a>` : !state.user ? `<div class="auth-card" style="max-width:530px"><h2>Autentique-se para continuar</h2><p class="panel-subtitle">Somente contas autorizadas no banco podem administrar anúncios ou configurar pagamentos.</p><button class="button button-yellow" id="admin-login">Entrar / criar conta ↗</button></div>` : `<div class="auth-card" style="max-width:530px"><h2>Acesso negado</h2><p class="panel-subtitle">Esta conta não tem papel de administrador. O link da página não concede privilégios.</p><span class="pill warn">USUÁRIO SEM PERMISSÃO</span><div class="form-actions"><a href="#/" class="button button-dark">Voltar ao catálogo</a><button id="sign-out" class="button button-ghost">Sair da conta</button></div></div>`}</div>`;
  $("#admin-login")?.addEventListener("click", () => { state.authMode = "signin"; location.hash = "#/login"; });
  $("#sign-out")?.addEventListener("click", async () => { const { error } = await state.supabase.auth.signOut(); if (error) toast(error.message, "error"); else { state.user = null; state.profile = null; location.hash = "#/"; } });
}
function adminNav(active) {
  const item = (tab, label) => `<button class="${active === tab ? "active" : ""}" data-admin-tab="${tab}">${label}</button>`;
  return `<div class="admin-nav">${item("ads", "▦ &nbsp; Anúncios")}${item("orders", "◇ &nbsp; Pedidos")}${item("reviews", "★ &nbsp; Avaliações")}${item("security", "◈ &nbsp; Segurança / checkout")}<button id="admin-view-site">↗ &nbsp; Ver site público</button></div>`;
}
function adminShell(active, eyebrow, title, subtitle, content) {
  return `<div class="page-shell"><div class="admin-heading"><div><span class="eyebrow">${eyebrow}</span><h1>${title}<span class="brand-period">.</span></h1><p>${subtitle}</p></div><span class="pill good"><span class="status-dot"></span> AUTENTICADO COMO ADMIN</span></div><div class="admin-layout"><aside class="admin-side"><div class="side-title">Workspace</div>${adminNav(active)}</aside><div class="admin-main">${content}</div></div></div>`;
}
function bindAdminShell() {
  $$('[data-admin-tab]').forEach(btn => btn.addEventListener("click", () => { state.adminTab = btn.dataset.adminTab; renderAdmin(); }));
  $("#admin-view-site")?.addEventListener("click", () => location.hash = "#/");
}
async function loadDelivery(adId) {
  const [d, s] = await Promise.all([
    state.supabase.from("ad_delivery").select("text_content,link_url").eq("ad_id", adId).maybeSingle(),
    state.supabase.from("ad_stock_items").select("id,content,link_url,status,created_at").eq("ad_id", adId).order("created_at", { ascending: true }).limit(2000)]);
  return { text: d.data?.text_content || "", link: d.data?.link_url || "", items: s.data || [] };
}
function stockSummaryMarkup() {
  const d = state.editDelivery;
  if (!state.editing || !d) return `<span class="hint">Salve o anúncio primeiro. Depois você vê aqui quantos itens existem.</span>`;
  const items = d.items || []; const avail = items.filter(i => i.status === "available"); const sold = items.length - avail.length;
  return `<div class="stock-summary"><span class="pill ${avail.length ? "good" : "warn"}">${avail.length} disponíve${avail.length === 1 ? "l" : "is"}</span><span class="pill">${sold} vendido${sold === 1 ? "" : "s"}</span></div>${avail.length ? `<details class="stock-list"><summary>Ver itens disponíveis (${avail.length})</summary>${avail.slice(0, 200).map(i => `<div class="stock-row"><code>${esc(i.content.slice(0, 80))}${i.content.length > 80 ? "…" : ""}${i.link_url ? " ‖ link" : ""}</code><button type="button" class="small-button danger" data-del-stock="${esc(i.id)}">Remover</button></div>`).join("")}</details>` : ""}`;
}
function updateDeliveryFields() {
  const type = $("#ad-delivery-type")?.value || "text";
  $$("[data-delivery]").forEach(el => { el.hidden = !el.dataset.delivery.split(" ").includes(type); });
  const hint = { text: "O cliente recebe o mesmo texto depois de pagar (instruções, código, senha).", link: "O cliente recebe o texto e um botão com o link de download/acesso.", stock: "Cada compra recebe UM item diferente do estoque. Quando acabar, o anúncio mostra “Esgotado”." }[type];
  const h = $("#delivery-hint"); if (h) h.textContent = hint || "";
}
function renderAdmin() {
  if (!isConfigured() || !state.user || !state.profile || !isAdmin()) { renderAdminLogin(); return; }
  if (state.adminTab === "security") { renderAdminSecurity(); return; }
  if (state.adminTab === "orders") { renderAdminOrders(); return; }
  if (state.adminTab === "reviews") { renderAdminReviews(); return; }
  const visibleAds = state.ads.slice().sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  const a = state.editing || { title: "", price_cents: "", short_description: "", description: "", image_url: "", is_published: true, category: "Digital", delivery_type: "text" };
  const dl = state.editing ? (state.editDelivery || {}) : {};
  const type = a.delivery_type || "text";
  const form = `<section class="admin-panel"><h2>${state.editing ? "Editar anúncio" : "Criar anúncio"}</h2><p class="panel-subtitle">A página do anúncio é criada automaticamente a partir destes campos.</p><form id="ad-form"><input type="hidden" id="ad-id" value="${esc(a.id || "")}"><div class="form-grid">
      <div class="field full"><label for="ad-title">NOME DO ANÚNCIO *</label><input id="ad-title" required minlength="3" maxlength="100" value="${esc(a.title)}" placeholder="Ex.: Spotify Premium 3 meses"></div>
      <div class="field"><label for="ad-price">VALOR EM REAIS (R$) *</label><input id="ad-price" required inputmode="decimal" type="number" min="0.01" max="1000000" step="0.01" value="${a.price_cents ? (Number(a.price_cents) / 100).toFixed(2) : ""}" placeholder="29,90"></div>
      <div class="field"><label for="ad-category">CATEGORIA</label><input id="ad-category" maxlength="35" value="${esc(a.category || "Digital")}" placeholder="Digital"></div>
      <div class="field full"><label for="ad-summary">DESCRIÇÃO CURTA *</label><input id="ad-summary" required maxlength="180" value="${esc(a.short_description || "")}" placeholder="Uma frase para o card do catálogo"></div>
      <div class="field full"><label for="ad-description">DESCRIÇÃO COMPLETA *</label><textarea id="ad-description" required maxlength="10000" placeholder="Detalhes do anúncio, o que inclui, condições...">${esc(a.description || "")}</textarea></div>
      <div class="field full"><label for="ad-image">IMAGEM DO ANÚNCIO</label><input id="ad-image" type="file" accept="image/png,image/jpeg,image/webp,image/gif"><span class="hint">JPG, PNG, WebP ou GIF; até 5 MB.</span>${a.image_url ? `<span class="hint">Imagem atual: <a href="${esc(safeUrl(a.image_url))}" target="_blank" rel="noopener noreferrer">abrir imagem ↗</a></span>` : ""}</div>
      <div class="field full delivery-head"><label for="ad-delivery-type">O QUE O CLIENTE RECEBE DEPOIS DE PAGAR *</label><select id="ad-delivery-type"><option value="text" ${type === "text" ? "selected" : ""}>Apenas texto (instruções, código, senha)</option><option value="link" ${type === "link" ? "selected" : ""}>Texto + link de download/acesso</option><option value="stock" ${type === "stock" ? "selected" : ""}>Estoque: um item único por compra</option></select><span class="hint" id="delivery-hint"></span></div>
      <div class="field full" data-delivery="text link"><label for="ad-delivery-text">TEXTO DA ENTREGA</label><textarea id="ad-delivery-text" maxlength="10000" placeholder="Ex.: Obrigado! Seu acesso: usuário ... senha ... Instruções: ...">${esc(dl.text || "")}</textarea><span class="hint">Só aparece para quem pagou. Não fica visível na página pública.</span></div>
      <div class="field full" data-delivery="link"><label for="ad-delivery-link">LINK DE DOWNLOAD / ACESSO</label><input id="ad-delivery-link" type="url" maxlength="2000" value="${esc(dl.link || "")}" placeholder="https://..."></div>
      <div class="field full" data-delivery="stock"><label for="ad-stock-lines">ADICIONAR ITENS AO ESTOQUE (um por linha)</label><textarea id="ad-stock-lines" maxlength="200000" placeholder="Um item por linha. Para texto + link na mesma linha, separe com ||&#10;Ex.: Spotify 3 meses - código ABC-123 || https://spotify.com/resgatar/ABC123"></textarea><span class="hint">Cada linha é entregue para UMA compra e nunca mais se repete. Linhas repetidas são ignoradas. Só coloque aqui itens novos: os que já estão no estoque ficam guardados.</span>${stockSummaryMarkup()}</div>
      <div class="field full"><label class="toggle-row"><input id="ad-published" type="checkbox" ${a.is_published !== false ? "checked" : ""}> Publicar anúncio no catálogo</label><span class="hint">Se desmarcado, o anúncio fica salvo no painel, mas some do catálogo público.</span></div>
    </div><div class="form-actions"><button type="button" class="button button-dark" id="cancel-edit">Limpar formulário</button><button type="submit" class="button button-yellow" id="save-ad">${state.editing ? "Salvar alterações" : "Criar anúncio"} ↗</button></div><div id="ad-form-message" aria-live="polite"></div></form></section>`;
  const list = `<section class="admin-panel" style="margin-top:18px"><div class="admin-heading"><div><h2>Anúncios cadastrados</h2><p class="panel-subtitle" style="margin:7px 0 0">${visibleAds.length} item(ns) no banco de dados</p></div></div><div class="admin-list">${visibleAds.length ? visibleAds.map(adminAdRow).join("") : `<div class="empty-state"><strong>Nenhum anúncio cadastrado.</strong><p>Crie o primeiro usando o formulário acima.</p></div>`}</div></section>`;
  $("#app").innerHTML = adminShell("ads", "Roxer / workspace", "Painel administrativo", "Gerencie anúncios, entrega automática, estoque, pedidos e avaliações.", form + list);
  bindAdminShell();
  updateDeliveryFields();
  $("#ad-delivery-type")?.addEventListener("change", updateDeliveryFields);
  $("#cancel-edit")?.addEventListener("click", () => { state.editing = null; state.editDelivery = null; renderAdmin(); });
  $("#ad-form")?.addEventListener("submit", saveAd);
  $$('[data-edit-ad]').forEach(btn => btn.addEventListener("click", async () => {
    state.editing = findAdById(btn.dataset.editAd) || null;
    state.editDelivery = state.editing ? await loadDelivery(state.editing.id) : null;
    window.scrollTo({ top: 0, behavior: "smooth" }); renderAdmin();
  }));
  $$('[data-publish-ad]').forEach(btn => btn.addEventListener("click", () => togglePublished(btn.dataset.publishAd)));
  $$('[data-delete-ad]').forEach(btn => btn.addEventListener("click", () => deleteAd(btn.dataset.deleteAd)));
  $$('[data-del-stock]').forEach(btn => btn.addEventListener("click", async () => {
    if (!confirm("Remover este item do estoque?")) return;
    const result = await invokeFn("roxer-admin", { action: "delete_stock", itemId: btn.dataset.delStock });
    if (!result?.ok) return toast(result?.message || "Não foi possível remover.", "error");
    state.editDelivery = await loadDelivery(state.editing.id); await loadStock(); toast("Item removido.", "success"); renderAdmin();
  }));
}
function adminAdRow(ad) {
  const url = safeUrl(ad.image_url || "");
  const typeLabel = { text: "ENTREGA: TEXTO", link: "ENTREGA: TEXTO + LINK", stock: "ENTREGA: ESTOQUE" }[ad.delivery_type] || "ENTREGA: TEXTO";
  const stock = ad.delivery_type === "stock" && state.stock[ad.id] !== undefined ? ` (${state.stock[ad.id]})` : "";
  return `<div class="admin-row">${url ? `<img data-ad-image src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<div class="admin-thumb-placeholder">R.</div>`}<div><h3>${esc(ad.title)}</h3><p>${esc(money(ad.price_cents))} · <span class="pill ${ad.is_published ? "good" : "warn"}">${ad.is_published ? "PUBLICADO" : "RASCUNHO"}</span> · <span class="pill good">${typeLabel}${stock}</span></p><p style="margin-top:6px">/${esc(ad.slug)}</p></div><div class="admin-row-actions"><button class="small-button" data-edit-ad="${esc(ad.id)}">Editar</button><button class="small-button" data-publish-ad="${esc(ad.id)}">${ad.is_published ? "Ocultar" : "Publicar"}</button><button class="small-button danger" data-delete-ad="${esc(ad.id)}">Excluir</button></div></div>`;
}
async function saveAd(event) {
  event.preventDefault(); if (!isAdmin()) return toast("Sessão administrativa não válida.", "error");
  const btn = $("#save-ad"); btn.disabled = true; btn.textContent = "Salvando...";
  try {
    const id = $("#ad-id").value || null; const old = id ? findAdById(id) : null;
    const amount = Math.round(Number($("#ad-price").value) * 100);
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error("Informe um valor válido maior que zero.");
    let imageUrl = old?.image_url || null; const file = $("#ad-image").files[0];
    if (file) {
      if (!VALID_IMAGE_TYPES.includes(file.type)) throw new Error("Formato não permitido. Use JPG, PNG, WebP ou GIF.");
      if (file.size > MAX_IMAGE_BYTES) throw new Error("A imagem deve ter no máximo 5 MB.");
      const ext = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" })[file.type];
      const objectPath = `${state.user.id}/${crypto.randomUUID()}.${ext}`;
      const uploaded = await state.supabase.storage.from("roxer-ads").upload(objectPath, file, { cacheControl: "3600", upsert: false, contentType: file.type });
      if (uploaded.error) throw uploaded.error;
      imageUrl = state.supabase.storage.from("roxer-ads").getPublicUrl(objectPath).data.publicUrl;
    }
    const type = $("#ad-delivery-type").value;
    const stockLines = type === "stock" ? $("#ad-stock-lines").value.split("\n").map(s => s.trim()).filter(Boolean) : [];
    const result = await invokeFn("roxer-admin", {
      action: "save_ad", id, title: $("#ad-title").value.trim(), price_cents: amount, category: $("#ad-category").value.trim(),
      short_description: $("#ad-summary").value.trim(), description: $("#ad-description").value.trim(), image_url: imageUrl,
      is_published: $("#ad-published").checked, delivery_type: type, delivery_text: $("#ad-delivery-text").value, delivery_link: $("#ad-delivery-link").value, stock_lines: stockLines,
    });
    if (!result?.ok) throw new Error(result?.message || "Não foi possível salvar o anúncio.");
    await loadAds();
    toast("Anúncio salvo." + (result.stockAdded ? ` ${result.stockAdded} item(ns) novos no estoque.` : "") + (result.stockSkipped ? ` ${result.stockSkipped} repetido(s) ignorado(s).` : ""), "success");
    state.editing = null; state.editDelivery = null; state.adminTab = "ads"; renderAdmin();
  } catch (err) { const m = $("#ad-form-message"); if (m) m.innerHTML = `<div class="alert error">${esc(friendlyError(err))}</div>`; toast(friendlyError(err), "error"); }
  finally { if (btn.isConnected) { btn.disabled = false; btn.textContent = state.editing ? "Salvar alterações ↗" : "Criar anúncio ↗"; } }
}
function orderAdminRow(o) {
  const canConfirm = ["pending", "expired", "paid_no_stock"].includes(o.status);
  return `<div class="admin-row"><div class="admin-thumb-placeholder">#</div><div><h3>${esc(o.ad_title)}</h3><p>${esc(money(o.price_cents))} · ${statusPill(o.status)} · ${esc(fmtDateTime(o.created_at))}</p><p style="margin-top:6px">${esc(o.buyer_email || "sem e-mail")} · #${esc(o.id.slice(0, 8).toUpperCase())}</p></div><div class="admin-row-actions">${canConfirm ? `<button class="small-button" data-confirm-order="${esc(o.id)}">${o.status === "paid_no_stock" ? "Entregar agora" : "Confirmar pagamento"}</button>` : ""}</div></div>`;
}
async function confirmOrder(id) {
  if (!confirm("Só continue se você viu este pagamento APROVADO no painel da DeFlow.\n\nO produto será entregue ao cliente agora. Continuar?")) return;
  const result = await invokeFn("roxer-admin", { action: "confirm_order", orderId: id });
  if (!result?.ok) return toast(result?.message || "Não foi possível confirmar.", "error");
  if (result.result === "delivered") toast("Pedido entregue.", "success");
  else if (result.result === "paid_no_stock") toast("Sem estoque: adicione itens e tente de novo.", "error");
  else toast("Pedido processado.", "success");
  await loadStock(); renderAdminOrders();
}
async function renderAdminOrders() {
  $("#app").innerHTML = adminShell("orders", "Vendas", "Pedidos", "Acompanhe pagamentos e entregas.", `<section class="admin-panel"><div class="loading-state" style="height:120px"><div class="spinner"></div><span>Carregando pedidos...</span></div></section>`);
  bindAdminShell();
  const { data, error } = await state.supabase.from("orders").select("id,buyer_email,ad_title,price_cents,status,created_at").neq("status", "cancelled").order("created_at", { ascending: false }).limit(150);
  const box = $(".admin-main .admin-panel"); if (!box) return;
  if (error) { box.innerHTML = `<div class="alert error">${esc(friendlyError(error))}</div>`; return; }
  const orders = data || []; const delivered = orders.filter(o => o.status === "delivered");
  const revenue = delivered.reduce((s, o) => s + o.price_cents, 0);
  const waiting = orders.filter(o => o.status === "pending").length; const noStock = orders.filter(o => o.status === "paid_no_stock").length;
  box.innerHTML = `<h2>Pedidos recentes</h2><p class="panel-subtitle">${delivered.length} entregue(s) · ${esc(money(revenue))} · ${waiting} aguardando · ${noStock} sem estoque</p>${noStock ? `<div class="alert">Há pedido(s) pago(s) sem estoque. Adicione itens ao estoque e use “Entregar agora”, ou reembolse o cliente.</div>` : ""}<div class="alert">Se um cliente pagou e o pedido continua “Aguardando”, confira o pagamento no painel da DeFlow e use “Confirmar pagamento”.</div><div class="admin-list">${orders.length ? orders.map(orderAdminRow).join("") : `<div class="empty-state"><strong>Nenhum pedido ainda.</strong><p>Quando alguém comprar, aparece aqui.</p></div>`}</div>`;
  $$("[data-confirm-order]").forEach(b => b.addEventListener("click", () => confirmOrder(b.dataset.confirmOrder)));
}
async function renderAdminReviews() {
  $("#app").innerHTML = adminShell("reviews", "Comunidade", "Avaliações", "Veja o que os clientes escreveram e remova o que for inadequado.", `<section class="admin-panel"><div class="loading-state" style="height:120px"><div class="spinner"></div><span>Carregando avaliações...</span></div></section>`);
  bindAdminShell();
  await loadReviews();
  const box = $(".admin-main .admin-panel"); if (!box) return;
  box.innerHTML = `<h2>Avaliações recentes</h2><p class="panel-subtitle">${state.reviews.length} avaliação(ões)</p><div class="admin-list">${state.reviews.length ? state.reviews.map(r => { const ad = findAdById(r.ad_id); return `<div class="admin-row"><div class="admin-thumb-placeholder">★</div><div><h3>${starsMarkup(r.rating)} ${esc(r.author_name)}</h3><p>${esc(ad?.title || "Anúncio removido")} · ${esc(fmtDate(r.created_at))}</p>${r.comment ? `<p style="margin-top:6px;color:#d9d9d4">${esc(r.comment)}</p>` : ""}</div><div class="admin-row-actions"><button class="small-button danger" data-del-review="${esc(r.id)}">Apagar</button></div></div>`; }).join("") : `<div class="empty-state"><strong>Nenhuma avaliação ainda.</strong></div>`}</div>`;
  $$("[data-del-review]").forEach(b => b.addEventListener("click", async () => {
    if (!confirm("Apagar esta avaliação?")) return;
    const result = await invokeFn("roxer-admin", { action: "delete_review", reviewId: b.dataset.delReview });
    if (!result?.ok) return toast(result?.message || "Não foi possível apagar.", "error");
    toast("Avaliação apagada.", "success"); renderAdminReviews();
  }));
}
async function togglePublished(id) {
  const ad = findAdById(id); if (!ad || !isAdmin()) return toast("Anúncio não encontrado. Recarregue a página.", "error");
  // Passa pela função do servidor (POST): evita bloqueios de rede do navegador em PATCH/DELETE direto.
  const result = await callDeflow({ action: "toggle", adId: id });
  if (!result?.ok) return toast(result?.message || "Não foi possível alterar o anúncio.", "error");
  await loadAds(); renderAdmin(); toast(result.is_published ? "Anúncio publicado." : "Anúncio ocultado.", "success");
}
async function deleteAd(id) {
  const ad = findAdById(id); if (!ad) return toast("Anúncio não encontrado. Recarregue a página.", "error");
  if (!isAdmin()) return toast("Sessão administrativa não válida.", "error");
  if (!confirm(`Excluir permanentemente “${ad.title}”?`)) return;
  let result = await callDeflow({ action: "delete", adId: id });
  if (!result?.ok && ad.deflow_slug) {
    const why = result?.message || "erro desconhecido";
    if (!confirm(`Não consegui cancelar o checkout na DeFlow (${why}).\n\nExcluir mesmo assim só do Roxer? O link na DeFlow continua existindo lá.`)) return;
    result = await callDeflow({ action: "delete", adId: id, force: true });
  }
  if (!result?.ok) return toast(result?.message || "Não foi possível excluir o anúncio.", "error");
  state.editing = null; await loadAds(); renderAdmin(); toast("Anúncio excluído.", "success");
}
function callDeflow(payload) { return invokeFn("deflow-payment-link", payload); }
async function renderAdminSecurity() {
  $("#app").innerHTML = `<div class="page-shell"><div class="admin-heading"><div><span class="eyebrow">Proteção</span><h1>Segurança e checkout<span class="brand-period">.</span></h1><p>As credenciais sensíveis são geridas por variáveis de ambiente no servidor.</p></div><span class="pill good">ADMIN VALIDADO</span></div><div class="admin-layout"><aside class="admin-side"><div class="side-title">Workspace</div>${adminNav("security")}</aside><div class="admin-main"><section class="admin-panel"><h2>Estado do checkout DeFlow</h2><p class="panel-subtitle">A tela verifica apenas a presença das configurações. Os valores secretos nunca são retornados.</p><div id="payment-status"><div class="loading-state" style="height:100px"><div class="spinner"></div><span>Verificando configuração...</span></div></div><div class="alert">Por segurança, não há campo para colar uma API key no navegador. Configure <code>DEFLOW_KEY_ID</code>, <code>DEFLOW_SECRET</code>, <code>DEFLOW_PASSPHRASE</code> (se usada) e <code>DEFLOW_WEBHOOK_SECRET</code> como secrets das Supabase Edge Functions. Nunca use a chave service-role no frontend.</div><a class="button button-dark" href="https://deflow.exchange/pt/docs" target="_blank" rel="noopener noreferrer">Documentação oficial da DeFlow ↗</a></section><section class="admin-panel" style="margin-top:18px"><h2>Camadas de segurança</h2><p class="panel-subtitle">O frontend público pode ser copiado; a proteção real é impedir que a cópia acesse dados privados, admin ou chaves.</p><div class="security-rows"><div class="security-item"><strong>RLS no banco</strong><span>Leitura pública somente para anúncios publicados; escrita apenas com papel admin.</span></div><div class="security-item"><strong>Admin no servidor</strong><span>As funções verificam a sessão e o papel do usuário no banco.</span></div><div class="security-item"><strong>Segredos fora do navegador</strong><span>Chaves DeFlow e service-role ficam nos secrets do servidor.</span></div><div class="security-item"><strong>Webhook assinado</strong><span>Verificação HMAC-SHA256 e tolerância temporal reduzem falsificação e replay.</span></div></div></section></div></div></div>`;
  bindAdminShell();
  const status = await callDeflow({ action: "status" });
  const target = $("#payment-status");
  if (target) target.innerHTML = status?.configured ? `<div class="alert success">DeFlow configurada no servidor. Ambiente: <strong>${esc(status.mode || "configurado")}</strong>. Os segredos não foram enviados ao navegador.</div>` : `<div class="alert">A integração ainda não está configurada ou a função não está publicada. Configure os secrets da função e publique <code>deflow-payment-link</code>.</div>`;
}
function renderLegal(type) {
  const privacy = type === "privacidade";
  $("#app").innerHTML = `<div class="page-shell"><a class="back-link" href="#/">← Voltar</a><div class="terms-copy"><span class="eyebrow">Roxer / informação</span><h1>${privacy ? "Política de privacidade" : "Termos de uso"}</h1><p><strong>Modelo inicial para revisão.</strong> Antes de publicar em produção, revise este texto para refletir a operação real do Roxer, os dados coletados, as regras comerciais e as exigências legais aplicáveis.</p>${privacy ? `<h2>Dados e finalidade</h2><p>O Roxer pode processar e-mail, identificadores de conta, registros de sessão e informações necessárias para operar o catálogo e a autenticação. O provedor de login e o serviço de hospedagem podem processar dados técnicos conforme suas próprias políticas.</p><h2>Pagamentos</h2><p>O checkout é operado pela DeFlow fora do site. Não insira senhas bancárias, seed phrases ou dados de cartão em formulários do Roxer. Consulte também a política do provedor de pagamento.</p><h2>Segurança e direitos</h2><p>O projeto usa controles de acesso no banco e variáveis secretas no servidor, mas nenhum sistema pode garantir segurança absoluta. Inclua aqui o contato de privacidade do responsável antes do lançamento.</p>` : `<h2>Informações dos anúncios</h2><p>Os anúncios são publicados por um administrador. Confira cuidadosamente descrição, preço e condições do anúncio antes de iniciar um pagamento.</p><h2>Pagamento e confirmação</h2><p>Os pagamentos são concluídos no checkout da DeFlow, sujeito aos termos, verificações, limites e disponibilidade do provedor. Não considere uma compra concluída com base apenas em uma imagem ou mensagem não verificada.</p><h2>Uso aceitável</h2><p>Não use o site para fraude, violação de direitos de terceiros ou publicação de ofertas ilegais. Adicione condições comerciais, suporte, cancelamento e reembolso específicos antes de operar comercialmente.</p>`}<p>Última atualização: 20 de novembro de 2026.</p></div></div>`;
}
function renderRoute() {
  clearOrderPoll();
  const route = decodeURIComponent((location.hash || "#/").replace(/^#\/?/, ""));
  const [page, slug] = route.split("/");
  if (!route || page === "") renderHome();
  else if (page === "anuncio" && slug) renderProduct(slug);
  else if (page === "pedido" && slug) renderOrder(slug);
  else if (page === "admin") renderAdmin();
  else if (page === "login") renderAuth();
  else if (page === "conta") renderAccount();
  else if (page === "privacidade" || page === "termos") renderLegal(page);
  else renderNotFound();
  updateHeader();
}
function updateHeader() {
  const account = $("#account-button");
  account.textContent = state.user ? "Minha conta ↗" : "Entrar ↗";
  const adminLink = $("#admin-link");
  const adminAllowed = isAdmin();
  adminLink.hidden = !adminAllowed;
  adminLink.style.display = adminAllowed ? "" : "none";
  adminLink.classList.toggle("is-admin", adminAllowed);
  const headerSearch = $(".header-search");
  headerSearch.style.visibility = ["", "#", "#/", "#/anuncio"].some(s => location.hash === s) ? "visible" : "visible";
}
async function loadAds() {
  if (DEMO_MODE) { state.ads = demoAds.slice(); return; }
  if (!state.supabase) { state.ads = []; return; }
  state.loadingAds = true;
  const { data, error } = await state.supabase.from("ads").select("id,slug,title,price_cents,category,short_description,description,image_url,is_published,created_at,updated_at,deflow_url,deflow_slug,delivery_type").order("created_at", { ascending: false });
  state.loadingAds = false;
  if (error) { console.error("loadAds error", error); toast("Não foi possível carregar os anúncios. Confira o schema e as políticas RLS.", "error"); state.ads = []; }
  else state.ads = data || [];
  if (!error) await Promise.all([loadReviews(), loadStock()]);
}
function friendlyError(err) {
  const message = String(err?.message || err || "Erro inesperado.");
  if (/Invalid login credentials/i.test(message)) return "E-mail ou senha incorretos.";
  if (/Email not confirmed/i.test(message)) return "Confirme seu e-mail antes de entrar.";
  if (/User already registered/i.test(message)) return "Esse e-mail já está cadastrado. Tente entrar.";
  if (/row-level security|permission denied|not allowed/i.test(message)) return "A operação foi bloqueada pelas permissões de segurança. Confirme se esta conta tem papel de administrador.";
  return message.slice(0, 300);
}
function setupGlobalEvents() {
  $("#year").textContent = new Date().getFullYear();
  $("#account-button").addEventListener("click", () => location.hash = state.user ? "#/conta" : "#/login");
  $("#mobile-menu").addEventListener("click", () => { state.mobileMenuOpen = !state.mobileMenuOpen; $(".header-actions").classList.toggle("open", state.mobileMenuOpen); });
  $("#search-input").addEventListener("input", event => { state.query = event.target.value; if ((location.hash || "#/") !== "#/" && location.hash !== "") location.hash = "#/"; else renderHome(); });
  $("#search-input").addEventListener("keydown", event => { if (event.key === "Enter") { location.hash = "#/"; setTimeout(() => $("#catalogo")?.scrollIntoView({ behavior: "smooth" }), 50); } });
  document.addEventListener("keydown", event => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); $("#search-input").focus(); } if (event.key === "Escape") { $(".header-actions").classList.remove("open"); } });
  document.addEventListener("error", event => { const img = event.target; if (img instanceof HTMLImageElement && (img.matches("img[data-ad-image]") || img.matches("img[data-product-image]"))) { const replacement = document.createElement("div"); replacement.className = "image-placeholder"; replacement.innerHTML = "<span>R.</span>"; img.replaceWith(replacement); } }, true);
  window.addEventListener("hashchange", () => { state.mobileMenuOpen = false; $(".header-actions").classList.remove("open"); renderRoute(); window.scrollTo({ top: 0, behavior: "smooth" }); });
}
async function init() {
  setupGlobalEvents();
  if (DEMO_MODE) {
    state.ads = demoAds.slice(); renderRoute();
    return;
  }
  const { data: { session } } = await state.supabase.auth.getSession();
  state.user = session?.user || null;
  if (state.user) await loadProfile();
  await loadAds();
  let lastUserId = state.user?.id || null;
  if (state.user) { let next = null; try { next = sessionStorage.getItem("roxer_after_login"); sessionStorage.removeItem("roxer_after_login"); } catch {} if (next) location.hash = next; }
  renderRoute();
  state.supabase.auth.onAuthStateChange((event, sessionNow) => {
    // Evita chamadas aninhadas ao Supabase dentro do callback (o SDK segura um lock aqui).
    const newUser = sessionNow?.user || null;
    state.user = newUser;
    if (event === "PASSWORD_RECOVERY") {
      state.authMode = "new-password";
      setTimeout(() => renderAuth("Defina uma nova senha para sua conta."), 0);
      return;
    }
    // Renovação de token / voltar para a aba não deve apagar o que a pessoa está digitando.
    const changed = (newUser?.id || null) !== lastUserId;
    lastUserId = newUser?.id || null;
    if (!changed && event !== "USER_UPDATED") return;
    setTimeout(async () => {
      await loadProfile(); await loadAds();
      if (newUser) { let next = null; try { next = sessionStorage.getItem("roxer_after_login"); sessionStorage.removeItem("roxer_after_login"); } catch {} if (next && location.hash !== next) { location.hash = next; return; } }
      renderRoute();
    }, 0);
  });
}
init().catch(err => { console.error(err); $("#app").innerHTML = `<div class="page-shell not-found"><h1>Não foi possível iniciar.</h1><p>Confira a configuração do Supabase e o console do navegador.</p></div>`; });
