var _antUltTxtTimers = {}, _antUltTxtTs = {}, _calibracionFeed = false;
var _camImgLastTs = { ant_1: 0, ant_2: 0, radar: 0, radar_a: 0, radar_b: 0 }, _camImgPollBusy = { ant_1: false, ant_2: false, radar: false, radar_a: false, radar_b: false };
var _puestosCamDir = ["ant_1", "ant_2", "radar", "radar_a", "radar_b"];
var _camaraSeleccionadaDir = "ant_1";
var _vistaActivaDir = "", _peticionesVistaDir = {}, _esImgVistaDir = null, _idImgVistaDir = "";
var _ultimoErrorCmdCamDir = "", _ultimoErrorCmdCamDirTs = 0;
var _dirAntenasObservadas = {};
function fetchFirebaseCamDir(url, opciones, tiempoMs) {
  if (typeof mxDirectorFirebaseFetch === "function") return mxDirectorFirebaseFetch(url, opciones, tiempoMs);
  return fetch(url, opciones);
}
function fetchFirebaseCamDirConReintento(url, opciones, tiempoMs, antesDeReintentar, sinAutenticacion) {
  function pedir() {
    if (sinAutenticacion) return mxFetchPublicoConTimeout(url, opciones, tiempoMs);
    return typeof mxDirectorFirebaseFetch === "function" ?
      mxDirectorFirebaseFetch(url, opciones, tiempoMs) : mxFetchConTimeout(url, opciones, tiempoMs);
  }
  return pedir().catch(function(err) {
    if (err && (err.name === "TimeoutError" || err.name === "TypeError")) {
      if (antesDeReintentar) antesDeReintentar(err);
      return pedir();
    }
    throw err;
  });
}
function antenaVideoEnVivo(a, aid) {
  return mxAntenaVideoEnVivo(_dirAntenasObservadas, aid, a);
}
document.getElementById("dualCamsSlot").innerHTML = _puestosCamDir.map(function(aid, ix) {
  var tit = { ant_1:"📡 ANTENA 1 (META)", ant_2:"📡 ANTENA 2 (REFUERZO)", radar:"🚀 RADAR ANTERIOR", radar_a:"📡 RADAR A", radar_b:"📡 RADAR B" }[aid], col = ix === 0 ? "#38d9a9" : "#3bc9db";
  var fields = [["rx", "TUNEL X", 30, 0, 100], ["ry", "TUNEL Y", 15, 0, 100], ["rw", "ANCHO W", 25, 0, 100], ["rh", "ALTO H", 65, 0, 100]];
  return '<div class="cam-card" id="camara_' + aid + '"' + (ix ? ' hidden' : '') + '>' +
    '<div style="display:flex;justify-content:space-between;align-items:center"><b style="color:' + col + ';font-size:12px">' + tit + '</b><button onclick="vibrar();calibrarUna(\'' + aid + '\')" style="background:' + col + ';color:#000;padding:5px 8px;font-size:10px">📍 CALIBRAR ' + (ix < 2 ? ix + 1 : tit) + '</button></div>' +
    '<div class="visor-dir"><img id="img_' + aid + '" alt="Sin señal"><div id="zonaMarco_' + aid + '" class="zona-marco-dir"><div id="zonaCaja_' + aid + '" class="zona-pista-dir"><span>🟩 ZONA DE PISTA</span></div></div><div id="trig_' + aid + '" class="trig-line"></div><div id="roi_' + aid + '" class="roi-tunnel"><span class="roi-lbl">TUNEL ROI</span></div><div id="tel_' + aid + '" class="tel-bar">Esperando antena...</div></div>' +
    '<div class="color-readout"><span id="colorDot_' + aid + '" class="color-dot"></span><b id="colorTxt_' + aid + '">ESPERANDO COLOR VIVO</b><span id="colorPct_' + aid + '"></span></div>' +
    '<details><summary>⚙️ Línea y túnel ROI</summary>' +
    '<div style="font-size:10px;color:#ff6b6b;display:flex;justify-content:space-between"><span>LINEA ROJA DISPARO:</span><b id="lblPos_' + aid + '">50%</b></div>' +
    '<div class="rng-row"><button class="btn-step" onclick="stepRoi(\'' + aid + '\',\'pos\',-1)">-</button><input id="pos_' + aid + '" type="range" min="10" max="90" value="50" oninput="previewRoi(\'' + aid + '\')" onchange="enviarRoiAnt(\'' + aid + '\')"><button class="btn-step" onclick="stepRoi(\'' + aid + '\',\'pos\',1)">+</button></div>' +
    '<div class="grid2">' + fields.map(function(f) {
      return '<div><div style="font-size:9px;color:#0dcaf0;display:flex;justify-content:space-between"><span>' + f[1] + ':</span><b id="lbl' + f[0][0].toUpperCase() + f[0].slice(1) + '_' + aid + '">' + f[2] + '%</b></div>' +
        '<div class="rng-row"><button class="btn-step" onclick="stepRoi(\'' + aid + '\',\'' + f[0] + '\',-1)">-</button><input id="' + f[0] + '_' + aid + '" type="range" min="' + f[3] + '" max="' + f[4] + '" value="' + f[2] + '" oninput="previewRoi(\'' + aid + '\')" onchange="enviarRoiAnt(\'' + aid + '\')"><button class="btn-step" onclick="stepRoi(\'' + aid + '\',\'' + f[0] + '\',1)">+</button></div></div>';
    }).join("") + '</div>' +
    '<div class="grid3"><button onclick="vibrar();presetTunel(\'' + aid + '\',\'IZQ\')" style="background:#262626;color:#0dcaf0;padding:6px;font-size:9px">⬅️ TRAS IZQ</button><button onclick="vibrar();presetTunel(\'' + aid + '\',\'CEN\')" style="background:#262626;color:#ffc107;padding:6px;font-size:9px">🎯 CENTRO</button><button onclick="vibrar();presetTunel(\'' + aid + '\',\'DER\')" style="background:#262626;color:#0dcaf0;padding:6px;font-size:9px">TRAS DER ➡️</button></div></details></div>';
}).join("");

