var firebaseConfig = {
  apiKey: "AIzaSyA1En3fNJ2lhlc8LYGLwf5eKg59h1DZu1E",
  authDomain: "metropolitano2-fb8ff.firebaseapp.com",
  databaseURL: "https://metropolitano2-fb8ff-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "metropolitano2-fb8ff",
  storageBucket: "metropolitano2-fb8ff.firebasestorage.app",
  messagingSenderId: "141391489933",
  appId: "1:141391489933:web:002197e222966640632bc4"
};
var FB_BASE = firebaseConfig.databaseURL + "/";
var FB_ROOT = FB_BASE + "mx_pro";
var FB_API_KEY = firebaseConfig.apiKey;
var FB_PROJECT_ID = firebaseConfig.projectId;
var FB_CONFIG = firebaseConfig;
var MX_ADMIN_EMAIL = "richibikergsx@gmail.com";
var MX_ADMIN_UID = "plZA9Y4KeVYRESDbrzdqbon6GSC3";

function mxFirebaseRefCompartida(url) {
  if (typeof _mxRelojDb === "undefined" || !_mxRelojDb)
    throw new Error("La conexión RTDB compartida de Dirección no está disponible.");

  var destino = new URL(String(url), window.location.href);
  var base = new URL(firebaseConfig.databaseURL);
  if (destino.origin !== base.origin)
    throw new Error("La URL no pertenece a la base de datos RTDB configurada.");

  var rutaBase = base.pathname.replace(/\/+$/, "");
  var ruta = decodeURIComponent(destino.pathname.replace(/\.json$/i, ""));
  if (rutaBase) {
    if (ruta !== rutaBase && ruta.indexOf(rutaBase + "/") !== 0)
      throw new Error("La ruta no pertenece a la base de datos RTDB configurada.");
    ruta = ruta.slice(rutaBase.length);
  }
  return _mxRelojDb.ref(ruta.replace(/^\/+/, ""));
}

var CATEGORIAS_RC = [
  {id:"mx",nombre:"MX (Motocross)",icono:"🏍️",tipo:"moto",disc:"MX"},
  {id:"sm",nombre:"SM (Supermoto)",icono:"🏁",tipo:"moto",disc:"SM"},
  {id:"1_5pista",nombre:"1/5 PISTA (Superbike)",icono:"🔥",tipo:"moto",disc:"PISTA_1_5"},
  {id:"rally",nombre:"RC RALLY",icono:"🚗",tipo:"coche",disc:"RALLY"},
  {id:"1_8tt",nombre:"1/8 TT (Buggy / Truggy)",icono:"🏜️",tipo:"coche",disc:"TT_1_8"},
  {id:"1_10tt",nombre:"1/10 TT (Buggy 2WD / 4WD)",icono:"⚡",tipo:"coche",disc:"TT_1_10"},
  {id:"1_10touring",nombre:"1/10 TOURING",icono:"🏁",tipo:"coche",disc:"TOURING_1_10"},
  {id:"1_10crawler",nombre:"1/10 CRAWLER (Escala 4x4)",icono:"🧗",tipo:"coche",disc:"CRAWLER_1_10"},
  {id:"1_8gt",nombre:"1/8 GT (On-Road)",icono:"🏎️",tipo:"coche",disc:"GT_1_8"},
  {id:"1_10drift",nombre:"1/10 DRIFT (RWD)",icono:"💨",tipo:"coche",disc:"DRIFT_1_10"}
];
function mxCategoriaMeta(valor) {
  var clave=String(valor||"").trim().toLowerCase();
  return CATEGORIAS_RC.find(function(c){return c.id===clave||c.disc.toLowerCase()===clave;})||null;
}
function mxCategoriaId(valor) {
  var categoria=mxCategoriaMeta(valor);
  return categoria?categoria.id:String(valor||"").trim().toLowerCase();
}
function mxCategoriaDisc(valor) {
  var categoria=mxCategoriaMeta(valor);
  return categoria?categoria.disc:String(valor||"MX").trim().toUpperCase();
}
function mxEtiquetaVehiculo(valor) {
  var categoria=mxCategoriaMeta(valor);
  return categoria&&categoria.tipo==="coche"?"coche":"moto";
}
if (typeof mxAuthAnonimo !== "undefined" && !(typeof modoDemo !== "undefined" && modoDemo)) {
  mxAuthAnonimo.token().catch(function(err) {
    console.error("No se pudo iniciar la sesión anónima de Firebase:", err);
  });
}
var _offSrv = 0;
var _mxRelojConectado = false, _mxRelojOffsetRecibido = false;
var _mxSalidaTimer = 0, _mxSalidaClave = "", _mxSalidaEjecutada = "", _mxSalidaAt = 0, _mxSalidaCallback = null;
var _mxAudioPistaProgramado = {};
var _mxAudioPistaUltimaPoda = 0;
var _mxAudioPlanClaves = {};

function mxRolClaveInstalacion(clave) {
  var s = String(clave || "").toUpperCase();
  return s.indexOf("DIRECCION") >= 0 ? "DIRECCION" : "";
}

function ahoraSincronizado() { return Math.round(Date.now() + _offSrv); }
function ahoraSrv() { return ahoraSincronizado(); }
function mxRelojListo() {
  return (typeof modoDemo !== "undefined" && modoDemo) || (_mxRelojConectado && _mxRelojOffsetRecibido);
}
function mxEstadoReloj() {
  var aviso = document.getElementById("mxEstadoReloj");
  if (!aviso && document.body) {
    aviso = document.createElement("div"); aviso.id = "mxEstadoReloj";
    aviso.setAttribute("role", "status");
    aviso.style.cssText = "background:#6b3000;color:#fff;padding:8px;text-align:center;font:13px sans-serif";
    document.body.insertBefore(aviso, document.body.firstChild);
  }
  if (aviso) {
    aviso.hidden = mxRelojListo();
    aviso.textContent = "⚠️ Reloj sin sincronizar con Firebase. Comprueba la conexión antes de iniciar una sesión.";
  }
}
function mxRearmarSalida() {
  clearTimeout(_mxSalidaTimer); _mxSalidaTimer = 0;
  if (!_mxSalidaClave || _mxSalidaEjecutada === _mxSalidaClave || !mxRelojListo()) return;
  var espera = _mxSalidaAt - ahoraSincronizado();
  if (espera < -2000) { _mxSalidaEjecutada = _mxSalidaClave; return; }
  _mxSalidaTimer = setTimeout(function() {
    _mxSalidaTimer = 0;
    if (_mxSalidaAt > ahoraSincronizado()) { mxRearmarSalida(); return; }
    if (ahoraSincronizado() - _mxSalidaAt > 2000) { _mxSalidaEjecutada = _mxSalidaClave; return; }
    _mxSalidaEjecutada = _mxSalidaClave;
    if (_mxSalidaCallback) _mxSalidaCallback();
  }, Math.max(0, Math.min(2147483647, espera)));
}
function mxProgramarSalida(clave, salidaAt, callback) {
  if (!clave || !Number.isFinite(salidaAt) || salidaAt <= 0) {
    clearTimeout(_mxSalidaTimer); _mxSalidaTimer = 0; _mxSalidaClave = ""; return;
  }
  if (_mxSalidaClave === clave) { _mxSalidaCallback = callback; return; }
  _mxSalidaClave = clave; _mxSalidaAt = salidaAt; _mxSalidaCallback = callback;
  mxRearmarSalida();
}
function mxExigirReloj() {
  if (mxRelojListo()) return true;
  mxEstadoReloj();
  alert("Espera a que el reloj se sincronice con Firebase antes de iniciar la sesión.");
  return false;
}
function mxAvisarSalidaTardia(salidaAt) {
  if (!salidaAt) return;
  var aviso = document.getElementById("mxAvisoSalidaTardia");
  if (salidaAt - ahoraSincronizado() >= 1000) {
    if (aviso) aviso.remove();
    return;
  }
  var mensaje = "⚠️ La salida llegó con poco margen o ya pasó. Algunos dispositivos pueden no recibir la señal; detén la sesión y vuelve a programarla.";
  console.error(mensaje);
  if (!aviso) {
    aviso = document.createElement("div"); aviso.id = "mxAvisoSalidaTardia";
    aviso.setAttribute("role", "alert");
    aviso.style.cssText = "background:#8c1c1c;color:#fff;padding:10px;text-align:center;font:14px sans-serif";
    document.body.insertBefore(aviso, document.body.firstChild);
  }
  aviso.textContent = mensaje;
}
if (typeof mxRelojRequerido !== "undefined" && mxRelojRequerido && !(typeof modoDemo !== "undefined" && modoDemo)) {
  mxEstadoReloj();
  if (typeof firebase === "undefined" || !firebase.database) {
    console.error("No se pudo cargar el SDK de Firebase para sincronizar el reloj.");
  } else {
    try {
      var _mxRelojApp = firebase.initializeApp(firebaseConfig, "mx-reloj");
      var _mxRelojDb = _mxRelojApp.database();
      _mxRelojDb.ref(".info/connected").on("value", function(snapshot) {
        _mxRelojConectado = snapshot.val() === true;
        mxEstadoReloj(); mxRearmarSalida();
      }, function(err) { _mxRelojConectado = false; mxEstadoReloj(); console.error("No se pudo observar la conexión del reloj:", err); });
      _mxRelojDb.ref(".info/serverTimeOffset").on("value", function(snapshot) {
        var offset = snapshot.val();
        if (typeof offset !== "number" || !Number.isFinite(offset)) {
          _mxRelojOffsetRecibido = false; mxEstadoReloj(); console.error("Firebase devolvió un desfase de reloj inválido."); return;
        }
        _offSrv = offset; _mxRelojOffsetRecibido = true;
        mxEstadoReloj(); mxRearmarSalida();
      }, function(err) { _mxRelojOffsetRecibido = false; mxEstadoReloj(); console.error("No se pudo sincronizar el reloj:", err); });
    } catch (err) { console.error("No se pudo iniciar el reloj de Firebase:", err); }
  }
} else if (typeof modoDemo === "undefined" || !modoDemo) {
  fetch(FB_BASE + ".info/serverTimeOffset.json")
    .then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then(function(offset) { if (typeof offset === "number" && Number.isFinite(offset)) _offSrv = offset; })
    .catch(function(err) { console.warn("No se pudo consultar el desfase del reloj:", err); });
}

function mxAvisarNuevaVersion() {
  if (!("serviceWorker" in navigator)) return;
  var recargaAutomatica = typeof mxRecargaAutomaticaNuevaVersion !== "undefined" && mxRecargaAutomaticaNuevaVersion === true;
  var controlado = !!navigator.serviceWorker.controller;
  var recargando = false;
  navigator.serviceWorker.addEventListener("controllerchange", function() {
    if (!controlado) { controlado = true; return; }
    if (recargaAutomatica) {
      if (recargando) return;
      recargando = true;
      location.reload();
      return;
    }
    if (document.getElementById("mxAvisoActualizacion")) return;
    var aviso = document.createElement("div");
    aviso.id = "mxAvisoActualizacion";
    aviso.setAttribute("role", "status");
    aviso.style.cssText = "background:#302600;color:#fff;padding:12px;text-align:center;border-bottom:2px solid #ffc107;font:14px sans-serif";
    var texto = document.createElement("span");
    texto.textContent = "Hay una nueva versión disponible. Actualiza antes de la próxima manga. ";
    var boton = document.createElement("button");
    boton.type = "button";
    boton.textContent = "Actualizar ahora";
    boton.style.cssText = "background:#ffc107;color:#000;border:0;border-radius:6px;padding:8px;font-weight:bold";
    boton.addEventListener("click", function(){ location.reload(); });
    aviso.appendChild(texto);
    aviso.appendChild(boton);
    document.body.insertBefore(aviso, document.body.firstChild);
  });
  function comprobarActualizacion() {
    navigator.serviceWorker.getRegistration().then(function(registro) {
      if (registro) return registro.update();
      return navigator.serviceWorker.register("sw.js");
    }).catch(function(err) { console.warn("No se pudo comprobar la actualización:", err); });
  }
  comprobarActualizacion();
  setInterval(comprobarActualizacion, recargaAutomatica ? 30000 : 300000);
}
if (typeof modoDemo==="undefined" || !modoDemo) mxAvisarNuevaVersion();

