// Visor 3D del fondo: cinco versiones sobre los mismos ejes (x = ancho, y = de la casa hacia el fondo, z = alto).
// En three.js: X = x, Y = z, Z = -y. Medidas en metros. Cada version se baja la primera vez que se elige.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const PESO = { hoy: 1331000, quincho: 1473000, living: 2090000, mesa: 2431000, selva: 2238000 };
const NOMBRE = { hoy: 'Hoy', quincho: 'Solo el quincho', living: 'El living', mesa: 'La mesa larga', selva: 'La selva' };
const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
const enCelu = matchMedia('(pointer: coarse)').matches;

const VISTAS = {
  arriba: { p: [-6.3, 9.3, -4.7], t: [4.8, .1, -5.5] },
  casa: { p: [.9, 1.72, -.35], t: [5.2, 1.05, -6.4], patio: true },
  fondo: { p: [2.1, 1.9, -10.1], t: [5.6, 1.1, -5.2], patio: true },
  adentro: { p: [7.45, 1.62, -5.2], t: [7.82, 1.48, -6.55], adentro: true },
  parrilla: { p: [7.36, 1.55, -6.8], t: [8.44, 1.28, -6.0], adentro: true },
  planta: { p: [4.85, 19, -5.05], t: [4.85, 0, -5.1], cenital: true },
};

