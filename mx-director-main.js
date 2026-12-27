var circId = localStorage.getItem("mxp_circ_id") || "METROPOLITANO";
var circNom = localStorage.getItem("mxp_circ_nom") || "METROPOLITANO CIRCUIT";
var FB = FB_ROOT + "/circuitos/" + circId;
var FB_IMG = FB_ROOT + "/antenas_img/" + circId;
var FB_WU = FB_ROOT + "/warmup_capturas/" + circId;
var FB_FF = FB_ROOT + "/foto_finish/" + circId + ".json";
function fetchDirectorFirebase(url, opciones, tiempoMs) {
  opciones = opciones || {};
  var solicitud = typeof mxDirectorFirebaseFetch === "function" ?
    mxDirectorFirebaseFetch(url, opciones, tiempoMs) :
    (tiempoMs && typeof mxFetchConTimeout === "function" ? mxFetchConTimeout(url, opciones, tiempoMs) : fetch(url, opciones));
  var metodo = String(opciones.method || "GET").toUpperCase();
  if (metodo === "GET" || metodo === "HEAD") return solicitud;
  return solicitud.then(function(res) {
    if (!res.ok) throw new Error("Firebase HTTP " + res.status);
    return res;
  });
}
function directorTieneSesionFirebase() {
  return (typeof mxDemoDireccionSolicitada !== "undefined" && mxDemoDireccionSolicitada) ||
    (typeof mxAuthAnonimo !== "undefined" && mxAuthAnonimo && typeof mxAuthAnonimo.fetch === "function");
}

var dirSessionId = sessionStorage.getItem("mxp_dir_sess");
if (!dirSessionId) { dirSessionId = "ds_" + Math.random().toString(36).slice(2, 9); sessionStorage.setItem("mxp_dir_sess", dirSessionId); }

var uid = localStorage.getItem("mxp_uid") || "director";
var miNom = String(localStorage.getItem("mxp_nom") || "").trim().slice(0, 40) || (uid === "director" ? "Director MX" : "");
localStorage.setItem("mxp_uid", uid); localStorage.setItem("mxp_nom", miNom);
document.getElementById("txtCircDir").textContent = "🏁 " + circNom;

var uidSesionDirector = localStorage.getItem("mxp_uid") || "";
var esDirOk = localStorage.getItem("mxp_dir_ok") === "1" &&
  !!uidSesionDirector && sessionStorage.getItem("mxp_dir_auth_uid") === uidSesionDirector;
var _directorBloqueadoRol = localStorage.getItem("mxp_inst_role") !== "DIRECCION";
var dirPilotoOn = false;
localStorage.removeItem("mxp_dir_piloto");
var rootCache = { sala: {}, antenas: {}, pilotos: {}, garaje: {}, campeonato: {}, eventos: {}, radioControl: {} };
var warmupCaps = {}, perfilesCam = {}, circMeta = { metros: 200, factor: 1.0, metrosConocidos:false };
var testOn = false, _slidersLocked = true, _tabDir = "control", _dirIniciado = false;
var _ultEvD = {}, _ultCruceAntD = {}, _lockVtaD = {}, _ultRondaElim = 0, _ultRondaRuleta = 0, _ultMovida = {};
var _tCalAmbas = null, _esRoot = null, _esWu = null, _feedsDir = [], _fuentesDir = [], _timerCronosDir = 0, _ultimaPinturaTandaDir = 0;
var _roiInit = false, _recogMicro = null, _escuchandoMicro = false;
var _ultVtasSinc = -1, _ultLapSinc = 0, _bombaExplotada = false, avisoLipoP = false, avisoFinManga = false;
var _ultSecLoc = -999, _ultSecWu = -1, _wuFinAviso = false, _salidaShowHasta = 0, _ultReacTsP = 0, _lastWuSig = "", _lastPilSig = "";
var _presenciaDir = null, _saliendoDirector = false;
var _panelDireccion = "", _feedFotoDir = null, _fotoDirectaDir = null, _consultaFotoDir = 0, _avisoFeedFotoDir = "";
var _webcamUsbDirRevision = 0, _webcamUsbDirFrame = null;
var _claveGaleriaFotoDir = "mxp_ff_galeria_" + circId;
var _galeriaFotoDir = cargarGaleriaFotoDir();
var _panelesDireccion = {
  pilotos:"panelDirPilotos", sala:"panelDirSala", formato:"panelDirFormato", capturas:"panelDirCapturas",
  foto:"panelDirFoto", radar:"panelDirRadar",
  clasificacion:"panelDirClasificacion", antenas:"panelDirAntenas"
};

function mostrarEspacioDireccion(nombre) {
  var espacios = {
    pista:"dirEspacioPista", formato:"dirEspacioFormato",
    camaras:"dirEspacioCamaras", resultados:"dirEspacioResultados"
  };
  if (!espacios[nombre]) return;
  Object.keys(espacios).forEach(function(clave) {
    document.getElementById(espacios[clave]).hidden = clave !== nombre;
  });
  document.querySelectorAll(".dir-workspace-tabs [data-dir-espacio]").forEach(function(boton) {
    boton.setAttribute("aria-pressed",String(boton.getAttribute("data-dir-espacio") === nombre));
  });
}

function prepararSubtabsDireccion() {
  var pilotos=document.getElementById("panelDirPilotos"), formato=document.getElementById("panelDirFormato");
  var sala=document.getElementById("panelDirSala"), radar=document.getElementById("panelDirRadar");
  var capturas=document.getElementById("panelDirCapturas"), clasificacion=document.getElementById("panelDirClasificacion");
  var antenas=document.getElementById("panelDirAntenas"), carrera=document.getElementById("acc_carrera");
  document.getElementById("relojFijoDireccion").appendChild(document.getElementById("relojMangaDir"));
  document.body.appendChild(document.getElementById("confirmarFinMangaDir"));
  document.getElementById("relojFijoDireccion").appendChild(document.getElementById("lblWarmupCronoDir"));
  document.getElementById("relojFijoDireccion").appendChild(document.getElementById("lblEstadoGlobDir"));
  clasificacion.appendChild(document.getElementById("btnReintentarMangaDir"));
  var accionesUrgentes=document.getElementById("accionesFijasDireccion");
  accionesUrgentes.appendChild(document.getElementById("btnIniciarEntrenamiento"));
  accionesUrgentes.appendChild(document.querySelector("#controlesMangaDir button:first-child"));
  document.getElementById("accionesFijasDireccion").after(document.getElementById("monitorError"));
  var espacioPista=document.getElementById("dirEspacioPista");
  espacioPista.appendChild(document.getElementById("banderasRapidasDir"));
  var botonRojo=document.querySelector(".dir-bandera-roja");
  if(botonRojo)document.querySelector("#banderasRapidasDir .grid3").appendChild(botonRojo);
  var lista=document.getElementById("pilotosRegistradosDir"); lista.open=true; pilotos.appendChild(lista);
  sala.appendChild(document.getElementById("configRadioDireccion"));
  ["btnDirPiloto","btnSolDir","estadoDirPiloto","accesoCuentaPilotoDir"].forEach(function(id){sala.appendChild(document.getElementById(id));});
  var utilidades=document.getElementById("dirUtilidadesDireccion");
  ["desbloquearAudioD","ayudaDir","salirDirector"].forEach(function(fragmento) {
    var boton=document.querySelector(".top button[onclick*='"+fragmento+"']");
    if(boton)utilidades.appendChild(boton);
  });
  document.querySelector(".top").style.display="none";
  document.getElementById("extrasDireccion").appendChild(document.getElementById("megafoniaRapidaDir"));
  ["tabsDirPiloto","secDir_pista","secDir_garaje","secDir_tiempos"].forEach(function(id){document.getElementById("herramientasDirPiloto").appendChild(document.getElementById(id));});
  var formatoCard=document.createElement("div"); formatoCard.className="card";
  formatoCard.appendChild(document.getElementById("formatoCarreraDir")); formato.appendChild(formatoCard);
  sala.appendChild(document.getElementById("acc_man").parentNode);
  var revision=document.createElement("div"); revision.className="card";
  ["monitorHoleshot","holeshotManual"].forEach(function(id){revision.appendChild(document.getElementById(id));});
  clasificacion.appendChild(revision);
  capturas.appendChild(document.getElementById("acc_wu").parentNode);
  clasificacion.appendChild(carrera.parentNode);
  carrera.previousElementSibling.style.display="none"; carrera.style.display="block";
  document.getElementById("arw_acc_carrera").textContent="▼";
  antenas.insertBefore(document.getElementById("labCamaras"), document.getElementById("resumenAntenasDir"));
  antenas.appendChild(document.getElementById("acc_chk").parentNode);
  radar.appendChild(document.getElementById("radarPuestoEstadoDir").parentNode);
  prepararZonaPistaDir();
  pintarControlRadioDir();
  mostrarEspacioDireccion("pista");
}

