var circId = localStorage.getItem("mxp_circ_id") || "METROPOLITANO";
var circNom = localStorage.getItem("mxp_circ_nom") || "METROPOLITANO CIRCUIT";
var FB = FB_ROOT + "/circuitos/" + circId;
var uid = localStorage.getItem("mxp_uid") || "director";
var dirSessionId = "admin_" + Math.random().toString(36).slice(2, 10);
var rootCache = { sala: {}, antenas: {}, pilotos: {}, garaje: {}, campeonato: {}, eventos: {} };
var adminIdToken = "", adminRefreshToken = "", adminTokenExpira = 0;

document.getElementById("txtCircAdmin").textContent = "🏁 " + circNom;
var apiKeyStatus = document.getElementById("txtApiKeyStatus");
if (apiKeyStatus) {
  apiKeyStatus.textContent = FB_API_KEY ? "✓ Web API Key configurada. Inicia sesión con Firebase Authentication." : "Falta configurar FB_API_KEY en mx-core.js.";
  apiKeyStatus.style.color = FB_API_KEY ? "#20c997" : "#ff6b6b";
}

function toggleSeccionAdmin(boton, id) {
  var cuerpo = document.getElementById(id), abrir = cuerpo.style.display === "none";
  cuerpo.style.display = abrir ? "block" : "none";
  boton.setAttribute("aria-expanded", abrir ? "true" : "false");
  boton.querySelector("span").textContent = abrir ? "▼" : "▶";
}

function entrarAdmin() {
  var email = document.getElementById("inpAdminEmail").value.trim();
  var clave = document.getElementById("inpAdminClave").value;
  var msg = document.getElementById("msgAdminAuth");
  if (!FB_API_KEY) { msg.style.color = "#ff4d5e"; msg.textContent = "Falta configurar la Web API Key de Firebase en mx-core.js."; return; }
  if (!email || !clave) { msg.style.color = "#ff4d5e"; msg.textContent = "Introduce correo y contraseña de Firebase Authentication."; return; }
  msg.style.color = "#0dcaf0"; msg.textContent = "Verificando...";
  fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + encodeURIComponent(FB_API_KEY), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email, password: clave, returnSecureToken: true })
  }).then(function(res) {
    return res.json().then(function(data) {
      if (!res.ok) throw new Error(data && data.error && data.error.message ? data.error.message : "Error de autenticación.");
      return data;
    });
  }).then(function(auth) {
    if (auth.localId !== MX_ADMIN_UID) throw new Error("Esta cuenta no está autorizada como administradora.");
    adminIdToken = auth.idToken;
    adminRefreshToken = auth.refreshToken;
    adminTokenExpira = Date.now() + (Number(auth.expiresIn) || 3600) * 1000;
    document.getElementById("modalAdminAuth").style.display = "none";
    document.getElementById("adminApp").style.display = "block";
    cargarRaizAdmin();
    actualizarEstadoServiciosAdmin();
    cargarSolicitudesPagoAdmin();
    cargarCodigosActivosAdmin();
    cargarPruebasGratisAdmin();
    cargarModoDescargaAdmin();
    cargarPreciosLicenciaAdmin();
    cargarSectoresAdmin();
  }).catch(function(err) {
    msg.style.color = "#ff4d5e";
    msg.textContent = "No se pudo autenticar: " + (err && err.message ? err.message : "error de conexión");
  });
}

function renovarTokenAdmin() {
  if (!adminRefreshToken || !FB_API_KEY) return Promise.reject(new Error("Sesión administrativa no iniciada."));
  if (adminIdToken && adminTokenExpira > Date.now() + 60000) return Promise.resolve(adminIdToken);
  return fetch("https://securetoken.googleapis.com/v1/token?key=" + encodeURIComponent(FB_API_KEY), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=refresh_token&refresh_token=" + encodeURIComponent(adminRefreshToken)
  }).then(function(res) {
    return res.json().then(function(data) {
      if (!res.ok) throw new Error(data && data.error && data.error.message ? data.error.message : "No se pudo renovar la sesión.");
      adminIdToken = data.id_token;
      adminRefreshToken = data.refresh_token || adminRefreshToken;
      adminTokenExpira = Date.now() + (Number(data.expires_in) || 3600) * 1000;
      return adminIdToken;
    });
  });
}
function fbAdminJson(url, opt) {
  return renovarTokenAdmin().then(function(token) {
    return fbJson(url + (url.indexOf("?") >= 0 ? "&" : "?") + "auth=" + encodeURIComponent(token), opt);
  });
}

function cargarRaizAdmin() {
  return fbJson(FB + ".json?t=" + Date.now()).then(function(r) {
    if (!r) throw new Error("No se pudieron cargar los datos del circuito.");
    rootCache = {
      sala: r.sala || {},
      antenas: r.antenas || {},
      pilotos: r.pilotos || {},
      garaje: r.garaje || {},
      campeonato: r.campeonato || {},
      eventos: r.eventos || {}
    };
    pintarPilotosAdmin();
    return rootCache;
  }).catch(function(err) {
    document.getElementById("msgAdminDatos").style.color = "#ff4d5e";
    document.getElementById("msgAdminDatos").textContent = err.message || "Error cargando datos del circuito.";
    return null;
  });
}

