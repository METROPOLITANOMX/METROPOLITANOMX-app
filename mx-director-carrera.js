var _radarArm = null, _radarMaxKmh = 0, _radarPrevModo = "";
var _radarIndependienteDir = {}, _radarInicioDir = 0, _radarCambiandoDir = false;
var _monitorResetPendiente = false;

var _geminiActaDirOcupada = false;
var _autoMangaPendienteDir = false, _autoMangaReintentoDir = 0;
function fetchCarreraFirebase(url, opciones) {
  if (typeof mxDirectorFirebaseFetch === "function") return mxDirectorFirebaseFetch(url, opciones);
  return fetch(url, opciones);
}
function jsonCarreraFirebase(url, opciones) {
  return fetchCarreraFirebase(url, opciones).then(function(res) {
    if (!res.ok) throw new Error("Firebase HTTP " + res.status);
    return res.json();
  });
}

function cambiarAutoMangaDir() {
  if (_autoMangaPendienteDir) return;
  _autoMangaPendienteDir = true;
  mxMonitor.configurarAutoManga(FB).then(function(res) {
    rootCache.sala = res.sala;
    pintarAutoMangaDir();
  }).catch(function(err) { errorMonitorDir(err); alert("No se pudo cambiar AUTO-MANGA: " + err.message); })
    .finally(function() { _autoMangaPendienteDir = false; });
}

function pintarAutoMangaDir() {
  var boton = document.getElementById("btnAutoMangaDir"), activo = !!(rootCache.sala || {}).autoManga;
  boton.textContent = "🤖 AUTO-MANGA: " + (activo ? "ON" : "OFF");
  boton.setAttribute("aria-pressed", String(activo));
}

function vigilarAutoMangaDir() {
  pintarAutoMangaDir();
  var s = rootCache.sala || {}, m = s.monitor;
  if (!s.autoManga || !m || m.estado !== "ACTIVO" || _autoMangaPendienteDir || Date.now() < _autoMangaReintentoDir) return;
  var fin = mxMonitor.limite(m), restante = fin - ahoraSrv(), avisos = m.avisosAuto || {};
  if (!fin || restante <= 0) return;
  var aviso = restante <= 60000 && !avisos.una ? "una" :
    restante <= 120000 && restante > 60000 && Number(m.duracionMin) >= 2 && !avisos.dos ? "dos" : "";
  if (!aviso) return;
  _autoMangaPendienteDir = true;
  mxMonitor.avisarAutoManga(FB, m.id, aviso).then(function(res) {
    if (res.cambiado) { rootCache.sala = res.sala; mxHablar(res.resultado.texto); }
  }).catch(function(err) { _autoMangaReintentoDir = Date.now() + 5000; errorMonitorDir(err); })
    .finally(function() { _autoMangaPendienteDir = false; });
}

function salidaNulaDir() {
  var m = (rootCache.sala || {}).monitor;
  if (!m || m.estado !== "ACTIVO") { alert("No hay una salida activa que anular."); return; }
  if (_monitorResetPendiente) return;
  _monitorResetPendiente = true;
  mxMonitor.anularSalida(FB, m.id).then(function(res) {
    rootCache.sala = res.sala;
    document.getElementById("confirmarFinMangaDir").hidden = true;
    mxHablar("Salida nula. Todos a parrilla.");
    pintarDirUI();
    return Promise.all(res.resultado.participantes.map(function(id) { return mxMonitor.limpiarPiloto(FB, id, m); }));
  }).then(function() {
    document.getElementById("estadoAccionesDirectasDir").textContent = "✅ Salida anulada. Pilotos a parrilla.";
  }).catch(function(err) { errorMonitorDir(err); alert("No se pudo completar la salida nula: " + err.message); })
    .finally(function() { _monitorResetPendiente = false; });
}

function banderaRojaDir() {
  ponerBandera("ROJA");
  finalizarMonitorDir(true);
}

function boxesNuevaMangaDir() {
  hablarYAntenas("Todos a boxes", true, true, true);
  nuevaMangaDir();
}

function iniciarEntrenamientoLibreDir() {
  if (rootCache.sala && rootCache.sala.monitor && rootCache.sala.monitor.estado === "ACTIVO") {
    alert("Finaliza la sesión actual antes de iniciar otra."); return;
  }
  document.getElementById("selJuego").value = "ENTRENAMIENTO";
  document.getElementById("selDur").value = "0";
  return cmdSala("ENTRENAMIENTO");
}

function copiarResultadosDirectoDir() {
  var estado = document.getElementById("estadoAccionesDirectasDir"), texto;
  try { texto = textoActaLocalDir(datosActaMangaDir()); }
  catch (err) { estado.textContent = "❌ " + err.message; return; }
  if (!navigator.clipboard || !navigator.clipboard.writeText) {
    estado.textContent = "❌ Portapapeles no disponible; abre Clasificación para copiar el acta.";
    return;
  }
  return navigator.clipboard.writeText(texto).then(function() {
    estado.textContent = "✅ Resultados copiados.";
  }).catch(function(err) {
    console.error("No se pudieron copiar los resultados:", err);
    estado.textContent = "❌ No se pudieron copiar los resultados: " + err.message;
  });
}

function hablarYAntenas(texto, conBeep, tambienLocal, urgente, tipo, destinoUid) {
  if (!texto) return;
  var ts=ahoraSrv(), playAt=ts+1000, id="mg_"+ts+"_"+Math.random().toString(36).slice(2,5);
  if (tambienLocal !== false) mxProgramarAudioPista(id,playAt,!!conBeep,texto);
  var mensaje={ id:id,ts:ts,playAt:playAt,texto:texto,beep:!!conBeep,urgente:!!(urgente||conBeep),tipo:tipo||"",destinoUid:destinoUid||"" };
  return tokenRadioDir().then(function(){
    return fetchCarreraFirebase(FB + "/sala/megafonia.json", {method:"PUT",body:JSON.stringify(mensaje)});
  }).then(function(r){
    if(!r.ok)throw new Error("HTTP "+r.status+". Comprueba la conexión y, si falta permiso, inicia sesión Firebase en Setup y Antenas.");
    var estado=document.getElementById("estadoEnvioMegaDir");if(estado)estado.textContent="";
  }).catch(function(err){
    console.error("No se pudo enviar megafonía:",err);
    var estado=document.getElementById("estadoEnvioMegaDir");if(estado)estado.textContent="❌ No se pudo enviar la orden: "+err.message;
    var estadoDirecto=document.getElementById("estadoAccionesDirectasDir");if(estadoDirecto)estadoDirecto.textContent="❌ No se pudo enviar la orden: "+err.message;
  });
}

function crearAudioPlanSalida(id, tipo, salidaAt) {
  var plan=[], sufijo=String(id||salidaAt), objetivo=Number(salidaAt)||0;
  function agregar(segundos,texto,beep) {
    plan.push({id:"salida_"+sufijo+"_"+String(segundos),ts:objetivo-Number(segundos)*1000,texto:texto,beep:!!beep});
  }
  if(tipo==="WARMUP") {
    [60,30,10].forEach(function(segundos) {
      agregar(segundos,segundos===60?"Ultimo minuto de warm-up":segundos===30?"Treinta segundos de warm-up":"Diez segundos para fin de warm-up",false);
    });
    agregar(0,"Fin de warm-up. Atencion pilotos, llamada a parrilla de salida",true);
  } else {
    if(tipo==="SALIDA_30") [20,10,5,4,3,2,1].forEach(function(segundos) {
      agregar(segundos,segundos===20?"Quedan veinte segundos":segundos===10?"Diez segundos":String(segundos),false);
    });
    else if(tipo==="VALLA_MX") [20,10,9,8,7,6,5].forEach(function(segundos) {
      agregar(segundos,segundos===20?"Quedan veinte segundos":String(segundos),false);
    });
    else if(tipo==="ENTRENAMIENTO") [5,4,3,2,1].forEach(function(segundos) { agregar(segundos,String(segundos),false); });
    agregar(0,tipo==="VALLA_MX"?"¡Valla abajo!":"¡Salida!",true);
  }
  return plan;
}

function ejecutarComandoVozDirector(texto) {
  var t = String(texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.,;:!?¡¿]/g, " ").replace(/\s+/g, " ").trim();
  t = t.replace(/^(comando|director)\s+/, "");
  var o = t, acciones = [
    [/\biniciar (warm ?up|calentamiento)\b|^calentamiento$/, "Iniciando warm up", function() { cmdSala("WARMUP"); }],
    [/\b(valla mx|valla|salida)\b/, "Valla MX", function() { cmdSala("VALLA_MX"); }],
    [/\b(parar manga|detener|parar|deten|stop|alto)\b/, "Manga detenida", function() { cmdSala("ESPERA"); }],
    [/\bnueva manga\b/, "Nueva manga", function() { nuevaMangaDir(); }],
    [/\bbandera amarilla\b/, "Bandera amarilla", function() { ponerBandera("AMARILLA"); }],
    [/\b(bandera verde|pista abierta)\b/, "Pista abierta", function() { ponerBandera("VERDE"); }],
    [/\bultima vuelta\b/, "Última vuelta", function() { ponerBandera("CUADROS"); hablarYAntenas("Ultima vuelta", true, true, true); }],
    [/\btodos a boxes\b/, "Todos a boxes", function() { cmdSala("ESPERA"); hablarYAntenas("Todos a boxes", true, true, true); }],
    [/\bmodo carrera normal\b/, "Modo carrera normal", function() { cambiarModoJuegoVoz("NORMAL"); }],
    [/\bmodo bomba reloj\b/, "Modo bomba reloj", function() { cambiarModoJuegoVoz("BOMBA"); }],
    [/\bmodo eliminacion\b/, "Modo eliminación", function() { cambiarModoJuegoVoz("ELIM"); }],
    [/\bmodo rey de la pista\b/, "Modo rey de la pista", function() { cambiarModoJuegoVoz("REY"); }],
    [/\bmodo superpole\b/, "Modo superpole", function() { cambiarModoJuegoVoz("SUPERPOLE"); }],
    [/\bmodo ruleta loca\b/, "Modo ruleta loca", function() { cambiarModoJuegoVoz("RULETA"); }]
  ];
  for (var i = 0; i < acciones.length; i++) {
    if (acciones[i][0].test(o)) { acciones[i][2](); return acciones[i][1]; }
  }
  return null;
}

