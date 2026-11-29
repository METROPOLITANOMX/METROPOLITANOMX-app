var mxPresencia = (function() {
  var VIGENCIA = 45000;
  function reciente(u, ahora) {
    var edad = Number(ahora) - Number(u && u.ts);
    return !!(u && edad >= -5000 && edad < VIGENCIA);
  }
  function enRadio(u, ahora) { return reciente(u, ahora) && u.estado === "EN_LINEA"; }
  function distancia(a, b) {
    var rad = Math.PI / 180, lat1 = Number(a.lat) * rad, lat2 = Number(b.lat) * rad;
    var dl = (Number(b.lat) - Number(a.lat)) * rad, dg = (Number(b.lng) - Number(a.lng)) * rad;
    var h = Math.min(1, Math.sin(dl / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dg / 2) ** 2);
    return 12742000 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }
  function hayPilotos(pilotos, sala) {
    return Object.keys(pilotos || {}).some(function(id) {
      return !(sala && sala.excluidos && sala.excluidos[id]) && esPilotoActivo(pilotos[id]);
    });
  }
  function crear(op) {
    var detenido = false, contenedor = document.getElementById(op.elemento);
    var texto = document.createElement("span");
    contenedor.appendChild(texto);
    function actual() { return { estado: "EN_LINEA", ts: ahoraSrv() }; }
    function comprobar() {
      if (detenido) return;
      texto.textContent = "ℹ️ Presencia sin control de ubicación";
      if (op.onCambio) op.onCambio(actual());
    }
    function suspender() { detenido = true; }
    function volver(e) { if (e.persisted) { detenido = false; comprobar(); } }
    function detener() {
      detenido = true;
      window.removeEventListener("pagehide", suspender);
      window.removeEventListener("pageshow", volver);
      document.removeEventListener("visibilitychange", visible);
    }
    function visible() { if (document.visibilityState === "visible") comprobar(); }
    window.addEventListener("pagehide", suspender);
    window.addEventListener("pageshow", volver);
    document.addEventListener("visibilitychange", visible);
    comprobar();
    return { actual: actual, comprobar: comprobar, detener: detener };
  }
  return { crear: crear, reciente: reciente, enRadio: enRadio, hayPilotos: hayPilotos, distancia: distancia };
})();
