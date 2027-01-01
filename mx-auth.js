var mxFetchNativo = typeof window !== "undefined" && typeof window.fetch === "function" ?
  window.fetch.bind(window) : fetch;

function mxFirebaseUrlConToken(url, token) {
  var base = String(url).replace(/([?&])auth=[^&]*/g, "").replace(/\?&/g, "?").replace(/&&/g, "&").replace(/[?&]$/, "");
  return base + (base.indexOf("?") >= 0 ? "&" : "?") + "auth=" + encodeURIComponent(token);
}

function mxCrearAuthAdmin() {
  var idToken = "", refreshToken = "", uidAdmin = "", expira = 0, renovacion = null, revision = 0;
  var almacenamiento = null, claveSesion = "mxp_admin_auth_session", sesionRestaurada = false;
  if (typeof window !== "undefined") {
    try { almacenamiento = window.sessionStorage; } catch (err) {
      if (typeof console !== "undefined") console.warn("No se pudo acceder a la sesión administrativa de esta pestaña:", err);
    }
  }
  function borrarSesionGuardada() {
    if (!almacenamiento) return;
    try { almacenamiento.removeItem(claveSesion); } catch (err) {
      if (typeof console !== "undefined") console.warn("No se pudo borrar la sesión administrativa de esta pestaña:", err);
    }
  }
  function guardarSesion() {
    if (!almacenamiento) return;
    try {
      if (refreshToken && uidAdmin) almacenamiento.setItem(claveSesion, JSON.stringify({refreshToken:refreshToken,uid:uidAdmin}));
      else borrarSesionGuardada();
    } catch (err) {
      if (typeof console !== "undefined") console.warn("No se pudo conservar la sesión administrativa en esta pestaña:", err);
    }
  }
  function restaurarSesion() {
    if (!almacenamiento) return;
    try {
      var guardada = almacenamiento.getItem(claveSesion);
      if (!guardada) return;
      var sesion = JSON.parse(guardada);
      if (!sesion || typeof sesion.refreshToken !== "string" || !sesion.refreshToken ||
          typeof sesion.uid !== "string" || !sesion.uid) {
        borrarSesionGuardada();
        return;
      }
      refreshToken = sesion.refreshToken;
      uidAdmin = sesion.uid;
      sesionRestaurada = true;
    } catch (err) {
      borrarSesionGuardada();
      if (typeof console !== "undefined") console.warn("No se pudo restaurar la sesión administrativa de esta pestaña:", err);
    }
  }
  restaurarSesion();
  function limpiar() {
    idToken = ""; refreshToken = ""; uidAdmin = ""; expira = 0; renovacion = null; sesionRestaurada = false; revision++;
    borrarSesionGuardada();
  }
  function normalizarEmail(email) { return String(email || "").trim().toLowerCase(); }
  function leerRespuesta(res) {
    return res.json().then(function(data) {
      if (!res.ok) {
        var detalle = data && data.error;
        var mensaje = detalle && detalle.message ? detalle.message : "Error de autenticación.";
        var error = new Error(mensaje);
        error.code = detalle && detalle.code;
        error.status = res.status;
        throw error;
      }
      return data;
    });
  }
  function guardar(id, refresh, segundos) {
    var duracion = Number(segundos);
    if (!id || !refresh || !Number.isFinite(duracion) || duracion <= 0) throw new Error("Respuesta de autenticación incompleta.");
    idToken = id; refreshToken = refresh; expira = Date.now() + duracion * 1000;
    guardarSesion();
  }
  function validarCuentaAdmin(token, uidEsperado) {
    return mxFetchNativo("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(FB_API_KEY), {
      method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({idToken:token})
    }).then(leerRespuesta).then(function(data) {
      var cuenta = data && data.users && data.users[0];
      if (!cuenta || cuenta.localId !== uidEsperado ||
          (cuenta.localId !== MX_ADMIN_UID && normalizarEmail(cuenta.email) !== normalizarEmail(MX_ADMIN_EMAIL))) {
        limpiar();
        throw new Error("La sesión recuperada no pertenece a la cuenta administradora.");
      }
      return cuenta.localId;
    });
  }
  function entrar(email, clave) {
    if (!FB_API_KEY) return Promise.reject(new Error("Falta configurar la Web API Key de Firebase."));
    if (!email || !clave) return Promise.reject(new Error("Introduce correo y contraseña de Firebase Authentication."));
    limpiar();
    var intento = revision;
    return mxFetchNativo("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + encodeURIComponent(FB_API_KEY), {
      method:"POST", headers:{ "Content-Type":"application/json" },
      body:JSON.stringify({ email:email, password:clave, returnSecureToken:true })
    }).then(leerRespuesta).then(function(auth) {
      if (revision !== intento) throw new Error("La sesión cambió durante el inicio de sesión.");
      if (auth.localId === MX_ADMIN_UID) {
        uidAdmin = auth.localId;
        guardar(auth.idToken, auth.refreshToken, auth.expiresIn);
        return;
      }
      if (normalizarEmail(auth.email) !== normalizarEmail(MX_ADMIN_EMAIL))
        throw new Error("Esta cuenta no está autorizada como administradora.");
      uidAdmin = auth.localId;
      guardar(auth.idToken, auth.refreshToken, auth.expiresIn);
    });
  }
  function token(rechazado) {
    if (!refreshToken || !FB_API_KEY) return Promise.reject(new Error("Sesión administrativa no iniciada."));
    if (renovacion) return renovacion;
    if (idToken && idToken !== rechazado && expira > Date.now() + 60000) return Promise.resolve(idToken);
    var usado = refreshToken, intento = revision;
    renovacion = mxFetchNativo("https://securetoken.googleapis.com/v1/token?key=" + encodeURIComponent(FB_API_KEY), {
      method:"POST", headers:{ "Content-Type":"application/x-www-form-urlencoded" },
      body:"grant_type=refresh_token&refresh_token=" + encodeURIComponent(usado)
    }).then(leerRespuesta).then(function(data) {
      if (revision !== intento || refreshToken !== usado) throw new Error("La sesión cambió durante la renovación.");
      if (!uidAdmin || data.user_id !== uidAdmin) { limpiar(); throw new Error("La sesión renovada no pertenece a la cuenta administradora."); }
      if (sesionRestaurada) {
        refreshToken = data.refresh_token || usado;
        guardarSesion();
        return validarCuentaAdmin(data.id_token, uidAdmin).then(function(uidValidado) {
          if (revision !== intento || refreshToken === "") throw new Error("La sesión cambió durante la validación.");
          uidAdmin = uidValidado;
          sesionRestaurada = false;
          guardar(data.id_token, refreshToken, data.expires_in);
          return idToken;
        });
      }
      guardar(data.id_token, data.refresh_token || usado, data.expires_in);
      return idToken;
    }).catch(function(err) {
      if (revision === intento && refreshToken === usado &&
          /INVALID_REFRESH_TOKEN|TOKEN_EXPIRED|USER_DISABLED/.test(String(err.code || err.message))) limpiar();
      throw err;
    }).finally(function(){ if (revision === intento) renovacion = null; });
    return renovacion;
  }
  function tokenRechazado(respuesta) {
    return Promise.resolve(!!respuesta && respuesta.status === 401);
  }
  function fetchAutenticado(url, opciones) {
    opciones = opciones || {};
    function pedir(actual, reintentado) {
      var solicitud = Object.assign({}, opciones);
      return mxFetchNativo(mxFirebaseUrlConToken(url, actual), solicitud).then(function(respuesta) {
        if (reintentado || respuesta.status !== 401) return respuesta;
        return tokenRechazado(respuesta).then(function(caducado) {
          return caducado ? token(actual).then(function(nuevo) { return pedir(nuevo, true); }) : respuesta;
        });
      });
    }
    return token().then(function(actual) { return pedir(actual, false); });
  }
  return { entrar:entrar, token:token, fetch:fetchAutenticado, salir:limpiar };
}