function toggleDictadoMicro() {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, lbl = document.getElementById("lblMicroEst"), btn = document.getElementById("btnMicroDir");
  if (!SR) { lbl.style.color = "#ff6b6b"; lbl.textContent = "Tu navegador no soporta dictado directo."; return; }
  if (_escuchandoMicro && _recogMicro) { try { _recogMicro.stop(); } catch (e) {} return; }
  if (_mxSpeechActive) { lbl.textContent = "Espera a que termine el aviso de voz."; return; }
  _recogMicro = new SR(); _recogMicro.lang = "es-ES"; _recogMicro.interimResults = false; _recogMicro.maxAlternatives = 1;
  _escuchandoMicro = true; btn.textContent = "🔴 ESCUCHANDO..."; btn.style.background = "#ffc107"; btn.style.color = "#000";
  lbl.style.color = "#20c997"; lbl.textContent = "🎙️ Habla ahora...";
  _recogMicro.onresult = function(ev) {
    var txt = ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript : "";
    if (!txt) return;
    var cmd = ejecutarComandoVozDirector(txt);
    if (cmd !== null) {
      lbl.style.color = cmd ? "#20c997" : "#ffc107";
      lbl.textContent = "🎙️ Orden ejecutada: " + cmd;
      return;
    }
    document.getElementById("inpMega").value = txt; enviarMegafonia(txt, true); lbl.style.color = "#20c997"; lbl.textContent = "📢 Enviado: \"" + txt + "\"";
  };
  _recogMicro.onerror = function(e) { lbl.style.color = "#ff6b6b"; lbl.textContent = "Error microfono (" + (e.error || "permiso") + ")"; };
  _recogMicro.onend = function() { _escuchandoMicro = false; btn.textContent = "🎙️ HABLAR"; btn.style.background = "linear-gradient(180deg,#ff6b6b,#e03131)"; btn.style.color = "#fff"; };
  var quitarCaptura = mxRegistrarCapturaVoz(_recogMicro, function(){
    lbl.textContent = "Micrófono interrumpido mientras se reproduce un aviso.";
  });
  try { _recogMicro.start(); } catch (e) {
    quitarCaptura(); _escuchandoMicro = false;
    btn.textContent = "🎙️ HABLAR"; btn.style.background = "linear-gradient(180deg,#ff6b6b,#e03131)"; btn.style.color = "#fff";
    lbl.style.color = "#ff6b6b"; lbl.textContent = "No se pudo iniciar el micrófono: " + e.message;
  }
}

function abrirBolsillo() { mxAbrirBolsillo(function(){ desbloquearAudioD(false); }); }
function iniciarUnlockBol(ev) { mxIniciarUnlockBolsillo(ev); }
function cancelarUnlockBol(ev) { mxCancelarUnlockBolsillo(ev); }

function verFotoFinish() {
  document.getElementById("modalFf").style.display = "flex"; document.getElementById("txtFfInfo").textContent = "Cargando Foto-Finish..."; document.getElementById("imgFf").src = "";
  var pils = rootCache.pilotos || {};
  jsonCarreraFirebase(FB_FF).then(function(ff) {
    if (!ff || !ff.img) { document.getElementById("txtFfInfo").textContent = "Aun no hay Foto-Finish."; return; }
    document.getElementById("imgFf").src = ff.img;
    var nomP = (ff.pid && pils[ff.pid]) ? pils[ff.pid].nombre : (ff.modo === "TODO" ? "Cualquier moto" : "Paso en meta");
    document.getElementById("txtFfInfo").textContent = (ff.antNom || "Meta") + " • " + nomP + " • Paso " + new Date(ff.ts).toLocaleTimeString("es-ES") +
      (ff.tsCaptura ? " • Foto " + Math.max(0,Number(ff.retrasoCapturaMs)||0) + " ms después del paso" : "");
  }).catch(function(){ document.getElementById("txtFfInfo").textContent = "Sin foto."; });
}