var _mxUltimaVibracion = 0;
function vibrar(ms) {
  var ahora = Date.now();
  if (ahora - _mxUltimaVibracion < 100) return;
  _mxUltimaVibracion = ahora;
  try { if (navigator.vibrate) navigator.vibrate(ms || 18); } catch (e) {}
}
function mxFeedbackPulsacion(ev) {
  var objetivo = ev.target, boton = objetivo && objetivo.closest ? objetivo.closest("button:not(:disabled),[role='button'],a.btn-shine") : null;
  if (!boton) return;
  boton.classList.remove("mx-haptic-hit");
  void boton.offsetWidth;
  boton.classList.add("mx-haptic-hit");
  setTimeout(function(){ boton.classList.remove("mx-haptic-hit"); }, 220);
  vibrar(14);
}
document.addEventListener("pointerdown", mxFeedbackPulsacion, { passive: true });
document.addEventListener("keydown", function(ev) {
  if (!ev.repeat && (ev.key === "Enter" || ev.key === " ")) mxFeedbackPulsacion(ev);
});
function esc(s) {
  return String(s || "").replace(/[&<>"']/g, function(c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
  });
}
function mxFotoDataValida(foto) {
  return typeof foto === "string" && /^data:image\/(?:jpeg|jpg|png|webp|gif|bmp|avif|heic|heif);base64,[a-z0-9+/=]+$/i.test(foto);
}
function escJs(s) {
  return String(s || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/"/g, "\\\"").replace(/\r?\n/g, " ");
}
var MX_FICHA_GRUPOS = [
  { titulo:"Condiciones de pista y terreno", campos:[
    { key:"disc", id:"gDisc", label:"Disciplina", opciones:[["MX","MX Tierra"],["SM","Supermoto Asfalto"],["MIXTO","Mixto"]] },
    { key:"terreno", label:"Superficie / terreno", opciones:["Tierra Blanda / Suelta","Tierra Media / Compacta","Tierra Dura / Seca","Arena","Asfalto Liso","Asfalto Bacheado / Urbano","Mixto Tierra-Asfalto"] },
    { key:"agarre", label:"Agarre / tracción", opciones:["Muy Bajo (Deslizante / Polvo)","Bajo","Medio (Estándar)","Alto","Muy Alto (Engomado / Húmedo)"] },
    { key:"clima", label:"Temperatura / clima", ejemplo:"22°C Soleado" }
  ]},
  { titulo:"Emisora DX3PM y electrónica MS6X", campos:[
    { key:"modo", label:"Drive Mode", opciones:["Off-Road / Dirt (Serie - 1 parpadeo)","On-Road / Street (2 parpadeos)","Wheelie Control (3 parpadeos)"], defecto:"Off-Road / Dirt (Serie - 1 parpadeo)" },
    { key:"ganancia", id:"gGyro", label:"MS6X Gain (%)", tipo:"porcentaje", defecto:"50" },
    { key:"acelerador", label:"TH Limit", opciones:["100% (Serie)","75%","50%"], defecto:"100% (Serie)" },
    { key:"flywheel", label:"Flywheel", opciones:["ON - Activo (Serie)","OFF - Desactivado"], defecto:"ON - Activo (Serie)" },
    { key:"bateria", label:"Batería LiPo", ejemplo:"2S 5000mAh 100C", defecto:"2S 5000mAh 50C (Serie)" }
  ]},
  { titulo:"Freno delantero independiente", campos:[
    { key:"freno", label:"Front Brake Travel (%)", tipo:"porcentaje", defecto:"60" },
    { key:"holguraFreno", label:"Tensión / holgura del cable", defecto:"1mm holgura libre (Serie)" },
    { key:"disco", label:"Disco y conjunto de frenado", opciones:["Disco acero Serie","Disco perforado / ventilado","Doble disco delantero","Pastillas / Pinza mejorada aluminio"], defecto:"Disco acero Serie" }
  ]},
  { titulo:"Dirección y salvaservos", campos:[
    { key:"salvaservos", label:"Tipo de salvaservos", opciones:["Serie Losi","Treal Aluminio","Otro / Modificado"], defecto:"Serie Losi" },
    { key:"muelleSalva", label:"Muelle del salvaservos", opciones:["Serie Losi","Treal Blando (Plata)","Treal Medio (Negro)","Treal Duro (Oro)"] },
    { key:"precargaSalva", label:"Precarga / anillo del salvaservos", ejemplo:"+1.5 vueltas" },
    { key:"varillaje", label:"Brazo de servo / varillaje" }
  ]},
  { titulo:"Transmisión, embrague y Lean Bars", campos:[
    { key:"pinon", label:"Piñón 32dp eje 1/8", opciones:["18T","19T","20T (Serie)","21T","22T"], defecto:"20T (Serie)" },
    { key:"corona", label:"Corona / Spur Gear 32dp", opciones:["50T (Serie)","Otra modificada"], defecto:"50T (Serie)" },
    { key:"cadena", label:"Cadena", opciones:["Cadena Serie","Cadena Reforzada O-Ring / X-Ring","Otra"], defecto:"Cadena Serie" },
    { key:"holguraCadena", label:"Holgura de cadena (mm)" },
    { key:"slipper", label:"Slipper Clutch", defecto:"4mm rosca visible (Serie)" },
    { key:"alturaLean", label:"Altura Lean Bars", opciones:["Baja (Tope rápido)","Media (Serie)","Alta (Máxima inclinación)"], defecto:"Media (Serie)" },
    { key:"grosorLean", label:"Grosor / rigidez Lean Bars", opciones:["Fina / Flexible","Serie","Gruesa / Rígida","Carbono"] },
    { key:"materialLean", label:"Material Lean Bars", opciones:["Plástico Serie","Rodamientos / Goma","Aluminio CNC"] }
  ]},
  { titulo:"Suspensiones · horquilla y amortiguador", campos:[
    { key:"aceiteDel", label:"Horquilla · aceite cSt", opciones:["100 cSt","150 cSt","200 cSt (Serie - 20wt)","250 cSt","300 cSt","350 cSt","400 cSt","450 cSt","500 cSt","600 cSt","700 cSt","800 cSt","1000 cSt"], defecto:"200 cSt (Serie - 20wt)" },
    { key:"muelleDel", label:"Horquilla · muelle superior", opciones:["Blando","Medio (Serie)","Duro"], defecto:"Medio (Serie)" },
    { key:"muelleDelInf", label:"Horquilla · muelle inferior", opciones:["Blando (Serie)","Medio","Duro"], defecto:"Blando (Serie)" },
    { key:"precargaDel", label:"Horquilla · espaciadores / precarga", defecto:"Serie (sin espaciadores extra)" },
    { key:"barras", label:"Altura de barras en tijas (mm)", ejemplo:"+2.5 mm" },
    { key:"aceiteTras", label:"Amortiguador · aceite cSt", opciones:["350 cSt","400 cSt","450 cSt","500 cSt","575 cSt (Serie - 45wt TLR)","650 cSt","700 cSt","800 cSt","900 cSt","1000 cSt","1200 cSt"], defecto:"575 cSt (Serie - 45wt TLR)" },
    { key:"muelleTras", label:"Amortiguador · muelle", opciones:["Blando","Medio (Serie)","Duro"], defecto:"Medio (Serie)" },
    { key:"precargaTras", label:"Amortiguador · precarga (mm)", defecto:"8mm (Serie)" }
  ]},
  { titulo:"Tarjeta programadora ESC", campos:[
    { key:"escBateria", label:"1. Battery Type", opciones:["LiPo (Serie)","NiMH"], defecto:"LiPo (Serie)" },
    { key:"escPunch", label:"2. Punch", opciones:["Nivel 1 (Suave)","Nivel 2","Nivel 3","Nivel 4 (Serie)","Nivel 5 (Máximo)"], defecto:"Nivel 4 (Serie)" },
    { key:"escFreno", label:"3. Brake Force", opciones:["25%","37.5%","50% (Serie)","62.5%","75%","87.5%","100%"], defecto:"50% (Serie)" },
    { key:"escModo", label:"4. Running Mode", opciones:["Forward/Brake (Serie)","Forward/Reverse/Brake"], defecto:"Forward/Brake (Serie)" },
    { key:"escGiro", label:"5. Motor Rotation", opciones:["CCW (Serie)","CW"], defecto:"CCW (Serie)" },
    { key:"escBec", label:"6. BEC Voltage", opciones:["6.0V (Serie)","7.4V"], defecto:"6.0V (Serie)" },
    { key:"escFirmware", label:"Firmware del ESC" }
  ]},
  { titulo:"Neumáticos, insertos, lastre y notas", campos:[
    { key:"neumaticoDel", label:"Neumático delantero · modelo y compuesto" },
    { key:"estadoNeumaticoDel", label:"Estado neumático delantero", opciones:["🟢 Nuevo","🟡 Medio uso","🔴 Usado"], defecto:"Sin especificar" },
    { key:"insertoDel", label:"Inserto delantero" },
    { key:"neumaticoTras", label:"Neumático trasero · modelo y compuesto" },
    { key:"estadoNeumaticoTras", label:"Estado neumático trasero", opciones:["🟢 Nuevo","🟡 Medio uso","🔴 Usado"], defecto:"Sin especificar" },
    { key:"insertoTras", label:"Inserto trasero" },
    { key:"pesoMoto", label:"Peso lista para rodar (g)", tipo:"numero", ejemplo:"3650" },
    { key:"lastre", label:"Lastre / posición de batería" },
    { key:"notas", label:"Notas técnicas y sensaciones", tipo:"textarea", max:600 }
  ]},
  { titulo:"Piezas aftermarket instaladas", campos:[
    { key:"chasisAftermarket", label:"Chasis", opciones:["Serie","Aluminio 7075","Fibra de Carbono"] },
    { key:"tijasAftermarket", label:"Tijas / Horquilla", opciones:["Serie","Aluminio CNC","Cartuchos mejorados"] },
    { key:"basculanteAftermarket", label:"Basculante / Bieletas", opciones:["Serie","Aluminio CNC","Bieletas regulables"] },
    { key:"frenoAftermarket", label:"Freno delantero", opciones:["Serie (Cable)","Hidráulico / Sobredimensionado"] },
    { key:"pesoFlywheel", label:"Volante de inercia (Flywheel)", opciones:["Ligero","Serie","Pesado"] },
    { key:"notasPiezas", label:"Notas de piezas extra", max:120, defecto:"" }
  ]}
];
var MX_FICHA_LEGACY = [["direccion","Dual Rate dirección (%)"],["expo","Expo dirección"],["bieleta","Posición en bieleta"],["dibujoDel","Dibujo delantero"],["compuestoDel","Compuesto delantero"],["dibujoTras","Dibujo trasero"],["compuestoTras","Compuesto trasero"]];
var MX_FICHA_PROMOTO = MX_FICHA_GRUPOS;
var MX_FICHA_RALLY = [
  {titulo:"Tramo",campos:[
    {key:"disc",id:"gDisc",label:"Modalidad",opciones:[["RALLY","Rally RC"]]},
    {key:"terreno",label:"Superficie",opciones:["Tierra","Asfalto"]}
  ]},
  {titulo:"Diferenciales y amortiguadores",campos:[
    {key:"diferencialDel",label:"Diferencial delantero"},
    {key:"diferencialCentral",label:"Diferencial central"},
    {key:"diferencialTras",label:"Diferencial trasero"},
    {key:"amortiguadorDel",label:"Amortiguadores delanteros"},
    {key:"amortiguadorTras",label:"Amortiguadores traseros"}
  ]},
  {titulo:"Geometría y neumáticos",campos:[
    {key:"camberDel",label:"Caídas / Camber delantero"},
    {key:"camberTras",label:"Caídas / Camber trasero"},
    {key:"toeDel",label:"Convergencia / Toe delantero"},
    {key:"toeTras",label:"Convergencia / Toe trasero"},
    {key:"alturaSuelo",label:"Altura al suelo"},
    {key:"neumaticos",label:"Neumáticos Tierra / Asfalto",opciones:["Tierra","Asfalto"]}
  ]}
];
var MX_FICHA_PISTA = [
  {titulo:"Modalidad y condiciones",campos:[
    {key:"disc",id:"gDisc",label:"Modalidad",opciones:[["PISTA_1_5","1/5 PISTA"]]},
    {key:"chasis",label:"Chasis RC",opciones:["RG Evolution","Jabber","ZH Racing","Fijon FJ913","Nuova Faor","Otro"]},
    {key:"terreno",label:"Superficie",opciones:["Asfalto"]},
    {key:"clima",label:"Temperatura / clima"}
  ]},
  {titulo:"Dirección y geometría",campos:[
    {key:"damper",label:"Amortiguador de dirección · aceite / muelle / hidráulico"},
    {key:"rake",label:"Avance / ángulo de horquilla (°)"},
    {key:"offset",label:"Offset de tijas (mm)"},
    {key:"alturaSuelo",label:"Altura al suelo (mm)"},
    {key:"droop",label:"Recorrido negativo / droop (mm)"},
    {key:"crashBars",label:"Crash Bars · altura / ángulo (mm)"},
    {key:"flexChasis",label:"Flexión / tirantes de chasis"}
  ]},
  {titulo:"Suspensiones y frenos",campos:[
    {key:"aceiteDel",label:"Horquilla delantera · aceite"},
    {key:"muelleDel",label:"Horquilla delantera · muelle"},
    {key:"aceiteTras",label:"Amortiguador trasero · aceite"},
    {key:"muelleTras",label:"Amortiguador trasero · muelle"},
    {key:"bieletaTras",label:"Posición de bieleta trasera"},
    {key:"frenoDel",label:"Freno delantero · cable / hidráulico y reparto"},
    {key:"pesosLlanta",label:"Contrapesos de llanta (g)"}
  ]},
  {titulo:"Neumáticos y transmisión",campos:[
    {key:"neumaticoDel",label:"Neumático delantero · compuesto GRP S1/S2/S3/X o PMT"},
    {key:"insertoDel",label:"Inserto delantero"},
    {key:"neumaticoTras",label:"Neumático trasero · compuesto GRP S1/S2/S3/X o PMT"},
    {key:"insertoTras",label:"Inserto trasero"},
    {key:"pinon",label:"Piñón"},
    {key:"coronaIntermedia",label:"Corona intermedia"},
    {key:"corona",label:"Corona trasera"}
  ]},
  {titulo:"Motor, ESC y batería",campos:[
    {key:"motor",label:"Motor KV / T"},
    {key:"escFrenoMotor",label:"ESC · freno motor"},
    {key:"escPunch",label:"ESC · punch"},
    {key:"escTiming",label:"ESC · timing"},
    {key:"bateria",label:"LiPo 2S"},
    {key:"notas",label:"Notas técnicas y sensaciones",tipo:"textarea",max:600}
  ]}
];
function mxFichaGrupos(disc) {
  disc=mxCategoriaDisc(disc);
  if(disc==="RALLY")return MX_FICHA_RALLY;
  if(disc==="PISTA_1_5")return MX_FICHA_PISTA;
  if(disc==="TT_1_8" || disc==="TT_1_10")return mxFichaGruposTT(disc);
  if(disc==="TOURING_1_10")return mxFichaGruposTouring();
  if(disc==="CRAWLER_1_10")return mxFichaGruposCrawler();
  if(disc==="GT_1_8")return mxFichaGruposGT();
  if(disc==="DRIFT_1_10")return mxFichaGruposDrift();
  return MX_FICHA_PROMOTO;
}
function mxFichaGruposTT(disc) {
  var octavo=disc==="TT_1_8";
  var grupos=[
    {titulo:"Categoría y vehículo",campos:[
      {key:"disc",id:"gDisc",label:"Categoría",opciones:[[disc,octavo?"1/8 TT":"1/10 TT"]]},
      {key:"chasis",label:"Chasis",opciones:octavo?["Mugen MBX8/MBX8R","Kyosho Inferno MP10","Team Associated RC8B4","Sworkz S35-4","TLR 8IGHT-X","HB Racing D8","Otro"]:["Team Associated B6/B7 (2WD)","Team Associated B74 (4WD)","TLR 22 / 22X-4","Xray XB2 / XB4","Schumacher Cougar / CAT","Yokomo SO / MO","Otro"]},
      {key:"propulsion",label:"Propulsión",opciones:octavo?[["ELECTRICO","⚡ Eléctrico"],["NITRO","⛽ Nitro"]]:[["ELECTRICO","⚡ Eléctrico"]],defecto:"ELECTRICO"},
      {key:"terreno",label:"Superficie",opciones:["Tierra suelta","Tierra compacta","Astro","Moqueta"]},
      {key:"clima",label:"Temperatura / clima"}
    ]},
    {titulo:"Diferenciales y transmisión",campos:[
      {key:"diferencialDel",label:"Diferencial delantero · silicona cSt / bolas"},
      {key:"diferencialCentral",label:"Diferencial central · silicona cSt / slipper"},
      {key:"diferencialTras",label:"Diferencial trasero · silicona cSt / bolas"},
      {key:"pinon",label:"Piñón"}, {key:"corona",label:"Corona"}
    ]},
    {titulo:"Suspensiones",campos:[
      {key:"aceiteDel",label:"Amortiguadores delanteros · aceite cSt"},
      {key:"pistonDel",label:"Pistón delantero"}, {key:"muelleDel",label:"Muelle delantero"},
      {key:"aceiteTras",label:"Amortiguadores traseros · aceite cSt"},
      {key:"pistonTras",label:"Pistón trasero"}, {key:"muelleTras",label:"Muelle trasero"},
      {key:"alturaSuelo",label:"Altura al suelo (mm)"}, {key:"droop",label:"Droop (mm)"},
      {key:"estabilizadoraDel",label:"Estabilizadora delantera (mm)"},
      {key:"estabilizadoraTras",label:"Estabilizadora trasera (mm)"}
    ]},
    {titulo:"Geometría y agarre",campos:[
      {key:"camberDel",label:"Camber delantero (°)"}, {key:"camberTras",label:"Camber trasero (°)"},
      {key:"toeDel",label:"Toe delantero (°)"}, {key:"toeTras",label:"Toe trasero (°)"},
      {key:"caster",label:"Caster (°)"}, {key:"antiSquat",label:"Anti-squat"},
      {key:"kickUp",label:"Kick-up"}, {key:"aleron",label:"Posición de alerón"},
      {key:"neumaticos",label:"Neumáticos / compuesto"}
    ]},
    {titulo:"Propulsión eléctrica",propulsion:"ELECTRICO",campos:[
      {key:"bateria",label:octavo?"LiPo 4S / 6S":"LiPo 2S Shorty"},
      {key:"motor",label:"Motor KV / T"}, {key:"escFrenoMotor",label:"ESC · freno motor"},
      {key:"escPunch",label:"ESC · punch"}, {key:"escTurbo",label:"ESC · turbo / boost"}
    ]},
    {titulo:"Propulsión Nitro",propulsion:"NITRO",campos:[
      {key:"motorGlow",label:octavo?"Motor Glow .21":"Motor Glow .12"},
      {key:"bujia",label:"Bujía",opciones:["3","4","5","6"]},
      {key:"venturi",label:"Venturi (mm)"}, {key:"embrague",label:"Embrague / muelles"},
      {key:"depositoMin",label:"Repostajes · minutos por depósito"},
      {key:"temperaturaCulataObjetivo",label:"Temperatura objetivo de culata (°C)"}
    ]},
    {titulo:"Notas",campos:[{key:"notas",label:"Notas técnicas y sensaciones",tipo:"textarea",max:600}]}
  ];
  return octavo?grupos:grupos.filter(function(grupo){return grupo.propulsion!=="NITRO";});
}
function mxFichaGruposTouring() {
  return [
    {titulo:"Categoría, chasis y condiciones",campos:[
      {key:"disc",id:"gDisc",label:"Categoría",opciones:[["TOURING_1_10","1/10 Touring"]]},
      {key:"chasis",label:"Chasis",opciones:["Xray T4/T5/T6","Awesomatix A800","Yokomo BD","Mugen MTC","Tamiya TRF","Otro"]},
      {key:"terreno",label:"Superficie",opciones:["Asfalto","Moqueta","Tierra compacta"]},
      {key:"clima",label:"Temperatura de pista (°C)"}
    ]},
    {titulo:"Geometría y suspensión",campos:[
      {key:"camberDel",label:"Camber delantero (°)"},{key:"camberTras",label:"Camber trasero (°)"},
      {key:"toeDel",label:"Toe delantero (°)"},{key:"toeTras",label:"Toe trasero (°)"},
      {key:"caster",label:"Caster (°)"},{key:"alturaSuelo",label:"Altura al suelo (mm)"},
      {key:"droop",label:"Droop (mm)"},{key:"muelleDel",label:"Muelle delantero"},
      {key:"muelleTras",label:"Muelle trasero"},{key:"aceiteDel",label:"Aceite amortiguador delantero"},
      {key:"aceiteTras",label:"Aceite amortiguador trasero"}
    ]},
    {titulo:"Transmisión, neumáticos y electrónica",campos:[
      {key:"diferencialCentral",label:"Diferencial / spool"},
      {key:"pinon",label:"Piñón"},{key:"corona",label:"Corona"},
      {key:"neumaticos",label:"Neumático / compuesto"},
      {key:"motor",label:"Motor eléctrico · T / KV"},{key:"escPunch",label:"ESC · punch"},
      {key:"escTiming",label:"ESC · timing"},{key:"bateria",label:"LiPo · celdas / capacidad"},
      {key:"notas",label:"Notas técnicas",tipo:"textarea",max:600}
    ]}
  ];
}
function mxFichaGruposCrawler() {
  return [
    {titulo:"Categoría, chasis y terreno",campos:[
      {key:"disc",id:"gDisc",label:"Categoría",opciones:[["CRAWLER_1_10","1/10 Crawler"]]},
      {key:"chasis",label:"Chasis",opciones:["Axial SCX10 III","Traxxas TRX-4","Element Enduro","Vanquish VS4-10","Otro"]},
      {key:"terreno",label:"Superficie",opciones:["Roca","Tierra","Astroturf","Mixto"]},
      {key:"traccion",label:"Tracción",opciones:["4x4 permanente","4x4 seleccionable"]},
      {key:"clima",label:"Condiciones del terreno"}
    ]},
    {titulo:"Ejes, dirección y suspensión",campos:[
      {key:"relacion",label:"Relación de transmisión / reductora"},
      {key:"diferencialDel",label:"Diferencial delantero / bloqueo"},
      {key:"diferencialTras",label:"Diferencial trasero / bloqueo"},
      {key:"servoDireccion",label:"Servo de dirección · kg·cm"},
      {key:"muelleDel",label:"Muelle delantero"},{key:"muelleTras",label:"Muelle trasero"},
      {key:"alturaSuelo",label:"Altura libre (mm)"},{key:"wheelbase",label:"Distancia entre ejes (mm)"},
      {key:"neumaticos",label:"Neumáticos / compuesto / insertos"},
      {key:"lastre",label:"Lastre y posición"}
    ]},
    {titulo:"Motor, ESC y equipo",campos:[
      {key:"motor",label:"Motor eléctrico · vueltas / KV"},
      {key:"escPunch",label:"ESC · entrega a baja velocidad"},
      {key:"escBec",label:"BEC · voltaje / amperaje"},
      {key:"bateria",label:"LiPo · celdas / capacidad"},
      {key:"winch",label:"Winch · capacidad / línea"},
      {key:"notas",label:"Notas técnicas",tipo:"textarea",max:600}
    ]}
  ];
}
function mxFichaGruposGT() {
  return [
    {titulo:"Categoría, chasis y condiciones",campos:[
      {key:"disc",id:"gDisc",label:"Categoría",opciones:[["GT_1_8","1/8 GT On-Road"]]},
      {key:"chasis",label:"Chasis",opciones:["Mugen MRX","Serpent 990","Kyosho Inferno GT","Xray GTX","Otro"]},
      {key:"terreno",label:"Superficie",opciones:["Asfalto","Moqueta"]},
      {key:"propulsion",label:"Motorización",opciones:[["ELECTRICO","⚡ Eléctrico"],["NITRO","⛽ Nitro"]],defecto:"NITRO"},
      {key:"clima",label:"Temperatura de pista (°C)"}
    ]},
    {titulo:"Geometría, suspensión y frenos",campos:[
      {key:"camberDel",label:"Camber delantero (°)"},{key:"camberTras",label:"Camber trasero (°)"},
      {key:"toeDel",label:"Toe delantero (°)"},{key:"toeTras",label:"Toe trasero (°)"},
      {key:"caster",label:"Caster (°)"},{key:"alturaSuelo",label:"Altura al suelo (mm)"},
      {key:"diferencialDel",label:"Diferencial delantero · cSt"},
      {key:"diferencialCentral",label:"Diferencial central · cSt"},
      {key:"diferencialTras",label:"Diferencial trasero · cSt"},
      {key:"muelleDel",label:"Muelle delantero"},{key:"muelleTras",label:"Muelle trasero"},
      {key:"frenoDel",label:"Freno delantero / reparto"},
      {key:"neumaticos",label:"Neumáticos y compuesto"}
    ]},
    {titulo:"Propulsión eléctrica",propulsion:"ELECTRICO",campos:[
      {key:"motor",label:"Motor eléctrico · KV / T"},{key:"escPunch",label:"ESC · punch"},
      {key:"escTiming",label:"ESC · timing / boost"},{key:"bateria",label:"LiPo · celdas / capacidad"}
    ]},
    {titulo:"Motor Glow",propulsion:"NITRO",campos:[
      {key:"motorGlow",label:"Motor Glow .21"},
      {key:"bujia",label:"Bujía",opciones:["3","4","5","6"]},
      {key:"venturi",label:"Venturi (mm)"},{key:"embrague",label:"Embrague / muelles"},
      {key:"depositoMin",label:"Autonomía estimada · minutos por depósito"},
      {key:"temperaturaCulataObjetivo",label:"Temperatura objetivo de culata (°C)"},
      {key:"notas",label:"Notas de carburación y pista",tipo:"textarea",max:600}
    ]}
  ];
}
function mxFichaGruposDrift() {
  return [
    {titulo:"Categoría, chasis y superficie",campos:[
      {key:"disc",id:"gDisc",label:"Categoría",opciones:[["DRIFT_1_10","1/10 Drift RWD"]]},
      {key:"chasis",label:"Chasis RWD",opciones:["Yokomo RD2.0","Yokomo YD-2","MST RMX","Reve D RDX","Otro"]},
      {key:"terreno",label:"Superficie",opciones:["Asfalto","Moqueta","Tierra compacta"]},
      {key:"propulsion",label:"Motorización",opciones:[["ELECTRICO","⚡ Eléctrico"]],defecto:"ELECTRICO"},
      {key:"estiloDrift",label:"Rol",opciones:["LEAD","CHASE"],defecto:"LEAD"}
    ]},
    {titulo:"Geometría y control",campos:[
      {key:"camberDel",label:"Camber delantero (°)"},{key:"camberTras",label:"Camber trasero (°)"},
      {key:"toeDel",label:"Toe delantero (°)"},{key:"caster",label:"Caster (°)"},
      {key:"ackerman",label:"Ackermann / ángulo de dirección"},
      {key:"anguloDireccion",label:"Ángulo máximo de dirección (°)"},
      {key:"alturaSuelo",label:"Altura al suelo (mm)"},
      {key:"diferencialTras",label:"Diferencial trasero / spool"},
      {key:"neumaticos",label:"Neumáticos homologados / compuesto"}
    ]},
    {titulo:"Electrónica y transmisión",campos:[
      {key:"motor",label:"Motor eléctrico · KV / T"},{key:"escPunch",label:"ESC · punch"},
      {key:"escTiming",label:"ESC · timing"},{key:"gyro",label:"Giroscopio · ganancia (%)",tipo:"porcentaje"},
      {key:"pinon",label:"Piñón"},{key:"corona",label:"Corona"},
      {key:"bateria",label:"LiPo · celdas / capacidad"},
      {key:"notas",label:"Notas técnicas",tipo:"textarea",max:600}
    ]}
  ];
}
function mxFichaSeleccionar(disc) { MX_FICHA_GRUPOS=mxFichaGrupos(disc); }
if (typeof modoRally !== "undefined" && modoRally) mxFichaSeleccionar("RALLY");
if (typeof modoPistaDemo !== "undefined" && modoPistaDemo) mxFichaSeleccionar("PISTA_1_5");
function migrarReglajesLosi(moto) {
  if (!moto || typeof moto !== "object" || Array.isArray(moto)) throw new Error("Moto inválida para migrar reglajes");
  var sinFicha = !moto.setup || !moto.setup.ficha;
  if (!moto.setup || typeof moto.setup !== "object" || Array.isArray(moto.setup)) moto.setup = moto.setup == null ? {} : { valorAnterior:moto.setup };
  var st = moto.setup;
  if (sinFicha && moto.setupTxt && !st.resumenAnterior) st.resumenAnterior = moto.setupTxt;
  if (!st.ficha || typeof st.ficha !== "object" || Array.isArray(st.ficha)) st.ficha = st.ficha == null ? {} : { valorAnterior:st.ficha };
  mxFichaGrupos(moto.disc).forEach(function(g){ g.campos.forEach(function(c){
    if (c.key !== "disc" && !Object.prototype.hasOwnProperty.call(st.ficha, c.key)) st.ficha[c.key] = c.defecto !== undefined ? c.defecto : (c.tipo === "textarea" || c.tipo === "numero" || c.opciones ? "" : "Sin especificar");
  }); });
  if (!Number.isInteger(st.version) || st.version < 2) st.version = 2;
  return moto;
}
var MX_SETUP_ANTERIOR = [
  ["terr","Terreno"],["horq","Horquilla"],["amort","Amortiguador"],["des","Piñón/Corona"],["neum","Neumáticos"],["gyro","MS6X"]
];
function mxFichaValor(moto, campo) {
  var dato = campo.key === "disc" ? (moto && moto.disc) : (moto && moto.setup && moto.setup.ficha && moto.setup.ficha[campo.key]);
  return typeof dato === "string" || typeof dato === "number" ? String(dato) : "";
}
function mxFichaFormulario() {
  return MX_FICHA_GRUPOS.map(function(grupo) {
    return '<details class="setup-group"'+(grupo.propulsion?' data-propulsion="'+esc(grupo.propulsion)+'"':'')+'><summary>' + esc(grupo.titulo) + '</summary><div class="setup-fields">' + grupo.campos.map(function(c) {
      var id = c.id || "setup_" + c.key, control;
      if (c.opciones) {
        control = '<select id="' + id + '">' + (c.key === "disc" ? "" : '<option value="' + (c.defecto === "Sin especificar" ? "Sin especificar" : "") + '">Sin especificar</option>') + c.opciones.map(function(o) {
          var valor = Array.isArray(o) ? o[0] : o, texto = Array.isArray(o) ? o[1] : o;
          return '<option value="' + esc(valor) + '">' + esc(texto) + '</option>';
        }).join("") + '</select>';
      } else if (c.tipo === "textarea") control = '<textarea id="' + id + '" maxlength="' + c.max + '" rows="4"></textarea>';
      else control = (c.tipo === "porcentaje" ? '<input id="' + id + '_slider" type="range" min="0" max="100" step="1" oninput="document.getElementById(\'' + id + '\').value=this.value">' : '') + '<input id="' + id + '" type="' + (c.tipo === "porcentaje" || c.tipo === "numero" ? "number" : "text") + '"' +
        (c.tipo === "porcentaje" ? ' min="0" max="100" step="1" inputmode="numeric"' : c.tipo === "numero" ? ' min="1" step="1" inputmode="numeric"' : ' maxlength="' + (c.max || 120) + '"') +
        (c.tipo === "porcentaje" ? ' oninput="if(this.value!==\'\')document.getElementById(\'' + id + '_slider\').value=this.value"' : '') +
        (c.ejemplo ? ' placeholder="' + esc(c.ejemplo) + '"' : '') + '>';
      if (c.key === "grosorLean") control += '<input id="setup_grosorLean_mm" type="number" step="0.1" min="0" placeholder="mm manual" inputmode="decimal" aria-label="Grosor manual Lean Bars en milímetros">';
      return '<label class="setup-field' + (c.tipo === "textarea" ? ' setup-field-wide' : '') + '" for="' + id + '"><span>' + esc(c.label) + '</span>' + control + '</label>';
    }).join("") + '</div></details>';
  }).join("");
}
function mxFichaPintar(moto) {
  migrarReglajesLosi(moto);
  MX_FICHA_GRUPOS.forEach(function(grupo) { grupo.campos.forEach(function(c) {
    var el = document.getElementById(c.id || "setup_" + c.key), valor = mxFichaValor(moto, c);
    if (c.key === "disc" && !valor) valor = "MX";
    if (c.opciones) Array.prototype.slice.call(el.querySelectorAll("option[data-guardado]")).forEach(function(o){ o.remove(); });
    if (c.opciones && valor && !Array.prototype.some.call(el.options, function(o){ return o.value === valor; })) {
      var opcion = document.createElement("option"); opcion.value = valor; opcion.textContent = valor + " (guardado)"; opcion.setAttribute("data-guardado", ""); el.appendChild(opcion);
    }
    el.value = valor;
    if (c.key === "grosorLean") {
      var manual = document.getElementById("setup_grosorLean_mm"), coincidencia = /^(\d+(?:[.,]\d+)?)\s*mm$/i.exec(valor);
      if (manual) manual.value = coincidencia ? coincidencia[1].replace(",", ".") : "";
    }
    var slider = c.tipo === "porcentaje" && document.getElementById((c.id || "setup_" + c.key) + "_slider");
    if (slider) slider.value = valor || "0";
  }); });
}
function mxFichaLeer() {
  var datos = {}, error = null, mensajeError = "";
  MX_FICHA_GRUPOS.forEach(function(grupo) { grupo.campos.forEach(function(c) {
    if (c.key === "disc") return;
    var el = document.getElementById(c.id || "setup_" + c.key), valor = el.value.trim();
    if (c.key === "grosorLean") {
      var manual = document.getElementById("setup_grosorLean_mm"), mm = manual && manual.value.trim();
      if (mm) {
        var medida = Number(mm);
        if (!Number.isFinite(medida) || medida < 0 || !/^\d+(?:[.,]\d+)?$/.test(mm)) {
          error = manual; mensajeError = "Introduce un grosor en milímetros igual o mayor que cero.";
        } else valor = String(medida) + " mm";
      }
    }
    if (!error && c.tipo === "porcentaje" && ((el.validity && el.validity.badInput) || (valor && (!/^\d+$/.test(valor) || Number(valor) > 100)))) { error = el; mensajeError = "Introduce un porcentaje entero entre 0 y 100."; }
    if (!error && c.tipo === "numero" && ((el.validity && el.validity.badInput) || (valor && (!/^\d+$/.test(valor) || Number(valor) < 1)))) { error = el; mensajeError = "Introduce un peso entero positivo en gramos."; }
    datos[c.key] = valor;
  }); });
  if (error) {
    for (var grupoError = error.closest("details"); grupoError; grupoError = grupoError.parentElement && grupoError.parentElement.closest("details")) grupoError.open = true;
    error.focus(); alert(mensajeError); return null;
  }
  return datos;
}
function mxFichaPublica(setup, disc) {
  setup = migrarReglajesLosi({ setup:setup, disc:disc }).setup;
  var res = { version:2 }, ficha = {};
  if (typeof setup.resumenAnterior === "string") res.resumenAnterior = setup.resumenAnterior;
  MX_SETUP_ANTERIOR.forEach(function(c) { if (typeof setup[c[0]] === "string" && setup[c[0]]) res[c[0]] = setup[c[0]]; });
  mxFichaGrupos(disc).forEach(function(grupo) { grupo.campos.forEach(function(c) {
    if (c.key === "disc") return;
    var v = setup.ficha && setup.ficha[c.key];
    if ((typeof v === "string" || typeof v === "number") && String(v)) ficha[c.key] = String(v).slice(0, c.max || 120);
  }); });
  MX_FICHA_LEGACY.forEach(function(c){ var v = setup.ficha[c[0]]; if (typeof v === "string" && v) ficha[c[0]] = v; });
  res.ficha = ficha;
  return res;
}
function mxFichaBloques(moto, incluirSinEspecificar) {
  migrarReglajesLosi(moto);
  var grupos = mxFichaGrupos(moto.disc).filter(function(grupo){
    return !grupo.propulsion || grupo.propulsion === ((moto.setup && moto.setup.ficha && moto.setup.ficha.propulsion) || "ELECTRICO");
  }).map(function(grupo) {
    return { titulo:grupo.titulo, campos:grupo.campos.filter(function(c) {
      return incluirSinEspecificar || !/^estadoNeumatico(Del|Tras)$/.test(c.key) || (mxFichaValor(moto,c) && mxFichaValor(moto,c) !== "Sin especificar");
    }).map(function(c) {
      var valor = mxFichaValor(moto, c);
      if (c.opciones) c.opciones.forEach(function(o){ if (Array.isArray(o) && o[0] === valor) valor = o[1]; });
      return { key:c.key, label:c.label, valor:valor || "Sin especificar" };
    }) };
  });
  var st = moto && moto.setup || {}, anteriores = MX_SETUP_ANTERIOR.filter(function(c){ return typeof st[c[0]] === "string" && st[c[0]]; });
  if (anteriores.length) grupos.push({ titulo:"Reglajes anteriores", campos:anteriores.map(function(c){ return { label:c[1], valor:st[c[0]] }; }) });
  var previos = MX_FICHA_LEGACY.filter(function(c){ return typeof st.ficha[c[0]] === "string" && st.ficha[c[0]]; });
  if (previos.length) grupos.push({ titulo:"Campos anteriores conservados", campos:previos.map(function(c){ return { label:c[1], valor:st.ficha[c[0]] }; }) });
  if (st.resumenAnterior) grupos.push({ titulo:"Resumen anterior", campos:[{label:"Reglaje",valor:st.resumenAnterior}] });
  return grupos;
}
function mxFichaTexto(moto) {
  return mxFichaBloques(moto).map(function(grupo) {
    return "*" + grupo.titulo.toUpperCase() + "*\n" + grupo.campos.map(function(c){ return c.label + ": " + c.valor; }).join("\n");
  }).join("\n\n");
}
function mxFichaHtml(moto, completa) {
  if (!moto) return '<div class="setup-legacy">Sin ficha técnica detallada.</div>';
  var tipo=mxEtiquetaVehiculo(moto.disc);
  var aviso=tipo==="coche"?"Valores iniciales orientativos: verifica los reglajes del coche.":"Valores iniciales orientativos: verifica los reglajes de la moto y el ESC.";
  return '<p class="setup-notice">'+aviso+' La app no los mide ni programa.</p>' + mxFichaBloques(moto, completa).map(function(grupo) {
    return '<section class="setup-view-group"><b>' + esc(grupo.titulo) + '</b>' + grupo.campos.map(function(c) {
      return '<div><span>' + esc(c.label) + '</span><strong>' + esc(c.valor) + '</strong></div>';
    }).join("") + '</section>';
  }).join("");
}
var mxColaMinLap = Promise.resolve();
function mxMinLapValido(valor) {
  return /^\d+$/.test(String(valor)) && Number(valor) >= 1 && Number(valor) <= 300;
}
function mxMinLapLocal(circuito) {
  try {
    var valor = localStorage.getItem("mxp_minlap_" + circuito);
    return mxMinLapValido(valor) ? Number(valor) : 5;
  } catch (e) {
    console.error("No se pudo leer el anti-rebote local:", e);
    return 5;
  }
}
function mxGuardarMinLap(circuito, base, valor, salaAmistosa) {
  if (!mxMinLapValido(valor)) return Promise.reject(new Error("Introduce un número entero entre 1 y 300 segundos."));
  var numero = Number(valor);
  try { localStorage.setItem("mxp_minlap_" + circuito, String(numero)); }
  catch (e) { return Promise.reject(new Error("No se pudo guardar el anti-rebote en este dispositivo: " + e.message)); }
  function escribir(url, metodo, datos) {
    return fetch(url, { method: metodo, body: JSON.stringify(datos) }).then(function(r) {
      if (!r.ok) throw new Error("Firebase HTTP " + r.status);
    });
  }
  function ejecutar() {
    var config = salaAmistosa ? { minLapConfiguradoSec: numero } : { minLapConfiguradoSec: numero, minLapSec: numero };
    return escribir(base + "/sala.json", "PATCH", config).then(function() {
      if (salaAmistosa) return escribir(salaAmistosa + "/sala/minLapSec.json", "PUT", numero);
    });
  }
  mxColaMinLap = mxColaMinLap.then(ejecutar, ejecutar);
  return mxColaMinLap;
}
function b64Enc(s) {
  try { return btoa(unescape(encodeURIComponent(String(s || "")))); } catch (e) { return btoa(String(s || "")); }
}
function b64Dec(s) {
  try { return decodeURIComponent(escape(atob(String(s || "")))); } catch (e) { try { return atob(String(s || "")); } catch (e2) { return ""; } }
}
function fbJson(url, opt) {
  return fetch(url, opt).then(function(r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  });
}
var mxFirebaseCache = (function() {
  var entradas = {}, ttl = 240000;
  function leer(url, forzar) {
    var anterior=entradas[url], ahora=Date.now();
    if(!forzar && anterior && (anterior.pendiente || ahora-anterior.ts<ttl))return anterior.promesa;
    var entrada={ts:ahora,pendiente:true};
    entrada.promesa=fbJson(url,{cache:"no-store"}).then(function(valor){
      entrada.ts=Date.now();entrada.pendiente=false;return valor;
    },function(err){if(entradas[url]===entrada)delete entradas[url];throw err;});
    entradas[url]=entrada;return entrada.promesa;
  }
  function invalidar(url){delete entradas[url];}
  return {leer:leer,invalidar:invalidar};
})();
function mxFotoFirebase(origen, ancho, alto) {
  if (!(ancho>0 && alto>0)) throw new Error("La imagen no tiene dimensiones válidas.");
  var escala=Math.min(1,400/Math.max(ancho,alto)), cv=document.createElement("canvas");
  for (;;) {
    cv.width=Math.max(1,Math.round(ancho*escala));cv.height=Math.max(1,Math.round(alto*escala));
    var ctx=cv.getContext("2d");if(!ctx)throw new Error("El navegador no permite comprimir la imagen.");
    ctx.fillStyle="#fff";ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(origen,0,0,cv.width,cv.height);
    var imagen=cv.toDataURL("image/jpeg",0.65);
    if(!/^data:image\/jpeg;base64,/i.test(imagen))throw new Error("El navegador no pudo comprimir la foto en JPEG.");
    if(imagen.length<35*1024)return imagen;
    if(cv.width===1 && cv.height===1)throw new Error("No se pudo reducir la foto a menos de 35 KB.");
    escala*=Math.min(0.9,Math.sqrt((35*1024-1)/imagen.length)*0.95);
  }
}
function mxRegistrarVisita(rol, nombre, circuito) {
  var ts=ahoraSrv(), id="v_"+ts+"_"+Math.random().toString(36).slice(2,12);
  var visita={ts:ts,fecha:new Date(ts).toLocaleString("es-ES"),rol:rol,tipo:String(rol).toLowerCase(),
    circ:circuito || "",nom:String(nombre || "Visitante").slice(0,40)};
  return fetch(FB_ROOT+"/visitas/"+id+".json",{
    method:"PUT",keepalive:true,body:JSON.stringify(visita)
  }).then(function(res){
    if (!res.ok) throw new Error("Firebase HTTP "+res.status);
  });
}
function mxFetchFirebaseDireccion(url, opciones) {
  if (typeof mxDirectorFirebaseFetch === "function") return mxDirectorFirebaseFetch(url, opciones);
  return fetch(url, opciones);
}
function mxTransaccionFirebase(url, modificar, intento, signal) {
  intento = intento || 0;
  if (intento >= 15) return Promise.reject(new Error("Demasiados cambios simultáneos; inténtalo de nuevo"));
  return mxFetchFirebaseDireccion(url, { headers:{ "X-Firebase-ETag":"true" }, cache:"no-store", signal:signal }).then(function(r) {
    if (!r.ok) throw new Error("Lectura Firebase: HTTP " + r.status);
    var etag = r.headers.get("ETag");
    if (!etag) throw new Error("Firebase no devolvió ETag");
    return r.json().then(function(actual) {
      var nuevo = modificar(actual);
      if (nuevo === undefined) return false;
      return mxFetchFirebaseDireccion(url, { method:"PUT", headers:{ "if-match":etag }, body:JSON.stringify(nuevo), signal:signal }).then(function(escritura) {
        if (escritura.status === 412) return mxTransaccionFirebase(url, modificar, intento + 1, signal);
        if (!escritura.ok) throw new Error("Escritura Firebase: HTTP " + escritura.status);
        return true;
      });
    });
  });
}
function mxInscribirPiloto(base, id, nombre, dorsal) {
  id = String(id || "").trim();
  nombre = String(nombre || "").trim().slice(0, 40);
  dorsal = String(dorsal || "").trim() || "1";
  if (!id || /[.#$\[\]\/]/.test(id) || !nombre) return Promise.reject(new Error("Configura un nombre y una cuenta de piloto válidos."));
  var url = base + "/pilotos/" + encodeURIComponent(id) + ".json";
  var controller = typeof AbortController !== "undefined" ? new AbortController() : null, agotado = false, timer, rechazarEspera;
  var espera = new Promise(function(resolve, reject) { rechazarEspera = reject; });
  function fijarPlazo(etapa) {
    clearTimeout(timer);
    timer = setTimeout(function() {
      agotado = true;
      rechazarEspera(new Error("Sin respuesta de Firebase al inscribir al piloto (" + etapa + "). Comprueba la conexión y vuelve a intentarlo."));
      if (controller) controller.abort();
    }, 20000);
  }
  function intentar(n) {
    if (agotado) throw new Error("Sin respuesta de Firebase al inscribir al piloto. Comprueba la conexión y vuelve a intentarlo.");
    if (n >= 15) throw new Error("No se pudo inscribir al piloto por cambios simultáneos.");
    fijarPlazo("lectura");
    return mxFetchFirebaseDireccion(url, { headers:{ "X-Firebase-ETag":"true" }, cache:"no-store", signal:controller ? controller.signal : undefined }).then(function(r) {
      if (!r.ok) throw new Error("Lectura del piloto: HTTP " + r.status);
      var etag = r.headers.get("ETag");
      if (!etag) throw new Error("Firebase no devolvió ETag para la inscripción.");
      return r.json().then(function(ex) {
        if (agotado) throw new Error("La inscripción ha agotado el tiempo de espera.");
        var valor = Object.assign({ vueltas:0, ultimaMs:0, mejorMs:0, tsUltimoPaso:0, sensorOk:false, eliminado:false }, ex || {},
          { nombre:nombre, dorsal:dorsal, enPista:true, tsActivo:ahoraSrv() });
        fijarPlazo("escritura");
        return mxFetchFirebaseDireccion(url, { method:"PUT", headers:{ "if-match":etag }, body:JSON.stringify(valor), signal:controller ? controller.signal : undefined }).then(function(res) {
          if (res.status === 412) return intentar(n + 1);
          if (!res.ok) throw new Error("Inscripción del piloto: HTTP " + res.status);
          return valor;
        });
      });
    });
  }
  return Promise.race([intentar(0), espera]).finally(function(){ clearTimeout(timer); });
}
function mxFetchConTimeout(url, opciones, tiempoMs) {
  var opts = Object.assign({}, opciones || {});
  if (typeof AbortController === "undefined") return fetch(url, opts);
  var timeout = Math.max(1000, Number(tiempoMs) || 8000);
  var controller = new AbortController(), agotado = false;
  var timer = setTimeout(function() {
    agotado = true;
    controller.abort();
  }, timeout);
  opts.signal = controller.signal;
  return fetch(url, opts).catch(function(err) {
    if (agotado) {
      var timeoutError = new Error("Sin respuesta tras " + Math.ceil(timeout / 1000) + " s");
      timeoutError.name = "TimeoutError";
      throw timeoutError;
    }
    throw err;
  }).finally(function() {
    clearTimeout(timer);
  });
}
function mxFetchPublicoConTimeout(url, opciones, tiempoMs) {
  var opts = Object.assign({}, opciones || {});
  var fetchNativo = typeof mxFetchNativo === "function" ? mxFetchNativo : fetch;
  if (typeof AbortController === "undefined") return fetchNativo(url, opts);
  var timeout = Math.max(1000, Number(tiempoMs) || 8000);
  var controller = new AbortController(), agotado = false;
  var timer = setTimeout(function() {
    agotado = true;
    controller.abort();
  }, timeout);
  opts.signal = controller.signal;
  return fetchNativo(url, opts).catch(function(err) {
    if (agotado) {
      var timeoutError = new Error("Sin respuesta tras " + Math.ceil(timeout / 1000) + " s");
      timeoutError.name = "TimeoutError";
      throw timeoutError;
    }
    throw err;
  }).finally(function() {
    clearTimeout(timer);
  });
}
function mxRegistrarAntenas(registro, antenas) {
  antenas = antenas || {};
  Object.keys(registro).forEach(function(id) { if (!antenas[id]) delete registro[id]; });
  Object.keys(antenas).forEach(function(id) {
    var a = antenas[id], ts = Number(a && a.ts || 0), frame = Number(a && a.frameTs || 0);
    if (!ts) return;
    var anterior = registro[id];
    if (!anterior) {
      registro[id] = { ts: ts, frame: frame, recibido: Date.now(), frameRecibido: 0 };
    } else if (ts !== anterior.ts) {
      var avanza = ts > anterior.ts && frame > anterior.frame;
      if (ts < anterior.ts || frame < anterior.frame) anterior.frameRecibido = 0;
      anterior.ts = ts; anterior.recibido = Date.now();
      if (frame !== anterior.frame) {
        anterior.frame = frame;
        if (avanza) anterior.frameRecibido = anterior.recibido;
        else anterior.frameRecibido = 0;
      }
    } else if (frame !== anterior.frame) {
      anterior.frame = frame;
      anterior.recibido = Date.now();
      anterior.frameRecibido = frame > 0 ? anterior.recibido : 0;
    }
  });
}
function mxAntenaReciente(registro, id) {
  var r = registro[id];
  return !!(r && Date.now() - r.recibido >= 0 && Date.now() - r.recibido < 15000);
}
function mxAntenaVideoEnVivo(registro, id, a) {
  var r = registro[id], ts = Number(a && a.ts || 0), frame = Number(a && a.frameTs || 0);
  var edadOrigen = ts - frame, edadRecibida = r ? Date.now() - r.frameRecibido : -1;
  return !!(a && a.camOk === true && Number(a.videoWidth || 0) > 0 && frame > 0 &&
    mxAntenaReciente(registro, id) && r.frameRecibido && r.frame === frame &&
    edadOrigen >= -2000 && edadOrigen < 4000 && edadRecibida >= 0 && edadRecibida < 6000);
}
function mxTieneFirmaParaModo(g, modo, nColores) {
  g = g || {};
  var necesarios = Math.max(1, Math.min(3, Number(nColores) || 1));
  var garaje = Array.isArray(g.colores) && g.colores.length >= necesarios;
  function tiene(campo) {
    var firmas = g[campo] || {};
    return Object.keys(firmas).some(function(id) {
      return Array.isArray(firmas[id]) && firmas[id].some(function(f) { return f && Array.isArray(f.colores) && f.colores.length >= necesarios; });
    });
  }
  if (modo === "GAR" || modo === "CAR") return garaje;
  if (modo === "WARMUP") return tiene("firmasWarmup");
  return garaje || tiene("firmasWarmup") || tiene("firmasVivo");
}
function formatearMinutosSegundos(ms) {
  var valor=Number(ms);
  if (!Number.isFinite(valor)) return "—";
  var n=Math.max(0,Math.round(valor)), min=Math.floor(n/60000), seg=Math.floor(n/1000)%60;
  return String(min).padStart(2,"0")+":"+String(seg).padStart(2,"0")+"."+String(n%1000).padStart(3,"0");
}
function formatearDiferenciaMS(diffMs) {
  var valor=Number(diffMs);
  if (!Number.isFinite(valor)) return "—";
  return (valor<0?"-":"+")+formatearMinutosSegundos(Math.abs(valor));
}
function fmt(ms) {
  if (!ms || ms <= 0) return "--";
  return formatearMinutosSegundos(ms);
}
function fmtCrono(seg) {
  return formatearMinutosSegundos(Math.max(0, (Number(seg) || 0) * 1000));
}
function fmtCuentaRegresivaManga(ms) {
  return formatearMinutosSegundos(Math.max(0, Number(ms) || 0));
}
function fmtVoz(ms) {
  if (!ms || ms <= 0) return "";
  var n=Math.round(ms), m=Math.floor(n/60000), s=Math.floor(n/1000)%60, milesimas=n%1000;
  return m + (m === 1 ? " minuto, " : " minutos, ") + s + " segundos y " + milesimas + " milésimas";
}

function hashTxt(txt) {
  var s = "MXPRO_2026_SALT_" + String(txt || "");
  if (window.crypto && crypto.subtle && window.TextEncoder) {
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)).then(function(buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function(b) {
        return ("00" + b.toString(16)).slice(-2);
      }).join("");
    });
  }
  var h = 2166136261;
  for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
  return Promise.resolve("fb_" + h.toString(16));
}

