var circId = localStorage.getItem("mxp_circ_id") || "METROPOLITANO";
var _antenaParams = new URLSearchParams(location.search);
var _amistosaIdAnt = _antenaParams.get("amistosa") || "";
var _amistosaAntId = _antenaParams.get("puesto") || "";
var _esAmistosaAnt = /^\d{4}$/.test(_amistosaIdAnt) && ["ant_1", "ant_2", "radar_a", "radar_b"].indexOf(_amistosaAntId) >= 0;
var _esSoloPilotoAnt = _antenaParams.get("soloPiloto") === "1" && window.parent !== window && !!localStorage.getItem("mxp_uid");
var _esCamaraUSBDirAnt = _antenaParams.get("camaraUSBDir") === "1" && localStorage.getItem("mxp_inst_role") === "DIRECCION";
var _amistosaUidAnt = localStorage.getItem("mxp_uid") || "";
var FB_CIRC = FB_ROOT + "/circuitos/" + circId;
var FB = _esAmistosaAnt ? FB_ROOT + "/amistosas/" + circId + "/" + _amistosaIdAnt : FB_CIRC;
var FB_IMG = _esAmistosaAnt ? FB + "/antenas_img" : FB_ROOT + "/antenas_img/" + circId;
var FB_FF = _esAmistosaAnt ? FB + "/foto_finish.json" : FB_ROOT + "/foto_finish/" + circId + ".json";
var FB_WU = _esAmistosaAnt ? FB + "/warmup_capturas" : FB_ROOT + "/warmup_capturas/" + circId;
var rolInstalacionAntena = localStorage.getItem("mxp_inst_role");
var puestoAsignadoAntena = rolInstalacionAntena === "ANTENA" ? (localStorage.getItem("mxp_ant_slot") || "") : "";
var _antenaBloqueadaRol = rolInstalacionAntena !== "DIRECCION" && rolInstalacionAntena !== "ANTENA" && !_esAmistosaAnt && !_esSoloPilotoAnt;
var _amistosaAntAutorizada = false;
if (_antenaBloqueadaRol) location.replace("index.html");
document.getElementById("txtCircModal").textContent = "Circuito activo: " + circId;
document.getElementById("lblCircAntTop").textContent = "PISTA: " + circId;

var antId = _antenaBloqueadaRol ? "" : (_esSoloPilotoAnt || _esCamaraUSBDirAnt ? "ant_1" : (_esAmistosaAnt ? _amistosaAntId : (puestoAsignadoAntena || localStorage.getItem("mxp_ant_id") || "")));
var nombresPuestoAntena = { ant_1: "ANTENA 1 (META)", ant_2: "ANTENA 2 (REFUERZO)", radar: "RADAR", radar_a: "RADAR A", radar_b: "RADAR B", sector_1: "SECTOR 1", sector_2: "SECTOR 2", sector_3: "SECTOR 3", sector_4: "SECTOR 4", sector_5: "SECTOR 5", sector_6: "SECTOR 6", sector_7: "SECTOR 7", sector_8: "SECTOR 8", sector_9: "SECTOR 9", sector_10: "SECTOR 10", sector_11: "SECTOR 11", sector_12: "SECTOR 12", sector_13: "SECTOR 13", sector_14: "SECTOR 14", sector_15: "SECTOR 15", sector_16: "SECTOR 16" };
function nombrePuestoAntena(id) { return nombresPuestoAntena[id] || (/^sector_\d+$/.test(id) ? "SECTOR " + id.slice(7) : ""); }
var antNom = _esCamaraUSBDirAnt ? "WEBCAM USB · META" : (_esSoloPilotoAnt ? "META INDIVIDUAL" : (_esAmistosaAnt ? nombrePuestoAntena(_amistosaAntId) + " AMISTOSA" : (nombrePuestoAntena(antId) || localStorage.getItem("mxp_ant_nom") || "")));
if (rolInstalacionAntena === "ANTENA") {
  document.getElementById("btnPuestoTemporal").style.display = "none";
  document.getElementById("btnModoSolo").style.display = "none";
}
var vozOn = true, camOk = false, PW = 192, PH = 108, fondoFull = null, calHasta = 0;
var _framesCalSolo = 0;
var _calibracionOrdenActiva = "", _calibracionOrdenConfirmada = "";
var est = "SIN_CAL", calibradaOk = false, ultMs = 0, ultMsPorPiloto = {}, pasos = 0, ultCmd = 0;
var framesHit = 0, _trigPendTs = 0, _trigPendDelayMs = 0, _trigPendPasoTs = 0, _ultWuTs = 0, _golpeFrames = 0, _golpeDesde = 0, _movidaTs = 0, _prevColorContact = false;
var _cruceOcupado = false, _watchdogCruce = null;
function esRadarIndependienteAnt() { return antId === "radar_a" || antId === "radar_b"; }
function liberarCruceAnt() {
  if (_watchdogCruce) clearTimeout(_watchdogCruce);
  _watchdogCruce = null;
  if (est === "CRUCE") est = "LIBRE";
  framesHit = 0; _trigPendTs = 0;
}
function iniciarCruceAnt(ah) {
  est = "CRUCE"; ultMs = ah; _cruceOcupado = true;
  if (_watchdogCruce) clearTimeout(_watchdogCruce);
  _watchdogCruce = setTimeout(liberarCruceAnt, 300);
}
var _fondoQuietoDesde = 0, _escenaAnteriorFondo = null;
var _imgCleared = false, _fpsCnt = 0, _fpsTs = Date.now(), _fpsVal = 0, _resTxt = "", _ultTxtAnt = "";
var _telBusy = false, _imgBusy = false, _wuBusy = false, _salaPollBusy = false, _garajePollBusy = false, _pilotosPollBusy = false, _ultMegaId = "", _ultReacTs = 0, _ultOvaTs = 0;
var _pilotosAnt = {}, _pilotosUltConsulta = 0;
var _avisosMaxAnt = {};
var _camStream = null, _camStarting = null, _visionLoopStarted = false, _visionLoopToken = 0, _visionCallbackId = 0, _visionRafId = 0, _lastVideoFrameTs = 0, _lastVideoFrameWall = 0;
var _paginaAntenaActiva = true;
function claveCamaraPreferidaAntena() {
  return _esCamaraUSBDirAnt ? "mx_antena_usb_dir_camera_id" : "mx_antena_camera_id";
}
var _camaraPreferida = localStorage.getItem(claveCamaraPreferidaAntena()) || "",
  _modoLuzAnt = _esCamaraUSBDirAnt ? "interior" : "auto";
var _fpsVideoCnt = 0, _fpsVideoTs = 0, _fpsVideo = 0, _ultimoPresented = null, _luzEstadoAnt = "Automática";
var _cameraSettingsBusy = false;
var _cerrandoAntena = false;
var _lastVideoMediaTime = null, _lastVisionProcessMono = 0, _cameraStartedWall = 0, _cameraRestartAt = 0, _cameraRestartAttempts = 0, _cameraPreviewUntil = 0, _lastImageSentAt = 0;
var _ultimoErrorRed = "", _ultimoErrorRedTs = 0;
var _ultPasoLocalTs = 0, _tSoloCal = null, _esSala = null, _tAvisoAnt = null, _avisoAntId = 0;
var _salaLastSseTs = 0, _salaLastPollTs = 0, _salaFeedRevision = 0, _salaReconnectTimer = 0;
var _colorVivoAnt = "", _ratioColorAnt = 0, _colorSampleTs = 0;
var _soloColoresGarageAnt = [], _soloColorIndiceAnt = 0;
var _soloControlesAnt = null;
var _ultTxtTs = 0;

var salaCache = {};
function antenaPuedeOperar() { return !_antenaBloqueadaRol && (!_esAmistosaAnt || _amistosaAntAutorizada); }
function validarAccesoAntenaAmistosa() {
  if (!_esAmistosaAnt) return Promise.resolve(true);
  if (!_amistosaUidAnt) return Promise.reject(new Error("No hay una cuenta de piloto activa."));
  return fbJson(FB + ".json").then(function(room) {
    var claim = room && room.rolesAntena && room.rolesAntena[_amistosaAntId];
    if (!room || room.status !== "ACTIVE" || room.circuitId !== circId || !room.pilotos || !room.pilotos[_amistosaUidAnt]) {
      throw new Error("Debes unirte primero a esta sala amistosa.");
    }
    if (!claim || claim.uid !== _amistosaUidAnt || Math.abs(ahoraSrv() - Number(claim.ts || 0)) > 30000) {
      throw new Error("El puesto de antena ya no está reservado para tu teléfono.");
    }
    _amistosaAntAutorizada = true;
    salaCache = room.sala || {};
    return escribirAntenaAmistosa("/pilotos/" + _amistosaUidAnt + ".json", "PATCH", { enPista: true, tsActivo: ahoraSrv() }).then(function() {
      return escribirAntenaAmistosa("/rolesAntena/" + _amistosaAntId + ".json", "PATCH", { ts: ahoraSrv() });
    }).then(function() { return true; });
  });
}
function escribirAntenaAmistosa(path, method, data) {
  return fetch(FB + path, { method: method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).then(function(r) {
    if (!r.ok) throw new Error("HTTP " + r.status + " en la sala amistosa");
    return r;
  });
}
var cfg = {
  estado: "ESPERA", modoDet: "TODO", modoColor: "CLASICO", radarActivo: false, verVivo: false, orientacion: "V",
  sensPct: 0.07, colorPct: 0.25, pxDiff: 45, antiViento: "OFF", nColores: 1, retardoMs: 25, prioridadColor: "WARMUP", calibracionVivo: false,
  perfilLuz: { nombre: "Normal", deltaE: 20, minChroma: 16, lGain: 1.0 },
  roi: { posX: 50, x: 30, y: 15, w: 25, h: 65 }, garajes: {}
};

var _circuitoZonaAnt = _esAmistosaAnt ? circId + "_amistosa_" + _amistosaIdAnt : circId;
var _feedZonaAnt = null;
var _zonaSincronizadaAnt = true;
var _zonaPistaAnt = { top:0, bottom:100, left:0, right:100 };
var _limitesPistaAnt = { x:0, y:0, w:PW, h:PH };
function actualizarLimitesPistaAnt() {
  if (!mxZonaPista.validar(_zonaPistaAnt)) {
    console.error("Zona de pista inválida; se utilizará la imagen completa.");
    _zonaPistaAnt = { top:0, bottom:100, left:0, right:100 };
  }
  var x = Math.ceil(_zonaPistaAnt.left * PW / 100), y = Math.ceil(_zonaPistaAnt.top * PH / 100);
  _limitesPistaAnt = { x:x, y:y, w:Math.max(0, Math.floor(_zonaPistaAnt.right * PW / 100) - x),
    h:Math.max(0, Math.floor(_zonaPistaAnt.bottom * PH / 100) - y) };
  if (!_limitesPistaAnt.w || !_limitesPistaAnt.h) {
    console.error("Zona de pista demasiado pequeña; se utilizará la imagen completa.");
    mostrarAvisoAnt("Zona de pista demasiado pequeña; se utiliza la imagen completa.");
    _zonaPistaAnt = { top:0, bottom:100, left:0, right:100 };
    _limitesPistaAnt = { x:0, y:0, w:PW, h:PH };
  }
}
function interseccionPistaAnt(x, y, w, h) {
  var z = _limitesPistaAnt, x0 = Math.max(x, z.x), y0 = Math.max(y, z.y);
  return { x:x0, y:y0, w:Math.max(0, Math.min(x + w, z.x + z.w) - x0),
    h:Math.max(0, Math.min(y + h, z.y + z.h) - y0) };
}
function actualizarFondoPistaAnt(datos, pesoAnterior) {
  var z = _limitesPistaAnt;
  if (!fondoFull || fondoFull.length !== datos.length) fondoFull = new Uint8ClampedArray(datos.length);
  for (var y = z.y; y < z.y + z.h; y++) for (var x = z.x; x < z.x + z.w; x++) {
    var k = (y * PW + x) * 4;
    for (var c = 0; c < 3; c++) fondoFull[k+c] = Math.round(fondoFull[k+c] * pesoAnterior + datos[k+c] * (1-pesoAnterior));
    fondoFull[k+3] = datos[k+3];
  }
}
function ajustarMarcoImagenAnt() {
  var video = document.getElementById("vid"), marco = document.getElementById("visorImagen");
  var ancho = video.clientWidth, alto = video.clientHeight;
  if (video.videoWidth && video.videoHeight && ancho && alto) {
    var escala = Math.max(ancho / video.videoWidth, alto / video.videoHeight);
    var w = video.videoWidth * escala, h = video.videoHeight * escala;
    marco.style.left = ((ancho - w) / 2) + "px"; marco.style.top = ((alto - h) / 2) + "px";
    marco.style.width = w + "px"; marco.style.height = h + "px";
  } else {
    marco.style.left = "0"; marco.style.top = "0"; marco.style.width = "100%"; marco.style.height = "100%";
  }
}
function prepararZonaPistaAnt() {
  try {
    _zonaPistaAnt = mxZonaPista.leer(_circuitoZonaAnt);
  } catch (err) {
    console.error("No se pudo leer la zona de pista:", err);
    mostrarAvisoAnt("No se pudo leer la zona guardada; comprueba los bordes antes de calibrar.");
  }
  actualizarLimitesPistaAnt(); ajustarMarcoImagenAnt();
  var video = document.getElementById("vid");
  video.addEventListener("loadedmetadata", ajustarMarcoImagenAnt);
  video.addEventListener("resize", ajustarMarcoImagenAnt);
  window.addEventListener("resize", ajustarMarcoImagenAnt);
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(ajustarMarcoImagenAnt).observe(video);
}
function conectarZonaPistaAnt() {
  if (_esSoloPilotoAnt || _feedZonaAnt || !antenaPuedeOperar()) return;
  _feedZonaAnt = mxZonaPista.observar(_circuitoZonaAnt, function(zona) {
    _zonaSincronizadaAnt = true;
    if (!zona) return;
    var cambio = ["top","bottom","left","right"].some(function(k) { return zona[k] !== _zonaPistaAnt[k]; });
    _zonaPistaAnt = zona;
    actualizarLimitesPistaAnt();
    try { mxZonaPista.guardar(_circuitoZonaAnt, _zonaPistaAnt); }
    catch (err) { reportarErrorRedAnt("No se pudo guardar la zona de pista local", err); }
    if (cambio && (calibradaOk || est === "CAL")) invalidarCalibracionCamaraAntena("Zona de pista cambiada desde Dirección. Calibra de nuevo con la pista vacía.");
  }, function(err) { reportarErrorRedAnt("No se pudo sincronizar la zona de pista", err); });
}

function umbralDesdeSensibilidad(nivel) {
  var v = Math.max(2, Math.min(100, Number(nivel) || 7));
  return v / 100;
}

activarWakeLock();
window.addEventListener("beforeunload", function() {
  _cerrandoAntena = true;
  if (!antenaPuedeOperar()) return;
  if (_feedZonaAnt) _feedZonaAnt.close();
  if (_esSala) try { _esSala.close(); } catch (e) {}
  detenerStreamCamaraAntena();
  if (_esSoloPilotoAnt) return;
  if (antId) {
    fetch(FB + "/antenas/" + antId + ".json", { method: "DELETE", keepalive: true }).catch(function(){});
    fetch(FB_IMG + "/" + antId + ".json", { method: "DELETE", keepalive: true }).catch(function(){});
  }
  if (_esAmistosaAnt) fetch(FB + "/rolesAntena/" + antId + ".json", { method: "DELETE", keepalive: true }).catch(function(){});
});
window.addEventListener("pagehide", function() {
  _paginaAntenaActiva = false;
  _cerrandoAntena = true;
  if (_feedZonaAnt) { _feedZonaAnt.close(); _feedZonaAnt = null; }
  if (_esSala) { try { _esSala.close(); } catch (e) {} _esSala = null; }
  detenerStreamCamaraAntena();
});
window.addEventListener("pageshow", function(ev) {
  if (ev.persisted) {
    _paginaAntenaActiva = true;
    _cerrandoAntena = false;
    conectarZonaPistaAnt();
    if (!_antenaBloqueadaRol && !_esAmistosaAnt && !_esSoloPilotoAnt) conectarSseSala();
    iniciarCamaraAntena(true);
  }
});

function hablarAnt(texto, urgente, prioridad) {
  if (!_esSoloPilotoAnt && vozOn && texto) hablarEnCola(texto, prioridad || 1);
}
function mostrarAvisoAnt(texto) {
  var el = document.getElementById("lblMegaAnt"), id = ++_avisoAntId;
  if (_tAvisoAnt) clearTimeout(_tAvisoAnt);
  el.textContent = texto || "";
  _tAvisoAnt = texto ? setTimeout(function() {
    if (_avisoAntId !== id) return;
    el.textContent = ""; _tAvisoAnt = null;
  }, 5000) : null;
}
function reportarErrorRedAnt(contexto, err) {
  var msg = "❌ " + contexto + ": " + ((err && err.message) || "sin conexión"), ahora = Date.now();
  if (msg === _ultimoErrorRed && ahora - _ultimoErrorRedTs < 5000) return;
  _ultimoErrorRed = msg; _ultimoErrorRedTs = ahora;
  mostrarAvisoAnt(msg);
}
function comprobarRespuestaAnt(resp, contexto) {
  if (!resp.ok) return resp.text().then(function(texto) {
    var detalle = texto || "";
    try {
      var datos = JSON.parse(texto);
      if (datos && datos.error) detalle = datos.error;
    } catch (e) {}
    detalle = String(detalle).slice(0, 180);
    throw new Error(contexto + " HTTP " + resp.status + (detalle ? ": " + detalle : ""));
  }, function() {
    throw new Error(contexto + " HTTP " + resp.status);
  });
  return resp;
}

function desbloquearAudio(avisar) {
  desbloquearAudioCore();
  var b = document.getElementById("btnAudioAnt"); if (b) { b.textContent = "🔊 OK"; b.style.background = "#20c997"; }
  if (avisar) { mxBeep(940, 110); hablarAnt("Megafonia de antena activada", true); }
}
function toggleOled(on) { desbloquearAudio(false); document.getElementById("oledBlack").style.display = on ? "flex" : "none"; }

var _pasoFlujoAntena = 1;
function actualizarFlujoAntena(paso, mensaje) {
  _pasoFlujoAntena = Math.max(1, Math.min(4, Number(paso) || 1));
  var etiquetas = document.querySelectorAll("#antenaFlujoP [data-antena-paso]");
  Array.prototype.forEach.call(etiquetas, function(etiqueta) {
    var numero = Number(etiqueta.getAttribute("data-antena-paso"));
    etiqueta.classList.toggle("completado", numero < _pasoFlujoAntena);
    etiqueta.classList.toggle("actual", numero === _pasoFlujoAntena);
    if (numero === _pasoFlujoAntena) etiqueta.setAttribute("aria-current", "step");
    else etiqueta.removeAttribute("aria-current");
  });
  var estado = document.getElementById("antenaFlujoEstado");
  if (estado) estado.textContent = mensaje || [
    "",
    "Paso 1 · Elige el puesto de esta antena.",
    "Paso 2 · Conectando con la cámara.",
    "Paso 3 · Calibra con la pista vacía.",
    "Paso 4 · Antena activa y calibrada."
  ][_pasoFlujoAntena];
}

if (antId && antNom) {
  document.getElementById("modalRanura").style.display = "none";
  document.getElementById("lblNomAnt").textContent = "📡 " + antNom;
  actualizarFlujoAntena(calibradaOk ? 4 : 2);
} else actualizarFlujoAntena(1);

function elegirRanura(id, nom) {
  if (_esAmistosaAnt && id !== _amistosaAntId) { alert("Vuelve a la sala para reservar otro puesto."); return; }
  if (puestoAsignadoAntena && puestoAsignadoAntena !== id) { alert("Admin ha asignado este móvil a " + (nombrePuestoAntena(puestoAsignadoAntena) || puestoAsignadoAntena) + "."); return; }
  desbloquearAudio(false); antId = id; antNom = nom;
  localStorage.setItem("mxp_ant_id", id); localStorage.setItem("mxp_ant_nom", nom);
  document.getElementById("modalRanura").style.display = "none"; document.getElementById("lblNomAnt").textContent = "📡 " + nom;
  liberarCruceAnt(); _cruceOcupado = false; calibradaOk = false; est = "SIN_CAL"; _imgCleared = false; enviarTelemetria();
  actualizarFlujoAntena(_camStream ? 3 : 2, _camStream ? "Paso 3 · Cámara conectada; calibra con la pista vacía." : null);
  hablarAnt(nom + " conectada, esperando calibracion", true);
}
function abrirSelectorSectores() {
  var lista = document.getElementById("listaSectoresAntena");
  if (puestoAsignadoAntena && puestoAsignadoAntena.indexOf("sector_") !== 0) { alert("Admin ha asignado este móvil a " + (nombrePuestoAntena(puestoAsignadoAntena) || puestoAsignadoAntena) + "."); return; }
  lista.style.display = "block"; lista.textContent = "Consultando sectores del circuito...";
  fbJson(FB_ROOT + "/sectores_circuito/" + encodeURIComponent(circId) + ".json").then(function(n) {
    var max = Math.max(0, Math.min(100, Math.floor(Number(n) || 0)));
    if (!max) { lista.textContent = "Admin todavía no ha configurado sectores para este circuito."; return; }
    var sectores = puestoAsignadoAntena ? [Number(puestoAsignadoAntena.replace("sector_", ""))] : Array.from({ length:max }, function(_, ix){ return ix + 1; });
    if (sectores.some(function(ix){ return !ix || ix > max; })) { lista.textContent = "El puesto de sector asignado ya no está configurado en este circuito."; return; }
    lista.innerHTML = sectores.map(function(ix) {
      var id = "sector_" + ix, nombre = "SECTOR " + ix;
      return '<button onclick="vibrar();elegirRanura(\'' + id + '\',\'' + nombre + '\')" style="width:100%;margin-top:4px;background:#28213a;color:#e5dbff;padding:8px">📍 ' + nombre + '</button>';
    }).join("");
  }).catch(function(err) { lista.textContent = "No se pudo consultar la configuración de sectores: " + (err.message || "error"); });
}
function elegirTemporal() { if (rolInstalacionAntena === "ANTENA") return; var n = prompt("Nombre para esta antena temporal:", "Antena Invitada"); if (!n) return; elegirRanura("tmp_" + Math.random().toString(36).slice(2, 6), n.trim().toUpperCase()); }
function iniciarModoSolo() {
  if (rolInstalacionAntena === "ANTENA") return;
  _zonaSincronizadaAnt = true;
  desbloquearAudio(false); antId = "ant_1"; antNom = "ANTENA 1 (SOLO)";
  actualizarFlujoAntena(_camStream ? 3 : 2, _camStream ? "Paso 3 · Cámara conectada; calibrando para rodar solo." : null);
  localStorage.setItem("mxp_ant_id", antId); localStorage.setItem("mxp_ant_nom", antNom);
  document.getElementById("modalRanura").style.display = "none"; document.getElementById("lblNomAnt").textContent = "📡 " + antNom;
  if (_tSoloCal) clearInterval(_tSoloCal);
  var s = 10; hablarAnt("Modo solo activado, coloca el movil en meta y retirate, calibrando en 10 segundos", true);
  _tSoloCal = setInterval(function() {
    document.getElementById("lblEstado").textContent = "MODO SOLO — PREPARATE (" + s + "s)";
    if (s <= 5 && s >= 1) hablarAnt(String(s), false);
    if (s <= 0) {
      clearInterval(_tSoloCal); _tSoloCal = null; _ultPasoLocalTs = 0; pasos = 0;
      calibrarFondo(); cfg.estado = "EN_CURSO"; cfg.salidaAt = 0; cfg.salidaCancelada = false;
      fetch(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ estado: "EN_CURSO", tsInicio: ahoraSrv(), salidaAt:null }) }).catch(function(){});
      setTimeout(function(){ hablarAnt("Pista calibrada, crono en marcha, dale gas", true); }, 1500);
    }
    s--;
  }, 1000);
}
function ayudaAnt() {
  alert("GUIA DE ANTENA:\n1. Coloca el movil firme, elige META o REFUERZO y deja la pista vacia para calibrar.\n2. La imagen y el estado de la antena se envian a Direccion; el color captado aparece en pantalla.\n3. WARM-UP guarda capturas de colores vivos para que Direccion las asigne a cada piloto.\n4. Pulsa AUDIO para oir avisos. OLED oscurece la pantalla; toca dos veces para volver al visor.");
}
function toggleVoz() { desbloquearAudio(false); vozOn = !vozOn; var b = document.getElementById("btnVoz"); b.textContent = vozOn ? "Voz ON" : "Voz OFF"; b.style.background = vozOn ? "#20c997" : "#444"; }