function cmdSala(est, limpiar) {
  desbloquearAudioD(false);
  if ((est === "WARMUP" || est === "SALIDA_30" || est === "VALLA_MX" || est === "ENTRENAMIENTO") && !mxExigirReloj()) return;
  var salaActual = rootCache.sala || {}, monitorActual = salaActual.monitor;
  if (!limpiar && _monitorResetPendiente) { alert("Espera a que termine la preparación de la nueva manga."); return; }
  if (est === "ESPERA" && !limpiar && monitorActual && monitorActual.estado === "ACTIVO") {
    finalizarMonitorDir(true);
    return;
  }
  if ((est === "SALIDA_30" || est === "VALLA_MX" || est === "ENTRENAMIENTO") && monitorActual && monitorActual.estado === "ACTIVO") {
    alert("Finaliza la sesión actual antes de iniciar otra."); return;
  }
  if (est === "WARMUP" && monitorActual && monitorActual.estado === "ACTIVO") {
    alert("Finaliza la sesión actual antes de iniciar el Warm-Up."); return;
  }
  if ((est === "SALIDA_30" || est === "VALLA_MX" || est === "ENTRENAMIENTO") && monitorActual && monitorActual.estado === "FINALIZADO" && !monitorActual.descartado &&
      !confirm("Al iniciar otra sesión se archivará la manga anterior y se comprobará su clasificación. ¿Continuar?")) return;
  if (est === "ENTRENAMIENTO" && document.getElementById("selJuego").value !== "ENTRENAMIENTO") {
    alert("Selecciona Entrenamiento Libre."); return;
  }
  var checklist = obtenerChecklistManga();
  if(typeof mxDemoDireccionSolicitada!=="undefined" && mxDemoDireccionSolicitada)checklist={metaLista:true,completo:true,faltantes:[]};
  if (est === "WARMUP" && !checklist.metaLista) {
    mxHablar("Calibra primero la pista vacia antes de iniciar el warm up");
    alert("⚠️ Antes del Warm-Up, conecta la cámara Meta, comprueba que transmite fotogramas y calibra la pista vacía. La antena de refuerzo es opcional.");
    return;
  }
  if ((est === "SALIDA_30" || est === "VALLA_MX" || est === "ENTRENAMIENTO") && !checklist.completo) {
    var msgChecklist = "⚠️ No se puede lanzar la manga. Completa la checklist:\n\n• " + checklist.faltantes.join("\n• ");
    var estadoDir = document.getElementById("lblEstadoGlobDir");
    if (estadoDir) estadoDir.textContent = "⛔ Checklist incompleta: " + checklist.faltantes.join(" · ");
    alert(msgChecklist);
    return;
  }
  _radarArm = null;
  _ultRondaElim = 0; _ultRondaRuleta = 0; _bombaExplotada = false; avisoLipoP = false; avisoFinManga = false; _ultSecLoc = -999; _ultSecWu = -1; _wuFinAviso = false; _salidaShowHasta = 0;
  var ahCmd = ahoraSrv();
  var keepVideo = est === "WARMUP" || (est !== "ESPERA" && (testOn || _calibracionFeed));
  var pay = { estado: est, tsInicio: 0, tsCuenta: 0, salidaAt: null, ruleta: null, audioPlan: [], dirTs: ahCmd, dirSession: dirSessionId, verVivo: keepVideo };
  if (est === "ESPERA") {
    pay.warmupMonitor = null;
    pay.radarActivo = false; pay.radarLastKmh = 0; pay.radarMaxKmh = 0; pay.radarLastTxt = "";
  }
  if (est === "WARMUP" || est === "SALIDA_30" || est === "VALLA_MX" || est === "ENTRENAMIENTO") pay.relojPreparado = false;
  var modoRestaurado = "";
  if (rootCache.sala && rootCache.sala.estado === "RADAR" && _radarPrevModo) { modoRestaurado = _radarPrevModo; pay.modoDet = modoRestaurado; }
  var anuncio = "", beepAnuncio = false, urgenteAnuncio = false;
  if (est === "WARMUP") {
    pay.salidaAt = ahCmd + 3500; pay.tsInicio = pay.salidaAt + 180000;
    pay.warmupMonitor = mxMonitor.crear(pay.salidaAt, 0, "ENTRENAMIENTO", rootCache.pilotos, salaActual.excluidos, rootCache.garaje, false, salaActual);
    pay.audioPlan=crearAudioPlanSalida("warmup_"+pay.tsInicio,"WARMUP",pay.tsInicio);
    anuncio = "Atencion pilotos, el warm up comienza en unos segundos"; beepAnuncio = true; urgenteAnuncio = true;
  }
  if (est === "SALIDA_30") {
    pay.tsCuenta = ahCmd + 30000; pay.tsInicio = pay.tsCuenta; pay.salidaAt = pay.tsInicio;
    anuncio = "Atencion pilotos, llamada a parrilla, treinta segundos para la salida"; beepAnuncio = true;
  }
  if (est === "VALLA_MX") {
    pay.tsCuenta = ahCmd + 30000;
    pay.tsInicio = pay.tsCuenta - 4000 + Math.floor(Math.random() * 5000);
    pay.salidaAt = pay.tsInicio;
    anuncio = "Atencion pilotos, llamada a parrilla, treinta segundos para la salida"; beepAnuncio = true;
  }
  if (est === "ENTRENAMIENTO") {
    pay.estado = "SALIDA_30"; pay.tsInicio = ahCmd + 6000; pay.tsCuenta = pay.tsInicio; pay.salidaAt = pay.tsInicio;
  }
  if (est === "SALIDA_30" || est === "VALLA_MX" || est === "ENTRENAMIENTO") {
    if ((salaActual.modoDet || "TODO") === "TODO" || salaActual.modoDet === "RADAR") pay.modoDet = "HIBRIDO";
    pay.modoJuego = document.getElementById("selJuego").value;
    pay.duracionMin = Number(document.getElementById("selDur").value) || 0;
    pay.monitor = mxMonitor.crear(pay.tsInicio, pay.duracionMin, pay.modoJuego, rootCache.pilotos, salaActual.excluidos, rootCache.garaje, true, salaActual);
    pay.monitor.requiereConfirmacionDireccion = true;
    pay.monitor.pasosIdentificados = true;
    pay.monitor.holeshotAutomatico = est === "VALLA_MX";
    pay.audioPlan=crearAudioPlanSalida(pay.monitor.id,est,pay.salidaAt);
  }
  if (limpiar) { pay.monitor = null; pay.audioPlan = []; }
  if (est === "ESPERA") { pay.tsInicio = 0; anuncio = "Manga detenida"; }
  var escrituraSala=(pay.monitor||limpiar)
    ? mxMonitor.reemplazarManga(FB,pay).then(function(res){if(!res.cambiado)throw new Error("La sala cambió antes de guardar la nueva manga");return res.sala;})
    : fetchCarreraFirebase(FB + "/sala.json", { method: "PATCH", body: JSON.stringify(pay) }).then(function(resp){ if (!resp.ok) throw new Error("HTTP " + resp.status); return null; });
  return escrituraSala.then(function(salaActualizada) {
      mxAvisarSalidaTardia(pay.salidaAt);
      if(salaActualizada)rootCache.sala=salaActualizada;
      else {
        if (!rootCache.sala) rootCache.sala = {};
        Object.assign(rootCache.sala, pay);
      }
      if (pay.monitor) {
        Object.keys(pay.monitor.participantes).forEach(function(id) {
          mxMonitor.proyectar(FB, pay.monitor, id).catch(errorMonitorDir);
        });
      }
      testOn = false; _calibracionFeed = keepVideo;
      if (est === "ESPERA") {
        _radarArm = null; _radarMaxKmh = 0; _radarPrevModo = "";
        if (_radarIndependienteDir.timer) clearTimeout(_radarIndependienteDir.timer);
        _radarIndependienteDir = {}; _radarInicioDir = 0;
      }
      var b = document.getElementById("btnToggleTest");
      if (b) { b.textContent = "🎥 TEST VIVO"; b.style.background = "linear-gradient(180deg,#845ef7,#5f3dc4)"; }
      if (modoRestaurado) _radarPrevModo = "";
      if (est === "WARMUP") {
        document.getElementById("acc_wu").style.display = "block";
        document.getElementById("arw_acc_wu").textContent = "▼";
        refrescarWarmupManual();
      }
      if (est === "SALIDA_30" || est === "VALLA_MX") {
        Object.keys(rootCache.pilotos || {}).forEach(function(k){ if (rootCache.pilotos[k]) rootCache.pilotos[k].tsUltimoPaso = 0; });
      }
      actualizarCronosDir();
      if (anuncio) hablarYAntenas(anuncio, beepAnuncio, true, urgenteAnuncio);
    })
    .catch(function(err) {
      var msg = "No se pudo actualizar la manga en Firebase (" + ((err && err.message) || "sin conexión") + ").";
      var status = document.getElementById("lblEstadoGlobDir");
      if (status) status.textContent = "❌ " + msg;
      alert(msg);
    });
}
function lanzarRuletaManual() {
  var pils = ordenarPilotos(rootCache.pilotos, rootCache.sala), pool = (pils.length <= 1) ? RULETA_RETOS.filter(function(r){ return r.solo; }) : RULETA_RETOS;
  var ret = pool[Math.floor(Math.random() * pool.length)], rnd = Math.floor(ahoraSrv() / 1000);
  fetchCarreraFirebase(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ modoJuego: "RULETA", ruleta: { ronda: rnd, titulo: ret.tit, texto: ret.tit + ": " + ret.txt, voz: ret.voz, ts: ahoraSrv() }, dirTs: ahoraSrv(), dirSession: dirSessionId }) })
    .then(function(res){if(!res.ok)throw new Error("Firebase HTTP "+res.status);}).catch(function(err){ errorMonitorDir(err); });
  hablarYAntenas(ret.voz, true);
}
function cambiarModoJuegoVoz(modo) {
  if (rootCache.sala && rootCache.sala.monitor) {
    alert("Usa el selector para preparar la siguiente sesión, o inicia una nueva manga."); return;
  }
  if (!rootCache.sala) rootCache.sala = {};
  rootCache.sala.modoJuego = modo;
  fetchCarreraFirebase(FB + "/sala.json", { method:"PATCH", body:JSON.stringify({ modoJuego:modo, dirTs:ahoraSrv(), dirSession:dirSessionId }) })
    .then(function(res){if(!res.ok)throw new Error("Firebase HTTP "+res.status);}).catch(function(err){ errorMonitorDir(err); });
  hablarYAntenas("Modalidad " + modo.toLowerCase() + " activada", false, true, false);
}
function nuevaMangaDir() {
  if (_monitorResetPendiente) return;
  var m = (rootCache.sala || {}).monitor;
  if (m && m.estado === "ACTIVO") {
    alert("Finaliza primero la sesión actual antes de preparar otra manga.");
    return;
  }
  if (m && !m.descartado && !confirm("¿Preparar una nueva manga? Se archivará la anterior y se publicarán todos sus pasos registrados.")) return;
  _monitorResetPendiente = true;
  Promise.resolve().then(function() {
    var ops = Object.keys(rootCache.pilotos || {}).map(function(k){
      return mxMonitor.limpiarPiloto(FB, k, m);
    });
    return Promise.all(ops);
  }).then(function() {
    return Promise.all(["/pasos_lock.json", "/eventos.json", "/sala/porra.json"].map(function(path){ return fetchCarreraFirebase(FB + path, { method: "DELETE" }); }));
  }).then(function(respuestas) {
    respuestas.forEach(function(r){ if (!r.ok) throw new Error("HTTP " + r.status); });
    _lockVtaD = {}; _ultCruceAntD = {}; _ultVtasSinc = 0; _ultLapSinc = 0;
    return cmdSala("ESPERA", true);
  }).catch(function(err){ errorMonitorDir(err); alert("No se pudo preparar la nueva manga: " + err.message); })
    .finally(function(){ _monitorResetPendiente = false; });
}
function guardarMangaCamp() {
  if (rootCache.sala && rootCache.sala.modoJuego === "ENTRENAMIENTO") { alert("El entrenamiento se guarda en el historial local del Puesto de Mando, no en el campeonato."); return; }
  if (rootCache.sala && rootCache.sala.monitor && rootCache.sala.monitor.estado !== "FINALIZADO") { alert("Finaliza la manga antes de guardarla en el campeonato."); return; }
  if (rootCache.sala && rootCache.sala.monitor && rootCache.sala.monitor.holeshotPendienteManual) {
    alert("Confirma primero el Holeshot pendiente para guardar la clasificación.");
    return;
  }
  if (rootCache.sala && rootCache.sala.monitor && typeof mxMonitor.guardarClasificacion === "function") {
    return mxMonitor.guardarClasificacion(FB, rootCache.sala.monitor.id).then(function(guardado) {
      if (!guardado || guardado.vacia) { alert("No hay una clasificación válida para guardar."); return; }
      alert("Clasificación guardada ✓");
    }).catch(function(err) { errorMonitorDir(err); alert("No se pudo guardar la clasificación: " + err.message); });
  }
  var pils = ordenarPilotos(rootCache.pilotos, rootCache.sala); if (!pils.length) { alert("No hay pilotos"); return; }
  var pts = [25, 22, 20, 18, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
  var hs = rootCache.sala && rootCache.sala.monitor && rootCache.sala.monitor.holeshot;
  var puestos={};
  var res = pils.map(function(p){ var disc=mxCategoriaParticipante(p,(rootCache.garaje||{})[p.id]),i=puestos[disc]||0;puestos[disc]=i+1;var base = pts[i] || 1, extra = hs && hs.id === p.id ? 1 : 0; return { id: p.id, nombre: p.nombre, dorsal: p.dorsal || "1", disc:disc, puntos: base + extra, puntosPosicion: base, puntosHoleshot: extra, vtas: p.vueltas || 0, mejorMs: p.mejorMs || 0 }; });
  var monitor = rootCache.sala && rootCache.sala.monitor, clave = monitor && monitor.id ? String(monitor.id) : String(ahoraSrv());
  jsonCarreraFirebase(FB + "/campeonato/m_" + clave + ".json", { method: "PUT", body: JSON.stringify({ ts: ahoraSrv(), res: res }) }).then(function(){ hablarYAntenas("Manga guardada en el campeonato", true); alert("Manga guardada ✓"); }).catch(function(err){ console.error("No se pudo guardar la manga:", err); alert("No se pudo guardar la manga: " + err.message); });
}

function datosActaMangaDir() {
  var sala=rootCache.sala||{}, monitor=sala.monitor;
  if(!monitor || monitor.estado!=="FINALIZADO" || monitor.descartado)throw new Error("El acta solo está disponible al finalizar una manga válida.");
  var pilotos=mxMonitor.lista(rootCache.pilotos,sala), grupos={};
  pilotos.forEach(function(p){var disc=mxCategoriaParticipante(p);(grupos[disc]||(grupos[disc]=[])).push(p);});
  var clasificacion=Object.keys(grupos).sort().reduce(function(filas,disc){return filas.concat(grupos[disc].map(function(p,indice){
    var primero=grupos[disc][0];
    var tiempos=Array.isArray(p.tiempos)?p.tiempos:[];
    return {categoria:disc,posicion:indice+1,nombre:p.nombre||"Piloto",dorsal:p.dorsal||"",vueltas:Number(p.vueltasClasificacion)||Number(p.vueltas)||0,
      mejorVueltaMs:Number(p.mejorMs)||0,gap:primero&&indice?diferenciaMonitor(p,primero,monitor):"Líder",
      vueltasRapidas:tiempos.filter(function(t){return t&&!t.manual&&!t.invalidada&&Number(t.ms)>0;}).map(function(t){return Number(t.ms);})};
  }));},[]);
  var banderas=Array.isArray(monitor.banderas)?monitor.banderas.slice():[];
  if(Array.isArray(sala.banderas))banderas=banderas.concat(sala.banderas);
  if(!banderas.length)banderas.push({color:sala.bandera||"VERDE",ts:Number(sala.banderaTs||monitor.fin)||0});
  var inicioManga=Number(monitor.inicioCrono||monitor.inicio)||0,finManga=Number(monitor.fin)||0;
  Object.keys(rootCache.eventos||{}).forEach(function(id){
    var evento=rootCache.eventos[id];
    var ts=Number(evento&&evento.ts)||0;
    if(evento&&(evento.tipo==="BANDERA"||evento.bandera)&&(!inicioManga||ts>=inicioManga)&&(!finManga||ts<=finManga))
      banderas.push({color:evento.bandera||evento.texto||evento.tipo,ts:ts});
  });
  return {circuito:circNom,mangaId:monitor.id,modo:monitor.modo,fechaFin:Number(monitor.fin)||ahoraSrv(),
    clasificacion:clasificacion,vueltasRapidas:clasificacion.map(function(p){return {categoria:p.categoria,piloto:p.nombre,mejorVueltaMs:p.mejorVueltaMs};}).filter(function(p){return p.mejorVueltaMs>0;}),
    diferencias:clasificacion.map(function(p){return {posicion:p.posicion,piloto:p.nombre,gap:p.gap};}),banderas:banderas};
}
function textoActaLocalDir(datos) {
  var filas=(datos.clasificacion||[]).map(function(p){
    return p.categoria+" · "+p.posicion+". "+p.nombre+(p.dorsal?" (#"+p.dorsal+")":"")+" — "+p.vueltas+" vueltas — mejor "+(p.mejorVueltaMs?fmt(p.mejorVueltaMs):"sin tiempo")+" — "+p.gap;
  });
  var rapidas=(datos.vueltasRapidas||[]).slice().sort(function(a,b){return a.categoria.localeCompare(b.categoria)||a.mejorVueltaMs-b.mejorVueltaMs;})
    .map(function(p){return p.categoria+" · "+p.piloto+": "+fmt(p.mejorVueltaMs);});
  var banderas=(datos.banderas||[]).map(function(b){return typeof b==="string"?b:(b.color||b.bandera||"bandera")+" "+(b.ts?new Date(b.ts).toLocaleTimeString("es-ES"):"");}).filter(Boolean);
  return "ACTA DE MANGA — "+(datos.circuito||"Metropolitano MX")+"\n"+(datos.modo||"Carrera")+
    "\n\nCLASIFICACIÓN FINAL\n"+(filas.join("\n")||"Sin clasificación.")+
    "\n\nVUELTAS RÁPIDAS\n"+(rapidas.join("\n")||"Sin vueltas rápidas registradas.")+
    "\n\nBANDERAS\n"+(banderas.join(", ")||"Sin incidencias de bandera registradas.");
}
function limpiarTextoActaGeminiDir(texto) {
  return String(texto||"").replace(/^\s*```(?:text|markdown)?\s*/i,"").replace(/\s*```\s*$/,"")
    .replace(/\*\*/g,"").replace(/^#{1,6}\s*/gm,"").trim();
}
function leerClaveGeminiActaDir() {
  var controlador=typeof AbortController==="function"?new AbortController():null,timer;
  var peticion=mxAuthAnonimo.fetch(FB_ROOT+"/configuracionGlobal/geminiApiKey.json?t="+Date.now(),
    {cache:"no-store",signal:controlador?controlador.signal:undefined}).then(function(res){
      if(!res.ok)throw new Error("Lectura de clave IA: HTTP "+res.status);
      return res.json();
    }).then(function(valor){return typeof valor==="string"?valor.trim().slice(0,256):"";});
  var timeout=new Promise(function(_,reject){timer=setTimeout(function(){
    if(controlador)controlador.abort();
    reject(new Error("Tiempo agotado leyendo la clave IA."));
  },4000);});
  return Promise.race([peticion,timeout]).finally(function(){if(timer)clearTimeout(timer);});
}
function generarActaIA() {
  if(_geminiActaDirOcupada)return;
  var datos,textoLocal,boton=document.getElementById("btnGenerarActaIA"),salida=document.getElementById("textoActaIA");
  try {datos=datosActaMangaDir();textoLocal=textoActaLocalDir(datos);}
  catch(err){document.getElementById("estadoActaIA").textContent=err.message;return;}
  _geminiActaDirOcupada=true;
  boton.disabled=true;boton.textContent="⏳ Generando acta...";
  document.getElementById("estadoActaIA").textContent="Preparando la clasificación final...";
  salida.textContent="";
  document.getElementById("btnCopiarActaIA").style.display="none";
  var local=function(aviso){
    salida.textContent=textoLocal;
    document.getElementById("btnCopiarActaIA").style.display="block";
    document.getElementById("estadoActaIA").textContent=aviso;
    return textoLocal;
  };
  if(typeof navigator!=="undefined"&&navigator.onLine===false) {
    local("Sin conexión: acta básica generada localmente.");
    _geminiActaDirOcupada=false;boton.disabled=false;boton.textContent="✨ Generar Acta / Crónica IA";
    return Promise.resolve(textoLocal);
  }
  return Promise.resolve().then(leerClaveGeminiActaDir).then(function(clave){
    if(!clave)throw new Error("No hay una clave Gemini configurada.");
    var controlador=typeof AbortController==="function"?new AbortController():null,timer;
    var peticion=fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key="+encodeURIComponent(clave),{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({systemInstruction:{parts:[{text:"Redacta en español una crónica deportiva clara y fiel a estos datos de una manga RC. Incluye clasificación final, vueltas rápidas, diferencias y banderas. No inventes información; texto limpio y breve, apto para copiar en WhatsApp, sin markdown."}]},
        contents:[{role:"user",parts:[{text:JSON.stringify(datos)}]}],generationConfig:{temperature:0.35,maxOutputTokens:700}})
      ,signal:controlador?controlador.signal:undefined});
    var timeout=new Promise(function(_,reject){timer=setTimeout(function(){if(controlador)controlador.abort();reject(new Error("Tiempo agotado al generar el acta."));},8000);});
    return Promise.race([peticion,timeout]).then(function(res){
      if(!res.ok){console.warn("Gemini devolvió un error HTTP al generar el acta:",res.status);throw new Error("HTTP "+res.status);}
      return res.json();
    }).then(function(respuesta){
      var texto=respuesta&&respuesta.candidates&&respuesta.candidates[0]&&respuesta.candidates[0].content&&
        respuesta.candidates[0].content.parts&&respuesta.candidates[0].content.parts.map(function(p){return p.text||"";}).join("");
      texto=limpiarTextoActaGeminiDir(texto);
      if(!texto)throw new Error("Gemini no devolvió una crónica.");
      salida.textContent=texto;document.getElementById("btnCopiarActaIA").style.display="block";
      document.getElementById("estadoActaIA").textContent="Crónica generada con Gemini.";
    }).finally(function(){if(timer)clearTimeout(timer);});
  }).catch(function(err){
    console.warn("No se pudo generar el acta con Gemini; se muestra la versión local:",err);
    return local("Gemini no disponible: acta básica generada localmente.");
  }).finally(function(){
    _geminiActaDirOcupada=false;boton.disabled=false;boton.textContent="✨ Generar Acta / Crónica IA";
  });
}
function copiarActaWhatsAppDir() {
  var texto=document.getElementById("textoActaIA").textContent,estado=document.getElementById("estadoActaIA");
  if(!texto)return;
  if(navigator.clipboard&&navigator.clipboard.writeText) {
    Promise.resolve().then(function(){return navigator.clipboard.writeText(texto);}).then(function(){estado.textContent="Acta copiada para WhatsApp.";})
      .catch(function(err){console.error("No se pudo copiar el acta:",err);estado.textContent="No se pudo copiar; selecciona y copia el texto manualmente.";});
    return;
  }
  var campo=document.createElement("textarea");
  campo.value=texto;campo.setAttribute("readonly","");campo.style.position="fixed";campo.style.opacity="0";
  document.body.appendChild(campo);campo.select();
  var copiado=document.execCommand&&document.execCommand("copy");
  document.body.removeChild(campo);
  estado.textContent=copiado?"Acta copiada para WhatsApp.":"No se pudo copiar; selecciona y copia el texto manualmente.";
}