function seleccionarCamaraDir(aid) {
  if (_puestosCamDir.indexOf(aid) < 0) return;
  _camaraSeleccionadaDir = aid;
  _puestosCamDir.forEach(function(id) {
    document.getElementById("camara_" + id).hidden = id !== aid;
    document.getElementById("seleccion_" + id).setAttribute("aria-pressed", String(id === aid));
  });
  ajustarMarcoZonaDir(aid);
  if (_panelDireccion === "antenas") solicitarVistaCamaraDir(aid);
}
function solicitarVistaCamaraDir(aid) {
  var conectada = !!(aid && (rootCache.antenas || {})[aid] && mxAntenaReciente(_dirAntenasObservadas, aid));
  var anterior = _vistaActivaDir;
  var siguiente = conectada ? aid : "";
  if (anterior !== siguiente) {
    if (anterior && mxAntenaReciente(_dirAntenasObservadas, anterior)) enviarVistaCamaraDir(anterior, false);
    _vistaActivaDir = siguiente;
    cerrarVistaCamaraDir();
  }
  if (!siguiente) {
    if (aid) document.getElementById("tel_" + aid).textContent = "Desconectada";
    return;
  }
  if (!_esImgVistaDir && !(_peticionesVistaDir[siguiente] && _peticionesVistaDir[siguiente].liberando)) {
    _idImgVistaDir = siguiente;
    _esImgVistaDir = bindCamImg(siguiente);
  }
  enviarVistaCamaraDir(siguiente, true);
}
function cerrarVistaCamaraDir() {
  if (_esImgVistaDir) _esImgVistaDir.close();
  _esImgVistaDir = null; _idImgVistaDir = "";
}
function enviarVistaCamaraDir(aid, activa) {
  var estado = _peticionesVistaDir[aid] || (_peticionesVistaDir[aid] = { ocupada:false, pendiente:null, liberando:false });
  estado.pendiente = { activo:activa, ts:ahoraSrv() };
  if (estado.ocupada) return;
  function enviar() {
    if (!estado.pendiente) { estado.ocupada = false; return; }
    var solicitud = estado.pendiente; estado.pendiente = null; estado.ocupada = true;
    solicitud.ts = ahoraSrv();
    var opciones = { method:"PUT", headers:{"Content-Type":"application/json"}, body:JSON.stringify(solicitud) };
    var usarTransportePublico = !rootCache.radioControl || rootCache.radioControl.permitir !== false;
    fetchCmdCamDir(FB + "/sala/previewAntenas/" + aid + ".json?print=silent", opciones, "Solicitar vista de cámara", function() {
      solicitud.ts = ahoraSrv();
      opciones.body = JSON.stringify(solicitud);
      if (_idImgVistaDir === aid) {
        estado.liberando = true;
        cerrarVistaCamaraDir();
      }
    }, usarTransportePublico).then(function() {
      if (solicitud.activo && _panelDireccion === "antenas" && _vistaActivaDir === aid &&
          _camaraSeleccionadaDir === aid && !estado.pendiente && !_esImgVistaDir) {
        _idImgVistaDir = aid;
        _esImgVistaDir = bindCamImg(aid);
      }
      if (_ultimoErrorCmdCamDir.indexOf("Solicitar vista de cámara:") === 0) {
        var mensaje = "❌ " + _ultimoErrorCmdCamDir;
        ["lblEstadoGlobDir", "estadoCamDir"].forEach(function(id) {
          var el = document.getElementById(id);
          if (el && el.textContent === mensaje) el.textContent = "";
        });
        _ultimoErrorCmdCamDir = ""; _ultimoErrorCmdCamDirTs = 0;
      }
    }).catch(function(err) {
      console.error("No se pudo actualizar la vista de " + aid + ":", err);
    }).finally(function() { estado.liberando = false; enviar(); });
  }
  enviar();
}
var _zonaPistaDir = { top:0, bottom:100, left:0, right:100 };
var _feedZonaDir = null, _zonaDirPendiente = null, _zonaDirGuardando = false, _zonaDirTimer = null, _zonaDirErrorLocal = "";
function ajustarMarcoZonaDir(aid) {
  var img = document.getElementById("img_" + aid), marco = document.getElementById("zonaMarco_" + aid);
  var ancho = img.clientWidth, alto = img.clientHeight;
  if (img.naturalWidth && img.naturalHeight && ancho && alto) {
    var escala = Math.min(ancho / img.naturalWidth, alto / img.naturalHeight);
    var w = img.naturalWidth * escala, h = img.naturalHeight * escala;
    marco.style.left = ((ancho - w) / 2) + "px"; marco.style.top = ((alto - h) / 2) + "px";
    marco.style.width = w + "px"; marco.style.height = h + "px";
  } else {
    marco.style.left = "0"; marco.style.top = "0"; marco.style.width = "100%"; marco.style.height = "100%";
  }
}
function pintarZonaPistaDir() {
  var z = _zonaPistaDir;
  _puestosCamDir.forEach(function(aid) {
    var caja = document.getElementById("zonaCaja_" + aid);
    caja.style.left = z.left + "%"; caja.style.top = z.top + "%";
    caja.style.width = (z.right - z.left) + "%"; caja.style.height = (z.bottom - z.top) + "%";
    ajustarMarcoZonaDir(aid);
  });
  ["Top", "Bottom", "Left", "Right"].forEach(function(nombre) {
    var clave = nombre.toLowerCase();
    document.getElementById("zona" + nombre).value = z[clave];
    document.getElementById("zona" + nombre + "Valor").textContent = z[clave] + "%";
  });
  document.getElementById("zonaTop").max = z.bottom - 1;
  document.getElementById("zonaBottom").min = z.top + 1;
  document.getElementById("zonaLeft").max = z.right - 1;
  document.getElementById("zonaRight").min = z.left + 1;
  var horizontal = (rootCache.sala || {}).orientacion === "H";
  var fuera = ["ant_1", "ant_2"].some(function(aid) {
    var linea = Number(document.getElementById("pos_" + aid).value);
    return horizontal ? linea < z.top || linea > z.bottom : linea < z.left || linea > z.right;
  });
  var ancho = Math.floor(z.right * 192 / 100) - Math.ceil(z.left * 192 / 100);
  var alto = Math.floor(z.bottom * 108 / 100) - Math.ceil(z.top * 108 / 100);
  document.getElementById("zonaAvisoDir").textContent = !ancho || !alto ?
    "Zona demasiado pequeña para el análisis; amplíala." :
    (fuera ? "Una línea de meta queda fuera de la zona; amplíala para detectar los pasos." : "");
}
function estadoZonaDir(texto, error) {
  if (!error && _zonaDirErrorLocal) { texto += " No se pudo guardar la copia local: " + _zonaDirErrorLocal; error = true; }
  var el = document.getElementById("zonaEstadoDir");
  el.textContent = texto; el.style.color = error ? "#ff6b6b" : "#20c997";
  document.getElementById("zonaReintentarDir").hidden = !error || !_zonaDirPendiente;
}
function aplicarZonaServidorDir(zona) {
  if (!mxZonaPista.validar(zona)) throw new Error("Zona de pista recibida no válida.");
  _zonaPistaDir = mxZonaPista.copiar(zona); pintarZonaPistaDir();
  try { mxZonaPista.guardar(circId, zona); _zonaDirErrorLocal = ""; }
  catch (err) { _zonaDirErrorLocal = err.message; console.error("No se pudo guardar la zona de pista local:", err); }
}
function guardarZonaPistaDir(soloSiVacia) {
  if (_zonaDirTimer) { clearTimeout(_zonaDirTimer); _zonaDirTimer = null; }
  if (_zonaDirGuardando || !_zonaDirPendiente) return;
  var zona = _zonaDirPendiente; _zonaDirPendiente = null; _zonaDirGuardando = true;
  estadoZonaDir("Sincronizando zona de pista...", false);
  var controlador = soloSiVacia && typeof AbortController !== "undefined" ? new AbortController() : null;
  var timeout = controlador ? setTimeout(function() { controlador.abort(); }, 7000) : null;
  var escritura = soloSiVacia ?
    mxTransaccionFirebase(mxZonaPista.url(circId), function(actual) { return actual === null ? zona : undefined; }, 0, controlador ? controlador.signal : undefined) :
    mxFetchPublicoConTimeout(mxZonaPista.url(circId), { method:"PUT", headers:{"Content-Type":"application/json"}, body:JSON.stringify(zona) }, 7000)
      .then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); });
  escritura
    .then(function(creada) {
      if (!soloSiVacia || creada !== false || _zonaDirPendiente) return;
      return mxFetchPublicoConTimeout(mxZonaPista.url(circId), { cache:"no-store" }, 7000)
        .then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function(actual) { if (!_zonaDirPendiente) aplicarZonaServidorDir(actual); });
    })
    .then(function() {
      _zonaDirGuardando = false;
      if (_zonaDirPendiente) guardarZonaPistaDir();
      else estadoZonaDir("Zona sincronizada. Calibra las cámaras con la pista vacía.", false);
    }).catch(function(err) {
      _zonaDirGuardando = false;
      if (!_zonaDirPendiente) _zonaDirPendiente = zona;
      console.error("No se pudo sincronizar la zona de pista:", err);
      estadoZonaDir("No se pudo sincronizar la zona; las antenas pueden usar otro recorte. " + err.message, true);
    }).finally(function() { if (timeout) clearTimeout(timeout); });
}
function prepararZonaPistaDir() {
  try { _zonaPistaDir = mxZonaPista.leer(circId); }
  catch (err) { console.error("No se pudo leer la zona de pista:", err); _zonaDirErrorLocal = err.message; estadoZonaDir("No se pudo leer la zona guardada: " + err.message, true); }
  pintarZonaPistaDir();
  ["Top", "Bottom", "Left", "Right"].forEach(function(nombre) {
    var control = document.getElementById("zona" + nombre), clave = nombre.toLowerCase();
    control.addEventListener("input", function() {
      var valor = Number(control.value);
      if (!Number.isInteger(valor) || valor === _zonaPistaDir[clave]) return;
      _zonaPistaDir[clave] = valor;
      pintarZonaPistaDir();
      try { mxZonaPista.guardar(circId, _zonaPistaDir); _zonaDirErrorLocal = ""; }
      catch (err) { _zonaDirErrorLocal = err.message; console.error("No se pudo guardar la zona de pista local:", err); estadoZonaDir("No se pudo guardar la zona en este dispositivo: " + err.message, true); }
      _zonaDirPendiente = mxZonaPista.copiar(_zonaPistaDir);
      if (_zonaDirTimer) clearTimeout(_zonaDirTimer);
      _zonaDirTimer = setTimeout(guardarZonaPistaDir, 250);
    });
  });
  _puestosCamDir.forEach(function(aid) {
    var img = document.getElementById("img_" + aid);
    img.addEventListener("load", function() { ajustarMarcoZonaDir(aid); });
    img.addEventListener("error", function() { ajustarMarcoZonaDir(aid); });
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(function() { ajustarMarcoZonaDir(aid); }).observe(img);
  });
  window.addEventListener("resize", function() { _puestosCamDir.forEach(ajustarMarcoZonaDir); });
}
function conectarZonaPistaDir() {
  if (_feedZonaDir) return;
  _feedZonaDir = mxZonaPista.observar(circId, function(zona) {
    if (_zonaDirGuardando || _zonaDirPendiente) return;
    if (!zona) {
      _zonaDirPendiente = mxZonaPista.copiar(_zonaPistaDir);
      guardarZonaPistaDir(true);
      return;
    }
    aplicarZonaServidorDir(zona);
    estadoZonaDir("Zona sincronizada.", false);
  }, function(err) {
    console.error("No se pudo recibir la zona de pista:", err);
    estadoZonaDir("No se pudo recibir la zona de pista: " + err.message, true);
  });
}

function aplicarLockSlidersUI() {
  var lab = document.getElementById("labCamaras"), b = document.getElementById("btnLockSliders");
  lab.classList.toggle("sliders-locked", _slidersLocked);
  b.textContent = _slidersLocked ? "🔒 CONTROLES BLOQUEADOS" : "🔓 EDITANDO CONTROLES";
  b.style.background = _slidersLocked ? "linear-gradient(180deg,#ffe066,#f59f00)" : "linear-gradient(180deg,#4be5b6,#12b886)";
  var rngs = lab.querySelectorAll("input[type=range]:not(.zona-control),select#selAntiViento");
  for (var i = 0; i < rngs.length; i++) rngs[i].disabled = _slidersLocked;
}
function toggleLockSliders() { _slidersLocked = !_slidersLocked; aplicarLockSlidersUI(); }
function stepSlider(id, d, cb, lblId, suf) {
  if (_slidersLocked) return; vibrar(12);
  var el = document.getElementById(id), nv = Math.max(Number(el.min || 0), Math.min(Number(el.max || 100), Number(el.value) + d));
  el.value = nv; if (lblId) document.getElementById(lblId).textContent = nv + (suf || ""); if (cb) cb();
}
function stepRoi(aid, campo, d) {
  if (_slidersLocked) return; vibrar(12);
  var el = document.getElementById(campo + "_" + aid);
  el.value = Math.max(Number(el.min || 0), Math.min(Number(el.max || 100), Number(el.value) + d));
  previewRoi(aid); enviarRoiAnt(aid);
}