function cerrarFotoFinishDirectaDir() {
  _consultaFotoDir++;
  if(_feedFotoDir){_feedFotoDir.close();_feedFotoDir=null;}
}
function iniciarWebcamUsbDir() {
  if(_webcamUsbDirFrame)return;
  var boton=document.getElementById("btnIniciarWebcamUsbDir");
  var estado=document.getElementById("estadoWebcamUsbDir");
  var revision=++_webcamUsbDirRevision;
  boton.disabled=true;
  estado.textContent="Comprobando que el puesto Meta esté libre...";
  fetchDirectorFirebase(FB+"/antenas/ant_1.json",{cache:"no-store"},7000).then(function(resp){
    if(!resp.ok)throw new Error("HTTP "+resp.status);
    return resp.json();
  }).then(function(meta) {
    if(revision!==_webcamUsbDirRevision)return;
    var antiguedad=meta?ahoraSrv()-Number(meta.ts||0):Infinity;
    if(meta&&antiguedad>=-2000&&antiguedad<15000) {
      estado.textContent="La Antena Meta ya está activa. Ciérrala en el otro navegador/dispositivo y vuelve a intentarlo para evitar conflictos.";
      return;
    }
    var contenedor=document.getElementById("contenedorWebcamUsbDir");
    var iframe=document.getElementById("iframeWebcamUsbDir");
    iframe.src="antena.html?camaraUSBDir=1";
    contenedor.hidden=false;
    _webcamUsbDirFrame=iframe;
    document.getElementById("btnDetenerWebcamUsbDir").hidden=false;
    boton.hidden=true;
    estado.textContent="Antena integrada iniciada. Permite el acceso a la cámara y selecciona la webcam USB en el menú de cámara.";
    iframe.addEventListener("load",function() {
      if(_webcamUsbDirFrame===iframe)estado.textContent="Antena integrada abierta. Comprueba en pantalla la webcam seleccionada y los FPS observados.";
    },{once:true});
  }).catch(function(error) {
    if(revision!==_webcamUsbDirRevision)return;
    console.error("No se pudo comprobar el puesto Meta antes de abrir la webcam:",error);
    estado.textContent="No se pudo comprobar la Antena Meta: "+error.message+". Revisa la conexión e inténtalo de nuevo.";
  }).finally(function() {
    if(revision===_webcamUsbDirRevision&& !_webcamUsbDirFrame)boton.disabled=false;
  });
}
function detenerWebcamUsbDir() {
  _webcamUsbDirRevision++;
  var iframe=_webcamUsbDirFrame, contenedor=document.getElementById("contenedorWebcamUsbDir");
  _webcamUsbDirFrame=null;
  if(iframe)iframe.src="about:blank";
  contenedor.hidden=true;
  document.getElementById("btnDetenerWebcamUsbDir").hidden=true;
  var boton=document.getElementById("btnIniciarWebcamUsbDir");
  boton.hidden=false;boton.disabled=false;
  document.getElementById("estadoWebcamUsbDir").textContent="Webcam cerrada. La cámara se ha liberado.";
}
function cargarGaleriaFotoDir() {
  try {
    var guardada = JSON.parse(localStorage.getItem(_claveGaleriaFotoDir) || "[]");
    return Array.isArray(guardada) ? guardada.filter(function(f) {
      return f && typeof f.clave === "string" && typeof f.img === "string" && mxFotoDataValida(f.img);
    }).slice(0, 20) : [];
  } catch (err) {
    console.error("No se pudo leer la galería local de Foto-Finish:", err);
    return [];
  }
}
function guardarGaleriaFotoDir() {
  try {
    localStorage.setItem(_claveGaleriaFotoDir, JSON.stringify(_galeriaFotoDir));
  } catch (err) {
    console.error("No se pudo guardar la galería local de Foto-Finish:", err);
    var estado = document.getElementById("estadoGaleriaFotoDir");
    if (estado) estado.textContent = "No se pudo guardar la galería local: " + err.message;
  }
}
function pintarGaleriaFotoDir() {
  var galeria = document.getElementById("galeriaFotoDir");
  if (!galeria) return;
  galeria.textContent = "";
  _galeriaFotoDir.forEach(function(f) {
    var tarjeta = document.createElement("div"), foto = document.createElement("img"), descripcion = document.createElement("div");
    var eliminar = document.createElement("button");
    tarjeta.className = "cap-card";
    foto.src = f.img;
    foto.alt = "Captura Foto-Finish";
    descripcion.textContent = f.texto;
    eliminar.type = "button";
    eliminar.textContent = "🗑 ELIMINAR";
    eliminar.dataset.clave = f.clave;
    eliminar.onclick = function() { eliminarCapturaFotoDir(this.dataset.clave); };
    tarjeta.appendChild(foto);
    tarjeta.appendChild(descripcion);
    tarjeta.appendChild(eliminar);
    galeria.appendChild(tarjeta);
  });
  var estado = document.getElementById("estadoGaleriaFotoDir");
  if (estado) estado.textContent = _galeriaFotoDir.length ? _galeriaFotoDir.length + " capturas guardadas en este navegador." : "No hay capturas guardadas.";
}
function eliminarCapturaFotoDir(clave) {
  var antes = _galeriaFotoDir.length;
  _galeriaFotoDir = _galeriaFotoDir.filter(function(f) { return f.clave !== clave; });
  if (_galeriaFotoDir.length === antes) return;
  guardarGaleriaFotoDir();
  pintarGaleriaFotoDir();
}
function vaciarGaleriaFotoDir() {
  if (!_galeriaFotoDir.length) return;
  _galeriaFotoDir = [];
  guardarGaleriaFotoDir();
  pintarGaleriaFotoDir();
}
function pintarFotoFinishDirectaDir() {
  var img=document.getElementById("fotoFinishDirectaDir"), estado=document.getElementById("estadoFotoDirectaDir"), ff=_fotoDirectaDir;
  var dorsal=document.getElementById("dorsalFotoDir"), asignacion=document.getElementById("asignacionFotoDir");
  if(!ff || !ff.img){
    if(_galeriaFotoDir.length){img.src=_galeriaFotoDir[0].img;img.hidden=false;estado.textContent=_galeriaFotoDir[0].texto+_avisoFeedFotoDir;}
    else {img.hidden=true;img.removeAttribute("src");estado.textContent="Aún no hay Foto-Finish."+_avisoFeedFotoDir;}
    dorsal.textContent="";asignacion.hidden=true;return;
  }
  img.src=ff.img;img.hidden=false;
  var participantesFoto=rootCache.sala && rootCache.sala.monitor && rootCache.sala.monitor.participantes || {};
  var piloto=ff.pid && ((rootCache.pilotos||{})[ff.pid] || participantesFoto[ff.pid]), nombre=piloto ? piloto.nombre : (ff.modo==="TODO" ? "Cualquier moto" : "Paso en meta");
  var retardoAplicado = typeof ff.retardoMs === "number" && Number.isFinite(ff.retardoMs) ? Math.max(0, ff.retardoMs) : null;
  estado.textContent=(ff.antNom||"Meta")+" · "+nombre+" · Paso "+new Date(ff.ts).toLocaleTimeString("es-ES")+
    " · Retardo: "+(retardoAplicado!==null ? retardoAplicado+" ms" : "no registrado")+
    (ff.tsCaptura ? " · Foto +"+Math.max(0,Number(ff.retrasoCapturaMs)||0)+" ms" : "")+_avisoFeedFotoDir;
  if (mxFotoDataValida(ff.img) && Number(ff.ts) > 0) {
    var clave=String(ff.antId||"meta")+":"+ff.ts;
    _galeriaFotoDir=_galeriaFotoDir.filter(function(f){return f.clave!==clave;});
    var retardo = typeof ff.retardoMs === "number" && Number.isFinite(ff.retardoMs) ? Math.max(0, ff.retardoMs) : null;
    var retrasoCaptura = ff.tsCaptura ? Math.max(0, Number(ff.retrasoCapturaMs) || 0) : null;
    _galeriaFotoDir.unshift({
      clave:clave,img:ff.img,
      texto:(ff.antNom||"Meta")+" · "+nombre+" · "+new Date(ff.ts).toLocaleTimeString("es-ES")+
        " · Retardo: "+(retardo!==null ? retardo+" ms" : "no registrado")+
        (retrasoCaptura!==null ? " · Foto +"+retrasoCaptura+" ms" : "")
    });
    _galeriaFotoDir=_galeriaFotoDir.slice(0,20);
    guardarGaleriaFotoDir();
    pintarGaleriaFotoDir();
  }
  dorsal.textContent=ff.antId!=="ant_2" ? "" : (ff.dorsal ? "🔢 Dorsal detectado: #"+ff.dorsal+(ff.dorsalConflicto?" · No coincide con el color; revisa la captura.":"") :
    (ff.dorsalEstado==="analizando"?"🔢 Analizando dorsal localmente...":ff.dorsalEstado==="error"?"⚠️ No se pudo leer el dorsal.":"🔢 Dorsal no detectado."));
  asignacion.hidden=ff.antId!=="ant_2" || (!!ff.pid && !ff.dorsalConflicto);
  if(!asignacion.hidden) {
    var selector=document.getElementById("pilotoFotoDir"), seleccionado=selector.value;
    var participantes=(rootCache.sala && rootCache.sala.monitor && rootCache.sala.monitor.participantes)||rootCache.pilotos||{};
    var opciones='<option value="">Selecciona piloto</option>'+Object.keys(participantes).map(function(id){
      var p=participantes[id]; return '<option value="'+esc(id)+'">#'+esc(p.dorsal||"—")+' '+esc(p.nombre||id)+'</option>';
    }).join("");
    if(selector.innerHTML!==opciones){selector.innerHTML=opciones;selector.value=seleccionado;}
  }
}
function asignarFotoDorsalDir() {
  var foto=_fotoDirectaDir, selector=document.getElementById("pilotoFotoDir"), id=selector.value;
  var participantes=(rootCache.sala && rootCache.sala.monitor && rootCache.sala.monitor.participantes)||rootCache.pilotos||{};
  if(!foto || foto.antId!=="ant_2" || !id || !participantes[id]) { document.getElementById("dorsalFotoDir").textContent="Selecciona un piloto de la sala."; return; }
  var ts=Number(foto.ts);
  mxTransaccionFirebase(FB_FF,function(actual){
    if(!actual || actual.antId!=="ant_2" || Number(actual.ts)!==ts) return undefined;
    actual.pid=id; actual.dorsalConflicto=false; actual.asignacionManual=true; return actual;
  }).then(function(guardado){
    if(!guardado)throw new Error("La captura cambió; selecciona de nuevo el piloto.");
    document.getElementById("dorsalFotoDir").textContent="Foto asignada; el cronometraje no se ha modificado.";
    refrescarFotoFinishDir();
  }).catch(function(err){ console.error("No se pudo asignar la foto:",err); document.getElementById("dorsalFotoDir").textContent="No se pudo asignar la foto: "+err.message; });
}
function refrescarFotoFinishDir() {
  var consulta=++_consultaFotoDir;
  document.getElementById("estadoFotoDirectaDir").textContent="Actualizando Foto-Finish...";
  return fetchDirectorFirebase(FB_FF+"?t="+Date.now(),{cache:"no-store"},7000).then(function(res){
    if (!res.ok) throw new Error("Firebase HTTP " + res.status);
    return res.json();
  }).then(function(ff){
    if(consulta!==_consultaFotoDir || _panelDireccion!=="foto")return;
    _fotoDirectaDir=ff;pintarFotoFinishDirectaDir();
  }).catch(function(err){
    if(consulta!==_consultaFotoDir || _panelDireccion!=="foto")return;
    console.error("No se pudo cargar la Foto-Finish:",err);
    document.getElementById("estadoFotoDirectaDir").textContent="No se pudo cargar la Foto-Finish: "+err.message;
  });
}
function conectarFotoFinishDirectaDir() {
  _avisoFeedFotoDir="";
  if(_galeriaFotoDir.length) {
    var ultimaLocal=_galeriaFotoDir[0], img=document.getElementById("fotoFinishDirectaDir");
    img.src=ultimaLocal.img;img.hidden=false;
    document.getElementById("estadoFotoDirectaDir").textContent=ultimaLocal.texto+" · Cargando última captura...";
  }
  refrescarFotoFinishDir();
  if(typeof EventSource==="undefined"){
    _avisoFeedFotoDir=" Actualización en vivo no disponible; utiliza Actualizar Foto-Finish.";
    pintarFotoFinishDirectaDir();
    return;
  }
  try {
    var feed=new EventSource(FB_FF);_feedFotoDir=feed;
    ["put","patch"].forEach(function(tipo){feed.addEventListener(tipo,function(ev){
      if(_feedFotoDir!==feed)return;
      try {
        var mensaje=JSON.parse(ev.data);
        if(!mensaje || !mensaje.path)throw new Error("Actualización sin ruta.");
        if(mensaje.path==="/" && tipo==="put")_fotoDirectaDir=mensaje.data;
        else {
          if(!_fotoDirectaDir)_fotoDirectaDir={};
          applySsePatch(_fotoDirectaDir,mensaje.path,mensaje.data,tipo==="put");
        }
        _consultaFotoDir++;pintarFotoFinishDirectaDir();
      } catch(err){
        console.error("No se pudo procesar la Foto-Finish:",err);
        document.getElementById("estadoFotoDirectaDir").textContent="Error al recibir la Foto-Finish: "+err.message;
      }
    });});
    ["cancel","auth_revoked"].forEach(function(tipo){feed.addEventListener(tipo,function(){
      if(_feedFotoDir!==feed)return;
      cerrarFotoFinishDirectaDir();
      _avisoFeedFotoDir=" Acceso a Foto-Finish denegado; comprueba la conexión y los permisos.";
      pintarFotoFinishDirectaDir();
    });});
    feed.onopen=function(){if(_feedFotoDir===feed){_avisoFeedFotoDir="";pintarFotoFinishDirectaDir();}};
    feed.onerror=function(){if(_feedFotoDir===feed){_avisoFeedFotoDir=" Conexión en vivo interrumpida; reintentando.";pintarFotoFinishDirectaDir();}};
  } catch(err){
    console.error("No se pudo conectar la Foto-Finish en vivo:",err);
    _avisoFeedFotoDir=" No se pudo conectar en vivo: "+err.message;
    pintarFotoFinishDirectaDir();
  }
}
function abrirPanelDireccion(nombre, mantenerAbierto) {
  if(!_panelesDireccion[nombre])return;
  var siguiente=_panelDireccion===nombre && !mantenerAbierto ? "" : nombre;
  if(siguiente && _tabDir!=="control"){
    verTabDir("control");
    if(_tabDir!=="control")return;
  }
  if(_panelDireccion==="foto" && siguiente!=="foto")cerrarFotoFinishDirectaDir();
  var anterior=_panelDireccion;_panelDireccion=siguiente;
  actualizarFeedWarmupDir();
  document.body.classList.toggle("dir-pantalla-abierta", !!siguiente);
  if(anterior==="antenas" && siguiente!=="antenas") solicitarVistaCamaraDir("");
  Object.keys(_panelesDireccion).forEach(function(clave){
    var id=_panelesDireccion[clave], abierto=clave===siguiente;
    document.getElementById(id).hidden=!abierto;
    document.querySelector('[aria-controls="'+id+'"]').setAttribute("aria-expanded",String(abierto));
  });
  if(siguiente==="antenas"){ seleccionarCamaraDir(_camaraSeleccionadaDir); pintarZonaPistaDir(); }
  if(siguiente==="foto")pintarGaleriaFotoDir();
  if(siguiente==="foto" && anterior!=="foto")conectarFotoFinishDirectaDir();
  if(siguiente==="capturas" && anterior!=="capturas")refrescarWarmupManual();
}

