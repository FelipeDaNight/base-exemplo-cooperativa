"use strict";
const { meses: MESES, campos: CAMPOS, coops: COOPS } = window.DADOS;
const ULT = MESES.length - 1;
const K = Object.fromEntries(CAMPOS.map((c, i) => [c, i]));
const METRICAS = { ativo: "Ativos", credito: "Crédito", depositos: "Depósitos", patrimonio: "Patrimônio líquido" };
const PERIODOS = [[3, "3 meses"], [6, "6 meses"], [12, "12 meses"], [ULT, "Desde jan/25"]];
const ESTADOS = { AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins" };
const NO_ESTADO = { AC: "no", AP: "no", AM: "no", BA: "na", CE: "no", DF: "no", ES: "no", MA: "no", PA: "no", PB: "na", PR: "no", PI: "no", RJ: "no", RN: "no", RS: "no", TO: "no" };
const MIN_RANK = 100; // R$ milhões: evita que cooperativas muito pequenas dominem o crescimento
const ABREV = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const est = { periodo: 12, uf: "", sis: "", coop: "", metrica: "ativo", rank: "maiores", todosUf: false, tabela: false, ordem: "ativo", desc: true, todas: false };
const $ = id => document.getElementById(id);
const el = (tag, attrs = {}, ...filhos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k.startsWith("on") ? e.addEventListener(k.slice(2), v) : v != null && v !== false && e.setAttribute(k, v);
  e.append(...filhos.filter(f => f != null));
  return e;
};
const svg = (tag, attrs, texto) => {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (texto != null) e.textContent = texto;
  return e;
};

// ---------- números ----------
const nf = (v, d) => v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
function reais(mi) { // recebe R$ milhões
  const a = Math.abs(mi);
  if (a >= 999995) return `R$ ${nf(mi / 1e6, 2)} tri`;
  if (a >= 1000) return `R$ ${nf(mi / 1e3, a >= 99950 ? 0 : 1)} bi`;
  return `R$ ${nf(mi, a >= 100 ? 0 : 1)} mi`;
}
const pct = v => `${v > 0 ? "+" : v < 0 ? "−" : ""}${nf(Math.abs(v), 1)}%`;
const mes = i => `${ABREV[+MESES[i].slice(4) - 1]}/${MESES[i].slice(2, 4)}`;
const varia = (a, b) => a > 0 && b != null ? (b / a - 1) * 100 : null;
const textoPeriodo = () => est.periodo === ULT ? "desde jan/25" : `em ${est.periodo} meses`;
const noUf = uf => `${NO_ESTADO[uf] || "em"} ${ESTADOS[uf] || uf}`;

// ---------- seleção ----------
const filtra = (ignora = "") => COOPS.filter(c =>
  (est.coop && ignora !== "coop" ? c.id === est.coop
    : (ignora === "uf" || !est.uf || c.uf === est.uf) && (ignora === "sis" || !est.sis || c.s === est.sis)));
const soma = (lista, campo) => MESES.map((_, i) => lista.reduce((t, c) => t + (c.v[K[campo]][i] || 0), 0));
const ativas = (lista, i) => lista.filter(c => c.v[0][i] != null).length;
const ini = () => ULT - est.periodo;

function agrupa(lista, chave, campo) {
  const g = new Map();
  for (const c of lista) { const v = c.v[K[campo]][ULT]; if (v) g.set(c[chave], (g.get(c[chave]) || 0) + v); }
  return [...g].sort((a, b) => b[1] - a[1]);
}

// ---------- dica ----------
function dica(x, y, titulo, ...linhas) {
  const d = $("dica");
  d.replaceChildren(el("b", {}, titulo), ...linhas.filter(Boolean).map(l => el("span", {}, l)));
  d.hidden = false;
  const r = d.getBoundingClientRect();
  d.style.left = Math.max(8, Math.min(x - r.width / 2, innerWidth - r.width - 8)) + "px";
  d.style.top = (y - r.height - 14 < 8 ? y + 18 : y - r.height - 14) + "px";
}
const semDica = () => { $("dica").hidden = true; };
function comDica(e, f) {
  e.addEventListener("pointermove", ev => dica(ev.clientX, ev.clientY, ...f()));
  e.addEventListener("pointerleave", semDica);
  e.addEventListener("focus", () => { if (e.matches(":focus-visible")) { const r = e.getBoundingClientRect(); dica(r.left + r.width / 2, r.top, ...f()); } });
  e.addEventListener("blur", semDica);
}

// ---------- componentes ----------
function botoes(id, opcoes, atual, aoClicar) {
  $(id).replaceChildren(...opcoes.map(([v, t]) => el("button", { type: "button", "aria-pressed": String(v === atual), onclick: () => { aoClicar(v); desenha(); foca(id, t); } }, t)));
}
const foca = (id, texto) => [...$(id).querySelectorAll("button")].find(b => b.textContent === texto)?.focus({ preventScroll: true });
function delta(no, v, sufixo) {
  no.className = "delta" + (v > 0 ? " sobe" : v < 0 ? " desce" : "");
  no.replaceChildren(...(v == null ? ["sem base de comparação"] : [el("b", {}, `${v > 0 ? "▲" : v < 0 ? "▼" : "■"} ${pct(v)}`), " " + sufixo]));
  return no;
}

function desenhaBarras(id, pares, chave, total, rotulo) {
  const max = Math.max(...pares.map(p => p[1]), 1);
  const sel = est[chave];
  $(id).replaceChildren(...pares.map(([k, v]) => {
    const i = el("i"); i.style.width = Math.max(0, v / max * 100) + "%";
    const b = el("button", { type: "button", class: "barra" + (sel && sel !== k ? " apagada" : ""), "aria-pressed": String(sel === k), "data-k": k,
      onclick: () => { est[chave] = sel === k ? "" : k; est.coop = ""; semDica(); desenha(); $(id).querySelector(`[data-k="${k}"]`)?.focus({ preventScroll: true }); } },
      el("span", { class: "rot" }, chave === "uf" ? k : rotulo(k)), el("span", {}, i), el("em", {}, reais(v)));
    comDica(b, () => [reais(v), rotulo(k), `${nf(v / total * 100, 1)}% do total`]);
    return b;
  }));
}

function escala(min, max) {
  const bruto = (max - min) / 4 || 1, p = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= bruto);
  const t = []; for (let v = Math.floor(min / passo) * passo; v < max + passo * .999; v += passo) t.push(v);
  return t;
}