function valorRoi(aid, campo, defecto) {
  var valor = Number(document.getElementById(campo + "_" + aid).value);
  return Number.isFinite(valor) ? valor : defecto;
}
function previewRoi(aid) {
  var ori = (rootCache.sala && rootCache.sala.orientacion) || "V";
  var pos = valorRoi(aid, "pos", 50), rx = valorRoi(aid, "rx", 30), ry = valorRoi(aid, "ry", 15), rw = valorRoi(aid, "rw", 25), rh = valorRoi(aid, "rh", 65);
  document.getElementById("lblPos_" + aid).textContent = pos + "%"; document.getElementById("lblRx_" + aid).textContent = rx + "%"; document.getElementById("lblRy_" + aid).textContent = ry + "%"; document.getElementById("lblRw_" + aid).textContent = rw + "%"; document.getElementById("lblRh_" + aid).textContent = rh + "%";
  var tr = document.getElementById("trig_" + aid);
  if (ori === "H") { tr.style.left = "0"; tr.style.right = "0"; tr.style.width = "100%"; tr.style.height = "4px"; tr.style.top = pos + "%"; tr.style.bottom = "auto"; }
  else { tr.style.top = "0"; tr.style.bottom = "0"; tr.style.height = "100%"; tr.style.width = "4px"; tr.style.left = pos + "%"; tr.style.right = "auto"; }
  var bx = document.getElementById("roi_" + aid); bx.style.left = rx + "%"; bx.style.top = ry + "%"; bx.style.width = rw + "%"; bx.style.height = rh + "%";
  pintarZonaPistaDir();
}
function presetTunel(aid, lado) {
  var pos = valorRoi(aid, "pos", 50), ori = (rootCache.sala && rootCache.sala.orientacion) || "V", rx = 30, ry = 15, rw = 26, rh = 68;
  if (ori === "V") { rx = lado === "IZQ" ? Math.max(0, pos - rw - 4) : (lado === "DER" ? Math.min(100 - rw, pos + 4) : Math.max(0, Math.min(100 - rw, Math.round(pos - rw / 2)))); }
  else { rx = 16; rw = 68; rh = 26; ry = lado === "IZQ" ? Math.max(0, pos - rh - 4) : (lado === "DER" ? Math.min(100 - rh, pos + 4) : Math.max(0, Math.min(100 - rh, Math.round(pos - rh / 2)))); }
  document.getElementById("rx_" + aid).value = rx; document.getElementById("ry_" + aid).value = ry; document.getElementById("rw_" + aid).value = rw; document.getElementById("rh_" + aid).value = rh;
  previewRoi(aid); enviarRoiAnt(aid);
}
function leerRoiObj(aid) { return { posX: valorRoi(aid, "pos", 50), x: valorRoi(aid, "rx", 30), y: valorRoi(aid, "ry", 15), w: valorRoi(aid, "rw", 25), h: valorRoi(aid, "rh", 65) }; }
function enviarRoiAnt(aid) {
  var roi = leerRoiObj(aid);
  fetchCmdCamDir(FB + "/sala/roi/" + aid + ".json", { method: "PUT", body: JSON.stringify(roi) }, "Guardar ROI").catch(function(){});
}
function mostrarErrorCmdCamDir(accion, err) {
  var msg = accion + ": " + ((err && err.message) || "sin conexión con Firebase");
  var ahora = Date.now();
  if (msg === _ultimoErrorCmdCamDir && ahora - _ultimoErrorCmdCamDirTs < 5000) return;
  _ultimoErrorCmdCamDir = msg; _ultimoErrorCmdCamDirTs = ahora;
  var estado = document.getElementById("lblEstadoGlobDir");
  if (estado) estado.textContent = "❌ " + msg;
  var estadoCam = document.getElementById("estadoCamDir");
  if (estadoCam) estadoCam.textContent = "❌ " + msg;
}
function fetchCmdCamDir(url, opciones, accion, antesDeReintentar, sinAutenticacion) {
  return fetchFirebaseCamDirConReintento(url, opciones, 7000, antesDeReintentar, sinAutenticacion).then(function(resp) {
    if (!resp.ok) return resp.text().then(function(texto) {
      var detalle = texto || "";
      try {
        var datos = JSON.parse(texto);
        if (datos && datos.error) detalle = datos.error;
      } catch (e) {}
      detalle = String(detalle).slice(0, 180);
      throw new Error("HTTP " + resp.status + (detalle ? ": " + detalle : ""));
    }, function() {
      throw new Error("HTTP " + resp.status);
    });
    return resp;
  }).catch(function(err) {
    mostrarErrorCmdCamDir(accion, err);
    throw err;
  });
}
function calibrarUna(aid) {
  var a = (rootCache.antenas || {})[aid];
  if (!a || !mxAntenaReciente(_dirAntenasObservadas, aid)) {
    document.getElementById("estadoCamDir").textContent = "Antena desconectada; conecta la cámara antes de calibrar.";
    return;
  }
  if (!a.camOk || !Number(a.videoWidth) || !Number(a.videoHeight)) {
    document.getElementById("estadoCamDir").textContent = "Antena conectada, pero la cámara no transmite fotogramas. Revisa el teléfono.";
    return;
  }
  prepararRelojCalibracionDir().then(function() {
    return fetchCmdCamDir(FB + "/sala/comandosAntena/" + aid + ".json", { method: "PUT", body: JSON.stringify({ ts: ahoraSrv(), antId: aid, calibrar: true, roi: leerRoiObj(aid) }) }, "Calibrar antena");
  })
  .then(function() {
    document.getElementById("estadoCamDir").textContent = "Orden enviada a " + aid + "; comprueba la confirmación de la antena.";
  }).catch(function(err){ mostrarErrorCmdCamDir("Calibrar antena",err); });
}
function prepararRelojCalibracionDir() {
  return mxMonitor.prepararReloj(FB).then(function(res) {
    if (!res.cambiado) throw new Error("No se pudo preparar el cronómetro.");
    rootCache.sala = res.sala;
    actualizarRelojMonitorDir();
  });
}
var _calibracionRapidaDir = null;
function calibrarDirectoDir() {
  if (_calibracionRapidaDir) return;
  var estado = document.getElementById("estadoAccionesDirectasDir"), antenas = rootCache.antenas || {};
  var ids = Object.keys(antenas).filter(function(id) { return antenas[id] && mxAntenaReciente(_dirAntenasObservadas, id); });
  if (!ids.length) { estado.textContent = "⚠️ No hay antenas conectadas para calibrar."; return; }
  var operacion = { puestos:{}, timer:null, preparando:true }, boton = document.getElementById("btnCalibrarDirectoDir");
  _calibracionRapidaDir = operacion; boton.disabled = true;
  estado.textContent = "⏳ Preparando cronómetro y cámaras. Mantén la pista vacía.";
  prepararRelojCalibracionDir().then(function() {
    ids.forEach(function(id) {
      var anterior = (rootCache.sala.comandosAntena || {})[id];
      operacion.puestos[id] = { ts:Math.max(ahoraSrv(), Number(anterior && anterior.ts || 0) + 1),
        ordenId:"cal_" + Date.now() + "_" + Math.random().toString(36).slice(2, 10),
        enviado:false, vioCal:false, confirmado:false, error:"" };
    });
    operacion.preparando = false;
    operacion.timer = setTimeout(function() {
      if (_calibracionRapidaDir === operacion) actualizarCalibracionRapidaDir(true);
    }, 15000);
    ids.forEach(function(id) {
      var puesto = operacion.puestos[id], antena = antenas[id];
      if (!antenaVideoEnVivo(antena, id)) {
        puesto.error = "cámara sin fotogramas recientes";
        actualizarCalibracionRapidaDir();
        return;
      }
      fetchCmdCamDir(FB + "/sala/comandosAntena/" + encodeURIComponent(id) + ".json", {
        method:"PUT", body:JSON.stringify({ ts:puesto.ts, antId:id, calibrar:true, ordenId:puesto.ordenId })
      }, "Calibrar " + id).then(function() {
        puesto.enviado = true;
        if (_calibracionRapidaDir === operacion) actualizarCalibracionRapidaDir();
      }).catch(function(err) {
        puesto.error = err.message || "error de conexión";
        if (_calibracionRapidaDir === operacion) actualizarCalibracionRapidaDir();
      });
    });
  }).catch(function(err) {
    if (_calibracionRapidaDir !== operacion) return;
    _calibracionRapidaDir = null; boton.disabled = false;
    estado.textContent = "❌ No se pudo preparar la calibración: " + err.message;
    errorMonitorDir(err);
  });
}
function actualizarCalibracionRapidaDir(agotado) {
  var operacion = _calibracionRapidaDir;
  if (!operacion || operacion.preparando) return;
  var antenas = rootCache.antenas || {}, pendientes = [], errores = [];
  Object.keys(operacion.puestos).forEach(function(id) {
    var puesto = operacion.puestos[id], antena = antenas[id];
    if (antena) {
      if (puesto.enviado && antena.calibrada === false && Number(antena.ts) >= puesto.ts) puesto.vioCal = true;
      if (antenaVideoEnVivo(antena, id) && antena.calibrada === true && (antena.calibracionOrden === puesto.ordenId ||
          (antena.calibracionOrden === undefined && puesto.vioCal && Number(antena.ts) >= puesto.ts))) puesto.confirmado = true;
    }
    if (puesto.error) errores.push(id + ": " + puesto.error);
    else if (!puesto.enviado || !puesto.confirmado) pendientes.push(id);
  });
  var estado = document.getElementById("estadoAccionesDirectasDir");
  if (pendientes.length && !agotado) {
    estado.textContent = "⏳ Calibrando: " + pendientes.join(", ") + (errores.length ? " · Error: " + errores.join("; ") : "");
    return;
  }
  clearTimeout(operacion.timer); _calibracionRapidaDir = null;
  document.getElementById("btnCalibrarDirectoDir").disabled = false;
  if (errores.length || pendientes.length) {
    estado.textContent = "⚠️ " + (errores.length ? "Error: " + errores.join("; ") + ". " : "") +
      (pendientes.length ? "Sin confirmación de calibración: " + pendientes.join(", ") + ". Recarga las antenas y comprueba su cámara y conexión." : "");
  } else estado.textContent = "✅ Cámaras calibradas: " + Object.keys(operacion.puestos).join(", ");
}
function calibrarAmbas10s() {
  desbloquearAudioD(false); if (_tCalAmbas) return;
  var camarasActivas = Object.keys(rootCache.antenas || {}).filter(function(aid) {
    var a = rootCache.antenas[aid];
    return (aid === "ant_1" || aid === "ant_2") && a && antenaVideoEnVivo(a, aid);
  });
  if (camarasActivas.indexOf("ant_1") < 0) {
    alert("Conecta la cámara Meta y comprueba que transmite fotogramas antes de calibrar. La cámara de refuerzo es opcional.");
    return;
  }
  _tCalAmbas = true;
  prepararRelojCalibracionDir().then(function() {
  var s = 10;
  hablarYAntenas("Retiren las motos de meta, calibrando en diez segundos", false);
  _tCalAmbas = setInterval(function() {
    if (s <= 5 && s >= 1) hablarYAntenas(String(s), false);
    if (s <= 0) {
      clearInterval(_tCalAmbas); _tCalAmbas = null;
      Promise.all(camarasActivas.map(function(aid, ix) {
        return new Promise(function(resolve, reject) {
          setTimeout(function() {
            fetchCmdCamDir(FB + "/sala/comandosAntena/" + aid + ".json", { method: "PUT", body: JSON.stringify({ ts: ahoraSrv(), antId: aid, calibrar: true, roi: leerRoiObj(aid) }) }, "Calibrar antena")
              .then(resolve).catch(reject);
          }, ix * 600);
        });
      })).then(function() {
        hablarYAntenas("Orden de calibracion enviada a las camaras conectadas", true);
      }).catch(function(){});
    }
    s--;
  }, 1000);
  }).catch(function(err) {
    _tCalAmbas = null;
    mostrarErrorCmdCamDir("Preparar calibración",err);
    alert("No se pudo preparar la calibración: " + err.message);
  });
}
function setAutoCurvaDir(activo) {
  fetchCmdCamDir(FB + "/sala.json", { method:"PATCH", body:JSON.stringify({ autoCurva:activo }) }, "Guardar modo auto-adaptable")
    .catch(function() { document.getElementById("autoCurvaDir").checked = (rootCache.sala || {}).autoCurva !== false; });
}
function toggleTestAntenas() {
  var activar = !testOn;
  var estadoSala = (rootCache.sala && rootCache.sala.estado) || "ESPERA";
  if (activar && estadoSala !== "ESPERA") {
    var status = document.getElementById("lblEstadoGlobDir");
    if (status) status.textContent = "⚠️ Test Vivo solo puede iniciarse con la sala en ESPERA.";
    return;
  }
  fetchCmdCamDir(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ estado: activar ? "TEST" : "ESPERA", verVivo: activar, dirTs: ahoraSrv(), dirSession: dirSessionId }) }, activar ? "Iniciar test de vídeo" : "Detener test de vídeo")
    .then(function() {
      testOn = activar;
      _calibracionFeed = false;
      var b = document.getElementById("btnToggleTest");
      b.textContent = testOn ? "🛑 DETENER TEST" : "🎥 TEST VIVO"; b.style.background = testOn ? "#dc3545" : "linear-gradient(180deg,#845ef7,#5f3dc4)";
    }).catch(function(){});
}
function setModoAnt(m) {
  fetchCmdCamDir(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ modoDet: m, dirTs: ahoraSrv(), dirSession: dirSessionId }) }, "Cambiar método de captura")
    .then(function() {
      if (!rootCache.sala) rootCache.sala = {};
      rootCache.sala.modoDet = m;
      pintarDirUI();
    }).catch(function(){});
}
function setModoColorDir(modo) {
  if (modo !== "CLASICO" && modo !== "ESTRICTO") return;
  var selector = document.getElementById("selModoColorDir");
  fetchCmdCamDir(FB + "/sala.json", {
    method:"PATCH",
    body:JSON.stringify({ modoColor:modo, dirTs:ahoraSrv(), dirSession:dirSessionId })
  }, "Cambiar modo de color").then(function() {
    if (!rootCache.sala) rootCache.sala = {};
    rootCache.sala.modoColor = modo;
    if (selector) selector.value = modo;
  }).catch(function() {
    if (selector) selector.value = (rootCache.sala || {}).modoColor === "ESTRICTO" ? "ESTRICTO" : "CLASICO";
  });
}
function setOrientacion(o) { fetchCmdCamDir(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ orientacion: o, dirTs: ahoraSrv(), dirSession: dirSessionId }) }, "Guardar orientación").catch(function(){}); _puestosCamDir.forEach(previewRoi); }
function setNColores(n) {
  fetchCmdCamDir(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ nColores: n, dirTs: ahoraSrv(), dirSession: dirSessionId }) }, "Cambiar número de colores")
    .then(function() {
      if (!rootCache.sala) rootCache.sala = {};
      rootCache.sala.nColores = n;
      pintarDirUI();
    }).catch(function(){});
}
function guardarMaxLapDir() {
  var el = document.getElementById("maxLapSec"), valor = Number(el.value);
  if (!el.value.trim() || !Number.isFinite(valor) || valor < 0) { alert("Introduce un tiempo válido en segundos: 0 desactiva el límite."); return; }
  fetchCmdCamDir(FB + "/sala/maxLapSec.json", { method:"PUT", body:JSON.stringify(valor) }, "Guardar tiempo máximo de vuelta")
    .then(function() { if (!rootCache.sala) rootCache.sala = {}; rootCache.sala.maxLapSec = valor; })
    .catch(function(){});
}