function pintarOverlaysVisor() {
  var r = cfg.roi || { posX: 50, x: 30, y: 15, w: 25, h: 65 }, lin = document.getElementById("lin");
  var posX = Number.isFinite(Number(r.posX)) ? Number(r.posX) : 50;
  var x = Number.isFinite(Number(r.x)) ? Number(r.x) : 30;
  var y = Number.isFinite(Number(r.y)) ? Number(r.y) : 15;
  var w = Number.isFinite(Number(r.w)) ? Number(r.w) : 25;
  var h = Number.isFinite(Number(r.h)) ? Number(r.h) : 65;
  if (cfg.orientacion === "H") { lin.style.left = "0"; lin.style.right = "0"; lin.style.width = "100%"; lin.style.height = "4px"; lin.style.top = posX + "%"; lin.style.bottom = "auto"; }
  else { lin.style.top = "0"; lin.style.bottom = "0"; lin.style.height = "100%"; lin.style.width = "4px"; lin.style.left = posX + "%"; lin.style.right = "auto"; }
  var rb = document.getElementById("roiBox"); rb.style.left = x + "%"; rb.style.top = y + "%"; rb.style.width = w + "%"; rb.style.height = h + "%";
}

function calibrarFondo(ordenId) {
  if (antId) actualizarFlujoAntena(3);
  _calibracionOrdenActiva = "";
  if (!_zonaSincronizadaAnt) {
    invalidarCalibracionCamaraAntena("Esperando la zona de pista de la sala. Comprueba la conexión y vuelve a calibrar.");
    return;
  }
  if (!_limitesPistaAnt.w || !_limitesPistaAnt.h) {
    invalidarCalibracionCamaraAntena("Zona de pista demasiado pequeña. Amplíala antes de calibrar.");
    return;
  }
  liberarCruceAnt(); _cruceOcupado = false;
  fondoFull = null; framesHit = 0; _golpeFrames = 0; _golpeDesde = 0; _trigPendTs = 0; _prevColorContact = false; ultMsPorPiloto = {}; _fondoQuietoDesde = 0; _escenaAnteriorFondo = null;
  _framesCalSolo = 0;
  _calibracionOrdenActiva = typeof ordenId === "string" ? ordenId : "";
  est = "CAL"; calibradaOk = false; calHasta = Date.now() + 1400; _imgCleared = false; _cameraPreviewUntil = Date.now() + 12000;
  enviarTelemetria(); hablarAnt("Calibrando pista vacia", true);
}
function salirAntena() {
  if (_esSala) try { _esSala.close(); } catch (e) {}
  if (_feedZonaAnt) _feedZonaAnt.close();
  detenerStreamCamaraAntena();
  if (antId) {
    var borrar = [fetch(FB + "/antenas/" + antId + ".json", { method: "DELETE" }), fetch(FB_IMG + "/" + antId + ".json", { method: "DELETE" })];
    if (_esAmistosaAnt) borrar.push(fetch(FB + "/rolesAntena/" + antId + ".json", { method: "DELETE" }));
    Promise.all(borrar.map(function(p) { return p.catch(function(){}); })).finally(function(){ location.href = _esAmistosaAnt ? "piloto.html" : "index.html"; });
  }
  else location.href = "index.html";
}

var _cnv = document.getElementById("cnv"), _ctx = _cnv.getContext("2d", { willReadFrequently: true });
var _cnvProc = document.getElementById("cnvProc"), _ctxProc = _cnvProc.getContext("2d", { willReadFrequently: true });
var _cnvFf = document.getElementById("cnvFf"), _ctxFf = _cnvFf.getContext("2d");
var _cnvZonaFoto = document.createElement("canvas"), _ctxZonaFoto = _cnvZonaFoto.getContext("2d");
var _cnvWu = document.getElementById("cnvWu"), _ctxWu = _cnvWu.getContext("2d");
var _cnvLive = document.createElement("canvas"); _cnvLive.width = 320; _cnvLive.height = 180;
var _ctxLive = _cnvLive.getContext("2d");
var _frameRing = [], _frameRingNext = 0, _frameRingCount = 0, _frameRingSize = 4;

function guardarFotograma(dProc, video) {
  var escala = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
  var ancho = Math.max(1, Math.round(video.videoWidth * escala)), alto = Math.max(1, Math.round(video.videoHeight * escala));
  var frame = _frameRing[_frameRingNext];
  if (!frame) {
    var canvas = document.createElement("canvas");
    frame = { canvas: canvas, ctx: canvas.getContext("2d"), data: new Uint8ClampedArray(dProc.length), ts: 0 };
    _frameRing[_frameRingNext] = frame;
  }
  if (frame.canvas.width !== ancho || frame.canvas.height !== alto) {
    frame.canvas.width = ancho; frame.canvas.height = alto;
  }
  frame.ctx.drawImage(video, 0, 0, ancho, alto);
  frame.data.set(dProc); frame.ts = ahoraSrv();
  frame.monoTs = performance.timeOrigin + performance.now();
  _frameRingNext = (_frameRingNext + 1) % _frameRingSize;
  _frameRingCount = Math.min(_frameRingSize, _frameRingCount + 1);
  return frame;
}

function fotogramaAnterior(atras) {
  if (!_frameRingCount) return null;
  var pasosAtras = Math.max(0, Math.min(_frameRingCount - 1, Number(atras) || 0));
  var idx = (_frameRingNext - 1 - pasosAtras + _frameRingSize) % _frameRingSize;
  return _frameRing[idx] || null;
}

function fotogramasRecientes(maxFrames) {
  var frames = [], n = Math.min(_frameRingCount, Math.max(1, Number(maxFrames) || 1));
  for (var i = 0; i < n; i++) {
    var frame = fotogramaAnterior(i);
    if (frame && frame.data) frames.push(frame);
  }
  return frames;
}

function reiniciarFotogramas(frame) {
  _frameRing = frame ? [frame] : [];
  _frameRingNext = frame ? 1 : 0;
  _frameRingCount = frame ? 1 : 0;
}

function mejorFotogramaColor(frames, fallback) {
  if (!frames || !frames.length) return fallback || null;
  var r = cfg.roi || { x: 30, y: 15, w: 25, h: 65 };
  var x0 = Math.max(0, Math.floor((r.x / 100) * PW)), y0 = Math.max(0, Math.floor((r.y / 100) * PH));
  var w0 = Math.max(12, Math.min(PW - x0, Math.floor((r.w / 100) * PW))), h0 = Math.max(12, Math.min(PH - y0, Math.floor((r.h / 100) * PH)));
  var zona = interseccionPistaAnt(x0,y0,w0,h0);
  x0=zona.x; y0=zona.y; w0=zona.w; h0=zona.h;
  var pL = cfg.perfilLuz || {}, lG = pL.lGain || 1.0, diffMin = Math.max(18, (cfg.pxDiff || 45) * 0.70);
  var mejor = frames[0], mejorPuntuacion = -1;
  for (var fi = 0; fi < frames.length; fi++) {
    var data = frames[fi].data, score = 0;
    for (var py = y0; py < y0 + h0; py += 2) {
      for (var px = x0; px < x0 + w0; px += 2) {
        var k = (py * PW + px) * 4;
        if (!mxPixelEnMovimiento(data, fondoFull, k, diffMin)) continue;
        if (analizarColorVivo(Math.min(255, data[k] * lG), Math.min(255, data[k + 1] * lG), Math.min(255, data[k + 2] * lG))) score++;
      }
    }
    if (score > mejorPuntuacion) { mejorPuntuacion = score; mejor = frames[fi]; }
  }
  return mejor || fallback || null;
}

function analizarColorVivo(r, g, b) {
  return mxAnalizarColorVivo(r, g, b);
}

function colorDominantePorZona(dProc, x0, y0, w0, h0, diffMin, lG, stride) {
  var zona = interseccionPistaAnt(x0,y0,w0,h0);
  x0=zona.x; y0=zona.y; w0=zona.w; h0=zona.h;
  var bins = {}, vividCount = 0, sampleCount = 0;
  for (var py = y0; py < y0 + h0; py += stride) {
    for (var px = x0; px < x0 + w0; px += stride) {
      sampleCount++;
      var k = (py * PW + px) * 4;
      if (diffMin && !mxPixelEnMovimiento(dProc, fondoFull, k, diffMin)) continue;
      var rr = Math.min(255, dProc[k] * lG), gg = Math.min(255, dProc[k + 1] * lG), bb = Math.min(255, dProc[k + 2] * lG);
      var col = analizarColorVivo(rr, gg, bb);
      if (!col) continue;
      vividCount++;
      if (!bins[col.nombre]) bins[col.nombre] = { cnt: 0, r: 0, g: 0, b: 0 };
      bins[col.nombre].cnt++; bins[col.nombre].r += rr; bins[col.nombre].g += gg; bins[col.nombre].b += bb;
    }
  }
  var nombres = Object.keys(bins).sort(function(a, b){ return bins[b].cnt - bins[a].cnt; });
  if (!nombres.length) return { nombre: "", vividCount: 0, ratio: 0, sampleCount: sampleCount };
  var elegido = bins[nombres[0]];
  if (elegido.cnt < Math.max(4, Math.ceil(sampleCount * 0.004))) return { nombre: "", vividCount: vividCount, ratio: 0, sampleCount: sampleCount };
  return {
    nombre: nombres[0],
    nombres: nombres.filter(function(nombre) { return bins[nombre].cnt >= Math.max(4, Math.ceil(sampleCount * 0.004)); }),
    vividCount: vividCount,
    ratio: vividCount ? Math.round((elegido.cnt / vividCount) * 100) : 0,
    sampleCount: sampleCount,
    r: Math.round(elegido.r / elegido.cnt),
    g: Math.round(elegido.g / elegido.cnt),
    b: Math.round(elegido.b / elegido.cnt),
    count: elegido.cnt
  };
}

function colorDominanteDePixeles(pixeles) {
  var bins = {};
  for (var i = 0; i < pixeles.length; i++) {
    var px = pixeles[i], col = analizarColorVivo(px.r, px.g, px.b);
    if (!col) continue;
    if (!bins[col.nombre]) bins[col.nombre] = { cnt: 0 };
    bins[col.nombre].cnt++;
  }
  var nombres = Object.keys(bins).sort(function(a, b){ return bins[b].cnt - bins[a].cnt; });
  return nombres.length ? nombres[0] : "";
}

function actualizarColorVivo(dProc) {
  var r = cfg.roi || { x: 30, y: 15, w: 25, h: 65 };
  var x0 = Math.max(0, Math.floor((r.x / 100) * PW)), y0 = Math.max(0, Math.floor((r.y / 100) * PH));
  var w0 = Math.max(12, Math.min(PW - x0, Math.floor((r.w / 100) * PW))), h0 = Math.max(12, Math.min(PH - y0, Math.floor((r.h / 100) * PH)));
  var pL = cfg.perfilLuz || {}, lG = pL.lGain || 1.0, diffMin = Math.max(18, (cfg.pxDiff || 45) * 0.70);
  var col = colorDominantePorZona(dProc, x0, y0, w0, h0, diffMin, lG, 2);
  _colorVivoAnt = (col.nombres || []).slice(0, Math.max(1, Math.min(3, Number(cfg.nColores) || 1))).join(" + ");
  _ratioColorAnt = col.ratio;
}

function detectarColorVivoEnRoi(dProc, frames) {
  if (!fondoFull) return false;
  var r = cfg.roi || { x: 30, y: 15, w: 25, h: 65 };
  var x0 = Math.max(0, Math.floor((r.x / 100) * PW)), y0 = Math.max(0, Math.floor((r.y / 100) * PH));
  var w0 = Math.max(12, Math.min(PW - x0, Math.floor((r.w / 100) * PW))), h0 = Math.max(12, Math.min(PH - y0, Math.floor((r.h / 100) * PH)));
  var zona = interseccionPistaAnt(x0,y0,w0,h0);
  x0=zona.x; y0=zona.y; w0=zona.w; h0=zona.h;
  var pL = cfg.perfilLuz || {}, lG = pL.lGain || 1.0, diffMin = Math.max(18, (cfg.pxDiff || 45) * 0.70);
  var bins = {}, lista = frames && frames.length ? frames : [{ data: dProc }];
  for (var fi = 0; fi < lista.length; fi++) {
    var data = lista[fi].data || lista[fi];
    for (var py = y0; py < y0 + h0; py += 2) {
      for (var px = x0; px < x0 + w0; px += 2) {
        var k = (py * PW + px) * 4;
        if (!mxPixelEnMovimiento(data, fondoFull, k, diffMin)) continue;
        var col = analizarColorVivo(Math.min(255, data[k] * lG), Math.min(255, data[k + 1] * lG), Math.min(255, data[k + 2] * lG));
        if (!col) continue;
        var bin = bins[col.nombre];
        if (!bin) bin = bins[col.nombre] = { count: 0, rows: {} };
        bin.count++;
        bin.rows[py] = true;
      }
    }
  }
  return Object.keys(bins).some(function(name){ return bins[name].count >= 8 && Object.keys(bins[name].rows).length >= 3; });
}