function desenhaEvolucao(lista) {
  const a = ini(), nome = METRICAS[est.metrica];
  const serie = soma(lista, est.metrica).slice(a), existe = MESES.map((_, i) => ativas(lista, i) > 0).slice(a);
  const pts = serie.map((v, i) => existe[i] ? { v, i } : null).filter(Boolean);
  $("evo-titulo").textContent = `Evolução: ${nome.toLowerCase()}`;
  const cx = $("evo"); cx.replaceChildren();
  if (!pts.length) { cx.append(el("p", { class: "nota" }, "Sem dados neste período.")); $("evo-tabela").replaceChildren(); return; }

  const W = Math.max(300, cx.clientWidth || 900), H = W < 560 ? 230 : 290, E = 74, D = W < 560 ? 18 : 84, T = 24, B = 30;
  const vs = pts.map(p => p.v), mn = Math.min(...vs), mx = Math.max(...vs), folga = (mx - mn) * .15 || mx * .05 || 1;
  const tk = escala(Math.max(0, mn - folga), mx + folga * .3), y0 = tk[0], y1 = tk.at(-1);
  const X = i => E + (W - E - D) * (serie.length > 1 ? i / (serie.length - 1) : .5), Y = v => T + (H - T - B) * (1 - (v - y0) / (y1 - y0));
  const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, height: H, "aria-hidden": "true" });
  const g = svg("linearGradient", { id: "gr", x1: 0, x2: 0, y1: 0, y2: 1 });
  g.append(svg("stop", { offset: 0, "stop-color": "#c774b4", "stop-opacity": .28 }), svg("stop", { offset: 1, "stop-color": "#c774b4", "stop-opacity": 0 }));
  const defs = svg("defs", {}); defs.append(g); s.append(defs);
  const casas = passo => passo >= 1e5 ? 1 : 2;
  const passo = tk[1] - tk[0];
  const eixo = v => y1 >= 1e6 ? `${nf(v / 1e6, casas(passo))} tri` : y1 >= 1e3 ? `${nf(v / 1e3, passo >= 1e3 ? 0 : passo >= 100 ? 1 : 2)} bi` : `${nf(v, passo >= 1 ? 0 : 1)} mi`;
  for (const v of tk) s.append(svg("line", { x1: E, x2: W - D, y1: Y(v), y2: Y(v), stroke: "#2c2730" }), svg("text", { x: E - 10, y: Y(v) + 4, "text-anchor": "end" }, eixo(v)));
  const cada = Math.ceil(serie.length / (W < 560 ? 5 : 13));
  serie.forEach((_, i) => { if ((serie.length - 1 - i) % cada === 0) s.append(svg("text", { x: X(i), y: H - 8, "text-anchor": "middle" }, mes(a + i))); });
  const linha = pts.map((p, j) => `${j ? "L" : "M"}${X(p.i).toFixed(1)} ${Y(p.v).toFixed(1)}`).join("");
  const u = pts.at(-1), pr = pts[0];
  s.append(svg("path", { d: `${linha}L${X(u.i)} ${H - B}L${X(pr.i)} ${H - B}Z`, fill: "url(#gr)" }),
    svg("path", { d: linha, fill: "none", stroke: "#d79ac9", "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }),
    svg("circle", { cx: X(u.i), cy: Y(u.v), r: 4.5, fill: "#d79ac9", stroke: "#0d0b0f", "stroke-width": 2 }));
  if (W >= 560) s.append(svg("text", { x: X(u.i) + 10, y: Y(u.v) + 4, class: "fim" }, reais(u.v).replace("R$ ", "")));
  const cur = svg("g", { visibility: "hidden" }), fio = svg("line", { y1: T, y2: H - B, stroke: "#aaa1ae" }), bola = svg("circle", { r: 6, fill: "#f6cdec", stroke: "#0d0b0f", "stroke-width": 2 });
  cur.append(fio, bola); s.append(cur); cx.append(s);

  $("evo-nota").textContent = y0 > 0 ? `Para destacar a variação, o eixo começa em R$ ${eixo(y0)}, não em zero.` : "";
  const inicio = reais(pr.v), fim = reais(u.v);
  cx.setAttribute("aria-label", `${nome}, de ${inicio} em ${mes(a + pr.i)} para ${fim} em ${mes(a + u.i)}. Use as setas para percorrer os meses.`);
  let foco = pts.length - 1;
  const mostra = j => {
    foco = Math.max(0, Math.min(pts.length - 1, j)); const p = pts[foco], ant = pts[foco - 1];
    cur.setAttribute("visibility", "visible"); fio.setAttribute("x1", X(p.i)); fio.setAttribute("x2", X(p.i)); bola.setAttribute("cx", X(p.i)); bola.setAttribute("cy", Y(p.v));
    const r = s.getBoundingClientRect(), k = r.width / W;
    dica(r.left + X(p.i) * k, r.top + Y(p.v) * k, reais(p.v), `${nome} em ${mes(a + p.i)}`, ant && varia(ant.v, p.v) != null && `${pct(varia(ant.v, p.v))} sobre ${mes(a + ant.i)}`);
  };
  const some = () => { cur.setAttribute("visibility", "hidden"); semDica(); };
  cx.onpointermove = cx.onpointerdown = e => { const r = s.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width; let m = 0; pts.forEach((p, j) => { if (Math.abs(X(p.i) - x) < Math.abs(X(pts[m].i) - x)) m = j; }); mostra(m); };
  cx.onpointerleave = some; cx.onblur = some;
  cx.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); mostra(foco + d); } else if (e.key === "Escape") some(); };

  $("evo-tabela").replaceChildren(el("table", {},
    el("thead", {}, el("tr", {}, el("th", { class: "t" }, "Mês"), ...Object.values(METRICAS).map(m => el("th", {}, m)), el("th", {}, "Cooperativas"))),
    el("tbody", {}, ...pts.slice().reverse().map(p => el("tr", {}, el("td", { class: "t" }, mes(a + p.i)),
      ...Object.keys(METRICAS).map(m => el("td", {}, reais(lista.reduce((t, c) => t + (c.v[K[m]][a + p.i] || 0), 0)))), el("td", {}, nf(ativas(lista, a + p.i), 0)))))));
}