const GLSL = `
varying vec3 vP; varying vec3 vN0;
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ns(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fb(vec3 p){ return ns(p) * .55 + ns(p * 2.1) * .3 + ns(p * 4.3) * .15; }
vec2 cara(){ vec3 a = abs(vN0); return a.z > .5 ? vP.xy : (a.x > .5 ? vP.yz : vP.xz); }
float junta(vec2 q, vec2 c, float m){ vec2 f = abs(fract(q / c) - .5) * c; vec2 d = c * .5 - f; vec2 w = fwidth(q) + 1e-4;
  vec2 l = 1. - smoothstep(vec2(m), vec2(m) + w * 1.2, d); vec2 k = clamp(1.4 - w / c * 5., 0., 1.); return max(l.x * k.x, l.y * k.y); }
`;
const DIB = {
  tile: t => `vec2 q = cara(), c = vec2(${f(t[1])}, ${f(t[2])}); float k = h3(vec3(floor(q / c), 3.)); diffuseColor.rgb *= .93 + .1 * k; diffuseColor.rgb *= 1. - .3 * junta(q, c, ${f(t[3])});`,
  trav: () => `vec2 q = cara(), c = vec2(1.2, .6); float k = h3(vec3(floor(q / c), 5.)); diffuseColor.rgb *= .9 + .1 * k + .12 * (fb(vP * vec3(1.2, 7., 9.)) - .5); diffuseColor.rgb *= 1. - .22 * junta(q, c, .002);`,
  plank: t => `vec2 q = ${t[1] === 'y' ? 'vP.xy' : 'vP.yx'}, c = vec2(${f(t[2])}, ${f(t[3])}); q.y += floor(q.x / c.x) * .73; float k = h3(vec3(floor(q / c), 1.)); diffuseColor.rgb *= .8 + .3 * k + .22 * (fb(vec3(q.x * 22., q.y * 1.6, 1.)) - .5); diffuseColor.rgb *= 1. - .35 * junta(q, c, .0015);`,
  wood: t => `diffuseColor.rgb *= 1. + .5 * (fb(vP * ${{ x: 'vec3(1.2,14.,14.)', y: 'vec3(14.,1.2,14.)', z: 'vec3(14.,14.,1.2)' }[t[1]]}) - .5);`,
  slat: () => `diffuseColor.rgb *= .78 + .4 * h3(vec3(floor(vP.x / .1015), 2., 2.)) + .3 * (fb(vP * vec3(16., 16., 1.1)) - .5);`,
  parquet: t => `vec2 q = vP.xy / ${f(t[1])}; float k = h3(vec3(floor(q), 1.)); diffuseColor.rgb *= .74 + .45 * k + .3 * (fb(vP * 9.) - .5);`,
  noise: t => `diffuseColor.rgb *= 1. + ${f(Math.min(.3, t[2]) * 1.5)} * (fb(vP * ${f(Math.min(t[1], 24))}) - .5);`,
  vein: () => `vec3 w = vP * vec3(1., 1., 1.) + .35 * fb(vP * 3.1); float v = abs(fb(w * vec3(1.9, 1.1, 1.5)) - .5); float g = smoothstep(.3, .7, ns(vP * 1.3 + 7.)); diffuseColor.rgb = mix(diffuseColor.rgb * vec3(.62, .57, .5), diffuseColor.rgb, min(1., smoothstep(0., .014, v) + g * .75));`,
  ledge: () => `vec2 q = cara(); float r = floor(q.y * 14.); float k = h3(vec3(floor(q.x * 2.9 + r * .37), r, 4.)); diffuseColor.rgb *= .74 + .42 * k;`,
  travs: t => `vec2 q = cara() / ${f(t[1])}; float k = h3(vec3(floor(q), 1.)); diffuseColor.rgb *= .8 + .28 * k + .26 * (fb(vP * vec3(26., 1.8, 1.)) - .5);`,
  brickv: t => `vec2 c = vec2(${f(t[1])}, ${f(t[2])}); vec2 q = vec2(vP.x + vP.y, vP.z); q.x += .5 * c.x * mod(floor(q.y / c.y), 2.); float k = h3(vec3(floor(q / c), 6.)); diffuseColor.rgb *= .74 + .3 * k; diffuseColor.rgb = mix(diffuseColor.rgb, ${rgb(t[4])}, junta(q, c, ${f(t[3])}));`,
  voro: t => `vec2 q = cara() * ${f(t[1])}; q += .3 * (vec2(ns(vP * ${f(t[1] * 1.3)}), ns(vP * ${f(t[1] * 1.3)} + 9.)) - .5); vec2 b = floor(q), fr = fract(q); float d1 = 9., d2 = 9.; vec2 id = b;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); vec2 o = vec2(h3(vec3(b + g, 1.)), h3(vec3(b + g, 2.))); float d = length(g + o - fr); if (d < d1) { d2 = d1; d1 = d; id = b + g; } else if (d < d2) d2 = d; }
    float k = h3(vec3(id, 3.)) * ${f(t[3].length)}; vec3 col = ${rgb(t[3][0])};${t[3].slice(1).map((c, i) => ` if (k > ${i + 1}.) col = ${rgb(c)};`).join('')}
    float an = fwidth(q.x) + fwidth(q.y); diffuseColor.rgb = mix(${rgb(t[4])}, col * (.88 + .24 * fb(vP * 7.)), clamp(smoothstep(0., ${f(t[2] * t[1])} + an, d2 - d1) + an * 1.5, 0., 1.));`,
  leaf: () => `diffuseColor.rgb *= .62 + .75 * ns(vP * 4.);`,
  sheer: () => ``,
};
function rgb(h) { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; }
function f(n) { const s = String(n); return s.includes('.') || s.includes('e') ? s : s + '.'; }

const cont = document.getElementById('visor'), lienzo = document.getElementById('lienzo'), avisoEl = document.getElementById('aviso');
const barra = document.getElementById('barra'), corte = document.getElementById('corte'), bNoche = document.getElementById('noche'), bGrande = document.getElementById('grande'), bTecho = document.getElementById('techo'), rotulo = document.getElementById('rotulo');

let R, S, C, K, sol, cielo, puntos = [], envDia, envNoche, marco, md, luces;
const mats = {}, capas = {}, planos = {}, bajando = {};
// de -> a: lo que se ve del corte hacia el fondo y lo que se ve del corte hacia la casa
const st = { de: 'hoy', a: 'quincho', corte: 0, techo: 0, noche: 0, vuelo: null, pedido: false, listo: false, tocado: false };

