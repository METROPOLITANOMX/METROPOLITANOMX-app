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
  else if (!_radioAutenticado) estado.textContent = "Inicia sesión con la cuenta Firebase administradora para cambiar este control.";
  else if (!configurado) estado.textContent = "La radio aún no está configurada en este circuito. Actívala después de publicar las reglas.";
  else estado.textContent = control.permitir ? "Radio de pilotos activada." : "Radio de pilotos bloqueada.";
  var estadoDirecto = document.getElementById("estadoRadioDirectoDir");
  if (estadoDirecto) estadoDirecto.textContent = !_radioAutenticado && !_radioError ? "Para cambiar la radio, inicia sesión Firebase desde SALA." : estado.textContent;
}
function entrarRadioDir() {
  if (_radioAccediendo) return;
  var email = document.getElementById("emailRadioDir").value.trim();
  var clave = document.getElementById("claveRadioDir").value;
  _radioAccediendo = true; _radioAutenticado = false; _radioError = ""; pintarControlRadioDir();
  return _radioAuth.entrar(email, clave).then(function() {
    _radioAutenticado = true;
  }).catch(function(err) {
    _radioAutenticado = false;
    _radioError = "No se pudo iniciar sesión: " + err.message;
    console.error("Autenticación de radio de Dirección:", err);
  }).finally(function() {
    _radioAccediendo = false;
    document.getElementById("claveRadioDir").value = "";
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
    document.getElementById("estadoRadioDir").textContent = "Inicia sesión con la cuenta Firebase administradora para cambiar la radio.";
    return;
  }
  if (_radioGuardando) return;
  _radioGuardando = true; _radioError = ""; pintarControlRadioDir();
  var ruta = FB + "/radioControl.json";
  return tokenRadioDir().then(function(token) {
    var url = ruta + "?auth=" + encodeURIComponent(token);
    return fetch(url, { headers:{ "X-Firebase-ETag":"true" }, cache:"no-store" }).then(function(res) {
      if (!res.ok) throw new Error("Lectura del control: HTTP " + res.status);
      var etag = res.headers.get("ETag");
      if (!etag) throw new Error("Firebase no devolvió la versión del control.");
      return res.json().then(function(actual) {
        var permitir = !(actual && actual.permitir === true);
        return fetch(url, { method:"PUT", headers:{ "If-Match":etag, "Content-Type":"application/json" }, body:JSON.stringify({permitir:permitir}) })
          .then(function(r) {
            if (r.status === 412) throw new Error("El control cambió en otro dispositivo; vuelve a intentarlo.");
            if (!r.ok) throw new Error("Escritura del control: HTTP " + r.status + ". Comprueba las reglas publicadas.");
            rootCache.radioControl = {permitir:permitir};
          });
      });
    });
  }).then(function(){ pintarControlRadioDir(); }).catch(function(err) {
    console.error("No se pudo cambiar el control de radio:", err);
    _radioError = "No se pudo cambiar el control: " + err.message;
  }).finally(function(){ _radioGuardando = false; pintarControlRadioDir(); });
}
