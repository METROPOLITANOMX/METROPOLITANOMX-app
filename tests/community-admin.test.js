"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const root = path.join(__dirname, "..");
const now = 2000000000000;

function crearContexto(archivo) {
  const elementos = {};
  const document = {
    activeElement: null,
    getElementById(id) {
      return elementos[id] ||= { value:"", textContent:"", style:{}, dataset:{} };
    }
  };
  const context = {
    document, navigator:{ language:"es" }, localStorage:{ getItem:() => null, setItem() {} },
    FB_BASE:"https://firebase.test/", FB_ROOT:"https://firebase.test/mx_pro",
    FB_API_KEY:"test", MX_ADMIN_UID:"admin", ahoraSrv:() => now,
    setTimeout:() => 1, clearTimeout() {}, setInterval() {}, console, Promise,
    fetch:async () => ({ ok:true, json:async () => null }),
    confirm:() => true, alert() {}
  };
  vm.createContext(context);
  if (archivo === "mx-admin.js") vm.runInContext(fs.readFileSync(path.join(root, "mx-auth.js"), "utf8"), context);
  let source = fs.readFileSync(path.join(root, archivo), "utf8");
  if (archivo === "mx-index.js") source = source.slice(0, source.lastIndexOf("\naplicarIdioma();"));
  vm.runInContext(source, context);
  return { context, elementos };
}

function firebaseSimulado(context, initial) {
  const state = {
    config:initial || null, codes:{}, revision:1, conflict:false, failCodes:false
  };
  context.renovarTokenAdmin = async () => "test";
  context.fbAdminJson = async url => {
    if (url.includes("codigos_acceso.json")) {
      if (state.failCodes) throw new Error("sin conexión");
      return structuredClone(state.codes);
    }
    if (url.includes("config_comunidad.json")) return structuredClone(state.config);
    throw new Error("Ruta inesperada: " + url);
  };
  context.fetch = async (url, options = {}) => {
    assert.ok(url.includes("config_comunidad.json"));
    if (!options.method) {
      return { ok:true, headers:{ get:() => String(state.revision) }, json:async () => structuredClone(state.config) };
    }
    if (state.conflict) {
      state.conflict = false;
      state.config = { ...state.config, bote_objetivo:3500 };
      state.revision++;
    }
    if (options.headers["if-match"] !== String(state.revision)) return { ok:false, status:412 };
    state.config = JSON.parse(options.body);
    state.revision++;
    return { ok:true, status:200 };
  };
  return state;
}

test("borrar ranking usa la ruta real y el token administrador; informa de los errores",async()=>{
  const {context:c,elementos}=crearContexto("mx-admin.js"), llamadas=[], avisos=[];
  c.renovarTokenAdmin=async()=>"token";
  c.alert=t=>avisos.push(t);
  c.fbJson=async(url,opt)=>{const r=await c.fetch(url,opt);if(!r.ok)throw new Error("HTTP "+r.status);return r.json();};
  c.fetch=async(url,opt)=>{llamadas.push({url,opt});return {ok:true,json:async()=>null};};
  await c.borrarMundialDir();
  assert.equal(llamadas[0].url,"https://firebase.test/mx_pro/mundial.json?auth=token");
  assert.equal(llamadas[0].opt.method,"DELETE");
  assert.match(elementos.msgAdminDatos.textContent,/borrado correctamente/);
  assert.equal(elementos.btnBorrarMundial.disabled,false);
  c.fetch=async()=>({ok:false,status:403});
  await c.borrarMundialDir();
  assert.match(elementos.msgAdminDatos.textContent,/No se pudo borrar.*403/);
  assert.match(avisos[avisos.length-1],/403/);
  assert.equal(elementos.btnBorrarMundial.disabled,false);
});
test("la tabla abierta del ranking vuelve a cargar al recibir cambios y cierra su conexión",async()=>{
  const {context:c,elementos}=crearContexto("mx-index.js"), feeds=[];
  class Fuente {
    constructor(url){this.url=url;this.listeners={};feeds.push(this);}
    addEventListener(tipo,fn){this.listeners[tipo]=fn;}
    close(){this.cerrada=true;}
  }
  c.EventSource=Fuente;c.fbJson=async()=>null;
  c.verSubGlobal("MUN");await new Promise(r=>setImmediate(r));
  assert.match(elementos.listaMundial.innerHTML,/Sin tiempos/);
  elementos.listaMundial.innerHTML="datos antiguos";
  feeds[0].listeners.put();await new Promise(r=>setImmediate(r));
  assert.match(elementos.listaMundial.innerHTML,/Sin tiempos/);
  c.cargarPaddock=()=>{};c.verSubGlobal("PAD");
  assert.equal(feeds[0].cerrada,true);
});

test("recalcula aportes activos, conserva precios y reintenta cambios simultáneos", async () => {
  const { context } = crearContexto("mx-admin.js");
  const state = firebaseSimulado(context, { bote_objetivo:2500, precio_piloto_mensual:7 });
  state.codes = {
    vigente:{ activo:true, caducidad:now + 100000, aporte_mensual:4.17 },
    segundo:{ activo:true, caducidad:now + 200000, aporte_mensual:15 },
    caducado:{ activo:true, caducidad:now - 1, aporte_mensual:5 },
    inactivo:{ activo:false, caducidad:now + 100000, aporte_mensual:10 },
    permanente:{ activo:true, aporte_mensual:5 },
    antiguo:{ activo:true, caducidad:now + 100000 }
  };
  state.conflict = true;
  await context.recalcularBoteComunitario();
  assert.equal(state.config.bote_actual, 19.17);
  assert.equal(state.config.proxima_caducidad, now + 100000);
  assert.equal(state.config.bote_objetivo, 3500);
  assert.equal(state.config.precio_piloto_mensual, 7);
  assert.equal(state.config.version_calculo, 2);
  assert.equal(state.config.actualizado_en, now);
});