fetchDirectorFirebase(FB_ROOT + "/circuitos_lista/" + circId + ".json").then(function(r){ return r.ok ? r.json() : null; }).then(function(c){
  if (c) { if (Number(c.metros) > 0) { circMeta.metros = Number(c.metros); circMeta.metrosConocidos = true; } if (Number(c.factor) > 0) circMeta.factor = Number(c.factor); }
}).catch(function(err){ console.error("No se pudieron cargar los datos del circuito:", err); });

activarWakeLock();
function sesionDirectorEnCurso() {
  var s = rootCache.sala || {};
  return !!((s.monitor && s.monitor.estado === "ACTIVO") || s.estado === "EN_CURSO" || s.estado === "WARMUP" || s.estado === "SALIDA_30" || s.estado === "VALLA_MX" || s.estado === "RADAR");
}
window.addEventListener("beforeunload", function(e) {
  if (_dirIniciado && !_saliendoDirector && sesionDirectorEnCurso()) { e.preventDefault(); e.returnValue = ""; }
});
window.addEventListener("pagehide", function() {
  cerrarFotoFinishDirectaDir();
  cerrarVistaCamaraDir();
  _feedsDir.forEach(function(feed){try{feed.close();}catch(e){}});
  _feedsDir=[];_fuentesDir.forEach(function(fuente){fuente.feed=null;});_esRoot=null;
  if (_esWu) { _esWu.close(); _esWu = null; }
  if (_feedZonaDir) { _feedZonaDir.close(); _feedZonaDir = null; }
  if (_timerCronosDir) cancelAnimationFrame(_timerCronosDir); _timerCronosDir=0;
  if (_relojFrameDir) cancelAnimationFrame(_relojFrameDir); _relojFrameDir=0;
  if (_dirIniciado && rootCache.sala && rootCache.sala.dirSession === dirSessionId) fetchDirectorFirebase(FB + "/sala.json", { method: "PATCH", keepalive: true, body: JSON.stringify({ dirSession: "", dirTs: 0 }) }).catch(function(err){errorMonitorDir(err);});
  if (dirPilotoOn) {
    fetchDirectorFirebase(FB + "/pilotos/" + encodeURIComponent(uid) + ".json", { method: "PATCH", keepalive: true, body: JSON.stringify({ enPista: false, tsActivo: 0 }) }).catch(function(err){console.error("No se pudo actualizar la señal de Dirección-Piloto:",err);});
  }
});
window.addEventListener("pageshow",function(ev){
  if(ev.persisted && _dirIniciado){
    if(!_feedsDir.length)conectarSseStreams();
    conectarZonaPistaDir();
    actualizarFeedWarmupDir();
    sincronizarCronosDireccion();
    if(_panelDireccion==="foto")conectarFotoFinishDirectaDir();
    if(_panelDireccion==="antenas")solicitarVistaCamaraDir(_camaraSeleccionadaDir);
  }
});
document.addEventListener("visibilitychange", function() {
  if (!dirPilotoOn) return;
  var visible=document.visibilityState==="visible";
  fetchDirectorFirebase(FB + "/pilotos/" + encodeURIComponent(uid) + ".json", {method:"PATCH",keepalive:!visible,body:JSON.stringify({enPista:visible,tsActivo:visible?ahoraSrv():0})})
    .then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);})
    .catch(function(err){console.error("No se pudo actualizar la señal de Dirección-Piloto:",err);});
});

function toggleAcc(id) {
  var el = document.getElementById(id), ar = document.getElementById("arw_" + id), open = (el.style.display === "none");
  el.style.display = open ? "block" : "none"; if (ar) ar.textContent = open ? "▼" : "▶";
  if (id === "acc_wu" && open) refrescarWarmupManual();
}