function rgbLab(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  r = r > 0.04045 ? Math.pow((r + 0.055) / 1.055, 2.4) : r / 12.92;
  g = g > 0.04045 ? Math.pow((g + 0.055) / 1.055, 2.4) : g / 12.92;
  b = b > 0.04045 ? Math.pow((b + 0.055) / 1.055, 2.4) : b / 12.92;
  var x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, y = (r * 0.2126 + g * 0.7152 + b * 0.0722), z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  x = x > 0.008856 ? Math.cbrt(x) : 7.787 * x + 16 / 116;
  y = y > 0.008856 ? Math.cbrt(y) : 7.787 * y + 16 / 116;
  z = z > 0.008856 ? Math.cbrt(z) : 7.787 * z + 16 / 116;
  return { L: 116 * y - 16, a: 500 * (x - y), b: 200 * (y - z) };
}
function parseRgb(c) {
  if (typeof c.r === "number") return { r: c.r, g: c.g, b: c.b };
  var m = String(c.hex || "").match(/\d+/g);
  return (m && m.length >= 3) ? { r: +m[0], g: +m[1], b: +m[2] } : { r: 0, g: 0, b: 0 };
}

function mxPixelEnMovimiento(datos, fondo, indice, umbral) {
  return !!fondo && (Math.abs(datos[indice] - fondo[indice]) +
    Math.abs(datos[indice + 1] - fondo[indice + 1]) +
    Math.abs(datos[indice + 2] - fondo[indice + 2])) >= umbral;
}