var temporizadorMinLapDir = null, guardandoMinLapDir = 0, aplicandoMinLapDir = false;
function programarMinLapDir() {
  clearTimeout(temporizadorMinLapDir);
  var el = document.getElementById("selMinLap"), estado = document.getElementById("estadoMinLapDir");
  if (!mxMinLapValido(el.value)) { estado.textContent = "Introduce un número entero entre 1 y 300 segundos."; return; }
  estado.textContent = "Pendiente de guardar...";
  temporizadorMinLapDir = setTimeout(guardarMinLapDir, 800);
}
function guardarMinLapDir() {
  clearTimeout(temporizadorMinLapDir);
  var el = document.getElementById("selMinLap"), estado = document.getElementById("estadoMinLapDir"), valor = el.value;
  if (!mxMinLapValido(valor)) { estado.textContent = "Introduce un número entero entre 1 y 300 segundos."; return; }
  guardandoMinLapDir++;
  estado.textContent = "Guardando anti-rebote...";
  mxGuardarMinLap(circId, FB, valor).then(function() {
    if (!rootCache.sala) rootCache.sala = {};
    rootCache.sala.minLapSec = rootCache.sala.minLapConfiguradoSec = Number(valor);
    if (el.value === valor) estado.textContent = "Guardado en este dispositivo y en el circuito.";
  }).catch(function(err) {
    console.error("No se pudo guardar el anti-rebote:", err);
    estado.textContent = "No se pudo guardar en el circuito: " + err.message + ". Revisa la conexión y vuelve a editar el valor.";
  }).finally(function() { guardandoMinLapDir--; });
}
function sincronizarMinLapDir(s) {
  var el = document.getElementById("selMinLap"), estado = document.getElementById("estadoMinLapDir");
  if (!el || document.activeElement === el || guardandoMinLapDir) return;
  var configurado = mxMinLapValido(s.minLapConfiguradoSec) ? Number(s.minLapConfiguradoSec) :
    (mxMinLapValido(s.minLapSec) ? Number(s.minLapSec) : mxMinLapLocal(circId));
  var enCurso = (s.monitor && s.monitor.estado === "ACTIVO") || (s.estado && s.estado !== "ESPERA" && s.estado !== "FINISHED");
  el.value = String(enCurso && mxMinLapValido(s.minLapSec) ? Number(s.minLapSec) : configurado);
  if (enCurso && mxMinLapValido(s.minLapSec) && Number(s.minLapSec) !== configurado) estado.textContent = "El ajuste del circuito (" + configurado + " s) se aplicará al terminar la sesión.";
  if (mxMinLapValido(s.minLapConfiguradoSec) || mxMinLapValido(s.minLapSec)) {
    try { if (localStorage.getItem("mxp_minlap_" + circId) !== String(configurado)) localStorage.setItem("mxp_minlap_" + circId, String(configurado)); }
    catch (err) { console.error("No se pudo guardar el anti-rebote local:", err); estado.textContent = "No se pudo guardar el ajuste en este dispositivo: " + err.message; }
  }
  if (mxMinLapValido(s.minLapConfiguradoSec) && Number(s.minLapSec) !== configurado &&
      !enCurso && !aplicandoMinLapDir) {
    aplicandoMinLapDir = true;
    fetchFirebaseCamDir(FB + "/sala.json", { headers:{ "X-Firebase-ETag":"true" }, cache:"no-store" }, 7000)
      .then(function(r) {
        if (!r.ok) throw new Error("Firebase HTTP " + r.status);
        var etag = r.headers.get("ETag");
        if (!etag) throw new Error("Firebase no devolvió la versión de la sala");
        return r.json().then(function(actual) {
          if (!actual || (actual.monitor && actual.monitor.estado === "ACTIVO") || (actual.estado && actual.estado !== "ESPERA" && actual.estado !== "FINISHED") ||
              !mxMinLapValido(actual.minLapConfiguradoSec) || Number(actual.minLapSec) === Number(actual.minLapConfiguradoSec)) return;
          actual.minLapSec = Number(actual.minLapConfiguradoSec);
          return fetchFirebaseCamDir(FB + "/sala.json", { method:"PUT", headers:{ "If-Match":etag }, body:JSON.stringify(actual) }, 7000).then(function(res) {
            if (res.status === 412) return;
            if (!res.ok) throw new Error("Firebase HTTP " + res.status);
          });
        });
      })
      .catch(function(err){ console.error("No se pudo aplicar el anti-rebote:", err); estado.textContent = "No se pudo aplicar el anti-rebote guardado: " + err.message; })
      .finally(function(){ aplicandoMinLapDir = false; });
  }
}