async function bajar(url, sube) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' ' + r.status);
  if (!r.body) return r.json();
  const lee = r.body.getReader(), partes = [];
  for (;;) { const { done, value } = await lee.read(); if (done) break; partes.push(value); sube(value.length); }
  return JSON.parse(await new Blob(partes).text());
}
const deB64 = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };

function material(id, d, version) {
  const base = { clippingPlanes: [planos[version]], clipShadows: true };
  let m;
  if (d.x === 'glass') m = new THREE.MeshStandardMaterial({ ...base, color: 0xdfeeee, roughness: .04, metalness: .1, transparent: true, opacity: .16, depthWrite: false, envMapIntensity: 2 });
  else if (d.x === 'water') { m = new THREE.MeshStandardMaterial({ ...base, color: 0x57c3cb, roughness: .06, metalness: 0, transparent: true, opacity: .62, depthWrite: false, emissive: 0x2fc7d3, emissiveIntensity: 0, envMapIntensity: 1.6 }); m.userData.noche = .75; }
  else if (d.x === 'waterf') m = new THREE.MeshStandardMaterial({ ...base, color: 0xe8fbff, roughness: .1, transparent: true, opacity: .5, depthWrite: false });
  else if (d.x === 'mirror') m = new THREE.MeshStandardMaterial({ ...base, color: 0xdfe5e6, roughness: .06, metalness: 1 });
  else if (d.e) { m = new THREE.MeshStandardMaterial({ ...base, color: d.c, emissive: d.c, emissiveIntensity: .5 }); m.userData.noche = Math.min(3.2, .5 + d.e * .28); m.userData.dia = Math.min(.55, d.e); }
  else {
    const k = d.t && d.t[0], hoja = k === 'leaf';
    if (id === 'ctx') d = { ...d, c: '#a9b1ad' };
    m = new THREE.MeshStandardMaterial({ ...base, color: d.c, roughness: d.r, metalness: Math.min(d.m, .75), side: hoja || k === 'sheer' ? THREE.DoubleSide : THREE.FrontSide });
    if (['muroh', 'muroin', 'arena', 'cal', 'cal2', 'porce', 'linen', 'offw', 'blancom'].includes(id)) m.envMapIntensity = .55;
    if (id === 'ctx' || id === 'ctxw') { m.transparent = true; m.opacity = .4; } // vecinos translucidos: dan contexto sin tapar el patio
    if (k === 'sheer') { m.transparent = true; m.opacity = .72; }
    if (id === 'pooltile') { m.emissive.set(0x35c4cf); m.emissiveIntensity = 0; m.userData.noche = .55; }
    if (k && DIB[k]) {
      m.onBeforeCompile = s => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = vec3(position.x, -position.z, position.y) / 700.; vN0 = vec3(normal.x, -normal.z, normal.y);');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL).replace('#include <color_fragment>', '#include <color_fragment>\n{' + DIB[k](d.t) + '}');
      };
      m.customProgramCacheKey = () => id;
    }
  }
  return m;
}

function armar(v, datos) {
  planos[v] = new THREE.Plane(new THREE.Vector3(0, 0, 1), 999); mats[v] = {}; const cs = {};
  for (const o of datos.meshes) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(deB64(o.p, Int16Array), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(deB64(o.n, Int8Array), 3, true));
    g.setIndex(new THREE.BufferAttribute(deB64(o.i, o.b ? Uint32Array : Uint16Array), 1));
    const m = mats[v][o.m] ||= material(o.m, md[o.m], v), me = new THREE.Mesh(g, m), vidrio = m.transparent;
    me.scale.setScalar(1 / datos.s); me.castShadow = !vidrio && o.l !== 'site' && o.l !== 'floor' && !md[o.m].e; me.receiveShadow = !vidrio;
    if (md[o.m].x === 'glass') me.renderOrder = 2;
    (cs[o.l] ||= S.add(new THREE.Group()).children.at(-1)).add(me);
  }
  for (const G of Object.values(cs)) G.visible = false;
  capas[v] = cs;
}
function traer(v, sube = () => {}) { return bajando[v] ||= bajar(v + '.json', sube).then(d => { armar(v, d); }).catch(e => { delete bajando[v]; throw e; }); }