test("inicializa el bote y permite reintentar tras un fallo", async () => {
  const { context, elementos } = crearContexto("mx-admin.js");
  const state = firebaseSimulado(context);
  state.failCodes = true;
  await assert.rejects(context.recalcularBoteComunitario(), /sin conexión/);
  assert.match(elementos.estadoBoteAdmin.textContent, /No se pudo actualizar/);
  state.failCodes = false;
  await context.recalcularBoteComunitario();
  assert.equal(state.config.bote_objetivo, 2500);
  assert.equal(state.config.bote_actual, 0);
  assert.equal(state.config.proxima_caducidad, 0);
});

test("recalcula al caducar un aporte mientras Admin permanece abierto", async () => {
  const { context } = crearContexto("mx-admin.js");
  const state = firebaseSimulado(context);
  let reloj = now, temporizador;
  context.ahoraSrv = () => reloj;
  context.setTimeout = callback => { temporizador = callback; return 1; };
  state.codes = { piloto:{ activo:true, caducidad:now + 1000, aporte_mensual:5 } };
  await context.recalcularBoteComunitario();
  assert.equal(state.config.bote_actual, 5);
  assert.equal(typeof temporizador, "function");
  reloj = now + 2000;
  temporizador();
  await context.colaBoteAdmin;
  assert.equal(state.config.bote_actual, 0);
  assert.equal(state.config.proxima_caducidad, 0);
});

test("el importe anterior sigue disponible y advierte si necesita actualizarse", () => {
  const { context, elementos } = crearContexto("mx-index.js");
  context.actualizarPagoComunitario = () => {};
  const config = { bote_objetivo:2500, bote_actual:5000, actualizado_en:now - 86400000, version_calculo:2, proxima_caducidad:now + 1000 };
  context.aplicarComunidad(config);
  assert.equal(context.preciosLicenciaListos, true);
  assert.equal(context.precioComunitario("piloto", "mensual"), 2.5);
  assert.doesNotMatch(elementos.boteComunitario.textContent, /Pendiente de actualización/);
  context.aplicarComunidad({ ...config, proxima_caducidad:now });
  assert.equal(context.preciosLicenciaListos, true);
  assert.match(elementos.boteComunitario.textContent, /Pendiente de actualización/);
  assert.match(elementos.boteComunitario.textContent, /Consulta antes de pagar/);
});

test("recalcula al entrar en Admin y al modificar códigos", async () => {
  const { context } = crearContexto("mx-admin.js");
  let calculos = 0;
  const doc = context.document;
  const getElement = doc.getElementById;
  doc.getElementById = id => id.startsWith("planRenovar_") ? null : getElement(id);
  context.solicitarRecalculoBoteAdmin = () => { calculos++; };
  for (const name of ["cargarRaizAdmin", "actualizarEstadoServiciosAdmin", "cargarSolicitudesPagoAdmin",
    "cargarCodigosActivosAdmin", "cargarPruebasGratisAdmin", "cargarModoDescargaAdmin",
    "cargarPreciosLicenciaAdmin", "cargarSectoresAdmin"]) context[name] = () => {};
  context.fetch = async () => ({
    ok:true, json:async () => ({ localId:"admin", idToken:"test", refreshToken:"test", expiresIn:3600 })
  });
  doc.getElementById("inpAdminEmail").value = "test@example.invalid";
  doc.getElementById("inpAdminClave").value = "test";
  context.entrarAdmin();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calculos, 1, "entrada");

  context.actualizarCodigoCondicionalAdmin = async (clave, modificar) => {
    if (clave === "PILOTO-NUEVO") modificar(null);
    else modificar({ activo:true, caducidad:now + 100000 });
  };
  context.fbAdminJson = async (url, options) => {
    if (url.includes("solicitudes_pago/") && !options) {
      return { nombre:"Test", whatsapp:"600", plan:"piloto", periodicidad:"mensual",
        dias:30, importe:5, importe_calculado:5, aporte_mensual:5, estado:"pendiente" };
    }
    return null;
  };
  doc.getElementById("claveAdmin").value = "PILOTO-NUEVO";
  doc.getElementById("periodoCodigoAdmin").value = "mensual";
  doc.getElementById("planCodigoAdmin").value = "auto";
  doc.getElementById("dispositivosMaxAdmin").value = "2";
  context.crearCodigoManualAdmin();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calculos, 2, "alta manual");

  context.renovarCodigoAdmin("PILOTO-EXISTE", 30);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calculos, 3, "renovación");
  context.alternarCodigoAdmin("PILOTO-EXISTE", false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calculos, 4, "desactivación");
  context.eliminarCodigoAdmin("PILOTO-EXISTE");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calculos, 5, "eliminación");

  doc.getElementById("solCod_solicitud").value = "PILOTO-NUEVO";
  context.crearCodigoSolicitudAdmin("solicitud");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calculos, 6, "activación desde solicitud");
});
