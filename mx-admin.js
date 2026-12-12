var circId = localStorage.getItem("mxp_circ_id") || "METROPOLITANO";
var circNom = localStorage.getItem("mxp_circ_nom") || "METROPOLITANO CIRCUIT";
var FB = FB_ROOT + "/circuitos/" + circId;
var uid = localStorage.getItem("mxp_uid") || "director";
var dirSessionId = "admin_" + Math.random().toString(36).slice(2, 10);
var rootCache = { sala: {}, antenas: {}, pilotos: {}, garaje: {}, campeonato: {}, eventos: {} };
var adminAuth = mxCrearAuthAdmin();
var colaBoteAdmin = Promise.resolve(), timerBoteAdmin = null;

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

function activarPanelAdmin() {
  document.getElementById("inpAdminClave").value = "";
  document.getElementById("modalAdminAuth").style.display = "none";
  document.getElementById("adminApp").style.display = "block";
  cargarRaizAdmin();
  actualizarEstadoServiciosAdmin();
  cargarSolicitudesPagoAdmin();
  cargarCodigosActivosAdmin();
  cargarPruebasGratisAdmin();
  cargarModoDescargaAdmin();
  cargarPreciosLicenciaAdmin();
  cargarConfiguracionGeminiAdmin();
  cargarConfiguracionPushAdmin();
  solicitarRecalculoBoteAdmin();
  cargarSectoresAdmin();
}

function entrarAdmin() {
  var email = document.getElementById("inpAdminEmail").value.trim();
  var clave = document.getElementById("inpAdminClave").value;
  var msg = document.getElementById("msgAdminAuth");
  if (!FB_API_KEY) { msg.style.color = "#ff4d5e"; msg.textContent = "Falta configurar la Web API Key de Firebase en mx-core.js."; return; }
  if (!email || !clave) { msg.style.color = "#ff4d5e"; msg.textContent = "Introduce correo y contraseña de Firebase Authentication."; return; }
  msg.style.color = "#0dcaf0"; msg.textContent = "Verificando...";
  adminAuth.entrar(email, clave).then(activarPanelAdmin).catch(function(err) {
    msg.style.color = "#ff4d5e";
    msg.textContent = "No se pudo autenticar: " + (err && err.message ? err.message : "error de conexión");
  });
}

function restaurarSesionAdmin() {
  adminAuth.token().then(activarPanelAdmin).catch(function(err) {
    if (!/Sesión administrativa no iniciada/.test(String(err && err.message || err))) {
      var msg = document.getElementById("msgAdminAuth");
      msg.style.color = "#ff4d5e";
      msg.textContent = "No se pudo restaurar la sesión administrativa: " + (err && err.message ? err.message : "error de conexión");
      console.error("No se pudo restaurar la sesión administrativa:", err);
    }
  });
}
restaurarSesionAdmin();

function cerrarSesionAdmin() {
  adminAuth.salir();
  document.getElementById("inpAdminClave").value = "";
  document.getElementById("msgAdminAuth").textContent = "Sesión cerrada. Vuelve a iniciar sesión.";
  document.getElementById("adminApp").style.display = "none";
  document.getElementById("modalAdminAuth").style.display = "flex";
}

function renovarTokenAdmin(rechazado) {
  return adminAuth.token(rechazado);
}
function fbAdminFetch(url, opt) {
  return adminAuth.fetch(url, opt);
}
function fbAdminJson(url, opt) {
  return fbAdminFetch(url, opt).then(function(res) {
    return res.json().catch(function() {
      if (res.ok) throw new Error("Respuesta de Firebase no válida.");
      return null;
    }).then(function(datos) {
      if (res.ok) return datos;
      var detalle = String(datos && datos.error || "");
      var err = new Error("HTTP " + res.status + (detalle ? ": " + detalle : "") +
        (res.status === 401 ? ". Firebase denegó la solicitud. Comprueba que las reglas publicadas permitan esta operación a la cuenta administradora." :
          res.status === 403 ? ". Comprueba la sesión administrativa y las reglas publicadas." : ""));
      err.status = res.status;
      throw err;
    });
  });
}
function actualizarCodigoCondicionalAdmin(clave, modificar, intentos) {
  var ruta = FB_BASE + "codigos_acceso/" + encodeURIComponent(clave) + ".json";
  return fbAdminFetch(ruta, { headers:{ "X-Firebase-ETag":"true" } }).then(function(res) {
      if (!res.ok) throw new Error("No se pudo leer el código (HTTP " + res.status + ").");
      var etag = res.headers.get("ETag");
      if (!etag) throw new Error("Firebase no devolvió la versión del código.");
      return res.json().then(function(actual) {
        var siguiente = modificar(actual);
        if (siguiente === null) return;
        return fbAdminFetch(ruta, { method:"PUT", headers:{ "if-match":etag, "Content-Type":"application/json" }, body:JSON.stringify(siguiente) }).then(function(escritura) {
          if (escritura.status === 412 && intentos > 0) return actualizarCodigoCondicionalAdmin(clave, modificar, intentos - 1);
          if (!escritura.ok) throw new Error("No se pudo guardar el código (HTTP " + escritura.status + ").");
        });
      });
  });
}

