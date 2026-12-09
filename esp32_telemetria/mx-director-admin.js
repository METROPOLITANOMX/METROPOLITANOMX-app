function mxDirectorFirebaseFetch(url, opciones, tiempoMs) {
  opciones = opciones || {};
  var auth = typeof adminAuth !== "undefined" ? adminAuth :
    (typeof _radioAuth !== "undefined" &&
      (typeof _radioAutenticado === "undefined" || _radioAutenticado) ? _radioAuth : null);
  var demo = typeof mxDemoDireccionSolicitada !== "undefined" && mxDemoDireccionSolicitada;
  var metodo = String(opciones.method || "GET").toUpperCase();
  function pedir() {
    if (demo) return fetch(url, opciones);
    if (auth) return auth.fetch(url, opciones);
    if (metodo !== "GET" && metodo !== "HEAD" &&
        (typeof adminAuth !== "undefined" || typeof _radioAuth !== "undefined")) {
      return Promise.reject(new Error("Inicia sesión con la cuenta Firebase administradora antes de modificar la sala."));
    }
    return fetch(url, opciones);
  }
  var timeout = Number(tiempoMs) || 0;
  if (timeout <= 0 || typeof AbortController === "undefined") return pedir();
  var controller = new AbortController(), agotado = false;
  var solicitud = Object.assign({}, opciones, { signal:controller.signal });
  var authOriginal = auth;
  function pedirConTimeout() {
    if (demo) return fetch(url, solicitud);
    if (authOriginal) return authOriginal.fetch(url, solicitud);
    if (metodo !== "GET" && metodo !== "HEAD" &&
        (typeof adminAuth !== "undefined" || typeof _radioAuth !== "undefined")) {
      return Promise.reject(new Error("Inicia sesión con la cuenta Firebase administradora antes de modificar la sala."));
    }
    return fetch(url, solicitud);
  }
  var timer = setTimeout(function() { agotado = true; controller.abort(); }, timeout);
  return pedirConTimeout().catch(function(err) {
    if (!agotado) throw err;
    var error = new Error("Sin respuesta tras " + Math.ceil(timeout / 1000) + " s");
    error.name = "TimeoutError";
    throw error;
  }).finally(function() { clearTimeout(timer); });
}
function fbDirectorAdminJson(url, opciones) {
  return mxDirectorFirebaseFetch(url, opciones).then(function(res) {
    return res.json().catch(function() {
      if (res.ok) throw new Error("Respuesta de Firebase no válida.");
      return null;
    }).then(function(datos) {
      if (res.ok) return datos;
      var error = new Error("Firebase HTTP " + res.status + (datos && datos.error ? ": " + datos.error : ""));
      error.status = res.status;
      throw error;
    });
  });
}
function verificarClaveDir(clv) {
  return hashTxt(clv).then(function(h) {
    return mxAuthAnonimo.fetch(FB_ROOT + "/config/dirHash.json").then(function(res) {
      if (!res.ok) throw new Error("No se pudo consultar la clave de Dirección (HTTP " + res.status + ").");
      return res.json();
    }).then(function(srvHash) {
      return srvHash ? h === srvHash : clv.split("").map(function(c){ return c.charCodeAt(0) ^ 7; }).join("-") === "53-55-53-49";
    });
  });
}
function comprobarBloqueoUnicoYArrancar() {
  fbDirectorAdminJson(FB + "/sala.json").then(function(s) {
    s = s || {};
    if (s.dirSession && s.dirSession !== dirSessionId && s.dirTs && Math.abs(ahoraSrv() - Number(s.dirTs)) < 20000) document.getElementById("modalDirOcupado").style.display = "flex";
    else iniciarDirector();
  }).catch(function(err) {
    console.error("No se pudo comprobar la sesión de Dirección:", err);
    var msg = document.getElementById("msgAdminDatos") || document.getElementById("monitorError");
    if (msg) msg.textContent = "No se pudo comprobar la sesión de Dirección: " + (err.message || "error");
  });
}
function validarAccesoDirModal() {
  var clv = document.getElementById("inpClvDirAuth").value.trim(), msg = document.getElementById("msgAuthDir");
  if (!clv) { msg.style.color = "#ff4d5e"; msg.textContent = "Introduce la clave"; return; }
  verificarClaveDir(clv).then(function(ok) {
    if (!ok) { msg.style.color = "#ff4d5e"; msg.textContent = "Clave incorrecta"; return; }
    localStorage.setItem("mxp_dir_ok", "1"); esDirOk = true; document.getElementById("modalAuthDir").style.display = "none"; comprobarBloqueoUnicoYArrancar();
  }).catch(function(err) {
    msg.style.color = "#ff4d5e";
    msg.textContent = "No se pudo verificar el acceso: " + (err.message || "error");
  });
}
function forzarRelevoDir() {
  var clv = document.getElementById("inpClvRelevo").value.trim(), msg = document.getElementById("msgRelevoDir");
  if (!clv) { msg.style.color = "#ff4d5e"; msg.textContent = "Introduce la clave"; return; }
  verificarClaveDir(clv).then(function(ok) {
    if (!ok) { msg.style.color = "#ff4d5e"; msg.textContent = "Clave incorrecta"; return; }
    document.getElementById("modalDirOcupado").style.display = "none"; iniciarDirector();
  }).catch(function(err) {
    msg.style.color = "#ff4d5e";
    msg.textContent = "No se pudo verificar el acceso: " + (err.message || "error");
  });
}

