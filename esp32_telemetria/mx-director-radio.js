var _radioAuth = mxCrearAuthAdmin(), _radioAutenticado = typeof mxDemoDireccionSolicitada!=="undefined" && mxDemoDireccionSolicitada, _radioGuardando = false, _radioAccediendo = false, _radioError = "";

function pintarControlRadioDir() {
  var control = rootCache.radioControl || {}, boton = document.getElementById("btnRadioPilotos");
  var estado = document.getElementById("estadoRadioDir");
  if (!boton || !estado) return;
  var configurado = typeof control.permitir === "boolean";
  boton.disabled = _radioGuardando || _radioAccediendo;
  boton.textContent = "🎙️ RADIO PILOTOS: " + (configurado ? (control.permitir ? "ON" : "OFF") : "SIN CONFIGURAR");
  boton.setAttribute("aria-pressed", String(configurado && control.permitir));
  if (_radioError) estado.textContent = _radioError;
  else if (_radioAccediendo) estado.textContent = "Verificando cuenta Firebase...";
  else if (!_radioAutenticado) estado.textContent = "Control protegido. Se reutiliza la sesión administrativa iniciada en esta pestaña.";
  else if (!configurado) estado.textContent = "La radio aún no está configurada en este circuito. Actívala después de publicar las reglas.";
  else estado.textContent = control.permitir ? "Radio de pilotos activada." : "Radio de pilotos bloqueada.";
  var estadoDirecto = document.getElementById("estadoRadioDirectoDir");
  if (estadoDirecto) estadoDirecto.textContent = !_radioAutenticado && !_radioError ? "Radio protegida: inicia sesión en Admin una vez y vuelve a Dirección." : estado.textContent;
}
function restaurarSesionRadioDir() {
  if (_radioAutenticado) { pintarControlRadioDir(); return Promise.resolve(); }
  _radioAccediendo = true; _radioError = ""; pintarControlRadioDir();
  return _radioAuth.token().then(function() {
    _radioAutenticado = true;
  }).catch(function(err) {
    _radioAutenticado = false;
    if (!/Sesión administrativa no iniciada/.test(String(err && err.message || err))) {
      _radioError = "No se pudo restaurar la sesión administrativa: " + err.message;
      console.error("No se pudo restaurar la sesión administrativa para la radio:", err);
    }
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
  if (!_radioAutenticado) {
    abrirPanelDireccion("sala");
    document.getElementById("configRadioDireccion").open = true;
    document.getElementById("estadoRadioDir").textContent = "Inicia sesión una vez en Admin desde esta pestaña y vuelve a Dirección. No se piden credenciales aquí.";
    return;
  }
  if (_radioGuardando) return;
  _radioGuardando = true; _radioError = ""; pintarControlRadioDir();
  var ruta = FB + "/radioControl.json";
  return _radioAuth.fetch(ruta, { headers:{ "X-Firebase-ETag":"true" }, cache:"no-store" }).then(function(res) {
      if (!res.ok) throw new Error("Lectura del control: HTTP " + res.status);
      var etag = res.headers.get("ETag");
      if (!etag) throw new Error("Firebase no devolvió la versión del control.");
      return res.json().then(function(actual) {
        var permitir = !(actual && actual.permitir === true);
        return _radioAuth.fetch(ruta, { method:"PUT", headers:{ "If-Match":etag, "Content-Type":"application/json" }, body:JSON.stringify({permitir:permitir}) })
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
restaurarSesionRadioDir();