function ambiente(arriba, medio, abajo, foco) {
  const e = new THREE.Scene(), g = new THREE.SphereGeometry(10, 32, 24), c = [], p = g.attributes.position, a = new THREE.Color(arriba), b = new THREE.Color(medio), d = new THREE.Color(abajo), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 10; t.copy(b).lerp(y > 0 ? a : d, Math.min(1, Math.abs(y) * (y > 0 ? 1.5 : 5))); c.push(t.r, t.g, t.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  e.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  if (foco) { const s = new THREE.Mesh(new THREE.SphereGeometry(1.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(foco).multiplyScalar(14) })); s.position.set(-5, 6, 5); e.add(s); }
  const pm = new THREE.PMREMGenerator(R), r = pm.fromScene(e, .03).texture; pm.dispose(); return r;
}

const DIA = new THREE.Color(0xd3e2e8), NOCHE = new THREE.Color(0x1a2b3d);
function aplicar() {
  const n = st.noche, y = st.corte < .001 ? -999 : st.corte > .999 ? 999 : -1.4 + st.corte * 13;
  if (planos[st.a]) { planos[st.a].normal.set(0, 0, 1); planos[st.a].constant = y; }
  if (planos[st.de]) { planos[st.de].normal.set(0, 0, -1); planos[st.de].constant = -y; }
  S.background.copy(DIA).lerp(NOCHE, n); S.fog.color.copy(S.background);
  S.environment = n > .5 ? envNoche : envDia; S.environmentIntensity = n > .5 ? .5 : .42;
  sol.intensity = 3.1 * (1 - n) + .45 * n; sol.color.set(n > .5 ? 0x9db9e8 : 0xffe7c8); cielo.intensity = .5 * (1 - n) + .34 * n; R.toneMappingExposure = 1 + .12 * n;
  const quien = st.corte > .5 ? st.a : st.de, L = [...(luces[quien] || [])].sort((p, q) => q[3] - p[3]);
  puntos.forEach((p, i) => { const l = L[i]; if (!l) { p.intensity = 0; return; } p.position.set(l[0], l[2], -l[1]); p.intensity = (.1 + n) * l[3] * .3 * ((quien === st.a ? l[1] < y : l[1] > y) ? 1 : 0); });
  for (const [v, cs] of Object.entries(capas)) {
    const ve = v === st.a ? st.corte > .001 : v === st.de ? st.corte < .999 : false;
    for (const [l, G] of Object.entries(cs)) { G.visible = ve && (l !== 'roof' || st.techo < .995); if (l === 'roof') G.position.y = st.techo * st.techo * 7; }
    if (ve) for (const m of Object.values(mats[v])) if (m.userData.noche) m.emissiveIntensity = (m.userData.dia || 0) * (1 - n) + m.userData.noche * n;
  }
  marco.visible = st.corte > .02 && st.corte < .98; marco.position.z = -y;
  R.shadowMap.needsUpdate = true; pedir();
}

