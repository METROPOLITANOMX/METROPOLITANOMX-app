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
  const document = {getElementById:id => elementos[id], addEventListener() {}, visibilityState:"visible"};
  const navigator = {
    onLine:true,
    permissions:{query:async ({name}) => {
      if (opciones.queryError) throw new Error("no compatible");
      return permisos[name];
    }},
    mediaDevices:{getUserMedia:async tipo => {
      const nombre = tipo.video ? "camera" : "microphone";
      llamadas.push(nombre);
      if (opciones.denegar === nombre) throw Object.assign(new Error("rechazado"), {name:"NotAllowedError"});
      if (permisos[nombre]) permisos[nombre].state = "granted";
      return {getTracks:() => [{stop:() => tracks.push(nombre)}]};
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
    navigator, document, Notification, Promise, FB_ROOT:"https://firebase.test/mx_pro", _modoOfflineP:false,
    console:{warn() {}}, setTimeout, clearTimeout,
    fetch:async url => ({ok:true, json:async () => url.includes("pushHabilitado") ? config.enabled : config.key})
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return {context, elementos, permisos, llamadas, tracks};
}

test("muestra estados, observa cambios y solicita solo pendientes liberando las pistas", async () => {
  const e = preparar({enabled:true,key:"clave"}, {camera:"prompt",microphone:"denied",geolocation:"prompt",notifications:"prompt"});
  await e.context.mxPermisos.abrir();
  assert.match(e.elementos.permisoMicroP.textContent, /Bloqueado/);
  assert.equal(e.elementos.guiaPermisosP.style.display, "block");
  await e.context.mxPermisos.solicitar();
  assert.deepEqual(e.llamadas, ["notifications","camera","geolocation"]);
  assert.deepEqual(e.tracks, ["camera"]);
  assert.match(e.elementos.permisoCamaraP.textContent, /Permitido/);
  e.permisos.microphone.state = "granted";
  e.permisos.microphone.onchange();
  assert.match(e.elementos.permisoMicroP.textContent, /Permitido/);
  assert.equal(e.elementos.guiaPermisosP.style.display, "none");
  e.context.mxPermisos.cerrar();
  assert.equal(e.permisos.microphone.onchange, null);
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