function renderSwatchesAdmin(g) {
  var cs = (g && Array.isArray(g.colores)) ? g.colores.slice(0, 3) : [];
  return cs.map(function(c) {
    var nom = c.nom || c.hex || "Color asignado";
    return '<span class="mx-sw" role="img" aria-label="Color de piloto: ' + esc(nom) + '" title="' + esc(nom) + '" style="background:' + esc(c.hex || "#fff") + '"></span>';
  }).join("");
}

function pintarPilotosAdmin() {
  var pils = ordenarPilotos(rootCache.pilotos, rootCache.sala), gar = rootCache.garaje || {};
  var activos = pils.filter(function(p){ return p.activo; }).length;
  document.getElementById("lblPistaStatusDir").textContent = activos ? ("🟢 " + activos + " EN PISTA") : "⚪ PISTA VACIA";
  document.getElementById("listaSalaDir").innerHTML = pils.map(function(p, ix) {
    var dot = p.activo ? "🟢" : "⚪", g = gar[p.id] || {};
    var placa = '<span class="mx-plate' + (g.disc === "SM" ? " sm" : "") + '">#' + esc(p.dorsal || "--") + '</span>';
    return '<div class="fila' + (p.eliminado ? ' elim' : '') + '"><span>' + dot + ' <b>' + (ix + 1) + 'º</b> ' + placa + renderSwatchesAdmin(g) + '<b>' + esc(p.nombre) + '</b> (' + (p.vueltas || 0) + 'v' + (p.sensorOk ? ' ✓' : '') + ')</span><span><b class="tv-rp">' + fmt(p.mejorMs) + '</b>' + (p.vueltas > 0 ? ' <button onclick="vibrar();restarVueltaDir(\'' + esc(p.id) + '\')" style="background:#553300;color:#ffc107;padding:3px 6px;font-size:10px">-1v</button>' : '') + ' <button onclick="vibrar();expulsarPilotoDir(\'' + esc(p.id) + '\')" style="background:#dc3545;color:#fff;padding:3px 6px;font-size:10px">✕</button></span></div>';
  }).join("") || '<div style="color:#777;font-size:12px">Ningun piloto en sala.</div>';
}

function actualizarEstadoServiciosAdmin() {
  document.getElementById("estadoRedAdmin").textContent = navigator.onLine ? "Conectado" : "Sin conexión";
  document.getElementById("estadoRedAdmin").style.color = navigator.onLine ? "#20c997" : "#ff6b6b";
  document.getElementById("estadoDbAdmin").textContent = "Comprobando...";
  document.getElementById("estadoSwAdmin").textContent = "Comprobando...";
  document.getElementById("estadoCacheAdmin").textContent = "Comprobando...";

  fetch(FB + "/sala.json?t=" + Date.now(), { cache: "no-store" }).then(function(res) {
    if (!res.ok) throw new Error("HTTP " + res.status);
    document.getElementById("estadoDbAdmin").textContent = "Disponible";
    document.getElementById("estadoDbAdmin").style.color = "#20c997";
  }).catch(function(err) {
    document.getElementById("estadoDbAdmin").textContent = "Sin respuesta (" + (err.message || "red") + ")";
    document.getElementById("estadoDbAdmin").style.color = "#ff6b6b";
  });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistration().then(function(reg) {
      var el = document.getElementById("estadoSwAdmin");
      el.textContent = reg ? (reg.active ? "Activo" : "Registrado") : "No registrado";
      el.style.color = reg ? "#20c997" : "#ffc107";
    }).catch(function(err) {
      document.getElementById("estadoSwAdmin").textContent = "Error: " + err.message;
      document.getElementById("estadoSwAdmin").style.color = "#ff6b6b";
    });
  } else {
    document.getElementById("estadoSwAdmin").textContent = "No compatible";
    document.getElementById("estadoSwAdmin").style.color = "#ffc107";
  }

  if ("caches" in window) {
    caches.keys().then(function(keys) {
      var appCaches = keys.filter(function(k){ return k.indexOf("mxp-cache-") === 0; });
      var el = document.getElementById("estadoCacheAdmin");
      el.textContent = appCaches.length ? (appCaches.length + " caché(s)") : "Vacía";
      el.style.color = "#20c997";
    }).catch(function(err) {
      document.getElementById("estadoCacheAdmin").textContent = "Error: " + err.message;
      document.getElementById("estadoCacheAdmin").style.color = "#ff6b6b";
    });
  } else {
    document.getElementById("estadoCacheAdmin").textContent = "No compatible";
    document.getElementById("estadoCacheAdmin").style.color = "#ffc107";
  }
}

function limpiarOfflineDir() {
  cargarRaizAdmin().then(function(data) {
    var ids = Object.keys(data.pilotos).filter(function(k) {
      return data.pilotos[k] && !esPilotoActivo(data.pilotos[k]);
    });
    return Promise.all(ids.map(function(k) {
      return fetch(FB + "/pilotos/" + encodeURIComponent(k) + ".json", { method: "DELETE" }).then(function(res) {
        if (!res.ok) throw new Error("No se pudo limpiar el piloto " + k + " (HTTP " + res.status + ").");
      });
    })).then(function() {
      document.getElementById("msgAdminDatos").style.color = "#20c997";
      document.getElementById("msgAdminDatos").textContent = ids.length ? (ids.length + " piloto(s) desconectado(s) limpiados.") : "No hay pilotos desconectados que limpiar.";
      return cargarRaizAdmin();
    });
  }).catch(function(err) {
    document.getElementById("msgAdminDatos").style.color = "#ff4d5e";
    document.getElementById("msgAdminDatos").textContent = err.message || "Error limpiando pilotos desconectados.";
  });
}

