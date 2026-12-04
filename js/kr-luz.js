// Luz e acabamento comuns das maquetes 3D do site (ZAH, Vivapark, Santa Maria, Levve e andar do Eclipse).
// - reflexo vindo do PRÓPRIO céu da cena (nada de foto de céu baixada: zero peso e a luz combina com a maquete)
// - vidro que reflete o céu (MeshPhysical no computador; no celular, versão leve)
// - grão de material (concreto, piso, grama) gerado por código, sem imagem
// - sombra de contato "pintada" no pé das paredes (efeito de AO sem custo na hora de rodar)
// - modo Dia / Noite com botão: céu, luzes e janelas; o brilho (bloom) só carrega no computador e só à noite
// Uso: const L = luz({ renderer, scene, camera, stage, sky, skyU, m, chao, ... }); no laço, L.render() no lugar de renderer.render().
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/+esm';

const NOITE = { zen: 0x03070f, mid: 0x08122a, deep: 0x03060e, hc: 0x141c33, hw: 0x262338, glow: 0x0a0c18, core: 0x1a2034 };
const TXT = { pt: ['Noite', 'Dia', 'Ver a maquete à noite', 'Ver a maquete de dia'], en: ['Night', 'Day', 'See the model at night', 'See the model by day'], es: ['Noche', 'Día', 'Ver la maqueta de noche', 'Ver la maqueta de día'] };
const ICO = {
  lua: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
  sol: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
};
const CSS = '.kr-dn{position:absolute;z-index:3;display:inline-flex;align-items:center;gap:7px;font:500 11px/1 "DM Sans",system-ui,sans-serif;letter-spacing:1.6px;text-transform:uppercase;padding:10px 14px;border-radius:100px;border:1px solid rgba(226,199,126,.55);background:rgba(6,24,32,.85);color:#e8d9b0;cursor:pointer;-webkit-tap-highlight-color:transparent}.kr-dn svg{width:14px;height:14px;flex:none}.kr-dn:hover{border-color:#e2c77e}.kr-dn:focus-visible{outline:2px solid #e2c77e;outline-offset:2px}';

const GN = 'float krH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\n' +
  'float krN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);\n' +
  ' return mix(mix(mix(krH(i), krH(i + vec3(1,0,0)), f.x), mix(krH(i + vec3(0,1,0)), krH(i + vec3(1,1,0)), f.x), f.y),\n' +
  '  mix(mix(krH(i + vec3(0,0,1)), krH(i + vec3(1,0,1)), f.x), mix(krH(i + vec3(0,1,1)), krH(i + vec3(1,1,1)), f.x), f.y), f.z); }\n';

const touchDev = () => window.matchMedia('(pointer: coarse)').matches;

// vidro levemente fumê/esverdeado: escuro de frente, reflete o céu de lado (Fresnel)
export function vidro(cor = 0x4f6669, extra = {}) {
  const m = touchDev()
    ? new THREE.MeshStandardMaterial(Object.assign({ color: cor, roughness: 0.14, metalness: 0.55, envMapIntensity: 1.25 }, extra))
    : new THREE.MeshPhysicalMaterial(Object.assign({ color: cor, roughness: 0.07, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.6 }, extra));
  m.userData.vidro = 1; return m;
}