function cargarRaizAdmin() {
  return fbAdminJson(FB + ".json?t=" + Date.now()).then(function(r) {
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

  fbAdminFetch(FB + "/sala.json?t=" + Date.now(), { cache: "no-store" }).then(function(res) {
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
      return fbAdminJson(FB + "/pilotos/" + encodeURIComponent(k) + ".json", { method: "DELETE" });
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
  var monitor = (rootCache.sala || {}).monitor;
  if (monitor && monitor.id) {
    mxMonitor.ajustar(FB, monitor.id, pUid, "menos", 1, p).then(function(res) {
      rootCache.sala = res.sala;
      if (!res.cambiado) return;
      return mxMonitor.proyectar(FB, res.sala.monitor, pUid).then(cargarRaizAdmin);
    }).catch(function(err) {
      document.getElementById("msgAdminDatos").style.color = "#ff4d5e";
      document.getElementById("msgAdminDatos").textContent = "No se pudo ajustar la vuelta: " + err.message;
    });
    return;
  }
  if (!p || !p.vueltas) return;
  var s = rootCache.sala || {}, heatTag = Number(s.tsInicio || 0) || "free";
  var oldV = Number(p.vueltas), newV = Math.max(0, oldV - 1);
  var pay = { vueltas: newV, ultimaMs: 0 };
  if (newV === 0) { pay.mejorMs = 0; pay.tsUltimoPaso = 0; }
  Promise.all([
    fbAdminJson(FB + "/pilotos/" + encodeURIComponent(pUid) + ".json", { method: "PATCH", body: JSON.stringify(pay) }),
    fbAdminJson(FB + "/pasos_lock/" + encodeURIComponent(pUid + "_" + heatTag + "_v" + oldV) + ".json", { method: "DELETE" }),
    fbAdminJson(FB + "/pasos_lock/" + encodeURIComponent(pUid + "_v" + oldV) + ".json", { method: "DELETE" })
  ]).then(function() {
    Object.assign(p, pay);
    pintarPilotosAdmin();
  }).catch(function(err) {
    document.getElementById("msgAdminDatos").style.color = "#ff4d5e";
    document.getElementById("msgAdminDatos").textContent = err.message || "No se pudo ajustar la vuelta.";
  });
}

function expulsarPilotoDir(pUid) {
  if (!confirm("¿Expulsar a este piloto de la parrilla?")) return;
  var monitor = (rootCache.sala || {}).monitor;
  var excluir = monitor && monitor.id ? mxMonitor.excluirPiloto(FB, monitor.id, pUid).then(function(res) {
    rootCache.sala = res.sala;
  }) : Promise.resolve();
  excluir.then(function() {
    return fbAdminJson(FB + "/pilotos/" + encodeURIComponent(pUid) + ".json", { method: "DELETE" });
  }).then(function() {
    if (rootCache.pilotos) delete rootCache.pilotos[pUid];
    pintarPilotosAdmin();
  }).catch(function(err) {
    document.getElementById("msgAdminDatos").style.color = "#ff4d5e";
    document.getElementById("msgAdminDatos").textContent = "No se pudo expulsar al piloto: " + err.message;
  });
}

function borrarHotlapDir() {
  if (!confirm("¿Seguro que quieres borrar el record de Hotlap semanal de este circuito?")) return;
  fbAdminJson(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ hotlapMs: null, hotlapTxt: null, ultPasoTs: null, ultPasoTxt: null }) })
    .then(function() { alert("Hotlap semanal borrada ✓"); })
    .catch(function(err) { alert("Error al borrar Hotlap: " + err.message); });
}

function borrarTiemposDiaDir() {
  if (!confirm("¿Seguro que quieres borrar los tiempos oficiales y amistosos del día y poner el circuito en espera?")) return;
  cargarRaizAdmin().then(function(data) {
    if (!data) throw new Error("No se pudieron leer los datos antes de limpiar.");
    if (data.sala.monitor && data.sala.monitor.estado === "ACTIVO") throw new Error("Finaliza la manga activa antes de borrar los tiempos.");
    if (data.sala.monitor && mxMonitor.pendientes(data.sala.monitor).length) throw new Error("Espera a que Dirección procese automáticamente los pasos antiguos antes de borrar los tiempos.");
    var hoy = new Date(), dia = hoy.getFullYear() + "-" + ("0" + (hoy.getMonth() + 1)).slice(-2) + "-" + ("0" + hoy.getDate()).slice(-2);
    var circ = "circuitos/" + circId, cambios = {};
    cambios[circ + "/campeonato"] = null;
    cambios["resultados_dia_amistosas/" + circId + "/" + dia] = null;
    cambios[circ + "/pasos_lock"] = null;
    cambios[circ + "/eventos"] = null;
    cambios["foto_finish/" + circId] = null;
    cambios[circ + "/sala/porra"] = null;
    var sala = { estado:"ESPERA", tsInicio:0, tsCuenta:0, monitor:null, excluidos:null, ruleta:null, verVivo:false };
    Object.keys(sala).forEach(function(k) { cambios[circ + "/sala/" + k] = sala[k]; });
    Object.keys(data.pilotos).forEach(function(k) {
      var piloto = { vueltas:0, ultimaMs:0, mejorMs:0, tsUltimoPaso:0, sensorOk:false, eliminado:false };
      var inicioMonitor = Math.max(Number(data.pilotos[k].monitorInicio) || 0, Number(data.sala.monitor && data.sala.monitor.inicio) || 0);
      if (inicioMonitor) {
        piloto.monitorInicio = inicioMonitor;
        piloto.monitorRevision = Number.MAX_SAFE_INTEGER;
        piloto.monitorLegacyTs = null;
      }
      Object.keys(piloto).forEach(function(campo) { cambios[circ + "/pilotos/" + k + "/" + campo] = piloto[campo]; });
    });
    return fbAdminJson(FB_ROOT + ".json", { method:"PATCH", body:JSON.stringify(cambios) }).then(function() {
      document.getElementById("msgAdminDatos").style.color = "#20c997";
      document.getElementById("msgAdminDatos").textContent = "Tiempos del día borrados; circuito en espera.";
      return cargarRaizAdmin();
    });
  }).catch(function(err) {
    document.getElementById("msgAdminDatos").style.color = "#ff4d5e";
    document.getElementById("msgAdminDatos").textContent = err.message || "Error al borrar los tiempos del día.";
  });
}

async function borrarMundialDir() {
  var boton=document.getElementById("btnBorrarMundial");
  if(boton.disabled)return;
  if (!confirm("¿Seguro que quieres borrar TODO el Ranking Mundial?")) return;
  var msg=document.getElementById("msgAdminDatos");
  boton.disabled=true;
  msg.style.color="#0dcaf0";msg.textContent="Borrando Ranking Mundial...";
  try {
    await fbAdminJson(FB_ROOT + "/mundial.json", {method:"DELETE"});
    msg.style.color="#20c997";msg.textContent="✅ Ranking Mundial borrado correctamente";
    alert("✅ Ranking Mundial borrado correctamente");
  } catch(err) {
    console.error("No se pudo borrar el Ranking Mundial:",err);
    msg.style.color="#ff4d5e";msg.textContent="No se pudo borrar el Ranking Mundial: "+(err.message || "error de conexión");
    alert(msg.textContent);
  } finally {
    boton.disabled=false;
  }
}

async function borrarTodosTiemposAdmin() {
  var boton = document.getElementById("btnBorrarTodosTiemposAdmin");
  var msg = document.getElementById("msgBorrarTodosTiemposAdmin");
  if (!boton || boton.disabled) return;
  if (!confirm("Vas a borrar permanentemente TODAS las tandas, vueltas, tiempos, rankings y telemetría histórica de todos los pilotos y circuitos. No se borrarán cuentas, motos, setups ni configuración. ¿Continuar?")) return;
  if (prompt("Para confirmar, escribe BORRAR TODO") !== "BORRAR TODO") {
    msg.textContent = "Borrado cancelado: la confirmación no coincide.";
    msg.style.color = "#ffc107";
    return;
  }

  boton.disabled = true;
  msg.style.color = "#0dcaf0";
  msg.textContent = "Comprobando mangas activas y preparando el borrado global…";
  try {
    var directoriosCircuitos = await Promise.all([
      fbAdminJson(FB_ROOT + "/circuitos_lista.json?t=" + Date.now()),
      fbAdminJson(FB_ROOT + "/circuitos.json?shallow=true&t=" + Date.now())
    ]);
    var idsCircuitos = [];
    Object.keys(directoriosCircuitos[0] || {}).concat(Object.keys(directoriosCircuitos[1] || {})).forEach(function(id) {
      if (idsCircuitos.indexOf(id) < 0) idsCircuitos.push(id);
    });
    if (idsCircuitos.indexOf(circId) < 0) idsCircuitos.push(circId);

    var circuitos = await Promise.all(idsCircuitos.map(async function(id) {
      var base = FB_ROOT + "/circuitos/" + encodeURIComponent(id);
      var lectura = await Promise.all([
        fbAdminJson(base + "/sala.json?t=" + Date.now()),
        fbAdminJson(base + "/pilotos.json?t=" + Date.now())
      ]);
      var salaActiva = lectura[0] || {};
      var monitor = salaActiva.monitor || {};
      var pendientes = monitor && typeof mxMonitor !== "undefined" && mxMonitor.pendientes
        ? mxMonitor.pendientes(monitor).length
        : Object.keys(monitor.pasosPendientes || {}).length;
      var estadosActivos = ["WARMUP", "SALIDA_30", "VALLA_MX", "EN_CURSO", "RADAR"];
      if (monitor.estado === "ACTIVO" || pendientes || estadosActivos.indexOf(salaActiva.estado) >= 0) {
        throw new Error("No se borró nada: detén la carrera o actividad de " + id + " y espera a que se procesen sus pasos pendientes.");
      }
      return { id:id, pilotos:lectura[1] || {} };
    }));

    var salasActivas = [];
    for (var c = 0; c < idsCircuitos.length; c++) {
      var salas = await fbAdminJson(FB_ROOT + "/amistosas/" + encodeURIComponent(idsCircuitos[c]) + ".json?shallow=true&t=" + Date.now());
      var codigos = Object.keys(salas || {});
      for (var r = 0; r < codigos.length; r++) {
        var estado = await fbAdminJson(FB_ROOT + "/amistosas/" + encodeURIComponent(idsCircuitos[c]) + "/" + encodeURIComponent(codigos[r]) + "/status.json?t=" + Date.now());
        if (estado === "ACTIVE") salasActivas.push(idsCircuitos[c] + " · " + codigos[r]);
      }
    }
    if (salasActivas.length) {
      throw new Error("No se borró nada: cierra primero las salas amistosas activas (" + salasActivas.slice(0, 3).join(", ") + ").");
    }

    var idsPilotos = Object.keys(await fbAdminJson(FB_ROOT + "/pilotos.json?shallow=true&t=" + Date.now()) || {});
    var cambios = {
      mundial: null,
      rankingMundial: null,
      hotlapSemanal: null,
      telemetriaSesiones: null,
      telemetriaIndice: null,
      telemetriaVueltas: null,
      telemetriaTrazadas: null,
      amistosas: null,
      resultados_dia_amistosas: null
    };
    var paddock = await fbAdminJson(FB_ROOT + "/paddock.json?shallow=true&t=" + Date.now());
    Object.keys(paddock || {}).forEach(function(id) {
      cambios["paddock/" + id + "/mejorMs"] = null;
      cambios["paddock/" + id + "/vtas"] = 0;
      cambios["paddock/" + id + "/mvp"] = 0;
    });

    for (var p = 0; p < idsPilotos.length; p++) {
      var uidPiloto = idsPilotos[p];
      var categorias = await fbAdminJson(FB_ROOT + "/pilotos/" + encodeURIComponent(uidPiloto) + "/categorias.json?shallow=true&t=" + Date.now());
      Object.keys(categorias || {}).forEach(function(categoria) {
        cambios["pilotos/" + uidPiloto + "/categorias/" + categoria + "/tandas"] = null;
      });
    }

    circuitos.forEach(function(circuito) {
      var base = "circuitos/" + circuito.id;
      cambios[base + "/records"] = null;
      cambios[base + "/campeonato"] = null;
      cambios[base + "/pasos_crono"] = null;
      cambios[base + "/pasos_lock"] = null;
      cambios[base + "/salidas_offline"] = null;
      cambios[base + "/eventos"] = null;
      cambios[base + "/sala/porra"] = null;
      var sala = { estado:"ESPERA", tsInicio:0, tsCuenta:0, monitor:null, excluidos:null, ruleta:null, verVivo:false,
        hotlapMs:null, hotlapTxt:null, ultPasoTs:null, ultPasoTxt:null };
      Object.keys(sala).forEach(function(campo) { cambios[base + "/sala/" + campo] = sala[campo]; });
      Object.keys(circuito.pilotos).forEach(function(id) {
        var piloto = { vueltas:0, ultimaMs:0, mejorMs:0, tsUltimoPaso:0, sensorOk:false, eliminado:false,
          monitorInicio:null, monitorRevision:null, monitorLegacyTs:null };
        Object.keys(piloto).forEach(function(campo) {
          cambios[base + "/pilotos/" + id + "/" + campo] = piloto[campo];
        });
      });
    });

    var marcaReset = Number(await fbAdminJson(FB_ROOT + "/tandasResetTs.json?t=" + Date.now())) || 0;
    cambios.tandasResetTs = Math.max(Date.now(), marcaReset + 1);
    msg.textContent = "Borrando tandas y tiempos en Firebase…";
    await fbAdminJson(FB_ROOT + ".json", { method:"PATCH", body:JSON.stringify(cambios) });
    msg.style.color = "#20c997";
    msg.textContent = "✅ Se borraron las tandas, tiempos y rankings globales. Las copias locales se eliminarán cuando cada piloto vuelva a conectarse.";
    try {
      await cargarRaizAdmin();
    } catch (refreshError) {
      msg.textContent += " No se pudo actualizar la vista de este circuito: " + (refreshError.message || "error");
    }
  } catch (err) {
    console.error("No se pudieron borrar todos los tiempos:", err);
    msg.style.color = "#ff4d5e";
    msg.textContent = err.message || "No se pudieron borrar todos los tiempos.";
  } finally {
    boton.disabled = false;
  }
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

function aporteSuscripcionAdmin(plan, periodo) {
  if (plan === "piloto") return periodo === "mensual" ? 5 : 4.17;
  if (plan === "direccion") return periodo === "mensual" ? 15 : 10;
  throw new Error("Selecciona un plan de suscripción válido.");
}
function planCodigoAdmin(clave, seleccionado) {
  var natural = clave.indexOf("DIRECCION") === 0 ? "direccion" : (clave.indexOf("PILOTO") === 0 ? "piloto" : "");
  if (natural && seleccionado !== "auto" && seleccionado !== natural) throw new Error("El plan no corresponde al perfil del código.");
  var plan = natural || (seleccionado === "auto" ? "" : seleccionado);
  if (!plan) throw new Error("Selecciona el plan Piloto o Dirección para el código ANTENA.");
  return plan;
}
function crearCodigoManualAdmin() {
  var clave = document.getElementById("claveAdmin").value.trim().toUpperCase();
  var periodo = document.getElementById("periodoCodigoAdmin").value;
  var dias = periodo === "mensual" ? 30 : (periodo === "anual" ? 365 : (periodo === "personalizado" ? Number(document.getElementById("diasCaducidadAdmin").value) : 0));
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
  if (periodo === "personalizado" && (!Number.isInteger(dias) || dias < 1 || dias > 36500)) {
    msg.style.color = "#ff6b6b"; msg.textContent = "Introduce entre 1 y 36500 días."; return;
  }
  var plan = "", aporte = 0;
  if (periodo === "mensual" || periodo === "anual") {
    try { plan = planCodigoAdmin(clave, document.getElementById("planCodigoAdmin").value); aporte = aporteSuscripcionAdmin(plan, periodo); }
    catch (err) { msg.style.color = "#ff6b6b"; msg.textContent = err.message; return; }
  }
  var caducidad = dias ? ahoraSrv() + dias * 86400000 : null;
  var data = { activo: true, dispositivos: {}, dispositivosMax: maxDispositivos, dispositivosPlazas: crearMapaPlazasDispositivos(maxDispositivos), cliente_nombre: nombre, cliente_whatsapp: whatsapp, caducidad: caducidad, fecha: ahoraSrv() };
  if (plan) { data.plan_suscripcion = plan; data.periodicidad = periodo; data.aporte_mensual = aporte; }
  actualizarCodigoCondicionalAdmin(clave, function(existente) {
    if (existente) throw new Error("Ya existe ese código. Usa los botones de renovación para conservar sus dispositivos.");
    return data;
  }, 4).then(function() {
    msg.style.color = "#20c997"; msg.textContent = "Código creado y activo: " + clave + " · máximo " + maxDispositivos + " dispositivos.";
    document.getElementById("claveAdmin").value = ""; codigoActualizadoAdmin();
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
      var renovacion = typeof s.codigo_renovacion === "string" ? s.codigo_renovacion : "";
      return '<div class="fila" style="align-items:flex-start;gap:6px"><div style="flex:1"><b>' + esc(s.nombre || "Sin nombre") + '</b> · ' + esc(s.whatsapp || "") + '<br><span style="color:#ffc107">' + esc(s.plan || "") + '</span> · ' + fecha + '<br>Estado: ' + (completada ? "completada" : "pendiente") +
        '<br>Importe solicitado: ' + esc(importe) + (s.periodicidad ? ' · ' + esc(s.periodicidad) + ' · ' + esc(s.dias) + ' días · aporte ' + esc(s.aporte_mensual) + ' €/mes' : ' · solicitud anterior') + (s.precio_cambio_durante_envio ? '<br>⚠️ El precio cambió durante el envío: verifica el importe pagado.' : '') + (s.bote_pendiente_actualizar ? '<br>⚠️ Se solicitó con el bote pendiente de actualizar.' : '') +
        (renovacion ? '<br>Renovación solicitada: <b>' + esc(renovacion) + '</b>' : '') + '<br>Comprueba el Bizum antes de activar.' +
        (!completada ? '<input id="solCod_' + esc(k) + '" value="' + esc(renovacion) + '" ' + (renovacion ? 'readonly ' : '') + 'placeholder="PILOTO-... o DIRECCION-..." style="margin-top:5px;width:100%">' : "") +
        '</div><div style="display:flex;flex-direction:column;gap:4px">' +
        (!completada ? '<button onclick="crearCodigoSolicitudAdmin(\'' + esc(k) + '\')" style="background:#20c997;color:#000;padding:5px;font-size:10px">CREAR Y ACTIVAR</button><button onclick="eliminarSolicitudAdmin(\'' + esc(k) + '\')" style="background:#3a1c1c;color:#ff6b6b;padding:5px;font-size:10px">ELIMINAR</button>' :
          '<button onclick="abrirWhatsappCodigo(\'' + escJs(s.nombre || "") + '\',\'' + escJs(s.whatsapp || "") + '\',\'' + escJs(codigo) + '\')" style="background:#25D366;color:#000;padding:5px;font-size:10px">📱 ENVIAR WHATSAPP</button>') +
        '</div></div>';
    }).join("") : '<div style="color:#777;font-size:11px">No hay solicitudes.</div>';
  }).catch(function(err){ el.innerHTML = '<div style="color:#ff6b6b;font-size:11px">Error cargando solicitudes (' + esc(err.message || "red") + ').</div>'; });
}