function guardarDistRadar() {
  var el = document.getElementById("inpRadarDist");
  var d = Number(el && el.value);
  if (!isFinite(d) || d <= 0 || d > 500) { alert("Introduce una distancia entre 0 y 500 metros, mayor que cero."); return; }
  localStorage.setItem("mxp_radar_dist", String(d));
  if (rootCache.sala && (rootCache.sala.radarActivo || rootCache.sala.estado === "RADAR")) {
    fetchCarreraFirebase(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ radarDist: d, dirTs: ahoraSrv(), dirSession: dirSessionId }) })
      .then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); })
      .catch(function(err) { console.error("No se pudo guardar la distancia del radar:", err); alert("No se pudo guardar la distancia del radar: " + err.message); });
  }
}

function toggleRadarDir() {
  if (_radarCambiandoDir) return;
  desbloquearAudioD(false);
  var s = rootCache.sala || {}, lbl = document.getElementById("lblRadarResDir");
  if (s.radarActivo || s.estado === "RADAR") {
    var payOff;
    if (s.estado === "RADAR") {
      var restModo = _radarPrevModo || "TODO";
      payOff = { estado: "ESPERA", modoDet: restModo, radarActivo: false, radarLastTxt: "", verVivo: false, dirTs: ahoraSrv(), dirSession: dirSessionId };
    } else {
      payOff = { radarActivo: false, radarLastKmh: 0, radarMaxKmh: 0, radarLastTxt: "", dirTs: ahoraSrv(), dirSession: dirSessionId };
    }
    _radarCambiandoDir = true;
    fetchCarreraFirebase(FB + "/sala.json", { method: "PATCH", body: JSON.stringify(payOff) }).then(function(r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      _radarArm = null; _radarMaxKmh = 0; _radarPrevModo = "";
      if (_radarIndependienteDir.timer) clearTimeout(_radarIndependienteDir.timer);
      _radarIndependienteDir = {}; _radarInicioDir = 0;
      if (rootCache.sala) Object.assign(rootCache.sala, payOff);
      if (lbl) lbl.textContent = "Velocidad medida: -- km/h";
      pintarDirUI(); hablarYAntenas("Modo radar desactivado", false);
    }).catch(function(err) { console.error("No se pudo detener el radar:", err); if (lbl) lbl.textContent = "❌ No se pudo detener el radar: " + err.message; })
      .finally(function() { _radarCambiandoDir = false; });
    return;
  }
  var elD = document.getElementById("inpRadarDist");
  var d = Number(elD && elD.value);
  if (!isFinite(d) || d <= 0 || d > 500) { alert("Introduce una distancia entre 0 y 500 metros, mayor que cero."); return; }
  if (elD) elD.value = d;
  localStorage.setItem("mxp_radar_dist", String(d));
  _radarArm = null; _radarMaxKmh = 0;
  var tipoRadar = document.getElementById("selTipoRadarDir").value === "LEGACY" ? "LEGACY" : "AB";
  var txtW = "📡 Radar activo (" + d + " m) — Esperando " + (tipoRadar === "LEGACY" ? "Meta y Radar anterior" : "Radar A y B") + "...";
  var payOn = { radarActivo: true, radarTipo:tipoRadar, radarInicioTs: ahoraSrv(), radarDist: d, radarMaxKmh: 0, radarLastKmh: 0, radarLastTxt: txtW, radarMediciones: null, radarPilotos: null, dirTs: ahoraSrv(), dirSession: dirSessionId };
  _radarCambiandoDir = true;
  fetchCarreraFirebase(FB + "/sala.json", { method: "PATCH", body: JSON.stringify(payOn) }).then(function(r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    if (!rootCache.sala) rootCache.sala = {};
    Object.assign(rootCache.sala, payOn);
    if (lbl) lbl.textContent = txtW;
    pintarDirUI(); hablarYAntenas("Modo radar activado a " + d + " metros", true, true, true);
  }).catch(function(err) { console.error("No se pudo activar el radar:", err); if (lbl) lbl.textContent = "❌ No se pudo activar el radar: " + err.message; })
    .finally(function() { _radarCambiandoDir = false; });
}

