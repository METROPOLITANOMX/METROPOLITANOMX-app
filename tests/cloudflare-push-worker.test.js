"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {webcrypto} = require("node:crypto");

const crypto = globalThis.crypto || webcrypto;
const encoder = new TextEncoder();
const b64 = b => Buffer.from(b).toString("base64url");
const unb64 = s => new Uint8Array(Buffer.from(s, "base64url"));
const concat = (...parts) => new Uint8Array(Buffer.concat(parts.map(p => Buffer.from(p))));
const source = fs.readFileSync(path.join(__dirname, "..", "cloudflare-push-worker.js"), "utf8");
const workerPromise = import("data:text/javascript;base64," + Buffer.from(source).toString("base64")).then(m => m.default);

async function hkdf(input, salt, info, length) {
  const key = await crypto.subtle.importKey("raw", input, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({name:"HKDF",hash:"SHA-256",salt,info}, key, length * 8));
}
async function setup() {
  const vapid = await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"}, true, ["sign","verify"]);
  const publicKey = new Uint8Array(await crypto.subtle.exportKey("raw", vapid.publicKey));
  const privateKey = await crypto.subtle.exportKey("jwk", vapid.privateKey);
  const cliente = await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"}, true, ["deriveBits"]);
  const clientePublica = new Uint8Array(await crypto.subtle.exportKey("raw", cliente.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const cuenta = await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:1024,
    publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"}, true, ["sign","verify"]);
  const pem = "-----BEGIN PRIVATE KEY-----\n" + Buffer.from(await crypto.subtle.exportKey("pkcs8", cuenta.privateKey)).toString("base64") + "\n-----END PRIVATE KEY-----";
  const env = {
    FIREBASE_DB_URL:"https://proyecto.firebaseio.com/mx_pro",
    VAPID_PUBLIC_KEY:b64(publicKey), VAPID_PRIVATE_KEY:privateKey.d, VAPID_SUBJECT:"mailto:radio@example.com",
    FIREBASE_SERVICE_ACCOUNT_JSON:JSON.stringify({client_email:"worker@example.com",private_key:pem}),
    PUSH_AUTH_TOKEN:"un-secreto-de-prueba-suficientemente-largo"
  };
  const suscripcion = {activo:true,endpoint:"https://fcm.googleapis.com/fcm/send/destino",
    keys:{p256dh:b64(clientePublica),auth:b64(auth)}};
  return {env,vapid,cliente,clientePublica,auth,cuenta,suscripcion};
}
function request(env, data = {tipo:"entrada",titulo:"Circuito",mensaje:"Vamos a rodar",pilotoId:"ana",timestamp:123}) {
  return new Request("https://worker.example/", {method:"POST",
    headers:{"Content-Type":"application/json",Authorization:"Bearer " + env.PUSH_AUTH_TOKEN},body:JSON.stringify(data)});
}
function mockFirebase(e, opciones = {}) {
  const calls = [];
  const fetch = async (value, opt = {}) => {
    const url = String(value); calls.push({url,opt});
    if (url === "https://oauth2.googleapis.com/token") {
      const assertion = opt.body.get("assertion").split(".");
      assert.equal(await crypto.subtle.verify("RSASSA-PKCS1-v1_5",e.cuenta.publicKey,unb64(assertion[2]),
        encoder.encode(assertion[0] + "." + assertion[1])),true);
      return Response.json({access_token:"token-prueba"});
    }
    if (url.startsWith(e.env.FIREBASE_DB_URL)) {
      assert.equal(opt.headers.Authorization,"Bearer token-prueba");
      if (opciones.firebaseError) return new Response("",{status:403});
      if (url.endsWith("/configuracionGlobal/pushHabilitado.json")) return Response.json(opciones.disabled ? false : true);
      if (url.endsWith("/configuracionGlobal/fcmVapidKey.json")) return Response.json(e.env.VAPID_PUBLIC_KEY);
      if (url.endsWith("/pilotosNotificaciones.json")) return Response.json(opciones.suscripciones || {ana:e.suscripcion,beto:e.suscripcion,inactivo:{activo:false}});
    }
    if (url.startsWith("https://fcm.googleapis.com/")) return new Response("",{status:opciones.pushError || 201});
    throw new Error("URL inesperada: " + url);
  };
  return {fetch,calls};
}
async function withFetch(fetch, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = fetch;
  try { return await fn(); } finally { globalThis.fetch = original; }
}

test("cifra Web Push interoperable y excluye al piloto y las suscripciones desactivadas", async () => {
  const e = await setup(), mock = mockFirebase(e), worker = await workerPromise;
  await withFetch(mock.fetch, async () => {
    const response = await worker.fetch(request(e.env), e.env);
    assert.equal(response.status,200);
    assert.deepEqual(await response.json(),{enviados:1,fallidos:0});
  });
  const entregas = mock.calls.filter(c => c.url.startsWith("https://fcm.googleapis.com/"));
  assert.equal(entregas.length,1);
  const entrega = entregas[0], body = entrega.opt.body;
  assert.equal(entrega.opt.headers["Content-Encoding"],"aes128gcm");
  assert.equal(entrega.opt.redirect,"error");
  const match = entrega.opt.headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.ok(match); assert.equal(match[2],e.env.VAPID_PUBLIC_KEY);
  const jwt = match[1].split(".");
  assert.equal(await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},e.vapid.publicKey,unb64(jwt[2]),
    encoder.encode(jwt[0] + "." + jwt[1])),true);
  assert.equal(JSON.parse(Buffer.from(unb64(jwt[1])).toString()).aud,"https://fcm.googleapis.com");
  assert.equal(new DataView(body.buffer,body.byteOffset).getUint32(16),4096);
  const publica = body.slice(21,21+body[20]);
  const serverKey = await crypto.subtle.importKey("raw",publica,{name:"ECDH",namedCurve:"P-256"},false,[]);
  const secret = await crypto.subtle.deriveBits({name:"ECDH",public:serverKey},e.cliente.privateKey,256);
  const ikm = await hkdf(secret,e.auth,concat(encoder.encode("WebPush: info\0"),e.clientePublica,publica),32);
  const cek = await hkdf(ikm,body.slice(0,16),encoder.encode("Content-Encoding: aes128gcm\0"),16);
  const nonce = await hkdf(ikm,body.slice(0,16),encoder.encode("Content-Encoding: nonce\0"),12);
  const key = await crypto.subtle.importKey("raw",cek,"AES-GCM",false,["decrypt"]);
  const plain = new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:nonce},key,body.slice(21+body[20])));
  assert.equal(plain[plain.length-1],2);
  assert.deepEqual(JSON.parse(Buffer.from(plain.slice(0,-1)).toString()),{title:"Circuito",body:"Vamos a rodar"});
});

