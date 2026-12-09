var mxPush = (function() {
  var habilitado = false, claveVapid = "", registro = null, ocupado = false, consulta = 0, errorConsulta = false;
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
  function fetchFirebase(url, opciones) {
    var controlador = typeof AbortController === "function" ? new AbortController() : null, timer = null;
    var config = Object.assign({}, opciones || {});
    if (controlador) {
      config.signal = controlador.signal;
      timer = setTimeout(function() { controlador.abort(); }, 15000);
    }
    return fetch(url, config).catch(function(err) {
      if (err.name === "AbortError") throw new Error("Firebase no respondió a tiempo. Comprueba la conexión e inténtalo de nuevo.");
      throw new Error("No se pudo conectar con Firebase. Comprueba la conexión: " + (err.message || "error de red"));
    }).finally(function() { if (timer !== null) clearTimeout(timer); });
  }
  function leer(url) {
    return fetchFirebase(url, {cache:"no-store"}).then(function(res) {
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
    habilitado = false; claveVapid = ""; errorConsulta = false;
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
      if (!("serviceWorker" in navigator) || typeof Notification === "undefined") {
        boton.disabled = true;
        estado.textContent = "Este navegador no admite notificaciones Push. En iPhone, instala la app en la pantalla de inicio.";
        return;
      }
      var propietario = localStorage.getItem(clavePropietario);
      pintar(propietario === uid && localStorage.getItem(claveRegistrada) === "1" && Notification.permission === "granted");
      boton.disabled = false;
      estado.textContent = "Comprobando la suscripción del navegador...";
      return navigator.serviceWorker.getRegistration().then(function(r) {
        if (actual !== consulta) return null;
        registro = comprobarRegistro(r) || null;
        if (registro && !registro.pushManager) throw new Error("Este navegador no admite suscripciones Push.");
        return registro ? registro.pushManager.getSubscription() : null;
      }).then(function(suscripcion) {
        if (actual !== consulta || !disponible()) return;
        propietario = localStorage.getItem(clavePropietario);
        pintar(!!suscripcion && propietario === uid && localStorage.getItem(claveRegistrada) === "1" && Notification.permission === "granted");
        estado.textContent = suscripcion && propietario && propietario !== uid ? "Los avisos de este dispositivo pertenecen a otro piloto. Desactívalos desde esa cuenta." : "";
      });
    }).catch(function(err) {
      if (actual !== consulta) return;
      console.error("No se pudo comprobar el estado de avisos:", err);
      if (!habilitado || !claveVapid) {
        errorConsulta = true;
        boton.textContent = "🔔 Reintentar avisos";
      }
      boton.disabled = !disponible();
      estado.textContent = "No se pudo comprobar el estado de avisos: " + (err.message || "error") + ". Pulsa el botón para reintentar.";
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
    if (existente) {
      if (!/^[a-f0-9]{64}$/.test(existente)) throw new Error("El control local de avisos no es válido; pide al administrador que revise el registro.");
      return existente;
    }
    if (!window.crypto || !window.crypto.getRandomValues) throw new Error("No se puede proteger la suscripción en este navegador.");
    var bytes = new Uint8Array(32);
    window.crypto.getRandomValues(bytes);
    var nuevo = Array.prototype.map.call(bytes, function(b) { return b.toString(16).padStart(2, "0"); }).join("");
    localStorage.setItem(claveControl, nuevo);
    return nuevo;
  }
  function guardar(valor) {
    return fetchFirebase(ruta(), {method:"PUT", headers:{"Content-Type":"application/json"}, body:JSON.stringify(valor)}).then(function(res) {
      if (!res.ok && (res.status === 401 || res.status === 403))
        throw new Error("Firebase HTTP " + res.status + ": escritura rechazada. Comprueba que las reglas estén publicadas y que el registro no pertenezca a otro dispositivo; el administrador puede revisarlo.");
      if (!res.ok) throw new Error("Firebase HTTP " + res.status + " al guardar la suscripción.");
    });
  }
  function comprobarClaveSuscripcion(actual, llave) {
    var anterior = actual && actual.options && actual.options.applicationServerKey;
    if (!anterior) return;
    var bytes = new Uint8Array(anterior);
    if (bytes.length !== llave.length || bytes.some(function(b, i) { return b !== llave[i]; }))
      throw new Error("La suscripción usa una clave Push anterior. Desactiva avisos y vuelve a activarlos; si no puedes, pide al administrador que revise el registro.");
  }
  function comprobarRegistro(r) {
    if (r && r.active && r.active.scriptURL) {
      var esperado = new URL("sw.js", location.href);
      var activo = new URL(r.active.scriptURL);
      if (activo.origin !== esperado.origin || activo.pathname !== esperado.pathname)
        throw new Error("El Service Worker activo no corresponde a esta aplicación. Recarga e inténtalo de nuevo.");
    }
    return r;
  }
  function esperarPush(promesa, mensaje) {
    if (typeof setTimeout !== "function" || typeof clearTimeout !== "function") return Promise.resolve(promesa);
    var timer;
    return Promise.race([
      promesa,
      new Promise(function(_, reject) { timer = setTimeout(function() { reject(new Error(mensaje)); }, 15000); })
    ]).finally(function() { clearTimeout(timer); });
  }
  function registroListo() {
    var mensaje = "El Service Worker no está listo. Recarga la app e inténtalo de nuevo.";
    var obtener = registro ? Promise.resolve(registro) : esperarPush(navigator.serviceWorker.register("sw.js"), mensaje);
    return obtener.then(function(r) {
      if (r.active || !("ready" in navigator.serviceWorker)) return r;
      return esperarPush(navigator.serviceWorker.ready, mensaje).then(function(listo) {
        if (r.scope && listo.scope !== r.scope) throw new Error("El Service Worker activo no corresponde a esta aplicación. Recarga e inténtalo de nuevo.");
        return listo;
      });
    }).then(function(r) {
      if (!r || !r.pushManager) throw new Error("El Service Worker no permite suscripciones Push en este navegador.");
      return comprobarRegistro(r);
    });
  }
  function alternar() {
    if (ocupado) return;
    if (errorConsulta) return inicializar();
    if (!habilitado || !claveVapid) { estado.textContent = "Los avisos están desactivados o falta la clave pública Push en administración."; return; }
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
    ocupado = true; consulta++; boton.disabled = true;
    var activado = boton.getAttribute("aria-pressed") === "true";
    estado.textContent = activado ? "Desactivando avisos..." : "Esperando permiso de notificaciones...";
    var permiso;
    try {
      permiso = activado || Notification.permission === "granted" ? Promise.resolve("granted") : Promise.resolve(Notification.requestPermission());
    } catch (err) {
      permiso = Promise.reject(err);
    }
    return permiso.then(function(resultado) {
      if (resultado !== "granted") throw new Error(resultado === "denied" ?
        "Notificaciones bloqueadas. Actívalas en los ajustes del navegador o del móvil y recarga." :
        "No se concedió el permiso de notificaciones. Vuelve a intentarlo.");
      estado.textContent = "Preparando el servicio de avisos...";
      return registroListo();
    }).then(function(r) {
      registro = r;
      return esperarPush(registro.pushManager.getSubscription(), "El navegador no respondió al comprobar la suscripción. Inténtalo de nuevo.");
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
      comprobarClaveSuscripcion(actual, llave);
      estado.textContent = "Preparando la suscripción Push...";
      return (actual ? Promise.resolve(actual) : esperarPush(registro.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:llave}),
        "El navegador no respondió al crear la suscripción. Comprueba la conexión y vuelve a intentarlo.")).then(function(suscripcion) {
        var datos = suscripcion.toJSON();
        if (!datos.endpoint || !datos.keys || !datos.keys.p256dh || !datos.keys.auth) throw new Error("El navegador devolvió una suscripción incompleta.");
        localStorage.setItem(clavePropietario, uid);
        estado.textContent = "Guardando la suscripción en Firebase...";
        return guardar({endpoint:datos.endpoint, keys:datos.keys, control:secreto, piloto:miNom, updatedAt:ahoraSrv(), activo:true}).then(function() {
          localStorage.setItem(claveRegistrada, "1");
          pintar(true); estado.textContent = "Suscripción guardada.";
        });
      });
    }).catch(function(err) {
      console.error("No se pudieron cambiar los avisos:", err);
      estado.textContent = "No se pudieron cambiar los avisos: " + (err.message || "error");
    }).finally(function() { ocupado = false; boton.disabled = !disponible() || !habilitado || !claveVapid; });
  }
  function enviarEvento(endpoint, evento) {
    return esperarPush(fetch(endpoint, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(evento)}),
      "El endpoint Push no respondió a tiempo.").then(function(res) {
      if (!res.ok) throw new Error("Endpoint Push HTTP " + res.status);
      return res.json().then(function(resultado) {
        if (!resultado || resultado.ok === false || !Number.isInteger(resultado.enviados) || resultado.enviados < 0 ||
            !Number.isInteger(resultado.fallidos) || resultado.fallidos < 0)
          throw new Error("El endpoint Push devolvió una respuesta inválida.");
        if (resultado.fallidos) throw new Error("El endpoint aceptó " + resultado.enviados + " envíos y notificó " + resultado.fallidos + " fallos.");
        if (!resultado.enviados) estado.textContent = "Aviso procesado, pero no hay destinatarios disponibles.";
        return true;
      });
    });
  }
  function semanaMadrid(timestamp) {
    var partes = new Intl.DateTimeFormat("en-US", {
      timeZone:"Europe/Madrid", year:"numeric", month:"2-digit", day:"2-digit"
    }).formatToParts(new Date(timestamp));
    var fecha = {};
    partes.forEach(function(p) { if (p.type === "year" || p.type === "month" || p.type === "day") fecha[p.type] = Number(p.value); });
    var dia = new Date(Date.UTC(fecha.year, fecha.month - 1, fecha.day));
    dia.setUTCDate(dia.getUTCDate() + 4 - (dia.getUTCDay() || 7));
    var ano = dia.getUTCFullYear(), inicio = new Date(Date.UTC(ano, 0, 1));
    var semana = Math.ceil(((dia - inicio) / 86400000 + 1) / 7);
    return ano + "-W" + String(semana).padStart(2, "0");
  }
  function reservarHotlap(intento) {
    if (intento >= 10) throw new Error("No se pudo reservar el aviso de Hotlap por cambios simultáneos.");
    var url = FB_ROOT + "/hotlapPushCooldown/" + encodeURIComponent(uid) + ".json";
    return fetchFirebase(url, {headers:{"X-Firebase-ETag":"true"}, cache:"no-store"}).then(function(res) {
      if (!res.ok) throw new Error("Firebase HTTP " + res.status + " al consultar el límite de Hotlap.");
      var etag = res.headers.get("ETag");
      if (!etag) throw new Error("Firebase no devolvió ETag para el aviso de Hotlap.");
      return res.json().then(function(anterior) {
        var ahora = ahoraSrv();
        if (Number(anterior) > ahora - 5000) return false;
        return fetchFirebase(url, {method:"PUT", headers:{"if-match":etag, "Content-Type":"application/json"}, body:JSON.stringify(ahora)}).then(function(r) {
          if (r.status === 412) return reservarHotlap(intento + 1);
          if (!r.ok) throw new Error("Firebase HTTP " + r.status + " al guardar el límite de Hotlap.");
          return ahora;
        });
      });
    });
  }
  function registrarHotlap(datos, activa) {
    if (!disponible()) return Promise.resolve(false);
    function pilotoActivo() {
      return typeof activa === "function" && uid && localStorage.getItem("mxp_uid") === uid &&
        datos.pilotoId === uid && activa();
    }
    return Promise.resolve().then(function() {
      if (!uid || datos.pilotoId !== uid || typeof activa !== "function")
        throw new Error("Piloto o sesión de Hotlap inválidos.");
      ruta();
      if (["MX","SM","PISTA_1_5","RALLY","TT_1_8","TT_1_10"].indexOf(datos.disciplina)<0 ||
          !Number.isSafeInteger(datos.tiempoMs) || datos.tiempoMs <= 0 ||
          !Number.isSafeInteger(datos.timestamp) || datos.timestamp <= 0)
        throw new Error("Datos de Hotlap inválidos.");
      var semana = semanaMadrid(datos.timestamp);
      if (semana !== semanaMadrid(ahoraSrv())) return true;
      var url = FB_ROOT + "/hotlapSemanal/" + semana + "/" + datos.disciplina + ".json";
      function guardarRecord(intento) {
        if (intento >= 15) throw new Error("Demasiados cambios simultáneos en la Hotlap semanal.");
        if (semana !== semanaMadrid(ahoraSrv())) return false;
        return fetchFirebase(url, {headers:{"X-Firebase-ETag":"true"}, cache:"no-store"}).then(function(res) {
          if (!res.ok) throw new Error("Firebase HTTP " + res.status + " al consultar la Hotlap semanal.");
          var etag = res.headers.get("ETag");
          if (!etag) throw new Error("Firebase no devolvió ETag para la Hotlap semanal.");
          return res.json().then(function(anterior) {
            if (anterior && (!Number.isSafeInteger(anterior.tiempoMs) || anterior.tiempoMs <= 0))
              throw new Error("El récord semanal guardado tiene un tiempo inválido.");
            if (anterior && anterior.tiempoMs <= datos.tiempoMs) return true;
            if (semana !== semanaMadrid(ahoraSrv())) return false;
            var record = {
              piloto:miNom, pilotoId:uid, tiempoMs:datos.tiempoMs, tiempoTexto:fmt(datos.tiempoMs),
              moto:String(datos.moto || "Moto sin modelo").slice(0, 100), updatedAt:ahoraSrv()
            };
            return fetchFirebase(url, {method:"PUT", headers:{"if-match":etag, "Content-Type":"application/json"}, body:JSON.stringify(record)}).then(function(r) {
              if (r.status === 412) return guardarRecord(intento + 1);
              if (!r.ok) throw new Error("Firebase HTTP " + r.status + " al guardar la Hotlap semanal.");
              return avisarHotlap(record, datos.disciplina, pilotoActivo).then(function() { return true; });
            });
          });
        });
      }
      return guardarRecord(0);
    }).catch(function(err) {
      console.error("No se pudo guardar la Hotlap semanal:", err);
      estado.textContent = "No se pudo guardar la Hotlap semanal: " + (err.message || "error");
      return false;
    });
  }
  function avisarHotlap(record, disciplina, pilotoActivo) {
    return Promise.all(["pushHabilitado", "pushEndpointUrl", "fcmVapidKey"].map(function(nombre) {
      return leer(FB_ROOT + "/configuracionGlobal/" + nombre + ".json");
    })).then(function(config) {
      var endpoint = typeof config[1] === "string" ? config[1].trim() : "";
      if (config[0] !== true || !endpoint || typeof config[2] !== "string" || !config[2].trim() ||
          !disponible() || !pilotoActivo()) return;
      return reservarHotlap(0).then(function(timestamp) {
        if (!timestamp || !pilotoActivo()) return;
        return enviarEvento(endpoint, {
          tipo:"hotlap_record", titulo:"🔥 ¡Nuevo récord semanal!",
          mensaje:record.piloto + " marca " + record.tiempoTexto + " en " + disciplina + ".",
          pilotoId:record.pilotoId, timestamp:timestamp
        });
      });
    }).catch(function(err) {
      console.error("Hotlap guardada, pero no se pudo confirmar su aviso:", err);
      estado.textContent = "Récord semanal guardado, pero no se pudo confirmar el aviso: " + (err.message || "error de red o CORS");
    });
  }
  function entradaPista() {
    if (!disponible()) return Promise.resolve(false);
    return Promise.all(["pushHabilitado", "pushEndpointUrl", "fcmVapidKey"].map(function(nombre) {
      return leer(FB_ROOT + "/configuracionGlobal/" + nombre + ".json");
    })).then(function(config) {
      var endpoint = typeof config[1] === "string" ? config[1].trim() : "";
      if (config[0] !== true || !endpoint || typeof config[2] !== "string" || !config[2].trim() || !disponible()) return false;
      ruta();
      var url = FB + "/sala/pushEntradas/" + encodeURIComponent(uid) + ".json";
      function reservar(intento) {
        if (intento >= 10) throw new Error("No se pudo reservar el aviso por cambios simultáneos.");
        return fetchFirebase(url, {headers:{"X-Firebase-ETag":"true"}, cache:"no-store"}).then(function(res) {
          if (!res.ok) throw new Error("Firebase HTTP " + res.status + " al consultar el límite de avisos.");
          var etag = res.headers.get("ETag");
          if (!etag) throw new Error("Firebase no devolvió ETag para el aviso.");
          return res.json().then(function(anterior) {
            var ahora = ahoraSrv();
            if (Number(anterior) > ahora - 7200000) return false;
            return fetchFirebase(url, {method:"PUT", headers:{"if-match":etag, "Content-Type":"application/json"}, body:JSON.stringify(ahora)}).then(function(r) {
              if (r.status === 412) return reservar(intento + 1);
              if (!r.ok) throw new Error("Firebase HTTP " + r.status + " al guardar el límite de avisos.");
              return ahora;
            });
          });
        });
      }
      return reservar(0).then(function(timestamp) {
        if (!timestamp) return true;
        var evento = {
          tipo:"entrada_pista", titulo:"🏍️ Entrada a pista",
          mensaje:"🏍️ " + miNom + " acaba de entrar en Metropolitano Circuit, ¿te animas a rodar?",
          pilotoId:uid, timestamp:timestamp
        };
        return enviarEvento(endpoint, evento);
      });
    }).catch(function(err) {
      console.error("No se pudo confirmar el aviso de entrada:", err);
      estado.textContent = "No se pudo confirmar el aviso de entrada: " + (err.message || "error de red o CORS");
      return false;
    });
  }
  window.addEventListener("online", inicializar);
  document.addEventListener("visibilitychange", function() {
    if (document.visibilityState === "visible" && !ocupado) inicializar();
  });
  inicializar();
  return {inicializar:inicializar, alternar:alternar, entradaPista:entradaPista, registrarHotlap:registrarHotlap};
})();
