"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "..", "mx-push.js"), "utf8");
const vapid = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString("base64url");

function preparar(config = {enabled:true,key:vapid}) {
  const elements = {
    btnAvisosP:{style:{}, attrs:{}, setAttribute(k,v){this.attrs[k]=v;}, getAttribute(k){return this.attrs[k];}},
    estadoAvisosP:{textContent:""}
  };
  const stored = {}, writes = [], requests = [];
  let subscription = null, failWrite = false;
  const localStorage = {
    getItem:key => stored[key] || null,
    setItem:(key, value) => {stored[key]=String(value);},
    removeItem:key => {delete stored[key];}
  };
  const pushManager = {
    getSubscription:async () => subscription,
    subscribe:async options => {
      requests.push(options);
      subscription = {
        toJSON:() => ({endpoint:"https://push.example/abc",keys:{p256dh:"clave",auth:"auth"}}),
        unsubscribe:async () => {subscription=null; return true;}
      };
      return subscription;
    }
  };
  const registration = {pushManager};
  const context = {
    uid:"ana", miNom:"Ana", FB_ROOT:"https://firebase.test/mx_pro", _modoOfflineP:false,
    navigator:{onLine:true, serviceWorker:{getRegistration:async () => registration}},
    window:{crypto:{getRandomValues:array => array.fill(12)}, addEventListener() {}},
    document:{visibilityState:"visible", getElementById:id => elements[id], addEventListener() {}},
    Notification:{permission:"default",requestPermission() {requests.push("permiso");this.permission="granted";return Promise.resolve("granted");}},
    PushManager:function(){}, localStorage, Uint8Array, Promise,
    atob:value => Buffer.from(value,"base64").toString("binary"),
    ahoraSrv:() => 123456, console:{error() {}},
    fetch:async (url, options = {}) => {
      if (options.method === "PUT") {
        writes.push({url, data:JSON.parse(options.body)});
        return {ok:!failWrite,status:403};
      }
      return {ok:true,json:async () => url.includes("pushHabilitado") ? config.enabled : config.key};
    }
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return {context,elements,stored,writes,requests, setFailWrite:value => {failWrite=value;}};
}

test("suscribe y desactiva sin exponer claves ni pedir permiso al iniciar", async () => {
  const e = preparar();
  await e.context.mxPush.inicializar();
  assert.equal(e.elements.btnAvisosP.style.display,"block");
  assert.deepEqual(e.requests,[]);
  await e.context.mxPush.alternar();
  assert.equal(e.requests[0],"permiso");
  assert.equal(e.requests[1].userVisibleOnly,true);
  assert.equal(e.requests[1].applicationServerKey.length,65);
  assert.match(e.writes[0].url,/pilotosNotificaciones\/ana\.json$/);
  assert.equal(e.writes[0].data.activo,true);
  assert.equal(e.writes[0].data.endpoint,"https://push.example/abc");
  assert.match(e.writes[0].data.control,/^[a-f0-9]{64}$/);
  assert.equal(e.elements.btnAvisosP.attrs["aria-pressed"],"true");
  await e.context.mxPush.alternar();
  assert.equal(e.writes[1].data.activo,false);
  assert.equal(e.writes[1].data.endpoint,undefined);
  assert.equal(e.elements.btnAvisosP.attrs["aria-pressed"],"false");
});

test("sin configuración no se muestra el botón ni se solicita permiso", async () => {
  for (const config of [{enabled:false,key:vapid},{enabled:true,key:""}]) {
    const e=preparar(config);
    await e.context.mxPush.inicializar();
    await e.context.mxPush.alternar();
    assert.equal(e.elements.btnAvisosP.style.display,"none");
    assert.equal(e.requests.length,0);
    assert.equal(e.writes.length,0);
  }
});

test("no confirma la suscripción si Firebase rechaza el registro", async () => {
  const e=preparar();
  await e.context.mxPush.inicializar();
  e.setFailWrite(true);
  await e.context.mxPush.alternar();
  assert.match(e.elements.estadoAvisosP.textContent,/HTTP 403/);
  await e.context.mxPush.inicializar();
  assert.equal(e.elements.btnAvisosP.attrs["aria-pressed"],"false");
  e.setFailWrite(false);
  await e.context.mxPush.alternar();
  assert.equal(e.elements.btnAvisosP.attrs["aria-pressed"],"true");
});
