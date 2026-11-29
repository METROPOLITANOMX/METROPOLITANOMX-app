"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const leer = nombre => fs.readFileSync(path.join(__dirname, "..", nombre), "utf8");

function entorno() {
  const elementos = {}, writes = [], avisos = [], urls = [], almacen = {};
  const ctx = {
    console, Promise, JSON, Array, Object, String, Number, Math,
    document: {
      getElementById: id => elementos[id] || null,
      createElement: () => ({ setAttribute(){}, remove(){} })
    },
    localStorage: { setItem:(k,v) => { almacen[k] = v; } },
    alert: msg => avisos.push(msg),
    window: { open: url => urls.push(url) },
    ahoraSrv: () => 123,
    FB_ROOT: "/fb",
    fetch: (url, opts) => { writes.push({url, data:JSON.parse(opts.body)}); return Promise.resolve({ok:true}); },
    fbJson: (url, opts) => { writes.push({url, data:JSON.parse(opts.body)}); return Promise.resolve({}); }
  };
  vm.createContext(ctx);
  const core = leer("mx-core.js");
  vm.runInContext(core.slice(core.indexOf("function esc("), core.indexOf("function mxMinLapValido")), ctx);
  vm.runInContext(leer("mx-garaje.js"), ctx);
  for (const grupo of ctx.MX_FICHA_GRUPOS) for (const campo of grupo.campos) {
    const id = campo.id || "setup_" + campo.key;
    elementos[id] = {value:"", focus(){ this.focused = true; }, closest(){ return this.parent || (this.parent = {}); }};
    if (campo.opciones) {
      elementos[id].options = campo.opciones.map(x => ({value:Array.isArray(x) ? x[0] : x}));
      elementos[id].querySelectorAll = () => [];
      elementos[id].appendChild = o => elementos[id].options.push(o);
    }
  }
  for (const id of ["gMod","gDor","gTerr","gHorq","gAmort","gDes","gNeum","gGyroLegacy","gEstadoSetup"]) elementos[id] = {value:"",textContent:""};
  ctx.mxGar._s.cfg = {uid:"ana",fbCirc:"/circuito",circNom:"Circuito",getNom:()=>"Ana",isSoloDir:()=>true};
  ctx.mxGar._s.motos = [{modelo:"Losi",dorsal:"7",disc:"MX",colores:[],fotos:[],setup:{terr:"Seco",gyro:"60% / Dirt",extra:"conservar",ficha:{futuro:"conservar"}}}];
  ctx.mxGar.pintarGaraje = () => {};
  elementos.gMod.value = "Losi"; elementos.gDor.value = "7"; elementos.gTerr.value = "Seco"; elementos.gGyroLegacy.value = "60% / Dirt";
  return {ctx, elementos, writes, avisos, urls, almacen};
}

test("la ficha guarda los ocho bloques por moto sin perder ajustes anteriores ni campos futuros", async () => {
  const {ctx,elementos,writes,almacen,urls} = entorno();
  for (const grupo of ctx.MX_FICHA_GRUPOS) for (const campo of grupo.campos) {
    const el = elementos[campo.id || "setup_" + campo.key];
    el.value = campo.key === "disc" ? "MIXTO" : campo.opciones ? (Array.isArray(campo.opciones[0]) ? campo.opciones[0][0] : campo.opciones[0]) : campo.tipo === "porcentaje" ? "0" : campo.key === "notas" ? "Curvas y saltos" : "dato";
  }
  assert.equal(ctx.mxGar.guardarMoto(), true);
  await new Promise(resolve => setImmediate(resolve));
  const guardada = JSON.parse(almacen.mxp_gar_ana)[0], publicada = writes[0].data;
  assert.equal(guardada.disc,"MIXTO");
  assert.equal(guardada.setup.gyro,"60% / Dirt");
  assert.equal(guardada.setup.extra,"conservar");
  assert.equal(guardada.setup.ficha.futuro,"conservar");
  for (const grupo of ctx.MX_FICHA_GRUPOS) for (const campo of grupo.campos) {
    if (campo.key !== "disc") assert.equal(publicada.setup.ficha[campo.key],guardada.setup.ficha[campo.key],campo.key);
  }
  assert.equal(publicada.setup.gyro,"60% / Dirt");
  assert.ok(publicada.setupTxt.length <= 290);
  const otra = {disc:"SM",setup:{ficha:{ganancia:"100",notas:"otra moto"}}};
  ctx.mxFichaPintar(otra);
  assert.equal(elementos.gGyro.value,"100");
  assert.equal(elementos.setup_notas.value,"otra moto");
  ctx.mxFichaPintar(guardada);
  assert.equal(elementos.gGyro.value,"0");
  assert.equal(elementos.setup_notas.value,"Curvas y saltos");
  ctx.mxGar.compartirWa();
  const mensaje = decodeURIComponent(urls[0]);
  assert.match(mensaje,/Curvas y saltos/);
  assert.match(mensaje,/Reglajes anteriores/i);
  assert.match(mensaje,/Trasero · inserto/);
  ctx.mxGar.publicarPaddock();
  await new Promise(resolve => setImmediate(resolve));
  const paddock = writes.find(x=>x.url.includes("/paddock/"));
  assert.equal(paddock.data.setup.ficha.notas,"Curvas y saltos");
});