export function luz(o) {
  const { renderer, scene, camera, stage } = o, touch = touchDev();
  const c = Object.assign({ envI: 0.55, hemiK: 0.82, grao: 0.07, m: 1, chao: null, aoH: 2.6, aoMin: 0.6, noite: true }, o);
  const uN = o.uNoite || { value: 0 };
  let k = 0, alvo = 0, tA = 0, kA = 0, nScan = 0, fx = null, fxLoad = false;

  // ---------- acabamento dos materiais (grão, sombra de contato, janelas acesas à noite)
  const feitos = new WeakSet();
  function acaba(m) {
    if (!m || feitos.has(m)) return; feitos.add(m);
    if (!m.isMeshStandardMaterial || m.userData.krSem) return;
    const vid = !!m.userData.vidro;
    if (!vid && m.envMapIntensity === 1) m.envMapIntensity = c.envI;
    const grao = !vid && !m.map && !m.transparent && c.grao > 0, ao = !vid && c.chao != null && !m.transparent, jan = m.userData.jan;
    if (!grao && !ao && !jan) return;
    const prev = m.onBeforeCompile, key0 = m.customProgramCacheKey(), s1 = (1 / (0.45 * c.m)).toFixed(4), s2 = (1 / (2.4 * c.m)).toFixed(4);
    m.onBeforeCompile = function (sh, r) {
      prev.call(this, sh, r);
      sh.uniforms.uKn = uN;
      sh.vertexShader = 'varying vec3 vKw;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n { vec4 kw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n kw = instanceMatrix * kw;\n#endif\n vKw = (modelMatrix * kw).xyz; }');
      let f = ' { vec3 kn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);\n';
      if (grao) f += `  vec3 q1 = vKw * ${s1}, q2 = vKw * ${s2}; float a1 = 1.0 - smoothstep(0.35, 1.1, length(fwidth(q1))), a2 = 1.0 - smoothstep(0.35, 1.1, length(fwidth(q2)));\n  diffuseColor.rgb *= 1.0 + ${c.grao.toFixed(3)} * ((krN(q1) - 0.5) * 0.7 * a1 + (krN(q2) - 0.5) * a2);\n`;
      if (ao) f += `  float kv = 1.0 - smoothstep(0.35, 0.75, abs(kn.y)); diffuseColor.rgb *= mix(1.0, mix(${c.aoMin.toFixed(2)}, 1.0, smoothstep(0.0, 1.0, (vKw.y - ${(+c.chao).toFixed(4)}) / ${(c.aoH * c.m).toFixed(4)})), kv);\n`;
      if (jan) f += `  if (uKn > 0.001 && abs(kn.y) < 0.5) { vec2 tg = normalize(vec2(-kn.z, kn.x)); float u = dot(vKw.xz, tg) / ${(+jan.w).toFixed(4)}, v = (vKw.y - ${(+jan.y0).toFixed(4)}) / ${(+jan.fh).toFixed(4)};\n   vec2 cl = floor(vec2(u, v)), fr = fract(vec2(u, v)); float win = step(0.22, fr.x) * step(fr.x, 0.78) * step(0.3, fr.y) * step(fr.y, 0.8) * step(0.0, v);\n   float lit = step(0.5, fract(sin(dot(cl, vec2(12.9898, 78.233))) * 43758.5453)); float aa = clamp(1.0 - (max(fwidth(u), fwidth(v)) - 0.1) * 4.5, 0.0, 1.0);\n   totalEmissiveRadiance += vec3(1.0, 0.72, 0.42) * win * lit * aa * uKn * 1.7; }\n`;
      f += ' }\n';
      sh.fragmentShader = 'varying vec3 vKw; uniform float uKn;\n' + GN + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + f);
    };
    m.customProgramCacheKey = () => key0 + '|krL' + (grao ? 'g' : '') + (ao ? 'a' : '') + (jan ? 'j' + jan.w + ',' + jan.y0 + ',' + jan.fh : '') + c.m;
    m.needsUpdate = true;
  }
  const scan = () => scene.traverse((x) => { if (x.material) [].concat(x.material).forEach(acaba); });

  // ---------- luzes, céu e névoa: guarda o "dia" para misturar com a noite
  const L = []; scene.traverse((x) => { if (x.isLight) { if (x.isHemisphereLight) x.intensity *= c.hemiK; L.push({ l: x, i: x.intensity, c: x.color.clone(), g: x.groundColor ? x.groundColor.clone() : null }); } });
  const skyU = o.skyU || (o.sky && o.sky.material.uniforms) || null, SK = [];
  if (skyU) for (const n in NOITE) if (skyU[n] && skyU[n].value && skyU[n].value.isColor) SK.push([skyU[n].value, skyU[n].value.clone(), new THREE.Color(NOITE[n])]);
  const fog0 = scene.fog ? scene.fog.color.clone() : null, fogN = new THREE.Color(0x0c1426), exp0 = renderer.toneMappingExposure;
  const hN = new THREE.Color(0x6a82bb), gN = new THREE.Color(0x0e1218), dN = new THREE.Color(0x9fb4ff);
  function aplica(t) {
    SK.forEach(([v, a, b]) => v.copy(a).lerp(b, t));
    L.forEach((x) => {
      if (x.l.isHemisphereLight) { x.l.intensity = x.i * (1 - 0.8 * t); x.l.color.copy(x.c).lerp(hN, t); x.l.groundColor.copy(x.g).lerp(gN, t); }
      else if (x.l.isDirectionalLight) { x.l.intensity = x.i * (1 - (x.l.castShadow ? 0.88 : 0.95) * t); x.l.color.copy(x.c).lerp(dN, t); }
      else x.l.intensity = x.i * (1 - 0.8 * t);
    });
    if (fog0 && !c.fogAuto) scene.fog.color.copy(fog0).lerp(fogN, t);
    renderer.toneMappingExposure = exp0 * (1 + 0.12 * t);
    uN.value = t; if (o.onNoite) o.onNoite(t);
  }

  // ---------- reflexo: o próprio céu da cena vira o mapa de ambiente (um para o dia, outro para a noite)
  const pm = new THREE.PMREMGenerator(renderer), env = [];
  const ceu = o.sky ? o.sky.material : new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vD; void main(){ float h = normalize(vD).y; vec3 c = h > 0.0 ? mix(vec3(0.93,0.88,0.80), vec3(0.42,0.62,0.86), smoothstep(0.0, 0.6, h)) : mix(vec3(0.85,0.80,0.72), vec3(0.32,0.30,0.27), smoothstep(0.0, 0.3, -h)); gl_FragColor = vec4(c, 1.0); }' });
  const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), ceu));
  try {
    env[0] = pm.fromScene(es, 0.02, 0.1, 100).texture;
    if (c.noite && o.sky) { aplica(1); env[1] = pm.fromScene(es, 0.02, 0.1, 100).texture; aplica(0); } else env[1] = env[0];
    scene.environment = env[0];
  } catch (_) {}
  pm.dispose();
  scan();

  // ---------- brilho das luzes à noite (só computador; carrega na primeira vez que a noite é ligada)
  async function carregaFx() {
    if (fxLoad || touch) return; fxLoad = true;
    try {
      const b = 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/';
      const [EC, RP, UB, OP] = await Promise.all(['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'OutputPass'].map((n) => import(b + n + '.js/+esm')));
      const comp = new EC.EffectComposer(renderer); comp.addPass(new RP.RenderPass(scene, camera));
      const bl = new UB.UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.3, 1.05); comp.addPass(bl); comp.addPass(new OP.OutputPass());
      fx = { comp, bl, w: 0, h: 0, pr: 0 };
    } catch (_) {}
  }
  const v2 = new THREE.Vector2();

  // ---------- botão Dia / Noite
  let btn = null;
  if (c.noite && stage) {
    if (!document.getElementById('kr-dn-css')) { const st = document.createElement('style'); st.id = 'kr-dn-css'; st.textContent = CSS; document.head.appendChild(st); }
    const T = TXT[(document.documentElement.lang || 'pt').slice(0, 2)] || TXT.pt;
    btn = document.createElement('button'); btn.type = 'button'; btn.className = 'kr-dn';
    const rot = () => { btn.innerHTML = (alvo ? ICO.sol : ICO.lua) + '<span>' + (alvo ? T[1] : T[0]) + '</span>'; btn.setAttribute('aria-label', alvo ? T[3] : T[2]); btn.setAttribute('aria-pressed', alvo ? 'true' : 'false'); };
    rot();
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => { e.stopPropagation(); alvo = alvo ? 0 : 1; tA = performance.now(); kA = k; if (alvo) carregaFx(); rot(); try { gtag('event', 'maquete_noite', { on: alvo }); } catch (_) {} if (o.acorda) o.acorda(); });
    stage.appendChild(btn);
    const lugar = () => { const ref = o.ao && stage.querySelector(o.ao); if (o.pos) { btn.style.cssText = typeof o.pos === 'function' ? o.pos() : o.pos; return; } if (ref && ref.offsetParent) { btn.style.left = ref.offsetLeft + 'px'; btn.style.top = (ref.offsetTop - ref.offsetHeight - 8) + 'px'; /* logo acima do Tela cheia: ao lado dele fica o "Toque para explorar" no celular */ btn.style.bottom = 'auto'; btn.style.height = ref.offsetHeight + 'px'; } else { btn.style.left = '16px'; btn.style.bottom = '16px'; } };
    lugar(); new ResizeObserver(lugar).observe(stage); if (o.ao) { const ref = stage.querySelector(o.ao); if (ref) new ResizeObserver(lugar).observe(ref); }
  }

  function passo() {
    if (++nScan % 40 === 0) scan(); // peças que chegam depois (carros, vizinhos, dados carregados)
    if (k !== alvo) {
      const p = Math.min(1, (performance.now() - tA) / 1300), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      k = kA + (alvo - kA) * e; if (p >= 1) k = alvo; aplica(k);
      const want = env[k > 0.5 ? 1 : 0]; if (want && scene.environment !== want) scene.environment = want;
    }
  }
  const api = {
    render() {
      passo();
      if (fx && k > 0.02) {
        renderer.getSize(v2); const pr = renderer.getPixelRatio();
        if (v2.x !== fx.w || v2.y !== fx.h || pr !== fx.pr) { fx.w = v2.x; fx.h = v2.y; fx.pr = pr; fx.comp.setPixelRatio(pr); fx.comp.setSize(v2.x, v2.y); }
        fx.bl.strength = 0.45 * k; fx.comp.render();
      } else renderer.render(scene, camera);
    },
    ativo: () => k !== alvo,
    n: () => k,
    noite: (on) => { alvo = on ? 1 : 0; tA = performance.now(); kA = k; if (alvo) carregaFx(); },
    btn,
  };
  if (/[?&]dbg3d/.test(location.search)) (window.__krL = window.__krL || []).push(Object.assign(api, { fx: () => fx, L, scene, renderer })); // só para teste
  return api;
}
