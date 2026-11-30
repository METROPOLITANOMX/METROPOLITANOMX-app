function mxBorrarRegionFoto(raw, mask, ancho, alto, sx, sy, tolerancia) {
  var inicio = sy * ancho + sx, k0 = inicio * 4, r = raw[k0], g = raw[k0 + 1], b = raw[k0 + 2];
  var visitado = new Uint8Array(ancho * alto), cola = new Int32Array(ancho * alto), fin = 0;
  cola[fin++] = inicio; visitado[inicio] = 1;
  while (fin) {
    var p = cola[--fin], k = p * 4;
    if (Math.abs(raw[k] - r) + Math.abs(raw[k + 1] - g) + Math.abs(raw[k + 2] - b) > tolerancia) continue;
    mask[p] = 0;
    var x = p % ancho, y = Math.floor(p / ancho);
    if (x > 0 && !visitado[p - 1]) { visitado[p - 1] = 1; cola[fin++] = p - 1; }
    if (x < ancho - 1 && !visitado[p + 1]) { visitado[p + 1] = 1; cola[fin++] = p + 1; }
    if (y > 0 && !visitado[p - ancho]) { visitado[p - ancho] = 1; cola[fin++] = p - ancho; }
    if (y < alto - 1 && !visitado[p + ancho]) { visitado[p + ancho] = 1; cola[fin++] = p + ancho; }
  }
}
var mxGar = (function() {
  var _s = { cfg: {}, motos: [], idx: 0, cols: [], hist: [] };
  var _stFoto = null, _slotFoto = 0, _edicionFoto = null, _syncSetup = 0, _colaNube = Promise.resolve(), _estadoSetup = "";

  function loadLocal() {
    try { _s.motos = JSON.parse(localStorage.getItem("mxp_gar_" + _s.cfg.uid) || "[]"); } catch (e) { _s.motos = []; }
    try { _s.hist = JSON.parse(localStorage.getItem("mxp_hist_" + _s.cfg.uid) || "[]"); } catch (e) { _s.hist = []; }
    if (!_s.motos.length) _s.motos = [{ modelo: "Losi Promoto-MX", dorsal: "1", disc: "MX", colores: [], fotos: ["", "", "", ""], vtas: 0, setup: {} }];
    var antes = JSON.stringify(_s.motos);
    _s.motos.forEach(migrarReglajesLosi);
    if (JSON.stringify(_s.motos) !== antes) saveMotos();
  }
  function saveMotos() {
    try { localStorage.setItem("mxp_gar_" + _s.cfg.uid, JSON.stringify(_s.motos)); return true; }
    catch (e) { alert("Memoria del movil llena. Borra alguna foto para poder guardar."); return false; }
  }
  function saveHist() {
    try { localStorage.setItem("mxp_hist_" + _s.cfg.uid, JSON.stringify(_s.hist)); } catch (e) {}
  }

  function injectUI() {
    var sg = document.getElementById(_s.cfg.garId || "slotGaraje");
    if (sg) {
      sg.innerHTML =
        '<div class="card" style="border-color:#20c997">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">' +
            '<b style="color:#ffc107;font-size:13px">🏍️ MI MOTO ACTIVA EN PISTA</b>' +
            '<button onclick="vibrar();mxGar.nuevaMoto()" style="background:linear-gradient(180deg,#4be5b6,#12b886);color:#000;padding:6px 9px;font-size:10px">+ NUEVA MOTO</button>' +
          '</div>' +
          (_s.cfg.allowEditNom ? '<div><label style="font-size:10px;color:#0dcaf0">NOMBRE EN PARRILLA</label><input id="gNomPil" placeholder="Nombre Piloto"></div>' : '') +
          '<select id="selMotoGar" onchange="mxGar.cambiarMoto(this.value)"></select>' +
          '<div class="setup-tools"><button onclick="mxGar.actualizarMotos()">🔄 ACTUALIZAR TODAS MIS MOTOS AL FORMATO PRO</button><label for="selClonarSetup">Copiar reglajes desde</label><select id="selClonarSetup"></select><button onclick="mxGar.clonarSetup()">📋 CLONAR SETUP DE OTRA MOTO</button></div>' +
          '<div id="escenaGaraje"></div>' +
          '<div class="grid2"><div><label style="font-size:10px;color:#aaa">MODELO</label><input id="gMod" placeholder="Losi Promoto-MX"></div><div><label style="font-size:10px;color:#aaa">DORSAL</label><input id="gDor" placeholder="46"></div></div>' +
          '<div style="font-size:11px;color:#0dcaf0;font-weight:bold;margin:4px 0 6px">📸 GALERIA DE TU MOTO (4 FOTOS EN DIRECTO)</div>' +
          '<div id="gridFotosGar" class="grid4"></div>' +
          '<div class="box-sub" style="font-size:11px">La foto de tu moto es privada hasta que la publiques para podios. Al publicarla será visible para Dirección y quienes consulten los datos del circuito; una imagen ya descargada no se puede retirar.' +
            '<div class="grid2"><button id="btnFotoPodio" onclick="mxGar.publicarFotoPodio()" style="font-size:10px">AUTORIZAR FOTO PARA PODIOS</button><button id="btnRetirarFotoPodio" onclick="mxGar.retirarFotoPodio()" style="font-size:10px;background:#333;color:#fff">RETIRAR FOTO PUBLICADA</button></div><div id="estadoFotoPodio"></div></div>' +
          '<div class="box-sub" style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
            '<div style="font-size:11px">Firma Antena: <b id="lblFirmaGar" style="color:#ff4d5e">PENDIENTE</b><div id="muestrasGar" style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px"></div></div>' +
            '<button onclick="vibrar();mxGar.abrirCapColor()" style="background:linear-gradient(180deg,#339af0,#1c7ed6);color:#fff;font-size:10px;white-space:nowrap">📷 CAPTURAR COLORES</button>' +
          '</div>' +
          '<div id="boxCapGar" style="display:none;background:#1a1d24;border:2px solid #0dcaf0;border-radius:10px;padding:10px;margin-bottom:10px">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><span id="txtPasoCap" style="font-size:11px;color:#ffc107;font-weight:bold">PASO 1 DE 2: ENFOCA TU MOTO EN DIRECTO</span><button onclick="vibrar();mxGar.cerrarCapColor()" style="background:#333;color:#fff;padding:4px 8px;font-size:10px">✕</button></div>' +
            '<div style="font-size:10px;color:#0dcaf0;background:#101820;border:1px solid #1c3b57;border-radius:6px;padding:6px;margin-bottom:6px">💡 <b>Consejo:</b> Buena luz y colores vivos en casco/carenado ofrecen la maxima precision frente al suelo y sombras.</div>' +
            '<div id="visorVivoCol" class="cam-visor" style="height:195px"><video id="vidGarCol" autoplay playsinline muted></video><div class="cam-guia"></div><div class="cam-div"></div></div>' +
            '<div id="boxRecorteMagico" style="display:none;margin-bottom:8px">' +
              '<div id="lblCalidadFrame" style="font-size:11px;font-weight:bold;margin-bottom:4px"></div>' +
              '<div style="font-size:10px;color:#ffc107;margin-bottom:4px">🪄 <b>VARITA MÁGICA:</b> Toca el fondo sobrante para borrarlo</div>' +
              '<canvas id="cnvCapEdit" width="240" height="160" class="checker" style="width:100%;max-width:300px;border-radius:8px;border:2px solid #ffc107;cursor:crosshair;touch-action:none"></canvas>' +
              '<div style="display:flex;align-items:center;gap:5px;margin-top:6px"><span style="font-size:10px;color:#aaa">Fondo:</span><button class="btn-step" onclick="mxGar.stepBgTol(-4)">-</button><input id="rngBgTol" type="range" min="15" max="75" value="38" oninput="mxGar.reaplicarRecorte()" style="margin:0;flex:1"><button class="btn-step" onclick="mxGar.stepBgTol(4)">+</button><button onclick="vibrar();mxGar.deshacer()" style="background:#333;color:#fff;padding:5px 8px;font-size:10px">↩️</button></div>' +
              '<div class="grid2" style="margin-top:6px"><button onclick="vibrar(25);mxGar.extraerColores()" style="background:linear-gradient(180deg,#4be5b6,#12b886);color:#000;font-size:11px">✅ EXTRAER COLORES</button><button onclick="vibrar();mxGar.volverCam()" style="background:#2b2b2b;color:#fff;font-size:11px">📷 REPETIR</button></div>' +
            '</div>' +
            '<button id="btnSnapCol" onclick="vibrar(25);mxGar.capturarYRecortar()" style="width:100%;background:linear-gradient(180deg,#3bc9db,#0dcaf0);color:#000;margin-bottom:8px">📸 CAPTURAR Y RECORTAR FONDO</button>' +
            '<div style="font-size:10px;color:#aaa;margin-bottom:4px">Paleta rapida colores MX vivos (SUP casco / INF moto):</div>' +
            '<div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px;align-items:center">' +
              '<button onclick="vibrar();mxGar.addCol(235,25,25,\'INF\')" title="Rojo" style="background:#eb1919;width:28px;height:26px;padding:0"></button>' +
              '<button onclick="vibrar();mxGar.addCol(255,115,0,\'INF\')" title="Naranja" style="background:#ff7300;width:28px;height:26px;padding:0"></button>' +
              '<button onclick="vibrar();mxGar.addCol(255,230,0,\'SUP\')" title="Amarillo" style="background:#ffe600;width:28px;height:26px;padding:0"></button>' +
              '<button onclick="vibrar();mxGar.addCol(0,210,85,\'INF\')" title="Verde" style="background:#00d255;width:28px;height:26px;padding:0"></button>' +
              '<button onclick="vibrar();mxGar.addCol(20,110,255,\'INF\')" title="Azul" style="background:#146eff;width:28px;height:26px;padding:0"></button>' +
              '<button onclick="vibrar();mxGar.addCol(255,20,147,\'SUP\')" title="Magenta Fluor" style="background:#ff1493;width:28px;height:26px;padding:0"></button>' +
              '<button onclick="vibrar();mxGar.addCol(0,229,255,\'SUP\')" title="Cian" style="background:#00e5ff;width:28px;height:26px;padding:0"></button>' +
              '<button onclick="vibrar();mxGar.limpiarCols()" style="background:#dc3545;color:#fff;padding:5px 8px;font-size:10px">Limpiar</button>' +
            '</div>' +
            '<button onclick="vibrar(25);mxGar.guardarFirma()" style="width:100%;background:linear-gradient(180deg,#4be5b6,#12b886);color:#000;font-size:11px">💾 GUARDAR FIRMA EN NUBE</button>' +
          '</div>' +
          '<b style="color:#0dcaf0;font-size:11px">🔧 FICHA TÉCNICA DE REGLAJES</b>' +
          '<p class="setup-notice">Los valores iniciales son una plantilla de referencia: comprueba tu moto y ESC. La app no los mide ni programa. Al guardar, reglajes y notas son visibles en el circuito. Guarda antes de compartir o publicar.</p>' +
          mxFichaFormulario() +
          '<details id="setupAnterior" class="setup-group"><summary>Reglajes anteriores conservados</summary><div class="grid2 setup-fields">' +
            '<input id="gTerr" placeholder="Terreno (Seco / Agarre)"><input id="gHorq" placeholder="Horquilla (ej. 50wt)">' +
            '<input id="gAmort" placeholder="Amortiguador (ej. 35wt)"><input id="gDes" placeholder="Piñon/Corona (12T/40T)">' +
            '<input id="gNeum" placeholder="Neumaticos (MX53)"><input id="gGyroLegacy" placeholder="MS6X (ej. 60% / Dirt)">' +
          '</div></details><div id="gEstadoSetup" role="status" aria-live="polite"></div>' +
          '<div style="display:flex;gap:6px;margin-bottom:6px">' +
            '<button onclick="vibrar(25);mxGar.guardarMoto()" style="flex:2;background:linear-gradient(180deg,#ffe066,#f59f00);color:#000">💾 GUARDAR MOTO</button>' +
          '</div>' +
          '<button onclick="vibrar();mxGar.compartirWa()" class="setup-share-button">📲 COMPARTIR FICHA EN WHATSAPP</button>' +
          '<button onclick="vibrar(25);mxGar.publicarPaddock()" style="width:100%;background:linear-gradient(180deg,#845ef7,#5f3dc4);color:#fff;font-size:11px">🌍 PUBLICAR EN PADDOCK MUNDIAL</button>' +
          '<div id="infoDesgasteGar" style="margin-top:8px;font-size:11px;color:#aaa;background:#101218;padding:7px;border-radius:7px"></div>' +
        '</div>';
    }
    var st = document.getElementById(_s.cfg.tiemposId || "slotTiempos");
    if (st) {
      st.innerHTML =
        '<div class="card tiempos-card">' +
          '<div class="tiempos-heading"><div><b>⏱️ TIEMPOS Y PROGRESO</b><div class="tiempos-subtitle">Tus vueltas y resultados del circuito</div></div></div>' +
          '<div class="grid4 tiempos-metrics">' +
            '<div class="stat"><div>MEJOR VUELTA</div><b id="stMejor" class="tiempos-value">--</b></div>' +
            '<div class="stat"><div>REGULARIDAD</div><b id="stReg" class="tiempos-value">--%</b></div>' +
            '<div class="stat"><div>VUELTAS</div><b id="stVtas" class="tiempos-value">0</b></div>' +
            '<div class="stat"><div>RANGO</div><b id="stRango" class="tiempos-value">ROOKIE</b></div>' +
          '</div>' +
          '<section class="tiempos-section">' +
            '<h3>⏱️ PARCIALES DE SECTORES</h3>' +
            '<div id="listaParcialesPiloto" class="tiempos-list"></div>' +
          '</section>' +
          '<section class="tiempos-section">' +
            '<h3>🏆 CAMPEONATO DEL DÍA</h3>' +
            '<div id="boxCampDia" class="tiempos-list"></div>' +
            '<button onclick="mxGar.podioManga()">📸 COMPARTIR CLASIFICACIÓN / PODIO DE MANGA</button><div id="podioMangaTiempos" role="status"></div>' +
          '</section>' +
          '<section class="tiempos-section">' +
            '<h3>⚔️ COMPARAR CON OTRO PILOTO</h3>' +
            '<select id="selRivalDuelo" aria-label="Elegir piloto para comparar" onchange="mxGar.pintarDuelo()"></select>' +
            '<div id="boxDuelo" class="tiempos-duelo"></div>' +
          '</section>' +
          '<section class="tiempos-section">' +
            '<h3>📅 HISTORIAL DE VUELTAS</h3>' +
            '<div id="listaDiasHist" class="tiempos-list"></div>' +
          '</section>' +
        '</div>';
    }
    if (!document.getElementById("modalCamFoto")) {
      var wrap = document.createElement("div");
      wrap.innerHTML = '<div id="modalCamFoto" class="cam-modal"><div class="cam-box" style="text-align:center"><div id="titCamFoto" style="font-size:13px;font-weight:bold;color:#0dcaf0;margin-bottom:8px">📷 FOTO DE TU MOTO</div><div class="cam-visor"><video id="vidGarFoto" autoplay playsinline muted></video></div><div class="grid2"><button onclick="vibrar(25);mxGar.capturarFoto()" style="background:linear-gradient(180deg,#4be5b6,#12b886);color:#000">📸 HACER FOTO</button><button onclick="vibrar();mxGar.cerrarCamFoto()" style="background:linear-gradient(180deg,#ff6b6b,#e03131);color:#fff">CANCELAR</button></div></div></div>';
      document.body.appendChild(wrap);
    }
    if (!document.getElementById("modalRecorteFoto")) {
      var editor = document.createElement("div");
      editor.innerHTML = '<div id="modalRecorteFoto" class="cam-modal"><div class="cam-box foto-editor">' +
        '<b>🪄 RECORTAR FOTO DEL SHOWROOM</b><p>Toca el fondo para borrarlo. El recorte automático es orientativo: revisa la moto y el piloto antes de guardar.</p>' +
        '<canvas id="canvasRecorteFoto" width="480" height="320" class="checker" onpointerdown="mxGar.varitaFoto(event)" aria-label="Foto: toca el fondo para borrarlo"></canvas>' +
        '<label for="toleranciaFoto">Sensibilidad de la varita</label><input id="toleranciaFoto" type="range" min="0" max="100" value="24">' +
        '<div class="grid2"><button onclick="mxGar.autoRecorteFoto()">🪄 RECORTE AUTOMÁTICO</button><button onclick="mxGar.deshacerRecorteFoto()">↩️ DESHACER</button>' +
        '<button onclick="mxGar.restaurarRecorteFoto()">RESTAURAR ORIGINAL</button><button onclick="mxGar.cerrarRecorteFoto()">CANCELAR</button></div>' +
        '<button class="foto-editor-save" onclick="mxGar.guardarRecorteFoto()">💾 GUARDAR PARA SHOWROOM</button>' +
        '<div id="estadoRecorteFoto" role="status" aria-live="polite"></div></div></div>';
      document.body.appendChild(editor);
    }
  }

  function pintarRecorteFoto() {
    if (!_edicionFoto || !_edicionFoto.raw) return;
    var cv = document.getElementById("canvasRecorteFoto"), cx = cv.getContext("2d");
    var imagen = cx.createImageData(cv.width, cv.height);
    imagen.data.set(_edicionFoto.raw);
    for (var i = 0; i < _edicionFoto.mask.length; i++) if (!_edicionFoto.mask[i]) imagen.data[i * 4 + 3] = 0;
    cx.putImageData(imagen, 0, 0);
  }
  function recordarRecorteFoto() {
    _edicionFoto.undo.push(new Uint8Array(_edicionFoto.mask));
    if (_edicionFoto.undo.length > 8) _edicionFoto.undo.shift();
  }
  function pintarFotos() {
    var m = _s.motos[_s.idx] || _s.motos[0], fts = Array.isArray(m.fotos) ? m.fotos : ["", "", "", ""], nom = ["LADO IZQ", "LADO DER", "FRONTAL", "DETALLE"];
    var escena = document.getElementById("escenaGaraje");
    if (escena) escena.innerHTML = mxHangarHtml(m, mxFotoHangar(m));
    if (_s.cfg.onGarageChange) _s.cfg.onGarageChange();
    document.getElementById("gridFotosGar").innerHTML = [0, 1, 2, 3].map(function(i) {
      if (fts[i]) return '<div class="foto-slot" onclick="vibrar();mxGar.abrirCamFoto(' + i + ')"><img src="' + fts[i] + '" alt="Foto"><button class="foto-del" onclick="event.stopPropagation();vibrar();mxGar.borrarFoto(' + i + ')">✕</button><button class="foto-crop" onclick="event.stopPropagation();mxGar.abrirEditorFoto(' + i + ')">🪄 RECORTAR</button><div class="foto-lbl">' + nom[i] + '</div></div>';
      return '<div class="foto-slot" onclick="vibrar();mxGar.abrirCamFoto(' + i + ')"><div style="font-size:22px">📷</div><div>FOTO ' + (i + 1) + ' (' + nom[i] + ')</div></div>';
    }).join("");
  }

  function pintarMuestras() {
    var ok = _s.cols.length > 0, lbl = document.getElementById("lblFirmaGar");
    lbl.textContent = ok ? ("OK ✓ (" + _s.cols.length + " tonos)") : "PENDIENTE";
    lbl.style.color = ok ? "#20c997" : "#ff4d5e";
    document.getElementById("muestrasGar").innerHTML = _s.cols.map(function(c) {
      return '<span title="' + esc(c.zona || "CAR") + '" style="width:20px;height:20px;border-radius:4px;border:1px solid #fff;background:' + c.hex + '"></span>';
    }).join("");
  }

  function setupTxt(m) {
    var st = (m && m.setup) || {};
    var f = st.ficha || {};
    return [st.terr, st.horq, st.amort, st.des, st.neum, st.gyro ? ("MS6X " + st.gyro) : "",
      f.terreno, f.aceiteDel, f.aceiteTras, [f.pinon, f.corona].filter(Boolean).join("/"), f.dibujoDel, f.dibujoTras,
      f.ganancia !== undefined && f.ganancia !== "" ? ("MS6X " + f.ganancia + "%") : ""].filter(Boolean).join(" • ") || (st.ficha ? "Sin especificar" : "Setup de serie");
  }

  return {
    _s: _s, _setupTxt: setupTxt, _pintarMuestras: pintarMuestras, _saveMotos: saveMotos, _saveHist: saveHist,
    init: function(cfg) {
      _s.cfg = cfg || {};
      loadLocal();
      injectUI();
      if (this._initColor) this._initColor();
      if (this._initTiempos) this._initTiempos();
      this.actualizarRango();
      this.pintarGaraje();
    },
    getDorsal: function() { return (_s.motos[_s.idx] && _s.motos[_s.idx].dorsal) || "1"; },
    actualizarRango: function() {
      var tot = _s.hist.reduce(function(s, d){ return s + (d.vtas ? d.vtas.length : 0); }, 0);
      var rng = tot >= 400 ? "LEYENDA MX" : (tot >= 150 ? "PRO RIDER" : (tot >= 50 ? "AMATEUR" : "ROOKIE"));
      ["badgeRango", "badgeRangoDir"].forEach(function(id){ var el = document.getElementById(id); if (el) el.textContent = rng; });
      return { tot: tot, rng: rng };
    },
    pintarGaraje: function() {
      var s = document.getElementById("selMotoGar"); if (!s) return;
      s.innerHTML = _s.motos.map(function(m, i){ return '<option value="' + i + '"' + (i === _s.idx ? ' selected' : '') + '>' + esc(m.modelo) + ' (#' + esc(m.dorsal || '--') + ')</option>'; }).join("");
      var m = migrarReglajesLosi(_s.motos[_s.idx] || _s.motos[0]), st = m.setup;
      var clonar = document.getElementById("selClonarSetup");
      if (clonar) clonar.innerHTML = _s.motos.map(function(b, i){ return i === _s.idx ? "" : '<option value="' + i + '">' + esc(b.modelo || "Moto") + ' (#' + esc(b.dorsal || "--") + ')</option>'; }).join("");
      if (!Array.isArray(m.fotos)) m.fotos = ["", "", "", ""];
      var gn = document.getElementById("gNomPil"); if (gn) gn.value = _s.cfg.getNom();
      mxFichaPintar(m);
      document.getElementById("gMod").value = m.modelo || "";
      document.getElementById("gDor").value = m.dorsal || "";
      var bd = document.getElementById("badgeDor"); if (bd) { bd.textContent = "#" + (m.dorsal || "--"); bd.className = "mx-plate" + (m.disc === "SM" ? " sm" : ""); }
      document.getElementById("gTerr").value = st.terr || "";
      document.getElementById("gHorq").value = st.horq || "";
      document.getElementById("gAmort").value = st.amort || "";
      document.getElementById("gDes").value = st.des || "";
      document.getElementById("gNeum").value = st.neum || "";
      document.getElementById("gGyroLegacy").value = st.gyro || "";
      document.getElementById("setupAnterior").style.display = MX_SETUP_ANTERIOR.some(function(c){ return !!st[c[0]]; }) ? "" : "none";
      document.getElementById("gEstadoSetup").textContent = _estadoSetup;
      _s.cols = Array.isArray(m.colores) ? m.colores.slice() : [];
      pintarFotos(); pintarMuestras();
      var vt = m.vtas || 0;
      document.getElementById("infoDesgasteGar").innerHTML = "Uso acumulado: <b>" + vt + " vueltas</b> (~" + (vt * 0.45 / 60).toFixed(1) + "h) • Cadena: " + vt + "/40v • MS6X: " + vt + "/100v";
    },
    cambiarMoto: function(ix) { _s.idx = Number(ix) || 0; this.pintarGaraje(); this.subirNube(); },
    nuevaMoto: function() {
      var mod = prompt("Modelo de la moto:", "Losi Promoto-MX"); if (!mod) return;
      var dor = prompt("Numero de dorsal:", "46") || "1";
      _s.motos.push(migrarReglajesLosi({ modelo: mod.trim(), dorsal: dor.trim(), disc: "MX", colores: [], fotos: ["", "", "", ""], vtas: 0, setup: {} }));
      _s.idx = _s.motos.length - 1; this.pintarGaraje(); this.guardarMoto();
    },
    actualizarMotos: function() {
      var copia = JSON.stringify(_s.motos);
      _s.motos.forEach(migrarReglajesLosi);
      if (!saveMotos()) { _s.motos = JSON.parse(copia); return; }
      this.pintarGaraje(); this.subirNube();
      alert("Motos actualizadas en este móvil. Los valores nuevos son una plantilla de referencia; comprueba los ajustes reales.");
    },
    clonarSetup: function() {
      var selector = document.getElementById("selClonarSetup"), ix = selector && selector.value;
      if (ix === "" || ix == null || !_s.motos[Number(ix)] || Number(ix) === _s.idx) { alert("Crea o selecciona otra moto para copiar su setup."); return; }
      if (!confirm("Se sustituirán los reglajes y la disciplina de la moto activa; los cambios sin guardar se perderán. ¿Continuar?")) return;
      var destino = _s.motos[_s.idx], origen = migrarReglajesLosi(_s.motos[Number(ix)]), setup = destino.setup, disc = destino.disc;
      destino.setup = JSON.parse(JSON.stringify(origen.setup)); destino.disc = origen.disc || "MX";
      if (!saveMotos()) { destino.setup = setup; destino.disc = disc; return; }
      this.pintarGaraje(); this.subirNube();
      alert("Setup clonado y guardado en este móvil.");
    },
    guardarMoto: function() {
      var ficha = mxFichaLeer(); if (!ficha) return false;
      var gn = document.getElementById("gNomPil"), m = _s.motos[_s.idx], anterior = Object.assign({}, m);
      m.disc = document.getElementById("gDisc").value || "MX";
      m.modelo = document.getElementById("gMod").value.trim() || "Losi Promoto-MX";
      m.dorsal = document.getElementById("gDor").value.trim() || "1";
      m.setup = Object.assign({}, m.setup || {}, {
        terr: document.getElementById("gTerr").value.trim(), horq: document.getElementById("gHorq").value.trim(),
        amort: document.getElementById("gAmort").value.trim(), des: document.getElementById("gDes").value.trim(),
        neum: document.getElementById("gNeum").value.trim(), gyro: document.getElementById("gGyroLegacy").value.trim(),
        ficha: Object.assign({}, (m.setup || {}).ficha || {}, ficha)
      });
      if (!saveMotos()) { Object.assign(m, anterior); return false; }
      if (gn && gn.value.trim() && _s.cfg.setNom) _s.cfg.setNom(gn.value.trim());
      this.pintarGaraje(); this.subirNube();
      alert("Moto y reglajes guardados en este móvil. Comprueba el estado de sincronización con el circuito.");
      return true;
    },
    subirNube: function() {
      var m = migrarReglajesLosi(_s.motos[_s.idx] || _s.motos[0]), secuencia = ++_syncSetup, estado = document.getElementById("gEstadoSetup");
      var datos = { modelo: m.modelo, dorsal: m.dorsal || "1", disc: m.disc || "MX", motoId: m.podioMotoId || null, colores: m.colores || [], setupTxt: setupTxt(m).slice(0, 290), setup: mxFichaPublica(m.setup), ts: ahoraSrv() };
      _estadoSetup = "Sincronizando reglajes con el circuito…";
      if (estado) estado.textContent = _estadoSetup;
      _colaNube = _colaNube.then(function() { return fetch(_s.cfg.fbCirc + "/garaje/" + _s.cfg.uid + ".json", {
        method: "PATCH", body: JSON.stringify(datos)
      }); }).then(function(r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        if (_s.cfg.onGarageSynced) return _s.cfg.onGarageSynced(datos);
      }).then(function() {
        if (secuencia === _syncSetup) { _estadoSetup = "Reglajes sincronizados con el circuito."; if (estado) estado.textContent = _estadoSetup; }
      }).catch(function(err) {
        console.error("No se pudieron sincronizar los reglajes:", err);
        if (secuencia === _syncSetup) { _estadoSetup = "No se pudieron sincronizar los reglajes: " + err.message + ". Comprueba la conexión y vuelve a guardar."; if (estado) estado.textContent = _estadoSetup; }
      });
      if (!_s.cfg.isSoloDir || !_s.cfg.isSoloDir()) {
        fetch(_s.cfg.fbCirc + "/pilotos/" + _s.cfg.uid + ".json", {
          method: "PATCH", body: JSON.stringify({ nombre: _s.cfg.getNom(), dorsal: m.dorsal || "1" })
        }).catch(function(){});
      }
    },
    publicarFotoPodio: function() {
      var m = _s.motos[_s.idx], foto = m && Array.isArray(m.fotos) && m.fotos.slice(0, 3).find(Boolean);
      if (!foto || !/^data:image\/(?:jpeg|png|webp);base64,/i.test(foto)) { alert("Haz primero una foto lateral o frontal de esta moto en el garaje."); return; }
      if (!confirm("¿Autorizas publicar esta foto de tu moto para los podios del circuito? Será visible para otros usuarios.")) return;
      if (!m.podioMotoId) {
        var bytes = new Uint8Array(16);
        if (!window.crypto || !window.crypto.getRandomValues) { alert("Este navegador no permite identificar la moto de forma segura."); return; }
        window.crypto.getRandomValues(bytes);
        m.podioMotoId = Array.prototype.map.call(bytes, function(x){ return ("0" + x.toString(16)).slice(-2); }).join("");
        if (!saveMotos()) return;
      }
      var publicar = document.getElementById("btnFotoPodio"), retirar = document.getElementById("btnRetirarFotoPodio"), estado = document.getElementById("estadoFotoPodio");
      publicar.disabled = retirar.disabled = true; estado.textContent = "Preparando foto...";
      var img = new Image();
      img.onload = function() {
        try {
          if (_s.motos[_s.idx] !== m) throw new Error("La moto activa ha cambiado; vuelve a autorizar su foto.");
          var cv = document.createElement("canvas"), factor = Math.min(1, 480 / img.width, 320 / img.height);
          cv.width = Math.max(1, Math.round(img.width * factor)); cv.height = Math.max(1, Math.round(img.height * factor));
          cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
          var datos = { motoId:m.podioMotoId, img:cv.toDataURL("image/jpeg", 0.7), autorizada:true, ts:ahoraSrv() };
          if (datos.img.length > 250000) throw new Error("La foto es demasiado grande para publicarla.");
          fetch(_s.cfg.fbCirc + "/garaje/" + encodeURIComponent(_s.cfg.uid) + ".json", { method:"PATCH", body:JSON.stringify({ motoId:m.podioMotoId }) }).then(function(r) {
            if (!r.ok) throw new Error("HTTP " + r.status);
            if (_s.motos[_s.idx] !== m) throw new Error("La moto activa ha cambiado; vuelve a autorizar su foto.");
            return fetch(FB_ROOT + "/fotos_podio/" + encodeURIComponent(_s.cfg.circId) + "/" + encodeURIComponent(_s.cfg.uid) + ".json", { method:"PUT", body:JSON.stringify(datos) });
          }).then(function(r) {
            if (!r.ok) throw new Error("HTTP " + r.status);
            estado.textContent = "Foto autorizada y publicada para esta moto.";
          }).catch(function(err) { console.error("No se pudo publicar la foto:", err); estado.textContent = "❌ No se pudo publicar la foto: " + err.message; })
            .finally(function() { publicar.disabled = retirar.disabled = false; });
        } catch (err) { estado.textContent = "❌ " + err.message; publicar.disabled = retirar.disabled = false; }
      };
      img.onerror = function() { estado.textContent = "❌ No se pudo abrir la foto del garaje."; publicar.disabled = retirar.disabled = false; };
      img.src = foto;
    },
    retirarFotoPodio: function() {
      if (!confirm("¿Retirar la foto publicada para podios de este circuito? Las imágenes ya descargadas no se pueden retirar.")) return;
      var publicar = document.getElementById("btnFotoPodio"), retirar = document.getElementById("btnRetirarFotoPodio"), estado = document.getElementById("estadoFotoPodio");
      publicar.disabled = retirar.disabled = true;
      fetch(FB_ROOT + "/fotos_podio/" + encodeURIComponent(_s.cfg.circId) + "/" + encodeURIComponent(_s.cfg.uid) + ".json", { method:"DELETE" }).then(function(r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        estado.textContent = "Foto retirada de los podios del circuito.";
      }).catch(function(err) { console.error("No se pudo retirar la foto:", err); estado.textContent = "❌ No se pudo retirar la foto: " + err.message; })
        .finally(function() { publicar.disabled = retirar.disabled = false; });
    },
    abrirCamFoto: function(slot) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { alert("Tu navegador no permite camara."); return; }
      _slotFoto = slot;
      var nom = ["LADO IZQ", "LADO DER", "FRONTAL", "DETALLE"];
      document.getElementById("titCamFoto").textContent = "📷 FOTO " + (slot + 1) + " (" + nom[slot] + ")";
      document.getElementById("modalCamFoto").style.display = "flex";
      navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
        .then(function(st){ _stFoto = st; var v = document.getElementById("vidGarFoto"); v.srcObject = st; return v.play(); })
        .catch(function(e){ mxGar.cerrarCamFoto(); alert("Error camara: " + e.message); });
    },
    capturarFoto: function() {
      var v = document.getElementById("vidGarFoto"); if (!v || v.videoWidth <= 0) { alert("La cámara aún no está lista."); return; }
      var cv = document.createElement("canvas"); cv.width = 480; cv.height = 320;
      cv.getContext("2d").drawImage(v, 0, 0, 480, 320);
      var m = _s.motos[_s.idx]; if (!Array.isArray(m.fotos)) m.fotos = ["", "", "", ""];
      if (!Array.isArray(m.fotosRecortadas)) m.fotosRecortadas = ["", "", "", ""];
      var anterior = m.fotos[_slotFoto], recorteAnterior = m.fotosRecortadas[_slotFoto];
      m.fotos[_slotFoto] = cv.toDataURL("image/jpeg", 0.64);
      m.fotosRecortadas[_slotFoto] = "";
      if (!saveMotos()) { m.fotos[_slotFoto] = anterior; m.fotosRecortadas[_slotFoto] = recorteAnterior; return; }
      this.cerrarCamFoto(); pintarFotos(); this.abrirEditorFoto(_slotFoto);
    },
    abrirEditorFoto: function(slot) {
      var m = _s.motos[_s.idx], foto = m && Array.isArray(m.fotos) && m.fotos[slot];
      if (!foto) { alert("Primero captura una foto."); return; }
      if (!/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(foto)) { alert("La foto guardada no tiene un formato local válido."); return; }
      var edicion = _edicionFoto = { moto:m, slot:slot, original:foto, undo:[] };
      document.getElementById("modalRecorteFoto").style.display = "flex";
      document.getElementById("estadoRecorteFoto").textContent = "Preparando foto...";
      var img = new Image();
      img.onload = function() {
        if (_edicionFoto !== edicion) return;
        var cv = document.getElementById("canvasRecorteFoto"), cx = cv.getContext("2d", { willReadFrequently:true });
        cx.clearRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
        edicion.raw = new Uint8ClampedArray(cx.getImageData(0, 0, cv.width, cv.height).data);
        edicion.mask = new Uint8Array(cv.width * cv.height);
        for (var i = 0; i < edicion.mask.length; i++) edicion.mask[i] = edicion.raw[i * 4 + 3] ? 1 : 0;
        var recorte = Array.isArray(m.fotosRecortadas) && m.fotosRecortadas[slot];
        if (!recorte) {
          document.getElementById("estadoRecorteFoto").textContent = "Revisa el recorte; toca el fondo para ajustar.";
          mxGar.autoRecorteFoto();
          return;
        }
        if (!/^data:image\/png;base64,[a-z0-9+/=]+$/i.test(recorte)) {
          document.getElementById("estadoRecorteFoto").textContent = "El recorte guardado no es válido; se muestra la foto original.";
          pintarRecorteFoto(); return;
        }
        var imagenRecortada = new Image();
        imagenRecortada.onload = function() {
          if (_edicionFoto !== edicion) return;
          var auxiliar = document.createElement("canvas"); auxiliar.width = cv.width; auxiliar.height = cv.height;
          var contexto = auxiliar.getContext("2d", { willReadFrequently:true });
          contexto.drawImage(imagenRecortada, 0, 0, cv.width, cv.height);
          var datos = contexto.getImageData(0, 0, cv.width, cv.height).data;
          for (var p = 0; p < edicion.mask.length; p++) edicion.mask[p] = datos[p * 4 + 3] ? 1 : 0;
          document.getElementById("estadoRecorteFoto").textContent = "Editando el recorte guardado.";
          pintarRecorteFoto();
        };
        imagenRecortada.onerror = function() {
          if (_edicionFoto !== edicion) return;
          document.getElementById("estadoRecorteFoto").textContent = "No se pudo abrir el recorte guardado; se muestra la foto original.";
          pintarRecorteFoto();
        };
        imagenRecortada.src = recorte;
      };
      img.onerror = function() { if (_edicionFoto === edicion) document.getElementById("estadoRecorteFoto").textContent = "No se pudo abrir la foto. Cancela y vuelve a intentarlo."; };
      img.src = foto;
    },
    varitaFoto: function(ev) {
      if (!_edicionFoto || !_edicionFoto.raw) return;
      ev.preventDefault();
      var cv = document.getElementById("canvasRecorteFoto"), rect = cv.getBoundingClientRect();
      var x = Math.max(0, Math.min(cv.width - 1, Math.floor((ev.clientX - rect.left) * cv.width / rect.width)));
      var y = Math.max(0, Math.min(cv.height - 1, Math.floor((ev.clientY - rect.top) * cv.height / rect.height)));
      recordarRecorteFoto();
      mxBorrarRegionFoto(_edicionFoto.raw, _edicionFoto.mask, cv.width, cv.height, x, y, Number(document.getElementById("toleranciaFoto").value) * 3);
      pintarRecorteFoto();
    },
    autoRecorteFoto: function() {
      if (!_edicionFoto || !_edicionFoto.raw) return;
      var cv = document.getElementById("canvasRecorteFoto"), tol = Number(document.getElementById("toleranciaFoto").value) * 3;
      recordarRecorteFoto();
      [[0,0], [cv.width - 1,0], [0,cv.height - 1], [cv.width - 1,cv.height - 1]].forEach(function(p) {
        mxBorrarRegionFoto(_edicionFoto.raw, _edicionFoto.mask, cv.width, cv.height, p[0], p[1], tol);
      });
      pintarRecorteFoto();
    },
    deshacerRecorteFoto: function() {
      if (_edicionFoto && _edicionFoto.undo.length) { _edicionFoto.mask = _edicionFoto.undo.pop(); pintarRecorteFoto(); }
    },
    restaurarRecorteFoto: function() {
      if (!_edicionFoto || !_edicionFoto.raw) return;
      recordarRecorteFoto();
      for (var i = 0; i < _edicionFoto.mask.length; i++) _edicionFoto.mask[i] = _edicionFoto.raw[i * 4 + 3] ? 1 : 0;
      pintarRecorteFoto();
    },
    guardarRecorteFoto: function() {
      var edicion = _edicionFoto, estado = document.getElementById("estadoRecorteFoto");
      if (!edicion || !edicion.raw) { estado.textContent = "La foto aún no está lista."; return; }
      if (_s.motos[_s.idx] !== edicion.moto || edicion.moto.fotos[edicion.slot] !== edicion.original) {
        estado.textContent = "La moto o la foto ha cambiado; vuelve a abrir el recorte."; return;
      }
      if (!edicion.mask.some(function(p){ return p !== 0; })) { estado.textContent = "No queda imagen visible. Deshaz o restaura el recorte."; return; }
      if (!Array.isArray(edicion.moto.fotosRecortadas)) edicion.moto.fotosRecortadas = ["", "", "", ""];
      var anterior = edicion.moto.fotosRecortadas[edicion.slot], preferidaAnterior = edicion.moto.fotoShowroomSlot;
      try { edicion.moto.fotosRecortadas[edicion.slot] = document.getElementById("canvasRecorteFoto").toDataURL("image/png"); }
      catch (err) { estado.textContent = "No se pudo crear el recorte: " + err.message; return; }
      edicion.moto.fotoShowroomSlot = edicion.slot;
      if (!saveMotos()) { edicion.moto.fotosRecortadas[edicion.slot] = anterior; edicion.moto.fotoShowroomSlot = preferidaAnterior; return; }
      this.cerrarRecorteFoto(); pintarFotos();
    },
    cerrarRecorteFoto: function() {
      _edicionFoto = null;
      var modal = document.getElementById("modalRecorteFoto"); if (modal) modal.style.display = "none";
    },
    borrarFoto: function(slot) {
      var m = _s.motos[_s.idx]; if (!Array.isArray(m.fotos)) return;
      var anterior = m.fotos[slot], recorteAnterior = Array.isArray(m.fotosRecortadas) ? m.fotosRecortadas[slot] : "";
      m.fotos[slot] = ""; if (Array.isArray(m.fotosRecortadas)) m.fotosRecortadas[slot] = "";
      if (!saveMotos()) { m.fotos[slot] = anterior; if (Array.isArray(m.fotosRecortadas)) m.fotosRecortadas[slot] = recorteAnterior; return; }
      pintarFotos();
    },
    cerrarCamFoto: function() {
      if (_stFoto) { _stFoto.getTracks().forEach(function(t){ t.stop(); }); _stFoto = null; }
      var m = document.getElementById("modalCamFoto"); if (m) m.style.display = "none";
    },
    cerrarCamaras: function() {
      this.cerrarCamFoto();
      this.cerrarRecorteFoto();
      if (this.cerrarCapColor) this.cerrarCapColor();
    },
    compartirWa: function() {
      var m = _s.motos[_s.idx];
      var tiempos = _s.hist.reduce(function(a, d){ return a.concat(Array.isArray(d.vtas) ? d.vtas : []); }, []).map(Number).filter(function(n){ return Number.isFinite(n) && n > 0; });
      mxCompartirFichaVisual(m, { nombre:_s.cfg.getNom(), mejorMs:tiempos.length ? Math.min.apply(null, tiempos) : 0 });
    },
    publicarPaddock: function() {
      var m = _s.motos[_s.idx] || _s.motos[0], pid = _s.cfg.uid + "_" + _s.idx, foto = (Array.isArray(m.fotos) ? m.fotos.find(Boolean) : "") || "", rng = this.actualizarRango().rng;
      fbJson(FB_ROOT + "/paddock/" + pid + ".json", {
        method: "PATCH",
        body: JSON.stringify({ modelo: (m.modelo || "Losi Promoto-MX").slice(0, 60), dorsal: m.dorsal || "1", piloto: _s.cfg.getNom(), circuito: _s.cfg.circNom, disc: m.disc || "MX", colores: m.colores || [], mvp: rng, vtas:Number(m.vtas) || 0, mejorMs:_s.hist.reduce(function(mejor,d){ (Array.isArray(d.vtas) ? d.vtas : []).forEach(function(v){ v=Number(v); if (v>0 && (!mejor || v<mejor)) mejor=v; }); return mejor; },0), setupTxt: setupTxt(m).slice(0, 290), setup: mxFichaPublica(m.setup), ts: ahoraSrv() })
      }).then(function() {
        if (foto) return fetch(FB_ROOT + "/paddock_fotos/" + pid + ".json", { method: "PUT", body: JSON.stringify({ img: foto, ts: ahoraSrv() }) }).then(function(r){ if (!r.ok) throw new Error("HTTP " + r.status + " al publicar la foto"); });
      }).then(function() {
        if (_s.cfg.onSpeak) _s.cfg.onSpeak("Moto publicada en el Paddock Mundial");
        alert("🌍 ¡Moto publicada en el Paddock Mundial ✓!");
      }).catch(function(err){ console.error("Error publicando en Paddock:", err); alert("No se pudo completar la publicación en Paddock: " + err.message + ". Es posible que la ficha se haya publicado sin la foto."); });
    }
  };
})();