test("los reglajes antiguos se conservan sin convertir y el contenido público se escapa", () => {
  const {ctx} = entorno();
  const antiguo = {disc:"MX",setup:{gyro:"60% / Dirt",des:"12T/40T",terr:"<img src=x onerror=alert(1)>"}};
  const bloques = ctx.mxFichaBloques(antiguo);
  assert.equal(bloques.length,9);
  assert.equal(bloques[1].campos.find(x=>x.label.includes("ganancia")).valor,"No especificado");
  const publico = {disc:"MX",setup:ctx.mxFichaPublica(antiguo.setup)};
  const html = ctx.mxFichaHtml(publico);
  assert.match(html,/60% \/ Dirt/);
  assert.match(html,/12T\/40T/);
  assert.match(html,/&lt;img/);
  assert.doesNotMatch(html,/<img/);
  assert.match(ctx.mxFichaHtml({setupTxt:"<script>antiguo</script>"}),/&lt;script&gt;antiguo/);
});

test("rechaza porcentajes inválidos antes de guardar y permite los extremos 0 y 100", () => {
  const {ctx,elementos,almacen,avisos} = entorno();
  elementos.gDisc.value = "MX";
  for (const valor of ["-1","101","1.5"]) {
    elementos.gGyro.value = valor;
    assert.equal(ctx.mxGar.guardarMoto(),false);
    assert.equal(almacen.mxp_gar_ana,undefined);
  }
  elementos.gGyro.value = ""; elementos.gGyro.validity = {badInput:true};
  assert.equal(ctx.mxGar.guardarMoto(),false);
  elementos.gGyro.validity.badInput = false;
  assert.equal(elementos.gGyro.parent.open,true);
  assert.ok(avisos.some(x=>x.includes("entre 0 y 100")));
  elementos.gGyro.value = "0"; elementos.setup_freno.value = "100";
  assert.equal(ctx.mxGar.guardarMoto(),true);
});

test("los cambios rápidos se sincronizan en orden y conservan la última moto activa", async () => {
  const {ctx,elementos} = entorno();
  elementos.gDisc.value = "MX";
  const pendientes = [], datos = [];
  ctx.fetch = (url, opts) => new Promise(resolve => { datos.push(JSON.parse(opts.body)); pendientes.push(resolve); });
  elementos.setup_notas.value = "primera";
  ctx.mxGar.guardarMoto();
  await new Promise(resolve => setImmediate(resolve));
  elementos.setup_notas.value = "segunda";
  ctx.mxGar.guardarMoto();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(datos.length,1);
  pendientes[0]({ok:true});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(datos.length,2);
  assert.equal(datos[0].setup.ficha.notas,"primera");
  assert.equal(datos[1].setup.ficha.notas,"segunda");
  pendientes[1]({ok:true});
  await new Promise(resolve => setImmediate(resolve));
  assert.match(elementos.gEstadoSetup.textContent,/sincronizados/);
});

test("informa del fallo de sincronización y permite volver a guardar", async () => {
  const {ctx,elementos} = entorno();
  elementos.gDisc.value = "MX";
  let intento = 0;
  ctx.fetch = () => Promise.resolve(++intento === 1 ? {ok:false,status:403} : {ok:true});
  ctx.mxGar.guardarMoto();
  await new Promise(resolve => setImmediate(resolve));
  assert.match(elementos.gEstadoSetup.textContent,/No se pudieron sincronizar.*403/);
  ctx.mxGar.guardarMoto();
  await new Promise(resolve => setImmediate(resolve));
  assert.match(elementos.gEstadoSetup.textContent,/sincronizados/);
});