function roiLibreParaActualizarFondo(dProc) {
  var r = cfg.roi || { x: 30, y: 15, w: 25, h: 65 };
  var x0 = Math.max(0, Math.floor((r.x / 100) * PW)), y0 = Math.max(0, Math.floor((r.y / 100) * PH));
  var w0 = Math.max(12, Math.min(PW - x0, Math.floor((r.w / 100) * PW))), h0 = Math.max(12, Math.min(PH - y0, Math.floor((r.h / 100) * PH)));
  var zona = interseccionPistaAnt(x0,y0,w0,h0);
  x0=zona.x; y0=zona.y; w0=zona.w; h0=zona.h;
  if (!w0 || !h0) return false;
  var diffMin = Math.max(18, (cfg.pxDiff || 45) * 0.70), lG = (cfg.perfilLuz || {}).lGain || 1.0;
  for (var y = y0; y < y0 + h0; y++) {
    for (var x = x0; x < x0 + w0; x++) {
      var k = (y * PW + x) * 4;
      if (Math.abs(dProc[k] - fondoFull[k]) + Math.abs(dProc[k + 1] - fondoFull[k + 1]) + Math.abs(dProc[k + 2] - fondoFull[k + 2]) >= diffMin ||
          analizarColorVivo(Math.min(255, dProc[k] * lG), Math.min(255, dProc[k + 1] * lG), Math.min(255, dProc[k + 2] * lG))) return false;
    }
  }
  return true;
}

function actualizarFondoSiQuieto(dProc, ahora, mezcla) {
  if (!cfg.autoCurva || _esSoloPilotoAnt) {
    if (roiLibreParaActualizarFondo(dProc)) actualizarFondoPistaAnt(dProc, mezcla);
    return;
  }
  var z = _limitesPistaAnt, cambios = 0, muestras = 0, limite = Math.max(18, (cfg.pxDiff || 45) * 0.7);
  var diferencia = [0,0,0], estable = 0;
  for (var y = z.y; y < z.y + z.h; y += 2) for (var x = z.x; x < z.x + z.w; x += 2) {
    var k = (y * PW + x) * 4;
    muestras++;
    for (var c = 0; c < 3; c++) diferencia[c] += dProc[k+c] - fondoFull[k+c];
    if (_escenaAnteriorFondo && Math.abs(dProc[k] - _escenaAnteriorFondo[k]) + Math.abs(dProc[k+1] - _escenaAnteriorFondo[k+1]) + Math.abs(dProc[k+2] - _escenaAnteriorFondo[k+2]) >= limite) estable++;
  }
  if (!muestras) { _fondoQuietoDesde = 0; return; }
  for (var canal=0; canal<3; canal++) diferencia[canal] /= muestras;
  for (var yy=z.y; yy<z.y+z.h; yy+=2) for (var xx=z.x; xx<z.x+z.w; xx+=2) {
    var j=(yy*PW+xx)*4;
    if (Math.abs(dProc[j]-fondoFull[j]-diferencia[0])+Math.abs(dProc[j+1]-fondoFull[j+1]-diferencia[1])+Math.abs(dProc[j+2]-fondoFull[j+2]-diferencia[2]) >= limite) cambios++;
  }
  if (!_escenaAnteriorFondo) _escenaAnteriorFondo = new Uint8ClampedArray(dProc.length);
  _escenaAnteriorFondo.set(dProc);
  if (cambios / muestras >= 0.005 || estable / muestras >= 0.005) { _fondoQuietoDesde = 0; return; }
  if (!_fondoQuietoDesde) _fondoQuietoDesde = ahora;
  if (ahora - _fondoQuietoDesde >= 2000) actualizarFondoPistaAnt(dProc, mezcla);
}

function compensarExposicionAnt(dProc) {
  if (!_cruceOcupado || !fondoFull) return;
  var z = _limitesPistaAnt, muestras = [], canales = [[], [], []];
  for (var y = z.y; y < z.y + z.h; y += 6) for (var x = z.x; x < z.x + z.w; x += 6) {
    var k = (y * PW + x) * 4, dif = [dProc[k] - fondoFull[k], dProc[k + 1] - fondoFull[k + 1], dProc[k + 2] - fondoFull[k + 2]];
    muestras.push(dif);
    for (var c = 0; c < 3; c++) canales[c].push(dif[c]);
  }
  if (muestras.length < 20) return;
  var mediana = canales.map(function(valores) { valores.sort(function(a, b) { return a - b; }); return valores[Math.floor(valores.length / 2)]; });
  if (Math.abs(mediana[0]) + Math.abs(mediana[1]) + Math.abs(mediana[2]) < 18) return;
  var uniformes = muestras.filter(function(d) {
    return Math.abs(d[0] - mediana[0]) + Math.abs(d[1] - mediana[1]) + Math.abs(d[2] - mediana[2]) < 18;
  }).length;
  if (uniformes / muestras.length < 0.8) return;
  for (var yy = z.y; yy < z.y + z.h; yy++) for (var xx = z.x; xx < z.x + z.w; xx++) {
    var j = (yy * PW + xx) * 4;
    for (var cc = 0; cc < 3; cc++) fondoFull[j + cc] = Math.max(0, Math.min(255, fondoFull[j + cc] + mediana[cc]));
  }
}

var _pasosPendientesAnt = [], _enviandoPasoAnt = false;
var _prefijoPasoAnt = "mx_antena_paso_v1_" + encodeURIComponent(FB) + "_";
function guardarPasoPendienteAnt(paso) {
  try {
    localStorage.setItem(paso.claveLocal, JSON.stringify(paso));
    return true;
  } catch (err) {
    reportarErrorRedAnt("No se pudo guardar el paso en el dispositivo; no cierres la antena", err);
    return false;
  }
}
function restaurarPasosPendientesAnt() {
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var clave = localStorage.key(i);
      if (clave.indexOf(_prefijoPasoAnt) !== 0) continue;
      try {
        var paso = JSON.parse(localStorage.getItem(clave));
        if (!paso || paso.claveLocal !== clave || !paso.datos || !paso.url) throw new Error("Paso local inválido: " + clave);
        _pasosPendientesAnt.push(paso);
      } catch (err) {
        reportarErrorRedAnt("No se pudo recuperar un paso guardado en el dispositivo", err);
      }
    }
    _pasosPendientesAnt.sort(function(a, b) { return Number(a.datos.ts) - Number(b.datos.ts); });
    enviarPasosPendientesAnt();
  } catch (err) {
    reportarErrorRedAnt("No se pudieron recuperar los pasos guardados en el dispositivo", err);
  }
}
function enviarPasosPendientesAnt() {
  if (_enviandoPasoAnt || !_pasosPendientesAnt.length) return;
  _enviandoPasoAnt = true;
  var paso = _pasosPendientesAnt[0];
  var archivar = paso.archivoUrl ? fetch(paso.archivoUrl, { method:"PUT", body:JSON.stringify(paso.datos) })
    .then(function(resp) {
      if (resp.status !== 403) return comprobarRespuestaAnt(resp, "Archivo del paso");
      return fetch(paso.archivoUrl, { cache:"no-store" }).then(function(lectura) {
        return Promise.resolve(comprobarRespuestaAnt(lectura, "Comprobar archivo del paso")).then(function() {
          return lectura.json();
        });
      }).then(function(guardado) {
        var claves = Object.keys(paso.datos).sort(), otras = guardado && Object.keys(guardado).sort();
        if (!otras || claves.length !== otras.length || claves.some(function(k, i) {
          return k !== otras[i] || paso.datos[k] !== guardado[k];
        })) throw new Error("No se pudo confirmar el archivo del paso; comprueba las reglas de Firebase");
      });
    }) : Promise.resolve();
  archivar.then(function() {
    return fetch(paso.url, { method:paso.cambios ? "PATCH" : "PUT", body:JSON.stringify(paso.cambios || paso.datos) });
  })
    .then(function(resp) { return comprobarRespuestaAnt(resp, "Paso"); })
    .then(function() {
      if (paso.claveLocal) {
        try { localStorage.removeItem(paso.claveLocal); }
        catch (err) { reportarErrorRedAnt("El paso se envió, pero no se pudo retirar de la cola local", err); }
      }
      _pasosPendientesAnt.shift(); _enviandoPasoAnt = false; enviarPasosPendientesAnt();
    }).catch(function(err) {
      reportarErrorRedAnt("No se pudo enviar el paso; reintentando", err);
      _enviandoPasoAnt = false; setTimeout(enviarPasosPendientesAnt, 2000);
    });
}
function participantesDorsalAnt() {
  if (!esRadarIndependienteAnt() && cfg.estado === "WARMUP") return _pilotosAnt;
  return !esRadarIndependienteAnt() && salaCache.monitor && salaCache.monitor.participantes ? salaCache.monitor.participantes : _pilotosAnt;
}
function pilotoPorDorsalAnt(dorsal, inscritos) {
  if (!/^\d{1,3}$/.test(String(dorsal || ""))) return "";
  var participantes = inscritos || participantesDorsalAnt(), numero = Number(dorsal);
  var ids = Object.keys(participantes || {}).filter(function(id) {
    var p = participantes[id], valor = p && String(p.dorsal == null ? "" : p.dorsal).replace(/^#/, "").trim();
    return p && /^\d{1,3}$/.test(valor) && Number(valor) === numero && p.situacion !== "DESCALIFICADO";
  });
  return ids.length === 1 ? ids[0] : "";
}
function imagenDorsalAnt(frame) {
  var fuente = frame && frame.canvas;
  if (!fuente || !fuente.width || !fuente.height) throw new Error("No hay una imagen disponible para leer el dorsal.");
  var zona = frame.zona || _zonaPistaAnt;
  var z = { x:Math.ceil(zona.left*PW/100), y:Math.ceil(zona.top*PH/100),
    w:Math.floor(zona.right*PW/100)-Math.ceil(zona.left*PW/100), h:Math.floor(zona.bottom*PH/100)-Math.ceil(zona.top*PH/100) };
  var b = frame.bounds || z;
  var margenX = Math.max(4, Math.round(b.w * 0.15)), margenY = Math.max(4, Math.round(b.h * 0.15));
  var x0 = Math.max(z.x, b.x - margenX), y0 = Math.max(z.y, b.y - margenY);
  var x1 = Math.min(z.x + z.w, b.x + b.w + margenX), y1 = Math.min(z.y + z.h, b.y + b.h + margenY);
  if (x1 <= x0 || y1 <= y0) throw new Error("La zona de la moto no es válida para leer el dorsal.");
  var sx = Math.floor(x0 * fuente.width / PW), sy = Math.floor(y0 * fuente.height / PH);
  var sw = Math.max(1, Math.ceil(x1 * fuente.width / PW) - sx), sh = Math.max(1, Math.ceil(y1 * fuente.height / PH) - sy);
  var lienzo = document.createElement("canvas");
  lienzo.width = sw; lienzo.height = sh;
  lienzo.getContext("2d").drawImage(fuente, sx, sy, sw, sh, 0, 0, sw, sh);
  return lienzo.toDataURL("image/png");
}
function leerDorsalAnt(frame) {
  try { return mxDorsalLocal.leer(imagenDorsalAnt(frame)); }
  catch (err) { return Promise.reject(err); }
}
function prepararImagenDorsalAnt(frame) {
  try { return imagenDorsalAnt(frame); }
  catch (err) { reportarErrorRedAnt("No se pudo preparar la lectura del dorsal", err); return ""; }
}
function congelarFotogramaAnt(frame) {
  if (frame.fotoPico) return frame;
  var canvas = document.createElement("canvas");
  canvas.width = frame.canvas.width; canvas.height = frame.canvas.height;
  canvas.getContext("2d").drawImage(frame.canvas, 0, 0);
  return { canvas:canvas, data:new Uint8ClampedArray(frame.data), ts:frame.ts, monoTs:frame.monoTs, tsCaptura:frame.ts, retardoMs:frame.retardoMs, fotoPico:true,
    zona:mxZonaPista.copiar(_zonaPistaAnt), orientacion:cfg.orientacion, posX:(cfg.roi && cfg.roi.posX) || 50, modoPaso:cfg.modoDet };
}
function guardarDorsalFotoAnt(imagen, ts, inscritos) {
  mxDorsalLocal.leer(imagen).then(function(dorsal) {
    return mxTransaccionFirebase(FB_FF, function(foto) {
      if (!foto || foto.antId !== "ant_2" || Number(foto.ts) !== Number(ts)) return undefined;
      foto.dorsalEstado = dorsal ? "detectado" : "no_detectado";
      if (dorsal) {
        foto.dorsal = dorsal;
        var id = pilotoPorDorsalAnt(dorsal, inscritos);
        if (id && !foto.pid) foto.pid = id;
        else if (id && foto.pid !== id && !foto.asignacionManual) foto.dorsalConflicto = true;
      }
      return foto;
    });
  }).catch(function(err) {
    reportarErrorRedAnt("No se pudo leer o guardar el dorsal local", err);
    mxTransaccionFirebase(FB_FF, function(foto) {
      if (!foto || foto.antId !== "ant_2" || Number(foto.ts) !== Number(ts)) return undefined;
      foto.dorsalEstado = "error"; return foto;
    }).catch(function(error) { reportarErrorRedAnt("No se pudo comunicar el error de dorsal", error); });
  });
}
function guardarDorsalMuestraAnt(imagen, clave, ts) {
  mxDorsalLocal.leer(imagen).then(function(dorsal) {
    return mxTransaccionFirebase(FB_WU + "/" + encodeURIComponent(clave) + ".json", function(captura) {
      if (!captura || captura.antId !== "ant_2" || Number(captura.ts) !== Number(ts)) return undefined;
      captura.dorsalEstado = dorsal ? "detectado" : "no_detectado";
      if (dorsal) captura.dorsal = dorsal;
      return captura;
    });
  }).catch(function(err) {
    reportarErrorRedAnt("No se pudo leer el dorsal de la muestra", err);
    mxTransaccionFirebase(FB_WU + "/" + encodeURIComponent(clave) + ".json", function(captura) {
      if (!captura || Number(captura.ts) !== Number(ts)) return undefined;
      captura.dorsalEstado = "error"; return captura;
    }).catch(function(error) { reportarErrorRedAnt("No se pudo comunicar el error de la muestra", error); });
  });
}
function emitirPaso(pid, sinFf, frame, lectura) {
  var tsPaso = frame && frame.ts ? Number(frame.ts) : ahoraSrv();
  var retardoAplicadoMs = frame && Number.isFinite(Number(frame.retardoMs)) ? Number(frame.retardoMs) : cfg.retardoMs;
  var cierreTs = Number((salaCache.monitor && salaCache.monitor.cierreTs) || salaCache.cierreTs) || 0;
  if (cierreTs && tsPaso > cierreTs) return;
  if (!frame || !frame.ocrDiferido) reiniciarFotogramas();
  var puestoAuxiliar = antId === "radar" || esRadarIndependienteAnt() || /^sector_\d+$/.test(antId);
  pasos++;
  if (!_esSoloPilotoAnt) { mxBeep(940, 110); vibrar([35, 30, 35]); }
  var lapLocal = _ultPasoLocalTs ? (tsPaso - _ultPasoLocalTs) : 0;
  _ultPasoLocalTs = Math.max(_ultPasoLocalTs || 0, tsPaso);
  _ultTxtAnt = pid ? "PASO: " + pid : "PASO DETECTADO"; _ultTxtTs = tsPaso;
  if (_esSoloPilotoAnt) {
    window.parent.postMessage({ tipo: "mx-solo-antena", paso: pasos, monoTs: frame && frame.monoTs }, location.origin);
    return;
  }
  var colorData = lectura ? {
    colorNom: lectura.colNom || "",
    colorRatio: Number(lectura.colorRatio) || 0,
    colorSaturation: Number(lectura.colorSaturation) || 0,
    colorArea: Number(lectura.colorArea) || 0,
    colorQuality: Number(lectura.colorQuality) || 0
  } : {};
  var datosPaso = Object.assign({ ts: tsPaso, antId: antId, antNom: antNom, modo: frame && frame.modoPaso || cfg.modoDet, pilotoUid: pid || "", pasos: pasos }, colorData);
  if (cfg.estado === "WARMUP" && salaCache.warmupMonitor) datosPaso.sesionWarmup = String(salaCache.warmupMonitor.id);
  else if (salaCache.monitor && salaCache.monitor.id) datosPaso.sesionMonitor = String(salaCache.monitor.id);
  if (_esAmistosaAnt && salaCache.heatId) datosPaso.sesionAmistosa = String(salaCache.heatId);
  var idPaso = "paso_" + antId + "_" + tsPaso + "_" + Math.random().toString(36).slice(2, 10);
  var cambios = {}; cambios[antId] = datosPaso; cambios[idPaso] = datosPaso;
  var pasoPendiente = { url:FB + "/eventos.json", archivoUrl:FB + "/pasos_crono/" + idPaso + ".json", datos:datosPaso, cambios:cambios, claveLocal:_prefijoPasoAnt + idPaso };
  guardarPasoPendienteAnt(pasoPendiente);
  _pasosPendientesAnt.push(pasoPendiente);
  enviarPasosPendientesAnt();
  enviarTelemetria();
  if (!sinFf && !puestoAuxiliar) {
    try {
      var fotoFuente = frame && frame.fotoPico ? frame.canvas : document.getElementById("vid");
      if (!fotoFuente || (!(frame && frame.fotoPico) && fotoFuente.readyState < 2)) throw new Error("La cámara no dispone de un fotograma para la Foto-Finish.");
      var fotoAncho = frame && frame.fotoPico ? fotoFuente.width : fotoFuente.videoWidth, fotoAlto = frame && frame.fotoPico ? fotoFuente.height : fotoFuente.videoHeight;
      if (!fotoAncho || !fotoAlto) throw new Error("La cámara no dispone de un fotograma para la Foto-Finish.");
      var tsCaptura = frame && frame.tsCaptura ? frame.tsCaptura : ahoraSrv();
      var retrasoCaptura = frame && frame.fotoPico ? Math.max(0, tsCaptura - tsPaso) : (frame && frame.monoTs ? Math.max(0, Math.round(performance.timeOrigin + performance.now() - frame.monoTs)) : 0);
      var zonaFoto = frame && frame.zona || _zonaPistaAnt;
      var sx = Math.ceil(fotoAncho * zonaFoto.left / 100), sy = Math.ceil(fotoAlto * zonaFoto.top / 100);
      var sw = Math.floor(fotoAncho * zonaFoto.right / 100) - sx, sh = Math.floor(fotoAlto * zonaFoto.bottom / 100) - sy;
      if (sw <= 0 || sh <= 0) throw new Error("La zona de pista es demasiado pequeña para la Foto-Finish.");
      var escala = Math.min(1, 1024 / Math.max(sw, sh));
      _cnvFf.width = Math.max(1, Math.round(sw * escala)); _cnvFf.height = Math.max(1, Math.round(sh * escala));
      _cnvZonaFoto.width = sw; _cnvZonaFoto.height = sh;
      _ctxZonaFoto.drawImage(fotoFuente, sx, sy, sw, sh, 0, 0, sw, sh);
      _ctxFf.drawImage(_cnvZonaFoto, 0, 0, _cnvFf.width, _cnvFf.height);
      _cnvZonaFoto.width = _cnvZonaFoto.height = 1;
      _ctxFf.fillStyle = "rgba(255,42,42,0.8)";
      var pLine = frame && frame.posX || (cfg.roi && cfg.roi.posX) || 50, orientacionFoto = frame && frame.orientacion || cfg.orientacion;
      var posicionLinea = orientacionFoto === "H" ? (pLine * fotoAlto / 100 - sy) / sh : (pLine * fotoAncho / 100 - sx) / sw;
      if (posicionLinea >= 0 && posicionLinea <= 1) {
        if (orientacionFoto === "H") _ctxFf.fillRect(0, Math.round(posicionLinea * _cnvFf.height) - 1, _cnvFf.width, 2);
        else _ctxFf.fillRect(Math.round(posicionLinea * _cnvFf.width) - 1, 0, 2, _cnvFf.height);
      }
      var datosFoto = Object.assign({ ts: tsPaso, tsCaptura: tsCaptura, retrasoCapturaMs: retrasoCaptura, retardoMs: retardoAplicadoMs, antId:antId, antNom: antNom, pid: pid || "", modo: datosPaso.modo, img: codificarCapturaNitida(_cnvFf) }, colorData);
      if (antId === "ant_2") {
        datosFoto.dorsalEstado = frame && frame.dorsal ? "detectado" : "analizando";
        if (frame && frame.dorsal) datosFoto.dorsal = frame.dorsal;
      }
      var imagenOcr = antId === "ant_2" && frame && !frame.dorsal ? prepararImagenDorsalAnt(frame) : "";
      var inscritosFoto = imagenOcr ? Object.assign({}, participantesDorsalAnt()) : null;
      if (antId === "ant_2" && !imagenOcr && !(frame && frame.dorsal)) datosFoto.dorsalEstado = "error";
      mxTransaccionFirebase(FB_FF, function(actual) {
        return actual && Number(actual.ts) > tsPaso ? undefined : datosFoto;
      }).then(function(guardada){
          if (guardada && imagenOcr) guardarDorsalFotoAnt(imagenOcr, tsPaso, inscritosFoto);
        }).catch(function(err){ reportarErrorRedAnt("No se pudo enviar la foto", err); });
    } catch (e) { reportarErrorRedAnt("No se pudo preparar la Foto-Finish", e); }
  }
  if (!puestoAuxiliar && !pid && antNom.indexOf("SOLO") >= 0) {
    if (lapLocal >= 1500) {
      hablarAnt("Vuelta " + Math.max(1, pasos - 1) + ", " + fmtVoz(lapLocal), false, 2);
      mostrarAvisoAnt("🔊 Vuelta: " + fmt(lapLocal));
    } else hablarAnt("Paso " + pasos + ", crono iniciado", false);
  }
  document.getElementById("txtOledEst").textContent = "PASOS: " + pasos + " (DOBLE TOQUE)";
}
if (!_esSoloPilotoAnt) restaurarPasosPendientesAnt();

function extraerColores(dProc, x0, y0, w0, h0, soloMov, diffMin, lG, frames) {
  var zona = interseccionPistaAnt(x0,y0,w0,h0);
  x0=zona.x; y0=zona.y; w0=zona.w; h0=zona.h;
  var bins = {}, cnt = 0, lista = frames && frames.length ? frames : [{ data: dProc }];
  for (var fi = 0; fi < lista.length; fi++) {
    var data = lista[fi].data || lista[fi];
    for (var py = y0; py < y0 + h0; py++) {
      for (var px = x0; px < x0 + w0; px++) {
        var k = (py * PW + px) * 4;
        if (soloMov && !mxPixelEnMovimiento(data, fondoFull, k, diffMin)) continue;
        var rr = Math.min(255, data[k] * lG), gg = Math.min(255, data[k + 1] * lG), bb = Math.min(255, data[k + 2] * lG);
        var vivo = analizarColorVivo(rr, gg, bb); if (!vivo) continue;
        var peso = fi === 0 && lista.length > 1 ? 2 : 1;
        cnt += peso;
        if (!bins[vivo.nombre]) bins[vivo.nombre] = { cnt: 0, r: 0, g: 0, b: 0 };
        bins[vivo.nombre].cnt += peso; bins[vivo.nombre].r += rr * peso; bins[vivo.nombre].g += gg * peso; bins[vivo.nombre].b += bb * peso;
      }
    }
  }
  var lista = Object.keys(bins).map(function(k) {
    var o = bins[k], n = o.cnt, r0 = Math.round(o.r / n), g0 = Math.round(o.g / n), b0 = Math.round(o.b / n), lb = rgbLab(r0, g0, b0);
    return {
      cnt: n, r: r0, g: g0, b: b0, zona: "CAR", hex: "rgb(" + r0 + "," + g0 + "," + b0 + ")",
      lab: { L: Math.round(lb.L * 100) / 100, a: Math.round(lb.a * 100) / 100, b: Math.round(lb.b * 100) / 100 },
      nom: k
    };
  }).sort(function(a, b) { return b.cnt - a.cnt; });
  var minimo = Math.max(4, Math.ceil(w0 * h0 * 0.001));
  return { cnt: cnt, colores: lista.filter(function(c){ return c.cnt >= minimo; }).slice(0, Math.max(1, Math.min(3, Number(cfg.nColores) || 1))) };
}

function codificarCapturaNitida(canvas) {
  return mxFotoFirebase(canvas,canvas.width,canvas.height);
}

function recortarCapturaColor(frame, cropRect) {
  var fuente = (frame && frame.canvas) || _cnv, ancho = fuente.width || 384, alto = fuente.height || 216;
  var sx = Math.ceil(Math.max(cropRect.x, _zonaPistaAnt.left) * ancho / 100);
  var sy = Math.ceil(Math.max(cropRect.y, _zonaPistaAnt.top) * alto / 100);
  var sw = Math.floor(Math.min(cropRect.x + cropRect.w, _zonaPistaAnt.right) * ancho / 100) - sx;
  var sh = Math.floor(Math.min(cropRect.y + cropRect.h, _zonaPistaAnt.bottom) * alto / 100) - sy;
  if (sw <= 0 || sh <= 0) throw new Error("La captura de color no coincide con la zona de pista.");
  var escala = 360 / Math.max(sw, sh);
  _cnvWu.width = Math.max(1, Math.round(sw * escala)); _cnvWu.height = Math.max(1, Math.round(sh * escala));
  _ctxWu.drawImage(fuente, sx, sy, sw, sh, 0, 0, _cnvWu.width, _cnvWu.height);
  return codificarCapturaNitida(_cnvWu);
}

function procesarCapturaColor(dProc, frame, soloPrueba, frames) {
  var ts = ahoraSrv();
  if ((!soloPrueba && _wuBusy) || (ts - _ultWuTs) < 1100) return;
  _ultWuTs = ts;
  var dCaptura = (frame && frame.data) || dProc;
  var r = cfg.roi || { x: 30, y: 15, w: 25, h: 65 }, pLine = r.posX || 50;
  var rx0 = Math.max(0, Math.floor((r.x / 100) * PW)), ry0 = Math.max(0, Math.floor((r.y / 100) * PH));
  var rw = Math.max(14, Math.min(PW - rx0, Math.floor((r.w / 100) * PW))), rh = Math.max(14, Math.min(PH - ry0, Math.floor((r.h / 100) * PH)));
  var pL = cfg.perfilLuz || {}, lG = pL.lGain || 1.0, diffMin = Math.max(16, (cfg.pxDiff || 45) * 0.60);

  var cropRect = { x: r.x, y: r.y, w: r.w, h: r.h };
  var res = extraerColores(dCaptura, rx0, ry0, rw, rh, true, diffMin, lG, frames);
  if (res.cnt < 4 || !res.colores.length) {
    if (cfg.orientacion === "H") {
      var yL = Math.max(0, Math.min(PH - 36, Math.floor((pLine / 100) * PH) - 18));
      cropRect = { x: 15, y: Math.round((yL / PH) * 100), w: 70, h: 34 };
      res = extraerColores(dCaptura, Math.floor(PW * 0.15), yL, Math.floor(PW * 0.70), 36, true, diffMin, lG, frames);
    } else {
      var xL = Math.max(0, Math.min(PW - 48, Math.floor((pLine / 100) * PW) - 24));
      cropRect = { x: Math.round((xL / PW) * 100), y: 12, w: 26, h: 76 };
      res = extraerColores(dCaptura, xL, Math.floor(PH * 0.12), 48, Math.floor(PH * 0.76), true, diffMin, lG, frames);
    }
  }
  if (!res.colores.length) {
    document.getElementById("lblEstado").textContent = soloPrueba ? "🧪 TEST: SIN COLOR VIVO" : "⚠️ SIN COLOR VIVO — NO GUARDADO";
    document.getElementById("lblEstado").style.color = "#ffa94d";
    if (soloPrueba) { _ultTxtAnt = "TEST: SIN COLOR"; _ultTxtTs = ts; enviarTelemetria(); }
    return;
  }
  var necesarios = Math.max(1, Math.min(3, Number(cfg.nColores) || 1));
  var colNom = res.colores.map(function(c){ return c.nom; }).join(" + ");
  if (res.colores.length < necesarios) {
    document.getElementById("lblEstado").textContent = "⚠️ " + colNom + " (" + res.colores.length + "/" + necesarios + " colores) — NO GUARDADO";
    document.getElementById("lblEstado").style.color = "#ffa94d";
    _ultTxtAnt = "FALTAN COLORES: " + res.colores.length + "/" + necesarios; _ultTxtTs = ts;
    enviarTelemetria();
    return;
  }
  document.getElementById("lblEstado").textContent = soloPrueba ? ("🧪 TEST: " + colNom) : ("🎨 DETECTADO: " + colNom);
  document.getElementById("lblEstado").style.color = soloPrueba ? "#b197fc" : "#0dcaf0";
  if (soloPrueba) {
    _ultTxtAnt = "TEST: " + colNom; _ultTxtTs = ts;
    mostrarAvisoAnt("🧪 Test color: " + colNom);
    hablarAnt("Color " + colNom.toLowerCase(), false);
    enviarTelemetria();
    if (cfg.calibracionVivo && !_wuBusy) {
      try {
        var muestraViva = { ts: ts, antId: antId, antNom: antNom, fuente: "VIVO", colorNom: colNom, img: recortarCapturaColor(frame, cropRect), colores: res.colores };
        var claveViva = "vivo_" + antId + "_" + ts, ocrVivo = antId === "ant_2" && frame ? prepararImagenDorsalAnt(frame) : "";
        if (ocrVivo) muestraViva.dorsalEstado = "analizando";
        _wuBusy = true;
        fetch(FB_WU + "/" + claveViva + ".json", {
          method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(muestraViva)
        }).then(function(resp) {
          if (!resp.ok) throw new Error("HTTP " + resp.status);
          if (ocrVivo) guardarDorsalMuestraAnt(ocrVivo, claveViva, ts);
          mostrarAvisoAnt("✅ Muestra de TEST guardada para calibración");
        }).catch(function(err) {
          reportarErrorRedAnt("No se pudo guardar la muestra de TEST", err);
        }).finally(function() { _wuBusy = false; });
      } catch (eV) {
        _wuBusy = false;
        reportarErrorRedAnt("No se pudo preparar la muestra de TEST", eV);
      }
    }
    return;
  }
  hablarAnt("Color " + colNom.toLowerCase(), false);

  try {
    var claveWu = antId + "_" + ts, ocrWu = antId === "ant_2" && frame ? prepararImagenDorsalAnt(frame) : "";
    var muestraWu = { ts: ts, antId: antId, antNom: antNom, colorNom: colNom, img: recortarCapturaColor(frame, cropRect), colores: res.colores };
    if (ocrWu) muestraWu.dorsalEstado = "analizando";
    var payload = JSON.stringify(muestraWu);

    _wuBusy = true;
    mostrarAvisoAnt("⏳ Enviando " + colNom + " a Direccion...");
    var ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
    var tOut = setTimeout(function() { if (ctrl) ctrl.abort(); }, 7000);

    fetch(FB_WU + "/" + claveWu + ".json", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: payload,
      signal: ctrl ? ctrl.signal : undefined
    }).then(function(resp) {
      clearTimeout(tOut);
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      if (ocrWu) guardarDorsalMuestraAnt(ocrWu, claveWu, ts);
      _wuBusy = false;
      _ultTxtAnt = "WU:" + colNom;
      _ultTxtTs = ahoraSrv();
      enviarTelemetria();
      mxBeep(720, 90);
      document.getElementById("lblEstado").textContent = "✅ ENVIADO: " + colNom;
      document.getElementById("lblEstado").style.color = "#00e676";
      mostrarAvisoAnt("✅ Enviado a Direccion: " + colNom);
    }).catch(function(err) {
      clearTimeout(tOut);
      _wuBusy = false;
      _ultWuTs = 0;
      _ultTxtAnt = "Err:" + ((err && err.message) || "WU");
      _ultTxtTs = ahoraSrv();
      enviarTelemetria();
      var msgErr = (err && err.name === "AbortError") ? "Tiempo agotado (7s)" : ((err && err.message) || "Red");
      document.getElementById("lblEstado").textContent = "❌ ERROR ENVIO: " + msgErr;
      document.getElementById("lblEstado").style.color = "#ff4d5e";
      mostrarAvisoAnt("❌ Error Firebase Warm-Up: " + msgErr);
      hablarAnt("Error al enviar captura", false);
    });
  } catch (e) {
    _wuBusy = false;
    _ultWuTs = 0;
    mostrarAvisoAnt("❌ Error preparando captura: " + (e.message || e));
  }
}