function restarVueltaDir(pUid) {
  var p = (rootCache.pilotos || {})[pUid];
  if (!p || !p.vueltas) return;
  var s = rootCache.sala || {}, heatTag = Number(s.tsInicio || 0) || "free";
  var oldV = Number(p.vueltas), newV = Math.max(0, oldV - 1);
  var pay = { vueltas: newV, ultimaMs: 0 };
  if (newV === 0) { pay.mejorMs = 0; pay.tsUltimoPaso = 0; }
  Promise.all([
    fetch(FB + "/pilotos/" + encodeURIComponent(pUid) + ".json", { method: "PATCH", body: JSON.stringify(pay) }),
    fetch(FB + "/pasos_lock/" + encodeURIComponent(pUid + "_" + heatTag + "_v" + oldV) + ".json", { method: "DELETE" }),
    fetch(FB + "/pasos_lock/" + encodeURIComponent(pUid + "_v" + oldV) + ".json", { method: "DELETE" })
  ]).then(function(responses) {
    var failed = responses.filter(function(res){ return !res.ok; });
    if (failed.length) throw new Error("No se pudo ajustar la vuelta (HTTP " + failed[0].status + ").");
    Object.assign(p, pay);
    pintarPilotosAdmin();
  }).catch(function(err) {
    document.getElementById("msgAdminDatos").style.color = "#ff4d5e";
    document.getElementById("msgAdminDatos").textContent = err.message || "No se pudo ajustar la vuelta.";
  });
}

function expulsarPilotoDir(pUid) {
  if (!confirm("¿Expulsar a este piloto de la parrilla?")) return;
  fetch(FB + "/pilotos/" + encodeURIComponent(pUid) + ".json", { method: "DELETE" }).then(function(res) {
    if (!res.ok) throw new Error("HTTP " + res.status);
    if (rootCache.pilotos) delete rootCache.pilotos[pUid];
    pintarPilotosAdmin();
  }).catch(function(err) {
    document.getElementById("msgAdminDatos").style.color = "#ff4d5e";
    document.getElementById("msgAdminDatos").textContent = "No se pudo expulsar al piloto: " + err.message;
  });
}

function borrarHotlapDir() {
  if (!confirm("¿Seguro que quieres borrar el record de Hotlap semanal de este circuito?")) return;
  fetch(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ hotlapMs: null, hotlapTxt: null, ultPasoTs: null, ultPasoTxt: null }) })
    .then(function(res) { if (!res.ok) throw new Error("HTTP " + res.status); alert("Hotlap semanal borrada ✓"); })
    .catch(function(err) { alert("Error al borrar Hotlap: " + err.message); });
}

function borrarTiemposDiaDir() {
  if (!confirm("¿Seguro que quieres borrar los tiempos oficiales y amistosos del día y poner el circuito en espera?")) return;
  cargarRaizAdmin().then(function(data) {
    var hoy = new Date(), dia = hoy.getFullYear() + "-" + ("0" + (hoy.getMonth() + 1)).slice(-2) + "-" + ("0" + hoy.getDate()).slice(-2);
    var ops = [
      fetch(FB + "/campeonato.json", { method: "DELETE" }),
      fetch(FB_ROOT + "/resultados_dia_amistosas/" + encodeURIComponent(circId) + "/" + dia + ".json", { method: "DELETE" }),
      fetch(FB + "/pasos_lock.json", { method: "DELETE" }),
      fetch(FB + "/eventos.json", { method: "DELETE" }),
      fetch(FB_ROOT + "/foto_finish/" + encodeURIComponent(circId) + ".json", { method: "DELETE" }),
      fetch(FB + "/sala/porra.json", { method: "DELETE" }),
      fetch(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ estado: "ESPERA", tsInicio: 0, tsCuenta: 0, ruleta: null, verVivo: false, dirTs: ahoraSrv(), dirSession: dirSessionId }) })
    ];
    Object.keys(data.pilotos).forEach(function(k) {
      ops.push(fetch(FB + "/pilotos/" + encodeURIComponent(k) + ".json", {
        method: "PATCH",
        body: JSON.stringify({ vueltas: 0, ultimaMs: 0, mejorMs: 0, tsUltimoPaso: 0, sensorOk: false, eliminado: false })
      }));
    });
    return Promise.all(ops).then(function(responses) {
      var failed = responses.filter(function(res){ return !res.ok; });
      if (failed.length) throw new Error("No se pudieron completar todas las limpiezas (HTTP " + failed[0].status + ").");
      document.getElementById("msgAdminDatos").style.color = "#20c997";
      document.getElementById("msgAdminDatos").textContent = "Tiempos del día borrados; circuito en espera.";
      return cargarRaizAdmin();
    });
  }).catch(function(err) {
    document.getElementById("msgAdminDatos").style.color = "#ff4d5e";
    document.getElementById("msgAdminDatos").textContent = err.message || "Error al borrar los tiempos del día.";
  });
}

