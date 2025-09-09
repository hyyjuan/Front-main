
// Utilidades
const $ = (sel, ctx=document) => ctx.querySelector(sel);
const $$ = (sel, ctx=document) => Array.from(ctx.querySelectorAll(sel));
const json = (u)=>fetch(u).then(r=>r.json());

// Storage helpers
const LS = {
  get: (k, def) => JSON.parse(localStorage.getItem(k) || JSON.stringify(def)),
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
  del: (k) => localStorage.removeItem(k),
};

// Constantes
const CART_KEY = "cart";
const PROFILE_KEY = "perfil";
const ORDERS_KEY = "pedidos";
const REVIEWS_KEY = "reviews"; // {codigo: [{score, text, date}]}
const POINTS_KEY = "puntos";

// Email dominios permitidos
const dominiosOK = /@(?:duoc\.cl|profesor\.duoc\.cl|gmail\.com)$/i;

// Prices
const CLP = (n)=> n.toLocaleString("es-CL");

// Navbar badge
function updateCartBadge(){
  const b = $("#cart-count"); if(!b) return;
  const total = LS.get(CART_KEY, []).reduce((a,p)=>a+p.cantidad,0);
  b.textContent = total;
}

// Carga inicial
document.addEventListener("DOMContentLoaded", ()=>{
  updateCartBadge();
  renderHome();
  renderCatalogo();
  renderProducto();
  renderCarrito();
  setupPedido();
  setupLogin();
  setupRegistro();
  setupPerfil();
  renderSeguimiento();
  setupContacto();
});

// HOME
async function renderHome(){
  const wrap = $("#home-products"); if(!wrap) return;
  const data = await json("data/productos.json");
  wrap.innerHTML = data.slice(0,3).map(card).join("");
  $$(".btn-add").forEach(btn=>btn.onclick=()=>{
    const p = data.find(x=>x.codigo===btn.dataset.codigo);
    addToCart(p);
  });
}

// CATÁLOGO
async function renderCatalogo(){
  const grid = $("#gridProductos"); if(!grid) return;
  const data = await json("data/productos.json");
  const sel = $("#categoria"), q = $("#q"), pmin = $("#pmin"), limpiar = $("#btnLimpiar");
  const categorias = ["", ...new Set(data.map(p=>p.categoria))];
  sel.innerHTML = categorias.map(c=>`<option value="${c}">${c||"Todas"}</option>`).join("");

  const apply = () => {
    const term = (q.value||"").toLowerCase();
    const cat = sel.value;
    const min = Number(pmin.value||0);
    const items = data.filter(p =>
      (!cat || p.categoria===cat) &&
      (p.nombre.toLowerCase().includes(term) || p.codigo.toLowerCase().includes(term)) &&
      p.precio >= min
    );
    grid.innerHTML = items.map(card).join("");
    $$(".btn-add").forEach(btn=>btn.onclick=()=>{
      const p = data.find(x=>x.codigo===btn.dataset.codigo); addToCart(p);
    });
  };
  q.oninput = apply; sel.onchange = apply; pmin.oninput = apply; limpiar.onclick = ()=>{ q.value=""; sel.value=""; pmin.value=""; apply(); };
  apply();
}

// CARD
function card(p){
  return `<div class="col-12 col-md-4">
    <div class="card h-100 card-product">
      <img src="${p.imagen}" class="card-img-top" alt="">
      <div class="card-body d-flex flex-column">
        <h5 class="card-title">${p.nombre}</h5>
        <div class="small-muted mb-1">${p.categoria} • Origen: ${p.origen}</div>
        <p class="text-secondary small flex-grow-1">${p.desc||""}</p>
        <div class="d-flex justify-content-between align-items-center">
          <span class="fw-bold">$${CLP(p.precio)} / ${p.unidad}</span>
          <button class="btn btn-sm btn-success btn-add" data-codigo="${p.codigo}">Añadir</button>
        </div>
      </div>
    </div>
  </div>`;
}