function desbloquearAudioD(av) { desbloquearAudioCore(); if (av) { mxBeep(880, 90); mxHablar("Audio activado"); } }
function salirDirector() {
  if (sesionDirectorEnCurso() && !confirm("Hay una manga o modo en curso. ¿Salir de Dirección? La sesión no se detendrá automáticamente.")) return;
  _saliendoDirector = true;
  mxGar.cerrarCamaras(); cerrarVistaCamaraDir();
  _feedsDir.forEach(function(feed){if(feed)try{feed.close();}catch(e){}});
  [_esWu].forEach(function(es){ if (es) try { es.close(); } catch (e) {} });
  var ops = [fetchDirectorFirebase(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ dirSession: "", dirTs: 0 }) }).catch(function(err){errorMonitorDir(err);})];
  if (dirPilotoOn) {
    ops.push(fetchDirectorFirebase(FB + "/pilotos/" + encodeURIComponent(uid) + ".json", { method: "PATCH", body: JSON.stringify({ enPista: false, tsActivo: 0 }) }).catch(function(err){console.error("No se pudo actualizar la señal de Dirección-Piloto:",err);}));
  }
  Promise.all(ops).finally(function(){
    localStorage.removeItem("mxp_dir_ok");
    sessionStorage.removeItem("mxp_dir_auth_uid");
    location.href = "index.html";
  });
}
function ayudaDir() {
  alert("DIRECCION PRO:\n1. Antes de lanzar VALLA MX, completa la checklist: la cámara Meta debe transmitir en directo y estar calibrada, debe haber un piloto activo y una firma de color si el modo la necesita. La cámara de refuerzo es opcional; «Normal» es el perfil de luz predeterminado.\n2. En el laboratorio ajusta el tunel ROI y calibra. TEST VIVO permite probar el color; activa «Guardar muestras» si quieres asignarlas luego a un piloto.\n3. En carrera, Color garaje usa solo el garaje y Firmas Warm-Up solo las firmas de Warm-Up. Híbrido usa la fuente preferida o, si falta, otra disponible. Cualquier paso detecta movimiento sin identificar por color.\n4. Sensibilidad, color, contraste, luz y orientacion se ajustan por separado; en interior deja el control de viento en OFF.\n5. WARM-UP dura 3 minutos y al terminar llama a los pilotos a parrilla. VALLA MX es la unica salida de Direccion y baja en un momento aleatorio. Para Radar, activa el tercer móvil y mide su distancia a Meta. Configura los sectores desde Admin; con color se guardan parciales por piloto y con «Cualquier paso» los cruces son anónimos.");
}

function aplicarModoDirPilotoUI(limpiarUid) {
  var b = document.getElementById("btnDirPiloto"), tb = document.getElementById("tabsDirPiloto"), br = document.getElementById("badgeRangoDir");
  if (dirPilotoOn) {
    b.textContent = "🟢 DIR-PILOTO: ON"; b.style.background = "#20c997"; b.style.color = "#000"; tb.style.display = "flex"; br.style.display = "inline-block";
    mxGar.actualizarRango();
  } else {
    b.textContent = "🏍️ DIR-PILOTO: OFF"; b.style.background = "#2b2b2b"; b.style.color = "#ffc107"; tb.style.display = "none"; br.style.display = "none";
    verTabDir("control");
  }
}
function toggleDirPiloto() {
  var boton=document.getElementById("btnDirPiloto"), estado=document.getElementById("estadoDirPiloto");
  var acceso=document.getElementById("accesoCuentaPilotoDir");
  if (boton.disabled) return;
  var frame=document.getElementById("pilotoIntegradoDir"), piloto=frame.contentWindow;
  if (dirPilotoOn && frame.getAttribute("src") && piloto._soloIndividual) {
    alert("Finaliza primero la salida individual en Sala Pista."); return;
  }
  boton.disabled=true;
  if (dirPilotoOn) {
    dirPilotoOn=false;
    if (frame.getAttribute("src")) { piloto._mxSalidaIntegrada=true; frame.removeAttribute("src"); }
    aplicarModoDirPilotoUI(true);
    estado.textContent="Desactivando piloto...";
    return fetchDirectorFirebase(FB + "/pilotos/" + encodeURIComponent(uid) + ".json", {method:"PATCH",body:JSON.stringify({enPista:false,tsActivo:0})})
      .then(function(r){if(!r.ok)throw new Error("HTTP "+r.status); estado.textContent="Director-Piloto desactivado.";})
      .catch(function(err){console.error("No se pudo actualizar la señal de Dirección-Piloto:",err);estado.textContent="No se pudo desactivar la señal de piloto: "+err.message;})
      .finally(function(){boton.disabled=false;_lastPilSig="";pintarDirUI();});
  }
  if (!uid || uid === "director" || localStorage.getItem("mxp_sesion_piloto") !== uid || !String(localStorage.getItem("mxp_nom") || "").trim()) {
    estado.textContent="Inicia sesión con tu cuenta de piloto para correr desde Dirección.";
    acceso.style.display="inline-block";
    boton.disabled=false;
    return;
  }
  acceso.style.display="none";
  estado.textContent="Inscribiendo piloto...";
  return inscribirDirPiloto().then(function() {
    dirPilotoOn=true;
    aplicarModoDirPilotoUI(false);
    mxGar.subirNube();
    estado.textContent="Piloto " + miNom + " inscrito con dorsal " + mxGar.getDorsal() + ". Revisa dorsal y firma en Garaje.";
    _lastPilSig="";pintarDirUI();
  }).catch(function(err){
    console.error("No se pudo activar Director como piloto:",err);
    estado.textContent="No se pudo inscribir al piloto: "+err.message;
  }).finally(function(){boton.disabled=false;});
}
function verTabDir(t) {
  var frame=document.getElementById("pilotoIntegradoDir"), piloto=frame.contentWindow;
  if (_tabDir === "pista" && t !== "pista" && frame.getAttribute("src") && typeof piloto.verTab === "function") {
    piloto.verTab("showroom");
    if (piloto._tabAct === "sala") return;
    mxGar.recargarLocal(piloto.mxGar._s.idx);
  }
  _tabDir = t; if (t !== "garaje") mxGar.cerrarCamaras();
  ["pista", "garaje", "tiempos"].forEach(function(x){ document.getElementById("secDir_" + x).style.display = (x === t) ? "block" : "none"; });
  document.getElementById("tdControl").className = "tab" + (t === "control" ? " act" : "");
  document.getElementById("tdPista").className = "tab" + (t === "pista" ? " act" : "");
  document.getElementById("tdGaraje").className = "tab" + (t === "garaje" ? " act" : "");
  document.getElementById("tdTiempos").className = "tab" + (t === "tiempos" ? " act" : "");
  if (t === "garaje") mxGar.pintarGaraje(); if (t === "tiempos") mxGar.pintarTiempos();
  if (t === "pista") {
    if (!frame.getAttribute("src")) frame.src="piloto.html?modo=director";
    else if (typeof piloto.verTab === "function") {
      piloto.miNom=localStorage.getItem("mxp_nom") || miNom;
      piloto.document.getElementById("txtNomTop").textContent=piloto.miNom.toUpperCase();
      piloto.mxGar.recargarLocal(mxGar._s.idx);
      piloto.verTab("sala");
    }
  }
}
document.getElementById("pilotoIntegradoDir").addEventListener("load", function() {
  if (dirPilotoOn && _tabDir === "pista" && this.getAttribute("src") && typeof this.contentWindow.verTab === "function")
    this.contentWindow.verTab("sala");
});
function inscribirDirPiloto() {
  return mxInscribirPiloto(FB, uid, miNom, mxGar.getDorsal()).then(function(valor) {
    _ultVtasSinc = Number(valor.vueltas || 0);
    if (!rootCache.pilotos) rootCache.pilotos = {};
    rootCache.pilotos[uid] = valor;
  });
}

function obtenerChecklistManga() {
  var s = rootCache.sala || {}, meta = (rootCache.antenas || {}).ant_1;
  var metaReciente = !!(meta && mxAntenaReciente(_dirAntenasObservadas, "ant_1"));
  var metaEnVivo = metaReciente && antenaVideoEnVivo(meta, "ant_1");
  var metaCalibrada = metaEnVivo && meta.calibrada === true;
  var salaChecklist = Object.assign({}, s, { monitor: null });
  var pils = ordenarPilotos(rootCache.pilotos, salaChecklist, true), activos = pils.filter(function(p){ return p.activo; });
  var gar = rootCache.garaje || {}, md = s.modoDet || "TODO";
  var modoIdentificacion = md === "TODO" || md === "RADAR" ? "HIBRIDO" : md;
  var sinFirma = activos.filter(function(p) {
    return !mxTieneFirmaParaModo(gar[p.id], modoIdentificacion, s.nColores);
  });
  var colorOk = activos.length > 0 && !sinFirma.length;
  var perfil = (s.perfilLuz && s.perfilLuz.nombre) || "Normal (predeterminado)";
  var estadoMeta = !metaReciente ? "desconectada" : !metaEnVivo ? "sin fotogramas actuales" : "transmitiendo";
  var requisitos = [
    { ok: metaEnVivo, txt: "1. Meta: " + estadoMeta },
    { ok: metaCalibrada, txt: "2. Meta: pista vacía calibrada" },
    { ok: true, txt: "3. Perfil de luz: " + esc(perfil) },
    { ok: activos.length > 0, txt: "4. Parrilla: " + activos.length + " piloto(s) activo(s)" },
    { ok: colorOk, txt: "5. Firmas de color: " + (colorOk ? "preparadas (" + esc(modoIdentificacion) + ")" : "faltan para " + sinFirma.map(function(p){return esc(p.nombre);}).join(", ")) }
  ];
  var mangaIniciada = s.estado === "EN_CURSO" || s.estado === "SALIDA_30" || s.estado === "VALLA_MX";
  return {
    requisitos: requisitos,
    completo: requisitos.every(function(r){ return r.ok; }),
    faltantes: requisitos.filter(function(r){ return !r.ok; }).map(function(r){ return r.txt; }),
    metaLista: metaCalibrada,
    mangaIniciada: mangaIniciada
  };
}