function desenhaRanking() {
  const a = ini(), k = K[est.metrica], base = filtra("coop"), nome = METRICAS[est.metrica].toLowerCase();
  let l = base.map(c => ({ c, v: c.v[k][ULT], d: varia(c.v[k][a], c.v[k][ULT]) })).filter(x => x.v != null);
  const cresc = est.rank !== "maiores";
  if (cresc) l = l.filter(x => x.d != null && x.c.v[k][a] >= MIN_RANK && (est.rank === "altas" ? x.d > 0 : x.d < 0));
  l.sort((x, y) => est.rank === "maiores" ? y.v - x.v : est.rank === "altas" ? y.d - x.d : x.d - y.d);
  $("ranking").replaceChildren(...l.slice(0, 5).map(({ c, v, d }, i) => el("li", {},
    el("button", { type: "button", title: c.r, onclick: () => { est.coop = c.id; desenha(); } },
      el("span", { class: "pos" }, String(i + 1)),
      el("span", {}, el("span", { class: "nome" }, c.n), el("small", {}, `${c.m}, ${c.uf}`)),
      el("span", { class: "val" }, reais(v), delta(el("small"), d, ""))))));
  if (!l.length) $("ranking").append(el("li", { class: "nota" }, "Nenhuma cooperativa neste critério."));
  $("nota-ranking").textContent = cresc
    ? `Por ${nome}, ${textoPeriodo()}. Só as que tinham ao menos R$ 100 mi. Incorporações podem inflar a alta.`
    : `Por ${nome} em ${mes(ULT)}. Variação ${textoPeriodo()}.`;
}