function procesarRadarIndependienteDir(ev, sala) {
  var inicio = Number(sala.radarInicioTs) || 0, ts = Number(ev.ts);
  if (!sala.radarActivo || sala.radarTipo === "LEGACY" || ts < inicio || Math.abs(ahoraSrv() - ts) > 15000) return;
  if (_radarInicioDir !== inicio) {
    if (_radarIndependienteDir.timer) clearTimeout(_radarIndependienteDir.timer);
    _radarIndependienteDir = {}; _radarInicioDir = inicio;
  }
  mxRadarEncolar(_radarIndependienteDir, ev, sala.radarDist, function(medicion) {
    var piloto = (rootCache.pilotos || {})[medicion.pilotoUid], nombre = piloto && piloto.nombre || "";
    if (!piloto) medicion.pilotoUid = "";
    mxRadarGuardar(FB, medicion, inicio, nombre).then(function(resultado) {
      if (!resultado) return;
      var kmh = resultado.kmh;
      hablarYAntenas("Radar. " + (nombre ? nombre + ", " : "") + kmh.toFixed(1).replace(".", " punto ") + " kilómetros por hora", true, true, true, "RADAR", medicion.pilotoUid);
    }).catch(function(err) {
      console.error("No se pudo guardar la medición de radar:", err);
      var lbl = document.getElementById("lblRadarResDir"); if (lbl) lbl.textContent = "❌ No se pudo guardar la medición: " + err.message;
    });
  });
}

function procesarPasoRadar(ev, modoAntiguo) {
  if (!ev || !ev.antId || !ev.ts) return;
  var ts = Number(ev.ts), ant = ev.antId, lbl = document.getElementById("lblRadarResDir");
  var valido = modoAntiguo ? (ant === "ant_1" || ant === "ant_2") : (ant === "ant_1" || ant === "radar");
  if (!valido) return;
  var mismoPuesto = _radarArm && _radarArm.antId === ant;
  if (!_radarArm || mismoPuesto || Math.abs(ts - _radarArm.ts) > 15000) {
    _radarArm = { antId: ant, ts: ts };
    if (lbl) lbl.textContent = "⏱️ " + (ant === "ant_1" ? "Meta" : "Radar") + " detectado — Esperando el otro puesto...";
    return;
  }
  var dt = Math.abs(ts - _radarArm.ts);
  if (dt < 60) return;
  _radarArm = null;
  var s = rootCache.sala || {}, elD = document.getElementById("inpRadarDist");
  _radarMaxKmh = Math.max(_radarMaxKmh, Number(s.radarMaxKmh) || 0);
  var dist = Number((elD && elD.value) || s.radarDist || localStorage.getItem("mxp_radar_dist") || 10);
  if (!dist || dist <= 0) dist = 10;
  var kmh = (dist / (dt / 1000)) * 3.6;
  var esMax = kmh > _radarMaxKmh;
  if (esMax) _radarMaxKmh = kmh;
  var kmhFix = Number(kmh.toFixed(1)), maxFix = Number(_radarMaxKmh.toFixed(1));
  var txt = "📡 " + kmhFix.toFixed(1) + " km/h (" + formatearMinutosSegundos(dt) + " / " + dist + "m • Max: " + maxFix.toFixed(1) + " km/h)";
  if (lbl) lbl.textContent = txt;
  s.radarLastKmh = kmhFix; s.radarMaxKmh = maxFix; s.radarLastTxt = txt;
  var status = document.getElementById("lblEstadoGlobDir");
  if (status) status.textContent = "📡 RADAR: " + kmhFix.toFixed(1) + " km/h · MÁX " + maxFix.toFixed(1) + " km/h";
  fetchCarreraFirebase(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ radarLastKmh: kmhFix, radarMaxKmh: maxFix, radarLastTxt: txt, ultPasoTs: ts, ultPasoTxt: kmhFix.toFixed(1) + " km/h (Radar)" }) })
    .then(function(res){if(!res.ok)throw new Error("Firebase HTTP "+res.status);}).catch(function(err){ errorMonitorDir(err); });
  mxBeep(1040, 120);
  hablarYAntenas("Radar. Velocidad medida: " + kmhFix.toFixed(1).replace(".", " punto ") + " kilometros por hora" + (esMax ? ", nuevo record de velocidad" : ""), true, true, true);
}

function ponerBandera(col) {
  var ahB = ahoraSrv();
  return tokenRadioDir().then(function() {
    return fetchCarreraFirebase(FB + "/sala.json", { method:"PATCH", body:JSON.stringify({ bandera:col, banderaTs:ahB, zonaBandera:null, reportadoPor:null, dirTs:ahB, dirSession:dirSessionId }) });
  }).then(function(res) {
    if (!res.ok) throw new Error("HTTP " + res.status + ". Si la radio está bloqueada, inicia sesión con la cuenta Firebase administradora.");
    if (!rootCache.sala) rootCache.sala = {};
    Object.assign(rootCache.sala, {bandera:col, banderaTs:ahB, zonaBandera:null, reportadoPor:null});
    aplicarBanderaUI(rootCache.sala, "banBanderaAmDir");
    hablarYAntenas(col === "ROJA" ? "Bandera roja. Detén la moto y vuelve a boxes." : "Bandera " + col.toLowerCase() + " en pista", true, true, true, col === "CUADROS" ? "" : "BANDERA");
  }).catch(function(err) {
    console.error("No se pudo cambiar la bandera:", err);
    alert("No se pudo cambiar la bandera: " + err.message);
  });
}
function enviarMegafonia(texto, beep) { var t = String(texto || "").trim(); if (!t) return; document.getElementById("inpMega").value = ""; hablarYAntenas(t, beep); }

function sumarVueltaManualDir() {
  desbloquearAudioD(false);
  if (dirPilotoOn) { registrarVueltaDir(uid, ahoraSrv(), true); return; }
  var inscripcion = toggleDirPiloto();
  if (inscripcion) inscripcion.then(function(){ if (dirPilotoOn) registrarVueltaDir(uid, ahoraSrv(), true); });
}