function pintarChecklist(antsAct, pils, s) {
  var estado = obtenerChecklistManga();
  var pasos = estado.requisitos.concat([{ info: true, txt: "Estado de manga: " + (estado.mangaIniciada ? "iniciada" : "pendiente de lanzamiento") }]);
  document.getElementById("bodyChecklist").innerHTML = pasos.map(function(st){
    return '<div class="chk-item' + (st.ok ? ' chk-ok' : '') + '">' + (st.info ? 'ℹ️' : (st.ok ? '✅' : '⏳')) + ' <span>' + st.txt + '</span></div>';
  }).join("");
}

function pintarControlCarreraDir() {
  pintarMonitorDir();
  vigilarAutoMangaDir();
  vigilarEsperaCierreDir();
}

function pintarDirUI() {
  sincronizarCronosDireccion();
  var s = rootCache.sala || {}, pils = ordenarPilotos(rootCache.pilotos, s, true), gar = rootCache.garaje || {}, ah = ahoraSrv();
  var modoColor = document.getElementById("selModoColorDir");
  if (modoColor && document.activeElement !== modoColor) modoColor.value = s.modoColor === "ESTRICTO" ? "ESTRICTO" : "CLASICO";
  document.getElementById("datosSalaDireccion").textContent = "Circuito: " + circNom + " · Estado: " + (s.estado || "ESPERA") + " · Modo: " + (s.modoJuego || "NORMAL");
  actualizarCalibracionRapidaDir();
  if(typeof radioActualizarVista==="function")radioActualizarVista(s);
  pintarControlRadioDir();
  sincronizarMinLapDir(s);
  pintarControlCarreraDir();
  var testActual = s.estado === "TEST";
  if (testOn !== testActual) {
    testOn = testActual;
    var btnTest = document.getElementById("btnToggleTest");
    if (btnTest) {
      btnTest.textContent = testOn ? "🛑 DETENER TEST" : "🎥 TEST VIVO";
      btnTest.style.background = testOn ? "#dc3545" : "linear-gradient(180deg,#845ef7,#5f3dc4)";
    }
  }
  var antsAct = pintarAntenasTel();
  aplicarBanderaUI(s, "banBanderaAmDir");
  var radarActivo = !!s.radarActivo || s.estado === "RADAR";
  if ((s.estado || "ESPERA") === "RADAR") {
    var radarKmh = Number(s.radarLastKmh || 0), radarMax = Number(s.radarMaxKmh || 0);
    document.getElementById("lblEstadoGlobDir").textContent = radarKmh > 0
      ? "📡 RADAR: " + radarKmh.toFixed(1) + " km/h · MÁX " + radarMax.toFixed(1) + " km/h"
      : "📡 RADAR (" + (s.radarDist || 10) + "m) · ESPERANDO CÁMARAS";
  }
  else if ((s.estado || "ESPERA") !== "WARMUP") {
    var statusDir = (s.estado || "ESPERA") + " • " + (s.modoDet || "TODO");
    if (radarActivo) statusDir += " · RADAR " + (Number(s.radarLastKmh || 0) > 0 ? Number(s.radarLastKmh).toFixed(1) + " km/h · MÁX " + Number(s.radarMaxKmh || 0).toFixed(1) + " km/h" : "esperando");
    document.getElementById("lblEstadoGlobDir").textContent = statusDir;
  }
  var bRad = document.getElementById("btnRadarDir"), elRD = document.getElementById("inpRadarDist"), elRR = document.getElementById("lblRadarResDir"), esRad = radarActivo;
  var puestoRadarEstado = document.getElementById("radarPuestoEstadoDir"), puestosRadar = rootCache.antenas || {};
  if (puestoRadarEstado) {
    puestoRadarEstado.textContent = ["radar_a", "radar_b"].map(function(id) {
      var radar = puestosRadar[id], conectado = radar && mxAntenaReciente(_dirAntenasObservadas, id);
      return (id === "radar_a" ? "Radar A: " : "Radar B: ") + (conectado ? (radar.camOk === false ? "cámara sin señal" : (radar.calibrada ? "conectado y calibrado" : "sin calibrar")) : "desconectado");
    }).join(" · ");
  }
  mxPintarRadarMediciones(document.getElementById("radarMedicionesDir"), s);
  if (bRad) {
    bRad.textContent = esRad ? "🔴 PARAR RADAR" : "📡 ACTIVAR RADAR";
    bRad.style.background = esRad ? "linear-gradient(180deg,#ff6b6b,#e03131)" : "linear-gradient(180deg,#3bc9db,#0dcaf0)";
    bRad.style.color = esRad ? "#fff" : "#000";
  }
  var tipoRadarDir = document.getElementById("selTipoRadarDir");
  if (tipoRadarDir) {
    if (document.activeElement !== tipoRadarDir && s.radarActivo) tipoRadarDir.value = s.radarTipo || "LEGACY";
    tipoRadarDir.disabled = esRad;
  }
  if (elRD && document.activeElement !== elRD && Number(s.radarDist) > 0) elRD.value = s.radarDist;
  if (elRR) {
    if (s.radarLastTxt) elRR.textContent = s.radarLastTxt;
    else if (!esRad && elRR.textContent.indexOf("Radar activo") >= 0) elRR.textContent = "Velocidad medida: -- km/h";
  }

  var md = s.modoDet || "TODO";
  [["bModTodo", "TODO"], ["bModGar", "GAR"], ["bModWarm", "WARMUP"], ["bModHib", "HIBRIDO"]].forEach(function(par){
    var b = document.getElementById(par[0]), act = (md === par[1] || (par[1] === "GAR" && md === "CAR"));
    b.style.background = act ? "#ffc107" : "#262626"; b.style.color = act ? "#000" : "#fff";
  });
  var ori = s.orientacion || "V";
  document.getElementById("bOriV").style.background = (ori === "V") ? "#0dcaf0" : "#262626"; document.getElementById("bOriV").style.color = (ori === "V") ? "#000" : "#fff";
  document.getElementById("bOriH").style.background = (ori === "H") ? "#0dcaf0" : "#262626"; document.getElementById("bOriH").style.color = (ori === "H") ? "#000" : "#fff";
  var nc = Number(s.nColores || 1);
  var maxLap = document.getElementById("maxLapSec");
  if (maxLap && document.activeElement !== maxLap) maxLap.value = s.maxLapSec == null ? "60" : String(s.maxLapSec);
  [1, 2, 3].forEach(function(n){ var b = document.getElementById("bNCol" + n); b.style.background = (nc === n) ? "#20c997" : "#262626"; b.style.color = (nc === n) ? "#000" : "#fff"; });

  var syncRng = function(id, lbl, val, suf) { if (val !== undefined && val !== null && document.activeElement !== document.getElementById(id)) { document.getElementById(id).value = val; document.getElementById(lbl).textContent = val + suf; } };
  syncRng("rngSens", "lblSensDir", s.sensPct, "%");
  syncRng("rngColorPct", "lblColorPctDir", s.colorPct, "%");
  syncRng("rngPxDiff", "lblPxDiffDir", s.pxDiff, "");
  var prioridadColor = document.getElementById("selPrioridadColor");
  if (prioridadColor && document.activeElement !== prioridadColor) prioridadColor.value = ["VIVO", "GARAJE"].indexOf(s.prioridadColor) >= 0 ? s.prioridadColor : "WARMUP";
  var chkCalibracionVivo = document.getElementById("chkCalibracionVivo");
  if (chkCalibracionVivo && document.activeElement !== chkCalibracionVivo) chkCalibracionVivo.checked = !!s.calibracionVivo;
  if (s.antiViento && document.activeElement !== document.getElementById("selAntiViento")) document.getElementById("selAntiViento").value = s.antiViento;
  if (typeof s.retardoMs === "number") syncRng("rngRetardo", "lblRetardoDir", s.retardoMs, "ms");
  if (s.perfilLuz && s.perfilLuz.deltaE) syncRng("rngDeltaE", "lblDeltaEDir", s.perfilLuz.deltaE, "");

  if (!_roiInit && s.roi) {
    _roiInit = true;
    _puestosCamDir.forEach(function(aid){ var r = s.roi[aid]; if (!r) return; if (r.posX) document.getElementById("pos_" + aid).value = r.posX; if (typeof r.x === "number") document.getElementById("rx_" + aid).value = r.x; if (typeof r.y === "number") document.getElementById("ry_" + aid).value = r.y; if (typeof r.w === "number") document.getElementById("rw_" + aid).value = r.w; if (typeof r.h === "number") document.getElementById("rh_" + aid).value = r.h; });
  }
  _puestosCamDir.forEach(previewRoi);
  pintarChecklist(antsAct, pils, s);

  var pilSig = (s.modoJuego || "NORMAL") + "|" + (s.monitor && s.monitor.holeshot && s.monitor.holeshot.id || "") + "|" + pils.map(function(p){ return p.id + ":" + p.nombre + ":" + p.dorsal + ":" + mxFirmaTv(gar[p.id]) + ":" + p.vueltas + ":" + p.mejorMs + ":" + p.activo + ":" + p.eliminado + ":" + (typeof radioEnBoxesVista==="function" && radioEnBoxesVista(p)) + ":" + (p.sectores && p.sectores.baseTs || 0) + ":" + (p.sectores && Array.isArray(p.sectores.parciales) ? p.sectores.parciales.map(function(x){ return x.ts; }).join(",") : ""); }).join("|");
  if (pilSig !== _lastPilSig) {
    _lastPilSig = pilSig;
    var hPil = "", mejorPil = pils.reduce(function(b,p){ return p.mejorMs > 0 && (!b || p.mejorMs < b) ? p.mejorMs : b; }, 0);
    pils.forEach(function(p, ix) {
      if (dirPilotoOn && p.id === uid) document.getElementById("vivoPosP").textContent = s.modoJuego === "ENTRENAMIENTO" ? "ENTRENO" : (p.eliminado ? "💀 ELIM" : ((ix + 1) + "º / " + pils.length));
      var dot = p.activo ? "🟢" : "⚪", g = gar[p.id] || {}, pl = mxPlacaTv(p.dorsal, g), sw = renderSwatches(g), hsPiloto = s.monitor && s.monitor.holeshot;
      var parciales = p.sectores && Array.isArray(p.sectores.parciales) && p.sectores.parciales.length ? p.sectores.parciales : [];
      if (!parciales.length && p.sectores && Array.isArray(p.sectores.historial) && p.sectores.historial.length) {
        var ultimoHistorialSector = p.sectores.historial[p.sectores.historial.length - 1];
        if (ultimoHistorialSector && Array.isArray(ultimoHistorialSector.parciales)) parciales = ultimoHistorialSector.parciales;
      }
      var htmlSectores = parciales.length ? '<div style="font-size:10px;color:#b197fc;margin:3px 0 0 20px">⏱️ ' + parciales.map(function(x){ return esc(x.desde) + ' → ' + esc("SECTOR " + x.sector) + ': ' + fmt(Number(x.ms)); }).join(' · ') + '</div>' : '';
      var estadoModo = s.modoJuego === "VIDAS3" ? ' · ' + '❤️'.repeat(Math.max(0,Number(p.vidas)||0)) + '🖤'.repeat(Math.max(0,3-(Number(p.vidas)||0))) :
        s.modoJuego === "RACHA" ? ' · 🔥 ' + (Number(p.puntosRacha)||0) + ' pt x' + (Number(p.multiplicadorRacha)||1) :
        s.modoJuego === "CAIDA10" ? ' · +' + ((Number(p.sancionMs)||0)/1000) + ' s' : '';
      var tiempoFila=s.modoJuego==="CONSISTENCIA"?(Number.isFinite(p.indiceConsistenciaMs)?fmt(p.indiceConsistenciaMs):"--"):fmt(p.mejorMs);
      hPil += '<div class="fila' + (p.id === uid ? ' yo' : '') + (p.eliminado ? ' elim' : '') + '"><span>' + dot + (s.modoJuego === "ENTRENAMIENTO" ? ' ' : ' <b>' + (ix + 1) + 'º</b> ') + pl + sw + '<b>' + esc(p.nombre) + (hsPiloto && hsPiloto.id === p.id ? ' ⚡ HS' : '') + '</b>' + (typeof radioEnBoxesVista==="function" && radioEnBoxesVista(p) ? ' 🛠️ EN BOXES' : '') + ' (' + (p.vueltas || 0) + 'v' + estadoModo + ')</span><b class="' + (p.mejorMs && p.mejorMs === mejorPil ? "tv-vr" : "tv-rp") + '">' + tiempoFila + '</b></div>' + htmlSectores;
    });
    document.getElementById("listaSalaPiloto").innerHTML = mxCabeceraTv(circNom, s.modoJuego === "ENTRENAMIENTO" ? "ENTRENAMIENTO LIBRE" : "MANGA OFICIAL") + (hPil || '<div style="color:#777;font-size:12px">Ningun piloto en sala.</div>');
  }
  var boxSectores = document.getElementById("resumenSectoresDir");
  if (boxSectores) {
    var eventosSectores = rootCache.eventos || {}, filasSectores = Object.keys(eventosSectores).filter(function(aid){ return /^sector_\d+$/.test(aid) && eventosSectores[aid] && eventosSectores[aid].ts; }).sort(function(a, b){ return Number(a.slice(7)) - Number(b.slice(7)); });
    boxSectores.innerHTML = filasSectores.length ? '<b style="font-size:10px;color:#b197fc">ÚLTIMOS CRUCES DE SECTOR</b>' + filasSectores.map(function(aid) {
      var ev = eventosSectores[aid], piloto = ev.pilotoUid && rootCache.pilotos[ev.pilotoUid];
      return '<div style="font-size:10px;color:#ccc;padding:3px 0;border-top:1px solid #343946">' + esc(aid.replace("_", " ").toUpperCase()) + ' · ' + (piloto ? esc(piloto.nombre) + ' (#' + esc(piloto.dorsal || "--") + ')' : 'Cruce anónimo (sin color identificado)') + ' · ' + new Date(Number(ev.ts)).toLocaleTimeString("es-ES") + '</div>';
    }).join("") : "";
  }

  if (dirPilotoOn) {
    var lA = document.getElementById("lblAntVivoP");
    document.getElementById("titPosDirPiloto").textContent = s.modoJuego === "ENTRENAMIENTO" ? "MODO" : "POSICION / SALA";
    document.getElementById("titListaDirPiloto").textContent = s.modoJuego === "ENTRENAMIENTO" ? "PILOTOS EN PISTA" : "CLASIFICACION EN VIVO";
    if (s.modoJuego === "ENTRENAMIENTO") document.getElementById("vivoPosP").textContent = "ENTRENO";
    lA.textContent = antsAct.length ? ("📡 ANTENAS: " + antsAct.length + " CONECTADA(S) ✓") : "📡 ANTENAS: DESCONECTADAS"; lA.style.color = antsAct.length ? "#00e676" : "#ff4d5e";
    var modTxt = { NORMAL: "CARRERA NORMAL", BOMBA: "💣 BOMBA RELOJ (45s)", ELIM: "💀 ELIMINACION (60s)", REY: "👑 REY DE LA PISTA", SUPERPOLE: "⏱️ SUPERPOLE", RULETA: "🎲 RULETA LOCA MX", ENTRENAMIENTO: "⏱️ ENTRENAMIENTO LIBRE", VIDAS3:"❤️ 3 VIDAS", CAIDA10:"⏱️ +10 s POR CAÍDA", RACHA:"🔥 RACHA LIMPIA", CONSISTENCIA:"🎯 CONSISTENCIA" };
    document.getElementById("lblModoSalaP").textContent = "MODO: " + (modTxt[s.modoJuego || "NORMAL"] || "NORMAL");
    var brul = document.getElementById("banRuletaP");
    if (s.modoJuego === "RULETA" && s.ruleta && s.ruleta.texto) { brul.style.display = "block"; brul.textContent = "🎲 " + s.ruleta.texto; } else brul.style.display = "none";
    var br = document.getElementById("banReacVivoP");
    if (s.reaccion && (ah - Number(s.reaccion.ts || 0)) < 8000) {
      var rc = s.reaccion, esM = (rc.destinoUid && rc.destinoUid === uid);
      br.style.display = "block"; br.textContent = (esM ? "💌 PARA TI — " : "📣 ") + rc.autor + ": " + rc.texto;
      if (rc.ts !== _ultReacTsP) { _ultReacTsP = rc.ts; if (esM) { mxBeep(980, 130); mxHablar("Mensaje de " + rc.autor + ": " + rc.texto); } }
    } else br.style.display = "none";
  }

  var est = s.estado || "ESPERA", t0 = Number(s.tsInicio || 0), estTxt = (est === "RADAR") ? ("📡 RADAR (" + (s.radarDist || 10) + "m)") : (est === "FINISHED" ? "🏁 FIN DE SESIÓN" : est);
  if (s.monitor) t0 = mxMonitor.inicioCrono(s.monitor);
  if (est === "EN_CURSO" && t0 > 0 && (!s.monitor || !mxMonitor.limite(s.monitor) || ah < mxMonitor.limite(s.monitor))) {
    var elapsed = ah - t0;
    if (s.modoJuego === "ELIM") {
      var rElim = Math.floor(elapsed / 60000);
      if (rElim > _ultRondaElim && rElim >= 1) { _ultRondaElim = rElim; var act = pils.filter(function(x){ return !x.eliminado; }); if (act.length > 1) { var uP = act[act.length - 1]; if (s.monitor) mxMonitor.ajustar(FB, s.monitor.id, uP.id, "retirar", 0).then(function(res){ if (res.cambiado) return mxMonitor.proyectar(FB, res.sala.monitor, uP.id); }).catch(errorMonitorDir); else fetchDirectorFirebase(FB + "/pilotos/" + encodeURIComponent(uP.id) + ".json", { method: "PATCH", body: JSON.stringify({ eliminado: true }) }).catch(function(err){errorMonitorDir(err);}); hablarYAntenas("Piloto eliminado: " + uP.nombre, true); } }
    }
    if (s.modoJuego === "RULETA") { var rRul = Math.floor(elapsed / 75000); if (rRul > _ultRondaRuleta && rRul >= 1) { _ultRondaRuleta = rRul; lanzarRuletaManual(); } }
    if (s.modoJuego==="ENTRENAMIENTO") {
      var durEntreno=Number(s.duracionMin||0), remEntreno=durEntreno>0?t0+durEntreno*60000-ah:0;
      estTxt="ENTRENO "+fmtCrono(Math.max(0,elapsed)/1000)+(durEntreno>0?" · RESTAN "+fmtCuentaRegresivaManga(remEntreno):"");
      if(durEntreno>0&&remEntreno<=0&&!avisoFinManga){avisoFinManga=true;hablarYAntenas("Fin del entrenamiento libre",true);}
    } else if (Number(s.duracionMin || 0) > 0) {
      var rem = t0 + Number(s.duracionMin) * 60000 - ah;
      if (rem > 0) estTxt = "MANGA " + fmtCuentaRegresivaManga(rem);
      else { estTxt = "FIN MANGA"; if (!avisoFinManga) { avisoFinManga = true; hablarYAntenas("Tiempo de manga cumplido, bandera a cuadros", true); } }
    }
  }
  if (est !== "WARMUP") document.getElementById("lblEstadoSalaP").textContent = estTxt;
  actualizarCronosDir();
}

