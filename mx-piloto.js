if (typeof modoDemo!=="undefined" && modoDemo) {
  try {mxDemo.preparar();}
  catch(errorDemo) {
    var avisoErrorDemo=document.getElementById("avisoDemoP");
    avisoErrorDemo.hidden=false;avisoErrorDemo.textContent="No se pudieron cargar los datos de demostración.";
    throw errorDemo;
  }
}
var circId = localStorage.getItem("mxp_circ_id") || "METROPOLITANO";
var circNom = localStorage.getItem("mxp_circ_nom") || "METROPOLITANO CIRCUIT";
var FB = FB_ROOT + "/circuitos/" + circId;
var FB_FF = FB_ROOT + "/foto_finish/" + circId + ".json";
var uid = localStorage.getItem("mxp_uid"), miNom = String(localStorage.getItem("mxp_nom") || "").trim().slice(0, 40) || "Piloto";
if (!modoDemo) mxRegistrarVisita("PILOTO",miNom,circId).catch(function(err){console.error("No se pudo registrar la visita de piloto:",err);});
var _pilotoEnDireccion = window.parent !== window && new URLSearchParams(location.search).get("modo") === "director";
if (!uid) location.href = "index.html";

document.getElementById("txtNomTop").textContent = miNom.toUpperCase();
document.getElementById("txtCircTop").textContent = circNom;

var estadoMicroSuperiorP = document.getElementById("estadoMicroRadioP"), timerEstadoMicroP = null;
new MutationObserver(function() {
  if (timerEstadoMicroP) clearTimeout(timerEstadoMicroP);
  estadoMicroSuperiorP.hidden = !estadoMicroSuperiorP.textContent.trim();
  estadoMicroSuperiorP.style.display = estadoMicroSuperiorP.hidden ? "none" : "block";
  if (!estadoMicroSuperiorP.hidden) timerEstadoMicroP = setTimeout(function() {
    estadoMicroSuperiorP.hidden = true; estadoMicroSuperiorP.style.display = "none"; timerEstadoMicroP = null;
  }, 8000);
}).observe(estadoMicroSuperiorP, {childList:true, characterData:true, subtree:true});

var vozP = true, _tabAct = "showroom", _vistaPiloto = "showroom", _historialVistasPiloto = [], _salidaAppConfirmadaP = false, rootCache = { sala: {}, antenas: {}, pilotos: {}, garaje: {}, campeonato: {}, eventos: {}, radioControl: {} };
if(typeof modoDemo!=="undefined" && modoDemo) {
  rootCache.sala={estado:"ESPERA"};
  rootCache.pilotos[uid]={nombre:miNom,dorsal:modoRally?"07":"99",vueltas:8,tiempos:mxDemo.vueltas.slice(),ultimaMs:mxDemo.vueltas[7],mejor:30700,enPista:false};
}
function mxTextoIncidenteRally(texto) {
  if(!modoRally)return String(texto);
  return String(texto).replace(/caídas/gi,"salidas de pista / vuelcos").replace(/caída(?! de ritmo)/gi,"salida de pista / vuelco");
}
var circMeta = { metros: 200, factor: 1.0, metrosConocidos:false, gps:null }, _ultEvP = {}, _lockVtaLocal = {}, ultSegSemP = -99, _ultSecWuP = -1, _wuFinAvisoP = false, _salidaShowHasta = 0;
var avisoLipoP = false, avisoFinManga = false, _ultVtasSinc = -1, _ultLapSinc = 0, _tCal10 = null;
var _bombaExplotada = false, _ultRondaElim = 0, _ultRondaRuleta = 0;
var _ultMegaIdP = "", _ultReacTsP = 0, _esRoot = null, _lastSalaSig = "";
var _monitorSincId = "", _monitorFinP = false, _monitorFinReintentoP = 0, _monitorFinAuthIdP = "", _monitorUnionP = false, _monitorUnionReintentoP = 0, _monitorInicioP = false, _monitorInicioIdP = "", _monitorInicioReintentoP = 0;
var _monitorSetupP=false,_monitorSetupReintentoP=0;
var amistosaId = "", amistosaCache = {}, _esAmistosa = null, _amEventosVistos = {}, _amLockVta = {}, _amUltFin = "", _amRadarPaso = null;
var _amRadarIndependiente = {}, _amRadarInicio = 0, _amRadarCambiando = false;
var _amFinReintento = 0;
var _amFinAuthIdP = "";
var _amColaPasos = [], _amProcesandoPaso = false;
var _amWarmupCapturas = {};
var _vozAmistosaSesion = "", _vozAmistosaVueltas = 0, _vozAmistosaPaso = 0;
var _soloIndividual = null;
var _entradaPushSesion = "", _entradaPushIntento = 0, _entradaPushPendiente = false;
var _hotlapSesionP = "", _hotlapVistasP = {};
var _modoOfflineP = localStorage.getItem("mxp_modo_offline_" + circId + "_" + uid) === "1", _soloHeartbeatP = null;
var _resultadoIndividualPendiente = null;
var _presenciaPiloto = null;
var _avisoMaxPiloto = "";
var _ultimaBanderaPiloto = "";
var ingenieroOn = localStorage.getItem("mxp_ingeniero") !== "off", _ingenieroSesion = "", _ingenieroPaso = 0, _ingenieroUltimoConsejo = -3;
var _resumenIngenieroSesion = null, _cierresIngeniero = {};
var _deteniendoTandaP = false;
var _pilotoInscritoP = false, _inscripcionPendienteP = false;
var _salaOficialActivaP = false, _relojFramePiloto = 0, _timerTandaPiloto = 0, _anclaRelojPiloto = null, _audioActivadoP = false;
var _intervalosPiloto = [], _lipoActivoP = false, _lipoMarcaP = 0, _lipoUltimaSesionP = "", _lipoUltimasVueltasP = 0, _lipoUltimoGuardadoP = 0, _lipoBoxesP = null, _lipoUltimoPasoP = "", _lipoFinVentanaP = 0;
var _mantenimientoReintentoP = 0;
var _lipoP = {ms:0,vueltas:0,avisada:false}, _pilotoCerrandoP = false, _lipoConfirmacionCallbackP = null;
var _bateriasListasP=false, _bateriasErrorHastaP=0, _bateriasUltimaObservacionP=0, _lipoBloqueadaP=false;
var nombreIngenieroP = localStorage.getItem("nombreIngeniero") || localStorage.getItem("mxp_nombre_ingeniero_" + uid) || "Boxes";
var _modoEscuderiaP=localStorage.getItem("mxp_escuderia_"+uid)==="divertido"?"divertido":"pro";
function cambiarModoEscuderiaP(modo) {
  if(modo!=="pro" && modo!=="divertido")return;
  try {localStorage.setItem("mxp_escuderia_"+uid,modo);_modoEscuderiaP=modo;}
  catch(err){document.getElementById("modoEscuderiaP").value=_modoEscuderiaP;alert("No se pudo guardar la personalidad: "+err.message);}
}
var selectorEscuderiaP=document.getElementById("modoEscuderiaP");
if(selectorEscuderiaP)selectorEscuderiaP.value=_modoEscuderiaP;
function tonoEscuderiaP(pro, divertido){return _modoEscuderiaP==="divertido"?divertido:pro;}
function conexionDisponiblePiloto() { return typeof navigator === "undefined" || navigator.onLine !== false; }
function avisarEntradaPistaP(sesion) {
  if (!sesion || sesion === _entradaPushSesion || _entradaPushPendiente || Date.now() - _entradaPushIntento < 60000 ||
      typeof mxPush === "undefined" || typeof mxPush.entradaPista !== "function" || _modoOfflineP) return;
  _entradaPushPendiente = true; _entradaPushIntento = Date.now();
  mxPush.entradaPista().then(function(enviado) {
    if (enviado) _entradaPushSesion = sesion;
  }).finally(function() { _entradaPushPendiente = false; });
}
function comprobarEntradaPushP() {
  if (_tabAct !== "sala" || _soloIndividual) return;
  var amistosa = usarSalaAmistosa();
  var sala = amistosa ? (amistosaCache.sala || {}) : (rootCache.sala || {});
  var piloto = amistosa ? (amistosaCache.pilotos || {})[uid] :
    sala.monitor ? (sala.monitor.participantes || {})[uid] : (rootCache.pilotos || {})[uid];
  if (sala.estado !== "EN_CURSO" || !piloto || piloto.enPista === false ||
      (sala.monitor && sala.monitor.estado !== "ACTIVO") ||
      (piloto.situacion && piloto.situacion !== "ACTIVO") || piloto.detencionTs || piloto.eliminado) return;
  var inicio = (sala.monitor && sala.monitor.id) || sala.heatId || sala.tsInicio;
  if (inicio) avisarEntradaPistaP((amistosa ? "amistosa:" + amistosaId + ":" : "oficial:") + String(inicio));
}
function sesionHotlapActivaP(clave) {
  if (_modoOfflineP || localStorage.getItem("mxp_uid") !== uid) return false;
  if (_soloIndividual) return clave === "solo:" + _soloIndividual.sessionId &&
    _soloIndividual.fase === "en_curso" && !_soloIndividual.pausado;
  var amistosa = usarSalaAmistosa(), sala = amistosa ? (amistosaCache.sala || {}) : (rootCache.sala || {});
  var monitor = !amistosa && sala.monitor;
  var p = monitor ? (monitor.participantes || {})[uid] : ((amistosa ? amistosaCache.pilotos : rootCache.pilotos) || {})[uid];
  var actual = monitor ? "monitor:" + monitor.id : amistosa ? "amistosa:" + amistosaId + ":" + (sala.heatId || sala.tsInicio) : "oficial:" + sala.tsInicio;
  if (clave !== actual || !p || p.enPista === false || p.eliminado || p.detencionTs || (sala.excluidos && sala.excluidos[uid])) return false;
  if (monitor) return monitor.estado === "ACTIVO" && p.situacion === "ACTIVO" &&
    (!mxMonitor.limite(monitor) || ahoraSrv() < mxMonitor.limite(monitor));
  return sala.estado === "EN_CURSO" && !sala.cierreTs;
}
function guardarHotlapP(clave, lap, timestamp, moto, confirmar) {
  if (typeof mxPush === "undefined" || typeof mxPush.registrarHotlap !== "function" || !moto ||
      ["MX","SM","PISTA_1_5","RALLY","TT_1_8","TT_1_10"].indexOf(moto.disc)<0 || !sesionHotlapActivaP(clave)) return;
  if (_hotlapSesionP !== clave) { _hotlapSesionP = clave; _hotlapVistasP = {}; }
  var vistas = _hotlapVistasP, id = String(timestamp) + ":" + String(lap);
  if (vistas[id]) return;
  vistas[id] = true;
  Promise.resolve().then(function() {
    return confirmar ? confirmar() : true;
  }).then(function(confirmada) {
    if (!confirmada) return false;
    return mxPush.registrarHotlap({pilotoId:uid, disciplina:moto.disc, moto:moto.modelo, tiempoMs:lap, timestamp:timestamp}, function() {
      return sesionHotlapActivaP(clave);
    });
  }).then(function(ok) {
    if (!ok) setTimeout(function() { delete vistas[id]; }, 5000);
  }).catch(function(err) {
    console.error("No se pudo confirmar la vuelta para la Hotlap:", err);
    document.getElementById("estadoAvisosP").textContent = "No se pudo confirmar la vuelta para la Hotlap: " + (err.message || "error");
    setTimeout(function() { delete vistas[id]; }, 5000);
  });
}
function vueltaHotlapConfirmadaP(p, monitor, amistosa, timestamp, lap) {
  if (!p) return false;
  if (!monitor && !amistosa) return p.ultimaManual === false && Number(p.ultimaTs) === timestamp && Number(p.ultimaMs) === lap;
  var tiempos = Array.isArray(p.tiempos) ? p.tiempos : [];
  return tiempos.some(function(v, i) {
    var anterior = tiempos[i - 1];
    return v && typeof v === "object" && !v.manual && !v.invalidada &&
      !(amistosa && anterior && anterior.manual) && Number(v.ts) === timestamp && Number(v.ms) === lap;
  });
}
function comprobarHotlapP() {
  var amistosa = usarSalaAmistosa(), sala = amistosa ? (amistosaCache.sala || {}) : (rootCache.sala || {});
  var monitor = !amistosa && sala.monitor;
  var p = monitor ? (monitor.participantes || {})[uid] : ((amistosa ? amistosaCache.pilotos : rootCache.pilotos) || {})[uid];
  if (!p) return;
  var clave = monitor ? "monitor:" + monitor.id : amistosa ? "amistosa:" + amistosaId + ":" + (sala.heatId || sala.tsInicio) : "oficial:" + sala.tsInicio;
  var tiempos = Array.isArray(p.tiempos) ? p.tiempos : [], ultima = tiempos[tiempos.length - 1];
  var timestamp = Number(p.tsUltimoPaso), lap = Number(p.ultimaMs);
  if (monitor || amistosa) {
    var previa = tiempos[tiempos.length - 2];
    if (!ultima || typeof ultima !== "object" || ultima.manual || ultima.invalidada ||
        (amistosa && previa && previa.manual) || Number(ultima.ts) !== timestamp || Number(ultima.ms) !== lap) return;
  } else if (p.ultimaManual !== false || Number(p.ultimaTs) !== timestamp) return;
  var garaje = amistosa ? (amistosaCache.garaje || {}) : (rootCache.garaje || {});
  var moto = p.moto_snapshot || garaje[uid] || motoActivaSnapshot();
  var url = monitor ? FB + "/sala/monitor/participantes/" + encodeURIComponent(uid) + ".json" :
    (amistosa ? rutaSalaAmistosa() : FB) + "/pilotos/" + encodeURIComponent(uid) + ".json";
  guardarHotlapP(clave, lap, timestamp, moto, function() {
    return fbJson(url, {cache:"no-store"}).then(function(guardado) {
      return vueltaHotlapConfirmadaP(guardado, !!monitor, amistosa, timestamp, lap);
    });
  });
}
var _consultaClimaP = 0, _climaCircuitoCacheP = null;
function cerrarClimaP() {
  _consultaClimaP++;
  document.getElementById("modalClimaP").style.display = "none";
}
function iconoClimaP(codigo) {
  if (!Number.isFinite(codigo)) return "—";
  if (codigo === 0) return "☀️";
  if (codigo <= 3) return "🌤️";
  if (codigo <= 48) return "🌫️";
  if (codigo >= 95) return "⛈️";
  if ((codigo >= 71 && codigo <= 77) || codigo >= 85 && codigo <= 86) return "❄️";
  return "🌧️";
}
function consultarClimaCircuitoP() {
  if (_modoOfflineP || !conexionDisponiblePiloto()) return Promise.reject(new Error("Clima no disponible en Modo Offline o sin conexión."));
  var circuito=String(localStorage.getItem("mxp_circ_id") || "")+" "+String(localStorage.getItem("mxp_circ_nom") || "");
  var coordenadas=/METROPOLITANO/i.test(circuito) ? Promise.resolve({latitude:40.433056,longitude:-3.596111}) : new Promise(function(resolve,reject){
    if (!navigator.geolocation) { reject(new Error("La ubicación GPS no está disponible en este navegador.")); return; }
    navigator.geolocation.getCurrentPosition(function(pos){resolve(pos.coords);},function(err){
      reject(new Error("No se pudo obtener la ubicación GPS: "+err.message));
    },{enableHighAccuracy:true,timeout:10000,maximumAge:60000});
  });
  return coordenadas.then(function(coords){
  var url = "https://api.open-meteo.com/v1/forecast?latitude=" + encodeURIComponent(coords.latitude) + "&longitude=" + encodeURIComponent(coords.longitude) +
    "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&hourly=precipitation_probability" +
    "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,weather_code&forecast_days=6&timezone=auto";
  var controlador = typeof AbortController === "function" ? new AbortController() : null, timer;
  var limite = new Promise(function(_, reject) { timer = setTimeout(function() { if (controlador) controlador.abort(); reject(new Error("Tiempo de espera agotado")); }, 10000); });
  var peticion = fetch(url, controlador ? {signal:controlador.signal} : {}).then(function(r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json().then(function(datos){_climaCircuitoCacheP=datos;return datos;});
  });
  return Promise.race([peticion, limite]).finally(function() { clearTimeout(timer); });
  });
}
function abrirClimaP() {
  var modal = document.getElementById("modalClimaP"), estado = document.getElementById("estadoClimaP"), contenido = document.getElementById("contenidoClimaP");
  var consulta = ++_consultaClimaP;
  modal.style.display = "flex"; contenido.innerHTML = "";
  if (_modoOfflineP || !conexionDisponiblePiloto()) {
    estado.textContent = "Clima no disponible: desactiva el Modo Offline y comprueba la conexión.";
    return;
  }
  estado.textContent = "Consultando el clima del circuito…";
  consultarClimaCircuitoP().then(function(datos) {
    if (consulta !== _consultaClimaP) return;
    if (_modoOfflineP || !conexionDisponiblePiloto()) { estado.textContent = "Clima no disponible en Modo Offline o sin conexión."; return; }
    var actual = datos.current, diario = datos.daily, horas = datos.hourly;
    if (!actual || !diario || !Array.isArray(diario.time) || diario.time.length < 6) throw new Error("Previsión incompleta");
    var hora = horas && Array.isArray(horas.time) ? horas.time.indexOf(String(actual.time).slice(0,13) + ":00") : -1;
    var lluvia = hora >= 0 && horas.precipitation_probability ? horas.precipitation_probability[hora] : null;
    function valor(n, unidad) { return n != null && Number.isFinite(Number(n)) ? esc(String(n)) + unidad : "—"; }
    var aviso = lluvia != null && Number(lluvia) >= 50 ? "Posible pista húmeda: revisa agarre y neumáticos antes de rodar." :
      "Comprueba el agarre real antes de rodar.";
    aviso += " Los aceites dependen de la temperatura y del reglaje; verifica el comportamiento antes de cambiarlos.";
    var html = "<p><b>Ahora " + iconoClimaP(actual.weather_code == null ? NaN : Number(actual.weather_code)) + "</b> · " + valor(actual.temperature_2m," °C") +
      " · Humedad " + valor(actual.relative_humidity_2m," %") + " · Viento " + valor(actual.wind_speed_10m," km/h") +
      " · Lluvia " + valor(lluvia," %") + "</p><p>" + esc(aviso) + "</p><b>Próximos 5 días</b>";
    for (var i = 1; i <= 5; i++) {
      var fecha = new Date(diario.time[i] + "T12:00:00"), dia = fecha.toLocaleDateString("es-ES",{weekday:"short"});
      var codigo = (diario.weather_code || [])[i];
      html += '<div class="clima-dia"><b>' + esc(dia) + '</b><span>' + iconoClimaP(codigo == null ? NaN : Number(codigo)) +
        '</span><span>' + valor((diario.temperature_2m_min || [])[i],"°") + ' / ' + valor((diario.temperature_2m_max || [])[i]," °C") +
        '</span><span>💧 ' + valor((diario.precipitation_probability_max || [])[i],"%") + '</span><span>💨 ' + valor((diario.wind_speed_10m_max || [])[i]," km/h") + '</span></div>';
    }
    contenido.innerHTML = html; estado.textContent = "Datos de Open-Meteo para el circuito Metropolitano.";
  }).catch(function(err) {
    if (consulta !== _consultaClimaP) return;
    console.warn("No se pudo consultar el clima:", err);
    estado.textContent = "No se pudo consultar el clima: " + err.message + ". Comprueba la conexión y vuelve a intentarlo.";
  });
}
function getTratoPiloto() {
  return String(localStorage.getItem("apodoIngeniero") || "").trim() || String(miNom || "Piloto").trim() || "Piloto";
}
function encolarPasoTardioAmistoso(ev,heatId) {
  return mxMonitor.encolarPasoAmistoso(rutaSalaAmistosa(),heatId,ev).then(function(res){
    if(res.cambiado) {
      amistosaCache.resultados=amistosaCache.resultados||{};
      amistosaCache.resultados[heatId]=res.sala;
      pintarRevisionAmistosa();
    }
  }).catch(function(err){
    console.error("No se pudo conservar el paso tardío de la manga amistosa:",err);
    var aviso=document.getElementById("lblDeltaVivo");
    if(aviso)aviso.textContent="No se pudo archivar un paso tardío amistoso: "+err.message;
  });
}
function pintarRevisionAmistosa() {
  var panel=document.getElementById("amRevisionPasos"),info=document.getElementById("amRevisionInfo"),sel=document.getElementById("selRevisionAmistosa");
  if(!panel||!info||!sel)return;
  var pendientes=[];
  Object.keys(amistosaCache.resultados||{}).forEach(function(heat){
    var res=amistosaCache.resultados[heat];
    Object.keys(res&&res.pasosRevision||{}).forEach(function(id){
      var paso=res.pasosRevision[id];
      if(paso&&paso.estado==="PENDIENTE")pendientes.push({heat:heat,id:id,paso:paso,res:res});
    });
  });
  panel.style.display=uid===amistosaCache.hostUid&&pendientes.length?"block":"none";
  if(!pendientes.length)return;
  var primero=pendientes.sort(function(a,b){return Number(a.paso.ts)-Number(b.paso.ts);})[0];
  info.textContent=pendientes.length+" paso(s) tardíos pendientes · manga "+primero.heat+" · "+primero.paso.antId+" · "+new Date(Number(primero.paso.ts)).toLocaleTimeString("es-ES");
  if(document.activeElement!==sel) {
    var anterior=sel.value;
    sel.innerHTML='<option value="">Selecciona piloto</option>'+Object.keys(primero.res.pilotos||{}).filter(function(id){return !primero.paso.pilotoId||id===primero.paso.pilotoId;}).map(function(id){
      var p=primero.res.pilotos[id];return '<option value="'+esc(id)+'">#'+esc(p.dorsal||"1")+' '+esc(p.nombre||"Piloto")+'</option>';
    }).join("");
    sel.value=primero.paso.pilotoId||anterior;
  }
  panel.dataset.heat=primero.heat;panel.dataset.paso=primero.id;
}
function resolverPasoTardioAmistoso(descartar) {
  var panel=document.getElementById("amRevisionPasos"),heat=panel&&panel.dataset.heat,clave=panel&&panel.dataset.paso;
  var piloto=document.getElementById("selRevisionAmistosa").value,res=(amistosaCache.resultados||{})[heat];
  if(!heat||!clave||(!descartar&&!piloto)){alert("Selecciona el piloto del paso tardío.");return;}
  if(!confirm(descartar?"¿Descartar este paso tardío?":"¿Asignar el paso a la tanda y al piloto seleccionados?"))return;
  var dia=res.diaKey||claveDiaAmistosa(res.final),diaUrl=FB_ROOT+"/resultados_dia_amistosas/"+circId+"/"+dia+"/"+amistosaId+"_"+heat+".json";
  mxMonitor.resolverPasoAmistoso(rutaSalaAmistosa(),heat,clave,piloto,descartar,Math.max(900,(Number(amistosaCache.sala&&amistosaCache.sala.minLapSec)||5)*1000),diaUrl).then(function(out){
    amistosaCache.resultados=amistosaCache.resultados||{};amistosaCache.resultados[heat]=out.sala;
    pintarRevisionAmistosa();renderSalaAmistosa();
  }).catch(function(err){mostrarErrorSalaAmistosa(err);});
}
function cargarLipoP() {
  try {
    var valor=localStorage.getItem("mxp_lipo_"+uid);
    if (!valor) return;
    var guardado=JSON.parse(valor);
    if (!guardado || !Number.isFinite(guardado.ms) || guardado.ms<0 || !Number.isInteger(guardado.vueltas) || guardado.vueltas<0) throw new Error("Datos de batería inválidos");
    _lipoP={ms:guardado.ms,vueltas:guardado.vueltas,avisada:guardado.avisada===true};
  } catch(err) {
    _lipoBloqueadaP=true;
    console.error("No se pudo leer el contador LiPo:",err);
    document.getElementById("estadoLipoP").textContent="No se pudo leer el contador de batería. Comprueba el almacenamiento.";
  }
}
var _nitroEstadoP=null, _nitroClaveP="", _nitroMarcaP=0, _nitroActivoP=false, _nitroGuardadoP=0, _nitroBloqueadoP=false;
function esNitroP() {
  var moto=mxGar._s.motos[mxGar._s.idx]||{}, disc=String(moto.disc||"").toUpperCase();
  return (disc==="TT_1_8" || disc==="GT_1_8") && moto.setup && moto.setup.ficha && moto.setup.ficha.propulsion==="NITRO";
}
function guardarNitroP() {
  if(!_nitroClaveP || !_nitroEstadoP || _nitroBloqueadoP)return false;
  try {localStorage.setItem(_nitroClaveP,JSON.stringify(_nitroEstadoP));_nitroGuardadoP=performance.now();return true;}
  catch(err){console.error("No se pudo guardar el depósito Nitro:",err);document.getElementById("estadoNitroP").textContent="No se pudo guardar el depósito en este dispositivo.";return false;}
}
function actualizarPropulsionP() {
  var nitro=esNitroP(), moto=mxGar._s.motos[mxGar._s.idx]||{};
  var card=document.getElementById("cardLipoP"), deposito=document.getElementById("cardNitroP"), parque=document.getElementById("parqueBateriasP"), reset=document.getElementById("btnResetLipoP");
  if(card)card.hidden=nitro;if(deposito)deposito.hidden=!nitro;if(parque)parque.hidden=nitro;if(reset)reset.hidden=nitro;
  var resumen=document.getElementById("nitroSetupResumenP"),ficha=moto.setup&&moto.setup.ficha||{};
  if(resumen)resumen.textContent=nitro?
    "Motor: "+(ficha.motorGlow||"sin especificar")+" · Bujía: "+(ficha.bujia||"sin especificar")+" · Venturi: "+(ficha.venturi||"sin especificar")+
    " · Embrague: "+(ficha.embrague||"sin especificar")+" · Culata objetivo: "+(ficha.temperaturaCulataObjetivo||"sin especificar")+" °C":
    "";
  var clave=nitro?"mxp_nitro_"+uid+"_"+String(moto.mxVehiculoId||moto.disc):"";
  if(clave!==_nitroClaveP) {
    if(_nitroEstadoP && _nitroClaveP)guardarNitroP();
    if(nitro && _lipoActivoP){_lipoActivoP=false;guardarLipoP();}
    _nitroClaveP=clave;_nitroEstadoP=null;_nitroActivoP=false;_nitroMarcaP=performance.now();_nitroBloqueadoP=false;
    if(clave)try {
      var guardado=localStorage.getItem(clave);
      _nitroEstadoP=guardado?JSON.parse(guardado):{ms:0,repostajes:0,avisada:false};
      if(!_nitroEstadoP || !Number.isFinite(_nitroEstadoP.ms) || _nitroEstadoP.ms<0 || !Number.isInteger(_nitroEstadoP.repostajes) || _nitroEstadoP.repostajes<0)throw new Error("Contador de depósito inválido.");
    } catch(err){_nitroBloqueadoP=true;console.error("No se pudo leer el depósito Nitro:",err);document.getElementById("estadoNitroP").textContent="No se pudo leer el depósito; los datos anteriores no se han sobrescrito.";}
  }
}
function actualizarNitroP() {
  actualizarPropulsionP();
  if(!_nitroEstadoP || _nitroBloqueadoP)return;
  var ahora=performance.now(), anterior=_nitroActivoP, ctx=typeof radioContextoP==="function"?radioContextoP():null;
  var paso=ctx&&ctx.piloto?(ctx.solo?Number(ctx.piloto.ultimoPaso)||0:Number(ctx.piloto.tsUltimoPaso)||0):0;
  var edad=ctx&&ctx.solo?ahora-paso:ahoraSrv()-paso;
  var activo=!!(paso && edad>=0 && edad<120000 && document.visibilityState==="visible" && _tabAct==="sala" && !pilotoEnBoxesLocalP() && ingenieroEnPistaP() && !(ctx.solo && ctx.piloto.pausado));
  if(_nitroActivoP && _nitroMarcaP)_nitroEstadoP.ms+=Math.max(0,ahora-_nitroMarcaP);
  _nitroMarcaP=ahora;_nitroActivoP=activo;
  var ficha=(mxGar._s.motos[mxGar._s.idx].setup||{}).ficha||{}, limite=Number(String(ficha.depositoMin||"").replace(",","."));
  var texto="Uso estimado: "+formatearMinutosSegundos(_nitroEstadoP.ms).replace(/\.\d{3}$/,"")+" · "+_nitroEstadoP.repostajes+" repostajes";
  if(Number.isFinite(limite) && limite>0) {
    texto+=" · referencia "+limite+" min / depósito";
    var pitWindow=Math.max(0,limite*60000-60000);
    if(!_nitroEstadoP.avisada && _nitroEstadoP.ms>=pitWindow){_nitroEstadoP.avisada=true;if(vozP)mxHablar("Pit Window: queda aproximadamente un minuto de autonomía estimada. Prepara el repostaje.",vozP);}
  } else texto+=" · configura la referencia en el setup";
  document.getElementById("estadoNitroP").textContent=texto;
  if(((anterior && !activo) || (activo && ahora-_nitroGuardadoP>=5000)) && _nitroEstadoP.ms>0)guardarNitroP();
}
function registrarRepostajeNitroP() {
  actualizarNitroP();
  if(!_nitroEstadoP || _nitroBloqueadoP){alert("El contador de depósito no está disponible.");return;}
  if(!confirm("¿Has repostado? Se pondrá a cero el tiempo estimado del depósito."))return;
  var anterior=Object.assign({},_nitroEstadoP);
  _nitroEstadoP.ms=0;_nitroEstadoP.repostajes++;_nitroEstadoP.avisada=false;_nitroMarcaP=performance.now();
  if(!guardarNitroP()){_nitroEstadoP=anterior;return;}
  actualizarNitroP();
}
function registrarRepostajeIngenieroP() {
  if(esNitroP()) {
    actualizarNitroP();
    if(!_nitroEstadoP||_nitroBloqueadoP)return Promise.reject(new Error("El contador de depósito no está disponible."));
    var anterior=Object.assign({},_nitroEstadoP);
    _nitroEstadoP.ms=0;_nitroEstadoP.repostajes++;_nitroEstadoP.avisada=false;_nitroMarcaP=performance.now();
    if(!guardarNitroP()){_nitroEstadoP=anterior;return Promise.reject(new Error("No se pudo guardar el repostaje."));}
    actualizarNitroP();
    return Promise.resolve("Depósito reiniciado; repostaje anotado.");
  }
  var ctx=radioContextoP();
  if(!ctx||!ctx.id)return Promise.reject(new Error("No hay sesión para marcar la entrada en boxes."));
  marcarBoxesLipoP(ctx);
  return Promise.resolve("Entrada en boxes marcada.");
}
function guardarLipoP() {
  _lipoUltimoGuardadoP=performance.now();
  try {
    if(typeof _lipoBloqueadaP!=="undefined" && _lipoBloqueadaP)throw new Error("Los datos anteriores no pudieron leerse.");
    if(typeof _bateriasListasP!=="undefined" && _bateriasListasP)mxBaterias.guardarUso(_lipoP);
    else localStorage.setItem("mxp_lipo_"+uid,JSON.stringify(_lipoP));
    return true;
  } catch(err) {
    console.error("No se pudo guardar el contador LiPo:",err);
    document.getElementById("estadoLipoP").textContent="No se pudo guardar el contador de batería en este móvil.";
    return false;
  }
}
function pintarBateriasP() {
  if(!_bateriasListasP)return;
  var packs=mxBaterias.packs(), activa=mxBaterias.activa();
  ["selLipoP","selLipoModalP"].forEach(function(id){
    var sel=document.getElementById(id);if(!sel)return;
    var previo=id==="selLipoModalP" && document.getElementById("modalConfirmarLipoP").style.display==="flex"?sel.value:activa.id;
    sel.innerHTML=packs.map(function(p){return '<option value="'+esc(p.id)+'">'+esc(p.nombre)+'</option>';}).join("");
    sel.value=packs.some(function(p){return p.id===previo;})?previo:activa.id;
  });
  var nombre=document.getElementById("nombreLipoP");if(nombre)nombre.textContent="🔋 "+activa.nombre;
  var lista=document.getElementById("listaBateriasP");if(!lista)return;
  lista.innerHTML=packs.map(function(p){
    var r=mxBaterias.resumen(p);
    return '<div><b>'+esc(p.nombre)+'</b>'+(p.id===activa.id?' · MONTADA':'')+' · '+(p.mah?esc(String(p.mah))+' mAh':'capacidad sin indicar')+' · '+esc(p.destino)+
      '<br>'+r.tandas+' tandas · mejor '+(r.mejor?esc(fmt(r.mejor)):'—')+' · '+(r.vueltas?Math.round(r.limpias/r.vueltas*100)+'%':'—')+' vueltas sin caída notificada</div>';
  }).join("");
}
function guardarBateriaParqueP(editar) {
  if(!_bateriasListasP){alert("El parque de baterías no está disponible.");return;}
  try {
    var nombre=document.getElementById("nombreBateriaP").value, mah=document.getElementById("mahBateriaP").value, destino=document.getElementById("usoBateriaP").value;
    if(editar)mxBaterias.editarActiva(nombre,mah,destino);else mxBaterias.agregar(nombre,mah,destino);
    pintarBateriasP();document.getElementById("estadoLipoP").textContent=editar?"Pack actualizado.":"Pack añadido al parque.";
  } catch(err){console.error("No se pudo guardar el pack:",err);alert("No se pudo guardar el pack: "+err.message);}
}
function cambiarBateriaP(id) {
  if(!_bateriasListasP){document.getElementById("estadoLipoP").textContent="El parque de baterías no está disponible.";return false;}
  if(String(id)===mxBaterias.activa().id){document.getElementById("estadoLipoP").textContent=mxBaterias.activa().nombre+" ya está montada.";return true;}
  actualizarLipoP(true);
  if(!guardarLipoP()){pintarBateriasP();return false;}
  var ctx=typeof radioContextoP==="function"?radioContextoP():null;
  try {
    var tanda=ctx&&typeof tandaActualParaCompartir==="function"?tandaActualParaCompartir():null;
    _lipoP=mxBaterias.seleccionar(String(id),ctx&&ctx.id,!!(tanda&&tanda.vueltaActiva));
    _lipoMarcaP=performance.now();
    pintarBateriasP();actualizarLipoP();
    document.getElementById("estadoLipoP").textContent="Montada "+mxBaterias.activa().nombre+"; se conserva su contador.";
    return true;
  } catch(err) {
    console.error("No se pudo cambiar de batería:",err);
    document.getElementById("estadoLipoP").textContent="No se pudo cambiar de batería: "+err.message;
    pintarBateriasP();return false;
  }
}
function actualizarLipoP(forzarEstadisticas) {
  if(esNitroP()){actualizarNitroP();return;}
  var ahora=performance.now(), anterior=_lipoActivoP;
  var ctx=typeof radioContextoP==="function"?radioContextoP():null;
  var id=ctx&&ctx.id||"", vueltas=Number(ctx&&ctx.piloto&&ctx.piloto.vueltas)||0;
  var paso=ctx&&ctx.piloto?(ctx.solo?Number(ctx.piloto.ultimoPaso)||0:Number(ctx.piloto.tsUltimoPaso)||0):0;
  if (_lipoBoxesP && (_lipoBoxesP.id!==id || paso>_lipoBoxesP.paso)) _lipoBoxesP=null;
  var pasoKey="",pasoMono=0,pasoReciente=false,ahoraServidor=typeof ahoraSrv==="function"?ahoraSrv():Date.now();
  if(ctx&&ctx.solo&&ctx.piloto&&ctx.piloto.fase==="en_curso"&&Number(ctx.piloto.hora_inicio)>0&&paso>0) {
    var edadSolo=ahora-paso;
    if(edadSolo>=0&&edadSolo<120000){pasoKey=id+":"+paso;pasoMono=paso;pasoReciente=true;}
  } else if(ctx&&ctx.piloto&&typeof ingenieroEnPistaP==="function"&&ingenieroEnPistaP()&&paso>0) {
    var sala=ctx.sala||{},monitor=sala.monitor,inicioSesion=Number(monitor&&monitor.inicio||sala.tsInicio||0);
    var desdeInicio=monitor?paso>=inicioSesion:(!inicioSesion||paso>inicioSesion);
    var edadSala=ahoraServidor-paso;
    if(desdeInicio&&edadSala>=0&&edadSala<120000){pasoKey=id+":"+paso;pasoMono=ahora-edadSala;pasoReciente=true;}
  }
  var activo=!_pilotoCerrandoP && document.visibilityState==="visible" && _tabAct==="sala" && !_lipoBoxesP &&
    !(ctx && ctx.solo && ctx.piloto.pausado) &&
    pasoReciente && typeof ingenieroEnPistaP==="function" && ingenieroEnPistaP();
  var pasoNuevo=!!pasoKey&&pasoKey!==_lipoUltimoPasoP;
  if(anterior) {
    var desde=_lipoMarcaP,finAnterior=_lipoFinVentanaP;
    if(pasoNuevo&&activo) {
      if(pasoMono>desde) {
        _lipoP.ms+=Math.max(0,Math.min(pasoMono,finAnterior)-desde);
        _lipoP.ms+=Math.max(0,Math.min(ahora,pasoMono+120000)-Math.max(desde,pasoMono));
      } else _lipoP.ms+=Math.max(0,Math.min(ahora,pasoMono+120000)-desde);
    } else _lipoP.ms+=Math.max(0,Math.min(ahora,finAnterior)-desde);
  }
  if(pasoNuevo){_lipoUltimoPasoP=pasoKey;_lipoFinVentanaP=pasoMono+120000;}
  if (id && id===_lipoUltimaSesionP && anterior && activo && vueltas>_lipoUltimasVueltasP) _lipoP.vueltas+=vueltas-_lipoUltimasVueltasP;
  _lipoUltimaSesionP=id;_lipoUltimasVueltasP=vueltas;_lipoActivoP=!!activo;_lipoMarcaP=ahora;
  if(typeof _bateriasUltimaObservacionP!=="undefined" &&
    (forzarEstadisticas || performance.now()-_bateriasUltimaObservacionP>=1000) && ctx && ctx.piloto &&
    (ctx.solo ? ctx.piloto.fase==="en_curso" : ctx.sala && (ctx.sala.estado==="EN_CURSO" || ctx.sala.monitor && ctx.sala.monitor.estado==="ACTIVO"))) {
    _bateriasUltimaObservacionP=performance.now();
    try {
      var tanda=typeof tandaActualParaCompartir==="function"?tandaActualParaCompartir():null;
      if(tanda && tanda.id===id) {
        try {actualizarMisionLimpiaP(tanda);}
        catch(errorMision) {
          console.error("No se pudo actualizar la misión técnica:",errorMision);
          var estadoMision=document.getElementById("misionLimpiaP");
          if(estadoMision)estadoMision.textContent="No se pudo guardar la misión técnica en este dispositivo.";
        }
        if(_bateriasListasP && performance.now()>=_bateriasErrorHastaP &&
          mxBaterias.observar(id,tanda.vueltas,new Date(Number(tanda.inicio)||Date.now()).toLocaleDateString("es-ES")))pintarBateriasP();
      }
    } catch(err) {
      _bateriasErrorHastaP=performance.now()+5000;console.error("No se pudo registrar la tanda del pack:",err);
      document.getElementById("estadoLipoP").textContent="No se pudieron guardar estadísticas de batería: "+err.message;
    }
  }
  if (!_lipoP.avisada && _lipoP.ms>=720000) {
    _lipoP.avisada=true;mxHablar(typeof tonoEscuderiaP==="function"?tonoEscuderiaP("Llevas 12 minutos rodando, revisa batería LiPo","Doce minutos de uso. Al box a revisar la LiPo, que aquí no adivinamos su carga."):"Llevas 12 minutos rodando, revisa bateria LiPo",vozP);
  }
  var barra=document.getElementById("barLipoP"), etiqueta=document.getElementById("lblLipoP"), minutos=_lipoP.ms/60000;
  if (barra) {barra.style.width=Math.min(100,minutos/12*100)+"%";barra.style.background=minutos>=11?"#ff4d5e":minutos>=8.5?"#ffa94d":"#20c997";}
  if (etiqueta) etiqueta.textContent=formatearMinutosSegundos(_lipoP.ms).replace(/\.\d{3}$/,"")+" / 12:00 · "+_lipoP.vueltas+" vueltas";
  if ((anterior && !activo) || (_lipoP.ms>0 && ahora-_lipoUltimoGuardadoP>=5000)) guardarLipoP();
}
var _rachaLimpiaAvisadaP={};
function resumenLimpiezaP(valores) {
  var validas=(Array.isArray(valores)?valores:[]).filter(function(v){
    return Number(v&&typeof v==="object"?v.ms:v)>0 && !(v&&typeof v==="object"&&(v.manual||v.invalidada));
  });
  var limpias=validas.filter(function(v){
    var i=v&&typeof v==="object"&&v.incidente, tipo=typeof i==="string"?i:i&&(i.tipo||i.incidente||i.texto)||"";
    return !/ca[ií]da/i.test(String(tipo));
  }).length;
  return {vueltas:validas.length,limpias:limpias};
}
function actualizarMisionLimpiaP(tanda) {
  var el=document.getElementById("misionLimpiaP");if(!el)return;
  var fecha=new Date().toLocaleDateString("es-ES"),clave="mxp_mision_limpia_"+uid, cumplida=localStorage.getItem(clave)===fecha;
  var vueltas=Array.isArray(tanda.vueltas)?tanda.vueltas:[], racha=0, tiempos=[];
  if(new Date(Number(tanda.inicio)||Date.now()).toLocaleDateString("es-ES")!==fecha)vueltas=[];
  for(var i=vueltas.length-1;i>=0;i--){
    var v=vueltas[i],ms=Number(v&&typeof v==="object"?v.ms:v),incidente=v&&typeof v==="object"&&v.incidente;
    var tipo=typeof incidente==="string"?incidente:incidente&&(incidente.tipo||incidente.incidente||incidente.texto)||"";
    if(!(ms>0)||v&&typeof v==="object"&&(v.manual||v.invalidada)||/ca[ií]da/i.test(String(tipo)))break;
    racha++;tiempos.push(ms);
  }
  el.textContent=cumplida?"🏁 Misión técnica del día completada: 5 vueltas seguidas sin caídas notificadas.":
    "🎯 Misión técnica del día: 5 vueltas seguidas sin caídas notificadas · "+Math.min(racha,5)+"/5";
  var mensaje="";
  if(racha>=5&&!cumplida){
    localStorage.setItem(clave,fecha);
    mensaje=tonoEscuderiaP("Misión técnica cumplida: cinco vueltas seguidas sin caídas notificadas. Ritmo sólido.","Misión cumplida: cinco vueltas sin caída notificada. ¡El box celebra esa cabeza fría!");
    var logrado=resumenLimpiezaP(vueltas), variacion=Math.max.apply(null,tiempos)-Math.min.apply(null,tiempos);
    mensaje+=" Fiabilidad: "+Math.round(logrado.limpias*100/logrado.vueltas)+"% de "+logrado.vueltas+" vueltas válidas; variación de la racha "+(variacion/1000).toFixed(2)+" segundos.";
    el.textContent="🏁 "+mensaje;
  } else if((racha===3||racha===5)&&(_rachaLimpiaAvisadaP[tanda.id]||0)<racha) {
    var r=resumenLimpiezaP(vueltas), rango=Math.max.apply(null,tiempos)-Math.min.apply(null,tiempos);
    mensaje=racha+" vueltas seguidas sin caída notificada. Índice de fiabilidad: "+Math.round(r.limpias*100/r.vueltas)+"% de "+r.vueltas+" vueltas válidas; variación de la racha "+(rango/1000).toFixed(2)+" segundos.";
    el.textContent+=" · "+mensaje;
  }
  _rachaLimpiaAvisadaP[tanda.id]=racha;
  if(modoRally){el.textContent=mxTextoIncidenteRally(el.textContent);mensaje=mxTextoIncidenteRally(mensaje);}
  if(mensaje && vozP&&vozConsultaIngenieroSegura())hablarEnCola(mensaje,3,{valido:vozConsultaIngenieroSegura});
}
function mostrarInformeTecnicoSoloP(s) {
  var el=document.getElementById("informeTecnicoSoloP");if(!el)return;
  var vueltas=typeof mxRadio!=="undefined"?mxRadio.vueltasConIncidentes(s.tiempos,s.incidentesRadio,true):s.tiempos;
  var r=resumenLimpiezaP(vueltas), marcas=s.incidentesRadio||{};
  var caidas=Object.keys(marcas).filter(function(k){return /ca[ií]da/i.test(String(marcas[k]||""));}).length;
  var ble=typeof mxTelemetriaBLE!=="undefined"?mxTelemetriaBLE.resumenIncidentes(s.sessionId):null;
  var estable=_bateriasListasP?mxBaterias.masEstable(new Date(Number(s.hora_inicio||s.fecha)||Date.now()).toLocaleDateString("es-ES")):null;
  var valoracion=r.vueltas?(r.limpias===r.vueltas?tonoEscuderiaP("Tanda sólida; conserva el ritmo y la regularidad.","¡Box contento! Conserva esa cabeza fría."):tonoEscuderiaP("Prioriza el control y una trazada constante.","Menos visitas al suelo y más ritmo de box.")):"Sin vueltas válidas para valorar.";
  el.textContent="📋 Informe Técnico de Test · "+(r.vueltas?Math.round(r.limpias*100/r.vueltas)+"% sin caída notificada ("+r.limpias+"/"+r.vueltas+" vueltas válidas)":"Limpieza: sin datos")+
    " · Caídas notificadas: "+caidas+(ble?" · Incidentes BLE: "+ble.cantidad+" · Tiempo observado: "+ble.tiempoObservadoSeg.toFixed(1)+" s"+(ble.incompletos?" (incompleto)":" (estimado)")+". Las caídas manuales sin medición no tienen tiempo conocido. ":
      " · Tiempo perdido orientativo: "+(caidas*6)+" s (estimación, no medición). ")+
    (estable?"LiPo más estable por tiempos: "+estable.pack.nombre+" (variación "+(estable.resumen.rango/1000).toFixed(2)+" s, "+estable.resumen.vueltas+" vueltas).":"LiPo más estable: datos insuficientes (mínimo dos vueltas).")+" "+valoracion;
  el.hidden=false;
}
function marcarBoxesLipoP(ctx) {
  actualizarLipoP();
  _lipoBoxesP={id:ctx.id,paso:ctx.piloto?(ctx.solo?Number(ctx.piloto.ultimoPaso)||0:Number(ctx.piloto.tsUltimoPaso)||0):0,
    vueltas:ctx.piloto?Number(ctx.piloto.vueltas)||0:0};
  actualizarLipoP();
}
function reiniciarLipoP(sinAviso) {
  actualizarLipoP();
  var anterior=_lipoP, marcaAnterior=_lipoMarcaP;
  _lipoP={ms:0,vueltas:0,avisada:false};
  _lipoMarcaP=performance.now();
  if (!guardarLipoP()) { _lipoP=anterior;_lipoMarcaP=marcaAnterior;actualizarLipoP();return false; }
  avisoLipoP=false;
  document.getElementById("estadoLipoP").textContent="Batería reiniciada a cero.";
  actualizarLipoP();
  var mensaje="Batería reiniciada a cero, "+getTratoPiloto()+", listo para salir con pack nuevo.";
  if (!sinAviso && typeof radioResponderP==="function") radioResponderP(mensaje,1);
  else if (!sinAviso && vozP) hablarEnCola(mensaje,1);
  return true;
}
function confirmarReinicioLipoP() {
  if(!confirm("¿Has cargado o montado una batería nueva? Se pondrá a cero el contador del pack montado.")) {
    document.getElementById("estadoLipoP").textContent="Reinicio cancelado; se conserva el contador.";
    return false;
  }
  return reiniciarLipoP();
}
function pedirConfirmacionLipoSalidaP(continuar) {
  if(esNitroP())return false;
  actualizarLipoP();
  if (_lipoP.ms < 1000) return false;
  var modal=document.getElementById("modalConfirmarLipoP"), texto=document.getElementById("textoConfirmarLipoP");
  if (!modal || !texto) {
    console.error("No está disponible el diálogo de confirmación LiPo.");
    var estado=document.getElementById("estadoLipoP");
    if(estado)estado.textContent="No se pudo abrir la confirmación de batería; no se inició la salida.";
    return true;
  }
  _lipoConfirmacionCallbackP=continuar;
  texto.textContent="Esta batería tiene "+formatearMinutosSegundos(_lipoP.ms).replace(/\.\d{3}$/,"")+" de uso acumulado. ¿Qué quieres hacer antes de salir?";
  modal.style.display="flex";
  var boton=modal.querySelector(".lipo-confirm-new");
  if(boton)boton.focus();
  return true;
}
function resolverConfirmacionLipoP(nueva) {
  var modal=document.getElementById("modalConfirmarLipoP"), continuar=_lipoConfirmacionCallbackP;
  _lipoConfirmacionCallbackP=null;
  if(modal)modal.style.display="none";
  if(!continuar)return;
  if(nueva && typeof _bateriasListasP!=="undefined" && _bateriasListasP && !cambiarBateriaP(document.getElementById("selLipoModalP").value))return;
  if(nueva&&!reiniciarLipoP(true))return;
  continuar();
}
function registrarUsoMantenimientoP(id, vueltas) {
  if (!mxGar.registrarUsoMantenimiento) return;
  if (performance.now()<_mantenimientoReintentoP) return;
  try { mxGar.registrarUsoMantenimiento(id,vueltas); }
  catch(err) {
    _mantenimientoReintentoP=performance.now()+5000;
    console.error("No se pudo registrar el uso de mantenimiento:",err);
    document.getElementById("estadoLipoP").textContent="No se pudo guardar el uso de mantenimiento: "+err.message;
  }
}
function registrarCaidasMantenimientoP(id, caidas) {
  if(!mxGar.registrarCaidasMantenimiento)return;
  if(performance.now()<_mantenimientoReintentoP)return;
  try {mxGar.registrarCaidasMantenimiento(id,caidas);}
  catch(err){_mantenimientoReintentoP=performance.now()+5000;console.error("No se pudieron registrar las caídas de mantenimiento:",err);document.getElementById("estadoLipoP").textContent="No se pudieron guardar las caídas de mantenimiento: "+err.message;}
}
var ultimoUsoNombreMs = 0;
function puedeUsarTratoPiloto() {
  return Date.now() - ultimoUsoNombreMs > 45000;
}
window.mxRegistrarTratoPiloto = function(texto) {
  var nombre=getTratoPiloto().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if(new RegExp("(^|[\\s,¡¿])"+nombre+"(?=$|[\\s,.:;!?¡¿])","i").test(texto)) ultimoUsoNombreMs=Date.now();
};
window.mxPrepararVozPiloto = function(texto, modo) {
  var nombre = typeof getTratoPiloto === "function" ? getTratoPiloto() : (String(miNom || "Piloto").trim() || "Piloto");
  var t = String(texto).trim();
  var oficial = String(miNom || "Piloto").trim();
  if (oficial && t.slice(0, oficial.length).toLocaleLowerCase("es") === oficial.toLocaleLowerCase("es") &&
      (t.length === oficial.length || /^[\s,.:;!?¡¿]/.test(t.slice(oficial.length)))) t = nombre + t.slice(oficial.length);
  var seguro = nombre.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  var presente=new RegExp("(^|[\\s,¡¿])" + seguro + "(?=$|[\\s,.:;!?¡¿])", "i");
  if(modo==="siempre" || (modo!=="nunca" && puedeUsarTratoPiloto())) return presente.test(t) ? t : nombre + ", " + t;
  return t.replace(new RegExp("^"+seguro+"\\s*[,.:;!?¡¿]+\\s*","i"),"")
    .replace(new RegExp(",\\s*"+seguro+"\\s*,","gi"),",")
    .replace(new RegExp(",\\s*"+seguro+"(?=[.!?;]|$)","gi"),"").trim();
};

function guardarApodoIngenieroP() {
  var input = document.getElementById("apodoIngenieroP"), estado = document.getElementById("estadoVozIngenieroP");
  try { localStorage.setItem("apodoIngeniero", input.value.trim()); estado.textContent = "Trato guardado en este dispositivo."; }
  catch (err) { estado.textContent = "No se pudo guardar el trato en este dispositivo."; console.error("No se pudo guardar el trato:", err); }
}
function vocesIngenieroP() {
  return "speechSynthesis" in window ? speechSynthesis.getVoices().filter(function(v){ return /^es/i.test(v.lang || ""); }) : [];
}
var perfilesVozIngenieroP = {
  perfil_veterano:{texto:"🎙️ Ingeniero Veterano (Voz Grave / Seria)",pitch:0.84,rate:0.98},
  perfil_natural:{texto:"📻 Ingeniero Estándar (Equilibrado)",pitch:1,rate:1.14},
  perfil_agil:{texto:"⚡ Ingeniero Joven (Dinámico / Rápido)",pitch:1.14,rate:1.08},
  perfil_femenina:{texto:"🎧 Ingeniera de Pista (Voz Clara / Femenina)",pitch:1,rate:1.03}
};
var estilosRadioIngenieroP = {
  jefa:{texto:"🎙️ Ingeniera de Pista (Equilibrada)",rate:1.22,pitch:1},
  supercross:{texto:"🏁 Comentarista Supercross (Enérgica)",rate:1.18,pitch:1.22},
  mecanico:{texto:"🔧 Mecánico Veterano (Pausado / Grave)",rate:0.90,pitch:0.78},
  androide:{texto:"🤖 IA Futurista / Androide",rate:1.08,pitch:0.65},
  spotter:{texto:"⚡ Spotter Dinámico",rate:1.28,pitch:1.10}
};
function clavesVocesIngenieroP(voces) {
  var contadas={};
  return voces.map(function(v) {
    var base=JSON.stringify([v.voiceURI || "",v.name || "",v.lang || ""]);
    var indice=contadas[base] || 0; contadas[base]=indice+1;
    return "sistema:" + encodeURIComponent(JSON.stringify([base,indice]));
  });
}
function estiloGuardadoIngenieroP() {
  var estilo=localStorage.getItem("estiloIngeniero"), anterior=localStorage.getItem("vozIngeniero");
  return estilo || (anterior ? "anterior:" + (perfilesVozIngenieroP[anterior] ? anterior : "voz") : "jefa");
}
function estiloPersonalizadoIngenieroP() {
  return estiloGuardadoIngenieroP().indexOf("anterior:")!==0;
}
function vozIngenieroSeleccionadaP(elegida, estiloElegido) {
  elegida = typeof elegida === "string" ? elegida : localStorage.getItem("vozIngeniero") || "auto";
  var voces=vocesIngenieroP(), claves=clavesVocesIngenieroP(voces);
  var indice=claves.indexOf(elegida);
  var voz=indice>=0?voces[indice]:voces.find(function(v){return v.voiceURI===elegida;});
  var mejor=(typeof mxIngeniero!=="undefined" && mxIngeniero.elegirVoz(voces)) || voces.find(function(v){return v.default;}) || voces.find(function(v){return v.localService;}) || voces[0] || null;
  var femenina=null;
  if(elegida==="perfil_femenina"){
    femenina=voces.find(function(v){return /m[oó]nica|paulina|female|mujer|femenin/i.test(v.name);}) ||
      voces.find(function(v){return /google.*espa[nñ]ol/i.test(v.name);});
    voz=femenina || mejor;
  }
  var estilo=typeof estiloElegido==="string" ? estiloElegido : estiloGuardadoIngenieroP();
  var perfil=estilosRadioIngenieroP[estilo];
  if(!perfil && estilo.indexOf("anterior:")===0) {
    var anterior=estilo.slice(9);
    perfil=perfilesVozIngenieroP[anterior] || {rate:1.03,pitch:1};
    if(anterior==="perfil_femenina" && elegida==="perfil_femenina" && !femenina)perfil={rate:perfil.rate,pitch:1.22};
  }
  perfil=perfil || estilosRadioIngenieroP.jefa;
  return {voice:elegida==="auto" ? mejor : voz||mejor,rate:perfil.rate,pitch:perfil.pitch};
}
var vozIngenieroBorradorP = null;
var _recargaVocesTimerP = null;
function normalizarAliasIngenieroP(texto) {
  return String(texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .replace(/[¡!¿?;:]/g," ").replace(/\s+/g," ").replace(/^[\s,.]+|[\s,.]+$/g,"");
}
function cargarAliasIngenieroP() {
  try {
    if(localStorage.getItem("aliasFonéticosIngenieroNombre")!==normalizarAliasIngenieroP(nombreIngenieroP))return [];
    var valor=JSON.parse(localStorage.getItem("aliasFonéticosIngeniero") || "[]");
    if(!Array.isArray(valor) || valor.some(function(a){return typeof a!=="string";}))throw new Error("Formato de alias inválido");
    return valor;
  } catch(err) {
    console.error("No se pudieron leer los alias del ingeniero:",err);
    document.getElementById("estadoNombreIngenieroP").textContent="No se pudieron leer los nombres entrenados.";
    return [];
  }
}
var _entrenamientoIngenieroP = null;
function detenerEntrenamientoIngenieroP() {
  var sesion=_entrenamientoIngenieroP;
  if(!sesion)return;
  sesion.cancelada=true;
  if(sesion.timer)clearTimeout(sesion.timer);
  if(sesion.rec) {
    try { sesion.rec.abort(); }
    catch(err) { console.error("No se pudo detener el entrenamiento:",err); sesion.finalizar(); }
  }
}
function entrenarNombreIngenieroP() {
  if(typeof mxJefa!=="undefined" && mxJefa.ocupandoMicro()){document.getElementById("estadoNombreIngenieroP").textContent="Espera a que termine la consulta de la Jefa.";return;}
  if(_entrenamientoIngenieroP)return;
  var estado=document.getElementById("estadoNombreIngenieroP"), boton=document.getElementById("btnEntrenarIngenieroP");
  var SR=window.SpeechRecognition || window.webkitSpeechRecognition;
  if(!SR){estado.textContent="Este navegador no admite reconocimiento de voz.";return;}
  var sesion={rec:null,timer:null,cancelada:false,terminada:false};
  _entrenamientoIngenieroP=sesion;boton.disabled=true;estado.textContent="Preparando el micrófono...";
  sesion.finalizar=function(){
    if(sesion.terminada)return;
    sesion.terminada=true;
    if(sesion.timer)clearTimeout(sesion.timer);
    if(sesion.quitarCaptura)sesion.quitarCaptura();
    if(_entrenamientoIngenieroP===sesion)_entrenamientoIngenieroP=null;
    boton.disabled=false;
    if(typeof window.mxRadioTallerCambio==="function")window.mxRadioTallerCambio(false);
  };
  Promise.resolve().then(function(){
    return typeof window.mxRadioTallerCambio==="function" ? window.mxRadioTallerCambio(true) : undefined;
  }).then(function(){
    if(sesion.cancelada){sesion.finalizar();return;}
    if(_mxSpeechActive){estado.textContent="Espera a que termine el aviso de voz y vuelve a intentarlo.";sesion.finalizar();return;}
    var rec=new SR();sesion.rec=rec;
    rec.lang="es-ES";rec.continuous=false;rec.interimResults=false;rec.maxAlternatives=10;
    rec.onresult=function(ev){
      if(sesion.cancelada || sesion.terminada)return;
      var resultado=ev.results && ev.results[0], principal=resultado && resultado[0] && String(resultado[0].transcript || "").trim().replace(/^[¡!¿?;:.,\s]+|[¡!¿?;:.,\s]+$/g,"");
      if(!principal || principal.length>30 || !/^[a-zA-ZÁÉÍÓÚÜÑáéíóúüñ0-9 ]+$/.test(principal) || /^(director|pilotos|pique)(?:\s|$)|^boxes\s/i.test(principal)){
        estado.textContent="No se reconoció un nombre válido. Inténtalo de nuevo.";return;
      }
      var alias=[];
      for(var i=0;i<resultado.length;i++){
        var variante=normalizarAliasIngenieroP(resultado[i] && resultado[i].transcript);
        if(variante && alias.indexOf(variante)<0)alias.push(variante);
      }
      try {
        localStorage.setItem("aliasFonéticosIngenieroNombre","");
        localStorage.setItem("aliasFonéticosIngeniero",JSON.stringify(alias));
        localStorage.setItem("aliasFonéticosIngenieroNombre",normalizarAliasIngenieroP(principal));
        document.getElementById("nombreIngenieroP").value=principal;
        estado.textContent="Nombre entrenado. Guarda los cambios para activarlo.";
      } catch(err) {
        console.error("No se pudo guardar el entrenamiento:",err);
        estado.textContent="No se pudo guardar el entrenamiento en este dispositivo.";
      }
    };
    rec.onerror=function(ev){
      var motivo=ev.error==="not-allowed" || ev.error==="service-not-allowed" ? "permiso de micrófono denegado" : (ev.error || "error de micrófono");
      if(!sesion.cancelada)estado.textContent="No se pudo entrenar el nombre: "+motivo+".";
    };
    rec.onend=function(){
      if(!sesion.cancelada && estado.textContent.indexOf("Di ahora")===0)estado.textContent="No se detectó ningún nombre. Inténtalo de nuevo.";
      sesion.finalizar();
    };
    estado.textContent="Di ahora el nombre de tu Ingeniero (ej. Yiyi, Jarvis...)";
    sesion.quitarCaptura=mxRegistrarCapturaVoz(rec,function(){
      sesion.cancelada=true;
      estado.textContent="Entrenamiento interrumpido por un aviso de voz. Vuelve a intentarlo.";
    });
    rec.start();
    if(!sesion.terminada)sesion.timer=setTimeout(function(){
      if(sesion.rec && !sesion.terminada)try{sesion.rec.stop();}catch(err){console.error("No se pudo finalizar el entrenamiento:",err);estado.textContent="No se pudo finalizar el reconocimiento.";sesion.finalizar();}
    },3000);
  }).catch(function(err){
    console.error("No se pudo iniciar el entrenamiento:",err);
    if(!sesion.cancelada)estado.textContent="No se pudo iniciar el entrenamiento: "+err.message;
    sesion.finalizar();
  });
}
function pintarVocesIngenieroP() {
  var sel = document.getElementById("vozIngenieroP"), estado = document.getElementById("estadoVozIngenieroP");
  if (!sel) return;
  var guardada = vozIngenieroBorradorP || localStorage.getItem("vozIngeniero") || "auto", voces = vocesIngenieroP();
  var claves=clavesVocesIngenieroP(voces);
  sel.textContent = "";
  function opcion(valor,texto){var o=document.createElement("option");o.value=valor;o.textContent=texto;sel.appendChild(o);}
  opcion("auto","Voz automática del sistema");
  if(perfilesVozIngenieroP[guardada])opcion(guardada,"Selección anterior: "+perfilesVozIngenieroP[guardada].texto);
  voces.forEach(function(v,i){opcion(claves[i],"Voz Sistema "+(i+1)+" ("+v.lang+")"+(v.name?" · "+v.name:""));});
  var indice=claves.indexOf(guardada);
  if(indice<0)indice=voces.findIndex(function(v){return v.voiceURI===guardada;});
  var disponible=guardada==="auto" || !!perfilesVozIngenieroP[guardada] || indice>=0;
  if(!disponible)opcion(guardada,"Voz guardada no disponible");
  sel.value = indice>=0 ? claves[indice] : guardada;
  estado.textContent = !("speechSynthesis" in window) ? "La voz no está disponible en este navegador." :
    !disponible ? "La voz elegida no está disponible; se conserva y se usará otra voz hasta que vuelva." :
    !voces.length ? "No hay voces en español disponibles todavía." : "";
}
function pintarEstilosIngenieroP() {
  var sel=document.getElementById("estiloIngenieroP");
  if(!sel)return;
  var elegido=estiloGuardadoIngenieroP();
  sel.textContent="";
  if(elegido.indexOf("anterior:")===0) {
    var anterior=document.createElement("option");
    anterior.value=elegido;anterior.textContent="Estilo anterior (conservado)";
    sel.appendChild(anterior);
  }
  Object.keys(estilosRadioIngenieroP).forEach(function(id){
    var o=document.createElement("option");o.value=id;o.textContent=estilosRadioIngenieroP[id].texto;sel.appendChild(o);
  });
  sel.value=estilosRadioIngenieroP[elegido] || elegido.indexOf("anterior:")===0 ? elegido : "jefa";
}
function guardarVozIngenieroP() {
  var estado = document.getElementById("estadoVozIngenieroP");
  try { localStorage.setItem("vozIngeniero", document.getElementById("vozIngenieroP").value); estado.textContent = "Voz guardada en este dispositivo."; }
  catch (err) { estado.textContent = "No se pudo guardar la voz."; console.error("No se pudo guardar la voz:", err); }
}
function probarRadioP() {
  if (!("speechSynthesis" in window)) { document.getElementById("estadoVozIngenieroP").textContent = "La voz no está disponible en este navegador."; return; }
  var nombre=document.getElementById("nombreIngenieroP").value.trim() || "Boxes";
  var trato=document.getElementById("apodoIngenieroP").value.trim() || String(miNom || "Piloto").trim() || "Piloto";
  try {
    desbloquearAudioP(false);
    var seleccion=vozIngenieroSeleccionadaP(document.getElementById("vozIngenieroP").value,document.getElementById("estiloIngenieroP").value);
    hablarEnCola("Hola " + trato + ", soy " + nombre + ", tu ingeniero de pista. Radio comprobada y lista para salir a rodar.",1,{
      trato:"nunca",voice:seleccion.voice,pitch:seleccion.pitch,rate:seleccion.rate,repetible:true,inmediato:true,vozIngeniero:true,
      onerror:function(error){mxAvisarErrorVoz(mxMensajeErrorVoz(error),document.getElementById("estadoVozIngenieroP"));}
    });
  } catch(err) {
    mxAvisarErrorVoz(mxMensajeErrorVoz(err),document.getElementById("estadoVozIngenieroP"));
    console.error("No se pudo probar la voz del ingeniero:",err);
  }
}

function pintarNombreIngenieroP() {
  var input = document.getElementById("nombreIngenieroP"), titulo = document.getElementById("ingenieroTitulo");
  if (input) input.value = nombreIngenieroP;
  if (titulo) titulo.textContent = "🎙️ " + nombreIngenieroP;
  document.querySelectorAll(".ingeniero-nombre").forEach(function(b){ b.textContent = "🎙️ Hablar con " + nombreIngenieroP; });
  var consulta=document.getElementById("btnConsultarIngenieroP");
  if(consulta)consulta.setAttribute("aria-label","Consultar a "+nombreIngenieroP);
  var subtitulo=nombreIngenieroP, apodo=String(localStorage.getItem("apodoIngeniero") || "").trim();
  if(apodo)subtitulo+=" · "+apodo;
  document.querySelectorAll(".config-ingeniero-subtitulo").forEach(function(el){el.textContent=subtitulo;});
  pintarIngeniero();
}
function cargarConfigIngenieroP() {
  nombreIngenieroP=localStorage.getItem("nombreIngeniero") || localStorage.getItem("mxp_nombre_ingeniero_" + uid) || "Boxes";
  pintarNombreIngenieroP();
  document.getElementById("apodoIngenieroP").value=localStorage.getItem("apodoIngeniero") || "";
  vozIngenieroBorradorP=null;
  document.getElementById("estadoNombreIngenieroP").textContent="";
  pintarVocesIngenieroP();
  pintarEstilosIngenieroP();
}
function abrirConfigIngenieroP() {
  var modal=document.getElementById("modalConfigIngenieroP");
  _configIngenieroFocoP=document.activeElement;
  cargarConfigIngenieroP();
  modal.style.display="flex";
  document.getElementById("nombreIngenieroP").focus();
  if(_recargaVocesTimerP!==null)clearTimeout(_recargaVocesTimerP);
  _recargaVocesTimerP=setTimeout(function(){_recargaVocesTimerP=null;pintarVocesIngenieroP();},250);
}
var _configIngenieroFocoP = null;
function cerrarConfigIngenieroP() {
  if(_recargaVocesTimerP!==null){clearTimeout(_recargaVocesTimerP);_recargaVocesTimerP=null;}
  detenerEntrenamientoIngenieroP();
  if(typeof mxAtajosP!=="undefined")mxAtajosP.detenerCaptura();
  document.getElementById("modalConfigIngenieroP").style.display="none";
  if(_configIngenieroFocoP && typeof _configIngenieroFocoP.focus==="function")_configIngenieroFocoP.focus();
  _configIngenieroFocoP=null;
}
var _comandosIngenieroFocoP = null;
function abrirComandosIngenieroP() {
  _comandosIngenieroFocoP=document.activeElement;
  document.getElementById("modalComandosIngenieroP").style.display="flex";
  document.getElementById("btnCerrarComandosP").focus();
}
function cerrarComandosIngenieroP() {
  document.getElementById("modalComandosIngenieroP").style.display="none";
  if(_comandosIngenieroFocoP && typeof _comandosIngenieroFocoP.focus==="function")_comandosIngenieroFocoP.focus();
  _comandosIngenieroFocoP=null;
}
function teclasComandosIngenieroP(ev) {
  if(ev.key==="Escape"){ev.preventDefault();cerrarComandosIngenieroP();return;}
  if(ev.key!=="Tab")return;
  var cerrar=document.getElementById("btnCerrarComandosP"), contenido=document.getElementById("contenidoComandosP");
  if(ev.shiftKey && document.activeElement===cerrar){ev.preventDefault();contenido.focus();}
  else if(!ev.shiftKey && document.activeElement===contenido){ev.preventDefault();cerrar.focus();}
}
function guardarNombreIngenieroP() {
  var input = document.getElementById("nombreIngenieroP"), estado = document.getElementById("estadoNombreIngenieroP");
  var nombre = input.value.trim().replace(/\s+/g, " ");
  if (!nombre || nombre.length > 30 || !/^[a-zA-ZÁÉÍÓÚÜÑáéíóúüñ0-9 ]+$/.test(nombre)) {
    estado.textContent = "Usa de 1 a 30 letras o números para el nombre.";
    return;
  }
  if (/^(director|pilotos|pique)(?:\s|$)/i.test(nombre) || /^boxes\s/i.test(nombre)) {
    estado.textContent = "Director, Pilotos y Pique están reservados; Boxes solo puede usarse como nombre completo.";
    return;
  }
  try {
    localStorage.setItem("nombreIngeniero", nombre);
    localStorage.setItem("mxp_nombre_ingeniero_" + uid, nombre);
    localStorage.setItem("apodoIngeniero", document.getElementById("apodoIngenieroP").value.trim());
    localStorage.setItem("vozIngeniero", document.getElementById("vozIngenieroP").value);
    localStorage.setItem("estiloIngeniero", document.getElementById("estiloIngenieroP").value);
  } catch (err) {
    estado.textContent = "No se pudo guardar toda la configuración. Comprueba el almacenamiento y vuelve a intentarlo.";
    console.error("No se pudo guardar la configuración del ingeniero:", err); return;
  }
  nombreIngenieroP = nombre;
  vozIngenieroBorradorP=null;
  estado.textContent = "";
  pintarNombreIngenieroP();
  cerrarConfigIngenieroP();
}

function prepararConfigIngenieroP() {
  var panel=document.getElementById("configIngenieroP"), resumen=panel.querySelector("summary");
  var botonShowroom=document.createElement("button");
  botonShowroom.type="button";botonShowroom.textContent="⚙️ Ajustes de voz";
  botonShowroom.addEventListener("click",abrirConfigIngenieroP);
  panel.parentNode.insertBefore(botonShowroom,panel);
  var subtitulo=document.createElement("span");
  subtitulo.className="config-ingeniero-subtitulo";subtitulo.style.cssText="display:block;font-size:10px;font-weight:normal;margin-top:3px";
  botonShowroom.appendChild(subtitulo);
  document.querySelectorAll('[onclick="abrirConfigIngenieroP()"]').forEach(function(b){
    var detalle=document.createElement("span");
    detalle.className="config-ingeniero-subtitulo";detalle.style.cssText="display:block;font-size:10px;font-weight:normal;margin-top:3px";b.appendChild(detalle);
  });
  document.getElementById("apodoIngenieroP").removeAttribute("onchange");
  var voz=document.getElementById("vozIngenieroP");
  voz.removeAttribute("onchange");
  voz.addEventListener("change",function(){vozIngenieroBorradorP=voz.value;pintarVocesIngenieroP();});
  var guardar=panel.querySelector('[onclick="guardarNombreIngenieroP()"]');
  guardar.textContent="💾 Guardar Cambios";

  var modal=document.createElement("div");
  modal.id="modalConfigIngenieroP";
  modal.style.cssText="display:none;position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.8);align-items:center;justify-content:center;padding:12px";
  modal.setAttribute("role","dialog");modal.setAttribute("aria-modal","true");modal.setAttribute("aria-labelledby","tituloConfigIngenieroP");
  panel.removeAttribute("ontoggle");panel.open=true;
  panel.style.cssText="width:100%;max-width:480px;max-height:90vh;overflow:auto;box-sizing:border-box;margin:0;padding:16px;background:#1a1a1a;color:#fff";
  resumen.style.display="none";
  var cabecera=document.createElement("div");
  cabecera.style.cssText="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px";
  var titulo=document.createElement("h2");titulo.id="tituloConfigIngenieroP";titulo.textContent="⚙️ Ajustes de voz";titulo.style.cssText="margin:0;font-size:17px";
  var cerrar=document.createElement("button");cerrar.type="button";cerrar.textContent="✕";cerrar.setAttribute("aria-label","Cerrar configuración");
  cerrar.style.cssText="width:auto;margin:0;padding:8px 12px";cerrar.addEventListener("click",cerrarConfigIngenieroP);
  cabecera.appendChild(titulo);cabecera.appendChild(cerrar);panel.insertBefore(cabecera,resumen.nextSibling);
  panel.querySelector('label[for="nombreIngenieroP"]').textContent="Nombre de tu Ingeniero";
  var nombreInput=document.getElementById("nombreIngenieroP"), entrenar=document.createElement("button");
  entrenar.id="btnEntrenarIngenieroP";entrenar.type="button";entrenar.textContent="🎤 Grabar mi nombre con voz";
  entrenar.style.cssText="width:auto;max-width:100%;margin:4px 0 8px;padding:7px 10px;font-size:11px";
  entrenar.addEventListener("click",entrenarNombreIngenieroP);
  nombreInput.parentNode.insertBefore(entrenar,nombreInput.nextSibling);
  panel.querySelector('label[for="apodoIngenieroP"]').textContent="¿Cómo quieres que te llame? (Apodo)";
  panel.querySelector('label[for="vozIngenieroP"]').textContent="Voz del sistema";
  modal.appendChild(panel);document.body.appendChild(modal);
  modal.addEventListener("click",function(ev){if(ev.target===modal)cerrarConfigIngenieroP();});
  modal.addEventListener("keydown",function(ev){
    if(ev.key==="Escape"){ev.preventDefault();cerrarConfigIngenieroP();return;}
    if(ev.key!=="Tab")return;
    var controles=panel.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled])');
    if(!controles.length)return;
    if(ev.shiftKey && document.activeElement===controles[0]){ev.preventDefault();controles[controles.length-1].focus();}
    else if(!ev.shiftKey && document.activeElement===controles[controles.length-1]){ev.preventDefault();controles[0].focus();}
  });

  var sala=document.getElementById("sec_sala"), ingeniero=document.getElementById("btnIngenieroP");
  var micro=document.getElementById("btnMicroRadioP"), consulta=sala.querySelector(".ingeniero-nombre");
  var barra=document.createElement("div");
  barra.id="barraRadioIngenieroP";barra.setAttribute("role","group");barra.setAttribute("aria-label","Radio del Ingeniero");
  barra.className="ingeniero-tarjeta ingeniero-radio";
  var tituloRadio=document.createElement("h3");tituloRadio.textContent="🎧 INGENIERO DE PISTA";barra.appendChild(tituloRadio);
  var panelIngeniero=document.getElementById("sec_ingeniero");
  panelIngeniero.insertBefore(barra,panelIngeniero.firstChild);
  document.getElementById("panelConversacionIngenieroP").appendChild(document.getElementById("notaRadioP"));
  consulta.id="btnConsultarIngenieroP";
  [ingeniero,micro,consulta].forEach(function(b){
    barra.appendChild(b);
  });
  barra.appendChild(document.getElementById("btnUnlockAudioP"));
}
function abrirPanelIngenieroP(panel) {
  var paneles={ingeniero:["btnPanelIngenieroP","panelConversacionIngenieroP"],
    jefa:["btnPanelJefaP","panelConversacionJefaP"],ajustes:["btnPanelAjustesP","panelAjustesIngenieroP"]};
  var abrir=document.getElementById(paneles[panel][1]).hidden;
  Object.keys(paneles).forEach(function(clave){
    var activo=clave===panel && abrir;
    document.getElementById(paneles[clave][1]).hidden=!activo;
    document.getElementById(paneles[clave][0]).setAttribute("aria-expanded",String(activo));
  });
}
document.addEventListener("visibilitychange",function(){if(document.visibilityState!=="visible")detenerEntrenamientoIngenieroP();});
window.addEventListener("pagehide",detenerEntrenamientoIngenieroP);

function pintarIngeniero() {
  var b=document.getElementById("btnIngenieroP");
  if(b){b.textContent="🎙️ "+nombreIngenieroP+": "+(ingenieroOn?"ON":"OFF");b.setAttribute("aria-pressed",String(ingenieroOn));}
  var guia=document.getElementById("nombreIngenieroGuiaP");if(guia)guia.textContent=nombreIngenieroP;
}
function toggleIngenieroP() {
  desbloquearAudioP(false);
  ingenieroOn=!ingenieroOn;
  localStorage.setItem("mxp_ingeniero",ingenieroOn?"on":"off");
  if(!ingenieroOn)mxCancelarIngeniero();
  pintarIngeniero();
}
function hablarVueltaP(texto, lap, record) {
  if(vozP)hablarEnCola(record && typeof radioObjetivoTextoP==="function" ? radioObjetivoTextoP(texto,lap) : texto,2,{trato:record?"auto":"nunca"});
}
var _pitBoardTimerP=null, _pitBoardSesionP="", _pitBoardVueltasP=0;
function mostrarPitBoardP(record, vueltas) {
  var board=document.getElementById("pitBoardP");
  if(!board)return;
  var texto="VUELTA "+vueltas;
  if(!esNitroP() && _lipoP.ms>=600000)texto="⚠️ BOX: REVISAR LIPO (USO)";
  else if(record)texto="🏁 RÉCORD DE TANDA";
  else if(typeof radioContextoP==="function" && typeof radioClasificacionP==="function") {
    var ctx=radioContextoP(), clas=radioClasificacionP(ctx), yo=clas.lista[clas.indice], primero=clas.lista[0];
    var gap=radioDiferenciaP(yo,primero);
    if(clas.indice===0)texto="P1";
    else if(gap!==null)texto="+"+(gap/1000).toFixed(2)+"s P1";
  }
  board.textContent=texto;board.hidden=false;
  if(_pitBoardTimerP)clearTimeout(_pitBoardTimerP);
  _pitBoardTimerP=setTimeout(function(){board.hidden=true;},3500);
}
function actualizarPitBoardP(id,piloto,activo) {
  var vueltas=Number(piloto&&piloto.vueltas)||0;
  if(!id || id!==_pitBoardSesionP){_pitBoardSesionP=id;_pitBoardVueltasP=vueltas;return;}
  if(activo && vueltas>_pitBoardVueltasP && piloto && Number(piloto.ultimaMs)>0) {
    var tiempos=piloto.tiempos||[], ultima=tiempos[tiempos.length-1];
    if(ahoraSrv()-Number(piloto.tsUltimoPaso)>=0 && ahoraSrv()-Number(piloto.tsUltimoPaso)<10000)
      mostrarPitBoardP(!(ultima&&ultima.manual)&&esRecordTandaP(tiempos,piloto.ultimaMs),vueltas);
  }
  _pitBoardVueltasP=vueltas;
}
function esRecordTandaP(tiempos, lap) {
  var ultima=Array.isArray(tiempos) && tiempos.length ? tiempos[tiempos.length-1] : null;
  if(ultima && typeof ultima==="object" && (ultima.manual || ultima.invalidada || ultima.incidente))return false;
  var anteriores=(Array.isArray(tiempos)?tiempos:[]).slice(0,-1).map(function(v){
    return v && typeof v==="object" ? (v.manual || v.invalidada || v.incidente ? NaN : Number(v.ms)) : Number(v);
  }).filter(function(v){return Number.isFinite(v) && v>0;});
  return anteriores.length>0 && Number(lap)>0 && Number(lap)<Math.min.apply(null,anteriores);
}
function cantarVueltaAmistosa(s, piloto, salaId) {
  var sesion = salaId + ":" + (s.heatId || s.tsInicio || "");
  var vueltas = Number(piloto && piloto.vueltas) || 0, paso = Number(piloto && piloto.tsUltimoPaso) || 0;
  if (_vozAmistosaSesion !== sesion) {
    _vozAmistosaSesion = sesion; _vozAmistosaVueltas = vueltas; _vozAmistosaPaso = paso;
  } else if (piloto && paso !== _vozAmistosaPaso && vueltas > _vozAmistosaVueltas) {
    _vozAmistosaVueltas = vueltas; _vozAmistosaPaso = paso;
    if (s.estado === "EN_CURSO" && ahoraSrv() >= paso && ahoraSrv() - paso < 10000 && Number(piloto.ultimaMs) > 0) {
      var tiempos = Array.isArray(piloto.tiempos) ? piloto.tiempos : [], ultima = tiempos[tiempos.length - 1] || {};
      hablarVueltaP("Vuelta " + vueltas + ", " + fmtVoz(piloto.ultimaMs) + (ultima.manual ? ", tiempo manual aproximado" : ""),piloto.ultimaMs,!ultima.manual && esRecordTandaP(tiempos,piloto.ultimaMs));
    }
  }
}
function evaluarIngeniero(id, valores, paso, activo, reloj, esManual) {
  if(typeof window!=="undefined"&&window.mxAvisosIngenieroSilenciadosP)return;
  if(!id || !activo){ if(_ingenieroSesion){mxCancelarIngeniero();_ingenieroSesion="";_ingenieroPaso=0;} return; }
  if(_ingenieroSesion!==id){mxCancelarIngeniero();_ingenieroSesion=id;_ingenieroPaso=0;_ingenieroUltimoConsejo=-3;}
  if(!paso || paso===_ingenieroPaso)return;
  _ingenieroPaso=paso;
  mxCancelarIngeniero();
  if(typeof radioSuspenderConsejoP==="function" && radioSuspenderConsejoP(id,paso))return;
  var ultima=Array.isArray(valores)&&valores.length?valores[valores.length-1]:null;
  if(ultima && typeof ultima==="object" && ((ultima.ts && Number(ultima.ts)!==paso) || ultima.manual || ultima.invalidada || ultima.incidente))return;
  var laps=(Array.isArray(valores)?valores:[]).filter(function(v){var n=v&&typeof v==="object"?(!v.manual&&!v.invalidada&&!v.incidente?Number(v.ms):NaN):Number(v);return Number.isFinite(n)&&n>0;}).map(function(v){return typeof v==="object"?Number(v.ms):Number(v);});
  if(!ingenieroOn || esManual || !laps.length || reloj()-paso<0 || reloj()-paso>8000 || laps.length-_ingenieroUltimoConsejo<3)return;
  var consejo=mxConsejoEnPista(laps), mejorAnterior=typeof mejorPersonalAnteriorP==="function"?mejorPersonalAnteriorP(id):0;
  var oficial=typeof usarSalaAmistosa==="function" && !_soloIndividual && !usarSalaAmistosa() && (rootCache.sala||{}).modoJuego!=="ENTRENAMIENTO";
  if(mejorAnterior && laps[laps.length-1]<mejorAnterior && (laps.length===1 || laps[laps.length-1]<Math.min.apply(null,laps.slice(0,-1))))
    consejo=oficial ? "Nueva mejor vuelta personal, "+getTratoPiloto()+", "+fmtVoz(laps[laps.length-1])+". Mantén ese ritmo." :
      "¡Vueltón, "+getTratoPiloto()+", "+fmtVoz(laps[laps.length-1])+"! Estás volando, mantén ese ritmo.";
  else if(!oficial && (!consejo || /progresión/i.test(consejo)) && laps.length>=3 && laps[laps.length-3]>laps[laps.length-2] && laps[laps.length-2]>laps[laps.length-1])
    consejo="Buena progresión, estás volando. Mantén ese ritmo.";
  else if((!consejo || /constante/i.test(consejo)) && laps.length>=4 && typeof mxEstadisticasTanda==="function" && mxEstadisticasTanda(laps.slice(-4)).regularidad>95)
    consejo="Ritmo muy constante, buen trabajo.";
  if(!consejo)return;
  if(typeof _modoEscuderiaP!=="undefined" && _modoEscuderiaP==="divertido")consejo+=" Box atento, cuidamos el vehículo.";
  var media=laps.reduce(function(a,b){return a+b;},0)/laps.length||30000;
  _ingenieroUltimoConsejo=laps.length;
  if(typeof mostrarUltimaRespuestaIngenieroP==="function")mostrarUltimaRespuestaIngenieroP(consejo);
  hablarEnCola(consejo,3,{valido:function(){
    return ingenieroOn && _ingenieroSesion===id && _ingenieroPaso===paso && reloj()-paso>=0 && reloj()-paso<=media*0.6 && tandaIngenieroActiva(id,paso);
  }});
}
function mejorPersonalAnteriorP(id) {
  var mejor=0, hist=typeof mxGar!=="undefined" && mxGar._s && mxGar._s.hist || [];
  hist.forEach(function(d){
    (d.tandas||[]).forEach(function(t){
      if(t.id===id || t.circId!==circId)return;
      (d.vtas||[]).slice(Number(t.desde)||0,Number(t.hasta)||0).forEach(function(v,i){
        v=Number(v);
        if(!(t.incidentes||[])[i] && Number.isFinite(v) && v>0 && (!mejor || v<mejor))mejor=v;
      });
    });
  });
  return mejor;
}
function vueltasValidasIngeniero(valores) {
  return (Array.isArray(valores)?valores:[]).map(function(v){
    return v && typeof v==="object" ? (v.manual || v.invalidada ? NaN : Number(v.ms)) : Number(v);
  }).filter(function(v){return Number.isFinite(v) && v>0;});
}
function prepararDatosBriefingIngenieroP(id,valores,motivo,fuente,laps) {
  var tiempos=(Array.isArray(valores)?valores:[]).map(function(v){
    if(v&&typeof v==="object")return {ms:Number(v.ms)||0,ts:Number(v.ts)||0,manual:!!v.manual,invalidada:!!v.invalidada,incidente:v.incidente||null};
    return {ms:Number(v)||0,manual:false,invalidada:false,incidente:null};
  }).filter(function(v){return v.ms>0;});
  var muestra=Math.min(3,Math.max(1,Math.floor(laps.length/2)));
  var primeros=laps.slice(0,muestra),ultimos=laps.slice(-muestra);
  var mediaInicio=primeros.reduce(function(a,b){return a+b;},0)/primeros.length;
  var mediaFinal=ultimos.reduce(function(a,b){return a+b;},0)/ultimos.length;
  var caida=mediaInicio>0?Math.max(0,Math.round((mediaFinal-mediaInicio)/mediaInicio*1000)/10):0;
  var mejor=Number(fuente&&((fuente.mejorMs)||(fuente.mejor)))||Math.min.apply(null,laps);
  var incidentes=fuente&&fuente.incidentesRadio||{},caidas={};
  Object.keys(incidentes).forEach(function(k){
    var valor=incidentes[k],tipo=typeof valor==="string"?valor:valor&&(valor.tipo||valor.incidente||valor.texto)||"";
    if(/\bca[ií]da\b/i.test(String(tipo)))caidas[k]=valor;
  });
  return {id:id,motivo:motivo,vueltas:tiempos,vueltasValidas:laps,sectores:fuente&&fuente.sectores||null,
    mejorVueltaMs:mejor,caidaRitmoFinalPct:caida,caidasAnotadas:caidas,incidentesAnotados:incidentes,
    minutosLipo:Math.round((Number(_lipoP.ms)||0)/6000)/10};
}
function textoRespaldoBriefingIngenieroP(datos) {
  var vueltas=datos.vueltasValidas||[], mejor=Number(datos.mejorVueltaMs)||0;
  var texto=(datos.motivo==="detenida"?"Tanda detenida. ":"Tanda completada. ")+vueltas.length+" vueltas válidas";
  if(mejor)texto+=", mejor vuelta "+fmtVoz(mejor);
  if(Number(datos.caidaRitmoFinalPct)>0)texto+=", caída de ritmo final del "+String(datos.caidaRitmoFinalPct).replace(".",",")+" por ciento";
  var caidas=Object.keys(datos.caidasAnotadas||{}).length;
  if(caidas)texto+=", "+caidas+" caída"+(caidas===1?" anotada":"s anotadas");
  return texto+". LiPo: "+String(datos.minutosLipo).replace(".",",")+" minutos.";
}
function cerrarTandaIngeniero(id, valores, motivo, fuente, sinGemini) {
  var laps=vueltasValidasIngeniero(valores), clave=id+":"+motivo;
  if(!id)return false;
  if(laps.length>=2 && typeof mxIngeniero!=="undefined" && mxIngeniero.briefingPostManga) {
    var briefingClave=id+":briefing";
    if(_cierresIngeniero[briefingClave])return true;
    _cierresIngeniero[briefingClave]=true;
    if(motivo==="detenida")_cierresIngeniero[id+":fin"]=true;
    var datos=prepararDatosBriefingIngenieroP(id,valores,motivo,fuente,laps);
    if(sinGemini) {
      var local=textoRespaldoBriefingIngenieroP(datos);
      var destinoLocal=String(id).indexOf("individual:")===0?document.getElementById("resultadoIndividual"):document.getElementById("lblDeltaVivo");
      if(destinoLocal)destinoLocal.textContent="📴 Local · "+local;
      if(typeof radioResponderP==="function")radioResponderP(local);
      return true;
    }
    mxIngeniero.briefingPostManga(datos,textoRespaldoBriefingIngenieroP(datos),vozP,function(texto,gemini){
      var destino=String(id).indexOf("individual:")===0?document.getElementById("resultadoIndividual"):document.getElementById("lblDeltaVivo");
      if(destino)destino.textContent=(gemini?"✨ IA · ":"📴 Local · ")+texto;
    });
    return true;
  }
  if((motivo!=="detenida" && laps.length<2) || _cierresIngeniero[clave] || !vozP)return false;
  _cierresIngeniero[clave]=true;
  if(motivo==="detenida")_cierresIngeniero[id+":fin"]=true;
  hablarEnCola((motivo==="detenida"?"Tanda detenida, ":"Tanda completada, ")+getTratoPiloto()+(laps.length?", mejor vuelta en "+fmtVoz(Math.min.apply(null,laps))+".":", sin vueltas válidas."),2,{trato:motivo==="fin"||motivo==="detenida"?"siempre":"auto"});
  return false;
}
function tandaIngenieroActiva(id,paso) {
  if(_soloIndividual)return id===_soloIndividual.sessionId && _soloIndividual.fase==="en_curso" && !_soloIndividual.pausado && !_soloIndividual.vueltaInvalidada && _soloIndividual.ultimoPaso===paso && (!_soloIndividual.maxLapMs || performance.now()-paso<=_soloIndividual.maxLapMs);
  var amistosa=usarSalaAmistosa(), sala=amistosa?(amistosaCache.sala||{}):(rootCache.sala||{}), monitor=!amistosa&&sala.monitor;
  var p=monitor?(monitor.participantes||{})[uid]:((amistosa?amistosaCache.pilotos:rootCache.pilotos)||{})[uid];
  var clave=monitor?"monitor:"+monitor.id:amistosa?"amistosa:"+amistosaId+":"+(sala.heatId||sala.tsInicio):"salida:"+sala.tsInicio;
  var maximo=mxMonitor.maximoVuelta(sala);
  return id===clave && !!p && !p.detencionTs && !p.vueltaInvalidada && !p.eliminado && (monitor?monitor.estado==="ACTIVO"&&p.situacion==="ACTIVO"&&(!mxMonitor.limite(monitor)||ahoraSrv()<mxMonitor.limite(monitor)):sala.estado==="EN_CURSO") && Number(p.tsUltimoPaso)===paso && (!maximo || ahoraSrv()-paso<=maximo);
}
function vozConsultaIngenieroSegura() {
  var s, p, base, valores, ahora;
  if(pilotoEnBoxesLocalP())return true;
  if(!ingenieroEnPistaP())return true;
  if(_soloIndividual) {
    if(_soloIndividual.fase!=="en_curso")return true;
    s=_soloIndividual; base=Number(s.ultimoPaso)||0; valores=typeof mxRadio!=="undefined"?mxRadio.vueltasConIncidentes(s.tiempos,s.incidentesRadio,true):s.tiempos||[]; ahora=performance.now();
    if(s.vueltaInvalidada || (s.maxLapMs && ahora-base>s.maxLapMs))return false;
  } else {
    var amistosa=usarSalaAmistosa();
    s=amistosa?(amistosaCache.sala||{}):(rootCache.sala||{});
    var monitor=!amistosa&&s.monitor;
    if(monitor ? monitor.estado!=="ACTIVO" : s.estado!=="EN_CURSO")return true;
    p=monitor?(monitor.participantes||{})[uid]:((amistosa?amistosaCache.pilotos:rootCache.pilotos)||{})[uid];
    if(!p || p.detencionTs || p.vueltaInvalidada || p.eliminado || (monitor && p.situacion!=="ACTIVO"))return false;
    base=Number(p.tsUltimoPaso)||0;valores=typeof mxRadio!=="undefined"?mxRadio.vueltasConIncidentes(p.tiempos,p.incidentesRadio,false):p.tiempos||[];ahora=ahoraSrv();
    var max=mxMonitor.maximoVuelta(s);
    if((max && ahora-base>max) || (monitor && mxMonitor.limite(monitor) && ahora>=mxMonitor.limite(monitor)))return false;
  }
  if(!base || ahora<base)return false;
  var laps=(Array.isArray(valores)?valores:[]).map(function(v){return v&&typeof v==="object"?(v.manual||v.invalidada||v.incidente?NaN:Number(v.ms)):Number(v);}).filter(function(v){return Number.isFinite(v)&&v>0;});
  var media=laps.length?laps.reduce(function(a,b){return a+b;},0)/laps.length:30000;
  return ahora-base<=media*.6;
}
pintarIngeniero();

function motoActivaSnapshot() {
  var moto=mxGar&&mxGar._s&&mxGar._s.motos[mxGar._s.idx]||mxGar&&mxGar._s&&mxGar._s.motos[0]||{};
  return {
    modelo:moto.modelo||"",dorsal:moto.dorsal||"",disc:moto.disc||"",
    colores:Array.isArray(moto.colores)?JSON.parse(JSON.stringify(moto.colores)):[],
    setup:JSON.parse(JSON.stringify(moto.setup||{}))
  };
}
function horaLocalTanda(ts) {
  var valor=Number(ts);
  return valor>0?{hhmm:new Date(valor).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"}),timestamp:valor}:null;
}
function comparativaActualP() {
  if(_soloIndividual)return null;
  var amistosa=usarSalaAmistosa();
  return mxComparativaSala(amistosa?(amistosaCache.pilotos||{}):(rootCache.pilotos||{}),
    amistosa?(amistosaCache.sala||{}):(rootCache.sala||{}),uid);
}
function comparativaGuardadaP(id) {
  var hist=mxGar._s.hist||[];
  for(var i=hist.length-1;i>=0;i--){
    var tandas=hist[i].tandas||[];
    for(var j=tandas.length-1;j>=0;j--)if(tandas[j].id===id && tandas[j].circId===circId)return tandas[j].comparativa||null;
  }
  return null;
}
function cargarNotasVozP() {
  var datos=JSON.parse(localStorage.getItem("notasVozPiloto") || "[]");
  if(!Array.isArray(datos))throw new Error("El bloc de notas guardado tiene un formato inválido.");
  return datos;
}
function tandaParaNotaVozP() {
  var ctx=radioContextoP(), p=ctx.piloto, sala=ctx.sala || {}, monitor=sala.monitor;
  var activa=ctx.solo ? p && p.fase==="en_curso" :
    p && !p.eliminado && !p.detencionTs && (monitor ? monitor.estado==="ACTIVO" && p.situacion==="ACTIVO" : sala.estado==="EN_CURSO");
  if(!activa)return null;
  var inicio=ctx.solo ? Number(p.hora_inicio) : monitor ? Number(monitor.inicioCrono||monitor.inicio) : Number(sala.inicioCrono||sala.tsInicio);
  if(!ctx.id || !inicio)throw new Error("No se pudo identificar la tanda activa para guardar la nota.");
  return {id:ctx.id,inicio:inicio,circId:circId,circuito:circNom,
    metros:circMeta.metrosConocidos?circMeta.metros:null,moto:p.moto_snapshot || null,setup_snapshot:p.setup_snapshot || null,
    vuelta:Math.max(1,(Number(p.vueltas)||0)+1)};
}
function reconciliarNotasVozP(notas) {
  (notas || cargarNotasVozP()).forEach(function(n){
    if(n && n.uid===uid && n.tanda && n.tanda.circId===circId)mxGar.agregarNotaTanda(n.tanda,n);
  });
}
function guardarNotaVozP(texto) {
  texto=String(texto || "").trim();
  if(!texto)throw new Error("Indica el contenido de la nota.");
  var notas=cargarNotasVozP(), fecha=new Date(), tanda=tandaParaNotaVozP();
  var nota={id:uid+":"+fecha.getTime()+":"+Math.random().toString(36).slice(2),uid:uid,texto:texto,
    fecha:fecha.toLocaleDateString("es-ES"),hora:fecha.toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"}),
    vuelta:tanda?tanda.vuelta:null,tanda:tanda};
  notas.push(nota);
  try { localStorage.setItem("notasVozPiloto",JSON.stringify(notas)); }
  catch(err) { console.error("No se pudo guardar la nota:",err);throw new Error("No se pudo guardar la nota en este dispositivo."); }
  if(tanda) {
    try { mxGar.agregarNotaTanda(tanda,nota); }
    catch(err) {
      console.error("No se pudo asociar la nota a la tanda:",err);
      throw new Error("La nota se guardó en el bloc, pero no se pudo asociar al historial; se reintentará al abrir Tiempos.");
    }
  }
  return "Nota guardada.";
}
function pilotoEnBoxesLocalP() {
  if(!_lipoBoxesP)return false;
  var ctx=radioContextoP();
  return !!(ctx.piloto && ctx.id===_lipoBoxesP.id && (Number(ctx.piloto.vueltas)||0)<=_lipoBoxesP.vueltas);
}
function lecturaNotasPermitidaP() {
  return _tabAct==="garaje" || !ingenieroEnPistaP() || pilotoEnBoxesLocalP();
}
function leerNotasVozP() {
  if(!lecturaNotasPermitidaP())return "Para escuchar tus notas, entra en boxes o abre el Garaje.";
  var hoy=new Date().toLocaleDateString("es-ES"), notas=cargarNotasVozP().filter(function(n){return n && n.uid===uid && n.fecha===hoy;});
  if(!notas.length)return "No tienes notas guardadas hoy.";
  return "Notas de hoy: "+notas.map(function(n){return n.hora+(Number.isInteger(n.vuelta)?", vuelta "+n.vuelta:"")+": "+n.texto;}).join(". ");
}
function procesarNotaIngenieroP(texto) {
  var comando=mxRadio.analizar(texto,nombreIngenieroP,[]) ||
    mxRadio.analizar(nombreIngenieroP+" "+texto,nombreIngenieroP,[]);
  if(!comando)return null;
  if(comando.tipo==="guardar_nota_voz")return {texto:guardarNotaVozP(comando.texto),lectura:false};
  if(comando.tipo==="leer_notas")return {texto:leerNotasVozP(),lectura:true,valido:lecturaNotasPermitidaP()?lecturaNotasPermitidaP:null};
  if(comando.tipo==="invalido" && /^Indica el contenido de la nota/.test(comando.texto))return {texto:comando.texto,lectura:false};
  return null;
}
function sincronizarHistorialIndividual(s, fin) {
  if(!s||!s.hora_inicio||!mxGar.sincronizarTandaLocal)return false;
  try {
    mxGar.sincronizarTandaLocal({
      id:s.sessionId,inicio:s.hora_inicio,fin:Number(fin)||0,circuito:circNom,
      metros:circMeta.metrosConocidos?circMeta.metros:null,moto:s.moto_snapshot,
      setup_snapshot:s.setup_snapshot
    },typeof mxRadio!=="undefined"?mxRadio.vueltasConIncidentes(s.tiempos,s.incidentesRadio,true):s.tiempos);
    return true;
  } catch(err) {
    console.error("No se pudo guardar la tanda individual en el historial:",err);
    document.getElementById("avisoGuardadoIndividual").textContent="No se pudo actualizar el historial: "+(err.message||err);
    return false;
  }
}
function claveColaOfflineP() { return "mxp_offline_outbox_" + encodeURIComponent(circId) + "_" + encodeURIComponent(uid); }
  var _colaOfflineSyncPromiseP = null;
  function versionesIgualesColaOfflineP(a,b) {
    return a.sessionId===b.sessionId && Number(a.actualizada)===Number(b.actualizada) &&
      JSON.stringify(a.resultado)===JSON.stringify(b.resultado);
  }
  function leerColaOfflineP() {
    try {
      var valor=JSON.parse(localStorage.getItem(claveColaOfflineP())||"[]");
      if(!Array.isArray(valor) || valor.some(function(x){return !x || !x.sessionId || !x.resultado;}))
        throw new Error("La cola offline contiene datos no válidos");
      return valor;
    } catch(err) {
      console.error("No se pudo leer la cola offline:",err);
      document.getElementById("estadoModoOfflineP").textContent="No se pudo leer la cola offline; exporta los respaldos antes de continuar.";
      return null;
    }
  }
  function guardarColaOfflineP(cola) {
    try { localStorage.setItem(claveColaOfflineP(),JSON.stringify(cola)); return true; }
    catch(err) {
      console.error("No se pudo guardar la cola offline:",err);
      document.getElementById("estadoModoOfflineP").textContent="No hay espacio local para guardar la cola offline: "+err.message;
      return false;
    }
  }
  function ponerEnColaOfflineP(s, finalizada) {
    if(!s||!s.sessionId)return false;
    var cola=leerColaOfflineP();
    if(!cola)return false;
    var resultado=datosResultadoIndividual(s), existente=cola.findIndex(function(x){return x.sessionId===s.sessionId;});
    var item={sessionId:s.sessionId,finalizada:!!finalizada,resultado:resultado,actualizada:Date.now()};
    if(existente>=0)cola[existente]=item;else cola.push(item);
    var guardada=guardarColaOfflineP(cola);actualizarModoOfflineUIP();return guardada;
  }
  function sincronizarColaOfflineP() {
    if(!conexionDisponiblePiloto())return Promise.resolve(false);
    if(_colaOfflineSyncPromiseP)return _colaOfflineSyncPromiseP;
    var cola=leerColaOfflineP();
    if(!cola)return Promise.resolve(false);
    var completadas=cola.filter(function(x){return x.finalizada&&!x.procesada;});
    var cadena=Promise.resolve();
    completadas.forEach(function(item){
      cadena=cadena.then(function(){
        var url=FB+"/salidas_offline/"+encodeURIComponent(uid)+"/"+encodeURIComponent(item.sessionId)+".json";
        return fetch(url,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(item.resultado)}).then(function(r){
          if(!r.ok) {
            var error=new Error("HTTP "+r.status+" al subir la tanda offline");
            error.status=r.status;
            throw error;
          }
          var actual=leerColaOfflineP();
          if(!actual)throw new Error("No se pudo leer la cola offline para confirmar la sincronización");
          actual=actual.filter(function(x){return !versionesIgualesColaOfflineP(x,item);});
          if(!guardarColaOfflineP(actual))throw new Error("No se pudo confirmar la sincronización en el almacenamiento local");
        }).catch(function(err){
          if(err.status!==401&&err.status!==403)throw err;
          var actual=leerColaOfflineP();
          if(!actual)throw new Error("No se pudo leer la cola offline para registrar el error de permisos");
          actual=actual.map(function(x){
            return versionesIgualesColaOfflineP(x,item)?Object.assign({},x,{procesada:true,errorSincronizacion:"HTTP "+err.status,procesadaTs:Date.now()}):x;
          });
          if(!guardarColaOfflineP(actual))throw new Error("HTTP "+err.status+" y no se pudo marcar la tanda como procesada en el almacenamiento local");
        });
      });
    });
    _colaOfflineSyncPromiseP=cadena.then(function(){
      var guardadas=leerColaOfflineP();
      if(!guardadas)throw new Error("No se pudo leer la cola offline");
      var pendientes=guardadas.filter(function(x){return !x.procesada;}).length;
      var requierenRevision=guardadas.filter(function(x){return x.procesada&&x.errorSincronizacion;}).length;
      document.getElementById("estadoModoOfflineP").textContent=pendientes?"Hay "+pendientes+" tanda(s) pendientes de sincronización.":
        (requierenRevision?requierenRevision+" tanda(s) marcadas y conservadas localmente tras HTTP 401/403; no se reintentará automáticamente.":"Tandas offline sincronizadas.");
      return pendientes===0&&requierenRevision===0;
    }).catch(function(err){
      console.error("No se pudo sincronizar la cola offline:",err);
      document.getElementById("estadoModoOfflineP").textContent="Sincronización pendiente; se conservaron los datos locales. "+err.message;
      return false;
    }).finally(function(){_colaOfflineSyncPromiseP=null;});
    return _colaOfflineSyncPromiseP;
  }
  function publicarEstadoSoloP(activo) {
    if(!conexionDisponiblePiloto())return;
    var url=FB+"/solo_pilotos/"+encodeURIComponent(uid)+".json";
    fetch(url,{method:"PUT",keepalive:true,headers:{"Content-Type":"application/json"},body:JSON.stringify({
      activo:!!activo,nombre:miNom,ts:activo?ahoraSrv():0,sessionId:activo&&_soloIndividual?_soloIndividual.sessionId:""
    })}).catch(function(err){console.warn("No se pudo actualizar la presencia Modo Solo:",err);});
  }
  function actualizarModoOfflineUIP() {
    var boton=document.getElementById("btnModoOfflineP"), estado=document.getElementById("estadoModoOfflineP");
    if(boton){boton.textContent=_modoOfflineP?"🟠 MODO OFFLINE: ACTIVADO":"☁️ MODO OFFLINE: DESACTIVADO";boton.style.background=_modoOfflineP?"#e67700":"#25303b";}
    if(estado) {
      var cola=leerColaOfflineP();
      if(!cola)return;
      var cantidad=cola.filter(function(x){return !x.procesada;}).length;
      var revision=cola.filter(function(x){return x.procesada&&x.errorSincronizacion;}).length;
      estado.textContent=(_modoOfflineP?"Las vueltas se guardan en este móvil y se sincronizan al recuperar conexión.":"Las tandas nuevas usan sincronización normal.")+
        (cantidad?" · "+cantidad+" tanda(s) en cola local.":"")+
        (revision?" · "+revision+" tanda(s) conservadas localmente tras error de permisos; reintento detenido.":"");
    }
  }
  function alternarModoOfflineP() {
    if(modoDemo){document.getElementById("estadoModoOfflineP").textContent="La demostración permanece aislada y solo guarda datos en memoria.";return;}
    _modoOfflineP=!_modoOfflineP;
    try { localStorage.setItem("mxp_modo_offline_"+circId+"_"+uid,_modoOfflineP?"1":"0"); }
    catch(err){_modoOfflineP=!_modoOfflineP;console.error("No se pudo guardar el modo offline:",err);document.getElementById("estadoModoOfflineP").textContent="No se pudo cambiar el modo offline: "+err.message;return;}
    actualizarModoOfflineUIP();
    if(typeof mxPush!=="undefined")mxPush.inicializar();
    if(_modoOfflineP) {
      if(!_soloIndividual)prepararSalidaIndividual();
    } else sincronizarColaOfflineP();
  }
if(!modoDemo)window.addEventListener("online",sincronizarColaOfflineP);
function sincronizarHistorialAmistosoLocal() {
  if(!amistosaId||!mxGar||!mxGar.sincronizarTandaLocal)return;
  var sala=amistosaCache.sala||{}, p=(amistosaCache.pilotos||{})[uid], inicio=Number(sala.inicioCrono||sala.tsInicio)||0;
  if(!p||!inicio||!Array.isArray(p.tiempos)||!p.tiempos.length)return;
  var moto=p.moto_snapshot||motoActivaSnapshot();
  try {
    mxGar.sincronizarTandaLocal({
      id:"amistosa:"+amistosaId+":"+(sala.heatId||sala.tsInicio),inicio:inicio,
      fin:sala.estado==="FINISHED"?Number(sala.finTs)||0:0,circuito:circNom,
      metros:circMeta.metrosConocidos?circMeta.metros:null,moto:moto,
      setup_snapshot:p.setup_snapshot||moto.setup,comparativa:comparativaActualP()
    },typeof mxRadio!=="undefined"?mxRadio.vueltasConIncidentes(p.tiempos,p.incidentesRadio,false):p.tiempos);
  } catch(err) {
    console.error("No se pudo sincronizar la tanda amistosa en el historial:",err);
    var aviso=document.getElementById("lblDeltaVivo");
    if(aviso)aviso.textContent="No se pudo guardar el historial amistoso: "+(err.message||err);
  }
}
function sincronizarHistorialMonitorLocal(s) {
  var m=s.monitor, p=m&&(m.participantes||{})[uid], inicio=Number(m&&(m.inicioCrono||m.inicio))||0;
  if(!p||!inicio||!mxGar.sincronizarTandaLocal)return false;
  try {
    mxGar.sincronizarTandaLocal({id:"monitor:"+m.id,inicio:inicio,fin:Number(p.detencionTs||m.fin)||0,circuito:circNom,
      metros:circMeta.metrosConocidos?circMeta.metros:null,moto:p.moto_snapshot,setup_snapshot:p.setup_snapshot,comparativa:comparativaActualP()},
      typeof mxRadio!=="undefined"?mxRadio.vueltasConIncidentes(p.tiempos,p.incidentesRadio,false):p.tiempos||[]);
    return true;
  } catch(err) {
    console.error("No se pudo sincronizar la tanda oficial:",err);
    document.getElementById("lblDeltaVivo").textContent="No se pudo guardar el historial oficial: "+err.message;
    return false;
  }
}
function guardarClasificacionAutomaticaP() {
  if (_modoOfflineP || typeof mxMonitor.guardarClasificacionAutomatica !== "function") return;
  mxMonitor.guardarClasificacionAutomatica(FB, (rootCache.sala || {}).monitor, function(err) {
    console.error("No se pudo guardar la clasificación:", err);
    document.getElementById("lblDeltaVivo").textContent = "❌ No se pudo guardar la clasificación; reintentando: " + err.message;
  });
}

if(!modoDemo) {
fbJson(FB_ROOT + "/cuentas_idx/" + uid + ".json").then(function(ix){
  if (ix && ix.bloqueado) { alert("⛔ Tu cuenta ha sido bloqueada por Direccion."); salirPiloto(); return; }
  if (!ix) {
    fetch(FB_ROOT + "/cuentas_idx/" + uid + ".json", {
      method: "PUT", body: JSON.stringify({ nombre: miNom.slice(0, 40), rol: "PILOTO", bloqueado: false, ultAcceso: ahoraSrv() })
    }).catch(function(){});
  }
}).catch(function(){});

fetch(FB_ROOT + "/circuitos_lista/" + circId + ".json").then(function(r){ return r.ok ? r.json() : null; }).then(function(c){
  if (c) { if (Number(c.metros) > 0) { circMeta.metros = Number(c.metros); circMeta.metrosConocidos = true; } if (Number(c.factor) > 0) circMeta.factor = Number(c.factor); if(c.gps)circMeta.gps=c.gps; }
}).catch(function(){});
}

activarWakeLock();
window.addEventListener("beforeunload", function(e) {
  if (_salidaAppConfirmadaP) return;
  var sala = usarSalaAmistosa() ? (amistosaCache.sala || {}) : (rootCache.sala || {});
  if (_soloIndividual || ["WARMUP", "SALIDA_30", "VALLA_MX", "EN_CURSO"].indexOf(sala.estado) >= 0) {
    e.preventDefault(); e.returnValue = "";
  }
});
window.addEventListener("pagehide", function(ev) {
  if (mxGar.persistirSetupLocal) mxGar.persistirSetupLocal();
  actualizarLipoP(); _pilotoCerrandoP=true; _lipoActivoP=false; guardarLipoP();
  _intervalosPiloto.forEach(clearInterval); _intervalosPiloto=[];
  if (_tCal10) { clearInterval(_tCal10); _tCal10=null; }
  if (!ev.persisted && typeof _radioMicroP!=="undefined") _radioMicroP.apagar("Micrófono desactivado al salir.");
  if (typeof _radioAvisoTimerP!=="undefined" && _radioAvisoTimerP) clearTimeout(_radioAvisoTimerP);
  if (typeof mxIngeniero!=="undefined") {
    var cierreMicroIngeniero=mxIngeniero.interrumpirEscucha();
    if(cierreMicroIngeniero) cierreMicroIngeniero.catch(function(err){console.warn("No se pudo cerrar el micrófono:",err);});
  }
  mxCancelarVoz();
  if (_esRoot) try { _esRoot.close(); } catch (e) {}
});
document.addEventListener("visibilitychange", function() {
  if (document.visibilityState === "hidden" && _vistaPiloto === "garaje" && mxGar.persistirSetupLocal)
    mxGar.persistirSetupLocal();
  if (_esAmistosa) try { _esAmistosa.close(); } catch (e) {}
  if(modoDemo)return;
  if (amistosaId && amistosaCache.pilotos && amistosaCache.pilotos[uid]) {
    fetch(rutaSalaAmistosa() + "/pilotos/" + uid + ".json", { method: "PATCH", keepalive: true, body: JSON.stringify({ enPista: false, tsActivo: 0 }) }).catch(function(){});
  }
  if (_soloIndividual || (_pilotoEnDireccion && window._mxSalidaIntegrada)) return;
  var yo = (rootCache.pilotos || {})[uid];
  var salaActual = rootCache.sala || {}, inscrito = salaActual.monitor && salaActual.monitor.estado === "ACTIVO" && (salaActual.monitor.participantes || {})[uid];
  if (yo && !(yo.vueltas > 0) && !inscrito && ["WARMUP","SALIDA_30","VALLA_MX","EN_CURSO"].indexOf(salaActual.estado) < 0) fetch(FB + "/pilotos/" + uid + ".json", { method: "DELETE", keepalive: true }).catch(function(){});
  else fetch(FB + "/pilotos/" + uid + ".json", { method: "PATCH", keepalive: true, body: JSON.stringify({ enPista: false, tsActivo: 0 }) }).catch(function(){});
});

function desbloquearAudioP(av) { desbloquearAudioCore(); _audioActivadoP=true; activarWakeLock(); var b = document.getElementById("btnUnlockAudioP"); if (b) b.style.display = "none"; if (av) { mxBeep(880, 90); mxHablar(tonoEscuderiaP("Telemetría lista, audio de pista y delta activados.","Box preparado. A ver si hoy gastamos más rueda que manillar."), vozP); } }
var _ultimoAvisoMetaP=0;
function avisarPasoMetaP(ts) {
  var paso=Number(ts)||ahoraSrv();
  if(_ultimoAvisoMetaP && Math.abs(paso-_ultimoAvisoMetaP)<1200)return;
  _ultimoAvisoMetaP=paso;
  if(typeof navigator.vibrate==="function") {
    try {navigator.vibrate([180,70,180]);}
    catch(err){console.warn("No se pudo activar la vibración de meta:",err);}
  }
  mxBeep(1800,140);
}
function toggleVozP() { desbloquearAudioP(false); vozP = !vozP; if (!vozP) mxCancelarVoz(); var b = document.getElementById("btnVozP"); b.textContent = vozP ? "Voz ON" : "Voz OFF"; b.style.background = vozP ? "#20c997" : "#444"; }
function abrirBolsillo() { mxAbrirBolsillo(function(){ desbloquearAudioP(false); }); }
function iniciarUnlockBol(ev) { mxIniciarUnlockBolsillo(ev); }
function cancelarUnlockBol(ev) { mxCancelarUnlockBolsillo(ev); }

function salirPiloto() {
  if(modoDemo){location.href="index.html?registroDemo=1";return;}
  if (_pilotoEnDireccion && typeof window.parent.toggleDirPiloto === "function") { window.parent.toggleDirPiloto(); return; }
  mxGar.cerrarCamaras(); if (_esRoot) try { _esRoot.close(); } catch (e) {}
  var yo = (rootCache.pilotos || {})[uid];
  var sala = rootCache.sala || {}, inscrito = sala.monitor && sala.monitor.estado === "ACTIVO" && (sala.monitor.participantes || {})[uid];
  var conservar = yo && (yo.vueltas > 0 || inscrito || ["WARMUP","SALIDA_30","VALLA_MX","EN_CURSO"].indexOf(sala.estado) >= 0);
  var op = conservar ? fetch(FB + "/pilotos/" + uid + ".json", { method: "PATCH", body: JSON.stringify({ enPista: false, tsActivo: 0 }) }) : fetch(FB + "/pilotos/" + uid + ".json", { method: "DELETE" });
  op.catch(function(){}).finally(function(){ localStorage.removeItem("mxp_sesion_piloto"); localStorage.removeItem("mxp_uid"); location.href = "index.html"; });
}
function cerrarSesionPilotoP() {
  if(modoDemo)return;
  if(confirm("¿Cerrar la sesión de piloto en este dispositivo?")) {
    _salidaAppConfirmadaP = true;
    salirPiloto();
  }
}
function modalVisiblePilotoP() {
  var modales=Array.prototype.slice.call(document.querySelectorAll(".modal,.cam-modal,.ingeniero-modal,[role='dialog']"));
  var elegido=null, nivel=-Infinity;
  modales.forEach(function(modal){
    var estilo=window.getComputedStyle(modal);
    if(estilo.display==="none" || estilo.visibility==="hidden" || !modal.getClientRects().length)return;
    var z=Number.parseInt(estilo.zIndex,10);
    if(!Number.isFinite(z))z=0;
    if(z>=nivel){elegido=modal;nivel=z;}
  });
  return elegido;
}
function actualizarAtrasModalPilotoP() {
  var boton=document.getElementById("btnAtrasModalP");
  if(boton)boton.hidden=!modalVisiblePilotoP();
}
function volverPiloto() {
  var modal=modalVisiblePilotoP();
  if(modal) {
    if(modal.id==="modalConfirmarLipoP") {
      _lipoConfirmacionCallbackP=null;
      modal.style.display="none";
      document.getElementById("estadoLipoP").textContent="Salida cancelada; se conserva el contador de batería.";
    } else if(modal.id==="ingenieroModal")mxIngeniero.cerrar();
    else if(modal.id==="modalPermisosP")mxPermisos.cerrar();
    else if(modal.id==="modalConfigIngenieroP")cerrarConfigIngenieroP();
    else if(modal.id==="modalComandosIngenieroP")cerrarComandosIngenieroP();
    else if(modal.id==="modalClimaP")cerrarClimaP();
    else if(modal.id==="modalFichaModelo3DP")cerrarFichaModelo3DP();
    else if(modal.id==="modalRecorteFoto")mxGar.cerrarRecorteFoto();
    else if(modal.id==="mxFichaShare")modal.querySelector(".setup-share-close").click();
    else modal.style.display="none";
    actualizarAtrasModalPilotoP();
    return;
  }
  if(document.body.classList.contains("vista-en-pista") &&
      typeof volverPistaLaneP==="function") {
    volverPistaLaneP();
    return;
  }
  if (_vistaPiloto === "garaje") {
    var panelGaraje = document.querySelector("#sec_garaje #slotGaraje .garaje-acordeon[open], #sec_garaje>#parqueBateriasP[open]");
    if (panelGaraje) {
      panelGaraje.querySelectorAll(".setup-group[open]").forEach(function(grupo){ grupo.open = false; });
      panelGaraje.open = false;
      var motoActiva = document.querySelector("#slotGaraje .garaje-ficha-moto.activa");
      if (motoActiva) requestAnimationFrame(function(){
        motoActiva.scrollIntoView({behavior:"smooth",block:"center",inline:"center"});
      });
      return;
    }
  }
  if (_soloIndividual && _vistaPiloto !== "showroom") {
    if (_vistaPiloto === "ingeniero") verTab("sala");
    else alert("Detén la sesión individual antes de salir de la pista.");
    return;
  }
  while (_historialVistasPiloto.length) {
    var anterior = _historialVistasPiloto.pop();
    if (anterior !== _vistaPiloto) {
      verTab(anterior, true);
      return;
    }
  }
  if (_vistaPiloto !== "showroom") {
    verTab("showroom", true);
    return;
  }
  if (!confirm("¿Estás seguro de salir de la app?")) return;
  _salidaAppConfirmadaP = true;
  if (_pilotoEnDireccion && typeof window.parent.toggleDirPiloto === "function") {
    salirPiloto();
    return;
  }
  location.href = "index.html";
}
if(typeof MutationObserver!=="undefined") {
  var _observadorModalPilotoP=new MutationObserver(function(cambios){
    if(cambios.some(function(cambio){
      return cambio.type==="attributes" && cambio.target.matches(".modal,.cam-modal,.ingeniero-modal,[role='dialog']") ||
        cambio.type==="childList" && Array.prototype.some.call(cambio.addedNodes,function(nodo){
          return nodo.nodeType===1 && (nodo.matches(".modal,.cam-modal,.ingeniero-modal,[role='dialog']") ||
            nodo.querySelector(".modal,.cam-modal,.ingeniero-modal,[role='dialog']"));
        });
    }))actualizarAtrasModalPilotoP();
  });
  _observadorModalPilotoP.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["style"]});
}

function ayudaTab() {
  var g = {
    sala: "SALA PISTA:\n1. Activa el audio para escuchar vueltas, diferencias y avisos; la bateria se recuerda a los 12 minutos.\n2. Consulta posicion, vuelta en curso, clasificacion, colores asignados y estado de antenas.\n3. Usa BOLSILLO para oscurecer la pantalla: manten pulsado 2 segundos para volver.\n4. PARAR MANGA cierra y publica al confirmar. Cada paso se registra; los no contados o posteriores al corte se publican sin sumar vuelta. En salida individual solo detiene tu tanda. FOTO-FINISH muestra la captura y + VUELTA anota una pasada manual.\n5. Crea una Manga Amistosa o unete a una activa, incluso con Direccion conectada. Con GPS se limita a 3 km; sin ubicación, se pide el código de cuatro cifras.\n6. El organizador mantiene abierta esta pantalla para elegir modo y duración, iniciar Warm-Up y dar la salida con Valla MX; otros pilotos pueden ceder sus teléfonos como Meta o Refuerzo.\n7. Los resultados amistosos se guardan aparte y no suman puntos oficiales ni afectan al Ranking Mundial.",
    garaje: "GARAJE PRO:\n1. Elige MX Tierra o Supermoto y completa modelo, dorsal y reglaje.\n2. Guarda cuatro fotos, captura los colores visibles de casco y moto, limpia el fondo y guarda la firma.\n3. Comparte el reglaje por WhatsApp o publica moto, foto y configuracion en el Paddock Mundial.",
    tiempos: "TIEMPOS:\nConsulta tu mejor vuelta, regularidad, vueltas acumuladas, rango, campeonato del dia, comparacion con otros pilotos e historial diario."
  };
  alert(g[_tabAct] || g.sala);
}
function mostrarSubvistaDatosP(vista) {
  var estudio=vista==="estudio";
  document.getElementById("datosHistorialP").hidden=estudio;
  document.getElementById("datosEstudioP").hidden=!estudio;
  document.getElementById("btnDatosHistorialP").setAttribute("aria-pressed",String(!estudio));
  document.getElementById("btnDatosEstudioP").setAttribute("aria-pressed",String(estudio));
}
function abrirEstudioDatosP() {
  mostrarSubvistaDatosP("estudio");
  try {
    mxTelemetriaBLE.abrir();
    mxTelemetriaBLE.vista("estudio");
  } catch(err) {
    console.error("No se pudo abrir el estudio de telemetría:",err);
    var estado=document.getElementById("bleEstudioEstado");
    if(estado)estado.textContent="No se pudo abrir el estudio de telemetría: "+err.message;
  }
}
function verTab(t, desdeAtras) {
  if (t === _vistaPiloto && t !== "showroom") t = (_soloIndividual && t === "ingeniero") ? "sala" : "showroom";
  if (_soloIndividual && t !== "sala" && t !== "ingeniero") { alert("Detén la sesión individual antes de cambiar de pestaña."); return; }
  if (!desdeAtras && t !== _vistaPiloto && _vistaPiloto) {
    _historialVistasPiloto.push(_vistaPiloto);
    if (_historialVistasPiloto.length > 30) _historialVistasPiloto.shift();
  }
  var anterior = _tabAct, siguiente = t === "ingeniero" && anterior === "sala" ? "sala" : t;
  var entradaSala = siguiente === "sala" && anterior !== "sala";
  if (entradaSala) activarWakeLock();
  if (anterior === "sala" && siguiente !== "sala") {
    actualizarLipoP();
  }
  _tabAct = siguiente; _vistaPiloto = t; if (t !== "garaje") mxGar.cerrarCamaras();
  if(entradaSala && typeof mxTelemetriaBLE!=="undefined")mxTelemetriaBLE.recuperar();
  if(t!=="showroom") establecerVistaLimpiaP(false);
  document.body.classList.toggle("showroom-activo", t === "showroom");
  actualizarLipoP();
  var radioEnSolo = !!_soloIndividual && t === "ingeniero";
  document.body.classList.toggle("radio-en-solo", radioEnSolo);
  ["showroom", "sala", "garaje", "ingeniero", "tiempos"].forEach(function(x){
    document.getElementById("sec_" + x).style.display = ((x === t && x !== "showroom") || (radioEnSolo && x === "sala")) ? "block" : "none";
  });
  document.getElementById("tShow").className = "tab" + (t === "showroom" ? " act" : "");
  document.getElementById("tSala").className = "tab" + (t === "sala" ? " act" : "");
  document.getElementById("tGar").className = "tab" + (t === "garaje" ? " act" : "");
  document.getElementById("tIng").className = "tab" + (t === "ingeniero" ? " act" : "");
  document.getElementById("tTmp").className = "tab" + (t === "tiempos" ? " act" : "");
  if (t === "ingeniero" && typeof mxPush !== "undefined") mxPush.inicializar();
  if (t === "garaje") mxGar.pintarGaraje();
  if (t === "tiempos") {
    try { reconciliarNotasVozP(); }
    catch(err) { console.error("No se pudieron asociar las notas al historial:",err); document.getElementById("notaRadioP").textContent="No se pudieron actualizar las notas en el historial: "+err.message; }
    mxGar.pintarTiempos();
  }
  if (t === "showroom") pintarShowroom();
  ubicarVisor3DP();
  if (entradaSala) comprobarEntradaPushP();
  if (entradaSala && vozP) hablarEnCola("Pista abierta, " + getTratoPiloto() + ", radio operativa.", 2,{trato:"siempre"});
}

function abrirAccesoGaraje(id) {
  verTab("garaje");
  if (_tabAct !== "garaje") return;
  var el = document.getElementById(id);
  if (el) { for (var grupo = el.closest("details"); grupo; grupo = grupo.parentElement && grupo.parentElement.closest("details")) grupo.open = true; el.scrollIntoView({ behavior:"smooth", block:"center" }); }
}
function estadisticasHistoricasPilotoP(disciplina) {
  var historial=typeof mxGar!=="undefined"&&mxGar._s&&Array.isArray(mxGar._s.hist)?mxGar._s.hist:[];
  var total=0, caidas=0, mejor=0, disc=String(disciplina||"MX").toUpperCase(), faltasCaida=/ca[ií]da/i;
  historial.forEach(function(dia) {
    if(!dia||typeof dia!=="object")return;
    var vueltas=Array.isArray(dia.vtas)?dia.vtas:[], caidasDia={};
    vueltas.forEach(function(v) {
      var ms=v&&typeof v==="object"?Number(v.ms):Number(v);
      if(Number.isFinite(ms)&&ms>0)total++;
    });
    (Array.isArray(dia.tandas)?dia.tandas:[]).forEach(function(tanda) {
      if(!tanda||typeof tanda!=="object")return;
      var desde=Number(tanda.desde), hasta=Number(tanda.hasta);
      if(!Number.isInteger(desde)||!Number.isInteger(hasta)||desde<0||hasta<=desde)return;
      var moto=tanda.moto||tanda.moto_snapshot||{}, discTanda=String(moto.disc||"MX").toUpperCase();
      for(var i=desde;i<Math.min(hasta,vueltas.length);i++) {
        var valor=vueltas[i], ms=valor&&typeof valor==="object"?Number(valor.ms):Number(valor);
        if(!Number.isFinite(ms)||ms<=0)continue;
        var incidente=Array.isArray(tanda.incidentes)?tanda.incidentes[i-desde]:null;
        var tipo=typeof incidente==="string"?incidente:incidente&&(incidente.tipo||incidente.incidente||incidente.texto)||"";
        if(faltasCaida.test(String(tipo)))caidasDia[i]=true;
        if(discTanda===disc&&(!mejor||ms<mejor))mejor=ms;
      }
    });
    caidas+=Object.keys(caidasDia).length;
  });
  return {vueltas:total,limpias:Math.max(0,total-caidas),mejor:mejor};
}
function actualizarCabeceraPilotoP(rango) {
  if(typeof mxGar==="undefined"||!mxGar._s)return;
  var moto=mxGar._s.motos[mxGar._s.idx]||mxGar._s.motos[0]||{};
  var disciplina=modoRally?"RALLY":String(moto.disc||"MX").toUpperCase();
  var stats=estadisticasHistoricasPilotoP(disciplina);
  rango=rango||mxGar.actualizarRango();
  var total=Number(rango.tot)||0,nivel=rango.nivel,progreso=rango.progreso;
  var rangoEl=document.getElementById("badgeRango");
  if(rangoEl)rangoEl.textContent=nivel;
  var modelo=document.getElementById("motoActivaTopP");
  var tipoVehiculo=mxEtiquetaVehiculo(moto.disc);
  if(modelo)modelo.textContent=(tipoVehiculo==="coche"?"🚗 ":"🏍️ ")+(moto.modelo||"Vehículo activo")+" · "+disciplina;
  var vueltasEl=document.getElementById("statVueltasPilotoP");
  if(vueltasEl)vueltasEl.textContent=total.toLocaleString("es-ES");
  var recordEl=document.getElementById("statRecordPilotoP");
  if(recordEl)recordEl.textContent=stats.mejor?fmt(stats.mejor):"—";
  var limpiezaEl=document.getElementById("statLimpiezaPilotoP");
  if(limpiezaEl)limpiezaEl.textContent=rango.porcentaje===null?"—":Math.round(rango.porcentaje)+"%";
  var fill=document.getElementById("progresoNivelFillP"), barra=document.getElementById("barraNivelP");
  progreso=Math.max(0,Math.min(100,progreso||0));
  if(fill)fill.style.width=progreso+"%";
  if(barra)barra.setAttribute("aria-valuenow",String(Math.round(progreso)));
  var texto=document.getElementById("progresoNivelTextoP");
  if(texto)texto.textContent=rango.siguiente?rango.evaluadas+"/"+rango.siguiente+" · "+(rango.porcentaje===null?"—":Math.round(rango.porcentaje)+"%")+"/"+rango.objetivo+"%":rango.evaluadas+"/400";
  var pulso=document.getElementById("pulsoIndividualP");
  if(pulso)pulso.textContent=mxTextoIncidenteRally("Pulso individual: "+rango.evaluadas+" vueltas con incidencias registrables de "+total+" · "+(rango.porcentaje===null?"limpieza sin datos":Math.round(rango.porcentaje)+"% sin caída notificada")+" · "+nivel+".");
}
var _visor3DP = null;
function actualizarVisibilidadVisorP() {
  if (!_visor3DP || !_visor3DP.visor) return;
  var bolsillo=document.getElementById("bolsillo");
  var activo=_vistaPiloto==="showroom" && !_visor3DP.fotoVisible &&
    (!bolsillo || getComputedStyle(bolsillo).display==="none") && document.visibilityState==="visible";
  _visor3DP.visor.style.display=activo?"":"none";
  if(!activo) {
    _visor3DP.visor.removeAttribute("auto-rotate");
    _visor3DP.visor.autoRotate=false;
    _visor3DP.giroActivo=false;
    _visor3DP.escena.classList.remove("giro-activo");
    if(_despiece3DP && (_despiece3DP.activo || _despiece3DP.animacion))restaurarDespiece3DP();
  }
}
function establecerVistaLimpiaP(activa) {
  document.body.classList.toggle("taller-vista-limpia",!!activa);
  var boton=document.getElementById("btnLimpiarVistaP");
  if(boton) {
    boton.setAttribute("aria-pressed",String(!!activa));
    boton.textContent=activa?"👁️ Mostrar controles":"👁️ Limpiar Vista";
  }
}
function alternarVistaLimpiaP() {
  establecerVistaLimpiaP(!document.body.classList.contains("taller-vista-limpia"));
}
document.addEventListener("click",function(ev){
  if(document.body.classList.contains("taller-vista-limpia") && ev.target.closest("#showroomEscena")) {
    establecerVistaLimpiaP(false);
    ev.preventDefault();
    ev.stopPropagation();
  }
},true);
window.addEventListener("resize",function(){
  if(!window.matchMedia("(orientation: landscape)").matches) establecerVistaLimpiaP(false);
});
document.addEventListener("visibilitychange",actualizarVisibilidadVisorP);
function errorVisor3DP(err) {
  console.error("No se pudo mostrar el visor 3D del taller:",err);
  if (_visor3DP && _visor3DP.escena) _visor3DP.escena.classList.remove("modelo3d-listo");
  actualizarControlGiroMoto3DP();
  var estado=document.getElementById("estadoVisor3DP");
  if (estado) { estado.hidden=false; estado.textContent="Visor 3D no disponible. Puedes activar Mi Foto Real si tienes una foto recortada."; }
}
function fotoLateralRecortadaP(moto) {
  var recortes=moto && Array.isArray(moto.fotosRecortadas) ? moto.fotosRecortadas : [];
  var preferida=moto && moto.fotoShowroomSlot, orden=(preferida===0 || preferida===1) ? [preferida,1-preferida] : [0,1];
  for (var i=0;i<orden.length;i++) if (mxFotoDataValida(recortes[orden[i]])) return recortes[orden[i]];
  return "";
}
function mostrarEstadoVistaMotoP(texto) {
  var estado=document.getElementById("estadoVistaMotoP");
  if (estado) { estado.hidden=!texto; estado.textContent=texto || ""; }
}
function recortarMargenFotoTallerP(fuente) {
  return new Promise(function(resolve,reject) {
    var imagen=new Image();
    imagen.onload=function() {
      try {
        var ancho=imagen.naturalWidth, alto=imagen.naturalHeight;
        if (!ancho || !alto) throw new Error("La foto no tiene dimensiones válidas.");
        var canvas=document.createElement("canvas");
        canvas.width=ancho;canvas.height=alto;
        var ctx=canvas.getContext("2d",{willReadFrequently:true});
        if (!ctx) throw new Error("El navegador no permite procesar la foto.");
        ctx.drawImage(imagen,0,0);
        var datos=ctx.getImageData(0,0,ancho,alto).data;
        var minX=ancho,minY=alto,maxX=-1,maxY=-1;
        for (var y=0;y<alto;y++) for (var x=0;x<ancho;x++) {
          if (datos[(y*ancho+x)*4+3]>20) {
            minX=Math.min(minX,x);minY=Math.min(minY,y);
            maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
          }
        }
        if (maxX<0) throw new Error("La foto no contiene píxeles visibles.");
        var salida=document.createElement("canvas");
        salida.width=maxX-minX+1;salida.height=maxY-minY+1;
        var destino=salida.getContext("2d");
        if (!destino) throw new Error("El navegador no permite recortar la foto.");
        destino.drawImage(canvas,minX,minY,salida.width,salida.height,0,0,salida.width,salida.height);
        var resultado=salida.toDataURL("image/png");
        if (!/^data:image\/png;base64,/i.test(resultado)) throw new Error("El navegador no pudo generar la foto recortada.");
        resolve(resultado);
      } catch(err) { reject(err); }
    };
    imagen.onerror=function(){reject(new Error("No se pudo abrir la foto recortada."));};
    imagen.src=fuente;
  });
}
function prepararFotoTallerP(fuente) {
  if (_visor3DP.recorteTaller && _visor3DP.recorteTaller.fuente===fuente) return _visor3DP.recorteTaller;
  var estado={fuente:fuente,resultado:"",error:"",pendiente:true};
  _visor3DP.recorteTaller=estado;
  recortarMargenFotoTallerP(fuente).then(function(resultado) {
    estado.resultado=resultado;
  }).catch(function(err) {
    console.error("No se pudo ajustar la foto del taller:",err);
    estado.error="No se pudo ajustar la foto: "+err.message;
  }).finally(function() {
    estado.pendiente=false;
    if (_visor3DP && _visor3DP.recorteTaller===estado && _visor3DP.vista==="foto")
      actualizarModoVistaMotoP(mxGar._s.motos[mxGar._s.idx] || {});
  });
  return estado;
}
function actualizarModoVistaMotoP(moto) {
  if (!_visor3DP) return;
  var recorte=fotoLateralRecortadaP(moto), sinModelo=!modelo3DActivoP(moto);
  var fotoVisible=_visor3DP.vista==="foto" || sinModelo;
  var ajuste=fotoVisible && recorte ? prepararFotoTallerP(recorte) : null;
  var foto=fotoVisible && recorte ? (ajuste.resultado || recorte) : mxFotoHangar(moto), img=_visor3DP.escena.querySelector(".mx-hangar-bike");
  if (img) {
    foto=mxFotoDataValida(foto) ? foto : "logo.png";
    if (img.getAttribute("src")!==foto) img.setAttribute("src",foto);
    img.classList.toggle("mx-hangar-logo",foto==="logo.png");
    var complemento=mxEtiquetaVehiculo(moto.disc)==="coche"?"del coche":"de la moto";
    img.alt=foto==="logo.png" ? "Logo Metropolitano MX: añade una foto "+complemento : "Foto "+complemento;
  }
  _visor3DP.fotoVisible=fotoVisible;
  if(fotoVisible) restaurarDespiece3DP();
  _visor3DP.escena.classList.toggle("vista-foto",fotoVisible);
  actualizarVisibilidadVisorP();
  var boton=document.getElementById("btn-toggle-vista-moto");
  if (boton) {
    boton.textContent=fotoVisible ? "🧊 Modelo 3D" : "🖼️ Mi Foto Real";
    boton.setAttribute("aria-pressed",String(fotoVisible));
    boton.disabled=sinModelo;
  }
  actualizarControlGiroMoto3DP();
  mostrarEstadoVistaMotoP(_visor3DP.avisoVista || (ajuste && (ajuste.error || (ajuste.pendiente && "Preparando la foto para el taller."))) || ((_visor3DP.vista==="foto" || sinModelo) && !recorte ?
    "Añade y recorta una foto lateral en el Garaje para mostrarla aquí." : ""));
}
function modelo3DActivoP(moto) {
  var categoria=mxCategoriaMeta(moto&&moto.disc);
  if(categoria&&categoria.tipo==="coche"&&["RALLY","TT_1_8","TT_1_10"].indexOf(categoria.disc)<0)return "";
  return mxModelos.seleccion(moto);
}
function alternarVistaMotoP() {
  if (!_visor3DP) {
    mostrarEstadoVistaMotoP("El taller todavía no está disponible.");
    return;
  }
  var moto=mxGar._s.motos[mxGar._s.idx] || {}, vista=_visor3DP.fotoVisible ? "3d" : "foto";
  if (vista==="foto" && !fotoLateralRecortadaP(moto)) {
    mostrarEstadoVistaMotoP("Añade y recorta una foto lateral en el Garaje para mostrarla aquí.");
    return;
  }
  try { localStorage.setItem("mxp_vista_moto_"+uid,vista); }
  catch(err) {
    console.error("No se pudo guardar la vista de la moto:",err);
    mostrarEstadoVistaMotoP("No se pudo guardar la vista en este dispositivo.");
    return;
  }
  _visor3DP.vista=vista;
  _visor3DP.avisoVista="";
  actualizarModoVistaMotoP(moto);
}
function actualizarControlGiroMoto3DP() {
  var boton=document.getElementById("btn-girar-moto3d");
  if (!boton) return;
  var activo=!!(_visor3DP && _visor3DP.giroActivo);
  boton.setAttribute("aria-pressed",String(activo));
  boton.disabled=!_visor3DP || !_visor3DP.visor || !_visor3DP.visor.loaded ||
    !_visor3DP.escena.classList.contains("modelo3d-listo") || _visor3DP.fotoVisible;
  var despiece=document.getElementById("btn-despiece3d");
  if(despiece)despiece.disabled=boton.disabled;
}
function alternarGiroMoto3DP() {
  if (!_visor3DP || !_visor3DP.visor.loaded || !_visor3DP.escena.classList.contains("modelo3d-listo") || _visor3DP.fotoVisible) {
    mostrarEstadoVistaMotoP("La rotación solo está disponible con el modelo 3D cargado.");
    return;
  }
  _visor3DP.giroActivo=!_visor3DP.giroActivo;
  _visor3DP.escena.classList.toggle("giro-activo",_visor3DP.giroActivo);
  actualizarControlGiroMoto3DP();
}
var _despiece3DP={piezas:[],escena:null,activo:false,animacion:0,progreso:0};
function restaurarDespiece3DP() {
  if(_despiece3DP.animacion)cancelAnimationFrame(_despiece3DP.animacion);
  _despiece3DP.piezas.forEach(function(p){p.objeto.position.copy(p.origen);});
  if(_despiece3DP.escena && _despiece3DP.piezas.length)_despiece3DP.escena.queueRender();
  _despiece3DP={piezas:[],escena:null,activo:false,animacion:0,progreso:0};
  var boton=document.getElementById("btn-despiece3d");
  if(boton)boton.setAttribute("aria-pressed","false");
}
function prepararDespiece3DP() {
  var visor=_visor3DP.visor, simbolo=Object.getOwnPropertySymbols(visor).find(function(s){return s.description==="scene";});
  var escena=simbolo && visor[simbolo], modelo=escena && escena.model;
  if(!modelo || typeof modelo.traverse!=="function" || typeof escena.queueRender!=="function")
    throw new Error("Este visor no permite acceder al despiece 3D.");
  modelo.updateMatrixWorld(true);
  var mallas=[];
  modelo.traverse(function(obj){
    if(!obj.isMesh || obj.isSkinnedMesh || obj.isInstancedMesh || !obj.geometry || !obj.parent)return;
    var tieneHijosMalla=false;
    obj.traverse(function(hijo){if(hijo!==obj && hijo.isMesh)tieneHijosMalla=true;});
    if(!tieneHijosMalla)mallas.push(obj);
  });
  var datos=[], min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
  mallas.forEach(function(obj){
    var geo=obj.geometry;
    if(!geo.boundingBox)geo.computeBoundingBox();
    var caja=geo.boundingBox;
    if(!caja || caja.isEmpty())return;
    var centro=caja.getCenter(obj.position.clone());
    obj.localToWorld(centro);
    for(var x=0;x<2;x++)for(var y=0;y<2;y++)for(var z=0;z<2;z++){
      var esquina=obj.position.clone().set(x?caja.max.x:caja.min.x,y?caja.max.y:caja.min.y,z?caja.max.z:caja.min.z);
      obj.localToWorld(esquina);
      [esquina.x,esquina.y,esquina.z].forEach(function(n,i){min[i]=Math.min(min[i],n);max[i]=Math.max(max[i],n);});
    }
    datos.push({objeto:obj,centro:centro});
  });
  if(datos.length<2)throw new Error("Este modelo 3D viene en pieza única.");
  var tam=Math.max(max[0]-min[0],max[1]-min[1],max[2]-min[2]);
  if(!Number.isFinite(tam) || tam<=0)throw new Error("No se pudieron calcular las piezas del modelo 3D.");
  var centroModelo=datos[0].centro.clone().set((min[0]+max[0])/2,(min[1]+max[1])/2,(min[2]+max[2])/2);
  var distintos=datos.some(function(d){return d.centro.distanceTo(datos[0].centro)>tam*0.001;});
  if(!distintos)throw new Error("Este modelo 3D viene en pieza única.");
  _despiece3DP.escena=escena;
  _despiece3DP.piezas=datos.map(function(d){
    var direccion=d.centro.clone().sub(centroModelo);
    if(direccion.length()>tam*0.001)direccion.normalize().multiplyScalar(tam*0.22);
    else direccion.set(0,0,0);
    var padre=d.objeto.parent, origenMundo=d.centro.clone(), destinoMundo=d.centro.clone().add(direccion);
    var delta=padre.worldToLocal(destinoMundo).sub(padre.worldToLocal(origenMundo));
    return {objeto:d.objeto,origen:d.objeto.position.clone(),delta:delta};
  });
}
function alternarDespiece3DP() {
  if(!_visor3DP || !_visor3DP.visor.loaded || _visor3DP.fotoVisible || !_visor3DP.escena.classList.contains("modelo3d-listo")){
    mostrarEstadoVistaMotoP("El despiece solo está disponible con el modelo 3D cargado.");
    return;
  }
  try {
    if(!_despiece3DP.piezas.length)prepararDespiece3DP();
    if(_despiece3DP.animacion)cancelAnimationFrame(_despiece3DP.animacion);
    _despiece3DP.activo=!_despiece3DP.activo;
    document.getElementById("btn-despiece3d").setAttribute("aria-pressed",String(_despiece3DP.activo));
    var inicio=_despiece3DP.progreso, destino=_despiece3DP.activo?1:0, tiempo=null;
    function animar(ahora){
      if(tiempo===null)tiempo=ahora;
      var t=Math.min(1,(ahora-tiempo)/400), suave=t*t*(3-2*t);
      _despiece3DP.progreso=inicio+(destino-inicio)*suave;
      _despiece3DP.piezas.forEach(function(p){p.objeto.position.copy(p.origen).addScaledVector(p.delta,_despiece3DP.progreso);});
      _despiece3DP.escena.queueRender();
      if(t<1)_despiece3DP.animacion=requestAnimationFrame(animar);
      else { _despiece3DP.animacion=0; if(!destino)restaurarDespiece3DP(); }
    }
    _despiece3DP.animacion=requestAnimationFrame(animar);
    mostrarEstadoVistaMotoP("");
  } catch(err) {
    console.warn("No se pudo activar el despiece 3D:",err);
    restaurarDespiece3DP();
    mostrarEstadoVistaMotoP(err.message || "No se pudo activar el despiece 3D.");
  }
}
function abrirFichaModelo3DP() {
  var moto=mxGar._s.motos[mxGar._s.idx] || {}, modelo=mxModelos.buscar(modelo3DActivoP(moto));
  if(!modelo){mostrarEstadoVistaMotoP("No hay ficha disponible para este modelo.");return;}
  if(!modelo.ficha || !modelo.autor || !modelo.enlace || !modelo.licencia){mostrarEstadoVistaMotoP("La ficha y los créditos de este modelo aún no están disponibles.");return;}
  document.getElementById("tituloFichaModelo3DP").textContent=modelo.nombre;
  document.getElementById("textoFichaModelo3DP").textContent=modelo.ficha;
  var credito=document.getElementById("creditoFichaModelo3DP");
  credito.textContent="Modelo por "+modelo.autor+" · ";
  var enlace=document.createElement("a");enlace.href=modelo.enlace;enlace.target="_blank";enlace.rel="noopener noreferrer";enlace.textContent="Crédito del modelo";
  credito.appendChild(enlace);
  credito.appendChild(document.createTextNode(" · "));
  var licencia=document.createElement("a");licencia.href=modelo.licencia;licencia.target="_blank";licencia.rel="noopener noreferrer";licencia.textContent="CC BY 4.0";
  credito.appendChild(licencia);
  if(modelo.fuente){credito.appendChild(document.createTextNode(" · "));var fuente=document.createElement("a");fuente.href=modelo.fuente;fuente.target="_blank";fuente.rel="noopener noreferrer";fuente.textContent="Fuente técnica";credito.appendChild(fuente);}
  document.getElementById("modalFichaModelo3DP").style.display="flex";
}
function cerrarFichaModelo3DP(){document.getElementById("modalFichaModelo3DP").style.display="none";}
function centrarTaller3DP(wrapper) {
  requestAnimationFrame(function(){
    wrapper.scrollLeft=Math.max(0,(wrapper.scrollWidth-wrapper.clientWidth)/2);
    wrapper.scrollTop=Math.max(0,(wrapper.scrollHeight-wrapper.clientHeight)/2);
  });
}
function actualizarControlesTallerP() {
  if (_vistaPiloto!=="showroom") return;
  var tabs=document.querySelector(".tabs"), cabecera=document.querySelector(".piloto-top-controls");
  var identidad=document.querySelector(".piloto-identidad-card");
  if(tabs) {
    var rect=tabs.getBoundingClientRect();
    var distancia=rect.top>=0 && rect.top<=window.innerHeight ? window.innerHeight-rect.top : rect.height;
    document.body.style.setProperty("--taller-tabs-bottom",Math.max(0,distancia)+"px");
  }
  var fondoCabecera=cabecera?Math.max(0,cabecera.getBoundingClientRect().bottom):0;
  var fondoSelector=fondoCabecera;
  if(identidad && getComputedStyle(identidad).position!=="fixed")
    fondoSelector=Math.max(fondoSelector,identidad.getBoundingClientRect().bottom);
  document.body.style.setProperty("--taller-top-bottom",fondoCabecera+"px");
  document.body.style.setProperty("--taller-selector-top",fondoSelector+"px");
}
function observarTallerP(wrapper) {
  var tabs=document.querySelector(".tabs"), viewport=document.getElementById("taller-escena-viewport");
  var cabecera=document.querySelector(".piloto-top-controls"), identidad=document.querySelector(".piloto-identidad-card");
  if (typeof ResizeObserver!=="undefined") {
    var medidas=new ResizeObserver(function(){centrarTaller3DP(wrapper); actualizarControlesTallerP();});
    if (viewport) medidas.observe(viewport);
    if (tabs) medidas.observe(tabs);
    var controles=new ResizeObserver(actualizarControlesTallerP);
    if (cabecera) controles.observe(cabecera);
    if (identidad) controles.observe(identidad);
  }
  var bolsillo=document.getElementById("bolsillo");
  if(bolsillo && typeof MutationObserver!=="undefined")
    new MutationObserver(actualizarVisibilidadVisorP).observe(bolsillo,{attributes:true,attributeFilter:["style"]});
  window.addEventListener("resize",function(){centrarTaller3DP(wrapper); actualizarControlesTallerP();});
  window.addEventListener("scroll",actualizarControlesTallerP,true);
  actualizarControlesTallerP();
}
function iniciarGestosTaller3DP(wrapper,panoramica) {
  if (wrapper._mxGestosTaller) return;
  wrapper._mxGestosTaller=true;
  var escala=1, gesto=null;
  function centro(t) { return {x:(t[0].clientX+t[1].clientX)/2,y:(t[0].clientY+t[1].clientY)/2}; }
  function distancia(t) { return Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY); }
  wrapper.addEventListener("touchstart",function(ev){
    if (ev.touches.length!==2 || !window.matchMedia("(orientation: portrait)").matches) return;
    try {
      var d=distancia(ev.touches), c=centro(ev.touches), rect=panoramica.getBoundingClientRect();
      if (!d || !rect.width || !rect.height) return;
      gesto={distancia:d,escala:escala,x:(c.x-rect.left)/rect.width,y:(c.y-rect.top)/rect.height};
      ev.preventDefault(); ev.stopPropagation();
    } catch(err) { errorVisor3DP(err); }
  },{capture:true,passive:false});
  wrapper.addEventListener("touchmove",function(ev){
    if (!gesto || ev.touches.length!==2) return;
    try {
      ev.preventDefault(); ev.stopPropagation();
      var c=centro(ev.touches);
      escala=Math.max(1,Math.min(2.5,gesto.escala*distancia(ev.touches)/gesto.distancia));
      panoramica.style.setProperty("--taller-zoom",String(escala));
      var rect=panoramica.getBoundingClientRect();
      wrapper.scrollLeft+=rect.left+gesto.x*rect.width-c.x;
      wrapper.scrollTop+=rect.top+gesto.y*rect.height-c.y;
    } catch(err) { gesto=null; errorVisor3DP(err); }
  },{capture:true,passive:false});
  function terminar(ev) { if (ev.touches.length<2) gesto=null; }
  wrapper.addEventListener("touchend",terminar,true);
  wrapper.addEventListener("touchcancel",terminar,true);
}
function ubicarVisor3DP() {
  try {
    if(_vistaPiloto!=="showroom")restaurarDespiece3DP();
    var wrapper=document.getElementById("taller-escena-wrapper");
    var viewport=document.getElementById("taller-escena-viewport");
    var destino = document.getElementById(_vistaPiloto === "garaje" ? "garajeVisor3D" : "showroomEscena");
    if (wrapper && viewport && destino && viewport.parentNode !== destino) { destino.appendChild(viewport); centrarTaller3DP(wrapper); }
    actualizarVisibilidadVisorP();
    actualizarControlesTallerP();
  } catch(err) { errorVisor3DP(err); }
}
function actualizarVistaSetup3DP() {
  try {
  if (!_visor3DP || !mxGar._s.motos[mxGar._s.idx]) return;
  var moto = mxGar._s.motos[mxGar._s.idx], ficha = moto.setup && moto.setup.ficha || {};
  function valor(id, guardado) {
    var el = _vistaPiloto === "garaje" && document.getElementById(id);
    return el ? el.value : guardado || "";
  }
  function numero(texto) {
    var m = /[-+]?\d+(?:[.,]\d+)?/.exec(String(texto || ""));
    return m ? Number(m[0].replace(",", ".")) : null;
  }
  var barras = numero(valor("setup_barras",ficha.barras)), precarga = numero(valor("setup_precargaTras",ficha.precargaTras));
  var precargaDel = numero(valor("setup_precargaDel",ficha.precargaDel));
  var desplazamiento = Math.max(-2,Math.min(2,((precarga === null ? 8 : precarga)-8)*0.12+(precargaDel || 0)*0.12-(barras || 0)*0.12));
  _visor3DP.escena.style.setProperty("--ajuste-altura-3d",(-desplazamiento)+"%");
  } catch(err) { errorVisor3DP(err); }
}
function actualizarVisor3DP(moto) {
  try {
  var wrapper=document.getElementById("taller-escena-wrapper"), destino=document.getElementById("taller-escena-canvas");
  if (!wrapper || !destino) throw new Error("No se encontró la escena panorámica del taller.");
  if (!mxMostrarModelos3D) {
    if (!wrapper._mxFondoTaller) {
      wrapper._mxFondoTaller=true;
      observarTallerP(wrapper);
    }
    ubicarVisor3DP();
    return;
  }
  if (!_visor3DP) {
    destino.innerHTML = mxHangarHtml(moto, mxFotoHangar(moto));
    iniciarGestosTaller3DP(wrapper,destino);
    var escena = destino.querySelector(".mx-hangar"), visor = document.createElement("model-viewer");
    visor.className = "showroom-modelo3d";
    visor.setAttribute("aria-label",mxCategoriaMeta(moto.disc).tipo==="coche"?"Modelo 3D del coche, desliza para girar":"Modelo 3D de la moto, desliza para girar");
    visor.setAttribute("camera-controls","");
    visor.setAttribute("camera-target","auto auto auto");
    visor.setAttribute("camera-orbit","90deg 82deg 95%");
    visor.setAttribute("min-camera-orbit","auto 72deg auto");
    visor.setAttribute("max-camera-orbit","auto 92deg auto");
    visor.setAttribute("disable-pan","");
    visor.setAttribute("disable-zoom","");
    visor.setAttribute("shadow-intensity","1");
    visor.setAttribute("shadow-softness","0.8");
    visor.setAttribute("interaction-prompt","none");
    escena.appendChild(visor);
    var gl = null;
    try { var prueba = document.createElement("canvas"); gl = prueba.getContext("webgl2") || prueba.getContext("webgl"); }
    catch (err) { console.warn("WebGL no está disponible; se muestra la foto.",err); }
    if (gl) { var extension = gl.getExtension("WEBGL_lose_context"); if (extension) extension.loseContext(); }
    else console.warn("WebGL no está disponible para el visor 3D.");
    var vistaGuardada="3d", avisoVista="";
    try { if (localStorage.getItem("mxp_vista_moto_"+uid)==="foto") vistaGuardada="foto"; }
    catch(err) { console.error("No se pudo leer la vista guardada de la moto:",err); avisoVista="No se pudo leer la vista guardada en este dispositivo."; }
    _visor3DP = {escena:escena,visor:visor,disc:"",webgl:!!gl,vista:vistaGuardada,avisoVista:avisoVista};
    observarTallerP(wrapper);
    visor.addEventListener("load",function(){
      try {
      escena.classList.add("modelo3d-listo");
      visor.setAttribute("field-of-view","18deg");
      actualizarVistaSetup3DP();
      actualizarModoVistaMotoP(mxGar._s.motos[mxGar._s.idx] || {});
      var estado=document.getElementById("estadoVisor3DP"); if (estado) estado.hidden=true;
      } catch(err) { errorVisor3DP(err); }
    });
    visor.addEventListener("error",function(ev){
      try {
      escena.classList.remove("modelo3d-listo");
      errorVisor3DP(ev);
      actualizarControlGiroMoto3DP();
      } catch(err) { errorVisor3DP(err); }
    });
    if (window.customElements) customElements.whenDefined("model-viewer").then(function(){
      try { if (_visor3DP && _visor3DP.webgl && _visor3DP.modelo) visor.setAttribute("src",_visor3DP.modelo); }
      catch(err) { errorVisor3DP(err); }
    }).catch(errorVisor3DP);
    else errorVisor3DP(new Error("Los componentes personalizados no están disponibles."));
    if (!gl) errorVisor3DP(new Error("WebGL no está disponible."));
    centrarTaller3DP(wrapper);
  }
  var disc = modoRally ? "RALLY" : String(moto.disc || "MX").toUpperCase();
  if(_visor3DP.disc!==disc && (disc==="TT_1_8" || disc==="TT_1_10"))_visor3DP.vista="foto";
  actualizarModoVistaMotoP(moto);
  var modelo=modelo3DActivoP(moto);
  if (_visor3DP.modelo !== modelo) {
    restaurarDespiece3DP();
    _visor3DP.modelo = modelo;
    _visor3DP.disc = disc;
    _visor3DP.escena.classList.remove("modelo3d-listo");
    _visor3DP.visor.setAttribute("field-of-view","30deg");
    if (!modelo) _visor3DP.visor.removeAttribute("src");
    else if (_visor3DP.webgl && window.customElements && customElements.get("model-viewer")) _visor3DP.visor.setAttribute("src",modelo);
    actualizarControlGiroMoto3DP();
  }
  ubicarVisor3DP();
  actualizarVistaSetup3DP();
  } catch(err) { errorVisor3DP(err); }
}
var _categoriaActivaRemotaListaP=modoDemo||_pilotoEnDireccion, _categoriaActivaGuardadaP="", _categoriaActivaBloqueadaP=false, _categoriaSetupsCargadosP="", _disciplinaRemotaP={};
function idCategoriaActualP(moto) {
  return mxCategoriaId(moto&&moto.disc||"MX");
}
function guardarCategoriaActivaNubeP(id) {
  var canon=mxCategoriaId(id), estado=document.getElementById("estadoCategoriasP");
  if(modoDemo||_pilotoEnDireccion||!_categoriaActivaRemotaListaP||_categoriaActivaBloqueadaP||!canon||canon===_categoriaActivaGuardadaP)return Promise.resolve(false);
  return fbJson(FB_ROOT+"/pilotos/"+encodeURIComponent(uid)+"/categoriaActiva.json",{
    method:"PUT",body:JSON.stringify(canon)
  }).then(function(){
    _categoriaActivaGuardadaP=canon;
    if(estado)estado.textContent="Categoría activa guardada: "+(mxCategoriaMeta(canon).nombre||canon)+".";
    return true;
  }).catch(function(err){
    console.error("No se pudo guardar la categoría activa:",err);
    if(estado)estado.textContent="No se pudo guardar la categoría activa: "+err.message;
    return false;
  });
}
function cargarCategoriaActivaNubeP() {
  if(modoDemo||_pilotoEnDireccion){_categoriaActivaRemotaListaP=true;return Promise.resolve();}
  var estado=document.getElementById("estadoCategoriasP");
  return fbJson(FB_ROOT+"/pilotos/"+encodeURIComponent(uid)+"/categoriaActiva.json?t="+Date.now(),{cache:"no-store"}).then(function(id){
    _categoriaActivaRemotaListaP=true;
    var canon=id?mxCategoriaId(id):"";
    if(canon&&mxCategoriaMeta(canon)){
      _categoriaActivaGuardadaP=canon;
      var moto=mxGar._s.motos[mxGar._s.idx]||{};
      if(idCategoriaActualP(moto)!==canon){
        if(mxGar._s.cfg.puedeCambiarCategoria && !mxGar._s.cfg.puedeCambiarCategoria()){
          _categoriaActivaBloqueadaP=true;
          if(estado)estado.textContent="Hay otra categoría activa guardada ("+(mxCategoriaMeta(canon).nombre||canon)+"); podrás cambiar al detener la sesión.";
          return;
        }
        mxGar.cambiarCategoria(canon);
      }
      return;
    }
    return guardarCategoriaActivaNubeP(idCategoriaActualP(mxGar._s.motos[mxGar._s.idx]||{}));
  }).catch(function(err){
    _categoriaActivaRemotaListaP=true;
    console.error("No se pudo leer la categoría activa:",err);
    if(estado)estado.textContent="No se pudo leer la categoría activa; se conserva la configuración local y puedes continuar. "+err.message;
    return false;
  });
}
function cambiarCategoriaPilotoP(id) {
  if(mxGar._s.cfg.puedeCambiarCategoria && mxGar._s.cfg.puedeCambiarCategoria())_categoriaActivaBloqueadaP=false;
  mxGar.cambiarCategoria(id);
}
function leerDatoLocalCategoriaP(clave, valorInicial) {
  try {
    var guardado=localStorage.getItem(clave);
    return guardado?JSON.parse(guardado):valorInicial;
  } catch(err) {
    console.error("No se pudo leer el estado local de categoría:",err);
    var estado=document.getElementById("estadoCategoriasP");
    if(estado)estado.textContent="No se pudo leer un registro local de categoría: "+err.message;
    return valorInicial;
  }
}
function guardarDatoLocalCategoriaP(clave, dato, aviso) {
  try {
    if(dato&&typeof dato==="object")dato.actualizadoTs=Date.now();
    localStorage.setItem(clave,JSON.stringify(dato));
    if(!modoDemo&&!_pilotoEnDireccion) {
      var base=estadoCategoriaLocalP(),tipo=clave.slice(base.length+1),categoria=idCategoriaActualP(mxGar._s.motos[mxGar._s.idx]||{});
      if(["rally","crawler","drift"].indexOf(tipo)>=0)fbJson(FB_ROOT+"/pilotos/"+encodeURIComponent(uid)+"/categorias/"+categoria+"/controlesDisciplina/"+tipo+".json",{
        method:"PUT",body:JSON.stringify(dato)
      }).catch(function(err){
        console.error("No se pudieron sincronizar los controles de disciplina:",err);
        if(aviso)aviso.textContent="Guardado localmente; no se pudo sincronizar con Firebase: "+err.message;
      });
    }
    return true;
  }
  catch(err) {
    console.error("No se pudo guardar el estado local de categoría:",err);
    if(aviso)aviso.textContent="No se pudo guardar: "+err.message;
    return false;
  }
}
function estadoCategoriaLocalP() {
  return "mxp_disciplina_"+uid+"_"+idCategoriaActualP(mxGar._s.motos[mxGar._s.idx]||{});
}
function cargarEstadoDisciplinaNubeP(tipo,categoria) {
  if(modoDemo||_pilotoEnDireccion)return Promise.resolve();
  var clave=categoria+":"+tipo;
  if(_disciplinaRemotaP[clave])return Promise.resolve();
  _disciplinaRemotaP[clave]=true;
  return fbJson(FB_ROOT+"/pilotos/"+encodeURIComponent(uid)+"/categorias/"+categoria+"/controlesDisciplina/"+tipo+".json?t="+Date.now(),{cache:"no-store"}).then(function(remoto){
    if(!remoto||typeof remoto!=="object")return;
    var prefijo="mxp_disciplina_"+uid+"_"+categoria+"_"+tipo,local=leerDatoLocalCategoriaP(prefijo,{});
    if((Number(remoto.actualizadoTs)||0)>(Number(local.actualizadoTs)||0)) {
      try {localStorage.setItem(prefijo,JSON.stringify(remoto));}
      catch(err){console.error("No se pudo aplicar el estado de disciplina descargado:",err);}
      if(idCategoriaActualP(mxGar._s.motos[mxGar._s.idx]||{})===categoria)pintarControlesDisciplinaP(mxGar._s.motos[mxGar._s.idx]||{});
    }
  }).catch(function(err){
    _disciplinaRemotaP[clave]=false;
    console.error("No se pudo cargar el estado de disciplina:",err);
    var estado=document.getElementById(tipo==="rally"?"estadoRallyP":tipo==="crawler"?"marcadorCrawlerP":"estadoDriftP");
    if(estado)estado.textContent="No se pudo cargar el estado de "+tipo+": "+err.message;
  });
}
function publicarSetupCategoriaP() {
  var estado=document.getElementById("estadoSetupPublicoP"), moto=mxGar._s.motos[mxGar._s.idx]||{};
  if(modoDemo){estado.textContent="Demostración: la publicación de setups está desactivada.";return;}
  if(!moto.setup){estado.textContent="No hay reglajes para publicar.";return;}
  var categoria=idCategoriaActualP(moto), registro={
    uid:uid,nombre:miNom,categoriaId:categoria,disc:moto.disc,modelo:moto.modelo||"",
    setup:mxFichaPublica(moto.setup,moto.disc),actualizadoTs:Date.now()
  };
  fbJson(FB_ROOT+"/setupsPublicos/"+categoria+"/"+encodeURIComponent(uid)+".json",{
    method:"PUT",body:JSON.stringify(registro)
  }).then(function(){
    estado.textContent="Setup publicado en "+(mxCategoriaMeta(categoria).nombre||categoria)+".";
    _categoriaSetupsCargadosP="";
    cargarSetupsPublicosCategoriaP(categoria);
  }).catch(function(err){
    console.error("No se pudo publicar el setup:",err);
    estado.textContent="No se pudo publicar el setup: "+err.message;
  });
}
function cargarSetupsPublicosCategoriaP(categoria) {
  var selector=document.getElementById("selSetupPublicoP");
  if(!selector)return Promise.resolve();
  if(modoDemo){selector.innerHTML='<option value="">Publicaciones bloqueadas en demo</option>';return Promise.resolve();}
  if(_categoriaSetupsCargadosP===categoria)return Promise.resolve();
  _categoriaSetupsCargadosP=categoria;
  selector.innerHTML='<option value="">Cargando setups de esta categoría…</option>';
  return fbJson(FB_ROOT+"/setupsPublicos/"+categoria+".json?t="+Date.now(),{cache:"no-store"}).then(function(datos){
    var entries=Object.keys(datos||{}).filter(function(pid){return datos[pid]&&pid!==uid;}).sort(function(a,b){
      return String((datos[a]||{}).nombre||a).localeCompare(String((datos[b]||{}).nombre||b),"es");
    });
    selector.innerHTML='<option value="">Selecciona un piloto</option>'+entries.map(function(pid){
      var d=datos[pid]||{};
      return '<option value="'+esc(pid)+'">'+esc(d.nombre||"Piloto")+" · "+esc(d.modelo||mxCategoriaMeta(categoria).nombre||categoria)+'</option>';
    }).join("");
    if(!entries.length)selector.innerHTML='<option value="">Aún no hay setups públicos</option>';
  }).catch(function(err){
    _categoriaSetupsCargadosP="";
    console.error("No se pudieron cargar los setups públicos:",err);
    selector.innerHTML='<option value="">No se pudieron cargar los setups</option>';
    document.getElementById("estadoSetupPublicoP").textContent="No se pudieron cargar los setups públicos: "+err.message;
  });
}
function compararSetupPublicoP() {
  var selector=document.getElementById("selSetupPublicoP"), resultado=document.getElementById("resultadoComparacionSetupP");
  var moto=mxGar._s.motos[mxGar._s.idx]||{}, categoria=idCategoriaActualP(moto), pid=selector&&selector.value;
  if(modoDemo){resultado.textContent="Demostración: comparación pública desactivada.";return;}
  if(!pid){resultado.textContent="Selecciona un piloto con setup publicado.";return;}
  fbJson(FB_ROOT+"/setupsPublicos/"+categoria+"/"+encodeURIComponent(pid)+".json?t="+Date.now(),{cache:"no-store"}).then(function(remoto){
    if(!remoto||!remoto.setup||!remoto.setup.ficha)throw new Error("El setup público ya no está disponible.");
    var actual=mxFichaPublica(moto.setup||{},moto.disc).ficha||{}, otro=remoto.setup.ficha, claves=Array.from(new Set(Object.keys(actual).concat(Object.keys(otro))));
    var filas=claves.filter(function(k){return String(actual[k]||"Sin especificar")!==String(otro[k]||"Sin especificar");});
    resultado.innerHTML='<b>Comparativa: '+esc(miNom)+' / '+esc(remoto.nombre||"Piloto")+'</b>'+
      (filas.length?'<div class="setup-compare-grid">'+filas.map(function(k){
        var grupo=mxFichaGrupos(moto.disc), campo=null;
        grupo.some(function(g){return g.campos.some(function(c){if(c.key===k){campo=c;return true;}return false;});});
        return '<div><b>'+esc(campo&&campo.label||k)+'</b><span>'+esc(actual[k]||"Sin especificar")+'</span><span>'+esc(otro[k]||"Sin especificar")+'</span></div>';
      }).join("")+'</div>':'<p>Los parámetros publicados coinciden con tu setup actual.</p>');
  }).catch(function(err){
    console.error("No se pudo comparar el setup:",err);
    resultado.textContent="No se pudo comparar el setup: "+err.message;
  });
}
function consejoTecnicoCategoriaP(categoria) {
  var consejos={
    mx:["Ajusta sag y rebote antes de endurecer la horquilla; cambia una variable cada tanda.","Compara presión, carcasa y desgaste del neumático con la temperatura de pista."],
    sm:["Comprueba temperatura y desgaste de los frenos después de cada tanda.","Valida el apoyo y la respuesta del amortiguador antes de tocar la geometría."],
    "1_5pista":["Registra presión y temperatura de neumáticos al entrar y salir de pista.","Cambia el avance o el damper de dirección de uno en uno y compara varias vueltas."],
    rally:["Ajusta diferenciales según agarre y consistencia del tramo, no por una sola vuelta.","Registra superficie y temperatura para comparar neumáticos entre tramos."],
    "1_8tt":["Ajusta aceite y pistón según velocidad de compresión y baches del circuito.","Cambia un diferencial cada vez y anota el comportamiento en entrada y salida."],
    "1_10tt":["Revisa altura y droop tras cada cambio de neumático o superficie.","Anota la motorización y el desarrollo para comparar temperaturas de ESC y motor."],
    "1_10touring":["Mide altura de chasis y convergencia antes de modificar el diferencial.","Ajusta neumáticos y aditivo de acuerdo con la temperatura de la moqueta o asfalto."],
    "1_10crawler":["Prioriza control a baja velocidad, reparto de pesos y articulación antes que velocidad.","Anota cada puerta y penalización para identificar dónde conviene corregir la línea."],
    "1_8gt":["Registra temperatura de motor/ESC y estado de neumáticos al final de cada tanda.","Ajusta caída y convergencia en pasos pequeños y compara estabilidad en curva."],
    "1_10drift":["Compara ángulo y consistencia entre tandas antes de cambiar Ackermann o toe.","Mantén presión y compuesto de neumáticos constantes durante la prueba comparativa."]
  };
  var lista=consejos[categoria]||consejos.mx, dia=Math.floor(Date.now()/86400000);
  return lista[dia%lista.length];
}
function alternarTramoRallyP() {
  var aviso=document.getElementById("estadoRallyP"),clave=estadoCategoriaLocalP()+"_rally",datos=leerDatoLocalCategoriaP(clave,{tramos:[],activo:null});
  var selector=document.getElementById("selTramoRallyP"),boton=document.getElementById("btnTramoRallyP"),ahora=Date.now();
  if(datos.activo){
    var transcurrido=Math.max(0,ahora-Number(datos.activo.inicioTs||ahora));
    datos.tramos=Array.isArray(datos.tramos)?datos.tramos:[];
    datos.tramos.push({tc:datos.activo.tc,inicioTs:datos.activo.inicioTs,finTs:ahora,tiempoMs:transcurrido});
    datos.activo=null;
    if(!guardarDatoLocalCategoriaP(clave,datos,aviso))return;
    aviso.textContent="Tramo "+datos.tramos[datos.tramos.length-1].tc+" registrado: "+(transcurrido/1000).toFixed(2)+" s.";
    boton.textContent="▶️ INICIAR TC";
    return;
  }
  datos.activo={tc:selector.value,inicioTs:ahora};
  if(!guardarDatoLocalCategoriaP(clave,datos,aviso))return;
  aviso.textContent="Cronómetro activo: "+datos.activo.tc+".";
  boton.textContent="⏹️ FINALIZAR TC";
}
function registrarSalidaPistaRallyP() {
  if(typeof registrarCaidaManualP!=="function")throw new Error("El registro de incidentes no está disponible.");
  registrarCaidaManualP();
  var aviso=document.getElementById("estadoRallyP");
  if(aviso)aviso.textContent="Salida de pista anotada como incidente de Rally.";
}
function registrarPenalizacionCrawlerP(puntos,motivo) {
  var aviso=document.getElementById("marcadorCrawlerP"),clave=estadoCategoriaLocalP()+"_crawler";
  var datos=leerDatoLocalCategoriaP(clave,{puertas:0,penalizacion:0,eventos:[]}),valor=Number(puntos);
  if(!Number.isFinite(valor)||!motivo)throw new Error("La penalización no es válida.");
  datos.puertas=Math.max(0,Number(datos.puertas)||0)+1;
  datos.penalizacion=Math.max(0,(Number(datos.penalizacion)||0)+valor);
  datos.eventos=Array.isArray(datos.eventos)?datos.eventos:[];
  datos.eventos.push({motivo:String(motivo).slice(0,40),puntos:valor,ts:Date.now()});
  if(guardarDatoLocalCategoriaP(clave,datos,aviso)&&aviso)
    aviso.textContent="Puertas: "+datos.puertas+" · Penalización: "+datos.penalizacion+" puntos.";
}
function guardarRolDriftP(valor) {
  var clave=estadoCategoriaLocalP()+"_drift",aviso=document.getElementById("estadoDriftP");
  if(["LEAD","CHASE"].indexOf(valor)<0)throw new Error("Rol de drift no válido.");
  var datos=leerDatoLocalCategoriaP(clave,{rol:"LEAD",valoracion:""});
  datos.rol=valor;
  if(guardarDatoLocalCategoriaP(clave,datos,aviso)&&aviso)aviso.textContent="Rol guardado: "+valor+".";
}
function guardarValoracionDriftP(valor) {
  var clave=estadoCategoriaLocalP()+"_drift",aviso=document.getElementById("estadoDriftP");
  if(valor!==""&&(!/^[1-5]$/.test(valor)))throw new Error("La valoración de drift debe estar entre 1 y 5.");
  var datos=leerDatoLocalCategoriaP(clave,{rol:"LEAD",valoracion:""});
  datos.valoracion=valor;
  if(guardarDatoLocalCategoriaP(clave,datos,aviso)&&aviso)aviso.textContent=valor?"Tanda valorada: "+valor+"/5.":"Valoración borrada.";
}
function pintarControlesDisciplinaP(moto) {
  var root=document.getElementById("disciplinaControlsP"),disc=String(moto.disc||"").toUpperCase();
  if(!root)return;
  var tipos={RALLY:"controlesRallyP",CRAWLER_1_10:"controlesCrawlerP",DRIFT_1_10:"controlesDriftP"};
  root.hidden=!tipos[disc];
  Object.keys(tipos).forEach(function(tipo){
    var panel=document.getElementById(tipos[tipo]);
    if(panel)panel.hidden=disc!==tipo;
  });
  if(disc==="RALLY"){
    cargarEstadoDisciplinaNubeP("rally",idCategoriaActualP(moto));
    var rally=leerDatoLocalCategoriaP(estadoCategoriaLocalP()+"_rally",{tramos:[],activo:null});
    var btn=document.getElementById("btnTramoRallyP"),estado=document.getElementById("estadoRallyP");
    if(btn)btn.textContent=rally.activo?"⏹️ FINALIZAR TC":"▶️ INICIAR TC";
    if(estado&&rally.activo)estado.textContent="Cronómetro activo: "+rally.activo.tc+".";
  }
  if(disc==="CRAWLER_1_10"){
    cargarEstadoDisciplinaNubeP("crawler",idCategoriaActualP(moto));
    var crawler=leerDatoLocalCategoriaP(estadoCategoriaLocalP()+"_crawler",{puertas:0,penalizacion:0});
    var marcador=document.getElementById("marcadorCrawlerP");
    if(marcador)marcador.textContent="Puertas: "+(Number(crawler.puertas)||0)+" · Penalización: "+(Number(crawler.penalizacion)||0)+" puntos.";
  }
  if(disc==="DRIFT_1_10"){
    cargarEstadoDisciplinaNubeP("drift",idCategoriaActualP(moto));
    var drift=leerDatoLocalCategoriaP(estadoCategoriaLocalP()+"_drift",{rol:"LEAD",valoracion:""});
    document.getElementById("selRolDriftP").value=drift.rol==="CHASE"?"CHASE":"LEAD";
    document.getElementById("selValoracionDriftP").value=String(drift.valoracion||"");
  }
}
function pintarShowroom() {
  var moto = mxGar._s.motos[mxGar._s.idx] || {}, vueltas = Number(moto.vtas) || 0, rango=mxGar.actualizarRango(), disc=String(moto.disc||"MX").toUpperCase();
  var selectorDemo=document.getElementById("selectorCategoriaDemo");
  var categoria=idCategoriaActualP(moto), categoriaNombre=mxCategoriaMeta(categoria).nombre||categoria;
  var esCoche=mxCategoriaMeta(disc).tipo==="coche";
  if(selectorDemo){selectorDemo.hidden=false;document.getElementById("categoriaDemo").value=categoria;document.getElementById("categoriaLabel").textContent=modoDemo?"🎮 Categoría de demostración":"+ Añadir categoría · "+categoriaNombre;}
  guardarCategoriaActivaNubeP(categoria);
  actualizarCabeceraPilotoP(rango);
  var hud = document.getElementById("showroomHud"), escena = document.getElementById("showroomEscena");
  if (!hud || !escena) return;
  escena.setAttribute("data-categoria",mxCategoriaDisc(disc));
  hud.innerHTML = '<div class="showroom-pilot">' + mxPlacaTv(moto.dorsal, moto) + '<strong>' + esc(miNom) + '</strong><span>' + esc(rango.rng) + '</span></div>' +
    '<div class="showroom-info">' + esc(moto.modelo || "Losi Promoto-MX") + ' · ' + esc(moto.disc || "MX") +
    (esCoche || disc==="PISTA_1_5" ? '<br>Superficie: '+esc((moto.setup && moto.setup.ficha && moto.setup.ficha.terreno)||"Sin especificar") : '<br>Cadena: ' + vueltas + '/40v · MS6X: ' + vueltas + '/100v')+'</div>';
  actualizarVisor3DP(moto);
  actualizarControlesTallerP();
  pintarControlesDisciplinaP(moto);
  var consejo=document.getElementById("consejoTecnicoP");
  if(consejo)consejo.textContent="💡 Consejo técnico del día · "+categoriaNombre+": "+consejoTecnicoCategoriaP(categoria);
  cargarSetupsPublicosCategoriaP(categoria);
  var resumen=document.getElementById("showroomSetup"), ficha=moto.setup && moto.setup.ficha || {};
  if(resumen) {
    var valor=function(k){return ficha[k] && ficha[k]!=="Sin especificar" ? String(ficha[k]) : "Sin especificar";};
    var neumatico=function(modelo,estado){var e=valor(estado);return valor(modelo)+(e!=="Sin especificar"?" · "+e:"");};
    var filas=[["MS6X",valor("ganancia")+(valor("ganancia")!=="Sin especificar"?" %":"")],["Drive Mode",valor("modo")],
      ["Piñón",valor("pinon")],["Punch ESC",valor("escPunch")],["Horquilla",valor("aceiteDel")],
      ["Amortiguador",valor("aceiteTras")],["Neumático delantero",neumatico("neumaticoDel","estadoNeumaticoDel")],
      ["Neumático trasero",neumatico("neumaticoTras","estadoNeumaticoTras")]];
    if(modoRally)filas=[["Diferencial delantero",valor("diferencialDel")],["Diferencial central",valor("diferencialCentral")],
      ["Diferencial trasero",valor("diferencialTras")],["Amortiguadores delanteros",valor("amortiguadorDel")],
      ["Amortiguadores traseros",valor("amortiguadorTras")],["Camber delantero / trasero",valor("camberDel")+" / "+valor("camberTras")],
      ["Toe delantero / trasero",valor("toeDel")+" / "+valor("toeTras")],["Altura al suelo",valor("alturaSuelo")],["Neumáticos",valor("neumaticos")]];
    if(disc==="PISTA_1_5")filas=[["Chasis",valor("chasis")],["Amortiguador de dirección",valor("damper")],
      ["Avance",valor("rake")],["Offset de tijas",valor("offset")],["Crash Bars",valor("crashBars")],
      ["Freno delantero",valor("frenoDel")],["Neumático delantero",valor("neumaticoDel")],["Neumático trasero",valor("neumaticoTras")]];
    if(disc==="TT_1_8" || disc==="TT_1_10")filas=[["Chasis",valor("chasis")],["Propulsión",valor("propulsion")],
      ["Diferencial delantero",valor("diferencialDel")],["Diferencial central",valor("diferencialCentral")],["Diferencial trasero",valor("diferencialTras")],
      ["Amortiguadores delanteros",valor("aceiteDel")],["Amortiguadores traseros",valor("aceiteTras")],
      ["Altura",valor("alturaSuelo")],["Droop",valor("droop")],["Neumáticos",valor("neumaticos")]];
    if(["MX","SM","RALLY","PISTA_1_5","TT_1_8","TT_1_10"].indexOf(disc)<0) {
      filas=mxFichaBloques(moto).reduce(function(resultado,grupo){
        return resultado.concat(grupo.campos.map(function(c){return [c.label,c.valor];}));
      },[]).slice(0,10);
    }
    resumen.innerHTML='<b>🔧 REGLAJES ACTIVOS</b><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:7px;margin-top:8px">'+
      filas.map(function(f){return '<div><span style="color:#aaa;font-size:10px">'+esc(f[0])+'</span><br><strong>'+esc(f[1])+'</strong></div>';}).join("")+'</div>';
  }
}

function verFotoFinish() {
  document.getElementById("modalFf").style.display = "flex"; document.getElementById("txtFfInfo").textContent = "Cargando ultimo Foto-Finish..."; document.getElementById("imgFf").src = "";
  var usaAmistosa = usarSalaAmistosa(), pils = usaAmistosa ? (amistosaCache.pilotos || {}) : (rootCache.pilotos || {});
  fbJson(usaAmistosa ? (rutaSalaAmistosa() + "/foto_finish.json") : FB_FF).then(function(ff) {
    if (!ff || !ff.img) { document.getElementById("txtFfInfo").textContent = "Aun no hay Foto-Finish."; return; }
    document.getElementById("imgFf").src = ff.img;
    var nomP = (ff.pid && pils[ff.pid]) ? pils[ff.pid].nombre : (ff.modo === "TODO" ? "Cualquier moto" : "Paso en meta");
    document.getElementById("txtFfInfo").textContent = (ff.antNom || "Meta") + " • " + nomP + " • Paso " + new Date(ff.ts).toLocaleTimeString("es-ES") +
      (ff.tsCaptura ? " • Foto " + Math.max(0,Number(ff.retrasoCapturaMs)||0) + " ms después del paso" : "");
  }).catch(function(){ document.getElementById("txtFfInfo").textContent = "Sin foto."; });
}

function asegurarPilotoLocal(ah) {
  if (!rootCache.pilotos) rootCache.pilotos = {};
  if (!rootCache.pilotos[uid]) {
    var dor = mxGar.getDorsal();
    rootCache.pilotos[uid] = { nombre: miNom, dorsal: dor, vueltas: 0, ultimaMs: 0, mejorMs: 0, tsUltimoPaso: 0, sensorOk: false, eliminado: false, enPista: true, tsActivo: ah || ahoraSrv() };
    fetch(FB + "/pilotos/" + uid + ".json", { method: "PUT", body: JSON.stringify(rootCache.pilotos[uid]) }).catch(function(){});
  }
  return rootCache.pilotos[uid];
}

function inscribirPilotoAuto() {
  if (_inscripcionPendienteP || _pilotoCerrandoP) return Promise.resolve();
  _inscripcionPendienteP = true;
  var aviso=document.getElementById("presenciaPiloto");
  var espera=setTimeout(function(){
    aviso.firstChild.textContent="Conectando con Firebase para inscribir al piloto. Si tarda, comprueba la conexión.";
    aviso.style.display="block";
  },2000);
  return mxInscribirPiloto(FB, uid, miNom, mxGar.getDorsal()).then(function(ex) {
    _pilotoInscritoP = true;
    if (_pilotoCerrandoP || document.visibilityState !== "visible") {
      actualizarSenalPiloto(false);
      if (_pilotoCerrandoP) return;
    }
    if (_soloIndividual) return;
    _ultVtasSinc = Number(ex.vueltas || 0);
    if (!rootCache.pilotos) rootCache.pilotos = {};
    rootCache.pilotos[uid] = ex;
    document.getElementById("presenciaPiloto").style.display = "none";
    try { mxGar.subirNube(); }
    catch(err) {
      console.error("Piloto inscrito; no se pudieron preparar los reglajes para sincronizar:",err);
      var estado=document.getElementById("gEstadoSetup");
      if(estado)estado.textContent="Piloto inscrito, pero no se pudieron sincronizar los reglajes: "+err.message;
    }
  }).catch(function(err){
    console.error("No se pudo inscribir al piloto:", err);
    document.getElementById("lblDeltaVivo").textContent = "❌ No se pudo inscribir al piloto: " + err.message;
    aviso.firstChild.textContent="❌ No se pudo inscribir al piloto: "+err.message+". Reintentando; comprueba el circuito y la conexión.";
    aviso.style.display="block";
  }).finally(function(){clearTimeout(espera);_inscripcionPendienteP=false;});
}

function rutaSalaAmistosa() { return FB_ROOT + "/amistosas/" + circId + "/" + amistosaId; }
var _pilotoAntenasObservadas = {}, _amistosaAntenasObservadas = {};
function evaluarChecklistSalidaP(ants, pilotos, sala, garaje) {
  var meta = (ants || {}).ant_1;
  var registro = ants === amistosaCache.antenas ? _amistosaAntenasObservadas : _pilotoAntenasObservadas;
  var metaEnVivo = mxAntenaVideoEnVivo(registro, "ant_1", meta);
  var metaLista = metaEnVivo && meta.calibrada === true;
  var activos = ordenarPilotos(pilotos || {}, Object.assign({}, sala || {}, {monitor:null}), ants !== amistosaCache.antenas).filter(function(p){ return p.activo; });
  var firmas = garaje || {}, modo = (sala && sala.modoDet) || "TODO";
  var modoIdentificacion = modo === "TODO" || modo === "RADAR" ? "HIBRIDO" : modo;
  var sinFirma = activos.filter(function(p) {
    return !mxTieneFirmaParaModo(firmas[p.id], modoIdentificacion, sala && sala.nColores);
  });
  var faltan = [];
  if (!metaEnVivo) faltan.push("la cámara Meta no transmite fotogramas");
  if (!metaLista) faltan.push("la pista Meta no está calibrada");
  if (!activos.length) faltan.push("no hay pilotos activos");
  if (sinFirma.length) faltan.push("faltan firmas de color para " + sinFirma.map(function(p){return p.nombre;}).join(", "));
  return { metaLista: metaLista, completo: faltan.length === 0, faltan: faltan };
}
function direccionOficialActiva() {
  var s = rootCache.sala || {};
  return !!(s.dirTs && Math.abs(ahoraSrv() - Number(s.dirTs)) < 30000);
}
function usarSalaAmistosa() {
  return !!(amistosaId && amistosaCache && amistosaCache.status === "ACTIVE");
}
function pedirPosicionAmistosa() {
  return new Promise(function(resolve) {
    if (!navigator.geolocation || location.protocol === "file:") { resolve(null); return; }
    navigator.geolocation.getCurrentPosition(function(pos) {
      resolve({ lat: Math.round(pos.coords.latitude * 1000) / 1000, lon: Math.round(pos.coords.longitude * 1000) / 1000 });
    }, function(){ resolve(null); }, { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 });
  });
}
function distanciaAmistosaMetros(a, b) {
  var rad = Math.PI / 180, lat1 = Number(a.lat) * rad, lat2 = Number(b.lat) * rad;
  var dLat = (Number(b.lat) - Number(a.lat)) * rad, dLon = (Number(b.lon) - Number(a.lon)) * rad;
  var h = Math.min(1, Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2));
  return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
function escribirSalaAmistosa(url, method, data) {
  return fetch(url, { method: method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).then(function(r) {
    if (!r.ok) throw new Error("HTTP " + r.status + " al guardar la sala amistosa");
    return r;
  });
}
function claveDiaAmistosa(ts) {
  var d = new Date(Number(ts) || Date.now());
  return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
}
function perfilColorAmistoso(g) {
  g = g || {};
  return {
    disc: g.disc || "MX", dorsal: g.dorsal || "1", modelo: g.modelo || "",
    colores: Array.isArray(g.colores) ? g.colores.map(function(c) { c = c || {}; return { hex: c.hex || "", nom: c.nom || "", tipo: c.tipo || "" }; }) : [],
    firmasWarmup: g.firmasWarmup || {}, firmasVivo: g.firmasVivo || {},
    setupTxt: g.setupTxt || "", setup: g.setup ? mxFichaPublica(g.setup,g.disc) : null
  };
}
function obtenerPerfilColorAmistoso() {
  return fbJson(FB + "/garaje/" + uid + ".json").then(function(g) {
    if (g) {
      if (!rootCache.garaje) rootCache.garaje = {};
      rootCache.garaje[uid] = g;
    }
    return perfilColorAmistoso(g || (rootCache.garaje || {})[uid]);
  });
}
function perfilPilotoAmistoso(p) {
  p = p || {};
  return {
    nombre: p.nombre || miNom, dorsal: p.dorsal || mxGar.getDorsal(),
    vueltas: 0, ultimaMs: 0, mejorMs: 0, tsUltimoPaso: 0, sensorOk: false, eliminado: false,
    enPista: true, tsActivo: ahoraSrv()
  };
}
function mostrarErrorSalaAmistosa(err) {
  console.error("Sala amistosa:", err);
  alert("No se pudo completar la acción de la sala amistosa. " + (err && err.message ? err.message : "Comprueba la conexión e inténtalo de nuevo."));
}
function verSetupSala(pid) {
  var datos = usarSalaAmistosa() ? amistosaCache : rootCache;
  var p = (datos.pilotos || {})[pid] || {}, g = (datos.garaje || {})[pid] || {};
  document.getElementById("mSetTitP").textContent = "🏍️ #" + (p.dorsal || g.dorsal || "--") + " " + (p.nombre || "Piloto");
  document.getElementById("mSetBodyP").innerHTML = "<b>Moto:</b> " + esc(g.modelo || "Losi Promoto-MX") + "<br><b>Mejor vuelta:</b> " + fmt(p.mejorMs) + " (" + (Number(p.vueltas) || 0) + "v)" + mxFichaHtml(g);
  if(!modoDemo && typeof mxTelemetriaPublica!=="undefined"){
    var boton=document.createElement("button");boton.type="button";boton.textContent="📡 VER TELEMETRÍA EN VIVO";
    boton.onclick=function(){mxTelemetriaPublica.abrir(pid);};document.getElementById("mSetBodyP").appendChild(boton);
  }
  document.getElementById("modalSetupP").style.display = "flex";
}

function mostrarErrorCargaSalasAmistosas(err) {
  console.error("No se pudieron cargar las salas amistosas:", err);
  var lista = document.getElementById("listaSalasAmistosas");
  if (!lista) return;
  var detalle = err && err.message ? err.message : "";
  lista.style.color = "#ff6b6b";
  lista.textContent = /HTTP 401|HTTP 403/.test(detalle)
    ? "El servicio de salas amistosas no tiene permiso de lectura en Firebase (" + detalle + ")."
    : "No se pudieron cargar las salas amistosas. Comprueba la conexión e inténtalo de nuevo.";
}

function refrescarSalasAmistosas() {
  var lista = document.getElementById("listaSalasAmistosas");
  if (lista) lista.textContent = "Buscando salas activas...";
  fbJson(FB_ROOT + "/amistosas/" + circId + ".json?t=" + Date.now()).then(function(rooms) {
    var activas = Object.keys(rooms || {}).map(function(id) { return { id: id, room: rooms[id] || {} }; })
      .filter(function(x) { return x.room.status === "ACTIVE" && /^\d{4}$/.test(x.id); })
      .sort(function(a, b) { return Number(b.room.createdAt || 0) - Number(a.room.createdAt || 0); });
    if (!lista) return;
    lista.innerHTML = activas.length ? activas.map(function(x) {
      var r = x.room, n = Object.keys(r.pilotos || {}).length;
      return '<div class="box-sub" style="margin-top:5px"><b style="color:#ffc107">' + esc(r.hostName || "Organizador") + '</b> · ' + n + ' piloto(s) · ' +
        esc((r.sala && r.sala.modoJuego) || "NORMAL") + '<button onclick="vibrar();unirseSalaAmistosa(\'' + esc(x.id) + '\',false)" style="width:100%;margin-top:5px;background:#25303b;color:#20c997;padding:8px">UNIRSE A ESTA SALA</button></div>';
    }).join("") : '<div style="font-size:11px;color:#999;margin-top:6px">No hay salas activas en este circuito. Puedes crear una o unirte con el código de cuatro cifras.</div>';
  }).catch(mostrarErrorCargaSalasAmistosas);
}

function crearSalaAmistosa() {
  if (amistosaId) { alert("Ya estás dentro de una sala amistosa."); return; }
  var crear = function(pos) {
    var codigo = String(Math.floor(1000 + Math.random() * 9000));
    fbJson(FB_ROOT + "/amistosas/" + circId + "/" + codigo + ".json").then(function(existing) {
      if (existing) { crear(pos); return; }
      return Promise.all([obtenerPerfilColorAmistoso(), fbJson(FB + "/sala.json?t=" + Date.now())]).then(function(datos) {
        var gar = datos[0], config = datos[1] || {};
        var ah = ahoraSrv(), yo = perfilPilotoAmistoso((rootCache.pilotos || {})[uid]);
        var room = {
          status: "ACTIVE", code: codigo, circuitId: circId, circuitName: circNom,
          hostUid: uid, hostName: miNom, createdAt: ah, updatedAt: ah, location: pos,
          sala: { estado: "ESPERA", modoJuego: "NORMAL", modoDet: "GAR", duracionMin: 10, minLapSec: mxMinLapValido(config.minLapConfiguradoSec) ? Number(config.minLapConfiguradoSec) : (mxMinLapValido(config.minLapSec) ? Number(config.minLapSec) : mxMinLapLocal(circId)), tsInicio: 0, tsCuenta: 0 },
          pilotos: {}, garaje: {}, antenas: {}, rolesAntena: {}, eventos: {}, resultados: {}
        };
        room.pilotos[uid] = yo; room.garaje[uid] = gar;
        return escribirSalaAmistosa(FB_ROOT + "/amistosas/" + circId + "/" + codigo + ".json", "PUT", room).then(function() {
          entrarSalaAmistosaLocal(codigo, room);
          document.getElementById("inpCodigoAmistosa").value = "";
          if (!gar.colores.length) alert("Sala creada. Añade y guarda tu firma de color en el Garaje para que las cámaras puedan reconocerte. Código: " + codigo);
          else if (!pos) alert("Sala creada. Comparte en voz alta el código " + codigo + " para que puedan unirse sin GPS.");
          else alert("Sala creada. Los pilotos a menos de 3 km podrán encontrarla; comparte también el código " + codigo + " como alternativa.");
        });
      });
    }).catch(mostrarErrorSalaAmistosa);
  };
  pedirPosicionAmistosa().then(crear);
}

function unirseSalaAmistosa(codigo, codigoManual) {
  var input = document.getElementById("inpCodigoAmistosa");
  if (typeof codigoManual === "undefined") codigoManual = !codigo && !!(input && input.value.trim());
  var code = String(codigo || (input && input.value) || "").replace(/\D/g, "").slice(0, 4);
  var entrar = function(pos, room) {
    var local = room.location;
    if (local && pos && distanciaAmistosaMetros(local, pos) > 3000) {
      alert("Esta sala está a más de 3 km. Solo puedes unirte desde el circuito.");
      return;
    }
    if ((!local || !pos) && !codigoManual) {
      var confirmado = prompt("No se pudo comprobar la ubicación. Introduce el código de 4 cifras que se comparte en el paddock:");
      if (String(confirmado || "").replace(/\D/g, "") !== code) { alert("Código de sala incorrecto."); return; }
    }
    if (room.circuitId !== circId || room.status !== "ACTIVE") { alert("La sala ya no está activa en este circuito."); return; }
    obtenerPerfilColorAmistoso().then(function(garage) {
      var existing = (room.pilotos || {})[uid], source = existing || (rootCache.pilotos || {})[uid] || {};
      var member = existing ? Object.assign({}, existing, { enPista: true, tsActivo: ahoraSrv() }) : perfilPilotoAmistoso(source);
      var path = FB_ROOT + "/amistosas/" + circId + "/" + code;
      return Promise.all([
        escribirSalaAmistosa(path + "/pilotos/" + uid + ".json", "PUT", member),
        escribirSalaAmistosa(path + "/garaje/" + uid + ".json", "PUT", garage)
      ]).then(function() {
        room.pilotos = room.pilotos || {}; room.pilotos[uid] = member;
        room.garaje = room.garaje || {}; room.garaje[uid] = garage;
        entrarSalaAmistosaLocal(code, room);
        if (input) input.value = "";
        if (!garage.colores.length) alert("Te has unido, pero las cámaras no podrán reconocerte hasta que guardes una firma de color en el Garaje.");
      });
    }).catch(mostrarErrorSalaAmistosa);
  };
  if (!/^\d{4}$/.test(code)) { alert("Introduce un código válido de cuatro cifras."); return; }
  fbJson(FB_ROOT + "/amistosas/" + circId + "/" + code + ".json").then(function(room) {
    if (!room || room.status !== "ACTIVE" || room.circuitId !== circId) { alert("No existe una sala activa con ese código en este circuito."); return; }
    pedirPosicionAmistosa().then(function(pos) { entrar(pos, room); });
  }).catch(mostrarErrorSalaAmistosa);
}

function entrarSalaAmistosaLocal(code, room) {
  amistosaId = code; amistosaCache = room || {}; _amRadarPaso = null; _amistosaAntenasObservadas = {};
  mxRegistrarAntenas(_amistosaAntenasObservadas, amistosaCache.antenas);
  localStorage.setItem("mxp_sala_amistosa_" + circId, code);
  conectarSseAmistosa(); renderSalaAmistosa(); pintarSalaUI();
}
function recuperarSalaAmistosa() {
  var code = localStorage.getItem("mxp_sala_amistosa_" + circId) || "";
  if (!/^\d{4}$/.test(code)) { refrescarSalasAmistosas(); return; }
  fbJson(FB_ROOT + "/amistosas/" + circId + "/" + code + ".json").then(function(room) {
    if (!room || room.status === "CLOSED" || room.status === "DELETED") {
      localStorage.removeItem("mxp_sala_amistosa_" + circId);
      refrescarSalasAmistosas(); return;
    }
    amistosaId = code; amistosaCache = room; _amistosaAntenasObservadas = {};
    mxRegistrarAntenas(_amistosaAntenasObservadas, amistosaCache.antenas);
    if (room.status === "ACTIVE" || room.status === "FINISHED") conectarSseAmistosa();
    renderSalaAmistosa(); pintarSalaUI();
  }).catch(mostrarErrorCargaSalasAmistosas);
}
function conectarSseAmistosa() {
  if (_esAmistosa) try { _esAmistosa.close(); } catch (e) {}
  _esAmistosa = null;
  if (!amistosaId || document.visibilityState !== "visible") return;
  try {
    _esAmistosa = new EventSource(rutaSalaAmistosa() + ".json");
    var onSse = function(e) {
      try {
        var m = JSON.parse(e.data); if (!m || !m.path) return;
        if (m.path === "/") amistosaCache = m.data || {};
        else applySsePatch(amistosaCache, m.path, m.data, e.type === "put");
        if (m.path === "/" || m.path.indexOf("/antenas") === 0) mxRegistrarAntenas(_amistosaAntenasObservadas, amistosaCache.antenas);
        mxEventosOrdenados(amistosaCache.eventos).forEach(function(ev){
          if(ev.pilotoUid===uid && ev.antId!=="radar" && ev.antId!=="radar_a" && ev.antId!=="radar_b" && !/^sector_\d+$/.test(ev.antId) &&
             Math.abs(ahoraSrv()-Number(ev.ts))<5000)avisarPasoMetaP(ev.ts);
          if(uid===amistosaCache.hostUid)manejarEventoSalaAmistosa(ev);
        });
            sincronizarHistorialAmistosoLocal();
        renderSalaAmistosa(); pintarSalaUI();
      } catch (e2) { console.error("Actualización de sala amistosa inválida:", e2); }
    };
    _esAmistosa.addEventListener("put", onSse); _esAmistosa.addEventListener("patch", onSse);
    _esAmistosa.onerror = function() { if (_esAmistosa && _esAmistosa.readyState === 2) setTimeout(conectarSseAmistosa, 2500); };
  } catch (err) { mostrarErrorSalaAmistosa(err); }
}

function manejarEventoSalaAmistosa(ev) {
  if (!amistosaId || uid !== amistosaCache.hostUid || !ev || !ev.ts || !ev.antId) return;
  var sala = amistosaCache.sala || {};
  var heatActual=String(sala.heatId||sala.tsInicio||""), heatEvento=String(ev.sesionAmistosa||heatActual);
  var key = ev.antId + ":" + ev.ts;
  if (_amEventosVistos[key]) return;
  _amEventosVistos[key] = true;
  var ts = Number(ev.ts), ahora = ahoraSrv();
  if (ev.antId === "radar_a" || ev.antId === "radar_b") {
    procesarRadarIndependienteAmistoso(ev, sala);
    return;
  }
  if (ev.sesionWarmup && sala.warmupMonitor && ev.sesionWarmup === sala.warmupMonitor.id) {
    if (ev.pilotoUid && (amistosaCache.pilotos || {})[ev.pilotoUid])
      return mxMonitor.registrarWarmup(rutaSalaAmistosa(), ev, amistosaCache.pilotos[ev.pilotoUid], (Number(sala.minLapSec) || 5) * 1000)
        .catch(function(err) { delete _amEventosVistos[key]; mostrarErrorSalaAmistosa(err); });
    return;
  }
  if(heatEvento!==heatActual) {
    if(amistosaCache.resultados&&amistosaCache.resultados[heatEvento])encolarPasoTardioAmistoso(ev,heatEvento);
    return;
  }
  var resultadoCerrado=(amistosaCache.resultados||{})[heatEvento];
  if(resultadoCerrado) {
    if(ts>=Number(resultadoCerrado.inicio||0)&&ts<Number(resultadoCerrado.corte||resultadoCerrado.final||0))encolarPasoTardioAmistoso(ev,heatEvento);
    return;
  }
  if (Math.abs(ahora - ts) > 8000 && !(sala.estado === "EN_CURSO" && ts >= Number(sala.tsInicio) && ts <= ahora + 5000)) return;
  if ((amistosaCache.sala || {}).estado === "RADAR") {
    procesarPasoRadarAmistoso(ev);
    return;
  }
  if (ev.pilotoUid && amistosaCache.pilotos && amistosaCache.pilotos[ev.pilotoUid]) {
    _amColaPasos.push({ ev:ev, salaId:amistosaId });
    procesarColaPasosAmistosa();
  }
}
function procesarColaPasosAmistosa() {
  if (_amProcesandoPaso || !_amColaPasos.length) return;
  var paso = _amColaPasos[0];
  if (!usarSalaAmistosa() || amistosaId !== paso.salaId || uid !== amistosaCache.hostUid) {
    avisarPasoAmistoso(new Error("Hay pasos pendientes; vuelve a abrir la sala del organizador."));
    setTimeout(procesarColaPasosAmistosa, 2000); return;
  }
  if ((amistosaCache.sala || {}).estado === "FINISHED") {
    avisarPasoAmistoso(new Error("La manga terminó antes de guardar todos los pasos pendientes."));
    return;
  }
  _amProcesandoPaso = true;
  Promise.resolve().then(function() {
    return registrarVueltaAmistosa(paso.ev.pilotoUid, Number(paso.ev.ts), false);
  }).then(function() {
    _amColaPasos.shift(); _amProcesandoPaso = false; procesarColaPasosAmistosa();
  }).catch(function(err) {
    avisarPasoAmistoso(err); _amProcesandoPaso = false;
    setTimeout(procesarColaPasosAmistosa, 2000);
  });
}
function avisarPasoAmistoso(err) {
  console.error("Paso amistoso pendiente:", err);
  var aviso = document.getElementById("lblDeltaVivo");
  if (aviso) aviso.textContent = "❌ Paso amistoso pendiente: " + err.message;
}

function renderSalaAmistosa() {
  var entry = document.getElementById("amRoomEntry"), panel = document.getElementById("amRoomPanel");
  var sub = document.getElementById("amLegacyControls");
  if (!entry || !panel) return;
  var joined = !!amistosaId;
  entry.style.display = joined ? "none" : "block";
  panel.style.display = joined ? "block" : "none";
  if (sub) sub.style.display = joined ? "none" : "block";
  if (!joined) return;
  var room = amistosaCache || {}, sala = room.sala || {}, host = uid === room.hostUid;
  document.getElementById("lblSalaAmistosa").textContent = "🏁 SALA " + amistosaId + " · " + (host ? "ERES EL ORGANIZADOR" : ("ORGANIZA " + (room.hostName || "PILOTO")));
  var status = sala.estado || "ESPERA";
  document.getElementById("lblEstadoAmistosa").textContent = "Estado: " + status + " · " + (sala.modoJuego || "NORMAL") +
    (Number(sala.duracionMin) ? " · " + sala.duracionMin + " min" : " · libre");
  var pilots = room.pilotos || {}, gar = room.garaje || {};
  var roster = Object.keys(pilots).map(function(id) {
    var p = pilots[id], g = gar[id] || {}, active = p.enPista !== false && Math.abs(ahoraSrv() - Number(p.tsActivo || 0)) < 25000;
    return (active ? "🟢 " : "⚪ ") + (Number(p.vueltas || 0) ? (p.vueltas + "v ") : "") + "#" + esc(p.dorsal || g.dorsal || "--") + " " + esc(p.nombre || "Piloto") + renderSwatches(g);
  });
  document.getElementById("listaPilotosAmistosa").innerHTML = roster.length ? roster.join("<br>") : "Esperando pilotos...";
  var controls = document.getElementById("amOrganizerControls");
  controls.style.display = host && room.status === "ACTIVE" ? "block" : "none";
  if (host) {
    var mode = document.getElementById("selModoAmistosa"), duration = document.getElementById("selDuracionAmistosa");
    var minLap = document.getElementById("minLapAmistosa");
    if (minLap && document.activeElement !== minLap && !guardandoMinLapAmistosa) minLap.value = String(mxMinLapValido(sala.minLapSec) ? Number(sala.minLapSec) : mxMinLapLocal(circId));
    if (document.activeElement !== mode) mode.value = sala.modoJuego || "NORMAL";
    if (document.activeElement !== duration) duration.value = String(Number(sala.duracionMin) || 0);
    var radarDist = document.getElementById("inpRadarDistAm"), radarBtn = document.getElementById("btnRadarAmistoso");
    if (radarDist && document.activeElement !== radarDist) radarDist.value = String(Number(sala.radarDist) || 4);
    if (radarDist) radarDist.disabled = !!sala.radarActivo || status === "RADAR";
    if (radarBtn) {
      radarBtn.textContent = sala.radarActivo || status === "RADAR" ? "⏹ DETENER RADAR" : "📡 ACTIVAR RADAR";
      radarBtn.disabled = false;
    }
    var tray = document.getElementById("amWarmupTray");
    if (tray) tray.style.display = "block";
    refrescarCapturasWarmupAmistosa();
  }
  else {
    var trayNoHost = document.getElementById("amWarmupTray");
    if (trayNoHost) trayNoHost.style.display = "none";
  }
  var radarStatus = document.getElementById("amRadarStatus"), radarKmh = Number(sala.radarLastKmh || 0), radarMax = Number(sala.radarMaxKmh || 0);
  if (radarStatus) {
    if (sala.radarActivo || status === "RADAR") {
      radarStatus.textContent = radarKmh > 0
        ? "📡 RADAR ACTIVO · " + radarKmh.toFixed(1) + " km/h · MÁX " + radarMax.toFixed(1) + " km/h"
        : "📡 RADAR ACTIVO · Esperando Radar A y B";
      radarStatus.style.color = "#63e6be";
    } else if (radarKmh > 0) {
      radarStatus.textContent = "📡 ÚLTIMA VELOCIDAD · " + radarKmh.toFixed(1) + " km/h · MÁX " + radarMax.toFixed(1) + " km/h";
      radarStatus.style.color = "#ffc107";
    } else {
      radarStatus.textContent = "📡 Radar amistoso desactivado";
      radarStatus.style.color = "#ffc107";
    }
  }
  mxPintarRadarMediciones(document.getElementById("amRadarMediciones"), sala);
  var roles = room.rolesAntena || {};
  document.getElementById("amUltimoResultado").innerHTML =
    "Meta: " + (roles.ant_1 && Math.abs(ahoraSrv() - Number(roles.ant_1.ts || 0)) < 15000 ? "🟢 conectada" : "⚪ libre") +
    " · Refuerzo: " + (roles.ant_2 && Math.abs(ahoraSrv() - Number(roles.ant_2.ts || 0)) < 15000 ? "🟢 conectada" : "⚪ libre") +
    " · Radar A: " + (roles.radar_a && Math.abs(ahoraSrv() - Number(roles.radar_a.ts || 0)) < 15000 ? "🟢 conectado" : "⚪ libre") +
    " · Radar B: " + (roles.radar_b && Math.abs(ahoraSrv() - Number(roles.radar_b.ts || 0)) < 15000 ? "🟢 conectado" : "⚪ libre");
  if (sala.estado === "FINISHED" && sala.resultadoId && room.resultados && room.resultados[sala.resultadoId]) {
    var result = room.resultados[sala.resultadoId];
    document.getElementById("amUltimoResultado").innerHTML += "<br><b style='color:#ffc107'>🏁 RESULTADO AMISTOSO GUARDADO</b><br>" +
      (result.res || []).map(function(r) { return esc(mxCategoriaParticipante(r))+" · "+(Number(r.posicion)||"—") + "º " + esc(r.nombre) + " · " + (r.vueltas || 0) + "v · " + fmt(r.mejorMs); }).join("<br>");
  }
}

function refrescarCapturasWarmupAmistosa() {
  if (!usarSalaAmistosa() || uid !== amistosaCache.hostUid) return;
  fbJson(rutaSalaAmistosa() + "/warmup_capturas.json?t=" + Date.now()).then(function(data) {
    _amWarmupCapturas = data || {};
    pintarCapturasWarmupAmistosa();
  }).catch(function(){});
}
function pintarCapturasWarmupAmistosa() {
  var el = document.getElementById("listaCapturasWarmupAmistosa");
  if (!el) return;
  var pilots = amistosaCache.pilotos || {}, garage = amistosaCache.garaje || {};
  var opts = Object.keys(pilots).filter(function(k){ return pilots[k] && pilots[k].nombre; }).map(function(k){
    return '<option value="' + esc(k) + '">#' + esc(pilots[k].dorsal || "1") + " " + esc(pilots[k].nombre) + '</option>';
  }).join("");
  var keys = Object.keys(_amWarmupCapturas).sort(function(a,b){ return (_amWarmupCapturas[b].ts || 0) - (_amWarmupCapturas[a].ts || 0); });
  el.innerHTML = keys.length ? keys.map(function(k) {
    var c = _amWarmupCapturas[k] || {}, swatches = (c.colores || []).map(function(cl){
      return '<span style="display:inline-block;width:14px;height:14px;border-radius:3px;border:1px solid #fff;background:' + esc(cl.hex || "#fff") + ';margin-right:3px"></span>';
    }).join("");
    return '<div class="pad-card" style="padding:6px;margin-bottom:6px"><div style="font-size:10px;color:#0dcaf0">' + esc(c.antNom || c.antId || "ANTENA") + ' · ' + new Date(c.ts || Date.now()).toLocaleTimeString("es-ES") + '</div>' +
      (c.img ? '<img src="' + c.img + '" style="height:90px">' : "") +
      '<div>' + swatches + ' <b style="color:#ffc107">' + esc(c.colorNom || "") + '</b></div>' +
      '<select id="selAmCap_' + esc(k) + '" style="margin:5px 0;padding:6px">' + (opts || '<option value="">Sin pilotos</option>') + '</select>' +
      '<div class="grid2"><button onclick="asignarCapturaWarmupAmistosa(\'' + esc(k) + '\')" style="background:#20c997;color:#000;padding:6px;font-size:10px">ASIGNAR FIRMA</button><button onclick="descartarCapturaWarmupAmistosa(\'' + esc(k) + '\')" style="background:#3a1c1c;color:#ff6b6b;padding:6px;font-size:10px">DESCARTAR</button></div></div>';
  }).join("") : '<div style="color:#777;font-size:11px">Sin capturas.</div>';
}
function asignarCapturaWarmupAmistosa(k) {
  var c = _amWarmupCapturas[k], sel = document.getElementById("selAmCap_" + k), pUid = sel ? sel.value : "";
  if (!c || !pUid) { alert("Selecciona un piloto."); return; }
  if (!Array.isArray(c.colores) || !c.colores.length) { alert("Esta captura no contiene un color válido."); return; }
  var aid = c.antId === "ant_2" ? "ant_2" : "ant_1";
  var gar = amistosaCache.garaje || {}, actual = (gar[pUid] && gar[pUid].firmasWarmup) || {};
  var arr = Array.isArray(actual[aid]) ? actual[aid].slice() : [];
  arr.push({ ts:c.ts || ahoraSrv(), colores:c.colores }); if (arr.length > 6) arr = arr.slice(-6);
  escribirSalaAmistosa(rutaSalaAmistosa() + "/garaje/" + pUid + "/firmasWarmup/" + aid + ".json", "PUT", arr).then(function(){
    descartarCapturaWarmupAmistosa(k); mxHablar("Captura Warm-Up asignada", vozP);
  }).catch(mostrarErrorSalaAmistosa);
}
function descartarCapturaWarmupAmistosa(k) {
  delete _amWarmupCapturas[k];
  escribirSalaAmistosa(rutaSalaAmistosa() + "/warmup_capturas/" + k + ".json", "DELETE", null).then(pintarCapturasWarmupAmistosa).catch(function(){});
}
function limpiarCapturasWarmupAmistosa() {
  if (!confirm("¿Vaciar todas las capturas Warm-Up?")) return;
  escribirSalaAmistosa(rutaSalaAmistosa() + "/warmup_capturas.json", "DELETE", null).then(function(){ _amWarmupCapturas = {}; pintarCapturasWarmupAmistosa(); }).catch(mostrarErrorSalaAmistosa);
}

function asegurarOrganizadorAmistoso() {
  if (!usarSalaAmistosa()) { alert("La sala amistosa no está activa."); return false; }
  if (uid !== amistosaCache.hostUid) { alert("Solo el organizador puede cambiar la manga."); return false; }
  return true;
}
function procesarRadarIndependienteAmistoso(ev, sala) {
  var inicio = Number(sala.radarInicioTs) || 0, ts = Number(ev.ts);
  if (!sala.radarActivo || ts < inicio || Math.abs(ahoraSrv() - ts) > 15000) return;
  if (_amRadarInicio !== inicio) {
    if (_amRadarIndependiente.timer) clearTimeout(_amRadarIndependiente.timer);
    _amRadarIndependiente = {}; _amRadarInicio = inicio;
  }
  var salaId = amistosaId, base = rutaSalaAmistosa();
  mxRadarEncolar(_amRadarIndependiente, ev, sala.radarDist, function(medicion) {
    if (amistosaId !== salaId || uid !== amistosaCache.hostUid) return;
    var piloto = (amistosaCache.pilotos || {})[medicion.pilotoUid], nombre = piloto && piloto.nombre || "";
    if (!piloto) medicion.pilotoUid = "";
    mxRadarGuardar(base, medicion, inicio, nombre).then(function(resultado) {
      if (!resultado) return;
      var ahora = ahoraSrv(), kmh = resultado.kmh;
      return escribirSalaAmistosa(base + "/sala/megafonia.json", "PUT", {
        id:"radar-" + medicion.id, ts:ahora, texto:"Radar. " + (nombre ? nombre + ", " : "") + kmh.toFixed(1) + " kilómetros por hora",
        beep:true, urgente:false, tipo:"RADAR", destinoUid:medicion.pilotoUid
      });
    }).catch(mostrarErrorSalaAmistosa);
  });
}
function procesarPasoRadarAmistoso(ev) {
  var aid = String(ev.antId), ts = Number(ev.ts), anterior = _amRadarPaso;
  var sala = amistosaCache.sala || {}, distancia = Number(sala.radarDist) || 4;
  var ventanaMax = Math.min(15000, Math.max(1500, distancia * 500));
  if ((aid !== "ant_1" && aid !== "ant_2") || !isFinite(ts)) return;
  if (!anterior || anterior.antId === aid || Math.abs(ts - anterior.ts) > ventanaMax) {
    _amRadarPaso = { antId: aid, ts: ts };
    return;
  }
  var dt = Math.abs(ts - anterior.ts);
  if (dt < 60) {
    _amRadarPaso = { antId: aid, ts: ts };
    return;
  }
  _amRadarPaso = null;
  var kmh = Math.round((distancia / (dt / 1000) * 3.6) * 10) / 10;
  var ahora = ahoraSrv(), texto = "Velocidad radar " + Math.round(kmh) + " kilometros por hora";
  var patch = {
    radarLastKmh: kmh,
    radarMaxKmh: Math.max(Number(sala.radarMaxKmh) || 0, kmh),
    radarLastTs: ahora,
    radarLastTxt: kmh.toFixed(1) + " km/h",
    megafonia: { id: "radar-" + ahora + "-" + aid, ts: ahora, texto: texto, beep: true, urgente: true, tipo: "RADAR" }
  };
  escribirSalaAmistosa(rutaSalaAmistosa() + "/sala.json", "PATCH", patch).then(function() {
    Object.assign(sala, patch);
    renderSalaAmistosa(); pintarSalaUI();
  }).catch(mostrarErrorSalaAmistosa);
}
function toggleRadarAmistoso() {
  if (_amRadarCambiando) return;
  if (!asegurarOrganizadorAmistoso()) return;
  var sala = amistosaCache.sala || {};
  if (sala.radarActivo || sala.estado === "RADAR") {
    var stopPatch = { radarActivo:false };
    if (sala.estado === "RADAR") Object.assign(stopPatch, {
      estado:sala.radarPrevEstado || "ESPERA", tsInicio:0, tsCuenta:0,
      modoDet:sala.radarPrevModoDet || "GAR", radarPrevModoDet:null, radarPrevEstado:null
    });
    _amRadarCambiando = true;
    escribirSalaAmistosa(rutaSalaAmistosa() + "/sala.json", "PATCH", stopPatch).then(function() {
      _amRadarPaso = null;
      if (_amRadarIndependiente.timer) clearTimeout(_amRadarIndependiente.timer);
      _amRadarIndependiente = {}; _amRadarInicio = 0;
      Object.assign(sala, stopPatch); renderSalaAmistosa(); pintarSalaUI();
    }).catch(mostrarErrorSalaAmistosa).finally(function() { _amRadarCambiando = false; });
    return;
  }
  var ahora = ahoraSrv();
  var input = document.getElementById("inpRadarDistAm"), distancia = Number(input && input.value);
  if (!isFinite(distancia) || distancia <= 0 || distancia > 500) {
    alert("Introduce la distancia real entre antenas, mayor que 0 y hasta 500 metros.");
    return;
  }
  _amRadarPaso = null;
  var patch = { radarActivo:true, radarInicioTs:ahora, radarDist:distancia,
    radarLastKmh:0, radarMaxKmh:0, radarLastTs:0, radarLastTxt:"", radarMediciones:null, radarPilotos:null };
  _amRadarCambiando = true;
  escribirSalaAmistosa(rutaSalaAmistosa() + "/sala.json", "PATCH", patch).then(function() {
    Object.assign(sala, patch); renderSalaAmistosa(); pintarSalaUI();
  }).catch(mostrarErrorSalaAmistosa).finally(function() { _amRadarCambiando = false; });
}
var temporizadorMinLapAmistosa = null, guardandoMinLapAmistosa = 0;
function programarMinLapAmistosa() {
  clearTimeout(temporizadorMinLapAmistosa);
  var el = document.getElementById("minLapAmistosa"), estado = document.getElementById("estadoMinLapAmistosa");
  if (!mxMinLapValido(el.value)) { estado.textContent = "Introduce un número entero entre 1 y 300 segundos."; return; }
  estado.textContent = "Pendiente de guardar...";
  temporizadorMinLapAmistosa = setTimeout(guardarMinLapAmistosa, 800);
}
function guardarMinLapAmistosa() {
  clearTimeout(temporizadorMinLapAmistosa);
  if (!asegurarOrganizadorAmistoso()) return;
  var el = document.getElementById("minLapAmistosa"), estado = document.getElementById("estadoMinLapAmistosa"), valor = el.value, salaId = amistosaId;
  if (!mxMinLapValido(valor)) { estado.textContent = "Introduce un número entero entre 1 y 300 segundos."; return; }
  guardandoMinLapAmistosa++;
  estado.textContent = "Guardando anti-rebote...";
  mxGuardarMinLap(circId, FB, valor, rutaSalaAmistosa()).then(function() {
    if (amistosaId === salaId && amistosaCache.sala) amistosaCache.sala.minLapSec = Number(valor);
    if (rootCache.sala) rootCache.sala.minLapConfiguradoSec = Number(valor);
    if (amistosaId === salaId && el.value === valor) estado.textContent = "Guardado en la sala y en el circuito.";
  }).catch(function(err) {
    console.error("No se pudo guardar el anti-rebote amistoso:", err);
    estado.textContent = "No se pudo guardar en el circuito o la sala: " + err.message + ". Revisa la conexión y vuelve a editar el valor.";
  }).finally(function(){ guardandoMinLapAmistosa--; });
}
function guardarConfigSalaAmistosa() {
  if (!asegurarOrganizadorAmistoso()) return;
  var sala = amistosaCache.sala || {}, mode = document.getElementById("selModoAmistosa").value;
  if (sala.estado === "EN_CURSO" || sala.estado === "WARMUP" || sala.estado === "VALLA_MX" || sala.estado === "RADAR") { alert("Espera a que termine la salida, la manga o el Radar antes de cambiar el modo."); return; }
  var duration = Number(document.getElementById("selDuracionAmistosa").value);
  escribirSalaAmistosa(rutaSalaAmistosa() + "/sala.json", "PATCH", { modoJuego: mode, duracionMin: duration, modoDet: "GAR" })
    .then(function() { amistosaCache.sala = Object.assign({}, sala, { modoJuego: mode, duracionMin: duration, modoDet: "GAR" }); renderSalaAmistosa(); pintarSalaUI(); })
    .catch(mostrarErrorSalaAmistosa);
}
function reiniciarDatosMangaAmistosa(salaNueva) {
  var pilots = Object.assign({}, amistosaCache.pilotos || {}), ah = ahoraSrv();
  var modo=salaNueva&&salaNueva.modoJuego||"NORMAL";
  Object.keys(pilots).forEach(function(id) {
    pilots[id] = Object.assign({}, pilots[id], { vueltas: 0, ultimaMs: 0, mejorMs: 0, tsUltimoPaso: 0, tiempos:[], vueltaInvalidada:false, invalidacionTs:0, sensorOk: false, eliminado: false, enPista: true, tsActivo: ah,
      caidas:0,caidaTs:0,sancionMs:0,rachaLimpia:0,puntosRacha:0,multiplicadorRacha:1,situacion:"ACTIVO",detencionTs:0 });
    if(modo==="VIDAS3")pilots[id].vidas=3;else delete pilots[id].vidas;
  });
  var ruta = rutaSalaAmistosa() + (salaNueva ? ".json" : "/pilotos.json");
  var datos = salaNueva ? { pilotos:pilots, sala:salaNueva } : pilots;
  return escribirSalaAmistosa(ruta, salaNueva ? "PATCH" : "PUT", datos).then(function() {
    amistosaCache.pilotos = pilots;
    if (salaNueva) amistosaCache.sala = salaNueva;
  });
}
function iniciarWarmupAmistosa() {
  if (!asegurarOrganizadorAmistoso()) return;
  if (!mxExigirReloj()) return;
  if ((amistosaCache.sala || {}).estado === "RADAR") {
    alert("Detén el Radar antes de iniciar el Warm-Up.");
    return;
  }
  if (["EN_CURSO", "VALLA_MX", "SALIDA_30"].indexOf((amistosaCache.sala || {}).estado) !== -1) {
    alert("Finaliza la manga actual antes de iniciar el Warm-Up.");
    return;
  }
  var checklist = evaluarChecklistSalidaP(amistosaCache.antenas, amistosaCache.pilotos, amistosaCache.sala, amistosaCache.garaje);
  if (!checklist.metaLista) {
    alert("Conecta la cámara Meta, comprueba que transmite fotogramas y calibra la pista antes del Warm-Up. La cámara de refuerzo es opcional.");
    return;
  }
  var ah = ahoraSrv(), sala = Object.assign({}, amistosaCache.sala || {});
  sala.estado = "WARMUP"; sala.salidaAt = ah + 3500; sala.tsInicio = sala.salidaAt + 180000; sala.tsCuenta = 0;
  sala.warmupMonitor = mxMonitor.crear(sala.salidaAt, 0, "ENTRENAMIENTO", amistosaCache.pilotos, sala.excluidos, amistosaCache.garaje, false, sala);
  sala.heatId = String(ah); sala.diaKey = claveDiaAmistosa(ah); sala.resultadoId = ""; sala.resultadoGuardado = null;
  sala.ultPasoTs = 0; sala.ultPasoTxt = ""; sala.ruleta = null; sala.cierreTs = null;
  reiniciarDatosMangaAmistosa(sala).then(function() {
    mxAvisarSalidaTardia(sala.salidaAt);
    _amRadarPaso = null;
    avisoFinManga = false; _wuFinAvisoP = false; _ultSecWuP = -1; _amUltFin = "";
    _ultRondaElim = 0; _ultRondaRuleta = 0; _bombaExplotada = false; avisoLipoP = false;
  }).then(function() {
    mxHablar("Atencion pilotos, el Warm-Up amistoso comienza en unos segundos", vozP);
    renderSalaAmistosa(); pintarSalaUI();
  }).catch(mostrarErrorSalaAmistosa);
}
function salidaVallaAmistosa(lipoConfirmada) {
  if (!asegurarOrganizadorAmistoso()) return;
  if (!mxExigirReloj()) return;
  var sala = amistosaCache.sala || {};
  if (sala.estado === "RADAR") { alert("Detén el Radar antes de llamar a los pilotos a la Valla."); return; }
  if (sala.estado === "WARMUP") { alert("Espera a que termine el Warm-Up y llame a los pilotos a parrilla."); return; }
  if (["EN_CURSO", "VALLA_MX", "SALIDA_30"].indexOf(sala.estado) !== -1) { alert("Finaliza la manga actual antes de iniciar otra."); return; }
  var checklist = evaluarChecklistSalidaP(amistosaCache.antenas, amistosaCache.pilotos, sala, amistosaCache.garaje);
  if (!checklist.completo) {
    alert("No se puede lanzar la manga amistosa. Completa estos requisitos:\n\n• " + checklist.faltan.join("\n• "));
    return;
  }
  if (!lipoConfirmada && pedirConfirmacionLipoSalidaP(function(){salidaVallaAmistosa(true);})) return;
  var ah = ahoraSrv(), tsCuenta = ah + 30000, tsInicio = tsCuenta - 4000 + Math.floor(Math.random() * 5000);
  var patch = { estado: "VALLA_MX", tsCuenta: tsCuenta, tsInicio: tsInicio, salidaAt:tsInicio, inicioCrono: 0, esperarPrimerPaso: true, modoDet:(sala.modoDet === "TODO" || sala.modoDet === "RADAR" || !sala.modoDet) ? "HIBRIDO" : sala.modoDet, maxLapSec:mxMonitor.maximoVuelta(rootCache.sala || {}) / 1000, avisosMaximos:null, heatId: sala.estado === "FINISHED" ? String(ah) : (sala.heatId || String(ah)), diaKey: sala.estado === "FINISHED" ? claveDiaAmistosa(ah) : (sala.diaKey || claveDiaAmistosa(ah)), resultadoId: "", resultadoGuardado:null, cierreTs:null, ruleta: null };
  if ((sala.modoJuego || "NORMAL") === "RULETA" && typeof RULETA_RETOS !== "undefined" && RULETA_RETOS.length) {
    var reto = RULETA_RETOS[Math.floor(Math.random() * RULETA_RETOS.length)];
    patch.ruleta = { ronda: ah, texto: reto.tit, voz: reto.voz };
  }
  var pilots = {};
  Object.keys(amistosaCache.pilotos || {}).forEach(function(id) {
    var g=amistosaCache.garaje&&amistosaCache.garaje[id]||{}, moto=id===uid?motoActivaSnapshot():{
      modelo:g.modelo||"",dorsal:g.dorsal||"",disc:g.disc||"",colores:Array.isArray(g.colores)?g.colores:[],setup:g.setup||{}
    };
    pilots[id] = Object.assign({}, amistosaCache.pilotos[id], {
      tsUltimoPaso: 0, tiempos:[], vueltaInvalidada:false, invalidacionTs:0,
      setup_snapshot:JSON.parse(JSON.stringify(moto.setup||{})),
      moto_snapshot:{modelo:moto.modelo||"",dorsal:moto.dorsal||"",disc:moto.disc||"",colores:JSON.parse(JSON.stringify(moto.colores||[]))}
    });
    pilots[id].caidas=0;pilots[id].caidaTs=0;pilots[id].sancionMs=0;pilots[id].rachaLimpia=0;
    pilots[id].puntosRacha=0;pilots[id].multiplicadorRacha=1;pilots[id].situacion="ACTIVO";
    pilots[id].detencionTs=0;pilots[id].eliminado=false;
    if(sala.modoJuego==="VIDAS3")pilots[id].vidas=3;else delete pilots[id].vidas;
  });
  var updates = { pilotos:pilots };
  Object.keys(patch).forEach(function(k) { updates["sala/" + k] = patch[k]; });
  escribirSalaAmistosa(rutaSalaAmistosa() + ".json", "PATCH", updates).then(function() {
    mxAvisarSalidaTardia(patch.salidaAt);
    Object.assign(sala, patch); amistosaCache.sala = sala; amistosaCache.pilotos = pilots;
    _amUltFin = ""; ultSegSemP = -99; mxHablar("Atencion pilotos, treinta segundos para la Valla MX amistosa", vozP); renderSalaAmistosa(); pintarSalaUI();
  })
    .catch(mostrarErrorSalaAmistosa);
}
function construirResultadoAmistoso(motivo) {
  var sala = amistosaCache.sala || {}, pilots = ordenarPilotos(amistosaCache.pilotos || {}, sala);
  var puestos={}, garaje=amistosaCache.garaje||{};
  var inicioResultado=Number(sala.inicioCrono||sala.tsInicio)||0;
  var corteResultado=Number(sala.cierreTs)||(inicioResultado&&Number(sala.duracionMin)>0?inicioResultado+Number(sala.duracionMin)*60000:0);
  return {
    id: amistosaId + "_" + String(sala.heatId || sala.tsInicio || ahoraSrv()),
    heatId:String(sala.heatId||sala.tsInicio||""),diaKey:sala.diaKey||"",
    etiqueta: "Amistosa", circuitoId: circId, circuito: circNom, sala: amistosaId,
    modo: sala.modoJuego || "NORMAL", duracionMin: Number(sala.duracionMin) || 0,
    minLapSec: Number(sala.minLapSec) > 0 ? Number(sala.minLapSec) : 5,
    maxLapSec: mxMonitor.maximoVuelta(sala) / 1000,
    inicio: inicioResultado,corte:corteResultado,esperarPrimerPaso:!!sala.esperarPrimerPaso,
    final: ahoraSrv(), motivo: motivo || "Finalizada",pilotos:JSON.parse(JSON.stringify(amistosaCache.pilotos||{})),
    res: pilots.map(function(p) {
      var disc=mxCategoriaParticipante(p,garaje[p.id]);puestos[disc]=(puestos[disc]||0)+1;
      return { id: p.id, nombre: p.nombre || "Piloto", dorsal: p.dorsal || "1", disc:disc, posicion: puestos[disc], vueltas: Number(p.vueltas) || 0, ultimaMs: Number(p.ultimaMs) || 0, mejorMs: Number(p.mejorMs) || 0, eliminado: !!p.eliminado };
    })
  };
}
function finalizarMangaAmistosa(motivo, paradaPiloto, automatico) {
  if (paradaPiloto ? !usarSalaAmistosa() : !asegurarOrganizadorAmistoso()) return Promise.resolve(false);
  var sala = amistosaCache.sala || {}, heatId = String(sala.heatId || sala.tsInicio || "");
  if (!heatId || sala.resultadoId === heatId || _amUltFin === heatId) return Promise.resolve(false);
  if (!automatico && !sala.cierreTs) {
    return mxMonitor.solicitarCierreAmistoso(rutaSalaAmistosa(), heatId).then(function(res) {
      amistosaCache.sala = res.sala;
      renderSalaAmistosa(); pintarSalaUI();
      document.getElementById("lblDeltaVivo").textContent = "Cierre solicitado. Los pasos se publican al recibirse; los posteriores al corte quedan registrados sin sumar vuelta.";
      return false;
    }).catch(function(err) { mostrarErrorSalaAmistosa(err); return false; });
  }
  var inicio = Number(sala.esperarPrimerPaso ? sala.inicioCrono : sala.tsInicio) || 0;
  var natural = inicio && Number(sala.duracionMin) > 0 ? inicio + Number(sala.duracionMin) * 60000 : 0;
  var fin = Number(sala.cierreTs) || natural;
  if (natural && fin) fin = Math.min(natural, fin);
  if (!fin || ahoraSrv() < fin + 60000 || uid !== amistosaCache.hostUid) return Promise.resolve(false);
  if (_amColaPasos.length) {
    var pendiente = new Error("Hay pasos pendientes de guardar; espera a que se sincronicen antes de detener la manga.");
    if (automatico) avisarPasoAmistoso(pendiente); else mostrarErrorSalaAmistosa(pendiente);
    return Promise.resolve(false);
  }
  _amUltFin = heatId;
  return fbJson(rutaSalaAmistosa() + ".json?t=" + Date.now()).then(function(room) {
    if (!room || room.status !== "ACTIVE" || !room.sala || room.sala.estado !== "EN_CURSO" ||
        String(room.sala.heatId || room.sala.tsInicio || "") !== heatId || room.hostUid !== uid) {
      throw new Error("La sala o la manga han cambiado antes de finalizar.");
    }
    amistosaCache = room; sala = room.sala;
    mxEventosOrdenados(room.eventos).forEach(manejarEventoSalaAmistosa);
    if (_amColaPasos.length) throw new Error("Hay pasos pendientes de guardar; espera a que se sincronicen antes de detener la manga.");
    var result = construirResultadoAmistoso(motivo), day = sala.diaKey || claveDiaAmistosa(result.final);
    var resultKey = amistosaId + "_" + heatId;
    var roomPath = "amistosas/" + circId + "/" + amistosaId, updates = {};
    updates["resultados_dia_amistosas/" + circId + "/" + day + "/" + resultKey] = result;
    updates[roomPath + "/resultados/" + heatId] = result;
    updates[roomPath + "/sala/estado"] = "FINISHED";
    updates[roomPath + "/sala/finTs"] = result.final;
    updates[roomPath + "/sala/resultadoId"] = heatId;
    updates[roomPath + "/sala/resultadoGuardado"] = heatId;
    updates[roomPath + "/sala/motivoFin"] = motivo || "Finalizada";
    return escribirSalaAmistosa(FB_ROOT + ".json", "PATCH", updates).then(function() {
      amistosaCache.resultados = amistosaCache.resultados || {}; amistosaCache.resultados[heatId] = result;
      Object.assign(sala, { estado: "FINISHED", finTs: result.final, resultadoId: heatId, resultadoGuardado: heatId, motivoFin: motivo || "Finalizada" });
      sincronizarHistorialAmistosoLocal();
      _amFinAuthIdP="";
      avisoFinManga = true; _lastSalaSig = ""; renderSalaAmistosa(); pintarSalaUI();
      return true;
    });
  }).catch(function(err) {
    _amUltFin = "";
    var permiso=String(err&&err.message||err).match(/HTTP\s+(401|403)\b/i);
    if(permiso)_amFinAuthIdP=heatId;
    if (automatico) avisarPasoAmistoso(err); else mostrarErrorSalaAmistosa(err);
    return false;
  });
}
function detenerMangaAmistosa() {
  if (!asegurarOrganizadorAmistoso()) return;
  if ((amistosaCache.sala || {}).estado === "RADAR") { toggleRadarAmistoso(); return; }
  if ((amistosaCache.sala || {}).estado === "EN_CURSO") { finalizarMangaAmistosa("Parada por el organizador"); return; }
  var sala = amistosaCache.sala || {};
  escribirSalaAmistosa(rutaSalaAmistosa() + "/sala.json", "PATCH", { estado: "ESPERA", tsInicio: 0, tsCuenta: 0 })
    .then(function() { Object.assign(sala, { estado: "ESPERA", tsInicio: 0, tsCuenta: 0 }); renderSalaAmistosa(); pintarSalaUI(); })
    .catch(mostrarErrorSalaAmistosa);
}
function cerrarSalaAmistosa() {
  if (!asegurarOrganizadorAmistoso()) return;
  if (!confirm("¿Cerrar esta sala amistosa? La clasificación de la manga actual se guardará sin puntos oficiales.")) return;
  var sala = amistosaCache.sala || {}, finalizar = sala.estado === "EN_CURSO" ? finalizarMangaAmistosa("Sala cerrada") : Promise.resolve(true);
  finalizar.then(function(ok) {
    if (ok === false) return false;
    return escribirSalaAmistosa(rutaSalaAmistosa() + ".json", "PATCH", { status: "FINISHED", closedAt: ahoraSrv() }).then(function() { return true; });
  }).then(function(cerrada) {
    if (!cerrada) return;
    amistosaCache.status = "FINISHED"; renderSalaAmistosa(); pintarSalaUI();
  }).catch(mostrarErrorSalaAmistosa);
}
function salirSalaAmistosa() {
  if (!amistosaId) return;
  if (uid === amistosaCache.hostUid && amistosaCache.status === "ACTIVE") {
    alert("Como organizador, cierra la sala antes de salir para guardar el resultado.");
    return;
  }
  var path = rutaSalaAmistosa();
  escribirSalaAmistosa(path + "/pilotos/" + uid + ".json", "PATCH", { enPista: false, tsActivo: 0, salidaTs: ahoraSrv() })
    .then(function() {
      if (_esAmistosa) try { _esAmistosa.close(); } catch (e) {}
      localStorage.removeItem("mxp_sala_amistosa_" + circId);
      amistosaId = ""; amistosaCache = {}; _esAmistosa = null; renderSalaAmistosa(); pintarSalaUI(); refrescarSalasAmistosas();
    }).catch(mostrarErrorSalaAmistosa);
}
function ofrecerAntenaAmistosa(tipo) {
  if (!usarSalaAmistosa()) { alert("Únete a una sala activa antes de ofrecer el teléfono como antena."); return; }
  if (uid === amistosaCache.hostUid) { alert("Mantén abierto el móvil del organizador para controlar la salida y registrar la manga. Pide a otro piloto que ceda su teléfono como antena."); return; }
  var puestos = { META:"ant_1", REFUERZO:"ant_2", RADAR_A:"radar_a", RADAR_B:"radar_b" };
  var aid = puestos[tipo];
  if (!aid) { alert("Puesto de antena no válido."); return; }
  var path = rutaSalaAmistosa() + "/rolesAntena/" + aid;
  fbJson(path + ".json").then(function(claim) {
    if (claim && claim.uid !== uid && Math.abs(ahoraSrv() - Number(claim.ts || 0)) < 15000) { alert("Ese puesto ya está ocupado por otro teléfono."); return; }
    var data = { uid: uid, nombre: miNom, tipo: tipo, ts: ahoraSrv() };
    return escribirSalaAmistosa(path + ".json", "PUT", data).then(function() {
      var url = "antena.html?amistosa=" + encodeURIComponent(amistosaId) + "&puesto=" + encodeURIComponent(aid);
      location.href = url;
    });
  }).catch(mostrarErrorSalaAmistosa);
}

function difVozAmistosa(pUid, sala, ult, ah, v) {
  var ord = ordenarPilotos(amistosaCache.pilotos || {}, sala), idx = -1;
  for (var i = 0; i < ord.length; i++) if (ord[i].id === pUid) { idx = i; break; }
  if (ord.length < 2 || idx < 0) return "";
  var ref = idx === 0 ? ord[1] : ord[idx - 1], refV = Number(ref.vueltas || 0), refT = Number(ref.tsUltimoPaso || 0);
  var mj = sala.modoJuego || "NORMAL", me = ord[idx];
  if (mj === "REY" || mj === "SUPERPOLE") {
    if (!ref.mejorMs || !me.mejorMs || Number(ref.mejorMs) === Number(me.mejorMs)) return "";
    var d = fmtVoz(Math.abs(Number(me.mejorMs) - Number(ref.mejorMs)));
    return idx === 0 ? ", primero, ventaja de " + d + " sobre " + ref.nombre : ", a " + d + " de " + ref.nombre;
  }
  if (idx === 0) {
    if (refV === v && refT > 0) return ", primero, ventaja de " + fmtVoz(Math.abs(ah - refT)) + " sobre " + ref.nombre;
    if (refV === v - 1 && ult > 0 && refT > ult) return ", primero, ventaja de " + fmtVoz(refT - ult) + " sobre " + ref.nombre;
    if (refV < v - 1) return ", primero con " + (v - refV - 1) + " vuelta de ventaja sobre " + ref.nombre;
    return ", en primera posicion";
  }
  if (refV === v && refT > 0 && ah >= refT) return ", a " + fmtVoz(ah - refT) + " de " + ref.nombre;
  if (refV > v) { var dv = refV - v; return ", a " + dv + (dv === 1 ? " vuelta" : " vueltas") + " de " + ref.nombre; }
  return "";
}

function registrarVueltaAmistosa(pUid, evTs, esManual) {
  if (!usarSalaAmistosa()) return;
  var roomPilots = amistosaCache.pilotos || {}, p = roomPilots[pUid], sala = amistosaCache.sala || {}, ah = Number(evTs || ahoraSrv());
  var inicioLimite = Number(sala.esperarPrimerPaso ? sala.inicioCrono : sala.tsInicio) || 0;
  var finNatural = inicioLimite && Number(sala.duracionMin) > 0 ? inicioLimite + Number(sala.duracionMin) * 60000 : 0;
  var finSala = Number(sala.cierreTs) || finNatural;
  if (finNatural && finSala) finSala = Math.min(finNatural, finSala);
  if (!p || (p.eliminado && esManual)) return;
  if (uid !== amistosaCache.hostUid && !esManual) return;
  var state = sala.estado || "ESPERA", minMs = mxMonitor.minimoVuelta(sala, esManual ? 900 : 900, esManual);
  if (state === "WARMUP" || state === "ESPERA" || state === "TEST" || state === "VALLA_MX" && ah < Number(sala.tsInicio || 0)) {
    if (!esManual) {
      p.sensorOk = true;
      escribirSalaAmistosa(rutaSalaAmistosa() + "/pilotos/" + pUid + ".json", "PATCH", { sensorOk: true, tsActivo: ahoraSrv() }).catch(mostrarErrorSalaAmistosa);
      Object.assign(sala, { ultPasoTs: ah, ultPasoTxt: (p.nombre || "Piloto") + " (Prueba amistosa OK)" });
      escribirSalaAmistosa(rutaSalaAmistosa() + "/sala.json", "PATCH", { ultPasoTs: ah, ultPasoTxt: sala.ultPasoTxt }).catch(mostrarErrorSalaAmistosa);
    } else {
      document.getElementById("lblDeltaVivo").textContent = "⏳ Espera a que comience la manga amistosa.";
    }
    return;
  }
  if (state !== "EN_CURSO" && !(state === "VALLA_MX" && ah >= Number(sala.tsInicio || 0))) {
    if (esManual) alert("La manga amistosa todavía no está en curso.");
    return;
  }
  if (state === "VALLA_MX") {
    sala.estado = "EN_CURSO";
    escribirSalaAmistosa(rutaSalaAmistosa() + "/sala.json", "PATCH", { estado: "EN_CURSO" }).catch(mostrarErrorSalaAmistosa);
  }
  if (uid !== amistosaCache.hostUid && !esManual) return;
  var ult = Number(p.tsUltimoPaso || 0), heat = String(sala.heatId || sala.tsInicio || "libre");
  if (!ult) {
    if (esManual) { alert("Espera al primer paso detectado por la antena."); return; }
    p.tsUltimoPaso = ah;
    var primerPasoSala = !sala.inicioCrono;
    if (primerPasoSala) sala.inicioCrono = ah;
    var inicial = {};
    inicial["pilotos/" + pUid + "/tsUltimoPaso"] = ah;
    inicial["pilotos/" + pUid + "/sensorOk"] = true;
    if (primerPasoSala) inicial["sala/inicioCrono"] = ah;
    return escribirSalaAmistosa(rutaSalaAmistosa() + ".json", "PATCH", inicial).then(function() {
      pintarSalaUI(); renderSalaAmistosa();
    }).catch(function(err) {
      if (p.tsUltimoPaso === ah) p.tsUltimoPaso = 0;
      if (primerPasoSala && sala.inicioCrono === ah) sala.inicioCrono = 0;
      throw err;
    });
    return;
  }
  var maximo = mxMonitor.maximoVuelta(sala);
  if (ult && ((maximo && ah - ult > maximo) ||
      (p.vueltaInvalidada && ah > Number(p.invalidacionTs || 0) && !(finSala && ah >= finSala)))) {
    if (esManual) { alert("La vuelta está anulada: espera un paso real por meta."); return; }
    var anteriorReinicio = Object.assign({}, p), invalidacionTs = p.vueltaInvalidada ? Number(p.invalidacionTs) : (ult + maximo);
    Object.assign(p, { tsUltimoPaso:ah, vueltaInvalidada:false, invalidacionTs:invalidacionTs, baseManual:false });
    var reinicio = {};
    reinicio["pilotos/" + pUid + "/tsUltimoPaso"] = ah;
    reinicio["pilotos/" + pUid + "/vueltaInvalidada"] = false;
    reinicio["pilotos/" + pUid + "/invalidacionTs"] = invalidacionTs;
    reinicio["pilotos/" + pUid + "/baseManual"] = false;
    reinicio["sala/avisosMaximos/" + pUid] = { dorsal:p.dorsal || "", ts:invalidacionTs };
    return escribirSalaAmistosa(rutaSalaAmistosa() + ".json", "PATCH", reinicio).then(function(){ pintarSalaUI(); }).catch(function(err) {
      Object.assign(p, anteriorReinicio); throw err;
    });
    return;
  }
  var lap = ah - ult;
  if (ult && lap < minMs) return;
  if (!ult) lap = ah - (Number(sala.tsInicio || 0) || ah);
  if (lap < (esManual ? 900 : 1500)) return;
  var vueltas = Number(p.vueltas || 0) + 1, mejor = (!p.mejorMs || lap < Number(p.mejorMs)) ? lap : Number(p.mejorMs);
  var lockKey = pUid + "_" + heat + "_v" + vueltas;
  if (_amLockVta[lockKey]) return;
  _amLockVta[lockKey] = true;
  var pAnterior = Object.assign({}, p), salaAnterior = Object.assign({}, sala);
  var tiempos = (Array.isArray(p.tiempos) ? p.tiempos : []).concat([{ms:lap,ts:ah,manual:!!esManual,fueraTiempo:!!(finSala && ah >= finSala)}]);
  var rachaLimpia = Number(p.rachaLimpia) || 0, puntosRacha = Number(p.puntosRacha) || 0, multiplicadorRacha = Number(p.multiplicadorRacha) || 1;
  if (sala.modoJuego === "RACHA" && !esManual) {
    rachaLimpia++;
    multiplicadorRacha = rachaLimpia >= 5 ? 3 : rachaLimpia >= 3 ? 2 : 1;
    puntosRacha += multiplicadorRacha;
  }
  Object.assign(p, { vueltas: vueltas, ultimaMs: lap, mejorMs: mejor, tsUltimoPaso: ah, tiempos:tiempos, rachaLimpia:rachaLimpia, multiplicadorRacha:multiplicadorRacha, puntosRacha:puntosRacha, vueltaInvalidada:false, enPista: true, tsActivo: ahoraSrv(), sensorOk: true });
  var patchS = { ultPasoTs: ah, ultPasoTxt: (p.nombre || "Piloto") + " #" + (p.dorsal || "1") + " (" + fmt(mejor) + ")" };
  if (!sala.hotlapMs || lap < Number(sala.hotlapMs)) { patchS.hotlapMs = lap; patchS.hotlapTxt = (p.nombre || "Piloto") + " — " + fmt(lap); }
  var difTxt = difVozAmistosa(pUid, sala, ult, ah, vueltas);
  patchS.megafonia = { id: "vta-" + ah + "-" + pUid, ts: ahoraSrv(), texto: (p.nombre || "Piloto") + ", " + fmtVoz(lap) + difTxt, beep: false, urgente: true, tipo: "VUELTA", destinoUid: pUid };
  Object.assign(sala, patchS); _lastSalaSig = "";
  var patchPiloto = Object.assign({},p); delete patchPiloto.incidentesRadio;
  var updates = {};
  Object.keys(patchPiloto).forEach(function(k) { updates["pilotos/" + pUid + "/" + k] = patchPiloto[k]; });
  Object.keys(patchS).forEach(function(k) { updates["sala/" + k] = patchS[k]; });
  return escribirSalaAmistosa(rutaSalaAmistosa() + ".json", "PATCH", updates).then(function() {
    if (esManual) document.getElementById("lblDeltaVivo").textContent = "✅ Vuelta amistosa " + vueltas + " · " + fmt(lap);
    if(pUid===uid)sincronizarHistorialAmistosoLocal();
    pintarSalaUI(); renderSalaAmistosa();
  }).catch(function(err) {
    Object.assign(p, pAnterior);
    Object.keys(patchS).forEach(function(k) { if (typeof salaAnterior[k] === "undefined") delete sala[k]; });
    Object.assign(sala, salaAnterior);
    delete _amLockVta[lockKey]; throw err;
  });
}

function cmdSalaAmistosa(est) {
  desbloquearAudioP(false);
  if (usarSalaAmistosa()) {
    alert("Esta sala tiene controles propios. Usa Warm-Up, Valla MX y Parar dentro del panel de la sala amistosa.");
    return;
  }
  if ((est === "WARMUP" || est === "SALIDA_30" || est === "VALLA_MX") && !mxExigirReloj()) return;
  var checklist = evaluarChecklistSalidaP(rootCache.antenas, rootCache.pilotos, rootCache.sala, rootCache.garaje);
  if (est === "WARMUP" && !checklist.metaLista) {
    mxHablar("Calibra primero la pista vacia antes de iniciar el warm up", vozP);
    alert("⚠️ Conecta la cámara Meta, comprueba que transmite fotogramas y calibra la pista antes de iniciar el Warm-Up.");
    return;
  }
  if ((est === "SALIDA_30" || est === "VALLA_MX") && !checklist.completo) {
    alert("⚠️ No se puede lanzar la manga. Completa estos requisitos:\n\n• " + checklist.faltan.join("\n• "));
    return;
  }
  var monitorActual = (rootCache.sala || {}).monitor;
  if (est === "ESPERA" && monitorActual && monitorActual.estado === "ACTIVO") {
    return cerrarMonitorPiloto(monitorActual).catch(function(err) { console.error("No se pudo detener la sesión:", err); alert("No se pudo detener la sesión: " + err.message); });
    return;
  }
  if(est==="ESPERA"&&!monitorActual&&Number((rootCache.sala||{}).tsInicio)>0&&rootCache.sala.estado==="EN_CURSO"){
    try { mxGar.finalizarTandaLocal("salida:"+Number(rootCache.sala.tsInicio),ahoraSrv()); }
    catch (err) {
      console.error("No se pudo guardar el historial antes de detener la tanda:", err);
      alert("No se pudo guardar el historial; la tanda sigue activa: " + err.message);
      return Promise.resolve(false);
    }
  }
  if ((est === "SALIDA_30" || est === "VALLA_MX") && monitorActual && monitorActual.estado === "ACTIVO") {
    alert("Finaliza la sesión actual antes de iniciar otra."); return;
  }
  if (est === "WARMUP" && monitorActual && monitorActual.estado === "ACTIVO") {
    alert("Finaliza la sesión actual antes de iniciar el Warm-Up."); return;
  }
  if ((est === "SALIDA_30" || est === "VALLA_MX") && monitorActual && monitorActual.estado === "FINALIZADO" && !monitorActual.descartado &&
      !confirm("Al iniciar otra manga se archivará la anterior y se publicarán sus pasos registrados. ¿Continuar?")) return;
  avisoFinManga = false; avisoLipoP = false; _bombaExplotada = false; _ultRondaElim = 0; _ultRondaRuleta = 0; ultSegSemP = -99; _ultSecWuP = -1; _wuFinAvisoP = false; _salidaShowHasta = 0;
  var ahCmd = ahoraSrv();
  var pay = { estado: est, tsInicio: 0, tsCuenta: 0, salidaAt: null, ruleta: null };
  if (est === "WARMUP") {
    pay.salidaAt = ahCmd + 3500; pay.tsInicio = pay.salidaAt + 180000;
    pay.warmupMonitor = mxMonitor.crear(pay.salidaAt, 0, "ENTRENAMIENTO", rootCache.pilotos, (rootCache.sala || {}).excluidos, rootCache.garaje, false, rootCache.sala || {});
    mxHablar("Atencion pilotos, el warm up comienza en unos segundos", vozP);
  }
  if (est === "SALIDA_30") {
    pay.tsCuenta = ahCmd + 30000; pay.tsInicio = pay.tsCuenta; pay.salidaAt = pay.tsInicio;
    mxHablar("Atencion pilotos, llamada a parrilla, treinta segundos para la salida", vozP);
  }
  if (est === "VALLA_MX") {
    pay.tsCuenta = ahCmd + 30000;
    pay.tsInicio = pay.tsCuenta - 4000 + Math.floor(Math.random() * 5000);
    pay.salidaAt = pay.tsInicio;
    mxHablar("Atencion pilotos, llamada a parrilla, treinta segundos para la salida", vozP);
  }
  if (est === "SALIDA_30" || est === "VALLA_MX") {
    var salaActual = rootCache.sala || {};
    if ((salaActual.modoDet || "TODO") === "TODO" || salaActual.modoDet === "RADAR") pay.modoDet = "HIBRIDO";
    pay.monitor = mxMonitor.crear(pay.tsInicio, Number(salaActual.duracionMin) || 0, salaActual.modoJuego || "NORMAL", rootCache.pilotos, salaActual.excluidos, rootCache.garaje, true, salaActual);
    pay.monitor.pasosIdentificados = true;
    pay.monitor.holeshotAutomatico = est === "VALLA_MX";
    Object.keys(pay.monitor.participantes || {}).forEach(function(id){
      var source=id===uid?motoActivaSnapshot():(rootCache.garaje||{})[id]||{};
      pay.monitor.participantes[id].setup_snapshot=JSON.parse(JSON.stringify(source.setup||{}));
      pay.monitor.participantes[id].moto_snapshot={modelo:source.modelo||"",dorsal:source.dorsal||"",disc:source.disc||"",colores:JSON.parse(JSON.stringify(source.colores||[]))};
    });
  }
  if (est === "ESPERA") pay.tsInicio = 0;
  var escritura = pay.monitor ? mxMonitor.reemplazarManga(FB, pay).then(function(res) {
    if (!res.cambiado) throw new Error("La sala cambió antes de iniciar la manga.");
    rootCache.sala = res.sala;
  }) : fetch(FB + "/sala.json", { method: "PATCH", body: JSON.stringify(pay) }).then(function(r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    if (!rootCache.sala) rootCache.sala = {};
    Object.assign(rootCache.sala, pay);
  });
  return escritura.then(function() {
    mxAvisarSalidaTardia(pay.salidaAt);
    if (pay.monitor) Object.keys(rootCache.pilotos || {}).forEach(function(k){ rootCache.pilotos[k].tsUltimoPaso = 0; });
    actualizarSemaforoP();
    if (est === "ESPERA") mxHablar("Manga detenida", vozP);
    if (pay.monitor) return Promise.all(Object.keys(pay.monitor.participantes).map(function(id){ return mxMonitor.proyectar(FB, pay.monitor, id); }));
  }).catch(function(err) { console.error("No se pudo iniciar la sesión:", err); alert("No se pudo sincronizar la sesión: " + err.message); });
}
function calibrarConCuenta10() {
  desbloquearAudioP(false); if (_tCal10) return;
  var s = 10, b = document.getElementById("btnCalAmistosa"), ants = usarSalaAmistosa() ? (amistosaCache.antenas || {}) : (rootCache.antenas || {});
  var fbActiva = usarSalaAmistosa() ? rutaSalaAmistosa() : FB;
  if (!Object.keys(ants).some(function(k){ return Math.abs(ahoraSrv() - Number(ants[k].ts || 0)) < 15000; })) {
    alert("No hay antenas externas conectadas. Para usar este móvil, pulsa PREPARAR SALIDA INDIVIDUAL.");
    return;
  }
  mxHablar("Deja la pista vacia, calibrando la antena en diez segundos", vozP);
  _tCal10 = setInterval(function() {
    if (b) b.textContent = "⏳ CALIBRANDO EN " + s + "s..."; if (s <= 5 && s >= 1) mxHablar(String(s), vozP);
    if (s <= 0) {
      clearInterval(_tCal10); _tCal10 = true;
      var aks = Object.keys(ants).filter(function(k){ return Math.abs(ahoraSrv() - Number(ants[k].ts || 0)) < 15000; });
      if (!aks.length) {
        _tCal10 = null;
        if (b) b.textContent = "📍 CALIBRAR ANTENA EXTERNA (10s)";
        alert("Las antenas externas se han desconectado; no se ha enviado la calibración.");
        return;
      }
      if (b) b.textContent = "⏳ ENVIANDO CALIBRACIÓN...";
      aks.reduce(function(prev, aid) {
        return prev.then(function() {
          return fetch(fbActiva + "/sala/cmd.json", { method: "PUT", body: JSON.stringify({ ts: ahoraSrv(), antId: aid, calibrar: true }) })
            .then(function(r){ if (!r.ok) throw new Error(aid + ": HTTP " + r.status); })
            .then(function(){ return new Promise(function(resolve){ setTimeout(resolve, 800); }); });
        });
      }, Promise.resolve()).then(function() {
        mxHablar("Orden de calibracion enviada. Comprueba el estado de la antena", vozP);
        alert("Orden de calibración enviada. Comprueba en la antena que la cámara transmite y queda calibrada antes de iniciar la manga.");
      }).catch(function(err) {
        alert("No se pudo enviar la calibración: " + (err.message || err));
      }).finally(function() {
        _tCal10 = null;
        if (b) b.textContent = "📍 CALIBRAR ANTENA EXTERNA (10s)";
      });
    }
    s--;
  }, 1000);
}

function claveResultadoIndividual() {
  return "mxp_individual_" + encodeURIComponent(circId) + "_" + encodeURIComponent(uid);
}
function textoTiemposIndividual(s) {
  return "Vueltas: " + s.vueltas + " · Última: " + fmt(s.ultima) + " · Mejor: " + fmt(s.mejor);
}
function pintarVueltasSoloP() {
  var s=_soloIndividual,lista=document.getElementById("listaSala");
  if(!s||!lista)return;
  var tiempos=typeof mxRadio!=="undefined"?mxRadio.vueltasConIncidentes(s.tiempos,s.incidentesRadio,true):(Array.isArray(s.tiempos)?s.tiempos:[]);
  if(typeof mxTelemetriaBLE!=="undefined")tiempos=mxTelemetriaBLE.anotarVueltas(s.sessionId,tiempos);
  var disciplina=String(s.moto_snapshot&&s.moto_snapshot.disc||"MX").toUpperCase();
  var filas=tiempos.map(function(v,i){
    var ms=v&&typeof v==="object"?Number(v.ms):Number(v),manual=!!(v&&typeof v==="object"&&v.manual);
    if(!Number.isFinite(ms)||ms<=0)return "";
    var color=manual||!s.mejor?null:mxColorVuelta(ms,s.mejor,disciplina);
    var clase=color?color.clase:"";
    var icono=clase==="heat-record"||clase==="heat-optimo"?"🟢":clase==="heat-medio"?"🟡":clase==="heat-fallo"?"🔴":"⚪";
    var delta=ms-(Number(s.mejor)||ms),dif=manual?"Manual":delta===0?"PB":(delta>0?"+":"−")+(Math.abs(delta)/1000).toFixed(3)+" s";
    var incidente=v&&v.incidentesBLE?' · ⚠️ Incidente · Tiempo perdido observado: '+v.tiempoPerdidoIncidenteSeg.toFixed(1)+' s'+(v.incidenteBLEIncompleto?' (incompleto)':Number.isFinite(v.tiempoLimpioMs)?' · limpio estimado: '+fmt(v.tiempoLimpioMs):''):'';
    return '<div class="pista-solo-vuelta '+clase+'"><b>'+icono+' Vuelta '+(i+1)+'</b><span>'+fmt(ms)+(manual?" · aprox.":"")+incidente+'</span><span>'+dif+'</span></div>';
  }).join("");
  lista.innerHTML='<div class="pista-solo-resumen">Sesión '+(s.modoSolo==="LIBRE"?"Entrenamiento libre":"Solo")+
    ' · Mejor vuelta: '+fmt(s.mejor)+' · '+disciplina+'</div>'+(filas||'<div class="pista-solo-resumen">Esperando las vueltas de esta sesión.</div>');
}
function datosResultadoIndividual(s) {
  return {
      fecha: s.fecha, inicio:s.hora_inicio||s.fecha, fin:s.hora_fin||0,
      hora_inicio:horaLocalTanda(s.hora_inicio),hora_fin:horaLocalTanda(s.hora_fin),
      setup_snapshot:s.setup_snapshot,moto_snapshot:s.moto_snapshot,sessionId:s.sessionId,
      nombre:miNom,vueltas: s.vueltas, ultima: s.ultima, mejor: s.mejor, tiempos: s.tiempos, incidentesRadio:s.incidentesRadio||{}
    };
}
function guardarResultadoIndividual(s) {
  try {
    localStorage.setItem(claveResultadoIndividual(), JSON.stringify(datosResultadoIndividual(s)));
    if(s.modoOffline&&!ponerEnColaOfflineP(s,!!s.hora_fin))return false;
    document.getElementById("avisoGuardadoIndividual").textContent = "";
    return true;
  } catch (err) {
    document.getElementById("avisoGuardadoIndividual").textContent = "No se pueden guardar los tiempos en este móvil: " + (err.message || err);
    return false;
  }
}
function reintentarGuardadoIndividual() {
  var s = _resultadoIndividualPendiente;
  if (!s) return;
  var guardado = guardarResultadoIndividual(s), historial = sincronizarHistorialIndividual(s, s.hora_fin);
  if (guardado && historial) {
    _resultadoIndividualPendiente = null;
    document.getElementById("recuperarIndividual").style.display = "none";
    document.getElementById("resultadoIndividual").textContent = "Tanda individual guardada. " + textoTiemposIndividual(s);
  } else document.getElementById("resultadoIndividual").textContent = "No se pudo guardar la tanda. Mantén esta página abierta, reintenta o descarga el respaldo.";
}
function descargarResultadoIndividualPendiente() {
  if (!_resultadoIndividualPendiente) return;
  var enlace = document.createElement("a");
  enlace.href = "data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(datosResultadoIndividual(_resultadoIndividualPendiente)));
  enlace.download = "tanda-individual-respaldo.json";
  enlace.click();
}
function mostrarResultadoIndividual() {
  var el = document.getElementById("resultadoIndividual");
  try {
    var valor = localStorage.getItem(claveResultadoIndividual());
    if (!valor) return;
    var r = JSON.parse(valor);
    el.textContent = "Última sesión individual guardada en este móvil · " + textoTiemposIndividual(r);
  } catch (err) {
    el.textContent = "No se pudo leer el resultado individual guardado: " + (err.message || err);
  }
}
function modoSalidaIndividualP() {
  var selector=document.getElementById("selModoSolo");
  return selector&&selector.value==="LIBRE"?"LIBRE":"CARRERA";
}
function actualizarDescripcionModoSoloP() {
  var selector=document.getElementById("selModoSolo"),descripcion=document.getElementById("descripcionModoSolo");
  if(!selector||!descripcion)return;
  descripcion.textContent=selector.value==="LIBRE"?
    "Entrenamiento Libre: sin valla de carrera; el cronómetro arranca al primer paso por meta y registra vueltas hasta Parar.":
    "Carrera: tras calibrar, da la salida por voz o con el botón para iniciar la cuenta atrás de valla.";
}
function prepararSalidaIndividual(lipoConfirmada) {
  if (_soloIndividual) return;
  if (_resultadoIndividualPendiente) { alert("Reintenta guardar la tanda pendiente antes de iniciar otra. También puedes descargar un respaldo."); return; }
  if (!_modoOfflineP && (amistosaId || localStorage.getItem("mxp_sala_amistosa_" + circId))) { alert("Sal de la sala amistosa antes de iniciar una sesión individual."); return; }
  if (_tCal10) { alert("Espera a que termine la orden de calibración externa."); return; }
  if (!window.isSecureContext || location.origin === "null") {
    alert("Para usar la cámara abre la aplicación mediante HTTPS o localhost.");
    return;
  }
  if (document.visibilityState !== "visible") { alert("Mantén la aplicación visible para usar la cámara."); return; }
  if (!lipoConfirmada && pedirConfirmacionLipoSalidaP(function(){prepararSalidaIndividual(true);})) return;
  if(!conexionDisponiblePiloto()&&!_modoOfflineP) {
    _modoOfflineP=true;
    try { localStorage.setItem("mxp_modo_offline_"+circId+"_"+uid,"1"); }
    catch(err){console.error("No se pudo guardar el modo offline automático:",err);}
    actualizarModoOfflineUIP();
  }
  desbloquearAudioP(false);
  mxCancelarVoz();
  mxGar.cerrarCamaras();
  var botonAnalizar=document.getElementById("btnAnalizarTandaP");
  if(botonAnalizar)botonAnalizar.hidden=true;
  var ahora = performance.now(), iframe = document.createElement("iframe"), motoSnapshot=motoActivaSnapshot(), modoSolo=modoSalidaIndividualP();
  _soloIndividual = {
    fase: "preparando", limite: ahora + 30000, inicioEspera: ahora, frame: 0, frameVisto: 0,
    camOk: false, calibrada: false, vueltas: 0, ultima: 0, mejor: 0, tiempos: [],
    fecha: Date.now(), inicio: 0, hora_inicio:0,hora_fin:0,sessionId:"individual:"+uid+":"+Date.now(),
    setup_snapshot:motoSnapshot.setup,moto_snapshot:motoSnapshot,
    ultimoPaso: 0, pasoRecibido: 0, ultimoAviso: -1, iframe: iframe, timer: null,
    maxLapMs: mxMonitor.maximoVuelta(rootCache.sala || {}), vueltaInvalidada: false, modoSolo:modoSolo,
    modoOffline:_modoOfflineP||!conexionDisponiblePiloto(), lipoConfirmada:!!lipoConfirmada,
    metaGps:modoSolo==="LIBRE" && typeof mxTrazadoGps!=="undefined" && mxTrazadoGps.usarMeta(),
    monitorIdInicio:(rootCache.sala&&rootCache.sala.monitor&&rootCache.sala.monitor.id)||""
  };
  document.getElementById("btnPrepararIndividual").disabled = true;
  document.getElementById("selModoSolo").disabled = true;
  publicarEstadoSoloP(true);
  if(_soloHeartbeatP)clearInterval(_soloHeartbeatP);
  _soloHeartbeatP=setInterval(function(){if(_soloIndividual)publicarEstadoSoloP(true);},5000);
  document.getElementById("cardSalaOficial").style.display = "block";
  document.getElementById("cardClasificacionOficial").style.display = "block";
  document.getElementById("lblModoSala").textContent = _soloIndividual.metaGps ? "MODO: ENTRENAMIENTO INDIVIDUAL · META GPS APROXIMADA" : "MODO: SALIDA INDIVIDUAL";
  document.getElementById("vivoPos").textContent = "SOLO";
  document.getElementById("lblPistaStatus").textContent = "SALIDA INDIVIDUAL";
  pintarVueltasSoloP();
  document.getElementById("lblDeltaVivo").textContent = "Última: --";
  document.getElementById("lblUltimaVivo").textContent = "Última: --";
  document.getElementById("lblMejorVivo").textContent = "Mejor: --";
  document.getElementById("amRoomEntry").style.display = "none";
  document.getElementById("amLegacyControls").style.display = "none";
  document.getElementById("resultadoIndividual").textContent = "";
  document.getElementById("avisoGuardadoIndividual").textContent = vozP ? "" : "La voz está desactivada; puedes seguir los avisos en pantalla.";
  document.getElementById("tiemposIndividual").textContent = textoTiemposIndividual(_soloIndividual);
  document.getElementById("panelIndividual").style.display = "block";
  document.getElementById("btnFinalizarTandaP").disabled=false;
  document.getElementById("vallaIndividual").style.display = "none";
  document.getElementById("btnSalidaIndividual").style.display = "none";
  document.getElementById("barraVallaIndividual").classList.remove("drop");
  iframe.title = "Cámara de meta individual";
  iframe.setAttribute("allow", "camera");
  iframe.style.cssText = "width:100%;height:295px;border:1px solid #20c997;border-radius:8px;background:#000";
  iframe.onload = function() {
    if(iframe.contentWindow)iframe.contentWindow.postMessage({tipo:"mx-solo-piloto",accion:"configurar",colores:motoSnapshot.colores||[]},location.origin);
  };
  iframe.src = "antena.html?soloPiloto=1";
  iframe.onerror = function(){ detenerSalidaIndividual("No se pudo abrir la cámara de meta."); };
  document.getElementById("visorIndividual").appendChild(iframe);
  if(vozP)hablarEnCola("Pista abierta, "+getTratoPiloto()+", radio operativa.",1,{trato:"siempre"});
  mxHablar("Tienes treinta segundos para colocar este movil fijo en la linea de meta. Enfoca el paso, dejalo encendido y no lo toques. Despeja la pista para calibrar.", vozP);
  _soloIndividual.timer = setInterval(actualizarSalidaIndividual, 200);
  actualizarSalidaIndividual();
}
function camaraIndividualLista(s, ahora) {
  return s.camOk && s.frameVisto > 0 && ahora - s.frameVisto < 4000;
}
function iniciarSalidaIndividual() {
  var s=_soloIndividual, ahora=performance.now();
  if(!s)return "Prepara primero una sesión de Modo Solo.";
  if(s.fase==="preparando" || s.fase==="calibrando")return "Espera a que termine la calibración de la cámara.";
  if(document.visibilityState!=="visible" || !s.calibrada || !camaraIndividualLista(s,ahora))
    return "La cámara no está lista o ha perdido la calibración. Compruébala antes de dar la salida.";
  if(s.modoSolo==="LIBRE" && s.fase==="en_curso")
    return s.ultimoPaso ? "El entrenamiento libre ya está en marcha." : "Entrenamiento libre listo, esperando el primer paso por meta.";
  if(s.fase==="valla")return "La cuenta atrás de valla ya está en marcha.";
  if(s.fase!=="esperando_salida")return "La tanda ya está en marcha.";
  s.fase="valla";s.cuenta=ahora+30000;s.limite=s.cuenta-4000+Math.floor(Math.random()*5000);s.ultimoAviso=-1;
  document.getElementById("btnSalidaIndividual").style.display="none";
  document.getElementById("vallaIndividual").style.display="block";
  document.getElementById("estadoIndividual").textContent="🚧 VALLA MX · 30 s";
  return "Atención piloto, treinta segundos para la salida de valla.";
}
function iniciarSalidaIndividualManual(lipoConfirmada) {
  var s=_soloIndividual;
  if(s) {
    actualizarLipoP();
    if(!lipoConfirmada&&!s.lipoConfirmada&&pedirConfirmacionLipoSalidaP(function(){iniciarSalidaIndividualManual(true);}))return;
    if(lipoConfirmada)s.lipoConfirmada=true;
  }
  var mensaje=iniciarSalidaIndividual();
  document.getElementById("estadoIndividual").textContent=mensaje;
  mxHablar(mensaje,vozP);
}
function actualizarSalidaIndividual() {
  var s = _soloIndividual;
  if (!s) return;
  sincronizarCiclosPiloto();
  var ahora = performance.now(), texto = document.getElementById("estadoIndividual");
  if (document.visibilityState !== "visible") { detenerSalidaIndividual("Sesión detenida: la aplicación dejó de estar visible."); return; }
  if ((!s.frameVisto && ahora - s.inicioEspera > 15000) || (s.frameVisto && !camaraIndividualLista(s, ahora))) {
    detenerSalidaIndividual("Sesión detenida: la cámara no transmite fotogramas. Revisa permisos y vuelve a intentarlo.");
    return;
  }
  if (s.fase === "preparando") {
    var segundos = Math.max(0, Math.ceil((s.limite - ahora) / 1000));
    texto.textContent = "COLOCA EL MÓVIL EN META · CALIBRACIÓN EN " + segundos + " s" + (s.frameVisto ? "" : " · esperando cámara");
    if (segundos !== s.ultimoAviso) {
      s.ultimoAviso = segundos;
      if (segundos === 10) mxHablar("Diez segundos para calibrar. Deja la pista vacia", vozP);
    }
    if (ahora >= s.limite) {
      if (!camaraIndividualLista(s, ahora)) { detenerSalidaIndividual("No se puede calibrar: la cámara no transmite fotogramas."); return; }
      s.fase = "calibrando"; s.limite = ahora + 8000; s.calibrada = false;
      texto.textContent = "CALIBRANDO · MANTÉN LA PISTA VACÍA";
      mxHablar("Calibrando pista vacia", vozP);
      s.iframe.contentWindow.postMessage({ tipo: "mx-solo-piloto", accion: "calibrar" }, location.origin);
    }
  } else if (s.fase === "calibrando") {
    if (s.calibrada && camaraIndividualLista(s, ahora)) {
      if(s.modoSolo==="LIBRE") {
        s.fase="en_curso";s.inicio=0;s.ultimoPaso=0;
        if (typeof avisarEntradaPistaP === "function") avisarEntradaPistaP("solo:" + s.sessionId);
        document.getElementById("vallaIndividual").style.display="none";
        s.iframe.contentWindow.postMessage({tipo:"mx-solo-piloto",accion:"iniciar"},location.origin);
        texto.textContent="ENTRENAMIENTO LIBRE · ESPERANDO EL PRIMER PASO";
        mxHablar("Entrenamiento libre listo. El cronometro arranca al primer paso por meta",vozP);
      } else {
        s.fase="esperando_salida";
        document.getElementById("vallaIndividual").style.display="none";
        document.getElementById("btnSalidaIndividual").style.display="block";
        texto.textContent="Cámara lista · Esperando salida";
        mxHablar("Camara lista, esperando salida",vozP);
      }
    } else if (ahora >= s.limite) detenerSalidaIndividual("No se ha confirmado la calibración. La salida queda bloqueada.");
  } else if (s.fase === "esperando_salida") {
    if (!s.calibrada) { detenerSalidaIndividual("La cámara perdió la calibración. Salida cancelada."); return; }
    texto.textContent="Cámara lista · Esperando salida";
  } else if (s.fase === "valla") {
    if (!s.calibrada) { detenerSalidaIndividual("La cámara perdió la calibración. Salida cancelada."); return; }
    var cuenta = Math.max(0, Math.ceil((s.cuenta - ahora) / 1000));
    texto.textContent = cuenta <= 5 ? "🚧 ¡ATENTO A LA VALLA! · SALIDA INMINENTE" : "🚧 VALLA MX · " + cuenta + " s";
    if (cuenta !== s.ultimoAviso) {
      s.ultimoAviso = cuenta;
      if (cuenta === 20) mxHablar("Quedan veinte segundos", vozP);
      else if (cuenta <= 10 && cuenta >= 5) mxHablar(String(cuenta), vozP);
    }
    if (ahora >= s.limite) {
      if (!camaraIndividualLista(s, ahora) || !s.calibrada) { detenerSalidaIndividual("Cámara no disponible. Salida cancelada."); return; }
      s.fase = "en_curso"; s.inicio = 0; s.ultimoPaso = 0; s.hora_inicio=ahoraSrv();
      if (typeof avisarEntradaPistaP === "function") avisarEntradaPistaP("solo:" + s.sessionId);
      registrarUsoMantenimientoP(s.sessionId,0);
      document.getElementById("barraVallaIndividual").classList.add("drop");
      s.iframe.contentWindow.postMessage({ tipo: "mx-solo-piloto", accion: "iniciar" }, location.origin);
      guardarResultadoIndividual(s);
      sincronizarHistorialIndividual(s);
      mxBeep(1100, 260); mxHablar("Salida. Valla abajo. Dale gas", vozP);
    }
  } else if (s.fase === "en_curso") {
    if (!s.calibrada) { detenerSalidaIndividual("Sesión detenida: la cámara perdió la calibración."); return; }
    if (s.pausado) { texto.textContent="⏸️ CRONÓMETRO PAUSADO · MODO SOLO"; return; }
    if (s.ultimoPaso && s.maxLapMs && ahora - s.ultimoPaso > s.maxLapMs && !s.vueltaInvalidada) {
      s.vueltaInvalidada = true;
      mxCancelarIngeniero(); hablarVueltaP("Vuelta anulada por tiempo máximo, pasa por meta para reiniciar");
    }
    if(s.avisoManualHasta && ahora<s.avisoManualHasta){texto.textContent="⏳ Espera el tiempo mínimo de vuelta";return;}
    var nombreModo=s.modoSolo==="LIBRE"?"ENTRENAMIENTO LIBRE":"MANGA INDIVIDUAL EN CURSO";
    texto.textContent = s.vueltaInvalidada ? "⚠️ 00:00.000 · VUELTA ANULADA POR TIEMPO - ESPERANDO META" :
      (s.ultimoPaso ? "🟢 "+nombreModo+" · " + fmtCrono((ahora - s.ultimoPaso) / 1000) : "🟢 "+(s.modoSolo==="LIBRE"?"ENTRENAMIENTO LIBRE":"SALIDA DADA")+" · ESPERANDO PRIMER PASO");
  }
}
function detenerSalidaIndividual(motivo, solicitada) {
  var s = _soloIndividual;
  if (!s) return;
  actualizarLipoP(true);
  clearInterval(s.timer);
  mxCancelarVoz();
  if(s.hora_inicio || solicitada){s.hora_inicio=s.hora_inicio||s.fecha;s.hora_fin=ahoraSrv();}
  if(s.modoOffline)ponerEnColaOfflineP(s,true);
  var guardado = s.inicio || solicitada ? guardarResultadoIndividual(s) : true;
  var historialGuardado = s.inicio || solicitada ? sincronizarHistorialIndividual(s,s.hora_fin) : true;
  if (!guardado || !historialGuardado) {
    _resultadoIndividualPendiente = s;
    document.getElementById("recuperarIndividual").style.display = "block";
  }
  var aviso = document.getElementById("avisoGuardadoIndividual").textContent;
  try {
    if (s.iframe.contentWindow && typeof s.iframe.contentWindow.detenerCamaraSoloPiloto === "function") s.iframe.contentWindow.detenerCamaraSoloPiloto();
  } catch (err) {
    console.error("No se pudo cerrar explícitamente la cámara individual:", err);
  }
  s.iframe.remove();
  _soloIndividual = null;
  actualizarBotonParadaPersonalP();
  if (_vistaPiloto === "ingeniero") {
    document.body.classList.remove("radio-en-solo");
    document.getElementById("sec_sala").style.display = "none";
  }
  var prepararSolo = document.getElementById("btnPrepararIndividual"), selectorSolo = document.getElementById("selModoSolo");
  if (prepararSolo) prepararSolo.disabled = false;
  if (selectorSolo) selectorSolo.disabled = false;
  document.getElementById("btnSalidaIndividual").style.display = "none";
  publicarEstadoSoloP(false);
  if(_soloHeartbeatP){clearInterval(_soloHeartbeatP);_soloHeartbeatP=null;}
  _lastSalaSig = "";
  actualizarLipoP();
  document.getElementById("panelIndividual").style.display = "none";
  document.getElementById("cardSalaOficial").style.display = "block";
  document.getElementById("cardClasificacionOficial").style.display = "block";
  pintarSalaUI();
  var mensaje = motivo + (s.inicio ? " " + textoTiemposIndividual(s) : "") + (!guardado || !historialGuardado ? " " + aviso : "");
  document.getElementById("resultadoIndividual").textContent = mensaje;
  if(s.hora_inicio) {
    try {mostrarInformeTecnicoSoloP(s);}
    catch(err) {
      console.error("No se pudo preparar el informe técnico:",err);
      var informe=document.getElementById("informeTecnicoSoloP");
      if(informe){informe.hidden=false;informe.textContent="No se pudo preparar el informe técnico: "+err.message;}
    }
  }
  var briefing=cerrarTandaIngeniero(s.sessionId,typeof mxRadio!=="undefined"?mxRadio.vueltasConIncidentes(s.tiempos,s.incidentesRadio,true):s.tiempos,solicitada?"detenida":"fin",s);
  if(!solicitada&&!briefing)mxHablar(motivo,vozP);
  if(mxGar.actualizarCompartirTanda)mxGar.actualizarCompartirTanda();
}
window.addEventListener("beforeunload", function(ev) {
  if (_salidaAppConfirmadaP || !_resultadoIndividualPendiente) return;
  ev.preventDefault();
  ev.returnValue = "";
});
function cerrarMonitorPiloto(monitor) {
  return mxMonitor.finalizar(FB, monitor.id, true).then(function(res) {
    if (res.cambiado) {
      rootCache.sala = res.sala;
      pintarSalaUI();
      if (res.resultado && res.resultado.cierrePendiente) {
        document.getElementById("lblDeltaVivo").textContent = "⏳ Manga detenida; esperando 60 segundos para sincronizar los pasos.";
        return res;
      }
    }
    return mxMonitor.confirmarCierre(FB, monitor.id).then(function(cierre) {
      if (!cierre.cambiado) throw new Error("No se pudo publicar el cierre de la manga.");
      rootCache.sala = cierre.sala;
      pintarSalaUI();
      document.getElementById("lblDeltaVivo").textContent = "Manga cerrada. Los pasos posteriores al corte quedan publicados sin sumar vuelta.";
      mxMonitor.guardarClasificacionAutomatica(FB, cierre.sala.monitor, function(err) {
        console.error("No se pudo publicar la clasificación:", err);
        document.getElementById("lblDeltaVivo").textContent = "❌ No se pudo publicar la clasificación: " + err.message;
      });
      return cierre;
    });
  });
}
function finalizarTandaPiloto() {
  if(_deteniendoTandaP)return Promise.resolve();
  if(_soloIndividual){detenerSalidaIndividual("Tanda individual detenida.",true);return Promise.resolve();}
  if (usarSalaAmistosa()) {
    var salaAmistosa = amistosaCache.sala || {};
    if (salaAmistosa.estado === "EN_CURSO") return finalizarMangaAmistosa("Parada desde pista", true);
    if (["WARMUP", "VALLA_MX", "SALIDA_30", "RADAR"].indexOf(salaAmistosa.estado) !== -1) {
      var patchAmistosa = { estado:"ESPERA", tsInicio:0, tsCuenta:0 };
      if (salaAmistosa.estado === "RADAR") {
        patchAmistosa.modoDet = salaAmistosa.radarPrevModoDet || "GAR";
        patchAmistosa.radarPrevModoDet = null; patchAmistosa.radarPrevEstado = null;
      }
      _deteniendoTandaP = true; actualizarBotonParadaPersonalP();
      return escribirSalaAmistosa(rutaSalaAmistosa() + "/sala.json", "PATCH", patchAmistosa).then(function() {
        Object.assign(salaAmistosa, patchAmistosa); renderSalaAmistosa(); pintarSalaUI();
      }).catch(mostrarErrorSalaAmistosa).finally(function() { _deteniendoTandaP = false; actualizarBotonParadaPersonalP(); });
    }
    document.getElementById("estadoMicroRadioP").textContent="No hay una tanda activa para detener.";
    return Promise.resolve();
  }
  var sala=rootCache.sala||{}, monitor=sala.monitor, p=monitor&&(monitor.participantes||{})[uid];
  if (!monitor && ["EN_CURSO", "WARMUP", "VALLA_MX", "SALIDA_30", "RADAR"].indexOf(sala.estado) !== -1) {
    return Promise.resolve(cmdSalaAmistosa("ESPERA"));
  }
  if (monitor && monitor.estado === "ACTIVO") {
    _deteniendoTandaP = true; actualizarBotonParadaPersonalP();
    return cerrarMonitorPiloto(monitor).catch(function(err) {
      console.error("No se pudo detener la manga:", err);
      document.getElementById("estadoMicroRadioP").textContent = "No se pudo detener la manga: " + err.message;
      document.getElementById("lblDeltaVivo").textContent = "❌ No se pudo detener la manga: " + err.message;
    }).finally(function() { _deteniendoTandaP = false; actualizarBotonParadaPersonalP(); });
  }
  document.getElementById("estadoMicroRadioP").textContent="No hay una tanda activa para detener.";
  return Promise.resolve();
}
function actualizarBotonParadaPersonalP() {
  var sala=rootCache.sala || {}, monitor=sala.monitor;
  var amistosa = usarSalaAmistosa(), estado = amistosa ? (amistosaCache.sala || {}).estado : sala.estado;
  var activa = ["EN_CURSO", "WARMUP", "VALLA_MX", "SALIDA_30", "RADAR"].indexOf(estado) !== -1;
  if (!amistosa && monitor) activa = monitor.estado === "ACTIVO" && !monitor.cierreTs;
  if (amistosa && (amistosaCache.sala || {}).cierreTs) activa = false;
  var boton = document.getElementById("btnFinalizarTandaP");
  boton.textContent = "⏹️ PARAR";
  boton.disabled=!!_deteniendoTandaP || !(_soloIndividual || activa);
  if(!boton.disabled){
    var botonAnalizar=document.getElementById("btnAnalizarTandaP");
    if(botonAnalizar)botonAnalizar.hidden=true;
  }
}
function confirmarParadaPersonalP() {
  if (!confirm(_soloIndividual ? "¿Detener tu tanda individual?" : "¿Finalizar la manga para todos? Los pasos posteriores al corte se publicarán sin sumar vuelta.")) return;
  var parada=document.getElementById("btnFinalizarTandaP");
  var estabaActiva=!!parada&&!parada.disabled;
  var eraIndividual=!!_soloIndividual;
  var resultado=finalizarTandaPiloto();
  if(!estabaActiva)return resultado;
  if(resultado&&typeof resultado.then==="function"){
    return resultado.then(function(valor){
      var botonAnalizar=document.getElementById("btnAnalizarTandaP");
      if(botonAnalizar&&(eraIndividual||parada.disabled))botonAnalizar.hidden=false;
      return valor;
    });
  }
  var boton=document.getElementById("btnAnalizarTandaP");
  if(boton&&(eraIndividual||parada.disabled))boton.hidden=false;
  return resultado;
}
function analizarUltimaTandaP() {
  try {
    if(typeof mxTelemetriaBLE==="undefined"||!mxTelemetriaBLE){
      throw new Error("El módulo de telemetría no está disponible.");
    }
    verTab("tiempos");
    mostrarSubvistaDatosP("estudio");
    mxTelemetriaBLE.abrir();
    mxTelemetriaBLE.vista("estudio");
    if(typeof mxTelemetriaVueltas!=="undefined"&&typeof mxTelemetriaVueltas.estudioSeleccionarReciente==="function")
      mxTelemetriaVueltas.estudioSeleccionarReciente();
  } catch(err) {
    console.error("No se pudo abrir el análisis de la tanda:",err);
    var estado=document.getElementById("bleEstudioEstado");
    if(estado)estado.textContent="No se pudo abrir el análisis de la tanda: "+err.message;
  }
}
function cambioMenuAmistoso() {
  var cuerpo = document.getElementById("contenidoAmistoso"), abrir = cuerpo.style.display === "none";
  if (!abrir && _soloIndividual) {
    detenerSalidaIndividual("Sesión detenida al cerrar el menú.");
    return;
  }
  cuerpo.style.display = abrir ? "block" : "none";
  document.getElementById("menuAmistoso").setAttribute("aria-expanded", abrir ? "true" : "false");
  document.getElementById("flechaAmistosa").textContent = abrir ? "▼" : "▶";
}
window.addEventListener("message", function(ev) {
  var s = _soloIndividual, d = ev.data;
  if (!s || ev.origin !== location.origin || ev.source !== s.iframe.contentWindow || !d || d.tipo !== "mx-solo-antena") return;
  if (d.error) { detenerSalidaIndividual(String(d.error) + " La salida queda detenida."); return; }
  if (typeof d.frame === "number") {
    if (d.frame > 0 && d.frame !== s.frame) { s.frame = d.frame; s.frameVisto = performance.now(); }
    s.camOk = d.camOk === true; s.calibrada = d.calibrada === true;
  }
  if (typeof d.paso === "number" && d.paso > s.pasoRecibido) {
    s.pasoRecibido = d.paso;
    if(s.metaGps)return;
    var recepcion = performance.now(), ahora = recepcion;
    if (Number.isFinite(d.monoTs) && Number.isFinite(performance.timeOrigin)) {
      var captura = d.monoTs - performance.timeOrigin;
      if (captura >= 0 && captura <= recepcion) ahora = captura;
    }
    if (s.fase !== "en_curso" || s.pausado || (s.reanudadoMono && ahora < s.reanudadoMono) || !camaraIndividualLista(s, recepcion) || !s.calibrada) return;
    avisarPasoMetaP(ahoraSrv());
    if (!s.ultimoPaso) {
      s.inicio = ahora; s.hora_inicio=ahoraSrv(); s.ultimoPaso = ahora; guardarResultadoIndividual(s);
      mxHablar("Primer paso detectado, cronómetro iniciado", vozP); return;
    }
    var lap = Math.round(ahora - s.ultimoPaso);
    if (s.vueltaInvalidada || (s.maxLapMs && lap > s.maxLapMs)) {
      mxCancelarIngeniero(); if (!s.vueltaInvalidada) hablarVueltaP("Vuelta anulada por tiempo máximo, pasa por meta para reiniciar");
      s.vueltaInvalidada = false; s.ultimoPaso = ahora;
      return;
    }
    var salaIndividual = usarSalaAmistosa() ? (amistosaCache.sala || {}) : (rootCache.sala || {});
    if (lap < (Number(salaIndividual.minLapSec) > 0 ? Number(salaIndividual.minLapSec) : 5) * 1000) return;
    if(!s.baseManual && typeof mxTelemetriaBLE!=="undefined" && Number.isFinite(performance.timeOrigin)){
      try {mxTelemetriaBLE.pasoIndividual(performance.timeOrigin+s.ultimoPaso+_offSrv,performance.timeOrigin+ahora+_offSrv);}
      catch(err){console.error("No se pudo asociar la telemetría a la vuelta:",err);document.getElementById("bleGuardadoP").textContent="La vuelta se cuenta, pero no se pudo asociar su telemetría: "+err.message;}
    }
    s.ultimoPaso = ahora; s.vueltas++; s.ultima = lap;
    if (s.vueltasFisicas !== undefined) s.vueltasFisicas++;
    registrarUsoMantenimientoP(s.sessionId,s.vueltasFisicas === undefined ? s.vueltas : s.vueltasFisicas);
    var record=!s.baseManual && s.mejor>0 && lap<s.mejor;
    if(s.baseManual){s.tiempos.push({ms:lap,manual:true});s.baseManual=false;}
    else {
      s.mejor = s.mejor ? Math.min(s.mejor, lap) : lap;s.tiempos.push(lap);
      if (typeof guardarHotlapP === "function") guardarHotlapP("solo:" + s.sessionId, lap, ahoraSrv(), s.moto_snapshot);
    }
    if(typeof mostrarPitBoardP==="function")mostrarPitBoardP(record,s.vueltas);
    document.getElementById("tiemposIndividual").textContent = textoTiemposIndividual(s);
    pintarVueltasSoloP();
    guardarResultadoIndividual(s); sincronizarHistorialIndividual(s);
    hablarVueltaP("Vuelta " + s.vueltas + ", " + fmtVoz(lap),lap,record);
    evaluarIngeniero(s.sessionId,typeof mxRadio!=="undefined"?mxRadio.vueltasConIncidentes(s.tiempos,s.incidentesRadio,true):s.tiempos,s.ultimoPaso,true,function(){return performance.now();},false);
  }
});
document.addEventListener("visibilitychange", function() {
  actualizarLipoP();
  if (!modoDemo && !_soloIndividual) actualizarSenalPiloto(document.visibilityState === "visible");
  if(document.visibilityState === "visible") {
    _anclaRelojPiloto=null;
    if(_tabAct==="sala")activarWakeLock();
    if(_tabAct==="sala" && _audioActivadoP) {
      if(_mxAudioCtx && _mxAudioCtx.state==="suspended") _mxAudioCtx.resume().catch(function(err){console.warn("No se pudo reanudar el audio:",err);});
      if("speechSynthesis" in window && speechSynthesis.paused) speechSynthesis.resume();
    }
  }
  if (_soloIndividual && document.visibilityState !== "visible") detenerSalidaIndividual("Sesión detenida: la aplicación dejó de estar visible.");
  if (!modoDemo) sincronizarCiclosPiloto();
  if (document.visibilityState === "visible" && window._mxPilotoOculto) {
    window._mxPilotoOculto = false;
    var aviso = document.getElementById("lblDeltaVivo");
    if (aviso) aviso.textContent = "⚠️ Al salir de la aplicación el audio puede detenerse. Mantén Piloto en pantalla y comprueba el audio.";
  } else if (document.visibilityState !== "visible") window._mxPilotoOculto = true;
});
window.addEventListener("pagehide", function() {
  if (_soloIndividual) detenerSalidaIndividual("Sesión detenida al salir de la aplicación.");
});

function registrarVuelta(pUid, evTs, esManual, identificable) {
  if (usarSalaAmistosa()) {
    var registroAmistoso = registrarVueltaAmistosa(pUid, evTs, esManual);
    if (registroAmistoso) registroAmistoso.then(function(){ if(esManual && pUid===uid)avisarPasoMetaP(evTs); }).catch(mostrarErrorSalaAmistosa);
    return;
  }
  var ah = Number(evTs || ahoraSrv());
  var participante = rootCache.sala && rootCache.sala.monitor && (rootCache.sala.monitor.participantes || {})[pUid];
  var p = ((pUid === uid) ? asegurarPilotoLocal(ah) : (rootCache.pilotos || {})[pUid]) || (!esManual && participante);
  if (!p) return;
  if (!esPilotoActivo(p, true) && (esManual || !participante)) {
    if (esManual) document.getElementById("lblDeltaVivo").textContent = "⚠️ Debes estar conectado para registrar una vuelta.";
    return;
  }
  if (p.eliminado && !(rootCache.sala && rootCache.sala.monitor)) {
    if (esManual) document.getElementById("lblDeltaVivo").innerHTML = "<span style='color:#ff4d5e'>💀 Eliminado en esta manga</span>";
    return;
  }
  var s = rootCache.sala || {}, st = s.estado || "ESPERA", dirOn = (s.dirTs && Math.abs(ah - Number(s.dirTs)) < 30000);
  if (s.excluidos && s.excluidos[pUid]) { if (esManual) document.getElementById("lblDeltaVivo").textContent = "⚠️ Dirección ha retirado al piloto de la lista."; return; }
  if (st === "RADAR") return;
  var minMs = mxMonitor.minimoVuelta(s,900,esManual);
  if (s.monitor && Number(s.tsInicio) === Number(s.monitor.inicio) &&
      (st === "EN_CURSO" || st === "FINISHED" || ((st === "SALIDA_30" || st === "VALLA_MX") && ah >= Number(s.tsInicio)))) {
    mxMonitor.registrar(FB, s.monitor.id, pUid, p, ah, minMs, esManual, identificable).then(function(res) {
      if (res.cambiado) {
        if(esManual && pUid===uid)avisarPasoMetaP(ah);
        return mxMonitor.proyectar(FB, res.sala.monitor, pUid);
      }
      if (esManual) document.getElementById("lblDeltaVivo").textContent = "⚠️ No se ha registrado la vuelta. Comprueba que la manga esté en curso y que el primer paso haya sido detectado.";
    }).catch(function(err) {
      console.error("No se pudo registrar la vuelta:", err);
      document.getElementById("lblDeltaVivo").textContent = "❌ No se pudo registrar la vuelta: " + err.message;
    });
    return;
  }
  if (_lockVtaLocal[pUid] && (ah - _lockVtaLocal[pUid]) < minMs) return;

  var enCuentaSalida = (st === "SALIDA_30" || st === "VALLA_MX") && (!Number(s.tsInicio || 0) || ah < Number(s.tsInicio));
  if (st === "WARMUP" || st === "TEST" || enCuentaSalida || (st === "ESPERA" && !esManual)) {
    if (esManual && enCuentaSalida) {
      document.getElementById("lblDeltaVivo").innerHTML = "<span style='color:#ffc107'>⏳ Espera a que se de la salida</span>";
      mxHablar("Espera a que se de la salida", vozP);
      return;
    }
    _lockVtaLocal[pUid] = ah; p.sensorOk = true;
    fetch(FB + "/pilotos/" + pUid + ".json", { method: "PATCH", body: JSON.stringify({ sensorOk: true }) }).catch(function(){});
    fetch(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ ultPasoTs: ah, ultPasoTxt: p.nombre + " (Prueba OK)" }) }).catch(function(){});
    if (pUid === uid) mxHablar("Paso de prueba detectado", vozP);
    pintarSalaUI(); return;
  }

  if (st === "ESPERA" && esManual) {
    if (dirOn) {
      document.getElementById("lblDeltaVivo").innerHTML = "<span style='color:#ffc107'>⏳ Espera a que Direccion lance la salida</span>";
      mxHablar("Espera a que Direccion lance la salida", vozP);
      return;
    }
    _lockVtaLocal[pUid] = ah;
    var snapInicio=motoActivaSnapshot();
    s.estado = "EN_CURSO"; s.tsInicio = ah; p.tsUltimoPaso = 0; p.monitorLegacyTs = ah; p.baseManual = false;
    p.setup_snapshot=snapInicio.setup;p.moto_snapshot=snapInicio;
    fetch(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ estado: "EN_CURSO", tsInicio: ah }) }).catch(function(){});
    fetch(FB + "/pilotos/" + pUid + ".json", { method: "PATCH", body: JSON.stringify({ tsUltimoPaso: 0, monitorLegacyTs: ah, baseManual:false, setup_snapshot:p.setup_snapshot, moto_snapshot:p.moto_snapshot, enPista: true, tsActivo: ah }) }).catch(function(){});
    document.getElementById("lblDeltaVivo").innerHTML = "<span style='color:#20c997'>⏱️ Pista abierta — esperando primer paso por meta</span>";
    mxHablar("Pista abierta, esperando primer paso por meta", vozP);
    pintarSalaUI(); return;
  }

  var ult = Number(p.tsUltimoPaso || 0);
  if (ult && s.tsInicio && ult < Number(s.tsInicio)) ult = 0;
  if (!ult) {
    if (esManual) { document.getElementById("lblDeltaVivo").textContent = "Espera al primer paso detectado por la antena."; return; }
    _lockVtaLocal[pUid] = ah; p.tsUltimoPaso = ah;
    fetch(FB + "/pilotos/" + pUid + ".json", { method:"PATCH", body:JSON.stringify({tsUltimoPaso:ah,sensorOk:true,enPista:true,tsActivo:ah}) })
      .then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);})
      .catch(function(err){
        if(p.tsUltimoPaso===ah)p.tsUltimoPaso=0;
        if(_lockVtaLocal[pUid]===ah)delete _lockVtaLocal[pUid];
        console.error("No se pudo registrar el primer paso:",err);document.getElementById("lblDeltaVivo").textContent="❌ No se pudo registrar el primer paso: "+err.message;
      });
    return;
  }
  var baseT = ult, lap = ah - baseT, maximo = mxMonitor.maximoVuelta(s);
  if (ult && maximo && lap > maximo) {
    if (esManual) {
      document.getElementById("lblDeltaVivo").textContent = "La vuelta supera el tiempo máximo y no se ha registrado.";
      return;
    }
    var anteriorMaximo=Object.assign({},p);
    _lockVtaLocal[pUid]=ah;
    p.tsUltimoPaso=ah;p.vueltaInvalidada=false;p.invalidacionTs=ult+maximo;p.baseManual=false;
    fetch(FB+"/pilotos/"+encodeURIComponent(pUid)+".json",{method:"PATCH",body:JSON.stringify({
      tsUltimoPaso:ah,vueltaInvalidada:false,invalidacionTs:p.invalidacionTs,baseManual:false
    })}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);})
      .then(function(){if(pUid===uid)document.getElementById("lblDeltaVivo").textContent="Tiempo máximo superado; crono reiniciado sin contar vuelta.";})
      .catch(function(err){Object.assign(p,anteriorMaximo);if(_lockVtaLocal[pUid]===ah)delete _lockVtaLocal[pUid];console.error("No se pudo reiniciar el crono tras el tiempo máximo:",err);document.getElementById("lblDeltaVivo").textContent="❌ No se pudo reiniciar el crono: "+err.message;});
    return;
  }
  if (ult && lap < minMs) return;
  _lockVtaLocal[pUid] = ah;
  if (lap < (esManual ? 900 : 1500)) {
    p.tsUltimoPaso = ah;
    fetch(FB + "/pilotos/" + pUid + ".json", { method: "PATCH", body: JSON.stringify({ tsUltimoPaso: ah, enPista: true, tsActivo: ah }) }).catch(function(){});
    if (esManual) {
      document.getElementById("lblDeltaVivo").innerHTML = "<span style='color:#20c997'>⏱️ Crono en marcha</span>";
      if(pUid===uid)avisarPasoMetaP(ah);
    }
    return;
  }

  var v = (p.vueltas || 0) + 1, mej = (!p.mejorMs || lap < p.mejorMs) ? lap : p.mejorMs;
  var heatTag = Number(s.tsInicio || 0) || "free", lk = pUid + "_" + heatTag + "_v" + v;

  var aplicarPaso = function() {
    if (_soloIndividual) return;
    if(esManual && pUid===uid)avisarPasoMetaP(ah);
    var tiempoManual = !!esManual || (!!ult && !!p.baseManual);
    p.baseManual = !!esManual;
    p.tsUltimoPaso = ah; p.vueltas = v; p.ultimaMs = lap; p.mejorMs = mej; p.monitorLegacyTs = Number(s.tsInicio) || null;
    if (pUid === uid && _ultLapSinc !== ah) {
      _ultLapSinc = ah; _ultVtasSinc = v; _bombaExplotada = false;
      mxGar.procesarMiVuelta(lap, mej, ordenarPilotos(rootCache.pilotos, s), "lblDeltaVivo", "deltaBol");
    }
    _lastSalaSig = "";
    pintarSalaUI();
    fetch(FB + "/pilotos/" + pUid + ".json", { method: "PATCH", body: JSON.stringify({ vueltas: v, ultimaMs: lap, ultimaTs:ah, ultimaManual:tiempoManual, baseManual:!!esManual, mejorMs: mej, tsUltimoPaso: ah, monitorLegacyTs: Number(s.tsInicio) || null, enPista: true, tsActivo: ahoraSrv() }) }).catch(function(){});
    var patchS = { ultPasoTs: ah, ultPasoTxt: p.nombre + " #" + (p.dorsal || "1") + " (" + fmt(mej) + ")" };
    if (!s.hotlapMs || lap < Number(s.hotlapMs)) { patchS.hotlapMs = lap; patchS.hotlapTxt = p.nombre + " — " + fmt(lap); }
    fetch(FB + "/sala.json", { method: "PATCH", body: JSON.stringify(patchS) }).catch(function(){});
  };

  if (esManual) {
    aplicarPaso();
    fetch(FB + "/pasos_lock/" + lk + ".json", { method: "PUT", body: JSON.stringify({ ok: true, ts: ah }) }).catch(function(){});
  } else {
    fbJson(FB + "/pasos_lock/" + lk + ".json").then(function(ex) {
      if (_soloIndividual || (ex && ex.ok)) return;
      return fbJson(FB + "/pasos_lock/" + lk + ".json", { method: "PUT", body: JSON.stringify({ ok: true, ts: ah }) }).then(aplicarPaso);
    }).catch(function(){});
  }
}
function minimoManualP(sala) { return mxMonitor.minimoVuelta(sala,900,true); }
function registrarPasoGpsIndividual() {
  var s=_soloIndividual, ahora=performance.now();
  if(!s || !s.metaGps || s.modoSolo!=="LIBRE" || s.fase!=="en_curso" || s.pausado ||
     !s.calibrada || !camaraIndividualLista(s,ahora) || document.visibilityState!=="visible")return false;
  if(s.ultimoPaso && ahora-s.ultimoPaso<10000)return false;
  if(!s.ultimoPaso){
    s.inicio=ahora;s.hora_inicio=ahoraSrv();s.ultimoPaso=ahora;s.baseManual=true;
    guardarResultadoIndividual(s);
    document.getElementById("estadoIndividual").textContent="Primer paso GPS aproximado: cronómetro iniciado.";
    mxHablar("Primer paso GPS aproximado, cronómetro iniciado",vozP);
    return true;
  }
  if(s.vueltaInvalidada || (s.maxLapMs && ahora-s.ultimoPaso>s.maxLapMs)){
    s.vueltaInvalidada=false;s.ultimoPaso=ahora;s.baseManual=true;
    document.getElementById("estadoIndividual").textContent="Paso GPS aproximado: vuelta anterior anulada.";
    return true;
  }
  var vueltas=s.vueltas;
  sumarVueltaManual();
  if(s.vueltas>vueltas)document.getElementById("estadoIndividual").textContent="Vuelta GPS aproximada registrada.";
  return s.vueltas>vueltas;
}
function sumarVueltaManual() {
  desbloquearAudioP(false);
  if (_soloIndividual && _soloIndividual.pausado) {
    document.getElementById("estadoIndividual").textContent="Reanuda el cronómetro antes de anotar una vuelta.";
    return;
  }
  var sala=usarSalaAmistosa()?(amistosaCache.sala||{}):(rootCache.sala||{}), ahora=ahoraSrv();
  var p=_soloIndividual || (usarSalaAmistosa()?(amistosaCache.pilotos||{})[uid]:
    sala.monitor?(sala.monitor.participantes||{})[uid]:(rootCache.pilotos||{})[uid]);
  var base=_soloIndividual ? Number(p.ultimoPaso)||0 : Number(p&&p.tsUltimoPaso)||0;
  if(!_soloIndividual && base && Number(sala.tsInicio)>base)base=0;
  var transcurrido=_soloIndividual ? performance.now()-base : ahora-base;
  if(base && transcurrido<minimoManualP(sala)){
    if(_soloIndividual)p.avisoManualHasta=performance.now()+2000;
    document.getElementById(_soloIndividual?"estadoIndividual":"lblDeltaVivo").textContent="⏳ Espera el tiempo mínimo de vuelta";
    return;
  }
  if(_soloIndividual){
    if(p.fase!=="en_curso" || !base || p.vueltaInvalidada || (p.maxLapMs && transcurrido>p.maxLapMs)){
      document.getElementById("estadoIndividual").textContent="Espera una vuelta válida iniciada por la cámara.";return;
    }
    avisarPasoMetaP(ahora);
    var lap=Math.round(transcurrido);
    p.ultimoPaso=performance.now();p.vueltas++;p.ultima=lap;p.tiempos.push({ms:lap,manual:true});p.baseManual=true;
    if (p.vueltasFisicas !== undefined) p.vueltasFisicas++;
    registrarUsoMantenimientoP(p.sessionId,p.vueltasFisicas === undefined ? p.vueltas : p.vueltasFisicas);
    if(typeof mostrarPitBoardP==="function")mostrarPitBoardP(false,p.vueltas);
    document.getElementById("tiemposIndividual").textContent=textoTiemposIndividual(p);
    guardarResultadoIndividual(p);sincronizarHistorialIndividual(p);
    document.getElementById("estadoIndividual").textContent="Vuelta manual anotada; tiempo aproximado.";
    return;
  }
  registrarVuelta(uid,ahora,true);
}

function manejarEventoAntena(ev) {
  if (_pilotoEnDireccion && window.parent._dirIniciado) return;
  if (_soloIndividual) { if (ev && ev.antId && ev.ts) _ultEvP[ev.antId + ":" + ev.ts] = true; return; }
  if (usarSalaAmistosa()) return;
  if (!ev || !ev.ts || !ev.antId || _ultEvP[ev.antId + ":" + ev.ts]) return;
  _ultEvP[ev.antId + ":" + ev.ts] = true;
  var salaEvento=rootCache.sala||{},monitorActual=salaEvento.monitor;
  if (ev.sesionWarmup && salaEvento.warmupMonitor &&
      ev.sesionWarmup === salaEvento.warmupMonitor.id) {
    if (ev.pilotoUid === uid && (rootCache.pilotos || {})[uid])
      return mxMonitor.registrarWarmup(FB, ev, rootCache.pilotos[uid], (Number(salaEvento.minLapSec) || 5) * 1000)
        .catch(function(err) { delete _ultEvP[ev.antId + ":" + ev.ts]; console.error("No se pudo registrar el Warm-Up:", err); document.getElementById("lblDeltaVivo").textContent = "❌ No se pudo registrar el Warm-Up: " + err.message; });
    return;
  }
  var monitorEvento=!ev.sesionMonitor?monitorActual:(monitorActual&&ev.sesionMonitor===monitorActual.id?monitorActual:(salaEvento.monitorHistorial||{})[ev.sesionMonitor]);
  var archivo=!!(monitorEvento&&monitorActual&&monitorEvento.id!==monitorActual.id);
  var tsEvento = Number(ev.ts), ahoraEvento = ahoraSrv();
  var tardio = monitorEvento && monitorEvento.estado === "FINALIZADO" &&
    (!ev.sesionMonitor || ev.sesionMonitor === monitorEvento.id);
  if (ev.sesionMonitor && !monitorEvento) return;
  if (archivo||tardio||Math.abs(ahoraEvento - tsEvento) < 6000 ||
      (monitorEvento && monitorEvento.estado === "ACTIVO" && tsEvento >= Number(monitorEvento.inicio) && tsEvento <= ahoraEvento + 5000)) {
    var s = rootCache.sala || {};
    if (!archivo&&!tardio&&s.estado === "RADAR") return;
    if (ev.antId === "radar" || ev.antId === "radar_a" || ev.antId === "radar_b" || /^sector_\d+$/.test(ev.antId)) return;
    if (!ev.pilotoUid && (monitorEvento || ["EN_CURSO", "VALLA_MX", "SALIDA_30"].indexOf(s.estado) >= 0)) return;
    var dirOn = (s.dirTs && Math.abs(ahoraSrv() - Number(s.dirTs)) < 30000);
    var participantesEvento=monitorEvento&&monitorEvento.participantes;
    var target = ev.pilotoUid || "", ambiguo = false;
    if(!ambiguo && target===uid && Math.abs(ahoraEvento-tsEvento)<5000)avisarPasoMetaP(tsEvento);
    if (monitorEvento && (monitorEvento.estado === "ACTIVO" || tardio || archivo) && Number(ev.ts) >= Number(monitorEvento.inicio)) {
      if (!tardio && !archivo && dirOn && (!target || (!ambiguo && target !== uid))) {
        delete _ultEvP[ev.antId + ":" + ev.ts];
        return;
      }
      return mxMonitor.registrarEventoConReintento(FB, monitorEvento.id, ev, ambiguo ? "" : target, (participantesEvento||rootCache.pilotos||{})[target], (Number(s.minLapSec) || 5) * 1000, ambiguo, function(err) {
        console.error("No se pudo registrar el paso; reintentando:", err); document.getElementById("lblDeltaVivo").textContent = "❌ Paso pendiente; reintentando: " + err.message;
      }).then(function(res) {
        if (res.cambiado && res.resultado.archivo)
          mxMonitor.guardarClasificacionAutomatica(FB, (res.sala.monitorHistorial || {})[monitorEvento.id], function(err) {
            console.error("No se pudo actualizar la clasificación archivada:", err);
            document.getElementById("lblDeltaVivo").textContent = "❌ No se pudo actualizar la clasificación archivada: " + err.message;
          });
        if (res.cambiado && res.sala.monitor && res.sala.monitor.id === monitorEvento.id && res.sala.monitor.estado === "FINALIZADO")
          mxMonitor.guardarClasificacionAutomatica(FB, res.sala.monitor, function(err) {
            console.error("No se pudo publicar la clasificación:", err);
            document.getElementById("lblDeltaVivo").textContent = "❌ No se pudo publicar la clasificación: " + err.message;
          });
        if (res.cambiado && !res.resultado.archivo)
          (res.resultado.pilotosDepurados || []).filter(function(pid){ return pid !== res.resultado.pilotoId; }).forEach(function(pid){
            mxMonitor.proyectar(FB, res.sala.monitor, pid).catch(function(err){ console.error("No se pudieron actualizar los pasos antiguos:",err); document.getElementById("lblDeltaVivo").textContent="❌ No se pudieron actualizar los pasos antiguos: "+err.message; });
          });
        if (res.cambiado && res.resultado.pilotoId && !res.resultado.archivo) return mxMonitor.proyectar(FB, res.sala.monitor, res.resultado.pilotoId).catch(function(err) {
          console.error("No se pudo actualizar la clasificación:", err); document.getElementById("lblDeltaVivo").textContent = "❌ No se pudo actualizar la clasificación: " + err.message;
        });
      }).catch(function(err) {
        console.error("No se pudo recuperar el paso:", err); document.getElementById("lblDeltaVivo").textContent = "❌ " + err.message;
      });
      return;
    }
    if (target && (target === uid || !dirOn)) registrarVuelta(target, Number(ev.ts), false, true);
  }
}

function pintarAntStatusP() {
  var ants = usarSalaAmistosa() ? (amistosaCache.antenas || {}) : (rootCache.antenas || {}), ah = ahoraSrv();
  var aks = Object.keys(ants).filter(function(k){ return Math.abs(ah - Number(ants[k].ts || 0)) < 15000; });
  var lA = document.getElementById("lblAntVivo");
  lA.textContent = aks.length ? ("📡 ANTENAS: " + aks.length + " CONECTADA(S) ✓") : "📡 ANTENAS: DESCONECTADAS";
  lA.style.color = aks.length ? "#00e676" : "#ff4d5e";
}

function renderSwatches(g) {
  var cs = (g && Array.isArray(g.colores)) ? g.colores.slice(0, 3) : [];
  return cs.map(function(c){ return '<span class="mx-sw" style="background:' + esc(c.hex || "#fff") + '"></span>'; }).join("");
}

function marcarInicioMonitorP(id) {
  if (_monitorInicioP || _monitorInicioIdP === id || Date.now() < _monitorInicioReintentoP) return;
  _monitorInicioIdP = id;
  _monitorInicioP = true;
  mxMonitor.marcarInicio(FB, id).catch(function(err) {
    _monitorInicioIdP = "";
    _monitorInicioReintentoP = Date.now() + 5000;
    console.error("No se pudo sincronizar la salida:", err);
    document.getElementById("lblEstadoSala").textContent = "❌ No se pudo sincronizar la salida; reintentando";
  }).finally(function(){ _monitorInicioP = false; });
}

function actualizarSemaforoP() {
  var usaAmistosa = usarSalaAmistosa(), base = usaAmistosa ? rutaSalaAmistosa() : FB;
  var s = usaAmistosa ? (amistosaCache.sala || {}) : (rootCache.sala || {}), est = s.estado || "ESPERA", t0 = Number(s.tsInicio || 0), ah = ahoraSrv();
  mxProgramarAudioPlan(s.audioPlan,vozP);
  var salidaAt = Number(s.salidaAt) || 0;
  var salidaCancelada = salidaAt && !usaAmistosa && s.monitor && s.monitor.estado === "ACTIVO" && Number(s.monitor.cierreTs) > 0 && Number(s.monitor.cierreTs) <= salidaAt;
  var salidaActiva = salidaAt && !salidaCancelada && ["WARMUP", "SALIDA_30", "VALLA_MX", "EN_CURSO"].indexOf(est) >= 0;
  mxProgramarSalida(salidaActiva ? (usaAmistosa ? amistosaId : "oficial") + ":" + salidaAt : "", salidaAt, function() {
    if (est === "WARMUP" || !Array.isArray(s.audioPlan) || !s.audioPlan.length) mxBeep(1100,260);
    vibrar([180,70,180]);
    if (est === "WARMUP") { actualizarSemaforoP(); return; }
    ultSegSemP = -999; _salidaShowHasta = Date.now() + 1800;
    var overlay = document.getElementById("overlaySem");
    overlay.style.display = "flex"; overlay.style.background = "#00c853";
    document.getElementById("numSem").textContent = "¡SALIDA!";
    document.getElementById("txtSem").textContent = est === "VALLA_MX" ? "¡VALLA ABAJO!" : "A TOPE";
    if (est === "VALLA_MX") document.getElementById("gateBar").classList.add("drop");
  });
  aplicarBanderaUI(s, "banBanderaAmP");
  var claveBandera = (usaAmistosa ? amistosaId : "oficial") + ":" + String(s.bandera || "") + ":" + String(s.banderaTs || "");
  if (s.banderaTs && claveBandera !== _ultimaBanderaPiloto) {
    _ultimaBanderaPiloto = claveBandera;
    if (Math.abs(ah - Number(s.banderaTs)) < 10000 &&
        !(typeof radioBanderaPropiaP === "function" && radioBanderaPropiaP(claveBandera))) {
      if (s.bandera === "AMARILLA") mxHablar("Atención, bandera amarilla en " + String(s.zonaBandera || "pista").slice(0, 80) + ", precaución.", vozP);
      else if (s.bandera === "VERDE") mxHablar("Pista libre, bandera verde.", vozP);
      else if (s.bandera === "ROJA") mxHablar("Bandera roja. Detén el vehículo y vuelve a boxes.", vozP);
    }
  }
  var ov = document.getElementById("overlaySem"), nowLoc = Date.now(), dirOn = usaAmistosa ? false : (s.dirTs && Math.abs(ah - Number(s.dirTs)) < 30000);
  if (salidaCancelada) { _salidaShowHasta = 0; ov.style.display = "none"; return; }
  if (!usaAmistosa && !dirOn && s.monitor && s.monitor.estado === "ACTIVO" &&
      (est === "VALLA_MX" || est === "SALIDA_30") && t0 > 0 && ah >= t0 &&
      (!mxMonitor.limite(s.monitor) || ah < mxMonitor.limite(s.monitor))) marcarInicioMonitorP(s.monitor.id);

  if (est === "WARMUP" && t0 > 0) {
    var dfW = t0 - ah, sgW = Math.max(0, Math.ceil(dfW / 1000));
    if (salidaAt && ah < salidaAt) {
      document.getElementById("lblEstadoSala").textContent = "WARM-UP COMIENZA EN " + Math.ceil((salidaAt - ah) / 1000) + " s";
    } else if (dfW > 0 && sgW !== _ultSecWuP) {
      _ultSecWuP = sgW; _wuFinAvisoP = false;
      var mW = Math.floor(sgW / 60), sW = sgW % 60, mmss = (mW < 10 ? "0" : "") + mW + ":" + (sW < 10 ? "0" : "") + sW;
      document.getElementById("lblEstadoSala").textContent = "WARM-UP " + mmss;
      document.getElementById("vivoReloj").textContent = "🔥 " + mmss;
      var rbW = document.getElementById("relBol"); if (rbW) rbW.textContent = "🔥 " + mmss;
      if (!dirOn && (!Array.isArray(s.audioPlan)||!s.audioPlan.length)) {
        if (sgW === 60) mxHablar("Ultimo minuto de warm-up", vozP);
        else if (sgW === 30) mxHablar("Treinta segundos de warm-up", vozP);
        else if (sgW === 10) mxHablar("Diez segundos para fin de warm-up", vozP);
      }
    } else if (dfW <= 0 && !_wuFinAvisoP) {
      _wuFinAvisoP = true; _ultSecWuP = 0;
      if (!dirOn && (!Array.isArray(s.audioPlan)||!s.audioPlan.length)) {
        mxBeep(980, 220);
        mxHablar("Fin de warm-up. Atencion pilotos, llamada a parrilla de salida", vozP);
        s.estado = "ESPERA"; s.tsInicio = 0;
        fetch(base + "/sala.json", { method: "PATCH", body: JSON.stringify({ estado: "ESPERA", tsInicio: 0 }) }).catch(function(){});
      }
    }
  } else {
    _ultSecWuP = -1;
  }

  if (est === "ESPERA" || est === "WARMUP" || est === "TEST" || est === "RADAR") { _salidaShowHasta = 0; ultSegSemP = -99; }

  if ((est === "SALIDA_30" || est === "VALLA_MX") && t0 > 0) {
    var df = t0 - ah, tCue = salidaAt || Number(s.tsCuenta || 0) || t0, dfCue = tCue - ah, sgCue = Math.ceil(dfCue / 1000);
    var leds = document.getElementById("semLeds"), gBox = document.getElementById("gateBox"), gBar = document.getElementById("gateBar");
    if (df > 0 && dfCue <= 31000) {
      ov.style.display = "flex";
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
      if (sgCue !== ultSegSemP) {
        ultSegSemP = sgCue;
        if (!dirOn && (!Array.isArray(s.audioPlan)||!s.audioPlan.length)) {
          if (est === "VALLA_MX") {
            if (sgCue === 20) mxHablar("Quedan veinte segundos", vozP);
            else if (sgCue <= 10 && sgCue >= 5) mxHablar(String(sgCue), vozP);
          } else {
            if (sgCue === 20) mxHablar("Quedan veinte segundos", vozP);
            else if (sgCue === 10) mxHablar("Diez segundos", vozP);
            else if (sgCue <= 5 && sgCue >= 1) mxHablar(String(sgCue), vozP);
          }
        }
      }
    } else if (df <= 0 && (ultSegSemP !== -999 || nowLoc < _salidaShowHasta)) {
      if (ultSegSemP !== -999) {
        ultSegSemP = -999; _salidaShowHasta = (df > -4000) ? (nowLoc + 1800) : 0;
        if (_salidaShowHasta && !salidaAt) { mxBeep(1100, 260); if (!dirOn) mxHablar("¡SALIDA!", vozP); }
        if (!dirOn) {
          if (!usaAmistosa && s.monitor) marcarInicioMonitorP(s.monitor.id);
          else { s.estado = "EN_CURSO"; fetch(base + "/sala.json", { method: "PATCH", body: JSON.stringify({ estado: "EN_CURSO" }) }).catch(function(){}); }
        }
      }
      if (nowLoc < _salidaShowHasta) {
        ov.style.display = "flex"; ov.style.background = "#00c853";
        document.getElementById("numSem").textContent = "¡SALIDA!"; document.getElementById("txtSem").textContent = (est === "VALLA_MX") ? "¡VALLA ABAJO!" : "A TOPE";
        if (est === "VALLA_MX") gBar.classList.add("drop");
        else { var ls2 = leds.children; for (var li2 = 0; li2 < ls2.length; li2++) ls2[li2].className = "sem-led go"; }
      } else if (ov.style.display !== "none") {
        ov.style.display = "none";
      }
    } else if (nowLoc >= _salidaShowHasta) {
      if (ov.style.display !== "none") ov.style.display = "none";
    }
  } else if (est === "EN_CURSO" && ultSegSemP >= -5 && ultSegSemP !== -999 && t0 > 0 && ah >= t0 && (ah - t0) < 2500) {
    ultSegSemP = -999; _salidaShowHasta = nowLoc + 1800; if (!salidaAt) mxBeep(1100, 260);
    ov.style.display = "flex"; ov.style.background = "#00c853";
    document.getElementById("numSem").textContent = "¡SALIDA!"; document.getElementById("txtSem").textContent = "A TOPE";
  } else if (nowLoc >= _salidaShowHasta) {
    if (ov.style.display !== "none") ov.style.display = "none";
  }
}

function actualizarCuentaMangaP() {
  var usaAmistosa = usarSalaAmistosa(), s = usaAmistosa ? (amistosaCache.sala || {}) : (rootCache.sala || {});
  if (!usaAmistosa && s.monitor && s.monitor.estado === "ACTIVO") {
    var limiteMonitor = mxMonitor.limite(s.monitor);
    if (!s.monitor.requiereConfirmacionDireccion && limiteMonitor && ahoraSrv() >= limiteMonitor + 60000 && !_monitorFinP && _monitorFinAuthIdP!==s.monitor.id && Date.now() >= _monitorFinReintentoP) {
      _monitorFinP = true;
      mxRecuperarPasosAntesDeCerrar(FB, s.monitor.id, function(){ return rootCache; }, manejarEventoAntena).then(function() {
        return mxMonitor.finalizar(FB, s.monitor.id, false);
      }).then(function(resultado) {
        if(!resultado || !resultado.sala || !resultado.sala.monitor || resultado.sala.monitor.estado !== "FINALIZADO") {
          _monitorFinReintentoP=Date.now()+5000;return;
        }
        if(rootCache.sala&&rootCache.sala.monitor&&rootCache.sala.monitor.id===s.monitor.id) rootCache.sala=resultado.sala;
        _monitorFinAuthIdP="";
        pintarSalaUI();
      }).catch(function(err) {
        var permiso=String(err&&err.message||err).match(/HTTP\s+(401|403)\b/i);
        if(permiso)_monitorFinAuthIdP=s.monitor.id;
        else _monitorFinReintentoP = Date.now() + 5000;
        console.error("No se pudo finalizar la sesión:", err);
        document.getElementById("lblEstadoSala").textContent = permiso ?
          "CIERRE PENDIENTE · HTTP "+permiso[1]+" · REINTENTO AUTOMÁTICO DETENIDO" :
          "❌ No se pudo sincronizar el final; reintentando";
      }).finally(function(){ _monitorFinP = false; });
    }
  }
  if (usaAmistosa && s.estado === "EN_CURSO" && uid === amistosaCache.hostUid) {
    var inicioAm = Number(s.esperarPrimerPaso ? s.inicioCrono : s.tsInicio) || 0;
    var naturalAm = inicioAm && Number(s.duracionMin) > 0 ? inicioAm + Number(s.duracionMin) * 60000 : 0;
    var finAm = Number(s.cierreTs) || naturalAm;
    if (naturalAm && finAm) finAm = Math.min(naturalAm, finAm);
    var heatIdAuto=String(s.heatId||s.tsInicio||"");
    if (finAm && ahoraSrv() >= finAm + 60000 && _amFinAuthIdP!==heatIdAuto && Date.now() >= _amFinReintento) {
      _amFinReintento = Date.now() + 5000;
      finalizarMangaAmistosa("Tiempo cumplido", false, true);
    }
  }
  var finalizada=usaAmistosa?s.estado==="FINISHED":s.estado==="FINISHED"||!!(s.monitor&&s.monitor.estado==="FINALIZADO");
  var cierrePendiente=usaAmistosa?!!s.cierreTs&&!finalizada:!!(s.monitor&&s.monitor.cierreTs)&&!finalizada;
  var lblEstado=document.getElementById("lblEstadoSala");
  if(cierrePendiente) {
    var authCierreDetenido=usaAmistosa?String(s.heatId||s.tsInicio||"")===_amFinAuthIdP:
      !!(s.monitor&&_monitorFinAuthIdP===s.monitor.id);
    lblEstado.textContent=authCierreDetenido ?
      "CIERRE PENDIENTE · HTTP 401/403 · REINTENTO AUTOMÁTICO DETENIDO" : "⏳ MANGA DETENIDA · SINCRONIZANDO";
    return;
  }
  if(finalizada) {
    if(/MANGA DETENIDA · SINCRONIZANDO|CIERRE PENDIENTE/.test(lblEstado.textContent))lblEstado.textContent="MANGA FINALIZADA";
    return;
  }
  var inicio = Number(s.tsInicio || 0), duracion = Number(s.duracionMin || 0);
  if (usaAmistosa && s.esperarPrimerPaso) inicio = Number(s.inicioCrono) || 0;
  if (!usaAmistosa && s.monitor) inicio = mxMonitor.inicioCrono(s.monitor);
  var cuentaMonitor = !usaAmistosa && s.monitor && s.monitor.estado === "ACTIVO" && (s.estado === "VALLA_MX" || s.estado === "SALIDA_30");
  var ahora=ahoraSrv();
  if ((s.estado !== "EN_CURSO" && !cuentaMonitor) || inicio <= 0 || (duracion <= 0 && s.modoJuego!=="ENTRENAMIENTO") || ahora < inicio) return;
  var restante = duracion>0?inicio+duracion*60000-ahora:0;
  var entrenamiento=s.modoJuego==="ENTRENAMIENTO";
  var texto=entrenamiento ? ("ENTRENO "+fmtCrono(Math.max(0,ahora-inicio)/1000)+(duracion>0?" · RESTAN "+fmtCuentaRegresivaManga(restante):"")) :
    (restante > 0 ? ("MANGA " + fmtCuentaRegresivaManga(restante)) : "FIN MANGA");
  var lbl = document.getElementById("lblEstadoSala");
  if (lbl.textContent !== texto) lbl.textContent = texto;
  if (duracion>0 && restante <= 0) {
    if (!usaAmistosa && s.monitor) return;
    if (!avisoFinManga) {
      avisoFinManga = true;
      var dirOn = s.dirTs && Math.abs(ahoraSrv() - Number(s.dirTs)) < 30000;
      if (!dirOn) mxHablar(entrenamiento?"Fin del entrenamiento libre":"Tiempo de manga cumplido, bandera a cuadros", vozP);
    }
  }
}

function pintarSalaUI() {
  if (_soloIndividual) return;
  if (!modoDemo) sincronizarCiclosPiloto();
  var usaAmistosa = usarSalaAmistosa();
  var s = usaAmistosa ? (amistosaCache.sala || {}) : (rootCache.sala || {});
  if (!usaAmistosa) guardarClasificacionAutomaticaP();
  var usoPiloto=usaAmistosa?(amistosaCache.pilotos||{})[uid]:s.monitor?(s.monitor.participantes||{})[uid]:(rootCache.pilotos||{})[uid];
  comprobarEntradaPushP();
  comprobarHotlapP();
  if (s.estado==="EN_CURSO" && usoPiloto) {
    var sesionMantenimiento=mxRadio.sesion(s,usaAmistosa?amistosaId:"oficial");
    registrarUsoMantenimientoP(sesionMantenimiento,Number(usoPiloto.vueltas)||0);
    if(Number.isInteger(usoPiloto.caidas))registrarCaidasMantenimientoP(sesionMantenimiento,usoPiloto.caidas);
  }
  actualizarBotonParadaPersonalP();
  if(typeof radioActualizarP==="function")radioActualizarP(s,usaAmistosa);
  if (usaAmistosa) cantarVueltaAmistosa(s, (amistosaCache.pilotos || {})[uid], amistosaId);
  else _vozAmistosaSesion = "";
  pintarRevisionAmistosa();
  if(usaAmistosa)sincronizarHistorialAmistosoLocal();
  else if(s.monitor&&s.monitor.estado!=="ACTIVO"&&Number(s.monitor.fin)>0&&mxGar.finalizarTandaLocal)mxGar.finalizarTandaLocal("monitor:"+s.monitor.id,s.monitor.fin);
  var pObj = usaAmistosa ? (amistosaCache.pilotos || {}) : (rootCache.pilotos || {});
  var gar = usaAmistosa ? (amistosaCache.garaje || {}) : (rootCache.garaje || {}), ah = ahoraSrv();
  if (!usaAmistosa && s.monitor) {
    var snapMonitor=(s.monitor.participantes||{})[uid];
    if(s.monitor.estado==="ACTIVO"&&snapMonitor&&!snapMonitor.setup_snapshot&&!_monitorSetupP&&Date.now()>=_monitorSetupReintentoP){
      _monitorSetupP=true;
      mxMonitor.fijarSetup(FB,s.monitor.id,uid,motoActivaSnapshot()).then(function(res){
        if(res.cambiado){rootCache.sala=res.sala;pintarSalaUI();}
      }).catch(function(err){
        _monitorSetupReintentoP=Date.now()+5000;
        console.error("No se pudo congelar el setup de la tanda:",err);
        document.getElementById("lblDeltaVivo").textContent="No se pudo guardar el setup de esta tanda: "+err.message;
      }).finally(function(){_monitorSetupP=false;});
    }
    if (s.monitor.estado === "ACTIVO" && pObj[uid] && !(s.monitor.participantes || {})[uid] && !_monitorUnionP && Date.now() >= _monitorUnionReintentoP) {
      _monitorUnionP = true;
      mxMonitor.unirse(FB, s.monitor.id, uid, Object.assign({}, pObj[uid], { motoId: ((rootCache.garaje || {})[uid] || {}).motoId || "" }), motoActivaSnapshot()).then(function(res) {
        if (res.cambiado) return mxMonitor.proyectar(FB, res.sala.monitor, uid);
      }).catch(function(err) {
        _monitorUnionReintentoP = Date.now() + 5000;
        console.error("No se pudo unir al piloto a la sesión:", err);
        document.getElementById("lblDeltaVivo").textContent = "❌ No se pudo unir a la sesión; reintentando";
      }).finally(function(){ _monitorUnionP = false; });
    }
    if (_monitorSincId !== s.monitor.id) { _monitorSincId = s.monitor.id; _ultVtasSinc = -1; _ultLapSinc = 0; _lastSalaSig = ""; }
    var enMonitor = mxMonitor.lista(pObj, s);
    pObj = {};
    enMonitor.forEach(function(p){ pObj[p.id] = p; });
  }
  pintarAntStatusP();
  if (!usaAmistosa && pObj[uid]) {
    var vAct = Number(pObj[uid].vueltas || 0), lAct = Number(pObj[uid].ultimaMs || 0), tsP = Number((s.monitor ? pObj[uid].ultimaTs : pObj[uid].tsUltimoPaso) || 0);
    var proyeccionAnterior = !s.monitor && pObj[uid].monitorInicio && Number(pObj[uid].monitorLegacyTs || 0) !== Number(s.tsInicio || 0);
    if (!proyeccionAnterior && _ultVtasSinc >= 0 && vAct > _ultVtasSinc && lAct > 0 && tsP && tsP !== _ultLapSinc) {
      _ultLapSinc = tsP; _bombaExplotada = false;
      if (!pObj[uid].ultimaManual || s.modoJuego === "ENTRENAMIENTO") {
        var miCategoria=mxCategoriaParticipante(pObj[uid],gar[uid]);
        var rivalesCategoria=ordenarPilotos(pObj, s).filter(function(p){return mxCategoriaParticipante(p,gar[p.id])===miCategoria;});
        mxGar.procesarMiVuelta(lAct, Number(pObj[uid].mejorMs || lAct), rivalesCategoria, "lblDeltaVivo", "deltaBol");
      }
      else document.getElementById("lblDeltaVivo").textContent = "Última: " + fmt(lAct) + " (tiempo manual aproximado)";
    }
    _ultVtasSinc = vAct;
  }
  if(!usaAmistosa && s.monitor)sincronizarHistorialMonitorLocal(s);

  var dirOn = usaAmistosa ? false : (s.dirTs && Math.abs(ah - Number(s.dirTs)) < 30000);
  document.getElementById("boxAmistosa").style.display = "block";
  renderSalaAmistosa();
  aplicarBanderaUI(s, "banBanderaAmP");

  var modTxt = { NORMAL: "CARRERA NORMAL", BOMBA: "💣 BOMBA RELOJ (45s)", ELIM: "💀 ELIMINACION (60s)", REY: "👑 REY DE LA PISTA", SUPERPOLE: "⏱️ SUPERPOLE (1 VUELTA)", RULETA: "🎲 RULETA LOCA MX", ENTRENAMIENTO: "⏱️ ENTRENAMIENTO LIBRE", VIDAS3:"❤️ 3 VIDAS", CAIDA10:"⏱️ +10 s POR CAÍDA", RACHA:"🔥 RACHA LIMPIA", CONSISTENCIA:"🎯 CONSISTENCIA" };
  document.getElementById("lblModoSala").textContent = "MODO: " + (modTxt[s.modoJuego || "NORMAL"] || "NORMAL");
  document.getElementById("titPosPiloto").textContent = s.modoJuego === "ENTRENAMIENTO" ? "MODO" : "POSICION / SALA";
  document.getElementById("titListaPiloto").textContent = s.modoJuego === "ENTRENAMIENTO" ? "PILOTOS EN PISTA" : "CLASIFICACION EN VIVO";
  if (s.modoJuego === "ENTRENAMIENTO") document.getElementById("vivoPos").textContent = "ENTRENO";

  var brul = document.getElementById("banRuleta");
  if ((s.modoJuego === "RULETA") && s.ruleta && s.ruleta.texto) {
    brul.style.display = "block"; brul.textContent = "🎲 " + s.ruleta.texto;
    if (s.ruleta.ronda && s.ruleta.ronda !== _ultRondaRuleta) { _ultRondaRuleta = s.ruleta.ronda; mxBeep(660, 200); mxHablar(s.ruleta.voz || s.ruleta.texto, vozP); }
  } else brul.style.display = "none";

  if (s.megafonia && s.megafonia.id && s.megafonia.id !== _ultMegaIdP) {
    _ultMegaIdP = s.megafonia.id;
    if (Math.abs(ah - Number(s.megafonia.ts || 0)) < 10000 && (!s.megafonia.destinoUid || s.megafonia.destinoUid === uid)) {
      if (Number(s.megafonia.playAt)>0) {
        mxProgramarAudioPista(s.megafonia.id,s.megafonia.playAt,!!s.megafonia.beep,
          s.megafonia.texto && s.megafonia.tipo!=="VUELTA" && s.megafonia.tipo!=="BANDERA" && vozP ? s.megafonia.texto : "");
        if (s.megafonia.tipo==="TEST_PITIDO") setTimeout(function(){vibrar([100,50,100]);},Math.max(0,Number(s.megafonia.playAt)-ah));
      } else {
        if (s.megafonia.beep) mxBeep(900,140);
        if (s.megafonia.tipo==="TEST_PITIDO") vibrar([100,50,100]);
        if (s.megafonia.texto && s.megafonia.tipo!=="VUELTA" && s.megafonia.tipo!=="BANDERA" && vozP) hablarEnCola(s.megafonia.texto,/holeshot/i.test(s.megafonia.texto)?2:1);
      }
    }
  }
  var fuenteIngeniero=s.estado==="WARMUP"&&s.warmupMonitor?(s.warmupMonitor.participantes||{})[uid]:
    usaAmistosa?(amistosaCache.pilotos||{})[uid]:
    s.monitor?(s.monitor.participantes||{})[uid]:pObj[uid];
  document.getElementById("lblUltimaVivo").textContent="Última: "+fmt(fuenteIngeniero && fuenteIngeniero.ultimaMs);
  document.getElementById("lblMejorVivo").textContent="Mejor: "+fmt(fuenteIngeniero && fuenteIngeniero.mejorMs);
  var idIngeniero=usaAmistosa?"amistosa:"+amistosaId+":"+(s.heatId||s.tsInicio):s.monitor?"monitor:"+s.monitor.id:"salida:"+s.tsInicio;
  var activoIngeniero=!!fuenteIngeniero && (s.monitor&&!usaAmistosa?s.monitor.estado==="ACTIVO"&&fuenteIngeniero.situacion==="ACTIVO":s.estado==="EN_CURSO") && !fuenteIngeniero.detencionTs && !fuenteIngeniero.vueltaInvalidada && !fuenteIngeniero.eliminado;
  actualizarPitBoardP(idIngeniero,fuenteIngeniero,activoIngeniero);
  var vueltasIngeniero=fuenteIngeniero&&(typeof mxRadio!=="undefined"?mxRadio.vueltasConIncidentes(fuenteIngeniero.tiempos,fuenteIngeniero.incidentesRadio,false):fuenteIngeniero.tiempos);
  if(activoIngeniero) _resumenIngenieroSesion={id:idIngeniero,vueltas:vueltasIngeniero};
  else if(_resumenIngenieroSesion && _resumenIngenieroSesion.id===idIngeniero &&
    (s.estado==="FINISHED" || s.estado==="ESPERA" || (s.monitor && !usaAmistosa && s.monitor.estado==="FINALIZADO"))) {
    var tandaCerrada=tandaActualParaCompartir();
    var vueltasCierre=tandaCerrada && tandaCerrada.id===idIngeniero ? tandaCerrada.vueltas : vueltasIngeniero;
    if(vueltasValidasIngeniero(vueltasCierre).length<vueltasValidasIngeniero(_resumenIngenieroSesion.vueltas).length)vueltasCierre=_resumenIngenieroSesion.vueltas;
    cerrarTandaIngeniero(idIngeniero,vueltasCierre,"fin",fuenteIngeniero);
    _resumenIngenieroSesion=null;
  }
  evaluarIngeniero(idIngeniero,vueltasIngeniero,Number(fuenteIngeniero&&fuenteIngeniero.tsUltimoPaso)||0,activoIngeniero,ahoraSrv,fuenteIngeniero&&fuenteIngeniero.ultimaManual);
  var br = document.getElementById("banReacVivo");
  if (s.reaccion && (ah - Number(s.reaccion.ts || 0)) < 8000) {
    var rc = s.reaccion, esM = (rc.destinoUid && rc.destinoUid === uid);
    br.style.display = "block"; br.textContent = (esM ? "💌 PARA TI — " : "📣 ") + rc.autor + (rc.destinoNom ? (" ➔ " + rc.destinoNom) : "") + ": " + rc.texto;
    if (rc.ts !== _ultReacTsP) { _ultReacTsP = rc.ts; if (esM) { mxBeep(980, 130); mxHablar("Mensaje del publico de " + rc.autor + ": " + rc.texto, vozP); } }
  } else br.style.display = "none";

  var salaClasificacion = s.estado === "WARMUP" && s.warmupMonitor ? Object.assign({}, s, {monitor:s.warmupMonitor}) : s;
  var categoriaPista=mxCategoriaParticipante(pObj[uid] || motoActivaSnapshot(),gar[uid]);
  var pils = ordenarPilotos(pObj, salaClasificacion, !usaAmistosa).filter(function(p){
    return mxCategoriaParticipante(p,gar[p.id])===categoriaPista;
  });
  var sig = (s.modoJuego || "NORMAL") + "|" + (s.monitor && s.monitor.holeshot && s.monitor.holeshot.id || "") + "|" + pils.map(function(p){ return p.id + ":" + p.nombre + ":" + p.dorsal + ":" + p.vueltas + ":" + p.ultimaMs + ":" + p.tsClasificacion + ":" + p.mejorMs + ":" + p.vidas + ":" + p.puntosRacha + ":" + p.multiplicadorRacha + ":" + p.sancionMs + ":" + p.indiceConsistenciaMs + ":" + p.activo + ":" + p.eliminado + ":" + mxFirmaTv(gar[p.id]); }).join("|");
  if (sig !== _lastSalaSig) {
    _lastSalaSig = sig;
    var actCnt = 0, h = "", leader=pils[0], bestAll = pils.length ? Math.min.apply(null, pils.map(function(x){ return x.mejorMs || 9e9; })) : 9e9;
    function diferenciaLider(p,ix) {
      if(s.modoJuego==="ENTRENAMIENTO") {
        if(!(Number(p.ultimaMs)>0)||!(Number(p.mejorMs)>0))return "—";
        var diferenciaPB=Number(p.ultimaMs)-Number(p.mejorMs);
        return diferenciaPB<=0?"PB":"+"+(diferenciaPB/1000).toFixed(3)+" s";
      }
      if(ix===0)return "LÍDER";
      if(Number(leader&&leader.vueltas)>Number(p.vueltas))return "+"+(Number(leader.vueltas)-Number(p.vueltas))+"v";
      var tiempoLider=Number(leader&&(leader.tsClasificacion||leader.tsUltimoPaso||leader.ultimaTs)||0);
      var tiempoPiloto=Number(p.tsClasificacion||p.tsUltimoPaso||p.ultimaTs||0);
      if(tiempoLider&&tiempoPiloto)return formatearDiferenciaMS(Math.abs(tiempoPiloto-tiempoLider));
      if(Number(leader&&leader.mejorMs)>0&&Number(p.mejorMs)>0)return formatearDiferenciaMS(Math.max(0,Number(p.mejorMs)-Number(leader.mejorMs)));
      return "—";
    }
    pils.forEach(function(p, ix) {
      if (p.activo) actCnt++;
      if (p.id === uid) document.getElementById("vivoPos").textContent = s.modoJuego === "ENTRENAMIENTO" ? "ENTRENO" : (p.eliminado ? "💀 ELIM" : ((ix + 1) + "º / " + pils.length));
      var g = gar[p.id] || {}, pl = mxPlacaTv(p.dorsal, g), sw = renderSwatches(g), hs = s.monitor && s.monitor.holeshot;
      var clsTime = (p.mejorMs && p.mejorMs === bestAll) ? "tv-vr" : "tv-rp";
      var discPista=String((p.id===uid?(motoActivaSnapshot()||{}).disc:(g.disc||p.moto_snapshot&&p.moto_snapshot.disc))||"MX").toUpperCase();
      var ritmoPista=Number(p.ultimaMs)>0&&Number(p.mejorMs)>0?mxColorVuelta(p.ultimaMs,p.mejorMs,discPista):null;
      var iconoRitmo=ritmoPista?(ritmoPista.clase==="heat-record"||ritmoPista.clase==="heat-optimo"?"🟢":ritmoPista.clase==="heat-medio"?"🟡":"🔴"):"⚪";
      var vueltasEntreno=s.modoJuego==="ENTRENAMIENTO"&&Array.isArray(p.tiempos)?p.tiempos.map(function(v,i){
        var objeto=v&&typeof v==="object"?v:{ms:Number(v)},ms=Number(objeto.ms);
        if(objeto.invalidada||objeto.incidente)return '<span class="pista-entreno-invalida">V'+(i+1)+' · '+(objeto.incidente?"Caída":"Anulada")+'</span>';
        if(!Number.isFinite(ms)||ms<=0)return "";
        var manual=!!objeto.manual,ritmo=manual||!p.mejorMs?null:mxColorVuelta(ms,p.mejorMs,discPista);
        var icono=ritmo?(ritmo.clase==="heat-record"||ritmo.clase==="heat-optimo"?"🟢":ritmo.clase==="heat-medio"?"🟡":"🔴"):"⚪";
        var delta=ms-(Number(p.mejorMs)||ms),textoDelta=manual?"aprox.":delta<=0?"PB":"+"+(delta/1000).toFixed(3)+" s";
        return '<span class="pista-entreno-vuelta '+(ritmo?ritmo.clase:"")+'">'+icono+' V'+(i+1)+' · '+fmt(ms)+' · '+textoDelta+'</span>';
      }).join(""):"";
      var estadoModo = s.modoJuego === "VIDAS3" ? ' · ' + '❤️'.repeat(Math.max(0,Number(p.vidas)||0)) + '🖤'.repeat(Math.max(0,3-(Number(p.vidas)||0))) :
        s.modoJuego === "RACHA" ? ' · 🔥 ' + (Number(p.puntosRacha)||0) + ' pt x' + (Number(p.multiplicadorRacha)||1) :
        s.modoJuego === "CAIDA10" ? ' · +' + ((Number(p.sancionMs)||0)/1000) + ' s' :
        s.modoJuego === "CONSISTENCIA" ? ' · 🎯 ' + (Number.isFinite(p.indiceConsistenciaMs)?fmt(p.indiceConsistenciaMs):"--") : '';
      var tiempoFila=s.modoJuego==="CONSISTENCIA"?(Number.isFinite(p.indiceConsistenciaMs)?fmt(p.indiceConsistenciaMs):"--"):fmt(p.mejorMs);
      h += '<div class="fila setup-pilot-row pista-clasificacion-row' + (p.id === uid ? ' yo' : '') + (p.eliminado ? ' elim' : '') + '" role="button" tabindex="0" onclick="verSetupSala(\'' + esc(escJs(p.id)) + '\')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();this.click()}">' +
        '<div class="pista-piloto-identidad">' + (p.activo ? "🟢" : "⚪") + (s.modoJuego === "ENTRENAMIENTO" ? ' ' : ' <b>' + (ix + 1) + 'º</b> ') + pl + sw + '<b>' + esc(p.nombre) + (hs && hs.id === p.id ? ' ⚡ HS' : '') + ' 🔧</b>' + (!modoDemo && typeof mxTelemetriaPublica!=="undefined"?' <button type="button" onclick="event.stopPropagation();mxTelemetriaPublica.abrir(\''+esc(escJs(p.id))+'\')">📡 VER TELEMETRÍA</button>':'') + (p.sensorOk ? ' ✓' : '') + (p.eliminado ? ' 💀' : '') + estadoModo + '</div>' +
        '<div class="pista-piloto-metricas"><span>' + (p.vueltas || 0) + ' vueltas</span><span class="pista-ritmo ' + (ritmoPista?ritmoPista.clase:"") + '">' + iconoRitmo + ' Última: ' + fmt(p.ultimaMs) + '</span><span>Mejor: ' + fmt(p.mejorMs) + '</span><b>' + (s.modoJuego==="ENTRENAMIENTO"?"Dif. PB: ":"Dif. líder: ") + diferenciaLider(p,ix) + '</b></div>' +
        (s.modoJuego==="ENTRENAMIENTO"?'<div class="pista-entreno-vueltas">'+(vueltasEntreno||"Esperando vueltas.")+'</div>':'')+
        (s.modoJuego === "CONSISTENCIA" ? '<div class="pista-piloto-score">Índice: <b class="' + clsTime + '">' + tiempoFila + '</b></div>' : '') + '</div>';
    });
    var lStat = document.getElementById("lblPistaStatus");
    lStat.style.color = actCnt > 0 ? "#20c997" : "#888";
    lStat.textContent = actCnt > 0 ? ("🟢 " + actCnt + (actCnt === 1 ? " PILOTO EN PISTA" : " PILOTOS EN PISTA")) : "⚪ PISTA VACIA (0 PILOTOS)";
    document.getElementById("listaSala").innerHTML = h || "No hay pilotos rodando ahora mismo.";
  }

  var est = s.estado || "ESPERA", t0 = Number(s.tsInicio || 0), estTxt = (est === "RADAR") ? ("📡 RADAR (" + (s.radarDist || 10) + "m)") : (est === "FINISHED" ? "🏁 FIN DE SESIÓN" : est);
  if (usaAmistosa && s.esperarPrimerPaso) t0 = Number(s.inicioCrono) || 0;
  if (!usaAmistosa && s.monitor) t0 = mxMonitor.inicioCrono(s.monitor);
  if (est === "EN_CURSO" && t0 > 0 && (s.modoJuego==="ENTRENAMIENTO" || !s.monitor || !mxMonitor.limite(s.monitor) || ah < mxMonitor.limite(s.monitor))) {
    var elapsed = ah - t0;
    if (s.modoJuego === "ELIM" && !dirOn && (!usaAmistosa || uid === amistosaCache.hostUid)) {
      var rE = Math.floor(elapsed / 60000);
      if (rE > _ultRondaElim && rE >= 1) {
        _ultRondaElim = rE; var act = pils.filter(function(x){ return !x.eliminado; });
        if (act.length > 1) {
          var uP = act[act.length - 1], base = usaAmistosa ? rutaSalaAmistosa() : FB;
          if (!usaAmistosa && s.monitor) mxMonitor.ajustar(FB, s.monitor.id, uP.id, "retirar", 0).then(function(res){ if (res.cambiado) return mxMonitor.proyectar(FB, res.sala.monitor, uP.id); }).catch(function(err){ console.error("No se pudo eliminar al piloto:", err); });
          else fetch(base + "/pilotos/" + uP.id + ".json", { method: "PATCH", body: JSON.stringify({ eliminado: true }) }).catch(function(){});
          uP.eliminado = true; mxHablar("Eliminado: " + uP.nombre, vozP);
        }
      }
    }
    if (s.modoJuego==="ENTRENAMIENTO") {
      var durEntreno=Number(s.duracionMin||0), remEntreno=durEntreno>0?t0+durEntreno*60000-ah:0;
      estTxt="ENTRENO "+fmtCrono(Math.max(0,elapsed)/1000)+(durEntreno>0?" · RESTAN "+fmtCuentaRegresivaManga(remEntreno):"");
      if(durEntreno>0&&remEntreno<=0&&!avisoFinManga){avisoFinManga=true;if(!dirOn)mxHablar("Fin del entrenamiento libre",vozP);}
    } else if (Number(s.duracionMin || 0) > 0) {
      var rem = t0 + Number(s.duracionMin) * 60000 - ah;
      if (rem > 0) estTxt = "MANGA " + fmtCuentaRegresivaManga(rem);
      else { estTxt = "FIN MANGA"; if (!avisoFinManga) { avisoFinManga = true; if (!dirOn) mxHablar("Tiempo de manga cumplido, bandera a cuadros", vozP); } }
    }
  }
  if (est !== "WARMUP") document.getElementById("lblEstadoSala").textContent = estTxt;
  actualizarSemaforoP();
}

function conectarSseUnico() {
  if (_esRoot) try { _esRoot.close(); } catch (e) {}
  _esRoot=null;
  if(document.visibilityState!=="visible")return;
  try {
    _esRoot = new EventSource(FB + ".json");
    var onSse = function(e) {
      try {
        var m = JSON.parse(e.data); if (!m || !m.path) return;
        applySsePatch(rootCache, m.path, m.data, e.type === "put");
        if (m.path === "/" || m.path.indexOf("/antenas") === 0) mxRegistrarAntenas(_pilotoAntenasObservadas, rootCache.antenas);
        revisarParadaSoloPorMangaP();
        if (m.path.indexOf("/antenas") === 0) { pintarAntStatusP(); return; }
        mxEventosOrdenados(rootCache.eventos).forEach(manejarEventoAntena);
        pintarSalaUI(); if (_tabAct === "tiempos") mxGar.pintarTiempos();
      } catch (er) {
        console.error("No se pudo procesar la actualización de pista; reconectando:", er);
        if (_esRoot) _esRoot.close();
        _esRoot = null;
        setTimeout(conectarSseUnico, 2500);
      }
    };
    _esRoot.addEventListener("put", onSse); _esRoot.addEventListener("patch", onSse);
    _esRoot.onerror = function(){ if (_esRoot && _esRoot.readyState === 2) setTimeout(conectarSseUnico, 2500); };
  } catch (e) { console.error("No se pudo conectar la actualización de pista:", e); }
}
function revisarParadaSoloPorMangaP() {
  if(!_soloIndividual)return;
  var monitor=rootCache.sala&&rootCache.sala.monitor;
  if(monitor&&monitor.estado==="ACTIVO"&&monitor.id!==_soloIndividual.monitorIdInicio&&Number(monitor.creado||monitor.inicio)>=Number(_soloIndividual.fecha||0)) {
    detenerSalidaIndividual("Modo Solo detenido: Dirección ha iniciado una manga oficial.");
  }
}

var _ultimaRespuestaIngenieroP = "", _versionRespuestaIngenieroP = 0;
function mostrarUltimaRespuestaIngenieroP(texto, etiqueta) {
  if (!texto) return;
  _versionRespuestaIngenieroP++;
  _ultimaRespuestaIngenieroP = String(texto);
  var salida = document.getElementById("ultimaRespuestaIngenieroP");
  var boton = document.getElementById("btnRepetirIngenieroP");
  var estado = document.getElementById("estadoConsolaIngenieroP");
  if (salida) salida.textContent = (etiqueta ? etiqueta + " · " : "") + texto;
  if (boton) boton.disabled = false;
  if (estado) estado.textContent = "";
}
function repetirIngenieroP() {
  var estado = document.getElementById("estadoConsolaIngenieroP"), texto = _ultimaRespuestaIngenieroP;
  if (!texto) return;
  if (!vozP) { estado.textContent = "Activa la voz para repetir la respuesta."; return; }
  if (!("speechSynthesis" in window)) { estado.textContent = "La voz no está disponible en este navegador."; return; }
  if (!vozConsultaIngenieroSegura()) { estado.textContent = "Espera a un momento seguro de la tanda para escuchar la respuesta."; return; }
  estado.textContent = "Respuesta en cola de voz.";
  desbloquearAudioCore();
  hablarEnCola(mxIngeniero.humanizarTextoParaVoz(texto),3,{inmediato:true,valido:function(){
    return vozP && _ultimaRespuestaIngenieroP === texto && vozConsultaIngenieroSegura();
  }});
}
function ultimaTandaGuardadaIngenieroP() {
  var actual = tandaActualParaCompartir(), mejor = actual && Number(actual.fin) > 0 ? actual : null;
  var marca = mejor ? Number(mejor.fin) : 0;
  var historial = mxGar._s.hist || [];
  historial.forEach(function(dia) {
    (dia.tandas || []).forEach(function(t) {
      if (t.circId && t.circId !== circId) return;
      if (actual && !actual.fin && actual.id === t.id &&
          (actual.vueltaActiva || (typeof ingenieroEnPistaP === "function" && ingenieroEnPistaP()))) return;
      var fecha = Number(t.fin || t.inicio) || 0;
      if (!fecha || fecha <= marca) return;
      var vueltas = (dia.vtas || []).slice(Number(t.desde)||0, Number(t.hasta)||0).map(function(v,i) {
        return (t.incidentes || [])[i] ? {ms:Number(v),incidente:(t.incidentes || [])[i]} : v;
      });
      if(typeof mxTelemetriaBLE!=="undefined")vueltas=mxTelemetriaBLE.anotarVueltas(t.id,vueltas,t.telemetriaBLE);
      mejor = {id:t.id,vueltas:vueltas,setup_snapshot:t.setup_snapshot}; marca = fecha;
    });
  });
  return mejor;
}
function consultaRapidaIngenieroP(tipo) {
  var contexto=contextoEquipoIngenieroP(), pregunta;
  contexto.moto.setup=mxIngeniero.fichaActual(true);
  if (tipo === "tanda") {
    pregunta="Analiza la regularidad y el ritmo de mi última tanda. Si no hay datos, dame consejos generales.";
  } else if (tipo === "mantenimiento") {
    pregunta="Analiza el uso registrado y recomienda inspecciones prudentes. El tiempo de uso LiPo no mide carga ni desgaste eléctrico.";
  } else if (tipo === "clima") {
    pregunta="Dame un consejo general de pista para hoy. No inventes condiciones meteorológicas actuales.";
  } else return;
  mxJefa.analizar(pregunta,contexto,null,tipo==="clima"?"climaConsejoP":"jefaRespuestaP",
    tipo==="clima"?"climaEstadoP":"jefaEstadoP");
}
function tandaActualParaCompartir() {
  if(modoDemo)return mxDemo.ultimaTanda;
  if (_soloIndividual) {
    var individual=_soloIndividual, base=Number(individual.ultimoPaso) || 0;
    return { vueltaActiva:individual.fase==="en_curso" && !individual.pausado && !!base && !individual.vueltaInvalidada && !(individual.maxLapMs && performance.now()-base>individual.maxLapMs),
      vueltas:typeof mxRadio!=="undefined"?mxRadio.vueltasConIncidentes(individual.tiempos,individual.incidentesRadio,true):individual.tiempos || [], inicio:individual.hora_inicio||individual.fecha,fin:individual.hora_fin||0,
      hora_inicio:horaLocalTanda(individual.hora_inicio),hora_fin:horaLocalTanda(individual.hora_fin),
      id:individual.sessionId,moto:individual.moto_snapshot,setup_snapshot:individual.setup_snapshot,circuito:circNom };
  }
  var amistosa=usarSalaAmistosa(), sala=amistosa ? (amistosaCache.sala || {}) : (rootCache.sala || {});
  var monitor=!amistosa && sala.monitor, p=monitor ? (monitor.participantes || {})[uid] : ((amistosa ? amistosaCache.pilotos : rootCache.pilotos) || {})[uid];
  if (!amistosa && ((sala.estado!=="EN_CURSO" && (!monitor || monitor.estado!=="ACTIVO")) || (monitor && monitor.estado==="ACTIVO" && monitor.modo==="ENTRENAMIENTO"))) {
    try {
      var guardada=JSON.parse(localStorage.getItem(claveResultadoIndividual()) || "null");
      var referenciaMonitor=monitor?Math.max(Number(monitor.inicio)||0,Number(p&&p.tsUltimoPaso)||0):0;
      if(guardada && Array.isArray(guardada.tiempos) && (monitor && monitor.estado==="ACTIVO" ? Number(guardada.fin)>referenciaMonitor : Number(guardada.fecha)>referenciaMonitor))
        return {vueltaActiva:false,vueltas:typeof mxRadio!=="undefined"?mxRadio.vueltasConIncidentes(guardada.tiempos,guardada.incidentesRadio,true):guardada.tiempos,inicio:guardada.inicio||guardada.fecha,fin:guardada.fin||0,
          hora_inicio:guardada.hora_inicio||horaLocalTanda(guardada.inicio||guardada.fecha),hora_fin:guardada.hora_fin||horaLocalTanda(guardada.fin),
          id:guardada.sessionId,moto:guardada.moto_snapshot,setup_snapshot:guardada.setup_snapshot,circuito:circNom};
    } catch(err) { console.error("No se pudo leer la tanda individual guardada:",err); }
  }
  if (monitor && p) {
    var activo=monitor.estado==="ACTIVO" && p.situacion==="ACTIVO" && !p.detencionTs, baseMonitor=Number(p.tsUltimoPaso) || 0;
    var max=mxMonitor.maximoVuelta(sala), caducada=baseMonitor && max && ahoraSrv()-baseMonitor>max;
    var limite=mxMonitor.limite(monitor);
    return { vueltaActiva:!!(activo && baseMonitor && !p.vueltaInvalidada && !caducada && (!limite || ahoraSrv()<limite)),
      vueltas:typeof mxRadio!=="undefined"?mxRadio.vueltasConIncidentes(p.tiempos,p.incidentesRadio,false):p.tiempos || [], inicio:Number(monitor.inicioCrono||monitor.inicio),fin:p.detencionTs||monitor.fin||0,
      hora_inicio:horaLocalTanda(monitor.inicioCrono||monitor.inicio),hora_fin:horaLocalTanda(p.detencionTs||monitor.fin),
      id:"monitor:"+monitor.id,moto:p.moto_snapshot,setup_snapshot:p.setup_snapshot,circuito:circNom,
      comparativa:comparativaGuardadaP("monitor:"+monitor.id)||(!p.detencionTs?comparativaActualP():null) };
  }
  if (amistosa && p) {
    var inicio=Number(sala.tsInicio) || 0, paso=Number(p.tsUltimoPaso) || 0, maximo=mxMonitor.maximoVuelta(sala);
    return { vueltaActiva:!!(sala.estado==="EN_CURSO" && paso && !p.eliminado && !p.vueltaInvalidada && (!maximo || ahoraSrv()-paso<=maximo)),
      vueltas:typeof mxRadio!=="undefined"?mxRadio.vueltasConIncidentes(p.tiempos,p.incidentesRadio,false):p.tiempos || [], inicio:Number(sala.inicioCrono||inicio),fin:sala.finTs||0,
      hora_inicio:horaLocalTanda(sala.inicioCrono||inicio),hora_fin:horaLocalTanda(sala.finTs),
      id:"amistosa:"+amistosaId+":"+(sala.heatId||sala.tsInicio),moto:p.moto_snapshot,setup_snapshot:p.setup_snapshot,circuito:circNom,
      comparativa:comparativaGuardadaP("amistosa:"+amistosaId+":"+(sala.heatId||sala.tsInicio))||comparativaActualP() };
  }
  if (!amistosa && !monitor && p && Number(sala.tsInicio)>0) {
    var baseLegacy=Number(p.tsUltimoPaso) || Number(sala.tsInicio), maxLegacy=mxMonitor.maximoVuelta(sala), inicioLegacy=Number(sala.tsInicio);
    var lapsLegacy=[];
    mxGar._s.hist.forEach(function(d){ (d.tandas || []).forEach(function(t){if(t.id==="salida:"+inicioLegacy && t.circId===circId) lapsLegacy=lapsLegacy.concat((d.vtas || []).slice(t.desde,t.hasta));}); });
    return {vueltaActiva:!!(sala.estado==="EN_CURSO" && !p.eliminado && baseLegacy && (!maxLegacy || ahoraSrv()-baseLegacy<=maxLegacy)),
      vueltas:lapsLegacy,inicio:inicioLegacy,fin:sala.finTs||0,hora_inicio:horaLocalTanda(inicioLegacy),hora_fin:horaLocalTanda(sala.finTs),
      id:"salida:"+inicioLegacy,moto:p.moto_snapshot,setup_snapshot:p.setup_snapshot,circuito:circNom};
  }
  return null;
}
function datosCronicaP() {
  if(_soloIndividual)return null;
  var amistosa=usarSalaAmistosa(), sala=amistosa?(amistosaCache.sala||{}):(rootCache.sala||{}), lista, modo, participantes;
  if(amistosa){
    var resultado=sala.estado==="FINISHED"&&(amistosaCache.resultados||{})[sala.resultadoId];
    if(!resultado||!Array.isArray(resultado.res))return null;
    lista=resultado.res; participantes=resultado.pilotos||{}; modo=resultado.modo||"NORMAL";
  } else {
    var monitor=sala.monitor;
    if(!monitor||monitor.estado!=="FINALIZADO"||monitor.descartado||monitor.modo==="ENTRENAMIENTO")return null;
    lista=mxMonitor.lista({},sala); participantes=monitor.participantes||{}; modo=monitor.modo;
  }
  if(!lista||!lista.length)return null;
  return {lista:lista,participantes:participantes,modo:modo,amistosa:amistosa};
}
function copiarCronicaP() {
  var datos=datosCronicaP();
  if(!datos){alert("No hay una clasificación de grupo finalizada disponible.");return;}
  var texto="🏁 "+circNom+" · "+(datos.amistosa?"Carrera amistosa":"Sala oficial")+" · "+datos.modo+"\n";
  datos.lista.slice(0,3).forEach(function(p,i){texto+=["🥇","🥈","🥉"][i]+" "+p.nombre+" · "+(Number(p.vueltasClasificacion!=null?p.vueltasClasificacion:p.vueltas)||0)+" vueltas\n";});
  var rapidos=datos.lista.filter(function(p){return Number(p.mejorMs)>0;}).sort(function(a,b){return Number(a.mejorMs)-Number(b.mejorMs);});
  texto+=rapidos.length?"⚡ Vuelta rápida: "+rapidos.filter(function(p){return Number(p.mejorMs)===Number(rapidos[0].mejorMs);}).map(function(p){return p.nombre;}).join(", ")+" · "+fmt(rapidos[0].mejorMs)+"\n":"⚡ Vuelta rápida no disponible\n";
  var conCaidas=datos.lista.map(function(p){return {nombre:p.nombre,valor:(datos.participantes[p.id]||{}).caidas};});
  var caidasCompletas=conCaidas.length&&conCaidas.every(function(p){return p.valor!==undefined&&p.valor!==null&&Number.isFinite(Number(p.valor));});
  if(caidasCompletas){
    var min=Math.min.apply(null,conCaidas.map(function(p){return Number(p.valor);}));
    texto+="🎯 Menos caídas registradas: "+conCaidas.filter(function(p){return Number(p.valor)===min;}).map(function(p){return p.nombre;}).join(", ")+" ("+min+")";
  } else texto+="🎯 Caídas registradas: datos incompletos";
  var consistentes=datos.lista.map(function(p){
    var participante=datos.participantes[p.id]||{}, vueltas=typeof mxRadio!=="undefined"?mxRadio.vueltasConIncidentes(participante.tiempos,participante.incidentesRadio,false):participante.tiempos;
    var tiempos=(Array.isArray(vueltas)?vueltas:[]).map(function(v){return v&&typeof v==="object"?(v.manual||v.invalidada||v.incidente?NaN:Number(v.ms)):Number(v);}).filter(function(v){return Number.isFinite(v)&&v>0;});
    return {nombre:p.nombre,rango:tiempos.length>=2?Math.max.apply(null,tiempos)-Math.min.apply(null,tiempos):null};
  }).filter(function(p){return p.rango!==null;});
  var mejorConsistencia=consistentes.length?Math.min.apply(null,consistentes.map(function(p){return p.rango;})):null;
  var nombresConsistencia=consistentes.filter(function(p){return p.rango===mejorConsistencia;}).map(function(p){return p.nombre;}).join(", ");
  if(_modoEscuderiaP==="divertido") {
    texto+="\n😎 Manos de Oro: "+(nombresConsistencia||"sin tiempos suficientes");
    if(caidasCompletas) {
      var max=Math.max.apply(null,conCaidas.map(function(p){return Number(p.valor);}));
      texto+="\n🛠️ Abonado al Suelo: "+(max>0?conCaidas.filter(function(p){return Number(p.valor)===max;}).map(function(p){return p.nombre;}).join(", ")+" ("+max+")":"sin caídas registradas");
    } else texto+="\n🛠️ Abonado al Suelo: datos incompletos";
    texto+="\n🔋 Exprimidor de LiPos: sin datos comparables de uso";
  } else {
    texto+="\n🏆 Mejor Consistencia: "+(nombresConsistencia||"sin tiempos suficientes");
    if(caidasCompletas)texto+="\n✨ Piloto Más Limpio: "+(min===0?conCaidas.filter(function(p){return Number(p.valor)===0;}).map(function(p){return p.nombre;}).join(", ")+" (sin caídas)":"ninguno sin caídas registradas");
    else texto+="\n✨ Piloto Más Limpio: datos incompletos";
  }
  if(!navigator.clipboard||!navigator.clipboard.writeText){alert("No está disponible el portapapeles en este navegador.");return;}
  navigator.clipboard.writeText(texto).then(function(){alert("Crónica copiada al portapapeles.");}).catch(function(err){console.error("No se pudo copiar la crónica:",err);alert("No se pudo copiar la crónica: "+err.message);});
}
function ingenieroEnPistaP() {
  if(_soloIndividual)return _soloIndividual.fase==="en_curso";
  if(typeof radioContextoP!=="function")return false;
  var ctx=radioContextoP(), p=ctx.piloto, monitor=ctx.sala.monitor;
  if(!p || p.eliminado || p.enPista===false)return false;
  var activo=monitor ? monitor.estado==="ACTIVO" && p.situacion==="ACTIVO" && !p.detencionTs : ctx.sala.estado==="EN_CURSO";
  if(!activo)return false;
  return !(typeof mxRadio!=="undefined" && typeof _radioDatosP!=="undefined" &&
    mxRadio.enBoxes(_radioDatosP,uid,p.tsUltimoPaso,ctx.salaId));
}
function mejorVueltaLocalIngenieroP() {
  var mejor=Infinity;
  (mxGar._s.hist||[]).forEach(function(dia){
    var vueltas=Array.isArray(dia.vtas)?dia.vtas:[];
    (dia.tandas||[]).forEach(function(t){
      if(t.circId!==circId)return;
      var inicio=Math.max(0,Number(t.desde)||0),fin=Number.isFinite(Number(t.hasta))?Math.min(vueltas.length,Number(t.hasta)):vueltas.length;
      for(var i=inicio;i<fin;i++){
        var dato=vueltas[i],ms=dato&&typeof dato==="object"?Number(dato.ms):Number(dato);
        if(!Number.isFinite(ms)||ms<=0||(t.incidentes||[])[i]||dato&&typeof dato==="object"&&(dato.manual||dato.invalidada||dato.incidente))continue;
        mejor=Math.min(mejor,ms);
      }
    });
  });
  return mejor<Infinity?mejor:null;
}
function telemetriaIngenieroP() {
  try {
    var ctx=typeof radioContextoP==="function"&&radioContextoP(),p=ctx&&ctx.piloto;
    if(!p)return null;
    var clasificacion=ctx.solo?{lista:[],indice:-1}:radioClasificacionP(ctx);
    var lista=clasificacion.lista,pos=clasificacion.indice;
    var tanda=tandaActualParaCompartir(), inicio=Number(tanda&&tanda.inicio), fin=Number(tanda&&tanda.fin);
    return {vueltas:vueltasValidasIngeniero(p.tiempos),vueltasTotales:Number(p.vueltas)||0,
      ultimaVueltaMs:Number(p.ultimaMs)||0,mejorVueltaMs:Number(p.mejorMs)||0,
      tiempoTranscurridoMs:inicio>0?Math.max(0,(fin>0?fin:ahoraSrv())-inicio):0,
      lecturaActual:typeof mxTelemetriaBLE!=="undefined"?mxTelemetriaBLE.lecturaIngeniero():null,
      velocidadMaxima:typeof mxTelemetriaBLE!=="undefined"?mxTelemetriaBLE.velocidadMaximaTanda():null,
      recordCircuitoMs:mejorVueltaLocalIngenieroP(),
      sesionId:tanda&&tanda.id||ctx.salaId||"solo",
      posicion:pos>=0?pos+1:null,totalPilotos:lista.length||null,
      gapDelanteMs:pos>0?radioDiferenciaP(lista[pos],lista[pos-1]):null,
      gapDetrasMs:pos>=0&&pos<lista.length-1?radioDiferenciaP(lista[pos],lista[pos+1]):null,
      banderaActiva:ctx.sala.bandera||"VERDE",estadoManga:ctx.sala.estado||"SOLO",
      salaId:ctx.salaId||"solo"};
  } catch(err) { return null; }
}
function contextoEquipoIngenieroP() {
  actualizarLipoP();
  var moto=mxGar._s.motos[mxGar._s.idx] || {}, setup=moto.setup||{}, actual=tandaActualParaCompartir();
  if(actual && typeof mxTelemetriaBLE!=="undefined")actual.vueltas=mxTelemetriaBLE.anotarVueltas(actual.id,actual.vueltas);
  var tanda=actual && Array.isArray(actual.vueltas) && actual.vueltas.length ? actual : ultimaTandaGuardadaIngenieroP();
  var vueltas=tanda && Array.isArray(tanda.vueltas) ? tanda.vueltas.map(function(v) {
    var valor=v && typeof v==="object" ? v : {ms:v};
    var incidente=valor.incidente;
    if (incidente && typeof incidente==="object") incidente=incidente.tipo || incidente.incidente || incidente.texto || "";
    var resultado={ms:Number(valor.ms)||0,manual:!!valor.manual,invalidada:!!valor.invalidada,incidente:incidente || null};
    if(valor.incidentesBLE){resultado.incidentesBLE=valor.incidentesBLE;resultado.tiempoPerdidoIncidenteSeg=valor.tiempoPerdidoIncidenteSeg;resultado.incidenteBLEIncompleto=valor.incidenteBLEIncompleto;resultado.tiempoLimpioMs=valor.tiempoLimpioMs===undefined?null:valor.tiempoLimpioMs;}
    return resultado;
  }).filter(function(v){return v.ms>0;}) : [];
  var caidas=vueltas.filter(function(v){return /ca[ií]da/i.test(String(v.incidente||""));}).length;
  var sesion=typeof radioContextoP==="function" ? radioContextoP() : null;
  var marcas=sesion && sesion.piloto && sesion.piloto.incidentesRadio;
  var caidasSesion=marcas ? Object.keys(marcas).filter(function(k){
    var valor=marcas[k], tipo=typeof valor==="string"?valor:valor&&(valor.tipo||valor.incidente||valor.texto)||"";
    return /ca[ií]da/i.test(String(tipo));
  }).length : null;
  return {piloto:miNom||"",circuito:circNom||"",telemetria:telemetriaIngenieroP(),moto:{modelo:moto.modelo||"",disc:moto.disc||"MX",mantenimiento:moto.mantenimiento||null,
      setup:mxFichaPublica(setup,moto.disc),
      setupAnterior:(moto.disc==="MX" || moto.disc==="SM")?{terreno:setup.terr||"",horquilla:setup.horq||"",amortiguador:setup.amort||"",transmision:setup.des||"",neumaticos:setup.neum||"",giroscopio:setup.gyro||""}:null},
    tanda:tanda ? {origen:tanda===actual?"actual":"última guardada",vueltas:vueltas,caidasEnVueltas:caidas,
      caidasSesion:tanda===actual?caidasSesion:null} : null,
    lipo:esNitroP()?null:{pack:_bateriasListasP?mxBaterias.activa().nombre:null,tiempoUsoMs:Number(_lipoP.ms)||0,vueltas:Number(_lipoP.vueltas)||0,
      avisoOrientativoMs:720000,nota:"Tiempo de uso estimado; no mide la carga."}};
}
mxIngeniero.init({demo:modoDemo,nombre:function(){return nombreIngenieroP;},trato:getTratoPiloto,uid:function(){return uid;},
  moto:function(){return mxGar._s.motos[mxGar._s.idx];},enGaraje:function(){return _tabAct==="garaje";},
  alCambiarFicha:function(){mxGar.actualizarFichaCarrusel();actualizarVistaSetup3DP();},
  enPista:ingenieroEnPistaP,velocidadActual:function(){return typeof mxTelemetriaBLE!=="undefined"?mxTelemetriaBLE.velocidadActual():null;},
  offline:function(){return modoDemo || _modoOfflineP===true;},
  coordenadas:function(){return circMeta.gps;},vozSegura:vozConsultaIngenieroSegura,vozHabilitada:function(){return vozP;},estiloVozPersonalizado:estiloPersonalizadoIngenieroP,
  estadoRadio:function(texto){var el=document.getElementById("estadoMicroRadioP");if(el)el.textContent=texto;},
  guiaComandos:function(texto){
    if(typeof identificarGuiaIngenieroP!=="function")return false;
    var guia=identificarGuiaIngenieroP(texto);
    if(!guia)return false;
    escucharComandosIngenieroP(guia.categoria);return true;
  },
  abrirEscuchaCaida:function(){
    if(typeof _radioMicroP==="undefined"||propulsionNitroRadioP())return;
    var boton=document.getElementById("btnMicroRadioP");
    if(boton&&boton.getAttribute("aria-pressed")!=="true")_radioMicroP.alternar();
  },
  registrarCaida:function(){return radioMarcarIncidenteP(radioContextoP(),"caida");},
  repostaje:registrarRepostajeIngenieroP,
  alResponder:mostrarUltimaRespuestaIngenieroP,
  procesarNotaVoz:procesarNotaIngenieroP,telemetria:telemetriaIngenieroP,contextoEquipo:contextoEquipoIngenieroP,
  telemetriaHardware:function(){return typeof mxTelemetriaBLE!=="undefined"?mxTelemetriaBLE.resumenIngeniero():null;},
  contextoPista:function(){
    var nitro=esNitroP(),moto=mxGar._s.motos[mxGar._s.idx]||{},ficha=moto.setup&&moto.setup.ficha||{};
    if(nitro)actualizarNitroP();
    var limite=Number(String(ficha.depositoMin||"").replace(",","."));
    return {nitro:nitro,depositoMs:nitro&&_nitroEstadoP?Number(_nitroEstadoP.ms):null,
      depositoMin:Number.isFinite(limite)&&limite>0?limite:null,repostajes:nitro&&_nitroEstadoP?Number(_nitroEstadoP.repostajes):null,
      bateriaLipoMinutos:nitro?null:Math.round((Number(_lipoP.ms)||0)/60000),modoOffline:_modoOfflineP===true};
  }});
mxGar.init({
  uid: uid, circId: circId, circNom: circNom, fbCirc: FB, allowEditNom: false, demo:modoDemo,
  motoInicial:_pilotoEnDireccion ? window.parent.mxGar._s.idx : 0,
  categoriaInicial:!modoDemo && !_pilotoEnDireccion ? localStorage.getItem("mxp_categoria_"+uid) : "",
  puedeCambiarCategoria:function(){
    var sala=usarSalaAmistosa()?(amistosaCache.sala||{}):(rootCache.sala||{}), monitor=sala.monitor||{};
    return !_soloIndividual && monitor.estado!=="ACTIVO" && ["WARMUP","SALIDA_30","VALLA_MX","EN_CURSO"].indexOf(sala.estado)<0;
  },
  ingeniero:true, galeriaUnificada:true, mostrarModelos3D:mxMostrarModelos3D,
  onGarageChange: function(){pintarShowroom();actualizarPropulsionP();if(typeof window.mxRadioActualizarPropulsion==="function")window.mxRadioActualizarPropulsion();if(typeof mxTelemetriaBLE!=="undefined")mxTelemetriaBLE.cambiarVehiculo();},
  onSetupPreview: actualizarVistaSetup3DP,
  onStatsChange: actualizarCabeceraPilotoP,
  onGarageSynced: function(g) {
    if (!usarSalaAmistosa() || !(amistosaCache.pilotos || {})[uid]) return;
    var code = amistosaId, patch = { disc:g.disc, dorsal:g.dorsal, modelo:g.modelo, colores:g.colores, color3d:g.color3d, setupTxt:g.setupTxt, setup:g.setup };
    return escribirSalaAmistosa(rutaSalaAmistosa() + "/garaje/" + uid + ".json", "PATCH", patch).then(function() {
      if (amistosaId === code) { amistosaCache.garaje = amistosaCache.garaje || {}; amistosaCache.garaje[uid] = Object.assign({}, amistosaCache.garaje[uid] || {}, patch); }
    }).catch(function(err) {
      throw new Error("Circuito actualizado, pero no la sala amistosa: " + err.message);
    });
  },
  getNom: function(){ return miNom; }, getRoot: function(){ return rootCache; }, getTandaActual:tandaActualParaCompartir,getComparativa:comparativaActualP,
  cronicaDisponible:function(){return !!datosCronicaP();},copiarCronica:copiarCronicaP,
  isDirSilent: function(){ return false; },
  getCircMeta: function(){ return circMeta; }, onSpeak: function(t, prioridad){
    if(vozP) {
      var p=rootCache.sala&&rootCache.sala.monitor&&(rootCache.sala.monitor.participantes||{})[uid]||(rootCache.pilotos||{})[uid];
      var record=prioridad===2 && p && !p.ultimaManual && esRecordTandaP(p.tiempos,p.ultimaMs);
      if(prioridad===2 && !record && p && Number(p.ultimaMs)>0 && /^Vuelta\s/i.test(t))
        t="Vuelta "+p.vueltas+", "+fmtVoz(p.ultimaMs)+(p.ultimaManual?", tiempo manual aproximado":"");
      hablarEnCola(record && typeof radioObjetivoTextoP==="function"?radioObjetivoTextoP(t,p.ultimaMs):t,prioridad||1,
        {trato:prioridad===2 ? (record ? "auto" : "nunca") : "auto"});
    }
  }
});
if(!modoDemo && !_pilotoEnDireccion){
  mxGar.cargarCategoriasNube().then(cargarCategoriaActivaNubeP).catch(function(err){
    console.error("No se pudo inicializar la categoría activa:",err);
    var estado=document.getElementById("estadoCategoriasP");
    if(estado)estado.textContent="No se pudo inicializar la categoría activa: "+err.message;
  });
  window.addEventListener("online",function(){mxGar.cargarCategoriasNube();});
} else cargarCategoriaActivaNubeP();
prepararConfigIngenieroP();
pintarNombreIngenieroP();
window.mxVozPiloto = vozIngenieroSeleccionadaP;
document.getElementById("apodoIngenieroP").value = localStorage.getItem("apodoIngeniero") || "";
pintarVocesIngenieroP();
if ("speechSynthesis" in window) {
  if (speechSynthesis.addEventListener) speechSynthesis.addEventListener("voiceschanged", pintarVocesIngenieroP);
  else speechSynthesis.onvoiceschanged = pintarVocesIngenieroP;
}
if(!modoDemo) {
  mxTelemetriaPublica.iniciar(function(){_lastSalaSig="";pintarSalaUI();});
  _presenciaPiloto = mxPresencia.crear({ elemento:"presenciaPiloto" });
  inscribirPilotoAuto();
  conectarSseUnico();
  recuperarSalaAmistosa();
}
mostrarResultadoIndividual();
cargarLipoP();
try {
  if(_lipoBloqueadaP&&!localStorage.getItem("mxp_baterias_"+uid))throw new Error("El contador anterior no puede migrarse sin revisarlo.");
  _lipoP=mxBaterias.iniciar(uid,_lipoP);_lipoBloqueadaP=false;_bateriasListasP=true;pintarBateriasP();
}
catch(err){console.error("No se pudo cargar el parque de baterías:",err);document.getElementById("estadoLipoP").textContent="Parque de baterías no disponible: "+err.message;}
try {actualizarMisionLimpiaP({id:"",vueltas:[],inicio:Date.now()});}
catch(err){console.error("No se pudo cargar la misión técnica:",err);document.getElementById("misionLimpiaP").textContent="No se pudo cargar la misión técnica en este dispositivo.";}
actualizarLipoP();
actualizarModoOfflineUIP();
if(!modoDemo && conexionDisponiblePiloto())sincronizarColaOfflineP();

if(modoDemo) {
  var avisoDemo=document.getElementById("avisoDemoP");
  avisoDemo.hidden=false;
  avisoDemo.textContent="🏁 Modo Demo · Datos de ejemplo en memoria. Cuando quieras, crea tu perfil y activa tu prueba gratuita de 1 mes (30 días).";
  if(modoPistaDemo) {
    var accesoSetup=document.querySelector('[onclick*="abrirAccesoGaraje(\'gGyro\')"]');
    if(accesoSetup){accesoSetup.textContent="⚙️ REGLAJES 1/5 PISTA";accesoSetup.setAttribute("onclick","vibrar();abrirAccesoGaraje('setup_damper')");}
  }
  document.getElementById("btnRegistroDemoP").hidden=false;
  document.getElementById("sesionGarajeP").hidden=true;
  document.getElementById("lblAntVivo").textContent="📡 EJEMPLO SIN CONEXIÓN";
  document.getElementById("lblEstadoSala").textContent="DEMO";
  document.getElementById("lblUltimaVivo").textContent="Última: "+fmt(mxDemo.vueltas[7]);
  document.getElementById("lblMejorVivo").textContent="Mejor: "+fmt(30700);
  document.getElementById("vivoPos").textContent=modoRally?"#07":"#99";
  document.getElementById("lblPistaStatus").textContent="Datos de ejemplo";
  document.getElementById("listaSala").textContent=modoRally?"#07 PILOTO RALLY DEMO · sesión de demostración":"#99 PILOTO INVITADO · sesión de demostración";
  document.getElementById("estadoModoOfflineP").textContent="Solo datos de ejemplo en memoria; no se sincronizan.";
  var listaDemo=document.getElementById("vueltasDemoP");
  listaDemo.hidden=false;
  listaDemo.innerHTML="<b>🚦 Ritmo de ejemplo · 8 vueltas</b>"+mxDemo.vueltas.map(function(v,i){
    var color=mxColorVuelta(v,30700,"MX");
    return '<div style="color:'+color.color+'">● Vuelta '+(i+1)+' · '+fmt(v)+(i===6?(modoRally?' · salida de pista / vuelco notificado':' · caída notificada'):'')+'</div>';
  }).join("");
  if(modoRally) {
    document.getElementById("btnCaidaManualP").textContent="💥 REGISTRAR SALIDA DE PISTA / VUELCO";
    document.getElementById("guiaIncidenteP").textContent="💥 «salida de pista» o «vuelco» · anota un incidente en la vuelta.";
    document.getElementById("guiaSetupRallyP").textContent="Para el setup del coche describe subviraje, sobreviraje, saltos o pérdida de tracción.";
  }
  document.querySelectorAll('#cardSalaOficial .grid3 button:not([onclick*="abrirBolsillo"]):not(#btnResetLipoP):not(#btnTelemetriaP):not(#btnMicroPistaP),#selModoSolo,#btnModoOfflineP').forEach(function(el){el.disabled=true;el.title="No disponible en la demostración.";});
  if(modoRally){document.getElementById("btnCaidaManualP").disabled=false;document.getElementById("btnCaidaManualP").title="Anota un incidente de ejemplo en memoria.";}
  document.addEventListener("click",function(ev){
    var enlace=ev.target.closest && ev.target.closest("a[href]");
    if(enlace){ev.preventDefault();alert("Los enlaces externos no están disponibles en modo demo.");}
  },true);
  pintarShowroom();
}

function actualizarRelojFluidoP() {
  var el=document.getElementById("vivoReloj"), rb=document.getElementById("relBol"), texto="00:00.000", bolsillo="EN ESPERA";
  if(_soloIndividual) {
    var solo=_soloIndividual, ahora=performance.now();
    document.getElementById("lblAntVivo").textContent=solo.camOk ? "📡 META: CONECTADA" : "📡 META: PREPARANDO";
    document.getElementById("lblEstadoSala").textContent=solo.fase==="en_curso" ? "EN CURSO" : "PREPARANDO";
    document.getElementById("lblUltimaVivo").textContent="Última: "+fmt(solo.ultima);
    document.getElementById("lblMejorVivo").textContent="Mejor: "+fmt(solo.mejor);
    if(solo.fase==="en_curso" && solo.ultimoPaso) {
      if(solo.pausado) { texto=fmtCrono(Math.max(0,solo.pausaInicio-solo.ultimoPaso)/1000);bolsillo="CRONÓMETRO PAUSADO"; }
      else if(solo.vueltaInvalidada || (solo.maxLapMs && ahora-solo.ultimoPaso>solo.maxLapMs)) bolsillo="VUELTA ANULADA · ESPERANDO META";
      else { texto=fmtCrono((ahora-solo.ultimoPaso)/1000);bolsillo=texto; }
    }
  } else {
    if(!_anclaRelojPiloto || _anclaRelojPiloto.offset!==_offSrv)
      _anclaRelojPiloto={epoch:Date.now()+_offSrv,mono:performance.now(),offset:_offSrv};
    var ah=_anclaRelojPiloto.epoch+performance.now()-_anclaRelojPiloto.mono, amistosa=usarSalaAmistosa();
    var sala=amistosa?(amistosaCache.sala||{}):(rootCache.sala||{});
    var yo=amistosa?(amistosaCache.pilotos||{})[uid]:(rootCache.pilotos||{})[uid];
    yo=yo||{};
    var p=!amistosa && sala.monitor && (sala.monitor.participantes||{})[uid];
    if(sala.estado==="WARMUP" && Number(sala.tsInicio)>0 && !_deteniendoTandaP && !(p && p.detencionTs))return;
    var cierre=Number(amistosa?sala.cierreTs:(sala.monitor&&sala.monitor.cierreTs))||0;
    var ahCrono=cierre && ah>=cierre ? cierre : ah;
    var inicio=Number(sala.tsInicio)||0, paso=Number(p ? p.tsUltimoPaso : (sala.monitor ? 0 : yo.tsUltimoPaso))||0;
    var base=paso && (!inicio || paso>=inicio) ? paso : 0;
    var anulada=amistosa ? paso && (yo.vueltaInvalidada || (mxMonitor.maximoVuelta(sala) && ah-paso>mxMonitor.maximoVuelta(sala))) : p && (p.vueltaInvalidada || mxMonitor.caducada(sala,p,ah));
    var finalizada=amistosa?sala.estado==="FINISHED":sala.estado==="FINISHED"||!!(sala.monitor&&sala.monitor.estado==="FINALIZADO");
    var cierrePendiente=!!cierre&&!finalizada;
    if(_deteniendoTandaP || p && p.detencionTs) bolsillo="TANDA DETENIDA";
    else if(cierrePendiente && ah>=cierre) bolsillo=amistosa?
      (String(sala.heatId||sala.tsInicio||"")===_amFinAuthIdP?"CIERRE PENDIENTE · REVISAR HTTP 401/403":"MANGA DETENIDA · SINCRONIZANDO"):
      (sala.monitor&&_monitorFinAuthIdP===sala.monitor.id?"CIERRE PENDIENTE · REVISAR HTTP 401/403":"MANGA DETENIDA · SINCRONIZANDO");
    else if(finalizada)bolsillo="MANGA FINALIZADA";
    if((cierrePendiente || finalizada) && cierre && ah>=cierre) {
      texto=base && cierre>=base ? fmtCrono((cierre-base)/1000) : "00:00.000";
    } else if(!_deteniendoTandaP && !(p && p.detencionTs) &&
      (sala.estado==="EN_CURSO" || (sala.salidaAt && ["VALLA_MX","SALIDA_30"].indexOf(sala.estado)>=0 && ah>=Number(sala.salidaAt))) && base && ahCrono>=base) {
      if(anulada) bolsillo="VUELTA ANULADA · ESPERANDO META";
      else if(yo.eliminado) texto=bolsillo="💀 ELIMINADO";
      else if(sala.modoJuego==="BOMBA") {
        var restante=Math.max(0,45-(ahCrono-base)/1000);texto=restante<=0 ? "💥 ¡BOOM!" : "💣 "+fmtCrono(restante);bolsillo=texto;
      } else if(sala.modoJuego==="ELIM") {
        texto="💀 "+fmtCrono(60-((ahCrono-Number((!amistosa && sala.monitor && mxMonitor.inicioCrono(sala.monitor))||sala.tsInicio||base))/1000)%60);bolsillo=texto;
      } else {texto=fmtCrono((ahCrono-base)/1000);bolsillo=texto;}
    }
  }
  el.textContent=texto;if(rb)rb.textContent=bolsillo;
}
function iniciarRelojFluidoP() {
  if(_relojFramePiloto)return;
  function fotograma(){actualizarRelojFluidoP();_relojFramePiloto=requestAnimationFrame(fotograma);}
  _relojFramePiloto=requestAnimationFrame(fotograma);
}
function sincronizarCiclosPiloto() {
  if (modoDemo || _pilotoCerrandoP) return;
  var sala=usarSalaAmistosa()?(amistosaCache.sala||{}):(rootCache.sala||{});
  var activa=_soloIndividual ? _soloIndividual.fase==="en_curso" :
    ["WARMUP","SALIDA_30","VALLA_MX","EN_CURSO"].indexOf(sala.estado)>=0 ||
      !!(sala.monitor && sala.monitor.estado==="ACTIVO") || Date.now()<_salidaShowHasta;
  if (activa && !_timerTandaPiloto) _timerTandaPiloto=setInterval(function(){actualizarTandaPiloto();sincronizarCiclosPiloto();},120);
  else if (!activa && _timerTandaPiloto) {
    clearInterval(_timerTandaPiloto);_timerTandaPiloto=0;
  }
  var relojActivo=activa && document.visibilityState==="visible" &&
    (_soloIndividual ? !_soloIndividual.pausado : sala.estado==="EN_CURSO" ||
      (sala.salidaAt && ["VALLA_MX","SALIDA_30"].indexOf(sala.estado)>=0 && ahoraSrv()>=Number(sala.salidaAt)));
  if (relojActivo) iniciarRelojFluidoP();
  else if (_relojFramePiloto) {
    cancelAnimationFrame(_relojFramePiloto);_relojFramePiloto=0;
    actualizarRelojFluidoP();
  }
  if (!activa && !_soloIndividual) {
    actualizarSemaforoP();
    actualizarCuentaMangaP();
    actualizarLipoP();
    if (_tabAct==="tiempos") mxGar.actualizarCompartirTanda();
  }
}
function actualizarSenalPiloto(visible) {
  if (visible && _pilotoCerrandoP) return;
  if (!_pilotoInscritoP) { if (visible) inscribirPilotoAuto(); return; }
  var datos = { enPista: visible, tsActivo: visible ? ahoraSrv() : 0 };
  fetch(FB + "/pilotos/" + uid + ".json", { method: "PATCH", keepalive: !visible, body: JSON.stringify(datos) }).then(function(r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    document.getElementById("presenciaPiloto").style.display = "none";
  }).catch(function(err){ console.error("No se pudo actualizar la conexión del piloto:", err); var aviso = document.getElementById("presenciaPiloto"); aviso.firstChild.textContent = "❌ No se pudo sincronizar la conexión: " + err.message; aviso.style.display = "block"; });
  if (usarSalaAmistosa()) fetch(rutaSalaAmistosa() + "/pilotos/" + uid + ".json", { method: "PATCH", keepalive: !visible, body: JSON.stringify(datos) }).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);}).catch(mostrarErrorSalaAmistosa);
}
function iniciarIntervalosPiloto() {
if (_intervalosPiloto.length) return;
_intervalosPiloto.push(setInterval(function(){
  if (_soloIndividual || document.visibilityState !== "visible") return;
  guardarClasificacionAutomaticaP();
  if (!_pilotoInscritoP) { inscribirPilotoAuto(); return; }
  actualizarSenalPiloto(true);
}, 7000));
_intervalosPiloto.push(setInterval(function() {
  if(document.visibilityState!=="visible")return;
  if (!_esRoot || _esRoot.readyState !== 1) {
    fbJson(FB + ".json?t=" + Date.now()).then(function(r) {
      if (!r) return;
      rootCache = { sala: r.sala || {}, antenas: r.antenas || {}, pilotos: r.pilotos || {}, garaje: r.garaje || {}, campeonato: r.campeonato || {}, eventos: r.eventos || {}, radioControl: r.radioControl || {} };
      mxRegistrarAntenas(_pilotoAntenasObservadas, rootCache.antenas);
      mxEventosOrdenados(rootCache.eventos).forEach(manejarEventoAntena);
      pintarSalaUI(); if (_tabAct === "tiempos") mxGar.pintarTiempos();
    }).catch(function(){});
  }
  if (amistosaId && (!_esAmistosa || _esAmistosa.readyState !== 1)) {
    fbJson(rutaSalaAmistosa() + ".json?t=" + Date.now()).then(function(room) {
      if (room) {
        amistosaCache = room;
        mxRegistrarAntenas(_amistosaAntenasObservadas, amistosaCache.antenas);
        if (uid === room.hostUid) mxEventosOrdenados(room.eventos).forEach(manejarEventoSalaAmistosa);
        renderSalaAmistosa(); pintarSalaUI();
      }
    }).catch(mostrarErrorCargaSalasAmistosas);
  }
}, 4500));
}

function actualizarTandaPiloto() {
  actualizarLipoP();
  if (_tabAct === "tiempos") mxGar.actualizarCompartirTanda();
  if (_soloIndividual) return;
  actualizarSemaforoP();
  actualizarCuentaMangaP();
  var usaAmistosa = usarSalaAmistosa();
  var s = usaAmistosa ? (amistosaCache.sala || {}) : (rootCache.sala || {});
  var yo = usaAmistosa ? ((amistosaCache.pilotos || {})[uid] || {}) : ((rootCache.pilotos || {})[uid] || {});
  if (!usaAmistosa) mxMonitor.vigilar(FB, s, function(err) {
    console.error("No se pudo sincronizar el tiempo máximo:", err);
    document.getElementById("lblDeltaVivo").textContent = "❌ No se pudo sincronizar el tiempo máximo: " + err.message;
  });
  else if (uid === amistosaCache.hostUid) mxMonitor.vigilarAmistosa(rutaSalaAmistosa(), s, amistosaCache.pilotos || {}, function(err) {
    console.error("No se pudo sincronizar el tiempo máximo amistoso:", err);
    document.getElementById("lblDeltaVivo").textContent = "❌ No se pudo sincronizar el tiempo máximo: " + err.message;
  });
  var pilotoMonitor = s.monitor && s.monitor.participantes && s.monitor.participantes[uid];
  var pilotoAvisoMax = usaAmistosa ? yo : pilotoMonitor;
  if (pilotoAvisoMax && pilotoAvisoMax.invalidacionTs) {
    var claveMax = (usaAmistosa ? s.heatId : s.monitor.id) + "_" + pilotoAvisoMax.invalidacionTs;
    if (_avisoMaxPiloto !== claveMax) {
      _avisoMaxPiloto = claveMax;
      if (Math.abs(ahoraSrv() - Number(pilotoAvisoMax.invalidacionTs)) < 12000) { mxCancelarIngeniero(); hablarVueltaP("Vuelta anulada por tiempo máximo, pasa por meta para reiniciar"); }
    }
  }
  var tIni = Number(s.tsInicio || 0), tPaso = Number(pilotoMonitor ? pilotoMonitor.tsUltimoPaso : yo.tsUltimoPaso) || 0;
  var b = (tPaso && (!tIni || tPaso >= tIni)) ? tPaso : 0;
  if(_deteniendoTandaP || pilotoMonitor && pilotoMonitor.detencionTs)return;
  if (s.estado === "WARMUP" && tIni > 0) return;
  if (s.estado !== "EN_CURSO" || !b || ahoraSrv() < b) return;
  var anuladaAmistosa = usaAmistosa && tPaso && (yo.vueltaInvalidada || (mxMonitor.maximoVuelta(s) && ahoraSrv() - tPaso > mxMonitor.maximoVuelta(s)));
  if (anuladaAmistosa || (!usaAmistosa && pilotoMonitor && (pilotoMonitor.vueltaInvalidada || mxMonitor.caducada(s, pilotoMonitor, ahoraSrv())))) {
    document.getElementById("lblDeltaVivo").textContent = "⚠️ Vuelta no contabilizada por tiempo máximo; el siguiente paso se registrará."; return;
  }
  if (document.getElementById("lblDeltaVivo").textContent === "⚠️ Vuelta anulada por tiempo - esperando paso por meta")
    document.getElementById("lblDeltaVivo").textContent = "⏱️ Nueva vuelta en curso";
  if (yo.eliminado) return;
  var d = (ahoraSrv() - b) / 1000, mj = s.modoJuego || "NORMAL";
  if (mj === "BOMBA" && s.estado === "EN_CURSO") {
    var rB = Math.max(0, 45 - d);
    if (rB <= 0 && !_bombaExplotada) { _bombaExplotada = true; mxBeep(280, 450); mxHablar("Bomba explotada, cruza meta", vozP); }
  }
}
if(!modoDemo){iniciarIntervalosPiloto();sincronizarCiclosPiloto();}
document.addEventListener("visibilitychange",function(){
  if(modoDemo)return;
  if(document.visibilityState==="visible"){conectarSseUnico();conectarSseAmistosa();}
  else{if(_esRoot)_esRoot.close();if(_esAmistosa)_esAmistosa.close();_esRoot=null;_esAmistosa=null;}
});
window.addEventListener("pagehide",function(){
  if(_relojFramePiloto)cancelAnimationFrame(_relojFramePiloto);_relojFramePiloto=0;
  if(_timerTandaPiloto)clearInterval(_timerTandaPiloto);_timerTandaPiloto=0;
});
window.addEventListener("pageshow",function(ev){
  if (!ev.persisted) return;
  _pilotoCerrandoP=false;
  if(modoDemo)return;
  iniciarIntervalosPiloto();sincronizarCiclosPiloto();conectarSseUnico();conectarSseAmistosa();
  if (!_soloIndividual && document.visibilityState === "visible") actualizarSenalPiloto(true);
  if (typeof radioActualizarP==="function") radioActualizarP(usarSalaAmistosa()?amistosaCache.sala:rootCache.sala,usarSalaAmistosa());
});