// CARRITO
function addToCart(item){
  const cart = LS.get(CART_KEY, []);
  const i = cart.findIndex(p=>p.codigo===item.codigo);
  if(i>=0) cart[i].cantidad += 1; else cart.push({...item, cantidad:1});
  LS.set(CART_KEY, cart);
  updateCartBadge();
}
function renderCarrito(){
  const list = $("#carrito-lista"); if(!list) return;
  const cart = LS.get(CART_KEY, []);
  if(cart.length===0){
    list.innerHTML = '<div class="alert alert-info">Carrito vacío.</div>';
    const t = $("#carrito-total"); if(t) t.textContent = "0";
    return;
  }
  list.innerHTML = cart.map(p=>`
    <div class="card mb-2"><div class="card-body d-flex align-items-center gap-3">
      <img src="${p.imagen}" width="70" class="rounded" alt="">
      <div class="me-auto">
        <div class="fw-semibold">${p.nombre}</div>
        <div class="small text-secondary">${p.codigo} • Stock: ${p.stock}</div>
        <div class="small-muted">Huella: ${p.huella} • Sostenible: ${p.sostenible? "Sí":"No"} • Receta: ${p.receta}</div>
      </div>
      <div>$${CLP(p.precio)}</div>
      <input type="number" min="1" value="${p.cantidad}" class="form-control" style="width:90px" data-c="${p.codigo}">
      <button class="btn btn-outline-danger btn-sm" data-del="${p.codigo}">Quitar</button>
    </div></div>
  `).join("");
  const total = cart.reduce((t,p)=> t + p.precio*p.cantidad, 0);
  const t = $("#carrito-total"); if(t) t.textContent = CLP(total);

  const btnVaciar = $("#btn-vaciar");
  if(btnVaciar) btnVaciar.onclick = ()=>{ LS.del(CART_KEY); renderCarrito(); updateCartBadge(); };

  $$(".form-control[data-c]").forEach(inp=>inp.onchange=(e)=>{
    const code = e.target.dataset.c;
    const qty = Math.max(1, parseInt(e.target.value,10)||1);
    const cart = LS.get(CART_KEY, []);
    const i = cart.findIndex(p=>p.codigo===code);
    if(i>=0){ cart[i].cantidad = qty; LS.set(CART_KEY, cart); renderCarrito(); updateCartBadge(); }
  });
  $$(".btn-sm[data-del]").forEach(btn=>btn.onclick=()=>{
    let cart = LS.get(CART_KEY, []); cart = cart.filter(p=>p.codigo!==btn.dataset.del); LS.set(CART_KEY, cart); renderCarrito(); updateCartBadge();
  });
}

// PRODUCTO detalle + reseñas
async function renderProducto(){
  const wrap = $("#detalle"); if(!wrap) return;
  const code = new URLSearchParams(location.search).get("code");
  const data = await json("data/productos.json");
  const p = data.find(x=>x.codigo===code) || data[0];
  document.title = p.nombre + " - HuertoHogar";
  wrap.innerHTML = `
  <div class="row g-4">
    <div class="col-md-6"><img class="img-fluid rounded" src="${p.imagen}" alt=""></div>
    <div class="col-md-6">
      <h1 class="h4 playfair">${p.nombre}</h1>
      <div class="small-muted mb-1">${p.categoria} • Origen: ${p.origen}</div>
      <p class="text-secondary">${p.desc||""}</p>
      <p class="h5">$${CLP(p.precio)} / ${p.unidad}</p>
      <div class="small-muted">Huella: ${p.huella} • Sostenible: ${p.sostenible? "Sí":"No"}</div>
      <div class="small-muted">Receta sugerida: ${p.receta}</div>
      <div class="mt-3 d-flex gap-2">
        <button class="btn btn-success" id="btn-add">Añadir al carrito</button>
        <button class="btn btn-outline-secondary" id="btn-share">Compartir</button>
      </div>
    </div>
  </div>`;

  $("#btn-add").onclick = ()=> addToCart(p);
  $("#btn-share").onclick = async ()=>{
    const url = location.origin + location.pathname + "?code=" + p.codigo;
    if(navigator.share){ try{ await navigator.share({title:p.nombre, url}); }catch{} }
    else { alert("Comparte este enlace: " + url); }
  };

  // Reseñas
  renderReviews(p.codigo);
  const form = $("#form-review");
  if(form){
    form.onsubmit = (e)=>{
      e.preventDefault();
      const score = Number($("#rev-score").value);
      const text = $("#rev-text").value.trim();
      const all = LS.get(REVIEWS_KEY, {});
      all[p.codigo] = (all[p.codigo]||[]).concat([{score, text, date: new Date().toISOString()}]);
      LS.set(REVIEWS_KEY, all);
      $("#rev-text").value = "";
      renderReviews(p.codigo);
    };
  }
}
function renderReviews(code){
  const box = $("#reviews-list"); if(!box) return;
  const all = LS.get(REVIEWS_KEY, {});
  const rows = (all[code]||[]);
  if(rows.length===0){ box.innerHTML = '<div class="small-muted">Sin reseñas aún.</div>'; return; }
  const avg = (rows.reduce((a,r)=>a+r.score,0)/rows.length).toFixed(1);
  box.innerHTML = `<div class="mb-2">Promedio: <strong>${avg}/5</strong> (${rows.length} reseñas)</div>` +
    rows.slice(-5).reverse().map(r=>`<div class="border rounded p-2 mb-2"><strong>${r.score}/5</strong> — ${r.text||"(sin comentario)"}</div>`).join("");
}