var _cfgDirTimer = null;
function programarCfgDir() {
  clearTimeout(_cfgDirTimer);
  _cfgDirTimer = setTimeout(function(){ _cfgDirTimer = null; cfgDir(); }, 180);
}
function cfgDir() {
  if (_cfgDirTimer) { clearTimeout(_cfgDirTimer); _cfgDirTimer = null; }
  var monitor = rootCache.sala && rootCache.sala.monitor;
  var bloqueado = monitor && monitor.estado === "ACTIVO";
  var juego = document.getElementById("selJuego"), dur = document.getElementById("selDur");
  if (bloqueado) { juego.value = monitor.modo; dur.value = String(monitor.duracionMin); }
  var btnEntreno = document.getElementById("btnIniciarEntrenamiento");
  if (btnEntreno) btnEntreno.style.display = juego.value === "ENTRENAMIENTO" && !bloqueado ? "block" : "none";
  fetchFirebaseCamDir(FB + "/sala.json", {
    method: "PATCH",
    body: JSON.stringify({
      modoJuego: bloqueado ? monitor.modo : juego.value, duracionMin: bloqueado ? Number(monitor.duracionMin) || 0 : Number(dur.value) || 0,
      sensPct: Number(document.getElementById("rngSens").value) || 7,
      colorPct: Number(document.getElementById("rngColorPct").value) || 25, pxDiff: Number(document.getElementById("rngPxDiff").value) || 45,
      prioridadColor: document.getElementById("selPrioridadColor").value || "WARMUP",
      calibracionVivo: document.getElementById("chkCalibracionVivo").checked,
      antiViento: document.getElementById("selAntiViento").value || "OFF", retardoMs: Number(document.getElementById("rngRetardo").value) || 0,
      dirTs: ahoraSrv(), dirSession: dirSessionId
    })
  }, 7000).then(function(r){ if (!r.ok) throw new Error("HTTP " + r.status); }).catch(function(err){ mostrarErrorCmdCamDir("Guardar configuración", err); });
}
function cfgLuz() {
  var dE = Number(document.getElementById("rngDeltaE").value) || 22, prev = (rootCache.sala && rootCache.sala.perfilLuz) || {};
  fetchCmdCamDir(FB + "/sala/perfilLuz.json", { method: "PATCH", body: JSON.stringify({ nombre: prev.nombre || "Personalizado", deltaE: dE, minChroma: prev.minChroma || 20, lGain: prev.lGain || 1.0 }) }, "Guardar perfil de luz").catch(function(){});
}
function aplicarPresetLuz(tipo) {
  var ps = { SOL: { nombre: "Sol Fuerte", deltaE: 24, minChroma: 22, lGain: 0.92, sens: 12, col: 28, px: 52 }, NUBLADO: { nombre: "Nublado/Sombra", deltaE: 22, minChroma: 20, lGain: 1.05, sens: 8, col: 24, px: 45 }, BAJA: { nombre: "Poca Luz", deltaE: 24, minChroma: 18, lGain: 1.24, sens: 7, col: 20, px: 34 } };
  var p = ps[tipo] || ps.NUBLADO;
  document.getElementById("rngSens").value = p.sens; document.getElementById("lblSensDir").textContent = p.sens + "%";
  document.getElementById("rngColorPct").value = p.col; document.getElementById("lblColorPctDir").textContent = p.col + "%";
  document.getElementById("rngDeltaE").value = p.deltaE; document.getElementById("lblDeltaEDir").textContent = p.deltaE;
  document.getElementById("rngPxDiff").value = p.px; document.getElementById("lblPxDiffDir").textContent = p.px;
  fetchCmdCamDir(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ sensPct: p.sens, colorPct: p.col, pxDiff: p.px, dirTs: ahoraSrv(), dirSession: dirSessionId, perfilLuz: { nombre: p.nombre, deltaE: p.deltaE, minChroma: p.minChroma, lGain: p.lGain } }) }, "Aplicar perfil de luz").catch(function(){});
  hablarYAntenas("Perfil de luz " + p.nombre + " aplicado", false);
}
function cargarListaPerfiles() {
  fetchFirebaseCamDir(FB_ROOT + "/config/perfiles_camara.json?t=" + Date.now()).then(function(res) {
    if (!res.ok) throw new Error("Firebase HTTP " + res.status);
    return res.json();
  }).then(function(ps) {
    perfilesCam = ps || {}; var s = document.getElementById("selPerfilesGuardados"), prev = s.value;
    s.innerHTML = '<option value="">-- Cargar perfil guardado --</option>' + Object.keys(perfilesCam).map(function(k){ return '<option value="' + esc(k) + '">' + esc(perfilesCam[k].nombre || k) + '</option>'; }).join("");
    if (prev && perfilesCam[prev]) s.value = prev;
  }).catch(function(err){ mostrarErrorCmdCamDir("Cargar perfiles de cámara", err); });
}
function guardarPerfilActual() {
  var nom = prompt("Nombre para este perfil:", "Metro Sol Mediodia"); if (!nom) return;
  var pid = "p_" + nom.toLowerCase().replace(/[^a-z0-9]/g, "_").slice(0, 20) + "_" + Math.floor(10 + Math.random() * 89), s = rootCache.sala || {}, pL = s.perfilLuz || {};
  fetchFirebaseCamDir(FB_ROOT + "/config/perfiles_camara/" + pid + ".json", {
    method: "PUT",
    body: JSON.stringify({
      nombre: nom.trim(), orientacion: s.orientacion || "V", sensPct: Number(document.getElementById("rngSens").value) || 7,
      colorPct: Number(document.getElementById("rngColorPct").value) || 25, pxDiff: Number(document.getElementById("rngPxDiff").value) || 45,
      prioridadColor: document.getElementById("selPrioridadColor").value || "WARMUP",
      antiViento: document.getElementById("selAntiViento").value || "OFF", nColores: Number(s.nColores || 1),
      retardoMs: Number(document.getElementById("rngRetardo").value), deltaE: Number(document.getElementById("rngDeltaE").value) || 22,
      minChroma: pL.minChroma || 20, lGain: pL.lGain || 1.0, roi: { ant_1: leerRoiObj("ant_1"), ant_2: leerRoiObj("ant_2") }
    })
  }).then(function(r){ if (!r.ok) throw new Error("Firebase HTTP " + r.status); cargarListaPerfiles(); alert("Perfil guardado ✓"); })
    .catch(function(err){ alert("No se pudo guardar el perfil: " + (err.message || "error")); });
}
function cargarPerfilGuardado(pid) {
  var p = perfilesCam[pid]; if (!p) return;
  fetchCmdCamDir(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ orientacion: p.orientacion || "V", sensPct: p.sensPct || 7, colorPct: p.colorPct || 25, pxDiff: p.pxDiff || 45, prioridadColor: p.prioridadColor || "WARMUP", antiViento: p.antiViento || "OFF", nColores: p.nColores || 1, retardoMs: typeof p.retardoMs === "number" ? p.retardoMs : 25, perfilLuz: { nombre: p.nombre, deltaE: p.deltaE || 22, minChroma: p.minChroma || 20, lGain: p.lGain || 1.0 }, roi: p.roi || {}, dirTs: ahoraSrv(), dirSession: dirSessionId }) }, "Aplicar perfil").catch(function(){});
  if (p.roi && p.roi.ant_1) fetchCmdCamDir(FB + "/sala/cmd.json", { method: "PUT", body: JSON.stringify({ ts: ahoraSrv(), antId: "ant_1", posX: p.roi.ant_1.posX, roi: p.roi.ant_1 }) }, "Aplicar ROI ant_1").catch(function(){});
  if (p.roi && p.roi.ant_2) setTimeout(function(){ fetchCmdCamDir(FB + "/sala/cmd.json", { method: "PUT", body: JSON.stringify({ ts: ahoraSrv(), antId: "ant_2", posX: p.roi.ant_2.posX, roi: p.roi.ant_2 }) }, "Aplicar ROI ant_2").catch(function(){}); }, 400);
  hablarYAntenas("Perfil " + p.nombre + " cargado", false);
}
function borrarPerfilGuardado() {
  var pid = document.getElementById("selPerfilesGuardados").value;
  if (pid && confirm("¿Borrar perfil?")) fetchFirebaseCamDir(FB_ROOT + "/config/perfiles_camara/" + pid + ".json", { method:"DELETE" })
    .then(function(res){ if (!res.ok) throw new Error("Firebase HTTP " + res.status); return cargarListaPerfiles(); })
    .catch(function(err){ alert("No se pudo borrar el perfil: " + (err.message || "error")); });
}

