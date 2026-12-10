var _radioAuth = mxCrearAuthAdmin(), _radioAutenticado = typeof mxDemoDireccionSolicitada!=="undefined" && mxDemoDireccionSolicitada, _radioLicenciaAutorizada = false, _radioGuardando = false, _radioAccediendo = false, _radioError = "";
var _timerErrorRadioDir = 0;

function mostrarErrorRadioTemporalDir(mensaje) {
  _radioError = mensaje;
  pintarControlRadioDir();
  if (_timerErrorRadioDir) clearTimeout(_timerErrorRadioDir);
  _timerErrorRadioDir = setTimeout(function() {
    if (_radioError !== mensaje) return;
    _radioError = "";
    _timerErrorRadioDir = 0;
    pintarControlRadioDir();
  }, 5000);
}

function pintarControlRadioDir() {
  var control = rootCache.radioControl || {}, boton = document.getElementById("btnRadioPilotos");
  var estado = document.getElementById("estadoRadioDir");
  if (!boton || !estado) return;
  var configurado = typeof control.permitir === "boolean";
  var autorizado = _radioAutenticado || _radioLicenciaAutorizada ||
    (typeof mxDemoDireccionSolicitada !== "undefined" && mxDemoDireccionSolicitada);
  boton.disabled = _radioGuardando || _radioAccediendo || !autorizado;
  boton.textContent = "🎙️ RADIO PILOTOS: " + (configurado ? (control.permitir ? "ON" : "OFF") : "SIN CONFIGURAR");
  boton.setAttribute("aria-pressed", String(configurado && control.permitir));
  if (_radioError) estado.textContent = _radioError;
  else if (_radioAccediendo) estado.textContent = "Validando permiso de radio de Dirección...";
  else if (!autorizado) estado.textContent = "Activa una licencia DIRECCIÓN válida en este dispositivo para controlar la radio. Los pilotos no necesitan iniciar sesión.";
  else if (!configurado) estado.textContent = "La radio aún no está configurada en este circuito.";
  else estado.textContent = (control.permitir ? "Radio de pilotos activada." : "Radio de pilotos bloqueada.") +
    (_radioAutenticado ? "" : " Control autorizado por la licencia de Dirección.");
  var estadoDirecto = document.getElementById("estadoRadioDirectoDir");
  if (estadoDirecto) estadoDirecto.textContent = _radioError || "";
}
function comprobarRespuestaRadio(res, accion) {
  if (res.ok) return Promise.resolve(res);
  return res.json().catch(function(){ return null; }).then(function(datos) {
    throw new Error(accion + ": HTTP " + res.status + (datos && datos.error ? " (" + datos.error + ")" : ""));
  });
}
function registrarPermisoRadioDireccion() {
  var codigo = String(localStorage.getItem("mxp_inv_ok") || "").trim().toUpperCase();
  var deviceId = String(localStorage.getItem("mxp_device_id") || "");
  if (localStorage.getItem("mxp_inst_role") !== "DIRECCION" || !/^DIRECCION/.test(codigo) || !deviceId)
    return Promise.reject(new Error("No hay una licencia DIRECCIÓN activa en este dispositivo."));
  return mxAuthAnonimo.token().then(function() {
    var uidAnonimo = mxAuthAnonimo.uid();
    if (!uidAnonimo) throw new Error("Firebase no devolvió la identidad anónima del dispositivo.");
    var codigoUrl = FB_ROOT + "/codigos_acceso/" + encodeURIComponent(codigo);
    return mxAuthAnonimo.fetch(codigoUrl + "/dispositivos.json").then(function(res) {
      return comprobarRespuestaRadio(res, "Lectura del registro de dispositivos");
    }).then(function(res) {
      return res.json().then(function(dispositivos) {
        var slot = null;
        if (Array.isArray(dispositivos)) {
          var indice = dispositivos.indexOf(deviceId);
          if (indice >= 0) slot = String(indice);
        } else if (dispositivos && typeof dispositivos === "object") {
          Object.keys(dispositivos).some(function(key) {
            if (dispositivos[key] === deviceId || (key === deviceId && dispositivos[key] === true)) {
              slot = key;
              return true;
            }
            return false;
          });
        }
        if (slot === null) throw new Error("Este dispositivo no figura entre los dispositivos autorizados por la licencia.");
        var slotUrl = codigoUrl + "/radio_uids/" + encodeURIComponent(slot) + ".json";
        return mxAuthAnonimo.fetch(slotUrl, {
          method:"PUT",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({uid:uidAnonimo,deviceId:deviceId})
        }).then(function(slotRes) {
          return comprobarRespuestaRadio(slotRes, "Vinculación de la licencia al dispositivo");
        }).then(function() {
          var alcances = circId === "global" ? ["global"] : [circId, "global"];
          return Promise.all(alcances.map(function(alcance) {
            var accesoUrl = FB_ROOT + "/radioControlAccesos/" + encodeURIComponent(uidAnonimo) + "/" + encodeURIComponent(alcance) + ".json";
            return mxAuthAnonimo.fetch(accesoUrl, {
              method:"PUT",
              headers:{"Content-Type":"application/json"},
              body:JSON.stringify({codigo:codigo,slot:slot,deviceId:deviceId})
            }).then(function(accesoRes) {
              return comprobarRespuestaRadio(accesoRes, "Autorización de Dirección (" + alcance + ")");
            });
          }));
        });
      });
    });
  }).then(function() {
    _radioLicenciaAutorizada = true;
  });
}
function restaurarSesionRadioDir() {
  if (_radioAutenticado) { pintarControlRadioDir(); return Promise.resolve(); }
  _radioAccediendo = true; _radioError = ""; pintarControlRadioDir();
  return _radioAuth.token().then(function() {
    _radioAutenticado = true;
  }).catch(function(err) {
    _radioAutenticado = false;
    if (!/Sesión administrativa no iniciada/.test(String(err && err.message || err))) throw err;
    return registrarPermisoRadioDireccion().catch(function(error) {
      mostrarErrorRadioTemporalDir("No se pudo habilitar la radio con la licencia de Dirección: " + error.message);
      console.error("No se pudo autorizar la radio con la licencia de Dirección:", error);
    });
  }).catch(function(err) {
    _radioError = "No se pudo preparar el acceso a la radio: " + err.message;
    console.error("No se pudo preparar el acceso a la radio:", err);
  }).finally(function() {
    _radioAccediendo = false;
    pintarControlRadioDir();
  });
}
function tokenRadioDir() {
  if(typeof mxDemoDireccionSolicitada!=="undefined" && mxDemoDireccionSolicitada)return Promise.resolve("");
  return _radioAutenticado ? _radioAuth.token() : Promise.resolve("");
}
function cambiarRadioDir() {
  if (_radioGuardando) return;
  if (!_radioAutenticado && !_radioLicenciaAutorizada &&
      !(typeof mxDemoDireccionSolicitada !== "undefined" && mxDemoDireccionSolicitada)) {
    _radioError = "Activa una licencia DIRECCIÓN válida para controlar la radio.";
    pintarControlRadioDir();
    return;
  }
  _radioGuardando = true; _radioError = ""; pintarControlRadioDir();
  var ruta = FB + "/radioControl.json";
  return mxDirectorFirebaseFetch(ruta, { headers:{ "X-Firebase-ETag":"true" }, cache:"no-store" }).then(function(res) {
      if (!res.ok) throw new Error("Lectura del control: HTTP " + res.status);
      var etag = res.headers.get("ETag");
      if (!etag) throw new Error("Firebase no devolvió la versión del control.");
      return res.json().then(function(actual) {
        var permitir = !(actual && actual.permitir === true);
        return mxDirectorFirebaseFetch(ruta, { method:"PUT", headers:{ "If-Match":etag, "Content-Type":"application/json" }, body:JSON.stringify({permitir:permitir}) })
          .then(function(r) {
            if (r.status === 412) throw new Error("El control cambió en otro dispositivo; vuelve a intentarlo.");
            if (!r.ok) throw new Error("Escritura del control: HTTP " + r.status + ". Comprueba las reglas publicadas.");
            rootCache.radioControl = {permitir:permitir};
          });
      });
  }).then(function(){ pintarControlRadioDir(); }).catch(function(err) {
    console.error("No se pudo cambiar el control de radio:", err);
    _radioError = "No se pudo cambiar el control: " + err.message;
  }).finally(function(){ _radioGuardando = false; pintarControlRadioDir(); });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", restaurarSesionRadioDir);
else restaurarSesionRadioDir();