// PEDIDO + fidelización + estado
function setupPedido(){
  const form = $("#form-pedido"); if(!form) return;
  const resumen = $("#pedido-resumen");
  const cart = LS.get(CART_KEY, []);
  if(cart.length){
    resumen.innerHTML = `<ul class="list-group mb-3">
      ${cart.map(p=>`<li class="list-group-item d-flex justify-content-between align-items-center">${p.nombre} x ${p.cantidad}<span>$${CLP(p.precio*p.cantidad)}</span></li>`).join("")}
      <li class="list-group-item d-flex justify-content-between"><strong>Total</strong><strong>$${CLP(cart.reduce((t,p)=>t+p.precio*p.cantidad,0))}</strong></li>
    </ul>`;
  }else{
    resumen.innerHTML = '<div class="alert alert-warning">No hay productos.</div>';
  }

  form.addEventListener("submit", (e)=>{
    e.preventDefault();
    let ok = true;
    const nombre = $("#pd-nombre").value.trim();
    const correo = $("#pd-correo").value.trim();
    const dir = $("#pd-direccion").value.trim();
    const fecha = $("#pd-fecha").value;
    if(!(nombre && nombre.length<=100)) ok=false;
    if(!(dominiosOK.test(correo) && correo.length<=100)) ok=false;
    if(!(dir && dir.length<=300)) ok=false;
    if(!fecha) ok=false;
    if(!ok){ alert("Revisa el formulario."); return; }

    // Crear pedido
    const total = cart.reduce((t,p)=>t+p.precio*p.cantidad,0);
    const id = "ORD-" + Math.floor(Math.random()*1e6);
    const pedido = { id, fecha:new Date().toISOString(), entrega:fecha, items:cart, total, estado:"Preparación" };
    const pedidos = LS.get(ORDERS_KEY, []);
    pedidos.push(pedido);
    LS.set(ORDERS_KEY, pedidos);

    // Fidelización: 1 punto cada $1000
    const pts = LS.get(POINTS_KEY, 0) + Math.floor(total/1000);
    LS.set(POINTS_KEY, pts);

    // Historial en perfil
    const hist = (LS.get(PROFILE_KEY, {}) || {});
    hist.lastCompra = new Date().toISOString();
    LS.set(PROFILE_KEY, {...hist});

    // Vaciar carrito
    LS.del(CART_KEY);

    // Simular tracking
    setTimeout(()=>updateEstado(id, "En camino"), 3000);
    setTimeout(()=>updateEstado(id, "Entregado"), 7000);

    alert("Pedido confirmado. ID: " + id);
    location.href = "seguimiento.html";
  });
}
function updateEstado(id, nuevo){
  const pedidos = LS.get(ORDERS_KEY, []);
  const i = pedidos.findIndex(p=>p.id===id);
  if(i>=0){ pedidos[i].estado = nuevo; LS.set(ORDERS_KEY, pedidos); renderSeguimiento(); }
}

// SEGUIMIENTO
function renderSeguimiento(){
  const box = $("#seguimiento-lista"); if(!box) return;
  const pedidos = LS.get(ORDERS_KEY, []);
  if(pedidos.length===0){ box.innerHTML = '<div class="alert alert-info">Sin pedidos.</div>'; return; }
  box.innerHTML = pedidos.slice().reverse().map(p=>`
    <div class="card mb-2"><div class="card-body d-flex justify-content-between align-items-center">
      <div>
        <div><strong>${p.id}</strong> — Entrega preferida: ${p.entrega}</div>
        <div class="small-muted">${new Date(p.fecha).toLocaleString()}</div>
      </div>
      <span class="badge ${p.estado==='Entregado'?'text-bg-success':'text-bg-secondary'}">${p.estado}</span>
    </div></div>
  `).join("");
}

