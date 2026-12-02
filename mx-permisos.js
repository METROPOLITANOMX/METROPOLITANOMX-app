var mxPermisos = (function() {
  var tipos = [
    {nombre:"camera", id:"permisoCamaraP", etiqueta:"Cámara"},
    {nombre:"microphone", id:"permisoMicroP", etiqueta:"Micrófono"},
    {nombre:"geolocation", id:"permisoUbicacionP", etiqueta:"Ubicación"},
    {nombre:"notifications", id:"permisoNotificacionesP", etiqueta:"Notificaciones"}
  ];
  var estados = {}, denegadosDetectados = {}, observadores = [], generacion = 0, pushDisponible = false;
  var ocupado = false, comprobando = false, estadoPush = "";

  function texto(estado) {
    if (estado === "granted") return "✅ Permitido";
    if (estado === "prompt") return "⚠️ Pendiente";
    if (estado === "denied") return "🚫 Bloqueado";
    return "⚠️ No se puede comprobar en este navegador";
  }
  function pintar() {
    tipos.forEach(function(tipo) {
      document.getElementById(tipo.id).textContent = texto(estados[tipo.nombre]);
    });
    document.getElementById("guiaPermisosP").style.display = tipos.some(function(t) {
      return estados[t.nombre] === "denied";
    }) ? "block" : "none";
  }
  function limpiarObservadores() {
    observadores.forEach(function(o) { o.onchange = null; });
    observadores = [];
  }
  function consultar(tipo, actual) {
    if (tipo.nombre === "notifications") {
      estados.notifications = typeof Notification === "undefined" ? "unavailable" :
        (Notification.permission === "default" ? "prompt" : Notification.permission);
    }
    if (!navigator.permissions || typeof navigator.permissions.query !== "function") return Promise.resolve();
    var consulta;
    try { consulta = navigator.permissions.query({name:tipo.nombre}); }
    catch (err) {
      console.warn("No se pudo consultar el permiso de " + tipo.etiqueta + ":", err);
      return Promise.resolve();
    }
    return Promise.resolve(consulta).then(function(permiso) {
      if (actual !== generacion) return;
      estados[tipo.nombre] = permiso.state;
      permiso.onchange = function() { estados[tipo.nombre] = permiso.state; pintar(); };
      observadores.push(permiso);
    }).catch(function(err) {
      console.warn("No se pudo consultar el permiso de " + tipo.etiqueta + ":", err);
    });
  }
  function configuracionPush() {
    if ((typeof _modoOfflineP !== "undefined" && _modoOfflineP) || navigator.onLine === false) {
      return Promise.reject(new Error("sin conexión o Modo Offline"));
    }
    var controlador = typeof AbortController === "function" ? new AbortController() : null, timer;
    var limite = new Promise(function(_, reject) {
      timer = setTimeout(function() {
        if (controlador) controlador.abort();
        reject(new Error("tiempo de espera agotado"));
      }, 5000);
    });
    var consulta = Promise.all(["pushHabilitado", "fcmVapidKey"].map(function(nombre) {
      var opciones = {cache:"no-store"};
      if (controlador) opciones.signal = controlador.signal;
      return fetch(FB_ROOT + "/configuracionGlobal/" + nombre + ".json", opciones).then(function(r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      });
    })).then(function(datos) {
      return datos[0] === true && typeof datos[1] === "string" && !!datos[1].trim();
    });
    return Promise.race([consulta, limite]).finally(function() { clearTimeout(timer); });
  }
  function abrir() {
    var actual = ++generacion;
    limpiarObservadores();
    estados = {}; pushDisponible = false;
    comprobando = true;
    document.getElementById("modalPermisosP").style.display = "flex";
    var boton = document.getElementById("solicitarPermisosP");
    boton.disabled = true;
    document.getElementById("estadoPermisosP").textContent = "Comprobando permisos...";
    pintar();
    var config = configuracionPush().then(function(activo) {
      return activo ? "" : "Los avisos están desactivados o sin configurar; no se solicitará permiso de notificaciones.";
    }).catch(function(err) {
      console.warn("No se pudo comprobar la configuración de avisos:", err);
      return "No se pudo comprobar la configuración de avisos (" + err.message + "); no se solicitará permiso de notificaciones.";
    }).then(function(mensaje) {
      if (actual !== generacion) return;
      pushDisponible = !mensaje;
      estadoPush = mensaje;
      document.getElementById("estadoPermisosP").textContent = mensaje;
    });
    return Promise.all([config].concat(tipos.map(function(tipo) { return consultar(tipo, actual); }))).then(function() {
      if (actual !== generacion) return;
      tipos.forEach(function(tipo) {
        if (!estados[tipo.nombre] && denegadosDetectados[tipo.nombre]) estados[tipo.nombre] = "denied";
      });
      pintar();
      comprobando = false;
      boton.disabled = ocupado;
    });
  }
  function cerrar() {
    generacion++;
    comprobando = false;
    limpiarObservadores();
    document.getElementById("modalPermisosP").style.display = "none";
  }
  function solicitarMedia(opciones) {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
      return Promise.reject(new Error("Cámara o micrófono no disponible en este navegador."));
    }
    return navigator.mediaDevices.getUserMedia(opciones).then(function(stream) {
      stream.getTracks().forEach(function(track) { track.stop(); });
    });
  }
  function solicitarUbicacion() {
    return new Promise(function(resolve, reject) {
      if (!navigator.geolocation || typeof navigator.geolocation.getCurrentPosition !== "function") {
        reject(new Error("Ubicación no disponible en este navegador.")); return;
      }
      navigator.geolocation.getCurrentPosition(resolve, reject, {timeout:8000, maximumAge:0});
    });
  }
  async function solicitar() {
    if (ocupado) return;
    ocupado = true;
    var actual = generacion, boton = document.getElementById("solicitarPermisosP"), errores = [];
    boton.disabled = true;
    boton.textContent = "Solicitando...";
    document.getElementById("estadoPermisosP").textContent = "Solicitando permisos...";
    function vigente() { return actual === generacion; }
    function actualizar(nombre, estado) {
      estados[nombre] = estado;
      if (estado === "denied") denegadosDetectados[nombre] = true;
      else if (estado === "granted") delete denegadosDetectados[nombre];
      if (document.getElementById("modalPermisosP").style.display !== "none") pintar();
    }
    function pendiente(nombre) { return estados[nombre] !== "granted" && estados[nombre] !== "denied"; }
    async function pedirMedia(nombre, etiqueta, opciones) {
      try {
        await solicitarMedia(opciones);
        actualizar(nombre, "granted");
      } catch (err) {
        if (err.name === "NotAllowedError") actualizar(nombre, "denied");
        errores.push(etiqueta + ": " + (err.message || "no se pudo solicitar"));
      }
    }
    try {
      var camara = pendiente("camera"), microfono = pendiente("microphone");
      if (camara && typeof _soloIndividual !== "undefined" && _soloIndividual) {
        errores.push("Cámara: detén la sesión Solo antes de solicitar el permiso.");
        camara = false;
      }
      if (camara && microfono) {
        try {
          await solicitarMedia({video:true, audio:true});
          actualizar("camera", "granted"); actualizar("microphone", "granted");
          camara = false; microfono = false;
        } catch (err) {
          console.warn("No se pudieron solicitar cámara y micrófono juntos; se intentará por separado:", err);
        }
      }
      if (vigente() && microfono) await pedirMedia("microphone", "Micrófono", {audio:true});
      if (vigente() && camara) await pedirMedia("camera", "Cámara", {video:true});
      if (vigente() && pendiente("geolocation")) {
        try {
          await solicitarUbicacion();
          actualizar("geolocation", "granted");
        } catch (err) {
          if (err.code === 1) actualizar("geolocation", "denied");
          errores.push("Ubicación: " + (err.message || "no se pudo solicitar"));
        }
      }
      if (vigente() && pushDisponible && !(typeof _modoOfflineP !== "undefined" && _modoOfflineP) &&
          navigator.onLine !== false && estados.notifications === "prompt" && "Notification" in window) {
        if (typeof window.Notification.requestPermission !== "function") {
          errores.push("Notificaciones: este navegador no permite solicitar el permiso.");
        } else {
          try {
            var permiso = await window.Notification.requestPermission();
            actualizar("notifications", permiso === "default" ? "prompt" : permiso);
            if (permiso === "default") errores.push("Notificaciones: el navegador no mostró o no completó la solicitud; prueba con 🔔 Avisos.");
          } catch (err) {
            if (window.Notification.permission === "denied" || window.Notification.permission === "granted")
              actualizar("notifications", window.Notification.permission);
            errores.push("Notificaciones: " + (err.message || "no se pudo solicitar") + "; prueba con 🔔 Avisos.");
          }
        }
      }
    } finally {
      ocupado = false;
      boton.textContent = "Solicitar permisos pendientes";
      boton.disabled = comprobando;
      if (vigente()) {
        var mensaje = estadoPush;
        if (pushDisponible && ((typeof _modoOfflineP !== "undefined" && _modoOfflineP) || navigator.onLine === false))
          mensaje = "Sin conexión o Modo Offline; no se solicitará permiso de notificaciones.";
        document.getElementById("estadoPermisosP").textContent = [mensaje].concat(errores).filter(Boolean).join(" · ");
        pintar();
      }
    }
  }
  document.addEventListener("visibilitychange", function() {
    if (document.visibilityState === "visible" && document.getElementById("modalPermisosP").style.display !== "none" && !ocupado) abrir();
  });
  return {abrir:abrir, cerrar:cerrar, solicitar:solicitar};
})();