function desenhaDestaque(lista) {
  const a = ini(), cres = l => { const s = soma(l, "ativo"); return varia(s[a], s[ULT]); };
  const br = cres(COOPS), t = $("dest-titulo"), p = $("dest-texto"), b = $("dest-botao");
  const limpa = () => { est.uf = est.sis = est.coop = ""; desenha(); };
  if (est.coop || est.uf || est.sis) {
    const v = cres(lista), c = est.coop && lista[0];
    const quem = c ? c.n : [est.sis, est.uf && ESTADOS[est.uf]].filter(Boolean).join(", ");
    t.textContent = v == null ? "Sem base de comparação" : Math.abs(v - br) < .05 ? "No ritmo do Brasil" : v > br ? "Acima do ritmo do Brasil" : "Abaixo do ritmo do Brasil";
    p.textContent = v == null ? `${quem} não tem dados nas duas pontas do período.` : `Ativos de ${quem}: ${pct(v)} ${textoPeriodo()}. No país, a variação foi de ${pct(br)}.`;
    b.textContent = "Voltar ao Brasil"; b.onclick = limpa;
  } else {
    const go = COOPS.filter(c => c.uf === "GO"), v = cres(go), s = soma(go, "ativo")[ULT], tot = soma(COOPS, "ativo")[ULT];
    t.textContent = "Goiás em foco";
    p.textContent = `Cooperativas com sede em Goiás somam ${reais(s)}, ou ${nf(s / tot * 100, 1)}% do país. Variação ${textoPeriodo()}: ${pct(v)}, contra ${pct(br)} no Brasil.`;
    b.textContent = "Ver Goiás"; b.onclick = () => { est.uf = "GO"; desenha(); };
  }
}