function mxCrearAuthAnonima() {
  var idToken = "", refreshToken = "", uid = "", expira = 0, renovacion = null, revision = 0;
  var almacenamientoLocal = null, almacenamientoSesion = null,
    claveAlmacenamiento = "mxp_firebase_anon_refresh";
  if (typeof window !== "undefined") {
    try { almacenamientoLocal = window.localStorage; } catch (err) {
      if (typeof console !== "undefined") console.warn("No se pudo acceder al almacenamiento persistente Firebase:", err);
    }
    try { almacenamientoSesion = window.sessionStorage; } catch (err) {
      if (typeof console !== "undefined") console.warn("No se pudo acceder al almacenamiento de sesión Firebase:", err);
    }
  }
  if (almacenamientoLocal) {
    try { refreshToken = almacenamientoLocal.getItem(claveAlmacenamiento) || ""; } catch (err) {
      if (typeof console !== "undefined") console.warn("No se pudo recuperar la sesión persistente Firebase:", err);
    }
  }
  if (!refreshToken && almacenamientoSesion) {
    try {
      refreshToken = almacenamientoSesion.getItem(claveAlmacenamiento) || "";
      if (refreshToken && almacenamientoLocal) {
        almacenamientoLocal.setItem(claveAlmacenamiento, refreshToken);
        almacenamientoSesion.removeItem(claveAlmacenamiento);
      }
    } catch (err) {
      if (typeof console !== "undefined") console.warn("No se pudo migrar la sesión anónima de Firebase:", err);
    }
  }
  function guardarRefreshToken(refresh) {
    if (almacenamientoLocal) {
      try {
        almacenamientoLocal.setItem(claveAlmacenamiento, refresh);
        if (almacenamientoSesion) almacenamientoSesion.removeItem(claveAlmacenamiento);
        return;
      } catch (err) {
        if (typeof console !== "undefined") console.warn("No se pudo persistir la sesión anónima de Firebase:", err);
      }
    }
    if (almacenamientoSesion) {
      try { almacenamientoSesion.setItem(claveAlmacenamiento, refresh); } catch (err) {
        if (typeof console !== "undefined") console.warn("No se pudo conservar la sesión anónima de Firebase:", err);
      }
    }
  }
  function borrarRefreshToken() {
    [almacenamientoLocal, almacenamientoSesion].forEach(function(almacenamiento) {
      if (!almacenamiento) return;
      try { almacenamiento.removeItem(claveAlmacenamiento); } catch (err) {
        if (typeof console !== "undefined") console.warn("No se pudo borrar la sesión anónima de Firebase:", err);
      }
    });
  }
  function limpiar() {
    idToken = ""; refreshToken = ""; uid = ""; expira = 0; renovacion = null; revision++;
    borrarRefreshToken();
  }
  function leerRespuesta(res) {
    return res.json().then(function(data) {
      if (!res.ok) {
        var detalle = data && data.error;
        var mensaje = detalle && detalle.message ? detalle.message : "Error de autenticación anónima.";
        var codigo = detalle && (detalle.message || detalle.code);
        if (codigo === "ADMIN_ONLY_OPERATION")
          mensaje = "Firebase rechazó el registro anónimo (ADMIN_ONLY_OPERATION). Verifica que FB_API_KEY pertenezca a metropolitano2-fb8ff y que el proveedor Anónimo permita crear cuentas.";
        if (detalle && detalle.message === "OPERATION_NOT_ALLOWED")
          mensaje = "Firebase Authentication no permite acceso anónimo; activa el proveedor Anónimo en Firebase.";
        var error = new Error(mensaje);
        error.code = codigo;
        error.status = res.status;
        throw error;
      }
      return data;
    });
  }
  function guardar(id, refresh, usuario, segundos) {
    var duracion = Number(segundos);
    if (!id || !refresh || !usuario || !Number.isFinite(duracion) || duracion <= 0)
      throw new Error("Respuesta de autenticación anónima incompleta.");
    idToken = id; refreshToken = refresh; uid = usuario; expira = Date.now() + duracion * 1000;
    guardarRefreshToken(refresh);
  }
  function crearSesion() {
    if (!FB_API_KEY) return Promise.reject(new Error("Falta configurar la Web API Key de Firebase."));
    var intento = revision;
    return mxFetchNativo("https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=" + encodeURIComponent(FB_API_KEY), {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({returnSecureToken:true})
    }).then(leerRespuesta).then(function(data) {
      if (revision !== intento) throw new Error("La sesión anónima cambió durante el inicio de sesión.");
      guardar(data.idToken, data.refreshToken, data.localId, data.expiresIn);
      return idToken;
    });
  }
  function token(rechazado) {
    if (!FB_API_KEY) return Promise.reject(new Error("Falta configurar la Web API Key de Firebase."));
    if (renovacion) return renovacion;
    if (idToken && idToken !== rechazado && expira > Date.now() + 60000) return Promise.resolve(idToken);
    if (!refreshToken) {
      renovacion = crearSesion().finally(function(){ renovacion = null; });
      return renovacion;
    }
    var usado = refreshToken, intento = revision;
    renovacion = mxFetchNativo("https://securetoken.googleapis.com/v1/token?key=" + encodeURIComponent(FB_API_KEY), {
      method:"POST", headers:{"Content-Type":"application/x-www-form-urlencoded"},
      body:"grant_type=refresh_token&refresh_token=" + encodeURIComponent(usado)
    }).then(leerRespuesta).then(function(data) {
      if (revision !== intento || refreshToken !== usado) throw new Error("La sesión anónima cambió durante la renovación.");
      if (uid && data.user_id !== uid) { limpiar(); throw new Error("La sesión renovada no coincide con el usuario anónimo."); }
      guardar(data.id_token, data.refresh_token || usado, data.user_id, data.expires_in);
      return idToken;
    }).catch(function(err) {
      if (revision === intento && refreshToken === usado &&
          /INVALID_REFRESH_TOKEN|TOKEN_EXPIRED|USER_DISABLED/.test(String(err.code || err.message))) limpiar();
      throw err;
    }).finally(function(){ if (revision === intento) renovacion = null; });
    return renovacion;
  }
  function fetchAutenticado(url, opciones) {
    opciones = opciones || {};
    function pedir(actual, reintentado) {
      var solicitud = Object.assign({}, opciones);
      return mxFetchNativo(mxFirebaseUrlConToken(url, actual), solicitud).then(function(respuesta) {
        if (reintentado || respuesta.status !== 401 || typeof respuesta.clone !== "function") return respuesta;
        return respuesta.clone().json().then(function(datos) {
          var error = String(datos && datos.error || "");
          return /(?:auth(?:entication)? token|token).*(?:expired|invalid|malformed|revoked)|(?:expired|invalid|malformed|revoked).*(?:auth(?:entication)? token|token)/i.test(error);
        }).catch(function() { return false; }).then(function(caducado) {
          return caducado ? token(actual).then(function(nuevo) { return pedir(nuevo, true); }) : respuesta;
        });
      });
    }
    return token().then(function(actual) { return pedir(actual, false); });
  }
  return {token:token, uid:function(){ return uid; }, fetch:fetchAutenticado, salir:limpiar};
}