function obtenerFirmasPiloto(gObj, pid) {
  var g = gObj[pid]; if (!g) return [];
  var md = cfg.estado === "WARMUP" ? "HIBRIDO" : cfg.modoDet;
  var recopilar = function(firmas) {
    var validas = function(lista) {
      return Array.isArray(lista) ? lista.filter(function(it){ return it && Array.isArray(it.colores) && it.colores.length >= Math.max(1, Math.min(3, Number(cfg.nColores) || 1)); }).map(function(it){ return it.colores; }) : [];
    };
    var propias = validas(firmas[antId]), otras = [];
    if (propias.length) return propias;
    Object.keys(firmas).forEach(function(k){ otras = otras.concat(validas(firmas[k])); });
    return otras;
  };
  var warmup = recopilar(g.firmasWarmup || {}), vivo = recopilar(g.firmasVivo || {});
  var garaje = Array.isArray(g.colores) && g.colores.length >= Math.max(1, Math.min(3, Number(cfg.nColores) || 1)) ? [g.colores] : [];
  if (md === "GAR" || md === "CAR") return garaje;
  if (md === "WARMUP") return warmup;
  var orden = cfg.prioridadColor === "GARAJE" ? [garaje, warmup, vivo]
    : (cfg.prioridadColor === "VIVO" ? [vivo, warmup, garaje] : [warmup, vivo, garaje]);
  for (var i = 0; i < orden.length; i++) if (orden[i].length) return orden[i];
  return [];
}