function filaCuentaHtml(k, u) {
  var nom = u.nombre || k;
  return "<div class='fila'><span><b>" + esc(nom) + "</b> (" + esc(u.rol || "PILOTO") + ") " + (u.bloqueado ? "⛔" : "✅") + "</span>" +
    "<div><button onclick=\"vibrar();bloqCta('" + esc(k) + "'," + (!u.bloqueado) + ",'" + esc(nom) + "')\" style='background:" + (u.bloqueado ? "#20c997" : "#ffc107") + ";color:#000;padding:4px 7px;font-size:10px;margin-right:3px'>" + (u.bloqueado ? "Activar" : "Bloquear") + "</button>" +
    "<button onclick=\"vibrar();delCta('" + esc(k) + "','" + esc(nom) + "')\" style='background:#dc3545;color:#fff;padding:4px 7px;font-size:10px'>Borrar</button></div></div>";
}
function cargarCuentasDir(toggle) {
  var bx = document.getElementById("boxCuentasDir");
  if (toggle) bx.style.display = (bx.style.display === "block") ? "none" : "block";
  if (bx.style.display === "none") return;
  var lst = document.getElementById("listaCuentasIdx"); lst.innerHTML = "<div style='color:#888'>Cargando...</div>";
  fbDirectorAdminJson(FB_ROOT + "/cuentas_idx.json?t=" + Date.now()).then(function(ct) {
    if (!ct) { lst.innerHTML = "<div style='color:#888'>Sin cuentas indexadas. Usa el buscador arriba para cuentas antiguas.</div>"; return; }
    lst.innerHTML = Object.keys(ct).map(function(k){ return ct[k] ? filaCuentaHtml(k, ct[k]) : ""; }).join("");
  }).catch(function(err){ console.error("No se pudieron cargar las cuentas:", err); lst.innerHTML = "<div style='color:#ff4d5e'>Error cargando cuentas: " + esc(err.message || "error") + "</div>"; });
}
function buscarCuentaDir() {
  var nom = document.getElementById("inpBuscarCta").value.trim(), k = nom.toLowerCase().replace(/[^a-z0-9]/g, ""), res = document.getElementById("resBuscarCta");
  if (!k) { res.innerHTML = ""; return; }
  res.innerHTML = "<div style='color:#888'>Buscando...</div>";
  fbDirectorAdminJson(FB_ROOT + "/cuentas/" + encodeURIComponent(k) + ".json").then(function(u) {
    if (!u) { res.innerHTML = "<div style='color:#ff4d5e;font-size:11px'>No existe la cuenta '" + esc(nom) + "'</div>"; return; }
    fbDirectorAdminJson(FB_ROOT + "/cuentas_idx/" + encodeURIComponent(k) + ".json", { method: "PUT", body: JSON.stringify({ nombre: u.nombre || nom, rol: u.rol || "PILOTO", bloqueado: !!u.bloqueado, ultAcceso: u.ultAcceso || 0 }) }).catch(function(err) {
      console.error("No se pudo reparar el índice de cuenta:", err);
    });
    res.innerHTML = "<div style='color:#0dcaf0;font-size:10px;margin-bottom:3px'>Resultado directo:</div>" + filaCuentaHtml(k, u);
  }).catch(function(err){ console.error("No se pudo buscar la cuenta:", err); res.innerHTML = "<div style='color:#ff4d5e'>Error buscando: " + esc(err.message || "error") + "</div>"; });
}
function bloqCta(k, st, nom) {
  if (!confirm("¿Seguro que quieres " + (st ? "BLOQUEAR" : "REACTIVAR") + " la cuenta de " + (nom || k) + "?")) return;
  Promise.all([
    fbDirectorAdminJson(FB_ROOT + "/cuentas_idx/" + encodeURIComponent(k) + ".json", { method: "PATCH", body: JSON.stringify({ bloqueado: st }) }),
    fbDirectorAdminJson(FB_ROOT + "/cuentas/" + encodeURIComponent(k) + ".json", { method: "PATCH", body: JSON.stringify({ bloqueado: st }) })
  ]).then(function(){ cargarCuentasDir(false); if (document.getElementById("inpBuscarCta").value) buscarCuentaDir(); }).catch(function(err) {
    console.error("No se pudo cambiar el bloqueo de la cuenta:", err);
    alert("No se pudo cambiar el bloqueo de la cuenta: " + (err.message || "error"));
  });
}
function delCta(k, nom) {
  if (!confirm("⚠️ ¿Seguro que quieres BORRAR DEFINITIVAMENTE la cuenta de " + (nom || k) + "? No podra recuperarla.")) return;
  Promise.all([
    fbDirectorAdminJson(FB_ROOT + "/cuentas_idx/" + encodeURIComponent(k) + ".json", { method: "DELETE" }),
    fbDirectorAdminJson(FB_ROOT + "/cuentas/" + encodeURIComponent(k) + ".json", { method: "DELETE" }),
    fbDirectorAdminJson(FB + "/pilotos/" + encodeURIComponent(k) + ".json", { method: "DELETE" })
  ]).then(function(){ document.getElementById("resBuscarCta").innerHTML = ""; cargarCuentasDir(false); }).catch(function(err) {
    console.error("No se pudo borrar la cuenta:", err);
    alert("No se pudo borrar la cuenta: " + (err.message || "error"));
  });
}