var mxAuthAnonimo = mxCrearAuthAnonima();

function mxEsFirebaseRealtimeUrl(url) {
  try {
    var direccion=new URL(String(url),window.location.href);
    return /(^|\.)firebaseio\.com$|(^|\.)firebasedatabase\.app$/i.test(direccion.hostname) && /\.json$/i.test(direccion.pathname);
  } catch(err) {
    return false;
  }
}
function mxFetchRealtimeAutenticado(entrada,opciones) {
  var url=typeof entrada==="string"||entrada instanceof URL?String(entrada):entrada.url;
  if(!mxEsFirebaseRealtimeUrl(url)||/[?&]auth=/i.test(url))return mxFetchNativo(entrada,opciones);
  if(typeof Request!=="undefined"&&entrada instanceof Request){
    var base=opciones?new Request(entrada,opciones):entrada.clone();
    function pedir(token,reintentado){
      var solicitud=new Request(mxFirebaseUrlConToken(url,token),base.clone());
      return mxFetchNativo(solicitud).then(function(respuesta){
        if(reintentado||respuesta.status!==401)return respuesta;
        return respuesta.clone().json().then(function(datos){
          var error=String(datos&&datos.error||"");
          return /(?:auth(?:entication)? token|token).*(?:expired|invalid|malformed|revoked)|(?:expired|invalid|malformed|revoked).*(?:auth(?:entication)? token|token)/i.test(error);
        }).catch(function(){return false;}).then(function(caducado){
          return caducado?mxAuthAnonimo.token(autorizacionActual).then(function(nuevo){autorizacionActual=nuevo;return pedir(nuevo,true);}):respuesta;
        });
      });
    }
    var autorizacionActual="";
    return mxAuthAnonimo.token().then(function(token){autorizacionActual=token;return pedir(token,false);});
  }
  return mxAuthAnonimo.fetch(url,opciones);
}
if(typeof window!=="undefined"&&typeof window.fetch==="function"){
  window.fetch=function(entrada,opciones){return mxFetchRealtimeAutenticado(entrada,opciones);};
}