function registrarVueltaDir(pUid, evTs, esManual, identificable) {
  var participante = rootCache.sala && rootCache.sala.monitor && (rootCache.sala.monitor.participantes || {})[pUid];
  var p = (rootCache.pilotos || {})[pUid] || (!esManual && participante); if (!p) return;
  if (!esPilotoActivo(p, true) && (esManual || !participante)) { if (esManual) alert("El piloto debe estar conectado para registrar vueltas."); return; }
  var s = rootCache.sala || {}, ah = Number(evTs || ahoraSrv()), st = s.estado || "ESPERA", minMs = mxMonitor.minimoVuelta(s,900,esManual);
  if (s.excluidos && s.excluidos[pUid]) { if (esManual) alert("El piloto no está en la lista de manga."); return; }
  if (st === "RADAR") return;
  if (s.monitor && Number(s.tsInicio) === Number(s.monitor.inicio) &&
      (st === "EN_CURSO" || st === "FINISHED" || ((st === "SALIDA_30" || st === "VALLA_MX") && ah >= Number(s.tsInicio)))) {
    mxMonitor.registrar(FB, s.monitor.id, pUid, p, ah, minMs, esManual, identificable).then(function(res) {
      if (res.cambiado) return mxMonitor.proyectar(FB, res.sala.monitor, pUid);
      if (esManual) alert("No se ha registrado la vuelta. Comprueba que la manga esté en curso y que el primer paso haya sido detectado.");
    }).catch(errorMonitorDir);
    return;
  }
  if (p.eliminado) return;
  if (_lockVtaD[pUid] && (ah - _lockVtaD[pUid]) < minMs) return;
  if (st === "WARMUP" || st === "TEST" || st === "ESPERA" ||
      ((st === "SALIDA_30" || st === "VALLA_MX") && (!Number(s.tsInicio) || ah < Number(s.tsInicio)))) {
    var sensorOkPrev = p.sensorOk;
    _lockVtaD[pUid] = ah; p.sensorOk = true;
    Promise.all([
      fetchCarreraFirebase(FB + "/pilotos/" + encodeURIComponent(pUid) + ".json", { method: "PATCH", body: JSON.stringify({ sensorOk: true }) }),
      fetchCarreraFirebase(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ ultPasoTs: ah, ultPasoTxt: p.nombre + " (Prueba OK)" }) })
    ]).then(function(respuestas) {
      respuestas.forEach(function(res) { if (!res.ok) throw new Error("Firebase HTTP " + res.status); });
    }).catch(function(err) {
      if (_lockVtaD[pUid] === ah) delete _lockVtaD[pUid];
      if (p.sensorOk === true) p.sensorOk = sensorOkPrev;
      errorMonitorDir(err);
    });
    pintarDirUI(); return;
  }
  var ult = Number(p.tsUltimoPaso || 0);
  if (ult && s.tsInicio && ult < Number(s.tsInicio)) ult = 0;
  if (!ult) {
    if (esManual) { alert("Espera al primer paso detectado por la antena."); return; }
    _lockVtaD[pUid] = ah; p.tsUltimoPaso = ah;
    fetchCarreraFirebase(FB + "/pilotos/" + encodeURIComponent(pUid) + ".json", { method:"PATCH", body:JSON.stringify({tsUltimoPaso:ah,sensorOk:true}) })
      .then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);})
      .catch(function(err){
        if(p.tsUltimoPaso===ah)p.tsUltimoPaso=0;
        if(_lockVtaD[pUid]===ah)delete _lockVtaD[pUid];
        console.error("No se pudo registrar el primer paso:",err);alert("No se pudo registrar el primer paso: "+err.message);
      });
    return;
  }
  var baseT = ult, lap = ah - baseT, maximo = mxMonitor.maximoVuelta(s);
  if (ult && maximo && lap > maximo) {
    if (esManual) { alert("La vuelta supera el tiempo máximo y no se ha registrado."); return; }
    var estadoMaximoPrevio = { tsUltimoPaso:p.tsUltimoPaso, vueltaInvalidada:p.vueltaInvalidada, invalidacionTs:p.invalidacionTs, baseManual:p.baseManual };
    _lockVtaD[pUid] = ah;
    p.tsUltimoPaso = ah; p.vueltaInvalidada = false; p.invalidacionTs = ult + maximo; p.baseManual = false;
    fetchCarreraFirebase(FB + "/pilotos/" + encodeURIComponent(pUid) + ".json", { method:"PATCH", body:JSON.stringify({
      tsUltimoPaso:ah,vueltaInvalidada:false,invalidacionTs:p.invalidacionTs,baseManual:false
    }) }).then(function(res){if(!res.ok)throw new Error("Firebase HTTP "+res.status);})
      .catch(function(err){
        Object.keys(estadoMaximoPrevio).forEach(function(k){p[k]=estadoMaximoPrevio[k];});
        if(_lockVtaD[pUid]===ah)delete _lockVtaD[pUid];
        errorMonitorDir(err);
      });
    return;
  }
  if (ult && lap < minMs) return;
  _lockVtaD[pUid] = ah;
  if (lap < (esManual ? 900 : 1500)) {
    p.tsUltimoPaso = ah;
    fetchCarreraFirebase(FB + "/pilotos/" + encodeURIComponent(pUid) + ".json", { method: "PATCH", body: JSON.stringify({ tsUltimoPaso: ah }) })
      .then(function(res){if(!res.ok)throw new Error("Firebase HTTP "+res.status);})
      .catch(function(err){if(p.tsUltimoPaso===ah)p.tsUltimoPaso=ult;if(_lockVtaD[pUid]===ah)delete _lockVtaD[pUid];errorMonitorDir(err);});
    return;
  }
  var oldMej = Number(p.mejorMs || 0), vrMangaPrev = 0;
  Object.keys(rootCache.pilotos || {}).forEach(function(k){ var px = rootCache.pilotos[k]; if (px && Number(px.mejorMs) > 0 && (!vrMangaPrev || Number(px.mejorMs) < vrMangaPrev)) vrMangaPrev = Number(px.mejorMs); });
  var v = (p.vueltas || 0) + 1, mej = (!oldMej || lap < oldMej) ? lap : oldMej;
  var esVr = (lap > 0) && (!vrMangaPrev || lap < vrMangaPrev), esRp = (v > 1 && oldMej > 0 && lap < oldMej);
  var heatTag = Number(s.tsInicio || 0) || "free", lk = pUid + "_" + heatTag + "_v" + v;
  jsonCarreraFirebase(FB + "/pasos_lock/" + encodeURIComponent(lk) + ".json").then(function(ex) {
    if (ex && ex.ok) return;
    return fetchCarreraFirebase(FB + "/pasos_lock/" + encodeURIComponent(lk) + ".json", { method: "PUT", body: JSON.stringify({ ok: true, ts: ah }) }).then(function(res) {
      if (!res.ok) throw new Error("Firebase HTTP " + res.status);
      var tiempoManual = !!esManual || (!!ult && !!p.baseManual);
      var estadoPrevio = { baseManual:p.baseManual, tsUltimoPaso:p.tsUltimoPaso, vueltas:p.vueltas, ultimaMs:p.ultimaMs, mejorMs:p.mejorMs };
      p.baseManual = !!esManual;
      p.tsUltimoPaso = ah; p.vueltas = v; p.ultimaMs = lap; p.mejorMs = mej;
      var pilsOrd = ordenarPilotos(rootCache.pilotos, s), myIdx = -1;
      for (var pi = 0; pi < pilsOrd.length; pi++) { if (pilsOrd[pi].id === pUid) { myIdx = pi; break; } }
      var difTxt = "";
      if (pilsOrd.length > 1 && myIdx >= 0) {
        var ref = (myIdx === 0) ? pilsOrd[1] : pilsOrd[myIdx - 1];
        if (ref) {
          var mj = s.modoJuego || "NORMAL";
          if (mj === "REY" || mj === "SUPERPOLE") {
            if (ref.mejorMs && p.mejorMs) {
              var dMej = Math.abs(Number(p.mejorMs) - Number(ref.mejorMs));
              if (dMej > 0) difTxt = (myIdx === 0) ? (", primero, ventaja de " + fmtVoz(dMej) + " sobre " + ref.nombre) : (", a " + fmtVoz(dMej) + " de " + ref.nombre);
            }
          } else if (myIdx === 0) {
            if (Number(ref.vueltas || 0) === v && Number(ref.tsUltimoPaso || 0) > 0) {
              difTxt = ", primero, ventaja de " + fmtVoz(Math.abs(ah - Number(ref.tsUltimoPaso))) + " sobre " + ref.nombre;
            } else if (Number(ref.vueltas || 0) === (v - 1) && ult > 0 && Number(ref.tsUltimoPaso || 0) > ult) {
              difTxt = ", primero, ventaja de " + fmtVoz(Number(ref.tsUltimoPaso) - ult) + " sobre " + ref.nombre;
            } else if (Number(ref.vueltas || 0) < (v - 1)) {
              difTxt = ", primero con " + (v - Number(ref.vueltas || 0) - 1) + " vuelta de ventaja sobre " + ref.nombre;
            } else difTxt = ", en primera posicion";
          } else {
            if (Number(ref.vueltas || 0) === v && Number(ref.tsUltimoPaso || 0) > 0 && ah >= Number(ref.tsUltimoPaso)) {
              difTxt = ", a " + fmtVoz(ah - Number(ref.tsUltimoPaso)) + " de " + ref.nombre;
            } else if (Number(ref.vueltas || 0) > v) {
              var dv = Number(ref.vueltas || 0) - v;
              difTxt = ", a " + dv + (dv === 1 ? " vuelta" : " vueltas") + " de " + ref.nombre;
            }
          }
        }
      }
      var recTxt = (esVr && esRp) ? ", vuelta rapida de la manga y personal" : (esVr ? ", vuelta rapida de la manga" : (esRp ? ", vuelta rapida personal" : ""));
      hablarYAntenas(p.nombre + ", " + fmtVoz(lap) + difTxt + recTxt, esVr || esRp, true, true);
      if (dirPilotoOn && pUid === uid && _ultLapSinc !== ah && !document.getElementById("pilotoIntegradoDir").getAttribute("src")) {
        _ultLapSinc = ah; _ultVtasSinc = v; _bombaExplotada = false;
        mxGar.procesarMiVuelta(lap, mej, pilsOrd, "lblDeltaVivoP", "deltaBol");
      }
      fetchCarreraFirebase(FB + "/pilotos/" + encodeURIComponent(pUid) + ".json", { method: "PATCH", body: JSON.stringify({ vueltas: v, ultimaMs: lap, ultimaTs:ah, ultimaManual:tiempoManual, baseManual:!!esManual, mejorMs: mej, tsUltimoPaso: ah, enPista: true, tsActivo: ahoraSrv() }) }).then(function(res){if(!res.ok)throw new Error("Firebase HTTP "+res.status);}).catch(function(err){
        Object.keys(estadoPrevio).forEach(function(k){ p[k] = estadoPrevio[k]; });
        if (_lockVtaD[pUid] === ah) delete _lockVtaD[pUid];
        fetchCarreraFirebase(FB + "/pasos_lock/" + encodeURIComponent(lk) + ".json", { method:"DELETE" })
          .then(function(res){if(!res.ok)throw new Error("Firebase HTTP "+res.status);})
          .catch(function(error){errorMonitorDir(error);});
        errorMonitorDir(err);
      });
      var patchS = { ultPasoTs: ah, ultPasoTxt: p.nombre + " #" + (p.dorsal || "1") + " (" + fmt(mej) + ")" };
      if (!s.hotlapMs || lap < Number(s.hotlapMs)) { patchS.hotlapMs = lap; patchS.hotlapTxt = p.nombre + " — " + fmt(lap); }
      fetchCarreraFirebase(FB + "/sala.json", { method: "PATCH", body: JSON.stringify(patchS) }).then(function(res){if(!res.ok)throw new Error("Firebase HTTP "+res.status);}).catch(function(err){errorMonitorDir(err);});
      pintarDirUI();
    });
  }).catch(function(err){ errorMonitorDir(err); });
}
function registrarParcialSector(ev, esMeta) {
  var monitorSector = (rootCache.sala || {}).monitor;
  if (monitorSector && (monitorSector.estado !== "ACTIVO" || (mxMonitor.limite(monitorSector) && ahoraSrv() >= mxMonitor.limite(monitorSector)))) return;
  var p = ev && ev.pilotoUid ? (rootCache.pilotos || {})[ev.pilotoUid] : null;
  var ts = Number(ev && ev.ts);
  if (!p || !esPilotoActivo(p, true) || p.eliminado || !ts) return;
  var previo = p.sectores || {}, parciales = Array.isArray(previo.parciales) ? previo.parciales.slice() : [];
  var historial = Array.isArray(previo.historial) ? previo.historial.slice() : [];
  var siguiente;
  if (esMeta) {
    if (parciales.length) {
      historial.push({ vuelta: Number(p.vueltas || 0), parciales: parciales, ts: ts });
      if (historial.length > 20) historial = historial.slice(-20);
    }
    siguiente = { baseTs: ts, base: "META", parciales: [], historial: historial };
  } else {
    if (!previo.baseTs || ts <= Number(previo.baseTs)) return;
    var numero = Number(String(ev.antId).replace("sector_", "")), nombre = "SECTOR " + numero;
    parciales.push({ sector: numero, desde: previo.base || "META", ms: ts - Number(previo.baseTs), ts: ts });
    siguiente = { baseTs: ts, base: nombre, parciales: parciales.slice(-100), historial: historial };
  }
  p.sectores = siguiente;
  fetchCarreraFirebase(FB + "/pilotos/" + encodeURIComponent(ev.pilotoUid) + ".json", { method: "PATCH", body: JSON.stringify({ sectores: siguiente }) }).then(function(res){if(!res.ok)throw new Error("Firebase HTTP "+res.status);}).catch(function(err){errorMonitorDir(err);});
}
function calidadColorEvento(ev) {
  var sat = Number(ev && ev.colorSaturation) || 0, area = Number(ev && ev.colorArea) || 0;
  return Number(ev && ev.colorQuality) || (sat * area);
}
function fusionarEventoAntena(ev, pUid) {
  var ts = Number(ev.ts), previo = _ultCruceAntD[pUid];
  if (!previo || Math.abs(ts - previo.ts) > 1500 || previo.antIds.indexOf(ev.antId) >= 0) {
    _ultCruceAntD[pUid] = {
      ts: ts, antIds: [ev.antId], tsByAnt: {},
      lectura: {
        colorNom: ev.colorNom || "",
        colorRatio: Number(ev.colorRatio) || 0,
        colorSaturation: Number(ev.colorSaturation) || 0,
        colorArea: Number(ev.colorArea) || 0,
        colorQuality: calidadColorEvento(ev)
      }
    };
    _ultCruceAntD[pUid].tsByAnt[ev.antId] = ts;
    return false;
  }

  previo.antIds.push(ev.antId);
  previo.tsByAnt[ev.antId] = ts;
  var lecturaNueva = {
    colorNom: ev.colorNom || "",
    colorRatio: Number(ev.colorRatio) || 0,
    colorSaturation: Number(ev.colorSaturation) || 0,
    colorArea: Number(ev.colorArea) || 0,
    colorQuality: calidadColorEvento(ev)
  };
  if (lecturaNueva.colorQuality > previo.lectura.colorQuality) previo.lectura = lecturaNueva;
  previo.lectura.confirmaciones = previo.antIds.length;
  var fusionColor = {
    confirmada: true, pilotoUid: pUid, ts: Math.max(ts, previo.ts), antIds: previo.antIds.slice(),
    colorNom: previo.lectura.colorNom, colorRatio: previo.lectura.colorRatio,
    colorSaturation: previo.lectura.colorSaturation, colorArea: previo.lectura.colorArea,
    colorQuality: previo.lectura.colorQuality
  };
  previo.antIds.forEach(function(aid) {
    var actual = (rootCache.eventos || {})[aid];
    if (actual && Number(actual.ts) === Number(previo.tsByAnt[aid])) actual.fusionColor = fusionColor;
    fetchCarreraFirebase(FB + "/eventos/" + encodeURIComponent(aid) + ".json", { method: "PATCH", body: JSON.stringify({ fusionColor: fusionColor }) }).then(function(res){if(!res.ok)throw new Error("Firebase HTTP "+res.status);}).catch(function(err){errorMonitorDir(err);});
  });
  return true;
}
function manejarEventoAntena(ev) {
  if (!ev || !ev.ts || !ev.antId || _ultEvD[ev.antId + ":" + ev.ts]) return;
  _ultEvD[ev.antId + ":" + ev.ts] = true;
  var salaActual = rootCache.sala || {}, monitorActual=salaActual.monitor;
  if (ev.antId === "radar_a" || ev.antId === "radar_b") {
    procesarRadarIndependienteDir(ev, salaActual);
    return;
  }
  if (ev.sesionWarmup &&
      salaActual.warmupMonitor && ev.sesionWarmup === salaActual.warmupMonitor.id) {
    if (ev.pilotoUid && (rootCache.pilotos || {})[ev.pilotoUid])
      return mxMonitor.registrarWarmup(FB, ev, rootCache.pilotos[ev.pilotoUid], (Number(salaActual.minLapSec) || 5) * 1000)
        .catch(function(err) { delete _ultEvD[ev.antId + ":" + ev.ts]; errorMonitorDir(err); });
    return;
  }
  var monitorEvento=!ev.sesionMonitor?monitorActual:(monitorActual&&ev.sesionMonitor===monitorActual.id?monitorActual:(salaActual.monitorHistorial||{})[ev.sesionMonitor]);
  var tsEvento = Number(ev.ts), ahoraEvento = ahoraSrv();
  var tardio = monitorEvento && monitorEvento.estado === "FINALIZADO" &&
    (!ev.sesionMonitor || ev.sesionMonitor === monitorEvento.id);
  var archivo=!!(monitorEvento&&monitorActual&&monitorEvento.id!==monitorActual.id);
  if (ev.sesionMonitor && !monitorEvento) return;
  if (archivo||tardio||Math.abs(ahoraEvento - tsEvento) < 6000 ||
      (monitorEvento && monitorEvento.estado === "ACTIVO" && tsEvento >= Number(monitorEvento.inicio) && tsEvento <= ahoraEvento + 5000)) {
    var s = rootCache.sala || {};
    if (!archivo&&!tardio&&s.estado === "RADAR") { procesarPasoRadar(ev, true); return; }
    if (!archivo&&s.radarActivo && (s.radarTipo === "LEGACY" || !s.radarInicioTs) && s.estado === "EN_CURSO" && (ev.antId === "ant_1" || ev.antId === "radar")) procesarPasoRadar(ev, false);
    if (ev.antId === "radar") return;
    if (/^sector_\d+$/.test(ev.antId)) {
      if (s.estado === "EN_CURSO" && ev.pilotoUid) registrarParcialSector(ev, false);
      return;
    }
    if (ev.antId === "ant_1" && s.estado === "EN_CURSO" && ev.pilotoUid) registrarParcialSector(ev, true);
    if (s.estado === "WARMUP" || s.estado === "TEST") return;
    if (!ev.pilotoUid && !monitorEvento && ["EN_CURSO", "VALLA_MX", "SALIDA_30"].indexOf(s.estado) >= 0) return;
    var participantesEvento=monitorEvento&&monitorEvento.participantes;
    var target = ev.pilotoUid || "", ambiguo = false;
    if (monitorEvento && (monitorEvento.estado === "ACTIVO" || tardio || archivo) && Number(ev.ts) >= Number(monitorEvento.inicio)) {
      if (!tardio && !archivo && target && !ambiguo && fusionarEventoAntena(ev, target)) return;
      return mxMonitor.registrarEventoConReintento(FB, monitorEvento.id, ev, ambiguo ? "" : target, (participantesEvento||rootCache.pilotos||{})[target], (Number(s.minLapSec) || 5) * 1000, ambiguo, errorMonitorDir).then(function(res) {
        if (res.cambiado && res.resultado.archivo)
          mxMonitor.guardarClasificacionAutomatica(FB, (res.sala.monitorHistorial || {})[monitorEvento.id], errorMonitorDir);
        if (res.cambiado && !res.resultado.archivo)
          (res.resultado.pilotosDepurados || []).filter(function(pid){ return pid !== res.resultado.pilotoId; }).forEach(function(pid){
            mxMonitor.proyectar(FB, res.sala.monitor, pid).catch(errorMonitorDir);
          });
        if (res.cambiado && res.resultado.pilotoId && !res.resultado.archivo) return mxMonitor.proyectar(FB, res.sala.monitor, res.resultado.pilotoId).catch(errorMonitorDir);
      }).catch(errorMonitorDir);
      return;
    }
    if (target && !ambiguo && !fusionarEventoAntena(ev, target)) registrarVueltaDir(target, Number(ev.ts), false, true);
  }
}