function guardarGpsPista() {
  if (!navigator.geolocation) { alert("Este dispositivo no permite obtener la ubicación GPS."); return; }
  navigator.geolocation.getCurrentPosition(function(p) {
    if (!Number.isFinite(p.coords.latitude) || !Number.isFinite(p.coords.longitude) || Number(p.coords.accuracy) > 200) { alert("La ubicación es imprecisa. Acércate al circuito y vuelve a intentarlo."); return; }
    fbDirectorAdminJson(FB + "/sala/gps.json", { method: "PUT", body: JSON.stringify({ lat: p.coords.latitude, lng: p.coords.longitude }) })
      .then(function(){ alert("GPS de pista guardado ✓"); })
      .catch(function(err){ console.error("No se pudo guardar el GPS de pista:", err); alert("No se pudo guardar el GPS de pista: " + err.message); });
  }, function(err){ alert("No se pudo obtener el GPS de pista: " + err.message); }, { enableHighAccuracy:true, timeout:10000, maximumAge:0 });
}
function verReportesDir() {
  var bx = document.getElementById("boxRepDir"); bx.style.display = (bx.style.display === "block") ? "none" : "block"; if (bx.style.display === "none") return;
  fbDirectorAdminJson(FB_ROOT + "/reportes.json").then(function(rp) {
    if (!rp) { bx.innerHTML = "<div style='color:#888'>Sin reportes ✓</div>"; return; }
    bx.innerHTML = Object.keys(rp).reverse().map(function(k){ var x = rp[k]; return "<div class='fila'><div><b style='color:#ffc107'>" + esc(x.autor) + "</b> (" + esc(x.fecha) + ")<br>" + esc(x.texto) + "</div><button onclick=\"vibrar();delRepDir('" + esc(k) + "')\" style='background:#dc3545;color:#fff;padding:4px 7px;font-size:10px'>OK</button></div>"; }).join("");
  }).catch(function(err){ console.error("No se pudieron cargar los reportes:", err); bx.innerHTML = "<div style='color:#ff4d5e'>Error: " + esc(err.message || "error") + "</div>"; });
}
function delRepDir(k) {
  fbDirectorAdminJson(FB_ROOT + "/reportes/" + encodeURIComponent(k) + ".json", { method: "DELETE" })
    .then(verReportesDir).catch(function(err) {
      console.error("No se pudo eliminar el reporte:", err);
      alert("No se pudo eliminar el reporte: " + (err.message || "error"));
    });
}
function cargarVisitasDir() {
  var bx = document.getElementById("boxClubDir"); bx.style.display = (bx.style.display === "block") ? "none" : "block"; if (bx.style.display === "none") return;
  fbDirectorAdminJson(FB_ROOT + "/visitas.json").then(function(vs) {
    vs = vs || {}; var ks = Object.keys(vs).sort(function(a,b){return (Number(vs[b].ts)||0)-(Number(vs[a].ts)||0) || b.localeCompare(a);}).slice(0, 15);
    bx.innerHTML = "<div style='color:#0dcaf0;margin-bottom:6px'>Visitas: <b>" + Object.keys(vs).length + "</b></div>" + ks.map(function(vk){ var v = vs[vk]; return "<div style='font-size:10px;color:#aaa;border-bottom:1px solid #222;padding:4px 0'>" + esc(v.fecha) + " — <b>" + esc(v.nom) + "</b> (" + esc(v.rol) + ")</div>"; }).join("");
  }).catch(function(err){ console.error("No se pudieron cargar las visitas:", err); bx.innerHTML = "<div style='color:#ff4d5e'>Error: " + esc(err.message || "error") + "</div>"; });
}
function cambiarClaveDir() {
  var nw = document.getElementById("inpNuevaClaveDir").value.trim(); if (nw.length < 4) { alert("Usa al menos 4 caracteres."); return; }
  hashTxt(nw).then(function(h){ return fbDirectorAdminJson(FB_ROOT + "/config/dirHash.json", { method: "PUT", body: JSON.stringify(h) }); })
    .then(function(){ document.getElementById("inpNuevaClaveDir").value = ""; alert("🔐 Clave actualizada SHA-256 ✓"); })
    .catch(function(err){ alert("No se pudo actualizar la clave: " + (err.message || "error")); });
}