var circAct = localStorage.getItem("mxp_circ_id") || "METROPOLITANO";
var circNom = localStorage.getItem("mxp_circ_nom") || "METROPOLITANO CIRCUIT";
localStorage.setItem("mxp_circ_id", circAct);
localStorage.setItem("mxp_circ_nom", circNom);

function FB_CIRC() { return FB_ROOT + "/circuitos/" + circAct; }

var rolSel = "PILOTO", modA = "LOGIN", gpsCirc = null, _ultRepTs = 0;
var accesoCfg = { modo: "CODIGO" };
var accesoLiberado = false;
var accesoLibrePermitido = false;
var esIngles = !(navigator.language || "es").toLowerCase().startsWith("es");
var planPagoActual = "piloto";
var comunidadActual = null, codigoRenovacionPago = "", avisoCaducidadTimer = null, versionComunidad = 0;
var preciosLicenciaListos = false;
var _presenciaIdx = null;
var _accesoDirPilotoAbierto = false;
var registroDesdeDemo = new URLSearchParams(location.search).get("registroDemo") === "1";

function normalizarCodigoLicencia(clave) {
  return String(clave || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, "").toUpperCase();
}

function formatearEuros(importe) {
  return Number(importe).toLocaleString("es-ES", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " €";
}

function aplicarComunidad(config) {
  if (!config || typeof config.actualizado_en !== "number" || !Number.isFinite(config.actualizado_en) || config.actualizado_en <= 0) throw new Error("Bote pendiente del primer cálculo en Admin.");
  var objetivo = Number(config.bote_objetivo);
  var actual = Number(config.bote_actual);
  if (!Number.isFinite(objetivo) || objetivo <= 0 || !Number.isFinite(actual) || actual < 0) throw new Error("Configuración del bote no válida.");
  var bases = { piloto_mensual: 5, piloto_anual: 50, direccion_mensual: 15, direccion_anual: 120 };
  Object.keys(bases).forEach(function(k) {
    if (config["precio_" + k] != null) {
      var precio = Number(config["precio_" + k]);
      if (!Number.isFinite(precio) || precio < 0.01 || precio > 9999.99) throw new Error("Precio base no válido.");
      bases[k] = precio;
    }
  });
  var proxima = config.proxima_caducidad;
  var pendiente = config.version_calculo !== 2 || typeof proxima !== "number" || !Number.isFinite(proxima) || proxima < 0 ||
    (proxima > 0 && ahoraSrv() >= proxima);
  comunidadActual = { objetivo: objetivo, actual: actual, bases: bases, pendiente: pendiente };
  preciosLicenciaListos = true;
  document.getElementById("boteComunitario").textContent = "🏆 Bote Comunitario: " + formatearEuros(actual) + " / " + formatearEuros(objetivo) + " — Al superar el objetivo, las tarifas bajan automáticamente para todos en tramos de 0,50 €" +
    (pendiente ? " · ⚠️ Pendiente de actualización por Admin: el precio puede cambiar. Consulta antes de pagar." : "");
  document.getElementById("progresoBote").value = Math.min(100, actual / objetivo * 100);
  actualizarPagoComunitario();
}
function precioComunitario(plan, periodo) {
  var c = comunidadActual, factor = c.actual > c.objetivo ? c.objetivo / c.actual : 1;
  return Math.max(0.5, Math.round(c.bases[plan + "_" + periodo] * factor * 2) / 2);
}
function errorComunidad(err) {
  preciosLicenciaListos = false;
  document.getElementById("boteComunitario").textContent = "No se pudo comprobar el bote y los precios: " + (err.message || "error de conexión");
}
function cargarComunidad(forzar) {
  var version = ++versionComunidad;
  return mxFirebaseCache.leer(FB_BASE + "config_comunidad.json",forzar===true).then(function(config) {
    if (version === versionComunidad) aplicarComunidad(config);
    return config;
  }).catch(function(err) { if (version === versionComunidad) errorComunidad(err); throw err; });
}
function iniciarComunidad() {
  cargarComunidad().catch(function(){});
  setInterval(function() {
    if (document.visibilityState==="visible") cargarComunidad().catch(function(){});
  }, 240000);
}

function obtenerDeviceId() {
  var id = localStorage.getItem("mxp_device_id");
  if (!id) {
    id = "dev_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 12);
    localStorage.setItem("mxp_device_id", id);
  }
  return id;
}

function rolDeClaveLicencia(clave) {
  var c = normalizarCodigoLicencia(clave);
  if (c.indexOf("DIRECCION") === 0) return "DIRECCION";
  if (c.indexOf("PILOTO") === 0) return "PILOTO";
  if (c.indexOf("ANTENA") === 0) return "ANTENA";
  return "";
}
function leerCodigoPublico(clave, deviceId) {
  var ruta = FB_BASE + "codigos_acceso/" + encodeURIComponent(normalizarCodigoLicencia(clave)) + "/";
  return Promise.all([
    fbJson(ruta + "activo.json"),
    fbJson(ruta + "dispositivos.json"),
    fbJson(ruta + "caducidad.json"),
    fbJson(ruta + "dispositivosMax.json"),
    deviceId ? fbJson(ruta + "roles_dispositivo/" + encodeURIComponent(deviceId) + ".json") : Promise.resolve(null)
  ]).then(function(datos) {
    return { activo: datos[0], dispositivos: datos[1] || {}, caducidad: datos[2], dispositivosMax: datos[3], rolDispositivo: datos[4] };
  });
}
function listarDispositivosCodigo(dispositivos) {
  if (Array.isArray(dispositivos)) return dispositivos.filter(function(id){ return typeof id === "string" && id; });
  if (!dispositivos || typeof dispositivos !== "object") return [];
  var ids = [];
  Object.keys(dispositivos).forEach(function(key) {
    if (dispositivos[key] === true) ids.push(key);
    else if (typeof dispositivos[key] === "string" && dispositivos[key]) ids.push(dispositivos[key]);
  });
  return ids;
}
function codigoContieneDispositivo(c, deviceId) {
  if (Array.isArray(c.dispositivos)) return c.dispositivos.indexOf(deviceId) >= 0;
  return !!(c.dispositivos && (c.dispositivos[deviceId] === true || Object.keys(c.dispositivos).some(function(key){ return c.dispositivos[key] === deviceId; })));
}
function registrarDispositivoCodigo(clave, deviceId, c) {
  var ids = listarDispositivosCodigo(c.dispositivos), max = Number(c.dispositivosMax);
  if (ids.indexOf(deviceId) >= 0) return Promise.resolve();
  if (!Number.isInteger(max) || max < 1) max = 2;
  if (ids.length >= max) return Promise.reject(new Error("Este código ya ha alcanzado su límite de " + max + " dispositivo(s). Contacta con el administrador."));
  var ruta = FB_BASE + "codigos_acceso/" + encodeURIComponent(clave) + "/dispositivos/";
  if (c.dispositivosMax != null) {
    function plazaLibre(dispositivos) {
      for (var i = 0; i < max; i++) {
        var valor = Array.isArray(dispositivos) ? dispositivos[i] : (dispositivos && dispositivos[String(i)]);
        if (valor == null) return i;
      }
      return -1;
    }
    function guardarEnPlaza(plaza) {
      return fbJson(ruta + plaza + ".json", { method:"PUT", body:JSON.stringify(deviceId) });
    }
    var plaza = plazaLibre(c.dispositivos);
    if (plaza < 0) return Promise.reject(new Error("No hay plazas libres en este código. Contacta con el administrador."));
    return guardarEnPlaza(plaza).catch(function(error) {
      return leerCodigoPublico(clave, deviceId).then(function(actual) {
        if (!actual || actual.activo !== true) throw error;
        if (codigoContieneDispositivo(actual, deviceId)) return;
        var dispositivosActuales = listarDispositivosCodigo(actual.dispositivos);
        var maxActual = Number(actual.dispositivosMax);
        if (!Number.isInteger(maxActual) || maxActual < 1) maxActual = 2;
        if (dispositivosActuales.length >= maxActual) {
          throw new Error("Este código ya ha alcanzado su límite de " + maxActual + " dispositivo(s). Contacta con el administrador.");
        }
        max = maxActual;
        plaza = plazaLibre(actual.dispositivos);
        if (plaza < 0) throw error;
        return guardarEnPlaza(plaza);
      });
    });
  }
  var legacy = Array.isArray(c.dispositivos) ? c.dispositivos.slice() : [];
  legacy.push(deviceId);
  return fbJson(ruta.slice(0, -1) + ".json", { method:"PUT", body:JSON.stringify(legacy) });
}
function mostrarPendienteAsignacion(clave, deviceId) {
  accesoLiberado = false;
  localStorage.setItem("mxp_inv_ok", clave);
  localStorage.removeItem("mxp_inst_role");
  localStorage.removeItem("mxp_ant_slot");
  aplicarRestriccionesInstalacion();
  document.getElementById("menu").style.display = "none";
  document.querySelector(".top-bar").style.display = "none";
  document.getElementById("boxCodInst").style.display = "block";
  document.getElementById("lblCodInst").textContent = "DISPOSITIVO REGISTRADO";
  var msg = document.getElementById("msgCodInst");
  msg.style.color = "#ffc107";
  msg.textContent = "Este móvil (" + deviceId.slice(-8) + ") está pendiente de que Admin le asigne un perfil. Cuando lo haga, vuelve a pulsar ACTIVAR APP.";
}

function registrarPreparacionRedOficial() {
  localStorage.setItem("mxp_red_oficial_preparada", "1");
  var installId = localStorage.getItem("mxp_inst_id");
  if (installId && localStorage.getItem("mxp_red_oficial_reg") === installId) return;
  if (!installId) {
    installId = "inst_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
    localStorage.setItem("mxp_inst_id", installId);
  }
  if (localStorage.getItem("mxp_red_oficial_pending") === installId) return;
  localStorage.setItem("mxp_red_oficial_pending", installId);
  fetch(FB_ROOT + "/instalaciones_preparadas/" + installId + ".json", {
    method: "PUT",
    body: JSON.stringify({ preparadaRedOficial: true, rol: "DIRECCION", circuito: circAct, ts: ahoraSrv() })
  }).then(function(res) {
    if (!res.ok) throw new Error("HTTP " + res.status);
    localStorage.setItem("mxp_red_oficial_reg", installId);
    localStorage.removeItem("mxp_red_oficial_pending");
  }).catch(function(err) {
    localStorage.removeItem("mxp_red_oficial_pending");
    console.error("No se pudo registrar la instalación para la Red de Circuitos Oficiales:", err);
    var msg = document.getElementById("msgCodInst");
    if (msg) { msg.style.color = "#ffc107"; msg.textContent = "Instalación marcada localmente; no se pudo registrar en línea."; }
  });
}

function aplicarClaveInstalacion(clave) {
  var rol = mxRolClaveInstalacion(clave);
  if (rol) localStorage.setItem("mxp_inst_role", rol);
  else localStorage.removeItem("mxp_inst_role");
  if (rol === "DIRECCION") registrarPreparacionRedOficial();
  return rol;
}

function aplicarRestriccionesInstalacion() {
  var rol = localStorage.getItem("mxp_inst_role"), habilitada = rol === "DIRECCION", antenaOnly = rol === "ANTENA";
  document.documentElement.classList.toggle("mx-restricted-install", !habilitada && !antenaOnly);
  document.documentElement.classList.toggle("mx-antenna-only", antenaOnly);
  var dir = document.getElementById("btnTopDir"), ant = document.getElementById("btnTopAnt");
  if (dir) dir.style.display = habilitada ? "" : "none";
  if (ant) ant.style.display = habilitada || antenaOnly ? "" : "none";
}

function activarPwaSiPermitido() {
  var protocoloWeb = location.protocol === "http:" || location.protocol === "https:";
  if (!document.querySelector('link[rel="manifest"]')) {
    var lk = document.createElement("link"); lk.rel = "manifest"; lk.href = "manifest.json"; document.head.appendChild(lk);
  }
  if (protocoloWeb && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(function(err){
    console.warn("No se pudo registrar el Service Worker:", err);
  });
}

function mostrarAccesoLicenciado(clave, pruebaActiva, rolForzado, puestoAntena) {
  var rol = rolForzado || (pruebaActiva ? "PILOTO" : (rolDeClaveLicencia(clave) || "PILOTO"));
  accesoLiberado = true;
  if (!_presenciaIdx) _presenciaIdx = mxPresencia.crear({ elemento:"presenciaIdx", rol:"PORTADA", getBase:FB_CIRC, getGps:function(){ return gpsCirc; } });
  document.getElementById("avisoCaducidad").style.display = "none";
  clearTimeout(avisoCaducidadTimer);
  localStorage.setItem("mxp_inst_role", rol);
  var uidDirector = localStorage.getItem("mxp_uid") || "";
  if (rol === "DIRECCION" && uidDirector &&
      sessionStorage.getItem("mxp_dir_auth_uid") === uidDirector) {
    localStorage.setItem("mxp_dir_ok", "1");
  } else {
    localStorage.removeItem("mxp_dir_ok");
    sessionStorage.removeItem("mxp_dir_auth_uid");
  }
  if (rol === "ANTENA" && puestoAntena) localStorage.setItem("mxp_ant_slot", puestoAntena);
  else localStorage.removeItem("mxp_ant_slot");
  if (clave) localStorage.setItem("mxp_inv_ok", clave);
  else if (pruebaActiva) localStorage.setItem("mxp_inv_ok", "PRUEBA");
  else localStorage.removeItem("mxp_inv_ok");
  aplicarRestriccionesInstalacion();
  activarPwaSiPermitido();
  document.getElementById("boxCodInst").style.display = "none";
  document.getElementById("menu").style.display = "flex";
  document.querySelector(".top-bar").style.display = "flex";
  if (pruebaActiva) {
    document.getElementById("banAcceso").style.display = "block";
    document.getElementById("banAcceso").style.borderColor = "#20c997";
    document.getElementById("banAcceso").style.color = "#20c997";
  } else {
    document.getElementById("banAcceso").style.display = "none";
  }
  if (location.hash === "#paddock" && rol !== "ANTENA") abrirGlobal("PAD");
  if (!_accesoDirPilotoAbierto && new URLSearchParams(location.search).get("directorPiloto") === "1" &&
      rol === "DIRECCION" && localStorage.getItem("mxp_dir_ok") === "1") {
    _accesoDirPilotoAbierto = true;
    abrirAuth("PILOTO");
  } else if (rol === "DIRECCION" && new URLSearchParams(location.search).get("directorAuth") === "1" &&
      localStorage.getItem("mxp_dir_ok") !== "1") {
    document.getElementById("dNom").value = localStorage.getItem("mxp_dir_rec_nom") || "";
    abrir("pDir");
    rellenarCredencialDirector();
  }
}

function bloquearAccesoLicencia() {
  accesoLiberado = false;
  if (_presenciaIdx) { _presenciaIdx.detener(); _presenciaIdx = null; document.getElementById("presenciaIdx").textContent = ""; }
  document.getElementById("avisoCaducidad").style.display = "none";
  clearTimeout(avisoCaducidadTimer);
  localStorage.removeItem("mxp_inst_role");
  localStorage.removeItem("mxp_inv_ok");
  aplicarRestriccionesInstalacion();
  document.getElementById("menu").style.display = "none";
  document.querySelector(".top-bar").style.display = "none";
  document.getElementById("boxCodInst").style.display = "block";
  comprobarPruebaExistente();
}

function comprobarPruebaExistente() {
  var id = obtenerDeviceId(), btn = document.getElementById("btnPruebaMes"), msg = document.getElementById("msgPruebaMes");
  fbJson(FB_BASE + "pruebas_gratuitas/" + encodeURIComponent(id) + ".json").then(function(p) {
    if (p && p.usada === true) {
      var cad = Number(p.fecha_fin || 0);
      if (cad > ahoraSrv()) {
        var dias = Math.max(1, Math.ceil((cad - ahoraSrv()) / 86400000));
        if (btn) btn.style.display = "none";
        if (msg) { msg.style.color = "#20c997"; msg.textContent = "Prueba activa: " + dias + " días restantes."; }
      } else {
        if (btn) btn.style.display = "none";
        if (msg) { msg.style.color = "#ffc107"; msg.textContent = "Tu mes de prueba ha finalizado."; }
      }
    } else {
      if (btn) btn.style.display = "block";
      if (msg) msg.textContent = "";
    }
  }).catch(function(err){
    console.error("No se pudo comprobar la prueba gratuita:", err);
    if (msg) {
      msg.style.color = "#ff4d5e";
      msg.textContent = "No se pudo comprobar el estado de la prueba. Comprueba la conexión e inténtalo de nuevo.";
    }
  });
}

function comprobarLicenciaAlCargar() {
  if (navigator.onLine === false) {
    var claveOffline = normalizarCodigoLicencia(localStorage.getItem("mxp_inv_ok"));
    if (claveOffline && restaurarLicenciaOffline(claveOffline, obtenerDeviceId())) return;
  }
  fbJson(FB_ROOT + "/config/acceso.json?t=" + Date.now()).then(function(config) {
    accesoCfg = config || { modo: "CODIGO" };
    accesoLibrePermitido = accesoCfg.descargaLibre === true;
    comprobarCodigoGuardadoOPrueba();
  }).catch(function() {
    accesoCfg = { modo: "CODIGO" };
    accesoLibrePermitido = false;
    comprobarCodigoGuardadoOPrueba();
  });
}

var _licenciaOfflineTimer = null;
function guardarLicenciaOffline(clave, dispositivo, caducidad, rol, puesto, prueba) {
  clearTimeout(_licenciaOfflineTimer);
  try {
    localStorage.setItem("mxp_licencia_offline", JSON.stringify({
      clave:clave, dispositivo:dispositivo, caducidad:caducidad == null ? null : Number(caducidad),
      rol:rol, puesto:puesto || "", prueba:!!prueba, validada:Date.now()
    }));
  } catch (err) { console.error("No se pudo guardar la licencia para uso sin conexión:", err); }
}
function borrarLicenciaOffline() {
  clearTimeout(_licenciaOfflineTimer);
  try { localStorage.removeItem("mxp_licencia_offline"); }
  catch (err) { console.error("No se pudo borrar la licencia sin conexión:", err); }
}
function restaurarLicenciaOffline(clave, dispositivo) {
  var cache;
  try { cache = JSON.parse(localStorage.getItem("mxp_licencia_offline") || "null"); }
  catch (err) { console.error("No se pudo leer la licencia sin conexión:", err); return false; }
  if (!cache || cache.clave !== clave || cache.dispositivo !== dispositivo ||
      ["PILOTO", "DIRECCION", "ANTENA"].indexOf(cache.rol) < 0 ||
      !Number.isFinite(cache.validada) || Date.now() < cache.validada ||
      (cache.caducidad != null && (!Number.isFinite(cache.caducidad) || cache.caducidad <= ahoraSrv()))) return false;
  mostrarAccesoLicenciado(cache.prueba ? "" : clave, !!cache.prueba, cache.rol, cache.puesto);
  var ban = document.getElementById("banAcceso");
  ban.style.display = "block";
  ban.textContent = "⚠️ Acceso sin conexión: la licencia y posibles revocaciones se verificarán al reconectar.";
  if (cache.caducidad != null) {
    _licenciaOfflineTimer = setTimeout(function() {
      if (cache.caducidad <= ahoraSrv()) { borrarLicenciaOffline(); bloquearAccesoLicencia(); }
      else restaurarLicenciaOffline(clave, dispositivo);
    }, Math.min(2147483647, Math.max(1000, cache.caducidad - ahoraSrv())));
  }
  return true;
}
function errorConexionLicencia(err) {
  return navigator.onLine === false || !(err && /^HTTP \d+/.test(err.message || ""));
}
function comprobarCodigoGuardadoOPrueba() {
  if (localStorage.getItem("mxp_admin_dir_local") === "1") {
    mostrarAccesoLicenciado("", false, "DIRECCION");
    return;
  }
  var deviceId = obtenerDeviceId(), clave = normalizarCodigoLicencia(localStorage.getItem("mxp_inv_ok"));
  if (clave && clave !== "PRUEBA") {
    leerCodigoPublico(clave, deviceId).then(function(c) {
      if (c && c.activo === true && codigoContieneDispositivo(c, deviceId) && (c.caducidad == null || Number(c.caducidad) >= ahoraSrv())) {
        aplicarPerfilCodigo(clave, deviceId, c);
      } else { borrarLicenciaOffline(); continuarAccesoSinCodigo(); }
    }).catch(function(err) {
      if (errorConexionLicencia(err) && restaurarLicenciaOffline(clave, deviceId)) return;
      console.error("No se pudo verificar la licencia:", err);
      continuarAccesoSinCodigo();
    });
  } else continuarAccesoSinCodigo();
}

function aplicarPerfilCodigo(clave, deviceId, c) {
  var assignment = c.rolDispositivo || {}, rol = assignment.perfil || (rolDeClaveLicencia(clave) === "ANTENA" ? "" : rolDeClaveLicencia(clave));
  if (!rol) { borrarLicenciaOffline(); mostrarPendienteAsignacion(clave, deviceId); return; }
  guardarLicenciaOffline(clave, deviceId, c.caducidad, rol, assignment.puesto, false);
  mostrarAccesoLicenciado(clave, false, rol, assignment.puesto || "");
  actualizarAvisoCaducidad(c.caducidad);
}

function actualizarAvisoCaducidad(caducidad) {
  clearTimeout(avisoCaducidadTimer);
  var aviso = document.getElementById("avisoCaducidad"), restante = Number(caducidad) - ahoraSrv();
  aviso.style.display = "none";
  if (caducidad == null || !Number.isFinite(restante) || restante <= 0) return;
  if (restante <= 5 * 86400000) {
    document.getElementById("textoCaducidad").textContent = "Tu suscripción caduca en " + Math.ceil(restante / 86400000) + " día(s).";
    aviso.style.display = "block";
  }
  avisoCaducidadTimer = setTimeout(function(){ actualizarAvisoCaducidad(caducidad); }, Math.min(2147483647, Math.max(1000, restante > 5 * 86400000 ? restante - 5 * 86400000 : restante)));
}

function continuarAccesoSinCodigo() {
  if (accesoLibrePermitido) mostrarAccesoLicenciado("", false);
  else comprobarPruebaAlCargar();
}

function comprobarPruebaAlCargar() {
  var id = obtenerDeviceId();
  fbJson(FB_BASE + "pruebas_gratuitas/" + encodeURIComponent(id) + ".json").then(function(p) {
    if (p && p.usada === true && Number(p.fecha_fin || 0) > ahoraSrv()) {
      var dias = Math.max(1, Math.ceil((Number(p.fecha_fin) - ahoraSrv()) / 86400000));
      guardarLicenciaOffline("PRUEBA", id, Number(p.fecha_fin), "PILOTO", "", true);
      mostrarAccesoLicenciado("", true);
      var ban = document.getElementById("banAcceso");
      ban.textContent = "🎁 PRUEBA GRATUITA · Te quedan " + dias + " días.";
    } else {
      borrarLicenciaOffline();
      bloquearAccesoLicencia();
    }
  }).catch(function(err) {
    if (errorConexionLicencia(err) && restaurarLicenciaOffline("PRUEBA", id)) return;
    console.error("No se pudo verificar la prueba:", err);
    bloquearAccesoLicencia();
  });
}

function desbloquearInstalacion() {
  var clave = normalizarCodigoLicencia(document.getElementById("inpCodInst").value);
  var msg = document.getElementById("msgCodInst"), deviceId = obtenerDeviceId();
  var rol = rolDeClaveLicencia(clave);
  if (!rol) { msg.style.color = "#ff4d5e"; msg.textContent = "El código debe empezar por PILOTO, DIRECCION o ANTENA."; return; }
  msg.style.color = "#0dcaf0"; msg.textContent = "Verificando...";
  leerCodigoPublico(clave, deviceId).then(function(c) {
    if (!c || c.activo !== true) throw new Error("No se encontró un código activo con ese texto. Introduce el código completo que te dio el administrador, no solo la palabra DIRECCION o PILOTO.");
    if (c.caducidad != null && Number(c.caducidad) < ahoraSrv()) throw new Error("Este código ha caducado.");
    return (codigoContieneDispositivo(c, deviceId) ? Promise.resolve() : registrarDispositivoCodigo(clave, deviceId, c)).then(function() {
      localStorage.setItem("mxp_inv_ok", clave);
      if (rol === "ANTENA" && !(c.rolDispositivo && c.rolDispositivo.perfil)) {
        mostrarPendienteAsignacion(clave, deviceId);
        return;
      }
      aplicarPerfilCodigo(clave, deviceId, c);
      msg.style.color = "#20c997";
      msg.textContent = "✅ Código aceptado en este dispositivo.";
    });
  }).catch(function(err) {
    msg.style.color = "#ff4d5e"; msg.textContent = err.message || "No se pudo validar el código.";
  });
}

function activarPruebaGratuita() {
  var id = obtenerDeviceId(), inicio = ahoraSrv(), fin = inicio + (30 * 86400000);
  var msg = document.getElementById("msgPruebaMes");
  fbJson(FB_BASE + "pruebas_gratuitas/" + encodeURIComponent(id) + ".json").then(function(p) {
    if (p && p.usada === true) {
      msg.style.color = "#ffc107";
      msg.textContent = Number(p.fecha_fin || 0) > ahoraSrv() ? "Esta prueba ya está activa." : "Tu mes de prueba ha finalizado.";
      return;
    }
    return fbJson(FB_BASE + "pruebas_gratuitas/" + encodeURIComponent(id) + ".json", {
      method: "PUT", body: JSON.stringify({ fecha_inicio: inicio, fecha_fin: fin, usada: true })
    }).then(function() {
      localStorage.setItem("mxp_inv_ok", "PRUEBA");
      guardarLicenciaOffline("PRUEBA", id, fin, "PILOTO", "", true);
      mostrarAccesoLicenciado("", true);
      var ban = document.getElementById("banAcceso");
      ban.textContent = "🎁 PRUEBA GRATUITA · Te quedan 30 días.";
      msg.style.color = "#20c997"; msg.textContent = "Prueba gratuita activada por 30 días.";
    });
  }).catch(function(err) { msg.style.color = "#ff4d5e"; msg.textContent = "No se pudo activar la prueba: " + (err.message || "error"); });
}

function aplicarIdioma() {
  if (!esIngles) return;
  document.documentElement.lang = "en";
  document.getElementById("btnTopDir").textContent = "🏁 RACE DIR";
  document.getElementById("btnTopAnt").textContent = "📡 ANTENNAS";
  document.getElementById("lblCircTit").textContent = "TRACK:";
  document.getElementById("banHotlap").textContent = "👑 WEEKLY HOTLAP: Loading...";
  document.getElementById("btnPiloto").textContent = "🏍️ PROMOTO RIDER";
  document.getElementById("btnAfi").textContent = "🎟️ FAN CLUB (LIVE)";
  document.getElementById("btnGlobal").textContent = "🌍 WORLD RANKING & PADDOCK";
  document.getElementById("btnReportar").textContent = "📬 INBOX";
  document.getElementById("tReg").textContent = "SIGN UP";
  document.getElementById("dNom").placeholder = "Director account";
  document.getElementById("dClv").placeholder = "Password";
  document.getElementById("aNom").placeholder = "Rider name";
  document.getElementById("aClv").placeholder = "Password";
  document.getElementById("aPin").placeholder = "Recovery PIN (4 digits)";
  document.getElementById("lblRecClv").textContent = "Remember user & password";
  document.getElementById("bEntrar").textContent = "SIGN IN";
  document.getElementById("lnkOlv").textContent = "Forgot password?";
  document.getElementById("lnkOtraPista").textContent = "🌍 Create local track";
  document.getElementById("titDir").textContent = "RACE DIRECTION";
  document.getElementById("btnDirOk").textContent = "ENTER CONTROL";
  document.getElementById("tabGMun").textContent = "🌍 WORLD RANKING";
  document.getElementById("tabGPad").textContent = "🏍️ PADDOCK";
  document.getElementById("btnMapaCirc").textContent = "📍 VIEW TRACK LOCATION";
  document.getElementById("btnGuiaCer").textContent = "CLOSE";
  var bvs = document.querySelectorAll(".btn-volver"); for (var i = 0; i < bvs.length; i++) bvs[i].textContent = "BACK";
}

function abrir(id) {
  if (localStorage.getItem("mxp_inst_role") === "ANTENA" && id !== "menu" && id !== "pPago" && !(registroDesdeDemo && id==="pAuth")) return;
  document.getElementById("entradaDemo").style.display = id === "menu" ? "block" : "none";
  if (id !== "pGlobal") cerrarRankingEnVivo();
  if (id === "menu" && !accesoLiberado) {
    ["menu", "pAuth", "pRec", "pDir", "pGuia", "pCirc", "pGlobal", "pRep", "pPago"].forEach(function(x) {
      var ocultar = document.getElementById(x); if (ocultar) ocultar.style.display = "none";
    });
    document.getElementById("boxCodInst").style.display = "block";
    return;
  }
  document.getElementById("boxCodInst").style.display = "none";
  ["menu", "pAuth", "pRec", "pDir", "pGuia", "pCirc", "pGlobal", "pRep", "pPago"].forEach(function(x) {
    var el = document.getElementById(x); if (el) el.style.display = (x === id) ? (x === "menu" ? "flex" : "block") : "none";
  });
}

function irAntenas() {
  var rol = localStorage.getItem("mxp_inst_role");
  if (rol !== "DIRECCION" && rol !== "ANTENA") return;
  localStorage.setItem("mxp_circ_id", circAct); localStorage.setItem("mxp_circ_nom", circNom); location.href = "antena.html";
}

function abrirDirModal() {
  if (localStorage.getItem("mxp_inst_role") !== "DIRECCION") return;
  localStorage.setItem("mxp_circ_id", circAct);
  localStorage.setItem("mxp_circ_nom", circNom);
  document.getElementById("dNom").value = localStorage.getItem("mxp_dir_rec_nom") || "";
  abrir("pDir");
  rellenarCredencialDirector();
}

function rellenarCredencialDirector() {
  if (typeof navigator === "undefined" || !navigator.credentials ||
      typeof navigator.credentials.get !== "function") return;
  navigator.credentials.get({ password: true, mediation: "optional" }).then(function(credencial) {
    if (!credencial || !credencial.password || !credencial.id) return;
    var nom = document.getElementById("dNom"), clv = document.getElementById("dClv");
    var esperado = nom.value.toLowerCase().replace(/[^a-z0-9]/g, "");
    var guardado = String(credencial.id).toLowerCase().replace(/[^a-z0-9]/g, "");
    if (esperado && esperado !== guardado) return;
    nom.value = credencial.id;
    clv.value = credencial.password;
  }).catch(function(err) {
    console.warn("El navegador no pudo recuperar la credencial de Dirección:", err);
  });
}

function abrirAuth(rol) {
  if (localStorage.getItem("mxp_inst_role") === "ANTENA") return;
  rolSel = rol;
  document.getElementById("titAuth").textContent = esIngles ? (rol === "PILOTO" ? "RIDER ACCESS" : "MX FAN CLUB") : (rol === "PILOTO" ? "ACCESO PILOTO PROMOTO" : "CLUB AFICIONADOS MX");
  document.getElementById("aNom").value = localStorage.getItem("mxp_rec_nom") || "";
  var recC = localStorage.getItem("mxp_rec_clv_b64");
  if (recC) { document.getElementById("aClv").value = b64Dec(recC); document.getElementById("chkRecClv").checked = true; }
  else { document.getElementById("aClv").value = ""; document.getElementById("chkRecClv").checked = false; }
  document.getElementById("lnkOtraPista").style.display = (rol === "PILOTO") ? "inline" : "none";
  modoAuth("LOGIN"); abrir("pAuth");
}

function modoAuth(m) {
  modA = m;
  document.getElementById("tReg").className = "tab" + (m === "REG" ? " act" : "");
  document.getElementById("aPin").style.display = (m === "REG") ? "block" : "none";
  document.getElementById("registroCategoriaLabel").style.display = m === "REG" && rolSel === "PILOTO" ? "block" : "none";
  var campoCodigoInvitacion = document.getElementById("aCodInv");
  if (campoCodigoInvitacion) campoCodigoInvitacion.style.display = "none";
  document.getElementById("bEntrar").textContent = esIngles ? (m === "LOGIN" ? "SIGN IN" : "CREATE MY ACCOUNT") : (m === "LOGIN" ? "ENTRAR" : "CREAR MI CUENTA");
  document.getElementById("mAuth").textContent = "";
}

function registrarVisita(rol, nom) {
  try { if (rol === "PORTADA" && sessionStorage.getItem("mxp_vis_ok")) return; }
  catch (err) { console.warn("No se pudo leer el estado de la visita:",err); }
  return mxRegistrarVisita(rol,nom,circAct).then(function() {
    if (rol === "PORTADA") {
      try { sessionStorage.setItem("mxp_vis_ok","1"); }
      catch (err) { console.warn("No se pudo guardar el estado de la visita:",err); }
    }
  }).catch(function(err){console.error("No se pudo registrar la visita:",err);});
}
function prepararPruebaRegistroDemo() {
  var dispositivo=obtenerDeviceId(), ruta=FB_BASE+"pruebas_gratuitas/"+encodeURIComponent(dispositivo)+".json";
  function vigente(prueba) {
    if(!prueba || prueba.usada!==true || !Number.isFinite(Number(prueba.fecha_inicio)) || !Number.isFinite(Number(prueba.fecha_fin)))
      throw new Error("No se pudo verificar el estado de la prueba de este dispositivo.");
    if(Number(prueba.fecha_fin)<=ahoraSrv())throw new Error("La prueba gratuita de este dispositivo ya finalizó; solicita una suscripción.");
    return {dispositivo:dispositivo,fin:Number(prueba.fecha_fin)};
  }
  return fbJson(ruta).then(function(prueba){
    if(prueba)return vigente(prueba);
    var inicio=ahoraSrv(), nueva={fecha_inicio:inicio,fecha_fin:inicio+30*86400000,usada:true};
    return fbJson(ruta,{method:"PUT",body:JSON.stringify(nueva)}).then(function(){return vigente(nueva);});
  });
}
if(!registroDesdeDemo)registrarVisita("PORTADA", localStorage.getItem("mxp_nom") || "Visitante");

function syncCuentaIdx(uid, nombre, rol, bloqueado, ts) {
  return fbJson(FB_ROOT + "/cuentas_idx/" + encodeURIComponent(uid) + ".json", {
    method: "PUT", body: JSON.stringify({ nombre: nombre.slice(0, 40), rol: rol || "PILOTO", bloqueado: !!bloqueado, ultAcceso: ts })
  });
}

function procesarAuth() {
  var nom = document.getElementById("aNom").value.trim().slice(0, 40), uid = nom.toLowerCase().replace(/[^a-z0-9]/g, "");
  var clv = document.getElementById("aClv").value.trim(), pin = document.getElementById("aPin").value.trim();
  var msg = document.getElementById("mAuth"), categoriaRegistro = document.getElementById("registroCategoria");

  if (!uid || !clv) { msg.style.color = "#ff4d5e"; msg.textContent = esIngles ? "Enter name & password" : "Rellena nombre y clave"; return; }
  if (modA === "REG") {
    if (!/^\d{4}$/.test(pin)) { msg.style.color = "#ff4d5e"; msg.textContent = esIngles ? "Enter 4-digit PIN" : "Pon un PIN de 4 numeros"; return; }
    if (rolSel === "PILOTO" && (!categoriaRegistro || !categoriaRegistro.value)) { msg.style.color="#ff4d5e";msg.textContent="Selecciona tu categoría inicial.";return; }
  }
  msg.style.color = "#0dcaf0"; msg.textContent = esIngles ? "Connecting..." : "Conectando...";

  if (document.getElementById("chkRecClv").checked) localStorage.setItem("mxp_rec_clv_b64", b64Enc(clv));
  else localStorage.removeItem("mxp_rec_clv_b64");

  var locCtas = {}; try { locCtas = JSON.parse(localStorage.getItem("mxp_cuentas_loc") || "{}"); } catch (e) {}

  Promise.all([hashTxt(clv), hashTxt(pin)]).then(function(hs) {
    var clvHash = hs[0], pinHash = hs[1];
    return Promise.all([fbJson(FB_ROOT + "/cuentas/" + uid + ".json"), fbJson(FB_ROOT + "/cuentas_idx/" + uid + ".json").catch(function(){ return null; })]).then(function(res) {
      var u = res[0], idxU = res[1], ts = ahoraSrv();
      if (modA === "REG") {
        if (u) { msg.style.color = "#ff4d5e"; msg.textContent = registroDesdeDemo ? "Ese nombre ya existe. Usa otro o vuelve al acceso normal." : (esIngles ? "Name exists, SIGN IN" : "Ese nombre ya existe, pulsa ENTRAR"); return; }
        var nw = { nombre: nom, claveHash: clvHash, pinHash: pinHash, rol: rolSel, bloqueado: false, ultAcceso: ts };
        if(rolSel==="PILOTO")nw.categoriaInicial=categoriaRegistro.value;
        var pruebaRegistro=registroDesdeDemo && rolSel==="PILOTO"?prepararPruebaRegistroDemo():Promise.resolve(null);
        return pruebaRegistro.then(function(prueba){
          if(prueba)nw.pruebaHasta=prueba.fin;
          return fbJson(FB_ROOT + "/cuentas/" + uid + ".json", { method: "PUT", body: JSON.stringify(nw) }).then(function() {
            if(prueba) {
              var claveAnterior=normalizarCodigoLicencia(localStorage.getItem("mxp_inv_ok"));
              if(!claveAnterior || claveAnterior==="PRUEBA") {
                guardarLicenciaOffline("PRUEBA",prueba.dispositivo,prueba.fin,"PILOTO","",true);
                mostrarAccesoLicenciado("",true);
              }
            }
            syncCuentaIdx(uid, nom, rolSel, false, ts).catch(function(err) {
              console.error("No se pudo sincronizar el índice de la cuenta:", err);
            });
            locCtas[uid] = nw; localStorage.setItem("mxp_cuentas_loc", JSON.stringify(locCtas)); finalizarAcceso(uid, nw);
          });
        });
      }
      var acc = u || locCtas[uid];
      if (!u && locCtas[uid]) { msg.style.color = "#ff4d5e"; msg.textContent = "Cuenta eliminada por Direccion o no encontrada"; return; }
      var passOk = acc && ((acc.claveHash && acc.claveHash === clvHash) || (acc.clave && acc.clave === clv));
      if (!passOk) { msg.style.color = "#ff4d5e"; msg.textContent = esIngles ? "Wrong user or password" : "Usuario o clave incorrectos"; return; }
      if (acc.bloqueado || (idxU && idxU.bloqueado)) { msg.style.color = "#ff4d5e"; msg.textContent = esIngles ? "Account blocked by Direction" : "⛔ Cuenta bloqueada por Direccion"; return; }
      var patchAcc = { ultAcceso: ts, rol: rolSel };
      if (!acc.claveHash) { patchAcc.claveHash = clvHash; patchAcc.clave = null; acc.claveHash = clvHash; delete acc.clave; }
      locCtas[uid] = acc; localStorage.setItem("mxp_cuentas_loc", JSON.stringify(locCtas));
      fbJson(FB_ROOT + "/cuentas/" + uid + ".json", { method: "PATCH", body: JSON.stringify(patchAcc) }).catch(function(err) {
        console.error("No se pudo actualizar la fecha de acceso de la cuenta:", err);
      });
      syncCuentaIdx(uid, acc.nombre || nom, rolSel, false, ts).catch(function(err) {
        console.error("No se pudo sincronizar el índice de la cuenta:", err);
      });
      finalizarAcceso(uid, acc);
    }).catch(function(err) {
      if(registroDesdeDemo && modA==="REG") {
        msg.style.color="#ff4d5e";msg.textContent="No se pudo crear el perfil o activar la prueba: "+(err.message||"error de conexión");return;
      }
      if (err && String(err.message).indexOf("HTTP 401") >= 0) { msg.style.color = "#ff4d5e"; msg.textContent = "Permiso denegado (401)"; return; }
      if (modA === "LOGIN" && locCtas[uid] && ((locCtas[uid].claveHash && locCtas[uid].claveHash === clvHash) || locCtas[uid].clave === clv)) {
        if (locCtas[uid].bloqueado) { msg.style.color = "#ff4d5e"; msg.textContent = "Cuenta bloqueada"; return; }
        finalizarAcceso(uid, locCtas[uid]);
      } else { msg.style.color = "#ff4d5e"; msg.textContent = esIngles ? "Offline or account not found" : "Sin red o cuenta no encontrada"; }
      });
    }).catch(function(err) {
      console.error("No se pudo completar el inicio de sesión:", err);
      msg.style.color = "#ff4d5e";
      msg.textContent = "No se pudo completar el acceso: " + (err.message || "error inesperado");
    });
}

function finalizarAcceso(uid, u) {
  var uidDirectorPrevio = localStorage.getItem("mxp_uid") || "";
  var reanudarDirectorPiloto = rolSel === "PILOTO" &&
    new URLSearchParams(location.search).get("directorPiloto") === "1" &&
    localStorage.getItem("mxp_inst_role") === "DIRECCION" &&
    localStorage.getItem("mxp_dir_ok") === "1" &&
    !!uidDirectorPrevio && sessionStorage.getItem("mxp_dir_auth_uid") === uidDirectorPrevio;
  if (reanudarDirectorPiloto) sessionStorage.setItem("mxp_dir_auth_uid", uid);
  else {
    localStorage.removeItem("mxp_dir_ok");
    sessionStorage.removeItem("mxp_dir_auth_uid");
  }
  localStorage.setItem("mxp_rec_nom", u.nombre);
  localStorage.setItem("mxp_uid", uid);
  localStorage.setItem("mxp_nom", u.nombre);
  if(rolSel==="PILOTO" && u.categoriaInicial && !localStorage.getItem("mxp_categoria_"+uid))localStorage.setItem("mxp_categoria_"+uid,u.categoriaInicial);
  if (rolSel === "PILOTO") localStorage.setItem("mxp_sesion_piloto", uid);
  else localStorage.removeItem("mxp_sesion_piloto");
  if (rolSel !== "PILOTO") registrarVisita(rolSel, u.nombre);
  if (rolSel === "PILOTO" && new URLSearchParams(location.search).get("directorPiloto") === "1" &&
      localStorage.getItem("mxp_inst_role") === "DIRECCION" && localStorage.getItem("mxp_dir_ok") === "1") {
    location.href = "director.html"; return;
  }
  if (rolSel !== "PILOTO") { location.href = "vivo.html"; return; }
  if (circAct !== "METROPOLITANO" || (u && u.invitadoMetro)) { location.href = "piloto.html"; return; }

  var tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
  if (tz && tz !== "Europe/Madrid") {
    alert(esIngles ? "🌍 Outside Madrid. Create or select your local track!" : "🌍 Estas fuera de Madrid (Metropolitano). Crea o elige tu circuito local.");
    abrir("pCirc"); return;
  }
  if ("geolocation" in navigator) {
    navigator.geolocation.getCurrentPosition(function(p) {
      fbJson(FB_ROOT + "/circuitos/METROPOLITANO/sala/gps.json").then(function(g) {
        var rLat = (g && g.lat) ? Number(g.lat) : 40.4168, rLng = (g && g.lng) ? Number(g.lng) : -3.7038, maxK = (g && g.lat) ? 65 : 150;
        if (Math.sqrt(Math.pow((p.coords.latitude - rLat) * 111, 2) + Math.pow((p.coords.longitude - rLng) * 85, 2)) > maxK) {
          alert(esIngles ? "🌍 Outside Madrid area. Create your local track!" : "🌍 Estas lejos de Metropolitano (Madrid). Crea tu circuito local.");
          abrir("pCirc"); return;
        }
        location.href = "piloto.html";
      }).catch(function(){ location.href = "piloto.html"; });
    }, function(){ location.href = "piloto.html"; }, { timeout: 3500 });
  } else location.href = "piloto.html";
}

function recuperarClave() {
  var nom = document.getElementById("rNom").value.trim(), uidR = nom.toLowerCase().replace(/[^a-z0-9]/g, "");
  var pin = document.getElementById("rPin").value.trim(), ncl = document.getElementById("rClv").value.trim(), msg = document.getElementById("mRec");
  if (!uidR || !/^\d{4}$/.test(pin) || !ncl) { msg.style.color = "#ff4d5e"; msg.textContent = "Introduce nombre, PIN de 4 numeros y nueva clave"; return; }
  msg.style.color = "#0dcaf0"; msg.textContent = "Verificando...";
  Promise.all([hashTxt(pin), hashTxt(ncl)]).then(function(hs) {
    return fbJson(FB_ROOT + "/cuentas/" + uidR + ".json").then(function(u) {
      if (!u) { msg.style.color = "#ff4d5e"; msg.textContent = "Piloto no encontrado"; return; }
      if (!((u.pinHash && u.pinHash === hs[0]) || (u.pin && String(u.pin) === pin))) { msg.style.color = "#ff4d5e"; msg.textContent = "PIN incorrecto"; return; }
      if (u.bloqueado) { msg.style.color = "#ff4d5e"; msg.textContent = "Cuenta bloqueada"; return; }
      return fbJson(FB_ROOT + "/cuentas/" + uidR + ".json", { method: "PATCH", body: JSON.stringify({ claveHash: hs[1], pinHash: hs[0], clave: null, pin: null, ultAcceso: ahoraSrv() }) }).then(function() {
        var uAct = Object.assign({}, u, { claveHash: hs[1], pinHash: hs[0] }); delete uAct.clave; delete uAct.pin;
        try { var lc = JSON.parse(localStorage.getItem("mxp_cuentas_loc") || "{}"); lc[uidR] = uAct; localStorage.setItem("mxp_cuentas_loc", JSON.stringify(lc)); } catch (e) {}
        msg.style.color = "#20c997"; msg.textContent = "✓ Clave actualizada";
        setTimeout(function(){ finalizarAcceso(uidR, uAct); }, 700);
      });
    });
  }).catch(function(){ msg.style.color = "#ff4d5e"; msg.textContent = "Error de red"; });
}

function guardarCredencialDirector(usuario, clave) {
  if (typeof navigator === "undefined" || !navigator.credentials ||
      typeof PasswordCredential === "undefined") return Promise.resolve();
  try {
    var solicitud = navigator.credentials.store(new PasswordCredential({
      id: usuario, password: clave, name: usuario
    })).catch(function(err) {
      console.warn("El navegador no pudo guardar la credencial de Dirección:", err);
    });
    return Promise.race([solicitud, new Promise(function(resolve) { setTimeout(resolve, 700); })]);
  } catch (err) {
    console.warn("El navegador no admite guardar la credencial de Dirección:", err);
    return Promise.resolve();
  }
}

function entrarDir() {
  var nom = document.getElementById("dNom").value.trim().slice(0, 40);
  var uid = nom.toLowerCase().replace(/[^a-z0-9]/g, "");
  var clv = document.getElementById("dClv").value.trim(), md = document.getElementById("mDir");
  var boton = document.getElementById("btnDirOk");
  var cuentasLocales = {};
  try { cuentasLocales = JSON.parse(localStorage.getItem("mxp_cuentas_loc") || "{}"); }
  catch (err) { console.warn("No se pudo leer la caché local de cuentas:", err); }
  if (localStorage.getItem("mxp_inst_role") !== "DIRECCION") {
    md.style.color = "#ff4d5e"; md.textContent = "Esta instalación no tiene licencia de Dirección activa."; return;
  }
  if (!uid || !clv) { md.style.color = "#ff4d5e"; md.textContent = "Introduce la cuenta del director y su contraseña."; return; }
  md.style.color = "#0dcaf0"; md.textContent = "Verificando...";
  boton.disabled = true;
  hashTxt(clv).then(function(hash) {
    return Promise.all([
      fbJson(FB_ROOT + "/cuentas/" + uid + ".json"),
      fbJson(FB_ROOT + "/cuentas_idx/" + uid + ".json").catch(function(){ return null; })
    ]).then(function(respuestas) {
      return { cuenta: respuestas[0], indice: respuestas[1] };
    }).catch(function(err) {
      if (err && /^HTTP 401/.test(err.message || "")) throw err;
      var local = cuentasLocales[uid];
      if (local && local.bloqueado) throw new Error("La cuenta está bloqueada. Contacta con Dirección.");
      if (local && ((local.claveHash && local.claveHash === hash) || local.clave === clv))
        return { cuenta: local, indice: null };
      throw err;
    }).then(function(respuestas) {
      var cuenta = respuestas.cuenta, indice = respuestas.indice;
      var passwordOk = cuenta && ((cuenta.claveHash && cuenta.claveHash === hash) || cuenta.clave === clv);
      if (!passwordOk) throw new Error("Cuenta o contraseña incorrecta.");
      if (cuenta.bloqueado || (indice && indice.bloqueado))
        throw new Error("La cuenta está bloqueada. Contacta con Dirección.");
      var nombre = String(cuenta.nombre || nom).slice(0, 40);
      md.style.color = "#0dcaf0";
      md.textContent = "Acceso correcto. Abriendo Dirección...";
      return guardarCredencialDirector(nom, clv).then(function() {
        localStorage.setItem("mxp_dir_rec_nom", nom);
        localStorage.setItem("mxp_uid", uid);
        localStorage.setItem("mxp_nom", nombre);
        localStorage.setItem("mxp_dir_ok", "1");
        sessionStorage.setItem("mxp_dir_auth_uid", uid);
        location.href = new URLSearchParams(location.search).get("directorPiloto") === "1"
          ? "index.html?directorPiloto=1"
          : "director.html";
      });
    });
  }).catch(function(err) {
    md.style.color = "#ff4d5e";
    md.textContent = "No se pudo verificar el acceso: " + (err.message || "error");
  }).finally(function() {
    boton.disabled = false;
  });
}

function enviarReporte() {
  var tx = document.getElementById("repTxt").value.trim(), msg = document.getElementById("mRep");
  if (!tx) { msg.style.color = "#ff4d5e"; msg.textContent = "Escribe primero el problema"; return; }
  if ((Date.now() - _ultRepTs) < 20000) { msg.style.color = "#ffc107"; msg.textContent = "Espera 20s"; return; }
  _ultRepTs = Date.now();
  var ts = ahoraSrv(), idR = "r_" + ts + "_" + Math.random().toString(36).slice(2, 5);
  fbJson(FB_ROOT + "/reportes/" + idR + ".json", {
    method: "PUT", body: JSON.stringify({ ts: ts, fecha: new Date(ts).toLocaleString("es-ES"), autor: (localStorage.getItem("mxp_nom") || "Usuario").slice(0, 40), circ: circAct, texto: tx.slice(0, 350) })
  }).then(function(){ document.getElementById("repTxt").value = ""; msg.style.color = "#20c997"; msg.textContent = "¡Aviso enviado ✓!"; })
    .catch(function(){ msg.style.color = "#ff4d5e"; msg.textContent = "Error al enviar"; });
}

function invitarAmigo() {
  var u = location.href.split("?")[0];
  var t = "🏍️ *" + circNom + " (1/4 RC)*\n¡Cronometra tus vueltas, lleva el mantenimiento de tu Promoto y compite!\n" + u;
  window.open("https://wa.me/?text=" + encodeURIComponent(t), "_blank");
}
function verMapaCircuito() {
  if (gpsCirc && gpsCirc.lat) window.open("https://www.google.com/maps?q=" + gpsCirc.lat + "," + gpsCirc.lng, "_blank");
  else alert("Ubicacion GPS aun no fijada por Direccion.");
}
function limpiarIcono(t) { return String(t || "").replace(/^(🏁|🌍)\s*/, "").trim(); }

function mostrarSolicitudPago(renovar) {
  codigoRenovacionPago = renovar ? normalizarCodigoLicencia(localStorage.getItem("mxp_inv_ok")) : "";
  var rol = rolDeClaveLicencia(codigoRenovacionPago);
  document.getElementById("avisoRenovacionPago").textContent = codigoRenovacionPago ? "Renovación del código " + codigoRenovacionPago + ". El administrador verificará el pago antes de ampliarlo." : "";
  document.getElementById("planPiloto").disabled = !!codigoRenovacionPago && rol === "DIRECCION";
  document.getElementById("planDireccion").disabled = !!codigoRenovacionPago && rol === "PILOTO";
  elegirPlanPago(rol === "DIRECCION" ? "direccion" : "piloto");
  abrir("pPago");
}
function elegirPlanPago(plan) {
  planPagoActual = plan === "direccion" ? "direccion" : "piloto";
  document.getElementById("planPiloto").style.background = planPagoActual === "piloto" ? "#20c997" : "#25303b";
  document.getElementById("planPiloto").style.color = planPagoActual === "piloto" ? "#000" : "#ddd";
  document.getElementById("planDireccion").style.background = planPagoActual === "direccion" ? "#0dcaf0" : "#25303b";
  document.getElementById("planDireccion").style.color = planPagoActual === "direccion" ? "#000" : "#ddd";
  actualizarPagoComunitario();
}
function actualizarPagoComunitario() {
  if (!comunidadActual) return;
  var periodo = document.getElementById("periodicidadPago").value;
  document.querySelector("#planPiloto b").textContent = formatearEuros(precioComunitario("piloto", periodo));
  document.querySelector("#planDireccion b").textContent = formatearEuros(precioComunitario("direccion", periodo));
  var mensual = precioComunitario(planPagoActual, "mensual"), anual = precioComunitario(planPagoActual, "anual");
  var selector = document.getElementById("periodicidadPago");
  selector.options[0].textContent = "Mensual · 30 días · " + formatearEuros(mensual);
  selector.options[1].textContent = "Anual · 365 días · " + formatearEuros(anual);
  var diferencia = Math.round((mensual * 12 - anual) * 100) / 100;
  document.getElementById("ahorroAnualPago").textContent = diferencia >= 0
    ? "Plan anual: ahorro de " + formatearEuros(diferencia) + " frente a 12 mensualidades."
    : "Plan anual: " + formatearEuros(-diferencia) + " más que 12 mensualidades.";
  document.getElementById("pagoImporte").textContent = "Importe: " + formatearEuros(precioComunitario(planPagoActual, periodo));
}
function copiarBizum() {
  var txt = "605284773";
  var ok = function() {
    var msg = document.getElementById("mPago"); msg.style.color = "#20c997"; msg.textContent = "✓ Número Bizum copiado.";
  };
  var fallo = function() {
    var msg = document.getElementById("mPago"); msg.style.color = "#ff4d5e"; msg.textContent = "No se pudo copiar el número. Cópialo manualmente: " + txt;
  };
  var copiarAlternativo = function() {
    var ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select();
    try { if (document.execCommand("copy")) ok(); else fallo(); }
    catch (err) { console.warn("No se pudo copiar el número Bizum:", err); fallo(); }
    finally { ta.remove(); }
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(ok).catch(function(err) {
      console.warn("El portapapeles del navegador rechazó la copia; se usará la alternativa:", err);
      copiarAlternativo();
    });
  } else copiarAlternativo();
}
function limpiarWhatsappTexto(txt) {
  var n = String(txt || "").replace(/\D/g, "");
  if (n.length === 9) n = "34" + n;
  if (n.indexOf("+") === 0) n = n.replace(/\D/g, "");
  return n;
}
function solicitarCodigoBizum() {
  var nombre = document.getElementById("pagoNombre").value.trim(), whatsapp = document.getElementById("pagoWhatsapp").value.trim();
  var msg = document.getElementById("mPago");
  if (!preciosLicenciaListos) { msg.style.color = "#ff4d5e"; msg.textContent = "No se pudieron comprobar los precios. Comprueba la conexión y vuelve a intentarlo."; return; }
  if (!nombre || nombre.length > 80 || !whatsapp || whatsapp.length > 30) { msg.style.color = "#ff4d5e"; msg.textContent = "Rellena Nombre y WhatsApp (máximo 80 y 30 caracteres)."; return; }
  var plan = planPagoActual, periodo = document.getElementById("periodicidadPago").value;
  var importe = precioComunitario(plan, periodo), dias = periodo === "anual" ? 365 : 30;
  var aporte = plan === "direccion" ? (periodo === "anual" ? 10 : 15) : (periodo === "anual" ? 4.17 : 5);
  var solicitud = { nombre:nombre, whatsapp:whatsapp, plan:plan, periodicidad:periodo, importe:importe, importe_calculado:importe, dias:dias, aporte_mensual:aporte, estado:"pendiente", codigo_asignado:"", fecha:ahoraSrv() };
  if (codigoRenovacionPago) solicitud.codigo_renovacion = codigoRenovacionPago;
  var boton = document.getElementById("btnEnviarPago");
  boton.disabled = true;
  var ventana = window.open("about:blank", "_blank");
  if (ventana) ventana.opener = null;
  msg.style.color = "#0dcaf0"; msg.textContent = "Registrando solicitud...";
  cargarComunidad(true).then(function() {
    if (!preciosLicenciaListos) throw new Error("No se pudo confirmar el precio actualizado.");
    if (precioComunitario(plan, periodo) !== importe) solicitud.precio_cambio_durante_envio = true;
    if (comunidadActual.pendiente) solicitud.bote_pendiente_actualizar = true;
    return fbJson(FB_BASE + "solicitudes_pago.json", { method: "POST", body: JSON.stringify(solicitud) });
  }).then(function() {
    msg.style.color = "#20c997"; msg.textContent = solicitud.precio_cambio_durante_envio ? "✓ Solicitud registrada con " + formatearEuros(importe) + ". El precio cambió durante el envío; indica al administrador el importe pagado." : "✓ Solicitud registrada. Ya puedes enviar el comprobante.";
    var texto = "Hola, acabo de hacer el Bizum para Metropolitano MX. Plan: " + (plan === "piloto" ? "Piloto" : "Dirección") + ". Periodicidad: " + periodo + ". Importe: " + formatearEuros(importe) + ". Duración: " + dias + " días. Aporte mensual: " + formatearEuros(aporte) + ". Nombre: " + nombre + ". WhatsApp: " + whatsapp + "." + (solicitud.codigo_renovacion ? " Renovación del código: " + solicitud.codigo_renovacion + "." : "") + " Adjunto el comprobante.";
    var enlace = "https://wa.me/34605284773?text=" + encodeURIComponent(texto), fallback = document.getElementById("enlaceWhatsappPago");
    fallback.href = enlace; fallback.style.display = "block";
    if (ventana) ventana.location.href = enlace;
  }).catch(function(err) {
    if (ventana) ventana.close();
    msg.style.color = "#ff4d5e"; msg.textContent = "No se pudo registrar: " + (err.message || "error");
  }).then(function(){ boton.disabled = false; });
}

function cambiarCircuitoIdx(val) {
  var s = document.getElementById("selCircuitoIdx"); circAct = val || "METROPOLITANO";
  circNom = (s && s.options[s.selectedIndex]) ? limpiarIcono(s.options[s.selectedIndex].text) : circAct;
  localStorage.setItem("mxp_circ_id", circAct); localStorage.setItem("mxp_circ_nom", circNom);
  document.getElementById("hudCircuito").textContent = circNom;
  gpsCirc = null; document.getElementById("banGps").style.display = "none"; actualizarEstadoSala();
  if (_presenciaIdx) _presenciaIdx.comprobar();
}

function cargarListaCircuitos(forzar) {
  mxFirebaseCache.leer(FB_ROOT + "/circuitos_lista.json",forzar===true).then(function(ls) {
    var s = document.getElementById("selCircuitoIdx"); if (!s) return;
    var selectorCategoria=document.getElementById("registroCategoria"), categoria=selectorCategoria&&selectorCategoria.value ||
      localStorage.getItem("mxp_categoria_"+(localStorage.getItem("mxp_uid")||""));
    var categoriaId=categoria?mxCategoriaId(categoria):"";
    var h = '<option value="METROPOLITANO">🏁 METROPOLITANO CIRCUIT (MADRID)</option>';
    if (ls) Object.keys(ls).forEach(function(k){
      var info=ls[k], categorias=info && info.categorias;
      var listaCategorias=Array.isArray(categorias)?categorias:categorias&&typeof categorias==="object"?Object.keys(categorias).filter(function(id){return categorias[id]===true;}):[];
      var admite=!categoriaId || !categorias || listaCategorias.some(function(id){return mxCategoriaId(id)===categoriaId;});
      if (k !== "METROPOLITANO" && info && info.nombre && admite) h += '<option value="' + esc(k) + '">🌍 ' + esc(info.nombre) + ' (' + esc(info.pais || "") + ')</option>';
    });
    s.innerHTML = h; if (circAct) s.value = circAct;
    if (s.selectedIndex < 0) { circAct = "METROPOLITANO"; circNom = "METROPOLITANO CIRCUIT"; localStorage.setItem("mxp_circ_id", circAct); localStorage.setItem("mxp_circ_nom", circNom); s.value = circAct; }
    else { circNom = limpiarIcono(s.options[s.selectedIndex].text); localStorage.setItem("mxp_circ_nom", circNom); }
    document.getElementById("hudCircuito").textContent = circNom;
  }).catch(function(err){console.error("No se pudieron cargar los circuitos:",err);document.getElementById("mAuth").textContent="No se pudieron actualizar los circuitos: "+err.message;});
}

function guardarNuevoCircuito() {
  var nom = document.getElementById("cNom").value.trim().slice(0, 50), pais = document.getElementById("cPais").value.trim().slice(0, 50);
  var sup = document.getElementById("cSup").value, fac = Number(document.getElementById("cTrazado").value) || 1, mts = Number(document.getElementById("cMetros").value) || 0, msg = document.getElementById("mCirc");
  if (!nom || !pais) { msg.style.color = "#ff4d5e"; msg.textContent = "Escribe nombre y pais"; return; }
  var categorias=Array.prototype.map.call(document.querySelectorAll(".categoriaCircuitoNueva:checked"),function(el){return mxCategoriaId(el.value);});
  if(!categorias.length){msg.style.color="#ff4d5e";msg.textContent="Selecciona al menos una categoría para el circuito.";return;}
  var cid = nom.toUpperCase().replace(/[^A-Z0-9]/g, "_").slice(0, 22) + "_" + Math.floor(10 + Math.random() * 89);
  var admite={};categorias.forEach(function(id){admite[id]=true;});
  var cambios={};
  cambios["circuitos_lista/"+cid]={nombre:nom,pais:pais,sup:sup,metros:mts,factor:fac,categorias:categorias,ts:ahoraSrv()};
  cambios["circuitos/"+cid+"/categorias"]=admite;
  fbJson(FB_ROOT + ".json", { method: "PATCH", body: JSON.stringify(cambios) })
    .then(function(){ circAct = cid; circNom = nom; localStorage.setItem("mxp_circ_id", cid); localStorage.setItem("mxp_circ_nom", nom); msg.textContent = ""; cargarListaCircuitos(true); actualizarEstadoSala(); if (localStorage.getItem("mxp_uid")) location.href = "piloto.html"; else abrir("menu"); })
    .catch(function(err){ console.error("No se pudo crear el circuito y guardar sus categorías:",err);msg.style.color = "#ff4d5e"; msg.textContent = "No se pudo crear el circuito: "+err.message; });
}

function actualizarEstadoSala() {
  if(document.visibilityState!=="visible")return;
  var t = Date.now(), baseConsulta = FB_CIRC();
  Promise.all([fbJson(baseConsulta + "/sala.json?t=" + t), fbJson(baseConsulta + "/pilotos.json?t=" + t)]).then(function(res) {
    if (baseConsulta !== FB_CIRC()) return;
    document.getElementById("hudConexion").textContent = "● CONEXIÓN EN LÍNEA";
    var s = res[0] || {}, pils = res[1] || {}, bv = document.getElementById("btnVivo"), bh = document.getElementById("banHotlap"), ah = ahoraSrv();
    gpsCirc = s.gps || null;
    var pilAct = Object.keys(pils).filter(function(k){ return esPilotoActivo(pils[k], true); }).length;
    var nomC = circNom.split("(")[0].trim();
    var show = mxPresencia.hayPilotos(pils, s);
    bv.style.display = show ? "block" : "none";
    bv.textContent = "🔴 EN VIVO (" + nomC + ")" + (pilAct > 0 ? (" — " + pilAct + " EN PISTA") : (show ? " — SESIÓN ACTIVA" : " — EN ESPERA"));
    if (bh) bh.textContent = s.hotlapTxt ? ("👑 HOTLAP (" + nomC + "): " + s.hotlapTxt) : ("👑 HOTLAP (" + nomC + "): ¡Se el primero!");
  }).catch(function(err){
    if (baseConsulta !== FB_CIRC()) return;
    document.getElementById("hudConexion").textContent = "● SIN CONEXIÓN CON EL CIRCUITO";
    document.getElementById("btnVivo").style.display = "none";
    var indicador = document.getElementById("presenciaIdx");
    if (indicador && indicador.firstChild) indicador.firstChild.textContent = "❌ No se pudo comprobar En Vivo: " + err.message;
    console.error("No se pudo comprobar En Vivo:", err);
  });
}

function abrirGlobal(sub) { if (localStorage.getItem("mxp_inst_role") === "ANTENA") return; abrir("pGlobal"); verSubGlobal(sub || "MUN"); }
var _mundialConsulta = 0;
function cerrarRankingEnVivo() {
  _mundialConsulta++;
}
function verSubGlobal(sub) {
  document.getElementById("subGMun").style.display = (sub === "MUN") ? "block" : "none";
  document.getElementById("subGPad").style.display = (sub === "PAD") ? "block" : "none";
  document.getElementById("tabGMun").className = "tab" + (sub === "MUN" ? " act" : "");
  document.getElementById("tabGPad").className = "tab" + (sub === "PAD" ? " act" : "");
  if (sub === "MUN") { cargarMundial(); }
  else { cerrarRankingEnVivo(); cargarPaddock(); }
}
window.addEventListener("pagehide",cerrarRankingEnVivo);
window.addEventListener("pageshow",function(ev){
  if(ev.persisted && document.getElementById("pGlobal").style.display!=="none" &&
    document.getElementById("subGMun").style.display==="block") {
    cargarMundial();
  }
});

function cargarMundial(forzar) {
  var consulta=++_mundialConsulta, fil = document.getElementById("filSupMun").value, ord = document.getElementById("ordMun").value, bx = document.getElementById("listaMundial");
  var categoriaId=mxCategoriaId(fil), disciplina=mxCategoriaDisc(fil);
  bx.innerHTML = "<div style='padding:10px;color:#888'>Cargando...</div>";
  Promise.all([
    mxFirebaseCache.leer(FB_ROOT + "/rankingMundial/"+encodeURIComponent(categoriaId)+".json",forzar===true),
    categoriaId!==disc ? mxFirebaseCache.leer(FB_ROOT + "/rankingMundial/"+encodeURIComponent(disc)+".json",forzar===true) : Promise.resolve(null),
    (disc==="MX" || disc==="SM") ? mxFirebaseCache.leer(FB_ROOT + "/mundial.json",forzar===true) : Promise.resolve(null)
  ]).then(function(datos) {
    if(consulta!==_mundialConsulta)return;
    var m=Object.assign({},datos[1]||{},datos[0]||{}), anteriores=datos[2]||{};
    var arr = Object.keys(m).map(function(k){ return m[k]; }).filter(function(x){ return x && x.mejorMs && mxCategoriaDisc(x.disc)===disc; });
    if (ord === "TEO") arr.sort(function(a, b){ return (a.teorico200Ms || 9e9) - (b.teorico200Ms || 9e9) || ((b.regPct || 0) - (a.regPct || 0)) || (a.mejorMs - b.mejorMs); });
    else arr.sort(function(a, b){ return (b.regPct || 0) - (a.regPct || 0) || (a.mejorMs - b.mejorMs); });
    var mejorMundial = arr.reduce(function(b, x){ return !b || Number(x.mejorMs) < b ? Number(x.mejorMs) : b; }, 0);
    bx.innerHTML = mxCabeceraTv("METROPOLITANO MX", esIngles ? "WORLD RANKING" : "RANKING MUNDIAL") + (arr.slice(0, 30).map(function(x, i) {
      var teoTxt = x.teorico200Ms ? (" • 🏁 <b>200m Teo: " + fmt(x.teorico200Ms) + "</b> (" + (x.velKmh || "--") + " km/h)") : "";
      return "<div class='fila-mun'><b>" + (i + 1) + "º " + mxPlacaTv(x.dorsal, { colores:x.colores }) + esc(x.nombre) + "</b> <span style='color:#0dcaf0'>(" + esc(x.circuito || "Global") + ")</span><br><span class='" + (Number(x.mejorMs) === mejorMundial ? "tv-vr" : "tv-rp") + "'>VR: " + fmt(x.mejorMs) + "</span> • Reg: <b>" + (x.regPct || 100) + "%</b> • " + esc(x.disc || "MX") + teoTxt + "<div style='font-size:10px;color:#aaa'>Setup: " + esc(x.setupTxt || "Serie") + "</div></div>";
    }).join("") || "<div style='color:#888;padding:10px'>Sin registros.</div>");
    var historicos=Object.keys(anteriores).map(function(k){return anteriores[k];}).filter(function(x){return x && x.mejorMs && mxCategoriaDisc(x.disc||"MX")===disc;});
    if(historicos.length)bx.innerHTML+="<h4>Registros anteriores · categoría no verificada</h4><p>Se conservan aparte porque los datos antiguos podían mezclar categorías.</p>"+historicos.map(function(x){
      return "<div class='fila-mun'><b>"+esc(x.nombre||"Piloto")+"</b> · "+esc(x.circuito||"Global")+" · "+fmt(x.mejorMs)+"</div>";
    }).join("");
  }).catch(function(err){ if(consulta===_mundialConsulta){console.error("Error cargando ranking:",err);bx.innerHTML = "<div style='color:#ff4d5e;padding:10px'>Error cargando ranking</div>";} });
}

function idVotantePaddock() {
  var id = localStorage.getItem("mxp_paddock_votante");
  if (!id) {
    id = "v_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 14);
    localStorage.setItem("mxp_paddock_votante", id);
  }
  return id;
}
function darLikePaddock(id) {
  vibrar(25);
  if (localStorage.getItem("mxp_like_" + id)) return;
  var dispositivo = idVotantePaddock();
  return mxTransaccionFirebase(FB_ROOT + "/paddock/" + encodeURIComponent(id) + ".json", function(p) {
    if (!p) throw new Error("La moto ya no está disponible");
    p.votosDispositivos = p.votosDispositivos || {};
    if (p.votosDispositivos[dispositivo]) return;
    p.votosDispositivos[dispositivo] = true;
    p.likes = (Number(p.likes) || 0) + 1;
    return p;
  }).then(function() {
    localStorage.setItem("mxp_like_" + id, "1");
    cargarPaddock(true);
  }).catch(function(err) {
    console.error("No se pudo registrar el like:", err);
    alert("No se pudo registrar el like. Vuelve a intentarlo: " + err.message);
  });
}
var _datosFichaPaddock = {}, _paddockConsulta=0;
function compartirFichaPaddock(id) {
  var moto = _datosFichaPaddock[id];
  if (!moto) { alert("La moto ya no está disponible. Vuelve a abrir el Paddock."); return; }
  mxCompartirFichaVisual(moto, { nombre:moto.piloto, mejorMs:moto.mejorMs });
}
function cargarPaddock(forzar) {
  var consulta=++_paddockConsulta, fil = document.getElementById("filSupPad").value, bx = document.getElementById("listaPaddock");
  bx.innerHTML = "<div style='padding:10px;color:#888'>Cargando motos...</div>";
  mxFirebaseCache.leer(FB_ROOT + "/paddock.json",forzar===true).then(function(pd) {
    if(consulta!==_paddockConsulta)return;
    if (!pd) { bx.innerHTML = "<div style='color:#888;padding:10px'>Aun no hay motos en el Paddock.</div>"; return; }
    var arr = Object.keys(pd).map(function(k){ return Object.assign({ id: k }, pd[k]); }).filter(function(x){
      return x && x.modelo && (fil === "TODOS" || mxCategoriaId(x.disc||"MX")===mxCategoriaId(fil));
    });
    arr.sort(function(a, b){ return (Number(b.likes || 0) - Number(a.likes || 0)) || (Number(b.ts || 0) - Number(a.ts || 0)); });
    arr=arr.slice(0,30);
    return Promise.all(arr.map(function(x){return mxFirebaseCache.leer(FB_ROOT+"/paddock_fotos/"+encodeURIComponent(x.id)+".json",forzar===true);})).then(function(fotos){
    if(consulta!==_paddockConsulta)return;
    var fts={};arr.forEach(function(x,i){fts[x.id]=fotos[i];});
    _datosFichaPaddock = {};
    bx.innerHTML = arr.map(function(x) {
      var img = mxHangarHtml(x, fts[x.id] && fts[x.id].img);
      _datosFichaPaddock[x.id] = Object.assign({}, x, { fotos:[fts[x.id] && fts[x.id].img || ""], fotosRecortadas:[], fotoShowroomSlot:null });
      var liked = !!localStorage.getItem("mxp_like_" + x.id) || !!(x.votosDispositivos && x.votosDispositivos[idVotantePaddock()]);
      return "<div class='pad-card'><details class='paddock-ficha'><summary>" + img + "<b>#" + esc(x.dorsal || "1") + " " + esc(x.modelo) + "</b>" +
        "<div class='paddock-meta'>" + esc(x.piloto) + " • " + esc(x.circuito || "Global") + " • " + esc(x.disc || "MX") + (x.mvp ? (" • 🏆 " + esc(x.mvp)) : "") + "</div><span class='paddock-open'>🔧 VER FICHA TÉCNICA</span></summary>" + mxFichaHtml(x) + "<button class='setup-share-button' onclick=\"compartirFichaPaddock('" + esc(escJs(x.id)) + "')\">📲 COMPARTIR FICHA EN WHATSAPP</button></details>" +
        "<button onclick=\"darLikePaddock('" + esc(escJs(x.id)) + "')\" style='width:auto;padding:5px 9px;font-size:11px;background:" + (liked ? "#20c997" : "#262626") + ";color:" + (liked ? "#000" : "#ffc107") + "'>👍 " + (Number(x.likes) || 0) + "</button></div>";
    }).join("") || "<div style='color:#888;padding:10px'>Sin motos.</div>";
    });
  }).catch(function(err){ if(consulta!==_paddockConsulta)return;console.error("Error cargando Paddock:", err); bx.innerHTML = "<div style='color:#ff4d5e;padding:10px'>Error cargando Paddock</div>"; });
}

aplicarIdioma();
document.getElementById("hudCircuito").textContent = circNom;
aplicarRestriccionesInstalacion();
if(registroDesdeDemo) {
  rolSel="PILOTO";modoAuth("REG");abrir("pAuth");
  document.getElementById("mAuth").textContent="Crea tu perfil para activar la prueba gratuita de 30 días en este dispositivo.";
} else {
  cargarListaCircuitos();
  actualizarEstadoSala();
  iniciarComunidad();
  comprobarLicenciaAlCargar();
  window.addEventListener("online", comprobarLicenciaAlCargar);
  setInterval(actualizarEstadoSala, 30000);
  document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible")actualizarEstadoSala();});
}