function mxAnalizarColorVivo(r, g, b) {
  var rn = r / 255, gn = g / 255, bn = b / 255;
  var mx = Math.max(rn, gn, bn), mn = Math.min(rn, gn, bn), d = mx - mn, h = 0;
  if (d > 0) {
    if (mx === rn) h = ((gn - bn) / d) % 6;
    else if (mx === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  var s = mx ? d / mx : 0, v = mx, l = (mx + mn) / 2;
  if (s < 0.38 || v < 0.32 || l < 0.26) return null;
  if (h < 15 || h >= 345) return s >= 0.50 && v >= 0.40 && l >= 0.32 ? {nombre:"ROJO",h:h,s:s,v:v} : null;
  if (h < 42) return s >= 0.48 && v >= 0.42 && l >= 0.32 ? {nombre:"NARANJA",h:h,s:s,v:v} : null;
  if (h < 75) return v >= 0.38 && l >= 0.30 ? {nombre:"AMARILLO",h:h,s:s,v:v} : null;
  if (h < 165) return {nombre:"VERDE",h:h,s:s,v:v};
  if (h < 195) return {nombre:"CIAN",h:h,s:s,v:v};
  if (h < 255) return {nombre:"AZUL",h:h,s:s,v:v};
  if (h < 345) return {nombre:"MORADO",h:h,s:s,v:v};
  return null;
}

var _mxWakeLock = null, _mxWakeLockPendiente = false;
function activarWakeLock() {
  if (!("wakeLock" in navigator) || _mxWakeLockPendiente || (_mxWakeLock && !_mxWakeLock.released) || document.visibilityState !== "visible") return;
  _mxWakeLockPendiente = true;
  try {
    Promise.resolve(navigator.wakeLock.request("screen")).then(function(lock) {
      _mxWakeLock = lock;
      lock.addEventListener("release", function() { if (_mxWakeLock === lock) _mxWakeLock = null; });
    }).catch(function(err) {
      console.warn("No se pudo mantener la pantalla encendida:", err);
    }).finally(function() { _mxWakeLockPendiente = false; });
  } catch (err) {
    _mxWakeLockPendiente = false;
    console.warn("No se pudo mantener la pantalla encendida:", err);
  }
}
document.addEventListener("visibilitychange", function(){
  if (document.visibilityState === "visible") activarWakeLock();
});

var _mxAudioCtx = null, _mxSpeechWatchdog = null;
var _mxSpeechQueue = [], _mxSpeechActive = null, _mxSpeechGeneration = 0, _mxSpeechTimer = null, _mxUltimaVozVuelta = 0, _mxUltimaVozFin = 0;
var _mxSpeechBloqueoHasta = 0, _mxCapturasVoz = [], _mxSpeechAvisos = [];
var _mxPocketTimer = null, _mxPocketStart = 0, _mxPocketPointerId = null, _mxPocketKey = "";
function mxRegistrarCapturaVoz(rec, alInterrumpir) {
  var captura = {rec:rec, alInterrumpir:alInterrumpir, espera:null}, anterior = rec.onend;
  _mxCapturasVoz.push(captura);
  function quitar() {
    var indice = _mxCapturasVoz.indexOf(captura);
    if (indice >= 0) _mxCapturasVoz.splice(indice,1);
  }
  rec.onend = function(ev) {
    quitar();
    try { if (anterior) anterior.call(rec,ev); }
    finally { if (captura.liberar) captura.liberar(); }
  };
  return quitar;
}
function mxInterrumpirCapturasVoz() {
  var esperas = _mxCapturasVoz.slice().map(function(captura) {
    if (captura.espera) return captura.espera;
    captura.espera = new Promise(function(resolve,reject) {
      var fin=false, timer=setTimeout(function(){
        if(fin)return;fin=true;reject(new Error("Una captura de voz no ha liberado el micrófono."));
      },3000);
      captura.liberar=function(){if(fin)return;fin=true;clearTimeout(timer);resolve();};
      try {
        if(captura.alInterrumpir)captura.alInterrumpir();
        captura.rec.abort();
      } catch(err) { if(!fin){fin=true;clearTimeout(timer);reject(err);} }
    });
    return captura.espera;
  });
  return esperas.length ? Promise.all(esperas) : null;
}
function mxCortarLocucion() {
  _mxSpeechBloqueoHasta = Date.now() + 120;
  _mxUltimaVozFin = Date.now();
  speechSynthesis.cancel();
}
function mxLimpiarAvisosVoz() {
  _mxSpeechAvisos.splice(0).forEach(function(aviso) {
    clearTimeout(aviso.timer);
    if (aviso.estado.textContent === aviso.texto) aviso.estado.textContent = "";
    if (aviso.diagnostico && aviso.estado.classList) aviso.estado.classList.remove("mx-voz-diagnostico");
  });
}
function mxAvisarErrorVoz(mensaje, destino, duracion) {
  if (typeof document === "undefined" || !document.getElementById) return;
  var estado = destino || document.getElementById("estadoMicroRadioP") || document.getElementById("estadoVozIngenieroP");
  if (!estado) return;
  _mxSpeechAvisos.slice().forEach(function(anterior) {
    if (anterior.estado !== estado) return;
    clearTimeout(anterior.timer);
    if (anterior.diagnostico && estado.classList) estado.classList.remove("mx-voz-diagnostico");
    _mxSpeechAvisos.splice(_mxSpeechAvisos.indexOf(anterior), 1);
  });
  var aviso = {estado:estado, texto:mensaje || "El navegador no pudo reproducir la voz. Prueba otra voz del sistema.",
    diagnostico:Number.isFinite(duracion) && duracion > 10000};
  if (aviso.diagnostico && estado.classList) estado.classList.add("mx-voz-diagnostico");
  estado.textContent = aviso.texto;
  aviso.timer = setTimeout(function() {
    var indice = _mxSpeechAvisos.indexOf(aviso);
    if (indice >= 0) _mxSpeechAvisos.splice(indice, 1);
    if (estado.textContent === aviso.texto) estado.textContent = "";
    if (aviso.diagnostico && estado.classList) estado.classList.remove("mx-voz-diagnostico");
  }, aviso.diagnostico ? duracion : 10000);
  _mxSpeechAvisos.push(aviso);
}
function mxMensajeErrorVoz(error) {
  var codigo = error && error.error;
  if (typeof codigo === "string" && /^[a-z-]{1,40}$/.test(codigo))
    return "No se pudo reproducir la voz (error del navegador: " + codigo + ").";
  if (error && typeof error.message === "string" && error.message)
    return "No se pudo reproducir la voz: " + error.message;
  return "El navegador no pudo reproducir la voz. Prueba otra voz del sistema.";
}
function mxAbrirBolsillo(onOpen) {
  if (typeof onOpen === "function") onOpen();
  var modal = document.getElementById("bolsillo");
  if (modal) modal.style.display = "flex";
  try { if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function(){}); } catch (e) {}
}
function mxIniciarUnlockBolsillo(ev) {
  if (_mxPocketTimer) return;
  if (ev && ev.pointerId !== undefined) {
    _mxPocketPointerId = ev.pointerId;
    try { if (ev.currentTarget.setPointerCapture) ev.currentTarget.setPointerCapture(ev.pointerId); } catch (e) {}
  } else _mxPocketKey = ev && ev.key ? ev.key : "";
  if (ev && ev.preventDefault) ev.preventDefault();
  _mxPocketStart = Date.now();
  _mxPocketTimer = setInterval(function() {
    var pct = Math.min(100, Math.round(((Date.now() - _mxPocketStart) / 2000) * 100));
    var bar = document.getElementById("barUnlockBol");
    if (bar) bar.style.width = pct + "%";
    if (pct >= 100) {
      clearInterval(_mxPocketTimer); _mxPocketTimer = null; _mxPocketPointerId = null; _mxPocketKey = "";
      var modal = document.getElementById("bolsillo");
      if (modal) modal.style.display = "none";
      try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function(){}); } catch (e) {}
    }
  }, 40);
}
function mxCancelarUnlockBolsillo(ev) {
  if (ev && ev.pointerId !== undefined && _mxPocketPointerId !== null && ev.pointerId !== _mxPocketPointerId) return;
  if (ev && ev.type === "keyup" && _mxPocketKey && ev.key !== _mxPocketKey) return;
  if (ev && ev.type === "keyup" && _mxPocketPointerId !== null) return;
  if (_mxPocketTimer) { clearInterval(_mxPocketTimer); _mxPocketTimer = null; }
  _mxPocketPointerId = null; _mxPocketKey = "";
  var bar = document.getElementById("barUnlockBol");
  if (bar) bar.style.width = "0%";
}
function desbloquearAudioCore() {
  try {
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!_mxAudioCtx && AudioCtx) _mxAudioCtx = new AudioCtx();
    if (_mxAudioCtx && _mxAudioCtx.state === "suspended") {
      var reanudacion = _mxAudioCtx.resume();
      if (reanudacion && reanudacion.catch) reanudacion.catch(function(err){ console.warn("No se pudo activar el audio:", err); });
    }
  } catch (e) { console.warn("No se pudo activar el audio:", e); }
  if (!("speechSynthesis" in window)) return;
  try {
    if (speechSynthesis.paused && speechSynthesis.resume) speechSynthesis.resume();
  } catch (e) { console.warn("No se pudo activar la voz:", e); }
}
if (typeof document !== "undefined" && document.addEventListener) {
  ["pointerdown", "touchstart", "click"].forEach(function(tipo) {
    document.addEventListener(tipo, desbloquearAudioCore, {once:true, capture:true, passive:true});
  });
}
function mxBeep(freq, ms) {
  try {
    desbloquearAudioCore();
    if (!_mxAudioCtx) return;
    var o = _mxAudioCtx.createOscillator(), g = _mxAudioCtx.createGain();
    o.frequency.value = freq || 840; g.gain.value = 0.22; o.connect(g); g.connect(_mxAudioCtx.destination);
    o.start(); setTimeout(function(){ o.stop(); }, ms || 140);
  } catch (e) {}
}
function mxProgramarAudioPista(id, ts, beep, texto) {
  if (!id || !Number.isFinite(Number(ts))) return false;
  var clave=String(id), ahora=Date.now(), retraso=Number(ts)-ahoraSrv();
  if (retraso < -350 || retraso > 600000) return false;
  if (ahora-_mxAudioPistaUltimaPoda>60000) {
    Object.keys(_mxAudioPistaProgramado).forEach(function(k) {
      if (ahora-_mxAudioPistaProgramado[k].creado>600000) delete _mxAudioPistaProgramado[k];
    });
    _mxAudioPistaUltimaPoda=ahora;
  }
  if (_mxAudioPistaProgramado[clave]) return false;
  var item={creado:ahora,temporizador:0};
  _mxAudioPistaProgramado[clave]=item;
  function reproducir() {
    var restante=Number(ts)-ahoraSrv();
    if (restante>25) {
      item.temporizador=setTimeout(reproducir,Math.min(250,restante));
      return;
    }
    item.temporizador=0;
    if (restante < -350 || (document.visibilityState && document.visibilityState==="hidden")) return;
    if (beep) mxBeep(900,140);
    if (texto) hablarEnCola(texto,2,{inmediato:true,rate:1,pitch:1,sincronizado:true});
  }
  item.temporizador=setTimeout(reproducir,Math.max(0,retraso));
  return true;
}
function mxProgramarAudioPlan(plan, vozActiva) {
  var clavesActuales={};
  if (Array.isArray(plan)) plan.forEach(function(item) {
    if (!item || !item.id) return;
    var clave=String(item.id);
    clavesActuales[clave]=true;
    mxProgramarAudioPista(clave,item.ts,!!item.beep,vozActiva===false?"":item.texto || "");
  });
  Object.keys(_mxAudioPlanClaves).forEach(function(clave) {
    if (clavesActuales[clave]) return;
    var pendiente=_mxAudioPistaProgramado[clave];
    if (pendiente && pendiente.temporizador) clearTimeout(pendiente.temporizador);
    delete _mxAudioPistaProgramado[clave];
  });
  _mxAudioPlanClaves=clavesActuales;
}
function mxHablar(t, activo, lang) {
  if (activo === false || !t || !("speechSynthesis" in window)) return;
  hablarEnCola(t, 1, {lang:lang});
}
var _mxSpeechDedupe = {};
function hablarEnCola(texto, prioridad, opciones) {
  if (!texto || !("speechSynthesis" in window)) return false;
  opciones = opciones || {};
  var claveVoz = String(texto).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w\s]/g, " ").replace(/\s+/g, " ").trim();
  var ahoraVoz = Date.now();
  Object.keys(_mxSpeechDedupe).forEach(function(k){ if (ahoraVoz - _mxSpeechDedupe[k] > 4000) delete _mxSpeechDedupe[k]; });
  if (!opciones.repetible && !opciones.inmediato && claveVoz && _mxSpeechDedupe[claveVoz] && ahoraVoz - _mxSpeechDedupe[claveVoz] < 2500) return false;
  if (claveVoz && ((_mxSpeechActive && _mxSpeechActive.claveVoz === claveVoz) || _mxSpeechQueue.some(function(x){return x.claveVoz===claveVoz;}))) return false;
  var item = {texto:String(texto), claveVoz:claveVoz, prioridad:prioridad === 3 ? 3 : prioridad === 2 ? 2 : 1,
    lang:opciones.lang || "es-ES", valido:opciones.valido, natural:!!opciones.natural,
    pitch:Number.isFinite(opciones.pitch)?opciones.pitch:null, rate:Number.isFinite(opciones.rate)?opciones.rate:null,
    voice:opciones.voice || null, vozIndicada:Object.prototype.hasOwnProperty.call(opciones,"voice"), onerror:opciones.onerror,
    inmediato:!!opciones.inmediato, esperarMicro:!!opciones.esperarMicro, vozIngeniero:!!opciones.vozIngeniero || prioridad === 3,
    sincronizado:!!opciones.sincronizado,
    onfinish:opciones.onfinish,
    trato:opciones.trato || (window.mxRespuestaDirectaRadioP ? "siempre" : "auto"),
    listoDesde:Date.now() + (prioridad === 3 && !opciones.inmediato ? 5000 : 0)};
  if (_mxSpeechTimer && (!_mxSpeechActive || item.prioridad < _mxSpeechActive.prioridad)) { clearTimeout(_mxSpeechTimer); _mxSpeechTimer = null; }
  if (_mxSpeechActive && item.prioridad < _mxSpeechActive.prioridad) {
    var interrumpido = _mxSpeechActive;
    _mxSpeechGeneration++; _mxSpeechActive = null;
    if (_mxSpeechWatchdog) { clearTimeout(_mxSpeechWatchdog); _mxSpeechWatchdog = null; }
    if (interrumpido.emitido) mxCortarLocucion();
    interrumpido.emitido = false;
    interrumpido.utterance = null;
    if (interrumpido.prioridad === 2) _mxSpeechQueue.unshift(interrumpido);
    else mxNotificarFinVoz(interrumpido);
  }
  var pos = _mxSpeechQueue.findIndex(function(x){
    return x.prioridad > item.prioridad || (x.prioridad === item.prioridad && item.inmediato && !x.inmediato);
  });
  if (pos < 0) _mxSpeechQueue.push(item); else _mxSpeechQueue.splice(pos, 0, item);
  reproducirSiguienteMx();
  return true;
}
function mxNotificarFinVoz(item) {
  if (!item || !item.onfinish) return;
  var fn=item.onfinish; item.onfinish=null;
  try { fn(); } catch(err) { console.error("No se pudo completar la locución:",err); }
}
function mxCancelarIngeniero() {
  _mxSpeechQueue = _mxSpeechQueue.filter(function(item){if(item.prioridad===3){mxNotificarFinVoz(item);return false;}return true;});
  var cancelado = false;
  if (_mxSpeechActive && _mxSpeechActive.prioridad === 3) {
    cancelado = true;
    if (_mxSpeechWatchdog) { clearTimeout(_mxSpeechWatchdog); _mxSpeechWatchdog = null; }
    var canceladoItem = _mxSpeechActive, emitido = _mxSpeechActive.emitido;
    _mxSpeechActive.utterance = null;
    _mxSpeechGeneration++; _mxSpeechActive = null; if (emitido) mxCortarLocucion();
    mxNotificarFinVoz(canceladoItem);
  }
  if (_mxSpeechTimer && (cancelado || !_mxSpeechActive)) { clearTimeout(_mxSpeechTimer); _mxSpeechTimer = null; }
  reproducirSiguienteMx();
  if (!_mxSpeechActive && typeof window.mxRadioPausarVoz === "function") window.mxRadioPausarVoz(false);
}
function mxCancelarVoz() {
  _mxSpeechQueue.forEach(mxNotificarFinVoz);
  mxNotificarFinVoz(_mxSpeechActive);
  var habiaVoz = !!(_mxSpeechActive && _mxSpeechActive.emitido);
  if (_mxSpeechActive) _mxSpeechActive.utterance = null;
  _mxSpeechQueue.length = 0; _mxSpeechGeneration++; _mxSpeechActive = null;
  if (_mxSpeechTimer) { clearTimeout(_mxSpeechTimer); _mxSpeechTimer = null; }
  if (_mxSpeechWatchdog) { clearTimeout(_mxSpeechWatchdog); _mxSpeechWatchdog = null; }
  if (habiaVoz && "speechSynthesis" in window) mxCortarLocucion();
  if (typeof window.mxRadioPausarVoz === "function") window.mxRadioPausarVoz(false);
}
function mxDespertarBluetooth() {
  if (!_mxAudioCtx || _mxAudioCtx.state !== "running") return;
  try {
    var o = _mxAudioCtx.createOscillator(), g = _mxAudioCtx.createGain(), ahora = _mxAudioCtx.currentTime;
    o.frequency.value = 1000; g.gain.value = 0.00001;
    o.connect(g); g.connect(_mxAudioCtx.destination);
    o.onended = function(){ o.disconnect(); g.disconnect(); };
    o.start(ahora); o.stop(ahora + 0.15);
  } catch (e) { console.warn("No se pudo despertar el audio Bluetooth:", e); }
}
function reproducirSiguienteMx() {
  if (_mxSpeechActive || !_mxSpeechQueue.length || !("speechSynthesis" in window)) return;
  var item = _mxSpeechQueue[0], espera = Math.max(0, _mxSpeechBloqueoHasta - Date.now(),
    item.prioridad === 3 && !item.inmediato ? Math.max(item.listoDesde, _mxUltimaVozVuelta + 5000, _mxUltimaVozFin + 5000) - Date.now() : 0);
  if (espera > 0) {
    _mxSpeechTimer = setTimeout(function(){ _mxSpeechTimer = null; reproducirSiguienteMx(); }, espera);
    return;
  }
  _mxSpeechQueue.shift();
  if (item.valido && !item.valido()) { mxNotificarFinVoz(item); reproducirSiguienteMx(); return; }
  var terminado = false, generacion = _mxSpeechGeneration;
  _mxSpeechActive = item;
  var finalizar = function() {
    if (terminado || generacion !== _mxSpeechGeneration) return;
    terminado = true; _mxSpeechActive = null;
    item.utterance = null;
    if (_mxSpeechWatchdog) { clearTimeout(_mxSpeechWatchdog); _mxSpeechWatchdog = null; }
    _mxUltimaVozFin = Date.now();
    if (item.prioridad === 2) _mxUltimaVozVuelta = Date.now();
    mxNotificarFinVoz(item);
    reproducirSiguienteMx();
    if (!_mxSpeechActive && typeof window.mxRadioPausarVoz === "function") window.mxRadioPausarVoz(false);
  };
  var textoVoz=!item.sincronizado && typeof window.mxPrepararVozPiloto === "function" ? window.mxPrepararVozPiloto(item.texto,item.trato) : item.texto;
  var frases=item.natural ? (textoVoz.match(/[^.!?;]+(?:[.!?;]+|$)/g) || [textoVoz]).map(function(t){return t.trim();}).filter(Boolean) : [textoVoz];
  var indiceFrase=0, reintentoVoz=false, vozRespaldoActiva=false, erroresVoz=[];
  function diagnosticoIntentoVoz(error, u, empezo) {
    var codigo = error && typeof error.error === "string" ? error.error : "sin-codigo";
    var causas = {
      "audio-busy":"salida de audio ocupada",
      "audio-hardware":"fallo de dispositivo de audio",
      "canceled":"locución cancelada",
      "interrupted":"locución interrumpida",
      "language-unavailable":"idioma no disponible",
      "network":"fallo de red al sintetizar",
      "not-allowed":"reproducción no permitida",
      "synthesis-failed":"falló el motor de voz; la API no informa el motivo interno",
      "text-too-long":"texto demasiado largo",
      "voice-unavailable":"voz seleccionada no disponible"
    };
    var voz = u.voice;
    var vozNombre = voz ? String(voz.name || "sin nombre").slice(0, 40) : "predeterminada";
    var vozIdioma = voz ? String(voz.lang || "?").slice(0, 20) : "n/a";
    var servicioLocal = voz && typeof voz.localService === "boolean" ? (voz.localService ? "sí" : "no") : "?";
    var sintesis = typeof speechSynthesis === "undefined" ? null : speechSynthesis;
    function estadoBooleano(valor) { return typeof valor === "boolean" ? (valor ? "sí" : "no") : "?"; }
    var visibilidad = typeof document !== "undefined" && document.visibilityState ? document.visibilityState : "?";
    return "Intento " + (reintentoVoz ? 2 : 1) + ": " + codigo +
      (causas[codigo] ? " (" + causas[codigo] + ")" : "") +
      "; inició=" + (empezo ? "sí" : "no") +
      "; voz=" + vozNombre + " [" + vozIdioma + ", local=" + servicioLocal + "]" +
      "; idioma solicitado=" + String(u.lang || "?") +
      "; síntesis speaking=" + estadoBooleano(sintesis && sintesis.speaking) +
      ", pending=" + estadoBooleano(sintesis && sintesis.pending) +
      ", paused=" + estadoBooleano(sintesis && sintesis.paused) +
      "; página=" + visibilidad;
  }
  function avisarErrorSintesis(error) {
    var mensaje = mxMensajeErrorVoz(error);
    if (erroresVoz.length) mensaje += " Diagnóstico: " + erroresVoz.join(" | ");
    mxAvisarErrorVoz(mensaje, null, 60000);
  }
  function iniciar() {
    if (terminado || generacion !== _mxSpeechGeneration) return;
    if (item.valido && !item.valido()) { finalizar(); return; }
    try {
      var u = new SpeechSynthesisUtterance(frases[indiceFrase]);
      var intentoCerrado = false, empezo = false;
      item.utterance = u;
      u.lang = item.lang; u.volume = 1; u.rate = item.natural ? 1.03 : 1.06;
      if (item.voice && (!reintentoVoz || vozRespaldoActiva)) u.voice = item.voice;
      u.onstart = function(){
        if (intentoCerrado || terminado || generacion !== _mxSpeechGeneration) return;
        empezo = true;
        if(item.claveVoz)_mxSpeechDedupe[item.claveVoz]=Date.now();
        mxLimpiarAvisosVoz();
        if (_mxSpeechWatchdog) clearTimeout(_mxSpeechWatchdog);
        _mxSpeechWatchdog = setTimeout(recuperar, Math.max(15000, Math.min(120000, frases[indiceFrase].length * 250 + 10000)));
        if(typeof window.mxRegistrarTratoPiloto==="function")window.mxRegistrarTratoPiloto(u.text);
      };
      if(item.natural)u.pitch=1.02;
      u.onend = function() {
        if(intentoCerrado || terminado || generacion!==_mxSpeechGeneration)return;
        intentoCerrado = true;
        item.emitido = false;
        item.utterance = null;
        if (_mxSpeechWatchdog) { clearTimeout(_mxSpeechWatchdog); _mxSpeechWatchdog = null; }
        indiceFrase++;
        reintentoVoz = false;
        if(indiceFrase>=frases.length){finalizar();return;}
        if(item.inmediato) iniciar();
        else _mxSpeechTimer=setTimeout(function(){_mxSpeechTimer=null;iniciar();},250);
      };
      if (!reintentoVoz && /^es/i.test(item.lang) && typeof window.mxVozPiloto === "function") {
        try {
          var seleccion = window.mxVozPiloto();
          if (!item.vozIndicada && seleccion && seleccion.voice) u.voice = seleccion.voice;
          if (seleccion && Number.isFinite(seleccion.rate)) u.rate = seleccion.rate;
          if (seleccion && Number.isFinite(seleccion.pitch)) u.pitch = seleccion.pitch;
        } catch (errorVoz) {
          console.warn("No se pudo seleccionar la voz; se usará la predeterminada:", errorVoz);
        }
      }
      if(item.pitch!==null)u.pitch=item.pitch;
      if(item.rate!==null)u.rate=item.rate;
      function vozLocalDeRespaldo() {
        if (!speechSynthesis.getVoices) return null;
        var voces=speechSynthesis.getVoices()||[];
        return voces.find(function(voz){return /^es(?:[-_]|$)/i.test(voz.lang||"") && voz.localService && voz!==u.voice;}) ||
          voces.find(function(voz){return /^es(?:[-_]|$)/i.test(voz.lang||"") && voz.default && voz!==u.voice;}) || null;
      }
      function reintentar(cancelar, vozRespaldo) {
        intentoCerrado = true; reintentoVoz = true;
        if (_mxSpeechWatchdog) { clearTimeout(_mxSpeechWatchdog); _mxSpeechWatchdog = null; }
        item.emitido = false; item.utterance = null;
        if (vozRespaldo) { item.voice = vozRespaldo; vozRespaldoActiva=true; }
        if (cancelar) mxCortarLocucion();
        _mxSpeechTimer = setTimeout(function(){ _mxSpeechTimer = null; iniciar(); }, 120);
      }
      u.onerror = function(e){
        if (intentoCerrado || terminado || generacion !== _mxSpeechGeneration) return;
        erroresVoz.push(diagnosticoIntentoVoz(e, u, empezo));
        if (!reintentoVoz && /^(voice-unavailable|language-unavailable|network|synthesis-failed)$/.test(e.error || "")) {
          if (e.error === "synthesis-failed" && !empezo) {
            console.warn("La voz no llegó a empezar; se probará la voz predeterminada del sistema:", e.error);
            reintentar(false, null); return;
          }
          var vozRespaldo=vozLocalDeRespaldo();
          if (vozRespaldo || e.error==="synthesis-failed" || (!empezo && u.voice)) {
            console.warn("Falló la voz seleccionada; se reintentará con una voz local o la predeterminada:", e.error);
            reintentar(empezo,vozRespaldo); return;
          }
        }
        intentoCerrado = true;
        console.warn("No se pudo reproducir el aviso de voz:", e.error || e);
        avisarErrorSintesis(e); if (item.onerror) item.onerror(e);
        finalizar();
      };
      if (speechSynthesis.paused && speechSynthesis.resume) speechSynthesis.resume();
      function recuperar(){
        if (intentoCerrado || generacion !== _mxSpeechGeneration || terminado) return;
        if (!empezo && !reintentoVoz) {
          var vozRespaldo=vozLocalDeRespaldo();
          if(vozRespaldo || u.voice) {
            console.warn("La voz no ha comenzado; se probará una voz de respaldo.");
            reintentar(false,vozRespaldo); return;
          }
        }
        intentoCerrado = true;
        console.warn("La locución no terminó; se recupera la cola de audio.");
        var errorTiempo = new Error(empezo ? "La locución no terminó." : "El navegador no inició la voz.");
        mxAvisarErrorVoz(mxMensajeErrorVoz(errorTiempo));
        if (item.onerror) item.onerror(errorTiempo);
        item.utterance = null;
        _mxSpeechGeneration++; _mxSpeechActive = null; _mxSpeechWatchdog = null;
        mxCortarLocucion();
        _mxUltimaVozFin = Date.now();
        if (item.prioridad === 2) _mxUltimaVozVuelta = _mxUltimaVozFin;
        mxNotificarFinVoz(item);
        reproducirSiguienteMx();
        if (!_mxSpeechActive && typeof window.mxRadioPausarVoz === "function") window.mxRadioPausarVoz(false);
      }
      _mxSpeechWatchdog = setTimeout(recuperar, 6000);
      item.emitido = true;
      speechSynthesis.speak(u);
    } catch (e) {
      console.error("No se pudo reproducir el aviso de voz:", e);
      mxAvisarErrorVoz(mxMensajeErrorVoz(e));
      if (item.onerror) item.onerror(e);
      finalizar();
    }
  }
  function empezarCuandoLibre() {
    if (terminado || generacion !== _mxSpeechGeneration) return;
    if (item.prioridad === 3 && !item.inmediato) { mxDespertarBluetooth(); _mxSpeechTimer = setTimeout(function(){ _mxSpeechTimer = null; iniciar(); }, 150); }
    else iniciar();
  }
  try {
    var pausas = [];
    if (typeof window.mxRadioPausarVoz === "function") pausas.push(window.mxRadioPausarVoz(true,item.inmediato && !item.esperarMicro));
    if (typeof mxIngeniero !== "undefined" && mxIngeniero.interrumpirEscucha) pausas.push(mxIngeniero.interrumpirEscucha());
    pausas.push(mxInterrumpirCapturasVoz());
    pausas = pausas.filter(function(p){ return p && typeof p.then === "function"; });
    if (pausas.length && item.inmediato && !item.esperarMicro) {
      Promise.all(pausas).catch(function(err){
        console.error("No se pudo liberar el micrófono para la locución:", err);
        mxAvisarErrorVoz("No se pudo liberar el micrófono para el audio: " + err.message);
      });
      empezarCuandoLibre();
    } else if (pausas.length) Promise.all(pausas).then(empezarCuandoLibre, function(err){
      if (terminado || generacion !== _mxSpeechGeneration) return;
      console.error("No se pudo liberar el micrófono para la locución:", err);
      mxAvisarErrorVoz("No se pudo liberar el micrófono para el audio: " + err.message);
      if (item.onerror) item.onerror(err);
      finalizar();
    });
    else empezarCuandoLibre();
  } catch (err) {
    console.error("No se pudo preparar el micrófono para la locución:", err);
    mxAvisarErrorVoz("No se pudo preparar el micrófono para el audio: " + err.message);
    if (item.onerror) item.onerror(err);
    finalizar();
  }
}