function pedir() { if (!st.pedido) { st.pedido = true; requestAnimationFrame(cuadro); } }
function cuadro(t) {
  st.pedido = false; let sigue = false;
  if (st.vuelo) {
    const v = st.vuelo; v.t0 ??= t; const u = Math.min(1, (t - v.t0) / v.ms), e = u < .5 ? 4 * u ** 3 : 1 - ((-2 * u + 2) ** 3) / 2;
    C.position.lerpVectors(v.p0, v.p1, e); K.target.lerpVectors(v.q0, v.q1, e);
    if (u >= 1) { st.vuelo = null; K.enabled = true; limites(v.v); } sigue = true;
  }
  for (const k of ['corte', 'techo', 'noche']) {
    const a = st['a_' + k]; if (!a) continue;
    a.t0 ??= t; const u = Math.min(1, (t - a.t0) / a.ms), e = u < .5 ? 2 * u * u : 1 - ((-2 * u + 2) ** 2) / 2;
    st[k] = a.de + (a.a - a.de) * e; if (u >= 1) { st['a_' + k] = null; a.fin?.(); } if (k === 'corte') dice(); aplicar(); sigue = true;
  }
  if (K.update()) sigue = true;
  R.render(S, C); if (sigue) pedir();
}
function ir(k, a, ms, fin) { if (calmo) { st[k] = a; fin?.(); if (k === 'corte') dice(); aplicar(); return; } st['a_' + k] = { de: st[k], a, ms, fin }; pedir(); }
function dice() {
  if (st.de === 'hoy') corte.value = Math.round(st.corte * 1000);
  const p = Math.round(st.corte * 100); corte.setAttribute('aria-valuetext', p < 2 ? 'Hoy' : p > 98 ? NOMBRE[st.a] : p + ' % de ' + NOMBRE[st.a]);
}
function marcar(v) { document.querySelectorAll('[data-version]').forEach(b => b.setAttribute('aria-pressed', b.dataset.version === v)); if (v !== 'hoy') rotulo.textContent = NOMBRE[v]; }
async function elegir(v, ms = 2600) {
  if (!st.listo) return; st.pedida = v; marcar(v);
  if (v === 'hoy') { if (st.de !== 'hoy') { st.a_corte = null; st.de = 'hoy'; aplicar(); } ir('corte', 0, ms); return; }
  if (v === st.a && st.de === 'hoy') { ir('corte', 1, ms); return; }
  const b = document.querySelector(`[data-version=${v}]`);
  if (!capas[v]) { b.setAttribute('aria-busy', 'true'); try { await traer(v); } catch (e) { console.error(e); b.removeAttribute('aria-busy'); return; } b.removeAttribute('aria-busy'); }
  if (st.pedida !== v) return;
  st.a_corte = null; st.de = st.corte > .5 ? st.a : 'hoy'; st.a = v; st.corte = 0; aplicar();
  ir('corte', 1, ms, () => { st.de = 'hoy'; });
}

function limites(v = {}) {
  K.minDistance = v.adentro ? .3 : 1.2; K.maxDistance = v.adentro ? 3 : 30; K.maxPolarAngle = v.adentro ? 2.1 : 1.54; K.rotateSpeed = v.adentro ? -.32 : .75; K.enablePan = !v.adentro && !enCelu;
}
function vista(n, ya) {
  const v = VISTAS[n]; if (!v) return;
  document.querySelectorAll('[data-vista]').forEach(b => b.setAttribute('aria-pressed', b.dataset.vista === n));
  const t = new THREE.Vector3(...v.t), p = new THREE.Vector3(...v.p);
  if (v.cenital) p.setY(C.aspect < 1 ? 11.6 / C.aspect / .975 : 19); else if (n === 'arriba') p.sub(t).multiplyScalar(Math.max(1, Math.pow(1.7 / C.aspect, .62))).add(t);
  K.minDistance = .1; K.maxDistance = 90; K.maxPolarAngle = 3; K.enabled = false;
  if (v.cenital || (n === 'arriba' && st.techo > .5)) ponerTecho(true, 900); else if (v.adentro || v.patio) ponerTecho(false, 700);
  if (ya || calmo) { C.position.copy(p); K.target.copy(t); K.enabled = true; limites(v); K.update(); pedir(); return; }
  st.vuelo = { p0: C.position.clone(), p1: p, q0: K.target.clone(), q1: t, ms: 1600, v }; pedir();
}
function ponerTecho(fuera, ms = 1100) { bTecho.setAttribute('aria-pressed', fuera); ir('techo', fuera ? 1 : 0, ms); }