test("rechaza accesos anónimos o configuración incompleta sin contactar con Firebase", async () => {
  const e = await setup(), worker = await workerPromise, mock = mockFirebase(e);
  await withFetch(mock.fetch, async () => {
    assert.equal((await worker.fetch(new Request("https://worker.example/",{method:"POST",body:"{}"}),e.env)).status,401);
    assert.equal((await worker.fetch(request(e.env),{...e.env,PUSH_AUTH_TOKEN:""})).status,503);
    assert.equal((await worker.fetch(new Request("https://worker.example/",{method:"GET"}),e.env)).status,405);
    assert.equal((await worker.fetch(request(e.env,{titulo:"solo título"}),e.env)).status,400);
  });
  assert.equal(mock.calls.length,0);
});

test("respeta el control maestro y comunica errores de Firebase o de entrega", async () => {
  const e = await setup(), worker = await workerPromise;
  const off = mockFirebase(e,{disabled:true});
  await withFetch(off.fetch,async () => assert.equal((await worker.fetch(request(e.env),e.env)).status,403));
  assert.equal(off.calls.some(c => c.url.startsWith("https://fcm.googleapis.com/")),false);
  const denied = mockFirebase(e,{firebaseError:true});
  await withFetch(denied.fetch,async () => assert.equal((await worker.fetch(request(e.env),e.env)).status,502));
  const failed = mockFirebase(e,{pushError:410});
  await withFetch(failed.fetch,async () => {
    const response = await worker.fetch(request(e.env),e.env);
    assert.equal(response.status,207);
    assert.deepEqual(await response.json(),{enviados:0,fallidos:1});
  });
});

test("no envía credenciales a endpoints ajenos a proveedores Push", async () => {
  const e = await setup(), worker = await workerPromise;
  const mock = mockFirebase(e,{suscripciones:{beto:{...e.suscripcion,endpoint:"https://atacante.example/robo"}}});
  await withFetch(mock.fetch,async () => {
    const response = await worker.fetch(request(e.env),e.env);
    assert.equal(response.status,207);
    assert.deepEqual(await response.json(),{enviados:0,fallidos:1});
  });
  assert.equal(mock.calls.some(c => c.url.includes("atacante.example")),false);
});
