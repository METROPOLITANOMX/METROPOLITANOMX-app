var mxPush = (function() {
  var habilitado = false, claveVapid = "", registro = null, ocupado = false, consulta = 0;
  var boton = document.getElementById("btnAvisosP"), estado = document.getElementById("estadoAvisosP");
  var claveControl = "mxp_push_control_" + uid, clavePropietario = "mxp_push_propietario";
  var claveRegistrada = "mxp_push_registrado_" + uid;

  function ruta() {
    if (!uid || /[.#$\[\]\/]/.test(uid)) throw new Error("ID de piloto no válido para avisos.");
    return FB_ROOT + "/pilotosNotificaciones/" + encodeURIComponent(uid) + ".json";
  }
  function disponible() {
    return !(typeof _modoOfflineP !== "undefined" && _modoOfflineP) && navigator.onLine !== false;
  }
  function leer(url) {
    return fetch(url, {cache:"no-store"}).then(function(res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    });
  }
  function pintar(activo) {
    boton.textContent = activo ? "🔔 Avisos: ON" : "🔔 Avisos: OFF";
    boton.setAttribute("aria-pressed", activo ? "true" : "false");
  }
  function inicializar() {
    if (ocupado) return Promise.resolve();
    var actual = ++consulta;
    habilitado = false; claveVapid = "";
    boton.disabled = true;
    boton.textContent = "🔔 Avisos: no disponibles";
    if (!disponible()) {
      estado.textContent = "Avisos no disponibles sin conexión o en Modo Offline.";
      return Promise.resolve();
    }
    estado.textContent = "Comprobando avisos...";
    return Promise.all(["pushHabilitado", "fcmVapidKey"].map(function(nombre) {
      return leer(FB_ROOT + "/configuracionGlobal/" + nombre + ".json");
    })).then(function(datos) {
      if (actual !== consulta || !disponible()) return;
      habilitado = datos[0] === true;
      claveVapid = typeof datos[1] === "string" ? datos[1].trim() : "";
      if (!habilitado || !claveVapid) {
        estado.textContent = "Avisos desactivados o sin configurar por administración.";
        return;
      }
      if (!("serviceWorker" in navigator) || typeof Notification === "undefined" || typeof PushManager === "undefined") {
        boton.disabled = true;
        estado.textContent = "Este navegador no admite notificaciones Push. En iPhone, instala la app en la pantalla de inicio.";
        return;
      }
      return navigator.serviceWorker.getRegistration().then(function(r) {
        registro = r || null;
        return registro ? registro.pushManager.getSubscription() : null;
      }).then(function(suscripcion) {
        if (actual !== consulta || !disponible()) return;
        var propietario = localStorage.getItem(clavePropietario);
        pintar(!!suscripcion && propietario === uid && localStorage.getItem(claveRegistrada) === "1" && Notification.permission === "granted");
        boton.disabled = false;
        estado.textContent = suscripcion && propietario && propietario !== uid ? "Los avisos de este dispositivo pertenecen a otro piloto. Desactívalos desde esa cuenta." : "";
      });
    }).catch(function(err) {
      console.error("No se pudo comprobar el estado de avisos:", err);
      estado.textContent = "No se pudo comprobar el estado de avisos: " + (err.message || "error");
    });
  }
  function bytesVapid(valor) {
    if (!/^[A-Za-z0-9_-]+={0,2}$/.test(valor)) throw new Error("La clave VAPID no tiene formato válido.");
    var base64 = valor.replace(/-/g, "+").replace(/_/g, "/");
    base64 += "=".repeat((4 - base64.length % 4) % 4);
    var binario = atob(base64), bytes = new Uint8Array(binario.length);
    for (var i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    if (bytes.length !== 65 || bytes[0] !== 4) throw new Error("La clave VAPID debe ser una clave pública P-256 válida.");
    return bytes;
  }
  function control() {
    var existente = localStorage.getItem(claveControl);
    if (existente) return existente;
    if (!window.crypto || !window.crypto.getRandomValues) throw new Error("No se puede proteger la suscripción en este navegador.");
    var bytes = new Uint8Array(32);
    window.crypto.getRandomValues(bytes);
    var nuevo = Array.prototype.map.call(bytes, function(b) { return b.toString(16).padStart(2, "0"); }).join("");
    localStorage.setItem(claveControl, nuevo);
    return nuevo;
  }
  function guardar(valor) {
    return fetch(ruta(), {method:"PUT", headers:{"Content-Type":"application/json"}, body:JSON.stringify(valor)}).then(function(res) {
      if (!res.ok) throw new Error("Firebase HTTP " + res.status);
    });
  }
  function alternar() {
    if (ocupado || !habilitado || !claveVapid) return;
    if (!disponible()) { estado.textContent = "Los avisos requieren conexión y Modo Offline desactivado."; return; }
    var propietario, secreto, llave;
    try {
      propietario = localStorage.getItem(clavePropietario);
      if (propietario && propietario !== uid) throw new Error("Desactiva primero los avisos desde la otra cuenta de este dispositivo.");
      secreto = control();
      if (boton.getAttribute("aria-pressed") !== "true") llave = bytesVapid(claveVapid);
      ruta();
    } catch (err) {
      estado.textContent = "No se pueden cambiar los avisos: " + err.message; return;
    }
    ocupado = true; boton.disabled = true;
    var activado = boton.getAttribute("aria-pressed") === "true";
    var permiso;
    try {
      permiso = activado ? Promise.resolve("granted") : Promise.resolve(Notification.requestPermission());
    } catch (err) {
      permiso = Promise.reject(err);
    }
    return permiso.then(function(resultado) {
      if (resultado !== "granted") throw new Error("Permiso de notificaciones no concedido.");
      return registro || navigator.serviceWorker.register("sw.js").then(function() {
        return navigator.serviceWorker.ready;
      });
    }).then(function(r) {
      registro = r;
      return registro.pushManager.getSubscription();
    }).then(function(actual) {
      if (activado) {
        return guardar({control:secreto, piloto:miNom, updatedAt:ahoraSrv(), activo:false}).then(function() {
          if (actual) return actual.unsubscribe().then(function(ok) {
            if (!ok) throw new Error("El navegador no pudo cancelar la suscripción.");
          });
        }).then(function() {
          localStorage.removeItem(clavePropietario);
          localStorage.removeItem(claveRegistrada);
          pintar(false); estado.textContent = "Avisos desactivados.";
        });
      }
      return (actual ? Promise.resolve(actual) : registro.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:llave})).then(function(suscripcion) {
        var datos = suscripcion.toJSON();
        if (!datos.endpoint || !datos.keys || !datos.keys.p256dh || !datos.keys.auth) throw new Error("El navegador devolvió una suscripción incompleta.");
        localStorage.setItem(clavePropietario, uid);
        return guardar({endpoint:datos.endpoint, keys:datos.keys, control:secreto, piloto:miNom, updatedAt:ahoraSrv(), activo:true}).then(function() {
          localStorage.setItem(claveRegistrada, "1");
          pintar(true); estado.textContent = "Suscripción guardada. El envío automático aún no está disponible.";
        });
      });
    }).catch(function(err) {
      console.error("No se pudieron cambiar los avisos:", err);
      estado.textContent = "No se pudieron cambiar los avisos: " + (err.message || "error");
    }).finally(function() { ocupado = false; boton.disabled = false; });
  }
  window.addEventListener("online", inicializar);
  document.addEventListener("visibilitychange", function() {
    if (document.visibilityState === "visible" && !ocupado) inicializar();
  });
  inicializar();
  return {inicializar:inicializar, alternar:alternar};
})();