function renderSwatches(g) {
  var cs = (g && Array.isArray(g.colores)) ? g.colores.slice(0, 3) : [];
  return cs.map(function(c){
    var nom = c.nom || c.hex || "Color asignado";
    return '<span class="mx-sw" role="img" aria-label="Color de piloto: ' + esc(nom) + '" title="' + esc(nom) + '" style="background:' + esc(c.hex || "#fff") + '"></span>';
  }).join("");
}

function actualizarCronosDir() {
  var s = rootCache.sala || {}, est = s.estado || "ESPERA", t0 = Number(s.tsInicio || 0), ah = ahoraSrv();
  mxProgramarAudioPlan(s.audioPlan);
  var salidaAt = Number(s.salidaAt) || 0;
  var salidaCancelada = salidaAt && s.monitor && s.monitor.estado === "ACTIVO" && Number(s.monitor.cierreTs) > 0 && Number(s.monitor.cierreTs) <= salidaAt;
  var salidaActiva = salidaAt && !salidaCancelada && ["WARMUP", "SALIDA_30", "VALLA_MX", "EN_CURSO"].indexOf(est) >= 0;
  mxProgramarSalida(salidaActiva ? "dir:" + salidaAt : "", salidaAt, function() {
    if (est === "WARMUP" || !Array.isArray(s.audioPlan) || !s.audioPlan.length) mxBeep(1100,260);
    if (est === "WARMUP") { vibrar([180,70,180]); actualizarCronosDir(); return; }
    vibrar([180,70,180]);
    _ultSecLoc = -999; _salidaShowHasta = Date.now() + 1800;
    var overlay = document.getElementById("overlaySem");
    if (dirPilotoOn || window.innerWidth <= 768 || (window.matchMedia && window.matchMedia("(pointer: coarse)").matches)) {
      overlay.style.display = "flex"; overlay.style.background = "#00c853";
      document.getElementById("numSem").textContent = "¡SALIDA!";
      document.getElementById("txtSem").textContent = est === "VALLA_MX" ? "¡VALLA ABAJO!" : "A TOPE";
      if (est === "VALLA_MX") document.getElementById("gateBar").classList.add("drop");
    }
    if (s.monitor) marcarInicioMonitorDir(s.monitor.id);
  });
  if (s.monitor && s.monitor.estado === "ACTIVO") {
    if (mxMonitor.limite(s.monitor) && ah >= mxMonitor.limite(s.monitor)) finalizarMonitorDir(false);
    else if ((est === "VALLA_MX" || est === "SALIDA_30") && ah >= t0 && _ultSecLoc === -999) marcarInicioMonitorDir(s.monitor.id);
  }
  aplicarBanderaUI(s, "banBanderaAmDir");
  var ov = document.getElementById("overlaySem"), nowLoc = Date.now(), wuBox = document.getElementById("lblWarmupCronoDir");
  var mostrarSemaforoDir = dirPilotoOn || window.innerWidth <= 768 || (!!window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  if (salidaCancelada) { _salidaShowHasta = 0; ov.style.display = "none"; return; }

  var inicioManga = s.monitor ? mxMonitor.inicioCrono(s.monitor) : t0;
  if (est === "EN_CURSO" && inicioManga > 0) {
    var duracionManga=Number(s.duracionMin||0), remManga=duracionManga>0?inicioManga+duracionManga*60000-ah:0;
    var lblManga = document.getElementById("lblEstadoSalaP"), esEntrenamiento=s.modoJuego==="ENTRENAMIENTO";
    var txtManga=esEntrenamiento ?
      ("ENTRENO "+fmtCrono(Math.max(0,ah-inicioManga)/1000)+(duracionManga>0?" · RESTAN "+fmtCuentaRegresivaManga(remManga):"")) :
      (duracionManga>0?(remManga>0?"MANGA "+fmtCuentaRegresivaManga(remManga):"FIN MANGA"):"");
    if (txtManga && lblManga.textContent !== txtManga) lblManga.textContent = txtManga;
    if (duracionManga>0 && remManga<=0 && s.monitor) finalizarMonitorDir(false);
    else if (duracionManga>0 && remManga<=0 && !avisoFinManga) {
      avisoFinManga = true; hablarYAntenas(esEntrenamiento?"Fin del entrenamiento libre":"Tiempo de manga cumplido, bandera a cuadros", true);
    }
  }

  if (est === "WARMUP" && t0 > 0) {
    var dfW = t0 - ah, sgW = Math.max(0, Math.ceil(dfW / 1000));
    if (salidaAt && ah < salidaAt) {
      wuBox.style.display = "block";
      wuBox.textContent = "🔥 WARM-UP COMIENZA EN " + Math.ceil((salidaAt - ah) / 1000) + " s";
    } else if (dfW > 0 && sgW !== _ultSecWu) {
      _ultSecWu = sgW;
      var mW = Math.floor(sgW / 60), sW = sgW % 60, mmss = (mW < 10 ? "0" : "") + mW + ":" + (sW < 10 ? "0" : "") + sW;
      wuBox.style.display = "block"; wuBox.style.borderColor = "#fd7e14"; wuBox.style.color = "#ffa94d";
      wuBox.textContent = "🔥 WARM-UP: " + mmss + " — Capturando en meta";
      document.getElementById("lblEstadoGlobDir").textContent = "WARM-UP " + mmss + " • " + (s.modoDet || "TODO");
      document.getElementById("lblEstadoSalaP").textContent = "WARM-UP " + mmss;
      if ((!Array.isArray(s.audioPlan)||!s.audioPlan.length) && sgW === 60) hablarYAntenas("Ultimo minuto de warm-up", false);
      else if ((!Array.isArray(s.audioPlan)||!s.audioPlan.length) && sgW === 30) hablarYAntenas("Treinta segundos de warm-up", false);
      else if ((!Array.isArray(s.audioPlan)||!s.audioPlan.length) && sgW === 10) hablarYAntenas("Diez segundos para fin de warm-up", false);
    } else if (dfW <= 0 && !_wuFinAviso) {
      _wuFinAviso = true; _ultSecWu = 0;
      if (!Array.isArray(s.audioPlan)||!s.audioPlan.length) { mxBeep(980,220); hablarYAntenas("Fin de warm-up. Atencion pilotos, llamada a parrilla de salida",true); }
      wuBox.style.display = "block"; wuBox.style.borderColor = "#20c997"; wuBox.style.color = "#20c997";
      wuBox.textContent = "🏁 FIN WARM-UP — ¡PILOTOS A PARRILLA!";
      s.estado = "ESPERA"; s.tsInicio = 0;
      fetchCarreraFirebase(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ estado: "ESPERA", tsInicio: 0 }) }).then(function(res){if(!res.ok)throw new Error("Firebase HTTP "+res.status);}).catch(function(err){errorMonitorDir(err);});
    }
  } else if (est !== "ESPERA" || !_wuFinAviso) {
    if (wuBox.style.display !== "none") wuBox.style.display = "none";
  }

  if (est === "ESPERA" || est === "WARMUP" || est === "TEST" || est === "RADAR") _salidaShowHasta = 0;
  if ((est !== "SALIDA_30" && est !== "VALLA_MX") || t0 <= 0) {
    if (nowLoc >= _salidaShowHasta && ov.style.display !== "none") ov.style.display = "none";
    return;
  }

  var df = t0 - ah, tCue = salidaAt || Number(s.tsCuenta || 0) || t0, dfCue = tCue - ah, sgCue = Math.ceil(dfCue / 1000);
  if (df > 0 && sgCue !== _ultSecLoc) {
    _ultSecLoc = sgCue;
    if (!Array.isArray(s.audioPlan)||!s.audioPlan.length) {
      if (est === "VALLA_MX") {
        if (sgCue === 20) hablarYAntenas("Quedan veinte segundos",false);
        else if (sgCue <= 10 && sgCue >= 5) hablarYAntenas(String(sgCue),false);
      } else {
        if (sgCue === 20) hablarYAntenas("Quedan veinte segundos",false);
        else if (sgCue === 10) hablarYAntenas("Diez segundos",false);
        else if (sgCue <= 5 && sgCue >= 1) hablarYAntenas(String(sgCue),false);
      }
    }
  }
  if (df <= 0 && _ultSecLoc !== -999) {
    _ultSecLoc = -999; _salidaShowHasta = (df > -1500) ? (nowLoc + 1800) : 0;
    if (df > -1500 && !salidaAt) { mxBeep(1100, 260); hablarYAntenas("¡SALIDA!", true); }
    if (s.monitor) marcarInicioMonitorDir(s.monitor.id);
    else { s.estado = "EN_CURSO"; fetchCarreraFirebase(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ estado: "EN_CURSO" }) }).then(function(res){if(!res.ok)throw new Error("Firebase HTTP "+res.status);}).catch(function(err){errorMonitorDir(err);}); }
  }

  if (mostrarSemaforoDir) {
    if (df > 0 && dfCue <= 31000) {
      ov.style.display = "flex";
      var leds = document.getElementById("semLeds"), gBox = document.getElementById("gateBox"), gBar = document.getElementById("gateBar");
      if (est === "VALLA_MX") {
        leds.style.display = "none"; gBox.style.display = "block"; gBar.classList.remove("drop");
        if (sgCue <= 5) { document.getElementById("numSem").textContent = "5s"; document.getElementById("txtSem").textContent = "¡ATENTOS A LA VALLA!"; ov.style.background = (Math.floor(df / 220) % 2 === 0) ? "#c9182b" : "#ffc107"; }
        else { document.getElementById("numSem").textContent = "00:" + (sgCue < 10 ? "0" : "") + sgCue; document.getElementById("txtSem").textContent = "CARTEL EN PARRILLA"; ov.style.background = "#c9182b"; }
      } else {
        gBox.style.display = "none"; leds.style.display = "flex";
        var nOn = sgCue <= 5 ? (6 - sgCue) : 0, ls = leds.children;
        for (var li = 0; li < ls.length; li++) ls[li].className = "sem-led" + (li < nOn ? " on" : "");
        document.getElementById("numSem").textContent = "00:" + (sgCue < 10 ? "0" : "") + sgCue;
        document.getElementById("txtSem").textContent = "PREPARADOS"; ov.style.background = (sgCue > 10) ? "#1f080c" : (sgCue > 5 ? "#332200" : "#2b0509");
      }
    } else if (df <= 0 && nowLoc < _salidaShowHasta) {
      ov.style.display = "flex"; ov.style.background = "#00c853";
      document.getElementById("numSem").textContent = "¡SALIDA!"; document.getElementById("txtSem").textContent = (est === "VALLA_MX") ? "¡VALLA ABAJO!" : "A TOPE";
      if (est === "VALLA_MX") document.getElementById("gateBar").classList.add("drop");
      else { var ls2 = document.getElementById("semLeds").children; for (var li2 = 0; li2 < ls2.length; li2++) ls2[li2].className = "sem-led go"; }
    } else if (nowLoc >= _salidaShowHasta) ov.style.display = "none";
  } else ov.style.display = "none";
}