function flashRecord(tipo) {
  document.body.classList.remove("rec-rp", "rec-vr");
  void document.body.offsetWidth;
  document.body.classList.add(tipo === "VR" ? "rec-vr" : "rec-rp");
  setTimeout(function(){ document.body.classList.remove("rec-rp", "rec-vr"); }, 2500);
}

function mxEventosOrdenados(eventos) {
  return Object.keys(eventos || {}).map(function(id) { return eventos[id]; })
    .filter(function(ev) { return ev && ev.antId && ev.ts; })
    .sort(function(a, b) { return Number(a.ts) - Number(b.ts); });
}

function mxRadarEncolar(estado, evento, distancia, alMedir) {
  var ant = evento && evento.antId, ts = Number(evento && evento.ts);
  if ((ant !== "radar_a" && ant !== "radar_b") || !isFinite(ts) || ts <= 0) return;
  distancia = Number(distancia);
  if (!isFinite(distancia) || distancia <= 0 || distancia > 500) throw new Error("La distancia del radar no es válida.");
  if (!estado.a) { estado.a = []; estado.b = []; }
  var cola = ant === "radar_a" ? estado.a : estado.b;
  cola.push(evento);
  cola.sort(function(a, b) { return Number(a.ts) - Number(b.ts); });
  if (estado.timer) return;
  estado.timer = setTimeout(function() {
    estado.timer = null;
    var ahora = ahoraSrv(), ventana = Math.max(15000, distancia * 3600);
    estado.a = estado.a.filter(function(e) { return ahora - Number(e.ts) <= ventana; });
    estado.b = estado.b.filter(function(e) { return ahora - Number(e.ts) <= ventana; });
    while (estado.a.length && estado.b.length) {
      var a = estado.a[0], b = estado.b[0], dt = Number(b.ts) - Number(a.ts);
      if (dt <= 0) { estado.b.shift(); continue; }
      if (dt > ventana) { estado.a.shift(); continue; }
      var ambiguo = estado.a.length > 1 || estado.b.length > 1;
      estado.a.shift(); estado.b.shift();
      var pa = a.pilotoUid || "", pb = b.pilotoUid || "";
      var pid = pa && pb ? (pa === pb ? pa : "") : (!ambiguo ? pa || pb : "");
      alMedir({ id: "r_" + a.ts + "_" + b.ts, tsA:Number(a.ts), tsB:Number(b.ts), ms:dt, pilotoUid:pid });
    }
  }, 250);
}

