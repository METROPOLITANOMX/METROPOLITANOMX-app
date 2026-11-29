var mxPresencia = (function() {
  var RADIO = 800, VIGENCIA = 45000;

  function reciente(u, ahora) {
    var edad = Number(ahora) - Number(u && u.ts);
    return !!(u && edad >= -5000 && edad < VIGENCIA);
  }
  function enRadio(u, ahora) {
    return reciente(u, ahora) && (u.estado === "GPS" || u.estado === "MANUAL");
  }
  function distancia(a, b) {
    var rad = Math.PI / 180, lat1 = Number(a.lat) * rad, lat2 = Number(b.lat) * rad;
    var dl = (Number(b.lat) - Number(a.lat)) * rad, dg = (Number(b.lng) - Number(a.lng)) * rad;
    var h = Math.min(1, Math.sin(dl / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dg / 2) ** 2);
    return 12742000 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }
  function hayAlguien(sala, ahora) {
    var presencias = (sala && sala.presencias) || {};
    return Object.keys(presencias).some(function(id){ return enRadio(presencias[id], ahora); });
  }
  function crear(op) {
    var id = "p_" + Math.random().toString(36).slice(2) + "_" + Date.now().toString(36);
    var base = "", estado = "SIN_GPS", ultimoGps = 0, manual = false, consultando = false, detenido = false, tPublicar, tComprobar;
    var contenedor = document.getElementById(op.elemento), texto = document.createElement("span"), boton = document.createElement("button");
    contenedor.appendChild(texto); contenedor.appendChild(boton);
    boton.type = "button"; boton.textContent = "Confirmar que estoy en pista";
    boton.style.cssText = "width:auto;margin-left:6px;padding:5px 8px;background:#ffc107;color:#000;font-size:10px";
    function actual() {
      var vigente = estado === "GPS" && Date.now() - ultimoGps < VIGENCIA;
      return { estado: manual ? "MANUAL" : (vigente ? "GPS" : (estado === "FUERA" && Date.now() - ultimoGps < VIGENCIA ? "FUERA" : "SIN_GPS")), ts: ahoraSrv() };
    }
    function mostrar() {
      var u = actual();
      texto.textContent = u.estado === "GPS" ? "📍 Dentro de 800 m (GPS)" : u.estado === "MANUAL" ? "📍 En pista: confirmado manualmente" : u.estado === "FUERA" ? "📍 Fuera del radio de 800 m" : "⚠️ Ubicación no verificada; comprueba el GPS de pista y los permisos.";
      boton.style.display = u.estado === "SIN_GPS" ? "inline-block" : "none";
      if (op.onCambio) op.onCambio(u);
    }
    boton.onclick = function() {
      if (!confirm("¿Confirmas que este dispositivo está a menos de 800 metros del circuito? La presencia será manual, no verificada por GPS.")) return;
      manual = true; mostrar(); publicar();
    };
    function eliminar(anterior) {
      if (!anterior) return;
      fetch(anterior + "/sala/presencias/" + id + ".json", { method:"DELETE", keepalive:true }).then(function(r){ if (!r.ok) console.error("No se pudo retirar la presencia: HTTP " + r.status); }).catch(function(err){ console.error("No se pudo retirar la presencia:", err); });
    }
    function publicar() {
      if (detenido) return;
      var nuevaBase = op.getBase();
      if (nuevaBase !== base) { eliminar(base); base = nuevaBase; manual = false; estado = "SIN_GPS"; ultimoGps = 0; }
      if (!base) return;
      var u = actual(); u.rol = op.rol;
      fetch(base + "/sala/presencias/" + id + ".json", { method:"PUT", body:JSON.stringify(u) }).then(function(r){
        if (!r.ok) throw new Error("HTTP " + r.status);
      }).catch(function(err){ texto.textContent = "❌ No se pudo sincronizar la presencia: " + err.message; console.error("Presencia:", err); });
      mostrar();
    }
    function comprobar() {
      if (detenido || consultando) return;
      var nuevaBase = op.getBase();
      if (nuevaBase !== base) publicar();
      var gps = op.getGps();
      if (!gps || !Number.isFinite(Number(gps.lat)) || !Number.isFinite(Number(gps.lng)) || gps.lat == null || gps.lng == null || !navigator.geolocation) {
        estado = "SIN_GPS"; mostrar(); return;
      }
      consultando = true;
      var baseConsulta = base, lat = Number(gps.lat), lng = Number(gps.lng);
      navigator.geolocation.getCurrentPosition(function(pos) {
        consultando = false;
        if (detenido || baseConsulta !== op.getBase()) return;
        var gpsActual = op.getGps();
        if (!gpsActual || Number(gpsActual.lat) !== lat || Number(gpsActual.lng) !== lng) { estado = "SIN_GPS"; mostrar(); return; }
        if (!Number.isFinite(pos.coords.latitude) || !Number.isFinite(pos.coords.longitude) || Number(pos.coords.accuracy) > 200) { estado = "SIN_GPS"; mostrar(); publicar(); return; }
        var distanciaActual = distancia({ lat:pos.coords.latitude, lng:pos.coords.longitude }, { lat:lat, lng:lng });
        var anterior = estado;
        estado = distanciaActual <= RADIO ? "GPS" : "FUERA"; ultimoGps = Date.now(); manual = false;
        mostrar(); publicar();
        if (estado === "FUERA" && anterior !== "FUERA" && op.onFuera) op.onFuera();
      }, function() {
        consultando = false;
        if (detenido || baseConsulta !== op.getBase()) return;
        estado = "SIN_GPS"; mostrar(); publicar();
      }, { enableHighAccuracy:true, timeout:10000, maximumAge:5000 });
    }
    function suspender() { detenido = true; eliminar(base); }
    function volver(e) { if (e.persisted) { detenido = false; publicar(); comprobar(); } }
    function visible() { if (document.visibilityState === "visible") { publicar(); comprobar(); } }
    function detener() {
      suspender(); clearInterval(tPublicar); clearInterval(tComprobar);
      window.removeEventListener("pagehide", suspender); window.removeEventListener("pageshow", volver);
      document.removeEventListener("visibilitychange", visible);
    }
    window.addEventListener("pagehide", suspender);
    window.addEventListener("pageshow", volver);
    document.addEventListener("visibilitychange", visible);
    publicar(); comprobar();
    tPublicar = setInterval(publicar, 7000); tComprobar = setInterval(comprobar, 15000);
    return { actual:actual, comprobar:comprobar, detener:detener };
  }
  return { crear:crear, reciente:reciente, enRadio:enRadio, hayAlguien:hayAlguien, distancia:distancia };
})();
