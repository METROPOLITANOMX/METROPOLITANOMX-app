var mxZonaPista = (function() {
  var completa = { top:0, bottom:100, left:0, right:100 };
  function validar(z) {
    return !!z && ["top", "bottom", "left", "right"].every(function(k) {
      return Number.isInteger(z[k]) && z[k] >= 0 && z[k] <= 100;
    }) && z.top < z.bottom && z.left < z.right;
  }
  function copiar(z) { return { top:z.top, bottom:z.bottom, left:z.left, right:z.right }; }
  function clave(circuito) { return circuito ? "mx_zona_pista_v1:" + circuito : "mx_antena_zona_pista_v1"; }
  function leer(circuito) {
    var valor = localStorage.getItem(clave(circuito));
    if (!valor && circuito) valor = localStorage.getItem(clave(""));
    if (!valor) return copiar(completa);
    var zona = JSON.parse(valor);
    if (!validar(zona)) throw new Error("Los bordes guardados no son válidos.");
    return copiar(zona);
  }
  function guardar(circuito, zona) {
    if (!validar(zona)) throw new Error("Los bordes de la zona no son válidos.");
    localStorage.setItem(clave(circuito), JSON.stringify(copiar(zona)));
  }
  function url(circuito) { return FB_ROOT + "/salas/" + encodeURIComponent(circuito) + "/zonaPista.json"; }
  function observar(circuito, recibir, error) {
    var fuente = null, actual = {}, revision = 0, consultando = false, cerrada = false;
    function entregar(valor) {
      if (valor !== null && !validar(valor)) {
        error(new Error("Zona de pista recibida no válida; se utilizará la imagen completa."));
        recibir(copiar(completa));
        return;
      }
      recibir(valor === null ? null : copiar(valor));
    }
    if (typeof _mxRelojDb !== "undefined" && _mxRelojDb) {
      try {
        var referencia = _mxRelojDb.ref().child("mx_pro").child("salas").child(circuito).child("zonaPista");
        var recibirValor = function(snapshot) {
          if (!cerrada) entregar(snapshot.val());
        };
        var recibirError = function(err) {
          if (!cerrada) error(err);
        };
        referencia.on("value", recibirValor, recibirError);
        return {
          close:function() {
            cerrada = true;
            referencia.off("value", recibirValor);
          }
        };
      } catch (err) {
        error(err);
      }
    }
    function consultar() {
      if (cerrada || consultando || (fuente && fuente.readyState === 1)) return;
      consultando = true;
      var anterior = revision;
      mxFetchPublicoConTimeout(url(circuito) + "?t=" + Date.now(), { cache:"no-store" }, 6000)
        .then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function(z) {
          if (cerrada || revision !== anterior) return;
          actual = z || {}; entregar(z);
        }).catch(function(err) { if (!cerrada) error(err); })
        .finally(function() { consultando = false; });
    }
    if (typeof EventSource !== "undefined") {
      try {
        fuente = new EventSource(url(circuito));
        ["put", "patch"].forEach(function(tipo) {
          fuente.addEventListener(tipo, function(ev) {
            try {
              var msg = JSON.parse(ev.data);
              if (!msg || typeof msg.path !== "string") throw new Error("Actualización sin ruta.");
              revision++;
              if (msg.path === "/" && tipo === "put") actual = msg.data || {};
              else applySsePatch(actual, msg.path, msg.data, tipo === "put");
              entregar(Object.keys(actual).length ? actual : null);
            } catch (err) { error(err); }
          });
        });
        ["cancel", "auth_revoked"].forEach(function(tipo) {
          fuente.addEventListener(tipo, function() { error(new Error("Acceso a la zona de pista denegado.")); fuente.close(); });
        });
        fuente.onerror = function() { if (!cerrada) { error(new Error("Conexión de la zona de pista interrumpida.")); consultar(); } };
      } catch (err) { error(err); }
    }
    consultar();
    var timer = setInterval(consultar, 5000);
    return { close:function() { cerrada = true; clearInterval(timer); if (fuente) fuente.close(); } };
  }
  return { validar:validar, copiar:copiar, leer:leer, guardar:guardar, url:url, observar:observar };
})();