function mxRadarGuardar(base, medicion, inicio, nombre) {
  var resultado = null;
  return mxTransaccionFirebase(base + "/sala.json", function(sala) {
    if (!sala || !sala.radarActivo || Number(sala.radarInicioTs) !== inicio) return undefined;
    var distancia = Number(sala.radarDist);
    if (!isFinite(distancia) || distancia <= 0 || !medicion.ms) throw new Error("Distancia o tiempo de radar inválidos.");
    var registros = sala.radarMediciones || {};
    if (registros[medicion.id]) return undefined;
    var kmh = Math.round(distancia / (medicion.ms / 1000) * 36) / 10;
    resultado = { kmh:kmh };
    registros[medicion.id] = { ts:medicion.tsB, ms:medicion.ms, distancia:distancia, kmh:kmh,
      pilotoUid:medicion.pilotoUid, nombre:nombre || "" };
    Object.keys(registros).sort(function(a, b) { return Number(registros[b].ts) - Number(registros[a].ts); })
      .slice(30).forEach(function(id) { delete registros[id]; });
    sala.radarMediciones = registros;
    if (medicion.tsB >= Number(sala.radarLastTs || 0)) {
      sala.radarLastKmh = kmh; sala.radarLastTs = medicion.tsB;
      sala.radarLastTxt = kmh.toFixed(1) + " km/h" + (nombre ? " · " + nombre : " · Sin identificar");
    }
    sala.radarMaxKmh = Math.max(Number(sala.radarMaxKmh) || 0, kmh);
    if (medicion.pilotoUid) {
      sala.radarPilotos = sala.radarPilotos || {};
      sala.radarPilotos[medicion.pilotoUid] = Math.max(Number(sala.radarPilotos[medicion.pilotoUid]) || 0, kmh);
    }
    return sala;
  }).then(function(guardado) { return guardado ? resultado : null; });
}