// LOGIN/REGISTRO/PERFIL
function setupLogin(){
  const form = $("#form-login"); if(!form) return;
  form.onsubmit = (e)=>{
    e.preventDefault();
    const correo = $("#login-email").value.trim();
    const pass = $("#login-pass").value.trim();
    if(!(dominiosOK.test(correo) && pass.length>=4 && pass.length<=10)) return alert("Credenciales inválidas.");
    const perfil = LS.get(PROFILE_KEY, {run:"19011022K", nombre:"Invitado", correo, direccion:"-"});
    LS.set(PROFILE_KEY, perfil);
    alert("Ingreso ok (demo)");
    location.href = "perfil.html";
  };
}
function setupRegistro(){
  const form = $("#form-registro"); if(!form) return;
  form.onsubmit = (e)=>{
    e.preventDefault();
    const run = $("#reg-run").value.trim();
    const nombre = $("#reg-nombre").value.trim();
    const ap = $("#reg-apellidos").value.trim();
    const correo = $("#reg-correo").value.trim();
    const dir = $("#reg-direccion").value.trim();
    const pass = $("#reg-pass").value.trim();
    const ok = /^[0-9kK]{7,9}$/.test(run) && nombre && ap && dominiosOK.test(correo) && dir && (pass.length>=4 && pass.length<=10);
    if(!ok) return alert("Revisa el formulario.");
    LS.set(PROFILE_KEY, {run, nombre:`${nombre} ${ap}`, correo, direccion:dir});
    alert("Registro ok (demo)");
    location.href="perfil.html";
  };
}
function setupPerfil(){
  const box = $("#perfil-box"); if(!box) return;
  const p = LS.get(PROFILE_KEY, null);
  $("#pf-run").textContent = p?.run || "-";
  $("#pf-nombre").textContent = p?.nombre || "-";
  $("#pf-correo").textContent = p?.correo || "-";
  $("#pf-dir").textContent = p?.direccion || "-";

  // Historial
  const hist = $("#historial");
  const pedidos = LS.get(ORDERS_KEY, []);
  hist.innerHTML = pedidos.length? `<ul class="list-group">
    ${pedidos.slice().reverse().map(o=>`<li class="list-group-item d-flex justify-content-between"><span>${o.id}</span><span>$${CLP(o.total)}</span></li>`).join("")}
  </ul>` : '<div class="small-muted">Sin compras aún.</div>';

  // Recomendaciones por categoría más comprada
  const cont = $("#recomendaciones");
  const freq = {};
  pedidos.forEach(o=>o.items.forEach(i=>{ freq[i.categoria]=(freq[i.categoria]||0)+i.cantidad }));
  const fav = Object.entries(freq).sort((a,b)=>b[1]-a[1])[0]?.[0];
  json("data/productos.json").then(data=>{
    const recs = fav? data.filter(p=>p.categoria===fav).slice(0,3) : data.slice(0,3);
    cont.innerHTML = recs.map(card).join("");
    $$(".btn-add", cont).forEach(btn=>btn.onclick=()=>{
      const p = data.find(x=>x.codigo===btn.dataset.codigo); addToCart(p);
    });
  });

  // Editar perfil básico
  $("#btn-edit").onclick = ()=>{
    const nuevo = prompt("Nueva dirección:", p?.direccion||"");
    if(nuevo && nuevo.length<=300){ LS.set(PROFILE_KEY, {...p, direccion:nuevo}); location.reload(); }
  };
}

// CONTACTO
function setupContacto(){
  const form = $("#form-contacto"); if(!form) return;
  form.onsubmit = (e)=>{
    e.preventDefault();
    const nombre = $("#ctc-nombre").value.trim();
    const correo = $("#ctc-correo").value.trim();
    const msg = $("#ctc-msg").value.trim();
    if(!(nombre && nombre.length<=100)) return alert("Nombre inválido");
    if(correo && !(dominiosOK.test(correo) && correo.length<=100)) return alert("Correo inválido");
    if(!(msg && msg.length<=500)) return alert("Mensaje inválido");
    alert("Mensaje enviado (demo)");
  };
}
