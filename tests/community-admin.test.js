"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const root = path.join(__dirname, "..");
const now = 2000000000000;
const {cargarCategoriasMx}=require("./test-helpers");

function crearContexto(archivo) {
  const elementos = {};
  const document = {
    activeElement: null,
    getElementById(id) {
      return elementos[id] ||= { value:"", textContent:"", style:{}, dataset:{} };
    }
  };
  const context = {
    document, window:{addEventListener(){}}, navigator:{ language:"es" }, localStorage:{ getItem:() => null, setItem() {} },
    FB_BASE:"https://firebase.test/", FB_ROOT:"https://firebase.test/mx_pro",
    FB_API_KEY:"test", MX_ADMIN_UID:"admin", ahoraSrv:() => now,
    setTimeout:() => 1, clearTimeout() {}, setInterval() {}, console, Promise,
    URLSearchParams, location:{search:""}, sessionStorage:{getItem:() => null, setItem() {}},
    mxRegistrarVisita:async () => {},
    fetch:async () => ({ ok:true, json:async () => null }),
    confirm:() => true, alert() {}
  };
  vm.createContext(context);
  cargarCategoriasMx(context);
  if (archivo === "mx-admin.js") vm.runInContext(fs.readFileSync(path.join(root, "mx-auth.js"), "utf8"), context);
  let source = fs.readFileSync(path.join(root, archivo), "utf8");
  if (archivo === "mx-index.js") source = source.slice(0, source.lastIndexOf("\naplicarIdioma();"));
  vm.runInContext(source, context);
  context.renovarTokenAdmin = async () => "test-token";
  if (archivo === "mx-admin.js") {
    context.adminAuth = {
      entrar: async () => {},
      salir() {},
      fetch: async (url, options) => context.fetch(context.mxFirebaseUrlConToken(url, await context.renovarTokenAdmin()), options)
    };
  }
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

test("la configuración guarda los límites independientes del Ingeniero y la Jefa",async()=>{
  const {context:c,elementos}=crearContexto("mx-admin.js"), llamadas=[];
  c.fbAdminJson=async(url,opt)=>{
    llamadas.push({url,opt});
    return url.includes("geminiApiKey")?"clave-prueba":url.includes("jefaLimiteDiario")?12:null;
  };
  c.cargarConfiguracionGeminiAdmin();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(elementos.geminiApiKeyAdmin.value,"clave-prueba");
  assert.equal(elementos.jefaLimiteDiarioAdmin.value,12);
  c.guardarConfiguracionGeminiAdmin();
  await new Promise(resolve=>setImmediate(resolve));
  const escrituras=llamadas.filter(x=>x.opt&&x.opt.method==="PUT");
  assert.equal(escrituras.length,2);
  assert.equal(escrituras.filter(x=>/jefaLimiteDiario/.test(x.url)).length,1);
  assert.match(elementos.estadoConfiguracionGeminiAdmin.textContent,/guardada/);
  assert.match(fs.readFileSync(path.join(root,"admin.html"),"utf8"),/jefaLimiteDiarioAdmin/);
});

test("Admin adjunta el token a las peticiones y distingue un rechazo de reglas",async()=>{
  const {context:c}=crearContexto("mx-admin.js"), rutas=[], renovaciones=[];
  c.renovarTokenAdmin=async()=>{renovaciones.push(true);return "valido";};
  c.fetch=async url=>{
    rutas.push(url);
    return {ok:true,json:async()=>({guardado:true})};
  };
  assert.equal((await c.fbAdminJson("https://firebase.test/config.json")).guardado,true);
  assert.equal(renovaciones.length,1);
  assert.match(rutas[0],/auth=valido/);
  c.fetch=async()=>({ok:false,status:401,json:async()=>({error:"Permission denied"})});
  await assert.rejects(c.fbAdminJson("https://firebase.test/config.json"),/reglas publicadas/);
  assert.equal(renovaciones.length,2);
});

test("Admin informa qué partes de la configuración IA se han guardado",async()=>{
  const {context:c,elementos}=crearContexto("mx-admin.js");
  c.document.getElementById("geminiApiKeyAdmin").value="clave-prueba";
  c.document.getElementById("geminiLimiteDiarioAdmin").value="50";
  c.document.getElementById("jefaLimiteDiarioAdmin").value="15";
  c.fbAdminJson=async url=>{
    if(url.includes("jefaLimiteDiario"))throw new Error("HTTP 401: reglas publicadas");
    return null;
  };
  await c.guardarConfiguracionGeminiAdmin();
  assert.match(elementos.estadoConfiguracionGeminiAdmin.textContent,/Guardado parcial \(1 de 2\)/);
  assert.match(elementos.estadoConfiguracionGeminiAdmin.textContent,/límite compartido.*401/);
  assert.doesNotMatch(elementos.estadoConfiguracionGeminiAdmin.textContent,/clave-prueba/);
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
  c.fetch=async()=>({ok:false,status:403,json:async()=>({error:"Permission denied"})});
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
  assert.match(elementos.msgAdminDatos.textContent,/proces.*automáticamente los pasos antiguos/);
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

test("borrado global limpia historiales y publica el marcador local sin tocar cuentas",async()=>{
  const {context:c,elementos}=crearContexto("mx-admin.js"), operaciones=[];
  c.prompt=()=> "BORRAR TODO";
  c.mxMonitor={pendientes:()=>[]};
  c.cargarRaizAdmin=async()=>({});
  c.fbAdminJson=async(url,opt)=>{
    if(opt&&opt.method==="PATCH"){operaciones.push({url,opt});return null;}
    if(url.includes("/circuitos_lista.json"))return {METROPOLITANO:true,OTRO:true};
    if(url.includes("/circuitos.json?shallow=true"))return {};
    if(url.includes("/sala.json"))return {estado:"ESPERA",monitor:{estado:"FINALIZADO"}};
    if(url.includes("/circuitos/")&&url.includes("/pilotos.json?t="))return {ana:{monitorInicio:10}};
    if(url.includes("/amistosas/")&&url.includes("?shallow=true"))return null;
    if(url.includes("/pilotos.json?shallow=true"))return {piloto1:true};
    if(url.includes("/pilotos/piloto1/categorias.json"))return {MX:true,sm:true};
    if(url.includes("/paddock.json?shallow=true"))return {moto1:true};
    if(url.includes("/tandasResetTs.json"))return 50;
    throw new Error("Ruta inesperada: "+url);
  };
  await c.borrarTodosTiemposAdmin();
  assert.equal(operaciones.length,1);
  assert.equal(operaciones[0].url,"https://firebase.test/mx_pro.json");
  const cambios=JSON.parse(operaciones[0].opt.body);
  assert.equal(cambios["pilotos/piloto1/categorias/MX/tandas"],null);
  assert.equal(cambios["pilotos/piloto1/categorias/sm/tandas"],null);
  assert.equal(cambios["circuitos/OTRO/records"],null);
  assert.equal(cambios["circuitos/OTRO/pilotos/ana/vueltas"],0);
  assert.equal(cambios["telemetriaVueltas"],null);
  assert.equal(cambios["paddock/moto1/mejorMs"],null);
  assert.equal(cambios["paddock/moto1/vtas"],0);
  assert.ok(cambios.tandasResetTs>50);
  assert.equal(Object.keys(cambios).some(k=>/^cuentas\//.test(k)),false);
  assert.match(elementos.msgBorrarTodosTiemposAdmin.textContent,/copias locales/);
  assert.equal(elementos.btnBorrarTodosTiemposAdmin.disabled,false);
});

test("borrado global se bloquea antes de escribir si hay una manga activa",async()=>{
  const {context:c,elementos}=crearContexto("mx-admin.js");
  c.prompt=()=> "BORRAR TODO";
  c.mxMonitor={pendientes:()=>[]};
  c.fbAdminJson=async url=>{
    if(url.includes("/circuitos_lista.json"))return {METROPOLITANO:true};
    if(url.includes("/circuitos.json?shallow=true"))return {};
    if(url.includes("/sala.json"))return {estado:"ESPERA",monitor:{estado:"ACTIVO"}};
    if(url.includes("/pilotos.json?t="))return {};
    throw new Error("No debe continuar: "+url);
  };
  await c.borrarTodosTiemposAdmin();
  assert.match(elementos.msgBorrarTodosTiemposAdmin.textContent,/No se borró nada/i);
  assert.equal(elementos.btnBorrarTodosTiemposAdmin.disabled,false);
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

test("las funciones compartidas de Dirección usan la sesión autenticada disponible en Admin",async()=>{
  const {context:c}=crearContexto("mx-admin.js"), llamadas=[];
  c.fetch=async url=>{llamadas.push(url);return {ok:true,json:async()=>({guardado:true})};};
  vm.runInContext(fs.readFileSync(path.join(root,"mx-director-admin.js"),"utf8"),c);
  assert.equal((await c.fbDirectorAdminJson("https://firebase.test/config.json")).guardado,true);
  assert.match(llamadas[0],/auth=test-token/);
});

test("las transacciones del monitor llevan el token Admin en las lecturas y escrituras",async()=>{
  const llamadas=[];
  const c={
    Promise,JSON,Date,Number,Math,encodeURIComponent,console,
    adminAuth:{fetch:async(url,options)=>{url=url+"?auth=test-token";llamadas.push({url,options});return options.method
      ? {ok:true,status:200,json:async()=>null}
      : {ok:true,status:200,headers:{get:()=>"etag-1"},json:async()=>({})};}},
    fetch:()=>{throw new Error("No debe usarse fetch sin autenticación en Admin.");}
  };
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(root,"mx-monitor.js"),"utf8"),c);
  await c.mxMonitor.prepararReloj("https://firebase.test/mx_pro/circuitos/METROPOLITANO");
  assert.equal(llamadas.length,2);
  assert.ok(llamadas.every(x=>x.url==="https://firebase.test/mx_pro/circuitos/METROPOLITANO/sala.json?auth=test-token"));
});
test("el ranking fuerza la actualización manual y descarta respuestas al salir",async()=>{
  const {context:c,elementos}=crearContexto("mx-index.js"), lecturas=[];
  c.disc="MX";
  elementos.filSupMun=c.document.getElementById("filSupMun");elementos.filSupMun.value="MX";
  elementos.ordMun=c.document.getElementById("ordMun");elementos.ordMun.value="TEO";
  c.mxCabeceraTv=()=>"";c.mxFirebaseCache={leer:(url,forzar)=>{lecturas.push({url,forzar});return Promise.resolve(null);}};
  c.verSubGlobal("MUN");await new Promise(r=>setImmediate(r));
  assert.match(elementos.listaMundial.innerHTML,/Sin registros/);
  c.cargarMundial(true);await new Promise(r=>setImmediate(r));
  assert.equal(lecturas.length,6);assert.ok(lecturas.slice(3).every(x=>x.forzar));
  let terminar;
  c.mxFirebaseCache.leer=()=>new Promise(resolve=>{terminar=resolve;});
  elementos.filSupMun.value="RALLY";c.cargarMundial();
  c.cargarPaddock=()=>{};c.verSubGlobal("PAD");terminar(null);
  await new Promise(r=>setImmediate(r));
  assert.match(elementos.listaMundial.innerHTML,/Cargando/);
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
