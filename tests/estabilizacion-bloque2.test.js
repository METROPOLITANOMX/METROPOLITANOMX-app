"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { cargarCategoriasMx } = require("./test-helpers");
const leer = nombre => fs.readFileSync(path.join(__dirname, "..", nombre), "utf8");

function transaccionContexto(valor) {
  let actual = structuredClone(valor), version = 1, conflicto = null, respuestaPerdida = false;
  const c = { Promise, JSON, Error, console, fetch:async (url, opciones = {}) => {
    if (!opciones.method) return { ok:true, headers:{ get:() => String(version) }, json:async () => structuredClone(actual) };
    if (conflicto) { actual = conflicto; conflicto = null; version++; }
    if (opciones.headers["if-match"] !== String(version)) return { ok:false, status:412 };
    actual = JSON.parse(opciones.body); version++;
    if (respuestaPerdida) { respuestaPerdida = false; throw new TypeError("sin conexión"); }
    return { ok:true, status:200 };
  }};
  vm.createContext(c);
  c.mxFetchFirebaseDireccion = c.fetch;
  const core = leer("mx-core.js");
  vm.runInContext(core.slice(core.indexOf("function mxTransaccionFirebase"), core.indexOf("function mxInscribirPiloto")), c);
  return { c, valor:() => actual, conflicto:v => { conflicto = v; }, perderRespuesta:() => { respuestaPerdida = true; } };
}

test("transacción reintenta una carrera y conserva el récord más rápido", async () => {
  const e = transaccionContexto({ mejorMs:12000 });
  e.conflicto({ mejorMs:9000 });
  const guardar = mejorMs => e.c.mxTransaccionFirebase("/mundial", anterior =>
    anterior && anterior.mejorMs <= mejorMs ? undefined : { mejorMs });
  assert.equal(await guardar(10000), false);
  assert.equal(e.valor().mejorMs, 9000);
  assert.equal(await guardar(8000), true);
  assert.equal(e.valor().mejorMs, 8000);
});

test("publicación automática de vuelta no sustituye un récord mundial mejor", async () => {
  const e = transaccionContexto({ nombre:"Ana", mejorMs:9000 });
  cargarCategoriasMx(e.c);
  const hist = [], moto = { vtas:0 }, sala = { monitor:{ id:"m", inicio:Date.now(), modo:"NORMAL" } };
  Object.assign(e.c, {
    FB_ROOT:"/raiz", ahoraSrv:() => Date.now(), fmt:String, fmtVoz:String,
    document:{getElementById:() => ({})}, localStorage:{setItem(){}},
    mxBeep(){}, flashRecord(){},
    mxGar:{_setupTxt:() => "", actualizarRango(){}, claveHistorial:()=>"hist",sincronizarTandaNube(){}, _s:{hist, motos:[moto], idx:0, cfg:{
      uid:"ana", circId:"pista", circNom:"Pista", getNom:() => "Ana", getRoot:() => ({sala}),
      getCircMeta:() => ({metros:200, factor:1})
    }}}
  });
  vm.runInContext(leer("mx-tiempos.js"), e.c);
  e.c.mxGar.procesarMiVuelta(12000, 12000, [], "delta", "bol");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(e.valor().mejorMs, 9000);
  e.c.mxGar.procesarMiVuelta(8000, 8000, [], "delta", "bol");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(e.valor().mejorMs, 8000);
});

test("like no se duplica tras perder la respuesta de una escritura aceptada", async () => {
  const e = transaccionContexto({ modelo:"Losi", piloto:"Ana", likes:0 });
  const store = new Map(), alertas = [];
  Object.assign(e.c, {
    FB_ROOT:"/raiz", vibrar(){}, cargarPaddock(){}, alert:t => alertas.push(t),
    localStorage:{ getItem:k => store.get(k) || null, setItem:(k,v) => store.set(k,v) }
  });
  const index = leer("mx-index.js");
  vm.runInContext(index.slice(index.indexOf("function idVotantePaddock()"), index.indexOf("var _datosFichaPaddock")), e.c);
  e.perderRespuesta();
  await e.c.darLikePaddock("ana");
  assert.equal(e.valor().likes, 1);
  assert.equal(store.has("mxp_like_ana"), false);
  assert.equal(alertas.length, 1);
  await e.c.darLikePaddock("ana");
  assert.equal(e.valor().likes, 1);
  assert.equal(store.get("mxp_like_ana"), "1");
});

