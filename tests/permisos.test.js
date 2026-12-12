"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "..", "mx-permisos.js"), "utf8");

test("el botón abre el modal de permisos fuera del modal de clima oculto", async () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "piloto.html"), "utf8");
  const zona = html.slice(html.indexOf('<div id="modalClimaP"'), html.indexOf('<div class="tabs">'));
  const pila = [], padres = {};
  for (const etiqueta of zona.matchAll(/<\/?div\b[^>]*>/g)) {
    if (etiqueta[0].startsWith("</")) pila.pop();
    else {
      const id = etiqueta[0].match(/\bid="([^"]+)"/);
      if (id) padres[id[1]] = pila[pila.length - 1] || null;
      pila.push(id ? id[1] : "");
    }
  }
  assert.equal(padres.modalPermisosP, padres.modalClimaP);
  assert.match(html, /id="btnPermisosP"[^>]*onclick="mxPermisos\.abrir\(\)"/);
  const e = preparar({enabled:false,key:""}, {camera:"prompt",microphone:"prompt",geolocation:"prompt",notifications:"prompt"});
  const abierto = e.context.mxPermisos.abrir();
  assert.equal(e.elementos.modalPermisosP.style.display, "flex");
  await abierto;
});

function preparar(config, iniciales, opciones = {}) {
  const ids = ["modalPermisosP", "permisoCamaraP", "permisoMicroP", "permisoUbicacionP",
    "permisoNotificacionesP", "guiaPermisosP", "solicitarPermisosP", "estadoPermisosP"];
  const elementos = Object.fromEntries(ids.map(id => [id, {style:{display:"none"}, textContent:"", disabled:false}]));
  const permisos = Object.fromEntries(Object.entries(iniciales).map(([nombre, state]) => [nombre, {state}]));
  const llamadas = [], tracks = [];
  const escuchadores = {};
  const document = {
    getElementById:id => elementos[id],
    addEventListener:(nombre, callback) => { escuchadores[nombre] = callback; },
    visibilityState:"visible"
  };
  const navigator = {
    onLine:true,
    permissions:{query:async ({name}) => {
      if (opciones.queryError) throw new Error("no compatible");
      return permisos[name];
    }},
    mediaDevices:{getUserMedia:async tipo => {
      const nombre = tipo.video && tipo.audio ? "camera+microphone" : tipo.video ? "camera" : "microphone";
      llamadas.push(nombre);
      if (opciones.denegar === nombre || (nombre === "camera+microphone" && opciones.denegar))
        throw Object.assign(new Error("rechazado"), {name:"NotAllowedError"});
      const nombres = nombre === "camera+microphone" ? ["camera","microphone"] : [nombre];
      nombres.forEach(n => { if (permisos[n]) permisos[n].state = "granted"; });
      return {getTracks:() => nombres.map(n => ({stop:() => tracks.push(n)}))};
    }},
    geolocation:{getCurrentPosition(ok) {
      llamadas.push("geolocation");
      if (permisos.geolocation) permisos.geolocation.state = "granted";
      ok({});
    }}
  };
  const Notification = {
    permission:iniciales.notifications === "prompt" ? "default" : iniciales.notifications,
    requestPermission() {
      llamadas.push("notifications");
      Notification.permission = "granted";
      if (permisos.notifications) permisos.notifications.state = "granted";
      return Promise.resolve("granted");
    }
  };
  const context = {
    navigator, document, window:{Notification}, Notification, Promise, FB_ROOT:"https://firebase.test/mx_pro", _modoOfflineP:false,
    console:{warn() {}}, setTimeout, clearTimeout,
    fetch:async url => ({ok:true, json:async () => url.includes("pushHabilitado") ? config.enabled : config.key})
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return {context, elementos, permisos, llamadas, tracks, navigator, Notification, escuchadores};
}

test("no abre automáticamente el panel al volver a primer plano si estaba cerrado", () => {
  const e = preparar({enabled:false,key:""}, {camera:"prompt",microphone:"prompt",geolocation:"prompt",notifications:"prompt"});
  e.elementos.modalPermisosP.style.display = "";
  e.escuchadores.visibilitychange();
  assert.equal(e.elementos.modalPermisosP.style.display, "");
});

test("muestra estados, observa cambios y solicita solo pendientes liberando las pistas", async () => {
  const e = preparar({enabled:true,key:"clave"}, {camera:"prompt",microphone:"denied",geolocation:"prompt",notifications:"prompt"});
  await e.context.mxPermisos.abrir();
  assert.match(e.elementos.permisoMicroP.textContent, /Bloqueado/);
  assert.equal(e.elementos.guiaPermisosP.style.display, "block");
  await e.context.mxPermisos.solicitar();
  assert.deepEqual(e.llamadas, ["camera","geolocation","notifications"]);
  assert.deepEqual(e.tracks, ["camera"]);
  assert.match(e.elementos.permisoCamaraP.textContent, /Permitido/);
  e.permisos.microphone.state = "granted";
  e.permisos.microphone.onchange();
  assert.match(e.elementos.permisoMicroP.textContent, /Permitido/);
  assert.equal(e.elementos.guiaPermisosP.style.display, "none");
  e.context.mxPermisos.cerrar();
  assert.equal(e.permisos.microphone.onchange, null);
});

test("el botón funciona sin esperar consultas de permisos ni Firebase y conserva resultados recientes", async () => {
  const e = preparar({enabled:false,key:""}, {camera:"prompt",microphone:"prompt",geolocation:"prompt",notifications:"prompt"});
  let terminarCamara;
  const pendientes = [];
  e.navigator.permissions.query = ({name}) => name === "camera" ?
    new Promise(resolve => { terminarCamara = resolve; }) : Promise.resolve(e.permisos[name]);
  e.context.fetch = url => new Promise(resolve => pendientes.push(() =>
    resolve({ok:true,json:async () => url.includes("pushHabilitado") ? false : ""})));
  const apertura = e.context.mxPermisos.abrir();
  assert.equal(e.elementos.solicitarPermisosP.disabled, false);
  const solicitud = e.context.mxPermisos.solicitar();
  assert.deepEqual(e.llamadas, ["camera+microphone"]);
  await solicitud;
  assert.equal(e.elementos.solicitarPermisosP.disabled, false);
  assert.match(e.elementos.permisoCamaraP.textContent, /Permitido/);
  terminarCamara({state:"prompt"});
  pendientes.forEach(f => f());
  await apertura;
  assert.match(e.elementos.permisoCamaraP.textContent, /Permitido/);
  assert.match(e.elementos.estadoPermisosP.textContent, /no se solicitará/);
});

test("una respuesta tardía de Firebase no borra el error de permisos", async () => {
  const e = preparar({enabled:false,key:""}, {camera:"prompt",microphone:"granted",geolocation:"granted",notifications:"prompt"}, {denegar:"camera"});
  const pendientes = [];
  e.context.fetch = url => new Promise(resolve => pendientes.push(() =>
    resolve({ok:true,json:async () => url.includes("pushHabilitado") ? false : ""})));
  const apertura = e.context.mxPermisos.abrir();
  await new Promise(resolve => setImmediate(resolve));
  await e.context.mxPermisos.solicitar();
  assert.match(e.elementos.estadoPermisosP.textContent, /Cámara: rechazado/);
  pendientes.forEach(f => f()); await apertura;
  assert.match(e.elementos.estadoPermisosP.textContent, /no se solicitará/);
  assert.match(e.elementos.estadoPermisosP.textContent, /Cámara: rechazado/);
});

test("si avisos aún se está comprobando, informa y permite solicitarlos después", async () => {
  const e = preparar({enabled:true,key:"clave"}, {camera:"granted",microphone:"granted",geolocation:"granted",notifications:"prompt"});
  const pendientes = [];
  e.context.fetch = url => new Promise(resolve => pendientes.push(() =>
    resolve({ok:true,json:async () => url.includes("pushHabilitado") ? true : "clave"})));
  const apertura = e.context.mxPermisos.abrir();
  await new Promise(resolve => setImmediate(resolve));
  await e.context.mxPermisos.solicitar();
  assert.deepEqual(e.llamadas, []);
  assert.match(e.elementos.estadoPermisosP.textContent, /espera.*vuelve a pulsar/);
  pendientes.forEach(f => f()); await apertura;
  await e.context.mxPermisos.solicitar();
  assert.deepEqual(e.llamadas, ["notifications"]);
  assert.match(e.elementos.permisoNotificacionesP.textContent, /Permitido/);
});

test("sin control maestro o clave no solicita notificaciones", async () => {
  for (const config of [{enabled:false,key:"clave"},{enabled:true,key:""}]) {
    const e = preparar(config, {camera:"granted",microphone:"granted",geolocation:"granted",notifications:"prompt"});
    await e.context.mxPermisos.abrir();
    await e.context.mxPermisos.solicitar();
    assert.deepEqual(e.llamadas, []);
    assert.match(e.elementos.estadoPermisosP.textContent, /no se solicitará/);
  }
});

test("al activar Offline tras abrir el panel no se pide permiso de notificaciones", async () => {
  const e = preparar({enabled:true,key:"clave"}, {camera:"granted",microphone:"granted",geolocation:"granted",notifications:"prompt"});
  await e.context.mxPermisos.abrir();
  e.context._modoOfflineP = true;
  await e.context.mxPermisos.solicitar();
  assert.deepEqual(e.llamadas, []);
  assert.match(e.elementos.estadoPermisosP.textContent, /Modo Offline/);
});

test("si no se pueden consultar estados, muestra el rechazo y la guía sin ocultar el error", async () => {
  const e = preparar({enabled:false,key:""}, {camera:"prompt",microphone:"prompt",geolocation:"prompt",notifications:"prompt"}, {queryError:true,denegar:"camera"});
  await e.context.mxPermisos.abrir();
  assert.match(e.elementos.permisoCamaraP.textContent, /No se puede comprobar/);
  await e.context.mxPermisos.solicitar();
  assert.match(e.elementos.permisoCamaraP.textContent, /Bloqueado/);
  assert.match(e.elementos.estadoPermisosP.textContent, /Cámara: rechazado/);
  assert.equal(e.elementos.guiaPermisosP.style.display, "block");
  assert.deepEqual(e.tracks, ["microphone"]);
});

test("no solicita la cámara mientras hay una sesión Solo activa", async () => {
  const e = preparar({enabled:false,key:""}, {camera:"prompt",microphone:"granted",geolocation:"granted",notifications:"prompt"});
  e.context._soloIndividual = {};
  await e.context.mxPermisos.abrir();
  await e.context.mxPermisos.solicitar();
  assert.deepEqual(e.llamadas, []);
  assert.match(e.elementos.estadoPermisosP.textContent, /detén la sesión Solo/);
});

test("solicita secuencialmente y libera ambas pistas antes del GPS y las notificaciones", async () => {
  const e = preparar({enabled:true,key:"clave"}, {camera:"prompt",microphone:"prompt",geolocation:"prompt",notifications:"prompt"});
  const eventos = [];
  let terminarMedia, terminarGps, terminarAvisos;
  e.navigator.mediaDevices.getUserMedia = opciones => {
    assert.equal(opciones.video, true); assert.equal(opciones.audio, true);
    eventos.push("media");
    return new Promise(resolve => { terminarMedia = () => resolve({getTracks:()=>[
      {stop:()=>eventos.push("parar cámara")},{stop:()=>eventos.push("parar micro")}
    ]}); });
  };
  e.navigator.geolocation.getCurrentPosition = ok => { eventos.push("gps"); terminarGps = ok; };
  e.Notification.requestPermission = () => {
    eventos.push("avisos");
    return new Promise(resolve => { terminarAvisos = resolve; });
  };
  await e.context.mxPermisos.abrir();
  const solicitud = e.context.mxPermisos.solicitar();
  assert.equal(e.elementos.solicitarPermisosP.disabled, true);
  assert.equal(e.elementos.solicitarPermisosP.textContent, "Solicitando...");
  assert.deepEqual(eventos, ["media"]);
  terminarMedia(); await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(eventos, ["media","parar cámara","parar micro","gps"]);
  assert.match(e.elementos.permisoCamaraP.textContent, /Permitido/);
  terminarGps({}); await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(eventos, ["media","parar cámara","parar micro","gps","avisos"]);
  terminarAvisos("granted"); await solicitud;
  assert.equal(e.elementos.solicitarPermisosP.disabled, false);
  assert.equal(e.elementos.solicitarPermisosP.textContent, "Solicitar permisos pendientes");
  assert.match(e.elementos.permisoNotificacionesP.textContent, /Permitido/);
});

test("si falla la petición conjunta, prueba micro y cámara por separado en ese orden", async () => {
  const e = preparar({enabled:true,key:"clave"}, {camera:"prompt",microphone:"prompt",geolocation:"prompt",notifications:"prompt"}, {denegar:"camera"});
  await e.context.mxPermisos.abrir();
  await e.context.mxPermisos.solicitar();
  assert.deepEqual(e.llamadas, ["camera+microphone","microphone","camera","geolocation","notifications"]);
  assert.deepEqual(e.tracks, ["microphone"]);
  assert.match(e.elementos.permisoCamaraP.textContent, /Bloqueado/);
  assert.match(e.elementos.permisoMicroP.textContent, /Permitido/);
  assert.equal(e.elementos.guiaPermisosP.style.display, "block");
  const html = fs.readFileSync(path.join(__dirname, "..", "piloto.html"), "utf8");
  assert.match(html, /El navegador tiene bloqueado este permiso\..*Activar manualmente y pulsa Recargar/);
});

test("si el navegador no muestra notificaciones, mantiene Pendiente y ofrece usar Avisos", async () => {
  const e = preparar({enabled:true,key:"clave"}, {camera:"granted",microphone:"granted",geolocation:"granted",notifications:"prompt"});
  e.Notification.requestPermission = () => Promise.resolve("default");
  await e.context.mxPermisos.abrir();
  await e.context.mxPermisos.solicitar();
  assert.match(e.elementos.permisoNotificacionesP.textContent, /Pendiente/);
  assert.match(e.elementos.estadoPermisosP.textContent, /no mostró.*Avisos/);
  assert.equal(e.elementos.solicitarPermisosP.disabled, false);
});

test("una notificación denegada con error muestra la guía y reactiva el botón", async () => {
  const e = preparar({enabled:true,key:"clave"}, {camera:"granted",microphone:"granted",geolocation:"granted",notifications:"prompt"});
  e.Notification.requestPermission = () => {
    e.Notification.permission = "denied";
    return Promise.reject(new Error("bloqueado"));
  };
  await e.context.mxPermisos.abrir();
  await e.context.mxPermisos.solicitar();
  assert.match(e.elementos.permisoNotificacionesP.textContent, /Bloqueado/);
  assert.equal(e.elementos.guiaPermisosP.style.display, "block");
  assert.match(e.elementos.estadoPermisosP.textContent, /Notificaciones: bloqueado/);
  assert.equal(e.elementos.solicitarPermisosP.disabled, false);
});

test("un rechazo de GPS no impide solicitar las notificaciones restantes", async () => {
  const e = preparar({enabled:true,key:"clave"}, {camera:"granted",microphone:"granted",geolocation:"prompt",notifications:"prompt"});
  e.navigator.geolocation.getCurrentPosition = (_, error) => {
    e.llamadas.push("geolocation");
    error({code:1,message:"rechazado"});
  };
  await e.context.mxPermisos.abrir();
  await e.context.mxPermisos.solicitar();
  assert.deepEqual(e.llamadas, ["geolocation","notifications"]);
  assert.match(e.elementos.permisoUbicacionP.textContent, /Bloqueado/);
  assert.match(e.elementos.permisoNotificacionesP.textContent, /Permitido/);
  assert.equal(e.elementos.guiaPermisosP.style.display, "block");
});

test("cerrar y reabrir durante una solicitud no inicia más diálogos y conserva el resultado", async () => {
  const e = preparar({enabled:true,key:"clave"}, {camera:"prompt",microphone:"prompt",geolocation:"prompt",notifications:"prompt"}, {queryError:true});
  let terminar;
  e.navigator.mediaDevices.getUserMedia = () => {
    e.llamadas.push("camera+microphone");
    return new Promise(resolve => { terminar = resolve; });
  };
  await e.context.mxPermisos.abrir();
  const solicitud = e.context.mxPermisos.solicitar();
  e.context.mxPermisos.cerrar();
  await e.context.mxPermisos.abrir();
  assert.equal(e.elementos.solicitarPermisosP.disabled, true);
  terminar({getTracks:()=>[{stop(){}}]});
  await solicitud;
  assert.deepEqual(e.llamadas, ["camera+microphone"]);
  assert.equal(e.elementos.solicitarPermisosP.disabled, false);
  assert.match(e.elementos.permisoCamaraP.textContent, /Permitido/);
  assert.match(e.elementos.permisoMicroP.textContent, /Permitido/);
});