function borrarMundialDir() {
  if (!confirm("¿Seguro que quieres borrar TODO el Ranking Mundial?")) return;
  fetch(FB_ROOT + "/mundial.json", { method: "DELETE" }).then(function(res) {
    if (res.ok) return true;
    return fetch(FB_ROOT + "/mundial.json?shallow=true").then(function(r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function(data) {
      if (!data || typeof data !== "object") return true;
      var patch = {};
      Object.keys(data).forEach(function(k){ patch[k] = null; });
      return fetch(FB_ROOT + "/mundial.json", { method: "PATCH", body: JSON.stringify(patch) }).then(function(r) {
        if (r.ok) return true;
        return Promise.all(Object.keys(data).map(function(k) {
          return fetch(FB_ROOT + "/mundial/" + encodeURIComponent(k) + ".json", { method: "DELETE" }).then(function(del) {
            if (!del.ok) throw new Error("HTTP " + del.status);
          });
        }));
      });
    });
  }).then(function() {
    alert("Ranking mundial borrado ✓");
  }).catch(function(err) {
    alert("Error al borrar ranking mundial: " + (err.message || "red"));
  });
}

function cargarModoDescargaAdmin() {
  var status = document.getElementById("estadoDescargaLibre"), btn = document.getElementById("btnDescargaLibre");
  fbAdminJson(FB_ROOT + "/config/acceso.json?t=" + Date.now()).then(function(config) {
    var libre = !!(config && config.descargaLibre === true);
    status.textContent = libre ? "🟢 Descarga libre activada." : "🔒 Descarga por código/prueba gratuita.";
    status.style.color = libre ? "#20c997" : "#ffc107";
    btn.textContent = libre ? "DESACTIVAR DESCARGA LIBRE" : "ACTIVAR DESCARGA LIBRE";
    btn.style.background = libre ? "#ff6b6b" : "#20c997";
    btn.style.color = libre ? "#fff" : "#000";
  }).catch(function(err) {
    status.textContent = "No se pudo leer la configuración: " + (err.message || "error");
    status.style.color = "#ff6b6b";
  });
}
function alternarDescargaLibreAdmin() {
  var status = document.getElementById("estadoDescargaLibre"), libre = status.textContent.indexOf("activada") >= 0;
  var siguiente = !libre;
  if (!confirm(libre ? "¿Desactivar la descarga libre? Los nuevos accesos requerirán código o prueba." : "¿Permitir que cualquiera acceda gratis con perfil Piloto?")) return;
  fbAdminJson(FB_ROOT + "/config/acceso.json", {
    method: "PATCH", body: JSON.stringify({ modo:siguiente ? "ABIERTO" : "CODIGO", descargaLibre:siguiente, codigo:"", ts:ahoraSrv() })
  }).then(cargarModoDescargaAdmin).catch(function(err) {
    status.textContent = "No se pudo actualizar: " + (err.message || "error");
    status.style.color = "#ff6b6b";
  });
}

function crearCodigoManualAdmin() {
  var clave = document.getElementById("claveAdmin").value.trim().toUpperCase();
  var dias = Number(document.getElementById("diasCaducidadAdmin").value);
  var maxDispositivos = Number(document.getElementById("dispositivosMaxAdmin").value);
  var nombre = document.getElementById("nombreClienteAdmin").value.trim();
  var whatsapp = document.getElementById("whatsappClienteAdmin").value.trim();
  var msg = document.getElementById("msgClaveAdmin");
  if (clave.indexOf("PILOTO") !== 0 && clave.indexOf("DIRECCION") !== 0 && clave.indexOf("ANTENA") !== 0) {
    msg.style.color = "#ff6b6b"; msg.textContent = "El código debe empezar por PILOTO, DIRECCION o ANTENA."; return;
  }
  if (!/^[A-Z0-9_-]+$/.test(clave)) { msg.style.color = "#ff6b6b"; msg.textContent = "Usa solo letras, números, guiones o guiones bajos."; return; }
  if (!Number.isInteger(maxDispositivos) || maxDispositivos < 1 || maxDispositivos > 100) {
    msg.style.color = "#ff6b6b"; msg.textContent = "El límite debe ser un número entero entre 1 y 100."; return;
  }
  var caducidad = isFinite(dias) && dias > 0 ? ahoraSrv() + Math.round(dias * 86400000) : null;
  var data = { activo: true, dispositivos: {}, dispositivosMax: maxDispositivos, dispositivosPlazas: crearMapaPlazasDispositivos(maxDispositivos), cliente_nombre: nombre, cliente_whatsapp: whatsapp, caducidad: caducidad, fecha: ahoraSrv() };
  fbAdminJson(FB_BASE + "codigos_acceso/" + encodeURIComponent(clave) + ".json", { method: "PUT", body: JSON.stringify(data) }).then(function() {
    msg.style.color = "#20c997"; msg.textContent = "Código creado y activo: " + clave + " · máximo " + maxDispositivos + " dispositivos.";
    document.getElementById("claveAdmin").value = ""; cargarCodigosActivosAdmin();
  }).catch(function(err) { msg.style.color = "#ff6b6b"; msg.textContent = err.message || "No se pudo crear el código."; });
}

function crearMapaPlazasDispositivos(max) {
  var plazas = {};
  for (var i = 0; i < max; i++) plazas[String(i)] = true;
  return plazas;
}

function limpiarWhatsappAdmin(txt) {
  var n = String(txt || "").replace(/\D/g, "");
  if (n.length === 9) n = "34" + n;
  return n;
}
function abrirWhatsappCodigo(nombre, whatsapp, codigo) {
  var n = limpiarWhatsappAdmin(whatsapp);
  var appUrl = location.href.replace(/admin\.html.*$/, "index.html");
  var texto = "Hola " + nombre + ", tu Bizum para Metropolitano MX ha sido verificado. Tu código personal de acceso es: " + codigo + " — Entra aquí e introdúcelo desde el móvil donde vayas a usarla: " + appUrl;
  window.open("https://wa.me/" + n + "?text=" + encodeURIComponent(texto), "_blank");
}

function cargarSolicitudesPagoAdmin() {
  var el = document.getElementById("listaSolicitudesPago");
  fbAdminJson(FB_BASE + "solicitudes_pago.json").then(function(data) {
    data = data || {};
    var keys = Object.keys(data).sort(function(a,b){ return Number(data[b].fecha || 0) - Number(data[a].fecha || 0); });
    el.innerHTML = keys.length ? keys.map(function(k) {
      var s = data[k] || {}, fecha = s.fecha ? new Date(Number(s.fecha)).toLocaleString("es-ES") : "--";
      var completada = s.estado === "completada";
      var codigo = esc(s.codigo_asignado || "");
      var importe = s.importe != null && Number.isFinite(Number(s.importe)) ? Number(s.importe).toLocaleString("es-ES", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " €" : "No indicado";
      return '<div class="fila" style="align-items:flex-start;gap:6px"><div style="flex:1"><b>' + esc(s.nombre || "Sin nombre") + '</b> · ' + esc(s.whatsapp || "") + '<br><span style="color:#ffc107">' + esc(s.plan || "") + '</span> · ' + fecha + '<br>Estado: ' + (completada ? "completada" : "pendiente") +
        '<br>Importe solicitado: ' + esc(importe) +
        (!completada ? '<input id="solCod_' + esc(k) + '" placeholder="PILOTO-... o DIRECCION-..." style="margin-top:5px;width:100%">' : "") +
        '</div><div style="display:flex;flex-direction:column;gap:4px">' +
        (!completada ? '<button onclick="crearCodigoSolicitudAdmin(\'' + esc(k) + '\')" style="background:#20c997;color:#000;padding:5px;font-size:10px">CREAR Y ACTIVAR</button><button onclick="eliminarSolicitudAdmin(\'' + esc(k) + '\')" style="background:#3a1c1c;color:#ff6b6b;padding:5px;font-size:10px">ELIMINAR</button>' :
          '<button onclick="abrirWhatsappCodigo(\'' + escJs(s.nombre || "") + '\',\'' + escJs(s.whatsapp || "") + '\',\'' + escJs(codigo) + '\')" style="background:#25D366;color:#000;padding:5px;font-size:10px">📱 ENVIAR WHATSAPP</button>') +
        '</div></div>';
    }).join("") : '<div style="color:#777;font-size:11px">No hay solicitudes.</div>';
  }).catch(function(err){ el.innerHTML = '<div style="color:#ff6b6b;font-size:11px">Error cargando solicitudes (' + esc(err.message || "red") + ').</div>'; });
}

function crearCodigoSolicitudAdmin(id) {
  var input = document.getElementById("solCod_" + id), clave = input ? input.value.trim().toUpperCase() : "";
  if (!clave || (clave.indexOf("PILOTO") !== 0 && clave.indexOf("DIRECCION") !== 0)) { alert("Escribe un código que empiece por PILOTO o DIRECCION."); return; }
  fbAdminJson(FB_BASE + "solicitudes_pago/" + encodeURIComponent(id) + ".json").then(function(s) {
    if (!s) throw new Error("Solicitud no encontrada.");
    var data = { activo:true, dispositivos:{}, dispositivosMax:2, dispositivosPlazas:crearMapaPlazasDispositivos(2), cliente_nombre:s.nombre || "", cliente_whatsapp:s.whatsapp || "", caducidad:null, fecha:ahoraSrv() };
    return fbAdminJson(FB_BASE + "codigos_acceso/" + encodeURIComponent(clave) + ".json", { method:"PUT", body:JSON.stringify(data) }).then(function() {
      return fbAdminJson(FB_BASE + "solicitudes_pago/" + encodeURIComponent(id) + ".json", { method:"PATCH", body:JSON.stringify({ estado:"completada", codigo_asignado:clave }) });
    }).then(function() { cargarSolicitudesPagoAdmin(); cargarCodigosActivosAdmin(); });
  }).catch(function(err){ alert(err.message || "Error creando código."); });
}
function eliminarSolicitudAdmin(id) {
  if (!confirm("¿Eliminar esta solicitud de pago?")) return;
  fbAdminJson(FB_BASE + "solicitudes_pago/" + encodeURIComponent(id) + ".json", { method:"DELETE" }).then(cargarSolicitudesPagoAdmin).catch(function(err){ alert("No se pudo eliminar la solicitud: " + (err.message || "error")); });
}

function cargarCodigosActivosAdmin() {
  var el = document.getElementById("listaCodigosActivos");
  fbAdminJson(FB_BASE + "codigos_acceso.json").then(function(data) {
    data = data || {};
    var keys = Object.keys(data).sort();
    var migraciones = keys.map(function(k) {
      var c = data[k] || {}, max = Number(c.dispositivosMax);
      if (!Number.isInteger(max) || max < 1 || max > 100) return Promise.resolve();
      var plazas = c.dispositivosPlazas || {}, mapaValido = Object.keys(plazas).length === max;
      for (var i = 0; mapaValido && i < max; i++) mapaValido = plazas[String(i)] === true;
      if (mapaValido) return Promise.resolve();
      return fbAdminJson(FB_BASE + "codigos_acceso/" + encodeURIComponent(k) + ".json", {
        method:"PATCH",
        body:JSON.stringify({ dispositivosPlazas:crearMapaPlazasDispositivos(max) })
      });
    });
    return Promise.all(migraciones).then(function() {
      el.innerHTML = keys.length ? keys.map(function(k) {
      var c = data[k] || {}, devData = c.dispositivos || {}, dev = Array.isArray(devData)
        ? devData.filter(function(id){ return typeof id === "string" && id; })
        : Object.keys(devData).reduce(function(ids, id) {
          if (devData[id] === true) ids.push(id);
          else if (typeof devData[id] === "string" && devData[id]) ids.push(devData[id]);
          return ids;
        }, []);
      var roles = c.roles_dispositivo || {}, rol = k.indexOf("DIRECCION") === 0 ? "DIRECCION" : (k.indexOf("ANTENA") === 0 ? "ANTENA" : "PILOTO");
      var cad = c.caducidad == null ? "permanente" : new Date(Number(c.caducidad)).toLocaleDateString("es-ES");
      var max = Number(c.dispositivosMax) || 2;
      var asignaciones = dev.map(function(deviceId) {
        var assignment = roles[deviceId] || {}, perfil = assignment.perfil || (rol === "ANTENA" ? "" : rol);
        var options = [["", "PENDIENTE DE ASIGNAR"], ["PILOTO", "PILOTO"], ["DIRECCION", "DIRECCIÓN"], ["ANTENA", "SOLO ANTENA"]];
        var select = '<select id="perfilDev_' + esc(k) + '_' + esc(deviceId) + '" style="width:100%;margin:4px 0">';
        options.forEach(function(option) {
          select += '<option value="' + option[0] + '"' + (perfil === option[0] ? " selected" : "") + '>' + option[1] + '</option>';
        });
        select += '</select>';
        return '<div style="padding:5px;border-top:1px solid #343946"><small>' + esc(deviceId) + '</small>' + select +
          '<button onclick="guardarPerfilDispositivoAdmin(\'' + esc(k) + '\',\'' + esc(deviceId) + '\')" style="background:#25303b;color:#20c997;padding:5px;font-size:10px">GUARDAR PERFIL</button></div>';
      }).join("");
      return '<div class="fila" style="align-items:flex-start"><div style="flex:1"><b style="color:#0dcaf0">' + esc(k) + '</b> · ' + rol + '<br><span>' + dev.length + '/' + max + ' dispositivos · ' + (c.activo ? "activo" : "desactivado") + ' · caduca: ' + cad + '</span>' +
        '<div style="display:flex;gap:4px;align-items:center;margin-top:5px"><label style="font-size:10px">Límite<input id="maxDev_' + esc(k) + '" type="number" min="1" max="100" value="' + max + '" style="width:70px;margin:0 4px"></label><button onclick="guardarLimiteDispositivosAdmin(\'' + esc(k) + '\')" style="background:#25303b;color:#ffc107;padding:5px;font-size:10px">GUARDAR LÍMITE</button></div>' +
        asignaciones + '</div><div style="display:flex;flex-direction:column;gap:4px">' +
        '<button onclick="liberarDispositivosAdmin(\'' + esc(k) + '\')" style="background:#25303b;color:#ffc107;padding:5px;font-size:10px">LIBERAR</button>' +
        '<button onclick="alternarCodigoAdmin(\'' + esc(k) + '\',' + (c.activo ? "false" : "true") + ')" style="background:#25303b;color:#ddd;padding:5px;font-size:10px">' + (c.activo ? "DESACTIVAR" : "ACTIVAR") + '</button>' +
        '<button onclick="abrirWhatsappCodigo(\'' + escJs(c.cliente_nombre || "") + '\',\'' + escJs(c.cliente_whatsapp || "") + '\',\'' + esc(k) + '\')" style="background:#25D366;color:#000;padding:5px;font-size:10px">📱 WHATSAPP</button>' +
        '<button onclick="eliminarCodigoAdmin(\'' + esc(k) + '\')" style="background:#3a1c1c;color:#ff6b6b;padding:5px;font-size:10px">ELIMINAR</button></div></div>';
      }).join("") : '<div style="color:#777;font-size:11px">No hay códigos.</div>';
    });
  }).catch(function(err){ el.innerHTML = '<div style="color:#ff6b6b;font-size:11px">Error cargando códigos (' + esc(err.message || "red") + '). Revisa los permisos de lectura de /codigos_acceso.</div>'; });
}
function cargarSectoresAdmin() {
  var input = document.getElementById("numeroSectoresAdmin"), circuito = document.getElementById("sectoresCircuitoAdmin");
  if (!input) return;
  if (circuito) circuito.textContent = circId;
  fbAdminJson(FB_BASE + "sectores_circuito/" + encodeURIComponent(circId) + ".json").then(function(n) {
    input.value = String(Math.max(0, Math.min(100, Math.floor(Number(n) || 0))));
  }).catch(function(err) {
    var status = document.getElementById("estadoSectoresAdmin");
    status.style.color = "#ff6b6b"; status.textContent = "No se pudo leer el número de sectores: " + (err.message || "error");
  });
}
function guardarSectoresAdmin() {
  var input = document.getElementById("numeroSectoresAdmin"), status = document.getElementById("estadoSectoresAdmin");
  var count = Number(input && input.value);
  if (!Number.isInteger(count) || count < 0 || count > 100) {
    status.style.color = "#ff6b6b"; status.textContent = "Escribe un número entero entre 0 y 100."; return;
  }
  fbAdminJson(FB_BASE + "sectores_circuito/" + encodeURIComponent(circId) + ".json", { method:"PUT", body:JSON.stringify(count) }).then(function() {
    status.style.color = "#20c997"; status.textContent = count ? count + " sectores guardados en " + circId + "." : "Sectores desactivados en " + circId + ".";
  }).catch(function(err) {
    status.style.color = "#ff6b6b"; status.textContent = "No se pudo guardar: " + (err.message || "error");
  });
}
function guardarLimiteDispositivosAdmin(k) {
  var input = document.getElementById("maxDev_" + k), max = Number(input && input.value);
  if (!Number.isInteger(max) || max < 1 || max > 100) { alert("El límite debe ser un número entero entre 1 y 100."); return; }
  fbAdminJson(FB_BASE + "codigos_acceso/" + encodeURIComponent(k) + ".json", {
    method:"PATCH",
    body:JSON.stringify({ dispositivosMax:max, dispositivosPlazas:crearMapaPlazasDispositivos(max) })
  })
    .then(cargarCodigosActivosAdmin).catch(function(err){ alert("No se pudo guardar el límite: " + (err.message || "error")); });
}
function guardarPerfilDispositivoAdmin(k, deviceId) {
  var select = document.getElementById("perfilDev_" + k + "_" + deviceId), perfil = select && select.value;
  var path = FB_BASE + "codigos_acceso/" + encodeURIComponent(k) + "/roles_dispositivo/" + encodeURIComponent(deviceId) + ".json";
  var request = perfil
    ? fbAdminJson(path, { method:"PUT", body:JSON.stringify({ perfil:perfil, ts:ahoraSrv() }) })
    : fbAdminJson(path, { method:"DELETE" });
  request.then(cargarCodigosActivosAdmin).catch(function(err){ alert("No se pudo guardar el perfil del dispositivo: " + (err.message || "error")); });
}
function liberarDispositivosAdmin(k) {
  if (!confirm("¿Liberar los dispositivos vinculados a " + k + "?")) return;
  fbAdminJson(FB_BASE + "codigos_acceso/" + encodeURIComponent(k) + "/dispositivos.json", { method:"PUT", body:"[]" }).then(cargarCodigosActivosAdmin).catch(function(err){ alert("No se pudieron liberar los dispositivos: " + (err.message || "error")); });
}
function alternarCodigoAdmin(k, activo) {
  fbAdminJson(FB_BASE + "codigos_acceso/" + encodeURIComponent(k) + "/activo.json", { method:"PUT", body:JSON.stringify(activo) }).then(cargarCodigosActivosAdmin).catch(function(err){ alert("No se pudo cambiar el estado del código: " + (err.message || "error")); });
}
function eliminarCodigoAdmin(k) {
  if (!confirm("¿Eliminar definitivamente el código " + k + "?")) return;
  fbAdminJson(FB_BASE + "codigos_acceso/" + encodeURIComponent(k) + ".json", { method:"DELETE" }).then(cargarCodigosActivosAdmin).catch(function(err){ alert("No se pudo eliminar el código: " + (err.message || "error")); });
}
function cargarPruebasGratisAdmin() {
  var el = document.getElementById("listaPruebasGratis");
  fbAdminJson(FB_BASE + "pruebas_gratuitas.json").then(function(data) {
    data = data || {};
    var keys = Object.keys(data).filter(function(k){ return data[k] && typeof data[k] === "object"; }).sort(function(a, b) {
      return Number(data[b].fecha_inicio || 0) - Number(data[a].fecha_inicio || 0);
    });
    el.innerHTML = keys.length ? keys.map(function(k) {
      var p = data[k], inicio = Number(p.fecha_inicio || 0), fin = Number(p.fecha_fin || 0);
      var estado = fin > ahoraSrv() ? "ACTIVA" : (fin ? "FINALIZADA" : "DATOS INCOMPLETOS");
      return '<div class="fila"><div><b style="font-size:10px">' + esc(k) + '</b><br>Estado: ' + estado +
        '<br>Inicio: ' + (inicio ? new Date(inicio).toLocaleString("es-ES") : "--") +
        '<br>Fin: ' + (fin ? new Date(fin).toLocaleString("es-ES") : "--") +
        '</div><button onclick="resetearPruebaAdmin(\'' + esc(k) + '\')" style="background:#3a1c1c;color:#ff6b6b;padding:5px 7px;font-size:10px">ELIMINAR / RESETEAR</button></div>';
    }).join("") : '<div style="color:#777;font-size:11px">No hay pruebas registradas.</div>';
  }).catch(function(err){ el.innerHTML = '<div style="color:#ff6b6b;font-size:11px">Error cargando pruebas (' + esc(err.message || "red") + '). Revisa los permisos de lectura de /pruebas_gratuitas.</div>'; });
}

function cargarPreciosLicenciaAdmin() {
  var msg = document.getElementById("estadoPreciosLicenciaAdmin");
  fbAdminJson(FB_ROOT + "/config/acceso.json?t=" + Date.now()).then(function(config) {
    config = config || {};
    var piloto = Number(config.precioPiloto), direccion = Number(config.precioDireccion);
    document.getElementById("precioPilotoAdmin").value = Number.isFinite(piloto) && piloto >= 0.01 && piloto <= 9999.99 ? piloto : 2;
    document.getElementById("precioDireccionAdmin").value = Number.isFinite(direccion) && direccion >= 0.01 && direccion <= 9999.99 ? direccion : 10;
    msg.style.color = "#20c997";
    msg.textContent = "Precios cargados: " + Number(document.getElementById("precioPilotoAdmin").value).toLocaleString("es-ES") + " € y " + Number(document.getElementById("precioDireccionAdmin").value).toLocaleString("es-ES") + " €.";
  }).catch(function(err) {
    msg.style.color = "#ff6b6b";
    msg.textContent = "No se pudieron cargar los precios: " + (err.message || "error");
  });
}

function guardarPreciosLicenciaAdmin() {
  var piloto = Number(document.getElementById("precioPilotoAdmin").value);
  var direccion = Number(document.getElementById("precioDireccionAdmin").value);
  var msg = document.getElementById("estadoPreciosLicenciaAdmin");
  if (!Number.isFinite(piloto) || piloto < 0.01 || piloto > 9999.99 ||
      !Number.isFinite(direccion) || direccion < 0.01 || direccion > 9999.99) {
    msg.style.color = "#ff6b6b";
    msg.textContent = "Introduce ambos precios entre 0,01 € y 9.999,99 €.";
    return;
  }
  msg.style.color = "#0dcaf0";
  msg.textContent = "Guardando precios...";
  var ruta = FB_ROOT + "/config/acceso.json";
  fbAdminJson(ruta).then(function(config) {
    config = config || {};
    return fbAdminJson(ruta, {
      method: "PATCH",
      body: JSON.stringify({
        modo: typeof config.modo === "string" ? config.modo : "CODIGO",
        descargaLibre: config.descargaLibre === true,
        codigo: typeof config.codigo === "string" ? config.codigo : "",
        precioPiloto: piloto,
        precioDireccion: direccion,
        ts: ahoraSrv()
      })
    });
  }).then(function() {
    msg.style.color = "#20c997";
    msg.textContent = "Precios guardados. Las nuevas solicitudes usarán " +
      piloto.toLocaleString("es-ES") + " € (Piloto) y " +
      direccion.toLocaleString("es-ES") + " € (Dirección).";
  }).catch(function(err) {
    msg.style.color = "#ff6b6b";
    msg.textContent = "No se pudieron guardar los precios: " + (err.message || "error");
  });
}
function resetearPruebaAdmin(k) {
  if (!confirm("¿Eliminar y resetear esta prueba gratuita?")) return;
  fbAdminJson(FB_BASE + "pruebas_gratuitas/" + encodeURIComponent(k) + ".json", { method:"DELETE" }).then(cargarPruebasGratisAdmin).catch(function(err){ alert("No se pudo resetear la prueba: " + (err.message || "error")); });
}

function habilitarAccesoAdminLocal() {
  localStorage.setItem("mxp_admin_dir_local", "1");
  localStorage.setItem("mxp_inst_role", "DIRECCION");
  var msg = document.getElementById("msgAccesoAdminLocal");
  msg.style.color = "#20c997";
  msg.textContent = "Acceso habilitado en este dispositivo. Vuelve a la portada: aparecerán Dirección y Antenas.";
}

function limpiarCacheAdmin() {
  if (!confirm("Se borrará la caché offline de esta aplicación en este dispositivo. No se borrarán datos de Firebase.")) return;
  if (prompt("Para confirmar, escribe LIMPIAR CACHE:") !== "LIMPIAR CACHE") return;
  if (!("caches" in window)) {
    document.getElementById("msgCacheAdmin").style.color = "#ff6b6b";
    document.getElementById("msgCacheAdmin").textContent = "Este navegador no admite limpieza de caché.";
    return;
  }
  caches.keys().then(function(keys) {
    var appCaches = keys.filter(function(k){ return k.indexOf("mxp-cache-") === 0; });
    return Promise.all(appCaches.map(function(k){ return caches.delete(k); })).then(function(results) {
      if (results.some(function(ok){ return !ok; })) throw new Error("No se pudieron borrar todas las cachés.");
      document.getElementById("msgCacheAdmin").style.color = "#20c997";
      document.getElementById("msgCacheAdmin").textContent = appCaches.length ? "Caché local borrada. Recarga la página con conexión." : "No había caché local que borrar.";
      actualizarEstadoServiciosAdmin();
    });
  }).catch(function(err) {
    document.getElementById("msgCacheAdmin").style.color = "#ff6b6b";
    document.getElementById("msgCacheAdmin").textContent = err.message || "No se pudo borrar la caché.";
  });
}