function actualizarFeedWarmupDir() {
  var warmupActivo = !!(rootCache.sala && rootCache.sala.estado === "WARMUP");
  if (!_dirIniciado || (_panelDireccion !== "capturas" && !warmupActivo)) {
    if (_esWu) _esWu.close();
    _esWu = null;
    return;
  }
  if (_esWu) return;
  var feed;
  try { feed = new EventSource(FB_WU + ".json"); }
  catch (err) { console.error("No se pudo conectar la bandeja de Warm-Up:", err); return; }
  _esWu = feed;
  var onWu = function(e) {
    if (_esWu !== feed) return;
    try {
      var m = JSON.parse(e.data); if (!m || !m.path) return;
      if (m.path === "/") { if (e.type === "put") warmupCaps = m.data || {}; else Object.assign(warmupCaps, m.data || {}); }
      else { var k = m.path.slice(1).split("/")[0]; if (m.data === null) delete warmupCaps[k]; else warmupCaps[k] = m.data; }
      pintarBandejasWarmup();
    } catch (err) { console.error("No se pudieron procesar las capturas de Warm-Up:", err); }
  };
  feed.addEventListener("put", onWu); feed.addEventListener("patch", onWu);
  ["cancel", "auth_revoked"].forEach(function(tipo) {
    feed.addEventListener(tipo, function(e) {
      if (_esWu !== feed) return;
      console.error("Firebase rechazó la bandeja de Warm-Up:", e.data);
      feed.close(); _esWu = null;
    });
  });
  feed.onerror = function() {
    if (_esWu !== feed) return;
    if (feed.readyState === 2) {
      _esWu = null;
      setTimeout(actualizarFeedWarmupDir, 2500);
    }
  };
}