function mxPintarRadarMediciones(elemento, sala) {
  if (!elemento) return;
  var registros = sala.radarMediciones || {};
  var filas = Object.keys(registros).map(function(id) { return registros[id]; })
    .sort(function(a, b) { return Number(b.ts) - Number(a.ts); }).slice(0, 10);
  elemento.innerHTML = filas.length ? '<b>ÚLTIMAS MEDICIONES</b>' + filas.map(function(r) {
    var maximo = r.pilotoUid && sala.radarPilotos && Number(sala.radarPilotos[r.pilotoUid]);
    return '<div>' + esc(r.nombre || "Sin identificar") + ' · ' + Number(r.kmh).toFixed(1) + ' km/h' +
      (maximo > 0 ? ' · punta ' + maximo.toFixed(1) + ' km/h' : '') + '</div>';
  }).join("") : "Sin mediciones todavía.";
}

function mxRecuperarPasosAntesDeCerrar(base, id, getRoot, procesar) {
  var consulta = Date.now();
  return Promise.all([
    fbJson(base + "/sala.json?t=" + consulta),
    fbJson(base + "/pilotos.json?t=" + consulta),
    fbJson(base + "/eventos.json?t=" + consulta)
  ]).then(function(datos) {
    var sala = datos[0], eventos = datos[2] || {};
    if (!sala || !sala.monitor || sala.monitor.id !== id) {
      throw new Error("La sesión ha cambiado antes de recuperar los pasos pendientes.");
    }
    var root = getRoot();
    root.sala = sala;
    root.pilotos = datos[1] || {};
    root.eventos = eventos;
    return Promise.all(mxEventosOrdenados(root.eventos).map(procesar));
  });
}

function applySsePatch(rootObj, path, data, isPut) {
  if (!isPut && data && typeof data === "object" && !Array.isArray(data)) {
    Object.keys(data).forEach(function(key) {
      applySsePatch(rootObj, (path === "/" ? "" : path) + "/" + key, data[key], true);
    });
    return;
  }
  if (path === "/") {
    if (isPut) {
      var d = data || {};
      Object.keys(rootObj).forEach(function(k){ rootObj[k] = d[k] || {}; });
    }
    return;
  }
  var parts = path.slice(1).split("/"), cur = rootObj;
  for (var i = 0; i < parts.length - 1; i++) {
    var k = parts[i];
    if (typeof cur[k] !== "object" || !cur[k]) cur[k] = {};
    cur = cur[k];
  }
  var last = parts[parts.length - 1];
  if (data === null) delete cur[last];
  else if (isPut || typeof data !== "object" || Array.isArray(data)) cur[last] = data;
  else {
    if (typeof cur[last] !== "object" || !cur[last]) cur[last] = {};
    Object.assign(cur[last], data);
  }
}

function esPilotoActivo(p, exigirUbicacion) {
  return p && (p.enPista !== false) && p.tsActivo && Math.abs(ahoraSrv() - Number(p.tsActivo)) < 25000;
}

function ordenarPilotos(pAll, salaObj, exigirUbicacion) {
  pAll = pAll || {}; salaObj = salaObj || {};
  if (typeof mxMonitor !== "undefined") {
    var monitor = mxMonitor.lista(pAll, salaObj);
    if (monitor) return monitor;
  }
  var pils = Object.keys(pAll).filter(function(k){
    var p = pAll[k];
    if (!p || !p.nombre) return false;
    return !(salaObj.excluidos && salaObj.excluidos[k]) && (esPilotoActivo(p, exigirUbicacion) || (Number(p.vueltas || 0) > 0));
  }).map(function(k){ return Object.assign({ id: k, activo: esPilotoActivo(pAll[k], exigirUbicacion) }, pAll[k]); });
  var mj = salaObj.modoJuego || "NORMAL";
  function vueltasValidas(p) {
    return (Array.isArray(p.tiempos) ? p.tiempos : []).map(function(v) {
      return v && typeof v === "object" ? (v.manual || v.invalidada || v.incidente ? NaN : Number(v.ms)) : Number(v);
    }).filter(function(v) { return Number.isFinite(v) && v > 0; });
  }
  function indiceConsistencia(p) {
    var vueltas = vueltasValidas(p);
    return vueltas.length < 2 ? Infinity : Math.max.apply(null, vueltas) - Math.min.apply(null, vueltas) + (Number(p.caidas) || 0) * 15000;
  }
  if (mj === "REY" || mj === "SUPERPOLE") pils.sort(function(a, b){ return (a.mejorMs || 9e9) - (b.mejorMs || 9e9); });
  else if (mj === "RACHA") pils.sort(function(a,b){ return (Number(b.puntosRacha)||0)-(Number(a.puntosRacha)||0) || (Number(b.vueltas)||0)-(Number(a.vueltas)||0); });
  else if (mj === "CONSISTENCIA") {
    pils.forEach(function(p){p.indiceConsistenciaMs=indiceConsistencia(p);});
    pils.sort(function(a,b){ return a.indiceConsistenciaMs-b.indiceConsistenciaMs || (Number(b.vueltas)||0)-(Number(a.vueltas)||0); });
  }
  else if (mj === "CAIDA10") pils.sort(function(a,b){ return (Number(b.vueltas)||0)-(Number(a.vueltas)||0) ||
    (Number(a.tsClasificacion||a.tsUltimoPaso)+Number(a.sancionMs||0))-(Number(b.tsClasificacion||b.tsUltimoPaso)+Number(b.sancionMs||0)); });
  else pils.sort(function(a, b){ return ((a.eliminado ? 1 : 0) - (b.eliminado ? 1 : 0)) || ((b.vueltas || 0) - (a.vueltas || 0)) || ((a.mejorMs || 9e9) - (b.mejorMs || 9e9)); });
  return pils;
}
function mxCategoriaParticipante(p, garaje) {
  var disc=String(p && p.moto_snapshot && p.moto_snapshot.disc || p && p.disc || garaje && garaje.disc || "").toUpperCase();
  return CATEGORIAS_RC.some(function(c){return c.disc===disc;}) ? disc : "SIN_CLASIFICAR";
}
function calcularCampeonato(campObj, categoria) {
  var mp = {}, mKeys = Object.keys(campObj || {}).sort().filter(function(k) {
    return campObj[k] && Array.isArray(campObj[k].res) &&
      (!categoria || campObj[k].res.some(function(r){return mxCategoriaParticipante(r)===categoria;}));
  });
  mKeys.forEach(function(mk) {
    var m = campObj[mk];
    if (!m || !Array.isArray(m.res)) return;
    m.res.forEach(function(r) {
      var disc=mxCategoriaParticipante(r), clave=disc+"|"+r.id;
      if(categoria && disc!==categoria)return;
      if (!mp[clave]) mp[clave] = { id:r.id, disc:disc, nombre: r.nombre, dorsal: r.dorsal || "1", pts: 0, mangas: 0, mejorMs: 0 };
      mp[clave].pts += Number(r.puntos || 0);
      mp[clave].mangas++;
      if (r.mejorMs && (!mp[clave].mejorMs || r.mejorMs < mp[clave].mejorMs)) mp[clave].mejorMs = r.mejorMs;
    });
  });
  return {
    nMangas: mKeys.length,
    tabla: Object.keys(mp).map(function(k){ return mp[k]; }).sort(function(a, b){ return a.disc.localeCompare(b.disc) || (b.pts - a.pts) || ((a.mejorMs || 9e9) - (b.mejorMs || 9e9)); })
  };
}

function descargarPodioPngCore(cnvId, circNom, circId, campObj, categoria) {
  var cInfo = calcularCampeonato(campObj, categoria);
  if (!cInfo.tabla.length) { alert("Aun no hay mangas guardadas en el campeonato."); return; }
  var cv = document.getElementById(cnvId), cx = cv.getContext("2d");
  cx.fillStyle = "#0b0b0b"; cx.fillRect(0, 0, 720, 720);
  cx.fillStyle = "#ffc107"; cx.fillRect(0, 0, 720, 18); cx.fillRect(0, 702, 720, 18);
  cx.textAlign = "center";
  cx.fillStyle = "#ffc107"; cx.font = "bold 30px Arial"; cx.fillText("PODIO OFICIAL — " + circNom.toUpperCase(), 360, 74);
  cx.fillStyle = "#0dcaf0"; cx.font = "bold 20px Arial"; cx.fillText("CAMPEONATO (" + cInfo.nMangas + " MANGAS) • " + new Date().toLocaleDateString("es-ES"), 360, 112);

  var t = cInfo.tabla;
  var drawCol = function(ix, x, hBox, col, medalla) {
    if (!t[ix]) return;
    var yTop = 430 - hBox;
    cx.fillStyle = "#181818"; cx.fillRect(x - 95, yTop, 190, hBox);
    cx.strokeStyle = col; cx.lineWidth = 4; cx.strokeRect(x - 95, yTop, 190, hBox);
    cx.fillStyle = col; cx.font = "bold 40px Arial"; cx.fillText(medalla, x, yTop - 48);
    cx.fillStyle = "#fff"; cx.font = "bold 22px Arial"; cx.fillText(t[ix].nombre.slice(0, 12).toUpperCase(), x, yTop - 16);
    cx.fillStyle = col; cx.font = "bold 32px Arial"; cx.fillText(t[ix].pts + " PTS", x, yTop + 48);
    cx.fillStyle = "#aaa"; cx.font = "16px Arial"; cx.fillText("VR: " + fmt(t[ix].mejorMs), x, yTop + 82);
  };
  drawCol(1, 145, 130, "#c0c0c0", "2º");
  drawCol(0, 360, 180, "#ffc107", "1º 👑");
  drawCol(2, 575, 110, "#cd7f32", "3º");

  cx.textAlign = "left"; cx.fillStyle = "#ccc"; cx.font = "18px Arial";
  t.slice(3, 8).forEach(function(r, k){
    cx.fillText((k + 4) + "º #" + r.dorsal + " " + r.nombre + " — " + r.pts + " pts (VR " + fmt(r.mejorMs) + ")", 80, 490 + k * 34);
  });
  var a = document.createElement("a");
  a.download = "Podio_" + circId + ".png";
  a.href = cv.toDataURL("image/png");
  a.click();
}

