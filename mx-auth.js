function mxCrearAuthAdmin() {
  var idToken = "", refreshToken = "", expira = 0, renovacion = null, revision = 0;
  function limpiar() { idToken = ""; refreshToken = ""; expira = 0; renovacion = null; revision++; }
  function leerRespuesta(res) {
    return res.json().then(function(data) {
      if (!res.ok) throw new Error(data && data.error && data.error.message ? data.error.message : "Error de autenticación.");
      return data;
    });
  }
  function guardar(id, refresh, segundos) {
    var duracion = Number(segundos);
    if (!id || !refresh || !Number.isFinite(duracion) || duracion <= 0) throw new Error("Respuesta de autenticación incompleta.");
    idToken = id; refreshToken = refresh; expira = Date.now() + duracion * 1000;
  }
  function entrar(email, clave) {
    if (!FB_API_KEY) return Promise.reject(new Error("Falta configurar la Web API Key de Firebase."));
    if (!email || !clave) return Promise.reject(new Error("Introduce correo y contraseña de Firebase Authentication."));
    limpiar();
    var intento = revision;
    return fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + encodeURIComponent(FB_API_KEY), {
      method:"POST", headers:{ "Content-Type":"application/json" },
      body:JSON.stringify({ email:email, password:clave, returnSecureToken:true })
    }).then(leerRespuesta).then(function(auth) {
      if (revision !== intento) throw new Error("La sesión cambió durante el inicio de sesión.");
      if (auth.localId !== MX_ADMIN_UID) throw new Error("Esta cuenta no está autorizada como administradora.");
      guardar(auth.idToken, auth.refreshToken, auth.expiresIn);
    });
  }
  function token(rechazado) {
    if (!refreshToken || !FB_API_KEY) return Promise.reject(new Error("Sesión administrativa no iniciada."));
    if (renovacion) return renovacion;
    if (idToken && idToken !== rechazado && expira > Date.now() + 60000) return Promise.resolve(idToken);
    var usado = refreshToken, intento = revision;
    renovacion = fetch("https://securetoken.googleapis.com/v1/token?key=" + encodeURIComponent(FB_API_KEY), {
      method:"POST", headers:{ "Content-Type":"application/x-www-form-urlencoded" },
      body:"grant_type=refresh_token&refresh_token=" + encodeURIComponent(usado)
    }).then(leerRespuesta).then(function(data) {
      if (revision !== intento || refreshToken !== usado) throw new Error("La sesión cambió durante la renovación.");
      if (data.user_id !== MX_ADMIN_UID) { limpiar(); throw new Error("La sesión renovada no pertenece a la cuenta administradora."); }
      guardar(data.id_token, data.refresh_token || usado, data.expires_in);
      return idToken;
    }).finally(function(){ if (revision === intento) renovacion = null; });
    return renovacion;
  }
  return { entrar:entrar, token:token, salir:limpiar };
}