function crearCodigoSolicitudAdmin(id) {
  var input = document.getElementById("solCod_" + id), clave = input ? input.value.trim().toUpperCase() : "";
  if (!/^[A-Z0-9_-]+$/.test(clave) || (clave.indexOf("PILOTO") !== 0 && clave.indexOf("DIRECCION") !== 0 && clave.indexOf("ANTENA") !== 0)) { alert("Escribe un código válido que empiece por PILOTO, DIRECCION o ANTENA."); return; }
  fbAdminJson(FB_BASE + "solicitudes_pago/" + encodeURIComponent(id) + ".json").then(function(s) {
    if (!s) throw new Error("Solicitud no encontrada.");
    if (s.estado !== "pendiente") throw new Error("La solicitud ya fue completada.");
    var periodo = s.periodicidad, nueva = periodo === "mensual" || periodo === "anual";
    if (s.periodicidad && !nueva) throw new Error("Periodicidad de solicitud no válida.");
    if (nueva && (s.dias !== (periodo === "mensual" ? 30 : 365) || (s.plan !== "piloto" && s.plan !== "direccion") ||
        s.aporte_mensual !== aporteSuscripcionAdmin(s.plan, periodo) || typeof s.importe_calculado !== "number" ||
        !Number.isFinite(s.importe_calculado) || s.importe_calculado < 0.5 || s.importe !== s.importe_calculado)) throw new Error("La solicitud contiene datos de suscripción no válidos.");
    if (nueva) planCodigoAdmin(clave, s.plan);
    var renovar = !!s.codigo_renovacion;
    if (renovar && (!nueva || s.codigo_renovacion !== clave)) throw new Error("Código de renovación no válido.");
    if (!renovar && clave.indexOf("ANTENA") === 0) throw new Error("Una solicitud nueva requiere un código PILOTO o DIRECCION.");
    var fecha = ahoraSrv();
    return actualizarCodigoCondicionalAdmin(clave, function(actual) {
      if (renovar) {
        if (!actual) throw new Error("El código a renovar ya no existe.");
        if (actual.caducidad == null) throw new Error("Este código es permanente; no se puede sustituir por una caducidad.");
        var aplicadas = actual.renovaciones_solicitudes || {};
        if (aplicadas[id]) return null;
        actual.caducidad = Math.max(Number(actual.caducidad) || 0, fecha) + s.dias * 86400000;
        actual.plan_suscripcion = s.plan; actual.periodicidad = periodo; actual.aporte_mensual = aporteSuscripcionAdmin(s.plan, periodo);
        aplicadas[id] = true; actual.renovaciones_solicitudes = aplicadas;
        return actual;
      }
      if (actual && actual.solicitud_origen === id) return null;
      if (actual) throw new Error("El código ya existe. Para renovarlo usa una solicitud de renovación o los botones de la lista.");
      var data = { activo:true, dispositivos:{}, dispositivosMax:2, dispositivosPlazas:crearMapaPlazasDispositivos(2), cliente_nombre:s.nombre || "", cliente_whatsapp:s.whatsapp || "", caducidad:nueva ? fecha + s.dias * 86400000 : null, fecha:fecha, solicitud_origen:id };
      if (nueva) { data.plan_suscripcion = s.plan; data.periodicidad = periodo; data.aporte_mensual = aporteSuscripcionAdmin(s.plan, periodo); }
      return data;
    }, 4).then(function() {
      solicitarRecalculoBoteAdmin();
      return fbAdminJson(FB_BASE + "solicitudes_pago/" + encodeURIComponent(id) + ".json", { method:"PATCH", body:JSON.stringify({ estado:"completada", codigo_asignado:clave }) });
    }).then(function() { cargarSolicitudesPagoAdmin(); cargarCodigosActivosAdmin(); });
  }).catch(function(err){ alert("No se pudo completar la solicitud. Comprueba el código antes de reintentar: " + (err.message || "error")); cargarCodigosActivosAdmin(); });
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
      var restantes = c.caducidad == null ? "sin vencimiento" : (Number(c.caducidad) > ahoraSrv() ? Math.ceil((Number(c.caducidad) - ahoraSrv()) / 86400000) + " días restantes" : "caducado");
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
      return '<div class="fila" style="align-items:flex-start"><div style="flex:1"><b style="color:#0dcaf0">' + esc(k) + '</b> · ' + rol + '<br><span>' + dev.length + '/' + max + ' dispositivos · ' + (c.activo ? "activo" : "desactivado") + ' · caduca: ' + cad + ' · ' + restantes + '</span>' +
        (rol === "ANTENA" && c.caducidad != null ? '<select id="planRenovar_' + esc(k) + '" aria-label="Plan para renovar antena"><option value="">Elige plan de renovación</option><option value="piloto"' + (c.plan_suscripcion === "piloto" ? ' selected' : '') + '>Piloto</option><option value="direccion"' + (c.plan_suscripcion === "direccion" ? ' selected' : '') + '>Dirección</option></select>' : '') +
        '<div style="display:flex;gap:4px;align-items:center;margin-top:5px"><label style="font-size:10px">Límite<input id="maxDev_' + esc(k) + '" type="number" min="1" max="100" value="' + max + '" style="width:70px;margin:0 4px"></label><button onclick="guardarLimiteDispositivosAdmin(\'' + esc(k) + '\')" style="background:#25303b;color:#ffc107;padding:5px;font-size:10px">GUARDAR LÍMITE</button></div>' +
        asignaciones + '</div><div style="display:flex;flex-direction:column;gap:4px">' +
        '<button onclick="renovarCodigoAdmin(\'' + esc(k) + '\',30)" ' + (c.caducidad == null ? 'disabled title="El código es permanente"' : '') + ' style="background:#25303b;color:#20c997;padding:5px;font-size:10px">+30 DÍAS</button>' +
        '<button onclick="renovarCodigoAdmin(\'' + esc(k) + '\',365)" ' + (c.caducidad == null ? 'disabled title="El código es permanente"' : '') + ' style="background:#25303b;color:#20c997;padding:5px;font-size:10px">+365 DÍAS</button>' +
        '<button onclick="liberarDispositivosAdmin(\'' + esc(k) + '\')" style="background:#25303b;color:#ffc107;padding:5px;font-size:10px">LIBERAR</button>' +
        '<button onclick="alternarCodigoAdmin(\'' + esc(k) + '\',' + (c.activo ? "false" : "true") + ')" style="background:#25303b;color:#ddd;padding:5px;font-size:10px">' + (c.activo ? "DESACTIVAR" : "ACTIVAR") + '</button>' +
        '<button onclick="abrirWhatsappCodigo(\'' + escJs(c.cliente_nombre || "") + '\',\'' + escJs(c.cliente_whatsapp || "") + '\',\'' + esc(k) + '\')" style="background:#25D366;color:#000;padding:5px;font-size:10px">📱 WHATSAPP</button>' +
        '<button onclick="eliminarCodigoAdmin(\'' + esc(k) + '\')" style="background:#3a1c1c;color:#ff6b6b;padding:5px;font-size:10px">ELIMINAR</button></div></div>';
      }).join("") : '<div style="color:#777;font-size:11px">No hay códigos.</div>';
    });
  }).catch(function(err){ el.innerHTML = '<div style="color:#ff6b6b;font-size:11px">Error cargando códigos (' + esc(err.message || "red") + '). Revisa los permisos de lectura de /codigos_acceso.</div>'; });
}
function renovarCodigoAdmin(k, dias) {
  if (dias !== 30 && dias !== 365) { alert("Duración de renovación no válida."); return; }
  var selector = document.getElementById("planRenovar_" + k);
  var seleccionado = selector ? selector.value : "auto", plan;
  try { plan = planCodigoAdmin(k, seleccionado); }
  catch (err) { alert(err.message); return; }
  if (!confirm("¿Renovar " + k + " durante " + dias + " días? El estado activo o desactivado se conserva.")) return;
  var fecha = ahoraSrv(), periodo = dias === 30 ? "mensual" : "anual";
  actualizarCodigoCondicionalAdmin(k, function(c) {
    if (!c) throw new Error("El código ya no existe.");
    if (c.caducidad == null) throw new Error("El código es permanente.");
    c.caducidad = Math.max(Number(c.caducidad) || 0, fecha) + dias * 86400000;
    c.plan_suscripcion = plan; c.periodicidad = periodo; c.aporte_mensual = aporteSuscripcionAdmin(plan, periodo);
    return c;
  }, 4).then(codigoActualizadoAdmin).catch(function(err){ alert("No se pudo renovar: " + (err.message || "error")); });
}
function cargarSectoresAdmin() {
  var input = document.getElementById("numeroSectoresAdmin"), circuito = document.getElementById("sectoresCircuitoAdmin");
  if (!input) return;
  if (circuito) circuito.textContent = circId;
  fbAdminJson(FB_ROOT + "/sectores_circuito/" + encodeURIComponent(circId) + ".json").then(function(n) {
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
  fbAdminJson(FB_ROOT + "/sectores_circuito/" + encodeURIComponent(circId) + ".json", { method:"PUT", body:JSON.stringify(count) }).then(function() {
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
  fbAdminJson(FB_BASE + "codigos_acceso/" + encodeURIComponent(k) + "/activo.json", { method:"PUT", body:JSON.stringify(activo) }).then(codigoActualizadoAdmin).catch(function(err){ alert("No se pudo cambiar el estado del código: " + (err.message || "error")); });
}
function eliminarCodigoAdmin(k) {
  if (!confirm("¿Eliminar definitivamente el código " + k + "?")) return;
  fbAdminJson(FB_BASE + "codigos_acceso/" + encodeURIComponent(k) + ".json", { method:"DELETE" }).then(codigoActualizadoAdmin).catch(function(err){ alert("No se pudo eliminar el código: " + (err.message || "error")); });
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
  fbAdminJson(FB_BASE + "config_comunidad.json?t=" + Date.now()).then(function(config) {
    config = config || {};
    var campos = { precioPilotoAdmin:["precio_piloto_mensual", 5], precioPilotoAnualAdmin:["precio_piloto_anual", 50], precioDireccionAdmin:["precio_direccion_mensual", 15], precioDireccionAnualAdmin:["precio_direccion_anual", 120] };
    Object.keys(campos).forEach(function(id) {
      var guardado = config[campos[id][0]], valor = guardado == null ? campos[id][1] : Number(guardado);
      if (!Number.isFinite(valor) || valor < 0.01 || valor > 9999.99) throw new Error("Precio base no válido: " + campos[id][0]);
      document.getElementById(id).value = valor;
    });
    msg.style.color = "#20c997";
    msg.textContent = "Precios base cargados.";
  }).catch(function(err) {
    msg.style.color = "#ff6b6b";
    msg.textContent = "No se pudieron cargar los precios: " + (err.message || "error");
  });
}

function guardarPreciosLicenciaAdmin() {
  var campos = { precio_piloto_mensual:"precioPilotoAdmin", precio_piloto_anual:"precioPilotoAnualAdmin", precio_direccion_mensual:"precioDireccionAdmin", precio_direccion_anual:"precioDireccionAnualAdmin" };
  var precios = {}, validos = true;
  var msg = document.getElementById("estadoPreciosLicenciaAdmin");
  Object.keys(campos).forEach(function(k) {
    var el = document.getElementById(campos[k]), valor = Number(el.value);
    if (!el.value || !Number.isFinite(valor) || valor < 0.01 || valor > 9999.99) validos = false;
    precios[k] = valor;
  });
  if (!validos) {
    msg.style.color = "#ff6b6b";
    msg.textContent = "Introduce los cuatro precios entre 0,01 € y 9.999,99 €.";
    return;
  }
  msg.style.color = "#0dcaf0";
  msg.textContent = "Guardando precios...";
  fbAdminJson(FB_BASE + "config_comunidad.json", { method:"PATCH", body:JSON.stringify(precios) }).then(function() {
    msg.style.color = "#20c997";
    msg.textContent = "Precios base guardados. Se aplicará el descuento del bote a las nuevas solicitudes.";
  }).catch(function(err) {
    msg.style.color = "#ff6b6b";
    msg.textContent = "No se pudieron guardar los precios: " + (err.message || "error");
  });
}
function cargarConfiguracionGeminiAdmin() {
  asegurarPanelGeminiAdmin();
  var msg=document.getElementById("estadoConfiguracionGeminiAdmin");
  var cache="?t="+Date.now();
  Promise.all([
    fbAdminJson(FB_ROOT+"/configuracionGlobal/geminiApiKey.json"+cache),
    fbAdminJson(FB_ROOT+"/configuracionGlobal/jefaLimiteDiario.json"+cache)
  ]).then(function(config){
    document.getElementById("geminiApiKeyAdmin").value=typeof config[0]==="string"?config[0]:"";
    var limiteJefa=config[1]==null?15:Number(config[1]);
    if(!Number.isInteger(limiteJefa)||limiteJefa<0||limiteJefa>500)throw new Error("Límite compartido inválido");
    document.getElementById("jefaLimiteDiarioAdmin").value=limiteJefa;
    msg.style.color="#20c997";msg.textContent="Configuración IA cargada.";
  }).catch(function(err){
    msg.style.color="#ff6b6b";msg.textContent="No se pudo cargar la configuración IA: "+(err.message||"error");
  });
  cargarMetricasIAAdmin();
  cargarCategoriasGeminiAdmin();
}
var estadoCategoriasGeminiAdmin={};
function cuentasRealesGeminiAdmin(cuentas) {
  if(!cuentas||typeof cuentas!=="object"||Array.isArray(cuentas))throw new Error("Listado de cuentas inválido.");
  return Object.keys(cuentas).filter(function(id){
    var cuenta=cuentas[id];
    return cuenta&&typeof cuenta==="object"&&String(cuenta.rol||"").toUpperCase()!=="DEMO"&&cuenta.demo!==true&&cuenta.esDemo!==true&&
      !/^demo(?:[_-]|$)/i.test(String(id))&&String(cuenta.nombre||"").trim();
  }).length;
}
function asegurarPanelGeminiAdmin() {
  var msg=document.getElementById("estadoConfiguracionGeminiAdmin");
  if(!msg)return;
  var input=document.getElementById("geminiLimiteDiarioAdmin");
  if(input) {
    input.disabled=true;input.readOnly=true;input.type="text";
    if(input.parentNode&&input.parentNode.firstChild&&input.parentNode.firstChild.nodeType===3)
      input.parentNode.firstChild.nodeValue="Cuota diaria dinámica por piloto (reparto de 1.500 consultas): ";
  }
  if(document.getElementById("panelMetricasGeminiAdmin"))return;
  msg.insertAdjacentHTML("afterend",
    '<div id="panelMetricasGeminiAdmin" style="margin-top:10px;padding:10px;border:1px solid #554080;border-radius:8px;background:#171421">'+
    '<b style="color:#d0bfff">Uso de Gemini</b>'+
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:7px;margin:8px 0">'+
    '<div style="padding:8px;background:#211c2c;border-radius:6px">Hoy <b id="geminiHoyAdmin">—/1.500</b></div>'+
    '<div style="padding:8px;background:#211c2c;border-radius:6px">Este mes <b id="geminiMesAdmin">—</b></div>'+
    '<div style="padding:8px;background:#211c2c;border-radius:6px">Cuentas reales <b id="geminiCuentasAdmin">—</b></div>'+
    '<div style="padding:8px;background:#211c2c;border-radius:6px">Cuota diaria por piloto <b id="geminiCuotaAdmin">—</b></div></div>'+
    '<button type="button" id="btnActualizarMetricasGeminiAdmin" style="width:auto;padding:6px 10px;background:#46365e;color:#fff">↻ ACTUALIZAR MÉTRICAS</button>'+
    '<div id="estadoMetricasGeminiAdmin" class="admin-msg" aria-live="polite"></div>'+
    '<hr style="border-color:#393144;margin:12px 0"><b style="color:#d0bfff">Categorías de acceso</b>'+
    '<div id="listaCategoriasGeminiAdmin" style="margin-top:7px"></div>'+
    '<div id="estadoCategoriasGeminiAdmin" class="admin-msg" aria-live="polite"></div></div>');
  document.getElementById("btnActualizarMetricasGeminiAdmin").addEventListener("click",cargarMetricasIAAdmin);
  document.getElementById("listaCategoriasGeminiAdmin").addEventListener("click",function(evento){
    var boton=evento.target.closest("[data-mx-categoria]");
    if(boton)cambiarEstadoCategoriaGeminiAdmin(boton.getAttribute("data-mx-categoria"),boton);
  });
}
function fechaAdminIA() {
  var d=new Date();
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
}
function cargarMetricasIAAdmin() {
  asegurarPanelGeminiAdmin();
  var estado=document.getElementById("estadoMetricasGeminiAdmin");
  if(!estado)return Promise.resolve();
  estado.style.color="#0dcaf0";estado.textContent="Actualizando métricas...";
  var hoy=fechaAdminIA(), mes=hoy.slice(0,7), cache="?t="+Date.now();
  return Promise.all([
    fbAdminJson(FB_ROOT+"/cuentas_idx.json"+cache),
    fbAdminJson(FB_ROOT+"/estadisticasIA.json"+cache)
  ]).then(function(datos){
    var total=cuentasRealesGeminiAdmin(datos[0]), estadisticas=datos[1]||{};
    if(typeof estadisticas!=="object"||Array.isArray(estadisticas))throw new Error("Listado de estadísticas inválido.");
    var hoyTotal=estadisticas[hoy]==null?0:Number(estadisticas[hoy]);
    if(!Number.isSafeInteger(hoyTotal)||hoyTotal<0)throw new Error("El contador de hoy no es válido.");
    var mesTotal=0;
    Object.keys(estadisticas).forEach(function(fecha){
      if(fecha.indexOf(mes)===0) {
        var cantidad=Number(estadisticas[fecha]);
        if(!Number.isSafeInteger(cantidad)||cantidad<0)throw new Error("Contador inválido en "+fecha+".");
        mesTotal+=cantidad;
      }
    });
    var cuota=Math.max(1,Math.floor(1500/Math.max(1,total)));
    document.getElementById("geminiHoyAdmin").textContent=hoyTotal.toLocaleString("es-ES")+"/1.500";
    document.getElementById("geminiMesAdmin").textContent=mesTotal.toLocaleString("es-ES")+" consultas";
    document.getElementById("geminiCuentasAdmin").textContent=total.toLocaleString("es-ES");
    document.getElementById("geminiCuotaAdmin").textContent=cuota.toLocaleString("es-ES")+" consultas";
    var limite=document.getElementById("geminiLimiteDiarioAdmin");
    if(limite)limite.value=String(cuota);
    estado.style.color="#20c997";estado.textContent="Métricas actualizadas.";
  }).catch(function(err){
    estado.style.color="#ff6b6b";estado.textContent="No se pudieron cargar las métricas IA: "+(err.message||"error");
  });
}
function pintarCategoriasGeminiAdmin() {
  var lista=document.getElementById("listaCategoriasGeminiAdmin");
  if(!lista)return;
  var categorias=typeof CATEGORIAS_RC!=="undefined"&&Array.isArray(CATEGORIAS_RC)?CATEGORIAS_RC:[];
  lista.innerHTML=categorias.map(function(categoria){
    var abierta=estadoCategoriasGeminiAdmin[categoria.id]!==false;
    return '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid #302b39">'+
      '<span>'+esc(categoria.icono||"")+" "+esc(categoria.nombre)+'</span>'+
      '<button type="button" data-mx-categoria="'+esc(categoria.id)+'" aria-pressed="'+(abierta?"true":"false")+'" style="width:auto;min-width:100px;padding:5px 8px;background:'+(abierta?"#176b48":"#79313a")+';color:#fff">'+
      (abierta?"🟢 ABIERTA":"🔴 CERRADA")+'</button></div>';
  }).join("");
}
function cargarCategoriasGeminiAdmin() {
  asegurarPanelGeminiAdmin();
  var estado=document.getElementById("estadoCategoriasGeminiAdmin");
  if(!estado)return Promise.resolve();
  var categorias=typeof CATEGORIAS_RC!=="undefined"&&Array.isArray(CATEGORIAS_RC)?CATEGORIAS_RC:[];
  categorias.forEach(function(categoria){estadoCategoriasGeminiAdmin[categoria.id]=true;});
  pintarCategoriasGeminiAdmin();
  estado.style.color="#0dcaf0";estado.textContent="Cargando categorías; todas se muestran ABIERTAS por defecto...";
  return Promise.all(categorias.map(function(categoria){
    return fbAdminJson(FB_ROOT+"/configuracionGlobal/estadoCategorias/"+encodeURIComponent(categoria.id)+".json?t="+Date.now())
      .then(function(abierta){
        if(abierta!==null&&abierta!==true&&abierta!==false)throw new Error("Estado inválido para "+categoria.nombre+".");
        estadoCategoriasGeminiAdmin[categoria.id]=abierta!==false;
      });
  })).then(function(){
    pintarCategoriasGeminiAdmin();estado.style.color="#20c997";estado.textContent="Estados de categoría cargados.";
  }).catch(function(err){
    categorias.forEach(function(categoria){estadoCategoriasGeminiAdmin[categoria.id]=true;});
    pintarCategoriasGeminiAdmin();estado.style.color="#ff6b6b";
    estado.textContent="No se pudieron leer los estados; las 10 categorías quedan ABIERTAS por defecto. "+(err.message||"error");
  });
}
function cambiarEstadoCategoriaGeminiAdmin(id,boton) {
  var categoria=typeof CATEGORIAS_RC!=="undefined"&&Array.isArray(CATEGORIAS_RC)?
    CATEGORIAS_RC.find(function(c){return c.id===id;}):null;
  if(!categoria)return;
  var estado=document.getElementById("estadoCategoriasGeminiAdmin");
  var anterior=estadoCategoriasGeminiAdmin[id]!==false, siguiente=!anterior;
  boton.disabled=true;estado.style.color="#0dcaf0";estado.textContent="Guardando "+categoria.nombre+"...";
  fbAdminJson(FB_ROOT+"/configuracionGlobal/estadoCategorias/"+encodeURIComponent(id)+".json",
    {method:"PUT",body:JSON.stringify(siguiente)}).then(function(){
    estadoCategoriasGeminiAdmin[id]=siguiente;pintarCategoriasGeminiAdmin();
    estado.style.color="#20c997";estado.textContent="Categoría "+categoria.nombre+" "+(siguiente?"abierta.":"cerrada.");
  }).catch(function(err){
    estadoCategoriasGeminiAdmin[id]=anterior;pintarCategoriasGeminiAdmin();estado.style.color="#ff6b6b";
    estado.textContent="No se pudo cambiar "+categoria.nombre+": "+(err.message||"error");
  });
}
function alternarVisibilidadClaveGeminiAdmin(boton) {
  var campo=document.getElementById("geminiApiKeyAdmin");
  var mostrar=campo.type==="password";
  campo.type=mostrar?"text":"password";boton.textContent=mostrar?"OCULTAR":"VER";
}
var _guardandoConfiguracionGeminiAdmin = false;
function guardarConfiguracionGeminiAdmin() {
  if (_guardandoConfiguracionGeminiAdmin) return;
  var clave=document.getElementById("geminiApiKeyAdmin").value.trim();
  var msg=document.getElementById("estadoConfiguracionGeminiAdmin");
  var valorJefa=document.getElementById("jefaLimiteDiarioAdmin").value, limiteJefa=Number(valorJefa);
  if(clave.length>256) {
    msg.style.color="#ff6b6b";msg.textContent="La clave API no puede superar 256 caracteres.";return;
  }
  if(!valorJefa || !Number.isInteger(limiteJefa) || limiteJefa<0 || limiteJefa>500) {
    msg.style.color="#ff6b6b";msg.textContent="El límite compartido debe ser un entero entre 0 y 500.";return;
  }
  msg.style.color="#0dcaf0";msg.textContent="Guardando configuración IA...";
  _guardandoConfiguracionGeminiAdmin = true;
  document.getElementById("btnGuardarConfiguracionGeminiAdmin").disabled = true;
  var campos = [
    {nombre:"clave Gemini", ruta:"geminiApiKey", valor:clave},
    {nombre:"límite compartido", ruta:"jefaLimiteDiario", valor:limiteJefa}
  ];
  return Promise.all(campos.map(function(campo) {
    return fbAdminJson(FB_ROOT+"/configuracionGlobal/"+campo.ruta+".json",
      {method:"PUT",body:JSON.stringify(campo.valor)}).then(function() {
        return {nombre:campo.nombre};
      }, function(err) {
        return {nombre:campo.nombre, error:err};
      });
  })).then(function(resultados) {
    var fallos=resultados.filter(function(r){return r.error;}), guardados=resultados.length-fallos.length;
    if (!fallos.length) { msg.style.color="#20c997";msg.textContent="Configuración IA guardada.";return; }
    msg.style.color="#ff6b6b";
    msg.textContent=(guardados ? "Guardado parcial ("+guardados+" de 2). " : "No se guardó la configuración IA. ") +
      fallos.map(function(r){return r.nombre+": "+(r.error.message||"error");}).join(" · ");
  }).finally(function() {
    _guardandoConfiguracionGeminiAdmin = false;
    document.getElementById("btnGuardarConfiguracionGeminiAdmin").disabled = false;
  });
}
var estadoPushAdmin = null;
function pintarEstadoPushAdmin() {
  var boton = document.getElementById("btnPushAdmin");
  boton.disabled = estadoPushAdmin === null;
  boton.textContent = estadoPushAdmin ? "DESACTIVAR NOTIFICACIONES PUSH" : "HABILITAR NOTIFICACIONES PUSH";
  document.getElementById("estadoPushAdmin").textContent = estadoPushAdmin === null ? "Estado desconocido" : (estadoPushAdmin ? "ACTIVADAS" : "DESACTIVADAS");
}
function cargarConfiguracionPushAdmin() {
  var base = FB_ROOT + "/configuracionGlobal/", cache = "?t=" + Date.now();
  return Promise.all(["pushHabilitado", "fcmVapidKey", "pushEndpointUrl"].map(function(nombre) {
    return fbAdminJson(base + nombre + ".json" + cache);
  })).then(function(config) {
    estadoPushAdmin = config[0] === true;
    document.getElementById("fcmVapidKeyAdmin").value = typeof config[1] === "string" ? config[1] : "";
    document.getElementById("pushEndpointUrlAdmin").value = typeof config[2] === "string" ? config[2] : "";
    pintarEstadoPushAdmin();
    document.getElementById("msgPushAdmin").textContent = "Configuración cargada.";
  }).catch(function(err) {
    estadoPushAdmin = null;
    pintarEstadoPushAdmin();
    document.getElementById("msgPushAdmin").textContent = "No se pudo cargar la configuración Push: " + (err.message || "error");
  });
}
function alternarPushAdmin() {
  if (estadoPushAdmin === null) return;
  var siguiente = !estadoPushAdmin, boton = document.getElementById("btnPushAdmin");
  boton.disabled = true;
  return fbAdminJson(FB_ROOT + "/configuracionGlobal/pushHabilitado.json", {method:"PUT", body:JSON.stringify(siguiente)}).then(function() {
    estadoPushAdmin = siguiente;
    pintarEstadoPushAdmin();
    document.getElementById("msgPushAdmin").textContent = "Estado Push guardado.";
  }).catch(function(err) {
    estadoPushAdmin = null;
    pintarEstadoPushAdmin();
    document.getElementById("msgPushAdmin").textContent = "No se pudo cambiar el estado Push: " + (err.message || "error") + ". Vuelve a cargar la página.";
  });
}
function guardarConfiguracionPushAdmin() {
  var clave = document.getElementById("fcmVapidKeyAdmin").value.trim();
  var endpoint = document.getElementById("pushEndpointUrlAdmin").value.trim();
  var msg = document.getElementById("msgPushAdmin");
  if (clave.length > 512 || endpoint.length > 2048) {
    msg.textContent = "La configuración Push supera la longitud permitida."; return;
  }
  if (endpoint) {
    try {
      var url = new URL(endpoint);
      if (url.protocol !== "https:" || url.username || url.password) throw new Error("URL no válida");
    } catch (err) {
      msg.textContent = "El endpoint debe ser una URL HTTPS válida sin credenciales."; return;
    }
  }
  msg.textContent = "Guardando configuración Push...";
  return Promise.all([
    fbAdminJson(FB_ROOT + "/configuracionGlobal/fcmVapidKey.json", {method:"PUT", body:JSON.stringify(clave)}),
    fbAdminJson(FB_ROOT + "/configuracionGlobal/pushEndpointUrl.json", {method:"PUT", body:JSON.stringify(endpoint)})
  ]).then(function() {
    msg.textContent = "Configuración Push guardada.";
  }).catch(function(err) {
    msg.textContent = "No se pudo guardar toda la configuración Push; algún campo puede haberse guardado: " + (err.message || "error");
  });
}
function resumenBoteAdmin(codigos, ahora) {
  var centimos = 0, proxima = 0;
  Object.keys(codigos || {}).forEach(function(k) {
    var c = codigos[k];
    if (!c || c.activo !== true || c.caducidad == null || c.aporte_mensual == null) return;
    if (typeof c.caducidad !== "number" || !Number.isFinite(c.caducidad) ||
        typeof c.aporte_mensual !== "number" || !Number.isFinite(c.aporte_mensual) || c.aporte_mensual < 0) {
      throw new Error("Datos de suscripción no válidos en el código " + k + ".");
    }
    if (c.caducidad <= ahora || c.aporte_mensual === 0) return;
    centimos += Math.round(c.aporte_mensual * 100);
    if (!Number.isSafeInteger(centimos)) throw new Error("El total del bote supera el límite permitido.");
    if (!proxima || c.caducidad < proxima) proxima = c.caducidad;
  });
  return { bote_actual:centimos / 100, actualizado_en:ahora, proxima_caducidad:proxima, version_calculo:2 };
}
function guardarCalculoBoteAdmin(intentos) {
  var url = FB_BASE + "config_comunidad.json";
  return fbAdminFetch(url, { headers:{ "X-Firebase-ETag":"true" } }).then(function(res) {
      if (!res.ok) throw new Error("No se pudo leer la configuración (HTTP " + res.status + ").");
      var etag = res.headers.get("ETag");
      if (!etag) throw new Error("Firebase no devolvió la versión del bote.");
      return res.json().then(function(config) {
        return fbAdminJson(FB_BASE + "codigos_acceso.json?t=" + Date.now()).then(function(codigos) {
          var calculo = resumenBoteAdmin(codigos, ahoraSrv());
          var siguiente = Object.assign({ bote_objetivo:2500 }, config || {}, calculo);
          return fbAdminFetch(url, { method:"PUT", headers:{ "if-match":etag, "Content-Type":"application/json" }, body:JSON.stringify(siguiente) }).then(function(escritura) {
            if (escritura.status === 412 && intentos > 0) return guardarCalculoBoteAdmin(intentos - 1);
            if (!escritura.ok) throw new Error("No se pudo guardar el bote (HTTP " + escritura.status + ").");
            return siguiente;
          });
        });
      });
  });
}
function recalcularBoteComunitario() {
  var trabajo = colaBoteAdmin.then(function() {
    var msg = document.getElementById("estadoBoteAdmin");
    msg.style.color = "#0dcaf0"; msg.textContent = "Actualizando bote...";
    return guardarCalculoBoteAdmin(4).then(function(config) {
      clearTimeout(timerBoteAdmin);
      if (config.proxima_caducidad) {
        var espera = Math.min(2147483647, Math.max(1000, config.proxima_caducidad - ahoraSrv() + 1000));
        timerBoteAdmin = setTimeout(solicitarRecalculoBoteAdmin, espera);
      }
      return cargarBoteAdmin();
    });
  }).catch(function(err) {
    var msg = document.getElementById("estadoBoteAdmin");
    msg.style.color = "#ff6b6b";
    msg.textContent = "No se pudo actualizar el bote: " + (err.message || "error") + ". Pulsa ACTUALIZAR BOTE para reintentar.";
    throw err;
  });
  colaBoteAdmin = trabajo.catch(function(){});
  return trabajo;
}
function solicitarRecalculoBoteAdmin() {
  recalcularBoteComunitario().catch(function(){});
}
function codigoActualizadoAdmin() {
  cargarCodigosActivosAdmin();
  solicitarRecalculoBoteAdmin();
}
function cargarBoteAdmin() {
  var msg = document.getElementById("estadoBoteAdmin");
  return fbAdminJson(FB_BASE + "config_comunidad.json?t=" + Date.now()).then(function(config) {
    config = config || {};
    var actual = config.bote_actual == null ? 0 : Number(config.bote_actual);
    var objetivo = config.bote_objetivo == null ? 2500 : Number(config.bote_objetivo);
    if (!Number.isFinite(actual) || actual < 0 || !Number.isFinite(objetivo) || objetivo <= 0) throw new Error("Datos del bote no válidos.");
    var input = document.getElementById("objetivoBoteAdmin");
    if (document.activeElement !== input && !input.dataset.editado) input.value = objetivo;
    var atrasado = !config.actualizado_en || config.version_calculo !== 2 ||
      (Number(config.proxima_caducidad) > 0 && ahoraSrv() >= Number(config.proxima_caducidad));
    msg.style.color = atrasado ? "#ff6b6b" : "#20c997";
    msg.textContent = "Bote: " + actual.toLocaleString("es-ES") + " € / " + objetivo.toLocaleString("es-ES") + " €" + (config.actualizado_en ? " · actualizado: " + new Date(config.actualizado_en).toLocaleString("es-ES") : " · pendiente del primer cálculo") + (atrasado ? " · pendiente de actualizar" : "");
  }).catch(function(err) {
    msg.style.color = "#ff6b6b"; msg.textContent = "No se pudo leer el bote: " + (err.message || "error");
  });
}
function guardarBoteAdmin() {
  var input = document.getElementById("objetivoBoteAdmin"), objetivo = Number(input.value), msg = document.getElementById("estadoBoteAdmin");
  if (!input.value || !Number.isFinite(objetivo) || objetivo < 0.5 || objetivo > 10000000) {
    msg.style.color = "#ff6b6b"; msg.textContent = "Introduce un objetivo entre 0,50 € y 10.000.000 €."; return;
  }
  msg.style.color = "#0dcaf0"; msg.textContent = "Guardando objetivo...";
  fbAdminJson(FB_BASE + "config_comunidad/bote_objetivo.json", { method:"PUT", body:JSON.stringify(objetivo) }).then(function() {
    delete input.dataset.editado;
    cargarBoteAdmin();
  }).catch(function(err) { msg.style.color = "#ff6b6b"; msg.textContent = "No se pudo guardar el objetivo: " + (err.message || "error"); });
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