function desenhaComposicao(lista) {
  const partes = [["emprestimos", "Empréstimos e descontos", "--s1"], ["financiamentos", "Financiamentos", "--s2"], ["rural", "Crédito rural", "--s3"], ["imobiliario", "Imobiliário", "--s4"]]
    .map(([k, n, c]) => ({ n, c, v: soma(lista, k)[ULT] }));
  const tot = partes.reduce((t, p) => t + p.v, 0);
  $("comp-nota").textContent = tot ? `${reais(tot)} em ${mes(ULT)}, por tipo de operação.` : "Sem operações de crédito no último mês.";
  const larg = $("seg").clientWidth || 300;
  $("seg").replaceChildren(...partes.filter(p => p.v > 0).map(p => {
    const f = p.v / tot, d = el("div", {}, f * larg > 38 ? nf(f * 100, 0) + "%" : "");
    d.style.cssText = `width:${f * 100}%;background:var(${p.c})${f * larg > 38 ? "" : ";padding:0"}`;
    comDica(d, () => [reais(p.v), p.n, `${nf(f * 100, 1)}% do crédito`]);
    return d;
  }));
  $("seg").setAttribute("aria-label", partes.map(p => `${p.n}: ${reais(p.v)}`).join("; "));
  $("seg-leg").replaceChildren(...partes.map(p => { const i = el("i"); i.style.background = `var(${p.c})`; return el("li", {}, i, el("span", {}, p.n), el("span", {}, reais(p.v))); }));
}

