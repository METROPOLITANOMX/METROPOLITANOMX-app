/*
 * Cloudflare Worker (módulo, sin npm).
 * FIREBASE_DB_URL: URL raíz de Firebase o de la rama /mx_pro.
 * VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY: claves P-256 base64url sin comprimir.
 * VAPID_SUBJECT: mailto: o URL https: de contacto.
 * Secretos adicionales necesarios con las reglas actuales:
 * FIREBASE_SERVICE_ACCOUNT_JSON: JSON de una cuenta de servicio con acceso a RTDB.
 * PUSH_AUTH_TOKEN: secreto aleatorio de al menos 32 caracteres para el emisor servidor.
 *
 * Enviar Authorization: Bearer <PUSH_AUTH_TOKEN>. No incluir este secreto en
 * JavaScript del navegador: el emisor debe ser un servidor de confianza.
 */
const encoder = new TextEncoder();
const oauthUrl = "https://oauth2.googleapis.com/token";

function bytesBase64url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+={0,2}$/.test(value)) throw new Error("Base64url inválido");
  const raw = value.replace(/=+$/, "").replace(/-/g, "+").replace(/_/g, "/");
  const text = atob(raw + "=".repeat((4 - raw.length % 4) % 4));
  return Uint8Array.from(text, c => c.charCodeAt(0));
}
function base64url(bytes) {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function juntar(...arrays) {
  const result = new Uint8Array(arrays.reduce((n, a) => n + a.length, 0));
  let offset = 0;
  for (const array of arrays) { result.set(array, offset); offset += array.length; }
  return result;
}
function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status, headers:{"Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store"}
  });
}
function validarConfiguracion(env) {
  const database = new URL(env.FIREBASE_DB_URL);
  if (database.protocol !== "https:" || database.username || database.password || database.port ||
      database.search || database.hash || !/(^|\.)(firebaseio\.com|firebasedatabase\.app)$/i.test(database.hostname))
    throw new Error("FIREBASE_DB_URL debe ser una URL HTTPS de Firebase sin parámetros.");
  if (!/^\/(?:mx_pro\/?)?$/.test(database.pathname))
    throw new Error("FIREBASE_DB_URL debe apuntar a la raíz o a /mx_pro.");
  database.pathname = "/mx_pro";
  const publica = bytesBase64url(env.VAPID_PUBLIC_KEY);
  const privada = bytesBase64url(env.VAPID_PRIVATE_KEY);
  if (publica.length !== 65 || publica[0] !== 4 || privada.length !== 32)
    throw new Error("Las claves VAPID deben ser claves P-256 base64url.");
  if (typeof env.VAPID_SUBJECT !== "string" || !/^(mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s]+)$/i.test(env.VAPID_SUBJECT))
    throw new Error("VAPID_SUBJECT debe ser mailto: o una URL HTTPS.");
  if (typeof env.PUSH_AUTH_TOKEN !== "string" || env.PUSH_AUTH_TOKEN.length < 32)
    throw new Error("Configura PUSH_AUTH_TOKEN como secreto aleatorio de al menos 32 caracteres.");
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) throw new Error("Configura FIREBASE_SERVICE_ACCOUNT_JSON como secreto.");
  return {database:database.href.replace(/\/+$/, ""), publica, privada};
}
async function tokenValido(request, secreto) {
  const auth = request.headers.get("Authorization") || "";
  const recibido = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const [a,b] = await Promise.all([crypto.subtle.digest("SHA-256", encoder.encode(recibido)),
    crypto.subtle.digest("SHA-256", encoder.encode(secreto))]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diferencia = 0;
  for (let i = 0; i < x.length; i++) diferencia |= x[i] ^ y[i];
  return !!recibido && diferencia === 0;
}
async function tokenFirebase(json) {
  let cuenta;
  try { cuenta = JSON.parse(json); }
  catch (error) { throw new Error("El JSON de la cuenta de servicio no es válido."); }
  if (!cuenta.client_email || typeof cuenta.private_key !== "string")
    throw new Error("Cuenta de servicio Firebase incompleta.");
  const pem = cuenta.private_key.match(/^-----BEGIN PRIVATE KEY-----\s*([\s\S]+?)\s*-----END PRIVATE KEY-----\s*$/);
  if (!pem) throw new Error("La clave de la cuenta de servicio debe estar en formato PKCS#8.");
  const binario = atob(pem[1].replace(/\s/g, ""));
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(binario, c => c.charCodeAt(0)),
    {name:"RSASSA-PKCS1-v1_5", hash:"SHA-256"}, false, ["sign"]);
  const ahora = Math.floor(Date.now() / 1000);
  const cabecera = base64url(encoder.encode(JSON.stringify({alg:"RS256",typ:"JWT"})));
  const datos = base64url(encoder.encode(JSON.stringify({
    iss:cuenta.client_email, scope:"https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email",
    aud:oauthUrl, iat:ahora, exp:ahora + 3600
  })));
  const entrada = cabecera + "." + datos;
  const firma = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(entrada));
  const response = await fetch(oauthUrl, {
    method:"POST", headers:{"Content-Type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer", assertion:entrada + "." + base64url(new Uint8Array(firma))}),
    redirect:"error"
  });
  if (!response.ok) throw new Error("No se pudo autenticar la cuenta de servicio (HTTP " + response.status + ").");
  const token = await response.json();
  if (typeof token.access_token !== "string" || !token.access_token) throw new Error("Google no devolvió un token de acceso.");
  return token.access_token;
}
async function leerFirebase(base, ruta, token) {
  const response = await fetch(base + "/" + ruta + ".json", {
    headers:{Authorization:"Bearer " + token}, redirect:"error"
  });
  if (!response.ok) throw new Error("Firebase rechazó la lectura (HTTP " + response.status + ").");
  return response.json();
}
function endpointSeguro(valor) {
  if (typeof valor !== "string") throw new Error("Suscripción sin endpoint.");
  const url = new URL(valor);
  const host = url.hostname.toLowerCase();
  const permitido = host === "fcm.googleapis.com" || host === "updates.push.services.mozilla.com" ||
    host === "web.push.apple.com" || host.endsWith(".push.apple.com") ||
    host === "notify.windows.com" || host.endsWith(".notify.windows.com");
  if (!permitido || url.protocol !== "https:" || url.port || url.username || url.password || url.hash)
    throw new Error("Servicio Push no permitido.");
  return url;
}
async function hkdf(entrada, sal, info, longitud) {
  const key = await crypto.subtle.importKey("raw", entrada, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({name:"HKDF",hash:"SHA-256",salt:sal,info}, key, longitud * 8));
}
async function cifrar(suscripcion, contenido) {
  const cliente = bytesBase64url(suscripcion.keys.p256dh), auth = bytesBase64url(suscripcion.keys.auth);
  if (cliente.length !== 65 || cliente[0] !== 4 || auth.length !== 16) throw new Error("Claves de suscripción inválidas.");
  const claveCliente = await crypto.subtle.importKey("raw", cliente, {name:"ECDH",namedCurve:"P-256"}, false, []);
  const pareja = await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"}, true, ["deriveBits"]);
  const publica = new Uint8Array(await crypto.subtle.exportKey("raw", pareja.publicKey));
  const compartido = await crypto.subtle.deriveBits({name:"ECDH",public:claveCliente}, pareja.privateKey, 256);
  const ikm = await hkdf(compartido, auth, juntar(encoder.encode("WebPush: info\0"), cliente, publica), 32);
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(ikm, sal, encoder.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(ikm, sal, encoder.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce}, key, juntar(contenido, new Uint8Array([2]))));
  const cabecera = new Uint8Array(21);
  cabecera.set(sal); new DataView(cabecera.buffer).setUint32(16, 4096); cabecera[20] = publica.length;
  return juntar(cabecera, publica, cifrado);
}
async function autorizacionVapid(url, configuracion, subject) {
  const p = configuracion.publica, d = configuracion.privada;
  const key = await crypto.subtle.importKey("jwk", {
    kty:"EC",crv:"P-256",x:base64url(p.slice(1,33)),y:base64url(p.slice(33)),d:base64url(d),ext:true
  }, {name:"ECDSA",namedCurve:"P-256"}, false, ["sign"]);
  const cabecera = base64url(encoder.encode(JSON.stringify({typ:"JWT",alg:"ES256"})));
  const datos = base64url(encoder.encode(JSON.stringify({aud:url.origin,exp:Math.floor(Date.now()/1000)+43200,sub:subject})));
  const entrada = cabecera + "." + datos;
  const firma = new Uint8Array(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"}, key, encoder.encode(entrada)));
  if (firma.length !== 64) throw new Error("Firma VAPID inválida.");
  return "vapid t=" + entrada + "." + base64url(firma) + ", k=" + base64url(p);
}
async function enviar(suscripcion, contenido, configuracion, subject) {
  const url = endpointSeguro(suscripcion.endpoint);
  if (!suscripcion.keys || typeof suscripcion.keys !== "object") throw new Error("Suscripción sin claves.");
  const [cuerpo, autorizacion] = await Promise.all([
    cifrar(suscripcion, contenido), autorizacionVapid(url, configuracion, subject)
  ]);
  const respuesta = await fetch(url.href, {
    method:"POST", headers:{TTL:"86400","Content-Encoding":"aes128gcm","Content-Type":"application/octet-stream",Authorization:autorizacion},
    body:cuerpo, redirect:"error"
  });
  if (!respuesta.ok) {
    const error = new Error("El servicio Push rechazó el envío.");
    error.pushStatus = respuesta.status;
    throw error;
  }
}
export default {
  async fetch(request, env) {
    if (request.method !== "POST") return jsonResponse(405, {error:"Usa POST."});
    let configuracion;
    try { configuracion = validarConfiguracion(env); }
    catch (error) { console.error("Configuración Push:", error.message); return jsonResponse(503, {error:"Configuración del Worker incompleta o inválida."}); }
    if (!await tokenValido(request, env.PUSH_AUTH_TOKEN)) return jsonResponse(401, {error:"No autorizado."});
    let evento;
    try { evento = await request.json(); }
    catch (error) { return jsonResponse(400, {error:"El cuerpo debe ser JSON válido."}); }
    if (!evento || typeof evento !== "object" || Array.isArray(evento) ||
        typeof evento.tipo !== "string" || !evento.tipo.trim() || evento.tipo.length > 80 ||
        typeof evento.titulo !== "string" || !evento.titulo.trim() || evento.titulo.length > 120 ||
        typeof evento.mensaje !== "string" || !evento.mensaje.trim() || evento.mensaje.length > 1000 ||
        typeof evento.pilotoId !== "string" || !evento.pilotoId || evento.pilotoId.length > 128 ||
        !Number.isFinite(evento.timestamp))
      return jsonResponse(400, {error:"Evento incompleto o inválido."});
    const contenido = encoder.encode(JSON.stringify({title:evento.titulo,body:evento.mensaje}));
    if (contenido.length > 3993) return jsonResponse(400, {error:"La notificación es demasiado larga."});
    let suscripciones, habilitado, clave;
    try {
      const token = await tokenFirebase(env.FIREBASE_SERVICE_ACCOUNT_JSON);
      [habilitado, clave, suscripciones] = await Promise.all([
        leerFirebase(configuracion.database, "configuracionGlobal/pushHabilitado", token),
        leerFirebase(configuracion.database, "configuracionGlobal/fcmVapidKey", token),
        leerFirebase(configuracion.database, "pilotosNotificaciones", token)
      ]);
    } catch (error) {
      console.error("No se pudieron leer las suscripciones:", error.message);
      return jsonResponse(502, {error:"No se pudo acceder a Firebase; revisa la cuenta de servicio y sus permisos."});
    }
    if (habilitado !== true || clave !== env.VAPID_PUBLIC_KEY)
      return jsonResponse(403, {error:"Los avisos están desactivados o la clave VAPID no coincide con Firebase."});
    if (suscripciones !== null && (typeof suscripciones !== "object" || Array.isArray(suscripciones)))
      return jsonResponse(502, {error:"El formato de suscripciones de Firebase es inválido."});
    const destinos = Object.entries(suscripciones || {}).filter(([id, s]) => id !== evento.pilotoId && s && s.activo !== false);
    let enviados = 0, fallidos = 0;
    for (let i = 0; i < destinos.length; i += 5) {
      await Promise.all(destinos.slice(i, i + 5).map(async ([, suscripcion]) => {
        try { await enviar(suscripcion, contenido, configuracion, env.VAPID_SUBJECT); enviados++; }
        catch (error) {
          fallidos++;
          console.warn(error && error.pushStatus ? "El servicio Push rechazó un envío (HTTP " + error.pushStatus + ")." :
            "No se pudo enviar una notificación Push; revisa la suscripción y el cifrado.");
        }
      }));
    }
    return jsonResponse(fallidos ? 207 : 200, {enviados, fallidos});
  }
};