function refrescarWarmupManual() {
  fetchFirebaseCamDir(FB_WU + ".json?t=" + Date.now()).then(function(res) {
    if (!res.ok) throw new Error("Firebase HTTP " + res.status);
    return res.json();
  }).then(function(d){
    warmupCaps = d || {}; _lastWuSig = ""; pintarBandejasWarmup();
    var estado = document.getElementById("estadoCapturasDir");
    if (estado.textContent.indexOf("No se pudieron actualizar las capturas:") === 0) estado.textContent = "";
  }).catch(function(err){
    console.error("No se pudieron actualizar las capturas:", err);
    document.getElementById("estadoCapturasDir").textContent = "No se pudieron actualizar las capturas: " + (err.message || "sin conexión");
  });
}
var _capturasSeleccionadasDir = {}, _capturasAsignandoDir = {}, _firmasEliminandoDir = {};
function nombreColorCapturaDir(garaje) {
  var colores = Array.isArray(garaje.colores) ? garaje.colores.slice() : [];
  if (!colores.length) ["firmasWarmup", "firmasVivo"].forEach(function(campo) {
    Object.keys(garaje[campo] || {}).forEach(function(aid) {
      var firmas = garaje[campo][aid];
      if (Array.isArray(firmas)) firmas.forEach(function(f) { if (f && Array.isArray(f.colores)) colores = colores.concat(f.colores); });
    });
  });
  var nombres = colores.map(function(c) { return c && (c.nom || c.nombre || c.hex) || ""; }).filter(Boolean);
  return nombres.length ? Array.from(new Set(nombres)).slice(0, 3).join(" + ") : "Sin color";
}
function pintarFirmasAsignadasDir(pUid, campo, aid, firmas) {
  if (!Array.isArray(firmas)) return "";
  var fuente = campo === "firmasWarmup" ? "WARM-UP" : "TEST VIVO";
  var antena = aid === "ant_1" ? "ANTENA 1" : "ANTENA 2";
  return firmas.map(function(firma, indice) {
    if (!firma || typeof firma !== "object") return "";
    var colores = (Array.isArray(firma.colores) ? firma.colores : []).map(function(color) {
      return color && (color.nom || color.nombre || color.hex) || "";
    }).filter(Boolean).map(esc).join(" · ");
    var ts = Number(firma.ts) || 0;
    var fecha = ts ? new Date(ts).toLocaleString("es-ES") : "Muestra " + (indice + 1);
    return '<div class="fila" style="gap:6px;margin-top:4px"><span><b>' + fuente + " · " + antena + '</b> · ' + esc(fecha) +
      (colores ? '<br><span style="font-size:11px;color:#aaa">' + colores + '</span>' : '') +
      '</span><button type="button" data-piloto="' + esc(pUid) + '" data-campo="' + campo + '" data-antena="' + aid +
      '" data-captura="' + esc(firma.idCaptura || "") + '" data-ts="' + ts + '" data-indice="' + indice +
      '" onclick="vibrar();borrarFirmaWuPiloto(this)" style="background:#3a1c1c;color:#ff6b6b;padding:4px 7px;font-size:11px;white-space:nowrap">🗑 ELIMINAR</button></div>';
  }).join("");
}
function pintarBandejasWarmup() {
  var actEl = document.activeElement; if (actEl && actEl.id && actEl.id.indexOf("selCap_") === 0) return;
  var pils = rootCache.pilotos || {}, gar = rootCache.garaje || {};
  var sig = Object.keys(warmupCaps).map(function(k){ var c=warmupCaps[k]||{};return k+":"+(c.dorsal||"")+":"+(c.dorsalEstado||""); }).join(",") + "|" + Object.keys(pils).map(function(k){return k+":"+(pils[k] && pils[k].nombre || "")+":"+(pils[k] && pils[k].dorsal || "");}).join(",") + "|" + Object.keys(gar).map(function(k){ return k + ":" + mxFirmaTv(gar[k] || {}); }).join(",");
  if (sig === _lastWuSig) return;
  _lastWuSig = sig;

  var totalCaps = Object.keys(warmupCaps).length;
  document.getElementById("lblAccWu").textContent = "🎨 CAPTURAS DE COLOR WARM-UP / TEST VIVO (" + totalCaps + ")";
  var optsP = Object.keys(pils).filter(function(k){ return pils[k] && pils[k].nombre; }).map(function(k){ return '<option value="' + esc(k) + '">#' + esc(pils[k].dorsal || "1") + ' ' + esc(pils[k].nombre) + '</option>'; }).join("") +
    Object.keys(gar).filter(function(k){ return !pils[k] && gar[k] && gar[k].modelo; }).map(function(k){ return '<option value="' + esc(k) + '">#' + esc(gar[k].dorsal || "1") + ' ' + esc(k) + '</option>'; }).join("");
  if (!optsP) optsP = '<option value="">Sin pilotos</option>';
  var selectorMultiple = document.getElementById("selCapturasMultiplesDir"), elegido = selectorMultiple.value;
  var opcionesMultiples = '<option value="">Selecciona piloto</option>' + optsP;
  if (selectorMultiple.dataset.opciones !== opcionesMultiples) {
    selectorMultiple.innerHTML = opcionesMultiples; selectorMultiple.value = elegido;
    selectorMultiple.dataset.opciones = opcionesMultiples;
  }

  ["ant_1", "ant_2"].forEach(function(aid) {
    var items = Object.keys(warmupCaps).filter(function(cid){
      var c = warmupCaps[cid]; if (!c) return false;
      return (aid === "ant_2") ? (c.antId === "ant_2") : (c.antId !== "ant_2");
    }).sort(function(a, b){ return (warmupCaps[b].ts || 0) - (warmupCaps[a].ts || 0); });
    document.getElementById("bandeja_" + aid).innerHTML = items.length ? items.map(function(cid) {
      var c = warmupCaps[cid], cols = (c.colores || []).map(function(cl){ return '<span style="display:inline-block;width:16px;height:16px;border-radius:3px;border:1px solid #fff;background:' + esc(cl.hex || "#fff") + ';margin-right:4px;vertical-align:middle"></span>'; }).join("");
      var colTxt = c.colorNom ? (' <b style="color:#ffc107">' + esc(c.colorNom) + '</b>') : '';
      if (c.antId === "ant_2") colTxt += c.dorsal ? ' <b>🔢 Dorsal detectado: #' + esc(c.dorsal) + '</b>' : (c.dorsalEstado === "analizando" ? ' 🔢 Analizando dorsal...' : c.dorsalEstado === "error" ? ' ⚠️ Error de lectura de dorsal' : ' 🔢 Dorsal no detectado');
      var botonesPilotos = Object.keys(pils).filter(function(id) { return pils[id] && pils[id].nombre; }).map(function(id) {
        var piloto = pils[id], garaje = gar[id] || {};
        return '<button type="button" data-captura="' + esc(cid) + '" data-piloto="' + esc(id) + '" onclick="vibrar(25);asignarCapturaPiloto(this.dataset.captura,this.dataset.piloto)">' +
          '#' + esc(piloto.dorsal || "--") + ' ' + esc(piloto.nombre) + ' · ' + coloresMonitor(garaje, "TODO") + ' ' + esc(nombreColorCapturaDir(garaje)) + '</button>';
      }).join("");
      return '<div class="cap-card"><div class="cap-row">' + (mxFotoDataValida(c.img) ? '<img src="' + c.img + '" alt="Captura de color">' : '') + '<div style="min-width:0"><label class="chk-inline" style="font-size:13px"><input type="checkbox" data-captura="' + esc(cid) + '" onchange="seleccionarCapturaDir(this)"' + (_capturasSeleccionadasDir[cid] ? ' checked' : '') + '> Seleccionar captura</label><div style="font-size:13px;color:#0dcaf0;margin-bottom:3px">' + (c.fuente === "VIVO" ? "🧪 TEST VIVO • " : "🔥 WARM-UP • ") + esc(c.antNom || c.antId) + ' • ' + new Date(c.ts || Date.now()).toLocaleTimeString("es-ES") + '</div><div>' + cols + colTxt + '</div><div class="cap-pilotos-dir">' + (botonesPilotos || "Sin pilotos inscritos.") + '</div><details><summary>Otras opciones de asignación</summary><select id="selCap_' + esc(cid) + '">' + optsP + '</select><button type="button" data-captura="' + esc(cid) + '" onclick="vibrar(25);asignarCapturaPiloto(this.dataset.captura)">+ ASIGNAR</button></details><button type="button" data-captura="' + esc(cid) + '" onclick="vibrar();descartarCaptura(this.dataset.captura)" style="background:#3a1c1c;color:#ff4d5e">🗑 ELIMINAR CAPTURA</button></div></div></div>';
    }).join("") : '<div style="color:#777;font-size:11px">Sin capturas.</div>';
  });
  var res = Object.keys(gar).filter(function(k){ return gar[k] && (gar[k].firmasWarmup || gar[k].firmasVivo); }).map(function(k){
    var fw = gar[k].firmasWarmup || {}, fv = gar[k].firmasVivo || {};
    var c1 = Array.isArray(fw.ant_1) ? fw.ant_1.length : 0, c2 = Array.isArray(fw.ant_2) ? fw.ant_2.length : 0;
    var v1 = Array.isArray(fv.ant_1) ? fv.ant_1.length : 0, v2 = Array.isArray(fv.ant_2) ? fv.ant_2.length : 0;
    if (!c1 && !c2 && !v1 && !v2) return "";
    var firmas = pintarFirmasAsignadasDir(k, "firmasWarmup", "ant_1", fw.ant_1) +
      pintarFirmasAsignadasDir(k, "firmasWarmup", "ant_2", fw.ant_2) +
      pintarFirmasAsignadasDir(k, "firmasVivo", "ant_1", fv.ant_1) +
      pintarFirmasAsignadasDir(k, "firmasVivo", "ant_2", fv.ant_2);
    return '<div class="box-sub" style="margin-top:5px"><div class="fila"><span><b>#' + esc((pils[k] && pils[k].dorsal) || gar[k].dorsal || "1") + ' ' + esc((pils[k] && pils[k].nombre) || k) + '</b> — WU ' + c1 + '/' + c2 + ' • TEST ' + v1 + '/' + v2 + '</span><button type="button" onclick="vibrar();borrarFirmasWuPiloto(\'' + esc(k) + '\')" style="background:#3a1c1c;color:#ff4d5e;padding:3px 7px;font-size:10px">Limpiar todas</button></div>' + firmas + '</div>';
  }).filter(Boolean).join("");
  document.getElementById("resumenFirmasWarmup").innerHTML = res || "Ninguna asignada.";
}
function seleccionarCapturaDir(control) {
  if (control.checked) _capturasSeleccionadasDir[control.dataset.captura] = true;
  else delete _capturasSeleccionadasDir[control.dataset.captura];
}
function guardarCapturaPilotoDir(cid, pUid) {
  var c = warmupCaps[cid];
  if (!c || !pUid) return Promise.reject(new Error("Selecciona una captura y un piloto."));
  if (!Array.isArray(c.colores) || !c.colores.length) return Promise.reject(new Error("La captura no contiene un color vivo válido."));
  if (_capturasAsignandoDir[cid]) return Promise.reject(new Error("La captura ya se está asignando."));
  _capturasAsignandoDir[cid] = true;
  var aid = (c.antId === "ant_2") ? "ant_2" : "ant_1";
  var campo = c.fuente === "VIVO" ? "firmasVivo" : "firmasWarmup";
  var url = FB + "/garaje/" + encodeURIComponent(pUid) + "/" + campo + "/" + aid + ".json";
  function guardar(intento) {
    if (intento >= 15) return Promise.reject(new Error("Demasiados cambios simultáneos; vuelve a intentarlo."));
    return fetchFirebaseCamDirConReintento(url, {headers:{"X-Firebase-ETag":"true"},cache:"no-store"}, 7000).then(function(r) {
      if (!r.ok) throw new Error("Lectura de firmas: HTTP " + r.status);
      var etag=r.headers.get("ETag");
      if (!etag) throw new Error("Firebase no devolvió ETag para las firmas.");
      return r.json().then(function(actual) {
        if (actual && !Array.isArray(actual)) throw new Error("Las firmas guardadas tienen un formato inválido.");
        var arr=actual || [];
        if (arr.some(function(f){return f && f.idCaptura === cid;})) return arr;
        if (arr.length >= 6) throw new Error("Ya hay 6 capturas para esa antena y tipo; limpia sus firmas antes de añadir más.");
        arr.push({idCaptura:cid,ts:c.ts || ahoraSrv(),colores:c.colores});
        return fetchFirebaseCamDirConReintento(url,{method:"PUT",headers:{"if-match":etag},body:JSON.stringify(arr)},7000).then(function(res) {
          if (res.status===412) return guardar(intento+1);
          if (!res.ok) throw new Error("Escritura de firmas: HTTP "+res.status);
          return arr;
        });
      });
    });
  }
  return guardar(0).then(function(arr) {
    if (!rootCache.garaje) rootCache.garaje={};
    if (!rootCache.garaje[pUid]) rootCache.garaje[pUid]={};
    if (!rootCache.garaje[pUid][campo]) rootCache.garaje[pUid][campo]={};
    rootCache.garaje[pUid][campo][aid]=arr; _lastWuSig="";
    return fetchFirebaseCamDirConReintento(FB_WU + "/" + encodeURIComponent(cid) + ".json",{method:"DELETE",cache:"no-store"},7000).then(function(r) {
      if (!r.ok) throw new Error("Firma guardada, pero no se pudo retirar la captura: HTTP "+r.status);
      delete warmupCaps[cid]; delete _capturasSeleccionadasDir[cid]; pintarBandejasWarmup();
    });
  }).finally(function(){delete _capturasAsignandoDir[cid];});
}
function asignarCapturaPiloto(cid, pUid) {
  var sel=document.getElementById("selCap_"+cid);
  pUid = pUid || (sel ? sel.value : "");
  return guardarCapturaPilotoDir(cid,pUid).then(function(){hablarYAntenas("Captura asignada",false);})
    .catch(function(err){console.error("No se pudo asignar la captura:",err);alert("No se pudo asignar la captura: "+err.message);});
}
function asignarCapturasSeleccionadasDir() {
  var pUid=document.getElementById("selCapturasMultiplesDir").value;
  var ids=Object.keys(_capturasSeleccionadasDir).filter(function(id){return !!warmupCaps[id];});
  if (!pUid || !ids.length) { alert("Selecciona un piloto y al menos una captura."); return; }
  var fallos=[], asignadas=0, estado=document.getElementById("estadoCapturasDir");
  estado.textContent="Asignando capturas...";
  return ids.reduce(function(cola,id) {
    return cola.then(function(){return guardarCapturaPilotoDir(id,pUid).then(function(){asignadas++;},function(err){console.error("No se pudo asignar la captura:",err);fallos.push(err.message);});});
  },Promise.resolve()).then(function(){
    estado.textContent="Capturas asignadas: "+asignadas+(fallos.length ? ". Pendientes: "+fallos.length+". "+fallos[0] : ".");
    if (fallos.length) alert(estado.textContent);
    else hablarYAntenas("Capturas asignadas",false);
  });
}
function descartarCaptura(cid) {
  if (_capturasAsignandoDir[cid]) { alert("Espera a que termine la asignación."); return; }
  if (!warmupCaps[cid]) return;
  return fetchFirebaseCamDirConReintento(FB_WU + "/" + encodeURIComponent(cid) + ".json", { method:"DELETE", cache:"no-store" },7000).then(function(r){
    if (!r.ok) throw new Error("HTTP "+r.status);
    delete _capturasSeleccionadasDir[cid]; delete warmupCaps[cid]; _lastWuSig=""; pintarBandejasWarmup();
    var estado = document.getElementById("estadoCapturasDir");
    if (estado) estado.textContent = "Captura eliminada de la bandeja.";
  }).catch(function(err){console.error("No se pudo descartar la captura:",err);alert("No se pudo descartar la captura: "+err.message);});
}
function borrarFirmaWuPiloto(control) {
  var pUid = control && control.dataset.piloto || "";
  var campo = control && control.dataset.campo || "";
  var aid = control && control.dataset.antena || "";
  var idCaptura = control && control.dataset.captura || "";
  var ts = Number(control && control.dataset.ts) || 0;
  var indice = Number(control && control.dataset.indice);
  if (!pUid || ["firmasWarmup", "firmasVivo"].indexOf(campo) < 0 ||
      ["ant_1", "ant_2"].indexOf(aid) < 0 || !Number.isInteger(indice)) {
    alert("No se pudo identificar la captura que quieres eliminar.");
    return;
  }
  var clave = pUid + "|" + campo + "|" + aid + "|" + (idCaptura || ts || indice);
  if (_firmasEliminandoDir[clave]) return;
  _firmasEliminandoDir[clave] = true;
  var url = FB + "/garaje/" + encodeURIComponent(pUid) + "/" + campo + "/" + aid + ".json";
  function eliminar(intento) {
    if (intento >= 15) return Promise.reject(new Error("Hay demasiados cambios simultáneos; vuelve a intentarlo."));
    return fetchFirebaseCamDirConReintento(url, { headers:{"X-Firebase-ETag":"true"}, cache:"no-store" },7000).then(function(r) {
      if (!r.ok) throw new Error("Lectura de firmas: HTTP " + r.status);
      var etag = r.headers.get("ETag");
      if (!etag) throw new Error("Firebase no devolvió ETag para las firmas.");
      return r.json().then(function(actual) {
        if (actual && !Array.isArray(actual)) throw new Error("Las firmas guardadas tienen un formato inválido.");
        var firmas = actual || [];
        var pos = firmas.findIndex(function(firma, ix) {
          if (!firma) return false;
          if (idCaptura) return String(firma.idCaptura || "") === idCaptura;
          if (ts) return Number(firma.ts) === ts;
          return ix === indice;
        });
        if (pos < 0) return { firmas:firmas, eliminada:false };
        var restantes = firmas.slice();
        restantes.splice(pos, 1);
        return fetchFirebaseCamDirConReintento(url, {
          method:restantes.length ? "PUT" : "DELETE",
          headers:{"if-match":etag},
          body:restantes.length ? JSON.stringify(restantes) : undefined,
          cache:"no-store"
        },7000).then(function(res) {
          if (res.status === 412) return eliminar(intento + 1);
          if (!res.ok) throw new Error("Eliminación: HTTP " + res.status);
          return { firmas:restantes, eliminada:true };
        });
      });
    });
  }
  return eliminar(0).then(function(res) {
    if (!rootCache.garaje) rootCache.garaje = {};
    if (!rootCache.garaje[pUid]) rootCache.garaje[pUid] = {};
    var garaje = rootCache.garaje[pUid];
    if (!garaje[campo]) garaje[campo] = {};
    if (res.firmas.length) garaje[campo][aid] = res.firmas;
    else delete garaje[campo][aid];
    if (!Object.keys(garaje[campo]).length) delete garaje[campo];
    _lastWuSig = "";
    pintarBandejasWarmup();
    var estado = document.getElementById("estadoCapturasDir");
    if (estado) estado.textContent = res.eliminada ? "Captura asignada eliminada." : "La captura ya no estaba asignada.";
  }).catch(function(err) {
    console.error("No se pudo eliminar la captura asignada:", err);
    alert("No se pudo eliminar la captura asignada: " + err.message);
  }).finally(function() {
    delete _firmasEliminandoDir[clave];
  });
}
function limpiarBandejaWarmup() {
  if (Object.keys(_capturasAsignandoDir).length) { alert("Espera a que terminen las asignaciones."); return; }
  fetchFirebaseCamDirConReintento(FB_WU + ".json", { method:"DELETE", cache:"no-store" },7000).then(function(r){
    if (!r.ok) throw new Error("HTTP "+r.status);
    warmupCaps={}; _capturasSeleccionadasDir={}; _lastWuSig=""; pintarBandejasWarmup();
  }).catch(function(err){console.error("No se pudo vaciar la bandeja:",err);alert("No se pudo vaciar la bandeja: "+err.message);});
}
function borrarFirmasWuPiloto(pUid) {
  if (Object.keys(_capturasAsignandoDir).length) { alert("Espera a que terminen las asignaciones."); return; }
  fetchFirebaseCamDirConReintento(FB + "/garaje/" + encodeURIComponent(pUid) + ".json", { method: "PATCH", body: JSON.stringify({ firmasWarmup: null, firmasVivo: null }), cache:"no-store" },7000).then(function(r) {
    if (!r.ok) throw new Error("HTTP "+r.status);
    if (rootCache.garaje[pUid]) { delete rootCache.garaje[pUid].firmasWarmup; delete rootCache.garaje[pUid].firmasVivo; }
    _lastWuSig=""; pintarBandejasWarmup();
  }).catch(function(err){console.error("No se pudieron limpiar las firmas:",err);alert("No se pudieron limpiar las firmas: "+err.message);});
}