function evaluarRoiColor(dProc, frames) {
  if (!fondoFull || fondoFull.length !== dProc.length) return { pid: "", colNom: "", info: "Fondo no calibrado" };
  var monitorActivo = salaCache.monitor && salaCache.monitor.estado === "ACTIVO";
  var modoEstricto = cfg.modoColor === "ESTRICTO" && monitorActivo && !_esSoloPilotoAnt && !esRadarIndependienteAnt() && antId !== "radar";
  var participantesEstricto = monitorActivo && salaCache.monitor.participantes &&
    typeof salaCache.monitor.participantes === "object" ? salaCache.monitor.participantes : null;
  if (modoEstricto && !participantesEstricto)
    return { pid:"", candidatos:0, colNom:"", info:"Sin participantes inscritos en la manga" };
  var r = cfg.roi || { x: 30, y: 15, w: 25, h: 65 }, pLine = r.posX || 50;
  var rx0 = Math.max(0, Math.floor((r.x / 100) * PW)), ry0 = Math.max(0, Math.floor((r.y / 100) * PH));
  var rw = Math.max(12, Math.min(PW - rx0, Math.floor((r.w / 100) * PW))), rh = Math.max(12, Math.min(PH - ry0, Math.floor((r.h / 100) * PH)));
  var pL = cfg.perfilLuz || {}, lG = pL.lGain || 1.0, dEMax = pL.deltaE || 22;
  var diffMin = Math.max(18, (cfg.pxDiff || 45) * 0.70), fg = [], sampleArea = 0;
  var listaFrames = frames && frames.length ? frames : [{ data: dProc }];

  var recogerFg = function(x0, y0, w0, h0) {
    var mY = y0 + Math.floor(h0 * 0.48);
    var zona = interseccionPistaAnt(x0,y0,w0,h0);
    x0=zona.x; y0=zona.y; w0=zona.w; h0=zona.h;
    var out = [];
    sampleArea = Math.ceil(w0 / 2) * Math.ceil(h0 / 2) * (listaFrames.length > 1 ? listaFrames.length + 1 : 1);
    for (var fi = 0; fi < listaFrames.length; fi++) {
      var data = listaFrames[fi].data || listaFrames[fi];
      for (var py = y0; py < y0 + h0; py += 2) {
        for (var px = x0; px < x0 + w0; px += 2) {
          var k = (py * PW + px) * 4;
          if (!mxPixelEnMovimiento(data, fondoFull, k, diffMin)) continue;
          var rr = Math.min(255, data[k] * lG), gg = Math.min(255, data[k + 1] * lG), bb = Math.min(255, data[k + 2] * lG);
          var lb = rgbLab(rr, gg, bb);
          var colorVivo = analizarColorVivo(rr, gg, bb);
          if (!colorVivo) {
            var maxRgb = Math.max(rr, gg, bb), minRgb = Math.min(rr, gg, bb);
            if (!modoEstricto || maxRgb < 140 || maxRgb - minRgb > 65) continue;
            colorVivo = { nombre:"NEUTRO", s:maxRgb ? (maxRgb - minRgb) / maxRgb : 0 };
          }
          out.push({ r: rr, g: gg, b: bb, lb: lb, ch: Math.sqrt(lb.a * lb.a + lb.b * lb.b), hue: Math.atan2(lb.b, lb.a), hsvHue: colorVivo.h, colorNom: colorVivo.nombre, saturation: colorVivo.s, zn: (py < mY) ? "SUP" : "INF", fila: py, peso: fi === 0 && listaFrames.length > 1 ? 2 : 1 });
        }
      }
    }
    return out;
  };

  fg = cfg.autoCurva && !_esSoloPilotoAnt ? recogerFg(_limitesPistaAnt.x, _limitesPistaAnt.y, _limitesPistaAnt.w, _limitesPistaAnt.h) : recogerFg(rx0, ry0, rw, rh);
  if (fg.length < 8) {
    if (cfg.orientacion === "H") fg = recogerFg(Math.floor(PW * 0.15), Math.max(0, Math.min(PH - 36, Math.floor((pLine / 100) * PH) - 18)), Math.floor(PW * 0.70), 36);
    else fg = recogerFg(Math.max(0, Math.min(PW - 48, Math.floor((pLine / 100) * PW) - 24)), Math.floor(PH * 0.12), 48, Math.floor(PH * 0.76));
  }
  if (fg.length < 8 || new Set(fg.map(function(px) { return px.fila; })).size < 3) return { pid: "", colNom: "", info: "FG:" + fg.length + "px (muy poco)" };

  var conteoColores = {}, totalPeso = 0, pesoSuperior = 0, pesoInferior = 0;
  fg.forEach(function(px) {
    conteoColores[px.colorNom] = (conteoColores[px.colorNom] || 0) + px.peso;
    totalPeso += px.peso;
    if (px.zn === "SUP") pesoSuperior += px.peso;
    else pesoInferior += px.peso;
  });
  var minimoVisto = Math.max(2, Math.round(totalPeso * 0.02));
  var coloresVistos = Object.keys(conteoColores).filter(function(nombre) { return conteoColores[nombre] >= minimoVisto; }).sort(function(a, b) { return conteoColores[b] - conteoColores[a]; })
    .slice(0, Math.max(1, Math.min(3, Number(cfg.nColores) || 1)));
  var colVisto = coloresVistos[0];
  var nombresVistos = coloresVistos.join(" + ");
  if (!colVisto) return { pid: "", colNom: "", info: "Sin color vivo en el tunel" };
  var colCount = 0, saturationTotal = 0;
  for (var ci0 = 0; ci0 < fg.length; ci0++) {
    if (fg[ci0].colorNom === colVisto) { colCount += fg[ci0].peso; saturationTotal += fg[ci0].saturation * fg[ci0].peso; }
  }
  var colorRatio = totalPeso ? Math.round((colCount / totalPeso) * 100) : 0;
  var colorSaturation = colCount ? Math.round((saturationTotal / colCount) * 100) : 0;
  var colorArea = sampleArea ? Math.round((colCount / sampleArea) * 1000) / 10 : 0;
  var colorQuality = colorSaturation * colorArea;
  var colorMeta = { colNom: nombresVistos, colorRatio: colorRatio, colorSaturation: colorSaturation, colorArea: colorArea, colorQuality: colorQuality };

  var gObj = cfg.garajes || {}, registrados = modoEstricto ? participantesEstricto : participantesDorsalAnt();
  var ks = Object.keys(gObj).filter(function(id) {
    var participante = registrados && registrados[id];
    return modoEstricto ? !!(participante && participante.situacion !== "DESCALIFICADO") :
      (_esSoloPilotoAnt || !!participante);
  });
  if (!ks.length) return { pid: "", info: "VEO: " + nombresVistos + " | Sin garajes en sala", colorRatio: colorRatio, colorSaturation: colorSaturation, colorArea: colorArea, colorQuality: colorQuality, colNom: nombresVistos };

  var proporcion = sampleArea ? fg.length / sampleArea : 0;
  var factorTamano = cfg.autoCurva && !_esSoloPilotoAnt ? Math.max(0.65, Math.min(1, proporcion / 0.04)) : 1;
  var reqCols = Number(cfg.nColores || 1), minRatio = Math.max(modoEstricto ? 0.72 : 0.06, (cfg.colorPct || 0.25) * 0.30 * factorTamano), minPxPorColor = Math.max(cfg.autoCurva ? 5 : 8, Math.round(fg.length * 0.02));
  var usarZonas = (reqCols > 1), bestPid = "", bestScore = 0, bestDiag = "", candidatos = {};

  for (var i = 0; i < ks.length; i++) {
    var pid = ks[i], firmas = obtenerFirmasPiloto(gObj, pid);
    for (var f = 0; f < firmas.length; f++) {
      var sig = firmas[f]; if (!sig.length) continue;
      var sigMeta = [], hasChromaticSig = false;
      for (var sc0 = 0; sc0 < sig.length; sc0++) {
        var cS = sig[sc0], rS = parseRgb(cS), vivoS = analizarColorVivo(rS.r, rS.g, rS.b);
        var maxSig = Math.max(rS.r, rS.g, rS.b), minSig = Math.min(rS.r, rS.g, rS.b);
        var firmaNeutra = modoEstricto && maxSig >= 140 && maxSig - minSig <= 65;
        if (!vivoS && !firmaNeutra) continue;
        var lS = cS.lab || rgbLab(rS.r, rS.g, rS.b), chS = Math.sqrt(lS.a * lS.a + lS.b * lS.b);
        if (vivoS) hasChromaticSig = true;
        sigMeta.push({ zona: cS.zona || "CAR", lb: lS, ch: chS, hue: Math.atan2(lS.b, lS.a) });
      }
      if (sigMeta.length < reqCols) continue;
      var hitC = new Array(sigMeta.length).fill(0), filasC = sigMeta.map(function() { return {}; }), totH = 0, hitSuperior = 0, hitInferior = 0;

      for (var p = 0; p < fg.length; p++) {
        var px = fg[p];
        for (var ci = 0; ci < sigMeta.length; ci++) {
          var sm = sigMeta[ci], z0 = sm.zona;
          if (usarZonas && ((z0 === "SUP" && px.zn !== "SUP") || (z0 === "INF" && px.zn !== "INF"))) continue;
          var l0 = sm.lb;
          if (sm.ch >= 20) {
            if (px.ch < 14) continue;
            var dHue = Math.abs(px.hue - sm.hue); if (dHue > Math.PI) dHue = 2 * Math.PI - dHue;
            if (dHue > 0.48) continue;
            var dL = px.lb.L - l0.L, da = px.lb.a - l0.a, db0 = px.lb.b - l0.b;
            if (Math.sqrt(dL * dL * 0.65 + da * da + db0 * db0) < dEMax) {
              hitC[ci]++; filasC[ci][px.fila] = true;
              if (modoEstricto) { if (px.zn === "SUP") hitSuperior += px.peso; else hitInferior += px.peso; }
              else totH += px.peso;
              break;
            }
          } else {
            if (px.ch >= 20 || Math.abs(px.lb.L - l0.L) >= 12) continue;
            var dL2 = px.lb.L - l0.L, da2 = px.lb.a - l0.a, db2 = px.lb.b - l0.b;
            if (Math.sqrt(dL2 * dL2 + da2 * da2 + db2 * db2) < Math.min(18, dEMax)) {
              hitC[ci]++; filasC[ci][px.fila] = true;
              if (modoEstricto) { if (px.zn === "SUP") hitSuperior += px.peso; else hitInferior += px.peso; }
              else totH += px.peso;
              break;
            }
          }
        }
      }
      var matched = 0, matchedChrom = 0;
      for (var h = 0; h < hitC.length; h++) {
        if (hitC[h] >= minPxPorColor && Object.keys(filasC[h]).length >= 3) {
          matched++;
          if (sigMeta[h].ch >= 20) matchedChrom++;
        }
      }
      var ratio = modoEstricto ?
        (pesoInferior && pesoSuperior ? 0.7 * hitInferior / pesoInferior + 0.3 * hitSuperior / pesoSuperior : 0) :
        totH / totalPeso;
      var reqEf = reqCols;
      var chromOk = !hasChromaticSig || matchedChrom >= 1;
      if (modoEstricto && (!hitInferior || !hitSuperior)) ratio = 0;
      var diag = pid + ":" + matched + "/" + reqEf + "col " + Math.round(ratio * 100) + "%";
      if (matched >= reqEf && chromOk && ratio >= minRatio) {
        candidatos[pid] = true;
        var sc = matched * 1000 + totH; if (sc > bestScore) { bestScore = sc; bestPid = pid; bestDiag = diag; }
      } else if (!bestPid) bestDiag = diag;
    }
  }
  return { pid: bestPid, candidatos:Object.keys(candidatos).length, info: "VEO: " + nombresVistos + " | " + (bestDiag || "Sin match"), colorRatio: colorMeta.colorRatio, colorSaturation: colorMeta.colorSaturation, colorArea: colorMeta.colorArea, colorQuality: colorMeta.colorQuality, colNom: colorMeta.colNom };
}

function comprobarEsquinasMovidas(dFull, pxDiff) {
  if (cfg.antiViento === "OFF") return false;
  var limPct = (cfg.antiViento === "ALTO") ? 0.50 : (cfg.antiViento === "MEDIO" ? 0.65 : 0.80);
  var pts = [[6,6],[14,6],[6,14],[PW-7,6],[PW-15,6],[PW-7,14],[6,PH-7],[14,PH-7],[6,PH-15],[PW-7,PH-7],[PW-15,PH-7],[PW-7,PH-15]];
  var movE = 0, z = _limitesPistaAnt;
  if (!z.w || !z.h) return false;
  for (var i = 0; i < pts.length; i++) {
    var x = z.x + Math.min(z.w-1, Math.floor(pts[i][0] * z.w / PW));
    var y = z.y + Math.min(z.h-1, Math.floor(pts[i][1] * z.h / PH));
    var k = (y * PW + x) * 4;
    if ((Math.abs(dFull[k] - fondoFull[k]) + Math.abs(dFull[k + 1] - fondoFull[k + 1]) + Math.abs(dFull[k + 2] - fondoFull[k + 2])) >= pxDiff) movE++;
  }
  return (movE / pts.length) >= limPct;
}

function procFrame() {
  var v = document.getElementById("vid"); if (!camOk || !antId || !v || v.videoWidth <= 0 || v.videoHeight <= 0) return;
  _fpsCnt++; var ah = Date.now();
  if ((ah - _fpsTs) >= 1000) { _fpsVal = _fpsCnt; _fpsCnt = 0; _fpsTs = ah; }
  if (!_resTxt && v.videoWidth) _resTxt = v.videoWidth + "x" + v.videoHeight;

  if (!calibradaOk && est !== "CAL") { _prevColorContact = false; document.getElementById("lblEstado").textContent = "COLOCADA — ESPERANDO CALIBRACION (" + _fpsVal + " fps)"; document.getElementById("lblEstado").style.color = "#ffc107"; return; }

  var zonaCompleta = _zonaPistaAnt.left === 0 && _zonaPistaAnt.top === 0 && _zonaPistaAnt.right === 100 && _zonaPistaAnt.bottom === 100;
  _ctx.imageSmoothingEnabled = zonaCompleta; _ctxProc.imageSmoothingEnabled = zonaCompleta;
  _ctx.drawImage(v, 0, 0, 384, 216); _ctxProc.drawImage(_cnv, 0, 0, PW, PH);
  var dFull = _ctxProc.getImageData(0, 0, PW, PH).data;
  var frameActual = guardarFotograma(dFull, v);
  var framesFoto = fotogramasRecientes(4), framesColor = framesFoto.slice(0, 2);
  if (est === "CAL" || !fondoFull || fondoFull.length !== dFull.length || ah < calHasta) {
    _prevColorContact = false;
    actualizarFondoPistaAnt(dFull, 0); est = "CAL";
    _framesCalSolo++;
    if (ah >= calHasta && _framesCalSolo >= 3) {
      calibradaOk = true; est = "LIBRE";
      if (_calibracionOrdenActiva) _calibracionOrdenConfirmada = _calibracionOrdenActiva;
      _calibracionOrdenActiva = "";
      enviarTelemetria();
      document.getElementById("lblEstado").textContent = "✅ Antena calibrada"; document.getElementById("lblEstado").style.color = "#20c997";
      actualizarFlujoAntena(4);
    } else {
      document.getElementById("lblEstado").textContent = "CALIBRANDO PISTA VACIA..."; document.getElementById("lblEstado").style.color = "#0dcaf0";
    }
    return;
  }
  if ((ah - _colorSampleTs) >= 180) { _colorSampleTs = ah; actualizarColorVivo(dFull); }

  var salidaDada = (cfg.estado === "VALLA_MX" || cfg.estado === "SALIDA_30") && cfg.salidaTs > 0 && ahoraSrv() >= cfg.salidaTs;
  var activa = esRadarIndependienteAnt() ? cfg.radarActivo : !cfg.salidaCancelada && (salidaDada || (cfg.estado === "EN_CURSO" && (!cfg.salidaAt || ahoraSrv() >= cfg.salidaAt)) ||
    (cfg.estado === "WARMUP" && (!cfg.salidaAt || ahoraSrv() >= cfg.salidaAt)) || cfg.estado === "TEST" || cfg.estado === "RADAR");
  if (!activa) {
    if (est === "CRUCE") reiniciarFotogramas(frameActual);
    liberarCruceAnt(); est = "LIBRE"; _cruceOcupado = false; _golpeFrames = 0; _trigPendTs = 0; _prevColorContact = false;
    window._movVivo = 0;
    var esperandoSalida = !cfg.salidaCancelada && cfg.salidaAt && ["WARMUP", "SALIDA_30", "VALLA_MX", "EN_CURSO"].indexOf(cfg.estado) >= 0 && ahoraSrv() < cfg.salidaAt;
    document.getElementById("lblEstado").textContent = esperandoSalida ?
      "⏳ SALIDA EN " + Math.ceil((cfg.salidaAt - ahoraSrv()) / 1000) + " s" :
      "✅ Antena calibrada — REPOSO [" + cfg.modoDet + "]";
    document.getElementById("lblEstado").style.color = "#20c997";
    document.getElementById("lblDatos").textContent = "MODO: " + cfg.modoDet + " | " + (_resTxt || "--") + " | " + _fpsVal + "fps";
    document.getElementById("bar").style.width = "0%";
    actualizarFondoSiQuieto(dFull, ah, 0.94);
    return;
  }

  var pxDiff = cfg.pxDiff || 45;
  if (comprobarEsquinasMovidas(dFull, pxDiff)) {
    if (!_golpeDesde) _golpeDesde = ah;
    _golpeFrames++;
    if (ah - _golpeDesde >= 2250) { _golpeFrames = 0; _golpeDesde = 0; _movidaTs = ahoraSrv(); fondoFull = null; calibradaOk = false; est = "CAL"; framesHit = 0; _trigPendTs = 0; _fondoQuietoDesde = 0; _escenaAnteriorFondo = null; calHasta = Date.now() + 1800; _cameraPreviewUntil = Date.now() + 12000; enviarTelemetria(); hablarAnt("Atencion, antena movida, recalibrando", true); document.getElementById("lblEstado").textContent = "⚠️ ANTENA MOVIDA"; document.getElementById("lblEstado").style.color = "#ff4d5e"; return; }
  } else { _golpeFrames = 0; _golpeDesde = 0; }

  compensarExposicionAnt(dFull);
  var modoColor = antId !== "radar" && !esRadarIndependienteAnt() && (cfg.estado === "WARMUP" || cfg.estado === "TEST" || (cfg.modoDet !== "TODO" && cfg.modoDet !== "RADAR"));
  var colorContact = modoColor && detectarColorVivoEnRoi(dFull, framesColor);
  var pLine = (cfg.roi && cfg.roi.posX) || 50, mov = 0, nS = 0;
  var celdasMov = [0,0,0,0,0,0], celdasTotal = [0,0,0,0,0,0];
  if (cfg.orientacion === "H") {
    var cy = Math.max(10, Math.min(PH - 10, Math.round((pLine / 100) * PH)));
    for (var y = cy - 8; y <= cy + 8; y += 2) for (var x = cfg.autoCurva && !_esSoloPilotoAnt ? 0 : 16; x < (cfg.autoCurva && !_esSoloPilotoAnt ? PW : PW - 16); x += 2) {
      if (x < _limitesPistaAnt.x || x >= _limitesPistaAnt.x+_limitesPistaAnt.w || y < _limitesPistaAnt.y || y >= _limitesPistaAnt.y+_limitesPistaAnt.h) continue;
      var k = (y * PW + x) * 4; nS++;
      var celda = Math.min(5, Math.floor((x - _limitesPistaAnt.x) * 6 / _limitesPistaAnt.w)); celdasTotal[celda]++;
      if ((Math.abs(dFull[k] - fondoFull[k]) + Math.abs(dFull[k + 1] - fondoFull[k + 1]) + Math.abs(dFull[k + 2] - fondoFull[k + 2])) >= pxDiff) { mov++; celdasMov[celda]++; }
    }
  } else {
    var cx = Math.max(12, Math.min(PW - 12, Math.round((pLine / 100) * PW)));
    for (var y2 = cfg.autoCurva && !_esSoloPilotoAnt ? 0 : 12; y2 < (cfg.autoCurva && !_esSoloPilotoAnt ? PH : PH - 12); y2 += 2) for (var x2 = cx - 9; x2 <= cx + 9; x2 += 2) {
      if (x2 < _limitesPistaAnt.x || x2 >= _limitesPistaAnt.x+_limitesPistaAnt.w || y2 < _limitesPistaAnt.y || y2 >= _limitesPistaAnt.y+_limitesPistaAnt.h) continue;
      var k2 = (y2 * PW + x2) * 4; nS++;
      var celda2 = Math.min(5, Math.floor((y2 - _limitesPistaAnt.y) * 6 / _limitesPistaAnt.h)); celdasTotal[celda2]++;
      if ((Math.abs(dFull[k2] - fondoFull[k2]) + Math.abs(dFull[k2 + 1] - fondoFull[k2 + 1]) + Math.abs(dFull[k2 + 2] - fondoFull[k2 + 2])) >= pxDiff) { mov++; celdasMov[celda2]++; }
    }
  }

  var pct = mov / (nS || 1), sens = cfg.sensPct || 0.07;
  if (cfg.autoCurva && !_esSoloPilotoAnt && antId !== "radar") {
    celdasMov.forEach(function(n, i) { if (celdasTotal[i]) pct = Math.max(pct, n / celdasTotal[i] * 0.35); });
  }
  var pctInt = Math.round(pct * 100);
  var resetPct = sens * 0.75;

  if (_cruceOcupado && pct < resetPct && !colorContact) {
    _cruceOcupado = false;
    reiniciarFotogramas(frameActual); framesColor = [frameActual]; _prevColorContact = false;
    colorContact = modoColor && detectarColorVivoEnRoi(dFull, framesColor);
  }

  if (pct < resetPct && !_trigPendTs && !colorContact && est !== "CRUCE") {
    est = "LIBRE"; framesHit = 0; _prevColorContact = false;
    window._movVivo = 0;
    document.getElementById("bar").style.width = "0%";
    document.getElementById("lblDatos").textContent = "MODO: " + cfg.modoDet + " (" + cfg.orientacion + ") | MOV: 0%/" + Math.round(sens * 100) + "% | " + _fpsVal + "fps";
    document.getElementById("lblEstado").textContent = (cfg.estado === "WARMUP" ? "🔥 WARM-UP [" + cfg.modoDet + "]" : (cfg.estado === "RADAR" ? "📡 RADAR LISTO" : "VIGILANDO [" + cfg.modoDet + "]"));
    document.getElementById("lblEstado").style.color = "#00e676";
    actualizarFondoSiQuieto(dFull, ah, 0.93);
    return;
  }

  _fondoQuietoDesde = 0;
  window._movVivo = pctInt;
  document.getElementById("bar").style.width = Math.min(100, Math.round((pct / sens) * 100)) + "%";
  document.getElementById("lblDatos").textContent = "MODO: " + cfg.modoDet + " (" + cfg.orientacion + ") | MOV: " + pctInt + "%/" + Math.round(sens * 100) + "% | " + _fpsVal + "fps";

  if (pct >= sens) framesHit++; else framesHit = 0;
  if (est === "LIBRE" && !_cruceOcupado && ah - ultMs >= 200 && !_trigPendTs) {
    if ((esRadarIndependienteAnt() && pct >= sens) || (colorContact && !_prevColorContact) ||
        framesHit >= 2 || pct >= Math.max(0.10, sens * 1.6)) {
      _trigPendTs = ah;
      _trigPendDelayMs = cfg.retardoMs;
      _trigPendPasoTs = frameActual.ts;
    }
  }
  _prevColorContact = colorContact;

  if (_trigPendTs && (ah - _trigPendTs) >= _trigPendDelayMs) {
    var retardoAplicadoMs = _trigPendDelayMs, tsPasoDisparo = _trigPendPasoTs || frameActual.ts;
    _trigPendTs = 0;
    _trigPendDelayMs = 0; _trigPendPasoTs = 0;
    var frameColor = !esRadarIndependienteAnt() && (colorContact || cfg.estado === "WARMUP" || cfg.estado === "TEST") ? mejorFotogramaColor(framesColor, frameActual) : frameActual;
    var frameFoto = Object.assign({}, colorContact ? mejorFotogramaColor(framesFoto, frameActual) : (framesFoto[1] || frameActual),
      { ts:tsPasoDisparo, retardoMs:retardoAplicadoMs });

    iniciarCruceAnt(ah);
    try {
    if (esRadarIndependienteAnt()) {
      var radarLectura = null;
      try { radarLectura = evaluarRoiColor(dFull, [frameActual]); }
      catch (errRadarColor) { reportarErrorRedAnt("No se pudo identificar el color del radar; se registrará sin piloto", errRadarColor); }
      var radarPid = radarLectura && radarLectura.candidatos === 1 ? radarLectura.pid : "";
      document.getElementById("lblEstado").textContent = "📡 ¡PASO RADAR!";
      emitirPaso(radarPid, true, frameActual, radarLectura);
      return;
    }
    if (cfg.estado === "WARMUP") {
      var lecturaWarmup = evaluarRoiColor(dFull, framesColor);
      if (lecturaWarmup.pid && lecturaWarmup.candidatos === 1)
        emitirPaso(lecturaWarmup.pid, true, frameFoto, lecturaWarmup);
      else mostrarAvisoAnt("Paso detectado sin identificación: revisa los colores del piloto.");
      procesarCapturaColor(dFull, frameColor, false, framesColor);
      return;
    }

    if (cfg.estado === "TEST") {
      procesarCapturaColor(dFull, frameColor, true, framesColor);
      mxBeep(940, 90);
      return;
    }

    if (cfg.estado === "RADAR" || antId === "radar") {
      document.getElementById("lblEstado").textContent = "📡 ¡PASO RADAR!"; emitirPaso("", true, frameFoto);
      return;
    }

    if (cfg.modoDet === "TODO") {
      var lectura = !_esSoloPilotoAnt ? evaluarRoiColor(dFull,framesColor) : null;
      var identificado = lectura && lectura.candidatos===1 ? lectura.pid : "";
      document.getElementById("lblEstado").textContent = identificado ? "✅ MOTO: "+identificado : "Paso detectado sin identificar";
      emitirPaso(identificado, false, frameFoto, lectura);
    } else {
      var res = evaluarRoiColor(dFull, framesColor);
      mostrarAvisoAnt("🔬 " + res.info);
      if (res.pid && (_esSoloPilotoAnt || res.candidatos === 1)) {
        if ((ah - (ultMsPorPiloto[res.pid] || 0)) >= 200) {
          ultMsPorPiloto[res.pid] = ah;
          document.getElementById("lblEstado").textContent = "✅ MOTO: " + res.pid + (res.colNom ? (" (" + res.colNom + ")") : "");
          document.getElementById("lblEstado").style.color = "#00e676";
          emitirPaso(res.pid, false, frameFoto, res);
        }
      } else {
        _ultTxtAnt = res.info; _ultTxtTs = ah; enviarTelemetria();
        if (antId === "ant_2" && frameFoto) {
          frameFoto = congelarFotogramaAnt(frameFoto);
          (function(foto, resultado, sesion, puesto, inscritos) {
            leerDorsalAnt(foto).then(function(dorsal) {
              var id = pilotoPorDorsalAnt(dorsal, inscritos);
              if (!id) { mostrarAvisoAnt("Sin color ni dorsal de un piloto inscrito: paso descartado."); return; }
              if (antId !== puesto || String(salaCache.monitor && salaCache.monitor.id || salaCache.heatId || salaCache.tsInicio || "") !== sesion) {
                mostrarAvisoAnt("La sesión cambió antes de identificar el dorsal; paso no registrado."); return;
              }
              foto.dorsal = dorsal; foto.ocrDiferido = true;
              emitirPaso(id, false, foto, resultado);
              mostrarAvisoAnt("🔢 Dorsal detectado: #" + dorsal);
            }).catch(function(err) { reportarErrorRedAnt("No se pudo leer el dorsal; paso sin identificar", err); });
          })(frameFoto, res, String(salaCache.monitor && salaCache.monitor.id || salaCache.heatId || salaCache.tsInicio || ""), antId, Object.assign({}, participantesDorsalAnt()));
        } else if (cfg.modoDet === "HIBRIDO" && colorContact) {
          document.getElementById("lblEstado").textContent = "⚠️ PASO SIN IDENTIFICAR" + (res.colNom ? (" (VEO: " + res.colNom + ")") : "");
          document.getElementById("lblEstado").style.color = "#ffa94d";
          emitirPaso("", false, frameFoto, res);
        } else {
          document.getElementById("lblEstado").textContent = "❌ NO COINCIDE" + (res.colNom ? (" (VEO: " + res.colNom + ")") : "");
          document.getElementById("lblEstado").style.color = "#ffa94d";
        }
      }
    }
    } finally { liberarCruceAnt(); }
  }
}

