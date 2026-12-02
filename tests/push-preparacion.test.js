"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");

function admin() {
  const elements = {};
  const stored = {pushHabilitado:false, fcmVapidKey:"clave", pushEndpointUrl:""};
  const context = {
    URL, Promise, FB_ROOT:"https://firebase.test/mx_pro",
    document:{getElementById(id) { return elements[id] || (elements[id] = {value:"", textContent:""}); }},
    fbAdminJson:async (url, options) => {
      const key = url.match(/\/([^/]+)\.json/)[1];
      if (options) stored[key] = JSON.parse(options.body);
      return stored[key];
    }
  };
  const source = fs.readFileSync(path.join(root, "mx-admin.js"), "utf8");
  vm.createContext(context);
  vm.runInContext(source.slice(source.indexOf("var estadoPushAdmin = null;"), source.indexOf("function resumenBoteAdmin(")), context);
  return {context, elements, stored};
}

test("administración carga y cambia el control maestro, valida URL y guarda configuración", async () => {
  const {context:c, elements:e, stored} = admin();
  await c.cargarConfiguracionPushAdmin();
  assert.equal(e.estadoPushAdmin.textContent, "DESACTIVADAS");
  await c.alternarPushAdmin();
  assert.equal(stored.pushHabilitado, true);
  assert.equal(e.estadoPushAdmin.textContent, "ACTIVADAS");
  e.pushEndpointUrlAdmin.value = "http://example.test/";
  c.guardarConfiguracionPushAdmin();
  assert.match(e.msgPushAdmin.textContent, /HTTPS/);
  assert.equal(stored.pushEndpointUrl, "");
  e.pushEndpointUrlAdmin.value = "https://example.test/push";
  e.fcmVapidKeyAdmin.value = "nueva";
  await c.guardarConfiguracionPushAdmin();
  assert.equal(stored.pushEndpointUrl, "https://example.test/push");
  assert.equal(stored.fcmVapidKey, "nueva");
});

function worker(enabled, key, reject) {
  const listeners = {}, notifications = [], opened = [], errors = [];
  const scope = "https://app.test/app/";
  const self = {
    location:{origin:"https://app.test"},
    registration:{scope, showNotification:async (...args) => notifications.push(args)},
    clients:{matchAll:async () => [], openWindow:async url => opened.push(url)},
    addEventListener:(name, fn) => { listeners[name] = fn; }
  };
  const context = {
    self, URL, Promise,
    console:{error:(...args) => errors.push(args)},
    fetch:async url => {
      if (reject) throw new Error("offline");
      return {ok:true, json:async () => url.includes("pushHabilitado") ? enabled : key};
    }
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, "sw.js"), "utf8"), context);
  return {listeners, notifications, opened, errors};
}

async function push(state, payload) {
  let work;
  state.listeners.push({data:{json:() => payload}, waitUntil:p => {work=p;}});
  await work;
}

test("el service worker exige interruptor activo y clave antes de mostrar un aviso", async () => {
  for (const [enabled, key, offline] of [[false,"clave",false],[true,"",false],[true,"clave",true]]) {
    const state = worker(enabled, key, offline);
    await push(state, {title:"Prueba",body:"Mensaje"});
    assert.equal(state.notifications.length, 0);
    if (offline) assert.equal(state.errors.length, 1);
  }
  const state = worker(true,"clave",false);
  await push(state, {title:"Prueba",body:"Mensaje",url:"https://externo.test/"});
  assert.equal(state.notifications[0][0], "Prueba");
  assert.equal(state.notifications[0][1].body, "Mensaje");
  assert.equal(state.notifications[0][1].data.url, "https://app.test/app/piloto.html");
  let work, closed = false;
  state.listeners.notificationclick({
    notification:{data:{url:"https://externo.test/"}, close(){closed=true;}},
    waitUntil:p => {work=p;}
  });
  await work;
  assert.equal(closed, true);
  assert.deepEqual(state.opened, ["https://app.test/app/piloto.html"]);
});