function mxColorTv(g) {
  var c = g && Array.isArray(g.colores) && g.colores[0];
  if (!c && g) ["firmasWarmup", "firmasVivo"].some(function(campo) {
    return Object.keys(g[campo] || {}).some(function(id) {
      var firmas = g[campo][id];
      return Array.isArray(firmas) && firmas.some(function(firma) {
        if (firma && Array.isArray(firma.colores) && firma.colores.length) { c = firma.colores[0]; return true; }
        return false;
      });
    });
  });
  var texto = String(c && c.hex || ""), rgb;
  if (/^#[0-9a-f]{3}$/i.test(texto)) texto = "#" + texto.slice(1).split("").map(function(x){ return x + x; }).join("");
  if (/^#[0-9a-f]{6}$/i.test(texto)) {
    var valor = parseInt(texto.slice(1), 16); rgb = [valor >> 16, (valor >> 8) & 255, valor & 255];
  } else {
    var coincidencia = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(texto);
    if (coincidencia) rgb = coincidencia.slice(1).map(Number);
    else if (c && [c.r, c.g, c.b].every(function(x){ return Number.isInteger(x); })) rgb = [c.r, c.g, c.b];
  }
  if (!rgb || rgb.some(function(x){ return x < 0 || x > 255; })) rgb = [162, 179, 187];
  var luminancia = rgb.map(function(x) { var v = x / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return { fondo:"#" + rgb.map(function(x){ return ("0" + x.toString(16)).slice(-2); }).join(""),
    texto:(luminancia[0] * 0.2126 + luminancia[1] * 0.7152 + luminancia[2] * 0.0722) > 0.179 ? "#111" : "#fff" };
}
function mxPlacaTv(dorsal, garaje) {
  var color = mxColorTv(garaje);
  return '<span class="mx-plate tv-plate" style="background:' + color.fondo + ';color:' + color.texto + '"><span>#' + esc(dorsal || "--") + '</span></span>';
}
function mxFotoHangar(moto) {
  var fotos = moto && Array.isArray(moto.fotos) ? moto.fotos : [];
  var recortes = moto && Array.isArray(moto.fotosRecortadas) ? moto.fotosRecortadas : [];
  var preferida = moto && moto.fotoShowroomSlot;
  if (Number.isInteger(preferida) && fotos[preferida]) return recortes[preferida] || fotos[preferida];
  for (var i = 0; i < fotos.length; i++) if (fotos[i] && recortes[i]) return recortes[i];
  for (var j = 0; j < fotos.length; j++) if (fotos[j]) return fotos[j];
  return "";
}
function mxHangarHtml(moto, foto) {
  var imagen = mxFotoDataValida(foto) ? foto : "logo.png";
  var tipo=mxEtiquetaVehiculo(moto&&moto.disc), complemento=tipo==="coche"?"del coche":"de la moto";
  var alternativa = imagen === "logo.png" ? "Logo Metropolitano MX: añade una foto "+complemento : "Foto "+complemento;
  return '<div class="mx-hangar" style="--hangar-color:' + mxColorTv(moto || {}).fondo + '"><div class="mx-hangar-platform"></div><img class="mx-hangar-bike' + (imagen === "logo.png" ? " mx-hangar-logo" : "") + '" src="' + esc(imagen) + '" alt="' + alternativa + '"></div>';
}
function mxFirmaTv(g) {
  g = g || {};
  return JSON.stringify([g.colores, g.firmasWarmup, g.firmasVivo, g.modelo, g.disc]);
}
function mxCabeceraTv(circuito, titulo) {
  return '<div class="tv-header"><img src="logo.png" alt=""><div><small>' + esc(circuito || "METROPOLITANO MX") + '</small><strong>' + esc(titulo) + '</strong></div></div>';
}

function mostrarPodiosManga(root, circuito, destino, categoria) {
  var sala = root && root.sala || {}, m = sala.monitor, box = document.getElementById(destino);
  if (!box) return;
  if (!m || m.estado !== "FINALIZADO" || m.descartado) { box.textContent = "Finaliza primero una manga para generar su clasificación."; return; }
  var pilotos = mxMonitor.lista(root.pilotos || {}, sala);
  if(categoria)pilotos=pilotos.filter(function(p){return mxCategoriaParticipante(p)===categoria;});
  if (!pilotos.length) { box.textContent = "No hay pilotos en esta sesión."; return; }
  box.textContent = "Preparando imágenes...";
  function cargarImagen(src) {
    return new Promise(function(resolve, reject) {
      var img = new Image();
      img.onload = function(){ resolve(img); };
      img.onerror = function(){ reject(new Error("No se pudo cargar la imagen")); };
      img.src = src;
    });
  }
  var ruta = FB + "/garaje/" + encodeURIComponent(pilotos[0].id) + ".json";
  var rutaFoto = FB_ROOT + "/fotos_podio/" + encodeURIComponent(circId) + "/" + encodeURIComponent(pilotos[0].id) + ".json";
  Promise.all([
    cargarImagen("logo.png"),
    fetch(ruta, { cache:"no-store" }).then(function(r){ if (!r.ok) throw new Error("Datos del garaje: HTTP " + r.status); return r.json(); }),
    fetch(rutaFoto, { cache:"no-store" }).then(function(r){ if (!r.ok) throw new Error("Foto del garaje: HTTP " + r.status); return r.json(); })
  ]).then(function(datos) {
    var logo = datos[0], g = datos[1] || {}, foto = datos[2];
    var permitida = pilotos[0].motoId && g.motoId === pilotos[0].motoId && foto && foto.autorizada === true &&
      foto.motoId === pilotos[0].motoId && /^data:image\/(?:jpeg|png|webp);base64,/i.test(foto.img || "");
    return (permitida ? cargarImagen(foto.img) : Promise.resolve(logo)).then(function(imagen) { return { logo:logo, imagen:imagen, esFoto:!!permitida }; });
  }).then(function(datos) {
    var porPagina = 8, total = Math.ceil(pilotos.length / porPagina), hs = m.holeshot && !m.holeshot.provisional ? m.holeshot : null;
    var mejor = pilotos.reduce(function(b,p){ return p.mejorMs > 0 && (!b || p.mejorMs < b) ? Number(p.mejorMs) : b; }, 0);
    box.textContent = "";
    for (var pagina = 0; pagina < total; pagina++) {
      var cv = document.createElement("canvas"); cv.width = 1280; cv.height = 720;
      var cx = cv.getContext("2d"), fondo = cx.createLinearGradient(0, 0, 1280, 720);
      fondo.addColorStop(0, "#071016"); fondo.addColorStop(0.55, "#092b39"); fondo.addColorStop(1, "#07101a");
      cx.fillStyle = fondo; cx.fillRect(0, 0, 1280, 720);
      cx.save(); cx.translate(36, 674); cx.rotate(-Math.PI / 2); cx.fillStyle = "rgba(70,220,240,.12)"; cx.font = "bold 92px Arial"; cx.fillText("METROPOLITANO MX", 0, 0, 620); cx.restore();
      cx.fillStyle = "rgba(0,0,0,.4)"; cx.fillRect(62, 187, 336, 300);
      var imagen = datos.imagen, escala = Math.min(320 / imagen.width, 270 / imagen.height);
      cx.drawImage(imagen, 230 - imagen.width * escala / 2, 337 - imagen.height * escala / 2, imagen.width * escala, imagen.height * escala);
      cx.fillStyle = "#d2f932"; cx.font = "bold 23px Arial"; cx.fillText("GANADOR", 85, 539);
      cx.fillStyle = "#fff"; cx.font = "bold 27px Arial"; cx.fillText("#" + pilotos[0].dorsal + " " + pilotos[0].nombre.toUpperCase(), 85, 576, 305);
      cx.drawImage(datos.logo, 430, 28, 62, 62);
      cx.fillStyle = "#d2f932"; cx.font = "bold 20px Arial"; cx.fillText(String(circuito).toUpperCase(), 506, 48, 720);
      cx.fillStyle = "#fff"; cx.font = "bold 32px Arial"; cx.fillText(m.modo === "ENTRENAMIENTO" ? "ENTRENAMIENTO LIBRE" : "MANGA " + m.modo, 506, 83, 720);
      cx.fillStyle = "#bbcbd0"; cx.font = "16px Arial"; cx.fillText(m.modo === "ENTRENAMIENTO" ? "ENTRENAMIENTO LIBRE · SIN PUNTOS" : "RESULTADOS OFICIALES  ·  PÁGINA " + (pagina + 1) + "/" + total, 430, 119);
      cx.fillStyle = "#ffdc51"; cx.font = "bold 18px Arial";
      cx.fillText(hs ? "⚡ HOLESHOT: #" + hs.dorsal + " " + hs.nombre : "HOLESHOT: " + (m.modo === "ENTRENAMIENTO" ? "NO APLICA" : "NO REGISTRADO"), 430, 151, 800);
      cx.fillStyle = "#b2c4cd"; cx.font = "bold 14px Arial";
      cx.fillText("POS.", 437, 192); cx.fillText("DORSAL / PILOTO", 490, 192); cx.fillText("VTAS", 976, 192); cx.fillText("ÚLTIMA", 1042, 192); cx.fillText("MEJOR", 1155, 192);
      pilotos.slice(pagina * porPagina, (pagina + 1) * porPagina).forEach(function(p, i) {
        var y = 206 + i * 58, indice = pagina * porPagina + i, gar = (root.garaje || {})[p.id] || {};
        cx.fillStyle = indice % 2 ? "rgba(28,92,112,.65)" : "rgba(15,74,95,.65)"; cx.fillRect(430, y, 810, 50);
        if (!indice) { cx.strokeStyle = "#44e6f4"; cx.lineWidth = 2; cx.strokeRect(430, y, 810, 50); }
        cx.fillStyle = "#fff"; cx.font = "bold 21px Arial"; cx.fillText(String(indice + 1), 441, y + 32);
        var color = mxColorTv(gar);
        cx.save(); cx.translate(490, y + 7); cx.transform(1, 0, -0.18, 1, 0, 0); cx.fillStyle = color.fondo; cx.fillRect(0, 0, 68, 36); cx.restore();
        cx.fillStyle = color.texto; cx.font = "bold 19px Arial"; cx.fillText(String(p.dorsal || "--"), 496, y + 32, 54);
        cx.fillStyle = indice ? "#d9e3e7" : "#fff"; cx.font = "bold 20px Arial";
        cx.fillText(String(p.nombre || "Piloto").toUpperCase() + (hs && hs.id === p.id ? " ⚡ HS" : ""), 574, y + 32, 390);
        cx.fillStyle = "#eef5f7"; cx.font = "bold 18px monospace"; cx.fillText(String(p.vueltasClasificacion || 0), 980, y + 32);
        cx.fillText(fmt(p.ultimaMs), 1042, y + 32, 105);
        cx.fillStyle = p.mejorMs && Number(p.mejorMs) === mejor ? "#e991ff" : "#eef5f7"; cx.fillText(fmt(p.mejorMs), 1155, y + 32, 80);
      });
      var enlace = document.createElement("a");
      enlace.href = cv.toDataURL("image/png"); enlace.download = "Manga_" + String(pagina + 1) + ".png";
      enlace.textContent = "📥 Descargar página " + (pagina + 1) + " de " + total;
      enlace.style.cssText = "display:block;padding:10px;color:#0dcaf0;font-weight:bold";
      box.appendChild(enlace);
    }
    if (!datos.esFoto) {
      var nota = document.createElement("div"); nota.textContent = "Se ha usado el logo: no hay una foto autorizada para el vehículo ganador."; box.appendChild(nota);
    }
  }).catch(function(err) { console.error("No se pudo generar el podio:", err); box.textContent = "❌ No se pudo generar la imagen: " + err.message; });
}

var RULETA_RETOS = [
  { solo: true,  tit: "🎯 CLAVA EL CRONO", txt: "Haz 2 vueltas seguidas con menos de 0.30s de diferencia entre ellas.", voz: "Reto Clava el Crono: haz dos vueltas seguidas con menos de tres decimas de diferencia." },
  { solo: true,  tit: "🔥 VUELTA DOBLE", txt: "Tu proxima vuelta limpia vale por 2 en puntuacion y ritmo.", voz: "Reto Vuelta Doble: la proxima vuelta limpia vale por dos." },
  { solo: true,  tit: "💣 BOMBA 35 SEGUNDOS", txt: "Tienes 35 segundos para completar la vuelta actual antes de que estalle la bomba.", voz: "Reto Bomba treinta y cinco segundos: completa esta vuelta antes de treinta y cinco segundos." },
  { solo: true,  tit: "⚡ DESAFIO PERSONAL", txt: "Baja al menos 1 decima tu mejor vuelta anterior en tus proximas 2 pasadas.", voz: "Reto Desafio Personal: intenta bajar una decima tu mejor tiempo en las proximas dos vueltas." },
  { solo: true,  tit: "⚖️ VUELTA CONTROL", txt: "Prioriza fluidez total: cero errores, cero salidas de pista y trazada limpia.", voz: "Reto Vuelta Control: trazada limpia, sin errores ni salidas de pista." },
  { solo: true,  tit: "🔧 PIT-STOP 2 SEGUNDOS", txt: "Al pasar por linea de meta frena 2 segundos completos y vuelve a dar gas.", voz: "Reto Pit Stop: al pasar por meta frena dos segundos completos y vuelve a acelerar." },
  { solo: false, tit: "🟨 PRECAUCION 10s", txt: "Diez segundos manteniendo posiciones sin adelantamientos en pista.", voz: "Reto Precaucion: diez segundos sin adelantar manteniendo posiciones." }
];

function aplicarBanderaUI(s, banId) {
  s = s || {};
  var col = s.bandera || "VERDE", ts = Number(s.banderaTs || 0), ah = ahoraSrv();
  var isAm = (col === "AMARILLA"), isRo = (col === "ROJA");
  var isVe = (col === "VERDE" && ts > 0 && (ah - ts) >= -2000 && (ah - ts) < 8000);
  if (document.body) {
    document.body.classList.toggle("flag-am", isAm);
    document.body.classList.toggle("flag-ve", isVe);
    document.body.classList.toggle("flag-ro", isRo);
  }
  var el = banId ? document.getElementById(banId) : null;
  if (el) {
    if (isRo) {
      el.className = "flag-red";
      el.innerHTML = "<span>🚩 BANDERA ROJA — DETÉN LA MOTO Y VUELVE A BOXES</span>";
      el.style.display = "block";
    } else if (isAm) {
      el.className = "flag-yellow";
      var zona = String(s.zonaBandera || "pista").slice(0, 80).toLocaleUpperCase("es");
      var reportado = String(s.reportadoPor || "").slice(0, 80);
      el.innerHTML = "<span>⚠️ BANDERA AMARILLA · " + esc(zona) + (reportado ? " (Reportada por " + esc(reportado) + ")" : "") + "</span>";
      el.style.display = "block";
    } else if (isVe) {
      el.className = "flag-green";
      el.innerHTML = "<span>🟩 BANDERA VERDE — PISTA LIBRE</span>";
      el.style.display = "block";
    } else {
      el.style.display = "none";
    }
  }
}