function iniciarBucleVision(reiniciar) {
  var v = document.getElementById("vid");
  if (!v || (_visionLoopStarted && !reiniciar)) return;
  var token = ++_visionLoopToken;
  if (_visionCallbackId && v.cancelVideoFrameCallback) {
    try { v.cancelVideoFrameCallback(_visionCallbackId); } catch (e) {}
    _visionCallbackId = 0;
  }
  if (_visionRafId) { cancelAnimationFrame(_visionRafId); _visionRafId = 0; }
  _visionLoopStarted = true;
  var procesarNuevoFrame = function(mediaTime, presentedFrames) {
    if (typeof mediaTime === "number" && isFinite(mediaTime)) {
      if (_lastVideoMediaTime === mediaTime) return;
      _lastVideoMediaTime = mediaTime;
    }
    var ahora = Date.now();
    _lastVideoFrameWall = ahora; _lastVideoFrameTs = ahoraSrv();
    if (!_fpsVideoTs) _fpsVideoTs = ahora;
    if (typeof presentedFrames === "number") {
      if (_ultimoPresented !== null && presentedFrames >= _ultimoPresented) _fpsVideoCnt += presentedFrames - _ultimoPresented;
      _ultimoPresented = presentedFrames;
    } else _fpsVideoCnt++;
    if (ahora - _fpsVideoTs >= 1000) {
      _fpsVideo = Math.round(_fpsVideoCnt * 1000 / (ahora - _fpsVideoTs));
      _fpsVideoCnt = 0; _fpsVideoTs = ahora; pintarTelemetriaCamaraAntena();
    }
    if (_cameraRestartAttempts && ahora - _cameraRestartAt > 10000) _cameraRestartAttempts = 0;
    if (!camOk) { camOk = true; enviarTelemetria(); }
    var mono = performance.now();
    if (_lastVisionProcessMono && mono - _lastVisionProcessMono < 1000 / (esRadarIndependienteAnt() ? 60 : 30)) return;
    _lastVisionProcessMono = mono;
    try { procFrame(); } catch (e) {
      if (_esSoloPilotoAnt) window.parent.postMessage({ tipo: "mx-solo-antena", error: "Error procesando la cámara: " + (e.message || e) }, location.origin);
      else reportarErrorRedAnt("Error procesando fotograma", e);
    }
  };
  if (typeof v.requestVideoFrameCallback === "function") {
    var cb = function(now, metadata) {
      if (token !== _visionLoopToken) return;
      procesarNuevoFrame(metadata && typeof metadata.mediaTime === "number" ? metadata.mediaTime : null, metadata && metadata.presentedFrames);
      try { _visionCallbackId = v.requestVideoFrameCallback(cb); }
      catch (e) { iniciarBucleVision(true); }
    };
    try { _visionCallbackId = v.requestVideoFrameCallback(cb); return; }
    catch (e) { _visionCallbackId = 0; }
  }
  var raf = function() {
    if (token !== _visionLoopToken) return;
    if (v.readyState >= 2 && v.videoWidth > 0) procesarNuevoFrame(v.currentTime);
    _visionRafId = requestAnimationFrame(raf);
  };
  _visionRafId = requestAnimationFrame(raf);
}

function procesarSala(s) {
  if (!s) return;
  var estadoPrevio = cfg.estado;
  aplicarBanderaUI(s, "banBanderaAnt");
  var modoDetRecibido = s.modoDet;
  var modosValidos = ["TODO", "GAR", "CAR", "WARMUP", "HIBRIDO", "RADAR"];
  var nuevoModo = typeof modoDetRecibido === "string" && modosValidos.indexOf(modoDetRecibido) >= 0 ? modoDetRecibido : cfg.modoDet;
  if (nuevoModo !== cfg.modoDet) {
    cfg.modoDet = nuevoModo;
    _trigPendTs = 0; framesHit = 0; ultMsPorPiloto = {}; _prevColorContact = false; _ultTxtAnt = "MODO:" + nuevoModo; _ultTxtTs = ahoraSrv();
    var nomM = { TODO: "Modo cualquier paso", GAR: "Modo color garaje", CAR: "Modo color garaje", WARMUP: "Modo firmas Warm-Up", HIBRIDO: "Modo hibrido" };
    if (s.estado !== "RADAR") hablarAnt(nomM[nuevoModo] || "Modo actualizado", true);
    enviarTelemetria();
  }
  cfg.modoColor = s.modoColor === "ESTRICTO" ? "ESTRICTO" : "CLASICO";
  var autoCurva = s.autoCurva !== false;
  if (cfg.autoCurva !== autoCurva) { _fondoQuietoDesde = 0; _escenaAnteriorFondo = null; _trigPendTs = 0; }
  cfg.estado = s.estado || "ESPERA"; cfg.radarActivo = !!s.radarActivo; cfg.salidaAt = Number(s.salidaAt) || 0;
  cfg.salidaTs = cfg.salidaAt || Number(s.tsInicio) || 0; cfg.verVivo = !!s.verVivo; cfg.previewAntena = s.previewAntena || null; cfg.previewAntenas = s.previewAntenas || {}; cfg.autoCurva = autoCurva; cfg.orientacion = s.orientacion || "V";
  cfg.salidaCancelada = !!(cfg.salidaAt && s.monitor && s.monitor.estado === "ACTIVO" && Number(s.monitor.cierreTs) > 0 && Number(s.monitor.cierreTs) <= cfg.salidaAt);
  var salidaActiva = cfg.salidaAt && !cfg.salidaCancelada && ["WARMUP", "SALIDA_30", "VALLA_MX", "EN_CURSO"].indexOf(cfg.estado) >= 0;
  mxProgramarSalida(salidaActiva ? "ant:" + cfg.salidaAt : "", cfg.salidaAt, function() {
    mxBeep(1100, 260); vibrar([180, 70, 180]);
    document.getElementById("lblEstado").textContent = "🏁 SALIDA SINCRONIZADA";
  });
  if (estadoPrevio !== cfg.estado) enviarTelemetria();
  cfg.sensPct = umbralDesdeSensibilidad(s.sensPct);
  cfg.colorPct = Math.max(0.06, Math.min(1.0, (Number(s.colorPct || 25)) / 100));
  cfg.pxDiff = Math.max(20, Math.min(90, Number(s.pxDiff || 45)));
  cfg.antiViento = s.antiViento || "OFF";
  cfg.prioridadColor = ["VIVO", "GARAJE"].indexOf(s.prioridadColor) >= 0 ? s.prioridadColor : "WARMUP";
  cfg.calibracionVivo = !!s.calibracionVivo;
  cfg.nColores = Number(s.nColores || 1);
  var retardoRecibido = s.retardoMs == null ? NaN : Number(s.retardoMs);
  var retardoNuevo = Number.isFinite(retardoRecibido) ? Math.max(0, Math.min(150, retardoRecibido)) : 25;
  if (retardoNuevo !== cfg.retardoMs) { _trigPendTs = 0; _trigPendDelayMs = 0; _trigPendPasoTs = 0; framesHit = 0; _prevColorContact = false; }
  cfg.retardoMs = retardoNuevo;
  if (s.perfilLuz) cfg.perfilLuz = s.perfilLuz;
  if (s.roi && s.roi[antId]) cfg.roi = s.roi[antId];
  pintarOverlaysVisor();

  var cmdPropio = s.comandosAntena && s.comandosAntena[antId];
  var cmdLegacy = s.cmd && s.cmd.antId === antId ? s.cmd : null;
  var cmd = Number(cmdPropio && cmdPropio.ts || 0) >= Number(cmdLegacy && cmdLegacy.ts || 0) ? cmdPropio : cmdLegacy;
  if (cmd && Number(cmd.ts) > Number(ultCmd || 0)) {
    ultCmd = Number(cmd.ts);
    if (Math.abs(ahoraSrv() - ultCmd) < 20000) {
      if (cmd.roi) { cfg.roi = cmd.roi; pintarOverlaysVisor(); } else if (cmd.posX) { cfg.roi.posX = Number(cmd.posX); pintarOverlaysVisor(); }
      if (cmd.calibrar) calibrarFondo(cmd.ordenId);
    }
  }
  if (s.megafonia && s.megafonia.id && s.megafonia.id !== _ultMegaId) {
    _ultMegaId = s.megafonia.id;
    if (Math.abs(ahoraSrv() - Number(s.megafonia.ts || 0)) < 12000 && s.megafonia.texto) {
      mostrarAvisoAnt("📢 " + s.megafonia.texto);
      if (s.megafonia.beep) mxBeep(940, 110);
      if (s.megafonia.tipo === "TEST_PITIDO") vibrar([100, 50, 100]);
      hablarAnt(s.megafonia.texto, !!(s.megafonia.urgente || s.megafonia.texto.indexOf("SALIDA") >= 0 || s.megafonia.texto.indexOf("Velocidad") >= 0), s.megafonia.tipo === "VUELTA" || /holeshot/i.test(s.megafonia.texto) ? 2 : 1);
    }
    if (s.monitor && s.monitor.participantes) Object.keys(s.monitor.participantes).forEach(function(id) {
      var p = s.monitor.participantes[id], ts = Number(p && p.invalidacionTs);
      var clave = s.monitor.id + "_" + ts;
      if (!ts || _avisosMaxAnt[id] === clave) return;
      _avisosMaxAnt[id] = clave;
      if (Math.abs(ahoraSrv() - ts) < 12000) hablarAnt("Dorsal " + (p.dorsal || "") + ", vuelta anulada por tiempo máximo, pasa por meta para reiniciar", true, 2);
    });
    if (s.avisosMaximos) Object.keys(s.avisosMaximos).forEach(function(id) {
      var aviso = s.avisosMaximos[id], ts = Number(aviso && aviso.ts), clave = "amistosa_" + String(s.heatId || "") + "_" + ts;
      if (!ts || _avisosMaxAnt[id] === clave) return;
      _avisosMaxAnt[id] = clave;
      if (Math.abs(ahoraSrv() - ts) < 12000) hablarAnt("Dorsal " + (aviso.dorsal || "") + ", vuelta anulada por tiempo máximo, pasa por meta para reiniciar", true, 2);
    });
  }
  if (s.reaccion && s.reaccion.ts && s.reaccion.ts !== _ultReacTs) {
    _ultReacTs = s.reaccion.ts;
    if (Math.abs(ahoraSrv() - Number(s.reaccion.ts)) < 8000 && s.reaccion.texto) {
      var txtR = s.reaccion.autor + (s.reaccion.destinoNom ? (" para " + s.reaccion.destinoNom) : "") + " dice: " + s.reaccion.texto;
      mostrarAvisoAnt("📣 " + txtR); hablarAnt(txtR, false);
    }
  }
  if (s.ovacion && s.ovacion.ts && s.ovacion.ts !== _ultOvaTs) {
    _ultOvaTs = s.ovacion.ts;
    if (Math.abs(ahoraSrv() - Number(s.ovacion.ts)) < 8000) { mostrarAvisoAnt("👏 ¡OVACION DE LA GRADA!"); mxBeep(940, 120); hablarAnt("Ovacion de la grada para los pilotos", false); }
  }
}

function enviarTelemetria() {
  if (!_paginaAntenaActiva || !antenaPuedeOperar()) return;
  if (_esSoloPilotoAnt) {
    window.parent.postMessage({ tipo: "mx-solo-antena", camOk: camOk, calibrada: calibradaOk, frame: _lastVideoFrameWall }, location.origin);
    return;
  }
  aplicarBanderaUI(salaCache, "banBanderaAnt");
  if (!antId || _telBusy) return; _telBusy = true;
  mxFetchConTimeout(FB + "/antenas/" + antId + ".json", {
    method: "PUT",
    body: JSON.stringify({ ts: ahoraSrv(), nom: antNom, posX: (cfg.roi && cfg.roi.posX) || 50, orientacion: cfg.orientacion, mov: window._movVivo || 0, pasos: pasos, estado: est, calibrada: calibradaOk, calibracionOrden: _calibracionOrdenConfirmada, camOk: camOk, videoWidth: camOk ? document.getElementById("vid").videoWidth : 0, videoHeight: camOk ? document.getElementById("vid").videoHeight : 0, frameTs: _lastVideoFrameTs, fps: _fpsVal, verVivo: cfg.verVivo, movidaTs: _movidaTs, modoActivo: cfg.modoDet, ultTxt: _ultTxtAnt, ultTxtTs: _ultTxtTs, colorNom: _colorVivoAnt, colorRatio: _ratioColorAnt })
  }, 6000).then(function(resp){ return comprobarRespuestaAnt(resp, "Telemetría"); }).catch(function(err){ reportarErrorRedAnt("No se pudo enviar el estado", err); }).finally(function(){ _telBusy = false; });
}

function detenerStreamCamaraAntena() {
  var v = document.getElementById("vid");
  _visionLoopToken++;
  _visionLoopStarted = false;
  if (_visionCallbackId && v && v.cancelVideoFrameCallback) {
    try { v.cancelVideoFrameCallback(_visionCallbackId); } catch (e) {}
  }
  _visionCallbackId = 0;
  if (_visionRafId) {
    try { cancelAnimationFrame(_visionRafId); } catch (e) {}
    _visionRafId = 0;
  }
  if (_camStream) {
    _camStream.getTracks().forEach(function(tr){ tr.stop(); });
    _camStream = null;
  }
  if (v && v.srcObject) v.srcObject = null;
}

function detenerCamaraSoloPiloto() {
  if (!_esSoloPilotoAnt) return;
  _cerrandoAntena = true;
  detenerStreamCamaraAntena();
}

function reintentarCamaraAntena() {
  _cameraRestartAttempts = 0; _cameraRestartAt = 0;
  return iniciarCamaraAntena(true);
}