test("licencia offline exige misma clave y dispositivo, y rechaza caducidad", () => {
  let reloj = 2000, acceso = 0;
  const store = new Map(), elementos = {};
  const c = {
    console, JSON, Number, Date:{ now:() => reloj }, ahoraSrv:() => reloj,
    localStorage:{getItem:k => store.get(k) || null, setItem:(k,v) => store.set(k,v), removeItem:k => store.delete(k)},
    document:{getElementById:id => elementos[id] ||= {style:{}}},
    mostrarAccesoLicenciado(){acceso++;}, bloquearAccesoLicencia(){}, setTimeout:() => 1, clearTimeout(){}
  };
  vm.createContext(c);
  const index = leer("mx-index.js");
  vm.runInContext(index.slice(index.indexOf("var _licenciaOfflineTimer"), index.indexOf("function comprobarCodigoGuardadoOPrueba")), c);
  c.guardarLicenciaOffline("PILOTO_A", "dev_a", 3000, "PILOTO", "", false);
  assert.equal(c.restaurarLicenciaOffline("PILOTO_A", "dev_b"), false);
  assert.equal(c.restaurarLicenciaOffline("PILOTO_B", "dev_a"), false);
  assert.equal(c.restaurarLicenciaOffline("PILOTO_A", "dev_a"), true);
  assert.equal(acceso, 1);
  reloj = 3000;
  assert.equal(c.restaurarLicenciaOffline("PILOTO_A", "dev_a"), false);
  reloj = 1999;
  assert.equal(c.restaurarLicenciaOffline("PILOTO_A", "dev_a"), false);
});

test("reglas apuntan a las rutas reales de foto y preparación", () => {
  const reglas = JSON.parse(leer("database.rules.json")).rules.mx_pro;
  assert.ok(reglas.fotos_podio.$circId.$uid[".write"]);
  assert.ok(reglas.instalaciones_preparadas.$id[".write"]);
  assert.equal(reglas.circuitos.$circId.fotos_podio, undefined);
});

test("una tanda individual sin almacenamiento conserva una copia para reintentar", () => {
  const elementos = {}, s = { inicio:1, hora_inicio:1000, fecha:1000, sessionId:"s", vueltas:1, ultima:9000, mejor:9000, tiempos:[9000], iframe:{ contentWindow:{}, remove(){} } };
  let puedeGuardar = false, historial = false;
  const c = { console, JSON, Number, encodeURIComponent, _soloIndividual:s, _soloHeartbeatP:null, _resultadoIndividualPendiente:null, _vistaPiloto:"sala",
    circId:"pista", uid:"ana", miNom:"Ana", ahoraSrv:() => 2000, horaLocalTanda:x => x, fmt:String,
    localStorage:{setItem(){if(!puedeGuardar) throw new Error("sin espacio");}},
    document:{getElementById:id => elementos[id] ||= {style:{},textContent:""}},
    clearInterval(){}, actualizarLipoP(){}, mxCancelarVoz(){}, pintarSalaUI(){}, mxHablar(){},
    cerrarTandaIngeniero(){}, publicarEstadoSoloP(){}, vozP:false,
    sincronizarHistorialIndividual:() => historial,
    mxGar:{actualizarCompartirTanda(){}}, window:{addEventListener(){}}
  };
  vm.createContext(c);
  const piloto = leer("mx-piloto.js");
  vm.runInContext(piloto.slice(piloto.indexOf("function claveResultadoIndividual"), piloto.indexOf("function prepararSalidaIndividual")), c);
  vm.runInContext(piloto.slice(piloto.indexOf("function detenerSalidaIndividual"), piloto.indexOf("function finalizarTandaPiloto")), c);
  c.detenerSalidaIndividual("Detenida", true);
  assert.equal(c._soloIndividual, null);
  assert.equal(c._resultadoIndividualPendiente, s);
  assert.equal(elementos.recuperarIndividual.style.display, "block");
  puedeGuardar = true; historial = true;
  c.reintentarGuardadoIndividual();
  assert.equal(c._resultadoIndividualPendiente, null);
  assert.equal(elementos.recuperarIndividual.style.display, "none");
});