// ---------- lista ----------
function linhasLista() {
  const a = ini();
  return filtra().filter(c => c.v[0][ULT] != null).map(c => ({ c, n: c.n, uf: c.uf, s: c.s, ...Object.fromEntries(Object.keys(METRICAS).map(m => [m, c.v[K[m]][ULT]])), d: varia(c.v[0][a], c.v[0][ULT]) }));
}
const ordena = l => l.sort((x, y) => {
  const p = x[est.ordem], q = y[est.ordem];
  if (p == null || q == null) return (p == null) - (q == null);
  return (typeof p === "string" ? p.localeCompare(q, "pt-BR") : p - q) * (est.desc ? -1 : 1);
});
function desenhaLista() {
  const l = ordena(linhasLista()), cols = [["n", "Cooperativa", 1], ["uf", "UF", 1], ["s", "Sistema", 1], ...Object.entries(METRICAS), ["d", `Ativos ${textoPeriodo()}`]];
  $("lista-titulo").textContent = `${nf(l.length, 0)} ${l.length === 1 ? "cooperativa" : "cooperativas"} em ${mes(ULT)}`;
  const vis = est.todas ? l : l.slice(0, 50);
  $("tabela").replaceChildren(
    el("thead", {}, el("tr", {}, ...cols.map(([k, t, txt]) => el("th", { class: txt && "t", "aria-sort": est.ordem === k ? (est.desc ? "descending" : "ascending") : null },
      el("button", { type: "button", "data-c": k, onclick: () => { est.desc = est.ordem === k ? !est.desc : !txt; est.ordem = k; desenhaLista(); document.querySelector(`[data-c="${k}"]`).focus(); } }, t + (est.ordem === k ? (est.desc ? " ↓" : " ↑") : "")))))),
    el("tbody", {}, ...vis.map(x => el("tr", {},
      el("td", { class: "t", title: x.c.r }, el("button", { type: "button", onclick: () => { est.coop = x.c.id; vista("geral"); desenha(); } }, x.n)),
      el("td", { class: "t" }, x.uf), el("td", { class: "t" }, x.s), ...Object.keys(METRICAS).map(m => el("td", {}, reais(x[m]))), el("td", {}, x.d == null ? "n/d" : pct(x.d))))));
  $("mais").hidden = l.length <= 50; $("mais").textContent = est.todas ? "Mostrar só 50" : `Mostrar todas (${nf(l.length, 0)})`;
}
function baixaCsv() {
  const q = v => `"${String(v).replace(/"/g, '""')}"`, n = v => v == null ? "" : String(Math.round(v * 100) / 100).replace(".", ",");
  const linhas = [["CNPJ raiz", "Cooperativa", "Razão social", "Cidade", "UF", "Sistema", ...Object.values(METRICAS).map(m => m + " (R$ milhões)"), `Variação dos ativos ${textoPeriodo()} (%)`].map(q).join(";"),
    ...ordena(linhasLista()).map(x => [x.c.id, x.n, x.c.r, x.c.m, x.uf, x.s].map(q).concat(Object.keys(METRICAS).map(m => n(x[m])), n(x.d)).join(";"))];
  const a = el("a", { href: URL.createObjectURL(new Blob(["\ufeff" + linhas.join("\r\n")], { type: "text/csv" })), download: `cooperativas-${MESES[ULT]}.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- busca ----------
const limpaTxt = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const INDICE = COOPS.filter(c => c.v[0][ULT] != null).map(c => ({ c, t: limpaTxt(`${c.n} ${c.r} ${c.m} ${c.uf}`) })).sort((a, b) => b.c.v[0][ULT] - a.c.v[0][ULT]);
let achados = [], marcado = -1;
function sugere() {
  const q = limpaTxt($("busca").value).split(/\s+/).filter(Boolean), ul = $("sugestoes");
  achados = q.length ? INDICE.filter(x => q.every(p => x.t.includes(p))).slice(0, 8).map(x => x.c) : []; marcado = -1;
  ul.replaceChildren(...achados.map((c, i) => el("li", { role: "option", id: "op" + i, "aria-selected": "false", onpointerdown: e => { e.preventDefault(); escolhe(c); } }, c.n, el("small", {}, `${c.m}, ${c.uf} · ${reais(c.v[0][ULT])}`))));
  if (q.length && !achados.length) ul.append(el("li", {}, "Nada encontrado"));
  ul.hidden = !q.length; $("busca").setAttribute("aria-expanded", String(!ul.hidden)); $("busca").removeAttribute("aria-activedescendant");
}
function fecha() { $("sugestoes").hidden = true; $("busca").setAttribute("aria-expanded", "false"); }
function escolhe(c) { est.coop = c.id; $("busca").value = ""; fecha(); vista("geral"); desenha(); }
$("busca").addEventListener("input", sugere);
$("busca").addEventListener("blur", fecha);
$("busca").addEventListener("keydown", e => {
  if (e.key === "Escape") return fecha();
  if (e.key === "Enter" && achados.length) return escolhe(achados[Math.max(0, marcado)]);
  const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d || !achados.length) return;
  e.preventDefault(); marcado = (marcado + d + achados.length) % achados.length;
  [...$("sugestoes").children].forEach((li, i) => { li.classList.toggle("ativo", i === marcado); li.setAttribute("aria-selected", String(i === marcado)); });
  $("busca").setAttribute("aria-activedescendant", "op" + marcado);
});

// ---------- tela ----------
function vista(v) {
  for (const s of ["geral", "lista", "sobre"]) $(s).hidden = s !== v;
  $("filtros").hidden = v === "sobre";
  document.querySelectorAll("nav button").forEach(b => b.dataset.vista === v ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
}

function desenha() {
  const lista = filtra(), a = ini(), c = est.coop && lista[0];
  $("recorte").textContent = c ? `| ${c.n}` : est.uf ? noUf(est.uf) : "no Brasil";
  $("subtitulo").textContent = c ? `${c.m}, ${c.uf} · ${c.s} · dados de ${mes(ULT)}` : `${est.sis ? est.sis + " · " : ""}Dados públicos do Banco Central até ${mes(ULT)}`;
  $("limpar").hidden = !(est.uf || est.sis || est.coop);
  $("uf").value = est.uf; $("sis").value = est.sis;
  botoes("periodo", PERIODOS, est.periodo, v => est.periodo = v);

  const at = soma(lista, "ativo");
  $("heroi").textContent = reais(at[ULT]);
  delta($("heroi-delta"), varia(at[a], at[ULT]), textoPeriodo());
  desenhaDestaque(lista);
  botoes("modo-ranking", [["maiores", "Maiores"], ["altas", "Altas"], ["quedas", "Quedas"]], est.rank, v => est.rank = v);
  desenhaRanking();

  const n0 = ativas(lista, a), n1 = ativas(lista, ULT);
  $("azulejos").replaceChildren(...["credito", "depositos", "patrimonio"].map(m => {
    const s = soma(lista, m);
    return el("button", { type: "button", class: "azulejo", title: "Mostrar no gráfico", onclick: () => { est.metrica = m; desenha(); $("evo").scrollIntoView({ block: "nearest" }); } },
      el("span", {}, METRICAS[m]), el("strong", {}, reais(s[ULT])), delta(el("span"), varia(s[a], s[ULT]), ""));
  }), el("div", { class: "azulejo" }, el("span", {}, "Cooperativas"), el("strong", {}, nf(n1, 0)),
    el("span", { class: "delta" }, n1 === n0 ? `igual a ${mes(a)}` : `${nf(Math.abs(n1 - n0), 0)} ${n1 > n0 ? "a mais" : "a menos"} que em ${mes(a)}`)));

  botoes("metrica", Object.entries(METRICAS), est.metrica, v => est.metrica = v);
  desenhaEvolucao(lista);
  $("evo").hidden = est.tabela; $("evo-nota").hidden = est.tabela; $("evo-tabela").hidden = !est.tabela;
  $("alterna-tabela").textContent = est.tabela ? "Ver gráfico" : "Ver tabela"; $("alterna-tabela").setAttribute("aria-pressed", String(est.tabela));

  const uf = agrupa(filtra("uf"), "uf", est.metrica), sis = agrupa(filtra("sis"), "s", est.metrica);
  const tot = l => l.reduce((t, p) => t + p[1], 0);
  let ufv = est.todosUf ? uf : uf.slice(0, 8);
  const sel = uf.find(p => p[0] === est.uf); if (sel && !ufv.includes(sel)) ufv = [...ufv, sel];
  $("todos-uf").hidden = uf.length <= 8; $("todos-uf").textContent = est.todosUf ? "Ver menos" : `Ver os ${uf.length}`;
  $("nota-uf").textContent = `${METRICAS[est.metrica]} em ${mes(ULT)}. Clique para filtrar.`;
  desenhaBarras("b-uf", ufv, "uf", tot(uf), k => ESTADOS[k] || k);
  $("b-sis").style.setProperty("--rot", "68px");
  desenhaBarras("b-sis", sis, "sis", tot(sis), k => k);
  desenhaComposicao(lista);
  desenhaLista();
}

// ---------- início ----------
const opt = (v, t) => el("option", { value: v }, t);
$("uf").append(opt("", "Todos"), ...[...new Set(COOPS.map(c => c.uf))].sort((a, b) => (ESTADOS[a] || a).localeCompare(ESTADOS[b] || b, "pt-BR")).map(u => opt(u, ESTADOS[u] || u)));
$("sis").append(opt("", "Todos"), ...[...new Set(COOPS.map(c => c.s))].sort((a, b) => (a === "Outras") - (b === "Outras") || a.localeCompare(b)).map(s => opt(s, s)));
$("uf").onchange = e => { est.uf = e.target.value; est.coop = ""; desenha(); };
$("sis").onchange = e => { est.sis = e.target.value; est.coop = ""; desenha(); };
$("limpar").onclick = () => { est.uf = est.sis = est.coop = ""; desenha(); $("uf").focus(); };
$("todos-uf").onclick = () => { est.todosUf = !est.todosUf; desenha(); };
$("alterna-tabela").onclick = () => { est.tabela = !est.tabela; desenha(); };
$("mais").onclick = () => { est.todas = !est.todas; desenhaLista(); };
$("csv").onclick = baixaCsv;
$("ver-lista").onclick = () => { vista("lista"); scrollTo(0, 0); };
document.querySelectorAll("nav button").forEach(b => b.onclick = () => { vista(b.dataset.vista); if (b.dataset.vista === "geral") desenha(); scrollTo(0, 0); });
$("atualizado").textContent = `Última base: ${mes(ULT)}`;
let larguraAnt = innerWidth, espera;
addEventListener("resize", () => { if (innerWidth !== larguraAnt) { larguraAnt = innerWidth; clearTimeout(espera); espera = setTimeout(desenha, 120); } });
addEventListener("scroll", semDica, { passive: true });
desenha();