function conectarSseSala() {
  var revision = ++_salaFeedRevision;
  if (_salaReconnectTimer) { clearTimeout(_salaReconnectTimer); _salaReconnectTimer = 0; }
  if (_esSala) try { _esSala.close(); } catch (e) {}
  _esSala = null;
  function reintentar() {
    if (_salaFeedRevision !== revision || _salaReconnectTimer) return;
    _salaReconnectTimer = setTimeout(function() {
      _salaReconnectTimer = 0;
      conectarSseSala();
    }, 2500);
  }
  try {
    mxAuthAnonimo.token().then(function(token) {
      if (_salaFeedRevision !== revision || _cerrandoAntena) return;
      var fuente = new EventSource(mxFirebaseUrlConToken(FB + "/sala.json", token));
      _esSala = fuente;
      var onSse = function(ev) { try { var msg = JSON.parse(ev.data); if (msg && msg.path) { if (msg.path === "/" && ev.type === "put") salaCache = msg.data || {}; else applySsePatch(salaCache, msg.path, msg.data, ev.type === "put"); procesarSala(salaCache); _salaLastSseTs = Date.now(); } } catch (e) { _salaLastSseTs = 0; console.error("No se pudo procesar la actualización de antena:", e); } };
      function cerrarYReintentar(err) {
        if (_esSala !== fuente) return;
        _salaLastSseTs = 0;
        _esSala = null;
        fuente.close();
        if (err) console.error("Se perdió la escucha autenticada de la sala:", err);
        reintentar();
      }
      fuente.addEventListener("put", onSse); fuente.addEventListener("patch", onSse);
      ["cancel", "auth_revoked"].forEach(function(tipo) {
        fuente.addEventListener(tipo, function() { cerrarYReintentar(new Error("Firebase cerró la escucha de sala (" + tipo + ").")); });
      });
      fuente.onerror = function(){ if (fuente.readyState === 2) cerrarYReintentar(new Error("La conexión SSE de sala terminó.")); };
    }).catch(function(err) {
      if (_salaFeedRevision !== revision) return;
      _salaLastSseTs = 0;
      console.error("No se pudo autenticar la escucha de sala de la antena:", err);
      reintentar();
    });
  } catch (e) {
    console.error("No se pudo conectar la sala de antena:", e);
    reintentar();
  }
}
if (!_antenaBloqueadaRol && !_esAmistosaAnt && !_esSoloPilotoAnt) conectarSseSala();
if (!_antenaBloqueadaRol && !_esAmistosaAnt && !_esSoloPilotoAnt) mxPresencia.crear({ elemento:"presenciaAntena", rol:"ANTENA", getBase:function(){ return FB_CIRC; }, getGps:function(){ return salaCache.gps; } });
else if (!_esAmistosaAnt) document.getElementById("presenciaAntena").style.display = "none";

setInterval(enviarTelemetria, 1000);
setInterval(function() {
  if (!antenaPuedeOperar() || !antId || !_camStream || document.visibilityState === "hidden") return;
  var ahora = Date.now(), referencia = _lastVideoFrameWall || _cameraStartedWall;
  if (!referencia || ahora - referencia < 4000) return;
  if (camOk) {
    camOk = false; _ultTxtAnt = "SIN FOTOGRAMAS"; _ultTxtTs = ahoraSrv(); enviarTelemetria();
  }
  if (_esSoloPilotoAnt) {
    window.parent.postMessage({ tipo: "mx-solo-antena", error: "Cámara sin fotogramas." }, location.origin);
    return;
  }
  if (!_esSoloPilotoAnt && !_imgBusy && !_imgCleared) {
    _imgCleared = true;
    fetch(FB_IMG + "/" + antId + ".json", { method: "DELETE" })
      .then(function(resp){ return comprobarRespuestaAnt(resp, "Vídeo"); })
      .catch(function(err){ reportarErrorRedAnt("No se pudo limpiar el vídeo congelado", err); });
  }
  var esperaReinicio = Math.min(15000, 5000 * Math.pow(2, _cameraRestartAttempts));
  if (_cameraRestartAttempts >= 3) {
    document.getElementById("lblEstado").textContent = "CAMARA SIN FOTOGRAMAS — PULSA REINTENTAR";
    document.getElementById("lblEstado").style.color = "#ff4d5e";
    return;
  }
  if (!_camStarting && ahora - _cameraRestartAt >= esperaReinicio) {
    _cameraRestartAttempts++; _cameraRestartAt = ahora;
    document.getElementById("lblEstado").textContent = "VIDEO CONGELADO — REINICIANDO CAMARA (" + _cameraRestartAttempts + "/3)";
    document.getElementById("lblEstado").style.color = "#ffc107";
    iniciarCamaraAntena(true);
  }
}, 1500);

setInterval(function() {
  if (!antenaPuedeOperar() || _esSoloPilotoAnt) return;
  if (!antId) return; var v = document.getElementById("vid");
  var peticionVista = cfg.previewAntenas && cfg.previewAntenas[antId];
  if (cfg.previewAntena && cfg.previewAntena.id === antId &&
      Number(cfg.previewAntena.ts) > Number(peticionVista && peticionVista.ts || 0)) peticionVista = null;
  var vistaDir = peticionVista ?
    peticionVista.activo === true && Math.abs(ahoraSrv() - Number(peticionVista.ts)) < 16000 :
    !!(cfg.previewAntena && cfg.previewAntena.id === antId && Math.abs(ahoraSrv() - Number(cfg.previewAntena.ts)) < 16000);
  var publicarVideo = cfg.verVivo || vistaDir || est === "CAL" || Date.now() < _cameraPreviewUntil;
  if (publicarVideo && camOk && v && v.videoWidth > 0 && v.videoHeight > 0) {
    if (Date.now() - _lastImageSentAt < (_esCamaraUSBDirAnt ? 200 : 350)) return;
    if (_imgBusy) return; _imgBusy = true; _imgCleared = false;
    _lastImageSentAt = Date.now();
    try {
      _cnvLive.width = _esCamaraUSBDirAnt ? 400 : 480;
      _cnvLive.height = Math.max(1, Math.round(_cnvLive.width * v.videoHeight / v.videoWidth));
      _ctxLive.drawImage(v, 0, 0, _cnvLive.width, _cnvLive.height);
      var imagenViva = codificarCapturaNitida(_cnvLive);
      mxFetchConTimeout(FB_IMG + "/" + antId + ".json?print=silent", {
        method: "PUT",
        body: JSON.stringify({ ts: ahoraSrv(), img: imagenViva })
      }, 10000).then(function(resp){ return comprobarRespuestaAnt(resp, "Vídeo"); })
      .then(function(){ _imgCleared = false; })
      .catch(function(err){ reportarErrorRedAnt("No se pudo compartir el vídeo", err); })
      .finally(function(){ _imgBusy = false; });
    } catch (err) {
      _imgBusy = false;
      reportarErrorRedAnt("No se pudo preparar el vídeo", err);
    }
  } else if (!publicarVideo && !_imgCleared) {
    _imgCleared = true;
    fetch(FB_IMG + "/" + antId + ".json", { method: "DELETE" })
      .then(function(resp){ return comprobarRespuestaAnt(resp, "Vídeo"); })
      .catch(function(err){ reportarErrorRedAnt("No se pudo limpiar el vídeo", err); });
  }
}, _esCamaraUSBDirAnt ? 100 : 250);