function pintarAntenasTel() {
  var s = rootCache.sala || {}, ants = rootCache.antenas || {}, ah = ahoraSrv(), md = s.modoDet || "TODO", antsAct = [];
  document.getElementById("autoCurvaDir").checked = s.autoCurva !== false;
  _puestosCamDir.forEach(function(aid) {
    var a = ants[aid], tel = document.getElementById("tel_" + aid);
    var msgTs = a ? Number(a.ultTxtTs || 0) : 0, msgAge = ah - msgTs;
    var msg = a && a.ultTxt && msgTs > 0 && msgAge >= 0 && msgAge < 5000 ? a.ultTxt : "";
    if (_antUltTxtTs[aid] !== msgTs) {
      if (_antUltTxtTimers[aid]) clearTimeout(_antUltTxtTimers[aid]);
      _antUltTxtTs[aid] = msgTs;
      var msgWait = 5000 - Math.max(0, msgAge);
      if (msg && msgWait > 0) _antUltTxtTimers[aid] = setTimeout(function() {
        _antUltTxtTimers[aid] = null;
        var current = (rootCache.antenas || {})[aid];
        if (current && Number(current.ultTxtTs || 0) === msgTs) pintarAntenasTel();
      }, msgWait);
    }
    var colorTxt = document.getElementById("colorTxt_" + aid), colorDot = document.getElementById("colorDot_" + aid), colorPct = document.getElementById("colorPct_" + aid);
    if (colorTxt && colorDot && colorPct) {
      var cn = a && a.colorNom, colorHex = { ROJO: "#ff3b30", AZUL: "#1687ff", CIAN: "#00cfe8", AMARILLO: "#ffd400", NARANJA: "#ff7900", VERDE: "#00d26a", MORADO: "#a855f7" };
      colorTxt.textContent = cn ? "COLOR OBSERVADO: " + cn : "ESPERANDO COLOR VIVO";
      colorDot.style.background = colorHex[cn && cn.split(" + ")[0]] || "#343a40";
      colorPct.textContent = cn ? "DOMINANTE " + (Number(a.colorRatio) || 0) + "% DE COLOR VIVO" : "";
    }
    if (a && mxAntenaReciente(_dirAntenasObservadas, aid)) {
      if (aid === "ant_1" || aid === "ant_2") antsAct.push(aid);
      if (a.movidaTs && (ah - Number(a.movidaTs)) < 12000) {
        tel.style.color = "#ff4d5e"; tel.textContent = "⚠️ MOVIDA POR GOLPE/VIENTO";
        if (_ultMovida[aid] !== a.movidaTs) { _ultMovida[aid] = a.movidaTs; hablarYAntenas(aid.indexOf("radar") === 0 ? "Radar movido" : "Antena " + (aid === "ant_1" ? "1" : "2") + " movida", false); }
      } else {
        var mAct = a.modoActivo || md, mOk = (mAct === md);
        var videoOk = antenaVideoEnVivo(a, aid);
        tel.style.color = !mOk || (a.camOk === true && !videoOk) ? "#ff6b6b" : (a.calibrada && videoOk ? "#00e676" : "#ffc107");
        var videoEstado = videoOk ? " | VIDEO: EN DIRECTO " + (Number(a.fps) || 0) + " FPS" : " | VIDEO: SIN FOTOGRAMAS";
        tel.textContent = (a.calibrada ? "✅ CAL" : "⚠️ SIN CAL") + " [" + mAct + (mOk ? " ✓" : " ⏳") + "] | MOV:" + (a.mov || 0) + "% | P:" + (a.pasos || 0) + videoEstado + (msg ? (" | " + msg) : "");
      }
    } else { tel.style.color = "#888"; tel.textContent = "Desconectada"; }
  });
  var resumen=document.getElementById("resumenAntenasDir");
  if(resumen)resumen.textContent=_puestosCamDir.map(function(id){
    var nombre=id==="ant_1"?"Meta":id==="ant_2"?"Refuerzo":id==="radar_a"?"Radar A":id==="radar_b"?"Radar B":"Radar anterior", antena=ants[id];
    if(!antena || !mxAntenaReciente(_dirAntenasObservadas,id))return nombre+": desconectada";
    if(antena.camOk===false)return nombre+": conectada · cámara sin señal";
    return nombre+": conectada · "+(antenaVideoEnVivo(antena,id)?"vídeo en directo":"sin fotogramas actuales")+
      (antena.calibrada ? " · calibrada" : " · sin calibrar");
  }).join(" | ");
  if (_panelDireccion === "antenas") {
    var seleccionadaConectada = !!(ants[_camaraSeleccionadaDir] && mxAntenaReciente(_dirAntenasObservadas, _camaraSeleccionadaDir));
    if ((seleccionadaConectada && _vistaActivaDir !== _camaraSeleccionadaDir) || (!seleccionadaConectada && _vistaActivaDir)) {
      solicitarVistaCamaraDir(_camaraSeleccionadaDir);
    }
  }
  return antsAct;
}