function conectarSseStreams() {
  _feedsDir.forEach(function(feed) { try { feed.close(); } catch (e) {} });
  _feedsDir = [];
  _fuentesDir = [
    { clave:"sala", ruta:"sala.json" },
    { clave:"antenas", ruta:"antenas.json" },
    { clave:"pilotos", ruta:"pilotos.json" },
    { clave:"garaje", ruta:"garaje.json" },
    { clave:"campeonato", ruta:"campeonato.json" },
    { clave:"radioControl", ruta:"radioControl.json" },
    { clave:"solo_pilotos", ruta:"solo_pilotos.json" },
    { clave:"eventos", ruta:"eventos.json" }
  ];
  function refrescarVista(clave, eventoSse) {
    if (clave === "antenas") {
      mxRegistrarAntenas(_dirAntenasObservadas, rootCache.antenas);
      pintarAntenasTel();
      actualizarCalibracionRapidaDir();
      return;
    }
    if (clave === "eventos") {
      if (!eventoSse || eventoSse.path === "/" && eventoSse.type === "put")
        mxEventosOrdenados(rootCache.eventos).forEach(manejarEventoAntena);
      else if (eventoSse.path === "/" && eventoSse.data && typeof eventoSse.data === "object")
        mxEventosOrdenados(eventoSse.data).forEach(function(evento) {
          if (evento.antId) manejarEventoAntena(evento);
        });
      else {
        var idEvento = String(eventoSse.path || "").split("/")[1];
        var evActual = idEvento && rootCache.eventos[idEvento];
        if (evActual && evActual.antId) manejarEventoAntena(evActual);
      }
    }
    pintarDirUI();
    if (clave === "sala") actualizarFeedWarmupDir();
    if (clave === "garaje") pintarBandejasWarmup();
    if (_tabDir === "tiempos") mxGar.pintarTiempos();
  }
  function abrirFuenteDemo(fuente) {
    if (typeof EventSource === "undefined") return;
    try {
      var feed = new EventSource(FB + "/" + fuente.ruta);
      fuente.feed = feed;
      _feedsDir.push(feed);
      if (fuente.clave === "sala") _esRoot = feed;
      var recibir = function(e) {
        try {
          var m = JSON.parse(e.data);
          if (!m || !m.path) return;
          var isPut = e.type === "put";
          if (m.path === "/" && isPut) rootCache[fuente.clave] = m.data || {};
          else applySsePatch(rootCache, "/" + fuente.clave + (m.path === "/" ? "" : m.path), m.data, isPut);
          refrescarVista(fuente.clave, {path:m.path, data:m.data, type:e.type});
        } catch (err) {
          console.error("No se pudo procesar la actualización de " + fuente.clave + " en Dirección:", err);
        }
      };
      feed.addEventListener("put", recibir);
      feed.addEventListener("patch", recibir);
      feed.onerror = function() {
        if (feed.readyState !== 2 || fuente.feed !== feed) return;
        feed.close();
        fuente.feed = null;
        _feedsDir = _feedsDir.filter(function(actual) { return actual !== feed; });
        if (_esRoot === feed) _esRoot = null;
        setTimeout(function() {
          if (_dirIniciado && !_saliendoDirector && !fuente.feed) abrirFuenteDemo(fuente);
        }, 2500);
      };
    } catch (err) {
      console.error("No se pudo conectar la actualización de " + fuente.clave + " en Dirección:", err);
    }
  }
  function abrirFuenteCompartida(fuente) {
    var referencia;
    try {
      referencia = mxFirebaseRefCompartida(FB + "/" + fuente.ruta);
    } catch (err) {
      console.error("No se pudo conectar la actualización de " + fuente.clave + " en Dirección:", err);
      return;
    }

    var activa = true;
    var feed;
    var recibir = function(snapshot) {
      if (!activa || fuente.feed !== feed) return;
      var anterior = rootCache[fuente.clave] || {};
      var datos = snapshot.val() || {};
      rootCache[fuente.clave] = datos;

      var eventoSse = { path:"/", type:fuente.inicializado ? "patch" : "put", data:datos };
      if (fuente.clave === "eventos" && fuente.inicializado) {
        var cambios = {};
        Object.keys(datos).forEach(function(id) {
          var previo = anterior[id], actual = datos[id];
          if (!previo || !actual || String(previo.antId) !== String(actual.antId) || String(previo.ts) !== String(actual.ts))
            cambios[id] = actual;
        });
        eventoSse.data = cambios;
      }
      fuente.inicializado = true;
      refrescarVista(fuente.clave, eventoSse);
    };
    feed = {
      close: function() {
        if (!activa) return;
        activa = false;
        referencia.off("value", recibir);
      }
    };
    var error = function(err) {
      if (!activa || fuente.feed !== feed) return;
      console.error("No se pudo sincronizar " + fuente.clave + " en Dirección:", err);
      feed.close();
      fuente.feed = null;
      _feedsDir = _feedsDir.filter(function(actual) { return actual !== feed; });
      if (_esRoot === feed) _esRoot = null;
    };

    fuente.feed = feed;
    _feedsDir.push(feed);
    if (fuente.clave === "sala") _esRoot = feed;
    try {
      referencia.on("value", recibir, error);
    } catch (err) {
      error(err);
    }
  }

  var esDemo = typeof mxDemoDireccionSolicitada !== "undefined" && mxDemoDireccionSolicitada;
  if (esDemo) {
    _fuentesDir.forEach(abrirFuenteDemo);
  } else if (typeof _mxRelojDb !== "undefined" && _mxRelojDb) {
    _fuentesDir.forEach(abrirFuenteCompartida);
  } else {
    console.error("No se inició la sincronización de Dirección: falta la conexión RTDB compartida.");
  }
  actualizarFeedWarmupDir();
}

