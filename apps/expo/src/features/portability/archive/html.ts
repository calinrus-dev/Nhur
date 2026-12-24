import { isContentRating, isPlainRating, parseRichText, ratingText, type ThemeSpec } from "@nhur/domain";
import { resolveGlowTheme, validHex } from "@nhur/ui";

const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" };
/** Everything that a person wrote goes through here, also inside attributes. */
export const esc = (value: unknown) => String(value ?? "").replace(/[&<>"'`]/g, (char) => entities[char]);
export const webAddress = (value: unknown): string | null => (typeof value === "string" && value.length <= 2048 && /^https:\/\/[^\s"'<>`]+$/i.test(value) ? value : null);
/** Link to another page, which only opens if someone touches it. */
export const outside = (url: unknown, label: string) => {
  const address = webAddress(url);
  return address ? `<a href="${esc(address)}" rel="noopener noreferrer nofollow" target="_blank">${label}</a>` : label;
};
export const inkOf = (value: unknown) => (typeof value === "string" && validHex(value) ? ` style="color:${value}"` : "");

/** Text of a message, with its bold, links and hidden parts. */
export function richHtml(text: string): string {
  return parseRichText(text).map((span) => {
    let html = esc(span.text).replace(/\n/g, "<br>");
    if (span.link) html = span.link.startsWith("nhur:") ? "Enlace de Nhur" : outside(span.link, html);
    if (span.mention || span.tag) html = `<b class="marca">${html}</b>`;
    if (span.bold) html = `<strong>${html}</strong>`;
    if (span.italic) html = `<em>${html}</em>`;
    return span.spoiler === undefined ? html : `<span class="oculto" tabindex="0" title="Toca para leerlo">${html}</span>`;
  }).join("");
}

/** What carried a warning keeps it: it opens with a touch, as in Nhur. */
export const warned = (rating: unknown, html: string) =>
  html && isContentRating(rating) && !isPlainRating(rating) ? `<details class="caja"><summary>${esc(ratingText(rating))}</summary>${html}</details>` : html;

/** The only script of the pages. It never changes, so its print goes in the policy of each page and nothing else can run. */
export const SEARCH_SCRIPT = `(function(){var q=document.getElementById("buscar");if(!q)return;var out=document.getElementById("hallados");var items=[].slice.call(document.querySelectorAll("[data-item]"));function plain(t){return t.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase()}var words=items.map(function(i){return plain(i.textContent)});q.parentNode.hidden=false;q.addEventListener("input",function(){var w=plain(q.value).split(/\\s+/).filter(Boolean),n=0;items.forEach(function(item,k){var yes=w.every(function(p){return words[k].indexOf(p)>=0});item.hidden=!yes;if(yes)n++});document.body.classList.toggle("buscando",w.length>0);out.textContent=w.length?(n===1?"1 resultado":n+" resultados"):""})})();`;

export interface PageLook { css: string; scriptHash: string }
const fonts: Record<string, string> = {
  serif: "Georgia,'Times New Roman',serif", fantasy: "Georgia,'Palatino Linotype',serif", mono: "ui-monospace,Menlo,Consolas,monospace", pixel: "ui-monospace,Menlo,Consolas,monospace",
};
export function pageLook(spec: ThemeSpec | undefined, scriptHash: string): PageLook {
  const theme = resolveGlowTheme([spec], { effects: { glass: true, glow: true, motion: false }, reduceMotion: true });
  const round = theme.radius.lg;
  return {
    scriptHash,
    css: `:root{color-scheme:${theme.scheme};--a:${theme.accent};--b:${theme.accentAlt};--ai:${theme.accentInk};--on:${theme.onAccent};--c:${theme.canvas};--s:${theme.surface};--r:${theme.raised};--i:${theme.ink};--m:${theme.inkMuted};--l:${theme.lineStrong};--w:${theme.wash};--d:${fonts[theme.font] ?? "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif"};--rd:${round}px}
*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;background:radial-gradient(90% 420px at 50% 0,var(--w),transparent) no-repeat var(--c);color:var(--i);font:17px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overflow-wrap:anywhere}
main{max-width:760px;margin:0 auto;padding:28px 18px 80px}h1,h2,h3{font-family:var(--d);line-height:1.2;text-wrap:balance}h1{font-size:2.1rem;margin:.3em 0}h2{font-size:1.4rem;margin:2em 0 .6em}h3{font-size:1.1rem;margin:1.4em 0 .4em}
a{color:var(--ai)}img{max-width:100%;height:auto;border-radius:var(--rd);display:block}figure{margin:1em 0}figcaption,.dato{color:var(--m);font-size:.86rem}nav.ruta{font-size:.9rem;color:var(--m)}.portada{width:100%;max-height:340px;object-fit:cover}
.lista{list-style:none;padding:0;margin:0;display:grid;gap:8px}.lista a{display:block;padding:12px 16px;border-radius:var(--rd);background:var(--s);border:1px solid var(--l);color:inherit;text-decoration:none}.lista a:hover,.lista a:focus-visible{border-color:var(--a)}.lista b{display:block}
.busca{position:sticky;top:0;padding:10px 0;background:var(--c);z-index:1}.busca input{width:100%;font:inherit;padding:11px 16px;border-radius:99px;border:1px solid var(--l);background:var(--s);color:inherit}
.caja{padding:14px 16px;border-radius:var(--rd);background:var(--s);border:1px solid var(--l);margin:1em 0}blockquote{margin:1em 0;padding:.2em 0 .2em 16px;border-left:3px solid var(--a);font-style:italic}pre{overflow:auto;padding:14px;border-radius:var(--rd);background:var(--s);white-space:pre-wrap}table{border-collapse:collapse;width:100%;font-size:.94rem}td,th{border:1px solid var(--l);padding:7px 10px;text-align:left;vertical-align:top}hr{border:0;height:1px;background:var(--l);margin:2em 0}
.columnas{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}.galeria{display:grid;gap:8px;grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}.barra{height:8px;border-radius:9px;background:var(--l);overflow:hidden}.barra i{display:block;height:100%;background:linear-gradient(90deg,var(--a),var(--b))}.etiqueta{display:inline-block;padding:2px 11px;border-radius:99px;background:var(--w);font-size:.86rem;margin:0 6px 6px 0}
.oculto{background:var(--i);color:transparent;border-radius:4px;cursor:pointer}.oculto *{color:transparent}.oculto:focus,.oculto:hover{background:var(--w);color:inherit}.oculto:focus *,.oculto:hover *{color:inherit}.marca{color:var(--ai);font-weight:600}
.dia{text-align:center;color:var(--m);font-size:.84rem;margin:22px 0 10px}.buscando .dia{display:none}.m{display:flex;flex-direction:column;align-items:flex-start;margin:3px 0}.m.yo{align-items:flex-end}.m .quien{font-size:.84rem;font-weight:600;margin:10px 4px 2px}.globo{max-width:82%;padding:9px 14px;border-radius:18px;background:var(--s);border:1px solid var(--l)}.yo .globo{background:var(--w);border-color:transparent}.globo p{margin:0}.cita{border-left:2px solid var(--a);padding-left:9px;margin-bottom:5px;color:var(--m);font-size:.88rem}.pie{color:var(--m);font-size:.76rem;margin:1px 6px}
.relato{font-family:var(--d);font-size:1.1rem;line-height:1.75}.relato .voz{font-weight:700;margin:1.6em 0 .1em}.relato p{margin:.35em 0}.relato .narra{font-style:italic;color:var(--m)}.relato .fuera,.relato .tirada{font:.86rem/1.5 system-ui,sans-serif;color:var(--m);padding-left:14px;border-left:2px solid var(--l)}
.pasos{display:flex;justify-content:space-between;gap:12px;margin:28px 0}footer{margin-top:60px;color:var(--m);font-size:.84rem}
@media print{:root{--c:#fff;--s:#fff;--r:#fff;--i:#111;--m:#444;--l:#bbb;--w:#f1f1f4;--ai:#111}body{background:#fff;font-size:11pt}.busca,nav.ruta,.pasos{display:none}.globo,figure,.caja,.lista a{break-inside:avoid}h2,h3,.voz{break-after:avoid}}`,
  };
}

/** `body` is already HTML. The policy forbids any address outside the folder of the copy. */
export function page(look: PageLook, { title, up, crumbs = [], body, search = false }: { title: string; up: string; crumbs?: string[]; body: string; search?: boolean }): string {
  const policy = `default-src 'none'; img-src 'self' file: data:; media-src 'self' file:; style-src 'unsafe-inline'; script-src 'sha256-${look.scriptHash}'; base-uri 'none'; form-action 'none'`;
  const trail = up ? `<nav class="ruta"><a href="${up}index.html">Índice</a>${crumbs.map((crumb) => ` · ${esc(crumb)}`).join("")}</nav>` : "";
  const box = search ? `<div class="busca" hidden><input id="buscar" type="search" placeholder="Buscar en esta página" aria-label="Buscar en esta página"><span id="hallados" class="dato" role="status"></span></div>` : "";
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>${esc(title)}</title><style>${look.css}</style></head>
<body><main>${trail}<h1>${esc(title)}</h1>${box}${body}<footer>Copia hecha con Nhur.</footer></main>${search ? `<script>${SEARCH_SCRIPT}</script>` : ""}</body></html>`;
}