function bindCamImg(aid) {
  var fuente = null, cerrada = false, revision = 0, temporizador = 0;
  var enlace = {
    close:function() {
      cerrada = true;
      revision++;
      if (temporizador) clearTimeout(temporizador);
      if (fuente) fuente.close();
      fuente = null;
    }
  };
  Object.defineProperty(enlace, "readyState", {
    get:function() { return cerrada ? 2 : (fuente ? fuente.readyState : 0); }
  });
  function reconectar() {
    if (cerrada || temporizador) return;
    temporizador = setTimeout(function() {
      temporizador = 0;
      abrir();
    }, 2500);
  }
  function abrir() {
    var intento = ++revision;
    mxAuthAnonimo.token().then(function(token) {
      if (cerrada || intento !== revision || _esImgVistaDir !== enlace) return;
      var es = new EventSource(mxFirebaseUrlConToken(FB_IMG + "/" + aid + ".json", token));
      fuente = es;
      var onIm = function(e) {
        try {
          var m = JSON.parse(e.data); if (!m) return;
          if (m.path === "/" && m.data === null) { _camImgLastTs[aid] = Date.now(); document.getElementById("img_" + aid).removeAttribute("src"); return; }
          var im = (m.path === "/" && m.data) ? m.data.img : (m.path === "/img" ? m.data : null);
          if (im) { _camImgLastTs[aid] = Date.now(); document.getElementById("img_" + aid).src = im; }
        } catch (er) { console.error("No se pudo procesar el vídeo de " + aid + ":", er); }
      };
      es.addEventListener("put", onIm); es.addEventListener("patch", onIm);
      ["cancel", "auth_revoked"].forEach(function(tipo) {
        es.addEventListener(tipo, function() {
          if (cerrada || intento !== revision || _esImgVistaDir !== enlace) return;
          es.close();
          fuente = null;
          reconectar();
        });
      });
      es.onerror = function() {
        if (cerrada || intento !== revision || _esImgVistaDir !== enlace || es.readyState !== 2) return;
        es.close();
        fuente = null;
        reconectar();
      };
    }).catch(function(err) {
      if (cerrada || intento !== revision || _esImgVistaDir !== enlace) return;
      console.error("No se pudo autenticar el vídeo de " + aid + ":", err);
      reconectar();
    });
  }
  abrir();
  return enlace;
}