function iniciarDirector() {
  _dirIniciado = true;
  iniciarRelojMonitorDir();
  _presenciaDir = mxPresencia.crear({ elemento:"presenciaDir" });
  mxGar.init({
    uid: uid, circId: circId, circNom: circNom, fbCirc: FB, allowEditNom: true,
    getNom: function(){ return miNom; }, setNom: function(n){ miNom = n.trim().slice(0, 40); localStorage.setItem("mxp_nom", miNom); },
    getRoot: function(){ return rootCache; }, getCircMeta: function(){ return circMeta; },
    isSoloDir: function(){ return !dirPilotoOn; }, isDirSilent: function(){ return true; }, onSpeak: function(t){ mxHablar(t); }
  });
  var elRDInit = document.getElementById("inpRadarDist"), dLoc = localStorage.getItem("mxp_radar_dist");
  if (elRDInit && dLoc) elRDInit.value = dLoc;
  if (directorTieneSesionFirebase())
    fetchDirectorFirebase(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ dirSession: dirSessionId, dirTs: ahoraSrv() }) }).catch(function(err){errorMonitorDir(err);});
  aplicarLockSlidersUI(); aplicarModoDirPilotoUI(false); cargarListaPerfiles(); conectarSseStreams(); conectarZonaPistaDir();

  setInterval(function() {
    if (directorTieneSesionFirebase())
      fetchDirectorFirebase(FB + "/sala.json", { method: "PATCH", body: JSON.stringify({ dirSession: dirSessionId, dirTs: ahoraSrv() }) }).catch(function(err){errorMonitorDir(err);});
    if (_panelDireccion === "antenas") solicitarVistaCamaraDir(_camaraSeleccionadaDir);
    if (directorTieneSesionFirebase() && dirPilotoOn && document.visibilityState === "visible") fetchDirectorFirebase(FB + "/pilotos/" + encodeURIComponent(uid) + ".json", { method: "PATCH", body: JSON.stringify({ enPista: true, tsActivo: ahoraSrv() }) }).catch(function(err){ console.error("No se pudo actualizar la conexión del piloto de Dirección:", err); });
  }, 7000);

  setInterval(function() {
    var labAbierto = _panelDireccion==="antenas" && document.getElementById("acc_lab").style.display !== "none";
    var videoActivo = _calibracionFeed || !!(rootCache.sala && rootCache.sala.verVivo);
    if (testOn || labAbierto || videoActivo) {
      (labAbierto ? [_camaraSeleccionadaDir] : ["ant_1", "ant_2"]).forEach(function(aid) {
        var esImg = _idImgVistaDir === aid ? _esImgVistaDir : null;
        if (!(rootCache.antenas || {})[aid] || !mxAntenaReciente(_dirAntenasObservadas, aid)) return;
        if (_peticionesVistaDir[aid] && _peticionesVistaDir[aid].liberando) return;
        if (esImg && esImg.readyState !== 2) return;
        if (_camImgPollBusy[aid]) return;
        _camImgPollBusy[aid] = true;
        fetchDirectorFirebase(FB_IMG + "/" + aid + ".json?t=" + Date.now(), { cache: "no-store" }, 7000).then(function(resp){ if(!resp.ok) throw new Error("HTTP " + resp.status); return resp.json(); }).then(function(d){
          var im = document.getElementById("img_" + aid);
          if (d && d.img) { _camImgLastTs[aid] = Date.now(); im.src = d.img; }
          else if (!d) { _camImgLastTs[aid] = Date.now(); im.removeAttribute("src"); }
        }).catch(function(err){ console.error("No se pudo recibir el vídeo de " + aid + ":", err); var estado=document.getElementById("tel_"+aid); if(estado && _panelDireccion==="antenas" && aid===_camaraSeleccionadaDir) estado.textContent="Vídeo no disponible: "+err.message; }).finally(function(){ _camImgPollBusy[aid] = false; });
      });
    }
  }, 2500);

  setInterval(function(){ pintarAntenasTel(); pintarChecklist(); pintarControlCarreraDir(); mxMonitor.vigilar(FB, rootCache.sala || {}, errorMonitorDir); if (rootCache.sala && rootCache.sala.monitor && rootCache.sala.monitor.cierreTs) finalizarMonitorDir(false); guardarResultadosAutomaticosDir(); if (_tabDir === "tiempos") mxGar.actualizarCompartirTanda(); }, 1000);
  sincronizarCronosDireccion();
}

function actualizarTandaDirector(soloRelojIntegrado) {
    if (!soloRelojIntegrado) actualizarCronosDir();
    if (!dirPilotoOn) return;
    var s = rootCache.sala || {}, yo = (rootCache.pilotos || {})[uid] || {};
    var pilotoMonitor = s.monitor && s.monitor.participantes && s.monitor.participantes[uid];
    var tIni = Number(s.tsInicio || 0), tPaso = Number(s.monitor ? (pilotoMonitor && pilotoMonitor.tsUltimoPaso) : yo.tsUltimoPaso) || 0;
    var b = (tPaso && (!tIni || tPaso >= tIni)) ? tPaso : 0;
    var el = document.getElementById("vivoRelojP"), rb = document.getElementById("relBol");
    var barL = document.getElementById("barLipoP"), lblL = document.getElementById("lblLipoP");
    if (s.tsInicio && s.estado === "EN_CURSO" && barL && lblL) {
      var minL = Math.max(0, (ahoraSrv() - Number(s.tsInicio)) / 60000), pctL = Math.min(100, Math.round((minL / 12) * 100));
      barL.style.width = pctL + "%"; barL.style.background = minL >= 11 ? "#ff4d5e" : (minL >= 8.5 ? "#ffa94d" : "#20c997");
      lblL.textContent = minL.toFixed(1) + "m / 12m";
    } else if (barL && lblL) { barL.style.width = "0%"; lblL.textContent = "0m / 12m"; }
    if (s.estado === "WARMUP" && tIni > 0) return;
    if ((s.estado !== "EN_CURSO" && !(s.salidaAt && ["VALLA_MX","SALIDA_30"].indexOf(s.estado) >= 0 && ahoraSrv() >= Number(s.salidaAt))) || !b || ahoraSrv() < b) { el.textContent = "00:00.000"; if (rb) rb.textContent = "EN ESPERA"; return; }
    if (pilotoMonitor && (pilotoMonitor.vueltaInvalidada || mxMonitor.caducada(s, pilotoMonitor, ahoraSrv()))) {
      el.textContent = "00.00 · VUELTA ANULADA"; if (rb) rb.textContent = "ESPERANDO META"; return;
    }
    if (yo.eliminado) { el.textContent = "💀 ELIM"; if (rb) rb.textContent = "💀 ELIM"; return; }
    var d = (ahoraSrv() - b) / 1000, mj = s.modoJuego || "NORMAL";
    if (mj === "BOMBA" && s.estado === "EN_CURSO") {
      var rB = Math.max(0, 45 - d); el.textContent = rB <= 0 ? "💥 ¡BOOM!" : ("💣 " + fmtCrono(rB)); if (rb) rb.textContent = el.textContent;
      if (rB <= 0 && !_bombaExplotada) { _bombaExplotada = true; mxBeep(280, 450); mxHablar("Bomba explotada, cruza meta"); }
    } else if (mj === "ELIM" && s.estado === "EN_CURSO") {
      el.textContent = "💀 " + fmtCrono(60 - ((ahoraSrv() - Number((s.monitor && mxMonitor.inicioCrono(s.monitor)) || s.tsInicio || b)) / 1000) % 60); if (rb) rb.textContent = el.textContent;
    } else { var txtC = fmtCrono(d); el.textContent = txtC; if (rb) rb.textContent = txtC; }
    if (!document.getElementById("pilotoIntegradoDir").getAttribute("src") && s.tsInicio && (ahoraSrv() - Number(s.tsInicio)) >= 720000 && !avisoLipoP) { avisoLipoP = true; mxHablar("Llevas 12 minutos rodando, revisa bateria LiPo"); }
}
function sincronizarCronosDireccion() {
  if (!_dirIniciado) return;
  var sala=rootCache.sala || {};
  var activo=["WARMUP","SALIDA_30","VALLA_MX","EN_CURSO"].indexOf(sala.estado)>=0 ||
    !!(sala.monitor && sala.monitor.estado==="ACTIVO") || Date.now()<_salidaShowHasta;
  if (activo && !_timerCronosDir) {
    function fotogramaCronosDir() {
      var actual=rootCache.sala || {};
      var sigueActivo=["WARMUP","SALIDA_30","VALLA_MX","EN_CURSO"].indexOf(actual.estado)>=0 ||
        !!(actual.monitor && actual.monitor.estado==="ACTIVO") || Date.now()<_salidaShowHasta;
      if (!_dirIniciado || !sigueActivo) {
        _timerCronosDir=0;
        actualizarTandaDirector();
        return;
      }
        actualizarCronosDir();
        var ahoraLocal=Date.now();
        if (dirPilotoOn && ahoraLocal-_ultimaPinturaTandaDir>=120) {
          _ultimaPinturaTandaDir=ahoraLocal;
          actualizarTandaDirector(true);
        }
      _timerCronosDir=requestAnimationFrame(fotogramaCronosDir);
    }
    _timerCronosDir=requestAnimationFrame(fotogramaCronosDir);
  }
  else if (!activo && _timerCronosDir) {
    cancelAnimationFrame(_timerCronosDir);_timerCronosDir=0;
    actualizarTandaDirector();
  }
  iniciarRelojMonitorDir();
}

prepararSubtabsDireccion();
if (typeof mxDemoDireccionSolicitada!=="undefined" && mxDemoDireccionSolicitada) {
  var avisoDemoDir=document.getElementById("avisoSimulacionDir");
  avisoDemoDir.hidden=false;
  setTimeout(function(){ avisoDemoDir.hidden=true; },5000);
  iniciarDirector();
}
else if (_directorBloqueadoRol) location.replace("index.html");
else if (!esDirOk) document.getElementById("modalAuthDir").style.display = "flex";
else comprobarBloqueoUnicoYArrancar();