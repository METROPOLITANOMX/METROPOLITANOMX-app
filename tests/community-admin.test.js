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
    URLSearchParams, location:{search:""}, sessionStorage:{getItem:() => null, setItem() {}},
    mxRegistrarVisita:async () => {},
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

test("la configuración del Ingeniero funciona sin el cupo de Jefa",async()=>{
  const {context:c,elementos}=crearContexto("mx-admin.js"), llamadas=[];
  c.fbAdminJson=async(url,opt)=>{
    llamadas.push({url,opt});
    return url.includes("geminiApiKey")?"clave-prueba":12;
  };
  c.cargarConfiguracionGeminiAdmin();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(elementos.geminiApiKeyAdmin.value,"clave-prueba");
  assert.equal(elementos.geminiLimiteDiarioAdmin.value,12);
  c.guardarConfiguracionGeminiAdmin();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(llamadas.length,4);
  assert.ok(llamadas.every(x=>!/jefa/i.test(x.url)));
  assert.match(elementos.estadoConfiguracionGeminiAdmin.textContent,/guardada/);
  assert.doesNotMatch(fs.readFileSync(path.join(root,"admin.html"),"utf8"),/jefaLimiteDiarioAdmin/);
  assert.doesNotMatch(fs.readFileSync(path.join(root,"piloto.html"),"utf8"),/cuotaJefaP|consultar Jefe\/a/i);
});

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

test("sectores de Admin usa la misma ruta bajo mx_pro que la antena",async()=>{
  const {context:c,elementos}=crearContexto("mx-admin.js"), llamadas=[];
  c.fbAdminJson=async(url,opt)=>{llamadas.push({url,opt});return 3;};
  c.cargarSectoresAdmin();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(elementos.numeroSectoresAdmin.value,"3");
  elementos.numeroSectoresAdmin.value="4";
  c.guardarSectoresAdmin();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(llamadas[0].url,"https://firebase.test/mx_pro/sectores_circuito/METROPOLITANO.json");
  assert.equal(llamadas[1].url,llamadas[0].url);
  assert.equal(llamadas[1].opt.body,"4");
});

test("limpieza administrativa no borra una manga activa y agrupa la limpieza en una operación",async()=>{
  const {context:c,elementos}=crearContexto("mx-admin.js"), operaciones=[];
  let sala={monitor:{estado:"ACTIVO"}};
  c.mxMonitor={pendientes:m=>Object.values(m.pasosPendientes||{})};
  c.cargarRaizAdmin=async()=>({sala,pilotos:{ana:{}}});
  c.fbAdminJson=async(url,opt)=>{operaciones.push({url,opt});};
  c.borrarTiemposDiaDir();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(operaciones.length,0);
  assert.match(elementos.msgAdminDatos.textContent,/Finaliza la manga/);
  sala={monitor:{estado:"FINALIZADO",pasosPendientes:{paso:{ts:1}}}};
  c.borrarTiemposDiaDir();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(operaciones.length,0);
  assert.match(elementos.msgAdminDatos.textContent,/pasos pendientes/);
  sala={monitor:{estado:"FINALIZADO"}};
  c.borrarTiemposDiaDir();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(operaciones.length,1);
  assert.equal(operaciones[0].url,"https://firebase.test/mx_pro.json");
  const cambios=JSON.parse(operaciones[0].opt.body);
  assert.equal(cambios["circuitos/METROPOLITANO/sala/monitor"],null);
  assert.equal(cambios["circuitos/METROPOLITANO/pilotos/ana/vueltas"],0);
  assert.equal(cambios["circuitos/METROPOLITANO/eventos"],null);
});

test("Admin resta la vuelta en el monitor y proyecta la clasificación",async()=>{
  const {context:c}=crearContexto("mx-admin.js"), llamadas=[];
  const monitor={id:"m",estado:"ACTIVO",participantes:{ana:{vueltas:2}}};
  c.rootCache={sala:{monitor},pilotos:{ana:{nombre:"Ana",vueltas:2}}};
  c.mxMonitor={
    ajustar:async(base,id,uid,tipo)=>{llamadas.push([base,id,uid,tipo]);return {cambiado:true,sala:{monitor}};},
    proyectar:async(base,m,uid)=>{llamadas.push(["proyectar",uid]);}
  };
  c.cargarRaizAdmin=async()=>{};
  c.restarVueltaDir("ana");
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(llamadas[0],["https://firebase.test/mx_pro/circuitos/METROPOLITANO","m","ana","menos"]);
  assert.deepEqual(llamadas[1],["proyectar","ana"]);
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