function medir() {
  const w = lienzo.clientWidth, h = lienzo.clientHeight; if (!w || !h) return;
  R.setPixelRatio(Math.min(devicePixelRatio || 1, enCelu ? 1.6 : 2)); R.setSize(w, h, false); C.aspect = w / h; C.fov = C.aspect < 1 ? 52 : 40; C.updateProjectionMatrix(); pedir();
}

async function empezar() {
  let tot = 0; const meta = PESO.hoy + PESO.quincho;
  const sube = n => { tot += n; const p = Math.min(99, Math.round(tot / meta * 100)); barra.style.width = p + '%'; avisoEl.firstElementChild.textContent = 'Bajando el modelo, ' + p + ' %'; };
  R = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, powerPreference: 'high-performance' });
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false; R.localClippingEnabled = true; R.toneMapping = THREE.ACESFilmicToneMapping;
  S = new THREE.Scene(); S.background = new THREE.Color(DIA); S.fog = new THREE.Fog(DIA, 30, 70);
  C = new THREE.PerspectiveCamera(40, 1.6, .06, 120);
  K = new OrbitControls(C, lienzo); K.enableDamping = !calmo; K.dampingFactor = .08; K.enableZoom = false; lienzo.style.touchAction = 'pan-y';
  K.addEventListener('change', pedir); K.addEventListener('start', () => { st.tocado = true; });
  sol = new THREE.DirectionalLight(0xffe7c8, 3); sol.position.set(-4.9, 16.7, 9); sol.target.position.set(4.8, 0, -5.3); sol.castShadow = true;
  sol.shadow.mapSize.setScalar(enCelu ? 2048 : 4096); Object.assign(sol.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 48 }); sol.shadow.bias = -.0004; sol.shadow.normalBias = .025; sol.shadow.radius = 3;
  cielo = new THREE.HemisphereLight(0xdceaf2, 0xb9a88e, .5); S.add(sol, sol.target, cielo);
  puntos = Array.from({ length: 9 }, () => { const p = new THREE.PointLight(0xffc98c, 0, 5.5, 1.6); S.add(p); return p; });
  envDia = ambiente(0xa8c4d6, 0xf3f1ea, 0xc4b59d, 0xfff0d8); envNoche = ambiente(0x15304a, 0x4c5f72, 0x2a2a2c);
  const c = [[-.2, 0], [9.9, 0], [9.9, 3.7], [-.2, 3.7]].map(([x, y]) => new THREE.Vector3(x, y, 0));
  marco = new THREE.Group(); marco.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(c), new THREE.LineBasicMaterial({ color: 0xffb627 })));
  const pan = new THREE.Mesh(new THREE.PlaneGeometry(10.1, 3.7), new THREE.MeshBasicMaterial({ color: 0xffb627, transparent: true, opacity: .13, side: THREE.DoubleSide, depthWrite: false })); pan.position.set(4.85, 1.85, 0); marco.add(pan); S.add(marco);
  [md, luces] = await Promise.all([bajar('mats.json', () => {}), bajar('luces.json', () => {})]);
  await Promise.all([traer('hoy', sube), traer('quincho', sube)]);
  medir(); vista('arriba', true); aplicar(); dice();
  new ResizeObserver(medir).observe(lienzo);
  st.listo = true; cont.classList.add('listo'); R.render(S, C);
  if (calmo) { st.corte = 1; marcar('quincho'); dice(); aplicar(); } else { // la primera transformacion arranca sola cuando el visor queda a la vista
    const ve = new IntersectionObserver(es => { if (es.some(e => e.intersectionRatio > .45)) { ve.disconnect(); setTimeout(() => { if (!st.tocado) elegir('quincho', 4200); }, 700); } }, { threshold: [.45, .6] });
    ve.observe(lienzo);
  }
  for (const v of ['living', 'mesa', 'selva']) await traer(v).catch(() => {}); // el resto se baja despues, sin trabar
}