setInterval(function() {
  if (!antenaPuedeOperar() || _esSoloPilotoAnt) return;
  var salaSseDesactualizado = !_salaLastSseTs || Date.now() - _salaLastSseTs > 5000;
  var debeConsultarSala = (!_esSala || _esSala.readyState !== 1 || salaSseDesactualizado) && Date.now() - _salaLastPollTs >= 2500;
  if (debeConsultarSala && !_salaPollBusy) {
    _salaPollBusy = true;
    _salaLastPollTs = Date.now();
    mxFetchConTimeout(FB + "/sala.json?t=" + Date.now(), { cache: "no-store" }, 6000).then(function(r){ if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then(function(s){ if (s) { salaCache = s; procesarSala(salaCache); } }).catch(function(err){ reportarErrorRedAnt("No se pudo sincronizar el modo de captura", err); }).finally(function(){ _salaPollBusy = false; });
  }
  if (!_garajePollBusy) {
    _garajePollBusy = true;
    mxFetchConTimeout(FB + "/garaje.json?t=" + Date.now(), { cache: "no-store" }, 6000).then(function(r){ if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then(function(g){ cfg.garajes = g || {}; }).catch(function(err){ reportarErrorRedAnt("No se pudieron sincronizar las firmas", err); }).finally(function(){ _garajePollBusy = false; });
  }
  if (!_pilotosPollBusy && Date.now() - _pilotosUltConsulta >= 10000) {
    _pilotosPollBusy = true; _pilotosUltConsulta = Date.now();
    mxFetchConTimeout(FB + "/pilotos.json?t=" + Date.now(), { cache:"no-store" }, 6000)
      .then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function(p) { _pilotosAnt = p || {}; })
      .catch(function(err) { reportarErrorRedAnt("No se pudieron sincronizar los pilotos inscritos", err); })
      .finally(function() { _pilotosPollBusy = false; });
  }
}, 2500);

function limpiarEstadoDeteccionSoloAntena() {
  liberarCruceAnt(); _cruceOcupado = false;
  _trigPendTs = 0; framesHit = 0; _prevColorContact = false; ultMsPorPiloto = {};
  if (calibradaOk && est !== "CAL") est = "LIBRE";
  reiniciarFotogramas();
}

function aplicarOrientacionSoloAntena(orientacion) {
  if (!_esSoloPilotoAnt) return false;
  cfg.orientacion = orientacion === "H" ? "H" : "V";
  limpiarEstadoDeteccionSoloAntena();
  pintarOverlaysVisor();
  if (_soloControlesAnt) _soloControlesAnt.orientacion.textContent = "Línea: " + (cfg.orientacion === "H" ? "Horizontal" : "Vertical");
  return cfg.orientacion;
}

function configurarFiltroSoloAntena(modo, indice) {
  if (!_esSoloPilotoAnt) return false;
  if (modo === "GAR") {
    indice = Number(indice);
    var color = Number.isInteger(indice) && indice >= 0 ? _soloColoresGarageAnt[indice] : null;
    if (!color || !_amistosaUidAnt) return false;
    _soloColorIndiceAnt = indice;
    cfg.garajes = {};
    cfg.garajes[_amistosaUidAnt] = { colores:[color] };
    cfg.nColores = 1; cfg.prioridadColor = "GARAJE"; cfg.modoDet = "GAR";
  } else if (modo === "TODO") cfg.modoDet = "TODO";
  else return false;
  limpiarEstadoDeteccionSoloAntena();
  pintarControlesSoloAntena();
  return true;
}

function cargarColoresSoloAntena(colores) {
  _soloColoresGarageAnt = Array.isArray(colores) ? colores.filter(function(c){return c && typeof c === "object" && datosColorSoloAntena(c,0).valido;}) : [];
  cfg.garajes = {};
  if (_amistosaUidAnt && _soloColoresGarageAnt.length) cfg.garajes[_amistosaUidAnt] = { colores:_soloColoresGarageAnt.slice() };
  _soloColorIndiceAnt = 0;
  pintarControlesSoloAntena();
}

function datosColorSoloAntena(color, indice) {
  color = color || {};
  var valor = color.hex || color.rgb || color.color || color.nom || color.nombre || "";
  var r = Number(color.r), g = Number(color.g), b = Number(color.b), css = "";
  var rgb = String(valor).match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i);
  if (rgb) {
    r = Number(rgb[1]); g = Number(rgb[2]); b = Number(rgb[3]);
  } else {
    var hex = String(valor).match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hex) {
      var h = hex[1].length === 3 ? hex[1].split("").map(function(x){return x+x;}).join("") : hex[1];
      r = parseInt(h.slice(0,2),16); g = parseInt(h.slice(2,4),16); b = parseInt(h.slice(4,6),16);
    }
  }
  var valido = [r,g,b].every(function(n){return Number.isInteger(n) && n>=0 && n<=255;});
  if (valido) css = "rgb("+r+","+g+","+b+")";
  var informado = String(color.nom || color.nombre || "").trim();
  var etiqueta = /^(rojo|amarillo|azul|verde|naranja|negro|blanco|rosa|morado|p[uú]rpura|turquesa|gris)$/i.test(informado) ? informado : "";
  if (!etiqueta && valido) {
    var max = Math.max(r,g,b), min = Math.min(r,g,b), delta = max-min;
    if (max < 48) etiqueta = "Negro";
    else if (min > 220) etiqueta = "Blanco";
    else if (delta < 28) etiqueta = "Gris";
    else {
      var hue;
      if (max===r) hue=60*(((g-b)/delta)%6);
      else if (max===g) hue=60*((b-r)/delta+2);
      else hue=60*((r-g)/delta+4);
      if (hue<0) hue+=360;
      etiqueta = hue<15 || hue>=345 ? "Rojo" :
        hue<42 ? "Naranja" : hue<68 ? "Amarillo" :
        hue<165 ? "Verde" : hue<205 ? "Turquesa" :
        hue<260 ? "Azul" : hue<300 ? "Morado" : "Rosa";
    }
  }
  if(!etiqueta&&!valido&&!/^(?:rgb\(|#)/i.test(informado))etiqueta=informado;
  return { css:css || "transparent", nombre:etiqueta || ("Color "+(indice+1)), valido:valido };
}

function pintarControlesSoloAntena() {
  if (!_soloControlesAnt) return;
  var modo = _soloControlesAnt.modo, color = _soloControlesAnt.color, filaColor = _soloControlesAnt.filaColor;
  modo.value = cfg.modoDet === "GAR" ? "GAR" : "TODO";
  modo.options[1].disabled = !_soloColoresGarageAnt.length;
  color.textContent = "";
  _soloColoresGarageAnt.forEach(function(c, i) {
    var op = document.createElement("option");
    op.value = String(i); op.textContent = datosColorSoloAntena(c,i).nombre;
    color.appendChild(op);
  });
  if (!_soloColoresGarageAnt.length) {
    var vacio = document.createElement("option");
    vacio.value = ""; vacio.textContent = "Sin color en Garaje";
    color.appendChild(vacio);
  }
  color.value = String(_soloColorIndiceAnt);
  filaColor.style.display = "flex";
  var seleccionado = _soloColoresGarageAnt[_soloColorIndiceAnt], datos = datosColorSoloAntena(seleccionado,_soloColorIndiceAnt);
  _soloControlesAnt.muestra.style.backgroundColor = datos.css;
  _soloControlesAnt.estado.textContent = datos.valido ? datos.nombre : "Sin color en Garaje";
  _soloControlesAnt.pastillas.textContent = "";
  _soloColoresGarageAnt.forEach(function(c,i) {
    var colorDatos=datosColorSoloAntena(c,i), boton=document.createElement("button"), circulo=document.createElement("span");
    boton.type="button";boton.className="solo-control-button solo-color-chip";
    boton.setAttribute("aria-label","Elegir color "+colorDatos.nombre);boton.setAttribute("aria-pressed",i===_soloColorIndiceAnt?"true":"false");
    boton.style.cssText="display:inline-flex;align-items:center;gap:6px;min-height:38px;padding:5px 9px;border:1px solid "+(i===_soloColorIndiceAnt?"#fff":"#596273")+";border-radius:20px;background:#20232b;color:#fff;font-size:12px;touch-action:manipulation";
    circulo.style.cssText="display:inline-block;width:20px;height:20px;flex:0 0 20px;border:1px solid #fff;border-radius:50%;background-color:"+colorDatos.css+";box-shadow:0 0 0 1px #000";
    boton.appendChild(circulo);boton.appendChild(document.createTextNode(colorDatos.nombre));
    boton.addEventListener("click",function(){color.value=String(i);if(!configurarFiltroSoloAntena("GAR",String(i)))mostrarAvisoAnt("No se pudo aplicar el color seleccionado.");});
    _soloControlesAnt.pastillas.appendChild(boton);
  });
  color.disabled = !_soloColoresGarageAnt.length;
  _soloControlesAnt.muestra.style.display = datos.valido ? "inline-block" : "none";
  _soloControlesAnt.orientacion.textContent = "Línea: " + (cfg.orientacion === "H" ? "Horizontal" : "Vertical");
}

function crearControlesSoloAntena(panel) {
  if (!_esSoloPilotoAnt) return;
  var grupo = document.createElement("div"), orientacion = document.createElement("button"), etiquetaModo = document.createElement("label");
  var modo = document.createElement("select"), filaColor = document.createElement("div"), color = document.createElement("select"), muestra = document.createElement("span");
  var tituloColor=document.createElement("strong"),estado=document.createElement("span"),pastillas=document.createElement("div");
  grupo.id = "soloControlesAntena";
  grupo.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin:4px 0";
  orientacion.type = "button"; orientacion.className = "solo-control-button";
  orientacion.style.cssText = "font-size:11px;padding:6px 8px;background:#25303b;color:#fff";
  etiquetaModo.textContent = "Detección:";
  modo.setAttribute("aria-label", "Modo de detección Solo");
  modo.style.cssText = color.style.cssText = "font-size:11px;max-width:100%;padding:5px;background:#20232b;color:#fff";
  modo.innerHTML = '<option value="TODO">Cualquier paso</option><option value="GAR">Solo mi color</option>';
  filaColor.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:8px;width:100%;box-sizing:border-box;min-height:56px;margin:8px 0;padding:9px 10px;border:1px solid #45505f;border-radius:9px;background:#10141a;overflow:visible";
  tituloColor.textContent="Color de Garaje:";
  muestra.style.cssText = "display:inline-block;width:26px;height:26px;flex:0 0 26px;border:2px solid #fff;border-radius:50%;vertical-align:middle;box-shadow:0 0 0 2px #000";
  estado.style.cssText="font-size:12px;font-weight:bold;color:#fff;min-width:90px";
  color.setAttribute("aria-label", "Color rápido de Garaje");
  color.style.cssText += ";min-width:130px";
  pastillas.style.cssText="display:flex;flex-wrap:wrap;gap:7px;width:100%;padding-top:2px";
  filaColor.appendChild(tituloColor);filaColor.appendChild(muestra);filaColor.appendChild(estado);filaColor.appendChild(color);filaColor.appendChild(pastillas);
  grupo.appendChild(orientacion); grupo.appendChild(etiquetaModo); grupo.appendChild(modo);
  panel.appendChild(grupo); panel.appendChild(filaColor);
  _soloControlesAnt = { orientacion:orientacion, modo:modo, color:color, filaColor:filaColor, muestra:muestra, estado:estado, pastillas:pastillas };
  orientacion.addEventListener("click", function(){ aplicarOrientacionSoloAntena(cfg.orientacion === "H" ? "V" : "H"); });
  modo.addEventListener("change", function() {
    if (!configurarFiltroSoloAntena(modo.value, color.value)) {
      modo.value = "TODO";
      mostrarAvisoAnt("Guarda primero los colores de tu moto en el Garaje.");
    }
  });
  color.addEventListener("change", function() {
    if (!configurarFiltroSoloAntena("GAR", color.value)) mostrarAvisoAnt("No se pudo aplicar el color seleccionado.");
  });
  pintarControlesSoloAntena();
}

function crearPanelCamaraAntena() {
  var panel = document.createElement("div");
  panel.id = "panelAjustesCamaraAntena";
  panel.style.cssText = "font-size:11px;color:#ccc;margin:6px 0";
  var lente = document.createElement("select"), luz = document.createElement("select"), datos = document.createElement("div");
  lente.id = "selCamaraAntena"; lente.setAttribute("aria-label", "Cámara de antena");
  luz.id = "selLuzAntena"; luz.setAttribute("aria-label", "Luz de pista");
  datos.id = "telemetriaCamaraAntena"; datos.setAttribute("role", "status");
  lente.style.cssText = luz.style.cssText = "font-size:11px;width:auto;max-width:100%;margin:2px 4px 2px 0";
  luz.innerHTML = _esCamaraUSBDirAnt ?
    '<option value="auto">Webcam: exposición automática</option><option value="sol">Webcam: más oscura</option><option value="interior">Webcam interior: -1 EV</option>' :
    '<option value="auto">Luz Pista: Auto</option><option value="sol">Sol directo (1/1000 s)</option><option value="interior">Nublado / interior (1/400 s)</option>';
  luz.value = _modoLuzAnt;
  lente.addEventListener("change", function() {
    if (!lente.value || lente.value === _camaraPreferida) return;
    _camaraPreferida = lente.value;
    localStorage.setItem(claveCamaraPreferidaAntena(), _camaraPreferida);
    invalidarCalibracionCamaraAntena("Cámara cambiada. Calibra de nuevo con la pista vacía.");
    iniciarCamaraAntena(true);
  });
  luz.addEventListener("change", function() {
    _modoLuzAnt = luz.value;
    var track = _camStream && _camStream.getVideoTracks()[0];
    if (track) aplicarAjustesCamaraAntena(track, true);
  });
  panel.appendChild(lente); panel.appendChild(luz); panel.appendChild(datos);
  crearControlesSoloAntena(panel);
  var referencia = document.getElementById("lblDatos");
  referencia.parentNode.insertBefore(panel, referencia.nextSibling);
  pintarTelemetriaCamaraAntena();
}

function invalidarCalibracionCamaraAntena(mensaje) {
  if (antId) actualizarFlujoAntena(3, "Paso 3 · " + mensaje);
  _calibracionOrdenActiva = "";
  fondoFull = null; calibradaOk = false; est = "SIN_CAL"; framesHit = 0; _trigPendTs = 0;
  _fondoQuietoDesde = 0; _escenaAnteriorFondo = null;
  _prevColorContact = false; _golpeFrames = 0; _golpeDesde = 0; ultMsPorPiloto = {};
  reiniciarFotogramas();
  document.getElementById("lblEstado").textContent = mensaje;
  document.getElementById("lblEstado").style.color = "#ffc107";
  mostrarAvisoAnt(mensaje); enviarTelemetria();
}

function camaraTraseraPreferidaAntena(camaras) {
  return camaras.find(function(c) {
    return c.deviceId && /back|rear|environment|trasera|posterior|camera\s*0/i.test(c.label || "") &&
      !/ultra|wide|macro|gran angular/i.test(c.label || "");
  }) || null;
}
function camaraUSBPreferidaAntena(camaras) {
  return camaras.find(function(c) {
    return c.deviceId && /(usb|webcam|logitech|c920|c922|brio|streamcam)/i.test(c.label || "");
  }) || (camaras.length === 1 ? camaras[0] : null);
}

function enumerarCamarasAntena() {
  if (!navigator.mediaDevices.enumerateDevices) return Promise.resolve([]);
  return navigator.mediaDevices.enumerateDevices().then(function(dispositivos) {
    return dispositivos.filter(function(d){ return d.kind === "videoinput"; });
  }).catch(function(err) {
    console.warn("No se pudieron enumerar las cámaras:", err);
    mostrarAvisoAnt("No se pudo listar las cámaras: " + (err.message || err));
    return [];
  });
}

function pintarSelectorCamarasAntena(camaras, track) {
  var selector = document.getElementById("selCamaraAntena");
  if (!selector) return;
  var actual = track && track.getSettings ? track.getSettings().deviceId : "";
  selector.textContent = "";
  camaras.forEach(function(c, i) {
    var opcion = document.createElement("option");
    opcion.value = c.deviceId;
    opcion.textContent = c.label || ("Cámara " + (i + 1));
    selector.appendChild(opcion);
  });
  if (!camaras.length) {
    var opcion = document.createElement("option");
    opcion.value = ""; opcion.textContent = "Cámara automática";
    selector.appendChild(opcion);
  }
  selector.value = actual || _camaraPreferida || (camaras[0] && camaras[0].deviceId) || "";
}

function pintarTelemetriaCamaraAntena() {
  var el = document.getElementById("telemetriaCamaraAntena");
  if (!el) return;
  var track = _camStream && _camStream.getVideoTracks()[0], ajustes = track && track.getSettings ? track.getSettings() : {};
  var video = document.getElementById("vid");
  var resolucion = ajustes.width && ajustes.height ? ajustes.width + "×" + ajustes.height :
    (video && video.videoWidth ? video.videoWidth + "×" + video.videoHeight : "sin señal");
  var tasa = ajustes.frameRate ? " · cámara " + Math.round(ajustes.frameRate * 10) / 10 + " fps" : "";
  var tiempo = Number(ajustes.exposureTime);
  var exposicion = Number.isFinite(tiempo) && tiempo > 0 ?
    (/Android/i.test(navigator.userAgent || "") && /Chrome|Chromium/i.test(navigator.userAgent || "") ?
      " · tiempo informado 1/" + Math.round(10000 / tiempo) + " s" : " · tiempo informado " + tiempo + " (unidad no confirmada)") :
    " · tiempo de exposición no informado";
  el.textContent = (track && track.label ? track.label : "Lente no identificada") + " · " + resolucion + tasa +
    " · vídeo observado " + _fpsVideo + " fps · análisis " + _fpsVal + " fps · " + _luzEstadoAnt + exposicion;
}

function ajustarRangoCamaraAntena(valor, rango) {
  var min = Number(rango.min), max = Number(rango.max), paso = Number(rango.step);
  if (!Number.isFinite(min) || !Number.isFinite(max) || max < min) throw new Error("Rango de cámara no válido.");
  valor = Math.max(min, Math.min(max, valor));
  if (paso > 0) valor = Math.max(min, Math.min(max, min + Math.round((valor - min) / paso) * paso));
  return Math.round(valor * 10000) / 10000;
}

function aplicarAjustesCamaraAntena(track, recalibrar) {
  var selector = document.getElementById("selLuzAntena"), selectorCamara = document.getElementById("selCamaraAntena");
  if (_cameraSettingsBusy || !track) return Promise.resolve();
  if (!track.applyConstraints) {
    _luzEstadoAnt = "Ajustes de exposición no disponibles";
    pintarTelemetriaCamaraAntena(); mostrarAvisoAnt(_luzEstadoAnt);
    return Promise.resolve();
  }
  _cameraSettingsBusy = true; if (selector) selector.disabled = true; if (selectorCamara) selectorCamara.disabled = true;
  var caps, base;
  try {
    caps = track.getCapabilities ? track.getCapabilities() : {};
    base = track.getConstraints ? track.getConstraints() : {};
  } catch (err) {
    _cameraSettingsBusy = false; if (selector) selector.disabled = false; if (selectorCamara && !_camStarting) selectorCamara.disabled = false;
    _luzEstadoAnt = "No se pudieron consultar los ajustes: " + (err.message || err);
    console.error(_luzEstadoAnt, err); mostrarAvisoAnt(_luzEstadoAnt); pintarTelemetriaCamaraAntena();
    return Promise.resolve();
  }
  base = Object.assign({}, base); delete base.advanced;
  var enfoque = caps.focusMode && caps.focusMode.indexOf("continuous") >= 0;
  var modo = _modoLuzAnt, manual = modo !== "auto" && /Android/i.test(navigator.userAgent || "") &&
    /Chrome|Chromium/i.test(navigator.userAgent || "") && caps.exposureMode &&
    caps.exposureMode.indexOf("manual") >= 0 && caps.exposureTime;
  function opciones(usandoManual) {
    var ajuste = {};
    if (enfoque) ajuste.focusMode = "continuous";
    if (caps.whiteBalanceMode && caps.whiteBalanceMode.indexOf("continuous") >= 0) ajuste.whiteBalanceMode = "continuous";
    if (usandoManual) {
      ajuste.exposureMode = "manual";
      ajuste.exposureTime = ajustarRangoCamaraAntena(modo === "sol" ? 10 : 25, caps.exposureTime);
    } else {
      if (caps.exposureMode && caps.exposureMode.indexOf("continuous") >= 0) ajuste.exposureMode = "continuous";
      if (caps.exposureCompensation) {
        var compensacion = ajustarRangoCamaraAntena(modo === "auto" ? 0 :
          (modo === "sol" || _esCamaraUSBDirAnt && modo === "interior" ? -1 : -0.5), caps.exposureCompensation);
        if (modo === "auto" || compensacion < 0) ajuste.exposureCompensation = compensacion;
      }
    }
    return ajuste;
  }
  function aplicar(ajuste) {
    return track.applyConstraints(Object.assign({}, base, {advanced:[ajuste]})).then(function() {
      var real = track.getSettings ? track.getSettings() : {};
      if (ajuste.exposureMode === "manual" &&
          (real.exposureMode !== "manual" || !Number.isFinite(real.exposureTime) ||
           Math.abs(real.exposureTime - ajuste.exposureTime) > Math.max(0.01, Number(caps.exposureTime.step) || 0))) {
        throw new Error("El navegador no confirmó la exposición manual.");
      }
      if (modo === "auto") _luzEstadoAnt = "Exposición automática";
      else if (ajuste.exposureMode === "manual") _luzEstadoAnt = "Exposición confirmada: 1/" + Math.round(10000 / real.exposureTime) + " s";
      else if (ajuste.exposureCompensation < 0 && real.exposureCompensation === ajuste.exposureCompensation)
        _luzEstadoAnt = "Compensación " + real.exposureCompensation + " EV; velocidad no garantizada";
      else _luzEstadoAnt = "Exposición rápida no disponible o no confirmada";
    });
  }
  return Promise.resolve().then(function(){ return aplicar(opciones(!!manual)); }).catch(function(err) {
    console.warn("No se pudo aplicar el ajuste de exposición:", err);
    if (!manual) throw err;
    return aplicar(opciones(false));
  }).catch(function(err) {
    _luzEstadoAnt = "Error al ajustar exposición: " + (err.message || err);
    mostrarAvisoAnt(_luzEstadoAnt);
    console.error("No se pudo ajustar la cámara:", err);
  }).finally(function() {
    _cameraSettingsBusy = false; if (selector) selector.disabled = false; if (selectorCamara && !_camStarting) selectorCamara.disabled = false;
    if (_camStream && _camStream.getVideoTracks()[0] === track) {
      if (recalibrar) invalidarCalibracionCamaraAntena("Luz cambiada. Calibra de nuevo con la pista vacía.");
      pintarTelemetriaCamaraAntena();
    }
  });
}

prepararZonaPistaAnt();
crearPanelCamaraAntena();
conectarZonaPistaAnt();

function iniciarCamaraAntena(reinicio) {
  if (!antenaPuedeOperar()) return Promise.resolve(false);
  if (_camStarting) return _camStarting;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    document.getElementById("lblEstado").textContent = "CAMARA NO DISPONIBLE EN ESTE NAVEGADOR";
    camOk = false; enviarTelemetria();
    return Promise.resolve(false);
  }
  if (reinicio) detenerStreamCamaraAntena();
  var video = document.getElementById("vid");
  video.pause(); video.srcObject = null; video.removeAttribute("poster"); video.load();
  ajustarMarcoImagenAnt();
  camOk = false;
  _cameraStartedWall = Date.now(); _lastVideoFrameWall = 0; _lastVideoFrameTs = 0; _lastVideoMediaTime = null;
  _lastVisionProcessMono = 0; _fpsVideoCnt = 0; _fpsVideoTs = 0; _fpsVideo = 0; _ultimoPresented = null; _resTxt = "";
  enviarTelemetria();
  var selector = document.getElementById("selCamaraAntena");
  if (selector) selector.disabled = true;
  function adquirirCamara(id) {
    var identificador = id ? { deviceId:{ exact:id } } : { facingMode:{ ideal:"environment" } };
    var alta = {width:{ideal:1280},height:{ideal:720},aspectRatio:{ideal:1.7777777778},
      frameRate:_esCamaraUSBDirAnt?{ideal:30,min:24}:{ideal:60,min:30}};
    var flexible = {width:{ideal:1280},height:{ideal:720},aspectRatio:{ideal:1.7777777778},
      frameRate:_esCamaraUSBDirAnt?{ideal:30}:{ideal:60}};
    var intentos = [Object.assign({}, identificador, alta), Object.assign({}, identificador, flexible), identificador];
    if (id) intentos.push(Object.assign({facingMode:{ideal:"environment"}}, flexible), {facingMode:{ideal:"environment"}});
    function intentar(i) {
      return navigator.mediaDevices.getUserMedia({video:intentos[i],audio:false}).catch(function(err) {
        if (err.name === "NotAllowedError" || err.name === "SecurityError" || i + 1 >= intentos.length) throw err;
        if (id && i === 2) mostrarAvisoAnt("La cámara elegida no está disponible; se probará la trasera automática.");
        return intentar(i + 1);
      });
    }
    return intentar(0);
  }
  _camStarting = enumerarCamarasAntena().then(function(camaras) {
    var elegida = _camaraPreferida || (_esCamaraUSBDirAnt ?
      (camaraUSBPreferidaAntena(camaras) || {}).deviceId || "" :
      (camaraTraseraPreferidaAntena(camaras) || {}).deviceId || "");
    return adquirirCamara(elegida).then(function(stream) {
      return enumerarCamarasAntena().then(function(actualizadas) {
        var track = stream.getVideoTracks()[0], ajustes = track && track.getSettings ? track.getSettings() : {};
        var principal = !_camaraPreferida && !elegida ?
          (_esCamaraUSBDirAnt ? camaraUSBPreferidaAntena(actualizadas) : camaraTraseraPreferidaAntena(actualizadas)) : null;
        if (!principal || !ajustes.deviceId || principal.deviceId === ajustes.deviceId) return {stream:stream, camaras:actualizadas};
        stream.getTracks().forEach(function(tr){ tr.stop(); });
        return adquirirCamara(principal.deviceId).then(function(nuevo){return {stream:nuevo, camaras:actualizadas};});
      });
    });
  })
    .then(function(resultado) {
      var st = resultado.stream;
      if (_cerrandoAntena) { st.getTracks().forEach(function(tr){ tr.stop(); }); return false; }
      _camStream = st;
      var v = document.getElementById("vid"); v.srcObject = st;
      try {
        var tr = st.getVideoTracks()[0];
        var streamRef = st;
        if (tr) tr.onmute = function() {
          if (_camStream !== streamRef) return;
          camOk = false; _ultTxtAnt = "CAMARA PAUSADA"; _ultTxtTs = ahoraSrv(); enviarTelemetria();
        };
        if (tr) tr.onunmute = function() {
          if (_camStream !== streamRef) return;
          _ultTxtAnt = "CAMARA RECUPERADA, ESPERANDO FOTOGRAMAS"; _ultTxtTs = ahoraSrv();
        };
        if (tr) tr.onended = function() {
          if (_camStream !== streamRef) return;
          camOk = false; _ultTxtAnt = "CAMARA DESCONECTADA"; _ultTxtTs = ahoraSrv(); enviarTelemetria();
        };
        var real = tr && tr.getSettings ? tr.getSettings().deviceId : "";
        if (_camaraPreferida && real && real !== _camaraPreferida) {
          _camaraPreferida = ""; localStorage.removeItem(claveCamaraPreferidaAntena());
          mostrarAvisoAnt("No se pudo abrir la cámara elegida; comprueba la lente activa.");
        }
        pintarSelectorCamarasAntena(resultado.camaras, tr);
      } catch (e) { console.error("No se pudo leer la cámara activa:", e); mostrarAvisoAnt("No se pudo leer la cámara activa: " + (e.message || e)); }
      return Promise.resolve(v.play()).then(function(){
        pintarOverlaysVisor(); iniciarBucleVision(!!reinicio);
        return aplicarAjustesCamaraAntena(tr, false).then(function(){
          pintarTelemetriaCamaraAntena();
          if (antId && _pasoFlujoAntena < 3) actualizarFlujoAntena(3);
          return true;
        });
      });
    }).catch(function(e) {
      detenerStreamCamaraAntena(); camOk = false;
      var mensaje = e.message || "No se pudo iniciar la cámara";
      if (e.name === "NotAllowedError" || e.name === "SecurityError") mensaje = "Permiso de cámara denegado. Autorízalo en el navegador.";
      else if (e.name === "NotFoundError" || e.name === "DevicesNotFoundError") mensaje = "No se encontró una cámara disponible.";
      else if (e.name === "NotReadableError" || e.name === "TrackStartError") mensaje = "La cámara está ocupada por otra aplicación.";
      document.getElementById("lblEstado").textContent = "ERROR CAMARA: " + mensaje;
      document.getElementById("lblEstado").style.color = "#ff4d5e";
      if (antId) actualizarFlujoAntena(2, "Paso 2 · " + mensaje);
      enviarTelemetria();
      return false;
    }).finally(function(){ _camStarting = null; if (selector) selector.disabled = false; });
  return _camStarting;
}
if (_esSoloPilotoAnt) {
  window.addEventListener("message", function(ev) {
    if (ev.source !== window.parent || ev.origin !== location.origin || !ev.data || ev.data.tipo !== "mx-solo-piloto") return;
    if (ev.data.accion === "configurar") cargarColoresSoloAntena(ev.data.colores);
    else if (ev.data.accion === "calibrar") calibrarFondo();
    else if (ev.data.accion === "iniciar") cfg.estado = "EN_CURSO";
  });
  iniciarCamaraAntena().then(function(ok) {
    if (!ok) window.parent.postMessage({ tipo: "mx-solo-antena", error: document.getElementById("lblEstado").textContent }, location.origin);
  });
} else if (_esAmistosaAnt) {
  validarAccesoAntenaAmistosa().then(function() {
    conectarSseSala();
    conectarZonaPistaAnt();
    mxPresencia.crear({ elemento:"presenciaAntena" });
    setInterval(function() {
      if (!_paginaAntenaActiva || !antenaPuedeOperar()) return;
      fetch(FB + "/rolesAntena/" + antId + ".json", { method: "PATCH", body: JSON.stringify({ ts: ahoraSrv() }) }).catch(function(){});
      fetch(FB + "/pilotos/" + _amistosaUidAnt + ".json", { method: "PATCH", body: JSON.stringify({ enPista: true, tsActivo: ahoraSrv() }) }).catch(function(){});
    }, 5000);
    iniciarCamaraAntena();
  }).catch(function(err) {
    console.error("Acceso a antena amistosa denegado:", err);
    document.getElementById("lblEstado").textContent = err.message;
    setTimeout(function() { location.replace("piloto.html"); }, 1800);
  });
} else if (!_antenaBloqueadaRol) {
  conectarSseSala();
  iniciarCamaraAntena();
}