function enganchar() {
  corte.addEventListener('input', () => { st.tocado = true; st.a_corte = null; st.de = 'hoy'; st.corte = corte.value / 1000; if (st.listo) { marcar(st.corte < .02 ? 'hoy' : st.a); dice(); aplicar(); } });
  document.querySelectorAll('[data-version]').forEach(b => b.addEventListener('click', () => { st.tocado = true; elegir(b.dataset.version); }));
  document.querySelectorAll('[data-ver]').forEach(b => b.addEventListener('click', () => { st.tocado = true; document.getElementById('modelo').scrollIntoView(); const v = b.dataset.ver, va = () => st.listo ? elegir(v) : setTimeout(va, 300); va(); }));
  document.querySelectorAll('[data-vista]').forEach(b => b.addEventListener('click', () => { if (!st.listo) return; st.tocado = true; if (VISTAS[b.dataset.vista].adentro && st.corte < .5) elegir(st.a, 900); vista(b.dataset.vista); }));
  bTecho.addEventListener('click', () => { if (!st.listo) return; st.tocado = true; const v = bTecho.getAttribute('aria-pressed') !== 'true'; if (v && document.querySelector('[data-vista=adentro][aria-pressed=true],[data-vista=parrilla][aria-pressed=true]')) vista('arriba'); ponerTecho(v); });
  bNoche.addEventListener('click', () => { if (!st.listo) return; const v = bNoche.getAttribute('aria-pressed') !== 'true'; bNoche.setAttribute('aria-pressed', v); ir('noche', v ? 1 : 0, 900); });
  const agrandar = v => { cont.classList.toggle('full', v); document.documentElement.style.overflow = v ? 'hidden' : ''; bGrande.textContent = v ? 'Achicar' : 'Agrandar'; bGrande.setAttribute('aria-pressed', v); if (K) { K.enableZoom = v; lienzo.style.touchAction = v ? 'none' : 'pan-y'; } };
  bGrande.addEventListener('click', () => agrandar(!cont.classList.contains('full')));
  addEventListener('keydown', e => { if (e.key === 'Escape' && cont.classList.contains('full')) agrandar(false); });
  // zoom con botones siempre; con la rueda solo cuando esta agrandado, para no trabar el scroll
  document.querySelectorAll('[data-zoom]').forEach(b => b.addEventListener('click', () => { if (!st.listo) return; const d = C.position.clone().sub(K.target); d.multiplyScalar(+b.dataset.zoom); const l = d.length(); if (l > K.minDistance && l < K.maxDistance) { C.position.copy(K.target).add(d); K.update(); pedir(); } }));
  lienzo.addEventListener('keydown', e => { const g = { ArrowLeft: [.12, 0], ArrowRight: [-.12, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[e.key]; if (!g || !st.listo) return; e.preventDefault(); const s = new THREE.Spherical().setFromVector3(C.position.clone().sub(K.target)); s.theta += g[0]; s.phi = Math.min(K.maxPolarAngle, Math.max(.05, s.phi + g[1])); C.position.setFromSpherical(s).add(K.target); K.update(); pedir(); });
}

const falla = e => { console.error(e); cont.classList.add('falla'); avisoEl.firstElementChild.textContent = 'Este navegador no pudo abrir el modelo 3D. Abajo tenés los renders y los planos.'; };
enganchar();
const mira = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { mira.disconnect(); empezar().catch(falla); } }, { rootMargin: '700px' });
mira.observe(cont);
window.__visor = { st, ir, vista, elegir, ponerTecho, aplicar, capas, get R() { return R; }, get C() { return C; }, get K() { return K; }, get S() { return S; } };
